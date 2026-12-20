/**
 * blocks/views/schemes
 *
 * Generated schemes for sheets: the single-line diagram of the apartment panel (input, main switch, meter, surge
 * protection, fire RCD, the bus, every group with its device, cable, power, current and length, a table of groups).
 * Returned as standalone SVG in millimetres.
 */
import { S } from '../../core/document.js';
import { groupStats } from '../../ui/mep-dialog.js';
import { brkA, groupPhases, panelDesignations } from '../routing/index.js';
import { esc } from '../uikit/index.js';

const t = (x, y, s, sz = 2.5, a = 'middle', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${sz}" text-anchor="${a}" font-family="Arial Narrow, Arial, sans-serif" ${extra}>${esc(String(s))}</text>`;
const l = (x1, y1, x2, y2, w = 0.25) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="${w}"/>`;
const r = (x, y, w, h, sw = 0.25) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="${sw}"/>`;
/** circuit breaker on a vertical line at x from y to y + 10: contact with a cross */
function qf(x, y) {
  return (
    l(x, y, x, y + 3, 0.5) +
    l(x, y + 3, x + 2.5, y + 8, 0.5) +
    l(x, y + 8, x, y + 10, 0.5) +
    l(x - 1, y + 2, x + 1, y + 4) +
    l(x + 1, y + 2, x - 1, y + 4)
  );
}
function rcd(x, y, lbl) {
  return r(x - 3, y, 6, 8, 0.35) + t(x, y + 5, lbl, 1.8) + l(x, y + 8, x, y + 10, 0.5);
}
/** Single-line diagram of the panel as SVG (mm). */
export function elecSchemeSvg() {
  const st = groupStats();
  const G = (S.elec.groups || []).filter(g => String(g.brk) !== '—');
  const n = Math.max(1, G.length);
  const colW = 26,
    x0 = 70;
  const W = Math.max(260, x0 + n * colW + 20);
  let H = 190;
  let s = '';
  let Ptot = 0;
  for (const g of G) Ptot += (st.get(g.n) || {}).P || 0;
  // the phases of the groups (TASK-ph1): with a three-phase input the main breaker goes by the most loaded phase
  const GP = groupPhases(st);
  const ph3 = GP.ph3;
  const Ic = ((ph3 ? Math.max(...GP.load) : Ptot) * 0.7) / 230;
  if (ph3) H += 10;
  const main = [25, 32, 40, 50, 63].find(a => a >= Ic * 1.25) || 63;
  const P_ = (S.x.panel && S.x.panel.head) || {};
  // the designations are the ones of the list of the apparatus (one function, through numbering over the panel)
  const D = panelDesignations();
  s += t(W / 2, 8, 'Однолинейная схема квартирного щита ЩК', 4, 'middle', 'font-weight="bold"');
  // input chain
  let y = 16;
  const xi = 30;
  s += t(xi, y, ph3 ? 'Ввод 380/220 В' : 'Ввод 230 В', 2.5) + t(xi, y + 3.5, 'от этажного щита', 2);
  y += 6;
  s += l(xi, y, xi, y + 4, 0.5);
  y += 4;
  s +=
    qf(xi, y) +
    t(
      xi + 5,
      y + 6,
      ph3
        ? `${D.kind.mcb4 || 'QF1'} C${Math.max(32, main)} 3P+N`
        : `${D.kind.main2 || 'QF1'} C${Math.max(32, main)} 2P`,
      2.2,
      'start'
    );
  y += 10;
  if (P_.meter !== false) {
    s +=
      r(xi - 5, y, 10, 7, 0.35) +
      t(xi, y + 4.8, 'Wh', 2.5) +
      t(xi + 7, y + 4.5, `${D.kind.meter || D.kind.meter6 || D.kind.meter3 || 'PI1'} счётчик`, 2.2, 'start');
    y += 7;
    s += l(xi, y, xi, y + 2, 0.5);
    y += 2;
  }
  if (P_.relay && !ph3) {
    s +=
      r(xi - 5, y, 10, 7, 0.35) +
      t(xi, y + 4.8, 'U', 2.5) +
      t(xi + 7, y + 4.5, `${D.kind.relay || 'KV1'} реле напряжения`, 2.2, 'start');
    y += 9;
  }
  if (P_.surge) {
    s +=
      t(xi + 7, y + 4, `${D.kind.surge || 'FV1'} УЗИП`, 2.2, 'start') +
      r(xi - 4, y, 8, 6, 0.35) +
      t(xi, y + 4, 'FV', 2);
    y += 8;
  }
  if (P_.uzoF) {
    s +=
      rcd(xi, y, '100 мА') +
      t(
        xi + 5,
        y + 5,
        `${(ph3 ? D.kind.uzo4 : D.kind.uzoF) || 'QD1'} УЗО противопож.${ph3 ? ' 4P' : ''}`,
        2.2,
        'start'
      );
    y += 10;
  }
  s += l(xi, y, xi, 66, 0.5);
  // bus
  const yb = 66;
  s +=
    l(xi, yb, x0 + n * colW - colW / 2 + 4, yb, 1.2) +
    t(xi - 2, yb - 1.5, ph3 ? 'L1, L2, L3, N, PE' : 'L, N, PE', 2.2, 'end');
  // groups
  G.forEach((g, i) => {
    const x = x0 + i * colW;
    const b = String(g.brk);
    const A = brkA(b) || 16;
    let yy = yb;
    s += l(x, yy, x, yy + 4, 0.5);
    yy += 4;
    if (/Диф/i.test(b)) {
      s += qf(x, yy) + r(x - 3.5, yy + 1, 7, 8, 0.2);
      s +=
        t(x + 4.5, yy + 4, (D.byGroup.get(g.n) || {}).qfd || `QFD${g.n}`, 2, 'start') +
        t(x + 4.5, yy + 7, `C${A} 30 мА`, 1.8, 'start');
      yy += 10;
    } else {
      if (/УЗО/i.test(b)) {
        s += rcd(x, yy, '30 мА') + t(x + 4.5, yy + 4, (D.byGroup.get(g.n) || {}).qd || 'QD', 2, 'start');
        yy += 10;
      }
      s += qf(x, yy) + t(x + 4, yy + 6, `${(D.byGroup.get(g.n) || {}).qf || 'QF'} C${A}`, 2, 'start');
      yy += 10;
    }
    // the line of the group is drawn in the colour assigned to the group (black when none)
    const gc = /^#[0-9a-f]{6}$/i.test(g.wc || '') ? g.wc : '#000';
    s += `<line x1="${Number(x)}" y1="${Number(yy)}" x2="${Number(x)}" y2="108" stroke="${esc(gc)}" stroke-width="${gc === '#000' ? 0.5 : 0.9}"/>`;
    s += `<path d="M${x - 1.5},105 L${x},108 L${x + 1.5},105" fill="none" stroke="${esc(gc)}" stroke-width="0.35"/>`;
  });
  // table
  const yt = 112,
    rows = [
      ['Группа', g => g.n],
      ['Наименование', g => g.name || ''],
      ['Аппарат', g => String(g.brk)],
      ['Кабель', g => (g.cable || '').replace('ВВГнг(А)-LS ', 'ВВГнг-LS ')],
      ...(ph3 ? [['Фаза', g => 'L' + (GP.ph.get(g.n) || 1)]] : []),
      ['P, кВт', g => (((st.get(g.n) || {}).P || 0) / 1000).toFixed(2).replace('.', ',')],
      ['I, А', g => (((st.get(g.n) || {}).P || 0) / 220).toFixed(1).replace('.', ',')],
      ['L, м', g => (((st.get(g.n) || {}).L || 0) / 1000).toFixed(1).replace('.', ',')],
      ['Точек', g => (st.get(g.n) || {}).n || 0]
    ];
  const rh = 8;
  rows.forEach(([nm, f], j) => {
    const yy = yt + j * rh;
    s += r(10, yy, x0 - 10 - colW / 2, rh, 0.25) + t(12, yy + 5.3, nm, 2.4, 'start');
    G.forEach((g, i) => {
      const x = x0 + i * colW;
      s += r(x - colW / 2, yy, colW, rh, 0.25);
      const v = String(f(g));
      s += t(x, yy + 5.3, v.length > 16 ? v.slice(0, 15) + '…' : v, v.length > 12 ? 1.7 : 2.2);
    });
  });
  s += t(
    10,
    yt + rows.length * rh + 7,
    ph3
      ? `Расчётная мощность ${(Ptot / 1000).toFixed(1).replace('.', ',')} кВт: L1 ${(GP.load[0] / 1000).toFixed(2).replace('.', ',')}, L2 ${(GP.load[1] / 1000).toFixed(2).replace('.', ',')}, L3 ${(GP.load[2] / 1000).toFixed(2).replace('.', ',')} кВт (перекос ${Math.round(GP.skew)} %); Кс 0,7 → Iр ${Ic.toFixed(1).replace('.', ',')} А по наиболее загруженной фазе; вводной аппарат C${Math.max(32, main)} 3P+N.`
      : `Расчётная мощность ${(Ptot / 1000).toFixed(1).replace('.', ',')} кВт, Кс 0,7 → Iр ${Ic.toFixed(1).replace('.', ',')} А; вводной аппарат C${Math.max(32, main)}.`,
    2.4,
    'start'
  );
  return {
    w: W,
    h: H,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${s}</svg>`
  };
}
