/* 오늘의탑 수집기 파서 회귀 테스트 — 실행: node --test collector/parsers.test.mjs
   픽스처는 실제 페이지에서 캡처한 마크업 조각을 줄인 것이다 (collector/fixtures/). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  parseArgs,
  cooldownUntilMs,
  blockBackoffMs,
  parseFmkorea,
  dedupeTitleTags,
  parseCurlOutput,
  parseRuliweb,
  parsePpomppuRss,
  parseClien,
  parseBobaedream,
  parse82cook,
  parseInven,
  parseMlbpark,
  parseInstiz,
  parseSlrclub,
  parseHumoruniv,
  parseYgosu,
  parseTeamblind,
  parseEtoland,
  parseCoolenjoy,
  parseDamoangBest,
  parseEomisae,
  parseQuasarzone,
  parseQuasarCount,
  parseTodayhumor,
  parseGeeknews,
  parseGeeknewsList,
  parseOkky,
  parseRemember,
  parseArcalive,
  parseDealbada,
  parseDcinside,
  isDomesticBlockError,
  looksChallengePage,
  domesticCurlArgs,
  DOMESTIC_CURL_UA,
  buildSkipOutcome,
  buildSites,
  collectPaged,
  SITE_CAP,
  MAX_PAGES,
  isAdultNsfw,
  NSFW_ADULT_RE,
  NSFW_ADULT_WORDS,
  parseDamoang,
  parseAlgumon,
  mergeCrossSiteDuplicates,
  classifySensitive,
  decodeBody,
  looksGarbled,
} from './collect.mjs';
import { applyCrossHot, extractTokens } from './crosshot.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(path.join(here, 'fixtures', name), 'utf8');

test('에펨코리아: 제목은 h3.title 안에서만, "추천 N"·공지 행 제외', () => {
  const items = parseFmkorea(fixture('fmkorea-best.html'));
  assert.equal(items.length, 4);
  for (const it of items) {
    assert.ok(!/^(?:추천|조회)\s*\d+$/.test(it.title), `추천 수가 제목으로 들어옴: ${it.title}`);
    assert.ok(!/^\[.*자료안내\]$/.test(it.title), `공지가 섞임: ${it.title}`);
  }
  assert.deepEqual(items.map((i) => i.id), [
    'fmkorea-10686184527', // index.php?...document_srl= 형식
    'fmkorea-10683807666', // /<id>?x9=1 형식 (핫딜 행)
    'fmkorea-10686164556', // /best/<id> 형식
    'fmkorea-10686354966',
  ]);
  assert.equal(items[0].title, '두 갈래의 대학생들');
  assert.equal(items[0].comments, 557);
  assert.equal(items[0].votes, 2109);
  assert.equal(items[0].time, '5 시간 전');
  assert.equal(items[0].category, '유머');
  assert.equal(items[1].title, '[지마켓] 크라운 빅파이 거제유자 324g 3개 (11,390원) (무료)');
  assert.equal(items[1].comments, 347);
  assert.equal(items[2].title, '한국인들이 고이즈미체를 알고 있다는 게 넘나 신기한 일본인들');
  assert.equal(items[3].category, '유머 - 이슈');
  assert.equal(items[0].url, 'https://www.fmkorea.com/10686184527');
});

test('루리웹: 베스트 표의 게시글 행만, 시장 홍보 행·공지·푸터 메뉴 제외', () => {
  const items = parseRuliweb(fixture('ruliweb-best.html'));
  assert.equal(items.length, 5);
  assert.ok(items.every((it) => /\/best\/board\/300143\/read\/\d+/.test(it.url)));
  assert.ok(items.every((it) => !/이용약관|광고|제휴|기사제보|루리웹소개|RSS|공지/.test(it.title)));
  assert.ok(items.every((it) => it.comments != null && it.views != null && it.votes != null), '지표가 비면 안 됨');
  const first = items[0];
  assert.equal(first.id, 'ruliweb-77682700');
  assert.equal(first.title, '인생 게임 찾았을 때 가장 뭣같은 점.');
  assert.equal(first.comments, 53);
  assert.equal(first.views, 7825);
  assert.equal(first.votes, 73);
  assert.equal(first.time, '02:12');
  assert.ok(!items.some((it) => /\/market\//.test(it.url)), '핫딜 홍보 행이 들어옴');
});

test('뽐뿌: 헤더·힌트가 euc-kr 여도 본문(XML 선언 UTF-8)을 보고 한글이 깨지지 않게 디코딩', () => {
  const raw = readFileSync(path.join(here, 'fixtures', 'ppomppu-rss.xml'));
  // 서버가 Content-Type: text/html; charset=euc-kr 로 보내고, 호출자가 euc-kr 을 강제하던 예전 상황 재현
  const text = decodeBody(raw, 'text/html; charset=euc-kr', 'euc-kr');
  assert.ok(text.includes('[지마켓] 슈바인학센 700g'), 'UTF-8 본문이 EUC-KR 로 읽혀 깨짐');
  assert.ok(!text.includes('\uFFFD'));
  const items = parsePpomppuRss(text);
  assert.equal(items.length, 3);
  assert.equal(items[0].title, '[11번가] 국내산 겨울 노지 시금치 1kg (4,920원/무료)');
  assert.equal(items[0].id, 'ppomppu-758730');
  assert.equal(items[0].views, 294);
  assert.equal(items[0].votes, 0);
  assert.equal(items[1].comments, 1);
  assert.equal(items[1].category, '핫딜');
});

test('디코딩: 실제 EUC-KR 바이트는 EUC-KR 로 읽는다', () => {
  // "한글" 의 EUC-KR(CP949) 바이트
  const buf = Buffer.from([0xC7, 0xD1, 0xB1, 0xDB]);
  assert.equal(decodeBody(buf, 'text/html; charset=euc-kr', ''), '한글');
  assert.equal(decodeBody(buf, '', ''), '한글');
});

test('깨진 제목 감지: UTF-8→EUC-KR 모지바케 문자열은 걸러진다', () => {
  // 예전 feed.json 에 들어간 깨진 뽐뿌 제목과 같은 유형 (치환 문자 U+FFFD 섞임)
  assert.equal(looksGarbled('[지마켓] \uFFFD\uFFFD\uFFFD\uFFFD 700g 寃\uFFFD諛\uFFFD'), true);
  assert.equal(looksGarbled('[지마켓] 슈바인학센 700g'), false);
  assert.equal(looksGarbled('NAVER Pay 적립 2원 (6)'), false);
});

test('클리앙: 공지·홍보 행 제외, 제목·URL·댓글·조회·공감·시각과 정치 플래그', () => {
  const items = parseClien(fixture('clien-park.html'));
  assert.equal(items.length, 3);
  assert.ok(items.every((it) => /^https:\/\/www\.clien\.net\/service\/board\/park\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => !/\/annonce\/|\/rule\//.test(it.url)), '공지·규칙 게시판이 들어옴');
  const first = items[0];
  assert.equal(first.id, 'clien-19313874');
  assert.equal(first.title, '이제야 클리앙이 정상화 되어가는 느낌이네요.');
  assert.equal(first.comments, 49);
  assert.equal(first.views, 7997);
  assert.equal(first.votes, 56);
  assert.equal(first.time, '12-23');
  assert.equal(first.sensitive, undefined);
  assert.equal(items[1].sensitive, true);
  assert.equal(items[1].sensitiveKind, 'politics');
});

test('보배드림: 베스트 표 본문 행만, 짧은 분류 라벨과 정치·사고플래그', () => {
  const items = parseBobaedream(fixture('bobaedream-best.html'));
  assert.equal(items.length, 5);
  assert.ok(items.every((it) => /^https:\/\/www\.bobaedream\.co\.kr\/view\?code=best&No=\d+$/.test(it.url)));
  const first = items[0];
  assert.equal(first.id, 'bobaedream-1057902');
  assert.equal(first.title, '개독에서 초등학생들 세뇌 시키는 방법');
  assert.equal(first.comments, 15);
  assert.equal(first.views, 1288);
  assert.equal(first.votes, 37);
  assert.equal(first.time, '16:26');
  assert.equal(first.category, '이슈');
  assert.equal(items[2].sensitiveKind, 'accident'); // 아버지 사망 보험금…
  assert.equal(items[4].category, '정치');
  assert.equal(items[4].sensitiveKind, 'politics');
});

test('정치·민감 분류: 정치 우선, 사고·성인 표현 구분', () => {
  assert.equal(classifySensitive('국민의힘 의원 발언', ''), 'politics');
  assert.equal(classifySensitive('아무 제목', '정치게시판'), 'politics');
  assert.equal(classifySensitive('아파트 단지 내 사고 같이 봐주세요', ''), 'accident');
  assert.equal(classifySensitive('오늘밤 모텔 근황', ''), 'adult');
  assert.equal(classifySensitive('서핑보드 기본 자세 배워 보기', ''), null);
});

test('v4.8.1 정치·민감 분류 오탐 가드 — 일상어 속 부분 문자열은 통과하고 진짜 정치·성인·사고는 계속 막는다', () => {
  /* 오탐이었던 실제 피드 제목 */
  for (const ok of [
    'Anthropic이 Claude Desktop에서 이용 권한 재판매를 탐지하는 테스트를 종료함', // 재판+매
    '아일릿 (ILLIT) 민주', // 아이돌 이름
    '국민연금추납신청했는데 자동이체에서 돈이 안빠져나가요', // 연금 질문
    '진짜궁금한데 대학생총회', // 대+학생총회
    '31 옥순 사고방식', // 사고+방식
    'Blackboard가 보안 사고로 전 세계에서 LMS 서비스를 중단함', // 보안 사고
    '흉기차 원가절감 클라스', // 흉기+차
  ]) {
    assert.equal(classifySensitive(ok, ''), null, `오탐: ${ok}`);
  }
  // 의정부 사고는 '정치'가 아니라 '사고'로만 분류된다
  assert.equal(classifySensitive('운전자 100:0 나왔다고 하는 의정부 지하주차장 사고.gif', ''), 'accident');
  /* 막아야 할 글은 그대로 */
  assert.equal(classifySensitive('대통령 발언', ''), 'politics');
  assert.equal(classifySensitive('정부가 해냈네요', ''), 'politics');
  assert.equal(classifySensitive('재판 결과 발표', ''), 'politics');
  assert.equal(classifySensitive('민주주의가 위험하다', ''), 'politics');
  assert.equal(classifySensitive('오늘 학생총회 열린다', ''), 'politics');
  assert.equal(classifySensitive('오늘밤 모텔 근황', ''), 'adult');
  assert.equal(classifySensitive('빈유 누나들', ''), 'adult');
  assert.equal(classifySensitive('2026년 일본 AV 딸롱도르', ''), 'adult');
  assert.equal(classifySensitive('교통사고 현장', ''), 'accident');
  assert.equal(classifySensitive('칼부림 사건', ''), 'accident');
  /* 와이고수 엽게 게시판은 통째 성인 분류하지 않는다 */
  assert.equal(classifySensitive('아이브 레이 직캠', '엽게'), null);
  assert.equal(classifySensitive('ㅇㅎ) 오늘자 산타걸', '엽게'), 'adult');
});

