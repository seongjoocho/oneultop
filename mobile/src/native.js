/* ============================================================
   오늘의탑 — 앱(Android/iOS) 전용 브리지
   app/ 원본은 그대로 두고, 빌드 때 www/index.html 에만 주입됩니다.
   ============================================================ */
import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { mountNativeSlot, showPrivacyOptions, startAds } from './ads.js';
import { createFeedLoader, isFeedUrl } from './feed.js';

const CONFIG = __APP_CONFIG__;
const platform = Capacitor.getPlatform();
const root = document.documentElement;
root.classList.add('ot-app');

/* ───────── 피드: 원격 최신본 + 오프라인 폴백 ───────── */
const webFetch = window.fetch.bind(window);
const loadFeed = createFeedLoader({
  storage: window.localStorage,
  onOffline: (offline) => root.classList.toggle('ot-offline', offline),
  // 네이티브 HTTP 를 쓰므로 CORS 설정에 의존하지 않습니다.
  getRemote: async () => {
    const res = await CapacitorHttp.get({
      url: `${CONFIG.siteUrl}/data/feed.json?t=${Date.now()}`,
      responseType: 'json',
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  },
  getBundled: async () => (await webFetch('./data/feed.json')).json(),
});

window.fetch = async (input, init) => {
  if (!isFeedUrl(input?.url ?? input)) return webFetch(input, init);
  return new Response(JSON.stringify(await loadFeed()), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/* ───────── 링크 열기 ───────── */
async function openLink(href) {
  let url;
  try { url = new URL(href); } catch { return; }
  if (!['https:', 'http:'].includes(url.protocol)) return;
  if (CONFIG.linkMode === 'inapp') {
    try {
      await Browser.open({ url: url.href, toolbarColor: '#FFFFFF' });
      return;
    } catch (err) {
      console.warn('[오늘의탑] 인앱 브라우저 실패, 외부 브라우저로 엽니다', err);
    }
  }
  window.open(url.href, '_blank'); // Capacitor 가 기기 기본 브라우저로 넘깁니다
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ot-privacy-options]')) {
    e.preventDefault();
    showPrivacyOptions().catch((err) => console.warn('[오늘의탑] 광고 설정 열기 실패', err));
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

/* ───────── Android 뒤로가기: 다른 탭 → 전체 TOP → 앱 내리기 ───────── */
function handleBack() {
  const home = document.querySelector('.tab[data-tab="all"]');
  if (home && !home.classList.contains('is-active')) home.click();
  else App.minimizeApp();
}

document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(decorateFeed).observe(document.getElementById('feed'), { childList: true });
  decorateFeed();
  if (!Capacitor.isNativePlatform()) return;

  SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => {});
  if (platform === 'android') App.addListener('backButton', handleBack);
  startAds({
    platform,
    ids: CONFIG.ads[platform],
    useTestAds: CONFIG.useTestAds,
    onPrivacyOptions: () => {
      privacyOptions = true;
      document.querySelector('.ot-legal')?.remove();
      decorateFeed();
    },
  }).catch((err) => console.warn('[오늘의탑] 광고 초기화 실패', err));
});
