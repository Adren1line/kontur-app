/**
 * blocks/view3d/open-anim
 *
 * Opening animation of the fronts of case furniture and kitchens (show only: nothing is written into the document).
 * A product is built once in the closed state with its moving parts tagged by a group (mesh.grp = the id of a front);
 * a viewer moves the group by a rigid motion for every frame — the geometry is not rebuilt. This module holds what both
 * viewers (the WebGL window of the constructors, mini3d.js, and the main three.js view, open-anim-3d.js) share:
 *   - the time law: duration 0.7 s, ease-in-out, `prefers-reduced-motion` jumps to the end;
 *   - affine 3×4 matrices (row-major) and the world motion of a front: base · local(u) · local(0)⁻¹ · base⁻¹;
 *   - the motions themselves: a door about a vertical axis, a flap about a horizontal one, a drawer and a sliding door by a shift;
 *   - the state of a group (progress 0…1 towards its target) and the full travel of a drawer.
 * A move is { gid, kind, name, base, local(u) → (x, y, z) → [x, y, z], links? }, `base` takes the frame of the front (the run of
 * the product) to the world, `local` is the motion in that frame for the eased progress u; `links` = { grp, step(u), build(u) → meshes }
 * for the links of a hinge (they change shape with the angle: rebuilt when step(u) changes, a few degrees). `ref` — the progress the
 * static model is built at (0 by default; a door built open — 1): the pose of `ref` is the identity. `ms` — the duration of the full way
 * when it is not OA_MS.
 */
/** Duration of a full opening or closing, ms. */
const OA_MS = 700;
/** Smallest duration of a short way (a front reversed near its end), ms. */
const OA_MIN = 140;
/** Share of the nominal length NL that a drawer comes out: the travel of the runner is not in the data of the models (assumption). */
const OA_TRAVEL = 0.9;

/** Ease-in-out of the progress u in 0…1. */
function oaEase(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}
/** Whether the person asked the system for less motion (then a front jumps to its end position). */
export function oaReduced() {
  try {
    return !!(
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch (err) {
    return false;
  }
}
/** Full travel of a drawer of nominal length nl, mm. */
export const oaTravel = nl => Math.round((nl || 450) * OA_TRAVEL);

/* ---------- affine 3×4 matrices, row-major: [a b c tx, d e f ty, g h i tz] ---------- */
/** The matrix of a point map (x, y, z) → [x, y, z] that is affine (probed by the origin and the unit vectors). */
function oaProbe(fn) {
  const o = fn(0, 0, 0),
    x = fn(1, 0, 0),
    y = fn(0, 1, 0),
    z = fn(0, 0, 1);
  const m = [];
  for (let i = 0; i < 3; i++) m.push(x[i] - o[i], y[i] - o[i], z[i] - o[i], o[i]);
  return m;
}
/** The product A·B (B is applied first). */
function oaMul(A, B) {
  const r = new Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 4 + j] = A[i * 4] * B[j] + A[i * 4 + 1] * B[4 + j] + A[i * 4 + 2] * B[8 + j];
    r[i * 4 + 3] = A[i * 4] * B[3] + A[i * 4 + 1] * B[7] + A[i * 4 + 2] * B[11] + A[i * 4 + 3];
  }
  return r;
}
/** The inverse of an affine matrix (null if it is singular). */
function oaInv(M) {
  const [a, b, c, , d, e, f, , g, h, i] = M;
  const A = e * i - f * h,
    B = -(d * i - f * g),
    C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  const k = 1 / det;
  const r = [
    A * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    0,
    B * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    0,
    C * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k,
    0
  ];
  for (let q = 0; q < 3; q++) r[q * 4 + 3] = -(r[q * 4] * M[3] + r[q * 4 + 1] * M[7] + r[q * 4 + 2] * M[11]);
  return r;
}
/** The point p moved by M. */
function oaPt(M, p) {
  return [
    M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3],
    M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7],
    M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]
  ];
}
/** Whether M is the identity (within 1e-9). */
export function oaIsId(M) {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  return M.every((v, k) => Math.abs(v - I[k]) < 1e-9);
}
/** dst = positions src moved by M (flat xyz arrays of the same length). */
export function oaApply(M, src, dst) {
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i],
      y = src[i + 1],
      z = src[i + 2];
    dst[i] = M[0] * x + M[1] * y + M[2] * z + M[3];
    dst[i + 1] = M[4] * x + M[5] * y + M[6] * z + M[7];
    dst[i + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
  }
}
/** dst = directions src turned by the rotation part of M (the normals of a rigid motion). */
export function oaApplyDir(M, src, dst) {
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i],
      y = src[i + 1],
      z = src[i + 2];
    dst[i] = M[0] * x + M[1] * y + M[2] * z;
    dst[i + 1] = M[4] * x + M[5] * y + M[6] * z;
    dst[i + 2] = M[8] * x + M[9] * y + M[10] * z;
  }
}