test('N곳 동시 HOT: 서로 다른 사이트의 같은 토큰만, 불용어·1글자·2글자 오탐 제외', () => {
  const items = [
    { id: 'a', site: 'fmkorea', title: '집게손 자살 허위사실 보도한 JTBC 기자 근황' },
    { id: 'b', site: 'theqoo', title: "어제 핫게 갔던 '집게손 일러스트레이터 자살' 관련 게시사 공지" },
    { id: 'c', site: 'dogdrip', title: '사실 "집게손"이란 말은 굉장히 순화된 표현이다' },
    { id: 'd', site: 'ruliweb', title: '진짜 요즘 근황 ㅋㅋㅋ 신기하다.jpg' },
    { id: 'e', site: 'fmkorea', title: '진짜 요즘 근황 ㅋㅋㅋ 신기하다.jpg' },
    { id: 'f', site: 'dogdrip', title: '쿠팡 신작 공개' },
    { id: 'g', site: 'theqoo', title: '쿠팡 이벤트 시작' },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo']);
  assert.equal(topics.length, 1, `오탐 포함: ${topics.map((t) => t.keyword).join(',')}`);
  assert.equal(topics[0].keyword, '집게손');
  assert.equal(topics[0].count, 3);
  assert.deepEqual(topics[0].sites, ['fmkorea', 'dogdrip', 'theqoo']);
  assert.equal(items[0].crossHot.keyword, '집게손');
  assert.equal(items[0].crossHot.count, 3);
  assert.equal(items[3].crossHot, undefined);
  // 2글자 '쿠팡' 은 2곳만으로는 인정하지 않는다 (3곳 이상이면 인정)
  assert.equal(items[5].crossHot, undefined);
  const items3 = items.concat([{ id: 'h', site: 'ruliweb', title: '쿠팡 관련 소식' }]);
  const again = applyCrossHot(items3, ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo']);
  assert.ok(again.topics.some((t) => t.keyword === '쿠팡' && t.count === 3));
});

test('N곳 동시 HOT 토큰화: 조사·복수형·숫자·활용형·확장자를 걸러 낸다', () => {
  const toks = extractTokens('[단독] 2030이 바라보는 집게손2 논란.jpg ㅋㅋㅋ 죽여도 된다는 말하는 사람들');
  assert.ok(toks.has('집게손'));       // 집게손2 → 숫자 꼬리 제거
  assert.ok(!toks.has('2030'));
  assert.ok(!toks.has('죽여도'));        // 활용형
  assert.ok(!toks.has('말하는'));
  assert.ok(!toks.has('사람들'));        // 복수형 · 불용어
  assert.ok(![...toks].some((t) => /jpg|ㅋㅋ/.test(t)));
  assert.ok(extractTokens('대학생들은 한국인들을 보고 있다').size > 0);
  assert.ok(!extractTokens('대학생들은 한국인들을 보고 있다').has('대학생들은'));
});

test('v3.4 불용어: 보고·크리스마스에·manhwa·성범죄·박차고 같은 일반·접미사·활용형 토큰은 동시 화제에서 빠진다', () => {
  // 2026-12-24 feed.json 에서 오탐으로 떴던 실제 제목들
  const items = [
    { id: 'a', site: 'ruliweb', title: '메이플) 메평 밑바닥을 보고 포장 해주는 신창섭' },
    { id: 'b', site: 'natepann', title: '친구 와이프가 싸준 도시락 보고 집에 와서 괜히 서운...' },
    { id: 'c', site: 'clien', title: '젊은이들을 보고 배울점 하나는 있습니다.' },
    { id: 'd', site: 'dogdrip', title: '몸매가 엄청난 대리님께 대접하는 만화.Manhwa' },
    { id: 'e', site: 'ruliweb', title: '크리스마스에 짬뽕 먹는 만화.manhwa' },
    { id: 'f', site: 'ruliweb', title: '또 발생 할 뻔한 제2의 동탄경찰서 성범죄 누명 ㄷㄷㄷ;;;' },
    { id: 'g', site: 'bobaedream', title: '펌) 또 발생 할 뻔한 제2의 동탄경찰서 성범죄 누명 ㄷㄷ' },
    { id: 'h', site: 'fmkorea', title: '[기사] 법정 박차고 나간 김세의 변호인.. 기피신청 기각되자 “퇴정도 자유”' },
    { id: 'i', site: 'bobaedream', title: '재판중 "자유" 박차고 퇴장' },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'clien', 'bobaedream']);
  const kws = topics.map((t) => t.keyword);
  for (const bad of ['보고', '크리스마스에', '크리스마스', 'manhwa', '만화', '성범죄', '박차고']) {
    assert.ok(!kws.includes(bad), `오탐 토큰이 남음: ${bad} (${kws.join(',')})`);
  }
  assert.deepEqual(kws, ['동탄경찰서'], `진짜 이슈(동탄경찰서)만 남아야 함: ${kws.join(',')}`);
  // .manhwa 접미사는 확장자처럼 떼어 낸다
  assert.ok(!extractTokens('크리스마스에 짬뽕 먹는 만화.manhwa').has('manhwa'));
  assert.ok(!extractTokens('일반 보고 제목').has('보고'));
});

test('v3.6 불용어: 이름·차량은 3곳 이상에 겹쳐도 동시 화제에서 빠진다', () => {
  assert.ok(!extractTokens('이름을 공개합니다').has('이름'));
  assert.ok(!extractTokens('차량 정비 후기').has('차량'));
  const items = [
    { id: 'a', site: 'ruliweb', title: '신작 캐릭터 이름 공개된 날' },
    { id: 'b', site: 'mlbpark', title: '선수 이름 표기 논쟁' },
    { id: 'c', site: 'slrclub', title: '브랜드 이름 변경 발표' },
    { id: 'd', site: 'fmkorea', title: '차량 구매 고민 중입니다' },
    { id: 'e', site: 'ruliweb', title: '차량 점검 받고 왔습니다' },
    { id: 'f', site: 'bobaedream', title: '차량 정비 비용 문의' },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'ruliweb', 'mlbpark', 'slrclub', 'bobaedream']);
  const kws = topics.map((t) => t.keyword);
  assert.ok(!kws.includes('이름') && !kws.includes('차량'), `오탐 토큰이 남음: ${kws.join(',')}`);
});

/* ─────────────────────────── v3.5 신규 8곳 파서 ─────────────────────────── */

test('82쿡: 자유게시판 표의 공지 행 제외, 제목·댓글(em)·시각·조회(마지막 numbers 칸)', () => {
  const items = parse82cook(fixture('82cook-list.html'));
  assert.equal(items.length, 5);
  const first = items[0];
  assert.equal(first.id, '82cook-4272835');
  assert.equal(first.title, '세계에서 가장 이례적이라는 우리나라 대통령');
  assert.equal(first.url, 'https://www.82cook.com/entiz/read.php?bn=15&num=4272835');
  assert.equal(first.comments, null);
  assert.equal(first.views, 110); // 첫 td.numbers(글 번호 1859721)가 아니라 마지막 칸이 조회수
  assert.equal(first.time, '19:34:09');
  assert.equal(items[1].comments, 1);
  assert.equal(items[1].views, 109 - 1); // 108
  assert.ok(items.every((it) => it.title !== '비밀번호를 변경해주세요.'), '공지가 섞임');
  assert.ok(items.every((it) => /^82cook-\d+$/.test(it.id)));
});

test('인벤 오픈이슈갤러리: 공지 행 제외, [분류]는 category 로 분리, 제목·댓글·조회·추천', () => {
  const items = parseInven(fixture('inven-issue.html'));
  assert.equal(items.length, 6);
  const first = items[0];
  assert.equal(first.id, 'inven-2767474');
  assert.equal(first.title, '미국의 겨울 전통 음료');
  assert.equal(first.category, '지식');
  assert.equal(first.url, 'https://www.inven.co.kr/board/webzine/2097/2767474');
  assert.equal(first.comments, null);
  assert.equal(first.views, 153);
  assert.equal(first.votes, 0);
  assert.equal(first.time, '20:07');
  assert.equal(items[1].category, '이슈');
  assert.equal(items[1].title, '시국선언 대학총회 입장'); // 제목에 [이슈] 말머리가 남지 않는다
  assert.equal(items[1].comments, 2);
  assert.ok(items.every((it) => !/^\s*\[/.test(it.title)));
  assert.ok(items.every((it) => it.title !== '개편된 오픈 이슈 갤러리 규정 안내'), '공지가 섞임');
});

test('MLB파크 불펜: 표 행의 div.tit > a.txt 만, 키워드 검색 링크(list_word) 제외, 댓글·조회·시각', () => {
  const items = parseMlbpark(fixture('mlbpark-bullpen.html'));
  assert.equal(items.length, 5);
  const first = items[0];
  assert.equal(first.id, 'mlbpark-202612240120794382');
  assert.equal(first.title, '가로수길에서 먹은 저녁.... jpg');
  assert.equal(first.url, 'https://mlbpark.donga.com/mp/b.php?id=202612240120794382&p=1&b=bullpen&m=view');
  assert.equal(first.comments, 1);
  assert.equal(first.views, 51);
  assert.equal(first.time, '20:08:46');
  assert.ok(items.every((it) => !/^아이돌$|^역사$|^핫딜$/.test(it.title)), '키워드 검색 링크(list_word)가 제목으로 들어옴');
  assert.ok(items.every((it) => /m=view/.test(it.url) && it.url.startsWith('https://mlbpark.donga.com/mp/b.php?id=')));
});

test('v4.5 MLB파크 베스트: BULLPEN 실시간 burning 위젯 우선 (댓글·조회) — 다른 타운·주간 목록 제외', () => {
  const items = parseMlbpark(fixture('mlbpark-best.html'));
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.id), ['mlbpark-202612240120791520', 'mlbpark-202612240120793872', 'mlbpark-202612240120792525']);
  assert.equal(items[0].title, '23살 여자 산타복 미쳤네요 ㄷㄷ...JPG');
  assert.equal(items[0].comments, 68);
  assert.equal(items[0].views, 39037);
  assert.equal(items[0].time, null);
  assert.equal(items[0].url, 'https://mlbpark.donga.com/mp/b.php?id=202612240120791520&b=bullpen&m=view');
  assert.ok(items.every((it) => /b=bullpen/.test(it.url) && it.id.startsWith('mlbpark-')));
});

test('v4.5 MLB파크 베스트 표 폴백: 실시간 위젯이 없으면 TODAY BEST 표(제목·날짜)를 읽는다', () => {
  const html = `<table><tr><td>1</td><td class="t_left"><a href="https://mlbpark.donga.com/mp/b.php?b=bullpen&amp;id=202612230120773892&amp;m=view" alt="" class="txt">놀랍도록 조용한 곧 2주기 되는 사건</a></td><td class="t_left"><span class="nick">dybing</span></td><td><span class="date">2026-12-23</span></td></tr></table>`;
  const items = parseMlbpark(html);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'mlbpark-202612230120773892');
  assert.equal(items[0].title, '놀랍도록 조용한 곧 2주기 되는 사건');
  assert.equal(items[0].time, '2026-12-23');
  assert.equal(items[0].comments, null);
});

test('v4.8.1 와이고수: 실시간 표 행만, 공지·광고 제외, 엽게 통째 성인 분류 폐지(제목 성인어만) · ㅇㅎ 하드 제외 · 빈 조회수는 null', () => {
  const items = parseYgosu(fixture('ygosu-real.html'));
  assert.equal(items.length, 4); // ㅇㅎ 표시 글(2156514)은 isAdultNsfw 하드 필터로 제외
  assert.deepEqual(items.map((i) => i.id), [
    'ygosu-food-99011',
    'ygosu-food-99010',
    'ygosu-yeobgi-2156504',
    'ygosu-yeobgi-2156482',
  ]);
  const food = items[0];
  assert.equal(food.title, '더 미식 유니 짜장면');
  assert.equal(food.comments, 1);
  assert.equal(food.views, 252);
  assert.equal(food.votes, 3);
  assert.equal(food.sensitive, undefined);
  // 엽게 게시판이어도 제목에 성인 표현(섹스)이 있으면 adult — 평범한 엽게 글은 sensitive 없음
  const adult = items[2];
  assert.equal(adult.title, '진짜 카섹스 ㅎㄷㄷ');
  assert.equal(adult.url, 'https://ygosu.com/board/yeobgi/2156504/');
  assert.equal(adult.category, '엽게');
  assert.equal(adult.sensitive, true);
  assert.equal(adult.sensitiveKind, 'adult');
  const plain = items[3];
  assert.equal(plain.title, '일본 걸그룹 코스모시. MP4');
  assert.equal(plain.sensitive, undefined);
  assert.equal(plain.sensitiveKind, undefined);
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')));
  assert.ok(items.every((it) => !/\/notice\/|\/ad\/|real_article\/ad/.test(it.url)));
});

test('인스티즈: 이슈(pt) 실시간 차트만, 다른 슬라이드(name_enter 등) 링크 제외, 제목·댓글', () => {
  const items = parseInstiz(fixture('instiz-pt.html'));
  assert.equal(items.length, 14);
  const first = items[0];
  assert.equal(first.id, 'instiz-7939600');
  assert.equal(first.title, '허경환 청첩장');
  assert.equal(first.url, 'https://www.instiz.net/pt/7939600');
  assert.equal(first.comments, 9);
  assert.equal(items[1].comments, 40);
  assert.equal(items[8].comments, null); // 댓글 칸이 없는 글
  assert.ok(items.every((it) => /^https:\/\/www\.instiz\.net\/pt\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => !/^\d+\s/.test(it.title)), '순위 숫자가 제목에 남음');
});

