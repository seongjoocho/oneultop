#!/usr/bin/env node
/**
 * 오늘의탑 — Threads(@oneultop.kr) 자동 글 초안 생성기 (외부 유료 API 0원 · 순수 로컬 로직)
 * ---------------------------------------------------------------------------------------
 * app/data/feed.json(또는 feed 브랜치 원격 feed.json)을 읽어서
 *   ① 「지금 화제」 동시 이슈(최대 2개)  ② 전체 인기 TOP 5
 * 를 담은 500자 이내의 Threads 글 한 편을 만든다(맨 끝에 iOS 앱 다운로드 링크 포함).
 *
 * - 기본 동작은 항상 드라이런(dry-run): 콘솔 출력 + downloads/oneultop_threads_sample.txt 저장.
 * - 실제 발행은 아래 3개가 "모두" 준비되고 --dry-run=false(--publish) 로 실행했을 때만
 *   공식 Threads Graph API(v1.0)를 호출한다. 하나라도 없으면 조용히 드라이런으로 끝난다(종료코드 0).
 *       ENABLE_THREADS_PUBLISH=true   THREADS_USER_ID=...   THREADS_ACCESS_TOKEN=...
 *
 * 사용법(v4.6 — 24곳 · App Store 링크 · feed 브랜치 원격 JSON 지원):
 *   node collector/threads_draft.mjs                         # 지금 시각 기준 아침/저녁 자동 + 드라이런
 *   node collector/threads_draft.mjs --slot morning          # slot 강제
 *   node collector/threads_draft.mjs --feed-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json
 *   node collector/threads_draft.mjs --slot=evening --dry-run=false   # (환경변수 3개 있을 때만 실제 발행)
 *   node collector/threads_draft.mjs --out=downloads/custom.txt
 *
 * feed.json 읽는 순서
 *   ① --feed-url 이 있으면 원격 우선(실패하면 로컬로 폴백)
 *   ② --feed(로컬 경로)만 있으면 네트워크를 타지 않는다
 *   ③ 둘 다 없으면 로컬 app/data/feed.json 을 읽고, 없거나 60분(LOCAL_FEED_MAX_AGE_MIN)보다
 *      오래됐으면 feed 브랜치 원격 JSON 으로 폴백한다(원격 실패 시 로컬 유지).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CROSS_STOPWORDS } from './crosshot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const DEFAULT_FEED_PATH = path.resolve(REPO_ROOT, 'app', 'data', 'feed.json');
export const DEFAULT_FEED_URL = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json';
/* v4.7 — 저녁 슬롯은 오늘의쇼핑(feed 브랜치) 상품 랭킹을 읽는다 */
export const DEFAULT_SHOPPING_FEED_URL = 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json';
export const DEFAULT_OUT_NAME = 'oneultop_threads_sample.txt';
export const MAX_CHARS = 500;
export const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851751349';
export const SHOPPING_APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851916770';
export const APP_STORE_LINE = `앱 다운로드: ${APP_STORE_URL}`;
export const SHOPPING_APP_STORE_LINE = `오늘의쇼핑: ${SHOPPING_APP_STORE_URL}`;
export const PROFILE_LINE = `${APP_STORE_LINE}\n${SHOPPING_APP_STORE_LINE}\n더 보기는 프로필 링크 (oneultop.vercel.app)`;
/* 저녁 오늘의쇼핑 글 마무리 — 오늘의쇼핑 1순위 + 오늘의탑 2순위 */
export const SHOPPING_FOOTER = `오늘의쇼핑: ${SHOPPING_APP_STORE_URL}\n오늘의탑: ${APP_STORE_URL}`;
export const DEFAULT_SITE_COUNT = 24;
export const DEFAULT_SHOPPING_SITE_COUNT = 22;
/* v4.7.1 — threads_publish 전 컨테이너 준비 폴링·재시도 (Meta Graph API는 생성 직후 바로 게시하면 404를 낸다) */
export const CONTAINER_POLL_ATTEMPTS = 5;
export const CONTAINER_POLL_INTERVAL_MS = 3000;
export const PUBLISH_RETRY_ATTEMPTS = 3;
export const PUBLISH_RETRY_BACKOFF_MS = 3000;
/* 로컬 app/data/feed.json 이 이보다 오래되면(--feed / --feed-url 미지정 시) feed 브랜치 원격 JSON 으로 폴백 */
export const LOCAL_FEED_MAX_AGE_MIN = 60;
export const TOP_N = 5;
export const MAX_TOPICS = 2;
export const GRAPH_BASE = 'https://graph.threads.net/v1.0';
export const SLOTS = ['morning', 'evening'];

/* 앱(app/js/app.js SENSITIVE_RE)과 같은 기준 + Threads 브랜드 계정에 올리지 않을
   정치·시국·성인 표현 보강. 제목 / crossHot 키워드에 하나라도 걸리면 후보에서 뺀다.
   v4.4 — 공화당·시신·살해·긴급체포·사체·성매매·강간·ㅅㅅ·좃창·글레·약혐 추가 (앱과 같은 문맥 가드)
   v4.5 — 숫자·초성 우회 욕설(씨1발·시1발·씨1팔·ㅈ같·개새끼·병'신) + 혐주의·한학자·우파·좌파·사법부·국민연금·트럼프·여야·광우병·제주대·[속보]·삼권분립 추가
   v4.5.1 — 성욕·찢재·쳐망·외모정병·성추행·성범죄·극우·극좌·배현진·안철수·MB(독립 단어)·개념녀·등신(등신대 제외)·여혐·남혐·혐) 추가
   v4.5.6 — 전·현직 대통령 이름(노무현·문재인·박근혜·이명박·김대중·김영삼·전두환·노태우·박정희·윤보선·최규하·이승만(?!큼)·윤통) 추가 */
