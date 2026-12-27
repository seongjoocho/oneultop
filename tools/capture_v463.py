#!/usr/bin/env python3
"""오늘의탑 v4.6.3 검증 + 스크린샷 — QA 3건 공통 패치.

검증 항목:
  0) 파일: index.html ?v=463 (styles.css·app.js) · mobile/ 준비본(1.1.0/build 2·www 동기화·방향 고정 해제) · native.js data-theme 감시
  1) 390px 라이트: 글 카드 > 0 · 가로 넘침 0 · 하단 독 화면 안(터치 ≥48px) · 라벨 clamp · colorScheme=light
  2) 390px OS 라이트 + 앱 다크: data-theme=dark · color-scheme=dark · 배경 다크 · 설정에서 라이트로 되돌리면 즉시 반영
  3) 780px(폴드 펼침): .app 640 확장 · 독 480 중앙 · 시트 최대 640 · 가로 넘침 0 → oneultop_v463_wide_780.png
  4) 1120px(태블릿): .app 760 중앙 확장 · 가로 넘침 0 → oneultop_v463_wide_1120.png
  5) 200% 큰 글자(루트 font-size 32px): html.font-x2 · 라벨 시각적 숨김(아이콘만) · aria-label 유지 · 독이 화면 안에 정상 노출 → oneultop_v463_font2x_390.png
  6) 1.5배 글자(라벨 15.75px): 라벨 유지 · 독 높이 auto · 화면 안 · 넘침 0
  - pageerror 0 · console error 0

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v463.py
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
MOBILE = os.path.abspath(os.path.join(HERE, "..", "mobile"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8822
BASE = f"http://127.0.0.1:{PORT}/index.html?v=463"

INIT_JS = "try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}"

PAGE_ERRORS = []
CONSOLE_ERRORS = []
RESULTS = []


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
    # 첫 실행 온보딩 시트가 열려 있으면 닫는다
    page.evaluate("() => { const onb = document.getElementById('onboarding'); if (onb && !onb.hidden) { const b = document.querySelector('#onbSkip') || document.querySelector('#onbClose'); if (b) b.click(); } }")
    page.wait_for_timeout(500)


DOCK_JS = """() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { w: b.width, h: b.height, top: b.top, bottom: b.bottom, left: b.left, right: b.right, cx: b.left + b.width / 2 }; };
  const tabs = [...document.querySelectorAll('#tabbar .tab')];
  const labels = [...document.querySelectorAll('#tabbar .tab-label')];
  const ico = document.querySelector('#tabbar .tab-ico');
  const svg = document.querySelector('#tabbar .tab:not(.is-active) .tab-ico svg');
  const app = document.querySelector('#app');
  return {
    innerW: window.innerWidth, innerH: window.innerHeight,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    dock: r(document.querySelector('#dock')), tabbar: r(document.querySelector('#tabbar')),
    tabs: tabs.map((t) => ({ h: t.getBoundingClientRect().height, w: t.getBoundingClientRect().width, aria: t.getAttribute('aria-label'), text: t.textContent.trim() })),
    labels: labels.map((l) => { const b = l.getBoundingClientRect(); const cs = getComputedStyle(l); return { w: b.width, h: b.height, fs: cs.fontSize, ws: cs.whiteSpace, to: cs.textOverflow, ov: cs.overflow }; }),
    ico: r(ico), svg: r(svg),
    fontSizeX2: document.documentElement.classList.contains('font-x2'),
    theme: document.documentElement.dataset.theme,
    colorScheme: document.documentElement.style.colorScheme || getComputedStyle(document.documentElement).colorScheme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    appBg: getComputedStyle(app).backgroundColor,
    app: r(app),
    css: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute('href'),
    js: (document.querySelector('script[type="module"]') || {}).getAttribute('src'),
    cards: document.querySelectorAll('.feed > .card').length,
    total: (document.querySelector('#totalCount') || {}).textContent || '',
  };
}"""


def dock_ok(d, expect_theme=None):
    if not d or not d["dock"]:
        return False, "dock 없음"
    dock = d["dock"]
    ok = (dock["top"] >= 0 and dock["bottom"] <= d["innerH"] and dock["left"] >= 0 and dock["right"] <= d["innerW"]
          and all(t["h"] >= 48 and t["w"] > 0 for t in d["tabs"]) and len(d["tabs"]) == 4 and abs(dock["cx"] - d["innerW"] / 2) <= 2)
    if expect_theme:
        ok = ok and d["theme"] == expect_theme
    return ok, f"dock y={dock['top']:.0f}~{dock['bottom']:.0f} w={dock['w']:.0f} cx={dock['cx']:.0f} / vw={d['innerW']} vh={d['innerH']} tabs={[round(t['h']) for t in d['tabs']]}"


def is_dark(color):
    """rgb()/color(srgb ...) 문자열에서 밝기 판정."""
    nums = [float(x) for x in color.replace("color(srgb", "").replace("rgb(", "").replace(")", "").replace("/", " ").replace(",", " ").split()[:3]]
    if any(n > 1 for n in nums):
        nums = [n / 255 for n in nums]
    return sum(nums) / 3 < 0.25


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    print(f"ROOT={ROOT} · feed {len(feed['items'])}건")

    # ═════════ 0) 파일 ═════════
    print("\n[0] 파일 — ?v=463 · mobile 준비본")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    app_js = open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read()
    css = open(os.path.join(ROOT, "css", "styles.css"), encoding="utf-8").read()
    check("index.html ?v=463 — styles.css · app.js 둘 다", './css/styles.css?v=463' in index_html and './js/app.js?v=463' in index_html)
    check("app.js v4.6.3 · detectFontScale · colorScheme", "오늘의탑 v4.6.3" in app_js and "function detectFontScale()" in app_js and "root.style.colorScheme = resolved" in app_js)
    check("CSS: --maxw 480→640→760 · 독 flex·min-height 56 · 라벨 clamp+ellipsis · font-x2 · 시트 640", "--maxw: 640px" in css and "--maxw: 760px" in css and "min-height: 56px" in css and "clamp(10px, 2.7vw, 12.5px)" in css and "html.font-x2 .tab-label" in css and ".sheet { max-width: 640px; }" in css)
    check("하단 탭 4개 모두 aria-label", all(f'data-tab="{t}"' in index_html and f'aria-label="{lab}"' in index_html for t, lab in [("all", "전체"), ("humor", "웃긴글"), ("hotdeal", "핫딜"), ("saved", "저장함")]))
    www_html = open(os.path.join(MOBILE, "www", "index.html"), encoding="utf-8").read()
    www_css = open(os.path.join(MOBILE, "www", "css", "styles.css"), encoding="utf-8").read()
    www_js = open(os.path.join(MOBILE, "www", "js", "app.js"), encoding="utf-8").read()
    native_www = open(os.path.join(MOBILE, "www", "native", "native.js"), encoding="utf-8").read()
    mcfg = json.load(open(os.path.join(MOBILE, "app.config.json"), encoding="utf-8"))
    manifest = open(os.path.join(MOBILE, "android", "app", "src", "main", "AndroidManifest.xml"), encoding="utf-8").read()
    check("mobile/www 최신 웹 번들 동기화 (?v=463 · font-x2)", 'styles.css?v=463' in www_html and 'app.js?v=463' in www_html and "html.font-x2 .tab-label" in www_css and "function detectFontScale" in www_js)
    check("mobile 준비본 1.1.0(build 2) · Android 방향 고정 해제", mcfg["version"] == {"name": "1.1.0", "build": 2} and 'screenOrientation' not in manifest)
    check("mobile native.js: data-theme MutationObserver · Dark/Light 분기 · rAF 재호출", "data-theme" in native_www and "DARK" in native_www and "LIGHT" in native_www and "attributeFilter" in native_www and native_www.count("setStyle") >= 2)

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 390px 라이트 ═════════
        print("\n[1] 390px 라이트")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        d = page.evaluate(DOCK_JS)
        check("피드 로드 · 카드 > 0 · 가로 넘침 0", d["cards"] > 0 and d["overflow"] <= 0, f"cards={d['cards']} overflow={d['overflow']} total={d['total']}")
        check("CSS/JS ?v=463", (d["css"] or "").endswith("?v=463") and (d["js"] or "").endswith("?v=463"), f"{d['css']} · {d['js']}")
        ok, detail = dock_ok(d, "light")
        check("하단 독 화면 안 · 탭 4개 터치 ≥48px · 중앙 정렬 · width ≤ 480", ok and d["dock"]["w"] <= 480, detail)
        check("라벨 clamp(390px → 10~12.5px) · 한 줄 ellipsis · 글자 숨김 아님", all(10 <= float(l["fs"].replace('px', '')) <= 12.5 and l["ws"] == "nowrap" and l["to"] == "ellipsis" and l["w"] > 5 for l in d["labels"]), str([l["fs"] for l in d["labels"]]))
        check("아이콘 24px 고정", bool(d["ico"] and d["svg"]) and abs(d["ico"]["w"] - 24) < 0.01 and abs(d["ico"]["h"] - 24) < 0.01 and abs(d["svg"]["w"] - 24) < 0.01 and abs(d["svg"]["h"] - 24) < 0.01, f"{d['ico']} · {d['svg']}")
        check("라이트: colorScheme=light · 배경 라이트", d["colorScheme"] == "light" and not is_dark(d["bodyBg"]), f"{d['colorScheme']} · {d['bodyBg']}")
        check("390px 기본: font-x2 아님 · .app 폭 390", d["fontSizeX2"] is False and abs(d["app"]["w"] - 390) < 1, f"font-x2={d['fontSizeX2']} app={d['app']['w']:.0f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_390_light.png"))
        ctx.close()

        # ═════════ 2) OS 라이트 + 앱 다크 ═════════
        print("\n[2] OS 라이트 + 앱 다크 (설정 시트에서 다크 선택)")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        page.click("#settingsBtn")
        page.wait_for_selector("#settingsSheet.is-open, #onboarding.is-open, .sheet-backdrop.is-open", timeout=5000)
        page.wait_for_timeout(450)
        page.click('[data-theme-opt="dark"]')
        page.wait_for_timeout(300)
        d = page.evaluate(DOCK_JS)
        check("앱 다크: data-theme=dark · colorScheme=dark", d["theme"] == "dark" and d["colorScheme"] == "dark", f"{d['theme']} · {d['colorScheme']}")
        check("본문·.app 배경 다크 (헤더 뒤 인셋까지 덮음)", is_dark(d["bodyBg"]) and is_dark(d["appBg"]), f"body {d['bodyBg']} · app {d['appBg']}")
        page.evaluate("() => { const c = document.querySelector('#onbClose'); if (c && !document.getElementById('onboarding').hidden) c.click(); }")
        page.wait_for_timeout(450)
        page.evaluate("() => document.querySelector('#tabbar .tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(350)
        d_feed = page.evaluate(DOCK_JS)
        check("다크 피드: 가로 넘침 0 · 독 화면 안", d_feed["overflow"] <= 0 and d_feed["dock"]["bottom"] <= 844, f"overflow={d_feed['overflow']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_390_dark.png"))
        page.click("#settingsBtn")
        page.wait_for_timeout(500)
        page.click('[data-theme-opt="light"]')
        page.wait_for_timeout(300)
        d2 = page.evaluate(DOCK_JS)
        check("설정에서 라이트로 되돌리면 colorScheme=light 즉시 반영", d2["theme"] == "light" and d2["colorScheme"] == "light", f"{d2['theme']} · {d2['colorScheme']}")
        ctx.close()

        # ═════════ 3) 780px 폴드 펼침 ═════════
        print("\n[3] 780px (폴드 펼침) — .app 640 확장 · 독 480 중앙 · 시트 640")
        ctx, page = new_page(b, 780, 900, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        d = page.evaluate(DOCK_JS)
        check("780px: .app 640 확장 · 가로 넘침 0", abs(d["app"]["w"] - 640) <= 1 and d["overflow"] <= 0, f"app w={d['app']['w']:.0f} overflow={d['overflow']}")
        check("780px: 독 480 중앙 · 화면 안", d["dock"]["w"] <= 480 and abs(d["dock"]["cx"] - 390) <= 2 and d["dock"]["bottom"] <= 900, f"w={d['dock']['w']:.0f} cx={d['dock']['cx']:.0f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_wide_780.png"))
        page.click("#siteSheetBtn")
        page.wait_for_selector("#siteSheet:not([hidden]) .sheet", timeout=5000)
        page.wait_for_timeout(450)
        sh = page.evaluate("() => { const b = document.querySelector('#siteSheet .sheet').getBoundingClientRect(); return { w: b.width, cx: b.left + b.width / 2, overflow: document.documentElement.scrollWidth - window.innerWidth }; }")
        check("780px: 시트 최대 640 중앙 · 가로 넘침 0", abs(sh["w"] - 640) <= 1 and abs(sh["cx"] - 390) <= 2 and sh["overflow"] <= 0, f"w={sh['w']:.0f} cx={sh['cx']:.0f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_wide_780_sheet.png"))
        page.evaluate("() => document.querySelector('#siteSheetClose').click()")
        page.wait_for_timeout(250)
        ctx.close()

        # ═════════ 4) 1120px 태블릿 ═════════
        print("\n[4] 1120px (태블릿) — .app 760 중앙")
        ctx, page = new_page(b, 1120, 900, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        d = page.evaluate(DOCK_JS)
        check("1120px: .app 760 중앙 · 가로 넘침 0 · 독 중앙", abs(d["app"]["w"] - 760) <= 1 and abs(d["app"]["cx"] - 560) <= 2 and d["overflow"] <= 0 and abs(d["dock"]["cx"] - 560) <= 2, f"app w={d['app']['w']:.0f} cx={d['app']['cx']:.0f} overflow={d['overflow']} dock cx={d['dock']['cx']:.0f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_wide_1120.png"))
        ctx.close()

        # ═════════ 5) 200% 큰 글자 (루트 font-size 32px) ═════════
        print("\n[5] 200% 큰 글자 (루트 font-size 32px) @390")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("() => { document.documentElement.style.fontSize = '32px'; window.dispatchEvent(new Event('resize')); }")
        page.wait_for_timeout(300)
        d = page.evaluate(DOCK_JS)
        check("html.font-x2 부여", d["fontSizeX2"] is True)
        check("라벨 시각적 숨김(1px 클립) · DOM 텍스트 유지", all(l["w"] <= 2 for l in d["labels"]) and all(t["text"] for t in d["tabs"]), str([round(l["w"], 1) for l in d["labels"]]))
        check("접근성 이름(aria-label) 4개 유지", [t["aria"] for t in d["tabs"]] == [t["text"] for t in d["tabs"]], str([t["aria"] for t in d["tabs"]]))
        ok, detail = dock_ok(d, "light")
        check("200%: 하단 독이 화면 안에 정상 노출 · 탭 ≥48px · 아이콘 24px · 넘침 0", ok and abs(d["ico"]["w"] - 24) < 0.01 and d["overflow"] <= 0, detail + f" overflow={d['overflow']} ico={d['ico']['w']:.0f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_font2x_390.png"))
        ctx.close()

        # ═════════ 6) 1.5배 글자 시뮬레이션 ═════════
        print("\n[6] 1.5배 글자 (라벨 15.75px) @390")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("""() => { const st = document.createElement('style'); st.id = 'sim15'; st.textContent = '.tab-label{font-size:15.75px !important}'; document.head.appendChild(st); window.dispatchEvent(new Event('resize')); }""")
        page.wait_for_timeout(350)
        d = page.evaluate(DOCK_JS)
        check("1.5배: font-x2 아님 · 라벨 보임 · 말줄임 유지", d["fontSizeX2"] is False and all(l["w"] > 5 for l in d["labels"]) and all(l["to"] == "ellipsis" for l in d["labels"]), str([round(l["w"], 1) for l in d["labels"]]))
        ok, detail = dock_ok(d, "light")
        check("1.5배: 독 높이 auto 확장 · 화면 안 · 넘침 0", ok and d["overflow"] <= 0 and d["tabbar"]["h"] >= 56, detail + f" tabbar h={d['tabbar']['h']:.0f} overflow={d['overflow']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_v463_font15x_390.png"))
        ctx.close()

        b.close()
    httpd.shutdown()

    # ═════════ 오류 ═════════
    print("\n[7] 오류")
    check("pageerror 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
    check("console error 0", len(CONSOLE_ERRORS) == 0, str(CONSOLE_ERRORS[:3]))

    passed = sum(1 for ok, _, _ in RESULTS if ok)
    print(f"\n결과: {passed}/{len(RESULTS)} OK")
    for ok, name, detail in RESULTS:
        if not ok:
            print("  FAIL:", name, "—", detail)
    if passed != len(RESULTS):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
