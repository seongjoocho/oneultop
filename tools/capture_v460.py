#!/usr/bin/env python3
"""오늘의탑 v4.6.0 검증 + 스크린샷 (22곳 — 쿨엔조이 · 다모앙 · 어미새 · 퀘이사존 · 오늘의유머 추가).

검증 항목:
  1) index.html ?v=460 (styles.css · app.js) · OG/description "22곳" · 신규 5곳 명시
  2) feed.json — meta.sites 22곳 (신규 5곳 포함) · 신규 5곳 ok · items 존재 · NSFW 0건
     · 쿨엔조이/퀘이사존은 hotdeal:true (핫딜 소스)
  3) 390px 로드: 전체 탭 · 커뮤니티 칩 22곳 · 총건수 = 카드 수 · 가로 넘침 0
  4) 신규 5곳 카드 렌더 · 화면 성인·NSFW 표시어 0건
  5) ∨ 커뮤니티 시트 — 전체 + 22곳 = 23칸 · 신규 5곳 포함
  6) 오늘의유머 칩 필터 → 오늘의유머 카드만 · 성인 표시어 0건
  7) 핫딜 탭 — 쿨엔조이 · 퀘이사존(전용 핫딜 소스) 카드 포함
  8) 390px 스크린샷 → downloads/oneultop_v460_22sites_390.png (+ 시트 · 핫딜 스크린샷)

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v460.py
      (기본 ROOT 는 ../app · ONEULTOP_APP_ROOT 환경변수로 다른 정적 폴더 지정 가능)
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
ROOT = os.environ.get("ONEULTOP_APP_ROOT") or os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8821
BASE = f"http://127.0.0.1:{PORT}/index.html"

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

NSFW_RE = re.compile(r"(약후|ㅇㅎ|후방|19금|성인|그라비아|자위|섹시|G\s?컵|노출|야짤|야동|꼴(?:림|리|려|린다|리네|리겠|리지)|몸매|비키니|가슴|골반|란제리|속옷)", re.I)

SITE_IDS = [
    "fmkorea", "dogdrip", "ruliweb", "theqoo", "natepann", "ppomppu", "clien", "bobaedream",
    "instiz", "mlbpark", "inven", "82cook", "slrclub", "humoruniv", "ygosu", "teamblind", "etoland",
    "coolenjoy", "damoang", "eomisae", "quasarzone", "todayhumor",
]
NEW_SITES = ["coolenjoy", "damoang", "eomisae", "quasarzone", "todayhumor"]
NEW_NAMES = ["쿨엔조이", "다모앙", "어미새", "퀘이사존", "오늘의유머"]
HOTDEAL_NEW = ["coolenjoy", "quasarzone"]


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
    print(f"ROOT = {ROOT}")

    # ═════════ 0) 정적 파일: ?v=460 · OG 22곳 · feed.json ═════════
    print("\n[0] 파일 — ?v=460 · OG/description · feed.json 22곳")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    check("index.html 캐시 버스터 ?v=460 — styles.css · app.js 둘 다",
          './css/styles.css?v=460' in index_html and './js/app.js?v=460' in index_html,
          "styles ✓ app ✓" if ('styles.css?v=460' in index_html and 'app.js?v=460' in index_html) else "?v=460 누락")
    check("index.html description · og:description · twitter:description 에 '22곳' + 신규 5곳 이름",
          all(("22곳" in s and "17곳" not in s and all(n in s for n in NEW_NAMES))
              for s in re.findall(r'<meta[^>]*(?:name="description"|property="og:description"|name="twitter:description")[^>]*content="([^"]*)"', index_html)),
          f"desc {len(index_html)}B")
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    site_ids = [s["id"] for s in feed["meta"]["sites"]]
    check("feed.json meta.sites = 22곳 (신규 5곳 포함, 순서 일치)",
          site_ids == SITE_IDS, f"{len(site_ids)}곳: {site_ids[-5:]}")
    st = feed["meta"]["status"]
    new_status_ok = all(
        st.get(sid, {}).get("ok") is True
        and st.get(sid, {}).get("count", 0) >= len([i for i in feed["items"] if i["site"] == sid]) > 0
        for sid in NEW_SITES
    )
    check("신규 5곳 status ok=true · count ≥ items 수 (교차 중복 병합으로 빠진 항목 반영) · items 존재",
          new_status_ok, " · ".join(f"{sid} {st.get(sid, {}).get('count')}/{len([i for i in feed['items'] if i['site'] == sid])}" for sid in NEW_SITES))
    new_items = [i for i in feed["items"] if i["site"] in NEW_SITES]
    nsfw_hits = [i["title"] for i in new_items if NSFW_RE.search(f"{i['title']} {i.get('category') or ''}")]
    check("feed.json 신규 5곳 제목·태그에 성인·NSFW 표시어 0건 (App Store 1.2)",
          len(nsfw_hits) == 0, f"hits={nsfw_hits[:3]}")
    check("신규 5곳 제목 전부 https URL · id 접두사 일치 · 중복 id 0",
          all(i["url"].startswith("https://") and i["id"].startswith(i["site"] + "-") for i in new_items)
          and len(set(i["id"] for i in feed["items"])) == len(feed["items"]),
          f"new items {len(new_items)}")
    check("쿨엔조이 · 퀘이사존은 hotdeal:true (전용 핫딜 소스) · 나머지 3곳은 hotdeal 아님",
          all(i.get("hotdeal") is True for i in new_items if i["site"] in HOTDEAL_NEW)
          and all(i.get("hotdeal") is None for i in new_items if i["site"] not in HOTDEAL_NEW),
          " · ".join(f"{sid} hot={sum(1 for i in new_items if i['site'] == sid and i.get('hotdeal'))}" for sid in HOTDEAL_NEW))

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390px 전체 탭 ═════════
        print("\n[1] 모바일 390px — 전체 탭 · 22곳 칩")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?v=460", wait_until="networkidle")
        wait_ready(page)
        s = page.evaluate(STATE_JS)
        check("로컬 피드 로드(data-feed-branch=local) · 전체 탭 · 인기순",
              s["branch"] == "local" and s["activeTab"] == "all" and s["sortOn"] == ["popular"],
              f"branch={s['branch']} tab={s['activeTab']} sort={s['sortOn']}")
        check("커뮤니티 칩 22곳 전부 표시 (신규 5곳 포함, 순서 일치)",
              s["chips"] == SITE_IDS, f"chips={s['chipCount']} last={s['chips'][-5:]}")
        new_card_counts = {sid: sum(1 for i in s["cardIds"] if i.startswith(sid + "-")) for sid in NEW_SITES}
        check("총건수 = 화면 카드 수 · 카드 안에 신규 5곳 존재",
              s["total"] == f"{s['cardCount']}건" and all(v > 0 for v in new_card_counts.values()),
              f"total={s['total']} cards={s['cardCount']} new={new_card_counts}")
        check("가로 넘침 0 · 화면에 성인·NSFW 표시어 0건",
              s["overflow"] <= 0 and not NSFW_RE.search(s["feedText"]),
              f"overflow={s['overflow']} nsfw_hit={bool(NSFW_RE.search(s['feedText']))}")
        check("로드된 CSS·JS 가 ?v=460",
              (s["stylesheet"] or "").endswith("?v=460") and (s["scriptSrc"] or "").endswith("?v=460"),
              f"{s['stylesheet']} · {s['scriptSrc']}")
        check("OG description 22곳 (메타 그대로)",
              "22곳" in s["ogDesc"] and "22곳" in s["metaDesc"], s["ogDesc"][-30:])
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v460_22sites_390.png"))
        print("  → downloads/oneultop_v460_22sites_390.png")

        # ═════════ 2) ∨ 커뮤니티 시트 ═════════
        print("\n[2] ∨ 커뮤니티 시트 — 전체 + 22곳")
        page.click("#siteSheetBtn")
        page.wait_for_timeout(450)
        s = page.evaluate(STATE_JS)
        cells = s["sheetCells"]
        cell_ids = [c["id"] for c in cells]
        cell_names = [c["text"] for c in cells]
        check("시트 열림 · 칸 = 전체 + 22곳 = 23 · 신규 5곳 이름 포함",
              s["sheetOpen"] is True and len(cells) == 23 and cell_ids[0] == "all"
              and cell_ids[1:] == SITE_IDS and all(n in cell_names for n in NEW_NAMES),
              f"cells={len(cells)} names={cell_names[-5:]}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v460_sheet_390.png"))
        page.click("#siteSheetClose")
        page.wait_for_timeout(350)

        # ═════════ 3) 오늘의유머 칩 필터 ═════════
        print("\n[3] 오늘의유머 칩 필터")
        page.click('#siteChips .chip[data-site="todayhumor"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        th_cards = [i for i in s["cardIds"] if i.startswith("todayhumor-")]
        check("오늘의유머 칩 → 오늘의유머 카드만 · 카드 > 0 · 성인 표시어 0건 · 총건수 = 카드 수",
              len(s["cardIds"]) > 0 and len(th_cards) == len(s["cardIds"])
              and s["total"] == f"{s['cardCount']}건" and not NSFW_RE.search(s["feedText"]),
              f"cards={s['cardCount']} total={s['total']}")
        page.click('#allChip')
        page.wait_for_timeout(500)

        # ═════════ 4) 핫딜 탭 — 쿨엔조이 · 퀘이사존 포함 ═════════
        print("\n[4] 핫딜 탭 — 쿨엔조이 · 퀘이사존 포함")
        page.click('#tabbar .tab[data-tab="hotdeal"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        ce_hot = [i for i in s["cardIds"] if i.startswith("coolenjoy-")]
        qz_hot = [i for i in s["cardIds"] if i.startswith("quasarzone-")]
        check("핫딜 탭에 쿨엔조이·퀘이사존 카드 포함 · 성인 표시어 0건 · 총건수 = 카드 수",
              s["activeTab"] == "hotdeal" and len(ce_hot) >= 1 and len(qz_hot) >= 1
              and not NSFW_RE.search(s["feedText"]) and s["total"] == f"{s['cardCount']}건",
              f"hotdeal cards={s['cardCount']} coolenjoy={len(ce_hot)} quasarzone={len(qz_hot)} total={s['total']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v460_hotdeal_390.png"))
        print("  → downloads/oneultop_v460_hotdeal_390.png")
        ctx.close()

        # ═════════ 5) 어미새 칩 필터 (다크) ═════════
        print("\n[5] 어미새 칩 필터 (다크 모드)")
        ctx, page = new_page(b, 390, 844, "dark", True, 1)
        page.goto(BASE + "?v=460", wait_until="networkidle")
        wait_ready(page)
        page.click('#siteChips .chip[data-site="eomisae"]')
        page.wait_for_timeout(600)
        s = page.evaluate(STATE_JS)
        em_cards = [i for i in s["cardIds"] if i.startswith("eomisae-")]
        check("어미새 칩 → 어미새 카드만 · 카드 > 0 · 성인 표시어 0건 · 총건수 = 카드 수",
              len(s["cardIds"]) > 0 and len(em_cards) == len(s["cardIds"])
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
