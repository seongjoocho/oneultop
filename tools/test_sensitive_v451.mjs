#!/usr/bin/env node
/**
 * v4.5.1 민감어 필터 단위 검증 — app/js/app.js SENSITIVE_RE 와 collector/threads_draft.mjs SENSITIVE_RE 를
 * 실제 소스에서 그대로 읽어 검사한다. (앱은 모듈 스코프라 브라우저 밖에서 import 할 수 없어 정규식 리터럴을 추출)
 *
 *   node tools/test_sensitive_v451.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SENSITIVE_RE as THREADS_RE } from '../collector/threads_draft.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_JS = path.join(HERE, '..', 'app', 'js', 'app.js');
const src = readFileSync(APP_JS, 'utf8');
const m = src.match(/const SENSITIVE_RE = (\/.+\/);\n/);
if (!m) { console.error('app.js 에서 SENSITIVE_RE 를 찾지 못했습니다'); process.exit(1); }
const APP_RE = (0, eval)(m[1]);

/* 새로 막아야 할 표현 */
const MUST_BLOCK = [
  '성욕괴물 여고생 2화 Manhwa', '찢재메리크리스빵스', '나라가쳐망했습니다', '외모정병 온 투어스 한진이래..',
  '외모 정병 글', '성추행 사건', '성범죄 누명', '극우애들 중심?', '극좌들이 미치려고 하는 이유',
  '배현진 선고', '안철수 발언', 'MB는 흐뭇하겠어요...', '개념녀 취급받고있는 이화여대생', '등신 같은 글',
  '여혐과 남혐은 성격다름', '약혐) 이거', '(혐) 표시', '혐) 시작', 'ㅋㅋ 혐) 끝',
  /* v4.5.6 — 전·현직 대통령 이름 */
  '어째 노무현 시즌2 같네요 ;;;', '문재인 근황', '박근혜 근황', '이명박 근황', '김대중 근황', '김영삼 근황',
  '전두환 근황', '노태우 근황', '박정희 근황', '윤보선 근황', '최규하 근황', '이승만 근황', '윤통이 옳았다? 자기 마음대로',
  /* 기존 기준 유지 */
  '정치 이슈', 'ㅅㅅ 후기', '제주대 임시 의장', '삼권분립', '[속보] 속보입니다',
];
/* 절대 막으면 안 되는 정상 낱말 (오탐 가드) */
const MUST_NOT_BLOCK = [
  'MBTI 검사 결과', 'MBC 뉴스데스크 클로징', '등신대 인형', '수치심 느낀다', '극좌표 구하기', 'AMBER 경보', 'MBTI·MBC·등신대 모음',
  /* v4.5.6 — 대통령 이름 필터의 오탐 가드 */
  '이승만큼 컸다', '이 승만큼은 해냈다',
  /* v4.8.1 — 민감어 오탐 가드 (실제 피드에서 잘못 숨겨지던 제목) */
  '운전자 100:0 나왔다고 하는 의정부 지하주차장 사고.gif',
  'Anthropic이 Claude Desktop에서 이용 권한 재판매를 탐지하는 테스트를 종료함',
  '슈카 : 공공기관 지방이전 할 거면 한 곳에 다 모여야 된다',
  '반드시 어머니를 죽여야 했던 인물',
  "[공식] 'SBS 연예대상' 대상 후보, 유재석·이서진·신동엽",
  '직화 닭가슴살&칼집 닭가슴살 패키지 총 12팩',
  '토스 일본/중국 이심 1일 500MB 120원부터 무배',
  '오피스텔 1년 계약후에는 월세 올릴수있는건가요?',
  '합성인줄 알았네ㅋㅋㅋㅋ',
  '노출고정 후 초점이동시 노출변경에 대한 문의 드립니다.',
  '국민연금추납신청했는데 자동이체에서 돈이 안빠져나가요',
  '폭설 내린 전라도(고창) 근황',
  '진짜궁금한데 대학생총회',
];

let fail = 0;
for (const s of MUST_BLOCK) {
  const a = APP_RE.test(s); const t = THREADS_RE.test(s);
  if (!a || !t) { fail++; console.log(`FAIL  block  app=${a} threads=${t}  «${s}»`); }
}
for (const s of MUST_NOT_BLOCK) {
  const a = APP_RE.test(s); const t = THREADS_RE.test(s);
  if (a || t) { fail++; console.log(`FAIL  allow  app=${a} threads=${t}  «${s}»`); }
}
if (fail) { console.log(`민감어 검증 실패 ${fail}건`); process.exit(1); }
console.log(`민감어 검증 PASS — 차단 ${MUST_BLOCK.length}건 · 정상어 ${MUST_NOT_BLOCK.length}건 (app·threads 동일)`);
