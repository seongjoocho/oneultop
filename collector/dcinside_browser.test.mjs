import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  DC_BROWSER_URL,
  DC_BROWSER_CHANNELS,
  DC_BROWSER_PROFILE_DIR,
  DC_LIST_SELECTOR,
  DC_NAV_TIMEOUT_MS,
  DC_SELECTOR_TIMEOUT_MS,
  DC_UNAVAILABLE_COOLDOWN_MS,
  DC_OFFSCREEN_ARGS,
  DC_VISIBLE_ARGS,
  hasDcinsideListMarkup,
  classifyDcinsideHtml,
  browserLaunchCandidates,
  launchBaseOptions,
  collectDcinsideViaBrowser,
  warmupDcinside,
  parseDcinsideBrowserCli,
} from './dcinside_browser.mjs';
import { buildSites, cooldownUntilMs, blockBackoffMs, parseDcinside, isAdultNsfw } from './collect.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

const LIVE_TITLE = '실시간 베스트 갤러리 - 커뮤니티 포털 디시인사이드';

/* 2026-12-30 갤럭시북 실측 차단 화면 — HTTP 403 · 제목 'Just a moment...' · 5,640 bytes */
const CHALLENGE_PAGE = `<!doctype html><html lang="ko"><head><title>Just a moment...</title></head><body>
<div id="cf-chl-widget-abc123"></div><p>Checking if the site connection is secure</p>
<script src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/orchestrate/x.js"></script>
</body></html>`;

/* 성인·NSFW 제목 행 — parseDcinside 의 isAdultNsfw(title, category) 하드 필터가 빼야 한다 */
const ADULT_ROW = `<tr class="ub-content us-post thum" data-no="999999" data-type="icon_btimebest" >
\t<td class="gall_num">999999</td>
\t<td class="gall_tit ub-word"><a href="/board/view/?id=dcbest&no=999999&_dcbest=1&page=1"><em class="icon_img icon_btimebest"></em><strong>[싱갤]</strong> 은꼴 화보 모음 최신</a><a class="reply_numbox" href="#"><span class="reply_num">[7]</span></a></td>
\t<td class="gall_date" title="2026-12-30 01:02:03">01:02</td>
\t<td class="gall_count">100</td>
\t<td class="gall_recommend">5</td>
</tr>`;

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
          calls.waitSelector.push({ sel, timeout: o?.timeout, state: o?.state });
          if (def.selectorMissing) throw new Error('timeout');
          return {};
        },
        async title() { return pick(def.titles ?? def.title ?? ''); },
        async content() { return pick(def.htmls ?? def.html ?? ''); },
        async url() { return def.url ?? DC_BROWSER_URL; },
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

/* ───────────── 판정: 실제 실시간 베스트 vs Cloudflare 챌린지(403 · Just a moment...) ───────────── */

test('v4.8.6 dcinside 판정: 실제 dcbest fixture 는 성공 · 게시글 행(tr.ub-content.us-post)을 읽는다', () => {
  const html = fixture('dcinside-dcbest.html');
  assert.equal(hasDcinsideListMarkup(html), true);
  const v = classifyDcinsideHtml({ status: 200, title: LIVE_TITLE, html });
  assert.equal(v.ok, true);
  assert.equal(v.challenge, false);
  assert.equal(v.bytes, Buffer.byteLength(html));
  assert.equal(parseDcinside(html).length, 5);
});

test('v4.8.6 dcinside 판정: 403 · Just a moment... · 작은 Cloudflare 표시는 챌린지', () => {
  // 2026-12-30 12:46 갤럭시북 실측 — HTTP 403 · 'Just a moment...' · 5,640 bytes
  const v403 = classifyDcinsideHtml({ status: 403, title: 'Just a moment...', html: CHALLENGE_PAGE });
  assert.equal(v403.ok, false);
  assert.equal(v403.challenge, true);
  assert.ok(v403.reason.includes('Just a moment'));
  // HTTP 200 이어도 제목이 보안 확인 페이지면 챌린지
  assert.equal(classifyDcinsideHtml({ status: 200, title: 'Just a moment...', html: '<html></html>' }).challenge, true);
  assert.equal(classifyDcinsideHtml({ status: 200, title: 'Attention Required! | Cloudflare', html: '<html></html>' }).challenge, true);
  assert.equal(classifyDcinsideHtml({ status: 200, title: '잠시만 기다리십시오...', html: '<html></html>' }).challenge, true);
  assert.equal(classifyDcinsideHtml({ status: 200, title: '접속 전에 보안 확인이 필요합니다 | 디시인사이드', html: '<html></html>' }).challenge, true);
  // 제목이 없어도 HTTP 403 이면 챌린지
  const vNoTitle = classifyDcinsideHtml({ status: 403, title: '', html: '<html><body>Forbidden</body></html>' });
  assert.equal(vNoTitle.challenge, true);
  assert.ok(vNoTitle.reason.includes('403'));
  // 작은 본문에 Cloudflare 흔적
  assert.equal(classifyDcinsideHtml({ status: 200, title: '', html: '<html><body><div class="cf-chl-widget">…</div></body></html>' }).challenge, true);
  assert.equal(classifyDcinsideHtml({ status: 200, title: '', html: '<html><body><script src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform/x.js"></script></body></html>' }).challenge, true);
  // 429/503 도 챌린지
  assert.equal(classifyDcinsideHtml({ status: 503, title: '', html: '<html></html>' }).challenge, true);
});

