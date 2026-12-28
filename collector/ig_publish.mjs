#!/usr/bin/env node
/**
 * Instagram(@oneultop.kr) 자동 발행 — Meta Instagram API (Instagram API with Instagram Login · graph.instagram.com)
 * ---------------------------------------------------------------------------------------
 * 공식 3단계:
 *   ① POST {base}/{ig_user_id}/media        (image_url · caption)            → 컨테이너 생성
 *   ② GET  {base}/{creation_id}?fields=status_code  → FINISHED 될 때까지 폴링(최대 10회 · 3초 간격)
 *   ③ POST {base}/{ig_user_id}/media_publish (creation_id)                     → 게시
 *
 * 안전장치
 *   - 기본은 항상 드라이런. `--dry-run=false` + 아래 3개 환경변수가 "모두" 있을 때만 실제 API 를 부른다.
 *       ENABLE_IG_PUBLISH=true   IG_USER_ID=...   IG_ACCESS_TOKEN=...
 *     하나라도 없으면 조용히 드라이런으로 끝난다(종료코드 0 · 네트워크 호출 0).
 *   - 인스타는 공개 HTTPS 이미지 URL 이 필요하고 **JPEG 만 지원**한다(2026 Meta 문서).
 *     발행 전에 image_url 을 실제로 GET 해서 200 · image/jpeg · 크기 > 0 인지 확인한다(최대 12회 · 5초).
 *   - raw.githubusercontent.com URL 은 CDN 캐시(약 5분)가 있어 자동으로 `?v=<타임스탬프>` 캐시 버스터를 붙인다.
 *   - API 버전·호스트는 기본 v27.0 · https://graph.instagram.com (IG_API_VERSION · IG_GRAPH_BASE 로 변경 가능).
 *
 * 사용법:
 *   node collector/ig_publish.mjs --image=downloads/ig_morning.jpg --caption-file=downloads/ig_morning_caption.txt   # 드라이런
 *   node collector/ig_publish.mjs --image-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/morning.jpg \
 *        --caption-file=downloads/ig_morning_caption.txt --dry-run=false
 */

import { readFileSync } from 'node:fs';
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
  if (!shouldPublish(env)) {
    return { ok: false, skipped: true, reason: '발행 스위치 OFF 또는 Instagram 인증 정보 없음' };
  }
  const url = String(imageUrl ?? '').trim();
  if (!/^https:\/\//i.test(url)) {
    return { ok: false, skipped: true, reason: '공개 https image_url 이 필요합니다' };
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

  // 1) 미디어 컨테이너 생성 — Instagram 서버가 image_url 을 직접 내려받는다
  const createRes = await fetchImpl(`${base}/${version}/${userId}/media`, {
    method: 'POST',
    headers: formHeaders,
    body: new URLSearchParams({ image_url: url, caption: body, access_token: token }).toString(),
  });
  const created = await readJsonSafe(createRes);
  if (!createRes.ok || !created?.id) {
    return { ok: false, step: 'create', ...apiError(created, createRes) };
  }

  // 2) 컨테이너 준비 대기 (status_code 폴링 — 최대 10회 · 3초 간격)
  const ready = await waitForContainerReady(created.id, {
    token, base, version, headers, fetchImpl, sleep, attempts: pollAttempts, intervalMs: pollIntervalMs,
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

/* ────────────────────────── CLI ────────────────────────── */

export function parseArgs(argv = []) {
  const out = {
    imageUrl: null, image: null, caption: null, captionFile: null,
    dryRun: true, cacheBust: null, skipImageCheck: false, help: false,
  };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--dry-run=false' || a === '--publish') out.dryRun = false;
    else if (a === '--skip-image-check') out.skipImageCheck = true;
    else if (a.startsWith('--image-url=')) out.imageUrl = a.slice('--image-url='.length);
    else if (a === '--image-url') out.imageUrl = tokens[++i] ?? null;
    else if (a.startsWith('--image=')) out.image = a.slice('--image='.length);
    else if (a === '--image') out.image = tokens[++i] ?? null;
    else if (a.startsWith('--caption=')) out.caption = a.slice('--caption='.length);
    else if (a === '--caption') out.caption = tokens[++i] ?? null;
    else if (a.startsWith('--caption-file=')) out.captionFile = a.slice('--caption-file='.length);
    else if (a === '--caption-file') out.captionFile = tokens[++i] ?? null;
    else if (a.startsWith('--cache-bust=')) out.cacheBust = a.slice('--cache-bust='.length);
    else if (a === '--cache-bust') out.cacheBust = tokens[++i] ?? null;
  }
  return out;
}

function usage() {
  return [
    'Instagram(@oneultop.kr) 자동 발행 — Meta Instagram API (graph.instagram.com · Instagram Login)',
    '  node collector/ig_publish.mjs --image=downloads/ig_morning.jpg --caption-file=downloads/ig_morning_caption.txt   # 드라이런(기본)',
    '  node collector/ig_publish.mjs --image-url=https://raw.githubusercontent.com/.../feed/ig/morning.jpg \\',
    '       --caption-file=downloads/ig_morning_caption.txt --dry-run=false',
    '  옵션: --image-url=URL --cache-bust=값 --skip-image-check --caption="..."',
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

  const verdict = resolvePublishMode({ dryRun: args.dryRun, env });
  const base = graphBase(env);
  const version = apiVersion(env);
  const rawImageUrl = args.imageUrl ? String(args.imageUrl).trim() : '';
  const finalImageUrl = addCacheBuster(rawImageUrl, args.cacheBust || String(Math.floor(Date.now() / 1000)));
  const captionChars = [...caption].length;
  const hashtags = (caption.match(/#[^\s#]+/g) || []).length;

  if (verdict.publish) {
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
  stdout(`  엔드포인트: ${base}/${version}/{IG_USER_ID}/media → /media_publish`);
  if (rawImageUrl) stdout(`  image_url: ${finalImageUrl}`);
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
