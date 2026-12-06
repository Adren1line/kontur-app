/**
 * blocks/building/slabs/wall-cap.js
 *
 * The top of a wall. Two limits hold it down:
 *  - the height of the level (`lv.h`, floor to floor): a wall never rises above it (the exception is a «Второй свет» wall, which
 *    goes through the slab of the level above and has no limit);
 *  - the slab over it: a «Плита потолка» (role 'ceil') of the level and any slab of the level above. Where such a slab lies over
 *    the axis of the wall and its underside is lower than the top, the wall goes up to the underside, and everything that reads
 *    the height of a wall (the 3D model, the section, the finishes, the sheets and profiles, the openings, the devices on the wall)
 *    takes it from `w.h`.
 * `w.h` therefore holds the height in force. What was typed is kept in `w.hu` while the limit is holding it down, and `w.hc` is
 * the value written here: when `w.h` is not `w.hc` any more somebody typed a new height (the field, «Второй свет», an import) and
 * it becomes the typed one. The pass `wallFitAll` runs after every edit and when a project is opened (so a moved slab, a removed
 * one or a changed level height give the typed height back or take it down).
 * A finished ceiling (gypsum board, stretch) is not a slab: the wall goes behind it up to the slab, as before.
 * A slab that covers only a part of the wall: the height stays that of the level, and the 3D model steps the top
 * (`wallCapSplit`); the quantities are of the whole wall (the limit of this version).
 */
import { S } from '../../../core/document.js';
import { inPoly, segPt } from '../../../core/geom.js';
import { afterRestore } from '../../../core/history.js';
import { WLV, lvArr } from '../index.js';

/** A wall must stay at least this high (mm) above its bottom; a slab lower than that is not a limit (it is a floor or a mistake). */
const MIN_H = 100;
/** A wall of an old project (no mark `tall`) whose top is this far (mm) above the top of the floor of the level above is taken for a «Второй свет» wall: it goes through that slab. */
const THROUGH = 1000;

/** The height of a level that holds the walls: its floor-to-floor height, not less than the room height (`S.ceil`: a wall of that height is the usual one). */
function levelH(lv) {
  return Math.max(+lv.h || 0, +S.ceil || 0);
}
/** The levels of the project as [{ lv, arr }] — one virtual level when the project has none. */
function levelList() {
  const x = S.x && S.x.lv;
  if (!x || !x.list || !x.list.length)
    return [
      {
        lv: { id: 0, z: 0, h: (S.ceil || 2700) + 300, top: -((S.x && S.x.screed) || 80), slab: 200 },
        arr: S.ents,
        up: null
      }
    ];
  const s = x.list.slice().sort((a, b) => a.z - b.z);
  return s.map((lv, i) => ({ lv, arr: lvArr(lv.id), up: s[i + 1] || null }));
}
/** The entry of the level being worked on (the open one, or the one swapped in by `withLevel`). */
function curEntry() {
  const all = levelList();
  const id = WLV != null ? WLV : S.x && S.x.lv ? S.x.lv.cur : 0;
  return all.find(l => l.lv.id === id) || all[0];
}
/**
 * The slabs that can hold the top of the walls of a level: [{ pts, bot, bb }], `bot` — the underside, mm above the floor of the level.
 * @param {object} lv level
 * @param {object[]} arr elements of the level
 * @param {object|null} up the level above
 */
function capSlabs(lv, arr, up) {
  const out = [];
  const add = (s, base) => {
    if (s.type !== 'slab' || !s.pts || s.pts.length < 3) return;
    const bot = base + (+s.z || 0) - (+s.th || 200);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const p of s.pts) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    out.push({ pts: s.pts, bot, bb: [x0, y0, x1, y1] });
  };
  for (const s of arr) if (s.role === 'ceil') add(s, 0);
  if (up) for (const s of lvArr(up.id)) add(s, up.z - lv.z);
  return out;
}
/**
 * The underside of the slab over each stretch of the axis of a wall: samples every ~100 mm.
 * @returns {{L:number,n:number,cap:number[]}|null} `cap[i]` — mm above the floor of the level, `Infinity` — no slab; null — not a straight wall
 */
