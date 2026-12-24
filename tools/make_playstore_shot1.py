#!/usr/bin/env python3
"""오늘의탑 — 플레이스토어 스크린샷 1번 컷 (1080×1920) 합성.

상단 블루/인디고 헤더(Pretendard):
  배지   : 8곳 · 로그인 없음 · 광고 없이
  헤드라인: 8곳 동시 화제 한눈에
  서브   : 에펨·개드립·루리웹·더쿠·네이트판·뽐뿌·클리앙·보배드림
하단: 실제 앱 화면(390×844 @2x = 780×1688)을 깔끔한 라운드 디바이스 프레임에 합성.

사용:
  python3 tools/make_playstore_shot1.py <screen_780x1688.png> [out.png]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.abspath(os.path.join(HERE, "..", "app", "fonts"))
DEFAULT_OUT = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads", "oneultop_playstore_shot1.png"))


def font(name, size):
    """v3.6 — app/fonts 가 PretendardVariable.woff2 1파일로 통합되면서 OTF 4개가 사라졌다.
    같은 이름의 OTF 가 있으면 그대로 쓰고, 없으면 가변 TTF/시스템 한글 폰트로 대체한다."""
    path = os.path.join(FONT_DIR, name)
    if os.path.exists(path):
        return ImageFont.truetype(path, size)
    for alt in (
        os.path.join(FONT_DIR, "..", "..", "_tmp", "pretendard", "PretendardVariable.ttf"),
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
        "C:/Windows/Fonts/malgunbd.ttf",
        "/System/Library/Fonts/AppleSDGothicNeo.ttc",
    ):
        if os.path.exists(alt):
            return ImageFont.truetype(alt, size)
    raise FileNotFoundError(path)


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def build_background():
    """위는 딥 블루 → 인디고, 아래는 고른 라벤더 화이트로 부드럽게 바뀌는 세로 그라데이션."""
    stops = [
        (0, (23, 37, 84)),      # blue-950
        (150, (29, 78, 216)),   # blue-700
        (330, (67, 56, 202)),   # indigo-700
        (520, (224, 231, 255)), # indigo-100
        (H, (245, 247, 255)),
    ]
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        for i in range(len(stops) - 1):
            y0, c0 = stops[i]
            y1, c1 = stops[i + 1]
            if y0 <= y <= y1:
                t = (y - y0) / max(1, (y1 - y0))
                c = lerp(c0, c1, t)
                for x in range(W):
                    px[x, y] = c
                break
    # 은은한 원형 글로우 (헤더 좌상단·우측)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([-260, -300, 460, 380], fill=(96, 165, 250, 95))
    g.ellipse([700, -140, 1360, 460], fill=(129, 140, 248, 85))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    return img


def center_text(draw, text, cx, cy, fnt, fill, shadow=None):
    box = draw.textbbox((0, 0), text, font=fnt)
    w = box[2] - box[0]
    h = box[3] - box[1]
    x = cx - w / 2 - box[0]
    y = cy - h / 2 - box[1]
    if shadow:
        draw.text((x + 2, y + 4), text, font=fnt, fill=shadow)
    draw.text((x, y), text, font=fnt, fill=fill)
    return (x + box[0], y + box[1], x + box[2], y + box[3])


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def compose(screen_path, out_path):
    bg = build_background().convert("RGBA")
    draw = ImageDraw.Draw(bg)

    # ── 상단 헤더 문구 ──────────────────────────────────────────
    badge_font = font("Pretendard-SemiBold.otf", 27)
    badge_text = "8곳 · 로그인 없음 · 광고 없이"
    bb = draw.textbbox((0, 0), badge_text, font=badge_font)
    bw = bb[2] - bb[0]
    bh = 56
    pad_x = 26
    bx0 = (W - (bw + pad_x * 2)) // 2
    by0 = 64
    pill = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([bx0, by0, bx0 + bw + pad_x * 2, by0 + bh], radius=bh // 2,
                         fill=(255, 255, 255, 34), outline=(255, 255, 255, 120), width=2)
    bg = Image.alpha_composite(bg, pill)
    draw = ImageDraw.Draw(bg)
    center_text(draw, badge_text, W / 2, by0 + bh / 2, badge_font, (255, 255, 255, 255))

    head_font = font("Pretendard-Bold.otf", 88)
    head_y = 186
    # '한눈에' 만 옐로 포인트
    parts = [("8곳 동시 화제 ", (255, 255, 255)), ("한눈에", (255, 224, 102))]
    widths = [draw.textbbox((0, 0), t, font=head_font)[2] - draw.textbbox((0, 0), t, font=head_font)[0] for t, _ in parts]
    total_w = sum(widths)
    hx = W / 2 - total_w / 2
    asc, desc = head_font.getmetrics()
    for (t, col), w in zip(parts, widths):
        b = draw.textbbox((0, 0), t, font=head_font)
        draw.text((hx - b[0], head_y - (asc + desc) / 2 + 2), t, font=head_font, fill=col)
        hx += w

    sub_font = font("Pretendard-Medium.otf", 28)
    center_text(draw, "에펨·개드립·루리웹·더쿠·네이트판·뽐뿌·클리앙·보배드림", W / 2, 292, sub_font, (226, 232, 255, 255))

    # ── 디바이스 프레임 + 화면 ──────────────────────────────────
    screen = Image.open(screen_path).convert("RGB")
    scale = 0.9
    sw, sh = int(round(screen.width * scale)), int(round(screen.height * scale))
    screen = screen.resize((sw, sh), Image.LANCZOS)
    bezel = 14
    fw, fh = sw + bezel * 2, sh + bezel * 2
    fx, fy = (W - fw) // 2, 344

    # 부드러운 그림자
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([fx - 4, fy + 26, fx + fw + 4, fy + fh + 30], radius=92, fill=(15, 23, 42, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(34))
    bg = Image.alpha_composite(bg, shadow)

    # 프레임 본체
    frame_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame_layer)
    fd.rounded_rectangle([fx, fy, fx + fw - 1, fy + fh - 1], radius=74, fill=(10, 16, 30, 255))
    # 프레임 하이라이트 테두리
    fd.rounded_rectangle([fx + 1, fy + 1, fx + fw - 2, fy + fh - 2], radius=73, outline=(255, 255, 255, 46), width=2)
    bg = Image.alpha_composite(bg, frame_layer)

    # 화면 (라운드 마스크)
    mask = rounded_mask((sw, sh), 60)
    bg.paste(screen, (fx + bezel, fy + bezel), mask)

    # 시각적 확인용 미세 하이라이트: 화면 상단 가장자리 반사
    sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).rounded_rectangle([fx + bezel, fy + bezel, fx + bezel + sw - 1, fy + bezel + 14], radius=8,
                                            fill=(255, 255, 255, 26))
    bg = Image.alpha_composite(bg, sheen)

    out = bg.convert("RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height}) · frame top={fy} bottom={fy + fh}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    compose(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUT)
