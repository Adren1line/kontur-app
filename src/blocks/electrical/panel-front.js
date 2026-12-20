/**
 * blocks/electrical/panel-front
 *
 * The front drawing of the panel (the «Сборка» tab of the panel and the inserted drawing «Щит» of a sheet), drawn like a wiring
 * diagram of a fitter (the sample of the owner 2026-12-20): thick coloured wires with rounded bends, laid in bundles along the
 * gutters above / between / below the rows and along the side channels; parallel wires keep their own lanes and never lie on each
 * other, a wire crosses another only at a right angle; at both ends of a wire — the same coloured marker sleeve at the clamp
 * («4», «N4», «PE4», «L1», «MC1»).
 * - the wires and their ends are those of the panel (`panelWires`, `routeCtx`: the terminals, the loops of the upright bars), only the
 *   drawing lays them out: the 3D routes (`wireRoute2D`, `wirePaths3D`) and the clash check are not touched;
 * - colours by the phase (one table with the 3D, `PANEL_CORE`): L1 yellow, L2 black, L3 red, N blue, PE yellow with green dashes, the other
 *   (control) wires brown; the phase of a wire L — of its group or the pole of a three-phase device (`panelWires`, TASK-ph1); the width of
 *   the line by the section of the wire (`wireSection` → `wireDia`);
 * - the lanes: in a gutter the wires that come from the row above take the upper lanes, then the ones that come from above and go to
 *   a side channel, the ones that join the two rows, the ones from below to a channel, the ones from below (so the drops of the wires
 *   meet the lanes of others only across); inside a class the shorter run is nearer to its row (nested, fewer crossings); in a side
 *   channel the longer run is outer. Lanes that do not fit into the real gap widen the drawing (the gaps between the rows and the side
 *   channels grow; the widths of the devices stay at scale) — `pfPlan` returns the mapping of the panel millimetres to the drawing.
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { S } from '../../core/document.js';
import { esc } from '../uikit/index.js';
import { busPick, busReach } from './din-modules.js';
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
/** Room for a feed-in terminal on a comb, mm of the drawing. */
const PF_FEED = 10;
/**
 * The room above the axis of every row of the drawing for the modules and what stands on them: 45 (half a module) + the comb strip
 * (`PF_COMB`), + the strip of the comb N when a run of the row has it, + a feed-in terminal when the row has one.
 * @param {object} L panelLayout()
 * @returns {number[]} mm per row
 */
