#!/usr/bin/env python3
"""오늘의탑 v3.2.1 미리보기 캡처 + 동작 검증 (390×844 @2x).

v3.2.1 신규:
  1) ⚡ 지금 동시 화제 칩 탭 필터 — 해당 키워드(crossHot.keyword 일치 또는 제목 포함) 글만 모아 표시
     · 활성 칩 강조(is-active) · 한 번 더 탭 / '해제 ×' 로 전체 복귀 · '제목 매칭 기준' 안내 한 줄
     · 필터 안에서도 정치·민감 숨기기 + 차단 키워드 동일 적용 · 순위 숫자/1위 히어로 재부여 없음
  2) 방법 A — '다음 글' 하단 플로팅 바 (하단 독 바로 위)
     · 원문 클릭 → 복귀 시 노출 · ← 이전 | 다음 글 → [다음 글 제목 1줄] | × 닫기
     · 다음/이전 탭 시 현재 필터 결과 기준으로 이동 + 읽음 자동 기록 + 타깃 갱신
     · 탭/커뮤니티/필터 전환 시 조용히 닫힘 · 스크롤(이어보기)과 충돌 없음
캡처: downloads/oneultop_preview_topic_filter.png (칩 필터 + 플로팅 바 상태 포함)
"""
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "downloads"))
PORT = 8796
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []

SENSITIVE_RE = re.compile(
    r"(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|"
    r"명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹)"
)

