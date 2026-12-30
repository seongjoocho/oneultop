#!/usr/bin/env node
/**
 * collector/ig_reels.mjs 단위 테스트
 *   node --test collector/ig_reels.test.mjs
 * ffmpeg·ffprobe 가 있는 환경에서는 실제 2초 샘플을 합성해 스펙까지 검증한다(없으면 skip).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, statSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ANIM_SECONDS, ASSETS_DIR, CARD_REST_SCALE, CARD_START_SCALE, DEFAULT_DURATION, DEFAULT_FPS, MAX_DURATION,
  MIN_DURATION, MODES, REEL_H, REEL_STYLE, REEL_W, buildFfmpegArgs, buildFilterComplex, defaultBgPath,
  isFastStart, main, parseArgs, resolveOptions, runProcess, verifyReelSpec,
} from './ig_reels.mjs';

const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 &&
  spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status === 0;

test('parseArgs — --key=value 와 --key value 둘 다 지원', () => {
  const a = parseArgs(['--mode=morning', '--card=downloads/ig_morning.png', '--out=downloads/ig_morning.mp4', '--duration=7']);
  assert.equal(a.mode, 'morning');
  assert.equal(a.card, 'downloads/ig_morning.png');
  assert.equal(a.out, 'downloads/ig_morning.mp4');
  assert.equal(a.duration, '7');
  assert.equal(a.help, false);

  const b = parseArgs(['--mode', 'evening', '--card', 'c.png', '--out', 'o.mp4', '--duration', '8', '--bg', 'bg.mp4', '--fps', '30', '--crf', '22', '--preset', 'fast']);
  assert.deepEqual(
    { mode: b.mode, card: b.card, out: b.out, duration: b.duration, bg: b.bg, fps: b.fps, crf: b.crf, preset: b.preset },
    { mode: 'evening', card: 'c.png', out: 'o.mp4', duration: '8', bg: 'bg.mp4', fps: '30', crf: '22', preset: 'fast' },
  );
  assert.equal(parseArgs(['--help']).help, true);
});

test('resolveOptions — 기본값(7초·30fps·crf 20·medium)과 collector/assets 기본 배경', () => {
  const ok = resolveOptions({ mode: 'morning', card: 'downloads/ig_morning.png' }, { cwd: '/repo', fileExists: () => true });
  assert.equal(ok.ok, true);
  assert.equal(ok.duration, DEFAULT_DURATION);
  assert.equal(ok.duration, 7);
  assert.equal(ok.fps, DEFAULT_FPS);
  assert.equal(ok.crf, 20);
  assert.equal(ok.preset, 'medium');
  assert.equal(ok.bgPath, defaultBgPath('morning'));
  assert.equal(ok.bgPath, path.join(ASSETS_DIR, 'reels_bg_morning.mp4'));
  assert.equal(ok.outPath, path.resolve('/repo/downloads/ig_morning.mp4'));
  assert.equal(ok.cardPath, path.resolve('/repo/downloads/ig_morning.png'));

  const evening = resolveOptions({ mode: 'EVENING', card: 'c.png' }, { cwd: '/repo', fileExists: () => true });
  assert.equal(evening.ok, true);
  assert.equal(evening.mode, 'evening');
  assert.equal(evening.bgPath, defaultBgPath('evening'));
  assert.ok(evening.bgPath.endsWith('reels_bg_evening.mp4'));
});

test('resolveOptions — 모드·카드·길이·fps·crf·preset·배경 검증', () => {
  const fe = () => true;
  assert.equal(resolveOptions({ card: 'c.png' }, { fileExists: fe }).ok, false);
  assert.match(resolveOptions({ mode: 'auto', card: 'c.png' }, { fileExists: fe }).error, /--mode=morning\|evening/);
  assert.match(resolveOptions({ mode: 'morning' }, { fileExists: fe }).error, /--card/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png' }, { fileExists: () => false }).error, /카드 PNG 가 없습니다/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', duration: String(MIN_DURATION - 1) }, { fileExists: fe }).error, /--duration/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', duration: String(MAX_DURATION + 1) }, { fileExists: fe }).error, /--duration/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', duration: 'abc' }, { fileExists: fe }).error, /--duration/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', fps: '10' }, { fileExists: fe }).error, /--fps/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', crf: '99' }, { fileExists: fe }).error, /--crf/);
  assert.match(resolveOptions({ mode: 'morning', card: 'c.png', preset: 'turbo' }, { fileExists: fe }).error, /--preset/);

  /* 커스텀 배경 경로 — 없는 파일이면 오류 */
  assert.match(
    resolveOptions({ mode: 'morning', card: 'c.png', bg: 'nope.mp4' }, { fileExists: (p) => !String(p).includes('nope') }).error,
    /배경 영상이 없습니다/,
  );
  const custom = resolveOptions({ mode: 'evening', card: 'c.png', bg: 'bg/x.mp4', out: 'out/x.mp4', duration: '6' }, { cwd: '/repo', fileExists: fe });
  assert.equal(custom.ok, true);
  assert.equal(custom.bgPath, path.resolve('/repo/bg/x.mp4'));
  assert.equal(custom.outPath, path.resolve('/repo/out/x.mp4'));
  assert.equal(custom.duration, 6);
});

