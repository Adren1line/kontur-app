/**
 * blocks/building/slabs/z-limit.js
 *
 * The one limit of the height of things that stand, hang or lie in a room (v59.164, after the devices of v59.161 and the walls of v59.163):
 * the top is the underside of the slab over the place (`slabUnder`), the top of the wall the thing stands on (`w.h`, already held by the
 * slab), or the underside of the finished ceiling (furniture stands under it, engineering goes behind it); the bottom is the clean floor.
 * A type states what it limits in its record `XT.<type>.zLim(e, key, value)` → `{ lo, hi, why }` (the range of the typed value of the
 * field `key`, mm) and builds the range here with `spanTop` / `floorLo`. The same hook is used by the form (`xBindForm`), the simple
 * fields (`fieldSet`) and by the getter that draws a height typed long ago (`heldZ`): typed over the limit — cut with a note in the log;
 * a slab put in later — the 3D model is drawn at the limit and the project checks tell it, the typed value comes back with the limit.
 */
import { S, documentState } from '../../../core/document.js';
import { inPoly } from '../../../core/geom.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { floorAt, slabUnder } from '../index.js';

/** The top of a wall (mm from the level floor): its base plus the height in force (`w.h` — held by the slab, see wall-cap.js). */
function wallTop(w) {
  return (+w.z || 0) + (+w.h || S.ceil);
}
/**
 * The underside of the finished ceiling («Потолок», type 'ceil') over a point, never above the slab; where there is no ceiling it is the slab.
 * @param {{x:number,y:number}} p plan point
 * @returns {number} height, mm
 */
function finUnder(p) {
  let u = slabUnder([p]);
  for (const c of query('ceil', c => c.pts && c.pts.length > 2 && +c.z > 0))
    if (inPoly(p, c.pts)) u = Math.min(u, +c.z);
  return u;
}
const zlMemo = new Map();
/**
 * The highest point the thing may reach over the place `p`. One function for everything: `fin` — a thing under the finished ceiling
 * (furniture, curtains), otherwise the slab (engineering behind the ceiling); `host` — the id of the wall it stands on: not above its top.
 * @param {{x:number,y:number}} p plan point of the thing
 * @param {{fin?:boolean,host?:number}} [o] options
 * @returns {number} height, mm
 */
export function spanTop(p, o = {}) {
  if (!p) return S.ceil;
  const k = `${documentState.docVer}|${S.ceil}|${p.x}|${p.y}|${o.fin ? 1 : 0}|${o.host ?? ''}`;
  if (zlMemo.has(k)) return zlMemo.get(k);
  if (zlMemo.size > 400) zlMemo.clear();
  let t = o.fin ? finUnder(p) : slabUnder([p]);
  const w = o.host != null ? query('wall', x => x.id === o.host)[0] : null;
  if (w) t = Math.min(t, wallTop(w));
  zlMemo.set(k, t);
  return t;
}
/**
 * The lowest point a thing may stand at over the place `p`: the clean floor (the finished floor mark of the floor zone, 0 where there is none).
 * @param {{x:number,y:number}} p plan point
 * @returns {number} height, mm
 */
export function floorLo(p) {
  if (!p) return 0;
  const k = `f|${documentState.docVer}|${p.x}|${p.y}`;
  if (!zlMemo.has(k)) {
    if (zlMemo.size > 400) zlMemo.clear();
    const f = floorAt(p).ffl;
    zlMemo.set(k, f > 0 ? f : 0);
  }
  return zlMemo.get(k);
}
/**
 * The height `v` of the field `key` of `e` held inside the limit of its type (`XT.<type>.zLim`), without a note: what is drawn and counted.
 * A value that is not typed (empty) is returned as it is: the default of the type is its own business.
 * @param {object} e element
 * @param {string} key field key
 * @param {number|null|undefined} v the height as stored
 * @returns {number|null|undefined} height, mm
 */
export function heldZ(e, key, v) {
  if (v == null || v === '' || !isFinite(+v)) return v;
  const X = XT[e.type];
  let r = null;
  // drawing must not depend on the limit: a project without levels and extra data (an old file) is drawn as typed
  try {
    r = X && X.zLim ? X.zLim(e, key, +v) : null;
  } catch (err) {
    r = null;
  }
  return r ? Math.min(r.hi ?? Infinity, Math.max(r.lo ?? -Infinity, +v)) : +v;
}
/**
 * A copy of the element with the heights `keys` (paths into it: 'z', 'cfg.wallZ') held inside the limit of its type: what the 3D model and the
 * checks of a thing whose heights are read in many places work with. The element itself is not touched (the typed value comes back with the limit).
 * @param {object} e element
 * @param {string[]} keys paths of the limited fields
 * @returns {object} `e` itself when nothing is held, else a copy
 */
function heldCopy(e, keys) {
  let c = null;
  for (const k of keys) {
    const ks = k.split('.');
    let o = e;
    for (const x of ks) o = o == null ? o : o[x];
    const h = heldZ(e, k, o);
    if (h === o) continue;
    if (!c) c = { ...e };
    let t = c,
      s = e;
    for (let i = 0; i < ks.length - 1; i++) {
      t[ks[i]] = { ...s[ks[i]] };
      t = t[ks[i]];
      s = s[ks[i]];
    }
    t[ks[ks.length - 1]] = h;
  }
  return c || e;
}
/**
 * The 3D model of a type draws its heights inside the limit: `build3` and the cache key `k3` of the record see `heldCopy(e, keys)`, the key also
 * carries the held values (a slab put in over the thing changes the picture without a change of the thing).
 * @param {object} X record `XT.<type>` (with `zLim`, `build3`, `k3`)
 * @param {string[]} keys paths of the limited fields
 */
export function holdBuild(X, keys) {
  const b = X.build3,
    k = X.k3;
  // the other arguments of the hooks (the mesh builder, the level…) go through unchanged
  X.build3 = (e, ...r) => b(heldCopy(e, keys), ...r);
  X.k3 = (e, ...r) => {
    const c = heldCopy(e, keys);
    // nothing is held: the key of the type as it was (some types return an empty key on purpose)
    if (c === e) return k ? k(e, ...r) : undefined;
    return [k ? k(c, ...r) : null, c === e ? 0 : JSON.stringify(keys.map(p => p.split('.').reduce((o, x) => o[x], c)))];
  };
}
