/**
 * blocks/electrical/panel-wiring
 *
 * Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D:
 * - terminals: the clamps of every pole of a module, top and bottom (the hole for the wire on the shoulder), the screws
 *   of the N and PE bus bars; the outgoing lines leave through the bottom of the enclosure, the input comes from the top;
 * - automatic wiring: input → the input device → the next devices of the input chain (a surge arrester in parallel) →
 *   the RCDs and the breakers (a run of breakers is fed once, the comb bus does the rest) → the outgoing lines: L from
 *   the breaker, N from the bus (or from the 2nd pole of a 2-pole device), PE from the PE bus;
 * - wires drawn by hand: from a terminal to a terminal, the colour of the core chosen (L, N, PE, other);
 * - routing: from the terminal into the gutter / cable duct next to the row, along it, across the side gutter to another
 *   row, into the terminal; parallel wires take lanes.
 * Colours: L — brown, N — blue, PE — yellow-green, other — black.
 */
import { S } from '../../core/document.js';
import { roundPath } from '../../core/mesh.js';
import { brkA, cableMm, groupOf } from '../routing/index.js';
import { esc } from '../uikit/index.js';
import { busPick, busReach, busScrews, dinTerminals, modPoles } from './din-modules.js';
import { modW, panelLayout } from './panel.js';
import { BUS_LAYER, BUS_PITCH, busLugKinds, busLugLayer, ferrule3D, lugKindOf, lugOf, ringLug3D } from './wire-lugs.js';

const PWCOL = { L: '#7a4a24', N: '#2b62c4', PE: '#b4c430', X: '#1e1f22' };
export const PWNAME = {
  L: 'L — фаза (коричневый)',
  N: 'N — ноль (синий)',
  PE: 'PE — земля (жёлто-зелёный)',
  X: 'прочее (чёрный)'
};
const PW_MODW = 17.5;
/** Sideways offsets (mm) of the three lanes of the wires that leave an upright bar; the wire of the rank r takes lane r mod 3 and the depth level ceil(r / 3). */
const BUS_LANES = [0, 5, -5];
/** Depth of the wire of an upright bar in front of the plane of its lug: level 0 on the plane, then 4.2 mm, then 3.8 mm more per level. */
const busLevelDepth = lv => (lv ? 4.2 + (lv - 1) * 3.8 : 0);
const HEAD = /^(main2|mcb4|meter|meter6|meter3|relay|vrel|uzoF)$/;
const PW_BRK = /^(mcb1|mcb1n|mcb2|mcb3|mcb4|rcbo)$/;

