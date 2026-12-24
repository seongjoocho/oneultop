#!/usr/bin/env node
/**
 * v4.5 피드 백필 — app/data/feed.json 에 firstSeen · prev · delta · meta.status[].stale(45분) 1회 채우기.
 *
 *   node collector/backfill_v45.mjs
 *   node collector/backfill_v45.mjs --prev=/path/to/previous_feed.json
 *
 * --prev 스냅샷을 주면 그 회차와 비교해 prev/delta 를 실제 증가분으로 채운다.
 * (없으면 firstSeen = collectedAt · prev null · delta 0)
 * 파서가 만든 나머지 데이터는 손대지 않는다.
 */
import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CROSS_STOPWORDS } from './crosshot.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const optPath = (name, def) => {
  const a = args.find((x) => x.startsWith(`--${name}=`));
  return a ? path.resolve(process.cwd(), a.slice(name.length + 3)) : def;
};
const OUT = optPath('out', path.resolve(__dirname, '../app/data/feed.json'));
const PREV = optPath('prev', null);
const STALE_MINUTES = 45;

/* v4.5 라인업 — v3.6 14곳 + 와이고수(ygosu) */
const LINEUP = [
  { id: 'fmkorea', name: '에펨코리아', short: '에펨', group: 'humor' },
  { id: 'dogdrip', name: '개드립', short: '개드립', group: 'humor' },
  { id: 'ruliweb', name: '루리웹', short: '루리웹', group: 'humor' },
  { id: 'theqoo', name: '더쿠', short: '더쿠', group: 'humor' },
  { id: 'natepann', name: '네이트판', short: '네이트판', group: 'humor' },
  { id: 'ppomppu', name: '뽐뿌', short: '뽐뿌', group: 'hotdeal' },
  { id: 'clien', name: '클리앙', short: '클리앙', group: 'humor' },
  { id: 'bobaedream', name: '보배드림', short: '보배드림', group: 'humor' },
  { id: 'instiz', name: '인스티즈', short: '인스티즈', group: 'humor' },
  { id: 'mlbpark', name: 'MLB파크', short: 'MLB', group: 'humor' },
  { id: 'inven', name: '인벤', short: '인벤', group: 'humor' },
  { id: '82cook', name: '82쿡', short: '82쿡', group: 'humor' },
  { id: 'slrclub', name: 'SLR클럽', short: 'SLR', group: 'humor' },
  { id: 'humoruniv', name: '웃긴대학', short: '웃대', group: 'humor' },
  { id: 'ygosu', name: '와이고수', short: '와고', group: 'humor' },
];

const feed = JSON.parse(await readFile(OUT, 'utf8'));
const prev = PREV ? JSON.parse(await readFile(PREV, 'utf8')) : null;
const prevById = new Map((prev?.items || []).filter((it) => it && it.id && !it.sample).map((it) => [it.id, it]));

const updatedAt = feed.meta?.updatedAt || new Date().toISOString();
const updatedMs = Date.parse(updatedAt);
const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const positiveDiff = (cur, old) => Math.max(0, (numOrNull(cur) ?? 0) - (numOrNull(old) ?? 0));

const items = (feed.items || []).map((it) => {
  const collectedAt = it.collectedAt || updatedAt;
  const p = prevById.get(it.id);
  const firstSeen = it.firstSeen || (p && (p.firstSeen || p.collectedAt)) || collectedAt;
  /* 불용어 crossHot(예: '하나만')은 앱이 로드 시 지우므로 피드에서도 정리 */
  let cleanIt = it;
  const ckw = it.crossHot?.keyword;
  if (ckw && CROSS_STOPWORDS.has(String(ckw).trim())) {
    const { crossHot: _drop, ...rest } = it;
    cleanIt = rest;
  }
  it = cleanIt;
  if (!p) {
    return { ...it, collectedAt, firstSeen, prev: it.prev ?? null, delta: it.delta || { comments: 0, votes: 0, views: 0, minutes: 0 } };
  }
  const pAt = Date.parse(p.collectedAt || '');
  const minutes = Number.isFinite(pAt) ? Math.max(0, Math.round((updatedMs - pAt) / 60000)) : 0;
  return {
    ...it,
    collectedAt,
    firstSeen,
    prev: { comments: numOrNull(p.comments), votes: numOrNull(p.votes), views: numOrNull(p.views), collectedAt: p.collectedAt || null },
    delta: {
      comments: positiveDiff(it.comments, p.comments),
      votes: positiveDiff(it.votes, p.votes),
      views: positiveDiff(it.views, p.views),
      minutes,
    },
  };
});

/* meta.sites 라인업 15곳으로 정리 (와이고수 추가) */
const meta = feed.meta || {};
const sites = Array.isArray(meta.sites) ? [...meta.sites] : [];
for (const s of LINEUP) if (!sites.some((x) => x && x.id === s.id)) sites.push(s);
meta.sites = sites;

/* status.stale — checkedAt(성공) 또는 마지막 실제 수집 collectedAt(실패·미수집) 기준 45분 초과면 true */
const latestDataAtBySite = new Map();
for (const it of items) {
  if (!it || it.sample) continue;
  const t = Date.parse(it.collectedAt || '');
  if (!Number.isFinite(t)) continue;
  if (t > (latestDataAtBySite.get(it.site) || 0)) latestDataAtBySite.set(it.site, t);
}
const status = meta.status || {};
for (const [id, st] of Object.entries(status)) {
  if (!st) continue;
  const checkedAt = st.checkedAt || updatedAt;
  const checkedMs = Date.parse(checkedAt);
  const dataMs = latestDataAtBySite.get(id);
  const refMs = st.ok ? checkedMs : (Number.isFinite(dataMs) ? dataMs : checkedMs);
  st.checkedAt = checkedAt;
  st.stale = Number.isFinite(refMs) ? (updatedMs - refMs > STALE_MINUTES * 60000) : false;
}

const out = { meta, items };
await writeFile(`${OUT}.tmp`, JSON.stringify(out, null, 2) + '\n', 'utf8');
await rename(`${OUT}.tmp`, OUT);

const withPrev = items.filter((i) => i.prev).length;
const staleSites = Object.entries(status).filter(([, s]) => s && s.stale).map(([id]) => id);
console.log(`backfill 완료 → ${OUT}`);
console.log(`  items ${items.length} · prev 있음 ${withPrev} · status.stale ${staleSites.length}곳 (${staleSites.join(',') || '없음'}) · sites ${sites.length}곳`);
