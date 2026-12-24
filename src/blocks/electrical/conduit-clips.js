/**
 * blocks/electrical/conduit-clips
 *
 * Snap-in holders of the corrugated conduit («Держатель с защёлкой для гофрированной трубы» Ø16 / 20 / 25 / 32):
 * - the sizes from the owner's drawing (docs: «База знаний Контур/10 Производители/Крепёж гофры»), the parametric
 *   model: a base B×C with an oval hole E×K and a dovetail (a tenon on one side, a groove on the other), an open U-shaped
 *   bracket (two springy legs round the seat ≈ 210°, catches narrowing the opening to ≈ 0.8 Ø, lips bent outwards up to the height A), ribs in the seat;
 * - the picture: the library model electrical/gclip (built by tools/sc-clips.py from the drawing and the photo of the owner) where the file is loaded;
 *   while it is not, and on a phone — the parametric body below (clipModel);
 * - modularity: holders of conduits lying side by side stand in a row, dovetail to dovetail, the pitch of the row
 *   is the width B (for conduits of different Ø — the sum of the half-widths): clipRowOffsets();
 * - where they stand along a route (clipStations): the step 400 on the ceiling / 600 on the floor, a holder near
 *   both ends of every straight piece and by every turn; before and after the bend of a hop (a conduit passing
 *   over another one) — 20 mm from the bend along the straight, and none on the bend itself; every wire separately;
 * - the specification rows (clipSpec).
 * Sizes in mm. The switch is S.elec.conduitClips (not false = on); in a chase in the wall (method «wall») there are no holders.
 */
import { S, visible } from '../../core/document.js';
import { meshState } from '../../core/mesh.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** Sizes of the holder by the outer Ø of the conduit (the owner's drawing, tolerance ±1 mm): A — the full height, B — the width of the base, C — the thickness along the conduit, H — from the bottom of the base to the seat, E×K — the oval hole. */
const CLIP_TABLE = {
  16: { A: 26, B: 22, C: 12, H: 10.5, E: 5, K: 10 },
  20: { A: 28, B: 26, C: 12, H: 10.5, E: 5, K: 10 },
  25: { A: 31, B: 31, C: 12, H: 10.5, E: 5, K: 10 },
  32: { A: 44, B: 44, C: 12, H: 14.5, E: 5, K: 10 }
};
/** Step of the holders along a straight piece, by the way of laying (ceiling 400, floor 600: as it was in the program; no source attached — common practice). */
const CLIP_STEP = { ceil: 400, floor: 600 };
/** Distance from the start of a bend of a hop to the holder along the straight piece (the owner: 10–30 mm, here 20). */
const CLIP_HOP_OFF = 20;
/** Distance from a turn / an end of a piece to the first holder (common practice, no source attached). */
const CLIP_END_OFF = 60;
/** Two holders of one wire never stand closer than this (the thickness C of a holder is 12). */
const CLIP_MIN_GAP = 40;
const CLIP_COL = '#e2e3df',
  CLIP_DARK = '#8d9196',
  WALL_T = 2,
  DT = 2;

/** Is the setting «Держатели гофры» on (S.elec.conduitClips; absent = on). */
export function clipsOn() {
  return !!S.elec && S.elec.conduitClips !== false;
}
/** The key of CLIP_TABLE for a conduit Ø: the exact one, else the nearest larger; null above 32 (no holder). */
function clipDia(gof) {
  const ks = Object.keys(CLIP_TABLE).map(Number);
  return ks.find(k => k >= gof - 1e-6) ?? null;
}
/** The record of CLIP_TABLE for a conduit Ø (or null). */
export function clipSize(gof) {
  const k = clipDia(gof);
  return k == null ? null : CLIP_TABLE[k];
}
/** Width of the holder of a conduit (the pitch of a row of equal ones); without a holder — Ø + 4 as before. */
export function clipB(gof) {
  const c = clipSize(gof);
  return c ? c.B : gof + 4;
}
/** Distance from the surface of fixing (the slab) to the axis of the conduit: H + Ø/2 with holders, 2 + Ø/2 (it hugs the slab) without. */
export function clipAxisOff(gof) {
  const c = clipsOn() ? clipSize(gof) : null;
  return c ? c.H + gof / 2 : 2 + gof / 2;
}
/**
 * Offsets across the route of conduits lying in a row (in the given order): each next one is shifted by the sum of the
 * half-widths of the holders, so the holders touch dovetail to dovetail; the row is centred on 0.
 */