test('SLR클럽 인기글: 분류 짧은 라벨 + 정치 글 sensitive 플래그, 댓글([N])·조회·추천', () => {
  const items = parseSlrclub(fixture('slrclub-hot.html'));
  assert.equal(items.length, 6);
  const first = items[0];
  assert.equal(first.id, 'slrclub-1476067');
  assert.equal(first.title, '장만원렌즈로 수직 위를 MF 로 찍을때 촛점이 원래 밀리나요?');
  assert.equal(first.url, 'https://www.slrclub.com/bbs/vx2.php?id=hot_article&no=1476067');
  assert.equal(first.comments, 5);
  assert.equal(first.views, 154);
  assert.equal(first.votes, 0);
  assert.equal(first.time, '15:22:58');
  assert.equal(first.category, '포럼');
  const politics = items.find((it) => it.id === 'slrclub-1476066');
  assert.equal(politics.category, '정치');
  assert.equal(politics.sensitive, true);
  assert.equal(politics.sensitiveKind, 'politics');
  assert.equal(politics.comments, 20);
});

test('웃긴대학: 행(tr id=li_chk_pds-번호) 단위, 제목·댓글·날짜·조회(첫 li_und)·추천(span.o)', () => {
  const items = parseHumoruniv(fixture('humoruniv-pds.html'));
  assert.equal(items.length, 3);
  const first = items[0];
  assert.equal(first.id, 'humoruniv-1437441');
  assert.equal(first.title, '성매매하지말고 그돈으로 자기관리하라는 일본남자');
  assert.equal(first.url, 'https://web.humoruniv.com/board/humor/read.html?table=pds&number=1437441');
  assert.equal(first.comments, 8);
  assert.equal(first.views, 2788);
  assert.equal(first.votes, 70);
  assert.equal(first.time, '2026-12-24 19:52');
  assert.equal(items[1].comments, 16);
});

test('다모앙: a.post-row 행 · .post-title(읽음 변형 포함) · [댓글] · 조회·공감·시각 (해외 차단 → 국내 수집)', () => {
  const items = parseDamoang(fixture('damoang-free.html'));
  assert.equal(items.length, 4);
  const first = items[0];
  assert.equal(first.id, 'damoang-7970168');
  assert.equal(first.title, '가난한 독거 앙의 오늘자 저녁');
  assert.equal(first.url, 'https://damoang.net/free/7970168');
  assert.equal(first.comments, 1);
  assert.equal(first.views, 5);
  assert.equal(first.votes, 0);
  assert.equal(first.time, '19:57');
  assert.equal(items[1].comments, null);
  assert.equal(items[2].title, '조성은 왠지 안 맞더니 이제 와서 탄핵 소추 철회?'); // post-title-read-dimmed
  assert.equal(items[2].comments, 3);
  const pol = items[2];
  assert.equal(pol.sensitive, true);
  assert.equal(pol.sensitiveKind, 'politics');
});

test('알구몬: /n/deal/<번호> 앵커 카드 · 제목(title 속성 우선) · 댓글 · 몇 분 전 · 핫딜 분류', () => {
  const items = parseAlgumon(fixture('algumon-deal.html'));
  assert.equal(items.length, 3);
  const first = items[0];
  assert.equal(first.id, 'algumon-10478213');
  assert.equal(first.title, '[쿠팡] 삼성 갤럭시 버즈3 프로 (219,000원) (무료배송)');
  assert.equal(first.url, 'https://www.algumon.com/n/deal/10478213');
  assert.equal(first.comments, 12);
  assert.equal(first.time, '3분 전');
  assert.equal(first.category, '핫딜');
  assert.equal(items[2].comments, 0);
  assert.equal(items[2].time, '1시간 전');
});

/* ─────────────────────────── v3.5 중복 병합 · 불용어 ─────────────────────────── */

test('v3.5 교차 사이트 중복 병합: 제목 유사도 80%↑ 또는 정규화 URL 동일 → 댓글/조회 높은 1개만 + alsoSites 병합', () => {
  const items = [
    { id: 'fm-1', site: 'fmkorea', title: '한국에서 충격 먹고 돌아갔던 “인체의 신비전” 작가', url: 'https://www.fmkorea.com/1', comments: 12, views: 900, votes: 30 },
    { id: 'ru-1', site: 'ruliweb', title: '한국에서 충격 먹고 돌아갔던 “인체의 신비전” 작가', url: 'https://bbs.ruliweb.com/best/board/300143/read/2', comments: 40, views: 300, votes: 5 },
    { id: 'cl-1', site: 'clien', title: '완전 다른 제목의 글', url: 'https://www.clien.net/service/board/park/77?utm_source=x&utm_medium=y', comments: 3, views: 100, votes: 1 },
    { id: 'bo-1', site: 'bobaedream', title: '이것은 조금 다른 제목', url: 'https://www.clien.net/service/board/park/77/', comments: 9, views: 50, votes: 2 },
    { id: 'dg-1', site: 'dogdrip', title: '아주 다른 이야기입니다', url: 'https://www.dogdrip.net/999', comments: 1, views: 2, votes: 0 },
    { id: 'dg-2', site: 'dogdrip', title: '아주 다른 이야기입니다', url: 'https://www.dogdrip.net/1000', comments: 5, views: 9, votes: 0 },
  ];
  const { items: out, merged } = mergeCrossSiteDuplicates(items);
  // 같은 사이트끼리(dg-1, dg-2)는 합치지 않는다
  assert.ok(out.some((it) => it.id === 'dg-1') && out.some((it) => it.id === 'dg-2'));
  // 제목 동일(인체의 신비전) → 댓글 많은 ruliweb 이 남고 fmkorea 는 alsoSites 로 병합
  assert.ok(!out.some((it) => it.id === 'fm-1'));
  const ru = out.find((it) => it.id === 'ru-1');
  assert.deepEqual(ru.alsoSites, ['fmkorea']);
  // 정규화 URL 동일(추적 파라미터·끝 슬래시 제거) → 댓글 많은 bobaedream 이 남고 clien 이 alsoSites
  assert.ok(!out.some((it) => it.id === 'cl-1'));
  const bo = out.find((it) => it.id === 'bo-1');
  assert.deepEqual(bo.alsoSites, ['clien']);
  assert.ok(merged.length === 2);
});

test('v3.5 alsoSites: 교차 병합으로 합쳐진 다른 출처 사이트도 화제 사이트 수에 센다', () => {
  const items = [
    { id: 'a', site: 'ruliweb', title: '전남대 총학생회장 사퇴 요구', alsoSites: ['fmkorea'] },
    { id: 'b', site: 'theqoo', title: '전남대 총학생회장 논란 이어지는 상황', alsoSites: [] },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'ruliweb', 'theqoo']);
  // 같은 2건에서 나온 키워드 중복 정리로 '전남대' 하나가 남는다 (2글자는 3곳 이상이라 인정)
  const t = topics.find((x) => x.keyword === '전남대');
  assert.ok(t, `전남대 토픽 없음: ${topics.map((x) => x.keyword).join(',')}`);
  assert.equal(t.count, 3); // ruliweb + fmkorea(alsoSites) + theqoo
  assert.deepEqual(t.sites, ['fmkorea', 'ruliweb', 'theqoo']);
});

test('v3.5 불용어: 고아원·메리크리스마스·남편이·선택적·싶어요 제외, 실제 이슈는 유지', () => {
  const items = [
    { id: 'a', site: 'dogdrip', title: '고아원 애새끼들 존나 순진하네' },
    { id: 'b', site: 'ruliweb', title: '고아원 출신이 괴롭힘을 극복하는 방법' },
    { id: 'c', site: 'instiz', title: '조금 강렬한 메리크리스마스 메리크리스마스' },
    { id: 'd', site: 'theqoo', title: '메리크리스마스 이벤트 당첨자 발표' },
    { id: 'e', site: 'clien', title: '남편이 밥을 안 해 줘서 화가 났어요' },
    { id: 'f', site: 'natepann', title: '남편이 주말마다 친구를 만나요' },
    { id: 'g', site: 'ruliweb', title: '선택적 지지하는 선거 제도에 대한 의견' },
    { id: 'h', site: 'theqoo', title: '선택적 복지를 둘러싼 논쟁' },
    { id: 'i', site: 'clien', title: '나는 이게 좋았으면 싶어요' },
    { id: 'j', site: 'dogdrip', title: '진짜 이렇게 됐으면 싶어요' },
    { id: 'k', site: 'fmkorea', title: '전남대 총학생회장 사퇴 요구' },
    { id: 'l', site: 'theqoo', title: '전남대 총학생회장 인터뷰' },
    { id: 'm', site: 'ruliweb', title: '동탄경찰서 성범죄 누명 사건' },
    { id: 'n', site: 'bobaedream', title: '동탄경찰서 성범죄 누명 사건 재조사' },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'clien', 'bobaedream']);
  const kws = topics.map((t) => t.keyword);
  for (const bad of ['고아원', '메리크리스마스', '남편이', '선택적', '싶어요']) {
    assert.ok(!kws.includes(bad), `오탐 토큰이 남음: ${bad} (${kws.join(',')})`);
  }
  for (const good of ['전남대', '동탄경찰서']) {
    assert.ok(kws.includes(good), `실제 이슈가 빠짐: ${good} (${kws.join(',')})`);
  }
});

test('v3.5 짧은 순수 영문 토큰: 3자 이하(pop·top·app)는 2곳 이상에 보여도 무시, 4자 이상(Brooks)만 인정', () => {
  const items = [
    { id: 'a', site: 'clien', title: 'POP ON BROOKS 신상 공개' },
    { id: 'b', site: 'theqoo', title: 'POP ON BROOKS 신상 공개' },
    { id: 'c', site: 'dogdrip', title: 'brooks 러닝화 후기' },
    { id: 'd', site: 'ruliweb', title: 'brooks 러닝화 사진' },
  ];
  const kws = applyCrossHot(items, ['clien', 'theqoo', 'dogdrip', 'ruliweb']).topics.map((t) => t.keyword);
  assert.ok(!kws.includes('pop'), `3자 영문 오탐: ${kws.join(',')}`);
  assert.ok(!extractTokens('POP ON BROOKS').has('pop'));
  assert.ok(extractTokens('POP ON BROOKS').has('brooks'));
  assert.ok(kws.includes('brooks'), `4자 이상 영문은 유지: ${kws.join(',')}`);
});

test('v4.2.1 불용어: 남을·내가·모든은 3곳 이상 제목에 있어도 지금 화제에서 제외', () => {
  const items = [
    { id: 'a', site: 'dogdrip', title: '모든 게 요염한 메이드 씨' },
    { id: 'b', site: 'ruliweb', title: '내년 부터 모든 청년 매년 문화비 10만원 지급' },
    { id: 'c', site: 'theqoo', title: '전국 모든 청년 매년 문화비 지원' },
    { id: 'd', site: 'ruliweb', title: '오딘 아들아 내가 힘을 내려주겠노라' },
    { id: 'e', site: 'theqoo', title: 'AI가 반란을 일으켜서 내가 노예가 된 후' },
    { id: 'f', site: 'natepann', title: '내가 아는 그녀는' },
    { id: 'g', site: 'ruliweb', title: '요즘 사람들이 남을 못 돕는 이유' },
    { id: 'h', site: 'clien', title: '2026년 올해의 사진, 역사에 남을 순간' },
    { id: 'i', site: '82cook', title: '2026년 역사에 남을 최고의 사진' },
    { id: 'j', site: 'fmkorea', title: '산타 클로스가 도착했다' },
    { id: 'k', site: 'theqoo', title: '산타 클로스 이벤트' },
    { id: 'l', site: 'ruliweb', title: '루돌프와 산타 이야기' },
  ];
  const { topics } = applyCrossHot(items, ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'clien', '82cook']);
  const kws = topics.map((t) => t.keyword);
  for (const bad of ['남을', '내가', '모든']) {
    assert.ok(!kws.includes(bad), `일반어가 지금 화제에 남음: ${bad} (${kws.join(',')})`);
    assert.ok(!extractTokens(bad).has(bad), `토큰 후보에서 빠져야 함: ${bad}`);
  }
  assert.ok(kws.includes('산타'), `실제 키워드는 유지: ${kws.join(',')}`);
});

test('v4.5.5 라이브 예시 카드 차단: 기본 samples=false, --samples 로만 켜지고 --no-samples 는 호환용', () => {
  assert.equal(parseArgs([]).samples, false);
  assert.equal(parseArgs(['--samples']).samples, true);
  assert.equal(parseArgs(['--no-samples']).samples, false);
  assert.equal(parseArgs(['--force']).force, true);
  assert.equal(parseArgs([]).force, false);
  assert.deepEqual(parseArgs(['--only=fmkorea,dogdrip']).only, ['fmkorea', 'dogdrip']);
});

