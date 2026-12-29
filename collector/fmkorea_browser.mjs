#!/usr/bin/env node
/**
 * 오늘의탑 v4.8.2 — 에펨코리아(fmkorea) 전용 '실제 Chrome/Edge' 수집 모듈
 * ------------------------------------------------------------------------------
 * 배경: 2026-12-29 06:45 KST 이후 fmkorea 는 curl.exe·Node fetch 로 HTTP 430/435
 *       ('에펨코리아 보안 시스템' — Cloudflare Turnstile)만 돌려준다.
 *       이 보안 확인은 실제 브라우저의 JS 로 통과하는 공개 페이지 확인이므로,
 *       갤럭시북에 설치된 실제 Chrome/Edge(channel chrome → msedge)로 이 페이지만 연다.
 *
 * 안전장치:
 *  - 1회 실행에 1페이지(https://www.fmkorea.com/best)만 · 새로고침·다음 페이지 없음.
 *  - 내부 자동 재시도 0회. 챌린지가 남아 있으면 그대로 실패를 돌려주고
 *    collect.mjs 의 쿨다운(차단 백오프 120→240분)이 다음 시도를 막는다.
 *  - Playwright(playwright-core)는 동적 import 로만 불러온다 → 미설치여도 나머지 24곳 수집은 그대로 동작.
 *  - 프로필은 전용 폴더 collector/.fmkorea_profile/ 만 쓴다 (사용자 기본 Chrome 프로필 절대 미사용).
 *  - headless 에서 보안 확인을 통과하지 못하면 --warmup 으로 눈에 보이는 창을 1회 열어
 *    직접 통과하고, 그 쿠키를 전용 프로필에 남긴다.
 *
 * 설치(갤럭시북 · collector 폴더에서 1회):
 *   npm install --no-save playwright-core
 *
 * CLI:
 *   node collector/fmkorea_browser.mjs --check            headless 1회 확인 · feed.json 무수정
 *   node collector/fmkorea_browser.mjs --check --headed   같은 확인을 눈에 보이는 창으로
 *   node collector/fmkorea_browser.mjs --warmup           보이는 창 1회 · 보안 확인을 직접 1회 통과(쿠키 저장)
 *
 * 환경변수(선택):
 *   FM_BROWSER_EXECUTABLE=<chrome.exe 전체 경로>   비표준 설치 위치일 때
 *   FM_PLAYWRIGHT_PATH=<playwright-core 폴더>        로컬 검증·비표준 설치 경로
 *   FM_BROWSER_HEADLESS=0                            수집도 headless 끄고 창 띄우기
 */

import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const FM_BROWSER_URL = 'https://www.fmkorea.com/best';
export const FM_BROWSER_PROFILE_DIR = path.join(__dirname, '.fmkorea_profile');
/** 실제 브라우저 채널 우선순위 — 갤럭시북엔 Chrome 또는 Edge 가 설치돼 있다 */
export const FM_BROWSER_CHANNELS = ['chrome', 'msedge'];
export const FM_LIST_SELECTOR = 'h3.title';
export const FM_NAV_TIMEOUT_MS = 25000;
export const FM_SELECTOR_TIMEOUT_MS = 15000;
export const FM_WARMUP_MAX_MS = 300000;
/** playwright-core 또는 Chrome/Edge 가 없을 때 — 이 시간 동안은 다시 시도하지 않고 조용히 건너뛴다 */
export const FM_UNAVAILABLE_COOLDOWN_MS = 90 * 60 * 1000;

const FM_CHALLENGE_TITLE_RE = /에펨코리아\s*보안\s*시스템|접속\s*전에\s*보안\s*확인|보안\s*검사|just a moment|attention required/i;
const FM_CHALLENGE_BODY_RE = /에펨코리아\s*보안\s*시스템|challenges\.cloudflare\.com\/turnstile|cf-turnstile|cf-chl|challenge-platform/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const oneLine = (err) => String((err && err.message) || err).split(/\r?\n/).filter(Boolean)[0] || '오류';

/* ─────────────────────────── 판정 (순수 함수) ─────────────────────────── */

