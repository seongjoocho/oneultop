# 오늘의탑 (가칭) — 오늘의 인기글 TOP

> 저장소: <https://github.com/seongjoocho/oneultop> (private) · 자동 수집: GitHub Actions(해외 10곳: 개드립·더쿠·네이트판·클리앙·보배드림·82쿡·인벤·MLB파크·인스티즈·SLR클럽, 30분마다) + 갤럭시북(국내 4곳: 에펨·루리웹·뽐뿌·웃긴대학, `collector/run_domestic.bat`)
> **v4.8.5 (2026-12-30)**: **28곳 확장 — 디시인사이드 실시간 베스트** — `dcinside`(gall.dcinside.com/board/lists/?id=dcbest '실시간 베스트' 1~3페이지 · 상한 80건 · `tr.ub-content.us-post[data-no]` 행만 — 설문·AD·공지(`icon_notice`) 제외 · 제목 `td.gall_tit > a[href=/board/view/?id=dcbest&no=…]` 안에서 썸네일 `div.thumimg`·아이콘 `em.icon_img`·`<strong>[기갤]</strong>`(갤러리 → `category`, 괄호 뗀 약칭)을 뺀 나머지 · 댓글 `span.reply_num [N]` · 작성시각 `td.gall_date[title="YYYY-MM-DD HH:MM:SS"]` · 조회 `td.gall_count` · 추천 `td.gall_recommend` · 링크 `https://gall.dcinside.com/board/view/?id=dcbest&no=<번호>` · **제목·갤러리 `isAdultNsfw` 하드 필터에 `은꼴`·`거유` 추가(26개)** + `classifySensitive` · 해외 IP Node fetch 403 Cloudflare 챌린지 → curl 1회 폴백 200 · 실측 80건 · 성인·NSFW 2건 제외) · 앱 `DEFAULT_SITES`·`SITE_COLORS`(디시 딥 블루 `#3B4890`)·`SITE_TONES` 28곳 · `SENSITIVE_RE` 에 `은꼴`·`거유` 추가 · `topic_classifier` 기본 주제 `dcinside: 'humor'` · OG/description·manifest `28곳` · `?v=483`.
> **v4.8.4 (2026-12-29)**: **27곳 확장 — 아카라이브 · 딜바다 · 리멤버 베스트글 20건** — `arcalive`(arca.live/b/live '베스트 라이브' 1~3페이지 · 상한 80건 · 채널 배지 → `category` · 댓글·조회·추천 · ISO 시각 · **제목·채널 `isAdultNsfw` 하드 필터에 `창녀`·`치마속` 추가(24개)** · 해외 IP Node fetch 403 Cloudflare 챌린지 → curl 1회 폴백 200 · `isChallengeText` 가 정상 페이지의 `\"turnstile\":{siteKey}` 설정 키를 챌린지로 오인하지 않게 보정) · `dealbada`(www.dealbada.com/bbs/board.php?bo_table=deal_domestic 국내핫딜 1~3페이지 · hotdeal · 그누보드 td_subject 행 · 댓글·조회·추천/비추천 앞 숫자 · `category` td_cate · Node fetch 200 · 44건) · `remember` **베스트글(best_posts) 20건은 댓글 유무와 관계없이 수집**(2026-12-29 사용자 지시 "리멤버는 베스트글 20건 진행하자") · 추천글·새글피드는 기존처럼 댓글 0개 글만 · `allowEmpty` 제거 · 앱 `DEFAULT_SITES`·`SITE_COLORS`·`SITE_TONES` 27곳 · `HOTDEAL_SITE_IDS` 4곳(딜바다 추가) · OG/description·manifest `27곳` · `?v=482`.
> **v4.8.1 (2026-12-28)**: **민감 오탐 수정 + 글 수 확장 · `?v=481`** — ① 와이고수 `엽게`(엽기게시판) 게시판 통째 adult 분류 폐지(실제 유머·연예 글 62/71건이 숨겨져 화면에 7건만 보이던 원인) · 대신 제목 성인어는 `isAdultNsfw` 하드 제외(빈유·러브호텔·AV 추가, 9건 제외) + `classifySensitive` ② 수집기 오탐 가드: `의정부`(정부)·`재판매`(재판)·민주(아이돌 이름)·`국민연금추납`·`대학생총회`·`사고방식`/`보안 사고`·`흉기차` ③ 앱 `SENSITIVE_RE` 오탐 가드: `모여야`/`죽여야`(여야)·연예대상 `후보`·`닭가슴살`·`계약후`·`합성인`·`노출고정`·`500MB`(MB)·`전라도`(폭설 뉴스) ④ **뽐뿌 15건 → 전체 탭 1건 버그 수정**: `rankPopularList` 가 댓글 0 핫딜을 핫딜 탭 밖에서 빼던 규칙 삭제(뽐뿌 RSS 는 새 핫딜 대부분이 댓글 0 → 14건 누락) ⑤ OKKY 홈 같은 응답의 content-all(전체 탭) 패널 추가(홍보광고 제외, 10 → 약 20건) ⑥ 긱뉴스 RSS + HTML 목록 1~3페이지(19 → 약 72건) ⑦ 퀘이사존 XpressEngine `?page=2·3` 추가(최대 80건) · 드라이런: 현재 feed 1,331건 기준 전체 탭 표시 **1,058 → 1,149건(+91)**, 위 3곳 확장 기대 +90 안팎. (모바일 `mobile/`·`.github/`·`feed` 브랜치 무변경)
> **v4.7 (2026-12-28)**: **주제 카테고리(B안) + '지금 화제' 노이즈 청소 + 실시간 방문/클릭 분석기(기본 no-op)** — 상단 칩 바를 주제 10개(💕연애·결혼·💼직장·커리어·🚗자동차·💰재테크·부동산·📱IT·가전·게임·🎬연예·스포츠·🍜음식·여행·생활·👨‍👩‍👧육아·가족·건강·📰시사·이슈·😂유머·썰 + 🗂️기타)로 교체(칩엔 숫자 없이 · 0건 자동 숨김 · 선택 시 상태줄에 `연애·결혼 140건`) · ∨ 시트는 25곳 `커뮤니티별 보기` 유지 · 주제(`state.theme`) × 커뮤니티(`state.site`) **AND 결합** · 기존 '지금 화제' 키워드 필터(`state.topic`)와 분리 · **0토큰 주제 분류기**(`collector/topic_classifier.mjs` ≡ `app/js/topic_classifier.js` · 시뮬 1,210건 항목별 100% 일치 · 기타 2.0% · 클라이언트 폴백으로 옛 feed 도 즉시 분류 · 수집기 `applyTopics` 연동 · 핫딜 121건은 주제 제외) · **'지금 화제' 불용어 추가**(최근·생각보다·검토·반드시·분들·여성 + 일반어 · 유효 키워드 2개 미만이면 줄 자동 숨김) · 교차 리본 `오늘의쇼핑 특가 보기`('22곳' 고정 숫자 제거) · **분석기 `app/js/analytics.js`** (`pageview`·`theme_click`·`site_click`·`post_click` · Vercel Web Analytics 설정 슬롯(`vercel: false` 기본 = 요청 0 · 대시보드 Enable 후 `'auto'` 한 줄로 켬) · GA4 `ANALYTICS_CONFIG.ga4` 슬롯(비면 no-op · 요청 0) · `privacy.html` 현재 꺼짐 고지) · `?v=470`.
> **v4.6.6 (2026-12-28)**: **25곳 확장 — 리멤버 커뮤니티** — `remember`(community.rememberapp.co.kr/main · Next.js SSR `__NEXT_DATA__` 의 React Query `dehydratedState` · 베스트글 20 + 추천글 10 + 새글피드 15 = 실측 45건, 성인 본문 1건 하드 제외 후 44건) · 글 id 는 추천 레코드 id 가 아니라 실제 글 id(`postId`) · 링크 `https://community.rememberapp.co.kr/post/<번호>`(HTTP 200 · canonical 일치) · `category` 는 추천글의 `community{id,name}` 표 → 회사생활·이직/커리어·결혼생활·연애·재테크·자유주제(없으면 `boardName`) · 지표 `viewCount`·`commentCount`·`reaction.count.likeCount`·`createdAt` ISO · 제목·분류 `isAdultNsfw` + 본문 `SENSITIVE_ADULT_RE` 하드 필터 · Node fetch 403 Cloudflare 차단 페이지는 `isChallengeText` 에 넣어 curl 1회 폴백(같은 URL 200) · 앱 `DEFAULT_SITES`·`SITE_COLORS`·`SITE_TONES` 25곳 · `manifest.json`·OG/description `25곳` · `?v=466` · **2026-12-28 게스트 댓글 로그인 벽 필터**: 댓글이 있는 글(실측 45건 중 40건 · 댓글 있는 글 전부)은 비로그인 시 '지금 바로 리멤버 회원이 되어 모든 댓글을 확인하세요' 오버레이가 뜨고 댓글 API도 게스트에게 비어 있어, 벽 없이 그대로 열리는 `commentCount === 0` 글만 수집(실측 4~5건 · `allowEmpty: true`, 정상 0건은 오류 아님).
> **v4.6.5 (2026-12-27)**: **apple-design 핵심 물리 규칙 3가지** — ① 시트 관성 투영 `project(v, 0.996) = (v/1000)·decel/(1-decel)` + 최근 120ms(4~6표본) 릴리즈 속도 이어받기(빠른 플릭 `vy>700px/s` 또는 `현재 Y + project > 닫힘 임계값(높이 22%·최소 90px)`면 닫힘) · rAF 1D 스프링 복귀/닫힘(일반 damping 1.0 · 던진 복귀만 0.9 · reduced-motion 즉시 전환) · 위로 당김 고무줄 `-|dy|^0.7`(최대 64px) ② 닫힘·복귀 애니 도중 재드래그(인터럽트): `DOMMatrix.m42` 현재 화면 Y에서 점프 0 · `setPointerCapture` · 다시 끌어올리면 열림 상태(`state.siteSheetOpen`/`state.menuId`/`state.onboardingOpen`)·body 잠금·`__appBack` 그대로 복구 ③ `pointerdown` 즉시 눌림 `.is-pressing`(86개 `:active` 규칙 미러 + 저특이도 `:where` 기본 0.97 · pointerup/cancel/leave/스크롤 8px에서 해제) · 시트 3종(커뮤니티·카드 액션·설정/온보딩) 전부 적용 · `?v=465`.
> **v4.6.4 (2026-12-27)**: **손맛 패치 10선 전면 적용(앱 준비본 포함)** — ① Capacitor Haptics 브리지(`__appHaptic`, 35ms 쓰로틀·reduced-motion, Android `VIBRATE`) · ② Android 뒤로가기 스택(`__appBack`: 시트 3종→전체 TOP 탭) · ③ iOS 120Hz(`CADisableMinimumFrameDurationOnPhone`) · ⑥ 시트 열림 중 body `position:fixed; top:-scrollY` 완전 잠금/복원 · ⑩ 콜드스타트 캐시/번들 선렌더 후 원격 교체(3초 대기 제거)·오프라인 배너 유지 · app `1.1.0 (build 2)` 준비본 · `?v=464` · 단위 77/77.
> **v4.6.3 (2026-12-27)**: **자바모카 QA 3건 공통 패치** — ② 하단 독 큰 글씨(1.5~2배) 대응: `.tabbar` flex · `min-height: 56px` · 높이 auto · 탭 `flex:1 1 0; min-width:0` · 터치 ≥48px · 아이콘 24px 고정 · 라벨 `clamp(10px, 2.7vw, 12.5px)` + 한 줄 ellipsis · **≥1.8배(html.font-x2)면 라벨 시각적 숨김 + 아이콘만(aria-label 유지)** · ③ 앱 `native.js` 에 `html[data-theme]` MutationObserver 추가 — 테마 전환마다 `SystemBars.setStyle` Dark/Light 즉시 재호출(기존 1회 고정 버그 수정) + rAF·240ms 재호출 + CSS color-scheme · ① `.app` 480 고정 해제 → **640 → 760** 단계 확장 · 독 최대 480 중앙 · 시트 최대 640 · `mobile/android` 방향 고정 해제 · app `1.1.0 (build 2)` 준비본(www 동기화) · `?v=463` · `tools/capture_v463.py` 30/30 OK.
> **v4.6.2 (2026-12-27)**: **24곳 확장 — 긱뉴스 · OKKY** — `geeknews`(news.hada.io 공식 Atom RSS `https://news.hada.io/rss/news` 약 20건 · CDATA 제목 · `utm_*` 뗀 링크 `topic?id=<번호>` · `published` ISO · `author` · `summary` 200자 · 지표 `null`) · `okky`(okky.kr 홈 SSR **오늘의 인기글** 탭 패널 `TODAY_BEST` 약 10건 · `/todays-best` 는 CSR 이라 비어 있음 · `category` 는 `/community/*`·`/spaces/*` 배지 · 댓글 수 괄호 · 데스크톱/모바일 중복 제거 · 시각·조회·추천 `null`) · 두 곳 모두 해외 IP 200(`skipOnBlock` 없음) · `isAdultNsfw` 하드 필터 · 앱 `DEFAULT_SITES`·`SITE_COLORS`·`SITE_TONES` 24곳 · `manifest.json`·OG/description `24곳` · `?v=462` · `tools/capture_v462.py`. (교차 프로모 필 `오늘의쇼핑 22곳 특가` 는 2호기 오늘의쇼핑의 몰 수라 그대로 둠)
> **v4.6.1 (2026-12-27)**: **글 수 확장 — 사이트당 30 → 80건 (563 → 1,200건+)** — `collector/collect.mjs` `SITE_CAP=80` · 공개 목록은 1~3페이지를 1.0~1.5초 간격으로 순차 요청(`collectPaged`: dogdrip·ruliweb·theqoo·natepann·clien·bobaedream·inven·82cook·slrclub·humoruniv·ygosu·etoland·coolenjoy·eomisae·todayhumor) · 1페이지 실패는 기존처럼 직전 수집분 유지, 2페이지 이후 실패·빈 페이지·새 항목 0건은 조용히 멈춤 · fmkorea·damoang·quasarzone(Cloudflare)·teamblind·instiz·mlbpark·ppomppu는 1페이지 유지 · 앱 `app/js/app.js` 분할 렌더(처음 60장 + `더 보기` 60장씩 · 필터·탭·칩 변경 시 초기화) · `?v=461` · `tools/capture_v461.py`.
> **v4.6.0 (2026-12-26)**: **22곳 확장 — 쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머** — 국내 IP(갤럭시북)에서만 열리는 5곳을 추가 (`coolenjoy` hotdeal: coolenjoy.net/bbs/jirum · `damoang` damoang.net/best 주간 인기글 · `eomisae` eomisae.co.kr/fe · `quasarzone` hotdeal: quasarzone.com/bbs/qb_saleinfo · `todayhumor` todayhumor.co.kr 베스트오브베스트) · 5곳 모두 **해외 IP 차단(403·타임아웃·0B)은 `skipped: true` 로 건너뛰고 직전 수집분 유지**(oneulshopping 지그재그 패턴) · 성인·NSFW 하드 필터 `isAdultNsfw` 적용 · 앱 `DEFAULT_SITES`·`SITE_COLORS`·`SITE_TONES` 22곳 · `HOTDEAL_SITE_IDS` 뽐뿌+쿨엔조이+퀘이사존 · `manifest.json`·OG/description `22곳` · `?v=460`.
> **v4.5.9 (2026-12-26)**: **17곳 확장 — 블라인드 · 이토랜드 HIT** — `teamblind`(www.teamblind.com/kr 홈 SSR · `div.article` → 토픽·제목·좋아요·댓글·조회수, 광고 행 제외·이미지 라벨 제거·중복 글 지표 병합 · 조회수 `24K`→24000 · `time:null` · 인기 공식 H = ln(1+댓글)+0.6·ln(1+좋아요)+0.25·ln(1+조회) 순 · 상한 30건) · `etoland`(etoland.co.kr/hit/list 본문 `<ul>` li 행 · 댓글·조회·추천·상대시각·[태그] · 핫딜 행은 하트/눈 아이콘 숫자 → category `핫딜`) · **★ App Store 1.2 성인·NSFW 하드 필터** `isAdultNsfw`(약후·ㅇㅎ·후방·19금·성인·그라비아·자위·섹시·G컵·노출·야짤·야동·꼴·몸매·비키니·가슴·골반·란제리·속옷 19개 — 제목·태그 검사, 수집 단계에서 완전 제외) · 앱 `DEFAULT_SITES`·`SITE_COLORS`·`SITE_TONES`·`SENSITIVE_RE` 17곳 반영 · `manifest.json`·OG/description `17곳` · `?v=459`.
> **v4.5.8 (2026-12-26)**: **교차 프로모 필 + OG 카드 + 딥링크** — 헤더 바로 아래 얇은 Apple·토스 톤 필 `🛍️ 오늘의쇼핑 22곳 특가 →`(https://oneulshopping-app.vercel.app/?utm_source=oneultop&utm_medium=cross_ribbon · 새 창 · `html.ot-app` 앱에서는 CSS로 숨김 · 데스크톱 ≥460px에서는 부제 `무신사 · 29CM · 다이소몰 등` 노출) · `index.html`에 OpenGraph(`og:title`·`og:description`·`og:url`=`https://oneultop.vercel.app/`·`og:image`=`https://oneultop.vercel.app/icons/icon-512.png` 512×512·`og:type`) + `twitter:card=summary` · **딥링크** `?tab=`(`all`·`humor`·`hotdeal`) · `?sort=`(`popular`·`rising`·`latest`) · 해시(`#tab=humor&sort=rising`)도 동일 · 초기 로드에서 마지막 보기(`lastView`)보다 우선하지만 저장 설정은 덮어쓰지 않음 · `?onboarding=1` 그대로 · `?v=458`.
> **v4.5.7 (2026-12-26)**: 피드 라이브 읽기(feed·main raw 중 최신 · 로컬/실패 폴백) · `collector/run_domestic.bat` 피드 푸시를 `feed` 브랜치로 전환.

에펨코리아 · 개드립 · 루리웹 · 더쿠 · 네이트판 · 뽐뿌 · 클리앙 · 보배드림 · 인스티즈 · MLB파크 · 인벤 · 82쿡 · SLR클럽 · 웃긴대학 · 와이고수 · 블라인드 · 이토랜드 · 쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머 · 긱뉴스 · OKKY · 리멤버 커뮤니티 · 아카라이브 · 딜바다 · 디시인사이드 **28개 커뮤니티**의 인기글을 한 화면에 모아 보는 모바일 퍼스트 앱과 28곳 통합 수집기입니다.
**v4.4 교차 QA 전수 마감판**: 정치·민감·욕설 필터 보강(지지율·공화당·국힘·시신·살해·긴급체포·사체·글레·ㅅㅅ·좃창·강간·시국선언·성매매·약혐·정치인명 + 문맥 가드) · `지금 화제` 불용어(아니라·자신의·논란중인·있는거·나홀로·이렇게·올라온·거리로·이브에 + 조사·관형어)와 정치·민감 필터 통과 목록에서만 칩 생성 · 상단 `• N건` = 실제 보이는 카드 수 실시간 · 작성 시간 단일 형식(방금/N시간 전/N분 전/N일 전/MM-DD) · 히어로 메타 점 간격 · 칩 줄 페이드 마스크 · 웹 빈 `광고` 자리 숨김(앱 `ot-app.ot-banner`·`data-demo-ad` 만) · 저장함/핫딜 UX(칩 줄 숨김·`저장한 글 N` 중복 0·푸터 하단 정렬·핫딜 ∨ 숨김) · AI 티 0% 문구("읽기 편하게 취향대로 맞춰 두세요."·키워드 중복 설명 0·placeholder "예: 삼성, 특가, 할인"·"커뮤니티 선택"+× · 다크 슬림 스크롤바) · 웃긴글 탭 핫딜 제외 · ↑/↓ 44×44 히트박스 · 다크 세그먼트 `#93C5FD`(9.24:1) · 헤더 aria-label 실시간 · 커뮤니티명 정식명 통일 · `?v=440`.
**v4.3 소비자·AI 티 0% 출시판**: 다음 글 바가 뜨면 하단 배너를 부드럽게 숨겨 **겹침 0px** · 글씨 크기 3단계 체감 확대(작게 13.5 / 보통 16 / 크게 19px) · 새로고침 시 직전 글 ID와 비교해 **'방금 14곳 다 훑었어요 · 새 글 N개' / '· 최신 상태예요'** 토스트 + 새 글 왼쪽 **파란 점 ●** · 사람 말투 문구('정치 글 숨겼어요' · '마지막 위치로 돌아왔어요') · 오프닝 1.4초 유지 + 아무 곳이나 탭하면 즉시 스킵 · 상태줄 오른쪽 **인기순 | 최신순** 정렬 토글(최신순 = 새 글 최상단 → 작성 시각 최신순, localStorage 기억) · `?v=430`.
**v3.5**에서 라인업을 크게 늘리고(현재 **v3.6 14곳** = 해외 10 + 국내 4, 사이트별 상한 30건 · 교차 사이트 중복·재탕 병합) 앱 UX를 크게 올렸습니다: **전체 칩 좌측 고정(sticky)** + 로고 탭 = 전체·맨 위 복귀 · **첫 실행 온보딩 제거** · **「14점 수렴 → 오탑」 스플래시 인트로**(v4.2.2에서 1.4초로 조정 · 세션당 1회) · 상단 **최근 본 글 1줄 바** + 저장함 **북마크 | 최근 본 글(최대 50건)** 세그먼트 · **다크모드 3단(시스템/라이트/다크, #0B0F19/#141B2D)** · 원문 열기 실패 폴백 + 추적 파라미터 제거 · 오프라인 배너 + 소스별 수집 실패 점 · **카드 메뉴(이 글 숨기기 · 신고하기)** · **정치·민감·욕설 글 숨기기 확장** · **핫딜 탭 엄격 판정**(전용 소스 + 분류가 핫딜인 글만) · 배지/스트립 문구 **`N곳 화제` · `지금 여러 곳에서 화제`**. (다모앙·알구몬은 Cloudflare/봇 차단으로 **14곳 라인업에서 제외** — 파서 함수는 재개 대비로 `collector/collect.mjs`에만 보존)
**v3.6**에서는 **Pretendard Variable 가변폰트 1파일(2.06MB)** 로 통합해 구 OTF 4개(6.32MB) 대비 **-4.2MB** 경량화하고, **타이포 위계**(히어로 제목 20px/700/1.30/-0.02em · 카드 제목 16px/600/1.38/-0.015em · 메타 12.5px/500/1.33/tabular-nums·간격 12px · 배지·칩 11.5px/600/1.20 · 섹션 헤더 15px/700)와 **읽음 대비 개선**(제목 색만 한 단계 낮추고 배지·숫자는 또렷하게 유지)을 적용했습니다. 모달·바텀시트·nextbar·스플래시 전환을 **스프링 커브 `cubic-bezier(0.22, 1, 0.36, 1)`** 로 통일하고 카드·칩·버튼에 **`:active` 눌림 피드백**(scale 0.985/0.96)을 넣었으며, **히어로 상단줄 카테고리 칩이 공유 버튼과 겹치던 버그**를 좌측 칩 그룹 `min-width:0; overflow:hidden` + 우측 액션 `z-index:1` + 390px 이하 HOT 시 카테고리 생략으로 고쳤습니다. `collector/run_domestic.bat` 은 **순수 ASCII + CRLF**로 다시 저장해 `cmd.exe` 오류(`'.json' is not recognized`, `수집을 was unexpected`)를 없앴습니다.
**v1.0 출시팩** — AdMob 실제 ID 적용(`mobile/app.config.json`, Android 앱 `ca-app-pub-6790577552144462~6360590174` · 배너 `…/2702390077` · 네이티브 `…/6258491707`, iOS는 추후 등록 보류) · `app/app-ads.txt`(`google.com, pub-6790577552144462, DIRECT, f08c47fec0942fa0`) · **14곳 전부 수집 성공(경고 점 0개)** · Google Play 등록 에셋(`downloads/oneultop_feature_1024x500.png` + `downloads/oneultop_play_shot1~4.png`).
**v3.1**에서 **클리앙(모두의공원 공감순)·보배드림(베스트글)** 2곳을 추가하고, 8곳 제목을 교차 클러스터링한 **⚡ N곳 동시 HOT** 배지 · **지금 동시 화제** 칩 줄 · **좌우 스와이프로 커뮤니티 칩 이동**을 넣었습니다. (v3의 SVG 탭·상대시간·온보딩·공유·당겨서 새로고침·새 글 배지·정치 숨기기 모두 유지)
**v3.4**에서는 새 글 리텐션(**NEW 칩** · 마지막 열람 시각 `lastSeenAt` 이후 새 글 · **내 키워드 새 글 N개** 클릭 칩) · **3시간 넘은 소스 흐림/이전 데이터** · **⚡ 지금 동시 화제 펼치기/접기**(기본 1줄 → 탭하면 flex-wrap 전체 표시) · **핫딜·저장함 탭은 커뮤니티 칩 '전체'로 자동 리셋** · 푸터 **출처/제외 요청** 문구를 넣었습니다.
**화이트 클린** 톤(매트 화이트 `#F5F7FA` · 순백 카드 `#FFFFFF` · Pretendard)을 유지하면서 **v3 앱다움 업그레이드**를 적용했습니다: 하단 4탭 단일 라인 SVG 아이콘(활성 블루 채움) · 메타 12.5px·제목 15.5px·칩 36px·터치 타깃 44px · 1위 다크 히어로 카드 20%+ 압축(제목 17px) · `HOT` 기준 댓글 300+/조회 50,000+ · 상대시간(`N분 전 갱신`, 60초 자동 갱신)과 복귀 시 자동 재조회 · 출시용 문구/목업 제거(`AD 광고` 라벨) · 첫 실행 온보딩(관심 커뮤니티·정치·민감 숨기기) · 카드 공유 · 당겨서 새로고침 + 햅틱 · `새 글 N개` 배지 · 저장함 전체 삭제. 추후 Capacitor로 Android AAB / iOS IPA를 감쌀 수 있는 정적 구조입니다.

## 폴더 구조

```
work/oneultop/
├─ .github/workflows/collect.yml  ← GitHub Actions: 2시간마다 개드립·더쿠·네이트판 수집 → feed.json 자동 커밋·푸시
├─ app/                          ← 앱 시제품 (정적 파일, 빌드 없음) / Vercel Root Directory
│  ├─ vercel.json                git.deploymentEnabled.feed=false — feed 브랜치 자동 배포 끔 (Vercel Hobby 배포 한도 0)
│  ├─ index.html                 단일 화면 (헤더 · 필터 칩 · 스위치 · 피드 · 광고 자리 · 탭바)
│  ├─ app-ads.txt                AdMob app-ads.txt (google.com, pub-6790577552144462, DIRECT, f08c47fec0942fa0)
│  ├─ css/styles.css             화이트 클린 스타일
│  ├─ js/app.js                  탭/필터/정치·민감 숨기기/북마크(localStorage)/외부 열기 · 온보딩·공유·당겨서 새로고침·새 글 배지
│  ├─ data/feed.json             28곳 수집 결과 (수집기가 갱신)
│  ├─ fonts/                     PretendardVariable.woff2 (v1.3.9 가변폰트 2.06MB · OFL)
│  ├─ icons/                     icon-192/512/maskable-512 + apple-touch-icon(180) + favicon-32.png (＋ favicon.ico)
│  └─ manifest.json              PWA 매니페스트 (name·theme_color·icons)
├─ tools/make_icons.py           오탑 아이콘 생성기 (downloads/otop_icon_3_indigo.png → 웹·Android·iOS 아이콘)
├─ tools/make_playstore_shot1.py 플레이스토어 스크린샷 1번 컷 (1080×1920) 합성
├─ tools/capture_preview_v36.py  v3.6 검증(81개 체크: 폰트·타이포·읽음 대비·모션·상단줄 겹침) + 미리보기 캡처(라이트/다크/최근 본 글) (390×844 @2x)
├─ tools/capture_preview_v35.py  v3.5 검증 + 미리보기 캡처 (390×844 @2x)
├─ tools/capture_preview_v34.py  v3.4 검증 + 미리보기·스토어용 화면 캡처 (390×844 @2x)
├─ tools/capture_preview.py      390×844 @2x 미리보기 캡처 (임시 서버 기동 → 캡처 → 종료)
├─ tools/capture_preview_v3.py   v3 캡처(TOP·온보딩) + 동작 자동 검증
├─ tools/capture_qa_v456.py     v4.5.6 QA — 정치 키워드 필터·지금 화제 불용어·콘솔/페이지 에러 0 (390×844)
├─ tools/capture_v458.py        v4.5.8 검증 19항목 (OG 메타 · 교차 프로모 필 390/1280 · ot-app 숨김 · 딥링크 ?tab=·?sort=·# · ?onboarding=1 유지 · lastView 보존) + 스크린샷
├─ tools/capture_v459.py        v4.5.9 검증 (17곳 칩·커뮤니티 시트 17곳·블라인드/이토랜드 카드·성인·NSFW 0건·?v=459·390 가로 넘침 0) + 390px 스크린샷
├─ tools/capture_v460.py        v4.6.0 검증 (22곳 칩·커뮤니티 시트 22곳·신규 5곳 카드·핫딜 탭 3곳·성인·NSFW 0건·?v=460·390 가로 넘침 0) + 390px 스크린샷
├─ tools/capture_v461.py        v4.6.1 검증 (분할 렌더 60장 + 더 보기 · ?v=461 · 390 가로 넘침 0) + 390px 스크린샷
├─ tools/capture_v462.py        v4.6.2 검증 (24곳 칩·커뮤니티 시트 25칸=전체+24곳·긱뉴스·OKKY 노출·성인·NSFW 0건·?v=462·390 가로 넘침 0 · 라이브/로컬) + 390px 스크린샷 2장
└─ collector/                    ← 28곳 통합 수집기
   ├─ collect.mjs                Node 18+ 무의존성 수집기 (순차 · 1.5~2초 딜레이 · 15초 타임아웃)
   ├─ samples.mjs                "예시" 카드 문구 — 로컬 미리보기(`--samples`) 전용 (라이브 feed.json 에는 절대 안 들어감)
   ├─ run_collect.bat            Windows 더블클릭/작업 스케줄러용 — 28곳 전부 수집 (UTF-8)
   ├─ run_domestic.bat           갤럭시북용 — 국내 4곳(에펨·루리웹·뽐뿌·웃긴대학) 수집 + git pull/commit/push 한 번에
   └─ README.md                  실행법 · 사이트별 현황 · GitHub Actions · Capacitor/스토어 체크리스트
```

## 로컬에서 화면 보기

```bash
# work/oneultop/app 에서 정적 서버 (feed.json fetch 때문에 file:// 로는 동작하지 않음)
python3 -m http.server 8765 --bind 127.0.0.1 --directory work/oneultop/app
# 브라우저에서 http://127.0.0.1:8765/ 접속 (모바일 390×844 권장)
```

## 자동 수집 (GitHub Actions + 갤럭시북)

| 담당 | 사이트 | 실행 |
|---|---|---|
| GitHub Actions (`.github/workflows/collect_v35.yml`) | 해외 10곳: 개드립 · 더쿠 · 네이트판 · 클리앙 · 보배드림 · 82쿡 · 인벤 · MLB파크 · 인스티즈 · SLR클럽 | **매 30분(`7,37 * * * *`)** → `feed.json` 변경 시 자동 커밋·푸시 |
| 갤럭시북 (`collector/run_domestic.bat`) | 국내 4곳: 에펨코리아 · 루리웹 · 뽐뿌 · 웃긴대학 | 더블클릭 1번 → `git pull`(실패해도 abort 후 계속) → `--only=fmkorea,ruliweb,ppomppu,humoruniv` → commit → push |

두 갈래 모두 `--only` 로 자기 담당만 다시 수집하므로 다른 쪽이 채운 데이터는 보존됩니다. 자세한 세팅은 `collector/README.md`.

## Vercel 배포 (v4.5.7 — feed 브랜치 분리 · 배포 한도 0)

- Vercel 프로젝트의 Root Directory 는 `app/` → 설정 파일은 `app/vercel.json`.
- 피드 자동 커밋(`app/data/feed.json`)은 전용 **`feed` 브랜치**(데이터 전용 오펀 브랜치: `app/data/feed.json` + `app/vercel.json`)에만 쌓는다. `app/vercel.json` 의 `"git": {"deploymentEnabled": {"feed": false}}` 로 `feed` 브랜치 push 는 Vercel 자동 배포를 건너뛴다(Vercel 은 push 된 커밋의 `vercel.json` 을 읽으므로 `feed` 브랜치에도 `app/vercel.json` 이 들어 있다) → **피드 갱신은 Hobby 일일 배포 한도(계정 전체 100건/일)를 쓰지 않는다.**
- 배포본(`https://oneultop.vercel.app/`)의 `app/js/app.js` 는 `https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json` 과 `.../main/app/data/feed.json` 을 함께 받아 `meta.updatedAt` 이 **더 최신**인 쪽을 쓴다. 3초 타임아웃 · 둘 다 실패하면 `./data/feed.json` 폴백 · localhost/file:/네이티브 앱(`ot-app`)은 로컬 우선. QA: `<html data-feed-branch="feed|main|local">`.
- 갤럭시북(`collector/run_domestic.bat`)이 아직 `main` 에 푸시해도 사이트는 최신 `updatedAt` 을 고르므로 화면은 정상이다. PC 스크립트를 `feed` 로 옮길 때는 push 대상을 `HEAD:feed` 로 바꾸고, 받을 때는 `git fetch origin feed` 후 임시 worktree(`git worktree add --detach .feed origin/feed`)에서 `app/data/feed.json` 만 커밋해 `git -C .feed push origin HEAD:feed` 하면 된다.
- `collect_v35.yml`(해외 10곳)은 **비활성(disabled_manually) 상태 유지** — 다시 켤 때는 push 대상을 `feed` 브랜치로 바꿔야 한다(main 으로 푸시하면 배포 한도가 다시 든다).

## 피드 갱신

```bash
node work/oneultop/collector/collect.mjs        # 28곳 순차 수집 → app/data/feed.json (+ 중복 병합 · crossHot 재계산)
```

- 해외 IP(현재 환경)에서도 14곳(기존 15곳 + v4.5.9 블라인드·이토랜드) + **v4.6.2 긱뉴스·OKKY(공식 RSS / 홈 SSR)** + **v4.6.6 리멤버 커뮤니티(__NEXT_DATA__ · Node fetch 403 → curl 1회 폴백 200)**, 국내 IP(갤럭시북)에서는 **v4.6.0 신규 5곳(쿨엔조이·다모앙·어미새·퀘이사존·오늘의유머)** 을 포함해 25곳이 수집됩니다. 2026-12-27 v4.6.2 실측: 해외 IP에서 긱뉴스 20건 · OKKY 10건 `ok: true` (기존 17곳 `ok: true`) + v4.6.0 5곳은 국내 IP 실측 HTML로 파서 검증 완료(쿨엔조이 28 · 다모앙 30 · 어미새 18 · 퀘이사존 30 · 오늘의유머 30건). 2026-12-28 v4.6.6 실측: 리멤버 커뮤니티 44~45건 `ok: true`(성인 본문 1건 하드 제외) → 같은 날 게스트 댓글 로그인 벽 필터로 댓글 0개 글만 수집(4~5건 · `allowEmpty`). 2026-12-29 v4.8.4 실측(해외 IP): 아카라이브 80건(베스트 라이브 1~3페이지 · Node fetch 403 → curl 폴백 200) · 딜바다 44건(국내핫딜 1~3페이지 · Node fetch 200) · 리멤버 20건(베스트글 20건 댓글 유무 무관 + 댓글 0개 새글). 2026-12-30 v4.8.5 실측(해외 IP): 디시인사이드 80건(실시간 베스트 1~2페이지 · 상한 80 · Node fetch 403 Cloudflare 챌린지 → curl 폴백 200 · 성인·NSFW 2건 하드 제외 · 민감 분류 8건).
- **v4.6.0 국내 전용 5곳의 해외 IP 차단**: 쿨엔조이(타임아웃) · 다모앙·오늘의유머(Cloudflare 403) · 어미새(nginx 403) · 퀘이사존(Cloudflare 보안 확인 403) → 수집기는 실패로 세지 않고 `meta.status[site].skipped: true` 로 건너뛰며 직전 수집분을 `stale: true` 로 유지합니다(직전 수집분이 없으면 `ok: false` 건너뜀).
- **에펨코리아 · 루리웹 · 뽐뿌 · 웃긴대학** 실데이터는 국내 IP(집 갤럭시북)에서 채워지며, `--only` 실행 시 기존 실수집분이 보존됩니다.
- **알구몬**은 봇 차단으로 수집 목록에서 제외(보류)했습니다. 파서 함수는 재개 대비로 코드에만 남겨 둡니다. (다모앙은 v4.6.0에서 `damoang.net/best` 주간 인기글로 라인업 복귀 — 예전 `/free` 파서 `parseDamoang` 도 코드에 유지)
- 실패 사이트는 이전 실제 수집분이 있으면 `stale: true`로 유지하고(연속 실패에도 계속 유지), 실제 수집분이 없으면 0건으로 숨깁니다. **예시(sample) 카드는 라이브 피드에 넣지 않습니다**(기본 `--no-samples`, `--samples` 로만 켜짐). fmkorea 는 v4.8.2 부터 **갤럭시북의 실제 Chrome/Edge(Playwright `playwright-core`)로 1회 1페이지만** 수집하고 성공 후 90분 간격·차단 시 120→240분 백오프 쿨다운을 둡니다. quasarzone 은 v4.8.3 부터 **화면 밖 headed 실제 Chrome/Edge(`headless:false` · `--window-position=-32000,-32000`)로 1회 1페이지만** 수집(성공 후 120분 간격 · 챌린지/오류 120→240분 백오프 · 직전 수집분 stale 유지, 자세한 설치·수동 통과·롤백은 `collector/README.md`). dcinside 는 v4.8.6 부터 **실제 Chrome/Edge(`headless:true` 기본 · `--headed`/`--offscreen`)로 dcbest 1페이지만** 수집(성공 후 90분 간격 · 챌린지 120→240분 백오프 · 브라우저 없으면 90분 스킵 · 직전 수집분 stale 유지).

## 데이터·광고 자리 요약

- `feed.json` → `meta.status`(사이트별 성공/건수/오류), `meta.totals`(real/stale/sample/merged), `meta.merged`(교차 사이트 중복 병합 기록), `meta.crossHot.topics`(여러 곳 화제 키워드), `items[]`(rank는 사이트 내 순위 · 사이트별 최대 80건(v4.6.1), 교차 키워드 글은 `crossHot: { count, sites, keyword }`, 병합된 글은 `alsoSites`).
- 앱 "전체 TOP"은 28개 사이트를 **1위 → 2위 → 3위 라운드로빈**으로 섞어 보여 줍니다.
- **성인·NSFW 하드 필터(v4.5.9 → v4.6.0 5곳 적용)**: v4.6.0 신규 5곳(쿨엔조이·다모앙·어미새·퀘이사존·오늘의유머)도 같은 필터를 거칩니다. 이토랜드 HIT·블라인드·신규 5곳 글은 제목·태그에 `약후·ㅇㅎ·후방·19금·성인·그라비아·자위·섹시·G컵·노출·야짤·야동·꼴·몸매·비키니·가슴·골반·란제리·속옷` 이 있으면 수집 단계에서 완전히 뺍니다(App Store 1.2 · 앱의 숨기기 토글과 무관). 앱 `SENSITIVE_RE` 에도 같은 단어를 추가했습니다.
- **핫딜 탭(v3.5 → v4.8.4)**: 전용 핫딜 소스(`ppomppu` · `coolenjoy` · `quasarzone` · `dealbada` · `hotdeal: true`)와 `category`가 `핫딜·지름·할인정보·쇼핑`인 글만. 제목의 '할인·반값' 같은 단어만으로는 핫딜로 넣지 않습니다.
- 광고 자리: 피드 **6번째 카드 뒤** 네이티브(`.ad-native`) + **하단 고정 배너**(`.ad-banner`). 출시 시 AdMob으로 교체할 placeholder이며 점선 + `AD` 칩으로만 표시됩니다.
- 북마크: `localStorage` 키 `oneultop.saved.v1`, 설정: `oneultop.prefs.v1`(`hideSensitive`·관심 커뮤니티 `sites`), 온보딩 완료: `oneultop.onboarded.v1`, 마지막 확인 글: `oneultop.seen.v1`, 마지막 열람 시각(v3.4 NEW 판정): `oneultop.lastSeenAt.v1`, 최근 정상 피드 캐시: `oneultop.feed.cache.v1`, **v3.5**: 최근 본 글 `oneultop.recent.v1`(최대 50), 숨긴 글 `oneultop.hidden.v1`, 화면 모드 `oneultop.theme.v1`(`system|light|dark`).
- 설정(관심 커뮤니티·화면 모드·글씨 크기·키워드·숨긴 글): 헤더 톱니(설정) 버튼 또는 `?onboarding=1` 쿼리(설정 시트 바로 열기). 첫 실행에는 온보딩 팝업이 뜨지 않습니다.
- 저작권: 제목과 원문 링크만 모아 표시하며, 본문은 저장·재게시하지 않습니다. 앱 하단에 안내 문구 포함.
