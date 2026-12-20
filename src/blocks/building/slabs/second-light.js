/**
 * blocks/building/slabs/second-light.js
 *
 * «Второй свет» (a double-height room). Walls of a lower level can rise through the slab of the level above; the
 * slab is then cut where such a wall passes (its footprint), and where a window or door of it reaches above the slab
 * bottom the slab is cut across the wall and in front of both faces — so a tall window is never crossed by the slab
 * edge. The command lifts the selected walls to the top of the walls of the level above and trims the walls of
 * that level that stood on them.
 */
import { csgSubtract, prismSolid } from '../../../core/csg.js';
import { S } from '../../../core/document.js';
import { P, add, dist, dot, inPoly, mul, plural, polyCentroid, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { entsPush, entsSplice, newId } from '../../../core/model-api.js';
import { query } from '../../../core/query.js';
import { log } from '../../uikit/index.js';
import { LV, WLV, WLVKEEP, lvBelow, lvById, lvCur, withLevel } from './levels.js';

/** Level above lv (by elevation) or null. */
function lvAbove(lv) {
  const s = LV()
    .list.slice()
    .sort((a, b) => a.z - b.z);
  const i = s.findIndex(l => l.id === lv.id);
  return i >= 0 && i + 1 < s.length ? s[i + 1] : null;
}
/** Entities of a level (the swapped-in level keeps the current ones in WLVKEEP). */
export function lvArr(id) {
  const L = LV();
  if (id === L.cur) return WLV != null && WLV !== L.cur ? WLVKEEP || S.ents : S.ents;
  if (id === WLV) return S.ents;
  return L.ents[id] || [];
}
/** Rectangle of a wall (axis a–b, thickness th), extended by `ext` at both ends. */
function wallRect(w, ext = 0) {
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
  const u = P((w.b.x - w.a.x) / L, (w.b.y - w.a.y) / L),
    n = P(-u.y, u.x);
  const a = add(w.a, mul(u, -ext)),
    b = add(w.b, mul(u, ext)),
    h = w.th / 2;
  return [add(a, mul(n, h)), add(b, mul(n, h)), sub(b, mul(n, h)), sub(a, mul(n, h))];
}
/**
 * Cuts of a slab by the level below: [{pts (plan), why}] — footprints of walls reaching the slab top, and across
 * each opening of such walls whose top is above the slab bottom (1 m out of both faces).
 */
export function slabPierce(e) {
  try {
    if (!S.x.lv || !e.pts || e.pts.length < 3) return [];
    const L = LV();
    const id = WLV != null ? WLV : L.cur;
    const lv = lvById(id);
    const b = lv && lvBelow(lv);
    if (!b) return [];
    const arr = lvArr(b.id);
    const top = lv.z + (e.z || 0),
      bot = top - (e.th || 200);
    const out = [];
    const inside = pts => pts.some(p => inPoly(p, e.pts)) || e.pts.some(p => inPoly(p, pts));
    for (const w of arr) {
      if (w.type !== 'wall' || !(w.h > 0)) continue;
      const wTop = b.z + (w.z || 0) + w.h;
      if (wTop < bot + 5) continue;
      if (wTop >= top - 5) {
        const r = wallRect(w, w.th / 2);
        if (inside(r)) out.push({ pts: r, why: 'wall' });
      }
      const Lw = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
      const u = P((w.b.x - w.a.x) / Lw, (w.b.y - w.a.y) / Lw),
        n = P(-u.y, u.x);
      for (const o of arr) {
        if (o.host !== w.id || !(o.type === 'window' || o.type === 'door' || o.type === 'opening')) continue;
        const oTop = b.z + (w.z || 0) + (+o.sill || 0) + (+o.h || 0);
        if (oTop < bot + 5) continue;
        const t = Math.max(o.w / 2, Math.min(Lw - o.w / 2, o.t));
        const c = add(w.a, mul(u, t));
        const d = w.th / 2 + 1000,
          hw = o.w / 2;
        const r = [
          add(add(c, mul(u, -hw)), mul(n, d)),
          add(add(c, mul(u, hw)), mul(n, d)),
          sub(add(c, mul(u, hw)), mul(n, d)),
          sub(add(c, mul(u, -hw)), mul(n, d))
        ];
        if (inside(r)) out.push({ pts: r, why: 'opening' });
      }
    }
    return out.map(c => ({ ...c, pts: c.pts.map(p => P(Math.round(p.x), Math.round(p.y))) }));
  } catch (err) {
    return [];
  }
}
/** Slab mesh with holes and level-below cuts by CSG (z: 0…th, like the extruded slab). */
export function slabCsgMeshes(e, outline, holes, cuts, col) {
  const F = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] };
  const th = e.th || 200;
  let solid = prismSolid(
    F,
    outline.map(p => [p.x, p.y]),
    0,
    th,
    's'
  );
  for (const h of holes)
    solid = csgSubtract(
      solid,
      prismSolid(
        F,
        h.map(p => [p.x, p.y]),
        -1,
        th + 1,
        'h'
      )
    );
  for (const c of cuts)
    solid = csgSubtract(
      solid,
      prismSolid(
        F,
        c.pts.map(p => [p.x, p.y]),
        -1,
        th + 1,
        'c'
      )
    );
  const mb = MB();
  const arr = [];
  for (const q of solid) for (let i = 1; i + 1 < q.v.length; i++) arr.push(...q.v[0], ...q.v[i], ...q.v[i + 1]);
  mb.raw(col, 1, arr);
  return mb.meshes();
}

