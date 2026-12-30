#!/usr/bin/env node
/**
 * 오늘의탑 · 오늘의쇼핑 — Instagram Reels (1080×1920 · 9:16 · 7초) 합성기
 * ---------------------------------------------------------------------------------------
 * 기존 ig_card.mjs 가 만든 1080×1350(4:5) 카드 PNG 를 그대로 재사용해서,
 * Higgsfield 공용 무드 루프 배경(collector/assets/reels_bg_<mode>.mp4) 위에
 * 7초 세로 릴스 MP4 (H.264 · yuv420p · 30fps · AAC 무음 · faststart) 를 합성한다.
 *
 * 원칙
 *   - 한글 텍스트는 ig_card.mjs 가 이미 Pretendard 로 렌더한 PNG 안에 들어 있으므로
 *     이 단계에서는 글자를 다시 그리지 않는다 → 한글 깨짐 위험 0%.
 *   - 배경은 루프(-stream_loop -1) 재생하며, 흐림(boxblur) + 모드별 틴트로 카드 가독성을 확보한다.
 *     · morning(오늘의탑)   — 짙은 남색 보케 배경 위에 어두운 틴트를 한 겹
 *     · evening(오늘의쇼핑) — 밝은 하늘·유리 배경 위에 밝은 화이트 틴트를 한 겹
 *   - 카드는 0~0.7초 동안 살짝 작게·아래에서(0.92배 → 0.97배, +28px → 0px) 부드럽게 떠오르며
 *     페이드인되고, 그림자도 함께 움직인다. 이후에는 배경 루프 모션만 이어진다.
 *   - 결과물은 ffprobe 로 스펙(1080×1920 · h264 · yuv420p · 30fps · AAC · 목표 길이 ±0.35초)과
 *     faststart(moov 원자가 mdat 보다 앞) 를 확인한 뒤에만 성공으로 끝낸다.
 *
 * 사용법:
 *   node collector/ig_reels.mjs --mode=morning --card=downloads/ig_morning.png --out=downloads/ig_morning.mp4
 *   node collector/ig_reels.mjs --mode=evening --card=downloads/ig_evening.png --out=downloads/ig_evening.mp4 --duration=7
 *   옵션: --bg=<배경mp4> --duration=7(2~15) --fps=30 --crf=20 --preset=medium --help
 *   환경: FFMPEG_PATH · FFPROBE_PATH (기본 ffmpeg · ffprobe)
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const ASSETS_DIR = path.join(HERE, 'assets');

export const REEL_W = 1080;
export const REEL_H = 1920;
export const REEL_ASPECT = '9:16';
export const DEFAULT_DURATION = 7; // 초 (목표 6~8초)
export const MIN_DURATION = 2;
export const MAX_DURATION = 15;
export const DEFAULT_FPS = 30;
export const DEFAULT_CRF = 20;
export const DEFAULT_PRESET = 'medium';
export const CRF_MIN = 0;
export const CRF_MAX = 51;
export const FPS_MIN = 24;
export const FPS_MAX = 60;
export const PRESETS = ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower', 'veryslow'];
export const MODES = ['morning', 'evening'];

/* 인트로 모션 — 0~0.7초: 0.92배 → 0.97배 확대 + 아래에서 28px 떠오름 + 페이드인 */
export const ANIM_SECONDS = 0.7;
export const CARD_START_SCALE = 0.92;
export const CARD_REST_SCALE = 0.97;
export const SLIDE_PX = 28;
export const SHADOW_OFFSET_Y = 12;
/** 카드 뒤 그림자 여백(한쪽) — 카드보다 80px 큰 캔버스에 검정 사각형을 깔고 블러 */
export const SHADOW_PAD = 40;
export const BG_BLUR = '22:2';
export const SHADOW_BLUR = '18:2';

