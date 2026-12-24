/* ============================================================
   오늘의탑 v3.2 — 앱 로직 (순수 ES 모듈, 의존성 없음)
   - feed.json 로드 → 탭(전체/유머·썰/핫딜/저장함) · 8곳 커뮤니티 칩 · 정치·민감 숨기기
   - v3.1: ⚡ N곳 동시 HOT 배지 · 지금 동시 화제 칩 줄 · 좌우 스와이프로 커뮤니티 칩 이동
   - v3.2: 관심 키워드 하이라이트(<mark> XSS 안전) · 차단 키워드 숨김 · 읽은 글 흐리게 ·
           탭/칩별 스크롤 위치 복원(이어보기) · 글씨 크기 3단계(작게/보통/크게)
   - 북마크는 localStorage, 원문은 외부 브라우저로 열기 (Capacitor Browser 대응)
   - 첫 실행 온보딩 · 카드 공유 · 당겨서 새로고침 · 새 글 배지 · 상대시간 자동 갱신
   - 광고 자리(네이티브 6번째 뒤 / 하단 배너)는 네이티브 앱에서 AdMob이 채움
   ============================================================ */

const FEED_URL = './data/feed.json';
const SAVED_KEY = 'oneultop.saved.v1';
const PREFS_KEY = 'oneultop.prefs.v1';
const ONBOARD_KEY = 'oneultop.onboarded.v1';
const SEEN_KEY = 'oneultop.seen.v1';
const FEED_CACHE_KEY = 'oneultop.feed.cache.v1';

/* v3.2 — 사용성 4종 (전부 localStorage, 서버 0원 · 로그인 0) */
const KW_HIGHLIGHT_KEY = 'oneultop.keywords.highlight.v1';
const KW_MUTE_KEY = 'oneultop.keywords.mute.v1';
const READ_KEY = 'oneultop.read.v1';
const FONT_KEY = 'oneultop.fontScale.v1';
const KW_HIGHLIGHT_MAX = 20;
const KW_MUTE_MAX = 30;
const READ_MAX = 500;
const FONT_SCALES = ['sm', 'md', 'lg'];
const FONT_DEFAULT = 'md';

/* 사이트별 포인트 색 (배지 점) */
const SITE_COLORS = {
  fmkorea: '#4263EB',
  dogdrip: '#F08C00',
  ruliweb: '#0CA678',
  theqoo: '#E64980',
  natepann: '#7048E8',
  ppomppu: '#F03E3E',
  clien: '#334155',       // 네이비 슬레이트
  bobaedream: '#0E7490',  // 딥 틸
};

/* 출처 배지 톤 */
const SITE_TONES = {
  fmkorea: { bg: '#E6EBFE', fg: '#364FC7' },
  dogdrip: { bg: '#FFF1DC', fg: '#B45309' },
  ruliweb: { bg: '#DCF6EE', fg: '#087F5B' },
  theqoo: { bg: '#FDE7EF', fg: '#C2255C' },
  natepann: { bg: '#ECE6FE', fg: '#5F3DC4' },
  ppomppu: { bg: '#FFE5E5', fg: '#C92A2A' },
  clien: { bg: '#E8EDF5', fg: '#334155' },
  bobaedream: { bg: '#DCF2F5', fg: '#0E7490' },
};

/* HOT 기준 (v3): 댓글 300+ 또는 조회 50,000+ — 진짜 폭발한 소수 글만 강조 */
const HOT_COMMENTS = 300;
const HOT_VIEWS = 50000;

/* 핫딜 탭에 함께 모을 키워드 (뽐뿌 외 사이트의 딜 글) */
const DEAL_RE = /(핫딜|특가|초특가|할인|쿠폰|세일|최저가|무료\s*나눔|공짜|떴다|가격\s*오류|역대급\s*가격)/i;

/* 정치·민감 글 숨기기 필터 (제목 기준 + 더쿠 '정치' 카테고리) */
const SENSITIVE_RE = /(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹)/;

const ICON = {
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8 7.5 12 3.5l4 4"/><path d="M5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.5-.7L3 21l1.7-4.6A8.3 8.3 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5.5 12 5.5 22.5 12 22.5 12 18.5 18.5 12 18.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10.5V21H4.2A1.2 1.2 0 0 1 3 19.8v-8.1A1.2 1.2 0 0 1 4.2 10.5H7z"/><path d="M7 10.5l4.1-7.2a1.9 1.9 0 0 1 3.6 1v4.4h4.9a2 2 0 0 1 2 2.4l-1.3 7a2 2 0 0 1-2 1.6H7"/></svg>',
  flameSm: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  emptyBookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  emptyFeed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h7"/></svg>',
};

const DEFAULT_SITES = [
  { id: 'fmkorea', name: '에펨코리아', short: '에펨', group: 'humor' },
  { id: 'dogdrip', name: '개드립', short: '개드립', group: 'humor' },
  { id: 'ruliweb', name: '루리웹', short: '루리웹', group: 'humor' },
  { id: 'theqoo', name: '더쿠', short: '더쿠', group: 'humor' },
  { id: 'natepann', name: '네이트판', short: '네이트판', group: 'humor' },
  { id: 'ppomppu', name: '뽐뿌', short: '뽐뿌', group: 'hotdeal' },
  { id: 'clien', name: '클리앙', short: '클리앙', group: 'humor' },
  { id: 'bobaedream', name: '보배드림', short: '보배드림', group: 'humor' },
];

/* v3.0까지의 기본 6곳 — 이전에 '전체'로 저장한 사람은 새로 추가된 2곳까지 자동 포함 */
const LEGACY_ALL_SITES = ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'ppomppu'];

const state = {
  feed: null,
  tab: 'all',
  site: 'all',
  enabled: null,      // null = 8곳 전체 (관심 커뮤니티 부분 선택 시 id 배열)
  hideSensitive: true,
  saved: new Map(),   // id -> { item, savedAt }
  loading: false,
  usingStale: false,  // 새 수집 실패 → 마지막 정상 목록 표시 중
  toastTimer: null,
  tickTimer: null,
  seenIds: new Set(),
  seenInitialized: false,
  newIds: new Set(),
  lastFetchAt: 0,
  onboarded: false,
  onboardingOpen: false,
  onboardingMode: 'first',
  onbSelected: new Set(),
  suppressClickUntil: 0,
  slideTimer: null,
  /* v3.2 */
  hlKeywords: [],     // 관심 키워드 (제목 <mark> 강조)
  muteKeywords: [],   // 차단 키워드 (피드에서 숨김)
  readOrder: [],      // 읽은 글 id (오래된 순 → 최대 500개)
  readSet: new Set(),
  fontScale: FONT_DEFAULT,
  scrollMem: new Map(), // '탭|칩' → window.scrollY (이어보기)
  leaving: false,      // 창을 떠나는 중(백그라운드/외부 링크) — 복귀까지 스크롤 기억을 덮어쓰지 않는다
};

