#!/usr/bin/env python3
"""오늘의탑 — Google Play 스토어 스크린샷 원본 화면 캡처 (v1.0 · 14곳 · 390×844 @2x = 780×1688).

캡처 4컷 (tools/make_play_shots.py 가 1080×1920 으로 합성):
  1) light   기본 홈 (라이트)
  2) dark    매트 다크 홈
  3) trend   '지금 화제' 펼침 + 첫 화제 키워드 필터
  4) recent  최근 본 글 히스토리 (저장함 > 최근 본 글)

저장: work/oneultop/_tmp/play_raw/shot{1..4}.png
"""
import functools
import http.server
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
RAW_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "play_raw"))
PORT = 8801
os.makedirs(RAW_DIR, exist_ok=True)

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def new_context(browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script(INIT_JS)
    return ctx


def wait_ready(page):
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(1300)  # 스플래시 인트로(0.95초) 종료 대기
    page.wait_for_timeout(350)


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ── 1) 라이트 기본 홈 ───────────────────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(RAW_DIR, "shot1.png"))
        info = page.evaluate("() => ({chips: document.querySelectorAll('#siteChips .chip').length, failed: document.querySelectorAll('#siteChips .chip.is-failed').length, cards: document.querySelectorAll('.feed > .card').length, theme: document.documentElement.dataset.theme})")
        print("shot1 (light home):", info)

        # ── 3) 여러 곳 화제 펼침 + 첫 키워드 필터 ───────────────────
        page.evaluate("() => document.querySelector('.trend-toggle').click()")
        page.wait_for_timeout(450)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(RAW_DIR, "shot3_expanded.png"))
        topic = page.evaluate("() => { const b = document.querySelector('.trend-chip'); if (!b) return null; b.click(); return b.dataset.topic; }")
        page.wait_for_timeout(500)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(2500)  # 필터 토스트가 사라진 뒤 캡처
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(RAW_DIR, "shot3.png"))
        t3 = page.evaluate("() => ({topic: document.querySelector('.trend-chip.is-active')?.dataset.topic || null, expanded: document.querySelector('.trend-block')?.classList.contains('is-expanded'), guide: document.querySelector('.trend-guide')?.textContent.slice(0, 40) || null, cards: document.querySelectorAll('.feed > .card').length})")
        print("shot3 (trend expanded + filter):", topic, t3)
        ctx.close()

        # ── 2) 매트 다크 홈 ────────────────────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', '\"dark\"')")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(RAW_DIR, "shot2.png"))
        print("shot2 (dark home):", page.evaluate("() => ({theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor})"))
        ctx.close()

        # ── 4) 최근 본 글 히스토리 (v4.0: 하단 독 저장함 탭 → 최근 본 글 세그먼트) ──
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        for i in range(4):
            page.evaluate("(i) => { const a = document.querySelectorAll('.feed > .card .card-hit'); if (a[i]) a[i].click(); }", i)
            page.wait_for_timeout(550)
            if page.evaluate("() => !document.getElementById('nextBar').hidden"):
                page.evaluate("() => document.getElementById('nextBarClose').click()")
                page.wait_for_timeout(250)
        # 토스트가 사라질 때까지 대기
        page.wait_for_timeout(2400)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"saved\"]').click()")
        page.wait_for_timeout(500)
        page.evaluate("() => document.querySelector('[data-saved-seg=\"recent\"]').click()")
        page.wait_for_timeout(600)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(RAW_DIR, "shot4.png"))
        t4 = page.evaluate("() => ({tab: document.querySelector('.tab.is-active')?.dataset.tab, seg: document.querySelector('.saved-seg-btn.is-on')?.dataset.savedSeg, items: document.querySelectorAll('.recent-item').length, head: document.querySelector('.recent-head-title')?.textContent.trim()})")
        print("shot4 (recent history):", t4)
        ctx.close()

        browser.close()

    srv.shutdown()
    print("raw captures →", RAW_DIR)


if __name__ == "__main__":
    main()
