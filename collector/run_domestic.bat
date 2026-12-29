@echo off
setlocal EnableExtensions
cd /d "%~dp0.."

rem ============================================================
rem  Oneultop - ALL 28 sites collection + GitHub push (feed branch)
rem  Sites: fmkorea, dogdrip, ruliweb, theqoo, natepann, ppomppu, clien,
rem         bobaedream, instiz, mlbpark, inven, 82cook, slrclub, humoruniv, ygosu,
rem         teamblind, etoland, coolenjoy, damoang, eomisae, quasarzone, todayhumor,
rem         geeknews, okky, remember, arcalive, dealbada, dcinside
rem  1) git pull --ff-only origin main   (code only - main is never pushed)
rem  2) git fetch origin feed + restore origin/feed:app/data/feed.json as seed
rem  3) node collector/collect.mjs --delay=0 --no-samples   (all sites, default/all mode)
rem  4) clean temp detached worktree %TEMP%\oneultop-feed-wt from origin/feed:
rem     copy app\data\feed.json -> commit -> push HEAD:feed only (up to 3 attempts)
rem  5) app/data/feed.json is NEVER committed or pushed to main
rem  NOTE: the feed branch skips Vercel deploys (app/vercel.json git.deploymentEnabled.feed=false).
rem  NOTE: algumon is on hold (bot block) and not collected. damoang is back as damoang.net/best (v4.6.0).
rem  NOTE: v4.6.0 adds 5 Korean-IP-only sites (coolenjoy, damoang, eomisae, quasarzone, todayhumor).
rem  NOTE: v4.6.2 adds 2 sites reachable from anywhere: geeknews (news.hada.io Atom RSS) and okky (okky.kr home TODAY_BEST).
rem        Outside Korea they are blocked (403/timeout) and the collector marks them skipped:true (keeps prior items).
rem  NOTE: v4.6.6 adds remember (community.rememberapp.co.kr/main, __NEXT_DATA__ 45 posts). Node fetch gets 403
rem        Cloudflare block page and falls back to curl once (same URL, 200).
rem  NOTE: v4.8.4 adds arcalive (arca.live/b/live best live) and dealbada (dealbada.com deal_domestic hotdeal).
rem  NOTE: v4.8.5 adds dcinside (gall.dcinside.com/board/lists/?id=dcbest best of dc). Node fetch gets 403
rem        Cloudflare challenge and falls back to curl once (same URL, 200).
rem        remember now collects best_posts 20 regardless of commentCount (recommendation/new posts still cc==0).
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

set "SEED=%TEMP%\oneultop-feed-seed.json"
set "WT=%TEMP%\oneultop-feed-wt"
set "EXITCODE="

echo [1/4] Pull latest code: git pull --ff-only origin main
git pull --ff-only origin main
if errorlevel 1 (
  echo [oneultop] WARN: git pull --ff-only origin main failed - conflict or network problem.
  echo [oneultop] Continuing with the current local main checkout.
)

echo.
echo [2/4] Load previous feed seed from origin/feed
git fetch origin feed
if errorlevel 1 (
  echo [oneultop] WARN: git fetch origin feed failed - falling back to the last saved feed seed.
  if exist "%SEED%" (
    copy /Y "%SEED%" "app\data\feed.json" >nul
  ) else (
    echo [oneultop] WARN: no saved seed found - keeping the current app\data\feed.json as seed.
  )
) else (
  git restore --source=origin/feed --worktree -- app/data/feed.json
  if errorlevel 1 (
    echo [oneultop] WARN: could not restore app\data\feed.json from origin/feed - trying the saved seed.
    if exist "%SEED%" copy /Y "%SEED%" "app\data\feed.json" >nul
  )
)

echo.
echo [3/4] Collect ALL 27 sites: collect.mjs --delay=0 --no-samples
node collector/collect.mjs --delay=0 --no-samples
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="2" echo [oneultop] WARN: no site succeeded this run. Check meta.status in feed.json.

echo.
echo [4/4] Commit and push app/data/feed.json to the feed branch only
if exist "%WT%" (
  git worktree remove --force "%WT%" >nul 2>nul
  if exist "%WT%" rmdir /s /q "%WT%"
)
git worktree prune >nul 2>nul

git worktree add --detach "%WT%" origin/feed
if errorlevel 1 (
  echo [oneultop] ERROR: git worktree add from origin/feed failed - the feed branch was not updated.
  set "EXITCODE=1"
  goto :cleanup
)

if not exist "%WT%\app\data" mkdir "%WT%\app\data"
copy /Y "app\data\feed.json" "%WT%\app\data\feed.json" >nul
if errorlevel 1 (
  echo [oneultop] ERROR: could not copy app\data\feed.json into the feed worktree.
  set "EXITCODE=1"
  goto :cleanup
)
git -C "%WT%" add app/data/feed.json
if errorlevel 1 (
  echo [oneultop] ERROR: git add failed in the feed worktree.
  set "EXITCODE=1"
  goto :cleanup
)
git -C "%WT%" diff --cached --quiet
if not errorlevel 1 (
  echo No changes - skip commit and push.
  goto :cleanup
)
git -C "%WT%" commit -m "feed: auto collect - all 27 sites [galaxybook]"
if errorlevel 1 (
  echo [oneultop] ERROR: git commit failed in the feed worktree.
  set "EXITCODE=1"
  goto :cleanup
)

set /a TRY=0
:push_loop
set /a TRY+=1
git -C "%WT%" push origin HEAD:feed
if not errorlevel 1 goto :push_done
echo [oneultop] WARN: push to feed rejected - syncing origin/feed and retrying. attempt %TRY% of 3
if %TRY% GEQ 3 goto :push_failed
git -C "%WT%" fetch origin feed
if errorlevel 1 (
  echo [oneultop] WARN: git fetch origin feed failed before retry.
  goto :push_loop
)
git -C "%WT%" reset --hard origin/feed
if errorlevel 1 (
  echo [oneultop] WARN: reset --hard origin/feed failed before retry.
  goto :push_loop
)
copy /Y "app\data\feed.json" "%WT%\app\data\feed.json" >nul
git -C "%WT%" add app/data/feed.json
git -C "%WT%" diff --cached --quiet
if not errorlevel 1 (
  echo Feed on origin/feed already matches - nothing left to push.
  goto :cleanup
)
git -C "%WT%" commit -m "feed: auto collect - all 27 sites [galaxybook]"
if errorlevel 1 (
  echo [oneultop] ERROR: git commit failed on retry.
  set "EXITCODE=1"
  goto :cleanup
)
goto :push_loop

:push_failed
echo [oneultop] ERROR: git push to feed failed after 3 attempts - check GitHub login and permission.
set "EXITCODE=1"
goto :cleanup

:push_done
echo [oneultop] Pushed app/data/feed.json to the feed branch.

:cleanup
git worktree remove --force "%WT%" >nul 2>nul
if exist "%WT%" rmdir /s /q "%WT%"
git worktree prune >nul 2>nul
rem Keep a copy of the collected feed as the fallback seed, then restore main's copy
rem so the local main checkout stays clean and the next git pull --ff-only never conflicts.
copy /Y "app\data\feed.json" "%SEED%" >nul 2>nul
git checkout -- app/data/feed.json >nul 2>nul

:done
echo.
echo [oneultop] Done - feed branch only. main branch was NOT pushed.
if defined EXITCODE exit /b %EXITCODE%
exit /b %RC%
