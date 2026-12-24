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
  decodeBody,
  looksGarbled,
} from './collect.mjs';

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
