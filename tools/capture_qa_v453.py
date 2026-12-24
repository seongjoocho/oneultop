#!/usr/bin/env python3
"""오늘의탑 v4.5.3 QA (390×844 라이트·다크, 360×740) — Playwright 자동 검증 + 미리보기 캡처.

검증 항목 (brief v4.5.3):
  1) 정렬/필터 역할 분리 — '정렬' 라벨·aria-label, 지금 화제 칩=주제 필터,
     칩 선택/해제해도 정렬(popular/rising/latest) 절대 유지, 첫 선택 1회 토스트 1줄
  2) 북마크 추가 시 하단 독 저장함 아이콘 우상단 6px 점 표시(톡 애니메이션),
     저장함 탭 진입 시 해제 + localStorage 유지
  3) 마지막 탭·정렬·스크롤 위치 복원(feed 렌더 후 rAF 1회), 새 탭/전체 복귀 시 최상단,
     저장함 탭·스크롤 0 안전 처리
  4) 콘솔·페이지 에러 0건 · 기존 v4.5.2/v4.5.1 구조 회귀 0
"""
import functools
import http.server
import json
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8817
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
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, p) => e ? getComputedStyle(e)[p] : null;
  const cards = [...document.querySelectorAll('.feed > .card')];
  const dotEl = q('#savedTabDot');
  const dotIco = dotEl ? dotEl.closest('.tab-ico') : null;
  const dotTab = dotEl ? dotEl.closest('.tab') : null;
  const toastEl = q('#toast');
  const hs = q('.header-sub');
  const sortBtns = [...document.querySelectorAll('#sortSeg .sort-btn')].map((b) => ({
    opt: b.dataset.sortOpt, on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'),
    aria: b.getAttribute('aria-label'), title: b.title, text: b.textContent.trim(), rect: rect(b),
  }));
  return {
    vw: window.innerWidth,
    docW: document.documentElement.scrollWidth,
    theme: document.documentElement.dataset.theme,
    scrollY: Math.round(window.scrollY || 0),
    activeTab: (q('#tabbar .tab.is-active') || {}).dataset ? q('#tabbar .tab.is-active').dataset.tab : null,
    sortBtns,
    sortSegAria: q('#sortSeg') ? q('#sortSeg').getAttribute('aria-label') : null,
    sortLabel: q('.sort-label') ? q('.sort-label').textContent.trim() : null,
    sortLabelRect: rect(q('.sort-label')),
    headerSub: hs ? { sw: hs.scrollWidth, cw: hs.clientWidth, rect: rect(hs) } : null,
    trend: {
      exists: !!q('.trend-block'), aria: q('.trend-block') ? q('.trend-block').getAttribute('aria-label') : null,
      role: q('.trend-block') ? q('.trend-block').dataset.role : null,
      chips: [...document.querySelectorAll('.trend-chip')].map((c) => ({ kw: c.dataset.topic, on: c.classList.contains('is-active'), text: c.textContent.trim() })),
      guide: q('.trend-guide') ? q('.trend-guide').textContent.replace(/\\s+/g, ' ').trim() : null,
    },
    toast: toastEl ? {
      text: toastEl.textContent.trim(), show: toastEl.classList.contains('show'),
      h: +toastEl.getBoundingClientRect().height.toFixed(1), sw: toastEl.scrollWidth, cw: toastEl.clientWidth,
    } : null,
    cards: cards.map((c) => ({ id: c.dataset.id, title: (c.querySelector('.card-title') || {}).textContent || '' })),
    cardCount: cards.length,
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    dot: dotEl ? {
      hidden: dotEl.hidden, display: cs(dotEl, 'display'), opacity: cs(dotEl, 'opacity'),
      w: +dotEl.getBoundingClientRect().width.toFixed(2), h: +dotEl.getBoundingClientRect().height.toFixed(2),
      bg: cs(dotEl, 'backgroundColor'), anim: cs(dotEl, 'animationName'), cls: dotEl.className,
      rect: rect(dotEl), ico: rect(dotIco), tab: rect(dotTab),
    } : null,
    savedBadge: q('#savedBadge') ? { hidden: q('#savedBadge').hidden, text: q('#savedBadge').textContent.trim() } : null,
    chipBarHidden: q('.chip-bar-wrap') ? q('.chip-bar-wrap').hidden : null,
    allChipParent: q('#allChip') ? q('#allChip').parentElement.className : null,
    siteChipCount: document.querySelectorAll('#siteChips .chip').length,
    hasSiteSheetBtn: !!q('#siteSheetBtn'),
    hasBackTop: !!q('#backTopBtn'),
    hasNextBar: !!q('#nextBar'),
    lastViewLS: localStorage.getItem('oneultop.lastView.v1'),
    sortLS: localStorage.getItem('oneultop.sort.v1'),
    savedUnreadLS: localStorage.getItem('oneultop.savedUnread.v1'),
    topicTipLS: localStorage.getItem('oneultop.topicTipShown.v1'),
    savedLS: localStorage.getItem('oneultop.saved.v1'),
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


def wait_ready(page, settle=250):
    page.wait_for_function("() => !document.getElementById('splash') && document.querySelectorAll('.feed > .card').length > 0", timeout=8000)
    page.wait_for_timeout(settle)


def check(name, ok, detail=""):
    RESULTS.append({"name": name, "ok": bool(ok), "detail": str(detail)})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))


