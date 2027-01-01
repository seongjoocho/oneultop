/* ============================================================
   오늘의탑 v5.0 (앱 1.4.1) — 앱 로직 (순수 ES 모듈, 의존성 없음)
   - v5.0 (2027-01-01): 1.4.1 통합 패치 — 읽은 글 흐리게(라이트/다크 확실히 낮춘 대비) · 내 취향 커뮤니티 3~5곳 첫 실행/설정 선택 → 홈 우선 표시 + 나머지 접기/더 보기
           · 신뢰 표시 한 줄(출처·업데이트 시각) + formatTimeAgo 단일 형식(시각 누락은 수집 시각으로 보완)
           · 1초 바이럴 공유 버튼(순위+제목+웹 링크 · Capacitor Share/Web Share → 클립보드 폴백) · 웹 하단 '앱으로 매일 받기'
           · unslop 6규칙 홈 피드 정리(모서리 8/12px · 간격 4의 배수 · 왼쪽 시작선 20px · 굵기 절제) · ?v=490
   - v4.9.2 (2026-12-30): 1.3.2 통합 패치 — 앱스토어 리뷰 유도(설정 시트 하단 링크 + 3번째 방문·저장 1회/글 10개 열람 1회 배너 · Android 숨김) · ?v=483 · app.js ?v=486
   - v4.9.1 (2026-12-30): QA 통합 패치 — 커뮤니티 시트 건수=전체 피드 보유 기준(급상승 정렬 0건 오해 제거) · '지금 화제' 칩 줄 페이드 마스크
           · 새 글 pill 999+ 누적(seen 500개 절단) 수정 · '이전 목록이에요'=실패/3시간 이상 오래된 피드에만 · 교차 리본 모바일 '22곳' 유지
           · styles.css ?v=482 · app.js ?v=485
   - v4.9: 교차 이동 리본(오늘의쇼핑 인기 랭킹 · 22곳 쇼핑몰 통합) — 앱(ot-app)에서도 표시 · iOS 앱은 App Store 상품 페이지로 분기(native.js)
           · 설정 시트 상단 safe-area-inset-top 잘림 수정 · 하단 독 4칸 균등 grid + safe-area 여백 정리 · ?v=484
   - v4.8.5: 28곳 라인업 — 디시인사이드(실시간 베스트 · humor) 추가
           (사이트 목록·배지 색·톤 · ?v=483)
   - v4.8.4: 27곳 라인업 — 아카라이브(베스트 라이브 · humor) · 딜바다(국내핫딜 · hotdeal) 추가
           (사이트 목록·배지 색·톤·핫딜 소스 4곳(뽐뿌·쿨엔조이·퀘이사존·딜바다) · ?v=482)
   - v4.8.1: 민감어 오탐 가드(의정부·재판매·닭가슴살·계약후·합성인·노출고정·500MB·모여야/죽여야·연예대상 후보·국민연금·대학생총회) +
           핫딜 글 '댓글 0' 제외 버그 수정(뽐뿌가 전체 탭에 1건만 보이던 문제) · ?v=481
   - v4.8: 상단 이중 필터 — 가로 스크롤 칩 바 제거 → [주제 ∨][커뮤니티 ∨] 50:50 버튼 2개 + 각각 별도 시트(건수 표시) · ?v=480
           · 선택된 필터는 목록 위 pill(× 개별 해제) · 둘 다 켜졌을 때만 '모두 해제' · 0건이면 '필터 초기화' 버튼
           · 새 글 배너 → 새로고침 옆 미니 pill(↑N): 탭하면 맨 위로 + 최신 피드 갱신 + 토스트 1회
   - v4.7: 주제 카테고리 B안 + '지금 화제' 노이즈 청소 + 실시간 방문·클릭 분석기 · ?v=471
           · 분석기(analytics.js): GA4 활성화(G-LJ6RM81GMV · 웹·앱 platform 구분) + Vercel Web Analytics 슬롯(기본 false) · ?v=471
           · (v4.7.0 ?v=470) 주제 카테고리 B안 + '지금 화제' 노이즈 청소 + 분석기 no-op 기본
           · 상단 칩 바 = 주제 10개(+기타 · 0건 자동 숨김, 이모지 포함 · 칩엔 숫자 없이 선택 시 상태줄에 '연애·결혼 140건')
           · ∨ 시트 = 25곳 '커뮤니티별 보기' · 주제(state.theme) × 커뮤니티(state.site) AND 결합 · 기존 키워드 필터(state.topic)와 분리
           · 0토큰 주제 분류기(topic_classifier.js): feed.json 에 topic 이 없어도 앱에서 즉시 분류(1,210건 기준 · 기타 2.0%)
           · '지금 화제' 불용어 추가(최근·생각보다·검토·반드시·분들·여성 등) + 유효 키워드 2개 미만이면 줄 자동 숨김
           · 교차 리본 '오늘의쇼핑 특가 보기'(고정 '22곳' 제거) · 분석기(analytics.js): Vercel Web Analytics(auto) + GA4 슬롯
   - v4.6.6: 25곳 라인업 — 리멤버 커뮤니티(회사생활·이직/커리어·결혼생활 등) 추가 (사이트 목록·배지 색·톤 · ?v=466)
   - v4.6.5: apple-design 물리 규칙 — ① 시트 관성 투영(project) + 릴리즈 속도 이어받기 ② 닫힘·복귀 중 재드래그(인터럽트, m42 현재 Y에서 점프 0) ③ pointerdown 즉시 눌림(.is-pressing) · ?v=465
   - v4.6.4: 손맛 패치 — Capacitor 햅틱 브리지 · 뒤로가기 시트 스택 · iOS 배경 스크롤 잠금 · 콜드스타트 캐시 선렌더 · ?v=464
   - v4.6.3: QA 3건 — 큰 글씨 독(≥1.8배 html.font-x2) · 테마 color-scheme · 와이드 화면 · ?v=463
   - v4.6.2: 24곳 라인업 — 긱뉴스(공식 RSS) · OKKY(홈 '오늘의 인기글') 추가
           (사이트 목록·배지 색·톤 · ?v=462)
   - v4.6.1: 글 수 확장(사이트당 30→80건) 대비 분할 렌더 — 처음 60장 + '더 보기' 60장씩 · ?v=461
   - v4.6.0: 22곳 라인업 — 쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머 추가
           (사이트 목록·배지 색·톤·핫딜 소스 3곳(뽐뿌·쿨엔조이·퀘이사존) · ?v=460)
   - v4.5.9: 17곳 라인업 — 블라인드 · 이토랜드 HIT 추가(사이트 목록·배지 색·톤·민감/성인 키워드 필터) · ?v=459
   - v4.5.8: 교차 프로모 필(🛍️ 오늘의쇼핑 22곳 특가 → https://oneulshopping-app.vercel.app/?utm_source=oneultop&utm_medium=cross_ribbon · 앱 ot-app 에서는 숨김) ·
           딥링크 ?tab=(all·humor·hotdeal) · ?sort=(popular·rising·latest) · 해시(#tab=…&sort=…) 초기 로드 적용(?onboarding=1 유지 · 저장 설정 미덮어쓰기) ·
           OpenGraph/Twitter 카드 메타(index.html) · ?v=458
   - v4.5.7: 피드 라이브 읽기 — 배포본은 GitHub feed 브랜치 raw 와 main 브랜치 raw 를 함께 받아 meta.updatedAt 이 더 최신인 쪽 사용 ·
           실패/3초 타임아웃/오프라인/localhost·file:/네이티브 앱(ot-app)은 ./data/feed.json 폴백 · ?v=457
   - v4.5.6: 전·현직 대통령 정치 키워드 필터 보강(노무현·문재인·박근혜·이명박·김대중·김영삼·전두환·노태우·박정희·윤통 등) ·
           '지금 화제' 불용어 추가(많이·때문에·좋아요·시즌·정신이) · ?v=456
   - v4.5.5: 60분 안전 간격 쿨다운(meta.status[site].cooldown && blockedStreak 0)을 정상 수집 상태로 표시 —
           칩 경고 점·'이전' 표시와 '연결이 잠시 지연되고 있어요' 배너 숨김 · ?v=455
   - v4.5.4: 정치·민감·욕설 필터 보강(우회 욕설·성인 · 김민석·암살·약물 투여·전라도·경상도·페미니스트) ·
           '지금 화제' 불용어 추가(가장·현재·명예회장·지역인재) · 저장함 탭 정렬 토글 숨김 · ?v=454
   - v4.5.3: 정렬/필터 역할 분리('정렬' 라벨 · 지금 화제=주제 필터 · 칩 선택/해제 시 정렬 유지 + 첫 토스트 1회) ·
           저장함 독 작은 점(savedUnread · 저장함 진입 시 해제) · 마지막 탭·정렬·스크롤 위치 복원(?v=453)
   - v4.5.2: 공유 바이럴 1줄(오늘의탑에서 모아보기)
   - v4.4: 교차 QA 전수 마감 — 민감 필터 보강 · 지금 화제 불용어 4개 · 상단 건수=보이는 카드 수 ·
           작성 시간 단일 형식(방금/N분 전/N시간 전/N일 전/MM-DD) · 히어로 메타 점 간격 · 칩 페이드 마스크 ·
           웹 빈 광고 자리 숨김 · 저장함/핫딜 UX 정리 · AI 티 0% 문구·시트·스크롤바 · 웃긴글 탭 핫딜 제외 ·
           ↑/↓ 44px 히트박스 · 다크 세그먼트 대비 · 헤더 aria-label 실시간 갱신 · 커뮤니티명 정식명 통일 · ?v=440
   - v4.3: 다음 글 바 ↔ 하단 배너 겹침 0(배너 부드럽게 숨김) · 글씨 크기 3단계 체감 확대 ·
           새로고침 새 글 N개 토스트 + 새 글 왼쪽 파란 점 ● · 사람 말투 통일 · 오프닝 탭 스킵 ·
           상태줄 인기순 | 최신순 정렬 토글 · 캐시 버스터(?v=430)
   - v4.2.2: 오프닝 스플래시 「14점 수렴 → 오탑」 1.4초로 여유 있게(로고 또렷하게 ~0.4초 머문 뒤 페이드/스케일 아웃) · 캐시 버스터(?v=422)
   - v4.2.1: 캐시 버스터(?v=421) · '지금 화제' 불용어 제거(남을·내가·모든) · ↑/↓ 스크롤 버튼 1개 전환(맨 위로/맨 아래로)
   - v4.2: 인터럽트 가능한 rAF 물리 스프링(탭 연타에도 x0·v0 이어받기) · 스크롤 연동(--sy·독 미세 반응·유리 ↑ 버튼) ·
           시트 드래그 닫기(속도·러버밴드) · 스태거 24ms×8 · 힙한 워딩 전면 교체 · SVG 선 굵기 1.75 통일
   - v4.1: 물방울 알약 · Sheen · 칩 전환
   - v4.0: 애플·토스 미니멀 리디자인(무테두리 리스트 · 틴트 1위 · --accent 1색) · 캡슐형 플로팅 글래스 독 ·
           첫 화면 노이즈 다이어트(숨기기 스위치→설정, 최근 본 글→저장함) · ⋮ 1개 + 길게 누르기 액션 시트 ·
           '전체' 칩 맨 앞 복귀 + ∨ 3열 커뮤니티 시트 · 화제 스트립 라벨 '지금 화제'
   - v3.5: 앱 로직 (순수 ES 모듈, 의존성 없음)
   - v3.6: 14곳 라인업(다모앙·알구몬 제외) · v4.5: 15곳(와이고수 추가) · v4.5.9: 17곳(블라인드·이토랜드 추가) · v4.6.0: 22곳(쿨엔조이·다모앙·어미새·퀘이사존·오늘의유머 추가) · v4.6.2: 24곳(긱뉴스·OKKY 추가) · v4.6.6: 25곳(리멤버 커뮤니티 추가) · 전체 칩 좌측 고정 + 로고 탭 = 전체/맨 위 복귀 · 첫 실행 온보딩 제거 ·
           0.8초 오탑 스플래시 인트로 · 상단 '최근 본 글' 1줄 바(탭 → 저장함>최근 본 글) ·
           저장함 세그먼트(북마크 | 최근 본 글 최대 50건) · 다크모드 3단(시스템/라이트/다크) ·
           원문 열기 실패 폴백 + 추적 파라미터 제거 · 오프라인 배너 + 소스별 수집 실패 점 ·
           카드 메뉴(이 글 숨기기·신고하기) · 욕설·선정 표현 숨기기 확장 · 핫딜 탭 판정 엄격화 ·
           배지/스트립 문구 'N곳 화제'·'지금 화제'
   - v3.4: 새 글 리텐션 — lastSeenAt(이전 열람 시각) 이후 수집/게시된 글에 NEW 칩 ·
           관심 키워드와 맞는 새 글은 상단 '내 키워드 새 글 N개' 칩으로 모아 보기 ·
           3시간 이상 지난 소스는 칩·카드 메타에 '이전 데이터' 표시/톤 다운 ·
           ⚡ 지금 화제 펼치기/접기 · 핫딜·저장함 탭은 커뮤니티 칩과 무관하게 전체 기준 진입
   - v3.1~v3.3: ⚡ 화제 배지 · 동시 화제 칩 필터 · 다음 글 플로팅 바 · 60fps 모션 5종 ·
             관심 키워드 하이라이트 · 차단 키워드 · 읽은 글 흐리게 · 이어보기 · 글씨 크기 3단계
   - 북마크는 localStorage, 원문은 외부 브라우저로 열기 (Capacitor Browser 대응)
   ============================================================ */

/* v4.7 — 0토큰 주제 분류기(수집기 collector/topic_classifier.mjs 와 같은 파일) · 분석기(GA4 활성화 · no-op 안전) */
import { TOPICS, OTHER_TOPIC, TOPIC_MAP, TOPIC_LIST, classifyTopic, isHotdealItem } from './topic_classifier.js?v=470';
import { initAnalytics, trackPageview, trackThemeClick, trackSiteClick, trackPostClick } from './analytics.js?v=471';

const FEED_URL_LOCAL = './data/feed.json';
const SAVED_KEY = 'oneultop.saved.v1';
const PREFS_KEY = 'oneultop.prefs.v1';
const ONBOARD_KEY = 'oneultop.onboarded.v1';
const SEEN_KEY = 'oneultop.seen.v1';
const FEED_CACHE_KEY = 'oneultop.feed.cache.v1';

/* v3.5 — 최근 본 글 · 숨긴 글 · 화면 모드 · 스플래시 */
const RECENT_KEY = 'oneultop.recent.v1';
const HIDDEN_KEY = 'oneultop.hidden.v1';
const THEME_KEY = 'oneultop.theme.v1';
const SPLASH_KEY = 'oneultop.splash.seen.v1';
const RECENT_MAX = 50;
const HIDDEN_MAX = 500;
const SEEN_MAX = 5000;   // v4.9.1 — 피드 전체(1,500+)를 본 기준으로 저장(옛 500개 절단이 999+ 오탐을 만들었다)
const THEME_MODES = ['system', 'light', 'dark'];
const THEME_DEFAULT = 'system';

/* v3.4 — 이전 열람 시각(ms) · 3시간 이상 지난 소스 판정 */
const LAST_SEEN_KEY = 'oneultop.lastSeenAt.v1';
const OLD_SOURCE_MS = 3 * 60 * 60 * 1000;

/* v3.2 — 사용성 4종 (전부 localStorage, 서버 0원 · 로그인 0) */
const KW_HIGHLIGHT_KEY = 'oneultop.keywords.highlight.v1';
const KW_MUTE_KEY = 'oneultop.keywords.mute.v1';
const READ_KEY = 'oneultop.read.v1';
const FONT_KEY = 'oneultop.fontScale.v1';
const KW_HIGHLIGHT_MAX = 20;
const KW_MUTE_MAX = 30;
const READ_MAX = 500;
const FONT_SCALES = ['sm', 'md', 'lg'];
const FONT_DEFAULT = 'md';
/* v4.5 — 정렬 3단: popular(인기순·공정 공식) | rising(급상승·ΔH) | latest(최신순·작성시각) */
const SORT_KEY = 'oneultop.sort.v1';
const SORT_MODES = ['popular', 'rising', 'latest'];
const SORT_DEFAULT = 'popular';
const LEGACY_SORT = { rank: 'popular' };
const normalizeSortMode = (v) => { const s = LEGACY_SORT[v] || v; return SORT_MODES.includes(s) ? s : SORT_DEFAULT; };

/* v4.5.3 — 마지막 탭·스크롤 위치 기억 · 저장함 dot · 지금 화제 첫 토스트 */
const LAST_VIEW_KEY = 'oneultop.lastView.v1';
const SAVED_UNREAD_KEY = 'oneultop.savedUnread.v1';
const TOPIC_TIP_KEY = 'oneultop.topicTipShown.v1';
const REVIEW_KEY = 'oneultop.review.prompt.v1';   // v4.9.2 — 앱스토어 리뷰 유도 1회 가드
const REVIEW_URL = 'https://apps.apple.com/kr/app/id6851751349?action=write-review';
const LAST_TABS = ['all', 'humor', 'hotdeal', 'saved'];

/* v5.0 (1.4.1) — 내 취향 커뮤니티 3~5곳 · 1초 공유 · 웹 '앱으로 매일 받기' */
const TASTE_MIN = 3;
const TASTE_MAX = 5;
const SHARE_SITE = 'https://oneultop.vercel.app';
const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851751349';

/* v4.5.8 — 링크 딥링크: ?tab=(all·humor·hotdeal) · ?sort=(popular·rising·latest) · 해시(#tab=…&sort=…)도 동일 */
const LINK_TABS = ['all', 'humor', 'hotdeal'];
function readDeepLink() {
  const out = { tab: '', sort: '' };
  const parts = [location.search || '', (location.hash || '').replace(/^#/, '')];
  for (const part of parts) {
    if (!part) continue;
    let q;
    try { q = new URLSearchParams(part); } catch { continue; }
    if (!out.tab) {
      const tab = String(q.get('tab') || '').trim().toLowerCase();
      if (LINK_TABS.includes(tab)) out.tab = tab;
    }
    if (!out.sort) {
      const sort = String(q.get('sort') || '').trim().toLowerCase();
      const norm = LEGACY_SORT[sort] || sort;
      if (SORT_MODES.includes(norm)) out.sort = norm;
    }
  }
  return out;
}

/* v4.2 — 애니메이션 (스태거: 행당 24ms · 최대 8행) */
const STAGGER_MAX = 8;
/* v4.6.1 — 글 수 확장(최대 1,300건+) 대비 분할 렌더: 처음 FEED_CHUNK 장 → '더 보기' 로 FEED_CHUNK 장씩 추가 */
const FEED_CHUNK = 60;

/* v4.2 — 탭 알약 물리 스프링 (stiffness 320 · damping 26 · mass 1 · restDelta 0.005) */
const PILL_SPRING = { stiffness: 320, damping: 26, mass: 1, restDelta: 0.005, restSpeed: 0.5 };

/* 사이트별 포인트 색 (배지 점) — v4.8.5 28곳 */
const SITE_COLORS = {
  fmkorea: '#4263EB',
  dogdrip: '#F08C00',
  ruliweb: '#0CA678',
  theqoo: '#E64980',
  natepann: '#7048E8',
  ppomppu: '#F03E3E',
  clien: '#334155',       // 네이비 슬레이트
  bobaedream: '#0E7490',  // 딥 틸
  instiz: '#C2255C',      // 크림슨 핑크
  mlbpark: '#1C7ED6',     // 스카이 블루
  inven: '#364FC7',       // 인디고
  '82cook': '#2B8A3E',    // 포레스트
  slrclub: '#6C757D',     // 슬레이트 그레이
  humoruniv: '#D9480F',   // 번트 오렌지
  ygosu: '#D6332A',       // 와이고수 레드
  teamblind: '#DA3238',   // 블라인드 레드 (로고 색)
  etoland: '#0CA236',     // 이토랜드 그린 (로고 색)
  coolenjoy: '#0B7285',   // 쿨엔조이 딥 시안
  damoang: '#8434C4',     // 다모앙 퍼플
  eomisae: '#5C6BF5',     // 어미새 페리윙클 (theme-color #747cfd)
  quasarzone: '#E67700',  // 퀘이사존 오렌지 (theme-color #ff9900)
  todayhumor: '#472F92',  // 오늘의유머 딥 인디고
  geeknews: '#000065',    // 긱뉴스 딥 네이비 (theme-color #000065)
  okky: '#0090F9',        // OKKY 블루 (favicon #0090f9)
  remember: '#222222',    // 리멤버 커뮤니티 블랙 (theme-color #222222 · favicon #000)
  arcalive: '#4F5464',    // 아카라이브 슬레이트 (theme-color #4f5464)
  dealbada: '#0B6FB8',    // 딜바다 오션 블루 (fav_ocean)
  dcinside: '#3B4890',    // 디시인사이드 딥 블루 (로고 아이콘 #3b4890)
};

/* 출처 배지 톤 */
const SITE_TONES = {
  fmkorea: { bg: '#E6EBFE', fg: '#364FC7' },
  dogdrip: { bg: '#FFF1DC', fg: '#B45309' },
  ruliweb: { bg: '#DCF6EE', fg: '#087F5B' },
  theqoo: { bg: '#FDE7EF', fg: '#C2255C' },
  natepann: { bg: '#ECE6FE', fg: '#5F3DC4' },
  ppomppu: { bg: '#FFE5E5', fg: '#C92A2A' },
  clien: { bg: '#E8EDF5', fg: '#334155' },
  bobaedream: { bg: '#DCF2F5', fg: '#0E7490' },
  instiz: { bg: '#FCE4EC', fg: '#A61E4D' },
  mlbpark: { bg: '#E1F0FB', fg: '#1864AB' },
  inven: { bg: '#E7EBFE', fg: '#364FC7' },
  '82cook': { bg: '#E1F3E6', fg: '#2B8A3E' },
  slrclub: { bg: '#EEF0F3', fg: '#495057' },
  humoruniv: { bg: '#FFE9DC', fg: '#D9480F' },
  ygosu: { bg: '#FFE3E3', fg: '#C92A2A' },
  teamblind: { bg: '#FDE4E5', fg: '#B72228' },
  etoland: { bg: '#DDF6E1', fg: '#0A7A2B' },
  coolenjoy: { bg: '#D7F2F6', fg: '#0A5C6E' },
  damoang: { bg: '#F2E3FB', fg: '#6B27A0' },
  eomisae: { bg: '#E8EAFF', fg: '#3E4BE0' },
  quasarzone: { bg: '#FFF3D6', fg: '#B85E00' },
  todayhumor: { bg: '#E7E2F7', fg: '#37246F' },
  geeknews: { bg: '#E4E4FA', fg: '#000065' },
  okky: { bg: '#DFF2FF', fg: '#0066B2' },
  remember: { bg: '#EFEFE9', fg: '#1F1F1F' },
  arcalive: { bg: '#E7E9EF', fg: '#3A404F' },
  dealbada: { bg: '#DFF0FF', fg: '#0A5A99' },
  dcinside: { bg: '#E5E8F7', fg: '#2E3A75' },
};

/* HOT 기준 (v3): 댓글 300+ 또는 조회 50,000+ — 진짜 폭발한 소수 글만 강조 */
const HOT_COMMENTS = 300;
const HOT_VIEWS = 50000;

/* 핫딜 탭: v3.5 — 판정 엄격화. v4.6.0 — 전용 핫딜 소스 3곳(뽐뿌 · 쿨엔조이 · 퀘이사존)은 무조건 핫딜, 그 외 커뮤니티는
   분류(category)에 핫딜·지름·할인정보·쇼핑이 명시된 경우만. v4.8.4 — 딜바다(국내핫딜) 추가로 전용 핫딜 소스 4곳. */
const HOTDEAL_SITE_IDS = ['ppomppu', 'coolenjoy', 'quasarzone', 'dealbada'];
const HOTDEAL_CAT_RE = /(핫딜|지름|할인\s*정보|쇼핑)/;

/* 정치·민감·욕설 글 숨기기 필터 (제목 기준 + 더쿠 '정치' 카테고리)
   v3.5 — 명백한 욕설·비속어·선정 표현 추가 (기본 On, 설정에서 토글) */
/* v4.4 — 교차 QA 반영: 지지율·공화당·국힘·시국선언(정치) · 시신·살해·긴급체포·사체(사고·범죄) ·
   성매매·강간·ㅅㅅ·좃창·글레(선정·욕설) · 약혐(혐오 표현) 추가.
   단어 경계·문맥 고려: 시신경(optic nerve)·글레이/글래스 같은 정상 낱말은 걸리지 않도록 부정 전방탐색
   v4.5.1 — 성욕·찢재·쳐망·외모정병·성추행·성범죄·극우·극좌(극좌표 제외)·배현진·안철수·MB(독립 단어만 — MBTI·MBC 제외)·개념녀·등신(등신대 제외)·여혐·남혐·혐) 추가.
   v4.5.4 — 우회 욕설·성인(섹1스·쎅쓰·쎅스·콘돔·미친련·개년) · 정치·사회 민감(김민석·암살·약물 ?투여·전라도·경상도·페미니스트) 추가.
   v4.5.6 — 전·현직 대통령 이름(노무현·문재인·박근혜·이명박·김대중·김영삼·전두환·노태우·박정희·윤보선·최규하·이승만(?!큼)·윤통) 추가.
   v4.5.9 — 성인·NSFW 표시어(약후·그라비아·G컵·섹시·노출·꼴림/꼴려·몸매·비키니·가슴·골반·란제리·속옷·성인) 추가 — 수집기 NSFW_ADULT_WORDS 와 같은 목록.
   ※ lookbehind(?<!…) 는 iOS 15 Safari 에서 파싱 오류 → 같은 기능의 (?:^|[^A-Za-z]) 전방 소비로 대체 */
const SENSITIVE_RE = /(정치|대통령|국회|여당|야당|민주당|더불어민주당|국민의힘|(?:^|[^한])국힘|공화당|(?:^|[^의])정부|장관|의원|총리|선거|후보자|(?:대통령|대선|총선|정당|여당|야당|지방선거)\s*후보|지지율|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|한동훈|노무현|문재인|박근혜|이명박|김대중|김영삼|전두환|노태우|박정희|윤보선|최규하|이승만(?!큼)|윤통|조국|김어준|이언주|곽상언|조희대|유시민|김민석|계엄|북한(?!산)|외교|관세|시국선언|(?:^|[^대])학생총회|총학생회장|정족수|대자보|헌재|자살|사망|살해|살인|암살|시신(?!경)|사체(?!험|육|조|계)|긴급체포|성폭행|성폭력|성매매|강간|마약|약물 ?투여|음주운전|학폭|학교폭력|피해자|尹|존나|ㅈㄴ|시발(?!점)|ㅅㅂ|씨[0-9]발|시[0-9]발|씨[0-9]팔|씨발|씨팔|애새끼|개새끼|새끼|병['’]신|ㅂㅅ|ㅈ같|미친년|미친놈|미친련|개년|야동|섹스|섹1스|쎅쓰|쎅스|콘돔|ㅅㅅ|성교|자위|음란|야짤|야겜|후방|ㅇㅎ|19금|좆|좃창|엠창|걸레|창녀|음몽|음담|글레(?!이|스|어)|약혐|혐주의|ㅆㄷ|한학자|우파|좌파|사법부|국민연금\s*(?:개혁|고갈|논란|법안|운용|적자|인상|감액|기금|정치)|운동권|트럼프|(?:^|[^가-힣])여야(?!지)|광우병|제주대|한녀한남|한남(?!대)|한녀|전라도\s*(?:놈|인|출신|사람|비하|차별|지역|감정|드립|욕)|경상도\s*(?:놈|인|출신|사람|비하|차별|지역|감정|드립|욕)|페미니스트|[\[［]\s*속보\s*[\]］]|시위|삼권분립|성욕|찢재|쳐망|외모\s*정병|성추행|성범죄|극우|극좌(?!표)|배현진|안철수|(?:^|[^A-Za-z0-9])MB(?![A-Za-z0-9])|개념녀|등신(?!대)|여혐|남혐|(?:^|[^계])약후|그라비아|G\s?컵|섹시|노출(?!\s*(?:고정|변경|보정|계산|조정|방식|모드|값|량|시간|계))|꼴(?:림|리|려|린다|리네|리겠|리지)|몸매|비키니|가슴(?!살)|골반|란제리|속옷|은꼴|거유|(?:^|[^합])성인(?!병|식|인)|(?:^|[\s\[(])혐\))/;

const ICON = {
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8 7.5 12 3.5l4 4"/><path d="M5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.5-.7L3 21l1.7-4.6A8.3 8.3 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5.5 12 5.5 22.5 12 22.5 12 18.5 18.5 12 18.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10.5V21H4.2A1.2 1.2 0 0 1 3 19.8v-8.1A1.2 1.2 0 0 1 4.2 10.5H7z"/><path d="M7 10.5l4.1-7.2a1.9 1.9 0 0 1 3.6 1v4.4h4.9a2 2 0 0 1 2 2.4l-1.3 7a2 2 0 0 1-2 1.6H7"/></svg>',
  flameSm: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  emptyBookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>',
  emptyFeed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h7"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="M8 12l4 4 4-4"/><path d="M5 20h14"/></svg>',
};

const DEFAULT_SITES = [
  { id: 'fmkorea', name: '에펨코리아', short: '에펨', group: 'humor' },
  { id: 'dogdrip', name: '개드립', short: '개드립', group: 'humor' },
  { id: 'ruliweb', name: '루리웹', short: '루리웹', group: 'humor' },
  { id: 'theqoo', name: '더쿠', short: '더쿠', group: 'humor' },
  { id: 'natepann', name: '네이트판', short: '네이트판', group: 'humor' },
  { id: 'ppomppu', name: '뽐뿌', short: '뽐뿌', group: 'hotdeal' },
  { id: 'clien', name: '클리앙', short: '클리앙', group: 'humor' },
  { id: 'bobaedream', name: '보배드림', short: '보배드림', group: 'humor' },
  { id: 'instiz', name: '인스티즈', short: '인스티즈', group: 'humor' },
  { id: 'mlbpark', name: 'MLB파크', short: 'MLB', group: 'humor' },
  { id: 'inven', name: '인벤', short: '인벤', group: 'humor' },
  { id: '82cook', name: '82쿡', short: '82쿡', group: 'humor' },
  { id: 'slrclub', name: 'SLR클럽', short: 'SLR', group: 'humor' },
  { id: 'humoruniv', name: '웃긴대학', short: '웃대', group: 'humor' },
  { id: 'ygosu', name: '와이고수', short: '와고', group: 'humor' },
  { id: 'teamblind', name: '블라인드', short: '블라인드', group: 'humor' },
  { id: 'etoland', name: '이토랜드', short: '이토랜드', group: 'humor' },
  { id: 'coolenjoy', name: '쿨엔조이', short: '쿨엔', group: 'hotdeal' },
  { id: 'damoang', name: '다모앙', short: '다모앙', group: 'humor' },
  { id: 'eomisae', name: '어미새', short: '어미새', group: 'humor' },
  { id: 'quasarzone', name: '퀘이사존', short: '퀘이사', group: 'hotdeal' },
  { id: 'todayhumor', name: '오늘의유머', short: '오유', group: 'humor' },
  { id: 'geeknews', name: '긱뉴스', short: '긱뉴스', group: 'humor' },
  { id: 'okky', name: 'OKKY', short: 'OKKY', group: 'humor' },
  { id: 'remember', name: '리멤버 커뮤니티', short: '리멤버', group: 'humor' },
  { id: 'arcalive', name: '아카라이브', short: '아카', group: 'humor' },
  { id: 'dealbada', name: '딜바다', short: '딜바다', group: 'hotdeal' },
  { id: 'dcinside', name: '디시인사이드', short: '디시', group: 'humor' },
];

/* v3.0까지의 기본 6곳 — 이전에 '전체'로 저장한 사람은 새로 추가된 2곳까지 자동 포함 */
const LEGACY_ALL_SITES = ['fmkorea', 'dogdrip', 'ruliweb', 'theqoo', 'natepann', 'ppomppu'];

const state = {
  feed: null,
  tab: 'all',
  site: 'all',
  enabled: null,      // null = 28곳 전체 (관심 커뮤니티 부분 선택 시 id 배열)
  hideSensitive: true,
  saved: new Map(),   // id -> { item, savedAt }
  loading: false,
  usingStale: false,  // 새 수집 실패 → 마지막 정상 목록 표시 중
  toastTimer: null,
  tickTimer: null,
  seenIds: new Set(),
  seenInitialized: false,
  seenLegacyTruncated: false, // v4.9.1 — 옛 저장본(500개 절단)을 첫 신선 로드에서 재기준화
  newIds: new Set(),
  lastFetchAt: 0,
  onboarded: false,
  onboardingOpen: false,
  onboardingMode: 'first',
  onbSelected: new Set(),
  suppressClickUntil: 0,
  slideTimer: null,
  /* v3.2 */
  hlKeywords: [],     // 관심 키워드 (제목 <mark> 강조)
  muteKeywords: [],   // 차단 키워드 (피드에서 숨김)
  readOrder: [],      // 읽은 글 id (오래된 순 → 최대 500개)
  readSet: new Set(),
  fontScale: FONT_DEFAULT,
  scrollMem: new Map(), // '탭|칩' → window.scrollY (이어보기)
  leaving: false,      // 창을 떠나는 중(백그라운드/외부 링크) — 복귀까지 스크롤 기억을 덮어쓰지 않는다
  /* v3.2.1 */
  topic: null,         // 선택한 '지금 동시 화제' 필터 키워드 (null = 전체)
  /* v4.7 — 주제 카테고리 필터 (v4.8 상단 '주제' 버튼): 'all' | 주제 id 10개 | 'other' · 키워드 필터(state.topic)와 별개 */
  theme: 'all',
  visibleIds: [],      // 지금 화면에 보이는 카드 id 순서 (필터 반영 · 다음 글 바 기준)
  lastOpenedId: null,  // 마지막으로 연 카드 id (플로팅 '다음 글' 바의 현재 위치)
  /* v3.3 */
  animateNext: false,  // 다음 렌더의 첫 화면 카드에 스태거 페이드 업 적용
  popBookmarkId: null, // 방금 북마크한 카드 id — '톡!' 팝 애니메이션 1회
  popTimer: null,
  nextBarHideTimer: null,
  fadeTimer: null,
  /* v3.4 */
  lastSeenAt: null,    // 이전 열람 시각(ms) — 이 값보다 뒤에 수집/게시된 글이 NEW
  prevSeen: new Set(), // 이전 방문까지 봤던 글 id — 재수집된 옛 글에는 NEW 를 붙이지 않는다
  kwNewOnly: false,    // '내 키워드 새 글' 필터 켜짐
  trendExpanded: false, // ⚡ 지금 화제 펼침 상태
  /* v3.5 */
  hiddenIds: new Set(), // 사용자가 '이 글 숨기기' 한 글 id
  recent: [],           // 최근 본 글 (최신순 · 최대 50건)
  recentBarClosed: false, // 홈 상단 최근 본 글 바 닫음
  savedSeg: 'bookmark', // 저장함 세그먼트: 'bookmark' | 'recent'
  menuId: null,         // 카드 액션 시트가 열린 카드 id
  filterSheet: null,    // v4.8 — 열린 필터 시트: 'theme' | 'site' | null
  themeMode: THEME_DEFAULT, // 'system' | 'light' | 'dark'
  /* v4.5 */
  sortMode: SORT_DEFAULT,     // 'popular' (인기순) | 'rising' (급상승) | 'latest' (최신순)
  refreshNewIds: new Set(),   // 마지막 새로고침에서 새로 들어온 글 id (다음 새로고침 전까지 파란 점 유지)
  lastReturnToastAt: 0,       // '마지막 위치로 돌아왔어요' 토스트 중복 방지
  /* v4.5.3 */
  savedUnread: false,         // 저장함에 새로 담긴 글 있음 → 독 저장함 아이콘 점 표시
  restoreY: 0,                // 앱 재오픈 시 첫 렌더 뒤 1회 복원할 스크롤 위치
  lastViewPersistAt: 0,       // 스크롤 중 lastView 저장 쓰로틀
  topicTipShown: false,       // '지금 화제 = 주제 필터' 첫 토스트 1회 표시 여부
  /* v4.6.1 */
  feedLimit: 60,              // 지금 화면에 그리는 카드 상한 (더 보기 누를 때마다 +60)
  feedKey: '',                // 탭·칩·정렬·필터가 바뀌면 feedLimit 를 60으로 되돌린다
  /* v5.0 (1.4.1) — 내 취향 우선 표시 · 나머지 접기/더 보기 */
  taste: null,                // 관심 커뮤니티 id 배열 (3~5곳) · null = 전체
  tasteExpanded: false,       // 나머지 커뮤니티 펼침 상태
  tasteCount: 0,              // 이번 렌더에서 취향 커뮤니티 글이 차지한 카드 수
};

let reviewRec = null;               // v4.9.2 — { visits, saves, views, shown, shownAt, action }
let reviewPromptActive = false;     // 배너 표시 중 상태(reviewRec.shown=true 가 영구 1회 가드)

/* 좌우 스와이프·당겨서 새로고침이 공유하는 터치 축 잠금 상태 (v3.3.1 Axis Lock) */
const swipeNav = { locked: false, axis: null, ptrAllowed: false, springTimer: null };

const el = {};

/* ─────────────────────────── 유틸 ─────────────────────────── */

const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('ko-KR'));
/* v4.0 — 조회수 컴팩트 표기: 15,230 → 1.5만 · 8,400 → 8,400 */
const fmtCompact = (n) => {
  if (n == null) return '';
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  if (v >= 100000000) return `${Math.round(v / 10000000) / 10}`.replace(/\.0$/, '') + '억';
  if (v >= 10000) return `${Math.round(v / 1000) / 10}`.replace(/\.0$/, '') + '만';
  return v.toLocaleString('ko-KR');
};

/* v4.6.4 — 햅틱 브리지(window.__appHaptic) 우선: selection(칩·탭) · impact(버튼) · success(저장·완료) · 웹은 navigator.vibrate 폴백 */
let lastWebHapticAt = -Infinity;
function haptic(ms = 10, kind = '') {
  try {
    const k = kind || (ms <= 6 ? 'selection' : ms >= 12 ? 'impact' : 'selection');
    if (typeof window.__appHaptic === 'function') { window.__appHaptic(k); return; }
    if (reducedMotion()) return;
    const now = performance.now();
    if (now >= lastWebHapticAt && now - lastWebHapticAt < 35) return;
    lastWebHapticAt = now;
    navigator.vibrate?.(ms);
  } catch { /* 미지원 기기 무시 */ }
}

/** v3.3 — 모션 최소화 설정이면 JS 드래그·전환 모션도 즉시 해제 */
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

/* v4.6.4 — iOS 안전망: 시트가 열린 동안 body 를 position:fixed 로 완전히 잠그고 닫힘 뒤 scrollY 를 즉시 복원 */
let sheetScrollY = 0;
let bodyLocked = false;
const OT_SHEET_CHECK = () => ['themeSheet', 'siteSheet', 'actionSheet', 'onboarding'].some((id) => {
  const b = document.getElementById(id);
  return b && !b.hidden && b.classList.contains('is-open');
});
function lockBodyScroll() {
  if (bodyLocked) return;
  sheetScrollY = Math.max(0, window.scrollY || 0);
  document.documentElement.style.scrollBehavior = 'auto';
  document.body.style.top = `-${sheetScrollY}px`;
  document.body.classList.add('sheet-open');
  bodyLocked = true;
}
function unlockBodyScroll() {
  if (!bodyLocked || OT_SHEET_CHECK()) return;
  const y = sheetScrollY;
  document.documentElement.style.scrollBehavior = 'auto';
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  window.scrollTo(0, y);
  bodyLocked = false;
  requestAnimationFrame(() => { document.documentElement.style.scrollBehavior = ''; });
}

function storageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ───────────── v4.9.2 앱스토어 리뷰 유도 (설정 링크 + 영구 1회 배너) ───────────── */

function reviewIsAndroid() {
  return document.documentElement.classList.contains('ot-platform-android');
}
function loadReviewRec() {
  const raw = storageGet(REVIEW_KEY, null);
  const r = raw && typeof raw === 'object' ? raw : {};
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  return {
    visits: num(r.visits),
    saves: num(r.saves),
    views: num(r.views),
    shown: !!r.shown,
    shownAt: num(r.shownAt),
    action: typeof r.action === 'string' ? r.action : '',
  };
}
function saveReviewRec() { if (reviewRec) storageSet(REVIEW_KEY, reviewRec); }
function reviewEligible() {
  if (!reviewRec || reviewRec.shown) return false;
  return (reviewRec.visits >= 3 && reviewRec.saves >= 1) || reviewRec.views >= 10;
}
function noteReviewSave() {
  if (!reviewRec || reviewRec.shown || reviewIsAndroid()) return;
  reviewRec.saves += 1;
  saveReviewRec();
  maybeShowReviewPrompt();
}
function noteReviewView() {
  if (!reviewRec || reviewRec.shown || reviewIsAndroid()) return;
  reviewRec.views += 1;
  saveReviewRec();
  maybeShowReviewPrompt();
}
function maybeShowReviewPrompt() {
  if (!reviewEligible() || reviewIsAndroid()) return;
  reviewRec.shown = true;
  reviewRec.shownAt = Date.now();
  saveReviewRec();
  reviewPromptActive = true;
  const box = el.reviewPrompt || $('reviewPrompt');
  if (!box) return;
  box.hidden = false;
  requestAnimationFrame(() => { if (reviewPromptActive) box.classList.add('is-on'); });
}
function dismissReviewPrompt(action) {
  reviewPromptActive = false;
  const box = el.reviewPrompt || $('reviewPrompt');
  if (box) { box.classList.remove('is-on'); box.hidden = true; }
  if (reviewRec) { reviewRec.action = action || ''; saveReviewRec(); }
}
function initReviewPrompt() {
  reviewRec = loadReviewRec();
  if (reviewIsAndroid()) return;
  if (!reviewRec.shown) {
    reviewRec.visits += 1;   // 앱을 새로 열 때마다 1회 방문(영구 shown 이면 더 세지 않는다)
    saveReviewRec();
  }
  document.querySelectorAll('a[data-review-link]').forEach((a) => { a.href = REVIEW_URL; });
  el.reviewPrompt?.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('[data-review-later]')) {
      haptic(6);
      dismissReviewPrompt('later');
      toast('리뷰는 설정에서 언제든 남길 수 있어요');
      return;
    }
    if (t.closest('a[data-review-link]')) {
      haptic(10);
      dismissReviewPrompt('review');
    }
  });
  setTimeout(maybeShowReviewPrompt, 1200);
}