test('buildFilterComplex — 9:16 배경 블러·모드별 틴트·0.7초 줌/페이드인·무음 yuv420p', () => {
  assert.deepEqual(MODES, ['morning', 'evening']);
  const morning = buildFilterComplex({ mode: 'morning' });
  const evening = buildFilterComplex({ mode: 'evening' });
  assert.notEqual(morning, evening);

  for (const [mode, f] of [['morning', morning], ['evening', evening]]) {
    const st = REEL_STYLE[mode];
    assert.ok(f.includes(`scale=${REEL_W}:${REEL_H}:force_original_aspect_ratio=increase,crop=${REEL_W}:${REEL_H}`));
    assert.ok(f.includes('boxblur=22:2'));
    assert.ok(f.includes(`color=${st.tintColor}@${st.tintAlpha}:t=fill`));
    assert.ok(f.includes('split=2[c0][c1]'));
    assert.ok(f.includes(`t/${ANIM_SECONDS}`));
    assert.ok(f.includes(`fade=t=in:st=0:d=${ANIM_SECONDS}:alpha=1`));
    assert.ok(f.includes('eval=frame'));
    assert.ok(f.includes('0.92+0.050*min(1,t/0.7)'));
    assert.ok(f.includes(`${REEL_W}*(${CARD_START_SCALE}+`));
    assert.ok(f.includes("overlay=x='(W-w)/2':y='(H-h)/2+"));
    assert.ok(f.endsWith(',format=yuv420p[v]'));
    /* 그림자용 그림자가 아니라 카드 PNG 원본을 그대로 쓰는 구조 */
    assert.ok(f.startsWith(`[0:v]fps=${DEFAULT_FPS}`));
  }
  /* morning 은 어두운 남색 틴트, evening 은 밝은 화이트 틴트 */
  assert.ok(morning.includes('color=0x0B1B3A@0.22'));
  assert.ok(evening.includes('color=0xFFFFFF@0.3'));
  assert.throws(() => buildFilterComplex({ mode: 'auto' }), /알 수 없는 모드/);
});

test('buildFfmpegArgs — 배경 루프·카드 루프·무음 AAC·libx264 yuv420p 30fps faststart', () => {
  const args = buildFfmpegArgs({
    mode: 'morning', cardPath: '/x/card.png', bgPath: '/x/bg.mp4', outPath: '/x/out.mp4',
  });
  const joined = args.join(' ');
  assert.equal(args[args.length - 1], '/x/out.mp4');

  /* 배경은 -stream_loop -1 로 무한 루프 (5초 배경을 7초로) */
  assert.ok(args.includes('-stream_loop'));
  assert.ok(joined.includes('-stream_loop -1 -i /x/bg.mp4'));
  assert.ok(joined.includes(`-loop 1 -framerate ${DEFAULT_FPS} -i /x/card.png`));
  assert.ok(joined.includes('anullsrc=channel_layout=stereo:sample_rate=44100'));
  assert.ok(joined.includes('-filter_complex [0:v]'));
  assert.ok(joined.includes('-map [v] -map 2:a'));
  assert.ok(joined.includes(`-t ${DEFAULT_DURATION}`));
  assert.ok(joined.includes(`-r ${DEFAULT_FPS}`));
  assert.ok(joined.includes('-c:v libx264'));
  assert.ok(joined.includes('-pix_fmt yuv420p'));
  assert.ok(joined.includes('-profile:v high'));
  assert.ok(joined.includes('-c:a aac'));
  assert.ok(joined.includes('-movflags +faststart'));

  const custom = buildFfmpegArgs({
    mode: 'evening', cardPath: '/x/c.png', bgPath: '/x/b.mp4', outPath: '/x/o.mp4',
    duration: 8, fps: 24, crf: 26, preset: 'fast',
  });
  const cj = custom.join(' ');
  assert.ok(cj.includes('-t 8'));
  assert.ok(cj.includes('-r 24'));
  assert.ok(cj.includes('-crf 26'));
  assert.ok(cj.includes('-preset fast'));
  assert.throws(() => buildFfmpegArgs({ mode: 'noon', cardPath: 'c', bgPath: 'b', outPath: 'o' }), /알 수 없는 모드/);
  assert.throws(() => buildFfmpegArgs({ mode: 'morning', bgPath: 'b', outPath: 'o' }), /카드 PNG/);
  assert.throws(() => buildFfmpegArgs({ mode: 'morning', cardPath: 'c', outPath: 'o' }), /배경 영상/);
  assert.throws(() => buildFfmpegArgs({ mode: 'morning', cardPath: 'c', bgPath: 'b' }), /출력 MP4/);
});

