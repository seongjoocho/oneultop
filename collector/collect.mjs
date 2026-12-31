#!/usr/bin/env node
/**
 * 오늘의탑 — 28개 커뮤니티 통합 수집기 (v4.8.6)
 * ------------------------------------------------------------------
 * 대상 : 에펨코리아 · 개드립 · 루리웹 · 더쿠(정치 제외 쿠키) · 네이트판 · 뽐뿌(RSS, 인코딩 자동 판별)
 *        · 클리앙(모두의공원 공감순) · 보배드림(베스트글) · 인스티즈 · MLB파크(인기) · 인벤 · 82쿡 · SLR클럽 · 웃긴대학 · 와이고수
 *        · 블라인드(v4.5.9) · 이토랜드 HIT(v4.5.9 · 성인·약후 하드 필터)
 *        · 쿨엔조이(v4.6.0 핫딜) · 다모앙 베스트(v4.6.0) · 어미새(v4.6.0) · 퀘이사존 핫딜(v4.6.0 핫딜) · 오늘의유머 베오베(v4.6.0)
 *          — v4.6.0 5곳은 국내 IP(갤럭시북)에서만 열림: 해외 IP의 403·타임아웃·0B 는 skipped:true 로 건너뛰고 직전 수집분 유지
 *        · 긱뉴스(v4.6.2 · RSS 약 20건 + v4.8.1 HTML 목록 1~3페이지 보강 = 약 72건) · OKKY(v4.6.2 · 홈 SSR TODAY_BEST 10건 + v4.8.1 content-all 전체 탭 보강 = 약 20건)
 *        · 리멤버 커뮤니티(v4.6.6 · community.rememberapp.co.kr/main __NEXT_DATA__ 베스트글 20 · 추천글 10 · 새글피드 15 = 약 45건)
 *          — 2026-12-28 게스트 댓글 로그인 벽 필터: 게스트에게 댓글이 가려지는 글(commentCount ≥ 1)은 수집하지 않고
 *            벽 없이 그대로 열리는 글(commentCount 0)만 수집한다(실측 45건 중 4~5건)
 *          — 2026-12-29 사용자 지시("리멤버는 베스트글 20건 진행하자")로 **베스트글(best_posts) 20건은 댓글 유무와 관계없이** 수집하고
 *            추천글·새글피드는 기존처럼 댓글 0개 글만 수집한다(댓글 로그인 벽은 베스트글 원문·댓글 수 표시에는 영향 없음)
 *        · 아카라이브(v4.8.4 · arca.live/b/live '베스트 라이브' — 채널별 추천 많은 글 모음, 1~3페이지 = 약 80건 · 해외 IP Node fetch 403 Cloudflare 챌린지 → curl 1회 폴백 200)
 *        · 딜바다(v4.8.4 · dealbada.com 국내핫딜 deal_domestic 1~3페이지 = 약 45건 · 핫딜)
 *        · 디시인사이드(v4.8.5 → v4.8.6 · gall.dcinside.com/board/lists/?id=dcbest 실시간 베스트 — 여러 갤러리 인기글 · v4.8.6부터 실제 Chrome/Edge 브라우저로 1페이지 = 최대 80건(상한))
 *        (보류: 알구몬 — 봇 차단으로 제외. 파서 함수는 재개 대비로 코드에 보존)
 * 출력 : ../app/data/feed.json  (+ 28곳 제목 교차 클러스터링 → crossHot / meta.crossHot · firstSeen/prev/delta · status.stale 45분)
 * 요건 : Node.js 18 이상 (내장 fetch · TextDecoder 사용, 외부 패키지 0개)
 * 실행 : node collect.mjs            (28곳 전부, 사이트 간 1.5~2초 딜레이, 요청 타임아웃 15초)
 *        node collect.mjs --only=dogdrip,theqoo
 *        node collect.mjs --out=../app/data/feed.json --delay=1500
 *
 * 원칙
 *  - 사이트에 부담을 주지 않도록 "순차 실행 + 1.5~2초 딜레이 + 15초 타임아웃".
 *  - v4.6.1 — 글 수 확장: 사이트별 상한 30 → 80건 · 안전한 공개 목록은 1~3페이지를 순차 요청(페이지 간 1.0~1.5초 딜레이).
 *    1페이지가 실패하면 기존처럼 직전 수집분 유지 · 2페이지 이후 실패·빈 페이지·새 항목 0건은 조용히 멈추고 1페이지 결과를 보존.
 *  - 차단(403/430/435/타임아웃)을 억지로 우회하지 않고 그대로 meta.status 에 기록.
 *  - 한 사이트가 실패해도 다른 사이트 결과는 보존. 실패한 사이트는
 *    (1) 직전 feed.json 에 실제 수집분이 있으면 stale: true 로 유지하고 (연속 실패에도 계속 유지),
 *    (2) 실제 수집분도 없으면 0건으로 숨긴다. 라이브 feed.json 에는 예시(sample) 카드를
 *        절대 넣지 않는다 — 예시 카드는 `--samples` 를 준 로컬 미리보기에서만 생성.
 *  - fmkorea(v4.8.2)는 실제 Chrome/Edge 브라우저(collector/fmkorea_browser.mjs · Playwright playwright-core)로
 *    1회 1페이지만 수집한다. 성공 후 최소 90분 간격, 차단 시 120분→최대 240분 백오프 (--force 로 무시).
 *    playwright-core·Chrome/Edge 가 없거나 보안 챌린지(430/435 · Turnstile)가 남으면 자동 재시도 없이
 *    직전 수집분을 stale:true 로 유지하고 조용히 넘어간다(브라우저 없음 → 90분 쿨다운 · 챌린지 → 차단 백오프).
 *  - quasarzone(v4.8.3)은 같은 실제 Chrome/Edge 를 '화면 밖(headless:false · --window-position=-32000,-32000)'으로
 *    띄워 qb_saleinfo 1페이지만 1회 수집한다(collector/quasarzone_browser.mjs). 성공 후 최소 120분 간격,
 *    챌린지(403 · 잠시만 기다리십시오…)·오류·브라우저 없음은 120분→최대 240분 백오프 — 자동 재시도 0회 ·
 *    직전 수집분 stale:true 유지 (headless:true 는 2026-12-29 19:58 실측 HTTP 403 차단).
 *  - dcinside(v4.8.6)는 같은 실제 Chrome/Edge 를 headless:true 기본으로 띄워 dcbest 1페이지만 1회 수집한다
 *    (collector/dcinside_browser.mjs · --headed/--offscreen/--warmup 옵션). 2026-12-30 08:46 KST 이후 Node fetch·curl 모두
 *    HTTP 403 'Just a moment...'(Cloudflare 챌린지) 8연속 차단 → 성공 후 최소 90분 간격 · 챌린지(403) 시 120분→최대 240분
 *    백오프 · 브라우저 없음은 90분 조용히 스킵 · 자동 재시도 0회 · 직전 수집분 stale:true 유지 · parseDcinside 그대로(성인·NSFW 하드 필터 유지).
 */

import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SAMPLES } from './samples.mjs';
import { applyCrossHot } from './crosshot.mjs';
import { applyTopics } from './topic_classifier.mjs';
import { collectFmkoreaViaBrowser } from './fmkorea_browser.mjs';
import { collectQuasarzoneViaBrowser, collectQuasarzoneWithAutoReset } from './quasarzone_browser.mjs';
import { collectDcinsideViaBrowser } from './dcinside_browser.mjs';

const execFileP = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────── CLI 옵션 ─────────────────────────── */

function parseArgs(argv) {
  /* v4.5.5 — 라이브 예시 카드 차단: 기본 samples=false. 예시 카드는 --samples 로만 켠다. */
  const opts = { out: path.resolve(__dirname, '../app/data/feed.json'), only: null, delay: null, samples: false, force: false, quiet: false };
  for (const a of argv) {
    if (a === '--samples') opts.samples = true;
    else if (a === '--no-samples') opts.samples = false; // 기본값과 동일 — 옛 스크립트 호환용
    else if (a === '--force') opts.force = true;
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a.startsWith('--out=')) opts.out = path.resolve(process.cwd(), a.slice(6));
    else if (a.startsWith('--only=')) opts.only = a.slice(7).split(',').map((s) => s.trim()).filter(Boolean);
    else if (a.startsWith('--delay=')) { const n = Number(a.slice(8)); if (Number.isFinite(n)) opts.delay = Math.max(0, n); }
  }
  return opts;
}

const OPTS = parseArgs(process.argv.slice(2));
if (OPTS.help) {
  console.log(`오늘의탑 수집기 사용법
  node collect.mjs                      28개 사이트 전체 수집 → ../app/data/feed.json
  (v4.6.1: 사이트당 상한 80건 · 안전한 공개 목록은 1~3페이지를 1.0~1.5초 간격으로 순차 요청)
  node collect.mjs --only=dogdrip,theqoo  지정한 사이트만 수집
  node collect.mjs --out=경로/feed.json   출력 경로 변경
  node collect.mjs --delay=1700          사이트 간 딜레이(ms) 지정 (기본 1500~2000 랜덤)
  node collect.mjs --samples             실패 사이트에 예시 카드 채우기 (로컬 미리보기 전용 · 기본은 꺼짐)
  node collect.mjs --force               fmkorea·quasarzone·dcinside 쿨다운(성공 후 90/120/90분 · 차단 백오프) 무시하고 바로 요청

  사이트 id: fmkorea, dogdrip, ruliweb, theqoo, natepann, ppomppu, clien, bobaedream,
           instiz, mlbpark, inven, 82cook, slrclub, humoruniv, ygosu, teamblind, etoland,
           coolenjoy, damoang, eomisae, quasarzone, todayhumor, geeknews, okky, remember,
           arcalive, dealbada, dcinside
  (보류: algumon — 봇 차단으로 수집 목록에서 제외. 파서는 코드에 보존)
  (v4.6.0 쿨엔조이·다모앙·어미새·오늘의유머는 국내 IP 전용 — 해외 IP 차단은 skipped:true 로 건너뜀)
  (v4.8.3 퀘이사존은 화면 밖 Chrome/Edge 브라우저로 1회 1페이지 — 성공 후 120분 · 챌린지/오류 120→240분 백오프)
  (v4.6.2 긱뉴스·OKKY 는 해외 IP 에서도 200 — 긱뉴스는 공식 Atom RSS, OKKY 는 홈 SSR '오늘의 인기글' TODAY_BEST)
  (v4.6.6 리멤버 커뮤니티 — 해외 IP 200 · /main SSR __NEXT_DATA__ 베스트글·추천글·새글피드)
  (v4.8.4 아카라이브 — arca.live/b/live 베스트 라이브 1~3페이지 · 해외 IP Node fetch 403 Cloudflare 챌린지 → curl 1회 폴백 200)
  (v4.8.4 딜바다 — www.dealbada.com 국내핫딜 1~3페이지 · 핫딜)
  (v4.8.6 디시인사이드 — gall.dcinside.com/board/lists/?id=dcbest 실시간 베스트 1페이지 · 실제 Chrome/Edge 브라우저(headless:true 기본 · --headed/--offscreen) · 성공 후 90분 · 챌린지 120→240분 백오프)`);
  process.exit(0);
}

/* ─────────────────────────── 공통 상수 ─────────────────────────── */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
/* v4.5.6 — 시스템 curl 실행 파일 이름 (Windows 는 curl.exe, 그 외는 curl) */
const CURL_BIN = process.platform === 'win32' ? 'curl.exe' : 'curl';
const TIMEOUT_MS = 15000;
const DEFAULT_DELAY = [1500, 2000];
/* v3.5 — 사이트별 상한 30건 (네이트판 등 쏠림 방지) → v4.6.1 — 80건으로 확장 (공개 목록 1~3페이지 순차 수집) */
const SITE_CAP = 80;
/* v4.6.1 — 사이트당 최대 페이지 수(1~3) · 페이지 요청 사이 1.0~1.5초 딜레이 (사이트 간 딜레이 --delay 와 별개) */
const MAX_PAGES = 3;
const PAGE_DELAY = [1000, 1500];
/* v3.5 — 교차 사이트 중복·재탕 병합: 정규화 제목 유사도 80% 이상 또는 정규화 URL 동일 */
const TITLE_DUP_THRESHOLD = 0.8;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const randDelay = () => (OPTS.delay != null ? OPTS.delay : DEFAULT_DELAY[0] + Math.random() * (DEFAULT_DELAY[1] - DEFAULT_DELAY[0]));

/* ─────────────────────────── 텍스트 유틸 ─────────────────────────── */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', mdash: '—', ndash: '–' };

function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)); } catch { return ''; } })
    .replace(/&([a-zA-Z]+);/g, (m, name) => (name in ENTITIES ? ENTITIES[name] : m));
}

const stripTags = (s) => String(s).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
const cleanText = (s) => decodeEntities(stripTags(s)).replace(/[\u0000-\u001f\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim();

/** v4.5.6 — 제목 끝에 같은 괄호 태그가 연달아 붙은 중복 정리: "… (무료) (무료)" → "… (무료)" */
function dedupeTitleTags(title) {
  return String(title || '').trim().replace(/(\s*\(([^()]{1,20})\))(?:\s*\(\2\))+$/u, '$1').trim();
}

function toInt(s) {
  if (s == null) return null;
  const m = String(s).replace(/,/g, '').match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

/* ─────────────────────────── HTTP ─────────────────────────── */

class CollectError extends Error {
  constructor(message, { httpStatus = null, bytes = 0, hint = null } = {}) {
    super(message);
    this.httpStatus = httpStatus;
    this.bytes = bytes;
    this.hint = hint;
  }
}

const EUC_ALIASES = new Set(['euc-kr', 'euckr', 'ks_c_5601-1987', 'ksc5601', 'ksx1001', 'cp949', 'ms949', 'windows-949', 'x-windows-949', 'korean']);

function normalizeCharset(cs) {
  const c = String(cs || '').trim().toLowerCase().replace(/^["']|[;"']$/g, '');
  if (!c) return '';
  if (EUC_ALIASES.has(c)) return 'euc-kr';
  if (c === 'utf8' || c === 'utf-8' || c === 'ascii' || c === 'us-ascii') return 'utf-8';
  return c;
}

/**
 * 응답 본문·헤더에 선언된 인코딩을 찾는다. 우선순위: BOM > XML 선언 > <meta charset> > Content-Type charset
 * (뽐뿌 RSS 는 Content-Type 이 euc-kr 여도 XML 선언은 UTF-8 이고 본문도 UTF-8 이다 — 본문 선언을 먼저 본다.)
 */
function detectCharset(buf, contentType) {
  if (buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return 'utf-8';
  if (buf.length >= 2 && buf[0] === 0xFF && buf[1] === 0xFE) return 'utf-16le';
  if (buf.length >= 2 && buf[0] === 0xFE && buf[1] === 0xFF) return 'utf-16be';
  const head = buf.subarray(0, 4096).toString('latin1');
  let m = /<\?xml\b[^>]*\bencoding\s*=\s*["']([\w.-]+)["']/i.exec(head);
  if (m && normalizeCharset(m[1])) return normalizeCharset(m[1]);
  m = /<meta\b[^>]*\bcharset\s*=\s*["']?\s*([\w.-]+)/i.exec(head);
  if (m && normalizeCharset(m[1])) return normalizeCharset(m[1]);
  m = /charset\s*=\s*["']?([\w.-]+)/i.exec(contentType || '');
  if (m && normalizeCharset(m[1])) return normalizeCharset(m[1]);
  return '';
}

/** 디코딩 품질 점수: 올바른 한글은 +1, 깨짐 신호(U+FFFD·호환용 한자·제어문자)는 크게 감점 */
function textQuality(text) {
  const s = String(text).slice(0, 30000);
  let hangul = 0;
  let bad = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c === 0xFFFD || c === 0xFFFC) bad += 10;
    else if (c >= 0xF900 && c <= 0xFAFF) bad += 3; // UTF-8 한글을 EUC-KR 로 읽었을 때 흔히 나오는 호환용 한자
    else if (c >= 0xAC00 && c <= 0xD7A3) hangul += 1;
    else if (c < 0x20 && c !== 0x09 && c !== 0x0A && c !== 0x0D) bad += 4;
  }
  return hangul - bad;
}

/** 제목 등에 깨진 문자가 섞였는지 (필터용) */
function looksGarbled(text) {
  const t = String(text || '');
  if (/[\uFFFD\uFFFC]/.test(t)) return true;
  let hangul = 0;
  let compat = 0;
  for (const ch of t) {
    const c = ch.codePointAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) hangul += 1;
    else if (c >= 0xF900 && c <= 0xFAFF) compat += 1;
  }
  return compat >= 3 && compat >= hangul;
}

function decodeWith(buf, charset) {
  try { return new TextDecoder(charset).decode(buf); } catch { return null; /* 이 런타임에 해당 디코더가 없음 */ }
}

/**
 * 응답 인코딩 자동 판별 디코딩.
 * 선언된 인코딩(본문 선언 우선) → 호출자 힌트 → UTF-8/EUC-KR 순으로 후보를 읽고,
 * 점수가 가장 높은 결과를 고른다. 선언이 틀려도(예: 헤더 euc-kr + 본문 UTF-8) 깨진 글자가 나오지 않는다.
 */
function decodeBody(buf, contentType, forcedCharset) {
  const declared = detectCharset(buf, contentType);
  const hint = normalizeCharset(forcedCharset);
  const candidates = [];
  for (const cs of [declared, hint, 'utf-8', 'euc-kr']) {
    const n = normalizeCharset(cs);
    if (n && !candidates.includes(n)) candidates.push(n);
  }
  let best = null;
  for (const cs of candidates) {
    const text = decodeWith(buf, cs);
    if (text == null) continue;
    const score = textQuality(text);
    if (!best || score > best.score) best = { cs, text, score };
  }
  return best ? best.text : new TextDecoder('utf-8').decode(buf);
}

/* v4.6.6 — Cloudflare 차단 안내 페이지('Attention Required! | Cloudflare' · 'Sorry, you have been blocked' · cf-error-details)도
   같은 curl 폴백 대상에 넣는다 (리멤버 커뮤니티: Node fetch 403 · 같은 URL curl 은 200 실측) */
/* v4.8.4 — 'turnstile' 설정 키는 정상 페이지에도 심긴다(아카라이브: \"turnstile\":{\"siteKey\":…} — JS 문자열이라 따옴표가 이스케이프됨).
   설정 키(\"turnstile\":)가 아닌 실제 챌린지 표기(turnstile/v0/api.js · cf-turnstile …)만 챌린지로 본다. */
const isChallengeText = (t) => /turnstile(?!\\?"\s*:)|보안\s*검사|보안\s*시스템|Just a moment|cf-chl|challenge-platform|attention\s*required|sorry,\s*you\s+have\s+been\s+blocked|cf-error-details/i.test(String(t).slice(0, 6000));

/**
 * curl 폴백: Node(undici) TLS 지문만 보고 Cloudflare 챌린지를 주는 사이트(예: 더쿠)가 있어서,
 * 403/430 챌린지 응답일 때만 표준 HTTP 클라이언트 curl 로 같은 요청을 한 번 더 보낸다.
 * (우회·위조가 아니라 다른 정식 HTTP 클라이언트로 동일한 공개 페이지를 1회 요청하는 것)
 * curl 이 없는 환경(일부 구형 Windows)에서는 조용히 실패하고 원래 오류를 그대로 기록한다.
 */
async function curlFetch(url, { headers = {}, charset = '' } = {}) {
  const started = Date.now();
  const args = [
    '-sS', '-L', '--compressed', '--max-time', String(Math.round(TIMEOUT_MS / 1000)),
    '-A', UA,
    '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    '-H', 'Accept-Language: ko-KR,ko;q=0.9,en-US;q=0.5,en;q=0.4',
  ];
  for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`);
  const marker = `\n__ONULT_HTTP__`;
  args.push('-w', `${marker}%{http_code}`, url);
  let stdout;
  try {
    ({ stdout } = await execFileP(CURL_BIN, args, { timeout: TIMEOUT_MS + 5000, maxBuffer: 16 * 1024 * 1024, encoding: 'buffer', windowsHide: true }));
  } catch (err) {
    throw Object.assign(new CollectError(`curl 폴백 실패: ${err.message}`), { ms: Date.now() - started });
  }
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  const idx = buf.lastIndexOf(Buffer.from(marker));
  if (idx < 0) throw Object.assign(new CollectError('curl 폴백: 응답 파싱 실패'), { ms: Date.now() - started });
  const status = Number(buf.subarray(idx + marker.length).toString('utf8').trim().slice(0, 3)) || 0;
  const body = buf.subarray(0, idx);
  const text = decodeBody(body, '', charset);
  return { text, ms: Date.now() - started, status, bytes: body.length, via: 'curl' };
}

/* v4.5.6 — 시스템 curl 폴백 공용: curl.exe 인자 배열로만 실행(셸 없음 → 인젝션 없음).
 * 응답 끝 `__HTTP_STATUS__:200` 마커로 상태·본문을 분리한다.
 * (v4.8.2 — fmkorea 전용 curlFetchFmkorea 는 브라우저 수집으로 대체하며 삭제했다: 2026-12-29 06:45 KST 이후 curl 은 HTTP 430/435 만 받는다) */
const CURL_STATUS_MARKER = '__HTTP_STATUS__:';

/** curl -w 출력에서 본문과 HTTP 상태 코드 분리 (마지막 마커 기준). 마커가 없으면 null */
function parseCurlOutput(stdout, charset = '') {
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout ?? '');
  const marker = Buffer.from(CURL_STATUS_MARKER);
  const idx = buf.lastIndexOf(marker);
  if (idx < 0) return null;
  const code = (buf.subarray(idx + marker.length).toString('utf8').match(/\d{3}/) || [])[0];
  if (!code) return null;
  let body = buf.subarray(0, idx);
  if (body.length && body[body.length - 1] === 0x0A) body = body.subarray(0, body.length - 1); // -w 앞 개행 제거
  return { status: Number(code), text: decodeBody(body, '', charset), bytes: body.length };
}

async function fetchText(url, { headers = {}, charset = '', allowEmpty = false, curlFallback = true } = {}) {
  const started = Date.now();
  let res;
  try {
    res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.5,en;q=0.4',
        'Cache-Control': 'no-cache',
        ...headers,
      },
    });
  } catch (err) {
    const ms = Date.now() - started;
    const name = err?.name || '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw Object.assign(new CollectError(`시간 초과 (${TIMEOUT_MS / 1000}초 무응답)`, { hint: '해외 IP 연결 차단 또는 일시 지연' }), { ms });
    }
    throw Object.assign(new CollectError(`네트워크 오류: ${err?.cause?.code || err?.message || err}`, { hint: 'DNS/연결 실패' }), { ms });
  }

  const ms = Date.now() - started;
  const buf = Buffer.from(await res.arrayBuffer());
  const text = decodeBody(buf, res.headers.get('content-type'), charset);

  if (!res.ok) {
    // 1) Cloudflare 챌린지로 보이면 curl 로 같은 요청 1회 폴백
    if (curlFallback && [403, 430, 429, 503].includes(res.status) && isChallengeText(text)) {
      try {
        const c = await curlFetch(url, { headers, charset });
        if (c.status === 200 && c.text.trim() && !isChallengeText(c.text)) {
          return { ...c, ms: Date.now() - started };
        }
      } catch { /* 폴백 실패 시 원래 오류 기록 */ }
    }
    const title = (text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const titleTxt = title ? cleanText(title) : '';
    const challenge = isChallengeText(text);
    const label = res.status === 430 ? '보안 챌린지' : res.status === 403 ? '접근 차단' : res.status === 429 ? '요청 과다' : res.statusText || '오류';
    const msg = `HTTP ${res.status} ${label}` + (titleTxt ? ` · ${titleTxt.slice(0, 40)}` : '');
    throw Object.assign(new CollectError(msg, {
      httpStatus: res.status,
      bytes: buf.length,
      hint: challenge ? 'Cloudflare 챌린지 응답 — 국내 IP(갤럭시북)에서 다시 확인' : null,
    }), { ms });
  }

  if (!allowEmpty && text.trim().length === 0) {
    throw Object.assign(new CollectError(`빈 응답 (HTTP ${res.status}, 0 bytes)`, { httpStatus: res.status, bytes: buf.length, hint: '해외 IP에 빈 본문을 주는 사이트' }), { ms });
  }

  return { text, ms, status: res.status, bytes: buf.length };
}

/* ─────────────────────────── v4.6.1 페이지 이어받기 ─────────────────────────── */

const pageSleepMs = () => PAGE_DELAY[0] + Math.random() * (PAGE_DELAY[1] - PAGE_DELAY[0]);

/**
 * v4.6.1 — 공개 목록 페이지 1~maxPages 를 순차 요청해 사이트당 상한(SITE_CAP=80)까지 모은다.
 *  - pageUrl(1) 은 기존 1페이지 URL 그대로, pageUrl(2..) 는 각 사이트의 페이지 파라미터.
 *  - 1페이지 실패는 그대로 throw → 기존 실패 처리(직전 수집분 유지 · 차단·스킵 기록)가 그대로 동작한다.
 *  - 2페이지 이후 실패 · 빈 페이지 · 새 항목 0건(같은 목록 반환) 은 조용히 멈추고 지금까지 모은 항목을 반환.
 *  - 상한(merged.length >= cap) 에 닿으면 더 요청하지 않는다.
 *  - 페이지 요청 사이 1.0~1.5초 딜레이(고정 --delay 와 무관하게 적용).
 */
async function collectPaged({ pageUrl, fetchPage, parse, maxPages = MAX_PAGES, cap = SITE_CAP, pageDelay = pageSleepMs }) {
  const merged = [];
  const seen = new Set();
  let bytes = 0;
  let ms = 0;
  let httpStatus = null;
  let pagesFetched = 0;
  let via = null;
  for (let p = 1; p <= maxPages; p++) {
    if (p > 1) await sleep(pageDelay());
    let res;
    try {
      res = await fetchPage(pageUrl(p));
    } catch (err) {
      if (p === 1) throw err;
      break; // 추가 페이지 실패는 무시 — 1페이지 결과는 그대로 보존
    }
    const parsed = parse(res.text);
    let added = 0;
    for (const it of parsed) {
      if (!it || !it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      merged.push(it);
      added += 1;
    }
    bytes += res.bytes || 0;
    ms += res.ms || 0;
    if (httpStatus == null) httpStatus = res.httpStatus ?? res.status ?? null;
    if (res.via) via = res.via;
    pagesFetched = p;
    if (!parsed.length || added === 0) break; // 빈 페이지·같은 목록 → 더 받지 않는다
    if (merged.length >= cap) break;          // 상한 도달
  }
  if (!merged.length && pagesFetched === 1) {
    throw Object.assign(new CollectError('페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)', { httpStatus, bytes }), { ms });
  }
  return { items: merged, httpStatus, bytes, ms, pages: pagesFetched, ...(via ? { via } : {}) };
}

/* ─────────────────────────── 파서 ─────────────────────────── */

function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    if (!it || !it.title || !it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return out;
}

/** 개드립 (dogdrip.net/dogdrip) — Rhymix webzine 리스트 */
function parseDogdrip(html) {
  const items = [];
  const liRe = /<li\b[^>]*class="[^"]*\bwebzine\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(html))) {
    const block = m[1];
    const aTag = block.match(/<a\b[^>]*class="[^"]*\btitle-link\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aTag) continue;
    const open = aTag[0];
    const docSrl = (open.match(/data-document-srl="(\d+)"/) || [])[1];
    const href = (open.match(/href="([^"]+)"/) || [])[1] || '';
    const id = docSrl || (href.match(/\/(\d{5,})/) || [])[1];
    const title = cleanText(aTag[1]);
    if (!id || !title) continue;

    // 제목 바로 뒤 <span class="ed text-primary text-xxsmall">130</span> = 댓글 수
    const after = block.slice(aTag.index + aTag[0].length);
    const h5End = after.indexOf('</h5>');
    const head = h5End >= 0 ? after.slice(0, h5End) : after.slice(0, 400);
    const cM = head.match(/<span[^>]*class="[^"]*text-primary[^"]*"[^>]*>\s*([\d,]+)\s*<\/span>/i);
    // 추천: thumbs-up 아이콘 뒤 숫자
    const vM = block.match(/fa-thumbs-up[\s\S]{0,200}?<span[^>]*>\s*([\d,]+)\s*<\/span>/i);
    // 시간: fa-clock 뒤 텍스트
    const tM = block.match(/fa-clock[\s\S]{0,60}?<\/i>\s*([^<]{1,24})/i);
    const isPopular = /\bpopular-item\b/.test(block) || /class="[^"]*badge[^"]*"[^>]*>\s*인기\s*</.test(block);

    items.push({
      id: `dogdrip-${id}`,
      site: 'dogdrip',
      title,
      url: `https://www.dogdrip.net/${id}`,
      comments: cM ? toInt(cM[1]) : null,
      views: null,
      votes: vM ? toInt(vM[1]) : null,
      time: tM ? tM[1].replace(/\s+/g, ' ').trim() : null,
      category: isPopular ? '인기' : null,
    });
  }
  return dedupe(items);
}

/** 더쿠 (theqoo.net/hot) — XE/Rhymix 표. 공지 행 제외, 정치 카테고리 제외 */
function parseTheqoo(html) {
  const items = [];
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(html))) {
    const attrs = m[1];
    const row = m[2];
    if (/class="[^"]*\bnotice\b/i.test(attrs) || /notice_expand/i.test(attrs)) continue;
    const titleCell = row.match(/<td[^>]*class="title"[^>]*>([\s\S]*?)<\/td>/i);
    if (!titleCell) continue;
    const cell = titleCell[1];
    const a = cell.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const href = a[1];
    if (!/^\/(hot|hot\/\d+)\//.test(href) && !/^\/hot\/\d+/.test(href) && !/^\/(?:[\w-]+\/)?\d{6,}/.test(href)) continue;
    const title = cleanText(a[2]);
    if (!title) continue;

    const cateM = row.match(/<td[^>]*class="cate"[^>]*>([\s\S]*?)<\/td>/i);
    const category = cateM ? cleanText(cateM[1]) : null;
    if (category === '정치') continue; // 쿠키가 무시돼도 정치 카테고리는 항상 제외

    const docId = (attrs.match(/data-document_srl="(\d+)"/) || [])[1] || (href.match(/(\d{6,})/) || [])[1];
    if (!docId) continue;
    const cM = cell.match(/<a[^>]*class="replyNum"[^>]*>\s*([\d,]+)\s*<\/a>/i);
    const tM = row.match(/<td[^>]*class="time"[^>]*>([\s\S]*?)<\/td>/i);
    const vM = row.match(/<td[^>]*class="m_no"[^>]*>([\s\S]*?)<\/td>/i);

    items.push({
      id: `theqoo-${docId}`,
      site: 'theqoo',
      title,
      url: new URL(href, 'https://theqoo.net').href,
      comments: cM ? toInt(cM[1]) : null,
      views: vM ? toInt(vM[1]) : null,
      votes: null,
      time: tM ? cleanText(tM[1]) : null,
      category: category || null,
    });
  }
  return dedupe(items);
}

/** 네이트판 (pann.nate.com/talk/ranking) — 톡커들의 선택 */
function parseNatepann(html) {
  const items = [];
  const wrapM = html.match(/<ul[^>]*class="[^"]*\bpost_wrap\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/i);
  const scope = wrapM ? wrapM[1] : html;
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(scope))) {
    const block = m[1];
    const rankM = block.match(/class="rankNum"[^>]*>[\s\S]{0,160}?<span[^>]*>\s*(\d+)\s*<\/span>/i);
    if (!rankM) continue;
    const aM = block.match(/<h2>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const title = cleanText(aM[2]);
    if (!title) continue;
    const docId = (aM[1].match(/\/talk\/(\d+)/) || [])[1] || `r${rankM[1]}`;
    const cM = block.match(/class="reple-num"[^>]*>\s*\(?\s*([\d,]+)\s*\)?\s*</i);
    const vM = block.match(/class="count"[^>]*>\s*(?:조회\s*)?([\d,]+)\s*</i);
    const rM = block.match(/class="rcm"[^>]*>\s*(?:추천\s*)?([\d,]+)\s*</i);

    items.push({
      id: `natepann-${docId}`,
      site: 'natepann',
      title,
      url: new URL(aM[1], 'https://pann.nate.com').href,
      comments: cM ? toInt(cM[1]) : null,
      views: vM ? toInt(vM[1]) : null,
      votes: rM ? toInt(rM[1]) : null,
      time: null,
      category: null,
    });
  }
  return dedupe(items);
}