/** 모드별 색 보정 — 배경 위에 한 겹 깔아 카드(흰 바탕)와 배경을 분리한다 */
export const REEL_STYLE = {
  morning: {
    bgBrightness: -0.04,
    bgSaturation: 1.06,
    bgContrast: 1.0,
    tintColor: '0x0B1B3A',
    tintAlpha: 0.22,
    shadowAlpha: 0.5,
  },
  evening: {
    bgBrightness: 0.03,
    bgSaturation: 1.05,
    bgContrast: 1.0,
    tintColor: '0xFFFFFF',
    tintAlpha: 0.3,
    shadowAlpha: 0.38,
  },
};

export const ALLOWED_CONTENT_TYPES = ['video/mp4', 'application/octet-stream'];

/** 모드별 기본 배경 영상 경로 (레포에 커밋된 최적화 배경) */
export function defaultBgPath(mode) {
  return path.join(ASSETS_DIR, `reels_bg_${mode}.mp4`);
}

/** 릴스 합성 필터 그래프 — 순수 함수(테스트에서 문자열 검증) */
export function buildFilterComplex({ mode, fps = DEFAULT_FPS } = {}) {
  const st = REEL_STYLE[mode];
  if (!st) throw new Error(`알 수 없는 모드입니다: ${mode}`);
  const f = Number(fps) > 0 ? Number(fps) : DEFAULT_FPS;
  const deltaScale = (CARD_REST_SCALE - CARD_START_SCALE).toFixed(3); // 0.050
  const zoomExpr = (baseW) => `scale=w='2*round(${baseW}*(${CARD_START_SCALE}+${deltaScale}*min(1,t/${ANIM_SECONDS}))/2)':h=-2:eval=frame:flags=lanczos`;
  const shadowScaleExpr = zoomExpr(REEL_W + SHADOW_PAD * 2).replace('flags=lanczos', 'flags=bilinear');
  const slideY = `${SLIDE_PX}*max(0,1-t/${ANIM_SECONDS})`;
  return [
    /* 배경: 9:16 꽉 채우고 흐리게 + 모드 틴트 */
    `[0:v]fps=${f},scale=${REEL_W}:${REEL_H}:force_original_aspect_ratio=increase,crop=${REEL_W}:${REEL_H},boxblur=${BG_BLUR},eq=brightness=${st.bgBrightness}:saturation=${st.bgSaturation}:contrast=${st.bgContrast},drawbox=x=0:y=0:w=iw:h=ih:color=${st.tintColor}@${st.tintAlpha}:t=fill[bg]`,
    /* 카드 입력을 둘로 나눠 — 하나는 그림자, 하나는 카드 본체 */
    `[1:v]fps=${f},format=rgba,split=2[c0][c1]`,
    /* 그림자: 카드보다 80px 큰 투명 캔버스에 깔고 → 블러 → 검정 반투명 → 카드와 같은 줌 모션 + 페이드인 */
    `[c0]pad=iw+${SHADOW_PAD * 2}:ih+${SHADOW_PAD * 2}:${SHADOW_PAD}:${SHADOW_PAD}:color=black@0,boxblur=${SHADOW_BLUR},colorchannelmixer=rr=0:gg=0:bb=0:aa=${st.shadowAlpha},${shadowScaleExpr},fade=t=in:st=0:d=${ANIM_SECONDS}:alpha=1[sh]`,
    /* 카드 본체: 0.92 → 0.97배 줌인 + 페이드인 */
    `[c1]${zoomExpr(REEL_W)},fade=t=in:st=0:d=${ANIM_SECONDS}:alpha=1[card]`,
    /* 그림자 먼저, 그다음 카드 — 둘 다 중앙 정렬 + 아래에서 살짝 떠오름 */
    `[bg][sh]overlay=x='(W-w)/2':y='(H-h)/2+${SHADOW_OFFSET_Y}+${slideY}'[bg1]`,
    `[bg1][card]overlay=x='(W-w)/2':y='(H-h)/2+${slideY}':eval=frame:shortest=1,format=yuv420p[v]`,
  ].join(';');
}

