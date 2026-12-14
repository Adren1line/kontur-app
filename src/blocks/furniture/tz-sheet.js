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
import { esc, escNum } from '../uikit/index.js';
import { dimS, fdFrame, fdScale, niceK, svgL, svgR, svgT } from './furniture-drawings.js';
import { HW_TBD, hwBlank, hwNodes, hwPlace } from './hw-blanks.js';
import { GL, GOST_FONT, SPEC_COLS, gFrame, gHatch, gL, gPath, gPoly, gR, gSvg, gT, gTable, gWrap } from './tz-gost.js';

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
const COL = { hole: '#d0451b', rect: '#0b5cad', prof: '#d0451b' };

/** Text of a feature on a detail: Ø and depth, or the sizes of a milling. */
function tzFeatText(f) {
  if (f.t === 'prof') return `Ø${tzNum(f.d)} + паз ${tzNum(f.w)}, профиль ${tzNum(f.len)} R${tzNum(f.r)} сквозной`;
  if (f.t === 'hole') return `Ø${tzNum(f.d)}${f.thr ? ' сквозное' : f.dep ? '×' + tzNum(f.dep) : ''}`;
  return `${tzNum(f.w)}×${tzNum(f.h)}${f.dep ? '×' + tzNum(f.dep) : ''}${f.label ? ' ' + f.label : ''}`;
}

/** The euro profile of a cylinder (Ø17 circle, slot 10 wide down to 33 overall, end R5) with its centre at (cx, cy), scale k, y down on the sheet. */
function profSvg(cx, cy, k, [D, len, w, r], col, sw, thr) {
  const c = safeCol(col),
    R = (D / 2) * k,
    yE = cy + (len - D / 2 - r) * k,
    hw = (w / 2) * k;
  const dy = Math.sqrt(Math.max(0, R * R - hw * hw));
  let s = `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${R.toFixed(2)}" fill="${thr && thr !== 'g' ? safeCol(c) : 'none'}"${thr === 'g' ? '' : ` fill-opacity="${thr ? 0.12 : 1}"`} stroke="${safeCol(c)}" stroke-width="${escNum(sw)}"/>`;
  s += svgL(cx - hw, cy + dy, cx - hw, yE, sw, c) + svgL(cx + hw, cy + dy, cx + hw, yE, sw, c);
  s += `<circle cx="${cx.toFixed(2)}" cy="${yE.toFixed(2)}" r="${(r * k).toFixed(2)}" fill="none" stroke="${safeCol(c)}" stroke-width="${escNum(sw)}"/>`;
  return s + (thr === 'g' ? '' : `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="0.3" fill="${safeCol(c)}"/>`);
}