test('v4.8.6 dcinside 판정: 챌린지를 스스로 통과해 목록이 그려지면 최초 응답 status(403)가 남아 있어도 성공', () => {
  const html = fixture('dcinside-dcbest.html');
  const v = classifyDcinsideHtml({ status: 403, title: LIVE_TITLE, html });
  assert.equal(v.ok, true);
  // 실제 목록에 Cloudflare 스크립트 주석이 들어 있어도 게시글 행이 있으면 오탐 없음
  const big = html.replace('<body>', '<body><!-- challenges.cloudflare.com cf-chl challenge-platform -->' + ' '.repeat(120000));
  assert.equal(classifyDcinsideHtml({ status: 200, title: LIVE_TITLE, html: big }).ok, true);
  // turnstile 설정 키("turnstile": …)가 정상 페이지에 있어도 챌린지로 보지 않는다
  const cfg = '<html><head><title>실시간 베스트 갤러리</title></head><body><script>const c = {\\"turnstile\\":{\\"siteKey\\":\\"x\\"}};</script></body></html>';
  assert.equal(classifyDcinsideHtml({ status: 200, title: '실시간 베스트 갤러리', html: cfg }).challenge, false);
});

test("v4.8.6 dcinside 판정: 게시글 행도 챌린지 표시도 없으면 '목록 없음' 실패(차단 아님)", () => {
  const v = classifyDcinsideHtml({ status: 200, title: '디시인사이드', html: '<html><body>점검 중입니다</body></html>' });
  assert.equal(v.ok, false);
  assert.equal(v.challenge, false);
  assert.ok(/us-post/.test(v.reason));
});

/* ───────────── 실행 옵션(headless 기본 · headed · offscreen) · 브라우저 후보 · 전용 프로필 ───────────── */

test('v4.8.6 dcinside 실행 옵션: 기본 headless:true · --headed 는 headless:false · --offscreen 은 화면 밖 인자', () => {
  assert.deepEqual(DC_VISIBLE_ARGS, ['--window-size=1366,900', '--no-first-run', '--no-default-browser-check']);
  assert.deepEqual(DC_OFFSCREEN_ARGS, ['--window-position=-32000,-32000', '--window-size=1366,900', '--no-first-run', '--no-default-browser-check']);
  const base = launchBaseOptions();
  assert.equal(base.headless, true, '기본은 headless:true');
  assert.deepEqual(base.args.slice(0, 3), DC_VISIBLE_ARGS);
  assert.equal(base.args.includes('--window-position=-32000,-32000'), false);
  assert.equal(base.locale, 'ko-KR');
  assert.equal(base.timezoneId, 'Asia/Seoul');
  assert.deepEqual(base.viewport, { width: 1366, height: 900 });
  // --headed: 눈에 보이는 창 (headless:false · 화면 밖 위치 인자 없음)
  const headed = launchBaseOptions({ headless: false });
  assert.equal(headed.headless, false);
  assert.equal(headed.args.includes('--window-position=-32000,-32000'), false);
  // --offscreen: headless:false 강제 + 화면 밖 위치 인자
  const off = launchBaseOptions({ offscreen: true });
  assert.equal(off.headless, false, 'offscreen 은 headless:false 로 연다');
  assert.deepEqual(off.args.slice(0, 4), DC_OFFSCREEN_ARGS);
  assert.equal(launchBaseOptions({ headless: true, offscreen: true }).headless, false);
});

