#!/usr/bin/env node
/**
 * links.html 공유 미리보기용 OG 이미지 (1200×630) 생성기 — v4.9
 *   왼쪽 반: 오늘의탑(블루 · 라이트) / 오른쪽 반: 오늘의쇼핑(다크 · 오렌지) 반반 가로형.
 *   기존 앱 아이콘·Pretendard 폰트만 써서 깔끔한 애플 톤으로 그린다(과한 장식 없음).
 *
 * 사용법:
 *   node tools/make_og_links.mjs                       # app/og-links.png
 *   node tools/make_og_links.mjs --out=app/og-links.png --fonts-dir=.fonts
 *   node tools/make_og_links.mjs --shop-icon=shop-icon-512.png   # 로컬 쇼핑 아이콘 파일 지정
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const OG_W = 1200;
export const OG_H = 630;
export const TOP_ICON_URL = 'https://oneultop.vercel.app/icons/icon-512.png';
export const SHOP_ICON_URL = 'https://oneulshopping-app.vercel.app/icons/icon-512.png';

const FONTS = {
  R: 'Pretendard-Regular.otf',
  M: 'Pretendard-Medium.otf',
  SB: 'Pretendard-SemiBold.otf',
  B: 'Pretendard-Bold.otf',
  EB: 'Pretendard-ExtraBold.otf',
};

function parseArgs(argv = []) {
  const out = { out: path.join(REPO_ROOT, 'app', 'og-links.png'), fontsDir: null, topIcon: null, shopIcon: null, help: false };
  const t = argv.map(String);
  for (let i = 0; i < t.length; i++) {
    const a = t[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--out=')) out.out = a.slice('--out='.length);
    else if (a === '--out') out.out = t[++i] ?? out.out;
    else if (a.startsWith('--fonts-dir=')) out.fontsDir = a.slice('--fonts-dir='.length);
    else if (a === '--fonts-dir') out.fontsDir = t[++i] ?? null;
    else if (a.startsWith('--top-icon=')) out.topIcon = a.slice('--top-icon='.length);
    else if (a === '--top-icon') out.topIcon = t[++i] ?? null;
    else if (a.startsWith('--shop-icon=')) out.shopIcon = a.slice('--shop-icon='.length);
    else if (a === '--shop-icon') out.shopIcon = t[++i] ?? null;
  }
  return out;
}

function resolveFontsDir(explicit = null) {
  const cands = [explicit, process.env.IG_FONTS_DIR, path.join(REPO_ROOT, '.fonts'), '/workspace/.fonts', path.join(os.homedir(), '.fonts')].filter(Boolean);
  for (const d of cands) if (existsSync(path.join(d, FONTS.EB)) && existsSync(path.join(d, FONTS.B))) return d;
  return null;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

async function loadImageFile(filePath) {
  const { Image } = await import('@napi-rs/canvas');
  const img = new Image();
  img.src = readFileSync(filePath);
  return img;
}

async function fetchImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`아이콘 내려받기 실패: ${url} (HTTP ${res.status})`);
  const { Image } = await import('@napi-rs/canvas');
  const img = new Image();
  img.src = Buffer.from(await res.arrayBuffer());
  return img;
}

export async function renderOg({ fontsDir, topIconImg, shopIconImg }) {
  const mod = await import('@napi-rs/canvas');
  for (const [k, f] of Object.entries(FONTS)) {
    const full = path.join(fontsDir, f);
    if (!existsSync(full)) throw new Error(`Pretendard 폰트가 없습니다: ${full}`);
    mod.GlobalFonts.registerFromPath(full, `Pre${k}`);
  }
  const font = (size, key = 'B') => `${size}px Pre${key}`;
  const canvas = mod.createCanvas(OG_W, OG_H);
  const ctx = canvas.getContext('2d');

  const HALF = OG_W / 2;

  /* ── 왼쪽 반: 오늘의탑 (블루 · 라이트) ── */
  const gL = ctx.createLinearGradient(0, 0, HALF, OG_H);
  gL.addColorStop(0, '#F8FAFF');
  gL.addColorStop(0.55, '#EDF3FF');
  gL.addColorStop(1, '#DCE8FE');
  ctx.fillStyle = gL;
  ctx.fillRect(0, 0, HALF, OG_H);
  // 은은한 블루 글로우(과한 장식 없이 깊이만)
  const glowL = ctx.createRadialGradient(HALF * 0.28, 90, 10, HALF * 0.28, 90, 360);
  glowL.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
  glowL.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = glowL;
  ctx.fillRect(0, 0, HALF, OG_H);

  /* ── 오른쪽 반: 오늘의쇼핑 (다크 · 오렌지) ── */
  const gR = ctx.createLinearGradient(HALF, 0, OG_W, OG_H);
  gR.addColorStop(0, '#1D1D22');
  gR.addColorStop(0.55, '#15151A');
  gR.addColorStop(1, '#090B11');
  ctx.fillStyle = gR;
  ctx.fillRect(HALF, 0, HALF, OG_H);
  const glowR = ctx.createRadialGradient(HALF + HALF * 0.72, 80, 10, HALF + HALF * 0.72, 80, 380);
  glowR.addColorStop(0, 'rgba(255, 126, 77, 0.30)');
  glowR.addColorStop(1, 'rgba(255, 126, 77, 0)');
  ctx.fillStyle = glowR;
  ctx.fillRect(HALF, 0, HALF, OG_H);

  /* 경계: 가운데 얇은 헤어라인 */
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.fillRect(HALF - 1, 0, 2, OG_H);

  /* 공통 아이콘 그리기 (라운드 클립 + 그림자) */
  const drawIcon = (img, cx, cy, size, radius, shadowColor, shadowBlur, shadowOffsetY) => {
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.save();
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;
    ctx.shadowOffsetY = shadowOffsetY;
    ctx.fillStyle = '#111';
    rr(ctx, x, y, size, size, radius);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, size, size, radius);
    ctx.clip();
    ctx.drawImage(img, x, y, size, size);
    ctx.restore();
  };

  const drawPill = (text, cx, cy, { bg, fg, fontKey = 'SB', fontSize = 24, padX = 22, h = 46 }) => {
    ctx.font = font(fontSize, fontKey);
    const tw = ctx.measureText(text).width;
    const w = tw + padX * 2;
    ctx.fillStyle = bg;
    rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
  };

  const drawHalf = ({ cx, icon, title, tagline, pill, titleColor, tagColor, pillBg, pillFg, shadow }) => {
    drawIcon(icon, cx, 168, 150, 34, shadow.color, shadow.blur, shadow.offsetY);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = titleColor;
    ctx.font = font(64, 'EB');
    ctx.fillText(title, cx, 348);
    ctx.fillStyle = tagColor;
    ctx.font = font(27, 'M');
    ctx.fillText(tagline, cx, 402);
    drawPill(pill, cx, 468, { bg: pillBg, fg: pillFg });
  };

  drawHalf({
    cx: HALF / 2,
    icon: topIconImg,
    title: '오늘의탑',
    tagline: '커뮤니티 인기글, 한눈에',
    pill: '오탑 · 인기글 랭킹',
    titleColor: '#0F1E3D',
    tagColor: '#44577A',
    pillBg: 'rgba(37, 99, 235, 0.12)',
    pillFg: '#1D4ED8',
    shadow: { color: 'rgba(15, 23, 42, 0.22)', blur: 26, offsetY: 10 },
  });

  drawHalf({
    cx: HALF + HALF / 2,
    icon: shopIconImg,
    title: '오늘의쇼핑',
    tagline: '쇼핑몰 인기 상품 랭킹, 한눈에',
    pill: '오쇼 · 인기 상품 랭킹',
    titleColor: '#FFFFFF',
    tagColor: 'rgba(255, 255, 255, 0.68)',
    pillBg: 'rgba(255, 126, 77, 0.18)',
    pillFg: '#FFA27A',
    shadow: { color: 'rgba(0, 0, 0, 0.55)', blur: 28, offsetY: 12 },
  });

  /* 하단 공통 브랜드 한 줄 — 경계 위에 놓지 않고 양쪽 반에 각각 작게 */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(20, 'SB');
  ctx.fillStyle = 'rgba(68, 87, 122, 0.72)';
  ctx.fillText('오늘 시리즈', HALF / 2, 572);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fillText('@oneultop.kr', HALF + HALF / 2, 572);

  return canvas.toBuffer('image/png');
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log('node tools/make_og_links.mjs [--out=app/og-links.png] [--fonts-dir=.fonts] [--top-icon=파일] [--shop-icon=파일]');
    return 0;
  }
  const fontsDir = resolveFontsDir(args.fontsDir);
  if (!fontsDir) {
    console.error('[og-links] Pretendard 폰트를 찾지 못했습니다 (.fonts/ 또는 --fonts-dir)');
    return 1;
  }
  const topIconImg = args.topIcon ? await loadImageFile(path.resolve(args.topIcon)) : await fetchImage(TOP_ICON_URL);
  const shopIconImg = args.shopIcon ? await loadImageFile(path.resolve(args.shopIcon)) : await fetchImage(SHOP_ICON_URL);
  const png = await renderOg({ fontsDir, topIconImg, shopIconImg });
  const out = path.resolve(args.out);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, png);
  console.log(`[og-links] 저장: ${out} (${OG_W}×${OG_H} · ${png.length.toLocaleString('en-US')} bytes)`);
  return 0;
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; }).catch((err) => {
    console.error(`[og-links] 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}
