/* ============================================================
   오늘의탑 v4.7 — 0토큰 주제 분류기 (수집기 · 앱 공용 · 외부 API 0원)
   ------------------------------------------------------------
   · 단톡방 /team 자문 실측(sim_classify.py · 2026-12-28 16:15 라이브 1,331건)의 룰을 그대로 이식했다.
   · 우선순위: 제목 강 키워드(많이 맞은 주제 → 커뮤니티/보드 기본 주제 → id 순)
               > 보드(category) 성향 > 사이트 기본 성향 > 기타(other)
   · 핫딜 항목(뽐뿌·쿨엔조이·퀘이사존 · hotdeal:true · group:'hotdeal')은 주제 분류에서 뺀다 (하단 '핫딜' 탭 전용)
   · 결과: topic(대표 1개 · 필수) + tags(보조 0~1개 · 제목에서 함께 걸린 다른 주제만)
   · 이 파일과 app/js/topic_classifier.js 는 바이트 단위로 같아야 한다 (collector/topic_classifier.test.mjs 가 검사)
   ============================================================ */

/* 주제 10개 — 순서 = 상단 칩 순서 (연애 → 직장 → 자동차 …) */
export const TOPICS = Object.freeze([
  Object.freeze({ id: 'love',   label: '연애·결혼',      emoji: '💕' }),
  Object.freeze({ id: 'work',   label: '직장·커리어',    emoji: '💼' }),
  Object.freeze({ id: 'car',    label: '자동차',         emoji: '🚗' }),
  Object.freeze({ id: 'money',  label: '재테크·부동산',  emoji: '💰' }),
  Object.freeze({ id: 'tech',   label: 'IT·가전·게임',   emoji: '📱' }),
  Object.freeze({ id: 'star',   label: '연예·스포츠',    emoji: '🎬' }),
  Object.freeze({ id: 'food',   label: '음식·여행·생활', emoji: '🍜' }),
  Object.freeze({ id: 'family', label: '육아·가족·건강', emoji: '👨‍👩‍👧' }),
  Object.freeze({ id: 'news',   label: '시사·이슈',      emoji: '📰' }),
  Object.freeze({ id: 'humor',  label: '유머·썰',        emoji: '😂' }),
]);

/* 어디에도 안 걸린 글 — 맨 끝 칩 (0건이면 앱이 숨김) */
export const OTHER_TOPIC = Object.freeze({ id: 'other', label: '기타', emoji: '🗂️' });

export const TOPIC_LIST = Object.freeze([...TOPICS, OTHER_TOPIC]);
export const TOPIC_MAP = Object.freeze(Object.fromEntries(TOPIC_LIST.map((t) => [t.id, t])));

