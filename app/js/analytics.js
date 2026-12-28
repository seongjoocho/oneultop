/* ============================================================
   오늘의탑 v4.7 — 실시간 방문·클릭 분석기 (무료 · 경량 · 에러 0 · no-op 안전)
   ------------------------------------------------------------
   · 지금은 아무것도 수집하지 않는다 (no-op):
       - Vercel Web Analytics: 'auto' — Vercel 배포 도메인(*.vercel.app)에서만 /_vercel/insights/script.js 를 로드한다.
         Vercel 대시보드 → 프로젝트 → Analytics 에서 켜면 그때부터 방문 통계가 잡힌다.
         (localhost·127.0.0.1·네이티브 앱(ot-app)·기타 도메인에서는 스크립트를 아예 넣지 않는다 → 요청 0)
       - GA4: ANALYTICS_CONFIG.ga4 에 측정 ID('G-XXXXXXXXXX')를 1줄 넣으면 즉시 켜진다. 비어 있으면 비활성 · 요청 0.
   · 두 도구 모두 커스텀 이벤트(pageview·theme_click·site_click·post_click)를 같은 이름으로 받는다.
       - GA4: gtag('event', 이름, { ...파라미터, platform })
       - Vercel: va('event', { name, data: { ...파라미터, platform } })  (Vercel 커스텀 이벤트는 Pro 이상 플랜에서 집계)
   · 앱(iOS/Android)은 웹 스크립트를 쓰지 않는다 — 이벤트 파라미터에 platform('web'|'ios'|'android') 만 표기한다.
   · 어떤 실패(스크립트 차단·미지원 브라우저)에도 예외를 밖으로 내보내지 않는다.
   ============================================================ */

/* ── 설정 슬롯 ───────────────────────────────────────────────────────────────
   ga4      : 비어 있으면 비활성(no-op). 예) 'G-XXXXXXXXXX'
   vercel   : 'auto' = *.vercel.app 호스트에서만 로드 · true = 항상(웹) · false = 끔
   ---------------------------------------------------------------------------- */
export const ANALYTICS_CONFIG = {
  ga4: '',
  vercel: 'auto',
};

const VERCEL_SCRIPT_SRC = '/_vercel/insights/script.js';
const GA4_SCRIPT_ORIGIN = 'https://www.googletagmanager.com';
const EVENT_LOG_MAX = 30;

const state = {
  inited: false,
  platform: 'web',
  providers: { vercel: false, ga4: false },
  counts: { pageview: 0, theme_click: 0, site_click: 0, post_click: 0, platform: 0 },
  log: [],
};

/** 지금 앱이 도는 플랫폼 — 'web' | 'ios' | 'android' */
export function getPlatform() {
  try {
    if (typeof document === 'undefined') return 'web';
    const cap = typeof window !== 'undefined' ? window.Capacitor : null;
    const p = typeof cap?.getPlatform === 'function' ? cap.getPlatform() : null;
    if (p === 'ios' || p === 'android') return p;
    if (document.documentElement?.classList?.contains('ot-app')) {
      const ua = String(navigator?.userAgent || '');
      if (/android/i.test(ua)) return 'android';
      if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    }
  } catch { /* 무시 */ }
  return 'web';
}

function isVercelHost() {
  try {
    const h = String(location.hostname || '').toLowerCase();
    return h === 'vercel.app' || h.endsWith('.vercel.app');
  } catch { return false; }
}

function isValidGa4Id(id) {
  return /^G-[A-Z0-9]{4,20}$/i.test(String(id || '').trim());
}

function pushLog(name, data) {
  try {
    state.log.push({ name, data, at: Date.now() });
    if (state.log.length > EVENT_LOG_MAX) state.log.shift();
  } catch { /* 무시 */ }
}

