/* ============================================================
   오늘의탑 — 앱 로직 (순수 ES 모듈, 의존성 없음)
   - feed.json 로드 → 탭(전체/유머·썰/핫딜/저장함) · 커뮤니티 칩 · 정치·민감 숨기기
   - 북마크는 localStorage, 원문은 외부 브라우저로 열기 (Capacitor Browser 대응)
   - 광고 자리(네이티브 6번째 뒤 / 하단 배너)는 출시 시 AdMob으로 교체할 placeholder
   ============================================================ */

const FEED_URL = './data/feed.json';
const SAVED_KEY = 'oneultop.saved.v1';
const PREFS_KEY = 'oneultop.prefs.v1';

/* 사이트별 포인트 색 (배지 점) */
const SITE_COLORS = {
  fmkorea: '#4263EB',
  dogdrip: '#F08C00',
  ruliweb: '#0CA678',
  theqoo: '#E64980',
  natepann: '#7048E8',
  ppomppu: '#F03E3E',
};

/* 출처 배지 톤 (v2: 사이트 컬러로 한 단계 선명하게) */
const SITE_TONES = {
  fmkorea: { bg: '#E6EBFE', fg: '#364FC7' },
  dogdrip: { bg: '#FFF1DC', fg: '#B45309' },
  ruliweb: { bg: '#DCF6EE', fg: '#087F5B' },
  theqoo: { bg: '#FDE7EF', fg: '#C2255C' },
  natepann: { bg: '#ECE6FE', fg: '#5F3DC4' },
  ppomppu: { bg: '#FFE5E5', fg: '#C92A2A' },
};

/* HOT 기준: 댓글 100+ 또는 조회 20,000+ */
const HOT_COMMENTS = 100;
const HOT_VIEWS = 20000;

/* 핫딜 탭에 함께 모을 키워드 (뽐뿌 외 사이트의 딜 글) */
const DEAL_RE = /(핫딜|특가|초특가|할인|쿠폰|세일|최저가|무료\s*나눔|공짜|떴다|가격\s*오류|역대급\s*가격)/i;

/* 정치·민감 글 숨기기 필터 (제목 기준 + 더쿠 '정치' 카테고리) */
const SENSITIVE_RE = /(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹)/;

const ICON = {
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.5-.7L3 21l1.7-4.6A8.3 8.3 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5.5 12 5.5 22.5 12 22.5 12 18.5 18.5 12 18.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10.5V21H4.2A1.2 1.2 0 0 1 3 19.8v-8.1A1.2 1.2 0 0 1 4.2 10.5H7z"/><path d="M7 10.5l4.1-7.2a1.9 1.9 0 0 1 3.6 1v4.4h4.9a2 2 0 0 1 2 2.4l-1.3 7a2 2 0 0 1-2 1.6H7"/></svg>',
  emptyBookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  emptyFeed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h7"/></svg>',
};

const state = {
  feed: null,
  tab: 'all',
  site: 'all',
  hideSensitive: true,
  saved: new Map(), // id -> { item, savedAt }
  loading: false,
  toastTimer: null,
};

const el = {};

/* ─────────────────────────── 유틸 ─────────────────────────── */

const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('ko-KR'));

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

function formatKst(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // 한국은 DST 없음 → UTC+9 고정
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCMonth() + 1}.${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} 갱신`;
}

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

/* ─────────────────────────── 데이터 ─────────────────────────── */

async function loadFeed(force = false) {
  if (state.loading) return false;
  state.loading = true;
  try {
    const res = await fetch(`${FEED_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) throw new Error('feed.json 형식 오류');
    state.feed = data;
    return true;
  } catch (err) {
    console.error('[오늘의탑] 피드 로드 실패', err);
    if (!state.feed) renderLoadError();
    return false;
  } finally {
    state.loading = false;
  }
}

function siteList() {
  const sites = state.feed?.meta?.sites;
  if (Array.isArray(sites) && sites.length) return sites;
  return [
    { id: 'fmkorea', name: '에펨코리아', short: '에펨', group: 'humor' },
    { id: 'dogdrip', name: '개드립', short: '개드립', group: 'humor' },
    { id: 'ruliweb', name: '루리웹', short: '루리웹', group: 'humor' },
    { id: 'theqoo', name: '더쿠', short: '더쿠', group: 'humor' },
    { id: 'natepann', name: '네이트판', short: '네이트판', group: 'humor' },
    { id: 'ppomppu', name: '뽐뿌', short: '뽐뿌', group: 'hotdeal' },
  ];
}

