@echo off
setlocal EnableExtensions
cd /d "%~dp0.."

rem ============================================================
rem  Oneultop - ALL 15 sites collection + GitHub push
rem  Sites: fmkorea, dogdrip, ruliweb, theqoo, natepann, ppomppu, clien,
rem         bobaedream, instiz, mlbpark, inven, 82cook, slrclub, humoruniv, ygosu
rem  1) git pull --rebase --autostash origin main
rem  2) node collector/collect.mjs --delay=0 --no-samples   (all sites, default/all mode)
rem  3) commit app/data/feed.json only when changed
rem  4) push origin HEAD:main - Vercel auto redeploys when connected
rem  NOTE: damoang/algumon are on hold (Cloudflare/bot block) and not collected.
rem  NOTE: --no-samples is the collector default now - live feed never shows sample cards.
rem        fmkorea has a built-in cooldown (60 min after success, 60->120 min backoff on 435).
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
echo [2/4] Collect ALL 15 sites: collect.mjs --delay=0 --no-samples
node collector/collect.mjs --delay=0 --no-samples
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
git commit -m "feed: auto collect - all 15 sites [galaxybook]"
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
