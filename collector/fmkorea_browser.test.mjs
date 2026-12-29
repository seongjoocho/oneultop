import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  FM_BROWSER_URL,
  FM_BROWSER_CHANNELS,
  FM_UNAVAILABLE_COOLDOWN_MS,
  FM_LIST_SELECTOR,
  hasFmkoreaListMarkup,
  classifyFmkoreaHtml,
  browserLaunchCandidates,
  collectFmkoreaViaBrowser,
  parseFmkoreaBrowserCli,
  FM_BROWSER_PROFILE_DIR,
} from './fmkorea_browser.mjs';
import { buildSites, cooldownUntilMs, parseFmkorea } from './collect.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

const SECURITY_PAGE = `<!doctype html><html><head><title>에펨코리아 보안 시스템</title></head><body>
<div class="cf-turnstile" data-sitekey="0x4AAAAAAACk1HozppA32-DV" data-callback="onTurnstileSuccess"></div>
<b>에펨코리아 보안 시스템</b><br>사람인지 확인이 완료되면 사이트에 자동으로 접속됩니다.
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
</body></html>`;

function fakeDeps({ pages = [], loadReturns = null, launchError = null, pw = { chromium: {} } } = {}) {
  const calls = { load: 0, launch: [], goto: [], waitSelector: 0, close: 0 };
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
      let visits = 0;
      const pick = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
      const page = {
        async goto(url) {
          calls.goto.push(url);
          visits += 1;
          if (def.gotoError) throw def.gotoError;
          return { status: () => def.status ?? 200 };
        },
        async waitForSelector(sel) {
          calls.waitSelector += 1;
          assert.equal(sel, FM_LIST_SELECTOR);
          if (def.selectorMissing) throw new Error('timeout');
          return {};
        },
        async title() { return pick(def.titles ?? def.title ?? ''); },
        async content() { return pick(def.htmls ?? def.html ?? ''); },
        async url() { return def.url ?? urlOf(def); },
      };
      const context = {
        pages: () => [page],
        newPage: async () => page,
        close: async () => { calls.close += 1; },
        isClosed: () => false,
      };
      return { context, channel: def.channel ?? 'chrome' };
    },
  };
  return deps;
}
const urlOf = (def) => def.url ?? FM_BROWSER_URL;

/* ───────────── 판정: 실제 목록 vs 에펨 보안 시스템(430/435 · Turnstile) ───────────── */

test('v4.8.2 fmkorea 판정: 실제 베스트 fixture 는 성공 · 목록 마크업(h3.title)을 읽는다', () => {
  const html = fixture('fmkorea-best.html');
  assert.equal(hasFmkoreaListMarkup(html), true);
  const v = classifyFmkoreaHtml({ status: 200, title: '포텐 터짐 최신순 - 에펨코리아', html });
  assert.equal(v.ok, true);
  assert.equal(v.challenge, false);
  assert.equal(parseFmkorea(html).length, 4);
});

test('v4.8.2 fmkorea 판정: 보안 시스템 페이지(HTTP 435/430 · 제목 · Turnstile 표시)는 챌린지', () => {
  // 보안 시스템 페이지 (HTTP 435/430)
  for (const st of [435, 430]) {
    const v = classifyFmkoreaHtml({ status: st, title: '에펨코리아 보안 시스템', html: SECURITY_PAGE });
    assert.equal(v.ok, false);
    assert.equal(v.challenge, true);
    assert.ok(v.reason.includes(String(st)));
  }
  // HTTP 200 이어도 제목이 보안 시스템이면 챌린지
  assert.equal(classifyFmkoreaHtml({ status: 200, title: '에펨코리아 보안 시스템', html: '<html>…</html>' }).challenge, true);
  // 작은 본문에 Turnstile 흔적
  assert.equal(classifyFmkoreaHtml({ status: 200, title: '', html: '<html><body><div class="cf-chl-widget">…</div></body></html>' }).challenge, true);
  // Cloudflare 'Just a moment...'
  assert.equal(classifyFmkoreaHtml({ status: 503, title: 'Just a moment...', html: '<html><body>challenges.cloudflare.com/turnstile</body></html>' }).challenge, true);
});

test('v4.8.2 fmkorea 판정: Turnstile 통과 후 목록이 그려지면 최초 응답 status(430/435)가 남아 있어도 성공', () => {
  const html = fixture('fmkorea-best.html');
  const v = classifyFmkoreaHtml({ status: 430, title: '포텐 터짐 최신순 - 에펨코리아', html });
  assert.equal(v.ok, true);
  // 실제 목록(큰 HTML)에 Turnstile 위젯 주석이 들어 있어도 목록 마크업이 있으면 오탐 없음
  const big = html.replace('<body>', '<body><!-- Turnstile challenges.cloudflare.com/turnstile -->');
  assert.equal(classifyFmkoreaHtml({ status: 200, title: '포텐 터짐 최신순 - 에펨코리아', html: big }).ok, true);
});

