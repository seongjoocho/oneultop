#!/usr/bin/env node
/**
 * 오늘의탑 · 오늘의쇼핑 — Instagram(@oneultop.kr) 카드뉴스 생성기 (1080×1350 · 4:5)
 * ---------------------------------------------------------------------------------------
 * 하루 2회 슬롯:
 *   · 아침(morning) — 오늘의탑 feed(feed 브랜치) 인기글 TOP 5 카드 (화이트 + 블루 에디토리얼)
 *   · 저녁(evening) — 오늘의쇼핑 feed(feed 브랜치) 인기 상품 TOP 5 카드 (실제 상품 이미지 + 몰·가격·할인율)
 *
 * 원칙
 *   - 글 선정·정제·민감어 필터는 Threads 자동 글과 같은 로직(collector/threads_draft.mjs)을 그대로 재사용한다.
 *     (정치·성인·욕설·핫딜 제외 = tools/test_sensitive_v451.mjs 의 SENSITIVE_RE 기준)
 *   - 고정 사이트 수(24곳·25곳·22곳 …) 문구는 절대 쓰지 않는다 — 사이트는 계속 늘어난다.
 *   - 인스타 본문(캡션)은 순수 텍스트 · URL 0개 · "프로필 링크에서 확인" · 첫 줄 훅 · 번호 질문 · 해시태그 5~8개.
 *   - 렌더링은 @napi-rs/canvas(Skia) + Pretendard(OTF). GitHub Actions 우분투 러너에서 수 초 안에 끝난다.
 *   - PNG(눈 검수·아티팩트용)와 JPEG(인스타 Graph API 는 JPEG만 지원)를 함께 만든다.
 *
 * 사용법:
 *   node collector/ig_card.mjs --mode=morning
 *   node collector/ig_card.mjs --mode=evening --out=downloads/ig_evening.png --jpg-out=downloads/ig_evening.jpg \
 *        --caption-out=downloads/ig_evening_caption.txt --meta-out=downloads/ig_evening_meta.json
 *   node collector/ig_card.mjs --mode=morning --feed-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json
 *   옵션: --feed=(로컬 경로) --shopping-feed-url= --now=ISO --fonts-dir=.fonts --no-jpg --help
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_FEED_URL,
  DEFAULT_SHOPPING_FEED_URL,
  TOP_N,
  cleanProductName,
  cleanTitle,
  discountPct,
  fetchShoppingFeed,
  fmtCount,
  fmtPrice,
  isExcludedItem,
  kstDayOfYear,
  loadFeed,
  pickShoppingProducts,
  pickTopPosts,
  truncate,
} from './threads_draft.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const DEFAULT_FEED_PATH = path.resolve(REPO_ROOT, 'app', 'data', 'feed.json');

export const CARD_W = 1080;
export const CARD_H = 1350;
export const HANDLE = '@oneultop.kr';
export const MAX_CAPTION_CHARS = 2200; // Instagram 캡션 한도
export const IG_MODES = ['morning', 'evening'];
export const MORNING_TITLE_CAPTION_MAX = 46;
export const EVENING_NAME_CAPTION_MAX = 40;

/* ────────────────────────── 색·타이포 (앱 테마와 동일 계열) ────────────────────────── */

export const PALETTE = {
  morning: {
    accent: '#2563EB', accentDeep: '#1D4ED8', accentSoft: '#EAF1FE',
    hero: '#0F172A', text: '#111827', sub: '#64748B', faint: '#94A3B8',
    bgA: '#F9FBFF', bgB: '#E9F0FB', glow: 'rgba(37,99,235,0.13)',
    chip: '#F1F4F9', chipText: '#64748B',
    cardBorder: 'rgba(15,23,42,0.06)', cardShadow: 'rgba(15,23,42,0.08)',
    pillShadow: 'rgba(37,99,235,0.30)',
  },
  evening: {
    accent: '#3D5AFE', accentDeep: '#2A44D9', accentSoft: 'rgba(61,90,254,0.10)',
    hero: '#1D1D1F', text: '#1D1D1F', sub: '#6E6E73', faint: '#B4B4BA',
    bgA: '#FBFBFD', bgB: '#EEF1F9', glow: 'rgba(61,90,254,0.12)',
    chip: '#F1F2F6', chipText: '#86868B',
    hot: '#F25A2B', hotSoft: '#FFF0EA',
    placeholderA: '#EEF0F7', placeholderB: '#E1E7F5',
    cardBorder: 'rgba(29,29,31,0.06)', cardShadow: 'rgba(15,23,42,0.08)',
    pillShadow: 'rgba(61,90,254,0.28)',
  },
};

/* KST 날짜 % 3 로테이션 — 카드 헤드라인 / 캡션 첫 줄 훅 / 번호 질문 */
export const MORNING_HEROES = [
  { line1: '오늘 커뮤니티', lead: '제일 뜨거운 글', accent: '{n}개' },
  { line1: '지금 커뮤니티에서', lead: '난리 난 글', accent: 'TOP {n}' },
  { line1: '아침에 가장 많이', lead: '읽힌 글', accent: 'TOP {n}' },
];
export const EVENING_HEROES = [
  { line1: '오늘 저녁', lead: '제일 많이 담긴', accent: '상품 {n}개' },
  { line1: '오늘의쇼핑', lead: '지금 인기 상품', accent: 'TOP {n}' },
  { line1: '오늘 쇼핑몰에서', lead: '제일 뜨거운', accent: '상품 {n}개' },
];