export function clipRowOffsets(gofs) {
  const w = gofs.map(clipB);
  const tot = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  return w.map(x => {
    const o = acc + x / 2 - tot / 2;
    acc += x;
    return o;
  });
}

/** A box in a local frame of the holder: at(a, b, d) maps (along the conduit, across it, depth from the surface) to plan coordinates. */
function lb(mb, at, a0, a1, b0, b1, d0, d1, col) {
  if (a1 - a0 < 1e-6 || b1 - b0 < 1e-6 || d1 - d0 < 1e-6) return;
  const v = [
    at(a0, b0, d0),
    at(a1, b0, d0),
    at(a1, b1, d0),
    at(a0, b1, d0),
    at(a0, b0, d1),
    at(a1, b0, d1),
    at(a1, b1, d1),
    at(a0, b1, d1)
  ];
  for (const f of [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7]
  ])
    mb.tri3(col, v[f[0]], v[f[1]], v[f[2]]);
}
/** A band of a ring around the conduit (the axis at depth dc): radii r0…r1, angles th0…th1 from the direction to the surface, along a0…a1. */
function arcBand(mb, at, dc, a0, a1, r0, r1, th0, th1, n, col) {
  const pt = (a, R, t) => at(a, R * Math.sin(t), dc - R * Math.cos(t));
  for (let i = 0; i < n; i++) {
    const t0 = th0 + ((th1 - th0) * i) / n,
      t1 = th0 + ((th1 - th0) * (i + 1)) / n;
    for (const R of [r0, r1]) {
      mb.tri3(col, pt(a0, R, t0), pt(a1, R, t0), pt(a1, R, t1));
      mb.tri3(col, pt(a0, R, t0), pt(a1, R, t1), pt(a0, R, t1));
    }
    for (const a of [a0, a1]) {
      mb.tri3(col, pt(a, r0, t0), pt(a, r1, t0), pt(a, r1, t1));
      mb.tri3(col, pt(a, r0, t0), pt(a, r1, t1), pt(a, r0, t1));
    }
  }
  for (const t of [th0, th1]) {
    mb.tri3(col, pt(a0, r0, t), pt(a1, r0, t), pt(a1, r1, t));
    mb.tri3(col, pt(a0, r0, t), pt(a1, r1, t), pt(a0, r1, t));
  }
}
/** The library record of the holder for a conduit Ø (electrical/gclip), or null. */
function clipRec(gof) {
  const d = clipDia(gof);
  return libModelsOf('electrical', 'gclip').find(m => m.meta.d === d) || null;
}
/** True when the model of the holder for the conduit Ø is loaded (a part of the 3D key of a wire). */
export function clipReady(gof) {
  const r = clipRec(gof);
  return !!r && libModelReady(r.id);
}
/** Puts the library model of the holder into the frame of clipModel (at, the unit vectors across Bv, along u, from the surface Dv); false — not loaded yet. */
function clipPutModel(mb, at, gof, Bv, u, Dv) {
  const r = clipRec(gof),
    m = r && libModel(r.id);
  if (!m) return false;
  // the model is turned round the normal of the surface where the frame is left-handed, never mirrored
  const det =
    Dv[0] * (Bv[1] * 0 - Bv[2] * u[1]) + Dv[1] * (Bv[2] * u[0] - Bv[0] * 0) + Dv[2] * (Bv[0] * u[1] - Bv[1] * u[0]);
  const s = det < 0 ? -1 : 1;
  libModelPut(mb, m, ['body', 'screw'], (x, y, z) => at(y * s, x, z));
  return true;
}
/**
 * The holder at point c (the point on the axis of the conduit) on a straight piece along the unit vector u (in plan).
 * up: +1 — the conduit hangs under the slab (the base is above it, on the slab), -1 — it lies on the slab (the base is below).
 * The base stands on the surface at H + Ø/2 from the axis, the axis of the hole is along the normal of the surface, the
 * dovetail tenon is on the side of +n (n = u turned left), the groove on the other; opt.wall = [fx, fy] — the holder on a wall (the unit vector from the wall into the room, the tenon looks up). opt.full — the exact model without
 * lod tricks (a catalogue picture: the oval hole cut through, the groove cut); otherwise the simple body is always built
 * and the near-only details (tenon, groove mark, ribs of the seat) have lod 'n'. Returns the record of CLIP_TABLE or null (no holder for this Ø).
 */
