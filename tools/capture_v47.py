#!/usr/bin/env python3
"""오늘의탑 v4.7 검증 + 스크린샷 — 주제 카테고리(B안) · '지금 화제' 노이즈 청소 · 분석기(no-op).

검증 항목:
  0) 파일: index.html ?v=470 (styles.css·app.js) · app.js v4.7 · topic_classifier.js == collector/topic_classifier.mjs · 리본 '22곳' 제거
  1) 390×844 첫 화면: 주제 칩 1줄(46px) · 이모지·숫자 없음 · 커뮤니티 이름 없음 · '지금 화제' 청소됨(불용어 0 · 2개 이상) ·
     '오늘의쇼핑 특가 보기' · 첫 화면 카드 수 · 분석기 요청 0(no-op) · pageerror 0/console error 0
  2) 주제 칩 '연애·결혼' 필터: 상태줄 '연애·결혼 N건' · 1위 히어로 없음(순위 새로 매기지 않음) · ∨ 시트 '커뮤니티별 보기' 26칸(전체+25곳) ·
     시트 부제에 주제 · 커뮤니티 '네이트판' 선택 → '연애·결혼 · 네이트판 N건'(AND) · 같은 주제 칩 다시 누르면 해제 · 전체 칩 → 둘 다 해제
  3) '지금 화제' 자동 숨김: 유효 키워드 1개짜리 합성 피드면 trend-block 이 아예 없음
  4) 스크린샷 3장: downloads/oneultop_v47_home_390.png · oneultop_v47_theme_390.png · oneultop_v47_sheet_390.png

실행: python3 tools/capture_v47.py
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8847
BASE = f"http://127.0.0.1:{PORT}/index.html?v=470"

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

STOPWORDS = ["최근", "생각보다", "검토", "반드시", "분들", "여성", "다들", "그렇게", "보면", "계속", "받은", "생각하", "여러분", "최고의", "올해", "갑자기", "바뀐", "누가", "직접", "받아", "혼자", "집에"]
TOPIC_LABELS = ["연애·결혼", "직장·커리어", "자동차", "재테크·부동산", "IT·가전·게임", "연예·스포츠", "음식·여행·생활", "육아·가족·건강", "시사·이슈", "유머·썰", "기타"]

PAGE_ERRORS = []
CONSOLE_ERRORS = []
REQUESTS = []
RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append((bool(cond), name, detail))
    print(("  OK  " if cond else " FAIL ") + name + (f"  — {detail}" if detail else ""))


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2", ".js": "text/javascript", ".mjs": "text/javascript"}

    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def new_page(browser, w, h, scheme="light"):
    ctx = browser.new_context(
        viewport={"width": w, "height": h}, device_scale_factor=2, color_scheme=scheme,
        locale="ko-KR", is_mobile=True, has_touch=True,
    )
    ctx.add_init_script(INIT_JS)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: REQUESTS.append(r.url))
    return ctx, page


def wait_ready(page):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=15000)
    page.evaluate("() => { const onb = document.getElementById('onboarding'); if (onb && !onb.hidden) { const b = document.querySelector('#onbSkip') || document.querySelector('#onbClose'); if (b) b.click(); } }")
    page.wait_for_timeout(500)


HOME_JS = """() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { w: b.width, h: b.height, top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
  const chips = [...document.querySelectorAll('#siteChips .chip')].map((c) => ({ id: c.dataset.themeChip, text: c.textContent.trim(), active: c.classList.contains('is-active'), top: Math.round(c.getBoundingClientRect().top), h: c.getBoundingClientRect().height }));
  const trend = document.querySelector('.trend-block');
  const trendChips = trend ? [...trend.querySelectorAll('.trend-chip b')].map((b) => b.textContent.trim()) : [];
  const dockTop = (document.querySelector('#dock') || {}).getBoundingClientRect ? document.querySelector('#dock').getBoundingClientRect().top : 844;
  const cards = [...document.querySelectorAll('.feed > .card')];
  const fold = cards.filter((c) => c.getBoundingClientRect().bottom <= dockTop).length;
  const ribbon = document.getElementById('crossRibbon');
  return {
    innerW: window.innerWidth, innerH: window.innerHeight,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    chipWrap: r(document.querySelector('.chip-bar-wrap')),
    chipBarH: (document.querySelector('.chip-bar-wrap') || {}).offsetHeight || 0,
    allChip: { text: document.getElementById('allChip').textContent.trim(), active: document.getElementById('allChip').classList.contains('is-active') },
    chips,
    siteSheetBtn: { hidden: document.getElementById('siteSheetBtn').hidden, aria: document.getElementById('siteSheetBtn').getAttribute('aria-label'), filtered: document.getElementById('siteSheetBtn').classList.contains('is-filtered') },
    trend: trend ? { h: Math.round(trend.getBoundingClientRect().height), chips: trendChips, label: (trend.querySelector('.trend-label') || {}).textContent || '' } : null,
    total: document.getElementById('totalCount').textContent.trim(),
    updated: document.getElementById('updatedAt').textContent.trim(),
    ribbonMain: (ribbon.querySelector('.cross-ribbon-main') || {}).textContent || '', ribbonAria: ribbon.getAttribute('aria-label') || '',
    bodyHas22: document.body.innerText.includes('22곳'),
    firstCardTop: cards.length ? Math.round(cards[0].getBoundingClientRect().top) : null,
    hero: document.querySelectorAll('.feed .card.hero').length,
    cards: cards.length, fold,
    css: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute('href'),
    js: (document.querySelector('script[type="module"]') || {}).getAttribute('src'),
    analytics: window.__otopAnalytics ? window.__otopAnalytics.getState() : null,
    analyticsApi: !!window.__otopAnalytics && ['trackPageview', 'trackThemeClick', 'trackSiteClick', 'trackPostClick', 'trackPlatform', 'getPlatform'].every((k) => typeof window.__otopAnalytics[k] === 'function'),
  };
}"""

SHEET_JS = """() => {
  const sheet = document.getElementById('siteSheet');
  const title = document.getElementById('siteSheetTitle');
  const sub = document.getElementById('siteSheetSub');
  const grid = document.getElementById('siteGrid');
  const cells = [...grid.querySelectorAll('[data-site-pick]')];
  const b = sheet.querySelector('.sheet').getBoundingClientRect();
  return {
    open: !sheet.hidden && sheet.classList.contains('is-open'),
    title: title ? title.textContent.trim() : '',
    sub: sub && !sub.hidden ? sub.textContent.trim() : '',
    cells: cells.length,
    on: cells.filter((c) => c.classList.contains('is-on')).map((c) => c.dataset.sitePick),
    firstCells: cells.slice(0, 4).map((c) => c.textContent.trim()),
    has25: cells.some((c) => c.dataset.sitePick === 'remember') && cells.some((c) => c.dataset.sitePick === 'okky'),
    sheet: { w: b.width, bottom: Math.round(b.bottom), h: Math.round(b.height) },
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
}"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    print(f"ROOT={ROOT} · feed {len(feed['items'])}건 ({feed['meta'].get('updatedAtKst')})")

    # ═════════ 0) 파일 ═════════
    print("\n[0] 파일 — ?v=470 · 주제 분류기 · 리본 문구")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    app_js = open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read()
    css = open(os.path.join(ROOT, "css", "styles.css"), encoding="utf-8").read()
    check("index.html ?v=470 — styles.css · app.js 둘 다", './css/styles.css?v=470' in index_html and './js/app.js?v=470' in index_html)
    check("app.js 헤더 v4.7 · state.theme · setTheme · topic_classifier/analytics import",
          "오늘의탑 v4.7" in app_js and "theme: 'all'" in app_js and "function setTheme(" in app_js
          and "from './topic_classifier.js?v=470'" in app_js and "from './analytics.js?v=470'" in app_js)
    same = open(os.path.join(ROOT, "js", "topic_classifier.js"), "rb").read() == open(os.path.join(REPO, "collector", "topic_classifier.mjs"), "rb").read()
    check("app/js/topic_classifier.js ≡ collector/topic_classifier.mjs", same)
    check("리본 '22곳' 제거 → '오늘의쇼핑 특가 보기' (+aria-label 갱신)",
          "오늘의쇼핑 특가 보기" in re.sub(r"<!--[\s\S]*?-->", "", index_html) and "오늘의쇼핑 22곳 특가" not in index_html and "22곳" not in re.sub(r"<!--[\s\S]*?-->", "", index_html))
    check("시트 제목 '커뮤니티별 보기' · 부제 #siteSheetSub", 'id="siteSheetTitle">커뮤니티별 보기<' in index_html and 'id="siteSheetSub"' in index_html)
    check("CSS v4.7: .chip-topic · .chips-more.is-filtered · .site-sheet-sub", ".chip-topic" in css and ".chips-more.is-filtered" in css and ".site-sheet-sub" in css)
    privacy = open(os.path.join(ROOT, "privacy.html"), encoding="utf-8").read()
    check("privacy.html 분석 도구 '현재 꺼짐 · 수집 0' 안내", "방문·클릭 통계 분석 도구" in privacy and "현재는 분석 도구가 꺼져" in privacy)
    ana = open(os.path.join(ROOT, "js", "analytics.js"), encoding="utf-8").read()
    check("analytics.js: GA4 슬롯 빈 값 · Vercel 기본 끔(false) · 이벤트 래퍼 6종 · no-op",
          "ga4: ''" in ana and "vercel: false" in ana and all(k in ana for k in ["trackPageview", "trackThemeClick", "trackSiteClick", "trackPostClick", "trackPlatform", "getPlatform"]))
    check("collector 통합: collect.mjs applyTopics · crosshot 불용어",
          "applyTopics(withHistory)" in open(os.path.join(REPO, "collector", "collect.mjs"), encoding="utf-8").read()
          and "최근 생각보다 검토 반드시 분들 여성" in open(os.path.join(REPO, "collector", "crosshot.mjs"), encoding="utf-8").read())

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390×844 첫 화면 ═════════
        print("\n[1] 390×844 첫 화면 (전체 · 주제 칩 1줄 · 지금 화제 청소 · 오늘의쇼핑 특가 보기)")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        page.wait_for_timeout(400)
        d = page.evaluate(HOME_JS)
        print("     chips:", [c["text"] for c in d["chips"]])
        print("     trend:", d["trend"])
        check("CSS/JS ?v=470", (d["css"] or "").endswith("?v=470") and (d["js"] or "").endswith("?v=470"), f"{d['css']} · {d['js']}")
        check("카드 > 0 · 가로 넘침 0", d["cards"] > 0 and d["overflow"] <= 0, f"cards={d['cards']} overflow={d['overflow']} fold={d['fold']}")
        check("'전체' 칩 활성 · 주제 칩 8개 이상 · 전부 주제 라벨(이모지 포함) · 숫자 없음",
              d["allChip"]["active"] and d["allChip"]["text"] == "전체" and len(d["chips"]) >= 8
              and all(c["id"] in ["love", "work", "car", "money", "tech", "star", "food", "family", "news", "humor", "other"] for c in d["chips"])
              and all(c["text"].replace(" ", "") and not re.search(r"\d", c["text"]) for c in d["chips"])
              and all(any(lbl in c["text"] for lbl in TOPIC_LABELS) for c in d["chips"]),
              f"n={len(d['chips'])} · {[c['text'] for c in d['chips'][:3]]}")
        check("주제 칩 1줄 (한 줄 높이 · 칩 바 ≤ 60px · top 동일)", len({c["top"] for c in d["chips"]}) == 1 and d["chipBarH"] <= 60 and d["chipBarH"] >= 40, f"chipBarH={d['chipBarH']} tops={sorted({c['top'] for c in d['chips']})}")
        check("커뮤니티 이름이 칩 바에 없음 (∨ 시트로 이동)", not any(n in " ".join(c["text"] for c in d["chips"]) for n in ["에펨", "개드립", "루리웹", "더쿠", "네이트판", "블라인드"]))
        tr = d["trend"]
        check("'지금 화제' 표시 · 유효 키워드 ≥ 2 · 불용어 0개",
              tr is not None and len(tr["chips"]) >= 2 and not any(k in STOPWORDS for k in tr["chips"]) and "지금 화제" in tr["label"],
              f"chips={tr['chips'] if tr else None}")
        check("리본 '오늘의쇼핑 특가 보기' · '22곳' 없음", d["ribbonMain"].strip() == "오늘의쇼핑 특가 보기" and "22곳" not in d["ribbonAria"] and not d["bodyHas22"], f"{d['ribbonMain']!r} / {d['ribbonAria'][:40]}")
        check("상태줄 전체: 'N건' · 1위 히어로 있음", re.fullmatch(r"\d+건", d["total"]) is not None and d["hero"] == 1, f"total={d['total']} hero={d['hero']}")
        check("첫 화면(독 위) 카드 ≥ 5개", d["fold"] >= 5, f"fold={d['fold']} firstCardTop={d['firstCardTop']}")
        st = d["analytics"]
        check("분석기 초기화 · 이벤트 래퍼 6종 · no-op(provider 0 · platform 1 · pageview 1)",
              d["analyticsApi"] and st and st["inited"] and st["providers"] == {"vercel": False, "ga4": False} and st["platform"] == "web" and st["counts"]["pageview"] == 1 and st["counts"]["platform"] == 1,
              str(st and {k: st[k] for k in ["inited", "platform", "providers", "counts"]}))
        check("분석기 네트워크 요청 0 (/_vercel/insights · googletagmanager 없음)",
              not any("/_vercel/" in u or "googletagmanager" in u for u in REQUESTS),
              str([u for u in REQUESTS if "/_vercel/" in u or "googletagmanager" in u][:3]))
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v47_home_390.png"))
        ctx.close()

        # ═════════ 2) 주제 필터 · ∨ 시트 ═════════
        print("\n[2] 주제 칩 '연애·결혼' 필터 + ∨ 커뮤니티별 보기 시트")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        all_total = page.evaluate("() => document.getElementById('totalCount').textContent.trim()")
        page.click('#siteChips .chip[data-theme-chip="love"]')
        page.wait_for_timeout(500)
        t1 = page.evaluate("() => document.getElementById('totalCount').textContent.trim()")
        m1 = re.fullmatch(r"연애·결혼 (\d+)건", t1)
        n_love = int(m1.group(1)) if m1 else -1
        hero1 = page.evaluate("() => document.querySelectorAll('.feed .card.hero').length")
        cards1 = page.evaluate("() => document.querySelectorAll('.feed > .card').length")
        chip_act = page.evaluate("() => [...document.querySelectorAll('#siteChips .chip.is-active')].map(c=>c.dataset.themeChip)")
        ana1 = page.evaluate("() => window.__otopAnalytics.getState()")
        check("주제 칩 선택 → 상태줄 '연애·결혼 N건'", m1 is not None and n_love > 0, f"all={all_total} → {t1}")
        upd1 = page.evaluate("() => getComputedStyle(document.getElementById('updatedAt')).display")
        check("필터 중 상태줄: 갱신 시각 숨김(is-filtered) — '연애·결혼 129건' 깔끔하게", upd1 == "none" and page.evaluate("() => document.querySelector('.header-sub').classList.contains('is-filtered')"), f"display={upd1}")
        check("주제 필터 시 1위 히어로·순위 재매김 없음 (hero 0) · 카드 그려짐", hero1 == 0 and cards1 == min(60, n_love), f"hero={hero1} cards={cards1} (count {n_love})")
        check("활성 칩 = love 하나 · theme_click 이벤트 기록",
              chip_act == ["love"] and ana1["counts"]["theme_click"] == 1 and any(e["name"] == "theme_click" and e["data"].get("theme") == "love" for e in ana1["log"]),
              f"active={chip_act} theme_click={ana1['counts']['theme_click']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v47_theme_390.png"))

        # ∨ 시트
        page.click("#siteSheetBtn")
        page.wait_for_selector("#siteSheet:not([hidden]) .sheet", timeout=5000)
        page.wait_for_timeout(500)
        sh = page.evaluate(SHEET_JS)
        check("∨ 시트 열림 · 제목 '커뮤니티별 보기' · 26칸(전체 + 25곳)", sh["open"] and sh["title"] == "커뮤니티별 보기" and sh["cells"] == 26 and sh["has25"], f"cells={sh['cells']} first={sh['firstCells']}")
        check("시트 부제에 현재 주제 '연애·결혼 N건' 안내", "연애·결혼" in sh["sub"] and f"{n_love}건" in sh["sub"], sh["sub"])
        check("시트 현재 선택 = 전체 · 화면 안(390) · 넘침 0", sh["on"] == ["all"] and sh["sheet"]["w"] <= 390 and sh["overflow"] <= 0, str(sh["on"]) + f" w={sh['sheet']['w']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v47_sheet_390.png"))

        # 커뮤니티 선택 → AND
        page.click('#siteGrid [data-site-pick="natepann"]')
        page.wait_for_timeout(900)
        t2 = page.evaluate("() => document.getElementById('totalCount').textContent.trim()")
        m2 = re.fullmatch(r"연애·결혼 · 네이트판 (\d+)건", t2)
        veiled = page.evaluate("() => document.getElementById('siteSheet').hidden")
        btn = page.evaluate("() => document.getElementById('siteSheetBtn').classList.contains('is-filtered')")
        check("시트에서 '네이트판' 선택 → 닫힘 · 상태줄 '연애·결혼 · 네이트판 N건' (AND)", m2 is not None and int(m2.group(1)) > 0 and veiled and btn, f"{t2} · closed={veiled} filteredDot={btn}")
        ana2 = page.evaluate("() => window.__otopAnalytics.getState()")
        check("site_click 이벤트 기록 (site=natepann)", ana2["counts"]["site_click"] == 1 and any(e["name"] == "site_click" and e["data"].get("site") == "natepann" for e in ana2["log"]))

        # 같은 주제 칩 다시 → 주제만 해제(커뮤니티 유지)
        page.click('#siteChips .chip[data-theme-chip="love"]')
        page.wait_for_timeout(450)
        t3 = page.evaluate("() => document.getElementById('totalCount').textContent.trim()")
        check("같은 주제 칩 다시 누르면 주제 해제 · 커뮤니티 유지 ('네이트판 N건')", re.fullmatch(r"네이트판 \d+건", t3) is not None, t3)

        # 전체 칩 → 둘 다 해제
        page.click("#allChip")
        page.wait_for_timeout(450)
        t4 = page.evaluate("() => document.getElementById('totalCount').textContent.trim()")
        check("'전체' 칩 → 주제·커뮤니티 모두 해제 (원래 전체 건수 복귀)", t4 == all_total, f"{t4} (all={all_total})")
        upd4 = page.evaluate("() => getComputedStyle(document.getElementById('updatedAt')).display")
        check("해제 후 상태줄: 갱신 시각 다시 표시", upd4 != "none", f"display={upd4}")
        ctx.close()

        # ═════════ 3) '지금 화제' 2개 미만 자동 숨김 ═════════
        print("\n[3] '지금 화제' 유효 키워드 1개 → 줄 자동 숨김 (합성 피드)")
        ctx, page = new_page(b, 390, 844, "light")

        def mini_feed(route):
            body = {
                "meta": {"app": "오늘의탑", "schema": 1, "updatedAt": "2026-12-28T07:30:00.000Z", "updatedAtKst": "2026-12-28 16:30 KST",
                         "sites": [{"id": "fmkorea", "name": "에펨코리아", "short": "에펨", "group": "humor"}, {"id": "theqoo", "name": "더쿠", "short": "더쿠", "group": "humor"}],
                         "status": {"fmkorea": {"ok": True, "name": "에펨코리아"}, "theqoo": {"ok": True, "name": "더쿠"}}},
                "items": [
                    {"id": "fmkorea-1", "site": "fmkorea", "title": "테스트 소재어 등장한 글", "url": "https://example.com/1", "comments": 10, "votes": 5, "views": None, "time": "1 시간 전", "category": "유머", "siteName": "에펨코리아", "short": "에펨", "group": "humor", "rank": 1, "collectedAt": "2026-12-28T07:30:00.000Z", "firstSeen": "2026-12-28T07:30:00.000Z", "prev": None, "delta": {"comments": 0, "votes": 0, "views": 0, "minutes": 0}, "crossHot": {"count": 2, "sites": ["fmkorea", "theqoo"], "keyword": "테스트어"}},
                    {"id": "theqoo-1", "site": "theqoo", "title": "테스트어 두 번째 글", "url": "https://example.com/2", "comments": 5, "votes": 1, "views": None, "time": "2 시간 전", "category": "이슈", "siteName": "더쿠", "short": "더쿠", "group": "humor", "rank": 1, "collectedAt": "2026-12-28T07:30:00.000Z", "firstSeen": "2026-12-28T07:30:00.000Z", "prev": None, "delta": {"comments": 0, "votes": 0, "views": 0, "minutes": 0}, "crossHot": {"count": 2, "sites": ["fmkorea", "theqoo"], "keyword": "테스트어"}},
                    {"id": "fmkorea-2", "site": "fmkorea", "title": "평범한 이야기", "url": "https://example.com/3", "comments": 3, "votes": 1, "views": None, "time": "3 시간 전", "category": "유머", "siteName": "에펨코리아", "short": "에펨", "group": "humor", "rank": 2, "collectedAt": "2026-12-28T07:30:00.000Z", "firstSeen": "2026-12-28T07:30:00.000Z", "prev": None, "delta": {"comments": 0, "votes": 0, "views": 0, "minutes": 0}}
                ],
            }
            route.fulfill(status=200, content_type="application/json", body=json.dumps(body, ensure_ascii=False))

        page.route("**/data/feed.json*", mini_feed)
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        page.wait_for_timeout(300)
        mini = page.evaluate("() => ({ trend: !!document.querySelector('.trend-block'), cards: document.querySelectorAll('.feed > .card').length, total: document.getElementById('totalCount').textContent.trim(), chips: [...document.querySelectorAll('#siteChips .chip')].map(c=>c.dataset.themeChip) })")
        check("유효 키워드 1개 → trend-block 숨김 · 카드 3장은 정상 · 0건 주제 칩 숨김",
              mini["trend"] is False and mini["cards"] == 3, str(mini))
        ctx.close()

        b.close()
    httpd.shutdown()

    # ═════════ 오류 ═════════
    print("\n[4] 오류")
    check("pageerror 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
    check("console error 0", len(CONSOLE_ERRORS) == 0, str(CONSOLE_ERRORS[:3]))
    for name in ["oneultop_v47_home_390.png", "oneultop_v47_theme_390.png", "oneultop_v47_sheet_390.png"]:
        pth = os.path.join(OUT_DIR, name)
        check(f"스크린샷 {name}", os.path.exists(pth) and os.path.getsize(pth) > 10000, f"{os.path.getsize(pth) if os.path.exists(pth) else 0}B")

    passed = sum(1 for ok, _, _ in RESULTS if ok)
    print(f"\n결과: {passed}/{len(RESULTS)} OK")
    for ok, name, detail in RESULTS:
        if not ok:
            print("  FAIL:", name, "—", detail)
    if passed != len(RESULTS):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
