import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, writeFile, stat, rm } from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  QZ_BROWSER_URL,
  QZ_BROWSER_CHANNELS,
  QZ_BROWSER_PROFILE_DIR,
  QZ_LIST_SELECTOR,
  QZ_NAV_TIMEOUT_MS,
  QZ_SELECTOR_TIMEOUT_MS,
  QZ_UNAVAILABLE_COOLDOWN_MS,
  QZ_OFFSCREEN_ARGS,
  QZ_AUTO_RESET_STREAK,
  hasQuasarzoneListMarkup,
  classifyQuasarzoneHtml,
  browserLaunchCandidates,
  launchBaseOptions,
  collectQuasarzoneViaBrowser,
  collectQuasarzoneWithAutoReset,
  resetQuasarzoneProfile,
  warmupQuasarzone,
  parseQuasarzoneBrowserCli,
} from './quasarzone_browser.mjs';
import { buildSites, cooldownUntilMs, blockBackoffMs, parseQuasarzone, isAdultNsfw } from './collect.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

const CHALLENGE_PAGE = `<!doctype html><html><head><title>잠시만 기다리십시오...</title></head><body>
<div class="cf-chl-widget"></div><p>퀘이사존에 연결하는 중입니다. 잠시만 기다리십시오...</p>
<script src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform/x.js"></script>
</body></html>`;

const ADULT_ROW = `<div class="v2-list-row v2-list-row--hotdeal" data-qc-board="qb_saleinfo" data-qc-id="999999">
<span class="v2-badge">생활/식품</span><a class="subject-link" href="/bbs/qb_saleinfo/views/999999">야동 모음 최신 링크 공유합니다</a>
<span class="qc-count-comment">3</span><span class="qc-count-good">9</span><span class="qc-count-hit">999</span><span class="v2-list-row__time">1분 전</span></div>`;

function fakeDeps({ pages = [], loadReturns = null, launchError = null, pw = { chromium: {} } } = {}) {
  const calls = { load: 0, launch: [], goto: [], waitSelector: [], close: 0 };
  const deps = {
    calls,
    loadPlaywright: async () => {
      calls.load += 1;
      return loadReturns || { pw, spec: 'fake' };
    },
    launch: async (p, opts) => {
      calls.launch.push(opts);
      if (launchError) throw launchError;
      const def = pages[Math.min(calls.launch.length - 1, pages.length - 1)] || {};
      const pick = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
      const page = {
        async goto(url) {
          calls.goto.push(url);
          if (def.gotoError) throw def.gotoError;
          return { status: () => def.status ?? 200 };
        },
        async waitForSelector(sel, o) {
          calls.waitSelector.push({ sel, timeout: o?.timeout });
          if (def.selectorMissing) throw new Error('timeout');
          return {};
        },
        async title() { return pick(def.titles ?? def.title ?? ''); },
        async content() { return pick(def.htmls ?? def.html ?? ''); },
        async url() { return def.url ?? QZ_BROWSER_URL; },
        isClosed: () => !!def.pageClosed,
      };
      const context = {
        pages: () => (def.closed ? [] : [page]),
        newPage: async () => page,
        close: async () => { calls.close += 1; },
        isClosed: () => !!def.closed,
      };
      return { context, channel: def.channel ?? 'chrome' };
    },
  };
  return deps;
}

/* ───────────── 판정: 실제 핫딜 목록 vs 보안 확인(403 · 잠시만 기다리십시오...) ───────────── */

test('v4.8.3 quasarzone 판정: 실제 핫딜 fixture 는 성공 · 목록 마크업(.v2-list-row)을 읽는다', () => {
  const html = fixture('quasarzone-saleinfo.html');
  assert.equal(hasQuasarzoneListMarkup(html), true);
  const v = classifyQuasarzoneHtml({ status: 200, title: '핫딜 | 퀘이사존 QUASARZONE', html });
  assert.equal(v.ok, true);
  assert.equal(v.challenge, false);
  assert.equal(v.bytes, Buffer.byteLength(html));
  assert.equal(parseQuasarzone(html).length, 8);
});