/**
 * 링크 주변 <li> 블록에서 제목·지표를 추출하는 범용 파서 (에펨코리아·루리웹·뽐뿌 HTML 공용)
 * 해외 IP에서 차단되어 이 환경에서는 실측 검증하지 못했으므로, 여러 후보 패턴을 순서대로 시도한다.
 */
function parseAnchorBlocks(html, { linkRe, site, idFromMatch, urlFromHref, titleFromInner, minTitle = 2 }) {
  const items = [];
  const seen = new Set();
  let m;
  const re = new RegExp(linkRe.source, linkRe.flags.includes('g') ? linkRe.flags : linkRe.flags + 'g');
  while ((m = re.exec(html))) {
    const href = m[1];
    const docId = idFromMatch(m, href);
    if (!docId || seen.has(docId)) continue;
    const title = cleanText(titleFromInner(m));
    if (!title || title.length < minTitle || looksGarbled(title)) continue;

    // <li> ... </li> 블록 (없으면 링크 앞뒤 1200자)
    let start = html.lastIndexOf('<li', m.index);
    let end = html.indexOf('</li>', m.index);
    if (start < 0 || end < 0 || end - start > 20000) { start = Math.max(0, m.index - 900); end = Math.min(html.length, m.index + 1400); }
    const block = html.slice(start, end);

    const cm = block.match(/class="[^"]*(?:replyNum|reply_num|reply_count|comment[_-]?(?:num|count|cnt))[^"]*"[^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*</i)
      || block.match(/\[(\d{1,4})\]/);
    const vm = block.match(/조회\s*(?:수\s*)?[:：]?\s*<?[^>]*>?\s*([\d,]+)/);
    const rm = block.match(/(?:추천|공감|좋아요)\s*[:：]?\s*<?[^>]*>?\s*([\d,]+)/);
    const tm = block.match(/(?:class="[^"]*(?:regdate|time|date)[^"]*"[^>]*>\s*([^<]{1,24})|(\d{1,2}:\d{2}))/i);

    seen.add(docId);
    items.push({
      id: `${site}-${docId}`,
      site,
      title: title.slice(0, 160),
      url: urlFromHref(href),
      comments: cm ? toInt(cm[1]) : null,
      views: vm ? toInt(vm[1]) : null,
      votes: rm ? toInt(rm[1]) : null,
      time: tm ? (tm[1] || tm[2] || '').trim() : null,
      category: null,
    });
  }
  return items;
}

const FM_TITLE_JUNK = /^(?:추천|조회|댓글|공감|좋아요|스크랩)\s*\d*\s*$/;
const FM_MENU_JUNK = /^(?:로그인|회원가입|더하기|더보기|이전|다음|목록|검색|댓글|추천|조회|이용약관|개인정보처리방침|청소년보호정책|문의\/신고|게시글 중단 요청)$/;

/**
 * 에펨코리아 (fmkorea.com/best) — XE 포텐/베스트
 * 제목은 반드시 <h3 class="title"><a>…</a></h3> 안에서만 읽는다.
 * 목록의 '추천 N'(pc_voted_count 링크)과 상단 공지 표(common_notice/tr.notice)는 제외한다.
 * 링크 형식은 세 가지가 섞여 있다: /best/<id>, /<id>, /index.php?…&document_srl=<id>
 */
function parseFmkorea(html) {
  const cleaned = String(html)
    .replace(/<table\b[^>]*class="[^"]*\bcommon_notice\b[^"]*"[^>]*>[\s\S]*?<\/table>/gi, ' ')
    .replace(/<tr\b[^>]*class="[^"]*\bnotice\b[^"]*"[^>]*>[\s\S]*?<\/tr>/gi, ' ');

  const items = [];
  const seen = new Set();
  const h3Re = /<h3\b[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/h3>/gi;
  let m;
  while ((m = h3Re.exec(cleaned))) {
    const inner = m[1];
    const aM = /<a\b([^>]*)>([\s\S]*?)<\/a>/i.exec(inner);
    if (!aM) continue;
    const hrefRaw = (aM[1].match(/href\s*=\s*"([^"]*)"/i) || aM[1].match(/href\s*=\s*'([^']*)'/i) || [])[1] || '';
    const href = decodeEntities(hrefRaw).trim();
    const docId = (href.match(/[?&]document_srl=(\d+)/) || href.match(/\/best\/(\d+)/) || href.match(/\/(\d{7,})(?:[?#/]|$)/) || [])[1];
    if (!docId || seen.has(docId)) continue;

    // 댓글 수 배지([724])는 제목에서 떼고, 제목 스팬(ellipsis-target 등)을 우선 사용한다.
    const innerNoComment = aM[2].replace(/<span\b[^>]*class="[^"]*comment_count[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
    const titleSpan = /<span\b[^>]*class="[^"]*\b(?:ellipsis-target|text_over|title|subject)\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(innerNoComment);
    const title = dedupeTitleTags(cleanText(titleSpan ? titleSpan[1] : innerNoComment)).slice(0, 160);
    if (!title || title.length < 2 || FM_TITLE_JUNK.test(title) || FM_MENU_JUNK.test(title) || looksGarbled(title)) continue;

    // <li> 블록 안에서 댓글·추천·시각·카테고리를 읽는다.
    let start = cleaned.lastIndexOf('<li', m.index);
    let end = cleaned.indexOf('</li>', m.index);
    if (start < 0 || end < 0 || end - start > 20000) { start = Math.max(0, m.index - 800); end = Math.min(cleaned.length, m.index + 2500); }
    const block = cleaned.slice(start, end);

    const cm = block.match(/<span\b[^>]*class="[^"]*comment_count[^"]*"[^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*<\/span>/i);
    const vm = block.match(/class="[^"]*pc_voted_count[^"]*"[\s\S]{0,240}?class="[^"]*\bcount\b[^"]*"[^>]*>\s*([\d,]+)/i)
      || block.match(/class="[^"]*pc_voted_count[^"]*"[^>]*>[\s\S]{0,80}?([\d,]+)/i);
    const tm = block.match(/<span\b[^>]*class="[^"]*\bregdate\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const catM = block.match(/<span\b[^>]*class="[^"]*\bcategory\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);

    const time = tm ? (cleanText(tm[1].replace(/<!--[\s\S]*?-->/g, ' ')) || null) : null;
    const category = catM ? (cleanText(catM[1]).replace(/\s*\/\s*$/, '').replace(/\s+/g, ' ').trim() || null) : null;

    seen.add(docId);
    items.push({
      id: `fmkorea-${docId}`,
      site: 'fmkorea',
      title,
      url: `https://www.fmkorea.com/${docId}`,
      comments: cm ? toInt(cm[1]) : null,
      views: null,
      votes: vm ? toInt(vm[1]) : null,
      time,
      category,
    });
  }
  return dedupe(items);
}

const RULI_BLOCKED_TITLE = /^(?:이용약관|개인정보(?:취급|처리)방침|청소년보호정책|기사제보(?:\/Press)?|광고(?:\/제휴문의)?|제휴문의|루리웹\s*소개|루리웹\s*RSS|고객센터|공지(?:사항)?|로그인|회원가입|더보기|이전|다음|목록|검색)$/i;
const RULI_READ_HREF = /^(?:https?:\/\/(?:bbs\.)?ruliweb\.com)?\/(?:best\/)?board\/\d+\/read\/(\d+)/i;

/**
 * 루리웹 (bbs.ruliweb.com/best/humor) — 베스트 게시판 목록 표
 * - table.board_list_table 의 tr.table_body 행만 읽는다.
 *   (뉴스·취미갤·BEST 뉴스·사이드바·푸터의 '이용약관/광고·제휴문의' 같은 링크는 표 밖이라 자동 제외)
 * - /best/board/<게시판>/read/<글번호> 링크만 채택한다. (핫딜 홍보 행인 /market/... 등 제외)
 * - 베스트 상단 행은 번호 span 이 링크 안에 있어 제목 요소(strong/span.text_over)만 골라 읽는다.
 */
function parseRuliweb(html) {
  const items = [];
  const seen = new Set();
  const tables = String(html).match(/<table\b[^>]*class="[^"]*\bboard_list_table\b[^"]*"[^>]*>[\s\S]*?<\/table>/gi) || [];
  let rowsFound = 0;

  for (const table of tables) {
    const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
    let m;
    while ((m = trRe.exec(table))) {
      const attrs = m[1];
      const row = m[2];
      if (!/\btable_body\b/i.test(attrs)) continue;
      if (/\bnotice\b/i.test(attrs) || /notice_expand/i.test(row)) continue;
      rowsFound += 1;

      const subj = row.match(/<td\b[^>]*class="[^"]*\bsubject\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      if (!subj) continue;
      const cell = subj[1];
      const a = /<a\b([^>]*class="[^"]*subject_link[^"]*"[^>]*)>([\s\S]*?)<\/a>/i.exec(cell)
        || /<a\b([^>]*href="[^"]*\/read\/\d+[^"]*"[^>]*)>([\s\S]*?)<\/a>/i.exec(cell);
      if (!a) continue;
      const hrefRaw = (a[1].match(/href\s*=\s*"([^"]*)"/i) || [])[1] || '';
      const href = decodeEntities(hrefRaw).trim();
      const hm = RULI_READ_HREF.exec(href);
      if (!hm) continue;
      const docId = hm[1];
      if (seen.has(docId)) continue;

      const tEl = /<strong\b[^>]*class="[^"]*\btext_over\b[^"]*"[^>]*>([\s\S]*?)<\/strong>/i.exec(a[2])
        || /<span\b[^>]*class="[^"]*\btext_over\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(a[2]);
      let title = cleanText(tEl ? tEl[1] : a[2].replace(/<span\b[^>]*class="[^"]*num_reply[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' '));
      title = title.replace(/^\d+\s+/, '').replace(/\s*\(\d[\d,]*\)\s*$/, '').trim().slice(0, 160);
      if (!title || title.length < 2 || RULI_BLOCKED_TITLE.test(title) || looksGarbled(title)) continue;

      const cM = row.match(/<span\b[^>]*class="[^"]*num_reply[^"]*"[^>]*>\s*\(?\s*([\d,]+)\s*\)?\s*<\/span>/i);
      const vM = row.match(/<td\b[^>]*class="[^"]*\brecomd?\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const hM = row.match(/<td\b[^>]*class="[^"]*\bhit\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const tM = row.match(/<td\b[^>]*class="[^"]*\btime\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const time = tM ? (cleanText(tM[1].replace(/<input\b[^>]*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')) || null) : null;

      seen.add(docId);
      items.push({
        id: `ruliweb-${docId}`,
        site: 'ruliweb',
        title,
        url: new URL(href, 'https://bbs.ruliweb.com').href,
        comments: cM ? toInt(cM[1]) : null,
        views: hM ? toInt(hM[1]) : null,
        votes: vM ? toInt(vM[1]) : null,
        time,
        category: null,
      });
    }
  }
  if (items.length || rowsFound > 0) return dedupe(items);

  // 표 구조가 통째로 바뀐 경우 폴백: 베스트 게시판 글 링크만 대상으로 하는 범용 파서
  return dedupe(parseAnchorBlocks(String(html), {
    linkRe: /<a\b[^>]*href="((?:https?:\/\/(?:bbs\.)?ruliweb\.com)?\/(?:best\/)?board\/\d+\/read\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    site: 'ruliweb',
    idFromMatch: (mm) => (mm[1].match(/read\/(\d+)/) || [])[1],
    urlFromHref: (h) => new URL(decodeEntities(h), 'https://bbs.ruliweb.com').href,
    titleFromInner: (mm) => mm[2],
  })).map((it) => ({
    ...it,
    title: it.title.replace(/^\d+\s+/, '').replace(/\s*\(\d[\d,]*\)\s*$/, '').trim(),
  })).filter((it) => it.title.length >= 2 && !RULI_BLOCKED_TITLE.test(it.title));
}

/** 뽐뿌 RSS (ppomppu.co.kr/rss.php?id=ppomppu) — EUC-KR XML */
function parsePpomppuRss(xml) {
  const items = [];
  const re = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  let i = 0;
  while ((m = re.exec(xml))) {
    const it = m[1];
    i += 1;
    const t = it.match(/<title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i);
    const l = it.match(/<link>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/link>/i);
    if (!t) continue;
    const title = cleanText(t[1]);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const url = l ? decodeEntities(l[1].trim()) : '';
    const docId = (url.match(/[?&]no=(\d+)/) || [])[1] || `rss-${i}`;
    const d = it.match(/<pubDate>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/pubDate>/i);
    const cat = it.match(/<category>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/category>/i);
    // <hits>[추천|조회|댓글|…]</hits>
    const hits = it.match(/<hits>\s*\[([^\]]*)\]\s*<\/hits>/i);
    const hv = hits ? hits[1].split('|').map((x) => toInt(x)) : [];
    items.push({
      id: `ppomppu-${docId}`,
      site: 'ppomppu',
      title: title.slice(0, 160),
      url,
      comments: hv.length >= 3 ? hv[2] : null,
      views: hv.length >= 2 ? hv[1] : null,
      votes: hv.length >= 1 ? hv[0] : null,
      time: d ? cleanText(d[1]) : null,
      category: cat ? cleanText(cat[1]) : '핫딜',
    });
  }
  return dedupe(items);
}

/** 뽐뿌 게시판 HTML 폴백 (zboard.php?id=ppomppu, EUC-KR) */
function parsePpomppuHtml(html) {
  return parseAnchorBlocks(html, {
    linkRe: /<a\b[^>]*href="([^"]*zboard\.php\?[^"]*\bno=(\d{5,})[^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    site: 'ppomppu',
    idFromMatch: (m) => m[2],
    urlFromHref: (href) => new URL(decodeEntities(href), 'https://www.ppomppu.co.kr/zboard/').href,
    titleFromInner: (m) => m[3],
    minTitle: 4,
  }).filter((it) => !/^(\d+|댓글|조회|추천|새글|공지)$/.test(it.title));
}

/* ─────────────────────────── v3.1 신규: 클리앙 · 보배드림 ─────────────────────────── */

/** "1,288" · "34.1 k" · "3.5 M" 같은 조회수 표기를 정수로 */
function parseCountText(s) {
  const t = String(s ?? '').replace(/,/g, '').trim().toLowerCase();
  const m = t.match(/([\d.]+)\s*([km])?/);
  if (!m) return null;
  let n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  if (m[2] === 'k') n *= 1000;
  else if (m[2] === 'm') n *= 1000000;
  return Math.round(n);
}

/* 정치·민감 분류 — 앱의 '정치·민감 글 숨기기'가 이 플래그를 존중한다.
   v4.5 — 앱 SENSITIVE_RE 와 같은 기준으로 보강 (제주대·국민연금·사법부·여야·광우병·한학자·한녀/한남·운동권·혐주의·ㅆㄷ …)
   v4.8.1 — 오탐 가드: 의정부(의+정부)·재판매(재판+매)·민주(아이돌 이름/민주주의만 매칭)·국민연금 추납 질문·
            대학생총회·모여야/죽여야(여야)·사고방식/보안 사고·흉기차 · 와이고수 '엽게' 게시판 통째 성인 분류 폐지 */
const SENSITIVE_POLITICS_RE = /(정치|대통령|국회|여당|야당|민주당|국민의힘|국힘|(?<!의)정부|장관|의원|총리|선거|후보자|(?:대통령|대선|총선|정당|여당|야당|지방선거)\s*후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|계엄|북한(?!산)|외교|관세|조희대|헌재|시국|(?:^|[^대])학생총회|총학|대자보|정권|내란|적폐|재판(?!매)|판사|김어준|정치인|지지율|극우|극좌|좌파|우파|일베|친일|종북|반중|혐중|이대남|이대녀|여가부|의대\s*증원|간호법|공소취소|총궐기|탄핵소추|학우|민주주의|민주화|민주노총|민주진영|尹|문재인|박근혜|이준석|한동훈|조국|김정은|트럼프|바이든|시진핑|푸틴|권성동|우원식|추경호|안철수|대선|총선|한학자|사법부|국민연금\s*(?:개혁|고갈|논란|법안|운용|적자|인상|감액|기금|정치)|운동권|(?:^|[^가-힣])여야(?!지)|광우병|제주대|한녀|한남|혐주의|\[속보\]|시위|삼권분립)/;
const SENSITIVE_ADULT_RE = /(ㅇㅎ|후방|19금|야짤|야동|야겜|성인물|성인\s*웹툰|AV\s*(?:배우|딸롱|여배우)|비아그라|섹스|ㅅㅅ|음란|모텔|나체|누드|원나잇|자위|오르가즘|폰섹|야사|빈유|러브호텔|ㅆㄷ|병['’]신)/;
const SENSITIVE_ACCIDENT_RE = /(교통사고|(?<!보안 )사고(?!방식|력|성)|사망|숨지|숨진|화재|살해|살인|시신|시체|변사|성폭|성추행|성희롱|마약|음주운전|자살|블박|추락|익사|부검|흉기(?!차)|칼부림|사상자|중상|치사|방화|폭발|붕괴|실종|납치|감금|폭행|학폭|학교폭력|뺑소니)/;

/** @returns {'politics'|'adult'|'accident'|null} */
function classifySensitive(title, category = '') {
  const cat = String(category || '');
  const text = String(title || '');
  if (/정치/.test(cat) || SENSITIVE_POLITICS_RE.test(text)) return 'politics';
  /* 성인 게시판(야짤·후방·성인·17+·주번나)은 제목이 멀쩡해도 성인으로 분류.
     와이고수 '엽게'(엽기게시판)는 일반 유머·연예 글이 대부분이라 통째 분류하지 않는다 — 제목의 성인 표현만 거른다. */
  if (/야짤|후방|성인|17\+|주번나/.test(cat) || SENSITIVE_ADULT_RE.test(text)) return 'adult';
  if (/교통사고|블박|사고/.test(cat) || SENSITIVE_ACCIDENT_RE.test(text)) return 'accident';
  return null;
}

/**
 * 클리앙 모두의공원 (clien.net/service/board/park?od=T33 공감순)
 * - div.list_item.symph_row[data-role=list-row] 행만 읽는다 (공지·홍보 hongbo 행 제외).
 * - 제목 span.subject_fixed, 공감 div.list_symph span, 댓글 data-comment-count, 조회 span.hit, 시각 span.time.
 */
function parseClien(html) {
  const src = String(html);
  const openRe = /<div\b([^>]*\bclass\s*=\s*"[^"]*\blist_item\b[^"]*"[^>]*)>/gi;
  const starts = [];
  let m;
  while ((m = openRe.exec(src))) starts.push({ idx: m.index, end: openRe.lastIndex, attrs: m[1] });

  const items = [];
  const seen = new Set();
  for (let i = 0; i < starts.length; i++) {
    const { end, attrs } = starts[i];
    const cls = (attrs.match(/class\s*=\s*"([^"]*)"/i) || [])[1] || '';
    if (/\b(?:notice|hongbo|ad)\b/i.test(cls)) continue;
    if (!/\bsymph_row\b/i.test(cls) || !/data-role\s*=\s*["']?list-row/i.test(attrs)) continue;
    const block = src.slice(end, i + 1 < starts.length ? starts[i + 1].idx : Math.min(src.length, end + 6000));

    const sn = (attrs.match(/data-board-sn\s*=\s*["']?(\d+)/i) || [])[1];
    if (!sn || seen.has(sn)) continue;

    const aM = block.match(/<a\b[^>]*class\s*=\s*"[^"]*\blist_subject\b[^"]*"[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*class\s*=\s*"[^"]*\blist_subject\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities(aM[1]);
    if (!/\/service\/board\/park\/\d+/.test(href)) continue; // 공지(annonce)·규칙(rule) 게시판 링크 제외

    const fixed = aM[2].match(/<span\b[^>]*class\s*=\s*"[^"]*\bsubject_fixed\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const title = cleanText(fixed ? fixed[1] : aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const cM = attrs.match(/data-comment-count\s*=\s*["']?(\d+)/i)
      || block.match(/class\s*=\s*"[^"]*\blist_reply\b[^"]*"[^>]*>[\s\S]{0,200}?<span[^>]*>\s*([\d,]+)\s*<\/span>/i);
    const symM = block.match(/class\s*=\s*"[^"]*\blist_symph\b[^"]*"[^>]*>\s*<span[^>]*>\s*([\d,.]+)\s*<\/span>/i);
    const hitM = block.match(/class\s*=\s*"hit"[^>]*>([^<]+)</i);
    const timeM = block.match(/class\s*=\s*"time\b[^"]*"[^>]*>\s*([^<]+)/i);

    const sensitiveKind = classifySensitive(title, '');
    seen.add(sn);
    items.push({
      id: `clien-${sn}`,
      site: 'clien',
      title,
      url: `https://www.clien.net/service/board/park/${sn}`,
      comments: cM ? toInt(cM[1]) : null,
      views: hitM ? parseCountText(hitM[1]) : null,
      votes: symM ? parseCountText(symM[1]) : null,
      time: timeM ? cleanText(timeM[1]) || null : null,
      category: null,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/** 보배드림 게시판 분류(긴 이름) → 카드에 짧게 표시할 라벨 */
function bobaedreamCategoryLabel(cat) {
  const c = cleanText(cat);
  if (!c) return null;
  if (c.includes('정치')) return '정치';
  if (c.includes('신유머')) return '이슈';
  if (c.includes('유머게시판')) return '유머';
  if (c.includes('교통사고')) return '블박';
  if (c.includes('국산차')) return '국산차';
  if (c.includes('수입차')) return '수입차';
  if (c.includes('시승기')) return '시승기';
  if (c.includes('내차사진')) return '내차';
  if (c.includes('유명인')) return '유명인';
  if (c.includes('군사')) return '군사';
  return c.replace(/게시판$/, '').slice(0, 8);
}

/**
 * 보배드림 베스트글 (bobaedream.co.kr/list?code=best)
 * - table#boardlist tbody tr (itemscope Article) 행만 읽는다. 공지·광고 행(bsubject 없음)은 자동 제외.
 * - 제목 a.bsubject, 분류 td.category[title], 댓글 strong.totreply, 추천 td.recomm, 조회 td.count, 시각 td.date.
 */
function parseBobaedream(html) {
  const src = String(html);
  const tableM = src.match(/<table\b[^>]*id\s*=\s*"boardlist"[^>]*>([\s\S]*?)<\/table>/i);
  const scope = tableM ? tableM[1] : src;
  const tb = scope.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  const body = tb ? tb[1] : scope;

  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(body))) {
    const attrs = m[1];
    const row = m[2];
    if (/\bnotice\b/i.test(attrs)) continue;
    const aM = row.match(/<a\b([^>]*\bclass\s*=\s*"[^"]*\bbsubject\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities((aM[1].match(/href\s*=\s*"([^"]*)"/i) || [])[1] || '');
    const no = (href.match(/[?&]No=(\d+)/i) || [])[1];
    if (!no || seen.has(no)) continue;

    const title = cleanText(aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const catFull = cleanText((row.match(/<td\b[^>]*class\s*=\s*"category"[^>]*title\s*=\s*"([^"]*)"/i) || [])[1]
      || ((row.match(/<td\b[^>]*class\s*=\s*"category"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || ''));
    const cM = row.match(/<strong\b[^>]*class\s*=\s*"totreply"[^>]*>\s*([\d,]+)\s*<\/strong>/i)
      || row.match(/class\s*=\s*"Comment"[^>]*>\s*\(?\s*(?:<strong[^>]*>)?\s*([\d,]+)/i);
    const recTd = row.match(/<td\b[^>]*class\s*=\s*"recomm"[^>]*>([\s\S]*?)<\/td>/i);
    const cntTd = row.match(/<td\b[^>]*class\s*=\s*"count"[^>]*>([\s\S]*?)<\/td>/i);
    const dateTd = row.match(/<td\b[^>]*class\s*=\s*"date"[^>]*>([\s\S]*?)<\/td>/i);

    const sensitiveKind = classifySensitive(title, catFull);
    seen.add(no);
    items.push({
      id: `bobaedream-${no}`,
      site: 'bobaedream',
      title,
      url: `https://www.bobaedream.co.kr/view?code=best&No=${no}`,
      comments: cM ? toInt(cM[1]) : null,
      views: cntTd ? toInt(cleanText(cntTd[1])) : null,
      votes: recTd ? toInt(cleanText(recTd[1])) : null,
      time: dateTd ? cleanText(dateTd[1]) || null : null,
      category: bobaedreamCategoryLabel(catFull),
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v3.5 신규 8곳 파서 ─────────────────────────── */

/**
 * 82쿡 (82cook.com/entiz/enti.php?bn=15) — 자유게시판 최신 목록
 * - <div id="bbs"> 안 표의 <tbody> 행만 읽는다. 공지 행(tr.noticeList) 제외.
 * - td.title > a[read.php?bn=15&num=…] 제목, 같은 칸의 <em>N</em> 댓글 수,
 *   td.regdate 시각, 마지막 td.numbers 조회수 (첫 td.numbers 는 글 번호 링크).
 */
function parse82cook(html) {
  const src = String(html);
  const bbsM = src.match(/<div\b[^>]*id\s*=\s*"bbs"[^>]*>([\s\S]*?)<\/div>\s*(?:<!--|$)/i);
  const scope = (src.match(/<div\b[^>]*id\s*=\s*"bbs"[^>]*>[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/i) || [])[1]
    || (bbsM ? bbsM[1] : src);
  const tbody = (scope.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i) || [])[1] || scope;
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(tbody))) {
    const attrs = m[1];
    const row = m[2];
    if (/noticeList/i.test(attrs)) continue;
    const titleTd = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!titleTd) continue;
    const aM = titleTd[1].match(/<a\b[^>]*href\s*=\s*"([^"]*read\.php\?[^"]*\bnum=(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const docId = aM[2];
    if (seen.has(docId)) continue;
    const title = cleanText(aM[3]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const cM = titleTd[1].match(/<em\b[^>]*>\s*([\d,]+)\s*<\/em>/i);
    const dateTd = row.match(/<td\b[^>]*class\s*=\s*"[^"]*regdate[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const numTds = [...row.matchAll(/<td\b[^>]*class\s*=\s*"[^"]*\bnumbers\b[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)];
    const viewTd = numTds.length ? numTds[numTds.length - 1][1] : '';
    seen.add(docId);
    items.push({
      id: `82cook-${docId}`,
      site: '82cook',
      title,
      url: `https://www.82cook.com/entiz/read.php?bn=15&num=${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: viewTd ? toInt(cleanText(viewTd)) : null,
      votes: null,
      time: dateTd ? cleanText(dateTd[1]) || null : null,
      category: null,
    });
  }
  return dedupe(items);
}

/**
 * 인벤 오픈이슈갤러리 (inven.co.kr/board/webzine/2097) — 최신 목록 표
 * - tr.notice 행 제외. td.tit > a.subject-link (board/webzine/2097/<id>) 제목,
 *   span.category([이슈])는 분류로 분리하고 제목에서 뺀다.
 * - 댓글 span.con-comment([N]), 시각 td.date, 조회 td.view, 추천 td.reco
 */
function parseInven(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(src))) {
    if (/\bnotice\b/i.test(m[1])) continue;
    const row = m[2];
    const aM = row.match(/<a\b[^>]*class\s*=\s*"[^"]*\bsubject-link\b[^"]*"[^>]*href\s*=\s*"(https:\/\/www\.inven\.co\.kr\/board\/webzine\/2097\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/i)
      || row.match(/<a\b[^>]*href\s*=\s*"(https:\/\/www\.inven\.co\.kr\/board\/webzine\/2097\/(\d+)[^"]*)"[^>]*class\s*=\s*"[^"]*\bsubject-link\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const docId = aM[2];
    if (seen.has(docId)) continue;
    const inner = aM[3];
    const catM = inner.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcategory\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const category = catM ? cleanText(catM[1]).replace(/^\[|\]$/g, '').trim() || null : null;
    const titleSrc = catM ? inner.replace(catM[0], ' ') : inner;
    const title = cleanText(titleSrc).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const cM = row.match(/<span\b[^>]*class\s*=\s*"[^"]*con-comment[^"]*"[^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*<\/span>/i);
    const dM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bdate\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const vM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bview\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const rM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\breco\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    seen.add(docId);
    items.push({
      id: `inven-${docId}`,
      site: 'inven',
      title,
      url: `https://www.inven.co.kr/board/webzine/2097/${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: vM ? toInt(cleanText(vM[1])) : null,
      votes: rM ? toInt(cleanText(rM[1])) : null,
      time: dM ? cleanText(dM[1]) || null : null,
      category,
    });
  }
  return dedupe(items);
}

/**
 * MLB파크 불펜 인기글 — TODAY BEST 페이지(best.php?b=bullpen)의 'BULLPEN 실시간' 목록
 * (목록 페이지 b.php?b=bullpen&m=list 의 오른쪽 burning 위젯과 같은 마크업)
 * - ul.lists.realtime 안의 b=bullpen 글만: a.title > span.txt 제목, span.replycont [N], span.views N
 * - 조회 0~45 최신목록 대신 댓글 25~100 · 조회 6천~4만의 진짜 인기글을 읽는다.
 */
function parseMlbparkBurning(src) {
  const items = [];
  const seen = new Set();
  const ulRe = /<ul\b[^>]*class\s*=\s*['"][^'"]*\blists\b[^'"]*\brealtime\b[^'"]*['"][^>]*>([\s\S]*?)<\/ul>/gi;
  let um;
  while ((um = ulRe.exec(src))) {
    const block = um[1];
    if (!/b=bullpen(?:&amp;|&)id=/.test(block)) continue;
    const aRe = /<a\b[^>]*href\s*=\s*['"]([^'"]+)['"][^>]*class\s*=\s*['"]title['"][^>]*>([\s\S]*?)<\/a>/gi;
    let am;
    while ((am = aRe.exec(block))) {
      const href = decodeEntities(am[1]);
      if (!/[?&]b=bullpen(?:&|$)/.test(href) || !/[?&]m=view(?:&|$)/.test(href)) continue;
      const docId = (href.match(/[?&]id=(\d{8,})/) || [])[1];
      if (!docId || seen.has(docId)) continue;
      const inner = am[2];
      const tM = inner.match(/<span\b[^>]*class\s*=\s*['"]txt['"][^>]*>([\s\S]*?)<\/span>/i);
      const title = cleanText(tM ? tM[1] : inner).slice(0, 160);
      if (!title || title.length < 2 || looksGarbled(title)) continue;
      const cM = inner.match(/<span\b[^>]*class\s*=\s*['"]replycont['"][^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*<\/span>/i);
      const vM = inner.match(/<span\b[^>]*class\s*=\s*['"]views['"][^>]*>\s*([\d,]+)\s*<\/span>/i);
      seen.add(docId);
      items.push({
        id: `mlbpark-${docId}`,
        site: 'mlbpark',
        title,
        url: `https://mlbpark.donga.com/mp/b.php?id=${docId}&b=bullpen&m=view`,
        comments: cM ? toInt(cM[1]) : null,
        views: vM ? toInt(vM[1]) : null,
        votes: null,
        time: null,
        category: null,
      });
    }
  }
  return dedupe(items);
}

/**
 * MLB파크 불펜 — v4.5 인기목록(best.php?b=bullpen) 우선.
 * 1) BULLPEN 실시간 burning 목록(댓글·조회 있음)
 * 2) TODAY BEST 표(번호/제목/글쓴이/날짜 — 지표 없음)
 * 3) 기존 최신 목록 표(b.php?b=bullpen&m=list) — div.tit > a.txt(m=view) 만 제목으로, 댓글·조회·시각
 * 4) 폴백: li.items div.title > a 위젯 파서
 * 해외 IP는 두 URL 모두 응답이 막히는 경우가 있어(타임아웃·SSL EOF) 국내 IP(갤럭시북) 수집이 확실하다.
 */
function parseMlbpark(html) {
  const src = String(html);
  const burning = parseMlbparkBurning(src);
  if (burning.length) return burning;
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(src))) {
    const row = m[1];
    const aM = row.match(/<div\b[^>]*class\s*=\s*['"]tit['"][^>]*>\s*<a\b[^>]*href\s*=\s*['"]([^'"]*m=view[^'"]*)['"][^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities(aM[1]);
    const docId = (href.match(/[?&]id=(\d{8,})/) || [])[1];
    if (!docId || seen.has(docId)) continue;
    const title = cleanText(aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const cM = row.match(/class\s*=\s*['"]replycnt['"][^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*</i) || row.match(/\[\s*(\d{1,4})\s*\]\s*<\/a>\s*<span class\s*=\s*['"]icon_img/i);
    const dM = row.match(/<span\b[^>]*class\s*=\s*['"]date['"][^>]*>([^<]*)<\/span>/i);
    const vM = row.match(/<span\b[^>]*class\s*=\s*['"]viewV['"][^>]*>([^<]*)<\/span>/i);
    seen.add(docId);
    items.push({
      id: `mlbpark-${docId}`,
      site: 'mlbpark',
      title,
      url: `https://mlbpark.donga.com/mp/b.php?id=${docId}&p=1&b=bullpen&m=view`,
      comments: cM ? toInt(cM[1]) : null,
      views: vM ? toInt(vM[1]) : null,
      votes: null,
      time: dM ? cleanText(dM[1]) || null : null,
      category: null,
    });
  }
  if (items.length) return dedupe(items);

  // 폴백 2: TODAY BEST 표 (best.php — 번호 / 제목 / 글쓴이 / 날짜, 지표 없음)
  {
    const trRe2 = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let bm;
    while ((bm = trRe2.exec(src))) {
      const row = bm[1];
      const cellM = row.match(/<td\b[^>]*class\s*=\s*['"][^'"]*\bt_left\b[^'"]*['"][^>]*>\s*<a\b([^>]*)>([\s\S]*?)<\/a>/i);
      if (!cellM) continue;
      const href = decodeEntities((cellM[1].match(/href\s*=\s*['"]([^'"]+)['"]/i) || [])[1] || '');
      if (!/[?&]b=bullpen/.test(href) || !/m=view/.test(href)) continue;
      const docId = (href.match(/[?&]id=(\d{8,})/) || [])[1];
      if (!docId || seen.has(docId)) continue;
      const title = cleanText(cellM[2]).slice(0, 160);
      if (!title || title.length < 2 || looksGarbled(title)) continue;
      const dM2 = row.match(/<span\b[^>]*class\s*=\s*['"]date['"][^>]*>([^<]*)<\/span>/i);
      seen.add(docId);
      items.push({
        id: `mlbpark-${docId}`,
        site: 'mlbpark',
        title,
        url: `https://mlbpark.donga.com/mp/b.php?id=${docId}&b=bullpen&m=view`,
        comments: null,
        views: null,
        votes: null,
        time: dM2 ? cleanText(dM2[1]) || null : null,
        category: null,
      });
    }
    if (items.length) return dedupe(items);
  }

  // 폴백: li.items 위젯 목록 (div.title > a, span.nick, span.date)
  const liRe = /<li\b[^>]*class\s*=\s*['"][^'"]*\bitems\b[^'"]*['"][^>]*>([\s\S]*?)<\/li>/gi;
  let lm;
  while ((lm = liRe.exec(src))) {
    const block = lm[1];
    const tM = block.match(/<div\b[^>]*class\s*=\s*['"]title['"][^>]*>\s*<a\b[^>]*href\s*=\s*['"]([^'"]*m=view[^'"]*)['"][^>]*>([\s\S]*?)<\/a>/i);
    if (!tM) continue;
    const href = decodeEntities(tM[1]);
    const docId = (href.match(/[?&]id=(\d{8,})/) || [])[1];
    if (!docId || seen.has(docId)) continue;
    const title = cleanText(tM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const b = (href.match(/[?&]b=([a-z0-9_]+)/i) || [])[1] || 'bullpen';
    const dM = block.match(/<span\b[^>]*class\s*=\s*['"]date['"][^>]*>([^<]*)<\/span>/i);
    seen.add(docId);
    items.push({
      id: `mlbpark-${docId}`,
      site: 'mlbpark',
      title,
      url: `https://mlbpark.donga.com/mp/b.php?id=${docId}&b=${b}&m=view`,
      comments: null,
      views: null,
      votes: null,
      time: dM ? cleanText(dM[1]) || null : null,
      category: null,
    });
  }
  return dedupe(items);
}

/**
 * 인스티즈 이슈 (instiz.net/pt) — 실시간 인기 차트(realchart)
 * - realchart_item > realchart_item_a.sbj > a[instiz.net/pt/<id>] 만 읽는다.
 *   (다른 슬라이드의 name_enter·곱창 등 게시판 링크는 제외)
 * - 순위 span.itsme.rank, 제목 span.post_title, 댓글 span.cmt
 */
function parseInstiz(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const re = /<div\b[^>]*class\s*=\s*"[^"]*realchart_item_a[^"]*\bsbj\b[^"]*"[^>]*>\s*<a\b[^>]*href\s*=\s*"(https:\/\/www\.instiz\.net\/pt\/(\d+))"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(src))) {
    const docId = m[2];
    if (seen.has(docId)) continue;
    const inner = m[3];
    const tM = inner.match(/<span\b[^>]*class\s*=\s*"[^"]*\bpost_title\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const title = cleanText(tM ? tM[1] : inner).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const cM = inner.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcmt\b[^"]*"[^>]*>\s*([\d,]+)\s*<\/span>/i);
    seen.add(docId);
    items.push({
      id: `instiz-${docId}`,
      site: 'instiz',
      title,
      url: m[1],
      comments: cM ? toInt(cM[1]) : null,
      views: null,
      votes: null,
      time: null,
      category: null,
    });
  }
  return dedupe(items);
}

/** SLR클럽 인기글 분류 → 짧은 라벨 ('정치게시판' → '정치') */
function slrclubCategoryLabel(cat) {
  const c = cleanText(cat);
  if (!c) return null;
  if (c.includes('정치')) return '정치';
  if (c.includes('자유')) return '자유';
  if (c.includes('포럼')) return '포럼';
  return c.replace(/게시판$/, '').slice(0, 8);
}

/**
 * SLR클럽 인기글 (slrclub.com/bbs/zboard.php?id=hot_article)
 * - td.list_ctgry 가 있는 행만 읽는다.
 * - td.sbj > a(/bbs/vx2.php?id=hot_article&no=<id>) 제목, 링크 뒤 [N] 댓글 수,
 *   td.list_date 시각, td.list_vote 추천, td.list_click 조회.
 * - 추천인기글이라 정치게시판 글이 섞이므로 분류 라벨을 짧게 붙여 앱의 숨기기 필터와 맞춘다.
 */
function parseSlrclub(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(src))) {
    const row = m[1];
    const catM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\blist_ctgry\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!catM) continue;
    const sbjM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bsbj\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!sbjM) continue;
    const aM = sbjM[1].match(/<a\b[^>]*href\s*=\s*"([^"]*vx2\.php\?[^"]*\bno=(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>([\s\S]*)/i);
    if (!aM) continue;
    const docId = aM[2];
    if (seen.has(docId)) continue;
    const title = cleanText(aM[3]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const after = aM[4];
    const cM = after.match(/\[\s*([\d,]+)\s*\]/);
    const dM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\blist_date\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const vM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\blist_vote\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const hM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\blist_click\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const category = slrclubCategoryLabel(catM[1]);
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `slrclub-${docId}`,
      site: 'slrclub',
      title,
      url: `https://www.slrclub.com/bbs/vx2.php?id=hot_article&no=${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: hM ? toInt(cleanText(hM[1])) : null,
      votes: vM ? toInt(cleanText(vM[1])) : null,
      time: dM ? cleanText(dM[1]) || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 웃긴대학 (web.humoruniv.com/board/humor/list.html?table=pds) — 웃긴자료 목록
 * - 행 단위: <tr id="li_chk_pds-<번호>"> … 다음 행 전까지.
 * - 제목 span[id^="title_chk_"] (또는 a.li), 댓글 span.list_comment_num [N],
 *   td.li_date (날짜 시각), 첫 td.li_und 조회수, span.o 추천수.
 */
function parseHumoruniv(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const starts = [];
  const startRe = /<tr\b[^>]*id\s*=\s*"li_chk_[a-z]+-(\d+)"[^>]*>/gi;
  let m;
  while ((m = startRe.exec(src))) starts.push({ idx: m.index, end: startRe.lastIndex, docId: m[1] });
  for (let i = 0; i < starts.length; i++) {
    const { end, docId } = starts[i];
    if (seen.has(docId)) continue;
    const block = src.slice(end, i + 1 < starts.length ? starts[i + 1].idx : Math.min(src.length, end + 6000));
    const tM = block.match(/<span\b[^>]*id\s*=\s*"title_chk_[a-z]+-\d+"[^>]*>([\s\S]*?)<\/span>/i)
      || block.match(/<a\b[^>]*class\s*=\s*"[^"]*\bli\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!tM) continue;
    const title = cleanText(tM[1]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const cM = block.match(/<span\b[^>]*class\s*=\s*"[^"]*\blist_comment_num\b[^"]*"[^>]*>\s*\[?\s*([\d,]+)\s*\]?\s*<\/span>/i);
    const dM = block.match(/<td\b[^>]*class\s*=\s*"[^"]*\bli_date\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const undTds = [...block.matchAll(/<td\b[^>]*class\s*=\s*"[^"]*\bli_und\b[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)];
    const vM = block.match(/<span\b[^>]*class\s*=\s*"[^"]*\bo\b[^"]*"[^>]*>\s*([\d,]+)\s*<\/span>/i);
    seen.add(docId);
    items.push({
      id: `humoruniv-${docId}`,
      site: 'humoruniv',
      title,
      url: `https://web.humoruniv.com/board/humor/read.html?table=pds&number=${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: undTds.length ? toInt(cleanText(undTds[0][1])) : null,
      votes: vM ? toInt(vM[1]) : null,
      time: dM ? cleanText(dM[1]) || null : null,
      category: null,
    });
  }
  return dedupe(items);
}

/**
 * 와이고수 실시간 (ygosu.com/board/real_article) — 전체 게시판 실시간 인기글
 * - 행 단위 <tr>: td.tit 안 span.category [말머리] + a href="/board/<board>/<번호>/" 제목
 *   + (앵커 밖) span.reply_cnt (N)
 * - td.read 조회수 · td.date 시각(HH:MM) · td.vote 추천수
 * - 공지(notice) · 광고(ad) · real_article/best_article 자체 링크는 제외.
 * - v4.8.1 — '엽게'(엽기게시판)는 일반 유머·연예 글이 대부분이라 게시판 통째 성인 분류를 폐지.
 *   대신 성인·NSFW 표시어(isAdultNsfw)는 하드 제외(App Store 1.2)하고, 나머지는 제목 기준 classifySensitive.
 */
function parseYgosu(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(src))) {
    const row = m[1];
    const tM = row.match(/<td\b[^>]*class\s*=\s*['"]tit['"][^>]*>([\s\S]*?)<\/td>/i);
    if (!tM) continue;
    const cell = tM[1];
    const aM = cell.match(/<a\b[^>]*href\s*=\s*['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities(aM[1]);
    const pM = href.match(/\/board\/([a-z0-9_]+)\/(\d+)/i);
    if (!pM) continue;
    const board = pM[1].toLowerCase();
    const num = pM[2];
    if (board === 'notice' || board === 'ad' || board === 'real_article' || board === 'best_article' || board === 'all_article') continue;
    const key = `${board}-${num}`;
    if (seen.has(key)) continue;
    const title = cleanText(aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const catM = cell.match(/<span\b[^>]*class\s*=\s*['"]category['"][^>]*>\s*\[([^\]]*)\]\s*<\/span>/i);
    const replyM = cell.match(/<span\b[^>]*class\s*=\s*['"]reply_cnt['"][^>]*>\s*\(?\s*([\d,]+)\s*\)?\s*<\/span>/i);
    const viewM = row.match(/<td\b[^>]*class\s*=\s*['"]read\b[^'"]*['"][^>]*>([\s\S]*?)<\/td>/i);
    const dateM = row.match(/<td\b[^>]*class\s*=\s*['"]date['"][^>]*>([\s\S]*?)<\/td>/i);
    const voteM = row.match(/<td\b[^>]*class\s*=\s*['"]vote['"][^>]*>([\s\S]*?)<\/td>/i);
    const category = catM ? cleanText(catM[1]) || null : null;
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(key);
    items.push({
      id: `ygosu-${key}`,
      site: 'ygosu',
      title,
      url: `https://ygosu.com/board/${board}/${num}/`,
      comments: replyM ? toInt(replyM[1]) : null,
      views: viewM ? toInt(viewM[1]) : null,
      votes: voteM ? toInt(voteM[1]) : null,
      time: dateM ? cleanText(dateM[1]) || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v4.5.9 신규: 블라인드 · 이토랜드 HIT ─────────────────────────── */

/* ★ App Store 1.2 성인·NSFW 하드 필터 — 이토랜드 [약후] 태그·성인성 제목은 앱의 '숨기기' 토글과 무관하게
   수집 단계에서 완전히 제외한다. 목록을 유지보수하기 쉽게 단어 배열로 두고 정규식은 한 번만 만든다.
   정규식 조각: 'G\\s?컵'(G컵·G 컵) · '꼴(?:림|리|려…)' — '닮은 꼴·꼴찌' 같은 일상어와 겹쳐 꼴리다 활용형만 잡는다.
   v4.8.1 — 오탐 가드(가슴살·합성인·노출고정·계약후) + 와이고수 '엽게' 통째 분류 폐지에 따른 빈유·러브호텔·AV 추가.
   검사 대상: 제목 + 태그(분류). */
const NSFW_ADULT_WORDS = [
  '(?:^|[^계])약후', 'ㅇㅎ', '후방', '19금', '(?:^|[^합])성인(?!병|식|인)', '그라비아', '자위', '섹시', 'G\\s?컵',
  '노출(?!\\s*(?:고정|변경|보정|계산|조정|방식|모드|값|량|시간|계))', '야짤', '야동', '꼴(?:림|리|려|린다|리네|리겠|리지)', '몸매', '비키니', '가슴(?!살)', '골반', '란제리', '속옷',
  '빈유', '러브호텔', 'AV\\s*(?:배우|딸롱|여배우)',
  // v4.8.4 — 아카라이브 베스트 라이브 실측에서 나온 명백한 성인·성적 표현(창녀·치마속) 추가
  '창녀', '치마속',
  // v4.8.5 — 디시인사이드 실시간 베스트 실측에서 나온 명백한 성인·성적 표현(은꼴·거유) 추가
  '은꼴', '거유',
];
const NSFW_ADULT_RE = new RegExp(NSFW_ADULT_WORDS.join('|'), 'i');
function isAdultNsfw(...parts) {
  return parts.some((p) => p != null && NSFW_ADULT_RE.test(String(p)));
}

/**
 * 블라인드 (www.teamblind.com/kr/) — 홈 피드 SSR HTML
 * - div.article 블록마다: span.topic_tit(토픽) · a.tit(/kr/post/<슬러그>) 제목 · span.like(좋아요) · a.cmt(댓글) · a.pv(조회수)
 * - 토픽 베스트(좋아요·댓글) · Blind Alter 최신 글 · 주제별 목록(조회수)에 같은 글이 겹쳐 나오므로
 *   슬러그 꼬리 ID 로 합치고 비어 있는 지표(좋아요·댓글·조회수)를 서로 채운다.
 * - '광고' 행(쿠팡 링크)은 제외 · 제목 안 아이콘 라벨(<i class="ico ico-img"><em class="blind">이미지 첨부글</em></i>)은 지운다.
 * - 목록 HTML 에 작성 시각이 없어 time 은 null. 인기순 정렬은 앱 인기 공식과 같은
 *   H = ln(1+댓글) + 0.6·ln(1+좋아요) + 0.25·ln(1+조회) (상한 30건은 withRank 가 자른다).
 * - 성인 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseTeamblind(html) {
  const src = String(html);
  const tokenRe = /<div class="(topic-list[^"]*)"|<div\b[^>]*class="article"[^>]*>/gi;
  const tokens = [];
  let m;
  while ((m = tokenRe.exec(src))) tokens.push({ idx: m.index, end: tokenRe.lastIndex, section: m[1] });

  const byKey = new Map();
  const order = [];
  let section = null;
  const numFrom = (mm) => (mm ? parseCountText(cleanText(mm[1].replace(/<i\b[^>]*>[\s\S]*?<\/i>/gi, ' '))) : null);

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.section !== undefined) {
      const head = src.slice(t.idx, t.idx + 500);
      const hm = head.match(/<span class="topic-name">([\s\S]*?)<\/span>/);
      section = hm ? cleanText(hm[1]) || null : null;
      continue;
    }
    const nextIdx = i + 1 < tokens.length ? tokens[i + 1].idx : src.length;
    const block = src.slice(t.end, Math.min(nextIdx, t.end + 6000));
    const aM = block.match(/<a\b([^>]*href="\/kr\/post\/[^"]+"[^>]*)>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities((aM[1].match(/href="([^"]+)"/) || [])[1] || '');
    let slug = href.split('/kr/post/')[1] || '';
    try { slug = decodeURIComponent(slug); } catch { /* 인코딩이 깨져도 꼬리 ID 로 계속 */ }
    slug = slug.split(/[?#]/)[0];
    const key = slug.includes('-') ? slug.slice(slug.lastIndexOf('-') + 1) : slug;
    if (!key) continue;

    const title = cleanText(aM[2].replace(/<i\b[^>]*>[\s\S]*?<\/i>/gi, ' ')).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const topicM = block.match(/<span class="topic_tit">([\s\S]*?)<\/span>/);
    const category = topicM ? cleanText(topicM[1]) || null : section;
    if (category === '광고') continue; // 쿠팡 광고 행

    const comments = numFrom(block.match(/<a\b[^>]*class="[^"]*\bcmt\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i));
    const votes = numFrom(block.match(/<span\b[^>]*class="[^"]*\blike\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i));
    const views = numFrom(block.match(/<a\b[^>]*class="[^"]*\bpv\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i));

    const prev = byKey.get(key);
    if (prev) {
      if (prev.comments == null && comments != null) prev.comments = comments;
      if (prev.votes == null && votes != null) prev.votes = votes;
      if (prev.views == null && views != null) prev.views = views;
      if (!prev.category && category) prev.category = category;
      continue;
    }
    if (isAdultNsfw(title, category)) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    const item = {
      id: `teamblind-${key}`,
      site: 'teamblind',
      title,
      url: `https://www.teamblind.com${href}`,
      comments,
      views,
      votes,
      time: null,
      category: category || null,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    };
    byKey.set(key, item);
    order.push(item);
  }

  const heat = (it) => 1.0 * Math.log1p(it.comments || 0) + 0.6 * Math.log1p(it.votes || 0) + 0.25 * Math.log1p(it.views || 0);
  return order.map((it, i) => ({ it, i, h: heat(it) }))
    .sort((a, b) => b.h - a.h || a.i - b.i)
    .map((x) => x.it);
}

/**
 * 이토랜드 HIT (etoland.co.kr/hit/list) — Next.js SSR 목록
 * - 본문 목록 <ul class=""> 안 <li> 중 <a href="/hit/<게시판>/view/<슬러그>-<번호>"> 행만 읽는다.
 *   (스켈레톤 자리표시 <li>, 하단 '오늘의 HIT 10'·푸터 목록은 범위 밖)
 * - 제목 span.truncate.font-semibold · 댓글 span.comment-s (N) · caption-m 의 | 구분 칸:
 *   상대시각(1분전·22시간전) · 작성자 · 조회 N · 추천 N · [태그(유머·게임·약후…)]
 *   핫딜 행은 라벨 없이 하트(추천)·눈(조회) 아이콘 뒤 숫자로 온다.
 * - ★ App Store 1.2: 제목·태그에 성인/NSFW 표시(약후·그라비아·G컵·자위·섹시·골반 …)가 있으면 수집 단계에서 완전히 뺀다.
 * - category = caption 의 [태그] (태그가 없는 핫딜 게시판 글은 '핫딜').
 */
function parseEtoland(html) {
  const src = String(html);
  // 본문 HIT 목록 ul 찾기: /hit/.../view/ 링크가 5개 이상인 첫 <ul> (없으면 링크가 있는 첫 <ul>, 그래도 없으면 전체)
  let listInner = '';
  const ulRe = /<ul\b[^>]*>([\s\S]*?)<\/ul>/gi;
  let um;
  while ((um = ulRe.exec(src))) {
    const n = (um[1].match(/href="\/hit\/[a-z0-9_]+\/view\//g) || []).length;
    if (n >= 5) { listInner = um[1]; break; }
    if (n > 0 && !listInner) listInner = um[1];
  }
  if (!listInner) listInner = src;

  const items = [];
  const seen = new Set();
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(listInner))) {
    const block = m[1];
    const aM = block.match(/<a\b[^>]*href="(\/hit\/([a-z0-9_]+)\/view\/([^"]+))"/i);
    if (!aM) continue; // 스켈레톤 자리표시
    const href = decodeEntities(aM[1]);
    const board = aM[2].toLowerCase();
    const slugPart = aM[3];
    const numM = slugPart.match(/-(\d+)(?:$|[?#])/);
    const docId = numM ? numM[1] : slugPart.slice(-24);
    if (seen.has(docId)) continue;

    const tM = block.match(/<span\b[^>]*class="[^"]*\btruncate\b[^"]*\bfont-semibold\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    if (!tM) continue;
    const title = cleanText(tM[1]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const cM = block.match(/<span\b[^>]*class="[^"]*\bcomment-s\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const comments = cM ? toInt(cleanText(cM[1])) : null;

    let time = null;
    let views = null;
    let votes = null;
    let tag = null;
    const capM = block.match(/<div\b[^>]*class="[^"]*\bcaption-m\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    if (capM) {
      const segs = capM[1].split(/<span\b[^>]*>\s*\|\s*<\/span>/);
      for (const seg of segs) {
        const plain = cleanText(seg.replace(/<script[\s\S]*?<\/script>/gi, ' '));
        if (/lucide-heart/.test(seg)) { votes = toInt(plain); continue; }
        if (/lucide-eye/.test(seg)) { views = toInt(plain); continue; }
        const vM = plain.match(/^조회\s*([\d,]+)$/);
        if (vM) { views = toInt(vM[1]); continue; }
        const rM = plain.match(/^추천\s*([\d,]+)$/);
        if (rM) { votes = toInt(rM[1]); continue; }
        const gM = plain.match(/^\[\s*(.+?)\s*\]$/);
        if (gM) { tag = gM[1]; continue; }
        if (/^(?:방금|\d+\s*(?:초|분|시간|일)\s*전)$/.test(plain)) time = plain.replace(/\s*전$/, ' 전');
      }
    }

    if (isAdultNsfw(title, tag || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const category = tag || (board === 'hotdeal' ? '핫딜' : null);
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `etoland-${docId}`,
      site: 'etoland',
      title,
      url: `https://etoland.co.kr${href}`,
      comments,
      views,
      votes,
      time,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v4.6.0 신규 5곳: 쿨엔조이 · 다모앙 인기글 · 어미새 · 퀘이사존 · 오늘의유머 ───────────────────────────
   5곳 모두 국내 IP(갤럭시북)에서만 열린다 — 해외 IP는 Cloudflare(403)·nginx 403·타임아웃으로 막힌다.
   그래서 수집기는 차단을 실패로 세지 않고 skipped:true 로 건너뛰어 직전 수집분을 그대로 유지한다(oneulshopping '지그재그' 패턴). */

/**
 * 쿨엔조이 지름/알뜰정보 (coolenjoy.net/bbs/jirum) — 핫딜 게시판 (group: hotdeal)
 * - 목록 <ul class="na-table"> 의 <li class="d-md-table-row"> 행마다:
 *   · 분류 div#abcd (기타·모바일·PC관련·이벤트·게임·의류잡화·가전 …)
 *   · 제목 a.na-subject (/bbs/jirum/<번호>) — 앞에 붙은 [네이버]·[지마켓]·[알리] 등 구매처 말머리는 제목의 일부로 둔다.
 *   · 댓글 span.count-plus [N] (댓글 수가 링크 <a>N</a> 로 감싸인 행도 cleanText 로 숫자만 뽑는다)
 *   · 등록일 sr-only '등록일' 뒤 (12.10 · 26.11.12 · 20:26) · 조회 sr-only '조회' 뒤 · 추천 span.rank-icon_vote
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseCoolenjoy(html) {
  const src = String(html);
  const ulM = src.match(/<ul\b[^>]*class="[^"]*\bna-table\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/i);
  const listSrc = ulM ? ulM[1] : src;
  const items = [];
  const seen = new Set();
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(listSrc))) {
    const block = m[1];
    const aM = block.match(/<a\b[^>]*class="[^"]*\bna-subject\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue; // 공지·안내 행
    const href = decodeEntities((aM[0].match(/href\s*=\s*"([^"]+)"/i) || [])[1] || '');
    const docId = (href.match(/\/bbs\/jirum\/(\d+)/) || [])[1];
    if (!docId || seen.has(docId)) continue;
    const title = cleanText(aM[1]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const catM = block.match(/<div\b[^>]*id\s*=\s*"abcd"[^>]*>([\s\S]*?)<\/div>/i);
    const category = catM ? cleanText(catM[1]) || null : null;
    const cM = block.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcount-plus\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const vM = block.match(/조회<\/span>\s*([\d,]+)/i);
    const tM = block.match(/등록일<\/span>\s*([^<]+)/i);
    const rM = block.match(/class\s*=\s*"[^"]*\brank-icon_vote\b[^"]*"[^>]*>\s*([\d,]+)\s*</i);
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `coolenjoy-${docId}`,
      site: 'coolenjoy',
      title,
      url: `https://coolenjoy.net/bbs/jirum/${docId}`,
      comments: cM ? toInt(cleanText(cM[1])) : null,
      views: vM ? toInt(vM[1]) : null,
      votes: rM ? toInt(rM[1]) : null,
      time: tM ? cleanText(tM[1]) || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 다모앙 주간 인기글 (damoang.net/best) — 2026년 N주 인기글
 * - 본문 <ol class="divide-border …"> 의 <li class="py-2.5"> 행마다:
 *   · <a href="/free/<번호>">제목</a> 뒤 <span class="… text-xs">free</span> = 게시판 이름
 *   · 목록에는 댓글·조회·추천·시각이 없다 → time:null, 지표 null (순위는 주간 인기 집계 순 그대로)
 * - 자유게시판(/free)의 'a.post-row' 목록은 예전 parseDamoang 이 그대로 담당한다 (이 페이지에는 없음).
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseDamoangBest(html) {
  const src = String(html);
  const olM = src.match(/<ol\b[^>]*class="[^"]*\bdivide-border\b[^"]*"[^>]*>([\s\S]*?)<\/ol>/i);
  const listSrc = olM ? olM[1] : src;
  const items = [];
  const seen = new Set();
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(listSrc))) {
    const block = m[1];
    const aM = block.match(/<a\b[^>]*href\s*=\s*["'](?:https:\/\/damoang\.net)?\/free\/(\d+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const docId = aM[1];
    if (seen.has(docId)) continue;
    const title = cleanText(aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const bM = block.match(/<span\b[^>]*class\s*=\s*"[^"]*\btext-xs\b[^"]*"[^>]*>([^<]*)<\/span>/i);
    const board = bM ? cleanText(bM[1]) : '';
    const category = board ? (board === 'free' ? '자유' : board) : null;
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `damoang-${docId}`,
      site: 'damoang',
      title,
      url: `https://damoang.net/free/${docId}`,
      comments: null,
      views: null,
      votes: null,
      time: null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 어미새 자유게시판 (eomisae.co.kr/fe) — XpressEngine/Rhymix 표
 * - <table class="_listA"> 의 <tr> 행 중 공지·고정 인기글(tr.notice)과 AD 행(제목 링크 없음)은 뺀다.
 * - td.title 안: span.cate(말머리 — 패션·잡담 …) · a.pjax[href="/fe/<번호>"] 제목 · a.tt_cm 댓글
 *   · 그 밖: 공지 td 가 아닌 날짜 td(12.26) · td.m_no 두 개가 [조회, 추천]
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseEomisae(html) {
  const src = String(html);
  const tblM = src.match(/<table\b[^>]*class="[^"]*\b_listA\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  const listSrc = tblM ? tblM[1] : src;
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(listSrc))) {
    const attrs = m[1];
    const block = m[2];
    if (/\bclass\s*=\s*"[^"]*\bnotice\b/i.test(attrs)) continue; // 공지 · 고정 인기글
    const tM = block.match(/<td\b[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!tM) continue;
    const cell = tM[1];
    const aM = cell.match(/<a\b[^>]*class="[^"]*\bpjax\b[^"]*"[^>]*href="\/fe\/(\d+)"[^>]*>([\s\S]*?)<\/a>/i)
      || cell.match(/<a\b[^>]*href="\/fe\/(\d+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue; // AD 행
    const docId = aM[1];
    if (seen.has(docId)) continue;
    const title = cleanText(aM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const catM = cell.match(/<span\b[^>]*class="[^"]*\bcate\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const category = catM ? cleanText(catM[1]) || null : null;
    const cM = cell.match(/<a\b[^>]*class="[^"]*\btt_cm\b[^"]*"[^>]*>\s*([\d,]+)\s*<\/a>/i);
    const mNos = [...block.matchAll(/<td\b[^>]*class="[^"]*\bm_no\b[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => cleanText(x[1]));
    const dM = block.match(/<td>\s*(\d{1,2}[.\-/]\d{1,2}[^<]*?)\s*<\/td>/i);
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `eomisae-${docId}`,
      site: 'eomisae',
      title,
      url: `https://eomisae.co.kr/fe/${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: mNos.length > 0 ? toInt(mNos[0]) : null,
      votes: mNos.length > 1 ? toInt(mNos[1]) : null,
      time: dM ? dM[1].trim() || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/** 퀘이사존 숫자 표기 — '1.3천' → 1300 (조회·추천이 k2 형식으로 줄어든다) */
function parseQuasarCount(s) {
  const t = cleanText(s).replace(/\s+/g, '');
  const m = t.match(/^([\d.]+)\s*(천|만)?/);
  if (!m) return null;
  let n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  if (m[2] === '천') n *= 1000;
  else if (m[2] === '만') n *= 10000;
  return Math.round(n);
}

/**
 * 퀘이사존 핫딜 (quasarzone.com/bbs/qb_saleinfo) — 핫딜 게시판 (group: hotdeal)
 * - <div class="v2-list-row v2-list-row--hotdeal" data-qc-board="qb_saleinfo" data-qc-id="<번호>"> 행마다:
 *   · 분류 span.v2-badge (생활/식품·PC/하드웨어·게임/SW …) · 제목 a.subject-link
 *   · 댓글 span.qc-count-comment · 추천 span.v2-list-row__num.qc-count-good · 조회 span.qc-count-hit
 *     (조회·추천은 '1.3천' 같은 k2 표기 → parseQuasarCount) · 시각 span.v2-list-row__time (41분 전 · 1시간 전)
 * - 파트너 핫딜(div.v2-partner-row · data-qc-id 없음 · qb_partnersaleinfo 링크)은 광고라 제외.
 * - '종료'(is-done) 표시가 붙은 거래도 글이므로 그대로 담는다.
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseQuasarzone(html) {
  const src = String(html);
  const starts = [];
  const openRe = /<div\b[^>]*class="[^"]*\bv2-list-row\b[^"]*"[^>]*>/gi;
  let om;
  while ((om = openRe.exec(src))) starts.push({ idx: om.index, end: openRe.lastIndex, open: om[0] });
  const items = [];
  const seen = new Set();
  for (let i = 0; i < starts.length; i++) {
    const st = starts[i];
    if (/\bv2-partner-row\b/.test(st.open)) continue; // 파트너 핫딜(광고)
    const idM = st.open.match(/data-qc-id\s*=\s*"(\d+)"/);
    if (!idM) continue;
    const docId = idM[1];
    if (seen.has(docId)) continue;
    const block = src.slice(st.end, i + 1 < starts.length ? Math.min(starts[i + 1].idx, st.end + 8000) : Math.min(src.length, st.end + 8000));
    const aM = block.match(/<a\b[^>]*class="[^"]*\bsubject-link\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const title = cleanText(aM[1]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const catM = block.match(/<span\b[^>]*class="[^"]*\bv2-badge\b[^"]*"[^>]*>([^<]*)<\/span>/i);
    const category = catM ? cleanText(catM[1]) || null : null;
    const cM = block.match(/class="[^"]*\bqc-count-comment\b[^"]*"[^>]*>([^<]*)</i);
    const gM = block.match(/class="[^"]*\bqc-count-good\b[^"]*"[^>]*>([^<]*)</i);
    const hM = block.match(/class="[^"]*\bqc-count-hit\b[^"]*"[^>]*>([^<]*)</i);
    const tM = block.match(/class="[^"]*\bv2-list-row__time\b[^"]*"[^>]*>([^<]*)</i);
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `quasarzone-${docId}`,
      site: 'quasarzone',
      title,
      url: `https://quasarzone.com/bbs/qb_saleinfo/views/${docId}`,
      comments: cM ? parseQuasarCount(cM[1]) : null,
      views: hM ? parseQuasarCount(hM[1]) : null,
      votes: gM ? parseQuasarCount(gM[1]) : null,
      time: tM ? cleanText(tM[1]).replace(/\s+전$/, ' 전') || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 오늘의유머 베스트오브베스트 (todayhumor.co.kr/board/list.php?table=bestofbest)
 * - <table class="table_list"> 의 <tr class="view list_tr_<게시판>"> 행마다:
 *   · td.icon 안 div.board_icon_mini <게시판>(humordata·sisa …) → 페이지 게시판 안내표의 한글 이름(유머자료·시사 …)으로 바꿔 category 로
 *   · td.subject 안 a(/board/view.php?…) 제목 · span.list_memo_count_span [N] 댓글
 *   · td.date (26/12/26 03:16) · td.hits 조회 · td.oknok 추천
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseTodayhumor(html) {
  const src = String(html);
  const boardNames = new Map();
  const bnRe = /board_icon_mini\s+([a-z0-9_]+)'?[^>]*>\s*<\/div>\s*<a\b[^>]*list\.php\?table=\1[^>]*>([^<]+)<\/a>/gi;
  let bm;
  while ((bm = bnRe.exec(src))) boardNames.set(bm[1], cleanText(bm[2]));
  const tblM = src.match(/<table\b[^>]*class="[^"]*\btable_list\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  const listSrc = tblM ? tblM[1] : src;
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(listSrc))) {
    const attrs = m[1];
    const block = m[2];
    if (!/\bclass\s*=\s*"[^"]*\bview\b/i.test(attrs)) continue; // 광고·안내 행
    const sM = block.match(/<td\b[^>]*class="[^"]*\bsubject\b[^"]*"[^>]*>[\s\S]*?<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!sM) continue;
    const href = decodeEntities(sM[1]);
    const docId = (href.match(/[?&]no=(\d+)/) || [])[1];
    if (!docId || seen.has(docId)) continue;
    const title = cleanText(sM[2]).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    const boardM = block.match(/board_icon_mini\s+([a-z0-9_]+)/i);
    const board = boardM ? boardM[1] : '';
    const category = board ? (boardNames.get(board) || board) : null;
    const cM = block.match(/list_memo_count_span[^>]*>\s*\[?\s*([\d,]+)\s*\]?/i);
    const dM = block.match(/<td\b[^>]*class="[^"]*\bdate\b[^"]*"[^>]*>([^<]*)<\/td>/i);
    const hM = block.match(/<td\b[^>]*class="[^"]*\bhits\b[^"]*"[^>]*>([^<]*)<\/td>/i);
    const kM = block.match(/<td\b[^>]*class="[^"]*\boknok\b[^"]*"[^>]*>([^<]*)<\/td>/i);
    if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');
    seen.add(docId);
    items.push({
      id: `todayhumor-${docId}`,
      site: 'todayhumor',
      title,
      url: `https://www.todayhumor.co.kr/board/view.php?table=bestofbest&no=${docId}`,
      comments: cM ? toInt(cM[1]) : null,
      views: hM ? toInt(hM[1]) : null,
      votes: kM ? toInt(kM[1]) : null,
      time: dM ? cleanText(dM[1]) || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v4.6.2 신규 2곳: 긱뉴스 · OKKY (해외 IP 에서도 200) ─────────────────────────── */

/** Atom XML 필드 안의 <![CDATA[…]]> 를 벗긴다 (없으면 그대로) */
function unwrapCdata(s) {
  const t = String(s ?? '').trim();
  const m = t.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  return m ? m[1] : t;
}

/**
 * 긱뉴스 (news.hada.io) — 공식 Atom XML RSS (https://news.hada.io/rss/news · 200 · 약 20건)
 * - <entry> 마다: <title><![CDATA[…]]></title> · <link href='https://news.hada.io/topic?id=…&utm_…'/> ·
 *   <id> · <published>/<updated>(ISO) · <author><name> · <content> HTML(CDATA)
 * - 링크의 utm_* 추적 파라미터는 떼고 https://news.hada.io/topic?id=<번호> 로 맞춘다.
 * - RSS 에는 댓글·추천·조회 지표가 없다 → 전부 null (인기순은 작성 시각 감쇠로 정렬).
 * - author · summary(본문 첫 200자) 를 함께 남긴다.
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseGeeknews(xml) {
  const src = String(xml);
  const items = [];
  const seen = new Set();
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let m;
  while ((m = entryRe.exec(src))) {
    const block = m[1];
    const tM = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = tM ? cleanText(unwrapCdata(tM[1])).slice(0, 160) : '';
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const linkM = block.match(/<link\b[^>]*href\s*=\s*['"]([^'"]+)['"][^>]*\/?>/i);
    const idUrlM = block.match(/<id\b[^>]*>\s*([^<]+?)\s*<\/id>/i);
    const rawLink = decodeEntities((linkM ? linkM[1] : (idUrlM ? idUrlM[1] : '')).trim());
    const idUrl = idUrlM ? decodeEntities(idUrlM[1].trim()) : '';
    let docId = (rawLink.match(/[?&]id=(\d+)/) || [])[1] || (idUrl.match(/[?&]id=(\d+)/) || [])[1] || '';
    let url = docId ? `https://news.hada.io/topic?id=${docId}` : rawLink.replace(/[?&]utm_[^=&]+=[^&]*/g, '').replace(/[?&]$/, '');
    if (!docId) docId = (idUrl.match(/topic\?id=(\d+)/) || [])[1] || (idUrl || url).slice(-32);
    if (!docId || !url) continue;
    if (seen.has(docId)) continue;

    const pubM = block.match(/<published\b[^>]*>\s*([^<]+?)\s*<\/published>/i) || block.match(/<updated\b[^>]*>\s*([^<]+?)\s*<\/updated>/i);
    const time = pubM ? cleanText(pubM[1]) || null : null;
    const authorM = block.match(/<author\b[^>]*>[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>/i);
    const author = authorM ? cleanText(unwrapCdata(authorM[1])) || null : null;
    const contentM = block.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i) || block.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    const summaryText = contentM ? cleanText(unwrapCdata(contentM[1])) : '';
    const summary = summaryText ? summaryText.slice(0, 200) : null;

    if (isAdultNsfw(title, summary || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, '');
    seen.add(docId);
    items.push({
      id: `geeknews-${docId}`,
      site: 'geeknews',
      title,
      url,
      comments: null,
      views: null,
      votes: null,
      time,
      category: null,
      author,
      summary,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 긱뉴스 HTML 목록 (news.hada.io/ · ?page=2 · ?page=3) — v4.8.1 글 수 확장용 (RSS 20건 + 이전 페이지 글 보강)
 * - div[class='topic_row'][data-topic-state-id] 행마다:
 *   · a.topic-title-link[href=외부 원문] 안 h2.topic-title-heading = 제목
 *   · div.topicdesc a = 요약(200자) · span#tp<번호> = points · data-topic-comment-count = 댓글 수
 *   · points by <a>= 작성자 · <time datetime="2026-12-28T13:00:04+09:00"> = 작성 시각
 * - 링크는 RSS 파서와 같게 긱뉴스 토픽 페이지(https://news.hada.io/topic?id=<번호>) · 조회수 없음(views:null)
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseGeeknewsList(html) {
  const src = String(html);
  const starts = [];
  const openRe = /<div\b[^>]*class=['"]topic_row['"][^>]*>/gi;
  let om;
  while ((om = openRe.exec(src))) starts.push({ idx: om.index, end: openRe.lastIndex });
  const items = [];
  const seen = new Set();
  for (let i = 0; i < starts.length; i++) {
    const block = src.slice(starts[i].end, i + 1 < starts.length ? starts[i + 1].idx : Math.min(src.length, starts[i].end + 6000));
    const idM = src.slice(starts[i].idx, starts[i].end).match(/data-topic-state-id=['"]?(\d+)/i);
    if (!idM) continue;
    const docId = idM[1];
    if (seen.has(docId)) continue;
    const tM = block.match(/<h2\b[^>]*class=['"]topic-title-heading['"][^>]*>([\s\S]*?)<\/h2>/i);
    const title = tM ? cleanText(tM[1]).slice(0, 160) : '';
    if (!title || title.length < 2 || looksGarbled(title)) continue;
    /* RSS 파서와 같은 규칙 — 링크는 외부 원문이 아니라 긱뉴스 토픽 페이지(topic?id=<번호>) */
    const url = `https://news.hada.io/topic?id=${docId}`;
    const pM = block.match(/<span\b[^>]*id=['"]tp\d+['"][^>]*>\s*([\d,]+)\s*<\/span>/i);
    const cM = block.match(/data-topic-comment-count=['"]?(\d+)/i);
    const timeM = block.match(/<time\b[^>]*datetime=['"]([^'"]+)['"]/i);
    const aM = block.match(/points\s+by\s*<a\b[^>]*>([\s\S]*?)<\/a>/i);
    const dM = block.match(/<div\b[^>]*class=['"]topicdesc['"][^>]*>([\s\S]*?)<\/div>/i);
    const summaryText = dM ? cleanText(dM[1].replace(/<a\b[^>]*>/gi, ' ').replace(/<\/a>/gi, ' ')) : '';
    const summary = summaryText ? summaryText.slice(0, 200) : null;
    if (isAdultNsfw(title, summary || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, '');
    seen.add(docId);
    items.push({
      id: `geeknews-${docId}`,
      site: 'geeknews',
      title,
      url,
      comments: cM ? toInt(cM[1]) : null,
      views: null,
      votes: pM ? toInt(pM[1]) : null,
      time: timeM ? timeM[1] : null,
      category: null,
      author: aM ? cleanText(aM[1]) || null : null,
      summary,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * OKKY (okky.kr) — 홈 SSR HTML 의 두 목록을 한 번의 응답으로 읽는다 (실측 2026-12-28 · 385KB · 약 25건)
 * ① "오늘의 인기글" 탭(TODAY_BEST) 패널 (약 10건)
 * ② "전체" 탭(content-all) 패널 (약 15~18건 · v4.8.1 글 수 확장)
 * - /todays-best 는 CSR 이라 비어 있어서 홈 HTML(서버 렌더)을 읽는다.
 * ① TODAY_BEST — 탭 패널 id="…-content-TODAY_BEST" 안(다음 role="tabpanel" 전까지):
 *   · a[href="/articles/<번호>"] = 제목 (line-clamp-1 … font-semibold)
 *   · 제목 뒤 span.ml-1.inline-block … (<!-- -->N<!-- -->) = 댓글 수 (없으면 0/비공개 → null)
 *   · 옆 배지 a[href="/community/<…>" 또는 "/spaces/<…>"] 안 div[data-slot="badge"] = 카테고리/스페이스
 *   · 데스크톱 2열 그리드와 모바일 캐러셀에 같은 글이 두 번 들어 있어 id 로 중복을 제거한다.
 * ② content-all — div[data-slot="item"] 블록마다:
 *   · 홍보광고 행(머리 배지 a[href="/events/promote"] · '커뮤니티 | 홍보광고')은 제외
 *   · a.line-clamp-2[href="/articles/<번호>" 또는 "/spaces/<슬러그>/<번호>"] 제목 (뒤 span '(N)' 은 댓글 수로 분리)
 *   · 첫 배지 a[href="/community/<…>" 또는 "/spaces/<…>"] 안 마지막 span = 카테고리/스페이스 이름
 *   · <time datetime="2026-12-28T17:31:57"> = 작성 시각 · footer aria-label="추천 수" 안 span = 추천 수
 *   · 조회는 목록에 없다 → null
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2).
 */
function parseOkky(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();

  /* ① TODAY_BEST 패널 */
  const pm = src.match(/id="[^"]*-content-TODAY_BEST"/i);
  if (pm) {
    const rest = src.slice(pm.index + pm[0].length);
    const endIdx = rest.search(/role="tabpanel"/i);
    const panel = endIdx >= 0 ? rest.slice(0, endIdx) : rest.slice(0, 80000);
    const anchors = [];
    const aRe = /<a\b[^>]*href="\/articles\/(\d+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(panel))) anchors.push({ id: m[1], titleRaw: m[2], idx: m.index, end: aRe.lastIndex });

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (seen.has(a.id)) continue; // 데스크톱 그리드 ↔ 모바일 캐러셀 중복
      const title = cleanText(a.titleRaw).slice(0, 160);
      if (!title || title.length < 2 || looksGarbled(title)) continue;
      const segEnd = i + 1 < anchors.length ? anchors[i + 1].idx : Math.min(panel.length, a.end + 3000);
      const seg = panel.slice(a.end, segEnd);
      const cM = seg.match(/<span\b[^>]*class="[^"]*\binline-block\b[^"]*\btracking-tight\b[^"]*"[^>]*>\s*\(([\s\S]*?)\)\s*<\/span>/i);
      const comments = cM ? toInt(cleanText(cM[1])) : null;
      const bM = seg.match(/<a\b[^>]*href="\/(?:community|spaces)\/[^"]*"[^>]*>[\s\S]{0,600}?data-slot="badge"[^>]*>([\s\S]*?)<\/div>/i);
      const category = bM ? cleanText(bM[1]) || null : null;
      if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
      const sensitiveKind = classifySensitive(title, category || '');
      seen.add(a.id);
      items.push({
        id: `okky-${a.id}`,
        site: 'okky',
        title,
        url: `https://okky.kr/articles/${a.id}`,
        comments,
        views: null,
        votes: null,
        time: null,
        category,
        ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
      });
    }
  }

  /* ② content-all 패널 (전체 탭 최신 글) */
  const am = src.match(/id="[^"]*-content-all"/i);
  if (am) {
    const rest = src.slice(am.index + am[0].length);
    const endIdx = rest.search(/role="tabpanel"/i);
    const panel = endIdx >= 0 ? rest.slice(0, endIdx) : rest.slice(0, 120000);
    const blocks = panel.split(/data-slot="item"/).slice(1);
    for (const block of blocks) {
      const tagM = block.match(/<a\b[^>]*class="[^"]*\bline-clamp-2\b[^"]*"[^>]*>/i);
      if (!tagM) continue;
      const hrefM = tagM[0].match(/href="([^"]+)"/i);
      if (!hrefM) continue;
      /* 홍보광고 행(머리 배지 a[href="/events/promote"] · '커뮤니티 | 홍보광고')은 제외 */
      if (/href="\/events\/promote"/i.test(block.slice(0, tagM.index))) continue;
      const href = decodeEntities(hrefM[1]);
      const hm = href.match(/^\/(articles|spaces\/[a-z0-9_-]+)\/(\d+)/i);
      if (!hm) continue;
      const docId = hm[2];
      const oid = `okky-${docId}`;
      if (seen.has(oid)) continue;
      const after = block.slice(tagM.index + tagM[0].length);
      const closeIdx = after.indexOf('</a>');
      let titleRaw = closeIdx >= 0 ? after.slice(0, closeIdx) : '';
      /* 제목 뒤 span.inline-block.tracking-tight '(N)' = 댓글 수 → 제목에서 뗀다 */
      const cM = titleRaw.match(/<span\b[^>]*class="[^"]*\binline-block\b[^"]*\btracking-tight\b[^"]*"[^>]*>\s*\(([\s\S]*?)\)\s*<\/span>/i);
      const comments = cM ? toInt(cleanText(cM[1])) : null;
      if (cM) titleRaw = titleRaw.replace(cM[0], '');
      const title = cleanText(titleRaw).slice(0, 160);
      if (!title || title.length < 2 || looksGarbled(title)) continue;
      const catA = block.match(/<a\b[^>]*href="\/(?:community|spaces)\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
      let category = null;
      if (catA) {
        const spans = [...catA[1].matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/gi)].map((x) => cleanText(x[1])).filter(Boolean);
        category = spans.length ? spans[spans.length - 1] : (cleanText(catA[1]) || null);
      }
      const tM = block.match(/<time\b[^>]*datetime="([^"]+)"/i);
      const vM = block.match(/aria-label="추천 수"[^>]*>[\s\S]{0,900}?<span[^>]*>\s*([\d,]+)\s*<\/span>/i);
      if (isAdultNsfw(title, category || '')) continue; // ★ 성인·NSFW 하드 필터 (App Store 1.2)
      const sensitiveKind = classifySensitive(title, category || '');
      seen.add(docId);
      items.push({
        id: oid,
        site: 'okky',
        title,
        url: `https://okky.kr${href}`,
        comments,
        views: null,
        votes: vM ? toInt(vM[1]) : null,
        time: tM ? tM[1] : null,
        category,
        ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
      });
    }
  }
  return dedupe(items);
}

/**
 * 리멤버 커뮤니티 (community.rememberapp.co.kr/main) — Next.js SSR `__NEXT_DATA__` (React Query dehydratedState)
 * - 한 번의 /main 응답(실측 2026-12-28 · HTTP 200 · 약 270KB)에 세 목록이 들어 있다 (총 45건):
 *   ① best_posts/data[] — '베스트글' 20건 (post.id · title · viewCount · commentCount · reaction.count.likeCount · createdAt · boardName)
 *   ② recommendation_posts/data[] — '추천글'(좋아요 30+) 10건 (postId · title · community{id,name} · board{name} · 지표 · createdAt 없음)
 *   ③ posts/data[] — '새글피드' 15건 (①과 같은 모양)
 * - 링크는 https://community.rememberapp.co.kr/post/<id> (실측 HTTP 200 · canonical 일치)
 * - category: ②의 community{id,name} 으로 만든 id→name 표에서 고르고(예: 회사생활·이직/커리어·결혼생활), 없으면 boardName.
 * - 성인·NSFW 하드 필터: 제목·분류(isAdultNsfw) + 본문 텍스트의 SENSITIVE_ADULT_RE (App Store 1.2).
 *   예: "도와주세요 ㅠㅠ 스웨디시가 무엇인가요?? ㅠㅠ" 는 본문에 '모텔' → 제외.
 * - ★ 비로그인 게스트 댓글 로그인 벽 필터 (2026-12-28 45건 전수 실측):
 *   리멤버는 게스트(isGuest: true)에게 전역 clientConfig `communityHideCommentsFromGuest: true` 를 적용해
 *   댓글이 1개 이상인 글(45건 중 40건 · 댓글 있는 글 전부)에서 첫 '공감순' 댓글 1개 뒤를
 *   "지금 바로 리멤버 회원이 되어 모든 댓글을 확인하세요" 오버레이(blur)로 덮는다.
 *   댓글 API(https://community-api.rememberapp.co.kr/posts/<id>/comments)도 게스트에게 `data: []` 를 준다.
 *   커뮤니티(회사생활·이직/커리어·결혼생활·연애·재테크·자유주제·이슈토론·서류/면접 팁)·게시판(라운지·Q&A) 구분 없이 동일하며,
 *   달리 말하면 "공개 글 플래그" 같은 구분 필드는 없다. 댓글이 0개인 글(45건 중 5건)만 벽 없이 그대로 열린다.
 *   → 2026-12-28에는 오늘의탑 '로그인 없음' 원칙에 맞게 **commentCount === 0 인 글만 수집**했다.
 * - ★ 2026-12-29 사용자 지시("리멤버는 베스트글 20건 진행하자 그럼") — **베스트글(best_posts) 20건은 댓글 유무와 관계없이 수집**한다.
 *   베스트글 원문은 게스트에게도 그대로 열리고, 댓글만 로그인 벽 뒤에 있다. 추천글(recommendation_posts)·새글피드(posts)는
 *   기존처럼 벽 없이 열리는 댓글 0개 글만 수집한다(보수적 변경 — 기존에 수집하던 글은 그대로 두고 베스트글만 넓힌다).
 * - 같은 글이 두 목록에 겹치면 먼저 나온 것(베스트 → 추천 → 새글)만 남긴다 · sensitiveKind 는 제목·분류만 판정.
 */
function parseRemember(html) {
  const src = String(html);
  const m = src.match(/<script\b[^>]*\bid\s*=\s*["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return [];
  let next;
  try { next = JSON.parse(m[1]); } catch { return []; }
  const queries = next?.props?.pageProps?.dehydratedState?.queries;
  if (!Array.isArray(queries)) return [];

  const byKey = new Map();
  for (const q of queries) {
    const key = Array.isArray(q?.queryKey) ? q.queryKey : [];
    if (typeof key[0] === 'string' && !byKey.has(key[0])) byKey.set(key[0], q);
  }
  const listOf = (name) => {
    const arr = byKey.get(name)?.state?.data?.data;
    return Array.isArray(arr) ? arr : [];
  };

  const communityNames = new Map();
  for (const p of listOf('recommendation_posts')) {
    const c = p?.community;
    if (c?.id != null && c?.name) communityNames.set(Number(c.id), cleanText(c.name));
  }

  const items = [];
  const seen = new Set();
  const count = (v) => {
    if (v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
  };
  const push = (p, boardName, { allowComments = false } = {}) => {
    if (!p) return;
    const rawId = p.postId ?? p.id; // 추천글은 추천 레코드 id(p.id)와 실제 글 id(p.postId)가 다르다 → 글 id 우선
    if (rawId == null) return;
    const id = String(rawId);
    if (!/^\d+$/.test(id) || seen.has(id)) return;
    const title = cleanText(p.title).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) return;
    // ★ 비로그인 게스트 댓글 로그인 벽 필터(2026-12-28 실측) — 댓글이 1개 이상이면 게스트에게
    //   '모든 댓글을 확인하세요' 오버레이가 뜨고 댓글 API도 비어 있다. 벽 없이 열리는 댓글 0개 글만 통과.
    //   2026-12-29 사용자 지시로 베스트글(best_posts)만 allowComments 로 이 필터를 건너뛴다(베스트글 20건 수집).
    if (!allowComments && count(p.commentCount) !== 0) return;
    const cid = p.communityId ?? p.community?.id;
    const communityName = cid != null ? communityNames.get(Number(cid)) : null;
    const category = cleanText(communityName || boardName || p.board?.name || '') || null;
    const body = typeof p.text === 'string' ? p.text : '';
    if (isAdultNsfw(title, category || '')) return;                 // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    if (body && SENSITIVE_ADULT_RE.test(body)) return;             // 본문의 성인·유흥 표현(모텔·원나잇 …)도 하드 제외
    const sensitiveKind = classifySensitive(title, category || '');
    const rc = p.reaction?.count;
    seen.add(id);
    items.push({
      id: `remember-${id}`,
      site: 'remember',
      title,
      url: `https://community.rememberapp.co.kr/post/${id}`,
      comments: count(p.commentCount),
      views: count(p.viewCount),
      votes: rc ? count(rc.likeCount ?? rc.totalCount) : null,
      time: p.createdAt || null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  };

  for (const row of listOf('best_posts')) push(row?.post, row?.post?.boardName, { allowComments: true });
  for (const p of listOf('recommendation_posts')) push(p, p?.board?.name);
  for (const p of listOf('posts')) push(p, p?.boardName);
  return dedupe(items);
}

/* ─────────────────────────── v4.8.4 신규 2곳: 아카라이브 · 딜바다 ─────────────────────────── */

/**
 * 아카라이브 베스트 라이브 (arca.live/b/live) — 채널별 추천을 많이 받은 글 모음 (group: humor)
 * - 2026-12-29 비로그인 HTML 실측: <div class="vrow hybrid"> 행이 1페이지 44건 · 2페이지 44건 · 3페이지 47건.
 *   광고·공지는 <a class="vrow column notice"> 라 이 행에 걸리지 않는다.
 * - 행마다:
 *   · 제목 a.title.hybrid-title href="/b/live/<글번호>?p=N" — 안의 이미지 아이콘(span.media-icon)과
 *     댓글 수 span.info > span.comment-count [17] 를 뺀 나머지가 제목
 *   · 채널 배지 a.badge href="/b/<채널>" title="<채널명> 채널" → category (첫 배지 = 원 채널. 뒤의 ?category= 배지는 분류)
 *   · 시각 <time datetime="2026-12-29T09:54:09.000Z"> (UTC ISO) · 조회 span.vcol.col-view · 추천 span.vcol.col-rate
 *   · 댓글 [N] — 댓글 수 표시가 없는 행은 comments: null
 * - 링크는 https://arca.live/b/live/<글번호> (목록의 ?p= 페이지 쿼리는 뺀다)
 * - 성인·NSFW 표시 글은 isAdultNsfw(제목, 채널) 로 하드 제외 (App Store 1.2) · classifySensitive 민감 분류
 * - 해외 IP 에서 Node fetch 는 HTTP 403 Cloudflare 챌린지("Just a moment...") → fetchText 의 curl 1회 폴백으로 200.
 */
function parseArcalive(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  /* 행 시작 <div class="vrow hybrid"> 로 쪼갠다 — 각 조각은 그 행의 내용이고 다음 행 앞에서 끝난다 */
  const blocks = src.split(/<div\b[^>]*class\s*=\s*"[^"]*\bvrow\b[^"]*\bhybrid\b[^"]*"[^>]*>/i);
  for (let i = 1; i < blocks.length; i++) {
    const row = blocks[i];
    const tM = row.match(/<a\b[^>]*class\s*=\s*"[^"]*\bhybrid-title\b[^"]*"[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
      || row.match(/<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*class\s*=\s*"[^"]*\bhybrid-title\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!tM) continue;
    const href = decodeEntities(tM[1]);
    const idM = href.match(/\/b\/live\/(\d+)/i) || href.match(/\/b\/[a-z0-9_]+\/(\d+)/i);
    if (!idM) continue;
    const id = idM[1];
    if (seen.has(id)) continue;

    const inner = tM[2].replace(/<span\b[^>]*class\s*=\s*"[^"]*\binfo\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
    const title = cleanText(inner).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const chM = row.match(/<a\b[^>]*class\s*=\s*"[^"]*\bbadge\b[^"]*"[^>]*href\s*=\s*"\/b\/([a-z0-9_]+)"[^>]*title\s*=\s*"([^"]*)"/i);
    const category = chM ? cleanText(decodeEntities(chM[2])).replace(/\s*채널$/, '') || null : null;
    if (isAdultNsfw(title, category || '')) continue;               // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');

    const cM = row.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcomment-count\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const timeM = row.match(/<time\b[^>]*datetime\s*=\s*"([^"]+)"/i);
    const viewM = row.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcol-view\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const rateM = row.match(/<span\b[^>]*class\s*=\s*"[^"]*\bcol-rate\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    seen.add(id);
    items.push({
      id: `arcalive-${id}`,
      site: 'arcalive',
      title,
      url: `https://arca.live/b/live/${id}`,
      comments: cM ? toInt(cleanText(cM[1])) : null,
      views: viewM ? toInt(cleanText(viewM[1])) : null,
      votes: rateM ? toInt(cleanText(rateM[1])) : null,
      time: timeM ? timeM[1] : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 딜바다 국내핫딜 (www.dealbada.com/bbs/board.php?bo_table=deal_domestic) — 그누보드 목록 (group: hotdeal)
 * - 2026-12-29 실측: 1페이지 15건(공지 1건 제외) · 2페이지 15건 · 3페이지 15건.
 *   (비로그인·해외 IP 에서도 Node fetch 200 · UTF-8 · www.dealbada.com 로 리다이렉트되므로 www 주소를 쓴다)
 * - <div class="tbl_head01 ..."> 안 <tbody> 의 <tr> 행마다(공지 행 tr.bo_notice 는 제외):
 *   · td.td_cate > a → 분류(기타·카메라·의류/잡화 …)
 *   · td.td_subject > a href="//www.dealbada.com/bbs/board.php?bo_table=deal_domestic&amp;wr_id=573627&page=1"
 *     → 글번호 wr_id · 제목(댓글 수 span.cnt_cmt [N] 와 span.sound_only 는 뺀다) · 댓글 수 cnt_cmt(없으면 0)
 *   · td.td_date → '18:38'(오늘) · '12-28'(올해) · '2025-12-31'(지난해) 형식 그대로 저장(앱이 시각으로 해석)
 *   · td.td_num_g 바로 앞 td.td_num → 조회수 · td.td_num_g → '추천 / 비추천'(<span style="color:#ac3131">776</span> / <span style="color:#1f00b5">1</span>) 앞 숫자 = 추천
 * - 링크는 https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic&wr_id=<번호> (page 쿼리 제거)
 * - 성인·NSFW 표시 글은 isAdultNsfw 로 하드 제외 (App Store 1.2) · classifySensitive 민감 분류
 */
function parseDealbada(html) {
  const src = String(html);
  const listM = src.match(/<div\b[^>]*class\s*=\s*"[^"]*\btbl_head01\b[^"]*"[^>]*>[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/i);
  const table = listM ? listM[1] : src;
  const tbM = table.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  const body = tbM ? tbM[1] : table;

  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(body))) {
    if (/\bbo_notice\b/i.test(m[1])) continue; // 공지 행
    const row = m[2];
    const subjectTd = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btd_subject\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!subjectTd) continue;
    const aM = subjectTd[1].match(/<a\b[^>]*href\s*=\s*"([^"]*wr_id=(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const id = aM[2];
    if (seen.has(id)) continue;
    const cleanTitleHtml = aM[3].replace(/<span\b[^>]*class\s*=\s*"[^"]*\b(?:cnt_cmt|sound_only)\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
    const title = cleanText(cleanTitleHtml).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    const cM = subjectTd[1].match(/<span\b[^>]*class\s*=\s*"[^"]*\bcnt_cmt\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const catM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btd_cate\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const category = catM ? cleanText(catM[1]) || null : null;
    if (isAdultNsfw(title, category || '')) continue;               // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');

    const dateM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btd_date\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    /* td_num_g 바로 앞 td_num 셀이 조회수 — 그보다 앞의 td_num 은 글 번호라 [\d,]+ + 바로 뒤 td_num_g 로 좁혀 잡는다 */
    const viewM = row.match(/<td\b[^>]*class\s*=\s*"td_num">\s*([\d,]+)\s*<\/td>\s*<td\b[^>]*class\s*=\s*"td_num_g"/i)
      || row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btd_num\b[^"]*"[^>]*>\s*([\d,]+)\s*<\/td>\s*<td\b[^>]*class\s*=\s*"[^"]*\btd_num_g\b[^"]*"[^>]*>/i);
    const voteM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\btd_num_g\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    seen.add(id);
    items.push({
      id: `dealbada-${id}`,
      site: 'dealbada',
      title,
      url: `https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic&wr_id=${id}`,
      comments: cM ? toInt(cleanText(cM[1])) : 0,
      views: viewM ? toInt(viewM[1]) : null,
      votes: voteM ? toInt(cleanText(voteM[1]).split('/')[0]) : null,
      time: dateM ? cleanText(dateM[1]) || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v4.8.5 신규: 디시인사이드 실시간 베스트 ─────────────────────────── */

/**
 * 디시인사이드 실시간 베스트 (gall.dcinside.com/board/lists/?id=dcbest) — 여러 갤러리 인기글 모음 (group: humor)
 * - 2026-12-30 비로그인 HTML 실측: 1페이지 49건(설문·AD·공지 3행 제외) · 2페이지 50건 · 3페이지 50건.
 *   설문(`gall_num` 설문) · AD(`gall_num` AD) · 공지(`data-type="icon_notice"`) 행은 `us-post` 클래스가 없어 제외된다.
 * - 게시글 행 `<tr class="ub-content us-post thum" data-no="497577" data-type="icon_btimebest">`:
 *   · `data-no` = 글번호
 *   · `td.gall_tit > a[href="/board/view/?id=dcbest&no=<번호>&_dcbest=1&page=N"]` 안:
 *     `<div class="thumimg ...">`(썸네일) · `<em class="icon_img ...">`(아이콘) · `<strong>[기갤]</strong>`(갤러리 말머리) 를 뺀 나머지가 제목
 *   · 같은 td 안 `a.reply_numbox > span.reply_num` `[19]` = 댓글 수 (없으면 0)
 *   · `td.gall_date title="2026-12-30 00:01:02"` = 작성 시각 (KST)
 *   · `td.gall_count` = 조회수 · `td.gall_recommend` = 추천수
 *   · `<strong>[기갤]</strong>` → `category` (괄호 뗀 갤러리 약칭)
 * - 링크는 https://gall.dcinside.com/board/view/?id=dcbest&no=<번호> (목록의 `_dcbest`·`page` 쿼리 제거)
 * - 성인·NSFW 표시 글은 isAdultNsfw(제목, 갤러리) 로 하드 제외 (App Store 1.2) · classifySensitive 민감 분류
 * - 해외 IP Node fetch 는 HTTP 403 Cloudflare 챌린지("Just a moment...") → fetchText 의 curl 1회 폴백으로 200.
 */
function parseDcinside(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = trRe.exec(src))) {
    const attrs = m[1];
    const row = m[2];
    const cls = (attrs.match(/class\s*=\s*"([^"]*)"/i) || [])[1] || '';
    if (!/\bus-post\b/i.test(cls)) continue; // 공지(icon_notice) · 설문 · AD 행 제외
    const noM = attrs.match(/data-no\s*=\s*"(\d+)"/i);
    if (!noM) continue;
    const id = noM[1];
    if (seen.has(id)) continue;

    const titM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bgall_tit\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    if (!titM) continue;
    const titCell = titM[1];
    const aM = titCell.match(/<a\b[^>]*href\s*=\s*"([^"]*\/board\/view\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const href = decodeEntities(aM[1]);
    if (!/[?&]no=\d+/.test(href)) continue;
    let inner = aM[2]
      .replace(/<div\b[^>]*class\s*=\s*"[^"]*\bthumimg\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi, ' ')
      .replace(/<em\b[^>]*class\s*=\s*"[^"]*\bicon_img\b[^"]*"[^>]*>[\s\S]*?<\/em>/gi, ' ');
    const galM = inner.match(/<strong\b[^>]*>\s*\[([^\]]{1,20})\]\s*<\/strong>/i);
    const category = galM ? cleanText(galM[1]) || null : null;
    if (galM) inner = inner.replace(galM[0], ' ');
    const title = cleanText(inner).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) continue;

    if (isAdultNsfw(title, category || '')) continue;               // ★ 성인·NSFW 하드 필터 (App Store 1.2)
    const sensitiveKind = classifySensitive(title, category || '');

    const repM = titCell.match(/<span\b[^>]*class\s*=\s*"[^"]*\breply_num\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const dateM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bgall_date\b[^"]*"[^>]*title\s*=\s*"([^"]+)"/i);
    const viewM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bgall_count\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    const recM = row.match(/<td\b[^>]*class\s*=\s*"[^"]*\bgall_recommend\b[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
    seen.add(id);
    items.push({
      id: `dcinside-${id}`,
      site: 'dcinside',
      title,
      url: `https://gall.dcinside.com/board/view/?id=dcbest&no=${id}`,
      comments: repM ? toInt(cleanText(repM[1])) : 0,
      views: viewM ? toInt(cleanText(viewM[1])) : null,
      votes: recM ? toInt(cleanText(recM[1])) : null,
      time: dateM ? decodeEntities(dateM[1]).trim() || null : null,
      category,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  }
  return dedupe(items);
}

/**
 * 다모앙 자유게시판 (damoang.net/free) — 해외 IP는 Cloudflare 챌린지로 막혀
 * 한국 IP(갤럭시북)에서만 수집된다. 마크업이 바뀌어도 동작하도록
 * li.list-group-item 블록 우선 → 없으면 /free/<번호> 앵커 기준으로 폴백한다.
 */
function parseDamoang(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const pickNum = (block, re) => { const m = block.match(re); return m ? toInt(m[1]) : null; };
  const pushFrom = (block, id, titleSrc, extra = {}) => {
    if (!id || seen.has(id)) return;
    const rawTitle = cleanText(titleSrc).replace(/\s*\[\s*\d+\s*\]\s*$/, '').replace(/\s+N\s*$/, '').trim();
    const title = (extra.attrTitle && extra.attrTitle.length > rawTitle.length ? extra.attrTitle : rawTitle).slice(0, 160);
    if (!title || title.length < 2 || looksGarbled(title)) return;
    const rest = block;
    const cM = rest.match(/\[\s*(\d{1,4})\s*\]/);
    const vM = rest.match(/(?:조회\s*(?:수\s*)?[:：]?\s*)([\d,]+)/)
      || rest.match(/class\s*=\s*"[^"]*(?:view|hit|count)[^"]*"[^>]*>\s*([\d,]+)\s*</i);
    const rM = rest.match(/(?:추천|공감|좋아요)\s*[:：]?\s*([\d,]+)/)
      || rest.match(/class\s*=\s*"[^"]*(?:vote|like|recommend|rcmd|heart)[^"]*"[^>]*>\s*([\d,]+)\s*</i);
    const tM = rest.match(/\b(\d{1,2}:\d{2})\b/);
    const sensitiveKind = classifySensitive(title, '');
    seen.add(id);
    items.push({
      id: `damoang-${id}`,
      site: 'damoang',
      title,
      url: `https://damoang.net/free/${id}`,
      comments: cM ? toInt(cM[1]) : null,
      views: vM ? toInt(vM[1]) : null,
      votes: rM ? toInt(rM[1]) : null,
      time: tM ? tM[1] : null,
      category: null,
      ...(sensitiveKind ? { sensitive: true, sensitiveKind } : {}),
    });
  };

  // 1) 모던 목록: 행 전체가 <a class="post-row"> 앵커 · 제목 .post-title[-(read-dimmed)] · 메타 .mobile-meta
  const rowRe = /<a\b([^>]*class\s*=\s*"[^"]*\bpost-row\b[^"]*"[^>]*)>/gi;
  const rows = [];
  let rm;
  while ((rm = rowRe.exec(src))) {
    const href = (rm[1].match(/href\s*=\s*['"]([^'"]+)['"]/i) || [])[1] || '';
    const id = (href.match(/\/free\/(\d+)/) || [])[1];
    rows.push({ idx: rm.index, end: rowRe.lastIndex, id: id || null });
  }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r.id) continue;
    const block = src.slice(r.end, i + 1 < rows.length ? Math.min(rows[i + 1].idx, r.end + 8000) : Math.min(src.length, r.end + 8000));
    const tM = block.match(/<span\b[^>]*class\s*=\s*"[^"]*\bpost-title(?:-read-dimmed)?\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    if (!tM) continue;
    pushFrom(block, r.id, tM[1]);
  }
  if (items.length) return dedupe(items);

  // 2) li.list-group-item 블록
  const liRe = /<li\b([^>]*class\s*=\s*"[^"]*\blist-group-item\b[^"]*"[^>]*)>([\s\S]*?)<\/li>/gi;
  const blocks = [];
  let lm;
  while ((lm = liRe.exec(src))) blocks.push({ attrs: lm[1], inner: lm[2] });
  for (const { attrs, inner } of blocks) {
    if (/\bnotice\b/i.test(attrs)) continue;
    const aM = inner.match(/<a\b([^>]*href\s*=\s*["'](?:https:\/\/damoang\.net)?\/free\/(\d+)[^"']*["'][^>]*)>([\s\S]*?)<\/a>/i);
    if (!aM) continue;
    const attrTitle = (aM[1].match(/\btitle\s*=\s*"([^"]+)"/i) || [])[1];
    pushFrom(inner, aM[2], aM[3], { attrTitle: attrTitle ? cleanText(attrTitle) : null });
  }
  if (items.length) return dedupe(items);

  // 3) 폴백: /free/<번호> 앵커 기준 (앵커~다음 앵커 사이 블록)
  const aRe = /<a\b([^>]*href\s*=\s*["'](?:https:\/\/damoang\.net)?\/free\/(\d+)[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const anchors = [];
  let am;
  while ((am = aRe.exec(src))) anchors.push({ idx: am.index, id: am[2], inner: am[3], attrs: am[1] });
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const block = src.slice(a.idx, i + 1 < anchors.length ? Math.min(anchors[i + 1].idx, a.idx + 2500) : Math.min(src.length, a.idx + 2500));
    const attrTitle = (a.attrs.match(/\btitle\s*=\s*"([^"]+)"/i) || [])[1];
    pushFrom(block, a.id, a.inner, { attrTitle: attrTitle ? cleanText(attrTitle) : null });
  }
  return dedupe(items);
}

/**
 * 알구몬 핫딜 (algumon.com/n/deal) — 해외 IP는 자체 차단(E001)으로 막혀
 * 한국 IP(갤럭시북)에서만 수집된다. SvelteKit 마크업이 바뀌어도 동작하도록
 * /n/deal/<번호> 앵커 기준으로 카드 블록(앵커~다음 앵커)을 읽는다.
 */
function parseAlgumon(html) {
  const src = String(html);
  const items = [];
  const seen = new Set();
  const aRe = /<a\b([^>]*href\s*=\s*["'](?:https:\/\/www\.algumon\.com)?\/n\/deal\/(\d+)[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const anchors = [];
  let am;
  while ((am = aRe.exec(src))) anchors.push({ idx: am.index, end: aRe.lastIndex, id: am[2], inner: am[3], attrs: am[1] });
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (seen.has(a.id)) continue;
    const block = src.slice(a.idx, i + 1 < anchors.length ? Math.min(anchors[i + 1].idx, a.idx + 3000) : Math.min(src.length, a.idx + 3000));
    const attrTitle = (a.attrs.match(/\btitle\s*=\s*"([^"]+)"/i) || [])[1];
    let title = attrTitle ? cleanText(attrTitle) : cleanText(a.inner);
    // 카드 전체를 감싼 앵커면 가격·버튼 문구가 섞이므로 첫 줄 위주로 다듬는다
    title = title.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!title || title.length < 4 || looksGarbled(title)) continue;
    if (/^(?:\d+\s*)?(?:명\s*보는중|사고싶다|샀어요|댓글|공유)$/.test(title)) continue;
    const cM = block.match(/댓글\s*[:：]?\s*([\d,]+)/) || block.match(/class\s*=\s*"[^"]*comment[^"]*"[^>]*>\s*([\d,]+)\s*</i);
    const tM = block.match(/(\d+)\s*(분|시간)\s*전/);
    seen.add(a.id);
    items.push({
      id: `algumon-${a.id}`,
      site: 'algumon',
      title,
      url: `https://www.algumon.com/n/deal/${a.id}`,
      comments: cM ? toInt(cM[1]) : null,
      views: null,
      votes: null,
      time: tM ? `${tM[1]}${tM[2]} 전` : null,
      category: '핫딜',
    });
  }
  return dedupe(items);
}

/* ─────────────────────────── v3.5 교차 사이트 중복·재탕 병합 ─────────────────────────── */

/** 제목 정규화: 소문자, 대괄호·괄호 말머리, 문장부호·이모지, 공백 정리 */
function normalizeTitleForDup(title) {
  return String(title ?? '')
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 정규화 URL: 추적 파라미터(utm_*, ref, fbclid, gclid, si) 제거, www.·프로토콜 정리 */
function normalizeUrlForDup(url) {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const params = [...u.searchParams.entries()]
      .filter(([k]) => !/^(?:utm_.*|ref|ref_?src|fbclid|gclid|igshid|si|mc_cid|mc_eid)$/i.test(k))
      .filter(([, v]) => v !== '')
      .sort(([a], [b]) => a.localeCompare(b));
    const qs = params.map(([k, v]) => `${k}=${v}`).join('&');
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `${host}${path}${qs ? `?${qs}` : ''}`;
  } catch {
    return raw.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  }
}

/** 문자 2-gram Dice 유사도 (0~1) */
function titleSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2);
    grams.set(g, (grams.get(g) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const c = grams.get(g) || 0;
    if (c > 0) { inter += 1; grams.set(g, c - 1); }
  }
  return (2 * inter) / ((a.length - 1) + (b.length - 1));
}

/**
 * 교차 사이트 중복·재탕 병합.
 * - 서로 다른 사이트의 글이며 (1) 정규화 URL 이 같거나 (2) 정규화 제목 유사도 80%↑ 이면 하나만 남긴다.
 * - 댓글 → 조회 → 추천 순으로 높은 글을 남기고, 합쳐진 다른 사이트는 kept.alsoSites 에 기록한다.
 * - 제목이 너무 짧은 글(정규화 5자 미만)은 오병합을 막기 위해 유사도 비교에서 뺀다.
 */
function mergeCrossSiteDuplicates(items) {
  const real = items.filter((it) => it && !it.sample);
  const normTitle = new Map();
  const normUrl = new Map();
  for (const it of real) {
    normTitle.set(it, normalizeTitleForDup(it.title));
    normUrl.set(it, normalizeUrlForDup(it.url));
  }
  const score = (it) => [it.comments ?? -1, it.views ?? -1, it.votes ?? -1];
  const higher = (a, b) => {
    const sa = score(a); const sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] > sb[i];
    return false;
  };

  // 클러스터: 같은 사이트는 한 클러스터에 하나까지만 (같은 사이트 글끼리는 합치지 않는다)
  const clusters = [];
  const memberCluster = new Map();
  for (const it of real) {
    const t = normTitle.get(it);
    const u = normUrl.get(it);
    let hit = null;
    for (const c of clusters) {
      if (c.sites.has(it.site)) continue;            // 이미 이 사이트가 들어 있는 묶음이면 같은 사이트 재탕으로 보고 건드리지 않는다
      const urlHit = !!u && c.urls.has(u);
      const titleHit = t.length >= 5 && c.titles.some((ct) => ct.length >= 5 && titleSimilarity(t, ct) >= TITLE_DUP_THRESHOLD);
      if (urlHit || titleHit) { hit = c; break; }
    }
    if (!hit) {
      clusters.push({ rep: it, sites: new Set([it.site]), titles: [t], urls: new Set(u ? [u] : []), members: [it] });
      memberCluster.set(it, clusters[clusters.length - 1]);
      continue;
    }
    hit.sites.add(it.site);
    hit.titles.push(t);
    if (u) hit.urls.add(u);
    hit.members.push(it);
    memberCluster.set(it, hit);
    if (higher(it, hit.rep)) hit.rep = it;          // 댓글 → 조회 → 추천 순으로 높은 글을 남긴다
  }

  const dropped = new Set();
  const merged = [];
  for (const c of clusters) {
    if (c.members.length < 2) continue;
    const rep = c.rep;
    const others = c.members.filter((m) => m !== rep);
    for (const o of others) dropped.add(o);
    // 출처 정보 병합: 남긴 글에 다른 사이트·다른 URL 을 기록 (crossHot 이 이 사이트들도 함께 센다)
    rep.alsoSites = [...new Set([...c.sites].filter((s) => s !== rep.site))];
    const otherUrls = [...new Set(others.map((o) => o.url).filter((x) => x && x !== rep.url))];
    if (otherUrls.length) rep.alsoUrls = otherUrls;
    merged.push({
      kept: rep.id, keptSite: rep.site,
      dropped: others.map((o) => o.id),
      droppedSites: others.map((o) => o.site),
      sites: [...c.sites],
      reason: normalizeUrlForDup(rep.url) && others.some((o) => normalizeUrlForDup(o.url) === normalizeUrlForDup(rep.url)) ? 'url' : 'title',
    });
  }
  const keptItems = items.filter((it) => !dropped.has(it));
  return { items: keptItems, merged };
}

/* ─────────────────────────── v4.6.0 국내 IP 전용 5곳 — 해외 IP 차단은 '건너뜀' ───────────────────────────
   쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머는 국내 IP(갤럭시북)에서만 열린다.
   해외 IP에서는 Cloudflare(403 · 'Just a moment...' · 퀘이사존 보안 확인) · nginx 403 · 타임아웃(쿨엔조이) · 0B 로 막힌다.
   oneulshopping '지그재그' 패턴 그대로: 차단을 실패로 세지 않고 err.skip=true 로 건너뛰어
   직전 수집분이 있으면 ok:true · skipped:true 로 그대로 유지하고, 없으면 ok:false(건너뜀)로 기록한다. */
const DOMESTIC_BLOCK_HTTP = new Set([403, 429, 430, 435, 503]);

/** 차단·타임아웃·빈 응답처럼 '해외 IP라서 건너뛴 것'으로 볼 오류인지 */
function isDomesticBlockError(err) {
  if (!err) return false;
  if (err.skip === true) return true;
  const st = Number(err.httpStatus);
  if (Number.isFinite(st) && st > 0) {
    if (DOMESTIC_BLOCK_HTTP.has(st)) return true;
    if (err.bytes === 0) return true; // HTTP 200 + 0B (해외 IP 빈 응답)
  }
  const msg = String(err.message || '');
  return /시간 초과|네트워크 오류|빈 응답|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up/i.test(msg);
}

/** 건너뛴 국내 전용 사이트의 결과 — 직전 수집분을 stale:true 로 이어받고 status.skipped=true 를 남긴다 */
function buildSkipOutcome({ site, err, prevItems = [], checkedAt, prevUpdatedAt = null, ms = 0 }) {
  const carried = prevItems.map((it) => ({ ...it, stale: true, collectedAt: it.collectedAt || prevUpdatedAt || null }));
  const kept = carried.length > 0;
  return {
    carried,
    status: {
      name: site.name, ok: kept, skipped: true, count: 0,
      error: kept ? null : (err?.message || String(err)),
      hint: kept ? null : (err?.hint || null),
      httpStatus: err?.httpStatus ?? null, bytes: err?.bytes ?? null, ms,
      source: site.url, checkedAt, sample: false, stale: kept, carriedOver: carried.length,
    },
  };
}

/**
 * HTTP 200 응답이 '보안 확인(챌린지) 페이지' 자체인지 — 실제 목록 페이지와 구분한다.
 * - 실제 목록 페이지(5곳 92~569KB)에는 Cloudflare Turnstile 위젯· 개발 주석이 들어있을 수 있어(=다모앙),
 *   본문 어디에 'Turnstile' 이 있어도 그 자체로는 챌린지가 아니다.
 * - 200 응답에서는 ① 문서 title 이 'Just a moment…'·'접속 전에 보안 확인'·'보안 검사/시스템'인 경우,
 *   또는 ② 문서가 챌린지 페이지처럼 작고(60KB 이하) 챌린지 표시가 있을 때만 챌린지로 본다.
 */
const CHALLENGE_TITLE_RE = /just a moment|attention required|접속 전에 보안 확인|보안\s*검사|보안\s*시스템/i;
const CHALLENGE_BODY_RE = /just a moment|cf-chl|challenge-platform|challenges\.cloudflare\.com|turnstile/i;
function looksChallengePage(text, bytes = null) {
  const t = String(text || '');
  const titleM = t.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? cleanText(titleM[1]) : '';
  if (CHALLENGE_TITLE_RE.test(title)) return true;
  const size = bytes != null ? bytes : Buffer.byteLength(t);
  if (size > 60000) return false;
  return CHALLENGE_BODY_RE.test(t.slice(0, 6000));
}

/* v4.6.0 — 국내 전용 5곳 curl 폴백. 갤럭시북 PowerShell 실측(2026-12-26 22:55 KST): 이 명령 그대로 5곳 모두 200 OK
   (curl.exe -s -L -m 15 -A 'Mozilla/5.0 Chrome/131' <url>).
   갤럭시북 00:15 수집에서 Node fetch(undici)가 다모앙·퀘이사존에 Cloudflare 403(Just a moment… · 접속 전에 보안 확인)을
   주었고, 기존 범용 curl 폴백(전체 Chrome UA + Accept 헤더 + --compressed)도 막혔다. 그래서 국내 전용 5곳은
   실측에서 200 을 받은 이 간단한 curl 명령 그대로 같은 공개 페이지를 1회 더 요청한다. (우회·위조 아님) */
const DOMESTIC_CURL_UA = 'Mozilla/5.0 Chrome/131';
function domesticCurlArgs(url) {
  return ['-s', '-L', '--max-time', String(Math.round(TIMEOUT_MS / 1000)), '-A', DOMESTIC_CURL_UA, '-w', `\n${CURL_STATUS_MARKER}%{http_code}`, url];
}
async function curlFetchDomestic(url) {
  const started = Date.now();
  let stdout;
  try {
    ({ stdout } = await execFileP(CURL_BIN, domesticCurlArgs(url), { timeout: TIMEOUT_MS + 5000, maxBuffer: 16 * 1024 * 1024, encoding: 'buffer', windowsHide: true }));
  } catch (err) {
    throw Object.assign(new CollectError(`curl 폴백 실패: ${err.message}`), { ms: Date.now() - started });
  }
  const parsed = parseCurlOutput(stdout);
  if (!parsed) throw Object.assign(new CollectError('curl 폴백: 응답 파싱 실패'), { ms: Date.now() - started });
  return { ...parsed, ms: Date.now() - started, via: 'curl' };
}

/** 국내 전용 사이트 1페이지 요청 — Node fetch → (차단·타임아웃·0B·보안 확인 페이지) 국내용 curl 폴백 1회 → 그래도 막히면 err.skip=true 로 건너뜀 */
async function fetchDomesticOnce(url) {
  let firstErr = null;
  try {
    const res = await fetchText(url, { curlFallback: false });
    if (!looksChallengePage(res.text, res.bytes)) {
      return { text: res.text, httpStatus: res.status, bytes: res.bytes, ms: res.ms };
    }
    firstErr = Object.assign(new CollectError('보안 확인 페이지 응답 (Cloudflare challenge)', { httpStatus: res.status, bytes: res.bytes, hint: '해외 IP 차단 — 국내 IP(갤럭시북)에서만 수집' }), { ms: res.ms, skip: true });
  } catch (err) {
    firstErr = err;
  }
  try {
    const c = await curlFetchDomestic(url);
    if (c.status === 200 && c.text.trim() && !looksChallengePage(c.text, c.bytes)) {
      return { text: c.text, httpStatus: c.status, bytes: c.bytes, ms: c.ms, via: 'curl' };
    }
  } catch { /* curl 없음·실패 → 원래 오류로 건너뜀 */ }
  if (isDomesticBlockError(firstErr)) firstErr.skip = true;
  throw firstErr;
}

/** 국내 전용 사이트 1페이지 수집 (기존 시그니처 유지) */
async function collectDomestic(url, parser) {
  const res = await fetchDomesticOnce(url);
  return { items: parser(res.text), httpStatus: res.httpStatus, bytes: res.bytes, ms: res.ms, ...(res.via ? { via: res.via } : {}) };
}

/** v4.6.1 — 국내 전용 사이트도 공개 목록 1~3페이지 순차 수집 (1페이지 차단 시 기존처럼 skipped 처리) */
async function collectDomesticPaged(pageUrl, parser) {
  return collectPaged({ pageUrl, fetchPage: (url) => fetchDomesticOnce(url), parse: parser });
}

/* ─────────────────────────── 사이트 정의 ─────────────────────────── */

function buildSites() {
  return [
    {
      id: 'fmkorea',
      name: '에펨코리아',
      short: '에펨',
      group: 'humor',
      url: 'https://www.fmkorea.com/best',
      // v4.8.2 — 실제 Chrome/Edge 브라우저(collector/fmkorea_browser.mjs)로 1회 1페이지만 수집.
      //   성공 후 90분 간격 · 차단(챌린지) 시 120분→최대 240분 백오프 · 내부 자동 재시도 없음.
      //   Node fetch·curl.exe 는 2026-12-29 06:45 KST 이후 HTTP 430/435(에펨 보안 시스템·Turnstile)만 받아 제거했다.
      cooldown: { okIntervalMs: 90 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 },
      async collect() {
        const t0 = Date.now();
        const res = await collectFmkoreaViaBrowser({ url: this.url });
        if (!res.ok) {
          /* 챌린지 → httpStatus 435 로 기존 차단 백오프(120→240분) · 브라우저/playwright 없음 → cooldownMs(90분) 로 요청 없이 조용히 스킵 */
          const err = new CollectError(res.message, { httpStatus: res.httpStatus ?? null, bytes: res.bytes ?? null, hint: res.hint || null });
          if (res.cooldownMs) err.cooldownMs = res.cooldownMs;
          throw Object.assign(err, { ms: Date.now() - t0 });
        }
        return { items: parseFmkorea(res.text), httpStatus: res.status ?? 200, bytes: res.bytes, ms: Date.now() - t0, via: 'browser' };
      },
    },
    {
      id: 'dogdrip',
      name: '개드립',
      short: '개드립',
      group: 'humor',
      url: 'https://www.dogdrip.net/dogdrip',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u), parse: parseDogdrip });
      },
    },
    {
      id: 'ruliweb',
      name: '루리웹',
      short: '루리웹',
      group: 'humor',
      url: 'https://bbs.ruliweb.com/best/humor',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u), parse: parseRuliweb });
      },
    },
    {
      id: 'theqoo',
      name: '더쿠',
      short: '더쿠',
      group: 'humor',
      url: 'https://theqoo.net/hot',
      pages: 3,
      async collect() {
        // 더쿠가 공식 제공하는 "정치 카테고리 제외" 토글 쿠키 — 1~3페이지 모두 같은 쿠키로 요청
        const headers = { Cookie: 'THEQOO_SQUARE_NO_POLITICS=1' };
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u, { headers }), parse: parseTheqoo });
      },
    },
    {
      id: 'natepann',
      name: '네이트판',
      short: '네이트판',
      group: 'humor',
      url: 'https://pann.nate.com/talk/ranking',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u), parse: parseNatepann });
      },
    },
    {
      id: 'ppomppu',
      name: '뽐뿌',
      short: '뽐뿌',
      group: 'hotdeal',
      url: 'https://www.ppomppu.co.kr/rss.php?id=ppomppu',
      async collect() {
        // 1순위: 공식 RSS. 응답 인코딩은 본문 선언(XML 선언 UTF-8)·헤더를 자동 판별해 디코딩한다.
        // (예전처럼 euc-kr 을 강제하면 UTF-8 본문이 깨진다.) 해외 IP에서 빈 응답이면 게시판 HTML로 한 번 더 시도.
        let firstErr = null;
        try {
          const { text, ms, status, bytes } = await fetchText(this.url);
          const items = parsePpomppuRss(text);
          if (items.length) return { items, httpStatus: status, bytes, ms, source: 'RSS' };
          firstErr = new CollectError(`RSS 응답은 왔지만 항목 0건 (${bytes} bytes)`, { httpStatus: status, bytes, hint: '해외 IP에서 빈 RSS를 주는 경우 국내 IP(갤럭시북)에서 다시 시도' });
        } catch (e) {
          firstErr = e;
        }
        await sleep(1200);
        const boardUrl = 'https://www.ppomppu.co.kr/zboard/zboard.php?id=ppomppu';
        try {
          const { text, ms, status, bytes } = await fetchText(boardUrl);
          const items = parsePpomppuHtml(text);
          if (items.length) return { items, httpStatus: status, bytes, ms, source: 'HTML' };
          throw firstErr;
        } catch (e2) {
          if (firstErr && firstErr.httpStatus) {
            firstErr.message = `${firstErr.message} / 게시판 HTML: ${e2.httpStatus ? 'HTTP ' + e2.httpStatus : e2.message}`;
          }
          throw firstErr || e2;
        }
      },
    },
    {
      id: 'clien',
      name: '클리앙',
      short: '클리앙',
      group: 'humor',
      url: 'https://www.clien.net/service/board/park?od=T33',
      pages: 3,
      async collect() {
        // 1순위: 모두의공원 '공감순'(od=T33) 1~3페이지 (페이지 파라미터 po=0,1,2) — 최근 24시간 안에 공감을 많이 받은 인기 글
        let firstErr = null;
        try {
          const out = await collectPaged({
            pageUrl: (p) => (p === 1 ? this.url : `https://www.clien.net/service/board/park?od=T33&po=${p - 1}`),
            fetchPage: (u) => fetchText(u), parse: parseClien,
          });
          if (out.items.length) return { ...out, source: '공감순' };
          firstErr = new CollectError(`공감순 페이지는 응답했지만 게시글 0건 (${out.bytes} bytes)`, { httpStatus: out.httpStatus, bytes: out.bytes });
        } catch (e) {
          firstErr = e;
        }
        // 2순위: 정렬 파라미터 없는 기본 목록(등록일순)
        await sleep(1200);
        try {
          const out = await collectPaged({
            pageUrl: (p) => (p === 1 ? 'https://www.clien.net/service/board/park' : `https://www.clien.net/service/board/park?po=${p - 1}`),
            fetchPage: (u) => fetchText(u), parse: parseClien,
          });
          if (out.items.length) return { ...out, source: '등록일순' };
          throw firstErr || new CollectError('게시글 0건 (마크업 변경 가능성)', { httpStatus: out.httpStatus, bytes: out.bytes });
        } catch (e2) {
          throw firstErr || e2;
        }
      },
    },
    {
      id: 'bobaedream',
      name: '보배드림',
      short: '보배드림',
      group: 'humor',
      url: 'https://www.bobaedream.co.kr/list?code=best',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}&page=${p}`), fetchPage: (u) => fetchText(u), parse: parseBobaedream });
      },
    },
    /* ── v3.5 신규: 해외 GitHub Actions 5곳 ── */
    {
      id: 'instiz',
      name: '인스티즈',
      short: '인스티즈',
      group: 'humor',
      url: 'https://www.instiz.net/pt',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseInstiz(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'mlbpark',
      name: 'MLB파크',
      short: 'MLB',
      group: 'humor',
      /* v4.5 — 최신 목록(m=list) 대신 TODAY BEST 인기 페이지. 파서가 BULLPEN 실시간 위젯(댓글·조회)을 우선 읽는다 */
      url: 'https://mlbpark.donga.com/mp/best.php?b=bullpen',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseMlbpark(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'inven',
      name: '인벤',
      short: '인벤',
      group: 'humor',
      url: 'https://www.inven.co.kr/board/webzine/2097',
      pages: 3,
      async collect() {
        // 인벤 목록 페이지 파라미터는 ?p=N (1페이지 50건)
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?p=${p}`), fetchPage: (u) => fetchText(u), parse: parseInven });
      },
    },
    {
      id: '82cook',
      name: '82쿡',
      short: '82쿡',
      group: 'humor',
      url: 'https://www.82cook.com/entiz/enti.php?bn=15',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}&page=${p}`), fetchPage: (u) => fetchText(u), parse: parse82cook });
      },
    },
    {
      id: 'slrclub',
      name: 'SLR클럽',
      short: 'SLR',
      group: 'humor',
      url: 'https://www.slrclub.com/bbs/zboard.php?id=hot_article',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}&page=${p}`), fetchPage: (u) => fetchText(u), parse: parseSlrclub });
      },
    },
    /* ── v3.5 신규: 국내 갤럭시북 (해외 IP 차단 → 국내 IP에서만 수집) ──
       (v3.6 — 다모앙·알구몬은 Cloudflare/봇 차단 지속으로 라인업에서 제외. 파서 함수는 코드에 보존 · v4.5 와이고수 추가) ── */
    {
      id: 'humoruniv',
      name: '웃긴대학',
      short: '웃대',
      group: 'humor',
      url: 'https://web.humoruniv.com/board/humor/list.html?table=pds',
      pages: 3,
      async collect() {
        // 웃긴대학 목록 페이지 파라미터는 &pg=N (0부터 시작: 2페이지 = pg=1)
        const out = await collectPaged({
          pageUrl: (p) => (p === 1 ? this.url : `${this.url}&pg=${p - 1}`),
          fetchPage: async (u) => {
            const res = await fetchText(u);
            if (/msg\.html\?mode=|브라우저 쿠키 발행이 필요/i.test(res.text.slice(0, 4000))) {
              throw Object.assign(new CollectError('보안 쿠키(WAF) 안내 페이지 응답', { httpStatus: res.status, bytes: res.bytes, hint: '해외 IP는 WAF로 빈 페이지 — 국내 IP(갤럭시북)에서 수집' }), { ms: res.ms });
            }
            return res;
          },
          parse: parseHumoruniv,
        });
        return out;
      },
    },
    /* ── v4.5 신규: 와이고수 (ygosu.com/board/real_article) — 해외 IP에서도 200 열림 ── */
    {
      id: 'ygosu',
      name: '와이고수',
      short: '와고',
      group: 'humor',
      url: 'https://ygosu.com/board/real_article',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u), parse: parseYgosu });
      },
    },
    /* ── v4.5.9 신규: 블라인드 (teamblind.com/kr) — 해외 IP에서도 200 · 로그인 없는 SSR 목록 ── */
    {
      id: 'teamblind',
      name: '블라인드',
      short: '블라인드',
      group: 'humor',
      url: 'https://www.teamblind.com/kr/',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseTeamblind(text), httpStatus: status, bytes, ms };
      },
    },
    /* ── v4.5.9 신규: 이토랜드 HIT (etoland.co.kr/hit/list) — 성인·약후 글 하드 필터 ── */
    {
      id: 'etoland',
      name: '이토랜드',
      short: '이토랜드',
      group: 'humor',
      url: 'https://etoland.co.kr/hit/list',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?page=${p}`), fetchPage: (u) => fetchText(u), parse: parseEtoland });
      },
    },
    /* ── v4.6.0 신규 5곳 (국내 IP 전용 · skipOnBlock) — 해외 IP 차단은 skipped:true 로 건너뛰고 직전 수집분 유지 ── */
    {
      id: 'coolenjoy',
      name: '쿨엔조이',
      short: '쿨엔',
      group: 'hotdeal',
      url: 'https://coolenjoy.net/bbs/jirum',
      skipOnBlock: true,
      pages: 3,
      async collect() {
        return collectDomesticPaged((p) => (p === 1 ? this.url : `${this.url}?page=${p}`), parseCoolenjoy);
      },
    },
    {
      id: 'damoang',
      name: '다모앙',
      short: '다모앙',
      group: 'humor',
      url: 'https://damoang.net/best',
      skipOnBlock: true,
      async collect() {
        return collectDomestic(this.url, parseDamoangBest);
      },
    },
    {
      id: 'eomisae',
      name: '어미새',
      short: '어미새',
      group: 'humor',
      url: 'https://eomisae.co.kr/fe',
      skipOnBlock: true,
      pages: 3,
      async collect() {
        return collectDomesticPaged((p) => (p === 1 ? this.url : `${this.url}?page=${p}`), parseEomisae);
      },
    },
    {
      id: 'quasarzone',
      name: '퀘이사존',
      short: '퀘이사',
      group: 'hotdeal',
      url: 'https://quasarzone.com/bbs/qb_saleinfo',
      // v4.8.3 — 실제 Chrome/Edge 를 '화면 밖(headless:false · --window-position=-32000,-32000)'으로 띄워
      //   qb_saleinfo 1페이지만 1회 수집(collector/quasarzone_browser.mjs) · 내부 자동 재시도 0회 · parseQuasarzone 그대로.
      //   성공 후 최소 120분 간격 · 챌린지(403·잠시만 기다리십시오…)·오류·브라우저 없음 → 120분→최대 240분 백오프.
      //   (2026-12-29 19:58 실측: headless:true → HTTP 403 차단 · headless:false → 즉시 통과 33행)
      // v4.8.7 — 조건부 자동 초기화: 직전 blockedStreak 로 이번 실패까지 합친 연속 차단이 2 이상이고
      //   Cloudflare 챌린지(403)이면 전용 프로필(collector/.quasarzone_profile)을 1회 삭제하고 딱 1회만 재시도한다.
      //   정상 통과 쿠키(cf_clearance)는 유지(성공 · blockedStreak < 2 · 챌린지 아닌 실패는 삭제 안 함) ·
      //   재시도도 실패하면 기존 백오프(120→240분) 그대로 · 무한 재시도 없음 · 삭제 예외(EBUSY/EPERM)도 삼키고 로그만.
      cooldown: { okIntervalMs: 120 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 },
      async collect(prevSt) {
        const t0 = Date.now();
        try {
          const res = await collectQuasarzoneWithAutoReset({
            prevBlockedStreak: Number(prevSt?.blockedStreak) || 0,
            attempt: () => collectQuasarzoneViaBrowser({ url: this.url }),
            log: (m) => { if (!OPTS.quiet) console.log(m); },
          });
          if (!res.ok) {
            /* 챌린지 → httpStatus 403 으로 기존 차단 백오프 · 브라우저/playwright 없음 → cooldownMs(120분) 요청 없이 스킵.
               v4.8.3 — 퀘이사존은 어느 실패든 cooldownBackoff 로 120분→최대 240분 백오프를 쓴다 */
            const err = new CollectError(res.message, { httpStatus: res.httpStatus ?? null, bytes: res.bytes ?? null, hint: res.hint || null });
            if (res.cooldownMs) err.cooldownMs = res.cooldownMs;
            err.cooldownBackoff = true;
            throw Object.assign(err, { ms: Date.now() - t0 });
          }
          const items = parseQuasarzone(res.text);
          if (!items.length) {
            const err = new CollectError('페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)', { httpStatus: res.status ?? 200, bytes: res.bytes, hint: '마크업 변경 가능성 · 직전 수집분 stale 유지' });
            err.cooldownBackoff = true;
            throw Object.assign(err, { ms: Date.now() - t0 });
          }
          return { items, httpStatus: res.status ?? 200, bytes: res.bytes, ms: Date.now() - t0, via: 'browser' };
        } catch (err) {
          if (err && typeof err === 'object' && err.cooldownBackoff === undefined) err.cooldownBackoff = true;
          throw err;
        }
      },
    },
    {
      id: 'todayhumor',
      name: '오늘의유머',
      short: '오유',
      group: 'humor',
      url: 'https://www.todayhumor.co.kr/board/list.php?table=bestofbest',
      skipOnBlock: true,
      pages: 3,
      async collect() {
        return collectDomesticPaged((p) => (p === 1 ? this.url : `${this.url}&page=${p}`), parseTodayhumor);
      },
    },
    /* ── v4.6.2 신규 2곳: 긱뉴스(news.hada.io 공식 Atom RSS) · OKKY(okky.kr 홈 SSR '오늘의 인기글') — 해외 IP 에서도 200 ── */
    {
      id: 'geeknews',
      name: '긱뉴스',
      short: '긱뉴스',
      group: 'humor',
      url: 'https://news.hada.io/rss/news',
      pages: 3, // v4.8.1 — RSS 20건 + HTML 목록 1~3페이지(같은 20건이 아닌 순위 목록·이전 글)로 보강
      async collect() {
        const rss = await fetchText(this.url);
        const rssItems = parseGeeknews(rss.text);
        let list = { items: [], bytes: 0, ms: 0, pages: 0 };
        try {
          list = await collectPaged({
            pageUrl: (p) => (p === 1 ? 'https://news.hada.io/' : `https://news.hada.io/?page=${p}`),
            fetchPage: (u) => fetchText(u),
            parse: parseGeeknewsList,
          });
        } catch { /* HTML 목록 실패는 RSS 결과를 그대로 보존 */ }
        const seen = new Set(rssItems.map((it) => it.id));
        const items = [...rssItems];
        for (const it of list.items) {
          if (seen.has(it.id)) continue;
          seen.add(it.id);
          items.push(it);
        }
        if (!items.length) throw new CollectError('RSS·HTML 목록 모두 게시글 0건 (마크업 변경 가능성)', { httpStatus: rss.status, bytes: rss.bytes });
        return { items, httpStatus: rss.status, bytes: (rss.bytes || 0) + (list.bytes || 0), ms: (rss.ms || 0) + (list.ms || 0), pages: list.pages, source: 'RSS+HTML' };
      },
    },
    {
      id: 'okky',
      name: 'OKKY',
      short: 'OKKY',
      group: 'humor',
      url: 'https://okky.kr/',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseOkky(text), httpStatus: status, bytes, ms };
      },
    },
    /* ── v4.6.6 신규: 리멤버 커뮤니티(community.rememberapp.co.kr/main) — 해외 IP 200 · __NEXT_DATA__ 45건 ── */
    {
      id: 'remember',
      name: '리멤버 커뮤니티',
      short: '리멤버',
      group: 'humor',
      url: 'https://community.rememberapp.co.kr/main',
      // 2026-12-29 — 베스트글(best_posts) 20건은 댓글 유무와 관계없이 수집(사용자 지시) · 추천글·새글피드는 기존처럼 댓글 0개 글만
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        const items = parseRemember(text);
        // 목록 자체가 없는 응답(마크업 변경)과 필터로 0건인 응답을 구분한다
        if (!items.length && !/"best_posts"/.test(text)) {
          throw Object.assign(new CollectError('페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)', { httpStatus: status, bytes }), { ms });
        }
        return { items, httpStatus: status, bytes, ms };
      },
    },
    /* ── v4.8.4 신규 2곳: 아카라이브(베스트 라이브 · humor) · 딜바다(국내핫딜 · hotdeal) ── */
    {
      id: 'arcalive',
      name: '아카라이브',
      short: '아카',
      group: 'humor',
      // 베스트 라이브 — 채널별 추천을 많이 받은 글 모음(1~3페이지). 광고·성인·NSFW 글은 파서에서 제외.
      url: 'https://arca.live/b/live',
      pages: 3,
      async collect() {
        // 해외 IP 에서 Node fetch 는 HTTP 403 Cloudflare 챌린지 → fetchText 가 curl 로 같은 URL 을 1회 더 요청해 200 을 받는다.
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}?p=${p}`), fetchPage: (u) => fetchText(u), parse: parseArcalive });
      },
    },
    {
      id: 'dealbada',
      name: '딜바다',
      short: '딜바다',
      group: 'hotdeal',
      // 국내핫딜 게시판 — 비로그인·해외 IP 에서도 Node fetch 200(www.dealbada.com). 1~3페이지.
      url: 'https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic',
      pages: 3,
      async collect() {
        return collectPaged({ pageUrl: (p) => (p === 1 ? this.url : `${this.url}&page=${p}`), fetchPage: (u) => fetchText(u), parse: parseDealbada });
      },
    },
    /* ── v4.8.5 신규: 디시인사이드 실시간 베스트(dcbest · humor) · v4.8.6 브라우저 수집 전환 ── */
    {
      id: 'dcinside',
      name: '디시인사이드',
      short: '디시',
      group: 'humor',
      // 실시간 베스트 — 여러 갤러리 인기글 모음(1페이지 · 상한 80). 공지·설문·AD·성인·NSFW 글은 파서에서 제외.
      url: 'https://gall.dcinside.com/board/lists/?id=dcbest',
      // v4.8.6 — 실제 Chrome/Edge 브라우저(collector/dcinside_browser.mjs)로 dcbest 1페이지만 1회 수집.
      //   성공 후 90분 간격 · 챌린지(403 · Just a moment...) 시 120분→최대 240분 백오프 · 내부 자동 재시도 없음 · parseDcinside 그대로.
      //   (2026-12-30 08:46 KST 이후 Node fetch·curl 모두 HTTP 403 Cloudflare 챌린지 8연속 차단 → 브라우저 수집으로 전환)
      cooldown: { okIntervalMs: 90 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 },
      async collect() {
        const t0 = Date.now();
        const res = await collectDcinsideViaBrowser({ url: this.url });
        if (!res.ok) {
          /* 챌린지 → httpStatus 403 으로 기존 차단 백오프(120→240분) · 브라우저/playwright 없음 → cooldownMs(90분) 로 요청 없이 조용히 스킵 */
          const err = new CollectError(res.message, { httpStatus: res.httpStatus ?? null, bytes: res.bytes ?? null, hint: res.hint || null });
          if (res.cooldownMs) err.cooldownMs = res.cooldownMs;
          throw Object.assign(err, { ms: Date.now() - t0 });
        }
        return { items: parseDcinside(res.text), httpStatus: res.status ?? 200, bytes: res.bytes, ms: Date.now() - t0, via: 'browser' };
      },
    },
  ];
}

/* ─────────────────────────── 메인 ─────────────────────────── */

/* v4.5.5 — fmkorea 435 백오프 쿨다운: 차단으로 보는 HTTP 상태 */
const BLOCK_HTTP = new Set([403, 429, 430, 435]);

/** 연속 차단 횟수에 따른 백오프(ms): cd.blockBackoffMs → 2배 → cd.maxBackoffMs 상한 (fmkorea v4.8.2 · quasarzone v4.8.3 · dcinside v4.8.6: 120분 → 240분) */
function blockBackoffMs(cd, streak) {
  const n = Math.max(1, Number(streak) || 1);
  return Math.min(cd.blockBackoffMs * 2 ** (n - 1), cd.maxBackoffMs);
}

/** 직전 회차 status 로 이번 회차에 쉬어야 할 시각(ms)을 계산한다 (쿨다운 없음 → 0)
 *  - 직전 성공: checkedAt + okIntervalMs (최소 간격 유지)
 *  - 직전 차단(403/429/430/435): checkedAt + blockBackoffMs * 2^(연속차단-1), 상한 maxBackoffMs
 *  - 직전 status 에 cooldownUntil 이 있으면 그 값을 그대로 따른다 */
function cooldownUntilMs(cd, st) {
  if (!cd || !st) return 0;
  if (st.cooldownUntil) {
    const t = Date.parse(st.cooldownUntil);
    return Number.isFinite(t) ? t : 0;
  }
  const at = Date.parse(st.checkedAt || '');
  if (!Number.isFinite(at)) return 0;
  if (st.ok) return at + cd.okIntervalMs;
  if (BLOCK_HTTP.has(Number(st.httpStatus))) return at + blockBackoffMs(cd, st.blockedStreak || 1);
  return 0;
}

function toKst(iso) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} KST`;
}

function withRank(items, site) {
  /* v3.5 — 사이트별 상한 30건 (네이트판 등 쏠림 방지) · v4.6.1 — 80건 · 전용 핫딜 소스(뽐뿌 등)는 hotdeal: true */
  return items.slice(0, SITE_CAP).map((it, idx) => ({
    ...it, title: dedupeTitleTags(it.title), siteName: site.name, short: site.short, group: site.group, rank: idx + 1,
    ...(site.group === 'hotdeal' ? { hotdeal: true, category: it.category || '핫딜' } : {}),
  }));
}

function buildSamples(site) {
  const defs = SAMPLES[site.id] || [];
  return defs.map((s, idx) => ({
    id: `${site.id}-sample-${idx + 1}`,
    site: site.id,
    siteName: site.name,
    short: site.short,
    group: site.group,
    rank: idx + 1,
    title: s.title,
    url: null,
    comments: s.comments,
    views: s.views,
    votes: s.votes,
    time: null,
    category: s.category ?? null,
    sample: true,
    stale: false,
  }));
}

async function main() {
  const allSites = buildSites();
  const sites = OPTS.only ? allSites.filter((s) => OPTS.only.includes(s.id)) : allSites;
  if (!sites.length) {
    console.error(`[오늘의탑] 수집할 사이트가 없습니다. --only 값 확인: ${OPTS.only?.join(',')}`);
    process.exit(1);
  }

  const log = (...a) => { if (!OPTS.quiet) console.log(...a); };

  // 기존 feed.json (실패 사이트의 이전 수집분 보존용)
  let prev = null;
  try { prev = JSON.parse(await readFile(OPTS.out, 'utf8')); } catch { /* 첫 실행 */ }
  const prevBySite = new Map();
  for (const it of prev?.items || []) {
    if (it.sample) continue; // 예시 카드는 절대 이어받지 않는다 (직전 수집분이 stale 이어도 계속 유지)
    if (!prevBySite.has(it.site)) prevBySite.set(it.site, []);
    prevBySite.get(it.site).push(it);
  }
  const prevStatus = prev?.meta?.status || {};

  log(`오늘의탑 수집 시작 · ${new Date().toISOString()} · 대상 ${sites.length}곳 (순차 실행, 타임아웃 ${TIMEOUT_MS / 1000}초)`);

  const items = [];
  const status = {};
  const started = Date.now();

  for (let i = 0; i < sites.length; i++) {
    const site = sites[i];
    const label = `[${i + 1}/${sites.length}] ${site.name}`;
    const checkedAt = nowIso();
    const t0 = Date.now();
    const prevSt = prevStatus[site.id] || null;
    const cd = site.cooldown || null;
    const cdUntil = cd && !OPTS.force ? cooldownUntilMs(cd, prevSt) : 0;

    if (cd && cdUntil > Date.now()) {
      /* v4.5.5 — 쿨다운: 사이트를 다시 두드리지 않고 직전 실제 수집분을 그대로 유지한다 */
      const prevItems = prevBySite.get(site.id) || [];
      if (prevItems.length) items.push(...prevItems.map((it) => ({ ...it, stale: true, collectedAt: it.collectedAt || prev?.meta?.updatedAt || null })));
      const untilIso = new Date(cdUntil).toISOString();
      const blockedPrev = BLOCK_HTTP.has(Number(prevSt?.httpStatus));
      const prevAt = Date.parse(prevSt?.checkedAt || '');
      const waitMin = Number.isFinite(prevAt) ? Math.max(1, Math.round((cdUntil - prevAt) / 60000)) : 0;
      status[site.id] = {
        name: site.name, ok: false, count: 0,
        error: `쿨다운 — ${toKst(untilIso)} 이후 재시도`,
        hint: blockedPrev ? `직전 HTTP ${prevSt.httpStatus} 차단${waitMin ? ` — ${waitMin}분 백오프` : ' 백오프'}` : (Number(prevSt?.blockedStreak) > 0 ? `직전 실패 후 백오프${waitMin ? ` — ${waitMin}분` : ''}` : `직전 성공 후 최소 수집 간격(${Math.round(cd.okIntervalMs / 60000)}분) 유지`),
        httpStatus: blockedPrev ? prevSt.httpStatus : null, bytes: null, ms: 0,
        source: site.url, checkedAt, sample: false, stale: prevItems.length > 0, carriedOver: prevItems.length,
        cooldown: true, cooldownUntil: untilIso,
        lastOkAt: prevSt?.lastOkAt || (prevSt?.ok ? prevSt.checkedAt : null) || null,
        blockedStreak: Number(prevSt?.blockedStreak) || (blockedPrev ? 1 : 0),
      };
      log(`${label}  ⏸ 쿨다운 (${toKst(untilIso)} 이후 재시도) → ${prevItems.length ? `이전 수집분 ${prevItems.length}건 유지` : '표시할 항목 없음'}`);
    } else {
      try {
        const res = await site.collect(prevSt);
        // allowEmpty 사이트는 정상 0건을 오류로 보지 않는다(현재 해당 사이트 없음 — 메커니즘만 유지)
        if (!res.items.length && site.allowEmpty !== true) throw Object.assign(new CollectError('페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)', { httpStatus: res.httpStatus, bytes: res.bytes }), { ms: res.ms });
        const ranked = withRank(res.items, site);
        items.push(...ranked);
        status[site.id] = {
          name: site.name, ok: true, count: ranked.length, error: null, hint: null,
          httpStatus: res.httpStatus ?? null, bytes: res.bytes ?? null, ms: res.ms ?? (Date.now() - t0),
          source: res.source || site.url, checkedAt, sample: false, stale: false, carriedOver: 0,
          ...(cd ? { cooldownUntil: new Date(Date.parse(checkedAt) + cd.okIntervalMs).toISOString(), lastOkAt: checkedAt, blockedStreak: 0 } : {}),
        };
        log(`${label}  ✅ 성공 ${ranked.length}건  (${((res.ms ?? Date.now() - t0) / 1000).toFixed(2)}s, ${Math.round((res.bytes || 0) / 1024)}KB)`);
      } catch (err) {
        const ms = err.ms ?? (Date.now() - t0);
        const prevItems = prevBySite.get(site.id) || [];
        if (site.skipOnBlock === true && err.skip === true) {
          /* v4.6.0 — 국내 IP 전용 5곳이 해외 IP에서 막혔을 때: 실패로 세지 않고 '건너뜀' (직전 수집분 유지) */
          const out = buildSkipOutcome({ site, err, prevItems, checkedAt, prevUpdatedAt: prev?.meta?.updatedAt || null, ms });
          items.push(...out.carried);
          status[site.id] = out.status;
          const extra = out.carried.length ? `이전 수집분 ${out.carried.length}건 유지` : '표시할 항목 없음';
          log(`${label}  ↷ 건너뜀: ${err.message}${err.hint ? ` (${err.hint})` : ''}  → ${extra}`);
        } else {
          let carried = 0;
          let usedSample = false;
          if (prevItems.length) {
            // 직전 실제 수집분 유지 (실제 데이터, stale 표시) — 연속 실패에도 계속 유지한다
            carried = prevItems.length;
            items.push(...prevItems.map((it) => ({ ...it, stale: true, collectedAt: it.collectedAt || prev?.meta?.updatedAt || null })));
          } else if (OPTS.samples) {
            const smp = buildSamples(site);
            if (smp.length) { items.push(...smp); usedSample = true; }
          }
          const blocked = BLOCK_HTTP.has(Number(err.httpStatus));
          /* v4.8.3 — 퀘이사존은 차단(403)이 아닌 오류·브라우저 없음·0건도 err.cooldownBackoff 로 120분→최대 240분 백오프 */
          const backoffErr = blocked || (err.cooldownBackoff === true && !!cd);
          const streak = backoffErr ? (Number(prevSt?.blockedStreak) || 0) + 1 : 0;
          status[site.id] = {
            name: site.name, ok: false, count: 0, error: err.message || String(err), hint: err.hint || null,
            httpStatus: err.httpStatus ?? null, bytes: err.bytes ?? null, ms,
            source: site.url, checkedAt, sample: usedSample, stale: carried > 0, carriedOver: carried,
            ...(cd ? {
              /* v4.8.2 — 차단이 아닌 실패라도 err.cooldownMs 가 있으면 그만큼 쉰다(브라우저/playwright 없음 → 90분) */
              cooldownUntil: backoffErr
                ? new Date(Date.parse(checkedAt) + blockBackoffMs(cd, streak)).toISOString()
                : (Number(err.cooldownMs) > 0 ? new Date(Date.parse(checkedAt) + Number(err.cooldownMs)).toISOString() : null),
              lastOkAt: prevSt?.lastOkAt || (prevSt?.ok ? prevSt.checkedAt : null) || null,
              blockedStreak: streak,
            } : {}),
          };
          const extra = carried ? `이전 수집분 ${carried}건 유지` : usedSample ? `예시 ${SAMPLES[site.id]?.length || 0}건 표시` : '표시할 항목 없음';
          log(`${label}  ⚠️ 실패: ${err.message}${err.hint ? ` (${err.hint})` : ''}  → ${extra}`);
        }
      }
    }

    if (i < sites.length - 1) {
      const d = Math.round(randDelay());
      log(`      … ${d}ms 대기 후 다음 사이트`);
      await sleep(d);
    }
  }

  // --only 실행 시: 이번에 수집하지 않은 사이트의 기존 상태/항목은 그대로 보존 (예시 카드는 보존하지 않는다)
  if (OPTS.only && prev) {
    const done = new Set(sites.map((s) => s.id));
    for (const [sid, st] of Object.entries(prevStatus)) {
      if (!done.has(sid)) status[sid] = { ...st, sample: false };
    }
    for (const it of prev.items || []) {
      if (!done.has(it.site) && !it.sample) items.push(it);
    }
  }

  // 사이트 정의 순서로 정렬 (meta.sites 순서 = 앱 필터 칩 순서)
  const siteOrder = allSites.map((s) => s.id);
  const orderIdx = (id) => { const k = siteOrder.indexOf(id); return k < 0 ? 99 : k; };
  items.sort((a, b) => orderIdx(a.site) - orderIdx(b.site) || (a.sample ? 1 : 0) - (b.sample ? 1 : 0) || (a.rank || 0) - (b.rank || 0));

  // v3.5 — 교차 사이트 중복·재탕 병합 (제목 유사도 80%↑ 또는 정규화 URL 동일 → 지표 높은 1개만, 출처 병합)
  const mergeResult = mergeCrossSiteDuplicates(items);
  const finalItems = mergeResult.items;
  const mergedCount = mergeResult.merged.reduce((n, m) => n + m.dropped.length, 0);

  const updatedAt = nowIso();
  const updatedMs = Date.parse(updatedAt);

  /* v4.5 — 직전 회차 스냅샷과 비교: firstSeen · prev · delta
     - firstSeen: 처음 등장한 회차 ISO 시각 (기존 글은 이전 값 유지, 없으면 collectedAt)
     - prev: 같은 id 의 직전 수치 { comments, votes, views, collectedAt }
     - delta: 양수 증가분 { comments, votes, views, minutes } (증가 없음 0 · 신규 글은 prev null · delta 0) */
  const prevById = new Map();
  for (const it of prev?.items || []) {
    if (!it || !it.id || it.sample) continue;
    prevById.set(it.id, it);
  }
  const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const positiveDiff = (cur, old) => Math.max(0, (numOrNull(cur) ?? 0) - (numOrNull(old) ?? 0));
  const collectedSiteIds = new Set(sites.map((s) => s.id));
  const withHistory = finalItems.map((it) => {
    /* v4.5.1 — --only 실행 시 이번에 수집하지 않은 사이트의 firstSeen·prev·delta 는 손대지 않고 그대로 보존
       (prev 와 같은 항목을 다시 비교해 증가분이 0 으로 덮여 급상승 후보가 사라지던 문제 방지) */
    if (OPTS.only && prev && !collectedSiteIds.has(it.site)) return it;
    const collectedAt = it.collectedAt || updatedAt;
    const p = prevById.get(it.id);
    const firstSeen = (p && (p.firstSeen || p.collectedAt)) || collectedAt;
    if (!p) {
      return { ...it, collectedAt, firstSeen, prev: null, delta: { comments: 0, votes: 0, views: 0, minutes: 0 } };
    }
    const pAt = Date.parse(p.collectedAt || '');
    const minutes = Number.isFinite(pAt) ? Math.max(0, Math.round((updatedMs - pAt) / 60000)) : 0;
    return {
      ...it,
      collectedAt,
      firstSeen,
      prev: { comments: numOrNull(p.comments), votes: numOrNull(p.votes), views: numOrNull(p.views), collectedAt: p.collectedAt || null },
      delta: {
        comments: positiveDiff(it.comments, p.comments),
        votes: positiveDiff(it.votes, p.votes),
        views: positiveDiff(it.views, p.views),
        minutes,
      },
    };
  });

  /* v4.5 — 소스 신선도: checkedAt(또는 마지막 실제 수집 collectedAt) 기준 45분 초과면 stale:true
     (성공한 소스는 이번 checkedAt, 실패·미수집 소스는 마지막 데이터 collectedAt 기준) */
  const STALE_MINUTES = 45;
  const latestDataAtBySite = new Map();
  for (const it of withHistory) {
    if (!it || it.sample) continue;
    const t = Date.parse(it.collectedAt || '');
    if (!Number.isFinite(t)) continue;
    if (t > (latestDataAtBySite.get(it.site) || 0)) latestDataAtBySite.set(it.site, t);
  }
  const statusOrdered = {};
  for (const id of siteOrder) {
    if (!status[id]) continue;
    const st = { ...status[id], checkedAt: status[id].checkedAt || updatedAt };
    const checkedMs = Date.parse(st.checkedAt);
    const dataMs = latestDataAtBySite.get(id);
    /* v4.6.0 — 건너뛴(skipped) 사이트는 ok:true(carry) 여도 신선도는 실제 데이터 collectedAt 기준으로 계산한다 */
    const refMs = (st.ok && st.skipped !== true) ? checkedMs : (Number.isFinite(dataMs) ? dataMs : checkedMs);
    st.stale = Number.isFinite(refMs) ? (updatedMs - refMs > STALE_MINUTES * 60000) : false;
    statusOrdered[id] = st;
  }

  // v3.1 — 여러 곳 제목을 교차 클러스터링해 'N곳 화제' 배지(crossHot)와 여러 곳 화제 목록(meta.crossHot.topics)을 계산
  const cross = applyCrossHot(withHistory, siteOrder);

  // v4.7 — 0토큰 주제 분류: 각 글에 topic(대표 1개) · tags(보조 0~1개) 부여 (핫딜 항목은 제외 · 앱도 같은 규칙의 클라이언트 폴백을 가진다)
  const topicCounts = applyTopics(withHistory);

  const realCount = finalItems.filter((i) => !i.sample && !i.stale).length;
  const staleCount = finalItems.filter((i) => i.stale).length;
  const sampleCount = finalItems.filter((i) => i.sample).length;

  const feed = {
    meta: {
      app: '오늘의탑',
      schema: 1,
      updatedAt,
      updatedAtKst: toKst(updatedAt),
      collectorMs: Date.now() - started,
      sites: allSites.map((s) => ({ id: s.id, name: s.name, short: s.short, group: s.group })),
      totals: { all: finalItems.length, real: realCount, stale: staleCount, sample: sampleCount, merged: mergedCount },
      status: statusOrdered,
      crossHot: { minSites: 2, topics: cross.topics },
      topics: topicCounts,
      merged: mergeResult.merged,
    },
    items: withHistory,
  };

  await mkdir(path.dirname(OPTS.out), { recursive: true });
  const tmp = `${OPTS.out}.tmp`;
  await writeFile(tmp, JSON.stringify(feed, null, 2) + '\n', 'utf8');
  await rename(tmp, OPTS.out);

  log('');
  log(`📦 저장 완료 → ${OPTS.out}`);
  log(`   실제 ${realCount}건${staleCount ? ` · 이전분 ${staleCount}건` : ''} · 예시(로컬) ${sampleCount}건 · 총 ${finalItems.length}건 (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  log(`   🔀 교차 사이트 중복 병합: ${mergeResult.merged.length}묶음 · ${mergedCount}건 제거`);
  for (const id of siteOrder) {
    const s = statusOrdered[id];
    if (s) log(`   - ${s.name.padEnd(5, ' ')} ${s.skipped ? `↷ 건너뜀 (${s.carriedOver ? `이전 ${s.carriedOver}건 유지` : '항목 없음'})` : s.ok ? `성공 ${s.count}건` : s.cooldown ? `⏸ ${s.error}` : `실패 (${s.error})`}`);
  }
  const crossItems = finalItems.filter((it) => it.crossHot).length;
  log(`   ⚡ 여러 곳 화제: 키워드 ${cross.topics.length}개 · 배지 글 ${crossItems}건`);
  for (const t of cross.topics.slice(0, 10)) log(`      · ${t.keyword} (${t.count}곳: ${t.sites.join(',')}) ${t.posts}건`);
  log(`   🏷 주제 분류: ${Object.entries(topicCounts).map(([k, n]) => `${k} ${n}`).join(' · ')}`);

  // 성공이 하나도 없으면(전부 차단) 종료코드 2 — 스케줄러가 알아챌 수 있게
  const anyOk = Object.values(statusOrdered).some((s) => s.ok);
  process.exit(anyOk ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[오늘의탑] 치명적 오류:', err);
    process.exit(1);
  });
}

export {
  parseArgs,
  cooldownUntilMs,
  blockBackoffMs,
  BLOCK_HTTP,
  parseDogdrip,
  parseTheqoo,
  parseNatepann,
  parseFmkorea,
  dedupeTitleTags,
  parseCurlOutput,
  CURL_STATUS_MARKER,
  CURL_BIN,
  parseRuliweb,
  parsePpomppuRss,
  parsePpomppuHtml,
  parseClien,
  parseBobaedream,
  parse82cook,
  parseInven,
  parseMlbpark,
  parseInstiz,
  parseSlrclub,
  parseHumoruniv,
  parseYgosu,
  parseTeamblind,
  parseEtoland,
  parseCoolenjoy,
  parseDamoangBest,
  parseEomisae,
  parseQuasarzone,
  parseQuasarCount,
  parseTodayhumor,
  parseGeeknews,
  parseGeeknewsList,
  parseOkky,
  parseRemember,
  parseArcalive,
  parseDealbada,
  parseDcinside,
  isDomesticBlockError,
  looksChallengePage,
  domesticCurlArgs,
  DOMESTIC_CURL_UA,
  buildSkipOutcome,
  buildSites,
  isAdultNsfw,
  NSFW_ADULT_RE,
  NSFW_ADULT_WORDS,
  parseDamoang,
  parseAlgumon,
  mergeCrossSiteDuplicates,
  collectPaged,
  SITE_CAP,
  MAX_PAGES,
  titleSimilarity,
  normalizeTitleForDup,
  normalizeUrlForDup,
  classifySensitive,
  decodeBody,
  detectCharset,
  looksGarbled,
};
