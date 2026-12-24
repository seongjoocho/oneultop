#!/usr/bin/env python3
"""오늘의탑 v4.5.1 — iOS App Store 스크린샷 4장 (1290×2796 · iPhone 6.7"/6.9" 표준).

1) 라이브 앱을 430×932 @3x (=1290×2796) 로 캡처한 원본 화면을
   tools/make_play_shots.py 와 같은 스타일(그라데이션 + 배지 + 헤드라인 + 기기 프레임)로 합성한다.

  downloads/oneultop_ios_shot1.png  1290×2796  인기순 · 15곳 한눈에 (라이트)
  downloads/oneultop_ios_shot2.png  1290×2796  급상승 ▲ +N & 지금 화제 (라이트)
  downloads/oneultop_ios_shot3.png  1290×2796  최신순 · 다크모드 (매트 다크)
  downloads/oneultop_ios_shot4.png  1290×2796  관심·차단 키워드 & 민감 숨기기 설정 (라이트)

원본 캡처 → work/oneultop/_tmp/ios_raw/ios{1..4}.png
실행:  python3 tools/capture_ios_shots.py
"""
import functools
import http.server
import os
import socketserver
import sys
import threading

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
WS = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
RAW_DIR = os.path.join(REPO, "_tmp", "ios_raw")
OUT_DIR = os.path.join(WS, "downloads")
PORT = 8818

W, H = 1290, 2796
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""

FONT_DIRS = [
    os.path.join(ROOT, "fonts"),
    os.path.join(WS, ".fonts"),
    "/usr/share/fonts/pickle-hwp",
    "/usr/share/fonts/truetype/noto",
]
FONT_FILES = {
    "medium": ["Pretendard-Medium.otf", "NotoSansCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"],
    "semibold": ["Pretendard-SemiBold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
    "bold": ["Pretendard-Bold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
}


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    raise FileNotFoundError(f"한글 폰트를 찾지 못했습니다 ({weight})")


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def wait_ready(page):
    page.wait_for_function("() => !document.getElementById('splash')", timeout=8000)
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(450)


def new_context(browser):
    ctx = browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=3, is_mobile=True, has_touch=True)
    ctx.add_init_script(INIT_JS)
    return ctx


def capture_raw(base):
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # 1) 인기순 · 라이트 홈
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', JSON.stringify('light'))")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(RAW_DIR, "ios1.png"))
        info1 = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, chips: document.querySelectorAll('#siteChips .chip').length, all: !!document.querySelector('#allChip'), total: document.getElementById('totalCount').textContent, theme: document.documentElement.dataset.theme, sort: document.querySelector('#sortSeg .sort-btn.is-on')?.dataset.sortOpt})")
        print("raw ios1 (popular/light):", info1)

        # 2) 급상승 · ▲ +N · 지금 화제
        page.locator('#sortSeg .sort-btn[data-sort-opt="rising"]').click()
        page.wait_for_timeout(650)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(RAW_DIR, "ios2.png"))
        info2 = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, rise: document.querySelectorAll('.meta-rise').length, cross: document.querySelectorAll('.meta-cross').length, guide: document.querySelector('.sort-guide')?.textContent.trim(), trend: !!document.querySelector('.trend-block'), sort: document.querySelector('#sortSeg .sort-btn.is-on')?.dataset.sortOpt})")
        print("raw ios2 (rising):", info2)
        ctx.close()

        # 3) 최신순 · 다크모드
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate("() => { localStorage.setItem('oneultop.theme.v1', JSON.stringify('dark')); localStorage.setItem('oneultop.sort.v1', JSON.stringify('latest')); }")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(RAW_DIR, "ios3.png"))
        info3 = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, theme: document.documentElement.dataset.theme, sort: document.querySelector('#sortSeg .sort-btn.is-on')?.dataset.sortOpt, bg: getComputedStyle(document.body).backgroundColor, rawTime: [...document.querySelectorAll('.card-meta')].filter(m => /\\d{4}\\/\\d{1,2}\\/\\d{1,2}/.test(m.textContent)).length})")
        print("raw ios3 (latest/dark):", info3)
        ctx.close()

        # 4) 관심·차단 키워드 & 민감 숨기기 설정
        ctx = new_context(browser)
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', JSON.stringify('light'))")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=3000)
        page.wait_for_timeout(400)
        for kw in ["삼성", "특가", "할인"]:
            page.locator("#kwHighlightInput").fill(kw)
            page.locator("#kwHighlightAdd").click()
            page.wait_for_timeout(120)
        for kw in ["스포", "정치"]:
            page.locator("#kwMuteInput").fill(kw)
            page.locator("#kwMuteAdd").click()
            page.wait_for_timeout(120)
        page.evaluate("() => { document.getElementById('onbSheet').scrollTop = 0; document.activeElement?.blur?.(); }")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(RAW_DIR, "ios4.png"))
        info4 = page.evaluate("() => ({open: document.getElementById('onboarding').classList.contains('is-open'), hl: [...document.querySelectorAll('#kwHighlightChips .kw-text')].map(e => e.textContent), mute: [...document.querySelectorAll('#kwMuteChips .kw-text')].map(e => e.textContent), hideSensitive: document.getElementById('hideSensitive')?.getAttribute('aria-checked'), theme: document.documentElement.dataset.theme})")
        print("raw ios4 (settings):", info4)
        ctx.close()

        browser.close()