export const SENSITIVE_RE = /(정치|대통령|국회|여당|야당|민주당|국민의힘|(?:^|[^한])국힘|공화당|정부|장관|의원|총리|선거|후보|지지율|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|노무현|문재인|박근혜|이명박|김대중|김영삼|전두환|노태우|박정희|윤보선|최규하|이승만(?!큼)|윤통|계엄|북한|외교|관세|시국선언|자살|사망|살해|살인|시신(?!경)|사체(?!험|육|조|계)|긴급체포|성폭행|성폭력|성매매|강간|마약|음주운전|학폭|학교폭력|피해자|尹|존나|ㅈㄴ|시발(?!점)|ㅅㅂ|씨[0-9]발|시[0-9]발|씨[0-9]팔|씨발|씨팔|애새끼|개새끼|새끼|병['’]신|ㅂㅅ|ㅈ같|미친년|미친놈|야동|섹스|ㅅㅅ|성교|자위|음란|야짤|야겜|후방|ㅇㅎ|19금|좆|좃창|엠창|걸레|창녀|음몽|음담|글레(?!이|스|어)|약혐|혐주의|김어준|유시민|전한길|이언주|곽상언|조희대|김명수|김건희|시위|집회|여론조사|정당|대선|총선|내란|재판|판사|고소|고발|한녀|한남|한학자|우파|좌파|사법부|국민연금|트럼프|(?:^|[^하])여야(?!지)|광우병|제주대|[\[［]\s*속보\s*[\]］]|삼권분립|총학생회장|학생총회|그들|섹시|요염|비키니|노출|ㅆㄷ|🍆|대진연|에타|시국|소신발언|이지영|운동권|학생운동|시위대|성욕|찢재|쳐망|외모\s*정병|성추행|성범죄|극우|극좌(?!표)|배현진|안철수|(?:^|[^A-Za-z])MB(?![A-Za-z])|개념녀|등신(?!대)|여혐|남혐|(?:^|[\s\[(])혐\))/i;

/* 에펨코리아 '유머 - 이슈' 게시판은 시국·정치 글이 몰리는 곳이라 통째로 뺀다 */
const ISSUE_BOARD_RE = /(유머\s*-\s*이슈)/;

/* 핫딜(뽐뿌 등) 글은 "같이 터진 글"로 보지 않는다 */
const HOTDEAL_SITE_IDS = new Set(['ppomppu']);
const HOTDEAL_CAT_RE = /(핫딜|지름|할인\s*정보|쇼핑)/;

/* 중복 판정에서 빼는 흔한 말 */
const DEDUPE_STOP = new Set([
  '오늘', '어제', '내일', '오늘자', '진짜', '정말', '완전', '너무', '요즘', '근황',
  '이슈', '사진', '영상', '단독', '속보', '공식', '논란', '반응', '모음', '정리',
  '모든', '내년', '올해', '이번', '지금', '다시', '그리고', '하지만', '그런데',
]);

const EXT_PIC_RE = /\p{Extended_Pictographic}/gu;

/** 사람이 읽는 글자 수(=코드포인트 수). Threads 500자 제한과 같은 셈법 */
export function charLen(s) {
  return [...String(s ?? '')].length;
}

/* ────────────────────────── 슬롯(아침/저녁) ────────────────────────── */

/** KST 시각 기준 자동 슬롯: 정오 전이면 morning, 아니면 evening */
export function autoSlot(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : Date.parse(now);
  const ms = Number.isFinite(t) ? t : Date.now();
  const kstHour = new Date(ms + 9 * 3600 * 1000).getUTCHours();
  return kstHour < 12 ? 'morning' : 'evening';
}

export function normalizeSlot(slot) {
  const s = String(slot ?? '').trim().toLowerCase();
  return SLOTS.includes(s) ? s : null;
}

/* ────────────────────────── 정제·필터 ────────────────────────── */

export function isHotdeal(it) {
  if (!it) return false;
  if (it.hotdeal === true || HOTDEAL_SITE_IDS.has(it.site)) return true;
  return HOTDEAL_CAT_RE.test(String(it.category || ''));
}

/** 정치·민감·욕설·성인·핫딜·예시·제목 없음 → 후보에서 제외 */
export function isExcludedItem(it) {
  if (!it || !it.id) return true;
  if (it.sample === true) return true;
  const title = String(it.title ?? '').trim();
  if (!title) return true;
  if (it.sensitive === true) return true;
  const category = String(it.category ?? '');
  if (category.includes('정치')) return true;
  if (ISSUE_BOARD_RE.test(category)) return true;
  if (isHotdeal(it)) return true;
  if (SENSITIVE_RE.test(title)) return true;
  const kw = it.crossHot?.keyword;
  if (kw && SENSITIVE_RE.test(String(kw))) return true;
  return false;
}

/** 제목에서 광고성 머리표·확장자·초성 웃음·이모지를 걷어낸다 */
export function cleanTitle(raw) {
  return String(raw ?? '')
    .replace(/^\s*(?:\[(?:속보|단독|공식|특보|오늘자|영상|사진|종합|인터뷰|자료)\]\s*)+/gi, '')
    .replace(EXT_PIC_RE, '')
    .replace(/^\s*(?:ㅇㅎ|ㅇㅎㅂ|ㅆㄷ)\s*[)）]\s*/g, '')
    .replace(/\.(?:jpg|jpeg|png|gif|webp|mp4|mov|webm|m4v|manhwa)\b/gi, '')
    .replace(/[ㅋㅎ]{2,}/g, '')
    /* v4.6 — 원문 제목에 섞인 마크다운 기호(* _ ` # >)는 평문으로 정리(< >는 낫표로 바꿔 제목 느낌 유지) */
    .replace(/</g, '〈')
    .replace(/>/g, '〉')
    .replace(/[*_`#]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:·.,]+/, '')
    .replace(/[\s\-–—:·.,]+$/, '')
    .trim();
}

export function truncate(s, max) {
  const arr = [...String(s ?? '')];
  if (arr.length <= max) return arr.join('');
  if (max <= 1) return arr.slice(0, Math.max(0, max)).join('');
  return arr.slice(0, max - 1).join('').trimEnd() + '…';
}

/** 1234 → 1,234 · 44718 → 4.5만 · 79140 → 7.9만 */
export function fmtCount(n) {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v <= 0) return '';
  if (v >= 10000) {
    const w = v / 10000;
    const rounded = w >= 10 ? Math.round(w) : Math.round(w * 10) / 10;
    return `${rounded}만`;
  }
  return v.toLocaleString('ko-KR');
}

/* ────────────────────────── 인기 점수·중복 ────────────────────────── */

/** 댓글 가중 + 추천 + 조회(100회=1점) + 교차 화제 보너스 */
export function hotScore(it) {
  const comments = Number(it?.comments) || 0;
  const votes = Number(it?.votes) || 0;
  const views = Number(it?.views) || 0;
  const cross = it?.crossHot && it.crossHot.count >= 2 ? 1 : 0;
  return comments * 2 + votes + views / 100 + cross * 150;
}

function titleKey(title) {
  return cleanTitle(title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function wordsOf(title) {
  const out = new Set();
  for (const w of cleanTitle(title).toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if ([...w].length >= 2 && !DEDUPE_STOP.has(w)) out.add(w);
  }
  return out;
}

function bigramJaccard(a, b) {
  const grams = (s) => {
    const arr = [...s];
    const g = new Set();
    for (let i = 0; i < arr.length - 1; i++) g.add(arr[i] + arr[i + 1]);
    return g;
  };
  const ga = grams(a);
  const gb = grams(b);
  if (!ga.size || !gb.size) return 0;
  let inter = 0;
  for (const x of ga) if (gb.has(x)) inter++;
  return inter / (ga.size + gb.size - inter);
}

/** 같은 사건·같은 글을 두 번 싣지 않는다 (제목 유사 · 핵심 단어 겹침 · 같은 교차 키워드) */
export function isDuplicate(a, b) {
  const ta = typeof a === 'string' ? a : a?.title;
  const tb = typeof b === 'string' ? b : b?.title;
  const ka = titleKey(ta);
  const kb = titleKey(tb);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (Math.min(ka.length, kb.length) >= 8 && (ka.includes(kb) || kb.includes(ka))) return true;
  if (bigramJaccard(ka, kb) >= 0.55) return true;
  const wa = wordsOf(ta);
  const wb = wordsOf(tb);
  if (wa.size && wb.size) {
    let shared = 0;
    for (const w of wa) if (wb.has(w)) shared++;
    if (shared >= 2 && shared / Math.min(wa.size, wb.size) >= 0.3) return true;
  }
  const kwa = a && typeof a === 'object' ? a.crossHot?.keyword : null;
  const kwb = b && typeof b === 'object' ? b.crossHot?.keyword : null;
  if (kwa && kwb && kwa === kwb && [...String(kwa)].length >= 2) return true;
  return false;
}

/* ────────────────────────── 선정 ────────────────────────── */

/** 후보(이미 정제된 항목)에서 「지금 화제」 동시 이슈를 고른다 — 서로 다른 2곳 이상에서 겹친 키워드 */
export function pickTopics(eligible, max = MAX_TOPICS) {
  const groups = new Map();
  for (const it of eligible) {
    const c = it?.crossHot;
    const kw = String(c?.keyword ?? '').trim();
    if (!kw || !(Number(c?.count) >= 2)) continue;
    if (CROSS_STOPWORDS.has(kw)) continue;
    if (SENSITIVE_RE.test(kw)) continue;
    let g = groups.get(kw);
    if (!g) {
      g = { keyword: kw, sites: new Set(), items: [] };
      groups.set(kw, g);
    }
    g.items.push(it);
    if (it.site) g.sites.add(it.site);
  }
  const list = [];
  for (const g of groups.values()) {
    // 정제 후 남은 글이 서로 다른 2개 커뮤니티 이상에 있어야 "동시 이슈"로 본다
    if (g.sites.size < 2) continue;
    list.push({ keyword: g.keyword, sites: [...g.sites], siteCount: g.sites.size, itemCount: g.items.length });
  }
  list.sort((a, b) =>
    b.siteCount - a.siteCount ||
    b.itemCount - a.itemCount ||
    a.keyword.localeCompare(b.keyword, 'ko'));
  return list.slice(0, Math.max(0, max));
}

/** 전체 인기 TOP N — 점수 순, 중복 제외 */
export function pickTopPosts(eligible, n = TOP_N) {
  const ranked = [...eligible].sort((a, b) =>
    hotScore(b) - hotScore(a) ||
    (Number(a.rank) || 999) - (Number(b.rank) || 999) ||
    String(a.id).localeCompare(String(b.id)));
  const picked = [];
  for (const it of ranked) {
    if (picked.length >= n) break;
    if (picked.some((p) => p.id === it.id || isDuplicate(p, it))) continue;
    picked.push(it);
  }
  return picked;
}

/* ────────────────────────── 글쓰기 ────────────────────────── */

/** 항목 메타 한 줄: 커뮤니티명 · 댓글 · 조회(없으면 추천) */
export function itemMeta(it) {
  const parts = [];
  const site = String(it.short || it.siteName || it.site || '').trim();
  if (site) parts.push(site);
  const c = fmtCount(it.comments);
  if (c) parts.push(`댓글 ${c}`);
  const v = fmtCount(it.views);
  if (v) parts.push(`조회 ${v}`);
  else {
    const vote = fmtCount(it.votes);
    if (vote) parts.push(`추천 ${vote}`);
  }
  return parts.join(' · ');
}

function composePost({ slot, siteCount, topics, posts, titleMax }) {
  const when = slot === 'morning' ? '아침' : '저녁';
  const lines = [`오늘 ${when} ${siteCount}곳에서 같이 터진 글 ${posts.length}개`];
  if (topics.length) {
    lines.push('');
    lines.push(`지금 화제: ${topics.map((t) => `${t.keyword} ${t.siteCount}곳`).join(' · ')}`);
  }
  lines.push('');
  posts.forEach((it, i) => {
    const title = truncate(cleanTitle(it.title), titleMax);
    lines.push(`${i + 1}. ${title}`);
    const meta = itemMeta(it);
    if (meta) lines.push(meta);
  });
  lines.push('');
  lines.push(PROFILE_LINE);
  return lines.join('\n');
}

function feedSiteCount(feed, items) {
  const sites = Array.isArray(feed?.meta?.sites) ? feed.meta.sites.length : 0;
  if (sites > 0) return sites;
  const ids = new Set(items.map((it) => it?.site).filter(Boolean));
  return ids.size || DEFAULT_SITE_COUNT;
}

/**
 * feed.json → Threads 글 한 편.
 * @param {object} feed app/data/feed.json 객체
 * @param {{slot?: 'morning'|'evening', now?: Date|string|number, maxChars?: number, topN?: number, maxTopics?: number}} [opts]
 * @returns {{ok: boolean, text: string, slot: 'morning'|'evening', reason?: string,
 *            meta: {charCount: number, siteCount: number, topics: Array, posts: Array}}}
 */
export function buildPost(feed, opts = {}) {
  const now = opts.now instanceof Date || opts.now != null ? new Date(opts.now) : new Date();
  const slot = normalizeSlot(opts.slot) || autoSlot(Number.isNaN(now.getTime()) ? new Date() : now);
  const maxChars = Number.isFinite(Number(opts.maxChars)) ? Number(opts.maxChars) : MAX_CHARS;
  const topN = Number.isFinite(Number(opts.topN)) ? Number(opts.topN) : TOP_N;
  const maxTopics = Number.isFinite(Number(opts.maxTopics)) ? Number(opts.maxTopics) : MAX_TOPICS;

  const items = Array.isArray(feed?.items) ? feed.items : [];
  const siteCount = feedSiteCount(feed, items);
  /* v4.5.6 — 예전 feed.json·캐시에 불용어 교차 키워드가 남아 있어도 화제·가산점에 쓰지 않는다 */
  const eligible = items
    .filter((it) => !isExcludedItem(it))
    .map((it) => {
      const kw = it?.crossHot?.keyword;
      if (kw && CROSS_STOPWORDS.has(String(kw).trim())) {
        const { crossHot: _drop, ...rest } = it;
        return rest;
      }
      return it;
    });

  const topics = pickTopics(eligible, maxTopics);
  let posts = pickTopPosts(eligible, topN);

  if (!posts.length) {
    return {
      ok: false,
      text: '',
      slot,
      reason: '표시할 수 있는 글이 없습니다',
      meta: { charCount: 0, siteCount, topics: [], posts: [] },
    };
  }

  let useTopics = topics;
  let titleMax = 46;
  let text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });

  /* 500자 예산에 맞추기: 제목 길이 → 주제 수 → 글 수 순으로 줄인다 */
  while (charLen(text) > maxChars && titleMax > 18) {
    titleMax -= 4;
    text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });
  }
  while (charLen(text) > maxChars && useTopics.length > 1) {
    useTopics = useTopics.slice(0, 1);
    text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });
  }
  while (charLen(text) > maxChars && useTopics.length > 0) {
    useTopics = [];
    text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });
  }
  while (charLen(text) > maxChars && posts.length > 1) {
    posts = posts.slice(0, -1);
    text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });
  }
  while (charLen(text) > maxChars && titleMax > 6) {
    titleMax -= 2;
    text = composePost({ slot, siteCount, topics: useTopics, posts, titleMax });
  }

  return {
    ok: true,
    text,
    slot,
    meta: {
      charCount: charLen(text),
      siteCount,
      topics: useTopics,
      posts: posts.map((it) => ({ id: it.id, site: it.site, short: it.short, title: cleanTitle(it.title), comments: it.comments ?? null, views: it.views ?? null, votes: it.votes ?? null })),
    },
  };
}

/* ────────────────────────── v4.7 오늘의쇼핑 (저녁 슬롯) ────────────────────────── */

/** 상품명 정제 — 마크다운 링크·기호·이모지·느낌표 제거, < >는 낫표 */
export function cleanProductName(raw) {
  const noMdLink = String(raw ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  return cleanTitle(noMdLink)
    .replace(/[!！]+/g, ' ')
    .replace(/[©®™|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:·.,]+/, '')
    .replace(/[\s\-–—:·.,]+$/, '')
    .trim();
}

/** 24900 → 24,900원 */
export function fmtPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '';
  return `${Math.round(v).toLocaleString('ko-KR')}원`;
}

const BROKEN_PRODUCT_RE = /^(?:null|undefined|n\/?a|상품명?\s*없음|제목\s*없음|[-–—0\s]+)$/i;

/**
 * 오늘의쇼핑 feed.json 의 products(배열 row + cols) 를 객체로 풀어낸다.
 * cols = [id, site, brand, name, price, orig, disc, img, url, cat, cross, pct, score, hot, bundle, rd]
 * site 는 sites 배열의 인덱스(숫자). 객체 형태 row 도 그대로 받는다(테스트·호환용).
 */
export function decodeShoppingProducts(feed) {
  const sites = Array.isArray(feed?.sites) ? feed.sites : [];
  const cols = Array.isArray(feed?.cols) ? feed.cols : null;
  const rows = Array.isArray(feed?.products) ? feed.products : [];
  return rows.map((row, index) => {
    let o = {};
    if (Array.isArray(row)) {
      if (cols) cols.forEach((c, j) => { o[c] = row[j]; });
    } else if (row && typeof row === 'object') {
      o = { ...row };
    }
    const siteRaw = o.site;
    let siteObj = null;
    if (typeof siteRaw === 'number' && Number.isInteger(siteRaw) && sites[siteRaw]) siteObj = sites[siteRaw];
    else if (typeof siteRaw === 'string') {
      const n = Number(siteRaw);
      if (Number.isInteger(n) && sites[n]) siteObj = sites[n];
      else siteObj = sites.find((s) => s && s.id === siteRaw) || null;
    }
    const price = Number(o.price);
    const score = o.score == null || o.score === '' ? null : Number(o.score);
    return {
      id: String(o.id ?? `idx-${index}`),
      index,
      siteId: String(siteObj?.id ?? (typeof siteRaw === 'string' ? siteRaw : siteRaw ?? '')),
      mall: String(siteObj?.name ?? o.siteName ?? o.mall ?? '').trim(),
      brand: String(o.brand ?? '').trim(),
      name: String(o.name ?? o.title ?? '').trim(),
      price,
      orig: o.orig == null || o.orig === '' ? null : Number(o.orig),
      disc: o.disc == null || o.disc === '' ? null : Number(o.disc),
      category: String(o.cat ?? o.category ?? '').trim(),
      score: Number.isFinite(score) ? score : null,
      hot: Number(o.hot) || 0,
      cross: Number(o.cross) || 0,
      url: String(o.url ?? ''),
      siteStale: siteObj ? (siteObj.ok === false || siteObj.stale === true || siteObj.carried === true) : false,
    };
  });
}

/** 상품 후보 제외: 깨진 제목·가격/몰 없음·민감어 */
export function isExcludedProduct(p) {
  if (!p) return true;
  const rawName = String(p.name ?? '').trim();
  if (!rawName) return true;
  const name = cleanProductName(rawName);
  if ([...name].length < 2) return true;
  if (BROKEN_PRODUCT_RE.test(name)) return true;
  if (!(Number(p.price) > 0) || !Number.isFinite(Number(p.price))) return true;
  if (!String(p.mall ?? '').trim()) return true;
  if (SENSITIVE_RE.test(rawName) || SENSITIVE_RE.test(name)) return true;
  if (p.brand && SENSITIVE_RE.test(String(p.brand))) return true;
  return false;
}

function brandKeyOf(p) {
  return String(p?.brand ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * 저녁 오늘의쇼핑 TOP N — 점수(score) 순 + 다양성(다른 쇼핑몰·다른 브랜드·제목 중복 없음).
 * 1차: 신선한 몰 · 몰 중복 없음 · 브랜드 중복 없음 → 부족하면 브랜드 → 몰 → 신선도 순으로 완화.
 */
export function pickShoppingProducts(feed, n = TOP_N) {
  const decoded = decodeShoppingProducts(feed);
  const eligible = decoded.filter((p) => !isExcludedProduct(p));
  const ranked = [...eligible].sort((a, b) =>
    (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
    (b.hot - a.hot) ||
    (b.cross - a.cross) ||
    a.index - b.index);
  const picked = [];
  const pickedIds = new Set();
  const usedSite = new Set();
  const usedBrand = new Set();
  const isDup = (p) => picked.some((q) =>
    q.id === p.id ||
    titleKey(q.name) === titleKey(p.name) ||
    isDuplicate(q.name, p.name));
  const passes = [
    { fresh: true, uniqueSite: true, uniqueBrand: true },
    { fresh: true, uniqueSite: true, uniqueBrand: false },
    { fresh: false, uniqueSite: true, uniqueBrand: true },
    { fresh: false, uniqueSite: false, uniqueBrand: true },
    { fresh: false, uniqueSite: false, uniqueBrand: false },
  ];
  for (const rule of passes) {
    if (picked.length >= n) break;
    for (const p of ranked) {
      if (picked.length >= n) break;
      if (pickedIds.has(p.id) || isDup(p)) continue;
      if (rule.fresh && p.siteStale) continue;
      if (rule.uniqueSite && usedSite.has(p.siteId)) continue;
      const bk = brandKeyOf(p);
      if (rule.uniqueBrand && bk && usedBrand.has(bk)) continue;
      const clean = { ...p, name: cleanProductName(p.name) };
      picked.push(clean);
      pickedIds.add(p.id);
      usedSite.add(p.siteId);
      if (bk) usedBrand.add(bk);
    }
  }
  return picked;
}

function shoppingSiteCount(feed) {
  const total = Number(feed?.totals?.sitesTotal);
  if (Number.isFinite(total) && total > 0) return total;
  const sites = Array.isArray(feed?.sites) ? feed.sites.length : 0;
  return sites || DEFAULT_SHOPPING_SITE_COUNT;
}

function composeShoppingPost({ siteCount, products, nameMax }) {
  const lines = [`오늘 저녁 ${siteCount}곳 쇼핑몰 인기 상품 TOP ${products.length}`, ''];
  products.forEach((p, i) => {
    lines.push(`${i + 1}. ${truncate(p.name, nameMax)} (${p.mall} · ${fmtPrice(p.price)})`);
  });
  lines.push('');
  lines.push(SHOPPING_FOOTER);
  return lines.join('\n');
}

/**
 * 오늘의쇼핑 feed.json → 저녁 Threads 글 (500자 이하 · 두 앱 링크 항상 포함).
 * @returns {{ok: boolean, text: string, slot: 'evening', kind: 'shopping', reason?: string,
 *            meta: {charCount: number, siteCount: number, products: Array}}}
 */
export function buildShoppingPost(feed, opts = {}) {
  const maxChars = Number.isFinite(Number(opts.maxChars)) ? Number(opts.maxChars) : MAX_CHARS;
  const topN = Number.isFinite(Number(opts.topN)) ? Number(opts.topN) : TOP_N;
  const siteCount = shoppingSiteCount(feed);
  let products = pickShoppingProducts(feed, topN);
  if (!products.length) {
    return {
      ok: false,
      text: '',
      slot: 'evening',
      kind: 'shopping',
      reason: '표시할 수 있는 상품이 없습니다',
      meta: { charCount: 0, siteCount, products: [] },
    };
  }
  let nameMax = 46;
  let text = composeShoppingPost({ siteCount, products, nameMax });
  /* 500자 예산: 상품명 길이 → 상품 수 순으로 줄인다(마무리 두 앱 링크는 절대 줄이지 않는다) */
  while (charLen(text) > maxChars && nameMax > 10) {
    nameMax -= 2;
    text = composeShoppingPost({ siteCount, products, nameMax });
  }
  while (charLen(text) > maxChars && products.length > 1) {
    products = products.slice(0, -1);
    text = composeShoppingPost({ siteCount, products, nameMax });
  }
  while (charLen(text) > maxChars && nameMax > 4) {
    nameMax -= 1;
    text = composeShoppingPost({ siteCount, products, nameMax });
  }
  const ok = charLen(text) <= maxChars;
  return {
    ok,
    text: ok ? text : '',
    slot: 'evening',
    kind: 'shopping',
    reason: ok ? undefined : '글자 수 한도에 맞추지 못했습니다',
    meta: {
      charCount: charLen(text),
      siteCount,
      products: products.map((p) => ({
        id: p.id,
        site: p.siteId,
        mall: p.mall,
        brand: p.brand,
        name: p.name,
        price: p.price,
        category: p.category,
        score: p.score,
      })),
    },
  };
}

/** 오늘의쇼핑 feed 브랜치 raw JSON 받아오기 (실패하면 throw) */
export async function fetchShoppingFeed(url = DEFAULT_SHOPPING_FEED_URL, { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch를 쓸 수 없습니다');
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal });
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? '?'}`);
  const feed = await res.json();
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.products)) throw new Error('쇼핑 feed 형식이 아닙니다(products 없음)');
  return feed;
}