export function clipModel(mb, c, u, gof, up, opt = {}) {
  const K = clipSize(gof);
  if (!K) return null;
  const r = gof / 2,
    n = [-u[1], u[0]],
    dc = K.H + r;
  // the frame: A along the conduit, Bv across it, Dv from the surface of fixing to the conduit (the slab above: down; below: up;
  // opt.wall = [fx, fy] — a wall, the unit vector from it into the room, Bv is vertical); O — the point of the surface under the axis
  const Dv = opt.wall ? [opt.wall[0], opt.wall[1], 0] : [0, 0, -up],
    Bv = opt.wall ? [0, 0, 1] : [n[0], n[1], 0],
    O = [c[0] - Dv[0] * dc, c[1] - Dv[1] * dc, c[2] - Dv[2] * dc];
  const at = (a, b, d) => [
    O[0] + u[0] * a + Bv[0] * b + Dv[0] * d,
    O[1] + u[1] * a + Bv[1] * b + Dv[1] * d,
    O[2] + Bv[2] * b + Dv[2] * d
  ];
  if (!opt.full && !meshState.lite && clipPutModel(mb, at, gof, Bv, u, Dv)) return K;
  const T = WALL_T,
    Tb = K.H - T,
    hb = K.B / 2,
    hc = K.C / 2,
    he = K.E / 2,
    Rm = r + T / 2,
    Ro = r + T,
    nub = 0.09 * gof,
    thE = (105 * Math.PI) / 180;
  const N = meshState.lite ? 8 : opt.full ? 36 : 16;
  mb.tag(`Держатель с защёлкой для гофрированной трубы Ø${clipDia(gof)}`);
  mb.lod('');
  mb.det(!opt.full); // the holder is a small detail: only near the camera, cell by cell (core/mesh.js det)
  // the base: a plate B×C, height H − T under the seat
  if (opt.full) {
    // a step cut in the bottom in the middle (the drawing), the oval hole E×K through the plate, the groove of the dovetail on the −n side
    const nb = Math.max(0.21 * K.B, 6),
      dn = 0.4 * Tb,
      hk = (K.K - K.E) / 2;
    lb(mb, at, -hc, -2.5, -hb, -nb, 0, Tb, CLIP_COL);
    lb(mb, at, 2.5, hc, -hb, -nb, 0, Tb, CLIP_COL);
    lb(mb, at, -2.5, 2.5, -hb + DT, -nb, 0, Tb, CLIP_COL);
    lb(mb, at, -2.5, -1.5, -hb, -hb + 1, 0, Tb, CLIP_COL);
    lb(mb, at, 1.5, 2.5, -hb, -hb + 1, 0, Tb, CLIP_COL);
    lb(mb, at, -hc, hc, nb, hb, 0, Tb, CLIP_COL);
    lb(mb, at, -hc, -he, -nb, nb, dn, Tb, CLIP_COL);
    lb(mb, at, he, hc, -nb, nb, dn, Tb, CLIP_COL);
    for (let i = 0; i < 5; i++) {
      const a0 = -he + i,
        a1 = a0 + 1,
        am = (a0 + a1) / 2;
      const hh = hk + Math.sqrt(Math.max(0, he * he - am * am));
      lb(mb, at, a0, a1, -nb, -hh, dn, Tb, CLIP_COL);
      lb(mb, at, a0, a1, hh, nb, dn, Tb, CLIP_COL);
    }
  } else lb(mb, at, -hc, hc, -hb, hb, 0, Tb, CLIP_COL);
  // the U bracket: a smooth strip (T thick) round the seat up to 105° each side, then the lips bent outwards up to the height A
  const half = th0 => clipLegHalf(K, r, th0, thE, N);
  mb.smooth(true);
  mb.ribbed(true);
  const full = pts => [...pts.map(q => [-q[0], q[1]]).reverse(), ...pts.slice(1)];
  if (opt.full) {
    const th = Math.asin(Math.min(1, K.K / 2 / Rm));
    legStrip(mb, at, full(half(0)), T, -hc, -he, CLIP_COL);
    legStrip(mb, at, full(half(0)), T, he, hc, CLIP_COL);
    const h1 = half(th);
    legStrip(mb, at, h1, T, -he, he, CLIP_COL);
    legStrip(mb, at, h1.map(q => [-q[0], q[1]]).reverse(), T, -he, he, CLIP_COL);
  } else legStrip(mb, at, full(half(0)), T, -hc, hc, CLIP_COL);
  mb.ribbed(false);
  mb.smooth(false);
  // the catches on the inside of the legs narrow the opening to about 0.8 Ø
  for (const [t0, t1] of [
    [thE - 0.2, thE],
    [-thE, -thE + 0.2]
  ])
    arcBand(mb, at, dc, -hc, hc, r - nub, r, t0, t1, 3, CLIP_COL);
  // near only: the dovetail tenon (sticks out into the groove of the next holder), the filling under the bracket, ribs, marks
  mb.lod('n');
  lb(mb, at, -1.5, 1.5, hb, hb + 1, 0, Tb, CLIP_COL);
  lb(mb, at, -2.5, 2.5, hb + 1, hb + DT, 0, Tb, CLIP_COL);
  const nS = 10;
  for (const sg of [-1, 1])
    for (let i = 0; i < nS; i++) {
      const b0 = (Ro * i) / nS,
        b1 = (Ro * (i + 1)) / nS,
        dd = dc - Math.sqrt(Math.max(0, Ro * Ro - b0 * b0));
      if (dd - Tb > 0.05) lb(mb, at, -hc, hc, sg > 0 ? b0 : -b1, sg > 0 ? b1 : -b0, Tb, dd, CLIP_COL);
    }
  if (!opt.full) {
    lb(mb, at, -1.5, 1.5, -hb - 0.05, -hb + 0.01, 0, Tb, CLIP_DARK);
    lb(mb, at, -1.5, 1.5, -0.05 - K.K / 2, -K.K / 2 + 0.05, 0, 0.01, CLIP_DARK);
    const nb = Math.max(0.21 * K.B, 6);
    for (const a of [-hc - 0.05, hc]) lb(mb, at, a, a + 0.05, -nb, nb, 0, 0.4 * Tb, CLIP_DARK);
  }
  // the ribs of the seat and the vertical stiffening ribs outside the legs
  for (const a of [-3.5, 0, 3.5]) arcBand(mb, at, dc, a - 0.4, a + 0.4, r - 0.5, r, -1.2, 1.2, 6, CLIP_DARK);
  for (const [t0, t1] of [
    [0.5, 1.6],
    [-1.6, -0.5]
  ])
    arcBand(mb, at, dc, -0.75, 0.75, Ro, Ro + 1.2, t0, t1, 4, CLIP_COL);
  mb.lod('');
  mb.det(false);
  return K;
}
/**
 * One half (the +n side) of the mid line of the bracket in (across, depth) coordinates of the holder: the arc of the seat
 * (radius Ø/2 + T/2) from the angle th0 to th1 counted from the bottom, a bend outwards (radius 3) and the straight lip up
 * to the full height A of the table (the top corner of the lip lies at A).
 */