/** ffmpeg 인자 배열 — 순수 함수 */
export function buildFfmpegArgs({
  mode,
  cardPath,
  bgPath,
  outPath,
  duration = DEFAULT_DURATION,
  fps = DEFAULT_FPS,
  crf = DEFAULT_CRF,
  preset = DEFAULT_PRESET,
} = {}) {
  if (!mode || !REEL_STYLE[mode]) throw new Error(`알 수 없는 모드입니다: ${mode}`);
  if (!cardPath) throw new Error('카드 PNG 경로가 필요합니다');
  if (!bgPath) throw new Error('배경 영상 경로가 필요합니다');
  if (!outPath) throw new Error('출력 MP4 경로가 필요합니다');
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    /* 0) 배경 루프 (5초대 영상이 7초보다 짧아 -stream_loop 로 이어 붙임) */
    '-stream_loop', '-1', '-i', bgPath,
    /* 1) 카드 PNG 정지 프레임을 30fps 타임라인으로 */
    '-loop', '1', '-framerate', String(fps), '-i', cardPath,
    /* 2) 무음 스테레오 AAC 트랙 (Meta Reels 호환) */
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex', buildFilterComplex({ mode, fps }),
    '-map', '[v]', '-map', '2:a',
    '-t', String(duration),
    '-r', String(fps),
    '-c:v', 'libx264', '-preset', String(preset), '-crf', String(crf),
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-movflags', '+faststart',
    outPath,
  ];
}

export function parseArgs(argv = []) {
  const out = {
    mode: null, card: null, out: null, duration: null, bg: null,
    fps: null, crf: null, preset: null, help: false,
  };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--mode=')) out.mode = a.slice('--mode='.length);
    else if (a === '--mode') out.mode = tokens[++i] ?? null;
    else if (a.startsWith('--card=')) out.card = a.slice('--card='.length);
    else if (a === '--card') out.card = tokens[++i] ?? null;
    else if (a.startsWith('--out=')) out.out = a.slice('--out='.length);
    else if (a === '--out') out.out = tokens[++i] ?? null;
    else if (a.startsWith('--duration=')) out.duration = a.slice('--duration='.length);
    else if (a === '--duration') out.duration = tokens[++i] ?? null;
    else if (a.startsWith('--bg=')) out.bg = a.slice('--bg='.length);
    else if (a === '--bg') out.bg = tokens[++i] ?? null;
    else if (a.startsWith('--fps=')) out.fps = a.slice('--fps='.length);
    else if (a === '--fps') out.fps = tokens[++i] ?? null;
    else if (a.startsWith('--crf=')) out.crf = a.slice('--crf='.length);
    else if (a === '--crf') out.crf = tokens[++i] ?? null;
    else if (a.startsWith('--preset=')) out.preset = a.slice('--preset='.length);
    else if (a === '--preset') out.preset = tokens[++i] ?? null;
  }
  return out;
}

function usage() {
  return [
    '오늘의탑 · 오늘의쇼핑 Instagram Reels 합성기 (1080×1920 · 9:16 · 기본 7초)',
    '  node collector/ig_reels.mjs --mode=morning|evening --card=downloads/ig_<mode>.png --out=downloads/ig_<mode>.mp4',
    `  옵션: --duration=${DEFAULT_DURATION}(${MIN_DURATION}~${MAX_DURATION}) --bg=배경mp4(기본 collector/assets/reels_bg_<mode>.mp4)`,
    `        --fps=${DEFAULT_FPS} --crf=${DEFAULT_CRF} --preset=${DEFAULT_PRESET} --help`,
    '  출력: H.264(yuv420p · High 4.1) · 30fps · AAC 무음 스테레오 · faststart · ffprobe 스펙 검증',
  ].join('\n');
}

