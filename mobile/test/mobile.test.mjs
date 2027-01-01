import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEST_ADS, loadConfig, resolveConfig } from '../scripts/config.mjs';
import { FEED_CACHE_KEY, RAW_FEED_URLS, createFeedLoader, fetchLatestFeed, isFeedUrl, pickLatestFeed } from '../src/feed.js';
import { PUSH_TEXT, pushAction, pushView } from '../src/push.js';
import { canShare, toSharePayload } from '../src/share.js';

const feed = (updatedAt) => ({ meta: { updatedAt }, items: [{ id: 'a' }] });
const OLD = feed('2026-01-01T00:00:00Z');
const NEW = feed('2026-01-02T00:00:00Z');

function setup({ remote, bundled = OLD, cached }) {
  const store = new Map(cached ? [[FEED_CACHE_KEY, JSON.stringify(cached)]] : []);
  const state = { remote, offline: null };
  const load = createFeedLoader({
    getRemote: async () => { if (!state.remote) throw new Error('offline'); return state.remote; },
    getBundled: async () => { if (!bundled) throw new Error('none'); return bundled; },
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    onOffline: (v) => { state.offline = v; },
  });
  return { load, state, store };
}

test('온라인: 원격 피드를 쓰고 캐시에 저장', async () => {
  const { load, state, store } = setup({ remote: NEW });
  assert.deepEqual(await load(), NEW);
  assert.equal(state.offline, false);
  assert.deepEqual(JSON.parse(store.get(FEED_CACHE_KEY)), NEW);
});

test('첫 실행 오프라인: 캐시와 번들 중 더 최신 것을 사용', async () => {
  assert.deepEqual(await setup({ cached: NEW, bundled: OLD }).load(), NEW);
  assert.deepEqual(await setup({ cached: OLD, bundled: NEW }).load(), NEW);
  assert.deepEqual(await setup({ bundled: OLD }).load(), OLD);
  assert.deepEqual(await setup({ cached: OLD, bundled: null }).load(), OLD);
});

test('이미 표시된 뒤 새로고침 실패는 오류로 알리고, 복구되면 다시 정상', async () => {
  const { load, state } = setup({ remote: OLD });
  await load();
  state.remote = null;
  await assert.rejects(load);
  assert.equal(state.offline, true);
  state.remote = NEW;
  assert.deepEqual(await load(), NEW);
  assert.equal(state.offline, false);
});

test('빈 원격 피드는 폴백 처리', async () => {
  assert.deepEqual(await setup({ remote: { items: [] } }).load(), OLD);
});

test('피드 주소만 가로챔', () => {
  assert.ok(isFeedUrl('./data/feed.json?t=1'));
  assert.ok(!isFeedUrl('./manifest.json'));
});

