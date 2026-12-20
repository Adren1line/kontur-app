/**
 * blocks/building/slabs/railings.js
 *
 * Railings as standalone elements (galleries, openings) and slab holes.
 */
import { S, ensureLayer, view, visible } from '../../../core/document.js';
import { C, ctx } from '../../../core/env.js';
import { P, add, dist, fmtNum, inPoly, mul, nrm, polyArea, segPt, sub } from '../../../core/geom.js';
import { addEnt } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { XT } from '../../../core/xt.js';
import { defineTools, kw } from '../../commands/index.js';
import { plen } from '../../routing/index.js';
import { log, xGroups } from '../../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { RLT, railBuild, stairHole } from '../stairs/stairs.js';
import { LV, WLV, WLVKEEP, lvBelow, lvById } from './levels.js';
import { sholeArea, sholeBad, sholePoly } from './slab-openings.js';
import { slabPassHoles } from './slab-pass.js';

/* ---------- railing entity (galleries, mezzanines, openings) ---------- */
XT.rail = {
  layer: 'Лестницы и ограждения',
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (let i = 0; i < e.pts.length - 1; i++) m = Math.min(m, dist(segPt(e.pts[i], e.pts[i + 1], p), p));
    return Math.max(0, m - 25);
  },
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : col;
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    for (const s of [-25, 25]) {
      const L = offsetPolyline(e.pts, s);
      pathPoly(L, false);
      ctx.stroke();
    }
    ctx.fillStyle = c;
    for (const p of railPosts(e)) {
      const s = w2s(p),
        r = Math.max(1.5, 20 * view.k);
      ctx.fillRect(s.x - r, s.y - r, 2 * r, 2 * r);
    }
    ctx.restore();
  },
  k3: e => 0,
  build3(e) {
    const mb = MB();
    const pts = e.pts.map(p => [p.x, p.y, (e.z || 0) + e.h]);
    railBuild(mb, pts, () => e.z || 0, e.kind, { H: e.h });
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Ограждение ${e.h} · ${(RLT[e.kind] || '').split(' ')[0].toLowerCase()}`,
  panel: e =>
    xGroups(e, [
      [
        'Ограждение',
        RLT[e.kind],
        [
          ['Тип', 'kind', 's', Object.entries(RLT)],
          ['Высота, мм', 'h', 'n'],
          ['Отметка низа', 'z', 'n'],
          ['Длина', fmtNum(plen(e.pts) / 1000, 2) + ' м', 'r'],
          ...(e.h < 1000 ? [['Норма', 'Для балконов, галерей и перепадов ≥ 1 м — не ниже 1000–1200 мм', 'r']] : [])
        ]
      ]
    ]),
  spec(e, put) {
    const mb = MB();
    const st = railBuild(
      mb,
      e.pts.map(p => [p.x, p.y, (e.z || 0) + e.h]),
      () => e.z || 0,
      e.kind,
      { H: e.h }
    );
    const S_ = 'Лестницы и ограждения';
    put(S_, 'rh', { name: 'Поручень Ø50, м', u: 'м' }, r => {
      r.q = Math.round((r.q + st.len / 1000) * 10) / 10;
      r.ids.push(e.id);
    });
    put(S_, 'rp', { name: 'Стойка ограждения 40×40', u: 'шт' }, r => {
      r.q += st.posts;
      r.ids.push(e.id);
    });
    if (st.fl)
      put(S_, 'rf', { name: 'Фланец настенный поручня Ø80', u: 'шт' }, r => {
        r.q += st.fl;
        r.ids.push(e.id);
      });
    if (st.bal)
      put(S_, 'rb', { name: 'Балясина 20×20', u: 'шт' }, r => {
        r.q += st.bal;
        r.ids.push(e.id);
      });
    if (st.glass)
      put(S_, 'rg', { name: 'Стекло триплекс 10 мм, м²', u: 'м²' }, r => {
        r.q = Math.round((r.q + st.glass) * 100) / 100;
        r.ids.push(e.id);
      });
  }
};
export function offsetPolyline(pts, d) {
  if (pts.length < 2) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)];
    const u = nrm(sub(b, a));
    out.push(add(pts[i], mul(P(-u.y, u.x), d)));
  }
  return out;
}
function railPosts(e) {
  const r = [...e.pts];
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1],
      b = e.pts[i];
    const k = Math.floor(dist(a, b) / 1000);
    for (let q = 1; q <= k; q++) r.push(add(a, mul(sub(b, a), q / (k + 1))));
  }
  return r;
}
function mkRail() {
  const pts = [];
  let kind = mkRail.k || 'bal',
    h = mkRail.h || 1000;
  return {
    name: 'rail',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      `Ограждение (${(RLT[kind] || '').split(' ')[0].toLowerCase()}, h=${h}): ${pts.length ? 'следующая точка или Enter' : 'первая точка'} [Балясины/Стекло/Прутья/Высота]:`,
    hasValue: () => true,
    onValue(v) {
      if (v >= 500 && v <= 1500) {
        h = mkRail.h = v;
      }
    },
    onInput(s) {
      const m = { балясины: 'bal', стекло: 'glass', прутья: 'rods', панель: 'panel' };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        kind = mkRail.k = k;
        return true;
      }
      if (kw(s, 'в', 'высота', 'h')) {
        log('Введите высоту числом, мм');
        return true;
      }
      return false;
    },
    onPoint(p) {
      pts.push(p);
    },
    onEnter() {
      if (pts.length > 1)
        addEnt({ type: 'rail', kind, h, z: 0, pts: pts.slice(), layer: ensureLayer('Лестницы и ограждения') });
      return 'end';
    },
    preview(cur) {
      if (pts.length) drawEnt({ type: 'rail', kind, h, z: 0, pts: [...pts, cur] }, 'ghost');
    }
  };
}

/**
 * Outline of a slab as it is built: an edge that runs along the inner face of a wall is moved to the far face of
 * that wall — the slab rests on the wall (on its full thickness, or on half of it when another slab is on the other
 * side). So a slab drawn along the rooms still covers the walls under it.
 */
export function slabOutline(e) {
  const pts = e.pts;
  const n = pts.length;
  if (n < 3) return pts;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
  const ccw = area > 0;
  const walls = S.ents.filter(w => w.type === 'wall' && visible(w));
  const others = S.ents.filter(x => x.type === 'slab' && x !== e && x.pts && x.pts.length > 2);
  const off = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const L = dist(a, b);
    if (L < 1) {
      off.push(0);
      continue;
    }
    const u = mul(sub(b, a), 1 / L);
    const out = ccw ? P(u.y, -u.x) : P(-u.y, u.x); // outward normal
    let best = 0;
    for (const w of walls) {
      const wu = nrm(sub(w.b, w.a));
      if (Math.abs(wu.x * u.y - wu.y * u.x) > 0.02) continue; // not parallel
      // distance of the wall axis from the edge line, outward
      const dd = (w.a.x - a.x) * out.x + (w.a.y - a.y) * out.y;
      if (Math.abs(dd - w.th / 2) > 25) continue; // the edge is not on the inner face
      // the wall runs along the edge
      const t0 = (w.a.x - a.x) * u.x + (w.a.y - a.y) * u.y,
        t1 = (w.b.x - a.x) * u.x + (w.b.y - a.y) * u.y;
      const ov = Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
      if (ov < Math.min(L * 0.5, 300)) continue;
      // another slab on the far side of the wall: share the wall
      const m = add(add(a, mul(u, L / 2)), mul(out, w.th + 40));
      const shared = others.some(o => inPoly(m, o.pts));
      best = Math.max(best, shared ? w.th / 2 : w.th);
    }
    off.push(best);
  }
  if (!off.some(Boolean)) return pts;
  // offset edge lines, new corners at their intersections
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const L = dist(a, b) || 1;
    const u = mul(sub(b, a), 1 / L);
    const out = ccw ? P(u.y, -u.x) : P(-u.y, u.x);
    lines.push({ p: add(a, mul(out, off[i])), u });
  }
  const res = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i - 1 + n) % n],
      B = lines[i];
    const den = A.u.x * B.u.y - A.u.y * B.u.x;
    if (Math.abs(den) < 1e-6) {
      res.push(B.p);
      continue;
    }
    const t = ((B.p.x - A.p.x) * B.u.y - (B.p.y - A.p.y) * B.u.x) / den;
    res.push(add(A.p, mul(A.u, t)));
  }
  return res;
}
/** All holes of a slab: openings (shole), the stairs of the level below, and the holes the risers and shafts make themselves (slab-pass.js). */
export function slabHoles(e) {
  const out = slabHolesOwn(e);
  try {
    for (const h of slabPassHoles(e, out)) out.push(h);
  } catch (err) {}
  return out;
}
/** Only the holes that the risers and shafts make themselves (for the plan symbol): [[{x,y}]]. */
export function slabRiserHoles(e) {
  try {
    return slabPassHoles(e, slabHolesOwn(e));
  } catch (err) {
    return [];
  }
}
/**
 * The openings (shole) that cut the slab: the ones of its level whose outline lies inside the outline of the slab; a
 * free outline that crosses itself cuts nothing (the checks say so). In the specification of all levels the elements
 * of every level stand in one list and carry `__lv` (levels.js, specAllLevels): an opening cuts the slabs of its own level only.
 * @param {object} e slab
 * @returns {object[]} elements 'shole'
 */
function slabOpenings(e) {
  const out = [];
  if (!e.pts || e.pts.length < 3) return out;
  for (const h of S.ents) {
    if (h.type !== 'shole' || h.__lv !== e.__lv || sholeBad(h)) continue;
    const P_ = sholePoly(h);
    if (P_.length > 2 && P_.every(p => inPoly(p, e.pts))) out.push(h);
  }
  return out;
}
/**
 * Area of a slab without its openings, mm²: the drawn outline minus the openings (shole) that cut it — a circle, a
 * rectangle, a free outline with its arcs (exact areas). The holes of the stairs and of the risers are not taken off.
 * @param {object} e slab
 * @returns {{net:number, gross:number, holes:number, n:number}} net — the area of the slab; gross — of its outline; holes — of the openings; n — their number
 */
export function slabArea(e) {
  const gross = Math.abs(polyArea(e.pts || []));
  let holes = 0,
    n = 0;
  try {
    for (const h of slabOpenings(e)) {
      holes += sholeArea(h);
      n++;
    }
  } catch (err) {}
  holes = Math.min(holes, gross);
  return { net: gross - holes, gross, holes, n };
}
/** Holes of a slab that are drawn as separate elements: openings (shole) and the stairs of the level below. */
function slabHolesOwn(e) {
  const out = [];
  try {
    for (const h of slabOpenings(e)) out.push(sholePoly(h).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })));
  } catch (err) {}
  try {
    if (!S.x.lv) return out;
    const L = LV();
    const id = WLV != null ? WLV : L.cur;
    const lv = lvById(id);
    const b = lv && lvBelow(lv);
    if (!b) return out;
    const arr = b.id === L.cur ? WLVKEEP || S.ents : L.ents[b.id] || [];
    const top = lv.z + (e.z || 0);
    for (const st of arr) {
      if (st.type !== 'stair') continue;
      const zt = b.z + (st.z || 0) + st.H;
      if (Math.abs(zt - top) > (e.th || 200) + 300) continue;
      const h = stairHole(st, e.th);
      if (h && h.length > 2 && h.every(p => inPoly(p, e.pts)))
        out.push(h.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })));
    }
    return out;
  } catch (err) {
    return out;
  }
}

/* ---------- tools ---------- */
defineTools({
  rail: {
    command: { t: 'ОГРАЖДЕНИЕ', m: mkRail, a: ['rail', 'огр', 'ограждение', 'перила'] },
    title: 'Ограждение · ОГР / RAIL',
    icon: '<path d="M2 6h16"/><path d="M3 6v11M17 6v11"/><path d="M6.5 6v11M10 6v11M13.5 6v11" opacity=".75"/>',
    help: 'Ограждение: точки по краю (галерея, проём, антресоль). Тип: балясины, стекло, прутья; число — высота.'
  }
});