export const MORNING_HOOKS = [
  '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 글 TOP {n}',
  '👀 지금 커뮤니티에서 난리 난 글, 한 번에 모아봤어요',
  '오늘 커뮤니티에서 가장 많이 읽힌 글 TOP {n} 🔥',
];
export const MORNING_QUESTIONS = [
  '오늘 제일 궁금한 글은 몇 번이에요? 번호로 알려 주세요 👇',
  '1번 vs 2번, 어느 쪽이에요? 댓글로 알려 주세요 💬',
  '오늘 본 글 중 제일 웃긴 건 몇 번이에요? 👇',
];

export const EVENING_HOOKS = [
  '🛒 오늘 저녁, 장바구니에 제일 많이 담긴 상품 TOP {n}',
  '💰 오늘 쇼핑몰에서 가장 인기 있는 상품 {n}개 모았어요',
  '🔥 지금 인기 상품 TOP {n} — 오늘 저녁 뭐 살지 고민될 때',
];
export const EVENING_QUESTIONS = [
  '오늘 바로 담고 싶은 건 몇 번이에요? 번호로 알려 주세요 🛒',
  '1번 vs 2번, 사고 싶은 쪽은 어느 쪽이에요? 💬',
  '오늘 장바구니에 넣을 건 몇 번이에요? 👇',
];

export const MORNING_HASHTAGS = ['#오늘의탑', '#커뮤니티인기글', '#오늘의인기글', '#커뮤니티', '#실시간인기글', '#핫토픽', '#앱추천'];
export const EVENING_HASHTAGS = ['#오늘의쇼핑', '#쇼핑추천', '#인기상품', '#할인정보', '#핫딜', '#쇼핑스타그램', '#패션추천'];

export const MORNING_CTA = '전체 인기글은 프로필 링크에서 오늘의탑 무료로 확인!';
export const EVENING_CTA = '전체 랭킹은 프로필 링크에서 오늘의쇼핑 무료로 확인!';
export const MORNING_FOOTER = '프로필 링크에서 오늘의탑 무료로 확인';
export const EVENING_FOOTER = '프로필 링크에서 오늘의쇼핑 무료로 확인';

/* ────────────────────────── 날짜·공통 ────────────────────────── */

function toDate(now) {
  if (now instanceof Date) return Number.isNaN(now.getTime()) ? new Date() : now;
  if (now != null) {
    const t = Date.parse(String(now));
    if (Number.isFinite(t)) return new Date(t);
  }
  return new Date();
}

/** KST 기준 날짜 조각 — 2026. 12. 28. 월요일 */
export function kstDateParts(now = new Date()) {
  const d = new Date(toDate(now).getTime() + 9 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getUTCDay()];
  const pad = (x) => String(x).padStart(2, '0');
  return {
    year: y, month: m, day, weekday: wd, kstHour: d.getUTCHours(),
    ymd: `${y}-${pad(m)}-${pad(day)}`,
    label: `${y}. ${pad(m)}. ${pad(day)}. ${wd}요일`,
  };
}

/** KST 시각이 정오 전이면 morning, 아니면 evening */
export function autoMode(now = new Date()) {
  return kstDateParts(now).kstHour < 12 ? 'morning' : 'evening';
}

export function normalizeMode(mode) {
  const s = String(mode ?? '').trim().toLowerCase();
  return IG_MODES.includes(s) ? s : null;
}

const fillCount = (tpl, n) => String(tpl).replace('{n}', String(n));
const norm3 = (n) => ((Math.trunc(Number(n)) % 3) + 3) % 3;

/** 항목 하나에 붙는 지표 한 줄 — 댓글 + (추천 또는 조회) */
export function metricText(it) {
  const parts = [];
  const c = fmtCount(it?.comments);
  if (c) parts.push(`댓글 ${c}`);
  const v = fmtCount(it?.votes);
  if (v) parts.push(`추천 ${v}`);
  else {
    const vw = fmtCount(it?.views);
    if (vw) parts.push(`조회 ${vw}`);
  }
  return parts.join(' · ');
}

function siteNameOf(it, siteMap) {
  return String(it?.siteName || siteMap.get(it?.site) || it?.short || it?.site || '').trim();
}

/* ────────────────────────── 모델: 아침(오늘의탑) ────────────────────────── */

/**
 * today's top feed → 아침 카드 모델 (TOP 5 · 민감어 필터 적용).
 * @returns {{ok:boolean, mode:'morning', brand:string, logoText:string, handle:string, dateLabel:string, dateYmd:string,
 *   slotLabel:string, rotation:number, hero:{line1:string, lead:string, accent:string}, captionHook:string,
 *   question:string, cta:string, hashtags:string[], footer:string, items:Array, reason?:string}}
 */
