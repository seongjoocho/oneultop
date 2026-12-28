/* 오늘의탑 Threads 초안 생성기 단위 테스트 — 실행: node --test collector/threads_draft.test.mjs */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DEFAULT_FEED_PATH,
  DEFAULT_FEED_URL,
  DEFAULT_SITE_COUNT,
  APP_STORE_URL,
  APP_STORE_LINE,
  PROFILE_LINE,
  MAX_CHARS,
  LOCAL_FEED_MAX_AGE_MIN,
  SENSITIVE_RE,
  autoSlot,
  normalizeSlot,
  cleanTitle,
  truncate,
  fmtCount,
  isExcludedItem,
  isDuplicate,
  hotScore,
  pickTopics,
  pickTopPosts,
  buildPost,
  shouldPublish,
  resolvePublishMode,
  publishThread,
  feedAgeMinutes,
  isLocalFeedStale,
  fetchFeed,
  loadFeed,
  parseArgs,
  main,
  GRAPH_BASE,
} from './threads_draft.mjs';

const realFeed = () => JSON.parse(readFileSync(DEFAULT_FEED_PATH, 'utf8'));

/* 생성 글에 절대 나오면 안 되는 AI 말투·금지 패턴 */
const FORBIDDEN = [
  /모아\s*보았습니다/,
  /정리\s*해\s*(?:보았|드립|봤)/,
  /알아\s*보았습니다/,
  /소개\s*합니다/,
  /여러분/,
  /놓치지\s*마세요/,
  /지금\s*바로/,
  /확인\s*해\s*보세요/,
  /구독/,
  /공유\s*해\s*주세요/,
  /좋아요/,
  /클릭/,
  /!!/,
  /#[가-힣A-Za-z0-9_]+/, // 해시태그 없음
];
const EMOJI_RE = /\p{Extended_Pictographic}/gu;

