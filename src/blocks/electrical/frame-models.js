/**
 * blocks/electrical/frame-models
 *
 * The frames of the series AtlasDesign and ArtGallery as models of the library (section «electrical», type `mech-frame`): AtlasDesign, Art, Aqua IP44, Nature, Antique,
 * Air. A record holds one section cut into three pieces, so a frame of any number of posts is put together of them: L (the left edge to the middle of
 * the first post), M (from the middle of a post to the next one, `pitch`), R (the middle of the last post to the right edge). In `meta`: `key` — the
 * value of `blk.frame`, `posts` — the numbers of posts the maker has, `h`, `size` — the outline, `win` — the window, `front` — how far the face stands out,
 * `seg` — the parts of the pieces, `cols` — { n, art, <part>: colour } (the letter «n» at the end of an article stands for the number of posts), `mech44` — the
 * mechanisms IP44 of the frame Aqua by the kind of the post: ordinary (IP20) mechanisms do not fit it; `ser` 'gal' — a frame of ArtGallery (the universal one, Aqua
 * IP44, Pure): one window for all the posts, `win` + 71 mm for every next one, the faces stand side by side in it.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { serKey } from './index.js';

/** Records of the frames of a series ('gal' — ArtGallery, else AtlasDesign), the universal one first. */
export const frameRecs = ser =>
  libModelsOf('electrical', 'mech-frame')
    .filter(r => r.meta.ser === (ser === 'gal' ? 'gal' : undefined))
    .sort((a, b) => (b.meta.key === 'std') - (a.meta.key === 'std'));
/**
 * The record of the frame of a block, or null (the flush series has no frame). ArtGallery with an old material of the frame (`fmat` — glass, metal, wood,
 * before the series of the maker were known) is drawn with the flat plate of ArtGallery Pure.
 * @param {object} b block
 */
export function frameRec(b) {
  const sk = serKey(b);
  if (sk === 'flush') return null;
  const R = frameRecs(sk),
    key = b.frame || (sk === 'gal' && b.fmat && b.fmat !== 'plastic' ? 'pure' : '');
  return (sk !== 'own' && R.find(r => r.meta.key === key)) || R[0] || null;
}
/**
 * The colour of the frame in the table of the maker; null — there is no such colour («свой», an old colour the maker does not have).
 * «как механизм» takes the colour of the same name; a frame of two colours (Air: «белый / дымчатый белый») — the first one with it.
 * @param {object} b block
 * @returns {{n:string, art:string}|null}
 */
export function frameColRow(b) {
  const rec = frameRec(b);
  if (!rec || b.fcol === 'свой') return null;
  const same = !b.fcol || b.fcol === 'как механизм',
    C = rec.meta.cols;
  return C.find(c => c.n === (same ? b.col : b.fcol)) || (same && C.find(c => c.n.startsWith(b.col + ' / '))) || null;
}
/** The article of the frame: 'ATN000103'; '' — the maker has no such colour or number of posts, or the series has no articles. */
export function frameArt(b) {
  const c = ['atlas', 'gal'].includes(serKey(b)) ? frameColRow(b) : null,
    n = Math.max(1, b.posts | 0);
  return c && frameRec(b).meta.posts.includes(n) ? c.art.replace(/n$/, n) : '';
}
/** The outline of a frame of n posts, mm: [along the row of the posts, across it]. */
export function frameDims(rec, n) {
  const M = rec.meta;
  return [M.size[n] || Math.round((M.h + M.pitch * (n - 1)) * 10) / 10, M.h];
}
/** Names of the parts of a frame that take the colour of the frame itself; the rest (the base, the seal) keep the colour of the table. */
const FACE = ['frame', 'plate'];
/**
 * Puts the frame of a block into a mesh builder in the frame of the device (x along the wall, y into the wall, z up).
 * @param {object} mb mesh builder
 * @param {object} rec record of the frame
 * @param {object} b block (blkNorm)
 * @param {number} z height of the middle of the block
 * @param {string} col colour of the frame
 * @returns {boolean} false — the model is not loaded yet
 */
export function framePut(mb, rec, b, z, col) {
  const m = libModel(rec.id);
  if (!m) return false;
  const M = rec.meta,
    n = Math.max(1, b.posts | 0),
    row = frameColRow(b) || M.cols[0],
    vert = b.orient === 'v';
  const piece = (ids, k) => {
    // u — along the row from its middle; an upright block: the row goes down
    const o = (k - (n - 1) / 2) * M.pitch,
      map = vert ? (x, y, v) => [v, -y, z - (o - x)] : (x, y, v) => [o - x, -y, z + v];
    for (const id of ids) {
      const part = id.slice(0, -1);
      libModelPut(mb, m, [id], map, false, FACE.includes(part) ? col : row[part] || null, false, {
        ownLod: true,
        seams: 0.85
      });
    }
  };
  piece(M.seg.L, 0);
  for (let k = 0; k < n - 1; k++) piece(M.seg.M, k);
  piece(M.seg.R, n - 1);
  return true;
}
/** Is the model of the frame of a block loaded: '' — the block has no frame of the library. */
export function frameKey3(b) {
  const rec = frameRec(b);
  return rec ? (libModelReady(rec.id) ? '1' : '0') : '';
}
/**
 * The article of a mechanism IP44 for a post of the frame Aqua: null — the frame is an ordinary one, '' — the maker has no such mechanism IP44.
 * @param {object} b block
 * @param {string} k kind of the post
 */
export function mech44Art(b, k) {
  const rec = frameRec(b),
    T = rec && rec.meta.mech44;
  if (!T) return null;
  const c = rec.meta.cols.find(x => x.n === b.col);
  return T[k] ? T[k].replace('••', c ? c.art.slice(5, 7) : '••') : '';
}