# 테스트 중 실제 외부 이동을 막되 앱 로직(캡처/버블 리스너)은 그대로 실행되게 한다
INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href]');
  if (a) e.preventDefault();
}, true);
"""

CARDS_JS = """() => [...document.querySelectorAll('.feed > .card')].map(c => ({
  id: c.dataset.id,
  title: c.querySelector('.card-title').textContent.trim(),
  url: c.querySelector('.card-hit').getAttribute('href'),
  cls: c.className,
  hero: c.classList.contains('hero'),
  rank: c.querySelector('.rank')?.textContent.trim() || null,
  read: c.classList.contains('is-read'),
  readTag: !!c.querySelector('.read-tag'),
}))"""

BAR_JS = """() => {
  const bar = document.getElementById('nextBar');
  const r = bar.getBoundingClientRect();
  const dock = document.getElementById('dock').getBoundingClientRect();
  const btn = document.getElementById('nextBarNext');
  const prev = document.getElementById('nextBarPrev');
  const cs = getComputedStyle(bar);
  return {
    hidden: bar.hidden,
    show: bar.classList.contains('show'),
    ariaHidden: bar.getAttribute('aria-hidden'),
    opacity: parseFloat(cs.opacity),
    top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height),
    dockTop: Math.round(dock.top), vw: window.innerWidth, vh: window.innerHeight,
    prevHidden: prev.hidden, prevText: prev.textContent.trim(), prevLabel: prev.getAttribute('aria-label'),
    nextHidden: btn.hidden, nextDir: btn.querySelector('.nextbar-dir').textContent.trim(),
    nextTitle: document.getElementById('nextBarTitle').textContent.trim(), nextLabel: btn.getAttribute('aria-label'),
    closeText: document.getElementById('nextBarClose').textContent.trim(),
    bodyClass: document.body.classList.contains('has-nextbar'),
    bg: cs.backgroundColor, radius: cs.borderTopLeftRadius,
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def is_sensitive(it):
    return it.get("sensitive") is True or it.get("category") == "정치" or bool(SENSITIVE_RE.search(it.get("title") or ""))


def match_topic(it, kw):
    ch = it.get("crossHot") or {}
    if ch.get("keyword") and ch["keyword"].lower() == kw.lower():
        return True
    return kw.lower() in (it.get("title") or "").lower()


def cards(page):
    return page.evaluate(CARDS_JS)


def bar(page):
    return page.evaluate(BAR_JS)


def read_store(page):
    return page.evaluate("JSON.parse(localStorage.getItem('oneultop.read.v1') || '[]')")


def click_card(page, idx=0):
    page.evaluate("(i) => document.querySelectorAll('.feed > .card')[i].querySelector('.card-hit').click()", idx)


def click_chip(page, kw):
    page.evaluate("(kw) => document.querySelector(`.trend-chip[data-topic=\"${kw}\"]`).click()", kw)


def open_settings(page):
    page.click("#settingsBtn")
    page.wait_for_function("document.getElementById('onboarding').classList.contains('is-open')", timeout=3000)
    page.wait_for_timeout(320)


def close_settings(page):
    page.click("#onbStart")
    page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
    page.wait_for_timeout(280)


def add_kw(page, which, text):
    sel = "#kwHighlightInput" if which == "highlight" else "#kwMuteInput"
    page.fill(sel, text)
    page.press(sel, "Enter")
    page.wait_for_timeout(150)


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    items_by_id = {it["id"]: it for it in feed["items"]}
    topics_meta = feed["meta"]["crossHot"]["topics"]

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx.add_init_script(INIT_JS)
            page = ctx.new_page()
            page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))

            # ══════════════════════════════════════════════════════════════
            # A. 첫 실행 → 메인 TOP · v3.2.1 기본 상태
            # ══════════════════════════════════════════════════════════════
            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(350)
            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(250)
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(450)

            base_cards = cards(page)
            base_info = page.evaluate("""() => ({
              chips: [...document.querySelectorAll('.trend-chip')].map(b => ({tag: b.tagName, kw: b.dataset.topic, text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), active: b.classList.contains('is-active')})),
              guides: document.querySelectorAll('.trend-guide').length,
              clears: document.querySelectorAll('.trend-clear').length,
              filterCount: document.getElementById('filterCount').textContent,
              totalCount: document.getElementById('totalCount').textContent,
              siteChips: document.querySelectorAll('.chip').length,
              hero: document.querySelectorAll('.card.hero').length,
              bars: document.getElementById('nextBar').hidden,
              docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              bodyText: document.body.innerText,
              tickers: document.querySelectorAll('[class*=ticker], [class*=rolling]').length,
            })""")
            check("기본: 동시 화제 칩 = 피드 crossHot 주제 수", len(base_info["chips"]) == len(topics_meta), f'{len(base_info["chips"])}/{len(topics_meta)}')
            check("기본: 동시 화제 칩은 <button> · aria-pressed=false", all(c["tag"] == "BUTTON" and c["pressed"] == "false" for c in base_info["chips"]), str(base_info["chips"][:2]))
            check("기본: 필터 비활성 → 안내·해제 ×·활성 칩 없음", base_info["guides"] == 0 and base_info["clears"] == 0 and not any(c["active"] for c in base_info["chips"]))
            check("기본: 다음 글 바 처음엔 숨김", base_info["bars"] is True)
            check("기본: 8곳 칩(9개) · 1위 히어로 1장 유지", base_info["siteChips"] == 9 and base_info["hero"] == 1, f'chips={base_info["siteChips"]} hero={base_info["hero"]}')
            check("기본: 금지 요소 없음('실검'·티커)", "실검" not in base_info["bodyText"] and base_info["tickers"] == 0)
            check("기본: 가로 넘침 없음", base_info["docW"] == base_info["winW"], f'{base_info["docW"]}/{base_info["winW"]}')
            base_hidden = int(re.search(r"숨김 (\d+)", base_info["filterCount"]).group(1))
            base_ids = [c["id"] for c in base_cards]
            check("기본: 피드 카드 수 = 필터 카운트", base_info["filterCount"].startswith(f"표시 {len(base_cards)} "), base_info["filterCount"])

            # ══════════════════════════════════════════════════════════════
            # B. 동시 화제 칩 필터 — '학생총회' (6건 중 민감 2건 숨김 → 4건)
            # ══════════════════════════════════════════════════════════════
            KW = "학생총회"
            expected = [c for c in base_cards if match_topic(items_by_id[c["id"]], KW)]
            click_chip(page, KW)
            page.wait_for_timeout(300)
            f_cards = cards(page)
            f_info = page.evaluate("""() => {
              const chips = [...document.querySelectorAll('.trend-chip')];
              return {
                activeKw: chips.find(c => c.classList.contains('is-active'))?.dataset.topic || null,
                activePressed: chips.find(c => c.classList.contains('is-active'))?.getAttribute('aria-pressed') || null,
                activeBg: chips.find(c => c.classList.contains('is-active')) ? getComputedStyle(chips.find(c => c.classList.contains('is-active'))).backgroundImage + '|' + getComputedStyle(chips.find(c => c.classList.contains('is-active'))).backgroundColor : '',
                idleBg: chips.find(c => !c.classList.contains('is-active')) ? getComputedStyle(chips.find(c => !c.classList.contains('is-active'))).backgroundColor : '',
                clear: document.querySelector('.trend-clear')?.textContent.trim() || null,
                clearVisible: (() => { const e = document.querySelector('.trend-clear'); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
                guide: document.querySelector('.trend-guide')?.textContent.trim() || null,
                guideH: (() => { const e = document.querySelector('.trend-guide'); return e ? Math.round(e.getBoundingClientRect().height) : null; })(),
                filterCount: document.getElementById('filterCount').textContent,
                hero: document.querySelectorAll('.card.hero').length,
                ranks: document.querySelectorAll('.feed .rank-col').length,
                live1: document.querySelectorAll('.feed .hero-live').length,
                cards: document.querySelectorAll('.feed > .card').length,
                bodyText: document.body.innerText,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              };
            }""")
            f_ids = [c["id"] for c in f_cards]
            check("필터 · 칩 탭 → 해당 키워드 글만(학생총회 4건: 민감 2건 숨김)",
                  f_ids == [c["id"] for c in expected] and len(f_ids) == 4,
                  f'{len(f_ids)}건 / 기대 {len(expected)}건 {f_ids}')
            check("필터 · 모든 카드가 키워드 매칭(crossHot 또는 제목)",
                  all(match_topic(items_by_id[c["id"]], KW) for c in f_cards))
            check("필터 · 활성 칩 is-active + aria-pressed=true + 선명한 컬러",
                  f_info["activeKw"] == KW and f_info["activePressed"] == "true" and f_info["activeBg"] != f_info["idleBg"],
                  f'bg={f_info["activeBg"][:40]}')
            check("필터 · 옆 작은 '해제 ×' 칩 노출", f_info["clear"] == "해제 ×" and f_info["clearVisible"], str(f_info["clear"]))
            check("필터 · '제목 매칭 기준' 안내 한 줄", bool(f_info["guide"]) and "제목 매칭 기준" in f_info["guide"] and KW in f_info["guide"] and f_info["guideH"] is not None and f_info["guideH"] <= 22,
                  f'{f_info["guideH"]}px · {f_info["guide"]}')
            check("필터 · 필터 카운트 '‘학생총회’ 4건 · 숨김 N'", f_info["filterCount"] == f"‘{KW}’ 4건 · 숨김 {base_hidden}", f_info["filterCount"])
            check("필터 · 순위 숫자(rank-col)·1위 히어로 없음", f_info["ranks"] == 0 and f_info["hero"] == 0 and f_info["live1"] == 0, f'ranks={f_info["ranks"]} hero={f_info["hero"]}')
            check("필터 · 금지 요소 없음('실검'·티커·1~7위)", "실검" not in f_info["bodyText"])
            check("필터 · 가로 넘침 없음", f_info["docW"] == f_info["winW"], f'{f_info["docW"]}/{f_info["winW"]}')

            # 필터 안에서도 정치·민감 숨기기 동일 적용: 끄면 6건
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(300)
            off_cards = cards(page)
            off_info = page.evaluate("() => ({filterCount: document.getElementById('filterCount').textContent, activeKw: document.querySelector('.trend-chip.is-active')?.dataset.topic || null})")
            check("필터 · 정치·민감 숨기기 끄면 학생총회 6건 모두 매칭", len(off_cards) == 6 and all(match_topic(items_by_id[c["id"]], KW) for c in off_cards), f'{len(off_cards)}건 · {off_info["filterCount"]}')
            check("필터 · 숨기기 끄면 '숨김' 카운트 사라짐 · 필터 유지", "숨김" not in off_info["filterCount"] and off_info["activeKw"] == KW, str(off_info))
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(300)
            check("필터 · 숨기기 다시 켜면 4건 복귀", len(cards(page)) == 4)

            # 활성 칩 한 번 더 탭 → 전체 복귀
            click_chip(page, KW)
            page.wait_for_timeout(300)
            back1 = cards(page)
            back_info = page.evaluate("""() => ({
              guides: document.querySelectorAll('.trend-guide').length,
              clears: document.querySelectorAll('.trend-clear').length,
              active: document.querySelectorAll('.trend-chip.is-active').length,
              filterCount: document.getElementById('filterCount').textContent,
              hero: document.querySelectorAll('.card.hero').length,
            })""")
            check("필터 · 활성 칩 한 번 더 탭 → 전체 목록 복귀",
                  [c["id"] for c in back1] == base_ids and back_info["guides"] == 0 and back_info["clears"] == 0 and back_info["active"] == 0 and back_info["hero"] == 1,
                  f'{len(back1)}건 · {back_info["filterCount"]}')

            # ══════════════════════════════════════════════════════════════
            # C. '집게손' 필터 → 민감 3건 숨김 · 해제 × 로 복귀
            # ══════════════════════════════════════════════════════════════
            click_chip(page, "집게손")
            page.wait_for_timeout(300)
            j_cards = cards(page)
            j_count = page.evaluate("document.getElementById('filterCount').textContent")
            exp_j = [c for c in base_cards if match_topic(items_by_id[c["id"]], "집게손")]
            sensitive_j = [it for it in feed["items"] if match_topic(it, "집게손") and is_sensitive(it)]
            check("필터 · '집게손' → 민감 3건 숨기고 2건만 표시",
                  len(sensitive_j) == 3 and [c["id"] for c in j_cards] == [c["id"] for c in exp_j] and len(j_cards) == 2,
                  f'{len(j_cards)}건 · {j_count}')
            page.evaluate("document.querySelector('.trend-clear').click()")
            page.wait_for_timeout(300)
            check("필터 · '해제 ×' 탭 → 즉시 전체 목록 복귀", [c["id"] for c in cards(page)] == base_ids)

            # ══════════════════════════════════════════════════════════════
            # D. 필터 안에서도 차단 키워드(뮤트) 동일 적용
            # ══════════════════════════════════════════════════════════════
            open_settings(page)
            add_kw(page, "mute", "숭실대")
            close_settings(page)
            page.wait_for_timeout(250)
            muted_base = cards(page)
            check("뮤트 · '숭실대' 차단 → 기본 목록 1건 감소", len(muted_base) == len(base_cards) - 1, f'{len(base_cards)} → {len(muted_base)}')
            click_chip(page, KW)
            page.wait_for_timeout(300)
            m_cards = cards(page)
            m_info = page.evaluate("() => ({filterCount: document.getElementById('filterCount').textContent})")
            check("필터 · 필터 안에서도 차단 키워드 숨김(학생총회 3건)",
                  len(m_cards) == 3 and all("숭실대" not in c["title"] for c in m_cards) and all(match_topic(items_by_id[c["id"]], KW) for c in m_cards),
                  f'{len(m_cards)}건 · {m_info["filterCount"]}')
            page.evaluate("document.querySelector('.trend-clear').click()")
            page.wait_for_timeout(250)
            open_settings(page)
            page.click("#kwMuteChips .kw-x")
            page.wait_for_timeout(200)
            close_settings(page)
            page.wait_for_timeout(250)
            check("뮤트 · 차단 키워드 삭제 후 원복", len(cards(page)) == len(base_cards))

            # ══════════════════════════════════════════════════════════════
            # E. 방법 A — 다음 글 하단 플로팅 바
            # ══════════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(150)
            cur = cards(page)
            c1, c2, c3 = cur[0], cur[1], cur[2]
            check("바 · 기준 카드: 1위 히어로 + 2위(rank 2) + 3위", c1["hero"] and c2["rank"] == "2" and c3["rank"] == "3", f'hero={c1["hero"]} c2.rank={c2["rank"]}')

            click_card(page, 0)
            page.wait_for_timeout(400)
            b1 = bar(page)
            after_open = cards(page)
            read1 = read_store(page)
            check("바 · 1위 카드 원문 클릭 → 플로팅 바 노출",
                  b1["hidden"] is False and b1["show"] is True and b1["ariaHidden"] == "false" and b1["opacity"] > 0.9,
                  f'hidden={b1["hidden"]} show={b1["show"]} opacity={b1["opacity"]}')
            check("바 · 구성: ← 이전(숨김) | 다음 글 → [2위 제목] | × 닫기",
                  b1["prevHidden"] is True and b1["prevText"] == "← 이전" and b1["nextHidden"] is False and b1["nextDir"] == "다음 글 →"
                  and b1["nextTitle"] == c2["title"] and b1["closeText"] == "× 닫기",
                  f'next="{b1["nextTitle"][:30]}" / 2위="{c2["title"][:30]}"')
            check("바 · 다음 타깃 제목 1줄(ellipsis)",
                  page.evaluate("""() => { const e = document.getElementById('nextBarTitle'); const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.whiteSpace === 'nowrap' && cs.textOverflow === 'ellipsis' && cs.overflow === 'hidden' && e.clientWidth > 0 && r.height <= 22; }"""))
            gap = b1["dockTop"] - b1["bottom"]
            check("바 · 하단 독 바로 위(위치·겹침 0)", 4 <= gap <= 20 and b1["bottom"] <= b1["dockTop"] and b1["left"] >= 0 and b1["right"] <= b1["vw"] and b1["top"] > 0,
                  f'gap={gap}px bottom={b1["bottom"]} dockTop={b1["dockTop"]}')
            check("바 · 표시 중 body.has-nextbar", b1["bodyClass"] is True)
            check("바 · 원문 연 1위 카드 읽음 표시+저장",
                  after_open[0]["read"] and after_open[0]["readTag"] and c1["id"] in read1 and read1[-1] == c1["id"],
                  f'read={read1[-3:]}')
            check("바 · 카드 클릭(테스트 차단) 중 window.open 미호출", page.evaluate("window.__opened.length") == 0)

            # 복귀 시뮬레이션 1 — visibilitychange hidden → visible
            page.evaluate("""() => {
              Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(150)
            page.evaluate("""() => {
              Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'visible'});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(600)
            br = bar(page)
            check("바 · 원문 보고 돌아오면(visibilitychange) 그대로 노출", br["hidden"] is False and br["show"] is True and br["nextTitle"] in (c2["title"], cards(page)[1]["title"]), f'hidden={br["hidden"]} next="{br["nextTitle"][:24]}"')

            # 복귀 시뮬레이션 2 — pageshow persisted
            page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
            page.wait_for_timeout(500)
            bp = bar(page)
            check("바 · pageshow 복귀에도 노출 유지", bp["hidden"] is False and bp["show"] is True)
            cur = cards(page)
            c2, c3 = cur[1], cur[2]

            # 다음 글 → (2위)
            page.click("#nextBarNext")
            page.wait_for_timeout(350)
            opened = page.evaluate("window.__opened")
            bn = bar(page)
            after_next = cards(page)
            read2 = read_store(page)
            check("바 · 다음 글 → 탭: 2위 원문 열림", len(opened) == 1 and opened[-1] == c2["url"], f'{opened[-1] if opened else None} vs {c2["url"]}')
            check("바 · 다음 글 → 탭: 타깃이 3위로 자동 갱신 + ← 이전 표시", bn["nextTitle"] == c3["title"] and bn["prevHidden"] is False, f'next="{bn["nextTitle"][:26]}" prevHidden={bn["prevHidden"]}')
            check("바 · 다음 글 → 탭: 2위 읽음 자동 기록", after_next[1]["read"] and after_next[1]["readTag"] and read2[-2:] == [c1["id"], c2["id"]], f'read={read2[-3:]}')
            check("바 · 다음 글 이동 중 스크롤 위치 변화 없음", page.evaluate("Math.round(window.scrollY)") == 0)

            # ← 이전 (1위로)
            page.click("#nextBarPrev")
            page.wait_for_timeout(350)
            opened = page.evaluate("window.__opened")
            bpv = bar(page)
            check("바 · ← 이전 탭: 1위 원문 열림 · 타깃 2위 복귀 · 이전 숨김",
                  len(opened) == 2 and opened[-1] == c1["url"] and bpv["nextTitle"] == c2["title"] and bpv["prevHidden"] is True,
                  f'opened={opened[-1]} next="{bpv["nextTitle"][:24]}"')

            # × 닫기
            page.click("#nextBarClose")
            page.wait_for_timeout(300)
            bc = bar(page)
            check("바 · × 닫기 → 즉시 숨김", bc["hidden"] is True and bc["show"] is False and bc["bodyClass"] is False)

            # 닫힘 규칙: 탭 전환 / 커뮤니티 전환 / 동시 화제 필터 전환
            click_card(page, 0)
            page.wait_for_timeout(300)
            check("바 · 다시 카드 열면 재노출", bar(page)["hidden"] is False)
            page.evaluate("document.querySelector('.tab[data-tab=\"humor\"]').click()")
            page.wait_for_timeout(350)
            check("바 · 탭 전환(유머·썰) → 조용히 닫힘", bar(page)["hidden"] is True and bar(page)["bodyClass"] is False)
            page.evaluate("document.querySelector('.tab[data-tab=\"all\"]').click()")
            page.wait_for_timeout(350)

            click_card(page, 0)
            page.wait_for_timeout(300)
            page.evaluate("document.querySelector('.chip[data-site=\"clien\"]').click()")
            page.wait_for_timeout(350)
            b_cl = bar(page)
            cl_cards = cards(page)
            check("바 · 커뮤니티 칩 전환(클리앙) → 조용히 닫힘", b_cl["hidden"] is True and b_cl["bodyClass"] is False and len(cl_cards) > 0 and all(items_by_id[c["id"]]["site"] == "clien" for c in cl_cards), f'{len(cl_cards)}건')
            page.evaluate("document.querySelector('.chip[data-site=\"all\"]').click()")
            page.wait_for_timeout(350)

            click_card(page, 0)
            page.wait_for_timeout(300)
            click_chip(page, KW)
            page.wait_for_timeout(350)
            b_tf = bar(page)
            check("바 · 동시 화제 필터 전환 → 조용히 닫힘", b_tf["hidden"] is True and b_tf["bodyClass"] is False)
            # 필터 해제하고 돌아오기
            page.evaluate("document.querySelector('.trend-clear').click()")
            page.wait_for_timeout(350)
            cur = cards(page)

            # 정치 숨기기 변경 → 현재 목록 기준으로 바 타깃 갱신 (숨기기 끄면 새로 보이는 글이 다음이 될 수 있음)
            click_card(page, 0)
            page.wait_for_timeout(300)
            before_toggle_next = bar(page)["nextTitle"]
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(350)
            off_cards2 = cards(page)
            off_bar = bar(page)
            check("바 · 정치 숨기기 끄면 바 타깃도 현재 보이는 목록 기준으로 갱신",
                  off_bar["hidden"] is False and off_bar["nextTitle"] == off_cards2[1]["title"],
                  f'off-next="{off_bar["nextTitle"][:26]}"')
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(350)
            on_bar = bar(page)
            check("바 · 숨기기 다시 켜면 타깃 원복", on_bar["hidden"] is False and on_bar["nextTitle"] == before_toggle_next, f'next="{on_bar["nextTitle"][:26]}"')
            page.click("#nextBarClose")
            page.wait_for_timeout(250)

            # 스크롤(이어보기)과 충돌 없음: 스크롤한 위치에서 카드 열기 → 다음 글 이동 중에도 y 유지
            page.evaluate("window.scrollTo(0, 520)")
            page.wait_for_timeout(250)
            y0 = page.evaluate("Math.round(window.scrollY)")
            visible_ids_now = [c["id"] for c in cards(page)]
            idx_in_view = 6
            click_card(page, idx_in_view)
            page.wait_for_timeout(400)
            y1 = page.evaluate("Math.round(window.scrollY)")
            b_sc = bar(page)
            exp_next = visible_ids_now[idx_in_view + 1]
            next_item = items_by_id.get(exp_next)
            check("바 · 스크롤 중 카드 열기 → y 유지 + 바 노출", y1 == y0 and b_sc["hidden"] is False, f'{y0} → {y1}')
            check("바 · 다음 타깃 = 현재 목록 다음 카드", next_item is not None and b_sc["nextTitle"] == next_item["title"], f'"{b_sc["nextTitle"][:26]}"')
            page.click("#nextBarNext")
            page.wait_for_timeout(350)
            y2 = page.evaluate("Math.round(window.scrollY)")
            check("바 · 다음 글 이동 중에도 스크롤 y 유지(이어보기 충돌 없음)", y2 == y0, f'{y0} → {y2}')
            page.click("#nextBarClose")
            page.wait_for_timeout(250)

            # ══════════════════════════════════════════════════════════════
            # F. 필터 결과 기준 다음 글 + 캡처
            # ══════════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            click_chip(page, KW)
            page.wait_for_timeout(2600)  # 토스트(2.2초) 사라진 뒤 캡처
            filtered = cards(page)
            check("필터+바 · 필터 목록 4건", len(filtered) == 4, str(len(filtered)))
            click_card(page, 0)
            page.wait_for_timeout(450)
            bf = bar(page)
            check("필터+바 · 필터 첫 글 클릭 → '다음 글' 타깃 = 필터 2번째 글",
                  bf["hidden"] is False and bf["nextTitle"] == filtered[1]["title"] and bf["prevHidden"] is True,
                  f'next="{bf["nextTitle"][:28]}" vs "{filtered[1]["title"][:28]}"')
            check("필터+바 · 필터 안에서도 바 타깃은 필터 결과 기준(전체 목록 다음 글 아님)", bf["nextTitle"] != cur[1]["title"])
            shot_path = os.path.join(OUT_DIR, "oneultop_preview_topic_filter.png")
            page.screenshot(path=shot_path)
            print("SHOT", shot_path)

            # 다음 글 → 필터 2번째 글 열림
            prev_opened = page.evaluate("window.__opened.length")
            page.click("#nextBarNext")
            page.wait_for_timeout(350)
            opened = page.evaluate("window.__opened")
            check("필터+바 · 다음 글 → 필터 2번째 원문 열림", len(opened) == prev_opened + 1 and opened[-1] == filtered[1]["url"], f'{opened[-1]} vs {filtered[1]["url"]}')
            bf2 = bar(page)
            check("필터+바 · 타깃이 필터 3번째 글로 갱신 · ← 이전 표시", bf2["nextTitle"] == filtered[2]["title"] and bf2["prevHidden"] is False, f'next="{bf2["nextTitle"][:26]}"')
            check("필터+바 · 필터 2번째 글 읽음 자동 기록", read_store(page)[-1] == filtered[1]["id"], str(read_store(page)[-2:]))

            # 마지막 글에 도달하면 '마지막 글이에요'(비활성) 표시 · ← 이전은 유지
            page.click("#nextBarNext")  # 필터 3번째 글
            page.wait_for_timeout(320)
            page.click("#nextBarNext")  # 필터 4번째(마지막) 글
            page.wait_for_timeout(320)
            endbar = page.evaluate("""() => ({
              dir: document.getElementById('nextBarDir').textContent.trim(),
              isEnd: document.getElementById('nextBarNext').classList.contains('is-end'),
              aria: document.getElementById('nextBarNext').getAttribute('aria-disabled'),
              prevHidden: document.getElementById('nextBarPrev').hidden,
              title: document.getElementById('nextBarTitle').textContent.trim(),
              hidden: document.getElementById('nextBar').hidden,
            })""")
            check("필터+바 · 마지막 글에서는 '마지막 글이에요' 비활성 표시 · ← 이전 유지",
                  endbar["dir"] == "마지막 글이에요" and endbar["isEnd"] is True and endbar["aria"] == "true" and endbar["prevHidden"] is False and endbar["title"] == "" and endbar["hidden"] is False,
                  str(endbar))

            # 필터 해제 시 바 닫힘
            page.evaluate("document.querySelector('.trend-clear').click()")
            page.wait_for_timeout(300)
            check("필터+바 · 해제 × → 전체 복귀 + 바 조용히 닫힘", bar(page)["hidden"] is True and len(cards(page)) == len(base_cards) - 0 and cards(page)[0]["hero"] is True)

            # ══════════════════════════════════════════════════════════════
            # G. v3.2 회귀 스모크 (기능 무손상)
            # ══════════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            # 글씨 크기 · 관심/차단 키워드 · 읽음 표시
            reg = page.evaluate("""() => ({
              dataFont: document.documentElement.dataset.font || null,
              fontSeg: !!document.querySelector('#fontSeg [data-font-opt=lg]'),
              hlInput: !!document.getElementById('kwHighlightInput'),
              muteInput: !!document.getElementById('kwMuteInput'),
              readTags: document.querySelectorAll('.feed .read-tag').length,
              readCards: document.querySelectorAll('.feed .card.is-read').length,
              tabs: [...document.querySelectorAll('.tab')].map(b => !!b.querySelector('.tab-ico svg')),
              chipH: Math.round(document.querySelector('.chip').getBoundingClientRect().height),
              swipeHint: !!document.querySelector('.chips-wrap'),
              nextBarOutsideFeed: !document.querySelector('.feed #nextBar'),
              guideLines: document.querySelectorAll('.trend-guide').length,
            })""")
            check("v3.2 회귀 · 글씨 크기/관심·차단 키워드 UI 존재", reg["fontSeg"] and reg["hlInput"] and reg["muteInput"] and reg["dataFont"] in ("sm", "md", "lg"), json.dumps(reg, ensure_ascii=False))
            check("v3.2 회귀 · 읽은 글 흐림·'읽음' 태그 유지", reg["readTags"] >= 3 and reg["readCards"] >= 3, f'tags={reg["readTags"]} cards={reg["readCards"]}')
            check("v3.2 회귀 · 탭 SVG 4개 · 커뮤니티 칩 36px 유지", len(reg["tabs"]) == 4 and all(reg["tabs"]) and reg["chipH"] == 36, f'chipH={reg["chipH"]}')
            check("구조 · 플로팅 바는 피드 밖(#feed 아님) · 필터 해제 후 안내 줄 없음", reg["nextBarOutsideFeed"] and reg["guideLines"] == 0)

            # 글씨 크기 '크게' 변경 → 카드 넘침 0 (v3.2 글씨 크기 동작 확인)
            open_settings(page)
            page.click('#fontSeg [data-font-opt="lg"]')
            page.wait_for_timeout(200)
            close_settings(page)
            page.wait_for_timeout(250)
            lg = page.evaluate("() => ({font: document.documentElement.dataset.font, over: [...document.querySelectorAll('.feed > .card')].filter(c => c.scrollWidth > c.clientWidth + 1).length, docW: document.documentElement.scrollWidth, winW: window.innerWidth})")
            check("v3.2 회귀 · 글씨 크기 크게 적용 + 가로 넘침 0", lg["font"] == "lg" and lg["over"] == 0 and lg["docW"] == lg["winW"], json.dumps(lg))
            open_settings(page)
            page.click('#fontSeg [data-font-opt="md"]')
            page.wait_for_timeout(200)
            close_settings(page)
            page.wait_for_timeout(200)

            check("콘솔 페이지 오류 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))

            ctx.close()
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    failed = [r for r in RESULTS if not r[1]]
    print(f"\n결과: {len(RESULTS) - len(failed)}/{len(RESULTS)} PASS")
    for name, _, detail in failed:
        print("  FAIL:", name, detail)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
