#!/usr/bin/env node
/**
 * Instagram(@oneultop.kr) 자동 발행 — Meta Instagram API (Instagram API with Instagram Login · graph.instagram.com)
 * ---------------------------------------------------------------------------------------
 * 두 가지 미디어 타입을 지원한다.
 *   · IMAGE (기본 · 하위호환) — 1080×1350 카드 JPEG
 *   · REELS (--media-type=REELS) — 1080×1920 세로 MP4 릴스
 *
 * 공식 3단계:
 *   ① POST {base}/{ig_user_id}/media        (image_url | media_type=REELS + video_url · caption · share_to_feed)  → 컨테이너 생성
 *   ② GET  {base}/{creation_id}?fields=status_code  → FINISHED 될 때까지 폴링
 *        · IMAGE: 최대 10회 × 3초 / REELS: 영상 처리에 시간이 더 걸려 최대 20회 × 5초
 *   ③ POST {base}/{ig_user_id}/media_publish (creation_id)                     → 게시
 *
 * 안전장치
 *   - 기본은 항상 드라이런. `--dry-run=false` + 아래 3개 환경변수가 "모두" 있을 때만 실제 API 를 부른다.
 *       ENABLE_IG_PUBLISH=true   IG_USER_ID=...   IG_ACCESS_TOKEN=...
 *     하나라도 없으면 조용히 드라이런으로 끝난다(종료코드 0 · 네트워크 호출 0).
 *   - 인스타는 공개 HTTPS 미디어 URL 이 필요하다.
 *     · IMAGE — **JPEG 만 지원**. 발행 전에 GET 해서 200 · image/jpeg · 크기 > 0 확인(최대 12회 · 5초).
 *     · REELS — MP4. 발행 전에 GET 해서 200 · video/mp4 또는 application/octet-stream(GitHub raw) · 크기 > 0
 *       · MP4 시그니처(ftyp) 확인(최대 12회 · 5초).
 *   - raw.githubusercontent.com URL 은 CDN 캐시(약 5분)가 있어 자동으로 `?v=<타임스탬프>` 캐시 버스터를 붙인다.
 *   - API 버전·호스트는 기본 v27.0 · https://graph.instagram.com (IG_API_VERSION · IG_GRAPH_BASE 로 변경 가능).
 *
 * 사용법:
 *   node collector/ig_publish.mjs --image=downloads/ig_morning.jpg --caption-file=downloads/ig_morning_caption.txt   # 드라이런
 *   node collector/ig_publish.mjs --image-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/morning.jpg \
 *        --caption-file=downloads/ig_morning_caption.txt --dry-run=false
 *   node collector/ig_publish.mjs --media-type=REELS --video=downloads/ig_morning.mp4 \
 *        --caption-file=downloads/ig_morning_caption.txt                                   # REELS 드라이런
 *   node collector/ig_publish.mjs --media-type=REELS \
 *        --video-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/morning.mp4 \
 *        --caption-file=downloads/ig_morning_caption.txt --dry-run=false
 */

import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_GRAPH_BASE = 'https://graph.instagram.com';
export const DEFAULT_API_VERSION = 'v27.0';
export const MAX_CAPTION_CHARS = 2200; // Instagram 캡션 한도
export const CONTAINER_POLL_ATTEMPTS = 10;
export const CONTAINER_POLL_INTERVAL_MS = 3000;
export const PUBLISH_RETRY_ATTEMPTS = 3;
export const PUBLISH_RETRY_BACKOFF_MS = 3000;
export const IMAGE_CHECK_ATTEMPTS = 12;
export const IMAGE_CHECK_INTERVAL_MS = 5000;
/* REELS — 영상 컨테이너는 처리 시간이 더 걸려 폴링 여유를 늘린다(20회 × 5초 = 최대 약 100초) */
export const REELS_MEDIA_TYPE = 'REELS';
export const REELS_POLL_ATTEMPTS = 20;
export const REELS_POLL_INTERVAL_MS = 5000;
export const VIDEO_CHECK_ATTEMPTS = 12;
export const VIDEO_CHECK_INTERVAL_MS = 5000;
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'application/octet-stream', 'binary/octet-stream'];

const UA = 'Mozilla/5.0 (compatible; oneultop-ig-publish/1.0)';

