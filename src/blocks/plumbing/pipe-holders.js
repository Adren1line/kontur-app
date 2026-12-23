/**
 * blocks/plumbing/pipe-holders
 *
 * Holders of water / heating pipes by the material (owner 2026-12-05), in place of the dark generic clips:
 * - PPR: the clip support of PP-R pipes — single (one pipe; three and more pipes side by side get singles, their bases lock by the tail
 *   into each other) and double (only a pair of equal pipes). Sizes: the table of the owner's picture «Размеры клипс-опор для PP-R труб»
 *   (PPR_CLIP; the picture is small, the values marked «?» in the knowledge base are read with doubt).
 * - PE-Xc (PEX): the comb holder — a strip of U sections with a screw hole in each, cut to the number of pipes (one pipe — one section).
 *   The drawings of the owner cover tubes Ø4–14 (TM, MPL: pitch = D + 8…8.5, width 19); Ø16 / 20 / 25 are taken by the same rule (PEX_HOLD).
 * The holders are the library models of plumbing/pclip (pipe-holder-models.js); the profiles below are drawn while a model is not loaded.
 * The places are those of the modular clips of a bundle (pipe-bundles.js) and of the single clamps of a level run (pipe-network.js).
 */
import { documentState } from '../../core/document.js';
import { pipeCross } from './crossings.js';
import { pipeModuleClips } from './pipe-bundles.js';
import { holderModelPut, holderModelsKey } from './pipe-holder-models.js';
import { pipeClampFix, pipeTeesOf } from './pipe-network.js';
import { pipeModules } from './pipes.js';

/** Clip supports of PP-R pipes, mm: single { L (width of the base), H (total height), a (base → axis) }, double { L, L1 (between the axes), H, a }. */
const PPR_CLIP = {
  single: {
    20: { L: 30, H: 29, a: 18 },
    25: { L: 35, H: 35.5, a: 21 },
    32: { L: 46, H: 43, a: 25 },
    40: { L: 56, H: 52, a: 30 },
    50: { L: 67, H: 60, a: 35 }
  },
  double: {
    20: { L: 69, L1: 40, H: 29, a: 18 },
    25: { L: 80, L1: 45, H: 35, a: 21 },
    32: { L: 94, L1: 52, H: 42, a: 26 }
  }
};
/** Comb holder of PEX pipes: the pitch of the sections for a pipe Ø d (D + 8.5, as MPL 12 / 14) and the width of the strip along the pipe. */
const PEX_HOLD = { gap: 8.5, A: 19, col: '#2a3fb5' };
const PPR_COL = '#e4e6e8',
  PPR_DARK = '#aab0b6';

/** The family of holders of the pipe: 'ppr', 'pex' or null (the generic clips as before). */
export function holderKind(e) {
  const m = (e && e.mat) || '';
  // every polyethylene pipe (PE-Xc, PE-RT, metal-plastic PE-Al-PE) sits in the same comb holder
  return /PPR/i.test(m) ? 'ppr' : /PE-?X|PE-?RT|PE-Al|PEX/i.test(m) ? 'pex' : null;
}
/** Sizes of the single PPR clip for Ø d (a diameter outside the table is sized by the same proportions). */
function pprSingle(d) {
  return PPR_CLIP.single[d] || { L: d + 12, H: d + 10, a: d / 2 + 9 };
}
/**
 * The distance between the axes of the pipe e and a pipe o next to it in a row of holders, or 0 (the generic pitch): two equal PPR pipes
 * that make a pair stand at the pitch of the double clip, other PPR neighbours at the widths of their single clips (the bases touch and
 * lock), PEX pipes at the pitch of the comb. row — how many pipes the row has already.
 */
