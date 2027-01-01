/* ============================================================
   오늘의탑 — 앱(Android/iOS) 전용 브리지
   app/ 원본은 그대로 두고, 빌드 때 www/index.html 에만 주입됩니다.
   ============================================================ */
import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import OneSignal from '@onesignal/capacitor-plugin';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { mountNativeSlot, showPrivacyOptions, startAds } from './ads.js';
import { FEED_CACHE_KEY, createFeedLoader, fetchLatestFeed, isFeedUrl } from './feed.js';
import { PUSH_TEXT, pushAction, pushView } from './push.js';
import { canShare, toSharePayload } from './share.js';

const CONFIG = __APP_CONFIG__;
const platform = Capacitor.getPlatform();
const root = document.documentElement;
root.classList.add('ot-app');
/* v4.9.2 — 앱스토어 리뷰 안내를 iOS 에서만 보여 주기 위한 플랫폼 표식(Android 앱은 CSS 로 숨김) */
if (platform === 'ios' || platform === 'android') root.classList.add(`ot-platform-${platform}`);

/* ───────── v1.4.1 — 네이티브 공유: app.js 의 navigator.share({title,text}) 가 Capacitor Share(OS 공유 시트)를 열도록 덮어쓴다 ───────── */
if (Capacitor.isNativePlatform()) {
  try {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data = {}) => {
        if (!canShare(data)) return;
        await Share.share(toSharePayload(data, platform));
      },
    });
  } catch (err) {
    console.warn('[오늘의탑] 네이티브 공유 브리지 설정 실패', err);
  }
}

