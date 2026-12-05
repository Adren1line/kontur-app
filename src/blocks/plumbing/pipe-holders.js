/**
 * blocks/plumbing/pipe-holders
 *
 * Holders of water / heating pipes by the material (owner 2026-12-05), in place of the dark generic clips:
 * - PPR: the clip support of PP-R pipes — single (one pipe; three and more pipes side by side get singles, their bases lock by the tail
 *   into each other) and double (only a pair of equal pipes). Sizes: the table of the owner's picture «Размеры клипс-опор для PP-R труб»
 *   (PPR_CLIP; the picture is small, the values marked «?» in the knowledge base are read with doubt).
 * - PE-Xc (PEX): the comb holder — a strip of U sections with a screw hole in each, cut to the number of pipes (one pipe — one section).
 *   The drawings of the owner cover tubes Ø4–14 (TM, MPL: pitch = D + 8…8.5, width 19); Ø16 / 20 / 25 are taken by the same rule (PEX_HOLD).
 * The places are those of the modular clips of a bundle (pipe-bundles.js) and of the single clamps of a level run (pipe-network.js).
 */
import { pipeClampFix, pipeModuleClips } from './index.js';

/** Clip supports of PP-R pipes, mm: single { L (width of the base), H (total height), a (base → axis) }, double { L, L1 (between the axes), H, a }. */
const PPR_CLIP = {
  single: {
    20: { L: 30, H: 29, a: 18 },
    25: { L: 35, H: 35.5, a: 21 },
    32: { L: 45, H: 43, a: 25 },
    40: { L: 56, H: 52, a: 30 },
    50: { L: 67, H: 60, a: 35 }
  },
  double: {
    20: { L: 69, L1: 40, H: 29, a: 18 },
    25: { L: 80, L1: 45, H: 35, a: 21 },
    32: { L: 94, L1: 49, H: 42, a: 25 }
  }
};
/** Comb holder of PEX pipes: the pitch of the sections for a pipe Ø d (D + 8.5, as MPL 12 / 14) and the width of the strip along the pipe. */
const PEX_HOLD = { gap: 8.5, A: 19, col: '#2a3fb5' };
const PPR_COL = '#e4e6e8',
  PPR_DARK = '#aab0b6';

/** The family of holders of the pipe: 'ppr', 'pex' or null (the generic clips as before). */
export function holderKind(e) {
  const m = (e && e.mat) || '';
  return /PPR/i.test(m) ? 'ppr' : /PE-?X/i.test(m) ? 'pex' : null;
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
/** Cross product a × b. */
const hcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/**
 * The holders of the pipe e: [{ t: 's' (PPR single) | 'd' (PPR double, owned by the first pipe of the pair) | 'x' (a PEX comb section),
 * p (the point of the axis; of a double — the middle between the two axes), U (along the pipe), N (across), W (from the axis to the base),
 * d, pitch (double), wL / wR (half-widths of a PEX section), first / last (ends of the strip), single (a clamp place, not a bundle) }].
 */
function pipeHolders(e) {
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
/** Specification rows of the holders of the pipe: [{ key, name, q }]. */
export function holderRows(e) {
  const n = { s: 0, d: 0, x: 0 };
  for (const h of pipeHolders(e)) n[h.t]++;
  const out = [];
  if (n.s) out.push({ key: 'pprs' + e.d, name: `Опора-клипса для труб PPR Ø${e.d} (одинарная)`, q: n.s });
  if (n.d) out.push({ key: 'pprd' + e.d, name: `Опора-клипса для труб PPR Ø${e.d} двойная`, q: n.d });
  if (n.x) out.push({ key: 'pexh' + e.d, name: `Держатель-гребёнка для труб PEX Ø${e.d}, секций`, q: n.x });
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
/** The cradle of a PPR clip round the axis at the offset n0 across: a neck from the base and an arc open on the side away from the base. */
function pprCradle(mb, h, n0, r, a, w) {
  const R = r + 1.2;
  mb.obox(hpt(h, n0, r + 0.6, 0), hpt(h, n0, a - 3, 0), w, Math.min(10, r), PPR_COL, undefined, h.U);
  const P = (f, rr) => hpt(h, n0 + Math.sin(f) * rr, Math.cos(f) * rr, 0);
  const A = (150 * Math.PI) / 180,
    K = 12;
  for (let i = 0; i < K; i++) {
    const f0 = -A + (2 * A * i) / K,
      f1 = -A + (2 * A * (i + 1)) / K;
    mb.obox(P(f0, R), P(f1, R), w, 2.4, PPR_COL, undefined, h.U);
  }
  mb.lod('n');
  // the lips of the snap-in mouth
  for (const s of [-1, 1]) mb.obox(P(s * A, R), P(s * (A - 0.22), R + 4.5), w, 2, PPR_COL, undefined, h.U);
  mb.lod('');
}
/** The base of a PPR clip from n0 to n1 with the tail of the modular joint on the n1 side and its socket on the n0 side. */
function pprBase(mb, h, n0, n1, a, w) {
  mb.obox(hpt(h, n0, a - 1.5, 0), hpt(h, n1, a - 1.5, 0), w, 3, PPR_COL, undefined, h.U);
  mb.lod('n');
  mb.obox(hpt(h, n1, a - 1.5, 0), hpt(h, n1 + 3, a - 1.5, 0), 5, 3, PPR_COL, undefined, h.U);
  mb.obox(hpt(h, n1 + 3, a - 1.5, 0), hpt(h, n1 + 5.5, a - 1.5, 0), 9, 3, PPR_COL, undefined, h.U);
  mb.obox(hpt(h, n0 - 0.05, a - 1.5, 0), hpt(h, n0 + 5.5, a - 1.5, 0), 9.4, 3.2, PPR_DARK, undefined, h.U);
  mb.lod('');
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
      mb.tube(hpt(h, 0, c.a - 3, 0), hpt(h, 0, c.a - 8, 0), 4, PPR_COL, 12);
      mb.tube(hpt(h, 0, c.a - 8, 0), hpt(h, 0, c.a - 9, 0), 2.6, '#8a9097', 10);
      mb.lod('');
    } else {
      const A = PEX_HOLD.A,
        col = PEX_HOLD.col;
      mb.tag('Держатели-гребёнки PEX');
      // the strip under the pipe (continuous to the neighbour section) and the two jaws of the U section
      mb.obox(
        hpt(h, -h.wL + (h.first ? 0.4 : 0), r + 2.2, 0),
        hpt(h, h.wR - (h.last ? 0.4 : 0), r + 2.2, 0),
        A,
        4,
        col,
        undefined,
        h.U
      );
      for (const s of [-1, 1]) {
        const edge = (s < 0 ? h.wL : h.wR) - 0.4,
          th = Math.max(1.6, edge - r - 0.3),
          nc = s * (r + 0.3 + th / 2);
        mb.obox(hpt(h, nc, r + 0.2, 0), hpt(h, nc, -0.55 * r, 0), A, th, col, undefined, h.U);
        mb.lod('n');
        mb.obox(
          hpt(h, s * (r + 0.3), -0.55 * r + 1.2, 0),
          hpt(h, s * (r - 1), -0.55 * r + 1.2, 0),
          A,
          2.4,
          col,
          undefined,
          h.U
        );
        mb.lod('');
      }
    }
  }
}