/** Height of the walls of a level (the most common one), or its floor-to-floor height less 300. */
function lvWallH(id, lv) {
  const c = new Map();
  for (const w of lvArr(id)) if (w.type === 'wall') c.set(w.h, (c.get(w.h) || 0) + 1);
  let best = 0,
    n = 0;
  for (const [h, k] of c) if (k > n) [best, n] = [h, k];
  return best || (lv.h || 3000) - 300;
}
/**
 * Command «Второй свет» on the selected walls of the current level: they rise to the top of the walls of the level
 * above, and the walls of that level standing on them are removed or trimmed (with the doors / windows hosted in
 * the removed parts). The slab is cut by the 3D model automatically; the void over the room is a slab opening.
 */
export function secondLight(ws) {
  ws = ws.filter(w => w.type === 'wall');
  if (!ws.length) return log('Выделите стены помещения со вторым светом', true);
  const lv = lvCur(),
    up = lvAbove(lv);
  if (!up) return log('Над этим этажом нет этажа — второй свет ведёт стены до верха этажа выше', true);
  const topAbs = up.z + lvWallH(up.id, up);
  pushUndo();
  let trimmed = 0,
    removed = 0;
  for (const w of ws) {
    w.h = Math.round(topAbs - lv.z - (w.z || 0));
    w.tall = true; // goes through the slab of the level above: the level height and that slab do not hold its top (wall-cap.js)
    delete w.hu;
    delete w.hc;
  }
  withLevel(up.id, () => {
    for (const w of ws) {
      const Lw = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
      const u = P((w.b.x - w.a.x) / Lw, (w.b.y - w.a.y) / Lw),
        n = P(-u.y, u.x);
      for (const x of S.ents.slice()) {
        if (x.type !== 'wall') continue;
        const Lx = Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y) || 1;
        const ux = P((x.b.x - x.a.x) / Lx, (x.b.y - x.a.y) / Lx);
        if (Math.abs(ux.x * u.y - ux.y * u.x) > 0.02) continue;
        if (Math.abs(dot(sub(x.a, w.a), n)) > Math.max(40, (w.th + x.th) / 4)) continue;
        const t0 = dot(sub(x.a, w.a), u),
          t1 = dot(sub(x.b, w.a), u);
        const lo = Math.min(t0, t1),
          hi = Math.max(t0, t1);
        if (hi <= 10 || lo >= Lw - 10) continue;
        const at = t => add(w.a, add(mul(u, t), mul(n, dot(sub(x.a, w.a), n))));
        const keep = [];
        if (lo < -10) keep.push([lo, 0]);
        if (hi > Lw + 10) keep.push([Lw, hi]);
        const ops = S.ents.filter(o => o.host === x.id);
        if (!keep.length) {
          for (const o of [x, ...ops]) entsSplice(S.ents.indexOf(o), 1);
          removed++;
          continue;
        }
        // keep the first outside part on this wall, a copy for the second
        const dir = t0 <= t1 ? 1 : -1;
        const seg = ([p, q]) => (dir > 0 ? [at(p), at(q)] : [at(q), at(p)]);
        const [a0, b0] = seg(keep[0]);
        const old = { a: x.a, Lx, ux };
        x.a = a0;
        x.b = b0;
        // hosted openings: keep those still on the remaining part
        for (const o of ops) {
          const c = add(old.a, mul(old.ux, o.t));
          const nt = dot(sub(c, x.a), ux);
          const nl = Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y);
          if (nt - o.w / 2 < -1 || nt + o.w / 2 > nl + 1) entsSplice(S.ents.indexOf(o), 1);
          else o.t = nt;
        }
        if (keep[1]) {
          const [a1, b1] = seg(keep[1]);
          entsPush({ ...JSON.parse(JSON.stringify(x)), id: newId(), a: a1, b: b1 });
        }
        trimmed++;
      }
    }
  });
  changed();
  log(
    `Второй свет: стен ${ws.length} до отметки ${Math.round(topAbs)} (высота ${Math.round(ws[0].h)} мм)` +
      (removed || trimmed
        ? `; на этаже «${up.n}» убрано ${removed}, укорочено ${trimmed} ${plural(trimmed, 'стена', 'стены', 'стен')}`
        : '') +
      '. Перекрытие над комнатой — «Отверстие в плите», окна теперь можно делать выше перекрытия.'
  );
}

