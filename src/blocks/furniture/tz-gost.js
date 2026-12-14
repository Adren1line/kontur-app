/**
 * blocks/furniture/tz-gost.js
 *
 * The drawing kit of the sheets that go to a factory as drawings, not as a screen: the frame and the title block of
 * GOST 2.104 (form 1 on the first sheet of a document, form 2a on the next ones) for any format and orientation, the
 * hatching of sections by GOST 2.306 (metal, non-metal, wood) as plain lines clipped to the section (so the hatching
 * goes to DXF and PDF as it is seen), the tables of GOST 2.106 (the specification) and GOST 21.110 (a list with its
 * own columns) — black lines 0.5 / 0.25, no fills, the draughting type B of GOST 2.304 at 3.5 / 5 mm.
 * The door sheets (building) take it through `uiHooks.tz`, like the other parts of the technical-task sheet.
 */
import { esc, escNum } from '../uikit/index.js';

/** The draughting type of the sheets (GOST 2.304 type B, italic 75°): the embedded font of the program first. */
export const GOST_FONT =
  'font-family="GOST type B, ISOCPEUR, GOST 2.304, Arial Narrow, Arial, sans-serif" font-style="italic"';
/** Lines of GOST 2.303 on the sheet, mm: the main line, the thin one, the dashes of a hidden line and of an axis. */
export const GL = { S: 0.5, s2: 0.25, hid: '3 1.5', axis: '9 1.5 1.5 1.5' };