/* ---------- motions in the frame of the front ---------- */
/** A turn by ang (rad) about the vertical axis through (px, py). */
export const oaRotZ = (px, py, ang) => {
  const c = Math.cos(ang),
    s = Math.sin(ang);
  return (x, y, z) => [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c, z];
};
/** A turn by a (rad) about the horizontal axis along x through (y = py, z = pz): the flap of a lift (a < 0 opens it up and out). */
export const oaRotX = (py, pz, a) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return (x, y, z) => [x, py + (y - py) * c - (z - pz) * s, pz + (y - py) * s + (z - pz) * c];
};
/**
 * Share 0…1 of the travel of an inner drawer (behind a hinged door) at the eased progress u: nothing in the first half (the door opens), then the drawer comes out
 * (smooth), so that the same progress runs the doors first and the drawers after, and backwards on closing.
 */
export const oaInnerShare = u => {
  const k = Math.max(0, Math.min(1, (u - 0.5) / 0.5));
  return k * k * (3 - 2 * k);
};
/** A shift. */
export const oaShift =
  (dx, dy, dz = 0) =>
  (x, y, z) => [x + dx, y + dy, z + dz];

/**
 * The world motion matrix of a move for the eased progress u: base · local(u) · local(ref)⁻¹ · base⁻¹ (the pose the model is built at —
 * `mv.ref`, the closed one by default — is the identity, whatever local(ref) is).
 */
export function oaMatrix(mv, u) {
  if (u === (mv.ref || 0)) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  if (!mv._B) {
    mv._B = oaProbe(mv.base);
    mv._Bi = oaInv(mv._B);
    const L0 = oaProbe(mv.local(mv.ref || 0));
    mv._L0i = oaInv(L0);
  }
  if (!mv._Bi || !mv._L0i) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const L = oaProbe(mv.local(u));
  return oaMul(mv._B, oaMul(L, oaMul(mv._L0i, mv._Bi)));
}

/**
 * The secondary groups of the moves (fh6): a move may carry `sub: [{ grp, local }]` — parts that follow the progress of the move by a motion of their own
 * (the middle rail of a runner goes half the way of the drawer). Returns [{ owner: gid of the move, grp, mv: a move of its own for oaMatrix }].
 * @param {object[]} moves moves of the builder
 */
export function oaSubs(moves) {
  const r = [];
  for (const m of moves)
    for (const s of m.sub || [])
      r.push({ owner: m.gid, grp: s.grp, mv: { gid: s.grp, base: m.base, local: s.local, ref: m.ref } });
  return r;
}

/**
 * The state of the groups of one product: progress 0…1 of each towards its target, in time. `now` is a time in ms (performance.now()).
 * @returns {object} { set, setAll, toggle, u, eased, target, busy, snap, allOpen, anyOpen }
 */
export function oaState() {
  const G = new Map();
  const rec = gid => {
    if (!G.has(gid)) G.set(gid, { from: 0, to: 0, t0: 0, dur: 1, ms: OA_MS });
    return G.get(gid);
  };
  const S = {
    /** Progress 0…1 of gid at `now` (linear: the ease is applied by the caller through eased()). */
    u(gid, now) {
      const g = G.get(gid);
      if (!g) return 0;
      if (g.to === g.from) return g.to;
      const k = Math.max(0, Math.min(1, (now - g.t0) / g.dur));
      return g.from + (g.to - g.from) * k;
    },
    eased: (gid, now) => oaEase(S.u(gid, now)),
    target: gid => (G.has(gid) ? G.get(gid).to : 0),
    /** Sends gid to `to` (0 / 1) starting at `now`; the way already made is kept (a reversed front turns back from where it is). */
    set(gid, to, now) {
      const g = rec(gid),
        cur = S.u(gid, now);
      if (g.to === to && cur === to) return;
      g.from = cur;
      g.to = to;
      g.t0 = now;
      g.dur = Math.max(OA_MIN, g.ms * Math.abs(to - cur));
    },
    /** The duration of the full way of gid, ms (a move with its own `ms`). */
    setMs(gid, ms) {
      rec(gid).ms = ms || OA_MS;
    },
    setAll(gids, to, now) {
      for (const gid of gids) S.set(gid, to, now);
    },
    /** Opens a closed front, closes an open one (by the target). Returns the new target. */
    toggle(gid, now) {
      const to = S.target(gid) >= 0.5 ? 0 : 1;
      S.set(gid, to, now);
      return to;
    },
    /** Puts gid at once (reduced motion, a rebuilt product, the tests). */
    snap(gid, to) {
      const g = rec(gid);
      g.from = g.to = to;
      g.t0 = 0;
    },
    /** True while some group has not reached its target. */
    busy(now) {
      for (const g of G.values()) if (g.to !== g.from && now - g.t0 < g.dur) return true;
      return false;
    },
    /** Whether every one of gids has the target 1. */
    allOpen: gids => gids.length > 0 && gids.every(g => S.target(g) >= 0.5),
    anyOpen: gids => gids.some(g => S.target(g) >= 0.5)
  };
  return S;
}

/**
 * Meshes of the links of a hinge for the progress u, quantized: the key of the pose (the angle in steps of `deg` degrees) so that
 * a viewer rebuilds the links only when the key changes.
 * @param {number} ang full opening angle of the door, rad
 * @param {number} u eased progress 0…1
 * @param {number} [deg] step, degrees
 */
export function oaStep(ang, u, deg = 4) {
  return Math.round((ang * u * 180) / Math.PI / deg);
}