/**
 * Where a ceiling slab over the current level goes: its top (relative to the level floor) at the floor slab top
 * of the level above (or the level's own floor build-up, if it is the top level). dup — the level above already
 * has a slab over that place.
 */
export function ceilSlabTop(pts) {
  const lv = lvCur(),
    up = lvAbove(lv);
  const z = (lv.h || 3000) + (up ? up.top || 0 : lv.top || 0);
  if (up && pts && pts.length > 2) {
    const c = polyCentroid(pts);
    const s = lvArr(up.id).find(e => e.type === 'slab' && e.pts && e.pts.length > 2 && inPoly(c, e.pts));
    if (s) return { dup: up, z: up.z - lv.z + (+s.z || 0), bot: up.z - lv.z + (+s.z || 0) - (+s.th || 200) };
  }
  return { z, bot: z - (lv.slab || 200) };
}

/**
 * The underside of the slab over a set of points, mm in the level's coordinates: the room height `S.ceil`, or lower where a ceiling slab of the
 * level («Плита потолка», role 'ceil') covers one of them (its underside is z − th). The single limit for everything that hangs on or under the
 * slab (a cable route, a junction box on the slab, a light, a diffuser): nothing of them goes above it.
 * @param {{x:number,y:number}[]} pts plan points; along a polyline a sample every 300 mm is taken
 * @param {object[]} [ents] the elements of another level (default: the open one)
 * @returns {number} height, mm
 */
export function slabUnder(pts, ents) {
  let u = S.ceil;
  const slabs = query('slab', e => e.role === 'ceil' && e.pts && e.pts.length > 2 && e.z - (e.th || 200) > 0, ents);
  if (!slabs.length || !pts || !pts.length) return u;
  const at = p => {
    for (const sl of slabs) if (inPoly(p, sl.pts)) u = Math.min(u, sl.z - (sl.th || 200));
  };
  at(pts[0]);
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.ceil(dist(pts[i - 1], pts[i]) / 300));
    for (let k = 1; k <= n; k++) at(add(pts[i - 1], mul(sub(pts[i], pts[i - 1]), k / n)));
  }
  return u;
}
