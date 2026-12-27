#!/usr/bin/env python3
"""오늘의탑 v4.6.2 검증 + 스크린샷 — 24곳 확장 (긱뉴스 · OKKY 추가).

검증 항목:
  1) index.html ?v=462 (styles.css · app.js) · description/OG/Twitter "24곳" + "긱뉴스 · OKKY" · manifest "24곳"
  2) (로컬) feed.json meta.sites 24곳(끝에 geeknews·okky) · 두 곳 글 > 0 · 중복 id 0 · sample 0
  3) 390px 로드: 전체 탭 · 24곳 칩 · 가로 넘침 0 · pageerror/console error 0
  4) 커뮤니티 시트: 전체 + 24곳 = 25칸 · 긱뉴스·OKKY 노출(마지막 두 칸) · 가로 넘침 0
  5) 긱뉴스 · OKKY 칩 필터 → 그 커뮤니티 카드만 · 카드 > 0 (피드에 두 곳 글이 있을 때)
  6) 스크린샷 2장 → downloads/oneultop_v462_24sites_390.png · downloads/oneultop_v462_sheet_390.png

실행(로컬): LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v462.py
실행(라이브): ONEULTOP_LIVE_URL=https://oneultop.vercel.app/ LD_LIBRARY_PATH=... python3 tools/capture_v462.py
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
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("ONEULTOP_APP_ROOT") or os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
LIVE_URL = (os.environ.get("ONEULTOP_LIVE_URL") or "").strip()
PORT = 8824
BASE = f"http://127.0.0.1:{PORT}/index.html"

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

SITE_IDS = [
    "fmkorea", "dogdrip", "ruliweb", "theqoo", "natepann", "ppomppu", "clien", "bobaedream",
    "instiz", "mlbpark", "inven", "82cook", "slrclub", "humoruniv", "ygosu", "teamblind", "etoland",
    "coolenjoy", "damoang", "eomisae", "quasarzone", "todayhumor", "geeknews", "okky",
]
NEW_IDS = ["geeknews", "okky"]
NEW_NAMES = ["긱뉴스", "OKKY"]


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


def new_page(browser, w, h, scheme="light"):
    ctx = browser.new_context(
        viewport={"width": w, "height": h}, device_scale_factor=2, color_scheme=scheme,
        locale="ko-KR", is_mobile=True, has_touch=True,
    )
    ctx.add_init_script(INIT_JS)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
    return ctx, page


def wait_ready(page):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=15000)
    page.wait_for_timeout(500)


STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const cards = [...document.querySelectorAll('.feed > .card')];
  return {
    branch: document.documentElement.dataset.feedBranch || null,
    activeTab: q('#tabbar .tab.is-active') ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortOn: [...document.querySelectorAll('#sortSeg [data-sort-opt].is-on')].map((b) => b.dataset.sortOpt),
    total: q('#totalCount') ? q('#totalCount').textContent : '',
    cardCount: cards.length,
    cardIds: cards.map((c) => c.dataset.id),
    chips: [...document.querySelectorAll('#siteChips .chip')].map((c) => c.dataset.site),
    chipTexts: [...document.querySelectorAll('#siteChips .chip')].map((c) => c.textContent.trim()),
    feedText: (q('#feed') || {}).innerText || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    stylesheet: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute ? document.querySelector('link[rel="stylesheet"]').getAttribute('href') : null,
    scriptSrc: (document.querySelector('script[type="module"]') || {}).getAttribute ? document.querySelector('script[type="module"]').getAttribute('src') : null,
  };
}"""


def num_of(total_text):
    m = re.search(r"([\d,]+)", total_text or "")
    return int(m.group(1).replace(",", "")) if m else 0