export function buildMorningModel(feed, opts = {}) {
  const now = toDate(opts.now);
  const wantN = Number.isFinite(Number(opts.topN)) ? Math.max(1, Math.floor(Number(opts.topN))) : TOP_N;
  const topN = Math.min(5, wantN);
  const items = Array.isArray(feed?.items) ? feed.items : [];
  const siteMap = new Map(
    (Array.isArray(feed?.meta?.sites) ? feed.meta.sites : []).map((s) => [s?.id, s?.name]),
  );
  /* threads_draft 와 동일한 민감어·성인·정치·핫딜 제외 필터 */
  const eligible = items.filter((it) => !isExcludedItem(it));
  const picked = pickTopPosts(eligible, topN);
  const n = picked.length;
  const rot = opts.rot != null ? norm3(opts.rot) : kstDayOfYear(now) % 3;
  const parts = kstDateParts(now);
  const heroTpl = MORNING_HEROES[rot];

  return {
    ok: n > 0,
    mode: 'morning',
    brand: '오늘의탑',
    logoText: '오탑',
    handle: HANDLE,
    dateLabel: parts.label,
    dateYmd: parts.ymd,
    slotLabel: `아침 인기글 TOP ${n}`,
    rotation: rot,
    hero: { line1: heroTpl.line1, lead: heroTpl.lead, accent: fillCount(heroTpl.accent, n) },
    captionHook: fillCount(MORNING_HOOKS[rot], n),
    question: MORNING_QUESTIONS[rot],
    cta: MORNING_CTA,
    hashtags: MORNING_HASHTAGS.slice(),
    footer: MORNING_FOOTER,
    items: picked.map((it, i) => ({
      rank: i + 1,
      id: it.id,
      title: cleanTitle(it.title),
      siteName: siteNameOf(it, siteMap),
      metric: metricText(it),
      comments: it.comments ?? null,
      votes: it.votes ?? null,
      views: it.views ?? null,
      url: it.url || '',
    })),
    reason: n ? undefined : '표시할 수 있는 글이 없습니다',
  };
}

/* ────────────────────────── 모델: 저녁(오늘의쇼핑) ────────────────────────── */

/** feed.products 행에서 상품 이미지 URL 꺼내기 (cols 기반 배열 행 / 객체 행 모두 지원) */
export function productImageUrlOf(feed, p) {
  const cols = Array.isArray(feed?.cols) ? feed.cols : null;
  const idx = cols ? cols.indexOf('img') : -1;
  const row = Array.isArray(feed?.products) ? feed.products[p?.index] : null;
  if (Array.isArray(row)) {
    const v = idx >= 0 ? row[idx] : null;
    return v == null ? '' : String(v).trim();
  }
  if (row && typeof row === 'object') return String(row.img ?? '').trim();
  return String(p?.img ?? '').trim();
}

/** 상품명 정리 — cleanProductName + 앞머리 프로모션 대괄호 태그([딥브이넥니트1등/…][made])·뒤쪽 상품코드([CRS212854/01181], (GQDCK009D)) 제거 */
export function prettyProductName(raw) {
  let s = cleanProductName(raw);
  const stripped = s.replace(/^(?:\[[^\]]{2,}\]\s*)+/, '').trim();
  if ([...stripped].length >= 6) s = stripped;
  const tailBracket = s.replace(/\s*\[[A-Za-z0-9][A-Za-z0-9_/.-]{4,}\]\s*$/, '').trim();
  if ([...tailBracket].length >= 6) s = tailBracket;
  const tailParen = s.replace(/\s*\([A-Z0-9][A-Z0-9_-]{4,}\)\s*$/, '').trim();
  if ([...tailParen].length >= 6) s = tailParen;
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * today's shopping feed → 저녁 카드 모델 (다른 몰 TOP 5 · 민감어 필터 적용).
 */
export function buildEveningModel(feed, opts = {}) {
  const now = toDate(opts.now);
  const wantN = Number.isFinite(Number(opts.topN)) ? Math.max(1, Math.floor(Number(opts.topN))) : TOP_N;
  const topN = Math.min(5, wantN);
  const picked = pickShoppingProducts(feed, topN);
  const n = picked.length;
  const rot = opts.rot != null ? norm3(opts.rot) : kstDayOfYear(now) % 3;
  const parts = kstDateParts(now);
  const heroTpl = EVENING_HEROES[rot];

  const items = picked.map((p, i) => {
    const price = Number(p.price);
    const origNum = Number(p.orig);
    const orig = Number.isFinite(origNum) && origNum > price ? origNum : null;
    const pct = discountPct(p);
    return {
      rank: i + 1,
      id: p.id,
      name: prettyProductName(p.name),
      rawName: p.name,
      brand: String(p.brand ?? '').trim(),
      mall: String(p.mall ?? '').trim(),
      price,
      priceText: fmtPrice(price),
      orig,
      origText: orig ? fmtPrice(orig) : '',
      discountPct: pct,
      img: productImageUrlOf(feed, p),
      url: p.url || '',
    };
  });

  return {
    ok: n > 0,
    mode: 'evening',
    brand: '오늘의쇼핑',
    logoText: '오쇼',
    handle: HANDLE,
    dateLabel: parts.label,
    dateYmd: parts.ymd,
    slotLabel: `저녁 인기 상품 TOP ${n}`,
    rotation: rot,
    hero: { line1: heroTpl.line1, lead: heroTpl.lead, accent: fillCount(heroTpl.accent, n) },
    captionHook: fillCount(EVENING_HOOKS[rot], n),
    question: EVENING_QUESTIONS[rot],
    cta: EVENING_CTA,
    hashtags: EVENING_HASHTAGS.slice(),
    footer: EVENING_FOOTER,
    items,
    reason: n ? undefined : '표시할 수 있는 상품이 없습니다',
  };
}

/* ────────────────────────── 캡션 (순수 텍스트 · URL 0개) ────────────────────────── */

/**
 * 모델 → Instagram 캡션.
 * 첫 줄 훅 · 번호 목록 · 번호 질문 · 프로필 링크 안내 · 해시태그 5~8개. 본문 URL 없음.
 */