/* v3.5 — 원문 링크 추적 파라미터 제거 (utm_* · ref · fbclid · gclid · igshid · si · mc_cid · mc_eid) */
function cleanUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return s;
  try {
    const u = new URL(s, location.href);
    if (!['http:', 'https:'].includes(u.protocol)) return s;
    const drop = [];
    for (const k of [...u.searchParams.keys()]) {
      if (/^(?:utm_.*|ref|ref_?src|fbclid|gclid|igshid|si|mc_cid|mc_eid)$/i.test(k)) drop.push(k);
    }
    for (const k of drop) u.searchParams.delete(k);
    return u.href;
  } catch {
    return s;
  }
}

/* ─────────────────────────── v3.5 화면 모드 (시스템 / 라이트 / 다크) ─────────────────────────── */

function systemPrefersDark() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch { return false; }
}

function resolveTheme(mode) {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemPrefersDark() ? 'dark' : 'light';
}

function applyTheme(mode, { persist = true } = {}) {
  const m = THEME_MODES.includes(mode) ? mode : THEME_DEFAULT;
  state.themeMode = m;
  const resolved = resolveTheme(m);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = m;
  root.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B0F19' : '#F5F7FA');
  if (persist) storageSet(THEME_KEY, m);
  renderThemeSeg();
}

/* v4.6.3 — 루트 font-size(15px) 대비 1rem 글자의 실제 렌더 높이를 잰다 — Android WebView 글자 확대(textZoom)와 루트 글자 확대 모두 잡는다. */
function detectFontScale() {
  const html = document.documentElement;
  if (!document.body) return;
  let probe = document.getElementById('fsProbe');
  if (!probe) {
    probe = document.createElement('span');
    probe.id = 'fsProbe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;display:inline-block;padding:0;margin:0;border:0;font-size:1rem;line-height:1;white-space:nowrap;';
    probe.textContent = '가Ag';
    document.body.appendChild(probe);
  }
  const ratio = probe.getBoundingClientRect().height / 15;
  html.classList.toggle('font-x2', ratio >= 1.8);
}

function renderThemeSeg() {
  if (!el.themeSeg) return;
  for (const btn of el.themeSeg.querySelectorAll('[data-theme-opt]')) {
    const on = btn.dataset.themeOpt === state.themeMode;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-on', on);
  }
}

/* ─────────────────────────── v3.5 최근 본 글 / 숨긴 글 ─────────────────────────── */

function sanitizeRecent(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id || '');
    const url = String(r.url || '');
    const title = String(r.title || '');
    if (!id || !url || !title || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: title.slice(0, 200), url, site: String(r.site || ''), short: String(r.short || r.site || ''), at: Number(r.at) || 0 });
    if (out.length >= RECENT_MAX) break;
  }
  return out;
}

function persistRecent() {
  storageSet(RECENT_KEY, state.recent.slice(0, RECENT_MAX));
}

function pushRecent(item) {
  if (!item || !item.id || !item.url) return;
  const entry = {
    id: item.id, title: item.title || '', url: cleanUrl(item.url),
    site: item.site || '', short: item.short || item.siteName || item.site || '', at: Date.now(),
  };
  state.recent = [entry, ...state.recent.filter((r) => r.id !== entry.id)].slice(0, RECENT_MAX);
  state.recentBarClosed = false;
  persistRecent();
}

function touchRecent(id) {
  const hit = state.recent.find((r) => r.id === id);
  if (!hit) return;
  const rest = state.recent.filter((r) => r.id !== id);
  state.recent = [{ ...hit, at: Date.now() }, ...rest];
  persistRecent();
}

/** v3.5 — 피드를 다시 그리지 않고 홈 상단 '최근 본 글' 바만 바로 갱신 (원문 클릭 직후에도 즉시 표시) */
function syncRecentBar() {
  if (!el.feed || state.tab === 'saved') return;
  const cur = el.feed.querySelector('.recent-bar');
  const html = recentBarHTML();
  if (!html) { if (cur) cur.remove(); return; }
  if (cur) cur.outerHTML = html;
  else el.feed.insertAdjacentHTML('afterbegin', html);
}

function recentTimeLabel(at) {
  const t = Number(at) || 0;
  if (!t) return '';
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금 봤어요';
  if (min < 60) return `${min}분 전 봤어요`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전 봤어요`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전 봤어요`;
  return `${formatTimeAgo(t)} 봤어요`;
}

function persistHidden() {
  storageSet(HIDDEN_KEY, [...state.hiddenIds].slice(-HIDDEN_MAX));
}

function hideItem(id) {
  if (!id) return;
  state.hiddenIds.add(id);
  persistHidden();
  state.menuId = null;
  haptic(10);
  render();
  toast('이 글을 숨겼어요');
}

function resetHidden() {
  if (!state.hiddenIds.size) return;
  state.hiddenIds = new Set();
  persistHidden();
  haptic(8);
  render();
  renderHiddenFoot();
  toast('숨긴 글을 모두 다시 보여 드려요');
}

function renderHiddenFoot() {
  if (!el.hiddenFoot) return;
  const n = state.hiddenIds.size;
  el.hiddenFoot.hidden = n === 0;
  if (el.hiddenCount) el.hiddenCount.textContent = n ? `숨긴 글 ${n}개` : '숨긴 글이 없어요';
}

/* ─────────────────────────── v3.5 화면 모드 (시스템 / 라이트 / 다크) ─────────────────────────── */

/* 정규식 특수문자 이스케이프 (키워드에 . * ( ) 등이 들어가도 안전) */
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* 키워드 목록 정리: 문자열만 · 앞뒤 공백 제거 · 중복 제거(대소문자 무시) · 상한 */
function sanitizeKeywords(raw, cap) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const k = v.trim();
    if (!k || k.length > 40) continue;
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(k);
    if (out.length >= cap) break;
  }
  return out;
}

/** 제목에 관심 키워드를 <mark>로 감싸 반환 — 모든 조각은 esc()로 이스케이프해 XSS 불가 */
function highlightTitleHTML(title, keywords) {
  const src = String(title ?? '');
  const kws = (keywords || []).filter((k) => typeof k === 'string' && k.length > 0);
  if (!kws.length) return esc(src);
  let re;
  try {
    re = new RegExp(kws.slice().sort((a, b) => b.length - a.length).map(escapeRe).join('|'), 'gi');
  } catch {
    return esc(src);
  }
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (!m[0]) { re.lastIndex += 1; continue; }
    out += esc(src.slice(last, m.index));
    out += `<mark class="kw-mark">${esc(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  out += esc(src.slice(last));
  return out;
}

function titleHasKeyword(title, keywords) {
  const t = String(title ?? '').toLowerCase();
  if (!t) return false;
  for (const k of keywords || []) {
    if (k && t.includes(k.toLowerCase())) return true;
  }
  return false;
}

/** v3.2.1 — 동시 화제 칩 필터 매칭: crossHot.keyword === kw 또는 제목에 kw 포함 */
function topicMatch(it, kw) {
  if (!kw) return true;
  const k = String(kw).toLowerCase();
  const c = it && it.crossHot;
  if (c && c.keyword && String(c.keyword).toLowerCase() === k) return true;
  return String(it?.title || '').toLowerCase().includes(k);
}

/* v4.7 — 0토큰 주제 분류 클라이언트 폴백:
   live feed.json 에 topic 필드가 없어도(옛 피드·캐시·1.0 앱 미러) 앱에서 수집기와 같은 룰로 즉시 분류한다.
   핫딜 항목은 주제 분류에서 빼고(핫딜 탭 전용) topic 을 지운다. */
function decorateFeedItems(items) {
  let need = false;
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    if (isHotdealItem(it)) { if ('topic' in it) delete it.topic; if ('tags' in it) delete it.tags; continue; }
    if (!TOPIC_MAP[it.topic]) { need = true; break; }
  }
  if (!need) return items;
  for (const it of items) {
    if (!it || typeof it !== 'object' || isHotdealItem(it)) continue;
    if (TOPIC_MAP[it.topic]) continue;
    const c = classifyTopic(it);
    it.topic = c.topic;
    if (c.tags.length) it.tags = c.tags.slice(0, 1);
    else if ('tags' in it) delete it.tags;
  }
  return items;
}

/** 항목의 주제 id (핫딜이면 null) — topic 이 없으면 그 자리에서 분류해 붙인다 */
function topicOf(it) {
  if (!it || isHotdealItem(it)) return null;
  if (TOPIC_MAP[it.topic]) return it.topic;
  const c = classifyTopic(it);
  it.topic = c.topic;
  return c.topic;
}

/** 받침 유무에 맞춰 조사를 고른다 (예: 삼성이 / 특가가) */
function josa(word, withBatchim, withoutBatchim) {
  const s = String(word ?? '').trim();
  if (!s) return withBatchim;
  const code = s.codePointAt(s.length - 1);
  if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 ? withBatchim : withoutBatchim;
  return withoutBatchim;
}

function formatKst(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // 한국은 DST 없음 → UTC+9 고정
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCMonth() + 1}.${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} 갱신`;
}

/* ─────────────────────────── v3.4 새 글·오래된 소스 판정 ─────────────────────────── */

/** 글의 수집·게시 시각(ms) — publishedAt 이 있으면 함께 보고 더 늦은 쪽 */
function itemTime(it) {
  const a = Date.parse(it?.collectedAt || '');
  const b = Date.parse(it?.publishedAt || '');
  return Math.max(Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0);
}

/** 이전 열람 시각(lastSeenAt) 이후에 수집/게시된 새 글인지 — 이전 방문에서 이미 본 id 는 제외 */
function isNewItem(it) {
  if (!it || state.lastSeenAt == null) return false;
  if (state.prevSeen.has(it.id)) return false;
  const t = itemTime(it);
  return t > 0 && t > state.lastSeenAt;
}

function siteStatus(siteId) {
  return state.feed?.meta?.status?.[siteId] || null;
}

/** v4.5.5 — 60분 안전 간격 쿨다운(직전 성공 후 차단 없이 쉬는 중)은 정상 수집 상태로 본다 */
function isHealthyCooldown(st) {
  return !!(st && st.cooldown === true && Number(st.blockedStreak || 0) === 0);
}

/** 소스별 마지막 수집 시각(ISO) — status.updatedAt 우선, 없으면 checkedAt */
function siteUpdatedIso(siteId) {
  const st = siteStatus(siteId);
  return st?.updatedAt || st?.checkedAt || null;
}

/** 3시간 이상 지난 소스(또는 stale 로 유지 중인 소스)인지 */
function isOldSite(siteId) {
  const st = siteStatus(siteId);
  if (!st) return false;
  if (isHealthyCooldown(st)) return false; // v4.5.5 — 정상 쿨다운은 '이전'으로 보지 않는다
  if (st.stale === true) return true;
  const t = Date.parse(siteUpdatedIso(siteId) || '');
  if (!Number.isFinite(t)) return false;
  return Date.now() - t >= OLD_SOURCE_MS;
}

/** 회원 가입 없이 지금 방문 시각을 다음 방문의 lastSeenAt 으로 저장 */
function markVisitNow() {
  storageSet(LAST_SEEN_KEY, Date.now());
}

/** v4.2 — 상대시간(짧게) — v5.0: formatTimeAgo 단일 형식으로 통일 */
function relTime(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? formatTimeAgo(t) : '';
}

