/**
 * blocks/electrical/panel-front
 *
 * The front drawing of the panel (the «Сборка» tab of the panel and the inserted drawing «Щит» of a sheet), drawn like a wiring
 * diagram of a fitter (the sample of the owner 2026-12-20): thick coloured wires with rounded bends, laid in bundles along the
 * gutters above / between / below the rows and along the side channels; parallel wires keep their own lanes and never lie on each
 * other, a wire crosses another only at a right angle; at both ends of a wire — the same coloured marker sleeve at the clamp
 * («4», «N4», «PE4», «L1», «MC1»).
 * - the wires and their ends are those of the panel (`panelWires`, `routeCtx`: the terminals), only the
 *   drawing lays them out: the layout comes from `sidePlan`, the same as for the 3D routes;
 * - colours by the phase (one table with the 3D, `PANEL_CORE`): L1 yellow, L2 black, L3 red, N blue, PE yellow with green dashes, the other
 *   (control) wires brown; the phase of a wire L — of its group or the pole of a three-phase device (`panelWires`, TASK-ph1); the width of
 *   the line by the section of the wire (`wireSection` → `wireDia`);
 * - the lanes: the layout of the wires (`sidePlan` of panel-wiring.js — the sides, the order of the runs in the gutters and in the side channels) is the one of the 3D, here every wire
 *   gets a lane of its own. Lanes that do not fit into the real gap widen the drawing (the gaps between the rows and the side
 *   channels grow; the widths of the devices stay at scale) — `pfPlan` returns the mapping of the panel millimetres to the drawing.
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { esc } from '../uikit/index.js';
import { PANEL_CORE, feedInPoints, panelCoreOf, panelWires, routeCtx, wireDia, wireSection } from './panel-wiring.js';
import { panelCombRuns, panelLayout } from './panel.js';

/** Colours of the digits of the marker sleeves (the colour code of IEC 60062: 0 black … 9 white). */
const PF_DIGIT = [
  '#1d1d1f',
  '#8b4513',
  '#e02020',
  '#f28c1e',
  '#f2d21e',
  '#2e9e44',
  '#1f6fd1',
  '#8a4fbf',
  '#9aa1a9',
  '#ffffff'
];
/** Length of one cell of a marker sleeve along the wire, mm of the drawing. */
const PF_CELL = 4;
/** Room above the modules for the comb bus strip, mm. */
const PF_COMB = 5;
/** Clear gap between the neighbour lanes of a bundle, mm (the bundle is tight: a lane is its thickest wire and this gap). */
const PF_GAP = 0.5;
/** Room for the strip of the comb N above the phase comb strip, mm of the drawing (TASK-ph1). */
export const PF_COMBN = 4.6;
/** Half of the height of an open bar with a gap, mm of the drawing. */
const PF_BAR = 8.5;
/** Room for a feed-in terminal on a comb, mm of the drawing. */
const PF_FEED = 10;
/**
 * The room above the axis of every row of the drawing for the modules and what stands on them: 45 (half a module) + the comb strip
 * (`PF_COMB`; an open bar — half of its insulators), + the strip of the comb N when a run of the row has it, + a feed-in terminal when the row has one.
 * @param {object} L panelLayout()
 * @returns {number[]} mm per row
 */
function pfTop(L) {
  const runs = panelCombRuns(L),
    fi = feedInPoints(L);
  return L.rowsL.map((R, ri) => {
    if (R.bar) return PF_BAR;
    const hasN = runs.some(c => c.ri === ri && c.nx.length);
    const f = fi.filter(q => q.row === ri);
    return 45 + PF_COMB + (hasN ? PF_COMBN : 0) + (f.length ? PF_FEED + (f.some(q => q.onN) ? PF_COMBN : 0) : 0);
  });
}
/**
 * Width of the line of a wire on the drawing by its section, mm: half the outer diameter (`wireDia`), 1.2…2.6.
 * @param {number} mm2 section of the wire
 * @returns {number}
 */
