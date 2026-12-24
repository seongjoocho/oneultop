/* AdMob: 동의(UMP) → iOS 추적 허용(ATT) → 하단 배너 + 피드 중간 네이티브 광고 */
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  NativeAdFeed,
  NativeAdPluginEvents,
  NativeAdTemplate,
} from '@capacitor-community/admob';

const FEED_ID = 'home-feed';
const SLOT_KEY = 'feed-middle';
const BANNER_GAP = 4; // native.css 의 .ad-banner 상하 여백과 같은 값
const root = document.documentElement;

/** 광고를 요청해도 되는지 확인합니다. */
async function gatherConsent(platform, useTestAds) {
  let canRequestAds = false;
  let privacyOptions = false;
  try {
    let info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
      info = await AdMob.showConsentForm();
    }
    canRequestAds = info.canRequestAds;
    privacyOptions = info.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch (err) {
    // 테스트 앱 ID 에는 동의 메시지가 없어 실패할 수 있습니다. 실제 ID 에서는 동의를 확인하지 못하면 광고를 요청하지 않습니다.
    console.warn('[오늘의탑] 광고 동의 정보 확인 실패', err);
    canRequestAds = useTestAds;
  }
  if (canRequestAds && platform === 'ios') {
    const { status } = await AdMob.trackingAuthorizationStatus();
    if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
  }
  return { canRequestAds, privacyOptions };
}

async function startBanner(adId) {
  await AdMob.addListener(BannerAdPluginEvents.SizeChanged, ({ height }) => {
    root.classList.toggle('ot-banner', height > 0);
    root.style.setProperty('--ot-banner-h', `${height}px`);
  });
  await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => console.warn('[오늘의탑] 배너 로드 실패', err));
  await AdMob.showBanner({
    adId,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    // 배너는 WebView 위에 그려지므로 탭바 높이만큼 띄워 탭바 바로 위 광고 자리에 맞춥니다.
    margin: document.getElementById('tabbar').offsetHeight + BANNER_GAP,
  });
}

async function startNative(adId) {
  const feed = await NativeAdFeed.create({
    feedId: FEED_ID,
    adId,
    template: NativeAdTemplate.Small,
    // 고정 헤더와 하단 독 아래로 광고가 겹쳐 보이지 않도록 표시 영역을 제한합니다.
    visibleArea: () => {
      const top = document.getElementById('header').getBoundingClientRect().bottom;
      const bottom = document.getElementById('dock').getBoundingClientRect().top;
      return { x: 0, y: top, width: window.innerWidth, height: Math.max(0, bottom - top) };
    },
    style: {
      backgroundColor: '#FFFFFF',
      borderColor: '#E5E9EF',
      borderWidth: 1,
      cornerRadius: 15,
      headlineColor: '#111827',
      bodyColor: '#4B5563',
      callToActionBackgroundColor: '#2563EB',
      callToActionTextColor: '#FFFFFF',
    },
  });
  await feed.addListener(NativeAdPluginEvents.FailedToLoad, (err) => {
    console.warn('[오늘의탑] 네이티브 광고 로드 실패', err);
    root.classList.remove('ot-native-ad');
  });
  root.classList.add('ot-native-ad');
}

/** app.js 가 그린 .ad-native 안내 문구를 실제 광고 슬롯으로 바꿉니다. 다시 그려질 때마다 호출됩니다. */
export function mountNativeSlot() {
  const box = document.querySelector('.ad-native');
  if (!box || box.querySelector('capacitor-admob-native')) return;
  const slot = document.createElement('capacitor-admob-native');
  slot.setAttribute('feed-id', FEED_ID);
  slot.setAttribute('slot-key', SLOT_KEY);
  box.replaceChildren(slot);
}

export const showPrivacyOptions = () => AdMob.showPrivacyOptionsForm();

export async function startAds({ platform, ids, useTestAds, onPrivacyOptions }) {
  const { canRequestAds, privacyOptions } = await gatherConsent(platform, useTestAds);
  if (privacyOptions) onPrivacyOptions();
  if (!canRequestAds) return;
  await AdMob.initialize();
  for (const result of await Promise.allSettled([startBanner(ids.bannerId), startNative(ids.nativeId)])) {
    if (result.status === 'rejected') console.warn('[오늘의탑] 광고 시작 실패', result.reason);
  }
}
