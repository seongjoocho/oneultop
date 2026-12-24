#!/usr/bin/env python3
"""오늘의탑 v4.0 미리보기 캡처 + 핵심 자동 검증 (390×844 @2x).

v4.0 = 애플·토스 미니멀 리디자인 + 캡슐형 플로팅 글래스 독 + 칩 바 '전체' 맨 앞 복귀 + ∨ 3열 시트

캡처 (downloads/)
  oneultop_preview_v40_light.png   라이트 홈 — 무테두리 리스트 · 틴트 1위 · 플로팅 글래스 독
  oneultop_preview_v40_dark.png    다크 홈 — 매트 다크 #0F1115 · 글래스 독
  oneultop_preview_v40_sheet.png   ∨ 3열 전체 커뮤니티 선택 바텀시트

검증 항목
  1) 색 토큰 — 라이트/다크 WCAG 4.5:1+ 실측 · 순백/순흑/원색 금지 · --accent 1색
  2) 무테두리 리스트 — 카드 border 0 · box-shadow none · 1px 인셋 구분선 · 패딩 14/20
  3) 1위 히어로 — 은은한 틴트(라이트 #ECEFF5 · 다크 #161A24) · 라운드 14 · 테두리/그림자 0 · 20px/700
  4) 사이트 컬러 점(.site-dot)·좌측 색 바(.accent-2/3) 제거 · 12px 무채색 텍스트 배지
  5) 액션 ⋮ 1개 + 롱프레스(500ms) 액션 시트(공유·저장·숨기기·신고) · 기능 동작 보존
  6) 첫 화면 노이즈 다이어트 — 스위치 바·최근 본 글 바 없음 (설정 시트·저장함으로 이동)
  7) '전체' 칩 클릭 → 칩 바 맨 앞 복귀 · ∨ → 3열 그리드 15칸(전체+14) · 선택 시 자동 닫힘
  8) 캡슐형 글래스 독 — radius 9999px · max-width 340 · blur(22px) saturate(180%) · 광고 슬롯 겹침 0
  9) 화제 스트립 라벨 '지금 화제' (카드 배지 'N곳 화제' 유지)
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8802
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []

INIT_JS = """
window.__opened = [];
window.__mailto = null;
window.__copied = null;
window.open = (url) => { window.__opened.push(String(url)); return null; };
try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {}
try {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async (t) => { window.__copied = String(t); } },
    configurable: true,
  });
} catch (e) {}
const __origClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (this.href && String(this.href).startsWith('mailto:')) { window.__mailto = this.href; return; }
  return __origClick.apply(this, arguments);
};
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href^="mailto:"]');
  if (a) e.preventDefault();
}, true);
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""

