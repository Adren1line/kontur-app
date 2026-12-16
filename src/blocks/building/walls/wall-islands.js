/**
 * blocks/building/walls/wall-islands.js
 *
 * The islands of walls: a closed box of walls (a closet, a core) that stands free inside a room of a floor zone. The floor goes on inside it; the
 * property «Чистовой пол под элементом» (`finUnder` of its walls, true by default) says whether the top finishing layer goes on inside it too. The
 * screed and the layers under the finish always do. The property is one for the whole island: it is kept in every wall of the island and the
 * wall with the lowest id gives it (a change of any wall is written to all). The bodies of the walls are cut out of the floor in any case (wall-floor-cut.js).
 */
import { S, documentState } from '../../../core/document.js';
import { inPoly } from '../../../core/geom.js';
import { fpInner, roomPolyAt } from '../index.js';
import { floorBodyCut, wallFloorReach } from './wall-floor-cut.js';

/** @type {{v:number, list:{outline:{x:number,y:number}[], ids:number[], min:number}[]}|null} */
let islMemo = null;
/**
 * The islands of the walls of the level: the holes of the rooms of the floor zones, with the walls inside each. Cached by the version of the document.
 * @returns {{outline:{x:number,y:number}[], ids:number[], min:number}[]} outline — the outer outline of the walls of the island; ids — its walls; min — the lowest id
 */
function wallIslands() {
  if (islMemo && islMemo.v === documentState.docVer) return islMemo.list;
  const list = [];
  const walls = S.ents.filter(e => e.type === 'wall' && !wallFloorReach(e));
  const seen = [];
  for (const z of S.ents) {
    if (z.type !== 'floorz' || !z.pts || z.pts.length < 3) continue;
    const holes = [];
    try {
      const p = z.src && inPoly(z.src.p, z.pts) ? z.src.p : fpInner(z.pts);
      if (!roomPolyAt(p, { holes, floor: true })) continue;
    } catch (err) {
      continue;
    }
    for (const h of holes) {
      const ids = walls.filter(w => inPoly({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, h)).map(w => w.id);
      if (!ids.length) continue;
      const min = Math.min(...ids);
      if (seen.includes(min)) continue;
      seen.push(min);
      list.push({ outline: h, ids, min });
    }
  }
  islMemo = { v: documentState.docVer, list };
  return list;
}
/**
 * The island that the wall belongs to (the wall is inside the hole of a room of a floor zone), or null.
 * @param {object} w wall
 */
function islandOf(w) {
  return wallIslands().find(i => i.ids.includes(w.id)) || null;
}
/**
 * The hook floorFin of a wall: the wall of an island has the property (the finish goes under the island by default).
 * @param {object} w wall
 * @returns {{def:boolean}|null}
 */
export function wallFloorFin(w) {
  return islandOf(w) ? { def: true } : null;
}
/**
 * What an island cuts out of the finish of the floor (the hook cut of XT.wall, where 'cover'): the inside of the island together with its walls,
 * from the wall that gives the property of the island, when it is off; null otherwise (quick for a wall that has no `finUnder: false`).
 * @param {object} w wall
 * @returns {{x:number,y:number}[][]|null}
 */
export function islandFinCut(w) {
  if (w.finUnder !== false || w.id == null) return null;
  const I = islandOf(w);
  if (!I || I.min !== w.id) return null;
  return floorBodyCut([I.outline]);
}
/**
 * The write of the property of an island (the hook onSet of XT.wall): every wall of the island gets the value of the one that was changed.
 * @param {object} w wall that was changed
 * @param {string} p field
 * @param {*} v value
 */
export function islandSet(w, p, v) {
  if (p !== 'finUnder') return;
  const I = islandOf(w);
  if (!I) return;
  for (const e of S.ents) if (e.type === 'wall' && I.ids.includes(e.id)) e.finUnder = !!v;
}
