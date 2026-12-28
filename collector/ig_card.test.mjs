#!/usr/bin/env node
/**
 * collector/ig_card.mjs 단위 테스트
 *   node --test collector/ig_card.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CARD_H, CARD_W, MAX_CAPTION_CHARS, buildCaption, buildEveningModel, buildMorningModel,
  kstDateParts, main, metricText, prettyProductName, productImageUrlOf, renderCard, resolveFontsDir, wrapText,
} from './ig_card.mjs';

const NOW_AM = '2026-12-28T08:30:00+09:00';

function mkTopFeed() {
  const mk = (id, title, comments, votes, extra = {}) => ({
    id, site: extra.site || 'theqoo', siteName: extra.siteName || '더쿠', short: extra.short || '더쿠',
    title, comments, votes, views: null, url: `https://example.com/${id}`, category: extra.category || '이슈', rank: 1,
    ...extra,
  });
  return {
    meta: { updatedAtKst: '2026-12-28 08:10 KST', sites: [{ id: 'theqoo', name: '더쿠' }, { id: 'fmkorea', name: '에펨코리아' }] },
    items: [
      mk('a1', '현시각 2030이 어리둥절한 점.jpg', 100, 900),
      mk('a2', '훈육 잘한다고 댓글 난리난 눈사람 건드리지 말라고 하는 아들 아버지', 90, 800, { site: 'fmkorea', siteName: '' }),
      mk('a3', '취향에 맞으면 진짜 취향이고 아니면 아닐 호불호 갈리는 드라마', 80, 300),
      mk('a4', '800억 대작 넷플릭스 오리지널 천천히 강렬하게 성적', 70, 200),
      mk('a5', '남편 때문에 회사에서 울었네요', 60, 100),
      mk('a6', '겨울에 꼭 먹어야 하는 과일 순위 공개', 50, 50),
      /* 민감어·성인·정치·핫딜·예시 — 점수가 더 높아도 반드시 제외 */
      mk('s1', '정치 이슈 대통령 탄핵', 9999, 9999),
      mk('s2', '성매매 후기', 9999, 9999),
      mk('s3', 'ㅅㅅ 후기', 9999, 9999),
      mk('s4', '핫딜 정보', 9999, 9999, { category: '핫딜' }),
      mk('s5', '예시 카드', 9999, 9999, { sample: true }),
      mk('s6', '유머 - 이슈 게시판 글', 9999, 9999, { category: '유머 - 이슈' }),
      mk('d1', '현시각 2030이 어리둥절한 점', 100, 899), // 제목 중복(점수는 a1 바로 아래)
    ],
  };
}

function mkShopFeed() {
  const sites = [
    { id: 'm1', name: '몰A', ok: true, stale: false },
    { id: 'm2', name: '몰B', ok: true, stale: false },
    { id: 'm3', name: '몰C', ok: true, stale: false },
    { id: 'm4', name: '몰D', ok: true, stale: false },
    { id: 'm5', name: '몰E', ok: true, stale: false },
  ];
  const cols = ['id', 'site', 'brand', 'name', 'price', 'orig', 'disc', 'img', 'url', 'cat', 'cross', 'pct', 'score', 'hot', 'bundle', 'rd'];
  const row = (id, siteIdx, brand, name, price, orig, disc, img, score) => [
    id, siteIdx, brand, name, price, orig, disc, img, `https://shop.example.com/${id}`, 'knit', 1, 90, score, 0, 1, 0,
  ];
  const products = [
    row('p1', 0, '브랜드1', '러블리 부클 니트 가디건 (GQDCK009D)', 24900, 109000, 77, 'https://img.example.com/1.jpg', 95),
    row('p2', 1, '', '크록스 클래식 클로그 [CRS212854/0118127]', 49000, 94900, 48, 'https://img.example.com/2.jpg', 93),
    row('p3', 2, '에스트라', '아토베리어365 크림 80ml 2개', 47520, 66000, 28, 'https://img.example.com/3.jpg', 91),
    row('p4', 3, '니썸', '[딥브이넥니트1등/+겨울ver레이어드/퍼플니트][made]그루브딥브이넥니트 - 7color', 26080, 69900, 63, 'https://img.example.com/4.jpg', 89),
    row('p5', 4, '비르반테', '캐시미어 터치 하이넥 니트', 45410, 129000, 64, 'https://img.example.com/5.jpg', 88),
    row('p6', 0, '브랜드1', '같은 몰의 다음 상품', 10000, 20000, 50, 'https://img.example.com/6.jpg', 87),
    row('bad', 1, '', '성인 용품 성매매', 1000, 2000, 50, 'https://img.example.com/bad.jpg', 99.9),
    row('nop', 2, '', '가격 없는 상품', 0, 0, 0, '', 99.8),
  ];
  return {
    generatedAt: '2026-12-28T08:05:00+09:00',
    sites,
    cols,
    products,
    totals: { products: products.length, sitesTotal: 5 },
  };
}

