#!/usr/bin/env python3
"""오늘의탑 v3.4 미리보기 캡처 + 동작 검증 (390×844 @2x) + 스토어 1번 컷 소스 캡처.

v3.4 신규 검증 항목
  1) 새 글 리텐션 — localStorage.lastSeenAt(이전 열람 시각) 이후 수집/게시된 새 글에 NEW 칩
  2) 관심 키워드 + 새 글 → 상단 '내 키워드 새 글 N개' 클릭 칩(누르면 해당 글만 보기)
  3) 오래된 소스(3시간+) — 커뮤니티 칩 톤 다운 + '이전' 라벨, 카드 메타 '이전 데이터'
  4) ⚡ 지금 동시 화제 펼치기/접기 — 기본 1줄 overflow hidden + '전체 N개 ⌄' → 탭하면 wrap 펼침 + '접기 ⌃'
  5) 핫딜·저장함 탭 진입 시 커뮤니티 칩 '전체' 로 자동 리셋 (핫딜 탭 0건 버그 수정)
  6) 푸터 1줄 — '제목·원문 링크만 제공 · 출처/제외 요청: seongjooc@gmail.com'

캡처
  downloads/oneultop_preview_v34.png           (기본 화면: NEW + 내 키워드 새 글 + 접힌 동시 화제)
  downloads/oneultop_preview_v34_expanded.png  (동시 화제 펼침)
  downloads/oneultop_preview_v34_old.png       (오래된 소스 표시 — 피드 status 를 4시간 전으로 주입)
  _tmp/v34/playstore_screen*.png               (스토어 1번 컷 합성용 원본 780×1688)
"""
import copy
import datetime
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
TMP_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "v34"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8798
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []

SENSITIVE_RE = re.compile(
    r"(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|"
    r"명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹)"
)
DEAL_RE = re.compile(r"(핫딜|특가|초특가|할인|쿠폰|세일|최저가|무료\s*나눔|공짜|떴다|가격\s*오류|역대급\s*가격)", re.I)

INIT_JS = """
window.__opened = [];
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href]');
  if (a) e.preventDefault();
}, true);
"""

