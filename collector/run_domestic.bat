@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0.."

rem ============================================================
rem  오늘의탑 - 국내 전용 6곳(에펨코리아·루리웹·뽐뿌·알구몬·웃긴대학·다모앙) 수집 + GitHub 푸시 (집 갤럭시북용)
rem   1) git pull --rebase --autostash : GitHub Actions가 올린 최신분 받기 (실패해도 중단 없이 다음 단계)
rem   2) node collector\collect.mjs --only=fmkorea,ruliweb,ppomppu,algumon,humoruniv,damoang
rem      - --only 라서 나머지 10곳(개드립·더쿠·네이트판·클리앙·보배드림·인스티즈·MLB파크·인벤·82쿡·SLR클럽) 데이터는 그대로 보존됨
rem   3) app\data\feed.json 이 바뀌었으면 commit -> push (Vercel 자동 재배포)
rem  * 최초 1회: git clone https://github.com/seongjoocho/oneultop.git 후 이 파일 실행
rem  * v3.4 — 기본은 pause 없이 자동 종료(작업 스케줄러 schtasks 무인 실행에서 멈추지 않게).
rem           결과를 보면서 쓰려면 인자를 붙여 실행:  run_domestic.bat --pause
rem  * v3.5 — 국내 6곳(알구몬·웃긴대학·다모앙 추가) · git pull 실패/충돌 시 자동 abort 후 수집 계속
rem ============================================================

rem 수동 더블클릭 확인용: --pause 가 있을 때만 창을 붙잡는다 (기본은 자동 종료)
set "PAUSE_MODE=0"
for %%A in (%*) do if /I "%%~A"=="--pause" set "PAUSE_MODE=1"

where node >nul 2>nul
if errorlevel 1 (
  echo [오늘의탑] Node.js 18 이상이 필요해요. https://nodejs.org LTS 설치 후 다시 실행해 주세요.
  if "%PAUSE_MODE%"=="1" pause
  exit /b 1
)
where git >nul 2>nul
if errorlevel 1 (
  echo [오늘의탑] Git 이 필요해요. https://git-scm.com/download/win 설치 후 다시 실행해 주세요.
  if "%PAUSE_MODE%"=="1" pause
  exit /b 1
)

echo [1/4] 원격 최신 피드 받기 (git pull --rebase --autostash origin main)
git pull --rebase --autostash origin main
if errorlevel 1 (
  echo [오늘의탑] 경고: git pull 실패 - 충돌 또는 네트워크 문제입니다.
  echo           리베이스를 안전하게 되돌린 뒤(abort) 수집을 계속 진행합니다.
  git rebase --abort >nul 2>nul
  echo           ^- 위에서 강제로 최신화하지 못했으니, 아래 푸시 단계에서 다시 시도합니다.
)

echo.
echo [2/4] 국내 6곳 수집 (에펨코리아 · 루리웹 · 뽐뿌 · 알구몬 · 웃긴대학 · 다모앙)
node "%~dp0collect.mjs" --only=fmkorea,ruliweb,ppomppu,algumon,humoruniv,damoang
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="2" echo [오늘의탑] 주의 - 이번 회차는 성공한 사이트가 없어요. feed.json 의 meta.status 를 확인하세요.

echo [3/4] feed.json 변경 확인
git add app/data/feed.json
git diff --cached --quiet
if not errorlevel 1 (
  echo 변경 없음 - 커밋/푸시를 건너뜁니다.
  goto :done
)
git commit -m "feed: 국내 6곳 자동 수집 (에펨·루리웹·뽐뿌·알구몬·웃대·다모앙, 갤럭시북)"
if errorlevel 1 (
  echo [오늘의탑] commit 실패
  if "%PAUSE_MODE%"=="1" pause
  exit /b 1
)

echo [4/4] GitHub 푸시
git push origin HEAD:main
if errorlevel 1 (
  echo 푸시가 거절되어 원격을 다시 받아 재시도합니다...
  git pull --rebase --autostash origin main
  git push origin HEAD:main
  if errorlevel 1 (
    echo [오늘의탑] git push 실패 - GitHub 로그인/권한을 확인하세요.
    if "%PAUSE_MODE%"=="1" pause
    exit /b 1
  )
)

:done
echo.
echo [오늘의탑] 완료 - Vercel 이 연결돼 있으면 잠시 뒤 자동 재배포됩니다.
if "%PAUSE_MODE%"=="1" pause
exit /b %RC%
