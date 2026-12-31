# 오늘의탑 — 28곳 통합 수집기 (GitHub Actions + 갤럭시북 분담 · v4.8.6)

`에펨코리아 · 개드립 · 루리웹 · 더쿠 · 네이트판 · 뽐뿌 · 클리앙 · 보배드림 · 인스티즈 · MLB파크 · 인벤 · 82쿡 · SLR클럽 · 웃긴대학 · 와이고수 · 블라인드 · 이토랜드 · 쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머 · 긱뉴스 · OKKY · 리멤버 커뮤니티 · 아카라이브 · 딜바다 · 디시인사이드` 28개 커뮤니티의 인기글을 순차 수집해서
앱이 읽는 `../app/data/feed.json` 한 파일로 합쳐 주는 스크립트입니다.

- 저장소: <https://github.com/seongjoocho/oneultop> (private)
- **v4.8.6 dcinside 브라우저 수집(`dcinside_browser.mjs`)**: 2026-12-30 08:46 KST 이후 갤럭시북에서 `gall.dcinside.com/board/lists/?id=dcbest` 가 Node fetch·curl 모두 **`HTTP 403 · Just a moment...`(Cloudflare 챌린지) 8연속 차단** → **dcinside 만 갤럭시북의 실제 Chrome/Edge(Playwright `playwright-core` · `channel: 'chrome'` → `'msedge'`)로 dcbest 1페이지**만 수집한다. 기본은 **`headless:true`** 이고, 막히면 `--headed`(눈에 보이는 창) · `--offscreen`(화면 밖 headed · `--window-position=-32000,-32000`) · `--warmup`(보이는 창 1회 수동 통과) 을 쓴다. `tr.ub-content.us-post` 셀렉터 대기 최대 **15초**, 성공하면 기존 `parseDcinside` 그대로 파싱(성인·NSFW 하드 필터 · `classifySensitive` 유지). 성공 후 최소 **90분 쿨다운**, 챌린지(`Just a moment...`/403)는 **120분→최대 240분 백오프**, 브라우저 없음은 요청 없이 **90분 조용히 스킵**(재시도 0회 · 직전 수집분 `stale: true` 유지). 프로필은 전용 폴더 `collector/.dcinside_profile/` 만 쓴다(사용자 기본 Chrome 프로필 미사용 · `.gitignore`). v4.8.5 의 `?page=2·3` 페이지 수집은 없앰다(1페이지 · 브라우저만). 자세한 설치·수동 1회 통과·롤백은 [아래](#dcinside-브라우저-수집-v486) 참고.
- **v4.8.5 신규 1곳 — 디시인사이드**: **디시인사이드**(`dcinside` · `https://gall.dcinside.com/board/lists/?id=dcbest` '실시간 베스트' — 여러 갤러리 인기글 모음 · 1페이지 49행/2~3페이지 50행(설문·AD·공지 `icon_notice` 3행은 `us-post` 아님) · 1~3페이지 → 상한 80건 · `tr.ub-content.us-post[data-no]` 행 · `td.gall_tit > a[href=/board/view/?id=dcbest&no=…]` 안에서 썸네일 `div.thumimg`(빈 `thumimg3` 변형 포함)·아이콘 `em.icon_img`·`<strong>[기갤]</strong>`(갤러리 약칭 → `category`)을 뺀 나머지가 제목 · 댓글 `a.reply_numbox > span.reply_num` `[N]`(없으면 0) · 작성시각 `td.gall_date[title="YYYY-MM-DD HH:MM:SS"]`(KST) · 조회 `td.gall_count` · 추천 `td.gall_recommend` · 링크 `https://gall.dcinside.com/board/view/?id=dcbest&no=<번호>`(목록의 `_dcbest`·`page` 쿼리 제거) · **제목·갤러리 `isAdultNsfw` 하드 제외(NSFW 단어에 `은꼴`·`거유` 추가, 26개)** + `classifySensitive` · 해외 IP Node fetch 403 Cloudflare 챌린지 → `fetchText` curl 1회 폴백 200 · 2026-12-30 실측 80건(상한 · 1~2페이지 99행 중 성인·NSFW 2건 하드 제외) · 앱 `topic_classifier` 기본 주제 `dcinside: 'humor'`) · **v4.8.4 신규 2곳 + 리멤버 베스트글 20건**: **아카라이브**(`arcalive` · `https://arca.live/b/live` '베스트 라이브' — 채널별 추천 많은 글 모음 · `div.vrow.hybrid` 45행/페이지 · 1~3페이지 → 상한 80건 · 제목 `a.hybrid-title`(span.info 의 댓글 수 `[N]`·media-icon 제외) · 채널 배지 `a.badge[title]` → `category` · `<time datetime>` ISO · `col.vcol.col-view` 조회 · `col.vcol.col-rate` 추천 · 링크 `https://arca.live/b/live/<번호>` · **제목·채널 `isAdultNsfw` 하드 제외(NSFW 단어에 `창녀`·`치마속` 추가, 24개)** + `classifySensitive` · 해외 IP Node fetch 403 Cloudflare 챌린지 → `fetchText` curl 1회 폴백 200 · `isChallengeText` 가 정상 페이지의 `\"turnstile\":{siteKey}` 설정 키를 챌린지로 오인하지 않게 보정) · **딜바다**(`dealbada` · hotdeal · `https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic` 국내핫딜 1~3페이지(약 44건) · 그누보드 `div.tbl_head01` `tbody > tr`(공지 `tr.bo_notice` 제외) · `td.td_subject a[wr_id]` 제목(댓글 `span.cnt_cmt`·`span.sound_only` 제외) · `td.td_cate` → `category` · `td.td_date` 원문(`18:38`·`12-28`) · `td_num_g` 앞 `td_num` 조회 · `td_num_g` `추천 / 비추천` 앞 숫자 → 추천 · Node fetch 200 · **`isAdultNsfw` 하드 제외** + `classifySensitive`) · **리멤버**는 2026-12-29 사용자 지시("리멤버는 베스트글 20건 진행하자")로 **베스트글(`best_posts`) 20건을 댓글 유무와 관계없이 수집**하고 추천글·새글피드는 기존처럼 댓글 0개 글만 수집한다(`allowEmpty` 제거 — 27곳 모두 없음).
- **v4.8.3 quasarzone 화면 밖 브라우저 수집(`quasarzone_browser.mjs`)**: 2026-12-29 19:58~19:59 KST 갤럭시북 실측에서 `quasarzone.com/bbs/qb_saleinfo` 는 `headless:true` → `HTTP 403 · 잠시만 기다리십시오...` 로 막혔고, 같은 실제 Chrome/Edge 를 **`headless:false` + 창을 화면 밖(`--window-position=-32000,-32000`, `--window-size=1280,800`)**으로 띄우면 `ROWS=33 · 핫 딜 | 퀘이사존 QUASARZONE` 로 즉시 통과했다 → **quasarzone 만 화면 밖 headed 실제 Chrome/Edge(Playwright `playwright-core` · `channel: 'chrome'` → `'msedge'`)로 1회 1페이지만** 수집한다. `.v2-list-row` 셀렉터 대기 최대 **20초**, 성공하면 기존 `parseQuasarzone` 그대로 파싱(성인·NSFW 하드 필터 유지). 성공 후 최소 **120분 쿨다운**, 챌린지(`잠시만 기다리십시오...`/403)·오류·브라우저 없음은 **120분→최대 240분 백오프**(재시도 0회 · 직전 수집분 `stale: true` 유지). 프로필은 전용 폴더 `collector/.quasarzone_profile/` 만 쓴다(사용자 기본 Chrome 프로필 미사용 · `.gitignore`). v4.8.1 의 `?page=2·3` 페이지 수집은 없앴다(1페이지 · 브라우저만). 자세한 설치·수동 1회 통과·롤백은 [아래](#quasarzone-브라우저-수집-v483) 참고.
- **v4.8.2 fmkorea 브라우저 수집(`fmkorea_browser.mjs`)**:2026-12-29 06:45 KST 이후 에펨코리아는 curl·Node fetch 에 `HTTP 430/435 에펨코리아 보안 시스템`(Cloudflare Turnstile)만 돌려준다 → **fmkorea 만 갤럭시북의 실제 Chrome/Edge(Playwright `playwright-core` · `channel: 'chrome'` → `'msedge'`)로 1회 1페이지**만 수집한다. 성공 후 **90분 쿨다운**, 챌린지가 남으면 **120분→최대 240분 백오프**(재시도 0회 · 직전 수집분 `stale: true` 유지). playwright-core·Chrome/Edge 가 없으면 요청 없이 **90분 조용히 스킵**한다. 프로필은 전용 폴더 `collector/.fmkorea_profile/` 만 쓴다(사용자 기본 Chrome 프로필 미사용 · `.gitignore`). 기존 fmkorea 전용 `curlFetchFmkorea` 폴백은 제거했다. 자세한 설치·수동 1회 통과·롤백은 [아래](#fmkorea-브라우저-수집-v482) 참고.
- **v4.8.1 민감 오탐 수정 · 글 수 확장**: ① 와이고수 '엽게' 게시판 통째 adult 분류를 폐지(일반 유머·연예 글 62건이 숨겨지던 문제) — 대신 제목 성인어는 `isAdultNsfw` 하드 제외(빈유·러브호텔·AV 추가) + `classifySensitive` ② `의정부`(정부)·`재판매`(재판)·`민주`(아이돌 이름)·`국민연금추납`·`대학생총회`·`사고방식`/`보안 사고`·`흉기차` 오탐 가드 ③ 앱 `SENSITIVE_RE` 오탐 가드(`모여야`/`죽여야` 여야·연예대상 `후보`·`닭가슴살`·`계약후`·`합성인`·`노출고정`·`500MB` MB·`전라도` 폭설) ④ OKKY content-all 전체 탭(홍보광고 제외, 10 → 약 20건) ⑤ 긱뉴스 RSS + HTML 목록 1~3페이지(19 → 약 72건) ⑥ 퀘이사존 `?page=2·3` 추가(1페이지 유지 → 최대 80건, 2페이지 이후 실패는 조용히 무시).
- **v4.7 주제 분류(`topic_classifier.mjs`, 0토큰)**: 각 글에 `topic`(대표 1개 · 주제 10개 + `other`) · `tags`(보조 0~1개 · 제목에서 함께 걸린 다른 주제)를 붙인다. 룰은 `/team` 자문 실측(`sim_classify.py`) 그대로: 제목 강 키워드 > 보드(`category`) 성향 > 사이트 기본 성향 > 기타. 제외어(`EXCLUDE_WORDS`)로 동음이의어 오탐을 막고, 핫딜 항목(뽐뿌·쿨엔조이·퀘이사존 · `hotdeal:true`)은 분류하지 않는다. `app/js/topic_classifier.js` 와 같은 파일(바이트 동일 — `node --test collector/topic_classifier.test.mjs` 가 검사)이며, 앱은 `topic` 이 없는 옛 feed 도 이 룰로 즉시 분류한다. `meta.topics` 에 주제별 건수가 남는다. `crosshot.mjs` 불용어에는 `최근·생각보다·검토·반드시·분들·여성` 등 일반어가 추가됐다.
- **GitHub Actions가 30분마다 자동 수집(해외 IP OK, v3.5 10곳)**: 개드립 · 더쿠 · 네이트판 · 클리앙 · 보배드림 · 82쿡 · 인벤 · MLB파크 · 인스티즈 · SLR클럽
  → 새 워크플로 `downloads/collect_v35.yml`을 `.github/workflows/`에 올리면 `node collector/collect.mjs --only=dogdrip,theqoo,natepann,clien,bobaedream,82cook,inven,mlbpark,instiz,slrclub` 후 `feed.json` 자동 커밋·푸시
  (기존 `collect.yml`·`collect-2.yml`은 그대로 두어도 됨)
- **집 갤럭시북(국내 IP)이 30분마다 전 사이트 수집**: `OneulTop_Domestic_30m` 작업 스케줄러 → `run_domestic.bat` → `node collector/collect.mjs --delay=0 --no-samples` (28곳 전부: 국내 IP에서만 열리는 에펨·루리웹·뽐뿌·웃긴대학 + **v4.6.0 쿨엔조이·다모앙·어미새·퀘이사존·오늘의유머** + **v4.6.2 긱뉴스·OKKY** + **v4.6.6 리멤버 커뮤니티** + **v4.8.4 아카라이브·딜바다** + **v4.8.5 디시인사이드** 포함)
  → `run_domestic.bat` 더블클릭(또는 아래 세 줄) → `run_collect.bat`은 28곳 전부 수집용
- **알구몬**은 봇 차단으로 **수집 목록에서 제외(보류)** 했습니다. 재개 대비해 파서 함수(`parseAlgumon`)와 테스트만 코드에 남겨 둡니다.
- **v4.6.0 신규 5곳(국내 IP 전용)**: 쿨엔조이(핫딜) · 다모앙(`damoang.net/best` 주간 인기글) · 어미새 · 퀘이사존(핫딜) · 오늘의유머 — 5곳 모두 **해외 IP에서는 차단(403·타임아웃·0B)** 이라 `skipped: true` 로 건너뛰고 직전 수집분을 유지합니다(예전 `damoang.net/free` 파서 `parseDamoang` 도 재개 대비로 코드에 보존).
- 서로 `--only` 로 자기 담당만 다시 수집하므로 **상대가 채운 사이트의 데이터는 덮어쓰지 않고 그대로 보존**됩니다.
- **v3.5 수집 규칙**: 사이트별 상한 **30건** · 교차 사이트 중복·재탕 병합(정규화 제목 유사도 80%↑ 또는 정규화 URL 동일 → 댓글/조회 높은 1개만 남기고 `alsoSites` 로 출처 병합).
- **v4.6.1 글 수 확장**: 사이트별 상한 **30 → 80건** (`SITE_CAP=80`) · 공개 목록은 **1~3페이지 순차 요청**(페이지 사이 1.0~1.5초 딜레이 · `collectPaged`) — 개드립·루리웹·더쿠·네이트판·클리앙·보배드림·인벤·82쿡·SLR클럽·웃긴대학·와이고수·이토랜드·쿨엔조이·어미새·오늘의유머. 1페이지 실패는 기존처럼 직전 수집분 유지, 2페이지 이후 실패·빈 페이지·새 항목 0건은 조용히 멈추고 1페이지 결과 보존. 에펨코리아·다모앙·퀘이사존(Cloudflare)·블라인드·인스티즈·MLB파크·뽐뿌는 1페이지 유지.
- **v4.6.2 신규 2곳(해외 IP OK)**: **긱뉴스**(`geeknews` · `https://news.hada.io/rss/news` 공식 Atom RSS 약 20건 — CDATA 제목 · `utm_*` 뗀 링크 `https://news.hada.io/topic?id=<번호>` · `published` ISO · `author` · `summary` 200자 · 댓글·추천·조회 지표는 없어 `null`) · **OKKY**(`okky` · `https://okky.kr/` 홈 SSR 의 **"오늘의 인기글" TODAY_BEST 탭 패널** 약 10건 — `/todays-best` 는 CSR 이라 비어 있음 · `a[href="/articles/<번호>"]` · `category` 는 `/community/*`·`/spaces/*` 배지 · 댓글 수 괄호 · 데스크톱/모바일 중복은 id 로 제거 · 시각·조회·추천 `null`). 두 곳 모두 성인·NSFW 하드 필터(`isAdultNsfw`)를 거치며 1페이지(단일 응답)만 읽는다.
- **v4.6.6 신규 1곳(해외 IP OK · Node fetch 403 → curl 1회 폴백)**: **리멤버 커뮤니티**(`remember` · `https://community.rememberapp.co.kr/main` Next.js SSR `__NEXT_DATA__` 의 React Query `dehydratedState` — 베스트글 20 + 추천글 10 + 새글피드 15 약 45건 · 링크 `https://community.rememberapp.co.kr/post/<글 id>`(추천글은 추천 레코드 id 가 아닌 `postId`) · `category` 는 추천글의 `community{id,name}` 표(회사생활·이직/커리어·결혼생활·연애·재테크·자유주제) 또는 `boardName` · 조회 `viewCount` · 댓글 `commentCount` · 좋아요 `reaction.count.likeCount` · `createdAt` ISO(추천글은 `null`) · 제목·분류 `isAdultNsfw` + **본문 `SENSITIVE_ADULT_RE` 하드 필터**). Node fetch 는 Cloudflare 차단 페이지(`Attention Required! | Cloudflare` · 403)를 주고 같은 URL 의 curl 은 200 을 주므로, `isChallengeText` 에 그 차단 페이지 문구를 넣어 기존 curl 1회 폴백을 타게 했다. `skipOnBlock` 없음 · 1페이지(단일 응답)만 읽는다. **2026-12-28 게스트 댓글 로그인 벽 필터**: 리멤버는 게스트(`isGuest: true`)에게 전역 clientConfig `communityHideCommentsFromGuest: true` 로 댓글이 1개 이상인 글(실측 45건 중 40건 · 댓글 있는 글 전부)의 첫 '공감순' 댓글 1개 뒤를 "지금 바로 리멤버 회원이 되어 모든 댓글을 확인하세요" 오버레이(blur)로 덮고 댓글 API(`/posts/<id>/comments`)도 게스트에게 `data: []` 를 돌려준다(커뮤니티·게시판 구분 없음 · 별도 공개 플래그 없음). 댓글 0개인 글만 벽 없이 열리므로 **`commentCount === 0` 인 글만 수집**하고(실측 45건 중 4~5건) 필터로 정상 0건일 수 있어 `allowEmpty: true`(정상 0건은 오류가 아님 · 목록 자체가 없으면 실패).

### 갤럭시북 초간단 세팅 (최초 1회 clone 후)

```bat
cd C:\...\oneultop
git pull --rebase --autostash origin main
node collector\collect.mjs --only=fmkorea,ruliweb,ppomppu,humoruniv
git add app\data\feed.json && git commit -m "feed: 국내 4곳" && git push origin HEAD:main
```

- `collector\run_domestic.bat` **더블클릭 한 번**이면 위 4줄(pull → 국내 4곳 수집 → commit → push)을 전부 해 줍니다.
  - v3.4부터 **기본은 `pause` 없이 자동 종료** — 작업 스케줄러(`schtasks`) 무인 실행에서 창이 멈춰 있지 않습니다.
  - 결과를 보면서 실행하려면 인자를 붙이세요: `run_domestic.bat --pause`
  - v3.5부터 `git pull --rebase --autostash` 가 **실패(충돌·네트워크)해도 중단하지 않고** `git rebase --abort` 로 안전 복구한 뒤 수집을 계속합니다.
- 최초 clone: `git clone https://github.com/seongjoocho/oneultop.git` (private 이라 GitHub 로그인 필요).

- **의존성 0개** — Node.js 18 이상만 있으면 됩니다 (내장 `fetch` / `TextDecoder`). **단, fmkorea(v4.8.2)·quasarzone(v4.8.3)·dcinside(v4.8.6) 브라우저 수집만 예외**: `playwright-core` 1개 패키지 + Chrome/Edge 설치 필요(아래 [fmkorea 브라우저 수집](#fmkorea-브라우저-수집-v482) · [quasarzone 브라우저 수집](#quasarzone-브라우저-수집-v483) · [dcinside 브라우저 수집](#dcinside-브라우저-수집-v486)).
- 사이트 간 **1.5~2초 랜덤 딜레이**, 요청 **타임아웃 15초**, **순차 실행**(동시 요청 없음).
- 한 사이트가 실패해도 **나머지 사이트 결과는 그대로 저장**되고, 실패 사유는 `meta.status`에 남습니다.
- 실패한 사이트는 ① 직전 `feed.json`에 실제 수집분이 있으면 `stale: true`로 유지(연속 실패에도 계속 유지), ② 없으면 0건으로 숨깁니다. **라이브 feed.json 에는 예시(`sample: true`) 카드를 넣지 않습니다** (v4.5.5 — 기본 `--no-samples`, `--samples` 로만 생성).
- **fmkorea 쿨다운(v4.5.5 → v4.8.2)**: 에펨코리아는 `HTTP 430/435`(에펨코리아 보안 시스템 · Cloudflare Turnstile)가 잦아, **v4.8.2 부터는 실제 Chrome/Edge 브라우저로 1회 1페이지만** 수집한다. 직전 성공 후 **90분 간격**, 차단(403/429/430/435 · 챌린지)되면 **120분 → 최대 240분 백오프**를 둔다. 쿨다운 중에는 사이트를 두드리지 않고 직전 실제 수집분을 `stale: true`로 유지한다(`meta.status.fmkorea` 에 `cooldownUntil`·`lastOkAt`·`blockedStreak` 기록, `--force` 로 무시). playwright-core·Chrome/Edge 가 없으면 요청 없이 `cooldownMs` 90분으로 조용히 스킵한다.
- **quasarzone 쿨다운(v4.8.3)**: 퀘이사존은 **v4.8.3 부터 화면 밖 headed 실제 Chrome/Edge(`headless:false` · `--window-position=-32000,-32000`)로 1회 1페이지만** 수집한다. 직전 성공 후 **120분 간격**, 챌린지(403 · `잠시만 기다리십시오...`)·오류·브라우저 없음·0건은 모두 **120분 → 최대 240분 백오프**를 둔다(`err.cooldownBackoff` · 재시도 0회 · `meta.status.quasarzone` 에 `cooldownUntil`·`lastOkAt`·`blockedStreak` 기록, `--force` 로 무시 · 직전 수집분 `stale: true` 유지). playwright-core·Chrome/Edge 가 없거나 **작업 스케줄러가 비대화형(SYSTEM) 세션이라 창을 못 띄우면** 요청 없이 120분 조용히 스킵한다. **v4.8.7 조건부 자동 초기화**: Cloudflare 403이 연속 2회 이상(`blockedStreak >= 2`)이 되면(직전 1 + 이번 실패 = 2 부터) 전용 프로필 `collector/.quasarzone_profile/` 을 1회 삭제하고 **딱 1회만** 새로 시도한다(성공·`blockedStreak < 2`·챌린지가 아닌 실패는 정상 통과 쿠키 `cf_clearance` 유지를 위해 삭제 안 함 · 재시도도 실패하면 기존 240분 백오프 그대로 · 무한 재시도 없음 · Windows 파일 잠금 `EBUSY/EPERM` 으로 삭제가 실패해도 크래시 없이 로그만 남기고 기존 백오프).
- **dcinside 쿨다운(v4.8.6)**: 디시인사이드 실시간 베스트(`dcbest`)는 **v4.8.6 부터 실제 Chrome/Edge(`headless:true` 기본 · `--headed`/`--offscreen` 옵션)로 dcbest 1페이지**만 수집한다. 직전 성공 후 **90분 간격**, 챌린지(`Just a moment...` · HTTP 403)는 **120분 → 최대 240분 백오프**, playwright-core·Chrome/Edge 가 없으면 요청 없이 `cooldownMs` 90분으로 조용히 스킵한다(`meta.status.dcinside` 에 `cooldownUntil`·`lastOkAt`·`blockedStreak` 기록 · `--force` 로 무시 · 재시도 0회 · 직전 수집분 `stale: true` 유지).

### fmkorea 브라우저 수집 (v4.8.2)

에펨코리아만 **갤럭시북의 실제 Chrome/Edge**로 1회 1페이지(`https://www.fmkorea.com/best`)를 연다. 다른 24곳은 기존과 똑같다.

**최초 1회 설치 (cmd · collector 폴더에서)**
```bat
cd /d "%USERPROFILE%\oneultop\collector"
npm install --no-save playwright-core
```
- 브라우저는 설치하지 않는다 — 이미 있는 **Chrome → Edge** 를 채널로 쓴다(둘 다 없을 때만 Playwright 내장 chromium 시도).
- Node 가 20 미만이면: `npm install --no-save playwright-core@1.49.1`

**확인 (1회 · feed.json 은 건드리지 않음)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\fmkorea_browser.mjs --check
```
- `✅ 성공: N건 · chrome · HTTP 200 · …` 가 나오면 끝. 다음 30분 스케줄러(`OneulTop_Domestic_30m`)가 자동으로 브라우저 수집을 한다(성공 후 90분 쿨다운).
- `❌ 실패: 보안 챌린지 …` 가 나오면 아래 **수동 1회 통과**를 해 본다.

**수동 1회 통과 (headless 가 막힐 때만)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\fmkorea_browser.mjs --warmup
```
- 눈에 보이는 Chrome/Edge 창이 열리고 보안 확인(Turnstile)이 뜨면 **사람 확인을 1회 직접 통과**한다 → 통과 후 목록이 열리면 창이 자동으로 닫히고, 쿠키가 전용 프로필 `collector/.fmkorea_profile/` 에 남는다. 다시 `--check` 로 확인.
- 이 프로필은 fmkorea 전용 별도 폴더다 — **사용자의 기본 Chrome 프로필은 절대 건드리지 않는다.**

**메모**
- Playwright 최신판의 `headless: true` 는 Chrome/Edge 의 new headless(Chrome 132+ `--headless`) 로 연다 — 별도 `--headless=new` 인자 없이 그대로 둔다. `--check --headed` 로 눈에 보이는 창에서 확인할 수도 있다.
- 1회 1페이지 · 내부 자동 재시도 0회 · 챌린지면 즉시 실패 반환(기존 차단 백오프 120→240분) · 직전 수집분 `stale: true` 유지.
- `meta.status.fmkorea` 에 `cooldownUntil` · `lastOkAt` · `blockedStreak` 가 그대로 남는다. `--force` 로 쿨다운만 무시하고 1회 시도할 수 있다(`node collector\collect.mjs --only=fmkorea --force`).
- **롤백**: GitHub `main` 에서 이 패치 커밋을 `git revert` 후 갤럭시북에서 `git pull --ff-only origin main` → 이전(curl 폴백) 코드로 돌아간다. 환경변수 `FM_BROWSER_HEADLESS=0` 으로 headless 만 끄고 창을 띄워 수집할 수도 있다.
- 실패 원인 예: `브라우저 수집기 준비 안 됨`(playwright-core 미설치) · `브라우저 실행 실패`(Chrome/Edge 없음 · 프로필 잠금) · `보안 챌린지` · `목록 없음`(마크업 변경).

### quasarzone 브라우저 수집 (v4.8.3)

퀘이사존(`https://quasarzone.com/bbs/qb_saleinfo`)만 **갤럭시북의 실제 Chrome/Edge 를 화면 밖 headed(`headless:false` · `--window-position=-32000,-32000`)** 로 띄워 1회 1페이지만 연다. 다른 24곳은 기존과 똑같다(fmkorea 와 같은 `playwright-core` 설치를 그대로 쓴다).

- 2026-12-29 19:58~19:59 KST 갤럭시북 실측: `headless:true` → `HTTP 403 · TITLE=잠시만 기다리십시오...` (쿠키가 저장돼 있어도 차단) · **`headless:false` → `ROWS=33 · TITLE=핫 딜 | 퀘이사존 QUASARZONE` 즉시 통과**. 그래서 headless 가 아니라 '화면 밖 headed' 로 연다.
- 실행 인자: `--window-position=-32000,-32000`, `--window-size=1280,800`, `--no-first-run`, `--no-default-browser-check` — 창이 화면 밖으로 나가 보이지 않는다.
- `.v2-list-row` 셀렉터를 최대 **20초** 기다린 뒤(보안 확인이 스스로 통과해 다시 그려지는 시간 포함) 화면의 HTML 을 판정한다 → 성공이면 기존 `parseQuasarzone` 그대로 파싱(성인·NSFW 하드 필터 유지).
- 1회 1페이지 · 내부 자동 재시도 0회 · **성공 후 120분 쿨다운** · 챌린지(`잠시만 기다리십시오...`/403)·오류·브라우저 없음은 **120분→최대 240분 백오프** · 직전 수집분 `stale: true` 유지.
- **v4.8.7 조건부 자동 초기화**: Cloudflare 403 연속 차단이 `blockedStreak >= 2` 가 되면(직전 1회 + 이번 403 = 2 부터, 또는 이미 2 이상인 상태에서 또 403) 전용 프로필 `collector/.quasarzone_profile/` 을 **1회 삭제**하고 **딱 1회만** 새로 시도한다(`collectQuasarzoneWithAutoReset`). 성공 · `blockedStreak < 2` · 챌린지가 아닌 실패(목록 없음·브라우저 없음)는 쿠키(`cf_clearance`) 보존을 위해 삭제하지 않는다. 재시도도 실패하면 기존 백오프(120→240분)를 그대로 적용하고 무한 재시도는 없다. Windows 파일 잠금(`EBUSY`/`EPERM`)으로 삭제가 실패해도 던지지 않고 `프로필 자동 초기화 실패(코드: 메시지)` 로그만 남긴 뒤 재시도 없이 기존 백오프로 넘어간다.
- 프로필은 전용 폴더 `collector/.quasarzone_profile/` 만 쓴다 — **사용자의 기본 Chrome 프로필은 절대 건드리지 않는다.**

**확인 (1회 · feed.json 은 건드리지 않음)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\quasarzone_browser.mjs --check
```
- `✅ 성공: N건 · chrome · HTTP 200 · …` 가 나오면 끝. 다음 30분 스케줄러(`OneulTop_Domestic_30m`)가 자동으로 화면 밖 브라우저 수집을 한다(성공 후 120분 쿨다운).
- `❌ 실패: 보안 챌린지 …` 가 나오면 아래 **수동 1회 통과**를 해 본다.
- 설치가 안 돼 있으면 fmkorea 와 같은 한 줄: `cd /d "%USERPROFILE%\oneultop\collector"` → `npm install --no-save playwright-core`

**수동 1회 통과 (보안 확인이 남을 때만)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\quasarzone_browser.mjs --warmup
```
- 눈에 보이는 Chrome/Edge 창이 열린다. 보안 확인이 뜨면 **사람 확인을 1회 직접 통과**한다 → 목록이 열리면 창이 자동으로 닫히고 쿠키가 전용 프로필 `collector/.quasarzone_profile/` 에 남는다. 다시 `--check` 로 확인.

**메모 · 한계**
- 창을 띄우려면 **작업 스케줄러(`OneulTop_Domestic_30m`)가 '로그온한 사용자가 있을 때만 실행(Interactive)' 세션**이어야 한다. SYSTEM/비대화형 세션이면 Chrome 창이 못 떠 실행 실패 → `unavailable` 로 **120분 조용히 스킵**(요청 0회 · 직전 수집분 stale 유지).
- `meta.status.quasarzone` 에 `cooldownUntil` · `lastOkAt` · `blockedStreak` 가 그대로 남는다. `--force` 로 쿨다운만 무시하고 1회 시도할 수 있다(`node collector\collect.mjs --only=quasarzone --force`).
- 실패 원인 예: `브라우저 수집기 준비 안 됨`(playwright-core 미설치) · `브라우저 실행 실패`(Chrome/Edge 없음 · 프로필 잠금 · 비대화형 세션) · `보안 챌린지`(403 · 잠시만 기다리십시오...) · `목록 없음`(마크업 변경).
- **롤백**: GitHub `main` 에서 이 패치 커밋을 `git revert` 후 갤럭시북에서 `git pull --ff-only origin main` → 이전(curl·`?page=2·3` 수집) 코드로 돌아간다. 전용 프로필 삭제: `rmdir /s /q "%USERPROFILE%\oneultop\collector\.quasarzone_profile"`

### dcinside 브라우저 수집 (v4.8.6)

디시인사이드 실시간 베스트(`https://gall.dcinside.com/board/lists/?id=dcbest`)만 **갤럭시북의 실제 Chrome/Edge** 로 dcbest 1페이지를 1회 연다. 다른 27곳은 기존과 똑같다(fmkorea·quasarzone 과 같은 `playwright-core` 설치를 그대로 쓴다).

- 2026-12-30 08:46~12:46 KST 갤럭시북 실측: Node fetch·curl 모두 `HTTP 403 · Just a moment...`(Cloudflare 챌린지, 5,640 bytes) **8연속 차단** → v4.8.6 부터 브라우저 수집으로 전환.
- 기본은 **`headless:true`**(창이 뜨지 않는다). headless 가 막히면 `--check --headed`(눈에 보이는 창) · `--check --offscreen`(화면 밖 headed: `--window-position=-32000,-32000` · `--window-size=1366,900`) 로 확인하고, `--warmup` 으로 보이는 창에서 사람이 1회 통과해 쿠키를 전용 프로필에 남긴다.
- `tr.ub-content.us-post` (parseDcinside 가 읽는 게시글 행) 가 DOM 에 붙을 때까지 최대 **15초** 기다린 뒤(셀프 통과로 다시 그려지는 시간 포함) 화면의 HTML 을 판정한다 → 성공이면 기존 `parseDcinside` 그대로 파싱(성인·NSFW 하드 필터 · `classifySensitive` 유지).
- 1회 1페이지 · 내부 자동 재시도 0회 · **성공 후 90분 쿨다운** · 챌린지(403 · `Just a moment...`)는 **120분→최대 240분 백오프** · 브라우저 없음은 **90분 조용히 스킵** · 직전 수집분 `stale: true` 유지.
- 프로필은 전용 폴더 `collector/.dcinside_profile/` 만 쓴다 — **사용자의 기본 Chrome 프로필은 절대 건드리지 않는다.**

**확인 (1회 · feed.json 은 건드리지 않음)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\dcinside_browser.mjs --check
```
- `✅ 성공: N건 · chrome · HTTP 200 · …` 가 나오면 끝. 다음 30분 스케줄러(`OneulTop_Domestic_30m`)가 자동으로 브라우저 수집을 한다(성공 후 90분 쿨다운). 성공하면 2~5초, 챌린지로 막히면 15초 대기 뒤 `❌ 실패: 보안 챌린지 …`(약 18초).
- `❌ 실패: 보안 챌린지 …` 가 나오면 같은 줄을 `--check --offscreen` 으로 1회 더 시도하고, 그래도 막히면 아래 **수동 1회 통과**를 해 본다.
- 설치가 안 돼 있으면 fmkorea 와 같은 한 줄: `cd /d "%USERPROFILE%\oneultop\collector"` → `npm install --no-save playwright-core`

**수동 1회 통과 (보안 확인이 남을 때만)**
```bat
cd /d "%USERPROFILE%\oneultop"
node collector\dcinside_browser.mjs --warmup
```
- 눈에 보이는 Chrome/Edge 창이 열린다. 보안 확인이 뜨면 **사람 확인을 1회 직접 통과**한다 → 목록이 열리면 창이 자동으로 닫히고 쿠키가 전용 프로필 `collector/.dcinside_profile/` 에 남는다. 다시 `--check` 로 확인.

**메모 · 한계**
- 기본 `headless:true` 는 창이 필요 없어 **작업 스케줄러 세션(대화형/비대화형)과 무관**하다. `DC_BROWSER_HEADLESS=0` 이나 `DC_BROWSER_OFFSCREEN=1` 로 수집을 headed/화면 밖 창으로 바꿀 때만 작업 스케줄러(`OneulTop_Domestic_30m`)가 '로그온한 사용자가 있을 때만 실행(Interactive)' 세션이어야 한다(아니면 `unavailable` 로 90분 조용히 스킵).
- `meta.status.dcinside` 에 `cooldownUntil` · `lastOkAt` · `blockedStreak` 가 그대로 남는다. `--force` 로 쿨다운만 무시하고 1회 시도할 수 있다(`node collector\collect.mjs --only=dcinside --force`).
- 실패 원인 예: `브라우저 수집기 준비 안 됨`(playwright-core 미설치) · `브라우저 실행 실패`(Chrome/Edge 없음 · 프로필 잠금) · `보안 챌린지`(403 · Just a moment...) · `목록 없음`(마크업 변경).
- **롤백**: GitHub `main` 에서 이 패치 커밋을 `git revert` 후 갤럭시북에서 `git pull --ff-only origin main` → 이전(fetch 1~3페이지 · curl 폴백) 코드로 돌아간다. 전용 프로필 삭제: `rmdir /s /q "%USERPROFILE%\oneultop\collector\.dcinside_profile"`

---

## 1. 갤럭시북에서 실행하기

### 준비 (최초 1회)
1. Node.js 18 이상 설치 → <https://nodejs.org> 에서 **LTS** 다운로드 후 다음-다음.
2. cmd 창에서 확인:
   ```bat
   node -v
   ```
   `v18.x` 이상이 나오면 OK. (Windows 10 1803 이상에는 `curl.exe`가 기본 내장이라 더쿠 Cloudflare 폴백이 자동으로 동작합니다.)

### 매번 실행
- **`run_collect.bat` 더블클릭** → 14곳 수집 → `..\app\data\feed.json` 갱신 → 결과 요약 출력 → 창이 남아 있어 결과 확인 가능.
- 콘솔에서 직접 돌릴 때 (이 폴더에서):
  ```bat
  node collect.mjs
  node collect.mjs --only=dogdrip,theqoo,natepann    :: 특정 사이트만
  node collect.mjs --quiet                            :: 요약 로그만
  node collect.mjs --delay=2000                       :: 사이트 간 딜레이(ms) 고정
  node collect.mjs --samples                          :: 실패 사이트에 예시 카드 채우기 (로컬 미리보기 전용 · 기본은 꺼짐)
  node collect.mjs --force                            :: fmkorea·quasarzone·dcinside 쿨다운 무시하고 바로 요청
  node collect.mjs --out=..\app\data\feed.json        :: 출력 경로 지정 (기본값과 동일)
  ```

### 종료 코드
| 코드 | 의미 |
|---|---|
| `0` | 한 사이트 이상 성공 (feed.json 갱신됨) |
| `2` | 14곳 모두 실패 (예: 인터넷 끊김) — feed.json은 직전 상태 유지 |
| `1` | 스크립트 오류 |

### 작업 스케줄러 등록 (선택)
1. `Win + R` → `taskschd.msc` → **기본 작업 만들기**
2. 트리거: 매일 / 또는 1시간마다 반복
3. 동작: **프로그램 시작** → 프로그램 `C:\...\work\oneultop\collector\run_collect.bat` (시작 위치는 이 폴더)
4. 완료 후 "속성 → 일반 → **사용자가 로그온할 때만 실행** + **숨김**" 체크 → 창이 뜨지 않게 실행
5. (선택) cmd 한 줄 등록 예시:
   ```bat
   schtasks /create /tn "오늘의탑 수집" /tr "\"C:\Users\<계정>\...\work\oneultop\collector\run_collect.bat\"" /sc HOURLY /mo 2
   ```
   자동 실행 중 `pause`를 건너뛰려면 환경 변수 `NO_PAUSE=1`을 설정하세요:
   ```bat
   setx NO_PAUSE 1
   ```

---

## 2. 파일 구성

```
oneultop/
├─ .github/workflows/collect.yml   GitHub Actions: 2시간마다 개드립·더쿠·네이트판 수집 → feed.json 자동 커밋·푸시
├─ app/data/feed.json              앱이 읽는 수집 결과 (워크플로·갤럭시북이 함께 갱신)
└─ collector/
   ├─ collect.mjs       28곳 수집기 본체 (Node 18+, 외부 패키지 없음)
   ├─ fmkorea_browser.mjs  v4.8.2 에펨코리아 전용 실제 Chrome/Edge 수집(Playwright playwright-core 동적 import · 전용 프로필 .fmkorea_profile)
   ├─ fmkorea_browser.test.mjs  위 모듈 단위 테스트 (node --test collector/fmkorea_browser.test.mjs)
   ├─ quasarzone_browser.mjs  v4.8.3 퀘이사존 전용 '화면 밖 headed' 실제 Chrome/Edge 수집(Playwright playwright-core 동적 import · headless:false · 전용 프로필 .quasarzone_profile · .v2-list-row 대기 20초)
   ├─ quasarzone_browser.test.mjs  위 모듈 단위 테스트 (node --test collector/quasarzone_browser.test.mjs)
   ├─ dcinside_browser.mjs  v4.8.6 디시인사이드 실시간 베스트(dcbest) 전용 실제 Chrome/Edge 수집(Playwright playwright-core 동적 import · headless:true 기본 · --headed/--offscreen/--warmup · 전용 프로필 .dcinside_profile · tr.ub-content.us-post 대기 15초)
   ├─ dcinside_browser.test.mjs  위 모듈 단위 테스트 (node --test collector/dcinside_browser.test.mjs)
   ├─ samples.mjs       수집 대기 사이트에 표시할 "예시" 문구 (로컬 `--samples` 미리보기 전용, 라이브 피드엔 안 들어감)
   ├─ run_collect.bat   14곳 전부 수집 (Windows 더블클릭/작업 스케줄러용, UTF-8, chcp 65001)
   ├─ run_domestic.bat  28곳 전부 수집(국내 IP 갤럭시북) + git pull/commit/push(feed 브랜치) 까지 한 번에
   ├─ crosshot.mjs      「N곳 동시 HOT」 교차 급상승 키워드 클러스터러 (feed.json 의 crossHot·지금 화제 계산)
   ├─ threads_draft.mjs Threads(@oneultop.kr) 글 초안 생성기 — feed.json 만 읽는 로컬 로직, 기본 드라이런
   ├─ threads_draft.test.mjs  위 생성기 단위 테스트 (node --test collector/threads_draft.test.mjs)
   ├─ ig_card.mjs       Instagram(@oneultop.kr) 카드뉴스 생성기 — 1080×1350 4:5 PNG/JPG + 캡션(아침 오늘의탑·저녁 오늘의쇼핑)
   ├─ ig_card.test.mjs  위 생성기 단위 테스트 (node --test collector/ig_card.test.mjs · @napi-rs/canvas 필요)
   ├─ ig_reels.mjs      Instagram Reels 합성기 — 카드 PNG + 무드 루프 배경 → 1080×1920 9:16 · 7초 MP4(H.264 · yuv420p · 30fps · AAC 무음 · faststart)
   ├─ ig_reels.test.mjs 위 합성기 단위 테스트 + 실제 2초 합성 스펙 검증 (node --test collector/ig_reels.test.mjs · ffmpeg 필요 시 자동 skip)
   ├─ assets/reels_bg_morning.mp4 · reels_bg_evening.mp4  Higgsfield 공용 무드 루프 배경(1080×1920 · 24fps · 무음 최적화, morning 634KB · evening 381KB)
   ├─ ig_publish.mjs    Instagram API 발행기 (IMAGE/REELS · graph.instagram.com · media → status_code 폴링 → media_publish · 기본 드라이런)
   ├─ ig_publish.test.mjs  발행기 단위 테스트 (node --test collector/ig_publish.test.mjs)
   ├─ ig-autopost.workflow.yml  Instagram 자동 발행 워크플로 원본 사본 (.github/workflows/ig-autopost.yml)
   └─ README.md         이 문서
```

출력: `work/oneultop/app/data/feed.json`

---

## 3. 사이트별 수집 방식과 현황

| 사이트 | 요청 URL | 파서 | 해외 IP(현재 환경) 실측 | 갤럭시북(국내 IP) 기대 |
|---|---|---|---|---|
| **개드립** | `https://www.dogdrip.net/dogdrip` | Rhymix webzine `li.webzine` → `a.title-link[data-document-srl]`, 댓글/추천/시간 | ✅ **성공 23건** (200, 0.11s) | ✅ 그대로 성공 |
| **더쿠** | `https://theqoo.net/hot` + 쿠키 `THEQOO_SQUARE_NO_POLITICS=1` | 표 `tr` → `td.title a`, 댓글 `a.replyNum`, 조회 `td.m_no`, 카테고리 `td.cate` (정치 카테고리는 항상 제외) | ✅ **성공 20건** (curl 폴백, 0.24s) — Node 요청만 403 챌린지 | ✅ Node 요청도 바로 성공할 가능성 큼 |
| **네이트판** | `https://pann.nate.com/talk/ranking` | `ul.post_wrap > li` → `div.rankNum`, `h2 a[title]`, `span.reple-num`, `span.count`(조회), `span.rcm`(추천) | ✅ **성공 50건** (200, 0.99s) | ✅ 그대로 성공 |
| **에펨코리아** | `https://www.fmkorea.com/best` | 게시글 `<li>`의 `<h3 class="title"><a>`만 제목으로 읽음(링크 3형식: `/best/<id>`, `/<id>`, `/index.php?…document_srl=<id>`). `pc_voted_count`의 ‘추천 N’ 링크·상단 공지 표(`table.common_notice`, `tr.notice`)는 제외. 댓글 `span.comment_count [N]`, 추천 `pc_voted_count .count`, 시각 `span.regdate`, 카테고리 `span.category` | ⚠️ 일반 HTTP(curl·fetch)는 `HTTP 430/435 에펨코리아 보안 시스템`(Turnstile) 차단 → **v4.8.2 부터 실제 Chrome/Edge 브라우저(`fmkorea_browser.mjs`)로 1회 1페이지 수집** · 성공 후 90분 쿨다운 | ✅ 2026-12-24 갤럭시북 수집분(24건) 마크업으로 파서 수정·검증 완료 (`collector/parsers.test.mjs`) |
| **루리웹** | `https://bbs.ruliweb.com/best/humor` | `table.board_list_table` 의 `tr.table_body` 행만 읽음. `/best/board/<게시판>/read/<번호>` 링크만 채택(핫딜 홍보 `/market/…` 행·공지 행 제외). 제목은 `strong.text_over` / `span.text_over`, 댓글 `span.num_reply (N)`, 추천 `td.recomd`, 조회 `td.hit`, 시각 `td.time`. 뉴스·취미갤·푸터 메뉴 링크는 표 밖이라 자동 제외 | ⚠️ 실패 — TCP 연결 타임아웃(해외 대역 차단 추정) | ✅ 2026-12-24 갤럭시북 수집분 마크업으로 파서 수정·검증 완료 (24건→31건, 메뉴·기사 0건) |
| **뽐뿌** | 1순위 `rss.php?id=ppomppu` → 2순위 `zboard.php?id=ppomppu` | RSS `<item>` 파싱(`<hits>[추천|조회|댓글|…]</hits>` 포함), 폴백은 `zboard.php?...no=` 링크 블록 | ⚠️ 실패 — RSS `200 0 bytes`, 게시판 `403` | ✅ 2026-12-24 RSS는 **XML 선언 UTF-8**(헤더 charset은 euc-kr) — 본문 선언 우선 자동 판별로 디코딩 |
| **인스티즈**(v3.5) | `https://www.instiz.net/pt` | `realchart_item_a.sbj > a[instiz.net/pt/<id>]`, 제목 `span.post_title`, 댓글 `span.cmt` (다른 슬라이드 링크 제외) | ✅ **성공 12~14건** | ✅ 그대로 성공 |
| **MLB파크**(v3.5) | `https://mlbpark.donga.com/mp/b.php?b=bullpen&m=list` | 표 행 `div.tit > a.txt(m=view)`, 댓글 `a.replycnt [N]`, 조회 `span.viewV`, 시각 `span.date` (`a.list_word` 키워드 검색 링크 제외) | ✅ **성공 30건** | ✅ 그대로 성공 |
| **인벤**(v3.5) | `https://www.inven.co.kr/board/webzine/2097` | `tr` 행 · `a.subject-link`(공지 행 제외), `span.category` 분리, 댓글 `span.con-comment`, `td.date`/`td.view`/`td.reco` | ✅ **성공 30건** (상한) | ✅ 그대로 성공 |
| **82쿡**(v3.5) | `https://www.82cook.com/entiz/enti.php?bn=15` | `<div id="bbs"><table>` · `td.title > a[read.php?bn=15&num=…]`, `<em>N</em>` 댓글, `td.regdate`, 마지막 `td.numbers` 조회 (공지 `tr.noticeList` 제외) | ⚠️ 이 환경 연결 타임아웃(19:37 실측 HTML로 파서 검증 완료) | ✅ 수집 기대 |
| **SLR클럽**(v3.5) | `https://www.slrclub.com/bbs/zboard.php?id=hot_article` | `td.list_ctgry` 행 · `td.sbj > a[vx2.php…no=]`, 링크 뒤 `[N]` 댓글, `td.list_date`/`list_vote`/`list_click` (정치게시판 → `sensitive` 플래그) | ✅ **성공 30건** | ✅ 그대로 성공 |
| **웃긴대학**(v3.5 · 국내) | `https://web.humoruniv.com/board/humor/list.html?table=pds` | `tr#li_chk_pds-<번호>` 행 · `span#title_chk_*` 제목, `span.list_comment_num [N]`, `td.li_date`, 첫 `td.li_und` 조회, `span.o` 추천 | ⚠️ WAF 빈 페이지(해외 IP) — 브라우저 렌더 HTML로 파서 검증 | ✅ 국내 IP 수집 기대 |
| **와이고수**(v4.5) | `https://ygosu.com/board/real_article` | `tr` 행 · `td.tit` 의 `span.category [말머리]` + `a(/board/<게시판>/<번호>/)`, `span.reply_cnt`, `td.read`/`td.date`/`td.vote` (공지·광고 제외 · v4.8.1 엽게 통째 adult 분류 폐지, 제목 성인어만 — `isAdultNsfw` 하드 제외) | ✅ **성공 25건** | ✅ 그대로 성공 |
| **블라인드**(v4.5.9) | `https://www.teamblind.com/kr/` | 홈 SSR `div.article` → `span.topic_tit` · `a.tit(/kr/post/<슬러그>)` · `span.like` · `a.cmt` · `a.pv`(24K→24000) · 광고 행 제외 · 중복 글 지표 병합 · 이미지 라벨 제거 · 인기 공식 H 순(v4.6.1 상한 80건 — 228건 중) · `time:null` | ✅ **성공 80건** (228건 중 상한) | ✅ 그대로 성공 |
| **이토랜드 HIT**(v4.5.9) | `https://etoland.co.kr/hit/list` | 본문 `<ul>` `li` → `a(/hit/<게시판>/view/<슬러그>-<번호>)`, `span.truncate.font-semibold`, `span.comment-s (N)`, caption `|` 칸(상대시각·조회·추천·[태그], 핫딜 행은 하트/눈 아이콘 숫자 → `핫딜`) · **★ 제목·태그 성인·NSFW(`약후`·`그라비아`·`G컵`·`자위`·`섹시`·`골반` …) 하드 제외** | ✅ **성공 26건** (36건 중 NSFW 10건 제외) | ✅ 그대로 성공 |
| **쿨엔조이**(v4.6.0 · 국내 · **hotdeal**) | `https://coolenjoy.net/bbs/jirum` | `ul.na-table > li` 행 · 분류 `div#abcd` · `a.na-subject`(제목, 구매처 말머리 `[네이버]`·`[지마켓]` 유지) · `span.count-plus [N]`(댓글 링크 `<a>` 감싼 행 포함) · `sr-only` 등록일/조회 · `span.rank-icon_vote` 추천 | ⚠️ **타임아웃**(해외 IP TCP 차단) → **↷ 건너뜀(`skipped: true`)** | ✅ 국내 실측 HTML 28건 파서 검증 완료 (`fixtures/coolenjoy-jirum.html`) |
| **다모앙**(v4.6.0 · 국내) | `https://damoang.net/best` | 주간 인기글 `ol.divide-border > li` → `a(/free/<번호>)` 제목 · `span.text-xs` 게시판(free→`자유`) · 지표·시각 없음(`null`) · 정치 글 `sensitive` · (예전 `/free` 파서 `parseDamoang` 도 보존) | ⚠️ **Cloudflare 403** → **↷ 건너뜀** | ✅ 국내 실측 HTML 30건 파서 검증 완료 (`fixtures/damoang-best.html`) |
| **어미새**(v4.6.0 · 국내) | `https://eomisae.co.kr/fe` | `table._listA > tr`(공지·고정 인기글 `tr.notice` · AD 행 제외) · `span.cate` 말머리 · `a.pjax(/fe/<번호>)` · `a.tt_cm` 댓글 · 날짜 td(12.26) · `td.m_no` 2개 = [조회, 추천] | ⚠️ **nginx 403** → **↷ 건너뜀** | ✅ 국내 실측 HTML 18건 파서 검증 완료 (`fixtures/eomisae-fe.html`) |
| **퀘이사존**(v4.6.0 → v4.8.3 · **hotdeal**) | `https://quasarzone.com/bbs/qb_saleinfo` | `div.v2-list-row[data-qc-id]`(파트너 핫딜 `v2-partner-row` 광고 제외 · `is-done` 종료 거래 포함) · `span.v2-badge` · `a.subject-link` · `qc-count-comment`/`qc-count-good`(추천)/`qc-count-hit`(조회, `1.3천`→1300) · `v2-list-row__time` | ⚠️ `headless:true`·curl 은 `HTTP 403 · 잠시만 기다리십시오...` 차단 → **v4.8.3 부터 화면 밖 headed 실제 Chrome/Edge(`quasarzone_browser.mjs` · `headless:false` · `--window-position=-32000,-32000`)로 1회 1페이지 수집** · 성공 후 120분 쿨다운 · 챌린지/오류 120→240분 백오프 | ✅ 2026-12-29 19:58 갤럭시북 headed 실측 33행 통과 · 국내 실측 HTML 30건 파서 검증 완료 (`fixtures/quasarzone-saleinfo.html`) |
| **오늘의유머**(v4.6.0 · 국내) | `https://www.todayhumor.co.kr/board/list.php?table=bestofbest` | `table.table_list > tr.view` · `div.board_icon_mini` 게시판 → 안내표 한글 이름(유머자료·시사) · `td.subject a(/board/view.php?…)` · `span.list_memo_count_span [N]` · `td.date`(26/12/26 03:16)·`td.hits`·`td.oknok` | ⚠️ **Cloudflare 403** → **↷ 건너뜀** | ✅ 국내 실측 HTML 30건 파서 검증 완료 (`fixtures/todayhumor-bestofbest.html`) |
| **긱뉴스**(v4.6.2) | `https://news.hada.io/rss/news` | 공식 Atom RSS `<entry>`: `<title>` CDATA · `<link href>` 에서 `utm_*` 떼고 `https://news.hada.io/topic?id=<번호>` · `<published>` ISO · `<author><name>` · `<content>` HTML → `summary` 첫 200자 · 지표 없음(`null`) | ✅ **성공 20건** (200, 약 28KB) | ✅ 그대로 성공 |
| **OKKY**(v4.6.2) | `https://okky.kr/` | 홈 SSR **오늘의 인기글** 탭 패널(`id="…-content-TODAY_BEST"` ~ 다음 `role="tabpanel"`)의 `a[href="/articles/<번호>"]` · 댓글 수 `(N)` · 배지 `/community/*` 또는 `/spaces/*` → `category` · 데스크톱/모바일 중복 제거 · 시각·조회·추천 `null` (`/todays-best` 는 CSR 이라 비어 있음) | ✅ **성공 10건** (200, 약 385KB) | ✅ 그대로 성공 |
| **리멤버 커뮤니티**(v4.6.6) | `https://community.rememberapp.co.kr/main` | Next.js SSR `<script id="__NEXT_DATA__">` JSON → `props.pageProps.dehydratedState.queries` 의 `best_posts` 20 · `recommendation_posts` 10 · `posts` 15 · `post.id`/`postId` → `https://community.rememberapp.co.kr/post/<id>`(200 · canonical 일치) · `category` = `community{id,name}` 표 또는 `boardName` · `viewCount`·`commentCount`·`reaction.count.likeCount`·`createdAt` ISO · **본문 `SENSITIVE_ADULT_RE`(모텔·원나잇 …) 하드 제외** · **베스트글 20건은 댓글 유무 무관 수집(2026-12-29 지시) · 추천글·새글피드는 댓글 0개 글만** | ✅ **성공 20건** (베스트글 20건 중 성인 본문 제외 + 댓글 0개 새글 · Node fetch 403 → curl 1회 200, 약 260KB) | ✅ 그대로 성공 |
| **아카라이브**(v4.8.4) | `https://arca.live/b/live` | `div.vrow.hybrid` 행(광고 `<a class="vrow column notice">` 제외) · 제목 `a.title.hybrid-title`(댓글 수 `span.info > span.comment-count [N]`·media-icon 제외) · 채널 배지 `a.badge[href=/b/<채널>]` title → `category` · `<time datetime>` ISO · `span.col-view` 조회 · `span.col-rate` 추천 · 링크 `https://arca.live/b/live/<번호>` · **성인·NSFW 하드 제외**(제목·채널 · `창녀`·`치마속` 추가) + `classifySensitive` | ✅ **성공 80건** (1~3페이지 상한 · 2026-12-29 실측 · Node fetch 403 Cloudflare 챌린지 → curl 1회 폴백 200, 약 335KB) | ⚠️ 해외 IP Node fetch 403 → curl 폴백 1회 필요(curl 없으면 실패) |
| **딜바다**(v4.8.4 · **hotdeal**) | `https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic` | 그누보드 `div.tbl_head01` `tbody > tr`(공지 `tr.bo_notice` 제외) · `td.td_subject a[wr_id]` 제목(`span.cnt_cmt`·`span.sound_only` 제외) · `td.td_cate` → `category` · `td.td_date` 원문(`18:38`·`12-28`) · `td_num_g` 앞 `td_num` = 조회 · `td_num_g` `추천 / 비추천` 앞 숫자 = 추천 · 링크 `https://www.dealbada.com/bbs/board.php?bo_table=deal_domestic&wr_id=<번호>` · **성인·NSFW 하드 제외** + `classifySensitive` | ✅ **성공 44건** (1~3페이지 · 2026-12-29 실측 · Node fetch 200, 약 284KB) | ✅ 그대로 성공 |
| **디시인사이드**(v4.8.5 → v4.8.6 · 브라우저) | `https://gall.dcinside.com/board/lists/?id=dcbest` | `tr.ub-content.us-post[data-no]` 행(설문 `gall_num` 설문 · AD `gall_num` AD · 공지 `data-type="icon_notice"` 는 `us-post` 가 아니라 제외) · 제목 `td.gall_tit > a[href=/board/view/?id=dcbest&no=<번호>]` 안에서 썸네일 `div.thumimg`·아이콘 `em.icon_img`·`<strong>[갤러리]</strong>` 제외 · `<strong>[갤러리]</strong>` → `category`(괄호 뗀 약칭) · 댓글 `span.reply_num [N]` · 작성시각 `td.gall_date[title]`(KST `YYYY-MM-DD HH:MM:SS`) · 조회 `td.gall_count` · 추천 `td.gall_recommend` · 링크 `https://gall.dcinside.com/board/view/?id=dcbest&no=<번호>` · **성인·NSFW 하드 제외**(제목·갤러리 · `은꼴`·`거유` 추가) + `classifySensitive` | ⚠️ 2026-12-30 08:46~12:46 갤럭시북 Node fetch·curl 모두 `HTTP 403 · Just a moment...` 8연속 → **v4.8.6 부터 실제 Chrome/Edge(`dcinside_browser.mjs` · headless:true 기본 · `--headed`/`--offscreen`)로 dcbest 1페이지 수집** · 성공 후 90분 쿨다운 · 챌린지 120→240분 백오프 | ✅ 2026-12-30 13:11 실측 49건 파서 검증(curl 200 · 66KB · 성인·NSFW 0건) · 로컬 Chromium E2E 픽스처 5건 |
| **다모앙 자유게시판**(v3.5 · 국내 · **보류 파서**) | `https://damoang.net/free` | `a.post-row` 행 · `.post-title(.post-title-read-dimmed)` · `[N]` 댓글 · `.mobile-meta`(조회/공감/시각) — `parseDamoang` 코드 보존 (v4.6.0 라인업은 `damoang.net/best`) | ⚠️ Cloudflare 403 (해외 IP) | 파서만 보존 |
| **알구몬**(v3.5 · 국내 · **보류**) | `https://www.algumon.com/n/deal` | `/n/deal/<번호>` 앵커 카드 · `title` 속성/앵커 텍스트 제목 · `댓글 N` · `N분 전` · 분류 `핫딜`(`hotdeal: true`) | ⚠️ 자체 차단 E001 (해외 IP) | ⛔ **14곳 라인업에서 제외** (봇 차단 지속 · 파서만 코드에 보존) |

### 동작 메모
- **v4.6.2 긱뉴스·OKKY**: 긱뉴스는 공식 Atom RSS(약 20건 · `utm_*` 제거한 `topic?id=` 링크 · `published` ISO · `author` · `summary` 200자), OKKY 는 홈 SSR 의 `TODAY_BEST` 탭 패널만 읽는다(약 10건 · `/community/*`·`/spaces/*` 배지 → `category` · 댓글 수 괄호 · 데스크톱 2열/모바일 캐러셀 중복 id 제거). 둘 다 해외 IP 에서도 200 이라 `skipOnBlock` 없이 일반 성공/실패 처리이며 1페이지(단일 응답)만 요청한다.
- **더쿠 curl 폴백**: 더쿠는 Node(undici) TLS 지문에만 `403 보안 검사중`을 줄 때가 있어, `403/430 + 챌린지 페이지`일 때 **같은 공개 페이지를 curl로 딱 1회** 더 요청합니다(우회·위조 아님). curl이 없거나 실패하면 원래 오류를 그대로 기록합니다.
- **인코딩 자동 판별(`decodeBody`)**: BOM > XML 선언 > `<meta charset>` > Content-Type charset 순으로 선언을 보고, UTF-8·EUC-KR(EUC-KR/CP949) 후보를 모두 읽어 품질 점수(한글 +, U+FFFD·호환용 한자·제어문자 −)가 가장 높은 결과를 씁니다. 선언이 틀려도(헤더 euc-kr + 본문 UTF-8) 깨지지 않습니다. 깨진 문자가 남은 제목(`looksGarbled`)은 버립니다.
- **파서 회귀 테스트**: `node --test collector/parsers.test.mjs` — 실제 페이지 마크업 조각(`collector/fixtures/`)으로 28곳 파서(＋보류 파서 2곳: `parseDamoang`(free)·`parseAlgumon`)와 중복 병합·`crosshot.mjs` 토큰화·샘플 기본값·fmkorea 쿨다운·★성인·NSFW 하드 필터·**v4.6.0 국내 전용 5곳 skipped(건너뜀) 유지**·**v4.6.2 긱뉴스·OKKY 파서(픽스처 `geeknews-rss.xml`·`okky-home.html`)**·**v4.6.6 리멤버 커뮤니티 파서(픽스처 `remember-main.html` — 베스트글은 댓글 유무 무관 · 추천글·새글피드는 댓글 0개 글만)**·**v4.8.4 아카라이브 베스트 라이브(픽스처 `arcalive-live.html` — 성인 제목 하드 제외) · 딜바다 국내핫딜(픽스처 `dealbada-deal_domestic.html`)** · **v4.8.5 디시인사이드 실시간 베스트(픽스처 `dcinside-dcbest.html` — 설문·AD·공지 제외 · 성인 제목 은꼴·거유 하드 제외 · 민감 분류)**를 검증합니다(58개 테스트).
- **v4.6.0 국내 전용 5곳 curl 폴백**: 갤럭시북 00:15 수집에서 Node fetch(undici)가 다모앙·퀘이사존에 Cloudflare 403(Just a moment… · 접속 전에 보안 확인)을 주었다 → Node fetch 뒤에 실측에서 200을 받은 명령 그대로 `curl -s -L -m 15 -A 'Mozilla/5.0 Chrome/131' <url>` 1회 폴백(`domesticCurlArgs` · 추가 헤더 없음 · `--compressed` 없음) → 그래도 200이 아니면 `skipped`. 00:15 실행에서 쿨엔조이 28 · 어미새 18 · 오늘의유머 30 성공, 다모앙·퀘이사존은 이 폴백 전 코드라 skipped였다.
- **v4.6.0 국내 IP 전용 5곳 건너뜀(`skipped`)**: 해외 IP에서 403(Cloudflare·nginx)·타임아웃(쿨엔조이)·0B·네트워크 오류로 막히면 실패로 세지 않고 `meta.status[site].skipped: true` 로 기록합니다. 직전 수집분이 있으면 `ok: true · stale: true · carriedOver: N` 으로 그대로 유지하고, 없으면 `ok: false`(건너뜀)입니다. 200 응답인데 게시글 0건(마크업 변경)은 진짜 실패로 기록합니다.
- **v3.5 중복 병합**: 서로 다른 사이트의 글이며 ① 정규화 URL(추적 파라미터 제거) 동일 또는 ② 정규화 제목 2-gram Dice 유사도 80%↑ → 댓글→조회→추천 순으로 높은 1개만 남기고 `alsoSites`에 다른 출처 사이트를 기록합니다. `applyCrossHot`은 `alsoSites`도 사이트 수에 세므로 병합돼도 'N곳 화제'가 유지됩니다.
- **v3.5 불용어**: `고아원`·`메리크리스마스`·`남편이`·`선택적`·`싶어요`·`인체의`·`지급`·`드디어`·`아니다`·`업로드` 등 명사 우연 일치 제거 + **3자 이하 순수 영문 토큰(pop 등) 제외**(4자 이상만 인정).
- **v3.1 클리앙**: `https://www.clien.net/service/board/park?od=T33`(공감순) → `div.list_item.symph_row[data-role=list-row]` 행, 제목 `span.subject_fixed`, 공감 `list_symph span`, 댓글 `data-comment-count`, 조회 `span.hit`("34.1 k" 표기 처리), 시각 `span.time`. 공지·홍보(`notice`·`hongbo`) 행 제외. 정치·민감 글은 `sensitive: true, sensitiveKind` 플래그.
- **v3.1 보배드림**: `https://www.bobaedream.co.kr/list?code=best` → `table#boardlist tbody tr`, 제목 `a.bsubject`, 분류 `td.category[title]`(카드에는 '이슈·유머·블박' 등 짧은 라벨), 댓글 `strong.totreply`, 추천 `td.recomm`, 조회 `td.count`, 시각 `td.date`. 정치게시판·사고·성인 표현은 `sensitive` 플래그.
- **v3.1 N곳 동시 HOT (`crosshot.mjs`)**: `feed.json` 전체 14곳 제목을 한국어 핵심 토큰으로 클러스터링(불용어·ㅋㅋ·jpg·ㅇㅎ·1글자·숫자·활용형·복수형 제외, 2글자는 3곳 이상일 때만) → 서로 다른 2곳 이상에서 같은 키워드가 뜨면 글에 `crossHot: { count, sites, keyword }` + `meta.crossHot.topics` 저장. **v3.6 불용어**: `이름`·`차량` 추가.
- **v3.4 불용어 확장**: 일반·접미사·활용형 토큰(`보고`·`크리스마스에`·`manhwa`/`.manhwa`·`만화`·`성범죄`·`박차고`·`실시간`·`특보`·`관련`·`이유`·`근황`·`논란`·`정리`·`오늘`·`요즘` 등)을 제외해 오탐(`보고 3곳`·`manhwa 2곳`)을 없앴습니다.
- **에펨·루리웹·뽐뿌 파서는 2026-12-24 갤럭시북 수집분에서 드러난 마크업 오류를 고쳐 다시 짰습니다.** 다음 국내 실행에서 결과 건수·지표를 확인하고, 마크업이 또 바뀌면 `collect.mjs`의 `parseFmkorea / parseRuliweb / parsePpomppu*`만 손보면 됩니다. 0건이면 `meta.status.<사이트>.error`에 `게시글 0건 (마크업 변경 가능성)`으로 표시됩니다.
- **정치 글**: 더쿠는 쿠키+카테고리로 수집 단계에서 제외하고, 앱에서도 "정치·민감 글 숨기기" 토글(키워드 필터)을 제공합니다.
- **요청 예절**: 사이트당 페이지 1회(+뽐뿌 폴백 1회), 순차 실행, 1.5~2초 딜레이. 하루 수 회(예: 2시간 간격) 이상 자주 돌리지 않는 것을 권합니다.

---

## 4. feed.json 구조 (앱이 읽는 형식)

```jsonc
{
  "meta": {
    "app": "오늘의탑",
    "schema": 1,
    "updatedAt": "2026-12-24T04:38:38.695Z",
    "updatedAtKst": "2026-12-24 13:38 KST",
    "collectorMs": 23364,
    "sites": [ { "id": "fmkorea", "name": "에펨코리아", "short": "에펨", "group": "humor" }, ... ],
    "totals": { "all": 102, "real": 93, "stale": 0, "sample": 9 },
    "status": {
      "dogdrip": { "name": "개드립", "ok": true, "count": 23, "error": null, "hint": null,
                   "httpStatus": 200, "bytes": 110042, "ms": 114, "source": "...",
                   "checkedAt": "2026-12-24T04:38:17.866Z", "sample": false, "stale": false, "carriedOver": 0 },
      "fmkorea": { "ok": false, "count": 0, "error": "HTTP 430 보안 챌린지 · 에펨코리아 보안 시스템",
                   "hint": "Cloudflare 챌린지 응답 — 국내 IP(갤럭시북)에서 다시 확인", "sample": true, ... }
    }
  },
  "items": [
    { "id": "dogdrip-741092412", "site": "dogdrip", "siteName": "개드립", "short": "개드립", "group": "humor",
      "rank": 1, "title": "...", "url": "https://www.dogdrip.net/741092412",
      "comments": 30, "views": null, "votes": 171, "time": "13 시간 전", "category": "인기",
      "sample": false, "stale": false, "collectedAt": "..." }
  ]
}
```

- `rank` = 사이트 안에서의 순서(1위부터). 앱의 "전체 TOP"은 14개 사이트 1위 → 2위 → 3위 … **라운드로빈**으로 섞어서 보여 줍니다.
- `sample: true` 는 **예시 카드**(수집 대기)입니다. v4.5.5부터 수집기는 기본적으로 예시 카드를 만들지 않아 **라이브 feed.json 에는 들어가지 않습니다**(로컬 미리보기에서 `--samples` 를 준 경우에만 생성).
- `stale: true` 는 이번 회차 실패로 **이전 실제 수집분을 유지**한 경우입니다.

---

## 5. 이후 단계 — GitHub → Vercel → Capacitor 패키징 체크리스트

### ① GitHub 저장소 + 자동 수집 + 자동 배포 — **세팅 완료**
- 저장소: <https://github.com/seongjoocho/oneultop> (private)
- **GitHub Actions** `.github/workflows/collect.yml` — 매 2시간(`23 */2 * * *` UTC = KST 홀수 시간 23분) + 수동 `workflow_dispatch` → `node collector/collect.mjs --only=dogdrip,theqoo,natepann` → `app/data/feed.json` 바뀌면 자동 커밋·푸시.
- **갤럭시북** — `run_domestic.bat` 더블클릭 → `git pull` → `--only=fmkorea,ruliweb,ppomppu` 수집 → commit → push.
- **Vercel** — `app/` 폴더를 Root Directory로 Import (Framework Preset: Other, Build Command 없음, Output Directory 없음). GitHub에 푸시될 때마다 자동 재배포되어 앱 새로고침으로 최신 피드가 보입니다.
- `--only` 로 3곳씩 나눠 돌기 때문에 상대가 채운 사이트 데이터는 `collect.mjs` 가 **그대로 보존**합니다(수집 안 한 사이트의 `meta.status`·`items` 를 이전 `feed.json` 에서 복사). 동시 푸시 충돌은 워크플로의 `concurrency` 그룹과 `git pull --rebase` 로 피합니다.
- 둘 다 같은 `feed.json` 을 쓰므로 **한쪽만 돌아도 나머지 3곳은 직전 데이터가 남습니다**. `meta.status.<사이트>.checkedAt` 으로 마지막 수집 시각을 확인하세요.

### ② Capacitor로 Android AAB / iOS IPA 감싸기
```bash
cd work/oneultop
npm init -y
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios @capacitor/browser
npx cap init "오늘의탑" com.oneultop.app --web-dir=app
npx cap add android
npx cap add ios          # macOS + Xcode 필요 (맥북)
npx cap sync
npx cap open android     # Android Studio → Build > Generate Signed Bundle (AAB)
npx cap open ios         # Xcode → Signing & Capabilities → Product > Archive → IPA
```
- `app/` 는 순수 정적 파일이라 그대로 `webDir`로 쓸 수 있습니다. 앱은 `./data/feed.json`을 `fetch` 하므로, **feed.json을 갱신하려면** ① Vercel에 올려 `FEED_URL`을 원격 주소로 바꾸거나 ② 빌드 시점의 `feed.json`을 번들에 넣습니다(현재 코드는 `const FEED_URL = './data/feed.json'` 한 줄만 바꾸면 원격 URL로 동작).
- 원문 열기는 `@capacitor/browser`의 `Browser.open`을 `app.js`의 `openExternal()`이 이미 감지하도록 해 두었습니다 (없으면 일반 새 탭).
- 광고 자리 교체:
  - 하단 배너(`.ad-banner`) → `@capacitor-community/admob` `AdMob.showBanner({ adSize: BANNER, position: BOTTOM_CENTER })` + HTML 배너 자리 숨김.
  - 피드 중간 네이티브(`.ad-native`, 6번째 뒤) → AdMob 네이티브 고급 광고 (플러그인 미지원 시 배너/앱 오픈으로 대체 검토).
  - Android는 `AndroidManifest.xml`에 `APPLICATION_ID` AdMob 앱 ID, iOS는 `Info.plist`에 `GADApplicationIdentifier` 추가.
- 권한: 외부 링크 열기 외 별도 권한 불필요. iOS `Info.plist` ATS는 `https`만 쓰므로 추가 설정 불필요.

### ③ 스토어 등록 체크리스트
| 항목 | Google Play | Apple App Store |
|---|---|---|
| 개발자 등록비 | **$25 1회** | **$99 / 년** |
| 신규 개인 계정 조건 | **비공개 테스트 12명 테스터 × 14일 연속** 참여 후 프로덕션 신청 가능 | 심사 1~3일(첫 심사는 길 수 있음) |
| 산출물 | 서명된 **AAB** (`versionCode` 증가) | 서명된 **IPA** (Xcode Archive, 맥북 필요) |
| 준비물 | 앱 아이콘 512², 스크린샷(폰 2장 이상), 개인정보처리방침 URL, 데이터 안전성 양식 | 아이콘 1024²(투명 불가), 스크린샷 6.7"/6.5" 등, 개인정보처리방침 URL, 앱 심사 메모 |
| 주의 | 뉴스·커뮤니티 콘텐츠는 "사용자 제작 콘텐츠" 신고·차단 정책 요구 가능 | 다른 서비스 제목·링크만 모아 보여 주는 "링크 아웃" 정책(4.2 최소 기능성) 소명 필요 — 자체 기능(랭킹·저장함·필터)을 강조 |

- **개인정보처리방침**: 앱이 계정·위치·연락처를 수집하지 않고 `localStorage`(저장함)와 AdMob 광고 식별자만 쓴다는 내용으로 1페이지 정적 페이지를 Vercel에 올려 두면 됩니다.
- **저작권**: 제목과 원문 링크만 표시하고 본문은 저장·재게시하지 않으며, 앱 하단에 안내 문구를 넣었습니다. 사이트 약관의 크롤링 금지 조항은 출시 전 한 번 더 확인하세요.

---

## 6. 지금 확인이 필요한 것
- [ ] 갤럭시북(국내 IP)에서 `run_collect.bat` 1회 실행 → **에펨·루리웹·뽐뿌**가 성공하는지, 건수가 몇 건인지 확인.
- [ ] 실패하는 사이트가 있으면 `meta.status`의 `error`를 그대로 전달 → 파서/URL 조정.
- [ ] 성공 3곳(개드립·더쿠·네이트판)은 해외 IP에서도 매 실행마다 새 글이 들어오는지 확인.

---

## 7. Threads(@oneultop.kr) 글 초안 생성기 — `threads_draft.mjs` (v4.8)

`app/data/feed.json`(아침 오늘의탑) 또는 오늘의쇼핑 feed(저녁)를 읽어 **500자 이내의 Threads 본문 + 첫 댓글 초안**을 만듭니다(외부 유료 API 0원 · 순수 로컬 로직).
v4.8 「터지는 멘트」 템플릿: 훅 첫 줄(KST 날짜 % 3 로테이션) → 빈 줄 → 핵심 3개(댓글 수 지표 하나만) → 빈 줄 → 번호 질문 → `(4·5위와 앱 링크는 첫 댓글에)`.

- 본문에는 URL 0개, 고정 사이트 수 문구(`24곳`·`22곳`) 없음. 훅 키워드는 실제 crossHot 키워드가 일반어(아버지·누가 등)가 아닐 때만 쓰고 아니면 폴백 훅.
- 첫 댓글 초안: 4·5위 + 해당 앱 App Store 링크 + 앱 웹 주소(`oneultop.vercel.app` / `oneulshopping-app.vercel.app`).
- 길이는 Threads 기준(이모지 4바이트 보수 계산, `threadsLen`)으로 재서 본문·첫 댓글 모두 500자 이하.

```bash
# 기본: 지금 시각(KST 정오 전 morning / 이후 evening) 기준 + 드라이런
node collector/threads_draft.mjs          # [본문]·[첫 댓글] 미리보기 + downloads/oneultop_threads_sample.txt 저장
node collector/threads_draft.mjs --slot morning
node collector/threads_draft.mjs --slot=evening --out=downloads/custom.txt
node --test collector/threads_draft.test.mjs
```

### 실제 발행 (스위치 3개가 "모두" 있을 때만)
스토어 출시 전까지는 아래를 켜지 않습니다. 하나라도 없으면 `--dry-run=false` 로 불러도 **드라이런으로 조용히 끝납니다(종료코드 0)**.

| 환경변수 | 값 |
|---|---|
| `ENABLE_THREADS_PUBLISH` | `true` (기본·워크플로 템플릿은 `false`) |
| `THREADS_USER_ID` | `@oneultop.kr` Threads user id |
| `THREADS_ACCESS_TOKEN` | Threads Graph API 장기 토큰 |

```bash
ENABLE_THREADS_PUBLISH=true THREADS_USER_ID=... THREADS_ACCESS_TOKEN=... \
  node collector/threads_draft.mjs --slot evening --dry-run=false
```
- 공식 Threads Graph API 2단계: `POST /v1.0/{user-id}/threads`(media_type=TEXT, text) → 컨테이너 상태 폴링 → `POST /v1.0/{user-id}/threads_publish`(creation_id).
- 본문 발행 성공 뒤 `reply_to_id=<본문 id>` 로 첫 댓글을 한 번 더 발행합니다. `threads_manage_replies` 권한이 없으면 경고 로그(`[threads_draft] 첫 댓글 생략(권한 확인 필요): …`)만 남기고 **종료코드 0**(본문 성공 유지).
- 워크플로: `.github/workflows/threads-autopost.yml` (원본 사본 `collector/threads-autopost.workflow.yml`) — 매일 KST 08:30·19:30.
- 필터: 앱의 정치·민감·욕설 숨기기 기준(`app/js/app.js SENSITIVE_RE`) + Threads용 보강(시국·성인 표현, 에펨 `유머 - 이슈` 게시판, 핫딜) → 후보에서 제외.

---

## 8. Instagram(@oneultop.kr) Reels 자동 발행 — `ig_card.mjs` · `ig_reels.mjs` · `ig_publish.mjs`

Threads 와 같은 소스(아침 `oneultop/feed` · 저녁 `oneulshopping/feed`)로 **1080×1350 (4:5) 카드 PNG/JPG + 순수 텍스트 캡션**을 만들고, 그 카드를 공용 무드 루프 배경 위에 합성한 **1080×1920 (9:16) · 7초 릴스 MP4** 를 Meta Instagram API 로 하루 2번 발행합니다. Threads(`threads-autopost.yml` · `threads_draft.mjs`)는 카드 이미지 그대로 유지합니다(손대지 않음).

| 슬롯 | 시각(KST) | 내용 | 디자인 |
|---|---|---|---|
| `morning` | 08:30 | 오늘의탑 인기글 TOP 5 (`threads_draft.mjs` 와 같은 민감어 필터·중복 제거) | 화이트+블루(#2563EB) 에디토리얼 · 순위 칩 · 출처 사이트 · 댓글/추천 지표 |
| `evening` | 19:30 | 오늘의쇼핑 인기 상품 TOP 5 (서로 다른 몰 · 브랜드) | 실제 상품 이미지(실패 시 대체 블록) · 몰/브랜드 · 상품명 · 가격 · 할인율 · 정가 취소선 |

- 렌더링: `@napi-rs/canvas`(Skia) + Pretendard OTF 5종(`.fonts/`). 고정 사이트 수 문구 없음. 글자 감싸기 `wrapText`(최대 2줄 · 말줄임).
- 릴스 합성(`ig_reels.mjs`): `collector/assets/reels_bg_<mode>.mp4` 를 `-stream_loop -1` 로 이어 붙여 흐리게(boxblur) + 모드별 틴트(morning 어두운 남색 · evening 밝은 화이트)를 깐 뒤, 카드 PNG 를 중앙에 0~0.7초 페이드인 · 0.92→0.97배 줌 · +28px→0px 슬라이드로 띄운다(그림자 동반). 출력은 `ffmpeg` libx264(yuv420p · High 4.1 · 30fps · crf 20) + 무음 AAC 스테레오 + `-movflags +faststart`, 생성 직후 `ffprobe` 로 1080×1920 · h264 · yuv420p · 30fps · AAC · 길이(±0.35초) · faststart(moov<mdat) 까지 검증한다. 한글은 ig_card 가 렌더한 PNG 안에 있으므로 깨짐 위험 0%.
- 캡션: 첫 줄 훅 → `1.`~`5.` 목록 → 번호 질문 → “프로필 링크에서 오늘의탑/오늘의쇼핑 무료로 확인!” → 해시태그 7개. **본문 URL 0개**, 2,200자 이하. 훅·질문·히어로는 KST 날짜 % 3 로테이션.
- 발행 직전 릴스 MP4(+카드 JPG)를 `oneultop` 저장소 `feed` 브랜치 `ig/<mode>.mp4` · `ig/<mode>.jpg` 로 커밋·푸시한 뒤 `https://raw.githubusercontent.com/seongjoocho/oneultop/feed/ig/<mode>.mp4?v=<시각>` URL 로 컨테이너를 만듭니다(`feed` 브랜치의 `app/data/feed.json` 은 건드리지 않음 · `feed` 는 Vercel 배포 제외).

```bash
# 카드 + 캡션 + 릴스 만들기 (드라이런 · 네트워크 발행 없음)
node collector/ig_card.mjs --mode=morning --feed-url=https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json
node collector/ig_card.mjs --mode=evening
node collector/ig_reels.mjs --mode=morning --card=downloads/ig_morning.png --out=downloads/ig_morning.mp4 --duration=7
node --test collector/ig_card.test.mjs collector/ig_publish.test.mjs collector/ig_reels.test.mjs

# REELS 발행 미리보기 (기본 드라이런 · 로컬 MP4 존재·크기 확인)
node collector/ig_publish.mjs --media-type=REELS --video=downloads/ig_evening.mp4 --caption-file=downloads/ig_evening_caption.txt
# (기존 IMAGE 경로도 그대로 유지)
node collector/ig_publish.mjs --image=downloads/ig_evening.jpg --caption-file=downloads/ig_evening_caption.txt
```

### 실제 발행 (스위치 3개가 “모두” 있을 때만)

| 환경변수 / Secret | 값 |
|---|---|
| `ENABLE_IG_PUBLISH` | `true` |
| `IG_USER_ID` | `@oneultop.kr` Instagram 프로페셔널 계정 ID (`GET https://graph.instagram.com/v27.0/me?fields=user_id,username`) |
| `IG_ACCESS_TOKEN` | Meta 앱 대시보드 > Instagram > API setup with Instagram login > Generate token (장기 60일) |
| (선택) `IG_GRAPH_BASE` / `IG_API_VERSION` | 기본 `https://graph.instagram.com` / `v27.0` |

발행 순서(REELS): `verifyVideoUrl`(공개 URL 200 · `video/mp4` 또는 `application/octet-stream` · 크기>0 · `ftyp` 시그니처 확인, 최대 12회·5초) → `POST /{IG_USER_ID}/media`(`media_type=REELS` · `video_url` · `caption` · `share_to_feed=true`) → `GET /{creation_id}?fields=status_code` 폴링(최대 20회·5초, FINISHED 까지) → `POST /{IG_USER_ID}/media_publish`(creation_id, 일시 오류 3회 재시도). IMAGE 경로(`verifyImageUrl` · 폴링 10회·3초)는 그대로 유지.
- 워크플로: `.github/workflows/ig-autopost.yml` (원본 사본 `collector/ig-autopost.workflow.yml`) — 매일 KST 08:30·19:30 · 수동 실행 `mode`/`dry_run`. workflow_dispatch 는 `dry_run` 체크를 풀어야 실제 발행. `permissions: contents: write`(feed 브랜치 동영상·이미지 푸시) 필요. 카드 → 릴스 합성(`ig_reels.mjs`·ffmpeg) → feed 푸시(`ig/<mode>.mp4`+`.jpg`) → Reels 발행 순서.
- 날씨·폰트·의존성: 워크플로가 매 실행마다 `.fonts/` 에 Pretendard 와 `@napi-rs/canvas@1.2.1` 을 설치하고, ffmpeg/ffprobe 가 없으면 `apt-get` 으로 설치합니다.
