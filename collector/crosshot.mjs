/**
 * 오늘의탑 — "N곳 동시 HOT" 교차 급상승 키워드 클러스터러 (외부 API · 서버비 0원)
 * ------------------------------------------------------------------
 * feed.json 전체 사이트의 게시글 제목을 한국어 핵심 토큰으로 나누고,
 * 서로 다른 2곳 이상에서 같은 토큰이 동시에 뜨면 해당 글에
 *   crossHot: { count, sites: [...], keyword }
 * 를 붙인다. (count = 이 키워드가 동시에 뜬 사이트 수)
 *
 * 오탐을 줄이기 위해:
 *  - 불용어(근황·이유·진짜·요즘·속보·영상·사진·ㅋㅋ·jpg·ㅇㅎ·공지·추천 등) 강하게 제외
 *  - 1글자·숫자만 있는 토큰 제외, 흔한 2글자 단어는 3곳 이상 동시 등장 시에만 인정
 *  - 조사(은/는/이/가/을/를/에/의/도/만/로/와/과 …)를 떼어 낸 어간도 후보에 포함
 *  - 예시(sample) 항목은 클러스터링에서 제외
 */

/* 제목에서 토큰으로 쓰면 안 되는 흔한 말 (공백 구분) */
export const CROSS_STOPWORDS = new Set(`
근황 이유 진짜 요즘 요새 속보 특보 실시간 보고 영상 사진 짤 움짤 공지 추천 반응 논란 공개 공식 단독
오늘 어제 내일 오늘밤 지난 새벽 오전 오후 방금 지금 이번 다음 요번 저번
가장 현재 명예회장 지역인재
많이 때문에 좋아요 시즌 정신이
최근 생각보다 검토 반드시 분들 여성 다들 그렇게 보면 계속 받은 생각하 여러분 최고의 올해 갑자기 바뀐 누가 직접 받아 혼자 집에
최초 최고 최악 최대 최소 역대급 레전드 충격 경악 소름 감동 황당 어이 기적 실제 진실 사실 거짓
문제 상황 사건 사고 소식 뉴스 이야기 얘기 생각 의견 느낌 기분 분위기
사람 인간 여자 남자 친구 친구들 가족 엄마 아빠 아들 딸 아이 아기 부모 형 누나 언니 오빠 동생 와이프 남편 여친 남친 아내
회사 학교 학생 대학생 초등학생 중학생 고등학생 대학 대학교 교수 선생님 의사 간호사 경찰 소방관 군인 공무원 직장 동료 상사 부장 과장 대리 사원
한국 한국인 일본 일본인 중국 중국인 미국 미국인 러시아 세계 국내 해외 외국 외국인 우리나라 전국 지방 서울 부산 인천 대구 대전 광주 울산 제주 경기 강원 충청 전라 경상
온갖 관련 정리 설명 분석 비교 순위 목록 모음 차이 특징 장점 단점 방법 결과 원인 시작 끝 마지막 처음 결국 과연 정말 완전 너무 매우 아주 조금 이제 다시 함께
위한 대한 통한 통해 관한 때문 그리고 그런데 하지만 그래서 또는 이런 그런 저런 그냥 대체 도대체 어떻게 왜냐하면 무엇 어디 언제 누구
아직도 아직 여전히 아마 아무튼 일단 특히 역시 솔직히 막상 정작 과연 결국
우리 저희 자신 본인 모두 전부 일부 어떤 무슨 어느 이거 그거 저거 여기 저기 거기 이게 그게 저게
모든 내가 남을 아니라 자신의 논란중인 있는거 나홀로 같은 이렇게 올라온 거리로 이브에 하나만
하는 되는 있는 없는 같아 같아요 같음 합니다 했는데 이라고 라고 하는데 한다는 된다는 있다는 없다는 거임 거지 건가 건지
오늘자 어제자 내일자 발표 입장 반박 해명 사과 논평 주장 소문 루머 팩트 체크
인기 베스트 핫딜 특가 할인 무료 배송 가격 판매 구매 후기 체험 이벤트 경품 증정 출시 예약 발매 개봉 방영 예고 티저
예능 드라마 영화 방송 유튜브 인스타 트위터
크리스마스 크리스마스에 크리스마스이브 크리스마스때 연말 연초 새해 설날 추석 명절 휴일 연휴 주말 월요일 화요일 수요일 목요일 금요일 토요일 일요일
사진집 화보 인터뷰 기사 보도 언론 기자 신문 방송사 편집자 애니메이터 감독 작가 유튜버 스트리머 방송인 크리에이터
세상 인생 삶 죽음 사랑 우정 결혼 이혼 연애 남매 부부
게임 애니 만화 웹툰 음악 노래 가수 배우 아이돌 걸그룹 보이그룹
음식 요리 레시피 맛집 카페 디저트 커피 고기 치킨 피자
날씨 기온 미세먼지 태풍 장마 폭설 한파 더위
주식 코인 비트코인 환율 부동산 아파트 집값 전세 월세 대출 금리 세금
총정리 정리해줌 모음집 최신 신작 신제품 할인가
생각 생각해 아무도 아무나 누구도 뭔가 무언가 뭐가 어디서 남자친구 여자친구 사람들 친구들 스님들 정치 정치인 신기하다 신기한
고아원 인체의 메리크리스마스 메리 남편이 선택적 싶어요 지급 드디어 아니다 업로드 이유가 이유는 이유로 이유도 있습니다 없습니다 이브 난리난 섹시한 낚시하
싫어하 여자가 역사에 대한민국
스토리 손가락 얼굴 표정 목소리 순간 장면
이름 차량
자살 사망 살해 살인 폭행 사고 화재 마약 음주운전 성폭행 성범죄
ㅋㅋ ㅎㅎ ㅠㅠ ㄷㄷ ㅇㅈ ㅁㅊ ㄹㅇ ㅂㅅ ㅅㅂ ㅈㄴ
jpg jpeg png gif mp4 webm mov webp manhwa
pop app day new top hot pro max mini sale event news best good love star life time food game show live real free deal shop
the and for with this that from have has not are was were you your our its
mcu jtbc sk tv pc sns bts
`.trim().split(/\s+/));