test('v4.8.3 quasarzone 판정: 403 · 잠시만 기다리십시오... · 작은 Cloudflare 표시는 챌린지', () => {
  // 2026-12-29 19:58 갤럭시북 headless:true 실측 — HTTP 403 + title '잠시만 기다리십시오...'
  const v403 = classifyQuasarzoneHtml({ status: 403, title: '잠시만 기다리십시오...', html: CHALLENGE_PAGE });
  assert.equal(v403.ok, false);
  assert.equal(v403.challenge, true);
  assert.ok(v403.reason.includes('잠시만 기다리십시오'));
  // HTTP 200 이어도 제목이 보안 확인 페이지면 챌린지
  assert.equal(classifyQuasarzoneHtml({ status: 200, title: '잠시만 기다리십시오...', html: '<html></html>' }).challenge, true);
  assert.equal(classifyQuasarzoneHtml({ status: 200, title: 'Just a moment...', html: '<html></html>' }).challenge, true);
  assert.equal(classifyQuasarzoneHtml({ status: 200, title: '접속 전에 보안 확인이 필요합니다 | 퀘이사존', html: '<html></html>' }).challenge, true);
  // 제목이 없어도 HTTP 403 이면 챌린지
  const vNoTitle = classifyQuasarzoneHtml({ status: 403, title: '', html: '<html><body>Forbidden</body></html>' });
  assert.equal(vNoTitle.challenge, true);
  assert.ok(vNoTitle.reason.includes('403'));
  // 작은 본문에 Cloudflare/Turnstile 흔적
  assert.equal(classifyQuasarzoneHtml({ status: 200, title: '', html: '<html><body><div class="cf-chl-widget">…</div></body></html>' }).challenge, true);
  // 429/503 도 챌린지
  assert.equal(classifyQuasarzoneHtml({ status: 503, title: '', html: '<html></html>' }).challenge, true);
});

test('v4.8.3 quasarzone 판정: 보안 확인을 스스로 통과해 목록이 그려지면 최초 응답 status(403)가 남아 있어도 성공', () => {
  const html = fixture('quasarzone-saleinfo.html');
  const v = classifyQuasarzoneHtml({ status: 403, title: '핫 딜 | 퀘이사존 QUASARZONE', html });
  assert.equal(v.ok, true);
  // 실제 목록(큰 HTML)에 Turnstile 주석이 들어 있어도 목록 마크업이 있으면 오탐 없음
  const big = html.replace('<body>', '<body><!-- Turnstile challenges.cloudflare.com/turnstile cf-chl -->' + ' '.repeat(120000));
  assert.equal(classifyQuasarzoneHtml({ status: 200, title: '핫 딜 | 퀘이사존 QUASARZONE', html: big }).ok, true);
});

test("v4.8.3 quasarzone 판정: 목록 마크업도 챌린지 표시도 없으면 '목록 없음' 실패(차단 아님)", () => {
  const v = classifyQuasarzoneHtml({ status: 200, title: '퀘이사존', html: '<html><body>점검 중입니다</body></html>' });
  assert.equal(v.ok, false);
  assert.equal(v.challenge, false);
  assert.ok(/\.v2-list-row/.test(v.reason));
});

/* ───────────── 화면 밖 headed 실행 옵션 · 브라우저 후보 · 전용 프로필 ───────────── */

test('v4.8.3 화면 밖 실행 옵션: headless:false + --window-position=-32000,-32000 등 지정 인자 그대로', () => {
  assert.deepEqual(QZ_OFFSCREEN_ARGS, ['--window-position=-32000,-32000', '--window-size=1280,800', '--no-first-run', '--no-default-browser-check']);
  const base = launchBaseOptions();
  assert.equal(base.headless, false, '수집은 headless:false 고정');
  assert.deepEqual(base.args.slice(0, 4), QZ_OFFSCREEN_ARGS);
  assert.equal(base.locale, 'ko-KR');
  assert.equal(base.timezoneId, 'Asia/Seoul');
  assert.deepEqual(base.viewport, { width: 1280, height: 800 });
  // --warmup(보이는 창)은 화면 밖 위치 인자가 빠진다
  const visible = launchBaseOptions({ headless: false, offscreen: false });
  assert.equal(visible.headless, false);
  assert.equal(visible.args.includes('--window-position=-32000,-32000'), false);
  assert.ok(visible.args.includes('--no-first-run'));
});

