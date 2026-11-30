import { dimS, fdScale, niceK, svgT } from './furniture-drawings.js';
import { esc, escNum } from '../uikit/dom.js';

/**
 * blocks/furniture/sheet-island
 *
 * The drawing sheet of an island or a bar counter without cabinets: the plan of the tops, the panels and the supports (legs, a pipe, a column) with the overall
 * sizes and a short list. The geometry comes from the island model (`plan` of XT.kisland.furn), the sheet helpers from furniture-drawings.
 */



/** SVG polygon of the points pts ([x, y] in plan mm) mapped by X, Y to the sheet. */
const polySvg = (pts, X, Y, sw, fill, dash = '') =>
  `<polygon points="${pts.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(' ')}" fill="${esc(fill)}" stroke="#000" stroke-width="${escNum(sw)}"${dash ? ` stroke-dasharray="${esc(dash)}"` : ''}/>`;
/** Sheet: the plan of an island / bar counter without cabinets — tops, panels, supports, the overall sizes; returns { body, scale }. */
export function fdGeneralPlan(M) {
  const m = M.plan;
  const pts = [...m.tops.flatMap(t => t.poly), ...m.panels.flatMap(p => p.poly), ...m.legs.map(l => [l.x, l.y])];
  let s = svgT(25, 14, M.title, 4.2);
  if (!pts.length) return { body: s + svgT(25, 24, 'Нет деталей для чертежа.', 3), scale: '—' };
  const x0 = Math.min(...pts.map(q => q[0])),
    x1 = Math.max(...pts.map(q => q[0])),
    y0 = Math.min(...pts.map(q => q[1])),
    y1 = Math.max(...pts.map(q => q[1]));
  const w = Math.max(1, x1 - x0),
    h = Math.max(1, y1 - y0);
  const k = niceK(Math.min(330 / w, 150 / h));
  const ox = 45 + (330 - w * k) / 2,
    oy = 40;
  // the plan is drawn as seen from above: +y of the item goes down the sheet
  const X = x => ox + (x - x0) * k,
    Y = y => oy + (y - y0) * k;
  s += svgT(25, 24, 'Вид сверху. Тонкая линия — боковины и панели, серая заливка — столешница, кружки — опоры.', 2.6);
  for (const p of m.panels) s += polySvg(p.poly, X, Y, 0.3, '#eee');
  for (const t of m.tops) s += polySvg(t.poly, X, Y, 0.5, '#f4f1ea', '3 1.5');
  for (const l of m.legs)
    s += `<circle cx="${X(l.x).toFixed(2)}" cy="${Y(l.y).toFixed(2)}" r="${Math.max(0.8, l.r * k).toFixed(2)}" fill="#999" stroke="#000" stroke-width="0.3"/>`;
  s += dimS(X(x0), Y(y1), X(x1), Y(y1), 8, w, 3) + dimS(X(x0), Y(y0), X(x0), Y(y1), 8, h, 3);
  const by = oy + h * k + 24;
  const lines = [];
  for (const t of m.tops)
    lines.push(`${t.tag}: толщина ${Math.round(t.th)} мм, высота верха ${Math.round(t.z + t.th)} мм`);
  const kinds = {};
  for (const l of m.legs) kinds[l.kind] = (kinds[l.kind] || 0) + 1;
  const kn = { pipe: 'труба-опора', column: 'колонна', leg: 'ножка' };
  for (const [kd, q] of Object.entries(kinds)) lines.push(`Опоры: ${kn[kd] || kd} × ${q}`);
  for (const p of m.panels) lines.push(`${p.tag}: высота ${Math.round(p.z1 - p.z0)} мм`);
  [...new Set(lines)].slice(0, 12).forEach((t, i) => (s += svgT(25, by + i * 5.5, t, 2.8)));
  return { body: s, scale: fdScale(k) };
}