/** One feature on a view: the circle or the rectangle (sheet mm), with the number of the row of the table. */
function featSvg(f, X, Y, k, withNo, left) {
  const col = COL[f.t];
  let s = '';
  if (f.t === 'prof') {
    s += profSvg(X(f.x), Y(f.y), k, [f.d, f.len, f.w, f.r], col, 0.25, f.thr);
    if (withNo && f.no)
      s += svgT(
        X(f.x) + (left ? -f.d * k - 1 : f.d * k + 1),
        Y(f.y) - f.d * k * 0.6,
        f.no,
        2.6,
        left ? 'end' : 'start',
        `fill="${safeCol(col)}"`
      );
  } else if (f.t === 'hole') {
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

/* ---------- nodes of the makers' drawings (hwNodes) ---------- */
const NSTY = {
  part: ['#000', 0.45, ''],
  prod: ['#666', 0.15, ''],
  cut: ['#0b5cad', 0.3, '2 1'],
  hole: ['#d0451b', 0.25, ''],
  axis: ['#888', 0.15, '4 1 1 1'],
  thin: ['#999', 0.1, '']
};
/** A dimension with its own text (a size read from a drawing is a number; where there is none — the word). */
function tzDimT(x1, y1, x2, y2, off, val, txt, sz) {
  const t = dimS(x1, y1, x2, y2, off, val, sz);
  return txt == null ? tzDim(x1, y1, x2, y2, off, val, sz) : t.replace(/>-?\d+<\/text>$/, `>${esc(txt)}</text>`);
}
/** The box [x0, x1, y0, y1] of the primitives of a node, mm (the sizes are not counted). */
function nodeBox(prims) {
  let xa = 1e9,
    xb = -1e9,
    ya = 1e9,
    yb = -1e9;
  const ext = (x, y) => {
    xa = Math.min(xa, x);
    xb = Math.max(xb, x);
    ya = Math.min(ya, y);
    yb = Math.max(yb, y);
  };
  for (const p of prims) {
    if (p.k === 'rect') (ext(p.x, p.y), ext(p.x + p.w, p.y + p.h));
    else if (p.k === 'circ') (ext(p.x - p.d / 2, p.y - p.d / 2), ext(p.x + p.d / 2, p.y + p.d / 2));
    else if (p.k === 'line') (ext(p.x1, p.y1), ext(p.x2, p.y2));
    else if (p.k === 'prof')
      (ext(p.x - p.prof[0] / 2, p.y + p.prof[0] / 2), ext(p.x + p.prof[0] / 2, p.y - (p.prof[1] - p.prof[0] / 2)));
  }
  return [xa, xb, ya, yb];
}
/** The same styles on a drawing (GOST 2.303): black; the milling — the hidden line, the axes — dash-dot. */
const NSTY_G = {
  part: ['#000', GL.S, ''],
  prod: ['#000', GL.s2, ''],
  cut: ['#000', GL.s2, GL.hid],
  hole: ['#000', GL.s2, ''],
  axis: ['#000', 0.18, GL.axis],
  thin: ['#000', 0.18, '']
};
/** The primitives of a node as SVG: X, Y — mm of the node to the sheet, k — the scale; g — drawn as a drawing (black, GOST lines, type 2.5). */
function nodePrims(prims, X, Y, k, g) {
  let s = '';
  const SS = g ? NSTY_G : NSTY;
  const st = n => SS[n] || SS.thin;
  for (const p of prims) {
    if (p.k === 'rect') {
      const [c, w, d] = st(p.st);
      s += `<rect x="${X(p.x).toFixed(2)}" y="${Y(p.y + p.h).toFixed(2)}" width="${(p.w * k).toFixed(2)}" height="${(p.h * k).toFixed(2)}"${p.r ? ` rx="${(p.r * k).toFixed(2)}"` : ''} fill="none" stroke="${safeCol(c)}" stroke-width="${escNum(w)}"${d ? ` stroke-dasharray="${esc(d)}"` : ''}/>`;
    } else if (p.k === 'line') {
      const [c, w, d] = st(p.st);
      s += svgL(X(p.x1), Y(p.y1), X(p.x2), Y(p.y2), w, c, d);
    } else if (p.k === 'circ') {
      const [c, w] = st(p.st),
        r = (p.d / 2) * k;
      if (p.d > 0)
        s += `<circle cx="${X(p.x).toFixed(2)}" cy="${Y(p.y).toFixed(2)}" r="${Math.max(0.4, r).toFixed(2)}" fill="none" stroke="${safeCol(c)}" stroke-width="${escNum(w)}"/>`;
      const m = Math.max(1, r + 0.8);
      s +=
        svgL(X(p.x) - m, Y(p.y), X(p.x) + m, Y(p.y), 0.12, c) + svgL(X(p.x), Y(p.y) - m, X(p.x), Y(p.y) + m, 0.12, c);
    } else if (p.k === 'prof') s += profSvg(X(p.x), Y(p.y), k, p.prof, g ? '#000' : COL.hole, 0.25, g ? 'g' : true);
    else if (p.k === 'txt') s += svgT(X(p.x), Y(p.y), p.s, g ? Math.max(2.5, p.sz) : p.sz, p.anc);
    else if (p.k === 'dim') s += tzDimT(X(p.x1), Y(p.y1), X(p.x2), Y(p.y2), p.off, p.val, p.txt, g ? 2.5 : 2.2);
  }
  return s;
}
/** A node enlarged: the views of the maker's drawing (see `hwNodes`) in a cell, one scale, the chains of sizes. */
function nodeSvg(D, x0, y0, cw, ch) {
  const N = D.node;
  let s = '';
  tzWrap(`${D.no ? D.no + '. ' : ''}${N.title}`, 44)
    .slice(0, 2)
    .forEach((l, i) => (s += svgT(x0, y0 + 3 + i * 3.4, l, 2.6)));
  const nl_ = (N.notes || []).flatMap(l => tzWrap(l, 56));
  const ML = 13,
    MR = N.inset ? 2 : 12,
    MT = 10,
    MB = 11 + nl_.length * 2.6;
  const [xa, xb, ya, yb] = nodeBox(N.prim);
  // an inset (the profile of a cylinder at 1:1) takes the right strip of the cell
  const WI = N.inset ? 27 : 0;
  // the scale of a node: a finer row than the views (1:3, 1:6, …) — a node has to be as large as the cell lets it be
  const need = Math.min((cw - ML - MR - WI) / Math.max(xb - xa, 1), (ch - MT - MB) / Math.max(yb - ya, 1), 1);
  const inv = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20].find(v => v >= 1 / need - 1e-6) || Math.ceil(1 / need);
  const k = 1 / inv;
  const ox = x0 + ML + (cw - ML - MR - WI - (xb - xa) * k) / 2 - xa * k,
    oy = y0 + MT + (ch - MT - MB - (yb - ya) * k) / 2 + yb * k;
  s += nodePrims(
    N.prim,
    x => ox + x * k,
    y => oy - y * k,
    k
  );
  if (N.inset) {
    const [ia, ib, ja, jb] = nodeBox(N.inset.prim);
    const kk = 1 / (N.inset.inv || 2),
      ix = x0 + cw - WI / 2 + 2.5 - ((ia + ib) / 2) * kk,
      iy = y0 + MT + (ch - MT - MB) / 2 + ((ja + jb) / 2) * kk;
    const ki = 1 / (N.inset.inv || 2);
    s += nodePrims(
      N.inset.prim,
      x => ix + x * ki,
      y => iy - y * ki,
      ki
    );
    s += svgT(x0 + cw - WI / 2, y0 + MT + 1, N.inset.title, 2, 'middle');
  }
  nl_.forEach((l, i) => (s += svgT(x0, y0 + ch - 1 - (nl_.length - 1 - i) * 2.6, l, 1.9)));
  s += svgT(x0 + cw, y0 + ch + 2.6, `М 1:${String(inv).replace('.', ',')}`, 2.2, 'end');
  return s;
}

/** Scales of GOST 2.302 for a node on its own sheet: natural or a reduction no finer than 1:2 where it fits. */
const NODE_ROW = [1, 2, 2.5, 4, 5];
/**
 * The section of a node across the edge: the part near the edge (broken off by wavy lines at both sides), hatched by
 * its material (GOST 2.306), the pockets of the blank cut into it as steps, with their widths and depths.
 * @param {any} b the blank (`hwBlank`): its rectangular features with a depth
 * @param {'wood'|'nonmetal'|'metal'} mat the material of the part at the edge
 * @param {number} x0 left of the section (sheet mm)
 * @param {number} y0 the edge line (sheet mm, the depth goes down)
 * @param {number} k scale
 * @returns {{svg:string, w:number, h:number}|null}
 */
function nodeSection(b, mat, x0, y0, k) {
  const R = (b.feats || []).filter(f => f.t === 'rect' && f.dep > 0).sort((p, q) => q.w - p.w || p.dep - q.dep);
  if (!R.length) return null;
  const steps = [];
  for (const f of R) {
    const last = steps[steps.length - 1];
    // the same width: one step, as deep as the deepest
    if (last && Math.abs(last.w - f.w) < 0.05) {
      if (f.dep > last.dep) steps[steps.length - 1] = f;
    } else if (!last || f.dep > last.dep) steps.push(f);
  }
  const maxW = steps[0].w,
    maxD = steps[steps.length - 1].dep;
  const bw = maxW + 24,
    bd = maxD + 12;
  const X = u => x0 + (u + bw / 2) * k,
    Y = d => y0 + d * k;
  // the outline of the pockets: down the left side from the widest and shallowest step, back up the right side
  const L = [];
  for (let i = 0; i < steps.length; i++) {
    const f = steps[i],
      dPrev = i ? steps[i - 1].dep : 0;
    L.push([X(-f.w / 2), Y(dPrev)], [X(-f.w / 2), Y(f.dep)]);
  }
  const right = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const f = steps[i],
      dPrev = i ? steps[i - 1].dep : 0;
    right.push([X(f.w / 2), Y(f.dep)], [X(f.w / 2), Y(dPrev)]);
  }
  const hole = [[X(-maxW / 2), Y(-2)], ...L, ...right, [X(maxW / 2), Y(-2)]];
  // the part with wavy break lines at the sides
  const wave = (x, ya, yb) => {
    const pts = [];
    const n = 24,
      per = Math.max(1, Math.round(Math.abs(yb - ya) / 12));
    for (let i = 0; i <= n; i++) pts.push([x + Math.sin((i / n) * Math.PI * 2 * per) * 0.9, ya + ((yb - ya) * i) / n]);
    return pts;
  };
  const wl = wave(X(-bw / 2), Y(0), Y(bd)),
    wr = wave(X(bw / 2), Y(bd), Y(0));
  const part = [...wl, ...wr];
  let s = gHatch([part], mat, { holes: [hole], step: mat === 'wood' ? 1.5 : 1.6 });
  s += gPath([...wl], 0.18) + gPath([...wr], 0.18);
  s += gL(X(-bw / 2), Y(bd), X(bw / 2), Y(bd), 0.18);
  // the edge and the pocket in the main line
  s += gPath([[X(-bw / 2), Y(0)], ...L, ...right, [X(bw / 2), Y(0)]], GL.S);
  // sizes: the width of each step above, the depths at the right
  steps.forEach((f, i) => (s += tzDim(X(-f.w / 2), Y(0), X(f.w / 2), Y(0), -(3 + i * 5), f.w, 2.5)));
  steps.forEach((f, i) => (s += tzDim(X(bw / 2) + 2, Y(f.dep), X(bw / 2) + 2, Y(0), 3 + i * 6, f.dep, 2.5)));
  return { svg: s, w: bw * k + 4 + steps.length * 6, h: bd * k };
}
/**
 * A node on the sheet of the nodes, drawn as a drawing: the views of the maker's drawing (`hwNodes`) in black lines of
 * GOST 2.303 (the milling — the hidden line, the axes — dash-dot), at a scale of GOST 2.302 no finer than 1:2 where the
 * cell lets it, the section across the edge hatched by the material, the title with the position and the scale.
 * @param {{node:any, b:any, no?:number, mat?:'wood'|'nonmetal'|'metal', tag?:string}} D the node, its blank, the position
 * @param {number} x0 cell left
 * @param {number} y0 cell top
 * @param {number} cw cell width
 * @param {number} ch cell height
 * @returns {{svg:string, inv:number}} the cell and the scale (1:inv)
 */
