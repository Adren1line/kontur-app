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
import { esc } from '../uikit/index.js';
import { modPoles } from './din-modules.js';
import { MODL, panelLayout } from './panel.js';

const PWCOL = { L: '#7a4a24', N: '#2b62c4', PE: '#b4c430', X: '#1e1f22' };
export const PWNAME = {
  L: 'L — фаза (коричневый)',
  N: 'N — ноль (синий)',
  PE: 'PE — земля (жёлто-зелёный)',
  X: 'прочее (чёрный)'
};
const PW_MODW = 17.5;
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
        let k = 0;
        for (let x = X + 5; x < X + w - 2; x += 7)
          T.set(`${m.id}|${k++}|bus`, { x, y: R.y, g: k % 2 ? -1 : 1, row: ri, bus: m.k, m });
        continue;
      }
      if (m.k === 'blank') continue;
      const poles = modPoles(m.k, it.w),
        pw = w / poles;
      for (let p = 0; p < poles; p++) {
        T.set(`${m.id}|${p}|t`, { x: X + pw * (p + 0.5), y: R.y - 37, g: -1, row: ri, m });
        T.set(`${m.id}|${p}|b`, { x: X + pw * (p + 0.5), y: R.y + 37, g: 1, row: ri, m });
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
  const poles = m => modPoles(m.k, (MODL[m.k] || { w: 1 }).w);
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
      return { p: [t.x, t.y], gi };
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
  const pts = [A.p, [A.p[0], ya]];
  if (A.gi !== B.gi) pts.push([xs, ya], [xs, yb]);
  pts.push([B.p[0], yb], B.p);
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
/** The wires in 3D (in the coordinates of panelMeshes). */
export function wires3D(mb, L, z0, yM, yB) {
  const W = L.W,
    H = L.H;
  const yT = yM + 19,
    yD = yB - 22;
  const T = panelTerms(L);
  panelWires(L).forEach((w, i) => {
    const P = wireRoute2D(L, w, i);
    if (!P) return;
    const c = PWCOL[w.c] || PWCOL.X;
    const end = e => (typeof e === 'string' ? T.get(e) : null);
    const ta = end(w.a),
      tb = end(w.b);
    const dl = ((i % 7) - 3) * 2.2;
    const pts = P.map((p, k) => {
      const first = k === 0,
        last = k === P.length - 1;
      const t = first ? ta : last ? tb : null;
      let d = yD + dl;
      if (t) d = t.bus ? yM + 27 : yT;
      else if ((first && !ta) || (last && !tb)) d = (yM + yB) / 2;
      return [p[0] - W / 2, d, z0 + H - p[1]];
    });
    // the end at a terminal: straight into the hole for 8 mm before bending
    const fix = (k, t, k2) => {
      if (!t) return;
      const s = t.bus ? -1 : t.g;
      const q = pts[k];
      pts.splice(k2, 0, [q[0], q[1], q[2] - s * 10]);
    };
    fix(0, ta, 1);
    fix(pts.length - 1, tb, pts.length - 1);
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
}
