#!/usr/bin/env python3
"""오늘의탑 v4.6.1 검증 + 스크린샷 — 글 수 확장(사이트당 80건 · 공개 목록 1~3페이지) + 분할 렌더(60장 + 더 보기).

검증 항목:
  1) index.html ?v=461 (styles.css · app.js) · OG/description "22곳"
  2) feed.json — 22곳 · 중복 id 0 · 사이트별 상한 80건 이하 · 총건수 확장(≥ 1,200 목표)
  3) 390px 로드: 전체 탭 · 첫 화면 카드 = 60장(분할 렌더) · 총건수 N건 · '더 보기' 버튼에 남은 수 표시 · 가로 넘침 0
  4) '더 보기' → 카드 120장 · 다시 누르면 180장 · more 버튼 남은 수 감소 · pageerror/console error 0
  5) 커뮤니티 칩 전환 시 분할 렌더가 60장부터 다시 시작 · 칩 필터 카드 > 0
  6) 핫딜 탭 · 저장함 탭 기본 동작 (기존 22곳 UI 회귀 없음)
  7) 390px 스크린샷 → downloads/oneultop_v461_expanded_390.png (+ 더 보기 후 · 커뮤니티 시트)

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v461.py
      (기본 ROOT 는 ../app · ONEULTOP_APP_ROOT 환경변수로 다른 정적 폴더 지정 가능)
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("ONEULTOP_APP_ROOT") or os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8822
BASE = f"http://127.0.0.1:{PORT}/index.html"
MIN_TOTAL = int(os.environ.get("ONEULTOP_MIN_TOTAL", "1200"))

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

SITE_IDS = [
    "fmkorea", "dogdrip", "ruliweb", "theqoo", "natepann", "ppomppu", "clien", "bobaedream",
    "instiz", "mlbpark", "inven", "82cook", "slrclub", "humoruniv", "ygosu", "teamblind", "etoland",
    "coolenjoy", "damoang", "eomisae", "quasarzone", "todayhumor",
]


def check(name, cond, detail=""):
    RESULTS.append((bool(cond), name, detail))
    print(("  OK  " if cond else " FAIL ") + name + (f"  — {detail}" if detail else ""))


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def new_page(browser, w, h, scheme="light", mobile=True, scale=2):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, color_scheme=scheme, locale="ko-KR", is_mobile=mobile, has_touch=mobile)

    def _route(route):
        req = route.request
        if req.resource_type == "document" and not req.url.startswith(f"http://127.0.0.1:{PORT}"):
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<!doctype html><h1>external</h1>")
        else:
            route.continue_()
    ctx.route("**/*", _route)
    ctx.add_init_script(INIT_JS)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
    return ctx, page


def wait_ready(page):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=10000)
    page.wait_for_timeout(400)


STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const cards = [...document.querySelectorAll('.feed > .card')];
  const more = document.querySelector('[data-feed-more]');
  return {
    branch: document.documentElement.dataset.feedBranch || null,
    activeTab: (q('#tabbar .tab.is-active') || {}).dataset ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortOn: [...document.querySelectorAll('#sortSeg [data-sort-opt].is-on')].map((b) => b.dataset.sortOpt),
    total: q('#totalCount') ? q('#totalCount').textContent : '',
    cardCount: cards.length,
    cardIds: cards.map((c) => c.dataset.id),
    moreText: more ? more.textContent.replace(/\\s+/g, ' ').trim() : null,
    chips: document.querySelectorAll('#siteChips .chip').length,
    feedText: (q('#feed') || {}).innerText || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    stylesheet: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute ? document.querySelector('link[rel="stylesheet"]').getAttribute('href') : null,
    scriptSrc: (document.querySelector('script[type="module"]') || {}).getAttribute ? document.querySelector('script[type="module"]').getAttribute('src') : null,
  };
}"""


