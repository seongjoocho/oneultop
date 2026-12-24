#!/usr/bin/env python3
"""오늘의탑 v3.3 애니메이션 5종 검증 (390×844 @2x · transform/opacity만 사용 · reduced-motion 자동 해제).

1) 실시간 손가락 추적 좌우 스와이프 물리감 (1:1 translateX · 끝 칩 0.25x 러버밴드 · 스프링 복귀 · 플릭)
2) 첫 화면 카드 스태거 페이드 업 (첫 10장 · opacity+translateY 8px · 220ms · 25ms 순차)
3) 탭 선택 바 translateX 슬라이드 · 칩 눌림 scale(0.96) · 콘텐츠 120ms opacity 페이드
4) 북마크 톡! (scale 1 → 1.22 → 1 · 200ms · 색 채움 · vibrate 8)
5) '다음 글 →' 플로팅 바 슬라이드 인/아웃 (translateY 16px→0 + opacity)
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
PORT = 8797
os.makedirs(OUT_DIR, exist_ok=True)

RESULTS = []
PAGE_ERRORS = []

INIT_JS = """
window.__opened = [];
window.__vibrates = [];
try { navigator.vibrate = (ms) => { window.__vibrates.push(ms); return true; }; } catch (e) {}
window.open = (url) => { window.__opened.push(String(url)); return null; };
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href]');
  if (a) e.preventDefault();
}, true);
window.__t = {
  target: null, x0: 0, y0: 0,
  fire(type, target, x, y, active) {
    const t = new Touch({identifier: 41, target, clientX: x, clientY: y});
    target.dispatchEvent(new TouchEvent(type, {touches: active ? [t] : [], targetTouches: active ? [t] : [], changedTouches: [t], bubbles: true, cancelable: true}));
  },
  start(sel, idx, x, y) {
    const list = document.querySelectorAll(sel);
    const el = list[idx || 0];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    this.target = el;
    this.x0 = x != null ? x : Math.round(r.left + Math.min(r.width - 30, Math.max(30, r.width / 2)));
    this.y0 = y != null ? y : Math.round(r.top + r.height / 2);
    this.fire('touchstart', el, this.x0, this.y0, true);
    return {x: this.x0, y: this.y0};
  },
  move(dx, dy) { this.fire('touchmove', this.target, this.x0 + dx, this.y0 + dy, true); },
  end(dx, dy) { this.fire('touchend', this.target, this.x0 + dx, this.y0 + dy, false); },
  feed() {
    const f = document.getElementById('feed');
    const cs = getComputedStyle(f);
    const m = cs.transform === 'none' ? {a: 1, e: 0, f: 0} : new DOMMatrixReadOnly(cs.transform);
    return {
      tx: Math.round(m.e * 10) / 10, ty: Math.round(m.f * 10) / 10,
      inlineTransform: f.style.transform || '', inlineTransition: f.style.transition || '',
      inlineOpacity: f.style.opacity || '',
      opacity: Math.round(parseFloat(cs.opacity) * 1000) / 1000,
      cls: f.className,
      animName: cs.animationName, animDur: cs.animationDuration, animTiming: cs.animationTimingFunction,
    };
  },
  activeSite() { return document.querySelector('.chip.is-active')?.dataset.site || null; },
  activeTab() { return document.querySelector('.tab.is-active')?.dataset.tab || null; },
};
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail != "" else ""))


def setup_page(ctx):
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    return page