/* ────────────────────────── 발행 가드 & Threads Graph API ────────────────────────── */

const hasValue = (v) => typeof v === 'string' && v.trim().length > 0;

/** 세 조건이 모두 참일 때만 true */
export function shouldPublish(env = process.env) {
  return env?.ENABLE_THREADS_PUBLISH === 'true' &&
    hasValue(env?.THREADS_USER_ID) &&
    hasValue(env?.THREADS_ACCESS_TOKEN);
}

/** 실행 모드 결정: 기본은 항상 드라이런, --dry-run=false + 환경변수 3개일 때만 발행 */
export function resolvePublishMode({ dryRun = true, env = process.env } = {}) {
  if (dryRun) return { publish: false, mode: 'dry-run', reason: '드라이런(기본)' };
  if (env?.ENABLE_THREADS_PUBLISH !== 'true') return { publish: false, mode: 'dry-run', reason: 'ENABLE_THREADS_PUBLISH가 true가 아님' };
  if (!hasValue(env?.THREADS_USER_ID) || !hasValue(env?.THREADS_ACCESS_TOKEN)) {
    return { publish: false, mode: 'dry-run', reason: 'THREADS_USER_ID / THREADS_ACCESS_TOKEN 없음' };
  }
  return { publish: true, mode: 'publish', reason: '발행 스위치 ON' };
}

