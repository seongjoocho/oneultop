#!/usr/bin/env node
/**
 * 오늘의탑 — Threads(@oneultop.kr) 자동 글 초안 생성기 (외부 유료 API 0원 · 순수 로컬 로직)
 * ---------------------------------------------------------------------------------------
 * v4.8 — /team 자문 합의안(터지는 멘트 템플릿) 반영:
 *   ① 본문 = 훅 첫 줄 + 빈 줄 + 핵심 3개(한 줄에 단일 지표) + 빈 줄 + 번호 질문 (+ 첫 댓글 안내 1줄)
 *      · 사이트 총 개수 같은 고정 숫자 문구는 쓰지 않는다(사이트가 계속 늘어나므로).
 *      · 본문 URL 0개 — 링크는 자동 첫 댓글에만.
 *   ② 훅·질문은 KST 날짜(일) % 3 로테이션. 훅 키워드는 실제 crossHot 키워드가
 *      일반어(아버지·누가·오늘·진짜 …)가 아닐 때만 쓰고 아니면 부드러운 폴백 훅으로.
 *   ③ 자동 첫 댓글: 4·5위 + 통합 앱 설치 링크 허브(links.html — 오늘의탑·오늘의쇼핑 한 곳) (게시 성공 후 reply_to_id 로 발행).
 *      권한(threads_manage_replies)이 없어 답글 발행이 실패해도 본문 성공은 지키고 종료코드 0.
 *   ④ 길이 제한은 Threads 기준(이모지 = 4바이트 보수 계산)으로 재서 본문·첫 댓글 모두 <= 500.
 *
 * v4.9 — 카드 이미지 자동 첨부 + 상품코드 정제 + 같은 슬롯 중복 발행 가드:
 *   ① 실제 발행 시 인스타 카드 생성기(collector/ig_card.mjs · 1080×1350)를 그대로 렌더해
 *      feed 브랜치 ig/threads_<slot>.jpg 로 올리고(raw.githubusercontent.com 공개 URL + ?v= 캐시버스터),
 *      Threads API 에 media_type=IMAGE · image_url · text 로 본문을 발행한다.
 *      카드 렌더·업로드·IMAGE 컨테이너가 실패하면 기존 TEXT 전용 발행으로 자동 폴백(본문 발행은 절대 안 죽는다).
 *   ② 상품명 괄호 안 대문자 모델/상품코드((GQDCK009D) · [CRS212854/0118127] · 잘린 (GQDCK…)는 정제하고
 *      용량·수량 표기(80ml 2개 · 500g · 6종 골라담기 등)는 건드리지 않는다.
 *   ③ 같은 KST 날짜+슬롯(YYYY-MM-DD:morning|evening)을 이미 발행했으면 [SKIP] already posted 로 exit 0.
 *      기록은 feed 브랜치 threads/posted.json 에 'posting'(선점) → 'posted'(완료) 로 남긴다. --force 로 우회.
 *   ④ Threads 발행에는 인스타 카드와 다른 경로(ig/threads_<slot>.jpg)를 써서 ig-autopost 와 경쟁하지 않는다.
 *
 * v5.0 — 커뮤니티 태그(topic_tag) 자동 선택·회전 + 담백한 구어체 톤:
 *   ① Threads API topic_tag(1~50자 · '.' '&' 금지 · 글당 1개)를 매 회차 다르게 1개 붙인다.
 *      아침(오늘의탑)은 커뮤니티 태그 풀, 저녁(오늘의쇼핑)은 쇼핑 태그 풀에서 TOP 1~3위 제목/키워드/카테고리와
 *      매칭되는 태그를 우선 고르고 날짜/회전 기반 로테이션으로 연속 중복을 피한다(pickTopicTag).
 *   ② topic_tag 가 포함된 컨테이너 생성을 API 가 거절하면 topic_tag 만 빼고 즉시 자동 재시도(본문 발행은 안 죽는다).
 *   ③ 훅·끝 질문 문구는 ~네요/~거든요/ㅋㅋ 중심의 담백한 구어체 + 이모지는 글당 0~1개(🔥·🛒)만 절제.
 *
 * - 기본 동작은 항상 드라이런(dry-run): 콘솔에 [본문]·[첫 댓글] 미리보기 출력 + downloads/oneultop_threads_sample.txt 저장.
 * - 실제 발행은 아래 3개가 "모두" 준비되고 --dry-run=false(--publish) 로 실행했을 때만
 *   공식 Threads Graph API(v1.0)를 호출한다. 하나라도 없으면 조용히 드라이런으로 끝난다(종료코드 0).
 *       ENABLE_THREADS_PUBLISH=true   THREADS_USER_ID=...   THREADS_ACCESS_TOKEN=...
 *
 * 사용법(v4.8):
 *   node collector/threads_draft.mjs                         # 지금 시각 기준 아침/저녁 자동 + 드라이런
 *   node collector/threads_draft.mjs --slot morning          # slot 강제
 *   node collector/threads_draft.mjs --feed-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json
 *   node collector/threads_draft.mjs --slot=evening --dry-run=false   # (환경변수 3개 있을 때만 실제 발행)
 *   node collector/threads_draft.mjs --out=downloads/custom.txt
 *
 * feed.json 읽는 순서
 *   ① --feed-url 이 있으면 원격 우선(실패하면 로컬로 폴백)
 *   ② --feed(로컬 경로)만 있으면 네트워크를 타지 않는다
 *   ③ 둘 다 없으면 로컬 app/data/feed.json 을 읽고, 없거나 60분(LOCAL_FEED_MAX_AGE_MIN)보다
 *      오래됐으면 feed 브랜치 원격 JSON 으로 폴백한다(원격 실패 시 로컬 유지).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CROSS_STOPWORDS } from './crosshot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const DEFAULT_FEED_PATH = path.resolve(REPO_ROOT, 'app', 'data', 'feed.json');
export const DEFAULT_FEED_URL = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json';
/* 저녁 슬롯은 오늘의쇼핑(feed 브랜치) 상품 랭킹을 읽는다 */
export const DEFAULT_SHOPPING_FEED_URL = 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json';
export const DEFAULT_OUT_NAME = 'oneultop_threads_sample.txt';
export const MAX_CHARS = 500;
/* 직접 App Store 링크 대신 통합 앱 설치 링크 허브(links.html · 오늘의탑+오늘의쇼핑)를 첫 댓글에 쓴다 */
export const LINKS_HUB_URL = 'https://oneultop.vercel.app/links.html';
export const APP_DOWNLOAD_LINE = `무료 앱 받기: ${LINKS_HUB_URL}`;
export const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851751349';
export const SHOPPING_APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851916770';
export const APP_WEB_URL = 'oneultop.vercel.app';
export const SHOPPING_APP_WEB_URL = 'oneulshopping-app.vercel.app';
/* 본문 끝 안내 한 줄 — 첫 댓글 초안(4·5위 + 앱 링크)이 있을 때만 붙인다 */
export const SUBTLE_REPLY_LINE = '(4·5위와 앱 링크는 첫 댓글에)';
/* v4.7.1 — threads_publish 전 컨테이너 준비 폴링·재시도 (Meta Graph API는 생성 직후 바로 게시하면 404를 낸다) */
export const CONTAINER_POLL_ATTEMPTS = 5;
export const CONTAINER_POLL_INTERVAL_MS = 3000;
export const PUBLISH_RETRY_ATTEMPTS = 3;
export const PUBLISH_RETRY_BACKOFF_MS = 3000;
/* 로컬 app/data/feed.json 이 이보다 오래되면(--feed / --feed-url 미지정 시) feed 브랜치 원격 JSON 으로 폴백 */
export const LOCAL_FEED_MAX_AGE_MIN = 60;
export const TOP_N = 5;          // 3개 본문 + 2개 첫 댓글
export const MAIN_ITEMS = 3;     // 본문에 싣는 개수
export const MAX_TOPICS = 2;
export const MORNING_TITLE_MAX = 22;
export const SHOPPING_NAME_MAX = 24;
export const GRAPH_BASE = 'https://graph.threads.net/v1.0';
export const SLOTS = ['morning', 'evening'];

/* v4.9 — Threads 카드 이미지(feed 브랜치) · 같은 슬롯 중복 발행 기록 */
export const FEED_BRANCH = 'feed';
export const THREADS_IMAGE_PREFIX = 'ig';
export const POSTED_RECORD_PATH = 'threads/posted.json';
export const THREADS_IMAGE_URL_BASE = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed';
export function threadsImageRelPath(slot) {
  return `${THREADS_IMAGE_PREFIX}/threads_${normalizeSlot(slot) || 'morning'}.jpg`;
}
export function threadsImageUrl(slot) {
  return `${THREADS_IMAGE_URL_BASE}/${threadsImageRelPath(slot)}`;
}

/* 아침 오늘의탑 — 질문 3종 (KST 날짜 % 3 로테이션 · v5.0 담백한 구어체, 이모지 없음) */
export const MORNING_QUESTIONS = [
  '오늘 아침 눈에 들어온 글은 몇 번이에요?',
  '1번 vs 2번, 어느 쪽이 더 끌려요?',
  '오늘 제일 궁금한 건 몇 번이에요?',
];
/* 저녁 오늘의쇼핑 — 질문 3종 (KST 날짜 % 3 로테이션 · v5.0 담백한 구어체, 이모지 없음) */
export const EVENING_QUESTIONS = [
  '오늘 장바구니에 담을 건 몇 번이에요?',
  '오늘 보자마자 실구매각인 번호 하나만 찍어 주세요 ㅋㅋ',
  '1번 vs 2번, 어느 쪽이 더 끌려요?',
];

/* ────────────────────────── v5.0 커뮤니티 태그(topic_tag) 자동 선택 ──────────────────────────
   Threads API: POST /{user-id}/threads 에 topic_tag 파라미터(1~50자, '.' '&' 금지, 글당 딱 1개).
   풀은 Threads 한국에서 활성인 태그 중 오늘의탑(커뮤니티) · 오늘의쇼핑(쇼핑) 주제에 맞는 것만 고른다. */
export const MORNING_TOPIC_TAGS = ['직장인', '유머', '일상', '이슈', '연예', '게임', '자동차', '테크', 'IT', '맛집', '커뮤니티'];
export const EVENING_TOPIC_TAGS = ['패션', '뷰티', '핫딜', '쇼핑', '살림', '신발', '자취', '라이프스타일', '코디', '스킨케어'];
export const TOPIC_TAG_MAX_LEN = 50;
/* 태그별 매칭 키워드(소문자 비교 · 영문/숫자 키워드는 단어 경계로만 매칭) */
export const TOPIC_TAG_KEYWORDS = {
  '직장인': ['직장', '회사', '월급', '연봉', '퇴사', '이직', '사무실', '출근', '야근', '알바', '면접', '취업', '인턴', '칼퇴', '보고서', '동료'],
  '유머': ['유머', '웃긴', '웃음', '드립', '짤', '밈', '레전드', '병맛', '썰', '개웃'],
  '일상': ['일상', '주말', '아침', '저녁', '날씨', '출근길', '퇴근길', '휴일', '산책', '집밥'],
  '이슈': ['이슈', '논란', '화제', '발표', '공개', '반응', '속보'],
  '연예': ['연예', '아이돌', '배우', '드라마', '영화', '예능', '가수', '컴백', '앨범', '방송', '콘서트', '팬미팅', '시상식', '넷플릭스'],
  '게임': ['게임', '롤', '리그오브레전드', '스팀', '플레이스테이션', '닌텐도', '콘솔', 'e스포츠', '발로란트', '오버워치', '배틀그라운드', '원신', '디아블로', '스위치'],
  '자동차': ['자동차', '신차', '전기차', '테슬라', '현대차', '기아', '제네시스', '주유', '운전', '시승', '자율주행', '타이어'],
  '테크': ['테크', 'AI', '인공지능', '스마트폰', '갤럭시', '아이폰', '노트북', '컴퓨터', 'CPU', 'GPU', '반도체', '업데이트', '챗GPT', '클로드', '앱'],
  'IT': ['IT', '개발', '프로그래밍', '코딩', '서버', '클라우드', '보안', '오픈소스', '깃허브', '알고리즘'],
  '맛집': ['맛집', '음식', '레시피', '카페', '디저트', '치킨', '피자', '고기', '라면', '식당', '메뉴', '배달', '국밥', '분식'],
  '커뮤니티': ['커뮤니티', '인기글', '실시간', '베스트', '핫게'],
  '패션': ['패션', '니트', '가디건', '자켓', '패딩', '코트', '원피스', '바지', '티셔츠', '블라우스', '셔츠', '가방', '액세서리', 'knit', 'outer', 'fashion', 'dress', 'shirt', 'pants', 'bag'],
  '뷰티': ['뷰티', '화장품', '립스틱', '마스크', '클렌징', '선크림', '쿠션', '파운데이션', '향수', 'beauty', 'cosmetic'],
  '핫딜': ['특가', '할인', '세일', '핫딜', '무료배송', '최저가', '1+1', '쿠폰', '떨이', '득템', '역대급'],
  '쇼핑': ['쇼핑', '장바구니', '위시리스트', '추천상품'],
  '살림': ['살림', '주방', '청소', '수납', '텀블러', '프라이팬', '세제', '휴지', '정리', '주방용품', '생활용품', 'kitchen', 'household'],
  '신발': ['신발', '운동화', '스니커즈', '구두', '부츠', '샌들', '크록스', '클로그', '슬리퍼', 'shoes', 'sneakers', 'boots', 'clog', 'sandal'],
  '자취': ['자취', '원룸', '가구', '침대', '매트리스', '책상', '의자', '이불', '수납장', '자취방'],
  '라이프스타일': ['라이프', '생활', '취미', '캠핑', '운동', '여행', '텐트', '홈트', 'lifestyle', 'camping'],
  '코디': ['코디', '스타일링', '착장', '룩북', '매치', '스타일', 'coordi'],
  '스킨케어': ['스킨케어', '토너', '세럼', '로션', '크림', '앰플', '기초', '수분', '보습', '여드름', 'skincare', 'serum', 'toner'],
};

