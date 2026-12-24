# 오늘의탑 (가칭) — 오늘의 인기글 TOP

> 저장소: <https://github.com/seongjoocho/oneultop> (private) · 자동 수집: GitHub Actions(개드립·더쿠·네이트판·클리앙·보배드림, 2시간마다) + 갤럭시북(에펨·루리웹·뽐뿌, `collector/run_domestic.bat`)

에펨코리아 · 개드립 · 루리웹 · 더쿠 · 네이트판 · 뽐뿌 · 클리앙 · 보배드림 **8개 커뮤니티**의 인기글을 한 화면에 모아 보는 모바일 퍼스트 앱 시제품과 8곳 통합 수집기입니다.
**v3.1**에서 **클리앙(모두의공원 공감순)·보배드림(베스트글)** 2곳을 추가하고, 8곳 제목을 교차 클러스터링한 **⚡ N곳 동시 HOT** 배지 · **지금 동시 화제** 칩 줄 · **좌우 스와이프로 커뮤니티 칩 이동**을 넣었습니다. (v3의 SVG 탭·상대시간·온보딩·공유·당겨서 새로고침·새 글 배지·정치 숨기기 모두 유지)
**v3.4**에서는 새 글 리텐션(**NEW 칩** · 마지막 열람 시각 `lastSeenAt` 이후 새 글 · **내 키워드 새 글 N개** 클릭 칩) · **3시간 넘은 소스 흐림/이전 데이터** · **⚡ 지금 동시 화제 펼치기/접기**(기본 1줄 → 탭하면 flex-wrap 전체 표시) · **핫딜·저장함 탭은 커뮤니티 칩 '전체'로 자동 리셋** · 푸터 **출처/제외 요청** 문구를 넣었습니다.
**화이트 클린** 톤(매트 화이트 `#F5F7FA` · 순백 카드 `#FFFFFF` · Pretendard)을 유지하면서 **v3 앱다움 업그레이드**를 적용했습니다: 하단 4탭 단일 라인 SVG 아이콘(활성 블루 채움) · 메타 12.5px·제목 15.5px·칩 36px·터치 타깃 44px · 1위 다크 히어로 카드 20%+ 압축(제목 17px) · `HOT` 기준 댓글 300+/조회 50,000+ · 상대시간(`N분 전 갱신`, 60초 자동 갱신)과 복귀 시 자동 재조회 · 출시용 문구/목업 제거(`AD 광고` 라벨) · 첫 실행 온보딩(관심 커뮤니티·정치·민감 숨기기) · 카드 공유 · 당겨서 새로고침 + 햅틱 · `새 글 N개` 배지 · 저장함 전체 삭제. 추후 Capacitor로 Android AAB / iOS IPA를 감쌀 수 있는 정적 구조입니다.

## 폴더 구조