export function buildCaption(model) {
  if (!model?.ok || !Array.isArray(model.items) || !model.items.length) return '';
  const lines = [model.captionHook, ''];
  for (const it of model.items) {
    if (model.mode === 'morning') {
      const title = truncate(it.title, MORNING_TITLE_CAPTION_MAX);
      const meta = [it.siteName, it.metric].filter(Boolean).join(' · ');
      lines.push(`${it.rank}. ${title}${meta ? ` (${meta})` : ''}`);
    } else {
      const name = truncate(it.name, EVENING_NAME_CAPTION_MAX);
      const tail = [it.mall, it.priceText, it.discountPct ? `${it.discountPct}%↓` : ''].filter(Boolean).join(' · ');
      lines.push(`${it.rank}. ${name}${tail ? ` (${tail})` : ''}`);
    }
  }
  lines.push('', model.question, model.cta, '', (model.hashtags || []).join(' '));
  return lines.join('\n');
}

/* ────────────────────────── 폰트 ────────────────────────── */

export const FONT_FILES = {
  R: 'Pretendard-Regular.otf',
  M: 'Pretendard-Medium.otf',
  SB: 'Pretendard-SemiBold.otf',
  B: 'Pretendard-Bold.otf',
  EB: 'Pretendard-ExtraBold.otf',
};

/** Pretendard OTF 5종이 있는 폴더 찾기 */
export function resolveFontsDir(explicit = null) {
  const candidates = [
    explicit,
    process.env.IG_FONTS_DIR,
    path.join(REPO_ROOT, '.fonts'),
    path.join(REPO_ROOT, 'collector', 'fonts'),
    path.join(os.homedir(), '.fonts'),
    '/workspace/.fonts',
  ].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(path.join(dir, FONT_FILES.B)) && existsSync(path.join(dir, FONT_FILES.EB))) return dir;
  }
  return null;
}

let _canvasMod = null;
let _fontsRegisteredFor = null;

async function loadCanvasMod() {
  if (!_canvasMod) _canvasMod = await import('@napi-rs/canvas');
  return _canvasMod;
}

function registerFonts(mod, fontsDir) {
  if (_fontsRegisteredFor === fontsDir) return;
  for (const [key, file] of Object.entries(FONT_FILES)) {
    const full = path.join(fontsDir, file);
    if (!existsSync(full)) throw new Error(`Pretendard 폰트가 없습니다: ${full}`);
    mod.GlobalFonts.registerFromPath(full, `Pretendard${key}`);
  }
  _fontsRegisteredFor = fontsDir;
}

const FONT_KEYS = new Set(Object.keys(FONT_FILES));
const font = (size, key = 'B') => `${Math.round(size)}px Pretendard${FONT_KEYS.has(key) ? key : 'B'}`;

/* ────────────────────────── 캔버스 그리기 도우미 ────────────────────────── */

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBackground(ctx, pal) {
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  g.addColorStop(0, pal.bgA);
  g.addColorStop(0.6, '#F5F7FC');
  g.addColorStop(1, pal.bgB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glow = ctx.createRadialGradient(985, 30, 0, 985, 30, 640);
  glow.addColorStop(0, pal.glow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, 720);

  const glow2 = ctx.createRadialGradient(90, 1330, 0, 90, 1330, 560);
  glow2.addColorStop(0, pal.glow);
  glow2.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 800, 760, 550);
}

function drawHeader(ctx, model, pal) {
  const M = 64;
  const logoY = 52;
  const logoSize = 56;
  const lg = ctx.createLinearGradient(M, logoY, M + logoSize, logoY + logoSize);
  lg.addColorStop(0, pal.accent);
  lg.addColorStop(1, pal.accentDeep);
  rr(ctx, M, logoY, logoSize, logoSize, 18);
  ctx.fillStyle = lg;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(23, 'EB');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(model.logoText, M + logoSize / 2, logoY + logoSize / 2 + 1);

  ctx.textAlign = 'left';
  ctx.font = font(33, 'EB');
  ctx.fillStyle = pal.hero;
  ctx.fillText(model.brand, M + logoSize + 18, logoY + logoSize / 2 + 1);

  /* 오른쪽 — 계정 핸들 알약 */
  ctx.font = font(24, 'SB');
  const hw = ctx.measureText(model.handle).width;
  const pw = hw + 44;
  const ph = 46;
  const px = CARD_W - M - pw;
  const py = logoY + (logoSize - ph) / 2;
  rr(ctx, px, py, pw, ph, ph / 2);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.textAlign = 'center';
  ctx.fillText(model.handle, px + pw / 2, py + ph / 2 + 1);

  /* 날짜 · 슬롯 한 줄 */
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(26, 'M');
  ctx.fillStyle = pal.sub;
  ctx.fillText(`${model.dateLabel} · ${model.slotLabel}`, M, 166);
}

/** 히어로 2줄 — 둘째 줄의 강조 단어(숫자)만 포인트 컬러 */
function drawHero(ctx, model, pal) {
  const size = model.mode === 'morning' ? 82 : 76;
  const lh = Math.round(size * 1.14);
  let y = 196;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = font(size, 'EB');
  ctx.fillStyle = pal.hero;
  ctx.fillText(model.hero.line1, 64, y);
  y += lh;
  ctx.fillText(model.hero.lead, 64, y);
  const leadW = ctx.measureText(model.hero.lead).width + ctx.measureText(' ').width;
  ctx.fillStyle = pal.accent;
  ctx.fillText(model.hero.accent, 64 + leadW, y);
}

function drawCardBox(ctx, x, y, w, h, r, pal) {
  ctx.save();
  ctx.shadowColor = pal.cardShadow;
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pal.cardBorder;
  rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
  ctx.stroke();
  ctx.restore();
}

