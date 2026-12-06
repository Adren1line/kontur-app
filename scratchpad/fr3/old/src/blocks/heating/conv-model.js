/**
 * blocks/heating/conv-model
 *
 * The in-floor convector from the models of the library (Aquilo FMK, `heating/conv`, tools/gen-aquilo-fmk.js): the model of the
 * nearest size is stretched to the length, width and depth of the item. The record of a model (`meta`) says where the stretch is
 * allowed: the end with the openings and the stubs travels along x as a whole (`cut`), the openings travel across and in depth as a
 * whole (`yr`, `zr`), the slats of the grille are one module repeated with the measured pitch (`bar`), so the pitch of the grille does
 * not depend on the length. Frame of the item: x along the length from the middle, y from the wall (the near edge at `y0`), z up
 * from the finished floor (the top of the grille is z = 0, the bottom of the trough is z = −depth).
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** Allowed ratio of the size of the item to the size of the model: beyond it the stretch is clamped (the plan outline keeps the true size). */
const CONV_K = [0.7, 1.4];
/** Size v clamped to the allowed stretch of the model size k (0,7…1,4). */
const convClamp = (v, k) => Math.max(k * CONV_K[0], Math.min(k * CONV_K[1], v));

/** Records of the convector models (those with the measured `meta`). */
function convModels() {
  return libModelsOf('heating', 'conv').filter(m => m.meta && m.meta.w && m.meta.h);
}
/**
 * The record of the model closest to the width w and the depth d of the item (by the ratio of the sizes, within the range of the stretch
 * while there is such a model), or null when there are no models: of the sizes of the program (180…380 × 75…150) the exact ones are 180 × 90 and 180 × 110, the rest are stretched by 0,83…1,28.
 */
function convPick(w, d) {
  let best = null,
    bc = Infinity;
  for (const m of convModels()) {
    // the ratio outside the allowed range of the stretch costs more than any size of the catalogue
    const rw = w / m.meta.w,
      rd = d / m.meta.h;
    const out = r => (r < CONV_K[0] || r > CONV_K[1] ? 10 : 0);
    const c = Math.abs(Math.log(rw)) + Math.abs(Math.log(rd)) + out(rw) + out(rd);
    if (c < bc - 1e-9) ((bc = c), (best = m));
  }
  return best;
}
/** Number of the slats of the grille of a convector of the length L (the pitch of the model, the margins of the model at the ends). */
function convSlats(m, L) {
  const b = m.meta.bar;
  return Math.max(1, Math.floor((L - b.rm - b.x0 - b.w) / b.pitch) + 1);
}
/** Key of readiness of the model of the convector (for the 3D key: the item is rebuilt when the file arrives): '1' / '0', '' without models. */
export function convReady(M) {
  const rec = convPick(M.D, M.H);
  return rec ? (libModelReady(rec.id) ? '1' : '0') : '';
}
/**
 * Maps of the points of the model into the frame of the item: { x, y, z } functions of one coordinate of the file. L, D, H — length, width
 * (across) and depth of the item; y0 — the near edge from the wall. The openings of the end wall keep their size and the distance to
 * the top (`zr`), the stretch goes into the walls, the bottom and the span between the end and the left wall.
 */
function convMaps(m, L, D, H, y0) {
  const k = m.meta;
  const Dw = convClamp(D, k.w),
    Hh = convClamp(H, k.h);
  const dL = L - k.len,
    dW = Dw - k.w;
  const [ya, yb] = k.yr;
  return {
    x: x => (x < k.cut ? x : x + dL) - L / 2,
    y: y => y0 + (y <= ya ? y : y >= yb ? y + dW : y + dW / 2),
    // deeper than the model: the stretch goes into the walls and the bottom below the openings (they keep their size and their distance
    // to the top); shallower: the trough below the grille is compressed as a whole (the zone under the openings is too thin to take it)
    z:
      Hh < k.h
        ? z => (z >= k.bar.z0 ? z - k.h : -Hh + (z * (Hh - 20)) / k.bar.z0)
        : z => (z >= k.zr ? z - k.h : -Hh + (z * (Hh - k.h + k.zr)) / k.zr)
  };
}
/**
 * Puts the convector into the mesh builder: the model (trough, exchanger with the stubs, end wall with the openings) stretched to the item and
 * the slats of the grille. Returns false while the model is not loaded (the caller draws the placeholder by the size).
 * @param {object} mb mesh builder
 * @param {{W:number,H:number,D:number,c:object}} M model of the item (radModel): length, depth, width, the config
 * @param {number} y0 distance from the wall to the near edge, mm
 */
export function convBuild(mb, M, y0) {
  const rec = convPick(M.D, M.H);
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const T = convMaps(rec, M.W, M.D, M.H, y0);
  const body = (x, y, z) => [T.x(x), T.y(y), T.z(z)];
  libModelPut(mb, m, ['body'], body, false, undefined, true);
  const b = rec.meta.bar,
    n = convSlats(rec, M.W);
  for (let i = 0; i < n; i++)
    libModelPut(mb, m, ['bar'], (x, y, z) => [x + i * b.pitch - M.W / 2, T.y(y), T.z(z)], false, M.c.grille, true);
  return true;
}
/**
 * Connection points of the convector in the frame of the item: the free ends of the two stubs of the exchanger (G½″ internal, by the catalogue),
 * which lie on the axes of the openings of the end wall; the direction is out through the opening (+x). T1 (supply) is the stub nearer to the wall.
 * Computed from the record of the model (no geometry is needed, so the points do not depend on the load of the file). Null without models.
 * @param {{W:number,H:number,D:number}} M model of the item (radModel)
 * @param {number} y0 distance from the wall to the near edge, mm
 * @returns {Array<{p:number[],dir:number[],line:number,n:string}>|null}
 */
export function convPorts(M, y0) {
  const rec = convPick(M.D, M.H);
  if (!rec) return null;
  const k = rec.meta,
    T = convMaps(rec, M.W, M.D, M.H, y0);
  const xe = T.x(k.stub.x[1]);
  return k.holes.map((h, i) => ({
    p: [xe, T.y(h.y), T.z(k.stub.z)],
    dir: [1, 0, 0],
    line: i,
    n: i ? 'Т2 обратка (конвектор)' : 'Т1 подача (конвектор)'
  }));
}