/* 좌우 스와이프로 커뮤니티 칩을 넘기는 제스처 상태 (당겨서 새로고침과 공유) */
const swipeNav = { locked: false };

const el = {};

/* ─────────────────────────── 유틸 ─────────────────────────── */

const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('ko-KR'));

function haptic(ms = 10) {
  try { navigator.vibrate?.(ms); } catch { /* 미지원 기기 무시 */ }
}

function storageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* 정규식 특수문자 이스케이프 (키워드에 . * ( ) 등이 들어가도 안전) */
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* 키워드 목록 정리: 문자열만 · 앞뒤 공백 제거 · 중복 제거(대소문자 무시) · 상한 */
function sanitizeKeywords(raw, cap) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const k = v.trim();
    if (!k || k.length > 40) continue;
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(k);
    if (out.length >= cap) break;
  }
  return out;
}

/** 제목에 관심 키워드를 <mark>로 감싸 반환 — 모든 조각은 esc()로 이스케이프해 XSS 불가 */
function highlightTitleHTML(title, keywords) {
  const src = String(title ?? '');
  const kws = (keywords || []).filter((k) => typeof k === 'string' && k.length > 0);
  if (!kws.length) return esc(src);
  let re;
  try {
    re = new RegExp(kws.slice().sort((a, b) => b.length - a.length).map(escapeRe).join('|'), 'gi');
  } catch {
    return esc(src);
  }
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (!m[0]) { re.lastIndex += 1; continue; }
    out += esc(src.slice(last, m.index));
    out += `<mark class="kw-mark">${esc(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  out += esc(src.slice(last));
  return out;
}

function titleHasKeyword(title, keywords) {
  const t = String(title ?? '').toLowerCase();
  if (!t) return false;
  for (const k of keywords || []) {
    if (k && t.includes(k.toLowerCase())) return true;
  }
  return false;
}

function formatKst(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // 한국은 DST 없음 → UTC+9 고정
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCMonth() + 1}.${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} 갱신`;
}

/** 상대시간: 방금 갱신 / N분 전 갱신 / N시간 전 갱신 / N일 전 갱신 */
function relTime(iso) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금 갱신';
  if (min < 60) return `${min}분 전 갱신`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전 갱신`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전 갱신`;
  return formatKst(iso);
}

/** 게시글 시간 표기 정리: '5 시간 전'·'11:32'는 그대로, RFC/ISO 날짜 문자열은 상대시간으로 */
function formatItemTime(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/GMT|UTC|^[A-Za-z]{3},|^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const t = Date.parse(s);
    if (!Number.isNaN(t)) {
      const min = Math.floor(Math.max(0, Date.now() - t) / 60000);
      if (min < 1) return '방금 전';
      if (min < 60) return `${min}분 전`;
      const hr = Math.floor(min / 60);
      if (hr < 24) return `${hr}시간 전`;
      const day = Math.floor(hr / 24);
      if (day < 7) return `${day}일 전`;
      return formatKst(s).replace(/ 갱신$/, '');
    }
  }
  return s;
}

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

/* ─────────────────────────── 데이터 ─────────────────────────── */

function readCache() {
  const data = storageGet(FEED_CACHE_KEY, null);
  if (!data || !Array.isArray(data.items)) return null;
  const items = data.items.filter((it) => it && it.id && !it.sample);
  if (!items.length) return null;
  return { ...data, items };
}

function writeCache(data) {
  storageSet(FEED_CACHE_KEY, data);
}

function persistSeen() {
  storageSet(SEEN_KEY, [...state.seenIds].slice(-500));
}

/** 새 피드를 반영하고, 마지막 확인 시점 대비 새 글 id를 모읍니다. */
function applyFeed(data, stale) {
  state.feed = data;
  state.usingStale = !!stale;
  const ids = data.items.map((it) => it.id);
  if (!state.seenInitialized) {
    state.seenIds = new Set(ids);
    state.seenInitialized = true;
    persistSeen();
    return;
  }
  for (const id of ids) {
    if (!state.seenIds.has(id)) state.newIds.add(id);
  }
}

