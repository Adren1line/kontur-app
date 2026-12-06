/**
 * blocks/building/walls/frame-parts.js
 *
 * Knauf frame parts from manufacturer models: the sections of the profiles ПС / ПН / ПП / ПНП (models/src/building/profile, the
 * generator extrudes the section to any length, core/profile.js) and the U-shaped direct hanger (models/src/building/hanger).
 * Every function returns false while the model is not loaded (the load starts) — the caller then draws its simple stand-in.
 * Units: mm.
 */
import { modelPlace, profileExtrude, profileReady } from '../../../core/profile.js';

/** Ids of the Knauf models used by the frames: stud, wall track, ceiling profile, ceiling track, direct hanger. */
const FRAME_MODELS = {
  ps: 'knauf-ps-50x50',
  pn: 'knauf-pn-50x40',
  pp: 'knauf-pp-60x27',
  pnp: 'knauf-pnp-28x27',
  hanger: 'knauf-hanger-u'
};
/** Cache key part of the frame drawings: which of the models are loaded (the drawing changes when one arrives). */
const frameModelsKey = () => Object.values(FRAME_MODELS).map(id => profileReady(id));
/** Web width of the model sections ПС 50/50 and ПН 50/40 (nominal 50): a wider profile of the family moves the halves apart. */
const NOM_W = 50;
/**
 * Stud ПС: web on the plane x (flanges go to dir = ±1), across the cavity y0…y1 (web outer width = the inner width of the track),
 * along z from z0 to z1. tag — name of the part. A stud with a narrower web (nested one) — opt.nest, mm.
 */
export function studPut(mb, x, dir, y0, y1, z0, z1, tag, nest = 0) {
  const yc = (y0 + y1) / 2;
  return profileExtrude(mb, FRAME_MODELS.ps, (s, u, v) => [x + dir * v, yc + u, z0 + s], 0, z1 - z0, {
    tag,
    widen: y1 - y0 - NOM_W - nest
  });
}
/**
 * Track ПН: web on the plane z (up — flanges upwards from z, otherwise downwards), the cavity y0…y1 across (web outer width = y1 − y0),
 * along x from x0 to x1.
 */
export function trackPut(mb, x0, x1, y0, y1, z, up, tag) {
  if (x1 - x0 < 1) return true;
  const yc = (y0 + y1) / 2;
  return profileExtrude(mb, FRAME_MODELS.pn, (s, u, v) => [x0 + s, yc + u, up ? z + v : z - v], 0, x1 - x0, {
    tag,
    widen: y1 - y0 - NOM_W
  });
}
/** Ceiling profile ПП 60/27 along a line: web at z, flanges up, the axis at (x, y) → (x2, y2), tag — name of the part. */
export function ceilProfPut(mb, x, y, x2, y2, z, tag) {
  const L = Math.hypot(x2 - x, y2 - y) || 1,
    ex = (x2 - x) / L,
    ey = (y2 - y) / L;
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [x + ex * s - ey * u, y + ey * s + ex * u, z + v], 0, L, {
    tag
  });
}
/**
 * Edge track ПНП 28/27 of a ceiling in the frame of the edge (x along the edge, y into the room): the web stands on the wall (y = 0),
 * the flanges 27 mm into the room, the lower flange carries the sheet at z0 (the web is 28 high).
 */
export function ceilTrackPut(mb, L, z0, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [s, v, z0 + 14 + u], 0, L, { tag });
}
/**
 * Direct hanger (U): the base lies on the plane of the fixing (the slab, the base wall), the legs go from it along the unit vector
 * `up`, the base runs along `ex`, the strap is 30 mm wide along `ew`. o — the middle of the base; the legs are kx times closer (to the
 * width of the profile between them), ky times longer (to the gap). The model is 106 × 30 × 101 mm, 104 between the legs, 1 mm sheet.
 */
export function hangerPut(mb, o, ex, ew, up, kx, ky) {
  const X = ex.map(a => a * kx),
    Y = ew,
    Z = up.map(a => a * ky);
  const det =
    X[0] * (Y[1] * Z[2] - Y[2] * Z[1]) - X[1] * (Y[0] * Z[2] - Y[2] * Z[0]) + X[2] * (Y[0] * Z[1] - Y[1] * Z[0]);
  return modelPlace(
    mb,
    FRAME_MODELS.hanger,
    (px, py, pz) => [0, 1, 2].map(k => o[k] + X[k] * px + Y[k] * py + Z[k] * pz),
    det < 0
  );
}
/**
 * Lining profile ПП 60/27 standing in a cavity (the wall build-up sample): the web (60 wide along x, centre xc) lies on the plane y0,
 * the flanges go 27 mm to dir = ±1, the profile runs along z from z0 to z1.
 */
export function liningProfPut(mb, xc, y0, dir, z0, z1, tag) {
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [xc + u, y0 + dir * v, z0 + s], 0, z1 - z0, { tag });
}
/** Lining track ПНП 28/27 on the floor: the web (28 wide across, centre yc) on the plane z, the flanges 27 mm up, along x from x0 to x1. */
export function liningTrackPut(mb, x0, x1, yc, z, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [x0 + s, yc + u, z + v], 0, x1 - x0, { tag });
}