test("v4.8.2 fmkorea 판정: 목록 마크업도 챌린지 표시도 없으면 '목록 없음' 실패(차단 아님)", () => {
  const v = classifyFmkoreaHtml({ status: 200, title: '에펨코리아', html: '<html><body>점검 중입니다</body></html>' });
  assert.equal(v.ok, false);
  assert.equal(v.challenge, false);
  assert.ok(/h3\.title/.test(v.reason));
});

/* ───────────── 브라우저 후보 · Playwright 로딩 ───────────── */

test('v4.8.2 브라우저 후보: 실제 Chrome → Edge 우선, 내장 chromium 은 마지막 · FM_BROWSER_EXECUTABLE 이 있으면 맨 앞', () => {
  assert.deepEqual(FM_BROWSER_CHANNELS, ['chrome', 'msedge']);
  const def = browserLaunchCandidates({});
  assert.deepEqual(def.map((c) => c.label), ['chrome', 'msedge', 'bundled-chromium']);
  assert.deepEqual(def[0].opts, { channel: 'chrome' });
  assert.deepEqual(def[1].opts, { channel: 'msedge' });
  assert.deepEqual(def[2].opts, {}, '내장 chromium 은 channel 없이');
  const withExe = browserLaunchCandidates({ FM_BROWSER_EXECUTABLE: 'C:\\Chrome\\chrome.exe' });
  assert.equal(withExe[0].label, 'executable');
  assert.equal(withExe[0].opts.executablePath, 'C:\\Chrome\\chrome.exe');
  assert.equal(withExe.length, 4);
});

test('v4.8.2 전용 프로필 경로: collector/.fmkorea_profile (사용자 기본 Chrome 프로필 미사용)', () => {
  assert.equal(FM_BROWSER_PROFILE_DIR, path.join(__dirname, '.fmkorea_profile'));
  assert.equal(FM_BROWSER_URL, 'https://www.fmkorea.com/best');
  assert.equal(FM_UNAVAILABLE_COOLDOWN_MS, 90 * 60 * 1000);
});

/* ───────────── 수집 흐름 (가짜 Playwright 주입 · 네트워크 0) ───────────── */

test('v4.8.2 브라우저 수집 성공: 1회만 열고(goto 1회) 목록 HTML 반환 · 컨텍스트 닫힘', async () => {
  const html = fixture('fmkorea-best.html');
  const deps = fakeDeps({ pages: [{ status: 200, title: '포텐 터짐 최신순 - 에펨코리아', html, channel: 'msedge' }] });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, true);
  assert.equal(res.via, 'browser');
  assert.equal(res.channel, 'msedge');
  assert.equal(res.status, 200);
  assert.equal(res.text, html);
  assert.equal(res.bytes, Buffer.byteLength(html));
  assert.equal(deps.calls.goto.length, 1, '1회 1페이지 · 재시도 없음');
  assert.equal(deps.calls.goto[0], FM_BROWSER_URL);
  assert.equal(deps.calls.waitSelector, 1);
  assert.equal(deps.calls.close, 1, '성공해도 브라우저 컨텍스트를 닫는다');
  assert.equal(parseFmkorea(res.text).length, 4);
});

test('v4.8.2 브라우저 수집: 보안 시스템(435/430)이 남으면 자동 재시도 없이 챌린지 실패(httpStatus 435)', async () => {
  const deps = fakeDeps({ pages: [{ status: 435, title: '에펨코리아 보안 시스템', html: SECURITY_PAGE, selectorMissing: true }] });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, true);
  assert.equal(res.httpStatus, 435);
  assert.ok(res.message.includes('보안 챌린지'));
  assert.equal(deps.calls.goto.length, 1, '재시도 없음');
  assert.equal(deps.calls.close, 1);
});

test('v4.8.2 브라우저 수집: 보안 페이지가 스스로 통과해 다시 그려진 경우(같은 1회 방문) 성공', async () => {
  const html = fixture('fmkorea-best.html');
  const deps = fakeDeps({
    pages: [{
      status: 430,
      titles: ['에펨코리아 보안 시스템', '포텐 터짐 최신순 - 에펨코리아'],
      htmls: [SECURITY_PAGE, html],
    }],
  });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, true);
  assert.equal(res.text, html);
  assert.equal(deps.calls.goto.length, 1);
});

test('v4.8.2 브라우저 수집: playwright-core 없음 → 요청 0 · unavailable · 90분 쿨다운(조용히 스킵)', async () => {
  const deps = fakeDeps({ loadReturns: { pw: null, tried: ['playwright-core: ERR_MODULE_NOT_FOUND'] } });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 90 * 60 * 1000);
  assert.ok(res.message.includes('playwright-core'));
  assert.equal(deps.calls.launch.length, 0, '브라우저 실행 시도 없음');
  assert.equal(deps.calls.goto.length, 0, '사이트 요청 0');
});

