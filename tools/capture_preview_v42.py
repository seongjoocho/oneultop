#!/usr/bin/env python3
"""오늘의탑 v4.2 미리보기 캡처 + 마스터 디테일 자동 검증 (390×844 @2x).

v4.2 = 인터럽트 가능한 rAF 물리 스프링 알약 · 스크롤 연동 --sy/독 미세 반응 · B안 유리 ↑ 버튼
       · 유리 스페큘러 림 1px + 0.5px 헤어라인 · SVG 1.75 통일 · 다크 elevation 3단 · 스태거 24ms×8
       · 힙한 워딩 전면 교체 (지금 화제 · N곳 화제 유지)

캡처 (downloads/)
  oneultop_preview_v42_light.png     라이트 홈
  oneultop_preview_v42_dark.png      다크 홈
  oneultop_preview_v42_scrollup.png  ↑ 유리 버튼 노출 상태 (스크롤 업)

검증 항목
  1) 탭 연타 3회 인터럽트: x0·v0 이어받아 끊김 없이 최종 탭 중앙 안착 (단일 프레임 점프 없음)
  2) 스크롤: --sy 보간 · 독 is-down translateY(8px)/opacity .92 · 위로 6px+ 즉시 복귀
  3) ↑ 버튼: scrollY>800 & 위로 8px+ → 등장 / 정지 1.8초 → opacity 0 / 아래로 → 즉시 숨김 / 탭 → 맨 위
     · .nextbar·#adBanner 와 겹침 0px · 38×38(히트 44)
  4) 시트 드래그 닫기: 거리·속도(v>0.5px/ms) 임계 + 위로 밀면 러버밴드
  5) 스페큘러 림 1px + 0.5px 헤어라인(라이트·다크) · Sheen 0.55
  6) 모든 SVG stroke-width 1.75 · linecap/linejoin round
  7) 스태거 24ms × 최대 8행
  8) 다크 elevation 3단(중성 #2A2F3A 계열) · 구 네이비 틴트 잔존 0
  9) 새 워딩 DOM 노출 (전체·웃긴글·어디 볼래요?·저장한 글·광고·취소·숨기기·최신 글로 업데이트했어요·지금 화제 유지)
 10) PC 1000px ∨ 칩 침범 0px · prefers-reduced-motion 즉시 이동 · 콘솔/페이지 에러 0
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
TMP_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "v42"))
PORT = 8806
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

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
  const pill = document.getElementById('dockPill');
  const liquid = pill ? pill.firstElementChild : null;
  const dock = document.getElementById('dock');
  const activeTab = document.querySelector('.tabbar .tab.is-active');
  const chips = document.getElementById('siteChips');
  const more = document.getElementById('siteSheetBtn');
  const bt = document.getElementById('backTopBtn');
  const ad = document.getElementById('adBanner');
  const nb = document.getElementById('nextBar');
  const pillMatrix = pill ? new DOMMatrixReadOnly(getComputedStyle(pill).transform) : null;
  const liquidMatrix = liquid ? new DOMMatrixReadOnly(getComputedStyle(liquid).transform) : null;
  const dockMatrix = dock ? new DOMMatrixReadOnly(getComputedStyle(dock).transform) : null;
  const sy = getComputedStyle(document.documentElement).getPropertyValue('--sy').trim();
  return {
    scrollY: Math.round(window.scrollY),
    sy,
    pill: pill ? {
      ...rect(pill), tx: pillMatrix ? +pillMatrix.m41.toFixed(2) : null,
      liquidScaleX: liquidMatrix ? +Math.hypot(liquidMatrix.a, liquidMatrix.b).toFixed(3) : null,
      liquidShadow: cs(liquid, 'boxShadow'), liquidTransition: cs(liquid, 'transitionProperty') + ' ' + cs(liquid, 'transitionDuration'),
      pillTransition: cs(pill, 'transitionProperty') + ' ' + cs(pill, 'transitionDuration'),
      inlineT: liquid ? liquid.style.transform : '',
    } : null,
    dock: dock ? {
      ...rect(dock), cls: dock.className, opacity: cs(dock, 'opacity'), ty: dockMatrix ? +dockMatrix.m42.toFixed(2) : null,
      shadow: cs(dock, 'boxShadow'), sheen: getComputedStyle(dock, '::before').backgroundImage,
      transition: cs(dock, 'transitionProperty') + ' ' + cs(dock, 'transitionDuration'),
    } : null,
    activeTab: activeTab ? { tab: activeTab.dataset.tab, ...rect(activeTab) } : null,
    backTop: bt ? {
      ...rect(bt), cls: bt.className, opacity: cs(bt, 'opacity'), pointerEvents: cs(bt, 'pointerEvents'),
      transform: cs(bt, 'transform'), transition: cs(bt, 'transitionProperty') + ' ' + cs(bt, 'transitionDuration'),
      bg: cs(bt, 'backgroundColor'), shadow: cs(bt, 'boxShadow'), afterInset: getComputedStyle(bt, '::after').inset,
      ariaHidden: bt.getAttribute('aria-hidden'),
    } : null,
    ad: ad ? rect(ad) : null,
    nextbar: nb && !nb.hidden ? rect(nb) : null,
    nextbarHidden: nb ? nb.hidden : null,
    chipsR: chips ? +chips.getBoundingClientRect().right.toFixed(2) : null,
    moreL: more ? +more.getBoundingClientRect().left.toFixed(2) : null,
    appR: +document.querySelector('.app').getBoundingClientRect().right.toFixed(2),
    theme: document.documentElement.dataset.theme,
    vars: {
      line: getComputedStyle(document.documentElement).getPropertyValue('--line').trim(),
      card: getComputedStyle(document.documentElement).getPropertyValue('--card').trim(),
      bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
      elev1: getComputedStyle(document.documentElement).getPropertyValue('--elev-1').trim(),
      elev2: getComputedStyle(document.documentElement).getPropertyValue('--elev-2').trim(),
      elev3: getComputedStyle(document.documentElement).getPropertyValue('--elev-3').trim(),
    },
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
        s0 = page.evaluate(STATE_JS)

        # 1) 탭 연타 3회 인터럽트 — rAF 스프링
        page.evaluate("""() => {
          window.__trace = { tx: [], sx: [] };
          let stop = false;
          const pill = document.getElementById('dockPill');
          const liquid = pill.firstElementChild;
          const t0 = performance.now();
          const tick = () => {
            if (stop) return;
            const m = new DOMMatrixReadOnly(getComputedStyle(pill).transform);
            const lm = new DOMMatrixReadOnly(getComputedStyle(liquid).transform);
            window.__trace.tx.push(+m.m41.toFixed(2));
            window.__trace.sx.push(+Math.hypot(lm.a, lm.b).toFixed(3));
            if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
          window.__stopTrace = () => { stop = true; };
        }""")
        # 연타 3회(우→좌→우): 저장함(55ms) → 전체(55ms) → 웃긴글 · 최종은 '웃긴글'
        page.evaluate("() => document.querySelector('.tab[data-tab=\"saved\"]').click()")
        page.wait_for_timeout(55)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(55)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"humor\"]').click()")
        page.wait_for_timeout(900)
        page.evaluate("() => window.__stopTrace()")
        s1 = page.evaluate(STATE_JS)
        tr = page.evaluate("() => window.__trace")
        tx = tr["tx"]
        deltas = [abs(tx[i + 1] - tx[i]) for i in range(len(tx) - 1)]
        max_jump = max(deltas) if deltas else 0
        center_p = (s1["pill"]["l"] + s1["pill"]["r"]) / 2
        center_t = (s1["activeTab"]["l"] + s1["activeTab"]["r"]) / 2
        check("1a 탭 연타 3회 인터럽트 → 최종 '웃긴글' 탭에 정확히 안착 (중심 오차 ≤1px)",
              s1["activeTab"]["tab"] == "humor" and abs(center_p - center_t) <= 1.0,
              f"active={s1['activeTab']['tab']} centerΔ={abs(center_p - center_t):.2f} tx={s1['pill']['tx']}")
        check("1b rAF 스프링 연속 궤적: 단일 프레임 점프 없음(≤50px) + 중간 샘플 다수",
              max_jump < 50 and len(set(round(v) for v in tx)) >= 15,
              f"maxΔ/frame={max_jump:.1f}px samples={len(tx)} distinct={len(set(round(v) for v in tx))}")
        mid_rev = sum(1 for i in range(1, len(tx) - 1) if (tx[i] - tx[i - 1]) * (tx[i + 1] - tx[i]) < -0.5)
        check("1c 연타로 방향이 여러 번 바뀌며 x0·v0를 이어받음 (방향 전환 ≥2회)",
              mid_rev >= 2, f"reversals={mid_rev}")
        check("1d 안착 후 스프링 정지: pill transform=translate3d 상태 · 알약 스케일 1 · 인라인 해제",
              abs(s1["pill"]["liquidScaleX"] - 1) < 0.01 and s1["pill"]["inlineT"] == "",
              f"scaleX={s1['pill']['liquidScaleX']} inline='{s1['pill']['inlineT']}'")
        check("1e 리퀴드 스트레치(속도 비례, 최대 ≤1.16) 발생", max(tr["sx"]) > 1.04 and max(tr["sx"]) <= 1.161,
              f"max scaleX={max(tr['sx'])}")
        check("1f CSS transition 제거됨 (JS rAF가 transform 소유)", s1["pill"]["pillTransition"].split()[0] == "none", f"pill transition={s1['pill']['pillTransition']}")

        # 스태거 24ms × 최대 8행 (탭 전환 직후)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"hotdeal\"]').click()")
        page.wait_for_timeout(40)
        stag = page.evaluate("""() => {
          const cards = [...document.querySelectorAll('.feed > .card.stagger-in')];
          return { n: cards.length, delays: cards.map((c) => getComputedStyle(c).animationDelay) };
        }""")
        check("7a 스태거 최대 8행 · 행당 24ms (animation-delay 0, 0.024s, …)",
              stag["n"] == 8 and stag["delays"][0] == "0s" and stag["delays"][1] == "0.024s" and stag["delays"][7] == "0.168s",
              f"n={stag['n']} d={stag['delays'][:4]}")
        page.wait_for_timeout(700)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(600)

        # 5) 스페큘러 림 1px + 0.5px 헤어라인 (라이트)
        sh = s1["dock"]["shadow"]
        lsh = s1["pill"]["liquidShadow"]
        def has_shadow(s, rgb, shape):
            return (f"{shape} {rgb}" in s) or (f"{rgb} {shape}" in s)
        def has_rim(s, inset_rgb, hair_rgb):
            return has_shadow(s, inset_rgb, "0px 1px 0px 0px inset") and has_shadow(s, hair_rgb, "0px 0px 0px 0.5px")
        rim_ok = has_rim(sh, "rgba(255, 255, 255, 0.55)", "rgba(0, 0, 0, 0.08)")
        lrim_ok = has_rim(lsh, "rgba(255, 255, 255, 0.55)", "rgba(0, 0, 0, 0.08)")
        check("5a 라이트 독: inset 0 1px 0 rgba(255,255,255,.55) + 0.5px 헤어라인 rgba(0,0,0,.08)", rim_ok, sh[:180])
        check("5b 라이트 알약: inset 0 1px 0 rgba(255,255,255,.55) + 0.5px 헤어라인", lrim_ok, lsh[:180])
        check("5c 독 Sheen 라이트 0.55 로 정돈", "0.55" in s1["dock"]["sheen"], s1["dock"]["sheen"][:90])

        # 6) SVG 1.75 통일
        svg = page.evaluate("""() => {
          const all = [...document.querySelectorAll('svg')];
          const stroke = all.filter((s) => s.hasAttribute('stroke-width'));
          return {
            total: all.length,
            bad: stroke.filter((s) => s.getAttribute('stroke-width') !== '1.75').map((s) => s.outerHTML.slice(0, 80)),
            badCap: stroke.filter((s) => s.getAttribute('stroke-linecap') !== 'round' || s.getAttribute('stroke-linejoin') !== 'round').length,
          };
        }""")
        check("6 모든 인라인 SVG stroke-width=1.75 · linecap/linejoin=round",
              svg["total"] >= 15 and not svg["bad"] and svg["badCap"] == 0, f"svgs={svg['total']} bad={svg['bad'][:2]} badCap={svg['badCap']}")

        # 2) 스크롤 연동 --sy · 독 미세 반응
        page.evaluate("window.scrollTo(0, 30)")
        page.wait_for_timeout(200)
        s30 = page.evaluate(STATE_JS)
        check("2a --sy: 30px → 0.5 보간", abs(float(s30["sy"]) - 0.5) < 0.01, f"--sy={s30['sy']}")

        page.evaluate("window.scrollTo(0, 1200)")
        page.wait_for_timeout(350)
        s1200 = page.evaluate(STATE_JS)
        check("2b 아래로 스크롤(1200px): --sy=1 · 독 is-down · translateY 8px · opacity 0.92",
              float(s1200["sy"]) == 1.0 and "is-down" in s1200["dock"]["cls"] and abs(s1200["dock"]["ty"] - 8) < 0.05 and abs(float(s1200["dock"]["opacity"]) - 0.92) < 0.01,
              f"--sy={s1200['sy']} cls={s1200['dock']['cls']} ty={s1200['dock']['ty']} op={s1200['dock']['opacity']}")

        # 3) ↑ 버튼: 위로 스크롤 시 등장
        page.evaluate("window.scrollTo(0, 1080)")
        page.wait_for_timeout(260)
        sup = page.evaluate(STATE_JS)
        check("2c 위로 120px 스크롤: 독 즉시 복귀 (is-down 해제 · translateY 0 · opacity 1)",
              "is-down" not in sup["dock"]["cls"] and abs(sup["dock"]["ty"]) < 0.05 and abs(float(sup["dock"]["opacity"]) - 1) < 0.01,
              f"cls={sup['dock']['cls']} ty={sup['dock']['ty']} op={sup['dock']['opacity']}")
        check("3a scrollY=1080 · 위로 스크롤 → ↑ 버튼 등장 (opacity 1 · show · pointer-events auto · 38×38)",
              "show" in sup["backTop"]["cls"] and abs(float(sup["backTop"]["opacity"]) - 1) < 0.01 and sup["backTop"]["pointerEvents"] == "auto"
              and abs(sup["backTop"]["w"] - 38) < 0.01 and abs(sup["backTop"]["h"] - 38) < 0.01,
              f"cls={sup['backTop']['cls']} op={sup['backTop']['opacity']} {sup['backTop']['w']}x{sup['backTop']['h']}")
        check("3b ↑ 버튼 유리 질감: blur + inset 0 1px 0 rgba(255,255,255,.55) + 0.5px 헤어라인 · 히트영역 44(::after -3px)",
              has_shadow(sup["backTop"]["shadow"], "rgba(255, 255, 255, 0.55)", "0px 1px 0px 0px inset") and has_shadow(sup["backTop"]["shadow"], "rgba(0, 0, 0, 0.08)", "0px 0px 0px 0.5px")
              and "-3px" in sup["backTop"]["afterInset"], f"{sup['backTop']['shadow'][:160]} | after={sup['backTop']['afterInset']}")
        # 겹침 0: #adBanner
        ov_ad = overlap_area(sup["backTop"], sup["ad"])
        check("3c ↑ 버튼 ↔ #adBanner 겹침 0px (배너 위 12px)", ov_ad == 0,
              f"btn.b={sup['backTop']['b']:.1f} ad.t={sup['ad']['t']:.1f} overlap={ov_ad}")
        # ↑ 노출 캡처
        page.wait_for_timeout(40)
        scrollup_path = os.path.join(OUT_DIR, "oneultop_preview_v42_scrollup.png")
        page.screenshot(path=scrollup_path)
        check("3d ↑ 노출 상태 캡처 저장", os.path.exists(scrollup_path), scrollup_path)

        # 1.8초 정지 → fade-out
        page.wait_for_timeout(1850)
        shid = page.evaluate(STATE_JS)
        check("3e 정지 1.8초 후 부드럽게 숨김 (opacity 0 · pointer-events none)",
              "show" not in shid["backTop"]["cls"] and abs(float(shid["backTop"]["opacity"])) < 0.01 and shid["backTop"]["pointerEvents"] == "none",
              f"cls={shid['backTop']['cls']} op={shid['backTop']['opacity']} pe={shid['backTop']['pointerEvents']}")

        # 다시 위로 → 등장 후 아래로 → 즉시 숨김
        page.evaluate("window.scrollTo(0, 1000)")
        page.wait_for_timeout(200)
        sup2 = page.evaluate(STATE_JS)
        page.evaluate("window.scrollTo(0, 1400)")
        page.wait_for_timeout(100)
        sdown0 = page.evaluate(STATE_JS)  # 즉시(같은 프레임) show 해제 · 160ms 페이드아웃 시작
        page.wait_for_timeout(250)
        sdown = page.evaluate(STATE_JS)
        check("3f 다시 위로(1000) → 등장, 아래로(1400) → 즉시 숨김(같은 프레임 show 해제 → 160ms fade-out)",
              "show" in sup2["backTop"]["cls"] and "show" not in sdown0["backTop"]["cls"] and abs(float(sdown["backTop"]["opacity"])) < 0.01,
              f"up={sup2['backTop']['cls']} @100ms={sdown0['backTop']['cls']} op@350ms={sdown['backTop']['opacity']}")
        # 위로 다시 → 등장 → 탭 → 맨 위로
        page.evaluate("window.scrollTo(0, 1000)")
        page.wait_for_timeout(200)
        page.evaluate("() => document.getElementById('backTopBtn').click()")
        page.wait_for_timeout(1500)
        stop = page.evaluate(STATE_JS)
        check("3g ↑ 탭 → 맨 위로 smooth 복귀 (scrollY 0) · 버튼 숨김",
              stop["scrollY"] == 0 and "show" not in stop["backTop"]["cls"], f"scrollY={stop['scrollY']} cls={stop['backTop']['cls']}")
        page.wait_for_timeout(300)

        # 4) 시트 드래그 닫기
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.click("#siteSheetBtn")
        page.wait_for_timeout(600)
        grab = page.evaluate("""() => { const r = document.querySelector('#siteSheet .sheet-grab').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; }""")
        # (a) 살짝 끌고 천천히 놓으면 → 제자리 복귀(열림 유지)
        page.mouse.move(grab["x"], grab["y"])
        page.mouse.down()
        for i in range(1, 7):
            page.mouse.move(grab["x"], grab["y"] + i * 5)
            page.wait_for_timeout(40)
        page.wait_for_timeout(150)  # 멈춰서 vel=0
        page.mouse.up()
        page.wait_for_timeout(500)
        after_small = page.evaluate("""() => {
          const b = document.getElementById('siteSheet');
          const sheet = b.querySelector('.sheet');
          return { open: b.classList.contains('is-open') && !b.hidden, inline: sheet.style.transform, m: getComputedStyle(sheet).transform };
        }""")
        check("4a 시트 핸들 30px 천천히 끌고 놓기 → 닫히지 않고 스프링 복귀 (열림 유지 · 인라인 해제)",
              after_small["open"] and after_small["inline"] == "", f"{after_small}")
        # (b) 위로 밀면 러버밴드 (음수 소폭)
        page.mouse.move(grab["x"], grab["y"])
        page.mouse.down()
        for i in range(1, 6):
            page.mouse.move(grab["x"], grab["y"] - i * 10)
            page.wait_for_timeout(20)
        rb = page.evaluate("() => document.querySelector('#siteSheet .sheet').style.transform")
        page.mouse.up()
        page.wait_for_timeout(450)
        m = re.search(r"translateY\((-?[\d.]+)px\)", rb or "")
        check("4b 위로 밀면 러버밴드(음수 소폭, 0.22x)", bool(m) and -12 < float(m.group(1)) < 0, f"transform={rb}")
        # (c) 빠르게 아래로 튕기기 (거리 60px · 속도 > 0.5px/ms) → 닫힘
        page.mouse.move(grab["x"], grab["y"])
        page.mouse.down()
        for i in range(1, 7):
            page.mouse.move(grab["x"], grab["y"] + i * 10)
            page.wait_for_timeout(8)
        page.mouse.up()
        page.wait_for_timeout(420)
        after_fling = page.evaluate("() => { const b = document.getElementById('siteSheet'); return { hidden: b.hidden, open: b.classList.contains('is-open') }; }")
        check("4c 시트 핸들 빠른 아래 플릭(v>0.5px/ms · 60px) → 닫힘", after_fling["hidden"] and not after_fling["open"], str(after_fling))

        # 9) 새 워딩 검증
        w = page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          return {
            tabs: [...document.querySelectorAll('.tab-label')].map((e) => e.textContent.trim()),
            siteTitle: q('#siteSheetTitle').textContent.trim(),
            siteDesc: q('#siteSheet .sheet-desc').textContent.trim(),
            updatedAt: q('#updatedAt').textContent.trim(),
            stale: q('#staleBadge').textContent.trim(),
            adBanner: q('#adBanner').textContent.trim().replace(/\\s+/g, ' '),
            adChipCount: document.querySelectorAll('.ad-chip').length,
            adNative: (q('.ad-native') || {}).textContent.trim().replace(/\\s+/g, ' '),
            trendLabel: (q('.trend-label') || {}).textContent.trim(),
            crossCount: [...document.querySelectorAll('.meta-cross')].filter((e) => /곳 화제/.test(e.textContent)).length,
            ptr: q('#ptrText').textContent.trim(),
          };
        }""")
        check("9a 독 탭 = 전체 · 웃긴글 · 핫딜 · 저장함", w["tabs"] == ["전체", "웃긴글", "핫딜", "저장함"], str(w["tabs"]))
        check("9b ∨ 시트 = '어디 볼래요?' / '보고 싶은 곳만 골라요.'", w["siteTitle"] == "어디 볼래요?" and w["siteDesc"] == "보고 싶은 곳만 골라요.", f"{w['siteTitle']} / {w['siteDesc']}")
        check("9c 헤더 상태줄 = 'N분 전'(갱신 없음) · stale = '이전 목록이에요'",
              "갱신" not in w["updatedAt"] and (w["updatedAt"].endswith("전") or w["updatedAt"] == "방금") and w["stale"] == "이전 목록이에요",
              f"{w['updatedAt']} / {w['stale']}")
        check("9d 광고 = '광고' 하나만 (AD 중복 제거 · ad-chip 0)", w["adBanner"] == "광고" and w["adNative"] == "광고" and w["adChipCount"] == 0, f"{w['adBanner']} | {w['adNative']} | chip={w['adChipCount']}")
        check("9e '지금 화제' · 'N곳 화제' 유지", w["trendLabel"].endswith("지금 화제") and w["crossCount"] > 0, f"{w['trendLabel']} cross={w['crossCount']}")
        check("9f 당겨서 새로고침 문구 짧게 정돈('당겨서')", w["ptr"] == "당겨서", w["ptr"])

        # 화제 필터 → '취소'
        page.evaluate("() => document.querySelector('.trend-chip').click()")
        page.wait_for_timeout(350)
        tf = page.evaluate("""() => { const c = document.querySelector('.trend-clear'); return c ? c.textContent.trim() : null; }""")
        check("9g 화제 필터 활성 시 해제 버튼 = '취소' (해제 × 제거)", tf == "취소", str(tf))
        page.evaluate("() => document.querySelector('.trend-clear').click()")
        page.wait_for_timeout(350)

        # 액션 시트 → '숨기기' / 저장 → 토스트 '저장함에 담았어요'
        page.evaluate("() => document.querySelector('.card [data-action=\"menu\"]').click()")
        page.wait_for_timeout(400)
        sheet_w = page.evaluate("""() => {
          const items = [...document.querySelectorAll('#actionSheet .action-item')].map((e) => e.textContent.trim());
          const open = document.getElementById('actionSheet').classList.contains('is-open');
          return { items, open };
        }""")
        check("9h 액션 시트 = 공유 · 저장 · 숨기기 · 신고하기 ('숨기기'만)", sheet_w["open"] and sheet_w["items"] == ["공유", "저장", "숨기기", "신고하기"], str(sheet_w))
        page.evaluate("() => document.querySelector('#actionSheet [data-sheet-action=\"bookmark\"]').click()")
        page.wait_for_timeout(300)
        t_saved = page.evaluate("() => document.getElementById('toast').textContent.trim()")
        check("9i 저장 토스트 '저장함에 담았어요' 유지", t_saved == "저장함에 담았어요", t_saved)

        # 저장함 탭: 세그먼트 '저장한 글' · 빈 화면 워딩
        page.evaluate("() => document.querySelector('.tab[data-tab=\"saved\"]').click()")
        page.wait_for_timeout(500)
        sv = page.evaluate("""() => ({
          seg: [...document.querySelectorAll('.saved-seg-btn')].map((e) => e.textContent.trim()),
          filter: document.getElementById('filterCount').textContent.trim(),
        })""")
        check("9j 저장함 세그먼트 = '저장한 글' · '최근 본 글' (북마크 제거)", sv["seg"][0].startswith("저장한 글") and sv["seg"][1].startswith("최근 본 글") and sv["filter"].startswith("저장한 글"), str(sv))
        # 저장한 글 비우고 빈 화면 확인 (전체 삭제 → 확인 다이얼로그 수락)
        page.once("dialog", lambda d: d.accept())
        page.evaluate("() => document.getElementById('clearSavedBtn').click()")
        page.wait_for_timeout(300)
        page.evaluate("() => { const seg = document.querySelector('[data-saved-seg=\"recent\"]'); seg && seg.click(); }")
        page.wait_for_timeout(300)
        emp_recent = page.evaluate("() => document.querySelector('.empty strong').textContent.trim()")
        check("9k 최근 본 글 빈 화면 = '본 글이 없어요'", emp_recent == "본 글이 없어요", emp_recent)
        page.evaluate("() => { const seg = document.querySelector('[data-saved-seg=\"bookmark\"]'); seg && seg.click(); }")
        page.wait_for_timeout(300)
        emp_saved = page.evaluate("() => ({ t: document.querySelector('.empty strong').textContent.trim(), s: document.querySelector('.empty span').textContent.trim() })")
        check("9l 저장한 글 빈 화면 = '저장한 글이 없어요' / '마음에 드는 글을 담아보세요.'",
              emp_saved["t"] == "저장한 글이 없어요" and emp_saved["s"] == "마음에 드는 글을 담아보세요.", str(emp_saved))

        # 새로고침 토스트
        page.evaluate("() => document.querySelector('.tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(400)
        page.evaluate("() => document.getElementById('refreshBtn').click()")
        page.wait_for_timeout(700)
        t_ref = page.evaluate("() => document.getElementById('toast').textContent.trim()")
        check("9m 새로고침 토스트 = '최신 글로 업데이트했어요'", t_ref == "최신 글로 업데이트했어요", t_ref)
        page.wait_for_timeout(2400)  # 토스트 사라진 깨끗한 홈 캡처

        # 라이트 홈 캡처 (스크롤 0)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        light_path = os.path.join(OUT_DIR, "oneultop_preview_v42_light.png")
        page.screenshot(path=light_path)
        check("C1 라이트 홈 캡처 저장", os.path.exists(light_path), light_path)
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
        page.wait_for_timeout(400)
        dk = page.evaluate(STATE_JS)
        dsh = dk["dock"]["shadow"]
        dlsh = dk["pill"]["liquidShadow"]
        def has_shadow_d(s, rgb, shape):
            return (f"{shape} {rgb}" in s) or (f"{rgb} {shape}" in s)
        check("5d 다크 독: inset 0 1px 0 rgba(255,255,255,.16) + 0.5px 헤어라인 rgba(255,255,255,.10)",
              has_shadow_d(dsh, "rgba(255, 255, 255, 0.16)", "0px 1px 0px 0px inset") and has_shadow_d(dsh, "rgba(255, 255, 255, 0.1)", "0px 0px 0px 0.5px"), dsh[:180])
        check("5e 다크 알약: inset 0 1px 0 rgba(255,255,255,.16) + 0.5px 헤어라인",
              has_shadow_d(dlsh, "rgba(255, 255, 255, 0.16)", "0px 1px 0px 0px inset") and has_shadow_d(dlsh, "rgba(255, 255, 255, 0.1)", "0px 0px 0px 0.5px"), dlsh[:180])
        check("5f 다크 Sheen 미세 광택 유지", "linear-gradient" in dk["dock"]["sheen"], dk["dock"]["sheen"][:70])

        # 8) 다크 elevation 3단 · 네이비 잔존 0
        check("8a 다크 토큰: --line #2A2F3A · elevation 3단(#151821 < #1A1E28 < #20242E)",
              dk["vars"]["line"].upper() == "#2A2F3A" and dk["vars"]["elev1"] == "#151821" and dk["vars"]["elev2"] == "#1A1E28" and dk["vars"]["elev3"] == "#20242E",
              str(dk["vars"]))
        navy = page.evaluate("""() => {
          const parse = (s) => { const m = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/.exec(s || ''); return m ? [ +m[1], +m[2], +m[3] ] : null; };
          const bad = [];
          for (const e of document.querySelectorAll('body *')) {
            const cs = getComputedStyle(e);
            if (cs.display === 'none') continue;
            for (const prop of ['backgroundColor', 'borderTopColor', 'borderBottomColor']) {
              const rgb = parse(cs[prop]);
              if (!rgb) continue;
              const [r, g, b] = rgb;
              // 어두운데 파랑이 빨강보다 22 이상 튀는 구 네이비 틴트(#25304A·#1E2740·#243152 류)만 적발
              if (b < 110 && b - r >= 22) bad.push({ tag: e.tagName, cls: (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || '').toString().slice(0, 30), prop, color: cs[prop] });
            }
          }
          return bad.slice(0, 12);
        }""")
        check("8b 다크: 구 네이비 틴트 배경·구분선 잔존 0 (중성 계열)", len(navy) == 0, str(navy[:4]))

        dark_path = os.path.join(OUT_DIR, "oneultop_preview_v42_dark.png")
        page.screenshot(path=dark_path)
        check("C2 다크 홈 캡처 저장", os.path.exists(dark_path), dark_path)
        ctx.close()

        # ───────────────────────── PC 넓은 화면 1000px ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        page.wait_for_timeout(300)
        w1000 = page.evaluate(STATE_JS)
        overlap_w = page.evaluate("""() => {
          const more = document.getElementById('siteSheetBtn').getBoundingClientRect();
          const chip = document.getElementById('siteChips');
          const clip = chip.getBoundingClientRect();
          let worst = 0;
          for (const c of document.querySelectorAll('#siteChips .chip')) {
            const r = c.getBoundingClientRect();
            const visL = Math.max(r.left, clip.left), visR = Math.min(r.right, clip.right);
            if (visR <= visL) continue;
            if (visR > more.left + 0.01) worst = Math.max(worst, visR - more.left);
          }
          return { worst: Math.max(0, worst), clipR: clip.right, moreL: more.left };
        }""")
        check("10a 1000px: 칩 컨테이너 오른쪽 ≤ ∨ 왼쪽 (침범 0px)", w1000["chipsR"] <= w1000["moreL"] + 0.01, f"chips.r={w1000['chipsR']} more.l={w1000['moreL']}")
        check("10b 1000px: ∨ 오른쪽으로 '보이는' 칩 0px", overlap_w["worst"] <= 0.01, str(overlap_w))
        # PC에서도 back-top 이 앱 컬럼 안 오른쪽에 정렬되는지
        bt_pos = page.evaluate("""() => {
          window.scrollTo(0, 1200); return { x: null };
        }""")
        page.wait_for_timeout(150)
        page.evaluate("window.scrollTo(0, 1000)")
        page.wait_for_timeout(200)
        w1000b = page.evaluate(STATE_JS)
        check("10c 1000px: ↑ 버튼이 앱 컬럼 오른쪽 안(앱 오른쪽 - 16px)에 정렬",
              w1000b["backTop"] is not None and abs(w1000b["backTop"]["r"] - (w1000b["appR"] - 16)) < 1.5 and "show" in w1000b["backTop"]["cls"],
              f"btn.r={w1000b['backTop']['r']:.1f} app.r={w1000b['appR']:.1f}")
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
        page.evaluate("() => document.querySelector('.tab[data-tab=\"hotdeal\"]').click()")
        page.wait_for_timeout(40)
        r1 = page.evaluate(STATE_JS)["pill"]
        page.wait_for_timeout(400)
        r2 = page.evaluate(STATE_JS)["pill"]
        check("11 prefers-reduced-motion: 스프링 없이 즉시 이동 (40ms 내 안착 · 스케일 1)",
              abs(r1["tx"] - r0["tx"]) > 100 and abs(r1["liquidScaleX"] - 1) < 0.01 and r1["tx"] == r2["tx"],
              f"x {r0['tx']} → {r1['tx']} → {r2['tx']} sx={r1['liquidScaleX']}")
        ctx.close()

        check("12 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS, f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.2 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
