import { hex2rgb } from '../blocks/catalog/assets.js';
import { rgbHex } from '../blocks/routing/engineering-data.js';
import { TAU } from './env.js';
import { roundPath } from './mesh.js';

/**
 * core/loft.js
 *
 * Mesh helpers on top of MB: superellipse rings, lofts, strips, caps, swept pipes.
 */





/* ---- loft helpers: superellipse rings, lofts, strips (all on MB) ---- */
export function seRing(cx, cy, a, b, nF, nB, z, N) {
  const r = [];
  for (let i = 0; i < N; i++) {
    const t = (i / N) * TAU,
      c = Math.cos(t),
      s = Math.sin(t),
      n = s < 0 ? nB : nF;
    r.push([
      cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n),
      cy + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n),
      z
    ]);
  }
  return r;
}
export function ringAt(r, z) {
  return r.map(p => [p[0], p[1], z]);
}
export function ringScale(r, cx, cy, a, b, z) {
  return r.map(p => [cx + (p[0] - cx) * a, cy + (p[1] - cy) * b, z]);
}
export function sanCap(mb, r, col, op) {
  let cx = 0,
    cy = 0,
    cz = 0;
  for (const p of r) {
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  cx /= r.length;
  cy /= r.length;
  cz /= r.length;
  for (let i = 0; i < r.length; i++) mb.tri3(col, [cx, cy, cz], r[i], r[(i + 1) % r.length], op);
}
export function sanStrip(mb, A, B, col, op) {
  const N = A.length;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    mb.tri3(col, A[i], A[j], B[j], op);
    mb.tri3(col, A[i], B[j], B[i], op);
  }
}
export function sanLoft(mb, rings, col, cap0, cap1, op) {
  for (let k = 0; k + 1 < rings.length; k++) sanStrip(mb, rings[k], rings[k + 1], col, op);
  if (cap0) sanCap(mb, rings[0], col, op);
  if (cap1) sanCap(mb, rings[rings.length - 1], col, op);
}
export function sanRingSolid(mb, O, I, z, h, col) {
  const o0 = ringAt(O, z),
    o1 = ringAt(O, z + h),
    i0 = ringAt(I, z),
    i1 = ringAt(I, z + h);
  sanStrip(mb, o0, o1, col);
  sanStrip(mb, i0, i1, col);
  sanStrip(mb, o1, i1, col);
  sanStrip(mb, o0, i0, col);
}
// polyline pipe with real bends (quadratic arcs at corners)
export function sanPipe(mb, pts, r, col, rad, seg) {
  rad = rad ?? r * 1.8;
  const RP = roundPath(pts, (i, deg, l1, l2) => Math.min(rad, l1 * 0.45, l2 * 0.45));
  mb.sweep(RP.pts, r, col, seg || 14);
}
export const sanShade = (c, k) => rgbHex(hex2rgb(c).map(v => v * k));

