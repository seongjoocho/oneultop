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

test('v4.5 와이고수: 실시간 표 행만, 공지·광고 제외, 엽게는 adult 민감 표시, 빈 조회수는 null', () => {
  const items = parseYgosu(fixture('ygosu-real.html'));
  assert.equal(items.length, 5);
  assert.deepEqual(items.map((i) => i.id), [
    'ygosu-yeobgi-2156514',
    'ygosu-food-99011',
    'ygosu-food-99010',
    'ygosu-yeobgi-2156504',
    'ygosu-yeobgi-2156482',
  ]);
  const adult = items[0];
  assert.equal(adult.title, 'ㅇㅎ} 오구라 유나에게 한국어 배우는 운파이');
  assert.equal(adult.url, 'https://ygosu.com/board/yeobgi/2156514/');
  assert.equal(adult.comments, 1);
  assert.equal(adult.views, 129);
  assert.equal(adult.votes, 2);
  assert.equal(adult.time, '23:33');
  assert.equal(adult.category, '엽게');
  assert.equal(adult.sensitive, true);
  assert.equal(adult.sensitiveKind, 'adult');
  const food = items[1];
  assert.equal(food.title, '더 미식 유니 짜장면');
  assert.equal(food.comments, 1);
  assert.equal(food.views, 252);
  assert.equal(food.votes, 3);
  assert.equal(food.sensitive, undefined);
  const noRead = items[4];
  assert.equal(noRead.comments, null);
  assert.equal(noRead.views, null);
  assert.equal(noRead.time, '20:33');
  assert.equal(noRead.sensitiveKind, 'adult');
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

test('v4.5.9 성인·NSFW 필터: 표시어 19개(꼴은 꼴림·꼴려 활용형만) 모두 잡고, 일반 제목은 통과 (App Store 1.2)', () => {
  const words = ['약후', 'ㅇㅎ', '후방', '19금', '성인', '그라비아', '자위', '섹시', 'G컵', '노출', '야짤', '야동', '몸매', '비키니', '가슴', '골반', '란제리', '속옷'];
  assert.equal(NSFW_ADULT_WORDS.length, 19);
  assert.ok(NSFW_ADULT_RE instanceof RegExp);
  for (const w of words) assert.equal(isAdultNsfw(`오늘의 글 ${w} 입니다`), true, `필터 누락: ${w}`);
  assert.equal(isAdultNsfw('G 컵 산타'), true); // 띄어쓰기 변형
  // '꼴' 은 꼴리다 활용형만 잡는다 ('닮은 꼴'·'꼴찌' 같은 일상어 오탐 방지)
  for (const bad of ['꼴림 주의', '꼴려서 미치겠다', '꼴린다 진짜']) assert.equal(isAdultNsfw(bad), true, `필터 누락: ${bad}`);
  for (const ok of ['떠오르는 한가인 닮은 꼴 아이돌', '꼴찌 탈출기', '꼴값 하지마']) assert.equal(isAdultNsfw(ok), false, `오탐: ${ok}`);
  assert.equal(isAdultNsfw('평범한 제목', '약후'), true); // 태그만 성인 표시인 글
  for (const ok of ['POE2 시작 했는데, 엄청 어렵네요.', '인도 사원의 신자들을 위한 목욕장소', '선착순특가) 완도산 파래김, 100매, 1팩', '요즘 고기집에 손님이 없는 이유가..', '집에서 신발 벗는 문화 때문에 싸우고 있다는 미국.']) {
    assert.equal(isAdultNsfw(ok, '유머'), false, `오탐: ${ok}`);
  }
});