/**
 * 여러 줄 감싸기(줄바꿈) — 단어 경계 우선, 한 단어가 넘치면 글자 단위로 자른다.
 * maxLines 를 넘으면 마지막 줄에 … 를 붙인다.
 * @returns {string[]}
 */
export function wrapText(ctx, text, maxWidth, maxLines) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const widthOf = (s) => ctx.measureText(s).width;
  const words = clean.split(' ');
  const lines = [];
  let cur = '';

  const pushLongWord = (word) => {
    for (const ch of word) {
      const next = cur ? cur + ch : ch;
      if (widthOf(next) > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
  };

  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (widthOf(candidate) <= maxWidth) {
      cur = candidate;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = '';
    }
    if (widthOf(w) <= maxWidth) cur = w;
    else pushLongWord(w);
  }
  if (cur) lines.push(cur);

  if (lines.length <= maxLines) return lines;
  const out = lines.slice(0, maxLines);
  let last = out[maxLines - 1];
  const ell = '…';
  while (last.length && widthOf(last + ell) > maxWidth) last = last.slice(0, -1);
  out[maxLines - 1] = `${last.trimEnd()}${ell}`;
  return out;
}

/* ────────────────────────── 아침: 오늘의탑 TOP 5 ────────────────────────── */

function drawMorningRows(ctx, model, pal, topY, bottomY) {
  const items = model.items;
  const n = items.length;
  const cardX = 64;
  const cardW = CARD_W - cardX * 2; // 952
  const gap = 12;
  const rowH = Math.floor((bottomY - topY - gap * (n - 1)) / n);
  const titleSize = 35;
  const titleLh = 44;
  const metaSize = 24;
  const metaH = 30;

  items.forEach((it, i) => {
    const y = topY + i * (rowH + gap);
    drawCardBox(ctx, cardX, y, cardW, rowH, 30, pal);

    /* 순위 칩 */
    const chip = 66;
    const cx = cardX + 30;
    const cy = y + (rowH - chip) / 2;
    rr(ctx, cx, cy, chip, chip, 20);
    ctx.fillStyle = i === 0 ? pal.accentSoft : pal.chip;
    ctx.fill();
    ctx.font = font(34, 'EB');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = i === 0 ? pal.accent : pal.chipText;
    ctx.fillText(String(it.rank), cx + chip / 2, cy + chip / 2 + 1);

    /* 제목(최대 2줄) + 출처·지표 */
    const tx = cardX + 126;
    const tw = cardW - 126 - 32;
    ctx.textAlign = 'left';
    ctx.font = font(titleSize, 'B');
    const lines = wrapText(ctx, it.title, tw, 2);
    const titleH = lines.length * titleLh;
    const blockH = titleH + 8 + metaH;
    const ty = y + (rowH - blockH) / 2 + 1;

    ctx.textBaseline = 'top';
    ctx.fillStyle = pal.hero;
    lines.forEach((ln, k) => ctx.fillText(ln, tx, ty + k * titleLh));

    const my = ty + titleH + 8;
    ctx.font = font(metaSize, 'SB');
    ctx.fillStyle = pal.accent;
    ctx.fillText(it.siteName, tx, my);
    const sw = ctx.measureText(it.siteName).width;
    if (it.metric) {
      ctx.font = font(metaSize, 'M');
      ctx.fillStyle = pal.sub;
      ctx.fillText(`  ·  ${it.metric}`, tx + sw, my);
    }
    void metaH;
  });
}

/* ────────────────────────── 저녁: 오늘의쇼핑 TOP 5 ────────────────────────── */

function mallShort(mall) {
  const s = String(mall ?? '').trim();
  if (!s) return '쇼핑';
  const arr = [...s.replace(/\s+/g, '')];
  return arr.slice(0, 2).join('');
}

function drawRoundedImage(ctx, img, x, y, w, h, r) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  const srcRatio = img.width / img.height;
  const dstRatio = w / h;
  let sw; let sh; let sx; let sy;
  if (srcRatio > dstRatio) {
    sh = img.height;
    sw = sh * dstRatio;
    sx = (img.width - sw) / 2;
    sy = 0;
  } else {
    sw = img.width;
    sh = sw / dstRatio;
    sx = 0;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawImagePlaceholder(ctx, it, x, y, size, pal) {
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, pal.placeholderA);
  g.addColorStop(1, pal.placeholderB);
  rr(ctx, x, y, size, size, 22);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.font = font(30, 'EB');
  ctx.fillStyle = '#9BA8C4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mallShort(it.mall), x + size / 2, y + size / 2 + 1);
}