test('v4.8.2 브라우저 수집: Chrome/Edge 실행 실패 → unavailable · 90분 쿨다운 · 페이지 열지 않음', async () => {
  const deps = fakeDeps({ launchError: new Error('Chrome/Edge 실행 실패 — chrome: not found / msedge: not found / bundled-chromium: not found') });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.unavailable, true);
  assert.equal(res.cooldownMs, 90 * 60 * 1000);
  assert.equal(deps.calls.launch.length, 1, '후보 시도는 defaultLaunch 내부 몫 — 여기선 1회 호출');
  assert.equal(deps.calls.goto.length, 0);
});

test('v4.8.2 브라우저 수집: 페이지 열기 타임아웃 → 재시도 없이 실패 · 컨텍스트는 닫힘', async () => {
  const deps = fakeDeps({ pages: [{ gotoError: Object.assign(new Error('page.goto: Timeout 25000ms exceeded'), { httpStatus: null }) }] });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.ok(res.message.includes('페이지 열기 실패'));
  assert.equal(deps.calls.goto.length, 1);
  assert.equal(deps.calls.close, 1);
});

test('v4.8.2 브라우저 수집: 목록 마크업 없음(차단 표시도 없음) → challenge 아님 · 실패', async () => {
  const deps = fakeDeps({ pages: [{ status: 200, title: '에펨코리아', html: '<html><body>점검 중입니다</body></html>', selectorMissing: true }] });
  const res = await collectFmkoreaViaBrowser({ _deps: deps });
  assert.equal(res.ok, false);
  assert.equal(res.challenge, false);
  assert.equal(res.httpStatus, 200);
  assert.ok(res.message.includes('목록 없음'));
});

/* ───────────── collect.mjs 최소 연결 (쿨다운 90분 / 120→240분 · curl 폴백 제거) ───────────── */

test('v4.8.2 fmkorea 사이트 정의: 성공 후 90분 · 차단 시 120분→최대 240분 백오프', () => {
  const site = buildSites().find((s) => s.id === 'fmkorea');
  assert.deepEqual(site.cooldown, { okIntervalMs: 90 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 });
  const T = '2026-12-29T10:00:00.000Z';
  const at = Date.parse(T);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: true, checkedAt: T }), at + 90 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 1 }), at + 120 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 2 }), at + 240 * 60 * 1000);
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 9 }), at + 240 * 60 * 1000);
  // 브라우저 없음(비차단 실패)은 cooldownUntil 이 저장돼 있으면 그 값을 그대로 따른다(90분 스킵)
  const until = '2026-12-29T11:30:00.000Z';
  assert.equal(cooldownUntilMs(site.cooldown, { ok: false, checkedAt: T, httpStatus: null, cooldownUntil: until }), Date.parse(until));
  assert.equal(site.pages, undefined, '1페이지 유지');
  assert.equal(site.skipOnBlock, undefined);
});

test('v4.8.2 collect.mjs: fmkorea 는 브라우저 수집만 · curlFetchFmkorea/FM_CHALLENGE_RE 제거 · 나머지 사이트 로직은 그대로', () => {
  const src = readFileSync(path.join(__dirname, 'collect.mjs'), 'utf8');
  assert.ok(src.includes("from './fmkorea_browser.mjs'"));
  assert.ok(src.includes('collectFmkoreaViaBrowser({ url: this.url })'));
  assert.equal(/function\s+curlFetchFmkorea\b/.test(src), false, 'fmkorea 전용 curl 폴백 함수는 제거됐다');
  assert.equal(/const\s+FM_CHALLENGE_RE\b/.test(src), false);
  assert.equal(src.includes('curlFetchFmkorea(this.url)'), false);
  // 다른 사이트는 한 곳도 손대지 않았는지 — v4.8.5 현재 사이트 정의 28곳(fmkorea 는 그대로 브라우저 수집)
  assert.equal(buildSites().length, 28);
  assert.equal(buildSites().find((s) => s.id === 'fmkorea').collect.toString().includes('collectFmkoreaViaBrowser'), true);
  // 공용 curl 폴백(국내 전용 5곳)은 유지
  assert.ok(src.includes('curlFetchDomestic'));
  assert.ok(src.includes('parseCurlOutput'));
});

test('v4.8.2 브라우저 CLI 옵션 파싱', () => {
  assert.deepEqual(parseFmkoreaBrowserCli(['--check']), { check: true, warmup: false, headed: false, help: false });
  assert.deepEqual(parseFmkoreaBrowserCli(['--warmup']), { check: false, warmup: true, headed: false, help: false });
  assert.equal(parseFmkoreaBrowserCli(['--check', '--headed']).headed, true);
  assert.equal(parseFmkoreaBrowserCli(['--help']).help, true);
  assert.equal(parseFmkoreaBrowserCli([]).check, false);
});