/** A coordinate of the sheet: two decimals. */
const f2 = v => (+v).toFixed(2);
/** The dashes of a line as an attribute ('' — a solid line). */
const dashA = dash => (dash ? ` stroke-dasharray="${esc(dash)}"` : '');
/** A text in the draughting type (sheet mm, y down); extra — ready attributes (a turn). */
export function gT(x, y, t, sz = 3.5, anc = 'start', extra = '') {
  return (
    `<text x="${(+x).toFixed(2)}" y="${(+y).toFixed(2)}" font-size="${escNum(sz)}" text-anchor="${esc(anc)}" ` +
    GOST_FONT +
    ' ' +
    extra +
    `>${esc(String(t))}</text>`
  );
}
/** A black line; w — the width, dash — the dashes of GOST 2.303 (GL.hid, GL.axis). */
export function gL(x1, y1, x2, y2, w = GL.s2, dash = '') {
  return (
    `<line x1="${(+x1).toFixed(2)}" y1="${(+y1).toFixed(2)}" x2="${(+x2).toFixed(2)}" y2="${(+y2).toFixed(2)}" stroke="#000" stroke-width="${escNum(w)}"` +
    dashA(dash) +
    '/>'
  );
}
/** A black rectangle without a fill. */
export function gR(x, y, w, h, sw = GL.S, dash = '') {
  return (
    `<rect x="${(+x).toFixed(2)}" y="${(+y).toFixed(2)}" width="${(+Math.max(0, w)).toFixed(2)}" height="${(+Math.max(0, h)).toFixed(2)}" fill="none" stroke="#000" stroke-width="${escNum(sw)}"` +
    dashA(dash) +
    '/>'
  );
}
/** Points of a polygon or a polyline as an attribute value. */
const ptsA = pts => pts.map(p => f2(p[0]) + ',' + f2(p[1])).join(' ');
/** A closed outline without a fill. */
export function gPoly(pts, sw = GL.S, dash = '') {
  return (
    '<polygon points="' + ptsA(pts) + `" fill="none" stroke="#000" stroke-width="${escNum(sw)}"` + dashA(dash) + '/>'
  );
}
/** A polyline without a fill. */
export function gPath(pts, sw = GL.s2) {
  return '<polyline points="' + ptsA(pts) + `" fill="none" stroke="#000" stroke-width="${escNum(sw)}"/>`;
}
/** Breaks a text into lines of at most n characters on spaces. */
export function gWrap(s, n) {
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
/** The name of a format by the size of the sheet (A4…A1, either way round). */
function gFormat(w, h) {
  const a = Math.round(Math.min(w, h)),
    b = Math.round(Math.max(w, h));
  return { '210x297': 'A4', '297x420': 'A3', '420x594': 'A2', '594x841': 'A1' }[a + 'x' + b] || `${a}×${b}`;
}

/* ---------- frame and title block, GOST 2.104 ---------- */
/**
 * The frame of a sheet with its title block: form 1 (185 × 55) on the first sheet of a document, form 2a (185 × 15)
 * on the next ones, and the box of the designation turned over in the upper left corner (graph 26).
 * @param {{w:number, h:number, form:1|'2a', code:string, title?:string, name?:string, mat?:string, no:number,
 *   tot?:number, scale?:string, org?:string, date?:string}} o w × h — the sheet, mm; code — the designation of the
 *   document; title — the product; name — the name of the document or the sheet; mat — the material (graph 3)
 * @returns {string} SVG of the frame
 */
export function gFrame(o) {
  const { w, h } = o;
  let s = gR(20, 5, w - 25, h - 10, GL.S);
  // graph 26: the designation turned over, 70 × 14 in the upper left corner
  s += gR(20, 5, 70, 14, GL.S) + gT(55, 10, o.code, 5, 'middle', `transform="rotate(180 55 11)"`);
  const X = w - 5 - 185;
  if (o.form === '2a') {
    const Y = h - 5 - 15;
    s += gR(X, Y, 185, 15, GL.S);
    for (const y of [Y + 5, Y + 10]) s += gL(X, y, X + 65, y, y === Y + 10 ? GL.S : GL.s2);
    for (const x of [7, 17, 40, 55, 65]) s += gL(X + x, Y, X + x, Y + 15, GL.S);
    s += gL(X + 175, Y, X + 175, Y + 15, GL.S) + gL(X + 175, Y + 7, X + 185, Y + 7, GL.S);
    [
      ['Изм.', 3.5],
      ['Лист', 12],
      ['№ докум.', 28.5],
      ['Подп.', 47.5],
      ['Дата', 60]
    ].forEach(([t, x]) => (s += gT(X + x, Y + 14, t, 2.5, 'middle')));
    s += gT(X + 120, Y + 10, o.code, 5, 'middle');
    s += gT(X + 180, Y + 5, 'Лист', 2.5, 'middle') + gT(X + 180, Y + 13, o.no, 3.5, 'middle');
  } else {
    const Y = h - 5 - 55;
    s += gR(X, Y, 185, 55, GL.S);
    // the changes (four rows), the heading of the columns, six rows of the signatures
    for (let i = 1; i < 11; i++) s += gL(X, Y + i * 5, X + 65, Y + i * 5, i === 5 ? GL.S : GL.s2);
    for (const x of [7, 17, 40, 55]) s += gL(X + x, Y, X + x, Y + 25, GL.S);
    for (const x of [17, 40, 55]) s += gL(X + x, Y + 25, X + x, Y + 55, GL.S);
    s += gL(X + 65, Y, X + 65, Y + 55, GL.S);
    [
      ['Изм.', 3.5],
      ['Лист', 12],
      ['№ докум.', 28.5],
      ['Подп.', 47.5],
      ['Дата', 60]
    ].forEach(([t, x]) => (s += gT(X + x, Y + 24, t, 2.5, 'middle')));
    ['Разраб.', 'Пров.', 'Т.контр.', '', 'Н.контр.', 'Утв.'].forEach(
      (t, i) => t && (s += gT(X + 1, Y + 29 + i * 5, t, 2.5))
    );
    s += gT(X + 18, Y + 29, 'Контур', 2.5) + gT(X + 56, Y + 29, o.date || new Date().toLocaleDateString('ru-RU'), 2);
    // the right part: designation 15, the title 70 × 25 with the literal, the mass, the scale, the sheets; material; organisation
    s += gL(X + 65, Y + 15, X + 185, Y + 15, GL.S) + gL(X + 65, Y + 40, X + 185, Y + 40, GL.S);
    s += gL(X + 135, Y + 15, X + 135, Y + 55, GL.S);
    s += gL(X + 135, Y + 20, X + 185, Y + 20, GL.S) + gL(X + 135, Y + 35, X + 185, Y + 35, GL.S);
    for (const x of [140, 145, 150]) s += gL(X + x, Y + 20, X + x, Y + 35, GL.s2);
    s += gL(X + 150, Y + 15, X + 150, Y + 20, GL.S) + gL(X + 167, Y + 15, X + 167, Y + 35, GL.S);
    s += gL(X + 155, Y + 35, X + 155, Y + 40, GL.S);
    s += gT(X + 142.5, Y + 19, 'Лит.', 2.5, 'middle') + gT(X + 158.5, Y + 19, 'Масса', 2.5, 'middle');
    s += gT(X + 176, Y + 19, 'Масштаб', 2.5, 'middle') + gT(X + 176, Y + 29.5, o.scale || '—', 3.5, 'middle');
    s += gT(X + 136, Y + 39, `Лист ${o.no}`, 2.5) + gT(X + 157, Y + 39, `Листов ${o.tot || ''}`, 2.5);
    s += gT(X + 125, Y + 10, o.code, 5, 'middle');
    const tl = [...gWrap(o.title || '', 32).slice(0, 2), ...gWrap(o.name || '', 32).slice(0, 2)];
    tl.forEach((l, i) => (s += gT(X + 100, Y + 27.5 - ((tl.length - 1) * 4.6) / 2 + i * 4.6, l, 3.5, 'middle')));
    const ml = gWrap(o.mat || '', 34).slice(0, 2);
    ml.forEach((l, i) => (s += gT(X + 100, Y + 48.5 - ((ml.length - 1) * 4) / 2 + i * 4, l, 3, 'middle')));
    s += gT(X + 160, Y + 49, o.org || 'Контур', 3.5, 'middle');
  }
  s += gT(w - 5, h - 1.2, `Формат ${gFormat(w, h)}`, 2.5, 'end');
  return s;
}
/** The whole sheet: the paper of w × h mm, the body and the frame. */
export function gSvg(w, h, body, frame) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${escNum(w)}mm" height="${escNum(h)}mm" viewBox="0 0 ${escNum(w)} ${escNum(h)}"><rect width="${escNum(w)}" height="${escNum(h)}" fill="#fff"/>` +
    body +
    frame +
    '</svg>'
  );
}