test('v4.8.3 브라우저 후보: 실제 Chrome → Edge 우선, 내장 chromium 은 마지막 · QZ_BROWSER_EXECUTABLE 이 있으면 맨 앞', () => {
  assert.deepEqual(QZ_BROWSER_CHANNELS, ['chrome', 'msedge']);
  const def = browserLaunchCandidates({});
  assert.deepEqual(def.map((c) => c.label), ['chrome', 'msedge', 'bundled-chromium']);
  assert.deepEqual(def[0].opts, { channel: 'chrome' });
  assert.deepEqual(def[1].opts, { channel: 'msedge' });
  assert.deepEqual(def[2].opts, {}, '내장 chromium 은 channel 없이');
  const withExe = browserLaunchCandidates({ QZ_BROWSER_EXECUTABLE: 'C:\\Chrome\\chrome.exe' });
  assert.equal(withExe[0].label, 'executable');
  assert.equal(withExe[0].opts.executablePath, 'C:\\Chrome\\chrome.exe');
  assert.equal(withExe.length, 4);
});

test('v4.8.3 전용 프로필/상수: collector/.quasarzone_profile · .v2-list-row · 대기 20초 · 브라우저 없음 쿨다운 120분', () => {
  assert.equal(QZ_BROWSER_PROFILE_DIR, path.join(__dirname, '.quasarzone_profile'));
  assert.equal(QZ_BROWSER_URL, 'https://quasarzone.com/bbs/qb_saleinfo');
  assert.equal(QZ_LIST_SELECTOR, '.v2-list-row');
  assert.equal(QZ_SELECTOR_TIMEOUT_MS, 20000);
  assert.equal(QZ_NAV_TIMEOUT_MS, 25000);
  assert.equal(QZ_UNAVAILABLE_COOLDOWN_MS, 120 * 60 * 1000);
});

/* ───────────── 수집 흐름 (가짜 Playwright 주입 · 네트워크 0) ───────────── */

test('v4.8.3 브라우저 수집 성공: 화면 밖 headed 1회 · goto 1회 · .v2-list-row 20초 대기 · 컨텍스트 닫힘', async () => {
  const html = fixture('quasarzone-saleinfo.html');
  const deps = fakeDeps({ pages: [{ status: 200, title: '핫 딜 | 퀘이사존 QUASARZONE', html, channel: 'msedge' }] });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, true);
  assert.equal(res.via, 'browser');
  assert.equal(res.channel, 'msedge');
  assert.equal(res.status, 200);
  assert.equal(res.text, html);
  assert.equal(res.bytes, Buffer.byteLength(html));
  assert.equal(deps.calls.goto.length, 1, '1회 1페이지 · 재시도 없음');
  assert.equal(deps.calls.goto[0], QZ_BROWSER_URL);
  assert.equal(deps.calls.waitSelector.length, 1);
  assert.equal(deps.calls.waitSelector[0].sel, '.v2-list-row');
  assert.equal(deps.calls.waitSelector[0].timeout, 20000);
  assert.equal(deps.calls.launch.length, 1);
  assert.equal(deps.calls.launch[0].headless, false, 'headless:false 고정');
  assert.equal(deps.calls.launch[0].offscreen, true, '화면 밖 창');
  assert.equal(deps.calls.launch[0].profileDir, QZ_BROWSER_PROFILE_DIR);
  assert.equal(deps.calls.close, 1, '성공해도 브라우저 컨텍스트를 닫는다');
  assert.equal(parseQuasarzone(res.text).length, 8);
});

test('v4.8.3 브라우저 수집: 403 · 잠시만 기다리십시오... 챌린지는 자동 재시도 없이 challenge 실패(httpStatus 403)', async () => {
  const deps = fakeDeps({ pages: [{ status: 403, title: '잠시만 기다리십시오...', html: CHALLENGE_PAGE, selectorMissing: true }] });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, true);
  assert.equal(res.httpStatus, 403);
  assert.ok(res.message.includes('보안 챌린지'));
  assert.equal(deps.calls.goto.length, 1, '재시도 없음');
  assert.equal(deps.calls.close, 1);
});