/* ── 제목 강 키워드 사전 (시뮬레이션과 동일 · 대소문자 구분) ───────────────────────── */
export const STRONG_KEYWORDS = Object.freeze({
  love: ['남친', '여친', '남자친구', '여자친구', '썸', '소개팅', '결혼', '이혼', '신랑', '신부', '와이프', '남편', '아내', '시댁', '장모', '장인', '본가',
    '환승', '외도', '불륜', '바람', '데이트', '연인', '애인', '배우자', '이별', '결별', '재혼', '맞선', '고백', '짝사랑', '모쏠', '솔로', '연애',
    '예신', '예랑', '신혼', '혼인', '혼수', '상견례', '첫사랑', '전남친', '전여친', '옥순', '나솔', '환승연애', '돌싱', '연프', '연애인'],
  work: ['회사생활', '회사', '직장', '상사', '팀장', '부장', '과장', '인턴', '신입', '이직', '면접', '이력서', '퇴사', '사직', '월급', '연봉',
    '성과급', '야근', '회식', '동료', '후배', '선배', '출근', '퇴근', '재택', '채용', '계약직', '정규직', '공무원', '취업', '취준', '커리어',
    '승진', '구조조정', '권고사직', '명예퇴직', '업무', '거래처', '영업', '프리랜서', '사장님', '알바', '아르바이트', '직원', '자영업', '대기업', '중소기업'],
  car: ['자동차', '신차', '중고차', 'SUV', '세단', '시승', '블박', '블랙박스', '주유', '전기차', '테슬라', '현대차', '기아차', '제네시스', 'BMW', '벤츠',
    '아우디', '포르쉐', '타이어', '운전', '운전자', '면허', '음주운전', '급발진', '주차장', '주차', '하이패스', '내비게이션', '경차', '쏘나타', '그랜저',
    '싼타페', '카니발', '아반떼', '스포티지', '레인지로버', '람보르기니', '페라리', '하이브리드', '자율주행', '보험료', '차량', '보복운전', '대리운전'],
  money: ['주식', '코인', '비트코인', '이더리움', '투자', '부동산', '집값', '아파트', '전세', '월세', '매매', '대출', '금리', '적금', '예금', '펀드', '연금',
    '퇴직금', '양도세', '종부세', '증여', '상속', '청약', '분양', '재건축', '재개발', '갭투자', '배당', 'ETF', '나스닥', '환율', '달러', '금값',
    '비상금', '신용점수', '재테크', '월급날', '세금', '세액공제', '연말정산', '청년도약', '학자금', '상가', '오피스텔', '호가', '집주인'],
  tech: ['아이폰', '갤럭시', '스마트폰', '맥북', '노트북', '컴퓨터', '그래픽카드', 'CPU', '모니터', '키보드', '마우스', '이어폰', '에어팟', '공기청정기',
    '로봇청소기', '가습기', 'TV', '챗GPT', 'GPT', '클로드', '제미나이', 'AI', '업데이트', '와이파이', '배터리', '게임', '스팀', '배그', '오버워치',
    '닌텐도', '플스', '플레이스테이션', '포켓몬', 'FPS', 'RPG', '서버', '개발자', '코딩', '프로그래밍', '해킹',
    '아이패드', '태블릿', '스피커', '헤드폰', '충전기', 'USB', 'SSD', '램', '윈도우', '리눅스', '오픈소스', '깃허브', '앤트로픽', '오픈AI', 'LLM',
    'GPU', 'RTX', 'AMD', '인텔', '엔비디아', '갤워치', '버즈', '프린터', '공유기', '디스플레이', '맥미니', '리그오브레전드', '카메라', '라이카'],
  star: ['연예인', '배우', '아이돌', '가수', '앨범', '컴백', '콘서트', '드라마', '영화', '예능', '시청률', '넷플릭스', '유튜버', '인스타', '팬미팅',
    '스캔들', '열애', '축구', '야구', '농구', '배구', 'MLB', 'KBO', 'EPL', '월드컵', '올림픽', '이적', '홈런', '손흥민',
    '시상식', 'OST', '뮤직비디오', '걸그룹', '보이그룹', '열애설', '교제', '개그맨', '아나운서', '음원', '빌보드', '셀럽', '캐스팅', '개봉', '박스오피스',
    '극장', '시사회', '연예대상', '대상 후보', '대상소감'],
  food: ['요리', '레시피', '음식', '맛집', '식당', '카페', '커피', '디저트', '배달', '치킨', '피자', '라면', '과일', '간식', '여행', '휴가', '호텔',
    '비행기', '항공', '공항', '해외여행', '제주', '캠핑', '등산', '축제', '맛있다', '맛있', '맛없', '먹방', '밥집', '국밥', '고기집', '분식',
    '떡볶이', '족발', '보쌈', '초밥', '스시', '와인', '맥주', '소주', '빵집', '베이커리', '외식', '배달비', '쿠팡이츠', '배민', '요기요', '편의점', '홈파티'],
  family: ['육아', '출산', '임신', '태교', '어린이집', '유치원', '초등학생', '아이', '아기', '육아휴직', '다이어트', '헬스', '운동', '감량', '몸무게',
    '영양제', '건강', '병원', '증상', '감기', '암', '검진', '수술', '치과', '피부', '탈모', '불면', '수면', '명절', '제사', '추석', '설날', '부모님',
    '엄마', '아빠', '장례', '입학', '대학', '수능', '학원', '교육', '반려견', '반려묘', '강아지', '고양이', '주부', '가족', '엄빠', '초6', '중1', '고3'],
  news: ['대통령', '정부', '국회', '여당', '야당', '민주당', '국민의힘', '국힘', '탄핵', '정치', '시위', '집회', '법원', '판결', '검찰', '경찰', '순경',
    '사건', '사고', '뉴스', '정책', '물가', '최저임금', '의대', '의료', '파업', '군대', '전쟁', '외교', '트럼프', '중국', '일본 총리', '미국',
    '러시아', '우크라이나', '페미', '성폭력', '가해자', '피해자', '장관', '청와대', '국정원', '선거', '투표', '이재명', '윤석열',
    '한동훈', '법안', '개정', '조사', '구속', '기소', '재판', '선고', '시민', '노동', '노조', '복지', '이민', '여경', '국가정보원', '정계', '당대표'],
  humor: ['개웃긴', '레전드', '어이없', '황당', '실화', '썰', '짤', '모음', '짤방', '반전', '개드립', '웃긴', '넘사', '병맛',
    '빡침', '어그로', '틀딱', 'MZ', '대환장', '오열', '폭발', '사이다', '찐친'],
});