def load_feed():
    with open(os.path.join(ROOT, "data", "feed.json"), "r", encoding="utf-8") as f:
        return json.load(f)


def topic_matches(item, kw):
    k = str(kw).lower()
    if k in str(item.get("title", "")).lower():
        return True
    c = item.get("crossHot")
    return bool(c and str(c.get("keyword", "")).lower() == k)


def open_first_bookmark(page):
    page.locator(".feed > .card").first.locator('[data-action="menu"]').click()
    page.wait_for_function("() => document.getElementById('actionSheet').classList.contains('is-open')", timeout=3000)
    page.locator('#actionSheet [data-sheet-action="bookmark"]').click()
    page.wait_for_timeout(500)


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/?v=453"
    feed = load_feed()
    by_id = {it["id"]: it for it in feed["items"]}

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ═════════════════ 1) 라이트 390×844 — 구조 + 정렬/필터 + 저장함 dot ═════════════════
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s0 = page.evaluate(STATE_JS)

        check("0a 390px 로드: 카드 표시 · 콘솔/페이지 에러 0 · 가로 넘침 0",
              s0["cardCount"] > 0 and not PAGE_ERRORS and not CONSOLE_ERRORS and s0["docW"] <= s0["vw"],
              f"cards={s0['cardCount']} total={s0['total']} docW={s0['docW']}/{s0['vw']} errs={PAGE_ERRORS[:2]}{CONSOLE_ERRORS[:2]}")
        check("0b 정렬 토글: '정렬' 라벨 + aria-label='정렬' + 3버튼 aria-label/타이틀 '정렬' 명확 · 상태줄 넘침 0",
              s0["sortLabel"] == "정렬" and s0["sortSegAria"] == "정렬"
              and [b["opt"] for b in s0["sortBtns"]] == ["popular", "rising", "latest"]
              and all("정렬" in (b["aria"] or "") for b in s0["sortBtns"])
              and s0["headerSub"]["sw"] <= s0["headerSub"]["cw"] + 1,
              f"label={s0['sortLabel']} aria={s0['sortSegAria']} btns={[b['aria'] for b in s0['sortBtns']]} hs={s0['headerSub']}")
        check("0c 지금 화제 = 주제 필터 영역(aria-label·data-role) · 칩 ≥ 1개",
              s0["trend"]["exists"] and s0["trend"]["role"] == "topic-filter"
              and "주제 필터" in (s0["trend"]["aria"] or "") and len(s0["trend"]["chips"]) >= 1,
              f"aria={s0['trend']['aria']} role={s0['trend']['role']} chips={[c['kw'] for c in s0['trend']['chips']][:6]}")
        check("0d 기존 구조 보존: 전체 칩 왼쪽 고정 슬롯 · 15곳 칩 · ∨ 시트 버튼 · ↑/↓ 버튼 · 다음 글 바",
              "chip-bar-wrap" in (s0["allChipParent"] or "") and s0["siteChipCount"] == 15
              and s0["hasSiteSheetBtn"] and s0["hasBackTop"] and s0["hasNextBar"],
              f"allParent={s0['allChipParent']} chips={s0['siteChipCount']}")

        # ── ① 정렬 유지 + 첫 토스트 1회 ──
        tip_texts = []
        for opt in ("popular", "rising", "latest"):
            page.locator(f'#sortSeg .sort-btn[data-sort-opt="{opt}"]').click()
            page.wait_for_timeout(450)
            sb = page.evaluate(STATE_JS)
            chip = next((c for c in sb["trend"]["chips"] if not c["on"]), sb["trend"]["chips"][0])
            kw = chip["kw"]
            before_ids = [c["id"] for c in sb["cards"]]
            page.locator(f'.trend-chip[data-topic="{kw}"]').first.click()
            page.wait_for_timeout(450)
            st = page.evaluate(STATE_JS)
            sort_on = [b["opt"] for b in st["sortBtns"] if b["on"]]
            sets = [b["opt"] for b in st["sortBtns"] if b["pressed"] == "true"]
            active_chip = [c["kw"] for c in st["trend"]["chips"] if c["on"]]
            sort_ls_val = json.loads(st["sortLS"]) if st["sortLS"] else "popular"
            check(f"1-{opt} 칩 선택해도 정렬 유지({opt}) + aria-pressed 동기화 · 결과 > 0",
                  sort_on == [opt] and sets == [opt] and active_chip == [kw] and st["cardCount"] > 0
                  and sort_ls_val == opt,
                  f"kw={kw} sortOn={sort_on} pressed={sets} sortLS={sort_ls_val} cards={st['cardCount']} toast='{st['toast']['text']}'")

            if opt == "popular":
                # 첫 칩 선택 1회차: '주제 필터 · 정렬 유지' 안내 토스트 1줄 + localStorage 기록
                first_toast = st["toast"]
                check("1-첫 토스트 1회: '‘키워드’ 글만 필터링했어요 · 정렬 유지' · 1줄 · localStorage 기록",
                      first_toast["show"] and first_toast["text"] == f"‘{kw}’ 글만 필터링했어요 · 정렬 유지"
                      and first_toast["h"] <= 46 and first_toast["sw"] <= first_toast["cw"] + 1
                      and json.loads(st["topicTipLS"]) is True,
                      f"text='{first_toast['text']}' h={first_toast['h']} sw/cw={first_toast['sw']}/{first_toast['cw']} tipLS={st['topicTipLS']}")
                tip_texts.append(first_toast["text"])

            if opt == "latest":
                # 최신순: 필터 전 최신순 목록을 주제 매칭으로 걸러낸 순서와 일치해야 한다
                expected = [i for i in before_ids if topic_matches(by_id[i], kw)]
                actual = [c["id"] for c in st["cards"]]
                check("1-최신순 필터 결과 순서 = 최신순 정렬 유지(필터 전 최신순 목록의 부분 순서와 일치)",
                      actual == expected,
                      f"actual={actual[:5]} expected={expected[:5]} n={len(actual)}/{len(expected)}")

            # 같은 칩 다시 눌러 해제 → 정렬 유지
            page.locator(f'.trend-chip[data-topic="{kw}"]').first.click()
            page.wait_for_timeout(400)
            sr = page.evaluate(STATE_JS)
            sort_on2 = [b["opt"] for b in sr["sortBtns"] if b["on"]]
            sort_ls2 = json.loads(sr["sortLS"]) if sr["sortLS"] else "popular"
            check(f"1-{opt} 칩 해제해도 정렬 유지 + 전체 목록 복귀",
                  sort_on2 == [opt] and sort_ls2 == opt and sr["cardCount"] == len(before_ids)
                  and not any(c["on"] for c in sr["trend"]["chips"]),
                  f"sortOn={sort_on2} cards={sr['cardCount']}/{len(before_ids)} toast='{sr['toast']['text']}'")

        # 두 번째 칩 선택(이미 첫 토스트 본 뒤) → 안내 토스트는 카운트 문구 (반복 안내 0)
        sb = page.evaluate(STATE_JS)
        kw2 = next((c for c in sb["trend"]["chips"] if not c["on"]), sb["trend"]["chips"][0])["kw"]
        page.locator(f'.trend-chip[data-topic="{kw2}"]').first.click()
        page.wait_for_timeout(400)
        s2 = page.evaluate(STATE_JS)
        check("1-토스트 반복 방지: 두 번째 칩 선택은 카운트 안내('‘키워드’ 관련 글 N개만 모았어요')",
              s2["toast"]["show"] and "글만 필터링했어요" not in s2["toast"]["text"]
              and s2["toast"]["text"].startswith(f"‘{kw2}’ 관련 글") and "개만 모았어요" in s2["toast"]["text"],
              f"toast='{s2['toast']['text']}'")
        page.locator(f'.trend-chip[data-topic="{kw2}"]').first.click()
        page.wait_for_timeout(350)
        # 정렬 popular 복귀
        page.locator('#sortSeg .sort-btn[data-sort-opt="popular"]').click()
        page.wait_for_timeout(450)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)

        # ── ② 북마크 추가 → 저장함 dot ──
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        open_first_bookmark(page)
        sd = page.evaluate(STATE_JS)
        dot = sd["dot"]
        dot_pos_ok = bool(dot and dot["rect"] and dot["ico"]
                          and dot["rect"]["r"] <= dot["ico"]["r"] + 1.0 and dot["rect"]["r"] >= dot["ico"]["r"] - 4.0
                          and dot["rect"]["t"] <= dot["ico"]["t"] + 2.0 and dot["rect"]["t"] >= dot["ico"]["t"] - 3.0)
        check("2a 북마크 추가 → 저장함 독 아이콘 우상단 6px 점 표시 · 톡 애니메이션 · savedUnread 저장",
              dot and not dot["hidden"] and dot["display"] != "none" and dot["opacity"] == "1"
              and abs(dot["w"] - 6) <= 0.6 and abs(dot["h"] - 6) <= 0.6 and dot_pos_ok
              and "is-pop" in (dot["cls"] or "") and "otop-saved-dot-pop" in (dot["anim"] or "")
              and sd["savedBadge"]["text"] == "1" and json.loads(sd["savedUnreadLS"]) is True,
              f"dot={dot} badge={sd['savedBadge']} unreadLS={sd['savedUnreadLS']}")
        saved_id = sd["cards"][0]["id"] if sd["cards"] else None

        # 스크린샷: 메인 + 저장함 dot 보이게 (라이트 390×844) — 토스트가 사라진 깔끔한 상태
        page.wait_for_function("() => !document.getElementById('toast').classList.contains('show')", timeout=5000)
        page.wait_for_timeout(250)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        shot_light = os.path.join(OUT_DIR, "oneultop_preview_v453_light.png")
        page.screenshot(path=shot_light)
        check("2b 스크린샷 저장: downloads/oneultop_preview_v453_light.png (메인 + 저장함 dot)",
              os.path.exists(shot_light) and os.path.getsize(shot_light) > 10000, shot_light)

        # 저장함 탭 진입 → dot 해제
        page.locator('#tabbar .tab[data-tab="saved"]').click()
        page.wait_for_timeout(550)
        ss = page.evaluate(STATE_JS)
        check("2c 저장함 탭 진입 → dot 해제(savedUnread=false) · 저장한 글 1건 표시 · 맨 위 · 칩 줄 숨김",
              ss["dot"]["hidden"] is True and json.loads(ss["savedUnreadLS"]) is False
              and ss["activeTab"] == "saved" and ss["cardCount"] == 1
              and ss["cards"][0]["id"] == saved_id and ss["scrollY"] == 0 and ss["chipBarHidden"] is True,
              f"dotHidden={ss['dot']['hidden']} unreadLS={ss['savedUnreadLS']} cards={ss['cardCount']} scrollY={ss['scrollY']} chipHidden={ss['chipBarHidden']}")

        # 저장함 unread 상태가 새로고침을 넘어 유지되는지
        page.locator('#tabbar .tab[data-tab="all"]').click()
        page.wait_for_timeout(450)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.locator(".feed > .card").nth(1).locator('[data-action="menu"]').click()
        page.wait_for_function("() => document.getElementById('actionSheet').classList.contains('is-open')", timeout=3000)
        page.locator('#actionSheet [data-sheet-action="bookmark"]').click()
        page.wait_for_timeout(450)
        page.reload(wait_until="domcontentloaded")
        wait_ready(page, 400)
        sr = page.evaluate(STATE_JS)
        check("2d dot 상태 localStorage 유지: 새 북마크 후 새로고침 → 메인 탭·점 유지 · 저장 2건",
              sr["dot"]["hidden"] is False and json.loads(sr["savedUnreadLS"]) is True
              and sr["savedBadge"]["text"] == "2" and sr["activeTab"] == "all",
              f"dotHidden={sr['dot']['hidden']} unreadLS={sr['savedUnreadLS']} badge={sr['savedBadge']} tab={sr['activeTab']}")
        page.locator('#tabbar .tab[data-tab="saved"]').click()
        page.wait_for_timeout(500)
        sr2 = page.evaluate(STATE_JS)
        check("2e 저장함 진입 시 점 해제 + localStorage false",
              sr2["dot"]["hidden"] is True and json.loads(sr2["savedUnreadLS"]) is False,
              f"dotHidden={sr2['dot']['hidden']} unreadLS={sr2['savedUnreadLS']}")
        ctx.close()

        # ═════════════════ 2) 탭·정렬·스크롤 복원 (새 컨텍스트) ═════════════════
        ctx2 = new_context(browser)
        page2 = ctx2.new_page()
        attach_errors(page2)
        page2.goto(base, wait_until="domcontentloaded")
        wait_ready(page2)
        page2.locator('#tabbar .tab[data-tab="humor"]').click()
        page2.wait_for_timeout(500)
        page2.locator('#sortSeg .sort-btn[data-sort-opt="latest"]').click()
        page2.wait_for_timeout(500)
        page2.evaluate("() => window.scrollTo(0, 650)")
        page2.wait_for_timeout(650)
        sp = page2.evaluate(STATE_JS)
        lv = json.loads(sp["lastViewLS"]) if sp["lastViewLS"] else None
        check("3a 마지막 탭·정렬·스크롤 저장: 웃긴글 + 최신순 + scrollY≈650 → localStorage",
              sp["activeTab"] == "humor" and json.loads(sp["sortLS"]) == "latest"
              and lv and lv["tab"] == "humor" and lv["sort"] == "latest" and abs(lv["scrollY"] - 650) <= 3
              and abs(sp["scrollY"] - 650) <= 3,
              f"tab={sp['activeTab']} sort={sp['sortLS']} scrollY={sp['scrollY']} lastView={lv}")

        page2.reload(wait_until="domcontentloaded")
        wait_ready(page2, 450)
        sres = page2.evaluate(STATE_JS)
        yres = sres["scrollY"]
        check("3b 앱 재오픈(새로고침) → 보던 탭(웃긴글)·정렬(최신순)·스크롤 위치 복원 (rAF 1회)",
              sres["activeTab"] == "humor" and json.loads(sres["sortLS"]) == "latest"
              and [b["opt"] for b in sres["sortBtns"] if b["on"]] == ["latest"]
              and abs(yres - 650) <= 80,
              f"tab={sres['activeTab']} sort={[b['opt'] for b in sres['sortBtns'] if b['on']]} scrollY={yres} (target 650)")

        # 새 탭 클릭 → 최상단
        page2.locator('#tabbar .tab[data-tab="all"]').click()
        page2.wait_for_timeout(550)
        sa = page2.evaluate(STATE_JS)
        check("3c 새 탭(전체) 클릭 → 정상적으로 최상단 이동 · 탭 활성화",
              sa["activeTab"] == "all" and sa["scrollY"] == 0,
              f"tab={sa['activeTab']} scrollY={sa['scrollY']}")

        # 전체에서 스크롤 후 로고(전체 복귀) → 최상단
        page2.evaluate("() => window.scrollTo(0, 500)")
        page2.wait_for_timeout(500)
        page2.locator('#brandHome').click()
        page2.wait_for_timeout(1100)
        sh = page2.evaluate(STATE_JS)
        check("3d '전체 · 맨 위로'(로고) 복귀 → 최상단 이동 · tab=all",
              sh["activeTab"] == "all" and sh["scrollY"] == 0,
              f"tab={sh['activeTab']} scrollY={sh['scrollY']} toast='{sh['toast']['text']}'")

        # 스크롤 후 새 탭(핫딜) 클릭 → 최상단
        page2.evaluate("() => window.scrollTo(0, 500)")
        page2.wait_for_timeout(500)
        page2.locator('#tabbar .tab[data-tab="hotdeal"]').click()
        page2.wait_for_timeout(550)
        sh2 = page2.evaluate(STATE_JS)
        check("3e 스크롤 중 새 탭(핫딜) 클릭 → 최상단 이동",
              sh2["activeTab"] == "hotdeal" and sh2["scrollY"] == 0,
              f"tab={sh2['activeTab']} scrollY={sh2['scrollY']} cards={sh2['cardCount']}")

        ctx2.close()

        # 저장함 탭 복원 안전 처리 (저장된 scrollY가 0이 아니어도 저장함은 맨 위) — 첫 진입 전 localStorage 프리로드
        def preloaded_context(preload_js):
            c = new_context(browser)
            c.add_init_script(preload_js)
            return c

        ctx_saved = preloaded_context("""
          try {
            if (!sessionStorage.getItem('__pre')) {
              sessionStorage.setItem('__pre', '1');
              localStorage.setItem('oneultop.lastView.v1', JSON.stringify({tab:'saved', sort:'latest', scrollY:420}));
              localStorage.setItem('oneultop.savedUnread.v1', 'true');
              localStorage.setItem('oneultop.saved.v1', JSON.stringify([{item:{id:'x1', title:'저장한 글', site:'fmkorea', short:'에펨', url:'https://example.com', time:'1 시간 전'}, savedAt: Date.now()}]));
            }
          } catch (e) {}
        """)
        p_saved = ctx_saved.new_page()
        attach_errors(p_saved)
        p_saved.goto(base, wait_until="domcontentloaded")
        wait_ready(p_saved, 450)
        sv = p_saved.evaluate(STATE_JS)
        check("3f 저장함 탭 복원: 탭 saved 복원 · 스크롤 복원 생략(맨 위) · 점 해제(savedUnread=false) · 정렬 latest",
              sv["activeTab"] == "saved" and sv["scrollY"] == 0 and sv["dot"]["hidden"] is True
              and json.loads(sv["savedUnreadLS"]) is False
              and [b["opt"] for b in sv["sortBtns"] if b["on"]] == ["latest"],
              f"tab={sv['activeTab']} scrollY={sv['scrollY']} unreadLS={sv['savedUnreadLS']} dotHidden={sv['dot']['hidden']} sortOn={[b['opt'] for b in sv['sortBtns'] if b['on']]}")
        ctx_saved.close()

        # 초기 scrollY 0 안전 처리
        ctx_zero = preloaded_context("""
          try {
            if (!sessionStorage.getItem('__pre')) {
              sessionStorage.setItem('__pre', '1');
              localStorage.setItem('oneultop.lastView.v1', JSON.stringify({tab:'humor', sort:'rising', scrollY:0}));
            }
          } catch (e) {}
        """)
        p_zero = ctx_zero.new_page()
        attach_errors(p_zero)
        p_zero.goto(base, wait_until="domcontentloaded")
        wait_ready(p_zero, 350)
        sz = p_zero.evaluate(STATE_JS)
        check("3g scrollY 0 저장 상태 복원: 탭·정렬만 복원되고 스크롤은 0 유지",
              sz["activeTab"] == "humor" and [b["opt"] for b in sz["sortBtns"] if b["on"]] == ["rising"]
              and sz["scrollY"] == 0,
              f"tab={sz['activeTab']} sortOn={[b['opt'] for b in sz['sortBtns'] if b['on']]} scrollY={sz['scrollY']}")
        ctx_zero.close()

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
        check("4a 다크모드 390: theme=dark · 정렬 라벨·aria · 상태줄 넘침 0 · 에러 0",
              d0["theme"] == "dark" and d0["sortLabel"] == "정렬" and d0["sortSegAria"] == "정렬"
              and d0["headerSub"]["sw"] <= d0["headerSub"]["cw"] + 1 and not CONSOLE_ERRORS,
              f"theme={d0['theme']} hs={d0['headerSub']} label={d0['sortLabel']}")

        open_first_bookmark(page3)
        d1 = page3.evaluate(STATE_JS)
        dot3 = d1["dot"]
        check("4b 다크모드: 북마크 추가 → 저장함 dot 표시(6px·불투명·애니메이션) · 저장함 진입 시 해제",
              dot3 and not dot3["hidden"] and dot3["opacity"] == "1"
              and abs(dot3["w"] - 6) <= 0.6 and abs(dot3["h"] - 6) <= 0.6
              and "is-pop" in (dot3["cls"] or ""),
              f"dot={dot3}")
        page3.wait_for_function("() => !document.getElementById('toast').classList.contains('show')", timeout=5000)
        page3.wait_for_timeout(200)
        shot_dark = os.path.join(OUT_DIR, "oneultop_preview_v453_dark.png")
        page3.evaluate("() => window.scrollTo(0, 0)")
        page3.wait_for_timeout(150)
        page3.screenshot(path=shot_dark)
        page3.locator('#tabbar .tab[data-tab="saved"]').click()
        page3.wait_for_timeout(500)
        d2 = page3.evaluate(STATE_JS)
        check("4c 다크모드 저장함 진입 → dot 해제 · 에러 0",
              d2["dot"]["hidden"] is True and json.loads(d2["savedUnreadLS"]) is False,
              f"dotHidden={d2['dot']['hidden']} unreadLS={d2['savedUnreadLS']}")
        ctx3.close()

        # ═════════════════ 4) 360×740 라이트 — 헤더 넘침 0 ═════════════════
        ctx4 = new_context(browser, viewport={"width": 360, "height": 740})
        page4 = ctx4.new_page()
        attach_errors(page4)
        page4.goto(base, wait_until="domcontentloaded")
        wait_ready(page4)
        s360 = page4.evaluate(STATE_JS)
        check("5a 360px: '정렬' 라벨 포함 상태줄 넘침 0 · 가로 넘침 0 · 정렬 버튼 3개 노출",
              s360["headerSub"]["sw"] <= s360["headerSub"]["cw"] + 1 and s360["docW"] <= s360["vw"]
              and len(s360["sortBtns"]) == 3 and all(b["rect"]["w"] > 20 for b in s360["sortBtns"]),
              f"vw={s360['vw']} docW={s360['docW']} hs={s360['headerSub']} btns={[(b['text'], b['rect']['w']) for b in s360['sortBtns']]}")
        ctx4.close()

        browser.close()

    err_ok = not PAGE_ERRORS and not CONSOLE_ERRORS
    check("6 콘솔·페이지 에러 0건 (전체 세션 합산)", err_ok, f"pageErrs={PAGE_ERRORS[:3]} consoleErrs={CONSOLE_ERRORS[:3]}")

    passed = sum(1 for r in RESULTS if r["ok"])
    print(f"\n=== v4.5.3 QA: {passed}/{len(RESULTS)} PASS ===")
    out_json = os.path.join(REPO, "_tmp", "v453_qa_results.json")
    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"results": RESULTS, "pageErrors": PAGE_ERRORS, "consoleErrors": CONSOLE_ERRORS}, f, ensure_ascii=False, indent=1)
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    raise SystemExit(main())