test('v4.8.3 브라우저 수집: 보안 페이지가 스스로 통과해 다시 그려진 경우(같은 1회 방문) 성공', async () => {
  const html = fixture('quasarzone-saleinfo.html');
  const deps = fakeDeps({
    pages: [{
      status: 403,
      titles: ['잠시만 기다리십시오...', '핫 딜 | 퀘이사존 QUASARZONE'],
      htmls: [CHALLENGE_PAGE, html],
    }],
  });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, true);
  assert.equal(res.text, html);
  assert.equal(deps.calls.goto.length, 1);
});

test('v4.8.3 브라우저 수집: playwright-core 없음 → 요청 0 · unavailable · 120분 쿨다운(조용히 스킵)', async () => {
  const deps = fakeDeps({ loadReturns: { pw: null, tried: ['playwright-core: ERR_MODULE_NOT_FOUND'] } });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 120 * 60 * 1000);
  assert.ok(res.message.includes('playwright-core'));
  assert.equal(deps.calls.launch.length, 0, '브라우저 실행 시도 없음');
  assert.equal(deps.calls.goto.length, 0, '사이트 요청 0');
});

test('v4.8.3 브라우저 수집: Chrome/Edge 실행 실패(비대화형 세션 등) → unavailable · 120분 쿨다운 · 페이지 열지 않음', async () => {
  const deps = fakeDeps({ launchError: new Error('Chrome/Edge 실행 실패 — chrome: not found / msedge: not found / bundled-chromium: not found') });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 120 * 60 * 1000);
  assert.ok(res.hint.includes('대화형'));
  assert.equal(deps.calls.launch.length, 1, '후보 시도는 defaultLaunch 내부 몫 — 여기선 1회 호출');
  assert.equal(deps.calls.goto.length, 0);
});

test('v4.8.3 브라우저 수집: 페이지 열기 타임아웃 → 재시도 없이 실패 · 컨텍스트는 닫힘', async () => {
  const deps = fakeDeps({ pages: [{ gotoError: Object.assign(new Error('page.goto: Timeout 25000ms exceeded'), { httpStatus: null }) }] });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.ok(res.message.includes('페이지 열기 실패'));
  assert.equal(deps.calls.goto.length, 1);
  assert.equal(deps.calls.close, 1);
});

test('v4.8.3 브라우저 수집: 목록 마크업 없음(차단 표시도 없음) → challenge 아님 · 실패', async () => {
  const deps = fakeDeps({ pages: [{ status: 200, title: '퀘이사존', html: '<html><body>점검 중입니다</body></html>', selectorMissing: true }] });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.equal(res.httpStatus, 200);
  assert.ok(res.message.includes('목록 없음'));
});

test('v4.8.3 브라우저 수집: 성공 HTML 은 기존 parseQuasarzone 그대로 — 성인·NSFW 하드 필터 유지', async () => {
  const html = fixture('quasarzone-saleinfo.html').replace('</body>', `${ADULT_ROW}\n</body>`);
  const deps = fakeDeps({ pages: [{ status: 200, title: '핫 딜 | 퀘이사존 QUASARZONE', html }] });
  const res = await collectQuasarzoneViaBrowser({ _deps: deps });
  assert.equal(res.ok, true);
  const items = parseQuasarzone(res.text);
  assert.equal(items.length, 8, '성인 행(999999)은 하드 제외 · 나머지 8건 그대로');
  assert.equal(items.some((it) => it.id === 'quasarzone-999999'), false);
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')));
});

test('v4.8.3 warmup: 보이는 창(offscreen:false · headless:false) 1회 · 목록이 열리면 통과로 닫는다', async () => {
  const html = fixture('quasarzone-saleinfo.html');
  const deps = fakeDeps({ pages: [{ status: 200, title: '핫 딜 | 퀘이사존 QUASARZONE', html }] });
  const r = await warmupQuasarzone({ _deps: deps, pollMs: 5 });
  assert.equal(r.ok, true);
  assert.equal(r.cleared, true);
  assert.equal(deps.calls.launch[0].headless, false);
  assert.equal(deps.calls.launch[0].offscreen, false, 'warmup 은 보이는 창');
  assert.equal(deps.calls.goto.length, 1);
  assert.equal(deps.calls.close, 1);
});

