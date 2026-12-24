#!/usr/bin/env python3
"""오늘의탑 새 앱 아이콘(오탑 · 블루-인디고) 생성기.

원본 `downloads/otop_icon_3_indigo.png` (1024×1024) 하나로 웹(PWA·파비콘)·Android(적응형·레거시)·iOS 아이콘을 만듭니다.

원본의 부드러운 블루→인디고 그라데이션은 2차 다항식으로, 흰 글자 '오탑'과 옅은 그림자는
원본에서 분리해 따로 보관합니다. 그래서 글자를 더 작게/크게 배치하거나(적응형 safe-zone,
마스커블 안전 여백) 둥근사각·원형 마스크를 씌워도 이음새 없이 원본 느낌 그대로 나옵니다.

사용: python3 tools/make_icons.py
"""
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, ".."))
WORKSPACE = os.path.abspath(os.path.join(REPO, "..", ".."))
SRC = os.path.join(WORKSPACE, "downloads", "otop_icon_3_indigo.png")
APP = os.path.join(REPO, "app")
ANDROID_RES = os.path.join(REPO, "mobile", "android", "app", "src", "main", "res")
IOS_ICON = os.path.join(REPO, "mobile", "ios", "App", "App", "Assets.xcassets", "AppIcon.appiconset", "AppIcon-512@2x.png")

WHITE = 254.5          # 원본 흰 글자 실측 평균값
SHADOW_FLOOR = 0.015   # 그라데이션 피팅 잔차(≈1/255)는 그림자로 치지 않음

