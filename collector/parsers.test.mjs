/* 오늘의탑 수집기 파서 회귀 테스트 — 실행: node --test collector/parsers.test.mjs
   픽스처는 실제 페이지에서 캡처한 마크업 조각을 줄인 것이다 (collector/fixtures/). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  parseFmkorea,
  parseRuliweb,
  parsePpomppuRss,
  parseClien,
  parseBobaedream,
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