function clipLegHalf(K, r, th0, th1, n) {
  const Rm = r + WALL_T / 2,
    dc = K.H + r,
    psiL = (78 * Math.PI) / 180;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = th0 + ((th1 - th0) * i) / n;
    pts.push([Rm * Math.sin(t), dc - Rm * Math.cos(t)]);
  }
  let [b, d] = pts[pts.length - 1];
  const k = 6,
    dpsi = (psiL - th1) / k;
  for (let i = 0; i < k; i++) {
    const m = th1 + dpsi * (i + 0.5);
    b += Math.cos(m) * 3 * Math.abs(dpsi);
    d += Math.sin(m) * 3 * Math.abs(dpsi);
    pts.push([b, d]);
  }
  const Ls = Math.max(0, (K.A - (WALL_T / 2) * Math.cos(psiL) - d) / Math.sin(psiL));
  pts.push([b + Math.cos(psiL) * Ls, d + Math.sin(psiL) * Ls]);
  return pts;
}
/** A triangle of a closed body with the winding outwards (ref — a point inside), for smooth shading. */
function tfOut(mb, col, ref, p, q, r) {
  const n = [
    (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]),
    (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]),
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  ];
  const c = [(p[0] + q[0] + r[0]) / 3 - ref[0], (p[1] + q[1] + r[1]) / 3 - ref[1], (p[2] + q[2] + r[2]) / 3 - ref[2]];
  if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0) mb.tri3(col, p, r, q);
  else mb.tri3(col, p, q, r);
}
/** A strip of thickness t along a mid line in (across, depth) coordinates, over the length a0…a1 of the holder: two faces and the caps. */
function legStrip(mb, at, mid, t, a0, a1, col) {
  const m = mid.length,
    am = (a0 + a1) / 2;
  const dir = i => {
    const p = mid[Math.max(0, i - 1)],
      q = mid[Math.min(m - 1, i + 1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  };
  const O = [],
    I = [];
  mid.forEach((q, i) => {
    const dv = dir(i),
      nn = [dv[1], -dv[0]];
    O.push([q[0] + (nn[0] * t) / 2, q[1] + (nn[1] * t) / 2]);
    I.push([q[0] - (nn[0] * t) / 2, q[1] - (nn[1] * t) / 2]);
  });
  const P = (a, q) => at(a, q[0], q[1]);
  for (let i = 0; i + 1 < m; i++) {
    const ref = P(am, [(mid[i][0] + mid[i + 1][0]) / 2, (mid[i][1] + mid[i + 1][1]) / 2]);
    for (const S of [O, I]) {
      tfOut(mb, col, ref, P(a0, S[i]), P(a1, S[i]), P(a1, S[i + 1]));
      tfOut(mb, col, ref, P(a0, S[i]), P(a1, S[i + 1]), P(a0, S[i + 1]));
    }
    for (const a of [a0, a1]) {
      tfOut(mb, col, ref, P(a, O[i]), P(a, I[i]), P(a, I[i + 1]));
      tfOut(mb, col, ref, P(a, O[i]), P(a, I[i + 1]), P(a, O[i + 1]));
    }
  }
  for (const i of [0, m - 1]) {
    const ref = P(am, mid[i]);
    tfOut(mb, col, ref, P(a0, O[i]), P(a1, O[i]), P(a1, I[i]));
    tfOut(mb, col, ref, P(a0, O[i]), P(a1, I[i]), P(a0, I[i]));
  }
}

/**
 * Flat pieces of a route on the level of laying (z = R.zR): the collinear segments are merged. Each piece:
 * {a, b (points), L, u (unit vector in plan), s0k, s1k — what stands at its ends: 'hop' (the start of a bend of a hop), 'turn' (a turn, a drop, an end)}.
 */
function clipPieces(R) {
  const P3 = R.pts3 || [];
  const hopPts = [];
  for (const h of R.hops || []) if (h.a0 && h.a1) hopPts.push(h.a0, h.a1);
  const isHop = p => hopPts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.5);
  const out = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.L >= 1) out.push(cur);
    cur = null;
  };
  for (let i = 1; i < P3.length; i++) {
    const a = P3[i - 1],
      b = P3[i];
    const flat = Math.abs(a[2] - R.zR) < 0.1 && Math.abs(b[2] - R.zR) < 0.1;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!flat || L < 0.5) {
      flush();
      continue;
    }
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    if (cur && Math.abs(cur.u[0] * u[1] - cur.u[1] * u[0]) < 0.02 && cur.u[0] * u[0] + cur.u[1] * u[1] > 0) {
      cur.b = [b[0], b[1], R.zR];
      cur.L += L;
    } else {
      // a new piece that begins where the previous one ended (a turn, not a drop or a bend of a hop)
      const joins = !!cur;
      if (cur) cur.cNext = true;
      flush();
      cur = { a: [a[0], a[1], R.zR], b: [b[0], b[1], R.zR], L, u, cPrev: joins };
    }
  }
  flush();
  for (const p of out) {
    p.L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
    p.k0 = isHop(p.a) ? 'hop' : 'turn';
    p.k1 = isHop(p.b) ? 'hop' : 'turn';
    // a short piece between two turns is a chord of the arc of a bend: nothing is fixed on it
    p.chord = !!(p.cPrev && p.cNext && p.L < 48);
  }
  return out;
}
/**
 * Where the holders of one route stand: [{p: [x, y, z], u, kind: 'hop' | 'end' | 'step'}]. On every flat piece: a holder
 * CLIP_HOP_OFF from the start of a bend (or CLIP_END_OFF from a turn / an end), then the step stations on the grid of the
 * step (axis-parallel pieces: by the absolute coordinate, so conduits side by side get their holders in one line across);
 * a step station that falls on a bend is not made (it is replaced by the holder on its border), stations closer than
 * CLIP_MIN_GAP to the end holders are dropped. A conduit with no holder for its Ø, in a chase (method «wall») — none.
 */