function drawEveningRows(ctx, model, pal, topY, bottomY, images) {
  const items = model.items;
  const n = items.length;
  const cardX = 64;
  const cardW = CARD_W - cardX * 2;
  const gap = 10;
  const rowH = Math.floor((bottomY - topY - gap * (n - 1)) / n);
  const imgSize = 120;
  const nameSize = 29;
  const nameLh = 34;
  const topSize = 23;
  const topH = 28;
  const priceH = 36;

  items.forEach((it, i) => {
    const y = topY + i * (rowH + gap);
    drawCardBox(ctx, cardX, y, cardW, rowH, 30, pal);

    /* 상품 이미지 (로드 실패·없음 → 깔끔한 대체 블록) */
    const ix = cardX + 18;
    const iy = y + (rowH - imgSize) / 2;
    const im = images?.[i];
    if (im?.ok) drawRoundedImage(ctx, im.image, ix, iy, imgSize, imgSize, 22);
    else drawImagePlaceholder(ctx, it, ix, iy, imgSize, pal);

    const tx = ix + imgSize + 24;
    const tw = cardX + cardW - 30 - tx;
    ctx.textAlign = 'left';

    /* 이름 줄 계산(최대 2줄) */
    ctx.font = font(nameSize, 'B');
    const lines = wrapText(ctx, it.name, tw, 2);
    const nameH = lines.length * nameLh;
    const blockH = topH + 2 + nameH + 2 + priceH;
    let curY = y + (rowH - blockH) / 2;

    /* 윗줄: 순위 · 몰 · 브랜드 */
    ctx.textBaseline = 'top';
    ctx.font = font(topSize, 'EB');
    ctx.fillStyle = pal.accent;
    ctx.fillText(String(it.rank), tx, curY + 1);
    let xCursor = tx + ctx.measureText(String(it.rank)).width + 10;

    ctx.font = font(topSize, 'SB');
    ctx.fillStyle = pal.text;
    ctx.fillText(it.mall, xCursor, curY);
    xCursor += ctx.measureText(it.mall).width;

    if (it.brand) {
      ctx.font = font(22, 'M');
      ctx.fillStyle = pal.faint;
      ctx.fillText(`· ${it.brand}`, xCursor + 8, curY + 1);
    }
    curY += topH + 2;

    /* 상품명(최대 2줄) */
    ctx.font = font(nameSize, 'B');
    ctx.fillStyle = pal.hero;
    lines.forEach((ln, k) => ctx.fillText(ln, tx, curY + k * nameLh));
    curY += nameH + 2;

    /* 가격 · 할인율 · 정가(취소선) */
    ctx.font = font(33, 'EB');
    ctx.fillStyle = pal.text;
    ctx.fillText(it.priceText, tx, curY);
    let px2 = tx + ctx.measureText(it.priceText).width + 12;

    if (it.discountPct) {
      const dt = `${it.discountPct}%↓`;
      ctx.font = font(22, 'EB');
      const dw = ctx.measureText(dt).width;
      const pw = dw + 20;
      const ph = 32;
      rr(ctx, px2, curY + 2, pw, ph, 10);
      ctx.fillStyle = pal.hotSoft;
      ctx.fill();
      ctx.fillStyle = pal.hot;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dt, px2 + pw / 2, curY + 2 + ph / 2 + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      px2 += pw + 10;
    }

    if (it.origText) {
      ctx.font = font(22, 'M');
      ctx.fillStyle = pal.faint;
      const ow = ctx.measureText(it.origText).width;
      const oy = curY + 8;
      ctx.fillText(it.origText, px2, oy);
      ctx.save();
      ctx.strokeStyle = pal.faint;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px2, oy + 15);
      ctx.lineTo(px2 + ow, oy + 15);
      ctx.stroke();
      ctx.restore();
    }
  });
}

/* ────────────────────────── 하단 알약 버튼 ────────────────────────── */

function drawFooter(ctx, model, pal, footerY, footerH) {
  const text = `${model.footer} →`;
  let fs = 28;
  ctx.font = font(fs, 'EB');
  const maxTextW = CARD_W - 128 - 88;
  let tw = ctx.measureText(text).width;
  while (tw > maxTextW && fs > 20) {
    fs -= 1;
    ctx.font = font(fs, 'EB');
    tw = ctx.measureText(text).width;
  }
  const pw = Math.min(CARD_W - 128, tw + 88);
  const px = (CARD_W - pw) / 2;
  const g = ctx.createLinearGradient(px, footerY, px + pw, footerY + footerH);
  g.addColorStop(0, pal.accent);
  g.addColorStop(1, pal.accentDeep);
  ctx.save();
  ctx.shadowColor = pal.pillShadow;
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  rr(ctx, px, footerY, pw, footerH, footerH / 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(fs, 'EB');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + pw / 2, footerY + footerH / 2 + 1);
  ctx.textAlign = 'left';
}

/* ────────────────────────── 상품 이미지 받기 ────────────────────────── */

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * 상품 이미지 1장 받아서 디코드. 실패하면 {ok:false, reason} → 호출부가 대체 블록을 그린다.
 * ① 일반 브라우저 UA 로 요청 → 실패 시 상품 페이지 origin Referer 를 붙여 1회 재시도.
 */
