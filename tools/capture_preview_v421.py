#!/usr/bin/env python3
"""오늘의탑 v4.2.1 핫픽스 검증 + 캡처 (390×844 @2x).

v4.2.1 = 캐시 버스터(?v=421) · '지금 화제' 불용어 3개(남을·내가·모든) 제거
         · 유리 원형 ↑/↓ 스크롤 버튼 1개(방향 따라 아이콘·aria-label 만 전환)

캡처 (downloads/)
  oneultop_preview_v421_scrollup.png    ↑ 버튼 노출 상태 (위로 스크롤)
  oneultop_preview_v421_scrolldown.png  ↓ 버튼 노출 상태 (아래로 스크롤)

검증 항목
  1) 캐시 버스터: index.html 의 로컬 CSS/JS 참조가 모두 ?v=421 · 해당 URL 200
  2) .back-top 이 #dock 바깥(같은 부모 .app) · position fixed · 독 안에 끼지 않음
  3) 지금 화제 칩·카드 화제 배지에 남을·내가·모든 미노출 (실제 키워드는 유지)
  4) ↑: scrollY>800 & 위로 8px+ → 표시 · 우측 상단 right 16px/bottom 138px · 탭 → 맨 위
     ↓: scrollY>300 & 남은 거리>400 & 아래로 8px+ → 표시 · 같은 자리/스타일 · 탭 → 맨 아래
  5) 한 번에 1개만(같은 버튼 · show 1개) · 멈추면 1.5초 후 fade-out · 바닥 근처/300 이하 ↓ 없음
  6) body.has-nextbar → opacity 0 · pointer-events none 유지
  7) 페이지 에러 0 · 콘솔 에러 0
"""
import functools
import http.server
import os
import re
import socketserver
import threading
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
TMP_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "v421"))
PORT = 8807
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []
STOPWORDS = ["남을", "내가", "모든"]

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""