```
work/oneultop/
├─ .github/workflows/collect.yml  ← GitHub Actions: 2시간마다 개드립·더쿠·네이트판 수집 → feed.json 자동 커밋·푸시
├─ app/                          ← 앱 시제품 (정적 파일, 빌드 없음) / Vercel Root Directory
│  ├─ index.html                 단일 화면 (헤더 · 필터 칩 · 스위치 · 피드 · 광고 자리 · 탭바)
│  ├─ css/styles.css             화이트 클린 스타일
│  ├─ js/app.js                  탭/필터/정치·민감 숨기기/북마크(localStorage)/외부 열기 · 온보딩·공유·당겨서 새로고침·새 글 배지
│  ├─ data/feed.json             6곳 수집 결과 (수집기가 갱신)
│  ├─ fonts/                     Pretendard Regular·Medium·SemiBold·Bold (OFL)
│  ├─ icons/                     icon-192/512/maskable-512 + apple-touch-icon(180) + favicon-32.png (＋ favicon.ico)
│  └─ manifest.json              PWA 매니페스트 (name·theme_color·icons)
├─ tools/make_icons.py           오탑 아이콘 생성기 (downloads/otop_icon_3_indigo.png → 웹·Android·iOS 아이콘)
├─ tools/make_playstore_shot1.py 플레이스토어 스크린샷 1번 컷 (1080×1920) 합성
├─ tools/capture_preview_v34.py  v3.4 검증 + 미리보기·스토어용 화면 캡처 (390×844 @2x)
├─ tools/capture_preview.py      390×844 @2x 미리보기 캡처 (임시 서버 기동 → 캡처 → 종료)
├─ tools/capture_preview_v3.py   v3 캡처(TOP·온보딩) + 동작 자동 검증
└─ collector/                    ← 갤럭시북용 6곳 수집기
   ├─ collect.mjs                Node 18+ 무의존성 수집기 (순차 · 1.5~2초 딜레이 · 15초 타임아웃)
   ├─ samples.mjs                해외 IP에서 막히는 사이트용 "수집 대기 예시" 카드 문구
   ├─ run_collect.bat            Windows 더블클릭/작업 스케줄러용 — 6곳 전부 수집 (UTF-8)
   ├─ run_domestic.bat           갤럭시북용 — 국내 3곳(에펨·루리웹·뽐뿌) 수집 + git pull/commit/push 한 번에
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
| GitHub Actions (`.github/workflows/collect.yml`) | 개드립 · 더쿠 · 네이트판 · 클리앙 · 보배드림 | 매 2시간(`23 */2 * * *` UTC) + 수동 `workflow_dispatch` → `feed.json` 변경 시 자동 커밋·푸시 |
| 갤럭시북 (`collector/run_domestic.bat`) | 에펨코리아 · 루리웹 · 뽐뿌 | 국내 IP에서 더블클릭 1번 → `git pull` → `--only=fmkorea,ruliweb,ppomppu` → commit → push |

두 갈래 모두 `--only` 로 자기 담당만 다시 수집하므로 다른 쪽이 채운 데이터는 보존됩니다. 자세한 세팅은 `collector/README.md`.

## 피드 갱신

```bash
node work/oneultop/collector/collect.mjs        # 8곳 순차 수집 → app/data/feed.json (+ crossHot 재계산)
```

- 해외 IP(현재 환경)에서는 **개드립 · 더쿠 · 네이트판 · 클리앙 · 보배드림** 5곳이 실제 수집됨.
- **에펨코리아 · 루리웹 · 뽐뿌** 실데이터는 국내 IP(집 갤럭시북)에서 채워지며, `--only` 실행 시 기존 실수집분이 보존됩니다.
- 실패 사이트는 이전 실제 수집분이 있으면 `stale: true`로 유지합니다. 자세한 내용은 `collector/README.md`.

## 데이터·광고 자리 요약

- `feed.json` → `meta.status`(사이트별 성공/건수/오류), `meta.totals`(real/stale/sample), `meta.crossHot.topics`(동시 화제 키워드), `items[]`(rank는 사이트 내 순위, 교차 키워드 글은 `crossHot: { count, sites, keyword }`).
- 앱 "전체 TOP"은 8개 사이트를 **1위 → 2위 → 3위 라운드로빈**으로 섞어 보여 줍니다.
- 광고 자리: 피드 **6번째 카드 뒤** 네이티브(`.ad-native`) + **하단 고정 배너**(`.ad-banner`). 출시 시 AdMob으로 교체할 placeholder이며 점선 + `AD` 칩으로만 표시됩니다.
- 북마크: `localStorage` 키 `oneultop.saved.v1`, 설정: `oneultop.prefs.v1`(`hideSensitive`·관심 커뮤니티 `sites`), 온보딩 완료: `oneultop.onboarded.v1`, 마지막 확인 글: `oneultop.seen.v1`, 마지막 열람 시각(v3.4 NEW 판정): `oneultop.lastSeenAt.v1`, 최근 정상 피드 캐시: `oneultop.feed.cache.v1`.
- 온보딩/설정 재확인: 헤더 톱니(설정) 버튼 또는 `?onboarding=1` 쿼리.
- 저작권: 제목과 원문 링크만 모아 표시하며, 본문은 저장·재게시하지 않습니다. 앱 하단에 안내 문구 포함.