/** CLI 인자 → 검증된 옵션 (순수 함수 · 파일 존재 여부는 fileExists 주입 가능) */
export function resolveOptions(args = {}, { env = process.env, cwd = process.cwd(), fileExists = existsSync } = {}) {
  const mode = String(args.mode ?? '').trim().toLowerCase();
  if (!MODES.includes(mode)) {
    return { ok: false, error: `--mode=${MODES.join('|')} 이 필요합니다 (받은 값: ${args.mode ?? '없음'})` };
  }
  if (!args.card || !String(args.card).trim()) {
    return { ok: false, error: '--card=<카드 PNG 경로> 가 필요합니다 (ig_card.mjs 가 만든 1080×1350 PNG)' };
  }
  const cardPath = path.resolve(cwd, String(args.card).trim());
  if (!fileExists(cardPath)) return { ok: false, error: `카드 PNG 가 없습니다: ${cardPath}` };

  let duration = DEFAULT_DURATION;
  if (args.duration != null && String(args.duration).trim() !== '') {
    duration = Number(args.duration);
    if (!Number.isFinite(duration) || duration < MIN_DURATION || duration > MAX_DURATION) {
      return { ok: false, error: `--duration 은 ${MIN_DURATION}~${MAX_DURATION}초 사이 숫자여야 합니다 (받은 값: ${args.duration})` };
    }
  }

  let fps = DEFAULT_FPS;
  if (args.fps != null && String(args.fps).trim() !== '') {
    fps = Number(args.fps);
    if (!Number.isInteger(fps) || fps < FPS_MIN || fps > FPS_MAX) {
      return { ok: false, error: `--fps 는 ${FPS_MIN}~${FPS_MAX} 정수여야 합니다 (받은 값: ${args.fps})` };
    }
  }

  let crf = DEFAULT_CRF;
  if (args.crf != null && String(args.crf).trim() !== '') {
    crf = Number(args.crf);
    if (!Number.isInteger(crf) || crf < CRF_MIN || crf > CRF_MAX) {
      return { ok: false, error: `--crf 는 ${CRF_MIN}~${CRF_MAX} 정수여야 합니다 (받은 값: ${args.crf})` };
    }
  }

  let preset = DEFAULT_PRESET;
  if (args.preset != null && String(args.preset).trim() !== '') {
    preset = String(args.preset).trim();
    if (!PRESETS.includes(preset)) {
      return { ok: false, error: `--preset 은 ${PRESETS.join('|')} 중 하나여야 합니다 (받은 값: ${args.preset})` };
    }
  }

  const bgPath = args.bg && String(args.bg).trim()
    ? path.resolve(cwd, String(args.bg).trim())
    : defaultBgPath(mode);
  if (!fileExists(bgPath)) {
    return { ok: false, error: `배경 영상이 없습니다: ${bgPath} (collector/assets/reels_bg_${mode}.mp4 를 확인하세요)` };
  }

  const outPath = args.out && String(args.out).trim()
    ? path.resolve(cwd, String(args.out).trim())
    : path.resolve(cwd, 'downloads', `ig_${mode}.mp4`);

  return { ok: true, mode, cardPath, bgPath, outPath, duration, fps, crf, preset };
}

/** 자식 프로세스 실행 — stdout/stderr 수집 */
export function runProcess(cmd, args = [], { timeoutMs = 300000 } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      resolve({ code: null, stdout: '', stderr: '', error: err?.message || String(err) });
      return;
    }
    let stdout = '';
    let stderr = '';
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
        finish({ code: null, error: `시간 초과 (${timeoutMs}ms)` });
      }
    }, Math.max(1000, timeoutMs));
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, ...res });
    };
    child.stdout?.on('data', (d) => { if (stdout.length < 20000) stdout += d.toString(); });
    child.stderr?.on('data', (d) => { if (stderr.length < 20000) stderr += d.toString(); });
    child.on('error', (err) => finish({ code: null, error: err?.message || String(err) }));
    child.on('close', (code, signal) => finish({ code, signal }));
  });
}