export function holderPitch(e, o, row) {
  const k = holderKind(e);
  if (!k || holderKind(o) !== k) return 0;
  if (k === 'pex') return (e.d + o.d) / 2 + PEX_HOLD.gap;
  const dd = e.d === o.d && PPR_CLIP.double[e.d];
  if (dd && row <= 1) return dd.L1;
  return (pprSingle(e.d).L + pprSingle(o.d).L) / 2;
}
/** The least distance from a holder to a fitting of the pipe Ø d along the pipe (a turn, a tee, a joint, an end): 50 mm + half the diameter. */
const holdOff = d => 50 + d / 2;
const KOM = new WeakMap();
/**
 * The places of the pipe e where a holder must not stand (owner 2026-12-05: «держатели не должны задевать фурнитуру»): circles in the plan
 * [{ x, y, r }] round the turns and the ends (elbows, connections), the tees, the joints of the stock lengths, the crossovers over other pipes
 * (the pipe is in the air there) and the places where another pipe passes over this one.
 */
function holderKeepOut(e) {
  const m = KOM.get(e);
  if (m && m.v === documentState.docVer) return m.z;
  const z = [],
    off = holdOff(e.d);
  KOM.set(e, { v: documentState.docVer, z });
  for (const p of e.pts) z.push({ x: p.x, y: p.y, r: off });
  for (const t of pipeTeesOf(e)) z.push({ x: t.p.x, y: t.p.y, r: off });
  for (const c of pipeCross()) {
    if (c.bad) continue;
    if (c.by === e.id) z.push({ x: c.p.x, y: c.p.y, r: c.Lh / 2 + off });
    else if ((c.ots || []).includes(e.id)) z.push({ x: c.p.x, y: c.p.y, r: c.Lh / 2 + 30 });
  }
  for (const run of pipeModules(e).runs)
    for (const j of run.joints || []) z.push({ x: run.a3[0] + run.u3[0] * j, y: run.a3[1] + run.u3[1] * j, r: off });
  return z;
}
/** True when a holder of the pipe e may stand at the plan point (x, y): outside the keep-out places (holderKeepOut). */
export function holderClear(e, x, y) {
  for (const k of holderKeepOut(e)) if (Math.hypot(x - k.x, y - k.y) < k.r - 0.01) return false;
  return true;
}
/** Cross product a × b. */
const hcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/**
 * The holders of the pipe e: [{ t: 's' (PPR single) | 'd' (PPR double, owned by the first pipe of the pair) | 'x' (a PEX comb section),
 * p (the point of the axis; of a double — the middle between the two axes), U (along the pipe), N (across), W (from the axis to the base),
 * d, pitch (double), wL / wR (half-widths of a PEX section), first / last (ends of the strip), single (a clamp place, not a bundle) }].
 */