test('v4.8.3 warmup: 사람이 창을 닫으면 통과 못 했다고 보고', async () => {
  const deps = fakeDeps({ pages: [{ closed: true }] });
  const r = await warmupQuasarzone({ _deps: deps, pollMs: 5 });
  assert.equal(r.ok, true);
  assert.equal(r.cleared, false);
});

/* ───────────── collect.mjs 최소 연결 (쿨다운 120→240분 · 1페이지 · 브라우저만) ───────────── */

test('v4.8.3 quasarzone 사이트 정의: 성공 후 120분 · 챌린지/오류 120분→최대 240분 백오프 · 1페이지 · skipOnBlock 없음', () => {
  const site = buildSites().find((s) => s.id === 'quasarzone');
  assert.deepEqual(site.cooldown, { okIntervalMs: 120 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 });
  const T = '2026-12-29T11:00:00.000Z';
  const at = Date.parse(T);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: true, checkedAt: T }), at + 120 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 1 }), at + 120 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 2 }), at + 240 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 9 }), at + 240 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 1), 120 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 2), 240 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 5), 240 * 60 * 1000);
  // 비차단 오류·브라우저 없음도 main 이 저장한 cooldownUntil(+120/240분)을 그대로 따른다
  const until = '2026-12-29T13:00:00.000Z';
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: null, cooldownUntil: until }), Date.parse(until));
  assert.equal(site.pages, undefined, '1페이지 유지');
  assert.equal(site.skipOnBlock, undefined);
  assert.equal(site.url, 'https://quasarzone.com/bbs/qb_saleinfo');
  assert.equal(site.group, 'hotdeal');
});

