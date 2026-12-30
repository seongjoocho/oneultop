#!/usr/bin/env node
/**
 * collector/ig_publish.mjs 단위 테스트
 *   node --test collector/ig_publish.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_GRAPH_BASE, REELS_MEDIA_TYPE, REELS_POLL_ATTEMPTS, REELS_POLL_INTERVAL_MS,
  addCacheBuster, hasMp4Signature, isAllowedVideoContentType, main, parseArgs, publishImage, publishVideo,
  resolveMediaType, resolvePublishMode, shouldPublish, verifyImageUrl, verifyVideoUrl, waitForContainerReady,
} from './ig_publish.mjs';

const ENV_ON = { ENABLE_IG_PUBLISH: 'true', IG_USER_ID: '17840000000000001', IG_ACCESS_TOKEN: 'IGQVJ-test-token' };
const IMAGE = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/morning.jpg';
const CAPTION = '🔥 테스트 캡션\n\n1. 첫 글\n\n몇 번이에요? 👇\n\n#오늘의탑 #테스트';

const jsonRes = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'application/json' : null) },
});

test('shouldPublish / resolvePublishMode — 스위치 3개 모두 필요, 기본 드라이런', () => {
  assert.equal(shouldPublish(ENV_ON), true);
  assert.equal(shouldPublish({ ...ENV_ON, ENABLE_IG_PUBLISH: 'false' }), false);
  assert.equal(shouldPublish({ ...ENV_ON, IG_ACCESS_TOKEN: '' }), false);
  assert.equal(shouldPublish({ ...ENV_ON, IG_USER_ID: undefined }), false);
  assert.equal(resolvePublishMode({ dryRun: true, env: ENV_ON }).publish, false);
  assert.equal(resolvePublishMode({ dryRun: false, env: ENV_ON }).publish, true);
  assert.equal(resolvePublishMode({ dryRun: false, env: { ...ENV_ON, ENABLE_IG_PUBLISH: 'false' } }).publish, false);
  assert.equal(resolvePublishMode({ dryRun: false, env: {} }).publish, false);
});

test('addCacheBuster — raw.githubusercontent.com 에만 v 를 붙인다', () => {
  const out = addCacheBuster(IMAGE, '12345');
  assert.equal(out, `${IMAGE}?v=12345`);
  const other = 'https://cdn.example.com/a.jpg';
  assert.equal(addCacheBuster(other, '12345'), other);
  assert.equal(addCacheBuster(IMAGE, ''), IMAGE);
  /* 숫자 타임스탬프도 허용 · 기존 쿼리 유지 */
  assert.equal(addCacheBuster(IMAGE, 12345), `${IMAGE}?v=12345`);
  assert.equal(addCacheBuster(`${IMAGE}?x=1`, '9'), `${IMAGE}?x=1&v=9`);
});

test('가드 OFF — fetch 를 절대 호출하지 않고 skipped', async () => {
  let called = 0;
  const fetchImpl = async () => { called++; throw new Error('should not be called'); };
  const res = await publishImage({
    imageUrl: IMAGE, caption: CAPTION, env: { ...ENV_ON, ENABLE_IG_PUBLISH: 'false' }, fetchImpl,
  });
  assert.equal(res.ok, false);
  assert.equal(res.skipped, true);
  assert.equal(called, 0);
});

test('캡션 2200자 초과·빈 캡션·https 아님 → skipped', async () => {
  let called = 0;
  const fetchImpl = async () => { called++; throw new Error('no call'); };
  const long = await publishImage({ imageUrl: IMAGE, caption: '가'.repeat(2201), env: ENV_ON, fetchImpl });
  assert.equal(long.skipped, true);
  const empty = await publishImage({ imageUrl: IMAGE, caption: '   ', env: ENV_ON, fetchImpl });
  assert.equal(empty.skipped, true);
  const http = await publishImage({ imageUrl: 'http://example.com/a.jpg', caption: CAPTION, env: ENV_ON, fetchImpl });
  assert.equal(http.skipped, true);
  assert.equal(called, 0);
});