function tzNodeCell(D, x0, y0, cw, ch) {
  const N = D.node;
  let s = '';
  const head = `${D.tag ? D.tag + '. ' : ''}${N.title}`;
  const SW = 58;
  // the notes go in the right column under the section: the node keeps the whole height of the cell
  const nl_ = (N.notes || []).flatMap(l => gWrap(l, Math.floor((SW - 2) / 1.25)));
  const ML = 14,
    MR = 10 + SW,
    MT = 13,
    MB = 9;
  const [xa, xb, ya, yb] = nodeBox(N.prim);
  const need = Math.min((cw - ML - MR) / Math.max(xb - xa, 1), (ch - MT - MB) / Math.max(yb - ya, 1), 1);
  const inv = NODE_ROW.find(v => v >= 1 / need - 1e-6) || Math.ceil(1 / need);
  const k = 1 / inv;
  s += gT(x0, y0 + 5, head, 3.5) + gT(x0 + cw, y0 + 5, `М 1:${String(inv).replace('.', ',')}`, 3.5, 'end');
  s += gL(x0, y0 + 6.5, x0 + cw, y0 + 6.5, 0.18);
  const ox = x0 + ML + (cw - ML - MR - (xb - xa) * k) / 2 - xa * k,
    oy = y0 + MT + (ch - MT - MB - (yb - ya) * k) / 2 + yb * k;
  s += nodePrims(
    N.prim,
    x => ox + x * k,
    y => oy - y * k,
    k,
    true
  );
  // the right column: the section across the edge (at the scale of the node), the notes, the inset (the profile of a cylinder)
  const sec = nodeSection(D.b, D.mat || 'wood', x0 + cw - SW + 4, y0 + MT + 18, k);
  let ny = y0 + MT + 8;
  if (sec) {
    s += gT(x0 + cw - SW + 4, y0 + MT + 4, 'Сечение по выборке', 2.5) + sec.svg;
    ny = y0 + MT + 18 + sec.h + 9;
  }
  nl_.forEach((l, i) => (s += gT(x0 + cw - SW + 4, ny + i * 3.8, l, 2.5)));
  ny += nl_.length * 3.8 + 4;
  if (N.inset) {
    const [ia, ib, ja, jb] = nodeBox(N.inset.prim);
    const ki = 1 / (N.inset.inv || 2);
    const ix = x0 + cw - SW / 2 - ((ia + ib) / 2) * ki,
      iy = ny + 8 + jb * ki;
    s += gT(x0 + cw - SW + 4, ny, N.inset.title, 2.5);
    s += nodePrims(
      N.inset.prim,
      x => ix + x * ki,
      y => iy - y * ki,
      ki,
      true
    );
  }
  return { svg: s, inv };
}