STATE_JS = """() => {
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, prop) => e ? getComputedStyle(e)[prop] : null;
  const bt = document.getElementById('backTopBtn');
  const dock = document.getElementById('dock');
  const ad = document.getElementById('adBanner');
  const fx = window.__otopScrollFx || {};
  const upIco = bt ? bt.querySelector('.bt-ico-up') : null;
  const downIco = bt ? bt.querySelector('.bt-ico-down') : null;
  const trend = document.querySelector('.trend-block');
  return {
    scrollY: Math.round(window.scrollY),
    maxY: Math.round(document.documentElement.scrollHeight - window.innerHeight),
    backTop: bt ? {
      ...rect(bt), cls: bt.className, dir: bt.dataset.dir, ariaLabel: bt.getAttribute('aria-label'),
      title: bt.title, ariaHidden: bt.getAttribute('aria-hidden'), tabIndex: bt.tabIndex,
      opacity: cs(bt, 'opacity'), pointerEvents: cs(bt, 'pointerEvents'), position: cs(bt, 'position'),
      transform: cs(bt, 'transform'), bg: cs(bt, 'backgroundColor'), shadow: cs(bt, 'boxShadow'),
      csRight: cs(bt, 'right'), csBottom: cs(bt, 'bottom'), csW: cs(bt, 'width'), csH: cs(bt, 'height'),
      iconUp: upIco ? cs(upIco, 'display') : null, iconDown: downIco ? cs(downIco, 'display') : null,
      fxShown: fx.shown, fxDir: fx.dir,
    } : null,
    dock: dock ? rect(dock) : null,
    ad: ad ? rect(ad) : null,
    inDock: !!(dock && bt && dock.contains(bt)),
    backTopCount: document.querySelectorAll('.back-top').length,
    showCount: document.querySelectorAll('.back-top.show').length,
    trendChips: trend ? [...trend.querySelectorAll('.trend-chip b')].map((e) => e.textContent.trim()) : [],
    trendText: trend ? trend.innerText.replace(/\\s+/g, ' ').trim() : '',
    crossTitles: [...document.querySelectorAll('.meta-cross')].map((e) => e.title || ''),
    adText: ad ? ad.innerText.replace(/\\s+/g, ' ').trim() : '',
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def new_context(browser, **kw):
    opts = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    opts.update(kw)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_JS)
    return ctx


def wait_ready(page):
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(1350)  # 스플래시(0.95초) 종료 + 스태거


def attach_errors(page):
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)


def overlap_area(a, b):
    if not a or not b:
        return 0.0
    w = min(a["r"], b["r"]) - max(a["l"], b["l"])
    h = min(a["b"], b["b"]) - max(a["t"], b["t"])
    return max(0.0, w) * max(0.0, h)


def scroll_to(page, y, wait=90):
    page.evaluate(f"window.scrollTo(0, {int(y)})")
    page.wait_for_timeout(wait)


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"

    def get(url):
        try:
            with urllib.request.urlopen(url, timeout=10) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            return 0, str(e)

    # 1) 캐시 버스터 — 서빙되는 HTML·CSS·JS 그대로 확인
    st, html = get(base)
    check("1a / HTTP 200", st == 200, f"status={st}")
    local_refs = re.findall(r'(?:href|src)="(\./[^"]+\.(?:css|js)(?:\?[^"]*)?)"', html)
    check("1b index.html 로컬 CSS/JS 참조 = css/styles.css?v=421 · js/app.js?v=421",
          "./css/styles.css?v=421" in html and "./js/app.js?v=421" in html
          and all(u.endswith("?v=421") for u in local_refs),
          str(local_refs))
    st_css, css = get(base + "css/styles.css?v=421")
    st_js, js = get(base + "js/app.js?v=421")
    check("1c styles.css?v=421 200 · .back-top/.bt-ico-down/.back-top[data-dir=down] 포함",
          st_css == 200 and ".back-top {" in css and ".bt-ico-down" in css and 'data-dir="down"' in css, f"status={st_css}")
    check("1d app.js?v=421 200 · 불용어 3개 + ↓(맨 아래로) 로직 포함",
          st_js == 200 and all(w in js for w in ("'남을', '내가', '모든'", "맨 아래로", "NEAR_BOTTOM")), f"status={st_js}")

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)

        s0 = page.evaluate(STATE_JS)
        bt0 = s0["backTop"]

        # 2) DOM 구조 · 고정 위치
        check("2a #backTopBtn 이 #dock 바깥 (dock.contains = false · .back-top 1개)",
              s0["inDock"] is False and s0["backTopCount"] == 1 and bt0 is not None,
              f"inDock={s0['inDock']} count={s0['backTopCount']}")
        check("2b .back-top position: fixed · 38×38 · right 16px · bottom 138px",
              bt0["position"] == "fixed" and bt0["csW"] == "38px" and bt0["csH"] == "38px"
              and bt0["csRight"] == "16px" and bt0["csBottom"] == "138px",
              f"pos={bt0['position']} {bt0['csW']}x{bt0['csH']} right={bt0['csRight']} bottom={bt0['csBottom']}")
        check("2c 초기 숨김(opacity 0 · pointer-events none · aria-hidden true) · 아이콘 ↑ 만 표시",
              abs(float(bt0["opacity"])) < 0.01 and bt0["pointerEvents"] == "none"
              and bt0["ariaHidden"] == "true" and bt0["iconUp"] != "none" and bt0["iconDown"] == "none",
              f"op={bt0['opacity']} pe={bt0['pointerEvents']} up={bt0['iconUp']} down={bt0['iconDown']}")

        # 3) 지금 화제 불용어 미노출 (접힘 → 펼침 전체)
        page.evaluate("() => document.querySelector('[data-trend-toggle]')?.click()")
        page.wait_for_timeout(300)
        s_exp = page.evaluate(STATE_JS)
        chips = s_exp["trendChips"]
        bad_chips = [c for c in chips if c in STOPWORDS]
        bad_titles = [t for t in s_exp["crossTitles"] if any(f"키워드: {w}" in t for w in STOPWORDS)]
        check("3a 지금 화제 전체 펼침 칩에 남을·내가·모든 미노출 (실제 키워드 유지)",
              len(chips) > 0 and not bad_chips,
              f"chips={chips[:15]} bad={bad_chips}")
        check("3b 카드 '⚡ N곳 화제' 배지 title 에 남을·내가·모든 잔존 0 · 실제 배지 유지",
              not bad_titles and len(s_exp["crossTitles"]) > 0,
              f"cross={len(s_exp['crossTitles'])} bad={bad_titles[:3]}")
        trend_text = s_exp["trendText"]
        bad_text = [w for w in STOPWORDS if re.search(rf"(?<![가-힣]){w}(?![가-힣])", trend_text)]
        check("3c 지금 화제 블록 텍스트에 남을·내가·모든 미노출",
              not bad_text, f"bad={bad_text} text={trend_text[:160]}")
        page.evaluate("() => document.querySelector('[data-trend-toggle]')?.click()")
        page.wait_for_timeout(250)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(150)

        # 4) ↓ — 아래로 스크롤 (scrollY 1400 · 남은 거리 > 400)
        scroll_to(page, 1400, 260)  # opacity/transform 160ms 전이 완료까지
        sd = page.evaluate(STATE_JS)
        btd = sd["backTop"]
        is_bottom_ctx = sd["maxY"] > 1400 + 400
        check("4a scrollY=1400 아래로 스크롤 → ↓ 표시 (show · dir=down · opacity 1 · pointer-events auto)",
              is_bottom_ctx and "show" in btd["cls"] and btd["dir"] == "down" and abs(float(btd["opacity"]) - 1) < 0.01
              and btd["pointerEvents"] == "auto",
              f"maxY={sd['maxY']} cls={btd['cls']} dir={btd['dir']} op={btd['opacity']} pe={btd['pointerEvents']}")
        check("4b ↓ 아이콘만 표시 · aria-label/title '맨 아래로' · 같은 자리(right 16/bottom 138 · 38×38)",
              btd["iconDown"] != "none" and btd["iconUp"] == "none" and btd["ariaLabel"] == "맨 아래로"
              and btd["title"] == "맨 아래로" and abs(btd["r"] - (390 - 16)) < 0.6 and abs(btd["b"] - (844 - 138)) < 0.6
              and abs(btd["w"] - 38) < 0.01 and abs(btd["h"] - 38) < 0.01,
              f"up={btd['iconUp']} down={btd['iconDown']} label={btd['ariaLabel']} r={btd['r']} b={btd['b']}")
        check("4c ↓ ↔ #dock/#adBanner 겹침 0 · 독 내부 아님 · 한 번에 1개만(show 1)",
              overlap_area(btd, sd["dock"]) == 0 and overlap_area(btd, sd["ad"]) == 0 and not sd["inDock"]
              and sd["showCount"] == 1 and sd["backTopCount"] == 1,
              f"dock={overlap_area(btd, sd['dock'])} ad={overlap_area(btd, sd['ad'])} show={sd['showCount']}")
        check("4d ↓ 유리 질감 유지(inset .55 + 0.5px 헤어라인) · 독은 아래 스크롤 반응(is-down)",
              "rgba(255, 255, 255, 0.55)" in btd["shadow"] and "rgba(0, 0, 0, 0.08)" in btd["shadow"],
              btd["shadow"][:140])
        # ↓ 노출 캡처
        down_path = os.path.join(OUT_DIR, "oneultop_preview_v421_scrolldown.png")
        page.screenshot(path=down_path)
        check("4e ↓ 노출 상태 캡처 저장", os.path.exists(down_path), down_path)

        # 멈추면 1.5초 후 fade-out
        page.wait_for_timeout(1650)
        shid = page.evaluate(STATE_JS)
        bth = shid["backTop"]
        check("4f 정지 1.5초 후 fade-out (show 해제 · opacity 0 · pointer-events none · aria-hidden true)",
              "show" not in bth["cls"] and abs(float(bth["opacity"])) < 0.01 and bth["pointerEvents"] == "none"
              and bth["ariaHidden"] == "true" and bth["tabIndex"] == -1,
              f"cls={bth['cls']} op={bth['opacity']} pe={bth['pointerEvents']}")

        # 5) ↑ — 위로 스크롤 (1400 → 1200)
        scroll_to(page, 1200, 260)
        su = page.evaluate(STATE_JS)
        btu = su["backTop"]
        check("5a 위로 200px 스크롤(y=1200>800) → ↑ 로 전환 (show · dir=up · 같은 버튼 1개)",
              "show" in btu["cls"] and btu["dir"] == "up" and abs(float(btu["opacity"]) - 1) < 0.01
              and btu["pointerEvents"] == "auto" and su["showCount"] == 1,
              f"cls={btu['cls']} dir={btu['dir']} op={btu['opacity']} show={su['showCount']}")
        check("5b ↑ 아이콘만 표시 · aria-label/title '맨 위로' · 위치 동일(right 16/bottom 138)",
              btu["iconUp"] != "none" and btu["iconDown"] == "none" and btu["ariaLabel"] == "맨 위로"
              and btu["title"] == "맨 위로" and abs(btu["r"] - (390 - 16)) < 0.6 and abs(btu["b"] - (844 - 138)) < 0.6,
              f"up={btu['iconUp']} down={btu['iconDown']} label={btu['ariaLabel']} r={btu['r']} b={btu['b']}")
        check("5c ↑ ↔ #dock/#adBanner 겹침 0 · #dock 바깥 유지",
              overlap_area(btu, su["dock"]) == 0 and overlap_area(btu, su["ad"]) == 0 and not su["inDock"],
              f"dock={overlap_area(btu, su['dock'])} ad={overlap_area(btu, su['ad'])}")
        # ↑ 노출 캡처
        up_path = os.path.join(OUT_DIR, "oneultop_preview_v421_scrollup.png")
        page.screenshot(path=up_path)
        check("5d ↑ 노출 상태 캡처 저장", os.path.exists(up_path), up_path)

        # 6) 경계 조건
        # 6a) ↑ 기준: y ≤ 800 이면 위로 올라가도 ↑ 없음
        page.wait_for_timeout(1600)
        scroll_to(page, 1300, 100)  # down → ↓
        scroll_to(page, 790, 120)   # up 510, but y=790 ≤ 800
        s790 = page.evaluate(STATE_JS)
        check("6a y=790(≤800) 위로 스크롤 → ↑ 미표시",
              "show" not in s790["backTop"]["cls"], f"cls={s790['backTop']['cls']} y={s790['scrollY']}")
        # 6b) ↓ 기준: y ≤ 300 이면 ↓ 없음
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        scroll_to(page, 300, 120)
        s300 = page.evaluate(STATE_JS)
        check("6b y=300(≤300) 아래로 스크롤 → ↓ 미표시",
              "show" not in s300["backTop"]["cls"], f"cls={s300['backTop']['cls']} y={s300['scrollY']}")
        # 6c) ↓ 기준: 아래로 8px 미만은 미표시
        page.evaluate("window.scrollTo(0, 1400)")
        page.wait_for_timeout(1700)  # 표시됐다가 1.5초 후 숨김
        scroll_to(page, 1404, 120)  # 4px 만 ↓
        s4 = page.evaluate(STATE_JS)
        check("6c 아래로 4px(<8px) 만 이동 → ↓ 미표시",
              "show" not in s4["backTop"]["cls"], f"cls={s4['backTop']['cls']} y={s4['scrollY']}")
        scroll_to(page, 1414, 120)  # 누적 14px ≥ 8
        s14 = page.evaluate(STATE_JS)
        check("6d 누적 14px 아래로(y=1414) → ↓ 표시", "show" in s14["backTop"]["cls"] and s14["backTop"]["dir"] == "down",
              f"cls={s14['backTop']['cls']} dir={s14['backTop']['dir']}")
        # 6e) ↓ 기준: 맨 아래 400px 이내에서는 ↓ 없음 / 400px 밖은 표시
        max_y = s14["maxY"]
        page.wait_for_timeout(1700)
        scroll_to(page, max_y - 800, 140)  # 남은 거리 800 → ↓
        sn800 = page.evaluate(STATE_JS)
        check("6e 맨 아래까지 800px 남음(>400) 아래로 → ↓ 표시",
              "show" in sn800["backTop"]["cls"] and sn800["backTop"]["dir"] == "down",
              f"y={sn800['scrollY']} max={sn800['maxY']} cls={sn800['backTop']['cls']}")
        scroll_to(page, max_y - 300, 140)  # 더 아래로, 남은 거리 300 → 즉시 숨김
        sn300 = page.evaluate(STATE_JS)
        check("6f 맨 아래까지 300px 남음(≤400) 에서는 ↓ 미표시",
              "show" not in sn300["backTop"]["cls"], f"y={sn300['scrollY']} cls={sn300['backTop']['cls']}")
        scroll_to(page, max_y, 140)  # 맨 아래
        sbot = page.evaluate(STATE_JS)
        check("6g 맨 아래(remain 0) ↓ 미표시 · scrollY=maxY",
              "show" not in sbot["backTop"]["cls"] and abs(sbot["scrollY"] - max_y) <= 1,
              f"y={sbot['scrollY']} max={max_y} cls={sbot['backTop']['cls']}")

        # 7) ↓ 탭 → 맨 아래로 smooth
        page.evaluate("window.scrollTo(0, 300)")  # 먼저 위로(↑ 기준 800 이하) → 숨김
        page.wait_for_timeout(140)
        scroll_to(page, 1400, 140)  # 아래로 → ↓ 표시
        st_click = page.evaluate(STATE_JS)
        check("7a ↓ 표시 상태에서 탭 준비(y=1400)", "show" in st_click["backTop"]["cls"] and st_click["backTop"]["dir"] == "down",
              f"cls={st_click['backTop']['cls']}")
        page.evaluate("() => document.getElementById('backTopBtn').click()")
        end_y = 0
        for _ in range(60):
            page.wait_for_timeout(100)
            end_y = page.evaluate("() => Math.round(window.scrollY)")
            if end_y >= max_y - 2:
                break
        page.wait_for_timeout(300)
        sb = page.evaluate(STATE_JS)
        check("7b ↓ 탭 → 맨 아래 smooth 복귀 (scrollY = maxY) · 버튼 숨김",
              abs(sb["scrollY"] - max_y) <= 2 and "show" not in sb["backTop"]["cls"],
              f"end={sb['scrollY']} max={max_y} cls={sb['backTop']['cls']}")

        # 8) ↑ 탭 → 맨 위 smooth
        scroll_to(page, max_y - 600, 140)  # 위로 → ↑ 표시
        s_up2 = page.evaluate(STATE_JS)
        check("8a 바닥 부근에서 위로 → ↑ 표시", "show" in s_up2["backTop"]["cls"] and s_up2["backTop"]["dir"] == "up",
              f"cls={s_up2['backTop']['cls']} dir={s_up2['backTop']['dir']} y={s_up2['scrollY']}")
        page.evaluate("() => document.getElementById('backTopBtn').click()")
        end_top = 999999
        for _ in range(60):
            page.wait_for_timeout(100)
            end_top = page.evaluate("() => Math.round(window.scrollY)")
            if end_top <= 1:
                break
        page.wait_for_timeout(250)
        stp = page.evaluate(STATE_JS)
        check("8b ↑ 탭 → 맨 위 smooth 복귀 (scrollY 0) · 버튼 숨김",
              stp["scrollY"] == 0 and "show" not in stp["backTop"]["cls"],
              f"end={stp['scrollY']} cls={stp['backTop']['cls']}")

        # 9) .nextbar 표시 중 opacity 0 · pointer-events none (기존 규칙 유지)
        scroll_to(page, 1400, 120)  # ↓ 표시
        page.evaluate("() => document.body.classList.add('has-nextbar')")
        page.wait_for_timeout(240)  # opacity 160ms 전이 완료
        snb = page.evaluate(STATE_JS)
        check("9a body.has-nextbar → ↓ 가 show 여도 opacity 0 · pointer-events none",
              "show" in snb["backTop"]["cls"] and abs(float(snb["backTop"]["opacity"])) < 0.01
              and snb["backTop"]["pointerEvents"] == "none",
              f"cls={snb['backTop']['cls']} op={snb['backTop']['opacity']} pe={snb['backTop']['pointerEvents']}")
        page.evaluate("() => document.body.classList.remove('has-nextbar')")
        page.wait_for_timeout(220)
        snb2 = page.evaluate(STATE_JS)
        check("9b has-nextbar 해제 → 다시 표시(opacity 1)",
              abs(float(snb2["backTop"]["opacity"]) - 1) < 0.01, f"op={snb2['backTop']['opacity']}")

        # 10) 광고 박스 텍스트(실기기 캡처에서 비어 보이던 것) 정상
        check("10 #adBanner '광고' 텍스트 정상 노출 (v4.2 CSS 와 함께 표시)",
              snb2["adText"] == "광고", repr(snb2["adText"]))
        ctx.close()

        # 11) prefers-reduced-motion: ↓ 탭 즉시 이동
        ctx = new_context(browser, reduced_motion="reduce")
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.evaluate("window.scrollTo(0, 1400)")
        page.wait_for_timeout(120)
        rm1 = page.evaluate(STATE_JS)
        page.evaluate("() => document.getElementById('backTopBtn').click()")
        page.wait_for_timeout(120)
        rm2 = page.evaluate(STATE_JS)
        check("11 prefers-reduced-motion: ↓ 탭 → 즉시 맨 아래 (120ms 내 maxY · 버튼 숨김)",
              "show" in rm1["backTop"]["cls"] and rm1["backTop"]["dir"] == "down"
              and abs(rm2["scrollY"] - rm2["maxY"]) <= 2 and "show" not in rm2["backTop"]["cls"],
              f"y={rm2['scrollY']} max={rm2['maxY']} cls={rm2['backTop']['cls']}")
        ctx.close()

        # 12) PC 넓은 화면: 버튼이 앱 컬럼 오른쪽 안(앱 오른쪽 - 16px)에 정렬
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.evaluate("window.scrollTo(0, 1400)")
        page.wait_for_timeout(150)
        w = page.evaluate("""() => {
          const bt = document.getElementById('backTopBtn').getBoundingClientRect();
          const app = document.querySelector('.app').getBoundingClientRect();
          const cls = document.getElementById('backTopBtn').className;
          return { r: bt.right, appR: app.right, cls };
        }""")
        check("12 1000px: ↓ 버튼도 앱 컬럼 오른쪽 안(앱 오른쪽 - 16px)",
              "show" in w["cls"] and abs(w["r"] - (w["appR"] - 16)) < 1.5, str(w))
        ctx.close()

        check("13 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS,
              f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.2.1 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