/** Threads topic_tag 정제·검증: '.' '&' '#' 제거, 공백 정리, 1~50자(코드포인트) 아니면 null */
export function sanitizeTopicTag(raw) {
  const s = String(raw ?? '')
    .replace(/[.&#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const len = [...s].length;
  if (len < 1 || len > TOPIC_TAG_MAX_LEN) return null;
  return s;
}

const modPos = (n, m) => ((Math.trunc(Number(n)) % m) + m) % m;

/* 'YYYY-MM-DD' → 1970-01-01 기준 일 수 (형식이 아니면 0) */
function dayNumberFromDateKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey ?? '').trim());
  if (!m) return 0;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? Math.floor(t / 86400000) : 0;
}

function topicTagHaystack(it) {
  if (it == null) return '';
  if (typeof it === 'string') return it.toLowerCase();
  return [it.title, it.name, it.keyword, it.brand, it.category, it.cat]
    .filter((v) => v != null && String(v).trim() !== '')
    .map((v) => String(v).toLowerCase())
    .join(' ');
}

function topicKeywordHit(hay, kw) {
  const k = String(kw ?? '').toLowerCase().trim();
  if (!k) return false;
  if (/^[a-z0-9+#]+$/.test(k)) {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(hay);
  }
  return hay.includes(k);
}

/**
 * 오늘 글에 붙일 Threads 커뮤니티 태그(topic_tag) 1개를 고른다 — 순수 함수.
 *   - 아침(slot='morning') = 오늘의탑 커뮤니티 태그 풀 · 저녁(slot='evening') = 오늘의쇼핑 태그 풀
 *   - items(TOP 1~3위 제목/상품명/키워드/카테고리)와 키워드가 매칭되는 태그를 우선 후보로 삼는다.
 *   - 날짜(dateKey) 또는 rotationIndex 기반 로테이션으로 매 회차 다른 태그를 고른다(연속 중복 회피).
 *       · 매칭 태그 2개 이상 → 매칭 태그 사이를 로테이션
 *       · 매칭 태그 1개     → 짝수 회차엔 그 태그, 홀수 회차엔 다른 풀 태그(매번 같은 태그로 굳지 않게)
 *       · 매칭 0개          → 전체 풀을 로테이션
 * @returns {string} 1~50자 정제된 태그(항상 풀 안의 유효값)
 */
export function pickTopicTag({ slot = 'morning', items = [], dateKey = '', rotationIndex } = {}) {
  const pool = normalizeSlot(slot) === 'evening' ? EVENING_TOPIC_TAGS : MORNING_TOPIC_TAGS;
  const hays = (Array.isArray(items) ? items : []).map(topicTagHaystack).filter(Boolean);
  const scored = [];
  pool.forEach((tag, order) => {
    const kws = TOPIC_TAG_KEYWORDS[tag] || [];
    let score = 0;
    for (const kw of kws) for (const h of hays) if (topicKeywordHit(h, kw)) score++;
    if (score > 0) scored.push({ tag, score, order });
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  const hasRot = rotationIndex !== undefined && rotationIndex !== null && rotationIndex !== '' && Number.isFinite(Number(rotationIndex));
  const base = hasRot ? Math.trunc(Number(rotationIndex)) : dayNumberFromDateKey(dateKey);
  let tag;
  if (scored.length >= 2) {
    tag = scored[modPos(base, scored.length)].tag;
  } else if (scored.length === 1) {
    const match = scored[0].tag;
    if (modPos(base, 2) === 0) {
      tag = match;
    } else {
      const rest = pool.filter((t) => t !== match);
      tag = rest[modPos(base, rest.length)];
    }
  } else {
    tag = pool[modPos(base, pool.length)];
  }
  return sanitizeTopicTag(tag) || pool[0];
}

/* 훅 키워드로 쓰면 안 되는 일반어(흔한 말·조사 붙은 활용형).
   crossHot 키워드가 이 목록에 걸리면 키워드 없는 폴백 훅으로 넘어간다. */
export const HOOK_GENERIC_KEYWORDS = new Set([
  '아버지', '어머니', '엄마', '아빠', '부모', '아들', '딸', '아이', '아기', '남자', '여자', '남성', '여성',
  '사람', '사람들', '친구', '친구들', '학생', '회사', '학교', '누가', '누구', '누구도', '무엇', '뭐', '왜',
  '어디', '언제', '오늘', '어제', '내일', '오늘자', '진짜', '정말', '완전', '너무', '요즘', '요새', '이번',
  '다음', '지금', '다시', '갑자기', '역시', '의외로', '애들', '쓰는', '받은', '하는', '있는', '없는', '좋아하',
  '생각', '이야기', '얘기', '문제', '상황', '사건', '사고', '소식', '뉴스', '영상', '사진', '반응', '논란',
  '공개', '공식', '단독', '근황', '이유', '정리', '모음', '순위', '목록', '방법', '결과', '차이', '특징',
  '장점', '단점', '가장', '많이', '제일', '조금', '아주', '매우', '함께', '대한', '위한', '통한', '관련',
  '때문', '하지만', '그런데', '그리고', '그래서', '또는', '자신', '본인', '모두', '전부', '일부', '어떤',
  '무슨', '이거', '그거', '저거', '여기', '저기', '거기', '모델', '시간', '정도', '느낌', '기분', '분위기',
  '가격', '돈', '물건', '제품', '상품', '집', '일', '때', '것', '수', '등', '및', '후', '전', '중', '내', '외',
  '년', '월', '일', '주', '시', '분',
]);

/* 앱(app/js/app.js SENSITIVE_RE)과 같은 기준 + Threads 브랜드 계정에 올리지 않을
   정치·시국·성인 표현 보강. 제목 / crossHot 키워드에 하나라도 걸리면 후보에서 뺀다.
   v4.4 — 공화당·시신·살해·긴급체포·사체·성매매·강간·ㅅㅅ·좃창·글레·약혐 추가 (앱과 같은 문맥 가드)
   v4.5 — 숫자·초성 우회 욕설(씨1발·시1발·씨1팔·ㅈ같·개새끼·병'신) + 혐주의·한학자·우파·좌파·사법부·국민연금·트럼프·여야·광우병·제주대·[속보]·삼권분립 추가
   v4.5.1 — 성욕·찢재·쳐망·외모정병·성추행·성범죄·극우·극좌·배현진·안철수·MB(독립 단어)·개념녀·등신(등신대 제외)·여혐·남혐·혐) 추가
   v4.5.6 — 전·현직 대통령 이름(노무현·문재인·박근혜·이명박·김대중·김영삼·전두환·노태우·박정희·윤보선·최규하·이승만(?!큼)·윤통) 추가 */
export const SENSITIVE_RE = /(정치|대통령|국회|여당|야당|민주당|국민의힘|(?:^|[^한])국힘|공화당|(?:^|[^의])정부|장관|의원|총리|선거|후보자|(?:대통령|대선|총선|정당|여당|야당|지방선거)\s*후보|지지율|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|노무현|문재인|박근혜|이명박|김대중|김영삼|전두환|노태우|박정희|윤보선|최규하|이승만(?!큼)|윤통|계엄|북한(?!산)|외교|관세|시국선언|자살|사망|살해|살인|시신(?!경)|사체(?!험|육|조|계)|긴급체포|성폭행|성폭력|성매매|강간|마약|음주운전|학폭|학교폭력|피해자|尹|존나|ㅈㄴ|시발(?!점)|ㅅㅂ|씨[0-9]발|시[0-9]발|씨[0-9]팔|씨발|씨팔|애새끼|개새끼|새끼|병['’]신|ㅂㅅ|ㅈ같|미친년|미친놈|야동|섹스|ㅅㅅ|성교|자위|음란|야짤|야겜|후방|ㅇㅎ|19금|좆|좃창|엠창|걸레|창녀|음몽|음담|글레(?!이|스|어)|약혐|혐주의|김어준|유시민|전한길|이언주|곽상언|조희대|김명수|김건희|시위|집회|여론조사|정당|대선|총선|내란|재판(?!매)|판사|고소|고발|한녀|한남|한학자|우파|좌파|사법부|국민연금\s*(?:개혁|고갈|논란|법안|운용|적자|인상|감액|기금|정치)|트럼프|(?:^|[^가-힣])여야(?!지)|광우병|제주대|[\[［]\s*속보\s*[\]］]|삼권분립|총학생회장|(?:^|[^대])학생총회|그들|섹시|요염|비키니|노출(?!\s*(?:고정|변경|보정|계산|조정|방식|모드|값|량|시간|계))|ㅆㄷ|🍆|대진연|에타|시국|소신발언|이지영|운동권|학생운동|시위대|성욕|찢재|쳐망|외모\s*정병|성추행|성범죄|극우|극좌(?!표)|배현진|안철수|(?:^|[^A-Za-z0-9])MB(?![A-Za-z0-9])|개념녀|등신(?!대)|여혐|남혐|(?:^|[\s\[(])혐\))/i;

/* 에펨코리아 '유머 - 이슈' 게시판은 시국·정치 글이 몰리는 곳이라 통째로 뺀다 */
const ISSUE_BOARD_RE = /(유머\s*-\s*이슈)/;

/* 핫딜(뽐뿌 등) 글은 "같이 터진 글"로 보지 않는다 */
const HOTDEAL_SITE_IDS = new Set(['ppomppu']);
const HOTDEAL_CAT_RE = /(핫딜|지름|할인\s*정보|쇼핑)/;

/* 중복 판정에서 빼는 흔한 말 */
const DEDUPE_STOP = new Set([
  '오늘', '어제', '내일', '오늘자', '진짜', '정말', '완전', '너무', '요즘', '근황',
  '이슈', '사진', '영상', '단독', '속보', '공식', '논란', '반응', '모음', '정리',
  '모든', '내년', '올해', '이번', '지금', '다시', '그리고', '하지만', '그런데',
]);

const EXT_PIC_RE = /\p{Extended_Pictographic}/gu;
const EXT_PIC_ONE = /^\p{Extended_Pictographic}$/u;

/** 사람이 읽는 글자 수(=코드포인트 수) */
export function charLen(s) {
  return [...String(s ?? '')].length;
}

/**
 * Threads 500자 제한 기준 길이 — 이모지(Extended_Pictographic)는 UTF-8 바이트(4)로 보수 계산.
 * 그 밖의 문자는 JS 코드 단위 수(한글 1, 서rogate 쌍 2)로 센다.
 */
export function threadsLen(s) {
  let n = 0;
  for (const ch of String(s ?? '')) {
    if (EXT_PIC_ONE.test(ch)) n += 4;
    else n += ch.length;
  }
  return n;
}

/* ────────────────────────── 슬롯(아침/저녁) ────────────────────────── */

/** KST 시각 기준 자동 슬롯: 정오 전이면 morning, 아니면 evening */
export function autoSlot(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : Date.parse(now);
  const ms = Number.isFinite(t) ? t : Date.now();
  const kstHour = new Date(ms + 9 * 3600 * 1000).getUTCHours();
  return kstHour < 12 ? 'morning' : 'evening';
}

export function normalizeSlot(slot) {
  const s = String(slot ?? '').trim().toLowerCase();
  return SLOTS.includes(s) ? s : null;
}

/** KST 날짜 기준 그 해의 몇 번째 날인지 (1월 1일 = 1) */
export function kstDayOfYear(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : Date.parse(now);
  const ms = Number.isFinite(t) ? t : Date.now();
  const kst = new Date(ms + 9 * 3600 * 1000);
  const start = Date.UTC(kst.getUTCFullYear(), 0, 1);
  const today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  return Math.round((today - start) / 86400000) + 1;
}

const norm3 = (n) => ((Math.trunc(Number(n)) % 3) + 3) % 3;

/* ────────────────────────── 정제·필터 ────────────────────────── */

export function isHotdeal(it) {
  if (!it) return false;
  if (it.hotdeal === true || HOTDEAL_SITE_IDS.has(it.site)) return true;
  return HOTDEAL_CAT_RE.test(String(it.category || ''));
}

/** 정치·민감·욕설·성인·핫딜·예시·제목 없음 → 후보에서 제외 */
export function isExcludedItem(it) {
  if (!it || !it.id) return true;
  if (it.sample === true) return true;
  const title = String(it.title ?? '').trim();
  if (!title) return true;
  if (it.sensitive === true) return true;
  const category = String(it.category ?? '');
  if (category.includes('정치')) return true;
  if (ISSUE_BOARD_RE.test(category)) return true;
  if (isHotdeal(it)) return true;
  if (SENSITIVE_RE.test(title)) return true;
  const kw = it.crossHot?.keyword;
  if (kw && SENSITIVE_RE.test(String(kw))) return true;
  return false;
}

/** 제목에서 광고성 머리표·확장자·초성 웃음·이모지를 걷어낸다 */
export function cleanTitle(raw) {
  return String(raw ?? '')
    .replace(/^\s*(?:\[(?:속보|단독|공식|특보|오늘자|영상|사진|종합|인터뷰|자료)\]\s*)+/gi, '')
    .replace(EXT_PIC_RE, '')
    .replace(/^\s*(?:ㅇㅎ|ㅇㅎㅂ|ㅆㄷ)\s*[)）]\s*/g, '')
    .replace(/\.(?:jpg|jpeg|png|gif|webp|mp4|mov|webm|m4v|manhwa)\b/gi, '')
    .replace(/[ㅋㅎ]{2,}/g, '')
    /* v4.6 — 원문 제목에 섞인 마크다운 기호(* _ ` # >)는 평문으로 정리(< >는 낫표로 바꿔 제목 느낌 유지) */
    .replace(/</g, '〈')
    .replace(/>/g, '〉')
    .replace(/[*_`#]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:·.,]+/, '')
    .replace(/[\s\-–—:·.,]+$/, '')
    .trim();
}

export function truncate(s, max) {
  const arr = [...String(s ?? '')];
  if (arr.length <= max) return arr.join('');
  if (max <= 1) return arr.slice(0, Math.max(0, max)).join('');
  return arr.slice(0, max - 1).join('').trimEnd() + '…';
}

/** 1234 → 1,234 · 44718 → 4.5만 · 79140 → 7.9만 */
export function fmtCount(n) {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v <= 0) return '';
  if (v >= 10000) {
    const w = v / 10000;
    const rounded = w >= 10 ? Math.round(w) : Math.round(w * 10) / 10;
    return `${rounded}만`;
  }
  return v.toLocaleString('ko-KR');
}

/* ────────────────────────── 인기 점수·중복 ────────────────────────── */

/** 댓글 가중 + 추천 + 조회(100회=1점) + 교차 화제 보너스 */
export function hotScore(it) {
  const comments = Number(it?.comments) || 0;
  const votes = Number(it?.votes) || 0;
  const views = Number(it?.views) || 0;
  const cross = it?.crossHot && it.crossHot.count >= 2 ? 1 : 0;
  return comments * 2 + votes + views / 100 + cross * 150;
}

function titleKey(title) {
  return cleanTitle(title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function wordsOf(title) {
  const out = new Set();
  for (const w of cleanTitle(title).toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if ([...w].length >= 2 && !DEDUPE_STOP.has(w)) out.add(w);
  }
  return out;
}

function bigramJaccard(a, b) {
  const grams = (s) => {
    const arr = [...s];
    const g = new Set();
    for (let i = 0; i < arr.length - 1; i++) g.add(arr[i] + arr[i + 1]);
    return g;
  };
  const ga = grams(a);
  const gb = grams(b);
  if (!ga.size || !gb.size) return 0;
  let inter = 0;
  for (const x of ga) if (gb.has(x)) inter++;
  return inter / (ga.size + gb.size - inter);
}

/** 같은 사건·같은 글을 두 번 싣지 않는다 (제목 유사 · 핵심 단어 겹침 · 같은 교차 키워드) */
export function isDuplicate(a, b) {
  const ta = typeof a === 'string' ? a : a?.title;
  const tb = typeof b === 'string' ? b : b?.title;
  const ka = titleKey(ta);
  const kb = titleKey(tb);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (Math.min(ka.length, kb.length) >= 8 && (ka.includes(kb) || kb.includes(ka))) return true;
  if (bigramJaccard(ka, kb) >= 0.55) return true;
  const wa = wordsOf(ta);
  const wb = wordsOf(tb);
  if (wa.size && wb.size) {
    let shared = 0;
    for (const w of wa) if (wb.has(w)) shared++;
    if (shared >= 2 && shared / Math.min(wa.size, wb.size) >= 0.3) return true;
  }
  const kwa = a && typeof a === 'object' ? a.crossHot?.keyword : null;
  const kwb = b && typeof b === 'object' ? b.crossHot?.keyword : null;
  if (kwa && kwb && kwa === kwb && [...String(kwa)].length >= 2) return true;
  return false;
}

/* ────────────────────────── 선정 ────────────────────────── */

/** 후보(이미 정제된 항목)에서 「지금 화제」 동시 이슈를 고른다 — 서로 다른 2곳 이상에서 겹친 키워드 */
export function pickTopics(eligible, max = MAX_TOPICS) {
  const groups = new Map();
  for (const it of eligible) {
    const c = it?.crossHot;
    const kw = String(c?.keyword ?? '').trim();
    if (!kw || !(Number(c?.count) >= 2)) continue;
    if (CROSS_STOPWORDS.has(kw)) continue;
    if (SENSITIVE_RE.test(kw)) continue;
    let g = groups.get(kw);
    if (!g) {
      g = { keyword: kw, sites: new Set(), items: [] };
      groups.set(kw, g);
    }
    g.items.push(it);
    if (it.site) g.sites.add(it.site);
  }
  const list = [];
  for (const g of groups.values()) {
    // 정제 후 남은 글이 서로 다른 2개 커뮤니티 이상에 있어야 "동시 이슈"로 본다
    if (g.sites.size < 2) continue;
    list.push({ keyword: g.keyword, sites: [...g.sites], siteCount: g.sites.size, itemCount: g.items.length });
  }
  list.sort((a, b) =>
    b.siteCount - a.siteCount ||
    b.itemCount - a.itemCount ||
    a.keyword.localeCompare(b.keyword, 'ko'));
  return list.slice(0, Math.max(0, max));
}

/** 훅 키워드로 쓰면 안 되는 일반어인가 */
export function isGenericHookKeyword(kw) {
  const s = String(kw ?? '').trim();
  if (!s) return true;
  if ([...s].length < 2) return true;
  if (HOOK_GENERIC_KEYWORDS.has(s)) return true;
  if (CROSS_STOPWORDS.has(s)) return true;
  if (SENSITIVE_RE.test(s)) return true;
  return false;
}

/** 훅에 쓸 실제 crossHot 키워드 — 일반어(아버지·누가 등)는 건너뛰고 첫 유효 키워드를 고른다 */
export function pickHookTopic(eligible) {
  const topics = pickTopics(eligible, 12);
  return topics.find((t) => !isGenericHookKeyword(t.keyword)) || null;
}

/** 전체 인기 TOP N — 점수 순, 중복 제외 */
export function pickTopPosts(eligible, n = TOP_N) {
  const ranked = [...eligible].sort((a, b) =>
    hotScore(b) - hotScore(a) ||
    (Number(a.rank) || 999) - (Number(b.rank) || 999) ||
    String(a.id).localeCompare(String(b.id)));
  const picked = [];
  for (const it of ranked) {
    if (picked.length >= n) break;
    if (picked.some((p) => p.id === it.id || isDuplicate(p, it))) continue;
    picked.push(it);
  }
  return picked;
}

/* ────────────────────────── 글쓰기 ────────────────────────── */

/** 항목 하나에 붙는 단일 지표 — 댓글 우선, 없으면 추천 → 조회 (병기하지 않는다) */
export function singleMetric(it) {
  const c = fmtCount(it?.comments);
  if (c) return `댓글 ${c}`;
  const vote = fmtCount(it?.votes);
  if (vote) return `추천 ${vote}`;
  const v = fmtCount(it?.views);
  if (v) return `조회 ${v}`;
  return '';
}

/** 아침 항목 한 줄: `1. 제목 (댓글 2,354)` — 커뮤니티명 없음, 지표 하나만 */
export function postItemLine(it, num, titleMax = MORNING_TITLE_MAX) {
  const title = truncate(cleanTitle(it?.title), titleMax);
  const metric = singleMetric(it);
  return `${num}. ${title}${metric ? ` (${metric})` : ''}`;
}

/**
 * 아침 훅 3종 — KST 날짜 % 3.
 *  0: 🔥 {키워드} {n}곳에서 동시에 터졌어요 / 폴백 🔥 오늘 {아침|저녁} 커뮤니티 제일 뜨거운 {k}개
 *  1: '{제목 앞 15자}…' 이 글에서 갈렸어요 / 폴백 🔥 오늘 {아침|저녁} 제일 말 많은 글 {k}개
 *  2: 오늘 {키워드} 얘기가 왜 이렇게 많을까요? / 폴백 오늘 {아침|저녁} 가장 뜨거웠던 글 {k}개
 */
export function morningHook(rot, { keyword = null, siteCount = 0, title = '', count = MAIN_ITEMS, when = '아침' } = {}) {
  const k = Number(count) || MAIN_ITEMS;
  const kw = String(keyword ?? '').trim();
  const r = norm3(rot);
  if (r === 0) {
    return kw && Number(siteCount) >= 2
      ? `🔥 ${kw} ${Number(siteCount)}곳에서 동시에 터졌네요 ㅋㅋ`
      : `🔥 오늘 ${when} 커뮤니티에서 제일 뜨거운 ${k}개 골라봤거든요 ㅋㅋ`;
  }
  if (r === 1) {
    const t = String(title ?? '').trim();
    if (!t) return `🔥 오늘 ${when} 말이 제일 많은 글 ${k}개예요`;
    const arr = [...t];
    const head = arr.slice(0, 15).join('').trimEnd();
    const quoted = arr.length > 15 ? `${head}…` : head;
    return `'${quoted}' 이 글에서 반응이 갈렸네요 ㅋㅋ`;
  }
  return kw ? `오늘 ${kw} 얘기 왜 이렇게 많죠? ㅋㅋ` : `오늘 ${when} 제일 뜨거웠던 글 ${k}개예요`;
}

/** 저녁 오늘의쇼핑 훅 3종 — KST 날짜 % 3 (사이트 수 고정 문구 없음 · v5.0 담백한 구어체) */
export function eveningHook(rot, { count = MAIN_ITEMS } = {}) {
  const k = Number(count) || MAIN_ITEMS;
  const r = norm3(rot);
  if (r === 0) return '🛒 오늘 저녁 제일 많이 담긴 상품이에요';
  if (r === 1) return `🛒 지금 제일 잘 팔리는 인기 상품 ${k}개네요 ㅋㅋ`;
  return '🛒 오늘 장바구니에 제일 많이 담긴 것들이에요';
}

function composeMorningMain({ hook, posts, question, subtle, titleMax }) {
  const lines = [hook, ''];
  posts.forEach((it, i) => lines.push(postItemLine(it, i + 1, titleMax)));
  lines.push('', question);
  if (subtle) lines.push(SUBTLE_REPLY_LINE);
  return lines.join('\n');
}

function composeMorningReply(replyPosts, titleMax) {
  const lines = [];
  replyPosts.forEach((it, i) => lines.push(postItemLine(it, i + MAIN_ITEMS + 1, titleMax)));
  if (lines.length) lines.push('');
  lines.push(APP_DOWNLOAD_LINE);
  return lines.join('\n');
}

function feedSiteCount(feed, items) {
  const sites = Array.isArray(feed?.meta?.sites) ? feed.meta.sites.length : 0;
  if (sites > 0) return sites;
  const ids = new Set(items.map((it) => it?.site).filter(Boolean));
  return ids.size;
}

function summarizePost(it) {
  return {
    id: it.id,
    site: it.site,
    short: it.short,
    title: cleanTitle(it.title),
    comments: it.comments ?? null,
    views: it.views ?? null,
    votes: it.votes ?? null,
  };
}

/**
 * feed.json → Threads 글 한 편(본문 3개 + 첫 댓글 초안 2개).
 * @param {object} feed app/data/feed.json 객체
 * @param {{slot?: 'morning'|'evening', now?: Date|string|number, rot?: number, maxChars?: number, topN?: number, maxTopics?: number}} [opts]
 * @returns {{ok: boolean, text: string, reply: string, slot: 'morning'|'evening', kind: 'top', reason?: string,
 *            meta: {charCount: number, codePoints: number, replyCharCount: number, replyCodePoints: number,
 *                   siteCount: number, rotation: number, hook: string, question: string,
 *                   topics: Array, posts: Array, replyPosts: Array}}}
 */
export function buildPost(feed, opts = {}) {
  const now = opts.now instanceof Date || opts.now != null ? new Date(opts.now) : new Date();
  const slot = normalizeSlot(opts.slot) || autoSlot(Number.isNaN(now.getTime()) ? new Date() : now);
  const maxChars = Number.isFinite(Number(opts.maxChars)) ? Number(opts.maxChars) : MAX_CHARS;
  const topN = Number.isFinite(Number(opts.topN)) ? Math.max(1, Math.floor(Number(opts.topN))) : TOP_N;
  const maxTopics = Number.isFinite(Number(opts.maxTopics)) ? Number(opts.maxTopics) : MAX_TOPICS;
  const rot = Number.isInteger(opts.rot) ? norm3(opts.rot) : kstDayOfYear(Number.isNaN(now.getTime()) ? new Date() : now) % 3;
  const when = slot === 'morning' ? '아침' : '저녁';

  const items = Array.isArray(feed?.items) ? feed.items : [];
  const siteCount = feedSiteCount(feed, items);
  /* v4.5.6 — 예전 feed.json·캐시에 불용어 교차 키워드가 남아 있어도 화제·가산점에 쓰지 않는다 */
  const eligible = items
    .filter((it) => !isExcludedItem(it))
    .map((it) => {
      const kw = it?.crossHot?.keyword;
      if (kw && CROSS_STOPWORDS.has(String(kw).trim())) {
        const { crossHot: _drop, ...rest } = it;
        return rest;
      }
      return it;
    });

  const topics = pickTopics(eligible, maxTopics);
  let posts = pickTopPosts(eligible, topN);

  if (!posts.length) {
    return {
      ok: false,
      text: '',
      reply: '',
      slot,
      kind: 'top',
      reason: '표시할 수 있는 글이 없습니다',
      topicTag: null,
      meta: {
        charCount: 0, codePoints: 0, replyCharCount: 0, replyCodePoints: 0,
        siteCount, rotation: rot, hook: '', question: '', topicTag: null,
        topics: [], posts: [], replyPosts: [],
      },
    };
  }

  const hookTopic = pickHookTopic(eligible);
  const question = MORNING_QUESTIONS[rot].replace('아침', when);
  let titleMax = MORNING_TITLE_MAX;

  const build = () => {
    const mainPosts = posts.slice(0, MAIN_ITEMS);
    const replyPosts = posts.slice(MAIN_ITEMS);
    const hook = morningHook(rot, {
      keyword: hookTopic?.keyword ?? null,
      siteCount: hookTopic?.siteCount ?? 0,
      title: cleanTitle(mainPosts[0]?.title ?? ''),
      count: mainPosts.length,
      when,
    });
    const text = composeMorningMain({ hook, posts: mainPosts, question, subtle: replyPosts.length > 0, titleMax });
    const reply = composeMorningReply(replyPosts, titleMax);
    return { text, reply, hook, mainPosts, replyPosts };
  };

  let cur = build();
  /* 500자(Threads 기준) 예산: 제목 길이 → 글 수 → 제목 길이 한 번 더 */
  while (threadsLen(cur.text) > maxChars && titleMax > 8) {
    titleMax -= 2;
    cur = build();
  }
  while (threadsLen(cur.text) > maxChars && posts.length > 1) {
    posts = posts.slice(0, -1);
    cur = build();
  }
  while (threadsLen(cur.text) > maxChars && titleMax > 2) {
    titleMax -= 1;
    cur = build();
  }
  const ok = threadsLen(cur.text) <= maxChars && threadsLen(cur.reply) <= maxChars;
  /* v5.0 — 오늘의탑(커뮤니티) 글: TOP 1~3위 제목/키워드와 매칭되는 태그를 우선, 날짜 로테이션 */
  const topicTag = pickTopicTag({
    slot: 'morning',
    items: cur.mainPosts.map((it) => ({ title: cleanTitle(it.title), keyword: it.crossHot?.keyword, category: it.category })),
    dateKey: kstDateStamp(now),
  });

  return {
    ok,
    text: ok ? cur.text : '',
    reply: ok ? cur.reply : '',
    slot,
    kind: 'top',
    topicTag,
    reason: ok ? undefined : '글자 수 한도에 맞추지 못했습니다',
    meta: {
      charCount: threadsLen(cur.text),
      codePoints: charLen(cur.text),
      replyCharCount: threadsLen(cur.reply),
      replyCodePoints: charLen(cur.reply),
      siteCount,
      rotation: rot,
      hook: cur.hook,
      question,
      topicTag,
      topics,
      posts: cur.mainPosts.map(summarizePost),
      replyPosts: cur.replyPosts.map(summarizePost),
    },
  };
}

/* ────────────────────────── 오늘의쇼핑 (저녁 슬롯) ────────────────────────── */

/* v4.9 — 상품명에 섞인 모델/상품코드 제거: (GQDCK009D) · [CRS212854/0118127] · [ABC123] · 잘린 꼬리 (GQDCK… / (GQDCK...
   대문자로 시작하는 영숫자 코드만 지운다 — 80ml 2개 · 500g · 6종 골라담기 · [Premium] · (2개입) 같은 용량/수량/옵션 표기는 그대로 둔다. */
function looksLikeProductCode(code, truncated = false) {
  const s = String(code ?? '').replace(/[^A-Z0-9]/g, '');
  if (s.length < 4) return false;
  if (!/[A-Z]/.test(s)) return false;
  /* GQDCK… 처럼 잘린 코드는 숫자가 안 보일 수 있다 — 잘린 경우에만 허용 */
  if (!/[0-9]/.test(s) && !truncated) return false;
  return true;
}

export function stripProductCode(raw) {
  let s = String(raw ?? '');
  /* 닫힌 괄호/대괄호: (GQDCK009D) [CRS212854/0118127] [ABC123] (GQDCK009D...) (GQDCK…) */
  s = s.replace(/[\s]*[\(\[]\s*([A-Z][A-Z0-9/\-_]{2,})\s*(…|\.\.\.)?\s*[\)\]]/g, (m, code, dots) => (
    looksLikeProductCode(code, Boolean(dots)) ? ' ' : m));
  /* 닫히지 않은 채 끝이 잘린 꼬리 코드: "... 가디건 (GQDCK…" / "... [GQDCK..." */
  s = s.replace(/[\s]*[\(\[]\s*([A-Z][A-Z0-9/\-_]{2,})\s*(?:…|\.\.\.)\s*$/, (m, code) => (
    looksLikeProductCode(code, true) ? '' : m));
  return s.replace(/[ \t]{2,}/g, ' ');
}

/** 상품명 정제 — 마크다운 링크·기호·이모지·느낌표·상품코드 제거, < >는 낫표 */
export function cleanProductName(raw) {
  const noMdLink = String(raw ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  /* 잘린 꼬리 코드((GQDCK...)의 말줄임을 cleanTitle 이 먼저 지우지 않게 코드 제거를 먼저 한다 */
  return cleanTitle(stripProductCode(noMdLink))
    .replace(/[!！]+/g, ' ')
    .replace(/[©®™|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:·.,]+/, '')
    .replace(/[\s\-–—:·.,]+$/, '')
    .trim();
}

/** 24900 → 24,900원 */
export function fmtPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '';
  return `${Math.round(v).toLocaleString('ko-KR')}원`;
}

const BROKEN_PRODUCT_RE = /^(?:null|undefined|n\/?a|상품명?\s*없음|제목\s*없음|[-–—0\s]+)$/i;

/**
 * 오늘의쇼핑 feed.json 의 products(배열 row + cols) 를 객체로 풀어낸다.
 * cols = [id, site, brand, name, price, orig, disc, img, url, cat, cross, pct, score, hot, bundle, rd]
 * site 는 sites 배열의 인덱스(숫자). 객체 형태 row 도 그대로 받는다(테스트·호환용).
 */
export function decodeShoppingProducts(feed) {
  const sites = Array.isArray(feed?.sites) ? feed.sites : [];
  const cols = Array.isArray(feed?.cols) ? feed.cols : null;
  const rows = Array.isArray(feed?.products) ? feed.products : [];
  return rows.map((row, index) => {
    let o = {};
    if (Array.isArray(row)) {
      if (cols) cols.forEach((c, j) => { o[c] = row[j]; });
    } else if (row && typeof row === 'object') {
      o = { ...row };
    }
    const siteRaw = o.site;
    let siteObj = null;
    if (typeof siteRaw === 'number' && Number.isInteger(siteRaw) && sites[siteRaw]) siteObj = sites[siteRaw];
    else if (typeof siteRaw === 'string') {
      const n = Number(siteRaw);
      if (Number.isInteger(n) && sites[n]) siteObj = sites[n];
      else siteObj = sites.find((s) => s && s.id === siteRaw) || null;
    }
    const price = Number(o.price);
    const score = o.score == null || o.score === '' ? null : Number(o.score);
    const rdRaw = o.rd;
    return {
      id: String(o.id ?? `idx-${index}`),
      index,
      siteId: String(siteObj?.id ?? (typeof siteRaw === 'string' ? siteRaw : siteRaw ?? '')),
      mall: String(siteObj?.name ?? o.siteName ?? o.mall ?? '').trim(),
      brand: String(o.brand ?? '').trim(),
      name: String(o.name ?? o.title ?? '').trim(),
      price,
      orig: o.orig == null || o.orig === '' ? null : Number(o.orig),
      disc: o.disc == null || o.disc === '' ? null : Number(o.disc),
      rankDelta: rdRaw == null || rdRaw === '' || !Number.isFinite(Number(rdRaw)) ? null : Number(rdRaw),
      category: String(o.cat ?? o.category ?? '').trim(),
      score: Number.isFinite(score) ? score : null,
      hot: Number(o.hot) || 0,
      cross: Number(o.cross) || 0,
      url: String(o.url ?? ''),
      siteStale: siteObj ? (siteObj.ok === false || siteObj.stale === true || siteObj.carried === true) : false,
    };
  });
}

/** 상품 후보 제외: 깨진 제목·가격/몰 없음·민감어 */
export function isExcludedProduct(p) {
  if (!p) return true;
  const rawName = String(p.name ?? '').trim();
  if (!rawName) return true;
  const name = cleanProductName(rawName);
  if ([...name].length < 2) return true;
  if (BROKEN_PRODUCT_RE.test(name)) return true;
  if (!(Number(p.price) > 0) || !Number.isFinite(Number(p.price))) return true;
  if (!String(p.mall ?? '').trim()) return true;
  if (SENSITIVE_RE.test(rawName) || SENSITIVE_RE.test(name)) return true;
  if (p.brand && SENSITIVE_RE.test(String(p.brand))) return true;
  return false;
}

function brandKeyOf(p) {
  return String(p?.brand ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * 저녁 오늘의쇼핑 TOP N — 점수(score) 순 + 다양성(다른 쇼핑몰·다른 브랜드·제목 중복 없음).
 * 1차: 신선한 몰 · 몰 중복 없음 · 브랜드 중복 없음 → 부족하면 브랜드 → 몰 → 신선도 순으로 완화.
 */
export function pickShoppingProducts(feed, n = TOP_N) {
  const decoded = decodeShoppingProducts(feed);
  const eligible = decoded.filter((p) => !isExcludedProduct(p));
  const ranked = [...eligible].sort((a, b) =>
    (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
    (b.hot - a.hot) ||
    (b.cross - a.cross) ||
    a.index - b.index);
  const picked = [];
  const pickedIds = new Set();
  const usedSite = new Set();
  const usedBrand = new Set();
  const isDup = (p) => picked.some((q) =>
    q.id === p.id ||
    titleKey(q.name) === titleKey(p.name) ||
    isDuplicate(q.name, p.name));
  const passes = [
    { fresh: true, uniqueSite: true, uniqueBrand: true },
    { fresh: true, uniqueSite: true, uniqueBrand: false },
    { fresh: false, uniqueSite: true, uniqueBrand: true },
    { fresh: false, uniqueSite: false, uniqueBrand: true },
    { fresh: false, uniqueSite: false, uniqueBrand: false },
  ];
  for (const rule of passes) {
    if (picked.length >= n) break;
    for (const p of ranked) {
      if (picked.length >= n) break;
      if (pickedIds.has(p.id) || isDup(p)) continue;
      if (rule.fresh && p.siteStale) continue;
      if (rule.uniqueSite && usedSite.has(p.siteId)) continue;
      const bk = brandKeyOf(p);
      if (rule.uniqueBrand && bk && usedBrand.has(bk)) continue;
      const clean = { ...p, name: cleanProductName(p.name) };
      picked.push(clean);
      pickedIds.add(p.id);
      usedSite.add(p.siteId);
      if (bk) usedBrand.add(bk);
    }
  }
  return picked;
}

function shoppingSiteCount(feed) {
  const total = Number(feed?.totals?.sitesTotal);
  if (Number.isFinite(total) && total > 0) return total;
  const sites = Array.isArray(feed?.sites) ? feed.sites.length : 0;
  return sites;
}

/**
 * 할인율(%) — 정가(orig) > 판매가(price) 일 때만, 1~95% 범위만 인정. 아니면 0(표시 안 함).
 * disc 값이 있으면 그대로(반올림), 없으면 orig/price 로 계산.
 */
export function discountPct(p) {
  const price = Number(p?.price);
  const orig = Number(p?.orig);
  if (!(price > 0) || !(orig > price)) return 0;
  const disc = Number(p?.disc);
  const pct = Number.isFinite(disc) && disc > 0 ? Math.round(disc) : Math.round((1 - price / orig) * 100);
  if (pct < 1 || pct > 95) return 0;
  return pct;
}

/** 저녁 항목 한 줄: `1. 상품명 (몰 · 24,900원 · 77%↓)` — 할인율은 조건 맞을 때만 */
export function shoppingItemLine(p, num, nameMax = SHOPPING_NAME_MAX) {
  const name = truncate(cleanProductName(p?.name), nameMax);
  const parts = [];
  if (p?.mall) parts.push(String(p.mall));
  const price = fmtPrice(p?.price);
  if (price) parts.push(price);
  const pct = discountPct(p);
  if (pct) parts.push(`${pct}%↓`);
  return `${num}. ${name}${parts.length ? ` (${parts.join(' · ')})` : ''}`;
}

function composeShoppingMain({ hook, products, question, subtle, nameMax }) {
  const lines = [hook, ''];
  products.forEach((p, i) => lines.push(shoppingItemLine(p, i + 1, nameMax)));
  lines.push('', question);
  if (subtle) lines.push(SUBTLE_REPLY_LINE);
  return lines.join('\n');
}

function composeShoppingReply(replyProducts, nameMax) {
  const lines = [];
  replyProducts.forEach((p, i) => lines.push(shoppingItemLine(p, i + MAIN_ITEMS + 1, nameMax)));
  if (lines.length) lines.push('');
  lines.push(APP_DOWNLOAD_LINE);
  return lines.join('\n');
}

function summarizeProduct(p) {
  return {
    id: p.id,
    site: p.siteId,
    mall: p.mall,
    brand: p.brand,
    name: p.name,
    price: p.price,
    orig: p.orig ?? null,
    disc: p.disc ?? null,
    discountPct: discountPct(p),
    rankDelta: p.rankDelta ?? null,
    category: p.category,
    score: p.score,
  };
}

/**
 * 오늘의쇼핑 feed.json → 저녁 Threads 글 (본문 3개 + 첫 댓글 초안 2개 · 500자 이하).
 * @returns {{ok: boolean, text: string, reply: string, slot: 'evening', kind: 'shopping', reason?: string,
 *            meta: {charCount: number, codePoints: number, replyCharCount: number, replyCodePoints: number,
 *                   siteCount: number, rotation: number, hook: string, question: string,
 *                   products: Array, replyProducts: Array}}}
 */
export function buildShoppingPost(feed, opts = {}) {
  const maxChars = Number.isFinite(Number(opts.maxChars)) ? Number(opts.maxChars) : MAX_CHARS;
  const topN = Number.isFinite(Number(opts.topN)) ? Math.max(1, Math.floor(Number(opts.topN))) : TOP_N;
  const now = opts.now != null ? new Date(opts.now) : new Date();
  const rot = Number.isInteger(opts.rot) ? norm3(opts.rot) : kstDayOfYear(Number.isNaN(now.getTime()) ? new Date() : now) % 3;
  const siteCount = shoppingSiteCount(feed);
  let products = pickShoppingProducts(feed, topN);

  if (!products.length) {
    return {
      ok: false,
      text: '',
      reply: '',
      slot: 'evening',
      kind: 'shopping',
      reason: '표시할 수 있는 상품이 없습니다',
      topicTag: null,
      meta: {
        charCount: 0, codePoints: 0, replyCharCount: 0, replyCodePoints: 0,
        siteCount, rotation: rot, hook: '', question: '', topicTag: null, products: [], replyProducts: [],
      },
    };
  }

  const question = EVENING_QUESTIONS[rot];
  let nameMax = SHOPPING_NAME_MAX;

  const build = () => {
    const mainProducts = products.slice(0, MAIN_ITEMS);
    const replyProducts = products.slice(MAIN_ITEMS);
    const hook = eveningHook(rot, { count: mainProducts.length });
    const text = composeShoppingMain({ hook, products: mainProducts, question, subtle: replyProducts.length > 0, nameMax });
    const reply = composeShoppingReply(replyProducts, nameMax);
    return { text, reply, hook, mainProducts, replyProducts };
  };

  let cur = build();
  /* 500자(Threads 기준) 예산: 상품명 길이 → 상품 수 → 상품명 길이 한 번 더 */
  while (threadsLen(cur.text) > maxChars && nameMax > 10) {
    nameMax -= 2;
    cur = build();
  }
  while (threadsLen(cur.text) > maxChars && products.length > 1) {
    products = products.slice(0, -1);
    cur = build();
  }
  while (threadsLen(cur.text) > maxChars && nameMax > 3) {
    nameMax -= 1;
    cur = build();
  }
  const ok = threadsLen(cur.text) <= maxChars && threadsLen(cur.reply) <= maxChars;
  /* v5.0 — 오늘의쇼핑(저녁) 글: TOP 1~3위 상품명/브랜드/카테고리 매칭 태그를 우선, 날짜 로테이션 */
  const topicTag = pickTopicTag({
    slot: 'evening',
    items: cur.mainProducts.map((p) => ({ name: p.name, brand: p.brand, category: p.category })),
    dateKey: kstDateStamp(now),
  });

  return {
    ok,
    text: ok ? cur.text : '',
    reply: ok ? cur.reply : '',
    slot: 'evening',
    kind: 'shopping',
    topicTag,
    reason: ok ? undefined : '글자 수 한도에 맞추지 못했습니다',
    meta: {
      charCount: threadsLen(cur.text),
      codePoints: charLen(cur.text),
      replyCharCount: threadsLen(cur.reply),
      replyCodePoints: charLen(cur.reply),
      siteCount,
      rotation: rot,
      hook: cur.hook,
      question,
      topicTag,
      products: cur.mainProducts.map(summarizeProduct),
      replyProducts: cur.replyProducts.map(summarizeProduct),
    },
  };
}

/** 오늘의쇼핑 feed 브랜치 raw JSON 받아오기 (실패하면 throw) */
export async function fetchShoppingFeed(url = DEFAULT_SHOPPING_FEED_URL, { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch를 쓸 수 없습니다');
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal });
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? '?'}`);
  const feed = await res.json();
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.products)) throw new Error('쇼핑 feed 형식이 아닙니다(products 없음)');
  return feed;
}

/* ────────────────────────── 발행 가드 & Threads Graph API ────────────────────────── */

const hasValue = (v) => typeof v === 'string' && v.trim().length > 0;

/** 세 조건이 모두 참일 때만 true */
export function shouldPublish(env = process.env) {
  return env?.ENABLE_THREADS_PUBLISH === 'true' &&
    hasValue(env?.THREADS_USER_ID) &&
    hasValue(env?.THREADS_ACCESS_TOKEN);
}

/** 실행 모드 결정: 기본은 항상 드라이런, --dry-run=false + 환경변수 3개일 때만 발행 */
export function resolvePublishMode({ dryRun = true, env = process.env } = {}) {
  if (dryRun) return { publish: false, mode: 'dry-run', reason: '드라이런(기본)' };
  if (env?.ENABLE_THREADS_PUBLISH !== 'true') return { publish: false, mode: 'dry-run', reason: 'ENABLE_THREADS_PUBLISH가 true가 아님' };
  if (!hasValue(env?.THREADS_USER_ID) || !hasValue(env?.THREADS_ACCESS_TOKEN)) {
    return { publish: false, mode: 'dry-run', reason: 'THREADS_USER_ID / THREADS_ACCESS_TOKEN 없음' };
  }
  return { publish: true, mode: 'publish', reason: '발행 스위치 ON' };
}

async function readJsonSafe(res) {
  try {
    return typeof res?.json === 'function' ? await res.json() : null;
  } catch {
    return null;
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 게시 실패가 일시적(컨테이너 준비 지연·레이트리밋·서버 오류)인지 판단 */
export function isTransientPublishError(status, message, code) {
  if (status === 404 || status === 429 || status >= 500) return true;
  const msg = `${message ?? ''} ${code ?? ''}`.toLowerCase();
  return /does not exist|not exist|in[_\s-]?progress|not ready|try again|temporar|unavailable|timeout/.test(msg);
}

/**
 * 컨테이너 준비 상태 폴링: GET /{creation_id}?fields=status,error_message&access_token=...
 * - IN_PROGRESS·404·5xx·네트워크 오류 → intervalMs 후 재시도 (최대 attempts회)
 * - FINISHED·PUBLISHED·READY → 준비 완료
 * - ERROR·EXPIRED → 즉시 중단(치명 오류)
 * - 필드 미지원 등 4xx → 폴링을 건너뛰고 게시를 시도한다
 */
async function waitForContainerReady(creationId, {
  token, headers, fetchImpl, sleep, attempts, intervalMs,
}) {
  let last = { ready: false, error: null, status: null };
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const url = `${GRAPH_BASE}/${encodeURIComponent(String(creationId))}?fields=status,error_message&access_token=${encodeURIComponent(token)}`;
    let res = null;
    let data = null;
    try {
      res = await fetchImpl(url, { method: 'GET', headers });
      data = await readJsonSafe(res);
    } catch (err) {
      last = { ready: false, transient: true, error: err?.message || String(err) };
      if (attempt < attempts) await sleep(intervalMs);
      continue;
    }
    if (res?.ok) {
      const status = String(data?.status ?? '').toUpperCase();
      if (status === 'ERROR' || status === 'EXPIRED') {
        return { ready: false, fatal: true, status, error: data?.error_message || `컨테이너 상태 ${status}` };
      }
      if (status === 'FINISHED' || status === 'PUBLISHED' || status === 'READY') {
        return { ready: true, status, attempts: attempt };
      }
      last = { ready: false, status: status || 'UNKNOWN', error: data?.error_message || null };
    } else {
      const status = res?.status ?? null;
      const msg = data?.error?.message || (status ? `HTTP ${status}` : null);
      last = { ready: false, httpStatus: status, status: null, error: msg };
      if (status && status !== 404 && status !== 429 && status < 500) {
        // fields 파라미터 등을 지원하지 않는 응답이면 폴링을 건너뛰고 게시를 시도한다
        return { ready: false, skipPoll: true, httpStatus: status, error: msg };
      }
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ready: false, timedOut: true };
}

/**
 * 공식 Threads Graph API 2단계 발행 (컨테이너 생성 → 준비 폴링 → 게시).
 * 가드(shouldPublish)가 false면 fetch를 "절대" 호출하지 않고 skipped로 끝난다.
 * replyToId 를 주면 `reply_to_id=<부모 글 id>` 를 붙여 첫 댓글(답글)로 만든다.
 *
 * v4.7.1 — 생성 직후 0초 만에 threads_publish 를 부르면 "The requested resource does not exist"
 * 가 나므로, 컨테이너 상태를 폴링(최대 5회·3초 간격)하고 게시가 일시 오류면 3초 백오프로 최대 3회 재시도한다.
 */
async function publishContent(text, {
  replyToId = null,
  imageUrl = null,
  topicTag = null,
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleep = defaultSleep,
  pollAttempts = CONTAINER_POLL_ATTEMPTS,
  pollIntervalMs = CONTAINER_POLL_INTERVAL_MS,
  publishRetries = PUBLISH_RETRY_ATTEMPTS,
  retryBackoffMs = PUBLISH_RETRY_BACKOFF_MS,
} = {}) {
  if (!shouldPublish(env)) {
    return { ok: false, skipped: true, reason: '발행 스위치 OFF 또는 Threads 인증 정보 없음' };
  }
  const body = String(text ?? '');
  if (!body.trim()) return { ok: false, skipped: true, reason: '빈 글은 발행하지 않습니다' };
  if (threadsLen(body) > MAX_CHARS) {
    return { ok: false, skipped: true, reason: `글자 수 초과(${threadsLen(body)} > ${MAX_CHARS})` };
  }
  if (typeof fetchImpl !== 'function') return { ok: false, skipped: true, reason: 'fetch를 쓸 수 없습니다' };

  const userId = encodeURIComponent(String(env.THREADS_USER_ID).trim());
  const token = String(env.THREADS_ACCESS_TOKEN).trim();
  const headers = { Authorization: `Bearer ${token}` };
  const image = imageUrl == null ? null : String(imageUrl).trim();
  if (image && !/^https:\/\//i.test(image)) {
    return { ok: false, skipped: true, reason: '이미지 URL은 공개 https 주소여야 합니다' };
  }
  const mediaType = image ? 'IMAGE' : 'TEXT';
  /* v5.0 — topic_tag: '.' '&' '#' 제거·1~50자 검증을 통과한 태그만 싣는다(답글에는 싣지 않는다) */
  const tag = replyToId == null ? sanitizeTopicTag(topicTag) : null;

  // 1) 미디어 컨테이너 생성 (텍스트 글 · 이미지 글 · replyToId 가 있으면 답글 · topic_tag 1개)
  const createContainer = async (withTag) => {
    const params = image
      ? { media_type: 'IMAGE', image_url: image, text: body }
      : { media_type: 'TEXT', text: body };
    if (replyToId != null && String(replyToId).trim()) params.reply_to_id = String(replyToId).trim();
    if (withTag && tag) params.topic_tag = tag;
    params.access_token = token;
    const res = await fetchImpl(`${GRAPH_BASE}/${userId}/threads`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    const data = await readJsonSafe(res);
    return { res, data };
  };

  let { res: createRes, data: created } = await createContainer(Boolean(tag));
  let topicTagDropped = false;
  let topicTagDroppedReason = null;
  if ((!createRes.ok || !created?.id) && tag && isTopicTagRejection(createRes.status, created?.error?.message)) {
    /* v5.0 안전 폴백 — API 가 topic_tag 포함 컨테이너 생성을 거절하면 topic_tag 만 빼고 즉시 재시도 */
    topicTagDropped = true;
    topicTagDroppedReason = created?.error?.message || `HTTP ${createRes.status}`;
    ({ res: createRes, data: created } = await createContainer(false));
  }
  if (!createRes.ok || !created?.id) {
    return {
      ok: false,
      step: 'create',
      mediaType,
      replyToId: replyToId ?? null,
      status: createRes.status,
      error: created?.error?.message || `HTTP ${createRes.status}`,
      topicTag: topicTagDropped ? null : tag,
      topicTagDropped,
      topicTagDroppedReason,
    };
  }
  const appliedTopicTag = topicTagDropped ? null : tag;

  // 2) 컨테이너 준비 대기 (status 폴링)
  const ready = await waitForContainerReady(created.id, {
    token, headers, fetchImpl, sleep, attempts: pollAttempts, intervalMs: pollIntervalMs,
  });
  if (ready.fatal) {
    return {
      ok: false,
      step: 'container',
      mediaType,
      replyToId: replyToId ?? null,
      status: ready.status,
      creationId: created.id,
      error: ready.error,
      topicTag: appliedTopicTag,
      topicTagDropped,
      topicTagDroppedReason,
    };
  }

  // 3) 게시 — 일시 오류(리소스 없음/IN_PROGRESS/5xx)면 백오프 후 최대 3회
  let lastErr = null;
  let attempted = 0;
  for (let attempt = 1; attempt <= Math.max(1, publishRetries); attempt++) {
    attempted = attempt;
    const publishRes = await fetchImpl(`${GRAPH_BASE}/${userId}/threads_publish`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: String(created.id), access_token: token }).toString(),
    });
    const published = await readJsonSafe(publishRes);
    if (publishRes.ok && published?.id) {
      return {
        ok: true,
        id: published.id,
        creationId: created.id,
        mediaType,
        replyToId: replyToId ?? null,
        attempts: attempt,
        waitedPolls: ready.attempts || 0,
        topicTag: appliedTopicTag,
        topicTagDropped,
        topicTagDroppedReason,
      };
    }
    const error = published?.error?.message || `HTTP ${publishRes.status}`;
    const code = published?.error?.code;
    lastErr = { status: publishRes.status, error, code };
    const transient = isTransientPublishError(publishRes.status, error, code);
    if (!transient || attempt >= publishRetries) break;
    await sleep(retryBackoffMs);
  }
  return {
    ok: false,
    step: 'publish',
    mediaType,
    replyToId: replyToId ?? null,
    status: lastErr?.status,
    creationId: created.id,
    error: lastErr?.error || '알 수 없음',
    attempts: attempted,
    topicTag: appliedTopicTag,
    topicTagDropped,
    topicTagDroppedReason,
  };
}

/**
 * v5.0 — 컨테이너 생성 거절이 topic_tag 때문일 수 있는지 판단.
 *   - 메시지에 topic_tag 가 있으면 즉시 true
 *   - 이미지/미디어/URL 문제라고 메시지가 말하면 topic_tag 재시도 대상이 아니다(false)
 *   - 인증(401/403)·레이트리밋(429)·서버오류(5xx)는 topic_tag 문제가 아니라 재시도하지 않는다
 *   - 그 밖의 400/422/404(일반 거절)는 topic_tag 만 빼고 한 번 더 시도해 본다
 */
export function isTopicTagRejection(status, message) {
  const msg = String(message ?? '');
  if (/topic[\s_-]?tag/i.test(msg)) return true;
  if (status === 401 || status === 403 || status === 429 || status >= 500) return false;
  if (/image|photo|video|media|thumbnail|url/i.test(msg)) return false;
  return status === 400 || status === 422 || status === 404;
}

/** 본문 글 발행 — imageUrl 을 주면 media_type=IMAGE(image_url + text)로 첨부 · topicTag 를 주면 topic_tag 1개 첨부 */
export async function publishThread(text, opts = {}) {
  const { imageUrl = null, topicTag = null, ...rest } = opts || {};
  return publishContent(text, { ...rest, replyToId: null, imageUrl, topicTag });
}

/** 첫 댓글(답글) 발행 — reply_to_id=<부모 글 id>. 스레드 관리 권한(threads_manage_replies)이 필요. topic_tag 는 달지 않는다 */
export async function publishReply(text, parentId, opts = {}) {
  const pid = String(parentId ?? '').trim();
  if (!pid) return { ok: false, skipped: true, reason: 'reply_to_id(부모 글 id) 없음' };
  const { topicTag: _noTag, ...rest } = opts || {};
  return publishContent(text, { ...rest, replyToId: pid, topicTag: null });
}

/* ────────────────────────── feed 읽기 (로컬 · feed 브랜치 원격 · 폴백) ────────────────────────── */

/** feed.meta.updatedAt 기준 지난 시간(분). 시각이 없으면 null */
export function feedAgeMinutes(feed, now = new Date()) {
  const t = Date.parse(feed?.meta?.updatedAt ?? '');
  const n = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(t) || !Number.isFinite(n)) return null;
  return (n - t) / 60000;
}

/** 로컬 feed 가 오래됐거나(> maxAgeMin) updatedAt 이 없으면 true */
export function isLocalFeedStale(feed, now = new Date(), maxAgeMin = LOCAL_FEED_MAX_AGE_MIN) {
  const age = feedAgeMinutes(feed, now);
  if (age == null) return true;
  return age > maxAgeMin;
}

/** feed 브랜치 raw JSON 받아오기 (실패하면 throw) */
export async function fetchFeed(url, { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch를 쓸 수 없습니다');
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal });
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? '?'}`);
  const feed = await res.json();
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.items)) throw new Error('feed 형식이 아닙니다(items 없음)');
  return feed;
}

/**
 * feed.json 로딩.
 *   ① feedUrl 명시(urlGiven)  → 원격 우선, 실패하면 로컬 폴백
 *   ② feedGiven(로컬 경로 지정) → 네트워크를 타지 않는다
 *   ③ 둘 다 없음 → 로컬이 신선하면 로컬, 없거나 오래됐으면 DEFAULT_FEED_URL 원격 → 실패 시 로컬 폴백
 * @returns {Promise<{ok: boolean, feed: object|null, source: 'local'|'remote'|null, url?: string, path?: string, fallback?: boolean, errors: string[]}>}
 */
export async function loadFeed({
  feedPath = DEFAULT_FEED_PATH,
  feedUrl = null,
  feedGiven = false,
  urlGiven = false,
  now = new Date(),
  maxAgeMin = LOCAL_FEED_MAX_AGE_MIN,
  fetchImpl = globalThis.fetch,
} = {}) {
  const errors = [];
  const tryRemote = async (url) => {
    try {
      const feed = await fetchFeed(url, { fetchImpl });
      return { ok: true, feed, source: 'remote', url, errors };
    } catch (err) {
      errors.push(`원격 feed 실패: ${url} (${err?.message || err})`);
      return null;
    }
  };
  const tryLocal = () => {
    try {
      const feed = JSON.parse(readFileSync(feedPath, 'utf8'));
      if (!feed || typeof feed !== 'object') throw new Error('JSON 객체가 아닙니다');
      return { ok: true, feed, source: 'local', path: feedPath, errors };
    } catch (err) {
      errors.push(`로컬 feed 실패: ${feedPath} (${err?.message || err})`);
      return null;
    }
  };

  if (urlGiven && feedUrl) {
    const remote = await tryRemote(feedUrl);
    if (remote) return remote;
    const local = tryLocal();
    if (local) return { ...local, fallback: true, errors };
    return { ok: false, feed: null, source: null, errors };
  }
  if (feedGiven) {
    const local = tryLocal();
    if (local) return local;
    return { ok: false, feed: null, source: null, errors };
  }
  const local = tryLocal();
  if (local && !isLocalFeedStale(local.feed, now, maxAgeMin)) return local;
  const remote = await tryRemote(feedUrl || DEFAULT_FEED_URL);
  if (remote) return remote;
  if (local) return { ...local, fallback: true, errors };
  return { ok: false, feed: null, source: null, errors };
}

/* ────────────────────────── v4.9 같은 슬롯 중복 발행 가드 · 카드 이미지 첨부 ────────────────────────── */

/** KST 날짜 YYYY-MM-DD */
export function kstDateStamp(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : Date.parse(now);
  const ms = Number.isFinite(t) ? t : Date.now();
  const d = new Date(ms + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/** 같은 슬롯 키 — "2026-12-28:morning" / "2026-12-28:evening" */
export function slotKeyOf(now, slot) {
  return `${kstDateStamp(now)}:${normalizeSlot(slot) || 'morning'}`;
}

function postedEntries(record) {
  return record && typeof record === 'object' && record.posted && typeof record.posted === 'object'
    ? record.posted
    : {};
}

/** 이미 이 날짜+슬롯 기록이 있나 (posting 선점 포함) */
export function isSlotPosted(record, key) {
  return Object.prototype.hasOwnProperty.call(postedEntries(record), key);
}

/** 기록에 슬롯 상태를 합쳐 새 기록 객체를 돌려준다 (원본 불변) */
export function markSlot(record, key, patch = {}) {
  const entries = postedEntries(record);
  const next = { ...entries, [key]: { ...(entries[key] || {}), ...patch } };
  return { version: 1, updatedAt: new Date().toISOString(), posted: next };
}

/**
 * git worktree 로 feed 브랜치 파일 읽기·쓰기.
 *   - raw.githubusercontent.com 은 CDN 캐시(~5분)가 있어 가드 판단에는 쓰지 않고 origin/feed 를 직접 fetch 해서 읽는다.
 *   - Actions checkout 자격증명을 그대로 사용하고, push 가 거절되면(동시 수정) conflict 로 돌려준다.
 */
export function createGitFeedStore({
  repoRoot = REPO_ROOT,
  worktree = path.join(os.tmpdir(), `oneultop-threads-feed-${process.pid}`),
  gitBin = 'git',
  timeoutMs = 60000,
} = {}) {
  const run = (args, cwd = repoRoot) => execFileSync(gitBin, args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: timeoutMs,
  });
  let ready = false;

  const cleanup = () => {
    if (!ready) return;
    try { run(['worktree', 'remove', '--force', worktree]); } catch { try { rmSync(worktree, { recursive: true, force: true }); } catch {} }
    try { run(['worktree', 'prune']); } catch {}
    ready = false;
  };
  const sync = () => {
    cleanup();
    try { rmSync(worktree, { recursive: true, force: true }); } catch {}
    run(['fetch', '--depth=1', 'origin', `+refs/heads/${FEED_BRANCH}:refs/remotes/origin/${FEED_BRANCH}`]);
    run(['worktree', 'add', '--detach', worktree, `origin/${FEED_BRANCH}`]);
    ready = true;
  };
  const ensure = () => { if (!ready) sync(); };

  const commitAndPush = (relPath, content, message) => {
    ensure();
    const full = path.join(worktree, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
    run(['add', '--', relPath], worktree);
    try {
      run(['diff', '--cached', '--quiet'], worktree);
      return { ok: true, unchanged: true };
    } catch { /* 변경 있음 */ }
    run(['-c', 'user.name=oneultop-threads[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-m', message], worktree);
    try {
      run(['push', 'origin', `HEAD:${FEED_BRANCH}`], worktree);
      return { ok: true };
    } catch (err) {
      const detail = String(err?.stderr || err?.message || err).trim().split('\n').slice(-2).join(' ');
      cleanup();
      return { ok: false, conflict: true, error: detail.slice(0, 300) };
    }
  };

  return {
    readJson(relPath) {
      ensure();
      const full = path.join(worktree, relPath);
      if (!existsSync(full)) return null;
      try { return JSON.parse(readFileSync(full, 'utf8')); } catch { return null; }
    },
    writeJson(relPath, obj, { message = 'threads: record' } = {}) {
      return commitAndPush(relPath, Buffer.from(`${JSON.stringify(obj, null, 2)}\n`, 'utf8'), message);
    },
    writeFile(relPath, buffer, { message = 'threads: image' } = {}) {
      return commitAndPush(relPath, buffer, message);
    },
    refresh() { cleanup(); try { sync(); return true; } catch { return false; } },
    close() { cleanup(); },
  };
}

/**
 * 중복 발행 가드 — 오늘 슬롯 기록이 이미 있으면 proceed:false(SKIP).
 * 없으면 기록에 'posting' 으로 먼저 선점(claim)해 동시 실행끼리도 한 번만 발행하게 한다.
 */
export async function claimSlot(store, key, info = {}, { force = false, now = new Date(), log = () => {} } = {}) {
  if (!store) return { proceed: true, claimed: false, reason: 'store 없음' };
  if (force) return { proceed: true, claimed: false, reason: 'force' };
  let record = null;
  try {
    record = await store.readJson(POSTED_RECORD_PATH);
  } catch (err) {
    log(`중복 가드 기록 읽기 실패(${err?.message || err}) → 가드 없이 진행`);
    return { proceed: true, claimed: false, reason: 'read-error' };
  }
  if (isSlotPosted(record, key)) {
    return { proceed: false, already: true, entry: postedEntries(record)[key], reason: 'already posted' };
  }
  const next = markSlot(record, key, { state: 'posting', startedAt: now.toISOString(), ...info });
  const w = await store.writeJson(POSTED_RECORD_PATH, next, { message: `threads: claim ${key}` });
  if (w?.conflict) {
    let record2 = null;
    try { record2 = await store.readJson(POSTED_RECORD_PATH); } catch {}
    if (isSlotPosted(record2, key)) {
      return { proceed: false, already: true, entry: postedEntries(record2)[key], reason: 'already posted (concurrent)' };
    }
    log('선점 기록 push 충돌 → 기록 없음 확인, 가드 없이 진행');
    return { proceed: true, claimed: false, reason: 'conflict' };
  }
  if (w && w.ok === false) {
    log(`선점 기록 저장 실패(${w.error || '알 수 없음'}) → 가드 없이 진행`);
    return { proceed: true, claimed: false, reason: 'write-error' };
  }
  return { proceed: true, claimed: Boolean(w?.ok) };
}

/** 발행 성공 후 기록을 'posted' 로 마무리한다 (best-effort — 실패해도 발행 결과는 유지) */
export async function recordPostedSlot(store, key, patch = {}, { log = () => {} } = {}) {
  if (!store || typeof store.writeJson !== 'function') return { ok: false, skipped: true };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const record = await store.readJson(POSTED_RECORD_PATH);
      const next = markSlot(record, key, { state: 'posted', postedAt: new Date().toISOString(), ...patch });
      const w = await store.writeJson(POSTED_RECORD_PATH, next, { message: `threads: posted ${key}` });
      if (w?.ok) return { ok: true };
      if (!w?.conflict) { log(`발행 기록 저장 실패(${w?.error || '알 수 없음'})`); return { ok: false, error: w?.error }; }
    } catch (err) {
      log(`발행 기록 저장 실패(${err?.message || err})`);
    }
  }
  return { ok: false };
}

/**
 * Threads 첨부용 카드 이미지 — 인스타 카드 생성기(ig_card.mjs)를 그대로 재활용해 1080×1350 JPEG 를 만든다.
 *   - 아침 slot + 오늘의탑 글 → buildMorningModel / 저녁 slot + 오늘의쇼핑 글 → buildEveningModel
 *   - 저녁 슬롯이 오늘의탑 피드로 폴백한 날(kind='top')은 카드 모델이 없어 텍스트 전용으로 넘긴다.
 */
export async function renderThreadsCardImage({ slot, kind, feed, now = new Date(), fontsDir = null } = {}) {
  const card = await import('./ig_card.mjs');
  let model;
  if (kind === 'shopping') model = card.buildEveningModel(feed, { now });
  else if (slot === 'morning') model = card.buildMorningModel(feed, { now });
  else throw new Error('저녁 슬롯의 오늘의탑 폴백 글은 카드 모델이 없습니다');
  if (!model?.ok) throw new Error(model?.reason || '카드 모델을 만들지 못했습니다');
  const rendered = await card.renderCard(model, { fontsDir });
  return { jpg: rendered.jpg, png: rendered.png, model };
}

/* v4.9 — 카드 이미지 공개 URL 확인(방금 feed 브랜치에 올린 파일이 raw CDN 에 반영될 때까지 재시도) */
export const THREADS_IMAGE_CHECK_ATTEMPTS = 6;
export const THREADS_IMAGE_CHECK_INTERVAL_MS = 2500;

/** 카드 이미지 URL 이 공개로 열리고 이미지인지 확인한다(실패하면 호출부가 TEXT 로 폴백) */
export async function verifyImageUrlPublic(imageUrl, {
  fetchImpl = globalThis.fetch,
  attempts = THREADS_IMAGE_CHECK_ATTEMPTS,
  intervalMs = THREADS_IMAGE_CHECK_INTERVAL_MS,
  sleep = defaultSleep,
  timeoutMs = 15000,
} = {}) {
  if (typeof fetchImpl !== 'function') return { ok: false, attempts: 0, error: 'fetch를 쓸 수 없습니다' };
  if (!/^https:\/\//i.test(String(imageUrl ?? ''))) return { ok: false, attempts: 0, error: 'https:// 공개 이미지 URL 이어야 합니다' };
  let last = { ok: false, attempts: 0, error: '확인하지 못했습니다' };
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt++) {
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const res = await fetchImpl(imageUrl, {
        method: 'GET',
        headers: { accept: 'image/jpeg,image/*;q=0.8,*/*;q=0.5', 'user-agent': 'Mozilla/5.0 (compatible; oneultop-threads-draft/1.0)' },
        signal,
      });
      if (res?.ok) {
        const ct = String(res.headers?.get?.('content-type') || '');
        if (!ct || /^image\//i.test(ct)) return { ok: true, status: res.status, contentType: ct || 'image/*', attempts: attempt };
        last = { ok: false, status: res.status, contentType: ct, attempts: attempt, error: `이미지가 아닙니다(content-type: ${ct})` };
      } else {
        last = { ok: false, status: res?.status ?? null, attempts: attempt, error: `HTTP ${res?.status ?? '?'}` };
      }
    } catch (err) {
      last = { ok: false, attempts: attempt, error: err?.message || String(err) };
    }
    if (attempt < attempts) await sleep(intervalMs);
  }
  return { ...last, ok: false, timedOut: true };
}

/** 실제 발행 시 기본 카드 첨부: 렌더 → downloads 저장 → feed 브랜치 업로드 → 공개 URL 리턴 */
async function defaultAttachImage({ slot, kind, feed, now, store, deps, stdout }) {
  const { jpg } = await renderThreadsCardImage({ slot, kind, feed, now, fontsDir: deps.fontsDir });
  const outDir = path.resolve(deps.imageOutDir || path.join(process.cwd(), 'downloads'));
  const localPath = path.join(outDir, `threads_${slot}.jpg`);
  mkdirSync(path.dirname(localPath), { recursive: true });
  writeFileSync(localPath, jpg);
  stdout(`[threads_draft] 카드 이미지 저장: ${localPath} (${jpg.length.toLocaleString('en-US')} bytes)`);
  if (!store || typeof store.writeFile !== 'function') throw new Error('feed 브랜치 이미지 업로드 수단이 없습니다');
  const rel = threadsImageRelPath(slot);
  const message = `threads: ${slot} card ${kstDateStamp(now)}`;
  let w = await store.writeFile(rel, jpg, { message });
  for (let i = 0; i < 2 && w && w.conflict; i++) w = await store.writeFile(rel, jpg, { message });
  if (!w?.ok) throw new Error(`feed 브랜치 업로드 실패(${w?.error || '알 수 없음'})`);
  const imageUrl = `${threadsImageUrl(slot)}?v=${Math.floor(Date.now() / 1000)}`;
  stdout(`[threads_draft] 카드 이미지 업로드: ${rel} → ${imageUrl}`);
  return { imageUrl, localPath };
}

/* ────────────────────────── CLI ────────────────────────── */

export function parseArgs(argv = []) {
  const out = { slot: null, dryRun: true, out: null, feed: null, feedUrl: null, shoppingFeedUrl: null, force: false, noImage: false, help: false };
  const tokens = argv.map(String);
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--dry-run=false' || a === '--publish') out.dryRun = false;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--force' || a === '--force=true') out.force = true;
    else if (a === '--force=false') out.force = false;
    else if (a === '--no-image') out.noImage = true;
    else if (a.startsWith('--slot=')) out.slot = normalizeSlot(a.slice('--slot='.length));
    else if (a === '--slot') out.slot = normalizeSlot(tokens[++i]);
    else if (a.startsWith('--out=')) out.out = a.slice('--out='.length);
    else if (a === '--out') out.out = tokens[++i] ?? null;
    else if (a.startsWith('--feed=')) out.feed = a.slice('--feed='.length);
    else if (a === '--feed') out.feed = tokens[++i] ?? null;
    else if (a.startsWith('--feed-url=')) out.feedUrl = a.slice('--feed-url='.length);
    else if (a === '--feed-url') out.feedUrl = tokens[++i] ?? null;
    else if (a.startsWith('--shopping-feed-url=')) out.shoppingFeedUrl = a.slice('--shopping-feed-url='.length);
    else if (a === '--shopping-feed-url') out.shoppingFeedUrl = tokens[++i] ?? null;
  }
  return out;
}

function usage() {
  return [
    '오늘의탑 Threads 초안 생성기 (기본 드라이런 · v4.9 카드 이미지 첨부 · 상품코드 정제 · 중복 가드)',
    '  node collector/threads_draft.mjs [--slot morning|evening] [--dry-run | --dry-run=false] [--out=경로] [--feed=경로] [--feed-url=URL] [--shopping-feed-url=URL]',
    '       [--no-image] [--force=true]',
    `  오늘의탑 원격 feed(아침): ${DEFAULT_FEED_URL}`,
    `  오늘의쇼핑 원격 feed(저녁): ${DEFAULT_SHOPPING_FEED_URL}`,
    '  실제 발행: --dry-run=false + ENABLE_THREADS_PUBLISH=true + THREADS_USER_ID + THREADS_ACCESS_TOKEN',
    '  v4.9: 발행 시 인스타 카드(1080×1350)를 feed 브랜치 ig/threads_<slot>.jpg 로 올려 IMAGE 로 첨부, 실패하면 TEXT 폴백',
    '        같은 KST 날짜+슬롯을 이미 발행했으면 [SKIP] already posted (feed 브랜치 threads/posted.json) — --force 로 우회',
    '  v5.0: 커뮤니티 태그(topic_tag)를 매 회차 다르게 1개 자동 첨부 · API 거절 시 topic_tag 만 빼고 자동 재시도',
    '  첫 댓글 자동 발행에는 threads_manage_replies 권한이 필요하며, 없으면 본문만 남기고 경고 로그 후 종료코드 0',
  ].join('\n');
}

export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(usage());
    return 0;
  }
  const stdout = deps.stdout || console.log;
  const stderr = deps.stderr || console.error;
  const now = typeof deps.now === 'function' ? deps.now() : new Date();
  const slot = args.slot || autoSlot(now);
  let result = null;
  let resultFeed = null;

  /* 저녁 슬롯: 오늘의쇼핑(feed 브랜치) 인기 상품. 실패하면 오늘의탑 저녁 글로 폴백 */
  if (slot === 'evening') {
    const shopUrl = (args.shoppingFeedUrl && String(args.shoppingFeedUrl).trim()) || DEFAULT_SHOPPING_FEED_URL;
    try {
      const shopFeed = await fetchShoppingFeed(shopUrl, { fetchImpl: deps.fetchImpl });
      const shopStamp = shopFeed?.generatedAt || '시각 없음';
      stdout(`[threads_draft] 쇼핑 feed 출처: 원격 (${shopUrl}) · ${shopStamp} · ${Array.isArray(shopFeed?.products) ? shopFeed.products.length : 0}개 상품`);
      const shopRes = buildShoppingPost(shopFeed, { now });
      if (shopRes.ok) {
        result = shopRes;
        resultFeed = shopFeed;
      } else {
        stderr(`[threads_draft] 오늘의쇼핑 초안 없음(${shopRes.reason}) → 오늘의탑 저녁 글로 폴백`);
      }
    } catch (err) {
      stderr(`[threads_draft] 오늘의쇼핑 feed 실패: ${shopUrl} (${err?.message || err}) → 오늘의탑 저녁 글로 폴백`);
    }
  }

  if (!result) {
    const feedPath = args.feed ? path.resolve(args.feed) : DEFAULT_FEED_PATH;
    const loaded = await loadFeed({
      feedPath,
      feedUrl: args.feedUrl ? String(args.feedUrl).trim() : null,
      feedGiven: Boolean(args.feed),
      urlGiven: Boolean(args.feedUrl && String(args.feedUrl).trim()),
      now,
      fetchImpl: deps.fetchImpl,
    });
    if (!loaded.ok) {
      stderr(`[threads_draft] feed.json을 읽지 못했습니다: ${loaded.errors?.join(' / ') || feedPath}`);
      return 0; // 드라이런 안전 종료
    }
    const feed = loaded.feed;
    const feedStamp = feed?.meta?.updatedAtKst || feed?.meta?.updatedAt || '시각 없음';
    if (loaded.source === 'remote') {
      stdout(`[threads_draft] feed 출처: 원격 feed 브랜치 (${loaded.url}) · ${feedStamp} · ${Array.isArray(feed?.items) ? feed.items.length : 0}건`);
    } else {
      stdout(`[threads_draft] feed 출처: 로컬${loaded.fallback ? ' 폴백' : ''} (${loaded.path}) · ${feedStamp} · ${Array.isArray(feed?.items) ? feed.items.length : 0}건`);
    }
    if (loaded.fallback && loaded.errors?.length) stdout(`[threads_draft] 원격 실패 사유: ${loaded.errors.join(' / ')}`);
    result = buildPost(feed, { slot, now });
    if (!result.ok) {
      stdout(`[threads_draft] 초안 없음: ${result.reason}`);
      return 0;
    }
    resultFeed = feed;
  }

  stdout('[본문]');
  stdout(result.text);
  stdout('---');
  if (result.reply) {
    stdout('[첫 댓글]');
    stdout(result.reply);
    stdout('---');
  }
  if (result.kind === 'shopping') {
    stdout(`[threads_draft] 본문 ${result.meta.charCount}/${MAX_CHARS}자 · 첫 댓글 ${result.meta.replyCharCount}/${MAX_CHARS}자 · slot=${result.slot} · 상품 ${result.meta.products.length}개 + 첫 댓글 ${result.meta.replyProducts.length}개 · 회전 ${result.meta.rotation}`);
  } else {
    stdout(`[threads_draft] 본문 ${result.meta.charCount}/${MAX_CHARS}자 · 첫 댓글 ${result.meta.replyCharCount}/${MAX_CHARS}자 · slot=${result.slot} · 글 ${result.meta.posts.length}개 + 첫 댓글 ${result.meta.replyPosts.length}개 · 회전 ${result.meta.rotation}`);
  }
  /* v5.0 — 이번 글에 붙일 커뮤니티 태그(topic_tag)를 콘솔에 명확히 남긴다 */
  stdout(`[threads_draft] topic_tag=${result.topicTag}`);

  const outPath = path.resolve(args.out || path.join(process.cwd(), 'downloads', DEFAULT_OUT_NAME));
  const verdict = resolvePublishMode({ dryRun: args.dryRun, env });

  if (verdict.publish) {
    // 발행 모드: 로그용으로 갱신본은 저장하되, 본문 발행 실패는 0이 아닌 코드로 알린다
    saveSample(outPath, result, stdout, stderr);
    /* node --test 러너에서는 실제 feed 브랜치·git 을 건드리지 않는다(주입한 deps.feedStore·deps.attachImage 만 사용) */
    const inTestRunner = Boolean(process.env.NODE_TEST_CONTEXT);
    const store = deps.feedStore !== undefined ? deps.feedStore : (inTestRunner ? null : createGitFeedStore());
    const key = slotKeyOf(now, slot);
    const guardLog = (msg) => stderr(`[threads_draft] ${msg}`);
    try {
      /* v4.9 — 같은 KST 날짜+슬롯 중복 발행 가드: 이미 기록이 있으면 [SKIP] 으로 exit 0 */
      if (args.force) {
        stdout('[threads_draft] --force → 중복 발행 가드 건너뜀');
      } else if (store) {
        try {
          const claim = await claimSlot(store, key, { slot, kind: result.kind }, { force: false, now, log: guardLog });
          if (!claim.proceed) {
            stdout(`[threads_draft] [SKIP] already posted: ${key} (${claim.reason})`);
            return 0;
          }
        } catch (err) {
          guardLog(`중복 가드 확인 실패(${err?.message || err}) → 가드 없이 진행`);
        }
      }

      /* v4.9 — 카드 이미지 자동 첨부. 렌더·업로드가 실패해도 본문은 TEXT 전용으로 계속 발행된다 */
      let imageUrl = null;
      if (!args.noImage) {
        try {
          const attach = deps.attachImage !== undefined ? deps.attachImage : (inTestRunner ? null : defaultAttachImage);
          if (attach) {
            const att = await attach({ slot, kind: result.kind, feed: resultFeed, now, store, deps, env, stdout, stderr });
            if (att?.imageUrl) imageUrl = att.imageUrl;
            else stderr('[threads_draft] 카드 이미지 없음 → 텍스트 전용으로 발행');
          }
        } catch (err) {
          stderr(`[threads_draft] 카드 이미지 준비 실패 → 텍스트 전용으로 발행: ${err?.message || err}`);
        }
      }

      /* 본문 발행: 이미지(IMAGE) 우선 → 실패하면 기존 TEXT 전용으로 자동 폴백 · topic_tag 1개 첨부 */
      let pub = null;
      const topicTag = result.topicTag || null;
      const noteTopicTagDrop = (p) => {
        if (p?.topicTagDropped) {
          stderr(`[threads_draft] topic_tag=${topicTag} 거절(${p.topicTagDroppedReason || '사유 없음'}) → topic_tag 없이 재시도${p.ok ? ' 성공' : ''}`);
        }
      };
      if (imageUrl) {
        /* 방금 올린 raw.githubusercontent.com 이미지가 공개로 열리는지 먼저 확인(실패하면 TEXT 폴백) */
        const verify = deps.verifyImage !== undefined ? deps.verifyImage : (inTestRunner ? null : verifyImageUrlPublic);
        if (verify) {
          try {
            const check = await verify(imageUrl, { fetchImpl: deps.fetchImpl, sleep: deps.sleep });
            if (!check?.ok) {
              stderr(`[threads_draft] 카드 이미지 URL 확인 실패(${check?.error || '알 수 없음'}) → 텍스트 전용으로 폴백`);
              imageUrl = null;
            } else {
              stdout(`[threads_draft] 카드 이미지 URL 확인: HTTP ${check.status} · ${check.contentType} (${check.attempts}회차)`);
            }
          } catch (err) {
            stderr(`[threads_draft] 카드 이미지 URL 확인 오류(${err?.message || err}) → 텍스트 전용으로 폴백`);
            imageUrl = null;
          }
        }
      }
      if (imageUrl) {
        pub = await publishThread(result.text, { env, fetchImpl: deps.fetchImpl, sleep: deps.sleep, imageUrl, topicTag });
        noteTopicTagDrop(pub);
        if (pub.ok) {
          stdout(`[threads_draft] 발행 완료(이미지 첨부): Threads post id ${pub.id}${pub.topicTag ? ` · topic_tag=${pub.topicTag}` : ''}`);
        } else if (pub.skipped) {
          stderr(`[threads_draft] 이미지 발행 건너뜀(${pub.reason || '사유 없음'}) → 텍스트 전용으로 폴백`);
          pub = null;
        } else {
          stderr(`[threads_draft] 이미지 발행 실패(${pub.step || 'guard'}): ${pub.error || pub.reason || '알 수 없음'} → 텍스트 전용으로 폴백`);
          pub = null;
        }
      }
      if (!pub) {
        pub = await publishThread(result.text, { env, fetchImpl: deps.fetchImpl, sleep: deps.sleep, topicTag });
        noteTopicTagDrop(pub);
        if (pub.ok) stdout(`[threads_draft] 발행 완료: Threads post id ${pub.id}${pub.topicTag ? ` · topic_tag=${pub.topicTag}` : ''}`);
      }
      if (!pub.ok) {
        stderr(`[threads_draft] 발행 실패(${pub.step || 'guard'}): ${pub.error || pub.reason || '알 수 없음'}`);
        return pub.skipped ? 0 : 1;
      }
      /* 첫 댓글은 본문 성공 뒤에만 시도. 실패(권한 없음 등)해도 본문 성공을 지키고 종료코드 0 */
      let replyId = null;
      if (result.reply) {
        const rep = await publishReply(result.reply, pub.id, { env, fetchImpl: deps.fetchImpl, sleep: deps.sleep });
        if (rep.ok) {
          replyId = rep.id;
          stdout(`[threads_draft] 첫 댓글 발행 완료: Threads post id ${rep.id} (reply_to_id=${pub.id})`);
        } else {
          stderr(`[threads_draft] 첫 댓글 생략(권한 확인 필요): ${rep.error || rep.reason || '알 수 없음'}`);
        }
      }
      const usedImage = Boolean(pub.mediaType === 'IMAGE');
      await recordPostedSlot(store, key, {
        postId: pub.id,
        replyId,
        mediaType: pub.mediaType || (usedImage ? 'IMAGE' : 'TEXT'),
        kind: result.kind,
        imagePath: usedImage ? threadsImageRelPath(slot) : null,
        topicTag: pub.topicTag ?? null,
        topicTagDropped: Boolean(pub.topicTagDropped),
      }, { log: guardLog });
      return 0;
    } finally {
      try { store?.close?.(); } catch {}
    }
  }

  saveSample(outPath, result, stdout, stderr);
  if (!args.dryRun) stdout(`[threads_draft] 발행 스위치 OFF(${verdict.reason}) → 드라이런으로 안전 종료`);
  return 0;
}

function saveSample(outPath, result, stdout, stderr) {
  try {
    mkdirSync(path.dirname(outPath), { recursive: true });
    const body = result.reply
      ? `${result.text}\n\n--- 첫 댓글 ---\n${result.reply}\n`
      : `${result.text}\n`;
    writeFileSync(outPath, body, 'utf8');
    stdout(`[threads_draft] 저장: ${outPath}`);
  } catch (err) {
    stderr(`[threads_draft] 샘플 저장 실패: ${err?.message || err}`);
  }
}

const isEntry = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main().then((code) => { process.exitCode = code; });
}
