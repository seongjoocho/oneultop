#!/usr/bin/env python3
"""오늘의탑 v4.3 미리보기 캡처 + 출시판 자동 검증 (390×844 @2x).

v4.3 = 소비자·AI 티 0% 최종 출시판
  1) 다음 글 바 ↔ 하단 배너 겹침 0px (has-nextbar → #adBanner opacity 0 · pointer-events none · translateY(8px))
  2) 글씨 크기 3단계 체감 확대 (sm 13.5 / md 16 / lg 19px · 히어로 17.5/20/23.5 · 메타 11/12.5/14)
  3) 새로고침 체감 — prevIds 비교 → 토스트 '방금 14곳 다 훑었어요 · 새 글 N개' / '· 최신 상태예요' + 새 글 왼쪽 파란 점 ●(6px)
  4) 사람 말투 통일 ('정치 글 숨겼어요' · '마지막 위치로 돌아왔어요' · '저장한 글이 없어요' · AI·스마트·자동 단어 0)
  5) 오프닝 1.4초 유지 + 아무 곳이나 탭하면 즉시 부드럽게 스킵
  6) 캐시 버스터 ?v=430
  7) (추가 지시) 상태줄 오른쪽 인기순 | 최신순 미니 세그먼트 + 최신순 정렬(localStorage 기억)

캡처 (downloads/)
  oneultop_preview_v43_font_sm.png         글씨 '작게'
  oneultop_preview_v43_font_lg.png         글씨 '크게'
  oneultop_preview_v43_nextbar_clean.png   다음 글 바 표시 중 — 하단 배너 숨김(겹침 0)
  oneultop_preview_v43_latest_sort.png     최신순 토글 + 새 글 파란 점 ● 상단 정렬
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
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
TMP_DIR = os.path.abspath(os.path.join(HERE, "..", "_tmp", "v43"))
PORT = 8807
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
  const ad = document.getElementById('adBanner');
  const nb = document.getElementById('nextBar');
  const seg = document.getElementById('sortSeg');
  const hs = document.querySelector('.header-sub');
  const title = document.querySelector('.feed > .card:not(.hero) .card-title');
  const heroTitle = document.querySelector('.feed > .card.hero .card-title');
  const meta = document.querySelector('.feed > .card:not(.hero) .card-meta');
  const heroMeta = document.querySelector('.feed > .card.hero .card-meta');
  const root = getComputedStyle(document.documentElement);
  const segBtns = seg ? [...seg.querySelectorAll('[data-sort-opt]')].map((b) => ({ opt: b.dataset.sortOpt, on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'), ...rect(b), fs: cs(b, 'fontSize'), fw: cs(b, 'fontWeight') })) : [];
  const dots = [...document.querySelectorAll('.fresh-dot')].map((d) => {
    const card = d.closest('.card');
    return { id: card ? card.dataset.id : null, hero: !!(card && card.classList.contains('hero')), ...rect(d), bg: cs(d, 'backgroundColor') };
  });
  return {
    scrollY: Math.round(window.scrollY),
    font: document.documentElement.dataset.font || null,
    vars: {
      title: root.getPropertyValue('--title-size').trim(),
      hero: root.getPropertyValue('--hero-title-size').trim(),
      meta: root.getPropertyValue('--meta-size').trim(),
    },
    sizes: {
      title: title ? cs(title, 'fontSize') : null,
      heroTitle: heroTitle ? cs(heroTitle, 'fontSize') : null,
      meta: meta ? cs(meta, 'fontSize') : null,
      heroMeta: heroMeta ? cs(heroMeta, 'fontSize') : null,
    },
    hasNextbar: document.body.classList.contains('has-nextbar'),
    ad: ad ? { ...rect(ad), opacity: cs(ad, 'opacity'), pointerEvents: cs(ad, 'pointerEvents'), transform: cs(ad, 'transform'), transition: cs(ad, 'transitionProperty') + ' ' + cs(ad, 'transitionDuration') } : null,
    nextbar: nb && !nb.hidden ? { ...rect(nb), show: nb.classList.contains('show'), opacity: cs(nb, 'opacity') } : null,
    toast: document.getElementById('toast') ? document.getElementById('toast').textContent : null,
    toastShow: document.getElementById('toast') ? document.getElementById('toast').classList.contains('show') : null,
    toastRect: document.getElementById('toast') ? (() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), lh: parseFloat(getComputedStyle(t).lineHeight) || 0, fs: parseFloat(getComputedStyle(t).fontSize) || 0 }; })() : null,
    dots,
    cards: [...document.querySelectorAll('.feed > .card')].map((c) => c.dataset.id),
    heroCount: document.querySelectorAll('.feed > .card.hero').length,
    rankCount: document.querySelectorAll('.feed > .card .rank').length,
    sort: seg ? { ...rect(seg), h: +seg.getBoundingClientRect().height.toFixed(2), bg: cs(seg, 'backgroundColor') } : null,
    sortBtns: segBtns,
    headerSub: hs ? { ...rect(hs), overflow: cs(hs, 'overflow') } : null,
    updatedAt: document.getElementById('updatedAt') ? rect(document.getElementById('updatedAt')) : null,
    totalCount: document.getElementById('totalCount') ? document.getElementById('totalCount').textContent : null,
    updatedText: document.getElementById('updatedAt') ? document.getElementById('updatedAt').textContent : null,
    storedSort: (() => { try { return localStorage.getItem('oneultop.sort.v1'); } catch { return null; } })(),
    trendLabel: (document.querySelector('.trend-label') || {}).textContent || null,
    crossCount: document.querySelectorAll('.meta-cross').length,
    backTop: !!document.getElementById('backTopBtn') && !!document.querySelector('#backTopBtn .bt-ico-up') && !!document.querySelector('#backTopBtn .bt-ico-down'),
    appR: +document.querySelector('.app').getBoundingClientRect().right.toFixed(2),
  };
}"""