export function pipeHolders(e) {
  const kind = holderKind(e);
  if (!kind) return [];
  const out = [];
  for (const m of pipeModuleClips(e).mods) {
    const U = [m.u.x, m.u.y, 0],
      N = [m.n.x, m.n.y, 0],
      W = [0, 0, m.down ? -1 : 1];
    if (kind === 'pex') {
      const half = e.d / 2 + PEX_HOLD.gap / 2;
      out.push({
        t: 'x',
        p: m.p,
        U,
        N,
        W,
        d: e.d,
        wL: m.first ? half : m.wL,
        wR: m.last ? half : m.wR,
        first: m.first,
        last: m.last
      });
      continue;
    }
    const dd = PPR_CLIP.double[e.d],
      mate = m.nb === 2 && m.mate;
    if (mate && dd && holderKind(mate.e) === 'ppr' && mate.e.d === e.d && Math.abs(Math.abs(mate.off) - dd.L1) <= 8) {
      if (m.k === 0)
        out.push({
          t: 'd',
          p: [m.p[0] + (N[0] * mate.off) / 2, m.p[1] + (N[1] * mate.off) / 2, m.p[2]],
          U,
          N,
          W,
          d: e.d,
          pitch: Math.abs(mate.off)
        });
      continue;
    }
    out.push({ t: 's', p: m.p, U, N, W, d: e.d });
  }
  for (const c of pipeClampFix(e)) {
    if (c.kind !== 'plain' || Math.abs(c.u[2]) > 0.5) continue;
    const ul = Math.hypot(c.u[0], c.u[1]) || 1,
      U = [c.u[0] / ul, c.u[1] / ul, 0],
      W = [0, 0, c.p[2] < 1500 ? -1 : 1];
    const half = e.d / 2 + PEX_HOLD.gap / 2;
    out.push({
      t: kind === 'ppr' ? 's' : 'x',
      p: c.p,
      U,
      N: hcross(U, W),
      W,
      d: e.d,
      wL: half,
      wR: half,
      first: true,
      last: true,
      single: true
    });
  }
  return out;
}
/** True for a single clamp place of the pipe that a holder takes (a level run of a PPR / PEX pipe): the generic ring is not drawn there. */
export function holderTakesClamp(e, c) {
  return !!holderKind(e) && c.kind === 'plain' && Math.abs(c.u[2]) <= 0.5;
}
/** The key of the readiness of the holder models of the pipe (XT.pipe.k3; a loaded model rebuilds the pipe). */
export const holderKey = e => holderModelsKey(holderKind(e), e.d);
/** Specification rows of the holders of the pipe: [{ key, name, q }]. */
export function holderRows(e) {
  const n = { s: 0, d: 0, x: 0 };
  for (const h of pipeHolders(e)) n[h.t]++;
  const out = [];
  if (n.s) out.push({ key: 'pprs' + e.d, name: `Опора-клипса для труб PPR Ø${e.d} (одинарная)`, q: n.s });
  if (n.d) out.push({ key: 'pprd' + e.d, name: `Опора-клипса для труб PPR Ø${e.d} двойная`, q: n.d });
  if (n.x)
    out.push({
      key: 'pexh' + e.d,
      name: `Держатель-гребёнка для труб PE (PEX, металлопластик) Ø${e.d}, секций`,
      q: n.x
    });
  return out;
}
/** The number of single clamp places of the pipe taken by the holders (they leave the generic row «Клипса / хомут крепления»). */
export function holderClampCount(e) {
  return holderKind(e) ? pipeClampFix(e).filter(c => holderTakesClamp(e, c)).length : 0;
}

/** A point in the frame of the holder h: a across (N), b towards the base (W), c along the pipe (U). */
const hpt = (h, a, b, c) => [
  h.p[0] + h.N[0] * a + h.W[0] * b + h.U[0] * c,
  h.p[1] + h.N[1] * a + h.W[1] * b + h.U[1] * c,
  h.p[2] + h.N[2] * a + h.W[2] * b + h.U[2] * c
];
/** A triangle with its normal turned to the side of the vector d (the faces look outwards: the light and the shadows need it). */
function triOut(mb, col, a, b, c, d) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] >= 0) mb.tri3(col, a, b, c);
  else mb.tri3(col, a, c, b);
}
/** The world vector of the profile vector [a, b] with the part c along the pipe. */
const hvec = (h, a, b, c) => [
  h.N[0] * a + h.W[0] * b + h.U[0] * c,
  h.N[1] * a + h.W[1] * b + h.U[1] * c,
  h.N[2] * a + h.W[2] * b + h.U[2] * c
];
/**
 * Extrudes a band of the profile along the pipe: out / inn — the two sides of the band in the plane of the section ([a, b], the same count,
 * point to point), w — the width along the pipe. The faces of the two ends of the extrusion, the outer and the inner surface, the two end caps.
 */
