/**
 * blocks/electrical/panel-boxes
 *
 * The enclosures of the panel: records of the library (section «electrical», type «panelbox», tools/sc-din.py) — a new enclosure is a new record, no code.
 * `meta`: mount — how it is mounted (`PBOX_MOUNT`), mod — modules, rows × per (cap — the places of a row with the spare ones), z — the axes of the rails from the middle of the box,
 * W × H × D, back — the plane of its back (0 — on the wall, more — in the wall), rail — the flange faces of the rails (y, from the face of the wall, into the wall +),
 * frame [W, H, how far it stands out], niche { brick, gkl: [W, H, depth] } (est — the maker gives none), door { w, h, x, y } — its hinge is at x, y.
 * Parts of a model: box, frame, cover, door; the rails are drawn by the panel (`rail3D`).
 */
import { libModel, libModelPut, libModelsOf } from '../catalog/index.js';

/** Mountings: key → the name, the letters of the article (ЭЩ-…), in — it is set into the wall. */
export const PBOX_MOUNT = {
  surface: { n: 'Накладной (на стену)', nm: 'накладной', a: 'Н' },
  flush: { n: 'Встраиваемый (в нишу)', nm: 'встраиваемый', a: 'В', in: true },
  ip65: { n: 'Влагозащищённый IP65', nm: 'влагозащищённый IP65', a: 'IP65' },
  micro: { n: 'Малый накладной', nm: 'малый накладной', a: 'М' },
  media: { n: 'Слаботочный, металлическая дверца', nm: 'слаботочный встраиваемый', a: 'С', in: true },
  mediap: { n: 'Слаботочный, пластик', nm: 'слаботочный встраиваемый, пластик', a: 'СП', in: true }
};
/** The enclosures of a mounting by the number of modules. */
export const boxesOf = mount =>
  libModelsOf('electrical', 'panelbox')
    .filter(r => r.meta.mount === mount)
    .sort((a, b) => a.meta.mod - b.meta.mod);
/**
 * The enclosure of a mounting: of the number of modules chosen (the next larger when there is no such one), or by the places needed; the largest when none is enough.
 * @param {string} mount
 * @param {number} [box] modules chosen by hand
 * @param {number} [need] modules needed
 * @returns {object} library record
 */
export function boxPick(mount, box, need) {
  const L = boxesOf(PBOX_MOUNT[mount] ? mount : 'surface'),
    n = box || need || 0;
  return L.find(r => r.meta.mod >= n) || L[L.length - 1];
}
/** The internal article of an enclosure: ЭЩ-В-24, ЭЩ-Н-12, ЭЩ-IP65-12, ЭЩ-С-36. */
export const boxArt = r => `ЭЩ-${PBOX_MOUNT[r.meta.mount].a}-${r.meta.mod}`;
/**
 * The place an enclosure takes in the wall, mm: by the material of the wall (the niche in a frame wall is smaller than in masonry).
 * @param {object} meta of the record
 * @param {boolean} [gkl] a wall of plasterboard sheets on a frame
 * @returns {{W: number, H: number, D: number}|null}
 */
export function boxNicheOf(meta, gkl) {
  const q = meta.niche && meta.niche[gkl ? 'gkl' : 'brick'];
  return q ? { W: q[0], H: q[1], D: q[2] } : null;
}
/**
 * Draws an enclosure (y — from the face of the wall, z0 — its bottom): the box, the frame, the cover, the door open by 105° or closed. Until the model is loaded —
 * a block of the size of the enclosure (an open one — its back and the edge).
 * @param {object} mb mesh builder
 * @param {object} rec library record
 * @param {number} z0 the bottom of the box
 * @param {{cover: boolean, door: string}} o door — 'open' / 'closed' / 'none'
 */
export function box3D(mb, rec, z0, o) {
  const M = rec.meta,
    m = libModel(rec.id),
    zc = z0 + M.H / 2,
    yb = M.back,
    yf = M.back - M.D;
  if (!m) {
    mb.tag(rec.name);
    if (o.door === 'closed') mb.box(-M.W / 2, yf, z0, M.W / 2, yb, z0 + M.H, '#e6e7e3');
    else mb.box(-M.W / 2, yb - 2, z0, M.W / 2, yb, z0 + M.H, '#e6e7e3');
    return;
  }
  const at = (x, y, z) => [x, y, zc + z],
    put = (id, map) => m.parts[id] && libModelPut(mb, m, [id], map, false, undefined, true, { ownLod: true });
  put('box', at);
  put('frame', at);
  if (o.cover) put('cover', at);
  if (!M.door || o.door === 'none') return;
  if (o.door === 'closed') return void put('door', at);
  const a = (-105 * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    hx = M.door.x,
    hy = M.door.y;
  put('door', (x, y, z) => [hx + (x - hx) * c - (y - hy) * s, hy + (x - hx) * s + (y - hy) * c, zc + z]);
}
/** Is the inside seen through the door: a glazed door, or none at all. */
export function boxSeen(rec, door) {
  const m = libModel(rec.id);
  return door !== 'closed' || !rec.meta.door || !m || (m.parts.door || []).some(c => c.op < 1);
}