const hasValue = (v) => typeof v === 'string' && v.trim().length > 0;

function graphBase(env = process.env) {
  const b = hasValue(env?.IG_GRAPH_BASE) ? String(env.IG_GRAPH_BASE).trim() : DEFAULT_GRAPH_BASE;
  return b.replace(/\/+$/, '');
}

function apiVersion(env = process.env) {
  return hasValue(env?.IG_API_VERSION) ? String(env.IG_API_VERSION).trim() : DEFAULT_API_VERSION;
}

/** 세 조건(스위치 + IG_USER_ID + IG_ACCESS_TOKEN)이 모두 참일 때만 true */
export function shouldPublish(env = process.env) {
  return env?.ENABLE_IG_PUBLISH === 'true' &&
    hasValue(env?.IG_USER_ID) &&
    hasValue(env?.IG_ACCESS_TOKEN);
}

/** 실행 모드 결정: 기본은 항상 드라이런, --dry-run=false + 환경변수 3개일 때만 발행 */
export function resolvePublishMode({ dryRun = true, env = process.env } = {}) {
  if (dryRun) return { publish: false, mode: 'dry-run', reason: '드라이런(기본)' };
  if (env?.ENABLE_IG_PUBLISH !== 'true') return { publish: false, mode: 'dry-run', reason: 'ENABLE_IG_PUBLISH가 true가 아님' };
  if (!hasValue(env?.IG_USER_ID) || !hasValue(env?.IG_ACCESS_TOKEN)) {
    return { publish: false, mode: 'dry-run', reason: 'IG_USER_ID / IG_ACCESS_TOKEN 없음' };
  }
  return { publish: true, mode: 'publish', reason: '발행 스위치 ON' };
}

/**
 * raw.githubusercontent.com 은 CDN 캐시(~5분)가 있어 방금 올린 이미지가 늦게 보일 수 있다.
 * 같은 호스트 URL 이면 `?v=<stamp>` 를 붙여 캐시를 피한다. 다른 호스트는 그대로 둔다.
 */
export function addCacheBuster(imageUrl, stamp) {
  const raw = String(imageUrl ?? '').trim();
  if (!raw) return raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  if (u.hostname.toLowerCase() !== 'raw.githubusercontent.com') return raw;
  if (stamp == null || String(stamp).trim() === '') return raw;
  u.searchParams.set('v', String(stamp));
  return u.toString();
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJsonSafe(res) {
  try {
    return typeof res?.json === 'function' ? await res.json() : null;
  } catch {
    return null;
  }
}

function apiError(data, res) {
  const e = data?.error;
  return {
    status: res?.status ?? null,
    error: e?.message || (res?.status ? `HTTP ${res.status}` : '알 수 없음'),
    type: e?.type || null,
    code: e?.code ?? null,
    subcode: e?.error_subcode ?? null,
  };
}

/**
 * 발행 전에 이미지 URL 이 공개로 열리고 JPEG 인지 확인한다(방금 feed 브랜치에 올린 파일 반영 대기 포함).
 * @returns {Promise<{ok:boolean, status?:number, contentType?:string, bytes?:number, attempts:number, error?:string}>}
 */
export async function verifyImageUrl(imageUrl, {
  fetchImpl = globalThis.fetch,
  attempts = IMAGE_CHECK_ATTEMPTS,
  intervalMs = IMAGE_CHECK_INTERVAL_MS,
  sleep = defaultSleep,
  timeoutMs = 20000,
} = {}) {
  if (typeof fetchImpl !== 'function') return { ok: false, attempts: 0, error: 'fetch를 쓸 수 없습니다' };
  if (!/^https:\/\//i.test(String(imageUrl ?? ''))) {
    return { ok: false, attempts: 0, error: 'https:// 공개 이미지 URL 이어야 합니다' };
  }
  let last = { ok: false, attempts: 0, error: '확인하지 못했습니다' };
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt++) {
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const res = await fetchImpl(imageUrl, { headers: { 'user-agent': UA, accept: 'image/jpeg,image/*;q=0.8,*/*;q=0.5' }, signal });
      if (res?.ok) {
        const ct = String(res.headers?.get?.('content-type') || '');
        const buf = typeof res.arrayBuffer === 'function' ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
        if (!/^image\/jpe?g/i.test(ct)) {
          last = { ok: false, status: res.status, contentType: ct, bytes: buf.length, attempts: attempt, error: `JPEG 가 아닙니다(content-type: ${ct || '없음'}) — 인스타는 JPEG 만 지원` };
        } else if (!buf.length) {
          last = { ok: false, status: res.status, contentType: ct, bytes: 0, attempts: attempt, error: '빈 이미지' };
        } else {
          return { ok: true, status: res.status, contentType: ct, bytes: buf.length, attempts: attempt };
        }
      } else {
        last = { ok: false, status: res?.status ?? null, attempts: attempt, error: `HTTP ${res?.status ?? '?'}` };
      }
    } catch (err) {
      last = { ok: false, attempts: attempt, error: err?.message || String(err) };
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ok: false, timedOut: true };
}