function pfSw(mm2) {
  return Math.max(1.2, Math.min(2.6, wireDia(mm2) / 2));
}
/**
 * The phase of a wire L: `w.ph` (`panelWires` gives every wire L its phase: the pole of a three-phase device, the phase of the group —
 * TASK-ph1), 1 when not known; 0 for N, PE and the other wires.
 * @param {{c: string, ph?: number}} w wire of the panel
 * @returns {number}
 */
function pfPhase(w) {
  return w.c !== 'L' ? 0 : w.ph >= 1 && w.ph <= 3 ? w.ph : 1;
}
/**
 * The marking of a wire (the same on both ends): the outgoing line of a group — «4», «N4», «PE4»; the other wires — the phase
 * («L1»…«L3»), «N», «PE»; a control wire drawn by hand — «MC1», «MC2»…
 * @param {object} w wire of the panel (`g` — the group of an outgoing line)
 * @param {number} ph phase (`pfPhase`)
 * @param {number} xn the number of the control wire (1…)
 * @returns {string}
 */
function pfMark(w, ph, xn) {
  if (w.c === 'X') return 'MC' + xn;
  if (w.g != null && /^\d+$/.test(String(w.g))) return (w.c === 'L' ? '' : w.c) + w.g;
  return w.c === 'L' ? 'L' + (ph || 1) : w.c;
}
/**
 * The cells of a marker sleeve: every digit is a cell coloured by the code, the letters together are one cell («PE», «N», «MC»).
 * @param {string} mark marking (`pfMark`)
 * @returns {{t: string, d: boolean}[]}
 */
function pfCells(mark) {
  return (String(mark).match(/[A-Za-zА-Яа-я]+|\d/g) || []).map(t => ({ t, d: /\d/.test(t) }));
}
/** The style of a wire: colour, width, dash (PE) — from the one table of the cores of the panel (`PANEL_CORE`, the same in 3D). */
function pfStyle(w, ph, mm2) {
  const sw = pfSw(mm2);
  const k = panelCoreOf({ c: w.c, ph }),
    C = PANEL_CORE[k];
  return k === 'PE' ? { col: C.col, sw, dash: C.alt } : { col: C.col, sw };
}
/**
 * The layout of the wires on the front drawing of the panel.
 * @param {object} [L] the layout of the panel (`panelLayout`)
 * @returns {{dx: number, Wd: number, Hd: number, rowY: number[], P: number, tag: number, map: function(number, number, number): number[],
 *   wires: object[], bands: object[], chans: {l: number, r: number}, input: object|null}} dx — the shift of the panel to the right
 *   (the left channel widened), Wd × Hd — the size of the box on the drawing, rowY — the axes of the rows on the drawing, map(x, y, row) —
 *   a point of the panel (mm; row −1 — the top of the box, row n — the bottom) on the drawing; wires — [{ w, i, pts, col, sw, dash, mark,
 *   cells, tags: [{ x, y, ux, uy }] }]
 */