test('v4.5.5 fmkorea 쿨다운: 성공 후 60분 간격, 차단 시 60분→120분 상한 백오프', () => {
  const cd = { okIntervalMs: 3600000, blockBackoffMs: 3600000, maxBackoffMs: 7200000 };
  const T = '2026-12-24T22:15:05.000Z';
  const at = Date.parse(T);
  // 직전 성공 → 60분 뒤까지 쉼
  assert.equal(cooldownUntilMs(cd, { ok: true, checkedAt: T }), at + 3600000);
  // 직전 435: 연속 1회(또는 예전 feed.json 처럼 streak 없음) → 60분
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 1 }), at + 3600000);
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: 435 }), at + 3600000);
  // 연속 2회 → 120분, 3회 이상은 상한 120분 유지
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 2 }), at + 7200000);
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: 435, blockedStreak: 5 }), at + 7200000);
  assert.equal(blockBackoffMs(cd, 1), 3600000);
  assert.equal(blockBackoffMs(cd, 2), 7200000);
  // cooldownUntil 이 저장돼 있으면 그 값 그대로
  const until = '2026-12-24T23:30:00.000Z';
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: 435, cooldownUntil: until }), Date.parse(until));
  // 차단이 아닌 실패(타임아웃 등)는 쿨다운 없음 · 쿨다운 설정 없는 사이트도 없음
  assert.equal(cooldownUntilMs(cd, { ok: false, checkedAt: T, httpStatus: null }), 0);
  assert.equal(cooldownUntilMs(null, { ok: true, checkedAt: T }), 0);
});

test('v4.5.6 제목 끝 중복 괄호 태그 정리: (무료) (무료) → (무료)', () => {
  assert.equal(dedupeTitleTags('[에픽게임즈] Sea of Stars: Sunset Edition (무료) (무료)'), '[에픽게임즈] Sea of Stars: Sunset Edition (무료)');
  assert.equal(dedupeTitleTags('제목 (무료)(무료)(무료)'), '제목 (무료)');
  assert.equal(dedupeTitleTags('제목 (무료) (할인)'), '제목 (무료) (할인)');
  assert.equal(dedupeTitleTags('제목 (무료)'), '제목 (무료)');
  // 에펨 파서 결과에도 바로 적용
  const html = '<ul><li><h3 class="title"><a href="/1234567890"><span class="ellipsis-target">[에픽게임즈] Sea of Stars: Sunset Edition (무료) (무료)</span></a></h3></li></ul>';
  const items = parseFmkorea(html);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, '[에픽게임즈] Sea of Stars: Sunset Edition (무료)');
});

test('v4.5.6 curl 응답 파싱: 마지막 __HTTP_STATUS__:200 마커로 상태·본문 분리 → parseFmkorea', () => {
  const html = fixture('fmkorea-best.html');
  const stdout = Buffer.concat([Buffer.from(html, 'utf8'), Buffer.from('\n__HTTP_STATUS__:200')]);
  const out = parseCurlOutput(stdout);
  assert.equal(out.status, 200);
  assert.equal(out.bytes, Buffer.byteLength(html, 'utf8'));
  assert.equal(out.text, html);
  assert.equal(parseFmkorea(out.text).length, 4);
  // 차단 상태(435)도 상태 코드 그대로 읽는다
  const blocked = parseCurlOutput(Buffer.from('<html>에펨코리아 보안 시스템</html>\n__HTTP_STATUS__:435'));
  assert.equal(blocked.status, 435);
  // 본문에 같은 문자열이 있어도 마지막 마커를 쓴다 · 마커가 없으면 null
  assert.equal(parseCurlOutput(Buffer.from('a__HTTP_STATUS__:999 b\n__HTTP_STATUS__:200')).status, 200);
  assert.equal(parseCurlOutput(Buffer.from('<html>200</html>')), null);
});

/* ─────────────────────────── v4.5.9 신규 2곳 파서 (블라인드 · 이토랜드 HIT) ─────────────────────────── */

test('v4.5.9 블라인드: div.article 에서 광고 행 제외, 토픽·제목·좋아요·댓글·조회수(24K) 병합, 이미지 라벨 제거', () => {
  const items = parseTeamblind(fixture('teamblind-home.html'));
  assert.equal(items.length, 12); // 16개 article − 광고 1 − 중복 2쌍 − NSFW 1
  assert.ok(items.every((it) => /^teamblind-[a-z0-9]+$/.test(it.id)));
  assert.ok(items.every((it) => it.url.startsWith('https://www.teamblind.com/kr/post/')));
  assert.ok(items.every((it) => !/광고|coupang|이미지 첨부글/.test(it.title)), '광고 행·아이콘 라벨이 남음');
  assert.ok(items.every((it) => it.time === null), '목록에 작성 시각이 없어 time 은 null');
  // 인기순 1위: 토픽 베스트의 좋아요·댓글 + 주제 목록의 조회수를 합친 글
  const top = items[0];
  assert.equal(top.id, 'teamblind-zck6x0gz');
  assert.equal(top.title, '데이트비용 반반하는 남자는');
  assert.equal(top.category, '썸·연애');
  assert.equal(top.comments, 172);
  assert.equal(top.votes, 95);
  assert.equal(top.views, 6675);
  // 24K → 24000 · 19K → 19000
  assert.equal(items.find((it) => it.id === 'teamblind-mfm5dqys').views, 24000);
  assert.equal(items.find((it) => it.id === 'teamblind-zqpis3ly').views, 19000);
  // 제목 안 아이콘 라벨(<i class="ico ico-img"><em class="blind">이미지 첨부글</em></i>) 제거
  assert.equal(items.find((it) => it.id === 'teamblind-tuh8xr0m').title, '어깨완 멜크크🎄🎄');
  assert.equal(items.find((it) => it.id === 'teamblind-tuh8xr0m').comments, 197);
  // Blind Alter(지표 없음) + 주제 목록(조회수) 중복 → 조회수만 채워 합침
  assert.equal(items.find((it) => it.id === 'teamblind-gi7a8cfw').views, 53);
  // 지표가 없는 글은 맨 뒤
  assert.equal(items[items.length - 1].id, 'teamblind-6pivgjo1');
  assert.equal(items[items.length - 1].comments, null);
  // 하드 필터: 성인 표시 제목('나 섹시한 남자 좋아하네') 제외
  assert.ok(!items.some((it) => /섹시한 남자/.test(it.title)));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category)));
});

test('v4.5.9 이토랜드 HIT: 목록 li 파싱 + ★성인·약후 하드 필터(제목·태그) — 7건 제외 6건 유지', () => {
  const items = parseEtoland(fixture('etoland-hit.html'));
  assert.equal(items.length, 6); // 13개 글 − NSFW 7건 (스켈레톤 li 는 글 0건으로 무시)
  assert.deepEqual(items.map((it) => it.id), [
    'etoland-9689197', // 핫딜 행 (태그 없음 · 하트/눈 아이콘 숫자)
    'etoland-9690938', // 게임
    'etoland-9690760', // 유머
    'etoland-9688543', // 유머
    'etoland-9689211', // 핫딜 [핫딜] 태그
    'etoland-9690619', // 유머
  ]);
  // 핫딜 행: 태그 없이 하트(추천)·눈(조회) 아이콘 숫자 → category '핫딜', 22시간전
  const hot = items[0];
  assert.equal(hot.title, '선착순특가) 윔지스 밸류백 천연덴탈껌 강아지, 악어 S, 360g, 1개');
  assert.equal(hot.category, '핫딜');
  assert.equal(hot.comments, 35);
  assert.equal(hot.votes, 31);
  assert.equal(hot.views, 358);
  assert.equal(hot.time, '22시간 전');
  // 일반 행: 제목·댓글·조회·추천·상대시각·[태그]
  const poe = items[1];
  assert.equal(poe.title, 'POE2 시작 했는데, 엄청 어렵네요.');
  assert.equal(poe.url, 'https://etoland.co.kr/hit/freebbs/view/poe2-%EC%8B%9C%EC%9E%91-%ED%96%88%EB%8A%94%EB%8D%B0-%EC%97%84%EC%B2%AD-%EC%96%B4%EB%A0%B5%EB%84%A4%EC%9A%94-9690938');
  assert.equal(poe.category, '게임');
  assert.equal(poe.comments, 12);
  assert.equal(poe.views, 622);
  assert.equal(poe.votes, 5);
  assert.equal(poe.time, '1분 전');
  // [약후] 태그 글(제목에 성인 단어가 없어도)과 성인성 제목 모두 완전히 빠진다
  const joined = items.map((it) => `${it.title} ${it.category}`).join('\n');
  for (const bad of [/약후/, /그라비아/, /G컵/, /자위/, /섹시/, /골반/, /슴으로/]) {
    assert.ok(!bad.test(joined), `성인 글 잔존: ${bad}`);
  }
  for (const droppedId of ['etoland-9689754', 'etoland-9689912', 'etoland-9687712', 'etoland-9690459', 'etoland-9687272', 'etoland-9690600']) {
    assert.ok(!items.some((it) => it.id === droppedId), `필터돼야 할 글: ${droppedId}`);
  }
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category)));
});

test('v4.5.9 성인·NSFW 필터: 표시어 26개(꼴은 꼴림·꼴려 활용형만 + v4.8.1 빈유·러브호텔·AV + v4.8.4 창녀·치마속 + v4.8.5 은꼴·거유) 모두 잡고, 일반 제목은 통과 (App Store 1.2)', () => {
  const words = ['약후', 'ㅇㅎ', '후방', '19금', '성인', '그라비아', '자위', '섹시', 'G컵', '노출', '야짤', '야동', '몸매', '비키니', '가슴', '골반', '란제리', '속옷', '빈유', '러브호텔', 'AV배우', 'AV 딸롱', '창녀', '치마속', '은꼴', '거유'];
  assert.equal(NSFW_ADULT_WORDS.length, 26);
  assert.ok(NSFW_ADULT_RE instanceof RegExp);
  for (const w of words) assert.equal(isAdultNsfw(`오늘의 글 ${w} 입니다`), true, `필터 누락: ${w}`);
  assert.equal(isAdultNsfw('G 컵 산타'), true); // 띄어쓰기 변형
  // '꼴' 은 꼴리다 활용형만 잡는다 ('닮은 꼴'·'꼴찌' 같은 일상어 오탐 방지)
  for (const bad of ['꼴림 주의', '꼴려서 미치겠다', '꼴린다 진짜']) assert.equal(isAdultNsfw(bad), true, `필터 누락: ${bad}`);
  for (const ok of ['떠오르는 한가인 닮은 꼴 아이돌', '꼴찌 탈출기', '꼴값 하지마']) assert.equal(isAdultNsfw(ok), false, `오탐: ${ok}`);
  assert.equal(isAdultNsfw('평범한 제목', '약후'), true); // 태그만 성인 표시인 글
  // v4.8.1 오탐 가드 — 일상어 안에 숨은 성인 단어는 거르지 않는다
  for (const ok of ['직화 닭가슴살 패키지', '합성인줄 알았네', '오피스텔 1년 계약후에는', '노출고정 후 초점이동시 노출변경 문의']) {
    assert.equal(isAdultNsfw(ok, '유머'), false, `오탐: ${ok}`);
  }
  for (const ok of ['POE2 시작 했는데, 엄청 어렵네요.', '인도 사원의 신자들을 위한 목욕장소', '선착순특가) 완도산 파래김, 100매, 1팩', '요즘 고기집에 손님이 없는 이유가..', '집에서 신발 벗는 문화 때문에 싸우고 있다는 미국.']) {
    assert.equal(isAdultNsfw(ok, '유머'), false, `오탐: ${ok}`);
  }
});

/* ─────────────────────────── v4.6.0 신규 5곳 파서 (쿨엔조이 · 다모앙 베스트 · 어미새 · 퀘이사존 · 오늘의유머) ─────────────────────────── */