/** REELS 동영상 URL 이 허용 content-type 인지 (video/mp4 · GitHub raw 의 application/octet-stream) */
export function isAllowedVideoContentType(contentType) {
  const ct = String(contentType ?? '').split(';')[0].trim().toLowerCase();
  return VIDEO_CONTENT_TYPES.includes(ct);
}

/** MP4 파일 시그니처 — 4~8바이트가 'ftyp' */
export function hasMp4Signature(buf) {
  return Boolean(buf) && typeof buf.length === 'number' && buf.length >= 12 &&
    Buffer.from(buf).subarray(4, 8).toString('latin1') === 'ftyp';
}

/**
 * 발행 전에 REELS 동영상 URL 이 공개로 열리고 MP4 인지 확인한다(방금 feed 브랜치에 올린 파일 반영 대기 포함).
 *   · https:// 여야 함
 *   · 200 OK · content-type = video/mp4 또는 application/octet-stream (GitHub raw)
 *   · 크기 > 0 · MP4 시그니처(ftyp) 확인 — HTML 오류 페이지가 200 으로 오는 경우를 걸러낸다
 * @returns {Promise<{ok:boolean, status?:number, contentType?:string, bytes?:number, attempts:number, error?:string}>}
 */
export async function verifyVideoUrl(videoUrl, {
  fetchImpl = globalThis.fetch,
  attempts = VIDEO_CHECK_ATTEMPTS,
  intervalMs = VIDEO_CHECK_INTERVAL_MS,
  sleep = defaultSleep,
  timeoutMs = 30000,
} = {}) {
  if (typeof fetchImpl !== 'function') return { ok: false, attempts: 0, error: 'fetch를 쓸 수 없습니다' };
  if (!/^https:\/\//i.test(String(videoUrl ?? ''))) {
    return { ok: false, attempts: 0, error: 'https:// 공개 동영상 URL 이어야 합니다' };
  }
  let last = { ok: false, attempts: 0, error: '확인하지 못했습니다' };
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt++) {
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const res = await fetchImpl(videoUrl, { headers: { 'user-agent': UA, accept: 'video/mp4,*/*;q=0.5' }, signal });
      if (res?.ok) {
        const ct = String(res.headers?.get?.('content-type') || '');
        const buf = typeof res.arrayBuffer === 'function' ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
        if (!isAllowedVideoContentType(ct)) {
          last = { ok: false, status: res.status, contentType: ct, bytes: buf.length, attempts: attempt, error: `MP4 가 아닙니다(content-type: ${ct || '없음'}) — video/mp4 또는 application/octet-stream 이어야 함` };
        } else if (!buf.length) {
          last = { ok: false, status: res.status, contentType: ct, bytes: 0, attempts: attempt, error: '빈 동영상' };
        } else if (!hasMp4Signature(buf)) {
          last = { ok: false, status: res.status, contentType: ct, bytes: buf.length, attempts: attempt, error: 'MP4 시그니처(ftyp)가 아닙니다 — HTML 오류 페이지가 내려온 것으로 보입니다' };
        } else {
          return { ok: true, status: res.status, contentType: ct, bytes: buf.length, attempts: attempt };
        }
      } else {
        last = { ok: false, status: res?.status ?? null, attempts: attempt, error: `HTTP ${res?.status ?? '?'}` };
      }
    } catch (err) {
      last = { ok: false, attempts: attempt, error: err?.message || String(err) };
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ok: false, timedOut: true };
}

