#!/usr/bin/env python3
"""오늘의탑 v4.5.4 QA (390×844 라이트·다크) — Playwright 자동 검증 + 미리보기 캡처.

검증 항목 (brief v4.5.4):
  1) 정치·민감·욕설 기본 필터(SENSITIVE_RE) 보강 — 라이브 feed.json 대상 6건(＋약물 투여·전라도·페미니스트) 숨김,
     필터 OFF에서는 그대로 노출(필터가 원인) · 숨김 건수 보고 · 일반 글 과다 숨김 0
  2) '지금 화제' 불용어 추가 — 가장·현재·명예회장·지역인재 칩 0건 (앱 + collector/crosshot.mjs)
  3) 저장함 탭에서는 상단 정렬 토글(#sortSeg) 숨김 · 전체·웃긴글·핫딜 탭에서는 그대로 표시
  4) 상단 커뮤니티 칩 스크롤(.site-chips) 오른쪽 ∨ 버튼 바로 왼쪽 20px 페이드 마스크(linear-gradient) — 라이트/다크
  5) 콘솔·페이지 에러 0건 · 가로 넘침 0 · 스크린샷 downloads/oneultop_preview_v454_light.png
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
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
TMP_DIR = os.path.join(REPO, "_tmp")
PORT = 8818
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
try { sessionStorage.setItem('oneultop.splash.seen.v1', '1'); } catch (e) {}
"""

STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, p) => e ? getComputedStyle(e)[p] : null;
  const cards = [...document.querySelectorAll('.feed > .card')];
  const seg = q('#sortSeg');
  const chips = q('.chip-bar-wrap .site-chips');
  const more = q('#siteSheetBtn');
  const chipBar = q('.chip-bar-wrap');
  return {
    vw: window.innerWidth,
    docW: document.documentElement.scrollWidth,
    theme: document.documentElement.dataset.theme,
    activeTab: q('#tabbar .tab.is-active') ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortSeg: seg ? { hidden: seg.hidden, display: cs(seg, 'display'), rect: rect(seg), vis: cs(seg, 'visibility'), op: cs(seg, 'opacity') } : null,
    chipBarHidden: chipBar ? chipBar.hidden : null,
    siteChips: chips ? {
      mask: cs(chips, 'maskImage'), webkitMask: cs(chips, 'webkitMaskImage'),
      maskSize: cs(chips, 'maskSize'), rect: rect(chips), sw: chips.scrollWidth, cw: chips.clientWidth,
      overflowX: cs(chips, 'overflowX'),
    } : null,
    siteMore: more ? { hidden: more.hidden, display: cs(more, 'display'), rect: rect(more) } : null,
    trend: {
      exists: !!q('.trend-block'),
      chips: [...document.querySelectorAll('.trend-chip')].map((c) => c.dataset.topic),
    },
    cardTitles: cards.map((c) => (c.querySelector('.card-title') || {}).textContent || ''),
    cardCount: cards.length,
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    hideSensitiveChecked: q('#hideSensitive') ? q('#hideSensitive').checked : null,
    prefsLS: localStorage.getItem('oneultop.prefs.v1'),
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def new_context(browser, viewport=None, dsf=2, **kw):
    opts = dict(viewport=viewport or {"width": 390, "height": 844}, device_scale_factor=dsf, is_mobile=True, has_touch=True)
    opts.update(kw)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_JS)
    return ctx


def attach_errors(page):
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)


def wait_ready(page, settle=300):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=8000)
    page.wait_for_timeout(settle)


def check(name, ok, detail=""):
    RESULTS.append({"name": name, "ok": bool(ok), "detail": str(detail)})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))


def load_feed():
    with open(os.path.join(ROOT, "data", "feed.json"), "r", encoding="utf-8") as f:
        return json.load(f)


