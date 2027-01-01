/* ============================================================
   오늘의탑 v1.4.1 — 네이티브 공유 브리지 도우미 (순수 함수)
   app.js 의 navigator.share({ title, text, url }) 호출을
   Capacitor Share(OS 공유 시트) 인자로 정리합니다.
   ============================================================ */

/** 웹 Share API 모양을 Capacitor Share 인자로 정리 — 빈 값은 빼고, dialogTitle 은 Android 만 */
export function toSharePayload(data = {}, platform = '') {
  const out = {};
  const title = typeof data?.title === 'string' ? data.title.trim() : '';
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  const url = typeof data?.url === 'string' ? data.url.trim() : '';
  if (title) out.title = title;
  if (text) out.text = text;
  if (url) out.url = url;
  if (platform === 'android') out.dialogTitle = (typeof data?.dialogTitle === 'string' && data.dialogTitle.trim()) || '공유하기';
  return out;
}

/** 공유할 내용이 하나도 없으면 OS 공유 시트를 열지 않는다 */
export function canShare(data) {
  const p = toSharePayload(data);
  return !!(p.title || p.text || p.url);
}
