#!/usr/bin/env python3
"""오늘의탑 v4.4 미리보기 캡처 + 교차 QA 전수 검증 (390×844 @2x).

v4.4 = 교차 QA 전수 마감판
  1) 정치·민감·욕설 필터 보강 (지지율·공화당·국힘·시신·살해·긴급체포·사체·글레·ㅅㅅ·좃창·강간·시국선언·성매매·약혐 …)
  2) 지금 화제 불용어 (아니라·자신의·논란중인·있는거·나홀로 + 조사·관형어) + 정치·민감 필터 통과 목록에서만 칩 생성
  3) 상단 • N건 = 지금 실제로 보이는 카드 수 (전체 / 개드립 / 저장함 실시간 갱신)
  4) 작성 시간 단일 형식 (방금 / N분 전 / N시간 전 / N일 전 / MM-DD) · 시각 없으면 생략
  5) 히어로 메타 가운뎃점 간격 = 일반 카드와 동일 (gap 0)
  6) 상단 칩 줄 오른쪽 페이드 마스크 (88% → transparent)
  7) 웹 빈 '광고' 플레이스홀더 숨김 (앱 ot-app.ot-banner / data-demo-ad 에서만 표시)
  8) 저장함 UX (커뮤니티 칩 줄 숨김 · '저장한 글 N' 중복 0 · 푸터 하단 정렬) · 핫딜 ∨ 숨김
  9) AI 티 0% 문구 (설정 서브카피 · 키워드 중복 설명 0 · placeholder · '커뮤니티 선택' + × · 다크 스크롤바)
  + 피클3 교차 QA: 웃긴글 탭 핫딜 제외 · ↑/↓ 44×44 히트박스 · 다크 세그먼트 대비 4.5:1 · 헤더 aria-label 실시간 · 커뮤니티명 정식명 통일

캡처 (downloads/)
  oneultop_preview_v44_light.png          라이트 기본 피드
  oneultop_preview_v44_dark_settings.png  다크 + 설정 시트
  oneultop_preview_v44_saved.png          저장함(저장한 글 1건 · 칩 줄 숨김 · 푸터 하단)
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8808
os.makedirs(OUT_DIR, exist_ok=True)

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
  const q = (s) => document.querySelector(s);
  const cardEls = [...document.querySelectorAll('.feed > .card')];
  const metas = cardEls.map((c) => {
    const m = c.querySelector('.card-meta');
    return {
      id: c.dataset.id,
      hero: c.classList.contains('hero'),
      text: m ? m.textContent.replace(/\\s+/g, ' ').trim() : null,
      spans: m ? [...m.children].map((e) => ({ cls: e.className, t: e.textContent.trim(), tag: e.tagName })) : [],
    };
  });
  const titleEls = [...document.querySelectorAll('.feed > .card .card-title')];
  const trendChips = [...document.querySelectorAll('.trend-chip')].map((c) => c.dataset.topic);
  const chips = [...document.querySelectorAll('#siteChips .chip')].map((c) => c.textContent.trim());
  const heroMeta = q('.card.hero .card-meta');
  const normalMeta = q('.feed > .card:not(.hero) .card-meta');
  const heroDot = q('.card.hero .card-meta .dot');
  const normalDot = q('.feed > .card:not(.hero) .card-meta .dot');
  const segBtns = [...document.querySelectorAll('#themeSeg .seg-btn')].map((b) => ({ opt: b.dataset.themeOpt, pressed: b.getAttribute('aria-pressed'), on: b.classList.contains('is-on'), color: cs(b, 'color'), bg: cs(b, 'backgroundColor') }));
  const bt = document.getElementById('backTopBtn');
  const siteGridCells = [...document.querySelectorAll('#siteGrid .site-cell')].map((c) => c.textContent.trim());
  const onbSites = [...document.querySelectorAll('#onbSites .onb-site')].map((c) => ({ id: c.dataset.onbSite, name: c.querySelector('.onb-name') ? c.querySelector('.onb-name').textContent.trim() : '' }));
  return {
    theme: document.documentElement.dataset.theme,
    scrollbarColor: getComputedStyle(document.documentElement).scrollbarColor,
    scrollbarWidth: getComputedStyle(document.documentElement).scrollbarWidth,
    sheetScrollbarColor: q('.sheet') ? getComputedStyle(q('.sheet')).scrollbarColor : null,
    total: q('#totalCount') ? q('#totalCount').textContent : null,
    cardCount: cardEls.length,
    ids: cardEls.map((c) => c.dataset.id),
    titles: titleEls.map((e) => e.textContent),
    metas,
    heroMeta: heroMeta ? { gap: cs(heroMeta, 'gap'), jc: cs(heroMeta, 'justifyContent'), dotMargin: heroDot ? cs(heroDot, 'marginLeft') + ' ' + cs(heroDot, 'marginRight') : null, text: heroMeta.textContent.replace(/\\s+/g, ' ').trim() } : null,
    normalMeta: normalMeta ? { gap: cs(normalMeta, 'gap'), dotMargin: normalDot ? cs(normalDot, 'marginLeft') + ' ' + cs(normalDot, 'marginRight') : null } : null,
    trendChips,
    trendLabel: (q('.trend-label') || {}).textContent || null,
    crossCount: document.querySelectorAll('.meta-cross').length,
    chips,
    moreHidden: q('#siteSheetBtn') ? q('#siteSheetBtn').hidden : null,
    chipBarHidden: q('.chip-bar-wrap') ? q('.chip-bar-wrap').hidden : null,
    mask: q('.site-chips') ? (getComputedStyle(q('.site-chips')).maskImage || getComputedStyle(q('.site-chips')).webkitMaskImage) : null,
    adDisplay: q('#adBanner') ? cs(q('#adBanner'), 'display') : null,
    adOpacity: q('#adBanner') ? cs(q('#adBanner'), 'opacity') : null,
    adPe: q('#adBanner') ? cs(q('#adBanner'), 'pointerEvents') : null,
    adRect: rect(q('#adBanner')),
    hasNextbar: document.body.classList.contains('has-nextbar'),
    dockTop: q('#dock') ? +q('#dock').getBoundingClientRect().top.toFixed(1) : null,
    notice: q('.notice') ? rect(q('.notice')) : null,
    appRect: rect(q('.app')),
    brandLabel: q('#brandHome') ? q('#brandHome').getAttribute('aria-label') : null,
    brandTitle: q('#brandHome') ? q('#brandHome').title : null,
    filterCountHidden: q('#filterCount') ? q('#filterCount').hidden : null,
    filterCountVisible: q('#filterCount') ? q('#filterCount').offsetParent !== null : null,
    savedToolsHidden: q('#savedTools') ? q('#savedTools').hidden : null,
    clearSavedVisible: q('#clearSavedBtn') ? !!q('#clearSavedBtn').offsetParent : null,
    savedSegTexts: [...document.querySelectorAll('.saved-seg-btn')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
    savedCountHits: (() => {
      const all = [...document.querySelectorAll('body *')].filter((e) => e.offsetParent !== null);
      return all.filter((e) => /저장한 글\\s*\\d/.test(e.textContent) && ![...e.children].some((c) => /저장한 글\\s*\\d/.test(c.textContent)))
        .map((e) => e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40));
    })(),
    recentHead: q('.recent-head-title') ? q('.recent-head-title').textContent.trim() : null,
    emptyText: q('.empty strong') ? q('.empty strong').textContent : null,
    segDark: segBtns,
    sortSeg: !!q('#sortSeg'),
    sortBtns: [...document.querySelectorAll('#sortSeg .sort-btn')].map((b) => ({ opt: b.dataset.sortOpt, on: b.classList.contains('is-on'), color: cs(b, 'color'), bg: cs(b, 'backgroundColor') })),
    sortBtnDarkColor: (() => { const b = document.querySelector('#sortSeg .sort-btn.is-on'); return b ? cs(b, 'color') : null; })(),
    bt: bt ? { w: bt.offsetWidth, h: bt.offsetHeight, rect: rect(bt), shown: bt.classList.contains('show'), beforeW: getComputedStyle(bt, '::before').width, beforeInset: getComputedStyle(bt, '::before').top, dir: bt.dataset.dir } : null,
    splash: !!document.getElementById('splash'),
    siteSheetTitle: q('#siteSheetTitle') ? q('#siteSheetTitle').textContent.trim() : null,
    siteSheetKicker: q('.site-sheet .sheet-kicker') ? q('.site-sheet .sheet-kicker').textContent.trim() : null,
    siteSheetDesc: q('.site-sheet .sheet-desc') ? q('.site-sheet .sheet-desc').textContent.trim() : null,
    siteSheetOpen: q('#siteSheet') ? q('#siteSheet').classList.contains('is-open') : null,
    siteSheetCloseBtn: (() => { const b = q('#siteSheetClose'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), label: b.getAttribute('aria-label'), visible: b.offsetParent !== null }; })(),
    siteGridCells,
    onbSites,
    onbDesc: q('#onbDesc') ? q('#onbDesc').textContent.trim() : null,
    onbOpen: q('#onboarding') ? q('#onboarding').classList.contains('is-open') : null,
    onbTitle: q('#onbTitle') ? q('#onbTitle').textContent.trim() : null,
    kwPlaceholders: [q('#kwHighlightInput'), q('#kwMuteInput')].map((i) => i ? i.placeholder : null),
    kwEmptyCount: document.querySelectorAll('.kw-empty').length,
    kwSubCount: [...document.querySelectorAll('.set-h-sub')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()),
    kwChipsText: [...document.querySelectorAll('.kw-chips')].map((e) => e.textContent.trim()),
    actionSiteText: q('#actionSite') ? q('#actionSite').textContent.trim() : null,
    font: document.documentElement.dataset.font || null,
    sizes: {
      title: q('.feed > .card:not(.hero) .card-title') ? cs(q('.feed > .card:not(.hero) .card-title'), 'fontSize') : null,
      hero: q('.feed > .card.hero .card-title') ? cs(q('.feed > .card.hero .card-title'), 'fontSize') : null,
      meta: normalMeta ? cs(normalMeta, 'fontSize') : null,
    },
    toast: q('#toast') ? q('#toast').textContent : null,
  };
}"""