/* ---------- hatching of sections, GOST 2.306 ---------- */
/** The parameters along a line p + d·t where it crosses the edges of the loops, sorted. */
function crossT(loops, px, py, dx, dy) {
  const ts = [];
  for (const L of loops)
    for (let i = 0; i < L.length; i++) {
      const a = L[i],
        b = L[(i + 1) % L.length];
      const ex = b[0] - a[0],
        ey = b[1] - a[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - px) * ey - (a[1] - py) * ex) / den,
        u = ((a[0] - px) * dy - (a[1] - py) * dx) / den;
      if (u >= 0 && u < 1) ts.push(t);
    }
  return ts.sort((p, q) => p - q);
}
/** Inside a set of loops by the even-odd rule. */
function gInsideEO(loops, x, y) {
  let c = false;
  for (const P of loops)
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i],
        [xj, yj] = P[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  return c;
}
/** Intervals [a, b] of a minus the intervals of b (both sorted, not overlapping in themselves). */
function minusIv(A, B) {
  const out = [];
  for (let [a0, a1] of A) {
    for (const [b0, b1] of B) {
      if (b1 <= a0 || b0 >= a1) continue;
      if (b0 > a0) out.push([a0, b0]);
      a0 = Math.max(a0, b1);
      if (a0 >= a1) break;
    }
    if (a1 > a0) out.push([a0, a1]);
  }
  return out;
}
/** Parameters of the crossings taken two by two: the intervals inside (even-odd). */
const pairs = ts => {
  const o = [];
  for (let i = 0; i + 1 < ts.length; i += 2) o.push([ts[i], ts[i + 1]]);
  return o;
};
/** Parallel lines at the angle (degrees) and the step, clipped to the loops minus the holes. */
function gHatchLines(loops, holes, ang, step, w) {
  const a = (ang * Math.PI) / 180,
    dx = Math.cos(a),
    dy = Math.sin(a),
    nx = -dy,
    ny = dx;
  let lo = 1e9,
    hi = -1e9;
  for (const L of loops)
    for (const [x, y] of L) {
      const c = x * nx + y * ny;
      lo = Math.min(lo, c);
      hi = Math.max(hi, c);
    }
  let s = '';
  for (let c = lo + step / 2; c < hi; c += step) {
    const px = nx * c,
      py = ny * c;
    const iv = minusIv(pairs(crossT(loops, px, py, dx, dy)), pairs(crossT(holes, px, py, dx, dy)));
    for (const [t0, t1] of iv) if (t1 - t0 > 0.15) s += gL(px + dx * t0, py + dy * t0, px + dx * t1, py + dy * t1, w);
  }
  return s;
}
/**
 * Hatching of a section by GOST 2.306 as lines: metal — at 45°; non-metal (MDF, chipboard, plastics) — crossed at 45°;
 * wood across the fibres — the arcs of the rings; the lines are clipped to the outline and stop at the holes.
 * @param {number[][][]} loops the outlines of the section (sheet mm)
 * @param {'metal'|'nonmetal'|'wood'} kind the material of GOST 2.306
 * @param {{holes?:number[][][], step?:number, ang?:number}} [o] holes — what is cut out (pockets, bores)
 * @returns {string} SVG lines (thin)
 */