/* ───────── 피드: 원격 최신본 + 오프라인 폴백 ───────── */
const webFetch = window.fetch.bind(window);
const loadFeed = createFeedLoader({
  storage: window.localStorage,
  onOffline: (offline) => {
    root.classList.toggle('ot-offline', offline);
    /* v3.5 — 앱의 오프라인 배너와 동기화 */
    try { window.dispatchEvent(new CustomEvent('oneultop-offline', { detail: offline })); } catch { /* 무시 */ }
  },
  // 네이티브 HTTP 를 쓰므로 CORS 설정에 의존하지 않습니다.
  // 1.1.0 — 실시간 feed 브랜치 raw(feed·main 중 최신)를 먼저 읽고, 실패하면 siteUrl 미러로 폴백합니다.
  getRemote: async () => {
    const t = Date.now();
    const fetchJson = async (url) => {
      if (!Capacitor.isNativePlatform()) {
        // 웹 미리보기(v4.6.4): CapacitorHttp 웹 구현이 window.fetch 를 다시 타 무한 재귀가 나지 않도록 원래 fetch 를 씁니다.
        const res = await webFetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      }
      const res = await CapacitorHttp.get({
        url,
        responseType: 'json',
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    };
    return fetchLatestFeed(fetchJson, {
      cacheBust: () => t,
      fallbackUrls: [`${CONFIG.siteUrl}/data/feed.json?t=${t}`],
    });
  },
  getBundled: async () => (await webFetch('./data/feed.json')).json(),
});

window.fetch = async (input, init) => {
  if (!isFeedUrl(input?.url ?? input)) return webFetch(input, init);
  return new Response(JSON.stringify(await loadFeed()), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/* v4.6.4 — 콜드스타트 선렌더용 스냅샷: 마지막 캐시 → 앱에 포함된 번들 순서로 즉시 돌려준다 (원격 3초 대기 없음) */
const isOtFeed = (d) => !!d && Array.isArray(d.items) && d.items.length > 0;
window.__appFeedSnapshot = async () => {
  try {
    const cached = JSON.parse(window.localStorage.getItem(FEED_CACHE_KEY) || 'null');
    if (isOtFeed(cached)) return cached;
  } catch { /* 무시 */ }
  try {
    const res = await webFetch('./data/feed.json');
    const bundled = await res.json();
    return isOtFeed(bundled) ? bundled : null;
  } catch {
    return null;
  }
};

/* v4.6.4 — Capacitor Haptics 브리지: selection(칩·탭) · impact(버튼) · success(저장·완료) · 35ms 연타 쓰로틀 · reduced-motion 존중
   웹 미리보기에서는 navigator.vibrate 로 폴백합니다. */
const HAPTIC_THROTTLE_MS = 35;
let lastHapticAt = -Infinity;
window.__appHaptic = (kind = 'impact') => {
  try {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return false;
    const now = performance.now();
    if (now >= lastHapticAt && now - lastHapticAt < HAPTIC_THROTTLE_MS) return false;
    lastHapticAt = now;
    if (!Capacitor.isNativePlatform()) {
      const pattern = kind === 'success' ? [12, 30, 16] : kind === 'selection' ? 8 : 10;
      try { navigator.vibrate?.(pattern); } catch { /* 미지원 무시 */ }
      return true;
    }
    if (kind === 'selection') Haptics.selectionChanged().catch(() => {});
    else if (kind === 'success') Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
    else if (platform === 'android') Haptics.vibrate({ duration: 12 }).catch(() => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}));
    else Haptics.impact({ style: ImpactStyle.Light }).catch(() => Haptics.vibrate({ duration: 12 }).catch(() => {}));
    return true;
  } catch {
    return false;
  }
};

/** v3.5 — 원문 링크에서 추적 파라미터(utm_* · ref · fbclid · gclid) 제거 */
function cleanUrl(href) {
  try {
    const url = new URL(href, location.href);
    const drop = [];
    for (const k of [...url.searchParams.keys()]) {
      if (/^(?:utm_.*|ref|ref_?src|fbclid|gclid|igshid|si|mc_cid|mc_eid)$/i.test(k)) drop.push(k);
    }
    for (const k of drop) url.searchParams.delete(k);
    return url;
  } catch {
    return null;
  }
}

function notifyToast(msg) {
  try { window.dispatchEvent(new CustomEvent('oneultop-toast', { detail: msg })); } catch { /* 무시 */ }
}

/* ───────── 링크 열기 (v3.5: 추적 파라미터 제거 + 인앱 브라우저 실패 시 외부 브라우저 폴백 + 토스트) ───────── */
async function openLink(href) {
  const url = cleanUrl(href);
  if (!url || !['https:', 'http:'].includes(url.protocol)) return;
  if (CONFIG.linkMode === 'inapp') {
    try {
      await Browser.open({ url: url.href, toolbarColor: document.documentElement.dataset.theme === 'dark' ? '#0B0F19' : '#FFFFFF' });
      return;
    } catch (err) {
      console.warn('[오늘의탑] 인앱 브라우저 실패, 외부 브라우저로 열었어요', err);
      notifyToast('외부 브라우저로 열었어요');
    }
  }
  try {
    window.open(url.href, '_blank'); // Capacitor 가 기기 기본 브라우저로 넘깁니다
  } catch (err) {
    console.warn('[오늘의탑] 외부 브라우저 열기 실패', err);
    notifyToast('원문을 열지 못했어요');
  }
}

/* ───────── v4.9 교차 프로모(오늘의쇼핑) — 앱에서는 iOS 만 App Store 상품 페이지로 ─────────
   · iOS: href 를 apps.apple.com 상품 페이지로 바꾸고, 탭하면 window.open('_blank') →
     Capacitor iOS 가 UIApplication.shared.open 으로 넘겨 시스템이 App Store 앱(「열기/받기」)을 바로 연다
   · Android: 오늘의쇼핑 Android 버전은 아직 스토어 출시 전이라 웹으로 연다 (openLink)
   · 웹: href 그대로 (oneulshopping-app.vercel.app · ?utm_source=oneultop&utm_medium=cross_ribbon) */
const CROSS_STORE_URL = 'https://apps.apple.com/kr/app/id6851916770';
function initCrossRibbon() {
  if (platform !== 'ios') return;
  const ribbon = document.getElementById('crossRibbon');
  if (ribbon) ribbon.href = CROSS_STORE_URL;
}
function openCrossLink(href) {
  if (platform === 'ios') {
    try {
      window.open(href, '_blank'); // Capacitor iOS: createWebViewWith → UIApplication.shared.open → App Store 앱
      return;
    } catch (err) { console.warn('[오늘의탑] App Store 열기 실패, 링크로 폴백', err); }
  }
  openLink(href);
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ot-privacy-options]')) {
    e.preventDefault();
    showPrivacyOptions().catch((err) => console.warn('[오늘의탑] 광고 설정 열기 실패', err));
    return;
  }
  /* v4.9.2 — 앱스토어 리뷰(쓰기 화면) 직행: iOS 앱에서는 시스템이 App Store 앱을 연다 */
  const review = e.target.closest('a[data-review-link]');
  if (review) {
    e.preventDefault();
    const url = review.href || 'https://apps.apple.com/kr/app/id6851751349?action=write-review';
    try {
      window.open(url, '_blank');
    } catch (err) {
      console.warn('[오늘의탑] App Store 리뷰 열기 실패', err);
      window.location.href = url;
    }
    return;
  }
  const cross = e.target.closest('a[data-cross-link]');
  if (cross) {
    e.preventDefault();
    e.stopPropagation();
    openCrossLink(cross.href);
    return;
  }
  const link = e.target.closest('a[data-action="open"], a[data-ot-link]');
  if (!link) return;
  e.preventDefault();
  e.stopPropagation(); // app.js 의 중복 열기 방지
  openLink(link.href);
}, true);