function bandExtrude(mb, h, col, out, inn, w) {
  const F = (q, c) => hpt(h, q[0], q[1], c),
    c0 = -w / 2,
    c1 = w / 2;
  const quad = (a, b, c, d, dir) => {
    triOut(mb, col, a, b, c, dir);
    triOut(mb, col, a, c, d, dir);
  };
  for (let i = 0; i + 1 < out.length; i++) {
    const o = [
      (out[i][0] + out[i + 1][0] - inn[i][0] - inn[i + 1][0]) / 2,
      (out[i][1] + out[i + 1][1] - inn[i][1] - inn[i + 1][1]) / 2
    ];
    quad(F(out[i], c0), F(out[i + 1], c0), F(inn[i + 1], c0), F(inn[i], c0), hvec(h, 0, 0, -1));
    quad(F(out[i], c1), F(inn[i], c1), F(inn[i + 1], c1), F(out[i + 1], c1), hvec(h, 0, 0, 1));
    quad(F(out[i], c0), F(out[i], c1), F(out[i + 1], c1), F(out[i + 1], c0), hvec(h, o[0], o[1], 0));
    quad(F(inn[i], c0), F(inn[i + 1], c0), F(inn[i + 1], c1), F(inn[i], c1), hvec(h, -o[0], -o[1], 0));
  }
  const n = out.length - 1;
  quad(
    F(out[0], c0),
    F(inn[0], c0),
    F(inn[0], c1),
    F(out[0], c1),
    hvec(h, out[0][0] - out[1][0], out[0][1] - out[1][1], 0)
  );
  quad(
    F(out[n], c0),
    F(out[n], c1),
    F(inn[n], c1),
    F(inn[n], c0),
    hvec(h, out[n][0] - out[n - 1][0], out[n][1] - out[n - 1][1], 0)
  );
}
/** Extrudes a profile that is seen whole from the point o (a fan): poly — [a, b] round the outline, w — the width along the pipe. */
function fanExtrude(mb, h, col, poly, o, w) {
  const F = (q, c) => hpt(h, q[0], q[1], c),
    c0 = -w / 2,
    c1 = w / 2;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const side = hvec(h, (a[0] + b[0]) / 2 - o[0], (a[1] + b[1]) / 2 - o[1], 0);
    triOut(mb, col, F(o, c0), F(a, c0), F(b, c0), hvec(h, 0, 0, -1));
    triOut(mb, col, F(o, c1), F(b, c1), F(a, c1), hvec(h, 0, 0, 1));
    triOut(mb, col, F(a, c0), F(a, c1), F(b, c1), side);
    triOut(mb, col, F(a, c0), F(b, c1), F(b, c0), side);
  }
}
/**
 * The profile of a PPR clip round the axis at the offset n0 across, extruded along the pipe (the outline of the drawing: a spring ring open away
 * from the base, its ends turned out into the lips of the snap-in mouth, a pedestal with fillets down to the base).
 */