/** ffprobe JSON */
export async function probeVideo(filePath, { run = runProcess, ffprobePath = 'ffprobe', timeoutMs = 30000 } = {}) {
  const r = await run(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath], { timeoutMs });
  if (r.error || r.code !== 0) {
    return { ok: false, error: r.error || (r.stderr || '').trim() || `ffprobe 종료코드 ${r.code}` };
  }
  try {
    return { ok: true, probe: JSON.parse(r.stdout || '{}') };
  } catch (err) {
    return { ok: false, error: `ffprobe JSON 파싱 실패: ${err?.message || err}` };
  }
}

function parseRatio(s) {
  const [a, b] = String(s ?? '').split('/').map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

/** ffprobe 결과가 릴스 스펙인지 검증 (순수 함수) */
export function verifyReelSpec(probe, { duration = DEFAULT_DURATION, fps = DEFAULT_FPS } = {}) {
  const errors = [];
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const v = streams.find((s) => s?.codec_type === 'video');
  const a = streams.find((s) => s?.codec_type === 'audio');
  const format = probe?.format || {};

  if (!v) errors.push('비디오 스트림이 없습니다');
  if (!a) errors.push('오디오 스트림이 없습니다(AAC 무음 트랙 필요)');

  if (v) {
    if (Number(v.width) !== REEL_W) errors.push(`가로 ${v.width} ≠ ${REEL_W}`);
    if (Number(v.height) !== REEL_H) errors.push(`세로 ${v.height} ≠ ${REEL_H}`);
    if (String(v.codec_name).toLowerCase() !== 'h264') errors.push(`비디오 코덱 ${v.codec_name} ≠ h264`);
    if (String(v.pix_fmt).toLowerCase() !== 'yuv420p') errors.push(`픽셀 포맷 ${v.pix_fmt} ≠ yuv420p`);
    const vFps = parseRatio(v.avg_frame_rate) ?? parseRatio(v.r_frame_rate);
    if (vFps == null || Math.abs(vFps - Number(fps)) > 0.05) errors.push(`프레임레이트 ${vFps ?? '?'} ≠ ${fps}`);
  }
  if (a) {
    if (String(a.codec_name).toLowerCase() !== 'aac') errors.push(`오디오 코덱 ${a.codec_name} ≠ aac`);
  }

  const dur = Number(format.duration ?? v?.duration ?? NaN);
  if (!Number.isFinite(dur)) errors.push('길이를 읽지 못했습니다');
  else if (Math.abs(dur - Number(duration)) > 0.35) errors.push(`길이 ${dur.toFixed(2)}s ≠ ${duration}s(±0.35s)`);

  const size = Number(format.size ?? NaN);
  if (!Number.isFinite(size) || size <= 0) errors.push('파일 크기가 0입니다');

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      width: v ? Number(v.width) : null,
      height: v ? Number(v.height) : null,
      videoCodec: v?.codec_name ?? null,
      pixFmt: v?.pix_fmt ?? null,
      profile: v?.profile ?? null,
      fps: v ? (parseRatio(v.avg_frame_rate) ?? parseRatio(v.r_frame_rate)) : null,
      audioCodec: a?.codec_name ?? null,
      duration: Number.isFinite(dur) ? Number(dur.toFixed(3)) : null,
      bytes: Number.isFinite(size) ? size : null,
    },
  };
}

/**
 * faststart 확인 — MP4 앞부분(최대 2MB)에서 'moov' 원자가 'mdat' 보다 먼저 나오는지.
 * (moov 가 파일 끝에 있으면 업로드 서버가 전체를 받을 때까지 재생 메타를 읽지 못한다)
 */