function capAlong(w, slabs) {
  if (w.arc) return null;
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (!(L > 1)) return null;
  const z = +w.z || 0;
  const n = Math.max(1, Math.ceil(L / 100));
  const ss = slabs.filter(s => {
    const [x0, y0, x1, y1] = s.bb;
    const m = (+w.th || 0) / 2 + 30;
    return (
      s.bot > z + MIN_H &&
      Math.max(w.a.x, w.b.x) >= x0 - m &&
      Math.min(w.a.x, w.b.x) <= x1 + m &&
      Math.max(w.a.y, w.b.y) >= y0 - m &&
      Math.min(w.a.y, w.b.y) <= y1 + m
    );
  });
  const cap = new Array(n).fill(Infinity);
  if (!ss.length) return { L, n, cap };
  const ux = (w.b.x - w.a.x) / L,
    uy = (w.b.y - w.a.y) / L;
  const tol = (+w.th || 0) / 2 + 30;
  // over the axis: inside the outline, or on an edge that runs along the wall (a slab drawn along the inner faces of the walls: its edge
  // is half a wall away from the axis and the slab rests on the wall, as `slabOutline` builds it)
  const over = (p, s) => {
    if (inPoly(p, s.pts)) return true;
    const m = s.pts.length;
    for (let i = 0; i < m; i++) {
      const a = s.pts[i],
        b = s.pts[(i + 1) % m];
      const el = Math.hypot(b.x - a.x, b.y - a.y);
      if (el < 1 || Math.abs(((b.x - a.x) * uy - (b.y - a.y) * ux) / el) > 0.02) continue;
      const q = segPt(a, b, p);
      if (Math.hypot(q.x - p.x, q.y - p.y) <= tol) return true;
    }
    return false;
  };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
    for (const s of ss) if (s.bot < cap[i] && over(p, s)) cap[i] = s.bot;
  }
  return { L, n, cap };
}
/** The height the wall has when nobody limits it: the typed one (`hu`) while the limit holds `h` down, else `h`. */
function typedH(w) {
  return w.hc != null && w.h === w.hc && w.hu > 0 ? w.hu : w.h;
}
/** Does the wall go through the slab of the level above («Второй свет»)? Such a wall has no limit. */
function goesThrough(w, base, lv, up) {
  if (w.tall) return true;
  return !!up && (+w.z || 0) + base > up.z - lv.z + (up.top || 0) + THROUGH;
}
/**
 * The finish zones of a wall (`w.zones`, stored from z0 to z1 above the wall bottom) follow the height that changed: a zone that
 * reached the old top reaches the new one (it comes back with the height), any zone is held under the top.
 * @param {object} w wall
 * @param {number} old the height before
 */
function zonesFollow(w, old) {
  if (!Array.isArray(w.zones) || !w.zones.length || old === w.h) return;
  for (const z of w.zones) {
    if (z.z1 >= old - 1 || z.z1 > w.h) z.z1 = w.h;
    if (z.z0 > z.z1) z.z0 = z.z1;
  }
}
/**
 * Puts the height of one wall in force: the typed height held by the level and by the slab over the whole axis.
 * @returns {boolean} true when `w.h` changed
 */
function fitWall(w, lv, up, slabs) {
  const base = typedH(w);
  if (!(base > 0)) return false;
  let h = base;
  if (!goesThrough(w, base, lv, up)) {
    const z = +w.z || 0;
    const lim = levelH(lv);
    if (lim > z + MIN_H) h = Math.min(h, lim - z);
    const c = slabs.length ? capAlong(w, slabs) : null;
    if (c) {
      const top = Math.max(...c.cap); // the highest of the undersides: Infinity while any stretch has no slab over it
      if (isFinite(top)) h = Math.min(h, top - z);
    }
  }
  const old = w.h;
  if (h < base - 0.5) {
    h = Math.round(h);
    if (w.h === h && w.hu === base && w.hc === h) return false;
    w.hu = base;
    w.hc = h;
    w.h = h;
  } else {
    if (w.hc == null && w.hu == null) return false;
    delete w.hu;
    delete w.hc;
    w.h = base;
  }
  zonesFollow(w, old);
  return true;
}
/**
 * Puts the height of every wall of every level in force (see the head of the file).
 * @returns {number} how many walls changed
 */
export function wallFitAll() {
  let n = 0;
  try {
    for (const { lv, arr, up } of levelList()) {
      const ws = arr.filter(e => e.type === 'wall');
      if (!ws.length) continue;
      const slabs = capSlabs(lv, arr, up);
      for (const w of ws) if (fitWall(w, lv, up, slabs)) n++;
    }
  } catch (err) {
    console.error(err);
  }
  return n;
}
/**
 * The limit of the typed height of a wall (the field «Высота» of the properties): the height of the level and the slab over the
 * whole wall.
 * @param {object} w wall
 * @returns {{max:number,why:string}} `max` — the highest height, mm (Infinity — no limit); `why` — «этажа» / «плиты»
 */