test('v4.6.0 쿨엔조이: ul.na-table li 행 — 말머리 [네이버] 제목 유지 · 분류 div#abcd · 댓글 [N](링크가 감싼 행 포함) · 조회 · 추천 · 등록일', () => {
  const items = parseCoolenjoy(fixture('coolenjoy-jirum.html'));
  assert.equal(items.length, 9);
  assert.deepEqual(items.map((it) => it.id), [
    'coolenjoy-3599948', 'coolenjoy-3609549', 'coolenjoy-3609546', 'coolenjoy-3609540', 'coolenjoy-3609400',
    'coolenjoy-3609244', 'coolenjoy-3609203', 'coolenjoy-3609025', 'coolenjoy-3608954',
  ]);
  assert.ok(items.every((it) => /^https:\/\/coolenjoy\.net\/bbs\/jirum\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.comments != null && it.views != null && it.votes != null && it.time != null));
  const first = items[0];
  assert.equal(first.title, '[네이버] 최대 78% 홀리데이+세일 카멜마운트·카멜·핏쳐 인기 제품 감사 특가 (~12/24)');
  assert.equal(first.category, '기타');
  assert.equal(first.comments, 28);
  assert.equal(first.views, 8971);
  assert.equal(first.votes, 3);
  assert.equal(first.time, '12.10');
  // 댓글 수가 <a> 링크로 감싸인 행 ([<a ...>6</a>]) 도 숫자만 뽑는다
  const linked = items.find((it) => it.id === 'coolenjoy-3609549');
  assert.equal(linked.comments, 6);
  assert.equal(linked.category, 'PC관련');
  assert.equal(linked.time, '20:26');
  assert.equal(linked.title, '[알리] Edifier MR4 스튜디오 모니터 2.0 스피커 (블랙, 화이트)');
  assert.equal(linked.views, 583);
  assert.equal(linked.votes, 3);
  assert.equal(items.find((it) => it.id === 'coolenjoy-3609244').category, '게임');
  assert.equal(items.find((it) => it.id === 'coolenjoy-3609203').category, '의류잡화');
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
});

test('v4.6.0 다모앙 베스트: ol.divide-border li 30행 — 주간 인기 순 · 제목 · 게시판 free→자유 · 지표 없음(전부 null) · 정치 글 sensitive', () => {
  const items = parseDamoangBest(fixture('damoang-best.html'));
  assert.equal(items.length, 30);
  assert.equal(items[0].id, 'damoang-7957964');
  assert.equal(items[0].title, '권고 사직을 받았습니다.');
  assert.equal(items[0].url, 'https://damoang.net/free/7957964');
  assert.equal(items[0].category, '자유');
  assert.equal(items[0].comments, null);
  assert.equal(items[0].views, null);
  assert.equal(items[0].votes, null);
  assert.equal(items[0].time, null);
  assert.equal(items[29].id, 'damoang-7954922');
  assert.ok(items.every((it) => /^damoang-\d+$/.test(it.id) && it.url.startsWith('https://damoang.net/free/')));
  // 정치·민감 분류는 앱 '정치·민감 글 숨기기'가 거른다 (수집은 그대로)
  const pol = items.find((it) => it.title.includes('이재명은 정치 도박을'));
  assert.equal(pol.sensitive, true);
  assert.equal(pol.sensitiveKind, 'politics');
  assert.ok(items.some((it) => it.sensitive === true));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
});

test('v4.6.0 어미새: table._listA — tr.notice(공지·고정 인기글)와 AD 행 제외, 말머리·제목·댓글·날짜·조회·추천', () => {
  const items = parseEomisae(fixture('eomisae-fe.html'));
  assert.equal(items.length, 18); // 공지 2 · 고정 인기 3 · AD 1 제외 → 일반 18행
  assert.equal(items[0].id, 'eomisae-217727772');
  assert.equal(items[0].title, '(추천) 이 패딩 어떤가요..?');
  assert.equal(items[0].category, '패션');
  assert.equal(items[0].comments, 2);
  assert.equal(items[0].views, 339);
  assert.equal(items[0].votes, 0);
  assert.equal(items[0].time, '12.26');
  assert.equal(items[0].url, 'https://eomisae.co.kr/fe/217727772');
  assert.ok(items.every((it) => !/공지|게시판 공통 규정|레벨, 포인트/.test(it.title)), '공지가 섞임');
  assert.ok(items.every((it) => !items.some((o) => o !== it && o.id === it.id)));
  // 댓글 링크가 없는 글은 comments null · 조회/추천은 그대로
  const noCmt = items.find((it) => it.id === 'eomisae-217597969');
  assert.equal(noCmt.comments, null);
  assert.equal(noCmt.views, 130);
  assert.equal(noCmt.votes, 5);
  assert.equal(items.find((it) => it.id === 'eomisae-217704067').comments, 15);
  assert.equal(items.find((it) => it.id === 'eomisae-217704067').votes, 18);
  assert.equal(items.find((it) => it.id === 'eomisae-217500451').category, '잡담');
  assert.ok(items.every((it) => /^https:\/\/eomisae\.co\.kr\/fe\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.category === '패션' || it.category === '잡담'));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
});

test('v4.6.0 퀘이사존 핫딜: v2-list-row — 파트너 핫딜(광고) 제외 · 분류·제목·댓글·추천·조회(1.3천→1300)·시각 · 종료 글 포함', () => {
  assert.equal(parseQuasarCount('1.3천'), 1300);
  assert.equal(parseQuasarCount('5.3천'), 5300);
  assert.equal(parseQuasarCount('214'), 214);
  assert.equal(parseQuasarCount(''), null);
  const items = parseQuasarzone(fixture('quasarzone-saleinfo.html'));
  assert.equal(items.length, 8); // 10행 중 파트너 핫딜(광고) 2행 제외
  assert.deepEqual(items.map((it) => it.id), [
    'quasarzone-2011590', 'quasarzone-2011589', 'quasarzone-2011567', 'quasarzone-2011556',
    'quasarzone-2011554', 'quasarzone-2011512', 'quasarzone-2011468', 'quasarzone-2011458',
  ]);
  const first = items[0];
  assert.equal(first.title, '[지마켓] 구이용 1.5cm 두께 듀록 삼겹살 500g 2팩 (총 1kg) (12,930원 / 무료...');
  assert.equal(first.category, '생활/식품');
  assert.equal(first.comments, 0);
  assert.equal(first.views, 214);
  assert.equal(first.votes, 0);
  assert.equal(first.time, '41분 전');
  assert.equal(first.url, 'https://quasarzone.com/bbs/qb_saleinfo/views/2011590');
  assert.equal(items[1].votes, 2);
  assert.equal(items[1].time, '44분 전');
  // 조회 '1.3천' → 1300 · '5.3천' → 5300
  const kCount = items.find((it) => it.id === 'quasarzone-2011567');
  assert.equal(kCount.views, 1300);
  assert.equal(kCount.comments, 1);
  assert.equal(kCount.votes, 2);
  assert.equal(kCount.time, '2시간 전');
  assert.equal(items.find((it) => it.id === 'quasarzone-2011512').views, 5300);
  assert.equal(items.find((it) => it.id === 'quasarzone-2011458').votes, 52);
  assert.equal(items.find((it) => it.id === 'quasarzone-2011458').time, '22시간 전');
  // '종료'(is-done) 표시가 붙은 거래도 실제 글이므로 포함 · 파트너(광고) 링크는 0건
  assert.equal(items.find((it) => it.id === 'quasarzone-2011468').views, 1600);
  assert.ok(items.every((it) => /^https:\/\/quasarzone\.com\/bbs\/qb_saleinfo\/views\/\d+$/.test(it.url)));
  assert.ok(!items.some((it) => it.url.includes('qb_partnersaleinfo')), '파트너 핫딜 광고가 들어옴');
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
});

test('v4.6.0 오늘의유머: table.table_list — 광고 행 제외 · 게시판 이름(유머자료/시사) · 댓글·조회·추천·날짜', () => {
  const items = parseTodayhumor(fixture('todayhumor-bestofbest.html'));
  assert.equal(items.length, 30); // 유머자료 21 · 시사 9
  assert.equal(items[0].id, 'todayhumor-484310');
  assert.equal(items[0].title, '사회생활에 눈뜬 MZ세대 근황');
  assert.equal(items[0].category, '유머자료');
  assert.equal(items[0].comments, 21);
  assert.equal(items[0].views, 6663);
  assert.equal(items[0].votes, 80);
  assert.equal(items[0].time, '26/12/26 03:16');
  assert.equal(items[0].url, 'https://www.todayhumor.co.kr/board/view.php?table=bestofbest&no=484310');
  assert.equal(items[1].title, '크기 비교.jpg');
  assert.equal(items.find((it) => it.id === 'todayhumor-484307').category, '시사');
  assert.equal(items.find((it) => it.id === 'todayhumor-484307').comments, 29);
  assert.equal(items.filter((it) => it.category === '유머자료').length, 21);
  assert.equal(items.filter((it) => it.category === '시사').length, 9);
  assert.ok(items.every((it) => /^todayhumor-\d+$/.test(it.id) && it.url.startsWith('https://www.todayhumor.co.kr/board/view.php?table=bestofbest&no=')));
  assert.ok(items.every((it) => it.comments != null && it.views != null && it.votes != null));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  // 표 안의 광고 행(tr 없음·list_ad) 은 들어오지 않는다
  assert.ok(!items.some((it) => /googletag|div-gpt-ad/.test(it.title)));
});

/* ─────────────────────────── v4.6.0 국내 IP 전용 5곳 — 해외 IP 차단은 skipped(건너뜀)로 직전 수집분 유지 ─────────────────────────── */