test('v4.8.6 브라우저 후보: 실제 Chrome → Edge 우선, 내장 chromium 은 마지막 · DC_BROWSER_EXECUTABLE 이 있으면 맨 앞', () => {
  assert.deepEqual(DC_BROWSER_CHANNELS, ['chrome', 'msedge']);
  const def = browserLaunchCandidates({});
  assert.deepEqual(def.map((c) => c.label), ['chrome', 'msedge', 'bundled-chromium']);
  assert.deepEqual(def[0].opts, { channel: 'chrome' });
  assert.deepEqual(def[1].opts, { channel: 'msedge' });
  assert.deepEqual(def[2].opts, {}, '내장 chromium 은 channel 없이');
  const withExe = browserLaunchCandidates({ DC_BROWSER_EXECUTABLE: 'C:\\Chrome\\chrome.exe' });
  assert.equal(withExe[0].label, 'executable');
  assert.equal(withExe[0].opts.executablePath, 'C:\\Chrome\\chrome.exe');
  assert.equal(withExe.length, 4);
});

test('v4.8.6 전용 프로필/상수: collector/.dcinside_profile · tr.ub-content.us-post · 15초 · 브라우저 없음 쿨다운 90분', () => {
  assert.equal(DC_BROWSER_PROFILE_DIR, path.join(__dirname, '.dcinside_profile'));
  assert.equal(DC_BROWSER_URL, 'https://gall.dcinside.com/board/lists/?id=dcbest');
  assert.equal(DC_LIST_SELECTOR, 'tr.ub-content.us-post');
  assert.equal(DC_SELECTOR_TIMEOUT_MS, 15000);
  assert.equal(DC_NAV_TIMEOUT_MS, 25000);
  assert.equal(DC_UNAVAILABLE_COOLDOWN_MS, 90 * 60 * 1000);
});

/* ───────────── 수집 흐름 (가짜 Playwright 주입 · 네트워크 0) ───────────── */

test('v4.8.6 브라우저 수집 성공: headless:true 기본 1회 · goto 1회 · tr.ub-content.us-post 대기 · 컨텍스트 닫힘', async () => {
  const html = fixture('dcinside-dcbest.html');
  const deps = fakeDeps({ pages: [{ status: 200, title: LIVE_TITLE, html, channel: 'msedge' }] });
  const res = await collectDcinsideViaBrowser({ _deps: deps, headless: true, offscreen: false });
  assert.equal(res.ok, true);
  assert.equal(res.via, 'browser');
  assert.equal(res.channel, 'msedge');
  assert.equal(res.status, 200);
  assert.equal(res.text, html);
  assert.equal(res.bytes, Buffer.byteLength(html));
  assert.equal(deps.calls.goto.length, 1, '1회 1페이지 · 재시도 없음');
  assert.equal(deps.calls.goto[0], DC_BROWSER_URL);
  assert.equal(deps.calls.goto[0].includes('page=2'), false, 'dcbest 1페이지 고정');
  assert.equal(deps.calls.waitSelector.length, 1);
  assert.equal(deps.calls.waitSelector[0].sel, 'tr.ub-content.us-post');
  assert.equal(deps.calls.waitSelector[0].timeout, 15000);
  assert.equal(deps.calls.waitSelector[0].state, 'attached');
  assert.equal(deps.calls.launch.length, 1);
  assert.equal(deps.calls.launch[0].headless, true, '기본 headless:true');
  assert.equal(deps.calls.launch[0].offscreen, false);
  assert.equal(deps.calls.launch[0].profileDir, DC_BROWSER_PROFILE_DIR);
  assert.equal(deps.calls.close, 1, '성공해도 브라우저 컨텍스트를 닫는다');
  assert.equal(parseDcinside(res.text).length, 5);
});

test('v4.8.6 브라우저 수집: --headed / --offscreen 옵션은 launch 옵션에 그대로 전달', async () => {
  const html = fixture('dcinside-dcbest.html');
  const d1 = fakeDeps({ pages: [{ status: 200, title: LIVE_TITLE, html }] });
  await collectDcinsideViaBrowser({ _deps: d1, headless: false, offscreen: false });
  assert.equal(d1.calls.launch[0].headless, false);
  assert.equal(d1.calls.launch[0].offscreen, false);
  const d2 = fakeDeps({ pages: [{ status: 200, title: LIVE_TITLE, html }] });
  await collectDcinsideViaBrowser({ _deps: d2, headless: false, offscreen: true });
  assert.equal(d2.calls.launch[0].headless, false);
  assert.equal(d2.calls.launch[0].offscreen, true);
});

test('v4.8.6 브라우저 수집: 403 · Just a moment... 챌린지는 자동 재시도 없이 challenge 실패(httpStatus 403)', async () => {
  const deps = fakeDeps({ pages: [{ status: 403, title: 'Just a moment...', html: CHALLENGE_PAGE, selectorMissing: true }] });
  const res = await collectDcinsideViaBrowser({ _deps: deps, headless: true, offscreen: false });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, true);
  assert.equal(res.httpStatus, 403);
  assert.ok(res.message.includes('보안 챌린지'));
  assert.equal(deps.calls.goto.length, 1, '재시도 없음');
  assert.equal(deps.calls.close, 1);
});