/**
 * 컨테이너 상태 폴링 — GET {base}/{creation_id}?fields=status_code,status
 *   FINISHED·PUBLISHED → 준비 완료 / ERROR·EXPIRED → 즉시 중단 / IN_PROGRESS → 재시도
 *   429·5xx·네트워크 오류 → 재시도 / 그 밖의 4xx(필드 미지원 등) → 폴링을 건너뛰고 게시 시도
 */
export async function waitForContainerReady(creationId, {
  token,
  base = DEFAULT_GRAPH_BASE,
  version = DEFAULT_API_VERSION,
  headers = {},
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  attempts = CONTAINER_POLL_ATTEMPTS,
  intervalMs = CONTAINER_POLL_INTERVAL_MS,
} = {}) {
  let last = { ready: false, error: null, status: null, attempts: 0 };
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt++) {
    const url = `${base}/${version}/${encodeURIComponent(String(creationId))}?fields=status_code,status&access_token=${encodeURIComponent(token)}`;
    let res = null;
    let data = null;
    try {
      res = await fetchImpl(url, { method: 'GET', headers });
      data = await readJsonSafe(res);
    } catch (err) {
      last = { ready: false, transient: true, error: err?.message || String(err), attempts: attempt };
      if (attempt < attempts) await sleep(intervalMs);
      continue;
    }
    if (res?.ok) {
      const status = String(data?.status_code ?? '').toUpperCase();
      if (status === 'ERROR' || status === 'EXPIRED') {
        return {
          ready: false, fatal: true, status, attempts: attempt,
          error: data?.status || data?.error?.message || `컨테이너 상태 ${status}`,
        };
      }
      if (status === 'FINISHED' || status === 'PUBLISHED' || status === 'READY') {
        return { ready: true, status, attempts: attempt };
      }
      last = { ready: false, status: status || 'UNKNOWN', error: data?.error?.message || null, attempts: attempt };
    } else {
      const status = res?.status ?? null;
      const msg = data?.error?.message || (status ? `HTTP ${status}` : null);
      last = { ready: false, httpStatus: status, status: null, error: msg, attempts: attempt };
      if (status && status !== 404 && status !== 429 && status < 500) {
        return { ready: false, skipPoll: true, httpStatus: status, error: msg, attempts: attempt };
      }
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ready: false, timedOut: true };
}

/** 게시 실패가 일시적(컨테이너 준비 지연·레이트리밋·서버 오류)인지 판단 */
export function isTransientPublishError(status, message, code) {
  if (status === 404 || status === 429 || status >= 500) return true;
  const msg = `${message ?? ''} ${code ?? ''}`.toLowerCase();
  return /does not exist|not exist|in[_\s-]?progress|not ready|try again|temporar|unavailable|timeout|processing/.test(msg);
}

/**
 * 공통 발행 파이프라인 (컨테이너 생성 → status_code 폴링 → media_publish).
 *   · IMAGE: POST /media { image_url, caption, access_token }
 *   · REELS: POST /media { media_type=REELS, video_url, caption, share_to_feed=true, access_token }
 * 가드(shouldPublish)가 false 면 fetch 를 "절대" 호출하지 않고 skipped 로 끝난다.
 */
