/**
 * blocks/building/walls/frame-parts.js
 *
 * Knauf frame parts from manufacturer models: the sections of the profiles ПС / ПН / ПП / ПНП (models/src/building/profile, the
 * generator extrudes the section to any length, core/profile.js) and the U-shaped direct hanger (models/src/building/hanger).
 * Every function returns false while the model is not loaded (the load starts) — the caller then draws its simple stand-in.
 * Units: mm.
 */
import { modelPlace, profileExtrude, profileReady } from '../../../core/profile.js';
import { ROD_EYE_H } from './profile-stock.js';

/**
 * Ids of the models of the frame (SolidCraft, tools/sc-profiles.py; the sections from the drawings of the owner, models/src/building/profile/gp-*):
 * per kind the marks by the nominal width of the web, mm → id; the model of the nearest mark is taken and the web is widened to the cavity (`widen`).
 */
const FRAME_MODELS = {
  ps: 'gp-ps-50x50',
  pn: 'gp-pn-50x40',
  pp: 'gp-pp-60x27',
  pnp: 'gp-pn-28x27',
  hanger: 'gp-hanger-u',
  crab: 'gp-crab-pp',
  clamp: 'gp-clamp-hanger',
  rod: 'gp-rod-eye'
};
/** Models of the stud ПС and the track ПН by the nominal web, mm (ПС 65 / ПН 65: the web is the mark, the drawing has no section of it). */
const PS_BY_W = { 50: 'gp-ps-50x50', 65: 'gp-ps-65x50', 75: 'gp-ps-75x50', 100: 'gp-ps-100x50' };
const PN_BY_W = { 50: 'gp-pn-50x40', 65: 'gp-pn-65x40', 75: 'gp-pn-75x40', 100: 'gp-pn-100x40' };
/** Distance between the legs of the hanger model (base 100 − 2 × 1 mm) and its leg height, mm: the callers scale the legs to the profile and to the gap by these. */
export const HANGER_W = 58;
export const HANGER_H = 120;
/**
 * Builds a fastening or a connector of the frame (a hanger, a clamp, a crab, a rod with an eye) as a small detail: near-only and cut into
 * cells (core/mesh.js `det`), so that a ceiling seen from afar does not draw thousands of them. Returns what the builder returns.
 */
function detPut(mb, build) {
  const d0 = mb.det ? mb.det() : false;
  if (mb.det) mb.det(true);
  try {
    return build();
  } finally {
    if (mb.det) mb.det(d0);
  }
}
/** Nearest model of a table by the web width w. */
const nearestMark = (T, w) =>
  T[
    Object.keys(T)
      .map(Number)
      .reduce((a, k) => (Math.abs(k - w) < Math.abs(a - w) ? k : a), 50)
  ];
/** Cache key part of the frame drawings: which of the models are loaded (the drawing changes when one arrives). */
const frameModelsKey = () =>
  [...Object.values(FRAME_MODELS), ...Object.values(PS_BY_W), ...Object.values(PN_BY_W)].map(id => profileReady(id));
/** Web width of the model of a mark (outer, from the drawing): ПС 50 → 50, 65 → 65, 75 → 74, 100 → 99; ПН 51 / 65 / 75 / 100. */
const WEB = {
  'gp-ps-50x50': 50,
  'gp-ps-65x50': 64,
  'gp-ps-75x50': 74,
  'gp-ps-100x50': 99,
  'gp-pn-50x40': 51,
  'gp-pn-65x40': 65,
  'gp-pn-75x40': 75,
  'gp-pn-100x40': 100
};
/** Thickness of the steel, mm (the names of Knauf «…х0,6»; checked by the mass of 1 m of the table). */
const T_ST = 0.6;
/**
 * Stud ПС: web on the plane x (flanges go to dir = ±1), across the cavity y0…y1 (web outer width = the inner width of the track),
 * along z from z0 to z1. tag — name of the part. A stud with a narrower web (nested one) — opt.nest, mm.
 */
export function studPut(mb, x, dir, y0, y1, z0, z1, tag, nest = 0) {
  const yc = (y0 + y1) / 2;
  const id = nearestMark(PS_BY_W, y1 - y0);
  // the web of the stud = the inner width of the track (the cavity − 2 × steel), the nested stud is narrower by `nest`
  return profileExtrude(mb, id, (s, u, v) => [x + dir * v, yc + u, z0 + s], 0, z1 - z0, {
    tag,
    far: true,
    widen: y1 - y0 - 2 * T_ST - nest - WEB[id]
  });
}
/**
 * Track ПН: web on the plane z (up — flanges upwards from z, otherwise downwards), the cavity y0…y1 across (web outer width = y1 − y0),
 * along x from x0 to x1.
 */
