/**
 * blocks/furniture/tz-sheet.js
 *
 * The common sheet of the technical task (A3) for a part with hardware — a door leaf, a glass panel, a furniture
 * front: the view of the part with sizes, the blanks of the hardware put in their places (from `hw-blanks.js`), every
 * blank enlarged as a detail with its sizes, the table of the hardware (article, quantity), the notes on the
 * processing, the edge, the material. The generators of doors, glass and furniture build the same sheet with this one
 * function; the frame and the title block are put round it by `tzSvg` (the same `fdFrame` as the other sheets), and the
 * sheet goes to PDF and DXF with the others (plain lines, rectangles, circles and texts).
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { uiHooks } from '../../core/document.js';
import { esc } from '../uikit/index.js';
import { dimS, fdFrame, fdScale, niceK, svgL, svgR, svgT } from './furniture-drawings.js';
import { HW_TBD, hwBlank, hwPlace } from './hw-blanks.js';

/** Breaks a text into lines of at most n characters on spaces. */
function tzWrap(s, n) {
  const out = [];
  let cur = '';
  for (const w of String(s).split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  return out;
}
/** A size as written on the sheet: one decimal at most, decimal comma. */
const tzNum = v => String(Math.round(v * 10) / 10).replace('.', ',');
/** A dimension with the value as it is (one decimal), not rounded to millimetres as `dimS` writes it. */
function tzDim(x1, y1, x2, y2, off, val, sz) {
  return dimS(x1, y1, x2, y2, off, val, sz).replace(/>-?\d+<\/text>$/, `>${esc(tzNum(val))}</text>`);
}
const COL = { hole: '#d0451b', rect: '#0b5cad' };

/** Text of a feature on a detail: Ø and depth, or the sizes of a milling. */
function tzFeatText(f) {
  if (f.t === 'hole') return `Ø${tzNum(f.d)}${f.thr ? ' сквозное' : f.dep ? '×' + tzNum(f.dep) : ''}`;
  return `${tzNum(f.w)}×${tzNum(f.h)}${f.dep ? '×' + tzNum(f.dep) : ''}${f.label ? ' ' + f.label : ''}`;
}

/** One feature on a view: the circle or the rectangle (sheet mm), with the number of the row of the table. */
function featSvg(f, X, Y, k, withNo, left) {
  const col = COL[f.t];
  let s = '';
  if (f.t === 'hole') {
    const r = Math.max(0.5, (f.d / 2) * k);
    s += `<circle cx="${X(f.x).toFixed(2)}" cy="${Y(f.y).toFixed(2)}" r="${r.toFixed(2)}" fill="${f.thr ? safeCol(col) : 'none'}" fill-opacity="${f.thr ? 0.15 : 1}" stroke="${safeCol(col)}" stroke-width="0.25"/>`;
    s += `<circle cx="${X(f.x).toFixed(2)}" cy="${Y(f.y).toFixed(2)}" r="0.3" fill="${safeCol(col)}"/>`;
    if (withNo && f.no && f.k !== 'ins')
      s += svgT(
        X(f.x) + (left ? -r - 1 : r + 1),
        Y(f.y) - r - 0.6,
        f.no,
        2.6,
        left ? 'end' : 'start',
        `fill="${safeCol(col)}"`
      );
  } else {
    const w = Math.max(0.8, f.w * k),
      h = Math.max(0.8, f.h * k);
    s += svgR(X(f.x) - w / 2, Y(f.y) - h / 2, w, h, 0.25, 'none', col);
    if (withNo && f.no && f.k !== 'ins')
      s += svgT(
        X(f.x) + (left ? -w / 2 - 1 : w / 2 + 1),
        Y(f.y) - h / 2 - 0.6,
        f.no,
        2.6,
        left ? 'end' : 'start',
        `fill="${safeCol(col)}"`
      );
  }
  return s;
}

/** The view of the part with its features, marked edges, ordinate sizes and the overall sizes. */
function viewSvg(V, x0, y0, boxW, boxH) {
  const k = niceK(Math.min(boxW / V.w, boxH / V.h, 1));
  const pw = V.w * k,
    ph = V.h * k;
  const ox = x0 + (boxW - pw) / 2,
    oy = y0 + (boxH - ph) / 2;
  const X = x => ox + x * k,
    Y = y => oy + ph - y * k;
  let s = svgR(ox, oy, pw, ph, 0.5, '#fff');
  tzWrap(V.name, 58)
    .slice(0, 2)
    .forEach((l, i, arr) => (s += svgT(x0, y0 - 4 - (arr.length - 1 - i) * 4.2, l, 3.4)));
  for (const m of V.marks || []) {
    const [a, b, tx, ty, anc] =
      m.side === 'L'
        ? [ox, oy, ox - 2, oy - 1.5, 'start']
        : m.side === 'R'
          ? [ox + pw, oy, ox + pw + 2, oy - 1.5, 'end']
          : m.side === 'T'
            ? [ox, oy, ox + pw / 2, oy - 2, 'middle']
            : [ox, oy + ph, ox + pw / 2, oy + ph + 14, 'middle'];
    if (m.side === 'L' || m.side === 'R') s += svgL(a, b, a, b + ph, 1.1, '#d0451b');
    else s += svgL(a, b, a + pw, b, 1.1, '#d0451b');
    s += svgT(tx, ty, m.text, 2.4, anc, 'fill="#d0451b"');
  }
  for (const f of V.feats) s += featSvg(f, X, Y, k, true, f.x > V.w * 0.55);
  // ordinate sizes of the centres from the lower-left corner
  const xs = [...new Set(V.feats.map(f => Math.round(f.x * 10) / 10))]
    .sort((a, b) => a - b)
    .filter(v => v > 0 && v < V.w);
  const ys = [...new Set(V.feats.map(f => Math.round(f.y * 10) / 10))]
    .sort((a, b) => a - b)
    .filter(v => v > 0 && v < V.h);
  const yb = oy + ph + 6;
  s += svgL(ox, yb, ox + pw, yb, 0.2);
  // every ordinate is written: where two are close the labels are spread sideways (up or down on the left) and joined to their tick by a leader
  const FSZ = 2,
    GAP = 2.7;
  const sx = xs.map(X);
  const lx = [];
  sx.forEach((v, i) => lx.push(Math.max(v, i ? lx[i - 1] + GAP : v)));
  for (let i = lx.length - 1; i >= 0; i--) {
    const cap = i === lx.length - 1 ? ox + pw + 10 : lx[i + 1] - GAP;
    lx[i] = Math.min(lx[i], cap);
  }
  let maxLen = 0;
  xs.forEach((v, i) => {
    s += svgL(sx[i], oy + ph, sx[i], yb + 1, 0.12, '#666');
    if (Math.abs(lx[i] - sx[i]) > 0.3) s += svgL(sx[i], yb + 1, lx[i], yb + 3, 0.1, '#666');
    const t = tzNum(v);
    maxLen = Math.max(maxLen, t.length * 1.3);
    s += `<text x="${(lx[i] + 0.7).toFixed(2)}" y="${(yb + 3.5).toFixed(2)}" font-size="2" font-family="IBM Plex Sans, Arial, sans-serif" transform="rotate(90 ${(lx[i] + 0.7).toFixed(2)} ${(yb + 3.5).toFixed(2)})">${esc(t)}</text>`;
  });
  const xl = ox - 6;
  s += svgL(xl, oy, xl, oy + ph, 0.2);
  const sy = ys.map(Y).sort((p, q) => p - q);
  const ysd = [...ys].sort((p, q) => q - p);
  const ly = [];
  sy.forEach((v, i) => ly.push(Math.max(v, i ? ly[i - 1] + GAP : v)));
  for (let i = ly.length - 1; i >= 0; i--) {
    const cap = i === ly.length - 1 ? oy + ph + 4 : ly[i + 1] - GAP;
    ly[i] = Math.min(ly[i], cap);
  }
  let maxLenY = 0;
  ysd.forEach((v, i) => {
    s += svgL(ox, sy[i], xl - 1, sy[i], 0.12, '#666');
    if (Math.abs(ly[i] - sy[i]) > 0.3) s += svgL(xl - 1, sy[i], xl - 3, ly[i], 0.1, '#666');
    const t = tzNum(v);
    maxLenY = Math.max(maxLenY, t.length * 1.3);
    s += svgT(xl - 3.5, ly[i] + 0.7, t, FSZ, 'end');
  });
  s += tzDim(ox, yb + 7 + maxLen, ox + pw, yb + 7 + maxLen, 0, V.w, 2.8);
  s += tzDim(xl - 5 - maxLenY, oy + ph, xl - 5 - maxLenY, oy, 0, V.h, 2.8);
  return { svg: s, k };
}

/** A blank enlarged: the edge (or the axis) of the part at the left, the features with their sizes; the lettering in a list at the right, joined by leaders. */
function detailSvg(D, x0, y0, cw, ch) {
  const F = D.b.feats;
  let s = '';
  const head = tzWrap(`${D.no ? D.no + '. ' : ''}${D.b.title}`, 44);
  head.slice(0, 2).forEach((l, i) => (s += svgT(x0, y0 + 3 + i * 3.4, l, 2.6)));
  if (!F.length) return s + svgT(x0, y0 + 11, 'присадка и размеры: ' + HW_TBD, 2.4);
  const ext = f =>
    f.t === 'hole'
      ? [f.u - f.d / 2, f.u + f.d / 2, f.v - f.d / 2, f.v + f.d / 2]
      : [f.u - f.w / 2, f.u + f.w / 2, f.v - f.h / 2, f.v + f.h / 2];
  let uLo = 0,
    uM = 0,
    vLo = 1e9,
    vHi = -1e9;
  for (const f of F) {
    const [u0, u1, a, b] = ext(f);
    uLo = Math.min(uLo, u0);
    uM = Math.max(uM, u1);
    vLo = Math.min(vLo, a);
    vHi = Math.max(vHi, b);
  }
  const axis = F.every(f => f.u === 0);
  const k = niceK(Math.min((cw - 34) / Math.max(uM - uLo, 1), (ch - 30) / Math.max(vHi - vLo, 1), 1));
  const ox = x0 + 18 - uLo * k,
    cy = y0 + 14 + (ch - 24) / 2,
    vm = (vHi + vLo) / 2;
  const X = u => ox + u * k,
    Y = v => cy - (v - vm) * k;
  s += axis ? svgL(ox, Y(vHi) - 3, ox, Y(vLo) + 3, 0.2, '#666', '4 1 1 1') : svgL(ox, Y(vHi) - 3, ox, Y(vLo) + 3, 0.7);
  for (const f of F) s += featSvg({ ...f, x: f.u, y: f.v }, X, Y, k, false);
  // the lettering: a list at the right, top to bottom in the order of the features from the top, every line joined to its feature
  const lx = X(uM) + 5;
  [...F]
    .sort((p, q) => q.v - p.v)
    .forEach((f, i) => {
      const ty = Y(vHi) + 1 + i * 3.4;
      const col = safeCol(COL[f.t]);
      const fx = X(f.t === 'hole' ? f.u + f.d / 2 : f.u + f.w / 2),
        fy = Y(f.v);
      s += svgL(fx, fy, lx - 1, ty - 0.7, 0.1, col);
      s += svgT(lx, ty, tzFeatText(f), 2.1, 'start', `fill="${safeCol(col)}"`);
    });
  // sizes: from the edge to the axis of a hole / the far side of a milling (not on an axis blank); along the edge on the left
  if (!axis) {
    const us = [...new Set(F.map(f => Math.round((f.t === 'hole' ? f.u : f.u + f.w / 2) * 10) / 10))].filter(
      v => v > 0
    );
    us.forEach((u, i) => (s += tzDim(ox, Y(vLo) + 4, X(u), Y(vLo) + 4, 3 + i * 5, u, 2.2)));
  }
  const dimsV = [];
  const seenR = new Set();
  for (const f of F.filter(q => q.t === 'rect')) {
    const key = f.h + '|' + f.v;
    if (!seenR.has(key)) {
      seenR.add(key);
      dimsV.push([f.v - f.h / 2, f.v + f.h / 2, f.h]);
    }
  }
  dimsV.sort((p, q) => q[2] - p[2]);
  const vs = [...new Set(F.filter(f => f.t === 'hole').map(f => Math.round(f.v * 10) / 10))].sort((p, q) => p - q);
  for (let i = 1; i < vs.length; i++) dimsV.push([vs[i - 1], vs[i], vs[i] - vs[i - 1]]);
  dimsV.forEach(
    ([v0, v1, val], j) => (s += tzDim(X(uLo) - 4 - j * 4.5, Y(v0), X(uLo) - 4 - j * 4.5, Y(v1), 0, val, 2.2))
  );
  s += svgT(x0, y0 + ch - 1, `М 1:${Math.round(1 / k)}`, 2.2);
  return s;
}

/** The table of the hardware: №, article, name, quantity. */
function tableSvg(rows, x, y, w, title = 'Фурнитура') {
  const cols = [
    ['№', 7],
    ['Артикул', 30],
    ['Наименование', w - 7 - 30 - 12],
    ['Кол.', 12]
  ];
  let s = svgT(x, y - 2, title, 3);
  s += svgR(x, y, w, 5, 0.3, '#f1ece2');
  let cx = x;
  for (const [n, cw] of cols) {
    s += svgT(cx + 1, y + 3.6, n, 2.4);
    cx += cw;
  }
  let yy = y + 5;
  for (const r of rows) {
    const lines = tzWrap(r.name + (r.note ? ' — ' + r.note : ''), Math.floor((cols[2][1] - 2) / 1.25));
    const h = Math.max(1, lines.length) * 3.3 + 1.6;
    cx = x;
    const cell = [r.no, r.art || HW_TBD, null, r.qty];
    cols.forEach(([, cw], j) => {
      if (j === 2) lines.forEach((l, i) => (s += svgT(cx + 1, yy + 3 + i * 3.3, l, 2.2)));
      else s += svgT(cx + 1, yy + 3, cell[j], 2.2);
      cx += cw;
    });
    s += svgL(x, yy + h, x + w, yy + h, 0.1, '#999');
    yy += h;
  }
  return { svg: s, bottom: yy };
}

/**
 * The body of the technical-task sheet.
 * @param {{
 *   view: {name:string, w:number, h:number, feats:any[], marks?:{side:'L'|'R'|'T'|'B', text:string}[]},
 *   details: {b:any, no?:number}[],
 *   rows: {no:number, art?:string, name:string, qty:string|number, note?:string}[],
 *   info: [string, string][],
 *   notes: string[],
 *   mat: string,
 *   listTitle?: string
 * }} S view — the part with the features placed on it (`hwPlace`); details — the blanks to enlarge; rows — the table
 *   of the hardware; mat — material, thickness and edge in one line (the field «Материал» and the stamp); info — the other lines; notes — the processing notes; no view — the list of the hardware of a construction
 * @returns {{body:string, scale:string, mat:string}} the body of a sheet, the scale of its main view and the material line (the same text goes into the stamp, see `tzSvg`)
 */
export function tzSheet(S) {
  const mat = S.mat || '';
  if (!S.view) return tzList(S, mat);
  const V = viewSvg(S.view, 50, 22, 112, 190);
  let s = V.svg;
  // details in a grid of cells 70 × 60: two columns
  S.details.slice(0, 6).forEach((D, i) => {
    s += detailSvg(D, 170 + (i % 2) * 66, 14 + Math.floor(i / 2) * 68, 64, 62);
  });
  const T = tableSvg(S.rows, 305, 16, 108);
  s += T.svg;
  // the coordinates of every feature of the view, exactly (the ordinates on the view are thinned out where they are close)
  let cy = T.bottom + 7;
  s += svgT(305, cy, 'Координаты (от левого нижнего угла вида)', 3);
  cy += 2;
  s += svgR(305, cy, 108, 5, 0.3, '#f1ece2');
  [
    ['№', 305],
    ['X', 313],
    ['Y', 331],
    ['Размер', 349]
  ].forEach(([n, x]) => (s += svgT(x + 1, cy + 3.6, n, 2.4)));
  cy += 5;
  const FL = S.view.feats.filter(f => f.no);
  FL.slice(0, 22).forEach(f => {
    s += svgT(306, cy + 2.8, f.no, 2.1) + svgT(314, cy + 2.8, tzNum(f.x), 2.1) + svgT(332, cy + 2.8, tzNum(f.y), 2.1);
    s += svgT(350, cy + 2.8, tzFeatText(f), 2.1) + svgL(305, cy + 3.3, 413, cy + 3.3, 0.08, '#bbb');
    cy += 3.3;
  });
  if (FL.length > 22) s += svgT(306, cy + 3, `… ещё ${FL.length - 22}`, 2.1);
  // notes: the processing, then what is still to be checked
  const todo = [];
  for (const D of S.details) for (const t of D.b.todo) if (!todo.includes(t)) todo.push(t);
  const src = [];
  for (const D of S.details) if (!src.includes(D.b.src)) src.push(D.b.src);
  let y = cy + (FL.length > 22 ? 8 : 5);
  s += svgT(305, y, 'Примечания', 3);
  y += 4;
  for (const n of S.notes)
    for (const l of tzWrap('• ' + n, 62)) {
      if (y < 228) s += svgT(305, y, l, 2.3);
      y += 3.2;
    }
  if (todo.length) {
    y += 2;
    if (y < 228) s += svgT(305, y, 'Уточнить:', 2.6, 'start', 'fill="#d0451b"');
    y += 3.4;
    for (const t of todo)
      for (const l of tzWrap('• ' + t, 62)) {
        if (y < 228) s += svgT(305, y, l, 2.2);
        y += 3.1;
      }
  }
  // the info block and the sources, under the views
  let iy = 243;
  for (const [a, b] of [['Материал', mat], ...S.info]) {
    s += svgT(25, iy, a + ': ' + b, 2.8);
    iy += 4.6;
  }
  s += svgT(25, 270, 'Источники размеров:', 2.4);
  let sy = 273.2;
  for (const t of src)
    for (const l of tzWrap('— ' + t, 105)) {
      if (sy < 290) s += svgT(25, sy, l, 2);
      sy += 2.6;
    }
  return { body: s, scale: fdScale(V.k), mat };
}

/** A sheet without a view: the common list of the hardware of a construction (table, notes, info). */
function tzList(S, mat) {
  const T = tableSvg(S.rows, 28, 24, 190, S.listTitle || 'Фурнитура');
  let s = T.svg;
  let y = T.bottom + 9;
  s += svgT(28, y, 'Примечания', 3);
  y += 4;
  for (const n of S.notes)
    for (const l of tzWrap('• ' + n, 110)) {
      s += svgT(28, y, l, 2.3);
      y += 3.2;
    }
  let iy = 243;
  for (const [a, b] of [['Материал', mat], ...S.info]) {
    s += svgT(25, iy, a + ': ' + b, 2.8);
    iy += 4.6;
  }
  return { body: s, scale: '—', mat };
}

/**
 * A sheet of the technical task as the full SVG (frame, title block) — the same wrap as the other drawing sets.
 * @param {any} M model with `e` / `own`, `id`, `mat` for the title block
 * @param {string} title title of the set
 * @param {string} name name of the sheet
 * @param {number} no number of the sheet
 * @param {number} tot number of sheets
 * @param {{body:string, scale:string}} r result of `tzSheet`
 * @returns {string} SVG of an A3 sheet
 */
function tzSvg(M, title, name, no, tot, r) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297"><rect width="420" height="297" fill="#fff"/>' +
    r.body +
    fdFrame({ ...M, mat: r.mat || M.mat }, title, name, no, tot, r.scale) +
    '</svg>'
  );
}
/* the generators of the lower blocks (doors, glass) take the blanks and the sheet through the hook, not through an import of furniture */
uiHooks.tz = { HW_TBD, hwBlank, hwPlace, tzSheet, tzSvg };