export function isFastStart(filePath) {
  let fd = null;
  try {
    fd = openSync(filePath, 'r');
    const size = statSync(filePath).size;
    const len = Math.min(size, 2 * 1024 * 1024);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, 0);
    const moov = buf.indexOf('moov');
    const mdat = buf.indexOf('mdat');
    if (moov < 0) return false;
    if (mdat < 0) return true; // mdat 가 2MB 뒤라면 moov 가 먼저일 수밖에 없다
    return moov < mdat;
  } catch {
    return false;
  } finally {
    if (fd != null) { try { closeSync(fd); } catch { /* ignore */ } }
  }
}

export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  const stdout = deps.stdout || console.log;
  const stderr = deps.stderr || console.error;
  if (args.help) {
    stdout(usage());
    return 0;
  }

  const resolved = resolveOptions(args, { env, cwd: deps.cwd || process.cwd(), fileExists: deps.fileExists });
  if (!resolved.ok) {
    stderr(`[ig_reels] ${resolved.error}`);
    return 1;
  }
  const { mode, cardPath, bgPath, outPath, duration, fps, crf, preset } = resolved;

  mkdirSync(path.dirname(outPath), { recursive: true });

  const run = deps.runImpl || runProcess;
  const ffmpegPath = deps.ffmpegPath || env?.FFMPEG_PATH || 'ffmpeg';
  const ffprobePath = deps.ffprobePath || env?.FFPROBE_PATH || 'ffprobe';

  stdout(`[ig_reels] 합성 시작: mode=${mode} · ${duration}s · ${fps}fps · ${REEL_W}×${REEL_H} · crf ${crf} · preset ${preset}`);
  stdout(`[ig_reels] 카드: ${cardPath}`);
  stdout(`[ig_reels] 배경: ${bgPath}`);

  const ffArgs = buildFfmpegArgs({ mode, cardPath, bgPath, outPath, duration, fps, crf, preset });
  const r = await run(ffmpegPath, ffArgs, { timeoutMs: deps.timeoutMs ?? 300000 });
  if (r?.error || r?.code !== 0) {
    const tail = String(r?.stderr || r?.stdout || '').trim().split('\n').slice(-6).join('\n');
    stderr(`[ig_reels] ffmpeg 실패 (${r?.error || `종료코드 ${r?.code}`})${tail ? `\n${tail}` : ''}`);
    return 1;
  }

  if (!existsSync(outPath) || statSync(outPath).size <= 0) {
    stderr(`[ig_reels] 출력 MP4 가 만들어지지 않았습니다: ${outPath}`);
    return 1;
  }

  const probed = deps.probeImpl
    ? await deps.probeImpl(outPath)
    : await probeVideo(outPath, { run, ffprobePath });
  if (!probed?.ok) {
    stderr(`[ig_reels] ffprobe 실패: ${probed?.error || '알 수 없음'}`);
    return 1;
  }
  const spec = verifyReelSpec(probed.probe, { duration, fps });
  if (!spec.ok) {
    stderr(`[ig_reels] 스펙 검증 실패: ${spec.errors.join(' / ')}`);
    return 1;
  }
  if (!isFastStart(outPath)) {
    stderr('[ig_reels] faststart 검증 실패: moov 원자가 mdat 보다 앞에 있지 않습니다');
    return 1;
  }

  const s = spec.summary;
  const mb = (s.bytes / (1024 * 1024)).toFixed(2);
  stdout(`[ig_reels] 완성: ${outPath}`);
  stdout(`[ig_reels] ${s.width}×${s.height} · ${s.videoCodec}(${s.profile || '?'} · ${s.pixFmt}) · ${Number(s.fps).toFixed(0)}fps · ${s.audioCodec} · ${s.duration}s · faststart OK · ${mb} MB (${Number(s.bytes).toLocaleString('en-US')} bytes)`);
  return 0;
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; }).catch((err) => {
    console.error(`[ig_reels] 예기치 못한 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}
