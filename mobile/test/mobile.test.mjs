import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEST_ADS, loadConfig, resolveConfig } from '../scripts/config.mjs';
import { FEED_CACHE_KEY, createFeedLoader, isFeedUrl } from '../src/feed.js';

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

test('현재 app.config.json 은 유효함', () => {
  resolveConfig(loadConfig());
});

test('테스트 광고 모드는 Google 데모 ID 사용', () => {
  const raw = loadConfig();
  raw.admob.useTestAds = true;
  assert.deepEqual(resolveConfig(raw).ads, TEST_ADS);
});

test('실제 광고 모드: 빈 값·테스트 ID·형식 오류를 거부하고 올바른 ID 는 통과', () => {
  const raw = loadConfig();
  raw.admob = { useTestAds: false, android: {}, ios: TEST_ADS.ios };
  assert.throws(() => resolveConfig(raw), /android\.appId[\s\S]*ios\.nativeId/);
  const ids = { appId: 'ca-app-pub-1234567890123456~1234567890', bannerId: 'ca-app-pub-1234567890123456/1234567890', nativeId: 'ca-app-pub-1234567890123456/1234567891' };
  raw.admob = { useTestAds: false, android: ids, ios: ids };
  assert.deepEqual(resolveConfig(raw).ads, { android: ids, ios: ids });
});