function isSensitive(it) {
  if (!it) return false;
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
 * (실데이터 먼저, '수집 대기 예시'는 맨 뒤에 묶어서 표시)
 */
function orderItems(items) {
  const real = items.filter((i) => !i.sample);
  const samples = items.filter((i) => i.sample);
  const siteIds = siteList().map((s) => s.id);

  const groups = new Map();
  for (const it of real) {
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

  const sg = new Map();
  for (const it of samples) {
    if (!sg.has(it.site)) sg.set(it.site, []);
    sg.get(it.site).push(it);
  }
  for (const g of sg.values()) g.sort((a, b) => (a.rank || 0) - (b.rank || 0));
  const sampleSites = [...siteIds, ...[...sg.keys()].filter((id) => !siteIds.includes(id))];
  for (const id of sampleSites) for (const it of sg.get(id) || []) out.push(it);

  return out;
}

/* ─────────────────────────── 렌더 ─────────────────────────── */

function renderChips() {
  const sites = siteList();
  const chips = [`<button class="chip${state.site === 'all' ? ' is-active' : ''}" type="button" data-site="all" aria-pressed="${state.site === 'all'}">전체</button>`];
  for (const s of sites) {
    const active = state.site === s.id;
    const color = SITE_COLORS[s.id] || '#8B95A1';
    chips.push(`<button class="chip${active ? ' is-active' : ''}" type="button" data-site="${esc(s.id)}" aria-pressed="${active}"><i class="chip-dot" style="--c:${color}"></i>${esc(s.short || s.name)}</button>`);
  }
  el.siteChips.innerHTML = chips.join('');
}

function cardHTML(item, rank, saved) {
  const color = SITE_COLORS[item.site] || '#8B95A1';
  const tone = SITE_TONES[item.site] || { bg: '#EEF1F5', fg: '#374151' };
  const sites = siteList();
  const siteMeta = sites.find((s) => s.id === item.site);
  const short = item.short || siteMeta?.short || item.siteName || item.site;
  const isSample = !!item.sample;
  const isStale = !!item.stale;
  const isHero = rank === 1 && !isSample;
  const hot = !isSample && ((item.comments ?? 0) >= HOT_COMMENTS || (item.views ?? 0) >= HOT_VIEWS);

  const cat = item.category && item.category !== '핫딜' && item.category !== '인기' ? `<span class="cat">${esc(item.category)}</span>` : '';
  const popularTag = item.category === '인기' ? '<span class="cat">인기</span>' : '';
  const badge = isSample
    ? '<span class="sample-badge">수집 대기 예시</span>'
    : isStale
      ? '<span class="sample-badge">이전 수집분</span>'
      : '';
  const hotChip = hot ? '<span class="hot-chip" title="댓글 100+ 또는 조회 20,000+">🔥 HOT</span>' : '';

  const siteBadge = `<span class="site-badge" style="--c:${color};--tbg:${tone.bg};--tfg:${tone.fg}"><i class="site-dot"></i>${esc(short)}</span>`;
  const bmBtn = `<button class="bm-btn${saved ? ' is-saved' : ''}" type="button" data-action="bookmark" aria-label="${saved ? '저장 취소' : '저장함에 저장'}" aria-pressed="${saved}">${saved ? ICON.bookmarkFill : ICON.bookmark}</button>`;

  const metas = [];
  if (isSample) {
    metas.push('<span class="meta solo">국내 IP(갤럭시북)에서 수집되면 실제 글로 표시돼요</span>');
  } else {
    const hotCls = hot ? ' hot' : '';
    if (item.comments != null) metas.push(`<span class="meta${hotCls}" title="댓글">${ICON.comment}${fmt(item.comments)}</span>`);
    if (item.views != null) metas.push(`<span class="meta${hotCls}" title="조회">${ICON.eye}${fmt(item.views)}</span>`);
    if (item.votes != null) metas.push(`<span class="meta" title="추천">${ICON.thumb}${fmt(item.votes)}</span>`);
    if (item.time) metas.push(`<span class="meta time">${esc(item.time)}</span>`);
  }

  const hit = isSample
    ? '<button class="card-hit" type="button" data-action="sample" aria-label="수집 대기 예시 카드"></button>'
    : `<a class="card-hit" href="${esc(item.url || '#')}" target="_blank" rel="noopener noreferrer" data-action="open" aria-label="${esc(item.title)} 원문 열기"></a>`;

  /* 1위 — 딥 차콜→로열블루 다크 히어로 카드 */
  if (isHero) {
    return `<article class="card hero${saved ? ' is-saved' : ''}" data-id="${esc(item.id)}">
    ${hit}
    <div class="hero-top">
      <span class="hero-rank" aria-label="1위">1</span>
      <span class="hero-live">🔥 지금 1위</span>
      ${siteBadge}
      ${hotChip}
      ${popularTag}${cat}
      ${badge}
      ${bmBtn}
    </div>
    <h2 class="card-title">${esc(item.title)}</h2>
    <div class="card-meta">${metas.join('')}</div>
  </article>`;
  }

  /* 2위 이하 — 좌측 에디토리얼 순위 컬럼 + 본문 */
  let rankCol = '';
  let cls = '';
  if (rank != null) {
    const rCls = rank === 1 ? ' r1' : rank === 2 ? ' r2' : rank === 3 ? ' r3' : '';
    rankCol = `<div class="rank-col"><span class="rank${rCls}" aria-label="${rank}위">${rank}</span></div>`;
    if (rank === 2 && !isSample) cls = ' accent-2';
    if (rank === 3 && !isSample) cls = ' accent-3';
  } else {
    cls = ' no-rank';
  }

  return `<article class="card${cls}${isSample ? ' sample' : ''}${saved ? ' is-saved' : ''}" data-id="${esc(item.id)}">
    ${hit}
    ${rankCol}
    <div class="card-body">
      <div class="card-top">
        ${siteBadge}
        ${hotChip}
        ${popularTag}${cat}
        ${badge}
        ${bmBtn}
      </div>
      <h2 class="card-title">${esc(item.title)}</h2>
      <div class="card-meta">${metas.join('')}</div>
    </div>
  </article>`;
}

function adNativeHTML() {
  return `<div class="ad-native" role="complementary" aria-label="네이티브 광고 영역">
    <span class="ad-chip">AD</span>
    <div class="ad-copy">
      <strong>네이티브 광고 영역</strong>
      <span>출시 시 AdMob 네이티브 광고로 교체될 자리예요</span>
    </div>
  </div>`;
}

const NOTICE_HTML = '<footer class="notice">본 서비스는 제목과 원문 링크만 모아 제공하며, 저작권은 각 원작자와 커뮤니티에 있습니다.</footer>';

function emptyHTML(tab) {
  if (tab === 'saved') {
    return `<div class="empty">${ICON.emptyBookmark}<strong>아직 저장한 글이 없어요</strong><span>카드 오른쪽 북마크 아이콘을 누르면<br>이곳에 차곡차곡 모여요.</span></div>${NOTICE_HTML}`;
  }
  const hint = state.hideSensitive
    ? '정치·민감 글 숨기기를 끄거나 다른 커뮤니티 칩을 골라 보세요.'
    : '잠시 후 새로고침 버튼을 눌러 보세요.';
  return `<div class="empty">${ICON.emptyFeed}<strong>표시할 글이 없어요</strong><span>${hint}</span></div>${NOTICE_HTML}`;
}

function renderFeed(items, tab) {
  if (!items.length) {
    el.feed.innerHTML = emptyHTML(tab);
    return;
  }
  const html = [];
  let shown = 0;
  let sampleLabelShown = false;

  for (const item of items) {
    if (item.sample && !sampleLabelShown) {
      html.push('<div class="group-label"><span>수집 대기 예시 · 국내 IP에서 수집되면 실제 글로 바뀌어요</span></div>');
      sampleLabelShown = true;
    }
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

function render() {
  const data = state.feed;
  if (!data) return;
  const meta = data.meta || {};
  const totals = meta.totals || {};

  el.updatedAt.textContent = meta.updatedAt ? formatKst(meta.updatedAt) : '갱신 시각 없음';
  const realN = totals.real ?? (data.items || []).filter((i) => !i.sample && !i.stale).length;
  const sampleN = totals.sample ?? (data.items || []).filter((i) => i.sample).length;
  el.totalCount.textContent = `실제 ${realN}건${sampleN ? ` + 예시 ${sampleN}건` : ''}`;

  renderChips();
  renderTabs();
  renderSavedBadge();

  let list;
  if (state.tab === 'saved') {
    list = [...state.saved.values()].sort((a, b) => b.savedAt - a.savedAt).map((s) => s.item);
    el.filterCount.textContent = `저장 ${list.length}건`;
  } else {
    let pre = (data.items || []).filter((it) => tabMatch(it, state.tab));
    if (state.site !== 'all') pre = pre.filter((it) => it.site === state.site);
    pre = orderItems(pre);
    const before = pre.length;
    list = state.hideSensitive ? pre.filter((it) => !isSensitive(it)) : pre;
    const hidden = before - list.length;
    el.filterCount.textContent = `표시 ${list.length}${hidden ? ` · 숨김 ${hidden}` : ''}`;
  }

  renderFeed(list, state.tab);
}

function renderLoadError() {
  el.feed.innerHTML = `<div class="empty">${ICON.emptyFeed}<strong>피드를 불러오지 못했어요</strong><span>data/feed.json 파일이 있는지 확인한 뒤<br>새로고침 버튼을 눌러 주세요.</span></div>`;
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
    const item = (state.feed.items || []).find((it) => it.id === id);
    if (!item || item.sample) return;
    state.saved.set(id, { item, savedAt: Date.now() });
    toast('저장함에 담았어요');
  }
  storageSet(SAVED_KEY, [...state.saved.values()]);
  render();
}

function setTab(tab) {
  if (state.tab === tab) return;
  state.tab = tab;
  if (tab === 'saved') state.site = 'all';
  render();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

function setSite(site) {
  if (state.site === site) return;
  state.site = site;
  render();
}

async function refresh() {
  if (state.loading) return;
  el.refreshBtn.classList.add('spinning');
  el.refreshBtn.disabled = true;
  const ok = await loadFeed(true);
  if (ok) render();
  toast(ok ? '최신 피드로 새로고침했어요' : '피드를 불러오지 못했어요');
  setTimeout(() => {
    el.refreshBtn.classList.remove('spinning');
    el.refreshBtn.disabled = false;
  }, 350);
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
  el.refreshBtn.addEventListener('click', refresh);

  el.hideSensitive.addEventListener('change', () => {
    state.hideSensitive = el.hideSensitive.checked;
    storageSet(PREFS_KEY, { hideSensitive: state.hideSensitive });
    render();
  });

  el.feed.addEventListener('click', (e) => {
    const bm = e.target.closest('[data-action="bookmark"]');
    if (bm) {
      e.preventDefault();
      const card = bm.closest('.card');
      if (card) toggleBookmark(card.dataset.id);
      return;
    }
    const sampleHit = e.target.closest('[data-action="sample"]');
    if (sampleHit) {
      toast('국내 IP(갤럭시북)에서 수집되면 실제 글로 바뀌어요');
      return;
    }
    const openHit = e.target.closest('[data-action="open"]');
    if (openHit) {
      const href = openHit.getAttribute('href');
      if (href && href !== '#' && openExternal(href)) e.preventDefault();
    }
  });
}

async function init() {
  for (const id of ['feed', 'tabbar', 'siteChips', 'updatedAt', 'totalCount', 'filterCount', 'refreshBtn', 'openSavedBtn', 'savedBadge', 'hideSensitive', 'toast']) {
    el[id] = $(id);
  }
  // 저장함 · 설정 복원
  const savedRaw = storageGet(SAVED_KEY, []);
  if (Array.isArray(savedRaw)) {
    for (const s of savedRaw) if (s && s.item && s.item.id) state.saved.set(s.item.id, s);
  }
  const prefs = storageGet(PREFS_KEY, {});
  if (typeof prefs?.hideSensitive === 'boolean') state.hideSensitive = prefs.hideSensitive;
  el.hideSensitive.checked = state.hideSensitive;

  // 커뮤니티 칩은 피드 로드 전에도 바로 그려 두기
  renderChips();
  bindEvents();

  const ok = await loadFeed(false);
  if (ok) render();
  else renderLoadError();
}

document.addEventListener('DOMContentLoaded', init);
