/**
 * views/ved-symbol.js
 *
 * The legend column of a ведомость («Обозн.», column kind `sym`): the symbol of a row is drawn by the code that draws the element on the plan
 * (view2d/symbol-ops), fitted into a box of the row in paper millimetres. The same primitives go to the window and to the print as an inline SVG
 * (a vector), to the sheet as canvas paths (so that DXF gets the primitives), the CSV / XLSX skip the column.
 */
import { esc } from '../uikit/index.js';
import { symbolOps } from '../view2d/symbol-ops.js';

/** A colour that is safe to put into an SVG attribute. */
const svgCol = c => (/^#[0-9a-f]{3,8}$/i.test(c) || /^rgb\(\d+,\d+,\d+\)$/.test(c) || /^[a-z]+$/i.test(c) ? c : '#111');
/**
 * The symbol of a descriptor fitted into a box of w × h mm: { ops (in mm, y down, centred on the origin) } or null. The line widths are in mm
 * (0.2 for the strokes of an element, the width of the sample for a line), the texts not smaller than 1.2 mm.
 * @param {object} sym descriptor of a symbol (view2d/symbol-ops)
 * @param {number} w
 * @param {number} h
 */
export function vedSymFit(sym, w, h) {
  const S = symbolOps(sym);
  if (!S) return null;
  const k = Math.min(w / S.w, h / S.h);
  const line = sym.k === 'line';
  const ops = S.ops.map(o =>
    o.t === 'p'
      ? {
          ...o,
          pts: o.pts.map(([x, y]) => [x * k, y * k]),
          lw: line ? Math.max(0.3, Math.min(1.2, +sym.mm || 0.6)) : 0.2,
          dash: o.dash ? o.dash.map(d => Math.max(0.4, d * k)) : null
        }
      : { ...o, x: o.x * k, y: o.y * k, size: Math.max(1.2, o.size * k) }
  );
  return { ops, w: S.w * k, h: S.h * k };
}
/** The markup of the primitives (already built with escaped values) as it is. */
function vsRaw(b) {
  return String(b);
}
/**
 * The symbol as inline SVG of w × h mm ('' when it draws nothing): vector, one font — the text is in the svg `text`.
 * @param {object} sym descriptor
 * @param {number} w
 * @param {number} h
 */
export function vedSymSvg(sym, w, h) {
  const F = vedSymFit(sym, Math.max(0.5, w - 1), Math.max(0.5, h - 1));
  if (!F) return '';
  let b = '';
  for (const o of F.ops) {
    if (o.t === 'p') {
      const pts = o.pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
      const tag = o.closed ? 'polygon' : 'polyline';
      const col = svgCol(o.col);
      b +=
        o.k === 'f'
          ? `<${esc(tag)} points="${esc(pts)}" fill="${esc(col)}" stroke="none"/>`
          : `<${esc(tag)} points="${esc(pts)}" fill="none" stroke="${esc(col)}" stroke-width="${o.lw.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"${o.dash ? ` stroke-dasharray="${o.dash.map(d => d.toFixed(2)).join(' ')}"` : ''}/>`;
    } else
      b += `<text x="${o.x.toFixed(2)}" y="${o.y.toFixed(2)}" font-size="${o.size.toFixed(2)}" text-anchor="${o.al === 'center' ? 'middle' : o.al === 'right' ? 'end' : 'start'}" fill="${esc(svgCol(o.col))}" font-family="inherit">${esc(o.text)}</text>`;
  }
  return `<svg class="vsym" xmlns="http://www.w3.org/2000/svg" viewBox="${(-w / 2).toFixed(2)} ${(-h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm">${vsRaw(b)}</svg>`;
}
