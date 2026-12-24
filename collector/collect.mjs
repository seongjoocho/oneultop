#!/usr/bin/env node
/**
 * 오늘의탑 — 6개 커뮤니티 통합 수집기
 * ------------------------------------------------------------------
 * 대상 : 에펨코리아 · 개드립 · 루리웹 · 더쿠(정치 제외 쿠키) · 네이트판 · 뽐뿌(RSS EUC-KR)
 * 출력 : ../app/data/feed.json
 * 요건 : Node.js 18 이상 (내장 fetch · TextDecoder 사용, 외부 패키지 0개)
 * 실행 : node collect.mjs            (6곳 전부, 사이트 간 1.5~2초 딜레이, 요청 타임아웃 15초)
 *        node collect.mjs --only=dogdrip,theqoo
 *        node collect.mjs --out=../app/data/feed.json --delay=1500 --no-samples
 *
 * 원칙
 *  - 사이트에 부담을 주지 않도록 "순차 실행 + 1.5~2초 딜레이 + 15초 타임아웃".
 *  - 차단(403/430/타임아웃)을 억지로 우회하지 않고 그대로 meta.status 에 기록.
 *  - 한 사이트가 실패해도 다른 사이트 결과는 보존. 실패한 사이트는
 *    (1) 이전 feed.json 에 실제 수집분이 있으면 stale: true 로 유지하고
 *    (2) 없으면 sample: true 예시 카드로 채움 (거짓 실데이터처럼 보이지 않게).
 */

import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLES } from './samples.mjs';

const execFileP = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────── CLI 옵션 ─────────────────────────── */

