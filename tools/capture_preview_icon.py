#!/usr/bin/env python3
"""오늘의탑 새 '오탑' 아이콘 반영 검증 캡처 (390×844 @2x).

헤더 왼쪽 로고(img.brand-mark)가 새 아이콘으로 잘 보이는지 캡처하고,
로고 크기·둥근 모서리·로딩 성공·겹침 0·잘림 0, favicon/apple-touch/manifest 아이콘 응답 200을 자동 점검합니다.
결과: downloads/oneultop_preview_icon_applied.png · downloads/oneultop_preview_icon_header.png
"""
import functools
import http.server
import json
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "downloads"))
PORT = 8798

RESULTS = []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)

            page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            if page.locator("#onboarding.is-open").count():
                page.click("#onbStart")
                page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
                page.reload(wait_until="networkidle")
                page.wait_for_selector(".card")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(500)

            info = page.evaluate("""async () => {
              const img = document.querySelector('.brand-mark');
              const name = document.querySelector('.brand-name');
              const brand = document.querySelector('.brand');
              const actions = document.querySelector('.header-actions');
              const header = document.querySelector('.header');
              const r = (e) => { const b = e.getBoundingClientRect(); return {left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height}; };
              const cs = getComputedStyle(img);
              const links = [...document.querySelectorAll('link[rel*=icon]')].map(l => ({rel: l.rel, href: l.getAttribute('href'), sizes: l.getAttribute('sizes') || '', type: l.type || ''}));
              const man = await (await fetch('./manifest.json')).json();
              const iconStatus = [];
              for (const ic of man.icons) { const res = await fetch(ic.src); iconStatus.push({src: ic.src, purpose: ic.purpose, sizes: ic.sizes, status: res.status}); }
              const linkStatus = [];
              for (const l of links) { const res = await fetch(l.href); linkStatus.push({href: l.href, status: res.status}); }
              return {
                img: {src: img.getAttribute('src'), complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, rect: r(img), radius: cs.borderRadius, fit: cs.objectFit, display: cs.display},
                name: {rect: r(name), text: name.textContent},
                brand: r(brand), actions: r(actions), header: r(header),
                links, linkStatus, icons: iconStatus, manifest: man.icons,
                docW: document.documentElement.scrollWidth, vw: window.innerWidth,
              };
            }""")

            img = info["img"]
            check("헤더 로고가 새 아이콘 PNG", img["src"] == "./icons/icon-192.png", img["src"])
            check("로고 이미지 로드 완료", img["complete"] and img["naturalWidth"] == 192 and img["naturalHeight"] == 192, f'{img["naturalWidth"]}×{img["naturalHeight"]}')
            check("로고 표시 크기 32×32", abs(img["rect"]["width"] - 32) < 0.6 and abs(img["rect"]["height"] - 32) < 0.6, f'{img["rect"]["width"]:.1f}×{img["rect"]["height"]:.1f}')
            check("로고 둥근 모서리 border-radius 9px", img["radius"] == "9px", img["radius"])
            check("로고가 헤더 왼쪽 안에 있음 (잘림 0)", img["rect"]["left"] >= 8 and img["rect"]["top"] >= 0 and img["rect"]["bottom"] <= info["header"]["bottom"], f'left={img["rect"]["left"]:.1f} top={img["rect"]["top"]:.1f}')
            gap = info["name"]["rect"]["left"] - img["rect"]["right"]
            check("로고 ↔ '오늘의탑' 제목 겹침 0 (간격 8px)", gap >= 7.5, f"gap={gap:.1f}px")
            check("로고 ↔ 우측 버튼 겹침 0", info["brand"]["right"] <= info["actions"]["left"] + 0.5, f'brand.right={info["brand"]["right"]:.1f} actions.left={info["actions"]["left"]:.1f}')
            check("가로 넘침 없음", info["docW"] <= info["vw"], f'docW={info["docW"]} vw={info["vw"]}')
            check("favicon/apple-touch 링크 200", all(s["status"] == 200 for s in info["linkStatus"]) and len(info["linkStatus"]) >= 3, json.dumps(info["linkStatus"], ensure_ascii=False))
            check("manifest 아이콘 전부 200 · purpose any/maskable", all(s["status"] == 200 for s in info["icons"]) and {i["purpose"] for i in info["icons"]} == {"any", "maskable"}, json.dumps(info["icons"], ensure_ascii=False))

            applied = os.path.join(OUT_DIR, "oneultop_preview_icon_applied.png")
            page.screenshot(path=applied)
            print("saved", applied)
            header_png = os.path.join(OUT_DIR, "oneultop_preview_icon_header.png")
            page.screenshot(path=header_png, clip={"x": 0, "y": 0, "width": 390, "height": 132})
            print("saved", header_png)

            # 페이지 오류·4xx/5xx 없음
            check("콘솔 오류·4xx/5xx 응답 없음", len(errors) == 0, "; ".join(errors[:5]))
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n{len(RESULTS) - len(fails)}/{len(RESULTS)} PASS")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