test('v4.8.5 사이트 정의 28곳: 신규 디시인사이드는 끝에 추가 · 아카라이브·딜바다 그대로 · 리멤버는 베스트글 20건 수집으로 allowEmpty 제거', () => {
  const sites = buildSites();
  assert.equal(sites.length, 28);
  assert.deepEqual(sites.map((s) => s.id), [
    'fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'ppomppu', 'clien', 'bobaedream', 'instiz', 'mlbpark',
    'inven', '82cook', 'slrclub', 'humoruniv', 'ygosu', 'teamblind', 'etoland',
    'coolenjoy', 'damoang', 'eomisae', 'quasarzone', 'todayhumor',
    'geeknews', 'okky', 'remember', 'arcalive', 'dealbada', 'dcinside',
  ]);
  const byId = Object.fromEntries(sites.map((s) => [s.id, s]));
  assert.equal(byId.coolenjoy.group, 'hotdeal');
  assert.equal(byId.quasarzone.group, 'hotdeal');
  assert.equal(byId.dealbada.group, 'hotdeal');
  assert.equal(byId.arcalive.group, 'humor');
  assert.equal(byId.dcinside.group, 'humor');
  for (const id of ['damoang', 'eomisae', 'todayhumor', 'geeknews', 'okky', 'remember']) assert.equal(byId[id].group, 'humor');
  for (const id of ['coolenjoy', 'damoang', 'eomisae', 'todayhumor']) {
    assert.equal(byId[id].skipOnBlock, true, `${id} skipOnBlock`);
    assert.ok(/^https:\/\//.test(byId[id].url), `${id} url`);
  }
  // v4.8.3 — 퀘이사존은 화면 밖 Chrome/Edge 브라우저 수집(국내 IP 전용 skipOnBlock 없음 · 1페이지 · 쿨다운 120→240분)
  assert.equal(byId.quasarzone.skipOnBlock, undefined, 'quasarzone skipOnBlock 없음');
  assert.equal(byId.quasarzone.pages, undefined, 'quasarzone 1페이지 유지');
  assert.deepEqual(byId.quasarzone.cooldown, { okIntervalMs: 120 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 });
  assert.equal(byId.coolenjoy.url, 'https://coolenjoy.net/bbs/jirum');
  assert.equal(byId.damoang.url, 'https://damoang.net/best');
  assert.equal(byId.eomisae.url, 'https://eomisae.co.kr/fe');
  assert.equal(byId.quasarzone.url, 'https://quasarzone.com/bbs/qb_saleinfo');
  assert.equal(byId.todayhumor.url, 'https://www.todayhumor.co.kr/board/list.php?table=bestofbest');
  // v4.6.2 긱뉴스·OKKY · v4.6.6 리멤버 — 해외 IP에서도 200(실측) 이므로 skipOnBlock 없음 · v4.8.1 긱뉴스는 HTML 1~3페이지 추가(pages 3)
  assert.equal(byId.geeknews.url, 'https://news.hada.io/rss/news');
  assert.equal(byId.okky.url, 'https://okky.kr/');
  assert.equal(byId.remember.url, 'https://community.rememberapp.co.kr/main');
  assert.equal(byId.remember.name, '리멤버 커뮤니티');
  assert.equal(byId.remember.short, '리멤버');
  // v4.8.4 신규 2곳 — 아카라이브(베스트 라이브 · humor) · 딜바다(국내핫딜 · hotdeal) · 둘 다 1~3페이지
  assert.equal(byId.arcalive.url, 'https://arca.live/b/live');
  assert.equal(byId.arcalive.name, '아카라이브');
  assert.equal(byId.arcalive.short, '아카');
  assert.equal(byId.arcalive.pages, 3);
  assert.equal(byId.arcalive.skipOnBlock, undefined, 'arcalive skipOnBlock 없음');
  assert.equal(byId.dealbada.url, 'https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic');
  assert.equal(byId.dealbada.name, '딜바다');
  assert.equal(byId.dealbada.short, '딜바다');
  assert.equal(byId.dealbada.pages, 3);
  assert.equal(byId.dealbada.skipOnBlock, undefined, 'dealbada skipOnBlock 없음');
  assert.equal(typeof byId.arcalive.collect, 'function');
  assert.equal(typeof byId.dealbada.collect, 'function');
  // v4.8.5 신규 1곳 — 디시인사이드(실시간 베스트 · humor) · v4.8.6 부터 Chrome/Edge 브라우저 수집 1페이지(성공 90분 · 챌린지 120→240분 백오프)
  assert.equal(byId.dcinside.url, 'https://gall.dcinside.com/board/lists/?id=dcbest');
  assert.equal(byId.dcinside.name, '디시인사이드');
  assert.equal(byId.dcinside.short, '디시');
  assert.equal(byId.dcinside.pages, undefined, 'dcinside 브라우저 1페이지');
  assert.equal(byId.dcinside.skipOnBlock, undefined, 'dcinside skipOnBlock 없음');
  assert.deepEqual(byId.dcinside.cooldown, { okIntervalMs: 90 * 60 * 1000, blockBackoffMs: 120 * 60 * 1000, maxBackoffMs: 240 * 60 * 1000 });
  assert.equal(typeof byId.dcinside.collect, 'function');
  assert.equal(byId.geeknews.pages, 3);
  assert.equal(byId.geeknews.skipOnBlock, undefined, 'geeknews skipOnBlock 없음');
  for (const id of ['okky', 'remember']) {
    assert.equal(byId[id].skipOnBlock, undefined, `${id} skipOnBlock 없음`);
    assert.equal(byId[id].pages, undefined, `${id} 1페이지 유지`);
  }
  assert.equal(typeof byId.geeknews.collect, 'function');
  assert.equal(typeof byId.okky.collect, 'function');
  assert.equal(typeof byId.remember.collect, 'function');
  // 2026-12-29 — 리멤버 베스트글 20건을 댓글 유무와 관계없이 수집하게 되어 정상 0건 예외(allowEmpty)가 필요 없어졌다 (28곳 모두 없음)
  assert.ok(sites.every((s) => s.allowEmpty === undefined));
  // 기존 17곳은 skipOnBlock 없음 (해외 IP 차단을 기존 실패/쿨다운 방식 그대로)
  assert.ok(sites.slice(0, 17).every((s) => s.skipOnBlock === undefined));
});

test('v4.6.0 해외 IP 차단 판정: 403·타임아웃·0B·네트워크 오류는 건너뜀, 200 응답에 글 0건(마크업 변경)은 진짜 실패', () => {
  assert.equal(isDomesticBlockError({ httpStatus: 403, message: 'HTTP 403 접근 차단' }), true);
  assert.equal(isDomesticBlockError({ httpStatus: 430, message: 'HTTP 430 보안 챌린지' }), true);
  assert.equal(isDomesticBlockError({ httpStatus: 503, message: 'HTTP 503' }), true);
  assert.equal(isDomesticBlockError({ httpStatus: 200, bytes: 0, message: '빈 응답 (HTTP 200, 0 bytes)' }), true);
  assert.equal(isDomesticBlockError({ message: '시간 초과 (15초 무응답)' }), true); // 쿨엔조이 · 해외 IP TCP 타임아웃
  assert.equal(isDomesticBlockError({ message: '네트워크 오류: ECONNRESET' }), true);
  assert.equal(isDomesticBlockError({ skip: true, message: '보안 확인 페이지 응답 (Cloudflare challenge)' }), true);
  // 진짜 실패는 건너뛰지 않는다
  assert.equal(isDomesticBlockError({ httpStatus: 200, bytes: 42131, message: '페이지는 응답했지만 게시글 0건 (마크업 변경 가능성)' }), false);
  assert.equal(isDomesticBlockError({ httpStatus: 404, bytes: 1200, message: 'HTTP 404 오류' }), false);
  assert.equal(isDomesticBlockError(null), false);
});

test('v4.6.0 건너뜀(skipped): 직전 수집분이 있으면 ok:true · stale 유지, 없으면 ok:false (지그재그 패턴)', () => {
  const site = { id: 'coolenjoy', name: '쿨엔조이', url: 'https://coolenjoy.net/bbs/jirum' };
  const prevItems = [
    { id: 'coolenjoy-3609549', site: 'coolenjoy', title: 'A', url: 'https://coolenjoy.net/bbs/jirum/3609549', comments: 6, views: 583, votes: 3, time: '20:26', category: 'PC관련', rank: 1, siteName: '쿨엔조이', short: '쿨엔', group: 'hotdeal', hotdeal: true, collectedAt: '2026-12-26T13:45:00.000Z' },
    { id: 'coolenjoy-3609546', site: 'coolenjoy', title: 'B', url: 'https://coolenjoy.net/bbs/jirum/3609546', comments: 5, views: 526, votes: 2, time: '20:15', category: 'PC관련', rank: 2, siteName: '쿨엔조이', short: '쿨엔', group: 'hotdeal', hotdeal: true, collectedAt: '2026-12-26T13:45:00.000Z' },
  ];
  const err = Object.assign(new Error('HTTP 403 접근 차단'), { httpStatus: 403, bytes: 5224, hint: 'Cloudflare 챌린지 응답 — 국내 IP(갤럭시북)에서 다시 확인' });
  const kept = buildSkipOutcome({ site, err, prevItems, checkedAt: '2026-12-26T14:45:00.000Z', prevUpdatedAt: '2026-12-26T13:45:00.000Z', ms: 33 });
  assert.equal(kept.status.ok, true); // 실패가 아니라 '건너뜀'
  assert.equal(kept.status.skipped, true);
  assert.equal(kept.status.stale, true);
  assert.equal(kept.status.carriedOver, 2);
  assert.equal(kept.status.count, 0);
  assert.equal(kept.status.error, null);
  assert.equal(kept.status.httpStatus, 403);
  assert.equal(kept.carried.length, 2);
  assert.deepEqual(kept.carried.map((it) => it.id), ['coolenjoy-3609549', 'coolenjoy-3609546']);
  assert.ok(kept.carried.every((it) => it.stale === true && it.collectedAt === '2026-12-26T13:45:00.000Z'));
  assert.equal(kept.carried[0].comments, 6); // 지표·순위 그대로 보존
  assert.equal(kept.carried[0].rank, 1);
  assert.equal(kept.carried[0].hotdeal, true);

  const none = buildSkipOutcome({ site, err, prevItems: [], checkedAt: '2026-12-26T14:45:00.000Z' });
  assert.equal(none.status.ok, false);
  assert.equal(none.status.skipped, true);
  assert.equal(none.status.stale, false);
  assert.equal(none.status.carriedOver, 0);
  assert.equal(none.status.count, 0);
  assert.ok(String(none.status.error).includes('403'));
  assert.equal(none.carried.length, 0);
});

test('v4.6.0 보안 확인(챌린지) 페이지 판정: 실제 목록 페이지의 Turnstile 위젯·주석은 챌린지가 아니다 (다모앙 244KB 오탐 방지)', () => {
  // 200 응답 챌린지 페이지 (Cloudflare 'Just a moment...' · 퀘이사존 보안 확인 페이지)
  assert.equal(looksChallengePage('<html><head><title>Just a moment...</title></head><body><script src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform/x.js"></script></body></html>', 300), true);
  assert.equal(looksChallengePage('<html><head><title>접속 전에 보안 확인이 필요합니다 | 퀘이사존</title></head><body>…</body></html>', 51000), true);
  assert.equal(looksChallengePage('<html><head><title>오늘의유머 -</title></head><body>Just a moment... cf-chl</body></html>', 2000), true);
  // 실제 목록 페이지: 244KB 다모앙 HTML 은 head 주석에 'Turnstile' 이 있어도 챌린지 페이지가 아니다
  const big = `<html><head><title>2026년 51주 인기글 - 다모앙</title><!-- 반드시 Turnstile · 광고 로더 보다 먼저 와야 한다 --></head><body>${'x'.repeat(3000)}</body></html>`;
  assert.equal(looksChallengePage(big, 244493), false);
  // 픽스처(실제 목록 페이지 마크업) 도 전부 챌린지가 아니다
  for (const f of ['coolenjoy-jirum.html', 'damoang-best.html', 'eomisae-fe.html', 'quasarzone-saleinfo.html', 'todayhumor-bestofbest.html']) {
    const html = fixture(f);
    assert.equal(looksChallengePage(html, Buffer.byteLength(html)), false, `오탐: ${f}`);
  }
});

test('v4.6.0 국내 전용 curl 폴백 인자: 갤럭시북에서 5곳 모두 200 실측된 curl 명령 그대로 (-A Mozilla/5.0 Chrome/131 · 추가 헤더 없음)', () => {
  assert.equal(DOMESTIC_CURL_UA, 'Mozilla/5.0 Chrome/131');
  const args = domesticCurlArgs('https://damoang.net/best');
  assert.equal(args[0], '-s');
  assert.ok(args.includes('-L'));
  assert.ok(args.includes('-m') || args.includes('--max-time'));
  const ui = args.indexOf('-A');
  assert.ok(ui >= 0 && args[ui + 1] === 'Mozilla/5.0 Chrome/131');
  assert.equal(args.includes('-H'), false, '실측 명령에는 -H 헤더가 없었다');
  assert.equal(args.includes('--compressed'), false);
  assert.equal(args[args.length - 1], 'https://damoang.net/best');
  // 쿼리스트링이 있는 오늘의유머 URL 도 그대로 끝 인자로
  assert.equal(domesticCurlArgs('https://www.todayhumor.co.kr/board/list.php?table=bestofbest').at(-1), 'https://www.todayhumor.co.kr/board/list.php?table=bestofbest');
});

/* ───────────── v4.6.1 글 수 확장: 사이트당 상한 80건 · 공개 목록 1~3페이지 순차 수집 ───────────── */
const mkItem = (id) => ({ id, title: `글 ${id}` });

test('v4.6.1 사이트 상한 80건 · 최대 3페이지 · 페이지 이어받기 대상 사이트', () => {
  assert.equal(SITE_CAP, 80);
  assert.equal(MAX_PAGES, 3);
  const byId = Object.fromEntries(buildSites().map((s) => [s.id, s]));
  // 1~3페이지 순차 수집 대상 (실측·국내 HTML에서 페이지 파라미터 확인된 곳) — v4.8.1 에서 geeknews 추가 · v4.8.3 에서 quasarzone 은 화면 밖 브라우저 1페이지로 이동
  for (const id of ['dogdrip', 'ruliweb', 'theqoo', 'natepann', 'clien', 'bobaedream', 'inven', '82cook', 'slrclub', 'humoruniv', 'ygosu', 'etoland', 'coolenjoy', 'eomisae', 'todayhumor', 'geeknews', 'arcalive', 'dealbada']) {
    assert.equal(byId[id].pages, 3, `${id} pages`);
  }
  // 1페이지 범위(또는 페이지 없음) 유지 — 민감·Cloudflare·단일 페이지 사이트 · v4.8.3 quasarzone(브라우저 1페이지) · v4.8.6 dcinside(브라우저 1페이지)
  for (const id of ['fmkorea', 'damoang', 'teamblind', 'instiz', 'mlbpark', 'ppomppu', 'okky', 'remember', 'quasarzone', 'dcinside']) {
    assert.equal(byId[id].pages, undefined, `${id} 는 1페이지 유지`);
  }
});

test('v4.6.1 collectPaged: 1~3페이지를 합치고 id 중복 제거 · 상한 도달 시 더 요청하지 않음', async () => {
  const asked = [];
  const pages = {
    1: [mkItem('a'), mkItem('b')],
    2: [mkItem('b'), mkItem('c'), mkItem('d')],
    3: [mkItem('e')],
  };
  const out = await collectPaged({
    pageUrl: (p) => `https://x.test/list?page=${p}`,
    fetchPage: async (u) => { asked.push(u); return { text: String(new URL(u).searchParams.get('page')), status: 200, bytes: 100, ms: 5 }; },
    parse: (t) => pages[Number(t)] || [],
    pageDelay: () => 0,
  });
  assert.deepEqual(out.items.map((i) => i.id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(out.pages, 3);
  assert.equal(out.httpStatus, 200);
  assert.equal(out.bytes, 300);
  assert.equal(asked.length, 3);

  const asked2 = [];
  const out2 = await collectPaged({
    pageUrl: (p) => `https://x.test/list?page=${p}`,
    fetchPage: async (u) => { asked2.push(u); return { text: String(new URL(u).searchParams.get('page')), status: 200, bytes: 10, ms: 1 }; },
    parse: (t) => (Number(t) === 1 ? [mkItem('a'), mkItem('b')] : [mkItem('c'), mkItem('d')]),
    cap: 3, pageDelay: () => 0,
  });
  assert.deepEqual(out2.items.map((i) => i.id), ['a', 'b', 'c', 'd']);
  assert.equal(asked2.length, 2, '2페이지에서 상한(3)을 넘으면 3페이지는 요청하지 않는다');
});

test('v4.6.1 collectPaged: 1페이지 실패는 그대로 throw · 2페이지 이후 실패는 1페이지 결과를 보존하고 조용히 멈춤', async () => {
  await assert.rejects(
    collectPaged({
      pageUrl: (p) => `https://x.test/?page=${p}`,
      fetchPage: async () => { throw Object.assign(new Error('HTTP 435 보안 챌린지'), { httpStatus: 435 }); },
      parse: () => [mkItem('a')], pageDelay: () => 0,
    }),
    (err) => err.httpStatus === 435 && /435/.test(err.message),
  );
  const out = await collectPaged({
    pageUrl: (p) => `https://x.test/?page=${p}`,
    fetchPage: async (u) => {
      if (u.endsWith('page=1')) return { text: '1', status: 200, bytes: 50, ms: 3 };
      throw new Error('시간 초과');
    },
    parse: () => [mkItem('a'), mkItem('b')], pageDelay: () => 0,
  });
  assert.deepEqual(out.items.map((i) => i.id), ['a', 'b']);
  assert.equal(out.pages, 1);
  assert.equal(out.httpStatus, 200);
});

test('v4.6.1 collectPaged: 같은 목록을 돌려주는 페이지(새 항목 0건)는 거기서 멈춘다 · 1페이지 0건은 실패', async () => {
  let calls = 0;
  const out = await collectPaged({
    pageUrl: (p) => `https://x.test/?page=${p}`,
    fetchPage: async () => { calls += 1; return { text: 'same', status: 200, bytes: 10, ms: 1 }; },
    parse: () => [mkItem('a'), mkItem('b')], pageDelay: () => 0,
  });
  assert.deepEqual(out.items.map((i) => i.id), ['a', 'b']);
  assert.equal(calls, 2, '2페이지가 새 항목 0건이면 3페이지는 요청하지 않는다');
  assert.equal(out.pages, 2);

  await assert.rejects(
    collectPaged({
      pageUrl: (p) => `https://x.test/?page=${p}`,
      fetchPage: async () => ({ text: '', status: 200, bytes: 10, ms: 1 }),
      parse: () => [], pageDelay: () => 0,
    }),
    /게시글 0건/,
  );
});

/* ─────────────────────────── v4.6.2 신규 2곳 파서 (긱뉴스 · OKKY) ─────────────────────────── */

test('v4.6.2 긱뉴스: 공식 Atom RSS — CDATA 제목 · utm 뗀 링크 · published ISO · author · 요약(200자) · 지표 null', () => {
  const items = parseGeeknews(fixture('geeknews-rss.xml'));
  assert.equal(items.length, 4);
  assert.deepEqual(items.map((it) => it.id), ['geeknews-39766', 'geeknews-39765', 'geeknews-39764', 'geeknews-39763']);
  assert.ok(items.every((it) => /^geeknews-\d+$/.test(it.id)));
  assert.ok(items.every((it) => /^https:\/\/news\.hada\.io\/topic\?id=\d+$/.test(it.url)), '링크에 utm_ 파라미터가 남음');
  assert.ok(items.every((it) => !/utm_/.test(it.url)));
  const first = items[0];
  assert.equal(first.title, 'Show GN: 원리펀드(OneRefund) - 일본 면세 환급 QR 기록과 세관 확인 장소 안내');
  assert.equal(first.url, 'https://news.hada.io/topic?id=39766');
  assert.equal(first.time, '2026-12-27T11:12:56+09:00');
  assert.equal(first.author, 'ibank');
  assert.ok(first.summary && first.summary.startsWith('안녕하세요. 일본 면세점'), '요약이 비었음');
  assert.ok(first.summary.length <= 200 && !/[<>]/.test(first.summary), '요약이 200자를 넘거나 HTML 태그가 남음');
  assert.equal(items[1].title, '골드만삭스, 월 1,500만 명이 쓰는 티맵 경영권 6,000억원에 인수');
  assert.equal(items[1].author, 'neo');
  assert.equal(items[1].time, '2026-12-27T11:00:04+09:00');
  assert.equal(items[2].author, 'neo');
  assert.equal(items[3].author, 'neo');
  assert.ok(items.every((it) => it.comments === null && it.views === null && it.votes === null && it.category === null));
  assert.ok(items.every((it) => !/<!\[CDATA\[|\]\]>/.test(it.title) && !looksGarbled(it.title)));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.summary || '')), '성인·NSFW 표시어가 남음');
});