test('정상 발행 — media → status_code 폴링(IN_PROGRESS→FINISHED) → media_publish', async () => {
  const calls = [];
  let polls = 0;
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/media')) return jsonRes(200, { id: 'CONTAINER_1' });
    if (url.includes('fields=status_code')) {
      polls++;
      return jsonRes(200, polls < 3 ? { status_code: 'IN_PROGRESS' } : { status_code: 'FINISHED', id: 'CONTAINER_1' });
    }
    if (url.endsWith('/media_publish')) return jsonRes(200, { id: 'MEDIA_9' });
    throw new Error(`unexpected url ${url}`);
  };
  const res = await publishImage({
    imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {},
  });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'MEDIA_9');
  assert.equal(res.creationId, 'CONTAINER_1');
  assert.equal(res.waitedPolls, 3);
  assert.equal(res.attempts, 1);

  /* 순서: /media → status ×3 → /media_publish */
  assert.equal(calls.length, 5);
  assert.ok(calls[0].url.startsWith(`${DEFAULT_GRAPH_BASE}/v27.0/17840000000000001/media`));
  assert.equal(calls[0].opts.method, 'POST');
  const createBody = new URLSearchParams(calls[0].opts.body);
  assert.equal(createBody.get('image_url'), IMAGE);
  assert.equal(createBody.get('caption'), CAPTION);
  assert.equal(createBody.get('access_token'), ENV_ON.IG_ACCESS_TOKEN);
  assert.equal(calls[0].opts.headers.Authorization, `Bearer ${ENV_ON.IG_ACCESS_TOKEN}`);
  for (const c of calls.slice(1, 4)) {
    assert.ok(c.url.includes('/CONTAINER_1?fields=status_code'));
    assert.ok(c.url.includes(`access_token=${encodeURIComponent(ENV_ON.IG_ACCESS_TOKEN)}`));
  }
  assert.ok(calls[4].url.endsWith('/17840000000000001/media_publish'));
  assert.equal(new URLSearchParams(calls[4].opts.body).get('creation_id'), 'CONTAINER_1');
});

test('컨테이너 ERROR → 즉시 중단, 게시 호출 없음', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.endsWith('/media')) return jsonRes(200, { id: 'C1' });
    if (url.includes('fields=status_code')) return jsonRes(200, { status_code: 'ERROR', status: 'Image download failed' });
    throw new Error('publish must not be called');
  };
  const res = await publishImage({ imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, false);
  assert.equal(res.step, 'container');
  assert.match(res.error, /Image download failed/);
  assert.equal(calls.length, 2);
});

test('폴링 타임아웃(IN_PROGRESS 계속) 후에도 게시는 시도한다', async () => {
  let publishCalls = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith('/media')) return jsonRes(200, { id: 'C1' });
    if (url.includes('fields=status_code')) return jsonRes(200, { status_code: 'IN_PROGRESS' });
    if (url.endsWith('/media_publish')) { publishCalls++; return jsonRes(200, { id: 'M1' }); }
    throw new Error('unexpected');
  };
  const res = await publishImage({
    imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {}, pollAttempts: 3,
  });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'M1');
  assert.equal(res.waitedPolls, 3);
  assert.equal(publishCalls, 1);
});

test('게시 일시 오류(500) 후 재시도 성공 · 비일시 오류(400)는 재시도 없음', async () => {
  const make = (statuses) => {
    let i = 0;
    return async (url) => {
      if (url.endsWith('/media')) return jsonRes(200, { id: 'C1' });
      if (url.includes('fields=status_code')) return jsonRes(200, { status_code: 'FINISHED' });
      if (url.endsWith('/media_publish')) {
        const st = statuses[Math.min(i++, statuses.length - 1)];
        return st === 200
          ? jsonRes(200, { id: 'M2' })
          : jsonRes(st, { error: { message: st >= 500 ? 'temporarily unavailable' : 'Invalid parameter', code: st } });
      }
      throw new Error('unexpected');
    };
  };
  const okRes = await publishImage({ imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl: make([500, 200]), sleep: async () => {} });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.attempts, 2);

  const badRes = await publishImage({ imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl: make([400]), sleep: async () => {} });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.step, 'publish');
  assert.equal(badRes.attempts, 1);
  assert.equal(badRes.status, 400);
});