function pprCradle(mb, h, n0, r, a, w) {
  const R0 = r + 0.25,
    T = 2.6,
    TH = (138 * Math.PI) / 180,
    K = 40,
    LIP = 6;
  const out = [],
    inn = [];
  // one band from lip to lip: the angle f from the base direction, the lips leave the circle smoothly (radius grows, the wall thins)
  for (let i = -LIP; i <= K + LIP; i++) {
    const t = i < 0 ? -i / LIP : i > K ? (i - K) / LIP : 0, // 0 on the ring, 0…1 along a lip
      f = i < 0 ? -TH - t * 0.3 : i > K ? TH + t * 0.3 : -TH + (2 * TH * i) / K,
      grow = t * t * (r * 0.32 + 2.2),
      th = T - t * 0.9;
    const ri = R0 + grow,
      ro = ri + th;
    inn.push([n0 + Math.sin(f) * ri, Math.cos(f) * ri]);
    out.push([n0 + Math.sin(f) * ro, Math.cos(f) * ro]);
  }
  bandExtrude(mb, h, PPR_COL, out, inn, w);
  // the pedestal: from the ring down to the base, the sides are fillets
  const Ro = R0 + T - 0.3,
    b1 = a - 2.8,
    tw = Math.min(r * 0.62, 9),
    pw = tw + Math.max(2, (b1 - Ro) * 0.9 + 2.5),
    ft = Math.asin(Math.min(0.95, tw / Ro));
  if (b1 > Ro * Math.cos(ft) + 0.3) {
    const poly = [];
    const top = [Ro * Math.sin(ft), Ro * Math.cos(ft)];
    for (let i = 0; i <= 8; i++) {
      const f = -ft + (2 * ft * i) / 8;
      poly.push([n0 + Ro * Math.sin(f), Ro * Math.cos(f)]);
    }
    // the right fillet (a quadratic curve from the ring to the base), the bottom, the left fillet
    for (let i = 1; i <= 6; i++) {
      const t = i / 6,
        u = 1 - t;
      poly.push([n0 + u * u * top[0] + 2 * u * t * top[0] + t * t * pw, u * u * top[1] + 2 * u * t * b1 + t * t * b1]);
    }
    for (let i = 5; i >= 0; i--) {
      const t = i / 6,
        u = 1 - t;
      poly.push([
        n0 - (u * u * top[0] + 2 * u * t * top[0] + t * t * pw),
        u * u * top[1] + 2 * u * t * b1 + t * t * b1
      ]);
    }
    fanExtrude(mb, h, PPR_COL, poly, [n0, b1 - 0.2], w);
  }
}
/** The base of a PPR clip from n0 to n1 (rounded ends) with the dovetail tail of the modular joint on the n1 side and its socket on the n0 side. */
function pprBase(mb, h, n0, n1, a, w) {
  const b0 = a - 3,
    b1 = a,
    q = 1.2;
  fanExtrude(
    mb,
    h,
    PPR_COL,
    [
      [n0 + q, b0],
      [n1 - q, b0],
      [n1, b0 + q],
      [n1, b1 - q * 0.5],
      [n1 - q * 0.5, b1],
      [n0 + q * 0.5, b1],
      [n0, b1 - q * 0.5],
      [n0, b0 + q]
    ],
    [(n0 + n1) / 2, a - 1.5],
    w
  );
  mb.lod('n');
  // the tail: a dovetail in the plane of the base (wider at the tip), and the dark socket for the tail of the next clip
  const tail = (x0, x1, w0, w1, col, lift) => {
    const P = (x, c, b) => hpt(h, x, b, c);
    const T0 = a - 3 - lift,
      T1 = a + lift * 0.1;
    const pts = [
      [x0, -w0 / 2],
      [x1, -w1 / 2],
      [x1, w1 / 2],
      [x0, w0 / 2]
    ];
    const mid = [(x0 + x1) / 2, 0];
    for (let i = 0; i < 4; i++) {
      const p = pts[i],
        n = pts[(i + 1) % 4];
      const d = hvec(h, (p[0] + n[0]) / 2 - mid[0], 0, (p[1] + n[1]) / 2 - mid[1]);
      triOut(mb, col, P(p[0], p[1], T0), P(n[0], n[1], T0), P(n[0], n[1], T1), d);
      triOut(mb, col, P(p[0], p[1], T0), P(n[0], n[1], T1), P(p[0], p[1], T1), d);
    }
    for (const b of [T0, T1]) {
      const d = hvec(h, 0, b === T0 ? -1 : 1, 0);
      triOut(mb, col, P(pts[0][0], pts[0][1], b), P(pts[1][0], pts[1][1], b), P(pts[2][0], pts[2][1], b), d);
      triOut(mb, col, P(pts[0][0], pts[0][1], b), P(pts[2][0], pts[2][1], b), P(pts[3][0], pts[3][1], b), d);
    }
  };
  tail(n1 - 0.2, n1 + 5, 4.5, 8, PPR_COL, 0);
  tail(n0 - 0.05, n0 + 5.2, 8.4, 4.9, PPR_DARK, 0.12);
  mb.lod('');
}
/** One section of the PE comb holder: the profile (a block with the round seat of the pipe, open away from the base) extruded along the pipe. */
function pexSection(mb, h, r, A, col) {
  const rs = r + 0.3,
    bot = r + 4.2,
    top = -0.55 * r,
    eL = h.wL - (h.first ? 0.4 : 0.25),
    eR = h.wR - (h.last ? 0.4 : 0.25);
  const ft = Math.acos(Math.max(-1, top / rs)); // the seat ends where the jaws end
  const fs = new Set();
  for (let i = 0; i <= 28; i++) fs.add(-ft + (2 * ft * i) / 28);
  fs.add(Math.atan2(eR, bot));
  fs.add(-Math.atan2(eL, bot));
  const out = [],
    inn = [];
  for (const f of [...fs].sort((x, y) => x - y)) {
    const sx = Math.sin(f),
      cx = Math.cos(f),
      edge = sx < 0 ? eL : eR;
    // the ray from the axis to the outline of the block: a side wall or the bottom
    let t = Math.min(Math.abs(sx) > 1e-6 ? edge / Math.abs(sx) : Infinity, cx > 1e-6 ? bot / cx : Infinity);
    let o = [sx * t, cx * t];
    if (o[1] < top) o = [Math.sign(sx) * edge, top];
    inn.push([sx * rs, cx * rs]);
    out.push(o);
  }
  bandExtrude(mb, h, col, out, inn, A);
}
/**
 * The distance from the axis of a pipe Ø d to the base of its holder (the face that stands on the wall or the slab), mm: the single PPR clip (PPR_CLIP),
 * the section of the PE comb (the bottom of pexSection).
 * @param {'ppr'|'pex'} kind
 * @param {number} d
 */