/** v4.4 — 작성 시간 표기 단일 형식: 방금 / N분 전 / N시간 전 / N일 전 / MM-DD */
function formatTimeAgo(ms) {
  const t = Number(ms);
  if (!Number.isFinite(t)) return '';
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  const k = new Date(t + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}`;
}

/** 글의 작성 시각 문자열을 ms로 해석한다 (한국 시간 기준). 형식을 못 읽으면 null.
 *  '5 시간 전' · '20:53:14' · '2026-12-24 22:13' · '12-23' · RFC GMT · ISO 를 모두 읽는다 */
function parseDisplayTimeMs(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^방금/.test(s)) return Date.now();
  let m = s.match(/^(\d+)\s*(초|분|시간|일)\s*전$/);
  if (m) {
    const unit = { '초': 1000, '분': 60000, '시간': 3600000, '일': 86400000 }[m[2]];
    return Date.now() - Number(m[1]) * unit;
  }
  if (/GMT|UTC|^[A-Za-z]{3},|^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const t = Date.parse(s);
    if (Number.isFinite(t)) return t;
  }
  const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
  /* 오늘 시각 'HH:MM' · 'HH:MM:SS' — 지금보다 뒤면 어제로 본다 */
  m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    let ms = Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate(), Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 0) - 9 * 3600 * 1000;
    if (ms > Date.now() + 60000) ms -= 86400000;
    return ms;
  }
  /* '2026-12-24 22:13' · '2026.12.24 22:13' · '2026/12/24'(82쿡) · '26.12.23'(YY.MM.DD) · '12-24 22:13' · '12/24' · '12-23' */
  m = s.match(/^(?:(\d{4}|\d{2})[.\-/])?(\d{1,2})[.\-/](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const rawYear = m[1] ? Number(m[1]) : null;
    const y = rawYear != null ? (rawYear < 100 ? 2000 + rawYear : rawYear) : kstNow.getUTCFullYear();
    const build = (yy) => Date.UTC(yy, Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0, m[6] ? Number(m[6]) : 0) - 9 * 3600 * 1000;
    let ms = build(y);
    if (!m[1] && ms > Date.now() + 60000) ms = build(y - 1); // 연도 없는 날짜가 미래면 작년
    return ms;
  }
  return null;
}

/** 게시글 작성 시간을 '방금 / N분 전 / N시간 전 / N일 전 / MM-DD' 한 가지 형식으로 통일. 못 읽으면 원문 유지 */
function normalizeDisplayTime(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const ms = parseDisplayTimeMs(s);
  if (ms == null) return s;
  return formatTimeAgo(ms);
}

/** v5.0 — 작성 시각이 비어 있는 소스(인스티즈·네이트판 등)도 수집 시각으로 formatTimeAgo 표기를 채운다 (시간 누락 보완) */
function timeFallbackLabel(item) {
  const t = itemTime(item);
  return t > 0 ? formatTimeAgo(t) : '';
}

/* ─────────────────────────── v4.5 공정 3단 정렬 ───────────────────────────
   인기순(popular): H = 1.0·ln(1+댓글) + 0.6·ln(1+추천) + 0.25·ln(1+조회)
                   S = (0.45·P_local + 0.55·P_global) × max(0.15, 0.5^(나이/18h)) × 1.15(교차) × 1.05(급상승)
   급상승(rising): ΔH = 1.0·ln(1+Δ댓글) + 0.6·ln(1+Δ추천) + 0.25·ln(1+Δ조회)
                   r = ΔH ÷ (H_prev + 10) · S_rise = ΔH × (1 + 0.5·min(1, r)) × 1.15(교차)
   최신순(latest): 작성시각 desc (time:null → firstSeen 대입, 같은 시각 묶음은 뒤로)
   공통: 같은 커뮤니티 연속 3개 금지(최대 2개) · 상위 구간별 커뮤당 상한 그리디
   ──────────────────────────────────────────────────────────────────────── */

const POPULAR_CROSS_BOOST = 1.15;
const POPULAR_RISE_BOOST = 1.05;
const RISING_CROSS_BOOST = 1.15;
const RISING_MIN_DH = 3.0;
const RISING_MIN_DH_SMALL = 1.5;
const RISING_SMALL_SITES = new Set(['mlbpark', 'instiz', 'inven']);
const RISING_VIEW_SPIKE = 500;

function heatOf(o) {
  const c = Math.max(0, Number(o?.comments) || 0);
  const v = Math.max(0, Number(o?.votes) || 0);
  const w = Math.max(0, Number(o?.views) || 0);
  return 1.0 * Math.log1p(c) + 0.6 * Math.log1p(v) + 0.25 * Math.log1p(w);
}

/** 같은 값 묶음은 중간 순위로 처리하는 백분위(0~100) — N이 1이하면 50 */
function percentileRanks(values) {
  const n = values.length;
  const out = new Array(n).fill(50);
  if (n <= 1) return out;
  const sorted = [...values].sort((a, b) => a - b);
  const lowerBound = (x) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < x) lo = mid + 1; else hi = mid; } return lo; };
  const upperBound = (x) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= x) lo = mid + 1; else hi = mid; } return lo; };
  for (let i = 0; i < n; i++) {
    const less = lowerBound(values[i]);
    const equal = upperBound(values[i]) - less;
    out[i] = ((less + equal / 2) / n) * 100;
  }
  return out;
}

/** 작성 시각(ms) 기준 나이(시간) — 시각을 못 읽으면 null */
function itemAgeHours(it, nowMs = Date.now()) {
  const t = parseDisplayTimeMs(it?.time);
  if (t == null) return null;
  return Math.max(0, (nowMs - t) / 3600000);
}

/** 커뮤니티 연속 2개까지 · 구간별 커뮤당 상한(capAt(pos)) 그리디 재배열.
 *  상한·연속 규칙을 지키며 넣을 수 있는 후보가 없으면 거기서 멈춘다(도배 방지).
 *  단일 커뮤니티 필터에서는 공정 규칙 없이 그대로 둔다. */
function fairInterleave(ordered, capAt) {
  const siteSet = new Set(ordered.map((it) => it.site));
  if (siteSet.size <= 1) return ordered;
  const out = [];
  const used = new Map();
  const pool = ordered.slice();
  while (pool.length) {
    const pos = out.length + 1;
    const cap = capAt(pos);
    let idx = -1;
    for (let k = 0; k < pool.length; k++) {
      const it = pool[k];
      if ((used.get(it.site) || 0) >= cap) continue;
      const n = out.length;
      if (n >= 2 && out[n - 1].site === it.site && out[n - 2].site === it.site) continue;
      idx = k;
      break;
    }
    if (idx < 0) break;
    const it = pool.splice(idx, 1)[0];
    out.push(it);
    used.set(it.site, (used.get(it.site) || 0) + 1);
  }
  return out;
}

/** 인기순 상한: 1~10위 커뮤당 2개 · 11~20위 3개 · 21~30위 4개 */
const popularCapAt = (pos) => (pos <= 10 ? 2 : pos <= 20 ? 3 : pos <= 30 ? 4 : Infinity);
/** 최신순 상한: 1~20위 커뮤당 3개 · 21~50위 5개 */
const latestCapAt = (pos) => (pos <= 20 ? 3 : pos <= 50 ? 5 : Infinity);
/** 급상승 상한: 1~20위 커뮤당 3개 */
const risingCapAt = (pos) => (pos <= 20 ? 3 : Infinity);
/** v5.0 — 내 취향 3~5곳 전용 완화 상한: 고른 곳이 3~5곳뿐이라 기본 상한(2개)에서는 금방 멈춘다.
 *  한 곳이 도배되지 않도록 연속 2개 규칙은 그대로 두고, 구간 상한만 pos/(곳수-1) 이상으로 넓혀
 *  상한 때문에 목록이 중간에 끊기지 않게 한다. */
function tasteCaps(k) {
  const capAt = (minCap) => (pos) => Math.max(minCap, Math.ceil(pos / Math.max(1, k - 1)));
  return { popular: capAt(3), rising: capAt(3), latest: capAt(3) };
}

/** 인기순 — 공정 공식 점수로 정렬 후 구간별 커뮤 상한·연속 제한 */
function rankPopularList(items, tab, capAt = popularCapAt) {
  if (items.length <= 1) return items;
  const nowMs = Date.now();
  /* 제외: 나이 48시간↑ & 화력 0(방치).
     v4.8.1 — 핫딜 글을 '댓글 0'이라는 이유로 핫딜 탭 밖(전체 탭)에서 빼지 않는다.
     뽐뿌 RSS 는 대부분 댓글 0인 새 핫딜이라 이 규칙 때문에 전체 탭에 1건만 보이던 버그(25건 중 23건 누락)를 수정. */
  const pool = [];
  const origIdx = [];
  items.forEach((it, i) => {
    const ageH = itemAgeHours(it, nowMs);
    if (ageH != null && ageH >= 48 && heatOf(it) === 0) return;
    pool.push(it);
    origIdx.push(i);
  });
  if (!pool.length) return items;
  const heats = pool.map((it) => heatOf(it));
  const globalP = percentileRanks(heats);
  const bySite = new Map();
  pool.forEach((it, i) => { if (!bySite.has(it.site)) bySite.set(it.site, []); bySite.get(it.site).push(i); });
  const localP = new Array(pool.length).fill(50);
  const prevLocalP = new Array(pool.length).fill(50);
  const prevHeats = pool.map((it, i) => (it.prev ? heatOf(it.prev) : heats[i]));
  for (const idxs of bySite.values()) {
    const lp = percentileRanks(idxs.map((i) => heats[i]));
    const pp = percentileRanks(idxs.map((i) => prevHeats[i]));
    idxs.forEach((i, k) => { localP[i] = lp[k]; prevLocalP[i] = pp[k]; });
  }
  const scored = pool.map((it, i) => {
    const ageH = itemAgeHours(it, nowMs);
    const decay = ageH == null ? 0.85 : Math.max(0.15, Math.pow(0.5, ageH / 18));
    const cross = it.crossHot && it.crossHot.count >= 2 ? POPULAR_CROSS_BOOST : 1;
    const d = it.delta;
    const grew = d ? ((d.comments || 0) + (d.votes || 0) + (d.views || 0)) > 0 : false;
    const rise = grew && localP[i] - prevLocalP[i] >= 20 ? POPULAR_RISE_BOOST : 1;
    const S = (0.45 * localP[i] + 0.55 * globalP[i]) * decay * cross * rise;
    return { it, i: origIdx[i], S };
  }).sort((a, b) => b.S - a.S || a.i - b.i).map((x) => x.it);
  return fairInterleave(scored, capAt);
}

/** 급상승 — 직전 회차 대비 반응이 빨라진 글 (ΔH 최소컷 · 어뷰징 제외 · 핫딜 제외) */
function rankRisingList(items, capAt = risingCapAt) {
  const feedUpdated = Date.parse(state.feed?.meta?.updatedAt || '');
  const scored = [];
  items.forEach((it, i) => {
    if (isHotdeal(it)) return; // 오늘의탑 group=hotdeal(뽐뿌) → 급상승 제외
    const d = it.delta;
    if (!d) return;
    if (Number.isFinite(feedUpdated)) {
      const c = Date.parse(it.collectedAt || '');
      if (Number.isFinite(c) && feedUpdated - c > 45 * 60000) return; // 45분 넘은 소스(이번 회차 미갱신)
    }
    const rawC = Math.max(0, Number(d.comments) || 0);
    const rawV = Math.max(0, Number(d.votes) || 0);
    const rawW = Math.max(0, Number(d.views) || 0);
    if (rawC + rawV + rawW <= 0) return; // 직전 회차 대비 변화 없음
    if (rawW >= RISING_VIEW_SPIKE && rawC + rawV === 0) return; // 조회만 폭주
    if (rawC >= 50 && rawV === 0) return; // 댓글만 폭주
    const minutes = Number(d.minutes) || 0;
    const scale = minutes > 30 ? 30 / minutes : 1; // 한 회차 건너뛴 소스 보정
    const dc = rawC * scale, dv = rawV * scale, dw = rawW * scale;
    const dH = heatOf({ comments: dc, votes: dv, views: dw });
    const minDH = RISING_SMALL_SITES.has(it.site) ? RISING_MIN_DH_SMALL : RISING_MIN_DH;
    if (dH < minDH) return;
    const prevHeat = it.prev ? heatOf(it.prev) : 0;
    const r = dH / (prevHeat + 10);
    const cross = it.crossHot && it.crossHot.count >= 2 ? RISING_CROSS_BOOST : 1;
    const S = dH * (1 + 0.5 * Math.min(1, r)) * cross;
    scored.push({ it, i, S });
  });
  scored.sort((a, b) => b.S - a.S || a.i - b.i);
  return fairInterleave(scored.map((x) => x.it), capAt);
}

/** 최신순 — 순수 작성시각 desc. time:null 은 firstSeen 대입(같은 시각 묶음에선 뒤로), 새 글 점 ● 은 표시만 */
function sortLatestList(items, capAt = latestCapAt) {
  if (items.length <= 1) return items;
  const keyed = items.map((it, i) => {
    const real = parseDisplayTimeMs(it.time);
    const fs = Date.parse(it.firstSeen || it.collectedAt || '');
    const t = real != null ? real : (Number.isFinite(fs) ? fs : null);
    return { it, i, t, guessed: real == null ? 1 : 0 };
  });
  keyed.sort((a, b) => {
    if (a.t == null && b.t == null) return a.i - b.i;
    if (a.t == null) return 1;
    if (b.t == null) return -1;
    if (a.t !== b.t) return b.t - a.t;
    if (a.guessed !== b.guessed) return a.guessed - b.guessed;
    return a.i - b.i;
  });
  return fairInterleave(keyed.map((k) => k.it), capAt);
}

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

/* ─────────────────────────── 데이터 ─────────────────────────── */

/* v4.2.1 — '지금 화제' 교차 키워드로 쓰면 안 되는 일반어 (collector/crosshot.mjs CROSS_STOPWORDS 와 동일)
   v4.4 — 아니라·자신의·논란중인·있는거·나홀로 + 조사·관형어(같은·이런·그런·어떤·그냥·진짜·너무·정말·완전·아직·지금) + 이렇게·올라온·거리로·이브에 추가 */
const CROSS_HOT_STOPWORDS = new Set([
  '남을', '내가', '모든', '아니라', '자신의', '논란중인', '있는거', '나홀로',
  '같은', '이런', '그런', '어떤', '그냥', '진짜', '너무', '정말', '완전', '아직', '지금', '이렇게', '올라온', '거리로', '이브에', '하나만', '낚시하', '크리스마스때',
  /* v4.5.4 — 일반어(가장·현재) · 사건 의혹(명예회장) · 갈등(지역인재) */
  '가장', '현재', '명예회장', '지역인재',
  /* v4.5.6 — 라이브 '지금 화제'에 잡힌 일반어(많이·때문에·좋아요·시즌·정신이) */
  '많이', '때문에', '좋아요', '시즌', '정신이',
  /* v4.7 — '지금 화제' 노이즈 청소(최근·생각보다·검토·반드시·분들·여성 + 일반어) — collector/crosshot.mjs 와 같은 목록 */
  '최근', '생각보다', '검토', '반드시', '분들', '여성',
  '다들', '그렇게', '보면', '계속', '받은', '생각하', '여러분', '최고의', '올해',
  '갑자기', '바뀐', '누가', '직접', '받아', '혼자', '집에',
]);

/** 이미 받아 둔 feed.json·캐시에 옛 불용어 crossHot 이 남아 있어도 화면에는 내보내지 않는다 */
function stripStopwordCrossHot(items) {
  let changed = false;
  const clean = items.map((it) => {
    const kw = it?.crossHot?.keyword;
    if (!kw || !CROSS_HOT_STOPWORDS.has(String(kw).trim())) return it;
    changed = true;
    const { crossHot: _drop, ...rest } = it;
    return rest;
  });
  return changed ? clean : items;
}

function readCache() {
  const data = storageGet(FEED_CACHE_KEY, null);
  if (!data || !Array.isArray(data.items)) return null;
  const items = decorateFeedItems(stripStopwordCrossHot(data.items.filter((it) => it && it.id && !it.sample)));
  if (!items.length) return null;
  return { ...data, items };
}

function writeCache(data) {
  storageSet(FEED_CACHE_KEY, data);
}

function persistSeen() {
  storageSet(SEEN_KEY, [...state.seenIds].slice(-SEEN_MAX));
}

/** 새 피드를 반영하고, 마지막 확인 시점 대비 새 글 id를 모읍니다. */
function applyFeed(data, stale) {
  state.feed = data;
  state.usingStale = !!stale;
  const ids = data.items.map((it) => it.id);
  const idSet = new Set(ids);
  /* v4.9.1 — 지금 피드에 없는 새 글 id 는 pill 에서 제거 (캐시 스냅샷·원격 피드가 번갈아 바뀌며 누적되던 2,215건 같은 오탐 방지) */
  if (state.newIds.size) for (const id of [...state.newIds]) if (!idSet.has(id)) state.newIds.delete(id);
  if (!state.seenInitialized) {
    state.seenIds = new Set(ids);
    state.seenInitialized = true;
    persistSeen();
    return;
  }
  /* v4.9.1 — 옛 저장본은 seen 을 500개로 잘라 저장해 피드(1,500+)의 나머지가 매번 '새 글'로 세어졌다.
     첫 신선 로드에서 현재 피드 전체를 이미 본 기준으로 재설정해 999+ 오탐을 없앤다. */
  if (state.seenLegacyTruncated) {
    if (stale) return;
    state.seenIds = new Set(ids);
    state.seenLegacyTruncated = false;
    persistSeen();
    return;
  }
  for (const id of ids) {
    if (!state.seenIds.has(id)) state.newIds.add(id);
  }
}

/* ───────── 피드 주소 (v4.5.7 — feed 브랜치 raw 라이브 + main raw 비교 + 로컬 폴백) ─────────
   자동 수집 커밋은 전용 feed 브랜치에만 쌓이고 그 브랜치는 Vercel 자동 배포가 꺼져 있다(app/vercel.json git.deploymentEnabled.feed=false).
   배포본(Vercel)은 feed 브랜치 raw 와 main 브랜치 raw 를 함께 받아 meta.updatedAt 이 더 최신인 쪽을 쓴다
   (갤럭시북 수집기가 아직 main 에 푸시하는 동안에도 옛 쪽으로 굳지 않게).
   로컬 개발(localhost · file:) · 네이티브 앱(ot-app) · 오프라인 · 원격 실패/타임아웃이면 ./data/feed.json 폴백. */
const FEED_URL_REMOTE_FEED = 'https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json';
const FEED_URL_REMOTE_MAIN = 'https://raw.githubusercontent.com/seongjoocho/oneultop/main/app/data/feed.json';
const FEED_REMOTE_TIMEOUT_MS = 3000;

function isLocalDev() {
  if (location.protocol === 'file:') return true;
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

// 네이티브 앱(Capacitor)은 mobile/src/native.js 가 fetch('./data/feed.json') 를 가로채 siteUrl 원격 피드로 바꾼다 — 기존 경로 그대로 둔다
function isNativeApp() {
  return document.documentElement.classList.contains('ot-app');
}

// 피드가 갱신된 시각(ms) — feed raw 와 main raw 중 더 최신을 고르는 기준
function feedTimeMs(data) {
  const t = Date.parse(data?.meta?.updatedAt || '');
  return Number.isFinite(t) ? t : 0;
}

async function fetchFeedJson(url, timeoutMs = 0) {
  const ctrl = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const res = await fetch(url, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeedData() {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isLocalDev() && !isNativeApp() && !offline) {
    const t = Date.now();
    const settled = await Promise.allSettled([
      fetchFeedJson(`${FEED_URL_REMOTE_FEED}?t=${t}`, FEED_REMOTE_TIMEOUT_MS),
      fetchFeedJson(`${FEED_URL_REMOTE_MAIN}?t=${t}`, FEED_REMOTE_TIMEOUT_MS),
    ]);
    const ok = settled
      .map((r, i) => (r.status === 'fulfilled' && r.value && Array.isArray(r.value.items) && r.value.items.length
        ? { data: r.value, branch: i === 0 ? 'feed' : 'main' } : null))
      .filter(Boolean);
    if (ok.length) {
      ok.sort((a, b) => feedTimeMs(b.data) - feedTimeMs(a.data));   // 최신 피드 우선 (같으면 feed)
      document.documentElement.dataset.feedBranch = ok[0].branch;
      return ok[0];
    }
  }
  const data = await fetchFeedJson(`${FEED_URL_LOCAL}?t=${Date.now()}`);
  document.documentElement.dataset.feedBranch = 'local';
  return { data, branch: 'local' };
}

/* v4.6.4 — 콜드스타트 선렌더: 앱 캐시/번들(native 스냅샷) → 웹 캐시 → 로컬 번들 순으로 즉시 돌려준다 */
function cleanFeedData(data) {
  if (!data || !Array.isArray(data.items)) return null;
  const items = decorateFeedItems(stripStopwordCrossHot(data.items.filter((it) => it && it.id && !it.sample)));
  return items.length ? { ...data, items } : null;
}
async function preloadFeedSnapshot() {
  if (typeof window.__appFeedSnapshot === 'function') {
    try { const snap = cleanFeedData(await window.__appFeedSnapshot()); if (snap) return snap; } catch { /* 무시 */ }
    return null;   // 앱에서 로컬 경로는 native fetch 가로채기로 원격을 기다리므로 스냅샷이 없으면 바로 원격으로
  }
  if (isNativeApp()) return null;
  const cached = readCache();
  if (cached) return cached;
  try { return cleanFeedData(await fetchFeedJson(`${FEED_URL_LOCAL}?t=${Date.now()}`)); } catch { return null; }
}

async function loadFeed() {
  if (state.loading) return { ok: false, busy: true };
  state.loading = true;
  try {
    const { data } = await fetchFeedData();
    if (!data || !Array.isArray(data.items)) throw new Error('feed.json 형식 오류');
    // 샘플/목업 항목은 출시 화면에 절대 노출하지 않는다
    const items = decorateFeedItems(stripStopwordCrossHot(data.items.filter((it) => it && it.id && !it.sample)));
    if (!items.length) throw new Error('표시할 수 있는 글이 없습니다');
    const clean = { ...data, items };
    applyFeed(clean, false);
    writeCache(clean);
    state.lastFetchAt = Date.now();
    return { ok: true };
  } catch (err) {
    console.warn('[오늘의탑] 피드 로드 실패', err);
    // 실제 수집 실패 시: 마지막 정상 목록 유지 + 조용한 '이전 목록 표시 중' 배지
    if (state.feed) {
      state.usingStale = true;
      return { ok: false, kept: true };
    }
    const cached = readCache();
    if (cached) {
      applyFeed(cached, true);
      return { ok: false, kept: true, cached: true };
    }
    return { ok: false, kept: false };
  } finally {
    state.loading = false;
  }
}

function siteList() {
  const sites = state.feed?.meta?.sites;
  if (!Array.isArray(sites) || !sites.length) return DEFAULT_SITES;
  /* v4.5 — 피드 meta.sites 에 아직 없는 신규 커뮤니티(와이고수 · v4.5.9 블라인드·이토랜드 · v4.6.0 쿨엔조이·다모앙·어미새·퀘이사존·오늘의유머 · v4.6.2 긱뉴스·OKKY · v4.6.6 리멤버 · v4.8.4 아카라이브·딜바다 · v4.8.5 디시인사이드)도 라인업에 맞춰 보완 */
  const have = new Set(sites.map((s) => s && s.id));
  const missing = DEFAULT_SITES.filter((s) => !have.has(s.id));
  return missing.length ? [...sites, ...missing] : sites;
}

function enabledSiteIds() {
  const all = siteList().map((s) => s.id);
  if (!Array.isArray(state.enabled) || !state.enabled.length) return all;
  const set = new Set(state.enabled);
  const filtered = all.filter((id) => set.has(id));
  return filtered.length ? filtered : all;
}

function persistPrefs() {
  storageSet(PREFS_KEY, {
    hideSensitive: state.hideSensitive,
    sites: state.enabled ? enabledSiteIds() : null,
    taste: Array.isArray(state.taste) && state.taste.length ? state.taste : null,
  });
}

function isSensitive(it) {
  if (!it) return false;
  if (it.sensitive === true) return true;      // 수집기가 분류한 정치·민감·사고 플래그 (클리앙·보배드림 등)
  if (it.category === '정치') return true;
  return SENSITIVE_RE.test(it.title || '');
}

/* v3.5 — 핫딜 판정 엄격화: 전용 핫딜 소스(뽐뿌)는 무조건,
   그 외 커뮤니티는 분류(category)가 핫딜·지름·할인정보·쇼핑일 때만 (제목 단어 매칭 폐지) */
function isHotdeal(it) {
  if (!it) return false;
  if (it.hotdeal === true || HOTDEAL_SITE_IDS.includes(it.site)) return true;
  return HOTDEAL_CAT_RE.test(String(it.category || ''));
}

/* v4.4 — 웃긴글 탭 핫딜 혼입 제거: 제목에 가격([94,000원])·쇼핑몰 이름(쿠팡·지마켓 …)이 독립 낱말로 있는 글도 핫딜로 본다 */
const HOTDEAL_TITLE_RE = /\[\s*[\d,]{3,}\s*원\s*\]|(?:^|[^\p{L}\p{N}])(?:쿠팡|지마켓|롯데온|11번가|알리|티몬|위메프|옥션|ssg)(?![\p{L}\p{N}])/iu;

function isHotdealTitle(it) {
  return HOTDEAL_TITLE_RE.test(String(it?.title || ''));
}

function tabMatch(it, tab) {
  if (tab === 'all') return true;
  if (tab === 'humor') return !isHotdeal(it) && it.hotdeal !== true && !isHotdealTitle(it);
  if (tab === 'hotdeal') return isHotdeal(it);
  if (tab === 'saved') return true;
  return true;
}

/**
 * 전체 TOP 순서: 사이트별 1위 → 2위 → 3위 … 라운드로빈 인터리브
 */
function orderItems(items) {
  const siteIds = siteList().map((s) => s.id);
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.site)) groups.set(it.site, []);
    groups.get(it.site).push(it);
  }
  for (const g of groups.values()) g.sort((a, b) => (a.rank || 0) - (b.rank || 0));

  const orderedSites = [...siteIds.filter((id) => groups.has(id)), ...[...groups.keys()].filter((id) => !siteIds.includes(id))];
  const out = [];
  const max = Math.max(0, ...[...groups.values()].map((g) => g.length));
  for (let i = 0; i < max; i++) {
    for (const id of orderedSites) {
      const g = groups.get(id);
      if (g[i]) out.push(g[i]);
    }
  }
  return out;
}

function findItem(id) {
  if (state.saved.has(id)) return state.saved.get(id).item;
  return (state.feed?.items || []).find((it) => it.id === id) || null;
}

/* ─────────────────────────── 렌더 ─────────────────────────── */

/** v4.8 — 필터 시트용 글 묶음. 반대쪽 필터를 반영해(AND) 고르면 보게 될 글을 항목별로 모은다.
 *  · themes: 지금 커뮤니티(state.site) 안의 주제별 글 — 주제를 바꾸면 화제 키워드가 풀리므로 state.topic 은 반영하지 않는다
 *  · sites : 지금 주제(state.theme)·화제 키워드(state.topic) 안의 커뮤니티별 글
 *  핫딜 항목은 주제 분류 제외라 themes 합계가 '전체'보다 작을 수 있다. */
function filterGroups() {
  const themes = new Map([['all', []]]);
  const sites = new Map([['all', []]]);
  if (!state.feed || state.tab === 'saved') return { themes, sites };
  const add = (map, id, it) => { if (!map.has(id)) map.set(id, []); map.get(id).push(it); };
  const enabled = new Set(enabledSiteIds());
  for (const it of orderItems(state.feed.items || [])) {
    if (!enabled.has(it.site) || !tabMatch(it, state.tab)) continue;
    if (state.hiddenIds.has(it.id)) continue;
    if (state.muteKeywords.length && titleHasKeyword(it.title, state.muteKeywords)) continue;
    if (state.hideSensitive && isSensitive(it)) continue;
    const tid = topicOf(it);
    if (state.site === 'all' || it.site === state.site) {
      add(themes, 'all', it);
      if (tid) add(themes, tid, it);
    }
    if ((state.theme === 'all' || tid === state.theme) && (!state.topic || topicMatch(it, state.topic))) {
      add(sites, 'all', it);
      add(sites, it.site, it);
    }
  }
  return { themes, sites };
}

/** 시트에 적는 건수 — 정렬이 일부 글(방치 글 등)을 빼므로 목록과 같은 정렬을 거친 수를 쓴다 */
const shownCountOf = (map, id) => (map.has(id) ? sortFeedList(map.get(id)).length : 0);

const themeName = () => TOPIC_MAP[state.theme]?.label || '전체';
const siteName = () => siteList().find((s) => s.id === state.site)?.name || '전체';
const FILTER_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

/** v4.8 — 상단 [주제][커뮤니티] 버튼 + 목록 위 활성 pill */
function renderFilters() {
  const themeOn = state.theme !== 'all';
  const siteOn = state.site !== 'all';
  const paint = (slot, btn, text, clear, label, name, on) => {
    slot.classList.toggle('is-on', on);
    text.textContent = `${label}: ${name}`;
    btn.title = `${label}: ${name}`;
    clear.hidden = !on;
    clear.setAttribute('aria-label', `${label} ${name} 해제`);
  };
  paint(el.themeSlot, el.themeBtn, el.themeBtnText, el.themeClear, '주제', themeName(), themeOn);
  paint(el.siteSlot, el.siteBtn, el.siteBtnText, el.siteClear, '커뮤니티', siteName(), siteOn);

  const show = state.tab !== 'saved' && (themeOn || siteOn);
  el.activeFilters.hidden = !show;
  const pill = (kind, name) => `<button class="filter-pill" type="button" data-filter-clear="${kind}" aria-label="${esc(name)} 해제"><span>${esc(name)}</span>${FILTER_X}</button>`;
  el.activeFilters.innerHTML = !show ? '' : [
    themeOn ? pill('theme', themeName()) : '',
    siteOn ? pill('site', siteName()) : '',
    themeOn && siteOn ? '<button class="filter-reset" type="button" data-filter-reset>모두 해제</button>' : '',
  ].join('');
}

function cardHTML(item, rank, saved, staggerIdx = -1) {
  const sites = siteList();
  const siteMeta = sites.find((s) => s.id === item.site);
  const short = item.short || siteMeta?.short || item.siteName || item.site;
  const isHero = rank === 1;
  const hot = (item.comments ?? 0) >= HOT_COMMENTS || (item.views ?? 0) >= HOT_VIEWS;
  /* v3.2 — 관심 키워드 강조 · 읽은 글 흐림 */
  const kwHit = titleHasKeyword(item.title, state.hlKeywords);
  const isRead = state.readSet.has(item.id);
  const titleHTML = kwHit ? highlightTitleHTML(item.title, state.hlKeywords) : esc(item.title);
  /* v3.4 — 이전 열람 시각 이후 새 글 · 3시간 넘은 소스 */
  const isNew = isNewItem(item);
  /* v4.3 — 마지막 새로고침에서 새로 들어온 글: 왼쪽 파란 점 ● */
  const isFresh = state.refreshNewIds.has(item.id);
  const freshDot = isFresh ? '<i class="fresh-dot" aria-hidden="true"></i>' : '';
  /* v4.5.5 — 정상 쿨다운으로 유지 중인 글은 '이전' 메타를 붙이지 않는다 */
  const oldSource = (item.stale === true && !isHealthyCooldown(siteStatus(item.site))) || isOldSite(item.site);
  const cross = item.crossHot && item.crossHot.count >= 2 ? item.crossHot : null;

  /* v4.0 — 메타 한 줄: 에펨 · 3시간 전 · 댓글 244 · 조회 1.5만 (12.5px --sub tabular-nums)
     v4.4 — 작성 시간은 단일 형식(방금 / N분 전 / N시간 전 / N일 전 / MM-DD), 시각이 없으면 통째로 생략(빈 가운뎃점 없음) */
  const parts = [`<span class="meta-site">${esc(short)}</span>`];
  if (item.category === '인기') parts.push('<span>인기</span>');
  else if (item.category && item.category !== '핫딜') parts.push(`<span>${esc(item.category)}</span>`);
  const timeLabel = normalizeDisplayTime(item.time) || timeFallbackLabel(item);
  if (timeLabel) parts.push(`<span>${esc(timeLabel)}</span>`);
  if (item.comments != null) parts.push(`<span class="meta-num${hot ? ' is-hot' : ''}" title="댓글">댓글 ${fmt(item.comments)}</span>`);
  /* v4.5.1 — 조회 0 은 표기 생략 (댓글 0 숨김과 같은 원칙) */
  if (item.views != null && Number(item.views) > 0) parts.push(`<span class="meta-num${hot ? ' is-hot' : ''}" title="조회">조회 ${fmtCompact(item.views)}</span>`);
  if (item.comments == null && item.views == null && item.votes != null) parts.push(`<span class="meta-num">추천 ${fmt(item.votes)}</span>`);
  /* v4.5 — 급상승 탭: 직전 수집 대비 증가폭 (▲ +N = Δ댓글+Δ추천, 없으면 Δ조회) */
  if (state.sortMode === 'rising' && item.delta) {
    const dN = Math.max(0, Number(item.delta.comments) || 0) + Math.max(0, Number(item.delta.votes) || 0);
    const dW = Math.max(0, Number(item.delta.views) || 0);
    const riseN = dN > 0 ? dN : dW;
    if (riseN > 0) parts.push(`<span class="meta-rise" title="직전 수집 대비 증가">▲ +${fmt(riseN)}</span>`);
  }
  if (cross) {
    const names = (cross.sites || []).map((id) => { const m = sites.find((s) => s.id === id); return m?.short || m?.name || id; });
    const tip = `${names.join(' · ')} ${cross.count}곳에서 함께 화제인 키워드: ${cross.keyword}`;
    parts.push(`<span class="meta-cross" title="${esc(tip)}">⚡ ${esc(cross.count)}곳 화제</span>`);
  }
  if (oldSource) parts.push('<span class="meta-old" title="3시간 이상 지난 소스 데이터">이전</span>');
  /* v4.5.1 — 메타 줄바꿈 시 가운뎃점이 다음 줄 맨 앞에 오지 않도록 점을 앞 항목 span 안쪽 끝에 넣는다
     v5.0 — 읽은 글은 첫 로드부터 메타 맨 앞에 '읽음' 배지를 보여 준다 (paintReadCard 의 클릭 직후 배지와 같은 모양) */
  const metaParts = isRead ? ['<span class="read-tag" title="읽은 글">읽음</span>', ...parts] : parts;
  const metaHTML = metaParts.map((p, i) => (i < metaParts.length - 1 ? p.replace(/<\/span>$/, '<i class="dot" aria-hidden="true">·</i></span>') : p)).join(' ');
  const newTag = isNew ? '<span class="new-chip" title="이전에 본 뒤 새로 올라온 글">NEW</span>' : '';

  /* v4.0 — 액션은 ⋮ 1개만 (공유 · 저장 · 이 글 숨기기 · 신고하기는 액션 시트 안에 보존)
     v5.0 — 항목 옆 공유 버튼 1개 추가(1초 바이럴 공유: 순위 + 제목 + 웹 링크) + ⋮ 더보기 */
  const actions = `<div class="card-actions">
      <button class="act-btn share-btn" type="button" data-action="share" aria-label="공유" title="공유">${ICON.share}</button>
      <button class="act-btn more-btn${state.menuId === item.id ? ' is-open' : ''}" type="button" data-action="menu" aria-label="더보기" aria-haspopup="dialog" aria-expanded="${state.menuId === item.id}" title="더보기">${ICON.more}</button>
    </div>`;

  /* v3.3 — 첫 화면 카드 스태거 페이드 업 (index 0~9만) */
  const staggerCls = staggerIdx >= 0 ? ' stagger-in' : '';
  const staggerStyle = staggerIdx >= 0 ? ` style="--stagger-i:${staggerIdx}"` : '';
  const hit = `<a class="card-hit" href="${esc(cleanUrl(item.url) || '#')}" target="_blank" rel="noopener noreferrer" data-action="open" aria-label="${esc(item.title)} 원문 열기"></a>`;
  const stateCls = `${saved ? ' is-saved' : ''}${kwHit ? ' has-kw' : ''}${isRead ? ' is-read' : ''}${staggerCls}`;
  /* 1위 — 은은한 틴트 첫 행 (라이트 #ECEFF5 · 다크 #161A24 · 라운드 14px) */
  if (isHero) {
    return `<article class="card hero${stateCls}" data-id="${esc(item.id)}"${staggerStyle}>
    ${hit}
    <div class="hero-top">
      <div class="hero-top-left">
        ${freshDot}
        <span class="hero-live"><i class="live-pip" aria-hidden="true"></i>지금 1위</span>
        ${newTag}
      </div>
      ${actions}
    </div>
    <h2 class="card-title">${titleHTML}</h2>
    <div class="card-meta">${metaHTML}</div>
  </article>`;
  }

  /* 2위 이하 — 무테두리 행 · 순위 숫자(1~3위 --accent) + 제목 + 메타 한 줄 */
  let rankCol = '';
  if (rank != null) {
    const rCls = rank <= 3 ? ' r-top' : '';
    rankCol = `<div class="rank-col"><span class="rank${rCls}" aria-label="${rank}위">${rank}</span></div>`;
  }
  const noRank = rank == null ? ' no-rank' : '';
  return `<article class="card${noRank}${stateCls}" data-id="${esc(item.id)}"${staggerStyle}>
    ${hit}
    ${freshDot}
    ${rankCol}
    <div class="card-body">
      <h2 class="card-title">${titleHTML}</h2>
      <div class="card-meta">${metaHTML}</div>
    </div>
    ${actions}
  </article>`;
}

function adNativeHTML() {
  return `<div class="ad-native" data-ad-slot="native-feed" role="complementary" aria-label="광고">
    <span class="ad-label">광고</span>
  </div>`;
}

const NOTICE_HTML = `<footer class="notice">
    <p class="notice-line">제목·원문 링크만 제공 · 출처/제외 요청: <a class="notice-mail" href="mailto:seongjooc@gmail.com">seongjooc@gmail.com</a></p>
    <p class="notice-sub">저작권은 각 원작자와 커뮤니티에 있습니다.</p>
  </footer>`;

/** v5.0 — 신뢰 표시 한 줄: 출처(커뮤니티 수) · 업데이트 시각 (formatTimeAgo 단일 형식) */
function trustLineHTML() {
  const n = siteList().length;
  const t = Date.parse(state.feed?.meta?.updatedAt || '');
  const when = Number.isFinite(t) ? `${formatTimeAgo(t)} 업데이트` : '업데이트 시각 없음';
  return `<div class="trust-line" role="note" aria-label="출처 ${n}곳 · ${esc(when)}">
    <span class="trust-ico" aria-hidden="true">${ICON.check}</span>
    <span class="trust-src">출처 ${n}곳</span>
    <i class="dot" aria-hidden="true">·</i>
    <span id="trustTime">${esc(when)}</span>
  </div>`;
}

/** v5.0 — 웹(브라우저) 하단 '앱으로 매일 받기' 버튼 1개 (Capacitor 네이티브 앱 html.ot-app 에서는 숨김) */
function appCtaHTML() {
  if (isNativeApp()) return '';
  return `<a class="app-cta" href="${APP_STORE_URL}" target="_blank" rel="noopener" data-app-cta aria-label="앱으로 매일 받기 — App Store에서 오늘의탑 받기">
    <span class="app-cta-ico" aria-hidden="true">${ICON.download}</span>
    <span class="app-cta-text">앱으로 매일 받기</span>
    <span class="app-cta-sub">App Store</span>
  </a>`;
}

/** 피드 공통 꼬리: 웹 앱 받기 버튼(웹 전용) + 안내 */
function feedFootHTML() {
  return `${appCtaHTML()}${NOTICE_HTML}`;
}

/** v5.0 — 내 취향 3~5곳을 우선 보여 줄 조건 (홈 기본 목록: 탭 필터·주제·키워드 필터 없음) */
function tasteActive() {
  return state.tab !== 'saved'
    && Array.isArray(state.taste) && state.taste.length >= TASTE_MIN
    && state.site === 'all' && state.theme === 'all' && !state.topic && !state.kwNewOnly;
}

/** v5.0 — 내 취향 글 뒤에 붙는 '다른 커뮤니티 N곳' 접기/더 보기 안내 */
function tasteRestHTML(info, collapsed) {
  const names = info.restSiteIds.map((id) => siteList().find((s) => s.id === id)?.short || id);
  const preview = names.slice(0, 4).join(' · ') + (names.length > 4 ? ` 외 ${names.length - 4}곳` : '');
  if (collapsed) {
    return `<div class="taste-rest" data-taste-rest>
      <div class="taste-rest-text"><strong>다른 커뮤니티 ${info.restSiteIds.length}곳 · ${fmt(info.restCount)}건</strong><span>${esc(preview)}</span></div>
      <button class="taste-more" type="button" data-taste-more aria-expanded="false">더 보기</button>
    </div>`;
  }
  return `<div class="taste-rest-head" data-taste-rest>
    <span class="taste-rest-label">다른 커뮤니티 ${info.restSiteIds.length}곳</span>
    <button class="taste-collapse" type="button" data-taste-collapse aria-expanded="true">접기</button>
  </div>`;
}

/** v3.2.1 — '지금 화제' 칩 줄: 칩을 탭하면 해당 키워드 글만 모아 보는 필터 (교차 키워드가 없으면 빈 문자열)
 *  v3.4 — 기본은 1줄(가로 스크롤 없이 overflow hidden + 우측 '전체 N개 ⌄' 버튼),
 *         버튼을 누르면 flex-wrap 으로 모든 칩을 2~3줄에 펼쳐 보여 주고 '접기 ⌃' 로 바뀐다. */
function trendRowHTML(items, activeTopic) {
  const map = new Map();
  for (const it of items) {
    /* v4.4 — 지금 화제 칩은 반드시 정치·민감·욕설 필터를 통과한 글에서만 뽑는다 (이미 trendBase지만 한 겹 더 확인) */
    if (state.hideSensitive && isSensitive(it)) continue;
    const c = it && it.crossHot;
    if (!c || c.count < 2 || !c.keyword) continue;
    const kw = String(c.keyword).trim();
    if (CROSS_HOT_STOPWORDS.has(kw)) continue;
    /* 교차 화제 키워드 자체가 정치인·시국·민감 낱말이면 칩으로 노출하지 않는다 */
    if (state.hideSensitive && SENSITIVE_RE.test(kw)) continue;
    const e = map.get(kw) || { keyword: kw, count: c.count, posts: 0 };
    e.posts += 1;
    if (c.count > e.count) e.count = c.count;
    map.set(c.keyword, e);
  }
  const topics = [...map.values()]
    .sort((a, b) => b.count - a.count || b.posts - a.posts || a.keyword.localeCompare(b.keyword))
    .slice(0, 12);
  // 선택한 키워드가 상위 목록 밖이어도 활성 칩은 항상 보여 준다
  if (activeTopic && !topics.some((t) => t.keyword === activeTopic)) {
    const all = state.feed?.items || [];
    const hits = all.filter((it) => topicMatch(it, activeTopic));
    const crossCount = Math.max(0, ...all
      .filter((it) => it.crossHot && it.crossHot.keyword === activeTopic)
      .map((it) => it.crossHot.count || 0));
    topics.unshift({ keyword: activeTopic, count: crossCount, posts: hits.length });
  }
  if (!topics.length && !activeTopic) return '';
  /* v4.7 — 노이즈 청소 뒤 유효 키워드가 2개 미만이면 '지금 화제' 줄 자체를 숨긴다 */
  if (!activeTopic && topics.length < 2) return '';
  /* v3.4 — 필터가 켜진 키워드 칩은 접힌 1줄에서도 항상 맨 앞에 보이게 */
  if (activeTopic) {
    const ai = topics.findIndex((t) => t.keyword === activeTopic);
    if (ai > 0) topics.unshift(...topics.splice(ai, 1));
  }
  const expanded = !!state.trendExpanded;
  const chips = topics.map((t) => {
    const on = activeTopic === t.keyword;
    const em = t.count >= 2 ? `<em>${t.count}곳</em>` : '';
    const tip = `${t.keyword} · ${t.count >= 2 ? `${t.count}곳 화제 · ` : ''}글 ${t.posts}건${on ? ' · 다시 누르면 해제' : ''}`;
    return `<button class="trend-chip${on ? ' is-active' : ''}" type="button" data-topic="${esc(t.keyword)}" aria-pressed="${on}" title="${esc(tip)}"><b>${esc(t.keyword)}</b>${em}</button>`;
  }).join('');
  const clear = activeTopic
    ? `<button class="trend-clear" type="button" data-topic-clear aria-label="화제 키워드 필터 취소" title="전체 목록으로 복귀">취소</button>`
    : '';
  const guide = activeTopic
    ? `<p class="trend-guide"><b>제목 매칭 기준</b> · ‘${esc(activeTopic)}’${josa(activeTopic, '이', '가')} 제목에 있거나 ⚡ 지금 화제로 엮인 글만 모았어요</p>`
    : '';
  const toggle = `<button class="trend-toggle" type="button" data-trend-toggle data-count="${topics.length}" aria-expanded="${expanded}" aria-label="${expanded ? '지금 화제 접기' : `지금 화제 전체 ${topics.length}개 펼치기`}" title="${expanded ? '접기' : '지금 화제 전체 펼쳐 보기'}"><span class="trend-toggle-label">${expanded ? '접기' : `전체 ${topics.length}개`}</span><svg class="trend-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`;
  return `<section class="trend-block${expanded ? ' is-expanded' : ''}" aria-label="지금 화제 주제 필터" data-role="topic-filter">
    <div class="trend-row">
      <span class="trend-label"><i class="trend-bolt" aria-hidden="true">⚡</i>지금 화제</span>
      ${clear}
      <div class="trend-chips">${chips}</div>
      ${toggle}
    </div>
    ${guide}
  </section>`;
}

