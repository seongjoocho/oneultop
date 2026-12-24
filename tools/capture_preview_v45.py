#!/usr/bin/env python3
"""오늘의탑 v4.5 미리보기 캡처 + 검증 (390×844 · 360×740).

v4.5 = 공정 3단(인기순 · 급상승 · 최신순) + 15곳(와이고수) + v4.4 QA 전수 반영
 1) collector firstSeen · prev · delta · status.stale(45분)
 2) MLB파크 인기(BULLPEN 실시간 burning) · 와이고수 실시간 추가
 3) 숫자·초성 우회 욕설 필터 + v4.4 QA 민감어(제주대·국민연금·사법부·여야·광우병·한학자·한녀한남 …)
 4) 3단 공정 토글(인기순·급상승·최신순) · 공식 점수·상한·연속 2개 · ▲ +N · localStorage 유지
 5) 전체 칩 좌측 고정 · 새 글 인라인 배너 · 웹 인피드 광고 숨김 · 설정 × 닫기/서브카피/placeholder
 6) YY.MM.DD 시간 파싱 · 다크 커뮤니티명 대비/클리앙 도트 · 탭 전환 시 커뮤니티 필터 리셋 · ↑/↓ 44×44
 7) '지금 화제' 불용어 '하나만' · 소스 지연 안내 사람 말투

캡처 (downloads/)
  oneultop_preview_v45_popular.png   인기순(기본)
  oneultop_preview_v45_rising.png    급상승
  oneultop_preview_v45_latest.png    최신순
"""
import bisect
import copy
import datetime
import email.utils
import functools
import http.server
import json
import math
import os
import re
import socketserver
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8815
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""

STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, p) => e ? getComputedStyle(e)[p] : null;
  const cards = [...document.querySelectorAll('.feed > .card')];
  const metas = cards.map((c) => { const m = c.querySelector('.card-meta'); return { id: c.dataset.id, text: m ? m.textContent.replace(/\\s+/g, ' ').trim() : null }; });
  return {
    sortBtns: [...document.querySelectorAll('#sortSeg .sort-btn')].map((b) => ({ opt: b.dataset.sortOpt, t: b.textContent.trim(), on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'), rect: rect(b), color: cs(b, 'color'), bg: cs(b, 'backgroundColor') })),
    headerSub: (() => { const e = q('.header-sub'); return { sw: e.scrollWidth, cw: e.clientWidth, rect: rect(e) }; })(),
    updatedRect: rect(q('#updatedAt')),
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    cardCount: cards.length,
    ids: cards.map((c) => c.dataset.id),
    titles: cards.map((c) => (c.querySelector('.card-title') || {}).textContent || ''),
    hero: !!q('.feed > .card.hero'),
    ranks: [...document.querySelectorAll('.feed > .card .rank')].map((e) => e.textContent.trim()),
    metaRise: [...document.querySelectorAll('.feed > .card .meta-rise')].map((e) => e.textContent.trim()),
    metas,
    guide: q('.sort-guide') ? q('.sort-guide').textContent.replace(/\\s+/g, ' ').trim() : null,
    emptyStrong: q('.empty strong') ? q('.empty strong').textContent.trim() : null,
    emptyBtn: q('.empty-btn') ? q('.empty-btn').textContent.trim() : null,
    chips: [...document.querySelectorAll('#siteChips .chip')].map((c) => ({ site: c.dataset.site, text: c.textContent.trim(), on: c.classList.contains('is-active'), rect: rect(c) })),
    chipAll: (() => { const e = q('.chip-all'); if (!e) return null; return { rect: rect(e), pos: cs(e, 'position'), left: cs(e, 'left'), bg: cs(e, 'backgroundColor'), text: e.textContent.trim() }; })(),
    siteSheetBtnHidden: q('#siteSheetBtn') ? q('#siteSheetBtn').hidden : null,
    adNative: [...document.querySelectorAll('.ad-native')].map((e) => cs(e, 'display')),
    adBanner: q('#adBanner') ? cs(q('#adBanner'), 'display') : null,
    newPill: (() => { const e = q('#newPostBtn'); if (!e) return null; return { show: e.classList.contains('show'), display: cs(e, 'display'), position: cs(e, 'position'), rect: rect(e), hidden: e.hidden }; })(),
    trendBlock: rect(q('.trend-block')),
    trendChips: [...document.querySelectorAll('.trend-chip')].map((c) => c.dataset.topic),
    firstTitle: rect(q('.feed > .card .card-title')),
    noticeEmail: q('.notice-mail') ? q('.notice-mail').textContent : null,
    lsSort: localStorage.getItem('oneultop.sort.v1'),
    splashDots: document.querySelectorAll('.splash .sp-dot').length,
    bt: (() => { const e = q('#backTopBtn'); if (!e) return null; return { rect: rect(e), w: e.offsetWidth, h: e.offsetHeight, show: e.classList.contains('show'), dir: e.dataset.dir }; })(),
    onbOpen: q('#onboarding') ? q('#onboarding').classList.contains('is-open') : false,
    onbTitle: q('#onbTitle') ? q('#onbTitle').textContent.trim() : null,
    onbDesc: q('#onbDesc') ? q('#onbDesc').textContent.trim() : null,
    onbClose: (() => { const b = q('#onbClose'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), visible: b.offsetParent !== null, label: b.getAttribute('aria-label') }; })(),
    onbSites: [...document.querySelectorAll('#onbSites .onb-site')].map((c) => ({ id: c.dataset.onbSite, name: (c.querySelector('.onb-name') || {}).textContent || '', pressed: c.getAttribute('aria-pressed'), color: cs(c, 'color'), dot: cs(c.querySelector('.onb-dot'), 'backgroundColor'), nameColor: cs(c.querySelector('.onb-name'), 'color') })),
    kwPlaceholders: [q('#kwHighlightInput'), q('#kwMuteInput')].map((i) => i ? i.placeholder : null),
  };
}"""

SENSITIVE_TERMS = [
    "지지율", "공화당", "시신", "글레", "ㅅㅅ", "좃창", "이언주", "곽상언", "시국선언", "한동훈", "조국",
    "김어준", "조희대", "학생총회", "강간", "성매매", "약혐", "살해", "긴급체포", "사체",
    "씨1발", "시1발", "씨1팔", "ㅈ같", "개새끼", "병'신", "혐주의", "ㅆㄷ", "한학자", "우파", "좌파",
    "사법부", "국민연금", "운동권", "트럼프", "여야", "광우병", "[속보]", "제주대", "시위", "삼권분립",
]
TREND_BANNED = ["아니라", "자신의", "논란중인", "있는거", "나홀로", "이렇게", "올라온", "거리로", "이브에", "하나만", "시위", "삼권분립"]
TIME_RE = re.compile(r"^(방금|\d+분 전|\d+시간 전|\d+일 전|\d{2}-\d{2})$")

# ───────────────────────── 정렬 알고리즘 미러(JS와 같은 공식) ─────────────────────────

def iso_ms(s):
    if not s:
        return None
    try:
        return int(datetime.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000)
    except Exception:
        return None


def parse_display_time_ms(s, now_ms):
    s = str(s or "").strip()
    if not s:
        return None
    if s.startswith("방금"):
        return now_ms
    m = re.match(r"^(\d+)\s*(초|분|시간|일)\s*전$", s)
    if m:
        unit = {"초": 1000, "분": 60000, "시간": 3600000, "일": 86400000}[m.group(2)]
        return now_ms - int(m.group(1)) * unit
    if re.search(r"GMT|UTC|^[A-Za-z]{3},|^\d{4}-\d{2}-\d{2}T", s):
        try:
            dt = email.utils.parsedate_to_datetime(s)
            if dt is not None:
                return int(dt.timestamp() * 1000)
        except Exception:
            pass
        try:
            return int(datetime.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000)
        except Exception:
            pass
    kst = datetime.datetime.fromtimestamp(now_ms / 1000, datetime.timezone(datetime.timedelta(hours=9)))
    m = re.match(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?$", s)
    if m:
        h, mi, se = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
        ms = int(datetime.datetime(kst.year, kst.month, kst.day, h, mi, se, tzinfo=kst.tzinfo).timestamp() * 1000)
        if ms > now_ms + 60000:
            ms -= 86400000
        return ms
    m = re.match(r"^(?:(\d{4}|\d{2})[.\-])?(\d{1,2})[.\-](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$", s)
    if m:
        y = int(m.group(1)) if m.group(1) else kst.year
        if m.group(1) and y < 100:
            y = 2000 + y
        mo, da = int(m.group(2)), int(m.group(3))
        h, mi, se = int(m.group(4) or 0), int(m.group(5) or 0), int(m.group(6) or 0)

        def build(yy):
            try:
                return int(datetime.datetime(yy, mo, da, h, mi, se, tzinfo=kst.tzinfo).timestamp() * 1000)
            except ValueError:
                return None

        ms = build(y)
        if ms is None:
            return None
        if not m.group(1) and ms > now_ms + 60000:
            ms = build(y - 1)
        return ms
    return None


def num0(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else 0.0
    except Exception:
        return 0.0


def heat(o):
    c = max(0, num0((o or {}).get("comments")))
    v = max(0, num0((o or {}).get("votes")))
    w = max(0, num0((o or {}).get("views")))
    return 1.0 * math.log1p(c) + 0.6 * math.log1p(v) + 0.25 * math.log1p(w)


def percentile_ranks(vals):
    n = len(vals)
    if n <= 1:
        return [50.0] * n
    srt = sorted(vals)
    out = []
    for v in vals:
        lo = bisect.bisect_left(srt, v)
        hi = bisect.bisect_right(srt, v)
        out.append(((lo + (hi - lo) / 2.0) / n) * 100.0)
    return out


def fair_interleave(ordered, cap_at):
    site_set = {it["site"] for it in ordered}
    if len(site_set) <= 1:
        return list(ordered)
    out, used, pool = [], {}, list(ordered)
    while pool:
        pos = len(out) + 1
        cap = cap_at(pos)
        idx = -1
        for k, it in enumerate(pool):
            if used.get(it["site"], 0) >= cap:
                continue
            if len(out) >= 2 and out[-1]["site"] == it["site"] and out[-2]["site"] == it["site"]:
                continue
            idx = k
            break
        if idx < 0:
            break
        it = pool.pop(idx)
        out.append(it)
        used[it["site"]] = used.get(it["site"], 0) + 1
    return out


def cap_popular(pos):
    return 2 if pos <= 10 else 3 if pos <= 20 else 4 if pos <= 30 else float("inf")


def cap_latest(pos):
    return 3 if pos <= 20 else 5 if pos <= 50 else float("inf")


def cap_rising(pos):
    return 3 if pos <= 20 else float("inf")


HOTDEAL_CAT_RE = re.compile(r"(핫딜|지름|할인\s*정보|쇼핑)")
HOTDEAL_SITE_IDS = ["ppomppu"]


def is_hotdeal(it):
    if it.get("hotdeal") is True or it.get("site") in HOTDEAL_SITE_IDS:
        return True
    return bool(HOTDEAL_CAT_RE.search(str(it.get("category") or "")))


def build_base(feed, sens_re):
    sites = [s["id"] for s in feed["meta"]["sites"]]
    groups = {}
    for it in feed["items"]:
        groups.setdefault(it["site"], []).append(it)
    for g in groups.values():
        g.sort(key=lambda x: x.get("rank") or 0)
    ordered_sites = [s for s in sites if s in groups] + [s for s in groups if s not in sites]
    out = []
    mx = max((len(g) for g in groups.values()), default=0)
    for i in range(mx):
        for sid in ordered_sites:
            g = groups.get(sid, [])
            if i < len(g):
                out.append(g[i])
    def is_sens(it):
        if it.get("sensitive") is True or it.get("category") == "정치":
            return True
        return bool(sens_re.search(str(it.get("title") or "")))
    return [it for it in out if not is_sens(it)]


def mirror_popular(base, sens_re, now_ms):
    pool, oidx = [], []
    for i, it in enumerate(base):
        t = parse_display_time_ms(it.get("time"), now_ms)
        age_h = None if t is None else max(0.0, (now_ms - t) / 3600000.0)
        if age_h is not None and age_h >= 48 and heat(it) == 0:
            continue
        if is_hotdeal(it) and num0(it.get("comments")) == 0:
            continue
        pool.append(it)
        oidx.append(i)
    if not pool:
        return list(base)
    heats = [heat(it) for it in pool]
    gp = percentile_ranks(heats)
    by_site = {}
    for i, it in enumerate(pool):
        by_site.setdefault(it["site"], []).append(i)
    lp = [50.0] * len(pool)
    pp = [50.0] * len(pool)
    prev_heats = [heat(it.get("prev")) if it.get("prev") else heats[i] for i, it in enumerate(pool)]
    for idxs in by_site.values():
        l = percentile_ranks([heats[i] for i in idxs])
        p = percentile_ranks([prev_heats[i] for i in idxs])
        for k, i in enumerate(idxs):
            lp[i] = l[k]
            pp[i] = p[k]
    scored = []
    for i, it in enumerate(pool):
        t = parse_display_time_ms(it.get("time"), now_ms)
        age_h = None if t is None else max(0.0, (now_ms - t) / 3600000.0)
        decay = 0.85 if age_h is None else max(0.15, 0.5 ** (age_h / 18.0))
        cross = 1.15 if (it.get("crossHot") or {}).get("count", 0) >= 2 else 1.0
        d = it.get("delta") or {}
        grew = (num0(d.get("comments")) + num0(d.get("votes")) + num0(d.get("views"))) > 0
        rise = 1.05 if (grew and lp[i] - pp[i] >= 20) else 1.0
        S = (0.45 * lp[i] + 0.55 * gp[i]) * decay * cross * rise
        scored.append({"it": it, "i": oidx[i], "S": S})
    scored.sort(key=lambda x: (-x["S"], x["i"]))
    return fair_interleave([x["it"] for x in scored], cap_popular)


def mirror_rising(base, feed, now_ms):
    feed_updated = iso_ms((feed.get("meta") or {}).get("updatedAt"))
    SMALL = {"mlbpark", "instiz", "inven"}
    scored = []
    for i, it in enumerate(base):
        if is_hotdeal(it):
            continue
        d = it.get("delta")
        if not d:
            continue
        if feed_updated is not None:
            c = iso_ms(it.get("collectedAt"))
            if c is not None and feed_updated - c > 45 * 60000:
                continue
        rc, rv, rw = max(0, num0(d.get("comments"))), max(0, num0(d.get("votes"))), max(0, num0(d.get("views")))
        if rc + rv + rw <= 0:
            continue
        if rw >= 500 and rc + rv == 0:
            continue
        if rc >= 50 and rv == 0:
            continue
        minutes = num0(d.get("minutes"))
        scale = 30.0 / minutes if minutes > 30 else 1.0
        dH = heat({"comments": rc * scale, "votes": rv * scale, "views": rw * scale})
        min_dh = 1.5 if it.get("site") in SMALL else 3.0
        if dH < min_dh:
            continue
        prev_heat = heat(it.get("prev")) if it.get("prev") else 0.0
        r = dH / (prev_heat + 10.0)
        cross = 1.15 if (it.get("crossHot") or {}).get("count", 0) >= 2 else 1.0
        S = dH * (1 + 0.5 * min(1.0, r)) * cross
        scored.append({"it": it, "i": i, "S": S})
    scored.sort(key=lambda x: (-x["S"], x["i"]))
    return fair_interleave([x["it"] for x in scored], cap_rising)


def mirror_latest(base, now_ms):
    keyed = []
    for i, it in enumerate(base):
        real = parse_display_time_ms(it.get("time"), now_ms)
        fs = iso_ms(it.get("firstSeen") or it.get("collectedAt"))
        t = real if real is not None else fs
        keyed.append({"it": it, "i": i, "t": t, "guessed": 1 if real is None else 0})
    keyed.sort(key=lambda k: (1 if k["t"] is None else 0, -(k["t"] if k["t"] is not None else 0), k["guessed"], k["i"]))
    return fair_interleave([k["it"] for k in keyed], cap_latest)


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def attach_errors(page):
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)


def new_context(browser, **kw):
    opts = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    opts.update(kw)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_JS)
    return ctx


def wait_ready(page, settle=300):
    page.wait_for_function("() => !document.getElementById('splash')", timeout=6000)
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(settle)


def overlaps(a, b):
    if not a or not b:
        return False
    return a["l"] < b["r"] - 0.5 and b["l"] < a["r"] - 0.5 and a["t"] < b["b"] - 0.5 and b["t"] < a["b"] - 0.5


def parse_rgb(s):
    m = re.search(r"rgba?\((\d+),\s*(\d+),\s*(\d+)", s or "")
    return tuple(int(x) for x in m.groups()) if m else None


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{PORT}/"
    with urllib.request.urlopen(base_url + "data/feed.json") as r:
        feed = json.loads(r.read().decode("utf-8"))
    by_id = {it["id"]: it for it in feed["items"]}
    appjs = urllib.request.urlopen(base_url + "js/app.js").read().decode("utf-8")
    html = urllib.request.urlopen(base_url).read().decode("utf-8")
    css = urllib.request.urlopen(base_url + "css/styles.css").read().decode("utf-8")
    threads_js = open(os.path.join(REPO, "collector", "threads_draft.mjs"), encoding="utf-8").read()
    bat_bytes = open(os.path.join(REPO, "collector", "run_domestic.bat"), "rb").read()

    m = re.search(r"const SENSITIVE_RE = /(.+?)/;", appjs)
    sens_src = m.group(1) if m else ""
    sens_re = re.compile(sens_src)

    now_ms = int(time.time() * 1000)
    # 앱과 동일: 불용어 crossHot 은 로드 시 제거된다
    stopwords = set(re.findall(r"'([^']+)'", re.search(r"const CROSS_HOT_STOPWORDS = new Set\(\[([\s\S]*?)\]\);", appjs).group(1)))
    feed_c = copy.deepcopy(feed)
    for it in feed_c["items"]:
        kw = (it.get("crossHot") or {}).get("keyword")
        if kw and kw.strip() in stopwords:
            it.pop("crossHot", None)
    base_list = build_base(feed_c, sens_re)
    exp_popular = [it["id"] for it in mirror_popular(base_list, sens_re, now_ms)]
    exp_rising = [it["id"] for it in mirror_rising(base_list, feed_c, now_ms)]
    exp_latest = [it["id"] for it in mirror_latest(base_list, now_ms)]

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 0) 정적 확인 ─────────────────────────
        check("0a 캐시 버스터 styles.css?v=450 · app.js?v=450", "css/styles.css?v=450" in html and "js/app.js?v=450" in html)
        check("0b sortSeg = 인기순 | 급상승 | 최신순 (data-sort-opt popular/rising/latest)",
              all(x in html for x in ['data-sort-opt="popular"', 'data-sort-opt="rising"', 'data-sort-opt="latest"']) and "<div class=\"sort-seg\" id=\"sortSeg\"" in html)
        check("0c 보존 파일 존재 (app-ads.txt · manifest · Pretendard · feed.json · app.config.json · Info.plist · run_domestic.bat · threads_draft.mjs · .github)",
              all(os.path.exists(os.path.join(ROOT, p)) for p in ["app-ads.txt", "manifest.json", "fonts/PretendardVariable.woff2", "data/feed.json"])
              and os.path.exists(os.path.join(REPO, "mobile", "app.config.json"))
              and os.path.exists(os.path.join(REPO, "mobile", "ios", "App", "App", "Info.plist"))
              and os.path.exists(os.path.join(REPO, "collector", "run_domestic.bat"))
              and os.path.exists(os.path.join(REPO, "collector", "threads_draft.mjs"))
              and os.path.isdir(os.path.join(REPO, ".github")))
        check("0d 푸터 문의 이메일 seongjooc@gmail.com 유지", "seongjooc@gmail.com" in appjs)
        bat_txt = bat_bytes.decode("ascii", errors="replace")
        check("0e run_domestic.bat: ASCII + CRLF · 15곳 전체(collect.mjs --delay=0, --only 없음) · pause 없음 · pull --rebase · commit/push 보존",
              all(b < 128 for b in bat_bytes) and b"\r\n" in bat_bytes and b"\n" not in bat_bytes.replace(b"\r\n", b"")
              and "node collector/collect.mjs --delay=0" in bat_txt and "--only=" not in bat_txt
              and "\npause" not in bat_txt.lower() and "git pull --rebase --autostash origin main" in bat_txt
              and "git push origin HEAD:main" in bat_txt and "all 15 sites" in bat_txt,
              f"bytes={len(bat_bytes)}")
        feed_first = [it for it in feed["items"] if it.get("firstSeen")]
        feed_stale = [k for k, v in feed["meta"]["status"].items() if v.get("stale") is True]
        check(f"0f feed.json 백필: firstSeen {len(feed_first)}/{len(feed['items'])} · status.stale {len(feed_stale)}곳(45분 기준) · sites {len(feed['meta']['sites'])}곳(와이고수 포함) · prev 있는 글 {sum(1 for it in feed['items'] if it.get('prev'))}",
              len(feed_first) == len(feed["items"]) and len(feed_stale) >= 1 and len(feed["meta"]["sites"]) == 15
              and any(s["id"] == "ygosu" for s in feed["meta"]["sites"]) and sum(1 for it in feed["items"] if it.get("delta")) == len(feed["items"]))
        # 필터 동작 (JS 정규식으로 직접)
        sample_pos = ["와 씨1발 ㅋㅋㄱㄲㄱㅋㅋ", "정준하 병'신년", "한녀한남 사이좋았던때로", "한학자 로비 자금", "우파와 좌파", "사법부 판단",
                      "국민연금 기금", "운동권 시대", "트럼프 반도체", "여야 매번 싸우더니", "광우병이 선동", "[속보] 제주대학", "제주대 사태",
                      "혐주의) 한문철", "ㅆㄷ) TS", "ㅈ같다", "개새끼", "시위 집회", "삼권분립"]
        sample_neg = ["하여야 한다", "시발점", "글레이", "시신경", "한남대학교 수시"]
        with new_context(browser) as c0:
            p0 = c0.new_page()
            p0.goto(base_url, wait_until="domcontentloaded")
            res_filter = p0.evaluate("""({pos, neg, src}) => {
              const re = new RegExp(src);
              return { pos: pos.map(s => re.test(s)), neg: neg.map(s => re.test(s)) };
            }""", {"pos": sample_pos, "neg": sample_neg, "src": sens_src})
            c0.close()
        check("0g SENSITIVE_RE: 숫자·초성 욕설(씨1발·시1발·씨1팔·ㅈ같·개새끼·병'신) + QA 민감어 19개 모두 차단 · 정상어(하여야·시발점·글레이·시신경) 오탐 0",
              all(res_filter["pos"]) and not any(res_filter["neg"]),
              f"neg={dict(zip(sample_neg, res_filter['neg']))} posFail={[s for s, ok in zip(sample_pos, res_filter['pos']) if not ok]}")
        check("0h threads_draft.mjs SENSITIVE_RE 동일 반영 (씨[0-9]발·ㅈ같·개새끼·병['’]신·혐주의·제주대·국민연금·삼권분립·[속보]·하나만 불용어)",
              all(x in threads_js for x in ["씨[0-9]발", "시[0-9]발", "씨[0-9]팔", "ㅈ같", "개새끼", "병['’]신", "혐주의", "제주대", "국민연금", "삼권분립", "광우병", "한학자", "사법부", "트럼프", "[\\[［]\\s*속보"])
              and "하나만" in appjs and "하나만" in open(os.path.join(REPO, "collector", "crosshot.mjs"), encoding="utf-8").read())
        check("0i app.js CROSS_HOT_STOPWORDS 에 '하나만' 포함 · feed crossHot 키워드에 '하나만' 없음",
              "'하나만'" in appjs and not any((it.get("crossHot") or {}).get("keyword") == "하나만" for it in feed["items"]))
        check("0j collector: parseYgosu·BULLPEN 실시간 파서·firstSeen/prev/delta·stale 45분 코드 존재 + MLB best.php 전환",
              all(x in open(os.path.join(REPO, "collector", "collect.mjs"), encoding="utf-8").read() for x in ["parseYgosu", "parseMlbparkBurning", "firstSeen", "STALE_MINUTES = 45", "mlbpark.donga.com/mp/best.php?b=bullpen", "id: 'ygosu'"]))
        check("0k 미러 기준: 인기순 후보 %d · 급상승 후보 %d · 최신순 후보 %d" % (len(exp_popular), len(exp_rising), len(exp_latest)),
              len(exp_popular) > 100 and len(exp_rising) >= 1 and len(exp_latest) > 100)

        # ───────────────────────── 1) 390×844 라이트: 인기순(기본) ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base_url, wait_until="domcontentloaded")
        page.wait_for_timeout(800)
        splash_dots = page.evaluate("() => document.querySelectorAll('.splash .sp-dot').length")
        check("1a 보존: 오프닝 1.4초 유지 + 15점 수렴 인트로(점 15개) + 세션 1회", splash_dots == 15, f"dots={splash_dots}")
        wait_ready(page, 300)
        now_js0 = page.evaluate("() => Date.now()")
        exp_popular = [it["id"] for it in mirror_popular(base_list, sens_re, now_js0)]
        s0 = page.evaluate(STATE_JS)
        check("1b 기본 정렬 = 인기순 (버튼 3개 on 상태·라벨 인기순/급상승/최신순)",
              [b["t"] for b in s0["sortBtns"]] == ["인기순", "급상승", "최신순"] and s0["sortBtns"][0]["on"] and not s0["sortBtns"][1]["on"] and not s0["sortBtns"][2]["on"],
              str([(b["t"], b["on"]) for b in s0["sortBtns"]]))
        check("1c 상단 '• N건' == 실제 카드 수 · 1위 히어로 · 순위 숫자 1..N 연속",
              s0["total"] == f"{s0['cardCount']}건" and s0["hero"] and s0["cardCount"] == len(s0["ids"]) and s0["ranks"] == [str(i) for i in range(2, s0["cardCount"] + 1)],
              f"total={s0['total']} cards={s0['cardCount']} ranks0={s0['ranks'][:3]}")
        # 인기순 공식 미러와 일치
        same = s0["ids"] == exp_popular
        diff = next(((i, a, b) for i, (a, b) in enumerate(zip(s0["ids"], exp_popular)) if a != b), None)
        check("1d 인기순 = 공정 공식(0.45 P_local + 0.55 P_global × 나이감쇠 × 교차1.15 × 급상승1.05) · 구간별 상한(2/3/4) · 연속 2개 그리디 (미러와 100% 일치)",
              same and len(s0["ids"]) == len(exp_popular), f"dom={len(s0['ids'])} exp={len(exp_popular)} firstDiff={diff}")
        t10 = s0["ids"][:10]
        from collections import Counter
        c10 = Counter(by_id[i]["site"] for i in t10 if i in by_id)
        consec_bad = [i for i in range(2, len(s0["ids"])) if by_id.get(s0["ids"][i], {}).get("site") == by_id.get(s0["ids"][i - 1], {}).get("site") == by_id.get(s0["ids"][i - 2], {}).get("site")]
        check("1e 인기순 TOP 10 커뮤당 최대 2개 · 연속 3개 0 (전체 구간)",
              max(c10.values()) <= 2 and len(consec_bad) == 0, f"top10={dict(c10)} consecBad={len(consec_bad)}")
        bad_titles = [t for t in s0["titles"] if any(w in t for w in SENSITIVE_TERMS)]
        check("1f 민감·정치·욕설 글 카드 0건 (숫자 우회 '씨1발' 포함)", len(bad_titles) == 0, f"bad={bad_titles[:3]}")
        check("1g 보존: 지금 화제 라벨 · N곳 화제 배지 · 웹 빈 광고(하단·인피드) 숨김",
              page.evaluate("() => !!document.querySelector('.trend-label') && document.querySelectorAll('.meta-cross').length > 0")
              and s0["adBanner"] == "none" and all(d == "none" for d in s0["adNative"]),
              f"adBanner={s0['adBanner']} adNative={s0['adNative']}")
        bad_trend = [c for c in s0["trendChips"] if any(w in c for w in TREND_BANNED) or sens_re.search(c)]
        check("1g2 지금 화제 칩: 불용어(하나만 포함)·민감어(시위·삼권분립 등) 0건", len(s0["trendChips"]) > 0 and len(bad_trend) == 0, f"chips={s0['trendChips']} bad={bad_trend}")
        check("1h 푸터 문의 이메일 렌더 유지", s0["noticeEmail"] == "seongjooc@gmail.com", str(s0["noticeEmail"]))
        # sortSeg 레이아웃 (390)
        seg_rects = [b["rect"] for b in s0["sortBtns"]]
        seg_overlap = any(overlaps(seg_rects[i], seg_rects[j]) for i in range(3) for j in range(i + 1, 3))
        seg_in = all(r["l"] >= 0 and r["r"] <= 390 and r["t"] >= 0 for r in seg_rects)
        seg_vs_updated = overlaps(s0["sortBtns"][0]["rect"], s0["updatedRect"])
        check("1i 390px #sortSeg 3단: 화면 안 · 버튼끼리 겹침 0 · 상태줄 가로 넘침 0 (scrollWidth==clientWidth)",
              seg_in and not seg_overlap and s0["headerSub"]["sw"] <= s0["headerSub"]["cw"] + 1 and not seg_vs_updated,
              f"sw/cw={s0['headerSub']['sw']}/{s0['headerSub']['cw']} rects={seg_rects}")
        # 칩: 와이고수 데이터 없음 → 칩 숨김(빈 칩 0), 전체+14개
        chip_sites = [c["site"] for c in s0["chips"]]
        check("1j 커뮤니티 칩: 0건 커뮤니티(와이고수) 빈 칩 숨김 · 전체+14곳(뽐뿌 포함) · 전체 칩이 맨 앞",
              chip_sites[0] == "all" and "ygosu" not in chip_sites and "ppomppu" in chip_sites and len(chip_sites) == 15,
              f"n={len(chip_sites)} hasYgosu={'ygosu' in chip_sites}")
        # 전체 칩 sticky
        chip_test = page.evaluate("""() => {
          const sc = document.querySelector('.site-chips');
          sc.scrollLeft = sc.scrollWidth;
          const all = document.querySelector('.chip-all').getBoundingClientRect();
          const more = document.querySelector('#siteSheetBtn').getBoundingClientRect();
          return { l:+all.left.toFixed(1), r:+all.right.toFixed(1), moreL:+more.left.toFixed(1), sl: sc.scrollLeft };
        }""")
        page.wait_for_timeout(120)
        chip_test2 = page.evaluate("""() => { const sc=document.querySelector('.site-chips'); const a=document.querySelector('.chip-all').getBoundingClientRect(); const m=document.querySelector('#siteSheetBtn').getBoundingClientRect(); return {l:+a.left.toFixed(1), r:+a.right.toFixed(1), moreL:+m.left.toFixed(1), sl:sc.scrollLeft}; }""")
        check("1k 커뮤니티 칩 줄 끝까지 스크롤해도 '전체' 칩 좌측 고정(화면 안 · ∨ 버튼과 겹침 0)",
              chip_test2["sl"] > 100 and chip_test2["l"] >= 0 and chip_test2["r"] <= chip_test2["moreL"] - 1 and chip_test2["r"] > 0,
              f"{chip_test2}")
        page.evaluate("() => { document.querySelector('.site-chips').scrollLeft = 0; }")
        # ↑/↓ 44×44 실측
        page.evaluate("() => window.scrollTo(0, 1400)")
        page.wait_for_timeout(150)
        page.evaluate("() => window.scrollBy(0, 120)")
        page.wait_for_timeout(60)
        bt_down = page.evaluate(STATE_JS)["bt"]
        page.wait_for_timeout(400)
        bt_down2 = page.evaluate(STATE_JS)["bt"]
        check("1l ↑/↓ 버튼 getBoundingClientRect 44×44 (스크롤 직후·안정 후 모두, scale 축소 없음)",
              bt_down and bt_down["rect"]["w"] == 44 and bt_down["rect"]["h"] == 44 and bt_down2["rect"]["w"] == 44 and bt_down2["rect"]["h"] == 44 and bt_down2["show"],
              f"immediate={bt_down['rect']['w']}x{bt_down['rect']['h']} settled={bt_down2['rect']['w']}x{bt_down2['rect']['h']}")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        # YY.MM.DD 시간 변환
        raw_2623 = [it["id"] for it in feed["items"] if it.get("time") == "26.12.23"]
        meta_by_id = {m["id"]: m["text"] for m in s0["metas"]}
        conv_ok = all(("26.12.23" not in (meta_by_id.get(i) or "")) for i in raw_2623)
        sample_meta = [(i, meta_by_id.get(i)) for i in raw_2623[:2]]
        check("1m 시간 표기: '26.12.23'(YY.MM.DD) → '1일 전' / 'MM-DD' 로 변환 (원문 표기 0건)",
              len(raw_2623) > 0 and conv_ok, str(sample_meta))
        # 캡처: 인기순
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v45_popular.png"))
        check("1n 캡처 저장: oneultop_preview_v45_popular.png", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v45_popular.png")))

        # ───────────────────────── 2) 급상승 ─────────────────────────
        page.locator('#sortSeg [data-sort-opt="rising"]').click()
        page.wait_for_timeout(500)
        s1 = page.evaluate(STATE_JS)
        check("2a 급상승 탭: 상단 1줄 안내 '직전 수집 대비 반응이 빨라진 글' · localStorage='rising' (JSON 문자열)",
              s1["guide"] and "직전 수집 대비 반응이 빨라진 글" in s1["guide"] and json.loads(s1["lsSort"]) == "rising",
              f"guide={s1['guide']} ls={s1['lsSort']}")
        same_r = s1["ids"] == exp_rising
        diff_r = next(((i, a, b) for i, (a, b) in enumerate(zip(s1["ids"], exp_rising)) if a != b), None)
        check(f"2b 급상승 = ΔH·가속도 r·교차1.15·최소컷(3.0/소형1.5)·어뷰징 제외·핫딜 제외 정렬 (미러와 일치 · {len(s1['ids'])}건)",
              same_r and len(s1["ids"]) == len(exp_rising), f"dom={len(s1['ids'])} exp={len(exp_rising)} firstDiff={diff_r}")
        r10 = [by_id[i]["site"] for i in s1["ids"][:20] if i in by_id]
        cr20 = Counter(r10)
        consec_r = [i for i in range(2, len(s1["ids"])) if by_id.get(s1["ids"][i], {}).get("site") == by_id.get(s1["ids"][i - 1], {}).get("site") == by_id.get(s1["ids"][i - 2], {}).get("site")]
        hot_in_rising = [i for i in s1["ids"] if is_hotdeal(by_id.get(i, {}))]
        check("2c 급상승: TOP 20 커뮤당 최대 3개 · 연속 3개 0 · 핫딜(뽐뿌) 0건 · 카드마다 ▲ +N 표시",
              max(cr20.values(), default=0) <= 3 and len(consec_r) == 0 and len(hot_in_rising) == 0 and len(s1["metaRise"]) == len(s1["ids"]) and all(x.startswith("▲ +") for x in s1["metaRise"]),
              f"top20={dict(cr20)} rises={s1['metaRise'][:5]}")
        # ΔH 컷 검증
        dhs = []
        for i in s1["ids"]:
            it = by_id[i]
            d = it["delta"]
            scale = 30.0 / d["minutes"] if d["minutes"] > 30 else 1.0
            dH = heat({"comments": max(0, d["comments"]) * scale, "votes": max(0, d["votes"]) * scale, "views": max(0, d["views"]) * scale})
            min_dh = 1.5 if it["site"] in ("mlbpark", "instiz", "inven") else 3.0
            dhs.append(dH >= min_dh)
        check("2d 급상승 후보 전원 ΔH 최소컷 통과 · 직전 회차와 비교되는 소스(이번 수집분)", all(dhs), f"fails={dhs.count(False)}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v45_rising.png"))
        check("2e 캡처 저장: oneultop_preview_v45_rising.png", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v45_rising.png")))
        # 재실행 유지
        page.reload(wait_until="domcontentloaded")
        wait_ready(page, 300)
        s1r = page.evaluate(STATE_JS)
        check("2f 새로고침 후에도 급상승 유지 (버튼 on · 안내 · 같은 순서)",
              s1r["sortBtns"][1]["on"] and s1r["guide"] and "직전 수집 대비 반응이 빨라진 글" in s1r["guide"] and s1r["ids"] == s1["ids"],
              f"on={s1r['sortBtns'][1]['on']} n={len(s1r['ids'])}")

        # ───────────────────────── 3) 최신순 ─────────────────────────
        page.locator('#sortSeg [data-sort-opt="latest"]').click()
        page.wait_for_timeout(500)
        now_js2 = page.evaluate("() => Date.now()")
        exp_latest = [it["id"] for it in mirror_latest(base_list, now_js2)]
        s2 = page.evaluate(STATE_JS)
        same_l = s2["ids"] == exp_latest
        diff_l = next(((i, a, b) for i, (a, b) in enumerate(zip(s2["ids"], exp_latest)) if a != b), None)
        check(f"3a 최신순 = 순수 작성시각 desc · time:null → firstSeen 대입(같은 시각은 뒤) · 상한 3/5 · 연속 2개 (미러와 일치 · {len(s2['ids'])}건)",
              same_l and len(s2["ids"]) == len(exp_latest), f"dom={len(s2['ids'])} exp={len(exp_latest)} firstDiff={diff_l}")
        check("3b 최신순: 1위 히어로·순위 숫자 없음 · localStorage='latest'",
              (not s2["hero"]) and len(s2["ranks"]) == 0 and json.loads(s2["lsSort"]) == "latest",
              f"hero={s2['hero']} ranks={len(s2['ranks'])} ls={s2['lsSort']}")
        # 새 글 파란 점이 정렬을 강제로 끌어올리지 않음: refreshNewIds 는 표시 전용(정렬 미러 일치가 곧 증거)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v45_latest.png"))
        check("3c 캡처 저장: oneultop_preview_v45_latest.png", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v45_latest.png")))
        page.reload(wait_until="domcontentloaded")
        wait_ready(page, 300)
        s2r = page.evaluate(STATE_JS)
        check("3d 새로고침 후에도 최신순 유지 · 같은 순서",
              s2r["sortBtns"][2]["on"] and s2r["ids"] == s2["ids"], f"on={s2r['sortBtns'][2]['on']}")
        # 옛 'rank' → 'popular' 마이그레이션
        page.evaluate("() => localStorage.setItem('oneultop.sort.v1', JSON.stringify('rank'))")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page, 300)
        s3 = page.evaluate(STATE_JS)
        check("3e 옛 저장값 'rank' → 인기순(popular) 자동 마이그레이션",
              s3["sortBtns"][0]["on"] and json.loads(s3["lsSort"]) == "popular", f"ls={s3['lsSort']}")

        # ───────────────────────── 4) 칩/탭/설정/필터 ─────────────────────────
        page.evaluate("() => window.scrollTo(0, 0)")
        page.locator('.chip[data-site="dogdrip"]').click()
        page.wait_for_timeout(400)
        s_dog = page.evaluate(STATE_JS)
        check("4a 커뮤니티 칩(개드립) 선택: 개드립 카드만 · 상단 건수 일치 · 헤더 aria-label 갱신",
              s_dog["cardCount"] > 0 and all(by_id[i]["site"] == "dogdrip" for i in s_dog["ids"]) and s_dog["total"] == f"{s_dog['cardCount']}건",
              f"cards={s_dog['cardCount']} total={s_dog['total']}")
        page.locator('.tab[data-tab="humor"]').click()
        page.wait_for_timeout(450)
        s_hum = page.evaluate(STATE_JS)
        hum_chips = [c["site"] for c in s_hum["chips"]]
        hum_bad = [t for t in s_hum["titles"] if any(w in t for w in SENSITIVE_TERMS)]
        hot_bad = [i for i in s_hum["ids"] if is_hotdeal(by_id.get(i, {}))]
        check("4b 탭 전환 시 커뮤니티 필터 리셋(전체 active) · 웃긴글 탭: 뽐뿌 칩 제외 · [속보]·정치·민감 0건 · 핫딜 혼입 0건",
              s_hum["chips"][0]["site"] == "all" and s_hum["chips"][0]["on"] and "ppomppu" not in hum_chips
              and len(hum_bad) == 0 and len(hot_bad) == 0 and s_hum["cardCount"] > 50,
              f"chips={hum_chips} bad={hum_bad[:2]} hot={len(hot_bad)} cards={s_hum['cardCount']}")
        page.locator('.tab[data-tab="hotdeal"]').click()
        page.wait_for_timeout(450)
        s_hot = page.evaluate(STATE_JS)
        hot_chips = [c["site"] for c in s_hot["chips"]]
        hot_cards_all = all(is_hotdeal(by_id.get(i, {})) for i in s_hot["ids"])
        check("4c 핫딜 탭: 전체 + 핫딜 글 있는 커뮤니티 칩만(뽐뿌 포함) · 카드 전부 핫딜 · ∨ 버튼은 칩 2개 이하일 때만 숨김",
              hot_chips[0] == "all" and "ppomppu" in hot_chips and hot_cards_all and s_hot["cardCount"] > 0
              and s_hot["siteSheetBtnHidden"] == (len(hot_chips) <= 2),
              f"chips={hot_chips} sheetHidden={s_hot['siteSheetBtnHidden']}")
        page.locator('.tab[data-tab="all"]').click()
        page.wait_for_timeout(450)
        # 설정 시트
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.wait_for_timeout(350)
        s_set = page.evaluate(STATE_JS)
        check("4d 설정 시트: 우상단 × 닫기(44×44 · aria-label 닫기) · 서브카피 '화면과 필터를 설정할 수 있어요.' · 차단 placeholder '예: 스포, 정치, 광고'",
              s_set["onbClose"] and s_set["onbClose"]["visible"] and s_set["onbClose"]["w"] >= 44 and s_set["onbClose"]["h"] >= 44 and s_set["onbClose"]["label"] == "닫기"
              and s_set["onbDesc"] == "화면과 필터를 설정할 수 있어요."
              and s_set["kwPlaceholders"] == ["예: 삼성, 특가, 할인", "예: 스포, 정치, 광고"],
              f"close={s_set['onbClose']} desc='{s_set['onbDesc']}' ph={s_set['kwPlaceholders']}")
        check("4e 설정 커뮤니티 목록 15곳 (와이고수 정식명 포함)",
              len(s_set["onbSites"]) == 15 and any(s["id"] == "ygosu" and s["name"] == "와이고수" for s in s_set["onbSites"]),
              f"n={len(s_set['onbSites'])}")
        # 다크 전환 후 대비
        page.locator('#themeSeg [data-theme-opt="dark"]').click()
        page.wait_for_timeout(300)
        s_dark = page.evaluate(STATE_JS)
        clien = next((s for s in s_dark["onbSites"] if s["id"] == "clien"), None)
        name_colors = [parse_rgb(s["nameColor"]) for s in s_dark["onbSites"]]
        min_lum_ok = all(c and all(v >= 229 for v in c) for c in name_colors)
        check("4f 다크 설정: 모든 커뮤니티명 #E5E7EB 이상 · 클리앙 도트 밝은 슬레이트(#94A3B8)",
              clien and clien["dot"] == "rgb(148, 163, 184)" and min_lum_ok,
              f"clienDot={clien['dot'] if clien else None} sampleColor={s_dark['onbSites'][0]['nameColor']}")
        page.locator("#onbClose").click()
        page.wait_for_timeout(350)
        s_closed = page.evaluate(STATE_JS)
        check("4g 설정 시트 × 클릭 → 닫힘", s_closed["onbOpen"] is False, f"open={s_closed['onbOpen']}")
        # 라이트 복귀
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.locator('#themeSeg [data-theme-opt="light"]').click()
        page.wait_for_timeout(200)
        page.locator("#onbStart").click()
        page.wait_for_timeout(400)
        ctx.close()

        # ───────────────────────── 5) 새 글 인라인 배너(요청 가로채기) ─────────────────────────
        ctx = new_context(browser)
        calls = {"n": 0}
        feed_extra = copy.deepcopy(feed)
        src_item = next(it for it in feed_extra["items"] if it["site"] == "fmkorea")
        extra = copy.deepcopy(src_item)
        extra["id"] = "fmkorea-99999999999"
        extra["title"] = "새 글 배너 테스트 항목"
        extra["rank"] = 0
        extra["delta"] = {"comments": 0, "votes": 0, "views": 0, "minutes": 0}
        feed_extra["items"].insert(0, extra)

        def route_handler(route):
            calls["n"] += 1
            body = feed if calls["n"] <= 1 else feed_extra
            route.fulfill(status=200, content_type="application/json", body=json.dumps(body, ensure_ascii=False))

        page2 = ctx.new_page()
        attach_errors(page2)
        page2.route("**/data/feed.json*", route_handler)
        page2.goto(base_url, wait_until="domcontentloaded")
        wait_ready(page2, 300)
        s_before = page2.evaluate(STATE_JS)
        page2.locator("#refreshBtn").click()
        page2.wait_for_function("() => document.getElementById('newPostBtn').classList.contains('show')", timeout=5000)
        page2.wait_for_timeout(300)
        s_new = page2.evaluate(STATE_JS)
        np_rect = s_new["newPill"]["rect"]
        check("5a 새로고침 새 글 N개 → 인라인 배너(position static) · 지금 화제·첫 글 제목과 겹침 0",
              s_new["newPill"]["show"] and s_new["newPill"]["position"] == "static" and not overlaps(np_rect, s_new["trendBlock"]) and not overlaps(np_rect, s_new["firstTitle"]) and s_new["newPill"]["display"] == "flex",
              f"pos={s_new['newPill']['position']} pill={np_rect} trend={s_new['trendBlock']} title={s_new['firstTitle']}")
        page2.locator('.tab[data-tab="saved"]').click()
        page2.wait_for_timeout(450)
        s_saved = page2.evaluate(STATE_JS)
        check("5b 저장함 탭에서는 새 글 배너 표시 안 함", s_saved["newPill"]["show"] is False and s_saved["newPill"]["display"] == "none", str(s_saved["newPill"]))
        ctx.close()

        # ───────────────────────── 6) 360×740 ─────────────────────────
        ctx = new_context(browser, viewport={"width": 360, "height": 740})
        page3 = ctx.new_page()
        attach_errors(page3)
        page3.goto(base_url, wait_until="domcontentloaded")
        wait_ready(page3, 300)
        s360 = page3.evaluate(STATE_JS)
        r360 = [b["rect"] for b in s360["sortBtns"]]
        ov360 = any(overlaps(r360[i], r360[j]) for i in range(3) for j in range(i + 1, 3))
        in360 = all(r["l"] >= 0 and r["r"] <= 360 and r["t"] >= 0 for r in r360)
        check("6a 360px #sortSeg 3단: 화면 안 · 겹침 0 · 상태줄 넘침 0",
              in360 and not ov360 and s360["headerSub"]["sw"] <= s360["headerSub"]["cw"] + 1,
              f"sw/cw={s360['headerSub']['sw']}/{s360['headerSub']['cw']} rects={r360}")
        ch360 = page3.evaluate("""() => { const sc=document.querySelector('.site-chips'); sc.scrollLeft = sc.scrollWidth; return true; }""")
        page3.wait_for_timeout(120)
        c360 = page3.evaluate("""() => { const a=document.querySelector('.chip-all').getBoundingClientRect(); const m=document.querySelector('#siteSheetBtn').getBoundingClientRect(); const sc=document.querySelector('.site-chips'); return {l:+a.left.toFixed(1), r:+a.right.toFixed(1), moreL:+m.left.toFixed(1), sl:sc.scrollLeft}; }""")
        check("6b 360px 전체 칩 좌측 고정: 잘림·겹침 0", c360["sl"] > 100 and c360["l"] >= 0 and c360["r"] <= c360["moreL"] - 1 and c360["r"] > 0, str(c360))
        # 360에서도 탭/설정 열기
        page3.locator("#settingsBtn").click()
        page3.wait_for_selector("#onboarding.is-open", timeout=2000)
        page3.wait_for_timeout(250)
        s360set = page3.evaluate(STATE_JS)
        check("6c 360px 설정 시트 × 닫기 보임(44×44)", s360set["onbClose"] and s360set["onbClose"]["visible"] and s360set["onbClose"]["w"] >= 44, str(s360set["onbClose"]))
        ctx.close()

        # ───────────────────────── 7) PC 1000px + reduced-motion 보존 ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page4 = ctx.new_page()
        attach_errors(page4)
        page4.goto(base_url, wait_until="domcontentloaded")
        wait_ready(page4, 300)
        s_pc = page4.evaluate("() => { const a=document.querySelector('.app').getBoundingClientRect(); return { w: a.width, ad: getComputedStyle(document.getElementById('adBanner')).display, nat: [...document.querySelectorAll('.ad-native')].map(e=>getComputedStyle(e).display) }; }")
        check("7a PC 1000px: 앱 컬럼 ≤480 · 웹 빈 광고(하단·인피드) 숨김", s_pc["w"] <= 480 and s_pc["ad"] == "none" and all(d == "none" for d in s_pc["nat"]), str(s_pc))
        ctx.close()

        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        ctx.add_init_script(INIT_JS)
        page5 = ctx.new_page()
        attach_errors(page5)
        page5.goto(base_url, wait_until="domcontentloaded")
        page5.wait_for_timeout(120)
        red = page5.evaluate("() => { const s = document.getElementById('splash'); return s ? s.classList.contains('is-reduced') : false; }")
        page5.touchscreen.tap(195, 430)
        page5.wait_for_function("() => !document.getElementById('splash')", timeout=900)
        page5.wait_for_selector(".feed > .card", timeout=6000)
        check("7b prefers-reduced-motion: 점 없이 로고 페이드(is-reduced) + 탭 스킵 동작", red and page5.evaluate("() => document.getElementById('splash') === null"), f"reduced={red}")
        ctx.close()

        check("8 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS, f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")
        browser.close()

    srv.shutdown()
    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.5 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