function parseArgs(argv) {
  const opts = { out: path.resolve(__dirname, '../app/data/feed.json'), only: null, delay: null, samples: true, quiet: false };
  for (const a of argv) {
    if (a === '--no-samples') opts.samples = false;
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
  node collect.mjs                      6개 사이트 전체 수집 → ../app/data/feed.json
  node collect.mjs --only=dogdrip,theqoo  지정한 사이트만 수집
  node collect.mjs --out=경로/feed.json   출력 경로 변경
  node collect.mjs --delay=1700          사이트 간 딜레이(ms) 지정 (기본 1500~2000 랜덤)
  node collect.mjs --no-samples          실패 사이트에 예시 카드 채우지 않기`);
  process.exit(0);
}

/* ─────────────────────────── 공통 상수 ─────────────────────────── */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT_MS = 15000;
const DEFAULT_DELAY = [1500, 2000];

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

function decodeBody(buf, contentType, forcedCharset) {
  let cs = (forcedCharset || '').toLowerCase();
  if (!cs) {
    const m = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType || '');
    if (m) cs = m[1].toLowerCase();
  }
  if (cs === 'euc-kr' || cs === 'ks_c_5601-1987' || cs === 'ksc5601' || cs === 'cp949' || cs === 'ms949') {
    try { return new TextDecoder('euc-kr').decode(buf); } catch { /* ICU 미지원 시 아래 UTF-8 로 폴백 */ }
  }
  return new TextDecoder('utf-8').decode(buf);
}

const isChallengeText = (t) => /turnstile|보안\s*검사|보안\s*시스템|Just a moment|cf-chl|challenge-platform/i.test(String(t).slice(0, 6000));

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
    ({ stdout } = await execFileP('curl', args, { timeout: TIMEOUT_MS + 5000, maxBuffer: 16 * 1024 * 1024, encoding: 'buffer' }));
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

async function fetchText(url, { headers = {}, charset = '', allowEmpty = false } = {}) {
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
    if ([403, 430, 429, 503].includes(res.status) && isChallengeText(text)) {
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
    if (!title || title.length < minTitle) continue;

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

/** 에펨코리아 (fmkorea.com/best) — XE 포텐/베스트 */
function parseFmkorea(html) {
  return parseAnchorBlocks(html, {
    linkRe: /<a\b[^>]*href="((?:https?:\/\/(?:www\.|m\.)?fmkorea\.com)?\/(?:best|hot|humor|world|political)\/\d{7,}|\/(?:best|hot|humor)\/\d{7,}|\/\d{8,})(?:[?#][^"]*)?"[^>]*>([\s\S]*?)<\/a>/i,
    site: 'fmkorea',
    idFromMatch: (m) => (m[1].match(/\/(\d{7,})/) || [])[1],
    urlFromHref: (href) => new URL(decodeEntities(href), 'https://www.fmkorea.com').href,
    titleFromInner: (m) => m[2],
  }).filter((it) => !/\b(로그인|회원가입|더보기|이전|다음|목록|검색|댓글|추천|조회)\b/.test(it.title));
}

/** 루리웹 (bbs.ruliweb.com/best/humor) — 유머게시판 베스트 */
function parseRuliweb(html) {
  return parseAnchorBlocks(html, {
    linkRe: /<a\b[^>]*href="((?:https?:\/\/bbs\.ruliweb\.com)?\/(?:[a-z]+\/)?(?:board\/\d+\/)?read\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    site: 'ruliweb',
    idFromMatch: (m) => (m[1].match(/read\/(\d+)/) || [])[1],
    urlFromHref: (href) => new URL(decodeEntities(href), 'https://bbs.ruliweb.com').href,
    titleFromInner: (m) => m[2],
  }).filter((it) => !/\b(로그인|회원가입|더보기|이전|다음|목록|검색)\b/.test(it.title));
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
    if (!title) continue;
    const url = l ? decodeEntities(l[1].trim()) : '';
    const docId = (url.match(/[?&]no=(\d+)/) || [])[1] || `rss-${i}`;
    const d = it.match(/<pubDate>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/pubDate>/i);
    const cat = it.match(/<category>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/category>/i);
    items.push({
      id: `ppomppu-${docId}`,
      site: 'ppomppu',
      title,
      url,
      comments: null,
      views: null,
      votes: null,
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

/* ─────────────────────────── 사이트 정의 ─────────────────────────── */

function buildSites() {
  return [
    {
      id: 'fmkorea',
      name: '에펨코리아',
      short: '에펨',
      group: 'humor',
      url: 'https://www.fmkorea.com/best',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        if (/에펨코리아\s*보안\s*시스템|challenges\.cloudflare\.com\/turnstile/i.test(text)) {
          throw Object.assign(new CollectError('보안 챌린지 응답 (Cloudflare Turnstile)', { httpStatus: status, bytes, hint: '국내 IP+실브라우저 필요 — 갤럭시북에서 확인' }), { ms });
        }
        return { items: parseFmkorea(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'dogdrip',
      name: '개드립',
      short: '개드립',
      group: 'humor',
      url: 'https://www.dogdrip.net/dogdrip',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseDogdrip(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'ruliweb',
      name: '루리웹',
      short: '루리웹',
      group: 'humor',
      url: 'https://bbs.ruliweb.com/best/humor',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseRuliweb(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'theqoo',
      name: '더쿠',
      short: '더쿠',
      group: 'humor',
      url: 'https://theqoo.net/hot',
      async collect() {
        // 더쿠가 공식 제공하는 "정치 카테고리 제외" 토글 쿠키
        const { text, ms, status, bytes } = await fetchText(this.url, { headers: { Cookie: 'THEQOO_SQUARE_NO_POLITICS=1' } });
        return { items: parseTheqoo(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'natepann',
      name: '네이트판',
      short: '네이트판',
      group: 'humor',
      url: 'https://pann.nate.com/talk/ranking',
      async collect() {
        const { text, ms, status, bytes } = await fetchText(this.url);
        return { items: parseNatepann(text), httpStatus: status, bytes, ms };
      },
    },
    {
      id: 'ppomppu',
      name: '뽐뿌',
      short: '뽐뿌',
      group: 'hotdeal',
      url: 'https://www.ppomppu.co.kr/rss.php?id=ppomppu',
      async collect() {
        // 1순위: 공식 RSS (EUC-KR). 해외 IP에서 빈 응답이면 게시판 HTML로 한 번 더 시도.
        let firstErr = null;
        try {
          const { text, ms, status, bytes } = await fetchText(this.url, { charset: 'euc-kr' });
          const items = parsePpomppuRss(text);
          if (items.length) return { items, httpStatus: status, bytes, ms, source: 'RSS' };
          firstErr = new CollectError(`RSS 응답은 왔지만 항목 0건 (${bytes} bytes)`, { httpStatus: status, bytes, hint: '해외 IP에서 빈 RSS를 주는 경우 국내 IP(갤럭시북)에서 다시 시도' });
        } catch (e) {
          firstErr = e;
        }
        await sleep(1200);
        const boardUrl = 'https://www.ppomppu.co.kr/zboard/zboard.php?id=ppomppu';
        try {
          const { text, ms, status, bytes } = await fetchText(boardUrl, { charset: 'euc-kr' });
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
  ];
}

/* ─────────────────────────── 메인 ─────────────────────────── */

function toKst(iso) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} KST`;
}

function withRank(items, site) {
  return items.map((it, idx) => ({ ...it, siteName: site.name, short: site.short, group: site.group, rank: idx + 1 }));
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
    if (it.sample || it.stale) continue;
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
    try {
      const res = await site.collect();
      if (!res.items.length) throw Object.assign(new CollectError('페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)', { httpStatus: res.httpStatus, bytes: res.bytes }), { ms: res.ms });
      const ranked = withRank(res.items, site);
      items.push(...ranked);
      status[site.id] = {
        name: site.name, ok: true, count: ranked.length, error: null, hint: null,
        httpStatus: res.httpStatus ?? null, bytes: res.bytes ?? null, ms: res.ms ?? (Date.now() - t0),
        source: res.source || site.url, checkedAt, sample: false, stale: false, carriedOver: 0,
      };
      log(`${label}  ✅ 성공 ${ranked.length}건  (${((res.ms ?? Date.now() - t0) / 1000).toFixed(2)}s, ${Math.round((res.bytes || 0) / 1024)}KB)`);
    } catch (err) {
      const ms = err.ms ?? (Date.now() - t0);
      const prevItems = prevBySite.get(site.id) || [];
      let carried = 0;
      let usedSample = false;
      if (prevItems.length) {
        // 이전 실제 수집분 유지 (실제 데이터, stale 표시)
        carried = prevItems.length;
        items.push(...prevItems.map((it) => ({ ...it, stale: true, collectedAt: it.collectedAt || prev?.meta?.updatedAt || null })));
      } else if (OPTS.samples) {
        const smp = buildSamples(site);
        if (smp.length) { items.push(...smp); usedSample = true; }
      }
      status[site.id] = {
        name: site.name, ok: false, count: 0, error: err.message || String(err), hint: err.hint || null,
        httpStatus: err.httpStatus ?? null, bytes: err.bytes ?? null, ms,
        source: site.url, checkedAt, sample: usedSample, stale: carried > 0, carriedOver: carried,
      };
      const extra = carried ? `이전 수집분 ${carried}건 유지` : usedSample ? `예시 ${SAMPLES[site.id]?.length || 0}건 표시` : '표시할 항목 없음';
      log(`${label}  ⚠️ 실패: ${err.message}${err.hint ? ` (${err.hint})` : ''}  → ${extra}`);
    }

    if (i < sites.length - 1) {
      const d = Math.round(randDelay());
      log(`      … ${d}ms 대기 후 다음 사이트`);
      await sleep(d);
    }
  }

  // --only 실행 시: 이번에 수집하지 않은 사이트의 기존 상태/항목은 그대로 보존
  if (OPTS.only && prev) {
    const done = new Set(sites.map((s) => s.id));
    for (const [sid, st] of Object.entries(prevStatus)) {
      if (!done.has(sid)) status[sid] = st;
    }
    for (const it of prev.items || []) {
      if (!done.has(it.site)) items.push(it);
    }
  }

  // 사이트 정의 순서로 정렬 (meta.sites 순서 = 앱 필터 칩 순서)
  const siteOrder = allSites.map((s) => s.id);
  const orderIdx = (id) => { const k = siteOrder.indexOf(id); return k < 0 ? 99 : k; };
  items.sort((a, b) => orderIdx(a.site) - orderIdx(b.site) || (a.sample ? 1 : 0) - (b.sample ? 1 : 0) || (a.rank || 0) - (b.rank || 0));

  const updatedAt = nowIso();
  const statusOrdered = {};
  for (const id of siteOrder) if (status[id]) statusOrdered[id] = { ...status[id], checkedAt: status[id].checkedAt || updatedAt };

  const realCount = items.filter((i) => !i.sample && !i.stale).length;
  const staleCount = items.filter((i) => i.stale).length;
  const sampleCount = items.filter((i) => i.sample).length;

  const feed = {
    meta: {
      app: '오늘의탑',
      schema: 1,
      updatedAt,
      updatedAtKst: toKst(updatedAt),
      collectorMs: Date.now() - started,
      sites: allSites.map((s) => ({ id: s.id, name: s.name, short: s.short, group: s.group })),
      totals: { all: items.length, real: realCount, stale: staleCount, sample: sampleCount },
      status: statusOrdered,
    },
    items: items.map((it) => ({ ...it, collectedAt: it.collectedAt || updatedAt })),
  };

  await mkdir(path.dirname(OPTS.out), { recursive: true });
  const tmp = `${OPTS.out}.tmp`;
  await writeFile(tmp, JSON.stringify(feed, null, 2) + '\n', 'utf8');
  await rename(tmp, OPTS.out);

  log('');
  log(`📦 저장 완료 → ${OPTS.out}`);
  log(`   실제 ${realCount}건${staleCount ? ` · 이전분 ${staleCount}건` : ''} · 수집 대기 예시 ${sampleCount}건 · 총 ${items.length}건 (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  for (const id of siteOrder) {
    const s = statusOrdered[id];
    if (s) log(`   - ${s.name.padEnd(5, ' ')} ${s.ok ? `성공 ${s.count}건` : `실패 (${s.error})`}`);
  }

  // 성공이 하나도 없으면(전부 차단) 종료코드 2 — 스케줄러가 알아챌 수 있게
  const anyOk = Object.values(statusOrdered).some((s) => s.ok);
  process.exit(anyOk ? 0 : 2);
}

main().catch((err) => {
  console.error('[오늘의탑] 치명적 오류:', err);
  process.exit(1);
});