# Android 밀도별 배율 (mdpi=1x)
DENSITIES = [("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2.0), ("xxhdpi", 3.0), ("xxxhdpi", 4.0)]


# ───────────────────────── 원본 분석 ─────────────────────────
def _feats(x, y, deg=2):
    return np.stack([(x ** i) * (y ** j) for i in range(deg + 1) for j in range(deg + 1 - i)], axis=-1)


class Source:
    def __init__(self, path):
        self.obs = np.asarray(Image.open(path).convert("RGB")).astype(np.float64)
        h, w, _ = self.obs.shape
        if h != w:
            raise ValueError("원본 아이콘은 정사각형이어야 합니다.")
        self.size = w
        yy, xx = np.mgrid[0:h, 0:w]
        xn = (xx + 0.5 - w / 2) / (w / 2)
        yn = (yy + 0.5 - h / 2) / (h / 2)
        F = _feats(xn, yn)

        # 1) 글자·그림자 영역을 뺀 나머지로 그라데이션을 2차 다항식으로 적합 (오차 ≈ 1/255)
        lum = self.obs.mean(axis=2)
        excl = ndimage.binary_dilation(lum > 120, iterations=14)
        self.coefs = []
        self.bg = np.zeros_like(self.obs)
        for c in range(3):
            co, *_ = np.linalg.lstsq(F[~excl], self.obs[..., c][~excl], rcond=None)
            self.coefs.append(co)
            self.bg[..., c] = F @ co

        # 2) 흰 글자 알파(0~1)와 multiplicative 그림자(0~1)
        diff = self.obs - self.bg
        wb = WHITE - self.bg
        a0 = np.clip((diff * wb).sum(axis=2) / (wb * wb).sum(axis=2), 0, 1)
        dark = np.clip(-diff.mean(axis=2) / self.bg.mean(axis=2), 0, 1)
        near = ndimage.binary_dilation(a0 > 0.02, iterations=26)
        sh = np.where(near & (a0 < 0.25), dark, 0.0)
        self.shadow = np.clip((sh - SHADOW_FLOOR) / (1 - SHADOW_FLOOR), 0, 1)

        # 3) 그림자 위에서 글자 알파를 한 번 더 정밀화
        bg_sh = self.bg * (1 - self.shadow[..., None])
        wb2 = WHITE - bg_sh
        self.alpha = np.clip(((self.obs - bg_sh) * wb2).sum(axis=2) / (wb2 * wb2).sum(axis=2), 0, 1)

        ys, xs = np.nonzero(self.alpha > 0.5)
        self.glyph_w = float(xs.max() - xs.min() + 1)   # 1024 기준 글자 폭(px)
        self.glyph_h = float(ys.max() - ys.min() + 1)
        r = np.sqrt((xs + 0.5 - w / 2) ** 2 + (ys + 0.5 - h / 2) ** 2).max()
        self.glyph_max_r_ratio = float(r / (w / 2))      # 중심→글자 최대 반지름 / 반폭
        self.glyph_cx = float((xs.min() + xs.max() + 1) / 2)
        self.glyph_cy = float((ys.min() + ys.max() + 1) / 2)

    # 원본 비율 그대로(글자 폭 = 원본 비율) 크기만 바꾼 이미지
    def resized_source(self, size):
        return Image.fromarray(np.clip(self.obs, 0, 255).astype(np.uint8)).resize((size, size), Image.Resampling.LANCZOS)

    def bg_at(self, size):
        x = (np.arange(size) + 0.5) / size * 2 - 1
        X, Y = np.meshgrid(x, x)
        F = _feats(X, Y)
        out = np.empty((size, size, 3))
        for c in range(3):
            out[..., c] = F @ self.coefs[c]
        return out

    def glyph_layers(self, size, width_frac):
        """size×size 캔버스 중앙에 글자 폭이 width_frac×size가 되도록 글자 알파·그림자 알파를 놓는다."""
        scale = (width_frac * size) / self.glyph_w
        inner = max(4, int(round(self.size * scale)))
        a = np.asarray(Image.fromarray(self.alpha.astype(np.float32), mode="F").resize((inner, inner), Image.Resampling.LANCZOS), dtype=np.float64)
        sh = np.asarray(Image.fromarray(self.shadow.astype(np.float32), mode="F").resize((inner, inner), Image.Resampling.LANCZOS), dtype=np.float64)
        a = np.clip(a, 0, 1)
        sh = np.clip(sh, 0, 1)

        canvas_a = np.zeros((size, size))
        canvas_sh = np.zeros((size, size))
        # 원본 글자 무게중심을 캔버스 중앙에 맞춘다 (원본도 중심과 0.5px 이내)
        cx = size / 2 + (self.glyph_cx - self.size / 2) * scale
        cy = size / 2 + (self.glyph_cy - self.size / 2) * scale
        x0 = int(round(cx - inner / 2))
        y0 = int(round(cy - inner / 2))
        # 캔버스 밖으로 나가는 부분은 잘라서 붙인다
        sx0, sy0 = max(0, -x0), max(0, -y0)
        dx0, dy0 = max(0, x0), max(0, y0)
        w = min(inner - sx0, size - dx0)
        h = min(inner - sy0, size - dy0)
        if w > 0 and h > 0:
            canvas_a[dy0:dy0 + h, dx0:dx0 + w] = a[sy0:sy0 + h, sx0:sx0 + w]
            canvas_sh[dy0:dy0 + h, dx0:dx0 + w] = sh[sy0:sy0 + h, sx0:sx0 + w]
        return canvas_a, canvas_sh


# ───────────────────────── 렌더링 ─────────────────────────
def shape_mask(size, shape, ss=4):
    if shape == "square":
        return np.ones((size, size))
    big = size * ss
    img = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(img)
    if shape == "circle":
        d.ellipse([0, 0, big - 1, big - 1], fill=255)
    elif shape == "rounded":
        r = 0.225 * big  # 레거시 런처 아이콘 둥근 모서리 (iOS/원본 앱 타일과 비슷한 톤)
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=r, fill=255)
    else:
        raise ValueError(shape)
    return np.asarray(img.resize((size, size), Image.Resampling.LANCZOS), dtype=np.float64) / 255.0


def render_icon(src, size, width_frac, shape="square"):
    """그라데이션 배경 + 흰 글자 + 그림자. 투명 모서리가 있는 모양은 RGBA."""
    bg = src.bg_at(size)
    a, sh = src.glyph_layers(size, width_frac)
    base = bg * (1 - sh[..., None])
    out = base * (1 - a[..., None]) + WHITE * a[..., None]
    out = np.clip(out, 0, 255)
    if shape == "square":
        return Image.fromarray(out.round().astype(np.uint8), "RGB")
    mask = shape_mask(size, shape)
    alpha = np.clip(np.round(mask * 255), 0, 255).astype(np.uint8)
    rgba = np.dstack([out.round().astype(np.uint8), alpha])
    return Image.fromarray(rgba, "RGBA")


def render_foreground(src, size, width_frac):
    """Android 적응형 아이콘 foreground 레이어: 투명 바탕 위 흰 글자 + 검정 그림자."""
    a, sh = src.glyph_layers(size, width_frac)
    out_a = a + sh * (1 - a)
    # premultiplied 색 = 흰색*a (검정 그림자는 0) → 언프리멀티플라이
    rgb = np.zeros((size, size, 3))
    nz = out_a > 1e-6
    rgb[nz] = (WHITE * a[nz] / out_a[nz])[:, None]
    rgba = np.dstack([np.clip(rgb, 0, 255).round().astype(np.uint8), np.clip(out_a * 255, 0, 255).round().astype(np.uint8)])
    return Image.fromarray(rgba, "RGBA")


def save_png(img, path, optimize=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=optimize)


def write_ico(size_to_img, path):
    """PNG 페이로드를 담은 멀티 사이즈 .ico (16·32·48). Pillow 리사이즈 품질에 기대지 않고 직접 조립한다."""
    entries = []
    blobs = []
    for size in sorted(size_to_img):
        img = size_to_img[size]
        import io
        buf = io.BytesIO()
        img.save(buf, "PNG", optimize=True)
        blobs.append((size, buf.getvalue()))
    header = struct.pack("<HHH", 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    table = b""
    for size, data in blobs:
        w = 0 if size >= 256 else size
        h = 0 if size >= 256 else size
        table += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    with open(path, "wb") as f:
        f.write(header + table + b"".join(d for _, d in blobs))


# ───────────────────────── main ─────────────────────────
def main():
    src = Source(SRC)
    print(f"원본 {src.size}² · 글자 {src.glyph_w:.0f}×{src.glyph_h:.0f}px (폭 {src.glyph_w / src.size * 100:.1f}%) · 최대반지름/반폭 {src.glyph_max_r_ratio:.3f}")
    done = []

    # ── 1. 웹 (app/) ──────────────────────────────────────────
    for name, size in [("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32.png", 32)]:
        p = os.path.join(APP, "icons", name)
        save_png(src.resized_source(size), p)
        done.append((p, f"{size}×{size} 원본 비율 리사이즈"))

    # 마스커블: 원형 마스크(지름 80%) 안에 글자가 여유 있게 들어오도록 글자 폭 54%로 줄여 중앙 배치
    MASKABLE_FRAC = 0.54
    p = os.path.join(APP, "icons", "icon-maskable-512.png")
    save_png(render_icon(src, 512, MASKABLE_FRAC, "square"), p)
    done.append((p, f"512×512 full-bleed · 글자 폭 {MASKABLE_FRAC * 100:.0f}%"))

    # favicon.ico (16·32·48) — 원본 비율 유지, 각 크기에 맞춰 직접 LANCZOS
    ico_sizes = {s: src.resized_source(s) for s in (16, 32, 48)}
    p = os.path.join(APP, "favicon.ico")
    write_ico(ico_sizes, p)
    done.append((p, "16·32·48 멀티사이즈 ICO"))

    # ── 2. iOS (1024, 알파 없음) ───────────────────────────────
    save_png(src.resized_source(1024), IOS_ICON, optimize=True)
    done.append((IOS_ICON, "1024×1024 RGB (알파 없음)"))

    # ── 3. Android ───────────────────────────────────────────
    # 적응형: 배경 108dp 그라데이션 + foreground 108dp 흰 글자(투명 바탕) — 안전 원(지름 66dp) 안에 들어오게 글자 폭 50%
    FG_FRAC = 0.50
    LEGACY_FRAC = 0.58
    ROUND_FRAC = 0.55
    for dens, scale in DENSITIES:
        d = os.path.join(ANDROID_RES, f"mipmap-{dens}")
        legacy_px = int(round(48 * scale))
        layer_px = int(round(108 * scale))
        save_png(render_icon(src, legacy_px, LEGACY_FRAC, "rounded"), os.path.join(d, "ic_launcher.png"))
        save_png(render_icon(src, legacy_px, ROUND_FRAC, "circle"), os.path.join(d, "ic_launcher_round.png"))
        save_png(render_foreground(src, layer_px, FG_FRAC), os.path.join(d, "ic_launcher_foreground.png"))
        bg = Image.fromarray(np.clip(src.bg_at(layer_px), 0, 255).round().astype(np.uint8), "RGB")
        save_png(bg, os.path.join(d, "ic_launcher_bg.png"))
    done.append((os.path.join(ANDROID_RES, "mipmap-*"), "ic_launcher(둥근사각) · ic_launcher_round(원) · ic_launcher_foreground · ic_launcher_bg (5밀도)"))

    # ── 안전 여백 자동 점검 ───────────────────────────────────
    r_ratio = src.glyph_max_r_ratio
    maskable_r = r_ratio * (MASKABLE_FRAC / (src.glyph_w / src.size))   # 반폭 대비 글자 최대 반지름
    fg_r_dp = r_ratio * (FG_FRAC / (src.glyph_w / src.size)) * 54.0    # 108dp 캔버스 반지름 54dp 기준
    checks = [
        ("web icon-512/192/apple-touch (원본 60.2% 글자)", r_ratio, "여백 OK (글자 폭 60%)"),
        ("maskable-512 (원형 지름 80% = 반폭 0.80 기준)", maskable_r, "안전 원 0.80"),
        ("Android 적응형 foreground (안전 원 지름 66dp = 반지름 33dp)", fg_r_dp / 54.0, "33dp/54dp = 0.611"),
    ]
    print("\n[안전 여백 점검]")
    for label, ratio, limit in checks:
        print(f"  · {label}: 최대 반지름 {ratio:.3f} / 허용 {limit}")
    if maskable_r >= 0.80:
        sys.exit(f"maskable 안전 여백 부족: {maskable_r:.3f} ≥ 0.80")
    if fg_r_dp >= 33.0:
        sys.exit(f"적응형 foreground 안전 여백 부족: {fg_r_dp:.1f}dp ≥ 33dp")
    print(f"  → PASS: maskable 최대 반지름 {maskable_r * 100:.1f}% (안전 80%) · 적응형 글자 최대 반지름 {fg_r_dp:.1f}dp (안전 33dp)")

    print("\n[생성 완료]")
    for path, note in done:
        print(f"  · {os.path.relpath(path, REPO)} — {note}")


if __name__ == "__main__":
    main()