/* 강 키워드 안에서도 다른 낱말에 우연히 들어간 오탐을 막는 조합 — 해당 낱말은 매칭 전에 제목에서 지운다 */
export const EXCLUDE_WORDS = Object.freeze({
  썸: ['블라썸', '썸머', '어썸', '썸씽', '썸띵', '썸원'],
  장인: ['직장인'],
  애인: ['장애인'],
  차장: ['주차장'],
  전세: ['전세계'],
  상속: ['상상속'],
  사원: ['감사원'],
  신입: ['신입생'],
  아이: ['아이폰', '아이유', '아이패드', '아이돌', '아이스', '아이디', '아이템', '아이콘', '아이러니', '아이맥스', '아이브', '아이비'],
  소주: ['소주제'],
  미국: ['미국인'],
  중국: ['중국집'],
  대학: ['대학로'],
  선배: ['선배님'],
  사고: ['사고팔'],
  주차: ['주차장'],
  운전: ['운전면허'],
  연애: ['연애인'],
  학원: ['학원비'],
  미팅: ['팬미팅'],
  신부: ['신부님', '단신부임', '신부임'],
  회사: ['회사생활'],
  가족: ['가족같은'],
  커피: ['커피머신'],
  영화: ['영화관'],
  카메라: ['카메라맨'],
});

/* ── 사이트 기본 성향 (제목에 강 키워드가 없을 때만) ─────────────────────────────── */
export const SITE_DEFAULT_TOPIC = Object.freeze({
  teamblind: 'work', remember: 'work',
  bobaedream: 'car',
  ruliweb: 'humor',
  theqoo: 'news', instiz: 'star',
  fmkorea: 'humor', dogdrip: 'humor', humoruniv: 'humor', ygosu: 'humor',
  mlbpark: 'humor', todayhumor: 'news', clien: 'news', damoang: 'news',
  natepann: 'love', '82cook': 'family', eomisae: 'food',
  geeknews: 'tech', okky: 'tech',
  arcalive: 'tech',   // v4.8.4 — 게임·애니 채널이 대부분인 베스트 라이브
  dcinside: 'humor', // v4.8.5 — 여러 갤러리 인기글을 모은 실시간 베스트
});

/* ── 보드(category) 성향: 사이트 기본값보다 우선 ─────────────────────────────────── */
export const BOARD_DEFAULT_TOPIC = Object.freeze({
  teamblind: {
    '회사생활': 'work', '이직·커리어': 'work', '이력서·면접 팁': 'work', '법률·노무 상담': 'work',
    '부동산': 'money', '주식·투자': 'money', '경제·자산관리': 'money', '세금·상속·증여': 'money', '암호화폐': 'money',
    '썸·연애': 'love', "I'm솔로": 'love', '결혼생활': 'love', '예신예랑 결혼준비': 'love',
    '육아': 'family', '자녀교육·입시': 'family', '헬스·다이어트': 'family', '의료·시술': 'family', '정신건강·심리상담': 'family',
    '여행·먹방': 'food', '나들이 명소': 'food', '패션·뷰티': 'food', 'TV·연예': 'star', '이슈': 'news',
    '군대이야기': 'humor', '블라블라': 'humor', '유우머': 'humor', '미담제조기': 'humor', '바오패밀리': 'humor', '반려동물': 'family',
  },
  remember: { '회사생활': 'work', '이직/커리어': 'work', '결혼생활': 'love', '연애': 'love', '재테크': 'money' },
  bobaedream: { '이슈': 'news', '정치': 'news', '유머': 'humor', '자유': 'news', '블박': 'car', '시승기': 'car' },
  theqoo: { '유머': 'humor', '이슈': 'news', '기사/뉴스': 'news', '정보': 'news' },
  etoland: { '연예인': 'star', '유머': 'humor', '음식': 'food', '부동산': 'money', '엽기': 'humor', '자유': 'humor', '익명': 'humor' },
  todayhumor: { '시사': 'news', '유머자료': 'humor' },
  slrclub: { '자유': 'humor', '포럼': 'tech', '정치': 'news' },
  fmkorea: { '유머': 'humor', '유머 - 이슈': 'humor', '유머 - 움짤': 'humor' },
  inven: { '게임': 'tech', '연예': 'star', '이슈': 'news', '유머': 'humor', '계층': 'humor' },
  ygosu: { '엽게': 'humor', '음식': 'food' },
  eomisae: { '패션': 'food', '잡담': 'food' },
  dogdrip: { '인기': 'humor' },
  damoang: { '자유': 'news' },
  okky: { '사는 얘기': 'work' },
});

