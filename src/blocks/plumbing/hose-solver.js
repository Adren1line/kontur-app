/**
 * blocks/plumbing/hose-solver
 *
 * The routing of flexible hoses (the filling hoses and the drain hose of a washing machine): every hose is a smooth curve from its end A to its end B that keeps a minimal
 * bending radius, sags by the length of the hose, never goes through the solids (the body of the machine, the wall, the floor) and never crosses another hose (the clearance between
 * the axes is the sum of the radii + 5 mm). A cubic curve with the slack sets the start; a few iterations of relaxation (smoothing, pushing out of the solids, pushing the hoses
 * apart) settle it. Pure geometry in the local frame of the fixture: no document, no model library.
 */
import { roundPath } from '../../core/mesh.js';

const HS_N = 60; // samples of a hose
const HS_GAP = 5; // the minimal clearance between two hoses, mm
const HS_HEAD = 2; // the samples at each end that keep the direction of the hose fixed
const HS_TIGHT = 0.75; // a hose bent sharper than this share of its minimal radius is squeezed between its neighbours and hangs less (hsSolve)
const HS_TRIES = 6; // the attempts with a smaller droop

/** The length of a polyline (mm). */
const hsLen = pts => {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k]));
  return s;
};

/** Resamples a polyline to n + 1 points at equal steps of the arc length. */
function hsResample(P, n) {
  const Ls = [0];
  for (let i = 1; i < P.length; i++) Ls.push(Ls[i - 1] + Math.hypot(...P[i].map((v, k) => v - P[i - 1][k])));
  const out = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const s = (Ls[Ls.length - 1] * i) / n;
    while (j < P.length - 1 && Ls[j] < s) j++;
    const f = (s - Ls[j - 1]) / (Ls[j] - Ls[j - 1] || 1);
    out.push(P[j - 1].map((v, k) => v + (P[j][k] - v) * f));
  }
  return out;
}
/**
 * The way points of a hose with the droop `drop` (mm): the hose leaves the stub A sideways inside the gap behind the body, hangs down to the low level, comes out beside the body and
 * goes to B. kind 'over' — B is above the machine: the hose climbs the gap behind the body; kind 'in' — B is the outlet of a valve, the hose leaves it downwards; kind 'arch' — B is a socket that looks up: the hose goes over its top (h.top) and down into it.
 * h: { A, B, kind, top, r, R, dx (the side of B from A: +1 / −1), xe (x where the hose comes out of the gap), yA (depth in the gap) }.
 */
