import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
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
  hasQuasarzoneListMarkup,
  classifyQuasarzoneHtml,
  browserLaunchCandidates,
  launchBaseOptions,
  collectQuasarzoneViaBrowser,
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
  // v4.8.4 현재 27곳 그대로(quasarzone 은 브라우저 수집 유지) · 다른 국내 전용 사이트의 공용 curl 폴백은 유지
  assert.equal(buildSites().length, 27);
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
