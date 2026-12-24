/**
 * blocks/electrical/bticino-3d
 *
 * The 3D of a block BTicino Living Now (bticino.js): the plate of side and middle strips, the bars behind the covers, the mechanisms with their covers and the
 * support frames — models of the library near the camera, plain boxes of the same sizes from afar, while the files are loading and on a phone. A block set
 * upright is the lying one turned by 90°, as the maker allows for the plates («both horizontal and vertical installation»).
 * Frame of the models: y = 0 — the finish, +y into the room, −x to the right for the viewer; the covers and the plate are drawn for a face 9,7 mm out of the wall
 * (plates of 3 and 4 modules) and moved to the face of the plate of the block.
 */
import { MB, meshState } from '../../core/mesh.js';
import { libModel, libModelPut, libModelReady } from '../catalog/index.js';
import { meshGroup } from '../view3d/index.js';
import { devBackbox } from './backboxes.js';
import { btLayout, btNorm, btPlate, btPlateRec, btSup, btSupRec } from './bticino.js';
import { partSurf, skinOf } from './mech-models.js';

/** The models a block is put together of. */
const btRecs = b => [
  ...new Set([btPlateRec(), btSupRec(b), ...btLayout(b).at.map(q => q.q && q.q.rec)].filter(Boolean))
];
/** What the 3D of a block depends on besides itself: are its models loaded (mechKey). */
export const btKey = b =>
  '|b' +
  btRecs(btNorm(b))
    .map(r => (libModelReady(r.id) ? 1 : 0))
    .join('');

/**
 * The strips of the plate: { x — the middle along the block, w — the width, mid — a middle one }, and the middles of the modules between them.
 * @param {object} b block
 */
function strips(b) {
  const M = btPlateRec().meta,
    P = btPlate(b),
    n = btSup(b),
    rnd = b.inst === 'round',
    side = [-1, 1].map(s => ({ x: (s * (P.L - M.side)) / 2, w: M.side, mid: false }));
  const mids = rnd
    ? Array.from({ length: n - 1 }, (_, i) => ({ x: (i + 1 - n / 2) * M.pitch, w: M.mid, mid: true }))
    : [];
  const mods = rnd
    ? Array.from({ length: 2 * n }, (_, i) => (Math.floor(i / 2) - (n - 1) / 2) * M.pitch + ((i % 2) - 0.5) * M.module)
    : Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * M.module);
  return { side, mids, mods };
}
/** The meshes of a block of the series as a group in the frame of the device (blkMeshes). */
export function btMeshes(e) {
  const b = btNorm(e.blk),
    z = e.z || 0,
    mb = MB(),
    v = b.orient === 'v',
    lite = meshState.lite,
    P = btPlate(b),
    FM = btPlateRec().meta,
    up = P.front - FM.front,
    L = btLayout(b),
    T = strips(b),
    ready = btRecs(b).every(r => libModelReady(r.id)),
    back = !lite && !!devBackbox(e) && (e.host != null || !e.id),
    hex = q => q.rec.meta.hex[b.col];
  /** A point of the block (u along it to the right, w out of the wall, h up) → the frame of the device. */
  const pt = (u, w, h) => (v ? [h, -w, z - u] : [u, -w, z + h]);
  const put = (rec, ids, u0, col, out) => {
    const m = libModel(rec.id);
    if (m)
      for (const id of ids) {
        mb.surf(partSurf(rec, id));
        libModelPut(mb, m, [id], (x, y, h) => pt(u0 - x, out(y), h), false, col(id), false, {
          ownLod: true,
          seams: 0.85
        });
        mb.surf(null);
      }
  };
  const same = y => y;
  if (!lite) {
    mb.lod('n');
    const F = btPlateRec(),
      far = y => (y * P.front) / FM.front;
    for (const s of [...T.side, ...T.mids]) put(F, [s.mid ? 'mid' : 'side'], s.x, () => P.fin.col, far);
    for (const u of T.mods) put(F, ['bar'], u, () => null, same);
    const sup = btSupRec(b),
      n = b.inst === 'round' ? btSup(b) : 1;
    for (let i = 0; i < n; i++) put(sup, ['support', 'metal', 'screw'], (i - (n - 1) / 2) * FM.pitch, () => null, same);
    for (const { q, x } of L.at) {
      if (!q) continue;
      const G = q.rec.meta;
      for (const g of ['face', 'inner', ...(back ? ['plate', 'back'] : [])]) {
        const ids = (G.groups[g] || []).filter(id => !G.opt.includes(id) || (q.a.parts || []).includes(id));
        const skin = skinOf(q.rec, b.col);
        const col = id => skin[id] || (/^cover/.test(id) || G.tint.includes(id) ? hex(q) : null);
        put(q.rec, ids, x, col, g === 'face' ? y => y + up : same);
      }
    }
  }
  {
    // the stand-in: the strips, the covers, the hole of a socket
    if (!lite) mb.lod(ready ? 'f' : '');
    const box = (u0, h0, w0, u1, h1, w1, col) => {
      const a = pt(u0, w0, h0),
        c = pt(u1, w1, h1);
      mb.box(...[0, 1, 2].map(i => Math.min(a[i], c[i])), ...[0, 1, 2].map(i => Math.max(a[i], c[i])), col);
    };
    mb.tag('Рамка Living Now');
    for (const s of [...T.side, ...T.mids]) box(s.x - s.w / 2, -43, 0, s.x + s.w / 2, 43, P.front, P.fin.col);
    for (const { q, x, w } of L.at) {
      const hw = (w * FM.module) / 2 - 0.2,
        col = q ? hex(q) : '#8a8d92';
      mb.tag(q ? 'Механизм: ' + q.a.name : 'Механизм не из серии');
      box(x - hw, -43, P.front - 7, x + hw, 43, P.front, col);
      if (q) {
        const skin = skinOf(q.rec, b.col);
        for (const [u0, h0, u1, h1, c, on] of q.rec.meta.far || []) {
          mb.surf(on ? partSurf(q.rec, 'lit') : null);
          box(x + u0, h0, P.front, x + u1, h1, P.front + (on ? 0.8 : 0.2), skin[c] || c);
        }
        mb.surf(null);
      }
      if (q && /socket/.test(q.rec.id)) {
        mb.tag('Гнездо Ø39 (Schuko)');
        mb.tube(pt(x, P.front, 0), pt(x, P.front + 0.2, 0), 19.5, '#c9cac8', 20);
      }
    }
  }
  mb.lod('');
  return meshGroup(mb.meshes(), { edges: false });
}