/** 실제 베스트 목록의 제목 마크업(<h3 class="title">)이 있는지 — parseFmkorea 가 읽는 바로 그 마크업 */
export function hasFmkoreaListMarkup(html) {
  return /<h3\b[^>]*class=["'][^"']*\btitle\b[^"']*["'][^>]*>/i.test(String(html || ''));
}

/**
 * 브라우저가 최종적으로 받은 화면을 판정한다.
 *  - 목록 마크업이 보이면 status 와 무관하게 성공(에펨 보안 페이지는 HTTP 430/435 로 오지만,
 *    Turnstile 을 통과해 같은 문서가 다시 그려지면 최초 응답 status 는 430/435 인 채로 남기 때문).
 *  - 435/430 · 보안 시스템 title · 작은 본문의 Turnstile 표시 → challenge
 *  - 그 외 목록 마크업 없음 → 그냥 실패(마크업 변경·차단 페이지 등)
 */
export function classifyFmkoreaHtml({ status = 0, title = '', html = '' } = {}) {
  const text = String(html || '');
  const bytes = Buffer.byteLength(text);
  const t = String(title || '');
  const st = Number(status) || 0;
  if (hasFmkoreaListMarkup(text) && !FM_CHALLENGE_TITLE_RE.test(t)) return { ok: true, challenge: false, reason: null, bytes };
  if (st === 435 || st === 430) return { ok: false, challenge: true, reason: `HTTP ${st} · 에펨코리아 보안 시스템`, bytes };
  if (FM_CHALLENGE_TITLE_RE.test(t)) return { ok: false, challenge: true, reason: `보안 확인 페이지 (${t.slice(0, 40)})`, bytes };
  if (bytes < 120000 && FM_CHALLENGE_BODY_RE.test(text.slice(0, 8000))) return { ok: false, challenge: true, reason: 'Turnstile/Cloudflare 챌린지 표시', bytes };
  return { ok: false, challenge: false, reason: `목록 마크업(h3.title) 없음 · ${Math.round(bytes / 1024)}KB`, bytes };
}

/* ─────────────────────────── Playwright 로딩 / 브라우저 선택 ─────────────────────────── */

/**
 * playwright-core 를 동적 import 로 찾는다 (패키지 의존성 0 유지).
 * 순서: 일반 모듈 해석(collector/node_modules → <repo>/node_modules → 상위) →
 *       FM_PLAYWRIGHT_PATH → 전역 npm(%APPDATA%\npm\node_modules) → collector/node_modules 직접 경로.
 */
export async function loadPlaywright() {
  const tried = [];
  for (const spec of ['playwright-core', 'playwright']) {
    try {
      const mod = await import(spec);
      const pw = mod?.chromium ? mod : (mod?.default?.chromium ? mod.default : null);
      if (pw?.chromium) return { pw, spec };
      tried.push(`${spec}: chromium 없음`);
    } catch (err) {
      tried.push(`${spec}: ${err?.code || oneLine(err)}`);
    }
  }
  const dirs = [];
  if (process.env.FM_PLAYWRIGHT_PATH) dirs.push(process.env.FM_PLAYWRIGHT_PATH);
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'npm', 'node_modules', 'playwright-core'));
    dirs.push(path.join(process.env.APPDATA, 'npm', 'node_modules', 'playwright'));
  }
  dirs.push(path.join(__dirname, 'node_modules', 'playwright-core'));
  dirs.push(path.join(__dirname, 'node_modules', 'playwright'));
  dirs.push(path.join(__dirname, '..', 'node_modules', 'playwright-core'));
  dirs.push(path.join(__dirname, '..', 'node_modules', 'playwright'));
  for (const dir of dirs) {
    try {
      const req = createRequire(path.join(dir, 'package.json'));
      const pw = req(dir);
      if (pw?.chromium) return { pw, spec: dir };
      tried.push(`${dir}: chromium 없음`);
    } catch (err) {
      tried.push(`${dir}: ${err?.code || oneLine(err)}`);
    }
  }
  return { pw: null, tried };
}

/** 실행 후보: (선택) FM_BROWSER_EXECUTABLE → Chrome → Edge → Playwright 내장 chromium (마지막 수단) */
export function browserLaunchCandidates(env = process.env) {
  const list = [];
  if (env.FM_BROWSER_EXECUTABLE) list.push({ label: 'executable', opts: { executablePath: env.FM_BROWSER_EXECUTABLE } });
  for (const ch of FM_BROWSER_CHANNELS) list.push({ label: ch, opts: { channel: ch } });
  list.push({ label: 'bundled-chromium', opts: {} });
  return list;
}