/** v3.4 — '내 키워드 새 글 N개' 클릭 칩: 관심 키워드와 맞는 새 글이 1건 이상이면 피드 맨 위에 표시 */
function myNewRowHTML(baseItems) {
  const kws = state.hlKeywords;
  if (!kws.length) return '';
  const hits = (baseItems || []).filter((it) => isNewItem(it) && titleHasKeyword(it.title, kws));
  const n = hits.length;
  if (!n && !state.kwNewOnly) return '';
  const on = !!state.kwNewOnly;
  const clear = on ? '<button class="mynew-clear" type="button" data-mynew-clear aria-label="내 키워드 새 글 필터 취소" title="전체 목록으로 복귀">취소</button>' : '';
  const guide = on
    ? `<p class="mynew-guide"><b>관심 키워드 새 글만</b> · ${esc(kws.slice(0, 3).join(', '))}${kws.length > 3 ? ` 외 ${kws.length - 3}개` : ''} 키워드에 걸린 새 글만 모았어요</p>`
    : '';
  return `<section class="mynew-block" aria-label="관심 키워드 새 글">
    <div class="mynew-row">
      <button class="mynew-chip${on ? ' is-active' : ''}" type="button" data-mynew-toggle aria-pressed="${on}" title="관심 키워드와 맞는 새 글만 보기"><span class="mynew-spark" aria-hidden="true">✦</span>내 키워드 새 글 <em>${n}개</em></button>
      ${clear}
    </div>
    ${guide}
  </section>`;
}

/** v3.4 — 접힌 1줄 상태에서 칩이 다 들어가면 '전체 N개' 버튼을 숨긴다 */
function syncTrendToggle() {
  const block = el.feed?.querySelector('.trend-block');
  if (!block) return;
  if (state.trendExpanded) { block.classList.remove('is-fits'); return; }
  const chipsEl = block.querySelector('.trend-chips');
  if (!chipsEl) return;
  const fits = chipsEl.scrollWidth <= chipsEl.clientWidth + 2;
  block.classList.toggle('is-fits', fits);
}

const FILTER_RESET_BTN = '<button class="empty-btn" type="button" data-filter-reset>필터 초기화</button>';

function emptyHTML(tab) {
  if (tab === 'saved') {
    return `<div class="empty">${ICON.emptyBookmark}<strong>저장한 글이 없어요</strong><span>마음에 드는 글을 담아보세요.</span></div>${feedFootHTML()}`;
  }
  if (state.topic) {
    return `<div class="empty">${ICON.emptyFeed}<strong>‘${esc(state.topic)}’에 맞는 글이 없어요</strong><span>필터를 초기화하면 전체 글을 볼 수 있어요.</span>${FILTER_RESET_BTN}</div>${feedFootHTML()}`;
  }
  if (state.theme !== 'all' || state.site !== 'all') {
    const tm = state.theme !== 'all' ? TOPIC_MAP[state.theme] : null;
    const sm = state.site !== 'all' ? siteList().find((s) => s.id === state.site) : null;
    const what = [tm ? tm.label : '', sm ? (sm.name || state.site) : ''].filter(Boolean).join(' · ');
    return `<div class="empty">${ICON.emptyFeed}<strong>${esc(what)}에 맞는 글이 없어요</strong><span>다른 주제나 커뮤니티를 골라 보세요.</span>${FILTER_RESET_BTN}</div>${feedFootHTML()}`;
  }
  const hint = state.hideSensitive
    ? '정치·민감·욕설 글 숨기기를 끄거나 잠시 뒤 새로고침해 보세요.'
    : '아래로 당기거나 새로고침 버튼을 눌러 보세요.';
  return `<div class="empty">${ICON.emptyFeed}<strong>표시할 글이 없어요</strong><span>${hint}</span></div>${feedFootHTML()}`;
}

/** v4.5 — 급상승 후보 0건: 담백한 빈 상태 + 인기순 이동 버튼 */
function risingEmptyHTML() {
  return `<div class="empty rising-empty">${ICON.emptyFeed}<strong>아직 직전 회차와 비교할 데이터가 부족해요</strong><span>다음 수집이 끝나면 급상승 글을 보여 드릴게요.</span><button class="empty-btn" type="button" data-sort-jump="popular">인기순으로 보기</button>${state.theme !== 'all' || state.site !== 'all' ? FILTER_RESET_BTN : ''}</div>${feedFootHTML()}`;
}

/** v4.0 — 홈 상단 '최근 본 글' 1줄 바는 저장함 > 최근 본 글 안으로 이동했다 (첫 화면 클린) */
function recentBarHTML() {
  return '';
}

/** v4.4 — 저장함 세그먼트: '저장한 글 N' 카운트는 이 탭 한 곳에만 */
function savedSegHTML() {
  const on = state.savedSeg;
  return `<div class="saved-seg" role="tablist" aria-label="저장함 보기">
    <button class="saved-seg-btn${on === 'bookmark' ? ' is-on' : ''}" type="button" role="tab" aria-selected="${on === 'bookmark'}" data-saved-seg="bookmark">저장한 글 <em>${state.saved.size}</em></button>
    <button class="saved-seg-btn${on === 'recent' ? ' is-on' : ''}" type="button" role="tab" aria-selected="${on === 'recent'}" data-saved-seg="recent">최근 본 글 <em>${state.recent.length}</em></button>
  </div>`;
}

/** v3.5 — 최근 본 글 히스토리 목록 (최대 50건, 최신순 · 사이트 배지 + 본 시각 + 기록 전체 삭제) */
function recentHistoryHTML() {
  if (!state.recent.length) {
    return `<div class="empty">${ICON.history}<strong>본 글이 없어요</strong><span>카드를 눌러 원문을 열면<br>여기에 최근 본 글이 최대 50건까지 쌓여요.</span></div>`;
  }
  const sites = siteList();
  const rows = state.recent.map((r) => {
    const meta = sites.find((s) => s.id === r.site);
    const short = r.short || meta?.short || meta?.name || r.site;
    return `<li class="recent-item" data-id="${esc(r.id)}">
      <a class="recent-hit" href="${esc(cleanUrl(r.url) || '#')}" target="_blank" rel="noopener noreferrer" data-action="open" data-recent-id="${esc(r.id)}" aria-label="${esc(r.title)} 원문 열기"></a>
      <div class="recent-item-body">
        <div class="recent-item-top">
          <span class="site-badge">${esc(short)}</span>
          <span class="recent-when">${esc(recentTimeLabel(r.at))}</span>
        </div>
        <span class="recent-item-title">${esc(r.title)}</span>
      </div>
    </li>`;
  }).join('');
  return `<div class="recent-head">
      <span class="recent-head-title">최근 본 글</span>
      <button class="recent-clear" type="button" data-recent-clear>기록 전체 삭제</button>
    </div>
    <ul class="recent-list" aria-label="최근 본 글 목록">${rows}</ul>`;
}

/** v3.5 — 고른 커뮤니티 소스의 마지막 수집 지연 안내 (v4.5 — 에러 코드·내부 용어 없이 사람 말투 1줄) */
function sourceWarnHTML() {
  if (state.tab === 'saved' || state.site === 'all') return '';
  const st = siteStatus(state.site);
  if (!st || st.ok !== false || isHealthyCooldown(st)) return ''; // v4.5.5 — 정상 쿨다운은 안내 배너 숨김
  const name = st.name || state.site;
  if (st.error) console.warn(`[오늘의탑] ${name} 수집 실패:`, st.error);
  return `<div class="source-warn" role="status">${esc(name)} 연결이 잠시 지연되고 있어요. 이전 글을 보여 드려요.</div>`;
}

function renderFeed(items, tab, trendBase, tasteInfo = null) {
  const base = trendBase || items;
  const savedSeg = tab === 'saved' ? savedSegHTML() : '';
  /* v3.5 — 저장함 > 최근 본 글 세그먼트: 전체 히스토리 목록 */
  if (tab === 'saved' && state.savedSeg === 'recent') {
    state.visibleIds = [];
    state.animateNext = false;
    el.feed.innerHTML = savedSeg + recentHistoryHTML() + feedFootHTML();
    syncTrendToggle();
    updateNextBar();
    return;
  }
  const recent = tab !== 'saved' ? recentBarHTML() : '';
  const srcWarn = sourceWarnHTML();
  /* v5.0 — 신뢰 표시 한 줄: 출처·업데이트 시각 */
  const trust = tab !== 'saved' ? trustLineHTML() : '';
  const mynew = tab !== 'saved' ? myNewRowHTML(base) : '';
  const trend = tab !== 'saved' ? trendRowHTML(base, state.topic) : '';
  const isRising = tab !== 'saved' && state.sortMode === 'rising';
  const risingGuide = isRising && items.length
    ? `<div class="sort-guide" role="note"><i class="sort-guide-ico" aria-hidden="true">▲</i>직전 대비 증가율·댓글 비중 점수 순</div>`
    : '';
  /* v5.0 — 내 취향 우선: 접혀 있으면 지금 보이는 목록은 취향 커뮤니티 글까지 (다음 글 바가 숨은 글을 가리키지 않게) */
  const tasteCollapsed = !!tasteInfo && !tasteInfo.expanded;
  const visibleList = tasteCollapsed ? items.slice(0, tasteInfo.tasteCount) : items;
  state.visibleIds = visibleList.map((it) => it.id);
  const staggerCount = state.animateNext ? STAGGER_MAX : 0;
  state.animateNext = false;
  if (!items.length) {
    const emptyBlock = isRising && base.length ? risingEmptyHTML() : emptyHTML(tab);
    el.feed.innerHTML = recent + savedSeg + srcWarn + trust + mynew + trend + emptyBlock;
    syncTrendToggle();
    updateNextBar();
    return;
  }
  const html = [];
  if (recent) html.push(recent);
  if (savedSeg) html.push(savedSeg);
  if (srcWarn) html.push(srcWarn);
  if (trust) html.push(trust);
  if (mynew) html.push(mynew);
  if (trend) html.push(trend);
  if (risingGuide) html.push(risingGuide);
  // 화제·내 키워드 새 글 필터·주제 필터·최신순에서는 순위 숫자·1위 히어로를 새로 매기지 않고 차례대로 보여준다
  const ranked = tab !== 'saved' && !state.topic && !state.kwNewOnly && state.theme === 'all' && state.sortMode !== 'latest';
  /* v4.6.1 — 분할 렌더: 처음 FEED_CHUNK 장만 그리고 나머지는 '더 보기' 버튼으로 60장씩 이어 붙인다 */
  const limit = Math.min(items.length, Math.max(FEED_CHUNK, state.feedLimit || FEED_CHUNK));
  let shown = 0;
  let stoppedAtTaste = false;
  for (let i = 0; i < limit; i++) {
    /* v5.0 — 내 취향 글 뒤: 접혀 있으면 '다른 커뮤니티 N곳' 접기 블록을 넣고 멈춘다 · 펼쳐 있으면 구분 줄 뒤에 이어 그린다 (순위는 이어서 매김 — 펼쳐도 번호가 바뀌지 않는다) */
    if (tasteInfo && i === tasteInfo.tasteCount) {
      if (tasteCollapsed) {
        html.push(tasteRestHTML(tasteInfo, true));
        stoppedAtTaste = true;
        break;
      }
      html.push(tasteRestHTML(tasteInfo, false));
    }
    const item = items[i];
    if (ranked) shown += 1;
    const rank = ranked ? shown : null;
    html.push(cardHTML(item, rank, state.saved.has(item.id), i < staggerCount ? i : -1));
    if (ranked && shown === 10) html.push(adNativeHTML()); // 피드 중간 네이티브 광고 자리 (10번째 뒤 · 하단 배너 슬롯과 겹침 방지)
  }
  if (!stoppedAtTaste && items.length > limit) {
    /* 접혀 있을 땐 내 취향 글의 남은 양만 센다 (나머지 커뮤니티는 그 뒤의 '더 보기' 블록이 맡는다) */
    const rest = tasteCollapsed ? Math.max(0, tasteInfo.tasteCount - limit) : items.length - limit;
    html.push(`<button class="feed-more" type="button" data-feed-more aria-label="글 더 보기 (남은 ${rest}건)">더 보기 <span class="feed-more-count">${rest}건</span></button>`);
  }
  html.push(feedFootHTML());
  el.feed.innerHTML = html.join('');
  syncTrendToggle();
  updateNextBar();
}

function renderTabs() {
  let activeBtn = null;
  for (const btn of el.tabbar.querySelectorAll('.tab')) {
    const active = btn.dataset.tab === state.tab;
    btn.classList.toggle('is-active', active);
    if (active) { btn.setAttribute('aria-current', 'page'); activeBtn = btn; }
    else btn.removeAttribute('aria-current');
  }
  updateTabIndicator(activeBtn);
  updateDockPill(activeBtn);
}

/** v4.2 — 인터럽트 가능한 rAF 물리 스프링 인디케이터(stiffness 320 · damping 26 · mass 1 · restDelta 0.005)
 *  탭을 연타해도 진행 중인 위치(x0)와 속도(v0)를 그대로 이어받아 끊김 없이 새 탭으로 안착한다.
 *  이동 속도에 비례해 알약이 살짝 늘었다(최대 1.16 · 0.92) 줄어드는 리퀴드 스트레치는 transform 만 사용. */
const pillSpring = { raf: 0, x: null, v: 0, target: null, last: 0 };

function stopPillSpring() {
  if (pillSpring.raf) cancelAnimationFrame(pillSpring.raf);
  pillSpring.raf = 0;
}

function settlePill(liquid, x) {
  stopPillSpring();
  pillSpring.x = x;
  pillSpring.v = 0;
  pillSpring.target = x;
  el.dockPill.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
  if (liquid) liquid.style.transform = ''; // CSS :active(누름 0.94) 이 다시 먹도록 인라인 해제
}

function updateDockPill(activeBtn, { snap = false } = {}) {
  if (!el.dockPill) return;
  const btn = activeBtn || el.tabbar.querySelector('.tab.is-active');
  if (!btn) return;
  const x = btn.offsetLeft + (btn.offsetWidth - el.dockPill.offsetWidth) / 2;
  el.dockPill.dataset.x = String(Math.round(x));
  el.dockPill.dataset.tab = btn.dataset.tab || '';
  el.dockPill.classList.add('is-ready');
  const liquid = el.dockPill.firstElementChild;

  if (snap || reducedMotion() || pillSpring.x === null) {
    settlePill(liquid, x);
    return;
  }
  if (Math.abs(x - pillSpring.target) < 0.01 && !pillSpring.raf) {
    pillSpring.x = x;
    el.dockPill.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    return;
  }
  pillSpring.target = x;
  if (pillSpring.raf) return; // 진행 중: 현재 x0·v0 그대로 목표만 바꿔 인터럽트
  pillSpring.last = performance.now();

  const step = (now) => {
    const elapsed = Math.min(64, Math.max(0, now - pillSpring.last));
    pillSpring.last = now;
    /* 120Hz 고정 서브스텝으로 적분 → 프레임 간격이 흔들려도 같은 물리 곡선 */
    const sub = 1 / 120;
    const steps = Math.max(1, Math.round(elapsed / 1000 / sub));
    const dt = elapsed > 0 ? elapsed / 1000 / steps : sub;
    const { stiffness: k, damping: c, mass: m, restDelta, restSpeed } = PILL_SPRING;
    for (let i = 0; i < steps; i++) {
      const a = (-k * (pillSpring.x - pillSpring.target) - c * pillSpring.v) / m;
      pillSpring.v += a * dt;
      pillSpring.x += pillSpring.v * dt;
    }
    if (Math.abs(pillSpring.x - pillSpring.target) <= restDelta && Math.abs(pillSpring.v) <= restSpeed) {
      settlePill(liquid, pillSpring.target);
      return;
    }
    el.dockPill.style.transform = `translate3d(${pillSpring.x.toFixed(2)}px, 0, 0)`;
    if (liquid) {
      const s = Math.min(0.16, Math.abs(pillSpring.v) * 0.00032);
      liquid.style.transform = `scale(${(1 + s).toFixed(3)}, ${(1 - s * 0.5).toFixed(3)})`;
    }
    pillSpring.raf = requestAnimationFrame(step);
  };
  pillSpring.raf = requestAnimationFrame(step);
}

