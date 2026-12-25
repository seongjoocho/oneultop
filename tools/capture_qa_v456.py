#!/usr/bin/env python3
"""오늘의탑 v4.5.6 QA (390×844) — Playwright 자동 검증.

검증 항목 (brief v4.5.6):
  1) 전·현직 대통령 정치 키워드 누수 차단 — 라이브 feed.json '노무현' 글 숨김(필터 ON),
     필터 OFF 에서는 그대로 노출(필터가 원인) · 일반 글 과다 숨김 0
  2) '지금 화제' 불용어 5개(많이·때문에·좋아요·시즌·정신이) 칩 0건 (feed.json crossHot 엔 있었음)
     · 정상 키워드(공공기관·한국은행·금융·고양이·대참사·산타복·서태지) 보존
  3) 콘솔·페이지 에러 0건 · 가로 넘침 0 · 스크린샷 downloads/oneultop_preview_v456_light.png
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
PORT = 8819
os.makedirs(OUT_DIR, exist_ok=True)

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
  const cards = [...document.querySelectorAll('.feed > .card')];
  return {
    vw: window.innerWidth,
    docW: document.documentElement.scrollWidth,
    trend: {
      exists: !!q('.trend-block'),
      chips: [...document.querySelectorAll('.trend-chip')].map((c) => c.dataset.topic),
    },
    cardTitles: cards.map((c) => (c.querySelector('.card-title') || {}).textContent || ''),
    cardCount: cards.length,
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    hideSensitiveChecked: q('#hideSensitive') ? q('#hideSensitive').checked : null,
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def new_context(browser, **kw):
    opts = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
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


TARGETS = ["어째 노무현 시즌2 같네요"]
FORBIDDEN_TREND = ["많이", "때문에", "좋아요", "시즌", "정신이"]
PRESERVED_TREND = ["공공기관", "한국은행", "금융", "고양이", "대참사", "산타복", "서태지"]


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/?v=456"
    feed = load_feed()
    items = feed["items"]
    re_app = load_app_sensitive_re()
    raw_kw = {it.get("crossHot", {}).get("keyword") for it in items if it.get("crossHot")}
    raw_forbidden = [k for k in FORBIDDEN_TREND if k in raw_kw]

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s0 = page.evaluate(STATE_JS)

        check("0a 390px 로드: 카드 표시 · 콘솔/페이지 에러 0 · 가로 넘침 0 · 필터 기본 ON",
              s0["cardCount"] > 0 and not PAGE_ERRORS and not CONSOLE_ERRORS
              and s0["docW"] <= s0["vw"] and s0["hideSensitiveChecked"] is True,
              f"cards={s0['cardCount']} total={s0['total']} docW={s0['docW']}/{s0['vw']} errs={PAGE_ERRORS[:2]}{CONSOLE_ERRORS[:2]}")

        present_forbidden = [k for k in FORBIDDEN_TREND if k in s0["trend"]["chips"]]
        kept = [k for k in PRESERVED_TREND if k in s0["trend"]["chips"]]
        check("0b 지금 화제 칩에 많이·때문에·좋아요·시즌·정신이 0건 (feed.json crossHot 엔 5개 모두 있었음)",
              len(s0["trend"]["chips"]) >= 1 and not present_forbidden and len(raw_forbidden) == 5,
              f"chips={s0['trend']['chips']} forbidden_present={present_forbidden} raw_feed_has={raw_forbidden}")

        check("0c 정상 고유 키워드 7개(공공기관·한국은행·금융·고양이·대참사·산타복·서태지) 그대로 보존",
              len(kept) == len(PRESERVED_TREND),
              f"kept={kept}")

        shown_targets = [t for t in TARGETS if any(t in ct for ct in s0["cardTitles"])]
        check("0d 필터 ON: 노무현 글 피드에서 숨김",
              not shown_targets,
              f"shown={shown_targets} cards={s0['cardCount']}")

        shot_light = os.path.join(OUT_DIR, "oneultop_preview_v456_light.png")
        page.screenshot(path=shot_light)
        check("0e 스크린샷 저장: downloads/oneultop_preview_v456_light.png",
              os.path.exists(shot_light) and os.path.getsize(shot_light) > 10000, shot_light)
        ctx.close()

        # 필터 OFF 컨텍스트 (필터가 원인임을 대조 검증)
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
        check("1a 필터 OFF: 노무현 글이 그대로 노출(필터가 원인) · 불용어 5개는 여전히 0건",
              so["hideSensitiveChecked"] is False and len(off_targets) == len(TARGETS) and not off_forbidden,
              f"hideSensitive={so['hideSensitiveChecked']} off_targets={off_targets} forbidden={off_forbidden} cards={so['cardCount']}")
        ctx_off.close()

        browser.close()

    # 숨김 건수 보고 (feed.json 기준)
    hidden = sum(1 for it in items if it.get("sensitive") is True or it.get("category") == "정치" or re_app.search(it.get("title", "")))
    check("2 숨김 건수 보고", True, f"feed {len(items)}건 중 {hidden}건 숨김 → 화면 {len(items) - hidden}건")
    check("3 콘솔·페이지 에러 0건 (전체 세션 합산)", not PAGE_ERRORS and not CONSOLE_ERRORS,
          f"pageErrs={PAGE_ERRORS[:3]} consoleErrs={CONSOLE_ERRORS[:3]}")

    failed = [r for r in RESULTS if not r["ok"]]
    print(f"\n{'ALL PASS' if not failed else 'FAIL'} — {len(RESULTS) - len(failed)}/{len(RESULTS)}")
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
