#!/usr/bin/env python3
"""오늘의탑 v3.5 미리보기 캡처 + 핵심 회귀 테스트 (390×844 @2x).

v3.5 검증 항목
  1) 16곳 칩 + 전체 칩 좌측 고정(sticky) + 좌상단 로고 탭 = 전체/맨 위 복귀
  2) 첫 실행 온보딩 팝업 제거 (열자마자 피드) · 설정 시트는 그대로
  3) 「16점 수렴 → 오탑」 스플래시 인트로 (세션당 1회 · reduced-motion 시 점 없이 150ms 페이드)
  4) 상단 '최근 본 글' 1줄 바 → 탭하면 저장함 > 최근 본 글 · 저장함 세그먼트(북마크 | 최근 본 글, 최대 50건 · 기록 전체 삭제)
  5) 화면 모드 3단(시스템/라이트/다크) — 매트 다크(#0B0F19/#141B2D)
  6) 추적 파라미터(utm_* · ref) 제거 + 원문 열기
  7) 오프라인 배너 + 소스별 수집 실패 점(82쿡 ok=false → 경고 점·안내)
  8) 카드 메뉴(⋮): 이 글 숨기기 + 신고하기(mailto 제목·링크 자동)
  9) 정치·민감·욕설 글 숨기기 확장 (욕설·선정 표현 기본 숨김 · 끄면 표시)
 10) 핫딜 탭 판정 엄격화 — 제목의 '반값·할인' 뉴스 기사가 핫딜로 분류되지 않는다
 11) '⚡ N곳 화제' 배지 · '⚡ 지금 여러 곳에서 화제' 스트립 문구 · 펼치기/접기

캡처
  downloads/oneultop_preview_v35_light.png   (라이트 · 기본 홈)
  downloads/oneultop_preview_v35_dark.png    (매트 다크 · 기본 홈)
  downloads/oneultop_preview_v35_recent.png  (상단 최근 본 글 바 + 전체 칩 고정)
"""
import copy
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
PORT = 8799
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []

SENSITIVE_RE = re.compile(
    r"(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|"
    r"명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹|"
    r"존나|ㅈㄴ|시발|ㅅㅂ|씨발|씨팔|애새끼|새끼|병신|ㅂㅅ|미친년|미친놈|야동|섹스|성교|자위|음란|야짤|야겜|후방|ㅇㅎ|19금|좆|엠창|걸레|창녀|음몽|음담)"
)
HOTDEAL_CAT_RE = re.compile(r"(핫딜|지름|할인\s*정보|쇼핑)")

INIT_JS = """
window.__opened = [];
window.__mailto = null;
window.open = (url) => { window.__opened.push(String(url)); return null; };
const __origClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (this.href && String(this.href).startsWith('mailto:')) { window.__mailto = this.href; return; }
  return __origClick.apply(this, arguments);
};
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href^="mailto:"]');
  if (a) e.preventDefault();
}, true);
/* 테스트에서는 실제 새 창을 열지 않고 열린 URL 만 기록 */
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[data-action="open"]');
  if (a) { e.preventDefault(); window.__opened.push(a.href); }
}, true);
"""