/** v3.3 — 탭 선택 바를 선택된 탭 중앙으로 translateX 이동 */
function updateTabIndicator(activeBtn) {
  if (!el.tabIndicator) return;
  const btn = activeBtn || el.tabbar.querySelector('.tab.is-active');
  if (!btn) return;
  const x = btn.offsetLeft + (btn.offsetWidth - 24) / 2;
  el.tabIndicator.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`;
  el.tabIndicator.dataset.tab = btn.dataset.tab || '';
}

function renderSavedBadge() {
  const n = state.saved.size;
  el.savedBadge.hidden = n === 0;
  el.savedBadge.textContent = n > 99 ? '99+' : String(n);
}

/* v4.5.3 — 하단 독 저장함 아이콘 우상단 작은 점: 새 북마크가 있을 때만 표시, 저장함 탭 진입 시 해제 */
function renderSavedDot({ pop = false } = {}) {
  const dot = el.savedTabDot;
  if (!dot) return;
  const show = state.savedUnread && state.tab !== 'saved';
  dot.hidden = !show;
  if (!show) {
    dot.classList.remove('is-pop');
    return;
  }
  if (pop) {
    dot.classList.remove('is-pop');
    void dot.offsetWidth; // 애니메이션 재시작
    dot.classList.add('is-pop');
  }
}

function renderUpdatedAt() {
  const iso = state.feed?.meta?.updatedAt;
  const trust = document.getElementById('trustTime');
  if (!iso) {
    el.updatedAt.textContent = state.feed ? '갱신 시각 없음' : '불러오는 중…';
    el.updatedAt.removeAttribute('title');
    if (trust) trust.textContent = '업데이트 시각 없음';
    return;
  }
  const t = Date.parse(iso);
  el.updatedAt.textContent = relTime(iso);
  el.updatedAt.title = formatKst(iso);
  if (trust) trust.textContent = Number.isFinite(t) ? `${formatTimeAgo(t)} 업데이트` : '업데이트 시각 없음';
}

function updateNewPill() {
  const n = state.newIds.size;
  const show = n > 0 && state.tab !== 'saved';
  /* v4.8 — 미니 pill(↑827): 새로고침 버튼 옆 · 전체 문구는 aria-label 로 */
  el.newPostText.textContent = n > 999 ? '999+' : String(n);
  el.newPostBtn.setAttribute('aria-label', `새 글 ${n}개 · 최신 글로 갱신`);
  el.newPostBtn.title = `새 글 ${n}개`;
  el.newPostBtn.classList.toggle('show', show);
  el.newPostBtn.tabIndex = show ? 0 : -1;
  el.newPostBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
}

/** 현재 정렬(인기순·급상승·최신순)을 적용한 목록 — caps 를 주으면 구간 상한을 바꾼다(내 취향 전용 tasteCaps) */
function sortFeedList(list, caps = null) {
  if (state.sortMode === 'rising') return rankRisingList(list, caps?.rising || risingCapAt);
  if (state.sortMode === 'latest') return sortLatestList(list, caps?.latest || latestCapAt);
  return rankPopularList(list, state.tab, caps?.popular || popularCapAt);
}

function render() {
  const data = state.feed;
  if (!data) return;
  const items = data.items || [];

  const enabled = new Set(enabledSiteIds());
  if (state.site !== 'all' && !enabled.has(state.site)) state.site = 'all';
  if (state.theme !== 'all' && !TOPIC_MAP[state.theme]) state.theme = 'all';

  renderUpdatedAt();
  /* v4.9.1 — '이전 목록이에요' 는 전체 목록이 실제로 실패/오프라인/3시간 이상 오래된 경우에만.
     한 소스(예: 백오프 중인 퀘이사존)의 stale 항목 때문에 정상 피드까지 배지가 붙던 문제 제거 —
     그 소스의 개별 카드에는 계속 '이전' 메타가 붙는다. */
  const feedUpdatedMs = Date.parse(data.meta?.updatedAt || '');
  const feedIsOld = !Number.isFinite(feedUpdatedMs) || Date.now() - feedUpdatedMs >= OLD_SOURCE_MS;
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
  el.staleBadge.hidden = !(state.usingStale || feedIsOld || offlineNow);

  /* v4.4 — 헤더 aria-label·title 안의 커뮤니티·주제 필터명을 현재 선택에 맞춰 실시간 갱신 (v4.7 주제 + 커뮤니티) */
  const filterMeta = state.site === 'all' ? null : siteList().find((s) => s.id === state.site);
  const themeMeta = state.theme === 'all' ? null : TOPIC_MAP[state.theme];
  const siteShort = filterMeta?.short || filterMeta?.name || state.site;
  const filterName = [themeMeta ? themeMeta.label : '', filterMeta ? siteShort : ''].filter(Boolean).join(' · ') || '전체';
  if (el.brandHome) {
    el.brandHome.setAttribute('aria-label', `오탑 오늘의탑 · ${filterName} · 맨 위로`);
    el.brandHome.title = `${filterName} · 맨 위로`;
  }
  /* v4.4 — 저장함 탭에서는 상단 필터 줄 숨김 */
  el.filterBar.hidden = state.tab === 'saved';
  /* v4.5.4 — 저장함 탭에서는 상단 정렬 토글(정렬 | 인기순·급상승·최신순)도 숨김 (전체·웃긴글·핫딜 탭에선 그대로) */
  if (el.sortSeg) el.sortSeg.hidden = state.tab === 'saved';

  /* v4.4 — 정치·민감 필터가 켜지면 현재 선택한 화제 키워드가 정치·민감 낱말일 때 조용히 해제 */
  if (state.hideSensitive && state.topic && SENSITIVE_RE.test(state.topic)) state.topic = null;

  let list;
  let trendBase = null;
  let hiddenCount = 0;
  let tasteInfo = null;
  state.tasteCount = 0;
  el.filterCount.hidden = true; // v4.4 — 저장함 카운트는 세그먼트 탭이 담당 (중복 텍스트 제거)
  if (state.tab === 'saved') {
    if (state.savedSeg === 'recent') {
      list = [];
    } else {
      list = [...state.saved.values()].sort((a, b) => b.savedAt - a.savedAt).map((s) => s.item);
    }
  } else {
    let res = buildFeedScope(enabled);
    // v3.4 — 핫딜 탭: 화제·키워드 필터에 핫딜 글이 0건이면 그 필터만 푼다
    // (v4.8 — 직접 고른 주제·커뮤니티는 몰래 풀지 않고 빈 화면 + '필터 초기화' 버튼으로 안내)
    if (state.tab === 'hotdeal' && !res.list.length && (state.topic || state.kwNewOnly)) {
      state.topic = null;
      state.kwNewOnly = false;
      res = buildFeedScope(enabled);
    }
    // v3.4 — 관심 키워드 새 글 필터 결과가 사라졌으면 조용히 해제
    if (state.kwNewOnly && !res.list.length) {
      state.kwNewOnly = false;
      res = buildFeedScope(enabled);
    }
    list = res.list;
    /* v4.5 — 공정 3단: 인기순(공정 공식) | 급상승(ΔH) | 최신순(작성시각 desc) */
    list = sortFeedList(list);
    /* v5.0 (1.4.1) — 내 취향 3~5곳 우선 표시: 고른 커뮤니티 글을 먼저(그 안에서 공정 정렬) 보여 주고 나머지는 접어 둔다 */
    if (tasteActive()) {
      const tasteSet = new Set(state.taste);
      const mine = list.filter((it) => tasteSet.has(it.site));
      const rest = list.filter((it) => !tasteSet.has(it.site));
      if (mine.length && rest.length) {
        const mineSorted = sortFeedList(mine, tasteCaps(state.taste.length));
        const restSorted = sortFeedList(rest);
        list = [...mineSorted, ...restSorted];
        tasteInfo = {
          tasteCount: mineSorted.length,
          restCount: restSorted.length,
          restSiteIds: [...new Set(restSorted.map((it) => it.site))],
          expanded: !!state.tasteExpanded,
        };
        state.tasteCount = mineSorted.length;
      }
    }
    trendBase = res.trendBase;
    hiddenCount = res.hiddenCount;
    el.filterCount.textContent = state.kwNewOnly
      ? `내 키워드 새 글 ${list.length}건${hiddenCount ? ` · 숨김 ${hiddenCount}` : ''}`
      : state.topic
        ? `‘${state.topic}’ ${list.length}건${hiddenCount ? ` · 숨김 ${hiddenCount}` : ''}`
        : themeMeta
          ? `${themeMeta.label} ${list.length}건${hiddenCount ? ` · 숨김 ${hiddenCount}` : ''}`
          : `표시 ${list.length}${hiddenCount ? ` · 숨김 ${hiddenCount}` : ''}`;
  }
  el.clearSavedBtn.hidden = !(state.tab === 'saved' && state.savedSeg === 'bookmark' && state.saved.size > 0);
  if (el.savedTools) el.savedTools.hidden = !(state.tab === 'saved' && state.savedSeg === 'bookmark');

  /* v4.4 — 상단 '• N건' = 지금 실제로 보이는 카드 수 (전체 350 · 개드립 19 · 저장함 1 …) — 필터 변경 시 실시간 갱신
     v4.8 — 필터 이름은 상단 버튼과 활성 pill 이 보여 주므로 상태줄은 건수만
     v5.0 — 내 취향 우선에서 나머지가 접혀 있으면 보이는 카드 수(취향 글)만 센다 */
  const shownCount = state.tab === 'saved'
    ? (state.savedSeg === 'recent' ? state.recent.length : list.length)
    : (tasteInfo && !tasteInfo.expanded ? tasteInfo.tasteCount : list.length);
  el.totalCount.textContent = `${shownCount}건`;

  /* v4.6.1 — 화면 조건(탭·칩·정렬·필터)이 바뀌면 분할 렌더 상한을 처음 60장으로 되돌린다
     v5.0 — 피드 갱신(updatedAt)으로는 되돌리지 않는다: 돌아왔을 때 보던 스크롤·순위를 그대로 잇는다 · 내 취향이 바뀌면 되돌린다 */
  const feedViewKey = [state.tab, state.theme, state.site, state.sortMode, state.topic || '', state.kwNewOnly ? 1 : 0, state.hideSensitive ? 1 : 0, state.savedSeg, (state.taste || []).join(',')].join('|');
  if (state.feedKey && feedViewKey !== state.feedKey) {
    state.feedLimit = FEED_CHUNK;
  }
  state.feedKey = feedViewKey;

  renderFilters();
  renderTabs();
  renderSavedBadge();
  renderSavedDot();
  renderSortSeg();
  renderFeed(list, state.tab, trendBase, tasteInfo);
  updateNewPill();
}

/** 현재 탭·커뮤니티 칩·차단 키워드·정치·민감 숨기기·필터를 모두 적용한 목록 */
function buildFeedScope(enabledSet = new Set(enabledSiteIds())) {
  const items = state.feed?.items || [];
  let scope = items.filter((it) => enabledSet.has(it.site) && tabMatch(it, state.tab));
  if (state.site !== 'all') scope = scope.filter((it) => it.site === state.site);
  const before = scope.length;
  // v3.5 — 사용자가 '이 글 숨기기' 한 글과 차단 키워드에 걸린 글은 순위 매기기 전에 빼고 피드에서 숨긴다
  if (state.hiddenIds.size) scope = scope.filter((it) => !state.hiddenIds.has(it.id));
  const audible = state.muteKeywords.length ? scope.filter((it) => !titleHasKeyword(it.title, state.muteKeywords)) : scope;
  const pre = orderItems(audible);
  let trendBase = state.hideSensitive ? pre.filter((it) => !isSensitive(it)) : pre;
  const hiddenCount = before - trendBase.length;
  /* v4.7 — 주제 카테고리 필터(state.theme) · 커뮤니티 필터(state.site)와 AND 결합.
     핫딜 항목은 주제 분류 제외(topicOf → null)라 주제 필터에서 빠진다. */
  if (state.theme && state.theme !== 'all') trendBase = trendBase.filter((it) => topicOf(it) === state.theme);
  // v3.2.1 — 화제 필터 안에서도 정치·민감·욕설 숨기기와 차단 키워드는 그대로 적용된다
  // v3.4 — '내 키워드 새 글' 필터(관심 키워드 + lastSeenAt 이후 새 글)는 화제 필터와 겹치지 않는다
  let list = trendBase;
  if (state.kwNewOnly) list = trendBase.filter((it) => isNewItem(it) && titleHasKeyword(it.title, state.hlKeywords));
  else if (state.topic) list = trendBase.filter((it) => topicMatch(it, state.topic));
  return { list, trendBase, hiddenCount };
}

function renderLoadError() {
  el.feed.innerHTML = `<div class="empty">${ICON.emptyFeed}<strong>피드를 불러오지 못했어요</strong><span>잠시 후 아래로 당기거나<br>새로고침 버튼을 눌러 주세요.</span></div>`;
  el.totalCount.textContent = '—';
  el.updatedAt.textContent = '불러오기 실패';
}

/* ─────────────────────────── 동작 ─────────────────────────── */

/* v3.5 — 인앱 브라우저 실패/거부 시 외부 브라우저 폴백 + 토스트 */
function openBrowserFallback(url) {
  try {
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (!w) location.href = url;
    toast('외부 브라우저로 열었어요');
  } catch {
    toast('원문을 열지 못했어요');
  }
}

function openExternal(url) {
  const safeUrl = cleanUrl(url);
  const capBrowser = window.Capacitor?.Plugins?.Browser;
  if (capBrowser?.open) {
    try {
      const p = capBrowser.open({ url: safeUrl, presentationStyle: 'fullscreen' });
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          console.warn('[오늘의탑] 인앱 브라우저 실패 → 외부 브라우저 폴백', err);
          openBrowserFallback(safeUrl);
        });
      }
      return true;
    } catch (err) {
      console.warn('[오늘의탑] 인앱 브라우저 실패 → 외부 브라우저 폴백', err);
      openBrowserFallback(safeUrl);
      return true;
    }
  }
  return false;
}

function toggleBookmark(id) {
  if (!state.feed) return;
  const wasSaved = state.saved.has(id);
  if (wasSaved) {
    state.saved.delete(id);
    if (!state.saved.size && state.savedUnread) {
      state.savedUnread = false;
      storageSet(SAVED_UNREAD_KEY, false);
    }
    toast('저장함에서 뺐어요');
  } else {
    const item = findItem(id);
    if (!item) return;
    state.saved.set(id, { item, savedAt: Date.now() });
    /* v4.5.3 — 새로 담은 글이 있으면 독 저장함 아이콘에 작은 점 표시 */
    state.savedUnread = true;
    storageSet(SAVED_UNREAD_KEY, true);
    toast('저장함에 담았어요');
    noteReviewSave();
  }
  // v3.3 — 북마크 톡! 팝(1 → 1.22 → 1) + 색 채움 + 진동 8
  state.popBookmarkId = id;
  clearTimeout(state.popTimer);
  state.popTimer = setTimeout(() => {
    state.popBookmarkId = null;
    for (const b of el.feed?.querySelectorAll('.bm-btn.pop') || []) b.classList.remove('pop');
  }, 240);
  haptic(10, 'success');
  storageSet(SAVED_KEY, [...state.saved.values()]);
  render();
  if (!wasSaved && state.tab !== 'saved') renderSavedDot({ pop: true });
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 클립보드 API 실패 시 폴백 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/* v5.0 — 1초 바이럴 공유: 순위 + 제목 + 웹 링크 한 줄.
   Capacitor 네이티브 앱은 native.js 가 navigator.share 를 Capacitor Share(OS 공유 시트)로 넘기고,
   웹은 Web Share API → 미지원 브라우저는 클립보드 복사 + 짧은 토스트. */
function shareRankOf(id) {
  const at = (state.visibleIds || []).indexOf(id);
  return at >= 0 ? at + 1 : null;
}

function buildShareMessage(id) {
  const item = findItem(id);
  if (!item) return null;
  const rank = state.tab === 'saved' ? null : shareRankOf(id);
  const tab = LINK_TABS.includes(state.tab) ? state.tab : 'all';
  const url = `${SHARE_SITE}/?tab=${tab}&sort=${state.sortMode}`;
  const title = String(item.title || '').trim();
  const head = rank ? `오늘의탑 실시간 ${rank}위: ${title}` : `오늘의탑: ${title}`;
  return { title: head, text: `${head} ${url}`, url };
}

async function shareItem(id) {
  const msg = buildShareMessage(id);
  if (!msg) return;
  haptic(10);
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: msg.title, text: msg.text });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const ok = await copyText(msg.text);
  toast(ok ? '공유 문구를 복사했어요' : '공유 문구를 복사하지 못했어요');
}

function acknowledgeNew(silent = false) {
  if (!state.newIds.size) return;
  const n = state.newIds.size;
  state.newIds.clear();
  if (state.feed) {
    state.seenIds = new Set(state.feed.items.map((it) => it.id));
    state.seenInitialized = true;
    state.seenLegacyTruncated = false;
    persistSeen();
  }
  updateNewPill();
  if (!silent) toast(`새 글 ${n}개를 확인했어요`);
}

/* ─────────────────────────── v3.2 사용성 4종 ─────────────────────────── */

/* 3) 이어보기 — 탭/주제·커뮤니티 필터/동시 화제 필터별 스크롤 위치 (v4.7 state.theme 포함 · v5.0 내 취향 포함) */
function viewKey() {
  return `${state.tab}|${state.theme}|${state.site}|${state.topic || ''}|${state.kwNewOnly ? 'kwnew' : ''}|${state.sortMode}|${(state.taste || []).join(',')}`;
}

/* v4.5.3 — 앱 재오픈 복원용: 마지막 탭 · 정렬 · 스크롤 위치를 localStorage 에 저장
   v5.0 — 더 보기로 늘린 카드 상한(feedLimit) · 나머지 커뮤니티 펼침 상태도 함께 저장해 돌아왔을 때 보던 순위·스크롤을 그대로 잇는다 */
function persistLastView(scrollY = window.scrollY || 0) {
  storageSet(LAST_VIEW_KEY, {
    tab: LAST_TABS.includes(state.tab) ? state.tab : 'all',
    sort: state.sortMode,
    scrollY: Math.max(0, Math.round(Number(scrollY) || 0)),
    limit: state.feedLimit || FEED_CHUNK,
    tasteExpanded: !!state.tasteExpanded,
  });
}

function saveScroll() {
  const y = Math.max(0, Math.round(window.scrollY || 0));
  state.scrollMem.set(viewKey(), y);
  persistLastView(y);
}

function restoreScroll() {
  const y = state.scrollMem.get(viewKey()) || 0;
  window.scrollTo(0, y);
  persistLastView(y);
}

/* v4.5.3 — 첫 렌더가 끝난 뒤 requestAnimationFrame 1회로만 복원.
   그 사이 사용자가 다른 탭·필터로 이동했거나 직접 스크롤했으면 건너뛴다 (0 · 저장함 탭도 안전하게 생략). */
let initialRestoreRaf = 0;
function cancelInitialRestore() {
  if (initialRestoreRaf) cancelAnimationFrame(initialRestoreRaf);
  initialRestoreRaf = 0;
  state.restoreY = 0;
}
function restoreInitialScroll() {
  const y = state.restoreY;
  state.restoreY = 0;
  if (!(y > 0) || state.tab === 'saved') return;
  const key = viewKey();
  if (initialRestoreRaf) cancelAnimationFrame(initialRestoreRaf);
  initialRestoreRaf = requestAnimationFrame(() => {
    initialRestoreRaf = 0;
    if (state.tab === 'saved' || viewKey() !== key) return;
    if ((window.scrollY || 0) > 8) return;
    window.scrollTo(0, y);
    state.scrollMem.set(key, y);
    persistLastView(y);
  });
}

/** v4.3 — 다른 화면·원문을 보고 돌아와 보던 자리로 복귀했으면 한 줄 (4초 안 중복 방지) */
function toastReturnedIfRestored() {
  const y = state.scrollMem.get(viewKey()) || 0;
  if (y < 40) return;
  const now = Date.now();
  if (now - state.lastReturnToastAt < 4000) return;
  state.lastReturnToastAt = now;
  toast('마지막 위치로 돌아왔어요');
}

/** 데이터만 바뀔 때(자동 재조회 등) 보던 위치를 그대로 유지하며 다시 그린다 */
function renderPreservingScroll() {
  const y = window.scrollY || 0;
  render();
  if (Math.abs((window.scrollY || 0) - y) > 1) window.scrollTo(0, y);
}

/* 4) 글씨 크기 3단계 (작게 · 보통 · 크게) */
function applyFontScale(scale, { persist = true } = {}) {
  const s = FONT_SCALES.includes(scale) ? scale : FONT_DEFAULT;
  state.fontScale = s;
  document.documentElement.dataset.font = s;
  if (persist) storageSet(FONT_KEY, s);
  renderFontSeg();
}

function renderFontSeg() {
  if (!el.fontSeg) return;
  for (const btn of el.fontSeg.querySelectorAll('[data-font-opt]')) {
    const on = btn.dataset.fontOpt === state.fontScale;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-on', on);
  }
}

/* v4.3 — 상태줄 오른쪽 인기순 | 최신순 토글 */
function renderSortSeg() {
  if (!el.sortSeg) return;
  for (const btn of el.sortSeg.querySelectorAll('[data-sort-opt]')) {
    const on = btn.dataset.sortOpt === state.sortMode;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-on', on);
  }
}

function applySortMode(mode) {
  const next = normalizeSortMode(mode);
  if (state.sortMode === next) return;
  saveScroll();
  cancelInitialRestore();
  state.sortMode = next;
  storageSet(SORT_KEY, next);
  state.animateNext = true; // 전환 시 카드 스태거 페이드 업
  haptic(8);
  render();
  animateFeedFade();
  restoreScroll();
}

/* 1) 관심·차단 키워드 */
function listForKind(kind) {
  return kind === 'highlight' ? state.hlKeywords : state.muteKeywords;
}

function persistKeywords(kind) {
  storageSet(kind === 'highlight' ? KW_HIGHLIGHT_KEY : KW_MUTE_KEY, listForKind(kind));
}

function renderKeywordChips(kind = 'both') {
  const kinds = kind === 'both' ? ['highlight', 'mute'] : [kind];
  for (const k of kinds) {
    const wrap = k === 'highlight' ? el.kwHighlightChips : el.kwMuteChips;
    if (!wrap) continue;
    const list = listForKind(k);
    /* v4.4 — 제목 옆 설명 한 줄과 중복되던 아래 안내 문구(kw-empty)는 띄우지 않는다 */
    if (!list.length) {
      wrap.innerHTML = '';
      continue;
    }
    wrap.innerHTML = list.map((kw, i) => `<span class="kw-chip kw-chip-${k}" data-kw="${esc(kw)}"><span class="kw-text">${esc(kw)}</span><button type="button" class="kw-x" data-kw-kind="${k}" data-kw-idx="${i}" aria-label="${esc(kw)} 삭제" title="삭제">×</button></span>`).join('');
  }
}

function parseKeywordInput(raw) {
  return String(raw ?? '').split(/[,\n，]/).map((s) => s.trim()).filter(Boolean);
}

function addKeywords(kind, raw) {
  const list = listForKind(kind);
  const cap = kind === 'highlight' ? KW_HIGHLIGHT_MAX : KW_MUTE_MAX;
  const label = kind === 'highlight' ? '관심 키워드' : '차단 키워드';
  const parts = parseKeywordInput(raw);
  if (!parts.length) return 0;
  let added = 0;
  let overflow = false;
  for (const p of parts) {
    const k = p.slice(0, 40);
    if (!k) continue;
    if (list.some((x) => x.toLowerCase() === k.toLowerCase())) continue;
    if (list.length >= cap) { overflow = true; continue; }
    list.push(k);
    added += 1;
  }
  if (added) {
    persistKeywords(kind);
    renderKeywordChips(kind);
    renderPreservingScroll();
    haptic(8);
  }
  if (overflow && !added) toast(`${label}는 최대 ${cap}개까지 담을 수 있어요`);
  else if (overflow) toast(`${added}개 추가 · ${label}는 최대 ${cap}개까지 예요`);
  else if (added) toast(`${label} ${added}개를 추가했어요`);
  return added;
}

function removeKeyword(kind, idx) {
  const list = listForKind(kind);
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
  list.splice(idx, 1);
  persistKeywords(kind);
  renderKeywordChips(kind);
  renderPreservingScroll();
  haptic(8);
  toast('키워드를 삭제했어요');
}

function bindKeywordInput(input, addBtn, kind) {
  if (!input) return;
  input.addEventListener('input', () => {
    if (input.isComposing) return;
    const v = input.value;
    if (/[,\n，]/.test(v)) {
      const tail = v.replace(/[,\n，]+$/, '');
      if (tail.trim()) addKeywords(kind, tail);
      input.value = '';
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    addKeywords(kind, v);
    input.value = '';
  });
  addBtn?.addEventListener('click', () => {
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    addKeywords(kind, v);
    input.value = '';
    input.focus();
  });
}

/* 2) 읽은 글 흐리게 */
function persistRead() {
  storageSet(READ_KEY, state.readOrder);
  renderReadCount();
}

function markRead(id) {
  if (!id) return;
  if (!state.readSet.has(id)) noteReviewView();   // v4.9.2 — 처음 읽은 글 10개면 리뷰 배너 조건
  if (state.readSet.has(id)) {
    const at = state.readOrder.indexOf(id);
    if (at >= 0) state.readOrder.splice(at, 1);
  }
  state.readSet.add(id);
  state.readOrder.push(id);
  if (state.readOrder.length > READ_MAX) {
    const drop = state.readOrder.splice(0, state.readOrder.length - READ_MAX);
    for (const old of drop) state.readSet.delete(old);
  }
  persistRead();
  paintReadCard(id);
}

/** 화면을 통째로 다시 그리지 않고 해당 카드만 읽음 톤으로 바꿔 링크 이동을 방해하지 않는다 */
function paintReadCard(id) {
  if (!el.feed) return;
  for (const card of el.feed.querySelectorAll('.card')) {
    if (card.dataset.id !== id) continue;
    card.classList.add('is-read');
    const meta = card.querySelector('.card-meta');
    if (meta && !meta.querySelector('.read-tag')) {
      const tag = document.createElement('span');
      tag.className = 'read-tag';
      tag.title = '읽은 글';
      tag.textContent = '읽음';
      meta.prepend(tag);
    }
  }
}

function resetReadHistory() {
  state.readOrder = [];
  state.readSet = new Set();
  storageSet(READ_KEY, []);
  for (const card of el.feed?.querySelectorAll('.card.is-read') || []) {
    card.classList.remove('is-read');
    card.querySelector('.read-tag')?.remove();
  }
  renderReadCount();
  render();
  haptic(8);
  toast('읽음 기록을 초기화했어요');
}

function renderReadCount() {
  if (el.readCount) el.readCount.textContent = state.readOrder.length ? `읽은 글 ${state.readOrder.length}개` : '읽은 글이 없어요';
  if (el.readResetBtn) el.readResetBtn.disabled = state.readOrder.length === 0;
}

/** v3.3 — 탭/칩 전환 시 콘텐츠 120ms opacity 페이드 */
function animateFeedFade() {
  if (!el.feed || reducedMotion()) return;
  el.feed.classList.remove('slide-next', 'slide-prev', 'fade-swap');
  void el.feed.offsetWidth;
  el.feed.classList.add('fade-swap');
  clearTimeout(state.fadeTimer);
  state.fadeTimer = setTimeout(() => el.feed.classList.remove('fade-swap'), 150);
}

function setTab(tab) {
  if (state.tab === tab) return;
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.tab = tab;
  /* v4.5 — 탭을 바꿀 때 이전에 골랐던 커뮤니티 필터(state.site)는 항상 리셋 (빈 화면·혼동 0)
     · 핫딜·저장함은 화제 필터·키워드 새 글 필터도 함께 리셋(전체 기준으로 보여 준다)
     v4.7 — 주제 필터(state.theme)도 탭 전환 시 전체로 리셋 */
  state.site = 'all';
  state.theme = 'all';
  if (tab === 'saved' || tab === 'hotdeal') {
    state.topic = null;
    state.kwNewOnly = false;
  }
  if (tab === 'saved') {
    state.savedSeg = 'bookmark';
    /* v4.5.3 — 저장함 진입: 새 북마크 점 해제 + 저장함은 항상 맨 위부터 (안전 처리) */
    state.savedUnread = false;
    storageSet(SAVED_UNREAD_KEY, false);
    state.scrollMem.set(viewKey(), 0);
  }
  state.menuId = null;
  state.animateNext = true;
  haptic(10);
  render();
  animateFeedFade();
  restoreScroll();
  trackPageview({ tab: state.tab, sort: state.sortMode });
}

/* v4.7 — 상단 주제 카테고리 칩 선택/해제 (같은 칩을 다시 누르면 '전체')
   v4.5.3 원칙 유지: 주제를 골라도 현재 정렬(state.sortMode)은 바꾸지 않는다 */
function setTheme(themeId) {
  const next = themeId && themeId !== 'all' && TOPIC_MAP[themeId] && state.theme !== themeId ? themeId : 'all';
  if (next === state.theme) return;
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.theme = next;
  state.topic = null;          // '지금 화제' 키워드 필터(state.topic)는 주제가 바뀌면 함께 해제
  state.kwNewOnly = false;
  state.menuId = null;
  state.animateNext = true;
  haptic(10);
  render();
  animateFeedFade();
  restoreScroll();
}

function setSite(site) {
  if (state.site === site) return;
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.site = site;
  state.kwNewOnly = false; // v3.4 — 커뮤니티 칩을 바꾸면 관심 키워드 새 글 필터는 해제
  state.menuId = null;
  state.animateNext = true;
  render();
  animateFeedFade();
  restoreScroll();
  /* v3.5 — 수집 실패한 소스 칩을 골랐으면 안내 (v4.5 — 사람 말투) */
  const st = site !== 'all' ? siteStatus(site) : null;
  if (st && st.ok === false && !isHealthyCooldown(st)) toast(`${st.name || site} 연결이 잠시 지연되고 있어요`);
}

/** v4.8 — 필터 한 번에 초기화 (주제 · 커뮤니티 · 화제 키워드) */
function resetFilters() {
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.theme = 'all';
  state.site = 'all';
  state.topic = null;
  state.kwNewOnly = false;
  state.menuId = null;
  state.animateNext = true;
  haptic(10);
  render();
  animateFeedFade();
  restoreScroll();
}

/** v4.8 — × 로 한쪽 필터만 해제 */
function clearFilter(kind, via) {
  if (kind === 'theme') {
    setTheme('all');
    trackThemeClick('all', { via, tab: state.tab });
  } else {
    setSite('all');
    haptic(10);
    trackSiteClick('all', { via, tab: state.tab, theme: state.theme });
  }
}

/* v3.5 — 저장함 세그먼트 전환: 북마크 | 최근 본 글 */
function setSavedSeg(seg) {
  const next = seg === 'recent' ? 'recent' : 'bookmark';
  if (state.savedSeg === next) return;
  state.savedSeg = next;
  state.menuId = null;
  saveScroll();
  haptic(8);
  render();
  window.scrollTo(0, 0);
}

/* v3.5 — 홈 상단 '최근 본 글' 바 탭 → 저장함 > 최근 본 글 로 바로 이동 */
function openRecentHistory() {
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.tab = 'saved';
  state.savedSeg = 'recent';
  state.site = 'all';
  state.theme = 'all';
  state.topic = null;
  state.kwNewOnly = false;
  state.menuId = null;
  state.animateNext = false;
  /* v4.5.3 — 저장함 진입이므로 새 북마크 점 해제 */
  state.savedUnread = false;
  storageSet(SAVED_UNREAD_KEY, false);
  haptic(10);
  render();
  window.scrollTo(0, 0);
  persistLastView(0);
}

/* v3.5 — 좌상단 '오탑 오늘의탑' 로고 탭: 전체 · 맨 위로 복귀 */
function goHome() {
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.tab = 'all';
  state.savedSeg = 'bookmark';
  state.site = 'all';
  state.theme = 'all';
  state.topic = null;
  state.kwNewOnly = false;
  state.menuId = null;
  state.animateNext = false;
  haptic(10);
  render();
  state.scrollMem.set(viewKey(), 0);
  persistLastView(0);
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  toast('전체 · 맨 위로');
}

/* v3.5 — 카드 메뉴에서 신고하기: mailto 링크에 제목·출처·링크를 자동으로 채운다 */
function buildReportMailto(item) {
  const siteName = item.siteName || 
    siteList().find((s) => s.id === item.site)?.name || item.site || '';
  const url = item.url ? cleanUrl(item.url) : '';
  const subject = `[오늘의탑 신고] ${item.title || ''}`.slice(0, 180);
  const body = [
    '신고 사유를 적어 주세요:',
    '',
    '',
    '---',
    `글 제목: ${item.title || ''}`,
    `출처: ${siteName}`,
    `링크: ${url}`,
    `카드 ID: ${item.id}`,
  ].join('\n');
  return `mailto:seongjooc@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function openReport(item) {
  if (!item) return;
  const mailto = buildReportMailto(item);
  try {
    const a = document.createElement('a');
    a.href = mailto;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    try { location.href = mailto; } catch { /* 무시 */ }
  }
  state.menuId = null;
  renderPreservingScroll();
  toast('신고 메일을 열었어요');
}

/* ─────────────────────────── v4.0 카드 액션 시트 · 커뮤니티 3열 시트 ─────────────────────────── */
/* v4.6.5 — Apple-design 물리 3규칙: ① 시트 관성 투영(project) + 속도 이어받기 ② 닫힘 중 재드래그(인터럽트) ③ pointerdown 즉시 눌림 */

/* Apple 공식 감속 투영: project(v, decel) = (v / 1000) * decel / (1 - decel) — v(px/s) → 남는 이동 거리(px) */
const SHEET_DECEL = 0.996;          // 0.992~0.998 범위 — 모바일 시트 감각
const SHEET_VEL_CLAMP = 6000;       // px/s
const SHEET_PROJECT_CLAMP = 900;    // px
function sheetProject(vy, decel = SHEET_DECEL) {
  const v = Math.max(-SHEET_VEL_CLAMP, Math.min(SHEET_VEL_CLAMP, vy));
  const d = (v / 1000) * decel / (1 - decel);
  return Math.max(-SHEET_PROJECT_CLAMP, Math.min(SHEET_PROJECT_CLAMP, d));
}

/* 경계 위(위로) 당김 — 고무줄 저항: -|dy|^0.7 (최대 64px) */
function sheetRubber(dy) {
  return dy >= 0 ? dy : -Math.min(64, Math.pow(-dy, 0.7));
}

/* 현재 화면의 시트 translateY(px) — getComputedStyle().transform 의 DOMMatrix m42 (점프 0 인터럽트 기준값) */
function sheetYNow(sheet) {
  const tr = getComputedStyle(sheet).transform;
  if (!tr || tr === 'none') return 0;
  try { return new DOMMatrixReadOnly(tr).m42; } catch { return 0; }
}

function cancelSheetAnim(sheet) {
  const a = sheet && sheet._anim;
  if (!a) return null;
  if (a.raf) cancelAnimationFrame(a.raf);
  if (a.timer) clearTimeout(a.timer);
  sheet._anim = null;
  return a;
}

/** 1D 스프링(rAF) — 릴리즈 속도(v0, px/s)를 이어받아 target 까지 짧게 감속 · 중간 인터럽트 가능 */
function runSheetSpring(sheet, { from, to, velocity = 0, response = 0.34, damping = 1, kind = 'return', onDone }) {
  cancelSheetAnim(sheet);
  const anim = { kind, x: from, v: velocity, raf: 0, timer: 0 };
  sheet._anim = anim;
  const paint = (x) => { sheet.style.transform = `translateY(${x.toFixed(1)}px)`; };
  const finish = () => {
    if (sheet._anim !== anim) return;
    if (anim.raf) cancelAnimationFrame(anim.raf);
    if (anim.timer) clearTimeout(anim.timer);
    sheet._anim = null;
    paint(to);
    if (onDone) onDone();
  };
  paint(from);
  if (reducedMotion()) {   // 모션 최소화: 스프링·탄성 없이 즉시 전환
    anim.timer = setTimeout(finish, 16);
    return anim;
  }
  const w0 = (2 * Math.PI) / response;
  const k = w0 * w0;
  const c = 2 * damping * w0;
  let last = performance.now();
  const step = (now) => {
    if (sheet._anim !== anim) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const acc = -k * (anim.x - to) - c * anim.v;
      anim.v += acc * h;
      anim.x += anim.v * h;
    }
    if (Math.abs(anim.x - to) < 0.6 && Math.abs(anim.v) < 12) { finish(); return; }
    paint(anim.x);
    anim.raf = requestAnimationFrame(step);
  };
  anim.raf = requestAnimationFrame(step);
  anim.timer = setTimeout(finish, 900);   // rAF 정지(백그라운드 탭) 안전 폴백
  return anim;
}