export const holderTop = (kind, d) => (kind === 'ppr' ? pprSingle(d).a : d / 2 + 4.2);
/**
 * One holder set by hand (a fastener of an assembly of the MEP mode, asm-water-mep.js): the single PPR clip or one section of the PE comb, drawn by the
 * same profiles as the holders of the auto route.
 * @param {object} mb the mesh builder
 * @param {'ppr'|'pex'} kind
 * @param {number} d the diameter of the pipe
 * @param {number[]} p the point of the axis
 * @param {number[]} U the unit direction along the pipe
 * @param {number[]} W the unit direction from the axis to the base
 */
export function holderDrawOne(mb, kind, d, p, U, W) {
  const half = d / 2 + PEX_HOLD.gap / 2;
  const h = { t: kind === 'ppr' ? 's' : 'x', p, U, W, N: hcross(U, W), d, wL: half, wR: half, first: true, last: true };
  if (holderModelPut(mb, h)) return;
  if (kind === 'ppr') {
    const c = pprSingle(d),
      w = Math.max(14, Math.min(20, d * 0.7));
    mb.tag('Опоры-клипсы PPR');
    pprBase(mb, h, -c.L / 2, c.L / 2, c.a, w);
    pprCradle(mb, h, 0, d / 2, c.a, w);
  } else {
    mb.tag('Держатели-гребёнки PE');
    pexSection(mb, h, d / 2, PEX_HOLD.A, PEX_HOLD.col);
  }
  mb.tag('');
}
/** Draws the holders of the pipe e; at(p) → { p } brings a clamp point onto the real 3D path (or null). */
export function drawHolders(mb, e, at) {
  const hs = pipeHolders(e);
  if (!hs.length) return;
  const r = e.d / 2;
  for (let h of hs) {
    if (h.single && at) {
      const q = at(h.p);
      if (!q) continue;
      h = { ...h, p: q.p };
    }
    if (holderModelPut(mb, h)) continue;
    if (h.t === 's') {
      const c = pprSingle(h.d),
        w = Math.max(14, Math.min(20, h.d * 0.7));
      mb.tag('Опоры-клипсы PPR');
      pprBase(mb, h, -c.L / 2, c.L / 2, c.a, w);
      pprCradle(mb, h, 0, r, c.a, w);
    } else if (h.t === 'd') {
      const c = PPR_CLIP.double[h.d],
        w = Math.max(14, Math.min(20, h.d * 0.7)),
        half = h.pitch / 2,
        ext = (c.L - c.L1) / 2;
      mb.tag('Опоры-клипсы PPR двойные');
      pprBase(mb, h, -half - ext, half + ext, c.a, w);
      pprCradle(mb, h, -half, r, c.a, w);
      pprCradle(mb, h, half, r, c.a, w);
      mb.lod('n');
      // the screw boss between the two cradles
      mb.tube(hpt(h, 0, c.a - 3, 0), hpt(h, 0, c.a - 8, 0), 4, PPR_COL, 14);
      mb.tube(hpt(h, 0, c.a - 8, 0), hpt(h, 0, c.a - 9, 0), 2.6, '#8a9097', 10);
      mb.lod('');
    } else {
      mb.tag('Держатели-гребёнки PE');
      pexSection(mb, h, r, PEX_HOLD.A, PEX_HOLD.col);
    }
  }
}