function hsWay(h, drop) {
  const { A, B, dx, xe, yA } = h;
  const zlow = A[2] - drop;
  const W = [A];
  if (h.kind === 'over') {
    // the valve stands above the machine: the hose hangs low behind the body and climbs up the gap to the valve
    W.push([B[0], yA, zlow], B);
  } else if (h.kind === 'arch') {
    W.push([xe, yA, zlow], [xe, B[1], h.top], [B[0], B[1], h.top], B);
  } else {
    const zb = B[2] - Math.max(70, h.R * 1.4);
    // the point where the way out of the gap leaves the body: at the same height as the straight line to the foot of the outlet
    W.push([xe, yA, Math.min(zlow, zb)], [B[0], B[1], zb], B);
  }
  return W;
}
/** The start curve of a hose: the way points rounded by circles of the minimal radius, resampled; returns N + 1 points. */
function hsCurve(h, drop) {
  const P = roundPath(hsWay(h, drop), h.R, true).pts;
  return hsResample(P, HS_N);
}
/** The droop (mm) that makes the start curve of the hose h as long as the hose (len), not lower than the floor: bisection (the length grows with the droop). */
function hsSlack(h, floor) {
  const lo0 = 0,
    hi0 = Math.max(0, h.A[2] - (floor + h.r + 30));
  let lo = lo0,
    hi = hi0;
  if (hsLen(hsCurve(h, 0)) >= h.len) return 0;
  if (hsLen(hsCurve(h, hi)) < h.len) return hi;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (hsLen(hsCurve(h, m)) < h.len) lo = m;
    else hi = m;
  }
  return lo;
}
/** The smallest bending radius (mm) of a polyline (a circle through the points at a distance of about 30 mm along the line); Infinity for a straight one. */
function hsMinRadius(pts, skip = 0) {
  let best = Infinity;
  const seg = hsLen(pts) / (pts.length - 1),
    st = Math.max(1, Math.round(30 / seg));
  for (let i = st + skip; i + st < pts.length - skip; i++) {
    const a = pts[i - st],
      b = pts[i],
      c = pts[i + st];
    const ab = Math.hypot(...a.map((v, k) => v - b[k])),
      bc = Math.hypot(...c.map((v, k) => v - b[k])),
      ac = Math.hypot(...a.map((v, k) => v - c[k]));
    const ux = a.map((v, k) => b[k] - v),
      vx = c.map((v, k) => v - a[k]);
    const cr = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
    const area2 = Math.hypot(...cr); // twice the area of the triangle
    if (area2 > 1e-6) best = Math.min(best, (ab * bc * ac) / (2 * area2));
  }
  return best;
}
/** The smallest distance between the axes of two polylines minus the sum of their radii (negative — they cross). */
function hsClearance(p, q, rp, rq) {
  let m = Infinity;
  for (const a of p) for (const b of q) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  return m - rp - rq;
}
/** The deepest penetration (mm) of the hose of the radius r into the box (the axis-aligned solid { x0, x1, y0, y1, z0, z1 }); 0 or less — outside. */
function hsPenetration(pts, r, box) {
  let m = -Infinity;
  for (const p of pts) {
    const d = Math.min(
      p[0] - box.x0 + r,
      box.x1 - p[0] + r,
      p[1] - box.y0 + r,
      box.y1 - p[1] + r,
      p[2] - box.z0 + r,
      box.z1 - p[2] + r
    );
    m = Math.max(m, d);
  }
  return m;
}
/** Pushes the point p of a hose with the radius r out of the box when it is inside (along the axis of the least penetration); returns true when it moved. */
function hsOut(p, r, box) {
  const dx0 = p[0] - (box.x0 - r - 1),
    dx1 = box.x1 + r + 1 - p[0],
    dy0 = p[1] - (box.y0 - r - 1),
    dy1 = box.y1 + r + 1 - p[1],
    dz0 = p[2] - (box.z0 - r - 1),
    dz1 = box.z1 + r + 1 - p[2];
  if (dx0 <= 0 || dx1 <= 0 || dy0 <= 0 || dy1 <= 0 || dz0 <= 0 || dz1 <= 0) return false;
  const m = Math.min(dx0, dx1, dy0, dy1, dz0, dz1);
  if (m === dy0) p[1] -= dy0;
  else if (m === dy1) p[1] += dy1;
  else if (m === dx0) p[0] -= dx0;
  else if (m === dx1) p[0] += dx1;
  else if (m === dz0) p[2] -= dz0;
  else p[2] += dz1;
  return true;
}
/** True when the point p is behind the body (inside the footprint of the box in x and z, in front of the wall): the depth there is limited, only x and z may move to separate two hoses. */
const hsGap = (p, box) => p[0] > box.x0 - 10 && p[0] < box.x1 + 10 && p[2] < box.z1 + 10 && p[1] < box.y0;

/**
 * Routes the hoses. hoses: [{ A, B (ends [x, y, z]), kind ('in' | 'arch', see hsWay), top (the height of the arch), dx (+1 / −1: the side of B from A), xe (x where the hose leaves the gap behind the
 * body), yA (the depth in the gap), r (outer radius), R (minimal bending radius), len (length of the hose, mm) }]; env: { wall (the finished face y), floor (z), box (the solid of the machine
 * { x0, x1, y0, y1, z0, z1 } or null) }. Returns [{ pts, r, minR, slack }] in the order of the input. The solid and the wall are respected by every point, two hoses keep r1 + r2 + 5 mm
 * between the axes, the bending radius holds where the geometry allows it (the start curve is built of circles of the radius R). A hose whose loop is squeezed by a neighbour in the narrow
 * gap behind the body (sharper than HS_TIGHT of its radius) hangs 15 % less in the next attempt (of two such hoses — the one that hangs less already); the attempt with the softest bends is taken.
 */