function wallHRange(w) {
  const z = +w.z || 0;
  const it = curEntry();
  if (goesThrough(w, +w.h || 0, it.lv, it.up)) return { max: Infinity, why: '' };
  let max = levelH(it.lv) > z + MIN_H ? levelH(it.lv) - z : Infinity,
    why = 'этажа';
  const c = capAlong(w, capSlabs(it.lv, it.arr, it.up));
  if (c) {
    const top = Math.max(...c.cap);
    if (isFinite(top) && top - z < max) ((max = top - z), (why = 'плиты'));
  }
  return { max, why };
}
/**
 * The field «Высота» of a wall (XT.wall.set): the typed value is held inside the limits (the level, the slab); a refused part is told in the log.
 * @param {object} e wall
 * @param {string} k field
 * @param {string|number} raw typed value
 * @param {(msg:string,err:boolean)=>void} say the message
 * @returns {boolean} true when the field is handled
 */
export function wallSetH(e, k, raw, say) {
  if (k !== 'h') return false;
  const v = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
  if (!isFinite(v) || !(v > 0)) return true;
  let h = Math.round(v);
  const r = wallHRange(e);
  if (h > r.max) {
    h = Math.floor(r.max);
    say(`Высота ${Math.round(v)} мм выше ${r.why}: принята ${h} мм`, true);
  }
  e.h = h;
  delete e.hu;
  delete e.hc;
  return true;
}
/**
 * Where a slab over a part of a wall holds its top down: the stretches of the axis [{ x0, x1, z }] (x along the wall, mm; `z` — the
 * underside, mm above the floor of the level) that are lower than the wall. Empty when the whole wall is under slabs
 * (the height `w.h` is already the one) or none is.
 * @param {object} w wall
 * @returns {{x0:number,x1:number,z:number}[]}
 */
function wallCapRuns(w) {
  try {
    const it = curEntry();
    if (goesThrough(w, typedH(w), it.lv, it.up)) return [];
    const c = capAlong(w, capSlabs(it.lv, it.arr, it.up));
    if (!c) return [];
    const top = (+w.z || 0) + w.h;
    const out = [];
    for (let i = 0; i < c.n; i++) {
      if (!(c.cap[i] < top - 0.5)) continue;
      const x0 = (c.L * i) / c.n,
        x1 = (c.L * (i + 1)) / c.n;
      const last = out[out.length - 1];
      if (last && last.z === c.cap[i] && Math.abs(last.x1 - x0) < 0.5) last.x1 = x1;
      else out.push({ x0, x1, z: c.cap[i] });
    }
    return out;
  } catch (err) {
    return [];
  }
}
/** A short signature of what `wallCapRuns` gives, for the cache key of the 3D model of a wall. */
export function wallCapSig(w) {
  const r = wallCapRuns(w);
  return r.length ? r.map(q => [Math.round(q.x0), Math.round(q.x1), Math.round(q.z)]) : 0;
}
/**
 * The pieces of the 3D model of a wall cut at the stretches under a slab and lowered there (a wall partly under a slab steps down).
 * @param {object} w wall
 * @param {{x0:number,x1:number,z0:number,z1:number}[]} pieces pieces of the wall (`wallPieces`)
 * @returns {{x0:number,x1:number,z0:number,z1:number}[]}
 */
export function wallCapSplit(w, pieces) {
  const runs = wallCapRuns(w);
  if (!runs.length) return pieces;
  const zb = +w.z || 0;
  const X = [...new Set(runs.flatMap(r => [r.x0, r.x1]))].sort((a, b) => a - b);
  const out = [];
  for (const pc of pieces) {
    let a = pc.x0;
    const cuts = [...X.filter(x => x > pc.x0 + 0.5 && x < pc.x1 - 0.5), pc.x1];
    for (const b of cuts) {
      const m = (a + b) / 2;
      const r = runs.find(q => m >= q.x0 && m <= q.x1);
      const z1 = r ? Math.min(pc.z1, r.z - zb) : pc.z1;
      if (z1 - pc.z0 > 0.5) out.push({ ...pc, x0: a, x1: b, z1 });
      a = b;
    }
  }
  return out;
}
afterRestore(() => {
  wallFitAll();
});