function launchBaseOptions(headless) {
  const args = ['--no-first-run', '--no-default-browser-check'];
  /* root 로 도는 리눅스 검증 환경에서만 — Windows 갤럭시북에는 해당 없음(샌드박스 유지) */
  if (process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0) args.push('--no-sandbox');
  return {
    headless,
    viewport: { width: 1366, height: 900 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    acceptDownloads: false,
    args,
  };
}

async function defaultLaunch(pw, { profileDir, headless, extraArgs = [] }) {
  await mkdir(profileDir, { recursive: true });
  const base = launchBaseOptions(headless);
  const failures = [];
  for (const cand of browserLaunchCandidates()) {
    try {
      const context = await pw.chromium.launchPersistentContext(profileDir, {
        ...base,
        ...cand.opts,
        args: [...base.args, ...extraArgs],
      });
      return { context, channel: cand.label };
    } catch (err) {
      failures.push(`${cand.label}: ${oneLine(err).slice(0, 120)}`);
    }
  }
  throw new Error(`Chrome/Edge 실행 실패 — ${failures.join(' / ')}`);
}

async function safe(fn, fallback) {
  try { const v = await fn(); return v ?? fallback; } catch { return fallback; }
}

async function safeClose(context) {
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => context.close()).catch(() => {}),
      new Promise((resolve) => { timer = setTimeout(resolve, 5000); if (timer.unref) timer.unref(); }),
    ]);
  } catch { /* ignore */ } finally { if (timer) clearTimeout(timer); }
}

/**
 * 현재 화면의 title·url·HTML 을 읽는다. 에펨 보안(Turnstile)이 통과되면 페이지가 스스로 다시 그려지는데,
 * 그 순간과 겹치면 page.content() 가 'Execution context was destroyed' 로 던질 수 있어
 * 조금 기다렸다가 다시 읽는다(페이지 이동·요청을 새로 하지 않고 DOM 읽기만 재시도 — 최대 4회 · 짧게).
 */
async function readPageSnapshot(page, fallbackUrl, { tries = 4, waitMs = 600 } = {}) {
  let last = { title: '', html: '', url: fallbackUrl };
  for (let i = 0; i < tries; i++) {
    if (i > 0) await sleep(waitMs);
    const html = await safe(() => page.content(), '');
    const title = await safe(() => page.title(), '');
    const url = await safe(() => page.url(), fallbackUrl);
    last = { title, html, url };
    if (html) return last;
  }
  return last;
}

/* ─────────────────────────── 수집 (1회 · 1페이지) ─────────────────────────── */

/**
 * 실제 Chrome/Edge 로 https://www.fmkorea.com/best 를 1회 연다.
 *  - 반환 성공: { ok:true, status, text, bytes, ms, via:'browser', channel, title, url }
 *  - 챌린지:    { ok:false, challenge:true, httpStatus:435, message, hint, ... }  → collect.mjs 가 차단 백오프
 *  - 준비 안 됨: { ok:false, unavailable:true, cooldownMs, message, hint }        → 요청 없이 90분 조용히 스킵
 *  - 그 외 실패: { ok:false, challenge:false, message, ... }                      → 직전 수집분 stale 유지
 * _deps 는 단위 테스트용 주입(기본값은 실제 loadPlaywright / defaultLaunch).
 */