function pfTop(L) {
  const runs = panelCombRuns(L),
    fi = feedInPoints(L);
  return L.rowsL.map((_, ri) => {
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
const PF_CLS = { aa: 0, as: 1, sa: 1, ab: 2, ba: 2, bs: 3, sb: 3, bb: 4 };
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
    T = ctx.T,
    loops = ctx.loops;
  const R = L.rowsL,
    n = R.length;
  // the room above the modules of a row: the comb strip, the strip of the comb N and the feed-in terminals (TASK-ph1, `pfTop`)
  const top = pfTop(L);
  // how far a row reaches up / down from its axis: the modules, the comb strip, the upright bars
  const reach = R.map((Rw, ri) => {
    let up = top[ri],
      dn = 45;
    for (const it of Rw.items)
      if (/bus$/.test(it.m.k)) {
        const rc = busReach(busPick(it.m.k, S.x.panel.mods));
        if (rc) {
          up = Math.max(up, rc.up + 1);
          dn = Math.max(dn, rc.down + 1);
        }
      }
    return { up, dn };
  });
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
  // the wires of the upright bars without loops: a column of their own across the place of the bar (the up ones left of the middle,
  // the top screw innermost; the down ones right, the bottom screw innermost)
  const legacyCol = new Map();
  {
    const bars = new Map();
    for (const w of W)
      for (const e of [w.a, w.b]) {
        const t = typeof e === 'string' ? T.get(e) : null;
        if (!t || !t.vb || loops.has(e)) continue;
        const B = bars.get(t.vb.bar) || bars.set(t.vb.bar, { up: [], dn: [], t }).get(t.vb.bar);
        (t.g < 0 ? B.up : B.dn).push(e);
      }
    for (const B of bars.values()) {
      const rec = busPick(B.t.bus, S.x.panel.mods);
      const bh = rec ? rec.meta.bh : 12;
      const up = [...new Set(B.up)].sort((p, q) => T.get(p).sk - T.get(q).sk),
        dn = [...new Set(B.dn)].sort((p, q) => T.get(q).sk - T.get(p).sk);
      const xc = B.t.x,
        side = B.t.vb.side;
      if (side) {
        // a free side: the columns stand beside the bar at the full pitch; the sleeve lies on the stub from the screw (the screws are
        // farther apart than a sleeve is wide), the column starts beyond it; the up wires sit on the top screws, the down ones on the
        // bottom screws (`nestBusScrews`), so the two groups do not meet in height and share the lanes
        const x0 = bh / 2 + 2 + TAG;
        up.forEach((e, i) => legacyCol.set(e, xc + side * (x0 + P * (i + 0.5))));
        dn.forEach((e, i) => legacyCol.set(e, xc + side * (x0 + P * (i + 0.5))));
      } else {
        // between neighbours: the columns across the place of the bar, from the middle outwards, left and right in turn; the up and the
        // down group share the lanes (they do not meet in height). More wires than lanes (the place is 17.5 mm) squeeze the pitch: such a
        // bar is better put at an end of a row (a free side), see MISSING-pv1.md
        const wd = Math.max(bh, 17.5) - 1.2;
        const pit = Math.min(P, wd / Math.max(up.length, dn.length, 1));
        const off = i => (i % 2 ? 1 : -1) * pit * (Math.floor(i / 2) + 0.5);
        up.forEach((e, i) => legacyCol.set(e, xc + off(i)));
        dn.forEach((e, i) => legacyCol.set(e, xc + off(i)));
      }
    }
  }
  // the wires that share a clamp stand side by side
  const share = new Map();
  W.forEach(w => [w.a, w.b].forEach(e => typeof e === 'string' && share.set(e, (share.get(e) || 0) + 1)));
  const shareUsed = new Map();
  // the lines out of the box (and the input) of different rows may start at one x: on the drawing each gets a column of its own
  const ioX = new Map();
  {
    const used = [];
    for (const w of W)
      for (const e of [w.a, w.b]) {
        const o = e && typeof e === 'object' ? e.exit || e.input : null;
        if (!o || ioX.has(o)) continue;
        let x = o.x;
        while (used.some(u => u.k === !!e.exit && Math.abs(u.x - x) < P - 1e-6)) x += P;
        used.push({ x, k: !!e.exit });
        ioX.set(o, x);
      }
  }
  // the ends: the band (gutter) they reach, from above ('a') or from below ('b'), the column x, the points from the terminal (panel mm, row)
  const end = (e, sw) => {
    if (typeof e !== 'string') {
      const xo = ioX.get(e.input || e.exit);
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
    const lp = loops.get(e);
    if (lp) {
      const rec = busPick(t.bus, S.x.panel.mods);
      const bh = rec ? rec.meta.bh : 12;
      return {
        gi: lp.gi,
        att: lp.dir < 0 ? 'b' : 'a',
        x: lp.xl,
        stub: [
          [t.x, t.y, row],
          [lp.xl, t.y, row]
        ],
        tag: [t.x + lp.side * (bh / 2 + 1), t.y, row, lp.side, 0],
        key: e
      };
    }
    const up = t.g < 0;
    if (t.vb) {
      const xc = legacyCol.has(e) ? legacyCol.get(e) : t.x;
      if (t.vb.side) {
        const rec = busPick(t.bus, S.x.panel.mods);
        const bh = rec ? rec.meta.bh : 12;
        return {
          gi: up ? row : row + 1,
          att: up ? 'b' : 'a',
          x: xc,
          stub: [
            [t.x, t.y, row],
            [xc, t.y, row]
          ],
          tag: [t.x + t.vb.side * (bh / 2 + 1), t.y, row, t.vb.side, 0],
          key: e
        };
      }
      return {
        gi: up ? row : row + 1,
        att: up ? 'b' : 'a',
        x: xc,
        stub: [
          [t.x, t.y, row],
          [xc, t.y, row]
        ],
        tag: [xc, up ? Ry - reach[row].up + top[row] - 45 - 1 : Ry + reach[row].dn + 1, row, 0, up ? -1 : 1],
        key: e
      };
    }
    // a clamp of a module (or a screw of a bar along the row): wires that share it stand side by side
    const ns = share.get(e) || 1,
      k = shareUsed.get(e) || 0;
    shareUsed.set(e, k + 1);
    const x = t.x + (ns > 1 ? (k - (ns - 1) / 2) * P : 0);
    const edge = t.bus ? 10 : up ? top[row] : 46.2;
    return {
      gi: up ? row : row + 1,
      att: up ? 'b' : 'a',
      x,
      stub: [[x, t.y, row]],
      tag: [x, up ? Ry - edge : Ry + edge, row, 0, up ? -1 : 1],
      key: e
    };
  };
  const ends = W.map((w, i) => [end(w.a, info[i].sw), end(w.b, info[i].sw)]);
  // the inner edges of the side channels: beside the rows, and beside the columns of the bars that stand out of a row (loops, free sides)
  let xL = L.x0 - 9,
    xR = L.x0 + L.per * 17.5 + 9;
  for (const [A, B] of ends)
    for (const E of [A, B])
      if (E && !E.io)
        for (const p of [...E.stub, [E.x]]) {
          if (p[0] < L.x0 - 1) xL = Math.min(xL, p[0] - P);
          if (p[0] > L.x0 + L.per * 17.5 + 1) xR = Math.max(xR, p[0] + P);
        }
  // the free places of every row (no device, no end stop, no column of a bar): a wire from one gutter to another crosses the rows
  // between them there, the side channel is taken only when the rows have no common free place
  const xa0 = L.x0 + 2,
    xb0 = L.x0 + L.per * 17.5 - 2;
  const busCols = [];
  for (const [A, B] of ends) for (const E of [A, B]) if (E && E.key && E.stub.length > 1) busCols.push(E.x);
  const freeRow = R.map(Rw => {
    const occ = Rw.items.map(it => [L.x0 + it.x * 17.5 - 8, L.x0 + (it.x + it.w) * 17.5 + 8]);
    for (const x of busCols) occ.push([x - P, x + P]);
    occ.sort((p, q) => p[0] - q[0]);
    const fr = [];
    let x = xa0;
    for (const [o0, o1] of occ) {
      if (o0 > x) fr.push([x, Math.min(o0, xb0)]);
      x = Math.max(x, o1);
    }
    if (x < xb0) fr.push([x, xb0]);
    return fr.filter(f => f[1] - f[0] > 0.5);
  });
  const freeAcross = (g1, g2) => {
    let fr = [[xa0, xb0]];
    for (let r = g1; r < g2; r++) {
      const nx = [];
      for (const f of fr)
        for (const q of freeRow[r]) {
          const lo = Math.max(f[0], q[0]),
            hi = Math.min(f[1], q[1]);
          if (hi - lo > 0.5) nx.push([lo, hi]);
        }
      fr = nx;
    }
    return fr;
  };
  // the vertical pieces already placed across the rows (and the columns of the wires in and out): no two at one x
  const verts = [];
  ends.forEach(([A, B], i) => {
    for (const E of [A, B]) if (E && E.io) verts.push({ x: E.x, g1: E.gi, g2: E.gi, sw: info[i].sw, i });
  });
  const vClash = (x, g1, g2, sw, i) =>
    verts.some(o => o.i !== i && g1 <= o.g2 && o.g1 <= g2 && Math.abs(o.x - x) < (o.sw + sw) / 2 + 0.5);
  // the runs of every wire in the gutters, across the rows and in the side channels
  const runs = [];
  const bandSegs = Array.from({ length: n + 1 }, () => []);
  const chanSegs = { l: [], r: [] };
  const seg = (gi, x1, x2, cls, i, sw) => {
    if (Math.abs(x1 - x2) < 0.01) return null;
    const q = { gi, x1: Math.min(x1, x2), x2: Math.max(x1, x2), cls, i, sw };
    bandSegs[gi].push(q);
    return q;
  };
  // the shorter runs first: they keep the straight ways
  const order = ends
    .map((e, i) => i)
    .sort((p, q) => {
      const d = e => (e[0] && e[1] ? Math.abs(e[0].gi - e[1].gi) * 1000 + Math.abs(e[0].x - e[1].x) : 0);
      return d(ends[p]) - d(ends[q]);
    });
  const runOf = [];
  for (const i of order) {
    const [A, B] = ends[i];
    const sw = info[i].sw;
    if (!A || !B) continue;
    const run = { A, B, i };
    runOf[i] = run;
    if (A.gi === B.gi) {
      run.s1 = seg(A.gi, A.x, B.x, PF_CLS[A.att + B.att], i, sw);
      continue;
    }
    const g1 = Math.min(A.gi, B.gi),
      g2 = Math.max(A.gi, B.gi);
    // across the rows: the nearest free x to the run between the two ends, the end out of the box keeps its own column
    const lo = Math.min(A.x, B.x),
      hi = Math.max(A.x, B.x);
    const cand = [];
    for (const f of freeAcross(g1, g2)) {
      const pref = [
        B.io ? B.x : null,
        A.io ? A.x : null,
        B.x,
        A.x,
        Math.max(f[0], Math.min(f[1], lo)),
        Math.max(f[0], Math.min(f[1], hi))
      ];
      for (const x0 of pref) {
        if (x0 == null || x0 < f[0] - 1e-6 || x0 > f[1] + 1e-6) continue;
        for (let k = 0; k < 40; k++)
          for (const sg of [1, -1]) {
            const x = x0 + sg * k * (sw + 0.5);
            if (x >= f[0] - 1e-6 && x <= f[1] + 1e-6) cand.push(x);
          }
      }
    }
    const cost = x => Math.abs(A.x - x) + Math.abs(B.x - x);
    let best = null;
    for (const x of cand) if (!vClash(x, g1, g2, sw, i) && (best == null || cost(x) < cost(best) - 1e-6)) best = x;
    const side = Math.abs(A.x - xL) + Math.abs(B.x - xL) <= Math.abs(A.x - xR) + Math.abs(B.x - xR) ? 'l' : 'r';
    const xe = side === 'l' ? xL : xR;
    if (best != null && cost(best) <= cost(xe) + 1e-6) {
      run.th = best;
      verts.push({ x: best, g1, g2, sw, i });
      const down = B.gi > A.gi;
      run.s1 = seg(A.gi, A.x, best, PF_CLS[A.att + (down ? 'b' : 'a')], i, sw);
      run.s2 = seg(B.gi, B.x, best, PF_CLS[B.att + (down ? 'a' : 'b')], i, sw);
      continue;
    }
    run.side = side;
    run.s1 = seg(A.gi, A.x, xe, PF_CLS[A.att + 's'], i, sw);
    run.s2 = seg(B.gi, B.x, xe, PF_CLS[B.att + 's'], i, sw);
    run.ch = { g1, g2, i, sw };
    chanSegs[side].push(run.ch);
  }
  W.forEach((w, i) => runs.push(runOf[i] || null));
  // lanes of the gutters: by class (top → bottom), inside a class nested, first fit; a lane is as thick as its thickest wire
  const bandLanes = bandSegs.map(list => {
    list.sort((p, q) => {
      if (p.cls !== q.cls) return p.cls - q.cls;
      const sp = p.x2 - p.x1,
        sq = q.x2 - q.x1;
      if (p.cls < 2) return sp - sq || p.x1 - q.x1;
      if (p.cls > 2) return sq - sp || p.x1 - q.x1;
      return p.x1 - q.x1;
    });
    const lanes = [];
    let c0 = 0,
      cls = -1;
    for (const s of list) {
      if (s.cls !== cls) {
        cls = s.cls;
        c0 = lanes.length;
      }
      let k = c0;
      while (k < lanes.length && lanes[k].some(o => s.x1 < o.x2 + 2 && o.x1 < s.x2 + 2)) k++;
      if (k === lanes.length) lanes.push([]);
      lanes[k].push(s);
      s.lane = k;
    }
    return lanes.map(l => Math.max(...l.map(q => q.sw)) + PF_GAP);
  });
  // lanes of the side channels: the longer run outer (nearer to the wall)
  const chanLanes = {};
  for (const side of ['l', 'r']) {
    const list = chanSegs[side].sort((p, q) => q.g2 - q.g1 - (p.g2 - p.g1) || p.g1 - q.g1);
    const lanes = [];
    for (const s of list) {
      let k = 0;
      while (k < lanes.length && lanes[k].some(o => s.g1 <= o.g2 && o.g1 <= s.g2)) k++;
      if (k === lanes.length) lanes.push([]);
      lanes[k].push(s);
      s.lane = k;
    }
    chanLanes[side] = lanes.map(l => Math.max(...l.map(q => q.sw)) + PF_GAP);
  }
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
    const pa = A.stub.map(p => map(...p)),
      pb = B.stub.map(p => map(...p));
    const ca = pa[pa.length - 1][0],
      cb = pb[pb.length - 1][0];
    const pts = [...pa];
    if (run.ch) {
      const ya = laneY(A.gi, run.s1.lane),
        yb = laneY(B.gi, run.s2.lane);
      const xs = chanX(run.side, run.ch.lane);
      pts.push([ca, ya], [xs, ya], [xs, yb], [cb, yb]);
    } else if (run.th != null) {
      const xs = run.th + dx;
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
  // the sleeves that stand side by side (wires sharing a clamp, the columns of a bar, the lines out) get narrower, never overlap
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
  const inW = W.filter(w => w.a && w.a.input).map(w => ioX.get(w.a.input));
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