export function hsSolve(hoses, env) {
  const hang = hoses.map(() => 1);
  const soft = res => Math.min(...res.map((x, k) => x.minR / hoses[k].R));
  let best = null;
  for (let t = 0; t <= HS_TRIES; t++) {
    const res = hsRelax(hoses, env, hang);
    if (!best || soft(res) > soft(best)) best = res;
    if (soft(best) >= HS_TIGHT) break;
    // only one hose at a time: two hoses that hang less together stay in each other's way
    const tight = res.map((x, k) => k).filter(k => res[k].minR < hoses[k].R * HS_TIGHT);
    hang[tight.reduce((a, k) => (res[k].slack <= res[a].slack ? k : a))] *= 0.85;
  }
  return best;
}
/** One attempt of hsSolve: the start curves with the droop scaled by hang[k] (0…1 per hose), pushed out of the solids and apart, smoothed. The same result as hsSolve. */
function hsRelax(hoses, env, hang) {
  const floor = env.floor == null ? 0 : env.floor;
  // the longer the chord, the lower the hose hangs: the hoses side by side nest into each other and do not touch at the bottom
  const chord = h => Math.hypot(h.B[0] - h.A[0], h.B[1] - h.A[1], h.B[2] - h.A[2]);
  const rank = hoses.map(h => hoses.filter(o => chord(o) > chord(h) + 1).length);
  const H = hoses.map((h, k) => {
    const sl = hsSlack(h, floor) * (1 - 0.2 * rank[k]) * hang[k];
    return { h, pts: hsCurve(h, sl), sl };
  });
  const fixed = (k, i) => {
    const n = H[k].pts.length;
    return i < HS_HEAD || i >= n - HS_HEAD;
  };
  const project = (k, i) => {
    const { pts, h } = H[k],
      p = pts[i];
    if (fixed(k, i)) return;
    if (env.wall != null && p[1] < env.wall + h.r + 1) p[1] = env.wall + h.r + 1;
    if (p[2] < floor + h.r + 5) p[2] = floor + h.r + 5;
    if (env.box) {
      const b = env.box;
      // behind the body the hose lies in the gap: the middle of the free depth
      if (p[0] > b.x0 - h.r && p[0] < b.x1 + h.r && p[2] < b.z1 + h.r && p[1] < b.y0 + h.r) {
        const lo = (env.wall || 0) + h.r + 1,
          hi = b.y0 - h.r - 1;
        p[1] = hi >= lo ? Math.max(lo, Math.min(hi, p[1])) : (lo + hi) / 2;
      } else hsOut(p, h.r, b);
    }
  };
  /** One pass of smoothing of the hose k with the weight w — only around the places that bend sharper than the hose allows (smoothing everywhere would take the slack out of the hose). */
  const smooth = (k, w) => {
    const { pts, h } = H[k];
    const src = pts.map(p => p.slice());
    const st = Math.max(1, Math.round(30 / (hsLen(pts) / (pts.length - 1))));
    const sharp = new Array(pts.length).fill(false);
    for (let i = st; i + st < pts.length; i++)
      if (hsMinRadius([src[i - st], src[i], src[i + st]]) < h.R * 1.05)
        for (let j = Math.max(1, i - st); j <= Math.min(pts.length - 2, i + st); j++) sharp[j] = true;
    for (let i = 1; i < pts.length - 1; i++) {
      if (fixed(k, i)) continue;
      if (sharp[i]) for (let j = 0; j < 3; j++) pts[i][j] += w * ((src[i - 1][j] + src[i + 1][j]) / 2 - src[i][j]);
      project(k, i);
    }
  };
  /** One pass of pushing the hoses apart (every pair of samples nearer than r1 + r2 + gap); returns the number of pairs that were pushed. */
  const separate = () => {
    let n = 0;
    for (let a = 0; a < H.length; a++)
      for (let b = a + 1; b < H.length; b++) {
        const need = H[a].h.r + H[b].h.r + HS_GAP + 1;
        for (let i = 0; i < H[a].pts.length; i++)
          for (let j = 0; j < H[b].pts.length; j++) {
            const p = H[a].pts[i],
              q = H[b].pts[j];
            const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
            const dl = Math.hypot(...d);
            if (dl >= need) continue;
            n++;
            // in the gap behind a body only x and z may change
            const flat = env.box && (hsGap(p, env.box) || hsGap(q, env.box));
            if (flat) d[1] = 0;
            let m = Math.hypot(...d);
            if (m < 1e-3) {
              d[0] = 0;
              d[1] = 0;
              d[2] = a < b ? 1 : -1;
              m = 1;
            }
            const push = (need - (flat ? m : dl)) / 2 + 0.2;
            const fa = fixed(a, i) ? 0 : fixed(b, j) ? 1 : 0.5,
              fb = fixed(b, j) ? 0 : fixed(a, i) ? 1 : 0.5;
            for (let c = 0; c < 3; c++) {
              p[c] += (d[c] / m) * push * 2 * fa;
              q[c] -= (d[c] / m) * push * 2 * fb;
            }
            if (!fixed(a, i)) project(a, i);
            if (!fixed(b, j)) project(b, j);
          }
      }
    return n;
  };
  for (let it = 0; it < 30; it++) {
    for (let k = 0; k < H.length; k++) for (let i = 0; i < H[k].pts.length; i++) project(k, i);
    separate();
  }
  // the bending radius and the clearance together: smooth the hoses that bend too sharply, push apart again, until both hold
  for (let t = 0; t < 40; t++) {
    let bad = 0;
    for (let k = 0; k < H.length; k++)
      if (hsMinRadius(H[k].pts) < H[k].h.R * 1.05) {
        bad++;
        smooth(k, 0.25);
      }
    if (separate()) bad++;
    if (!bad) break;
  }
  for (let k = 0; k < H.length; k++) for (let i = 0; i < H[k].pts.length; i++) project(k, i);
  return H.map(x => ({ pts: x.pts, r: x.h.r, minR: hsMinRadius(x.pts), slack: x.sl }));
}
