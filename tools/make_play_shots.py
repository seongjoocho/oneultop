#!/usr/bin/env python3
"""오늘의탑 — Google Play 등록 에셋 합성 (v1.0 · 14곳).

  downloads/oneultop_play_shot1.png  1080×1920  라이트 기본 홈   · '14곳 인기글 한눈에'
  downloads/oneultop_play_shot2.png  1080×1920  매트 다크 홈     · '눈 편한 다크모드'
  downloads/oneultop_play_shot3.png  1080×1920  여러 곳 화제 펼침 · '지금 여러 곳에서 화제'
  downloads/oneultop_play_shot4.png  1080×1920  최근 본 글       · '로그인 없이 바로 보기'
  downloads/oneultop_feature_1024x500.png  피처 그래픽 (오탑 아이콘 + 오늘의탑 + 미니 칩)

원본 화면(780×1688)은 tools/capture_play_shots.py 가 work/oneultop/_tmp/play_raw/ 에 저장한다.
한글 폰트: Pretendard OTF(워크스페이스 .fonts) → 시스템 한글 폰트 순으로 찾는다.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
FW, FH = 1024, 500
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
WS = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
RAW_DIR = os.path.join(ROOT, "_tmp", "play_raw")
OUT_DIR = os.path.join(WS, "downloads")
ICON_PATH = os.path.join(ROOT, "app", "icons", "icon-512.png")

FONT_DIRS = [
    os.path.join(ROOT, "app", "fonts"),
    os.path.join(WS, ".fonts"),
    "/usr/share/fonts/pickle-hwp",
    "/usr/share/fonts/truetype/noto",
]
FONT_FILES = {
    "regular": ["Pretendard-Regular.otf", "NotoSansCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"],
    "medium": ["Pretendard-Medium.otf", "NotoSansCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"],
    "semibold": ["Pretendard-SemiBold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
    "bold": ["Pretendard-Bold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
    "extrabold": ["Pretendard-ExtraBold.otf", "Pretendard-Bold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
}


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    raise FileNotFoundError(f"한글 폰트를 찾지 못했습니다 ({weight})")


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


def build_shot_background(theme):
    if theme == "dark":
        stops = [(0, (5, 7, 13)), (150, (15, 23, 42)), (360, (30, 27, 75)), (540, (11, 15, 25)), (H, (11, 15, 25))]
        glows = [(76, 125, 255, 70), (124, 58, 237, 66)]
    else:
        stops = [(0, (23, 37, 84)), (150, (29, 78, 216)), (330, (67, 56, 202)), (520, (224, 231, 255)), (H, (245, 247, 255))]
        glows = [(96, 165, 250, 95), (129, 140, 248, 85)]
    img = vertical_gradient(W, H, stops)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([-260, -300, 460, 380], fill=glows[0])
    g.ellipse([700, -140, 1360, 460], fill=glows[1])
    glow = glow.filter(ImageFilter.GaussianBlur(90))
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


def draw_pill(draw, x, y, text, fnt, h, pad_x, fill, outline, text_fill, width=2):
    bb = draw.textbbox((0, 0), text, font=fnt)
    tw = bb[2] - bb[0]
    w = int(tw + pad_x * 2)
    layer = Image.new("RGBA", draw.im.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=fill, outline=outline, width=width)
    return layer, w


def compose_shot(raw_path, out_path, theme, badge, parts, sub, accent=(255, 224, 102)):
    bg = build_shot_background(theme)
    text_main = (255, 255, 255)

    # ── 배지 필 (상단 중앙) ─────────────────────────────────────
    badge_font = font("semibold", 26)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = probe.textbbox((0, 0), badge, font=badge_font)
    bw = bb[2] - bb[0]
    bh = 54
    bx0 = int((W - (bw + 52)) // 2)
    by0 = 56
    if theme == "dark":
        bfill, bout = (255, 255, 255, 18), (150, 175, 255, 110)
    else:
        bfill, bout = (255, 255, 255, 34), (255, 255, 255, 120)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([bx0, by0, bx0 + bw + 52, by0 + bh], radius=bh // 2, fill=bfill, outline=bout, width=2)
    bg = Image.alpha_composite(bg, layer)
    draw = ImageDraw.Draw(bg)
    center_text(draw, badge, W / 2, by0 + bh / 2, badge_font, (255, 255, 255, 255))

    # ── 헤드라인 ─────────────────────────────────────────────────
    size = 86
    while size > 48:
        head_font = font("bold", size)
        widths = [draw.textbbox((0, 0), t, font=head_font)[2] - draw.textbbox((0, 0), t, font=head_font)[0] for t, _ in parts]
        if sum(widths) <= 980:
            break
        size -= 2
    head_y = 172
    hx = W / 2 - sum(widths) / 2
    asc, desc = head_font.getmetrics()
    for (t, col), w in zip(parts, widths):
        b = draw.textbbox((0, 0), t, font=head_font)
        fill = accent if col == "accent" else text_main
        draw.text((hx - b[0], head_y - (asc + desc) / 2 + 2), t, font=head_font, fill=fill)
        hx += w

    sub_font = font("medium", 27)
    sub_col = (190, 202, 232) if theme == "dark" else (226, 232, 255)
    center_text(draw, sub, W / 2, 276, sub_font, sub_col)

    # ── 디바이스 프레임 + 화면 ───────────────────────────────────
    screen = Image.open(raw_path).convert("RGB")
    scale = 0.9
    sw, sh = int(round(screen.width * scale)), int(round(screen.height * scale))
    screen = screen.resize((sw, sh), Image.LANCZOS)
    bezel = 14
    fw, fh = sw + bezel * 2, sh + bezel * 2
    fx, fy = (W - fw) // 2, 330

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([fx - 4, fy + 26, fx + fw + 4, fy + fh + 30], radius=92, fill=(15, 23, 42, 130 if theme == "light" else 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(34))
    bg = Image.alpha_composite(bg, shadow)

    frame_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame_layer)
    frame_fill = (7, 10, 20, 255) if theme == "dark" else (10, 16, 30, 255)
    edge = (150, 175, 255, 80) if theme == "dark" else (255, 255, 255, 46)
    fd.rounded_rectangle([fx, fy, fx + fw - 1, fy + fh - 1], radius=74, fill=frame_fill)
    fd.rounded_rectangle([fx + 1, fy + 1, fx + fw - 2, fy + fh - 2], radius=73, outline=edge, width=2)
    bg = Image.alpha_composite(bg, frame_layer)

    mask = rounded_mask((sw, sh), 60)
    bg.paste(screen, (fx + bezel, fy + bezel), mask)

    sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).rounded_rectangle([fx + bezel, fy + bezel, fx + bezel + sw - 1, fy + bezel + 14], radius=8, fill=(255, 255, 255, 26))
    bg = Image.alpha_composite(bg, sheen)

    out = bg.convert("RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height})")


def make_feature(out_path):
    """피처 그래픽 1024×500 — 블루·인디고 그라데이션 + 오탑 둥근 아이콘 + 오늘의탑 + 미니 칩."""
    # 대각선 그라데이션
    stops = [(0.0, (23, 37, 84)), (0.34, (29, 78, 216)), (0.66, (55, 48, 163)), (1.0, (67, 56, 202))]
    img = Image.new("RGB", (FW, FH))
    px = img.load()
    for y in range(FH):
        for x in range(FW):
            t = (x / FW) * 0.55 + (y / FH) * 0.45
            for i in range(len(stops) - 1):
                t0, c0 = stops[i]
                t1, c1 = stops[i + 1]
                if t0 <= t <= t1:
                    px[x, y] = lerp(c0, c1, (t - t0) / (t1 - t0))
                    break
    bg = img.convert("RGBA")

    # 은은한 글로우
    glow = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([640, -260, 1220, 260], fill=(129, 140, 248, 95))
    g.ellipse([-180, 260, 360, 700], fill=(96, 165, 250, 80))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    bg = Image.alpha_composite(bg, glow)

    # ── 오탑 둥근 아이콘 ─────────────────────────────────────────
    icon_size, icon_x, icon_y = 190, 64, (FH - 190) // 2
    icon = Image.open(ICON_PATH).convert("RGBA").resize((icon_size, icon_size), Image.LANCZOS)
    # 그림자
    sh_layer = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    ImageDraw.Draw(sh_layer).rounded_rectangle([icon_x + 4, icon_y + 12, icon_x + icon_size + 4, icon_y + icon_size + 14], radius=44, fill=(5, 10, 30, 150))
    sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(14))
    bg = Image.alpha_composite(bg, sh_layer)
    imask = rounded_mask((icon_size, icon_size), 44)
    bg.paste(icon, (icon_x, icon_y), imask)
    # 아이콘 테두리 하이라이트
    rim = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle([icon_x, icon_y, icon_x + icon_size - 1, icon_y + icon_size - 1], radius=44, outline=(255, 255, 255, 70), width=2)
    bg = Image.alpha_composite(bg, rim)

    draw = ImageDraw.Draw(bg)
    tx = icon_x + icon_size + 40

    # ── 타이틀 "오늘의탑" ────────────────────────────────────────
    title_font = font("extrabold", 88)
    tb = draw.textbbox((0, 0), "오늘의탑", font=title_font)
    draw.text((tx - tb[0], 108 - tb[1]), "오늘의탑", font=title_font, fill=(255, 255, 255, 255))

    # ── 서브 "14곳 커뮤니티 인기글 한눈에" ───────────────────────
    sub_font = font("semibold", 43)
    parts = [("14곳 커뮤니티 인기글 ", (226, 232, 255)), ("한눈에", (255, 224, 102))]
    sx = tx
    sy = 232
    for t, col in parts:
        b = draw.textbbox((0, 0), t, font=sub_font)
        draw.text((sx - b[0], sy - b[1]), t, font=sub_font, fill=col + (255,))
        sx += b[2] - b[0]

    # ── 미니 칩: 로그인 0 · 정치 숨김 · 다크모드 ─────────────────
    chip_font = font("semibold", 25)
    chips = ["로그인 0", "정치 숨김", "다크모드"]
    cx, cy, ch, gap = tx, 316, 46, 12
    for text in chips:
        bb = draw.textbbox((0, 0), text, font=chip_font)
        tw = bb[2] - bb[0]
        cw = int(tw + 40)
        layer = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=ch // 2, fill=(255, 255, 255, 30), outline=(255, 255, 255, 120), width=2)
        bg = Image.alpha_composite(bg, layer)
        draw = ImageDraw.Draw(bg)
        center_text(draw, text, cx + cw / 2, cy + ch / 2, chip_font, (255, 255, 255, 255))
        cx += cw + gap

    out = bg.convert("RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height})")


SHOTS = [
    ("shot1.png", "oneultop_play_shot1.png", "light",
     "14곳 · 로그인 없음 · 정치 숨김",
     [("14곳 인기글 ", "main"), ("한눈에", "accent")],
     "에펨 · 개드립 · 루리웹 · 더쿠 · 네이트판 · 뽐뿌 · 클리앙 · 보배드림 … 14곳"),
    ("shot2.png", "oneultop_play_shot2.png", "dark",
     "매트 다크 · 시스템 / 라이트 / 다크",
     [("눈 편한 ", "main"), ("다크모드", "accent")],
     "어두운 곳에서도 눈이 편한 매트 다크 테마"),
    ("shot3.png", "oneultop_play_shot3.png", "light",
     "여러 곳에서 함께 뜬 키워드",
     [("지금 여러 곳에서 ", "main"), ("화제", "accent")],
     "키워드를 누르면 그 이야기만 모아서 보여 줘요"),
    ("shot4.png", "oneultop_play_shot4.png", "light",
     "로그인 · 가입 없이 바로",
     [("로그인 없이 ", "main"), ("바로 보기", "accent")],
     "최근 본 글을 저장함에서 다시 열어 봐요"),
]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for raw_name, out_name, theme, badge, parts, sub in SHOTS:
        raw_path = os.path.join(RAW_DIR, raw_name)
        if not os.path.exists(raw_path):
            print(f"원본 화면이 없습니다: {raw_path} — 먼저 tools/capture_play_shots.py 를 실행하세요.", file=sys.stderr)
            sys.exit(1)
        compose_shot(raw_path, os.path.join(OUT_DIR, out_name), theme, badge, parts, sub)
    make_feature(os.path.join(OUT_DIR, "oneultop_feature_1024x500.png"))


if __name__ == "__main__":
    main()