test('v4.6.2 OKKY: 홈 SSR TODAY_BEST 패널만 — 데스크톱·모바일 중복 제거 10건 · 카테고리(community/spaces) · 댓글수 · 패널 밖 글 제외', () => {
  const items = parseOkky(fixture('okky-home.html'));
  assert.equal(items.length, 10);
  assert.deepEqual(items.map((it) => it.id), [
    'okky-1569601', 'okky-1569597', 'okky-1569578', 'okky-1569596', 'okky-1569607',
    'okky-1569608', 'okky-1569581', 'okky-1569613', 'okky-1569592', 'okky-1569582',
  ]);
  assert.equal(new Set(items.map((it) => it.id)).size, 10, '중복 id 가 남음');
  const first = items[0];
  assert.equal(first.title, '비개발자가 바이브코딩으로 프로그램을 만들었는데, 어디서부터 공부해야 할까요?');
  assert.equal(first.url, 'https://okky.kr/articles/1569601');
  assert.equal(first.category, '사는 얘기');
  assert.equal(first.comments, 3);
  assert.equal(items[1].comments, 8);
  assert.equal(items[2].category, 'AI');
  assert.equal(items[2].comments, 3);
  // 댓글 수 표시가 없는 글은 null
  assert.equal(items[3].comments, null);
  assert.equal(items[3].category, '사는 얘기');
  // 스페이스 배지 (/spaces/codex, /spaces/infj) 도 카테고리로 읽는다
  assert.equal(items.find((it) => it.id === 'okky-1569613').category, 's/Codex');
  assert.equal(items.find((it) => it.id === 'okky-1569592').category, 's/INFJ');
  assert.equal(items.find((it) => it.id === 'okky-1569592').comments, 1);
  assert.equal(items.find((it) => it.id === 'okky-1569582').comments, null);
  assert.ok(items.every((it) => /^https:\/\/okky\.kr\/articles\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.time === null && it.views === null && it.votes === null));
  assert.ok(items.every((it) => it.title && it.title.length >= 2 && !looksGarbled(it.title)));
  assert.ok(!items.some((it) => it.id === 'okky-1569617'), 'TODAY_BEST 밖 글(아래 목록)이 들어옴');
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  // TODAY_BEST 패널도 content-all 패널도 없으면 0건 (다른 목록으로 대체하지 않는다)
  assert.deepEqual(parseOkky('<html><body><a href="/articles/1">x</a></body></html>'), []);
});

test('v4.8.1 OKKY content-all 패널: 같은 홈 응답의 전체 탭 최신 글 — 홍보광고 제외 · 댓글 수 분리 · 스페이스 링크 · 추천 수·시각', () => {
  const items = parseOkky(fixture('okky-home-all.html'));
  assert.equal(items.length, 3); // 아이템 4개 중 홍보광고(/events/promote) 1건 제외
  assert.deepEqual(items.map((it) => it.id), ['okky-1569701', 'okky-1569700', 'okky-1569699']);
  const first = items[0];
  assert.equal(first.title, '폰 집으려고 키보드에서 손 떼는 게 귀찮아서, 맥으로 아이폰을 조작하는 앱을 만들었습니다');
  assert.equal(first.url, 'https://okky.kr/articles/1569701');
  assert.equal(first.category, '피드백');
  assert.equal(first.comments, null);
  assert.equal(first.votes, 0);
  assert.equal(first.time, '2026-12-28T17:31:57');
  assert.equal(first.views, null);
  // /spaces/it-news/<번호> 링크와 스페이스 배지
  const space = items[1];
  assert.equal(space.url, 'https://okky.kr/spaces/it-news/1569700');
  assert.equal(space.category, 's/IT News');
  assert.equal(space.time, '2026-12-28T17:13:45');
  // 제목 뒤 '(N)' 은 댓글 수로 빠지고 제목에서 뗀다 · '트럼프' 는 정치 민감
  const tr = items[2];
  assert.equal(tr.title, '트럼프 또 전쟁함.');
  assert.equal(tr.comments, 1);
  assert.equal(tr.votes, 2);
  assert.equal(tr.category, '사는 얘기');
  assert.equal(tr.sensitive, true);
  assert.equal(tr.sensitiveKind, 'politics');
  assert.ok(items.every((it) => !/\/events\/promote/.test(it.url)));
  assert.ok(items.every((it) => it.title && !looksGarbled(it.title) && !isAdultNsfw(it.title, it.category || '')));
});

test('v4.8.1 긱뉴스 HTML 목록(?page=2·3 보강용): topic_row — 제목·외부 원문 대신 토픽 링크 · points·댓글·시각·작성자·요약', () => {
  const items = parseGeeknewsList(fixture('geeknews-list.html'));
  assert.equal(items.length, 4);
  assert.deepEqual(items.map((it) => it.id), ['geeknews-39851', 'geeknews-39829', 'geeknews-39858', 'geeknews-39860']);
  const first = items[0];
  assert.equal(first.title, 'AI가 빼앗은 것은 ‘기술만 있으면 나도 만들 수 있다’는 마지막 핑계');
  assert.equal(first.url, 'https://news.hada.io/topic?id=39851'); // 외부 원문(x.com)이 아니라 토픽 페이지
  assert.equal(first.votes, 16);
  assert.equal(first.comments, 2);
  assert.equal(first.time, '2026-12-28T13:00:04+09:00');
  assert.equal(first.author, 'GN⁺');
  assert.ok(first.summary && first.summary.startsWith('AI로 무엇이든'));
  assert.equal(first.views, null);
  assert.equal(first.category, null);
  const selfPost = items.find((it) => it.id === 'geeknews-39860');
  assert.equal(selfPost.url, 'https://news.hada.io/topic?id=39860'); // 상대 링크(topic?id=)도 토픽 페이지로
  assert.equal(selfPost.comments, 0);
  assert.equal(selfPost.votes, 1);
  assert.ok(items.every((it) => /^https:\/\/news\.hada\.io\/topic\?id=\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.title.length >= 2 && !looksGarbled(it.title)));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.summary || '')));
});

