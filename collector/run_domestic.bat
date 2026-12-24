@echo off
setlocal EnableExtensions
cd /d "%~dp0.."

rem ============================================================
rem  Oneultop - domestic 6 sites collection + GitHub push
rem  Sites: fmkorea, ruliweb, ppomppu, algumon, humoruniv, damoang
rem  1) git pull --rebase --autostash origin main
rem  2) node collector/collect.mjs --only=fmkorea,ruliweb,ppomppu,algumon,humoruniv,damoang
rem  3) commit app/data/feed.json only when changed
rem  4) push origin HEAD:main - Vercel auto redeploys when connected
rem  NOTE: keep this file pure ASCII with CRLF line endings.
rem        Do NOT add non-ASCII text or LF-only newlines.
rem ============================================================

where node >nul 2>nul
if errorlevel 1 (
  echo [oneultop] Node.js 18 or newer is required. Install LTS from https://nodejs.org and retry.
  exit /b 1
)
where git >nul 2>nul
if errorlevel 1 (
  echo [oneultop] Git is required. Install from https://git-scm.com/download/win and retry.
  exit /b 1
)

echo [1/4] Pull latest feed: git pull --rebase --autostash origin main
git pull --rebase --autostash origin main
if errorlevel 1 (
  echo [oneultop] WARN: git pull failed - conflict or network problem.
  echo [oneultop] Aborting the rebase safely and continuing with collection.
  git rebase --abort >nul 2>nul
)

echo.
echo [2/4] Collect 6 domestic sites: fmkorea ruliweb ppomppu algumon humoruniv damoang
node collector/collect.mjs --only=fmkorea,ruliweb,ppomppu,algumon,humoruniv,damoang
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="2" echo [oneultop] WARN: no site succeeded this run. Check meta.status in feed.json.

echo [3/4] Check app/data/feed.json changes
git add app/data/feed.json
git diff --cached --quiet
if not errorlevel 1 (
  echo No changes - skip commit and push.
  goto :done
)
git commit -m "feed: domestic auto collect - fmkorea,ruliweb,ppomppu,algumon,humoruniv,damoang [galaxybook]"
if errorlevel 1 (
  echo [oneultop] ERROR: git commit failed.
  exit /b 1
)

echo [4/4] Push to GitHub
git push origin HEAD:main
if errorlevel 1 (
  echo Push rejected - pull latest again and retry push.
  git pull --rebase --autostash origin main
  if errorlevel 1 git rebase --abort >nul 2>nul
  git push origin HEAD:main
  if errorlevel 1 (
    echo [oneultop] ERROR: git push failed - check GitHub login and permission.
    exit /b 1
  )
)

:done
echo.
echo [oneultop] Done - Vercel auto redeploys shortly when connected.
exit /b %RC%