def fetch_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 Chrome/131", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    live = bool(LIVE_URL)
    print(f"ROOT = {ROOT} · LIVE_URL = {LIVE_URL or '(local)'}")

    # ═════════ 0) 정적 파일: ?v=462 · 24곳 문구 ═════════
    print("\n[0] 파일 — ?v=462 · 24곳 문구")
    if live:
        index_html = fetch_text(LIVE_URL if LIVE_URL.endswith("/") else LIVE_URL + "/")
        manifest_txt = fetch_text((LIVE_URL if LIVE_URL.endswith("/") else LIVE_URL + "/") + "manifest.json")
    else:
        index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
        manifest_txt = open(os.path.join(ROOT, "manifest.json"), encoding="utf-8").read()
    check("index.html 캐시 버스터 ?v=462 — styles.css · app.js 둘 다",
          './css/styles.css?v=462' in index_html and './js/app.js?v=462' in index_html)
    descs = re.findall(r'<meta[^>]*(?:name="description"|property="og:description"|name="twitter:description")[^>]*content="([^"]*)"', index_html)
    check("description · og:description · twitter:description 모두 '24곳' + '긱뉴스 · OKKY'",
          len(descs) == 3 and all("24곳" in s and "긱뉴스 · OKKY" in s for s in descs), f"{len(descs)}개")
    check("description 에 '22곳' 잔존 0 (오늘의쇼핑 22곳 특가 교차 필은 2호기 몰 수라 제외)",
          "오늘의유머 22곳" not in index_html and "22곳의 오늘 인기글" not in index_html)
    check("manifest.json description '24곳' + 긱뉴스 · OKKY", "24곳" in manifest_txt and "긱뉴스" in manifest_txt and "OKKY" in manifest_txt)

    feed = None
    if not live:
        feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
        site_ids = [s["id"] for s in feed["meta"]["sites"]]
        items = feed["items"]
        by_site = {}
        for it in items:
            by_site[it["site"]] = by_site.get(it["site"], 0) + 1
        check("feed.json meta.sites = 24곳 (끝에 geeknews · okky)", site_ids == SITE_IDS, f"{len(site_ids)}곳")
        check("feed.json 중복 id 0 · 모든 항목 site 유효 · sample 0",
              len(set(i["id"] for i in items)) == len(items) and all(i["site"] in SITE_IDS for i in items) and not any(i.get("sample") for i in items),
              f"items={len(items)}")
        check("긱뉴스 · OKKY 항목 > 0 (실수집)", by_site.get("geeknews", 0) > 0 and by_site.get("okky", 0) > 0,
              f"geeknews={by_site.get('geeknews', 0)} okky={by_site.get('okky', 0)}")
        check("긱뉴스 · OKKY 항목 id 접두사 · https URL · 깨진 제목 0",
              all(i["id"].startswith(i["site"] + "-") and str(i.get("url", "")).startswith("https://") and i.get("title")
                  for i in items if i["site"] in NEW_IDS))

    httpd = serve() if not live else None
    page_url = (LIVE_URL if LIVE_URL.endswith("/") else LIVE_URL + "/") + "?v=462" if live else BASE + "?v=462"
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390px 전체 탭 — 24곳 칩 ═════════
        print("\n[1] 모바일 390px — 전체 탭 · 24곳 칩")
        ctx, page = new_page(b, 390, 844, "light")
        t0 = time.time()
        page.goto(page_url, wait_until="networkidle")
        wait_ready(page)
        load_ms = int((time.time() - t0) * 1000)
        s = page.evaluate(STATE_JS)
        total_n = num_of(s["total"])
        feed_has_new = all(x in s["chips"] for x in NEW_IDS)
        # 칩은 '현재 탭에 글이 1건이라도 있는 커뮤니티'만 보여 준다(v4.5) — 피드에 신규 2곳이 들어오면 24곳 칩,
        # 갤럭시북 반영 전(피드 22곳)에는 22곳 칩이 정상이다(커뮤니티 시트에는 24곳이 모두 보인다).
        check("전체 탭 · 칩 = 글 있는 커뮤니티" + (" 24곳(긱뉴스 · OKKY 포함)" if feed_has_new else " 22곳(피드 22곳 단계 · 시트에는 24곳)") + " · 인기순",
              s["activeTab"] == "all" and s["sortOn"] == ["popular"]
              and (s["chips"] == SITE_IDS if feed_has_new else len(s["chips"]) in (22, 24) and all(c in SITE_IDS for c in s["chips"])),
              f"branch={s['branch']} chips={len(s['chips'])} total={s['total']} load={load_ms}ms")
        check("카드 > 0 · 가로 넘침 0 · 로드된 CSS·JS 가 ?v=462",
              s["cardCount"] > 0 and s["overflow"] <= 0
              and (s["stylesheet"] or "").endswith("?v=462") and (s["scriptSrc"] or "").endswith("?v=462"),
              f"cards={s['cardCount']} overflow={s['overflow']} {s['stylesheet']} · {s['scriptSrc']}")

        # 칩 바를 오른쪽 끝으로 스크롤해 긱뉴스 · OKKY 칩이 보이게 한 뒤 스크린샷
        page.evaluate("() => { const c = document.getElementById('siteChips'); if (c) c.scrollLeft = c.scrollWidth; }")
        page.wait_for_timeout(350)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v462_24sites_390.png"))
        print("  → downloads/oneultop_v462_24sites_390.png")

        # ═════════ 2) 커뮤니티 시트 — 전체 + 24곳 ═════════
        print("\n[2] 커뮤니티 시트 — 전체 + 24곳 = 25칸")
        page.click("#siteSheetBtn")
        page.wait_for_timeout(500)
        sheet = page.evaluate("""() => {
          const cells = [...document.querySelectorAll('#siteGrid .site-cell')];
          return {
            count: cells.length,
            texts: cells.map((c) => c.textContent.trim()),
            picks: cells.map((c) => c.dataset.sitePick),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            visible: !document.getElementById('siteSheet').hidden,
          };
        }""")
        check("커뮤니티 시트 = 전체 + 24곳 = 25칸 · 긱뉴스 · OKKY 노출(마지막 두 칸)",
              sheet["visible"] and sheet["count"] == 25 and sheet["texts"][0] == "전체"
              and sheet["texts"][-2:] == NEW_NAMES and sheet["picks"][-2:] == NEW_IDS,
              f"cells={sheet['count']} last={sheet['texts'][-3:]}")
        check("시트 열림 — 가로 넘침 0", sheet["overflow"] <= 0, f"overflow={sheet['overflow']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v462_sheet_390.png"))
        print("  → downloads/oneultop_v462_sheet_390.png")
        page.click("#siteSheetClose")
        page.wait_for_timeout(300)

        # ═════════ 3) 긱뉴스 · OKKY 칩 필터 ═════════
        print("\n[3] 긱뉴스 · OKKY 칩 필터")
        if not feed_has_new:
            print("  SKIP 피드에 아직 긱뉴스 · OKKY 글이 없음 (피드 22곳 단계 — 갤럭시북 다음 주기 반영 대기). 시트 노출은 [2]에서 확인함.")
        for sid, label in (zip(NEW_IDS, NEW_NAMES) if feed_has_new else []):
            chip = page.query_selector(f'#siteChips .chip[data-site="{sid}"]')
            if chip is None:
                check(f"{label} 칩 존재", False, "칩 없음")
                continue
            chip.scroll_into_view_if_needed()
            chip.click()
            page.wait_for_timeout(550)
            cur = page.evaluate(STATE_JS)
            cur_total = num_of(cur["total"])
            own = [i for i in cur["cardIds"] if i.startswith(sid + "-")]
            if cur_total == 0:
                print(f"  SKIP {label} 칩 — 피드에 아직 {label} 글이 없음 (갤럭시북 다음 주기 반영 대기)")
                continue
            check(f"{label} 칩 → 그 커뮤니티 카드만 ({cur['cardCount']}장 / 총 {cur_total}건) · 가로 넘침 0",
                  cur["cardCount"] == min(60, cur_total) and len(own) == cur["cardCount"] and cur["overflow"] <= 0,
                  f"cards={cur['cardCount']} own={len(own)} total={cur['total']}")
        page.click("#allChip")
        page.wait_for_timeout(400)

        # ═════════ 4) 다크 모드 간단 확인 ═════════
        print("\n[4] 다크 모드 — 24곳 칩 · 가로 넘침 0")
        ctx.close()
        ctx, page = new_page(b, 390, 844, "dark")
        page.goto(page_url, wait_until="networkidle")
        wait_ready(page)
        s = page.evaluate(STATE_JS)
        check("다크 모드 — 칩 > 0 · 카드 > 0 · 가로 넘침 0", len(s["chips"]) > 0 and s["cardCount"] > 0 and s["overflow"] <= 0,
              f"chips={len(s['chips'])} cards={s['cardCount']} overflow={s['overflow']}")
        ctx.close()
        b.close()
    if httpd:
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