/* 2글자 토큰은 이만큼의 사이트에서 동시에 떠야 인정 (오탐 방지) */
const WEAK_MIN_SITES = 3;
const MIN_SITES = 2;

const JOSA_LONG = ['에서도', '에서', '에게', '한테', '으로', '이라는', '라고는', '이라도', '까지', '부터', '처럼', '보다', '하고', '에는', '이랑', '이라', '라는'];
const JOSA_SHORT = ['이', '가', '은', '는', '을', '를', '의', '에', '도', '만', '로', '와', '과', '랑'];

/* 말줄임(활용형) 끝 — '말하는·생각해·죽여도' 같은 동사/형용사 꼴은 키워드에서 뺀다 */
const VERB_ENDING_RE = /(?:하는|되는|있는|없는|같은|싶은|많은|좋은|나온|나오는|보는|먹는|주는|받는|가는|오는|사는|파는|만든|만드는|했던|했는데|한다|된다|이다|아닌|않는|모르는|알고|하고|해도|해요|합니다|입니다|이네요|네요|군요|던데|는데|은데|도록|면서|라서|여서|해서|하게|여도|아도|어도|라도|겠다|겠네|였다|았다|었다|됐다|볼까|할까|일까|인가|하나|했나|같다|같음|보임|왔다|갔다|줬다|봤다|박차고|먹고|보고|보여준|보여주는|보이는)$/;

const HANGUL_ONLY = /^[가-힣]+$/;
const LATIN_ONLY = /^[a-z]+$/;
const HAS_HANGUL = /[가-힣]/;