test('v4.8.3 collect.mjs: quasarzone 은 브라우저 수집만 · parseQuasarzone 그대로 · 나머지 24곳 로직은 그대로', () => {
  const src = readFileSync(path.join(__dirname, 'collect.mjs'), 'utf8');
  assert.ok(src.includes("from './quasarzone_browser.mjs'"));
  assert.ok(src.includes('collectQuasarzoneViaBrowser({ url: this.url })'));
  assert.ok(src.includes('parseQuasarzone(res.text)'));
  assert.ok(src.includes('err.cooldownBackoff = true'));
  // quasarzone 은 더 이상 국내 curl 경로(collectDomesticPaged + parseQuasarzone)를 타지 않는다
  assert.equal(src.includes('`${this.url}?page=${p}`), parseQuasarzone'), false);
  assert.equal(/collectDomesticPaged\([^\n]*parseQuasarzone/.test(src), false);
  // v4.8.5 현재 28곳 그대로(quasarzone 은 브라우저 수집 유지) · 다른 국내 전용 사이트의 공용 curl 폴백은 유지
  assert.equal(buildSites().length, 28);
  assert.equal(buildSites().find((s) => s.id === 'quasarzone').collect.toString().includes('collectQuasarzoneViaBrowser'), true);
  assert.ok(src.includes('curlFetchDomestic'));
  const byId = Object.fromEntries(buildSites().map((s) => [s.id, s]));
  assert.equal(byId.coolenjoy.pages, 3);
  assert.equal(byId.coolenjoy.skipOnBlock, true);
  assert.equal(byId.todayhumor.pages, 3);
  assert.equal(byId.todayhumor.skipOnBlock, true);
});

test('v4.8.3 quasarzone 브라우저 CLI 옵션 파싱', () => {
  assert.deepEqual(parseQuasarzoneBrowserCli(['--check']), { check: true, warmup: false, help: false });
  assert.deepEqual(parseQuasarzoneBrowserCli(['--warmup']), { check: false, warmup: true, help: false });
  assert.equal(parseQuasarzoneBrowserCli(['--help']).help, true);
  assert.equal(parseQuasarzoneBrowserCli(['-h']).help, true);
  assert.equal(parseQuasarzoneBrowserCli([]).check, false);
});

/* ───────────── v4.8.7 조건부 자동 초기화 (blockedStreak >= 2 · 1회 삭제 · 1회 재시도) ───────────── */

const QZ_CHALLENGE_FAIL = { ok: false, challenge: true, httpStatus: 403, message: '보안 챌린지 — 보안 확인 페이지 (잠시만 기다리십시오...)' };
const QZ_NO_LIST_FAIL = { ok: false, challenge: false, httpStatus: 200, message: '목록 없음 — 목록 마크업(.v2-list-row) 없음 · 1KB' };
const QZ_UNAVAILABLE_FAIL = { ok: false, unavailable: true, challenge: false, cooldownMs: 120 * 60 * 1000, message: '브라우저 수집기 준비 안 됨 — playwright-core 또는 Chrome/Edge 없음' };
const QZ_OK_RESULT = { ok: true, challenge: false, status: 200, text: '<div class="v2-list-row"></div>', bytes: 32 };

test('v4.8.7 resetQuasarzoneProfile: 전용 프로필 디렉터리를 통째로 삭제 · 없으면 조용히 nothing(no-throw)', async () => {
  assert.equal(QZ_AUTO_RESET_STREAK, 2);
  const base = await mkdtemp(path.join(os.tmpdir(), 'qz-profile-'));
  const dir = path.join(base, '.quasarzone_profile');
  await mkdir(path.join(dir, 'Default'), { recursive: true });
  await writeFile(path.join(dir, 'Default', 'Cookies'), 'cf_clearance=abc');
  const r = await resetQuasarzoneProfile(dir);
  assert.equal(r.ok, true);
  assert.equal(r.existed, true);
  assert.equal(r.removed, true);
  await assert.rejects(stat(dir), (e) => e.code === 'ENOENT');
  // 이미 없으면 ok · existed:false · removed:false
  const again = await resetQuasarzoneProfile(dir);
  assert.equal(again.ok, true);
  assert.equal(again.existed, false);
  assert.equal(again.removed, false);
  await rm(base, { recursive: true, force: true });
});

test('v4.8.7 resetQuasarzoneProfile: Windows 파일 잠금(EBUSY/EPERM)으로 삭제가 실패해도 던지지 않고 결과로 알린다', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'qz-profile-lock-'));
  const dir = path.join(base, '.quasarzone_profile');
  await mkdir(dir, { recursive: true });
  for (const code of ['EBUSY', 'EPERM']) {
    const err = Object.assign(new Error(`${code}: resource busy or locked, rmdir '.quasarzone_profile'`), { code });
    const r = await resetQuasarzoneProfile(dir, { rmImpl: async () => { throw err; } });
    assert.equal(r.ok, false);
    assert.equal(r.removed, false);
    assert.equal(r.code, code);
    assert.ok(r.message.includes(code));
  }
  // 프로필은 그대로 남아 있다(잠금 중이므로 지워지지 않음)
  assert.equal((await stat(dir)).isDirectory(), true);
  await rm(base, { recursive: true, force: true });
});

test('v4.8.7 조건부 초기화①: blockedStreak < 2 · 성공 · 챌린지 아닌 실패는 프로필을 지우지 않고 재시도도 없다', async () => {
  // (a) 성공은 blockedStreak 가 높아도 프로필 유지 · 삭제/재시도 없음 (cf_clearance 쿠키 보존)
  {
    let attempts = 0, resets = 0;
    const r = await collectQuasarzoneWithAutoReset({
      prevBlockedStreak: 5,
      attempt: async () => { attempts += 1; return QZ_OK_RESULT; },
      resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
    });
    assert.equal(r.ok, true);
    assert.equal(attempts, 1);
    assert.equal(resets, 0, '성공 시 삭제 금지');
    assert.equal(r.resetAttempted, false);
    assert.equal(r.retried, false);
  }
  // (b) 직전 0회 + 이번 403 챌린지 → 이번 실패로 blockedStreak 1 (< 2) → 삭제 안 함 · 재시도 없음
  {
    let attempts = 0, resets = 0;
    const r = await collectQuasarzoneWithAutoReset({
      prevBlockedStreak: 0,
      attempt: async () => { attempts += 1; return QZ_CHALLENGE_FAIL; },
      resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
    });
    assert.equal(r.ok, false);
    assert.equal(r.challenge, true);
    assert.equal(attempts, 1, '재시도 없음');
    assert.equal(resets, 0, 'blockedStreak < 2 → 삭제 금지');
    assert.equal(r.blockedStreakAfter, 1);
    assert.equal(r.resetAttempted, false);
    assert.equal(r.retried, false);
  }
  // (c) blockedStreak >= 2 여도 챌린지가 아닌 실패(목록 없음 · 브라우저 없음)는 프로필을 건드리지 않는다
  for (const fail of [QZ_NO_LIST_FAIL, QZ_UNAVAILABLE_FAIL]) {
    let attempts = 0, resets = 0;
    const r = await collectQuasarzoneWithAutoReset({
      prevBlockedStreak: 4,
      attempt: async () => { attempts += 1; return fail; },
      resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
    });
    assert.equal(r.ok, false);
    assert.equal(attempts, 1);
    assert.equal(resets, 0, '챌린지 아닌 실패 → 삭제 금지');
    assert.equal(r.resetAttempted, false);
    assert.equal(r.retried, false);
  }
});