test('컨테이너 생성 실패 메시지 전달', async () => {
  const fetchImpl = async () => jsonRes(400, { error: { message: 'Invalid image format', code: 9004, type: 'OAuthException' } });
  const res = await publishImage({ imageUrl: IMAGE, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, false);
  assert.equal(res.step, 'create');
  assert.equal(res.error, 'Invalid image format');
  assert.equal(res.code, 9004);
});

test('waitForContainerReady — 4xx(필드 미지원)는 폴링 건너뜀 신호', async () => {
  const fetchImpl = async () => jsonRes(400, { error: { message: 'Unsupported get request' } });
  const r = await waitForContainerReady('C1', { token: 't', fetchImpl, sleep: async () => {} });
  assert.equal(r.ready, false);
  assert.equal(r.skipPoll, true);
});

test('verifyImageUrl — JPEG 200 이면 통과, 비 JPEG·404 는 재시도 후 실패', async () => {
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const jpegRes = {
    ok: true, status: 200,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'image/jpeg' : String(jpegBuf.length)) },
    arrayBuffer: async () => jpegBuf,
  };
  let n = 0;
  const flaky = async () => (++n < 2 ? { ok: false, status: 404, headers: { get: () => null } } : jpegRes);
  const ok = await verifyImageUrl(IMAGE, { fetchImpl: flaky, sleep: async () => {}, attempts: 4 });
  assert.equal(ok.ok, true);
  assert.equal(ok.attempts, 2);
  assert.equal(ok.bytes, jpegBuf.length);

  const pngRes = { ok: true, status: 200, headers: { get: () => 'image/png' }, arrayBuffer: async () => jpegBuf };
  const bad = await verifyImageUrl(IMAGE, { fetchImpl: async () => pngRes, sleep: async () => {}, attempts: 2 });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /JPEG/);

  const denied = await verifyImageUrl(IMAGE, { fetchImpl: async () => ({ ok: false, status: 404 }), sleep: async () => {}, attempts: 2 });
  assert.equal(denied.ok, false);
  assert.equal(denied.timedOut, true);
  assert.equal(denied.attempts, 2);
});

test('CLI main — 기본 드라이런은 네트워크 0회 · 종료코드 0', async () => {
  const logs = [];
  let called = 0;
  const code = await main(
    ['--image=downloads/ig_morning.jpg', `--caption=${CAPTION}`],
    {},
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s), fetchImpl: async () => { called++; throw new Error('no call'); } },
  );
  assert.equal(code, 0);
  assert.equal(called, 0);
  assert.ok(logs.join('\n').includes('드라이런'));
});

test('CLI main — 발행 모드인데 --image-url 없으면 종료코드 1', async () => {
  const logs = [];
  const code = await main(
    ['--image=downloads/ig_morning.jpg', `--caption=${CAPTION}`, '--dry-run=false'],
    ENV_ON,
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s) },
  );
  assert.equal(code, 1);
  assert.ok(logs.join('\n').includes('image-url'));
});

/* ─────────────────────────── REELS 확장 ─────────────────────────── */

const VIDEO = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/morning.mp4';
const MP4_BUFFER = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom'),
  Buffer.alloc(64, 0x00),
]);

const mp4Res = (contentType = 'video/mp4') => ({
  ok: true, status: 200,
  headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? contentType : String(MP4_BUFFER.length)) },
  arrayBuffer: async () => MP4_BUFFER,
});

test('REELS — parseArgs·resolveMediaType (--video-url 단독이면 REELS, 명시값 우선)', () => {
  const a = parseArgs(['--media-type=REELS', `--video-url=${VIDEO}`, '--caption=hi', '--skip-video-check']);
  assert.equal(a.mediaType, 'REELS');
  assert.equal(a.videoUrl, VIDEO);
  assert.equal(a.skipVideoCheck, true);
  assert.equal(a.dryRun, true);
  const b = parseArgs(['--video', 'downloads/ig_morning.mp4', '--media-type', 'reels', '--dry-run=false']);
  assert.equal(b.video, 'downloads/ig_morning.mp4');
  assert.equal(b.mediaType, 'reels');
  assert.equal(b.dryRun, false);

  assert.equal(resolveMediaType({}).mediaType, 'IMAGE');
  assert.equal(resolveMediaType({ imageUrl: IMAGE }).mediaType, 'IMAGE');
  assert.equal(resolveMediaType({ videoUrl: VIDEO }).mediaType, REELS_MEDIA_TYPE);
  assert.equal(resolveMediaType({ mediaType: 'reels' }).mediaType, 'REELS');
  assert.equal(resolveMediaType({ mediaType: 'VIDEO' }).valid, false);
  /* 이미지와 동영상 URL 이 함께 오면 명시 media-type 을 따른다 */
  assert.equal(resolveMediaType({ mediaType: 'REELS', imageUrl: IMAGE, videoUrl: VIDEO }).mediaType, 'REELS');
});