test('앱(1.1.0)은 실시간 feed 브랜치 raw 를 먼저 읽는다', () => {
  assert.equal(RAW_FEED_URLS[0], 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json');
  assert.equal(RAW_FEED_URLS[1], 'https://raw.githubusercontent.com/seongjoocho/oneultop/main/app/data/feed.json');
});

test('feed·main raw 중 더 최신 피드를 고르고 깨진 응답은 버린다', async () => {
  const calls = [];
  const fetchJson = async (url) => {
    calls.push(url);
    if (url.startsWith(RAW_FEED_URLS[0])) return { items: [] };            // 형식 오류
    if (url.startsWith(RAW_FEED_URLS[1])) return NEW;
    throw new Error('HTTP 503');
  };
  assert.deepEqual(await fetchLatestFeed(fetchJson, { fallbackUrls: ['https://oneultop.vercel.app/data/feed.json'] }), NEW);
  assert.equal(calls.length, 2);
  assert.deepEqual(pickLatestFeed([OLD, NEW, { items: [] }]), NEW);
  assert.equal(pickLatestFeed([null, { items: [] }]), null);
});

test('feed raw 둘 다 실패하면 사이트 폴백 피드를 사용한다', async () => {
  const fetchJson = async (url) => {
    if (url.startsWith('https://oneultop.vercel.app/')) return NEW;
    throw new Error('offline');
  };
  assert.deepEqual(await fetchLatestFeed(fetchJson, { fallbackUrls: ['https://oneultop.vercel.app/data/feed.json'] }), NEW);
});

test('현재 app.config.json 은 유효함', () => {
  resolveConfig(loadConfig());
});

test('네이티브 공유 인자: 웹 Share 모양을 Capacitor Share 로 정리하고 빈 값은 뺀다', () => {
  assert.deepEqual(
    toSharePayload({ title: ' 오늘의탑 실시간 3위: 제목 ', text: ' 오늘의탑 실시간 3위: 제목 https://oneultop.vercel.app/?tab=all&sort=popular ' }, 'ios'),
    {
      title: '오늘의탑 실시간 3위: 제목',
      text: '오늘의탑 실시간 3위: 제목 https://oneultop.vercel.app/?tab=all&sort=popular',
    },
  );
  assert.deepEqual(toSharePayload({ title: 'ㅇㅇ', text: '', url: ' https://oneultop.vercel.app/?tab=humor&sort=popular ' }, 'android'), {
    title: 'ㅇㅇ',
    url: 'https://oneultop.vercel.app/?tab=humor&sort=popular',
    dialogTitle: '공유하기',
  });
  assert.deepEqual(toSharePayload({}, 'ios'), {});
  assert.equal(canShare({ title: 'a' }), true);
  assert.equal(canShare({}), false);
});

test('OneSignal App ID: UUID 형식만 허용하고, 비어 있으면 null 로 둔다', () => {
  const raw = loadConfig();
  assert.equal(resolveConfig(raw).oneSignal.appId, '42a25d14-8abc-4a73-ac1d-83f3c1202468');

  raw.oneSignal = { appId: 'not-a-uuid' };
  assert.throws(() => resolveConfig(raw), /oneSignal\.appId/);

  raw.oneSignal = { appId: '' };
  assert.equal(resolveConfig(raw).oneSignal.appId, null);

  delete raw.oneSignal;
  assert.equal(resolveConfig(raw).oneSignal.appId, null);
});

test('알림 스위치 상태: 권한·구독·재요청 가능 여부로 켬/끔/안내/설정 이동을 가른다', () => {
  const ask = pushView({ hasPermission: false, optedIn: false, canAsk: true });
  assert.deepEqual(ask, { checked: false, state: 'ask', text: PUSH_TEXT.ask });

  const denied = pushView({ hasPermission: false, optedIn: false, canAsk: false });
  assert.deepEqual(denied, { checked: false, state: 'denied', text: PUSH_TEXT.denied });

  const on = pushView({ hasPermission: true, optedIn: true, canAsk: false });
  assert.deepEqual(on, { checked: true, state: 'on', text: PUSH_TEXT.on });

  const off = pushView({ hasPermission: true, optedIn: false, canAsk: false });
  assert.deepEqual(off, { checked: false, state: 'off', text: PUSH_TEXT.off });
});

test('알림 스위치 동작: 켜면 권한 요청 → 구독, 거부 상태면 설정 열기, 끄면 구독 해지', () => {
  const s = (hasPermission, optedIn, canAsk) => ({ hasPermission, optedIn, canAsk });
  assert.equal(pushAction(s(false, false, true), true), 'requestPermission');
  assert.equal(pushAction(s(false, false, false), true), 'openSettings');
  assert.equal(pushAction(s(true, false, false), true), 'optIn');
  assert.equal(pushAction(s(true, true, false), true), 'noop');
  assert.equal(pushAction(s(true, true, false), false), 'optOut');
  assert.equal(pushAction(s(true, false, false), false), 'noop');
  assert.equal(pushAction(s(false, false, false), false), 'noop');
});

test('테스트 광고 모드는 Google 데모 ID 사용', () => {
  const raw = loadConfig();
  raw.admob.useTestAds = true;
  const cfg = resolveConfig(raw);
  assert.deepEqual(cfg.ads, TEST_ADS);
  assert.deepEqual(cfg.pending, []);
});

test('실제 광고 모드: 통째로 빈 플랫폼은 보류(pending)로 두고, 부분 입력·테스트 ID·형식 오류는 거부', () => {
  const raw = loadConfig();
  const ids = { appId: 'ca-app-pub-1234567890123456~1234567890', bannerId: 'ca-app-pub-1234567890123456/1234567890', nativeId: 'ca-app-pub-1234567890123456/1234567891' };

  // 한쪽 플랫폼만 완전히 비면 오류가 아니라 보류
  raw.admob = { useTestAds: false, android: ids, ios: {} };
  const one = resolveConfig(raw);
  assert.deepEqual(one.ads, { android: ids, ios: null });
  assert.deepEqual(one.pending, ['ios']);

  // 둘 다 비어 있어도 보류 2개로 통과
  raw.admob = { useTestAds: false, android: {}, ios: {} };
  assert.deepEqual(resolveConfig(raw).pending, ['android', 'ios']);

  // 일부만 입력한 플랫폼은 오류
  raw.admob = { useTestAds: false, android: { appId: ids.appId }, ios: {} };
  assert.throws(() => resolveConfig(raw), /android\.bannerId[\s\S]*android\.nativeId/);

  // 테스트 ID 가 실제 모드에 남아 있으면 오류
  raw.admob = { useTestAds: false, android: TEST_ADS.android, ios: {} };
  assert.throws(() => resolveConfig(raw), /android\.appId[\s\S]*테스트 ID/);

  // 둘 다 올바른 실제 ID 면 pending 없음
  raw.admob = { useTestAds: false, android: ids, ios: ids };
  const both = resolveConfig(raw);
  assert.deepEqual(both.ads, { android: ids, ios: ids });
  assert.deepEqual(both.pending, []);
});