test('v4.8.7 조건부 초기화②: blockedStreak >= 2(직전 1 + 이번 403 = 2) → 프로필 1회 삭제 후 1회만 재시도 · 성공하면 복구', async () => {
  let attempts = 0, resets = 0;
  const logs = [];
  const r = await collectQuasarzoneWithAutoReset({
    prevBlockedStreak: 1,
    attempt: async () => { attempts += 1; return attempts === 1 ? QZ_CHALLENGE_FAIL : QZ_OK_RESULT; },
    resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
    log: (m) => logs.push(m),
  });
  assert.equal(attempts, 2, '첫 시도 1회 + 재시도 1회');
  assert.equal(resets, 1, '프로필 삭제 1회');
  assert.equal(r.ok, true);
  assert.equal(r.text, QZ_OK_RESULT.text);
  assert.equal(r.resetAttempted, true);
  assert.equal(r.resetOk, true);
  assert.equal(r.retried, true);
  assert.equal(r.blockedStreakAfter, 2);
  assert.ok(logs.some((m) => m.includes('프로필 초기화')));
});

test('v4.8.7 조건부 초기화③: 재시도도 403 실패 → 딱 2회 시도에서 멈추고(무한 재시도 없음) 기존 백오프 240분이 적용된다', async () => {
  let attempts = 0, resets = 0;
  const logs = [];
  const r = await collectQuasarzoneWithAutoReset({
    prevBlockedStreak: 2,
    attempt: async () => { attempts += 1; return QZ_CHALLENGE_FAIL; },
    resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
    log: (m) => logs.push(m),
  });
  assert.equal(attempts, 2, '이미 2 이상인 상태에서도 삭제 1회 + 재시도 1회 = 총 2회, 그 이상 없음');
  assert.equal(resets, 1);
  assert.equal(r.ok, false);
  assert.equal(r.challenge, true);
  assert.equal(r.httpStatus, 403);
  assert.equal(r.retried, true);
  assert.equal(r.blockedStreakAfter, 3);
  assert.ok(logs.some((m) => m.includes('재시도도 실패')));
  // collect.mjs 의 기존 백오프 계산 그대로: blockedStreak >= 2 + 403 → 240분
  const cd = buildSites().find((s) => s.id === 'quasarzone').cooldown;
  const T = '2026-12-31T16:16:00.000Z';
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: r.httpStatus, blockedStreak: r.blockedStreakAfter }), Date.parse(T) + 240 * 60 * 1000);
});