function assertCleanThread(text) {
  assert.ok([...text].length <= MAX_CHARS, `500자 초과: ${[...text].length}`);
  for (const re of FORBIDDEN) assert.ok(!re.test(text), `금지 패턴 ${re} 발견`);
  const emojis = text.match(EMOJI_RE) || [];
  assert.ok(emojis.length <= 2, `이모지 ${emojis.length}개(최대 2)`);
  assert.ok(!/[!！]/.test(text), '느낌표 없음');
  assert.ok(text.trimEnd().endsWith(PROFILE_LINE), '맨 끝 프로필 링크 문구');
  assert.ok(!/[*_`>#]|\[.*?\]\(.*?\)/.test(text.replace(PROFILE_LINE, '')), '마크다운 기호 없음');
}

test('실제 feed.json: 저녁 초안 — 500자 이하, 금지 패턴 0, TOP 5 + 마무리 문구', () => {
  const feed = realFeed();
  const res = buildPost(feed, { slot: 'evening', now: new Date('2026-12-24T09:15:00Z') });
  assert.equal(res.ok, true);
  assert.equal(res.slot, 'evening');
  assert.ok(res.text.startsWith('오늘 저녁 '), res.text.split('\n')[0]);
  assert.ok(res.text.includes(`${feed.meta.sites.length}곳에서 같이 터진 글 ${res.meta.posts.length}개`));
  assert.ok(res.meta.posts.length >= 1 && res.meta.posts.length <= 5);
  assertCleanThread(res.text);
  assert.equal(res.meta.charCount, [...res.text].length);
  // 번호 목록이 1부터 차례대로
  const nums = res.text.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => Number(l.split('.')[0]));
  assert.deepEqual(nums, nums.map((_, i) => i + 1));
  // 주제는 최대 2개
  assert.ok(res.meta.topics.length <= 2);
  // 정치·민감 제목은 실리지 않는다
  for (const p of res.meta.posts) assert.ok(!SENSITIVE_RE.test(p.title), `민감 제목 노출: ${p.title}`);
  // 중복 제목 없음
  for (let i = 0; i < res.meta.posts.length; i++) {
    for (let j = i + 1; j < res.meta.posts.length; j++) {
      assert.ok(!isDuplicate(res.meta.posts[i], res.meta.posts[j]), `중복 글: ${res.meta.posts[i].title} / ${res.meta.posts[j].title}`);
    }
  }
  // 커뮤니티명·숫자 메타가 항목마다 붙는다
  for (const p of res.meta.posts) {
    assert.ok(p.short, '커뮤니티 short 없음');
  }
});

test('실제 feed.json: 아침 초안은 "아침" 문구, 매번 같은 결과(결정적)', () => {
  const feed = realFeed();
  const a = buildPost(feed, { slot: 'morning', now: new Date('2026-12-23T23:15:00Z') });
  const b = buildPost(feed, { slot: 'morning', now: new Date('2026-12-23T23:15:00Z') });
  assert.equal(a.ok, true);
  assert.ok(a.text.startsWith('오늘 아침 '));
  assert.equal(a.text, b.text);
  assertCleanThread(a.text);
});

test('slot 자동 선택: KST 정오 전 morning, 정오 이후 evening', () => {
  assert.equal(autoSlot(new Date('2026-12-23T23:15:00Z')), 'morning'); // KST 08:15
  assert.equal(autoSlot(new Date('2026-12-24T09:15:00Z')), 'evening'); // KST 18:15
  assert.equal(autoSlot(new Date('2026-12-24T02:59:00Z')), 'morning'); // KST 11:59
  assert.equal(autoSlot(new Date('2026-12-24T03:00:00Z')), 'evening'); // KST 12:00
  assert.equal(normalizeSlot('morning'), 'morning');
  assert.equal(normalizeSlot('EVENING'), 'evening');
  assert.equal(normalizeSlot('night'), null);
  // slot 미지정 시 now 기준 자동
  const feed = realFeed();
  const am = buildPost(feed, { now: new Date('2026-12-23T23:15:00.000Z') });
  const pm = buildPost(feed, { now: new Date('2026-12-24T09:15:00.000Z') });
  assert.equal(am.slot, 'morning');
  assert.equal(pm.slot, 'evening');
  assert.ok(am.text.startsWith('오늘 아침 '));
  assert.ok(pm.text.startsWith('오늘 저녁 '));
});

test('빈 feed·잘못된 feed: 예외 없이 ok:false', () => {
  for (const feed of [null, undefined, {}, { items: [] }, { items: null }, { meta: {}, items: 'nope' }]) {
    let res;
    assert.doesNotThrow(() => { res = buildPost(feed, { slot: 'evening' }); });
    assert.equal(res.ok, false);
    assert.equal(res.text, '');
    assert.ok(res.reason);
    assert.equal(res.meta.charCount, 0);
  }
});

test('필터를 통과하는 글이 하나도 없으면 ok:false (민감·정치·핫딜·예시뿐일 때)', () => {
  const feed = {
    meta: { sites: [{ id: 'fmkorea' }] },
    items: [
      { id: 'a', site: 'fmkorea', short: '에펨', title: '[속보] 대통령 탄핵', comments: 999 },
      { id: 'b', site: 'ppomppu', short: '뽐뿌', title: '아이패드 특가', comments: 10, hotdeal: true },
      { id: 'c', site: 'theqoo', short: '더쿠', title: '샘플 글', sample: true },
      { id: 'd', site: 'clien', short: '클리앙', title: '우윳값 인상', sensitive: true },
      { id: 'e', site: 'fmkorea', short: '에펨', title: '   ', comments: 50 },
    ],
  };
  const res = buildPost(feed, { slot: 'morning' });
  assert.equal(res.ok, false);
  assert.equal(res.text, '');
});

test('정치·민감·욕설·핫딜·이슈 게시판·이모지만 있는 제목은 후보에서 빠진다', () => {
  const feed = {
    meta: { sites: [{ id: 'a' }, { id: 'b' }] },
    items: [
      { id: '1', site: 'fmkorea', short: '에펨', title: '실시간에타) 이화여대생의 소신발언', comments: 900, category: '유머 - 이슈' },
      { id: '2', site: 'fmkorea', short: '에펨', title: '제주대 총학생회장 탄핵 상황', comments: 800, category: '유머' },
      { id: '3', site: 'clien', short: '클리앙', title: '오늘의 정치 뉴스', comments: 700, category: '정치' },
      { id: '4', site: 'theqoo', short: '더쿠', title: 'ㅇㅎ) 후방 주의', comments: 600 },
      { id: '5', site: 'ppomppu', short: '뽐뿌', title: 'RTX 5090 특가', comments: 500, category: '핫딜' },
      { id: '6', site: 'dogdrip', short: '개드립', title: '오늘 점심 메뉴 추천', comments: 120, views: 3000 },
      { id: '7', site: 'ruliweb', short: '루리웹', title: '주말에 본 재밌는 영화', comments: 40, views: 1200 },
    ],
  };
  const res = buildPost(feed, { slot: 'evening' });
  assert.equal(res.ok, true);
  assert.deepEqual(res.meta.posts.map((p) => p.id), ['6', '7']);
  assert.ok(!/탄핵|정치|소신발언|특가|후방/.test(res.text));
});

test('500자 제한: 제목이 아주 길어도 500자를 넘지 않고 마무리 문구가 살아 있다', () => {
  const long = '아주 긴 제목이 계속 이어지는 상황을 가정한 테스트 문장입니다 정말로 길게 길게 '.repeat(4);
  const items = Array.from({ length: 8 }, (_, i) => ({
    id: `x${i}`,
    site: `s${i}`,
    short: `커${i}`,
    title: `${long}${i}`,
    comments: 1000 - i * 10,
    views: 99999 - i * 100,
    crossHot: i < 3 ? { count: 3, sites: ['s0', 's1', 's2'], keyword: `키워드${i}` } : undefined,
  }));
  const res = buildPost({ meta: { sites: items.map((it) => ({ id: it.site })) }, items }, { slot: 'evening' });
  assert.equal(res.ok, true);
  assert.ok([...res.text].length <= MAX_CHARS, `${[...res.text].length}자`);
  assert.ok(res.text.trimEnd().endsWith(PROFILE_LINE));
  assert.ok(!res.text.includes('……'));
  assertCleanThread(res.text);
});

test('중복 제외: 같은 사건 글(제목 유사·단어 겹침·같은 교차 키워드)은 한 번만', () => {
  const feed = {
    meta: { sites: [{ id: 'theqoo' }, { id: 'ruliweb' }, { id: 'slrclub' }] },
    items: [
      { id: 'a', site: 'theqoo', short: '더쿠', title: '전국 모든 청년 매년 문화비 지원(서울•수도권 10만원)', comments: 800, views: 40000, crossHot: { count: 3, sites: ['theqoo', 'ruliweb', 'slrclub'], keyword: '청년' } },
      { id: 'b', site: 'ruliweb', short: '루리웹', title: '내년부터 모든 청년 매년 문화비 10만원 지급', comments: 300, views: 20000, crossHot: { count: 3, sites: ['theqoo', 'ruliweb', 'slrclub'], keyword: '청년' } },
      { id: 'c', site: 'slrclub', short: 'SLR', title: '대한민국 청년들을 위한 찬가', comments: 50, views: 5000, crossHot: { count: 3, sites: ['theqoo', 'ruliweb', 'slrclub'], keyword: '청년' } },
      { id: 'd', site: 'theqoo', short: '더쿠', title: '[단독] 가비, 3세 연하 가수 로브와 결혼…2세 임신까지 겹경사', comments: 382, views: 84551 },
      { id: 'e', site: 'theqoo', short: '더쿠', title: '가비 유튜브에 올라온 임신 + 결혼 소식', comments: 365, views: 69242 },
      { id: 'f', site: 'ruliweb', short: '루리웹', title: '크리스마스 이브 순천시 풍경', comments: 200, views: 30000 },
    ],
  };
  const res = buildPost(feed, { slot: 'evening' });
  assert.equal(res.ok, true);
  const ids = res.meta.posts.map((p) => p.id);
  assert.ok(ids.includes('a'));
  assert.ok(!ids.includes('b') && !ids.includes('c'), `같은 사건이 또 실림: ${ids.join(',')}`);
  assert.ok(ids.reduce((n, id) => n + (id === 'd' || id === 'e' ? 1 : 0), 0) <= 1, '가비 결혼 중복');
  assert.ok(ids.includes('f'));
  assert.ok(isDuplicate('크리스마스 트리 장식 아이디어', '크리스마스 이브 순천시 풍경') === false);
  assert.ok(isDuplicate('가비 결혼 소식', '가비 결혼 소식'));
});

test('지금 화제: 서로 다른 2곳 이상에서 겹친 키워드만, 최대 2개, 민감 키워드 제외', () => {
  const items = [
    { id: '1', site: 'fmkorea', short: '에펨', title: '2066년 건설 노가다 현장 풍경', comments: 100, crossHot: { count: 3, sites: ['fmkorea', 'ruliweb', 'humoruniv'], keyword: '노가다' } },
    { id: '2', site: 'ruliweb', short: '루리웹', title: '노가다 산재 후기', comments: 50, crossHot: { count: 3, sites: ['fmkorea', 'ruliweb', 'humoruniv'], keyword: '노가다' } },
    { id: '3', site: 'humoruniv', short: '웃대', title: '노가다 아재들 이야기', comments: 30, crossHot: { count: 3, sites: ['fmkorea', 'ruliweb', 'humoruniv'], keyword: '노가다' } },
    { id: '4', site: 'dogdrip', short: '개드립', title: '산타 말숙이', comments: 20, crossHot: { count: 3, sites: ['dogdrip', 'inven', 'slrclub'], keyword: '산타' } },
    { id: '5', site: 'natepann', short: '네이트판', title: '산타 클로스의 비밀', comments: 10, crossHot: { count: 3, sites: ['dogdrip', 'inven', 'slrclub'], keyword: '산타' } },
    { id: '6', site: 'clien', short: '클리앙', title: '조희대 탄핵 논란', comments: 99, crossHot: { count: 4, sites: ['clien', 'slrclub', 'mlbpark', 'natepann'], keyword: '탄핵' } },
    { id: '7', site: 'slrclub', short: 'SLR', title: '오늘 날씨 좋다', comments: 5, crossHot: { count: 2, sites: ['clien', 'slrclub'], keyword: '날씨' } },
    { id: '8', site: 'clien', short: '클리앙', title: '하늘 사진', comments: 4, crossHot: { count: 2, sites: ['clien', 'slrclub'], keyword: '날씨' } },
    { id: '9', site: 'mlbpark', short: 'MLB', title: '혼자 남은 케빈', comments: 3, crossHot: { count: 2, sites: ['mlbpark', '82cook'], keyword: '나홀로' } },
    { id: '10', site: '82cook', short: '82쿡', title: '나홀로 집에 방영', comments: 2, crossHot: { count: 2, sites: ['mlbpark', '82cook'], keyword: '나홀로' } },
  ];
  const eligible = items.filter((it) => !isExcludedItem(it));
  const topics = pickTopics(eligible, 2);
  assert.ok(topics.length <= 2);
  assert.ok(!topics.some((t) => t.keyword === '탄핵'), '민감 키워드 제외');
  assert.equal(topics[0].keyword, '노가다');
  assert.equal(topics[0].siteCount, 3);
  // 한 곳에서만 남은 키워드는 동시 이슈가 아니다
  const oneSite = pickTopics([items[0]], 2);
  assert.equal(oneSite.length, 0);
  // 글이 빈약해도 topics 최대 2개
  const res = buildPost({ meta: { sites: [] }, items }, { slot: 'evening' });
  assert.ok(res.meta.topics.length <= 2);
  assert.ok(res.text.includes('지금 화제:'));
});

test('cleanTitle: 머리표·확장자·ㅋㅋ·이모지 정리 / truncate / fmtCount', () => {
  assert.equal(cleanTitle('[속보] 제목입니다.jpg'), '제목입니다');
  assert.equal(cleanTitle('오늘자 터키 커피 ㅋㅋㅋㅋ.mp4'), '오늘자 터키 커피');
  assert.equal(cleanTitle('🍆ㅆㄷ) 어떤 제목'), '어떤 제목');
  assert.equal(cleanTitle('ㅇㅎ) 구리빛 산타'), '구리빛 산타');
  assert.equal(cleanTitle('  여러   공백  '), '여러 공백');
  assert.equal(truncate('가나다라마바사', 4), '가나다…');
  assert.equal(truncate('짧음', 10), '짧음');
  assert.equal(fmtCount(1295), '1,295');
  assert.equal(fmtCount(44718), '4.5만');
  assert.equal(fmtCount(79140), '7.9만');
  assert.equal(fmtCount(5), '5');
  assert.equal(fmtCount(null), '');
  assert.equal(fmtCount(0), '');
});

test('hotScore: 댓글·추천·조회·교차 화제 가중', () => {
  assert.ok(hotScore({ comments: 100, votes: 0, views: 0 }) > hotScore({ comments: 50, votes: 0, views: 0 }));
  assert.ok(hotScore({ comments: 10, views: 50000 }) > hotScore({ comments: 10, views: 1000 }));
  assert.ok(hotScore({ comments: 10, crossHot: { count: 2 } }) > hotScore({ comments: 10, crossHot: { count: 1 } }));
});

test('발행 가드: ENABLE_THREADS_PUBLISH=true + USER_ID + ACCESS_TOKEN 3개가 모두 있어야만 true', () => {
  assert.equal(shouldPublish({}), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'true' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'true', THREADS_ACCESS_TOKEN: 't' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'false', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '  ', THREADS_ACCESS_TOKEN: 't' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'TRUE', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' }), false);
  assert.equal(shouldPublish({ ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' }), true);

  const off = { ENABLE_THREADS_PUBLISH: 'false', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
  const on = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
  assert.equal(resolvePublishMode({ dryRun: true, env: on }).publish, false, '기본 dry-run');
  assert.equal(resolvePublishMode({ dryRun: false, env: off }).publish, false);
  assert.equal(resolvePublishMode({ dryRun: false, env: { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1' } }).publish, false);
  assert.equal(resolvePublishMode({ dryRun: false, env: on }).publish, true);
});

test('publishThread: 가드가 꺼져 있으면 fetch를 절대 호출하지 않는다', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return { ok: true, status: 200, json: async () => ({ id: '1' }) }; };
  const skipped = await publishThread('테스트 글', { env: {}, fetchImpl });
  assert.equal(skipped.ok, false);
  assert.equal(skipped.skipped, true);
  assert.equal(calls, 0);
  const skipped2 = await publishThread('테스트 글', { env: { ENABLE_THREADS_PUBLISH: 'false', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' }, fetchImpl });
  assert.equal(skipped2.skipped, true);
  assert.equal(calls, 0);
  // 빈 글·500자 초과도 발행하지 않는다
  const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
  assert.equal((await publishThread('   ', { env: envOn, fetchImpl })).skipped, true);
  assert.equal((await publishThread('가'.repeat(501), { env: envOn, fetchImpl })).skipped, true);
  assert.equal(calls, 0);
});

test('publishThread: 가드가 켜지면 Graph API 2단계(컨테이너 생성 → 게시)를 호출한다', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishThread('오늘의탑 테스트 글', { env, fetchImpl });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'p1');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, `${GRAPH_BASE}/12345/threads`);
  assert.equal(calls[1].url, `${GRAPH_BASE}/12345/threads_publish`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok_test');
  assert.match(calls[0].init.body, /media_type=TEXT/);
  assert.match(calls[1].init.body, /creation_id=c1/);

  // 실패 응답은 ok:false로 돌려준다
  const fail = await publishThread('글', { env, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'bad' } }) }) });
  assert.equal(fail.ok, false);
  assert.equal(fail.step, 'create');
  assert.equal(fail.error, 'bad');
});

test('parseArgs: 슬롯·드라이런 옵션 해석', () => {
  assert.deepEqual(parseArgs([]), { slot: null, dryRun: true, out: null, feed: null, feedUrl: null, help: false });
  assert.equal(parseArgs(['--slot', 'morning']).slot, 'morning');
  assert.equal(parseArgs(['--slot=evening']).slot, 'evening');
  assert.equal(parseArgs(['--dry-run']).dryRun, true);
  assert.equal(parseArgs(['--dry-run=false']).dryRun, false);
  assert.equal(parseArgs(['--publish']).dryRun, false);
  assert.equal(parseArgs(['--out=/tmp/a.txt']).out, '/tmp/a.txt');
  assert.equal(parseArgs(['--out', '/tmp/b.txt']).out, '/tmp/b.txt');
  assert.equal(parseArgs([`--feed-url=${DEFAULT_FEED_URL}`]).feedUrl, DEFAULT_FEED_URL);
  assert.equal(parseArgs(['--feed-url', 'https://x.test/z.json']).feedUrl, 'https://x.test/z.json');
  assert.equal(parseArgs(['--feed=/tmp/f.json']).feed, '/tmp/f.json');
});

test('main: 기본 드라이런 — 콘솔 출력 + 샘플 파일 저장, 환경변수 없어도 종료코드 0, fetch 호출 0', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'sample.txt');
    const logs = [];
    let fetchCalls = 0;
    const code = await main(['--slot', 'evening', `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-24T09:15:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl: async () => { fetchCalls++; return { ok: true, status: 200, json: async () => ({ id: 'x' }) }; },
    });
    assert.equal(code, 0);
    assert.equal(fetchCalls, 0);
    assert.ok(existsSync(outPath), '샘플 파일 저장');
    const saved = readFileSync(outPath, 'utf8').trimEnd();
    assertCleanThread(saved);
    assert.ok(saved.startsWith('오늘 저녁 '));
    assert.ok(logs.some((l) => l.includes(saved.split('\n')[0])));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: --dry-run=false 라도 환경변수가 없으면 드라이런 종료(코드 0), 다 있으면 발행 호출', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'sample.txt');
    const envOff = { ENABLE_THREADS_PUBLISH: 'false', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
    let calls = 0;
    const fakeFetch = async (url) => {
      calls++;
      if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
      return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
    };
    const quiet = { stdout: () => {}, stderr: () => {}, fetchImpl: fakeFetch, now: () => new Date('2026-12-24T09:15:00Z') };

    assert.equal(await main(['--slot=evening', '--dry-run=false', `--out=${outPath}`], envOff, quiet), 0);
    assert.equal(calls, 0, '스위치 OFF면 발행하지 않음');
    assert.ok(existsSync(outPath));

    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
    assert.equal(await main(['--slot=evening', '--dry-run=false', `--out=${outPath}`], envOn, quiet), 0);
    assert.equal(calls, 2, '컨테이너 생성 + 게시 2회 호출');

    // 기본값(--dry-run 생략)은 환경변수가 다 있어도 발행하지 않는다
    calls = 0;
    assert.equal(await main(['--slot=evening', `--out=${outPath}`], envOn, quiet), 0);
    assert.equal(calls, 0, '드라이런 기본값');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: feed가 없거나 비어도 예외 없이 코드 0', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const feedPath = path.join(dir, 'empty.json');
    writeFileSync(feedPath, JSON.stringify({ meta: {}, items: [] }), 'utf8');
    const logs = [];
    const code = await main(['--slot=evening', `--feed=${feedPath}`, `--out=${path.join(dir, 'x.txt')}`], {}, { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s) });
    assert.equal(code, 0);
    assert.ok(logs.join('\n').includes('초안 없음'));
    const code2 = await main(['--slot=evening', `--feed=${path.join(dir, 'missing.json')}`], {}, { stdout: () => {}, stderr: () => {} });
    assert.equal(code2, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ──────────────── v4.6: 24곳 · App Store 링크 · feed 브랜치 원격 JSON ──────────────── */

const makeFeed = (title, updatedAt = '2026-12-28T01:16:04.944Z') => ({
  meta: { sites: Array.from({ length: 24 }, (_, i) => ({ id: `s${i}` })), updatedAt },
  items: [{ id: 'r1', site: 's0', short: '원격', title, comments: 100, views: 2000 }],
});

test('v4.6 기본값: 사이트 24곳 · App Store 링크가 마무리 문구에 포함', () => {
  assert.equal(DEFAULT_SITE_COUNT, 24);
  assert.equal(APP_STORE_URL, 'https://apps.apple.com/kr/app/id6851751349');
  assert.equal(DEFAULT_FEED_URL, 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json');
  assert.ok(PROFILE_LINE.startsWith(APP_STORE_LINE));
  assert.ok(PROFILE_LINE.includes(APP_STORE_URL));
  assert.ok(PROFILE_LINE.endsWith('더 보기는 프로필 링크 (oneultop.vercel.app)'));
  assert.ok([...PROFILE_LINE].length < 100, '마무리 문구가 500자 예산을 잡아먹지 않는다');
  // meta.sites 가 없고 항목에도 site 가 없으면 DEFAULT_SITE_COUNT(24)로 쓴다
  const res = buildPost({ meta: {}, items: [{ id: '1', title: '제목만 있는 글', comments: 5 }] }, { slot: 'morning' });
  assert.equal(res.ok, true);
  assert.equal(res.meta.siteCount, 24);
  assert.ok(res.text.startsWith('오늘 아침 24곳에서 같이 터진 글 1개'), res.text.split('\n')[0]);
  assert.ok(res.text.includes(APP_STORE_URL));
});

test('실제 feed.json: 아침·저녁 초안 모두 App Store URL 포함, 24곳, 500자 이하', () => {
  const feed = realFeed();
  assert.equal(feed.meta.sites.length, 24);
  for (const slot of ['morning', 'evening']) {
    const res = buildPost(feed, { slot, now: new Date('2026-12-28T01:00:00Z') });
    assert.equal(res.ok, true);
    assert.ok(res.text.includes(APP_STORE_URL), 'App Store URL 누락');
    assert.ok(res.text.trimEnd().endsWith(PROFILE_LINE), '맨 끝 마무리 문구');
    assert.ok(res.text.startsWith(`오늘 ${slot === 'morning' ? '아침' : '저녁'} 24곳에서 같이 터진 글 `));
    assert.ok(res.meta.charCount <= MAX_CHARS, `${res.meta.charCount}자`);
    assertCleanThread(res.text);
  }
  // 제목이 아주 길어도 App Store URL 을 끝까지 지키며 500자 이하로 줄인다
  const longItems = Array.from({ length: 8 }, (_, i) => ({
    id: `L${i}`,
    site: `s${i}`,
    short: `커${i}`,
    title: `아주 긴 제목 문장이 계속 이어지는 상황 ${'가나다라마바사아자차카타파하 '.repeat(6)}${i}`,
    comments: 5000 - i * 10,
    views: 999999 - i * 100,
  }));
  const longRes = buildPost({ meta: { sites: longItems.map((it) => ({ id: it.site })) }, items: longItems }, { slot: 'evening' });
  assert.equal(longRes.ok, true);
  assert.ok([...longRes.text].length <= MAX_CHARS, `${[...longRes.text].length}자`);
  assert.ok(longRes.text.includes(APP_STORE_URL));
  assert.ok(longRes.text.trimEnd().endsWith(PROFILE_LINE));
  assertCleanThread(longRes.text);
});

test('cleanTitle: 제목 속 마크다운 기호(* _ ` # >)는 평문으로 정리(< >는 낫표)', () => {
  assert.equal(cleanTitle('800억 대작 <천천히 강렬하게> 성적'), '800억 대작 〈천천히 강렬하게〉 성적');
  assert.equal(cleanTitle('C# *추천* _테스트_ `코드`'), 'C 추천 테스트 코드');
  const feed = {
    meta: { sites: [{ id: 'a' }] },
    items: [{ id: '1', site: 'a', short: '커', title: '> 인용 *별표* 제목 #태그', comments: 5, views: 100 }],
  };
  const res = buildPost(feed, { slot: 'evening' });
  assert.equal(res.ok, true);
  assert.ok(!/[*_`>#]|\[.*?\]\(.*?\)/.test(res.text.replace(PROFILE_LINE, '')), res.text);
});

test('민감 필터: 정치·사건·성인·욕설 키워드가 제목이면 후보에서 빠진다', () => {
  const blocked = [
    '[속보] 대통령 탄핵 국회 표결',
    '이재명 재판 결과',
    '조희대 사법부 발언',
    '여당 지지율 급락',
    '성폭행 사건 피해자',
    'ㅅㅅ 후기',
    '윤석열 구속 기소',
    '국민의힘 의원 발언',
  ];
  const allowed = ['오늘 점심 메뉴 추천', '신형 노트북 가격 인하', '주말 축구 경기 결과'];
  for (const t of blocked) assert.ok(SENSITIVE_RE.test(t), `민감 필터를 통과함: ${t}`);
  for (const t of allowed) assert.ok(!SENSITIVE_RE.test(t), `민감하지 않은데 걸림: ${t}`);
  const items = [
    ...blocked.map((t, i) => ({ id: `s${i}`, site: 'theqoo', short: '더쿠', title: t, comments: 5000 - i })),
    { id: 'ok', site: 'theqoo', short: '더쿠', title: '오늘 점심 메뉴 추천', comments: 10, views: 500 },
  ];
  const res = buildPost({ meta: { sites: Array.from({ length: 24 }, () => ({ id: 'theqoo' })) }, items }, { slot: 'morning' });
  assert.equal(res.ok, true);
  assert.deepEqual(res.meta.posts.map((p) => p.id), ['ok']);
  assert.ok(!/대통령|탄핵|이재명|조희대|성폭행|ㅅㅅ|윤석열|국민의힘/.test(res.text));
});

test('feed 나이·신선도: updatedAt 기준, 60분 초과면 오래된 것 / updatedAt 없으면 오래된 것', () => {
  const feed = { meta: { updatedAt: '2026-12-28T00:46:05.227Z' }, items: [] };
  assert.equal(Math.round(feedAgeMinutes(feed, new Date('2026-12-28T01:16:05.227Z'))), 30);
  assert.equal(feedAgeMinutes({ meta: {} }, new Date()), null);
  assert.equal(LOCAL_FEED_MAX_AGE_MIN, 60);
  assert.equal(isLocalFeedStale(feed, new Date('2026-12-28T01:16:00Z')), false);
  assert.equal(isLocalFeedStale(feed, new Date('2026-12-28T01:46:00Z')), false); // 정확히 60분 이하는 신선
  assert.equal(isLocalFeedStale(feed, new Date('2026-12-28T01:47:00Z')), true); // 60분 초과
  assert.equal(isLocalFeedStale({ meta: {} }, new Date()), true); // updatedAt 없음
});

test('fetchFeed: 원격 JSON 파싱, HTTP 오류·형식 오류·네트워크 오류는 throw', async () => {
  const seen = [];
  const okFetch = async (url, init) => {
    seen.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ meta: { updatedAt: '2026-12-28T01:16:04.944Z' }, items: [{ id: '1' }] }) };
  };
  const feed = await fetchFeed(DEFAULT_FEED_URL, { fetchImpl: okFetch });
  assert.equal(feed.items.length, 1);
  assert.equal(seen[0].url, DEFAULT_FEED_URL);
  await assert.rejects(fetchFeed('https://x.test/a.json', { fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }) }), /HTTP 503/);
  await assert.rejects(fetchFeed('https://x.test/a.json', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ meta: {} }) }) }), /feed 형식/);
  await assert.rejects(fetchFeed('https://x.test/a.json', { fetchImpl: async () => { throw new Error('offline'); } }), /offline/);
  await assert.rejects(fetchFeed('https://x.test/a.json', { fetchImpl: null }), /fetch를 쓸 수 없습니다/);
});

test('loadFeed: --feed-url 원격 우선 → 실패하면 로컬 폴백 / --feed 는 네트워크 안 탐 / 기본은 묵은 로컬이면 원격 폴백', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-feed-'));
  try {
    const localPath = path.join(dir, 'local.json');
    writeFileSync(localPath, JSON.stringify(makeFeed('로컬 글 제목', '2026-12-28T00:46:05.227Z')), 'utf8');
    const remote = makeFeed('원격 feed 브랜치 글 제목');
    let calls = 0;
    const okFetch = async () => { calls++; return { ok: true, status: 200, json: async () => remote }; };
    const failFetch = async () => { calls++; throw new Error('offline'); };
    const now = new Date('2026-12-28T01:30:00Z');

    // ① --feed-url: 원격 성공
    let r = await loadFeed({ feedPath: localPath, feedUrl: 'https://x.test/feed.json', urlGiven: true, now, fetchImpl: okFetch });
    assert.equal(r.ok, true);
    assert.equal(r.source, 'remote');
    assert.equal(r.feed.items[0].title, '원격 feed 브랜치 글 제목');
    assert.equal(calls, 1);

    // ① 원격 실패 → 로컬 폴백
    calls = 0;
    r = await loadFeed({ feedPath: localPath, feedUrl: 'https://x.test/feed.json', urlGiven: true, now, fetchImpl: failFetch });
    assert.equal(r.ok, true);
    assert.equal(r.source, 'local');
    assert.equal(r.fallback, true);
    assert.equal(r.feed.items[0].title, '로컬 글 제목');
    assert.equal(calls, 1);

    // ② --feed(로컬 지정)만: 네트워크를 타지 않는다
    calls = 0;
    r = await loadFeed({ feedPath: localPath, feedGiven: true, now, fetchImpl: okFetch });
    assert.equal(r.source, 'local');
    assert.equal(calls, 0);

    // ③ 기본: 로컬 신선(약 44분) → 원격 안 탐
    calls = 0;
    r = await loadFeed({ feedPath: localPath, now, fetchImpl: okFetch });
    assert.equal(r.source, 'local');
    assert.equal(calls, 0);

    // ③ 기본: 로컬 오래됨(약 3시간 14분) → 원격으로 폴백
    calls = 0;
    r = await loadFeed({ feedPath: localPath, now: new Date('2026-12-28T04:00:00Z'), fetchImpl: okFetch });
    assert.equal(r.source, 'remote');
    assert.equal(calls, 1);

    // ③ 기본: 로컬 오래됨 + 원격 실패 → 로컬 유지(폴백)
    calls = 0;
    r = await loadFeed({ feedPath: localPath, now: new Date('2026-12-28T04:00:00Z'), fetchImpl: failFetch });
    assert.equal(r.ok, true);
    assert.equal(r.source, 'local');
    assert.equal(r.fallback, true);
    assert.equal(calls, 1);

    // ③ 기본: 로컬 없음 + 원격 실패 → ok:false
    r = await loadFeed({ feedPath: path.join(dir, 'missing.json'), now, fetchImpl: failFetch });
    assert.equal(r.ok, false);
    assert.equal(r.feed, null);
    assert.equal(calls, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: --feed-url 로 원격 feed 를 읽어 초안 생성 (드라이런, 종료코드 0)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'remote.txt');
    const logs = [];
    const remote = makeFeed('원격 피드에서 온 아침 인기글');
    const calls = [];
    const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, json: async () => remote }; };
    const code = await main(['--slot=morning', `--feed-url=${DEFAULT_FEED_URL}`, `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
    });
    assert.equal(code, 0);
    assert.deepEqual(calls, [DEFAULT_FEED_URL]);
    const saved = readFileSync(outPath, 'utf8');
    assert.ok(saved.includes('원격 피드에서 온 아침 인기글'));
    assert.ok(saved.includes(APP_STORE_URL));
    assert.ok([...saved.trimEnd()].length <= MAX_CHARS);
    assert.ok(saved.startsWith('오늘 아침 24곳에서 같이 터진 글 1개'));
    assert.ok(logs.some((l) => l.includes('원격 feed 브랜치')));
    assertCleanThread(saved.trimEnd());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: --feed-url 원격 실패 + --feed 로컬 경로 → 로컬 폴백으로 코드 0', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const localPath = path.join(dir, 'local.json');
    writeFileSync(localPath, JSON.stringify(makeFeed('로컬 폴백 글 제목')), 'utf8');
    const outPath = path.join(dir, 'fallback.txt');
    const logs = [];
    let calls = 0;
    const fetchImpl = async () => { calls++; throw new Error('offline'); };
    const code = await main(['--slot=evening', '--feed-url=https://x.test/feed.json', `--feed=${localPath}`, `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
    });
    assert.equal(code, 0);
    assert.equal(calls, 1);
    const saved = readFileSync(outPath, 'utf8');
    assert.ok(saved.includes('로컬 폴백 글 제목'));
    assert.ok(logs.some((l) => l.includes('로컬 폴백')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: 토큰 없이 --dry-run=false 로 실행해도 발행 없이 드라이런 종료(코드 0)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'notoken.txt');
    const logs = [];
    let calls = 0;
    const fetchImpl = async () => { calls++; throw new Error('발행하면 안 됨'); };
    const code = await main(['--slot=evening', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
    });
    assert.equal(code, 0);
    assert.equal(calls, 0, '토큰이 없으면 네트워크 호출 0');
    assert.ok(existsSync(outPath));
    assert.ok(logs.some((l) => l.includes('발행 스위치 OFF')));
    assertCleanThread(readFileSync(outPath, 'utf8').trimEnd());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
