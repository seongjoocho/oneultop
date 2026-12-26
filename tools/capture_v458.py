#!/usr/bin/env python3
"""오늘의탑 v4.5.8 검증 + 스크린샷 (교차 프로모 필 · OG 메타 · 딥링크 ?tab=·?sort=).

검증 항목:
  1) OpenGraph · Twitter 카드 메타 12개 (og:image·og:url 절대 HTTPS · 로컬 icon-512.png 200 · 512×512)
  2) 교차 프로모 필(🛍️ 오늘의쇼핑 22곳 특가 →) — 390px에서 보임 · 부제 숨김 · 링크/속성/위치 · 가로 넘침 0
  3) 네이티브 앱(html.ot-app)에서는 CSS로 숨김
  4) 데스크톱 1280px — 부제 보임 · 브랜드 줄과 왼쪽 정렬 · 가로 넘침 0
  5) 딥링크 ?tab= · ?sort= · #tab=·#sort= (초기 로드 · 수동 클릭과 같은 결과 · 잘못된 값 폴백 · ?onboarding=1 유지 · ?tab=saved 무시 · lastView 보다 우선 · 저장 설정 미덮어쓰기)
  6) 콘솔·페이지 에러 0

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v458.py
출력: downloads/oneultop_v458_cross_390.png · oneultop_v458_cross_1280.png · oneultop_v458_deeplink_390.png
"""
import functools
import http.server
import json
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8819
BASE = f"http://127.0.0.1:{PORT}/index.html"

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"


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


def new_page(browser, w, h, scheme="light", mobile=False, scale=1, init_js=INIT_JS):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, color_scheme=scheme, locale="ko-KR", is_mobile=mobile, has_touch=mobile)

    def _route(route):
        req = route.request
        if req.resource_type == "document" and not req.url.startswith(f"http://127.0.0.1:{PORT}"):
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<!doctype html><h1>external</h1>")
        else:
            route.continue_()
    ctx.route("**/*", _route)
    if init_js:
        ctx.add_init_script(init_js)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
    return ctx, page


def wait_ready(page):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=10000)
    page.wait_for_timeout(400)


STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const wrap = q('#crossWrap');
  const a = q('#crossRibbon');
  const wr = wrap ? wrap.getBoundingClientRect() : null;
  const ar = a ? a.getBoundingClientRect() : null;
  const hd = q('#header').getBoundingClientRect();
  const sub = q('.cross-ribbon-sub');
  return {
    cross: wrap ? {
      hidden: wrap.hidden, display: getComputedStyle(wrap).display, inHeader: !!wrap.closest('.header'),
      wrapLeft: Math.round(wr.left), wrapRight: Math.round(wr.right), aLeft: Math.round(ar.left), aW: Math.round(ar.width), aH: Math.round(ar.height),
      aTop: Math.round(ar.top), headerBottom: Math.round(hd.bottom),
      href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
      text: a.textContent.replace(/\\s+/g, ' ').trim(), subShown: sub ? getComputedStyle(sub).display !== 'none' : null,
    } : null,
    activeTab: (q('#tabbar .tab.is-active') || {}).dataset ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortOn: [...document.querySelectorAll('#sortSeg [data-sort-opt].is-on')].map((b) => b.dataset.sortOpt),
    total: q('#totalCount') ? q('#totalCount').textContent : '',
    cardIds: [...document.querySelectorAll('.feed > .card')].map((c) => c.dataset.id),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    scrollY: Math.round(window.scrollY || 0),
    onboardingOpen: q('#onboarding') ? !q('#onboarding').hidden : null,
    savedToolsHidden: q('#savedTools') ? q('#savedTools').hidden : null,
    brandLeft: Math.round(q('.brand').getBoundingClientRect().left),
    appLeft: Math.round(q('.app').getBoundingClientRect().left),
  };
}"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    httpd = serve()

    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) OG · Twitter 메타 ═════════
        print("\n[1] OpenGraph · Twitter 카드 메타")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?v=458", wait_until="networkidle")
        wait_ready(page)
        meta = page.evaluate("""() => {
          const out = {};
          for (const m of document.querySelectorAll('meta[property], meta[name]')) {
            const k = m.getAttribute('property') || m.getAttribute('name');
            if (/^(og:|twitter:)/.test(k)) out[k] = m.getAttribute('content');
          }
          out.__title = document.title;
          return out;
        }""")
        need = ["og:type", "og:title", "og:description", "og:url", "og:image", "og:image:width", "og:image:height", "og:image:alt", "twitter:card", "twitter:title", "twitter:description", "twitter:image"]
        missing = [k for k in need if not meta.get(k)]
        check("OG·Twitter 메타 12개 모두 존재", not missing, f"missing={missing}")
        check("og:image·og:url·twitter:image 절대 HTTPS + 배포 도메인",
              meta.get("og:image") == "https://oneultop.vercel.app/icons/icon-512.png"
              and meta.get("twitter:image") == meta.get("og:image")
              and meta.get("og:url") == "https://oneultop.vercel.app/"
              and meta.get("og:title") == meta.get("__title") and meta.get("og:title") == meta.get("twitter:title")
              and meta.get("og:description") == meta.get("twitter:description")
              and 40 <= len(meta.get("og:description", "")) <= 220,
              f"{meta.get('og:title')} / desc {len(meta.get('og:description',''))}자 / card={meta.get('twitter:card')}")
        r = page.request.get(f"http://127.0.0.1:{PORT}/icons/icon-512.png")
        body = r.body()
        check("og:image 경로(/icons/icon-512.png) 200 · image/png · 512×512", r.status == 200 and r.headers.get("content-type", "").startswith("image/png") and body[:8] == b"\x89PNG\r\n\x1a\n" and body[16:24] == bytes([0, 0, 2, 0, 0, 0, 2, 0]),
              f"status={r.status} type={r.headers.get('content-type')} bytes={len(body)}")

        # ═════════ 2) 390px 교차 프로모 필 ═════════
        print("\n[2] 모바일 390px — 교차 프로모 필")
        s = page.evaluate(STATE_JS)
        c = s["cross"]
        check("필 존재 · https://oneulshopping-app.vercel.app/?utm_source=oneultop&utm_medium=cross_ribbon · target=_blank · rel=noopener",
              c and c["href"] == "https://oneulshopping-app.vercel.app/?utm_source=oneultop&utm_medium=cross_ribbon" and c["target"] == "_blank" and "noopener" in (c["rel"] or ""),
              f"{c['href'] if c else None}")
        check("390: 필 보임(부제 숨김) · 헤더 밖(스크롤과 함께 올라감) · 헤더 아래 · 높이 34px · 화면 안 · 가로 넘침 0",
              c and not c["hidden"] and c["display"] == "flex" and not c["inHeader"] and c["subShown"] is False
              and c["aTop"] >= c["headerBottom"] - 1 and 30 <= c["aH"] <= 36 and c["aLeft"] >= 0 and c["wrapRight"] <= 390 and s["overflow"] <= 0,
              f"text='{c['text']}' a={c['aW']}x{c['aH']} top={c['aTop']} hdBot={c['headerBottom']} over={s['overflow']}")
        check("390: 필 문구에 🛍️ 오늘의쇼핑 22곳 특가 → 포함", c and "오늘의쇼핑 22곳 특가" in c["text"] and "🛍️" in c["text"] and "→" in c["text"], c["text"] if c else "")
        check("390: 첫 로드 기본 탭 전체 · 인기순 · 카드 표시 · 총건수 = 카드 수",
              s["activeTab"] == "all" and s["sortOn"] == ["popular"] and len(s["cardIds"]) > 0 and s["total"] == f"{len(s['cardIds'])}건",
              f"tab={s['activeTab']} sort={s['sortOn']} total={s['total']} cards={len(s['cardIds'])}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v458_cross_390.png"))

        # ═════════ 3) 네이티브 앱(ot-app) 숨김 ═════════
        print("\n[3] 네이티브 앱(html.ot-app) 숨김")
        page.evaluate("() => document.documentElement.classList.add('ot-app')")
        ot_disp = page.evaluate("() => getComputedStyle(document.querySelector('#crossWrap')).display")
        page.evaluate("() => document.documentElement.classList.remove('ot-app')")
        ot_disp2 = page.evaluate("() => getComputedStyle(document.querySelector('#crossWrap')).display")
        check("html.ot-app 이면 display none · 해제하면 flex", ot_disp == "none" and ot_disp2 == "flex", f"{ot_disp} → {ot_disp2}")
        ctx.close()

        # ═════════ 4) 데스크톱 1280px ═════════
        print("\n[4] 데스크톱 1280px")
        ctx, page = new_page(b, 1280, 900, "light", False, 1)
        page.goto(BASE + "?v=458", wait_until="networkidle")
        wait_ready(page)
        s = page.evaluate(STATE_JS)
        c = s["cross"]
        check("1280: 필 보임 · 부제 보임 · 브랜드 줄과 왼쪽 정렬 · 가로 넘침 0",
              c and not c["hidden"] and c["subShown"] is True and abs(c["aLeft"] - s["brandLeft"]) <= 1 and s["overflow"] <= 0,
              f"aLeft={c['aLeft']} brandLeft={s['brandLeft']} appLeft={s['appLeft']} aW={c['aW']} over={s['overflow']} text='{c['text']}'")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v458_cross_1280.png"))
        ctx.close()

        # ═════════ 5) 딥링크 ?tab= · ?sort= · #tab= ═════════
        print("\n[5] 딥링크 — ?tab= · ?sort= · #tab=")
        # 수동 클릭 기준값 (링크와 같은 결과인지 비교)
        ctx, page = new_page(b, 390, 844, "light", True, 1)
        page.goto(BASE, wait_until="networkidle")
        wait_ready(page)
        page.click('#tabbar .tab[data-tab="hotdeal"]')
        page.wait_for_timeout(450)
        manual_hotdeal = page.evaluate(STATE_JS)
        page.click('#tabbar .tab[data-tab="humor"]')
        page.wait_for_timeout(450)
        page.click('#sortSeg [data-sort-opt="latest"]')
        page.wait_for_timeout(550)
        manual_humor_latest = page.evaluate(STATE_JS)
        ctx.close()

        def dl(q, expect_fn, name):
            ctx2, pg = new_page(b, 390, 844, "light", True, 1)
            pg.goto(BASE + q, wait_until="networkidle")
            wait_ready(pg)
            st = pg.evaluate(STATE_JS)
            ok, detail = expect_fn(st)
            check(name, ok, detail)
            ctx2.close()
            return st

        st_hd = dl("?tab=hotdeal",
                   lambda st: (st["activeTab"] == "hotdeal" and st["sortOn"] == ["popular"] and st["cardIds"] == manual_hotdeal["cardIds"] and st["total"] == manual_hotdeal["total"] and len(st["cardIds"]) > 0,
                               f"tab={st['activeTab']} total={st['total']} cards={len(st['cardIds'])} manual={manual_hotdeal['total']}"),
                   "?tab=hotdeal → 핫딜 탭 · 수동으로 핫딜 탭 클릭한 목록과 완전히 동일")
        dl("?tab=humor&sort=latest",
           lambda st: (st["activeTab"] == "humor" and st["sortOn"] == ["latest"] and st["cardIds"] == manual_humor_latest["cardIds"] and len(st["cardIds"]) > 0,
                       f"tab={st['activeTab']} sort={st['sortOn']} total={st['total']} cards={len(st['cardIds'])}"),
           "?tab=humor&sort=latest → 웃긴글 탭 + 최신순 · 수동 클릭 결과와 동일")
        dl("#tab=humor&sort=rising",
           lambda st: (st["activeTab"] == "humor" and st["sortOn"] == ["rising"] and len(st["cardIds"]) > 0 and st["total"] == f"{len(st['cardIds'])}건",
                       f"tab={st['activeTab']} sort={st['sortOn']} total={st['total']} cards={len(st['cardIds'])}"),
           "#tab=humor&sort=rising(해시) → 웃글 탭 + 급상승")
        dl("?tab=nope&sort=weird",
           lambda st: (st["activeTab"] == "all" and st["sortOn"] == ["popular"] and len(st["cardIds"]) > 0,
                       f"tab={st['activeTab']} sort={st['sortOn']} total={st['total']}"),
           "?tab=nope&sort=weird(잘못된 값) → 전체 · 인기순으로 안전 폴백")
        dl("?tab=saved",
           lambda st: (st["activeTab"] == "all" and st["savedToolsHidden"] is True,
                       f"tab={st['activeTab']} savedToolsHidden={st['savedToolsHidden']}"),
           "?tab=saved(허용 목록 밖) → 무시하고 전체 탭")
        dl("?onboarding=1",
           lambda st: (st["onboardingOpen"] is True and st["activeTab"] == "all",
                       f"onboardingOpen={st['onboardingOpen']} tab={st['activeTab']}"),
           "?onboarding=1(기존 설정 시트 테스트) → 그대로 온보딩 시트 열림")

        # 링크로 연 핫딜(최신순) 화면 스크린샷
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?tab=hotdeal&sort=latest", wait_until="networkidle")
        wait_ready(page)
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v458_deeplink_390.png"))
        ctx.close()

        # lastView(마지막 본 탭·정렬·스크롤)보다 링크가 우선 · 저장 설정은 덮어쓰지 않음
        lv = json.dumps({"tab": "humor", "sort": "latest", "scrollY": 500})
        seed = (f"try {{ localStorage.setItem('oneultop.lastView.v1', JSON.stringify({lv})); "
                f"localStorage.setItem('oneultop.sort.v1', JSON.stringify('latest')); }} catch (e) {{}}")
        ctx2, pg = new_page(b, 390, 844, "light", True, 1, init_js=INIT_JS + "\n" + seed)
        pg.goto(BASE, wait_until="networkidle")
        wait_ready(pg)
        st0 = pg.evaluate(STATE_JS)
        check("기준: 저장된 마지막 보기(웃긴글·최신순·스크롤 500) 복원",
              st0["activeTab"] == "humor" and st0["sortOn"] == ["latest"] and st0["scrollY"] >= 400,
              f"tab={st0['activeTab']} sort={st0['sortOn']} scrollY={st0['scrollY']}")
        pg.goto(BASE + "?tab=hotdeal", wait_until="networkidle")
        wait_ready(pg)
        st1 = pg.evaluate(STATE_JS)
        check("lastView(웃긴글·스크롤 500) 있음 + ?tab=hotdeal → 링크 우선(핫딜) · 맨 위부터",
              st1["activeTab"] == "hotdeal" and st1["scrollY"] < 60,
              f"tab={st1['activeTab']} scrollY={st1['scrollY']}")
        pg.goto(BASE + "?sort=rising", wait_until="networkidle")
        wait_ready(pg)
        st2 = pg.evaluate(STATE_JS)
        check("lastView(웃긴글) + ?sort=rising(탭 없음) → 마지막 탭 유지(웃긴글) · 링크 정렬(급상승) 적용",
              st2["activeTab"] == "humor" and st2["sortOn"] == ["rising"],
              f"tab={st2['activeTab']} sort={st2['sortOn']}")
        pg.goto(BASE + "?tab=hotdeal&sort=latest", wait_until="networkidle")
        wait_ready(pg)
        saved_lv = pg.evaluate("() => localStorage.getItem('oneultop.lastView.v1')")
        saved_sort = pg.evaluate("() => localStorage.getItem('oneultop.sort.v1')")
        check("링크 적용은 저장 설정을 덮어쓰지 않음 (lastView=웃긴글·최신순 그대로 · sort.latest 그대로)",
              json.loads(saved_lv)["tab"] == "humor" and json.loads(saved_lv)["sort"] == "latest" and json.loads(saved_sort) == "latest",
              f"lastView={saved_lv} sort={saved_sort}")
        ctx2.close()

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