export async function collectFmkoreaViaBrowser({
  url = FM_BROWSER_URL,
  profileDir = FM_BROWSER_PROFILE_DIR,
  headless = process.env.FM_BROWSER_HEADLESS !== '0',
  timeoutMs = FM_NAV_TIMEOUT_MS,
  selectorTimeoutMs = FM_SELECTOR_TIMEOUT_MS,
  extraArgs = [],
  _deps = null,
} = {}) {
  const started = Date.now();
  const deps = _deps || { loadPlaywright, launch: defaultLaunch };
  let loaded;
  try { loaded = await deps.loadPlaywright(); } catch (err) { loaded = { pw: null, tried: [oneLine(err)] }; }
  if (!loaded?.pw) {
    return {
      ok: false, unavailable: true, challenge: false,
      cooldownMs: FM_UNAVAILABLE_COOLDOWN_MS,
      message: '브라우저 수집기 준비 안 됨 — playwright-core 또는 Chrome/Edge 없음',
      hint: 'collector 폴더에서 npm install --no-save playwright-core 후 다시 실행 (collector/README.md)',
      ms: Date.now() - started,
    };
  }
  let context = null;
  try {
    let launched;
    try {
      launched = await deps.launch(loaded.pw, { profileDir, headless, extraArgs });
    } catch (err) {
      return {
        ok: false, unavailable: true, challenge: false,
        cooldownMs: FM_UNAVAILABLE_COOLDOWN_MS,
        message: `브라우저 실행 실패 — ${oneLine(err).slice(0, 180)}`,
        hint: 'Chrome 또는 Edge 설치 · 전용 프로필(collector/.fmkorea_profile) 잠금 확인',
        ms: Date.now() - started,
      };
    }
    context = launched.context;
    const page = (typeof context.pages === 'function' && context.pages()[0]) || (await context.newPage());
    let resp = null;
    try {
      resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    } catch (err) {
      return {
        ok: false, challenge: false, httpStatus: Number(err?.httpStatus) || null,
        message: `페이지 열기 실패 — ${oneLine(err).slice(0, 160)}`,
        hint: '네트워크·타임아웃 — 다음 쿨다운 뒤 재시도',
        ms: Date.now() - started, via: 'browser', channel: launched.channel,
      };
    }
    /* 실제 목록(h3.title)이 나타날 때까지 잠깐 기다린다 — 에펨 보안(Turnstile) 페이지가
       스스로 통과하며 다시 그려지는 시간을 포함한다. 추가 이동·새로고침·재시도는 없다(이 대기 한 번뿐). */
    try { await page.waitForSelector(FM_LIST_SELECTOR, { timeout: selectorTimeoutMs }); } catch { /* 아래 HTML 로 판정 */ }
    const snap = await readPageSnapshot(page, url);
    const { title, html, url: finalUrl } = snap;
    const status = typeof resp?.status === 'function' ? resp.status() : (resp?.status ?? 0);
    const verdict = classifyFmkoreaHtml({ status, title, html });
    if (verdict.ok) {
      return {
        ok: true, challenge: false, status: status || 200, text: html, bytes: verdict.bytes,
        ms: Date.now() - started, via: 'browser', channel: launched.channel, title, url: finalUrl,
      };
    }
    if (verdict.challenge) {
      return {
        ok: false, challenge: true, httpStatus: 435, bytes: verdict.bytes,
        message: `보안 챌린지 — ${verdict.reason}`,
        hint: '에펨 보안 시스템(Turnstile) — 자동 재시도 없이 넘김 · 계속되면 --warmup 으로 1회 수동 통과',
        ms: Date.now() - started, via: 'browser', channel: launched.channel, title, url: finalUrl,
      };
    }
    return {
      ok: false, challenge: false, httpStatus: status || null, bytes: verdict.bytes,
      message: `목록 없음 — ${verdict.reason}`,
      hint: '마크업 변경 가능성 · 직전 수집분 stale 유지',
      ms: Date.now() - started, via: 'browser', channel: launched.channel, title, url: finalUrl,
    };
  } finally {
    if (context) await safeClose(context);
  }
}

/* ─────────────────────────── 1회 수동 통과 (--warmup) ─────────────────────────── */

/**
 * 눈에 보이는 Chrome/Edge 창을 1회 열어 같은 전용 프로필(collector/.fmkorea_profile)로
 * fmkorea/best 에 접속한다. 보안 확인이 뜨면 사람이 1회 통과해 주면 쿠키가 프로필에 남는다.
 * 목록이 열리면 1.5초 뒤 자동으로 창을 닫고, 아니면 창을 닫거나 최대 5분까지 기다린다.
 */
