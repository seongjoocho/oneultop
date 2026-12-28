#!/usr/bin/env node
/**
 * 오늘의탑 v4.7 — '지금 화제' 불용어 청소 단위 검증
 *   node tools/test_trend_v47.mjs
 * · app/js/app.js 의 CROSS_HOT_STOPWORDS 와 collector/crosshot.mjs 의 CROSS_STOPWORDS 가 같은 목록에 '최근·생각보다·검토·반드시·분들·여성' 등을 담고 있는지
 * · 두 목록의 관계(앱 목록 ⊆ 수집기 목록)와 실제 클러스터링에서 일반어가 키워드로 뽑히지 않는지
 * · app.js 에 '지금 화제' 자동 숨김(유효 키워드 2개 미만) 규칙이 있는지
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CROSS_STOPWORDS, applyCrossHot, extractTokens } from '../collector/crosshot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_JS = path.join(HERE, '..', 'app', 'js', 'app.js');
const src = readFileSync(APP_JS, 'utf8');
const srcNoComments = src.replace(/\/\*[\s\S]*?\*\//g, '');   // 주석 안 따옴표를 목록으로 잘못 읽지 않게

const m = srcNoComments.match(/const CROSS_HOT_STOPWORDS = new Set\(\[([\s\S]*?)\]\);/);
assert.ok(m, 'app.js 에서 CROSS_HOT_STOPWORDS 를 찾지 못했습니다');
const APP_HOT = new Set([...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));

const REQUIRED = ['최근', '생각보다', '검토', '반드시', '분들', '여성'];

let fail = 0;
const check = (cond, msg) => { if (!cond) { fail += 1; console.log('FAIL', msg); } };

for (const w of REQUIRED) {
  check(APP_HOT.has(w), `app.js CROSS_HOT_STOPWORDS 에 '${w}' 없음`);
  check(CROSS_STOPWORDS.has(w), `collector/crosshot.mjs CROSS_STOPWORDS 에 '${w}' 없음`);
}
/* 앱 목록은 수집기 목록의 부분집합이어야 한다 (앱이 걸러내는 말은 수집기도 뽑지 않는다) */
for (const w of APP_HOT) {
  check(CROSS_STOPWORDS.has(w), `앱에만 있는 불용어 '${w}' — collector/crosshot.mjs 에도 추가하세요`);
}
/* 자동 숨김 규칙 (유효 키워드 2개 미만이면 '지금 화제' 줄 숨김) */
check(/if \(!activeTopic && topics\.length < 2\) return '';/.test(src), "app.js 에 '지금 화제' 자동 숨김 규칙(topics.length < 2)이 없음");

/* 실제 클러스터링: 일반어 4곳 동시 등장 → 키워드로 뽑히지 않는다 */
const noiseItems = [
  { site: 'fmkorea', title: '최근 생각보다 검토 반드시 분들 여성' },
  { site: 'theqoo', title: '최근 생각보다 검토 반드시 분들 여성' },
  { site: 'dogdrip', title: '최근 생각보다 검토 반드시 분들 여성' },
  { site: 'ruliweb', title: '최근 생각보다 검토 반드시 분들 여성' },
];
const noise = applyCrossHot(noiseItems, ['fmkorea', 'theqoo', 'dogdrip', 'ruliweb']);
check(noise.topics.length === 0, `일반어가 지금 화제 키워드로 남음: ${noise.topics.map((t) => t.keyword).join(',')}`);
check(noiseItems.every((it) => !it.crossHot), '일반어 글에 crossHot 이 붙음');

/* 대조군: 실제 소재어는 2곳에서 뽑힌다 */
const goodItems = [
  { site: 'fmkorea', title: '해리포터 신작 개봉 소식' },
  { site: 'theqoo', title: '해리포터 신작 발표' },
];
const good = applyCrossHot(goodItems, ['fmkorea', 'theqoo']);
check(good.topics.some((t) => t.keyword === '해리포터'), '소재어(해리포터)가 2곳 교차 키워드로 뽑히지 않음');
check(goodItems.every((it) => it.crossHot && it.crossHot.keyword === '해리포터'), '소재어 글에 crossHot 이 붙지 않음');

/* 토큰 후보에서도 불용어가 빠진다 */
for (const w of REQUIRED) check(!extractTokens(w).has(w), `extractTokens('${w}') 에 불용어가 남음`);

if (fail) { console.log(`지금 화제 불용어 검증 실패 ${fail}건`); process.exit(1); }
console.log(`지금 화제 불용어 검증 PASS — 필수 ${REQUIRED.length}개 · 앱 목록 ${APP_HOT.size}개 ⊆ 수집기 ${CROSS_STOPWORDS.size}개 · 일반어 차단 · 소재어 유지`);