async function readJsonSafe(res) {
  try {
    return typeof res?.json === 'function' ? await res.json() : null;
  } catch {
    return null;
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 게시 실패가 일시적(컨테이너 준비 지연·레이트리밋·서버 오류)인지 판단 */
export function isTransientPublishError(status, message, code) {
  if (status === 404 || status === 429 || status >= 500) return true;
  const msg = `${message ?? ''} ${code ?? ''}`.toLowerCase();
  return /does not exist|not exist|in[_\s-]?progress|not ready|try again|temporar|unavailable|timeout/.test(msg);
}

/**
 * 컨테이너 준비 상태 폴링: GET /{creation_id}?fields=status,error_message&access_token=...
 * - IN_PROGRESS·404·5xx·네트워크 오류 → intervalMs 후 재시도 (최대 attempts회)
 * - FINISHED·PUBLISHED·READY → 준비 완료
 * - ERROR·EXPIRED → 즉시 중단(치명 오류)
 * - 필드 미지원 등 4xx → 폴링을 건너뛰고 게시를 시도한다
 */
async function waitForContainerReady(creationId, {
  token, headers, fetchImpl, sleep, attempts, intervalMs,
}) {
  let last = { ready: false, error: null, status: null };
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const url = `${GRAPH_BASE}/${encodeURIComponent(String(creationId))}?fields=status,error_message&access_token=${encodeURIComponent(token)}`;
    let res = null;
    let data = null;
    try {
      res = await fetchImpl(url, { method: 'GET', headers });
      data = await readJsonSafe(res);
    } catch (err) {
      last = { ready: false, transient: true, error: err?.message || String(err) };
      if (attempt < attempts) await sleep(intervalMs);
      continue;
    }
    if (res?.ok) {
      const status = String(data?.status ?? '').toUpperCase();
      if (status === 'ERROR' || status === 'EXPIRED') {
        return { ready: false, fatal: true, status, error: data?.error_message || `컨테이너 상태 ${status}` };
      }
      if (status === 'FINISHED' || status === 'PUBLISHED' || status === 'READY') {
        return { ready: true, status, attempts: attempt };
      }
      last = { ready: false, status: status || 'UNKNOWN', error: data?.error_message || null };
    } else {
      const status = res?.status ?? null;
      const msg = data?.error?.message || (status ? `HTTP ${status}` : null);
      last = { ready: false, httpStatus: status, status: null, error: msg };
      if (status && status !== 404 && status !== 429 && status < 500) {
        // fields 파라미터 등을 지원하지 않는 응답이면 폴링을 건너뛰고 게시를 시도한다
        return { ready: false, skipPoll: true, httpStatus: status, error: msg };
      }
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ready: false, timedOut: true };
}

/**
 * 공식 Threads Graph API 2단계 발행 (컨테이너 생성 → 준비 폴링 → 게시).
 * 가드(shouldPublish)가 false면 fetch를 "절대" 호출하지 않고 skipped로 끝난다.
 *
 * v4.7.1 — 생성 직후 0초 만에 threads_publish 를 부르면 "The requested resource does not exist"
 * (URL 미리보기 있는 텍스트 글에서 특히)가 나므로, 컨테이너 상태를 폴링(최대 5회·3초 간격)하고
 * 게시가 일시 오류면 3초 백오프로 최대 3회 재시도한다.
 */
export async function publishThread(text, {
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  pollAttempts = CONTAINER_POLL_ATTEMPTS,
  pollIntervalMs = CONTAINER_POLL_INTERVAL_MS,
  publishRetries = PUBLISH_RETRY_ATTEMPTS,
  retryBackoffMs = PUBLISH_RETRY_BACKOFF_MS,
} = {}) {
  if (!shouldPublish(env)) {
    return { ok: false, skipped: true, reason: '발행 스위치 OFF 또는 Threads 인증 정보 없음' };
  }
  const body = String(text ?? '');
  if (!body.trim()) return { ok: false, skipped: true, reason: '빈 글은 발행하지 않습니다' };
  if (charLen(body) > MAX_CHARS) {
    return { ok: false, skipped: true, reason: `글자 수 초과(${charLen(body)} > ${MAX_CHARS})` };
  }
  if (typeof fetchImpl !== 'function') return { ok: false, skipped: true, reason: 'fetch를 쓸 수 없습니다' };

  const userId = encodeURIComponent(String(env.THREADS_USER_ID).trim());
  const token = String(env.THREADS_ACCESS_TOKEN).trim();
  const headers = { Authorization: `Bearer ${token}` };

  // 1) 미디어 컨테이너 생성 (텍스트 글)
  const createRes = await fetchImpl(`${GRAPH_BASE}/${userId}/threads`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ media_type: 'TEXT', text: body, access_token: token }).toString(),
  });
  const created = await readJsonSafe(createRes);
  if (!createRes.ok || !created?.id) {
    return {
      ok: false,
      step: 'create',
      status: createRes.status,
      error: created?.error?.message || `HTTP ${createRes.status}`,
    };
  }

  // 2) 컨테이너 준비 대기 (status 폴링)
  const ready = await waitForContainerReady(created.id, {
    token, headers, fetchImpl, sleep, attempts: pollAttempts, intervalMs: pollIntervalMs,
  });
  if (ready.fatal) {
    return {
      ok: false,
      step: 'container',
      status: ready.status,
      creationId: created.id,
      error: ready.error,
    };
  }

  // 3) 게시 — 일시 오류(리소스 없음/IN_PROGRESS/5xx)면 백오프 후 최대 3회
  let lastErr = null;
  let attempted = 0;
  for (let attempt = 1; attempt <= Math.max(1, publishRetries); attempt++) {
    attempted = attempt;
    const publishRes = await fetchImpl(`${GRAPH_BASE}/${userId}/threads_publish`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: String(created.id), access_token: token }).toString(),
    });
    const published = await readJsonSafe(publishRes);
    if (publishRes.ok && published?.id) {
      return {
        ok: true,
        id: published.id,
        creationId: created.id,
        attempts: attempt,
        waitedPolls: ready.attempts || 0,
      };
    }
    const error = published?.error?.message || `HTTP ${publishRes.status}`;
    const code = published?.error?.code;
    lastErr = { status: publishRes.status, error, code };
    const transient = isTransientPublishError(publishRes.status, error, code);
    if (!transient || attempt >= publishRetries) break;
    await sleep(retryBackoffMs);
  }
  return {
    ok: false,
    step: 'publish',
    status: lastErr?.status,
    creationId: created.id,
    error: lastErr?.error || '알 수 없음',
    attempts: attempted,
  };
}

