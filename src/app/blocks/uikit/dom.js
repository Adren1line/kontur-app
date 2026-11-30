/**
 * uikit/dom.js
 *
 * Generic DOM and text helpers for property forms: HTML escaping, colour check.
 */
/** Text → HTML text or attribute value (both quote kinds escaped). */
export const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
/** A number for markup: the value as a finite number (a string or anything else from a file → the fallback, default 0). */
export const escNum = (v, fb = 0) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fb;
};

export function hexOk(h) {
  return /^#[0-9a-f]{6}$/i.test(h || '');
}