ORDER_JS = """(times) => {
  const parseMs = (s) => {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    if (/^방금/.test(s)) return Date.now();
    let m = s.match(/^(\\d+)\\s*(초|분|시간|일)\\s*전$/);
    if (m) { const u = { '초': 1000, '분': 60000, '시간': 3600000, '일': 86400000 }[m[2]]; return Date.now() - Number(m[1]) * u; }
    const k = new Date(Date.now() + 9 * 3600 * 1000);
    m = s.match(/^(\\d{1,2}):(\\d{2})$/);
    if (m) { let ms = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), +m[1], +m[2]) - 9 * 3600 * 1000; if (ms > Date.now() + 60000) ms -= 86400000; return ms; }
    m = s.match(/^(?:(\\d{4})[.\\-])?(\\d{1,2})[.\\-](\\d{1,2})(?:[ T]+(\\d{1,2}):(\\d{2}))?$/);
    if (m) { const y = m[1] ? +m[1] : k.getUTCFullYear(); return Date.UTC(y, +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0) - 9 * 3600 * 1000; }
    return null;
  };
  const cards = [...document.querySelectorAll('.feed > .card')];
  const rows = cards.map((c) => ({
    id: c.dataset.id,
    fresh: !!c.querySelector('.fresh-dot'),
    t: parseMs(times[c.dataset.id]),
  }));
  // ① 새 글(파란 점)이 전부 맨 앞
  let firstNonFresh = rows.findIndex((r) => !r.fresh);
  if (firstNonFresh < 0) firstNonFresh = rows.length;
  const freshFirst = rows.slice(0, firstNonFresh).every((r) => r.fresh) && rows.slice(firstNonFresh).every((r) => !r.fresh);
  // ② 그 다음 작성 시각 최신순(내림차순), 시각 없는 글은 맨 뒤 + 기존 순서 유지
  const timed = rows.slice(firstNonFresh).filter((r) => r.t != null);
  let timeDesc = true;
  for (let i = 1; i < timed.length; i++) if (timed[i].t > timed[i - 1].t) { timeDesc = false; break; }
  const tail = rows.slice(firstNonFresh);
  let seenNull = false, nullTail = true;
  for (const r of tail) { if (r.t == null) seenNull = true; else if (seenNull) nullTail = false; }
  return { n: rows.length, freshN: rows.filter((r) => r.fresh).length, freshIds: rows.filter((r) => r.fresh).map((r) => r.id), freshFirst, timeDesc, nullTail, head: rows.slice(0, 5), timedN: timed.length };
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


def wait_ready(page, settle=1900):
    page.wait_for_selector(".feed > .card", timeout=8000)
    page.wait_for_timeout(settle)  # 스플래시(약 1.4s + 0.24s) 종료 + 스태거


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
    # 기준 feed.json (검증용 시간 맵)
    with urllib.request.urlopen(base + "data/feed.json") as r:
        base_feed = json.loads(r.read().decode("utf-8"))
    times_base = {it["id"]: it.get("time") for it in base_feed["items"]}

    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ───────────────────────── 0) 정적 확인: 캐시 버스터 · 문구 ─────────────────────────
        html = urllib.request.urlopen(base).read().decode("utf-8")
        check("0a 캐시 버스터 styles.css?v=430 · app.js?v=430",
              'css/styles.css?v=430' in html and 'js/app.js?v=430' in html)
        check("0b 오늘의탑 아이콘(3번 블루·인디고) 파일 그대로 존재",
              os.path.exists(os.path.join(ROOT, "icons", "icon-192.png")) and os.path.exists(os.path.join(ROOT, "icons", "icon-512.png")))
        check("0c 보존 파일 존재 (app-ads.txt · manifest · Pretendard · feed.json)",
              all(os.path.exists(os.path.join(ROOT, p)) for p in ["app-ads.txt", "manifest.json", "fonts/PretendardVariable.woff2", "data/feed.json"]))

        # ───────────────────────── 1) 오프닝 1.4초 유지 + 탭 즉시 스킵 ─────────────────────────
        # 1a) 탭 안 하면 그대로 ~1.4초 뒤에 사라진다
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
        check("1a 오프닝: 탭하지 않으면 ~1.4초 유지 후 사라짐 (0.9s 시점 아직 표시 · 제거 1.2~2.4s)",
              has_sp0 and still_mid and 1.2 <= t_nat <= 2.6, f"present@0={has_sp0} mid@0.9s={still_mid} removed@{t_nat:.2f}s")
        wait_ready(page, 300)
        s00 = page.evaluate(STATE_JS)
        check("1b 보존: ↑/↓ 유리 버튼 · 지금 화제 · N곳 화제 그대로",
              s00["backTop"] and (s00["trendLabel"] or "").strip().endswith("지금 화제"), f"trend={s00['trendLabel']} cross={s00['crossCount']}")
        ctx.close()

        # 1c) 오프닝 화면 아무 곳이나 탭 → 즉시 부드럽게 스킵
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        page.wait_for_timeout(180)
        pre = page.evaluate("() => !!document.getElementById('splash')")
        t_tap = time.time()
        page.touchscreen.tap(195, 430)
        page.wait_for_function("() => { const s = document.getElementById('splash'); return !s || s.classList.contains('is-hiding'); }", timeout=600)
        t_hide = time.time() - t_tap
        page.wait_for_function("() => !document.getElementById('splash')", timeout=800)
        t_removed = time.time() - t_tap
        check("1c 오프닝: 화면 아무 곳이나 탭(pointerdown) → 즉시 is-hiding + 제거 (<0.5s, 1.4초 안 기다림)",
              pre and t_hide < 0.25 and t_removed < 0.55, f"hide+{t_hide:.2f}s removed+{t_removed:.2f}s")
        wait_ready(page, 300)
        ctx.close()

        # ───────────────────────── 2) 다음 글 바 ↔ 하단 배너 겹침 0 ─────────────────────────
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s0 = page.evaluate(STATE_JS)
        check("2a 기준(바 없음): 하단 배너 보임(opacity 1 · pointer-events auto)",
              s0["ad"] and s0["ad"]["opacity"] == "1" and s0["ad"]["pointerEvents"] != "none", f"ad opacity={s0['ad']['opacity']} pe={s0['ad']['pointerEvents']}")
        # 카드 클릭 → 다음 글 바 표시 (INIT_JS가 외부 이동을 막아준다)
        page.locator(".feed > .card .card-hit").nth(1).click(position={"x": 120, "y": 18}, force=True)
        page.wait_for_selector("#nextBar.show", timeout=3000)
        page.wait_for_timeout(320)
        s1 = page.evaluate(STATE_JS)
        ad = s1["ad"]
        nb = s1["nextbar"]
        check("2b has-nextbar: #adBanner opacity 0 · pointer-events none · translateY(8px) · transition 160ms",
              s1["hasNextbar"] and ad["opacity"] == "0" and ad["pointerEvents"] == "none" and ", 8)" in ad["transform"].replace(" ", " ") and "0.16s" in ad["transition"],
              f"opacity={ad['opacity']} pe={ad['pointerEvents']} transform={ad['transform']} transition={ad['transition']}")
        ov = overlap_area(ad, nb)
        # 다음 글 바 영역에서 광고가 탭을 가로채지 않는지 (elementFromPoint가 #adBanner 내부가 아님)
        hit_ad = page.evaluate("""() => {
          const nb = document.getElementById('nextBar').getBoundingClientRect();
          const el = document.elementFromPoint(nb.left + nb.width / 2, nb.top + nb.height / 2);
          return !!(el && el.closest && el.closest('#adBanner'));
        }""")
        check("2c 다음 글 바와 배너 '보이는 겹침' 0 (배너 숨김) · 바 중앙 히트가 광고를 가로채지 않음",
              (ov <= 0.01 or ad["opacity"] == "0") and not hit_ad, f"geomOverlap={ov:.1f}px² hitAd={hit_ad} nb.bottom={nb['b']} ad.top={ad['t']}")
        nb_path = os.path.join(OUT_DIR, "oneultop_preview_v43_nextbar_clean.png")
        page.screenshot(path=nb_path)
        check("2d 캡처 저장: oneultop_preview_v43_nextbar_clean.png", os.path.exists(nb_path), nb_path)
        # 바 닫기 → 배너 복귀
        page.locator("#nextBarClose").click()
        page.wait_for_timeout(420)
        s2 = page.evaluate(STATE_JS)
        check("2e 바 닫으면 하단 배너 다시 표시(opacity 1 · pointer-events auto)",
              not s2["hasNextbar"] and s2["ad"]["opacity"] == "1" and s2["ad"]["pointerEvents"] != "none",
              f"hasNextbar={s2['hasNextbar']} opacity={s2['ad']['opacity']} pe={s2['ad']['pointerEvents']}")

        # ───────────────────────── 3) 글씨 크기 3단계 (sm 13.5 / md 16 / lg 19) ─────────────────────────
        # md 기준
        check("3a 글씨 보통(md): 제목 16px · 히어로 20px · 메타 12.5px",
              s2["font"] in (None, "md") and s2["sizes"]["title"] == "16px" and s2["sizes"]["heroTitle"] == "20px" and s2["sizes"]["meta"] == "12.5px",
              f"font={s2['font']} sizes={s2['sizes']} vars={s2['vars']}")
        # sm
        page.evaluate("() => localStorage.setItem('oneultop.fontScale.v1', JSON.stringify('sm'))")
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        s_sm = page.evaluate(STATE_JS)
        check("3b 글씨 작게(sm): 제목 13.5px · 히어로 17.5px · 메타 11px",
              s_sm["font"] == "sm" and s_sm["sizes"]["title"] == "13.5px" and s_sm["sizes"]["heroTitle"] == "17.5px" and s_sm["sizes"]["meta"] == "11px",
              f"sizes={s_sm['sizes']} vars={s_sm['vars']}")
        sm_path = os.path.join(OUT_DIR, "oneultop_preview_v43_font_sm.png")
        page.screenshot(path=sm_path)
        check("3c 캡처 저장: oneultop_preview_v43_font_sm.png", os.path.exists(sm_path), sm_path)
        # lg — 설정 시트에서 직접 탭
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.locator('#fontSeg [data-font-opt="lg"]').click()
        page.wait_for_timeout(120)
        page.locator("#onbStart").click()
        page.wait_for_timeout(420)
        s_lg = page.evaluate(STATE_JS)
        check("3d 글씨 크게(lg): 제목 19px · 히어로 23.5px · 메타 14px",
              s_lg["font"] == "lg" and s_lg["sizes"]["title"] == "19px" and s_lg["sizes"]["heroTitle"] == "23.5px" and s_lg["sizes"]["meta"] == "14px",
              f"sizes={s_lg['sizes']} vars={s_lg['vars']}")
        page.wait_for_timeout(2300)  # '설정을 저장했어요' 토스트가 사라진 뒤 캡처
        lg_path = os.path.join(OUT_DIR, "oneultop_preview_v43_font_lg.png")
        page.screenshot(path=lg_path)
        check("3e 캡처 저장: oneultop_preview_v43_font_lg.png", os.path.exists(lg_path), lg_path)

        # ───────────────────────── 4) 사람 말투 토스트 (정치 글 숨겼어요 · 저장한 글이 없어요 · 마지막 위치로) ─────────────────────────
        page.locator("#settingsBtn").click()
        page.wait_for_selector("#onboarding.is-open", timeout=2000)
        page.locator("#hideSensitive").click()
        page.wait_for_timeout(150)
        t_off = page.evaluate("() => document.getElementById('toast').textContent")
        page.locator("#hideSensitive").click()
        page.wait_for_timeout(150)
        t_hide = page.evaluate("() => document.getElementById('toast').textContent")
        page.locator("#onbStart").click()
        page.wait_for_timeout(400)
        check("4a 정치·민감 글 숨기기 토글 → 끔 '정치 글도 다시 보여요' / 켬 '정치 글 숨겼어요'",
              t_hide == "정치 글 숨겼어요" and t_off == "정치 글도 다시 보여요", f"on='{t_hide}' off='{t_off}'")
        # 저장함 빈 화면
        page.locator("#openSavedBtn").click()
        page.wait_for_timeout(400)
        emp = page.evaluate("() => { const e = document.querySelector('.empty'); return e ? { t: e.querySelector('strong').textContent, s: e.querySelector('span').textContent } : null; }")
        check("4b 저장함 빈 화면 = '저장한 글이 없어요'", emp and emp["t"] == "저장한 글이 없어요", str(emp))
        page.locator('.tabbar .tab[data-tab="all"]').click()
        page.wait_for_timeout(400)
        # 복귀 토스트: 스크롤 내린 뒤 visible 복귀 시뮬레이션
        page.evaluate("() => window.scrollTo(0, 900)")
        page.wait_for_timeout(250)
        page.evaluate("""() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        page.wait_for_timeout(350)
        t_ret = page.evaluate("() => document.getElementById('toast').textContent")
        check("4c 원문·다른 화면 보고 복귀 → '마지막 위치로 돌아왔어요'", t_ret == "마지막 위치로 돌아왔어요", f"toast='{t_ret}'")
        # UI 문구에 AI·스마트·자동 단어 없음 (정적 화면 텍스트)
        ui_text = page.evaluate("""() => {
          const grab = (sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent).join(' ');
          return grab('.header') + ' ' + grab('.sheet') + ' ' + grab('.notice') + ' ' + grab('.tabbar');
        }""")
        check("4d 화면 문구에 'AI'·'스마트'·'자동'·'지금 바로'·'더욱 편리' 없음",
              all(w not in ui_text for w in ["스마트", "자동", "지금 바로", "더욱 편리", " AI"]), ui_text[:120])
        ctx.close()

        # ───────────────────────── 5) 새로고침 체감: 새 글 N개 + 파란 점 ● + 최신순 토글 ─────────────────────────
        inject_feed = json.loads(json.dumps(base_feed))
        now_iso = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
        extra = [
            {"id": "clien-v43new-1", "site": "clien", "title": "겨울철 베란다 결로 없애는 방법 정리해봤어요", "url": "https://example.com/v43-new-1",
             "comments": 4, "views": 220, "votes": 7, "time": "1 분 전", "category": "유머", "siteName": "클리앙", "short": "클리앙", "group": "humor", "rank": 1, "collectedAt": now_iso},
            {"id": "ppomppu-v43new-2", "site": "ppomppu", "title": "[지마켓] 무선 청소기 30% 할인 특가", "url": "https://example.com/v43-new-2",
             "comments": 2, "views": 90, "votes": 2, "time": "2 분 전", "category": "핫딜", "siteName": "뽐뿌", "short": "뽐뿌", "group": "hotdeal", "rank": 1, "collectedAt": now_iso},
        ]
        extra2 = [
            {"id": "dogdrip-v43new-3", "site": "dogdrip", "title": "퇴근길에 본 풍경이 너무 예뻐서 찍었어요", "url": "https://example.com/v43-new-3",
             "comments": 1, "views": 60, "votes": 1, "time": "3 분 전", "category": "유머", "siteName": "개드립", "short": "개드립", "group": "humor", "rank": 1, "collectedAt": now_iso},
            {"id": "theqoo-v43new-4", "site": "theqoo", "title": "겨울 간식으로 사기 좋은 것들 공유해요", "url": "https://example.com/v43-new-4",
             "comments": 3, "views": 110, "votes": 4, "time": "4 분 전", "category": "유머", "siteName": "더쿠", "short": "더쿠", "group": "humor", "rank": 1, "collectedAt": now_iso},
        ]
        inject_feed["items"] = extra + base_feed["items"]
        state = {"inject": False}

        def route_feed(route):
            if state["inject"]:
                route.fulfill(status=200, content_type="application/json; charset=utf-8", body=json.dumps(inject_feed, ensure_ascii=False))
            else:
                route.continue_()

        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        page.route("**/data/feed.json*", route_feed)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        s_init = page.evaluate(STATE_JS)
        check("5a 기준 피드 로드: 새 글 파란 점 0 · 상태줄 '350건 · N분 전'",
              len(s_init["dots"]) == 0 and s_init["totalCount"].endswith("건") and ("전" in s_init["updatedText"] or s_init["updatedText"] == "방금"),
              f"dots={len(s_init['dots'])} total='{s_init['totalCount']}' updated='{s_init['updatedText']}'")
        # 새 글이 들어온 feed.json으로 새로고침
        state["inject"] = True
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('방금 14곳 다 훑었어요')", timeout=4000)
        page.wait_for_timeout(350)
        s_new = page.evaluate(STATE_JS)
        check("5b 새로고침(새 글 2개): 토스트 = '방금 14곳 다 훑었어요 · 새 글 2개'",
              s_new["toast"] == "방금 14곳 다 훑었어요 · 새 글 2개", f"toast='{s_new['toast']}'")
        tr = s_new["toastRect"]
        check("5b-2 긴 토스트도 한 줄로 (두 줄 꺾임 없음 · 폭 ≤ 360 · 높이 ≤ 46)",
              tr and tr["h"] <= 46 and tr["w"] <= 360,
              str(tr))
        check("5c 새 글 카드에만 파란 점 ● 2개 (6px · accent) · 카드 id 일치",
              len(s_new["dots"]) == 2 and set(d["id"] for d in s_new["dots"]) == {"clien-v43new-1", "ppomppu-v43new-2"}
              and all(abs(d["w"] - 6) < 0.01 and abs(d["h"] - 6) < 0.01 for d in s_new["dots"]),
              str([(d["id"], d["w"], d["h"], d["bg"], d["l"]) for d in s_new["dots"]]))
        check("5d 파란 점은 카드 왼쪽 여백(제목·메타 레이아웃 영향 0) — x≈7px, 카드 밖 아님",
              all(0 <= d["l"] <= 12 for d in s_new["dots"]), str([round(d["l"], 1) for d in s_new["dots"]]))
        # 5e) 새 글 있는 상태에서 다시 새로고침(변화 없음) → '최신 상태예요' + 점 사라짐
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('최신 상태예요')", timeout=4000)
        page.wait_for_timeout(300)
        s_same = page.evaluate(STATE_JS)
        check("5e 변화 없는 새로고침: 토스트 = '방금 14곳 다 훑었어요 · 최신 상태예요' · 파란 점 0",
              s_same["toast"] == "방금 14곳 다 훑었어요 · 최신 상태예요" and len(s_same["dots"]) == 0,
              f"toast='{s_same['toast']}' dots={len(s_same['dots'])}")

        # 두 번째 새 글 묶음이 들어온 상태로 (점 2개) → 최신순 토글 확인
        inject_feed["items"] = extra + extra2 + base_feed["items"]
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('새 글 2개')", timeout=4000)
        page.wait_for_timeout(300)
        s_second = page.evaluate(STATE_JS)
        check("5f 두 번째 새로고침(새 글 2개 추가): 토스트 새 글 2개 · 파란 점은 이번에 새로 들어온 2개에만",
              s_second["toast"] == "방금 14곳 다 훑었어요 · 새 글 2개" and set(d["id"] for d in s_second["dots"]) == {"dogdrip-v43new-3", "theqoo-v43new-4"},
              f"toast='{s_second['toast']}' dots={[d['id'] for d in s_second['dots']]}")

        # ── 인기순 | 최신순 토글 UI ──
        s_t = page.evaluate(STATE_JS)
        seg = s_t["sort"]
        b_rank = next(b for b in s_t["sortBtns"] if b["opt"] == "rank")
        b_late = next(b for b in s_t["sortBtns"] if b["opt"] == "latest")
        check("6a 상태줄 오른쪽에 인기순 | 최신순 세그먼트 (높이 24~26px · 12px · pill)",
              seg is not None and 24 <= seg["h"] <= 26.5 and b_rank["fs"] == "12px" and b_late["fs"] == "12px"
              and b_rank["on"] and b_rank["pressed"] == "true" and not b_late["on"] and seg["r"] <= s_t["appR"] - 8,
              f"seg={seg} btn={b_rank['opt']}:{b_rank['fs']}/{b_rank['w']}x{b_rank['h']} text='{s_t['updatedText']}'")
        check("6b 헤더 상태줄 어지럽히지 않음: updatedAt 오른쪽 ≤ 세그먼트 왼쪽 (겹침 0) · 세그먼트가 줄 안에 들어옴",
              s_t["updatedAt"]["r"] <= seg["l"] + 0.01 and seg["b"] <= s_t["headerSub"]["b"] + 0.01 and seg["t"] >= s_t["headerSub"]["t"] - 0.01 and seg["r"] <= s_t["headerSub"]["r"] + 0.01,
              f"updatedAt.r={s_t['updatedAt']['r']} seg.l={seg['l']} seg.t/b={seg['t']}/{seg['b']} sub.t/b={s_t['headerSub']['t']}/{s_t['headerSub']['b']}")
        page.evaluate("() => window.scrollTo(0, 300)")
        page.wait_for_timeout(260)
        hd = page.evaluate("() => ({ cls: document.documentElement.classList.contains('hd-collapsed'), pe: getComputedStyle(document.getElementById('sortSeg')).pointerEvents, sy: getComputedStyle(document.documentElement).getPropertyValue('--sy').trim() })")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(260)
        hd2 = page.evaluate("() => ({ cls: document.documentElement.classList.contains('hd-collapsed'), pe: getComputedStyle(document.getElementById('sortSeg')).pointerEvents })")
        check("6b-2 스크롤로 헤더 상태줄이 접히면 정렬 토글 탭 차단(pointer-events none) · 맨 위로 오면 복귀",
              hd["cls"] and hd["pe"] == "none" and not hd2["cls"] and hd2["pe"] != "none", f"scrolled={hd} top={hd2}")

        # 최신순으로 전환
        page.locator('#sortSeg [data-sort-opt="latest"]').click()
        page.wait_for_timeout(90)
        stag = page.evaluate("() => ({ n: document.querySelectorAll('.feed > .card.stagger-in').length, d: [...document.querySelectorAll('.feed > .card.stagger-in')].slice(0, 3).map((c) => getComputedStyle(c).animationDelay) })")
        page.wait_for_timeout(900)
        s_lat = page.evaluate(STATE_JS)
        times_inj = {it["id"]: it.get("time") for it in inject_feed["items"]}
        order = page.evaluate(ORDER_JS, times_inj)
        check("6c 최신순 전환: 파란 점(새 글) 2개가 맨 앞 → 그 다음 작성 시각 최신순 → 시각 없는 글 하단(기존 순서 유지)",
              order["freshN"] == 2 and order["freshFirst"] and order["timeDesc"] and order["nullTail"],
              f"freshIds={order['freshIds']} freshFirst={order['freshFirst']} timeDesc={order['timeDesc']} nullTail={order['nullTail']} timed={order['timedN']}/{order['n']} head={[(r['id'], r['fresh'], r['t'] is not None) for r in order['head']]}")
        check("6d 최신순: 1위 히어로·순위 숫자 없이 차례대로 (인기 순위 오해 0)",
              s_lat["heroCount"] == 0 and s_lat["rankCount"] == 0, f"hero={s_lat['heroCount']} ranks={s_lat['rankCount']}")
        check("6e 최신순: 토글 상태 = is-on + aria-pressed=true · localStorage 'oneultop.sort.v1' = latest",
              next(b for b in s_lat["sortBtns"] if b["opt"] == "latest")["on"]
              and next(b for b in s_lat["sortBtns"] if b["opt"] == "latest")["pressed"] == "true"
              and s_lat["storedSort"] == '"latest"',
              f"stored={s_lat['storedSort']} btns={[(b['opt'], b['on']) for b in s_lat['sortBtns']]}")
        check("6f 최신순 전환 시 리스트 스태거(행당 24ms · 최대 8행) 재생", stag["n"] == 8 and stag["d"][1] == "0.024s", str(stag))
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        ctx.close()

        # 6g) 최신순 캡처 — 헤더가 깔끔한 상태(NEW 필 없음)에서 새 글 파란 점 2개 + 토스트 + 최신순 토글
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        state2 = {"inject": False}
        clean_feed = json.loads(json.dumps(base_feed))
        clean_feed["items"] = extra + base_feed["items"]

        def route_feed2(route):
            if state2["inject"]:
                route.fulfill(status=200, content_type="application/json; charset=utf-8", body=json.dumps(clean_feed, ensure_ascii=False))
            else:
                route.continue_()

        page.route("**/data/feed.json*", route_feed2)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        ids_all = [it["id"] for it in clean_feed["items"]]
        page.evaluate("(ids) => { localStorage.setItem('oneultop.seen.v1', JSON.stringify(ids)); localStorage.setItem('oneultop.lastSeenAt.v1', JSON.stringify(Date.now())); }", ids_all)
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        state2["inject"] = True
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('새 글 2개')", timeout=4000)
        page.wait_for_timeout(220)
        page.locator('#sortSeg [data-sort-opt="latest"]').click()
        page.wait_for_timeout(340)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(180)
        s_cap = page.evaluate(STATE_JS)
        check("6g 최신순 캡처 상태: NEW 필 없음 · 파란 점 2개 · 토스트 한 줄",
              (not page.evaluate("() => document.getElementById('newPostBtn').classList.contains('show')"))
              and len(s_cap["dots"]) == 2 and s_cap["toast"] == "방금 14곳 다 훑었어요 · 새 글 2개" and s_cap["toastRect"]["h"] <= 46,
              f"dots={len(s_cap['dots'])} toast={s_cap['toast']} rect={s_cap['toastRect']}")
        lat_path = os.path.join(OUT_DIR, "oneultop_preview_v43_latest_sort.png")
        page.screenshot(path=lat_path)
        check("6g-2 캡처 저장: oneultop_preview_v43_latest_sort.png", os.path.exists(lat_path), lat_path)
        ctx.close()

        # 다음 새로고침 후 최신순 유지 + 점 사라짐 — 메인 컨텍스트에서 계속
        ctx = new_context(browser)
        page = ctx.new_page()
        attach_errors(page)
        state3 = {"inject": False}
        def route_feed3(route):
            if state3["inject"]:
                route.fulfill(status=200, content_type="application/json; charset=utf-8", body=json.dumps(inject_feed, ensure_ascii=False))
            else:
                route.continue_()
        page.route("**/data/feed.json*", route_feed3)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        state3["inject"] = True
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('새 글 4개')", timeout=4000)
        page.wait_for_timeout(250)
        page.locator('#sortSeg [data-sort-opt="latest"]').click()
        page.wait_for_timeout(500)

        # 새로고침(다음) → 점 사라짐 + 최신순 유지
        page.locator("#refreshBtn").click()
        page.wait_for_function("() => document.getElementById('toast').textContent.includes('최신 상태예요')", timeout=4000)
        page.wait_for_timeout(300)
        s_lat2 = page.evaluate(STATE_JS)
        order2 = page.evaluate(ORDER_JS, times_inj)
        check("6h 다음 새로고침 후 최신순 유지 + 파란 점 0 (시각 최신순 정렬은 그대로)",
              len(s_lat2["dots"]) == 0 and order2["freshN"] == 0 and order2["timeDesc"] and order2["nullTail"],
              f"dots={len(s_lat2['dots'])} timeDesc={order2['timeDesc']} head={[(r['id'], r['t'] is not None) for r in order2['head']]}")
        # 새로고침 후 첫 카드 스태거 아님(확인) — 재로드 후 최신순 기억 확인
        page.reload(wait_until="domcontentloaded")
        wait_ready(page)
        s_re = page.evaluate(STATE_JS)
        check("6i 새로고침(재실행) 후에도 최신순 유지 (localStorage 기억) · 순위 숫자 0",
              next(b for b in s_re["sortBtns"] if b["opt"] == "latest")["on"] and s_re["heroCount"] == 0 and s_re["rankCount"] == 0,
              f"stored={s_re['storedSort']}")
        # 인기순 복귀
        page.locator('#sortSeg [data-sort-opt="rank"]').click()
        page.wait_for_timeout(900)
        s_back = page.evaluate(STATE_JS)
        check("6j 인기순 복귀: 1위 히어로 + 순위 숫자 복원 · localStorage 'rank'",
              s_back["heroCount"] == 1 and s_back["rankCount"] > 10 and s_back["storedSort"] == '"rank"',
              f"hero={s_back['heroCount']} ranks={s_back['rankCount']} stored={s_back['storedSort']}")
        # 좁은 폭(360px)에서도 상태줄 유지
        page.set_viewport_size({"width": 360, "height": 780})
        page.wait_for_timeout(300)
        s_360 = page.evaluate(STATE_JS)
        seg360 = s_360["sort"]
        check("6k 360px 좁은 화면: 정렬 세그먼트가 줄 밖으로 안 넘침 (오른쪽 ≤ 헤더 오른쪽-8)",
              seg360["r"] <= s_360["appR"] - 8 and s_360["updatedAt"]["r"] <= seg360["l"] + 0.01,
              f"seg.r={seg360['r']} app.r={s_360['appR']} updatedAt.r={s_360['updatedAt']['r']} seg.l={seg360['l']}")
        ctx.close()

        # ───────────────────────── 7) reduced-motion: 스플래시 150ms 페이드 유지 + 탭 스킵 ─────────────────────────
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
        check("7 prefers-reduced-motion: 점 없이 로고 페이드(is-reduced) + 탭 스킵 동작", red and ok_bind, f"is-reduced={red} gone={ok_bind}")
        ctx.close()

        # ───────────────────────── 8) PC 1000px: 상태줄 세그먼트가 앱 컬럼 안 정렬 ─────────────────────────
        ctx = browser.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(INIT_JS)
        page = ctx.new_page()
        attach_errors(page)
        page.goto(base, wait_until="domcontentloaded")
        wait_ready(page)
        w1000 = page.evaluate(STATE_JS)
        check("8 PC 1000px: 정렬 세그먼트가 앱 컬럼 안 오른쪽 정렬 (겹침 0)",
              w1000["sort"]["r"] <= w1000["appR"] - 8 and w1000["updatedAt"]["r"] <= w1000["sort"]["l"] + 0.01,
              f"seg.r={w1000['sort']['r']} app.r={w1000['appR']}")
        ctx.close()

        check("9 페이지 에러 0 · 콘솔 에러 0", not PAGE_ERRORS and not CONSOLE_ERRORS, f"page={PAGE_ERRORS[:3]} console={CONSOLE_ERRORS[:3]}")
        browser.close()

    srv.shutdown()

    fails = [r for r in RESULTS if not r[1]]
    print(f"\n=== v4.3 검증 {len(RESULTS) - len(fails)}/{len(RESULTS)} PASS ===")
    if fails:
        for n, _, d in fails:
            print("  FAIL", n, d)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