export function clipStations(R) {
  if (!R || !clipsOn() || R.method === 'wall' || !clipSize(R.gof)) return [];
  const step = CLIP_STEP[R.method];
  if (!step) return [];
  const out = [];
  for (const pc of clipPieces(R)) {
    const o0 = pc.k0 === 'hop' ? CLIP_HOP_OFF : CLIP_END_OFF,
      o1 = pc.k1 === 'hop' ? CLIP_HOP_OFF : CLIP_END_OFF;
    const L = pc.L;
    if (L < 24 || pc.chord) continue;
    const ss = [];
    if (L - o0 - o1 >= CLIP_MIN_GAP) {
      ss.push({ s: o0, kind: pc.k0 === 'hop' ? 'hop' : 'end' }, { s: L - o1, kind: pc.k1 === 'hop' ? 'hop' : 'end' });
      // the grid of the step: absolute along the axis for the axis-parallel pieces
      const ax = Math.abs(pc.u[0]) > 0.999 ? 0 : Math.abs(pc.u[1]) > 0.999 ? 1 : -1;
      const c0 = ax < 0 ? 0 : pc.a[ax],
        sg = ax < 0 ? 1 : Math.sign(pc.u[ax]);
      const lo = o0 + CLIP_MIN_GAP,
        hi = L - o1 - CLIP_MIN_GAP;
      if (ax < 0) {
        // a free direction: from the start of the piece
        for (let s = Math.ceil(lo / step) * step; s <= hi; s += step) ss.push({ s, kind: 'step' });
      } else {
        const cA = c0 + sg * lo,
          cB = c0 + sg * hi;
        for (let k = Math.ceil(Math.min(cA, cB) / step - 1e-9); k <= Math.floor(Math.max(cA, cB) / step + 1e-9); k++) {
          const s = sg * (k * step - c0);
          if (s >= lo - 1e-6 && s <= hi + 1e-6) ss.push({ s, kind: 'step' });
        }
      }
    } else ss.push({ s: L / 2, kind: pc.k0 === 'hop' || pc.k1 === 'hop' ? 'hop' : 'end' });
    ss.sort((p, q) => p.s - q.s);
    for (const q of ss) {
      // no holder inside a wall or a partition the cable goes through
      if (R.G && R.G.wall[R.G.cell({ x: pc.a[0] + pc.u[0] * q.s, y: pc.a[1] + pc.u[1] * q.s })] >= 0) continue;
      out.push({
        p: [pc.a[0] + pc.u[0] * q.s, pc.a[1] + pc.u[1] * q.s, R.zR],
        // one orientation for all: the holders of a row have their tenons on the same side whatever way the conduits go
        u: pc.u[0] < -1e-6 || (Math.abs(pc.u[0]) <= 1e-6 && pc.u[1] < 0) ? [-pc.u[0], -pc.u[1]] : pc.u,
        kind: q.kind
      });
    }
  }
  return out;
}
/** Direction of the base for a method of laying: +1 — on the slab above (the ceiling), -1 — on the slab below (the floor). */
export function clipUp(method) {
  return method === 'ceil' ? 1 : -1;
}
/** Name of the specification row of the holder for a conduit Ø. */
function clipName(gof) {
  return `Держатель с защёлкой для гофрированной трубы Ø${clipDia(gof)}`;
}
/**
 * Specification rows of the holders (the same stations that are drawn): by Ø, and the dowels for them.
 * routes — [[wire, route]]; put(section, key, {name, u}, fn) — as everywhere.
 */
export function clipSpec(put, routes, section) {
  const by = {};
  for (const [e, R] of routes) {
    if (!visible(e)) continue;
    const n = clipStations(R).length;
    if (!n) continue;
    const g = clipDia(R.gof);
    (by[g] = by[g] || { n: 0, ids: [] }).n += n;
    by[g].ids.push(e.id);
  }
  let all = 0;
  for (const g of Object.keys(by).sort((a, b) => a - b)) {
    all += by[g].n;
    put(section, 'clip' + g, { name: clipName(+g), u: 'шт' }, r => {
      r.q += by[g].n;
      r.ids.push(...by[g].ids);
    });
  }
  if (all)
    put(
      section,
      'clipdw',
      { name: 'Дюбель-гвоздь для крепления держателя гофры (отверстие 5×10, по одному на держатель)', u: 'шт' },
      r => {
        r.q += all;
      }
    );
  return all;
}