/* ───────── 피드가 다시 그려질 때마다: 광고 슬롯 + 하단 약관 링크 ───────── */
let privacyOptions = false;

function decorateFeed() {
  mountNativeSlot();
  const notice = document.querySelector('.notice');
  if (!notice || notice.querySelector('.ot-legal')) return;
  const legal = document.createElement('div');
  legal.className = 'ot-legal';
  legal.innerHTML = `<a href="${CONFIG.siteUrl}/privacy.html" data-ot-link>개인정보처리방침</a>`
    + `<a href="${CONFIG.siteUrl}/terms.html" data-ot-link>이용·저작권 안내</a>`
    + (privacyOptions ? '<a href="#" data-ot-privacy-options>광고 개인정보 설정</a>' : '');
  notice.append(legal);
}

/* ───────── 상태줄(SystemBars)을 지금 화면 테마에 맞춥니다 (라이트/다크 자동) ───────── */
function syncSystemBars() {
  if (!Capacitor.isNativePlatform()) return;
  const dark = root.dataset.theme === 'dark';
  // SystemBarsStyle.Dark = 어두운 배경 위 밝은 아이콘, Light = 밝은 배경 위 어두운 아이콘
  const style = dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  const apply = () => SystemBars.setStyle({ style }).catch(() => {});
  apply();
  // v4.6.3 — 설정의 초기 style(LIGHT) / 테마 전환 직후 레이아웃이 한 프레임 늦을 수 있어 다음 프레임 + 잠시 뒤 한 번 더 맞춘다
  requestAnimationFrame(apply);
  clearTimeout(syncSystemBars._t);
  syncSystemBars._t = setTimeout(apply, 240);
}

/* ───────── Android 뒤로가기: 열린 시트 → 다른 탭 → 전체 TOP → 앱 내리기 ─────────
   v4.6.4 — 웹의 window.__appBack() 이 한 단계라도 처리하면 true 를 돌려주므로 그때는 앱을 내리지 않는다.
   닫힘 애니메이션(240ms) 중 연타로 앱이 내려가지 않도록 320ms 중복 호출 플래그를 둔다. */
let backLockUntil = 0;
function handleBack() {
  const now = performance.now();
  if (now < backLockUntil) return;
  let handled = false;
  try { handled = typeof window.__appBack === 'function' && window.__appBack() === true; } catch (err) { console.warn('[오늘의탑] 뒤로가기 처리 실패', err); }
  if (handled) { backLockUntil = now + 320; return; }
  const home = document.querySelector('.tab[data-tab="all"]');
  if (home && !home.classList.contains('is-active')) home.click();
  else App.minimizeApp();
}

/* ───────── v1.4 — iOS 푸시 알림 (OneSignal) ─────────
   · 앱 시작 시에는 OneSignal.initialize 만 하고, 시스템 알림 권한 팝업은 설정 시트의 「알림」 스위치를
     사용자가 직접 켤 때만 띄운다. 알림을 켜지 않아도 앱은 그대로 동작한다 (Guideline 4.5.4 · 5.1.1).
   · 스위치 UI 는 app/ 원본을 건드리지 않고 설정 시트(#setExtras)에 이 스크립트가 끼워 넣는다. iOS 앱 전용. */
const PUSH_APP_ID = CONFIG.oneSignalAppId;
const pushEnabled = platform === 'ios' && !!PUSH_APP_ID;
const pushState = { ready: false, busy: false, dom: null };

function readPushState() {
  return Promise.all([
    OneSignal.Notifications.hasPermission(),
    OneSignal.Notifications.canRequestPermission(),
    OneSignal.User.pushSubscription.getOptedInAsync(),
  ]).then(([hasPermission, canAsk, optedIn]) => ({ hasPermission: !!hasPermission, canAsk: !!canAsk, optedIn: !!optedIn }));
}

async function refreshPushUi() {
  const dom = pushState.dom;
  if (!pushEnabled || !dom) return;
  if (!pushState.ready) {
    dom.input.checked = false;
    dom.input.disabled = true;
    dom.desc.textContent = PUSH_TEXT.loading;
    return;
  }
  try {
    const v = pushView(await readPushState());
    dom.input.checked = v.checked;
    dom.desc.textContent = v.text;
  } catch (err) {
    console.warn('[오늘의탑] 알림 상태 확인 실패', err);
  }
}

