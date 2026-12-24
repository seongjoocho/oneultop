#!/usr/bin/env python3
"""오늘의탑 v3.2 미리보기 캡처 + 동작 검증 (390×844 @2x).

v3.2 신규 4종:
  1) 관심 키워드 <mark> 하이라이트 + 차단(뮤트) 키워드 숨김  (XSS 안전 포함)
  2) 읽은 글 흐리게 + '읽음' 표식 + 기록 초기화 (최대 500개 유지)
  3) 이어보기 — 탭/커뮤니티 칩별 스크롤 위치 저장·복원
  4) 글씨 크기 3단계 (작게/보통/크게) + 실제 px 변화
v3.1 회귀: 8곳 칩 · ⚡ N곳 동시 배지 · 지금 동시 화제 · 좌우 스와이프 · 정치 숨기기 · 가로 넘침 0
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
PORT = 8795
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


SWIPE_JS = """async ({dx, dy, sel}) => {
  const target = sel === 'chips' ? document.querySelector('.chips-wrap') : sel === 'btn' ? document.querySelector('.feed .act-btn') : (document.querySelectorAll('.feed > .card')[1]?.querySelector('.card-hit') || document.querySelector('.feed > .card'));
  const r = target.getBoundingClientRect();
  const cx = r.left + Math.max(20, Math.min(r.width - 20, r.width / 2));
  const cy = r.top + r.height / 2;
  const fire = (type, x, y, active) => {
    const t = new Touch({identifier: 31, target, clientX: x, clientY: y});
    target.dispatchEvent(new TouchEvent(type, {touches: active ? [t] : [], targetTouches: active ? [t] : [], changedTouches: [t], bubbles: true, cancelable: true}));
  };
  fire('touchstart', cx, cy, true);
  for (let i = 1; i <= 5; i++) fire('touchmove', cx + dx * i / 5, cy + dy * i / 5, true);
  fire('touchend', cx + dx, cy + dy, false);
  await new Promise(r => setTimeout(r, 90));
  const active = document.querySelector('.chip.is-active')?.textContent.trim();
  const anim = document.getElementById('feed').className;
  await new Promise(r => setTimeout(r, 320));
  return {active, anim, chipLeft: document.getElementById('siteChips').scrollLeft};
}"""


def open_settings(page):
    page.click("#settingsBtn")
    page.wait_for_function("document.getElementById('onboarding').classList.contains('is-open')", timeout=3000)
    page.wait_for_timeout(320)


def close_settings(page):
    page.click("#onbStart")
    page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
    page.wait_for_timeout(280)


def add_kw(page, which, text, via="enter"):
    sel = "#kwHighlightInput" if which == "highlight" else "#kwMuteInput"
    if via == "comma":
        page.fill(sel, text + ",")
    else:
        page.fill(sel, text)
        page.press(sel, "Enter")
    page.wait_for_timeout(120)


def storage(page, key):
    return page.evaluate(f"JSON.parse(localStorage.getItem({json.dumps(key)}) || 'null')")


def font_sizes(page):
    return page.evaluate("""() => {
      const fs = (sel) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
      return {
        dataFont: document.documentElement.dataset.font || null,
        normalTitle: fs('.feed > .card:not(.hero) .card-title'),
        heroTitle: fs('.feed > .card.hero .card-title'),
        normalMeta: fs('.feed > .card:not(.hero) .card-meta'),
        heroMeta: fs('.feed > .card.hero .card-meta'),
        stored: JSON.parse(localStorage.getItem('oneultop.fontScale.v1') || 'null'),
      };
    }""")


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    topics = feed["meta"]["crossHot"]["topics"]

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()

            # ══════════════════════════════════════════════════════════════
            # A. 첫 실행 온보딩 → 메인 TOP (v3.1 회귀 + v3.2 기본값)
            # ══════════════════════════════════════════════════════════════
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            dialogs = []
            page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))

            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(400)

            onb = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              return {
                sites: document.querySelectorAll('.onb-site').length,
                extrasHidden: q('#setExtras').hidden,
                sheetTop: Math.round(q('#onbSheet').getBoundingClientRect().top),
                sheetBottom: Math.round(q('#onbSheet').getBoundingClientRect().bottom),
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              };
            }""")
            check("첫 실행 온보딩 8곳", onb["sites"] == 8, str(onb["sites"]))
            check("첫 실행 온보딩에는 설정 확장 숨김", onb["extrasHidden"] is True)
            check("온보딩 시트 화면 안", onb["sheetTop"] >= 0 and onb["sheetBottom"] <= 844, f'{onb["sheetTop"]}-{onb["sheetBottom"]}')
            check("온보딩 가로 넘침 없음", onb["docW"] == onb["winW"], f'{onb["docW"]}/{onb["winW"]}')

            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(250)
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(500)

            top = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const r = (e) => { const b = e.getBoundingClientRect(); return {left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height)}; };
              const cards = [...document.querySelectorAll('.feed > .card')];
              const badges = [...document.querySelectorAll('.card .site-badge')].map(e => e.textContent.trim());
              const cross = [...document.querySelectorAll('.card .cross-chip')].map(e => e.textContent.trim());
              const overlaps = [];
              for (const c of cards) {
                const row = c.querySelector('.hero-top') || c.querySelector('.card-top');
                if (!row) continue;
                const cr = r(c);
                const kids = [...row.children].filter(k => k.getBoundingClientRect().width > 0 && k.getBoundingClientRect().height > 0);
                const rs = kids.map(k => ({cls: k.className, ...r(k)}));
                for (let i = 0; i < rs.length; i++) {
                  if (rs[i].right > cr.right + 1 || rs[i].left < cr.left - 1) overlaps.push({id: c.dataset.id, out: rs[i]});
                  for (let j = i + 1; j < rs.length; j++) {
                    const a = rs[i], b = rs[j];
                    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (ix > 1 && iy > 1) overlaps.push({id: c.dataset.id, a: a.cls, b: b.cls, ix, iy});
                  }
                }
                if (c.scrollWidth > c.clientWidth + 1) overlaps.push({id: c.dataset.id, scrollW: c.scrollWidth, clientW: c.clientWidth});
              }
              const trend = q('.trend-row');
              return {
                chipCount: document.querySelectorAll('.chip').length,
                chipTexts: [...document.querySelectorAll('.chip')].map(e => e.textContent.trim()),
                chipH: Math.round(q('.chip').getBoundingClientRect().height),
                filterCount: q('#filterCount').textContent,
                totalCount: q('#totalCount').textContent,
                updatedAt: q('#updatedAt').textContent,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
                heroCount: document.querySelectorAll('.card.hero').length,
                heroBg: getComputedStyle(q('.card.hero')).backgroundImage.slice(0, 24),
                cards: cards.length,
                hasClien: badges.includes('클리앙'), hasBobae: badges.includes('보배드림'),
                crossCount: cross.length,
                trendChips: trend ? [...trend.querySelectorAll('.trend-chip')].length : null,
                overlaps,
                tabs: [...document.querySelectorAll('.tab')].map(b => ({label: b.querySelector('.tab-label').textContent, svg: !!b.querySelector('.tab-ico svg')})),
                dataFont: document.documentElement.dataset.font || null,
                hasReadTag: document.querySelectorAll('.read-tag').length,
                hasMark: document.querySelectorAll('.kw-mark').length,
              };
            }""")
            check("v3.1 · 커뮤니티 칩 9개(전체+8곳) 순서 유지", top["chipCount"] == 9 and top["chipTexts"] == ["전체", "에펨", "개드립", "루리웹", "더쿠", "네이트판", "뽐뿌", "클리앙", "보배드림"], str(top["chipTexts"]))
            check("v3.1 · 칩 높이 36px 유지", top["chipH"] == 36, str(top["chipH"]))
            check("v3.1 · 가로 스크롤 없음", top["docW"] == top["winW"], f'{top["docW"]}/{top["winW"]}')
            check("v3.1 · 탭 아이콘 SVG 4개 유지", len(top["tabs"]) == 4 and all(t["svg"] for t in top["tabs"]))
            check("v3.1 · 1위 히어로 1장 유지", top["heroCount"] == 1 and "gradient" in top["heroBg"], top["heroBg"])
            check("v3.1 · 클리앙 카드 렌더", top["hasClien"])
            check("v3.1 · 보배드림 카드 렌더", top["hasBobae"])
            check("v3.1 · ⚡ N곳 동시 배지 표시", top["crossCount"] > 0, str(top["crossCount"]))
            check("v3.1 · '지금 동시 화제' 칩 줄 표시", top["trendChips"] == len(topics), f'{top["trendChips"]}/{len(topics)}')
            check("v3.1 · 배지 줄 겹침·넘침 0건", len(top["overlaps"]) == 0, json.dumps(top["overlaps"][:2], ensure_ascii=False))
            check("v3.1 · 헤더 카운트 일치", top["totalCount"] == f'{len(feed["items"])}건', top["totalCount"])
            check("v3.1 · 상대시간 갱신", top["updatedAt"].endswith("갱신"), top["updatedAt"])
            check("v3.2 · 기본 글씨 크기 md", top["dataFont"] == "md", str(top["dataFont"]))
            check("v3.2 · 초기 상태: 하이라이트/읽음 표식 없음", top["hasMark"] == 0 and top["hasReadTag"] == 0, f'marks={top["hasMark"]} read={top["hasReadTag"]}')
            check("v3.2 · 필터 카운트 '표시 N · 숨김 M' 형식", bool(re.match(r"^표시 \d+ · 숨김 \d+$", page.inner_text("#filterCount"))), page.inner_text("#filterCount"))

            base_hidden = int(re.search(r"숨김 (\d+)", page.inner_text("#filterCount")).group(1))
            base_cards = top["cards"]

            top_path = os.path.join(OUT_DIR, "oneultop_preview_top_v32.png")
            page.screenshot(path=top_path)
            print("saved", top_path)

            # ══════════════════════════════════════════════════════════════
            # B. 설정 시트: 구성 + 키워드 추가 (쉼표/엔터) + 글씨 크기 세그먼트
            # ══════════════════════════════════════════════════════════════
            open_settings(page)
            st = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const rect = (e) => e.getBoundingClientRect();
              const seg = [...document.querySelectorAll('#fontSeg [data-font-opt]')].map(b => ({v: b.dataset.fontOpt, t: b.textContent.trim(), on: b.getAttribute('aria-pressed')}));
              return {
                extrasHidden: q('#setExtras').hidden,
                extrasBeforeSites: rect(q('#setExtras')).top < rect(q('#onbSites')).top,
                seg,
                inputs: [!!q('#kwHighlightInput'), !!q('#kwMuteInput'), !!q('#kwHighlightAdd'), !!q('#kwMuteAdd')],
                resetBtn: q('#readResetBtn')?.textContent.trim(),
                desc: q('#onbDesc').innerText,
                sheetScrollable: q('#onbSheet').scrollHeight > q('#onbSheet').clientHeight,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              };
            }""")
            print("SET", json.dumps(st, ensure_ascii=False))
            check("설정 시트: v3.2 섹션 표시 + 커뮤니티 선택 위 배치", st["extrasHidden"] is False and st["extrasBeforeSites"] is True)
            check("설정 시트: 글씨 크기 3단 세그먼트(작게/보통/크게)", [s["v"] for s in st["seg"]] == ["sm", "md", "lg"] and [s["t"] for s in st["seg"]] == ["작게", "보통", "크게"] and [s["on"] for s in st["seg"]] == ["false", "true", "false"], str(st["seg"]))
            check("설정 시트: 키워드 입력·추가 버튼 2쌍 + 읽음 초기화 버튼", all(st["inputs"]) and st["resetBtn"] == "읽음 기록 초기화", str(st["inputs"]))
            check("설정 시트: 가로 넘침 없음", st["docW"] == st["winW"], f'{st["docW"]}/{st["winW"]}')

            # 관심 키워드: 엔터 + 쉼표 추가
            add_kw(page, "highlight", "집게손", "enter")
            add_kw(page, "highlight", "로보락", "comma")
            add_kw(page, "highlight", "mcu", "enter")  # 소문자로 넣어 대소문자 무시 매칭 확인
            # 차단 키워드: 엔터 추가
            add_kw(page, "mute", "학생총회", "enter")

            kw_now = page.evaluate("""() => ({
              hlChips: [...document.querySelectorAll('#kwHighlightChips .kw-chip')].map(c => c.dataset.kw),
              muteChips: [...document.querySelectorAll('#kwMuteChips .kw-chip')].map(c => c.dataset.kw),
              hlInput: document.querySelector('#kwHighlightInput').value,
              muteInput: document.querySelector('#kwMuteInput').value,
            })""")
            check("관심 키워드: 엔터·쉼표로 추가 → 칩 3개", kw_now["hlChips"] == ["집게손", "로보락", "mcu"] and kw_now["hlInput"] == "", str(kw_now))
            check("차단 키워드: 엔터로 추가 → 칩 1개", kw_now["muteChips"] == ["학생총회"] and kw_now["muteInput"] == "", str(kw_now["muteChips"]))
            check("localStorage: oneultop.keywords.highlight.v1 저장", storage(page, "oneultop.keywords.highlight.v1") == ["집게손", "로보락", "mcu"], str(storage(page, "oneultop.keywords.highlight.v1")))
            check("localStorage: oneultop.keywords.mute.v1 저장", storage(page, "oneultop.keywords.mute.v1") == ["학생총회"], str(storage(page, "oneultop.keywords.mute.v1")))

            page.wait_for_timeout(200)
            settings_path = os.path.join(OUT_DIR, "oneultop_preview_settings_v32.png")
            page.screenshot(path=settings_path)
            print("saved", settings_path)

            # ══════════════════════════════════════════════════════════════
            # C. 글씨 크기 3단계 — 실제 폰트 px 변화 + 저장/복원
            # ══════════════════════════════════════════════════════════════
            sizes = {}
            for opt in ["sm", "md", "lg"]:
                page.click(f'#fontSeg [data-font-opt="{opt}"]')
                page.wait_for_timeout(160)
                sizes[opt] = font_sizes(page)
            print("SIZES", json.dumps(sizes, ensure_ascii=False))
            check("글씨 크기: html[data-font] = sm/md/lg 전환", [sizes[k]["dataFont"] for k in ["sm", "md", "lg"]] == ["sm", "md", "lg"])
            check("글씨 크기: 일반 카드 제목 px 증가 (sm<md<lg)", sizes["sm"]["normalTitle"] < sizes["md"]["normalTitle"] < sizes["lg"]["normalTitle"], f'{sizes["sm"]["normalTitle"]} → {sizes["md"]["normalTitle"]} → {sizes["lg"]["normalTitle"]}')
            check("글씨 크기: 히어로 제목 px 증가 (sm<md<lg)", sizes["sm"]["heroTitle"] < sizes["md"]["heroTitle"] < sizes["lg"]["heroTitle"], f'{sizes["sm"]["heroTitle"]} → {sizes["md"]["heroTitle"]} → {sizes["lg"]["heroTitle"]}')
            check("글씨 크기: 메타 px 증가 (sm<md<lg)", sizes["sm"]["normalMeta"] < sizes["md"]["normalMeta"] < sizes["lg"]["normalMeta"] and sizes["sm"]["heroMeta"] < sizes["md"]["heroMeta"] < sizes["lg"]["heroMeta"], f'{sizes["sm"]["normalMeta"]}→{sizes["md"]["normalMeta"]}→{sizes["lg"]["normalMeta"]} / hero {sizes["sm"]["heroMeta"]}→{sizes["md"]["heroMeta"]}→{sizes["lg"]["heroMeta"]}')
            check("글씨 크기: md 기본값 회귀(제목 15.5 / 히어로 17 / 메타 12.5)", sizes["md"]["normalTitle"] == 15.5 and sizes["md"]["heroTitle"] == 17.0 and sizes["md"]["normalMeta"] == 12.5 and sizes["md"]["heroMeta"] == 12.5, json.dumps(sizes["md"]))
            check("글씨 크기: localStorage oneultop.fontScale.v1 저장(lg)", sizes["lg"]["stored"] == "lg", str(sizes["lg"]["stored"]))

            # 크게 상태에서 가로 넘침 0 + 설정 시트 닫기
            lg_over = page.evaluate("""() => ({
              docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              cardsOver: [...document.querySelectorAll('.feed > .card')].filter(c => c.scrollWidth > c.clientWidth + 1).length,
              sheetOver: (() => { const s = document.getElementById('onbSheet'); return s.scrollWidth > s.clientWidth + 1; })(),
            })""")
            check("글씨 크기 '크게': 가로 넘침 0", lg_over["docW"] == lg_over["winW"] and lg_over["cardsOver"] == 0 and not lg_over["sheetOver"], json.dumps(lg_over))
            close_settings(page)

            # 키워드 적용 결과 (하이라이트 + 뮤트)
            page.wait_for_timeout(200)
            kw = page.evaluate("""() => {
              const cards = [...document.querySelectorAll('.feed > .card')];
              const marks = [...document.querySelectorAll('.feed .kw-mark')];
              const titles = cards.map(c => c.querySelector('.card-title'));
              return {
                cards: cards.length,
                filterCount: document.getElementById('filterCount').textContent,
                hasKw: cards.filter(c => c.classList.contains('has-kw')).length,
                marks: marks.length,
                markTexts: marks.map(m => m.textContent),
                markTags: [...new Set(marks.map(m => m.tagName))],
                markBg: marks.length ? getComputedStyle(marks[0]).backgroundImage.slice(0, 30) : '',
                cardsWithMuteWord: titles.filter(t => /학생총회/.test(t.textContent)).length,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              };
            }""")
            print("KW", json.dumps(kw, ensure_ascii=False))
            check("관심 키워드: 제목 <mark> 하이라이트 표시", kw["markTags"] == ["MARK"] and kw["marks"] >= 4 and kw["hasKw"] >= 4, f'marks={kw["marks"]} cards={kw["hasKw"]}')
            check("관심 키워드: '집게손' <mark> 텍스트 일치", kw["markTexts"].count("집게손") >= 2, str(kw["markTexts"][:8]))
            check("관심 키워드: 소문자 'mcu' → 'MCU' 대소문자 무시 매칭", "MCU" in kw["markTexts"], str([t for t in kw["markTexts"] if t.lower() == "mcu"]))
            check("관심 키워드: <mark> 옅은 노랑 형광펜 배경", "gradient" in kw["markBg"], kw["markBg"])
            check("관심 키워드: 카드 강조 틴트(has-kw)", kw["hasKw"] >= 4)
            check("차단 키워드: '학생총회' 글 피드에서 숨김", kw["cardsWithMuteWord"] == 0 and base_cards - kw["cards"] == 4, f'{base_cards} → {kw["cards"]}')
            new_hidden = int(re.search(r"숨김 (\d+)", kw["filterCount"]).group(1))
            check("차단 키워드: 숨김 카운트에 반영 (+4)", new_hidden == base_hidden + 4 and kw["filterCount"].startswith(f'표시 {kw["cards"]} '), f'{kw["filterCount"]} (base {base_hidden})')
            check("키워드 적용 후 가로 넘침 없음", kw["docW"] == kw["winW"], f'{kw["docW"]}/{kw["winW"]}')

            # 저장된 상태로 새로고침 후에도 유지 (읽음/폰트 포함해서 아직 폰트 lg)
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(400)
            persisted = page.evaluate("""() => ({
              dataFont: document.documentElement.dataset.font,
              heroTitle: parseFloat(getComputedStyle(document.querySelector('.card.hero .card-title')).fontSize),
              marks: document.querySelectorAll('.feed .kw-mark').length,
              cards: document.querySelectorAll('.feed > .card').length,
              muteWord: [...document.querySelectorAll('.feed .card-title')].filter(t => /학생총회/.test(t.textContent)).length,
              filterCount: document.getElementById('filterCount').textContent,
            })""")
            check("새로고침 후 글씨 크기·키워드 유지", persisted["dataFont"] == "lg" and persisted["heroTitle"] == 19.5 and persisted["marks"] >= 4 and persisted["cards"] == kw["cards"] and persisted["muteWord"] == 0, json.dumps(persisted, ensure_ascii=False))

            # 설정 시트에서 차단 칩 삭제 → 글 복귀 / 글씨 크기 보통 복귀
            open_settings(page)
            page.click('#kwMuteChips .kw-x')
            page.wait_for_timeout(200)
            page.click('#kwHighlightChips .kw-x >> nth=1')  # '로보락' 삭제
            page.wait_for_timeout(200)
            page.click('#fontSeg [data-font-opt="md"]')
            page.wait_for_timeout(150)
            after_del = page.evaluate("""() => ({
              hlChips: [...document.querySelectorAll('#kwHighlightChips .kw-chip')].map(c => c.dataset.kw),
              muteChips: [...document.querySelectorAll('#kwMuteChips .kw-chip')].map(c => c.dataset.kw),
              hlStore: JSON.parse(localStorage.getItem('oneultop.keywords.highlight.v1') || 'null'),
              muteStore: JSON.parse(localStorage.getItem('oneultop.keywords.mute.v1') || 'null'),
              dataFont: document.documentElement.dataset.font,
              cards: document.querySelectorAll('.feed > .card').length,
            })""")
            check("키워드 칩 삭제: 차단 해제 → 글 4개 복귀 + 저장소 갱신", after_del["muteChips"] == [] and after_del["muteStore"] == [] and after_del["cards"] == base_cards, json.dumps(after_del, ensure_ascii=False))
            check("키워드 칩 삭제: 관심 '로보락' 제거 + 저장소 갱신", after_del["hlChips"] == ["집게손", "mcu"] and after_del["hlStore"] == ["집게손", "mcu"], str(after_del["hlChips"]))
            check("글씨 크기 보통 복귀", after_del["dataFont"] == "md")
            close_settings(page)
            page.wait_for_timeout(200)

            # ══════════════════════════════════════════════════════════════
            # D. 읽은 글 흐리게 + 기록 초기화 (최대 500개)
            # ══════════════════════════════════════════════════════════════
            read_info = page.evaluate("""() => {
              const card = [...document.querySelectorAll('.feed > .card')].find(c => !c.classList.contains('is-read') && !c.classList.contains('hero')) || document.querySelector('.feed > .card');
              const before = {color: getComputedStyle(card.querySelector('.card-title')).color, bg: getComputedStyle(card).backgroundColor};
              const hit = card.querySelector('.card-hit');
              hit.addEventListener('click', (e) => e.preventDefault(), {once: true});
              hit.click();
              const after = {color: getComputedStyle(card.querySelector('.card-title')).color, bg: getComputedStyle(card).backgroundColor};
              return {
                id: card.dataset.id,
                isRead: card.classList.contains('is-read'),
                tag: card.querySelector('.read-tag')?.textContent || null,
                before, after,
                store: JSON.parse(localStorage.getItem('oneultop.read.v1') || 'null'),
              };
            }""")
            print("READ", json.dumps(read_info, ensure_ascii=False))
            check("읽은 글: 클릭한 카드에 is-read + '읽음' 표식", read_info["isRead"] and read_info["tag"] == "읽음", f'id={read_info["id"]}')
            check("읽은 글: 제목 컬러 흐려짐(muted)", read_info["after"]["color"] != read_info["before"]["color"], f'{read_info["before"]["color"]} → {read_info["after"]["color"]}')
            check("localStorage: oneultop.read.v1 기록", isinstance(read_info["store"], list) and read_info["id"] in read_info["store"], str(read_info["store"]))

            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(400)
            after_reload = page.evaluate("""(id) => {
              const card = document.querySelector(`.feed > .card[data-id="${id}"]`);
              return card ? {isRead: card.classList.contains('is-read'), tag: card.querySelector('.read-tag')?.textContent || null} : null;
            }""", read_info["id"])
            check("읽은 글: 새로고침 후에도 흐리게 유지", after_reload and after_reload["isRead"] and after_reload["tag"] == "읽음", str(after_reload))

            # 최대 500개 유지: 가짜 500개 주입 후 하나 더 읽으면 가장 오래된 id가 밀려남
            page.evaluate("""() => {
              const fake = Array.from({length: 500}, (_, i) => 'fake-' + i);
              localStorage.setItem('oneultop.read.v1', JSON.stringify(fake));
            }""")
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(350)
            cap = page.evaluate("""() => {
              const card = document.querySelector('.feed > .card');
              const hit = card.querySelector('.card-hit');
              hit.addEventListener('click', (e) => e.preventDefault(), {once: true});
              hit.click();
              const arr = JSON.parse(localStorage.getItem('oneultop.read.v1') || '[]');
              return {len: arr.length, first: arr[0], last: arr[arr.length - 1], id: card.dataset.id};
            }""")
            check("읽음 기록 최대 500개 유지(오래된 것부터 정리)", cap["len"] == 500 and cap["first"] == "fake-1" and cap["last"] == cap["id"], json.dumps(cap))

            # 설정 시트: 읽음 기록 초기화
            open_settings(page)
            rc = page.inner_text("#readCount")
            page.click("#readResetBtn")
            page.wait_for_timeout(250)
            rd = page.evaluate("""() => ({
              store: JSON.parse(localStorage.getItem('oneultop.read.v1') || 'null'),
              readCards: document.querySelectorAll('.feed > .card.is-read').length,
              readTags: document.querySelectorAll('.feed .read-tag').length,
              count: document.getElementById('readCount').textContent,
              resetDisabled: document.getElementById('readResetBtn').disabled,
            })""")
            check("읽음 기록 초기화: 저장소·표시 모두 제거", rd["store"] == [] and rd["readCards"] == 0 and rd["readTags"] == 0 and rd["count"] == "읽은 글이 없어요", f'before count "{rc}" → {json.dumps(rd, ensure_ascii=False)}')
            close_settings(page)
            page.wait_for_timeout(200)

            # ══════════════════════════════════════════════════════════════
            # E. 이어보기 — 탭/칩별 스크롤 위치 저장·복원
            # ══════════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)

            def go(js):
                page.evaluate(js)
                page.wait_for_timeout(250)
                return page.evaluate("Math.round(window.scrollY)")

            y_all = go("window.scrollTo(0, 1200)")
            # 처음 보는 칩 → 맨 위
            y_dog_first = page.evaluate("() => { document.querySelector('.chip[data-site=dogdrip]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            y_dog_set = go("window.scrollTo(0, 400)")
            y_dog = page.evaluate("Math.round(window.scrollY)")
            back_all = page.evaluate("() => { document.querySelector('.chip[data-site=all]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            back_dog = page.evaluate("() => { document.querySelector('.chip[data-site=dogdrip]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            print("SCROLL chips", y_all, y_dog_first, y_dog, y_dog_set, back_all, back_dog)
            check("커뮤니티 칩: 처음 보는 칩은 맨 위부터", 0 <= y_dog_first <= 2, str(y_dog_first))
            check("커뮤니티 칩: '전체'로 복귀 → 이전 스크롤 1200 복원", abs(back_all - 1200) <= 2, str(back_all))
            check("커뮤니티 칩: '개드립'으로 재복귀 → 이전 스크롤 복원", abs(back_dog - y_dog) <= 2 and y_dog > 100, f'{back_dog} vs {y_dog}')

            # 탭 전환 복원 (칩은 '전체'로 돌려놓고 시작)
            page.evaluate("document.querySelector('.chip[data-site=all]').click(); window.scrollTo(0, 1200)")
            page.wait_for_timeout(250)
            y_all = go("window.scrollTo(0, 1200)")
            y_humor_first = page.evaluate("() => { document.querySelector('[data-tab=humor]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            page.evaluate("window.scrollTo(0, 520)")
            page.wait_for_timeout(200)
            y_humor = page.evaluate("Math.round(window.scrollY)")
            # 전체 탭으로 돌아오면 '전체 | all'의 1200이 복원돼야 함
            back_tab_all = page.evaluate("() => { document.querySelector('[data-tab=all]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            back_tab_humor = page.evaluate("() => { document.querySelector('[data-tab=humor]').click(); return Math.round(window.scrollY); }")
            page.wait_for_timeout(200)
            check("탭 전환: 처음 보는 탭은 맨 위부터", 0 <= y_humor_first <= 2, str(y_humor_first))
            check("탭 전환: '전체 TOP' 복귀 → 이전 스크롤 복원(1200)", abs(back_tab_all - 1200) <= 2, str(back_tab_all))
            check("탭 전환: '유머·썰' 재복귀 → 이전 스크롤 복원", abs(back_tab_humor - y_humor) <= 2 and y_humor > 100, f'{back_tab_humor} vs {y_humor}')
            page.click('[data-tab="all"]')
            page.wait_for_timeout(200)

            # 앱으로 복귀(pageshow persisted) · visibilitychange → 현재 위치 유지
            page.evaluate("window.scrollTo(0, 800)")
            page.wait_for_timeout(200)
            page.evaluate("window.dispatchEvent(new Event('pagehide')); window.scrollTo(0, 0)")
            page.wait_for_timeout(120)
            page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
            page.wait_for_timeout(250)
            y_pageshow = page.evaluate("Math.round(window.scrollY)")
            check("pageshow 복귀(외부 링크에서 앱으로): 보던 스크롤 800 유지", abs(y_pageshow - 800) <= 2, str(y_pageshow))

            page.evaluate("""() => {
              Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
              document.dispatchEvent(new Event('visibilitychange'));
              window.scrollTo(0, 0);
            }""")
            page.wait_for_timeout(120)
            page.evaluate("""() => {
              Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'visible'});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(250)
            y_vis = page.evaluate("Math.round(window.scrollY)")
            check("visibilitychange 복귀: 보던 스크롤 800 유지", abs(y_vis - 800) <= 2, str(y_vis))

            # '새 글 N개' 배지 클릭 시에만 맨 위로
            page.evaluate("document.getElementById('newPostBtn').click()")
            page.wait_for_timeout(900)
            y_newpill = page.evaluate("Math.round(window.scrollY)")
            check("'새 글 N개' 배지 클릭 → 맨 위로 이동", y_newpill <= 2, str(y_newpill))

            # ══════════════════════════════════════════════════════════════
            # F. v3.1 회귀: 정치·민감 숨기기 · 좌우 스와이프 · 핫딜 · 북마크
            # ══════════════════════════════════════════════════════════════
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(200)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            before_cnt = page.evaluate("document.querySelectorAll('.feed > .card').length")
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(300)
            off = page.evaluate("""() => ({
              cards: document.querySelectorAll('.feed > .card').length,
              filterCount: document.getElementById('filterCount').textContent,
              marks: document.querySelectorAll('.feed .kw-mark').length,
            })""")
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(250)
            check("v3.1 · 정치·민감 숨기기 끄면 숨김 글이 보임", off["cards"] > before_cnt, f'{before_cnt} → {off["cards"]} · {off["filterCount"]}')
            check("정치 숨기기 끄면 '숨김' 카운트 사라짐(뮤트 없음)", "숨김" not in off["filterCount"], off["filterCount"])

            s_next = page.evaluate(SWIPE_JS, {"dx": -120, "dy": 8, "sel": "card"})
            check("v3.1 · 왼쪽 스와이프 → 다음 칩(에펨) + 슬라이드 인", s_next["active"] == "에펨" and "slide-next" in s_next["anim"], str(s_next))
            s_prev = page.evaluate(SWIPE_JS, {"dx": 120, "dy": -8, "sel": "card"})
            check("v3.1 · 오른쪽 스와이프 → 이전 칩(전체) + 슬라이드 인", s_prev["active"] == "전체" and "slide-prev" in s_prev["anim"], str(s_prev))
            s_vert = page.evaluate(SWIPE_JS, {"dx": 20, "dy": 140, "sel": "card"})
            check("v3.1 · 세로 스크롤은 칩 전환 안 함", s_vert["active"] == "전체", str(s_vert))
            s_chips = page.evaluate(SWIPE_JS, {"dx": -140, "dy": 0, "sel": "chips"})
            check("v3.1 · 칩 바 가로 스크롤 영역은 전환 안 함", s_chips["active"] == "전체", str(s_chips))
            s_btn = page.evaluate(SWIPE_JS, {"dx": -140, "dy": 0, "sel": "btn"})
            check("v3.1 · 버튼 위에서 시작한 터치는 제외", s_btn["active"] == "전체", str(s_btn))

            page.evaluate("document.querySelector('.chip[data-site=bobaedream]').click()")
            page.wait_for_timeout(350)
            s_end = page.evaluate(SWIPE_JS, {"dx": -120, "dy": 0, "sel": "card"})
            check("v3.1 · 마지막 칩에서 다음 스와이프는 그대로", s_end["active"] == "보배드림", str(s_end))
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(300)

            page.click('[data-tab="hotdeal"]')
            page.wait_for_timeout(300)
            hd = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, active: document.querySelector('.tab.is-active .tab-label').textContent})")
            check("v3.1 · 핫딜 탭 전환 유지", hd["active"] == "핫딜" and hd["cards"] > 0, str(hd))
            page.click('[data-tab="all"]')
            page.wait_for_timeout(250)
            page.locator(".card .bm-btn").first.click()
            page.wait_for_timeout(250)
            bm = page.evaluate("() => ({n: document.getElementById('savedBadge').textContent, hidden: document.getElementById('savedBadge').hidden})")
            check("v3.1 · 북마크 저장 유지", bm["n"] == "1" and not bm["hidden"], str(bm))

            # 읽은 카드(북마크 버튼 클릭은 읽음 아님) 확인
            not_read = page.evaluate("document.querySelectorAll('.feed > .card.is-read').length")
            check("북마크·공유 버튼 클릭은 '읽음'으로 기록되지 않음", not_read == 0, str(not_read))

            ctx.close()

            # ══════════════════════════════════════════════════════════════
            # G. XSS 안전성: 악성 제목 + 악성 키워드가 DOM/스크립트를 실행하지 않음
            # ══════════════════════════════════════════════════════════════
            xctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            xpage = xctx.new_page()
            xss_feed = {
                "meta": {
                    "schema": 3,
                    "updatedAt": feed["meta"]["updatedAt"],
                    "sites": [{"id": "fmkorea", "name": "에펨코리아", "short": "에펨"}, {"id": "dogdrip", "name": "개드립", "short": "개드립"}],
                    "crossHot": {"topics": []},
                },
                "items": [
                    {"id": "xss-1", "site": "fmkorea", "rank": 1, "short": "에펨", "title": '<img src=x onerror="window.__xss=1"> 집게손 테스트 <script>window.__xss=2</script>', "url": "https://example.com/1", "comments": 12, "views": 345},
                    {"id": "xss-2", "site": "dogdrip", "rank": 1, "short": "개드립", "title": '괄호(테스트) [x] 집게손 <b>bold</b> & "따옴표"', "url": "https://example.com/2", "comments": 3},
                    {"id": "xss-3", "site": "fmkorea", "rank": 2, "short": "에펨", "title": '<svg onload="window.__xss=3"> 집게손 &amp; C++', "url": "https://example.com/3", "comments": 1},
                ],
            }
            xctx.route("**/data/feed.json*", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps(xss_feed, ensure_ascii=False)))

            xpage.goto(f"{base}/", wait_until="domcontentloaded")
            xpage.wait_for_selector(".card")
            xpage.evaluate("""() => {
              localStorage.clear();
              localStorage.setItem('oneultop.onboarded.v1', JSON.stringify({done: true}));
              localStorage.setItem('oneultop.keywords.highlight.v1', JSON.stringify(['집게손', '<img src=x onerror="window.__xss=1">', '(', 'C++', '없는단어']));
            }""")
            xpage.reload(wait_until="networkidle")
            xpage.wait_for_selector(".card")
            xpage.wait_for_timeout(500)

            xr = xpage.evaluate("""() => {
              const feedEl = document.getElementById('feed');
              return {
                xss: window.__xss ?? null,
                imgs: feedEl.querySelectorAll('img').length,
                scripts: feedEl.querySelectorAll('script').length,
                bolds: feedEl.querySelectorAll('b').length,
                onloads: feedEl.querySelectorAll('[onload]').length,
                onerrors: feedEl.querySelectorAll('[onerror]').length,
                svgsInMark: feedEl.querySelectorAll('.kw-mark svg, .kw-mark img, .kw-mark script').length,
                marks: feedEl.querySelectorAll('.kw-mark').length,
                markTexts: [...feedEl.querySelectorAll('.kw-mark')].map(m => m.textContent),
                heroTitleText: document.querySelector('.card.hero .card-title').textContent,
                heroHasMark: !!document.querySelector('.card.hero .card-title .kw-mark'),
                cards: document.querySelectorAll('.feed > .card').length,
              };
            }""")
            print("XSS", json.dumps(xr, ensure_ascii=False))
            check("XSS · 악성 제목이 실행되지 않음(window.__xss 없음)", xr["xss"] is None, str(xr["xss"]))
            check("XSS · 피드에 img/script/b/on* 요소 0", xr["imgs"] == 0 and xr["scripts"] == 0 and xr["bolds"] == 0 and xr["onloads"] == 0 and xr["onerrors"] == 0, json.dumps({k: xr[k] for k in ["imgs", "scripts", "bolds", "onloads", "onerrors"]}))
            check("XSS · <mark> 안에도 태그 주입 0", xr["svgsInMark"] == 0)
            check("XSS · 악성 문자열은 텍스트로 이스케이프되어 표시", '<img src=x onerror="window.__xss=1">' in xr["heroTitleText"] and xr["heroHasMark"] and xr["marks"] >= 3, str(xr["markTexts"][:10]))
            check("XSS · 정규식 특수문자 키워드 '(' 도 안전하게 매칭", "(" in xr["markTexts"] and "C++" in xr["markTexts"], str(xr["markTexts"]))

            # 악성 키워드를 설정 시트 입력으로 추가 → 칩에도 태그 주입 0
            open_settings(xpage)
            add_kw(xpage, "highlight", '<svg onload="window.__xss=4">', "enter")
            add_kw(xpage, "mute", '<img src=x onerror="window.__xss=5">', "enter")
            xchips = xpage.evaluate("""() => ({
              xss: window.__xss ?? null,
              hlHtmlImgs: document.querySelectorAll('#kwHighlightChips img, #kwHighlightChips svg[onload]').length,
              muteHtmlImgs: document.querySelectorAll('#kwMuteChips img, #kwMuteChips [onerror]').length,
              hlTexts: [...document.querySelectorAll('#kwHighlightChips .kw-chip')].map(c => c.dataset.kw),
              muteTexts: [...document.querySelectorAll('#kwMuteChips .kw-chip')].map(c => c.dataset.kw),
              hlStore: JSON.parse(localStorage.getItem('oneultop.keywords.highlight.v1') || 'null'),
            })""")
            check("XSS · 악성 키워드 입력도 칩에 태그 주입 0", xchips["xss"] is None and xchips["hlHtmlImgs"] == 0 and xchips["muteHtmlImgs"] == 0, json.dumps(xchips, ensure_ascii=False))
            check("XSS · 키워드는 원문 텍스트 그대로 저장", '<svg onload="window.__xss=4">' in xchips["hlTexts"] and xchips["hlStore"] == xchips["hlTexts"], str(xchips["hlTexts"]))
            close_settings(xpage)
            xpage.wait_for_timeout(150)

            # 상한: 관심 25개 주입 → 20개로 정리 / 차단 35개 → 30개 / 차단 키워드가 제목 텍스트로 매칭
            xpage.evaluate("""() => {
              localStorage.setItem('oneultop.keywords.highlight.v1', JSON.stringify(Array.from({length: 25}, (_, i) => '관심' + i)));
              localStorage.setItem('oneultop.keywords.mute.v1', JSON.stringify(Array.from({length: 35}, (_, i) => i === 0 ? '<b>' : '차단' + i)));
            }""")
            xpage.reload(wait_until="networkidle")
            xpage.wait_for_selector(".card")
            xpage.wait_for_timeout(400)
            open_settings(xpage)
            caps = xpage.evaluate("""() => ({
              hl: document.querySelectorAll('#kwHighlightChips .kw-chip').length,
              mute: document.querySelectorAll('#kwMuteChips .kw-chip').length,
              cards: document.querySelectorAll('.feed > .card').length,
              bolds: document.querySelectorAll('#feed b').length,
              muteStoreLen: JSON.parse(localStorage.getItem('oneultop.keywords.mute.v1') || '[]').length,
            })""")
            check("키워드 상한: 관심 20개 · 차단 30개로 정리", caps["hl"] == 20 and caps["mute"] == 30 and caps["muteStoreLen"] == 30, json.dumps(caps))
            check("차단 키워드 '<b>' → 제목의 <b>bold</b> 글 숨김(텍스트 매칭)", caps["cards"] == 2 and caps["bolds"] == 0, f'cards={caps["cards"]}')
            close_settings(xpage)
            xctx.close()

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
