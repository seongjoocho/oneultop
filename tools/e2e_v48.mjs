/* 오늘의탑 v4.8 E2E + 스크린샷 — 상단 이중 필터(주제 · 커뮤니티) · 활성 pill · 새 글 미니 pill
   실행: PLAYWRIGHT_DIR=<playwright-core 가 설치된 폴더> OUT_DIR=<스크린샷 폴더> node tools/e2e_v48.mjs
   (설치된 Chrome 사용 · 외부 요청은 모두 차단해 GA4 통계를 오염시키지 않는다) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app');
const OUT = path.resolve(process.env.OUT_DIR || 'e2e-shots');
const require = createRequire(path.join(path.resolve(process.env.PLAYWRIGHT_DIR || '.'), 'x.js'));
const { chromium } = require('playwright-core');
fs.mkdirSync(OUT, { recursive: true });

const FEED = fs.readFileSync(path.join(ROOT, 'data/feed.json'));   // 실행 중 수집기가 바꿔도 같은 피드로 검증
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p.endsWith('feed.json')) { res.writeHead(200, { 'content-type': MIME['.json'] }); res.end(FEED); return; }
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

let pass = 0; let fail = 0;
const report = (name, ok, detail = '') => { if (ok) pass += 1; else fail += 1; console.log(`${ok ? '  OK  ' : ' FAIL '} ${name}${!ok || detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });

async function open(w, h, { scheme = 'light', seen = null, enabled = null, query = '' } = {}) {
  const mobile = w < 700;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, colorScheme: scheme, locale: 'ko-KR', serviceWorkers: 'block' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.addInitScript(({ seen: s, enabled: e }) => {
    sessionStorage.setItem('oneultop.splash.seen.v1', '1');
    window.__toasts = [];
    document.addEventListener('DOMContentLoaded', () => {
      const t = document.getElementById('toast');
      new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true });
    });
    if (s) localStorage.setItem(s.key, JSON.stringify(s.ids));
    if (e) localStorage.setItem(e.key, JSON.stringify(e.value));
  }, { seen, enabled });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console ${m.text()}`); });
  await page.goto(`${BASE}/index.html${query}`);
  await page.waitForSelector('.feed > .card');
  await page.waitForTimeout(700);
  return { ctx, page };
}

const total = async (p) => Number((await p.textContent('#totalCount')).replace(/\D/g, ''));
const wait = (p, ms = 700) => p.waitForTimeout(ms);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 글자가 말줄임되거나 뷰포트 밖으로 나간 요소 */
const clipped = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => {
  const b = e.getBoundingClientRect();
  return b.width && (e.scrollWidth > e.clientWidth + 1 || b.left < 0 || b.right > innerWidth || b.bottom > innerHeight + 0.5);
}).map((e) => e.textContent), sel);
const bar = (p) => p.evaluate(() => {
  const r = (id) => document.getElementById(id).getBoundingClientRect();
  const a = r('themeSlot'); const b = r('siteSlot');
  return { w: [a.width, b.width], sameTop: a.top === b.top, theme: document.getElementById('themeBtnText').textContent, site: document.getElementById('siteBtnText').textContent };
});
const cellCount = (p, sel) => p.$eval(`${sel} .cell-count`, (e) => Number(e.firstChild.textContent));
const pills = (p) => p.$$eval('.filter-pill span', (e) => e.map((x) => x.textContent));