export async function warmupFmkorea({
  profileDir = FM_BROWSER_PROFILE_DIR,
  timeoutMs = FM_WARMUP_MAX_MS,
  _deps = null,
} = {}) {
  const deps = _deps || { loadPlaywright, launch: defaultLaunch };
  let loaded;
  try { loaded = await deps.loadPlaywright(); } catch (err) { loaded = { pw: null }; }
  if (!loaded?.pw) {
    return { ok: false, unavailable: true, message: 'playwright-core 없음 — collector 폴더에서 npm install --no-save playwright-core 먼저 실행' };
  }
  let context = null;
  try {
    let launched;
    try {
      launched = await deps.launch(loaded.pw, { profileDir, headless: false, extraArgs: [] });
    } catch (err) {
      return { ok: false, unavailable: true, message: `브라우저 실행 실패 — ${oneLine(err).slice(0, 180)}` };
    }
    context = launched.context;
    const page = (typeof context.pages === 'function' && context.pages()[0]) || (await context.newPage());
    try { await page.goto(FM_BROWSER_URL, { waitUntil: 'domcontentloaded', timeout: FM_NAV_TIMEOUT_MS }); } catch { /* 사용자가 창에서 직접 새로고침할 수 있음 */ }
    const deadline = Date.now() + timeoutMs;
    let cleared = false;
    while (Date.now() < deadline) {
      await sleep(2000);
      let closed = false;
      try {
        closed = (typeof context.isClosed === 'function' && context.isClosed())
          || (typeof page.isClosed === 'function' && page.isClosed());
      } catch { closed = true; }
      if (closed) break;
      const html = await safe(() => page.content(), '');
      if (!html) continue; // 이동 중 — 다음 2초 뒤에 다시 읽는다
      const title = await safe(() => page.title(), '');
      const verdict = classifyFmkoreaHtml({ status: 0, title, html });
      if (verdict.ok) { cleared = true; await sleep(1500); break; }
    }
    return {
      ok: true, cleared, channel: launched.channel,
      message: cleared
        ? '✅ 보안 확인 통과 — 목록이 열렸습니다. 쿠키를 전용 프로필에 저장하고 창을 닫습니다.'
        : '창을 닫았거나 시간이 끝났습니다. 통과했다면 쿠키는 collector/.fmkorea_profile 에 남아 있습니다.',
    };
  } finally {
    if (context) await safeClose(context);
  }
}

/* ─────────────────────────── CLI ─────────────────────────── */

export function parseFmkoreaBrowserCli(argv = []) {
  const opts = { check: false, warmup: false, headed: false, help: false };
  for (const a of argv) {
    if (a === '--check') opts.check = true;
    else if (a === '--warmup') opts.warmup = true;
    else if (a === '--headed') opts.headed = true;
    else if (a === '--help' || a === '-h') opts.help = true;
  }
  return opts;
}

async function cli() {
  const opts = parseFmkoreaBrowserCli(process.argv.slice(2));
  if (opts.help || (!opts.check && !opts.warmup)) {
    console.log(`에펨코리아(fmkorea) 브라우저 수집 — 오늘의탑 v4.8.2
  node collector/fmkorea_browser.mjs --check            실제 Chrome/Edge(headless)로 1회 확인 · feed.json 은 건드리지 않음
  node collector/fmkorea_browser.mjs --check --headed   같은 확인을 눈에 보이는 창으로
  node collector/fmkorea_browser.mjs --warmup           보이는 창 1회 · 보안 확인을 직접 통과(전용 프로필에 쿠키 저장)

  프로필: ${FM_BROWSER_PROFILE_DIR}
  - 사용자 기본 Chrome 프로필은 절대 쓰지 않습니다.
  - 설치(1회): collector 폴더에서  npm install --no-save playwright-core`);
    process.exit(opts.help ? 0 : 1);
  }
  if (opts.warmup) {
    console.log('[fmkorea] 보이는 Chrome/Edge 창을 엽니다 — 보안 확인이 뜨면 사람 확인을 1회 통과해 주세요 (최대 5분 · 창을 닫아도 됩니다)');
    const r = await warmupFmkorea();
    console.log(`[fmkorea] ${r.message}`);
    process.exit(r.unavailable ? 1 : 0);
  }
  console.log(`[fmkorea] 브라우저 수집 1회 확인 (${opts.headed ? 'headed' : 'headless'}) — ${FM_BROWSER_URL}`);
  const r = await collectFmkoreaViaBrowser({ headless: !opts.headed });
  if (!r.ok) {
    console.log(`❌ 실패: ${r.message}${r.hint ? ` — ${r.hint}` : ''} (${(r.ms / 1000).toFixed(1)}s)`);
    process.exit(1);
  }
  const { parseFmkorea } = await import('./collect.mjs');
  const items = parseFmkorea(r.text);
  console.log(`✅ 성공: ${items.length}건 · ${r.channel} · HTTP ${r.status} · ${Math.round((r.bytes || 0) / 1024)}KB · ${(r.ms / 1000).toFixed(1)}s`);
  if (items.length) console.log(`   상위 3건: ${items.slice(0, 3).map((it) => it.title.slice(0, 40)).join(' | ')}`);
  process.exit(items.length ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch((err) => { console.error('[fmkorea] 오류:', err); process.exit(1); });
}