/* 전용 핫딜 커뮤니티 — 주제 분류 제외 (하단 '핫딜' 탭 전용) */
export const HOTDEAL_SITES = Object.freeze(['ppomppu', 'coolenjoy', 'quasarzone', 'dealbada']);

/** 핫딜 항목인가 — 수집기의 hotdeal 플래그·group 또는 전용 핫딜 사이트 */
export function isHotdealItem(it) {
  if (!it) return false;
  return it.hotdeal === true || it.group === 'hotdeal' || HOTDEAL_SITES.includes(it.site);
}

function cleanTitleFor(title, kw) {
  let t = title;
  const ex = EXCLUDE_WORDS[kw];
  if (ex) for (const x of ex) t = t.split(x).join(' ');
  return t;
}

function findKeywords(title, kws) {
  const out = [];
  for (const kw of kws) {
    if (cleanTitleFor(title, kw).includes(kw)) out.push(kw);
  }
  return out;
}

/** 보드(category) → 사이트 순으로 기본 주제. 없으면 { topic: null, via: null } */
export function defaultTopic(it) {
  const site = it?.site;
  const board = it?.category;
  const b = BOARD_DEFAULT_TOPIC[site]?.[board];
  if (b) return { topic: b, via: 'board' };
  const s = SITE_DEFAULT_TOPIC[site];
  if (s) return { topic: s, via: 'site' };
  return { topic: null, via: null };
}

/**
 * 글 1건 분류 — { topic, via, matched, tags }
 *   topic   : 대표 주제 id (10개 또는 'other')
 *   via     : 'title' | 'board' | 'site' | null
 *   matched : 제목에서 맞은 강 키워드 배열
 *   tags    : 보조 주제 최대 1개 (제목에서 함께 걸린 다른 주제가 있을 때만)
 */
export function classifyTopic(it) {
  const title = String(it?.title ?? '');
  const hits = [];
  for (const t of TOPICS) {
    const m = findKeywords(title, STRONG_KEYWORDS[t.id]);
    if (m.length) hits.push({ id: t.id, matched: m });
  }
  const dflt = defaultTopic(it);
  if (hits.length) {
    hits.sort((a, b) => (b.matched.length - a.matched.length)
      || ((a.id === dflt.topic ? 0 : 1) - (b.id === dflt.topic ? 0 : 1))
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const primary = hits[0];
    const tags = hits.length > 1 ? [hits[1].id] : [];
    return { topic: primary.id, via: 'title', matched: primary.matched, tags };
  }
  if (dflt.topic) return { topic: dflt.topic, via: dflt.via, matched: [], tags: [] };
  return { topic: OTHER_TOPIC.id, via: null, matched: [], tags: [] };
}

/**
 * 피드 items 전체에 topic·tags 를 붙인다 (제자리 수정 · 멱등).
 *  - 핫딜 항목: topic·tags 를 지운다 (핫딜 탭 전용)
 *  - 일반 항목: topic(필수) · tags(1개 이상일 때만 배열)
 * @returns {Record<string, number>} 주제별 건수 (핫딜 제외)
 */
export function applyTopics(items) {
  const counts = {};
  for (const it of items || []) {
    if (!it || typeof it !== 'object') continue;
    if (isHotdealItem(it)) {
      if ('topic' in it) delete it.topic;
      if ('tags' in it) delete it.tags;
      continue;
    }
    const c = classifyTopic(it);
    it.topic = c.topic;
    if (c.tags.length) it.tags = c.tags.slice(0, 1);
    else if ('tags' in it) delete it.tags;
    counts[it.topic] = (counts[it.topic] || 0) + 1;
  }
  return counts;
}
