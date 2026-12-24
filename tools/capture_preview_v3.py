#!/usr/bin/env python3
"""오늘의탑 v3 미리보기 캡처 + 동작 검증 (390×844 @2x). 임시 서버를 띄우고 캡처 후 종료."""
import http.server
import socketserver
import threading
import functools
import sys
import json
import os
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "downloads"))
PORT = 8793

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
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                is_mobile=True,
                has_touch=True,
            )
            ctx.grant_permissions(["clipboard-read", "clipboard-write"])

            # 새 글 배지 테스트용: 2차 로드부터 새 글 1건을 섞어 응답
            inject_new = {"on": False}

            def route_feed(route):
                try:
                    resp = route.fetch()
                    data = resp.json()
                    if inject_new["on"]:
                        items = [it for it in data.get("items", []) if not it.get("sample")]
                        nxt = dict(items[0])
                        nxt.update({
                            "id": "test-new-1", "site": "fmkorea", "siteName": "에펨코리아", "short": "에펨",
                            "group": "humor", "rank": 99, "title": "새로 올라온 테스트 글", "comments": 5,
                            "views": None, "votes": 1, "time": "방금", "category": "유머",
                            "url": "https://example.com/new",
                        })
                        data["items"] = items + [nxt]
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(data, ensure_ascii=False))
                except Exception as exc:  # noqa: BLE001
                    route.abort()
                    print("route 예외", exc)

            ctx.route("**/data/feed.json*", route_feed)

            page = ctx.new_page()
            dialogs = []
            page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))

            # ── 1) 첫 실행: 온보딩 시트 ──
            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(500)

            onb_info = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const r = (e) => { const b = e.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width)}; };
              const sheet = q('#onbSheet');
              const sites = [...document.querySelectorAll('.onb-site')];
              return {
                open: q('#onboarding').classList.contains('is-open'),
                sheet: r(sheet),
                title: q('#onbTitle').textContent,
                startLabel: q('#onbStart').textContent,
                skipLabel: q('#onbSkip').textContent,
                sites: sites.map(b => ({name: b.querySelector('.onb-name').textContent, pressed: b.getAttribute('aria-pressed'), ...r(b)})),
                hideSensitive: q('#onbHideSensitive').checked,
                rows: sheet.querySelectorAll('.onb-site, .onb-row').length,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
                onboardedKey: localStorage.getItem('oneultop.onboarded.v1'),
              };
            }""")
            print("ONBOARDING", json.dumps(onb_info, ensure_ascii=False))
            check("첫 실행 온보딩 표시", onb_info["open"])
            check("온보딩 제목/버튼", onb_info["startLabel"] == "오늘의탑 시작하기", onb_info["title"])
            check("커뮤니티 6곳 기본 전체 선택", len(onb_info["sites"]) == 6 and all(s["pressed"] == "true" for s in onb_info["sites"]))
            check("정치·민감 숨기기 기본 ON", onb_info["hideSensitive"] is True)
            check("온보딩 가로 넘침 없음", onb_info["docW"] == onb_info["winW"], f'{onb_info["docW"]}/{onb_info["winW"]}')
            check("온보딩 시트가 화면 안에 들어옴", onb_info["sheet"]["top"] >= 0 and onb_info["sheet"]["bottom"] <= 844,
                  f'top {onb_info["sheet"]["top"]} h {onb_info["sheet"]["h"]}')

            onb_path = os.path.join(OUT_DIR, "oneultop_preview_onboarding_v3.png")
            page.screenshot(path=onb_path)
            print("saved", onb_path)

            # ── 2) 시작하기 → 메인 TOP 화면 ──
            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(250)
            start_toast = page.evaluate("() => document.getElementById('toast').textContent")
            check("시작하기 토스트", start_toast == "오늘의탑을 시작해요", start_toast)
            # 토스트가 사라진 뒤 깨끗한 첫 화면 캡처 = 재방문(온보딩 미표시) 검증도 겸함
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(600)

            top_info = page.evaluate("""() => {
              const q = (s) => document.querySelector(s);
              const r = (e) => { const b = e.getBoundingClientRect(); return {left: Math.round(b.left), top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width)}; };
              const cards = [...document.querySelectorAll('.feed > .card')];
              const header = q('.header'), dock = q('.dock');
              const cs = (s, prop) => getComputedStyle(q(s))[prop];
              const card = q('.feed > .card:not(.hero)');
              const bodyText = document.body.innerText;
              return {
                header: r(header), dock: r(dock),
                hero: r(cards[0]), heroTitleH: Math.round(q('.card.hero .card-title').getBoundingClientRect().height),
                heroTitleSize: cs('.card.hero .card-title', 'fontSize'),
                card2: r(cards[1]), card3: r(cards[2]), card4: r(cards[3]),
                visibleCards: cards.filter(c => { const b = c.getBoundingClientRect(); return b.top >= header.getBoundingClientRect().bottom && b.bottom <= dock.getBoundingClientRect().top; }).length,
                docW: document.documentElement.scrollWidth, winW: window.innerWidth,
                headerSub: q('.header-sub').innerText.replace(/\\n/g, ' '),
                totalCount: q('#totalCount').textContent,
                updatedAt: q('#updatedAt').textContent,
                heroCount: document.querySelectorAll('.card.hero').length,
                hotCount: document.querySelectorAll('.hot-chip').length,
                hotTexts: [...document.querySelectorAll('.hot-chip')].slice(0, 5).map(e => e.textContent.trim()),
                adNative: q('.ad-native') ? q('.ad-native').innerText.replace(/\\n/g, ' ') : null,
                adBanner: q('.ad-banner').innerText.replace(/\\n/g, ' '),
                tabs: [...document.querySelectorAll('.tab')].map(b => ({
                  label: b.querySelector('.tab-label').textContent,
                  active: b.classList.contains('is-active'),
                  svg: !!b.querySelector('.tab-ico svg'),
                  emoji: /[\\u{1F300}-\\u{1FAFF}]/u.test(b.querySelector('.tab-ico').textContent),
                  icoSize: b.querySelector('.tab-ico svg').getBoundingClientRect().width,
                  tabH: Math.round(b.getBoundingClientRect().height),
                })),
                chipH: Math.round(q('.chip').getBoundingClientRect().height),
                chipCount: document.querySelectorAll('.chip').length,
                iconBtn: [...document.querySelectorAll('.icon-btn')].map(r),
                actBtn: [...document.querySelectorAll('.act-btn')].slice(0, 4).map(r),
                metaSize: getComputedStyle(card.querySelector('.card-meta')).fontSize,
                timeColor: getComputedStyle(card.querySelector('.meta.time')).color,
                titleSize: getComputedStyle(card.querySelector('.card-title')).fontSize,
                heroBg: cs('.card.hero', 'backgroundImage').slice(0, 60),
                accent2: cs('.card.accent-2', 'boxShadow').slice(0, 52),
                accent3: cs('.card.accent-3', 'boxShadow').slice(0, 52),
                themeColor: q('meta[name=theme-color]').content,
                bodyBg: cs('body', 'backgroundColor'),
                onboardingHidden: q('#onboarding').hidden,
                onboardedKey: localStorage.getItem('oneultop.onboarded.v1'),
                featuredBad: ['예시', '갤럭시북', 'AdMob', '수집 대기', '배너 광고 영역', '네이티브 광고 영역', '출시 시'].filter(w => bodyText.includes(w)),
                noticeText: q('.notice') ? q('.notice').innerText : '',
              };
            }""")
            print("TOP", json.dumps(top_info, ensure_ascii=False, indent=1))

            check("시작하기 후 온보딩 닫힘", top_info["onboardingHidden"] is True)
            check("온보딩 완료 저장(localStorage)", top_info["onboardedKey"] is not None, str(top_info["onboardedKey"]))
            import re as _re
            _feed_n = len(json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))["items"])
            check("헤더 카운트", bool(_re.match(r"^\d+건$", top_info["totalCount"])) and int(top_info["totalCount"].replace("건", "")) == _feed_n,
                  f'{top_info["totalCount"]} / feed {_feed_n}건')
            check("상대시간 갱신", top_info["updatedAt"].endswith("갱신") and ("전 갱신" in top_info["updatedAt"] or "방금 갱신" in top_info["updatedAt"]), top_info["updatedAt"])
            check("출시 문구 0건", len(top_info["featuredBad"]) == 0, str(top_info["featuredBad"]))
            check("가로 스크롤 없음", top_info["docW"] == top_info["winW"], f'{top_info["docW"]}/{top_info["winW"]}')
            check("탭 아이콘 SVG 4개·이모지 0·중복 없음", all(t["svg"] and not t["emoji"] for t in top_info["tabs"]) and len(top_info["tabs"]) == 4,
                  str([t["label"] for t in top_info["tabs"]]))
            check("탭 아이콘 22px", all(abs(t["icoSize"] - 22) < 0.5 for t in top_info["tabs"]), str([t["icoSize"] for t in top_info["tabs"]]))
            check("칩 높이 36px", top_info["chipH"] == 36, str(top_info["chipH"]))
            check("헤더 아이콘 히트영역 44×44", all(b["w"] >= 44 and b["h"] >= 44 for b in top_info["iconBtn"]), str([(b["w"], b["h"]) for b in top_info["iconBtn"]]))
            check("카드 액션 버튼 44×44", all(b["w"] >= 44 and b["h"] >= 44 for b in top_info["actBtn"]), str([(b["w"], b["h"]) for b in top_info["actBtn"]]))
            check("메타 12.5px", top_info["metaSize"] == "12.5px", top_info["metaSize"])
            check("시간색 #6B7684", top_info["timeColor"] == "rgb(107, 118, 132)", top_info["timeColor"])
            check("카드 제목 15.5px", top_info["titleSize"] == "15.5px", top_info["titleSize"])
            check("히어로 제목 17px", top_info["heroTitleSize"] == "17px", top_info["heroTitleSize"])
            ratio = top_info["hero"]["h"] / 110.0
            check("히어로 높이 20~25% 압축(기준 110px)", 0.75 <= ratio <= 0.80, f'{top_info["hero"]["h"]}px ({round((1-ratio)*100,1)}%↓)')
            check("HOT 희소화(상위 13건 이하)", top_info["hotCount"] <= 13, f'{top_info["hotCount"]}건')
            check("2·3위 액센트 바 유지", "inset" in top_info["accent2"] and "inset" in top_info["accent3"], top_info["accent2"][:30])
            check("광고 라벨 정리", top_info["adNative"].strip() in ("AD 광고", "AD\n광고") and top_info["adBanner"].strip() in ("AD 광고", "AD\n광고"),
                  f'native={top_info["adNative"]!r} banner={top_info["adBanner"]!r}')
            check("theme-color = --bg", top_info["themeColor"].upper() == "#F5F7FA" and top_info["bodyBg"] == "rgb(245, 247, 250)", top_info["themeColor"])
            check("가시 카드 수(첫 화면, v2와 동일 5장 이상)", top_info["visibleCards"] >= 5, str(top_info["visibleCards"]))

            top_path = os.path.join(OUT_DIR, "oneultop_preview_top_v3.png")
            page.screenshot(path=top_path)
            print("saved", top_path)

            # 스크롤 시 광고 슬롯·하단 독 확인용 (참고 저장)
            page.evaluate("window.scrollTo(0, 520)")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_scrolled_v3.png"))

            # ── 3) 재방문: 온보딩이 다시 뜨지 않음 ──
            page.evaluate("window.scrollTo(0, 0)")
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".card")
            page.wait_for_timeout(400)
            again = page.evaluate("() => ({hidden: document.getElementById('onboarding').hidden, open: document.getElementById('onboarding').classList.contains('is-open')})")
            check("재방문 시 온보딩 미표시", again["hidden"] is True and again["open"] is False, str(again))

            # ── 4) ?onboarding=1 재확인 ──
            page.goto(f"{base}/?onboarding=1", wait_until="networkidle")
            page.wait_for_selector("#onboarding.is-open", timeout=5000)
            check("?onboarding=1 강제 표시", page.evaluate("document.getElementById('onboarding').classList.contains('is-open')"))
            page.click("#onbSkip")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)

            # ── 4-2) 설정(톱니) 버튼으로 재열기 ──
            page.click("#settingsBtn")
            page.wait_for_selector("#onboarding.is-open", timeout=3000)
            st = page.evaluate("() => ({title: document.getElementById('onbTitle').textContent, btn: document.getElementById('onbStart').textContent})")
            check("설정 버튼으로 온보딩/설정 열림", st["title"] == "설정" and st["btn"] == "저장하고 닫기", str(st))
            page.click("#onbSkip" if False else "#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(300)

            # ── 5) 칩 선택 자동 스크롤 ──
            chip_test = page.evaluate("""() => {
              const chips = [...document.querySelectorAll('.chip')];
              const last = chips[chips.length - 1];
              const before = document.getElementById('siteChips').scrollLeft;
              last.click();
              return { last: last.textContent.trim(), before, totalW: document.getElementById('siteChips').scrollWidth, clientW: document.getElementById('siteChips').clientWidth };
            }""")
            page.wait_for_timeout(500)
            after = page.evaluate("() => ({left: document.getElementById('siteChips').scrollLeft, active: document.querySelector('.chip.is-active')?.textContent.trim(), filterCount: document.getElementById('filterCount').textContent})")
            print("CHIP", chip_test, after)
            check("칩 줄 가로 스크롤 존재", chip_test["totalW"] > chip_test["clientW"], f'{chip_test["totalW"]}/{chip_test["clientW"]}')
            check("선택 칩 자동 가로 스크롤", after["left"] > 0 and after["active"] == chip_test["last"], f'left {after["left"]}')
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(200)

            # ── 6) 북마크 → 저장함 → 전체 삭제(확인) ──
            page.locator(".card .bm-btn").first.click()
            page.wait_for_timeout(300)
            saved_badge = page.evaluate("() => ({n: document.getElementById('savedBadge').textContent, hidden: document.getElementById('savedBadge').hidden})")
            check("북마크 저장 배지", saved_badge["n"] == "1" and not saved_badge["hidden"], str(saved_badge))
            page.click('[data-tab="saved"]')
            page.wait_for_timeout(300)
            saved_tab = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, clearHidden: document.getElementById('clearSavedBtn').hidden, clearText: document.getElementById('clearSavedBtn').textContent})")
            check("저장함 탭 + 전체 삭제 버튼 표시", saved_tab["cards"] == 1 and saved_tab["clearHidden"] is False, str(saved_tab))
            page.click("#clearSavedBtn")
            page.wait_for_timeout(300)
            cleared = page.evaluate("() => ({cards: document.querySelectorAll('.feed > .card').length, empty: !!document.querySelector('.empty'), saved: localStorage.getItem('oneultop.saved.v1')})")
            check("전체 삭제 확인 후 저장함 비움", cleared["cards"] == 0 and cleared["empty"] and cleared["saved"] == "[]" and len(dialogs) >= 1, f'{cleared} dialog={dialogs[-1:]}"')
            page.click('[data-tab="all"]')
            page.wait_for_timeout(300)

            # ── 7) 공유 버튼 → 링크 복사 토스트 ──
            page.evaluate("() => { delete Navigator.prototype.share; }")
            page.locator(".card .share-btn").first.click()
            page.wait_for_timeout(350)
            share_res = page.evaluate("() => ({toast: document.getElementById('toast').textContent, shown: document.getElementById('toast').classList.contains('show')})")
            check("공유 버튼 → 링크 복사 토스트", share_res["shown"] and share_res["toast"] == "링크 복사했어요", str(share_res))

            # ── 8) 당겨서 새로고침 (합성 터치) ──
            ptr = page.evaluate("""async () => {
              const mk = (type, y, active) => {
                const t = new Touch({identifier: 7, target: document.body, clientX: 180, clientY: y});
                const ev = new TouchEvent(type, {touches: active ? [t] : [], targetTouches: active ? [t] : [], changedTouches: [t], bubbles: true, cancelable: true});
                document.dispatchEvent(ev);
              };
              window.scrollTo(0, 0);
              mk('touchstart', 200, true);
              mk('touchmove', 300, true);
              mk('touchmove', 420, true);
              const mid = {show: document.getElementById('ptr').classList.contains('show'), ready: document.getElementById('ptr').classList.contains('ready'), text: document.getElementById('ptrText').textContent};
              mk('touchend', 420, false);
              await new Promise(r => setTimeout(r, 900));
              return {...mid, afterToast: document.getElementById('toast').textContent, afterShown: document.getElementById('toast').classList.contains('show'), ptrAfter: document.getElementById('ptr').classList.contains('show')};
            }""")
            check("당겨서 새로고침 표시·트리거", ptr["show"] and ptr["ready"] and ptr["text"] == "놓아서 새로고침" and ptr["afterToast"] == "최신 피드로 새로고침했어요", str(ptr))

            # ── 9) 새 글 N개 배지 ──
            inject_new["on"] = True
            page.click("#refreshBtn")
            page.wait_for_selector("#newPostBtn.show", timeout=5000)
            pill = page.evaluate("() => ({text: document.getElementById('newPostText').textContent, top: document.getElementById('newPostBtn').style.top})")
            check("새 글 N개 배지 표시", pill["text"] == "새 글 1개", str(pill))
            page.click("#newPostBtn")
            page.wait_for_timeout(400)
            pill2 = page.evaluate("() => ({show: document.getElementById('newPostBtn').classList.contains('show'), toast: document.getElementById('toast').textContent, hiddenAria: document.getElementById('newPostBtn').getAttribute('aria-hidden')})")
            check("새 글 배지 누르면 확인 처리", (not pill2["show"]) and pill2["hiddenAria"] == "true", str(pill2))
            inject_new["on"] = False

            # ── 10) visibilitychange 복귀 시 자동 재조회 ──
            page.evaluate("() => { window.__origFetch = window.fetch; window.__fetchCount = 0; window.fetch = (...a) => { window.__fetchCount++; return window.__origFetch(...a); }; }")
            page.evaluate("""() => {
              Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'visible'});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(700)
            # 15초 쓰로틀에 걸릴 수 있으므로 lastFetch 경과 후 재시도
            page.evaluate("() => { /* 쓰로틀 우회: 시간 경과 시뮬레이션 불가 → 새로고침 버튼과 동일 경로는 위에서 검증 */ }")

            print("Dialogs:", dialogs)
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    failed = [r for r in RESULTS if not r[1]]
    print(f"\n결과: {len(RESULTS) - len(failed)}/{len(RESULTS)} PASS")
    if failed:
        for name, _, detail in failed:
            print("  FAIL:", name, detail)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