INFO_JS = """() => {
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return {l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom), w:Math.round(r.width), h:Math.round(r.height)}; };
  const block = document.querySelector('.trend-block');
  const chipsEl = block ? block.querySelector('.trend-chips') : null;
  const toggle = block ? block.querySelector('.trend-toggle') : null;
  const row = block ? block.querySelector('.trend-row') : null;
  const chipEls = [...document.querySelectorAll('.trend-chip')];
  const chips = chipEls.map(c => ({kw:c.dataset.topic, pressed:c.getAttribute('aria-pressed'), active:c.classList.contains('is-active'), rect:rect(c), text:c.textContent.trim()}));
  const cards = [...document.querySelectorAll('.feed > .card')];
  return {
    cards: cards.length,
    cardIds: cards.map(c => c.dataset.id),
    newCards: cards.filter(c => c.querySelector('.new-chip')).map(c => c.dataset.id),
    oldCards: cards.filter(c => c.querySelector('.old-tag')).map(c => c.dataset.id),
    oldBadges: cards.filter(c => c.querySelector('.site-badge.is-old')).length,
    hero: document.querySelectorAll('.feed .card.hero').length,
    ranks: document.querySelectorAll('.feed .rank-col').length,
    trendChips: chips,
    blockCls: block ? block.className : null,
    blockRect: rect(block),
    rowRect: rect(row),
    chipsScroll: chipsEl ? {sw: chipsEl.scrollWidth, cw: chipsEl.clientWidth, ox: getComputedStyle(chipsEl).overflowX, wrap: getComputedStyle(chipsEl).flexWrap, rect: rect(chipsEl)} : null,
    toggle: toggle ? {text: toggle.textContent.trim(), aria: toggle.getAttribute('aria-expanded'), rect: rect(toggle), display: getComputedStyle(toggle).display, chev: getComputedStyle(toggle.querySelector('.trend-chev')).transform} : null,
    chipRectsInside: (() => { if (!row) return null; const rr = row.getBoundingClientRect(); return chips.every(c => c.rect.l >= Math.round(rr.left) - 1 && c.rect.r <= Math.round(rr.right) + 1 && c.rect.b <= Math.round(rr.bottom) + 1 && c.rect.t >= Math.round(rr.top) - 1); })(),
    chipTops: [...new Set(chips.map(c => c.rect.t))].length,
    chipVisibleCount: chipEls.filter(c => { const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length,
    clear: (() => { const e = document.querySelector('.trend-clear'); return e ? e.textContent.trim() : null; })(),
    clearVisible: (() => { const e = document.querySelector('.trend-clear'); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
    guide: (() => { const e = document.querySelector('.trend-guide'); return e ? e.textContent.trim() : null; })(),
    mynewChip: (() => { const e = document.querySelector('.mynew-chip'); return e ? e.textContent.trim() : null; })(),
    mynewActive: !!document.querySelector('.mynew-chip.is-active'),
    mynewPressed: document.querySelector('.mynew-chip') ? document.querySelector('.mynew-chip').getAttribute('aria-pressed') : null,
    mynewClear: (() => { const e = document.querySelector('.mynew-clear'); return e ? e.textContent.trim() : null; })(),
    mynewGuide: (() => { const e = document.querySelector('.mynew-guide'); return e ? e.textContent.trim() : null; })(),
    filterCount: document.getElementById('filterCount').textContent,
    totalCount: document.getElementById('totalCount').textContent,
    siteChips: [...document.querySelectorAll('#siteChips .chip')].map(c => ({site:c.dataset.site, active:c.classList.contains('is-active'), pressed:c.getAttribute('aria-pressed'), old:c.classList.contains('is-old'), text:c.textContent.trim(), oldTag: c.querySelector('.chip-old') ? c.querySelector('.chip-old').textContent : null})),
    older: document.querySelectorAll('.chip.is-old').length,
    notice: (() => { const e = document.querySelector('.notice-line'); return e ? e.textContent.trim() : null; })(),
    noticeMailHref: (() => { const e = document.querySelector('.notice-mail'); return e ? e.getAttribute('href') : null; })(),
    noticeSub: (() => { const e = document.querySelector('.notice-sub'); return e ? e.textContent.trim() : null; })(),
    emptyText: (() => { const e = document.querySelector('.feed .empty strong'); return e ? e.textContent.trim() : null; })(),
    docW: document.documentElement.scrollWidth, winW: window.innerWidth,
    chipH: document.querySelector('#siteChips .chip') ? Math.round(document.querySelector('#siteChips .chip').getBoundingClientRect().height) : null,
    tabs: [...document.querySelectorAll('.tab')].map(b => !!b.querySelector('.tab-ico svg')),
    tabActive: document.querySelector('.tab.is-active') ? document.querySelector('.tab.is-active').dataset.tab : null,
    lastSeen: localStorage.getItem('oneultop.lastSeenAt.v1'),
    bars: document.getElementById('nextBar').hidden,
    barShow: document.getElementById('nextBar').classList.contains('show'),
    barDir: document.getElementById('nextBarDir').textContent.trim(),
    marked: [...document.querySelectorAll('.feed .kw-mark')].length,
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def ms(iso):
    return int(datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def is_iso(msv):
    return datetime.datetime.fromtimestamp(msv / 1000, datetime.timezone.utc).isoformat().replace("+00:00", "Z")


def is_sensitive(it):
    if it.get("sensitive") is True:
        return True
    if it.get("category") == "정치":
        return True
    return bool(SENSITIVE_RE.search(it.get("title") or ""))


def is_hotdeal(it):
    return it.get("site") == "ppomppu" or bool(DEAL_RE.search(it.get("title") or ""))


def match_topic(it, kw):
    ch = it.get("crossHot") or {}
    if ch.get("keyword") and ch["keyword"].lower() == kw.lower():
        return True
    return kw.lower() in (it.get("title") or "").lower()


def order_items(items, site_order):
    groups = {}
    for it in items:
        groups.setdefault(it["site"], []).append(it)
    for g in groups.values():
        g.sort(key=lambda x: x.get("rank") or 0)
    sites = [s for s in site_order if s in groups] + [s for s in groups if s not in site_order]
    out = []
    mx = max((len(g) for g in groups.values()), default=0)
    for i in range(mx):
        for s in sites:
            if i < len(groups[s]):
                out.append(groups[s][i])
    return out


def info(page):
    return page.evaluate(INFO_JS)


def cards(page):
    return page.evaluate("""() => [...document.querySelectorAll('.feed > .card')].map(c => ({
      id: c.dataset.id, title: c.querySelector('.card-title').textContent.trim(),
      hero: c.classList.contains('hero'),
      newChip: !!c.querySelector('.new-chip'), oldTag: !!c.querySelector('.old-tag'),
    }))""")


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


def wait_feed(page, t=450):
    page.wait_for_selector(".card")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(t)


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    feed_path = os.path.join(ROOT, "data", "feed.json")
    feed = json.load(open(feed_path, encoding="utf-8"))
    items_by_id = {it["id"]: it for it in feed["items"]}
    site_order = [s["id"] for s in feed["meta"]["sites"]]

    # 앱과 동일: 차단·숨김을 빼기 전에 라운드로빈 정렬 → 그 다음 정치·민감 글을 숨긴다
    pre_all = order_items([it for it in feed["items"] if not it.get("sample")], site_order)
    vis = [it for it in pre_all if not is_sensitive(it)]
    expected_order = vis
    expected_order_ids = [it["id"] for it in expected_order]

    # 이번 피드에서 '새 글' 로 시뮬레이션할 기준: 갤럭시북 국내 3곳 재수집분(updatedAt 과 같은 시각) 직전
    cutoff_ms = ms(feed["meta"]["updatedAt"]) - 30000
    new_visible = [it for it in expected_order if ms(it["collectedAt"]) > cutoff_ms]
    # 이번 피드의 새 글 제목에 실제로 들어 있는 관심 키워드 2개를 골라 '내 키워드 새 글' 을 검증
    kw_used = []
    for kw in ["학생총회", "제주대", "김어준", "최태성", "이화여대", "가비"]:
        if any(kw in it["title"] for it in new_visible):
            kw_used.append(kw)
        if len(kw_used) == 2:
            break
    kw_hits = [it for it in new_visible if any(k in it["title"] for k in kw_used)]
    ruli_new = [it for it in new_visible if it["site"] == "ruliweb"][:1]
    ppom_new = [it for it in new_visible if it["site"] == "ppomppu"][:2]
    flagged_new = []
    for it in kw_hits + ruli_new + ppom_new:
        if it["id"] not in flagged_new:
            flagged_new.append(it["id"])
    flagged_new = set(flagged_new)
    seen_seed = [it["id"] for it in feed["items"] if it["id"] not in flagged_new]
    print(f"시뮬레이션 새 글 {len(flagged_new)}건: {sorted(flagged_new)}")
    print(f"키워드({','.join(kw_used)}) 일치 새 글 {len(kw_hits)}건")

    # 동시 화제 칩 기대값 (숨긴 글 제외한 visible 기준)
    tm = {}
    for it in vis:
        ch = it.get("crossHot") or {}
        if not ch or ch.get("count", 0) < 2 or not ch.get("keyword"):
            continue
        e = tm.setdefault(ch["keyword"], {"count": ch["count"], "posts": 0})
        e["posts"] += 1
        e["count"] = max(e["count"], ch["count"])
    topics = sorted(tm.items(), key=lambda kv: (-kv[1]["count"], -kv[1]["posts"], kv[0]))[:12]
    expected_chip_texts = {f"{k}{v['count']}곳" for k, v in topics}
    d_kw = next((k for k, _v in topics if any(match_topic(it, k) for it in expected_order)), topics[0][0])

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx.add_init_script(INIT_JS)
            page = ctx.new_page()
            page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
            page.on("console", lambda m: PAGE_ERRORS.append("console:" + m.text) if m.type == "error" else None)

            # ══════════════════════════════════════════════════════════
            # A. 첫 방문 상태 (첫 실행 → 온보딩 → 새로고침)
            # ══════════════════════════════════════════════════════════
            page.goto(f"{base}/", wait_until="networkidle")
            wait_feed(page)
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            page.wait_for_timeout(320)
            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(250)
            page.reload(wait_until="networkidle")
            wait_feed(page)

            a = info(page)
            check("A 기본 · 카드 순서 = 라운드로빈 8곳(정치·민감 숨김)", a["cardIds"] == expected_order_ids, f'{len(a["cardIds"])}건 / 기대 {len(expected_order_ids)}건')
            check("A 기본 · 첫 방문 NEW 칩 없음 · 이전 데이터 없음", len(a["newCards"]) == 0 and len(a["oldCards"]) == 0 and a["older"] == 0,
                  f'new={len(a["newCards"])} old={len(a["oldCards"])} oldChip={a["older"]}')
            check("A v3.4 · 동시 화제 칩 7개 = visible 기준 동시 화제", {c["text"] for c in a["trendChips"]} == expected_chip_texts, f'{[c["text"] for c in a["trendChips"]]}')
            check("A v3.4 · 접힌 기본 상태: overflow hidden · 1줄 · '전체 N개' 버튼 노출",
                  "is-expanded" not in a["blockCls"] and a["chipsScroll"]["ox"] == "hidden" and a["chipsScroll"]["wrap"] == "nowrap"
                  and a["chipsScroll"]["sw"] > a["chipsScroll"]["cw"] and a["toggle"]["aria"] == "false" and a["toggle"]["text"] == f"전체 {len(topics)}개",
                  f'cls={a["blockCls"]} toggle={a["toggle"]["text"]} sw/cw={a["chipsScroll"]["sw"]}/{a["chipsScroll"]["cw"]}')
            check("A v3.4 · 접힘: 칩 영역이 버튼과 겹치지 않고 잘림을 fade 로 가림 (칩 트랙 right <= 버튼 left)",
                  a["chipsScroll"]["rect"]["r"] <= a["toggle"]["rect"]["l"] and a["toggle"]["rect"]["r"] <= a["rowRect"]["r"],
                  f'chips.r={a["chipsScroll"]["rect"]["r"]} toggle.l={a["toggle"]["rect"]["l"]}')
            check("A v3.4 · 푸터 1줄 '제목·원문 링크만 제공 · 출처/제외 요청: seongjooc@gmail.com'",
                  a["notice"] == "제목·원문 링크만 제공 · 출처/제외 요청: seongjooc@gmail.com" and a["noticeMailHref"] == "mailto:seongjooc@gmail.com",
                  f'{a["notice"]} / {a["noticeMailHref"]}')
            check("A 회귀 · 커뮤니티 칩 9개(전체+8곳) · 칩 36px · 탭 4개 SVG · 1위 히어로 1장",
                  len(a["siteChips"]) == 9 and a["chipH"] == 36 and len(a["tabs"]) == 4 and all(a["tabs"]) and a["hero"] == 1,
                  f'chips={len(a["siteChips"])} chipH={a["chipH"]} hero={a["hero"]}')
            check("A 회귀 · 가로 넘침 없음 · 카운트 표시 = 카드 수", a["docW"] == a["winW"] and a["filterCount"].startswith(f"표시 {a['cards']} "), f'{a["docW"]}/{a["winW"]} · {a["filterCount"]}')

            # ══════════════════════════════════════════════════════════
            # B. lastSeenAt(이전 열람 시각) + 이전에 본 글 id → NEW 칩
            #    (pagehide 때 markVisitNow 가 덮어쓰므로, 다음 문서 로드 직전 init 스크립트로 시드)
            # ══════════════════════════════════════════════════════════
            seed_js = (
                "(() => { try { if (!localStorage.getItem('oneultop.v34seed')) {"
                f" localStorage.setItem('oneultop.lastSeenAt.v1', '{cutoff_ms}');"
                f" localStorage.setItem('oneultop.seen.v1', JSON.stringify({json.dumps(seen_seed)}));"
                " localStorage.setItem('oneultop.v34seed', '1'); } } catch (e) {} })();"
            )
            page.add_init_script(seed_js)
            page.reload(wait_until="networkidle")
            wait_feed(page)
            b = info(page)
            expected_new_dom = [it["id"] for it in expected_order if it["id"] in flagged_new]
            check("B v3.4 · lastSeenAt 이후 새 글에만 NEW 칩", set(b["newCards"]) == flagged_new and len(b["newCards"]) == len(expected_new_dom),
                  f'NEW {len(b["newCards"])}건 / 기대 {len(expected_new_dom)}건')
            ls_now = int(json.loads(b["lastSeen"]))
            check("B v3.4 · 이번 방문 시각이 lastSeenAt 으로 저장됨", ls_now > cutoff_ms, f'lastSeen={is_iso(ls_now)} (cutoff={is_iso(cutoff_ms)})')
            hero_info = page.evaluate("() => ({id: document.querySelector('.feed > .card.hero')?.dataset.id || null, chip: !!document.querySelector('.feed > .card.hero .new-chip')})")
            check("B v3.4 · 1위 히어로 카드 NEW 칩 = 새 글 여부와 일치", hero_info["id"] is not None and hero_info["chip"] == (hero_info["id"] in flagged_new), str(hero_info))
            # 기존 v3 '새 글 N개' 필도 그대로(회귀) — 겹침을 풀고 미리보기·이후 검사를 위해 눌러서 확인 처리
            pill = page.evaluate("() => ({text: document.getElementById('newPostText').textContent.trim(), show: document.getElementById('newPostBtn').classList.contains('show')})")
            check("B 회귀 · 기존 '새 글 N개' 필 표시", pill["show"] and pill["text"] == f"새 글 {len(flagged_new)}개", str(pill))
            page.click("#newPostBtn")
            page.wait_for_timeout(350)
            b2 = info(page)
            pill2 = page.evaluate("() => document.getElementById('newPostBtn').classList.contains('show')")
            check("B v3.4 · 필 확인 처리 후에도 NEW 칩·lastSeenAt 유지", (not pill2) and set(b2["newCards"]) == flagged_new, f'new={len(b2["newCards"])} pill={pill2}')
            page.wait_for_timeout(2400)  # 토스트 사라짐 대기

            # ══════════════════════════════════════════════════════════
            # C. 관심 키워드 + 새 글 → '내 키워드 새 글 N개' 칩
            # ══════════════════════════════════════════════════════════
            open_settings(page)
            add_kw(page, "highlight", kw_used[0])
            add_kw(page, "highlight", kw_used[1])
            close_settings(page)
            page.wait_for_timeout(2400)  # '설정을 저장했어요' 토스트 사라짐 대기
            c = info(page)
            exp_kw_hits = [it for it in new_visible if it["id"] in flagged_new and any(k in it["title"] for k in kw_used)]
            mynew_txt = (c["mynewChip"] or "").replace("✦", "")
            check("C v3.4 · 관심 키워드 새 글 → 상단 '내 키워드 새 글 N개' 칩", mynew_txt == f"내 키워드 새 글 {len(exp_kw_hits)}개" and c["mynewPressed"] == "false",
                  f'{c["mynewChip"]} / 기대 {len(exp_kw_hits)}개')
            check("C v3.4 · 관심 키워드 하이라이트 유지", c["marked"] >= 1, f'marks={c["marked"]}')

            # 미리보기 1: 기본 화면(NEW + 내 키워드 새 글 + 접힌 동시 화제)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v34.png"))

            page.click(".mynew-chip")
            page.wait_for_timeout(350)
            cf = info(page)
            cf_cards = cards(page)
            check("C v3.4 · 칩 탭 → 관심 키워드 새 글만 표시", [x["id"] for x in cf_cards] == [it["id"] for it in exp_kw_hits] and cf["mynewActive"] and cf["mynewPressed"] == "true",
                  f'{len(cf_cards)}건 {[x["title"][:18] for x in cf_cards]}')
            check("C v3.4 · 필터 중 안내 · 해제 × · 카운트 · 순위/히어로 없음",
                  cf["mynewClear"] == "해제 ×" and bool(cf["mynewGuide"]) and cf["filterCount"].startswith(f"내 키워드 새 글 {len(exp_kw_hits)}건") and cf["hero"] == 0 and cf["ranks"] == 0,
                  f'{cf["filterCount"]} · {cf["mynewGuide"]}')
            page.click(".mynew-clear")
            page.wait_for_timeout(350)
            cr = info(page)
            check("C v3.4 · 해제 × → 전체 목록 복귀", cr["cardIds"] == expected_order_ids and not cr["mynewActive"] and cr["hero"] == 1, f'{len(cr["cardIds"])}건')

            # ══════════════════════════════════════════════════════════
            # D. ⚡ 지금 동시 화제 펼치기/접기
            # ══════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(150)
            collapsed_h = info(page)["blockRect"]["h"]
            page.click(".trend-toggle")
            page.wait_for_timeout(420)
            d = info(page)
            check("D v3.4 · 탭 → 펼침: is-expanded · aria-expanded=true · '접기' · 셰브론 회전",
                  "is-expanded" in d["blockCls"] and d["toggle"]["aria"] == "true" and d["toggle"]["text"] == "접기" and d["toggle"]["chev"] != "none",
                  f's{""} cls={d["blockCls"]} toggle={d["toggle"]["text"]} chev={d["toggle"]["chev"][:30]}')
            check("D v3.4 · 펼침: flex-wrap wrap · 가로 스크롤 0 · 모든 칩이 행 안에 표시",
                  d["chipsScroll"]["wrap"] == "wrap" and d["chipsScroll"]["sw"] <= d["chipsScroll"]["cw"] + 2 and d["chipRectsInside"] and d["chipVisibleCount"] == len(topics),
                  f'wrap={d["chipsScroll"]["wrap"]} sw/cw={d["chipsScroll"]["sw"]}/{d["chipsScroll"]["cw"]} inside={d["chipRectsInside"]}')
            check("D v3.4 · 펼침: 칩이 2줄 이상으로 wrap", d["chipTops"] >= 2, f'rows={d["chipTops"]}')
            check("D v3.4 · 펼침: 블록 높이 증가(아래로 열림) · 가로 넘침 없음", d["blockRect"]["h"] > collapsed_h + 6 and d["docW"] == d["winW"], f'{collapsed_h} → {d["blockRect"]["h"]}')

            # 미리보기 2: 펼친 상태 (토스트 사라진 뒤)
            page.wait_for_timeout(2200)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v34_expanded.png"))

            # 펼침 상태에서 칩 필터 → 유지 + 해제 ×
            page.evaluate(f"document.querySelector('.trend-chip[data-topic=\"{d_kw}\"]').click()")
            page.wait_for_timeout(400)
            df = info(page)
            df_cards = cards(page)
            exp_iyu = [it for it in expected_order if match_topic(it, d_kw)]
            check("D v3.4 · 펼침 상태에서 칩 탭 → 필터 켜짐 + 펼침 유지 + 해제 ×",
                  [x["id"] for x in df_cards] == [it["id"] for it in exp_iyu] and "is-expanded" in df["blockCls"] and df["clear"] == "해제 ×" and df["clearVisible"]
                  and any(c["active"] and c["kw"] == d_kw for c in df["trendChips"]) and df["toggle"]["text"] == "접기",
                  f'{len(df_cards)}건 · {df["filterCount"]} · kw={d_kw}')
            check("D v3.4 · 필터 중에도 모든 칩이 행 안에 표시(잘림 없음)", df["chipRectsInside"] and df["chipsScroll"]["sw"] <= df["chipsScroll"]["cw"] + 2)
            # 접어도 활성 키워드 칩이 맨 앞에 보인다
            page.click(".trend-toggle")
            page.wait_for_timeout(380)
            dfc = info(page)
            active_visible = any(c["active"] and c["kw"] == d_kw and c["rect"]["l"] >= dfc["chipsScroll"]["rect"]["l"] - 1 and c["rect"]["r"] <= dfc["chipsScroll"]["rect"]["r"] + 1 for c in dfc["trendChips"])
            check("D v3.4 · 접힌 1줄에서도 활성 키워드 칩이 맨 앞에 보임", "is-expanded" not in dfc["blockCls"] and active_visible, f'active={d_kw} visible={active_visible}')
            page.click(".trend-toggle")
            page.wait_for_timeout(380)
            page.click(".trend-clear")
            page.wait_for_timeout(350)
            dc = info(page)
            check("D v3.4 · 해제 × → 전체 복귀 · 펼침 유지", dc["cardIds"] == expected_order_ids and "is-expanded" in dc["blockCls"] and dc["clear"] is None)

            page.click(".trend-toggle")
            page.wait_for_timeout(400)
            dcol = info(page)
            check("D v3.4 · 다시 탭 → 접힘 복귀 ('전체 N개', overflow hidden)",
                  "is-expanded" not in dcol["blockCls"] and dcol["toggle"]["text"] == f"전체 {len(topics)}개" and dcol["chipsScroll"]["ox"] == "hidden" and dcol["chipsScroll"]["wrap"] == "nowrap",
                  f'{dcol["toggle"]["text"]} · {dcol["chipsScroll"]["ox"]}')

            # ══════════════════════════════════════════════════════════
            # E. 오래된 소스(3시간+) 톤 다운 + '이전 데이터'
            # ══════════════════════════════════════════════════════════
            now_ms = int(datetime.datetime.now(datetime.timezone.utc).timestamp() * 1000)
            old_feed = copy.deepcopy(feed)
            for sid in ("fmkorea", "ruliweb", "ppomppu"):
                st = old_feed["meta"]["status"][sid]
                st["checkedAt"] = is_iso(now_ms - 4 * 3600 * 1000)
                st["updatedAt"] = is_iso(now_ms - 4 * 3600 * 1000)
            # ruliweb 은 updatedAt 없이 checkedAt 만 (폴백 경로 확인)
            old_feed["meta"]["status"]["ruliweb"].pop("updatedAt", None)
            body = json.dumps(old_feed, ensure_ascii=False)

            def route_feed(route):
                route.fulfill(status=200, content_type="application/json", body=body)

            page.route("**/data/feed.json*", route_feed)
            page.reload(wait_until="networkidle")
            wait_feed(page)
            e = info(page)
            old_sites = {"fmkorea", "ruliweb", "ppomppu"}
            exp_old_cards = [it["id"] for it in expected_order if it["site"] in old_sites]
            check("E v3.4 · 3시간 넘은 3곳 칩만 톤 다운 + '이전' 라벨",
                  e["older"] == 3 and {c["site"] for c in e["siteChips"] if c["old"]} == old_sites and all(c["oldTag"] == "이전" for c in e["siteChips"] if c["old"]),
                  f'{[(c["text"]) for c in e["siteChips"]]}')
            check("E v3.4 · 오래된 소스 카드 메타에 '이전 데이터' · 배지 톤 다운",
                  e["oldCards"] == exp_old_cards and e["oldBadges"] == len(exp_old_cards),
                  f'oldCards={len(e["oldCards"])} / 기대 {len(exp_old_cards)} · oldBadges={e["oldBadges"]}')
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v34_old.png"))
            page.unroute("**/data/feed.json*", route_feed)
            page.reload(wait_until="networkidle")
            wait_feed(page)
            e2 = info(page)
            check("E v3.4 · 최신 피드로 돌아오면 '이전' 표시 사라짐", e2["older"] == 0 and len(e2["oldCards"]) == 0)

            # ══════════════════════════════════════════════════════════
            # F. 핫딜·저장함 탭 — 커뮤니티 칩 '전체' 로 자동 리셋 (0건 버그 수정)
            # ══════════════════════════════════════════════════════════
            page.click('#siteChips .chip[data-site="dogdrip"]')
            page.wait_for_timeout(350)
            f0 = info(page)
            check("F 준비 · 개드립 칩 선택", any(c["site"] == "dogdrip" and c["active"] for c in f0["siteChips"]) and all(items_by_id[i]["site"] == "dogdrip" for i in f0["cardIds"]),
                  f'{f0["filterCount"]}')
            page.click('.tab[data-tab="hotdeal"]')
            page.wait_for_timeout(420)
            f1 = info(page)
            exp_deal = [it for it in expected_order if is_hotdeal(it)]
            check("F v3.4 · 개드립 선택 → 핫딜 탭: 자동으로 '전체' 활성 + 표시 > 0 (뽐뿌 핫딜)",
                  f1["tabActive"] == "hotdeal" and any(c["site"] == "all" and c["active"] and c["pressed"] == "true" for c in f1["siteChips"])
                  and f1["cards"] > 0 and (f1["filterCount"] == f"표시 {len(exp_deal)}" or f1["filterCount"].startswith(f"표시 {len(exp_deal)} ")) and all(is_hotdeal(items_by_id[i]) for i in f1["cardIds"]),
                  f'{f1["filterCount"]} · chips={[c["text"] for c in f1["siteChips"]]}')
            check("F v3.4 · 핫딜 탭: 핫딜 글이 있는 커뮤니티 칩만 노출(전체+뽐뿌) · 빈 화면 아님",
                  [c["site"] for c in f1["siteChips"]] == ["all", "ppomppu"] and f1["emptyText"] is None,
                  f'{[(c["site"], c["text"]) for c in f1["siteChips"]]} · empty={f1["emptyText"]}')
            # 핫딜 안에서 커뮤니티 칩 직접 탭은 그대로 존중
            page.click('#siteChips .chip[data-site="ppomppu"]')
            page.wait_for_timeout(320)
            f2 = info(page)
            check("F v3.4 · 핫딜 안에서 뽐뿌 칩 직접 탭은 유지", any(c["site"] == "ppomppu" and c["active"] for c in f2["siteChips"]) and f2["cards"] == len(exp_deal), f'{f2["filterCount"]}')
            page.click('.tab[data-tab="all"]')
            page.wait_for_timeout(350)
            page.click('#siteChips .chip[data-site="fmkorea"]')
            page.wait_for_timeout(300)
            page.click('.tab[data-tab="saved"]')
            page.wait_for_timeout(380)
            f3 = info(page)
            check("F v3.4 · 저장함 탭 진입 시 커뮤니티 칩 '전체' 로 리셋", f3["tabActive"] == "saved" and any(c["site"] == "all" and c["active"] and c["pressed"] == "true" for c in f3["siteChips"]),
                  f'{[(c["site"], c["active"]) for c in f3["siteChips"][:3]]} · empty={f3["emptyText"]}')
            page.click('.tab[data-tab="all"]')
            page.wait_for_timeout(380)
            f4 = info(page)
            check("F 회귀 · 전체 탭 복귀 시 카드 정상", f4["tabActive"] == "all" and f4["cards"] == len(expected_order_ids) and f4["hero"] == 1, f'{f4["filterCount"]}')

            # ══════════════════════════════════════════════════════════
            # G. 회귀 — 다음 글 플로팅 바 · 동시 화제 필터 기본 동작
            # ══════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(150)
            page.evaluate("document.querySelector('.feed > .card .card-hit').click()")
            page.wait_for_timeout(450)
            g = info(page)
            check("G 회귀 · 카드 클릭 → '다음 글 →' 플로팅 바 노출", g["bars"] is False and g["barShow"] and g["barDir"] == "다음 글 →", f'hidden={g["bars"]} show={g["barShow"]} dir={g["barDir"]}')
            page.click("#nextBarClose")
            page.wait_for_timeout(250)
            check("G 회귀 · 바 닫기 동작", info(page)["bars"] is True)

            page.evaluate(f"document.querySelector('.trend-chip[data-topic=\"{d_kw}\"]').click()")
            page.wait_for_timeout(380)
            g2 = info(page)
            exp_kim = [it for it in expected_order if match_topic(it, d_kw)]
            check("G 회귀 · 동시 화제 칩 필터 · 순위/히어로 없음", g2["cardIds"] == [it["id"] for it in exp_kim] and g2["hero"] == 0 and g2["ranks"] == 0, f'{len(g2["cardIds"])}건 · kw={d_kw}')
            page.click(".trend-clear")
            page.wait_for_timeout(320)

            check("H 콘솔·페이지 오류 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
            ctx.close()

            # ══════════════════════════════════════════════════════════
            # I. 플레이스토어 1번 컷용 앱 화면 캡처 (새 컨텍스트 · 390×844 @2x)
            # ══════════════════════════════════════════════════════════
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx2.add_init_script(INIT_JS)
            p2 = ctx2.new_page()
            p2.on("pageerror", lambda e: PAGE_ERRORS.append("p2:" + str(e)))
            p2.goto(f"{base}/", wait_until="networkidle")
            wait_feed(p2)
            p2.wait_for_selector("#onboarding.is-open", timeout=5000)
            p2.wait_for_timeout(320)
            p2.click("#onbStart")
            p2.wait_for_timeout(300)
            p2.reload(wait_until="networkidle")
            wait_feed(p2)

            # 스토어 1번 컷: 기본 TOP + ⚡ 동시 화제 펼침 + 다음 글 바
            #  실제 피드 맨 위에 비속어 제목 2건이 있어, 앱의 '차단 키워드' 기능으로 그 카드만 가린 실제 화면을 쓴다.
            mute_kws = ["ㅅㅅ", "존나", "ㅈㄴ", "애새끼", "성범죄", "바텀", "음몽"]
            p2.evaluate("(kws) => localStorage.setItem('oneultop.keywords.mute.v1', JSON.stringify(kws))", mute_kws)
            p2.reload(wait_until="networkidle")
            wait_feed(p2)
            base_muted = [it for it in expected_order if not any(m.lower() in it["title"].lower() for m in mute_kws)]
            click_idx = 12
            for j, it in enumerate(base_muted):
                if "인체의" in it["title"] and j - 1 >= 8:
                    click_idx = j - 1
                    break
            p2.click(".trend-toggle")
            p2.wait_for_timeout(420)
            p2.evaluate("(i) => document.querySelectorAll('.feed > .card')[i].querySelector('.card-hit').click()", click_idx)
            p2.wait_for_timeout(500)
            p2.evaluate("window.scrollTo(0, 0)")
            p2.wait_for_timeout(200)
            p2.screenshot(path=os.path.join(TMP_DIR, "playstore_screen.png"))
            ctx2.close()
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