/** v4.6.5 — 열기 직전 모션 상태 초기화 (이전 스프링·인라인 스타일·닫힘 플래그 정리) */
function resetSheetMotion(backdrop) {
  if (!backdrop) return;
  const sheet = backdrop.querySelector('.sheet');
  clearTimeout(backdrop._closeTimer);
  backdrop._closeTimer = 0;
  backdrop._closing = false;
  backdrop._onCatch = null;
  if (sheet) {
    cancelSheetAnim(sheet);
    sheet.classList.remove('is-dragging');
    sheet.style.transition = '';
    sheet.style.animation = '';
    sheet.style.opacity = '';
    sheet.style.transform = '';
  }
}

/** v4.6.5 — 시트 닫힘 물리: m42 현재 Y 에서 릴리즈 속도를 이어받아 스프링으로 시트 높이까지 내리고 hidden.
 *  닫히는 동안에도 시트는 pointer-events 를 유지 → pointerdown 으로 잡아 다시 열 수 있다(인터럽트). */
function dismissSheet(backdrop, vy, afterHidden, onCatch) {
  if (!backdrop || backdrop.hidden) return;
  const sheet = backdrop.querySelector('.sheet');
  if (!sheet) {
    backdrop.hidden = true;
    if (afterHidden) afterHidden();
    return;
  }
  const h = Math.max(sheet.offsetHeight + 8, 1);
  const from = sheetYNow(sheet);
  const prev = sheet._anim;
  const v0 = (typeof vy === 'number' && vy) ? vy : (prev ? prev.v : 0);
  backdrop._closing = true;
  backdrop._onCatch = onCatch || null;
  backdrop.classList.remove('is-open');   // backdrop 은 기존 260ms 페이드로 사라짐
  sheet.classList.add('is-dragging');
  sheet.style.transition = 'none';
  sheet.style.animation = 'none';
  sheet.style.opacity = '1';              // 닫힘 중에는 시트 투명도 유지(위치는 스프링이 제어)
  clearTimeout(backdrop._closeTimer);
  backdrop._closeTimer = setTimeout(() => {
    if (backdrop._closing) {
      cancelSheetAnim(sheet);
      backdrop._closing = false;
      backdrop._onCatch = null;
      backdrop.hidden = true;
      sheet.classList.remove('is-dragging');
      sheet.style.transition = ''; sheet.style.animation = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      if (afterHidden) afterHidden();
    }
  }, 950);   // rAF 정지 대비 안전 폴백
  runSheetSpring(sheet, {
    from, to: h, velocity: v0, response: 0.26, damping: 0.94, kind: 'close',
    onDone: () => {
      if (!backdrop._closing) return;   // 재드래그로 취소됨
      clearTimeout(backdrop._closeTimer);
      backdrop._closeTimer = 0;
      backdrop._closing = false;
      backdrop._onCatch = null;
      sheet.classList.remove('is-dragging');
      sheet.style.transition = ''; sheet.style.animation = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      backdrop.classList.remove('is-open');
      backdrop.hidden = true;
      if (afterHidden) afterHidden();
    },
  });
}

/** ⋮ 또는 길게 누르기(500ms): 공유 · 저장 · 이 글 숨기기 · 신고하기 */
function openActionSheet(id) {
  const item = findItem(id);
  if (!item || !el.actionSheet) return;
  state.menuId = id;
  const sites = siteList();
  const meta = sites.find((s) => s.id === item.site);
  /* v4.4 — 시트의 커뮤니티 이름은 정식명으로 통일 (상단 칩만 약칭) */
  el.actionSite.textContent = meta?.name || item.siteName || item.short || item.site || '';
  el.actionTitle.textContent = item.title || '';
  const bm = el.actionSheet.querySelector('[data-sheet-action="bookmark"]');
  if (bm) bm.textContent = state.saved.has(id) ? '저장 취소' : '저장';
  resetSheetMotion(el.actionSheet);
  el.actionSheet.classList.remove('is-open');
  el.actionSheet.hidden = false;
  lockBodyScroll();
  requestAnimationFrame(() => {
    el.actionSheet.classList.add('is-open');
    el.actionSheet.querySelector('.sheet')?.focus({ preventScroll: true });
  });
}

function closeActionSheet(vy = 0) {
  if (!el.actionSheet || el.actionSheet.hidden || el.actionSheet._closing) return;
  const restoreId = state.menuId;
  state.menuId = null;
  dismissSheet(el.actionSheet, typeof vy === 'number' ? vy : 0, () => unlockBodyScroll(), () => {
    if (!state.menuId) state.menuId = restoreId;   // 닫힘 중 재드래그로 잡으면 상태 복구
  });
}

/* v4.8 — 주제 시트 · 커뮤니티 시트 (같은 동작 · 내용만 다름) */
const filterSheetEl = (kind) => (kind === 'theme' ? el.themeSheet : el.siteSheet);

function renderThemeGrid() {
  const { themes } = filterGroups();
  const cell = (id, emoji, label, n) => {
    const on = state.theme === id;
    return `<button class="site-cell theme-cell${on ? ' is-on' : ''}${n ? '' : ' is-zero'}" type="button" data-theme-pick="${esc(id)}" aria-pressed="${on}"><span class="cell-emoji" aria-hidden="true">${emoji}</span><span class="cell-name">${esc(label)}</span><span class="cell-count">${n}<span class="sr-only">건</span></span></button>`;
  };
  el.themeGrid.innerHTML = [cell('all', '✨', '전체', shownCountOf(themes, 'all'))]
    .concat([...TOPICS, OTHER_TOPIC].map((t) => cell(t.id, t.emoji, t.label, shownCountOf(themes, t.id)))).join('');
  const sub = [
    state.site !== 'all' ? `커뮤니티 <b>${esc(siteName())}</b> 안에서의 건수예요` : '',
    state.tab === 'hotdeal' ? '핫딜 글은 주제로 나누지 않아요' : '',
  ].filter(Boolean).join(' · ');
  el.themeSheetSub.hidden = !sub;
  el.themeSheetSub.innerHTML = sub;
}

function renderSiteGrid() {
  const enabled = new Set(enabledSiteIds());
  /* v4.9.1 — 커뮤니티 시트 건수는 현재 정렬(급상승)·필터와 무관한 '전체 피드 보유 건수'.
     급상승 정렬이 ΔH 없는 글을 빼 28곳 중 19곳이 0건으로 보이던 '고장 난 앱' 오해를 없앤다. */
  const held = new Map();
  let totalHeld = 0;
  for (const it of state.feed?.items || []) {
    held.set(it.site, (held.get(it.site) || 0) + 1);
    totalHeld += 1;
  }
  const cell = (id, name, n, off) => {
    const on = state.site === id;
    return `<button class="site-cell${on ? ' is-on' : ''}${n ? '' : ' is-zero'}" type="button" data-site-pick="${esc(id)}"${off ? ' data-off' : ''} aria-pressed="${on}"><span class="cell-name">${esc(name)}</span><span class="cell-count">${off ? '꺼짐' : `${n}<span class="sr-only">건</span>`}</span></button>`;
  };
  /* 28곳을 항상 모두 보여 준다 — 설정에서 끈 곳은 '꺼짐' 으로 표시 */
  el.siteGrid.innerHTML = [cell('all', '전체', totalHeld, false)]
    .concat(siteList().map((s) => cell(s.id, s.name || s.short || s.id, held.get(s.id) || 0, !enabled.has(s.id)))).join('');
  el.siteSheetSub.hidden = false;
  el.siteSheetSub.textContent = '전체 피드 보유 건수예요';
}

function openFilterSheet(kind) {
  const sheet = filterSheetEl(kind);
  if (!sheet || state.filterSheet) return;
  state.filterSheet = kind;
  if (kind === 'theme') renderThemeGrid();
  else renderSiteGrid();
  resetSheetMotion(sheet);
  sheet.classList.remove('is-open');
  sheet.hidden = false;
  lockBodyScroll();
  requestAnimationFrame(() => {
    sheet.classList.add('is-open');
    sheet.querySelector('.sheet')?.focus({ preventScroll: true });
  });
  haptic(8, 'selection');
}

function closeFilterSheet(kind, vy = 0) {
  const sheet = filterSheetEl(kind);
  if (!sheet || sheet.hidden || sheet._closing) return;
  state.filterSheet = null;
  dismissSheet(sheet, typeof vy === 'number' ? vy : 0, () => {
    unlockBodyScroll();
    (kind === 'theme' ? el.themeBtn : el.siteBtn).focus({ preventScroll: true });
  }, () => {
    state.filterSheet = kind;   // 닫힘 중 재드래그로 잡으면 상태 복구
  });
}

function pickTheme(id) {
  closeFilterSheet('theme');
  if (state.theme === id) return;
  setTheme(id);
  trackThemeClick(id, { via: 'sheet', tab: state.tab });
}

function pickSite(id, off) {
  if (off) { toast('설정에서 켜면 볼 수 있어요'); return; }
  closeFilterSheet('site');
  if (state.site === id) return;
  setSite(id);
  haptic(8);
  trackSiteClick(id, { via: 'sheet', tab: state.tab, theme: state.theme });
}

/* v3.2.1 — '지금 동시 화제' 칩 필터 켜기/끄기 (같은 칩을 한 번 더 누르면 해제)
   v4.5.3 — '지금 화제' 칩은 주제 필터: 선택/해제해도 현재 정렬(state.sortMode)은 절대로 바꾸지 않는다 */
function setTopic(kw) {
  const next = kw && state.topic !== kw ? kw : null;
  if (next === state.topic) return;
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.topic = next;
  if (next) state.kwNewOnly = false; // v3.4 — 두 필터를 겹치지 않게
  state.animateNext = true;
  haptic(10);
  render();
  animateFeedFade();
  restoreScroll();
  if (state.topic) {
    /* v4.5.3 — 주제 필터를 처음 누를 때만 1회 안내 (정렬은 그대로라는 걸 알려 준다) */
    if (!state.topicTipShown) {
      state.topicTipShown = true;
      storageSet(TOPIC_TIP_KEY, true);
      toast(`‘${state.topic}’ 글만 필터링했어요 · 정렬 유지`);
    } else {
      toast(`‘${state.topic}’ 관련 글 ${state.visibleIds.length}개만 모았어요`);
    }
  } else toast('전체 목록으로 돌아왔어요');
}

/* v3.4 — '내 키워드 새 글 N개' 필터 켜기/끄기 */
function toggleKwNew(force) {
  const next = typeof force === 'boolean' ? force : !state.kwNewOnly;
  if (next === state.kwNewOnly) return;
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.kwNewOnly = next;
  if (next) state.topic = null;
  state.animateNext = true;
  haptic(10);
  render();
  animateFeedFade();
  restoreScroll();
  if (state.kwNewOnly) toast(`관심 키워드 새 글 ${state.visibleIds.length}개만 모았어요`);
  else toast('전체 목록으로 돌아왔어요');
}

/* v5.0 — 내 취향 커뮤니티 우선 보기: 나머지 커뮤니티 접기/더 보기 */
function setTasteExpanded(expanded) {
  if (!state.taste || state.taste.length < TASTE_MIN) return;
  const next = !!expanded;
  if (state.tasteExpanded === next) return;
  state.tasteExpanded = next;
  /* 펼칠 때는 취향 글 뒤로 FEED_CHUNK 장이 보이도록 60의 배수로 끊어 올린다 (저장한 뒤 재실행해도 같은 카드 수로 복원) */
  if (next) {
    const need = (state.tasteCount || 0) + FEED_CHUNK;
    state.feedLimit = Math.max(state.feedLimit || FEED_CHUNK, Math.ceil(need / FEED_CHUNK) * FEED_CHUNK);
  }
  haptic(8);
  renderPreservingScroll();
  persistLastView();
  toast(next ? '다른 커뮤니티 글도 이어서 보여 드려요' : '내 취향 커뮤니티만 모아 볼게요');
}

/* v3.4 — ⚡ 지금 동시 화제 펼치기/접기 (재렌더 없이 제자리 토글 + 높이 FLIP 애니메이션) */
function toggleTrendExpanded() {
  const block = el.feed?.querySelector('.trend-block');
  if (!block) return;
  const before = block.getBoundingClientRect().height;
  state.trendExpanded = !state.trendExpanded;
  block.classList.toggle('is-expanded', state.trendExpanded);
  const btn = block.querySelector('[data-trend-toggle]');
  if (btn) {
    btn.setAttribute('aria-expanded', state.trendExpanded ? 'true' : 'false');
    btn.setAttribute('aria-label', state.trendExpanded ? '지금 화제 접기' : `지금 화제 전체 ${btn.dataset.count || ''}개 펼치기`);
    btn.title = state.trendExpanded ? '접기' : '지금 화제 전체 펼쳐 보기';
    const lbl = btn.querySelector('.trend-toggle-label');
    if (lbl) lbl.textContent = state.trendExpanded ? '접기' : `전체 ${btn.dataset.count || ''}개`;
  }
  if (!state.trendExpanded) syncTrendToggle();
  if (!reducedMotion() && typeof block.animate === 'function') {
    const after = block.getBoundingClientRect().height;
    if (Math.abs(after - before) > 1) {
      block.classList.add('is-animating');
      const anim = block.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      const done = () => block.classList.remove('is-animating');
      anim.onfinish = done;
      anim.oncancel = done;
    }
  }
  haptic(6);
}

/* ─────────────────────────── v3.2.1 다음 글 연속 보기 플로팅 바 (방법 A) ─────────────────────────── */

/** 현재 보이는 필터 결과 순서에서 anchor의 이전/다음 항목을 돌려준다 */
function neighborItems(anchorId) {
  const ids = state.visibleIds || [];
  const at = ids.indexOf(anchorId);
  if (at < 0) return { prev: null, next: null };
  return {
    prev: at > 0 ? findItem(ids[at - 1]) : null,
    next: at < ids.length - 1 ? findItem(ids[at + 1]) : null,
  };
}

function hideNextBar() {
  document.body.classList.remove('has-nextbar');
  if (!el.nextBar) return;
  el.nextBar.classList.remove('show');
  el.nextBar.setAttribute('aria-hidden', 'true');
  clearTimeout(state.nextBarHideTimer);
  // v3.3 — 닫힐 때도 부드럽게 사라진 뒤 숨긴다
  if (reducedMotion()) {
    el.nextBar.hidden = true;
  } else {
    state.nextBarHideTimer = setTimeout(() => {
      if (!el.nextBar.classList.contains('show')) el.nextBar.hidden = true;
    }, 200);
  }
}

/** 바의 이전/다음 타깃을 현재 필터 결과 기준으로 갱신하고, 대상이 없으면 조용히 닫는다 */
function updateNextBar() {
  if (!el.nextBar) return;
  const id = state.lastOpenedId;
  if (id == null || !(state.visibleIds || []).includes(id)) {
    if (id != null && !(state.visibleIds || []).includes(id)) state.lastOpenedId = null;
    hideNextBar();
    return;
  }
  const { prev, next } = neighborItems(id);
  if (!prev && !next) {
    hideNextBar();
    return;
  }
  el.nextBarPrev.hidden = !prev;
  el.nextBarNext.hidden = false;
  el.nextBarNext.classList.toggle('is-end', !next);
  el.nextBarNext.setAttribute('aria-disabled', next ? 'false' : 'true');
  if (prev) el.nextBarPrev.setAttribute('aria-label', `이전 글: ${prev.title}`);
  if (next) {
    el.nextBarDir.textContent = '다음 글 →';
    el.nextBarTitle.textContent = next.title;
    el.nextBarNext.setAttribute('aria-label', `다음 글: ${next.title}`);
    el.nextBarNext.title = next.title;
  } else {
    el.nextBarDir.textContent = '마지막 글이에요';
    el.nextBarTitle.textContent = '';
    el.nextBarNext.setAttribute('aria-label', '마지막 글');
    el.nextBarNext.removeAttribute('title');
  }
  const wasHidden = el.nextBar.hidden;
  clearTimeout(state.nextBarHideTimer);
  el.nextBar.hidden = false;
  el.nextBar.setAttribute('aria-hidden', 'false');
  document.body.classList.add('has-nextbar');
  if (wasHidden) {
    void el.nextBar.offsetWidth; // 시작 상태(opacity 0 · translateY 16px)를 먼저 확정해야 슬라이드 인 transition이 재생된다
    requestAnimationFrame(() => { if (!el.nextBar.hidden) el.nextBar.classList.add('show'); });
  } else {
    el.nextBar.classList.add('show');
  }
}

/** 카드를 눌러 원문을 연 직후: 읽음 기록 + '다음 글' 바 기준 위치 + 최근 본 글 히스토리 기록 */
function recordCardOpened(id) {
  if (!id) return;
  state.lastOpenedId = id;
  if (!state.readSet.has(id)) markRead(id);
  const item = findItem(id);
  if (item) { pushRecent(item); syncRecentBar(); }
  updateNextBar();
}

function openItemFromBar(id) {
  const item = findItem(id);
  if (!item) return;
  state.lastOpenedId = id;
  if (!state.readSet.has(id)) markRead(id);
  pushRecent(item);
  syncRecentBar();
  updateNextBar();
  haptic(10);
  trackPostClick(item, { tab: state.tab, theme: state.theme, via: 'nextbar' });
  /* v4.5.3 — 원문을 여는 순간 보던 위치를 저장 (재방문 복원용) */
  saveScroll();
  const url = item.url ? cleanUrl(item.url) : '';
  if (url && !openExternal(url)) window.open(url, '_blank', 'noopener,noreferrer');
}

function closeNextBar() {
  state.lastOpenedId = null;
  hideNextBar();
}

/* ─────────────────────────── 좌우 스와이프로 주제 칩 이동 (v3.1 · v4.7 주제 칩 기준) ─────────────────────────── */

/** 지금 탭에서 보이는 주제 칩 순서 — ['all', ...보이는 주제 id] */
function themeSwipeOrder() {
  const groups = filterGroups().themes;
  const ids = TOPIC_LIST.map((t) => t.id).filter((id) => groups.has(id) || id === state.theme);
  return ['all', ...ids];
}

/** dir = +1 이면 다음(오른쪽) 칩, -1 이면 이전(왼쪽) 칩 */
function canSwipeDir(dir) {
  if (state.tab === 'saved') return false;
  const order = themeSwipeOrder();
  const idx = order.indexOf(state.theme);
  return idx >= 0 && idx + dir >= 0 && idx + dir < order.length;
}

function swipeSite(dir) {
  if (state.tab === 'saved') return;
  const order = themeSwipeOrder();
  const idx = order.indexOf(state.theme);
  const next = order[idx + dir];
  if (next == null || next === state.theme) return; // 끝 칩에서는 변화 없음
  saveScroll();
  cancelInitialRestore();
  closeNextBar();
  state.theme = next;
  state.topic = null;
  state.kwNewOnly = false;
  state.animateNext = true;
  haptic(8);
  render();
  animateFeedSlide(dir);
  state.suppressClickUntil = Date.now() + 400; // 스와이프 직후 카드 링크 클릭이 튀지 않게 잠깐 막는다
  restoreScroll();
  trackThemeClick(next, { via: 'swipe', tab: state.tab });
}

function animateFeedSlide(dir) {
  if (!el.feed || reducedMotion()) return;
  el.feed.classList.remove('slide-next', 'slide-prev', 'fade-swap');
  el.feed.style.transition = '';
  el.feed.style.transform = '';
  el.feed.style.opacity = '';
  void el.feed.offsetWidth; // 애니메이션 재생용 리플로우
  el.feed.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
  clearTimeout(state.slideTimer);
  state.slideTimer = setTimeout(() => el.feed.classList.remove('slide-next', 'slide-prev'), 300);
}

function bindSwipeNavigation() {
  const EXCLUDE = 'button, a:not(.card-hit), input, label, select, textarea, .header, .dock, .chips-wrap, .trend-block, .trend-row, .nextbar, .sheet-backdrop, .sheet, #onboarding, .toast, .new-pill, .ptr';
  const DRAG_START = 10;       // 가로 판정 최소 |dx| px
  const VERT_START = 18;       // 세로(PTR) 판정 최소 dy px
  const H_RATIO = 1.05;        // |dx| >= |dy| * 1.05 → 살짝 대각선이어도 가로로 인정
  const V_RATIO = 1.8;         // dy > |dx| * 1.8 → 뚜렷하게 아래로 당길 때만 세로
  const DIST_THRESHOLD = 60;   // 이만큼 끌면 넘김
  const FLICK_VEL = 0.35;      // v4.2 — px/ms: |v| > 0.35 빠른 플릭이면 짧게 끌어도 넘김
  const FLICK_MIN_DX = 24;
  const RUBBER = 0.25;         // 첫/마지막 칩 끝 러버밴드 저항
  const VEL_STALE_MS = 120;    // 마지막 이동 후 이만큼 멈췄으면 플릭 아님
  let startX = null;
  let startY = null;
  let tracking = false;
  let decided = null; // 'h' 가로 스와이프 | 'v' 세로
  let startedAt = 0;
  let lastX = 0;
  let lastT = 0;
  let vel = 0;        // px/ms
  let dragX = 0;      // 화면에 적용된 translateX (러버밴드 포함)

  const clearDragStyles = () => {
    if (!el.feed) return;
    el.feed.style.transition = '';
    el.feed.style.transform = '';
    el.feed.style.opacity = '';
  };

  const springBack = () => {
    if (!el.feed || reducedMotion()) { clearDragStyles(); return; }
    el.feed.style.transition = 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease';
    el.feed.style.transform = 'translate3d(0, 0, 0)';
    el.feed.style.opacity = '1';
    clearTimeout(swipeNav.springTimer);
    swipeNav.springTimer = setTimeout(clearDragStyles, 330);
  };

  const reset = () => {
    startX = startY = null;
    tracking = false;
    decided = null;
    dragX = 0;
    vel = 0;
    swipeNav.locked = false;
    swipeNav.axis = null;
    swipeNav.ptrAllowed = false;
  };

  document.addEventListener('touchstart', (e) => {
    swipeNav.locked = false;
    swipeNav.axis = null;
    swipeNav.ptrAllowed = false;
    tracking = false;
    decided = null;
    startX = startY = null;
    dragX = 0;
    vel = 0;
    if (state.onboardingOpen || state.loading || state.tab === 'saved') return;
    if (e.touches.length !== 1) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target || target.closest(EXCLUDE)) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    lastX = startX;
    lastT = Date.now();
    startedAt = lastT;
    tracking = true;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!tracking || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    const dx = x - startX;
    const dy = y - startY;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    /* v3.3.1 — 터치 축 잠금(Axis Lock): 초반 10px 이동에서 방향을 단 1회 확정.
       가로로 확정되는 순간 PTR 완전 차단(+ 표시 중이면 즉시 숨김) → touchend 까지 PTR 재진입 금지 */
    if (!swipeNav.axis) {
      if (ax >= DRAG_START && ax >= ay * H_RATIO) {
        swipeNav.axis = 'h';
        swipeNav.locked = true;
        decided = 'h';
        if (el.ptr) el.ptr.classList.remove('show', 'ready', 'loading');
      } else if (ay >= VERT_START && ay > ax * V_RATIO) {
        swipeNav.axis = 'v';
        swipeNav.ptrAllowed = window.scrollY <= 0 && dy >= VERT_START;
        decided = 'v';
        tracking = false;
        return; // 세로: 가로 스와이프는 포기, PTR(조건 충족 시)만 허용
      } else {
        return; // 데드존 또는 방향 미확정 — 다음 이동에서 한 번만 다시 판정
      }
    }
    if (decided !== 'h') return;
    if (e.cancelable) e.preventDefault(); // 가로 드래그 중 세로 스크롤 방지
    // 실시간 손가락 추적: 피드를 1:1 translateX, 첫/끝 칩 끝에서는 0.25x 러버밴드 저항
    const dir = dx < 0 ? 1 : -1;
    const atEdge = !canSwipeDir(dir);
    dragX = atEdge ? dx * RUBBER : dx;
    const now = Date.now();
    const dtm = Math.max(1, now - lastT);
    vel = (x - lastX) / dtm;
    lastX = x;
    lastT = now;
    if (!reducedMotion() && el.feed) {
      el.feed.classList.remove('slide-next', 'slide-prev', 'fade-swap');
      el.feed.style.transition = 'none';
      el.feed.style.transform = `translate3d(${dragX.toFixed(1)}px, 0, 0)`;
      el.feed.style.opacity = String(Math.max(0.55, 1 - Math.abs(dragX) / 900).toFixed(3));
    }
  }, { passive: false });

  const finish = (e) => {
    if (!tracking || decided !== 'h') { reset(); return; }
    const t = e.changedTouches && e.changedTouches[0];
    let switchIt = false;
    let dir = 0;
    if (t) {
      const rawDx = t.clientX - startX;
      const rawDy = t.clientY - startY;
      const dt = Date.now() - startedAt;
      const curDir = rawDx < 0 ? 1 : -1;
      const releaseVel = (Date.now() - lastT > VEL_STALE_MS) ? 0 : vel;
      const isFlick = Math.abs(releaseVel) >= FLICK_VEL && Math.abs(rawDx) >= FLICK_MIN_DX && Math.sign(releaseVel) === Math.sign(rawDx);
      const horiz = Math.abs(rawDx) >= Math.abs(rawDy) * 1.05;
      if (horiz && dt < 1200 && canSwipeDir(curDir) && (Math.abs(rawDx) >= DIST_THRESHOLD || isFlick)) {
        switchIt = true;
        dir = curDir;
      }
    }
    if (switchIt) {
      // 놓는 순간 스프링 이징(cubic-bezier(0.22,1,0.36,1))으로 다음 커뮤니티 슬라이드 인 (vibrate(8) 포함)
      clearDragStyles();
      swipeSite(dir);
    } else {
      // 거리·속도가 모자라거나 끝 칩 러버밴드 → 제자리로 스프링 복귀
      springBack();
    }
    reset();
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', () => {
    if (decided === 'h') springBack();
    reset();
  }, { passive: true });
}

/** v4.8 — 미니 pill(↑N) 탭: 맨 위로 + 최신 피드 갱신 + 토스트 1회 */
async function applyNewPosts() {
  const fresh = new Set(state.newIds);
  acknowledgeNew(true);
  state.scrollMem.set(viewKey(), 0);
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  const res = await loadFeed();
  for (const id of state.newIds) fresh.add(id);
  acknowledgeNew(true);
  if (res.ok || res.kept) renderPreservingScroll();
  toast(res.ok || res.busy ? `새 글 ${fresh.size}개를 불러왔어요` : '이전 목록을 표시하고 있어요');
}

async function refresh() {
  if (state.loading) return;
  el.refreshBtn.classList.add('spinning');
  el.refreshBtn.disabled = true;
  /* v4.3 — 직전에 들고 있던 글 id(prevIds)와 새 feed.json을 비교 → 새 글 N개 · 파란 점 ● */
  const prevIds = new Set((state.feed?.items || []).map((it) => it.id));
  const res = await loadFeed();
  let added = [];
  if (res.ok) {
    added = (state.feed?.items || []).filter((it) => !prevIds.has(it.id)).map((it) => it.id);
    state.refreshNewIds = new Set(added); // 다음 새로고침 전까지 유지
  }
  if (res.ok || res.kept) renderPreservingScroll();
  if (res.ok) {
    const places = siteList().length;
    toast(added.length
      ? `방금 ${places}곳 다 훑었어요 · 새 글 ${added.length}개`
      : `방금 ${places}곳 다 훑었어요 · 최신 상태예요`);
  } else if (res.kept) toast('이전 목록을 표시하고 있어요');
  else toast('피드를 불러오지 못했어요');
  setTimeout(() => {
    el.refreshBtn.classList.remove('spinning');
    el.refreshBtn.disabled = false;
  }, 350);
}