async function runViewport(name, w, h) {
  const check = (n, ok, d) => report(`[${name}] ${n}`, ok, d);
  const { ctx, page: p } = await open(w, h);
  const shot = (n) => p.screenshot({ path: path.join(OUT, `v48_${name}_${n}.png`) });
  const all = await total(p);
  const b0 = await bar(p);
  check('버튼 2개 한 줄 · 50:50 · 기본 라벨', b0.sameTop && Math.abs(b0.w[0] - b0.w[1]) < 1 && b0.theme === '주제: 전체' && b0.site === '커뮤니티: 전체', b0);
  check('옛 칩 바 없음 · 가로 넘침 0 · 활성 pill 없음', !(await p.$('.site-chips, .chip-bar-wrap')) && (await overflow(p)) <= 0 && !(await p.isVisible('#activeFilters')));
  await shot('home');

  await p.click('#themeBtn'); await wait(p);
  const themes = await p.$$eval('#themeGrid [data-theme-pick]', (e) => e.map((x) => [x.dataset.themePick, Number(x.querySelector('.cell-count').firstChild.textContent)]));
  check('주제 시트: 전체 + 10개 + 기타 = 12칸', themes.length === 12 && themes[0][0] === 'all' && themes[0][1] === all && themes[11][0] === 'other', { all, themes });
  const cut1 = await clipped(p, '#themeGrid .cell-name, #themeGrid .site-cell');
  check('주제 시트: 스크롤 없이 전부 보임 · 글자 잘림 0', !cut1.length, cut1);
  if (w > 700) {
    const c = await p.$eval('#themeSheet .sheet', (e) => { const b = e.getBoundingClientRect(); return Math.abs((b.top + b.bottom) / 2 - innerHeight / 2); });
    check('PC: 중앙 시트', c < 2, `중앙 오차 ${c}px`);
  }
  await shot('theme_sheet');
  const love = await cellCount(p, '[data-theme-pick="love"]');
  await p.click('[data-theme-pick="love"]'); await wait(p);
  check('주제만 선택: 시트 건수 = 목록 건수 · 버튼 강조 · 모두 해제 없음', (await total(p)) === love && (await bar(p)).theme === '주제: 연애·결혼' && (await p.$('#themeSlot.is-on')) && !(await p.$('#siteSlot.is-on')) && !(await p.$('#activeFilters [data-filter-reset]')) && (await pills(p)).join() === '연애·결혼', `${love}건`);
  await shot('theme_on');

  await p.click('#siteBtn'); await wait(p);
  const sites = await p.$$eval('#siteGrid [data-site-pick]', (e) => e.map((x) => [x.dataset.sitePick, Number(x.querySelector('.cell-count').firstChild.textContent)]));
    check('커뮤니티 시트: 전체 + 25곳 = 26칸 · 전체 = 현재 주제 건수', sites.length === 26 && sites[0][1] === love, `${sites.length}칸`);
  const cut2 = await clipped(p, h > 700 ? '#siteGrid .cell-name, #siteGrid .site-cell' : '#siteGrid .cell-name:not(.x)');
  if (h > 700) check('커뮤니티 시트: 스크롤 없이 전부 보임 · 글자 잘림 0', !cut2.length, cut2);
  else {
    const ok = await p.evaluate(() => { const s = document.querySelector('#siteSheet .sheet'); s.scrollTop = 9999; const b = document.querySelector('#siteGrid .site-cell:last-child').getBoundingClientRect(); const names = [...document.querySelectorAll('#siteGrid .cell-name')].every((e) => e.scrollWidth <= e.clientWidth + 1); s.scrollTop = 0; return names && b.bottom <= innerHeight; });
    check('커뮤니티 시트(작은 화면): 글자 잘림 0 · 스크롤로 마지막 칸까지 도달', ok);
  }
  await shot('site_sheet');
  const [sid, sn] = sites.slice(1).find((x) => x[1] > 0 && x[0] === 'natepann') || sites.slice(1).find((x) => x[1] > 0);
  await p.click(`[data-site-pick="${sid}"]`); await wait(p);
  check('둘 다 선택(AND): 건수 일치 · pill 2개 · 모두 해제 1개', (await total(p)) === sn && (await pills(p)).length === 2 && (await p.$$('#activeFilters [data-filter-reset]')).length === 1 && (await p.$('#themeSlot.is-on')) && (await p.$('#siteSlot.is-on')), `${await pills(p)} ${sn}건`);
  const cut3 = await clipped(p, '.filter-text, .filter-pill span, .filter-reset, .header-sub, #totalCount');
  check('둘 다 켠 상태: 넘침 0 · 잘림 0', (await overflow(p)) <= 0 && !cut3.length, cut3);
  await shot('both_on');

  await p.click('.filter-pill[data-filter-clear="theme"]'); await wait(p);
  check('pill × → 주제만 해제 · 커뮤니티 유지', (await bar(p)).theme === '주제: 전체' && (await pills(p)).length === 1 && !(await p.$('#activeFilters [data-filter-reset]')));
  await p.click('#siteClear'); await wait(p);
  check('버튼 × → 커뮤니티 해제 · 시트는 안 열림', (await bar(p)).site === '커뮤니티: 전체' && (await total(p)) === all && (await p.$eval('#siteSheet', (e) => e.hidden)));

  // 0건 조합 → 빈 화면 + 초기화
  await p.click('#siteBtn'); await wait(p);
  await p.click('[data-site-pick="geeknews"]'); await wait(p);
  await p.click('#themeBtn'); await wait(p);
  const zero = await p.$eval('#themeGrid .is-zero', (e) => e.dataset.themePick).catch(() => null);
  if (zero) {
    await p.click(`[data-theme-pick="${zero}"]`); await wait(p);
    check('0건: 안내 + 필터 초기화 버튼', (await total(p)) === 0 && (await p.isVisible('.empty [data-filter-reset]')), await p.textContent('.empty strong'));
    await shot('empty');
    await p.click('.empty [data-filter-reset]'); await wait(p);
    check('필터 초기화 → 전체 복귀', (await total(p)) === all);
  } else check('0건 조합을 찾음', false);

  // 모두 해제
  await p.click('#themeBtn'); await wait(p); await p.click('[data-theme-pick="work"]'); await wait(p);
  await p.click('#siteBtn'); await wait(p); await p.click('[data-site-pick="remember"]'); await wait(p);
  check('가장 긴 이름(리멤버 커뮤니티)도 가로 넘침 0', (await overflow(p)) <= 0, (await bar(p)).site);
  await shot('longest');
  await p.click('#activeFilters [data-filter-reset]'); await wait(p);
  check('모두 해제 → 전체 복귀', (await total(p)) === all && !(await p.isVisible('#activeFilters')));

  // 핫딜 탭: 0건 커뮤니티를 골라도 몰래 풀지 않음 · 저장함: 필터 줄 숨김
  await p.click('.tab[data-tab="hotdeal"]'); await wait(p);
  await p.click('#siteBtn'); await wait(p);
  const z = await p.$eval('#siteGrid .is-zero', (e) => e.dataset.sitePick);
  await p.click(`[data-site-pick="${z}"]`); await wait(p);
  check('핫딜 탭 0건: 초기화 버튼 안내', (await total(p)) === 0 && (await p.isVisible('.empty [data-filter-reset]')));
  await p.click('.tab[data-tab="saved"]'); await wait(p);
  check('저장함: 필터 줄 · pill 숨김', !(await p.isVisible('#filterBar')) && !(await p.isVisible('#activeFilters')));
  await p.click('.tab[data-tab="all"]'); await wait(p);

  // 닫기 동작
  await p.click('#themeBtn'); await wait(p); await p.keyboard.press('Escape'); await wait(p, 900);
  const c1 = await p.$eval('#themeSheet', (e) => e.hidden);
  await p.click('#siteBtn'); await wait(p); await p.click('#siteSheet [data-filter-close]'); await wait(p, 900);
  const c2 = await p.$eval('#siteSheet', (e) => e.hidden);
  await p.click('#siteBtn'); await wait(p); const back = await p.evaluate(() => window.__appBack()); await wait(p, 900);
  const c3 = await p.$eval('#siteSheet', (e) => e.hidden);
  check('Esc · × · 뒤로가기로 닫힘 · body 잠금 해제', c1 && c2 && c3 && back && !(await p.evaluate(() => document.body.classList.contains('sheet-open'))));
  await ctx.close();

  // 새 글 미니 pill
  const ids = JSON.parse(FEED).items.map((i) => i.id);
  const n = await open(w, h, { seen: { key: SEEN_KEY(), ids: ids.slice(827 > ids.length - 1 ? 5 : 827) } });
  const q = n.page;
  const pill = await q.$eval('#newPostBtn', (e) => { const b = e.getBoundingClientRect(); return { t: e.textContent.trim(), h: b.height, w: b.width, inHeader: !!e.closest('.header-actions') }; });
  check('새 글 미니 pill: 헤더 안 · 28px · 넘침 0', pill.h <= 30 && pill.w < 80 && pill.inHeader && Number(pill.t) > 0 && (await overflow(q)) <= 0, pill);
  await q.screenshot({ path: path.join(OUT, `v48_${name}_newpill.png`) });
  await q.evaluate(() => { window.scrollTo(0, 1500); }); await wait(q, 300);
  await q.evaluate(() => { window.__toasts = []; });
  await q.click('#newPostBtn'); await wait(q, 1800);
  const after = await q.evaluate(() => ({ y: scrollY, toasts: window.__toasts, shown: document.getElementById('newPostBtn').classList.contains('show') }));
  check('미니 pill 탭: 맨 위 · 토스트 1회 · pill 사라짐', after.y === 0 && after.toasts.length === 1 && !after.shown, after);
  await n.ctx.close();
}