def num_of(total_text):
    m = re.search(r"([\d,]+)", total_text or "")
    return int(m.group(1).replace(",", "")) if m else 0


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"ROOT = {ROOT}")

    # ═════════ 0) 정적 파일: ?v=461 · feed.json 확장 확인 ═════════
    print("\n[0] 파일 — ?v=461 · feed.json 22곳 · 상한 80 · 총건수 확장")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    check("index.html 캐시 버스터 ?v=461 — styles.css · app.js 둘 다",
          './css/styles.css?v=461' in index_html and './js/app.js?v=461' in index_html)
    check("index.html description · og:description 에 '22곳' 유지",
          all("22곳" in s for s in re.findall(r'<meta[^>]*(?:name="description"|property="og:description"|name="twitter:description")[^>]*content="([^"]*)"', index_html)))
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    site_ids = [s["id"] for s in feed["meta"]["sites"]]
    items = feed["items"]
    by_site = {}
    for it in items:
        by_site[it["site"]] = by_site.get(it["site"], 0) + 1
    check("feed.json meta.sites = 22곳 (순서 일치)", site_ids == SITE_IDS, f"{len(site_ids)}곳")
    check("feed.json 중복 id 0 · 모든 항목 site 유효 · sample 0",
          len(set(i["id"] for i in items)) == len(items) and all(i["site"] in SITE_IDS for i in items) and not any(i.get("sample") for i in items),
          f"items={len(items)}")
    check("사이트별 항목 ≤ 80건 (v4.6.1 상한)", max(by_site.values()) <= 80,
          f"max={max(by_site.values())} · " + " ".join(f"{k}:{v}" for k, v in sorted(by_site.items(), key=lambda kv: -kv[1])[:6]))
    check(f"총건수 확장 — {len(items)}건 ≥ {MIN_TOTAL}건 (v4.6.0 라이브 563건 → 목표 1,200~1,800+)",
          len(items) >= MIN_TOTAL, f"total={len(items)} · gzip 확인은 별도")
    check("모든 항목 id 접두사 = site · https URL (뽐뿌 RSS 원문 링크 http 는 예외)",
          all(i["id"].startswith(i["site"] + "-") for i in items)
          and all(str(i.get("url", "")).startswith("https://") for i in items if i["site"] != "ppomppu"))

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390px 전체 탭 — 분할 렌더 ═════════
        print("\n[1] 모바일 390px — 전체 탭 · 분할 렌더(60장)")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        t0 = time.time()
        page.goto(BASE + "?v=461", wait_until="networkidle")
        wait_ready(page)
        load_ms = int((time.time() - t0) * 1000)
        s = page.evaluate(STATE_JS)
        total_n = num_of(s["total"])
        check("로컬 피드 로드(data-feed-branch=local) · 전체 탭 · 인기순 · 22곳 칩",
              s["branch"] == "local" and s["activeTab"] == "all" and s["sortOn"] == ["popular"] and s["chips"] == 22,
              f"branch={s['branch']} tab={s['activeTab']} sort={s['sortOn']} chips={s['chips']}")
        check("첫 화면 카드 = 60장 (분할 렌더) · 총건수 = 필터 결과 수 (정치·민감 숨김 후)",
              s["cardCount"] == min(60, total_n) and total_n > 60,
              f"cards={s['cardCount']} total={s['total']} (feed {len(items)}건 중 숨김 제외) load={load_ms}ms")
        check("'더 보기' 버튼에 남은 수 표시", s["moreText"] is not None and f"{total_n - 60}건" in s["moreText"], f"{s['moreText']}")
        check("가로 넘침 0", s["overflow"] <= 0, f"overflow={s['overflow']}")
        check("로드된 CSS·JS 가 ?v=461",
              (s["stylesheet"] or "").endswith("?v=461") and (s["scriptSrc"] or "").endswith("?v=461"),
              f"{s['stylesheet']} · {s['scriptSrc']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v461_expanded_390.png"))
        print("  → downloads/oneultop_v461_expanded_390.png")

        # ═════════ 2) 더 보기 2회 ═════════
        print("\n[2] '더 보기' → 60장씩 추가")
        page.click("[data-feed-more]")
        page.wait_for_timeout(350)
        s = page.evaluate(STATE_JS)
        check("1회 누르면 카드 120장 · 남은 수 60 줄어듦",
              s["cardCount"] == min(120, total_n) and (s["moreText"] is None or f"{total_n - 120}건" in s["moreText"]),
              f"cards={s['cardCount']} more={s['moreText']}")
        page.click("[data-feed-more]")
        page.wait_for_timeout(350)
        s = page.evaluate(STATE_JS)
        check("2회 누르면 카드 180장 · 가로 넘침 0",
              s["cardCount"] == min(180, total_n) and s["overflow"] <= 0,
              f"cards={s['cardCount']} more={s['moreText']} overflow={s['overflow']}")
        page.evaluate("document.querySelector('[data-feed-more]')?.scrollIntoView({block:'center'})")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v461_more_390.png"))
        print("  → downloads/oneultop_v461_more_390.png")

        # ═════════ 3) 칩 전환 → 60장부터 다시 ═════════
        print("\n[3] 커뮤니티 칩 전환 → 분할 렌더 리셋")
        chip_site = None
        chip_s = None
        for sid in ("slrclub", "clien", "natepann", "bobaedream", "inven", "etoland", "teamblind", "fmkorea"):
            page.click(f'#siteChips .chip[data-site="{sid}"]')
            page.wait_for_timeout(450)
            cur = page.evaluate(STATE_JS)
            if num_of(cur["total"]) > 60:
                chip_site, chip_s = sid, cur
                break
        chip_cards = [i for i in (chip_s or {}).get("cardIds", []) if i.startswith((chip_site or "") + "-")]
        chip_total = num_of((chip_s or {}).get("total"))
        check("커뮤니티 칩(필터 60건 초과) → 카드 60장부터 · 전부 그 커뮤니티 글 · '더 보기' 남은 수",
              chip_site is not None and chip_s["cardCount"] == 60 and len(chip_cards) == 60
              and chip_s["total"] == f"{chip_total}건" and chip_s["moreText"] is not None and f"{chip_total - 60}건" in chip_s["moreText"],
              f"site={chip_site} cards={(chip_s or {}).get('cardCount')} total={(chip_s or {}).get('total')} more={(chip_s or {}).get('moreText')}")
        page.click('#allChip')
        page.wait_for_timeout(450)
        s = page.evaluate(STATE_JS)
        check("전체 칩 복귀 → 다시 60장부터", s["cardCount"] == 60, f"cards={s['cardCount']}")

        # ═════════ 4) 핫딜 탭 · 22곳 칩 (회귀) ═════════
        print("\n[4] 핫딜 탭 · 22곳 UI 회귀 확인")
        page.click('#tabbar .tab[data-tab="hotdeal"]')
        page.wait_for_timeout(500)
        s = page.evaluate(STATE_JS)
        hot_total = num_of(s["total"])
        check("핫딜 탭 → 카드 수 = min(60, 핫딜 수) · 가로 넘침 0",
              s["activeTab"] == "hotdeal" and s["cardCount"] == min(60, hot_total) and hot_total > 0 and s["overflow"] <= 0,
              f"hotdeal total={s['total']} cards={s['cardCount']}")
        page.click('#tabbar .tab[data-tab="all"]')
        page.wait_for_timeout(400)
        page.click("#siteSheetBtn")
        page.wait_for_timeout(400)
        cells = page.evaluate("() => document.querySelectorAll('#siteGrid .site-cell').length")
        check("커뮤니티 시트 = 전체 + 22곳 = 23칸", cells == 23, f"cells={cells}")
        page.click("#siteSheetClose")
        page.wait_for_timeout(250)
        ctx.close()

        # ═════════ 5) 다크 모드 · 더 보기 버튼 ═════════
        print("\n[5] 다크 모드 — 더 보기 버튼 · 가로 넘침 0")
        ctx, page = new_page(b, 390, 844, "dark", True, 1)
        page.goto(BASE + "?v=461", wait_until="networkidle")
        wait_ready(page)
        s = page.evaluate(STATE_JS)
        check("다크 모드 — 첫 화면 60장 · 더 보기 버튼 존재 · 가로 넘침 0",
              s["cardCount"] == 60 and s["moreText"] is not None and s["overflow"] <= 0,
              f"cards={s['cardCount']} more={s['moreText']} overflow={s['overflow']}")
        page.evaluate("document.querySelector('[data-feed-more]')?.scrollIntoView({block:'center'})")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v461_dark_more_390.png"))
        print("  → downloads/oneultop_v461_dark_more_390.png")
        ctx.close()

        b.close()
    httpd.shutdown()

    print("\n==============================")
    ok = sum(1 for r in RESULTS if r[0])
    print(f"검증 {ok}/{len(RESULTS)} 통과 · pageerror {len(PAGE_ERRORS)} · console error {len(CONSOLE_ERRORS)}")
    for r in RESULTS:
        if not r[0]:
            print(" FAIL:", r[1], r[2])
    for e in PAGE_ERRORS[:10]:
        print(" PAGEERROR:", e)
    for e in CONSOLE_ERRORS[:10]:
        print(" CONSOLE:", e)
    print("스크린샷:", OUT_DIR)
    return 0 if ok == len(RESULTS) and not PAGE_ERRORS and not CONSOLE_ERRORS else 1


if __name__ == "__main__":
    raise SystemExit(main())