export function pfPlan(L = panelLayout()) {
  const W = panelWires(L),
    ctx = routeCtx(L, W),
    T = ctx.T;
  const R = L.rowsL,
    n = R.length;
  // the room above the modules of a row: the comb strip, the strip of the comb N and the feed-in terminals (TASK-ph1, `pfTop`)
  const top = pfTop(L);
  // how far a row reaches up / down from its axis: the modules, the comb strip, an open bar
  const reach = R.map((Rw, ri) => ({ up: top[ri], dn: Rw.bar ? PF_BAR : 45 }));
  // styles, markings
  let xn = 0;
  const info = W.map(w => {
    const ph = pfPhase(w),
      st = pfStyle(w, ph, wireSection(w, T)),
      mark = pfMark(w, ph, w.c === 'X' ? ++xn : 0);
    return { ...st, ph, mark, cells: pfCells(mark) };
  });
  const P = Math.max(1.2, ...info.map(q => q.sw)) + PF_GAP;
  const TAG = Math.max(2, ...info.map(q => q.cells.length)) * PF_CELL;
  // the wires that share a clamp stand side by side
  const share = new Map();
  W.forEach(w => [w.a, w.b].forEach(e => typeof e === 'string' && share.set(e, (share.get(e) || 0) + 1)));
  const shareUsed = new Map();
  // the ends: the band (gutter) they reach, from above ('a') or from below ('b'), the column x, the points from the terminal (panel mm, row)
  const end = (e, sw) => {
    if (typeof e !== 'string') {
      // the place outside: over / under the clamp of the other end or in the lane of the side channel (set below, when the lanes are known)
      const xo = (e.input || e.exit).x;
      if (e.input)
        return {
          gi: 0,
          att: 'a',
          x: xo,
          stub: [[xo, -12, -1]],
          tag: [xo, 23, -1, 0, 1],
          io: 'in'
        };
      if (e.exit)
        return {
          gi: n,
          att: 'b',
          x: xo,
          stub: [[xo, L.H + 12, n]],
          tag: [xo, L.H - 10, n, 0, -1],
          io: 'out'
        };
      return null;
    }
    const t = T.get(e);
    if (!t) return null;
    const row = t.row,
      Ry = R[row].y;
    // a clamp of a device or of the terminals N / PE: wires that share it stand side by side
    const up = t.g < 0;
    const ns = share.get(e) || 1,
      k = shareUsed.get(e) || 0;
    shareUsed.set(e, k + 1);
    const x = t.x + (ns > 1 ? (k - (ns - 1) / 2) * P : 0);
    const edge = t.bus ? (t.edge > 20 ? 38.5 : t.edge + 1) : up ? top[row] : 46.2;
    return {
      gi: up ? row : row + 1,
      att: up ? 'b' : 'a',
      x,
      stub: [[x, t.yd ?? t.y, row]],
      tag: [x, up ? Ry - edge : Ry + edge, row, 0, up ? -1 : 1],
      key: e
    };
  };
  const ends = W.map((w, i) => [end(w.a, info[i].sw), end(w.b, info[i].sw)]);
  const PL = W.map(w => ctx.plan.get(w));
  /** Moves an end outside the box to the column x (of the panel). */
  const ioAt = (E, x) => {
    E.x = E.tag[0] = E.stub[0][0] = x;
  };
  ends.forEach(([A, B], i) => {
    if (A && B && PL[i] && !PL[i].s)
      for (const [E, O] of [
        [A, B],
        [B, A]
      ])
        if (E.io && !O.io) ioAt(E, O.x);
  });
  // the inner edges of the side channels: beside the rows, and beside the open bars that are wider than a row
  let xL = L.x0 - 9,
    xR = L.x0 + L.per * 17.5 + 9;
  for (const [A, B] of ends)
    for (const E of [A, B])
      if (E && !E.io)
        for (const p of [...E.stub, [E.x]]) {
          if (p[0] < L.x0 - 1) xL = Math.min(xL, p[0] - P);
          if (p[0] > L.x0 + L.per * 17.5 + 1) xR = Math.max(xR, p[0] + P);
        }
  // the runs of every wire in the gutters and in the side channels: the sides and the order of the lanes are those of the layout of the wires (`sidePlan`), the same as in 3D
  const runs = [];
  const bandSegs = Array.from({ length: n + 1 }, () => []);
  const chanSegs = { l: [], r: [] };
  // the class: a drop from the row above must end over a rise from the row below that stands at the same x
  const seg = (gi, x1, x2, y, i, sw, cls) => {
    if (Math.abs(x1 - x2) < 0.01) return null;
    const q = { gi, x1: Math.min(x1, x2), x2: Math.max(x1, x2), y, i, sw, cls };
    bandSegs[gi].push(q);
    return q;
  };
  const runOf = [];
  ends.forEach(([A, B], i) => {
    const sw = info[i].sw,
      q = PL[i];
    if (!A || !B || !q) return;
    const run = { A, B, i };
    runOf[i] = run;
    if (!q.s) {
      if (A.gi === B.gi) run.s1 = seg(A.gi, A.x, B.x, q.ya, i, sw, A.att === B.att ? (A.att === 'a' ? 0 : 4) : 2);
      return;
    }
    run.side = q.s < 0 ? 'l' : 'r';
    const xe = q.s < 0 ? xL : xR;
    if (!A.io) run.s1 = seg(A.gi, A.x, xe, q.ya, i, sw, A.att === 'a' ? 1 : 3);
    if (!B.io) run.s2 = seg(B.gi, B.x, xe, q.yb, i, sw, B.att === 'a' ? 1 : 3);
    const g = E => (E.io === 'in' ? -1 : E.io === 'out' ? n + 1 : E.gi);
    run.ch = { g1: Math.min(g(A), g(B)), g2: Math.max(g(A), g(B)), i, sw, rank: q.rank };
    chanSegs[run.side].push(run.ch);
  });
  W.forEach((w, i) => runs.push(runOf[i] || null));
  // lanes of the gutters: in the order of the heights of the layout, a run lies under every earlier one it overlaps; a lane is as thick as its thickest wire
  const heights = lanes => lanes.map(l => Math.max(...l.map(q => q.sw)) + PF_GAP);
  const lay = (list, over) => {
    const lanes = [];
    list.forEach((s, k) => {
      s.lane = list.slice(0, k).reduce((v, o) => (over(s, o) ? Math.max(v, o.lane + 1) : v), 0);
      (lanes[s.lane] = lanes[s.lane] || []).push(s);
    });
    return heights(lanes);
  };
  const bandLanes = bandSegs.map(list =>
    lay(
      list.sort((p, q) => p.cls - q.cls || p.y - q.y || p.i - q.i),
      (s, o) => s.x1 < o.x2 + 2 && o.x1 < s.x2 + 2
    )
  );
  // lanes of the side channels: outer → inner
  const chanLanes = {};
  for (const side of ['l', 'r'])
    chanLanes[side] = lay(
      chanSegs[side].sort((p, q) => p.rank - q.rank),
      (s, o) => s.g1 <= o.g2 && o.g1 <= s.g2
    );
  const sum = a => a.reduce((x, v) => x + v, 0);
  // offsets of the lanes: the middle of the lane k from the start of the bundle
  const offs = hs => hs.map((h, k) => sum(hs.slice(0, k)) + h / 2);
  // the drawing grows where the lanes do not fit: the side channels, the gutters
  const needL = chanLanes.l.length ? sum(chanLanes.l) + 2 : 0,
    needR = chanLanes.r.length ? sum(chanLanes.r) + 2 : 0;
  const dx = Math.max(0, needL - (xL - 9)),
    dxR = Math.max(0, needR - (L.W - 9 - xR));
  const Wd = L.W + dx + dxR;
  const extra = [],
    nat = [];
  for (let g = 0; g <= n; g++) {
    const top = g === 0 ? 23 + TAG + 1.5 : R[g - 1].y + reach[g - 1].dn + 1.2 + TAG + 1.5;
    const bot = g === n ? L.H - 10 - TAG - 1.5 : R[g].y - reach[g].up - TAG - 1.5;
    nat.push([top, bot]);
    extra.push(Math.max(0, sum(bandLanes[g]) - (bot - top)));
  }
  const shift = [];
  extra.reduce((a, v, g) => (g < n ? (shift[g] = a + v) : 0, a + v), 0);
  const total = extra.reduce((a, v) => a + v, 0);
  const Hd = L.H + total;
  const map = (x, y, row) => [x + dx, y + (row < 0 ? 0 : row >= n ? total : shift[row])];
  const bandOff = bandLanes.map(offs);
  const laneY = (gi, k) => {
    const s0 = gi === 0 ? 0 : shift[gi - 1];
    const top = nat[gi][0] + s0,
      bot = nat[gi][1] + s0 + extra[gi];
    return (top + bot) / 2 - sum(bandLanes[gi]) / 2 + bandOff[gi][k];
  };
  const chOff = { l: offs(chanLanes.l), r: offs(chanLanes.r) };
  const chanX = (side, k) => (side === 'l' ? 10 + chOff.l[k] : Wd - 10 - chOff.r[k]);
  // the polylines
  const wires = [];
  runs.forEach((run, i) => {
    if (!run) return;
    const { A, B } = run;
    // an end outside the box stands in its lane of the side channel
    if (run.ch) for (const E of [A, B]) if (E.io) ioAt(E, chanX(run.side, run.ch.lane) - dx);
    const pa = A.stub.map(p => map(...p)),
      pb = B.stub.map(p => map(...p));
    const ca = pa[pa.length - 1][0],
      cb = pb[pb.length - 1][0];
    const pts = [...pa];
    if (run.ch) {
      const xs = chanX(run.side, run.ch.lane);
      if (run.s1) {
        const ya = laneY(A.gi, run.s1.lane);
        pts.push([ca, ya], [xs, ya]);
      }
      if (run.s2) {
        const yb = laneY(B.gi, run.s2.lane);
        pts.push([xs, yb], [cb, yb]);
      }
    } else if (run.s1) {
      const ya = laneY(A.gi, run.s1.lane);
      pts.push([ca, ya], [cb, ya]);
    }
    pts.push(...pb.reverse());
    const clean = [];
    for (const p of pts) {
      const q = clean[clean.length - 1];
      if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) continue;
      const r = clean[clean.length - 2];
      // drop the middle of three points on one line
      if (q && r && Math.abs((q[0] - r[0]) * (p[1] - q[1]) - (q[1] - r[1]) * (p[0] - q[0])) < 1e-6) clean.pop();
      clean.push(p);
    }
    const tags = [A, B].map(E => {
      const [x, y] = map(E.tag[0], E.tag[1], E.tag[2]);
      return { x, y, ux: E.tag[3], uy: E.tag[4], io: E.io || '' };
    });
    wires.push({ w: W[i], i, pts: clean, ...info[i], tags, a: A.key || A.io, b: B.key || B.io });
  });
  // the sleeves that stand side by side (wires sharing a clamp, neighbour terminals, the lines out) get narrower, never overlap
  const all = [];
  for (const q of wires)
    for (const t of q.tags) {
      t.w = pfTagW(q.sw);
      t.len = q.cells.length * PF_CELL;
      all.push(t);
    }
  const span = t => {
    const a0 = t.ux ? t.x : t.y,
      a1 = a0 + (t.ux || t.uy) * t.len;
    return [Math.min(a0, a1), Math.max(a0, a1)];
  };
  for (const t of all)
    for (const o of all) {
      if (o === t || !!t.ux !== !!o.ux) continue;
      const [a0, a1] = span(t),
        [b0, b1] = span(o);
      if (a1 <= b0 || b1 <= a0) continue;
      const d = t.ux ? Math.abs(t.y - o.y) : Math.abs(t.x - o.x);
      if (d < (t.w + o.w) / 2) t.w = o.w = Math.max(1.6, Math.min(t.w, o.w, d - 0.3));
    }
  const inW = ends.flatMap(([A, B]) => [A, B].filter(E => E && E.io === 'in').map(E => E.x));
  return {
    dx,
    Wd,
    Hd,
    rowY: R.map((Rw, r) => Rw.y + shift[r]),
    top,
    P,
    tag: TAG,
    map,
    wires,
    bands: bandLanes.map(l => l.length),
    laneH: bandLanes,
    chans: { l: chanLanes.l.length, r: chanLanes.r.length },
    input: inW.length ? { x1: Math.min(...inW) + dx - 5, x2: Math.max(...inW) + dx + 5, y1: 11, y2: 22 } : null
  };
}
/**
 * The path of a polyline with rounded bends (radius r, never more than half of a segment), SVG `d`.
 * @param {number[][]} P points [[x, y], …]
 * @param {number} r radius of the bends, mm
 * @returns {string}
 */
