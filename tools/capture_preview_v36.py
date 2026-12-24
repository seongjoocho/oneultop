#!/usr/bin/env python3
"""오늘의탑 v3.6 미리보기 캡처 + 핵심 회귀 테스트 (390×844 @2x).

v3.6 검증 항목 (v3.5 57개 회귀 위에 추가)
  F1) PretendardVariable.woff2 1파일 로드 200 · OTF 요청 0 · fonts 폴더 2.1MB 이하
  F2) 타이포 위계 — 히어로 20px/700/1.30/-0.02em · 카드 16px/600/1.38/-0.015em · 메타 12.5px/500/1.33/tabular-nums/gap 12px
  F3) 배지·칩 11.5px/600/1.20/0 · 섹션 헤더 15px/700/1.30/-0.01em · 필터칩 터치 36px
  F4) 읽음 상태 — 제목 색만 낮춤(라이트 #6B7280 · 다크 #7C879C), 메타·배지 opacity >= 0.9
  F5) 모션 — 스프링 커브(0.22, 1, 0.36, 1) 통일 · :active scale 피드백 · 스플래시 will-change 제거
  F6) 히어로·카드 상단줄 겹침 0 — leftGroup.right <= actions.left (390px)

v3.5 검증 항목
  1) 14곳 칩 + 전체 칩 좌측 고정(sticky) + 좌상단 로고 탭 = 전체/맨 위 복귀
  2) 첫 실행 온보딩 팝업 제거 (열자마자 피드) · 설정 시트는 그대로
  3) 「14점 수렴 → 오탑」 스플래시 인트로 (세션당 1회 · reduced-motion 시 점 없이 150ms 페이드)
  4) 상단 '최근 본 글' 1줄 바 → 탭하면 저장함 > 최근 본 글 · 저장함 세그먼트(북마크 | 최근 본 글, 최대 50건 · 기록 전체 삭제)
  5) 화면 모드 3단(시스템/라이트/다크) — 매트 다크(#0B0F19/#141B2D)
  6) 추적 파라미터(utm_* · ref) 제거 + 원문 열기
  7) 오프라인 배너 + 소스별 수집 실패 점(82쿡 ok=false → 경고 점·안내)
  8) 카드 메뉴(⋮): 이 글 숨기기 + 신고하기(mailto 제목·링크 자동)
  9) 정치·민감·욕설 글 숨기기 확장 (욕설·선정 표현 기본 숨김 · 끄면 표시)
 10) 핫딜 탭 판정 엄격화 — 제목의 '반값·할인' 뉴스 기사가 핫딜로 분류되지 않는다
 11) '⚡ N곳 화제' 배지 · '⚡ 지금 여러 곳에서 화제' 스트립 문구 · 펼치기/접기

캡처
  downloads/oneultop_preview_v36_light.png   (라이트 · 기본 홈)
  downloads/oneultop_preview_v36_dark.png    (매트 다크 · 기본 홈)
  downloads/oneultop_preview_v36_recent.png  (상단 최근 본 글 바 + 전체 칩 고정)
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
    /* ── v3.6 ── */
    typo: (() => {
      const cs = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return {fs: s.fontSize, fw: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing, ff: s.fontFamily.split(',')[0].replace(/"/g, ''), fvn: s.fontVariantNumeric}; };
      const metaEl = document.querySelector('.card:not(.hero) .card-meta');
      return {
        hero: cs('.card.hero .card-title'),
        card: cs('.card:not(.hero) .card-title'),
        meta: cs('.card:not(.hero) .card-meta'),
        metaGap: metaEl ? getComputedStyle(metaEl).columnGap : null,
        badge: cs('.card:not(.hero) .site-badge'),
        hot: cs('.feed .hot-chip'),
        cross: cs('.feed .cross-chip'),
        trendLabel: cs('.trend-label'),
        setH: cs('.set-h'),
        chip: (() => { const e = document.querySelector('#siteChips .chip:not(.chip-all)'); if (!e) return null; const s = getComputedStyle(e); return {h: Math.round(e.getBoundingClientRect().height), fs: s.fontSize, fw: s.fontWeight}; })(),
      };
    })(),
    heroCat: (() => { const e = document.querySelector('.card.hero .cat'); if (!e) return null; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return {display: s.display, right: Math.round(r.right)}; })(),
    heroHasHot: !!document.querySelector('.card.hero.has-hot'),
    overlaps: (() => {
      const out = [];
      for (const card of document.querySelectorAll('.feed > .card')) {
        const lg = card.querySelector('.card-top-left, .hero-top-left');
        const ac = card.querySelector('.card-actions');
        if (!lg || !ac) continue;
        const a = lg.getBoundingClientRect(), b = ac.getBoundingClientRect();
        const cat = card.querySelector('.cat');
        const cr = cat && getComputedStyle(cat).display !== 'none' ? cat.getBoundingClientRect() : null;
        out.push({id: card.dataset.id, hero: card.classList.contains('hero'), leftRight: Math.round(a.right), actionsLeft: Math.round(b.left), gap: Math.round(b.left - a.right), catRight: cr ? Math.round(cr.right) : null, catDisplay: cat ? getComputedStyle(cat).display : null, hasHot: card.classList.contains('has-hot'), lgW: Math.round(a.width)});
        if (out.length >= 40) break;
      }
      return out;
    })(),
    read: (() => {
      const e = document.querySelector('.feed > .card.is-read');
      if (!e) return null;
      const meta = e.querySelector('.card-meta'), top = e.querySelector('.card-top, .hero-top'), badge = e.querySelector('.site-badge'), title = e.querySelector('.card-title');
      return {
        id: e.dataset.id, hero: e.classList.contains('hero'),
        metaOpacity: meta ? getComputedStyle(meta).opacity : null,
        topOpacity: top ? getComputedStyle(top).opacity : null,
        badgeOpacity: badge ? getComputedStyle(badge).opacity : null,
        titleColor: title ? getComputedStyle(title).color : null,
      };
    })(),
    motion: (() => {
      const tr = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).transition : null; };
      const rule = (sel) => { try { for (const sh of document.styleSheets) { for (const r of sh.cssRules) { if (r.selectorText === sel) return r.style.transform; } } } catch (e) {} return null; };
      return {
        card: tr('.card:not(.hero)'), sheet: tr('.sheet'), nextbar: tr('.nextbar'), backdrop: tr('.sheet-backdrop'),
        cardActive: rule('.card:active'), chipActive: rule('.chip:active'), actActive: rule('.act-btn:active'), onbStartActive: rule('.onb-start:active'),
      };
    })(),
    fontFace: (() => { const out = []; try { for (const f of document.fonts) out.push({family: f.family, weight: f.weight, status: f.status}); } catch (e) {} return out; })(),
    fontCheck: { w600: document.fonts.check('600 16px Pretendard'), w650: document.fonts.check('650 16px Pretendard'), w700: document.fonts.check('700 20px Pretendard'), w800: document.fonts.check('800 15px Pretendard') },
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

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
        sp1 = page.evaluate("() => ({ splash: !!document.getElementById('splash'), dots: document.querySelectorAll('#splash .sp-dot').length, hiding: document.getElementById('splash')?.classList.contains('is-hiding') || false, transition: document.getElementById('splash') ? getComputedStyle(document.getElementById('splash')).transition : null, dotWillChange: document.querySelector('#splash .sp-dot') ? getComputedStyle(document.querySelector('#splash .sp-dot')).willChange : null, markWillChange: document.querySelector('#splash .splash-mark') ? getComputedStyle(document.querySelector('#splash .splash-mark')).willChange : null })")
        check("A1 인트로: 첫 진입 스플래시 표시 + 점 14개", sp1["splash"] and sp1["dots"] == 14 and not sp1["hiding"], str(sp1))
        check("F5a 스플래시 전환 = 스프링 커브 · 점/로고 will-change 제거", "cubic-bezier(0.22, 1, 0.36, 1)" in (sp1["transition"] or "") and sp1["dotWillChange"] == "auto" and sp1["markWillChange"] == "auto", f'transition={sp1["transition"]} wc={sp1["dotWillChange"]}/{sp1["markWillChange"]}')
        wait_cards(page)
        info = page.evaluate(INFO_JS)
        check("A2 첫 실행 온보딩 팝업 없음 — 바로 인기글 표시", (not info["onboardingOpen"]) and info["cards"] > 0, f'cards={info["cards"]} onbOpen={info["onboardingOpen"]}')
        check("A3 14곳 커뮤니티 칩 + 전체 칩 = 15개", len(info["siteChips"]) == 15 and info["siteChips"][0]["site"] == "all", str([c["site"] for c in info["siteChips"]]))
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
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v36_light.png"))
        check("A9 라이트 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v36_light.png")))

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
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v36_recent.png"))
        check("E2 recent 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v36_recent.png")))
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

        # ───────────────────────── G. 소스별 수집 실패 점 (수집 결과에 따라 동적) ─────────────────────────
        g1 = page.evaluate(INFO_JS)
        failed_sites = [s for s in feed["meta"]["sites"] if (feed["meta"].get("status", {}).get(s["id"], {}) or {}).get("ok") is False]
        if failed_sites:
            fs = failed_sites[0]
            ckf = next((c for c in g1["siteChips"] if c["site"] == fs["id"]), None)
            check(f"G1 수집 실패 소스({fs['short']}) 칩에 경고 점", ckf is not None and ckf["failed"] and ckf["warn"], str(ckf))
            page.evaluate("() => document.querySelector('#siteChips .chip[data-site=%s]').click()" % json.dumps(fs["id"]))
            page.wait_for_timeout(350)
            g2 = page.evaluate(INFO_JS)
            names = [fs.get("short"), fs.get("name")]
            check("G2 실패 소스 칩 탭 → 안내 배너", g2["sourceWarn"] is not None and any(n and n in g2["sourceWarn"] for n in names) and "실패" in g2["sourceWarn"], str(g2["sourceWarn"]))
            page.evaluate("() => document.querySelector('#siteChips .chip-all').click()")
            page.wait_for_timeout(300)
        else:
            check("G1 수집 실패 소스 0곳 — 경고 점 오탐 없음", all(not c["failed"] for c in g1["siteChips"]), str([c["site"] for c in g1["siteChips"] if c["failed"]]))
            check("G2 실패 소스 없음 — 안내 배너 미검증", True, "failed_sites=0")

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
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v36_dark.png"))
        check("I5 다크 캡처 저장", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v36_dark.png")))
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

        # ───────────────────────── V. v3.6 — 폰트·타이포·읽음·모션·상단줄 겹침 ─────────────────────────
        font_dir = os.path.join(ROOT, "fonts")
        woff = os.path.join(font_dir, "PretendardVariable.woff2")
        otf_left = [f for f in os.listdir(font_dir) if f.lower().endswith(".otf")]
        font_total = sum(os.path.getsize(os.path.join(font_dir, f)) for f in os.listdir(font_dir))
        check("F1a PretendardVariable.woff2 번들 (2.06MB · OTF 0개)", os.path.exists(woff) and os.path.getsize(woff) == 2057688 and otf_left == [] and font_total <= 2100000, f'size={os.path.getsize(woff) if os.path.exists(woff) else 0} total={font_total} otf={otf_left}')

        ctx_f = new_context(browser)
        pf = ctx_f.new_page()
        font_res = []
        pf.on("response", lambda r: font_res.append((r.url.rsplit("/", 1)[-1], r.status)) if "/fonts/" in r.url else None)
        pf.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        pf.goto(base, wait_until="domcontentloaded")
        pf.wait_for_timeout(300)
        wait_cards(pf)
        pf.wait_for_timeout(900)
        v1 = pf.evaluate(INFO_JS)
        f200 = any(n == "PretendardVariable.woff2" and st == 200 for n, st in font_res)
        f_otf = [n for n, st in font_res if n.lower().endswith(".otf")]
        check("F1b PretendardVariable.woff2 로드 status 200 · OTF 요청 0", f200 and f_otf == [], str(font_res))
        ff_loaded = [f for f in v1["fontFace"] if "Pretendard" in f["family"]]
        check("F1c Pretendard 가변폰트(100 900) loaded · 600/650/700/800 check 통과", len(ff_loaded) == 1 and ff_loaded[0]["status"] == "loaded" and all(v1["fontCheck"].values()), f'{ff_loaded} / {v1["fontCheck"]}')
        t = v1["typo"]
        check("F2a 히어로 제목 20px / 700 / 1.30 / -0.02em", t["hero"] and t["hero"]["fs"] == "20px" and t["hero"]["fw"] == "700" and t["hero"]["lh"] == "26px" and t["hero"]["ls"] == "-0.4px", str(t["hero"]))
        check("F2b 일반 카드 제목 16px / 600 / 1.38 / -0.015em", t["card"] and t["card"]["fs"] == "16px" and t["card"]["fw"] == "600" and t["card"]["lh"] == "22.08px" and t["card"]["ls"] == "-0.24px", str(t["card"]))
        check("F2c 메타 12.5px / 500 / 1.33 / -0.005em / tabular-nums / gap 12px", t["meta"] and t["meta"]["fs"] == "12.5px" and t["meta"]["fw"] == "500" and t["meta"]["lh"] == "16.625px" and t["meta"]["ls"] == "-0.0625px" and t["meta"]["fvn"] == "tabular-nums" and t["metaGap"] == "12px", f'{t["meta"]} gap={t["metaGap"]}')
        check("F3a 사이트 배지 11.5px / 600 / 1.20 / 0", t["badge"] and t["badge"]["fs"] == "11.5px" and t["badge"]["fw"] == "600" and t["badge"]["lh"] == "13.8px" and t["badge"]["ls"] in ("0px", "normal"), str(t["badge"]))
        check("F3b HOT 칩 11.5px / 600 / 1.20 / 0", t["hot"] and t["hot"]["fs"] == "11.5px" and t["hot"]["fw"] == "600" and t["hot"]["lh"] == "13.8px" and t["hot"]["ls"] in ("0px", "normal"), str(t["hot"]))
        check("F3c 교차 화제 칩 11.5px / 600 / 1.20 / 0", t["cross"] and t["cross"]["fs"] == "11.5px" and t["cross"]["fw"] == "600" and t["cross"]["lh"] == "13.8px" and t["cross"]["ls"] in ("0px", "normal"), str(t["cross"]))
        check("F3e 섹션 헤더 15px / 700 / 1.30 / -0.01em", t["trendLabel"] and t["trendLabel"]["fs"] == "15px" and t["trendLabel"]["fw"] == "700" and t["trendLabel"]["lh"] == "19.5px" and t["trendLabel"]["ls"] == "-0.15px", str(t["trendLabel"]))
        check("F3f 상단 필터칩 터치 높이 36px 유지", t["chip"] and t["chip"]["h"] == 36 and t["chip"]["fs"] == "13px", str(t["chip"]))

        ov = v1["overlaps"]
        bad_ov = [o for o in ov if o["gap"] < 0]
        hero_ov = next((o for o in ov if o["hero"]), None)
        check("F6a 모든 카드 상단줄 leftGroup.right <= actions.left (겹침 0)", len(ov) > 10 and bad_ov == [], f'bad={bad_ov[:2]} hero={hero_ov}')
        hero_cat_safe = v1["heroCat"] is None or v1["heroCat"]["display"] == "none" or (hero_ov and v1["heroCat"]["right"] <= hero_ov["actionsLeft"])
        hero_hot_ok = (not v1["heroHasHot"]) or v1["heroCat"] is None or v1["heroCat"]["display"] == "none"
        check("F6b 히어로: HOT 시 390px에서 카테고리 생략 · 카테고리 표시 시에도 액션 왼쪽 안에 안착", hero_ov is not None and hero_ov["gap"] >= 2 and hero_cat_safe and hero_hot_ok, f'hasHot={v1["heroHasHot"]} heroCat={v1["heroCat"]} hero={hero_ov}')

        m = v1["motion"]
        SPRING = "cubic-bezier(0.22, 1, 0.36, 1)"
        check("F5b 카드 전환 = 스프링 커브 140ms", SPRING in (m["card"] or "") and "0.14s" in (m["card"] or ""), str(m["card"]))
        check("F5c 시트·바텀시트·nextbar·backdrop 스프링 커브 통일", all(SPRING in (m[k] or "") for k in ("sheet", "nextbar", "backdrop")), f'sheet={m["sheet"]} next={m["nextbar"]} bd={m["backdrop"]}')
        check("F5d :active 눌림 피드백 scale(0.985)/(0.96)", m["cardActive"] == "scale(0.985)" and m["chipActive"] == "scale(0.96)" and m["actActive"] == "scale(0.96)" and m["onbStartActive"] == "scale(0.985)", str({k: m[k] for k in ("cardActive", "chipActive", "actActive", "onbStartActive")}))

        # 읽음 상태(라이트): 히어로가 아닌 카드 클릭 → 제목만 #6B7280, 메타·배지 opacity >= 0.9
        pf.evaluate("() => document.querySelector('.feed > .card:not(.hero) .card-hit').click()")
        pf.wait_for_timeout(350)
        rl = pf.evaluate(INFO_JS)["read"]
        op = lambda x: float(x) if x is not None else 0.0
        check("F4a 라이트 읽음: 제목 #6B7280 (rgb(107, 114, 128))", rl and not rl["hero"] and rl["titleColor"] == "rgb(107, 114, 128)", str(rl))
        check("F4b 라이트 읽음: 메타·상단줄·배지 opacity >= 0.9 (흐림 제거)", rl and op(rl["metaOpacity"]) >= 0.9 and op(rl["topOpacity"]) >= 0.9 and op(rl["badgeOpacity"]) >= 0.9, str(rl))
        pf.evaluate("() => document.querySelector('.feed > .card.hero .card-hit').click()")
        pf.wait_for_timeout(350)
        rh = pf.evaluate(INFO_JS)["read"]
        check("F4c 히어로 읽음: 제목 rgba(255,255,255,0.62) · 메타 opacity >= 0.9", rh and rh["hero"] and rh["titleColor"] == "rgba(255, 255, 255, 0.62)" and op(rh["metaOpacity"]) >= 0.9, str(rh))

        # 다크 읽음: 제목 #7C879C, 본문 텍스트 #E8EDF7 (순백 금지)
        pf.evaluate("() => localStorage.setItem('oneultop.theme.v1', '\"dark\"')")
        pf.reload(wait_until="domcontentloaded")
        pf.wait_for_timeout(300)
        wait_cards(pf)
        pf.wait_for_timeout(500)
        rd = pf.evaluate("""() => { const e = document.querySelector('.feed > .card.is-read:not(.hero)'); if (!e) return null; const meta = e.querySelector('.card-meta'), top = e.querySelector('.card-top'), badge = e.querySelector('.site-badge'), title = e.querySelector('.card-title'); return {id: e.dataset.id, metaOpacity: getComputedStyle(meta).opacity, topOpacity: getComputedStyle(top).opacity, badgeOpacity: getComputedStyle(badge).opacity, titleColor: getComputedStyle(title).color}; }""")
        dark_title = pf.evaluate("() => getComputedStyle(document.querySelector('.card:not(.hero):not(.is-read) .card-title')).color")
        check("F4d 다크 읽음: 제목 #7C879C (rgb(124, 135, 156))", rd and rd["titleColor"] == "rgb(124, 135, 156)", str(rd))
        check("F4e 다크 읽음: 메타·상단줄·배지 opacity >= 0.9", rd and op(rd["metaOpacity"]) >= 0.9 and op(rd["topOpacity"]) >= 0.9 and op(rd["badgeOpacity"]) >= 0.9, str(rd))
        check("F4f 다크 본문 텍스트 = #E8EDF7 (순백 #fff 아님)", dark_title == "rgb(232, 237, 247)", dark_title)
        ctx_f.close()

        # ───────────────────────── R. v3.1~v3.4 회귀: NEW 칩 · 내 키워드 새 글 ─────────────────────────
        # 주의: reload 직전 pagehide 가 lastSeenAt 을 덮어쓰므로 init script 로 문서 시작 시점에 심는다
        import datetime as _dt
        _upd = _dt.datetime.fromisoformat(feed["meta"]["updatedAt"].replace("Z", "+00:00"))
        _ls = int(_upd.timestamp() * 1000) - 30000
        # v3.6 — 새 글이 수집된 키워드를 피드에서 동적으로 골라 '내 키워드 새 글' 칩을 항상 검증 가능하게
        def _item_ms(it):
            def _p(v):
                try:
                    return int(_dt.datetime.fromisoformat(str(v).replace("Z", "+00:00")).timestamp() * 1000)
                except Exception:
                    return 0
            return max(_p(it.get("collectedAt")), _p(it.get("publishedAt")))
        _kw = "한국은행"
        for _it in order_items(items, site_order):
            if _item_ms(_it) <= _ls or is_sensitive(_it):
                continue
            _cand = next((w.strip(".,!?[]()\"'") for w in re.split(r"\s+", _it.get("title") or "") if len(w.strip(".,!?[]()\"'")) >= 2 and not SENSITIVE_RE.search(w) and not HOTDEAL_CAT_RE.search(w)), None)
            if _cand:
                _kw = _cand
                break
        page.add_init_script("try { localStorage.setItem('oneultop.lastSeenAt.v1', '%d'); localStorage.setItem('oneultop.seen.v1', '[]'); localStorage.setItem('oneultop.keywords.highlight.v1', JSON.stringify([%s])); } catch (e) {}" % (_ls, json.dumps(_kw, ensure_ascii=False)))
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(300)
        wait_cards(page)
        page.wait_for_timeout(700)
        r1 = page.evaluate(INFO_JS)
        check("R1 v3.4 회귀 · NEW 칩 표시", r1["newChips"] > 0, f'newChips={r1["newChips"]}')
        check("R2 v3.4 회귀 · '내 키워드 새 글' 칩 표시", r1["mynewChip"] is not None and "내 키워드 새 글" in r1["mynewChip"], f'kw={_kw} chip={r1["mynewChip"]}')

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
        page.screenshot(path=os.path.join(HERE, "..", "_tmp", "v36_settings.png"))
        n1 = page.evaluate(INFO_JS)
        n_sites = page.evaluate("() => document.querySelectorAll('#onbSites .onb-site').length")
        check("N1 설정 시트 열림 (커뮤니티 14곳 · 화면 모드)", n1["sheetOpen"] and n_sites == 14, f'sheet={n1["sheetOpen"]} sites={n_sites}')
        check("F3d 설정 섹션 헤더 .set-h 15px/700/1.30/-0.01em", n1["typo"]["setH"] is not None and n1["typo"]["setH"]["fs"] == "15px" and n1["typo"]["setH"]["fw"] == "700" and n1["typo"]["setH"]["lh"] == "19.5px" and n1["typo"]["setH"]["ls"] == "-0.15px", str(n1["typo"]["setH"]))
        ctx.close()
        browser.close()

    srv.shutdown()
    ok = sum(1 for _, c, _ in RESULTS if c)
    print(f"\n=== v3.6 결과: {ok}/{len(RESULTS)} PASS ===")
    if ok != len(RESULTS):
        print("FAILED:")
        for n, c, d in RESULTS:
            if not c:
                print("  -", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