/** 제목 → 클러스터링용 깨끗한 문자열 (소문자, 괄호·확장자·ㅋㅋ 제거) */
export function normalizeTitleForTokens(title) {
  return String(title ?? '')
    .replace(/\[[^\]]{0,40}\]/g, ' ')                 // [단독] [공식] [오늘자 …]
    .replace(/[(\[{（【][^)\]}）】]{0,24}[)\]}）】]/g, ' ')
    .replace(/[ㅋㅎㅠㅜㄷㅇㅅㅈㅂ]{2,}/g, ' ')          // ㅋㅋㅋ ㅎㅎ ㅠㅠ ㄷㄷ ㄹㅇ …
    .replace(/\.(?:jpg|jpeg|png|gif|mp4|webm|mov|webp|manhwa)\b/gi, ' ') // 확장자·.manhwa 접미사
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')                // 문장부호·이모지
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isCandidateToken(tok) {
  if (!tok || tok.length < 2) return false;
  if (CROSS_STOPWORDS.has(tok)) return false;
  if (/\d/.test(tok)) return false;                      // 30대 · 4.19 · 2030 같은 숫자 토큰 제외
  if (VERB_ENDING_RE.test(tok)) return false;            // 말하는 · 생각해 · 죽여도 …
  if (HANGUL_ONLY.test(tok) && tok.length >= 3 && /들(?:은|는|이|가|을|를|도|만|의|에|과|와|로|으로)?$/.test(tok)) return false; // 대학생들은 · 한국인들은
  if (HANGUL_ONLY.test(tok)) return tok.length >= 2;
  if (LATIN_ONLY.test(tok)) return tok.length >= 4;      // v3.5 — 3자 이하 순수 영문(pop·top·app 등)은 일반 단어 오탐이 많아 제외
  if (HAS_HANGUL.test(tok)) return tok.length >= 3;      // k리그, 세븐나이츠2 같은 혼합
  return false;
}

/** 토큰 후보(원형 + 숫자 꼬리 제거 + 복수 '들' 제거 + 조사 제거 어간) */
function tokenVariants(raw) {
  const out = new Set();
  const add = (v) => {
    // 복수 접미사 '들' — 원형(대학생들·스님들·한국인들)은 버리고 어간만 후보로
    let t = v;
    if (HANGUL_ONLY.test(t) && t.length >= 3 && t.endsWith('들')) t = t.slice(0, -1);
    if (isCandidateToken(t)) out.add(t);
  };
  add(raw);

  // 세븐나이츠2 → 세븐나이츠, k리그1 → k리그
  if (/^[가-힣a-z]+\d+$/.test(raw)) add(raw.replace(/\d+$/, ''));

  // 조사 떼기 (4글자 이상만 — 3글자 고유명사 훼손 방지)
  if (raw.length >= 4) {
    for (const j of JOSA_LONG) {
      if (raw.endsWith(j)) { add(raw.slice(0, -j.length)); break; }
    }
    for (const j of JOSA_SHORT) {
      if (raw.endsWith(j) && raw.length - j.length >= 3) { add(raw.slice(0, -1)); break; }
    }
  }
  return [...out];
}

/** 제목 하나에서 후보 토큰 집합을 뽑는다 */
export function extractTokens(title) {
  const cleaned = normalizeTitleForTokens(title);
  const set = new Set();
  for (const raw of cleaned.split(' ')) {
    if (!raw) continue;
    for (const v of tokenVariants(raw)) set.add(v);
  }
  return set;
}

