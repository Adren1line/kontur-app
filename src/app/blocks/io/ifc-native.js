import { defDoorCfg } from '../building/openings/doors.js';
import { defWinCfg } from '../building/openings/windows.js';
import { LV, levelsState, lvCur, withLevel } from '../building/slabs/levels.js';
import { computeType, defFin, findOrMakeType } from '../building/walls/wall-types.js';
import { wallInfo } from '../building/walls/walls.js';
import { addEntNoUndo } from '../drafting/modify.js';
import { S, ensureLayer } from '../../core/document.js';
import { P, dist, segPt } from '../../core/geom.js';

/**
 * IFC elements → the project: storeys become levels, straight walls become Kontur walls (with a wall type of their
 * thickness), doors / windows / unfilled openings become Kontur openings hosted in those walls; everything else stays
 * a mesh object on its level.
 */





/** Convex hull (monotone chain) of plan points [[x, y]…]. */
function hull2(pts) {
  const P_ = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P_.length < 3) return P_;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [],
    up = [];
  for (const p of P_) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i = P_.length - 1; i >= 0; i--) {
    const p = P_[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** Smallest-area rectangle around the points: {c: [x, y], u: [ux, uy] (long side), L, W, fill (hull / rect area)}. */
function minRect(pts) {
  const H = hull2(pts);
  if (H.length < 3) return null;
  let ha = 0;
  for (let i = 0; i < H.length; i++) {
    const a = H[i],
      b = H[(i + 1) % H.length];
    ha += a[0] * b[1] - b[0] * a[1];
  }
  ha = Math.abs(ha) / 2;
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const a = H[i],
      b = H[(i + 1) % H.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const ux = (b[0] - a[0]) / l,
      uy = (b[1] - a[1]) / l;
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const p of H) {
      const u = p[0] * ux + p[1] * uy,
        v = -p[0] * uy + p[1] * ux;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area - 1e-6) best = { area, ux, uy, u0, u1, v0, v1 };
  }
  if (!best) return null;
  const { ux, uy, u0, u1, v0, v1 } = best;
  const cu = (u0 + u1) / 2,
    cv = (v0 + v1) / 2;
  const c = [cu * ux - cv * uy, cu * uy + cv * ux];
  let du = u1 - u0,
    dv = v1 - v0,
    u = [ux, uy];
  if (dv > du) {
    [du, dv] = [dv, du];
    u = [-uy, ux];
  }
  return { c, u, L: du, W: dv, fill: best.area > 0 ? ha / best.area : 0 };
}
const vertsOf = el => {
  const out = [];
  let z0 = Infinity,
    z1 = -Infinity;
  for (const m of el.meshes)
    for (let i = 0; i + 2 < m.pos.length; i += 3) {
      out.push([m.pos[i], m.pos[i + 1]]);
      z0 = Math.min(z0, m.pos[i + 2]);
      z1 = Math.max(z1, m.pos[i + 2]);
    }
  return { xy: out, z0, z1 };
};
const IS_WALL = c => /^IFCWALL(STANDARDCASE|ELEMENTEDCASE)?$/.test(c);
const IS_DOOR = c => /^IFCDOOR(STANDARDCASE)?$/.test(c);
const IS_WIN = c => /^IFCWINDOW(STANDARDCASE)?$/.test(c);

/**
 * Places parsed IFC elements into the project. opts.levels — storeys → levels; opts.native — walls / doors / windows
 * as Kontur elements; shift — plan shift of the whole model; mkInst(el, lv) adds a mesh object (on the current
 * level, called inside the level of the element). Returns counts.
 */
export function ifcToProject(els, opts, shift, mkInst) {
  const res = { walls: 0, doors: 0, windows: 0, openings: 0, meshes: 0, levels: 0, newLevels: 0 };
  const Lv = LV();
  // 1. levels
  const map = new Map(); // storey id → level
  const storeys = (els.storeys || []).filter(s => Number.isFinite(s.z));
  if (opts.levels && storeys.length) {
    for (let i = 0; i < storeys.length; i++) {
      const s = storeys[i];
      let lv = Lv.list.find(l => Math.abs((l.z || 0) - s.z) < 50);
      if (!lv) {
        const next = storeys[i + 1];
        const h = next ? Math.max(2000, next.z - s.z) : (Lv.list[Lv.list.length - 1] || {}).h || 3000;
        lv = { id: Lv.nid++, n: s.name, z: Math.round(s.z), h: Math.round(h), top: -(S.x.screed || 80), slab: 200 };
        Lv.list.push(lv);
        Lv.ents[lv.id] = [];
        res.newLevels++;
      } else if (/^Этаж \d+$/.test(lv.n) && s.name) lv.n = s.name;
      map.set(s.id, lv);
    }
    levelsState.LVGEN++;
    res.levels = map.size;
  }
  const lvOfEl = el => {
    if (!opts.levels || !storeys.length) return lvCur();
    if (el.storey != null && map.has(el.storey)) return map.get(el.storey);
    const { z0 } = vertsOf(el);
    let best = storeys[0];
    for (const s of storeys) if (s.z <= z0 + 10) best = s;
    return map.get(best.id) || lvCur();
  };
  const byLv = new Map();
  for (const el of els) {
    const lv = lvOfEl(el);
    if (!byLv.has(lv.id)) byLv.set(lv.id, { lv, list: [] });
    byLv.get(lv.id).list.push(el);
  }
  const sh = [shift.x || 0, shift.y || 0];
  for (const { lv, list } of byLv.values())
    withLevel(lv.id, () => {
      const lz = opts.levels && storeys.length ? lv.z || 0 : 0;
      const wallOf = new Map(); // IFC id → Kontur wall
      const rest = [];
      // walls first: the openings need their hosts
      for (const el of list) {
        if (el.void) continue;
        if (opts.native && IS_WALL(el.cls)) {
          const V = vertsOf(el);
          const r = V.xy.length >= 4 ? minRect(V.xy) : null;
          if (r && r.fill > 0.82 && r.W >= 30 && r.W <= 1500 && r.L >= r.W * 0.9 && V.z1 - V.z0 > 100) {
            const th = Math.round(r.W);
            const kp = (el.psets && el.psets['Контур']) || {};
            const kH = parseFloat(kp['Высота, мм']),
              kZ = parseFloat(kp['Отметка низа, мм']) || 0;
            const c = [r.c[0] + sh[0], r.c[1] + sh[1]];
            const a = P(c[0] - (r.u[0] * r.L) / 2, c[1] - (r.u[1] * r.L) / 2),
              b = P(c[0] + (r.u[0] * r.L) / 2, c[1] + (r.u[1] * r.L) / 2);
            let t = S.wtypes.find(x => Math.abs(computeType(x).total - th) <= 2);
            if (!t)
              t = findOrMakeType({
                kind: 'layers',
                name: el.type || `Стена ${th} мм (IFC)`,
                layers: [{ m: 'Кладка', th }]
              });
            const w = addEntNoUndo({
              type: 'wall',
              a,
              b,
              th: computeType(t).total,
              // a wall written by Kontur keeps its own height and base (the 3D reaches the slabs)
              h: kH > 0 ? kH : Math.round(V.z1 - V.z0),
              z: kH > 0 ? kZ : Math.round(V.z0 - lz),
              wt: t.id,
              loc: 'c',
              ro: 0,
              fa: defFin(),
              fb: defFin(),
              layer: ensureLayer('Стены'),
              name: el.name || '',
              ifc: { guid: el.guid, cls: el.cls, type: el.type }
            });
            wallOf.set(el.id, w);
            res.walls++;
            continue;
          }
        }
        rest.push(el);
      }
      // doors, windows and bare openings hosted in the new walls
      const hostFor = (el, V) => {
        if (el.host != null && wallOf.has(el.host)) return wallOf.get(el.host);
        // geometric: the wall whose band contains the centre of the element
        const r = minRect(V.xy);
        if (!r) return null;
        const p = P(r.c[0] + sh[0], r.c[1] + sh[1]);
        let best = null,
          bd = Infinity;
        for (const w of wallOf.values()) {
          const d = dist(segPt(w.a, w.b, p), p);
          if (d < w.th / 2 + 120 && d < bd) {
            bd = d;
            best = w;
          }
        }
        return best;
      };
      for (const el of opts.native ? list : []) {
        const kind = IS_DOOR(el.cls) ? 'door' : IS_WIN(el.cls) ? 'window' : el.void && !el.filled ? 'opening' : null;
        if (!kind) continue;
        // the size of the hole: from the opening the element fills (the rough opening), else from the element itself
        const opEl = el.opening != null ? list.find(x => x.id === el.opening) : null;
        const V = vertsOf(opEl || el);
        const w = V.xy.length ? hostFor(el, vertsOf(el)) : null;
        if (!w) continue; // stays a mesh object
        const wi = wallInfo(w);
        let t0 = Infinity,
          t1 = -Infinity;
        for (const q of V.xy) {
          const t = (q[0] + sh[0] - w.a.x) * wi.u.x + (q[1] + sh[1] - w.a.y) * wi.u.y;
          t0 = Math.min(t0, t);
          t1 = Math.max(t1, t);
        }
        const ow = Math.round(t1 - t0),
          oh = Math.round(V.z1 - V.z0);
        if (!(ow > 100 && oh > 100) || t0 < -50 || t1 > wi.L + 50) continue;
        const sill = Math.max(0, Math.round(V.z0 - lz - (w.z || 0)));
        const base = {
          host: w.id,
          t: Math.round((t0 + t1) / 2),
          w: ow,
          h: oh,
          sill,
          name: el.name || '',
          ifc: { guid: el.guid, cls: el.cls, type: el.type }
        };
        if (kind === 'door')
          addEntNoUndo({
            type: 'door',
            ...base,
            flip: false,
            hand: false,
            cfg: defDoorCfg(),
            layer: ensureLayer('Двери')
          });
        else if (kind === 'window')
          addEntNoUndo({
            type: 'window',
            ...base,
            flip: false,
            hand: false,
            cfg: defWinCfg(ow),
            layer: ensureLayer('Окна')
          });
        else addEntNoUndo({ type: 'opening', ...base, shape: 'rect', rise: 300, layer: w.layer });
        res[kind === 'door' ? 'doors' : kind === 'window' ? 'windows' : 'openings']++;
        el.placed = true;
      }
      for (const el of rest) {
        if (el.placed || el.void) continue;
        if (lz)
          for (const m of el.meshes) {
            const p = m.pos;
            for (let i = 2; i < p.length; i += 3) p[i] -= lz;
          }
        mkInst(el, lv);
        res.meshes++;
      }
    });
  return res;
}