/** 정렬 3종 × 시트의 모든 칸: 적힌 건수 = 골랐을 때 목록 건수 */
async function runCounts(sort) {
  const { ctx, page: p } = await open(390, 844, { query: `?sort=${sort}` });
  const bad = await p.evaluate(async () => {
    const out = [];
    const $ = (s) => document.querySelector(s);
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const closed = async (id) => { while (!$(id).hidden) await nap(20); };
    for (const [btn, sheet, attr] of [['#themeBtn', '#themeSheet', 'data-theme-pick'], ['#siteBtn', '#siteSheet', 'data-site-pick']]) {
      $(btn).click(); await nap(40);
      const ids = [...document.querySelectorAll(`[${attr}]`)].map((e) => e.getAttribute(attr)).reverse();   // 마지막에 '전체'
      for (const id of ids) {
        if ($(sheet).hidden) { $(btn).click(); await nap(40); }
        const cell = $(`[${attr}="${id}"]`);
        const n = cell.querySelector('.cell-count').firstChild.textContent;
        cell.click(); await closed(sheet);
        const shown = $('#totalCount').textContent;
        if (shown !== `${n}건`) out.push([id, n, shown]);
      }
    }
    return out;
  });
  report(`[건수 ${sort}] 주제 12칸 · 커뮤니티 26칸 모두 시트 건수 = 목록 건수`, !bad.length, bad);
  await ctx.close();
}

async function runDark() {
  const { ctx, page: p } = await open(390, 844, { scheme: 'dark' });
  await p.click('#themeBtn'); await wait(p); await p.click('[data-theme-pick="love"]'); await wait(p);
  await p.screenshot({ path: path.join(OUT, 'v48_390_dark_on.png') });
  await p.click('#themeBtn'); await wait(p);
  await p.screenshot({ path: path.join(OUT, 'v48_390_dark_sheet.png') });
  await ctx.close();
}
await Promise.all([runViewport('390', 390, 844), runViewport('pc', 1280, 900), runViewport('360', 360, 640), runDark(), ...['popular', 'rising', 'latest'].map(runCounts)]);

function SEEN_KEY() { return fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8').match(/const SEEN_KEY = '([^']+)'/)[1]; }

console.log('');
report('pageerror · console error 0', !errors.length, errors.slice(0, 5));
console.log(`\n결과: ${pass}/${pass + fail} OK · 스크린샷 ${OUT}`);
await browser.close();
server.close();
process.exit(fail ? 1 : 0);