STATE_JS = """() => {
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height)}; };
  const cs = (e, prop) => e ? getComputedStyle(e)[prop] : null;
  const root = getComputedStyle(document.documentElement);
  const hero = document.querySelector('.feed > .card.hero');
  const heroTitle = hero ? hero.querySelector('.card-title') : null;
  const first = document.querySelector('.feed > .card:not(.hero)');
  const dock = document.getElementById('dock');
  const ad = document.getElementById('adBanner');
  const trendLabel = document.querySelector('.trend-label');
  const chipsEl = document.getElementById('siteChips');
  return {
    theme: document.documentElement.dataset.theme || null,
    vars: {
      bg: root.getPropertyValue('--bg').trim(), card: root.getPropertyValue('--card').trim(), line: root.getPropertyValue('--line').trim(),
      text: root.getPropertyValue('--text').trim(), sub: root.getPropertyValue('--sub').trim(), accent: root.getPropertyValue('--accent').trim(),
    },
    bodyBg: cs(document.body, 'backgroundColor'),
    appBg: cs(document.querySelector('.app'), 'backgroundColor'),
    cards: document.querySelectorAll('.feed > .card').length,
    hero: !!hero,
    heroBg: cs(hero, 'backgroundColor'), heroRadius: cs(hero, 'borderRadius'), heroShadow: cs(hero, 'boxShadow'),
    heroBorder: hero ? cs(hero, 'borderTopWidth') : null,
    heroTitleSize: cs(heroTitle, 'fontSize'), heroTitleWeight: cs(heroTitle, 'fontWeight'), heroTitleColor: cs(heroTitle, 'color'),
    heroLive: hero ? hero.querySelector('.hero-live')?.textContent.trim() : null,
    heroLiveColor: hero ? cs(hero.querySelector('.hero-live'), 'color') : null,
    cardBorder: first ? cs(first, 'borderTopWidth') : null,
    cardShadow: first ? cs(first, 'boxShadow') : null,
    cardPadding: first ? cs(first, 'paddingTop') + ' ' + cs(first, 'paddingRight') : null,
    cardRadius: first ? cs(first, 'borderTopLeftRadius') : null,
    cardBg: first ? cs(first, 'backgroundColor') : null,
    cardDivider: first ? getComputedStyle(first, '::after').height + ' ' + getComputedStyle(first, '::after').left : null,
    siteDots: [...document.querySelectorAll('.feed .site-dot')].filter((e) => getComputedStyle(e).display !== 'none').length,
    siteBadge: (() => { const b = document.querySelector('.feed .meta-site'); return b ? {text: b.textContent.trim(), size: cs(b, 'fontSize'), weight: cs(b, 'fontWeight'), bg: cs(b, 'backgroundColor'), color: cs(b, 'color')} : null; })(),
    accentBars: document.querySelectorAll('.feed .card.accent-2, .feed .card.accent-3').length,
    actBtns: document.querySelectorAll('.feed .card .act-btn').length,
    shareBmBtns: document.querySelectorAll('.feed .card [data-action="share"], .feed .card [data-action="bookmark"]').length,
    cardMenu: document.querySelectorAll('.card-menu').length,
    metaSample: document.querySelector('.feed .card.hero .card-meta')?.textContent.trim() || '',
    metaFont: cs(document.querySelector('.feed .card.hero .card-meta'), 'fontSize'),
    metaColor: cs(document.querySelector('.feed .card.hero .card-meta'), 'color'),
    hotNumColor: (() => { const h = document.querySelector('.feed .meta-num.is-hot'); return h ? cs(h, 'color') + ' / ' + cs(h, 'fontWeight') : null; })(),
    rankTopColor: cs(document.querySelector('.feed .rank.r-top'), 'color'),
    rankOtherColor: cs(document.querySelector('.feed .rank:not(.r-top)'), 'color'),
    headerFilterRow: !!document.querySelector('.header .filter-row, .header #hideSensitive, .header .switch-row'),
    headerRecentBar: !!document.querySelector('.header .recent-bar, .feed .recent-bar'),
    hideSensInSet: !!document.querySelector('#setExtras #hideSensitive'),
    hideSensDefault: document.getElementById('hideSensitive')?.checked,
    savedToolsHidden: document.getElementById('savedTools').hidden,
    trendLabel: trendLabel ? trendLabel.textContent.trim() : null,
    trendBlockLabel: document.querySelector('.trend-block')?.getAttribute('aria-label') || null,
    trendChips: [...document.querySelectorAll('.trend-chip')].map((c) => c.textContent.trim()),
    crossChips: [...document.querySelectorAll('.feed .meta-cross')].slice(0, 3).map((c) => c.textContent.trim()),
    chips: [...document.querySelectorAll('#siteChips .chip')].map((c) => ({site: c.dataset.site, text: c.textContent.trim(), active: c.classList.contains('is-active'), dot: !!c.querySelector('.chip-dot')})),
    chipsScrollLeft: chipsEl ? Math.round(chipsEl.scrollLeft) : null,
    chipsMore: !!document.getElementById('siteSheetBtn'),
    tabActive: document.querySelector('.tab.is-active')?.dataset.tab || null,
    tabLabels: [...document.querySelectorAll('.tab')].map((b) => b.textContent.trim()),
    tabLabelSize: cs(document.querySelector('.tab-label'), 'fontSize'),
    tabActiveColor: cs(document.querySelector('.tab.is-active'), 'color'),
    dock: dock ? { ...rect(dock), radius: cs(dock, 'borderTopLeftRadius'), bg: cs(dock, 'backgroundColor'), blur: cs(dock, 'backdropFilter') || cs(dock, 'webkitBackdropFilter'), border: cs(dock, 'borderTopColor'), shadow: cs(dock, 'boxShadow'), pos: cs(dock, 'position') } : null,
    ad: ad ? { ...rect(ad), display: cs(ad, 'display') } : null,
    adInner: (() => { const i = document.querySelector('.ad-banner-inner'); return i ? {bg: cs(i, 'backgroundColor'), blur: cs(i, 'backdropFilter') || cs(i, 'webkitBackdropFilter')} : null; })(),
    tabbarBg: cs(document.getElementById('tabbar'), 'backgroundColor'),
    sheetOpen: document.getElementById('siteSheet').classList.contains('is-open'),
    sheetHidden: document.getElementById('siteSheet').hidden,
    gridCells: [...document.querySelectorAll('#siteGrid .site-cell')].map((c) => ({text: c.textContent.trim(), on: c.classList.contains('is-on')})),
    gridCols: (() => { const g = document.getElementById('siteGrid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0; })(),
    actionOpen: document.getElementById('actionSheet').classList.contains('is-open'),
    actionHidden: document.getElementById('actionSheet').hidden,
    actionTitle: document.getElementById('actionTitle').textContent.trim(),
    actionItems: [...document.querySelectorAll('#actionSheet .action-item')].map((b) => b.textContent.trim()),
    actionBookmark: document.querySelector('#actionSheet [data-sheet-action="bookmark"]')?.textContent.trim() || null,
    saved: JSON.parse(localStorage.getItem('oneultop.saved.v1') || '[]').length,
    hidden: JSON.parse(localStorage.getItem('oneultop.hidden.v1') || '[]').length,
    opened: window.__opened.slice(),
    copied: window.__copied,
    mailto: window.__mailto,
    toast: document.getElementById('toast').textContent.trim(),
    settingsOpen: document.getElementById('onboarding').classList.contains('is-open'),
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rel_lum(rgb):
    def f(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrast(a, b):
    la, lb = rel_lum(a), rel_lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def rgb_str(s):
    m = re.match(r"rgba?\((\d+),\s*(\d+),\s*(\d+)", s or "")
    return tuple(int(x) for x in m.groups()) if m else None


def new_context(browser, **kw):
    opts = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    opts.update(kw)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_JS)
    return ctx


def wait_ready(page):
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(1350)  # 스플래시(0.95초) 종료 + 스태거


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 라이트 홈 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        s = page.evaluate(STATE_JS)

        # 1) 컬러 토큰 · 대비 실측
        check("1a 라이트 토큰", s["vars"]["bg"].upper() == "#F6F7F9" and s["vars"]["card"].upper() == "#FCFCFE" and s["vars"]["line"].upper() == "#E5E8EE"
              and s["vars"]["text"].upper() == "#1F2430" and s["vars"]["sub"].upper() == "#6B7280" and s["vars"]["accent"].upper() == "#4F6BBA", str(s["vars"]))
        c_text = contrast(hex_to_rgb("#1F2430"), hex_to_rgb("#F6F7F9"))
        c_sub = contrast(hex_to_rgb("#6B7280"), hex_to_rgb("#F6F7F9"))
        c_acc = contrast(hex_to_rgb("#4F6BBA"), hex_to_rgb("#F6F7F9"))
        check("1b 라이트 대비 WCAG 4.5:1+ 실측", c_text >= 4.5 and c_sub >= 4.5 and c_acc >= 4.5, f"text {c_text:.2f} · sub {c_sub:.2f} · accent {c_acc:.2f}")
        check("1c 순백(#FFFFFF)·순흑(#000) 아님 — body 배경 = #F6F7F9", s["bodyBg"] == "rgb(246, 247, 249)" and s["cardBg"] == "rgba(0, 0, 0, 0)", f"body={s['bodyBg']} cardRow={s['cardBg']}")

        # 2) 무테두리 리스트
        check("2a 일반 행 무테두리(테두리 0 · 그림자 없음 · 라운드 0)", s["cardBorder"] == "0px" and s["cardShadow"] == "none" and s["cardRadius"] == "0px", f'border={s["cardBorder"]} shadow={s["cardShadow"]} radius={s["cardRadius"]}')
        check("2b 행 패딩 상하 14px · 좌우 20px", s["cardPadding"] == "14px 20px", str(s["cardPadding"]))
        check("2c 1px 인셋 구분선(좌우 20px)", s["cardDivider"].startswith("1px 20px"), str(s["cardDivider"]))

        # 3) 1위 히어로 틴트
        check("3a 1위 히어로 = 은은한 틴트 #ECEFF5 · 라운드 14px · 테두리/그림자 0", s["hero"] and s["heroBg"] == "rgb(236, 239, 245)" and s["heroRadius"] == "14px" and s["heroShadow"] == "none" and s["heroBorder"] == "0px", f'bg={s["heroBg"]} r={s["heroRadius"]} sh={s["heroShadow"]} b={s["heroBorder"]}')
        check("3b 1위 제목 20px/700 본문색(--text) · 지금 1위 라벨 --accent", s["heroTitleSize"] == "20px" and s["heroTitleWeight"] == "700" and s["heroTitleColor"] == "rgb(31, 36, 48)" and s["heroLive"] == "지금 1위" and s["heroLiveColor"] == "rgb(79, 107, 186)", f'{s["heroTitleSize"]}/{s["heroTitleWeight"]} {s["heroTitleColor"]} live={s["heroLive"]} {s["heroLiveColor"]}')

        # 4) 사이트 무채색 배지 · 색 바/점 제거
        check("4a 사이트 컬러 점 0 · 좌측 색 바 0", s["siteDots"] == 0 and s["accentBars"] == 0, f'dots={s["siteDots"]} bars={s["accentBars"]}')
        sb = s["siteBadge"] or {}
        check("4b 사이트 배지 = 무채색 12px 텍스트(600)", sb.get("size") == "12px" and sb.get("weight") == "600" and sb.get("bg") == "rgba(0, 0, 0, 0)" and sb.get("color") == "rgb(107, 114, 128)", str(sb))
        check("4c 메타 한 줄 = 에펨 · … · 댓글 N (12.5px --sub · 댓글 강조 --accent)", s["metaSample"].startswith("에펨 · ") and "댓글 244" in s["metaSample"] and s["metaFont"] == "12.5px" and s["metaColor"] == "rgb(107, 114, 128)", f'{s["metaSample"]} | {s["metaFont"]} {s["metaColor"]}')
        check("4d HOT 댓글 숫자 = --accent 700", s["hotNumColor"] and s["hotNumColor"].startswith("rgb(79, 107, 186)") and s["hotNumColor"].endswith("700"), str(s["hotNumColor"]))
        check("4e 1~3위 순위 숫자 --accent · 4위 이하 무채색", s["rankTopColor"] == "rgb(79, 107, 186)" and s["rankOtherColor"] != "rgb(79, 107, 186)", f'{s["rankTopColor"]} / {s["rankOtherColor"]}')

        # 5) 액션 버튼 1개(⋮) + 롱프레스
        check("5a 카드당 액션 버튼 1개(⋮) · 공유/저장 버튼·팝업 메뉴 없음", s["actBtns"] == s["cards"] and s["shareBmBtns"] == 0 and s["cardMenu"] == 0, f'act={s["actBtns"]} cards={s["cards"]} shareBm={s["shareBmBtns"]} menu={s["cardMenu"]}')
        page.evaluate("() => document.querySelectorAll('.feed > .card .more-btn')[5].click()")
        page.wait_for_timeout(420)
        a1 = page.evaluate(STATE_JS)
        check("5b ⋮ → 액션 시트(공유·저장·이 글 숨기기·신고하기)", a1["actionOpen"] and a1["actionItems"] == ["공유", "저장", "이 글 숨기기", "신고하기"] and a1["actionTitle"] != "", f'{a1["actionItems"]} / {a1["actionTitle"][:24]}')
        page.evaluate("() => document.querySelector('#actionSheet [data-sheet-action=\"bookmark\"]').click()")
        page.wait_for_timeout(450)
        a2 = page.evaluate(STATE_JS)
        check("5c 액션 시트 '저장' → 저장함에 담김(NEW로 바뀜)", a2["saved"] == 1 and a2["actionHidden"] and a2["toast"] == "저장함에 담았어요", f'saved={a2["saved"]} hidden={a2["actionHidden"]} toast={a2["toast"]}')
        # 다시 열면 '저장 취소'
        page.evaluate("() => document.querySelectorAll('.feed > .card .more-btn')[5].click()")
        page.wait_for_timeout(380)
        a3 = page.evaluate(STATE_JS)
        check("5d 이미 저장한 글은 '저장 취소'로 표시", a3["actionBookmark"] == "저장 취소", str(a3["actionBookmark"]))
        page.evaluate("() => document.querySelector('#actionSheet [data-sheet-action=\"share\"]').click()")
        page.wait_for_timeout(350)
        a4 = page.evaluate(STATE_JS)
        check("5e '공유' → 링크 복사 폴백 동작", a4["copied"] and "http" in a4["copied"], str(a4["copied"])[:60])
        page.evaluate("() => document.querySelectorAll('.feed > .card .more-btn')[5].click()")
        page.wait_for_timeout(380)
        page.evaluate("() => document.querySelector('#actionSheet [data-sheet-action=\"report\"]').click()")
        page.wait_for_timeout(350)
        a5 = page.evaluate(STATE_JS)
        check("5f '신고하기' → mailto 제목·링크 자동", a5["mailto"] and a5["mailto"].startswith("mailto:seongjooc@gmail.com?subject=") and "https" in a5["mailto"], str(a5["mailto"])[:70])
        page.evaluate("() => document.querySelectorAll('.feed > .card .more-btn')[5].click()")
        page.wait_for_timeout(380)
        page.evaluate("() => document.querySelector('#actionSheet [data-sheet-action=\"hide\"]').click()")
        page.wait_for_timeout(450)
        a6 = page.evaluate(STATE_JS)
        check("5g '이 글 숨기기' → 피드에서 사라짐", a6["hidden"] == 1 and a6["toast"] == "이 글을 숨겼어요", f'hidden={a6["hidden"]} toast={a6["toast"]}')
        # 롱프레스(500ms)
        box = page.evaluate("() => { const c = document.querySelectorAll('.feed > .card')[3]; const r = c.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + Math.min(40, r.height / 2)}; }")
        page.mouse.move(box["x"], box["y"])
        page.mouse.down()
        page.wait_for_timeout(280)
        mid = page.evaluate("() => document.getElementById('actionSheet').classList.contains('is-open')")
        page.wait_for_timeout(360)
        page.mouse.up()
        page.wait_for_timeout(300)
        a7 = page.evaluate(STATE_JS)
        check("5h 길게 누르기(500ms) → 액션 시트 (280ms엔 아직 닫힘)", (not mid) and a7["actionOpen"], f'mid={mid} open={a7["actionOpen"]}')
        page.evaluate("() => document.getElementById('actionCancel').click()")
        page.wait_for_timeout(350)
        check("5i '취소' → 액션 시트 닫힘", page.evaluate("() => document.getElementById('actionSheet').hidden"))

        # 6) 첫 화면 노이즈 다이어트
        check("6a 첫 화면에 숨기기 스위치 바 없음 (설정 시트로 이동)", (not s["headerFilterRow"]) and s["hideSensInSet"] and s["hideSensDefault"] is True, f'header={s["headerFilterRow"]} inSet={s["hideSensInSet"]} default={s["hideSensDefault"]}')
        check("6b 첫 화면에 '최근 본 글' 1줄 바 없음", not s["headerRecentBar"])
        s2 = page.evaluate(STATE_JS)
        check("6c 화제 스트립 라벨 = '지금 화제' · 카드 배지 'N곳 화제' 유지", s["trendLabel"] == "⚡지금 화제" and s["trendBlockLabel"] == "지금 화제" and all("곳 화제" in c for c in s["crossChips"]) and len(s["crossChips"]) > 0, f'{s["trendLabel"]} / {s["trendBlockLabel"]} / {s["crossChips"]}')
        check("6d 화제 스트립 = 트렌드 칩 유지(누르면 필터)", len(s["trendChips"]) > 0, f'{len(s["trendChips"])}개')

        # 7) 칩 바 '전체' 맨 앞 복귀 + ∨ 3열 시트
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = c.scrollWidth; }")
        page.wait_for_timeout(200)
        page.evaluate("() => document.querySelector('#siteChips .chip[data-site=\"slrclub\"]').click()")
        page.wait_for_timeout(350)
        b1 = page.evaluate(STATE_JS)
        page.evaluate("() => document.querySelector('#siteChips .chip-all').click()")
        page.wait_for_timeout(600)
        b2 = page.evaluate(STATE_JS)
        check("7a 끝쪽 칩 선택 후 '전체' 클릭 → 필터 전체 + 칩 바 맨 앞 복귀(scrollLeft 0)", b1["chipsScrollLeft"] > 50 and b2["tabActive"] == "all" and not b2["chips"][0]["dot"] and b2["chips"][0]["active"] and b2["chipsScrollLeft"] == 0, f'scroll before={b1["chipsScrollLeft"]} after={b2["chipsScrollLeft"]}')
        page.click("#siteSheetBtn")
        page.wait_for_timeout(450)
        b3 = page.evaluate(STATE_JS)
        check("7b ∨ 버튼 → 3열 커뮤니티 시트 (전체 + 14곳 = 15칸)", b3["sheetOpen"] and not b3["sheetHidden"] and b3["gridCols"] == 3 and len(b3["gridCells"]) == 15 and b3["gridCells"][0]["text"] == "전체" and b3["gridCells"][0]["on"], f'open={b3["sheetOpen"]} cols={b3["gridCols"]} n={len(b3["gridCells"])} first={b3["gridCells"][:2]}')
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v40_sheet.png"))
        check("7c 시트 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v40_sheet.png")))
        page.evaluate("() => document.querySelector('#siteGrid [data-site-pick=\"fmkorea\"]').click()")
        page.wait_for_timeout(700)
        b4 = page.evaluate(STATE_JS)
        check("7d 시트에서 커뮤니티 선택 → 시트 자동 닫힘 + 해당 칩 활성 + 중앙 스크롤", b4["sheetHidden"] and any(c["site"] == "fmkorea" and c["active"] for c in b4["chips"]) and (b4["chipsScrollLeft"] != b1["chipsScrollLeft"] or b4["chipsScrollLeft"] == 0), f'hidden={b4["sheetHidden"]} active={[c for c in b4["chips"] if c["active"]]}')
        check("7e 시트에서 고른 커뮤니티만 표시", all(it == "fmkorea" for it in page.evaluate("() => [...document.querySelectorAll('.feed > .card')].map(c => c.dataset.id.split('-')[0])")) if b4["cards"] > 0 else True)
        page.evaluate("() => document.querySelector('#siteChips .chip-all').click()")
        page.wait_for_timeout(500)
        page.evaluate("() => { const b = document.querySelector('.trend-chip'); if (b) b.click(); }")
        page.wait_for_timeout(2600)
        t = page.evaluate(STATE_JS)
        check("7f 화제 칩 필터 동작 보존(가이드 '지금 화제' 문구)", t["toast"] == "전체 목록으로 돌아왔어요" or "지금 화제" in page.evaluate("() => document.querySelector('.trend-guide')?.textContent || ''"), str(t["toast"]))
        page.evaluate("() => { const c = document.querySelector('[data-topic-clear]'); if (c) c.click(); }")
        page.wait_for_timeout(500)

        # 8) 캡슐형 글래스 독
        d = s["dock"] or {}
        ad = s["ad"] or {}
        check("8a 플로팅 풀캡슐 독 (radius 9999px · max-width 340 · 좌우 20px 마진 · 하단 12px)",
              d.get("radius") == "9999px" and d.get("w") == 340 and d.get("l") == 25 and d.get("r") == 365 and 844 - d.get("b") == 12 and d.get("pos") == "fixed",
              f'r={d.get("radius")} w={d.get("w")} l={d.get("l")} bottomGap={844 - (d.get("b") or 0)}')
        check("8b 프로스티드 글래스 (라이트 0.78 + blur(22px) saturate(180%) + 흰 테두리)",
              d.get("bg") == "rgba(252, 252, 254, 0.78)" and "blur(22px)" in (d.get("blur") or "") and ("saturate(1.8)" in (d.get("blur") or "") or "saturate(180%)" in (d.get("blur") or "")) and d.get("border") == "rgba(255, 255, 255, 0.85)",
              f'bg={d.get("bg")} blur={d.get("blur")} border={d.get("border")}')
        check("8c 탭바 투명(캡슐 안) · 아이콘 4개 · 10px 라벨 · 활성 --accent", s["tabbarBg"] == "rgba(0, 0, 0, 0)" and len(s["tabLabels"]) == 4 and s["tabLabelSize"] == "10px" and s["tabActiveColor"] == "rgb(79, 107, 186)", f'bg={s["tabbarBg"]} labels={s["tabLabels"]} size={s["tabLabelSize"]} active={s["tabActiveColor"]}')
        check("8d 광고 슬롯 ↔ 글래스 독 겹침 0 (AD 위 · 독 아래 · 8px 여백)", ad.get("display") != "none" and ad.get("b") <= d.get("t") - 6 and ad.get("w") == 340, f'ad.b={ad.get("b")} dock.t={d.get("t")}')

        # 라이트 홈 캡처 (필터·숨김 초기화 후)
        page.evaluate("() => { localStorage.removeItem('oneultop.hidden.v1'); }")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v40_light.png"))
        check("L 라이트 홈 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v40_light.png")))

        # 설정 시트: 숨기기 스위치 동작 보존
        page.click("#settingsBtn")
        page.wait_for_timeout(500)
        st = page.evaluate(STATE_JS)
        check("S1 설정 시트에 '정치·민감·욕설 글 숨기기' 스위치 존재(기본 On)", st["settingsOpen"] and st["hideSensInSet"] and st["hideSensDefault"] is True)
        before_cards = st["cards"]
        page.evaluate("() => { const c = document.getElementById('hideSensitive'); c.click(); }")
        page.wait_for_timeout(350)
        after_cards = page.evaluate("() => document.querySelectorAll('.feed > .card').length")
        check("S2 스위치 끄면 민감 글까지 표시(필터 동작 보존)", after_cards > before_cards, f"{before_cards} → {after_cards}")
        page.evaluate("() => { document.getElementById('hideSensitive').click(); }")
        page.wait_for_timeout(250)
        page.evaluate("() => document.getElementById('onbStart').click()")
        page.wait_for_timeout(450)
        check("S3 설정 시트 닫힘", page.evaluate("() => !document.getElementById('onboarding').classList.contains('is-open')"))
        ctx.close()

        # ───────────────────────── 다크 홈 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', '\"dark\"')")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v40_dark.png"))
        dk = page.evaluate(STATE_JS)
        check("D1 다크 토큰 (#0F1115 · #151821 · #2A2F3A · #E5E8EF · #A3A9B6 · #6B86D6)",
              dk["vars"]["bg"].upper() == "#0F1115" and dk["vars"]["card"].upper() == "#151821" and dk["vars"]["line"].upper() == "#2A2F3A"
              and dk["vars"]["text"].upper() == "#E5E8EF" and dk["vars"]["sub"].upper() == "#A3A9B6" and dk["vars"]["accent"].upper() == "#6B86D6", str(dk["vars"]))
        dc_text = contrast(hex_to_rgb("#E5E8EF"), hex_to_rgb("#0F1115"))
        dc_sub = contrast(hex_to_rgb("#A3A9B6"), hex_to_rgb("#151821"))
        dc_acc = contrast(hex_to_rgb("#6B86D6"), hex_to_rgb("#151821"))
        check("D2 다크 대비 WCAG 4.5:1+ 실측", dc_text >= 4.5 and dc_sub >= 4.5 and dc_acc >= 4.5, f"text {dc_text:.2f} · sub {dc_sub:.2f} · accent {dc_acc:.2f}")
        check("D3 다크 1위 틴트 #161A24 · 글래스 독 rgba(21,24,33,0.76) + 흰 테두리 0.08", dk["heroBg"] == "rgb(22, 26, 36)" and (dk["dock"] or {}).get("bg") == "rgba(21, 24, 33, 0.76)" and (dk["dock"] or {}).get("border") == "rgba(255, 255, 255, 0.08)", f'hero={dk["heroBg"]} dock={(dk["dock"] or {}).get("bg")} border={(dk["dock"] or {}).get("border")}')
        check("D4 다크 배경 = 매트 다크 #0F1115 · 카드 무테두리 유지", dk["appBg"] == "rgb(15, 17, 21)" and dk["cardBorder"] == "0px" and dk["cardShadow"] == "none", f'{dk["appBg"]} {dk["cardBorder"]} {dk["cardShadow"]}')
        check("D5 다크 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v40_dark.png")))
        ctx.close()

        check("P 페이지 에러 0", not PAGE_ERRORS, str(PAGE_ERRORS[:3]))
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.0 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