test('REELS — 기본 폴링 여유(20회 × 5초)와 media_type=REELS·video_url·share_to_feed 파라미터', async () => {
  assert.equal(REELS_POLL_ATTEMPTS, 20);
  assert.equal(REELS_POLL_INTERVAL_MS, 5000);
  const calls = [];
  let polls = 0;
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/media')) return jsonRes(200, { id: 'REEL_CONTAINER_1' });
    if (url.includes('fields=status_code')) {
      polls++;
      return jsonRes(200, polls < 4 ? { status_code: 'IN_PROGRESS' } : { status_code: 'FINISHED', id: 'REEL_CONTAINER_1' });
    }
    if (url.endsWith('/media_publish')) return jsonRes(200, { id: 'REEL_MEDIA_9' });
    throw new Error(`unexpected url ${url}`);
  };
  const res = await publishVideo({ videoUrl: VIDEO, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, true);
  assert.equal(res.mediaType, 'REELS');
  assert.equal(res.id, 'REEL_MEDIA_9');
  assert.equal(res.creationId, 'REEL_CONTAINER_1');
  assert.equal(res.waitedPolls, 4);

  assert.equal(calls.length, 6);
  assert.ok(calls[0].url.startsWith(`${DEFAULT_GRAPH_BASE}/v27.0/17840000000000001/media`));
  assert.equal(calls[0].opts.method, 'POST');
  const body = new URLSearchParams(calls[0].opts.body);
  assert.equal(body.get('media_type'), 'REELS');
  assert.equal(body.get('video_url'), VIDEO);
  assert.equal(body.get('caption'), CAPTION);
  assert.equal(body.get('share_to_feed'), 'true');
  assert.equal(body.get('access_token'), ENV_ON.IG_ACCESS_TOKEN);
  assert.equal(body.get('image_url'), null);
  for (const c of calls.slice(1, 5)) assert.ok(c.url.includes('/REEL_CONTAINER_1?fields=status_code'));
  assert.equal(new URLSearchParams(calls[5].opts.body).get('creation_id'), 'REEL_CONTAINER_1');
});

test('REELS — 폴링은 기본 20회까지 기다린다(IN_PROGRESS 지속 시 20회 후 게시 시도)', async () => {
  let pollCalls = 0;
  let publishCalls = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith('/media')) return jsonRes(200, { id: 'C1' });
    if (url.includes('fields=status_code')) { pollCalls++; return jsonRes(200, { status_code: 'IN_PROGRESS' }); }
    if (url.endsWith('/media_publish')) { publishCalls++; return jsonRes(200, { id: 'M1' }); }
    throw new Error('unexpected');
  };
  const res = await publishVideo({ videoUrl: VIDEO, caption: CAPTION, env: ENV_ON, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, true);
  assert.equal(pollCalls, 20);
  assert.equal(res.waitedPolls, 20);
  assert.equal(publishCalls, 1);
});

test('REELS — 컨테이너 ERROR → 즉시 중단, 게시 호출 없음 / 가드 OFF → fetch 0회', async () => {
  let called = 0;
  const off = await publishVideo({
    videoUrl: VIDEO, caption: CAPTION, env: { ...ENV_ON, ENABLE_IG_PUBLISH: 'false' },
    fetchImpl: async () => { called++; throw new Error('no call'); },
  });
  assert.equal(off.skipped, true);
  assert.equal(called, 0);

  const calls = [];
  const errFetch = async (url) => {
    calls.push(url);
    if (url.endsWith('/media')) return jsonRes(200, { id: 'C1' });
    if (url.includes('fields=status_code')) return jsonRes(200, { status_code: 'ERROR', status: 'Video download failed' });
    throw new Error('publish must not be called');
  };
  const res = await publishVideo({ videoUrl: VIDEO, caption: CAPTION, env: ENV_ON, fetchImpl: errFetch, sleep: async () => {} });
  assert.equal(res.ok, false);
  assert.equal(res.step, 'container');
  assert.match(res.error, /Video download failed/);
  assert.equal(calls.length, 2);
});

