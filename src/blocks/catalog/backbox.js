/**
 * blocks/catalog/backbox
 *
 * The backboxes of sockets and switches as records of the model library: the section «electrical», the type `backbox` (solid walls) and
 * `backboxh` (hollow walls, plasterboard). Everything the program knows about a box is in `meta` of its record: `mark` — the key kept in
 * the project (blk.box), `use` — 'std' (the usual one) or 'deep', `wall` — 'solid' or 'hollow', `dep` — the depth of the body, `niche` and
 * `nicheDep` — the hole in the wall, `pitch` — the step of a block, `link` — the parts of a joint, `ko` — the knock-outs. A new box (or another
 * model for the hollow walls) is a new record, not code.
 */
import { libModelsOf } from './model-lib.js';

/** Records of all backboxes: the solid walls first, the usual one first. */
export function backboxRecs() {
  const rank = r => (r.meta.use === 'std' ? 0 : r.meta.use === 'deep' ? 1 : 2);
  return ['backbox', 'backboxh'].flatMap(t => libModelsOf('electrical', t).sort((a, b) => rank(a) - rank(b)));
}
/** The record of a backbox by its mark (`meta.mark`: 'ku1103', 'gkl' …) or null. */
export function backboxRec(mark) {
  return backboxRecs().find(r => r.meta.mark === mark) || null;
}
/**
 * The backbox the program takes itself: the usual one for the wall.
 * @param {boolean} hollow a wall of plasterboard on a frame
 * @returns {object|null} record
 */
export function backboxAuto(hollow) {
  return backboxRecs().find(r => r.meta.use === 'std' && r.meta.wall === (hollow ? 'hollow' : 'solid')) || null;
}
/**
 * The row of the specification of backboxes, one for all places that count them (blocks of posts, a wall panel, a data outlet).
 * @param {(key:string, init:object, f:(r:object)=>void)=>void} put writer of the rows of the table
 * @param {object|null} rec record of the box (null — nothing is written)
 * @param {number} n pieces
 * @param {number} id the element
 */
export function backboxRow(put, rec, n, id) {
  if (!rec || !(n > 0)) return;
  put('bx' + rec.meta.mark, { name: rec.name, u: 'шт' }, r => {
    r.q += n;
    r.ids.push(id);
  });
}