/** 앱 복귀·탭 전환 시 조용한 자동 재조회 (15초 쓰로틀) */
async function autoRefresh() {
  if (state.loading || !state.feed) return;
  if (Date.now() - state.lastFetchAt < 15000) return;
  const res = await loadFeed();
  if (res.ok || res.kept) renderPreservingScroll();
  restoreScroll();
}

/* ─────────────────────────── 온보딩 / 설정 시트 ─────────────────────────── */

function renderOnbSites() {
  const all = siteList();
  el.onbSites.innerHTML = all.map((s) => {
    const on = state.onbSelected.has(s.id);
    const color = SITE_COLORS[s.id] || '#8B95A1';
    return `<button class="onb-site" type="button" data-onb-site="${esc(s.id)}" aria-pressed="${on}">
      <i class="onb-dot" style="--c:${color}"></i>
      <span class="onb-name">${esc(s.name)}</span>
      <span class="onb-check" aria-hidden="true">${ICON.check}</span>
    </button>`;
  }).join('');
  renderOnbCount();
}

/** v5.0 — 관심 커뮤니티(내 취향) 선택 수 안내 · 첫 실행은 3곳 이상 골라야 시작 버튼이 열린다 */
function renderOnbCount() {
  const n = state.onbSelected.size;
  const first = state.onboardingMode === 'first';
  const ok = n >= TASTE_MIN && n <= TASTE_MAX;
  if (el.onbCount) {
    el.onbCount.textContent = `${n}/${TASTE_MAX}곳 선택`;
    el.onbCount.classList.toggle('is-ok', ok);
  }
  if (first) {
    if (el.onbStart) el.onbStart.disabled = n < TASTE_MIN;
    if (el.onbHint) {
      el.onbHint.hidden = n >= TASTE_MIN;
      if (n < TASTE_MIN) el.onbHint.textContent = `${TASTE_MIN}곳 이상 골라 주세요 (최대 ${TASTE_MAX}곳)`;
    }
  } else if (el.onbHint && el.onbHint.hidden === false && (n === 0 || ok)) {
    el.onbHint.hidden = true;   // 설정 모드: 0곳(전체 보기) 또는 3~5곳이면 안내를 녹는다
  }
}

function openOnboarding(mode = 'settings') {
  const isFirst = mode !== 'settings';
  const fresh = mode === 'first';
  state.onboardingMode = mode;
  state.onboardingOpen = true;

  /* v5.0 — 이 시트의 28곳 선택은 '내 취향(3~5곳)' — 첫 실행은 빈 선택으로 시작, 설정은 저장된 취향을 불러온다 */
  state.onbSelected = new Set(fresh ? [] : (Array.isArray(state.taste) ? state.taste : []));
  el.onbHideSensitive.checked = fresh ? true : state.hideSensitive;
  if (el.hideSensitive) el.hideSensitive.checked = state.hideSensitive;

  el.onbTitle.textContent = isFirst ? '관심 있는 커뮤니티를 골라 주세요' : '설정';
  el.onbDesc.innerHTML = isFirst
    ? `3~5곳만 골라 두면 홈 맨 위에 먼저 모아 보여 드려요.<br>나머지 ${siteList().length}곳은 접어 두고 필요할 때 펼쳐 볼 수 있어요.`
    : '화면과 필터를 설정할 수 있어요.';
  el.onbStart.textContent = isFirst ? '선택 완료' : '저장하고 닫기';
  if (el.onbStart) el.onbStart.disabled = isFirst;
  el.onbSkip.hidden = !isFirst;
  el.onbSkip.textContent = mode === 'test' ? '닫기' : `건너뛰기 · 전체 ${siteList().length}곳 보기`;
  el.onbHint.hidden = true;
  if (el.onbSitesH) el.onbSitesH.hidden = isFirst;   // 설정에서는 커뮤니티 선택 위에 제목 줄을 보여 준다
  if (el.onbSheet) el.onbSheet.classList.toggle('is-first', isFirst);   // 첫 실행: 카운터·버튼을 시트 아래에 고정하고 목록만 스크롤
  /* v4.0 — 설정 시트에서는 숨기기 스위치가 맨 위(setExtras)에 있으므로 아래쪽 중복 행은 숨긴다 */
  const onbHideRow = el.onbHideSensitive?.closest('.onb-row');
  if (onbHideRow) onbHideRow.hidden = !isFirst;

  /* v4.9.2 — 앱스토어 리뷰 버튼은 설정 모드에서만 보여 준다 */
  if (el.reviewSec) el.reviewSec.hidden = isFirst;

  /* v3.2 — 글씨 크기·키워드·읽음 초기화는 설정 시트에서만, 커뮤니티 선택 위에 보여 준다
     v5.0 — 커뮤니티 선택 위 제목줄(onbSitesH)도 세트와 함께 움직인다 */
  if (el.setExtras) {
    el.setExtras.hidden = isFirst;
    const anchor = el.onbSitesH && el.onbSitesH.parentNode === el.onbSheet ? el.onbSitesH : el.onbSites;
    if (!isFirst && anchor && el.setExtras.parentNode === el.onbSheet && el.setExtras.nextElementSibling !== anchor) {
      el.onbSheet.insertBefore(el.setExtras, anchor);
    }
    if (!isFirst) {
      el.kwHighlightInput.value = '';
      el.kwMuteInput.value = '';
      renderKeywordChips();
      renderFontSeg();
      renderThemeSeg();
      renderReadCount();
      renderHiddenFoot();
    }
  }
  renderOnbSites();

  if (!isFirst) el.onbSheet.scrollTop = 0;

  resetSheetMotion(el.onboarding);
  el.onboarding.classList.remove('is-open');
  el.onboarding.hidden = false;
  lockBodyScroll();
  requestAnimationFrame(() => {
    el.onboarding.classList.add('is-open');
    el.onbSheet.focus({ preventScroll: true });
  });
}

function closeOnboarding(vy = 0) {
  if (!el.onboarding || el.onboarding.hidden || el.onboarding._closing) return;
  state.onboardingOpen = false;
  dismissSheet(el.onboarding, typeof vy === 'number' ? vy : 0, () => unlockBodyScroll(), () => {
    state.onboardingOpen = true;   // 닫힘 중 재드래그로 잡으면 상태 복구
  });
}

function applyOnboarding({ skip = false } = {}) {
  const allIds = siteList().map((s) => s.id);
  let ids = [];
  if (skip) {
    if (state.onboardingMode === 'test') {
      closeOnboarding();
      return;
    }
    ids = [];   // 건너뛰기 = 내 취향 없이 전체 28곳을 한 목록으로
    state.hideSensitive = true;
    el.onbHideSensitive.checked = true;
  } else {
    ids = allIds.filter((id) => state.onbSelected.has(id));
    const fresh = state.onboardingMode === 'first';
    if (fresh ? (ids.length < TASTE_MIN || ids.length > TASTE_MAX) : (ids.length > 0 && (ids.length < TASTE_MIN || ids.length > TASTE_MAX))) {
      el.onbHint.hidden = false;
      el.onbHint.textContent = fresh
        ? `${TASTE_MIN}곳 이상 ${TASTE_MAX}곳 이하로 골라 주세요`
        : `${TASTE_MIN}곳 이상 골라 주세요 · 모두 해제하고 저장하면 전체 보기`;
      haptic(6);
      return;
    }
    /* v4.0 — 설정 시트의 스위치(#hideSensitive)가 기준 · 첫 실행 모드는 기존 행 기준 */
    state.hideSensitive = state.onboardingMode === 'settings' ? (el.hideSensitive?.checked ?? state.hideSensitive) : el.onbHideSensitive.checked;
  }

  /* v5.0 — 고른 3~5곳은 '내 취향'으로 저장(홈 우선 표시 + 나머지 접기) · 건너뛰기/전체 해제는 null(전체 목록) */
  state.taste = ids.length ? ids : null;
  state.tasteExpanded = false;
  el.hideSensitive.checked = state.hideSensitive;
  el.onbHideSensitive.checked = state.hideSensitive;
  if (state.site !== 'all' && !enabledSiteIds().includes(state.site)) state.site = 'all';
  persistPrefs();
  storageSet(ONBOARD_KEY, { done: true, at: Date.now() });
  state.onboarded = true;

  const wasSettings = state.onboardingMode === 'settings';
  closeOnboarding();
  state.animateNext = true;
  render();
  haptic(10, 'success');
  toast(wasSettings
    ? (state.taste ? '내 취향을 저장했어요' : '전체 커뮤니티를 한 목록으로 보여 드려요')
    : (state.taste ? '내 취향으로 홈을 정리했어요' : `전체 ${allIds.length}곳으로 시작해요`));
}

/* v4.6.4 — Android 뒤로가기 스택: 열린 시트(커뮤니티·카드 액션·설정/온보딩) → 전체 TOP 홈 탭. 처리했으면 true */
window.__appBack = function appBack() {
  if (el.onboarding && !el.onboarding.hidden) {
    if (state.onboardingOpen) {
      if (state.onboardingMode === 'first') applyOnboarding({ skip: true });
      else closeOnboarding();
    }
    return true;   // 닫힘 애니메이션 중이어도 true — 앱을 내리거나 탭을 바꾸지 않는다
  }
  for (const kind of ['theme', 'site']) {
    if (filterSheetEl(kind) && !filterSheetEl(kind).hidden) {
      closeFilterSheet(kind);
      return true;
    }
  }
  if (el.actionSheet && !el.actionSheet.hidden) {
    if (state.menuId) closeActionSheet();
    return true;
  }
  const home = document.querySelector('.tab[data-tab="all"]');
  if (home && !home.classList.contains('is-active')) { home.click(); return true; }
  return false;
};

/* ─────────────────────────── 당겨서 새로고침 ─────────────────────────── */

function bindPullToRefresh() {
  const THRESHOLD = 60; // 표시 이동 거리(px) — 손가락 이동 약 120px
  const MAX = 92;
  const VERT_START = 18; // 뚜렷하게 아래로 당긴 최소 dy
  const V_RATIO = 1.8;   // dy > |dx| * 1.8 일 때만 PTR
  const DEADZONE = 24;   // 이만큼 내려갔을 때부터 PTR UI 표시 (데드존)
  let startX = null;
  let startY = null;
  let dist = 0;
  let pulling = false;

  const positionPtr = () => {
    const top = Math.round(el.header.getBoundingClientRect().bottom + 8);
    el.ptr.style.top = `${top}px`;
  };

  const paint = (d) => {
    el.ptr.classList.add('show');
    el.ptr.classList.toggle('ready', d >= THRESHOLD);
    el.ptr.classList.remove('loading');
    el.ptrText.textContent = d >= THRESHOLD ? '놓으면 업데이트' : '당겨서';
    const shift = Math.min(d * 0.5, 34);
    el.feed.style.transform = shift ? `translateY(${shift}px)` : '';
  };

  const hidePtrUI = () => el.ptr.classList.remove('show', 'ready', 'loading');

  const reset = (keepFeed = false) => {
    startX = null;
    startY = null;
    dist = 0;
    pulling = false;
    hidePtrUI();
    if (!keepFeed) {
      el.feed.style.transition = 'transform .2s ease';
      el.feed.style.transform = '';
      setTimeout(() => { el.feed.style.transition = ''; }, 220);
    }
  };

  document.addEventListener('touchstart', (e) => {
    startX = null;
    startY = null;
    dist = 0;
    pulling = false;
    if (state.onboardingOpen || state.loading || e.touches.length !== 1) return;
    if (swipeNav.locked || swipeNav.axis === 'h') return; // 가로 확정 제스처엔 PTR 금지
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    /* v3.3.1 — 가로 스와이프로 확정된 제스처: PTR 완전 차단 + 표시 중이면 즉시 숨김 (touchend 까지 재진입 금지) */
    if (swipeNav.axis === 'h' || swipeNav.locked) {
      if (pulling || el.ptr.classList.contains('show')) {
        hidePtrUI();
        startX = null;
        startY = null;
        dist = 0;
        pulling = false;
      }
      return;
    }
    if (startY == null || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    const dx = x - startX;
    const dy = y - startY;
    if (!pulling) {
      // 뚜렷하게 아래로 당길 때만 PTR 시작: scrollY <= 0 && dy >= 18 && dy > |dx| * 1.8
      if (!(window.scrollY <= 0 && dy >= VERT_START && dy > Math.abs(dx) * V_RATIO)) return;
      pulling = true;
    }
    if (window.scrollY > 0) { reset(); return; }
    if (e.cancelable) e.preventDefault();
    if (dy < DEADZONE) return; // 데드존: 24px 이상 내려갔을 때부터 PTR UI 표시
    dist = Math.min(MAX, dy * 0.5);
    el.feed.style.transition = 'none';
    positionPtr();
    paint(dist);
  }, { passive: false });

  const finish = async () => {
    if (startY == null) return;
    // 세로로 당기지 않았으면(가로 스와이프·탭 등) 피드 스타일은 스와이프가 관리하므로 건드리지 않는다
    if (!pulling) { startX = null; startY = null; dist = 0; return; }
    const ready = dist >= THRESHOLD;
    if (!ready) { reset(); return; }
    startX = null;
    startY = null;
    pulling = false;
    dist = 0;
    haptic(10, 'impact');
    el.ptr.classList.add('show', 'loading');
    el.ptr.classList.remove('ready');
    el.ptrText.textContent = '업데이트 중…';
    el.feed.style.transition = 'transform .2s ease';
    el.feed.style.transform = 'translateY(20px)';
    await refresh();
    setTimeout(() => reset(), 220);
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', () => reset(), { passive: true });
}

/* ─────────────────────────── v4.6.5 Apple-design: pointerdown 즉시 눌림 피드백 ───────────────────────────
 * :active·click 지연을 기다리지 않고 pointerdown 시점에 .is-pressing 을 붙이고
 * pointerup·pointercancel·pointerleave·스크롤(8px 이동)에서 즉시 뗀다. */

const PRESS_FEEDBACK_SEL = 'button, a, [role="button"], [role="tab"], .card, .chip, .tab, .site-cell, .action-item, .onb-site';
function bindPressFeedback() {
  let pressed = null;   // { el, id, x, y, scroll }
  const clear = () => {
    if (!pressed) return;
    if (pressed.el) pressed.el.classList.remove('is-pressing');
    pressed = null;
  };
  const pick = (target) => {
    if (!(target instanceof Element)) return null;
    const card = target.closest('.card');
    if (card && !target.closest('button')) return card;   // 카드 탭 — 카드 전체가 눌림
    const el2 = target.closest(PRESS_FEEDBACK_SEL);
    if (!el2) return null;
    if (el2.disabled || el2.getAttribute('aria-disabled') === 'true') return null;
    return el2;
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el2 = pick(e.target);
    if (!el2) return;
    clear();
    pressed = { el: el2, id: e.pointerId, x: e.clientX, y: e.clientY, scroll: window.scrollY };
    el2.classList.add('is-pressing');   // pointerdown 즉시 (click·:active 지연 0)
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!pressed || e.pointerId !== pressed.id) return;
    if (Math.abs(e.clientX - pressed.x) > 8 || Math.abs(e.clientY - pressed.y) > 8 || Math.abs(window.scrollY - pressed.scroll) > 2) clear();
  }, { passive: true });
  document.addEventListener('pointerup', clear, { passive: true });
  document.addEventListener('pointercancel', clear, { passive: true });
  document.addEventListener('pointerleave', clear, { passive: true });
  window.addEventListener('scroll', clear, { passive: true });
  window.addEventListener('blur', clear);
}

/* ─────────────────────────── v4.2 바텀시트 드래그로 닫기 ─────────────────────────── */

/** v4.6.5 — 손잡이 드래그(Apple-design 물리): 1:1 추적 · 위로 밀면 고무줄(|dy|^0.7) ·
 *  놓는 순간 최근 120ms(4~6표본) 속도(px/s)를 Apple 감속 투영(project)으로 정지 위치 예상 →
 *  `현재 Y + project(vy) > 닫힘 임계값` 또는 빠른 플릭(vy > 700px/s)이면 닫힘, 아니면 스프링 복귀.
 *  복귀/닫힘은 릴리즈 속도를 이어받는 1D 스프링 rAF(damping 1.0, 던진 복귀만 0.9) ·
 *  닫힘·복귀 애니 중에도 pointerdown 으로 잡아 m42 현재 Y 에서 점프 없이 이어서 드래그(인터럽트). */
function bindSheetDrag() {
  const CLOSE_RATIO = 0.22;      // 시트 높이 대비 닫힘 임계값
  const MIN_CLOSE_PX = 90;
  const FLICK_VY = 700;          // px/s (아래로 +) — 빠른 플릭은 짧게 끌어도 닫힘
  const VEL_WINDOW_MS = 120;     // 속도 계산 윈도우
  const MAX_SAMPLES = 6;
  const VEL_STALE_MS = 90;       // 마지막 이동 후 이만큼 멈췄으면 속도 0
  const sheets = [
    { backdrop: el.themeSheet, close: (vy) => closeFilterSheet('theme', vy), onCatch: () => { state.filterSheet = 'theme'; } },
    { backdrop: el.siteSheet, close: (vy) => closeFilterSheet('site', vy), onCatch: () => { state.filterSheet = 'site'; } },
    { backdrop: el.actionSheet, close: (vy) => closeActionSheet(vy), onCatch: () => { /* closeActionSheet 의 onCatch 가 menuId 복구 */ } },
    { backdrop: el.onboarding, close: (vy) => (state.onboardingMode === 'first' ? applyOnboarding({ skip: true }) : closeOnboarding(vy)) },
  ];
  for (const { backdrop, close, onCatch } of sheets) {
    if (!backdrop) continue;
    const sheet = backdrop.querySelector('.sheet');
    if (!sheet) continue;
    let drag = null;

    const sampleVel = (d, now) => {   // px/s (아래로 +)
      const s = d.samples;
      if (s.length < 2 || now - s[s.length - 1].t > VEL_STALE_MS) return 0;
      const first = s[0], last = s[s.length - 1];
      const dt = last.t - first.t;
      if (dt < 8) return 0;
      return ((last.y - first.y) / dt) * 1000;
    };

    sheet.addEventListener('pointerdown', (e) => {
      if (backdrop.hidden || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const closing = !!backdrop._closing;            // 닫힘 스프링 진행 중
      const animating = !!sheet._anim;                // 닫힘 또는 복귀 스프링 진행 중
      const caught = closing || animating;
      if (!caught && !target.closest('.sheet-grab')) return;   // 평상시: 손잡이에서만
      if (!caught) {
        let node = target;                                           // 내부 스크롤 최상단일 때만 허용
        while (node && node !== sheet) {
          if (node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 0) return;
          node = node.parentElement;
        }
        if (sheet.scrollTop > 0) return;
      }
      if (e.cancelable) e.preventDefault();   // 네이티브 드래그·선택 시작 방지
      const now = performance.now();
      const baseY = sheetYNow(sheet);
      if (caught) {
        // 진행 중인 rAF 스프링·CSS 전환을 즉시 취소하고 m42 현재 화면 Y 에서 새 드래그 시작 (점프 0)
        cancelSheetAnim(sheet);
        clearTimeout(backdrop._closeTimer);
        backdrop._closeTimer = 0;
        backdrop._closing = false;
        const cb = backdrop._onCatch;
        backdrop._onCatch = null;
        if (typeof cb === 'function') cb();
        if (typeof onCatch === 'function') onCatch();
        backdrop.classList.add('is-open');   // backdrop 딤 복원
      }
      drag = { id: e.pointerId, startY: e.clientY, baseY, y: baseY, caught, moved: 0, samples: [{ y: e.clientY, t: now }] };
      sheet.classList.add('is-dragging');
      sheet.style.transition = 'none';
      sheet.style.animation = 'none';
      sheet.style.opacity = '1';
      sheet.style.transform = `translateY(${baseY.toFixed(1)}px)`;
      try { sheet.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    });

    sheet.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const raw = e.clientY - drag.startY;
      const y = sheetRubber(drag.baseY + raw);
      drag.y = y;
      drag.moved = Math.max(drag.moved, Math.abs(raw));
      drag.samples.push({ y: e.clientY, t: now });
      while (drag.samples.length > MAX_SAMPLES || (drag.samples.length > 2 && now - drag.samples[0].t > VEL_WINDOW_MS)) drag.samples.shift();
      sheet.style.transform = `translateY(${y.toFixed(1)}px)`;
    });

    const finish = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag;
      drag = null;
      const now = performance.now();
      sheet.classList.remove('is-dragging');
      try { sheet.releasePointerCapture(d.id); } catch { /* 무시 */ }
      const vy = sampleVel(d, now);                          // px/s
      const h = sheet.offsetHeight;
      const closeLine = Math.max(MIN_CLOSE_PX, h * CLOSE_RATIO);
      const curY = d.y;
      const projected = curY + sheetProject(vy);             // Apple 감속 투영 정지 예상 위치
      const shouldClose = vy > FLICK_VY || projected > closeLine;
      if (d.moved > 6 || d.caught) sheet._suppressClickUntil = now + 350;
      if (shouldClose) {
        close(vy);                                           // 현재 m42 Y 에서 릴리즈 속도를 이어받아 닫힘
      } else if (reducedMotion()) {
        cancelSheetAnim(sheet);
        sheet.style.transition = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      } else {
        const flung = Math.abs(vy) >= 250;
        runSheetSpring(sheet, {
          from: curY, to: 0, velocity: vy, response: 0.34, damping: flung ? 0.9 : 1.0, kind: 'return',
          onDone: () => {   // 복귀 완료 — 인라인 정리 (is-open .sheet CSS = translateY(0) opacity 1)
            sheet.style.transition = ''; sheet.style.opacity = ''; sheet.style.transform = '';
          },
        });
      }
    };
    sheet.addEventListener('pointerup', finish);
    sheet.addEventListener('pointercancel', finish);
    sheet.addEventListener('dragstart', (e) => { if (drag) e.preventDefault(); });
    sheet.addEventListener('pointerleave', (e) => { if (drag && e.pointerId === drag.id && e.buttons === 0) finish(e); });
    // 드래그·인터럽트 직후의 클릭(버튼 오작동) 차단
    sheet.addEventListener('click', (e) => {
      if (sheet._suppressClickUntil && performance.now() < sheet._suppressClickUntil) {
        sheet._suppressClickUntil = 0;
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }
}

/* ─────────────────────────── v4.2 스크롤 연동 (--sy · 독 미세 반응 · 유리 ↑/↓ 버튼) ─────────────────────────── */

function bindScrollFx() {
  const root = document.documentElement;
  const SHOW_Y = 800;        // ↑ — 이 아래로 내려갔을 때만
  const DOWN_SHOW_Y = 300;   // ↓ — 이 아래로 내려갔을 때만
  const NEAR_BOTTOM = 400;   // ↓ — 맨 아래까지 이만큼(px)은 남았을 때만 (바닥 근처 제외)
  const UP_SHOW = 8;         // 위로 이만큼(px) 오르면 ↑ 등장
  const DOWN_SHOW = 8;       // 아래로 이만큼(px) 내리면 ↓ 등장
  const DOCK_BACK = 6;       // 위로 이만큼(px) 오르면 독 즉시 복귀
  const HIDE_DELAY = 1500;   // 멈추고 1.5초 뒤 fade-out
  let lastY = Math.max(0, window.scrollY || 0);
  let upDist = 0;
  let downDist = 0;
  let raf = 0;
  let hideTimer = 0;
  let shown = false;
  let dir = 'up';            // 버튼 아이콘 방향 — 'up' | 'down' (같은 버튼 1개, 한 번에 하나만)
  let hdCollapsed = false;   // v4.3 — 헤더 상태줄이 접힌(--sy>0.5) 동안 보이지 않는 정렬 토글 탭 차단

  const hide = () => {
    clearTimeout(hideTimer);
    hideTimer = 0;
    if (!shown) return;
    shown = false;
    el.backTopBtn?.classList.remove('show');
    el.backTopBtn?.setAttribute('aria-hidden', 'true');
    if (el.backTopBtn) el.backTopBtn.tabIndex = -1;
  };

  /* 1.5초 정지 후 fade-out — 스크롤이 멈췄으니 이동 거리 누적도 초기화 (다음 8px 부터 다시 인정) */
  const hideAfterStop = () => {
    upDist = 0;
    downDist = 0;
    hide();
  };

  /** next: 'up' | 'down' — 아이콘·aria-label 만 바꿔 같은 버튼 하나를 보여 준다 */
  const show = (next) => {
    if (!el.backTopBtn) return;
    if (dir !== next) {
      dir = next;
      el.backTopBtn.dataset.dir = next;
      const label = next === 'down' ? '맨 아래로' : '맨 위로';
      el.backTopBtn.setAttribute('aria-label', label);
      el.backTopBtn.title = label;
    }
    if (!shown) {
      shown = true;
      el.backTopBtn.classList.add('show');
      el.backTopBtn.setAttribute('aria-hidden', 'false');
      el.backTopBtn.tabIndex = 0;
    }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideAfterStop, HIDE_DELAY);
  };

  const paint = () => {
    raf = 0;
    const y = Math.max(0, window.scrollY || 0);
    const dy = y - lastY;
    /* --sy: 0~60px 구간을 0~1로 보간 (CSS — 헤더 collapse·헤어라인) */
    const sy = Math.min(1, Math.max(0, y / 60));
    root.style.setProperty('--sy', sy.toFixed(3));
    const collapse = sy > 0.5;
    if (collapse !== hdCollapsed) {
      hdCollapsed = collapse;
      root.classList.toggle('hd-collapsed', collapse);
    }
    if (dy > 0) {
      upDist = 0;
      downDist += dy;
      if (downDist >= 2 && el.dock) el.dock.classList.add('is-down');
      /* 아래로 스크롤: ↑ 는 즉시 내려가고, 맨 아래까지 400px 넘게 남았을 때만 ↓ 로 전환 */
      const remain = (document.documentElement.scrollHeight || 0) - window.innerHeight - y;
      if (y > DOWN_SHOW_Y && remain > NEAR_BOTTOM && downDist >= DOWN_SHOW) show('down');
      else hide();
    } else if (dy < 0) {
      downDist = 0;
      upDist += -dy;
      if (upDist >= DOCK_BACK && el.dock) el.dock.classList.remove('is-down');
      /* 위로 스크롤: scrollY 800 초과 · 8px 이상 올라갔을 때만 ↑ 로 전환 */
      if (y > SHOW_Y && upDist >= UP_SHOW) show('up');
      else hide();
    }
    if (y <= 0) {
      el.dock?.classList.remove('is-down');
      hide();
    }
    lastY = y;
  };

  window.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(paint);
  }, { passive: true });

  el.backTopBtn?.addEventListener('click', () => {
    haptic(8);
    const toBottom = dir === 'down';
    hide();
    if (toBottom) {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' });
    } else {
      state.scrollMem.set(viewKey(), 0);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  });

  /* 테스트·외부에서 읽을 수 있게 현재 스크롤 상태 노출 */
  window.__otopScrollFx = { get shown() { return shown; }, get dir() { return dir; } };
}

/* ─────────────────────────── 초기화 ─────────────────────────── */