test('verifyReelSpec — 1080×1920 h264 yuv420p 30fps AAC 7초면 통과, 어긋나면 이유를 모은다', () => {
  const good = {
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, pix_fmt: 'yuv420p', avg_frame_rate: '30/1', r_frame_rate: '30/1', profile: 'High' },
      { codec_type: 'audio', codec_name: 'aac', sample_rate: '44100', channels: 2 },
    ],
    format: { duration: '7.000000', size: '941435' },
  };
  const ok = verifyReelSpec(good, { duration: 7, fps: 30 });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.summary.width, 1080);
  assert.equal(ok.summary.height, 1920);
  assert.equal(ok.summary.fps, 30);
  assert.equal(ok.summary.duration, 7);
  assert.equal(ok.summary.audioCodec, 'aac');

  const bad = {
    streams: [
      { codec_type: 'video', codec_name: 'vp9', width: 1080, height: 1350, pix_fmt: 'yuv444p', avg_frame_rate: '24/1', r_frame_rate: '24/1' },
    ],
    format: { duration: '5.000000', size: '0' },
  };
  const res = verifyReelSpec(bad, { duration: 7, fps: 30 });
  assert.equal(res.ok, false);
  const msg = res.errors.join(' | ');
  assert.match(msg, /세로 1350 ≠ 1920/);
  assert.match(msg, /비디오 코덱 vp9 ≠ h264/);
  assert.match(msg, /픽셀 포맷 yuv444p ≠ yuv420p/);
  assert.match(msg, /프레임레이트 24 ≠ 30/);
  assert.match(msg, /오디오 스트림이 없습니다/);
  assert.match(msg, /길이 5\.00s ≠ 7s/);
  assert.match(msg, /파일 크기가 0/);
});

test('isFastStart — moov 가 mdat 보다 앞이면 true, 뒤면 false', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ig-reels-faststart-'));
  const make = (name, boxes) => {
    const p = path.join(dir, name);
    const fd = openSync(p, 'w');
    writeSync(fd, Buffer.from(boxes, 'latin1'));
    closeSync(fd);
    return p;
  };
  const fast = make('fast.mp4', '....ftypisom....moov....mdat....');
  const slow = make('slow.mp4', '....ftypisom....mdat....moov....');
  const noMoov = make('nomoov.mp4', '....ftypisom....mdat....');
  assert.equal(isFastStart(fast), true);
  assert.equal(isFastStart(slow), false);
  assert.equal(isFastStart(noMoov), false);
  assert.equal(isFastStart(path.join(dir, 'missing.mp4')), false);
});

test('main — 인자 오류는 종료코드 1', async () => {
  const logs = [];
  const code = await main(
    ['--mode=morning', '--card=/definitely/missing.png'],
    {},
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s) },
  );
  assert.equal(code, 1);
  assert.ok(logs.join('\n').includes('카드 PNG 가 없습니다'));

  const helpLogs = [];
  const helpCode = await main(['--help'], {}, { stdout: (s) => helpLogs.push(s), stderr: (s) => helpLogs.push(s) });
  assert.equal(helpCode, 0);
  assert.ok(helpLogs.join('\n').includes('Instagram Reels 합성기'));
});

