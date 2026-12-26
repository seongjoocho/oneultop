#!/usr/bin/env python3
"""오늘의탑 v4.5.9 검증 + 스크린샷 (17곳 — 블라인드 · 이토랜드 HIT 추가).

검증 항목:
  1) index.html ?v=459 (styles.css · app.js) · OG/description "17곳" · 블라인드·이토랜드 명시
  2) feed.json — meta.sites 17곳 (teamblind·etoland 포함) · 두 사이트 ok · items 존재 · NSFW 0건
  3) 390px 로드: 전체 탭 · 커뮤니티 칩 17곳 · 총건수 = 카드 수 · 가로 넘침 0
  4) 블라인드·이토랜드 카드 렌더 · '이미지 첨부글' 라벨 0건 · 화면 성인·NSFW 표시어 0건
  5) ∨ 커뮤니티 시트 — 전체 + 17곳 = 18칸 · 블라인드·이토랜드 포함
  6) 이토랜드 칩 필터 → 이토랜드 카드만 · 성인 표시어 0건
  7) 핫딜 탭 — 이토랜드 핫딜(카테고리 핫딜) 카드 포함
  8) 390px 스크린샷 → downloads/oneultop_v459_17sites_390.png (+ 시트 스크린샷)

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v459.py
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
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8820
BASE = f"http://127.0.0.1:{PORT}/index.html"

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

NSFW_RE = re.compile(r"(약후|ㅇㅎ|후방|19금|성인|그라비아|자위|섹시|G\s?컵|노출|야짤|야동|꼴(?:림|리|려|린다|리네|리겠|리지)|몸매|비키니|가슴|골반|란제리|속옷)", re.I)

SITE_IDS = [
    "fmkorea", "dogdrip", "ruliweb", "theqoo", "natepann", "ppomppu", "clien", "bobaedream",
    "instiz", "mlbpark", "inven", "82cook", "slrclub", "humoruniv", "ygosu", "teamblind", "etoland",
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
  return {
    branch: document.documentElement.dataset.feedBranch || null,
    activeTab: (q('#tabbar .tab.is-active') || {}).dataset ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortOn: [...document.querySelectorAll('#sortSeg [data-sort-opt].is-on')].map((b) => b.dataset.sortOpt),
    total: q('#totalCount') ? q('#totalCount').textContent : '',
    cardIds: cards.map((c) => c.dataset.id),
    cardCount: cards.length,
    chips: [...document.querySelectorAll('#siteChips .chip')].map((c) => c.dataset.site),
    chipCount: document.querySelectorAll('#siteChips .chip').length,
    sheetCells: [...document.querySelectorAll('#siteGrid .site-cell')].map((c) => ({ id: c.dataset.sitePick, text: c.textContent.trim() })),
    sheetOpen: q('#siteSheet') ? !q('#siteSheet').hidden : null,
    feedText: (q('#feed') || {}).innerText || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    stylesheet: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute ? document.querySelector('link[rel="stylesheet"]').getAttribute('href') : null,
    scriptSrc: (document.querySelector('script[type="module"]') || {}).getAttribute ? document.querySelector('script[type="module"]').getAttribute('src') : null,
    ogDesc: (document.querySelector('meta[property="og:description"]') || {}).content || '',
    metaDesc: (document.querySelector('meta[name="description"]') || {}).content || '',
  };
}"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    # ═════════ 0) 정적 파일: ?v=459 · OG 17곳 · feed.json ═════════
    print("\n[0] 파일 — ?v=459 · OG/description · feed.json 17곳")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    check("index.html 캐시 버스터 ?v=459 — styles.css · app.js 둘 다",
          './css/styles.css?v=459' in index_html and './js/app.js?v=459' in index_html,
          "styles ✓ app ✓" if ('styles.css?v=459' in index_html and 'app.js?v=459' in index_html) else "?v=459 누락")
    check("index.html description · og:description 에 '17곳' + 블라인드 · 이토랜드",
          all(("17곳" in s and "블라인드" in s and "이토랜드" in s and "15곳" not in s) for s in re.findall(r'<meta[^>]*(?:name="description"|property="og:description"|name="twitter:description")[^>]*content="([^"]*)"', index_html)),
          f"desc {len(index_html)}B")
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    site_ids = [s["id"] for s in feed["meta"]["sites"]]
    check("feed.json meta.sites = 17곳 (teamblind · etoland 포함, 순서 일치)",
          site_ids == SITE_IDS, f"{len(site_ids)}곳: {site_ids[-3:]}")
    st = feed["meta"]["status"]
    check("teamblind · etoland status ok=true · items 존재",
          bool(st.get("teamblind", {}).get("ok")) and bool(st.get("etoland", {}).get("ok"))
          and st.get("teamblind", {}).get("count") == len([i for i in feed["items"] if i["site"] == "teamblind"])
          and st.get("etoland", {}).get("count") == len([i for i in feed["items"] if i["site"] == "etoland"]),
          f"teamblind {st.get('teamblind', {}).get('count')}건 · etoland {st.get('etoland', {}).get('count')}건")
    tb_items = [i for i in feed["items"] if i["site"] == "teamblind"]
    et_items = [i for i in feed["items"] if i["site"] == "etoland"]
    nsfw_hits = [i["title"] for i in tb_items + et_items if NSFW_RE.search(f"{i['title']} {i.get('category') or ''}")]
    check("feed.json 블라인드·이토랜드 제목·태그에 성인·NSFW 표시어 0건 (App Store 1.2)",
          len(nsfw_hits) == 0, f"hits={nsfw_hits[:3]}")
    check("feed.json 블라인드·이토랜드 제목에 '이미지 첨부글' 라벨 0건 · 전부 https URL",
          all("이미지 첨부글" not in i["title"] for i in tb_items + et_items)
          and all(i["url"].startswith("https://") for i in tb_items + et_items),
          f"tb {len(tb_items)} · et {len(et_items)}")
    check("이토랜드 핫딜 게시판 글은 category '핫딜' (앱 핫딜 탭 분류 규칙과 일치)",
          sum(1 for i in et_items if i.get("category") == "핫딜") >= 1 and all(i.get("hotdeal") is None for i in et_items),
          f"핫딜 {sum(1 for i in et_items if i.get('category') == '핫딜')}건")

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390px 전체 탭 ═════════
        print("\n[1] 모바일 390px — 전체 탭 · 17곳 칩")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?v=459", wait_until="networkidle")
        wait_ready(page)
        s = page.evaluate(STATE_JS)
        check("로컬 피드 로드(data-feed-branch=local) · 전체 탭 · 인기순",
              s["branch"] == "local" and s["activeTab"] == "all" and s["sortOn"] == ["popular"],
              f"branch={s['branch']} tab={s['activeTab']} sort={s['sortOn']}")
        check("커뮤니티 칩 17곳 전부 표시 (블라인드 · 이토랜드 포함, 순서 일치)",
              s["chips"] == SITE_IDS, f"chips={s['chipCount']} last={s['chips'][-3:]}")
        check("총건수 = 화면 카드 수 · 카드 안에 블라인드·이토랜드 존재",
              s["total"] == f"{s['cardCount']}건"
              and any(i.startswith("teamblind-") for i in s["cardIds"])
              and any(i.startswith("etoland-") for i in s["cardIds"]),
              f"total={s['total']} cards={s['cardCount']} tb={sum(1 for i in s['cardIds'] if i.startswith('teamblind-'))} et={sum(1 for i in s['cardIds'] if i.startswith('etoland-'))}")
        check("가로 넘침 0 · 화면에 성인·NSFW 표시어 0건 · '이미지 첨부글' 0건",
              s["overflow"] <= 0 and not NSFW_RE.search(s["feedText"]) and "이미지 첨부글" not in s["feedText"],
              f"overflow={s['overflow']} nsfw_hit={bool(NSFW_RE.search(s['feedText']))}")
        check("로드된 CSS·JS 가 ?v=459",
              (s["stylesheet"] or "").endswith("?v=459") and (s["scriptSrc"] or "").endswith("?v=459"),
              f"{s['stylesheet']} · {s['scriptSrc']}")
        check("OG description 17곳 (메타 그대로)",
              "17곳" in s["ogDesc"] and "17곳" in s["metaDesc"], s["ogDesc"][-30:])
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v459_17sites_390.png"))
        print("  → downloads/oneultop_v459_17sites_390.png")

        # ═════════ 2) ∨ 커뮤니티 시트 ═════════
        print("\n[2] ∨ 커뮤니티 시트 — 전체 + 17곳")
        page.click("#siteSheetBtn")
        page.wait_for_timeout(450)
        s = page.evaluate(STATE_JS)
        cells = s["sheetCells"]
        cell_ids = [c["id"] for c in cells]
        cell_names = [c["text"] for c in cells]
        check("시트 열림 · 칸 = 전체 + 17곳 = 18 · 블라인드·이토랜드 포함",
              s["sheetOpen"] is True and len(cells) == 18 and cell_ids[0] == "all"
              and cell_ids[1:] == SITE_IDS and "블라인드" in cell_names and "이토랜드" in cell_names,
              f"cells={len(cells)} names={cell_names[-3:]}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v459_sheet_390.png"))
        page.click("#siteSheetClose")
        page.wait_for_timeout(350)

        # ═════════ 3) 이토랜드 칩 필터 ═════════
        print("\n[3] 이토랜드 칩 필터")
        page.click('#siteChips .chip[data-site="etoland"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        et_cards = [i for i in s["cardIds"] if i.startswith("etoland-")]
        check("이토랜드 칩 → 이토랜드 카드만 · 카드 > 0 · 성인 표시어 0건 · 총건수 = 카드 수",
              len(s["cardIds"]) > 0 and len(et_cards) == len(s["cardIds"])
              and s["total"] == f"{s['cardCount']}건" and not NSFW_RE.search(s["feedText"]),
              f"cards={s['cardCount']} total={s['total']}")
        page.click('#allChip')
        page.wait_for_timeout(500)

        # ═════════ 4) 핫딜 탭 — 이토랜드 핫딜 포함 ═════════
        print("\n[4] 핫딜 탭 — 이토랜드 핫딜 포함")
        page.click('#tabbar .tab[data-tab="hotdeal"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        et_hot = [i for i in s["cardIds"] if i.startswith("etoland-")]
        check("핫딜 탭에 이토랜드 핫딜 카드 포함 · 성인 표시어 0건 · 총건수 = 카드 수",
              s["activeTab"] == "hotdeal" and len(et_hot) >= 1 and not NSFW_RE.search(s["feedText"])
              and s["total"] == f"{s['cardCount']}건",
              f"hotdeal cards={s['cardCount']} et_hot={len(et_hot)} total={s['total']}")
        ctx.close()

        # ═════════ 5) 블라인드 칩 필터 (다크) ═════════
        print("\n[5] 블라인드 칩 필터 (다크 모드)")
        ctx, page = new_page(b, 390, 844, "dark", True, 1)
        page.goto(BASE + "?v=459", wait_until="networkidle")
        wait_ready(page)
        page.click('#siteChips .chip[data-site="teamblind"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        tb_cards = [i for i in s["cardIds"] if i.startswith("teamblind-")]
        check("블라인드 칩 → 블라인드 카드만 · 카드 > 0 · 성인 표시어 0건 · 총건수 = 카드 수",
              len(s["cardIds"]) > 0 and len(tb_cards) == len(s["cardIds"])
              and s["total"] == f"{s['cardCount']}건" and not NSFW_RE.search(s["feedText"]),
              f"cards={s['cardCount']} total={s['total']} overflow={s['overflow']}")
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