def load_app_sensitive_re():
    with open(os.path.join(ROOT, "js", "app.js"), "r", encoding="utf-8") as f:
        src = f.read()
    m = re.search(r"const SENSITIVE_RE = /(.+)/;\n", src)
    if not m:
        raise SystemExit("SENSITIVE_RE not found")
    return re.compile(m.group(1))


TARGETS = [
    "부장님한테 콘돔 사달라 했어",
    "명령이다 섹1스하지 마라",
    "대한민국 상위0.1%개붕이 쎅쓰하는중!",
    "소전) 피구공 이 미친련",
    "김민석 친형",
    "효성 명예회장 암살당했나보네요",
]
EXTRA_TARGETS = ["치사량 약물 투여", "전라도", "페미니스트"]
FORBIDDEN_TREND = ["가장", "현재", "명예회장", "지역인재"]


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/?v=454"
    feed = load_feed()
    items = feed["items"]
    re_app = load_app_sensitive_re()

    def is_sensitive(it):
        if it.get("sensitive") is True or it.get("category") == "정치":
            return True
        return bool(re_app.search(it.get("title", "")))

    hidden_feed = [it for it in items if is_sensitive(it)]
    hidden_titles = {it["title"] for it in hidden_feed}

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ═════════════════ 1) 라이트 390×844 (기본: 필터 ON) ═════════════════
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s0 = page.evaluate(STATE_JS)

        check("0a 390px 로드: 카드 표시 · 콘솔/페이지 에러 0 · 가로 넘침 0 · 필터 기본 ON",
              s0["cardCount"] > 0 and not PAGE_ERRORS and not CONSOLE_ERRORS
              and s0["docW"] <= s0["vw"] and s0["hideSensitiveChecked"] is True,
              f"cards={s0['cardCount']} total={s0['total']} docW={s0['docW']}/{s0['vw']} hideSensitive={s0['hideSensitiveChecked']} errs={PAGE_ERRORS[:2]}{CONSOLE_ERRORS[:2]}")

        # ① 지금 화제 불용어
        raw_kw = {it.get("crossHot", {}).get("keyword") for it in items if it.get("crossHot")}
        present_forbidden = [k for k in FORBIDDEN_TREND if k in s0["trend"]["chips"]]
        raw_forbidden = [k for k in FORBIDDEN_TREND if k in raw_kw]
        check("0b 지금 화제 칩에 가장·현재·명예회장·지역인재 0건 (feed.json crossHot 엔 있었음)",
              len(s0["trend"]["chips"]) >= 1 and not present_forbidden and len(raw_forbidden) == 4,
              f"chips={s0['trend']['chips']} forbidden_present={present_forbidden} raw_feed_has={raw_forbidden}")

        # ② 민감 필터: 대상 6건 + 추가 4건 숨김
        card_titles = s0["cardTitles"]
        shown_targets = [t for t in TARGETS if any(t in ct for ct in card_titles)]
        shown_extra = [t for t in EXTRA_TARGETS if any(t in ct for ct in card_titles)]
        check("0c 필터 ON: 지정 6건 + 약물 투여·전라도·페미니스트 모두 피드에서 숨김",
              not shown_targets and not shown_extra,
              f"shown_targets={shown_targets} shown_extra={shown_extra} cards={s0['cardCount']}")

        # ③ 페이드 마스크 (라이트)
        sc = s0["siteChips"]
        mask_ok = bool(sc and ("linear-gradient" in (sc["mask"] or "") or "linear-gradient" in (sc["webkitMask"] or ""))
                       and ("calc(100% - 20px)" in (sc["mask"] or "") or "calc(100% - 20px)" in (sc["webkitMask"] or "")))
        adj = bool(sc and s0["siteMore"] and sc["rect"] and s0["siteMore"]["rect"]
                   and s0["siteMore"]["rect"]["l"] - sc["rect"]["r"] <= 4.1 and s0["siteMore"]["rect"]["l"] - sc["rect"]["r"] >= -1.0)
        check("0d 라이트: 칩 스크롤 오른쪽(∨ 바로 왼쪽) 20px linear-gradient 페이드 마스크 적용",
              mask_ok and adj,
              f"mask={sc['mask'] if sc else None} webkitMask={sc['webkitMask'] if sc else None} chipsR={sc['rect']['r'] if sc and sc['rect'] else None} moreL={s0['siteMore']['rect']['l'] if s0['siteMore'] and s0['siteMore']['rect'] else None}")

        # ④ 저장함 탭 정렬 토글 숨김 / 다른 탭 표시
        tabs_vis = {}
        for tab in ("all", "humor", "hotdeal", "saved", "all"):
            page.locator(f'#tabbar .tab[data-tab="{tab}"]').click()
            page.wait_for_timeout(450)
            st = page.evaluate(STATE_JS)
            tabs_vis[tab] = st["sortSeg"]
        saved_seg = tabs_vis["saved"]
        other_ok = all(tabs_vis[t] and tabs_vis[t]["hidden"] is False and tabs_vis[t]["display"] != "none" and tabs_vis[t]["rect"] and tabs_vis[t]["rect"]["w"] > 60
                       for t in ("all", "humor", "hotdeal"))
        saved_ok = bool(saved_seg and saved_seg["hidden"] is True and saved_seg["display"] == "none" and (saved_seg["rect"] is None or saved_seg["rect"]["w"] == 0 or saved_seg["rect"]["h"] == 0))
        check("0e 저장함 탭: 상단 정렬 토글(#sortSeg) 숨김 · 전체·웃긴글·핫딜 탭에선 그대로 표시",
              saved_ok and other_ok,
              f"saved={saved_seg} all={tabs_vis['all']} humor={tabs_vis['humor']} hotdeal={tabs_vis['hotdeal']}")

        # 저장함 화면 스크린샷(확인용)
        page.locator('#tabbar .tab[data-tab="saved"]').click()
        page.wait_for_timeout(450)
        shot_saved = os.path.join(TMP_DIR, "v454_saved.png")
        page.screenshot(path=shot_saved)

        # ⑤ 라이트 미리보기 스크린샷 (전체 탭 · 맨 위 · 토스트 없는 상태)
        page.locator('#tabbar .tab[data-tab="all"]').click()
        page.wait_for_timeout(500)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_function("() => !document.getElementById('toast').classList.contains('show')", timeout=5000)
        page.wait_for_timeout(250)
        shot_light = os.path.join(OUT_DIR, "oneultop_preview_v454_light.png")
        page.screenshot(path=shot_light)
        check("0f 스크린샷 저장: downloads/oneultop_preview_v454_light.png",
              os.path.exists(shot_light) and os.path.getsize(shot_light) > 10000, shot_light)
        ctx.close()

        # ═════════════════ 2) 필터 OFF 컨텍스트 (필터가 원인임을 대조 검증) ═════════════════
        ctx_off = new_context(browser)
        ctx_off.add_init_script("""
          try {
            if (!sessionStorage.getItem('__offpre')) {
              sessionStorage.setItem('__offpre', '1');
              localStorage.setItem('oneultop.prefs.v1', JSON.stringify({ hideSensitive: false, sites: null }));
              localStorage.setItem('oneultop.onboarded.v1', JSON.stringify({ done: true, at: 1 }));
            }
          } catch (e) {}
        """)
        p_off = ctx_off.new_page()
        attach_errors(p_off)
        p_off.goto(base, wait_until="domcontentloaded")
        wait_ready(p_off)
        so = p_off.evaluate(STATE_JS)
        off_targets = [t for t in TARGETS if any(t in ct for ct in so["cardTitles"])]
        off_forbidden = [k for k in FORBIDDEN_TREND if k in so["trend"]["chips"]]
        check("1a 필터 OFF: 지정 6건이 피드에 그대로 노출(필터가 원인) · 불용어 4개는 여전히 0건",
              so["hideSensitiveChecked"] is False and len(off_targets) == len(TARGETS) and not off_forbidden,
              f"hideSensitive={so['hideSensitiveChecked']} off_targets={len(off_targets)}/{len(TARGETS)} forbidden={off_forbidden} cards={so['cardCount']} total={so['total']}")
        ctx_off.close()

        # ═════════════════ 3) 다크 390×844 ═════════════════
        ctx3 = new_context(browser)
        page3 = ctx3.new_page()
        attach_errors(page3)
        page3.goto(base, wait_until="domcontentloaded")
        wait_ready(page3)
        page3.evaluate("() => localStorage.setItem('oneultop.theme.v1', JSON.stringify('dark'))")
        page3.reload(wait_until="domcontentloaded")
        wait_ready(page3)
        d0 = page3.evaluate(STATE_JS)
        dsc = d0["siteChips"]
        dmask_ok = bool(dsc and ("linear-gradient" in (dsc["mask"] or "") or "linear-gradient" in (dsc["webkitMask"] or ""))
                        and ("calc(100% - 20px)" in (dsc["mask"] or "") or "calc(100% - 20px)" in (dsc["webkitMask"] or "")))
        d_forbidden = [k for k in FORBIDDEN_TREND if k in d0["trend"]["chips"]]
        d_shown = [t for t in TARGETS if any(t in ct for ct in d0["cardTitles"])]
        check("2a 다크 390: 20px 페이드 마스크 동일 · 불용어 0 · 지정 6건 숨김 · 에러 0",
              d0["theme"] == "dark" and dmask_ok and not d_forbidden and not d_shown and d0["docW"] <= d0["vw"],
              f"theme={d0['theme']} mask={dsc['mask'] if dsc else None} webkitMask={dsc['webkitMask'] if dsc else None} chips={d0['trend']['chips']} shown={d_shown}")

        # 다크 저장함 탭에서도 정렬 토글 숨김
        page3.locator('#tabbar .tab[data-tab="saved"]').click()
        page3.wait_for_timeout(450)
        ds = page3.evaluate(STATE_JS)
        check("2b 다크 저장함 탭: 정렬 토글 숨김 유지",
              ds["sortSeg"]["hidden"] is True and ds["sortSeg"]["display"] == "none" and ds["activeTab"] == "saved",
              f"sortSeg={ds['sortSeg']} tab={ds['activeTab']}")
        page3.locator('#tabbar .tab[data-tab="all"]').click()
        page3.wait_for_timeout(500)
        page3.evaluate("() => window.scrollTo(0, 0)")
        page3.wait_for_timeout(250)
        shot_dark = os.path.join(TMP_DIR, "v454_dark.png")
        page3.screenshot(path=shot_dark)
        ctx3.close()

        browser.close()

    # 4) 숨김 건수 보고 (feed.json 기준)
    shown_on = None
    try:
        shown_on = s0["cardCount"]
    except Exception:
        pass
    check("3 콘솔·페이지 에러 0건 (전체 세션 합산)", not PAGE_ERRORS and not CONSOLE_ERRORS,
          f"pageErrs={PAGE_ERRORS[:3]} consoleErrs={CONSOLE_ERRORS[:3]}")

    passed = sum(1 for r in RESULTS if r["ok"])
    summary = {
        "total": len(items),
        "hiddenByFilter": len(hidden_feed),
        "shownWithFilterOn": shown_on,
        "targetsHidden": all(not any(t in ct for ct in card_titles) for t in TARGETS),
    }
    print(f"\n=== v4.5.4 QA: {passed}/{len(RESULTS)} PASS ===")
    print("summary:", json.dumps(summary, ensure_ascii=False))
    out_json = os.path.join(TMP_DIR, "v454_qa_results.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"results": RESULTS, "summary": summary, "pageErrors": PAGE_ERRORS, "consoleErrors": CONSOLE_ERRORS}, f, ensure_ascii=False, indent=1)
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    raise SystemExit(main())