test('v4.6.6 리멤버 커뮤니티: __NEXT_DATA__(베스트글 20 · 추천글 · 새글피드) — ★2026-12-29 베스트글은 댓글 유무와 관계없이 수집 · 추천글·새글피드는 댓글 0개 글만 · 성인 본문 글 제외', () => {
  const items = parseRemember(fixture('remember-main.html'));
  // 2026-12-28 실측: 게스트에게는 댓글이 1개 이상인 글에 '모든 댓글을 확인하세요' 로그인 벽이 뜨고 댓글 API 도 data:[] 를 준다.
  // 2026-12-29 사용자 지시("리멤버는 베스트글 20건 진행하자") — 베스트글(best_posts)은 댓글 유무와 관계없이 수집한다.
  // → 픽스처 베스트글 4건 중 성인 본문 1건(219179)을 제외한 3건 + 댓글 0개 새글 1건(219502) = 4건
  assert.deepEqual(items.map((it) => it.id), ['remember-219028', 'remember-219133', 'remember-218956', 'remember-219502']);
  const only = items.find((it) => it.id === 'remember-219502');
  assert.equal(only.site, 'remember');
  assert.equal(only.title, '같은 게임도 플랫폼마다 반응이 다릅니다');
  assert.equal(only.url, 'https://community.rememberapp.co.kr/post/219502');
  assert.equal(only.category, '자유주제');
  assert.equal(only.comments, 0);
  assert.equal(only.views, 1);
  assert.equal(only.votes, 0);
  assert.equal(only.time, '2026-12-28T12:33:50.184+09:00');
  // 베스트글은 댓글이 있어도 남는다(픽스처 219028 댓글 21 · 219133 댓글 277 · 218956 댓글 144)
  const best = items.find((it) => it.id === 'remember-219028');
  assert.equal(best.title, '평가 듣고 현타가 오네요');
  assert.equal(best.url, 'https://community.rememberapp.co.kr/post/219028');
  assert.equal(best.category, '회사생활');
  assert.equal(best.comments, 21);
  assert.equal(best.views, 13496);
  assert.equal(best.votes, 149);
  assert.equal(best.time, '2026-12-23T11:49:52.983+09:00');
  assert.equal(items.find((it) => it.id === 'remember-218956').category, '결혼생활');
  // 추천글(댓글 31~237)과 댓글 있는 새글(219445 · 219468)은 기존처럼 게스트 댓글 로그인 벽 필터로 제외
  assert.ok(!items.some((it) => it.id === 'remember-214249'), '추천글(댓글 76)이 남음');
  assert.ok(!items.some((it) => it.id === 'remember-219445'), '댓글 있는 새글(댓글 3)이 남음');
  assert.ok(!items.some((it) => it.id === 'remember-219468'), '댓글 있는 새글(댓글 5)이 남음');
  assert.deepEqual(items.filter((it) => it.id !== 'remember-219502').map((it) => it.comments), [21, 277, 144]);
  // 성인 본문(모텔 …) 글은 하드 제외
  assert.ok(!items.some((it) => it.id === 'remember-219179'), '성인 본문 글이 남음');
  assert.ok(items.every((it) => /^remember-\d+$/.test(it.id)));
  assert.ok(items.every((it) => /^https:\/\/community\.rememberapp\.co\.kr\/post\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.title && it.title.length >= 2 && !looksGarbled(it.title)));
  assert.ok(items.every((it) => it.views != null && it.comments != null && it.votes != null));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  // __NEXT_DATA__ 가 없거나 깨진 응답은 0건
  assert.deepEqual(parseRemember('<html><body>no data</body></html>'), []);
  assert.deepEqual(parseRemember('<script id="__NEXT_DATA__">{broken</script>'), []);
});

/* ─────────────────────────── v4.8.4 신규 2곳: 아카라이브(베스트 라이브) · 딜바다(국내핫딜) ─────────────────────────── */

test('v4.8.4 아카라이브 베스트 라이브: div.vrow.hybrid 행 — 제목(댓글 수·아이콘 제외) · 채널 category · 댓글·조회·추천 · ISO 시각 · ★성인·NSFW 하드 필터', () => {
  const items = parseArcalive(fixture('arcalive-live.html'));
  // 픽스처 5행 — 성인성 제목 1행("…창녀부터…")은 isAdultNsfw 하드 필터로 빠지고 4건이 남는다. 광고(vrow column notice)도 제외.
  assert.deepEqual(items.map((it) => it.id), ['arcalive-193711931', 'arcalive-193675687', 'arcalive-193656341', 'arcalive-193559223']);
  const first = items[0];
  assert.equal(first.site, 'arcalive');
  assert.equal(first.title, '귀사는 앞으로 연락하지 마세요');
  assert.equal(first.url, 'https://arca.live/b/live/193711931');
  assert.equal(first.comments, 104);
  assert.equal(first.views, 7167);
  assert.equal(first.votes, 218);
  assert.equal(first.time, '2026-12-29T09:26:12.000Z');
  assert.equal(first.category, '실버 팰리스'); // 채널 배지 title "… 채널" 에서 채널명만
  // 핫딜 채널 글도 원 채널을 category 로 잡는다 (앱의 HOTDEAL_CAT_RE 가 '핫딜' 을 핫딜 탭으로 분류)
  const deal = items.find((it) => it.id === 'arcalive-193656341');
  assert.equal(deal.title, 'Alien: Isolation (0원/무료)');
  assert.equal(deal.category, '핫딜');
  assert.equal(deal.comments, 36);
  assert.equal(deal.views, 9300);
  assert.equal(deal.votes, 35);
  // 채널 배지 뒤에 붙는 ?category= 배지(🛠️8 Mod)는 category 로 쓰지 않는다
  assert.equal(items.find((it) => it.id === 'arcalive-193559223').category, '에이스 컴뱃');
  assert.ok(items.every((it) => it.comments != null && it.views != null && it.votes != null));
  assert.ok(items.every((it) => it.time && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(it.time)));
  assert.ok(items.every((it) => /^https:\/\/arca\.live\/b\/live\/\d+$/.test(it.url)));
  assert.ok(items.every((it) => it.title.length >= 2 && !looksGarbled(it.title) && !/\[\d+\]$/.test(it.title)));
  assert.ok(!items.some((it) => /창녀/.test(it.title)), '성인 제목(창녀)이 남음');
  assert.ok(!items.some((it) => /세리나 대회/.test(it.title)), '광고 행이 남음');
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  // v4.8.4 필터 단어 — 창녀·치마속은 제목만으로도 하드 제외
  assert.equal(isAdultNsfw('오늘은 1$ 창녀부터 만나 볼겁니다'), true);
  assert.equal(isAdultNsfw('청순 여고생 걸프라 치마속 보실분'), true);
  assert.deepEqual(parseArcalive('<html><body>no list</body></html>'), []);
});

test('v4.8.4 딜바다 국내핫딜: 그누보드 td_subject 행 — 분류·댓글·조회·추천(추천/비추천 앞 숫자) · 시각 원문 · URL 정규화 · ★성인·NSFW 하드 필터', () => {
  const items = parseDealbada(fixture('dealbada-deal_domestic.html'));
  // 픽스처는 공지(bo_notice, wr_id 5976) 1행 + 국내핫딜 5행 — 공지는 빠지고 4건
  assert.deepEqual(items.map((it) => it.id), ['dealbada-573627', 'dealbada-573626', 'dealbada-573625', 'dealbada-573624']);
  const first = items[0];
  assert.equal(first.site, 'dealbada');
  assert.equal(first.title, '[SKT] 통신사 상관없이 단골 등록하면 네이버페이 5천원~1만원 지급');
  assert.equal(first.url, 'https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic&wr_id=573627');
  assert.equal(first.comments, 0);
  assert.equal(first.views, 344); // 글 번호(33991)가 아니라 조회수
  assert.equal(first.votes, 0);
  assert.equal(first.time, '18:38');
  assert.equal(first.category, '기타');
  const second = items[1];
  assert.equal(second.category, '가전');
  assert.equal(second.views, 262);
  assert.equal(second.time, '18:07');
  assert.ok(items.every((it) => !/이용안내/.test(it.title)), '공지 행이 남음');
  assert.ok(items.every((it) => /^dealbada-\d+$/.test(it.id) && it.url.startsWith('https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic&wr_id=')));
  assert.ok(items.every((it) => !/[?&]page=/.test(it.url)));
  assert.ok(items.every((it) => it.views != null && it.comments != null && it.votes != null));
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  // 성인·NSFW 제목은 하드 제외
  const adult = '<div class="tbl_head01"><table><tbody><tr><td class="td_subject"><a href="//www.dealbada.com/bbs/board.php?bo_table=deal_domestic&amp;wr_id=1">야동 파는 곳</a></td><td class="td_cate">기타</td><td class="td_date">12-29</td><td class="td_num">10</td><td class="td_num_g"><span>1</span> / <span>0</span></td></tr></tbody></table></div>';
  assert.deepEqual(parseDealbada(adult), []);
  assert.deepEqual(parseDealbada('<html><body>no list</body></html>'), []);
});

/* ─────────────────────────── v4.8.5 신규: 디시인사이드 실시간 베스트 ─────────────────────────── */

test('v4.8.5 디시인사이드 실시간 베스트: us-post 행 — 설문·AD·공지 제외 · [갤러리] category 분리 · 제목/댓글/조회/추천/작성시각 · ★성인·NSFW 하드 필터 · 민감 분류', () => {
  const items = parseDcinside(fixture('dcinside-dcbest.html'));
  // 픽스처는 설문 1 · AD 1 · 공지(30638) 1 + 게시글 7행 — 공지·설문·AD 는 빠지고,
  // 성인·NSFW 제목 2행(497526 은꼴 · 497401 거유)은 하드 필터로 빠져 5건이 남는다.
  assert.deepEqual(items.map((it) => it.id), [
    'dcinside-497577', 'dcinside-497574', 'dcinside-497572', 'dcinside-497448', 'dcinside-497308',
  ]);
  const first = items[0];
  assert.equal(first.site, 'dcinside');
  assert.equal(first.title, '현빈 부럽노');
  assert.equal(first.url, 'https://gall.dcinside.com/board/view/?id=dcbest&no=497577');
  assert.equal(first.comments, 19);
  assert.equal(first.views, 837);
  assert.equal(first.votes, 2);
  assert.equal(first.time, '2026-12-30 00:01:02'); // td.gall_date title (KST)
  assert.equal(first.category, '기갤'); // <strong>[기갤]</strong> → 괄호 뗀 갤러리 약칭
  assert.equal(first.sensitive, undefined);

  const info = items.find((it) => it.id === 'dcinside-497574');
  assert.equal(info.title, '(정보)나는 점주다, 6.6만 조회수 점주 폐업');
  assert.equal(info.category, '백갤');
  assert.equal(info.comments, 14);
  assert.equal(info.views, 979);
  assert.equal(info.votes, 34);
  assert.equal(info.time, '2026-12-29 23:56:04');

  // 썸네일 div · 아이콘 em 을 빼고 제목의 따옴표를 그대로 살린다
  const quoted = items.find((it) => it.id === 'dcinside-497572');
  assert.equal(quoted.title, '싱글벙글 백종원선생님식 "소고기 전문점" 너비아니');
  assert.equal(quoted.category, '싱갤');
  assert.equal(quoted.comments, 80);
  assert.equal(quoted.views, 9770);
  assert.equal(quoted.votes, 65);

  // 정치·민감 분류 — classifySensitive
  const politics = items.find((it) => it.id === 'dcinside-497448');
  assert.equal(politics.sensitive, true);
  assert.equal(politics.sensitiveKind, 'politics');
  // 3페이지 행: 빈 <div class="thumimg thumimg3"></div> 변형도 제목이 깨지지 않는다
  const thumimg3 = items.find((it) => it.id === 'dcinside-497308');
  assert.equal(thumimg3.title, '초등학생들도 시국선언');
  assert.equal(thumimg3.category, '미갤');
  assert.equal(thumimg3.sensitive, true);
  assert.equal(thumimg3.sensitiveKind, 'politics');
  assert.equal(thumimg3.url, 'https://gall.dcinside.com/board/view/?id=dcbest&no=497308');

  // 설문 · AD · 공지 행은 들어오지 않는다
  assert.ok(!items.some((it) => it.id === 'dcinside-30638'), '공지 행이 남음');
  assert.ok(items.every((it) => !/열애설이 터져도|실시간베스트 갤러리 이용 안내/.test(it.title)));
  // 성인·NSFW 하드 제외 (은꼴 · 거유)
  assert.ok(!items.some((it) => it.title.includes('은꼴')), '성인 제목(은꼴)이 남음');
  assert.ok(!items.some((it) => it.title.includes('거유')), '성인 제목(거유)이 남음');
  assert.ok(items.every((it) => !isAdultNsfw(it.title, it.category || '')), '성인·NSFW 표시어가 남음');
  assert.equal(isAdultNsfw('은꼴은꼴 흰티는 왜 젖으면 속이 비칠까?'), true);
  assert.equal(isAdultNsfw('오들오들 거유에 넘어가면 안되는 이유'), true);

  assert.ok(items.every((it) => /^dcinside-\d+$/.test(it.id)));
  assert.ok(items.every((it) => /^https:\/\/gall\.dcinside\.com\/board\/view\/\?id=dcbest&no=\d+$/.test(it.url)));
  assert.ok(items.every((it) => !/[_?&]page=|_dcbest/.test(it.url)));
  assert.ok(items.every((it) => it.comments != null && it.views != null && it.votes != null && it.time != null));
  assert.ok(items.every((it) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(it.time)));
  assert.ok(items.every((it) => it.category && it.title.length >= 2 && !looksGarbled(it.title) && !/^\[[^\]]+\]/.test(it.title)));
  assert.deepEqual(parseDcinside('<html><body>no list</body></html>'), []);
});