async function loadFeed() {
  if (state.loading) return { ok: false, busy: true };
  state.loading = true;
  try {
    const res = await fetch(`${FEED_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) throw new Error('feed.json 형식 오류');
    // 샘플/목업 항목은 출시 화면에 절대 노출하지 않는다
    const items = data.items.filter((it) => it && it.id && !it.sample);
    if (!items.length) throw new Error('표시할 수 있는 글이 없습니다');
    const clean = { ...data, items };
    applyFeed(clean, false);
    writeCache(clean);
    state.lastFetchAt = Date.now();
    return { ok: true };
  } catch (err) {
    console.warn('[오늘의탑] 피드 로드 실패', err);
    // 실제 수집 실패 시: 마지막 정상 목록 유지 + 조용한 '이전 목록 표시 중' 배지
    if (state.feed) {
      state.usingStale = true;
      return { ok: false, kept: true };
    }
    const cached = readCache();
    if (cached) {
      applyFeed(cached, true);
      return { ok: false, kept: true, cached: true };
    }
    return { ok: false, kept: false };
  } finally {
    state.loading = false;
  }
}

function siteList() {
  const sites = state.feed?.meta?.sites;
  return Array.isArray(sites) && sites.length ? sites : DEFAULT_SITES;
}

function enabledSiteIds() {
  const all = siteList().map((s) => s.id);
  if (!Array.isArray(state.enabled) || !state.enabled.length) return all;
  const set = new Set(state.enabled);
  const filtered = all.filter((id) => set.has(id));
  return filtered.length ? filtered : all;
}

function persistPrefs() {
  storageSet(PREFS_KEY, { hideSensitive: state.hideSensitive, sites: state.enabled ? enabledSiteIds() : null });
}

function isSensitive(it) {
  if (!it) return false;
  if (it.sensitive === true) return true;      // 수집기가 분류한 정치·민감·사고 플래그 (클리앙·보배드림)
  if (it.category === '정치') return true;
  return SENSITIVE_RE.test(it.title || '');
}

function isHotdeal(it) {
  return it.site === 'ppomppu' || DEAL_RE.test(it.title || '');
}

function tabMatch(it, tab) {
  if (tab === 'all') return true;
  if (tab === 'humor') return it.site !== 'ppomppu' && !DEAL_RE.test(it.title || '');
  if (tab === 'hotdeal') return isHotdeal(it);
  if (tab === 'saved') return true;
  return true;
}

/**
 * 전체 TOP 순서: 사이트별 1위 → 2위 → 3위 … 라운드로빈 인터리브
 */
function orderItems(items) {
  const siteIds = siteList().map((s) => s.id);
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.site)) groups.set(it.site, []);
    groups.get(it.site).push(it);
  }
  for (const g of groups.values()) g.sort((a, b) => (a.rank || 0) - (b.rank || 0));

  const orderedSites = [...siteIds.filter((id) => groups.has(id)), ...[...groups.keys()].filter((id) => !siteIds.includes(id))];
  const out = [];
  const max = Math.max(0, ...[...groups.values()].map((g) => g.length));
  for (let i = 0; i < max; i++) {
    for (const id of orderedSites) {
      const g = groups.get(id);
      if (g[i]) out.push(g[i]);
    }
  }
  return out;
}

function findItem(id) {
  if (state.saved.has(id)) return state.saved.get(id).item;
  return (state.feed?.items || []).find((it) => it.id === id) || null;
}

/* ─────────────────────────── 렌더 ─────────────────────────── */

function renderChips() {
  const prevLeft = el.siteChips.scrollLeft;
  const sites = siteList();
  const enabled = new Set(enabledSiteIds());
  const chips = [`<button class="chip${state.site === 'all' ? ' is-active' : ''}" type="button" data-site="all" aria-pressed="${state.site === 'all'}">전체</button>`];
  for (const s of sites) {
    if (!enabled.has(s.id)) continue;
    const active = state.site === s.id;
    const color = SITE_COLORS[s.id] || '#8B95A1';
    chips.push(`<button class="chip${active ? ' is-active' : ''}" type="button" data-site="${esc(s.id)}" aria-pressed="${active}"><i class="chip-dot" style="--c:${color}"></i>${esc(s.short || s.name)}</button>`);
  }
  el.siteChips.innerHTML = chips.join('');
  el.siteChips.scrollLeft = prevLeft;
}

function scrollActiveChip(smooth = true) {
  const active = el.siteChips.querySelector('.chip.is-active');
  if (!active) return;
  const max = Math.max(0, el.siteChips.scrollWidth - el.siteChips.clientWidth);
  const target = Math.max(0, Math.min(max, active.offsetLeft - (el.siteChips.clientWidth - active.offsetWidth) / 2));
  if (Math.abs(target - el.siteChips.scrollLeft) > 2) {
    el.siteChips.scrollTo({ left: target, behavior: smooth ? 'smooth' : 'auto' });
  }
}

function cardHTML(item, rank, saved) {
  const color = SITE_COLORS[item.site] || '#8B95A1';
  const tone = SITE_TONES[item.site] || { bg: '#EEF1F5', fg: '#374151' };
  const sites = siteList();
  const siteMeta = sites.find((s) => s.id === item.site);
  const short = item.short || siteMeta?.short || item.siteName || item.site;
  const isHero = rank === 1;
  const hot = (item.comments ?? 0) >= HOT_COMMENTS || (item.views ?? 0) >= HOT_VIEWS;
  /* v3.2 — 관심 키워드 강조 · 읽은 글 흐리게 */
  const kwHit = titleHasKeyword(item.title, state.hlKeywords);
  const isRead = state.readSet.has(item.id);
  const titleHTML = kwHit ? highlightTitleHTML(item.title, state.hlKeywords) : esc(item.title);

  const cat = item.category && item.category !== '핫딜' && item.category !== '인기' ? `<span class="cat">${esc(item.category)}</span>` : '';
  const popularTag = item.category === '인기' ? '<span class="cat">인기</span>' : '';
  const hotChip = hot ? `<span class="hot-chip" title="댓글 300+ 또는 조회 50,000+">${ICON.flameSm}HOT</span>` : '';

  /* v3.1 — N곳 동시 HOT 교차 급상승 배지 */
  let crossChip = '';
  const cross = item.crossHot && item.crossHot.count >= 2 ? item.crossHot : null;
  if (cross) {
    const names = (cross.sites || []).map((id) => { const m = sites.find((s) => s.id === id); return m?.short || m?.name || id; });
    const tip = `${names.join(' · ')} ${cross.count}곳에서 동시에 뜨는 키워드: ${cross.keyword}`;
    crossChip = `<span class="cross-chip" title="${esc(tip)}"><i class="cross-bolt" aria-hidden="true">⚡</i>${esc(cross.count)}곳 동시</span>`;
  }

  const siteBadge = `<span class="site-badge" style="--c:${color};--tbg:${tone.bg};--tfg:${tone.fg}"><i class="site-dot"></i>${esc(short)}</span>`;
  const actions = `<div class="card-actions">
      <button class="act-btn share-btn" type="button" data-action="share" aria-label="링크 공유" title="공유">${ICON.share}</button>
      <button class="act-btn bm-btn${saved ? ' is-saved' : ''}" type="button" data-action="bookmark" aria-label="${saved ? '저장 취소' : '저장함에 저장'}" aria-pressed="${saved}">${saved ? ICON.bookmarkFill : ICON.bookmark}</button>
    </div>`;

  const metas = [];
  if (isRead) metas.push('<span class="read-tag" title="읽은 글">읽음</span>');
  const hotCls = hot ? ' hot' : '';
  if (item.comments != null) metas.push(`<span class="meta${hotCls}" title="댓글">${ICON.comment}${fmt(item.comments)}</span>`);
  if (item.views != null) metas.push(`<span class="meta${hotCls}" title="조회">${ICON.eye}${fmt(item.views)}</span>`);
  if (item.votes != null) metas.push(`<span class="meta" title="추천">${ICON.thumb}${fmt(item.votes)}</span>`);
  if (item.time) metas.push(`<span class="meta time">${esc(formatItemTime(item.time))}</span>`);

  const hit = `<a class="card-hit" href="${esc(item.url || '#')}" target="_blank" rel="noopener noreferrer" data-action="open" aria-label="${esc(item.title)} 원문 열기"></a>`;

  /* 1위 — 딥 차콜→로열블루 다크 히어로 카드 (v3: 20%+ 압축) */
  if (isHero) {
    return `<article class="card hero${saved ? ' is-saved' : ''}${kwHit ? ' has-kw' : ''}${isRead ? ' is-read' : ''}" data-id="${esc(item.id)}">
    ${hit}
    <div class="hero-top">
      <span class="hero-rank" aria-label="1위">1</span>
      <span class="hero-live"><i class="live-pip" aria-hidden="true"></i>지금 1위</span>
      ${siteBadge}
      ${hotChip}
      ${popularTag}${cat}
      ${crossChip}
      ${actions}
    </div>
    <h2 class="card-title">${titleHTML}</h2>
    <div class="card-meta">${metas.join('')}</div>
  </article>`;
  }

  /* 2위 이하 — 좌측 에디토리얼 순위 컬럼 + 본문 */
  let rankCol = '';
  let cls = '';
  if (rank != null) {
    const rCls = rank === 2 ? ' r2' : rank === 3 ? ' r3' : '';
    rankCol = `<div class="rank-col"><span class="rank${rCls}" aria-label="${rank}위">${rank}</span></div>`;
    if (rank === 2) cls = ' accent-2';
    if (rank === 3) cls = ' accent-3';
  } else {
    cls = ' no-rank';
  }

  return `<article class="card${cls}${saved ? ' is-saved' : ''}${kwHit ? ' has-kw' : ''}${isRead ? ' is-read' : ''}" data-id="${esc(item.id)}">
    ${hit}
    ${rankCol}
    <div class="card-body">
      <div class="card-top">
        ${siteBadge}
        ${crossChip}
        ${hotChip}
        ${popularTag}${cat}
        ${actions}
      </div>
      <h2 class="card-title">${titleHTML}</h2>
      <div class="card-meta">${metas.join('')}</div>
    </div>
  </article>`;
}

function adNativeHTML() {
  return `<div class="ad-native" data-ad-slot="native-feed" role="complementary" aria-label="광고">
    <span class="ad-chip">AD</span>
    <span class="ad-label">광고</span>
  </div>`;
}

const NOTICE_HTML = '<footer class="notice">본 서비스는 제목과 원문 링크만 모아 제공하며, 저작권은 각 원작자와 커뮤니티에 있습니다.</footer>';

/** v3.1 — 현재 목록에 보이는 '지금 동시 화제' 칩 줄 (교차 키워드가 없으면 빈 문자열) */
function trendRowHTML(items) {
  const map = new Map();
  for (const it of items) {
    const c = it && it.crossHot;
    if (!c || c.count < 2 || !c.keyword) continue;
    const e = map.get(c.keyword) || { keyword: c.keyword, count: c.count, posts: 0 };
    e.posts += 1;
    if (c.count > e.count) e.count = c.count;
    map.set(c.keyword, e);
  }
  const topics = [...map.values()]
    .sort((a, b) => b.count - a.count || b.posts - a.posts || a.keyword.localeCompare(b.keyword))
    .slice(0, 8);
  if (!topics.length) return '';
  const chips = topics.map((t) => `<span class="trend-chip" title="${esc(t.keyword)} · ${t.count}곳 동시 · 글 ${t.posts}건"><b>${esc(t.keyword)}</b><em>${t.count}곳</em></span>`).join('');
  return `<section class="trend-row" aria-label="지금 동시 화제">
    <span class="trend-label"><i class="trend-bolt" aria-hidden="true">⚡</i>지금 동시 화제</span>
    <div class="trend-chips">${chips}</div>
  </section>`;
}

function emptyHTML(tab) {
  if (tab === 'saved') {
    return `<div class="empty">${ICON.emptyBookmark}<strong>아직 저장한 글이 없어요</strong><span>카드 오른쪽 북마크 아이콘을 누르면<br>이곳에 차곡차곡 모여요.</span></div>${NOTICE_HTML}`;
  }
  const hint = state.hideSensitive
    ? '정치·민감 글 숨기기를 끄거나 다른 커뮤니티 칩을 골라 보세요.'
    : '아래로 당기거나 새로고침 버튼을 눌러 보세요.';
  return `<div class="empty">${ICON.emptyFeed}<strong>표시할 글이 없어요</strong><span>${hint}</span></div>${NOTICE_HTML}`;
}

function renderFeed(items, tab) {
  if (!items.length) {
    el.feed.innerHTML = emptyHTML(tab);
    return;
  }
  const html = [];
  if (tab !== 'saved') {
    const trend = trendRowHTML(items);
    if (trend) html.push(trend);
  }
  let shown = 0;
  for (const item of items) {
    const ranked = tab !== 'saved';
    if (ranked) shown += 1;
    const rank = ranked ? shown : null;
    html.push(cardHTML(item, rank, state.saved.has(item.id)));
    if (ranked && shown === 6) html.push(adNativeHTML()); // 피드 중간 네이티브 광고 자리 (6번째 뒤)
  }
  html.push(NOTICE_HTML);
  el.feed.innerHTML = html.join('');
}

function renderTabs() {
  for (const btn of el.tabbar.querySelectorAll('.tab')) {
    const active = btn.dataset.tab === state.tab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
}

function renderSavedBadge() {
  const n = state.saved.size;
  el.savedBadge.hidden = n === 0;
  el.savedBadge.textContent = n > 99 ? '99+' : String(n);
}

function renderUpdatedAt() {
  const iso = state.feed?.meta?.updatedAt;
  if (!iso) {
    el.updatedAt.textContent = state.feed ? '갱신 시각 없음' : '불러오는 중…';
    el.updatedAt.removeAttribute('title');
    return;
  }
  el.updatedAt.textContent = relTime(iso);
  el.updatedAt.title = formatKst(iso);
}

function updateNewPill() {
  const n = state.newIds.size;
  const show = n > 0;
  el.newPostText.textContent = `새 글 ${n}개`;
  el.newPostBtn.classList.toggle('show', show);
  el.newPostBtn.tabIndex = show ? 0 : -1;
  el.newPostBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
  if (show) {
    const top = Math.round(el.header.getBoundingClientRect().bottom + 10);
    el.newPostBtn.style.top = `${top}px`;
  }
}

function render() {
  const data = state.feed;
  if (!data) return;
  const items = data.items || [];

  const enabled = new Set(enabledSiteIds());
  if (state.site !== 'all' && !enabled.has(state.site)) state.site = 'all';

  el.totalCount.textContent = `${items.length}건`;
  renderUpdatedAt();
  el.staleBadge.hidden = !(state.usingStale || items.some((it) => it.stale));

  renderChips();
  renderTabs();
  renderSavedBadge();

  let list;
  let hiddenCount = 0;
  if (state.tab === 'saved') {
    list = [...state.saved.values()].sort((a, b) => b.savedAt - a.savedAt).map((s) => s.item);
    el.filterCount.textContent = `저장 ${list.length}건`;
  } else {
    let scope = items.filter((it) => enabled.has(it.site) && tabMatch(it, state.tab));
    if (state.site !== 'all') scope = scope.filter((it) => it.site === state.site);
    const before = scope.length;
    // v3.2 — 차단 키워드에 걸린 글은 순위 매기기 전에 빼고 피드에서 숨긴다
    const audible = state.muteKeywords.length ? scope.filter((it) => !titleHasKeyword(it.title, state.muteKeywords)) : scope;
    const pre = orderItems(audible);
    list = state.hideSensitive ? pre.filter((it) => !isSensitive(it)) : pre;
    hiddenCount = before - list.length;
    el.filterCount.textContent = `표시 ${list.length}${hiddenCount ? ` · 숨김 ${hiddenCount}` : ''}`;
  }
  el.clearSavedBtn.hidden = !(state.tab === 'saved' && state.saved.size > 0);

  renderFeed(list, state.tab);
  scrollActiveChip();
  updateNewPill();
}

function renderLoadError() {
  el.feed.innerHTML = `<div class="empty">${ICON.emptyFeed}<strong>피드를 불러오지 못했어요</strong><span>잠시 후 아래로 당기거나<br>새로고침 버튼을 눌러 주세요.</span></div>`;
  el.totalCount.textContent = '—';
  el.updatedAt.textContent = '불러오기 실패';
}

/* ─────────────────────────── 동작 ─────────────────────────── */

function openExternal(url) {
  const capBrowser = window.Capacitor?.Plugins?.Browser;
  if (capBrowser?.open) {
    capBrowser.open({ url, presentationStyle: 'fullscreen' });
    return true;
  }
  return false;
}

function toggleBookmark(id) {
  if (!state.feed) return;
  if (state.saved.has(id)) {
    state.saved.delete(id);
    toast('저장함에서 뺐어요');
  } else {
    const item = findItem(id);
    if (!item) return;
    state.saved.set(id, { item, savedAt: Date.now() });
    toast('저장함에 담았어요');
  }
  haptic(10);
  storageSet(SAVED_KEY, [...state.saved.values()]);
  render();
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 클립보드 API 실패 시 폴백 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

async function shareItem(id) {
  const item = findItem(id);
  if (!item) return;
  const url = item.url || location.href;
  haptic(10);
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: item.title, text: `[오늘의탑] ${item.title}`, url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const ok = await copyText(url);
  toast(ok ? '링크 복사했어요' : '링크를 복사하지 못했어요');
}

function acknowledgeNew(silent = false) {
  if (!state.newIds.size) return;
  const n = state.newIds.size;
  state.newIds.clear();
  if (state.feed) {
    state.seenIds = new Set(state.feed.items.map((it) => it.id));
    state.seenInitialized = true;
    persistSeen();
  }
  updateNewPill();
  if (!silent) toast(`새 글 ${n}개를 확인했어요`);
}

/* ─────────────────────────── v3.2 사용성 4종 ─────────────────────────── */

/* 3) 이어보기 — 탭/커뮤니티 칩별 스크롤 위치 */
function viewKey() {
  return `${state.tab}|${state.site}`;
}

function saveScroll() {
  state.scrollMem.set(viewKey(), Math.max(0, Math.round(window.scrollY || 0)));
}

function restoreScroll() {
  const y = state.scrollMem.get(viewKey()) || 0;
  window.scrollTo(0, y);
}

/** 데이터만 바뀔 때(자동 재조회 등) 보던 위치를 그대로 유지하며 다시 그린다 */
function renderPreservingScroll() {
  const y = window.scrollY || 0;
  render();
  if (Math.abs((window.scrollY || 0) - y) > 1) window.scrollTo(0, y);
}

/* 4) 글씨 크기 3단계 (작게 · 보통 · 크게) */
function applyFontScale(scale, { persist = true } = {}) {
  const s = FONT_SCALES.includes(scale) ? scale : FONT_DEFAULT;
  state.fontScale = s;
  document.documentElement.dataset.font = s;
  if (persist) storageSet(FONT_KEY, s);
  renderFontSeg();
}

function renderFontSeg() {
  if (!el.fontSeg) return;
  for (const btn of el.fontSeg.querySelectorAll('[data-font-opt]')) {
    const on = btn.dataset.fontOpt === state.fontScale;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-on', on);
  }
}

/* 1) 관심·차단 키워드 */
function listForKind(kind) {
  return kind === 'highlight' ? state.hlKeywords : state.muteKeywords;
}

function persistKeywords(kind) {
  storageSet(kind === 'highlight' ? KW_HIGHLIGHT_KEY : KW_MUTE_KEY, listForKind(kind));
}

function renderKeywordChips(kind = 'both') {
  const kinds = kind === 'both' ? ['highlight', 'mute'] : [kind];
  for (const k of kinds) {
    const wrap = k === 'highlight' ? el.kwHighlightChips : el.kwMuteChips;
    if (!wrap) continue;
    const list = listForKind(k);
    if (!list.length) {
      wrap.innerHTML = `<span class="kw-empty">${k === 'highlight' ? '제목에 이 단어가 있으면 옅은 노랑으로 강조해요' : '제목에 이 단어가 있으면 피드에서 숨겨요'}</span>`;
      continue;
    }
    wrap.innerHTML = list.map((kw, i) => `<span class="kw-chip kw-chip-${k}" data-kw="${esc(kw)}"><span class="kw-text">${esc(kw)}</span><button type="button" class="kw-x" data-kw-kind="${k}" data-kw-idx="${i}" aria-label="${esc(kw)} 삭제" title="삭제">×</button></span>`).join('');
  }
}

function parseKeywordInput(raw) {
  return String(raw ?? '').split(/[,\n，]/).map((s) => s.trim()).filter(Boolean);
}

function addKeywords(kind, raw) {
  const list = listForKind(kind);
  const cap = kind === 'highlight' ? KW_HIGHLIGHT_MAX : KW_MUTE_MAX;
  const label = kind === 'highlight' ? '관심 키워드' : '차단 키워드';
  const parts = parseKeywordInput(raw);
  if (!parts.length) return 0;
  let added = 0;
  let overflow = false;
  for (const p of parts) {
    const k = p.slice(0, 40);
    if (!k) continue;
    if (list.some((x) => x.toLowerCase() === k.toLowerCase())) continue;
    if (list.length >= cap) { overflow = true; continue; }
    list.push(k);
    added += 1;
  }
  if (added) {
    persistKeywords(kind);
    renderKeywordChips(kind);
    renderPreservingScroll();
    haptic(8);
  }
  if (overflow && !added) toast(`${label}는 최대 ${cap}개까지 담을 수 있어요`);
  else if (overflow) toast(`${added}개 추가 · ${label}는 최대 ${cap}개까지 예요`);
  else if (added) toast(`${label} ${added}개를 추가했어요`);
  return added;
}

function removeKeyword(kind, idx) {
  const list = listForKind(kind);
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
  list.splice(idx, 1);
  persistKeywords(kind);
  renderKeywordChips(kind);
  renderPreservingScroll();
  haptic(8);
  toast('키워드를 삭제했어요');
}

function bindKeywordInput(input, addBtn, kind) {
  if (!input) return;
  input.addEventListener('input', () => {
    if (input.isComposing) return;
    const v = input.value;
    if (/[,\n，]/.test(v)) {
      const tail = v.replace(/[,\n，]+$/, '');
      if (tail.trim()) addKeywords(kind, tail);
      input.value = '';
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    addKeywords(kind, v);
    input.value = '';
  });
  addBtn?.addEventListener('click', () => {
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    addKeywords(kind, v);
    input.value = '';
    input.focus();
  });
}

/* 2) 읽은 글 흐리게 */
function persistRead() {
  storageSet(READ_KEY, state.readOrder);
  renderReadCount();
}

function markRead(id) {
  if (!id) return;
  if (state.readSet.has(id)) {
    const at = state.readOrder.indexOf(id);
    if (at >= 0) state.readOrder.splice(at, 1);
  }
  state.readSet.add(id);
  state.readOrder.push(id);
  if (state.readOrder.length > READ_MAX) {
    const drop = state.readOrder.splice(0, state.readOrder.length - READ_MAX);
    for (const old of drop) state.readSet.delete(old);
  }
  persistRead();
  paintReadCard(id);
}

/** 화면을 통째로 다시 그리지 않고 해당 카드만 읽음 톤으로 바꿔 링크 이동을 방해하지 않는다 */
function paintReadCard(id) {
  if (!el.feed) return;
  for (const card of el.feed.querySelectorAll('.card')) {
    if (card.dataset.id !== id) continue;
    card.classList.add('is-read');
    const meta = card.querySelector('.card-meta');
    if (meta && !meta.querySelector('.read-tag')) {
      const tag = document.createElement('span');
      tag.className = 'read-tag';
      tag.title = '읽은 글';
      tag.textContent = '읽음';
      meta.prepend(tag);
    }
  }
}

function resetReadHistory() {
  state.readOrder = [];
  state.readSet = new Set();
  storageSet(READ_KEY, []);
  for (const card of el.feed?.querySelectorAll('.card.is-read') || []) {
    card.classList.remove('is-read');
    card.querySelector('.read-tag')?.remove();
  }
  renderReadCount();
  render();
  haptic(8);
  toast('읽음 기록을 초기화했어요');
}

function renderReadCount() {
  if (el.readCount) el.readCount.textContent = state.readOrder.length ? `읽은 글 ${state.readOrder.length}개` : '읽은 글이 없어요';
  if (el.readResetBtn) el.readResetBtn.disabled = state.readOrder.length === 0;
}

function setTab(tab) {
  if (state.tab === tab) return;
  saveScroll();
  state.tab = tab;
  if (tab === 'saved') state.site = 'all';
  haptic(10);
  render();
  restoreScroll();
}

function setSite(site) {
  if (state.site === site) return;
  saveScroll();
  state.site = site;
  render();
  restoreScroll();
}

/* ─────────────────────────── 좌우 스와이프로 커뮤니티 칩 이동 (v3.1) ─────────────────────────── */

/** dir = +1 이면 다음(오른쪽) 칩, -1 이면 이전(왼쪽) 칩 */
function swipeSite(dir) {
  if (state.tab === 'saved') return;
  const order = ['all', ...enabledSiteIds()];
  const idx = order.indexOf(state.site);
  const next = order[idx + dir];
  if (next == null || next === state.site) return; // 끝 칩에서는 변화 없음
  saveScroll();
  state.site = next;
  haptic(8);
  render();
  animateFeedSlide(dir);
  state.suppressClickUntil = Date.now() + 400; // 스와이프 직후 카드 링크 클릭이 튀지 않게 잠깐 막는다
  restoreScroll();
}

function animateFeedSlide(dir) {
  if (!el.feed) return;
  el.feed.classList.remove('slide-next', 'slide-prev');
  void el.feed.offsetWidth; // 애니메이션 재재생용 리플로우
  el.feed.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
  clearTimeout(state.slideTimer);
  state.slideTimer = setTimeout(() => el.feed.classList.remove('slide-next', 'slide-prev'), 280);
}

function bindSwipeNavigation() {
  const EXCLUDE = 'button, a:not(.card-hit), input, label, select, textarea, .header, .dock, .chips-wrap, .trend-row, .sheet-backdrop, .sheet, #onboarding, .toast, .new-pill, .ptr';
  let startX = null;
  let startY = null;
  let tracking = false;
  let decided = null; // 'h' 가로 스와이프 | 'v' 세로 스크롤
  let startedAt = 0;

  const reset = () => { startX = startY = null; tracking = false; decided = null; swipeNav.locked = false; };

  document.addEventListener('touchstart', (e) => {
    swipeNav.locked = false;
    tracking = false;
    decided = null;
    startX = startY = null;
    if (state.onboardingOpen || state.loading || state.tab === 'saved') return;
    if (e.touches.length !== 1) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target || target.closest(EXCLUDE)) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    startedAt = Date.now();
    tracking = true;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!tracking || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (!decided) {
      if (ax < 10 && ay < 10) return; // 미세한 손떨림 무시
      if (ax >= ay * 1.25) { decided = 'h'; swipeNav.locked = true; }
      else { decided = 'v'; tracking = false; return; } // 세로 스크롤·당겨서 새로고침에 양보
    }
    if (decided === 'h' && e.cancelable) e.preventDefault(); // 가로 스와이프 중 세로 스크롤 방지
  }, { passive: false });

  const finish = (e) => {
    if (!tracking || decided !== 'h') { reset(); return; }
    const t = e.changedTouches && e.changedTouches[0];
    if (t) {
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const dt = Date.now() - startedAt;
      if (Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.5 && dt < 1200) {
        swipeSite(dx < 0 ? 1 : -1);
      }
    }
    reset();
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
}

async function refresh() {
  if (state.loading) return;
  el.refreshBtn.classList.add('spinning');
  el.refreshBtn.disabled = true;
  const res = await loadFeed();
  if (res.ok || res.kept) renderPreservingScroll();
  if (res.ok) toast('최신 피드로 새로고침했어요');
  else if (res.kept) toast('이전 목록을 표시하고 있어요');
  else toast('피드를 불러오지 못했어요');
  setTimeout(() => {
    el.refreshBtn.classList.remove('spinning');
    el.refreshBtn.disabled = false;
  }, 350);
}

/** 앱 복귀·탭 전환 시 조용한 자동 재조회 (15초 쓰로틀) */
async function autoRefresh() {
  if (state.loading || !state.feed) return;
  if (Date.now() - state.lastFetchAt < 15000) return;
  const res = await loadFeed();
  if (res.ok || res.kept) renderPreservingScroll();
  restoreScroll();
}

/* ─────────────────────────── 온보딩 / 설정 시트 ─────────────────────────── */

function renderOnbSites() {
  const all = siteList();
  el.onbSites.innerHTML = all.map((s) => {
    const on = state.onbSelected.has(s.id);
    const color = SITE_COLORS[s.id] || '#8B95A1';
    return `<button class="onb-site" type="button" data-onb-site="${esc(s.id)}" aria-pressed="${on}">
      <i class="onb-dot" style="--c:${color}"></i>
      <span class="onb-name">${esc(s.name)}</span>
      <span class="onb-check" aria-hidden="true">${ICON.check}</span>
    </button>`;
  }).join('');
}

function openOnboarding(mode = 'first') {
  const isFirst = mode !== 'settings';
  const fresh = mode === 'first';
  state.onboardingMode = mode;
  state.onboardingOpen = true;

  const all = siteList().map((s) => s.id);
  state.onbSelected = new Set(fresh ? all : enabledSiteIds());
  el.onbHideSensitive.checked = fresh ? true : state.hideSensitive;

  el.onbTitle.textContent = isFirst ? '보고 싶은 커뮤니티를 골라 주세요' : '설정';
  el.onbDesc.innerHTML = isFirst
    ? '8곳의 오늘 인기글을 한 화면에 모아 보여 드려요.<br>관심 있는 곳만 골라도 돼요.'
    : '글씨 크기, 관심·차단 키워드, 관심 커뮤니티와 정치·민감 글 숨기기를 바꿀 수 있어요.';
  el.onbStart.textContent = isFirst ? '오늘의탑 시작하기' : '저장하고 닫기';
  el.onbSkip.hidden = !isFirst;
  el.onbSkip.textContent = mode === 'test' ? '닫기' : '기본 설정으로 시작';
  el.onbHint.hidden = true;

  /* v3.2 — 글씨 크기·키워드·읽음 초기화는 설정 시트에서만, 커뮤니티 선택 위에 보여 준다 */
  if (el.setExtras) {
    el.setExtras.hidden = isFirst;
    if (!isFirst && el.onbSites && el.setExtras.parentNode === el.onbSheet && el.setExtras.nextElementSibling !== el.onbSites) {
      el.onbSheet.insertBefore(el.setExtras, el.onbSites);
    }
    if (!isFirst) {
      el.kwHighlightInput.value = '';
      el.kwMuteInput.value = '';
      renderKeywordChips();
      renderFontSeg();
      renderReadCount();
    }
  }
  renderOnbSites();

  if (!isFirst) el.onbSheet.scrollTop = 0;

  el.onboarding.hidden = false;
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => {
    el.onboarding.classList.add('is-open');
    el.onbSheet.focus({ preventScroll: true });
  });
}

function closeOnboarding() {
  state.onboardingOpen = false;
  el.onboarding.classList.remove('is-open');
  document.body.classList.remove('sheet-open');
  setTimeout(() => {
    if (!state.onboardingOpen) el.onboarding.hidden = true;
  }, 240);
}

function applyOnboarding({ skip = false } = {}) {
  const allIds = siteList().map((s) => s.id);
  let ids;
  if (skip) {
    if (state.onboardingMode === 'test') {
      closeOnboarding();
      return;
    }
    ids = allIds;
    state.hideSensitive = true;
    el.onbHideSensitive.checked = true;
  } else {
    ids = allIds.filter((id) => state.onbSelected.has(id));
    if (!ids.length) {
      el.onbHint.hidden = false;
      return;
    }
    state.hideSensitive = el.onbHideSensitive.checked;
  }

  state.enabled = ids.length === allIds.length ? null : ids;
  el.hideSensitive.checked = state.hideSensitive;
  if (state.site !== 'all' && !enabledSiteIds().includes(state.site)) state.site = 'all';
  persistPrefs();
  storageSet(ONBOARD_KEY, { done: true, at: Date.now() });
  state.onboarded = true;

  const wasSettings = state.onboardingMode === 'settings';
  closeOnboarding();
  render();
  haptic(10);
  toast(wasSettings ? '설정을 저장했어요' : '오늘의탑을 시작해요');
}

/* ─────────────────────────── 당겨서 새로고침 ─────────────────────────── */

function bindPullToRefresh() {
  const THRESHOLD = 60; // 표시 이동 거리(px) — 손가락 이동 약 120px
  const MAX = 92;
  let startY = null;
  let dist = 0;
  let pulling = false;

  const positionPtr = () => {
    const top = Math.round(el.header.getBoundingClientRect().bottom + 8);
    el.ptr.style.top = `${top}px`;
  };

  const paint = (d) => {
    el.ptr.classList.add('show');
    el.ptr.classList.toggle('ready', d >= THRESHOLD);
    el.ptr.classList.remove('loading');
    el.ptrText.textContent = d >= THRESHOLD ? '놓아서 새로고침' : '당겨서 새로고침';
    const shift = Math.min(d * 0.5, 34);
    el.feed.style.transform = shift ? `translateY(${shift}px)` : '';
  };

  const reset = () => {
    startY = null;
    dist = 0;
    pulling = false;
    el.ptr.classList.remove('show', 'ready', 'loading');
    el.feed.style.transition = 'transform .2s ease';
    el.feed.style.transform = '';
    setTimeout(() => { el.feed.style.transition = ''; }, 220);
  };

  document.addEventListener('touchstart', (e) => {
    if (state.onboardingOpen || state.loading || e.touches.length !== 1) { startY = null; return; }
    if (swipeNav.locked || window.scrollY > 0) { startY = null; return; }
    startY = e.touches[0].clientY;
    dist = 0;
    pulling = false;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (swipeNav.locked) { if (pulling) reset(); return; } // 가로 스와이프에 양보
    if (startY == null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0) {
      if (!pulling) startY = null;
      return;
    }
    if (window.scrollY > 0) { reset(); return; }
    pulling = true;
    dist = Math.min(MAX, dy * 0.5);
    if (e.cancelable) e.preventDefault();
    el.feed.style.transition = 'none';
    positionPtr();
    paint(dist);
  }, { passive: false });

  const finish = async () => {
    if (startY == null) return;
    const ready = pulling && dist >= THRESHOLD;
    if (!ready) { reset(); return; }
    startY = null;
    pulling = false;
    dist = 0;
    haptic(10);
    el.ptr.classList.add('show', 'loading');
    el.ptr.classList.remove('ready');
    el.ptrText.textContent = '새로고침 중…';
    el.feed.style.transition = 'transform .2s ease';
    el.feed.style.transform = 'translateY(20px)';
    await refresh();
    setTimeout(reset, 220);
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
}

/* ─────────────────────────── 초기화 ─────────────────────────── */

function bindEvents() {
  el.tabbar.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (btn) setTab(btn.dataset.tab);
  });

  el.siteChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) setSite(chip.dataset.site);
  });

  el.openSavedBtn.addEventListener('click', () => setTab('saved'));
  el.refreshBtn.addEventListener('click', () => { haptic(10); refresh(); });
  el.settingsBtn.addEventListener('click', () => openOnboarding('settings'));

  el.hideSensitive.addEventListener('change', () => {
    state.hideSensitive = el.hideSensitive.checked;
    persistPrefs();
    render();
  });

  el.clearSavedBtn.addEventListener('click', () => {
    if (!state.saved.size) return;
    if (!window.confirm(`저장한 글 ${state.saved.size}개를 모두 삭제할까요?`)) return;
    state.saved.clear();
    storageSet(SAVED_KEY, []);
    haptic(10);
    render();
    toast('저장함을 비웠어요');
  });

  el.newPostBtn.addEventListener('click', () => {
    haptic(10);
    acknowledgeNew(false);
    state.scrollMem.set(viewKey(), 0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el.feed.addEventListener('click', (e) => {
    if (Date.now() < (state.suppressClickUntil || 0)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const bm = e.target.closest('[data-action="bookmark"]');
    if (bm) {
      e.preventDefault();
      const card = bm.closest('.card');
      if (card) toggleBookmark(card.dataset.id);
      return;
    }
    const share = e.target.closest('[data-action="share"]');
    if (share) {
      e.preventDefault();
      const card = share.closest('.card');
      if (card) shareItem(card.dataset.id);
      return;
    }
    const openHit = e.target.closest('[data-action="open"]');
    if (openHit) {
      const card = openHit.closest('.card');
      if (card && card.dataset.id) markRead(card.dataset.id);
      const href = openHit.getAttribute('href');
      if (href && href !== '#' && openExternal(href)) e.preventDefault();
    }
  });

  /* ── v3.2 설정 시트: 글씨 크기 · 키워드 · 읽음 초기화 ── */
  el.fontSeg?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-font-opt]');
    if (!btn) return;
    applyFontScale(btn.dataset.fontOpt);
    haptic(5);
  });
  bindKeywordInput(el.kwHighlightInput, el.kwHighlightAdd, 'highlight');
  bindKeywordInput(el.kwMuteInput, el.kwMuteAdd, 'mute');
  for (const wrap of [el.kwHighlightChips, el.kwMuteChips]) {
    wrap?.addEventListener('click', (e) => {
      const x = e.target.closest('.kw-x');
      if (!x) return;
      removeKeyword(x.dataset.kwKind, Number(x.dataset.kwIdx));
    });
  }
  el.readResetBtn?.addEventListener('click', resetReadHistory);

  // 창을 떠닐 때 보던 위치를 기억 → 돌아오면 그 자리 그대로 (이어보기)
  window.addEventListener('scroll', () => {
    if (state.leaving) return;
    state.scrollMem.set(viewKey(), Math.max(0, Math.round(window.scrollY || 0)));
  }, { passive: true });

  // 온보딩 / 설정 시트
  el.onbSites.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-onb-site]');
    if (!btn) return;
    const id = btn.dataset.onbSite;
    if (state.onbSelected.has(id)) state.onbSelected.delete(id);
    else state.onbSelected.add(id);
    btn.setAttribute('aria-pressed', state.onbSelected.has(id) ? 'true' : 'false');
    if (state.onbSelected.size) el.onbHint.hidden = true;
    haptic(5);
  });
  el.onbStart.addEventListener('click', () => applyOnboarding());
  el.onbSkip.addEventListener('click', () => applyOnboarding({ skip: true }));
  el.onboarding.addEventListener('click', (e) => {
    if (e.target !== el.onboarding) return;
    if (state.onboardingMode === 'settings') closeOnboarding();
    else if (state.onboardingMode === 'test') closeOnboarding();
    else applyOnboarding({ skip: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.onboardingOpen) {
      if (state.onboardingMode === 'first') applyOnboarding({ skip: true });
      else closeOnboarding();
    }
  });

  window.addEventListener('resize', () => { if (state.newIds.size) updateNewPill(); });

  // 앱 복귀 / 화면 전환 시 자동 재조회, 백그라운드 진입 시 확인 처리
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      autoRefresh();
      restoreScroll();
      state.leaving = false;
    } else {
      state.leaving = true;
      saveScroll();
      acknowledgeNew(true);
    }
  });
  window.addEventListener('pagehide', () => {
    state.leaving = true;
    saveScroll();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted || state.leaving) {
      autoRefresh();
      restoreScroll();
      state.leaving = false;
    }
  });
  try {
    window.Capacitor?.Plugins?.App?.addListener?.('appStateChange', ({ isActive }) => {
      if (isActive) {
        autoRefresh();
        restoreScroll();
        state.leaving = false;
      } else {
        state.leaving = true;
        saveScroll();
        acknowledgeNew(true);
      }
    });
  } catch { /* 웹에서는 Capacitor App 플러그인 없음 */ }
}

async function init() {
  for (const id of [
    'header', 'feed', 'tabbar', 'siteChips', 'updatedAt', 'totalCount', 'staleBadge', 'filterCount',
    'refreshBtn', 'openSavedBtn', 'settingsBtn', 'savedBadge', 'hideSensitive', 'clearSavedBtn', 'toast',
    'newPostBtn', 'newPostText', 'ptr', 'ptrText',
    'onboarding', 'onbSheet', 'onbTitle', 'onbDesc', 'onbSites', 'onbHideSensitive', 'onbHint', 'onbStart', 'onbSkip',
    'setExtras', 'fontSeg', 'kwHighlightInput', 'kwHighlightAdd', 'kwHighlightChips',
    'kwMuteInput', 'kwMuteAdd', 'kwMuteChips', 'readResetBtn', 'readCount',
  ]) {
    el[id] = $(id);
  }

  // 저장함 복원
  const savedRaw = storageGet(SAVED_KEY, []);
  if (Array.isArray(savedRaw)) {
    for (const s of savedRaw) if (s && s.item && s.item.id) state.saved.set(s.item.id, s);
  }

  // 설정 복원
  const prefs = storageGet(PREFS_KEY, {});
  if (typeof prefs?.hideSensitive === 'boolean') state.hideSensitive = prefs.hideSensitive;
  if (Array.isArray(prefs?.sites) && prefs.sites.length) {
    const known = new Set(siteList().map((s) => s.id));
    const picked = prefs.sites.filter((id) => known.has(id));
    // v3.0에서 기본 전체(6곳)로 저장해 둔 사람은 v3.1의 8곳 전체로 이어서 보여 준다
    const wasLegacyAll = LEGACY_ALL_SITES.every((id) => picked.includes(id));
    state.enabled = wasLegacyAll ? null : (picked.length ? picked : null);
  }
  el.hideSensitive.checked = state.hideSensitive;

  // 마지막 확인 시점(본 적 있는 글 id) 복원
  const seenRaw = storageGet(SEEN_KEY, null);
  if (Array.isArray(seenRaw) && seenRaw.length) {
    state.seenIds = new Set(seenRaw);
    state.seenInitialized = true;
  }

  // v3.2 설정 복원: 글씨 크기 · 관심/차단 키워드 · 읽은 글
  applyFontScale(storageGet(FONT_KEY, FONT_DEFAULT), { persist: false });
  const hlRaw = storageGet(KW_HIGHLIGHT_KEY, []);
  const muteRaw = storageGet(KW_MUTE_KEY, []);
  state.hlKeywords = sanitizeKeywords(hlRaw, KW_HIGHLIGHT_MAX);
  state.muteKeywords = sanitizeKeywords(muteRaw, KW_MUTE_MAX);
  if (JSON.stringify(hlRaw) !== JSON.stringify(state.hlKeywords)) storageSet(KW_HIGHLIGHT_KEY, state.hlKeywords);
  if (JSON.stringify(muteRaw) !== JSON.stringify(state.muteKeywords)) storageSet(KW_MUTE_KEY, state.muteKeywords);
  const readRaw = storageGet(READ_KEY, []);
  if (Array.isArray(readRaw)) {
    state.readOrder = readRaw.filter((x) => typeof x === 'string' && x).slice(-READ_MAX);
    state.readSet = new Set(state.readOrder);
  }

  const onboarded = !!storageGet(ONBOARD_KEY, null);
  state.onboarded = onboarded;

  // 커뮤니티 칩은 피드 로드 전에도 바로 그려 두기
  renderChips();
  bindEvents();
  bindSwipeNavigation();
  bindPullToRefresh();
  state.tickTimer = setInterval(renderUpdatedAt, 60000);

  const res = await loadFeed();
  if (res.ok || res.kept) render();
  else renderLoadError();

  const query = new URLSearchParams(location.search).get('onboarding');
  if (query === '1') openOnboarding('test');
  else if (!onboarded) openOnboarding('first');
}

document.addEventListener('DOMContentLoaded', init);