test('v4.8.6 브라우저 수집: 보안 페이지가 스스로 통과해 다시 그려진 경우(같은 1회 방문) 성공', async () => {
  const html = fixture('dcinside-dcbest.html');
  const deps = fakeDeps({
    pages: [{
      status: 403,
      titles: ['Just a moment...', LIVE_TITLE],
      htmls: [CHALLENGE_PAGE, html],
    }],
  });
  const res = await collectDcinsideViaBrowser({ _deps: deps, headless: true, offscreen: false });
  assert.equal(res.ok, true);
  assert.equal(res.text, html);
  assert.equal(deps.calls.goto.length, 1);
});

test('v4.8.6 브라우저 수집: playwright-core 없음 → 요청 0 · unavailable · 90분 쿨다운(조용히 스킵)', async () => {
  const deps = fakeDeps({ loadReturns: { pw: null, tried: ['playwright-core: ERR_MODULE_NOT_FOUND'] } });
  const res = await collectDcinsideViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 90 * 60 * 1000);
  assert.ok(res.message.includes('playwright-core'));
  assert.equal(deps.calls.launch.length, 0, '브라우저 실행 시도 없음');
  assert.equal(deps.calls.goto.length, 0, '사이트 요청 0');
});

test('v4.8.6 브라우저 수집: Chrome/Edge 실행 실패(비대화형 세션 등) → unavailable · 90분 쿨다운 · 페이지 열지 않음', async () => {
  const deps = fakeDeps({ launchError: new Error('Chrome/Edge 실행 실패 — chrome: not found / msedge: not found / bundled-chromium: not found') });
  const res = await collectDcinsideViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 90 * 60 * 1000);
  assert.ok(res.hint.includes('대화형'));
  assert.equal(deps.calls.launch.length, 1, '후보 시도는 defaultLaunch 내부 몫 — 여기선 1회 호출');
  assert.equal(deps.calls.goto.length, 0);
});

test('v4.8.6 브라우저 수집: 페이지 열기 타임아웃 → 재시도 없이 실패 · 컨텍스트는 닫힘', async () => {
  const deps = fakeDeps({ pages: [{ gotoError: Object.assign(new Error('page.goto: Timeout 25000ms exceeded'), { httpStatus: null }) }] });
  const res = await collectDcinsideViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.ok(res.message.includes('페이지 열기 실패'));
  assert.equal(deps.calls.goto.length, 1);
  assert.equal(deps.calls.close, 1);
});

test('v4.8.6 브라우저 수집: 게시글 행 없음(차단 표시도 없음) → challenge 아님 · 실패', async () => {
  const deps = fakeDeps({ pages: [{ status: 200, title: '디시인사이드', html: '<html><body>점검 중입니다</body></html>', selectorMissing: true }] });
  const res = await collectDcinsideViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.equal(res.httpStatus, 200);
  assert.ok(res.message.includes('목록 없음'));
});

test('v4.8.6 브라우저 수집: 성공 HTML 은 기존 parseDcinside 그대로 — 성인·NSFW 하드 필터 유지', async () => {
  const html = fixture('dcinside-dcbest.html').replace('</body>', `${ADULT_ROW}\n</body>`);
  const deps = fakeDeps({ pages: [{ status: 200, title: LIVE_TITLE, html }] });
  const res = await collectDcinsideViaBrowser({ _deps: deps, headless: true, offscreen: false });
  assert.equal(res.ok, true);
  const items = parseDcinside(res.text);
  assert.equal(items.length, 5, '성인 행(999999 · 은꼴)은 하드 제외 · 나머지 5건 그대로');
  assert.equal(items.some((it) => it.id === 'dcinside-999999'), false);
  assert.equal(isAdultNsfw('은꼴 화보 모음 최신', '싱갤'), true);
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')));
  assert.ok(items.every((it) => it.site === 'dcinside' && /^dcinside-\d+$/.test(it.id)));
});

test('v4.8.6 warmup: 보이는 창(offscreen:false · headless:false) 1회 · 목록이 열리면 통과로 닫는다', async () => {
  const html = fixture('dcinside-dcbest.html');
  const deps = fakeDeps({ pages: [{ status: 200, title: LIVE_TITLE, html }] });
  const r = await warmupDcinside({ _deps: deps, pollMs: 5 });
  assert.equal(r.ok, true);
  assert.equal(r.cleared, true);
  assert.equal(deps.calls.launch[0].headless, false);
  assert.equal(deps.calls.launch[0].offscreen, false, 'warmup 은 보이는 창');
  assert.equal(deps.calls.goto.length, 1);
  assert.equal(deps.calls.close, 1);
});