function pfPathD(P, r) {
  const f = v => +v.toFixed(2);
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 1; i + 1 < P.length; i++) {
    const a = P[i - 1],
      b = P[i],
      c = P[i + 1];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]),
      l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const k = Math.min(r, i === 1 ? l1 : l1 / 2, i + 2 === P.length ? l2 : l2 / 2);
    if (k < 0.05 || !l1 || !l2) {
      d += ` L${f(b[0])} ${f(b[1])}`;
      continue;
    }
    const p1 = [b[0] + ((a[0] - b[0]) / l1) * k, b[1] + ((a[1] - b[1]) / l1) * k],
      p2 = [b[0] + ((c[0] - b[0]) / l2) * k, b[1] + ((c[1] - b[1]) / l2) * k];
    d += ` L${f(p1[0])} ${f(p1[1])} Q${f(b[0])} ${f(b[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  const z = P[P.length - 1];
  return d + ` L${f(z[0])} ${f(z[1])}`;
}
/** The width of a marker sleeve across the wire, mm. */
const pfTagW = sw => Math.max(4.2, sw + 2.2);
/** A marker sleeve: the cells along the wire from the anchor (x, y) in the direction (ux, uy), read top-down / left-right. */
function pfTagSvg(t, cells, sw) {
  const across = t.w || pfTagW(sw);
  const list = cells;
  const nC = list.length;
  // the cell j is the j-th from the top / left
  const x0 = t.ux < 0 ? t.x - nC * PF_CELL : t.x,
    y0 = t.uy < 0 ? t.y - nC * PF_CELL : t.y;
  let s = '';
  list.forEach((c, j) => {
    const horiz = t.ux !== 0;
    const cx = horiz ? x0 + (j + 0.5) * PF_CELL : t.x,
      cy = horiz ? t.y : y0 + (j + 0.5) * PF_CELL;
    const w = horiz ? PF_CELL - 0.2 : across,
      h = horiz ? across : PF_CELL - 0.2;
    const fill = c.d ? PF_DIGIT[+c.t] : '#ffe066';
    const dark = c.d && [0, 1, 2, 5, 6, 7].includes(+c.t);
    const fs = Math.min(c.t.length > 1 ? 2.4 : 3, across * (c.t.length > 1 ? 0.55 : 0.72));
    s +=
      `<rect x="${Number(+(cx - w / 2).toFixed(2))}" y="${Number(+(cy - h / 2).toFixed(2))}" width="${Number(+w.toFixed(2))}" height="${Number(+h.toFixed(2))}" rx="0.5" fill="${safeCol(fill)}" stroke="#3a3a3a" stroke-width="0.25"/>` +
      `<text x="${Number(+cx.toFixed(2))}" y="${Number(+(cy + fs * 0.36).toFixed(2))}" font-size="${Number(fs)}" font-weight="700" text-anchor="middle" fill="${dark ? '#fff' : '#111'}">${esc(c.t)}</text>`;
  });
  return '<g class="pftag">' + s + '</g>';
}
/**
 * The wires of the front drawing (SVG fragment, coordinates of the drawing): a dark casing, the colour (PE — with green dashes), the
 * marker sleeves at both ends. Wires drawn by hand carry `data-wi` (pick), the selected one has a halo.
 * @param {object} plan `pfPlan`
 * @param {number|null} sel the index of the selected wire drawn by hand
 * @returns {string}
 */
export function pfWiresSvg(plan, sel) {
  let s = '',
    tags = '';
  for (const q of plan.wires) {
    const d = pfPathD(q.pts, 2.6);
    const man = q.w.man != null;
    s += `<g class="pfwire" data-c="${esc(q.w.c)}" data-ph="${Number(q.ph)}"${man ? '' : ' pointer-events="none"'}>`;
    if (man && sel === q.w.man)
      s += `<path d="${esc(d)}" fill="none" stroke="#3b78e7" stroke-width="${Number(q.sw + 3)}" opacity="0.35" stroke-linejoin="round"/>`;
    s += `<path d="${esc(d)}" fill="none" stroke="#2b2b2b" stroke-width="${Number(+(q.sw + 0.7).toFixed(2))}" stroke-linejoin="round" stroke-linecap="round" opacity="0.6"/>`;
    s += `<path d="${esc(d)}" fill="none" stroke="${safeCol(q.col)}" stroke-width="${Number(q.sw)}" stroke-linejoin="round" stroke-linecap="round"${man ? ` data-wi="${Number(+q.w.man)}" style="cursor:pointer"` : ''}/>`;
    if (q.dash)
      s += `<path d="${esc(d)}" fill="none" stroke="${safeCol(q.dash)}" stroke-width="${Number(+(q.sw * 0.9).toFixed(2))}" stroke-dasharray="3 3" pointer-events="none"/>`;
    s += '</g>';
    for (const t of q.tags) tags += pfTagSvg(t, q.cells, q.sw);
  }
  return s + '<g pointer-events="none">' + tags + '</g>';
}
