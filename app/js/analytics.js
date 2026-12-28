/* ============================================================
   오늘의탑 v4.7 — 실시간 방문·클릭 분석기 (무료 · 경량 · 에러 0 · no-op 안전)
   ------------------------------------------------------------
   · GA4 (2026-12-28 활성화 · 측정 ID 'G-LJ6RM81GMV' · 웹 스트림 1개):
       - ANALYTICS_CONFIG.ga4 에 측정 ID('G-XXXXXXXXXX')를 1줄 넣으면 즉시 켜진다. 비어 있으면 비활성 · 요청 0.
       - 웹(oneultop.vercel.app)과 앱 웹뷰(Capacitor iOS/Android)에서 같은 gtag.js 를 로드하고, 모든 이벤트에
         platform('web'|'ios'|'android') 파라미터를 붙여 한 스트림에서 구분 집계한다.
   · Vercel Web Analytics: 설정 vercel 은 기본 false(끔 · 요청 0 · 현재 유지). Vercel 대시보드 → 프로젝트 → Analytics 에서 Enable 한 뒤(그 다음 배포부터 /_vercel/insights/script.js 제공),
         ANALYTICS_CONFIG.vercel 을 'auto' 로 바꾸면 *.vercel.app 웹 도메인에서만 스크립트를 로드한다. (true = 모든 웹 도메인)
         ※ Enable 전에 스크립트를 넣으면 콘솔에 404 가 찍으므로 미리 태그를 넣지 않는다.
   · 두 도구 모두 커스텀 이벤트(pageview·theme_click·site_click·post_click)를 같은 이름으로 받는다.
       - GA4: gtag('event', 이름, { ...파라미터, platform })
       - Vercel: va('event', { name, data: { ...파라미터, platform } })  (Vercel 커스텀 이벤트는 Pro 이상 플랜에서 집계)
   · 어떤 실패(스크립트 차단·미지원 브라우저)에도 예외를 밖으로 내보내지 않는다.
   ============================================================ */

/* ── 설정 슬롯 ───────────────────────────────────────────────────────────────
   ga4      : 비어 있으면 비활성(no-op). 예) 'G-XXXXXXXXXX'
   vercel   : false = 끔(현재 · 요청 0) · 'auto' = *.vercel.app 웹 도메인에서만 · true = 모든 웹 도메인
              (Vercel 대시보드 Analytics 에서 Enable → 배포 후 'auto' 로 바꾸면 즉시 작동)
   ---------------------------------------------------------------------------- */
export const ANALYTICS_CONFIG = {
  ga4: 'G-LJ6RM81GMV',
  vercel: false,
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

/** Vercel Web Analytics 스크립트 로드 — 대시보드에서 Enable 한 뒤(그 다음 배포부터 200) vercel:'auto'|true 로 켠다 */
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
    if (wantVercel) state.providers.vercel = loadVercelScript();   // 기본 false → 요청 0

    // GA4 는 웹·앱 웹뷰 모두에서 로드 — 이벤트마다 platform('web'|'ios'|'android') 파라미터로 구분한다
    const gaId = String(config.ga4 || '').trim();
    if (isValidGa4Id(gaId)) state.providers.ga4 = loadGa4Script(gaId);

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