export function gHatch(loops, kind, o = {}) {
  const holes = o.holes || [];
  const w = 0.18;
  if (kind === 'metal') return gHatchLines(loops, holes, o.ang == null ? 45 : o.ang, o.step || 1.2, w);
  if (kind === 'nonmetal') {
    const st = o.step || 1.6;
    return gHatchLines(loops, holes, 45, st, w) + gHatchLines(loops, holes, -45, st, w);
  }
  // wood: rings round a heart below the left corner, sampled and clipped
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const L of loops)
    for (const [x, y] of L) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const W = x1 - x0,
    H = y1 - y0;
  const cx = x0 - W * 0.35,
    cy = y1 + H * 0.6;
  const st = o.step || 1.4;
  const rMin = Math.hypot(x0 - cx, y1 - cy),
    rMax = Math.hypot(x1 - cx, y0 - cy);
  let s = '';
  for (let r = rMin + st * 0.6; r < rMax; r += st * (0.85 + 0.3 * ((Math.round(r * 7) % 5) / 5))) {
    let run = [];
    const flush = () => {
      if (run.length > 1) s += gPath(run, w);
      run = [];
    };
    const n = Math.max(12, Math.ceil((r * Math.PI) / 2 / 0.4));
    for (let i = 0; i <= n; i++) {
      const t = -Math.PI / 2 + (i / n) * (Math.PI / 2);
      const x = cx + r * Math.cos(t),
        y = cy + r * Math.sin(t);
      if (gInsideEO(loops, x, y) && !gInsideEO(holes, x, y)) run.push([x, y]);
      else flush();
    }
    flush();
  }
  return s;
}

/* ---------- tables ---------- */
/**
 * A table of GOST 2.106 / 21.110: a header of `hh` mm with the names of the columns (several lines), rows of `rh` mm,
 * the outline and the header in the main line, the rows in the thin one, no fills. A row with `sec` is the heading of
 * a section: written in the middle of the column `secCol`, underlined. A text longer than its column goes on the next
 * lines of the same row (the row grows by whole steps).
 * @param {{n:string, w:number, a?:'start'|'middle'}[]} cols the columns: name, width, alignment
 * @param {{c?:(string|number)[], sec?:string}[]} rows
 * @param {{x:number, y:number, hh?:number, rh?:number, secCol?:number, yMax:number}} o
 * @returns {{svg:string, rest:any[]}} the table and the rows that did not go in (for the next sheet)
 */