test('v4.8.6 warmup: 사람이 창을 닫으면 통과 못 했다고 보고', async () => {
  const deps = fakeDeps({ pages: [{ closed: true }] });
  const r = await warmupDcinside({ _deps: deps, pollMs: 5 });
  assert.equal(r.ok, true);
  assert.equal(r.cleared, false);
});

/* ───────────── collect.mjs 최소 연결 (성공 후 90분 · 챌린지 120→240분 백오프 · 1페이지 · 브라우저만) ───────────── */

test('v4.8.6 dcinside 사이트 정의: 성공 후 90분 · 챌린지 120분→최대 240분 백오프 · 1페이지 · skipOnBlock 없음', () => {
  const site = buildSites().find((s) => s.id === 'dcinside');
  assert.deepEqual(site.cooldown, { okIntervalMs: 90 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 });
  const T = '2026-12-30T04:00:00.000Z';
  const at = Date.parse(T);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: true, checkedAt: T }), at + 90 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 1 }), at + 120 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 2 }), at + 240 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 403, blockedStreak: 9 }), at + 240 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 1), 120 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 2), 240 * 60 * 1000);
  assert.equal(blockBackoffMs(site.cooldown, 5), 240 * 60 * 1000);
  // 브라우저/playwright 없음(cooldownMs 90분) → main 이 저장한 cooldownUntil 을 그대로 따른다
  const until = '2026-12-30T06:00:00.000Z';
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: null, cooldownUntil: until }), Date.parse(until));
  assert.equal(site.pages, undefined, '1페이지 유지');
  assert.equal(site.skipOnBlock, undefined);
  assert.equal(site.url, 'https://gall.dcinside.com/board/lists/?id=dcbest');
  assert.equal(site.group, 'humor');
  assert.equal(site.name, '디시인사이드');
  assert.equal(site.short, '디시');
});

test('v4.8.6 collect.mjs: dcinside 는 브라우저 수집만 · parseDcinside 그대로 · 나머지 27곳 로직은 그대로', () => {
  const src = readFileSync(path.join(__dirname, 'collect.mjs'), 'utf8');
  assert.ok(src.includes("from './dcinside_browser.mjs'"));
  assert.ok(src.includes('collectDcinsideViaBrowser({ url: this.url })'));
  assert.ok(src.includes('parseDcinside(res.text)'));
  assert.ok(src.includes('function parseDcinside(html)'));
  // dcinside 는 더 이상 1~3페이지 fetch 경로(collectPaged + parseDcinside)를 타지 않는다
  assert.equal(src.includes('`${this.url}&page=${p}`), fetchPage: (u) => fetchText(u), parse: parseDcinside'), false);
  assert.equal(/collectPaged\([^\n]*parseDcinside/.test(src), false);
  // v4.8.6 현재 28곳 그대로(dcinside 는 브라우저 수집) · 아카라이브·딜바다 등 다른 사이트의 페이지 수집은 유지
  assert.equal(buildSites().length, 28);
  assert.equal(buildSites().find((s) => s.id === 'dcinside').collect.toString().includes('collectDcinsideViaBrowser'), true);
  const byId = Object.fromEntries(buildSites().map((s) => [s.id, s]));
  assert.equal(byId.arcalive.pages, 3);
  assert.equal(byId.dealbada.pages, 3);
  assert.equal(byId.quasarzone.pages, undefined);
  assert.equal(byId.fmkorea.pages, undefined);
});

test('v4.8.6 dcinside 브라우저 CLI 옵션 파싱', () => {
  assert.deepEqual(parseDcinsideBrowserCli(['--check']), { check: true, warmup: false, headed: false, offscreen: false, help: false });
  assert.deepEqual(parseDcinsideBrowserCli(['--check', '--headed']), { check: true, warmup: false, headed: true, offscreen: false, help: false });
  assert.deepEqual(parseDcinsideBrowserCli(['--check', '--offscreen']), { check: true, warmup: false, headed: false, offscreen: true, help: false });
  assert.deepEqual(parseDcinsideBrowserCli(['--warmup']), { check: false, warmup: true, headed: false, offscreen: false, help: false });
  assert.equal(parseDcinsideBrowserCli(['--help']).help, true);
  assert.equal(parseDcinsideBrowserCli(['-h']).help, true);
  assert.equal(parseDcinsideBrowserCli([]).check, false);
});
