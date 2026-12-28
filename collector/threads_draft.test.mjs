/* 오늘의탑 Threads 초안 생성기 단위 테스트 (v4.8 터지는 멘트 템플릿) — 실행: node --test collector/threads_draft.test.mjs */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_FEED_PATH,
  DEFAULT_FEED_URL,
  DEFAULT_SHOPPING_FEED_URL,
  MAX_CHARS,
  LINKS_HUB_URL,
  APP_DOWNLOAD_LINE,
  APP_STORE_URL,
  SHOPPING_APP_STORE_URL,
  APP_WEB_URL,
  SHOPPING_APP_WEB_URL,
  SUBTLE_REPLY_LINE,
  MORNING_QUESTIONS,
  EVENING_QUESTIONS,
  MORNING_TOPIC_TAGS,
  EVENING_TOPIC_TAGS,
  TOPIC_TAG_MAX_LEN,
  TOPIC_TAG_KEYWORDS,
  sanitizeTopicTag,
  pickTopicTag,
  isTopicTagRejection,
  HOOK_GENERIC_KEYWORDS,
  CONTAINER_POLL_ATTEMPTS,
  CONTAINER_POLL_INTERVAL_MS,
  PUBLISH_RETRY_ATTEMPTS,
  PUBLISH_RETRY_BACKOFF_MS,
  isTransientPublishError,
  cleanProductName,
  fmtPrice,
  discountPct,
  decodeShoppingProducts,
  isExcludedProduct,
  pickShoppingProducts,
  buildShoppingPost,
  fetchShoppingFeed,
  LOCAL_FEED_MAX_AGE_MIN,
  SENSITIVE_RE,
  autoSlot,
  normalizeSlot,
  kstDayOfYear,
  cleanTitle,
  truncate,
  fmtCount,
  charLen,
  threadsLen,
  stripProductCode,
  kstDateStamp,
  slotKeyOf,
  isSlotPosted,
  markSlot,
  claimSlot,
  recordPostedSlot,
  renderThreadsCardImage,
  threadsImageRelPath,
  threadsImageUrl,
  POSTED_RECORD_PATH,
  isExcludedItem,
  isDuplicate,
  hotScore,
  pickTopics,
  pickTopPosts,
  pickHookTopic,
  isGenericHookKeyword,
  morningHook,
  eveningHook,
  singleMetric,
  postItemLine,
  shoppingItemLine,
  buildPost,
  shouldPublish,
  resolvePublishMode,
  publishThread,
  publishReply,
  feedAgeMinutes,
  isLocalFeedStale,
  fetchFeed,
  loadFeed,
  parseArgs,
  main,
  GRAPH_BASE,
  MORNING_TITLE_MAX,
  SHOPPING_NAME_MAX,
} from './threads_draft.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODULE_PATH = path.join(HERE, 'threads_draft.mjs');
const MODULE_SRC = readFileSync(MODULE_PATH, 'utf8');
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
const OLD_SITE_COUNT_RE = /(?:24|22|14)곳/;