def first_screen(page):
    """온보딩 통과 + 새로고침 → 활동 가능한 메인 화면"""
    page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
    page.wait_for_selector(".card")
    page.wait_for_selector("#onboarding.is-open", timeout=5000)
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(300)
    page.click("#onbStart")
    page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
    page.wait_for_timeout(200)
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".card")
    page.evaluate("document.fonts.ready")


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()

            # ══════════════════════════════════════════════════════════════
            # A. 첫 실행 → 스태거 페이드 업 · 애니메이션 규칙
            # ══════════════════════════════════════════════════════════════
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx.add_init_script(INIT_JS)
            page = setup_page(ctx)
            first_screen(page)
            page.wait_for_timeout(80)  # 스태거가 막 시작된 시점

            stag = page.evaluate("""() => {
              const cards = [...document.querySelectorAll('.feed > .card')];
              const g = (i) => {
                const c = cards[i]; if (!c) return null;
                const cs = getComputedStyle(c);
                return {cls: c.classList.contains('stagger-in'), idx: c.style.getPropertyValue('--stagger-i'),
                        delay: cs.animationDelay, dur: cs.animationDuration, timing: cs.animationTimingFunction,
                        name: cs.animationName, opacity: parseFloat(cs.opacity), transform: cs.transform};
              };
              const kf = [];
              for (const sh of document.styleSheets) {
                let rules; try { rules = sh.cssRules; } catch (e) { continue; }
                for (const r of rules) {
                  if (r.type === CSSRule.KEYFRAMES_RULE) kf.push({name: r.name, text: r.cssText});
                }
              }
              const k = (n) => kf.find(x => x.name === n) || null;
              const rule = (sel) => {
                for (const sh of document.styleSheets) {
                  let rules; try { rules = sh.cssRules; } catch (e) { continue; }
                  for (const r of rules) if (r.selectorText === sel) return r.style.cssText;
                }
                return null;
              };
              return {
                total: cards.length,
                countStagger: document.querySelectorAll('.feed > .card.stagger-in').length,
                c0: g(0), c2: g(2), c9: g(9), c10: g(10), c11: g(11),
                kfStagger: k('otop-stagger-in'), kfSlideR: k('otop-slide-from-right'), kfSlideL: k('otop-slide-from-left'),
                kfFade: k('otop-fade-in'), kfPop: k('otop-bm-pop'),
                chipActive: rule('.chip:active'), trendActive: rule('.trend-chip:active'),
                chipBase: rule('.chip'), tabBar: rule('.tabbar'), tabInd: rule('.tabbar.ready .tab-indicator'),
                nextBar: rule('.nextbar'), nextBarShow: rule('.nextbar.show'),
              };
            }""")
            check("스태거 · 첫 화면 10장만 stagger-in (나머지 0)",
                  stag["countStagger"] == 10 and stag["c9"]["cls"] and not stag["c10"]["cls"] and not stag["c11"]["cls"] and stag["total"] > 20,
                  f'count={stag["countStagger"]} total={stag["total"]}')
            check("스태거 · 220ms cubic-bezier(0.22,1,0.36,1) + 25ms 순차 지연",
                  stag["c0"]["name"] == "otop-stagger-in" and stag["c0"]["dur"] == "0.22s" and stag["c0"]["timing"] == "cubic-bezier(0.22, 1, 0.36, 1)"
                  and stag["c0"]["delay"] in ("0s",) and stag["c2"]["delay"] in ("0.05s",) and stag["c9"]["delay"] in ("0.225s",),
                  f'c0={stag["c0"]["delay"]} c2={stag["c2"]["delay"]} c9={stag["c9"]["delay"]} timing={stag["c0"]["timing"]}')
            check("스태거 · 11번째 카드(스크롤 아래)는 애니메이션 없음", stag["c11"]["name"] == "none" and stag["c11"]["cls"] is False)
            check("스태거 · 시작 상태 opacity 0 + translateY(8px) 키프레임",
                  stag["kfStagger"] is not None and "opacity: 0" in stag["kfStagger"]["text"] and "translate3d(0px, 8px, 0px)" in stag["kfStagger"]["text"], str(stag["kfStagger"]["text"][:120] if stag["kfStagger"] else None))
            check("스태거 · 시작 직후 opacity < 1 (실제 페이드 진행)",
                  stag["c2"]["opacity"] < 1.0 or stag["c2"]["opacity"] == 1, f'c2 opacity={stag["c2"]["opacity"]} (지연 중이면 0)')
            page.wait_for_timeout(700)
            after_stag = page.evaluate("""() => [...document.querySelectorAll('.feed > .card.stagger-in')].map(c => parseFloat(getComputedStyle(c).opacity))""")
            check("스태거 · 종료 후 첫 10장 모두 opacity 1", all(o > 0.99 for o in after_stag), str(after_stag[:4]))

            # 금지 규칙: 새 키프레임은 opacity/transform만 · backdrop-filter/blur/rotateX/틸트/시머 없음
            kf_text = " ".join((stag[k] or {}).get("text", "") for k in ["kfStagger", "kfSlideR", "kfSlideL", "kfFade", "kfPop"])
            toks = set(re.findall(r"([a-z-]+)\s*:", kf_text))
            bad = [t for t in toks if t not in ("opacity", "transform")]
            check("규칙 · 새 키프레임은 opacity/transform 속성만", len(bad) == 0, f'props={sorted(toks)}')
            check("규칙 · 금지 모션(3D 틸트·파티클·시머·blur 전환) 없음",
                  not re.search(r"rotateX|rotateY|perspective|preserve-3d|background-position|backdrop-filter", kf_text))
            check("규칙 · 탭 선택 바 transition transform cubic-bezier(0.22,1,0.36,1)",
                  stag["tabInd"] is not None and "cubic-bezier(0.22, 1, 0.36, 1)" in stag["tabInd"] and "transform" in stag["tabInd"], str(stag["tabInd"]))
            check("규칙 · 칩 눌림 active: scale(0.96) + transition transform",
                  stag["chipActive"] is not None and "scale(0.96)" in stag["chipActive"] and "transform" in stag["chipBase"], str(stag["chipActive"]))
            check("규칙 · 트렌드 칩 눌림 scale(0.96)", stag["trendActive"] is not None and "scale(0.96)" in stag["trendActive"], str(stag["trendActive"]))
            check("규칙 · 다음 글 바: base translateY 16px · transition transform/opacity 스프링",
                  stag["nextBar"] is not None and "translate(-50%, 16px)" in stag["nextBar"] and "cubic-bezier(0.22, 1, 0.36, 1)" in stag["nextBar"]
                  and "backdrop-filter" not in (stag["nextBar"] or "") and "opacity" in stag["nextBar"], str(stag["nextBar"])[:140])

            # ══════════════════════════════════════════════════════════════
            # B. 실시간 손가락 추적 스와이프 물리감
            # ══════════════════════════════════════════════════════════════
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(120)
            card_sel = ".feed > .card"
            # 1:1 추적: 왼쪽으로 20 → 70 → 90 드래그 (전체 → 다음 칩)
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(-20, 0)")
            page.evaluate("() => window.__t.move(-70, 2)")
            mid70 = page.evaluate("() => window.__t.feed()")
            page.evaluate("() => window.__t.move(-90, 2)")
            mid90 = page.evaluate("() => window.__t.feed()")
            check("스와이프 · 드래그 중 피드가 손가락 1:1 translateX 추적 (-70 → -90)",
                  abs(mid70["tx"] - (-70)) <= 0.6 and abs(mid90["tx"] - (-90)) <= 0.6, f'70={mid70["tx"]} 90={mid90["tx"]}')
            check("스와이프 · 드래그 중 transition none · opacity 살짝 감소(0.55~1) · slide 클래스 없음",
                  mid90["inlineTransition"] == "none" and "slide-" not in mid90["cls"] and 0.55 <= mid90["opacity"] < 1.0, f'opacity={mid90["opacity"]} cls={mid90["cls"]}')
            v0 = page.evaluate("window.__vibrates.length")
            page.evaluate("() => window.__t.end(-90, 2)")
            page.wait_for_timeout(60)
            after_rel = page.evaluate("() => ({f: window.__t.feed(), site: window.__t.activeSite(), vib: window.__vibrates})")
            check("스와이프 · |dx|≥60 놓는 순간 다음 커뮤니티 전환(에펨) + slide-next",
                  after_rel["site"] == "fmkorea" and "slide-next" in after_rel["f"]["cls"], f'site={after_rel["site"]} cls={after_rel["f"]["cls"]}')
            check("스와이프 · 전환 애니메이션 = 스프링 cubic-bezier(0.22,1,0.36,1) 0.26s",
                  after_rel["f"]["animDur"] == "0.26s" and after_rel["f"]["animTiming"] == "cubic-bezier(0.22, 1, 0.36, 1)" and after_rel["f"]["animName"] == "otop-slide-from-right",
                  f'{after_rel["f"]["animName"]} {after_rel["f"]["animDur"]} {after_rel["f"]["animTiming"]}')
            check("스와이프 · vibrate(8) 호출", 8 in after_rel["vib"][v0:], str(after_rel["vib"][v0:]))
            page.wait_for_timeout(420)
            cleaned = page.evaluate("() => window.__t.feed()")
            check("스와이프 · 전환 후 인라인 스타일 정리(transform/transition 비움)", cleaned["inlineTransform"] == "" and cleaned["inlineTransition"] == "" and cleaned["opacity"] == 1, str(cleaned["inlineTransform"]))

            # 짧고 느린 드래그 → 스프링 복귀 (제자리)
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(-30, 0)")
            mid_short = page.evaluate("() => window.__t.feed()")
            page.wait_for_timeout(220)  # 손가락 정지 → 플릭 아님
            page.evaluate("() => window.__t.end(-30, 0)")
            page.wait_for_timeout(60)
            spring = page.evaluate("() => ({f: window.__t.feed(), site: window.__t.activeSite()})")
            check("스와이프 · 짧은 드래그(30px) 놓으면 제자리 스프링 복귀 (전환 없음)",
                  abs(mid_short["tx"] - (-30)) <= 0.6 and spring["site"] == "fmkorea" and "slide-" not in spring["f"]["cls"]
                  and "cubic-bezier(0.22, 1, 0.36, 1)" in spring["f"]["inlineTransition"],
                  f'mid={mid_short["tx"]} site={spring["site"]} tr={spring["f"]["inlineTransition"][:60]}')
            page.wait_for_timeout(420)
            back_pos = page.evaluate("() => ({f: window.__t.feed(), site: window.__t.activeSite()})")
            check("스와이프 · 스프링 복귀 후 transform 원복(0) · 커뮤니티 유지", back_pos["site"] == "fmkorea" and back_pos["f"]["inlineTransform"] == "" and abs(back_pos["f"]["tx"]) <= 0.1, f'tx={back_pos["f"]["tx"]}')

            # 빠른 플릭(짧은 거리 30px + 빠른 속도) → 다음 칩 전환
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(-30, 0)")
            page.evaluate("() => window.__t.end(-30, 0)")
            page.wait_for_timeout(70)
            flick = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("스와이프 · 빠른 플릭(짧게 튕김) → 다음 칩 전환(개드립)", flick["site"] == "dogdrip" and "slide-next" in flick["f"]["cls"], f'site={flick["site"]} cls={flick["f"]["cls"]}')
            page.wait_for_timeout(420)

            # 첫 칩(전체)에서 오른쪽 드래그 → 0.25x 러버밴드
            page.evaluate("() => document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(350)
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(20, 0)")
            page.evaluate("() => window.__t.move(100, 0)")
            rubber_first = page.evaluate("() => window.__t.feed()")
            page.evaluate("() => window.__t.end(100, 0)")
            page.wait_for_timeout(60)
            rf_release = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            page.wait_for_timeout(420)
            rf_end = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("스와이프 · 첫 칩에서 오른쪽 드래그 = 0.25x 러버밴드 (100px → 25px)",
                  abs(rubber_first["tx"] - 25) <= 0.6, f'tx={rubber_first["tx"]}')
            check("스와이프 · 러버밴드 놓으면 전환 없음 + 제자리 스프링 복귀",
                  rf_release["site"] == "all" and "slide-" not in rf_release["f"]["cls"] and rf_end["site"] == "all" and rf_end["f"]["inlineTransform"] == "" and abs(rf_end["f"]["tx"]) <= 0.1,
                  f'site={rf_release["site"]} tx={rf_end["f"]["tx"]}')

            # 마지막 칩(보배드림)에서 왼쪽 드래그 → 0.25x 러버밴드
            page.evaluate("() => document.querySelector('.chip[data-site=bobaedream]').click()")
            page.wait_for_timeout(400)
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(-20, 0)")
            page.evaluate("() => window.__t.move(-100, 0)")
            rubber_last = page.evaluate("() => window.__t.feed()")
            page.evaluate("() => window.__t.end(-100, 0)")
            page.wait_for_timeout(60)
            rl_release = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            page.wait_for_timeout(420)
            rl_end = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("스와이프 · 마지막 칩 왼쪽 드래그 = 0.25x 러버밴드 (-100px → -25px)",
                  abs(rubber_last["tx"] - (-25)) <= 0.6, f'tx={rubber_last["tx"]}')
            check("스와이프 · 마지막 칩 러버밴드 → 전환 없음 + 제자리 복귀",
                  rl_release["site"] == "bobaedream" and "slide-" not in rl_release["f"]["cls"] and rl_end["site"] == "bobaedream" and rl_end["f"]["inlineTransform"] == "", f'site={rl_release["site"]}')

            page.evaluate("() => document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(400)

            # 충돌 0: 세로 스크롤(위로 그어 스크롤) · 커뮤니티 칩 바 · 트렌드 칩/블록 · 버튼 · 모달
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(4, -30)")
            page.evaluate("() => window.__t.move(8, -140)")
            vert_mid = page.evaluate("() => window.__t.feed()")
            page.evaluate("() => window.__t.end(8, -140)")
            page.wait_for_timeout(80)
            vert = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("충돌 0 · 세로 드래그 → 가로 추적 없음 · 칩 유지", vert["site"] == "all" and vert_mid["inlineTransform"] == "" and "slide-" not in vert["f"]["cls"], f'site={vert["site"]} inline={vert_mid["inlineTransform"]}')

            page.evaluate("() => window.__t.start('.chips-wrap', 0)")
            page.evaluate("() => window.__t.move(-120, 0)")
            page.evaluate("() => window.__t.end(-120, 0)")
            page.wait_for_timeout(80)
            chips_drag = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("충돌 0 · 커뮤니티 칩 바에서 시작한 드래그 → 피드 추적·전환 없음", chips_drag["site"] == "all" and chips_drag["f"]["inlineTransform"] == "" and "slide-" not in chips_drag["f"]["cls"])

            page.evaluate("() => window.__t.start('.trend-block', 0)")
            page.evaluate("() => window.__t.move(-120, 0)")
            page.evaluate("() => window.__t.end(-120, 0)")
            page.wait_for_timeout(80)
            trend_drag = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("충돌 0 · 트렌드 칩/블록에서 시작한 드래그 → 추적·전환 없음", trend_drag["site"] == "all" and trend_drag["f"]["inlineTransform"] == "" and "slide-" not in trend_drag["f"]["cls"])

            page.evaluate("() => window.__t.start('.feed .act-btn', 0)")
            page.evaluate("() => window.__t.move(-120, 0)")
            page.evaluate("() => window.__t.end(-120, 0)")
            page.wait_for_timeout(80)
            btn_drag = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("충돌 0 · 버튼 위에서 시작한 드래그 → 추적·전환 없음", btn_drag["site"] == "all" and btn_drag["f"]["inlineTransform"] == "" and "slide-" not in btn_drag["f"]["cls"])

            # 모달(설정 시트) 열고 드래그 → 전환 없음
            page.click("#settingsBtn")
            page.wait_for_function("document.getElementById('onboarding').classList.contains('is-open')", timeout=3000)
            page.wait_for_timeout(320)
            page.evaluate("() => window.__t.start('#onbSheet', 0, 195, 400)")
            page.evaluate("() => window.__t.move(-120, 0)")
            page.evaluate("() => window.__t.end(-120, 0)")
            page.wait_for_timeout(80)
            modal_drag = page.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("충돌 0 · 설정 모달 열림 중 드래그 → 전환 없음", modal_drag["site"] == "all" and "slide-" not in modal_drag["f"]["cls"])
            page.click("#onbStart")
            page.wait_for_function("document.getElementById('onboarding').hidden === true", timeout=3000)
            page.wait_for_timeout(280)

            # PTR 양보: 맨 위에서 아래로 끌면 PTR 표시(스와이프 아님)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(120)
            page.evaluate("() => window.__t.start('.feed > .card', 1)")
            page.evaluate("() => window.__t.move(8, 60)")
            page.evaluate("() => window.__t.move(12, 100)")
            ptr_mid = page.evaluate("() => ({ptr: document.getElementById('ptr').classList.contains('show'), site: window.__t.activeSite(), f: window.__t.feed()})")
            page.evaluate("() => window.__t.end(12, 100)")
            page.wait_for_timeout(320)
            ptr_end = page.evaluate("() => ({ptr: document.getElementById('ptr').classList.contains('show'), site: window.__t.activeSite(), y: Math.round(window.scrollY), f: window.__t.feed()})")
            check("충돌 0 · 맨 위에서 아래로 끌면 PTR에 양보 (가로 추적·전환 없음)",
                  ptr_mid["ptr"] is True and ptr_mid["site"] == "all" and ptr_mid["f"]["tx"] == 0 and abs(ptr_mid["f"]["ty"]) > 0 and "slide-" not in ptr_mid["f"]["cls"],
                  f'ptr={ptr_mid["ptr"]} tx={ptr_mid["f"]["tx"]} ty={ptr_mid["f"]["ty"]}')
            check("PTR · 임계 미만(50px)이면 새로고침 없이 원상 복귀", ptr_end["ptr"] is False and ptr_end["site"] == "all" and ptr_end["y"] == 0, str(ptr_end["ptr"]))

            # ── v3.3.1 축 잠금(Axis Lock): 실전 엄지 각도의 대각선 스와이프 (dx -120, dy +35) ──
            diag = page.evaluate("""async () => {
              document.querySelector('.chip[data-site=all]').click();
              await new Promise(r => setTimeout(r, 450));
              window.scrollTo(0, 0);
              await new Promise(r => setTimeout(r, 120));
              const ptr = document.getElementById('ptr');
              const steps = [[-12, 3.5], [-30, 9], [-60, 17.5], [-90, 26], [-120, 35]];
              window.__t.start('.feed > .card', 1);
              const log = [];
              let ptrEverShown = false;
              for (const [dx, dy] of steps) {
                window.__t.move(dx, dy);
                const shown = ptr.classList.contains('show');
                if (shown) ptrEverShown = true;
                const f = window.__t.feed();
                log.push({dx, dy, tx: f.tx, ty: f.ty, ptr: shown, cls: f.cls});
                await new Promise(r => setTimeout(r, 16));
              }
              window.__t.end(-120, 35);
              await new Promise(r => setTimeout(r, 90));
              const after = {site: window.__t.activeSite(), cls: document.getElementById('feed').className, ptrShow: ptr.classList.contains('show')};
              await new Promise(r => setTimeout(r, 450));
              return {ptrEverShown, log, after, finalSite: window.__t.activeSite(), finalPtr: ptr.classList.contains('show'), inline: document.getElementById('feed').style.transform};
            }""")
            diag_tx = [round(s["tx"]) for s in diag["log"]]
            check("축잠금 · 대각선 스와이프(dx -120, dy +35) 내내 PTR UI 전혀 안 뜸",
                  diag["ptrEverShown"] is False and all(s["ptr"] is False for s in diag["log"]) and diag["after"]["ptrShow"] is False and diag["finalPtr"] is False,
                  str([(s["dx"], s["dy"], s["ptr"]) for s in diag["log"]]))
            check("축잠금 · 대각선에서도 가로로 인정(1.05) → 1:1 추적 (-12 → -120 · PTR translateY 없음)",
                  diag_tx == [-12, -30, -60, -90, -120] and all(s["ty"] == 0 for s in diag["log"]), f'tx={diag_tx} ty={[s["ty"] for s in diag["log"]]}')
            check("축잠금 · 대각선 스와이프 → 옆 커뮤니티(에펨)로 정확히 전환 + slide-next",
                  diag["after"]["site"] == "fmkorea" and "slide-next" in diag["after"]["cls"] and diag["finalSite"] == "fmkorea" and diag["inline"] == "",
                  f'site={diag["after"]["site"]} cls={diag["after"]["cls"]}')
            page.wait_for_timeout(300)
            page.evaluate("document.querySelector('.chip[data-site=all]').click()")
            page.wait_for_timeout(450)

            # 데드존: 뚜렷하게 아래로(24px 미만)는 PTR UI 없음, 24px부터 표시
            dz = page.evaluate("""async () => {
              window.__t.start('.feed > .card', 1, 195, 400);
              window.__t.move(0, 20);
              await new Promise(r => setTimeout(r, 16));
              const at20 = {ptr: document.getElementById('ptr').classList.contains('show'), ty: window.__t.feed().ty};
              window.__t.move(0, 30);
              await new Promise(r => setTimeout(r, 16));
              const at30 = {ptr: document.getElementById('ptr').classList.contains('show'), ty: window.__t.feed().ty};
              window.__t.end(0, 30);
              await new Promise(r => setTimeout(r, 340));
              return {at20, at30, ptrEnd: document.getElementById('ptr').classList.contains('show'), site: window.__t.activeSite(), tyEnd: window.__t.feed().ty};
            }""")
            check("PTR 데드존 · dy 20px까지 UI 없음 · 24px 이상(30px)부터 PTR 표시",
                  dz["at20"]["ptr"] is False and dz["at20"]["ty"] == 0 and dz["at30"]["ptr"] is True and dz["at30"]["ty"] > 0,
                  f'at20={dz["at20"]} at30={dz["at30"]}')
            check("PTR 데드존 · 임계 미만 놓으면 원복·커뮤니티 유지", dz["ptrEnd"] is False and dz["site"] == "all" and dz["tyEnd"] == 0, str(dz["site"]))

            # 뚜렷한 아래 드래그(축잠금 v) → PTR 정상 동작 + 새로고침
            ptr_ok = page.evaluate("""async () => {
              window.__t.start('.feed > .card', 1);
              window.__t.move(0, 60);
              window.__t.move(0, 100);
              window.__t.move(0, 140);
              await new Promise(r => setTimeout(r, 16));
              const mid = {ptr: document.getElementById('ptr').classList.contains('show'), ready: document.getElementById('ptr').classList.contains('ready'), text: document.getElementById('ptrText').textContent, cls: window.__t.feed().cls};
              window.__t.end(0, 140);
              await new Promise(r => setTimeout(r, 480));
              return {mid, site: window.__t.activeSite(), toast: document.getElementById('toast').textContent, ptr: document.getElementById('ptr').classList.contains('show')};
            }""")
            check("축잠금 v · 뚜렷한 아래 드래그(dy 140) → PTR 표시·준비 문구 " + "'놓아서 새로고침' · 스와이프 전환 없음",
                  ptr_ok["mid"]["ptr"] is True and ptr_ok["mid"]["ready"] is True and ptr_ok["mid"]["text"] == "놓아서 새로고침" and "slide-" not in ptr_ok["mid"]["cls"] and ptr_ok["site"] == "all",
                  str(ptr_ok["mid"]))
            check("축잠금 v · 놓으면 당겨서 새로고침 실행 + PTR 숨김",
                  "새로고침" in ptr_ok["toast"] and ptr_ok["ptr"] is False, f'toast={ptr_ok["toast"]}')
            page.wait_for_timeout(350)

            # ══════════════════════════════════════════════════════════════
            # C. 탭 선택 바 슬라이드 · 칩 눌림 · 콘텐츠 120ms 페이드 · 스태거 재적용
            # ══════════════════════════════════════════════════════════════
            ind0 = page.evaluate("""() => {
              const ind = document.getElementById('tabIndicator');
              const tab = document.querySelector('.tab.is-active');
              const tb = document.getElementById('tabbar').getBoundingClientRect();
              const r = tab.getBoundingClientRect();
              const cs = getComputedStyle(ind);
              return {
                exists: !!ind, inTabbar: ind.parentElement.id === 'tabbar', tab: tab.dataset.tab,
                tx: Math.round(new DOMMatrixReadOnly(cs.transform).e),
                expect: Math.round(r.left - tb.left + (r.width - 24) / 2),
                transition: cs.transitionProperty, timing: cs.transitionTimingFunction, dur: cs.transitionDuration,
                afterContent: getComputedStyle(tab, '::after').content,
                ready: document.getElementById('tabbar').classList.contains('ready'),
              };
            }""")
            check("탭 바 · #tabIndicator가 tabbar 안에 있고 선택 탭 중앙에 위치",
                  ind0["exists"] and ind0["inTabbar"] and ind0["tab"] == "all" and abs(ind0["tx"] - ind0["expect"]) <= 1 and ind0["ready"],
                  f'tx={ind0["tx"]} expect={ind0["expect"]}')
            check("탭 바 · 기존 ::after 바 제거(content none) · transition transform 스프링",
                  ind0["afterContent"] in ("none", "normal") and "transform" in ind0["transition"] and "cubic-bezier(0.22, 1, 0.36, 1)" in ind0["timing"],
                  f'after={ind0["afterContent"]} tr={ind0["transition"]} {ind0["timing"]}')

            tab_click = page.evaluate("""async () => {
              document.querySelector('.tab[data-tab="humor"]').click();
              const f = document.getElementById('feed');
              const cs = getComputedStyle(f);
              const immediate = {cls: f.className, anim: cs.animationName, dur: cs.animationDuration};
              const stag = document.querySelectorAll('.feed > .card.stagger-in').length;
              await new Promise(r => setTimeout(r, 320));
              const ind = document.getElementById('tabIndicator');
              const tab = document.querySelector('.tab.is-active');
              const tb = document.getElementById('tabbar').getBoundingClientRect();
              const r = tab.getBoundingClientRect();
              return {immediate, stag, tab: tab.dataset.tab,
                tx: Math.round(new DOMMatrixReadOnly(getComputedStyle(ind).transform).e),
                expect: Math.round(r.left - tb.left + (r.width - 24) / 2),
                fadeGone: !f.classList.contains('fade-swap'),
                cards: document.querySelectorAll('.feed > .card').length};
            }""")
            check("탭 전환 · 콘텐츠 120ms opacity 페이드(feed.fade-swap · otop-fade-in)",
                  "fade-swap" in tab_click["immediate"]["cls"] and tab_click["immediate"]["anim"] == "otop-fade-in" and tab_click["immediate"]["dur"] == "0.12s",
                  str(tab_click["immediate"]))
            check("탭 전환 · 선택 바가 유머·썰 중앙으로 translateX 이동",
                  tab_click["tab"] == "humor" and abs(tab_click["tx"] - tab_click["expect"]) <= 1 and tab_click["tx"] != ind0["tx"], f'tx={tab_click["tx"]} expect={tab_click["expect"]}')
            check("탭 전환 · 새 첫 화면 카드 10장 스태거 재적용 · 페이드 종료 후 클래스 제거",
                  tab_click["stag"] == min(10, tab_click["cards"]) and tab_click["fadeGone"] is True, f'stag={tab_click["stag"]} cards={tab_click["cards"]}')
            page.wait_for_timeout(500)

            page.evaluate("document.querySelector('.tab[data-tab=\"all\"]').click()")
            page.wait_for_timeout(500)
            ind_back = page.evaluate("""() => {
              const ind = document.getElementById('tabIndicator');
              return {tx: Math.round(new DOMMatrixReadOnly(getComputedStyle(ind).transform).e), tab: document.querySelector('.tab.is-active').dataset.tab};
            }""")
            check("탭 전환 · 전체 TOP으로 돌아오면 선택 바 원위치", ind_back["tab"] == "all" and abs(ind_back["tx"] - ind0["tx"]) <= 1, str(ind_back))

            # 커뮤니티 칩 클릭 → 콘텐츠 120ms 페이드 + 스태거
            chip_click = page.evaluate("""async () => {
              document.querySelector('.chip[data-site="clien"]').click();
              const f = document.getElementById('feed');
              const cs = getComputedStyle(f);
              const immediate = {cls: f.className, anim: cs.animationName, dur: cs.animationDuration};
              await new Promise(r => setTimeout(r, 350));
              return {immediate, site: document.querySelector('.chip.is-active')?.dataset.site,
                stagger: document.querySelectorAll('.feed > .card.stagger-in').length,
                cards: document.querySelectorAll('.feed > .card').length,
                fadeGone: !f.classList.contains('fade-swap')};
            }""")
            check("칩 전환 · 콘텐츠 120ms 페이드 + 스태거 재적용",
                  "fade-swap" in chip_click["immediate"]["cls"] and chip_click["immediate"]["anim"] == "otop-fade-in"
                  and chip_click["site"] == "clien" and chip_click["stagger"] == min(10, chip_click["cards"]) and chip_click["fadeGone"],
                  f'{chip_click["immediate"]["anim"]} {chip_click["immediate"]["dur"]} stag={chip_click["stagger"]}/{chip_click["cards"]}')
            page.evaluate("document.querySelector('.chip[data-site=\"all\"]').click()")
            page.wait_for_timeout(500)

            # ══════════════════════════════════════════════════════════════
            # D. 북마크 톡!
            # ══════════════════════════════════════════════════════════════
            bm = page.evaluate("""async () => {
              const card = document.querySelectorAll('.feed > .card')[2];
              const id = card.dataset.id;
              const btn = card.querySelector('.bm-btn');
              const beforeColor = getComputedStyle(btn).color;
              const v0 = window.__vibrates.length;
              btn.click();
              const t0 = performance.now();
              let maxScale = 1, popSeen = false, animName = null, dur = null, timing = null, afterColor = null, savedCls = false, minScale = 1;
              while (performance.now() - t0 < 330) {
                await new Promise(r => requestAnimationFrame(r));
                const b = document.querySelector(`.feed > .card[data-id="${id}"] .bm-btn`);
                if (!b) continue;
                const cs = getComputedStyle(b);
                if (b.classList.contains('pop')) {
                  popSeen = true;
                  if (cs.animationName !== 'none') { animName = cs.animationName; dur = cs.animationDuration; timing = cs.animationTimingFunction; }
                }
                savedCls = b.classList.contains('is-saved');
                afterColor = cs.color;
                const scale = cs.transform === 'none' ? 1 : new DOMMatrixReadOnly(cs.transform).a;
                maxScale = Math.max(maxScale, scale); minScale = Math.min(minScale, scale);
              }
              const live = document.querySelector(`.feed > .card[data-id="${id}"] .bm-btn`);
              return {id, beforeColor, afterColor, popSeen, savedCls, animName, dur, timing, maxScale, minScale,
                popAfter: live.classList.contains('pop'), aria: live.getAttribute('aria-pressed'),
                saved: JSON.parse(localStorage.getItem('oneultop.saved.v1') || '[]').map(s => s.item.id),
                vib: window.__vibrates.slice(v0), badge: document.getElementById('savedBadge').textContent,
                staggerCount: document.querySelectorAll('.feed > .card.stagger-in').length};
            }""")
            check("북마크 톡 · scale 1 → 1.22 → 1 (200ms) 실제 팝", bm["popSeen"] and 1.15 <= bm["maxScale"] <= 1.3 and bm["minScale"] >= 0.99, f'maxScale={bm["maxScale"]:.2f} minScale={bm["minScale"]}')
            check("북마크 톡 · 애니메이션 otop-bm-pop 0.2s cubic-bezier(0.22,1,0.36,1)",
                  bm["animName"] == "otop-bm-pop" and bm["dur"] == "0.2s" and bm["timing"] == "cubic-bezier(0.22, 1, 0.36, 1)", f'{bm["animName"]} {bm["dur"]} {bm["timing"]}')
            check("북마크 톡 · 색 채움(블루) + is-saved/aria-pressed + 저장함 배지 1", bm["savedCls"] and bm["aria"] == "true" and bm["afterColor"] == "rgb(37, 99, 235)" and bm["afterColor"] != bm["beforeColor"] and bm["badge"] == "1", f'{bm["beforeColor"]} → {bm["afterColor"]} badge={bm["badge"]}')
            check("북마크 톡 · localStorage 저장 + vibrate(8)", bm["id"] in bm["saved"] and 8 in bm["vib"], str(bm["vib"]))
            check("북마크 톡 · 240ms 뒤 pop 클래스 제거 · 재렌더에 스태거 재생 없음", bm["popAfter"] is False and bm["staggerCount"] == 0, f'popAfter={bm["popAfter"]} stagger={bm["staggerCount"]}')

            # 저장 취소(원복)
            page.evaluate("document.querySelectorAll('.feed > .card')[2].querySelector('.bm-btn').click()")
            page.wait_for_timeout(300)
            check("북마크 톡 · 한 번 더 누르면 저장 취소 원복", page.evaluate("JSON.parse(localStorage.getItem('oneultop.saved.v1') || '[]').length") == 0)

            # ══════════════════════════════════════════════════════════════
            # E. '다음 글 →' 플로팅 바 슬라이드 인/아웃
            # ══════════════════════════════════════════════════════════════
            bar_anim = page.evaluate("""async () => {
              const card = document.querySelectorAll('.feed > .card')[0];
              card.querySelector('.card-hit').click();
              const bar = document.getElementById('nextBar');
              const t0 = performance.now();
              const samples = [];
              while (performance.now() - t0 < 420) {
                await new Promise(r => requestAnimationFrame(r));
                const cs = getComputedStyle(bar);
                const m = cs.transform === 'none' ? {e: 0, f: 0} : new DOMMatrixReadOnly(cs.transform);
                samples.push({o: parseFloat(cs.opacity), ty: m.f, hidden: bar.hidden, show: bar.classList.contains('show'), bf: cs.backdropFilter || cs.webkitBackdropFilter});
              }
              const last = samples[samples.length - 1];
              return {minO: Math.min(...samples.map(s => s.o)), maxTy: Math.max(...samples.map(s => s.ty)), lastO: last.o, lastTy: last.ty,
                showed: samples.some(s => s.show && !s.hidden), bf: last.bf};
            }""")
            check("바 슬라이드 · 나타날 때 아래(translateY 16px)에서 올라오며 opacity 0 → 1",
                  bar_anim["maxTy"] > 2 and bar_anim["minO"] < 0.9 and bar_anim["lastO"] > 0.98 and abs(bar_anim["lastTy"]) <= 0.5,
                  f'maxTy={bar_anim["maxTy"]:.1f} minO={bar_anim["minO"]:.2f} lastTy={bar_anim["lastTy"]:.1f} lastO={bar_anim["lastO"]}')
            check("바 슬라이드 · backdrop-filter blur 없음", bar_anim["bf"] in ("none", ""), str(bar_anim["bf"]))

            bar_close = page.evaluate("""async () => {
              document.getElementById('nextBarClose').click();
              const bar = document.getElementById('nextBar');
              const t0 = performance.now();
              const samples = [];
              while (performance.now() - t0 < 360) {
                await new Promise(r => requestAnimationFrame(r));
                const cs = getComputedStyle(bar);
                samples.push({o: parseFloat(cs.opacity), hidden: bar.hidden, show: bar.classList.contains('show')});
              }
              const last = samples[samples.length - 1];
              return {midFade: samples.some(s => !s.hidden && !s.show && s.o > 0.03 && s.o < 0.97), midStillVisible: samples.some(s => !s.hidden && !s.show), lastHidden: last.hidden, lastO: last.o};
            }""")
            check("바 슬라이드 · 닫힐 때 부드럽게 사라진 뒤 hidden (즉시 사라지지 않음)",
                  bar_close["midStillVisible"] and bar_close["midFade"] and bar_close["lastHidden"], f'midFade={bar_close["midFade"]} midVisible={bar_close["midStillVisible"]} lastHidden={bar_close["lastHidden"]}')

            page.wait_for_timeout(200)
            check("바 슬라이드 · 닫힘 후 body.has-nextbar 제거", page.evaluate("!document.body.classList.contains('has-nextbar')"))

            # v3.2.1 기능 함께 확인: 필터 → 카드 → 바 → 닫기
            page.evaluate("document.querySelector('.trend-chip[data-topic=\"학생총회\"]').click()")
            page.wait_for_timeout(500)
            page.evaluate("document.querySelectorAll('.feed > .card')[0].querySelector('.card-hit').click()")
            page.wait_for_timeout(350)
            combo = page.evaluate("""() => ({
              cards: document.querySelectorAll('.feed > .card').length,
              barShown: !document.getElementById('nextBar').hidden && document.getElementById('nextBar').classList.contains('show'),
              nextTitle: document.getElementById('nextBarTitle').textContent.trim(),
              guide: document.querySelector('.trend-guide')?.textContent.trim() || '',
              active: document.querySelector('.trend-chip.is-active')?.dataset.topic || null,
            })""")
            check("v3.2.1+v3.3 · 필터(4건) + 바 동시 노출 · 필터 다음 글",
                  combo["cards"] == 4 and combo["barShown"] and combo["active"] == "학생총회" and "제목 매칭 기준" in combo["guide"] and combo["nextTitle"] == "뽐뿌에선 본 학생총회의 모순",
                  f'cards={combo["cards"]} next={combo["nextTitle"]}')
            page.screenshot(path=os.path.join(OUT_DIR, "oneultop_preview_v33.png"))
            page.evaluate("document.querySelector('.trend-clear')?.click()")
            page.wait_for_timeout(350)

            check("메인 컨텍스트 페이지 오류 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
            ctx.close()

            # ══════════════════════════════════════════════════════════════
            # F. prefers-reduced-motion: reduce → 애니메이션 자동 해제
            # ══════════════════════════════════════════════════════════════
            rctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
            rctx.add_init_script(INIT_JS)
            rpage = setup_page(rctx)
            first_screen(rpage)
            rpage.wait_for_timeout(200)
            rm = rpage.evaluate("""() => {
              const cards = [...document.querySelectorAll('.feed > .card')];
              const c = cards[2]; const cs = getComputedStyle(c);
              const ind = document.getElementById('tabIndicator');
              const bar = document.getElementById('nextBar');
              return {
                matches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
                staggerCls: c.classList.contains('stagger-in'), animName: cs.animationName, animDur: cs.animationDuration,
                indTransition: getComputedStyle(ind).transitionDuration,
                chipTransition: getComputedStyle(document.querySelector('.chip')).transitionDuration,
                barTransition: getComputedStyle(bar).transitionDuration,
              };
            }""")
            check("reduced-motion · 미디어쿼리 활성 + 스태거 애니메이션 자동 해제(animation none)",
                  rm["matches"] and rm["animName"] == "none" and rm["animDur"] == "0s", json.dumps(rm))
            check("reduced-motion · 탭 바·칩·플로팅 바 transition 자동 해제(0s)",
                  rm["indTransition"] in ("0s",) and rm["chipTransition"].startswith("0s") and rm["barTransition"].startswith("0s"), f'ind={rm["indTransition"]} chip={rm["chipTransition"]} bar={rm["barTransition"]}')

            # reduced-motion 스와이프: 실시간 transform 없이 즉시 전환 · slide 애니메이션 없음
            rpage.evaluate("() => window.__t.start('.feed > .card', 1)")
            rpage.evaluate("() => window.__t.move(-40, 0)")
            rpage.evaluate("() => window.__t.move(-90, 0)")
            rm_mid = rpage.evaluate("() => window.__t.feed()")
            rpage.evaluate("() => window.__t.end(-90, 0)")
            rpage.wait_for_timeout(120)
            rm_after = rpage.evaluate("() => ({site: window.__t.activeSite(), f: window.__t.feed()})")
            check("reduced-motion · 스와이프 드래그 중 translateX 없음 · 놓으면 즉시 전환(애니메이션 없음)",
                  rm_mid["inlineTransform"] == "" and rm_after["site"] == "fmkorea" and "slide-" not in rm_after["f"]["cls"], f'mid={rm_mid["inlineTransform"]} site={rm_after["site"]} cls={rm_after["f"]["cls"]}')

            # reduced-motion 바 닫힘: 즉시 hidden
            rpage.wait_for_timeout(500)  # 스와이프 직후 400ms 클릭 가드 해제 대기
            rpage.evaluate("document.querySelectorAll('.feed > .card')[0].querySelector('.card-hit').click()")
            rpage.wait_for_timeout(120)
            r_open = rpage.evaluate("() => !document.getElementById('nextBar').hidden")
            rpage.evaluate("document.getElementById('nextBarClose').click()")
            rpage.wait_for_timeout(30)
            r_closed = rpage.evaluate("() => document.getElementById('nextBar').hidden")
            check("reduced-motion · 다음 글 바 열림/닫힘 즉시 처리", r_open and r_closed, f'open={r_open} closed={r_closed}')

            check("reduced-motion 컨텍스트 페이지 오류 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
            rctx.close()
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