/** A blank enlarged: the edge (or the axis) of the part at the left, the features with their sizes; the lettering in a list at the right, joined by leaders. */
function detailSvg(D, x0, y0, cw, ch) {
  const F = D.b.feats;
  let s = '';
  const head = tzWrap(`${D.no ? D.no + '. ' : ''}${D.b.title}`, 44);
  head.slice(0, 2).forEach((l, i) => (s += svgT(x0, y0 + 3 + i * 3.4, l, 2.6)));
  if (!F.length) return s + svgT(x0, y0 + 11, 'присадка и размеры: ' + HW_TBD, 2.4);
  const ext = f =>
    f.t === 'prof'
      ? [f.u - f.d / 2, f.u + f.d / 2, f.v - (f.len - f.d / 2), f.v + f.d / 2]
      : f.t === 'hole'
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
      const fx = X(f.t === 'rect' ? f.u + f.w / 2 : f.u + f.d / 2),
        fy = Y(f.v);
      s += svgL(fx, fy, lx - 1, ty - 0.7, 0.1, col);
      s += svgT(lx, ty, tzFeatText(f), 2.1, 'start', `fill="${safeCol(col)}"`);
    });
  // sizes: from the edge to the axis of a hole / the far side of a milling (not on an axis blank); along the edge on the left
  if (!axis) {
    const us = [...new Set(F.map(f => Math.round((f.t === 'rect' ? f.u + f.w / 2 : f.u) * 10) / 10))].filter(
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
  const vs = [...new Set(F.filter(f => f.t !== 'rect').map(f => Math.round(f.v * 10) / 10))].sort((p, q) => p - q);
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
    s += (D.node ? nodeSvg : detailSvg)(D, 170 + (i % 2) * 66, 14 + Math.floor(i / 2) * 68, 64, 62);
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
uiHooks.tz = {
  HW_TBD,
  hwBlank,
  hwNodes,
  hwPlace,
  tzSheet,
  tzSvg,
  tzNodeCell,
  tzNum,
  tzProf: (cx, cy, k, prof, sw = 0.5) => profSvg(cx, cy, k, prof, '#000', sw, 'g'),
  tzDim,
  g: { GL, GOST_FONT, SPEC_COLS, gFrame, gHatch, gL, gPath, gPoly, gR, gSvg, gT, gTable, gWrap }
};
