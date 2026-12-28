/* 오늘의탑 v4.7 — 0토큰 주제 분류기 회귀 테스트
   실행: node --test collector/topic_classifier.test.mjs
   · 시뮬레이션(sim_classify.py · /team 자문 실측)과 같은 결과를 내는지 픽스처 61건으로 확인
   · collector/topic_classifier.mjs 와 app/js/topic_classifier.js 가 같은 파일인지(바이트) 확인
   · repo 의 app/data/feed.json 이 있으면 전체 분포 불변식 확인 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  TOPICS, OTHER_TOPIC, TOPIC_MAP, HOTDEAL_SITES,
  classifyTopic, applyTopics, isHotdealItem, defaultTopic,
} from './topic_classifier.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const COLLECTOR_FILE = path.join(HERE, 'topic_classifier.mjs');
const APP_FILE = path.join(ROOT, 'app', 'js', 'topic_classifier.js');
const FIXTURE = path.join(HERE, 'fixtures', 'topic_cases.json');
const FEED = path.join(ROOT, 'app', 'data', 'feed.json');

test('주제 10개 + 기타 · 순서·이름·이모지', () => {
  assert.equal(TOPICS.length, 10);
  assert.deepEqual(TOPICS.map((t) => t.id), ['love', 'work', 'car', 'money', 'tech', 'star', 'food', 'family', 'news', 'humor']);
  assert.deepEqual(TOPICS.map((t) => t.label), ['연애·결혼', '직장·커리어', '자동차', '재테크·부동산', 'IT·가전·게임', '연예·스포츠', '음식·여행·생활', '육아·가족·건강', '시사·이슈', '유머·썰']);
  assert.equal(OTHER_TOPIC.id, 'other');
  assert.equal(OTHER_TOPIC.label, '기타');
  assert.equal(Object.keys(TOPIC_MAP).length, 11);
  assert.ok(TOPICS.every((t) => t.emoji && t.emoji.length > 0));
});

test('collector/topic_classifier.mjs ≡ app/js/topic_classifier.js (바이트 동일)', () => {
  const a = readFileSync(COLLECTOR_FILE);
  const b = readFileSync(APP_FILE);
  assert.ok(a.equals(b), '두 파일이 다릅니다 — cp collector/topic_classifier.mjs app/js/topic_classifier.js 로 맞추세요');
});

test('시뮬레이션 픽스처 61건 — topic · via · matched 완전 일치', () => {
  const cases = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  assert.ok(cases.length >= 60);
  for (const c of cases) {
    const it = { site: c.site, category: c.category, title: c.title };
    if (c.topic === null) {
      // 핫딜 예시: 분류하지 않는다
      assert.ok(isHotdealItem(it) || HOTDEAL_SITES.includes(c.site) || c.site === 'ppomppu' || c.site === 'coolenjoy' || c.site === 'quasarzone');
      continue;
    }
    const r = classifyTopic(it);
    assert.equal(r.topic, c.topic, `topic «${c.title}»`);
    assert.equal(r.via, c.via, `via «${c.title}»`);
    assert.deepEqual(r.matched, c.matched, `matched «${c.title}»`);
  }
});

test('제외어(EXCLUDE) — 우연히 들어간 글자로 오분류하지 않는다', () => {
  const c = (title, site = 'unknown', category = null) => classifyTopic({ site, category, title });
  assert.equal(c('단신부임 발령 났습니다').topic, 'other');            // 신부 X
  assert.equal(c('블라썸 향수 추천').topic, 'other');                  // 썸 X
  assert.equal(c('장애인 편의시설 확충').topic, 'other');              // 애인 X
  assert.equal(c('전세계 인구 80억').topic, 'other');                  // 전세 X
  assert.equal(c('아이유 신곡 발표').topic, 'other');                 // 아이(육아) X — '아이유'는 제외어, 다른 키워드가 없으면 기타
  assert.equal(c('아이돌 컴백').topic, 'star');                        // 진짜 아이돌 낱말은 star
  const job = c('직장인 점심 메뉴');
  assert.equal(job.topic, 'work');                                     // 장인(love) X, 직장(work) O
  assert.ok(!job.matched.includes('장인'));
  const iphone = c('아이폰 신제품 유출');
  assert.equal(iphone.topic, 'tech');
  assert.ok(!iphone.matched.includes('아이'));                          // 아이(family) X
  const parking = c('주차장 난동');
  assert.deepEqual(parking.matched, ['주차장']);                         // 주차·차장 중복 X
});

test('우선순위 — 제목 강 키워드 > 보드(category) > 사이트 기본값 > 기타', () => {
  // 사이트 기본값만 있을 때
  assert.deepEqual(classifyTopic({ site: 'natepann', category: null, title: '오늘 점심 뭐 먹지' }), { topic: 'love', via: 'site', matched: [], tags: [] });
  // 보드가 사이트 기본값보다 우선
  assert.deepEqual(classifyTopic({ site: 'teamblind', category: '부동산', title: '오늘 점심 뭐 먹지' }), { topic: 'money', via: 'board', matched: [], tags: [] });
  // 제목 키워드가 보드/사이트 기본값을 뒤집는다
  assert.equal(classifyTopic({ site: 'bobaedream', category: '이슈', title: '결혼 후 한 달 만에 파혼' }).topic, 'love');
  assert.equal(classifyTopic({ site: 'natepann', category: null, title: '주식으로 2억 벌었다' }).topic, 'money');
  // 기본값이 없으면 기타
  assert.deepEqual(defaultTopic({ site: 'unknown', category: null }), { topic: null, via: null });
  assert.deepEqual(classifyTopic({ site: 'unknown', category: null, title: '오늘 점심 뭐 먹지' }), { topic: 'other', via: null, matched: [], tags: [] });
  // 동점이면 기본 주제 우선
  const tie = classifyTopic({ site: 'teamblind', category: '회사생활', title: '회사에서 아내 자랑하는 사람' });
  assert.equal(tie.topic, 'work');
  assert.deepEqual(tie.tags, ['love']);
});

test('보조 태그(tags) — 제목에서 함께 걸린 다른 주제 최대 1개', () => {
  const r = classifyTopic({ site: 'unknown', category: null, title: '결혼 준비하면서 회사 다니기 힘들다' });
  assert.equal(r.topic, 'love');            // love < work (id 순)
  assert.deepEqual(r.tags, ['work']);
  const one = classifyTopic({ site: 'unknown', category: null, title: '오늘 결혼합니다' });
  assert.deepEqual(one.tags, []);
});

test('applyTopics — 핫딜 제외 · 멱등 · 보조 태그 0~1개', () => {
  const items = [
    { site: 'ppomppu', title: '프로쉬 세탁세제 특가', hotdeal: true, group: 'hotdeal' },
    { site: 'fmkorea', title: '결혼 준비하면서 회사 다니기 힘들다', hotdeal: false, group: 'humor' },
    { site: 'natepann', title: '오늘 점심 뭐 먹지', group: 'humor' },
    { site: 'teamblind', category: '부동산', title: '부동산 세금 정리', group: 'humor' },
  ];
  const counts = applyTopics(items);
  assert.equal(items[0].topic, undefined);
  assert.equal(items[0].tags, undefined);
  assert.equal(items[1].topic, 'love');
  assert.deepEqual(items[1].tags, ['work']);
  assert.equal(items[2].topic, 'love');
  assert.equal('tags' in items[2], false);
  assert.equal(items[3].topic, 'money');
  assert.equal(counts.love, 2);
  assert.equal(counts.money, 1);
  assert.equal(counts.other || 0, 0);

  const snapshot = JSON.stringify(items);
  applyTopics(items);                        // 두 번째 실행도 결과가 같다
  assert.equal(JSON.stringify(items), snapshot);
});

test('repo feed.json 전체 불변식 (있으면)', { skip: !existsSync(FEED) }, () => {
  const feed = JSON.parse(readFileSync(FEED, 'utf8'));
  const items = feed.items.map((x) => ({ ...x }));
  for (const it of items) { delete it.topic; delete it.tags; }   // 옛 피드처럼 topic 이 없어도 다시 붙는다
  const counts = applyTopics(items);
  let base = 0; let other = 0;
  for (const it of items) {
    if (isHotdealItem(it)) {
      assert.equal(it.topic, undefined, `핫딜 항목에 topic «${it.title}»`);
      continue;
    }
    base += 1;
    assert.ok(TOPIC_MAP[it.topic], `알 수 없는 topic ${it.topic}`);
    if (it.topic === 'other') other += 1;
    if (it.tags) {
      assert.ok(Array.isArray(it.tags) && it.tags.length === 1 && TOPIC_MAP[it.tags[0]] && it.tags[0] !== it.topic, `tags «${it.title}»`);
    }
  }
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), base);
  assert.ok(other / base <= 0.08, `기타 비율 ${(other / base * 100).toFixed(1)}% (기준 ≤ 8%)`);
  assert.ok(base >= 500, `분류 대상 ${base}건`);
});