export function gTable(cols, rows, o) {
  const hh = o.hh || 15,
    rh = o.rh || 8,
    W = cols.reduce((a, c) => a + c.w, 0);
  const x0 = o.x;
  let y = o.y;
  let s = gR(x0, y, W, hh, GL.S);
  let cx = x0;
  for (const c of cols) {
    // a narrow column has its name turned up (GOST 2.106: «Формат», «Зона», «Поз.»)
    if (c.rot) {
      const tx = cx + c.w / 2 + 1.2,
        ty = y + hh / 2;
      s += gT(
        tx,
        ty,
        c.n.replace('\n', ''),
        3,
        'middle',
        `transform="rotate(-90 ${(+tx).toFixed(2)} ${(+ty).toFixed(2)})"`
      );
    } else {
      const ls = String(c.n).split('\n');
      ls.forEach((l, i) => (s += gT(cx + c.w / 2, y + hh / 2 + 1.2 + (i - (ls.length - 1) / 2) * 4, l, 3.5, 'middle')));
    }
    cx += c.w;
  }
  y += hh;
  const top = y;
  let i = 0;
  for (; i < rows.length; i++) {
    const r = rows[i];
    const cell = (r.c || []).map((v, j) => gWrap(v == null ? '' : v, Math.max(2, Math.floor((cols[j].w - 2) / 1.75))));
    const nl = Math.max(1, ...cell.map(l => l.length));
    // one line — the row of 8 mm; more lines — 5 mm a line (the row grows, not the text shrinks)
    const h = nl === 1 ? rh : nl * 5 + 3;
    if (y + h > o.yMax) break;
    if (r.sec != null) {
      const j = o.secCol || 0;
      const sx = x0 + cols.slice(0, j).reduce((a, c) => a + c.w, 0) + cols[j].w / 2;
      s += gT(sx, y + rh / 2 + 1.3, r.sec, 3.5, 'middle');
      const tw = String(r.sec).length * 1.75;
      s += gL(sx - tw / 2, y + rh / 2 + 2, sx + tw / 2, y + rh / 2 + 2, 0.18);
    } else {
      cx = x0;
      cell.forEach((ls, j) => {
        const c = cols[j];
        ls.forEach(
          (l, k) =>
            (s += gT(
              c.a === 'middle' ? cx + c.w / 2 : cx + 1.5,
              y + 5.6 + k * 5,
              l,
              3.5,
              c.a === 'middle' ? 'middle' : 'start'
            ))
        );
        cx += c.w;
      });
    }
    y += h;
    s += gL(x0, y, x0 + W, y, GL.s2);
  }
  // the columns run down to the last row, the outline in the main line
  cx = x0;
  for (const c of cols.slice(0, -1)) {
    cx += c.w;
    s += gL(cx, top, cx, y, GL.S);
  }
  s += gL(x0, top, x0, y, GL.S) + gL(x0 + W, top, x0 + W, y, GL.S) + gL(x0, y, x0 + W, y, GL.S);
  return { svg: s, rest: rows.slice(i), bottom: y };
}
/** The columns of the specification, GOST 2.106 form 1 (185 mm). */
export const SPEC_COLS = [
  { n: 'Формат', w: 6, a: 'middle', rot: true },
  { n: 'Зона', w: 6, a: 'middle', rot: true },
  { n: 'Поз.', w: 8, a: 'middle', rot: true },
  { n: 'Обозначение', w: 70 },
  { n: 'Наименование', w: 63 },
  { n: 'Кол.', w: 10, a: 'middle' },
  { n: 'Приме-\nчание', w: 22 }
];