test('kstDateParts — KST 날짜 라벨', () => {
  const p = kstDateParts(NOW_AM);
  assert.equal(p.ymd, '2026-12-28');
  assert.equal(p.label, '2026. 12. 28. 월요일');
  assert.equal(p.kstHour, 8);
  /* UTC 23:30 은 다음날 KST 08:30 */
  const q = kstDateParts('2026-12-27T23:30:00Z');
  assert.equal(q.ymd, '2026-12-28');
});

test('아침 모델 — 민감어·성인·정치·핫딜·예시·중복을 빼고 TOP 5', () => {
  const m = buildMorningModel(mkTopFeed(), { now: NOW_AM });
  assert.equal(m.ok, true);
  assert.equal(m.mode, 'morning');
  assert.equal(m.brand, '오늘의탑');
  assert.equal(m.handle, '@oneultop.kr');
  assert.equal(m.items.length, 5);
  assert.deepEqual(m.items.map((it) => it.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(m.items.map((it) => it.id), ['a1', 'a2', 'a3', 'a4', 'a5']);
  /* .jpg 확장자 제거·사이트 이름 폴백(meta.sites) */
  assert.equal(m.items[0].title, '현시각 2030이 어리둥절한 점');
  assert.equal(m.items[1].siteName, '에펨코리아');
  assert.equal(m.items[0].siteName, '더쿠');
  /* 지표는 댓글 우선 + 추천 */
  assert.equal(m.items[0].metric, '댓글 100 · 추천 900');
  assert.equal(metricText({ comments: 770, views: 117140, votes: null }), '댓글 770 · 조회 12만');
});

test('아침 모델 — 글이 없으면 ok:false', () => {
  const m = buildMorningModel({ items: [] }, { now: NOW_AM });
  assert.equal(m.ok, false);
  assert.equal(buildCaption(m), '');
});

test('아침 캡션 — 첫 줄 훅 · 번호 1~5 · 번호 질문 · 프로필 링크 · 해시태그 5~8 · URL 0 · 2200자 이하', () => {
  const m = buildMorningModel(mkTopFeed(), { now: NOW_AM });
  const cap = buildCaption(m);
  const lines = cap.split('\n');
  assert.equal(lines[0], m.captionHook);
  assert.ok(lines[0].length > 0);
  assert.ok(cap.includes(m.question));
  assert.ok(cap.includes('프로필 링크'));
  for (let i = 1; i <= 5; i++) assert.ok(cap.includes(`${i}. `), `${i}번 줄 없음`);
  const tags = cap.match(/#[^\s#]+/g) || [];
  assert.ok(tags.length >= 5 && tags.length <= 8, `해시태그 ${tags.length}개`);
  assert.equal(/https?:\/\/|www\.|\.(com|net|app)\b/i.test(cap), false, '캡션에 URL 금지');
  assert.equal(/\d+\s*곳/.test(cap), false, '고정 사이트 수 금지');
  assert.ok([...cap].length <= MAX_CAPTION_CHARS);
  /* 훅·질문은 KST 날짜 % 3 로테이션 */
  const m2 = buildMorningModel(mkTopFeed(), { now: '2026-12-29T08:30:00+09:00' });
  assert.equal(m2.rotation, (m.rotation + 1) % 3);
  assert.notEqual(m2.captionHook, m.captionHook);
});

test('저녁 모델 — 다른 몰 TOP 5 · 가격/할인율/정가 · 이미지 URL', () => {
  const feed = mkShopFeed();
  const m = buildEveningModel(feed, { now: NOW_AM });
  assert.equal(m.ok, true);
  assert.equal(m.mode, 'evening');
  assert.equal(m.brand, '오늘의쇼핑');
  assert.equal(m.items.length, 5);
  /* 서로 다른 몰 5곳 (p6 는 몰A 중복, bad/nop 는 제외) */
  assert.deepEqual(m.items.map((it) => it.mall), ['몰A', '몰B', '몰C', '몰D', '몰E']);
  assert.deepEqual(m.items.map((it) => it.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
  assert.equal(m.items[0].priceText, '24,900원');
  assert.equal(m.items[0].discountPct, 77);
  assert.equal(m.items[0].origText, '109,000원');
  assert.equal(m.items[0].img, 'https://img.example.com/1.jpg');
  /* 프로모션 앞머리 대괄호·뒤쪽 상품 코드 정리 */
  assert.equal(m.items[0].name, '러블리 부클 니트 가디건');
  assert.equal(m.items[1].name, '크록스 클래식 클로그');
  assert.equal(m.items[3].name, '그루브딥브이넥니트 - 7color');
  assert.equal(prettyProductName('평범한 니트'), '평범한 니트');
});

test('저녁 캡션 — 몰·가격·할인율 · URL 없음 · 해시태그 5~8', () => {
  const m = buildEveningModel(mkShopFeed(), { now: NOW_AM });
  const cap = buildCaption(m);
  assert.equal(cap.split('\n')[0], m.captionHook);
  assert.ok(cap.includes('1. 러블리 부클 니트 가디건 (몰A · 24,900원 · 77%↓)'));
  assert.ok(cap.includes('프로필 링크'));
  assert.ok(cap.includes(m.question));
  assert.equal(/https?:\/\/|www\.|\.(com|net|app)\b/i.test(cap), false);
  assert.equal(/\d+\s*곳/.test(cap), false);
  const tags = cap.match(/#[^\s#]+/g) || [];
  assert.ok(tags.length >= 5 && tags.length <= 8, `해시태그 ${tags.length}개`);
  assert.ok([...cap].length <= MAX_CAPTION_CHARS);
});

test('productImageUrlOf — cols 배열 행과 객체 행 모두', () => {
  const f = mkShopFeed();
  assert.equal(productImageUrlOf(f, { index: 0 }), 'https://img.example.com/1.jpg');
  assert.equal(productImageUrlOf({ products: [{ img: 'https://x/y.jpg' }] }, { index: 0 }), 'https://x/y.jpg');
  assert.equal(productImageUrlOf({ products: [] }, { index: 0, img: '' }), '');
});

test('wrapText — 줄바꿈·말줄임', async () => {
  const mod = await import('@napi-rs/canvas');
  const dir = resolveFontsDir();
  if (!dir) return; // 폰트 없으면 건너뜀(렌더 테스트와 동일 조건)
  mod.GlobalFonts.registerFromPath(path.join(dir, 'Pretendard-Bold.otf'), 'PretendardB');
  const ctx = mod.createCanvas(600, 200).getContext('2d');
  ctx.font = '35px PretendardB';
  const lines = wrapText(ctx, '훈육 잘한다고 댓글 난리난 눈사람 건드리지 말라고 무한 잡도리 하는 아들 아버지', 400, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
  assert.ok(ctx.measureText(lines[1]).width <= 400);
  assert.deepEqual(wrapText(ctx, '짧은 제목', 600, 2), ['짧은 제목']);
});

function pngSize(buf) {
  assert.equal(buf.slice(1, 4).toString(), 'PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

test('렌더 스모크 — 아침 1080×1350 PNG/JPEG', { skip: !resolveFontsDir() }, async () => {
  const m = buildMorningModel(mkTopFeed(), { now: NOW_AM });
  const out = await renderCard(m, {});
  const { w, h } = pngSize(out.png);
  assert.equal(w, CARD_W);
  assert.equal(h, CARD_H);
  assert.equal(out.jpg.slice(0, 2).toString('hex'), 'ffd8');
  assert.ok(out.png.length > 50_000);
  assert.ok(out.jpg.length > 20_000);
});

test('렌더 스모크 — 저녁: 이미지 로드 성공 + 실패 대체 블록', { skip: !resolveFontsDir() }, async () => {
  const mod = await import('@napi-rs/canvas');
  const c = mod.createCanvas(64, 64);
  const cx = c.getContext('2d');
  cx.fillStyle = '#88aaff';
  cx.fillRect(0, 0, 64, 64);
  const jpgBytes = c.toBuffer('image/jpeg', 90);

  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    if (url.includes('/1.jpg')) {
      return { ok: true, status: 200, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => jpgBytes };
    }
    return { ok: false, status: 404, headers: { get: () => 'text/plain' }, arrayBuffer: async () => new ArrayBuffer(0) };
  };
  const m = buildEveningModel(mkShopFeed(), { now: NOW_AM });
  const out = await renderCard(m, { fetchImpl, imageTimeoutMs: 2000 });
  const { w, h } = pngSize(out.png);
  assert.equal(w, CARD_W);
  assert.equal(h, CARD_H);
  assert.equal(out.images[0].ok, true);
  assert.equal(out.images[1].ok, false);
  assert.ok(calls >= 2);
});

test('CLI main — 픽스처 파일로 아침 카드 생성', { skip: !resolveFontsDir() }, async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'igcard-'));
  try {
    const feedPath = path.join(dir, 'feed.json');
    writeFileSync(feedPath, JSON.stringify(mkTopFeed()), 'utf8');
    const outPng = path.join(dir, 'out.png');
    const outJpg = path.join(dir, 'out.jpg');
    const outCap = path.join(dir, 'out.txt');
    const outMeta = path.join(dir, 'out.json');
    const logs = [];
    const code = await main(
      ['--mode=morning', `--feed=${feedPath}`, `--out=${outPng}`, `--jpg-out=${outJpg}`, `--caption-out=${outCap}`, `--meta-out=${outMeta}`, `--now=${NOW_AM}`],
      {},
      { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s) },
    );
    assert.equal(code, 0);
    assert.equal(readFileSync(outJpg).slice(0, 2).toString('hex'), 'ffd8');
    assert.ok(readFileSync(outCap, 'utf8').includes('프로필 링크'));
    const meta = JSON.parse(readFileSync(outMeta, 'utf8'));
    assert.equal(meta.items.length, 5);
    assert.equal(meta.imageSize[0], CARD_W);
    assert.equal(pngSize(readFileSync(outPng)).h, CARD_H);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