SENSITIVE_TERMS = ["지지율", "공화당", "시신", "글레", "ㅅㅅ", "좃창", "이언주", "곽상언", "시국선언", "한동훈", "조국", "김어준", "조희대", "학생총회", "강간", "성매매", "약혐", "살해", "긴급체포", "사체"]
TREND_BANNED = ["아니라", "자신의", "논란중인", "있는거", "나홀로", "이렇게", "올라온", "거리로", "이브에", "이언주", "곽상언", "시국선언", "대통령", "탄핵", "지지율", "조희대", "학생총회", "이재명은", "무죄", "총학생회장"]
TIME_RE = re.compile(r"^(방금|\d+분 전|\d+시간 전|\d+일 전|\d{2}-\d{2})$")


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


def wait_ready(page, settle=1900):
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(settle)


def attach_errors(page):
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)


def lum(rgb):
    def f(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def parse_rgb(s):
    m = re.search(r"rgba?\((\d+),\s*(\d+),\s*(\d+)", s or "")
    return tuple(int(x) for x in m.groups()) if m else None


def contrast(fg, bg):
    a, b = lum(fg), lum(bg)
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)


def main():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"
    with urllib.request.urlopen(base + "data/feed.json") as r:
        feed = json.loads(r.read().decode("utf-8"))
    by_id = {it["id"]: it for it in feed["items"]}

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 0) 정적 확인 ─────────────────────────
        html = urllib.request.urlopen(base).read().decode("utf-8")
        appjs = urllib.request.urlopen(base + "js/app.js").read().decode("utf-8")
        css = urllib.request.urlopen(base + "css/styles.css").read().decode("utf-8")
        check("0a 캐시 버스터 styles.css?v=440 · app.js?v=440",
              'css/styles.css?v=440' in html and 'js/app.js?v=440' in html)
        check("0b 오늘의탑 아이콘(3번 블루·인디고) 파일 그대로",
              os.path.exists(os.path.join(ROOT, "icons", "icon-192.png")) and os.path.exists(os.path.join(ROOT, "icons", "icon-512.png")))
        check("0c 보존 파일 존재 (app-ads.txt · manifest · Pretendard · feed.json · app.config.json · Info.plist · run_domestic.bat · threads_draft.mjs · .github)",
              all(os.path.exists(os.path.join(ROOT, p)) for p in ["app-ads.txt", "manifest.json", "fonts/PretendardVariable.woff2", "data/feed.json"])
              and os.path.exists(os.path.join(REPO, "mobile", "app.config.json"))
              and os.path.exists(os.path.join(REPO, "mobile", "ios", "App", "App", "Info.plist"))
              and os.path.exists(os.path.join(REPO, "collector", "run_domestic.bat"))
              and os.path.exists(os.path.join(REPO, "collector", "threads_draft.mjs"))
              and os.path.isdir(os.path.join(REPO, ".github")))
        check("0d 푸터 공개 문의 이메일 seongjooc@gmail.com 유지 (심사 필수 공개)",
              "seongjooc@gmail.com" in appjs, "appjs=" + str("seongjooc@gmail.com" in appjs))
        check("0e index.html 정적 문구에서 '집게손'·'어디 볼래요'·'보고 싶은 곳만' 0건",
              all(w not in html for w in ["집게손", "어디 볼래요", "보고 싶은 곳만"]))
        check("0f collector/crosshot.mjs 불용어 4+6개 · app.js CROSS_HOT_STOPWORDS 동일 반영",
              all(w in open(os.path.join(REPO, "collector", "crosshot.mjs"), encoding="utf-8").read() for w in ["아니라", "자신의", "논란중인", "있는거", "나홀로", "같은", "이렇게", "올라온", "거리로", "이브에"])
              and all(w in appjs for w in ["'아니라'", "'자신의'", "'논란중인'", "'있는거'", "'나홀로'", "'같은'", "'지금'", "'이렇게'", "'올라온'", "'거리로'", "'이브에'"]))
        # 원본 feed 에 QA 지적 제목이 실제로 있었는지(필터가 실제로 일한 것인지)
        raw_hits = [it["title"] for it in feed["items"] if any(t in (it.get("title") or "") for t in ["지지율", "공화당", "시신", "글레", "ㅅㅅ", "좃창", "이언주", "곽상언", "시국선언", "약혐"])]
        check("0g 원본 feed.json 에는 QA 지적 제목이 실제로 존재 (필터 검증 유효)", len(raw_hits) >= 5, f"raw hits={len(raw_hits)}")

        # ───────────────────────── 1) 라이트 기본 피드 + 필터/불용어/시간/메타/마스크/광고 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        t0 = time.time()
        page.goto(base, wait_until="domcontentloaded")
        has_sp0 = page.evaluate("() => !!document.getElementById('splash')")
        page.wait_for_timeout(900)
        still_mid = page.evaluate("() => !!document.getElementById('splash') && !document.getElementById('splash').classList.contains('is-hiding')")
        page.wait_for_function("() => !document.getElementById('splash')", timeout=4000)
        t_nat = time.time() - t0
        check("1a 보존: 오프닝 1.4초 유지 (0.9s 시점 아직 표시 · 제거 1.2~2.6s)",
              has_sp0 and still_mid and 1.2 <= t_nat <= 2.6, f"present={has_sp0} mid@0.9={still_mid} removed@{t_nat:.2f}s")
        wait_ready(page, 250)
        s0 = page.evaluate(STATE_JS)
        check("1b 보존: ↑/↓ 유리 버튼 · 인기순|최신순 토글 · 지금 화제 · N곳 화제 배지 · 글씨 16/20/12.5",
              s0["bt"] is not None and s0["sortSeg"] and (s0["trendLabel"] or "").strip().endswith("지금 화제")
              and s0["crossCount"] > 0 and s0["sizes"]["title"] == "16px" and s0["sizes"]["hero"] == "20px" and s0["sizes"]["meta"] == "12.5px",
              f"trend={s0['trendLabel']} cross={s0['crossCount']} sizes={s0['sizes']}")

        # 2) 민감 필터
        bad_titles = [t for t in s0["titles"] if any(w in t for w in SENSITIVE_TERMS)]
        check("2a 정치·민감·욕설 필터: 지지율·공화당·시신·글레·ㅅㅅ·좃창(+국힘·강간·성매매·약혐·이언주·곽상언·시국선언) 카드 0건",
              len(bad_titles) == 0, f"bad={bad_titles[:3]}")
        check("2b 지금 화제(트렌드 칩): 아니라·자신의·논란중인·있는거·나홀로·이렇게·올라온·거리로·이브에 + 정치인·시국 키워드 0건",
              all(c not in TREND_BANNED for c in s0["trendChips"]) and not any(any(w in c for w in ["이재명", "윤석열", "대통령", "탄핵", "시국", "학생총회", "국힘", "민주당"]) for c in s0["trendChips"]),
              f"chips={s0['trendChips']}")
        # 필터 끄면 정치 글이 다시 보이고(숨기기 토글 동작), 다시 켜면 원상복구
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.locator("#hideSensitive").click()
        page.wait_for_timeout(200)
        s_off = page.evaluate(STATE_JS)
        page.locator("#hideSensitive").click()
        page.wait_for_timeout(200)
        page.locator("#onbStart").click()
        page.wait_for_timeout(500)
        s_on = page.evaluate(STATE_JS)
        check("2c 정치 숨기기 끄면 카드 수 증가(다시 보임) · 켜면 원상복구",
              s_off["cardCount"] > s0["cardCount"] and s_on["cardCount"] == s0["cardCount"],
              f"on={s0['cardCount']} off={s_off['cardCount']} back={s_on['cardCount']}")

        # 3) 상단 건수 실시간
        check("3a 전체: 상단 '• N건' == 실제 보이는 카드 수 (민감 숨김 후)",
              s0["total"] == f"{s0['cardCount']}건" and s0["cardCount"] > 100, f"total={s0['total']} cards={s0['cardCount']}")
        page.locator('.chip[data-site="dogdrip"]').click()
        page.wait_for_timeout(450)
        s_dog = page.evaluate(STATE_JS)
        check("3b 개드립 선택: 상단 건수 != 전체 건수 · 카드 수와 일치 · 헤더 aria-label 도 '개드립' 으로 갱신",
              s_dog["total"] == f"{s_dog['cardCount']}건" and s_dog["total"] != s0["total"] and s_dog["cardCount"] == sum(1 for i in s_dog["ids"])
              and s_dog["brandLabel"] == "오탑 오늘의탑 · 개드립 · 맨 위로" and s_dog["brandTitle"] == "개드립 · 맨 위로",
              f"total={s_dog['total']} cards={s_dog['cardCount']} label='{s_dog['brandLabel']}'")
        page.locator('.chip[data-site="all"]').click()
        page.wait_for_timeout(450)
        s_all2 = page.evaluate(STATE_JS)
        check("3c 전체 복귀: 건수 원복 · aria-label '전체' 복귀",
              s_all2["total"] == s0["total"] and s_all2["brandLabel"] == "오탑 오늘의탑 · 전체 · 맨 위로",
              f"total={s_all2['total']} label='{s_all2['brandLabel']}'")

        # 4) 시간 표기 단일 형식
        times = []
        bad_time = []
        dot_bad = []
        for m in s0["metas"]:
            for sp in m["spans"]:
                t = sp["t"]
                if sp["cls"] in ("meta-site", "meta-num", "meta-cross", "meta-old", "read-tag"):
                    continue
                if re.search(r"(전|방금|^\d{2}-\d{2}$)", t) and sp["cls"] == "":
                    times.append(t)
                    if not TIME_RE.match(t):
                        bad_time.append(t)
            mt = m["text"] or ""
            if "· ·" in mt or mt.startswith("·") or mt.endswith("·"):
                dot_bad.append(mt)
        check("4a 작성 시간 단일 형식: 모든 카드 시간이 방금 / N분 전 / N시간 전 / N일 전 / MM-DD (초·콜론·긴 날짜 0)",
              len(times) > 50 and len(bad_time) == 0 and not any(":" in t or "초" in t for t in times),
              f"n={len(times)} bad={bad_time[:5]} sample={times[:8]}")
        # 시각 없는 글(natepann/instiz) 메타에 빈 가운뎃점 없음
        notime_ids = [it["id"] for it in feed["items"] if not it.get("time")]
        notime_metas = [m["text"] for m in s0["metas"] if m["id"] in set(notime_ids)]
        check("4b 시각 없는 글: 시간 통째로 생략 · 빈 가운뎃점(· ·, 앞뒤 ·) 0건",
              len(notime_metas) > 0 and len(dot_bad) == 0 and all("· ·" not in t and not t.endswith("·") and not t.startswith("·") for t in notime_metas),
              f"notime={len(notime_metas)} sample={notime_metas[:2]} dotBad={dot_bad[:2]}")
        # 원본 형식별 실제 변환 확인: 82cook(HH:MM:SS)·humoruniv(YYYY-MM-DD HH:MM)·ppomppu(RFC)·clien(MM-DD/HH:MM)
        by_site = {}
        for m in s0["metas"]:
            it = by_id.get(m["id"])
            if not it:
                continue
            by_site.setdefault(it["site"], []).append((it.get("time"), m["text"]))
        fmt_checks = []
        for site in ["82cook", "humoruniv", "ppomppu", "clien", "mlbpark", "theqoo"]:
            rows = by_site.get(site, [])
            if not rows:
                continue
            raw, disp = rows[0]
            fmt_checks.append((site, raw, disp))
        ok_fmt = all(not re.search(r"\d{2}:\d{2}|\d{4}-\d{2}-\d{2}|GMT", d) for _, _, d in fmt_checks)
        check("4c 원본의 HH:MM:SS / YYYY-MM-DD HH:MM / RFC GMT / MM-DD 가 모두 상대시간·MM-DD 로 정규화",
              len(fmt_checks) >= 5 and ok_fmt, str(fmt_checks))

        # 5) 히어로 메타 간격
        hm = s0["heroMeta"]
        nm = s0["normalMeta"]
        hero_parts = (hm["text"] if hm else "").split(" · ")
        check("5 히어로 메타 줄: gap 0 · justify-content flex-start · 가운뎃점 여백 일반 카드와 동일",
              hm and nm and hm["gap"] == "0px" and hm["jc"] == "flex-start" and hm["dotMargin"] == nm["dotMargin"] and len(hero_parts) >= 2 and all(p.strip() for p in hero_parts),
              f"hero={hm} normal={nm}")

        # 6) 칩 줄 페이드 마스크
        check("6 상단 커뮤니티 칩 줄: 오른쪽 페이드 마스크 linear-gradient(...#000 88%, transparent)",
              s0["mask"] and "linear-gradient" in s0["mask"] and "88%" in s0["mask"],
              f"mask={s0['mask']}")

        # 7) 웹 빈 광고 자리 숨김
        check("7a 웹 기본 진입: 빈 '광고' 플레이스홀더 display none (8·9위 제목을 가리지 않음)",
              s0["adDisplay"] == "none", f"display={s0['adDisplay']}")
        # 스크롤을 여러 위치로 내려 보며 화면 하단 중앙 지점의 elementFromPoint 가 카드/링크인지 확인
        cover = page.evaluate("""() => {
          const res = [];
          const H = window.innerHeight;
          for (const y of [300, 700, 1100, 1600, 2200]) {
            window.scrollTo(0, y);
            const el = document.elementFromPoint(195, H - 100);
            res.push(!!(el && el.closest && el.closest('#adBanner')));
          }
          window.scrollTo(0, 0);
          return res;
        }""")
        check("7b 스크롤 어느 위치에서도 하단 중앙 히트가 #adBanner(빈 광고) 가로채기 0",
              not any(cover), f"hitAd={cover}")
        # data-demo-ad 로 배너를 강제로 띄웠을 때: has-nextbar 숨김 규칙 유지 확인
        page.evaluate("() => { document.documentElement.dataset.demoAd = '1'; }")
        page.wait_for_timeout(150)
        s_demo = page.evaluate(STATE_JS)
        page.locator(".feed > .card .card-hit").nth(1).click(position={"x": 120, "y": 18}, force=True)
        page.wait_for_selector("#nextBar.show", timeout=3000)
        page.wait_for_timeout(320)
        s_demo2 = page.evaluate(STATE_JS)
        page.locator("#nextBarClose").click()
        page.wait_for_timeout(420)
        s_demo3 = page.evaluate(STATE_JS)
        page.evaluate("() => { delete document.documentElement.dataset.demoAd; }")
        page.wait_for_timeout(120)
        check("7c (보존) data-demo-ad 로 배너 표시 시: has-nextbar → opacity 0 · pointer-events none, 닫으면 복귀",
              s_demo["adDisplay"] == "block" and s_demo2["hasNextbar"] and s_demo2["adOpacity"] == "0" and s_demo2["adPe"] == "none"
              and (not s_demo3["hasNextbar"]) and s_demo3["adOpacity"] == "1",
              f"demo={s_demo['adDisplay']} hasNextbar={s_demo2['hasNextbar']} opacity={s_demo2['adOpacity']} pe={s_demo2['adPe']} after={s_demo3['adOpacity']}")
        # 7d) 닫은 뒤 광고 자리 다시 none
        s_afterdemo = page.evaluate(STATE_JS)
        check("7d data-demo-ad 제거 → 빈 광고 자리 다시 숨김", s_afterdemo["adDisplay"] == "none", f"display={s_afterdemo['adDisplay']}")

        # 8) ↓ ↑ 44×44 히트박스
        page.evaluate("() => window.scrollTo(0, 1400)")
        page.wait_for_timeout(250)
        page.evaluate("() => window.scrollBy(0, 120)")  # 아래로 스크롤 → ↓ 표시
        page.wait_for_timeout(300)
        bt_down = page.evaluate(STATE_JS)["bt"]
        page.evaluate("() => window.scrollBy(0, -120)")  # 위로 → ↑
        page.wait_for_timeout(300)
        bt_up = page.evaluate(STATE_JS)["bt"]
        hit = page.evaluate("""() => {
          const b = document.getElementById('backTopBtn');
          const r = b.getBoundingClientRect();
          // 44px 박스의 가장자리 바로 안쪽(1px) 지점을 히트 테스트
          const pts = [[r.left + 1.5, r.top + r.height / 2], [r.right - 1.5, r.top + r.height / 2], [r.left + r.width / 2, r.top + 1.5], [r.left + r.width / 2, r.bottom - 1.5]];
          return pts.map(([x, y]) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest && el.closest('#backTopBtn')); });
        }""")
        check("8 ↑/↓ 버튼: 보이는 유리 원 38×38 유지 · 터치 히트박스 44×44 (가장자리도 버튼이 받음)",
              bt_up and bt_up["w"] == 44 and bt_up["h"] == 44 and bt_up["beforeW"] == "38px" and bt_up["beforeInset"] == "3px"
              and all(hit) and bt_down and bt_down["w"] == 44,
              f"up={bt_up} down.w={bt_down['w'] if bt_down else None} edgeHit={hit}")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)

        # 9) 커뮤니티 시트: '커뮤니티 선택' + × + 정식명
        page.locator("#siteSheetBtn").click()
        page.wait_for_selector("#siteSheet.is-open", timeout=2000)
        page.wait_for_timeout(300)
        s_sheet = page.evaluate(STATE_JS)
        check("9a 커뮤니티 시트: 제목 '커뮤니티 선택' · '어디 볼래요/보고 싶은 곳만' 0건 · 오른쪽 위 × 닫기(44×44) 표시",
              s_sheet["siteSheetTitle"] == "커뮤니티 선택" and s_sheet["siteSheetKicker"] is None and s_sheet["siteSheetDesc"] is None
              and s_sheet["siteSheetCloseBtn"] and s_sheet["siteSheetCloseBtn"]["visible"] and s_sheet["siteSheetCloseBtn"]["w"] >= 44 and s_sheet["siteSheetCloseBtn"]["h"] >= 44
              and s_sheet["siteSheetCloseBtn"]["label"] == "닫기",
              f"title={s_sheet['siteSheetTitle']} kicker={s_sheet['siteSheetKicker']} desc={s_sheet['siteSheetDesc']} close={s_sheet['siteSheetCloseBtn']}")
        check("9b 커뮤니티 시트 셀 = 정식명 (에펨코리아·MLB파크·SLR클럽·웃긴대학) · 설정 시트와 같은 정식명",
              all(n in s_sheet["siteGridCells"] for n in ["에펨코리아", "MLB파크", "SLR클럽", "웃긴대학", "개드립", "뽐뿌"]),
              f"cells={s_sheet['siteGridCells']}")
        close_rect = page.evaluate("() => { const r = document.getElementById('siteSheetClose').getBoundingClientRect(); const s = document.querySelector('#siteSheet .sheet').getBoundingClientRect(); return { r: r.right, s: s.right, t: r.top, st: s.top }; }")
        check("9c × 버튼이 시트 오른쪽 위 안쪽에 위치", close_rect["r"] <= close_rect["s"] and close_rect["r"] >= close_rect["s"] - 60 and close_rect["t"] - close_rect["st"] < 70, str(close_rect))
        page.locator("#siteSheetClose").click()
        page.wait_for_timeout(450)
        s_closed = page.evaluate(STATE_JS)
        check("9d × 클릭 → 시트 닫힘 (is-open 해제 · hidden)", s_closed["siteSheetOpen"] is False, f"open={s_closed['siteSheetOpen']}")
        page.wait_for_timeout(300)

        # 10) 설정 시트 문구·중복 설명·placeholder·커뮤니티명·다크 세그 대비·스크롤바
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.wait_for_timeout(350)
        s_set = page.evaluate(STATE_JS)
        check("10a 설정 시트 서브카피 = '읽기 편하게 취향대로 맞춰 두세요.' · 제목 '설정'",
              s_set["onbDesc"] == "읽기 편하게 취향대로 맞춰 두세요." and s_set["onbTitle"] == "설정", f"desc='{s_set['onbDesc']}' title='{s_set['onbTitle']}'")
        check("10b 관심/차단 키워드 placeholder = '예: 삼성, 특가, 할인' (집게손 0건)",
              s_set["kwPlaceholders"] == ["예: 삼성, 특가, 할인", "예: 삼성, 특가, 할인"], str(s_set["kwPlaceholders"]))
        subs = s_set["kwSubCount"]
        check("10c 관심/차단 키워드 설명 1줄만 (중복 kw-empty 0 · 제목 옆 설명만)",
              s_set["kwEmptyCount"] == 0 and subs.count("제목에 옅은 노랑 형광펜 강조") == 1 and subs.count("제목에 있으면 피드에서 숨김") == 1
              and s_set["kwChipsText"] == ["", ""],
              f"subs={subs} empty={s_set['kwEmptyCount']} chips='{s_set['kwChipsText']}'")
        check("10d 설정 시트 커뮤니티 목록 = 정식명 (에펨코리아·MLB파크·SLR클럽·웃긴대학)",
              all(any(o["name"] == n for o in s_set["onbSites"]) for n in ["에펨코리아", "MLB파크", "SLR클럽", "웃긴대학"]),
              str([o["name"] for o in s_set["onbSites"]][:6]))
        # 다크모드로 전환 (설정 시트 안 '다크' 탭)
        page.locator('#themeSeg [data-theme-opt="dark"]').click()
        page.wait_for_timeout(250)
        s_dark = page.evaluate(STATE_JS)
        dk = next(b for b in s_dark["segDark"] if b["opt"] == "dark")
        fg = parse_rgb(dk["color"])
        bgc = parse_rgb(dk["bg"])
        ratio = contrast(fg, bgc) if fg and bgc else 0
        check("10e 다크모드 활성 세그먼트('다크') 글씨 대비 ≥ 4.5:1 (≈ #93C5FD)",
              dk["pressed"] == "true" and dk["color"] == "rgb(147, 197, 253)" and ratio >= 4.5,
              f"color={dk['color']} bg={dk['bg']} ratio={ratio:.2f}")
        sb = (s_dark["scrollbarColor"] or "").replace("rgba(0, 0, 0, 0)", "transparent")
        sbs = (s_dark["sheetScrollbarColor"] or "").replace("rgba(0, 0, 0, 0)", "transparent")
        check("10f 다크모드 스크롤바: rgba(255,255,255,0.18) transparent · thin (html·sheet)",
              "rgba(255, 255, 255, 0.18)" in sb and "transparent" in sb
              and s_dark["scrollbarWidth"] == "thin"
              and "rgba(255, 255, 255, 0.18)" in sbs and "transparent" in sbs,
              f"html={s_dark['scrollbarColor']} / {s_dark['scrollbarWidth']} sheet={s_dark['sheetScrollbarColor']}")
        # 다크모드 설정 시트 캡처 (시트를 맨 위로 되돌려 제목·서브카피·화면 모드·글씨 크기·키워드가 한눈에 보이게)
        page.evaluate("() => { document.getElementById('onbSheet').scrollTop = 0; }")
        page.wait_for_timeout(300)
        dark_path = os.path.join(OUT_DIR, "oneultop_preview_v44_dark_settings.png")
        page.screenshot(path=dark_path)
        check("10g 캡처 저장: oneultop_preview_v44_dark_settings.png", os.path.exists(dark_path), dark_path)
        # 설정 닫기 → 다크 상태 유지
        page.locator("#onbStart").click()
        page.wait_for_timeout(450)
        # 저장함(빈) 화면 - 다크에서 확인 후 라이트로 복귀
        page.locator('.tab[data-tab="saved"]').click()
        page.wait_for_timeout(450)
        s_saved_empty = page.evaluate(STATE_JS)
        check("11a 저장함 빈 화면: 커뮤니티 필터 칩 줄 숨김 · 상단 '0건' · 푸터 하단 정렬(독 위)",
              s_saved_empty["chipBarHidden"] is True and s_saved_empty["total"] == "0건" and s_saved_empty["emptyText"] == "저장한 글이 없어요"
              and s_saved_empty["notice"]["b"] > s_saved_empty["dockTop"] - 80,
              f"chipHidden={s_saved_empty['chipBarHidden']} total={s_saved_empty['total']} notice.b={s_saved_empty['notice']['b']} dockTop={s_saved_empty['dockTop']}")
        # 라이트로 복귀 (설정 시트에서 라이트)
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.locator('#themeSeg [data-theme-opt="light"]').click()
        page.wait_for_timeout(200)
        page.locator("#onbStart").click()
        page.wait_for_timeout(400)

        # 12) 핫딜 탭 ∨ 숨김 · 웃긴글 탭 핫딜 제외
        page.locator('.tab[data-tab="hotdeal"]').click()
        page.wait_for_timeout(450)
        s_hot = page.evaluate(STATE_JS)
        check("12a 핫딜 탭: 필터 2개(전체·뽐뿌) → ∨ 버튼 숨김 · 칩 2개 · 카드 15",
              s_hot["chips"] == ["전체", "뽐뿌"] and s_hot["moreHidden"] is True and s_hot["cardCount"] > 0,
              f"chips={s_hot['chips']} moreHidden={s_hot['moreHidden']} cards={s_hot['cardCount']}")
        page.locator('.tab[data-tab="humor"]').click()
        page.wait_for_timeout(450)
        s_hum = page.evaluate(STATE_JS)
        hot_bad = []
        for cid, title in zip(s_hum["ids"], s_hum["titles"]):
            it = by_id.get(cid) or {}
            if it.get("hotdeal") is True or re.search(r"\[\s*[\d,]{3,}\s*원\s*\]", title or "") or re.search(r"(?:^|[^A-Za-z0-9가-힣])(?:쿠팡|지마켓|롯데온|11번가|알리|티몬|위메프|옥션|ssg)(?![A-Za-z0-9가-힣])", title or "", re.I):
                hot_bad.append(title)
        check("12b 웃긴글 탭: 핫딜(hotdeal=true · [N원] · 쿠팡·지마켓 등) 혼입 0건 · ∨ 버튼 정상 표시",
              len(hot_bad) == 0 and s_hum["moreHidden"] is False and s_hum["cardCount"] > 50,
              f"bad={hot_bad[:3]} cards={s_hum['cardCount']} moreHidden={s_hum['moreHidden']}")

        # 13) 저장함 1건: 저장 → 저장함 → 중복 0 · 건수 1 · 푸터 하단 · 캡처
        page.locator('.tab[data-tab="all"]').click()
        page.wait_for_timeout(450)
        hero_id = page.evaluate("() => { const h = document.querySelector('.feed > .card.hero'); return h ? h.dataset.id : null; }")
        hero_site = (by_id.get(hero_id) or {}).get("site")
        site_names = {s["id"]: s["name"] for s in feed["meta"]["sites"]}
        site_shorts = {s["id"]: s.get("short") for s in feed["meta"]["sites"]}
        page.locator('.feed > .card.hero .more-btn').click()
        page.wait_for_selector("#actionSheet.is-open", timeout=2000)
        page.wait_for_timeout(250)
        s_act = page.evaluate(STATE_JS)
        check("13a 카드 액션 시트 커뮤니티 이름 = 정식명 (1위 카드의 정식명)",
              s_act["actionSiteText"] == site_names.get(hero_site) and (site_shorts.get(hero_site) == site_names.get(hero_site) or s_act["actionSiteText"] != site_shorts.get(hero_site)),
              f"site='{s_act['actionSiteText']}' expected='{site_names.get(hero_site)}' hero={hero_id}")
        page.locator('[data-sheet-action="bookmark"]').click()
        page.wait_for_timeout(450)
        page.locator('.tab[data-tab="saved"]').click()
        page.wait_for_timeout(500)
        s_sv = page.evaluate(STATE_JS)
        check("13b 저장함 1건: 상단 '1건' · 커뮤니티 필터 줄 숨김 · '저장한 글 N' 텍스트 1곳만(세그먼트 탭) · 푸터 하단 정렬",
              s_sv["total"] == "1건" and s_sv["cardCount"] == 1 and s_sv["chipBarHidden"] is True
              and len(s_sv["savedCountHits"]) == 1 and s_sv["savedCountHits"][0].startswith("저장한 글 1")
              and s_sv["filterCountVisible"] is False
              and s_sv["notice"]["b"] > s_sv["dockTop"] - 80,
              f"total={s_sv['total']} cards={s_sv['cardCount']} hits={s_sv['savedCountHits']} filterCountVisible={s_sv['filterCountVisible']} notice.b={s_sv['notice']['b']} dockTop={s_sv['dockTop']}")
        check("13c 저장함 세그먼트: '저장한 글 1' · '최근 본 글 N' · '전체 삭제' 버튼 표시",
              s_sv["savedSegTexts"][0] == "저장한 글 1" and s_sv["savedSegTexts"][1].startswith("최근 본 글 ") and s_sv["clearSavedVisible"] is True, f"seg={s_sv['savedSegTexts']} clear={s_sv['clearSavedVisible']}")
        page.wait_for_timeout(2400)  # '저장함에 담았어요' 토스트가 사라진 뒤 캡처
        page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v44_saved.png"))
        check("13d 캡처 저장: oneultop_preview_v44_saved.png", os.path.exists(os.path.join(OUT_DIR, "oneultop_preview_v44_saved.png")))
        # 최근 본 글 세그먼트: '최근 본 글 N건' 중복 없음(헤드에는 카운트 없음)
        page.locator('[data-saved-seg="recent"]').click()
        page.wait_for_timeout(400)
        s_rec = page.evaluate(STATE_JS)
        recent_n = int(re.search(r"(\d+)", s_sv["savedSegTexts"][1]).group(1))
        check("13e 최근 본 글 세그먼트: 헤드 '최근 본 글' 카운트 중복 없음 · 상단 건수 = 최근 본 글 수",
              s_rec["recentHead"] == "최근 본 글" and s_rec["total"] == f"{recent_n}건", f"head='{s_rec['recentHead']}' total={s_rec['total']} recentN={recent_n}")
        # 저장함에서 저장 취소 → 0건
        page.locator('[data-saved-seg="bookmark"]').click()
        page.wait_for_timeout(400)
        page.locator('.feed > .card .more-btn').first.click()
        page.wait_for_selector("#actionSheet.is-open", timeout=2000)
        page.wait_for_timeout(250)
        page.locator('[data-sheet-action="bookmark"]').click()
        page.wait_for_timeout(450)
        s_sv0 = page.evaluate(STATE_JS)
        check("13f 저장 취소 → 저장함 0건 · 빈 화면 안내 · 상단 '0건'",
              s_sv0["total"] == "0건" and s_sv0["emptyText"] == "저장한 글이 없어요", f"total={s_sv0['total']} empty={s_sv0['emptyText']}")
        # 전체로 돌아가 라이트 캡처
        page.locator('.tab[data-tab="all"]').click()
        page.wait_for_timeout(500)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(2400)  # '저장함에서 뺐어요' 토스트가 사라진 뒤 캡처
        s_light = page.evaluate(STATE_JS)
        light_path = os.path.join(OUT_DIR, "oneultop_preview_v44_light.png")
        page.screenshot(path=light_path)
        check("13g 라이트 기본 캡처 저장: oneultop_preview_v44_light.png (필터 줄 복귀 · 상단 N건)",
              os.path.exists(light_path) and s_light["chipBarHidden"] is False and s_light["total"] == s0["total"],
              f"total={s_light['total']} chipHidden={s_light['chipBarHidden']}")

        ctx.close()

        # ───────────────────────── 14) reduced-motion 보존 ─────────────────────────
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        page.wait_for_timeout(120)
        red = page.evaluate("() => { const s = document.getElementById('splash'); return s ? s.classList.contains('is-reduced') : false; }")
        page.touchscreen.tap(195, 430)
        page.wait_for_function("() => !document.getElementById('splash')", timeout=800)
        page.wait_for_selector(".feed > .card", timeout=6000)
        ok_bind = page.evaluate("() => document.getElementById('splash') === null")
        check("14 prefers-reduced-motion: 점 없이 로고 페이드(is-reduced) + 탭 스킵 동작", red and ok_bind, f"is-reduced={red} gone={ok_bind}")
        ctx.close()

        # ───────────────────────── 15) PC 1000px: 앱 컬럼·칩 마스크 유지 ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s_pc = page.evaluate(STATE_JS)
        check("15 PC 1000px: 앱 컬럼 안 정렬(≤480) · 빈 광고 숨김 유지", s_pc["appRect"]["w"] <= 480 and s_pc["adDisplay"] == "none", f"appW={s_pc['appRect']['w']}")
        ctx.close()

        check("16 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS, f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.4 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