test('v4.8.7 조건부 초기화④: 프로필 삭제 예외(EBUSY/EPERM) → 크래시 없음 · 로그만 · 재시도 없이 첫 실패 결과 그대로', async () => {
  // resetProfile 이 던지는 경우
  {
    let attempts = 0;
    const logs = [];
    const r = await collectQuasarzoneWithAutoReset({
      prevBlockedStreak: 3,
      attempt: async () => { attempts += 1; return QZ_CHALLENGE_FAIL; },
      resetProfile: async () => { throw Object.assign(new Error('EBUSY: resource busy or locked, rmdir'), { code: 'EBUSY' }); },
      log: (m) => logs.push(m),
    });
    assert.equal(attempts, 1, '삭제 실패 시 재시도 없음');
    assert.equal(r.ok, false);
    assert.equal(r.challenge, true);
    assert.equal(r.resetAttempted, true);
    assert.equal(r.resetOk, false);
    assert.equal(r.retried, false);
    assert.ok(logs.some((m) => m.includes('EBUSY')), '명확한 실패 로그');
  }
  // 실제 resetQuasarzoneProfile 이 { ok:false } 를 돌려주는 경우
  {
    const base = await mkdtemp(path.join(os.tmpdir(), 'qz-profile-perm-'));
    const dir = path.join(base, '.quasarzone_profile');
    await mkdir(dir, { recursive: true });
    let attempts = 0;
    const logs = [];
    const r = await collectQuasarzoneWithAutoReset({
      prevBlockedStreak: 2,
      attempt: async () => { attempts += 1; return QZ_CHALLENGE_FAIL; },
      resetProfile: (d) => resetQuasarzoneProfile(d, { rmImpl: async () => { throw Object.assign(new Error('EPERM: operation not permitted, rmdir'), { code: 'EPERM' }); } }),
      profileDir: dir,
      log: (m) => logs.push(m),
    });
    assert.equal(attempts, 1);
    assert.equal(r.resetOk, false);
    assert.equal(r.retried, false);
    assert.ok(logs.some((m) => m.includes('EPERM')));
    assert.equal((await stat(dir)).isDirectory(), true, '잠긴 프로필은 그대로 보존');
    await rm(base, { recursive: true, force: true });
  }
});

test('v4.8.7 통합: 가짜 브라우저로 403 챌린지 → 프로필 1회 삭제 → 1회 재시도에서 실제 목록 HTML 성공(파싱 8건)', async () => {
  const html = fixture('quasarzone-saleinfo.html');
  const deps = fakeDeps({
    pages: [
      { status: 403, title: '잠시만 기다리십시오...', html: CHALLENGE_PAGE, selectorMissing: true },
      { status: 200, title: '핫 딜 | 퀘이사존 QUASARZONE', html },
    ],
  });
  let resets = 0;
  const res = await collectQuasarzoneWithAutoReset({
    prevBlockedStreak: 1,
    attempt: () => collectQuasarzoneViaBrowser({ _deps: deps }),
    resetProfile: async () => { resets += 1; return { ok: true, existed: true, removed: true }; },
  });
  assert.equal(res.ok, true);
  assert.equal(resets, 1);
  assert.equal(deps.calls.launch.length, 2, '첫 시도 1회 + 재시도 1회뿐');
  assert.equal(deps.calls.goto.length, 2);
  assert.equal(parseQuasarzone(res.text).length, 8);
});

test('v4.8.7 collect.mjs 배선: quasarzone collect(prevSt) 이전 blockedStreak 로 조건부 초기화 경유 · main 이 site.collect(prevSt) · 타 사이트 시그니처 그대로', () => {
  const src = readFileSync(path.join(__dirname, 'collect.mjs'), 'utf8');
  assert.ok(src.includes('collectQuasarzoneWithAutoReset({'));
  assert.ok(src.includes("import { collectQuasarzoneViaBrowser, collectQuasarzoneWithAutoReset } from './quasarzone_browser.mjs'"));
  assert.ok(src.includes('prevBlockedStreak: Number(prevSt?.blockedStreak) || 0'));
  assert.ok(src.includes('attempt: () => collectQuasarzoneViaBrowser({ url: this.url })'));
  assert.ok(src.includes('const res = await site.collect(prevSt);'));
  assert.equal(src.includes('site.collect()'), false, '인자 없는 호출은 남아 있지 않다');
  const sites = buildSites();
  const qz = sites.find((s) => s.id === 'quasarzone');
  assert.equal(qz.collect.length, 1, 'quasarzone collect(prevSt)');
  assert.equal(qz.collect.toString().includes('collectQuasarzoneWithAutoReset'), true);
  for (const id of ['dcinside', 'fmkorea']) {
    assert.equal(sites.find((s) => s.id === id).collect.length, 0, `${id} collect() 시그니처 유지`);
  }
});