test('verifyVideoUrl — video/mp4·application/octet-stream + ftyp 이면 통과, 비-MP4·시그니처 아님·404 는 실패', async () => {
  assert.equal(isAllowedVideoContentType('video/mp4'), true);
  assert.equal(isAllowedVideoContentType('application/octet-stream'), true);
  assert.equal(isAllowedVideoContentType('video/mp4; charset=binary'), true);
  assert.equal(isAllowedVideoContentType('text/html'), false);
  assert.equal(hasMp4Signature(MP4_BUFFER), true);
  assert.equal(hasMp4Signature(Buffer.from('<html>not found</html>')), false);

  let n = 0;
  const flaky = async () => (++n < 2 ? { ok: false, status: 404, headers: { get: () => null } } : mp4Res('video/mp4'));
  const ok = await verifyVideoUrl(VIDEO, { fetchImpl: flaky, sleep: async () => {}, attempts: 4 });
  assert.equal(ok.ok, true);
  assert.equal(ok.attempts, 2);
  assert.equal(ok.bytes, MP4_BUFFER.length);

  /* GitHub raw 는 mp4 를 application/octet-stream 으로 준다 */
  const octet = await verifyVideoUrl(VIDEO, { fetchImpl: async () => mp4Res('application/octet-stream'), sleep: async () => {}, attempts: 2 });
  assert.equal(octet.ok, true);

  const html = await verifyVideoUrl(VIDEO, { fetchImpl: async () => mp4Res('text/html'), sleep: async () => {}, attempts: 2 });
  assert.equal(html.ok, false);
  assert.match(html.error, /MP4/);

  const htmlBody = { ok: true, status: 200, headers: { get: () => 'application/octet-stream' }, arrayBuffer: async () => Buffer.from('<!DOCTYPE html><html>') };
  const noSig = await verifyVideoUrl(VIDEO, { fetchImpl: async () => htmlBody, sleep: async () => {}, attempts: 2 });
  assert.equal(noSig.ok, false);
  assert.match(noSig.error, /시그니처/);

  const denied = await verifyVideoUrl(VIDEO, { fetchImpl: async () => ({ ok: false, status: 404 }), sleep: async () => {}, attempts: 2 });
  assert.equal(denied.ok, false);
  assert.equal(denied.timedOut, true);

  const http = await verifyVideoUrl('http://example.com/a.mp4', { fetchImpl: async () => mp4Res(), sleep: async () => {} });
  assert.equal(http.ok, false);
});

test('CLI main REELS — 드라이런은 네트워크 0회·로컬 MP4 검증, 발행 모드인데 --video-url 없으면 종료코드 1', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ig-publish-test-'));
  const localMp4 = path.join(dir, 'ig_morning.mp4');
  writeFileSync(localMp4, MP4_BUFFER);

  const logs = [];
  let called = 0;
  const code = await main(
    ['--media-type=REELS', `--video=${localMp4}`, `--caption=${CAPTION}`],
    {},
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s), fetchImpl: async () => { called++; throw new Error('no call'); } },
  );
  assert.equal(code, 0);
  assert.equal(called, 0);
  const out = logs.join('\n');
  assert.ok(out.includes('미디어 타입: REELS'));
  assert.ok(out.includes('동영상(로컬)'));
  assert.ok(out.includes('드라이런'));

  /* 없는 로컬 MP4 → 드라이런 검증 실패 */
  const badLogs = [];
  const badCode = await main(
    ['--media-type=REELS', `--video=${path.join(dir, 'missing.mp4')}`, `--caption=${CAPTION}`],
    {},
    { stdout: (s) => badLogs.push(s), stderr: (s) => badLogs.push(s) },
  );
  assert.equal(badCode, 1);
  assert.ok(badLogs.join('\n').includes('드라이런 검증 실패'));

  const noUrlLogs = [];
  const noUrl = await main(
    ['--media-type=REELS', `--video=${localMp4}`, `--caption=${CAPTION}`, '--dry-run=false'],
    ENV_ON,
    { stdout: (s) => noUrlLogs.push(s), stderr: (s) => noUrlLogs.push(s) },
  );
  assert.equal(noUrl, 1);
  assert.ok(noUrlLogs.join('\n').includes('video-url'));
});

test('CLI main REELS — 발행 경로 전체(URL 검증 → media(REELS) → 폴링 → 게시)', async () => {
  const logs = [];
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (String(url).startsWith(VIDEO)) return mp4Res('video/mp4');
    if (url.endsWith('/media')) return jsonRes(200, { id: 'RC1' });
    if (url.includes('fields=status_code')) return jsonRes(200, { status_code: 'FINISHED' });
    if (url.endsWith('/media_publish')) return jsonRes(200, { id: 'RM1' });
    throw new Error(`unexpected ${url}`);
  };
  const code = await main(
    ['--media-type=REELS', `--video-url=${VIDEO}`, `--caption=${CAPTION}`, '--cache-bust=777', '--dry-run=false'],
    ENV_ON,
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s), fetchImpl, sleep: async () => {} },
  );
  assert.equal(code, 0);
  const out = logs.join('\n');
  assert.ok(out.includes('동영상 URL 확인'));
  assert.ok(out.includes('REELS 발행 완료'));
  assert.ok(out.includes('RM1'));
  const createCall = calls.find((c) => c.url.endsWith('/media'));
  const body = new URLSearchParams(createCall.opts.body);
  assert.equal(body.get('media_type'), 'REELS');
  assert.ok(body.get('video_url').endsWith('?v=777'));
});