/** All terminals of the panel: key → {x, y (the hole / the screw), g (gutter side: −1 up, +1 down), row, kind}. */
function panelTerms(L = panelLayout()) {
  const T = new Map();
  L.rowsL.forEach((R, ri) => {
    for (const it of R.items) {
      const m = it.m,
        X = L.x0 + it.x * PW_MODW,
        w = it.w * PW_MODW;
      if (m.k === 'nbus' || m.k === 'pebus') {
        // the screws of the bar: of the library model chosen for the panel (the ports `screw`), else the old pitch
        const rec = busPick(m.k, S.x.panel.mods),
          sc = rec ? busScrews(rec, X - L.W / 2, 0, 0) : [],
          rc = busReach(rec);
        if (sc.length)
          sc.forEach((q, k) => {
            // the neighbours send their wires to opposite sides (even screws up, odd down); of the screws of one side the one nearest to
            // the end of an upright bar is the first (rank): the wires fan out sideways (lane) and in depth (level) beyond the bar
            const g = (k + 1) % 2 ? -1 : 1;
            const rank = g < 0 ? Math.floor(k / 2) : Math.floor((sc.length - 1 - k) / 2);
            T.set(`${m.id}|${k}|bus`, {
              x: q.x + L.W / 2,
              y: R.y - q.z,
              g,
              row: ri,
              bus: m.k,
              m,
              fy: q.y,
              dx: q.dx,
              sk: k,
              vb: rc
                ? {
                    endY: g < 0 ? R.y - rc.up - 8 : R.y + rc.down + 8,
                    lane: BUS_LANES[rank % 3],
                    level: Math.ceil(rank / 3)
                  }
                : null
            });
          });
        else {
          let k = 0;
          for (let x = X + 5; x < X + w - 2; x += BUS_PITCH)
            T.set(`${m.id}|${k++}|bus`, { x, y: R.y, g: k % 2 ? -1 : 1, row: ri, bus: m.k, m });
        }
        continue;
      }
      if (m.k === 'blank') continue;
      const poles = modPoles(m.k, it.w),
        pw = w / poles;
      // the wire windows of the loaded model (panel 3D, y from the front plane of the modules, z from the bottom of the panel)
      const win = dinTerminals(m.k, X - L.W / 2, w, L.H - R.y, 0);
      for (let p = 0; p < poles; p++) {
        const wp = win && win[p];
        T.set(`${m.id}|${p}|t`, { x: X + pw * (p + 0.5), y: R.y - 37, g: -1, row: ri, m, w3: wp && wp.t });
        T.set(`${m.id}|${p}|b`, { x: X + pw * (p + 0.5), y: R.y + 37, g: 1, row: ri, m, w3: wp && wp.b });
      }
    }
  });
  return T;
}
/** Automatic wiring: [{a, b, c}] — keys of terminals, or {exit|input: {x}} for the outgoing lines and the input. */
function autoWires(L = panelLayout()) {
  const P_ = S.x.panel,
    mods = P_.mods || [];
  const out = [];
  const T = panelTerms(L);
  const has = k => T.has(k);
  const W_ = (a, b, c) => {
    if ((typeof a !== 'string' || has(a)) && (typeof b !== 'string' || has(b))) out.push({ a, b, c, auto: true });
  };
  const busFree = { nbus: [], pebus: [] };
  for (const [k, t] of T) if (t.bus) busFree[t.bus].push(k);
  const bus = kind => busFree[kind].shift() || null;
  const poles = m => modPoles(m.k, modW(m));
  // the input chain
  const heads = [];
  for (const m of mods) {
    if (HEAD.test(m.k) || /^surge/.test(m.k)) heads.push(m);
    else if (heads.length) break;
  }
  const main = heads.find(m => !/^surge/.test(m.k)) || mods.find(m => PW_BRK.test(m.k));
  if (!main) return out;
  const inX = L.x0 + 20;
  W_({ input: { x: inX } }, `${main.id}|0|t`, 'L');
  if (poles(main) > 1) W_({ input: { x: inX + 6 } }, `${main.id}|${poles(main) - 1}|t`, 'N');
  const pe0 = bus('pebus');
  if (pe0) W_({ input: { x: inX + 12 } }, pe0, 'PE');
  let F = main;
  for (const m of heads) {
    if (m === main) continue;
    const n = Math.min(poles(F), poles(m));
    for (let p = 0; p < n; p++)
      W_(`${F.id}|${p === n - 1 && n > 1 ? poles(F) - 1 : p}|b`, `${m.id}|${p}|t`, p === n - 1 && n > 1 ? 'N' : 'L');
    if (!/^surge/.test(m.k)) F = m;
  }
  const fN = poles(F) > 1 ? `${F.id}|${poles(F) - 1}|b` : null;
  // RCDs from the feeder; their N to the N bus
  const rcds = mods.filter(m => /^uzo/.test(m.k) && m.k !== 'uzoF' && !heads.includes(m));
  for (const r of rcds) {
    W_(`${F.id}|0|b`, `${r.id}|0|t`, 'L');
    if (fN) W_(fN, `${r.id}|${poles(r) - 1}|t`, 'N');
    const nb = bus('nbus');
    if (nb) W_(`${r.id}|${poles(r) - 1}|b`, nb, 'N');
  }
  if (!rcds.length && fN) {
    const nb = bus('nbus');
    if (nb) W_(fN, nb, 'N');
  }
  // breakers: a run of neighbours with the same source is fed once (the comb bus feeds the rest)
  const srcOf = m => rcds.find(r => (r.g || []).some(g => (m.g || []).includes(g))) || F;
  let prev = null;
  const at = new Map();
  L.rowsL.forEach((R, ri) => R.items.forEach(it => at.set(it.m, { ri, x: it.x, w: it.w })));
  for (const m of mods) {
    if (!PW_BRK.test(m.k) || m === main || heads.includes(m)) continue;
    const S_ = srcOf(m);
    const p = at.get(m),
      q = prev && at.get(prev.m);
    const combed = prev && prev.src === S_ && q && p && q.ri === p.ri && q.x + q.w === p.x;
    if (!combed) W_(`${S_.id}|0|b`, `${m.id}|0|t`, 'L');
    if (poles(m) > 1 && m.k !== 'mcb2' && m.k !== 'mcb3')
      W_(`${S_.id}|${poles(S_) - 1}|b`, `${m.id}|${poles(m) - 1}|t`, 'N');
    prev = { m, src: S_ };
    // the outgoing line of the group
    if ((m.g || []).length) {
      const t = at.get(m);
      const ex = L.x0 + (t ? t.x * PW_MODW + 8 : 0);
      W_(`${m.id}|0|b`, { exit: { x: ex } }, 'L');
      if (poles(m) > 1) W_(`${m.id}|${poles(m) - 1}|b`, { exit: { x: ex + 4 } }, 'N');
      else {
        const nb = bus('nbus');
        if (nb) W_(nb, { exit: { x: ex + 4 } }, 'N');
      }
      const pb = bus('pebus');
      if (pb) W_(pb, { exit: { x: ex + 8 } }, 'PE');
    }
  }
  return out;
}
/** All wires: the automatic ones (unless switched off) and the ones drawn by hand. */
function panelWires(L = panelLayout()) {
  const P_ = S.x.panel;
  const man = (P_.wires || []).map((w, i) => ({ ...w, man: i }));
  return (P_.autoW === false ? [] : autoWires(L)).concat(man);
}
/** The gutters of the panel: above / between / below the rows (2D y) and the side gutter (2D x). */
function gutters(L) {
  const R = L.rowsL;
  const ys = [R[0].y - 64];
  for (let i = 0; i + 1 < R.length; i++) ys.push((R[i].y + R[i + 1].y) / 2);
  ys.push(R[R.length - 1].y + 64);
  return { ys, xs: Math.max(L.x0 - 26, 18) };
}
/** The route of a wire in 2D: [[x, y], …] (first and last — at the terminals / outside the box). */
function wireRoute2D(L, w, lane = 0) {
  const T = panelTerms(L),
    G = gutters(L);
  const end = e => {
    if (typeof e === 'string') {
      const t = T.get(e);
      if (!t) return null;
      // the gutter next to the terminal: above the row for a top clamp, below for a bottom one
      const gi = t.g < 0 ? t.row : t.row + 1;
      return { p: [t.x, t.y], gi, vb: t.vb || null, t };
    }
    if (e.exit) return { p: [e.exit.x, L.H + 12], gi: G.ys.length - 1, out: true };
    if (e.input) return { p: [e.input.x, -12], gi: 0, out: true };
    return null;
  };
  const A = end(w.a),
    B = end(w.b);
  if (!A || !B) return null;
  const off = ((lane % 9) - 4) * 2.6;
  const ya = G.ys[A.gi] + off,
    yb = G.ys[B.gi] + off,
    xs = G.xs + off;
  // an upright bar: the wire leaves along the bar, steps sideways into its lane at the end of the bar (the point carries the terminal: 3D depth)
  const lx = E => E.p[0] + (E.vb ? E.vb.lane : 0);
  const endAt = (E, yg) =>
    E.vb && (E.p[1] - yg) * (E.p[1] - E.vb.endY) > 0 && Math.abs(E.vb.endY - E.p[1]) < Math.abs(yg - E.p[1]) - 0.1
      ? [[lx(E), E.vb.endY, E.t]]
      : [];
  const pts = [A.p, ...endAt(A, ya), [lx(A), ya]];
  if (A.gi !== B.gi) pts.push([xs, ya], [xs, yb]);
  pts.push([lx(B), yb], ...endAt(B, yb).reverse(), B.p);
  return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.1);
}
/** The wires in the assembly drawing (SVG fragment). */
export function wiresSvg(L, sel) {
  let s = '';
  panelWires(L).forEach((w, i) => {
    const P = wireRoute2D(L, w, i);
    if (!P) return;
    const d = 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
    const c = PWCOL[w.c] || PWCOL.X;
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w.man != null ? 2.2 : 1.5}" stroke-linejoin="round" stroke-linecap="round" opacity="${w.man != null ? 1 : 0.8}" ${w.man != null ? `data-wi="${esc(w.man)}" style="cursor:pointer"` : ''}/>`;
    if (w.man != null && sel === w.man)
      s += `<path d="${d}" fill="none" stroke="#3b78e7" stroke-width="4" opacity="0.35"/>`;
  });
  return s;
}
/** Hit circles over the terminals for drawing wires by hand. */
export function termsSvg(L, pick) {
  let s = '';
  for (const [k, t] of panelTerms(L))
    s += `<circle class="pnterm${pick === k ? ' on' : ''}" data-term="${k}" cx="${t.x}" cy="${t.y}" r="4.2"/>`;
  return s;
}
/** Smallest section (mm²) of the table of the permissible current of the programme (checks of the panel) for the current A; the largest of the table above it. */
const PW_IDOP = [
  [1.5, 17],
  [2.5, 25],
  [4, 35],
  [6, 42],
  [10, 60]
];
/** Section of the wire at a module, mm²: the cable of its groups, else by the rating (PW_IDOP); 0 — unknown (a bus bar, a terminal block). */
function modSection(m) {
  const g = (m.g || []).map(n => cableMm(groupOf(n).cable) || 0).filter(Boolean);
  if (g.length) return Math.max(...g);
  const A = brkA(String(m.r || ''));
  if (!A) return 0;
  return (PW_IDOP.find(r => r[1] >= A) || PW_IDOP[PW_IDOP.length - 1])[0];
}
/** Section of a wire, mm²: the larger of the two ends; 2.5 (assumption) when neither end tells. */
function wireSection(w, T) {
  const ends = [w.a, w.b].map(e => (typeof e === 'string' && T.get(e) && !T.get(e).bus ? modSection(T.get(e).m) : 0));
  return Math.max(...ends) || 2.5;
}
/** The depth of the wire in a window of a module without a model, mm (assumption: the sleeve of a ferrule goes in fully). */
const GEN_DEPTH = 8;
/**
 * The ends of the wires at the terminals in 3D (coordinates of panelMeshes less z0 and yM: z from the bottom of the panel, y from
 * the front plane of the modules): key → { x, y, z (the face of the clamp / the screw), out (±1: where the wire goes out), w3 (true:
 * the window of the model) }. The wire enters the window along its axis; before the model is loaded — the old points of the drawing.
 */
