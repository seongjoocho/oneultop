/* ============================================================
   v1.4 — iOS 푸시 알림(OneSignal) 상태 계산 · 문구 (순수 함수)
   native.js 가 설정 시트의 「알림」 스위치를 그리고 동작을 고를 때 씁니다.
   node --test 로 검증합니다.
   ============================================================ */

/** 설정 시트 스위치 아래에 보여 줄 상태 한 줄 설명 */
export const PUSH_TEXT = {
  loading: '알림을 준비하고 있어요',
  unavailable: '알림을 준비하지 못했어요',
  ask: '켜면 알림 권한을 한 번 여쭤봐요',
  denied: 'iOS 설정에서 알림을 허용해 주세요 · 스위치를 누르면 설정이 열려요',
  on: '켜짐 · 인기글이 올라오면 알려 드려요',
  off: '꺼짐 · 켜면 다시 받을 수 있어요',
};

/**
 * 스위치에 그릴 상태.
 * @param {{ hasPermission: boolean, optedIn: boolean, canAsk: boolean }} s
 *   hasPermission: iOS 알림 권한 허용됨 · optedIn: OneSignal 구독 켜짐 · canAsk: 아직 시스템 팝업을 띄울 수 있음
 * @returns {{ checked: boolean, state: 'on'|'off'|'ask'|'denied', text: string }}
 */
export function pushView({ hasPermission, optedIn, canAsk }) {
  if (hasPermission && optedIn) return { checked: true, state: 'on', text: PUSH_TEXT.on };
  if (hasPermission) return { checked: false, state: 'off', text: PUSH_TEXT.off };
  if (canAsk) return { checked: false, state: 'ask', text: PUSH_TEXT.ask };
  return { checked: false, state: 'denied', text: PUSH_TEXT.denied };
}

/**
 * 사용자가 스위치를 켜거나 끌 때 해야 할 일.
 * @param {{ hasPermission: boolean, optedIn: boolean, canAsk: boolean }} s
 * @param {boolean} wantOn 스위치를 켜려는지
 * @returns {'requestPermission'|'openSettings'|'optIn'|'optOut'|'noop'}
 */
export function pushAction(s, wantOn) {
  if (wantOn) {
    if (s.hasPermission && s.optedIn) return 'noop';
    if (s.hasPermission) return 'optIn';
    if (s.canAsk) return 'requestPermission';
    return 'openSettings';
  }
  if (s.optedIn) return 'optOut';
  return 'noop';
}