/** 성인·자극 표시가 붙은 글만 모인 키워드는 동시 화제에서 뺀다 (예: ㅇㅎ) … 산타복) */
const ADULT_CUE_RE = /(?:^|[\s(\[/])ㅇㅎ\s*\)|후방|19금|야짤|야동|야겜/;

/**
 * 전체 항목에 crossHot 을 계산해 붙이고, 동시 화제 목록(topics)을 돌려준다.
 * @param {Array} items feed.json items (title·site 필요)
 * @param {string[]} siteOrder meta.sites 순서 (sites 배열 정렬용)
 * @returns {{ topics: Array<{keyword:string,count:number,sites:string[],posts:number}> }}
 */
export function applyCrossHot(items, siteOrder = []) {
  const real = items.filter((it) => it && it.title && !it.sample);
  const orderIdx = (id) => { const k = siteOrder.indexOf(id); return k < 0 ? 99 : k; };
  const adultCue = new Map(real.map((it, idx) => [idx, ADULT_CUE_RE.test(String(it.title))]));

  /** keyword → { sites:Set, itemIdx:Set } */
  const stat = new Map();
  const tokensByItem = new Map();

  real.forEach((it, idx) => {
    const toks = extractTokens(it.title);
    tokensByItem.set(idx, toks);
    /* v3.5 — 교차 사이트 중복 병합으로 합쳐진 다른 출처(alsoSites)도 같은 키워드의 사이트 수에 센다 */
    const siteKeys = [it.site, ...(Array.isArray(it.alsoSites) ? it.alsoSites : [])];
    for (const tk of toks) {
      let s = stat.get(tk);
      if (!s) { s = { sites: new Set(), items: new Set() }; stat.set(tk, s); }
      for (const sk of siteKeys) s.sites.add(sk);
      s.items.add(idx);
    }
  });

  /** 조건을 만족하는 키워드 */
  const qualified = new Map();
  for (const [kw, s] of stat) {
    const siteCount = s.sites.size;
    if (siteCount < MIN_SITES) continue;
    const isHangul = HANGUL_ONLY.test(kw);
    if (isHangul && kw.length === 2 && siteCount < WEAK_MIN_SITES) continue;
    // 성인·자극 표시(ㅇㅎ·후방·19금…)가 붙은 글에서만 나온 키워드는 제외
    if ([...s.items].every((idx) => adultCue.get(idx))) continue;
    // 같은 글이 아니라 서로 다른 사이트에서 실제로 등장해야 한다
    qualified.set(kw, { count: siteCount, sites: s.sites, items: s.items, kw });
  }

  // 중첩 키워드 정리: 짧은 키워드가 더 긴 키워드의 부분 문자열이고 등장 사이트가 모두 그 안에 있으면 긴 쪽만 남긴다
  const kws = [...qualified.keys()];
  const drop = new Set();
  for (const a of kws) {
    for (const b of kws) {
      if (a === b || a.length >= b.length) continue;
      if (!b.includes(a)) continue;
      const sa = qualified.get(a).sites;
      const sb = qualified.get(b).sites;
      if ([...sa].every((x) => sb.has(x))) { drop.add(a); break; }
    }
  }
  // 같은 글 묶음에서 나온 키워드 중복 정리 (예: 조석래·명예회장·서울대병원 이 정확히 같은 2건에서만 등장) → 핵심어 하나만
  const byItemSet = new Map();
  for (const [kw, v] of qualified) {
    if (drop.has(kw)) continue;
    const key = [...v.items].sort((a, b) => a - b).join(',');
    const prev = byItemSet.get(key);
    if (!prev) { byItemSet.set(key, kw); continue; }
    const pv = qualified.get(prev);
    // 사이트 수가 많을수록, 같으면 더 짧고 핵심에 가까운 말(조석래 > 명예회장 > 서울대병원)
    const better = v.count > pv.count || (v.count === pv.count && kw.length < prev.length);
    if (better) { drop.add(prev); byItemSet.set(key, kw); } else drop.add(kw);
  }
  for (const a of drop) qualified.delete(a);

  // 사이트 정렬
  const sortSites = (set) => [...set].sort((a, b) => orderIdx(a) - orderIdx(b) || String(a).localeCompare(String(b)));

  // 각 항목에 가장 강한 키워드 하나 배정 (사이트 수 ↓, 길이 ↓, 글 수 ↓ 순)
  const sortedKw = [...qualified.values()].sort((x, y) =>
    y.count - x.count || y.kw.length - x.kw.length || y.items.size - x.items.size || x.kw.localeCompare(y.kw));

  for (const it of items) delete it.crossHot;
  real.forEach((it, idx) => {
    const toks = tokensByItem.get(idx);
    let best = null;
    for (const k of sortedKw) {
      if (!toks.has(k.kw)) continue;
      best = k;
      break;
    }
    if (best) {
      it.crossHot = { count: best.count, sites: sortSites(best.sites), keyword: best.kw };
    }
  });

  const topics = sortedKw.map((k) => ({
    keyword: k.kw,
    count: k.count,
    sites: sortSites(k.sites),
    posts: k.items.size,
  }));

  return { topics };
}
