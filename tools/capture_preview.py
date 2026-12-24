#!/usr/bin/env python3
"""오늘의탑 v2 미리보기 캡처 (390×844 @2x). 임시 서버를 띄우고 캡처 후 종료."""
import http.server
import socketserver
import threading
import functools
import sys
import json
import os

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "downloads"))
PORT = 8791


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(600)

            info = page.evaluate("""() => {
              const cards = [...document.querySelectorAll('.feed > .card')];
              const r = (e) => { const b = e.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height)}; };
              const dock = document.querySelector('.dock');
              const header = document.querySelector('.header');
              const ad = document.querySelector('.ad-native');
              return {
                header: r(header), dock: r(dock), dockH: Math.round(dock.getBoundingClientRect().height),
                cards: cards.slice(0, 9).map((c, i) => ({i: i + 1, cls: c.className, ...r(c)})),
                nativeAd: ad ? r(ad) : null,
                scrollH: document.documentElement.scrollHeight,
                visibleCards: cards.filter(c => { const b = c.getBoundingClientRect(); return b.top >= header.getBoundingClientRect().bottom && b.bottom <= dock.getBoundingClientRect().top; }).length,
                docW: document.documentElement.scrollWidth,
              };
            }""")
            print(json.dumps(info, ensure_ascii=False, indent=1))

            top_path = os.path.join(OUT_DIR, "oneultop_preview_top_v2.png")
            page.screenshot(path=top_path)
            print("saved", top_path)

            # 스크롤: 6번째 카드 부근~네이티브 광고가 화면 중앙에 오도록
            ad_top = info["nativeAd"]["top"] + page.evaluate("window.scrollY")
            target = max(0, ad_top - 470)
            page.evaluate(f"window.scrollTo(0, {target})")
            page.wait_for_timeout(400)
            scrolled_path = os.path.join(OUT_DIR, "oneultop_preview_scrolled_v2.png")
            page.screenshot(path=scrolled_path)
            print("saved", scrolled_path, "scrollY", target)

            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()


if __name__ == "__main__":
    sys.exit(main())
