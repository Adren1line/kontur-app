/**
 * blocks/building/openings/glazing-bars.js
 *
 * Glazing bars of a window («раскладка», шпросы): a grid of bars in every glass, cut by the arch, and rays in the arched part with an inner arc. The
 * layout is plain geometry (muntLayout: flat polygons in the plane of the glass), the 3D parts are laid from it (muntMesh); the specification takes the
 * lengths from the same layout. The settings live in the window, `cfg.munt` (muntDefaults); no settings — no bars, as in the old projects.
 */
import { clamp } from '../../../core/geom.js';
import { extrude } from '../../../core/mesh.js';
import { areaXZ, boxXZ, clipBox, clipHalfXZ } from './opening-outline.js';

/** Where the bars are. */
export const MUNT_KIND = { in: 'Внутри стеклопакета', over: 'Накладная с двух сторон' };
/** What fills the arched part. */
export const MUNT_TOP = { rays: 'Лучи', grid: 'Сетка, подрезанная аркой', none: 'Без раскладки' };
/**
 * Settings of the bars: kind, w — visible width, nx × nz — fields of one glass (in an arched one — under the springing line), top — the arched part, rays —
 * their number, ray0 — the angle of the first ray from the horizon (0 — evenly), ring — the inner arc, ringK — its radius in % of the arch.
 */