function sanitize(params) {
  const out = {};
  if (!params || typeof params !== 'object') return out;
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue;
    if (typeof v === 'string') out[k] = v.slice(0, 120);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

function sendVercel(name, data) {
  try {
    if (!state.providers.vercel) return;
    if (typeof window.va === 'function') window.va('event', { name, data });
  } catch { /* 무시 */ }
}

function sendGa4(name, data) {
  try {
    if (!state.providers.ga4) return;
    if (typeof window.gtag === 'function') window.gtag('event', name, data);
  } catch { /* 무시 */ }
}

function emit(kind, name, params, { gaName = name } = {}) {
  try {
    const data = { ...sanitize(params), platform: state.platform };
    if (kind in state.counts) state.counts[kind] += 1;
    pushLog(name, data);
    sendVercel(name, data);
    sendGa4(gaName, data);
  } catch { /* 어떤 경우에도 밖으로 내보내지 않는다 */ }
}

/* ── 이벤트 래퍼 ─────────────────────────────────────────────────────────── */

/** 화면(탭) 보기 — 앱 시작·탭 전환 시 */
export function trackPageview(params = {}) {
  emit('pageview', 'pageview', params, { gaName: 'page_view' });
}

/** 주제 칩 선택·해제 */
export function trackThemeClick(theme, extra = {}) {
  const id = String(theme || 'all');
  emit('theme_click', 'theme_click', { theme: id, ...extra });
}

/** 커뮤니티(∨ 시트) 선택 — via: 'sheet' | 'all' */
export function trackSiteClick(site, extra = {}) {
  const id = String(site || 'all');
  emit('site_click', 'site_click', { site: id, ...extra });
}

/** 글 카드 클릭(원문 열기) */
export function trackPostClick(item, extra = {}) {
  const it = item || {};
  emit('post_click', 'post_click', {
    site: String(it.site || ''),
    topic: String(it.topic || ''),
    rank: Number.isFinite(Number(it.rank)) ? Number(it.rank) : null,
    ...extra,
  });
}

/** 플랫폼 표시 — web / ios / android 구분 (세션 시작 때 1회) */
export function trackPlatform(extra = {}) {
  emit('platform', 'platform', extra);
}

/* ── 초기화 ─────────────────────────────────────────────────────────────── */

function loadVercelScript() {
  try {
    if (typeof document === 'undefined') return false;
    // 큐 스텁: 스크립트가 로드되기 전에 보낸 이벤트를 window.vaq 에 쌓아 둔다 (Vercel 공식 스니펫)
    if (typeof window.va !== 'function') {
      window.va = function va() {
        (window.vaq = window.vaq || []).push(arguments);
      };
    }
    if (document.querySelector(`script[src*="${VERCEL_SCRIPT_SRC}"]`)) return true;
    const s = document.createElement('script');
    s.defer = true;
    s.src = VERCEL_SCRIPT_SRC;
    s.dataset.sdkn = '@oneultop/web';
    s.onerror = () => { state.providers.vercel = false; };   // 대시보드에서 아직 안 켰거나 차단된 경우 조용히 끔
    document.head.appendChild(s);
    return true;
  } catch { return false; }
}

/** Vercel Web Analytics 준비 확인 — 대시보드에서 아직 안 켰으면 /_vercel/insights/script.js 가 404 다.
 *  스크립트 태그를 곧바로 넣으면 콘솔 404 가 찍히므로, HEAD 로 먼저 확인하고 200 일 때만 로드한다.
 *  → 대시보드에서 Analytics 를 켜면(스크립트 제공됨) 다음 방문부터 자동으로 켜진다. */
async function probeAndLoadVercelScript() {
  try {
    const res = await fetch(VERCEL_SCRIPT_SRC, { method: 'HEAD', cache: 'no-store' });
    if (!res || !res.ok) return;               // 아직 꺼져 있음 — 요청 1회(본문 0)만 하고 조용히 끝
    if (!state.inited) return;
    if (loadVercelScript()) state.providers.vercel = true;
  } catch { /* 오프라인·차단 — 무시 */ }
}

function loadGa4Script(id) {
  try {
    if (typeof document === 'undefined') return false;
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() { window.dataLayer.push(arguments); };
    }
    window.gtag('js', new Date());
    window.gtag('config', id, { send_page_view: false });   // 첫 화면 page_view 는 trackPageview 가 직접 보낸다
    if (document.querySelector(`script[src^="${GA4_SCRIPT_ORIGIN}/gtag/js"]`)) return true;
    const s = document.createElement('script');
    s.async = true;
    s.src = `${GA4_SCRIPT_ORIGIN}/gtag/js?id=${encodeURIComponent(id)}`;
    s.onerror = () => { state.providers.ga4 = false; };
    document.head.appendChild(s);
    return true;
  } catch { return false; }
}

/** 앱 시작 때 1회 호출 — 설정이 비어 있으면 아무 요청도 보내지 않는다(no-op) */
export function initAnalytics(config = ANALYTICS_CONFIG) {
  try {
    if (state.inited) return api;
    state.inited = true;
    state.platform = getPlatform();

    const web = state.platform === 'web';
    const wantVercel = web && (config.vercel === true || (config.vercel === 'auto' && isVercelHost()));
    if (wantVercel) probeAndLoadVercelScript();   // HEAD 확인 뒤 200 일 때만 로드 (대시보드에서 켜기 전엔 콘솔 404 없음)

    const gaId = String(config.ga4 || '').trim();
    if (web && isValidGa4Id(gaId)) state.providers.ga4 = loadGa4Script(gaId);

    try {
      window.__otopAnalytics = api;
    } catch { /* 무시 */ }
    trackPlatform();
    trackPageview();
    return api;
  } catch {
    return api;
  }
}

export function getAnalyticsState() {
  return {
    inited: state.inited,
    platform: state.platform,
    providers: { ...state.providers },
    counts: { ...state.counts },
    log: state.log.slice(),
  };
}

/** 내부 테스트용 — 설정을 바꿔 다시 초기화할 수 있게 상태만 비운다 */
export function resetAnalyticsForTest() {
  state.inited = false;
  state.providers = { vercel: false, ga4: false };
  state.counts = { pageview: 0, theme_click: 0, site_click: 0, post_click: 0, platform: 0 };
  state.log = [];
}

const api = {
  config: ANALYTICS_CONFIG,
  init: initAnalytics,
  getPlatform,
  getState: getAnalyticsState,
  trackPageview,
  trackThemeClick,
  trackSiteClick,
  trackPostClick,
  trackPlatform,
};