/* 본문(메인 글) 공통 불변식 — 500자 이하 · URL 0개 · 고정 사이트 수 없음 · 마크다운/느낌표 없음 */
function assertCleanMain(text, { emojiMax = 1 } = {}) {
  assert.ok(threadsLen(text) <= MAX_CHARS, `500자 초과: ${threadsLen(text)}`);
  for (const re of FORBIDDEN) assert.ok(!re.test(text), `금지 패턴 ${re} 발견`);
  assert.ok(!/https?:\/\//.test(text), '본문에 URL이 있다');
  assert.ok(!/apps\.apple\.com|vercel\.app/.test(text), '본문에 링크 도메인이 있다');
  assert.ok(!OLD_SITE_COUNT_RE.test(text), `고정 사이트 수 문구: ${text.match(OLD_SITE_COUNT_RE)}`);
  assert.ok(!/지금\s*화제/.test(text), '지금 화제 머리줄이 남아 있다');
  assert.ok(!/앱 다운로드|더 보기/.test(text), '본문에 앱 링크/더 보기 문구가 있다');
  assert.ok(!/[*_`>#]|\[.*?\]\(.*?\)/.test(text), '마크다운 기호 없음');
  assert.ok(!/[!！]/.test(text), '느낌표 없음');
  const emojis = text.match(EMOJI_RE) || [];
  assert.ok(emojis.length <= emojiMax, `이모지 ${emojis.length}개(최대 ${emojiMax})`);
}

/* 첫 댓글 공통 불변식 — 500자 이하 · 통합 앱 링크 허브(links.html) 1개만(더 보기 줄·직접 스토어/앱 웹 주소 없음) */
function assertCleanReply(reply, { hubUrl = LINKS_HUB_URL } = {}) {
  assert.ok(reply && reply.length > 0, '첫 댓글이 비어 있다');
  assert.ok(threadsLen(reply) <= MAX_CHARS, `첫 댓글 500자 초과: ${threadsLen(reply)}`);
  assert.ok(reply.includes(hubUrl), `첫 댓글에 ${hubUrl} 누락`);
  assert.ok(!/더\s*보기/.test(reply), '첫 댓글에 더 보기 줄이 남아 있다');
  assert.equal(reply.split(hubUrl).length - 1, 1, '통합 앱 링크는 정확히 1개');
  const withoutHub = reply.split(hubUrl).join('');
  assert.ok(!/apps\.apple\.com|vercel\.app/.test(withoutHub), '통합 링크 외 다른 주소가 남아 있다');
  assert.ok(!/[!！]/.test(reply), '느낌표 없음');
  const emojis = (reply.match(EMOJI_RE) || []).length;
  assert.ok(emojis <= 1, `첫 댓글 이모지 ${emojis}개`);
}

/* ────────────────────── 기본 도우미 · 날짜/글자 수 ────────────────────── */

test('slot 자동 선택: KST 정오 전 morning, 정오 이후 evening', () => {
  assert.equal(autoSlot(new Date('2026-12-23T23:15:00Z')), 'morning'); // KST 08:15
  assert.equal(autoSlot(new Date('2026-12-24T09:15:00Z')), 'evening'); // KST 18:15
  assert.equal(autoSlot(new Date('2026-12-24T02:59:00Z')), 'morning'); // KST 11:59
  assert.equal(autoSlot(new Date('2026-12-24T03:00:00Z')), 'evening'); // KST 12:00
  assert.equal(normalizeSlot('morning'), 'morning');
  assert.equal(normalizeSlot('EVENING'), 'evening');
  assert.equal(normalizeSlot('night'), null);
});

test('kstDayOfYear: KST 날짜 경계(자정) 기준 연중 며칠인지', () => {
  assert.equal(kstDayOfYear(new Date('2025-12-31T15:00:00Z')), 1);   // 2026-01-01 00:00 KST
  assert.equal(kstDayOfYear(new Date('2025-12-31T14:59:59Z')), 365); // 2025-12-31 23:59 KST
  assert.equal(kstDayOfYear(new Date('2026-12-28T01:00:00Z')), 362); // 2026-12-28 10:00 KST
  assert.equal(kstDayOfYear(new Date('2026-12-27T15:30:00Z')), 362); // KST 12-28 00:30
  assert.equal(kstDayOfYear(new Date('2026-03-01T01:00:00Z')), 60);  // Jan31 + Feb28 + 1
  assert.equal(kstDayOfYear(new Date('2026-12-26T01:00:00Z')) % 3, 0);
  assert.equal(kstDayOfYear(new Date('2026-12-27T01:00:00Z')) % 3, 1);
  assert.equal(kstDayOfYear(new Date('2026-12-28T01:00:00Z')) % 3, 2);
});

test('threadsLen: 이모지는 4바이트 보수 계산, charLen 은 코드포인트 수', () => {
  assert.equal(charLen('🛒'), 1);
  assert.equal(threadsLen('🛒'), 4);
  assert.equal(threadsLen('🔥 해리포터'), 4 + 1 + 4);
  assert.equal(threadsLen('가나다'), 3);
  assert.equal(threadsLen('a🛒b'), 6);
  assert.equal(threadsLen(''), 0);
  assert.equal(threadsLen(null), 0);
  // 이모지가 있으면 threadsLen 이 코드포인트 수보다 크다
  assert.ok(threadsLen('🛒 오늘') > charLen('🛒 오늘'));
});

/* ────────────────────── 훅 · 질문 문구 ────────────────────── */

test('v5.0 아침 훅 3종 로테이션과 폴백 — 담백한 구어체(~네요/~거든요/ㅋㅋ) + 이모지 최대 1개', () => {
  // 0 수치형 (키워드 있을 때)
  assert.equal(morningHook(0, { keyword: '해리포터', siteCount: 5, count: 3 }), '🔥 해리포터 5곳에서 동시에 터졌네요 ㅋㅋ');
  // 폴백 3종 (키워드 없음·일반어 제외)
  assert.equal(morningHook(0, { keyword: null, count: 3 }), '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 3개 골라봤거든요 ㅋㅋ');
  assert.equal(morningHook(1, { title: '', count: 3 }), '🔥 오늘 아침 말이 제일 많은 글 3개예요');
  assert.equal(morningHook(2, { keyword: null, count: 3 }), '오늘 아침 제일 뜨거웠던 글 3개예요');
  // 1 인용형
  const t = '아주 긴 제목이 열다섯 글자를 넘어가는 경우입니다';
  const head = [...t].slice(0, 15).join('').trimEnd();
  assert.equal(morningHook(1, { title: t }), `'${head}…' 이 글에서 반응이 갈렸네요 ㅋㅋ`);
  assert.equal(morningHook(1, { title: '짧은 제목' }), "'짧은 제목' 이 글에서 반응이 갈렸네요 ㅋㅋ");
  // 2 질문형
  assert.equal(morningHook(2, { keyword: '대한항공' }), '오늘 대한항공 얘기 왜 이렇게 많죠? ㅋㅋ');
  // 저녁 폴백(오늘의탑 저녁 글로 폴백할 때)은 아침 → 저녁 으로 바뀐다
  assert.equal(morningHook(0, { keyword: null, count: 3, when: '저녁' }), '🔥 오늘 저녁 커뮤니티에서 제일 뜨거운 3개 골라봤거든요 ㅋㅋ');
  assert.equal(morningHook(2, { keyword: null, count: 3, when: '저녁' }), '오늘 저녁 제일 뜨거웠던 글 3개예요');
  // 글 수에 맞춰 개수 숫자가 바뀐다
  assert.equal(morningHook(0, { keyword: null, count: 2 }), '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 2개 골라봤거든요 ㅋㅋ');
  assert.equal(morningHook(1, { title: '', count: 1 }), '🔥 오늘 아침 말이 제일 많은 글 1개예요');
  // siteCount 가 2 미만이면 키워드 훅을 쓰지 않는다
  assert.equal(morningHook(0, { keyword: '해리포터', siteCount: 1, count: 3 }), '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 3개 골라봤거든요 ㅋㅋ');
  // 훅 이모지는 0~1개만 절제
  for (const r of [0, 1, 2]) {
    for (const kw of [null, '대한항공']) {
      const h = morningHook(r, { keyword: kw, siteCount: kw ? 3 : 0, title: '제목입니다', count: 3 });
      assert.ok((h.match(EMOJI_RE) || []).length <= 1, `훅 이모지 과다: ${h}`);
    }
  }
});

test('v5.0 저녁 훅 3종 로테이션 — 사이트 수 문구 없음 · 담백한 구어체', () => {
  assert.equal(eveningHook(0), '🛒 오늘 저녁 제일 많이 담긴 상품이에요');
  assert.equal(eveningHook(1, { count: 3 }), '🛒 지금 제일 잘 팔리는 인기 상품 3개네요 ㅋㅋ');
  assert.equal(eveningHook(2), '🛒 오늘 장바구니에 제일 많이 담긴 것들이에요');
  assert.equal(eveningHook(1, { count: 2 }), '🛒 지금 제일 잘 팔리는 인기 상품 2개네요 ㅋㅋ');
  for (const r of [0, 1, 2]) assert.ok(!/곳|쇼핑몰|TOP/.test(eveningHook(r)), eveningHook(r));
  for (const r of [0, 1, 2]) assert.ok((eveningHook(r).match(EMOJI_RE) || []).length <= 1, eveningHook(r));
});

test('v5.0 질문 3종 · 첫 댓글 안내 문구 — 담백한 구어체, 이모지 없음', () => {
  assert.deepEqual(MORNING_QUESTIONS, [
    '오늘 아침 눈에 들어온 글은 몇 번이에요?',
    '1번 vs 2번, 어느 쪽이 더 끌려요?',
    '오늘 제일 궁금한 건 몇 번이에요?',
  ]);
  assert.deepEqual(EVENING_QUESTIONS, [
    '오늘 장바구니에 담을 건 몇 번이에요?',
    '오늘 보자마자 실구매각인 번호 하나만 찍어 주세요 ㅋㅋ',
    '1번 vs 2번, 어느 쪽이 더 끌려요?',
  ]);
  assert.equal(SUBTLE_REPLY_LINE, '(4·5위와 앱 링크는 첫 댓글에)');
  for (const q of [...MORNING_QUESTIONS, ...EVENING_QUESTIONS]) {
    assert.ok(q.endsWith('?') || q.endsWith('ㅋㅋ') || q.endsWith('요.'), q);
    assert.equal((q.match(EMOJI_RE) || []).length, 0, `질문에 이모지 없음: ${q}`);
  }
});

test('일반어 훅 키워드 필터: 아버지·누가·오늘·진짜는 막고 실제 키워드는 통과', () => {
  for (const w of ['아버지', '누가', '오늘', '진짜']) {
    assert.equal(isGenericHookKeyword(w), true, w);
    assert.ok(HOOK_GENERIC_KEYWORDS.has(w), w);
  }
  for (const w of ['해리포터', '대한항공', '호불호', '카리나', '트릭컬']) {
    assert.equal(isGenericHookKeyword(w), false, w);
  }
  assert.equal(isGenericHookKeyword(''), true);
  assert.equal(isGenericHookKeyword('정치'), true); // 민감어
});

/* ────────────────────── 정제 · 필터 · 점수 · 중복 ────────────────────── */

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

test('cleanTitle: 제목 속 마크다운 기호(* _ ` # >)는 평문으로 정리(< >는 낫표)', () => {
  assert.equal(cleanTitle('800억 대작 <천천히 강렬하게> 성적'), '800억 대작 〈천천히 강렬하게〉 성적');
  assert.equal(cleanTitle('C# *추천* _테스트_ `코드`'), 'C 추천 테스트 코드');
});

test('hotScore: 댓글·추천·조회·교차 화제 가중', () => {
  assert.ok(hotScore({ comments: 100, votes: 0, views: 0 }) > hotScore({ comments: 50, votes: 0, views: 0 }));
  assert.ok(hotScore({ comments: 10, views: 50000 }) > hotScore({ comments: 10, views: 1000 }));
  assert.ok(hotScore({ comments: 10, crossHot: { count: 2 } }) > hotScore({ comments: 10, crossHot: { count: 1 } }));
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
  assert.deepEqual([...res.meta.posts, ...res.meta.replyPosts].map((p) => p.id), ['ok']);
  assert.ok(!/대통령|탄핵|이재명|조희대|성폭행|ㅅㅅ|윤석열|국민의힘/.test(res.text));
});

test('빈 feed·잘못된 feed: 예외 없이 ok:false', () => {
  for (const feed of [null, undefined, {}, { items: [] }, { items: null }, { meta: {}, items: 'nope' }]) {
    let res;
    assert.doesNotThrow(() => { res = buildPost(feed, { slot: 'morning' }); });
    assert.equal(res.ok, false);
    assert.equal(res.text, '');
    assert.equal(res.reply, '');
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
  const res = buildPost(feed, { slot: 'morning' });
  assert.equal(res.ok, true);
  assert.deepEqual(res.meta.posts.map((p) => p.id), ['6', '7']);
  assert.equal(res.meta.replyPosts.length, 0);
  assert.ok(!/탄핵|정치|소신발언|특가|후방/.test(res.text));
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
  const res = buildPost(feed, { slot: 'morning' });
  assert.equal(res.ok, true);
  const ids = [...res.meta.posts, ...res.meta.replyPosts].map((p) => p.id);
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
  // 본문에는 '지금 화제:' 머리줄이 없다 (화제는 훅 키워드로만 쓰인다)
  const res = buildPost({ meta: { sites: [] }, items }, { slot: 'morning' });
  assert.ok(res.meta.topics.length <= 2);
  assert.ok(!res.text.includes('지금 화제'));
});

/* ────────────────────── 아침 오늘의탑 (v4.8) ────────────────────── */

/** KST 2026-12-26(연중 360일 → rot 0) / 12-27(rot 1) / 12-28(rot 2) */
const DAY_ROT0 = new Date('2026-12-26T01:00:00Z');
const DAY_ROT1 = new Date('2026-12-27T01:00:00Z');
const DAY_ROT2 = new Date('2026-12-28T01:00:00Z');

/** 5개가 남도록(같은 crossHot 키워드 2건 → 중복으로 1건 제외) 만든 아침 테스트 피드 */
function morningFeed(keyword = '해리포터') {
  const withKw = keyword ? { crossHot: { count: 2, sites: ['s0', 's1'], keyword } } : {};
  return {
    meta: {
      sites: Array.from({ length: 24 }, (_, i) => ({ id: `s${i}` })),
      updatedAt: '2026-12-28T00:46:05.227Z',
    },
    items: [
      { id: 'm1', site: 's0', short: '에펨', title: 'SOOP 치지직 UI 긴빠이 논란', comments: 4233, votes: 3614, ...withKw },
      { id: 'm2', site: 's1', short: '루리웹', title: '해리포터 신작 예고편 공개', comments: 2383, views: 50000, ...withKw },
      { id: 'm3', site: 's2', short: '더쿠', title: '취향이 갈리는 드라마 호불호', comments: 900, views: 78379 },
      { id: 'm4', site: 's3', short: '더쿠', title: '800억 대작 넷플릭스 오리지널 성적', comments: 800, views: 95284 },
      { id: 'm5', site: 's4', short: '더쿠', title: '2027년 무료 신년운세 사주 모음', comments: 1151, views: 39841 },
      { id: 'm6', site: 's5', short: '클리앙', title: '주말에 본 재밌는 영화 추천', comments: 500, views: 30000 },
    ],
  };
}

test('v4.8 아침 본문: 훅(rot0 키워드) + 빈 줄 + 3개(댓글 지표 하나) + 빈 줄 + 질문 + 첫 댓글 안내, URL 0개', () => {
  const res = buildPost(morningFeed('해리포터'), { slot: 'morning', now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.equal(res.kind, 'top');
  assert.equal(res.meta.rotation, 0);
  const lines = res.text.split('\n');
  assert.equal(lines[0], '🔥 해리포터 2곳에서 동시에 터졌네요 ㅋㅋ');
  assert.equal(lines[1], '');
  assert.match(lines[2], /^1\. .+ \(댓글 4,233\)$/);
  assert.match(lines[3], /^2\. .+ \(댓글 1,151\)$/);
  assert.match(lines[4], /^3\. .+ \(댓글 900\)$/);
  assert.equal(lines[5], '');
  assert.equal(lines[6], MORNING_QUESTIONS[0]);
  assert.equal(lines[7], SUBTLE_REPLY_LINE);
  assert.equal(lines.length, 8, '빈 줄은 훅 뒤·질문 앞 2번만');

  assertCleanMain(res.text);
  assert.equal(res.meta.charCount, threadsLen(res.text));
  assert.equal(res.meta.codePoints, charLen(res.text));
  assert.ok(!/에펨|더쿠|루리웹|클리앙/.test(res.text), '출처(커뮤니티명) 없음');
  assert.equal((res.text.match(/\(댓글 /g) || []).length, 3, '항목마다 댓글 지표 하나');
  assert.ok(!/추천|조회/.test(res.text), '다른 지표 병기 없음');
  assert.ok(!res.text.includes('해리포터 신작') && !res.reply.includes('해리포터 신작'), '중복 글(m2)은 빠지고 1번만 실린다');
  assert.deepEqual(res.meta.posts.map((p) => p.id), ['m1', 'm5', 'm3']);
  assert.deepEqual(res.meta.replyPosts.map((p) => p.id), ['m4', 'm6']);
  assert.ok(res.text.length < 300, '500자 예산 여유');

  // 첫 댓글: 4·5위 + 통합 앱 설치 링크(links.html) 한 줄
  assertCleanReply(res.reply);
  const rl = res.reply.split('\n');
  assert.match(rl[0], /^4\. .+ \(댓글 800\)$/);
  assert.match(rl[1], /^5\. .+ \(댓글 500\)$/);
  assert.equal(rl[2], '');
  assert.equal(rl[3], APP_DOWNLOAD_LINE);
  assert.equal(rl.length, 4, '첫 댓글은 통합 앱 링크 한 줄로 끝난다(더 보기 줄 없음)');
  assert.equal(res.meta.replyCharCount, threadsLen(res.reply));
});

test('v4.8 아침 로테이션: KST 날짜 % 3 으로 훅·질문이 바뀌고 결과는 결정적', () => {
  const feed = morningFeed('해리포터');
  const r0 = buildPost(feed, { slot: 'morning', now: DAY_ROT0 });
  const r1 = buildPost(feed, { slot: 'morning', now: DAY_ROT1 });
  const r2 = buildPost(feed, { slot: 'morning', now: DAY_ROT2 });
  assert.deepEqual([r0.meta.rotation, r1.meta.rotation, r2.meta.rotation], [0, 1, 2]);
  assert.equal(r0.text.split('\n')[0], '🔥 해리포터 2곳에서 동시에 터졌네요 ㅋㅋ');
  const t = 'SOOP 치지직 UI 긴빠이 논란';
  const head = [...t].slice(0, 15).join('').trimEnd();
  assert.equal(r1.text.split('\n')[0], `'${head}…' 이 글에서 반응이 갈렸네요 ㅋㅋ`);
  assert.equal(r2.text.split('\n')[0], '오늘 해리포터 얘기 왜 이렇게 많죠? ㅋㅋ');
  for (const [i, r] of [r0, r1, r2].entries()) {
    const lines = r.text.split('\n');
    assert.equal(lines[lines.length - 2], MORNING_QUESTIONS[i]);
    assert.equal(lines[lines.length - 1], SUBTLE_REPLY_LINE);
    assertCleanMain(r.text, { emojiMax: 1 });
  }
  // 같은 시각이면 항상 같은 결과(결정적)
  assert.equal(buildPost(feed, { slot: 'morning', now: DAY_ROT2 }).text, r2.text);
  // rot 강제 옵션도 동작
  assert.equal(buildPost(feed, { slot: 'morning', now: DAY_ROT2, rot: 0 }).text.split('\n')[0], '🔥 해리포터 2곳에서 동시에 터졌네요 ㅋㅋ');
});

test('v4.8 아침 훅 키워드가 일반어(아버지/누가)면 폴백 훅으로 넘어간다', () => {
  for (const generic of ['아버지', '누가']) {
    const feed = morningFeed(generic);
    const r0 = buildPost(feed, { slot: 'morning', now: DAY_ROT0 });
    const r1 = buildPost(feed, { slot: 'morning', now: DAY_ROT1 });
    const r2 = buildPost(feed, { slot: 'morning', now: DAY_ROT2 });
    assert.equal(r0.text.split('\n')[0], '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 3개 골라봤거든요 ㅋㅋ', generic);
    // rot1(인용형)은 키워드가 아니라 제목을 쓰므로 그대로 동작한다
    assert.ok(/^'.+…' 이 글에서 반응이 갈렸네요 ㅋㅋ$/.test(r1.text.split('\n')[0]), generic);
    assert.equal(r2.text.split('\n')[0], '오늘 아침 제일 뜨거웠던 글 3개예요', generic);
    assert.ok(!r0.text.includes(generic) && !r1.text.includes(generic) && !r2.text.includes(generic), `일반어가 훅에 남음: ${generic}`);
  }
  // pickHookTopic: 일반어 토픽은 건너뛰고 다음 유효 키워드를 고른다
  const eligibleGeneric = morningFeed('아버지').items.filter((it) => !isExcludedItem(it));
  assert.equal(pickTopics(eligibleGeneric, 2)[0].keyword, '아버지');
  assert.equal(pickHookTopic(eligibleGeneric), null);
  const eligibleGood = morningFeed('해리포터').items.filter((it) => !isExcludedItem(it));
  assert.equal(pickHookTopic(eligibleGood).keyword, '해리포터');
  assert.equal(pickHookTopic(eligibleGood).siteCount, 2);
});

test('v4.8 단일 지표: 댓글 없으면 추천 → 조회 하나만, 다 없으면 괄호 없음', () => {
  assert.equal(singleMetric({ comments: 4233, votes: 3614, views: 99999 }), '댓글 4,233');
  assert.equal(singleMetric({ votes: 120, views: 99999 }), '추천 120');
  assert.equal(singleMetric({ views: 5200 }), '조회 5,200');
  assert.equal(singleMetric({ comments: 0, votes: 0, views: 0 }), '');
  assert.equal(singleMetric({}), '');
  assert.equal(postItemLine({ title: '제목', comments: 0, votes: 120 }, 1), '1. 제목 (추천 120)');
  assert.equal(postItemLine({ title: '제목', comments: 12 }, 2), '2. 제목 (댓글 12)');

  const feed = {
    meta: { sites: [{ id: 'a' }, { id: 'b' }] },
    items: [
      { id: '1', site: 'a', short: '커', title: '댓글 없는 인기 글', votes: 120, views: 90000 },
      { id: '2', site: 'b', short: '커', title: '조회만 있는 글', views: 5200 },
    ],
  };
  const res = buildPost(feed, { slot: 'morning', now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.equal(res.text.split('\n')[0], '🔥 오늘 아침 커뮤니티에서 제일 뜨거운 2개 골라봤거든요 ㅋㅋ');
  assert.ok(res.text.includes('1. 댓글 없는 인기 글 (추천 120)'), res.text);
  assert.ok(res.text.includes('2. 조회만 있는 글 (조회 5,200)'), res.text);
  assert.ok(!/\(댓글 /.test(res.text), '댓글 지표 없음');
  // 4·5위가 없으면 첫 댓글 안내 줄도 없고, 첫 댓글은 링크만 남는다
  assert.ok(!res.text.includes(SUBTLE_REPLY_LINE));
  assert.ok(res.reply.includes(LINKS_HUB_URL));
  assert.ok(!res.reply.includes(APP_STORE_URL));
  assert.equal(res.reply, APP_DOWNLOAD_LINE);
  assert.ok(!res.reply.includes('\n4. '));
});

test('v4.8 500자 제한: 제목이 아주 길어도 본문·첫 댓글 모두 500자(이모지 4바이트) 이하', () => {
  /* 서로 다른 긴 제목(중복 판정에 걸리지 않도록 글자를 다르게) */
  const longTitleOf = (i) => Array.from({ length: 70 }, (_, k) => String.fromCodePoint(0xac00 + ((i * 137 + k * 7) % 10000))).join('') + ` 제목${i}`;
  const items = Array.from({ length: 8 }, (_, i) => ({
    id: `x${i}`,
    site: `s${i}`,
    short: `커${i}`,
    title: longTitleOf(i),
    comments: 1000 - i * 10,
    views: 99999 - i * 100,
  }));
  const res = buildPost({ meta: { sites: items.map((it) => ({ id: it.site })) }, items }, { slot: 'morning', now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.ok(threadsLen(res.text) <= MAX_CHARS, `${threadsLen(res.text)}자`);
  assert.ok(threadsLen(res.reply) <= MAX_CHARS, `${threadsLen(res.reply)}자`);
  assert.equal(res.meta.charCount, threadsLen(res.text));
  assert.equal(res.meta.replyCharCount, threadsLen(res.reply));
  assert.equal(res.meta.posts.length, 3);
  assert.equal(res.meta.replyPosts.length, 2);
  assert.ok(res.text.includes(SUBTLE_REPLY_LINE));
  assert.ok(!res.text.includes('……'));
  assertCleanMain(res.text);
});

test('v4.8 실제 feed.json: 아침 초안 — 500자 이하, URL 0개, 3개+첫 댓글 2개, 고정 사이트 수 없음', () => {
  const feed = realFeed();
  const res = buildPost(feed, { slot: 'morning', now: new Date('2026-12-28T01:00:00Z') });
  assert.equal(res.ok, true);
  assert.equal(res.slot, 'morning');
  assertCleanMain(res.text, { emojiMax: 1 });
  assertCleanReply(res.reply);
  assert.equal(res.meta.charCount, threadsLen(res.text));
  assert.equal(res.meta.rotation, 2);
  assert.equal(res.meta.posts.length, 3);
  assert.equal(res.meta.replyPosts.length, 2);
  // 번호 목록 1~3 (본문), 4~5 (첫 댓글)
  const mainNums = res.text.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => Number(l.split('.')[0]));
  assert.deepEqual(mainNums, [1, 2, 3]);
  const replyNums = res.reply.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => Number(l.split('.')[0]));
  assert.deepEqual(replyNums, [4, 5]);
  // 정치·민감 제목은 실리지 않는다
  for (const p of [...res.meta.posts, ...res.meta.replyPosts]) assert.ok(!SENSITIVE_RE.test(p.title), `민감 제목 노출: ${p.title}`);
  // 중복 제목 없음
  const all = [...res.meta.posts, ...res.meta.replyPosts];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert.ok(!isDuplicate(all[i], all[j]), `중복 글: ${all[i].title} / ${all[j].title}`);
    }
  }
  // 질문은 rot(2) 질문
  assert.ok(res.text.endsWith(`${MORNING_QUESTIONS[2]}\n${SUBTLE_REPLY_LINE}`));
  // 결정적
  assert.equal(res.text, buildPost(feed, { slot: 'morning', now: new Date('2026-12-28T01:00:00Z') }).text);
});

test('v4.8 소스에 고정 사이트 수 문구(24곳·22곳·14곳)가 없다', () => {
  assert.ok(!OLD_SITE_COUNT_RE.test(MODULE_SRC), `threads_draft.mjs 에 고정 사이트 수 문구: ${MODULE_SRC.match(OLD_SITE_COUNT_RE)}`);
  assert.ok(!/DEFAULT_SITE_COUNT|DEFAULT_SHOPPING_SITE_COUNT/.test(MODULE_SRC), '고정 사이트 수 상수 없음');
  // 24곳 피드로 만들어도 본문·첫 댓글에 24곳/22곳 이 나오지 않는다
  const res = buildPost(morningFeed('해리포터'), { slot: 'morning', now: DAY_ROT0 });
  assert.ok(!res.text.includes('24곳') && !res.reply.includes('24곳'));
});

/* ────────────────────── 저녁 오늘의쇼핑 (v4.8) ────────────────────── */

const SHOPPING_COLS = ['id', 'site', 'brand', 'name', 'price', 'orig', 'disc', 'img', 'url', 'cat', 'cross', 'pct', 'score', 'hot', 'bundle', 'rd'];
const SHOPPING_SITES = [
  { id: 'musinsa', name: '무신사', group: '패션', ok: true },
  { id: '29cm', name: '29CM', group: '패션', ok: true },
  { id: 'wconcept', name: 'W컨셉', group: '패션', ok: true },
  { id: 'kolonmall', name: '코오롱몰', group: '패션', ok: true },
  { id: 'folderstyle', name: '폴더', group: '패션', ok: true },
  { id: 'musinsa_beauty', name: '무신사 뷰티', group: '뷰티', ok: true },
  { id: 'zigzag', name: '지그재그', group: '패션', ok: true, stale: true, carried: true },
  { id: 'cjonstyle', name: 'CJ온스타일', group: '종합', ok: true },
];

/** 실제 oneulshopping feed 스키마(products=배열 row + cols, site=sites 인덱스) 그대로 만든 픽스처 */
function makeShoppingFeed(rows, { sites = SHOPPING_SITES, sitesTotal = 22, generatedAt = '2026-12-28T11:07:28+09:00' } = {}) {
  const products = rows.map((r, i) => {
    if (Array.isArray(r)) return r;
    const o = { id: `P${i}`, site: 0, brand: '', name: '', price: 10000, orig: null, disc: null, img: '', url: '', cat: '', cross: 1, pct: 0.9, score: 80, hot: 1, bundle: 0, rd: 0, ...r };
    return SHOPPING_COLS.map((c) => (o[c] === undefined ? null : o[c]));
  });
  return {
    app: '오늘의쇼핑',
    version: '1.5.1',
    generatedAt,
    totals: { products: products.length, sitesTotal, sitesOk: sites.length, sitesFail: 0, sample: 0 },
    sites,
    products,
    cols: SHOPPING_COLS,
  };
}

function sampleShopFeed() {
  return makeShoppingFeed([
    { id: 'S1', site: 1, brand: '지지피엑스', name: '러블리 *부클* 반팔 니트 가디건 (GQDCK009D)', price: 24900, orig: 109000, disc: 77, score: 93.9, cat: 'knit' },
    { id: 'S2', site: 4, brand: '', name: '크록스 클래식 플랫폼 퍼즈 라인드 클로그 [CRS212854/0118127]', price: 49000, orig: 94900, disc: 48, score: 92.9, cat: 'shoes' },
    { id: 'S3', site: 4, brand: '크록스', name: '크록스 클래식 클로그 토들러', price: 19000, score: 88.9, cat: 'shoes' },
    { id: 'S4', site: 3, brand: '비르반테', name: '캐시미어 터치 하이넥 니트', price: 45410, orig: 90820, disc: 50, score: 88.9, cat: 'knit' },
    { id: 'S5', site: 2, brand: '프론트로우', name: '[Premium] Cashmere V-neck Knit Pullover_4color', price: 67276, score: 87, cat: 'knit' },
    { id: 'S6', site: 5, brand: '클레어스', name: '[카밍크림20g 증정]블루 진정 시트 마스크 30매', price: 29900, score: 87, cat: 'beauty' },
    { id: 'S7', site: 0, brand: '노스페이스', name: '남성 다운 자켓', price: 199000, score: 86, cat: 'outer' },
    { id: 'S8', site: 6, brand: '리얼코코', name: '시오 니트 (라운드넥)', price: 11840, score: 99, cat: 'knit' },
  ]);
}

test('v4.8 오늘의쇼핑: 실제 스키마(cols+row·site 인덱스)를 풀고 본문 3개+첫 댓글 2개, 다양한 몰·브랜드', () => {
  const feed = sampleShopFeed();
  const decoded = decodeShoppingProducts(feed);
  assert.equal(decoded.length, 8);
  assert.equal(decoded[0].mall, '29CM');
  assert.equal(decoded[0].name, '러블리 *부클* 반팔 니트 가디건 (GQDCK009D)');
  assert.equal(decoded[0].price, 24900);
  assert.equal(decoded[0].orig, 109000);
  assert.equal(decoded[0].disc, 77);
  assert.equal(decoded[0].rankDelta, 0);
  assert.equal(decoded[7].siteStale, true);

  const res = buildShoppingPost(feed, { now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.equal(res.kind, 'shopping');
  assert.equal(res.slot, 'evening');
  assert.equal(res.meta.rotation, 0);
  const lines = res.text.split('\n');
  assert.equal(lines[0], '🛒 오늘 저녁 제일 많이 담긴 상품이에요');
  assert.equal(lines[1], '');
  assert.equal(lines[2], '1. 러블리 부클 반팔 니트 가디건 (29CM · 24,900원 · 77%↓)');
  assert.equal(lines[3], '2. 크록스 클래식 플랫폼 퍼즈 라인드 클로그 (폴더 · 49,000원 · 48%↓)');
  assert.equal(lines[4], '3. 캐시미어 터치 하이넥 니트 (코오롱몰 · 45,410원 · 50%↓)');
  assert.equal(lines[5], '');
  assert.equal(lines[6], EVENING_QUESTIONS[0]);
  assert.equal(lines[7], SUBTLE_REPLY_LINE);
  assert.equal(lines.length, 8);

  assertCleanMain(res.text, { emojiMax: 1 });
  assert.ok(!/곳|쇼핑몰|TOP/.test(lines[0]), '훅에 사이트 수·쇼핑몰 문구 없음');
  assert.ok(!/22곳|24곳/.test(res.text), '고정 사이트 수 문구 없음');
  assert.equal(res.meta.charCount, threadsLen(res.text));

  // 다양성: 본문 3개 = 서로 다른 쇼핑몰 3곳, 같은 몰 반복 없음, 묽은 몰(지그재그 stale) 1차 제외
  assert.deepEqual(res.meta.products.map((p) => p.id), ['S1', 'S2', 'S4']);
  assert.deepEqual(res.meta.replyProducts.map((p) => p.id), ['S5', 'S6']);
  const malls = res.meta.products.map((p) => p.mall);
  assert.equal(new Set(malls).size, 3, `몰이 겹침: ${malls.join(',')}`);
  assert.ok(!malls.includes('지그재그'), 'stale 몰은 1차에서 빠진다');
  assert.ok(!res.meta.products.some((p) => p.id === 'S3'), '같은 몰(폴더) 상품 반복 없음');
  const brands = res.meta.products.map((p) => p.brand).filter(Boolean);
  assert.equal(new Set(brands).size, brands.length, '본문 브랜드 중복 없음');

  // 첫 댓글: 4·5위 + 통합 앱 설치 링크(links.html) 한 줄
  assertCleanReply(res.reply);
  const rl = res.reply.split('\n');
  assert.ok(rl[0].startsWith('4. '), rl[0]);
  assert.ok(rl[1].startsWith('5. '), rl[1]);
  assert.ok(rl[0].includes('(W컨셉 · 67,276원)'), rl[0]);
  assert.equal(rl[rl.length - 1], APP_DOWNLOAD_LINE);
  assert.equal(rl.length, 4, '첫 댓글은 통합 앱 링크 한 줄로 끝난다(더 보기 줄 없음)');
  assert.equal(res.meta.replyCharCount, threadsLen(res.reply));
});

test('v4.8 오늘의쇼핑: 할인 표시는 orig>price 이고 할인율 1~95% 일 때만', () => {
  assert.equal(discountPct({ price: 24900, orig: 109000, disc: 77 }), 77);
  assert.equal(discountPct({ price: 10000, orig: 20000 }), 50);            // disc 없으면 orig/price 로 계산
  assert.equal(discountPct({ price: 10000, orig: 10000, disc: 50 }), 0);   // orig > price 아님
  assert.equal(discountPct({ price: 10000, orig: 9000, disc: 50 }), 0);    // 정가가 더 싸면 표시 안 함
  assert.equal(discountPct({ price: 10000, orig: null, disc: 50 }), 0);    // 정가 없음
  assert.equal(discountPct({ price: 10000, orig: 20000, disc: 96 }), 0);   // 95% 초과 → 표시 안 함
  assert.equal(discountPct({ price: 1000, orig: 100000 }), 0);             // 계산값 99% → 표시 안 함
  assert.equal(discountPct({ price: 10000, orig: 10100 }), 1);             // 1% 는 표시

  assert.equal(shoppingItemLine({ mall: '몰', name: '상품', price: 10000, orig: 20000 }, 1), '1. 상품 (몰 · 10,000원 · 50%↓)');
  assert.equal(shoppingItemLine({ mall: '몰', name: '상품', price: 10000, orig: 10000, disc: 40 }, 2), '2. 상품 (몰 · 10,000원)');
  assert.equal(shoppingItemLine({ mall: '몰', name: '상품', price: 10000, orig: 20000, disc: 96 }, 3), '3. 상품 (몰 · 10,000원)');
  assert.equal(shoppingItemLine({ mall: '몰', name: '상품', price: 10000 }, 4), '4. 상품 (몰 · 10,000원)');

  // 피드에서도 할인 없는 상품 줄에는 `%↓` 가 붙지 않는다 (S5·S6·S7 은 orig 없음)
  const res = buildShoppingPost(sampleShopFeed(), { now: DAY_ROT0 });
  const s5line = res.reply.split('\n').find((l) => l.startsWith('4. '));
  assert.ok(s5line && !s5line.includes('%↓'), s5line);
});

test('v4.8 오늘의쇼핑 로테이션: 날짜 % 3 으로 훅·질문이 바뀐다 (사이트 수 문구 없음)', () => {
  const feed = sampleShopFeed();
  const r0 = buildShoppingPost(feed, { now: DAY_ROT0 });
  const r1 = buildShoppingPost(feed, { now: DAY_ROT1 });
  const r2 = buildShoppingPost(feed, { now: DAY_ROT2 });
  assert.deepEqual([r0.meta.rotation, r1.meta.rotation, r2.meta.rotation], [0, 1, 2]);
  assert.equal(r0.text.split('\n')[0], '🛒 오늘 저녁 제일 많이 담긴 상품이에요');
  assert.equal(r1.text.split('\n')[0], '🛒 지금 제일 잘 팔리는 인기 상품 3개네요 ㅋㅋ');
  assert.equal(r2.text.split('\n')[0], '🛒 오늘 장바구니에 제일 많이 담긴 것들이에요');
  for (const [i, r] of [r0, r1, r2].entries()) {
    const lines = r.text.split('\n');
    assert.equal(lines[lines.length - 2], EVENING_QUESTIONS[i]);
    assert.equal(lines[lines.length - 1], SUBTLE_REPLY_LINE);
    assertCleanMain(r.text, { emojiMax: 1 });
    assert.ok(!OLD_SITE_COUNT_RE.test(r.text) && !OLD_SITE_COUNT_RE.test(r.reply));
  }
  assert.equal(buildShoppingPost(feed, { now: DAY_ROT2 }).text, r2.text, '결정적');
});

test('v4.8 오늘의쇼핑: 민감어·빈/깨진 제목·가격/몰 없음·중복 제목은 빼고 마크다운을 정제한다', () => {
  assert.equal(cleanProductName('[A](https://x.test) *별* _표_ #태그 `코드` >인용!'), 'A 별 표 태그 코드 〉인용');
  assert.equal(fmtPrice(24900), '24,900원');
  assert.equal(fmtPrice(0), '');
  assert.equal(fmtPrice(null), '');
  const feed = makeShoppingFeed([
    { id: 'X1', site: 0, name: '베리섹시 니치향수', price: 30000, score: 99 },
    { id: 'X2', site: 1, name: '   ', price: 10000, score: 98 },
    { id: 'X3', site: 2, name: '-', price: 10000, score: 97 },
    { id: 'X4', site: 3, name: '가격 없는 상품', price: 0, score: 96 },
    { id: 'X5', site: 99, name: '몰 없는 상품', price: 10000, score: 95 },
    { id: 'X6', site: 4, name: '*특가* _진짜_ #해시태그 `코드` >인용 상품!', price: 12345, score: 90 },
    { id: 'X7', site: 5, name: '*특가* _진짜_ #해시태그 `코드` >인용 상품!', price: 12345, score: 89 },
    { id: 'X8', site: 0, name: '무선 청소기', price: 159000, score: 80 },
  ]);
  const d = decodeShoppingProducts(feed);
  assert.ok(isExcludedProduct(d[0]) && isExcludedProduct(d[1]) && isExcludedProduct(d[2]) && isExcludedProduct(d[3]) && isExcludedProduct(d[4]));
  assert.ok(!isExcludedProduct(d[5]));
  const res = buildShoppingPost(feed, { now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.deepEqual([...res.meta.products, ...res.meta.replyProducts].map((p) => p.id), ['X6', 'X8']);
  assert.ok(!/베리섹시|가격 없는|몰 없는/.test(res.text));
  assert.ok(!/[*_`>#]/.test(res.text));
  assert.ok(res.text.includes('특가 진짜 해시태그 코드 〉인용 상품'));
  assert.ok(res.text.includes('12,345원'));
  assert.ok(res.text.includes('159,000원'));
  assertCleanMain(res.text);
});

test('v4.8 오늘의쇼핑: 상품명이 아주 길어도 500자 이하·본문 3개+첫 댓글 2개 유지', () => {
  const longNameOf = (i) => Array.from({ length: 60 }, (_, k) => String.fromCodePoint(0xac00 + ((i * 137 + k * 7) % 10000))).join('');
  const rows = Array.from({ length: 7 }, (_, i) => ({ id: `L${i}`, site: i % 7, brand: `브${i}`, name: `${longNameOf(i)} 상품${i}`, price: 10000 + i * 1000, orig: 40000 + i * 1000, score: 100 - i }));
  const res = buildShoppingPost(makeShoppingFeed(rows), { now: DAY_ROT0 });
  assert.equal(res.ok, true);
  assert.equal(res.meta.products.length, 3, '본문 3개');
  assert.equal(res.meta.replyProducts.length, 2, '첫 댓글 2개');
  assert.ok(threadsLen(res.text) <= MAX_CHARS, `${threadsLen(res.text)}자`);
  assert.ok(threadsLen(res.reply) <= MAX_CHARS, `${threadsLen(res.reply)}자`);
  assertCleanMain(res.text);
  assert.ok(!res.text.includes('……'));
  assert.ok(res.reply.includes(LINKS_HUB_URL));
});

test('v4.8 오늘의쇼핑: 빈 feed·유효 상품 없음은 예외 없이 ok:false', () => {
  for (const feed of [null, undefined, {}, { products: [] }, { products: null }, { products: [{ name: '', price: 0 }] }]) {
    let res;
    assert.doesNotThrow(() => { res = buildShoppingPost(feed, {}); });
    assert.equal(res.ok, false);
    assert.equal(res.text, '');
    assert.equal(res.reply, '');
    assert.ok(res.reason);
    assert.equal(res.meta.charCount, 0);
  }
  // pickShoppingProducts 직접: 중복 제목은 한 번만
  const dupFeed = makeShoppingFeed([
    { id: 'D1', site: 0, name: '같은 상품 이름', price: 1000, score: 90 },
    { id: 'D2', site: 1, name: '같은 상품 이름', price: 1000, score: 89 },
    { id: 'D3', site: 2, name: '다른 상품', price: 2000, score: 80 },
  ]);
  assert.deepEqual(pickShoppingProducts(dupFeed, 5).map((p) => p.id), ['D1', 'D3']);
});

test('v4.8 fetchShoppingFeed: products 배열 검증, HTTP·형식·네트워크 오류는 throw', async () => {
  const seen = [];
  const okFetch = async (url) => { seen.push(url); return { ok: true, status: 200, json: async () => sampleShopFeed() }; };
  const feed = await fetchShoppingFeed(DEFAULT_SHOPPING_FEED_URL, { fetchImpl: okFetch });
  assert.equal(seen[0], DEFAULT_SHOPPING_FEED_URL);
  assert.equal(feed.products.length, 8);
  await assert.rejects(fetchShoppingFeed('https://x.test/s.json', { fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }) }), /HTTP 503/);
  await assert.rejects(fetchShoppingFeed('https://x.test/s.json', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ items: [] }) }) }), /쇼핑 feed 형식/);
  await assert.rejects(fetchShoppingFeed('https://x.test/s.json', { fetchImpl: async () => { throw new Error('offline'); } }), /offline/);
  await assert.rejects(fetchShoppingFeed('https://x.test/s.json', { fetchImpl: null }), /fetch를 쓸 수 없습니다/);
});

/* ────────────────────── feed 읽기 ────────────────────── */

function makeFeed(title, updatedAt = '2026-12-28T00:46:05.227Z') {
  return {
    meta: { sites: Array.from({ length: 24 }, (_, i) => ({ id: `s${i}` })), updatedAt },
    items: [{ id: 'r1', site: 's0', short: '원격', title, comments: 100, views: 2000 }],
  };
}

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

/* ────────────────────── 발행 가드 & Graph API ────────────────────── */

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

test('publishThread: 가드가 켜지면 Graph API 3단계(컨테이너 생성 → 상태 폴링 → 게시)를 호출한다 (reply_to_id 없음)', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishThread('오늘의탑 테스트 글', { env, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'p1');
  assert.equal(res.replyToId, null);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, `${GRAPH_BASE}/12345/threads`);
  assert.ok(calls[1].url.startsWith(`${GRAPH_BASE}/c1?fields=status,error_message&access_token=tok_test`));
  assert.equal(calls[1].init.method, 'GET');
  assert.equal(calls[2].url, `${GRAPH_BASE}/12345/threads_publish`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[2].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok_test');
  assert.match(calls[0].init.body, /media_type=TEXT/);
  assert.match(calls[0].init.body, /access_token=tok_test/);
  assert.ok(!/reply_to_id=/.test(calls[0].init.body), '본문에는 reply_to_id 가 없다');
  assert.match(calls[2].init.body, /creation_id=c1/);
  assert.match(calls[2].init.body, /access_token=tok_test/);

  // 생성 실패 응답은 ok:false로 돌려준다 (폴링·게시 호출 없음)
  let failCalls = 0;
  const fail = await publishThread('글', { env, sleep: async () => {}, fetchImpl: async () => { failCalls++; return { ok: false, status: 400, json: async () => ({ error: { message: 'bad' } }) }; } });
  assert.equal(fail.ok, false);
  assert.equal(fail.step, 'create');
  assert.equal(fail.error, 'bad');
  assert.equal(failCalls, 1);
});

test('publishReply: reply_to_id 를 붙여 같은 3단계로 첫 댓글을 발행한다 (가드·빈 부모 id 도 안전)', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c9' }) };
    if (url.includes('/c9?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p9' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishReply('4. 테스트\n5. 댓글', 'parent-77', { env, fetchImpl, sleep: async () => {} });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'p9');
  assert.equal(res.replyToId, 'parent-77');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, `${GRAPH_BASE}/12345/threads`);
  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(body.get('reply_to_id'), 'parent-77');
  assert.equal(body.get('media_type'), 'TEXT');
  assert.equal(body.get('text'), '4. 테스트\n5. 댓글');
  assert.equal(body.get('access_token'), 'tok_test');
  assert.equal(calls[2].url, `${GRAPH_BASE}/12345/threads_publish`);

  // 가드 OFF → fetch 0회
  let n = 0;
  const off = await publishReply('x', 'p', { env: {}, fetchImpl: async () => { n++; return { ok: true, json: async () => ({ id: 'x' }) }; } });
  assert.equal(off.skipped, true);
  assert.equal(n, 0);
  // 부모 글 id 없음 → skipped
  const noParent = await publishReply('x', '  ', { env, fetchImpl });
  assert.equal(noParent.skipped, true);
  // 500자 초과 → skipped (이모지 4바이트 기준)
  const tooLong = await publishReply('🛒'.repeat(126), 'p', { env, fetchImpl });
  assert.equal(tooLong.skipped, true);
  assert.equal(calls.length, 3, 'skipped 호출은 fetch 를 타지 않는다');
});

test('v4.7.1 publishThread: 컨테이너 준비를 폴링(404·IN_PROGRESS → 3초 간격)한 뒤 게시한다', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const sleeps = [];
  const calls = [];
  const getAnswers = [
    { ok: false, status: 404, json: async () => ({ error: { message: 'The requested resource does not exist' } }) },
    { ok: true, status: 200, json: async () => ({ status: 'IN_PROGRESS' }) },
    { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) },
  ];
  let getIdx = 0;
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.includes('/c1?fields=status,error_message')) return getAnswers[getIdx++];
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishThread('오늘의쇼핑 테스트 글', { env, fetchImpl, sleep: async (ms) => sleeps.push(ms) });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'p1');
  assert.equal(res.waitedPolls, 3);
  assert.equal(getIdx, 3);
  assert.deepEqual(sleeps, [CONTAINER_POLL_INTERVAL_MS, CONTAINER_POLL_INTERVAL_MS]);
  assert.equal(calls.filter((c) => c.url.endsWith('/threads_publish')).length, 1);
});

test('v4.7.1 publishThread: 게시가 일시 오류(resource does not exist·IN_PROGRESS)면 3초 백오프로 최대 3회 재시도', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const sleeps = [];
  const pubBodies = [];
  let pubIdx = 0;
  const fetchImpl = async (url, init) => {
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) {
      pubBodies.push(init.body);
      pubIdx++;
      if (pubIdx === 1) return { ok: false, status: 404, json: async () => ({ error: { message: 'The requested resource does not exist' } }) };
      if (pubIdx === 2) return { ok: false, status: 400, json: async () => ({ error: { message: 'Media not ready', code: 'IN_PROGRESS' } }) };
      return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishThread('글', { env, fetchImpl, sleep: async (ms) => sleeps.push(ms) });
  assert.equal(res.ok, true);
  assert.equal(res.id, 'p1');
  assert.equal(res.attempts, 3);
  assert.equal(pubIdx, 3);
  assert.deepEqual(sleeps, [PUBLISH_RETRY_BACKOFF_MS, PUBLISH_RETRY_BACKOFF_MS]);
  for (const b of pubBodies) {
    assert.match(b, /creation_id=c1/);
    assert.match(b, /access_token=tok_test/);
  }
});

test('v4.7.1 publishThread: 컨테이너 ERROR는 게시하지 않고 중단 / 비일시 오류는 재시도 없음 / 상수값', async () => {
  assert.equal(CONTAINER_POLL_ATTEMPTS, 5);
  assert.equal(CONTAINER_POLL_INTERVAL_MS, 3000);
  assert.equal(PUBLISH_RETRY_ATTEMPTS, 3);
  assert.equal(PUBLISH_RETRY_BACKOFF_MS, 3000);
  assert.equal(isTransientPublishError(404, 'The requested resource does not exist'), true);
  assert.equal(isTransientPublishError(400, 'Media not ready', 'IN_PROGRESS'), true);
  assert.equal(isTransientPublishError(400, 'Invalid OAuth access token'), false);

  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok_test' };
  const sleeps = [];
  let publishCalls = 0;
  const errFetch = async (url) => {
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'ERROR', error_message: 'media creation failed' }) };
    if (url.endsWith('/threads_publish')) { publishCalls++; return { ok: true, status: 200, json: async () => ({ id: 'p1' }) }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const fatal = await publishThread('글', { env, fetchImpl: errFetch, sleep: async (ms) => sleeps.push(ms) });
  assert.equal(fatal.ok, false);
  assert.equal(fatal.step, 'container');
  assert.equal(fatal.error, 'media creation failed');
  assert.equal(publishCalls, 0);
  assert.deepEqual(sleeps, []);

  let pubs = 0;
  const nonTransient = async (url) => {
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
    if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) { pubs++; return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid OAuth access token' } }) }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const res = await publishThread('글', { env, fetchImpl: nonTransient, sleep: async (ms) => sleeps.push(ms) });
  assert.equal(res.ok, false);
  assert.equal(res.step, 'publish');
  assert.equal(res.attempts, 1);
  assert.equal(pubs, 1);
  assert.deepEqual(sleeps, []);
});

/* ────────────────────── CLI · main ────────────────────── */

test('parseArgs: 슬롯·드라이런·쇼핑 feed 옵션 해석', () => {
  assert.deepEqual(parseArgs([]), { slot: null, dryRun: true, out: null, feed: null, feedUrl: null, shoppingFeedUrl: null, force: false, noImage: false, help: false });
  assert.equal(parseArgs(['--force']).force, true);
  assert.equal(parseArgs(['--force=true']).force, true);
  assert.equal(parseArgs(['--force=false']).force, false);
  assert.equal(parseArgs(['--no-image']).noImage, true);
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
  assert.equal(parseArgs([`--shopping-feed-url=${DEFAULT_SHOPPING_FEED_URL}`]).shoppingFeedUrl, DEFAULT_SHOPPING_FEED_URL);
  assert.equal(parseArgs(['--shopping-feed-url', 'https://x.test/shop.json']).shoppingFeedUrl, 'https://x.test/shop.json');
});

function splitSample(raw) {
  const idx = raw.indexOf('\n\n--- 첫 댓글 ---\n');
  if (idx < 0) return { main: raw.trimEnd(), reply: '' };
  return { main: raw.slice(0, idx), reply: raw.slice(idx + '\n\n--- 첫 댓글 ---\n'.length).trimEnd() };
}

test('main: 기본 드라이런 — [본문]·[첫 댓글] 미리보기 출력 + 샘플 파일 저장, 환경변수 없어도 종료코드 0, fetch 호출 0', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'sample.txt');
    const logs = [];
    let fetchCalls = 0;
    const code = await main(['--slot', 'morning', `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T01:30:00Z'), // 로컬 feed(00:46Z) 기준 44분 → 신선
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl: async () => { fetchCalls++; return { ok: true, status: 200, json: async () => ({ id: 'x' }) }; },
    });
    assert.equal(code, 0);
    assert.equal(fetchCalls, 0, '아침 + 신선한 로컬 feed → 네트워크 호출 0');
    assert.ok(existsSync(outPath), '샘플 파일 저장');
    const raw = readFileSync(outPath, 'utf8');
    const { main: mainPart, reply: replyPart } = splitSample(raw);
    assertCleanMain(mainPart);
    assertCleanReply(replyPart);
    // 콘솔 미리보기: [본문] · [첫 댓글] 라벨이 둘 다 보인다
    const joined = logs.join('\n');
    assert.ok(logs.includes('[본문]'), '[본문] 라벨');
    assert.ok(logs.includes('[첫 댓글]'), '[첫 댓글] 라벨');
    assert.ok(joined.includes(mainPart.split('\n')[0]), '본문 첫 줄 출력');
    assert.ok(joined.includes(replyPart.split('\n')[0]), '첫 댓글 첫 줄 출력');
    assert.ok(joined.includes('/500자'), '글자 수 로그');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('main: --dry-run=false 라도 환경변수가 없으면 드라이런 종료(코드 0), 다 있으면 본문 → 첫 댓글 발행 호출', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'sample.txt');
    const envOff = { ENABLE_THREADS_PUBLISH: 'false', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
    const calls = [];
    const fakeFetch = async (url, init = {}) => {
      calls.push({ url, body: init.body || '' });
      if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
      if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
      if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
      return { ok: false, status: 404, json: async () => ({}) };
    };
    const quiet = { stdout: () => {}, stderr: () => {}, fetchImpl: fakeFetch, sleep: async () => {}, now: () => new Date('2026-12-28T01:30:00Z'), feedStore: null, attachImage: null };
    const publishCalls = () => calls.filter((c) => String(c.url).endsWith('/threads_publish')).length;

    assert.equal(await main(['--slot=morning', '--dry-run=false', `--out=${outPath}`], envOff, quiet), 0);
    assert.equal(publishCalls(), 0, '스위치 OFF면 발행하지 않음');
    assert.ok(existsSync(outPath));

    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '1', THREADS_ACCESS_TOKEN: 't' };
    assert.equal(await main(['--slot=morning', '--dry-run=false', `--out=${outPath}`], envOn, quiet), 0);
    assert.equal(publishCalls(), 2, '본문 1회 + 첫 댓글 1회');
    assert.equal(calls.length, 6, '본문 3단계 + 첫 댓글 3단계');
    assert.match(calls[0].body, /media_type=TEXT/);
    assert.ok(!/reply_to_id=/.test(calls[0].body), '본문 컨테이너에는 reply_to_id 없음');
    assert.match(calls[3].body, /reply_to_id=p1/, '첫 댓글 컨테이너는 본문 id 를 부모로 쓴다');

    // 기본값(--dry-run 생략)은 환경변수가 다 있어도 발행하지 않는다
    calls.length = 0;
    assert.equal(await main(['--slot=morning', `--out=${outPath}`], envOn, quiet), 0);
    assert.equal(calls.length, 0, '드라이런 기본값');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.8 main: 첫 댓글 권한 오류(reply_to_id 실패)여도 본문 발행 성공·경고 로그·종료코드 0', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const outPath = path.join(dir, 'replyfail.txt');
    const logs = [];
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    let replyCreateCalls = 0;
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push({ url, body: init.body || '' });
      if (url.endsWith('/threads')) {
        if (/reply_to_id=/.test(init.body || '')) {
          replyCreateCalls++;
          return { ok: false, status: 403, json: async () => ({ error: { message: 'Insufficient permission: threads_manage_replies', code: 10 } }) };
        }
        return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
      }
      if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
      if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
      return { ok: false, status: 404, json: async () => ({}) };
    };
    const code = await main(['--slot=morning', '--dry-run=false', `--out=${outPath}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
      sleep: async () => {},
      feedStore: null,
      attachImage: null,
    });
    assert.equal(code, 0, '첫 댓글 실패여도 종료코드 0');
    assert.equal(replyCreateCalls, 1, '첫 댓글 생성은 시도한다');
    assert.equal(calls.filter((c) => c.url.endsWith('/threads_publish')).length, 1, '본문 게시만 1회');
    const joined = logs.join('\n');
    assert.ok(joined.includes('발행 완료: Threads post id p1'), '본문 발행 성공 로그');
    assert.ok(joined.includes('[threads_draft] 첫 댓글 생략(권한 확인 필요): Insufficient permission: threads_manage_replies'), joined);
    assert.ok(!joined.includes('발행 실패'), '본문 발행 실패 로그 없음');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.8 main: 첫 댓글 발행 성공 로그 + 본문 발행 실패는 종료코드 1 (첫 댓글 시도 안 함)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    // 성공
    const logs = [];
    const fetchOk = async (url) => {
      if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c1' }) };
      if (url.includes('/c1?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
      if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
      return { ok: false, status: 404, json: async () => ({}) };
    };
    const code = await main(['--slot=morning', '--dry-run=false', `--out=${path.join(dir, 'ok.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl: fetchOk,
      sleep: async () => {},
      feedStore: null,
      attachImage: null,
    });
    assert.equal(code, 0);
    const joined = logs.join('\n');
    assert.ok(joined.includes('발행 완료: Threads post id p1'));
    assert.ok(joined.includes('첫 댓글 발행 완료: Threads post id p1 (reply_to_id=p1)'), joined);

    // 본문 발행 실패 → 종료코드 1, 첫 댓글 시도 없음
    const logs2 = [];
    let replyTried = 0;
    const fetchFail = async (url, init = {}) => {
      if (url.endsWith('/threads')) {
        if (/reply_to_id=/.test(init.body || '')) replyTried++;
        return { ok: false, status: 400, json: async () => ({ error: { message: 'invalid text' } }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };
    const code2 = await main(['--slot=morning', '--dry-run=false', `--out=${path.join(dir, 'fail.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs2.push(String(s)),
      stderr: (s) => logs2.push(String(s)),
      fetchImpl: fetchFail,
      sleep: async () => {},
      feedStore: null,
      attachImage: null,
    });
    assert.equal(code2, 1);
    assert.equal(replyTried, 0, '본문이 실패하면 첫 댓글은 시도하지 않는다');
    assert.ok(logs2.join('\n').includes('발행 실패(create): invalid text'));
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
    const code = await main(['--slot=morning', `--feed=${feedPath}`, `--out=${path.join(dir, 'x.txt')}`], {}, { stdout: (s) => logs.push(s), stderr: (s) => logs.push(s) });
    assert.equal(code, 0);
    assert.ok(logs.join('\n').includes('초안 없음'));
    const code2 = await main(['--slot=morning', `--feed=${path.join(dir, 'missing.json')}`], {}, { stdout: () => {}, stderr: () => {} });
    assert.equal(code2, 0);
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
    assert.ok(saved.includes(LINKS_HUB_URL));
    assert.ok(saved.startsWith('오늘 아침 제일 뜨거웠던 글 1개예요\n\n1. '), saved.split('\n')[0]);
    assert.ok(!OLD_SITE_COUNT_RE.test(saved));
    const { main: mainPart, reply: replyPart } = splitSample(saved);
    assertCleanMain(mainPart);
    assertCleanReply(replyPart);
    assert.ok(logs.some((l) => l.includes('원격 feed 브랜치')));
    assert.ok(logs.includes('[본문]') && logs.includes('[첫 댓글]'));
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
    const code = await main(['--slot=morning', '--feed-url=https://x.test/feed.json', `--feed=${localPath}`, `--out=${outPath}`], {}, {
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
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
    });
    assert.equal(code, 0);
    assert.equal(calls, 0, '토큰이 없으면 네트워크 호출 0');
    assert.ok(existsSync(outPath));
    assert.ok(logs.some((l) => l.includes('발행 스위치 OFF')));
    const { main: mainPart } = splitSample(readFileSync(outPath, 'utf8'));
    assertCleanMain(mainPart);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.8 main: 저녁 슬롯은 기본 쇼핑 feed URL 을 읽어 오늘의쇼핑 글을 만들고, 오늘의탑 feed 는 부르지 않는다', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-shop-'));
  try {
    const outPath = path.join(dir, 'shop.txt');
    const logs = [];
    const shopFeed = sampleShopFeed();
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url === DEFAULT_SHOPPING_FEED_URL) return { ok: true, status: 200, json: async () => shopFeed };
      return { ok: false, status: 500, json: async () => ({}) };
    };
    const code = await main(['--slot=evening', `--feed-url=${DEFAULT_FEED_URL}`, `--out=${outPath}`], {}, {
      now: () => new Date('2026-12-28T10:30:00Z'), // KST 19:30 · 연중 362일 → rot 2
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl,
    });
    assert.equal(code, 0);
    assert.deepEqual(calls, [DEFAULT_SHOPPING_FEED_URL]);
    const raw = readFileSync(outPath, 'utf8');
    const { main: mainPart, reply: replyPart } = splitSample(raw);
    assert.ok(mainPart.startsWith('🛒 오늘 장바구니에 제일 많이 담긴 것들이에요\n\n1. '), mainPart.split('\n')[0]);
    assertCleanMain(mainPart);
    assertCleanReply(replyPart);
    assert.ok(logs.some((l) => l.includes('쇼핑 feed 출처') && l.includes(DEFAULT_SHOPPING_FEED_URL)));
    assert.ok(logs.some((l) => l.includes('slot=evening') && l.includes('상품 3개 + 첫 댓글 2개')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.8 main: 저녁 쇼핑 feed 실패·상품 없음 → 오늘의탑 피드 저녁 글로 폴백(코드 0)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-shop-'));
  try {
    for (const mode of ['http-fail', 'no-products']) {
      const outPath = path.join(dir, `${mode}.txt`);
      const logs = [];
      const calls = [];
      const topUrl = 'https://x.test/oneultop-feed.json';
      const shopUrl = 'https://x.test/shop-feed.json';
      const fetchImpl = async (url) => {
        calls.push(url);
        if (url === shopUrl) {
          if (mode === 'http-fail') return { ok: false, status: 503, json: async () => ({}) };
          return { ok: true, status: 200, json: async () => ({ sites: SHOPPING_SITES, products: [{ name: '', price: 0 }], cols: SHOPPING_COLS }) };
        }
        if (url === topUrl) return { ok: true, status: 200, json: async () => makeFeed('폴백 오늘의탑 저녁 인기글') };
        return { ok: false, status: 404, json: async () => ({}) };
      };
      const code = await main(['--slot=evening', `--feed-url=${topUrl}`, `--shopping-feed-url=${shopUrl}`, `--out=${outPath}`], {}, {
        now: () => new Date('2026-12-28T10:30:00Z'), // rot 2 · 저녁
        stdout: (s) => logs.push(String(s)),
        stderr: (s) => logs.push(String(s)),
        fetchImpl,
      });
      assert.equal(code, 0, mode);
      assert.deepEqual(calls, [shopUrl, topUrl], mode);
      const saved = readFileSync(outPath, 'utf8');
      const { main: mainPart, reply: replyPart } = splitSample(saved);
      assert.ok(mainPart.startsWith('오늘 저녁 제일 뜨거웠던 글 1개예요\n\n1. '), `${mode}: ${mainPart.split('\n')[0]}`);
      assert.ok(mainPart.includes('폴백 오늘의탑 저녁 인기글'));
      assertCleanMain(mainPart);
      assertCleanReply(replyPart);
      assert.ok(!OLD_SITE_COUNT_RE.test(saved));
      assert.ok(logs.some((l) => l.includes('폴백')), `${mode} 로그에 폴백 안내`);
      assert.ok(logs.some((l) => l.includes(mode === 'http-fail' ? '오늘의쇼핑 feed 실패' : '오늘의쇼핑 초안 없음')), mode);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ────────────────────── v4.9 상품코드 정제 · 카드 이미지 첨부 · 중복 발행 가드 ────────────────────── */

test('v4.9 stripProductCode: 괄호 대문자 모델/상품코드 제거, 용량·수량·옵션 표기는 그대로', () => {
  // 실제 Threads 캡처에서 나온 꼬리 코드
  assert.equal(cleanProductName('러블리 *부클* 반팔 니트 가디건 (GQDCK009D)'), '러블리 부클 반팔 니트 가디건');
  assert.equal(cleanProductName('크록스 클래식 플랫폼 퍼즈 라인드 클로그 [CRS212854/0118127]'), '크록스 클래식 플랫폼 퍼즈 라인드 클로그');
  assert.equal(cleanProductName('무선 청소기 (GQDCK1234)'), '무선 청소기');
  assert.equal(cleanProductName('가습기 [ABC123]'), '가습기');
  assert.equal(cleanProductName('니트 (GQDCK…)'), '니트');       // 괄호 안에서 잘린 코드
  assert.equal(cleanProductName('니트 (GQDCK...'), '니트');      // 닫히지 않은 채 잘린 꼬리
  assert.equal(cleanProductName('가디건 (A1B2C3) 라운드'), '가디건 라운드'); // 가운데 코드
  assert.equal(stripProductCode('패딩 [ABC123] 점퍼'), '패딩 점퍼');
  // 정상 용량·수량·옵션·프로모션 표기는 건드리지 않는다
  for (const [input, expected] of [
    ['비타민 (80ml 2개)', '비타민 (80ml 2개)'],
    ['단백질 (500g)', '단백질 (500g)'],
    ['세트 (6종 골라담기)', '세트 (6종 골라담기)'],
    ['니트 (2개입)', '니트 (2개입)'],
    ['크림 (50ML)', '크림 (50ML)'],
    ['음료 (300ML)', '음료 (300ML)'],
    ['[Premium] Cashmere V-neck Knit Pullover_4color', '[Premium] Cashmere V-neck Knit Pullover 4color'],
    ['[카밍크림20g 증정]블루 진정 시트 마스크 30매', '[카밍크림20g 증정]블루 진정 시트 마스크 30매'],
    ['신발 (FREE)', '신발 (FREE)'],
    ['캠핑 (2박 3일)', '캠핑 (2박 3일)'],
  ]) {
    assert.equal(cleanProductName(input), expected, input);
  }
  // 실제 피드 샘플: 코드가 사라져 24자 안에 들어오므로 잘림(…)도 사라진다
  const res = buildShoppingPost(sampleShopFeed(), { now: DAY_ROT0 });
  assert.ok(!/GQDCK|CRS212854/.test(res.text), res.text);
  assert.ok(res.text.includes('1. 러블리 부클 반팔 니트 가디건 (29CM · 24,900원 · 77%↓)'), res.text);
  assert.ok(res.text.includes('2. 크록스 클래식 플랫폼 퍼즈 라인드 클로그 (폴더 · 49,000원 · 48%↓)'), res.text);
});

test('v4.9 renderThreadsCardImage: 아침 피드 → 1080×1350 JPEG (canvas·Pretendard 있을 때)', async () => {
  const card = await import('./ig_card.mjs');
  const fontsDir = card.resolveFontsDir();
  if (!fontsDir) return; // 폰트 없는 오프라인 환경에선 건너뜀
  let jpg;
  try {
    ({ jpg } = await renderThreadsCardImage({ slot: 'morning', kind: 'top', feed: morningFeed('해리포터'), now: DAY_ROT0, fontsDir }));
  } catch (err) {
    if (/@napi-rs\/canvas|Cannot find package|Cannot find module/.test(String(err))) return;
    throw err;
  }
  assert.ok(Buffer.isBuffer(jpg) && jpg.length > 10000, `jpg ${jpg?.length}`);
  assert.equal(jpg[0], 0xFF); // JPEG SOI
  assert.equal(jpg[1], 0xD8);
  // 저녁 슬롯의 오늘의탑 폴백(kind='top')은 카드 모델이 없어 throw → 호출부가 TEXT 로 폴백
  await assert.rejects(renderThreadsCardImage({ slot: 'evening', kind: 'top', feed: morningFeed('해리포터'), now: DAY_ROT1, fontsDir }), /카드 모델/);
});

test('v4.9 publishThread: imageUrl 을 주면 media_type=IMAGE + image_url + text 로 컨테이너를 만든다', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) return { ok: true, status: 200, json: async () => ({ id: 'c7' }) };
    if (url.includes('/c7?fields=status,error_message')) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: 'p7' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const imgUrl = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1';
  const res = await publishThread('오늘의탑 이미지 글', { env, fetchImpl, sleep: async () => {}, imageUrl: imgUrl });
  assert.equal(res.ok, true);
  assert.equal(res.mediaType, 'IMAGE');
  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(body.get('media_type'), 'IMAGE');
  assert.equal(body.get('image_url'), imgUrl);
  assert.equal(body.get('text'), '오늘의탑 이미지 글');
  assert.equal(body.get('reply_to_id'), null);

  // http 이미지 URL 은 거부(skip, fetch 호출 없음)
  const bad = await publishThread('x', { env, fetchImpl, imageUrl: 'http://insecure/x.jpg' });
  assert.equal(bad.skipped, true);
  // 이미지 URL 없으면 기존 TEXT 그대로
  const txt = await publishThread('텍스트 글', { env, fetchImpl, sleep: async () => {} });
  assert.equal(txt.ok, true);
  assert.equal(txt.mediaType, 'TEXT');
  assert.equal(new URLSearchParams(calls[calls.length - 3].init.body).get('media_type'), 'TEXT');

  // threadsImageRelPath / threadsImageUrl: 인스타 경로(ig/morning.jpg)와 분리된 전용 경로
  assert.equal(threadsImageRelPath('morning'), 'ig/threads_morning.jpg');
  assert.equal(threadsImageRelPath('evening'), 'ig/threads_evening.jpg');
  assert.equal(threadsImageUrl('morning'), 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg');
  assert.notEqual(threadsImageRelPath('morning'), 'ig/morning.jpg');
});

test('v4.9 slotKeyOf · markSlot · isSlotPosted: KST 날짜+슬롯 키와 불변 갱신', () => {
  assert.equal(kstDateStamp(new Date('2025-12-31T15:00:00Z')), '2026-01-01'); // KST 자정
  assert.equal(kstDateStamp(new Date('2026-12-28T14:59:59Z')), '2026-12-28'); // KST 23:59:59
  assert.equal(slotKeyOf(new Date('2026-12-28T01:30:00Z'), 'morning'), '2026-12-28:morning');
  assert.equal(slotKeyOf(new Date('2026-12-27T15:30:00Z'), 'evening'), '2026-12-28:evening');
  assert.equal(isSlotPosted(null, '2026-12-28:morning'), false);
  assert.equal(isSlotPosted({}, '2026-12-28:morning'), false);
  const rec = markSlot(null, '2026-12-28:morning', { state: 'posting' });
  assert.equal(isSlotPosted(rec, '2026-12-28:morning'), true);
  assert.equal(isSlotPosted(rec, '2026-12-28:evening'), false);
  const rec2 = markSlot(rec, '2026-12-28:morning', { state: 'posted', postId: 'p1' });
  assert.equal(rec2.posted['2026-12-28:morning'].state, 'posted');
  assert.equal(rec2.posted['2026-12-28:morning'].postId, 'p1');
  assert.equal(rec.posted['2026-12-28:morning'].state, 'posting', '원본 불변');
});

/** 메모리 feed 저장소 (git 없이 가드·기록 테스트) */
function memoryFeedStore(initialRecord = null, opts = {}) {
  const state = { record: initialRecord, files: {}, writes: [], conflictsLeft: opts.conflicts ?? 0 };
  return {
    async readJson(rel) {
      if (rel !== POSTED_RECORD_PATH) return null;
      return state.record ? JSON.parse(JSON.stringify(state.record)) : null;
    },
    async writeJson(rel, obj) {
      state.writes.push({ rel, obj });
      if (state.conflictsLeft > 0) {
        state.conflictsLeft--;
        if (opts.applyOnConflict) state.record = JSON.parse(JSON.stringify(obj));
        return { ok: false, conflict: true };
      }
      state.record = JSON.parse(JSON.stringify(obj));
      return { ok: true };
    },
    async writeFile(rel, buf) { state.files[rel] = buf; return { ok: true }; },
    close() {},
    _state: state,
  };
}

test('v4.9 claimSlot: 처음이면 posting 선점, 기록 있으면 SKIP, force·동시 충돌 처리', async () => {
  const store = memoryFeedStore();
  const c1 = await claimSlot(store, '2026-12-28:morning', { slot: 'morning' }, { now: new Date('2026-12-28T01:30:00Z') });
  assert.equal(c1.proceed, true);
  assert.equal(c1.claimed, true);
  assert.equal(store._state.record.posted['2026-12-28:morning'].state, 'posting');
  // 같은 슬롯 다시 → SKIP
  const c2 = await claimSlot(store, '2026-12-28:morning', { slot: 'morning' });
  assert.equal(c2.proceed, false);
  assert.equal(c2.reason, 'already posted');
  // 다른 슬롯은 통과
  const c3 = await claimSlot(store, '2026-12-28:evening', { slot: 'evening' });
  assert.equal(c3.proceed, true);
  // force 는 기록이 있어도 통과
  const c4 = await claimSlot(store, '2026-12-28:morning', {}, { force: true });
  assert.equal(c4.proceed, true);
  // 동시 선점 충돌: writeJson conflict 후 다시 읽었을 때 키가 있으면 SKIP
  const conflictStore = memoryFeedStore(null, { conflicts: 1, applyOnConflict: true });
  const c5 = await claimSlot(conflictStore, '2026-12-28:morning', {});
  assert.equal(c5.proceed, false);
  assert.match(c5.reason, /concurrent/);
  // store 없으면 통과
  assert.equal((await claimSlot(null, 'k')).proceed, true);
  // recordPostedSlot: posted 로 마무리
  const rec = await recordPostedSlot(store, '2026-12-28:morning', { postId: 'p1', mediaType: 'IMAGE' });
  assert.equal(rec.ok, true);
  assert.equal(store._state.record.posted['2026-12-28:morning'].state, 'posted');
  assert.equal(store._state.record.posted['2026-12-28:morning'].postId, 'p1');
});

/** Graph API 가짜 fetch — 컨테이너 id 를 c1, c2… 게시 id 를 p1, p2… 로 돌려준다 */
function threadFetchMock({ imageFail = false, topicTagFail = false } = {}) {
  const calls = [];
  let n = 0;
  const fetchImpl = async (url, init = {}) => {
    const body = String(init.body || '');
    calls.push({ url, body });
    if (url.endsWith('/threads')) {
      if (topicTagFail && /topic_tag=/.test(body)) {
        return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid topic_tag: topic_tag is not allowed' } }) };
      }
      if (imageFail && /media_type=IMAGE/.test(body)) {
        return { ok: false, status: 400, json: async () => ({ error: { message: 'image download failed' } }) };
      }
      n++;
      return { ok: true, status: 200, json: async () => ({ id: `c${n}` }) };
    }
    if (/\/c\d+\?fields=status,error_message/.test(url)) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: `p${n}` }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { calls, fetchImpl };
}

test('v4.9 main: 이미지 첨부 발행 성공 + 기록(posted) 저장, 같은 슬롯 재실행은 [SKIP] already posted', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v49-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const store = memoryFeedStore();
    const { calls, fetchImpl } = threadFetchMock();
    const logs = [];
    let attachCalls = 0;
    const attach = async ({ store: s, slot }) => {
      attachCalls++;
      const w = await s.writeFile(threadsImageRelPath(slot), Buffer.from([0xFF, 0xD8, 0xFF]));
      assert.equal(w.ok, true);
      return { imageUrl: 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=123' };
    };
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'img.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: store, attachImage: attach,
    });
    assert.equal(code, 0);
    const first = new URLSearchParams(calls[0].body);
    assert.equal(first.get('media_type'), 'IMAGE');
    assert.equal(first.get('image_url'), 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=123');
    assert.ok(logs.join('\n').includes('발행 완료(이미지 첨부): Threads post id p1'));
    assert.ok(store._state.files['ig/threads_morning.jpg']?.length > 0, 'feed 브랜치 카드 업로드');
    const rec = store._state.record.posted['2026-12-28:morning'];
    assert.equal(rec.state, 'posted');
    assert.equal(rec.postId, 'p1');
    assert.equal(rec.replyId, 'p2');
    assert.equal(rec.mediaType, 'IMAGE');
    assert.equal(rec.imagePath, 'ig/threads_morning.jpg');

    // 같은 날짜+슬롯 재실행 → [SKIP] already posted, Graph API 호출 0, attach 도 시도 안 함
    const logs2 = [];
    const m2 = threadFetchMock();
    const code2 = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'img2.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:40:00Z'),
      stdout: (s) => logs2.push(String(s)), stderr: (s) => logs2.push(String(s)),
      fetchImpl: m2.fetchImpl, sleep: async () => {}, feedStore: store, attachImage: attach,
    });
    assert.equal(code2, 0);
    assert.equal(m2.calls.length, 0, '이미 발행한 슬롯은 API 호출 0');
    assert.equal(attachCalls, 1, 'SKIP 이면 카드도 다시 안 만든다');
    assert.ok(logs2.join('\n').includes('[SKIP] already posted: 2026-12-28:morning'), logs2.join('\n'));

    // --force=true → 가드 우회해서 다시 발행
    const logs3 = [];
    const m3 = threadFetchMock();
    const store2 = memoryFeedStore(null);
    const code3 = await main(['--slot=morning', '--dry-run=false', '--force=true', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'force.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:50:00Z'),
      stdout: (s) => logs3.push(String(s)), stderr: (s) => logs3.push(String(s)),
      fetchImpl: m3.fetchImpl, sleep: async () => {}, feedStore: memoryFeedStore(store._state.record), attachImage: attach,
    });
    assert.equal(code3, 0);
    assert.ok(m3.calls.some((c) => String(c.url).endsWith('/threads_publish')), 'force 는 다시 발행');
    assert.ok(logs3.join('\n').includes('--force → 중복 발행 가드 건너뜀'), logs3.join('\n'));
    void store2;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.9 main: IMAGE 컨테이너 실패 → TEXT 전용 자동 폴백 (본문·첫 댓글 정상 발행 · 기록 mediaType=TEXT)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v49-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const store = memoryFeedStore();
    const { calls, fetchImpl } = threadFetchMock({ imageFail: true });
    const logs = [];
    const attach = async () => ({ imageUrl: 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1' });
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'fallback.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)), stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: store, attachImage: attach,
    });
    assert.equal(code, 0);
    assert.match(calls[0].body, /media_type=IMAGE/, '먼저 이미지로 시도');
    assert.match(calls[1].body, /media_type=TEXT/, '실패 후 TEXT 전용으로 폴백');
    const joined = logs.join('\n');
    assert.ok(joined.includes('이미지 발행 실패(create): image download failed → 텍스트 전용으로 폴백'), joined);
    assert.ok(joined.includes('발행 완료: Threads post id p1'), joined);
    assert.ok(joined.includes('첫 댓글 발행 완료'), joined);
    assert.equal(store._state.record.posted['2026-12-28:morning'].mediaType, 'TEXT');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.9 main: 카드 렌더·업로드가 throw 해도 TEXT 전용으로 폴백하고 발행은 성공', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v49-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const { calls, fetchImpl } = threadFetchMock();
    const logs = [];
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'noimg.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)), stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: null,
      attachImage: async () => { throw new Error('Pretendard 폰트를 찾지 못했습니다'); },
    });
    assert.equal(code, 0);
    assert.match(calls[0].body, /media_type=TEXT/);
    assert.equal(calls.filter((c) => String(c.url).endsWith('/threads_publish')).length, 2, '본문+첫 댓글');
    const joined = logs.join('\n');
    assert.ok(joined.includes('카드 이미지 준비 실패 → 텍스트 전용으로 발행: Pretendard 폰트를 찾지 못했습니다'), joined);
    assert.ok(joined.includes('발행 완료: Threads post id p1'), joined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.9 main: --no-image 면 카드 첨부를 아예 시도하지 않는다(attach 미호출)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v49-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const { calls, fetchImpl } = threadFetchMock();
    let attachCalls = 0;
    const code = await main(['--slot=morning', '--dry-run=false', '--no-image', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'noimgflag.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: () => {}, stderr: () => {},
      fetchImpl, sleep: async () => {}, feedStore: null,
      attachImage: async () => { attachCalls++; return { imageUrl: 'https://x/y.jpg' }; },
    });
    assert.equal(code, 0);
    assert.equal(attachCalls, 0);
    assert.match(calls[0].body, /media_type=TEXT/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v4.9 verifyImageUrlPublic: 공개 이미지 URL 반영 대기 재시도, 실패·비이미지는 ok:false', async () => {
  const { verifyImageUrlPublic } = await import('./threads_draft.mjs');
  const imgRes = { ok: true, status: 200, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/jpeg' : null) } };
  const htmlRes = { ok: true, status: 200, headers: { get: () => 'text/html' } };
  const sleeps = [];
  let n = 0;
  let ok = await verifyImageUrlPublic('https://raw.githubusercontent.com/x/y.jpg?v=1', {
    attempts: 4, intervalMs: 10, sleep: async (ms) => sleeps.push(ms),
    fetchImpl: async () => { n++; return n < 3 ? { ok: false, status: 404 } : imgRes; },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.attempts, 3);
  assert.deepEqual(sleeps, [10, 10]);
  ok = await verifyImageUrlPublic('https://raw.githubusercontent.com/x/y.jpg', { attempts: 2, intervalMs: 1, sleep: async () => {}, fetchImpl: async () => htmlRes });
  assert.equal(ok.ok, false);
  assert.match(ok.error, /이미지가 아닙니다/);
  ok = await verifyImageUrlPublic('http://insecure/x.jpg');
  assert.equal(ok.ok, false);
  ok = await verifyImageUrlPublic('https://x/y.jpg', { fetchImpl: null });
  assert.equal(ok.ok, false);
});


/* ────────────────────── v5.0 topic_tag 자동 회전 · 담백한 구어체 ────────────────────── */

test('v5.0 topic_tag 풀: 아침 11개·저녁 10개 모두 1~50자, 금지 문자(. & #) 없음, 키워드 매핑 존재', () => {
  assert.deepEqual(MORNING_TOPIC_TAGS, ['직장인', '유머', '일상', '이슈', '연예', '게임', '자동차', '테크', 'IT', '맛집', '커뮤니티']);
  assert.deepEqual(EVENING_TOPIC_TAGS, ['패션', '뷰티', '핫딜', '쇼핑', '살림', '신발', '자취', '라이프스타일', '코디', '스킨케어']);
  assert.equal(TOPIC_TAG_MAX_LEN, 50);
  for (const t of [...MORNING_TOPIC_TAGS, ...EVENING_TOPIC_TAGS]) {
    assert.equal(sanitizeTopicTag(t), t, `풀 태그가 정제를 통과하지 못함: ${t}`);
    assert.ok(!/[.&#]/.test(t), `금지 문자가 든 태그: ${t}`);
    assert.ok([...t].length >= 1 && [...t].length <= 50, t);
    assert.ok(Array.isArray(TOPIC_TAG_KEYWORDS[t]) && TOPIC_TAG_KEYWORDS[t].length > 0, `키워드 없음: ${t}`);
  }
});

test('v5.0 sanitizeTopicTag: . & # 제거 · 공백 정리 · 1~50자 검증', () => {
  assert.equal(sanitizeTopicTag('#직장인'), '직장인');
  assert.equal(sanitizeTopicTag('직장&인.'), '직장인');
  assert.equal(sanitizeTopicTag('A&B.C#D'), 'ABCD');
  assert.equal(sanitizeTopicTag('  라이프   스타일 '), '라이프 스타일');
  assert.equal(sanitizeTopicTag('가'.repeat(50)), '가'.repeat(50));
  assert.equal(sanitizeTopicTag('가'.repeat(51)), null, '50자 초과는 거부');
  assert.equal(sanitizeTopicTag('a'), 'a');
  assert.equal(sanitizeTopicTag(''), null);
  assert.equal(sanitizeTopicTag(' . & # '), null);
  assert.equal(sanitizeTopicTag(null), null);
  assert.equal(sanitizeTopicTag(undefined), null);
  // 정제 결과에는 항상 . & # 이 없다
  for (const raw of ['#a.b&c', ' ..&&## ', '직.장.인']) {
    const out = sanitizeTopicTag(raw);
    if (out != null) assert.ok(!/[.&#]/.test(out), `${raw} → ${out}`);
  }
});

test('v5.0 pickTopicTag: 아침(오늘의탑) 제목·키워드 매칭, 저녁(오늘의쇼핑) 상품명·카테고리 매칭', () => {
  // 아침 — AI·업데이트·갤럭시·스마트폰·반도체(테크) + 개발·서버(IT) 매칭 → 매칭 태그 사이를 회전
  const techItems = [{ title: 'AI 개발 서버 업데이트' }, { title: '갤럭시 스마트폰 반도체 공개' }];
  assert.equal(pickTopicTag({ slot: 'morning', items: techItems, rotationIndex: 0 }), '테크');
  assert.equal(pickTopicTag({ slot: 'morning', items: techItems, rotationIndex: 1 }), 'IT');
  assert.equal(pickTopicTag({ slot: 'morning', items: techItems, rotationIndex: 2 }), '이슈'); // '공개'도 이슈 키워드라 3개가 매칭된다
  // 단일 매칭: 짝수 회차엔 매칭 태그, 홀수 회차엔 다른 풀 태그(매번 같은 태그로 굳지 않게)
  assert.equal(pickTopicTag({ slot: 'morning', items: [{ title: '갤럭시 스마트폰 업데이트' }], rotationIndex: 0 }), '테크');
  const alt = pickTopicTag({ slot: 'morning', items: [{ title: '갤럭시 스마트폰 업데이트' }], rotationIndex: 1 });
  assert.notEqual(alt, '테크');
  assert.ok(MORNING_TOPIC_TAGS.includes(alt), alt);
  // crossHot 키워드로도 매칭된다 (맛집)
  assert.equal(pickTopicTag({ slot: 'morning', items: [{ title: 'ㄱㄴㄷ', keyword: '국밥' }], rotationIndex: 0 }), '맛집');
  // 매칭 없음 → 아침 풀에서 회전
  assert.ok(MORNING_TOPIC_TAGS.includes(pickTopicTag({ slot: 'morning', items: [{ title: 'zzzz' }], rotationIndex: 0 })));

  // 저녁 — 신발(크록스·클로그·shoes) 단일 매칭
  assert.equal(pickTopicTag({ slot: 'evening', items: [{ name: '크록스 클래식 클로그', category: 'shoes' }], rotationIndex: 0 }), '신발');
  // 뷰티(마스크·beauty) + 스킨케어(수분) 두 태그 매칭 → 회전
  const skinItems = [{ name: '수분 진정 시트 마스크', category: 'beauty' }];
  assert.equal(pickTopicTag({ slot: 'evening', items: skinItems, rotationIndex: 0 }), '뷰티');
  assert.equal(pickTopicTag({ slot: 'evening', items: skinItems, rotationIndex: 1 }), '스킨케어');
  // knit/outer → 패션, 실제 쇼핑 샘플 상품도 저녁 풀 안에서 고른다
  assert.equal(pickTopicTag({ slot: 'evening', items: [{ name: '캐시미어 터치 하이넥 니트', category: 'knit' }], rotationIndex: 0 }), '패션');
  const sampleTag = buildShoppingPost(sampleShopFeed(), { now: DAY_ROT0 }).topicTag;
  assert.ok(EVENING_TOPIC_TAGS.includes(sampleTag), sampleTag);
  // 영문 키워드는 단어 경계로만 매칭 (kitchen 속 'it' 이 IT 로 오매칭되지 않는다)
  const kitchen = pickTopicTag({ slot: 'morning', items: [{ title: 'kitchen with'}], rotationIndex: 0 });
  assert.equal(kitchen, MORNING_TOPIC_TAGS[0]);
  // 슬롯은 대소문자 무관
  assert.equal(pickTopicTag({ slot: 'EVENING', items: [{ name: '크록스 클로그' }], rotationIndex: 0 }), '신발');
});

test('v5.0 pickTopicTag: 날짜·회전 기반 로테이션으로 연속 중복 회피 (결정적)', () => {
  const noMatch = [{ title: 'zzzz' }];
  // 아침 11회전 → 풀 11개를 한 번씩, 연속으로 같은 태그 없음
  const mornSeq = Array.from({ length: 11 }, (_, i) => pickTopicTag({ slot: 'morning', items: noMatch, rotationIndex: i }));
  assert.deepEqual(mornSeq, MORNING_TOPIC_TAGS);
  for (let i = 1; i < mornSeq.length; i++) assert.notEqual(mornSeq[i], mornSeq[i - 1]);
  // 저녁 10회전 → 풀 10개를 한 번씩, 연속으로 같은 태그 없음
  const eveSeq = Array.from({ length: 10 }, (_, i) => pickTopicTag({ slot: 'evening', items: [{ name: 'zzzz' }], rotationIndex: i }));
  assert.deepEqual(eveSeq, EVENING_TOPIC_TAGS);
  for (let i = 1; i < eveSeq.length; i++) assert.notEqual(eveSeq[i], eveSeq[i - 1]);
  // dateKey 만 줘도 날짜가 하루씩 넘어가면 연속 중복 없음
  const days = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
  const byDate = days.map((d) => pickTopicTag({ slot: 'morning', items: noMatch, dateKey: d }));
  for (let i = 1; i < byDate.length; i++) assert.notEqual(byDate[i], byDate[i - 1], `${days[i - 1]}→${days[i]} 중복: ${byDate[i]}`);
  // 같은 입력이면 항상 같은 결과(결정적)
  assert.equal(pickTopicTag({ slot: 'morning', items: noMatch, dateKey: '2026-12-28' }), pickTopicTag({ slot: 'morning', items: noMatch, dateKey: '2026-12-28' }));
  // 날짜·회전값이 없어도 예외 없이 풀 안의 태그를 돌려준다
  assert.ok(MORNING_TOPIC_TAGS.includes(pickTopicTag({ slot: 'morning', items: noMatch })));
  assert.ok(MORNING_TOPIC_TAGS.includes(pickTopicTag({}))); // 기본 slot 은 morning
  // 아침·저녁 본문 빌더: topicTag 가 결과·meta 에 실리고 연속 날짜에 겹치지 않는다
  const mTags = [DAY_ROT0, DAY_ROT1, DAY_ROT2].map((d) => buildPost(morningFeed('해리포터'), { slot: 'morning', now: d }).topicTag);
  for (const t of mTags) assert.ok(MORNING_TOPIC_TAGS.includes(t), t);
  for (let i = 1; i < mTags.length; i++) assert.notEqual(mTags[i], mTags[i - 1], `아침 연속 중복: ${mTags.join(',')}`);
  const sTags = [DAY_ROT0, DAY_ROT1, DAY_ROT2].map((d) => buildShoppingPost(sampleShopFeed(), { now: d }).topicTag);
  for (const t of sTags) assert.ok(EVENING_TOPIC_TAGS.includes(t), t);
  for (let i = 1; i < sTags.length; i++) assert.notEqual(sTags[i], sTags[i - 1], `저녁 연속 중복: ${sTags.join(',')}`);
  const mp = buildPost(morningFeed('해리포터'), { slot: 'morning', now: DAY_ROT0 });
  assert.equal(mp.meta.topicTag, mp.topicTag);
  const sp = buildShoppingPost(sampleShopFeed(), { now: DAY_ROT0 });
  assert.equal(sp.meta.topicTag, sp.topicTag);
  assert.equal(sanitizeTopicTag(sp.topicTag), sp.topicTag);
});

test('v5.0 main: 콘솔에 [threads_draft] topic_tag=<태그> 를 찍는다 (드라이런)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v50-'));
  try {
    const logs = [];
    const now = new Date('2026-12-28T01:30:00Z');
    const code = await main(['--slot=morning', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'tag.txt')}`], {}, {
      now: () => now,
      stdout: (s) => logs.push(String(s)),
      stderr: (s) => logs.push(String(s)),
    });
    assert.equal(code, 0);
    const expected = buildPost(realFeed(), { slot: 'morning', now }).topicTag;
    assert.ok(MORNING_TOPIC_TAGS.includes(expected), expected);
    assert.ok(logs.includes(`[threads_draft] topic_tag=${expected}`), `topic_tag 로그 누락: ${logs.filter((l) => l.includes('topic_tag')).join(' / ')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v5.0 publishThread: topic_tag 를 TEXT·IMAGE 컨테이너에 싣고 정제·50자 검증, 답글엔 싣지 않는다', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
  const calls = [];
  let n = 0;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/threads')) {
      n++;
      return { ok: true, status: 200, json: async () => ({ id: `c${n}` }) };
    }
    if (/\/c\d+\?fields=status,error_message/.test(url)) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: `p${n}` }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const createBodies = () => calls.filter((c) => String(c.url).endsWith('/threads')).map((c) => new URLSearchParams(c.init.body));
  const sleep = async () => {};

  // TEXT + topic_tag
  const r1 = await publishThread('오늘의탑 글', { env, fetchImpl, sleep, topicTag: '직장인' });
  assert.equal(r1.ok, true);
  assert.equal(r1.topicTag, '직장인');
  assert.equal(createBodies()[0].get('topic_tag'), '직장인');
  assert.equal(createBodies()[0].get('media_type'), 'TEXT');

  // IMAGE + topic_tag
  const imgUrl = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1';
  const r2 = await publishThread('이미지 글', { env, fetchImpl, sleep, imageUrl: imgUrl, topicTag: '테크' });
  assert.equal(r2.ok, true);
  assert.equal(r2.mediaType, 'IMAGE');
  assert.equal(createBodies()[1].get('topic_tag'), '테크');
  assert.equal(createBodies()[1].get('media_type'), 'IMAGE');
  assert.equal(createBodies()[1].get('image_url'), imgUrl);

  // 정제: '#직장&인.' → '직장인'
  const r3 = await publishThread('글', { env, fetchImpl, sleep, topicTag: '#직장&인.' });
  assert.equal(r3.ok, true);
  assert.equal(createBodies()[2].get('topic_tag'), '직장인');

  // topic_tag 없음 → 파라미터 자체가 없다
  const r4 = await publishThread('글', { env, fetchImpl, sleep });
  assert.equal(r4.ok, true);
  assert.equal(createBodies()[3].get('topic_tag'), null);

  // 50자 초과·빈 값은 싣지 않는다
  const r5 = await publishThread('글', { env, fetchImpl, sleep, topicTag: '가'.repeat(51) });
  assert.equal(r5.ok, true);
  assert.equal(createBodies()[4].get('topic_tag'), null);
  const r6 = await publishThread('글', { env, fetchImpl, sleep, topicTag: ' .& ' });
  assert.equal(r6.ok, true);
  assert.equal(createBodies()[5].get('topic_tag'), null);

  // 첫 댓글(답글)에는 topic_tag 가 절대 붙지 않는다
  const rep = await publishReply('4. 댓글\n5. 목록', r1.id, { env, fetchImpl, sleep, topicTag: '직장인' });
  assert.equal(rep.ok, true);
  const replyBody = createBodies()[6];
  assert.equal(replyBody.get('reply_to_id'), r1.id);
  assert.equal(replyBody.get('topic_tag'), null);
});

test('v5.0 isTopicTagRejection: topic_tag 거절은 재시도 대상, 이미지·인증·레이트리밋 오류는 아니다', () => {
  assert.equal(isTopicTagRejection(400, 'Invalid topic_tag: topic_tag is not allowed'), true);
  assert.equal(isTopicTagRejection(400, 'Invalid parameter'), true);
  assert.equal(isTopicTagRejection(422, 'Unprocessable entity'), true);
  assert.equal(isTopicTagRejection(400, 'image download failed'), false);
  assert.equal(isTopicTagRejection(400, 'Failed to fetch media url'), false);
  assert.equal(isTopicTagRejection(401, 'Invalid OAuth access token'), false);
  assert.equal(isTopicTagRejection(403, 'Insufficient permission'), false);
  assert.equal(isTopicTagRejection(429, 'Rate limit'), false);
  assert.equal(isTopicTagRejection(500, 'Internal server error'), false);
});

test('v5.0 publishThread: topic_tag 포함 컨테이너가 거절되면 topic_tag 만 빼고 즉시 재시도 (IMAGE 유지)', async () => {
  const env = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
  const calls = [];
  let n = 0;
  const fetchImpl = async (url, init = {}) => {
    const body = String(init.body || '');
    calls.push({ url, body });
    if (url.endsWith('/threads')) {
      if (/topic_tag=/.test(body)) {
        return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid topic_tag: topic_tag is not allowed' } }) };
      }
      n++;
      return { ok: true, status: 200, json: async () => ({ id: `c${n}` }) };
    }
    if (/\/c\d+\?fields=status,error_message/.test(url)) return { ok: true, status: 200, json: async () => ({ status: 'FINISHED' }) };
    if (url.endsWith('/threads_publish')) return { ok: true, status: 200, json: async () => ({ id: `p${n}` }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const imgUrl = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1';
  const res = await publishThread('이미지 글', { env, fetchImpl, sleep: async () => {}, imageUrl: imgUrl, topicTag: '직장인' });
  assert.equal(res.ok, true);
  assert.equal(res.mediaType, 'IMAGE', 'topic_tag 재시도에서도 IMAGE 유지');
  assert.equal(res.topicTag, null);
  assert.equal(res.topicTagDropped, true);
  assert.match(res.topicTagDroppedReason, /Invalid topic_tag/);
  const creates = calls.filter((c) => String(c.url).endsWith('/threads'));
  assert.equal(creates.length, 2, 'topic_tag 붙인 1차 시도 + topic_tag 뺀 재시도');
  assert.match(creates[0].body, /topic_tag=%EC%A7%81%EC%9E%A5%EC%9D%B8/);
  assert.match(creates[0].body, /media_type=IMAGE/);
  assert.ok(!/topic_tag=/.test(creates[1].body), '재시도에는 topic_tag 가 없다');
  assert.match(creates[1].body, /media_type=IMAGE/);
  assert.match(creates[1].body, /image_url=/);
  assert.equal(calls.filter((c) => String(c.url).endsWith('/threads_publish')).length, 1, '재시도 성공 후 게시는 1회');
});

test('v5.0 main: topic_tag 거절 → topic_tag 없이 자동 재시도해 이미지 발행 성공 · 기록에 topicTagDropped=true', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v50-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const store = memoryFeedStore();
    const { calls, fetchImpl } = threadFetchMock({ topicTagFail: true });
    const logs = [];
    const attach = async () => ({ imageUrl: 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1' });
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'tagfail.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)), stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: store, attachImage: attach,
    });
    assert.equal(code, 0);
    const creates = calls.filter((c) => String(c.url).endsWith('/threads'));
    // 본문: [1] IMAGE+topic_tag 거절 → [2] IMAGE 재시도 성공 → [3] 첫 댓글(답글, topic_tag 없음)
    assert.equal(creates.length, 3, `컨테이너 생성 호출 수: ${creates.length}`);
    assert.match(creates[0].body, /topic_tag=/);
    assert.match(creates[0].body, /media_type=IMAGE/);
    assert.ok(!/topic_tag=/.test(creates[1].body), '재시도에는 topic_tag 없음');
    assert.match(creates[1].body, /media_type=IMAGE/, '이미지 첨부 유지');
    assert.match(creates[2].body, /reply_to_id=/);
    assert.ok(!/topic_tag=/.test(creates[2].body), '첫 댓글에는 topic_tag 없음');
    const joined = logs.join('\n');
    const expectedTag = buildPost(realFeed(), { slot: 'morning', now: new Date('2026-12-28T01:30:00Z') }).topicTag;
    assert.ok(joined.includes(`[threads_draft] topic_tag=${expectedTag}`), joined);
    assert.ok(joined.includes(`topic_tag=${expectedTag} 거절(Invalid topic_tag: topic_tag is not allowed) → topic_tag 없이 재시도 성공`), joined);
    assert.ok(joined.includes('발행 완료(이미지 첨부): Threads post id p1'), joined);
    const rec = store._state.record.posted['2026-12-28:morning'];
    assert.equal(rec.state, 'posted');
    assert.equal(rec.mediaType, 'IMAGE');
    assert.equal(rec.topicTag, null);
    assert.equal(rec.topicTagDropped, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v5.0 main: TEXT 발행(--no-image) 에서도 topic_tag 가 실리고, 거절되면 빼고 재시도해 발행 성공', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v50-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const store = memoryFeedStore();
    const { calls, fetchImpl } = threadFetchMock({ topicTagFail: true });
    const logs = [];
    const code = await main(['--slot=morning', '--dry-run=false', '--no-image', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'tagfail_text.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)), stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: store, attachImage: null,
    });
    assert.equal(code, 0);
    const creates = calls.filter((c) => String(c.url).endsWith('/threads'));
    assert.equal(creates.length, 3);
    assert.match(creates[0].body, /media_type=TEXT/);
    assert.match(creates[0].body, /topic_tag=/);
    assert.match(creates[1].body, /media_type=TEXT/);
    assert.ok(!/topic_tag=/.test(creates[1].body));
    assert.match(creates[2].body, /reply_to_id=/);
    const joined = logs.join('\n');
    assert.ok(joined.includes('topic_tag 없이 재시도 성공'), joined);
    assert.ok(joined.includes('발행 완료: Threads post id p1'), joined);
    assert.ok(joined.includes('첫 댓글 발행 완료'), joined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v5.0 main: topic_tag 가 정상이면 IMAGE 컨테이너 파라미터에 topic_tag 가 들어가고 기록에 남는다', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oneultop-threads-v50-'));
  try {
    const envOn = { ENABLE_THREADS_PUBLISH: 'true', THREADS_USER_ID: '12345', THREADS_ACCESS_TOKEN: 'tok' };
    const store = memoryFeedStore();
    const { calls, fetchImpl } = threadFetchMock();
    const logs = [];
    const attach = async () => ({ imageUrl: 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/threads_morning.jpg?v=1' });
    const code = await main(['--slot=morning', '--dry-run=false', `--feed=${DEFAULT_FEED_PATH}`, `--out=${path.join(dir, 'tagok.txt')}`], envOn, {
      now: () => new Date('2026-12-28T01:30:00Z'),
      stdout: (s) => logs.push(String(s)), stderr: (s) => logs.push(String(s)),
      fetchImpl, sleep: async () => {}, feedStore: store, attachImage: attach,
    });
    assert.equal(code, 0);
    const expectedTag = buildPost(realFeed(), { slot: 'morning', now: new Date('2026-12-28T01:30:00Z') }).topicTag;
    const mainCreate = new URLSearchParams(calls[0].body);
    assert.equal(mainCreate.get('media_type'), 'IMAGE');
    assert.equal(mainCreate.get('topic_tag'), expectedTag);
    const replyCreate = new URLSearchParams(calls.find((c) => /reply_to_id=/.test(c.body)).body);
    assert.equal(replyCreate.get('topic_tag'), null, '첫 댓글엔 topic_tag 없음');
    const joined = logs.join('\n');
    assert.ok(joined.includes(`발행 완료(이미지 첨부): Threads post id p1 · topic_tag=${expectedTag}`), joined);
    const rec = store._state.record.posted['2026-12-28:morning'];
    assert.equal(rec.topicTag, expectedTag);
    assert.equal(rec.topicTagDropped, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
