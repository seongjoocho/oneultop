#!/usr/bin/env node
/**
 * 오늘의탑 v4.8.3 — 퀘이사존(quasarzone) 전용 '화면 밖 실제 Chrome/Edge' 수집 모듈
 * ------------------------------------------------------------------------------
 * 배경(2026-12-29 19:58~19:59 KST 갤럭시북 실측):
 *  - https://quasarzone.com/bbs/qb_saleinfo 는 headless:true → HTTP 403
 *    '잠시만 기다리십시오...' (Cloudflare 보안 확인) 로 막힌다. 쿠키가 저장돼 있어도 차단.
 *  - 같은 브라우저를 headless:false 로 띄워 창을 화면 밖(--window-position=-32000,-32000)으로
 *    밀어 두면 ROWS=33 · TITLE=핫 딜 | 퀘이사존 QUASARZONE 로 즉시 통과한다.
 *  그래서 quasarzone 만 fmkorea(v4.8.2)와 같은 실제 Chrome/Edge(Playwright playwright-core)로
 *  열되, headless 대신 '화면 밖 headed' 로 1회 1페이지만 연다.
 *
 * 안전장치:
 *  - 1회 실행에 1페이지(https://quasarzone.com/bbs/qb_saleinfo)만 · 새로고침·다음 페이지·추가 이동 없음.
 *  - 내부 자동 재시도 0회. 챌린지(403 · '잠시만 기다리십시오...')가 남아 있으면 그대로 실패를 돌려주고
 *    collect.mjs 의 쿨다운(120분 → 최대 240분 백오프)이 다음 시도를 막는다.
 *  - v4.8.7 — 조건부 자동 초기화: collect.mjs 가 넘긴 직전 blockedStreak 로 이번 실패까지 합친 연속 차단이
 *    2 이상(blockedStreak >= 2)이고 실패가 Cloudflare 챌린지(403)일 때만 전용 프로필 collector/.quasarzone_profile 을
 *    1회 삭제하고 '딱 1회'만 새로 시도한다(collectQuasarzoneWithAutoReset). 정상 통과 쿠키(cf_clearance)는 유지 —
 *    성공 · blockedStreak < 2 · 챌린지가 아닌 실패는 프로필을 건드리지 않는다. 재시도도 실패하면 기존 백오프
 *    (120분→최대 240분)를 그대로 따르고 무한 재시도는 없다. Windows 파일 잠금(EBUSY/EPERM)으로 삭제가 실패해도
 *    던지지 않고 명확한 로그만 남긴다(수집기 크래시 금지).
 *  - Playwright(playwright-core)는 동적 import 로만 불러온다 → 미설치여도 나머지 24곳 수집은 그대로 동작.
 *  - 프로필은 전용 폴더 collector/.quasarzone_profile/ 만 쓴다 (사용자 기본 Chrome 프로필 절대 미사용).
 *  - 성공 시 기존 collect.mjs 의 parseQuasarzone 그대로 파싱한다(성인·NSFW 하드 필터 유지).
 *  - 화면 밖 창은 작업 스케줄러(OneulTop_Domestic_30m)가 'Interactive/로그인 사용자 세션'일 때만 뜬다.
 *    SYSTEM/비대화형 세션이면 브라우저 실행이 실패해 unavailable 로 120분 조용히 스킵된다.
 *
 * 설치(갤럭시북 · collector 폴더에서 1회 · fmkorea 와 같은 패키지):
 *   npm install --no-save playwright-core
 *
 * CLI:
 *   node collector/quasarzone_browser.mjs --check    화면 밖 브라우저 1회 확인 · feed.json 무수정
 *   node collector/quasarzone_browser.mjs --warmup   보이는 창 1회 · 보안 확인을 직접 1회 통과(쿠키 저장)
 *   node collector/quasarzone_browser.mjs --help
 *
 * 환경변수(선택):
 *   QZ_BROWSER_EXECUTABLE=<chrome.exe 전체 경로>   비표준 설치 위치일 때
 *   QZ_PLAYWRIGHT_PATH=<playwright-core 폴더>        로컬 검증·비표준 설치 경로
 */

