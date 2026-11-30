import { asmDetail } from './asm-details.js';
import { asmBalloon, asmDraw } from './asm-iso.js';
import { asmKitSheets } from './asm-kit.js';
import { asmBounds, asmEntries, asmOffset, asmPlan } from './asm-model.js';
import { FD_SHEET, dimS, edgeInfo, svgL, svgR, svgT } from './furniture-drawings.js';
import { HWI_GROUPS, hwIcon, hwKind } from './hw-icons.js';

/**
 * blocks/furniture/asm-sheets
 *
 * Sheets of the assembly instruction of a furniture item: the kit (all parts drawn to scale with the edge banding, all hardware
 * as pictograms with the quantities of the hardware list) and the assembly steps — one A3 sheet per step with an isometric picture
 * of the 3D model (assembled parts grey, new parts coloured with arrows), the parts and the hardware of the step and the
 * enlarged detail of the fastening. The steps are planned in asm-model, the kitchen and islands in asm-kit.
 */







/** Text cut to n characters with an ellipsis. */
const cut = (t, n) => (String(t).length > n ? String(t).slice(0, n - 1) + '…' : String(t));
/** Text wrapped to lines of at most n characters (at most m lines). */
function asmWrap(t, n, m = 9) {
  const out = [];
  let line = '';
  for (const w of String(t).split(' ')) {
    if ((line + ' ' + w).trim().length > n) {
      if (line) out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  if (out.length > m) {
    out.length = m;
    out[m - 1] = cut(out[m - 1] + '…', n);
  }
  return out;
}
/** Hardware rows of the item merged by name: [{ n, q, u, k, g }] in the order of the groups. */
export function asmHwRows(M) {
  const m = new Map();
  for (const [n, q, u] of M.hw) {
    const f = m.get(n);
    if (f) f.q = Math.round((f.q + q) * 100) / 100;
    else m.set(n, { ...hwKind(n), n, kn: hwKind(n).n, q: +q, u: u || 'шт' });
  }
  const order = Object.keys(HWI_GROUPS);
  return [...m.values()].sort((a, b) => order.indexOf(a.g) - order.indexOf(b.g));
}
/** Cell of the kit with one part to scale: outline, edge banding, position, sizes, quantity. */
function kitPartCell(p, x, y, w, h) {
  let s = svgR(x, y, w, h, 0.25, 'none', '#888');
  const ei = edgeInfo(p.edge, p.L, p.W);
  const nm = asmWrap(p.name, 46, 3);
  const ex = (nm.length - 1) * 3;
  const k = Math.min((w - 22) / p.L, (h - 24 - ex) / p.W);
  const pw = p.L * k,
    ph = p.W * k;
  const px = x + (w - pw) / 2 + 3,
    py = y + 9 + ex + (h - 24 - ex - ph) / 2;
  s +=
    `<circle cx="${x + 5}" cy="${y + 5}" r="3.4" fill="#fff" stroke="#000" stroke-width="0.25"/>` +
    svgT(x + 5, y + 6.2, p.no, 3.2, 'middle') +
    nm.map((l, i) => svgT(x + 10, y + 6 + i * 3, l, 2.5)).join('');
  s += svgR(px, py, pw, ph, 0.45, p.mat === 'hdf' ? '#f1ece2' : p.mat === 'front' ? '#f6f1e6' : '#fff');
  const EC = { 2: '#d0451b', '0,4': '#2a6fdb', 1: '#2a9d57' };
  const ec = EC[ei.t] || '#d0451b';
  const sd = {
    b: [px, py + ph, px + pw, py + ph],
    t: [px, py, px + pw, py],
    l: [px, py, px, py + ph],
    r: [px + pw, py, px + pw, py + ph]
  };
  for (const q of ei.sides) s += svgL(sd[q][0], sd[q][1], sd[q][2], sd[q][3], 1.1, ec);
  // thickness hint: a second outline shifted like a slab
  s +=
    svgL(px + pw, py, px + pw + 1.6, py - 1.2, 0.3) +
    svgL(px, py, px + 1.6, py - 1.2, 0.3) +
    svgL(px + 1.6, py - 1.2, px + pw + 1.6, py - 1.2, 0.3);
  s += dimS(px, py + ph, px + pw, py + ph, 4.5, p.L, 2.4) + dimS(px, py + ph, px, py, 4.5, p.W, 2.4);
  s += svgT(x + 3, y + h - 3, `${p.t} мм · ${(FD_SHEET[p.mat] || { n: p.mat }).n} · ${p.qty} шт`, 2.3);
  return s;
}
/** Kit sheet: the parts of the item (20 per sheet), grouped; page — the number of the sheet. */
function fdKitParts(M, page) {
  const per = 20;
  // the parts go in the order of the position numbers, as in the specification
  const P = M.P.slice()
    .sort((a, b) => a.no - b.no)
    .slice(page * per, (page + 1) * per);
  let s = '';
  const cw = 77,
    ch = 55;
  P.forEach((p, i) => {
    s += kitPartCell(p, 25 + (i % 5) * cw, 8 + Math.floor(i / 5) * ch, cw, ch);
  });
  s +=
    svgT(25, 234, 'Кромка:', 2.6) +
    svgL(38, 233, 46, 233, 1.1, '#d0451b') +
    svgT(47, 234, '2 мм', 2.6) +
    svgL(58, 233, 66, 233, 1.1, '#2a6fdb') +
    svgT(67, 234, '0,4 мм', 2.6) +
    svgT(100, 234, 'Каждая деталь нарисована в своём масштабе: размеры — в мм, число — позиция спецификации.', 2.4);
  return { body: s, scale: '—' };
}
/** Kit sheet: the hardware as pictograms with the quantity of the hardware list (the same rows as the calculation sheet). */
function fdKitHw(M, page) {
  const R = asmHwRows(M);
  const per = 18;
  const cw = 129,
    ch = 36;
  let s = svgT(25, 12, 'Фурнитура — комплект поставки', 3.8, 'start', 'font-weight="600"');
  R.slice(page * per, (page + 1) * per).forEach((r, i) => {
    const x = 25 + (i % 3) * cw,
      y = 17 + Math.floor(i / 3) * ch;
    s += svgR(x, y, cw - 2, ch - 2, 0.25, '#fff', '#888');
    s += svgR(x + 1.5, y + 1.5, 28, 28, 0.15, '#faf8f3', '#ddd');
    s += hwIcon(r.k, x + 15.5, y + 15.5, 24);
    s += svgT(x + 32, y + 5, cut(HWI_GROUPS[r.g] || '', 34), 2.1, 'start', 'fill="#888"');
    asmWrap(r.n, 38, 5).forEach((l, j) => (s += svgT(x + 32, y + 10.5 + j * 4, l, 2.9)));
    s += svgT(x + cw - 4, y + ch - 5, `× ${String(r.q).replace('.', ',')} ${r.u}`, 4.2, 'end', 'font-weight="600"');
    s += svgT(x + 32, y + ch - 4, cut(r.kn, 34), 2.3, 'start', 'fill="#555"');
  });
  return { body: s, scale: '—' };
}
/** Items of the picture of the step: assembled parts grey, new ones coloured and shifted, extras (handles, legs, wall). */
function asmStepItems(M, A, st) {
  if (st.items) return st.items;
  const items = [];
  const rep = asmRep(A, st);
  const keepOld = e =>
    !rep || e.U === rep.U || (e.stage === 'side' && e.b && e.b[3] > rep.x0 + 1 && e.b[0] < rep.x1 - 1);
  const olds = st.olds.filter(keepOld);
  const news = rep ? st.news.filter(e => e.U === rep.U) : st.news;
  const box = rep ? asmBounds(olds.concat(news)) : st.box;
  for (const e of olds) if (e.b) items.push({ b: e.b, st: e.st || 'old' });
  if (st.id === 'drawerbox') return asmDrawerBoxItems(A, items);
  const fronts = A.E.filter(e => e.stage === 'front' && e.b && /^Фасад|^Дверь/.test(e.p ? e.p.name : ''));
  for (const e of news)
    if (e.b) items.push({ b: e.b, st: e.st || 'new', off: asmOffset(e, box), no: e.p ? e.pos : null });
  if (st.id === 'handles' || st.id === 'adjust') {
    // fronts of the step are highlighted; handles stand on them
    for (const f of fronts) {
      const i = items.findIndex(q => q.b === f.b);
      if (i >= 0) items[i] = { b: f.b, st: 'new', no: st.id === 'adjust' ? f.pos : null };
    }
    if (st.id === 'handles') for (const f of fronts) items.push(...asmHandleBoxes(f, M));
  }
  if (st.id === 'wall') items.push(...asmWallItems(A, st));
  return items;
}
/** Short name of a section (С1, С2 …) from the name of its unit. */
const asmSecName = U => String((U && U.name) || '').split(' · ')[0] || 'секция';
/**
 * The representative section of a step of a multi-section item: the picture shows only the first section that gets new parts in the step
 * (with its neighbouring partitions), the others are listed in the note. Returns { U, x0, x1, same: [names] } or null (one section, or the step without new parts).
 */
function asmRep(A, st) {
  if (st._rep !== undefined) return st._rep;
  const US = [...new Set(A.E.filter(e => e.p).map(e => e.U))];
  const nu = [...new Set(st.news.filter(e => e.p).map(e => e.U))];
  let r = null;
  if (US.length > 1 && nu.length) {
    const U = nu[0];
    const bs = A.E.filter(e => e.U === U && e.b && e.p);
    r = {
      U,
      x0: Math.min(...bs.map(e => e.b[0])),
      x1: Math.max(...bs.map(e => e.b[3])),
      same: nu.slice(1).map(asmSecName)
    };
  }
  st._rep = r;
  return r;
}
/** Handle of a front as boxes (bar on two posts or a knob): the same places as the drilled holes. */
export function asmHandleBoxes(f, M) {
  const h = (M.e && M.e.cfg && M.e.cfg.handle) || 'bar';
  if (!/^(bar|long|knob|leather)$/.test(h)) return [];
  const b = f.b;
  const mo = Math.min(Math.max(+((M.e && M.e.cfg && M.e.cfg.hSize) || 128), 96), 320);
  const door = /распашной|Дверь/.test(f.p.name);
  const y0 = b[4],
    y1 = b[4] + 30;
  if (h === 'knob') {
    const x = door ? (f.p.hinge === 'R' ? b[0] + 40 : b[3] - 40) : (b[0] + b[3]) / 2,
      z = door ? b[5] - 80 : b[5] - 60;
    return [{ b: [x - 12, y0, z - 12, x + 12, y1, z + 12], st: 'metal', off: [0, 90, 0] }];
  }
  if (door) {
    const x = f.p.hinge === 'R' ? b[0] + 40 : b[3] - 40;
    const zc =
      b[5] - b[2] > 1200 ? Math.min(b[5] - mo / 2 - 60, Math.max(b[2] + mo / 2 + 60, 1050)) : b[5] - 60 - mo / 2;
    const len = h === 'long' ? Math.min(b[5] - b[2] - 120, mo) : mo;
    return [{ b: [x - 6, y0, zc - len / 2, x + 6, y1, zc + len / 2], st: 'metal', off: [0, 90, 0] }];
  }
  const xc = (b[0] + b[3]) / 2,
    zc = b[5] - b[2] < 250 ? (b[2] + b[5]) / 2 : b[5] - 60;
  return [{ b: [xc - mo / 2, y0, zc - 6, xc + mo / 2, y1, zc + 6], st: 'metal', off: [0, 90, 0] }];
}
/** Wall, floor and fastening elements for the last step: a wall slab behind, a floor slab, legs and hangers. */
function asmWallItems(A, st) {
  const b = st.box;
  const out = [];
  const pad = 140;
  out.push({ b: [b[0] - pad, -90, -40, b[3] + pad, -5, b[5] + 200], st: 'wall' });
  out.push({ b: [b[0] - pad, -90, -40, b[3] + pad, b[4] + 250, -1], st: 'wall' });
  const legs = st.hw.some(h => h.k === 'leg' || h.k === 'clip');
  const ang = st.hw.some(h => h.k === 'wallfix' || h.k === 'angle' || h.k === 'hanger');
  if (legs && b[2] > 30)
    for (const x of [b[0] + 40, b[3] - 40])
      for (const y of [b[1] + 40, b[4] - 60])
        out.push({ b: [x - 20, y - 20, 0, x + 20, y + 20, b[2]], st: 'new', off: [0, 0, -90] });
  if (ang)
    for (const x of [b[0] + 100, b[3] - 100])
      out.push({ b: [x - 30, -60 + 0.1, b[5] - 110, x + 30, 0, b[5] - 90], st: 'new', off: [0, -90, 0] });
  return out;
}
/** Drawer box sub-assembly of the first drawer: Blum sides, bottom, back, front, drawn in its own coordinates. */
function asmDrawerBoxItems(A) {
  const bt = A.E.find(e => e.b && e.p && /^Дно ящика/.test(e.p.name));
  if (!bt) return [];
  const bk = A.E.find(e => e.b && e.p && /^Задняя стенка ящика/.test(e.p.name));
  const W = bt.b[3] - bt.b[0],
    Dp = bt.b[4] - bt.b[1];
  const H = bk ? bk.b[5] - bt.b[2] + 6 : 120;
  const fr = A.E.find(e => e.b && e.p && /^Фасад ящика|Фронт внутреннего/.test(e.p.name));
  const FH = fr ? Math.min(fr.b[5] - fr.b[2], 400) : H + 40;
  const fw = fr ? Math.min(fr.b[3] - fr.b[0], W + 60) : W + 26;
  const items = [];
  const g = 140;
  items.push({ b: [-13, 0, 0, 0, Dp, H], st: 'metal', off: [-g * 0.6, 0, 0] });
  items.push({ b: [W, 0, 0, W + 13, Dp, H], st: 'metal', off: [g * 0.6, 0, 0] });
  items.push({ b: [0, 0, 16, W, Dp, 32], st: 'new', no: bt.pos, off: [0, 0, -g * 0.9] });
  if (bk) items.push({ b: [0, 0, 32, W, 16, 32 + (bk.b[5] - bk.b[2])], st: 'new', no: bk.pos, off: [0, -g * 1.1, 0] });
  items.push({
    b: [-(fw - W) / 2, Dp, 0, W + (fw - W) / 2, Dp + 18, FH],
    st: 'new',
    no: fr ? fr.pos : null,
    off: [0, g * 1.2, 0]
  });
  return items;
}
/** Sheet of one assembly step. */
function fdAsmStep(M, A, i) {
  const st = A.steps[i];
  const num = st.no || i + 1;
  let s =
    `<circle cx="38" cy="17" r="8" fill="#fff" stroke="#000" stroke-width="0.8"/>` +
    svgT(38, num > 9 ? 20.4 : 21.2, num, num > 9 ? 8.5 : 11, 'middle', 'font-weight="700"');
  s += svgT(50, 15, st.title, 6, 'start', 'font-weight="600"');
  st.text.forEach((t, j) => (s += svgT(50, 21.5 + j * 4.4, cut(t, 120), 3)));
  if (st.sub) s += svgT(50, 8.5, st.sub, 2.8, 'start', 'fill="#666"');
  // the picture
  const area = { x: 25, y: 27, w: 245, h: 206 };
  s += svgR(area.x, area.y, area.w, area.h, 0.2, '#fff', '#ccc');
  const items = asmStepItems(M, A, st);
  const D = asmDraw(items, area, { maxK: 0.35 });
  s += D.svg;
  const rep = asmRep(A, st);
  if (rep) {
    s += svgT(
      area.x + 3,
      area.y + 6,
      `На рисунке — секция ${asmSecName(rep.U)}`,
      3.2,
      'start',
      'font-weight="600" fill="#444"'
    );
    if (rep.same.length)
      s += svgT(
        area.x + 3,
        area.y + 11,
        `То же — в секциях ${rep.same.join(', ')}; позиции в списках — на все секции`,
        2.8,
        'start',
        'fill="#666"'
      );
  }
  // the detail
  const dc = {
    t: (st.parts[0] && st.parts[0].p.t) || (A.E.find(e => e.p) || { p: { t: 16 } }).p.t,
    hSize: M.e && M.e.cfg && M.e.cfg.hSize,
    handle: M.e && M.e.cfg && M.e.cfg.handle
  };
  s += asmDetail(st.detail, 275, 27, 137, 84, dc, 'А');
  s += asmLists(st, 275, 114, !!(rep && rep.same.length));
  return { body: s, scale: '—' };
}
/**
 * Places the rows of a list in one or two columns: [{ h }] heights in mm. Returns { pos: [{ col, y }], shown, used } — the rows
 * that do not fit in hmax are not placed (shown < rows.length); the two columns are balanced.
 */
function asmFlow(rows, cols, hmax) {
  const total = rows.reduce((a, r) => a + r.h, 0);
  const target = cols === 1 ? hmax : Math.min(hmax, total / 2 + Math.max(0, ...rows.map(r => r.h)) / 2);
  const pos = [];
  let col = 0,
    y = 0,
    used = 0;
  for (const r of rows) {
    if (y + r.h > target + 0.01 && y > 0 && col < cols - 1) {
      used = Math.max(used, y);
      col++;
      y = 0;
    }
    if (y + r.h > hmax + 0.01) break;
    pos.push({ col, y });
    y += r.h;
  }
  return { pos, shown: pos.length, used: Math.max(used, y) };
}
/** Height of a list row: lines of the name (2.9 mm each) and the line of the size, at least 9 mm. */
const asmRowH = nl => Math.max(9, nl * 2.9 + 4.6);
/**
 * Lists of the parts and of the hardware of a step in the column (x, y): thumbnails, positions, sizes, pictograms, quantities.
 * The names are wrapped by words (up to 3 lines), nothing is cut; one column, or two when the list is long.
 */
function asmLists(st, x0, y0, multi = false) {
  const avail = 234 - y0 - 2 * 6 - 4;
  const prep = (arr, w1, w2, size) => {
    const mk = n =>
      arr.map(q => ({ q, lines: asmWrap(size(q).name, n, 4) })).map(r => ({ ...r, h: asmRowH(r.lines.length) }));
    return { one: mk(w1), two: mk(w2) };
  };
  const P = prep(st.parts, 64, 34, q => ({ name: q.p.name }));
  const H = prep(st.hw, 76, 40, q => ({ name: q.n }));
  const hOf = (rows, cols) => asmFlow(rows, cols, 1e4).used;
  const modeP = hOf(P.one, 1) > avail * 0.45 ? 2 : 1;
  const modeH = hOf(H.one, 1) > avail * 0.45 ? 2 : 1;
  let hp = hOf(modeP === 1 ? P.one : P.two, modeP),
    hh = hOf(modeH === 1 ? H.one : H.two, modeH);
  if (hp + hh > avail) {
    const bp = Math.min(hp, Math.max(avail / 2, avail - hh));
    hp = bp;
    hh = avail - bp;
  }
  const rowsP = modeP === 1 ? P.one : P.two,
    rowsH = modeH === 1 ? H.one : H.two;
  const fp = asmFlow(rowsP, modeP, hp),
    fh = asmFlow(rowsH, modeH, hh);
  let s = svgT(x0, y0 + 3, multi ? 'Детали шага (все секции)' : 'Детали шага', 3.2, 'start', 'font-weight="600"');
  if (!st.parts.length) s += svgT(x0, y0 + 9, st.note || '— новых деталей нет', 2.6, 'start', 'fill="#666"');
  rowsP.slice(0, fp.shown).forEach((r, j) => {
    const q = r.q;
    const x = x0 + fp.pos[j].col * 69,
      y = y0 + 6 + fp.pos[j].y;
    const k = Math.min(14 / q.p.L, 7 / q.p.W);
    s += svgR(x, y + 1, q.p.L * k, q.p.W * k, 0.3, '#ffd49a', '#9a3a00');
    s += asmBalloon(x + 19, y + 4.6, q.pos, 2.7);
    r.lines.forEach((l, i) => (s += svgT(x + 23.5, y + 3.2 + i * 2.9, l, 2.2)));
    s += svgT(
      x + 23.5,
      y + 3.2 + r.lines.length * 2.9,
      `${q.p.L}×${q.p.W}×${q.p.t}  ×${q.qty}`,
      2.4,
      'start',
      'font-weight="600"'
    );
  });
  if (fp.shown < rowsP.length) s += svgT(x0, y0 + 6 + hp + 2.5, `… ещё ${rowsP.length - fp.shown} поз.`, 2.4);
  const hy = y0 + 6 + hp + 4;
  s += svgT(x0, hy + 3, 'Фурнитура шага', 3.2, 'start', 'font-weight="600"');
  if (!st.hw.length) s += svgT(x0, hy + 9, '— фурнитуры нет', 2.8, 'start', 'fill="#666"');
  rowsH.slice(0, fh.shown).forEach((r, j) => {
    const h = r.q;
    const x = x0 + fh.pos[j].col * 69,
      y = hy + 6 + fh.pos[j].y;
    s += hwIcon(h.k, x + 5, y + 4.6, 9);
    r.lines.forEach((l, i) => (s += svgT(x + 11.5, y + 3.2 + i * 2.9, l, 2.1)));
    s += svgT(
      x + 11.5,
      y + 3.2 + r.lines.length * 2.9,
      `× ${String(h.q).replace('.', ',')} ${h.u}`,
      2.6,
      'start',
      'font-weight="600"'
    );
  });
  if (fh.shown < rowsH.length) s += svgT(x0, hy + 6 + hh + 2.5, `… ещё ${rowsH.length - fh.shown} вид.`, 2.4);
  return s;
}
/** The model of the assembly of the item (memo in M._asm): { E, steps, note }; for a kitchen see asm-kit. */
function asmModel(M) {
  if (M._asm) return M._asm;
  let A;
  const rows = M.hw.map(h => h.slice());
  if (M.kind === 'casework') {
    // all sections of all runs in one scene, runs side by side
    const runs = [];
    for (const U of M.units) if (!runs.includes(U.S_ ? U.S_.R : U.R)) runs.push(U.S_ ? U.S_.R : U.R);
    const offs = new Map();
    let ox = 0;
    for (const R of runs) {
      const us = M.units.filter(U => (U.S_ ? U.S_.R : U.R) === R);
      offs.set(R, ox);
      let mx = 0;
      for (const U of us) for (const p of U.parts) if (p.box) mx = Math.max(mx, (U.S_ ? U.S_.b0 : 0) + p.box[3]);
      ox += mx + 500;
    }
    const E = asmEntries(M.units, U => [(offs.get(U.S_ ? U.S_.R : U.R) || 0) + (U.S_ ? U.S_.b0 : 0), 0, 0]);
    A = { E, steps: asmPlan(E, rows, M.join) };
  } else {
    const E = asmEntries(M.units, null);
    A = { E, steps: asmPlan(E, rows, M.join) };
  }
  M._asm = A;
  return A;
}
/** Sheets of the instruction: the kit (parts, hardware) and one sheet per assembly step. Returns [{ n, f }] for furnSheets. */
export function asmSheets(M, sel) {
  const out = [];
  const per = 20;
  const nP = Math.max(1, Math.ceil(M.P.length / per));
  for (let i = 0; i < nP; i++)
    out.push({ n: `Комплект: детали${nP > 1 ? ' ' + (i + 1) : ''}`, f: () => fdKitParts(M, i) });
  const nH = Math.max(1, Math.ceil(asmHwRows(M).length / 18));
  for (let i = 0; i < nH; i++)
    out.push({ n: `Комплект: фурнитура${nH > 1 ? ' ' + (i + 1) : ''}`, f: () => fdKitHw(M, i) });
  if (M.kind === 'kitchen') return out.concat(asmKitSheets(M, sel, fdAsmStep, asmStepItems));
  const A = asmModel(M);
  A.steps.forEach((st, i) => out.push({ n: `Сборка, шаг ${i + 1}: ${st.title}`, f: () => fdAsmStep(M, A, i) }));
  return out;
}