export function trackPut(mb, x0, x1, y0, y1, z, up, tag) {
  if (x1 - x0 < 1) return true;
  const yc = (y0 + y1) / 2;
  const id = nearestMark(PN_BY_W, y1 - y0);
  return profileExtrude(mb, id, (s, u, v) => [x0 + s, yc + u, up ? z + v : z - v], 0, x1 - x0, {
    tag,
    far: true,
    widen: y1 - y0 - WEB[id]
  });
}
/** Ceiling profile ПП 60/27 along a line: web at z, flanges up, the axis at (x, y) → (x2, y2), tag — name of the part. */
export function ceilProfPut(mb, x, y, x2, y2, z, tag) {
  const L = Math.hypot(x2 - x, y2 - y) || 1,
    ex = (x2 - x) / L,
    ey = (y2 - y) / L;
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [x + ex * s - ey * u, y + ey * s + ex * u, z + v], 0, L, {
    tag,
    far: true
  });
}
/**
 * Edge track ПНП 28/27 of a ceiling in the frame of the edge (x along the edge, y into the room): the web stands on the wall (y = 0),
 * the flanges 27 mm into the room, the lower flange carries the sheet at z0 (the web is 28 high).
 */
export function ceilTrackPut(mb, L, z0, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [s, v, z0 + 14 + u], 0, L, { tag, far: true });
}
/**
 * Direct hanger (U): the base lies on the plane of the fixing (the slab, the base wall), the legs go from it along the unit vector
 * `up`, the base runs along `ex`, the strap is 30 mm wide along `ew`. o — the middle of the base; the legs are kx times closer (to the
 * width of the profile between them), ky times longer (to the gap). The model (drawing of the owner, SolidCraft) is 60 × 30 × 120 mm (the bends at ±30, the ears of the tongues stick out to ±44.5), 58 between the legs (HANGER_W), 1 mm sheet; kx = the wanted distance between the legs / HANGER_W, ky = the wanted height / HANGER_H.
 */
export function hangerPut(mb, o, ex, ew, up, kx, ky) {
  return detPut(mb, () => hangerPut0(mb, o, ex, ew, up, kx, ky));
}
/** The body of `hangerPut`: the model of the hanger placed by the three axes. */
function hangerPut0(mb, o, ex, ew, up, kx, ky) {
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
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [xc + u, y0 + dir * v, z0 + s], 0, z1 - z0, {
    tag,
    far: true
  });
}
/** Lining track ПНП 28/27 on the floor: the web (28 wide across, centre yc) on the plane z, the flanges 27 mm up, along x from x0 to x1. */
export function liningTrackPut(mb, x0, x1, yc, z, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [x0 + s, yc + u, z + v], 0, x1 - x0, { tag, far: true });
}
/**
 * One-level connector «краб» (the model of the drawing of ООО «Металлист») at the crossing of two ПП: the middle of the plate over the point (x, y), the plate's
 * underside on the plane z (the flange edges of the profiles), the 8 lugs go down along the flanges. Returns false while the model is not loaded.
 */
export function crabPut(mb, x, y, z) {
  return detPut(mb, () => modelPlace(mb, FRAME_MODELS.crab, (px, py, pz) => [x + px, y + py, z + pz], false));
}
/**
 * Hanger with a clamp for ПП 60×27 (the model computed by the scheme of the table): the bottom of the hook on the plane z (the web of the profile), the plate across the profile
 * (60 wide), (dx, dy) — the unit vector along the profile. The rod goes through the hole at z + CLAMP_HOLE_Z. Returns false while the model is not loaded.
 */
export function clampPut(mb, x, y, z, dx, dy) {
  return detPut(mb, () =>
    modelPlace(mb, FRAME_MODELS.clamp, (px, py, pz) => [x + dx * px - dy * py, y + dy * px + dx * py, z + pz], false)
  );
}
/**
 * Rod Ø4 with an eye from the slab (the top of the eye at zTop) down to the clamp (z of the hole zLow): the model gives the eye and a 50 mm stub, the rest is a tube.
 * Returns false while the model is not loaded (then the rod is a plain tube).
 */
export function rodPut(mb, x, y, zTop, zLow) {
  const H = 50 + ROD_EYE_H; // the model: the stub 50 + the drop-shaped eye
  const ok = detPut(mb, () => modelPlace(mb, FRAME_MODELS.rod, (px, py, pz) => [x + px, y + py, zTop - H + pz], false));
  mb.tag('Тяга подвеса с ушком');
  if (zTop - H > zLow + 0.5) mb.tube([x, y, zLow], [x, y, zTop - H], 2, '#9aa1a9', 8);
  return ok;
}
