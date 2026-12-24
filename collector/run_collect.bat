@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

rem ============================================================
rem  오늘의탑 6곳 통합 수집기 (집 갤럭시북용)
rem  - 더블클릭 1번으로 에펨/개드립/루리웹/더쿠/네이트판/뽐뿌를 순차 수집해
rem    ..\app\data\feed.json 을 갱신합니다.
rem  - 작업 스케줄러: 프로그램 "run_collect.bat" (시작 위치 = 이 폴더)
rem  - 자동 실행에서 pause 없이 닫으려면: setx NO_PAUSE 1
rem ============================================================

where node >nul 2>nul
if errorlevel 1 (
  echo [오늘의탑] Node.js 18 이상이 필요해요. https://nodejs.org LTS 설치 후 다시 실행해 주세요.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)

echo [오늘의탑] 6개 커뮤니티 수집 시작 (순차 실행 · 사이트당 1.5~2초 간격)
echo.
node "%~dp0collect.mjs" %*
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (
  echo [오늘의탑] 완료 - ..\app\data\feed.json 갱신됨
) else if "%RC%"=="2" (
  echo [오늘의탑] 주의 - 이번 회차는 성공한 사이트가 없어요. feed.json 의 meta.status 를 확인하세요.
) else (
  echo [오늘의탑] 오류 코드 %RC% - 위 로그를 확인하세요.
)
if not "%NO_PAUSE%"=="1" pause
exit /b %RC%
