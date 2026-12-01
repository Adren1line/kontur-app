/**
 * blocks/building/slabs/slab-pass.js
 *
 * Отверстия в плитах, которые делают сами стояки (производные): элемент с флагом «Отверстие в плите» сообщает свой
 * контур через XT[тип].slabHole(e, lv), плита собирает контуры тех элементов любых этажей, что пересекают её по высоте.
 */
import { S } from '../../../core/document.js';
import { inPoly } from '../../../core/geom.js';
import { XT } from '../../../core/xt.js';
import { LV, WLV, WLVKEEP, lvById } from '../index.js';

/** Centre of a polygon (mean of the vertices). */
const polyMid = q => ({ x: q.reduce((s, p) => s + p.x, 0) / q.length, y: q.reduce((s, p) => s + p.y, 0) / q.length });

/**
 * The entities of the level `lvId` without switching to it: the open one is S.ents, or WLVKEEP while another level is swapped in.
 * @param {number|string} lvId level id
 * @param {number|string} swapped id of the level that is in S.ents now
 */
function entsOfLevel(lvId, swapped) {
  const L = LV();
  if (lvId === swapped) return S.ents;
  if (lvId === L.cur) return WLVKEEP || S.ents;
  return L.ents[lvId] || [];
}

/**
 * Holes in the slab `slab` of the level being built made by the elements themselves (risers, shafts): every element of
 * any level whose XT[type].slabHole(e, level) gives a contour and a height range { polys, z0, z1 } (from the floor of its
 * own level) that crosses the slab by height. A hole whose centre lies in a hole of `have` (an opening, the stairs, an
 * earlier hole) is not made twice; a contour that is not entirely inside the slab is skipped, like an opening.
 * @param {object} slab slab entity
 * @param {Array<Array<{x:number,y:number}>>} have holes already collected
 * @returns {Array<Array<{x:number,y:number}>>} new holes (rounded to mm)
 */
export function slabPassHoles(slab, have) {
  const out = [];
  const L = LV();
  const id = WLV != null ? WLV : L.cur;
  const lv = lvById(id);
  if (!lv || !slab.pts) return out;
  const top = lv.z + (slab.z || 0),
    bot = top - (slab.th || 200);
  const taken = (have || []).slice();
  for (const l of L.list)
    for (const e of entsOfLevel(l.id, id)) {
      const X = XT[e.type];
      if (!X || !X.slabHole) continue;
      let h = null;
      try {
        h = X.slabHole(e, l);
      } catch (err) {
        h = null;
      }
      if (!h || !h.polys || l.z + h.z1 <= bot + 1 || l.z + h.z0 >= top - 1) continue;
      for (const q of h.polys) {
        if (!q || q.length < 3 || !q.every(p => inPoly(p, slab.pts))) continue;
        const c = polyMid(q);
        if (taken.some(t => inPoly(c, t))) continue;
        const r = q.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
        taken.push(r);
        out.push(r);
      }
    }
  return out;
}