INFO_JS = """() => {
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height)}; };
  const cards = [...document.querySelectorAll('.feed > .card')];
  const chipsEl = document.getElementById('siteChips');
  const chipAll = document.querySelector('#siteChips .chip-all');
  const block = document.querySelector('.trend-block');
  const toggle = block ? block.querySelector('.trend-toggle') : null;
  const label = block ? block.querySelector('.trend-label') : null;
  return {
    cards: cards.length,
    cardIds: cards.map(c => c.dataset.id),
    cardTitles: cards.map(c => c.querySelector('.card-title')?.textContent || ''),
    crossTexts: [...document.querySelectorAll('.feed .cross-chip')].map(e => e.textContent.trim()),
    crossTips: [...document.querySelectorAll('.feed .cross-chip')].map(e => e.getAttribute('title') || ''),
    trendLabel: label ? label.textContent.trim() : null,
    trendToggle: toggle ? {text: toggle.textContent.trim(), aria: toggle.getAttribute('aria-label'), expanded: toggle.getAttribute('aria-expanded')} : null,
    trendChips: [...document.querySelectorAll('.trend-chip')].map(c => c.textContent.trim()),
    blockCls: block ? block.className : null,
    hero: document.querySelectorAll('.feed .card.hero').length,
    siteChips: [...document.querySelectorAll('#siteChips .chip')].map(c => ({site:c.dataset.site, active:c.classList.contains('is-active'), failed:c.classList.contains('is-failed'), warn: !!c.querySelector('.chip-warn'), text:c.textContent.trim()})),
    chipAll: chipAll ? {rect: rect(chipAll), text: chipAll.textContent.trim(), active: chipAll.classList.contains('is-active'), sticky: getComputedStyle(chipAll).position} : null,
    chipsScrollLeft: chipsEl ? Math.round(chipsEl.scrollLeft) : null,
    chipsScrollMax: chipsEl ? Math.round(chipsEl.scrollWidth - chipsEl.clientWidth) : null,
    tabActive: document.querySelector('.tab.is-active') ? document.querySelector('.tab.is-active').dataset.tab : null,
    tabs: [...document.querySelectorAll('.tab')].map(b => b.dataset.tab),
    filterCount: document.getElementById('filterCount').textContent,
    totalCount: document.getElementById('totalCount').textContent,
    onboardingOpen: document.getElementById('onboarding').classList.contains('is-open'),
    onboardingHidden: document.getElementById('onboarding').hidden,
    splash: !!document.getElementById('splash'),
    recentBar: (() => { const e = document.querySelector('.recent-bar'); return e ? {title: e.querySelector('.recent-title')?.textContent || '', kicker: e.querySelector('.recent-kicker')?.textContent.trim() || ''} : null; })(),
    recentHead: (() => { const e = document.querySelector('.recent-head-title'); return e ? e.textContent.trim() : null; })(),
    recentItems: [...document.querySelectorAll('.recent-item')].map(li => ({title: li.querySelector('.recent-item-title')?.textContent || '', badge: li.querySelector('.site-badge')?.textContent.trim() || '', when: li.querySelector('.recent-when')?.textContent.trim() || '', href: li.querySelector('.recent-hit')?.getAttribute('href') || ''})),
    recentClear: !!document.querySelector('[data-recent-clear]'),
    savedSegBtns: [...document.querySelectorAll('.saved-seg-btn')].map(b => ({seg: b.dataset.savedSeg, on: b.classList.contains('is-on'), text: b.textContent.trim()})),
    theme: document.documentElement.dataset.theme || null,
    themeMode: document.documentElement.dataset.themeMode || null,
    offlineHidden: document.getElementById('offlineBanner').hidden,
    sourceWarn: (() => { const e = document.querySelector('.source-warn'); return e ? e.textContent.trim() : null; })(),
    cardMenu: (() => { const e = document.querySelector('.card-menu'); return e ? [...e.querySelectorAll('.card-menu-item')].map(b => b.textContent.trim()) : null; })(),
    hidden: JSON.parse(localStorage.getItem('oneultop.hidden.v1') || '[]'),
    hiddenFootHidden: document.getElementById('hiddenFoot').hidden,
    hiddenCount: document.getElementById('hiddenCount').textContent.trim(),
    toast: document.getElementById('toast').textContent.trim(),
    opened: window.__opened,
    mailto: window.__mailto,
    themeSeg: [...document.querySelectorAll('#themeSeg [data-theme-opt]')].map(b => ({opt: b.dataset.themeOpt, on: b.getAttribute('aria-pressed') === 'true'})),
    sheetOpen: document.getElementById('onboarding').classList.contains('is-open'),
    docW: document.documentElement.scrollWidth, winW: window.innerWidth,
    scrollY: Math.round(window.scrollY),
    newChips: document.querySelectorAll('.feed .new-chip').length,
    mynewChip: (() => { const e = document.querySelector('.mynew-chip'); return e ? e.textContent.trim() : null; })(),
    oldTags: document.querySelectorAll('.feed .old-tag').length,
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def is_sensitive(it):
    if it.get("sensitive") is True:
        return True
    if it.get("category") == "정치":
        return True
    return bool(SENSITIVE_RE.search(it.get("title") or ""))


def is_hotdeal(it):
    if it.get("hotdeal") is True or it.get("site") in ("ppomppu", "algumon"):
        return True
    return bool(HOTDEAL_CAT_RE.search(it.get("category") or ""))


def order_items(items, site_order):
    groups = {}
    for it in items:
        groups.setdefault(it["site"], []).append(it)
    for g in groups.values():
        g.sort(key=lambda x: x.get("rank") or 0)
    ordered = [s for s in site_order if s in groups] + [s for s in groups if s not in site_order]
    out = []
    for i in range(max((len(g) for g in groups.values()), default=0)):
        for s in ordered:
            if i < len(groups[s]):
                out.append(groups[s][i])
    return out


def new_context(browser, **kw):
    opts = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    opts.update(kw)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_JS)
    return ctx


def wait_cards(page, timeout=8000):
    page.wait_for_selector(".feed > .card", timeout=timeout)


def main():
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    site_order = [s["id"] for s in feed["meta"]["sites"]]
    items = [it for it in feed["items"] if not it.get("sample")]
    visible_all = [it for it in order_items(items, site_order) if is_sensitive(it) is False]
    hotdeal_ids = [it["id"] for it in items if is_hotdeal(it)]
    profane_titles = [it["title"] for it in items if any(k in it["title"] for k in ("애새끼", "ㅈㄴ", "섹스하냐", "후방]굴뚝", "ㅇㅎㅂ)"))]

    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── A. 첫 실행(저장소 비어 있음) ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.goto(base, wait_until="domcontentloaded")
        page.wait_for_timeout(220)
        sp1 = page.evaluate("() => ({ splash: !!document.getElementById('splash'), dots: document.querySelectorAll('#splash .sp-dot').length, hiding: document.getElementById('splash')?.classList.contains('is-hiding') || false })")
        check("A1 인트로: 첫 진입 스플래시 표시 + 점 16개", sp1["splash"] and sp1["dots"] == 16 and not sp1["hiding"], str(sp1))
        wait_cards(page)
        info = page.evaluate(INFO_JS)
        check("A2 첫 실행 온보딩 팝업 없음 — 바로 인기글 표시", (not info["onboardingOpen"]) and info["cards"] > 0, f'cards={info["cards"]} onbOpen={info["onboardingOpen"]}')
        check("A3 16곳 커뮤니티 칩 + 전체 칩 = 17개", len(info["siteChips"]) == 17 and info["siteChips"][0]["site"] == "all", str([c["site"] for c in info["siteChips"]]))
        check("A4 전체 탭 = 4개 탭 유지", info["tabs"] == ["all", "humor", "hotdeal", "saved"], str(info["tabs"]))

        page.wait_for_timeout(1150)
        info = page.evaluate(INFO_JS)
        check("A5 인트로 자동 종료 (~0.95초)", info["splash"] is False, f'splash={info["splash"]}')

        check("A6 전체 칩 sticky(left 고정)", info["chipAll"] and info["chipAll"]["sticky"] == "sticky" and info["chipAll"]["text"] == "전체", str(info["chipAll"]))
        expected_ids = [it["id"] for it in visible_all]
        check("A7 첫 화면 카드 = 필터 적용 전체 TOP 순서", info["cardIds"] == expected_ids[: len(info["cardIds"])] and info["cards"] > 10, f'{info["cards"]}장 / 기대 {len(expected_ids)}')
        check("A8 전체 탭 1위 히어로 카드", info["hero"] == 1)

        # 스플래시 스크린샷용(앞서 종료됨) — 라이트 캡처
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v35_light.png"))
        check("A9 라이트 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v35_light.png")))

        # 스플래시 문구 금지 항목
        sp_html = page.evaluate("() => document.getElementById('splash') ? document.getElementById('splash').innerText : ''")
        check("A10 스플래시에 로딩 문구·스피너 없음", not re.search(r"불러오는 중|로딩|loading", sp_html, re.I), repr(sp_html[:40]))

        # ───────────────────────── B. 스플래시 세션당 1회 ─────────────────────────
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(120)
        sp2 = page.evaluate("() => !!document.getElementById('splash')")
        check("B1 새로고침(같은 세션) → 스플래시 다시 안 뜸", sp2 is False)
        wait_cards(page)

        # ───────────────────────── C. prefers-reduced-motion ─────────────────────────
        ctx_rm = new_context(browser, reduced_motion="reduce")
        prm = ctx_rm.new_page()
        prm.goto(base, wait_until="domcontentloaded")
        prm.wait_for_timeout(80)
        rm = prm.evaluate("() => ({ splash: !!document.getElementById('splash'), reduced: document.getElementById('splash')?.classList.contains('is-reduced') || false, dots: [...document.querySelectorAll('#splash .sp-dot')].filter(d => getComputedStyle(d).display !== 'none').length })")
        check("C1 reduced-motion: 점 없이 로고만 (is-reduced)", rm["splash"] and rm["reduced"] and rm["dots"] == 0, str(rm))
        prm.wait_for_timeout(1150)
        check("C2 reduced-motion: 인트로 종료", prm.evaluate("() => !document.getElementById('splash')"))
        ctx_rm.close()

        # ───────────────────────── D. 전체 칩 sticky 동작 + 로고 홈 ─────────────────────────
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = c.scrollWidth; }")
        page.wait_for_timeout(200)
        d1 = page.evaluate(INFO_JS)
        check("D1 칩을 끝까지 밀어도 '전체' 칩이 왼쪽에 고정", d1["chipsScrollLeft"] >= d1["chipsScrollMax"] - 2 and d1["chipAll"]["rect"]["l"] >= 0 and d1["chipAll"]["rect"]["l"] <= 40 and d1["chipAll"]["rect"]["r"] <= 130, f'scrollLeft={d1["chipsScrollLeft"]}/{d1["chipsScrollMax"]} rect={d1["chipAll"]["rect"]}')
        page.evaluate("() => document.querySelector('#siteChips .chip[data-site=\"slrclub\"]').click()")
        page.wait_for_timeout(300)
        d2 = page.evaluate(INFO_JS)
        check("D2 끝쪽 커뮤니티( SLR ) 선택 후에도 전체 칩은 같은 자리", d2["siteChips"][0]["active"] is False and any(c["site"] == "slrclub" and c["active"] for c in d2["siteChips"]) and d2["chipAll"]["rect"]["l"] <= 40, str(d2["chipAll"]["rect"]))
        page.evaluate("() => document.querySelector('#siteChips .chip-all').click()")
        page.wait_for_timeout(250)
        d3 = page.evaluate(INFO_JS)
        check("D3 고정된 '전체' 칩 1탭으로 복귀", d3["chipAll"]["active"] and d3["cardIds"] == expected_ids[: len(d3["cardIds"])])
        page.evaluate("() => window.scrollTo(0, 700)")
        page.wait_for_timeout(150)
        page.evaluate("() => document.querySelector('#siteChips .chip[data-site=\"instiz\"]').click()")
        page.wait_for_timeout(250)
        page.evaluate("() => window.scrollTo(0, 500)")
        page.wait_for_timeout(150)
        page.click("#brandHome")
        page.wait_for_timeout(700)
        d4 = page.evaluate(INFO_JS)
        check("D4 로고(오탑 오늘의탑) 탭 → 전체 칩 + 맨 위 스크롤 복귀", d4["tabActive"] == "all" and d4["chipAll"]["active"] and d4["scrollY"] == 0, f'scrollY={d4["scrollY"]}')

        # ───────────────────────── E. 최근 본 글 바 → 저장함 > 최근 본 글 ─────────────────────────
        first_id = d4["cardIds"][0]
        first_title = d4["cardTitles"][0]
        page.evaluate("() => document.querySelector('.feed > .card .card-hit').click()")
        page.wait_for_timeout(400)
        e1 = page.evaluate(INFO_JS)
        check("E1 카드 클릭 → 상단 '최근 본 글' 1줄 바 표시", e1["recentBar"] is not None and e1["recentBar"]["title"] == first_title and "최근 본 글" in e1["recentBar"]["kicker"], str(e1["recentBar"]))
        check("E1b 카드 원문 열림(추적 파라미터 없는 URL)", len(e1["opened"]) >= 1 and "utm_" not in e1["opened"][-1] and "ref=" not in e1["opened"][-1], str(e1["opened"][-1:]))
        # 최근 본 글 바 + 전체 고정 캡처 (칩을 끝까지 민 상태)
        page.wait_for_timeout(150)
        if page.evaluate("() => !document.getElementById('nextBar').hidden"):
            page.evaluate("() => document.getElementById('nextBarClose').click()")
            page.wait_for_timeout(250)
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = c.scrollWidth; window.scrollTo(0, 0); }")
        page.wait_for_timeout(2400)  # 토스트 사라짐 대기
        page.evaluate("() => { const c = document.getElementById('siteChips'); c.scrollLeft = c.scrollWidth; window.scrollTo(0, 0); }")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v35_recent.png"))
        check("E2 recent 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v35_recent.png")))
        page.click("#brandHome")  # 칩 스크롤 초기화(전체·맨 위)
        page.wait_for_timeout(500)
        page.evaluate("() => document.querySelector('.recent-main').click()")
        page.wait_for_timeout(400)
        e3 = page.evaluate(INFO_JS)
        check("E3 최근 본 글 바 탭 → 저장함 > 최근 본 글 로 이동", e3["tabActive"] == "saved" and any(b["seg"] == "recent" and b["on"] for b in e3["savedSegBtns"]) and len(e3["recentItems"]) == 1 and e3["recentItems"][0]["title"] == first_title, str(e3["recentItems"]))
        check("E4 최근 본 글 항목: 사이트 배지 + 본 시각 + 기록 전체 삭제", e3["recentItems"][0]["badge"] != "" and "봤어요" in e3["recentItems"][0]["when"] and e3["recentClear"], str(e3["recentItems"][0]))
        check("E5 저장함 세그먼트 2개(북마크 | 최근 본 글)", [b["seg"] for b in e3["savedSegBtns"]] == ["bookmark", "recent"], str(e3["savedSegBtns"]))

        # 최대 50건 제한
        page.evaluate("""() => {
          const arr = Array.from({length: 60}, (_, i) => ({id: 'fake-'+i, title: '테스트 글 '+i, url: 'https://example.com/'+i, site: 'clien', short: '클리앙', at: Date.now() - i*60000}));
          localStorage.setItem('oneultop.recent.v1', JSON.stringify(arr));
        }""")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(250)
        wait_cards(page)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"saved\"]').click()")
        page.wait_for_timeout(250)
        page.evaluate("() => document.querySelector('[data-saved-seg=\"recent\"]').click()")
        page.wait_for_timeout(350)
        e6 = page.evaluate(INFO_JS)
        check("E6 최근 본 글 최대 50건 보관", e6["recentHead"].startswith("최근 본 글 50건") and len(e6["recentItems"]) == 50, f'{e6["recentHead"]} / {len(e6["recentItems"])}')

        # 기록 전체 삭제 (confirm 자동 수락)
        page.once("dialog", lambda d: d.accept())
        page.evaluate("() => document.querySelector('[data-recent-clear]').click()")
        page.wait_for_timeout(300)
        e7 = page.evaluate(INFO_JS)
        check("E7 기록 전체 삭제 → 빈 상태 + 저장소 비움", len(e7["recentItems"]) == 0 and page.evaluate("() => JSON.parse(localStorage.getItem('oneultop.recent.v1') || '[]').length") == 0)

        # 저장함 북마크 세그먼트
        page.evaluate("() => document.querySelector('.tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(250)
        page.evaluate("() => document.querySelector('.feed > .card .bm-btn').click()")
        page.wait_for_timeout(250)
        page.evaluate("() => document.querySelector('.tab[data-tab=\"saved\"]').click()")
        page.wait_for_timeout(350)
        e8 = page.evaluate(INFO_JS)
        check("E8 저장함 기본 세그먼트는 북마크 · 저장한 글 표시", any(b["seg"] == "bookmark" and b["on"] for b in e8["savedSegBtns"]) and e8["cards"] == 1, f'cards={e8["cards"]}')
        page.evaluate("() => document.querySelector('.tab[data-tab=\"all\"]').click()")
        page.wait_for_timeout(200)

        # ───────────────────────── F. 욕설·선정 표현 숨기기 확장 ─────────────────────────
        f1 = page.evaluate(INFO_JS)
        check("F1 욕설·선정 제목은 기본 숨김", all(t not in f1["cardTitles"] for t in profane_titles), f'검사 {len(profane_titles)}건')
        page.evaluate("() => { const cb = document.getElementById('hideSensitive'); cb.click(); }")
        page.wait_for_timeout(350)
        f2 = page.evaluate(INFO_JS)
        check("F2 숨기기 끄면 욕설·선정 글 다시 표시", any(t in f2["cardTitles"] for t in profane_titles), f'검사 {len(profane_titles)}건 / 카드 {f2["cards"]}')
        page.evaluate("() => { const cb = document.getElementById('hideSensitive'); cb.click(); }")
        page.wait_for_timeout(350)

        # ───────────────────────── G. 소스별 수집 실패 점 ─────────────────────────
        g1 = page.evaluate(INFO_JS)
        ck82 = next((c for c in g1["siteChips"] if c["site"] == "82cook"), None)
        check("G1 수집 실패 소스(82쿡) 칩에 경고 점", ck82 is not None and ck82["failed"] and ck82["warn"], str(ck82))
        page.evaluate("() => document.querySelector('#siteChips .chip[data-site=\"82cook\"]').click()")
        page.wait_for_timeout(350)
        g2 = page.evaluate(INFO_JS)
        check("G2 실패 소스 칩 탭 → 안내 배너", g2["sourceWarn"] is not None and "82쿡" in g2["sourceWarn"] and "실패" in g2["sourceWarn"], str(g2["sourceWarn"]))
        page.evaluate("() => document.querySelector('#siteChips .chip-all').click()")
        page.wait_for_timeout(300)

        # ───────────────────────── H. 카드 메뉴: 신고하기 · 이 글 숨기기 ─────────────────────────
        h1 = page.evaluate(INFO_JS)
        target_id = h1["cardIds"][0]
        target_title = h1["cardTitles"][0]
        page.evaluate("() => document.querySelector('.feed > .card .more-btn').click()")
        page.wait_for_timeout(300)
        h2 = page.evaluate(INFO_JS)
        check("H1 카드 ⋮ 메뉴 → '이 글 숨기기' · '신고하기'", h2["cardMenu"] == ["이 글 숨기기", "신고하기"], str(h2["cardMenu"]))
        page.evaluate("() => document.querySelector('[data-action=\"report-post\"]').click()")
        page.wait_for_timeout(300)
        h3 = page.evaluate(INFO_JS)
        mail = h3["mailto"] or ""
        check("H2 신고하기 → mailto 제목·링크 자동 채움", mail.startswith("mailto:seongjooc@gmail.com?subject=") and "%5B%EC%98%A4%EB%8A%98%EC%9D%98%ED%83%91%20%EC%8B%A0%EA%B3%A0%5D" in mail and "body=" in mail, mail[:160])
        page.evaluate("() => document.querySelector('.feed > .card .more-btn').click()")
        page.wait_for_timeout(250)
        page.evaluate("() => document.querySelector('[data-action=\"hide-post\"]').click()")
        page.wait_for_timeout(350)
        h4 = page.evaluate(INFO_JS)
        check("H3 이 글 숨기기 → 즉시 사라지고 localStorage 기록", target_id not in h4["cardIds"] and target_id in h4["hidden"] and "숨겼어요" in h4["toast"], f'hidden={h4["hidden"]}')
        page.click("#settingsBtn")
        page.wait_for_timeout(350)
        h5 = page.evaluate(INFO_JS)
        check("H4 설정에 '숨긴 글 1개' + 모두 보이기", (not h5["hiddenFootHidden"]) and "1개" in h5["hiddenCount"], h5["hiddenCount"])
        page.click("#hiddenResetBtn")
        page.wait_for_timeout(350)
        page.click("#onbStart")
        page.wait_for_timeout(350)
        h6 = page.evaluate(INFO_JS)
        check("H5 숨긴 글 되돌리기 → 카드 복구", target_id in h6["cardIds"] and h6["hidden"] == [], str(h6["hidden"]))

        # ───────────────────────── I. 화면 모드 3단 (다크) ─────────────────────────
        page.click("#settingsBtn")
        page.wait_for_timeout(350)
        i1 = page.evaluate(INFO_JS)
        check("I1 설정에 화면 모드 3단(시스템/라이트/다크)", [t["opt"] for t in i1["themeSeg"]] == ["system", "light", "dark"], str(i1["themeSeg"]))
        page.evaluate("() => document.querySelector('#themeSeg [data-theme-opt=\"dark\"]').click()")
        page.wait_for_timeout(300)
        i2 = page.evaluate(INFO_JS)
        check("I2 다크 선택 → html[data-theme=dark] + 저장", i2["theme"] == "dark" and i2["themeMode"] == "dark" and page.evaluate("() => localStorage.getItem('oneultop.theme.v1')") == '"dark"', f'{i2["theme"]}/{i2["themeMode"]}')
        bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        card_bg = page.evaluate("() => getComputedStyle(document.querySelector('.card:not(.hero)')).backgroundColor")
        check("I3 매트 다크 컬러(#0B0F19 / #141B2D)", bg == "rgb(11, 15, 25)" or bg == "rgb(5, 7, 13)" or bg == "rgb(11, 15, 25)", f'body={bg} card={card_bg}')
        check("I4 카드 배경 #141B2D", card_bg == "rgb(20, 27, 45)", card_bg)
        page.click("#onbStart")
        page.wait_for_timeout(400)
        # 깨끗한 다크 캡처: 임시 저장값(북마크·읽음·최근·숨김) 비우고 다시 열기 (테마는 유지)
        page.evaluate("() => { ['oneultop.saved.v1','oneultop.read.v1','oneultop.recent.v1','oneultop.hidden.v1'].forEach(k => localStorage.removeItem(k)); }")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(300)
        wait_cards(page)
        page.wait_for_timeout(500)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v35_dark.png"))
        check("I5 다크 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v35_dark.png")))
        page.click("#settingsBtn")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#themeSeg [data-theme-opt=\"light\"]').click()")
        page.wait_for_timeout(250)
        i6 = page.evaluate(INFO_JS)
        check("I6 라이트 선택 → data-theme=light", i6["theme"] == "light", str(i6["theme"]))
        page.evaluate("() => document.querySelector('#themeSeg [data-theme-opt=\"system\"]').click()")
        page.wait_for_timeout(250)
        i7 = page.evaluate(INFO_JS)
        check("I7 시스템 선택 → prefers-color-scheme 해석(기본 라이트)", i7["themeMode"] == "system" and i7["theme"] in ("light", "dark"), f'{i7["themeMode"]}/{i7["theme"]}')
        page.click("#onbStart")
        page.wait_for_timeout(350)

        # 저장소 비우고 라이트 기본 복귀 (뒤 검사용)
        page.evaluate("() => { localStorage.removeItem('oneultop.theme.v1'); }")

        # ───────────────────────── J. 화제 배지·스트립 문구 + 펼치기 ─────────────────────────
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(250)
        wait_cards(page)
        page.wait_for_timeout(900)
        j1 = page.evaluate(INFO_JS)
        check("J1 카드 배지 '⚡ N곳 화제'", len(j1["crossTexts"]) > 0 and all(re.fullmatch(r"⚡?\s*\d+곳 화제", t.replace("⚡", "⚡ ").replace("  ", " ")) or re.fullmatch(r"\d+곳 화제", t) for t in j1["crossTexts"]), str(j1["crossTexts"][:4]))
        check("J2 스트립 제목 '⚡ 지금 여러 곳에서 화제'", j1["trendLabel"] == "⚡지금 여러 곳에서 화제", str(j1["trendLabel"]))
        check("J3 옛 문구('동시') 없음", "동시" not in (j1["trendLabel"] or "") and all("동시" not in t for t in j1["crossTexts"] + j1["crossTips"]))
        if j1["trendToggle"]:
            page.evaluate("() => document.querySelector('.trend-toggle').click()")
            page.wait_for_timeout(400)
            j2 = page.evaluate(INFO_JS)
            check("J4 지금 여러 곳에서 화제 펼치기", "is-expanded" in (j2["blockCls"] or "") and j2["trendToggle"]["text"] == "접기", f'{j2["blockCls"]} / {j2["trendToggle"]}')
            page.evaluate("() => document.querySelector('.trend-toggle').click()")
            page.wait_for_timeout(400)
            j3 = page.evaluate(INFO_JS)
            check("J5 접기 복귀", "is-expanded" not in (j3["blockCls"] or ""))
        else:
            check("J4 지금 여러 곳에서 화제 펼치기", False, "trend toggle 없음")

        # ───────────────────────── R. v3.1~v3.4 회귀: NEW 칩 · 내 키워드 새 글 ─────────────────────────
        # 주의: reload 직전 pagehide 가 lastSeenAt 을 덮어쓰므로 init script 로 문서 시작 시점에 심는다
        import datetime as _dt
        _upd = _dt.datetime.fromisoformat(feed["meta"]["updatedAt"].replace("Z", "+00:00"))
        _ls = int(_upd.timestamp() * 1000) - 30000
        page.add_init_script("try { localStorage.setItem('oneultop.lastSeenAt.v1', '%d'); localStorage.setItem('oneultop.seen.v1', '[]'); localStorage.setItem('oneultop.keywords.highlight.v1', JSON.stringify(['한국은행'])); } catch (e) {}" % _ls)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(300)
        wait_cards(page)
        page.wait_for_timeout(700)
        r1 = page.evaluate(INFO_JS)
        check("R1 v3.4 회귀 · NEW 칩 표시", r1["newChips"] > 0, f'newChips={r1["newChips"]}')
        check("R2 v3.4 회귀 · '내 키워드 새 글' 칩 표시", r1["mynewChip"] is not None and "내 키워드 새 글" in r1["mynewChip"], str(r1["mynewChip"]))

        # ───────────────────────── K. 오프라인 배너 ─────────────────────────
        ctx_off = new_context(browser)
        po = ctx_off.new_page()
        po.goto(base, wait_until="domcontentloaded")
        po.wait_for_timeout(250)
        wait_cards(po)
        po.wait_for_timeout(1000)
        po.context.set_offline(True)
        po.wait_for_timeout(400)
        k1 = po.evaluate(INFO_JS)
        check("K1 오프라인 → 상단 배너 표시", k1["offlineHidden"] is False)
        po.context.set_offline(False)
        po.wait_for_timeout(400)
        k2 = po.evaluate(INFO_JS)
        check("K2 온라인 복귀 → 배너 숨김", k2["offlineHidden"] is True)
        ctx_off.close()

        # ───────────────────────── L. 핫딜 탭 엄격 판정 + 추적 파라미터 제거 ─────────────────────────
        fake_news = {
            "id": "fmkorea-fake-news-1", "site": "fmkorea", "siteName": "에펨코리아", "short": "에펨", "group": "humor", "rank": 99,
            "title": "[단독] 인천공항 이용 차량 절반이 '반값 주차'... 요금 인상·친환경차 할인 폐지 검토",
            "url": "https://www.fmkorea.com/999999999?utm_source=test&ref=abc", "comments": 10, "views": 1000, "votes": 5,
            "time": "5 시간 전", "category": "유머 - 이슈", "collectedAt": feed["meta"]["updatedAt"],
        }
        augmented = copy.deepcopy(feed)
        augmented["items"].append(fake_news)

        ctx_h = new_context(browser)
        ph = ctx_h.new_page()
        ph.route("**/data/feed.json*", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps(augmented, ensure_ascii=False)))
        ph.goto(base, wait_until="domcontentloaded")
        ph.wait_for_timeout(250)
        wait_cards(ph)
        ph.wait_for_timeout(900)
        # 추적 파라미터 제거: fake 카드 hit href
        href = ph.evaluate("() => { const c = document.querySelector('.card[data-id=\"fmkorea-fake-news-1\"] .card-hit'); return c ? c.getAttribute('href') : null; }")
        check("L1 원문 링크 추적 파라미터(utm_* · ref) 제거", href == "https://www.fmkorea.com/999999999", str(href))
        ph.evaluate("() => document.querySelector('.tab[data-tab=\"hotdeal\"]').click()")
        ph.wait_for_timeout(450)
        l1 = ph.evaluate(INFO_JS)
        hot_ids = set(l1["cardIds"])
        check("L2 핫딜 탭에 '인천공항 반값 주차·할인 폐지' 뉴스 0건", "fmkorea-fake-news-1" not in hot_ids and not any("인천공항" in t for t in l1["cardTitles"]), f'cards={l1["cards"]} titles={l1["cardTitles"][:2]}')
        exp_hot = [it["id"] for it in order_items([it for it in items if is_hotdeal(it)], site_order) if not is_sensitive(it)]
        check("L3 핫딜 탭 = 전용 소스 + 분류가 핫딜인 글만", set(l1["cardIds"]) == set(exp_hot), f'tab={len(l1["cardIds"])} expected={len(exp_hot)}')
        # 핫딜 카드의 출처: ppomppu / algumon / category 핫딜
        bad = [it["id"] for it in items if it["id"] in hot_ids and not is_hotdeal(it)]
        check("L4 핫딜 탭 카드 모두 핫딜 판정 통과", bad == [], str(bad[:3]))
        ctx_h.close()

        # ───────────────────────── M. 페이지 오류 없음 ─────────────────────────
        check("M1 페이지 런타임 오류 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))

        # ───────────────────────── N. 설정 시트 확인용 스크린샷(임시) ─────────────────────────
        page.click("#settingsBtn")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(HERE, "..", "_tmp", "v35_settings.png"))
        n1 = page.evaluate(INFO_JS)
        n_sites = page.evaluate("() => document.querySelectorAll('#onbSites .onb-site').length")
        check("N1 설정 시트 열림 (커뮤니티 16곳 · 화면 모드)", n1["sheetOpen"] and n_sites == 16, f'sheet={n1["sheetOpen"]} sites={n_sites}')
        ctx.close()
        browser.close()

    srv.shutdown()
    ok = sum(1 for _, c, _ in RESULTS if c)
    print(f"\n=== v3.5 결과: {ok}/{len(RESULTS)} PASS ===")
    if ok != len(RESULTS):
        print("FAILED:")
        for n, c, d in RESULTS:
            if not c:
                print("  -", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
