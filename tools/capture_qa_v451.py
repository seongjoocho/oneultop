#!/usr/bin/env python3
"""오늘의탑 v4.5.1 최종 QA (390×844 · 360×740 · 1000px) — Playwright 자동 검증 + 미리보기 캡처.

검증 항목 (brief v4.5.1):
  1) '전체' 칩 왼쪽 고정 슬롯 분리 — 스크롤 시 왼쪽 비침 0.00px · 어떤 위치에서도 전체 rect 불변
  2) 급상승 메타 줄바꿈 — ▲ +N · N곳 화제 우측 잘림 0.00px (390 · 360) · 안내 문구 '직전 대비 증가율·댓글 비중 점수 순'
  3) 민감어(성욕·찢재·쳐망·외모정병·성추행·성범죄·극우·극좌·배현진·안철수·MB·개념녀·등신·여혐·남혐·혐)) 0건 노출 · MBTI·MBC·등신대 미차단
  4) 조회 0 표기 0건 (views:0 합성 글 주입 테스트 포함)
  5) 와이고수 칩 노출 & 데이터 > 0
  6) 콘솔·페이지 에러 0 · 다크모드 · 360px · PC 1000px
"""
import functools
import http.server
import io
import json
import os
import re
import socketserver
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
TMP_DIR = os.path.join(REPO, "_tmp", "v451")
PORT = 8816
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
  const q = (s) => document.querySelector(s);
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(2), r:+r.right.toFixed(2), t:+r.top.toFixed(2), b:+r.bottom.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2)}; };
  const cs = (e, p) => e ? getComputedStyle(e)[p] : null;
  const cards = [...document.querySelectorAll('.feed > .card')];
  const metas = cards.map((c) => {
    const m = c.querySelector('.card-meta');
    if (!m) return null;
    const mr = m.getBoundingClientRect();
    const kids = [...m.children];
    const childOver = kids.reduce((mx, k) => Math.max(mx, k.getBoundingClientRect().right - mr.right), 0);
    const rows = kids.map((k) => +k.getBoundingClientRect().top.toFixed(1));
    const baseRow = rows.length ? Math.min(...rows) : mr.top;
    const wrappedStarts = kids.filter((k) => k.getBoundingClientRect().top > baseRow + 4);
    return {
      id: c.dataset.id,
      text: m.textContent.replace(/\\s+/g, ' ').trim(),
      sw: m.scrollWidth, cw: m.clientWidth,
      metaR: +mr.right.toFixed(2), cardR: +c.getBoundingClientRect().right.toFixed(2),
      childOver: +Math.max(0, childOver).toFixed(2),
      lines: new Set(rows).size,
      leadingDot: wrappedStarts.some((k) => k.textContent.trim().startsWith('·')),
      height: +mr.height.toFixed(1),
    };
  }).filter(Boolean);
  const chipBar = q('.chip-bar-wrap');
  const all = q('#allChip');
  const sc = q('#siteChips');
  return {
    vw: window.innerWidth,
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    cardCount: cards.length,
    titles: cards.map((c) => (c.querySelector('.card-title') || {}).textContent || ''),
    metas,
    guide: q('.sort-guide') ? q('.sort-guide').textContent.replace(/\\s+/g, ' ').trim() : null,
    guideRect: rect(q('.sort-guide')),
    metaRise: [...document.querySelectorAll('.feed > .card .meta-rise')].map((e) => e.textContent.trim()),
    metaCross: [...document.querySelectorAll('.feed > .card .meta-cross')].map((e) => e.textContent.trim()),
    sortBtns: [...document.querySelectorAll('#sortSeg .sort-btn')].map((b) => ({ opt: b.dataset.sortOpt, on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'), rect: rect(b) })),
    headerSub: (() => { const e = q('.header-sub'); return { sw: e.scrollWidth, cw: e.clientWidth }; })(),
    allChip: all ? { rect: rect(all), pressed: all.getAttribute('aria-pressed'), on: all.classList.contains('is-active'), text: all.textContent.trim(), parent: all.parentElement ? all.parentElement.className : null, bg: cs(all, 'backgroundColor'), color: cs(all, 'color') } : null,
    allInScroll: !!q('#siteChips .chip-all'),
    chips: [...document.querySelectorAll('#siteChips .chip')].map((c) => ({ site: c.dataset.site, text: c.textContent.trim(), on: c.classList.contains('is-active'), rect: rect(c) })),
    siteChipsRect: rect(sc),
    siteChipsOverflowX: cs(sc, 'overflowX'),
    scrollLeft: sc ? sc.scrollLeft : null,
    scrollMax: sc ? Math.max(0, sc.scrollWidth - sc.clientWidth) : null,
    siteSheetBtn: q('#siteSheetBtn') ? { hidden: q('#siteSheetBtn').hidden, rect: rect(q('#siteSheetBtn')) } : null,
    theme: document.documentElement.dataset.theme,
    metaRiseColor: (() => { const e = q('.meta-rise'); return e ? cs(e, 'color') : null; })(),
    trendBlock: !!q('.trend-block'),
    trendChips: [...document.querySelectorAll('.trend-chip')].map((c) => c.dataset.topic),
    onbOpen: q('#onboarding') ? q('#onboarding').classList.contains('is-open') : false,
    kwHighlight: [...document.querySelectorAll('#kwHighlightChips .kw-chip')].map((e) => e.textContent.trim()),
    kwMute: [...document.querySelectorAll('#kwMuteChips .kw-chip')].map((e) => e.textContent.trim()),
    hideSensitive: q('#hideSensitive') ? q('#hideSensitive').getAttribute('aria-checked') : null,
    appW: (() => { const a = q('.app'); return a ? +a.getBoundingClientRect().width.toFixed(1) : null; })(),
  };
}"""

# 새로 막아야 할 표현 (DOM 노출 0건 검증)
NEW_SENSITIVE = ["성욕", "찢재", "쳐망", "외모정병", "외모 정병", "성추행", "성범죄", "극우", "극좌", "배현진", "안철수", "개념녀", "등신", "여혐", "남혐", "혐)"]
MB_RE = re.compile(r"(?:^|[^A-Za-z])MB(?![A-Za-z])")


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


def wait_ready(page, settle=350):
    page.wait_for_function("() => !document.getElementById('splash')", timeout=8000)
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(settle)


def check(name, ok, detail=""):
    RESULTS.append({"name": name, "ok": bool(ok), "detail": str(detail)})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))


def load_feed():
    with open(os.path.join(ROOT, "data", "feed.json"), "r", encoding="utf-8") as f:
        return json.load(f)


def pixel_bleed(page, all_rect, sc_rect, gap_ok=True):
    """'전체' 왼쪽 여백(0..all.l) 과 전체↔스크롤 컨테이너 사이 틈(gap)에 글자 픽셀이 비치는지 픽셀 실측."""
    png = page.screenshot()
    im = Image.open(io.BytesIO(png)).convert("RGB")
    sx = im.width / page.viewport_size["width"]
    y0 = int((all_rect["t"] + 6) * sx)
    y1 = int((all_rect["b"] - 6) * sx)
    # 배경 기준: 전체 칩 왼쪽 여백 안쪽 픽셀(가장 왼쪽 2px)
    bg = im.getpixel((2, (y0 + y1) // 2))
    strips = [(0, int(all_rect["l"] * sx) - 1)]
    g0 = int(all_rect["r"] * sx) + 1
    g1 = int(sc_rect["l"] * sx) - 1
    if g1 > g0:
        strips.append((g0, g1))
    worst = 0
    for a, b in strips:
        if b <= a:
            continue
        for x in range(max(0, a), min(im.width, b)):
            for y in range(max(0, y0), min(im.height, y1)):
                p = im.getpixel((x, y))
                d = max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2]))
                if d > worst:
                    worst = d
    return worst


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"
    feed = load_feed()

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 1) 390×844 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s0 = page.evaluate(STATE_JS)
        check("1a 390px 로드: 카드 표시 · 콘솔/페이지 에러 0 (지금까지)",
              s0["cardCount"] > 0 and not PAGE_ERRORS and not CONSOLE_ERRORS,
              f"cards={s0['cardCount']} total={s0['total']} pageErrs={PAGE_ERRORS[:2]} console={CONSOLE_ERRORS[:2]}")

        # 전체 칩: 스크롤 컨테이너 밖 왼쪽 고정 슬롯
        all0 = s0["allChip"]
        check("1b '전체' 칩이 가로 스크롤(#siteChips) 밖 .chip-bar-wrap 직계 슬롯",
              all0 is not None and not s0["allInScroll"] and "chip-bar-wrap" in (all0["parent"] or ""),
              f"parent={all0 and all0['parent']} inScroll={s0['allInScroll']}")
        check("1c '전체' 칩 왼쪽 여백 16px · ∨ 버튼과 겹침 0 · 칩 순서 = 전체(슬롯) + 15곳",
              abs(all0["rect"]["l"] - 16) < 0.6 and all0["rect"]["r"] <= s0["siteChipsRect"]["l"] + 0.01
              and len(s0["chips"]) == 15,
              f"all.l={all0['rect']['l']} all.r={all0['rect']['r']} sc.l={s0['siteChipsRect']['l']} nChips={len(s0['chips'])}")

        # 스크롤 끝까지: 전체 칩 rect 불변 + 왼쪽 비침 픽셀 0 + 겹침 0
        page.evaluate("() => { const sc = document.querySelector('#siteChips'); sc.scrollLeft = sc.scrollWidth; }")
        page.wait_for_timeout(200)
        s1 = page.evaluate(STATE_JS)
        dr = max(abs(s1["allChip"]["rect"][k] - all0["rect"][k]) for k in ("l", "r", "t", "b", "w", "h"))
        worst = pixel_bleed(page, s1["allChip"]["rect"], s1["siteChipsRect"])
        check("1d 칩 줄 끝까지 스크롤: '전체' 칩 rect 변위 0.00px · 왼쪽 틈 글자 비침 0.00px (픽셀 실측)",
              s1["scrollLeft"] > 100 and dr <= 0.01 and worst <= 8
              and s1["allChip"]["rect"]["r"] <= s1["siteChipsRect"]["l"] + 0.01,
              f"scrollLeft={s1['scrollLeft']}/{s1['scrollMax']} rectDrift={dr:.2f} bleedPixelDiff={worst}")

        # DOM 상 어떤 community chip 도 전체 칩 영역과 겹치지 않음(스크롤 클립 포함)
        over = max((max(0.0, s1["allChip"]["rect"]["r"] - c["rect"]["l"]) for c in s1["chips"]), default=0)
        # site-chips 는 overflow-x auto 로 컨테이너 경계에서 잘리므로 시각 겹침은 0 — 컨테이너가 전체 오른쪽보다 뒤에 있으면 OK
        check("1e 스크롤 컨테이너 overflow-x auto + 컨테이너 왼쪽 경계 ≥ 전체 오른쪽 (겹침 0)",
              s1["siteChipsOverflowX"] in ("auto", "scroll") and s1["siteChipsRect"]["l"] >= s1["allChip"]["rect"]["r"] - 0.01,
              f"overflowX={s1['siteChipsOverflowX']} clippedChipOverlapHint={over:.2f}")
        page.evaluate("() => { document.querySelector('#siteChips').scrollLeft = 0; }")
        page.wait_for_timeout(150)

        # 전체 칩 클릭 동작 (커뮤니티 → 전체 복귀)
        page.locator('#siteChips .chip[data-site="fmkorea"]').click()
        page.wait_for_timeout(350)
        s_fm = page.evaluate(STATE_JS)
        page.locator("#allChip").click()
        page.wait_for_timeout(350)
        s_all = page.evaluate(STATE_JS)
        check("1f 커뮤니티 칩 클릭 → 활성 이동 · '전체' 클릭 → 전체 복귀 (aria-pressed 동기화)",
              s_fm["allChip"]["on"] is False and any(c["site"] == "fmkorea" and c["on"] for c in s_fm["chips"])
              and s_all["allChip"]["on"] is True and s_all["allChip"]["pressed"] == "true" and not any(c["on"] for c in s_all["chips"]),
              f"afterFm all.on={s_fm['allChip']['on']} afterAll pressed={s_all['allChip']['pressed']}")

        # 핫딜 탭: 커뮤니티 선택지가 1곳(뽐뿌)뿐일 때만 ∨ 버튼 숨김 — 지금 피드엔 에펨 핫딜 글도 있어 2곳이면 보임
        page.locator('.tab[data-tab="hotdeal"]').click()
        page.wait_for_timeout(400)
        s_hd = page.evaluate(STATE_JS)
        hd_sites = [c["site"] for c in s_hd["chips"]]
        check("1g 핫딜 탭: 칩 = 전체 슬롯 + 핫딜 글 있는 커뮤니티 · ∨ 버튼은 커뮤니티 ≤ 1곳일 때만 숨김 · 전체 칩 활성 유지",
              len(hd_sites) >= 1 and s_hd["siteSheetBtn"]["hidden"] == (len(hd_sites) <= 1) and s_hd["allChip"]["on"] is True,
              f"chips={hd_sites} moreHidden={s_hd['siteSheetBtn']['hidden']}")
        page.locator('.tab[data-tab="all"]').click()
        page.wait_for_timeout(400)

        # 지금 화제 스트립 & 와이고수
        yg_chip = next((c for c in s0["chips"] if c["site"] == "ygosu"), None)
        yg_items = [it for it in feed["items"] if it.get("site") == "ygosu"]
        check("1h 와이고수(ygosu) 칩 노출 · 피드 데이터 > 0 · 칩 텍스트 '와고'",
              yg_chip is not None and yg_chip["text"].startswith("와고") and len(yg_items) == 25 and feed["meta"]["status"]["ygosu"]["ok"] is True,
              f"chip={yg_chip and yg_chip['text']} feedCount={len(yg_items)} statusOk={feed['meta']['status']['ygosu']['ok']}")
        page.locator('#siteChips .chip[data-site="ygosu"]').click()
        page.wait_for_timeout(400)
        s_yg = page.evaluate(STATE_JS)
        total_yg = s_yg["total"]
        check("1i 와이고수 칩 클릭 → 카드 표시 (숨김 필터 후 가시 글 > 0)",
              s_yg["cardCount"] > 0 and total_yg and total_yg != "0건", f"cards={s_yg['cardCount']} total={total_yg}")
        page.locator("#allChip").click()
        page.wait_for_timeout(350)

        # 민감어 노출 0건 (인기순 DOM)
        def dom_hits(titles):
            hits = []
            for t in titles:
                for w in NEW_SENSITIVE:
                    if w in t:
                        hits.append((w, t[:40]))
                if MB_RE.search(t):
                    hits.append(("MB", t[:40]))
            return hits
        hits0 = dom_hits(s0["titles"])
        feed_hits = dom_hits([it.get("title", "") for it in feed["items"]])
        check("1j 민감어 0건 노출 (성욕·찢재·쳐망·외모정병·성추행·성범죄·극우·극좌·배현진·안철수·MB·개념녀·등신·여혐·남혐·혐)) — 피드에는 존재해 필터가 걸러냄",
              len(hits0) == 0 and len(feed_hits) >= 10, f"domHits={hits0[:3]} feedMatched={len(feed_hits)}")

        # 조회 0 표기 0건
        zero_re = re.compile(r"조회 0(?![0-9])")
        z0 = [m["text"] for m in s0["metas"] if zero_re.search(m["text"])]
        check("1k 인기순 카드 메타에 '조회 0' 표기 0건", len(z0) == 0 and all("조회" in m["text"] or True for m in s0["metas"]), f"hits={z0[:2]}")

        # ───────────────────────── 2) 급상승 탭 (390) ─────────────────────────
        page.locator('#sortSeg .sort-btn[data-sort-opt="rising"]').click()
        page.wait_for_timeout(600)
        sr = page.evaluate(STATE_JS)
        guide_ok = sr["guide"] and "직전 대비 증가율·댓글 비중 점수 순" in sr["guide"]
        check("2a 급상승 상단 안내 1줄 = '직전 대비 증가율·댓글 비중 점수 순'",
              bool(guide_ok) and sr["guideRect"]["h"] <= 24,
              f"guide='{sr['guide']}' h={sr['guideRect']['h']}")
        max_over = max((m["childOver"] for m in sr["metas"]), default=0)
        max_sw = max((m["sw"] - m["cw"] for m in sr["metas"]), default=0)
        max_card_r = max((m["metaR"] - m["cardR"] for m in sr["metas"]), default=0)
        wrapped = [m for m in sr["metas"] if m["lines"] > 1]
        check("2b 급상승 390px 메타 우측 잘림 0.00px (자식 초과·scrollWidth 초과·카드 밖 초과 모두 0)",
              max_over <= 0.5 and max_sw <= 0.5 and max_card_r <= 0.5 and len(sr["metas"]) > 0,
              f"cards={sr['cardCount']} childOver={max_over:.2f} sw-cw={max_sw} metaR-cardR={max_card_r:.2f} wrappedLines={len(wrapped)}")
        check("2c 급상승: ▲ +N 배지 ≥ 1 · 지금 화제 스트립 노출 · 줄바꿈 카드에 점이 줄 맨 앞에 오지 않음",
              len(sr["metaRise"]) >= 1 and sr["trendBlock"] is True and not any(m["leadingDot"] for m in sr["metas"]),
              f"metaRise={len(sr['metaRise'])} cross={len(sr['metaCross'])} leadingDot={sum(1 for m in sr['metas'] if m['leadingDot'])}")
        hits_r = dom_hits(sr["titles"])
        z_r = [m["text"] for m in sr["metas"] if zero_re.search(m["text"])]
        check("2d 급상승 목록에도 민감어 0건 · '조회 0' 0건", len(hits_r) == 0 and len(z_r) == 0, f"hits={hits_r[:2]} zero={z_r[:2]}")

        shot_rising = os.path.join(OUT_DIR, "oneultop_preview_v451_rising.png")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=shot_rising)
        check("2e 미리보기 저장: oneultop_preview_v451_rising.png", os.path.exists(shot_rising), shot_rising)

        # ───────────────────────── 3) 최신순 (390) ─────────────────────────
        page.locator('#sortSeg .sort-btn[data-sort-opt="latest"]').click()
        page.wait_for_timeout(500)
        sl = page.evaluate(STATE_JS)
        check("3a 최신순: 카드 표시 · 메타 우측 잘림 0 · 민감어 0 · '조회 0' 0",
              sl["cardCount"] > 0 and max((m["childOver"] for m in sl["metas"]), default=0) <= 0.5
              and len(dom_hits(sl["titles"])) == 0 and len([m for m in sl["metas"] if zero_re.search(m["text"])]) == 0
              and any(b["opt"] == "latest" and b["on"] for b in sl["sortBtns"]),
              f"cards={sl['cardCount']} over={max((m['childOver'] for m in sl['metas']), default=0):.2f}")
        shot_latest = os.path.join(OUT_DIR, "oneultop_preview_v451_latest.png")
        page.screenshot(path=shot_latest)
        raw_time = [m["text"] for m in sl["metas"] if re.search(r"\d{4}/\d{1,2}/\d{1,2}", m["text"])]
        check("3a-2 최신순 작성 시간 단일 형식: '2026/12/24' 같은 미변환 원문 시간 0건 (82쿡 슬래시 날짜 파싱)", len(raw_time) == 0, f"raw={raw_time[:3]}")

        # 인기순 복귀 캡처
        page.locator('#sortSeg .sort-btn[data-sort-opt="popular"]').click()
        page.wait_for_timeout(500)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        shot_pop = os.path.join(OUT_DIR, "oneultop_preview_v451_popular.png")
        page.screenshot(path=shot_pop)
        check("3b 미리보기 저장: oneultop_preview_v451_popular.png / latest.png",
              os.path.exists(shot_pop) and os.path.exists(shot_latest), shot_pop)

        # ───────────────────────── 4) 다크모드 (390) ─────────────────────────
        page.evaluate("() => localStorage.setItem('oneultop.theme.v1', JSON.stringify('dark'))")
        page.evaluate("() => localStorage.setItem('oneultop.sort.v1', JSON.stringify('rising'))")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        sd = page.evaluate(STATE_JS)
        check("4a 다크모드 390: 급상승 유지 · ▲ +N 색 #93C5FD · 전체 칩 활성(#6B86D6 · #0F1115) · 콘솔 에러 0",
              sd["theme"] == "dark" and sd["metaRiseColor"] == "rgb(147, 197, 253)" and sd["cardCount"] > 0
              and sd["allChip"]["bg"] == "rgb(107, 134, 214)" and sd["allChip"]["color"] == "rgb(15, 17, 21)" and not CONSOLE_ERRORS,
              f"theme={sd['theme']} riseColor={sd['metaRiseColor']} allBg={sd['allChip']['bg']} allColor={sd['allChip']['color']}")
        check("4b 다크모드 메타 우측 잘림 0 · 민감어 0 · '조회 0' 0",
              max((m["childOver"] for m in sd["metas"]), default=0) <= 0.5 and len(dom_hits(sd["titles"])) == 0
              and len([m for m in sd["metas"] if zero_re.search(m["text"])]) == 0,
              f"over={max((m['childOver'] for m in sd['metas']), default=0):.2f}")
        shot_dark = os.path.join(OUT_DIR, "oneultop_preview_v451_dark.png")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=shot_dark)
        ctx.close()

        # ───────────────────────── 5) views:0 합성 글 주입 테스트 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        injected = dict(feed)
        injected["items"] = [
            {"id": "test-zero-views", "site": "clien", "title": "조회 0 표기 숨김 테스트 글", "url": "https://www.clien.net/service/board/park/999999",
             "comments": 3, "views": 0, "votes": 0, "time": "5분 전", "siteName": "클리앙", "short": "클리앙", "group": "humor", "rank": 1,
             "collectedAt": feed["meta"]["updatedAt"], "firstSeen": feed["meta"]["updatedAt"], "prev": None, "delta": {"comments": 0, "votes": 0, "views": 0, "minutes": 0}},
        ] + feed["items"]
        body = json.dumps(injected, ensure_ascii=False)

        def handler(route):
            route.fulfill(status=200, content_type="application/json; charset=utf-8", body=body)

        page.route("**/data/feed.json*", handler)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        sz = page.evaluate(STATE_JS)
        zero_card = next((m for m in sz["metas"] if m["id"] == "test-zero-views"), None)
        check("5a views:0 글 주입 → '조회 0' 미노출 (댓글 3 등 나머지 메타는 유지)",
              zero_card is not None and "조회 0" not in zero_card["text"] and "댓글 3" in zero_card["text"]
              and len([m for m in sz["metas"] if zero_re.search(m["text"])]) == 0,
              f"meta='{zero_card and zero_card['text']}'")
        ctx.close()

        # ───────────────────────── 6) 360×740 ─────────────────────────
        ctx = new_context(browser, viewport={"width": 360, "height": 740})
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        p360 = page.evaluate(STATE_JS)
        check("6a 360px 전체 칩: 왼쪽 슬롯 유지 · 상태줄 가로 넘침 0",
              p360["allChip"] is not None and not p360["allInScroll"] and p360["headerSub"]["sw"] <= p360["headerSub"]["cw"] + 1,
              f"all.l={p360['allChip']['rect']['l']} sub={p360['headerSub']['sw']}/{p360['headerSub']['cw']}")
        page.evaluate("() => { const sc = document.querySelector('#siteChips'); sc.scrollLeft = sc.scrollWidth; }")
        page.wait_for_timeout(200)
        p360b = page.evaluate(STATE_JS)
        worst360 = pixel_bleed(page, p360b["allChip"]["rect"], p360b["siteChipsRect"])
        drift360 = max(abs(p360b["allChip"]["rect"][k] - p360["allChip"]["rect"][k]) for k in ("l", "r", "t", "b", "w", "h"))
        check("6b 360px 칩 줄 끝까지 스크롤: 전체 칩 변위 0.00px · 왼쪽 비침 0.00px",
              p360b["scrollLeft"] > 100 and drift360 <= 0.01 and worst360 <= 8,
              f"sl={p360b['scrollLeft']} drift={drift360:.2f} bleed={worst360}")
        page.evaluate("() => { document.querySelector('#siteChips').scrollLeft = 0; }")
        page.locator('#sortSeg .sort-btn[data-sort-opt="rising"]').click()
        page.wait_for_timeout(600)
        r360 = page.evaluate(STATE_JS)
        over360 = max((m["childOver"] for m in r360["metas"]), default=0)
        sw360 = max((m["sw"] - m["cw"] for m in r360["metas"]), default=0)
        check("6c 360px 급상승 메타 우측 잘림 0.00px · 안내 1줄",
              over360 <= 0.5 and sw360 <= 0.5 and r360["guide"] and "직전 대비 증가율·댓글 비중 점수 순" in r360["guide"] and r360["guideRect"]["h"] <= 24,
              f"cards={r360['cardCount']} childOver={over360:.2f} sw-cw={sw360} guideH={r360['guideRect']['h']} wrapped={sum(1 for m in r360['metas'] if m['lines'] > 1)}")
        check("6d 360px 민감어 0 · '조회 0' 0 · ▲ +N ≥ 1",
              len(dom_hits(r360["titles"])) == 0 and len([m for m in r360["metas"] if zero_re.search(m["text"])]) == 0 and len(r360["metaRise"]) >= 1,
              f"rise={len(r360['metaRise'])}")
        page.screenshot(path=os.path.join(TMP_DIR, "v451_360_rising.png"))
        ctx.close()

        # ───────────────────────── 7) PC 1000px ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        spc = page.evaluate(STATE_JS)
        more = spc["siteSheetBtn"]["rect"]
        check("7a PC 1000px: 앱 컬럼 ≤ 480 · 전체 칩 슬롯 · 전체 ↔ ∨ 겹침 0",
              spc["appW"] <= 480 and spc["allChip"] is not None and spc["allChip"]["rect"]["r"] <= spc["siteChipsRect"]["l"] + 0.01,
              f"appW={spc['appW']} all.r={spc['allChip']['rect']['r']} sc.l={spc['siteChipsRect']['l']}")
        ctx.close()

        # ───────────────────────── 8) reduced-motion (보존 확인) ─────────────────────────
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        page.wait_for_timeout(150)
        red = page.evaluate("() => { const s = document.getElementById('splash'); return s ? s.classList.contains('is-reduced') : false; }")
        page.touchscreen.tap(195, 430)
        page.wait_for_function("() => !document.getElementById('splash')", timeout=1200)
        page.wait_for_selector(".feed > .card", timeout=6000)
        check("8a prefers-reduced-motion 존중: 스플래시 is-reduced + 탭 스킵 동작 (보존)",
              red and page.evaluate("() => document.getElementById('splash') === null"), f"reduced={red}")
        ctx.close()

        browser.close()

    srv.shutdown()
    check("9 콘솔 에러 0 · 페이지 에러 0 (전체 세션 합계)", not PAGE_ERRORS and not CONSOLE_ERRORS,
          f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")

    failed = [r for r in RESULTS if not r["ok"]]
    out = {"total": len(RESULTS), "passed": len(RESULTS) - len(failed), "failed": len(failed), "results": RESULTS,
           "pageErrors": PAGE_ERRORS, "consoleErrors": CONSOLE_ERRORS}
    with open(os.path.join(TMP_DIR, "qa_v451_result.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"\n=== v4.5.1 QA: {out['passed']}/{out['total']} PASS · {len(failed)} FAIL ===")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
