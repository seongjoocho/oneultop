#!/usr/bin/env python3
"""오늘의탑 v4.1 미리보기 캡처 + 리퀴드 글래스 모션 핵심 자동 검증 (390×844 @2x).

v4.1 = 물방울(Liquid Pill) 슬라이딩 인디케이터 + 글래스 Sheen + 탭 햅틱 + 시트 스프링 + 칩 전환
       (+ PC 넓은 화면 ∨ 버튼 오른쪽 칩 침범 0 수정: .chip-bar-wrap flex 형제 분리)

캡처 (downloads/)
  oneultop_preview_v41_light.png   라이트 홈
  oneultop_preview_v41_dark.png    다크 홈

검증 항목
  1) .dock-pill 존재 · 활성 탭 중앙 정렬
  2) 탭 클릭 → translateX 실제 이동 + 중간 구간 스트레치(scaleX > 1.08 · scaleY < 0.98) + 스프링 안착(scale 1)
  3) cubic-bezier(0.34, 1.36, 0.64, 1) 스프링 · 독/알약 Sheen 그라디언트
  4) 탭 누름(:active) → 알약 scale 0.94 햅틱
  5) 바텀시트 스프링 트랜지션
  6) '전체' ↔ 다른 칩 전환 페이드+슬라이드
  7) 칩 바 ∨ 버튼 오른쪽으로 칩 침범 0px (390px AND 1000px · 스크롤 끝 상태 포함)
  8) prefers-reduced-motion: 애니메이션 없이 즉시 이동
  9) 콘솔/페이지 오류 0 · 라이트/다크 캡처 저장
"""
import functools
import http.server
import os
import re
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
TMP_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "v41"))
PORT = 8804
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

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
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, prop) => e ? getComputedStyle(e)[prop] : null;
  const pill = document.getElementById('dockPill');
  const liquid = pill ? pill.firstElementChild : null;
  const tabbar = document.getElementById('tabbar');
  const dock = document.getElementById('dock');
  const activeTab = document.querySelector('.tabbar .tab.is-active');
  const chipsWrap = document.querySelector('.chip-bar-wrap');
  const chips = document.getElementById('siteChips');
  const more = document.getElementById('siteSheetBtn');
  const sheet = document.querySelector('#siteSheet .sheet');
  const chipsRect = chips ? rect(chips) : null;
  const moreRect = more ? rect(more) : null;
  /* ∨ 버튼 왼쪽 경계를 넘어서는 칩(시각적으로 보일 수 있는 것)이 있는지: 스크롤 컨테이너 안에 있어도
     컨테이너 rect 오른쪽 <= 버튼 왼쪽 이면 물리적으로 침범 불가. 추가로 컨테이너 바깥으로 나온 칩 rect 도 검사 */
  const chipRects = [...document.querySelectorAll('#siteChips .chip')].map((c) => ({ site: c.dataset.site, ...rect(c) }));
  const pillMatrix = pill ? new DOMMatrixReadOnly(getComputedStyle(pill).transform) : null;
  const liquidMatrix = liquid ? new DOMMatrixReadOnly(getComputedStyle(liquid).transform) : null;
  return {
    pill: pill ? {
      exists: true,
      ...rect(pill),
      bg: cs(liquid, 'backgroundImage'), border: cs(liquid, 'borderTopColor'),
      borderW: cs(liquid, 'borderTopWidth'), shadow: cs(liquid, 'boxShadow'),
      transition: cs(pill, 'transitionProperty') + ' ' + cs(pill, 'transitionDuration') + ' ' + cs(pill, 'transitionTimingFunction'),
      transitionTiming: cs(pill, 'transitionTimingFunction'),
      tx: pillMatrix ? +pillMatrix.m41.toFixed(2) : null,
      tab: pill.dataset.tab || null,
      ready: pill.classList.contains('is-ready'), press: pill.classList.contains('is-press'),
      liquidScaleX: liquidMatrix ? +Math.hypot(liquidMatrix.a, liquidMatrix.b).toFixed(3) : null,
      liquidScaleY: liquidMatrix ? +Math.hypot(liquidMatrix.c, liquidMatrix.d).toFixed(3) : null,
      liquidAnims: liquid ? liquid.getAnimations().length : 0,
    } : { exists: false },
    dock: dock ? { ...rect(dock), sheen: getComputedStyle(dock, '::before').backgroundImage, blur: cs(dock, 'backdropFilter') || cs(dock, 'webkitBackdropFilter'), bg: cs(dock, 'backgroundColor') } : null,
    tabbar: tabbar ? rect(tabbar) : null,
    activeTab: activeTab ? { tab: activeTab.dataset.tab, ...rect(activeTab) } : null,
    tabActive: activeTab ? activeTab.dataset.tab : null,
    chipsWrap: chipsWrap ? { ...rect(chipsWrap), overflow: cs(chipsWrap, 'overflow'), display: cs(chipsWrap, 'display') } : null,
    chips: chips ? { ...chipsRect, scrollLeft: Math.round(chips.scrollLeft), scrollWidth: chips.scrollWidth, clientWidth: chips.clientWidth, overflowX: cs(chips, 'overflowX'), flex: cs(chips, 'flex') } : null,
    more: more ? { ...moreRect, position: cs(more, 'position'), boxShadow: cs(more, 'boxShadow'), flex: cs(more, 'flex') } : null,
    chipRects,
    sheet: sheet ? { ...rect(sheet), transition: cs(sheet, 'transitionProperty') + ' | ' + cs(sheet, 'transitionDuration') + ' | ' + cs(sheet, 'transitionTimingFunction'), transform: cs(sheet, 'transform'), opacity: cs(sheet, 'opacity') } : null,
    sheetOpen: document.getElementById('siteSheet').classList.contains('is-open'),
    sheetHidden: document.getElementById('siteSheet').hidden,
    activeChip: (() => { const c = document.querySelector('#siteChips .chip.is-active'); return c ? { site: c.dataset.site, cls: c.className, anim: cs(c, 'animationName'), dur: cs(c, 'animationDuration') } : null; })(),
    activeChipAnim: (() => { const c = document.querySelector('#siteChips .chip.is-active'); return c ? c.getAnimations().map((a) => ({ name: a.animationName || null, dur: a.effect.getTiming().duration, keyframes: a.effect.getKeyframes().map((k) => k.transform) })) : []; })(),
    app: rect(document.querySelector('.app')),
    theme: document.documentElement.dataset.theme || null,
    vars: { bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() },
    cards: document.querySelectorAll('.feed > .card').length,
    saved: JSON.parse(localStorage.getItem('oneultop.saved.v1') || '[]').length,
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


def chip_intrusion(s):
    """∨ 버튼 오른쪽(버튼 왼쪽 경계 이후)으로 칩이 침범한 정도(px).
    - 스크롤 컨테이너(.site-chips)의 오른쪽 경계가 버튼 왼쪽을 넘으면 침범
    - 어떤 칩이든 버튼의 왼쪽 경계를 넘어 '보이는 영역'(버튼 오른쪽 ~ 앱 오른쪽)에 걸치면 침범
      (스크롤 컨테이너 안이라도 컨테이너 경계로 잘리므로 컨테이너 rect 기준으로 판정)"""
    more, wrap, chips, app = s["more"], s["chips"], s["chips"], s["app"]
    intrude = 0.0
    if more and chips:
        intrude = max(intrude, chips["r"] - more["l"])
    if more and wrap:
        intrude = max(intrude, wrap["r"] - app["r"] if app else 0)
    # DOM상 칩 rect 가 버튼 왼쪽을 넘는지(참고용 — overflow clip 이전 레이아웃 기준)
    if more:
        for c in s["chipRects"]:
            if c["l"] < more["r"] and c["r"] > more["l"]:
                intrude = max(intrude, min(c["r"], more["r"]) - more["l"]) if c["r"] - more["l"] > 0 else intrude
    return intrude


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 라이트 390 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        s = page.evaluate(STATE_JS)
        p = s["pill"]

        # 1) .dock-pill 존재 · 활성 탭 중앙 정렬 · 라이트 글래스
        check("1a .dock-pill 존재 (독 안 반투명 유리 알약)", p.get("exists") and s["dock"] and p["t"] >= s["dock"]["t"] and p["b"] <= s["dock"]["b"], f'pill={p.get("w")}x{p.get("h")} dock={s["dock"]["w"]}x{s["dock"]["h"]}')
        at = s["activeTab"]
        center_p = (p["l"] + p["r"]) / 2
        center_t = (at["l"] + at["r"]) / 2
        check("1b 활성 탭(전체 TOP) 중앙에 알약 정렬", abs(center_p - center_t) <= 1.0, f"pill cx={center_p:.1f} tab cx={center_t:.1f}")
        check("1c 라이트 알약 = 화이트 글래스 그라디언트 + 1px 하이라이트 림", "linear-gradient" in (p["bg"] or "") and "255, 255, 255" in (p["bg"] or "") and p["borderW"] == "1px" and "255, 255, 255" in p["border"], f'{p["bg"][:70]} | {p["border"]}')
        check("1d 독 상단 Sheen 그라디언트 1겹", "linear-gradient" in (s["dock"]["sheen"] or ""), (s["dock"]["sheen"] or "")[:70])
        check("1e 스프링 곡선 cubic-bezier(0.34, 1.36, 0.64, 1)", "cubic-bezier(0.34, 1.36, 0.64, 1)" in (p["transitionTiming"] or ""), p["transitionTiming"])

        # 2) 탭 클릭 → translateX 이동 + 중간 스트레치 + 착 안착
        x0 = p["tx"]
        # mouse.click 대신 실제 포인터로 누르기 (누름 햅틱 확인 겸용)
        hub = page.evaluate("() => { const t = document.querySelector('.tab[data-tab=\"humor\"]'); const r = t.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; }")
        page.mouse.move(hub["x"], hub["y"])
        page.mouse.down()
        page.wait_for_timeout(130)
        press = page.evaluate(STATE_JS)["pill"]
        check("2a 탭 누름(:active) → 알약 is-press · scale 0.94 햅틱", press["press"] and abs(press["liquidScaleX"] - 0.94) < 0.02, f'press={press["press"]} sx={press["liquidScaleX"]} sy={press["liquidScaleY"]}')
        page.mouse.up()
        # 전환 중간 샘플링 (rAF로 최대 스트레치 기록)
        page.evaluate("""() => {
          window.__stretch = { sx: 0, sy: 1, tx: [] };
          const liquid = document.querySelector('#dockPill .dock-pill-liquid');
          const pill = document.getElementById('dockPill');
          const t0 = performance.now();
          const tick = () => {
            const m = new DOMMatrixReadOnly(getComputedStyle(liquid).transform);
            const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
            if (sx > window.__stretch.sx) window.__stretch.sx = sx;
            if (sy < window.__stretch.sy) window.__stretch.sy = sy;
            window.__stretch.tx.push(Math.round(new DOMMatrixReadOnly(getComputedStyle(pill).transform).m41));
            if (performance.now() - t0 < 650) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }""")
        page.wait_for_timeout(120)
        mid = page.evaluate(STATE_JS)
        page.wait_for_timeout(620)
        after = page.evaluate(STATE_JS)
        st = page.evaluate("() => window.__stretch")
        ap = after["pill"]
        check("2b 탭 클릭 → translateX 실제 이동(유머·썰 탭 중앙)", abs(ap["tx"] - x0) > 50 and abs((ap["l"] + ap["r"]) / 2 - (after["activeTab"]["l"] + after["activeTab"]["r"]) / 2) <= 1.0 and after["tabActive"] == "humor",
              f'x {x0} → {ap["tx"]} · tab={after["tabActive"]} · centerΔ={abs((ap["l"]+ap["r"])/2-(after["activeTab"]["l"]+after["activeTab"]["r"])/2):.2f}')
        check("2c 중간 구간 스트레치(scaleX ≥ 1.08 · scaleY ≤ 0.98) 후 스프링 안착(scale 1)", st["sx"] >= 1.08 and st["sy"] <= 0.98 and abs(ap["liquidScaleX"] - 1) < 0.01 and abs(ap["liquidScaleY"] - 1) < 0.01, f'maxSX={st["sx"]:.3f} minSY={st["sy"]:.3f} → final {ap["liquidScaleX"]}/{ap["liquidScaleY"]}')
        check("2d translateX 궤적이 단조 이동(중간 샘플 존재·오버슈트 스프링)", len(set(st["tx"])) >= 4 and st["tx"][-1] == ap["tx"], f'궤적 샘플 {len(set(st["tx"]))}개 · last={st["tx"][-1]} target={ap["tx"]}')
        check("2e 전환 중 WAAPI 스트레치 애니메이션 실행 확인", mid["pill"]["liquidAnims"] >= 1, f'anims@120ms={mid["pill"]["liquidAnims"]}')
        # 스프링 키프레임에 scale(1.16, 0.92) 존재
        kf = page.evaluate("""() => {
          const liquid = document.querySelector('#dockPill .dock-pill-liquid');
          return liquid.getAnimations().length ? null : null;
        }""")
        # reduce 아님 · 키프레임 확인은 새 전환에서 getAnimations로
        page.evaluate("""() => {
          const liquid = document.querySelector('#dockPill .dock-pill-liquid');
          window.__kf = null;
          const mo = new MutationObserver(() => {
            const a = liquid.getAnimations();
            if (a.length) { window.__kf = a[0].effect.getKeyframes().map((k) => k.transform); mo.disconnect(); }
          });
          mo.observe(document.getElementById('dockPill'), { attributes: true, attributeFilter: ['style'] });
        }""")
        page.click('.tab[data-tab="hotdeal"]')
        page.wait_for_timeout(120)
        kfs = page.evaluate("() => window.__kf")
        check("2f 스트레치 키프레임 scale(1.16, 0.92) 포함", bool(kfs) and any("1.16" in (k or "") and "0.92" in (k or "") for k in kfs), str(kfs))
        page.wait_for_timeout(600)
        page.click('.tab[data-tab="all"]')  # 전체 TOP 탭으로 복귀(핫딜 탭에선 핫딜 글이 없는 커뮤니티 선택 시 전체로 돌아감)
        page.wait_for_timeout(650)

        # 3) 바텀시트 스프링
        page.click("#siteSheetBtn")
        page.wait_for_timeout(620)
        sh = page.evaluate(STATE_JS)
        check("3a ∨ 버튼 → 커뮤니티 시트 열림", sh["sheetOpen"] and not sh["sheetHidden"], f'open={sh["sheetOpen"]}')
        check("3b 시트 등장 = 스프링 cubic-bezier(0.3, 1.22, 0.46, 1) · 480ms · translateY/scale 안착", "cubic-bezier(0.3, 1.22, 0.46, 1)" in (sh["sheet"]["transition"] or "") and "0.48s" in (sh["sheet"]["transition"] or "") and sh["sheet"]["transform"] == "matrix(1, 0, 0, 1, 0, 0)", f'{sh["sheet"]["transition"]} | {sh["sheet"]["transform"]}')
        page.evaluate("() => document.querySelector('#siteGrid [data-site-pick=\"fmkorea\"]').click()")
        page.wait_for_timeout(800)
        pick = page.evaluate(STATE_JS)
        check("3c 시트에서 커뮤니티 선택 → 닫힘 + 칩 활성 + 페이드·슬라이드(is-chip-in-left)", pick["sheetHidden"] and pick["activeChip"] and pick["activeChip"]["site"] == "fmkorea" and "is-chip-in-left" in pick["activeChip"]["cls"],
              f'hidden={pick["sheetHidden"]} chip={pick["activeChip"]}')
        # 칩 키프레임(페이드+슬라이드) 확인
        page.evaluate("""() => {
          window.__chipKf = null;
          const chips = document.getElementById('siteChips');
          const mo = new MutationObserver(() => {
            requestAnimationFrame(() => {
              const c = chips.querySelector('.chip.is-active');
              if (!c) return;
              const anims = c.getAnimations();
              if (anims.length) { window.__chipKf = { name: c.className, keys: anims[0].effect.getKeyframes().map((k) => ({ t: k.transform, o: k.opacity })) }; mo.disconnect(); }
            });
          });
          mo.observe(chips, { childList: true });
        }""")
        page.click('#siteChips .chip-all')
        page.wait_for_timeout(150)
        ck = page.evaluate("() => window.__chipKf")
        check("3d '전체' 칩 클릭 → 페이드+슬라이드(is-chip-in-right, 키프레임 opacity/translate)", bool(ck) and "is-chip-in-right" in ck["name"] and any((k.get("o") in (0.3, "0.3")) for k in ck["keys"]) and any("10px" in (k.get("t") or "") for k in ck["keys"]), str(ck)[:160])
        page.wait_for_timeout(500)

        # 4) 칩 바 ∨ 버튼 오른쪽 침범 0px — 390px
        s390 = page.evaluate(STATE_JS)
        intr390 = chip_intrusion(s390)
        check("4a 390px: ∨ 버튼 오른쪽으로 칩 침범 0px (flex 형제 분리)", s390["chipsWrap"]["overflow"] == "hidden" and s390["chipsWrap"]["display"] == "flex" and s390["more"]["position"] == "static" and s390["chips"]["r"] <= s390["more"]["l"] + 0.01,
              f'wrap overflow={s390["chipsWrap"]["overflow"]} chips.r={s390["chips"]["r"]} more.l={s390["more"]["l"]} more.position={s390["more"]["position"]}')
        check("4b 390px: ∨ 버튼이 앱 오른쪽 안에 온전히 (삐져나옴 0)", s390["more"]["r"] <= s390["app"]["r"] + 0.01 and s390["chipsWrap"]["r"] <= s390["app"]["r"] + 0.01, f'more.r={s390["more"]["r"]} app.r={s390["app"]["r"]}')
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollTo({ left: c.scrollWidth, behavior: 'instant' }); }")
        page.wait_for_timeout(350)
        s390b = page.evaluate(STATE_JS)
        check("4c 390px: 칩 바 끝까지 스크롤해도 ∨ 오른쪽 침범 0px", s390b["chips"]["r"] <= s390b["more"]["l"] + 0.01 and s390b["chips"]["scrollLeft"] > 30, f'chips.r={s390b["chips"]["r"]} more.l={s390b["more"]["l"]} scrollLeft={s390b["chips"]["scrollLeft"]} scrollWidth={s390b["chips"]["scrollWidth"]} clientWidth={s390b["chips"]["clientWidth"]}')

        # 5) 라이트 홈 캡처
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = 0; }")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        light_path = os.path.join(OUT_DIR, "oneultop_preview_v41_light.png")
        page.screenshot(path=light_path)
        check("5 라이트 홈 캡처 저장", os.path.exists(light_path), light_path)
        ctx.close()

        # ───────────────────────── 다크 390 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', '\"dark\"')")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        dk = page.evaluate(STATE_JS)
        dp = dk["pill"]
        dark_path = os.path.join(OUT_DIR, "oneultop_preview_v41_dark.png")
        page.screenshot(path=dark_path)
        check("6a 다크 홈 캡처 저장", os.path.exists(dark_path), dark_path)
        check("6b 다크 알약 = 은은한 프로스트 틴트 + 미세 림 라이트", "linear-gradient" in (dp["bg"] or "") and dp["borderW"] == "1px" and "255, 255, 255" in dp["border"], f'bg={dp["bg"][:70]} border={dp["border"]}')
        check("6c 다크 독 Sheen 미세 광택", "linear-gradient" in (dk["dock"]["sheen"] or ""), (dk["dock"]["sheen"] or "")[:70])
        # 다크에서도 탭 전환 translateX 동작
        page.click('.tab[data-tab="saved"]')
        page.wait_for_timeout(620)
        ds = page.evaluate(STATE_JS)
        check("6d 다크 탭 전환 → 알약 이동·안착", ds["tabActive"] == "saved" and abs(ds["pill"]["tx"] - dp["tx"]) > 100 and abs(ds["pill"]["liquidScaleX"] - 1) < 0.01, f'x {dp["tx"]} → {ds["pill"]["tx"]}')
        ctx.close()

        # ───────────────────────── PC 넓은 화면 1000px ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.wait_for_timeout(300)
        w = page.evaluate(STATE_JS)
        h_diff = max(abs(w["chips"]["r"] - w["more"]["l"]), 0)
        check("7a 1000px: 칩 스크롤 컨테이너 오른쪽 ≤ ∨ 버튼 왼쪽 (침범 0px)", w["chips"]["r"] <= w["more"]["l"] + 0.01, f'chips.r={w["chips"]["r"]} more.l={w["more"]["l"]} Δ={h_diff:.2f}')
        check("7b 1000px: ∨ 버튼·칩바 모두 앱(480px) 안 · overflow hidden", w["more"]["r"] <= w["app"]["r"] + 0.01 and w["chipsWrap"]["r"] <= w["app"]["r"] + 0.01 and w["chipsWrap"]["overflow"] == "hidden" and w["more"]["position"] == "static",
              f'app={w["app"]["l"]}..{w["app"]["r"]} wrap.r={w["chipsWrap"]["r"]} more={w["more"]["l"]}..{w["more"]["r"]}')
        # 보이는 영역 기준: ∨ 버튼 오른쪽 ~ 앱 오른쪽 사이에 칩이 '보이는' 경우 0
        overlap = page.evaluate("""() => {
          const more = document.getElementById('siteSheetBtn').getBoundingClientRect();
          const app = document.querySelector('.app').getBoundingClientRect();
          const chips = [...document.querySelectorAll('#siteChips .chip')].map((c) => c.getBoundingClientRect());
          const clip = document.getElementById('siteChips').getBoundingClientRect();
          /* 칩은 스크롤 컨테이너 clip 안에서만 보인다: 보이는 구간 = [clip.left, min(clip.right, ...)] */
          let worst = 0;
          for (const r of chips) {
            const visL = Math.max(r.left, clip.left), visR = Math.min(r.right, clip.right);
            if (visR <= visL) continue;
            if (visR > more.left + 0.01) worst = Math.max(worst, visR - more.left);
          }
          if (clip.right > more.left + 0.01) worst = Math.max(worst, clip.right - more.left);
          return { worst, clipRight: clip.right, moreLeft: more.left, appRight: app.right, moreRight: more.right };
        }""")
        check("7c 1000px: ∨ 버튼 오른쪽으로 '보이는' 칩 0px (스크롤 컨테이너 clip 기준)", overlap["worst"] <= 0.01, f'worst={overlap["worst"]:.2f} clip.r={overlap["clipRight"]:.2f} more.l={overlap["moreLeft"]:.2f}')
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = c.scrollWidth; }")
        page.wait_for_timeout(200)
        overlap2 = page.evaluate("""() => {
          const more = document.getElementById('siteSheetBtn').getBoundingClientRect();
          const clip = document.getElementById('siteChips').getBoundingClientRect();
          return { clipRight: clip.right, moreLeft: more.left, scrollLeft: Math.round(document.getElementById('siteChips').scrollLeft) };
        }""")
        check("7d 1000px: 끝까지 스크롤해도 clip.r ≤ ∨ 왼쪽", overlap2["clipRight"] <= overlap2["moreLeft"] + 0.01 and overlap2["scrollLeft"] > 100, f'clip.r={overlap2["clipRight"]:.2f} more.l={overlap2["moreLeft"]:.2f} scrollLeft={overlap2["scrollLeft"]}')
        page.screenshot(path=os.path.join(TMP_DIR, "wide_1000.png"))
        ctx.close()

        # ───────────────────────── prefers-reduced-motion ─────────────────────────
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.wait_for_timeout(300)
        r0 = page.evaluate(STATE_JS)["pill"]
        page.click('.tab[data-tab="hotdeal"]')
        page.wait_for_timeout(40)
        r1 = page.evaluate(STATE_JS)["pill"]
        page.wait_for_timeout(400)
        r2 = page.evaluate(STATE_JS)["pill"]
        check("8 prefers-reduced-motion: 스트레치 애니메이션 없이 즉시 이동", abs(r1["tx"] - r0["tx"]) > 100 and r1["liquidAnims"] == 0 and abs(r1["liquidScaleX"] - 1) < 0.01 and r1["tx"] == r2["tx"], f'x {r0["tx"]} → {r1["tx"]} anims={r1["liquidAnims"]} sx={r1["liquidScaleX"]}')
        ctx.close()

        check("9 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS, f'page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}')
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.1 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