/* ────────────────────────── feed 읽기 (로컬 · feed 브랜치 원격 · 폴백) ────────────────────────── */

/** feed.meta.updatedAt 기준 지난 시간(분). 시각이 없으면 null */
export function feedAgeMinutes(feed, now = new Date()) {
  const t = Date.parse(feed?.meta?.updatedAt ?? '');
  const n = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(t) || !Number.isFinite(n)) return null;
  return (n - t) / 60000;
}

/** 로컬 feed 가 오래됐거나(> maxAgeMin) updatedAt 이 없으면 true */
export function isLocalFeedStale(feed, now = new Date(), maxAgeMin = LOCAL_FEED_MAX_AGE_MIN) {
  const age = feedAgeMinutes(feed, now);
  if (age == null) return true;
  return age > maxAgeMin;
}

/** feed 브랜치 raw JSON 받아오기 (실패하면 throw) */
export async function fetchFeed(url, { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch를 쓸 수 없습니다');
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal });
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? '?'}`);
  const feed = await res.json();
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.items)) throw new Error('feed 형식이 아닙니다(items 없음)');
  return feed;
}

/**
 * feed.json 로딩.
 *   ① feedUrl 명시(urlGiven)  → 원격 우선, 실패하면 로컬 폴백
 *   ② feedGiven(로컬 경로 지정) → 네트워크를 타지 않는다
 *   ③ 둘 다 없음 → 로컬이 신선하면 로컬, 없거나 오래됐으면 DEFAULT_FEED_URL 원격 → 실패 시 로컬 폴백
 * @returns {Promise<{ok: boolean, feed: object|null, source: 'local'|'remote'|null, url?: string, path?: string, fallback?: boolean, errors: string[]}>}
 */
export async function loadFeed({
  feedPath = DEFAULT_FEED_PATH,
  feedUrl = null,
  feedGiven = false,
  urlGiven = false,
  now = new Date(),
  maxAgeMin = LOCAL_FEED_MAX_AGE_MIN,
  fetchImpl = globalThis.fetch,
} = {}) {
  const errors = [];
  const tryRemote = async (url) => {
    try {
      const feed = await fetchFeed(url, { fetchImpl });
      return { ok: true, feed, source: 'remote', url, errors };
    } catch (err) {
      errors.push(`원격 feed 실패: ${url} (${err?.message || err})`);
      return null;
    }
  };
  const tryLocal = () => {
    try {
      const feed = JSON.parse(readFileSync(feedPath, 'utf8'));
      if (!feed || typeof feed !== 'object') throw new Error('JSON 객체가 아닙니다');
      return { ok: true, feed, source: 'local', path: feedPath, errors };
    } catch (err) {
      errors.push(`로컬 feed 실패: ${feedPath} (${err?.message || err})`);
      return null;
    }
  };

  if (urlGiven && feedUrl) {
    const remote = await tryRemote(feedUrl);
    if (remote) return remote;
    const local = tryLocal();
    if (local) return { ...local, fallback: true, errors };
    return { ok: false, feed: null, source: null, errors };
  }
  if (feedGiven) {
    const local = tryLocal();
    if (local) return local;
    return { ok: false, feed: null, source: null, errors };
  }
  const local = tryLocal();
  if (local && !isLocalFeedStale(local.feed, now, maxAgeMin)) return local;
  const remote = await tryRemote(feedUrl || DEFAULT_FEED_URL);
  if (remote) return remote;
  if (local) return { ...local, fallback: true, errors };
  return { ok: false, feed: null, source: null, errors };
}

/* ────────────────────────── CLI ────────────────────────── */

export function parseArgs(argv = []) {
  const out = { slot: null, dryRun: true, out: null, feed: null, feedUrl: null, shoppingFeedUrl: null, help: false };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--dry-run=false' || a === '--publish') out.dryRun = false;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--slot=')) out.slot = normalizeSlot(a.slice('--slot='.length));
    else if (a === '--slot') out.slot = normalizeSlot(tokens[++i]);
    else if (a.startsWith('--out=')) out.out = a.slice('--out='.length);
    else if (a === '--out') out.out = tokens[++i] ?? null;
    else if (a.startsWith('--feed=')) out.feed = a.slice('--feed='.length);
    else if (a === '--feed') out.feed = tokens[++i] ?? null;
    else if (a.startsWith('--feed-url=')) out.feedUrl = a.slice('--feed-url='.length);
    else if (a === '--feed-url') out.feedUrl = tokens[++i] ?? null;
    else if (a.startsWith('--shopping-feed-url=')) out.shoppingFeedUrl = a.slice('--shopping-feed-url='.length);
    else if (a === '--shopping-feed-url') out.shoppingFeedUrl = tokens[++i] ?? null;
  }
  return out;
}

function usage() {
  return [
    '오늘의탑 Threads 초안 생성기 (기본 드라이런)',
    '  node collector/threads_draft.mjs [--slot morning|evening] [--dry-run | --dry-run=false] [--out=경로] [--feed=경로] [--feed-url=URL] [--shopping-feed-url=URL]',
    `  오늘의탑 원격 feed(아침): ${DEFAULT_FEED_URL}`,
    `  오늘의쇼핑 원격 feed(저녁): ${DEFAULT_SHOPPING_FEED_URL}`,
    '  실제 발행: --dry-run=false + ENABLE_THREADS_PUBLISH=true + THREADS_USER_ID + THREADS_ACCESS_TOKEN',
  ].join('\n');
}

export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(usage());
    return 0;
  }
  const stdout = deps.stdout || console.log;
  const stderr = deps.stderr || console.error;
  const now = typeof deps.now === 'function' ? deps.now() : new Date();
  const slot = args.slot || autoSlot(now);
  let result = null;

  /* v4.7 — 저녁 슬롯: 오늘의쇼핑(feed 브랜치) 인기 상품 TOP 5. 실패하면 오늘의탑 저녁 글로 폴백 */
  if (slot === 'evening') {
    const shopUrl = (args.shoppingFeedUrl && String(args.shoppingFeedUrl).trim()) || DEFAULT_SHOPPING_FEED_URL;
    try {
      const shopFeed = await fetchShoppingFeed(shopUrl, { fetchImpl: deps.fetchImpl });
      const shopStamp = shopFeed?.generatedAt || '시각 없음';
      stdout(`[threads_draft] 쇼핑 feed 출처: 원격 (${shopUrl}) · ${shopStamp} · ${Array.isArray(shopFeed?.products) ? shopFeed.products.length : 0}개 상품`);
      const shopRes = buildShoppingPost(shopFeed, { now });
      if (shopRes.ok) {
        result = shopRes;
      } else {
        stderr(`[threads_draft] 오늘의쇼핑 초안 없음(${shopRes.reason}) → 오늘의탑 저녁 글로 폴백`);
      }
    } catch (err) {
      stderr(`[threads_draft] 오늘의쇼핑 feed 실패: ${shopUrl} (${err?.message || err}) → 오늘의탑 저녁 글로 폴백`);
    }
  }

  if (!result) {
    const feedPath = args.feed ? path.resolve(args.feed) : DEFAULT_FEED_PATH;
    const loaded = await loadFeed({
      feedPath,
      feedUrl: args.feedUrl ? String(args.feedUrl).trim() : null,
      feedGiven: Boolean(args.feed),
      urlGiven: Boolean(args.feedUrl && String(args.feedUrl).trim()),
      now,
      fetchImpl: deps.fetchImpl,
    });
    if (!loaded.ok) {
      stderr(`[threads_draft] feed.json을 읽지 못했습니다: ${loaded.errors?.join(' / ') || feedPath}`);
      return 0; // 드라이런 안전 종료
    }
    const feed = loaded.feed;
    const feedStamp = feed?.meta?.updatedAtKst || feed?.meta?.updatedAt || '시각 없음';
    if (loaded.source === 'remote') {
      stdout(`[threads_draft] feed 출처: 원격 feed 브랜치 (${loaded.url}) · ${feedStamp} · ${Array.isArray(feed?.items) ? feed.items.length : 0}건`);
    } else {
      stdout(`[threads_draft] feed 출처: 로컬${loaded.fallback ? ' 폴백' : ''} (${loaded.path}) · ${feedStamp} · ${Array.isArray(feed?.items) ? feed.items.length : 0}건`);
    }
    if (loaded.fallback && loaded.errors?.length) stdout(`[threads_draft] 원격 실패 사유: ${loaded.errors.join(' / ')}`);
    result = buildPost(feed, { slot, now });
    if (!result.ok) {
      stdout(`[threads_draft] 초안 없음: ${result.reason}`);
      return 0;
    }
  }

  stdout(result.text);
  stdout('---');
  if (result.kind === 'shopping') {
    stdout(`[threads_draft] 글자 수 ${result.meta.charCount}/${MAX_CHARS} · slot=${result.slot} · 상품 ${result.meta.products.length}개`);
  } else {
    stdout(`[threads_draft] 글자 수 ${result.meta.charCount}/${MAX_CHARS} · slot=${result.slot} · 주제 ${result.meta.topics.length}개 · 글 ${result.meta.posts.length}개`);
  }

  const outPath = path.resolve(args.out || path.join(process.cwd(), 'downloads', DEFAULT_OUT_NAME));
  const verdict = resolvePublishMode({ dryRun: args.dryRun, env });

  if (verdict.publish) {
    // 발행 모드: 로그용으로 갱신본은 저장하되, 실패하면 0이 아닌 코드로 알린다
    saveSample(outPath, result.text, stdout, stderr);
    const pub = await publishThread(result.text, { env, fetchImpl: deps.fetchImpl, sleep: deps.sleep });
    if (pub.ok) {
      stdout(`[threads_draft] 발행 완료: Threads post id ${pub.id}`);
      return 0;
    }
    stderr(`[threads_draft] 발행 실패(${pub.step || 'guard'}): ${pub.error || pub.reason || '알 수 없음'}`);
    return pub.skipped ? 0 : 1;
  }

  saveSample(outPath, result.text, stdout, stderr);
  if (!args.dryRun) stdout(`[threads_draft] 발행 스위치 OFF(${verdict.reason}) → 드라이런으로 안전 종료`);
  return 0;
}

function saveSample(outPath, text, stdout, stderr) {
  try {
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, text.endsWith('\n') ? text : `${text}\n`, 'utf8');
    stdout(`[threads_draft] 저장: ${outPath}`);
  } catch (err) {
    stderr(`[threads_draft] 샘플 저장 실패: ${err?.message || err}`);
  }
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; });
}