async function publishContainer({
  kind, // 'image' | 'reels'
  mediaUrl,
  caption,
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  pollAttempts,
  pollIntervalMs,
  publishRetries = PUBLISH_RETRY_ATTEMPTS,
  retryBackoffMs = PUBLISH_RETRY_BACKOFF_MS,
  shareToFeed = true,
} = {}) {
  const isReels = kind === 'reels';
  if (!shouldPublish(env)) {
    return { ok: false, skipped: true, reason: '발행 스위치 OFF 또는 Instagram 인증 정보 없음' };
  }
  const url = String(mediaUrl ?? '').trim();
  if (!/^https:\/\//i.test(url)) {
    return { ok: false, skipped: true, reason: isReels ? '공개 https video_url 이 필요합니다' : '공개 https image_url 이 필요합니다' };
  }
  const body = String(caption ?? '').trim();
  if (!body) return { ok: false, skipped: true, reason: '빈 캡션은 발행하지 않습니다' };
  if ([...body].length > MAX_CAPTION_CHARS) {
    return { ok: false, skipped: true, reason: `캡션 길이 초과(${[...body].length} > ${MAX_CAPTION_CHARS})` };
  }
  if (typeof fetchImpl !== 'function') return { ok: false, skipped: true, reason: 'fetch를 쓸 수 없습니다' };

  const base = graphBase(env);
  const version = apiVersion(env);
  const userId = encodeURIComponent(String(env.IG_USER_ID).trim());
  const token = String(env.IG_ACCESS_TOKEN).trim();
  const headers = { Authorization: `Bearer ${token}` };
  const formHeaders = { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' };

  // 1) 미디어 컨테이너 생성 — Instagram 서버가 media URL 을 직접 내려받는다
  const fields = isReels
    ? { media_type: REELS_MEDIA_TYPE, video_url: url, caption: body, share_to_feed: shareToFeed ? 'true' : 'false', access_token: token }
    : { image_url: url, caption: body, access_token: token };
  const createRes = await fetchImpl(`${base}/${version}/${userId}/media`, {
    method: 'POST',
    headers: formHeaders,
    body: new URLSearchParams(fields).toString(),
  });
  const created = await readJsonSafe(createRes);
  if (!createRes.ok || !created?.id) {
    return { ok: false, step: 'create', ...apiError(created, createRes) };
  }

  // 2) 컨테이너 준비 대기 (status_code 폴링 — IMAGE 10회×3초 / REELS 20회×5초)
  const attempts = Math.max(1, Number(pollAttempts) || (isReels ? REELS_POLL_ATTEMPTS : CONTAINER_POLL_ATTEMPTS));
  const interval = Math.max(0, Number(pollIntervalMs ?? (isReels ? REELS_POLL_INTERVAL_MS : CONTAINER_POLL_INTERVAL_MS)));
  const ready = await waitForContainerReady(created.id, {
    token, base, version, headers, fetchImpl, sleep, attempts, intervalMs: interval,
  });
  if (ready.fatal) {
    return {
      ok: false, step: 'container', status: ready.status, creationId: created.id,
      error: ready.error || `컨테이너 상태 ${ready.status}`, attempts: ready.attempts,
    };
  }

  // 3) 게시 — 일시 오류(준비 지연·429·5xx)면 백오프 후 최대 3회
  let lastErr = null;
  let attempted = 0;
  for (let attempt = 1; attempt <= Math.max(1, publishRetries); attempt++) {
    attempted = attempt;
    const publishRes = await fetchImpl(`${base}/${version}/${userId}/media_publish`, {
      method: 'POST',
      headers: formHeaders,
      body: new URLSearchParams({ creation_id: String(created.id), access_token: token }).toString(),
    });
    const published = await readJsonSafe(publishRes);
    if (publishRes.ok && published?.id) {
      return {
        ok: true,
        mediaType: isReels ? REELS_MEDIA_TYPE : 'IMAGE',
        id: published.id,
        creationId: created.id,
        attempts: attempt,
        waitedPolls: ready.attempts || 0,
        containerStatus: ready.status || null,
        configIssue: published.config_issue || null,
      };
    }
    const err = apiError(published, publishRes);
    lastErr = err;
    const transient = isTransientPublishError(err.status, err.error, err.code);
    if (!transient || attempt >= publishRetries) break;
    await sleep(retryBackoffMs);
  }
  return {
    ok: false,
    step: 'publish',
    status: lastErr?.status ?? null,
    creationId: created.id,
    error: lastErr?.error || '알 수 없음',
    code: lastErr?.code ?? null,
    attempts: attempted,
    pollTimedOut: Boolean(ready.timedOut),
  };
}

/**
 * Instagram 이미지 게시 (컨테이너 생성 → status_code 폴링 → media_publish).
 * 가드(shouldPublish)가 false 면 fetch 를 "절대" 호출하지 않고 skipped 로 끝난다.
 */
export async function publishImage({
  imageUrl,
  caption,
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  pollAttempts = CONTAINER_POLL_ATTEMPTS,
  pollIntervalMs = CONTAINER_POLL_INTERVAL_MS,
  publishRetries = PUBLISH_RETRY_ATTEMPTS,
  retryBackoffMs = PUBLISH_RETRY_BACKOFF_MS,
} = {}) {
  return publishContainer({
    kind: 'image', mediaUrl: imageUrl, caption, env, fetchImpl, sleep,
    pollAttempts, pollIntervalMs, publishRetries, retryBackoffMs,
  });
}

/**
 * Instagram Reels 게시 (media_type=REELS · video_url · share_to_feed=true).
 * IMAGE 와 같은 3단계지만 영상 처리 폴링을 더 오래 기다린다(기본 20회 × 5초).
 */
export async function publishVideo({
  videoUrl,
  caption,
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  pollAttempts = REELS_POLL_ATTEMPTS,
  pollIntervalMs = REELS_POLL_INTERVAL_MS,
  publishRetries = PUBLISH_RETRY_ATTEMPTS,
  retryBackoffMs = PUBLISH_RETRY_BACKOFF_MS,
  shareToFeed = true,
} = {}) {
  return publishContainer({
    kind: 'reels', mediaUrl: videoUrl, caption, env, fetchImpl, sleep,
    pollAttempts, pollIntervalMs, publishRetries, retryBackoffMs, shareToFeed,
  });
}

/* ────────────────────────── CLI ────────────────────────── */

export function parseArgs(argv = []) {
  const out = {
    imageUrl: null, image: null, videoUrl: null, video: null, mediaType: null,
    caption: null, captionFile: null,
    dryRun: true, cacheBust: null, skipImageCheck: false, skipVideoCheck: false, help: false,
  };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--dry-run=false' || a === '--publish') out.dryRun = false;
    else if (a === '--skip-image-check') out.skipImageCheck = true;
    else if (a === '--skip-video-check') out.skipVideoCheck = true;
    else if (a.startsWith('--image-url=')) out.imageUrl = a.slice('--image-url='.length);
    else if (a === '--image-url') out.imageUrl = tokens[++i] ?? null;
    else if (a.startsWith('--image=')) out.image = a.slice('--image='.length);
    else if (a === '--image') out.image = tokens[++i] ?? null;
    else if (a.startsWith('--video-url=')) out.videoUrl = a.slice('--video-url='.length);
    else if (a === '--video-url') out.videoUrl = tokens[++i] ?? null;
    else if (a.startsWith('--video=')) out.video = a.slice('--video='.length);
    else if (a === '--video') out.video = tokens[++i] ?? null;
    else if (a.startsWith('--media-type=')) out.mediaType = a.slice('--media-type='.length);
    else if (a === '--media-type') out.mediaType = tokens[++i] ?? null;
    else if (a.startsWith('--caption=')) out.caption = a.slice('--caption='.length);
    else if (a === '--caption') out.caption = tokens[++i] ?? null;
    else if (a.startsWith('--caption-file=')) out.captionFile = a.slice('--caption-file='.length);
    else if (a === '--caption-file') out.captionFile = tokens[++i] ?? null;
    else if (a.startsWith('--cache-bust=')) out.cacheBust = a.slice('--cache-bust='.length);
    else if (a === '--cache-bust') out.cacheBust = tokens[++i] ?? null;
  }
  return out;
}