test('main — ffmpeg 실행 실패·ffprobe 스펙 불일치는 종료코드 1', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ig-reels-fail-'));
  const card = path.join(dir, 'card.png');
  writeFileSync(card, Buffer.from('fake'));
  const logs = [];
  const failRun = async () => ({ code: 1, stdout: '', stderr: 'boom: invalid filter' });
  const code = await main(
    ['--mode=morning', `--card=${card}`, `--out=${path.join(dir, 'o.mp4')}`],
    {},
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s), runImpl: failRun },
  );
  assert.equal(code, 1);
  assert.ok(logs.join('\n').includes('ffmpeg 실패'));
  assert.ok(logs.join('\n').includes('boom: invalid filter'));

  /* run 은 성공했다고 치고, ffprobe 가 1350×1080 을 돌려주면 스펙 검증에서 걸러야 한다 */
  const okRun = async (cmd, args) => {
    if (cmd === 'ffprobe') return { code: 0, stdout: '{}', stderr: '' };
    const out = args[args.length - 1];
    writeFileSync(out, Buffer.from('....ftypisom....moov....mdat....'));
    return { code: 0, stdout: '', stderr: '' };
  };
  const probeImpl = async () => ({
    ok: true,
    probe: {
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1350, height: 1080, pix_fmt: 'yuv420p', avg_frame_rate: '30/1' },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
      format: { duration: '7.0', size: '1000' },
    },
  });
  const badLogs = [];
  const badCode = await main(
    ['--mode=morning', `--card=${card}`, `--out=${path.join(dir, 'bad.mp4')}`],
    {},
    { stdout: (s) => badLogs.push(s), stderr: (s) => badLogs.push(s), runImpl: okRun, probeImpl },
  );
  assert.equal(badCode, 1);
  assert.ok(badLogs.join('\n').includes('스펙 검증 실패'));
});

test('실제 합성 — 2초 샘플이 1080×1920 h264 yuv420p 30fps AAC faststart 로 나온다', { skip: !hasFfmpeg }, async () => {
  /* 배경 자산 두 개가 레포에 커밋돼 있고, 1080×1920 H.264 다 */
  for (const m of MODES) {
    const p = defaultBgPath(m);
    assert.ok(existsSync(p), `배경 자산이 없습니다: ${p}`);
    assert.ok(statSync(p).size > 100 * 1024, `배경 자산이 비정상적으로 작습니다: ${p}`);
    const pr = await runProcess('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', p], { timeoutMs: 20000 });
    assert.equal(pr.code, 0);
    const info = JSON.parse(pr.stdout);
    const v = info.streams.find((s) => s.codec_type === 'video');
    assert.equal(v.width, 1080);
    assert.equal(v.height, 1920);
    assert.equal(v.codec_name, 'h264');
    /* 배경 자산은 무음(오디오 트랙 없음)으로 가볍게 */
    assert.equal(info.streams.some((s) => s.codec_type === 'audio'), false);
  }

  const dir = mkdtempSync(path.join(os.tmpdir(), 'ig-reels-e2e-'));
  const card = path.join(dir, 'card.png');
  /* 테스트용 가짜 카드 PNG (1080×1350) — ffmpeg color 소스 */
  const mk = await runProcess('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=1080x1350', '-frames:v', '1', card], { timeoutMs: 20000 });
  assert.equal(mk.code, 0, mk.stderr);

  const out = path.join(dir, 'reel.mp4');
  const logs = [];
  const code = await main(
    ['--mode=evening', `--card=${card}`, `--out=${out}`, '--duration=2', '--preset=ultrafast', '--crf=30'],
    {},
    { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s), timeoutMs: 120000 },
  );
  const text = logs.join('\n');
  assert.equal(code, 0, text);
  assert.ok(text.includes('완성'));
  assert.ok(text.includes('1080×1920'));
  assert.ok(text.includes('faststart OK'));
  assert.ok(existsSync(out));
  assert.ok(statSync(out).size > 10000);
  assert.equal(isFastStart(out), true);

  const pr = await runProcess('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', out], { timeoutMs: 20000 });
  assert.equal(pr.code, 0);
  const probe = JSON.parse(pr.stdout);
  const spec = verifyReelSpec(probe, { duration: 2, fps: 30 });
  assert.equal(spec.ok, true, spec.errors.join(' / '));
  const v = probe.streams.find((s) => s.codec_type === 'video');
  const a = probe.streams.find((s) => s.codec_type === 'audio');
  assert.equal(v.width, 1080);
  assert.equal(v.height, 1920);
  assert.equal(v.codec_name, 'h264');
  assert.equal(v.pix_fmt, 'yuv420p');
  assert.equal(a.codec_name, 'aac');
});