export function muntDefaults() {
  return {
    on: false,
    kind: 'in',
    w: 26,
    nx: 2,
    nz: 3,
    top: 'rays',
    rays: 2,
    ray0: 45,
    ring: false,
    ringK: 40
  };
}
/** The part of a polygon inside a convex counter-clockwise outline. */
function clipConvexXZ(pts, by) {
  let q = pts;
  for (let i = 0; i < by.length && q.length; i++) {
    const a = by[i],
      b = by[(i + 1) % by.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const nx = -(b[1] - a[1]) / l,
      nz = (b[0] - a[0]) / l;
    q = clipHalfXZ(q, nx, nz, nx * a[0] + nz * a[1]);
  }
  return areaXZ(q) < 1 ? [] : q;
}
/** Distance from c along the unit vector (dx, dz) to the convex outline. */
function rayOut(c, dx, dz, by) {
  let r = Infinity;
  for (let i = 0; i < by.length; i++) {
    const a = by[i],
      b = by[(i + 1) % by.length];
    const ex = b[0] - a[0],
      ez = b[1] - a[1],
      k = dx * ez - dz * ex;
    if (Math.abs(k) < 1e-9) continue;
    const t = ((a[0] - c[0]) * ez - (a[1] - c[1]) * ex) / k,
      s = ((a[0] - c[0]) * dz - (a[1] - c[1]) * dx) / k;
    if (t > 1e-6 && s >= -1e-6 && s <= 1 + 1e-6) r = Math.min(r, t);
  }
  return isFinite(r) ? r : 0;
}
/** Angles of the rays, radians from the right horizon: n rays from ray0 to 180° − ray0, or evenly over the half-turn when ray0 is 0. */
function rayAngles(n, ray0) {
  const k = clamp(Math.round(+n || 0), 0, 24);
  if (!k) return [];
  if (k === 1) return [Math.PI / 2];
  const f = clamp(+ray0 || 0, 0, 85);
  const a0 = f > 0 ? f : 180 / (k + 1);
  return Array.from({ length: k }, (_, i) => ((a0 + ((180 - 2 * a0) * i) / (k - 1)) * Math.PI) / 180);
}
/**
 * The bars of one glass.
 * @param {number[][]} glass outline of the visible glass, convex, counter-clockwise [[x, z], …]
 * @param {object} m settings (muntDefaults)
 * @param {{cx:number, zs:number}|null} arch axis of the window and the height of the springing line; null — a straight window
 * @returns {{poly:number[][], len:number, t:'v'|'h'|'ray'|'ring'}[]} flat pieces (joints without overlaps) and their lengths, mm
 */
export function muntLayout(glass, m, arch) {
  if (!m || !m.on || !glass || glass.length < 3) return [];
  const w = Math.max(5, +m.w || 26),
    h = w / 2,
    B = boxXZ(glass),
    out = [];
  const nx = clamp(Math.round(+m.nx || 1), 1, 20),
    nz = clamp(Math.round(+m.nz || 1), 1, 20);
  const put = (q, len, t) => {
    const poly = clipConvexXZ(q, glass);
    if (poly.length) out.push({ poly, len, t });
  };
  const box = (x0, x1, z0, z1) => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1]
  ];
  // real length of a straight bar: of what is left of it
  const lenOf = (q, vert) => {
    const poly = clipConvexXZ(q, glass);
    if (!poly.length) return 0;
    const b = boxXZ(poly);
    return vert ? b.z1 - b.z0 : b.x1 - b.x0;
  };
  const grid = (z0, z1) => {
    const xs = [];
    for (let i = 1; i < nx; i++) xs.push(B.x0 + ((B.x1 - B.x0) * i) / nx);
    for (const x of xs) {
      const q = box(x - h, x + h, z0, z1);
      put(q, lenOf(q, true), 'v');
    }
    for (let j = 1; j < nz; j++) {
      const z = z0 + ((z1 - z0) * j) / nz;
      const e = [B.x0, ...xs.flatMap(x => [x - h, x + h]), B.x1];
      for (let i = 0; i + 1 < e.length; i += 2) {
        const q = box(e[i], e[i + 1], z - h, z + h);
        put(q, lenOf(q, false), 'h');
      }
    }
  };
  const top = m.top in MUNT_TOP ? m.top : 'rays';
  if (!arch || B.z1 <= arch.zs + 1 || top === 'grid') {
    grid(B.z0, B.z1);
    return out;
  }
  // the glass goes under the springing line: the grid there and a bar on the line
  let hub = Math.max(arch.zs, B.z0);
  if (B.z0 < arch.zs - 2 * w) {
    grid(B.z0, arch.zs - h);
    const q = box(B.x0, B.x1, arch.zs - h, arch.zs + h);
    put(q, lenOf(q, false), 'h');
    hub = arch.zs + h;
  }
  if (top === 'none') return out;
  const c = [arch.cx, hub];
  const kR = m.ring ? clamp((+m.ringK || 40) / 100, 0.1, 0.9) : 0;
  const A = rayAngles(m.rays, m.ray0);
  const up = clipBox(glass, { z0: hub });
  if (!up.length) return out;
  A.forEach((a, i) => {
    const d = [Math.cos(a), Math.sin(a)],
      n = [-d[1], d[0]];
    const r1 = rayOut(c, d[0], d[1], up);
    if (!(r1 > 0)) return;
    const r0 = kR ? kR * r1 + h : 0;
    let q = [
      [c[0] + d[0] * r0 - n[0] * h, c[1] + d[1] * r0 - n[1] * h],
      [c[0] + d[0] * (r1 + w) - n[0] * h, c[1] + d[1] * (r1 + w) - n[1] * h],
      [c[0] + d[0] * (r1 + w) + n[0] * h, c[1] + d[1] * (r1 + w) + n[1] * h],
      [c[0] + d[0] * r0 + n[0] * h, c[1] + d[1] * r0 + n[1] * h]
    ];
    q = clipHalfXZ(q, 0, 1, hub);
    // neighbouring rays meet on their bisector
    for (const [b, s] of [
      [A[i - 1], 1],
      [A[i + 1], -1]
    ]) {
      if (b == null) continue;
      const g = (a + b) / 2;
      const nx1 = -Math.sin(g) * s,
        nz1 = Math.cos(g) * s;
      q = clipHalfXZ(q, nx1, nz1, nx1 * c[0] + nz1 * c[1]);
    }
    if (q.length) put(q, r1 - r0, 'ray');
  });
  if (kR) {
    const N = 32,
      R = Array.from({ length: N + 1 }, (_, i) => {
        const a = (Math.PI * i) / N,
          d = [Math.cos(a), Math.sin(a)];
        return [d, kR * rayOut(c, d[0], Math.max(d[1], 1e-6), up)];
      });
    const at = (i, dr) => [c[0] + R[i][0][0] * (R[i][1] + dr), c[1] + R[i][0][1] * (R[i][1] + dr)];
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i, 0), at(i + 1, 0)];
      put([at(i, -h), at(i, h), at(i + 1, h), at(i + 1, -h)], Math.hypot(b[0] - a[0], b[1] - a[1]), 'ring');
    }
  }
  return out;
}
/**
 * The bars in 3D: inside the glass unit — one layer between the panes, laid on — a bar on both faces.
 * @param {object} mb mesh builder in the frame (s, d, z) of the window
 * @param {object[]} bars muntLayout
 * @param {object} m settings
 * @param {number} g0 outer face of the glass unit (d)
 * @param {number} g1 inner face of the glass unit (d)
 * @param {string} colOut colour outside
 * @param {string} colIn colour inside
 */
export function muntMesh(mb, bars, m, g0, g1, colOut, colIn) {
  if (!bars.length) return;
  mb.tag('Раскладка');
  const lay =
    m.kind === 'over'
      ? [
          [g0 - 8, g0, colOut],
          [g1, g1 + 8, colIn]
        ]
      : [
          [g0 + 5, (g0 + g1) / 2, colOut],
          [(g0 + g1) / 2, g1 - 5, colIn]
        ];
  for (const [a, b, col] of lay) if (b - a > 0.5) for (const q of bars) platePoly(mb, q.poly, a, b, col);
}
/** A flat convex plate: the outline [[s, z], …] (counter-clockwise) between the depths d0 and d1. */
export function platePoly(mb, poly, d0, d1, col, op) {
  extrude(mb, (d, s, z) => [s, d, z], poly.slice().reverse(), d0, d1, col, true, op);
}
/** Total length of the bars, m. */
export const muntLen = bars => bars.reduce((t, b) => t + b.len, 0) / 1000;