export async function fetchProductImage(url, { fetchImpl = globalThis.fetch, timeoutMs = 9000, referer = '' } = {}) {
  const clean = String(url ?? '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return { ok: false, reason: 'no-url' };
  if (typeof fetchImpl !== 'function') return { ok: false, reason: 'no-fetch' };
  let mod = null;
  try {
    mod = await loadCanvasMod();
  } catch (err) {
    return { ok: false, reason: `canvas-unavailable: ${err?.message || err}` };
  }
  const tries = [{ headers: { 'user-agent': BROWSER_UA, accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8' } }];
  if (referer) {
    try {
      const origin = new URL(referer).origin;
      tries.push({ headers: { 'user-agent': BROWSER_UA, accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8', referer: `${origin}/` } });
    } catch { /* referer 무시 */ }
  }
  let lastReason = 'unknown';
  for (const t of tries) {
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const res = await fetchImpl(clean, { headers: t.headers, signal });
      if (!res || !res.ok) {
        lastReason = `HTTP ${res?.status ?? '?'}`;
        continue;
      }
      const ct = String(res.headers?.get?.('content-type') || '');
      if (ct && !/^image\//i.test(ct) && !/octet-stream/i.test(ct)) {
        lastReason = `content-type ${ct}`;
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) { lastReason = 'empty'; continue; }
      if (buf.length > MAX_IMAGE_BYTES) { lastReason = 'too-large'; continue; }
      const image = await mod.loadImage(buf);
      return { ok: true, image, bytes: buf.length };
    } catch (err) {
      lastReason = err?.message || String(err);
    }
  }
  return { ok: false, reason: lastReason };
}

/* ────────────────────────── 렌더 ────────────────────────── */

/**
 * 모델 → 1080×1350 카드 PNG · JPEG 버퍼.
 * @returns {Promise<{png: Buffer, jpg: Buffer, images: Array<{ok:boolean, reason:string|null}>}>}
 */
export async function renderCard(model, opts = {}) {
  if (!model?.ok) throw new Error(model?.reason || '카드 모델이 비어 있습니다');
  const mod = await loadCanvasMod();
  const fontsDir = resolveFontsDir(opts.fontsDir);
  if (!fontsDir) {
    throw new Error('Pretendard 폰트를 찾지 못했습니다 — .fonts/ 에 넣거나 --fonts-dir 로 지정하세요');
  }
  registerFonts(mod, fontsDir);

  const pal = PALETTE[model.mode];
  const images = model.mode === 'evening'
    ? await Promise.all(model.items.map((it) => fetchProductImage(it.img, {
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.imageTimeoutMs ?? 9000,
      referer: it.url || '',
    })))
    : [];

  const canvas = mod.createCanvas(CARD_W, CARD_H);
  const ctx = canvas.getContext('2d');

  const footerH = 64;
  const footerY = CARD_H - 44 - footerH; // 1242
  const listTop = model.mode === 'morning' ? 404 : 396;
  const listBottom = footerY - 28;

  drawBackground(ctx, pal);
  drawHeader(ctx, model, pal);
  drawHero(ctx, model, pal);
  if (model.mode === 'morning') drawMorningRows(ctx, model, pal, listTop, listBottom);
  else drawEveningRows(ctx, model, pal, listTop, listBottom, images);
  drawFooter(ctx, model, pal, footerY, footerH);

  const png = canvas.toBuffer('image/png');
  const jpg = canvas.toBuffer('image/jpeg', 94);
  return {
    png,
    jpg,
    images: images.map((im) => ({ ok: Boolean(im?.ok), reason: im?.reason ?? null })),
  };
}

/* ────────────────────────── CLI ────────────────────────── */

export function parseArgs(argv = []) {
  const out = {
    mode: null, out: null, jpgOut: null, captionOut: null, metaOut: null,
    feed: null, feedUrl: null, shoppingFeedUrl: null, now: null, fontsDir: null,
    noJpg: false, help: false,
  };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--no-jpg') out.noJpg = true;
    else if (a.startsWith('--mode=')) out.mode = normalizeMode(a.slice('--mode='.length));
    else if (a === '--mode') out.mode = normalizeMode(tokens[++i]);
    else if (a.startsWith('--out=')) out.out = a.slice('--out='.length);
    else if (a === '--out') out.out = tokens[++i] ?? null;
    else if (a.startsWith('--jpg-out=')) out.jpgOut = a.slice('--jpg-out='.length);
    else if (a === '--jpg-out') out.jpgOut = tokens[++i] ?? null;
    else if (a.startsWith('--caption-out=')) out.captionOut = a.slice('--caption-out='.length);
    else if (a === '--caption-out') out.captionOut = tokens[++i] ?? null;
    else if (a.startsWith('--meta-out=')) out.metaOut = a.slice('--meta-out='.length);
    else if (a === '--meta-out') out.metaOut = tokens[++i] ?? null;
    else if (a.startsWith('--feed=')) out.feed = a.slice('--feed='.length);
    else if (a === '--feed') out.feed = tokens[++i] ?? null;
    else if (a.startsWith('--feed-url=')) out.feedUrl = a.slice('--feed-url='.length);
    else if (a === '--feed-url') out.feedUrl = tokens[++i] ?? null;
    else if (a.startsWith('--shopping-feed-url=')) out.shoppingFeedUrl = a.slice('--shopping-feed-url='.length);
    else if (a === '--shopping-feed-url') out.shoppingFeedUrl = tokens[++i] ?? null;
    else if (a.startsWith('--now=')) out.now = a.slice('--now='.length);
    else if (a === '--now') out.now = tokens[++i] ?? null;
    else if (a.startsWith('--fonts-dir=')) out.fontsDir = a.slice('--fonts-dir='.length);
    else if (a === '--fonts-dir') out.fontsDir = tokens[++i] ?? null;
  }
  return out;
}

function usage() {
  return [
    '오늘의탑 · 오늘의쇼핑 Instagram 카드뉴스 생성기 (1080×1350 · 4:5)',
    '  node collector/ig_card.mjs --mode=morning|evening [--out=경로] [--jpg-out=경로] [--caption-out=경로] [--meta-out=경로]',
    '       [--feed=로컬경로] [--feed-url=URL] [--shopping-feed-url=URL] [--now=ISO] [--fonts-dir=.fonts] [--no-jpg]',
    `  오늘의탑 feed(아침): ${DEFAULT_FEED_URL}`,
    `  오늘의쇼핑 feed(저녁): ${DEFAULT_SHOPPING_FEED_URL}`,
    '  기본 출력: downloads/ig_<mode>.png · .jpg · _caption.txt · _meta.json (현재 폴더 기준)',
  ].join('\n');
}

async function fetchShoppingWithRetry(url, { fetchImpl, attempts = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let lastErr = null;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fetchShoppingFeed(url, { fetchImpl, timeoutMs: 25000 });
    } catch (err) {
      lastErr = err;
      if (i < attempts) await sleep(2000);
    }
  }
  throw lastErr || new Error('쇼핑 feed 실패');
}

export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(usage());
    return 0;
  }
  const stdout = deps.stdout || console.log;
  const stderr = deps.stderr || console.error;
  const now = args.now ? toDate(args.now) : (typeof deps.now === 'function' ? deps.now() : new Date());
  const mode = args.mode || autoMode(now);

  let model = null;
  if (mode === 'morning') {
    const feedPath = args.feed ? path.resolve(args.feed) : DEFAULT_FEED_PATH;
    const feedUrl = args.feedUrl ? String(args.feedUrl).trim() : null;
    const loaded = await loadFeed({
      feedPath,
      feedUrl: feedUrl || DEFAULT_FEED_URL,
      feedGiven: Boolean(args.feed),
      urlGiven: Boolean(feedUrl),
      now,
      fetchImpl: deps.fetchImpl,
    });
    if (!loaded.ok) {
      stderr(`[ig_card] 오늘의탑 feed 를 읽지 못했습니다: ${loaded.errors?.join(' / ') || feedPath}`);
      return 1;
    }
    const stamp = loaded.feed?.meta?.updatedAtKst || loaded.feed?.meta?.updatedAt || '시각 없음';
    stdout(`[ig_card] 오늘의탑 feed: ${loaded.source === 'remote' ? `원격 ${loaded.url}` : `로컬 ${loaded.path}`} · ${stamp} · ${Array.isArray(loaded.feed?.items) ? loaded.feed.items.length : 0}건`);
    model = buildMorningModel(loaded.feed, { now });
  } else {
    const url = (args.shoppingFeedUrl && String(args.shoppingFeedUrl).trim()) || DEFAULT_SHOPPING_FEED_URL;
    let feed = null;
    try {
      feed = deps.shoppingFeed || await fetchShoppingWithRetry(url, { fetchImpl: deps.fetchImpl, sleep: deps.sleep });
    } catch (err) {
      stderr(`[ig_card] 오늘의쇼핑 feed 를 읽지 못했습니다: ${url} (${err?.message || err})`);
      return 1;
    }
    stdout(`[ig_card] 오늘의쇼핑 feed: ${url} · ${feed?.generatedAt || '시각 없음'} · ${Array.isArray(feed?.products) ? feed.products.length : 0}개 상품`);
    model = buildEveningModel(feed, { now });
  }

  if (!model.ok) {
    stderr(`[ig_card] ${mode} 카드를 만들 수 없습니다: ${model.reason}`);
    return 1;
  }

  const caption = buildCaption(model);
  const outBase = args.out ? path.resolve(args.out) : path.join(process.cwd(), 'downloads', `ig_${mode}.png`);
  const jpgOut = args.noJpg ? null : (args.jpgOut ? path.resolve(args.jpgOut) : outBase.replace(/\.png$/i, '') + '.jpg');
  const captionOut = args.captionOut ? path.resolve(args.captionOut) : outBase.replace(/\.png$/i, '') + '_caption.txt';
  const metaOut = args.metaOut ? path.resolve(args.metaOut) : outBase.replace(/\.png$/i, '') + '_meta.json';

  let rendered;
  try {
    rendered = await renderCard(model, {
      fontsDir: args.fontsDir,
      fetchImpl: deps.fetchImpl,
      imageTimeoutMs: deps.imageTimeoutMs,
    });
  } catch (err) {
    stderr(`[ig_card] 렌더 실패: ${err?.message || err}`);
    return 1;
  }

  mkdirSync(path.dirname(outBase), { recursive: true });
  writeFileSync(outBase, rendered.png);
  if (jpgOut) writeFileSync(jpgOut, rendered.jpg);
  mkdirSync(path.dirname(captionOut), { recursive: true });
  writeFileSync(captionOut, `${caption}\n`, 'utf8');
  if (metaOut) {
    mkdirSync(path.dirname(metaOut), { recursive: true });
    writeFileSync(metaOut, `${JSON.stringify({
      ...model,
      caption,
      captionChars: [...caption].length,
      imageSize: [CARD_W, CARD_H],
      imageFetch: rendered.images,
      generatedAt: new Date().toISOString(),
    }, null, 2)}\n`, 'utf8');
  }

  stdout('[캡션]');
  stdout(caption);
  stdout('---');
  stdout(`[ig_card] mode=${mode} · 카드 ${CARD_W}×${CARD_H} · 아이템 ${model.items.length}개 · 회전 ${model.rotation} · 캡션 ${[...caption].length}자`);
  stdout(`[ig_card] PNG: ${outBase} (${rendered.png.length.toLocaleString('en-US')} bytes)`);
  if (jpgOut) stdout(`[ig_card] JPG: ${jpgOut} (${rendered.jpg.length.toLocaleString('en-US')} bytes)`);
  stdout(`[ig_card] 캡션 저장: ${captionOut}`);
  if (metaOut) stdout(`[ig_card] 메타 저장: ${metaOut}`);
  if (mode === 'evening') {
    const failed = rendered.images.map((im, i) => (im.ok ? null : `#${i + 1}:${im.reason}`)).filter(Boolean);
    stdout(`[ig_card] 상품 이미지 ${rendered.images.length - failed.length}/${rendered.images.length} 로드${failed.length ? ` · 대체 블록 ${failed.join(', ')}` : ''}`);
  }
  return 0;
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; }).catch((err) => {
    console.error(`[ig_card] 예기치 못한 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}