function bindEvents() {
  el.tabbar.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    const next = btn.dataset.tab;
    /* v4.5 — 같은 탭 재클릭: 필터·상태는 유지하고 맨 위로만 스크롤 */
    if (state.tab === next) {
      haptic(6);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    setTab(next);
  });

  /* v4.1 — 탭 누름(:active) 시 알약이 살짝 눌렸다(scale 0.94) 튕기는 햅틱 느낌 */
  const pillPressOn = (e) => { if (e.target.closest && e.target.closest('.tab')) el.dockPill?.classList.add('is-press'); };
  const pillPressOff = () => el.dockPill?.classList.remove('is-press');
  el.tabbar.addEventListener('pointerdown', pillPressOn, { passive: true });
  el.tabbar.addEventListener('pointerup', pillPressOff, { passive: true });
  el.tabbar.addEventListener('pointercancel', pillPressOff, { passive: true });
  el.tabbar.addEventListener('pointerleave', pillPressOff, { passive: true });
  window.addEventListener('resize', () => updateDockPill(null, { snap: true }), { passive: true });

  /* v4.8 — 상단 이중 필터: 버튼 → 시트 · × / pill → 개별 해제 · 모두 해제 · 0건 화면 '필터 초기화' */
  el.themeBtn.addEventListener('click', () => openFilterSheet('theme'));
  el.siteBtn.addEventListener('click', () => openFilterSheet('site'));
  const onFilterAction = (via) => (e) => {
    if (Date.now() < (state.suppressClickUntil || 0)) return;
    const clear = e.target.closest('[data-filter-clear]');
    if (clear) { clearFilter(clear.dataset.filterClear, via); return; }
    if (e.target.closest('[data-filter-reset]')) resetFilters();
  };
  el.filterBar.addEventListener('click', onFilterAction('button_x'));
  el.activeFilters.addEventListener('click', onFilterAction('pill'));
  el.feed.addEventListener('click', onFilterAction('empty'));
  for (const kind of ['theme', 'site']) {
    filterSheetEl(kind).addEventListener('click', (e) => {
      if (e.target === filterSheetEl(kind) || e.target.closest('[data-filter-close]')) { closeFilterSheet(kind); return; }
      const theme = e.target.closest('[data-theme-pick]');
      if (theme) { pickTheme(theme.dataset.themePick); return; }
      const site = e.target.closest('[data-site-pick]');
      if (site) pickSite(site.dataset.sitePick, 'off' in site.dataset);
    });
  }
  /* v4.0 — 카드 액션 시트 */
  el.actionCancel?.addEventListener('click', closeActionSheet);
  el.actionSheet?.addEventListener('click', (e) => {
    if (e.target === el.actionSheet) { closeActionSheet(); return; }
    const btn = e.target.closest('[data-sheet-action]');
    if (!btn) return;
    const id = state.menuId;
    const item = id ? findItem(id) : null;
    const kind = btn.dataset.sheetAction;
    if (kind === 'share') { closeActionSheet(); if (id) shareItem(id); return; }
    if (kind === 'bookmark') { closeActionSheet(); if (id) toggleBookmark(id); return; }
    if (kind === 'hide') { closeActionSheet(); if (id) hideItem(id); return; }
    if (kind === 'report') {
      closeActionSheet();
      const target = id ? findItem(id) : item;
      if (target) openReport(target);
      return;
    }
  });

  /* v3.5 — 좌상단 '오탑 오늘의탑' 로고 탭 → 전체 · 맨 위로 */
  el.brandHome?.addEventListener('click', goHome);

  /* ── v3.2.1 '지금 화제' 칩 필터 (칩은 피드 안에 렌더됨) ── */
  el.feed.addEventListener('click', (e) => {
    if (Date.now() < (state.suppressClickUntil || 0)) return;
    /* v4.6.1 — 분할 렌더 '더 보기' (60장씩 추가) */
    const feedMore = e.target.closest('[data-feed-more]');
    if (feedMore) {
      e.preventDefault();
      state.feedLimit = (state.feedLimit || FEED_CHUNK) + FEED_CHUNK;
      haptic(6);
      renderPreservingScroll();
      persistLastView();
      return;
    }
    /* v5.0 — 내 취향 우선: 나머지 커뮤니티 더 보기 / 접기 */
    const tasteMore = e.target.closest('[data-taste-more]');
    if (tasteMore) { e.preventDefault(); setTasteExpanded(true); return; }
    const tasteCollapse = e.target.closest('[data-taste-collapse]');
    if (tasteCollapse) { e.preventDefault(); setTasteExpanded(false); return; }
    /* v4.5 — 급상승 빈 상태의 '인기순으로 보기' 버튼 */
    const sortJump = e.target.closest('[data-sort-jump]');
    if (sortJump) { e.preventDefault(); applySortMode(sortJump.dataset.sortJump); return; }
    const clear = e.target.closest('[data-topic-clear]');
    if (clear) { e.preventDefault(); haptic(8); setTopic(null); return; }
    const tchip = e.target.closest('.trend-chip[data-topic]');
    if (tchip) { e.preventDefault(); setTopic(tchip.dataset.topic); return; }
    /* v3.4 — ⚡ 지금 화제 펼치기/접기 · 내 키워드 새 글 필터 */
    const trendToggle = e.target.closest('[data-trend-toggle]');
    if (trendToggle) { e.preventDefault(); toggleTrendExpanded(); return; }
    const mynewToggle = e.target.closest('[data-mynew-toggle]');
    if (mynewToggle) { e.preventDefault(); toggleKwNew(); return; }
    const mynewClear = e.target.closest('[data-mynew-clear]');
    if (mynewClear) { e.preventDefault(); haptic(8); toggleKwNew(false); return; }
    /* v3.5 — 홈 상단 최근 본 글 바 · 저장함 세그먼트 · 최근 본 글 히스토리 */
    const recentOpen = e.target.closest('[data-recent-open]');
    if (recentOpen) { e.preventDefault(); openRecentHistory(); return; }
    const recentClose = e.target.closest('[data-recent-close]');
    if (recentClose) { e.preventDefault(); state.recentBarClosed = true; haptic(8); renderPreservingScroll(); return; }
    const segBtn = e.target.closest('[data-saved-seg]');
    if (segBtn) { e.preventDefault(); setSavedSeg(segBtn.dataset.savedSeg); return; }
    const recentClear = e.target.closest('[data-recent-clear]');
    if (recentClear) {
      e.preventDefault();
      if (!state.recent.length) return;
      if (!window.confirm(`최근 본 글 기록 ${state.recent.length}건을 모두 삭제할까요?`)) return;
      state.recent = [];
      persistRecent();
      haptic(10);
      render();
      toast('최근 본 글 기록을 삭제했어요');
      return;
    }
  });

  /* ── v3.2.1 다음 글 플로팅 바 ── */
  el.nextBarPrev?.addEventListener('click', () => {
    const { prev } = neighborItems(state.lastOpenedId);
    if (prev) openItemFromBar(prev.id);
  });
  el.nextBarNext?.addEventListener('click', () => {
    const { next } = neighborItems(state.lastOpenedId);
    if (next) openItemFromBar(next.id);
  });
  el.nextBarClose?.addEventListener('click', () => {
    closeNextBar();
    haptic(8);
  });

  // 카드 원문 클릭은 캡처 단계에서 먼저 기록한다 (네이티브 브리지가 전파를 멈춰도 동작 · 웹은 버블 핸들러와 병행)
  document.addEventListener('click', (e) => {
    if (Date.now() < (state.suppressClickUntil || 0)) return;
    const hit = e.target instanceof Element ? e.target.closest('a[data-action="open"]') : null;
    if (!hit) return;
    const card = hit.closest('.card');
    if (card?.dataset.id) {
      saveScroll();
      recordCardOpened(card.dataset.id);
      const opened = findItem(card.dataset.id);
      if (opened) trackPostClick(opened, { tab: state.tab, theme: state.theme });
    }
    /* v3.5 — 최근 본 글 히스토리에서 다시 열면 그 글이 맨 위로 */
    const rid = hit.dataset?.recentId;
    if (rid) touchRecent(rid);
  }, true);

  /* v3.5 — 카드 메뉴 바깥을 누르면 메뉴를 닫는다 (v4.0: 액션 시트) */
  document.addEventListener('click', (e) => {
    if (!state.menuId) return;
    if (Date.now() < (state.suppressClickUntil || 0)) return; // 길게 누르기 직후 click 이 시트를 닫지 않게
    if (e.target instanceof Element && (e.target.closest('#actionSheet') || e.target.closest('[data-action="menu"]'))) return;
    closeActionSheet();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.menuId) closeActionSheet();
    if (e.key === 'Escape' && state.filterSheet) closeFilterSheet(state.filterSheet);
  });

  el.openSavedBtn.addEventListener('click', () => setTab('saved'));
  el.refreshBtn.addEventListener('click', () => { haptic(10); refresh(); });
  el.settingsBtn.addEventListener('click', () => openOnboarding('settings'));

  el.hideSensitive.addEventListener('change', () => {
    state.hideSensitive = el.hideSensitive.checked;
    persistPrefs();
    state.animateNext = true;
    render();
    animateFeedFade();
    toast(state.hideSensitive ? '정치 글 숨겼어요' : '정치 글도 다시 보여요');
  });

  el.clearSavedBtn.addEventListener('click', () => {
    if (!state.saved.size) return;
    if (!window.confirm(`저장한 글 ${state.saved.size}개를 모두 삭제할까요?`)) return;
    state.saved.clear();
    storageSet(SAVED_KEY, []);
    haptic(10);
    render();
    toast('저장함을 비웠어요');
  });

  el.newPostBtn.addEventListener('click', () => {
    haptic(10);
    applyNewPosts();
  });

  /* v4.0 — 카드 액션 시트(⋮) · 길게 누르기(500ms) */
  let lpTimer = null;
  let lpStart = null;
  const cancelLp = () => { clearTimeout(lpTimer); lpTimer = null; lpStart = null; };
  el.feed.addEventListener('pointerdown', (e) => {
    if (e.button != null && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button, .act-btn')) return;
    if (Date.now() < (state.suppressClickUntil || 0)) return;
    const card = e.target instanceof Element ? e.target.closest('.card') : null;
    if (!card?.dataset.id) return;
    cancelLp();
    lpStart = { x: e.clientX, y: e.clientY, id: card.dataset.id };
    lpTimer = setTimeout(() => {
      if (!lpStart) return;
      const id = lpStart.id;
      lpStart = null;
      lpTimer = null;
      state.suppressClickUntil = Date.now() + 450; // 길게 누르기 뒤 카드 링크 클릭 차단
      haptic(14);
      openActionSheet(id);
    }, 500);
  });
  el.feed.addEventListener('pointermove', (e) => {
    if (!lpStart) return;
    if (Math.abs(e.clientX - lpStart.x) > 10 || Math.abs(e.clientY - lpStart.y) > 10) cancelLp();
  });
  el.feed.addEventListener('pointerup', cancelLp);
  el.feed.addEventListener('pointercancel', cancelLp);
  el.feed.addEventListener('contextmenu', (e) => {
    if (e.target instanceof Element && e.target.closest('.card')) e.preventDefault();
  });
  window.addEventListener('scroll', cancelLp, { passive: true });

  el.feed.addEventListener('click', (e) => {
    if (Date.now() < (state.suppressClickUntil || 0)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    /* v4.0 — 카드 ⋮: 액션 시트(공유·저장·숨기기·신고) */
    const menuBtn = e.target.closest('[data-action="menu"]');
    if (menuBtn) {
      e.preventDefault();
      const card = menuBtn.closest('.card');
      if (!card) return;
      if (state.menuId === card.dataset.id) closeActionSheet();
      else openActionSheet(card.dataset.id);
      return;
    }
    const hideBtn = e.target.closest('[data-action="hide-post"]');
    if (hideBtn) {
      e.preventDefault();
      const card = hideBtn.closest('.card');
      if (card?.dataset.id) hideItem(card.dataset.id);
      return;
    }
    const reportBtn = e.target.closest('[data-action="report-post"]');
    if (reportBtn) {
      e.preventDefault();
      const card = reportBtn.closest('.card');
      const item = card?.dataset.id ? findItem(card.dataset.id) : null;
      if (item) openReport(item);
      else { state.menuId = null; renderPreservingScroll(); }
      return;
    }
    const bm = e.target.closest('[data-action="bookmark"]');
    if (bm) {
      e.preventDefault();
      const card = bm.closest('.card');
      if (card) toggleBookmark(card.dataset.id);
      return;
    }
    const share = e.target.closest('[data-action="share"]');
    if (share) {
      e.preventDefault();
      const card = share.closest('.card');
      if (card) shareItem(card.dataset.id);
      return;
    }
    const openHit = e.target.closest('[data-action="open"]');
    if (openHit) {
      const card = openHit.closest('.card');
      if (card && card.dataset.id) recordCardOpened(card.dataset.id);
      const href = openHit.getAttribute('href');
      if (href && href !== '#' && openExternal(href)) e.preventDefault();
    }
  });

  /* v3.5 — 설정: 화면 모드 · 숨긴 글 되돌리기 */
  el.themeSeg?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-opt]');
    if (!btn) return;
    applyTheme(btn.dataset.themeOpt);
    haptic(5);
  });
  el.hiddenResetBtn?.addEventListener('click', resetHidden);

  /* ── v3.2 설정 시트: 글씨 크기 · 키워드 · 읽음 초기화 ── */
  el.fontSeg?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-font-opt]');
    if (!btn) return;
    applyFontScale(btn.dataset.fontOpt);
    haptic(5);
  });
  /* v4.3 — 상태줄 오른쪽 인기순 | 최신순 */
  el.sortSeg?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sort-opt]');
    if (!btn) return;
    applySortMode(btn.dataset.sortOpt);
  });
  bindKeywordInput(el.kwHighlightInput, el.kwHighlightAdd, 'highlight');
  bindKeywordInput(el.kwMuteInput, el.kwMuteAdd, 'mute');
  for (const wrap of [el.kwHighlightChips, el.kwMuteChips]) {
    wrap?.addEventListener('click', (e) => {
      const x = e.target.closest('.kw-x');
      if (!x) return;
      removeKeyword(x.dataset.kwKind, Number(x.dataset.kwIdx));
    });
  }
  el.readResetBtn?.addEventListener('click', resetReadHistory);

  // 창을 떠닐 때 보던 위치를 기억 → 돌아오면 그 자리 그대로 (이어보기)
  // v4.5.3 — 앱을 완전히 닫았다 열어도 복원되도록 마지막 탭·정렬·스크롤을 250ms 간격으로 저장
  window.addEventListener('scroll', () => {
    if (state.leaving) return;
    const y = Math.max(0, Math.round(window.scrollY || 0));
    state.scrollMem.set(viewKey(), y);
    const now = Date.now();
    if (now - state.lastViewPersistAt >= 250) {
      state.lastViewPersistAt = now;
      persistLastView(y);
    }
  }, { passive: true });

  // 온보딩 / 설정 시트 (v5.0 — 관심 커뮤니티 3~5곳 선택 · 최대 5곳)
  el.onbSites.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-onb-site]');
    if (!btn) return;
    const id = btn.dataset.onbSite;
    if (state.onbSelected.has(id)) state.onbSelected.delete(id);
    else if (state.onbSelected.size >= TASTE_MAX) {
      haptic(6);
      toast(`관심 커뮤니티는 최대 ${TASTE_MAX}곳까지 고를 수 있어요`);
      return;
    } else state.onbSelected.add(id);
    btn.setAttribute('aria-pressed', state.onbSelected.has(id) ? 'true' : 'false');
    haptic(5);
    renderOnbCount();
  });
  el.onbStart.addEventListener('click', () => applyOnboarding());
  el.onbSkip.addEventListener('click', () => applyOnboarding({ skip: true }));
  /* v4.5 — 설정 시트 우상단 × 닫기 (커뮤니티 선택 시트와 통일) */
  el.onbClose?.addEventListener('click', () => {
    haptic(6);
    if (state.onboardingMode === 'first') applyOnboarding({ skip: true });
    else closeOnboarding();
  });
  el.onboarding.addEventListener('click', (e) => {
    if (e.target !== el.onboarding) return;
    if (state.onboardingMode === 'settings') closeOnboarding();
    else if (state.onboardingMode === 'test') closeOnboarding();
    else applyOnboarding({ skip: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.onboardingOpen) {
      if (state.onboardingMode === 'first') applyOnboarding({ skip: true });
      else closeOnboarding();
    }
  });

  window.addEventListener('resize', () => {
    if (state.newIds.size) updateNewPill();
    updateTabIndicator();
    syncTrendToggle();
  });

  // 앱 복귀 / 화면 전환 시 자동 재조회, 백그라운드 진입 시 확인 처리
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      autoRefresh();
      restoreScroll();
      state.leaving = false;
      updateNextBar(); // 원문 보고 돌아오면 '다음 글' 바를 다시 보여 준다
      toastReturnedIfRestored();
    } else {
      state.leaving = true;
      saveScroll();
      acknowledgeNew(true);
      markVisitNow(); // v3.4 — 이번 방문(마지막 열람) 시각 저장
    }
  });
  window.addEventListener('pagehide', () => {
    state.leaving = true;
    saveScroll();
    markVisitNow();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted || state.leaving) {
      autoRefresh();
      restoreScroll();
      state.leaving = false;
      updateNextBar();
      toastReturnedIfRestored();
    }
  });
  try {
    window.Capacitor?.Plugins?.App?.addListener?.('appStateChange', ({ isActive }) => {
      if (isActive) {
        autoRefresh();
        restoreScroll();
        state.leaving = false;
        updateNextBar();
        toastReturnedIfRestored();
      } else {
        state.leaving = true;
        saveScroll();
        acknowledgeNew(true);
        markVisitNow();
      }
    });
  } catch { /* 웹에서는 Capacitor App 플러그인 없음 */ }
}

async function init() {
  /* v4.5.3 — 브라우저 자동 스크롤 복원 대신 저장해 둔 탭·정렬·스크롤 위치로 직접 복원 */
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch { /* 무시 */ }
  for (const id of [
    'header', 'feed', 'tabbar', 'updatedAt', 'totalCount', 'staleBadge', 'filterCount',
    'refreshBtn', 'openSavedBtn', 'settingsBtn', 'savedBadge', 'hideSensitive', 'clearSavedBtn', 'toast',
    'newPostBtn', 'newPostText', 'ptr', 'ptrText',
    'onboarding', 'onbSheet', 'onbTitle', 'onbDesc', 'onbSites', 'onbHideSensitive', 'onbHint', 'onbStart', 'onbSkip', 'onbClose', 'onbCount', 'onbSitesH',
    'setExtras', 'fontSeg', 'kwHighlightInput', 'kwHighlightAdd', 'kwHighlightChips',
    'kwMuteInput', 'kwMuteAdd', 'kwMuteChips', 'readResetBtn', 'readCount',
    'nextBar', 'nextBarPrev', 'nextBarNext', 'nextBarTitle', 'nextBarClose', 'nextBarDir',
    'tabIndicator', 'dockPill',
    /* v3.5 */
    'splash', 'offlineBanner', 'brandHome', 'themeSeg', 'hiddenFoot', 'hiddenResetBtn', 'hiddenCount',
    /* v4.0 */
    'siteSheet', 'siteGrid', 'siteSheetSub', 'actionSheet', 'actionTitle', 'actionSite', 'actionCancel', 'savedTools',
    /* v4.2 */
    'dock', 'backTopBtn',
    /* v4.3 */
    'sortSeg',
    /* v4.8 */
    'filterBar', 'themeSlot', 'themeBtn', 'themeBtnText', 'themeClear', 'siteSlot', 'siteBtn', 'siteBtnText', 'siteClear',
    'activeFilters', 'themeSheet', 'themeSheetSub', 'themeGrid',
    /* v4.5.3 */
    'savedTabDot',
    /* v4.9.2 */
    'reviewPrompt', 'reviewSec',
  ]) {
    el[id] = $(id);
  }

  /* v3.5 — 1.4초 오탑 브랜드 스플래시 (세션당 1회 · prefers-reduced-motion 존중 · v4.3 탭 스킵) */
  initSplash();

  /* v4.7 — 실시간 방문·클릭 분석기 (기본 no-op · Vercel Web Analytics auto / GA4 슬롯 비어 있으면 요청 0) */
  initAnalytics();

  /* v3.5 — 화면 모드 복원 (시스템 / 라이트 / 다크) */
  applyTheme(storageGet(THEME_KEY, THEME_DEFAULT), { persist: false });
  /* v4.6.3 — 시스템 글자 1.8배 이상 확대 감지 → html.font-x2 (하단 독 라벨을 시각적으로 숨기고 아이콘만 · aria-label 유지) */
  detectFontScale();
  window.addEventListener('resize', detectFontScale, { passive: true });
  window.addEventListener('orientationchange', detectFontScale, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', detectFontScale, { passive: true });
  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (state.themeMode === 'system') applyTheme('system', { persist: false }); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch { /* 미지원 환경 무시 */ }

  /* v3.5 — 오프라인 배너 · 네이티브 브리지 이벤트 */
  updateOfflineBanner();
  window.addEventListener('online', updateOfflineBanner);
  window.addEventListener('offline', updateOfflineBanner);
  window.addEventListener('oneultop-toast', (e) => { if (e && e.detail) toast(String(e.detail)); });
  window.addEventListener('oneultop-offline', (e) => { offlineFromNative = !!(e && e.detail); updateOfflineBanner(); });

  // 저장함 복원
  const savedRaw = storageGet(SAVED_KEY, []);
  if (Array.isArray(savedRaw)) {
    for (const s of savedRaw) if (s && s.item && s.item.id) state.saved.set(s.item.id, s);
  }

  // 설정 복원
  const prefs = storageGet(PREFS_KEY, {});
  if (typeof prefs?.hideSensitive === 'boolean') state.hideSensitive = prefs.hideSensitive;
  if (Array.isArray(prefs?.sites) && prefs.sites.length) {
    const known = new Set(siteList().map((s) => s.id));
    const picked = prefs.sites.filter((id) => known.has(id));
    // v3.0에서 기본 전체(6곳)로 저장해 둔 사람은 v3.1의 8곳 전체로 이어서 보여 준다
    const wasLegacyAll = LEGACY_ALL_SITES.every((id) => picked.includes(id));
    state.enabled = wasLegacyAll ? null : (picked.length ? picked : null);
  }
  /* v5.0 — 내 취향 커뮤니티 3~5곳 복원 (앱 재실행에도 유지) */
  if (Array.isArray(prefs?.taste)) {
    const known = new Set(siteList().map((s) => s.id));
    const picked = prefs.taste.filter((id) => known.has(id));
    state.taste = picked.length >= TASTE_MIN && picked.length <= TASTE_MAX ? picked : null;
  }
  el.hideSensitive.checked = state.hideSensitive;

  // 마지막 확인 시점(본 적 있는 글 id) 복원
  const seenRaw = storageGet(SEEN_KEY, null);
  if (Array.isArray(seenRaw) && seenRaw.length) {
    state.seenIds = new Set(seenRaw);
    state.seenInitialized = true;
    state.prevSeen = new Set(seenRaw); // v3.4 — 이전 방문까지 본 id (NEW 판정용 스냅샷)
    state.seenLegacyTruncated = seenRaw.length === 500; // v4.9.1 — 옛 500개 절단 저장본 마이그레이션
  }

  /* v3.4 — 이전 열람 시각(lastSeenAt) 복원: 이 시각 이후 수집/게시된 글이 NEW.
     첫 실행에는 기준이 없으니 NEW 를 붙이지 않고, 지금 시각을 다음 방문 기준으로 저장한다. */
  const lastSeenRaw = Number(storageGet(LAST_SEEN_KEY, 0));
  state.lastSeenAt = Number.isFinite(lastSeenRaw) && lastSeenRaw > 0 ? lastSeenRaw : null;
  markVisitNow();

  // v3.2 설정 복원: 글씨 크기 · 관심/차단 키워드 · 읽은 글
  applyFontScale(storageGet(FONT_KEY, FONT_DEFAULT), { persist: false });
  /* v4.5.3 — 마지막 탭·스크롤 위치·저장함 점·필터 첫 토스트 복원 */
  state.topicTipShown = !!storageGet(TOPIC_TIP_KEY, false);
  state.savedUnread = !!storageGet(SAVED_UNREAD_KEY, false);
  const lastView = storageGet(LAST_VIEW_KEY, null);
  if (lastView && typeof lastView === 'object') {
    if (LAST_TABS.includes(lastView.tab)) state.tab = lastView.tab;
    const lastY = Number(lastView.scrollY);
    if (state.tab !== 'saved' && Number.isFinite(lastY) && lastY > 0) state.restoreY = Math.round(lastY);
    /* v5.0 — 더 보기로 늘린 카드 상한과 나머지 커뮤니티 펼침 상태도 함께 복원 (보던 순위·스크롤 유지) */
    const lastLimit = Number(lastView.limit);
    if (Number.isFinite(lastLimit) && lastLimit >= FEED_CHUNK) state.feedLimit = Math.min(FEED_CHUNK * 20, Math.round(lastLimit / FEED_CHUNK) * FEED_CHUNK);
    state.tasteExpanded = !!lastView.tasteExpanded;
  }
  if (state.tab === 'saved') {
    state.savedSeg = 'bookmark';
    state.savedUnread = false;
    storageSet(SAVED_UNREAD_KEY, false);
  }
  /* v4.5 — 정렬 방식 복원 (기본 인기순 · 급상승·최신순 선택은 기억 · 옛 'rank' → 'popular') */
  const sortRaw = storageGet(SORT_KEY, (lastView && lastView.sort) || SORT_DEFAULT);
  state.sortMode = normalizeSortMode(sortRaw);
  if (sortRaw !== state.sortMode) storageSet(SORT_KEY, state.sortMode);
  /* v4.5.8 — 링크로 들어온 ?tab=·?sort= (또는 #tab=·#sort=) 는 마지막 보기·저장 설정보다 우선 (설정은 덮어쓰지 않음 · ?onboarding=1 은 그대로) */
  const link = readDeepLink();
  if (link.tab) {
    state.tab = link.tab;
    state.restoreY = 0; // 링크로 열면 이전 스크롤 위치를 되살리지 않는다
  }
  if (link.sort) state.sortMode = link.sort;
  renderSortSeg();
  renderSavedDot();
  const hlRaw = storageGet(KW_HIGHLIGHT_KEY, []);
  const muteRaw = storageGet(KW_MUTE_KEY, []);
  state.hlKeywords = sanitizeKeywords(hlRaw, KW_HIGHLIGHT_MAX);
  state.muteKeywords = sanitizeKeywords(muteRaw, KW_MUTE_MAX);
  if (JSON.stringify(hlRaw) !== JSON.stringify(state.hlKeywords)) storageSet(KW_HIGHLIGHT_KEY, state.hlKeywords);
  if (JSON.stringify(muteRaw) !== JSON.stringify(state.muteKeywords)) storageSet(KW_MUTE_KEY, state.muteKeywords);
  const readRaw = storageGet(READ_KEY, []);
  if (Array.isArray(readRaw)) {
    state.readOrder = readRaw.filter((x) => typeof x === 'string' && x).slice(-READ_MAX);
    state.readSet = new Set(state.readOrder);
  }

  /* v3.5 — 최근 본 글(최대 50) · 숨긴 글 복원 */
  state.recent = sanitizeRecent(storageGet(RECENT_KEY, []));
  const hiddenRaw = storageGet(HIDDEN_KEY, []);
  if (Array.isArray(hiddenRaw)) state.hiddenIds = new Set(hiddenRaw.filter((x) => typeof x === 'string' && x));
  renderHiddenFoot();

  const onboarded = !!storageGet(ONBOARD_KEY, null);
  state.onboarded = onboarded;

  // 필터 버튼은 피드 로드 전에도 바로 그려 두기
  renderFilters();
  bindEvents();
  bindSwipeNavigation();
  bindPullToRefresh();
  bindSheetDrag();
  bindScrollFx();
  bindPressFeedback();
  initReviewPrompt();
  state.tickTimer = setInterval(renderUpdatedAt, 60000);

  /* v4.6.4 — 콜드스타트 캐시/번들 선렌더(원격 3초 대기 제거) → 원격 도착 시 교체 */
  let early = null;
  try { early = await preloadFeedSnapshot(); } catch { /* 무시 */ }
  if (early) {
    applyFeed(early, true);
    state.animateNext = true; // v3.3 — 첫 화면 카드 스태거 페이드 업(첫 10장)
    render();
    restoreInitialScroll(); // v4.5.3 — 첫 렌더 완료 후 rAF 1회로 마지막 스크롤 위치 복원
  }
  const res = await loadFeed();
  if (res.ok) {
    state.animateNext = !early; // 선렌더 뒤 교체는 스태거를 다시 재생하지 않는다
    render();
    if (!early) restoreInitialScroll();
  } else if (res.kept && !early) {
    state.animateNext = true;
    render();
    restoreInitialScroll();
  } else if (!res.ok && !res.kept) renderLoadError();
  // 웹폰트가 준비되면 칩 너비가 바뀔 수 있어 화제 토글 버튼 노출을 다시 맞춘다
  document.fonts?.ready?.then(() => syncTrendToggle()).catch(() => {});
  // 탭 선택 바는 첫 위치를 잡은 뒤에야 transition을 켠다 (초기 슬라이드 방지)
  requestAnimationFrame(() => setTimeout(() => {
    el.tabbar?.classList.add('ready');
    el.dockPill?.classList.add('is-ready');
  }, 80));

  /* v3.5 — 첫 실행 온보딩 팝업 제거: 앱을 열자마자 바로 인기글을 보여 준다.
     v5.0 — 다만 첫 실행에는 '관심 커뮤니티 3~5곳' 선택 시트를 한 번 띄운다 (설명 슬라이드·로그인 없음 · 건너뛰기 가능 · 설정에서 다시 변경).
     ?onboarding=1 은 설정 시트 열기 */
  const query = new URLSearchParams(location.search).get('onboarding');
  if (query === '1') openOnboarding('settings');
  else if (!state.onboarded) openOnboarding('first');
}

/* v3.5 — 「14점 수렴 → 오탑」 브랜드 스플래시 인트로 (v4.2.2 약 1.4초 · 무음 · 세션당 1회 · prefers-reduced-motion 시 점 없이 150ms 페이드)
   v4.3 — 오프닝 화면 아무 곳이나 탭/클릭(pointerdown)하면 1.4초를 기다리지 않고 바로 부드럽게 스킵 */
function initSplash() {
  const sp = el.splash;
  if (!sp) return;
  let seen = false;
  try { seen = sessionStorage.getItem(SPLASH_KEY) === '1'; } catch { /* 무시 */ }
  if (seen) { sp.remove(); return; }
  try { sessionStorage.setItem(SPLASH_KEY, '1'); } catch { /* 무시 */ }
  let hiding = false;
  const hide = () => {
    if (hiding) return;
    hiding = true;
    sp.classList.add('is-hiding');
    setTimeout(() => sp.remove(), reducedMotion() ? 130 : 240);
  };
  /* v4.3 — 탭/클릭 즉시 스킵 (pointerdown 이 터치·마우스 모두를 가장 빠르게 잡는다) */
  sp.addEventListener('pointerdown', hide, { once: true });
  sp.addEventListener('click', hide, { once: true });
  if (reducedMotion()) {
    sp.classList.add('is-reduced');
    setTimeout(hide, 900);
    return;
  }
  // v4.2.2 — 워드마크가 다 나타난 뒤 또렷하게 0.38초 머물렀다가 0.24초 페이드/스케일 아웃 (총 약 1.4s + 0.24s)
  // CSS 애니메이션은 「첫 프레임」에 시작하고 부팅이 느린 기기에서는 그 시작이 늦어지므로,
  // 고정 setTimeout 대신 워드마크 animationend 기준으로 숨김을 건다 (어느 기기에서도 0.4초는 머문다).
  const word = sp.querySelector('.splash-word');
  if (word) word.addEventListener('animationend', () => setTimeout(hide, 380), { once: true });
  // 안전망: 애니메이션 이벤트가 오지 않아도(백그라운드 탭 등) 4초 뒤에는 반드시 숨김
  setTimeout(hide, 4000);
}

/* v3.5 — 오프라인 배너 (navigator.onLine === false 또는 네이티브 피드 로더의 오프라인 신호) */
let offlineFromNative = false;
function setOfflineBanner(off) {
  if (!el.offlineBanner) return;
  el.offlineBanner.hidden = !off;
}
function updateOfflineBanner() {
  setOfflineBanner(navigator.onLine === false || offlineFromNative);
}

document.addEventListener('DOMContentLoaded', init);