# ───────────────────────── 합성 (1290×2796) ─────────────────────────

def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def vertical_gradient(w, h, stops):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for i in range(len(stops) - 1):
            y0, c0 = stops[i]
            y1, c1 = stops[i + 1]
            if y0 <= y <= y1:
                c = lerp(c0, c1, (y - y0) / max(1, y1 - y0))
                for x in range(w):
                    px[x, y] = c
                break
    return img


def build_background(theme):
    if theme == "dark":
        stops = [(0, (5, 7, 13)), (190, (15, 23, 42)), (470, (30, 27, 75)), (700, (11, 15, 25)), (H, (11, 15, 25))]
        glows = [(76, 125, 255, 70), (124, 58, 237, 66)]
    else:
        stops = [(0, (23, 37, 84)), (190, (29, 78, 216)), (430, (67, 56, 202)), (680, (224, 231, 255)), (H, (245, 247, 255))]
        glows = [(96, 165, 250, 95), (129, 140, 248, 85)]
    img = vertical_gradient(W, H, stops)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([-310, -360, 550, 455], fill=glows[0])
    g.ellipse([836, -168, 1625, 550], fill=glows[1])
    glow = glow.filter(ImageFilter.GaussianBlur(108))
    return Image.alpha_composite(img.convert("RGBA"), glow)


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def center_text(draw, text, cx, cy, fnt, fill):
    box = draw.textbbox((0, 0), text, font=fnt)
    w = box[2] - box[0]
    h = box[3] - box[1]
    draw.text((cx - w / 2 - box[0], cy - h / 2 - box[1]), text, font=fnt, fill=fill)


