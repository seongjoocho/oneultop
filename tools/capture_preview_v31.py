#!/usr/bin/env python3
"""오늘의탑 v3.1 미리보기 캡처 + 동작 검증 (390×844 @2x).
v3.1 신규: 8곳 칩 · 클리앙/보배드림 카드 · ⚡ N곳 동시 배지 · '지금 동시 화제' 칩 줄 검수."""
import http.server
import socketserver
import threading
import functools
import sys
import json
import os
import re

from playwright.sync_api import sync_playwright

# app.js 의 정치·민감 숨기기 기준과 동일 (화면에 보이는 교차 배지 수 검증용)
SENSITIVE_RE = re.compile(r"(정치|대통령|국회|여당|야당|민주당|국민의힘|정부|장관|의원|총리|선거|후보|탄핵|검찰|특검|수사|구속|기소|법원|대법|판결|무죄|유죄|명태균|윤석열|이재명|계엄|북한|외교|관세|자살|사망|성폭행|성폭력|마약|음주운전|학폭|학교폭력|살인|피해자|尹)")


def hidden_by_app(it):
    return it.get("sensitive") is True or it.get("category") == "정치" or bool(SENSITIVE_RE.search(it.get("title", "")))

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "downloads"))
PORT = 8794

RESULTS = []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    base = f"http://127.0.0.1:{PORT}"
    feed = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
    topics = feed["meta"]["crossHot"]["topics"]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            dialogs = []
            page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))

            # ── 1) 첫 실행: 온보딩 시트 (8곳) ──
            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(500)
            onb = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const r = (e) => { const b = e.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height)}; };
              const sites = [...document.querySelectorAll('.onb-site')];
              return {
                open: q('#onboarding').classList.contains('is-open'),
                desc: q('#onbDesc').innerText,
                sheet: r(q('#onbSheet')),
                sites: sites.map(b => ({name: b.querySelector('.onb-name').textContent, pressed: b.getAttribute('aria-pressed')})),
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
              };
            }""")
            check("온보딩 8곳 표시", len(onb["sites"]) == 8, str([s["name"] for s in onb["sites"]]))
            check("온보딩 문구 '8곳'", "8곳" in onb["desc"], onb["desc"])
            check("온보딩 기본 전체 선택", all(s["pressed"] == "true" for s in onb["sites"]))
            check("온보딩 시트 화면 안", onb["sheet"]["top"] >= 0 and onb["sheet"]["bottom"] <= 844, str(onb["sheet"]))
            check("온보딩 가로 넘침 없음", onb["docW"] == onb["winW"], f'{onb["docW"]}/{onb["winW"]}')
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_onboarding_v31.png"))

            # ── 2) 시작하기 → 메인 TOP ──
            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(250)
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(600)

            top = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const r = (e) => { const b = e.getBoundingClientRect(); return {left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height)}; };
              const cards = [...document.querySelectorAll('.feed > .card')];
              const header = q('.header'), dock = q('.dock');
              const badges = [...document.querySelectorAll('.card .site-badge')].map(e => e.textContent.trim());
              const cross = [...document.querySelectorAll('.card .cross-chip')].map(e => e.textContent.trim());
              // 겹침 검사: 각 카드의 상단 배지 줄 자식들이 서로 겹치거나 카드 밖으로 나가는지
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
                hero: r(cards[0]), heroCount: document.querySelectorAll('.card.hero').length,
                heroBg: getComputedStyle(q('.card.hero')).backgroundImage.slice(0, 40),
                cardCount: cards.length,
                siteBadges: [...new Set(badges)],
                crossCount: cross.length, crossTexts: cross.slice(0, 8),
                hasClienCard: badges.includes('클리앙'), hasBobaeCard: badges.includes('보배드림'),
                clienCard: (() => { const c = [...document.querySelectorAll('.feed > .card')].find(c => c.querySelector('.site-badge')?.textContent.trim() === '클리앙'); return c ? c.querySelector('.card-title').textContent : null; })(),
                bobaeCard: (() => { const c = [...document.querySelectorAll('.feed > .card')].find(c => c.querySelector('.site-badge')?.textContent.trim() === '보배드림'); return c ? c.querySelector('.card-title').textContent : null; })(),
                trend: trend ? {text: trend.innerText.replace(/\\n/g, ' '), chips: [...trend.querySelectorAll('.trend-chip')].map(e => e.textContent.trim())} : null,
                overlaps,
                hotCount: document.querySelectorAll('.hot-chip').length,
                tabs: [...document.querySelectorAll('.tab')].map(b => ({label: b.querySelector('.tab-label').textContent, svg: !!b.querySelector('.tab-ico svg')})),
                themeColor: q('meta[name=theme-color]').content,
                notice: q('.notice') ? q('.notice').innerText.slice(0, 20) : '',
              };
            }""")
            print("TOP", json.dumps(top, ensure_ascii=False, indent=1))

            check("커뮤니티 칩 9개(전체+8곳)", top["chipCount"] == 9 and top["chipTexts"] == ["전체", "에펨", "개드립", "루리웹", "더쿠", "네이트판", "뽐뿌", "클리앙", "보배드림"], str(top["chipTexts"]))
            check("칩 높이 36px 유지", top["chipH"] == 36, str(top["chipH"]))
            check("가로 스크롤 없음", top["docW"] == top["winW"], f'{top["docW"]}/{top["winW"]}')
            check("탭 아이콘 SVG 4개 유지", len(top["tabs"]) == 4 and all(t["svg"] for t in top["tabs"]))
            check("1위 히어로 1장 유지", top["heroCount"] == 1 and "gradient" in top["heroBg"], top["heroBg"])
            check("클리앙 카드 렌더", top["hasClienCard"], str(top["clienCard"]))
            check("보배드림 카드 렌더", top["hasBobaeCard"], str(top["bobaeCard"]))
            check("⚡ N곳 동시 배지 표시", top["crossCount"] == sum(1 for it in feed["items"] if it.get("crossHot") and it["crossHot"].get("count", 0) >= 2 and not hidden_by_app(it)) and top["crossCount"] > 0, f'{top["crossCount"]}개 {top["crossTexts"]}')
            check("'지금 동시 화제' 칩 줄 표시", top["trend"] is not None and len(top["trend"]["chips"]) == len(topics), str(top["trend"]))
            check("배지 줄 겹침·넘침 0건", len(top["overlaps"]) == 0, json.dumps(top["overlaps"][:3], ensure_ascii=False))
            check("헤더 카운트 일치", top["totalCount"] == f'{len(feed["items"])}건', top["totalCount"])
            check("상대시간 갱신", top["updatedAt"].endswith("갱신"), top["updatedAt"])

            main_path = os.path.join(OUT_DIR, "oneultop_preview_top_v31.png")
            page.screenshot(path=main_path)
            print("saved", main_path)

            # 스크롤해서 클리앙/보배드림 카드와 교차 배지 확인
            page.evaluate("""() => {
              const c = [...document.querySelectorAll('.feed > .card')].find(c => ['클리앙','보배드림'].includes(c.querySelector('.site-badge')?.textContent.trim()));
              if (c) c.scrollIntoView({block: 'start'}); else window.scrollTo(0, 900);
              window.scrollBy(0, -170);
            }""")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_cards_v31.png"))

            # ── 3) 보배드림 / 클리앙 칩 선택 + 자동 스크롤 ──
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            chip = page.evaluate("""() => {
              const chips = [...document.querySelectorAll('.chip')];
              const last = chips[chips.length - 1];
              const before = document.getElementById('siteChips').scrollLeft;
              last.click();
              return {last: last.textContent.trim(), before, scrollW: document.getElementById('siteChips').scrollWidth, clientW: document.getElementById('siteChips').clientWidth};
            }""")
            page.wait_for_timeout(500)
            after = page.evaluate("""() => ({
              left: document.getElementById('siteChips').scrollLeft,
              active: document.querySelector('.chip.is-active')?.textContent.trim(),
              badges: [...new Set([...document.querySelectorAll('.card .site-badge')].map(e => e.textContent.trim()))],
              filterCount: document.getElementById('filterCount').textContent,
              cards: document.querySelectorAll('.feed > .card').length,
              cross: [...document.querySelectorAll('.card .cross-chip')].map(e => e.textContent.trim()),
              overlaps: (() => { const out=[]; for (const c of document.querySelectorAll('.feed > .card')) { if (c.scrollWidth > c.clientWidth + 1) out.push(c.dataset.id); } return out; })(),
            })""")
            check("보배드림 칩 선택 → 해당 카드만 표시", after["active"] == "보배드림" and after["badges"] == ["보배드림"] and after["cards"] > 0, str(after["filterCount"]))
            check("선택 칩 자동 가로 스크롤", after["left"] > 0, f'left {after["left"]}')
            page.wait_for_timeout(250)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_bobaedream_v31.png"))

            page.evaluate("document.querySelector('.chip[data-site=clien]').click()")
            page.wait_for_timeout(400)
            cl = page.evaluate("""() => ({
              active: document.querySelector('.chip.is-active')?.textContent.trim(),
              badges: [...new Set([...document.querySelectorAll('.card .site-badge')].map(e => e.textContent.trim()))],
              cards: document.querySelectorAll('.feed > .card').length,
              filterCount: document.getElementById('filterCount').textContent,
              trend: document.querySelector('.trend-row') ? document.querySelector('.trend-row').innerText.replace(/\\n/g, ' ') : null,
            })""")
            check("클리앙 칩 선택 → 클리앙 카드만 표시", cl["active"] == "클리앙" and cl["badges"] == ["클리앙"] and cl["cards"] > 0, str(cl["filterCount"]))
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_clien_v31.png"))

            # ── 4) 정치·민감 숨기기: 켜짐(기본) → 꺼짐 시 숨김 수만큼 늘어남 ──
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(300)
            before_cnt = page.evaluate("document.querySelectorAll('.feed > .card').length")
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(300)
            off = page.evaluate("""() => ({cards: document.querySelectorAll('.feed > .card').length, filterCount: document.getElementById('filterCount').textContent,
              sensitiveCards: [...document.querySelectorAll('.feed > .card')].filter(c => /조희대|전남대 학생총회|아파트 단지 내 사고|타인을 벌레로|웃긴 애들/.test(c.querySelector('.card-title').textContent)).length})""")
            check("정치·민감 숨기기 끄면 숨김 글이 보임", off["cards"] > before_cnt and off["sensitiveCards"] > 0, f'{before_cnt} → {off["cards"]} · {off["filterCount"]}')
            page.evaluate("document.getElementById('hideSensitive').click()")
            page.wait_for_timeout(250)

            # ── 5) 탭 전환·저장함 등 기존 v3 기능 스모크 ──
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(300)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(150)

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
              const midClass = document.getElementById('feed').className;
              fire('touchend', cx + dx, cy + dy, false);
              await new Promise(r => setTimeout(r, 90));
              const active = document.querySelector('.chip.is-active')?.textContent.trim();
              const anim = document.getElementById('feed').className;
              await new Promise(r => setTimeout(r, 320));
              return {active, anim, midClass, chipLeft: document.getElementById('siteChips').scrollLeft, cross: document.querySelectorAll('.card .cross-chip').length};
            }"""

            s_next = page.evaluate(SWIPE_JS, {"dx": -120, "dy": 8, "sel": "card"})
            check("왼쪽 스와이프 → 다음 칩(에펨) + 슬라이드 인", s_next["active"] == "에펨" and "slide-next" in s_next["anim"], str(s_next))
            s_prev = page.evaluate(SWIPE_JS, {"dx": 120, "dy": -8, "sel": "card"})
            check("오른쪽 스와이프 → 이전 칩(전체) + 슬라이드 인", s_prev["active"] == "전체" and "slide-prev" in s_prev["anim"], str(s_prev))
            s_vert = page.evaluate(SWIPE_JS, {"dx": 20, "dy": 140, "sel": "card"})
            check("세로 스크롤은 칩 전환 안 함", s_vert["active"] == "전체", str(s_vert))
            s_chips = page.evaluate(SWIPE_JS, {"dx": -140, "dy": 0, "sel": "chips"})
            check("칩 바 가로 스크롤 영역은 전환 안 함", s_chips["active"] == "전체", str(s_chips))
            s_btn = page.evaluate(SWIPE_JS, {"dx": -140, "dy": 0, "sel": "btn"})
            check("버튼 위에서 시작한 터치는 제외", s_btn["active"] == "전체", str(s_btn))
            # 끝 칩(보배드림)에서 더 왼쪽으로 넘기면 그대로
            page.evaluate("document.querySelector('.chip[data-site=bobaedream]').click()")
            page.wait_for_timeout(350)
            s_end = page.evaluate(SWIPE_JS, {"dx": -120, "dy": 0, "sel": "card"})
            check("마지막 칩에서 다음 스와이프는 그대로", s_end["active"] == "보배드림", str(s_end))
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(300)

            page.click('[data-tab="hotdeal"]')
            page.wait_for_timeout(300)
            hd = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, active: document.querySelector('.tab.is-active .tab-label').textContent})")
            check("핫딜 탭 전환 유지", hd["active"] == "핫딜" and hd["cards"] > 0, str(hd))
            page.click('[data-tab="all"]')
            page.wait_for_timeout(250)
            page.locator(".card .bm-btn").first.click()
            page.wait_for_timeout(250)
            bm = page.evaluate("() => ({n: document.getElementById('savedBadge').textContent, hidden: document.getElementById('savedBadge').hidden})")
            check("북마크 저장 유지", bm["n"] == "1" and not bm["hidden"], str(bm))
            page.click("#clearSavedBtn") if False else None

            print("Dialogs:", dialogs)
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