/** 미디어 타입 결정 — 기본 IMAGE, --media-type=REELS 또는 --video-url 단독이면 REELS */
export function resolveMediaType({ mediaType = null, videoUrl = null, imageUrl = null } = {}) {
  const raw = String(mediaType ?? '').trim().toUpperCase();
  if (!raw) {
    if (videoUrl && !imageUrl) return { mediaType: REELS_MEDIA_TYPE, valid: true };
    return { mediaType: 'IMAGE', valid: true };
  }
  if (raw === 'IMAGE' || raw === REELS_MEDIA_TYPE) return { mediaType: raw, valid: true };
  return { mediaType: raw, valid: false };
}

function usage() {
  return [
    'Instagram(@oneultop.kr) 자동 발행 — Meta Instagram API (graph.instagram.com · Instagram Login)',
    '  [IMAGE] node collector/ig_publish.mjs --image=downloads/ig_morning.jpg --caption-file=downloads/ig_morning_caption.txt   # 드라이런(기본)',
    '  [IMAGE] node collector/ig_publish.mjs --image-url=https://raw.githubusercontent.com/.../feed/ig/morning.jpg \\',
    '       --caption-file=downloads/ig_morning_caption.txt --dry-run=false',
    '  [REELS] node collector/ig_publish.mjs --media-type=REELS --video=downloads/ig_morning.mp4 \\',
    '       --caption-file=downloads/ig_morning_caption.txt   # REELS 드라이런',
    '  [REELS] node collector/ig_publish.mjs --media-type=REELS \\',
    '       --video-url=https://raw.githubusercontent.com/.../feed/ig/morning.mp4 \\',
    '       --caption-file=downloads/ig_morning_caption.txt --dry-run=false',
    '  옵션: --image-url=URL --video-url=URL --media-type=IMAGE|REELS --cache-bust=값 --skip-image-check --skip-video-check --caption="..."',
    '  실제 발행: --dry-run=false + ENABLE_IG_PUBLISH=true + IG_USER_ID + IG_ACCESS_TOKEN',
    `  선택: IG_GRAPH_BASE(기본 ${DEFAULT_GRAPH_BASE}) · IG_API_VERSION(기본 ${DEFAULT_API_VERSION})`,
  ].join('\n');
}