async function onPushToggle() {
  const dom = pushState.dom;
  if (!pushEnabled || !dom) return;
  if (!pushState.ready) { dom.input.checked = false; return; }
  if (pushState.busy) return;
  pushState.busy = true;
  const wantOn = dom.input.checked;
  try {
    const action = pushAction(await readPushState(), wantOn);
    if (action === 'requestPermission') {
      /* 처음 묻는 경우: iOS 시스템 권한 팝업 → 허용하면 구독을 켠다 */
      const granted = await OneSignal.Notifications.requestPermission(false);
      if (granted) await OneSignal.User.pushSubscription.optIn();
    } else if (action === 'openSettings') {
      /* 예전에 거부한 경우: iOS 설정 앱의 이 앱 알림 화면을 연다 */
      await OneSignal.Notifications.requestPermission(true);
      notifyToast('설정에서 알림을 허용한 뒤 돌아와 주세요');
    } else if (action === 'optIn') {
      await OneSignal.User.pushSubscription.optIn();
    } else if (action === 'optOut') {
      await OneSignal.User.pushSubscription.optOut();
      notifyToast('알림을 꺼 두었어요');
    }
  } catch (err) {
    console.warn('[오늘의탑] 알림 설정 변경 실패', err);
    notifyToast('알림 설정을 바꾸지 못했어요');
  }
  pushState.busy = false;
  await refreshPushUi();
}

function mountPushSection() {
  if (!pushEnabled || pushState.dom) return;
  const setExtras = document.getElementById('setExtras');
  if (!setExtras) return;
  const sec = document.createElement('section');
  sec.className = 'set-sec ot-push-sec';
  sec.id = 'otPushSec';
  sec.setAttribute('aria-label', '알림');
  sec.innerHTML =
    '<h3 class="set-h">알림 <span class="set-h-sub">인기글이 올라오면 알려 드려요</span></h3>' +
    '<label class="set-switch-row" for="otPushToggle">' +
      '<span class="set-switch-text">' +
        '<strong>인기글 알림 받기</strong>' +
        `<span id="otPushDesc">${PUSH_TEXT.loading}</span>` +
      '</span>' +
      '<span class="switch">' +
        '<input type="checkbox" id="otPushToggle" disabled>' +
        '<span class="switch-track" aria-hidden="true"></span>' +
      '</span>' +
    '</label>';
  setExtras.insertBefore(sec, setExtras.firstChild);
  const input = sec.querySelector('#otPushToggle');
  const desc = sec.querySelector('#otPushDesc');
  input.addEventListener('change', onPushToggle);
  pushState.dom = { input, desc };
}

async function initPush() {
  if (!pushEnabled) return;
  mountPushSection();
  const dom = pushState.dom;
  if (!dom) return;
  try {
    await OneSignal.initialize(PUSH_APP_ID);
  } catch (err) {
    console.warn('[오늘의탑] 알림 초기화 실패', err);
    dom.desc.textContent = PUSH_TEXT.unavailable;
    return;
  }
  pushState.ready = true;
  dom.input.disabled = false;
  OneSignal.Notifications.addEventListener('permissionChange', () => { refreshPushUi(); });
  OneSignal.User.pushSubscription.addEventListener('change', () => { refreshPushUi(); });
  await refreshPushUi();
  /* 설정 시트가 열릴 때마다 · 앱으로 돌아올 때마다 최신 권한 상태를 다시 읽는다 */
  const sheet = document.getElementById('onboarding');
  if (sheet) new MutationObserver(() => { if (!sheet.hidden) refreshPushUi(); }).observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshPushUi(); });
}

document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(decorateFeed).observe(document.getElementById('feed'), { childList: true });
  decorateFeed();
  initCrossRibbon();
  if (!Capacitor.isNativePlatform()) return;

  /* v4.6.3 — 예전에는 SystemBarsStyle.Light 를 1회만 호출해 앱 다크에서 상태줄 아이콘이 묻혔음.
     html[data-theme] 변경을 감시해 테마가 바뀔 때마다 Dark/Light 를 즉시 다시 맞춘다. */
  syncSystemBars();
  new MutationObserver(syncSystemBars).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSystemBars(); });
  if (platform === 'android') App.addListener('backButton', handleBack);
  initPush();
  const adIds = CONFIG.ads[platform];
  if (!adIds) return; // 이 플랫폼은 아직 AdMob ID 미입력(보류) — 광고 없이 동작
  startAds({
    platform,
    ids: adIds,
    useTestAds: CONFIG.useTestAds,
    onPrivacyOptions: () => {
      privacyOptions = true;
      document.querySelector('.ot-legal')?.remove();
      decorateFeed();
    },
  }).catch((err) => console.warn('[오늘의탑] 광고 초기화 실패', err));
});
