/**
 * blocks/electrical/mech-models
 *
 * The mechanisms of the wiring devices as models of the library (section «electrical», type `mech`): which model a post of a block takes, the
 * groups of its parts, the article of the chosen version, the check of the depth of the backbox. Everything about a mechanism is in `meta` of its
 * record: `mods` — the kinds of posts it draws (MODK), `front` / `back` — how far it stands out of the finish and goes into the box, `cover`,
 * `coverR` — the face plate (the window of the frame), `plate`, `pitch`, `screws`, `wireGap` — the free depth behind it for the wires,
 * `groups` — the parts: `face` (in the colour of the mechanism), `inner`, `plate` (the support with its screws) and `back` (behind the support); the
 * last two may serve other mechanisms of the maker later. `arts`, `cols` — the versions by the terminals and the colours in the article.
 * Frame of the model: y = 0 — the plane of the finish (the back of the support), +y into the room, z up; −x of the model is on the right for the viewer.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { devBackbox } from './backboxes.js';
import { blkNorm, serKey } from './device-series.js';

/**
 * The record of the model a post is drawn by, or null (the kind has no model and is drawn by devices-3d).
 * @param {string} k kind of the post (MODK)
 * @returns {object|null}
 */
export function mechRec(k) {
  return libModelsOf('electrical', 'mech').find(r => r.meta.mods.includes(k)) || null;
}
/** Kinds of the posts of a block. */
const blkPosts = b => b.mods.slice(0, Math.max(1, b.posts | 0));

/**
 * How deep into the wall the mechanism is moved from the plane of the finish, mm: 0 with a frame; without a frame (the flush series) its face goes down
 * to the level of the other flush inserts, but not into the bottom of the box.
 * @param {object} b block (blkNorm)
 * @param {object} rec record of the mechanism
 * @param {number} top level of the face of the flush inserts, mm
 * @param {object|null} box record of the backbox
 */
export function mechSink(b, rec, top, box) {
  if (serKey(b) !== 'flush') return 0;
  const s = rec.meta.front - top;
  return box ? Math.max(0, Math.min(s, box.meta.dep - rec.meta.back - 0.5)) : s;
}
/**
 * Puts the parts of a mechanism into a mesh builder in the frame of the device (x along the wall, y into the wall, z up).
 * @param {object} mb mesh builder
 * @param {object} rec record of the mechanism
 * @param {number} cx middle of the post
 * @param {number} cz
 * @param {{groups:string[], sink?:number, col?:function(string):(string|null)}} o groups — which groups of parts; col(id) — the colour of a part (null — of the model)
 * @returns {boolean} false — the model is not loaded yet, nothing is drawn
 */
export function mechPut(mb, rec, cx, cz, o) {
  const m = libModel(rec.id);
  if (!m) return false;
  const s = o.sink || 0,
    map = (x, y, z) => [cx - x, s - y, cz + z];
  for (const g of o.groups)
    for (const id of rec.meta.groups[g])
      libModelPut(mb, m, [id], map, false, (o.col && o.col(id)) || null, false, { ownLod: true, seams: 0.85 });
  return true;
}
/** What the 3D of a device depends on besides itself: are the models of its mechanisms loaded. */
export function mechKey(e) {
  if (!e.blk && !e.kind) return '';
  const ks = e.blk ? blkPosts(e.blk) : ['s'];
  const R = new Set(ks.map(mechRec).filter(Boolean));
  return R.size ? '|m' + [...R].map(r => (libModelReady(r.id) ? 1 : 0)).join('') : '';
}
/** The versions of the socket a block can be given (`blk.term`): [value, label] for a select; [] — the block has no such socket or is of another series. */
export function mechVersions(b) {
  const rec = serKey(b) === 'atlas' && blkPosts(b).includes('s') ? mechRec('s') : null;
  return rec ? rec.meta.arts.map(a => [a.k, `${a.art} — ${a.label}`]) : [];
}
/**
 * The article of a socket of a block by the chosen version and colour: 'ATN000143'; the dots stay when the colour has no code of the maker;
 * '' — the version is not chosen.
 * @param {object} b block
 * @param {string} k kind of the post
 */
export function mechArt(b, k) {
  const rec = k === 's' && b.term && serKey(b) === 'atlas' ? mechRec(k) : null,
    a = rec && rec.meta.arts.find(x => x.k === b.term);
  return a ? a.art.replace('••', rec.meta.cols[b.col] || '••') : '';
}
/**
 * The check of the depth of the backbox: the mechanism itself, and the place for the wires behind it (`wireGap`, GOST 7396.1-89, sheet C2a: at least 7 mm between
 * the base of a socket and the bottom of its box).
 * @param {object} e device
 * @param {Function} add add(element, level, text, point)
 */
export function mechDepthIssues(e, add) {
  const box = e.blk ? devBackbox(e) : null;
  if (!box) return;
  const b = blkNorm(e.blk);
  // the flush and the user's own series have mechanisms of their own, of an unknown depth
  if (serKey(b) === 'flush' || serKey(b) === 'own') return;
  const dep = box.meta.dep;
  for (const k of new Set(blkPosts(b))) {
    const rec = mechRec(k);
    if (!rec) continue;
    const a = k === 's' && rec.meta.arts.find(x => x.k === b.term),
      back = (a && a.back) || rec.meta.back,
      gap = dep - back;
    if (gap >= rec.meta.wireGap) continue;
    add(
      e,
      gap < 0 ? 'bad' : 'warn',
      gap < 0
        ? `Механизм розетки не помещается в подрозетник: за суппортом ${back} мм, глубина коробки ${dep} мм. Возьмите глубокую коробку.`
        : `В подрозетнике мало места для проводов: за механизмом розетки ${back} мм остаётся ${gap} мм до дна коробки (${dep} мм), нужно не меньше ${rec.meta.wireGap} мм (ГОСТ 7396.1-89, лист С2а). Возьмите глубокую коробку.`,
      e.p
    );
    return;
  }
}