export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(usage());
    return 0;
  }
  const stdout = deps.stdout || console.log;
  const stderr = deps.stderr || console.error;

  let caption = args.caption;
  if (caption == null && args.captionFile) {
    try {
      caption = readFileSync(path.resolve(args.captionFile), 'utf8');
    } catch (err) {
      stderr(`[ig_publish] 캡션 파일을 읽지 못했습니다: ${args.captionFile} (${err?.message || err})`);
      return 1;
    }
  }
  caption = String(caption ?? '').replace(/\r\n/g, '\n').trim();

  const media = resolveMediaType({ mediaType: args.mediaType, videoUrl: args.videoUrl, imageUrl: args.imageUrl });
  if (!media.valid) {
    stderr(`[ig_publish] --media-type 은 IMAGE 또는 REELS 여야 합니다 (받은 값: ${args.mediaType})`);
    return 1;
  }
  const isReels = media.mediaType === REELS_MEDIA_TYPE;
  const verdict = resolvePublishMode({ dryRun: args.dryRun, env });
  const base = graphBase(env);
  const version = apiVersion(env);
  const rawImageUrl = !isReels && args.imageUrl ? String(args.imageUrl).trim() : '';
  const rawVideoUrl = isReels && args.videoUrl ? String(args.videoUrl).trim() : '';
  const stamp = args.cacheBust || String(Math.floor(Date.now() / 1000));
  const finalImageUrl = addCacheBuster(rawImageUrl, stamp);
  const finalVideoUrl = addCacheBuster(rawVideoUrl, stamp);
  const captionChars = [...caption].length;
  const hashtags = (caption.match(/#[^\s#]+/g) || []).length;

  if (verdict.publish) {
    if (isReels) {
      if (!rawVideoUrl || !/^https:\/\//i.test(rawVideoUrl)) {
        stderr('[ig_publish] 발행에는 공개 https --video-url 이 필요합니다 (feed 브랜치에 올린 MP4 URL)');
        return 1;
      }
      if (!args.skipVideoCheck) {
        const check = await verifyVideoUrl(finalVideoUrl, { fetchImpl: deps.fetchImpl, sleep: deps.sleep });
        if (!check.ok) {
          stderr(`[ig_publish] 동영상 URL 확인 실패: ${finalVideoUrl} (${check.error || '알 수 없음'}, ${check.attempts}회 시도)`);
          return 1;
        }
        stdout(`[ig_publish] 동영상 URL 확인: HTTP ${check.status} · ${check.contentType} · ${Number(check.bytes).toLocaleString('en-US')} bytes (${check.attempts}회차)`);
      }
      const pub = await publishVideo({
        videoUrl: finalVideoUrl, caption, env, fetchImpl: deps.fetchImpl, sleep: deps.sleep,
      });
      if (!pub.ok) {
        if (pub.skipped) {
          stdout(`[ig_publish] 드라이런으로 안전 종료: ${pub.reason}`);
          return 0;
        }
        stderr(`[ig_publish] REELS 발행 실패(${pub.step || 'guard'}): ${pub.error}${pub.status ? ` (HTTP ${pub.status})` : ''}`);
        return 1;
      }
      stdout(`[ig_publish] REELS 발행 완료: Instagram media id ${pub.id} · creation_id=${pub.creationId} · 폴링 ${pub.waitedPolls}회 · 게시 시도 ${pub.attempts}회`);
      if (pub.configIssue) stderr(`[ig_publish] 주의: 게시는 됐지만 일부 설정이 빠졌습니다(config_issue=${pub.configIssue})`);
      return 0;
    }
    if (!rawImageUrl || !/^https:\/\//i.test(rawImageUrl)) {
      stderr('[ig_publish] 발행에는 공개 https --image-url 이 필요합니다 (feed 브랜치에 올린 JPEG URL)');
      return 1;
    }
    if (!args.skipImageCheck) {
      const check = await verifyImageUrl(finalImageUrl, { fetchImpl: deps.fetchImpl, sleep: deps.sleep });
      if (!check.ok) {
        stderr(`[ig_publish] 이미지 URL 확인 실패: ${finalImageUrl} (${check.error || '알 수 없음'}, ${check.attempts}회 시도)`);
        return 1;
      }
      stdout(`[ig_publish] 이미지 URL 확인: HTTP ${check.status} · ${check.contentType} · ${Number(check.bytes).toLocaleString('en-US')} bytes (${check.attempts}회차)`);
    }
    const pub = await publishImage({
      imageUrl: finalImageUrl, caption, env, fetchImpl: deps.fetchImpl, sleep: deps.sleep,
    });
    if (!pub.ok) {
      if (pub.skipped) {
        stdout(`[ig_publish] 드라이런으로 안전 종료: ${pub.reason}`);
        return 0;
      }
      stderr(`[ig_publish] 발행 실패(${pub.step || 'guard'}): ${pub.error}${pub.status ? ` (HTTP ${pub.status})` : ''}`);
      return 1;
    }
    stdout(`[ig_publish] 발행 완료: Instagram media id ${pub.id} · creation_id=${pub.creationId} · 폴링 ${pub.waitedPolls}회 · 게시 시도 ${pub.attempts}회`);
    if (pub.configIssue) stderr(`[ig_publish] 주의: 게시는 됐지만 일부 설정이 빠졌습니다(config_issue=${pub.configIssue})`);
    return 0;
  }

  /* 드라이런 — 네트워크 호출 없음 */
  stdout('[ig_publish] 드라이런 — 실제 API 호출 없음');
  stdout(`  사유: ${verdict.reason}`);
  stdout(`  미디어 타입: ${media.mediaType}`);
  stdout(`  엔드포인트: ${base}/${version}/{IG_USER_ID}/media → /media_publish`);
  if (isReels) {
    if (rawVideoUrl) stdout(`  video_url: ${finalVideoUrl}`);
    else if (args.video) {
      const videoPath = path.resolve(args.video);
      let bytes = 0;
      try {
        const st = statSync(videoPath);
        if (st.isFile()) bytes = st.size;
      } catch {
        bytes = 0;
      }
      if (bytes <= 0) {
        stderr(`[ig_publish] 드라이런 검증 실패: 로컬 동영상이 없거나 비어 있습니다: ${videoPath}`);
        return 1;
      }
      stdout(`  동영상(로컬): ${videoPath} (${bytes.toLocaleString('en-US')} bytes · 스펙은 ig_reels.mjs 가 ffprobe 로 검증)`);
    } else stdout('  동영상: (지정 없음)');
  } else if (rawImageUrl) stdout(`  image_url: ${finalImageUrl}`);
  else if (args.image) stdout(`  이미지(로컬): ${path.resolve(args.image)} (드라이런에서는 로컬 경로로 충분)`);
  else stdout('  이미지: (지정 없음)');
  stdout(`  캡션: ${captionChars}/${MAX_CAPTION_CHARS}자 · 해시태그 ${hashtags}개`);
  if (caption) {
    stdout('--- 캡션 ---');
    stdout(caption);
    stdout('------------');
  }
  return 0;
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; }).catch((err) => {
    console.error(`[ig_publish] 예기치 못한 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}