def compose_shot(raw_path, out_path, theme, badge, parts, sub, accent=(255, 224, 102)):
    bg = build_background(theme)
    text_main = (255, 255, 255)

    # ── 배지 필 ──
    badge_font = font("semibold", 36)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = probe.textbbox((0, 0), badge, font=badge_font)
    bw = bb[2] - bb[0]
    bh = 78
    bx0 = int((W - (bw + 70)) // 2)
    by0 = 84
    if theme == "dark":
        bfill, bout = (255, 255, 255, 18), (150, 175, 255, 110)
    else:
        bfill, bout = (255, 255, 255, 34), (255, 255, 255, 120)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([bx0, by0, bx0 + bw + 70, by0 + bh], radius=bh // 2, fill=bfill, outline=bout, width=3)
    bg = Image.alpha_composite(bg, layer)
    draw = ImageDraw.Draw(bg)
    center_text(draw, badge, W / 2, by0 + bh / 2, badge_font, (255, 255, 255, 255))

    # ── 헤드라인 ──
    size = 112
    while size > 60:
        head_font = font("bold", size)
        widths = [draw.textbbox((0, 0), t, font=head_font)[2] - draw.textbbox((0, 0), t, font=head_font)[0] for t, _ in parts]
        if sum(widths) <= 1170:
            break
        size -= 2
    head_y = 268
    hx = W / 2 - sum(widths) / 2
    asc, desc = head_font.getmetrics()
    for (t, col), w in zip(parts, widths):
        b = draw.textbbox((0, 0), t, font=head_font)
        fill = accent if col == "accent" else text_main
        draw.text((hx - b[0], head_y - (asc + desc) / 2 + 2), t, font=head_font, fill=fill)
        hx += w

    sub_font = font("medium", 34)
    sub_col = (190, 202, 232) if theme == "dark" else (226, 232, 255)
    center_text(draw, sub, W / 2, 408, sub_font, sub_col)

    # ── 디바이스 프레임 + 화면 ──
    screen = Image.open(raw_path).convert("RGB")
    scale = 0.76
    sw, sh = int(round(screen.width * scale)), int(round(screen.height * scale))
    screen = screen.resize((sw, sh), Image.LANCZOS)
    bezel = 20
    fw, fh = sw + bezel * 2, sh + bezel * 2
    fx, fy = (W - fw) // 2, 530

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([fx - 5, fy + 34, fx + fw + 5, fy + fh + 40], radius=118, fill=(15, 23, 42, 130 if theme == "light" else 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(44))
    bg = Image.alpha_composite(bg, shadow)

    frame_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame_layer)
    frame_fill = (7, 10, 20, 255) if theme == "dark" else (10, 16, 30, 255)
    edge = (150, 175, 255, 80) if theme == "dark" else (255, 255, 255, 46)
    fd.rounded_rectangle([fx, fy, fx + fw - 1, fy + fh - 1], radius=96, fill=frame_fill)
    fd.rounded_rectangle([fx + 1, fy + 1, fx + fw - 2, fy + fh - 2], radius=95, outline=edge, width=3)
    bg = Image.alpha_composite(bg, frame_layer)

    mask = rounded_mask((sw, sh), 78)
    bg.paste(screen, (fx + bezel, fy + bezel), mask)

    sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).rounded_rectangle([fx + bezel, fy + bezel, fx + bezel + sw - 1, fy + bezel + 18], radius=10, fill=(255, 255, 255, 26))
    bg = Image.alpha_composite(bg, sheen)

    out = bg.convert("RGB")
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height})")


SHOTS = [
    ("ios1.png", "oneultop_ios_shot1.png", "light",
     "15곳 · 로그인 없음 · 정치 숨김",
     [("15곳 인기글 ", "main"), ("한눈에", "accent")],
     "에펨 · 개드립 · 루리웹 · 더쿠 · 네이트판 · 뽐뿌 · 클리앙 · 보배드림 … 15곳"),
    ("ios2.png", "oneultop_ios_shot2.png", "light",
     "정렬 3단 · 인기순 / 급상승 / 최신순",
     [("급상승 ", "main"), ("▲ +N", "accent"), (" · 지금 화제", "main")],
     "직전 대비 증가율·댓글 비중 점수 순 · 여러 곳에서 함께 화제인 키워드"),
    ("ios3.png", "oneultop_ios_shot3.png", "dark",
     "매트 다크 · 시스템 / 라이트 / 다크",
     [("최신순 · ", "main"), ("다크모드", "accent")],
     "방금 올라온 글부터 · 어두운 곳에서도 눈이 편한 매트 다크 테마"),
    ("ios4.png", "oneultop_ios_shot4.png", "light",
     "관심 · 차단 키워드 · 민감 숨기기",
     [("취향대로 ", "main"), ("맞춤 설정", "accent")],
     "관심 키워드는 형광펜 강조 · 차단 키워드와 정치·민감 글은 숨김"),
]


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"
    try:
        capture_raw(base)
    finally:
        srv.shutdown()

    for raw_name, out_name, theme, badge, parts, sub in SHOTS:
        raw_path = os.path.join(RAW_DIR, raw_name)
        if not os.path.exists(raw_path):
            print(f"원본 화면이 없습니다: {raw_path}", file=sys.stderr)
            sys.exit(1)
        out_path = os.path.join(OUT_DIR, out_name)
        compose_shot(raw_path, out_path, theme, badge, parts, sub)
        im = Image.open(out_path)
        if im.size != (1290, 2796):
            print(f"해상도 오류: {out_path} {im.size}", file=sys.stderr)
            sys.exit(1)
    print("iOS 스크린샷 4장 완료 — 1290×2796 실측 확인")


if __name__ == "__main__":
    main()
