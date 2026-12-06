/**
 * blocks/plumbing/drain-vario
 *
 * The Viega Advantix Vario channel in the floor drain fixture (FIXK.fdrain, cfg.model 'vario') from the models of the manufacturer: the section of the profile (type vdr, part `sec`) is
 * extruded to the cut length of the channel, its two end pieces stand at the ends, the siphon with the outlet and the legs (type vleg, one leg of the kit) come from the same files.
 * The old procedural graphics of the channel are gone: until the models are loaded nothing is drawn. The mounting height, the port, the checks and the bill of materials stay in drains.js.
 */
import { profileExtrude } from '../../core/profile.js';
import { libModel, libModelInfo, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** The distance of the outer legs from the ends of the section in the model, mm (505 from the middle of the section of 1202 mm: 601 − 505), and the offset of the inner pair. */
const VD_END = 96,
  VD_INNER = 215,
  /** The least distance between two legs of a cut channel, mm (the legs of the model are 215–290 mm apart). */
  VD_GAP = 100;
/** True for the Vario channel of the fixture (cfg.model). */
export const vdIs = c => !!c && c.model === 'vario';
/** The records of the Vario channel and of its leg in the database: { u (channel), g (leg) } (null while the database has none). */
function vdRecs() {
  const u = libModelsOf('plumbing', 'vdr')[0] || null,
    g = libModelsOf('plumbing', 'vleg')[0] || null;
  return u && g ? { u, g } : null;
}
/** The height of the kit by the model, mm: from the feet of the legs (and the foot of the siphon) to the top of the channel, or 0 when the database has no model. */
export function vdStack() {
  const R = vdRecs();
  return R ? R.u.meta.stack : 0;
}
/** The cache key part of the 3D item: the flags that the models are loaded. */
export function vdKey() {
  const R = vdRecs();
  return R ? [libModelReady(R.u.id), libModelReady(R.g.id)] : 0;
}
/** The x of the legs of a channel of the cut length L (local frame, the middle of the channel is 0): the two outer ones at the distance of the model from the ends, the inner pair when it fits. */
function vdLegX(L) {
  const o = L / 2 - VD_END,
    xs = [-o, o];
  if (o - VD_INNER >= VD_GAP) xs.push(-VD_INNER, VD_INNER);
  return xs.sort((a, b) => a - b);
}
/**
 * Draws the channel: the middle of its section at (0, y), the top of the profile at z, the feet of the legs on the plate zs. L is the cut length (the section between the end pieces).
 * Returns false while a model is not loaded (the loading starts).
 */
export function vdBuild(mb, L, y, z, zs) {
  const R = vdRecs();
  if (!R) return false;
  const U = libModel(R.u.id),
    G = libModel(R.g.id);
  if (!U || !G) return false;
  const m = R.u.meta;
  profileExtrude(mb, R.u.id, (s, u, v) => [s, y + u, z + v], -L / 2, L / 2);
  const e = (m.len - L) / 2; // the end pieces of the model stand at the ends of the section of 1202 mm
  libModelPut(mb, U, ['endl'], (px, py, pz) => [px + e, y + py, z + pz]);
  libModelPut(mb, U, ['endr'], (px, py, pz) => [px - e, y + py, z + pz]);
  libModelPut(mb, U, ['sif', 'spout'], (px, py, pz) => [px, y + py, z + pz]);
  // the legs: the foot on the plate, the clamp at the body; the rods between them follow the height of the floor
  const g = R.g.meta,
    zt = z - m.stack, // the foot level of the legs of the model under this channel
    dz = zt - zs,
    col = '#4a4f55';
  for (const x of vdLegX(L)) {
    libModelPut(mb, G, ['foot'], (px, py, pz) => [x + px, y + py, zs + pz]);
    libModelPut(mb, G, ['up'], (px, py, pz) => [x + px, y + py, zt + pz]);
    if (dz > 0.5) {
      mb.tag('Стержни опоры');
      for (const r of g.rods) mb.tube([x, y + r.y, zs + g.cutZ - 0.5], [x, y + r.y, zt + g.cutZ + 0.5], r.r, col, 10);
      mb.tag('');
    }
  }
  return true;
}
/** The record of the channel for the panel and the notes: { stack, siphon: { outY, outZ } } or null. */
export function vdInfo() {
  const R = vdRecs();
  return R ? libModelInfo(R.u.id).meta : null;
}