function termEnds3D(L = panelLayout()) {
  const out = new Map();
  for (const [k, t] of panelTerms(L)) {
    if (t.bus) out.set(k, { x: t.x - L.W / 2, y: 27 - 8, z: L.H - t.y, out: 1, bus: true, fy: t.fy, k });
    else if (t.w3)
      out.set(k, {
        x: t.w3.x,
        y: t.w3.y,
        z: t.w3.z,
        out: -t.w3.dz,
        w3: true,
        depth: t.w3.depth,
        sx: t.w3.sx,
        sy: t.w3.sy,
        k
      });
    else out.set(k, { x: t.x - L.W / 2, y: 19, z: L.H - t.y, out: -t.g, depth: GEN_DEPTH, k });
  }
  return out;
}
/**
 * The screw lugs of the bus bars: key of the screw → { kind: 'ring'|'fork', k (the number of the screw along the bar), row }. The
 * section of the lug is the largest of the wires on the screw; the kind is chosen along the bar (busLugKinds: a ring that overlaps
 * its neighbour by FORK_OVERLAP of the width or more becomes a fork).
 */
function busLugPlan(L, T, W) {
  const sec = new Map();
  for (const w of W) {
    const mm = wireSection(w, T);
    for (const e of [w.a, w.b])
      if (typeof e === 'string' && T.get(e) && T.get(e).bus) sec.set(e, Math.max(sec.get(e) || 0, mm));
  }
  const bars = new Map();
  for (const [key, mm] of sec) {
    const [id, k] = key.split('|');
    if (!bars.has(id)) bars.set(id, []);
    bars.get(id)[+k] = { key, row: lugOf('ring', mm).row, dx: T.get(key).dx };
  }
  const plan = new Map();
  for (const list of bars.values()) {
    const kinds = busLugKinds(
      Array.from(list, q => (q && q.row) || null),
      Array.from(list, q => (q && q.dx) || undefined)
    );
    list.forEach((q, k) => q && plan.set(q.key, { kind: kinds[k] || 'ring', k, row: q.row }));
  }
  return plan;
}
/** Lugs of the wire ends of the panel: [{ kind, mm2, row, key }] — a ferrule on a wire into a clamp, a ring lug on a bus screw. */
export function panelLugs(L = panelLayout()) {
  const T = panelTerms(L),
    W = panelWires(L),
    res = [],
    plan = busLugPlan(L, T, W);
  W.forEach(w => {
    const mm = wireSection(w, T);
    for (const e of [w.a, w.b])
      if (typeof e === 'string' && T.get(e)) {
        const pk = plan.get(e);
        res.push({ ...lugOf(pk ? pk.kind : lugKindOf(T.get(e)), mm), key: e });
      }
  });
  return res;
}
/** The wires in 3D (in the coordinates of panelMeshes), with the lugs on their ends. */
export function wires3D(mb, L, z0, yM, yB) {
  const W = L.W,
    H = L.H;
  const yD = yB - 22;
  const T = panelTerms(L),
    E = termEnds3D(L);
  const used = new Map();
  const lugs = [];
  const W_ = panelWires(L),
    plan = busLugPlan(L, T, W_);
  W_.forEach((w, i) => {
    const P = wireRoute2D(L, w, i);
    if (!P) return;
    const c = PWCOL[w.c] || PWCOL.X;
    const end = e => (typeof e === 'string' ? T.get(e) : null);
    const ta = end(w.a),
      tb = end(w.b);
    const mm = wireSection(w, T);
    const dl = ((i % 7) - 3) * 2.2;
    const pts = P.map((p, k) => {
      const first = k === 0,
        last = k === P.length - 1;
      const t = first ? ta : last ? tb : null;
      let d = yD + dl;
      // the point at the end of an upright bar (carries its terminal): in front of the plane of the lug, by the level of its lane
      if (p[2] && p[2].vb) d = yM + p[2].fy - 0.4 - busLugLayer(p[2].sk) - busLevelDepth(p[2].vb.level);
      else if (t) d = t.bus ? yM + (t.fy === undefined ? 22 : t.fy) + 5 : yM + 19;
      else if ((first && !ta) || (last && !tb)) d = (yM + yB) / 2;
      return [p[0] - W / 2, d, z0 + H - p[1]];
    });
    // the end at a terminal: the lug stands on the axis of the clamp / on the screw, the wire goes out of its collar and bends
    const fix = (k, t, key, k2) => {
      if (!t) return;
      const e = E.get(key);
      const pk = plan.get(key);
      const lug = lugOf(pk ? pk.kind : lugKindOf(t), mm);
      let q;
      if (t.bus) {
        // the ring lies on the bar (the plane of the front face of the bar yM + 22), the neighbour screws take the next layer
        const n = used.get(key) || 0;
        used.set(key, n + 1);
        const lay = busLugLayer(+key.split('|')[1] || 0) + n * BUS_LAYER;
        const c0 = [e.x, yM + (e.fy === undefined ? 22 : e.fy) - 0.4 - lay, z0 + e.z];
        const up = -t.g > 0 ? 1 : -1;
        if (lug.row) lugs.push({ f: false, c0, up, row: lug.row, fork: lug.kind === 'fork' });
        q = [c0[0], c0[1], c0[2] + up * (lug.row ? lug.row.L - lug.row.B / 2 : 12)];
        pts[k] = q;
        pts.splice(k2, 0, [q[0], q[1], q[2] + up * 10]);
        return;
      }
      const up = e.out;
      const row = lug.row;
      const tip = [e.x, yM + e.y, z0 + e.z - up * row.l2];
      lugs.push({ f: true, tip, up, row });
      const q2 = [tip[0], tip[1], tip[2] + up * row.l1];
      pts[k] = q2;
      pts.splice(k2, 0, [q2[0], q2[1], q2[2] + up * 10]);
    };
    fix(0, ta, w.a, 1);
    fix(pts.length - 1, tb, w.b, pts.length - 1);
    // the neighbour of an end runs straight from the lug (the same x), not slanting
    const R = roundPath(pts, 7).pts;
    mb.tag(`Провод ${w.c || ''}${w.man != null ? ' (свой)' : ''}`);
    mb.sweep(R, 1.7, c, 8);
    // the outgoing / incoming cable sheath through the gland
    if ((!ta || !tb) && w.c === 'L') {
      // the sheath of the cable through the gland (one per line, round its cores)
      const q = !ta ? pts[0] : pts[pts.length - 1];
      const up = q[2] > z0 + H / 2 ? 1 : -1;
      mb.tag('Кабель (оболочка)');
      mb.sweep(
        [
          [q[0] + 4, q[1], q[2] - up * 4],
          [q[0] + 4, q[1], q[2] + up * 60]
        ],
        5,
        '#4a5058',
        12
      );
    }
  });
  // the lugs: small parts, near the camera only
  mb.lod('n');
  for (const l of lugs) {
    if (l.f) ferrule3D(mb, l.tip, l.up, l.row);
    else ringLug3D(mb, l.c0, l.up, l.row, l.fork);
  }
  mb.lod('');
}
