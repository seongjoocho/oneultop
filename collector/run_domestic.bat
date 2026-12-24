@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0.."

rem ============================================================
rem  오늘의탑 - 국내 전용 3곳(에펨코리아·루리웹·뽐뿌) 수집 + GitHub 푸시 (집 갤럭시북용)
rem   1) git pull --rebase --autostash   : GitHub Actions가 올린 개드립·더쿠·네이트판 최신분 받기
rem   2) node collector\collect.mjs --only=fmkorea,ruliweb,ppomppu
rem      - --only 라서 나머지 3곳(개드립·더쿠·네이트판) 데이터는 그대로 보존됨
rem   3) app\data\feed.json 이 바뀌었으면 commit -> push (Vercel 자동 재배포)
rem  * 최초 1회: git clone https://github.com/seongjoocho/oneultop.git 후 이 파일 실행
rem  * 자동 실행에서 pause 없이: setx NO_PAUSE 1
rem ============================================================

where node >nul 2>nul
if errorlevel 1 (
  echo [오늘의탑] Node.js 18 이상이 필요해요. https://nodejs.org LTS 설치 후 다시 실행해 주세요.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)
where git >nul 2>nul
if errorlevel 1 (
  echo [오늘의탑] Git 이 필요해요. https://git-scm.com/download/win 설치 후 다시 실행해 주세요.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)

echo [1/4] 원격 최신 피드 받기 (git pull --rebase)
git pull --rebase --autostash origin main
if errorlevel 1 (
  echo [오늘의탑] git pull 실패 - 인터넷 연결 또는 GitHub 로그인을 확인하세요.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)

echo.
echo [2/4] 국내 3곳 수집 (에펨코리아 · 루리웹 · 뽐뿌)
node "%~dp0collect.mjs" --only=fmkorea,ruliweb,ppomppu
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
git commit -m "feed: 국내 3곳 자동 수집 (에펨·루리웹·뽐뿌, 갤럭시북)"
if errorlevel 1 (
  echo [오늘의탑] commit 실패
  if not "%NO_PAUSE%"=="1" pause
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
    if not "%NO_PAUSE%"=="1" pause
    exit /b 1
  )
)

:done
echo.
echo [오늘의탑] 완료 - Vercel 이 연결돼 있으면 잠시 뒤 자동 재배포됩니다.
if not "%NO_PAUSE%"=="1" pause
exit /b %RC%