import path from 'node:path';
import { mkdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const QZ_BROWSER_URL = 'https://quasarzone.com/bbs/qb_saleinfo';
export const QZ_BROWSER_PROFILE_DIR = path.join(__dirname, '.quasarzone_profile');
/** 실제 브라우저 채널 우선순위 — 갤럭시북엔 Chrome 또는 Edge 가 설치돼 있다 */
export const QZ_BROWSER_CHANNELS = ['chrome', 'msedge'];
export const QZ_LIST_SELECTOR = '.v2-list-row';
export const QZ_NAV_TIMEOUT_MS = 25000;
/** .v2-list-row 셀렉터 대기 최대 20초 (보안 확인을 스스로 통과해 다시 그려지는 시간 포함) */
export const QZ_SELECTOR_TIMEOUT_MS = 20000;
export const QZ_WARMUP_MAX_MS = 300000;
/** v4.8.7 — 조건부 자동 초기화 기준: Cloudflare 403 연속 차단(blockedStreak)이 이 값 이상일 때만 프로필을 지우고 1회 재시도 */
export const QZ_AUTO_RESET_STREAK = 2;
/** playwright-core 또는 Chrome/Edge 가 없을 때 — 이 시간 동안은 다시 시도하지 않고 조용히 건너뛴다 */
export const QZ_UNAVAILABLE_COOLDOWN_MS = 120 * 60 * 1000;
/** 화면 밖 headed 창 인자 — 2026-12-29 19:58~19:59 갤럭시북 실측 조합 그대로 */
export const QZ_OFFSCREEN_ARGS = [
  '--window-position=-32000,-32000',
  '--window-size=1280,800',
  '--no-first-run',
  '--no-default-browser-check',
];
/** --warmup(보이는 창)용 인자 — 위치를 화면 밖으로 밀지 않는다 */
export const QZ_VISIBLE_ARGS = ['--window-size=1280,800', '--no-first-run', '--no-default-browser-check'];

const QZ_CHALLENGE_TITLE_RE = /잠시만\s*기다리(십시오|세요|십시요|주십시오)|just a moment|attention required|접속\s*전에\s*보안\s*확인|보안\s*검사|보안\s*시스템|퀘이사존\s*보안/i;
const QZ_CHALLENGE_BODY_RE = /cf-chl|challenge-platform|challenges\.cloudflare\.com|turnstile|잠시만\s*기다리(십시오|세요)/i;
const QZ_CHALLENGE_HTTP = new Set([403, 429, 430, 435, 503]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const oneLine = (err) => String((err && err.message) || err).split(/\r?\n/).filter(Boolean)[0] || '오류';

/* ─────────────────────────── 판정 (순수 함수) ─────────────────────────── */

/** 실제 핫딜 목록의 행 마크업(<div class="… v2-list-row …">)이 있는지 — parseQuasarzone 이 읽는 바로 그 마크업 */
export function hasQuasarzoneListMarkup(html) {
  return /<div\b[^>]*class=["'][^"']*\bv2-list-row\b[^"']*["']/i.test(String(html || ''));
}

/**
 * 브라우저가 최종적으로 받은 화면을 판정한다.
 *  - 목록 마크업이 보이면 status 와 무관하게 성공(보안 확인을 스스로 통과해 다시 그려지면
 *    최초 응답 status(403) 가 남아 있을 수 있기 때문).
 *  - '잠시만 기다리십시오...' 같은 보안 확인 제목 · HTTP 403/429/430/435/503 ·
 *    작은 본문의 Cloudflare 표시 → challenge
 *  - 그 외 목록 마크업 없음 → 그냥 실패(마크업 변경·빈 페이지 등)
 */
export function classifyQuasarzoneHtml({ status = 0, title = '', html = '' } = {}) {
  const text = String(html || '');
  const bytes = Buffer.byteLength(text);
  const t = String(title || '').trim();
  const st = Number(status) || 0;
  if (hasQuasarzoneListMarkup(text) && !QZ_CHALLENGE_TITLE_RE.test(t)) return { ok: true, challenge: false, reason: null, bytes };
  if (QZ_CHALLENGE_TITLE_RE.test(t)) return { ok: false, challenge: true, reason: `보안 확인 페이지 (${t.slice(0, 40)})`, bytes };
  if (QZ_CHALLENGE_HTTP.has(st)) return { ok: false, challenge: true, reason: `HTTP ${st} · 잠시만 기다리십시오...`, bytes };
  if (bytes < 120000 && QZ_CHALLENGE_BODY_RE.test(text.slice(0, 8000))) return { ok: false, challenge: true, reason: 'Cloudflare 챌린지 표시', bytes };
  return { ok: false, challenge: false, reason: `목록 마크업(.v2-list-row) 없음 · ${Math.round(bytes / 1024)}KB`, bytes };
}

/* ─────────────────────────── Playwright 로딩 / 브라우저 선택 ─────────────────────────── */

/**
 * playwright-core 를 동적 import 로 찾는다 (패키지 의존성 0 유지 · fmkorea_browser.mjs 와 같은 규격).
 * 순서: 일반 모듈 해석(collector/node_modules → <repo>/node_modules → 상위) →
 *       QZ_PLAYWRIGHT_PATH → 전역 npm(%APPDATA%\npm\node_modules) → collector/node_modules 직접 경로.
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
  if (process.env.QZ_PLAYWRIGHT_PATH) dirs.push(process.env.QZ_PLAYWRIGHT_PATH);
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

/** 실행 후보: (선택) QZ_BROWSER_EXECUTABLE → Chrome → Edge → Playwright 내장 chromium (마지막 수단) */
export function browserLaunchCandidates(env = process.env) {
  const list = [];
  if (env.QZ_BROWSER_EXECUTABLE) list.push({ label: 'executable', opts: { executablePath: env.QZ_BROWSER_EXECUTABLE } });
  for (const ch of QZ_BROWSER_CHANNELS) list.push({ label: ch, opts: { channel: ch } });
  list.push({ label: 'bundled-chromium', opts: {} });
  return list;
}

/**
 * launchPersistentContext 공통 옵션.
 *  - 수집(offscreen:true · 기본): headless:false + QZ_OFFSCREEN_ARGS(창을 화면 밖으로 밀어 둔다)
 *  - --warmup(offscreen:false): headless:false + 보이는 창 (사람이 1회 통과)
 *  headless:true 는 403 '잠시만 기다리십시오...' 로 막히므로 수집에 쓰지 않는다.
 */
export function launchBaseOptions({ headless = false, offscreen = true } = {}) {
  const args = [...(offscreen ? QZ_OFFSCREEN_ARGS : QZ_VISIBLE_ARGS)];
  /* root 로 도는 리눅스 검증 환경에서만 — Windows 갤럭시북에는 해당 없음(샌드박스 유지) */
  if (process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0) args.push('--no-sandbox');
  return {
    headless,
    viewport: { width: 1280, height: 800 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    acceptDownloads: false,
    args,
  };
}

async function defaultLaunch(pw, { profileDir, headless = false, offscreen = true, extraArgs = [] }) {
  await mkdir(profileDir, { recursive: true });
  const base = launchBaseOptions({ headless, offscreen });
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
 * 현재 화면의 title·url·HTML 을 읽는다. 보안 확인이 통과되며 페이지가 스스로 다시 그려지는
 * 순간과 겹치면 page.content() 가 'Execution context was destroyed' 로 던질 수 있어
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

/* ─────────────────────────── 수집 (1회 · 1페이지 · 화면 밖 headed) ─────────────────────────── */

/**
 * 실제 Chrome/Edge 를 headless:false + 화면 밖 위치로 띄워
 * https://quasarzone.com/bbs/qb_saleinfo 를 1회 연다.
 *  - 반환 성공:   { ok:true, status, text, bytes, ms, via:'browser', channel, title, url }
 *  - 챌린지:      { ok:false, challenge:true, httpStatus:403, message, hint, ... } → collect.mjs 차단 백오프
 *  - 준비 안 됨:  { ok:false, unavailable:true, cooldownMs:120분, message, hint } → 요청 없이 120분 조용히 스킵
 *  - 그 외 실패:  { ok:false, challenge:false, message, ... }                     → 직전 수집분 stale 유지
 * _deps 는 단위 테스트용 주입(기본값은 실제 loadPlaywright / defaultLaunch).
 */
export async function collectQuasarzoneViaBrowser({
  url = QZ_BROWSER_URL,
  profileDir = QZ_BROWSER_PROFILE_DIR,
  timeoutMs = QZ_NAV_TIMEOUT_MS,
  selectorTimeoutMs = QZ_SELECTOR_TIMEOUT_MS,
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
      cooldownMs: QZ_UNAVAILABLE_COOLDOWN_MS,
      message: '브라우저 수집기 준비 안 됨 — playwright-core 또는 Chrome/Edge 없음',
      hint: 'collector 폴더에서 npm install --no-save playwright-core 후 다시 실행 (collector/README.md)',
      ms: Date.now() - started,
    };
  }
  let context = null;
  try {
    let launched;
    try {
      /* 수집은 항상 화면 밖 headed (headless:false · offscreen:true) — headless:true 는 403 차단 */
      launched = await deps.launch(loaded.pw, { profileDir, headless: false, offscreen: true, extraArgs });
    } catch (err) {
      return {
        ok: false, unavailable: true, challenge: false,
        cooldownMs: QZ_UNAVAILABLE_COOLDOWN_MS,
        message: `브라우저 실행 실패 — ${oneLine(err).slice(0, 180)}`,
        hint: 'Chrome 또는 Edge 설치 · 전용 프로필(collector/.quasarzone_profile) 잠금 · 작업 스케줄러가 대화형(로그인 사용자) 세션인지 확인',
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
    /* 실제 목록(.v2-list-row)이 나타날 때까지 최대 20초 기다린다 — 보안 확인이 스스로 통과하며
       다시 그려지는 시간을 포함한다. 추가 이동·새로고침·재시도는 없다(이 대기 한 번뿐). */
    try { await page.waitForSelector(QZ_LIST_SELECTOR, { timeout: selectorTimeoutMs }); } catch { /* 아래 HTML 로 판정 */ }
    const snap = await readPageSnapshot(page, url);
    const { title, html, url: finalUrl } = snap;
    const status = typeof resp?.status === 'function' ? resp.status() : (resp?.status ?? 0);
    const verdict = classifyQuasarzoneHtml({ status, title, html });
    if (verdict.ok) {
      return {
        ok: true, challenge: false, status: status || 200, text: html, bytes: verdict.bytes,
        ms: Date.now() - started, via: 'browser', channel: launched.channel, title, url: finalUrl,
      };
    }
    if (verdict.challenge) {
      return {
        ok: false, challenge: true, httpStatus: 403, bytes: verdict.bytes,
        message: `보안 챌린지 — ${verdict.reason}`,
        hint: '퀘이사존 보안 확인(Cloudflare) — 자동 재시도 없이 넘김 · 계속되면 --warmup 으로 1회 수동 통과',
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

/* ─────────────────────────── v4.8.7 조건부 자동 초기화 (blockedStreak >= 2 · 1회만 재시도) ─────────────────────────── */

/**
 * 전용 프로필 디렉터리(collector/.quasarzone_profile)를 통째로 지운다.
 *  - 갤럭시북 Windows 에서는 Chrome/Edge 프로세스 종료 지연으로 EBUSY·EPERM·ENOTEMPTY 가 날 수 있다.
 *    Node fs.rm 의 maxRetries 는 그 오류들을 짧게 재시도하고, 그래도 실패하면 아래 catch 가 삼킨다.
 *  - 절대 던지지 않는다 — { ok, existed, removed, code?, message? } 를 돌려주고 호출부가 로그만 남긴다.
 */
export async function resetQuasarzoneProfile(profileDir = QZ_BROWSER_PROFILE_DIR, { rmImpl = rm, statImpl = stat } = {}) {
  try {
    await statImpl(profileDir);
  } catch (err) {
    /* 프로필이 아직 없으면 지울 것도 없다 */
    if (err?.code === 'ENOENT') return { ok: true, existed: false, removed: false, profileDir };
    /* stat 이 다른 이유(EPERM 등)로 실패하면 삭제는 그대로 시도한다 */
  }
  try {
    await rmImpl(profileDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    return { ok: true, existed: true, removed: true, profileDir };
  } catch (err) {
    return {
      ok: false, existed: true, removed: false, profileDir,
      code: err?.code || null, message: oneLine(err),
    };
  }
}

/**
 * 퀘이사존 전용 — Cloudflare 403 연속 차단(blockedStreak >= 2)일 때만 조건부 자동 초기화 + 1회 재시도.
 *  - attempt(): collectQuasarzoneViaBrowser({ url }) 를 1회 부른 결과를 돌려준다.
 *  - 이번 실패까지 합친 연속 차단 nextStreak(직전 blockedStreak + 1)이 QZ_AUTO_RESET_STREAK(2) 이상이고
 *    실패가 Cloudflare 챌린지(403 · 보안 확인)일 때만 resetProfile() 로 전용 프로필을 지우고 attempt() 를 '딱 1회' 더 부른다.
 *  - 성공(ok) · blockedStreak < 2 · 챌린지가 아닌 실패(목록 없음 · 브라우저 없음 등)는 프로필을 건드리지 않는다
 *    → 정상 통과 쿠키(cf_clearance) 유지.
 *  - 프로필 삭제가 파일 잠금(EBUSY/EPERM)으로 실패해도 던지지 않고, 재시도 없이 첫 실패 결과를 그대로 돌려준다.
 *  - 재시도도 실패하면 그 결과를 그대로 돌려주고 끝 — 무한 재시도 없음. collect.mjs 가 기존 백오프/쿨다운을 적용한다.
 *  attempt · resetProfile · profileDir · log 는 호출부/단위 테스트용 주입(기본값은 실제 수집 · 실제 프로필 삭제 · 무출력).
 */
export async function collectQuasarzoneWithAutoReset({
  prevBlockedStreak = 0,
  attempt,
  resetProfile = resetQuasarzoneProfile,
  profileDir = QZ_BROWSER_PROFILE_DIR,
  log = () => {},
} = {}) {
  const first = await attempt();
  if (first?.ok) return { ...first, resetAttempted: false, retried: false, blockedStreakAfter: 0 };
  const nextStreak = Math.max(0, Number(prevBlockedStreak) || 0) + 1;
  const isChallenge = first?.challenge === true || Number(first?.httpStatus) === 403;
  if (nextStreak < QZ_AUTO_RESET_STREAK || !isChallenge) {
    return { ...first, resetAttempted: false, retried: false, blockedStreakAfter: nextStreak };
  }
  log(`[quasarzone] Cloudflare 차단 ${nextStreak}회 연속 — 전용 프로필 초기화 시도(collector/.quasarzone_profile)`);
  let reset;
  try { reset = await resetProfile(profileDir); } catch (err) { reset = { ok: false, code: err?.code || null, message: oneLine(err) }; }
  if (!reset?.ok) {
    log(`[quasarzone] 프로필 자동 초기화 실패(${reset?.code || '오류'}: ${String(reset?.message || '알 수 없음').slice(0, 140)}) — 재시도 없이 기존 백오프 적용`);
    return {
      ...first, resetAttempted: true, resetOk: false, retried: false,
      resetError: reset?.message || null, blockedStreakAfter: nextStreak,
    };
  }
  log(`[quasarzone] 프로필 초기화 완료(${reset.existed ? '삭제' : '이미 없음'}) — 1회만 재시도`);
  const second = await attempt();
  if (second?.ok) {
    log('[quasarzone] 프로필 초기화 후 재시도 성공');
    return { ...second, resetAttempted: true, resetOk: true, retried: true, blockedStreakAfter: nextStreak };
  }
  log(`[quasarzone] 프로필 초기화 후 재시도도 실패(${second?.challenge ? '챌린지' : '오류'}) — 추가 재시도 없이 기존 백오프 적용`);
  return {
    ...second, resetAttempted: true, resetOk: true, retried: true,
    firstFailure: first?.message || null, blockedStreakAfter: nextStreak,
  };
}

/* ─────────────────────────── 1회 수동 통과 (--warmup) ─────────────────────────── */

/**
 * 눈에 보이는 Chrome/Edge 창을 1회 열어 같은 전용 프로필(collector/.quasarzone_profile)로
 * quasarzone/bbs/qb_saleinfo 에 접속한다. 보안 확인이 뜨면 사람이 1회 통과해 주면 쿠키가 프로필에 남는다.
 * 목록이 열리면 1.5초 뒤 자동으로 창을 닫고, 아니면 창을 닫거나 최대 5분까지 기다린다.
 */
export async function warmupQuasarzone({
  profileDir = QZ_BROWSER_PROFILE_DIR,
  timeoutMs = QZ_WARMUP_MAX_MS,
  pollMs = 2000,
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
      launched = await deps.launch(loaded.pw, { profileDir, headless: false, offscreen: false, extraArgs: [] });
    } catch (err) {
      return { ok: false, unavailable: true, message: `브라우저 실행 실패 — ${oneLine(err).slice(0, 180)}` };
    }
    context = launched.context;
    const page = (typeof context.pages === 'function' && context.pages()[0]) || (await context.newPage());
    try { await page.goto(QZ_BROWSER_URL, { waitUntil: 'domcontentloaded', timeout: QZ_NAV_TIMEOUT_MS }); } catch { /* 사용자가 창에서 직접 새로고침할 수 있음 */ }
    const deadline = Date.now() + timeoutMs;
    let cleared = false;
    while (Date.now() < deadline) {
      await sleep(pollMs);
      let closed = false;
      try {
        closed = (typeof context.isClosed === 'function' && context.isClosed())
          || (typeof page.isClosed === 'function' && page.isClosed());
      } catch { closed = true; }
      if (closed) break;
      const html = await safe(() => page.content(), '');
      if (!html) continue; // 이동 중 — 다음 2초 뒤에 다시 읽는다
      const title = await safe(() => page.title(), '');
      const verdict = classifyQuasarzoneHtml({ status: 0, title, html });
      if (verdict.ok) { cleared = true; await sleep(1500); break; }
    }
    return {
      ok: true, cleared, channel: launched.channel,
      message: cleared
        ? '✅ 보안 확인 통과 — 목록이 열렸습니다. 쿠키를 전용 프로필에 저장하고 창을 닫습니다.'
        : '창을 닫았거나 시간이 끝났습니다. 통과했다면 쿠키는 collector/.quasarzone_profile 에 남아 있습니다.',
    };
  } finally {
    if (context) await safeClose(context);
  }
}

/* ─────────────────────────── CLI ─────────────────────────── */

export function parseQuasarzoneBrowserCli(argv = []) {
  const opts = { check: false, warmup: false, help: false };
  for (const a of argv) {
    if (a === '--check') opts.check = true;
    else if (a === '--warmup') opts.warmup = true;
    else if (a === '--help' || a === '-h') opts.help = true;
  }
  return opts;
}

async function cli() {
  const opts = parseQuasarzoneBrowserCli(process.argv.slice(2));
  if (opts.help || (!opts.check && !opts.warmup)) {
    console.log(`퀘이사존(quasarzone) 브라우저 수집 — 오늘의탑 v4.8.3
  node collector/quasarzone_browser.mjs --check    화면 밖 실제 Chrome/Edge(headless:false · --window-position=-32000,-32000)로 1회 확인 · feed.json 은 건드리지 않음
  node collector/quasarzone_browser.mjs --warmup   보이는 창 1회 · 보안 확인을 직접 통과(전용 프로필에 쿠키 저장)

  프로필: ${QZ_BROWSER_PROFILE_DIR}
  - 사용자 기본 Chrome 프로필은 절대 쓰지 않습니다.
  - 설치(1회): collector 폴더에서  npm install --no-save playwright-core`);
    process.exit(opts.help ? 0 : 1);
  }
  if (opts.warmup) {
    console.log('[quasarzone] 보이는 Chrome/Edge 창을 엽니다 — 보안 확인이 뜨면 사람 확인을 1회 통과해 주세요 (최대 5분 · 창을 닫아도 됩니다)');
    const r = await warmupQuasarzone();
    console.log(`[quasarzone] ${r.message}`);
    process.exit(r.unavailable ? 1 : 0);
  }
  console.log(`[quasarzone] 화면 밖 브라우저 수집 1회 확인 — ${QZ_BROWSER_URL}`);
  const r = await collectQuasarzoneViaBrowser();
  if (!r.ok) {
    console.log(`❌ 실패: ${r.message}${r.hint ? ` — ${r.hint}` : ''} (${(r.ms / 1000).toFixed(1)}s)`);
    process.exit(1);
  }
  const { parseQuasarzone } = await import('./collect.mjs');
  const items = parseQuasarzone(r.text);
  console.log(`✅ 성공: ${items.length}건 · ${r.channel} · HTTP ${r.status} · ${Math.round((r.bytes || 0) / 1024)}KB · ${(r.ms / 1000).toFixed(1)}s`);
  if (items.length) console.log(`   상위 3건: ${items.slice(0, 3).map((it) => it.title.slice(0, 40)).join(' | ')}`);
  process.exit(items.length ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch((err) => { console.error('[quasarzone] 오류:', err); process.exit(1); });
}
