/**
 * blocks/building/slabs/slab-openings.js
 *
 * Openings in slabs (penetrations) and checks of pipes passing through slabs.
 * Entity: { type:'shole', shape, sleeve, fire } — `shape: 'round'` { p, d }, `'rect'` { p, w, h, rot }, `'free'` { pts, b? }:
 * a closed outline drawn by the user, its arc segments are the bulges `b` (one per point, as in a polyline; the hook
 * `arcEdges`). Every reader takes the outline from `sholePoly` (arcs flattened), the centre from `sholeCen`, the area from
 * `sholeArea`, so a new shape needs no change in them.
 */
import { S, ensureLayer, uiHooks, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { C, D2R, TAU, ctx } from '../../../core/env.js';
import { P, add, dist, fmt, inPoly, mul, plural, polyArea, polyCentroid, sub } from '../../../core/geom.js';
import { addEnt } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { defineTools, kw } from '../../commands/index.js';
import { PSYS, insTh, pipeZ, portAt } from '../../plumbing/index.js';
import { LP } from '../../routing/index.js';
import { escNum, log, xGroups } from '../../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { fpFlat } from './floor-parts.js';
import { distToPoly } from './floors.js';
import { lvCur } from './levels.js';

/* ---------- slab openings ---------- */
var SHK = {
  round: 'Круглое (алмазное бурение)',
  rect: 'Прямоугольное (проём)',
  free: 'Свободный контур (проём)'
};
/** True for an opening of a free shape: a closed outline `pts` of three points or more (arc segments — the bulges `b`). */
const sholeFree = e => !!e && e.shape === 'free' && Array.isArray(e.pts) && e.pts.length > 2;

/* The derived geometry of a free outline (flattened polygon, area, self-crossing, inner point) costs a pass over the
   points; it is kept per element until the points or the bulges change. */
const FREE_MEMO = new WeakMap();
/**
 * Derived geometry of an opening of a free shape.
 * @param {object} e opening with `shape: 'free'`
 * @returns {{poly:{x:number,y:number}[], area:number, len:number, cross:boolean, cen:{x:number,y:number}, arcs:number}}
 * poly — the outline with the arcs flattened; area — exact, mm² (arc segments by the formula of a circular segment);
 * len — perimeter, mm; cross — the outline crosses itself; cen — a point inside the outline; arcs — number of arc segments
 */
function freeGeo(e) {
  const k = JSON.stringify([e.pts, e.b || 0]);
  const m = FREE_MEMO.get(e);
  if (m && m.k === k) return m.v;
  const n = e.pts.length;
  const poly = fpFlat({ pts: e.pts, b: e.b, closed: true }).pts;
  let A = polyArea(e.pts),
    arcs = 0,
    len = 0;
  for (let i = 0; i < n; i++) {
    const a = e.pts[i],
      b = e.pts[(i + 1) % n],
      bu = (Array.isArray(e.b) && +e.b[i]) || 0,
      ch = dist(a, b);
    if (Math.abs(bu) < 1e-9 || ch < 1e-9) {
      len += ch;
      continue;
    }
    const th = 4 * Math.atan(Math.abs(bu)),
      r = ch / (2 * Math.sin(th / 2));
    // a counter-clockwise arc (bulge > 0) lies to the right of a → b: it adds to a counter-clockwise outline
    A += Math.sign(bu) * ((r * r) / 2) * (th - Math.sin(th));
    len += r * th;
    arcs++;
  }
  const v = { poly, area: Math.abs(A), len, cross: polyCrossesSelf(poly), cen: polyInner(poly), arcs };
  FREE_MEMO.set(e, { k, v });
  return v;
}
/** True when two edges of a closed polygon that are not neighbours cross (the ends of the edges are not counted). */
function polyCrossesSelf(q) {
  const n = q.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = q[i],
      b = q[(i + 1) % n],
      rx = b.x - a.x,
      ry = b.y - a.y;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = q[j],
        d = q[(j + 1) % n],
        sx = d.x - c.x,
        sy = d.y - c.y,
        den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den,
        u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) return true;
    }
  }
  return false;
}
/** Parameters 0…1 of the pieces of the segment a–b that lie inside the closed polygon q: [[t0, t1], …]. */
function segInPoly(a, b, q) {
  const ts = [0, 1],
    rx = b.x - a.x,
    ry = b.y - a.y;
  for (let i = 0; i < q.length; i++) {
    const c = q[i],
      d = q[(i + 1) % q.length],
      sx = d.x - c.x,
      sy = d.y - c.y,
      den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den,
      u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const m = (ts[i] + ts[i + 1]) / 2;
    if (ts[i + 1] - ts[i] > 1e-9 && inPoly(P(a.x + rx * m, a.y + ry * m), q)) out.push([ts[i], ts[i + 1]]);
  }
  return out;
}
/** A point inside a closed polygon: its centroid, or (a concave outline whose centroid is outside) the middle of the widest piece of the horizontal line through the centroid that lies inside. */
function polyInner(q) {
  const c = polyCentroid(q);
  if (inPoly(c, q)) return c;
  let x0 = Infinity,
    x1 = -Infinity;
  for (const p of q) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
  }
  const a = P(x0 - 1, c.y),
    b = P(x1 + 1, c.y);
  let best = null;
  for (const [t0, t1] of segInPoly(a, b, q)) if (!best || t1 - t0 > best[1] - best[0]) best = [t0, t1];
  return best ? P(a.x + ((b.x - a.x) * (best[0] + best[1])) / 2, c.y) : c;
}
/**
 * Plan outline of a slab opening: the circle by 32 points, the turned rectangle, or the free outline with its arcs flattened.
 * @param {object} e opening
 * @returns {{x:number,y:number}[]}
 */
export function sholePoly(e) {
  if (e.shape === 'free') return sholeFree(e) ? freeGeo(e).poly : [];
  if (e.shape === 'round') {
    const r = (e.d || 110) / 2;
    return Array.from({ length: 32 }, (_, i) =>
      P(e.p.x + Math.cos((i / 32) * TAU) * r, e.p.y + Math.sin((i / 32) * TAU) * r)
    );
  }
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    a = (e.w || 200) / 2,
    b = (e.h || 200) / 2;
  return [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b]
  ].map(([x, y]) => P(e.p.x + c * x - s * y, e.p.y + s * x + c * y));
}
/**
 * Area of a slab opening, mm²: the circle and the rectangle by their sizes, the free outline exactly (with its arcs).
 * @param {object} e opening
 * @returns {number}
 */
export function sholeArea(e) {
  if (e.shape === 'free') return sholeFree(e) ? freeGeo(e).area : 0;
  if (e.shape === 'round') return (Math.PI * (e.d || 110) * (e.d || 110)) / 4;
  return (e.w || 200) * (e.h || 200);
}
/**
 * A point of the opening that lies inside it: the centre `p` of a round or a rectangular one, a point inside the free
 * outline (it has no stored centre). The label, the snap point, the place of an issue and the riser of a cable use it.
 * @param {object} e opening
 * @returns {{x:number,y:number}}
 */
export function sholeCen(e) {
  if (e.shape === 'free') return sholeFree(e) ? freeGeo(e).cen : P(0, 0);
  return e.p;
}
/** True when the free outline of the opening crosses itself (such an opening does not cut the slab). */
export const sholeBad = e => sholeFree(e) && freeGeo(e).cross;
/** Area of the opening as the text of the program, m² with two decimals: «1.25». */
const sholeM2 = e => (sholeArea(e) / 1e6).toFixed(2);
/** Size of the opening as text: «Ø110», «300×300», «свободной формы 1.25 м²». */
function sholeTag(e) {
  if (e.shape === 'round') return 'Ø' + e.d;
  if (e.shape === 'free')
    return sholeBad(e) ? 'свободной формы (контур пересекает себя)' : `свободной формы ${sholeM2(e)} м²`;
  return e.w + '×' + e.h;
}
/**
 * True when the point p is at the opening within `tol` mm: closer to its centre than `tol` or half of its clear size
 * (a round or a rectangular one, as before), inside a free outline or within `tol` of its edge.
 * @param {object} e opening
 * @param {{x:number,y:number}} p point on the plan
 * @param {number} tol tolerance, mm
 * @returns {boolean}
 */
export function sholeNear(e, p, tol) {
  if (sholeFree(e)) {
    const q = freeGeo(e).poly;
    return inPoly(p, q) || distToPoly(p, q) <= tol;
  }
  if (e.shape === 'free') return false;
  return dist(e.p, p) <= Math.max(tol, (e.shape === 'round' ? e.d : Math.min(e.w, e.h)) / 2);
}
/**
 * True when a thing of the given size centred at p passes through the opening: a circle of Ø `d` or a box `w × h`
 * (a free outline: the point is inside and the edge is not closer than half of the size).
 * @param {object} e opening
 * @param {{x:number,y:number}} p centre of the thing
 * @param {{d?:number, w?:number, h?:number}} size its size, mm
 * @returns {boolean}
 */
export function sholeFits(e, p, size) {
  if (e.shape === 'round') return dist(e.p, p) + (size.d || 0) / 2 <= (e.d || 110) / 2 + 1;
  if (e.shape === 'free') {
    if (!sholeFree(e)) return false;
    const q = freeGeo(e).poly,
      r = size.d ? size.d / 2 : Math.hypot(size.w || 0, size.h || 0) / 2;
    return inPoly(p, q) && distToPoly(p, q) + 1 >= r;
  }
  return (
    Math.abs(e.p.x - p.x) <= (e.w || 200) / 2 - (size.w || size.d || 0) / 2 + 1 &&
    Math.abs(e.p.y - p.y) <= (e.h || 200) / 2 - (size.h || size.d || 0) / 2 + 1
  );
}
/**
 * The free outline that repeats a round or a rectangular opening (the shape of an existing opening is switched to
 * «Свободный контур»): the four corners of the rectangle, or the circle as four quarter arcs.
 * @param {object} e opening with the sizes of the old shape
 * @param {string} was the old shape ('round' | 'rect')
 * @returns {{pts:{x:number,y:number}[], b:number[]}}
 */
function sholeOutlineOf(e, was) {
  if (was === 'round') {
    const r = (e.d || 110) / 2,
      q = Math.tan(Math.PI / 8);
    return {
      pts: [P(e.p.x + r, e.p.y), P(e.p.x, e.p.y + r), P(e.p.x - r, e.p.y), P(e.p.x, e.p.y - r)],
      b: [q, q, q, q]
    };
  }
  return { pts: sholePoly({ ...e, shape: 'rect' }).map(p => P(p.x, p.y)), b: [0, 0, 0, 0] };
}
/**
 * The opening under a point: `d` — the diameter of the thing that must pass (a round opening holds it whole).
 * @param {{x:number,y:number}} p point on the plan
 * @param {number} [d] diameter, mm
 * @returns {object|null}
 */
export function slabHoleAt(p, d) {
  for (const e of S.ents) {
    if (e.type !== 'shole') continue;
    if (e.shape === 'round') {
      if (dist(e.p, p) + (d || 0) / 2 <= (e.d || 110) / 2 + 1) return e;
    } else if (inPoly(p, sholePoly(e))) return e;
  }
  return null;
}
XT.shole = {
  layer: 'Отверстия и проходки',
  /** Plan outline of the slab opening in the floor finish; no cut in the ceiling (hook cut of the contract). */
  cut: (e, where) => (where === 'floor' ? sholePoly(e) : null),
  prims: e => closedSegs(sholePoly(e)),
  dist: (e, p) => (inPoly(p, sholePoly(e)) ? -0.2 : null),
  inside: (e, p) => inPoly(p, sholePoly(e)),
  keys: e =>
    sholeFree(e)
      ? [
          ...e.pts.map(p => ({ p, k: 'end' })),
          ...closedSegs(e.pts)
            .filter((s, i) => !(Array.isArray(e.b) && Math.abs(+e.b[i] || 0) > 1e-9))
            .map(s => ({ p: P((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2), k: 'mid' })),
          { p: sholeCen(e), k: 'ins' }
        ]
      : [{ p: e.p, k: 'ins' }],
  sample: e => sholePoly(e),
  map: (n, e, f, dA) => {
    if (e.shape === 'free') {
      if (Array.isArray(e.pts)) n.pts = e.pts.map(f);
      return;
    }
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  /** Mirror: the bulges of a free outline change their sign. */
  mirror: (n, e) => {
    if (Array.isArray(e.b)) n.b = e.b.map(x => -(x || 0));
  },
  /** A free outline keeps its arc segments as the bulges `e.b`: the vertex editing keeps them in step, an edge is bent from the menu of its grip. */
  arcEdges: e => sholeFree(e),
  grips: (e, set, mv) =>
    sholeFree(e)
      ? // a free outline: the vertices, the edges (an arc — at its middle), and the inner point that moves it whole
        e.pts
          .map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) }))
          .concat(e.pts.length <= 200 && uiHooks.edgeGrips ? uiHooks.edgeGrips({ ...e, closed: true }, set) : [])
          .concat(mv ? [{ p: sholeCen(e), apply: mv(sholeCen(e)) }] : [])
      : [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : '#e07a5f';
    const P_ = sholePoly(e);
    if (P_.length < 3) return;
    const free = e.shape === 'free',
      bad = free && sholeBad(e);
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 2 : 1.3;
    // a self-crossing outline cuts nothing: it is drawn dashed, without the cross
    if (bad) ctx.setLineDash([5, 4]);
    pathPoly(P_);
    ctx.stroke();
    ctx.setLineDash([]);
    let top = null;
    if (free) {
      // the cross of an opening: the diagonals of the bounding box, only inside the outline
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const p of P_) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      top = P((x0 + x1) / 2, y1 + 60);
      if (!bad)
        for (const [a, b] of [
          [P(x0, y0), P(x1, y1)],
          [P(x0, y1), P(x1, y0)]
        ])
          for (const [t0, t1] of segInPoly(a, b, P_)) {
            pathPoly([add(a, mul(sub(b, a), t0)), add(a, mul(sub(b, a), t1))], false);
            ctx.stroke();
          }
    } else {
      const b =
        e.shape === 'round'
          ? [
              add(e.p, P((-e.d / 2) * 0.7, (-e.d / 2) * 0.7)),
              add(e.p, P((e.d / 2) * 0.7, (e.d / 2) * 0.7)),
              add(e.p, P((-e.d / 2) * 0.7, (e.d / 2) * 0.7)),
              add(e.p, P((e.d / 2) * 0.7, (-e.d / 2) * 0.7))
            ]
          : [P_[0], P_[2], P_[1], P_[3]];
      pathPoly([b[0], b[1]], false);
      ctx.stroke();
      pathPoly([b[2], b[3]], false);
      ctx.stroke();
      top = add(e.p, P(0, (e.shape === 'round' ? e.d : e.h) / 2 + 60));
    }
    if (!ghost && view.k > 0.05) {
      const s = w2s(top);
      ctx.fillStyle = c;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        free
          ? bad
            ? 'Отв. — контур пересекает себя'
            : `Отв. ${sholeM2(e)} м²`
          : `Отв. ${sholeTag(e)}${e.sleeve ? ' гильза' : ''}`,
        s.x,
        s.y
      );
    }
    ctx.restore();
  },
  k3: e => [lvCur().top, lvCur().slab],
  build3(e) {
    const top = lvCur().top,
      th = lvCur().slab || 200;
    const mb = MB();
    if (e.shape === 'round' && e.sleeve) {
      mb.tag(`Гильза Ø${e.d}`);
      mb.sweep(
        [
          [e.p.x, e.p.y, top - th - 10],
          [e.p.x, e.p.y, top + 30]
        ],
        e.d / 2,
        '#9aa1a9',
        24,
        0.6,
        false
      );
    }
    const P_ = sholePoly(e).map(p => [p.x, p.y]);
    if (e.fire && e.shape === 'free') {
      // the fire sealing of a free outline runs along its edge under the slab
      mb.tag('Противопожарная муфта / заделка');
      for (let i = 0; i < P_.length; i++) {
        const a = P_[i],
          b = P_[(i + 1) % P_.length];
        mb.tube([a[0], a[1], top - th - 12], [b[0], b[1], top - th - 12], 12, '#c94b4b', 6);
      }
    } else if (e.fire) {
      mb.tag('Противопожарная муфта / заделка');
      mb.sweep(
        [
          [e.p.x, e.p.y, top - th - 25],
          [e.p.x, e.p.y, top - th]
        ],
        (e.shape === 'round' ? e.d / 2 : Math.max(e.w, e.h) / 2) + 15,
        '#c94b4b',
        24
      );
    }
    mb.tag('Контур отверстия');
    for (let i = 0; i < P_.length; i++) {
      const a = P_[i],
        b = P_[(i + 1) % P_.length];
      mb.tube([a[0], a[1], top + 1], [b[0], b[1], top + 1], 3, '#e07a5f', 6);
    }
    return meshGroup(mb.meshes(), {});
  },
  group: e => `Отверстие в плите ${sholeTag(e)}`,
  panel: e => {
    const p = query('pipe', x => x.pts.some(q => slabHoleAt(q) === e));
    const g = sholeFree(e) ? freeGeo(e) : null;
    return xGroups(e, [
      [
        'Отверстие в плите',
        sholeTag(e),
        [
          ['Форма', 'shape', 's', Object.entries(SHK)],
          ...(e.shape === 'round'
            ? [['Диаметр, мм', 'd', 'n']]
            : e.shape === 'free'
              ? [
                  [
                    'Контур',
                    g
                      ? `${e.pts.length} ${plural(e.pts.length, 'вершина', 'вершины', 'вершин')}${g.arcs ? `, дуг: ${g.arcs}` : ''}${g.cross ? ' — <b>пересекает сам себя</b>' : ''}`
                      : 'не задан',
                    'r'
                  ],
                  ['Площадь', g && !g.cross ? `${sholeM2(e)} м²` : '—', 'r'],
                  ['Периметр', g ? `${fmt(Math.round(g.len))} мм` : '—', 'r'],
                  [
                    'Правка',
                    'ручки вершин и рёбер на плане; ПКМ по ручке — добавить / удалить вершину, дуга / отрезок',
                    'r'
                  ]
                ]
              : [
                  ['Ширина', 'w', 'n'],
                  ['Длина', 'h', 'n'],
                  ['Поворот, °', 'rotd', 'n']
                ]),
          ...(e.shape === 'free' ? [] : [['Гильза', 'sleeve', 'b']]),
          ['Противопожарная муфта / огнезащитная заделка', 'fire', 'b'],
          ['Плита', `верх ${fmt(lvCur().top)} · толщина ${escNum(lvCur().slab, 200) || 200} мм`, 'r'],
          ['Проходит', p.map(x => `${PSYS[x.sys] ? PSYS[x.sys].n : ''} Ø${x.d}`).join(', ') || '—', 'r']
        ]
      ]
    ]);
  },
  onSet(e, p, v, old) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p !== 'shape' || v === old) return;
    if (v === 'free') {
      // the free outline starts as the old shape: its corners (a circle — four arcs) are then edited by the grips
      if (!sholeFree(e)) Object.assign(e, sholeOutlineOf(e, old === 'round' ? 'round' : 'rect'));
      delete e.p;
      e.sleeve = false;
    } else if (old === 'free' && Array.isArray(e.pts) && e.pts.length) {
      // back to a circle or a rectangle: by the bounding box of the outline
      const q = sholePoly({ ...e, shape: 'free' });
      const xs = (q.length ? q : e.pts).map(t => t.x),
        ys = (q.length ? q : e.pts).map(t => t.y);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      e.p = P(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2));
      e.w = Math.max(10, Math.round(x1 - x0));
      e.h = Math.max(10, Math.round(y1 - y0));
      e.d = Math.max(16, Math.round(Math.min(x1 - x0, y1 - y0)));
      e.rot = 0;
      delete e.pts;
      delete e.b;
    } else if (!e.p) e.p = P(0, 0);
  },
  fields: e => [],
  spec(e, put) {
    const S_ = 'Отверстия и проходки';
    const th = lvCur().slab || 200;
    if (e.shape === 'free') {
      // a free outline: one row per area (to 0,01 m²); the fire sealing — by the length of the edge
      // (an outline that is not set or crosses itself cuts nothing and gives no row: the checks say so)
      if (!sholeFree(e) || sholeBad(e)) return;
      const A = sholeM2(e);
      put(S_, 'shfree' + A, { name: `Проём свободной формы ${A} м² в плите ${th} мм`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      if (e.fire)
        put(S_, 'shffree', { name: 'Огнезащитная заделка проёма свободной формы по контуру', u: 'м' }, r => {
          r.q += freeGeo(e).len / 1000;
          r.ids.push(e.id);
        });
      return;
    }
    put(
      S_,
      'sh' + e.shape + (e.d || e.w + 'x' + e.h),
      {
        name:
          e.shape === 'round'
            ? `Отверстие алмазным бурением Ø${e.d} в плите ${th} мм`
            : `Проём ${e.w}×${e.h} в плите ${th} мм`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    if (e.sleeve && e.shape === 'round')
      put(S_, 'shs' + e.d, { name: `Гильза Ø${e.d} L=${th + 40}`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.fire)
      put(
        S_,
        'shf' + (e.d || e.w),
        {
          name: `Противопожарная муфта / огнезащитная заделка ${e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
  }
};
/**
 * The command «Отверстие в плите». A round or a rectangular opening is put by its centre; «Свободный контур» is drawn as a
 * closed outline by the PLINE command (`uiHooks.mkPline({ sink })`: segments and arcs, snaps, dynamic input, «Отменить»,
 * «Замкнуть») — the finished polyline becomes an opening of the shape 'free'. Enter or a click at the first point closes
 * the outline; the command goes on with the next opening.
 */
function mkSHole() {
  let d = mkSHole.d || 110,
    shape = mkSHole.shape || 'round';
  // the free outline: the inner PLINE command, the number of its points and the first of them
  let inner = null,
    pc = 0,
    first = null,
    added = false;
  const mkFree = () => {
    pc = 0;
    first = null;
    added = false;
    return uiHooks.mkPline({
      sink: o => {
        const e = sholeFromPline(o);
        if (!e) return log('Контур отверстия — не меньше трёх точек', true);
        added = true;
        addEnt(e);
        if (sholeBad(e)) log('Контур отверстия пересекает сам себя — плита им не вырезается, поправьте вершины', true);
        else log(`Отверстие свободной формы ${sholeM2(e)} м² — правка ручками вершин и рёбер`);
      }
    });
  };
  const setShape = k => {
    shape = mkSHole.shape = k;
    inner = k === 'free' && uiHooks.mkPline ? mkFree() : null;
  };
  // the inner command ended: after a finished outline the next one starts, otherwise the command ends
  const after = r => {
    if (r === 'end' && added) {
      inner = mkFree();
      return undefined;
    }
    return r;
  };
  setShape(shape === 'free' && !uiHooks.mkPline ? 'round' : shape);
  return {
    name: 'shole',
    bar: () =>
      pc
        ? null
        : [
            { n: 'Круглое', on: shape === 'round', a: () => setShape('round'), t: 'Алмазное бурение: центр и диаметр' },
            { n: 'Прямоугольное', on: shape === 'rect', a: () => setShape('rect'), t: 'Проём 300×300: центр' },
            {
              n: 'Свободный контур',
              on: shape === 'free',
              a: () => setShape('free'),
              t: 'Проём любой формы: контур по точкам, отрезки и дуги'
            }
          ],
    base: () => (inner ? inner.base() : null),
    get noDyn() {
      return !inner;
    },
    prompt: () =>
      inner
        ? pc
          ? `Свободный контур отверстия (Enter — замкнуть). ${inner.prompt()}`
          : `Отверстие в плите — свободный контур${uiHooks.mkPline.r > 0 ? ` (скругление углов R${fmt(uiHooks.mkPline.r)})` : ''}: первая точка или [Круглое/Прямоугольное]:`
        : `Отверстие в плите ${shape === 'round' ? 'Ø' + d : ''}: центр [Круглое/Прямоугольное/Свободное] или диаметр:`,
    hasValue: () => (inner ? inner.hasValue() : true),
    onValue(v) {
      if (inner) return inner.onValue(v);
      if (v >= 16 && v <= 2000) d = mkSHole.d = v;
    },
    onInput(s) {
      const t = s.trim().toLowerCase();
      if (!pc) {
        if (t.startsWith('кр')) {
          setShape('round');
          return true;
        }
        if (t.startsWith('пр')) {
          setShape('rect');
          return true;
        }
        if (t.startsWith('св') || kw(s, 'контур', 'free')) {
          setShape('free');
          return true;
        }
      }
      if (!inner) return false;
      if (kw(s, 'о', 'отменить', 'u', 'undo') && pc) pc--;
      return after(inner.onInput(s));
    },
    onPoint(p) {
      if (inner) {
        // a click at the first point closes the outline
        if (pc >= 3 && first && dist(p, first) * view.k < 8) return after(inner.onInput('з'));
        if (!pc) first = p;
        pc++;
        return inner.onPoint(p);
      }
      const q = portAt ? portAt(p, 40) : null;
      const c = q && q.z != null ? q.p : p;
      addEnt({
        type: 'shole',
        shape,
        d,
        w: 300,
        h: 300,
        rot: 0,
        p: c,
        sleeve: true,
        fire: false,
        layer: ensureLayer('Отверстия и проходки')
      });
    },
    onEnter() {
      if (!inner) return 'end';
      if (pc >= 3) return after(inner.onInput('з'));
      if (pc) log('Контур отверстия — не меньше трёх точек', true);
      return 'end';
    },
    preview(cur) {
      if (inner) return inner.preview(cur);
      drawEnt({ type: 'shole', shape, d, w: 300, h: 300, rot: 0, p: cur }, 'ghost');
    }
  };
}
/**
 * An opening of a free shape from a drawn polyline (closed by a straight segment when it was left open); null when it
 * has fewer than three points. A last point put onto the first one is dropped.
 * @param {{pts:{x:number,y:number}[], b?:number[], closed?:boolean}} o polyline of the PLINE command
 * @returns {object|null} element 'shole' (not added)
 */
function sholeFromPline(o) {
  const pts = (o.pts || []).map(p => P(p.x, p.y)),
    b = pts.map((p, i) => (o.b && +o.b[i]) || 0);
  if (pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1) {
    pts.pop();
    b.pop();
  }
  if (pts.length < 3) return null;
  // an open polyline: its last point has no segment of its own, the closing one is straight
  if (!o.closed) b[pts.length - 1] = 0;
  return {
    type: 'shole',
    shape: 'free',
    pts,
    ...(b.some(x => Math.abs(x) > 1e-9) ? { b } : {}),
    sleeve: false,
    fire: false,
    layer: ensureLayer('Отверстия и проходки')
  };
}
// where does a pipe go into the slab? returns [{p,z}] points below the slab top that are not inside an opening
function pipeSlabHits(e) {
  const top = lvCur().top,
    zs = pipeZ(e),
    r = e.d / 2 + insTh(e);
  const out = [];
  for (let i = 0; i < e.pts.length; i++) {
    if (zs[i] - r < top - 0.5 && !slabHoleAt(e.pts[i], e.d)) out.push({ p: e.pts[i], z: zs[i], i });
  }
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1],
      b = e.pts[i];
    const L = dist(a, b);
    if (L < 1) continue;
    const k = Math.ceil(L / 200);
    for (let q = 1; q < k; q++) {
      const t = q / k;
      const z = zs[i - 1] + (zs[i] - zs[i - 1]) * t;
      const p = add(a, mul(sub(b, a), t));
      if (z - r < top - 0.5 && !slabHoleAt(p, e.d)) {
        out.push({ p, z, i });
        break;
      }
    }
  }
  return out;
}
export function slabPassIssues(add_) {
  const top = lvCur().top,
    th = lvCur().slab || 200;
  for (const e of S.ents) {
    if (e.type === 'pipe') {
      const h = pipeSlabHits(e);
      if (h.length)
        add_(
          e,
          'bad',
          `Труба уходит в плиту на ${Math.round(top - (h[0].z - e.d / 2))} мм без отверстия — через плиту только по проходке («Отверстие в плите», гильза).`,
          h[0].p
        );
    }
    if (e.type === 'fix' && e.kind === 'fdrain' && e.cfg.model === 'sq' && e.cfg.out === 'v' && !slabHoleAt(e.p))
      add_(
        e,
        'bad',
        'Трап с вертикальным выпуском: нужно отверстие в плите под выпуск (Ø110–160) и согласование с нижним этажом.',
        e.p
      );
    if (e.type === 'fix' && (e.kind === 'riserK' || e.kind === 'riserW') && !(e.cfg && e.cfg.slabHole)) {
      const pts = e.kind === 'riserK' ? [LP(e, 0, e.cfg.y)] : [LP(e, -50, e.cfg.y), LP(e, 50, e.cfg.y)];
      if (pts.some(p => !slabHoleAt(p)))
        add_(
          e,
          'info',
          'Стояк проходит перекрытие — отметьте проходку («Отверстие в плите») с гильзой и противопожарной муфтой.',
          pts[0]
        );
    }
    if (e.type === 'shole') {
      for (const p of query('pipe'))
        if (p.pts.some(q => slabHoleAt(q) === e)) {
          const od = p.d + 2 * insTh(p);
          // a free outline: the room around the pipe itself (twice the distance from its axis to the nearest edge)
          const sz = sholeFree(e)
            ? 2 * Math.min(...p.pts.filter(q => slabHoleAt(q) === e).map(q => distToPoly(q, sholePoly(e))))
            : e.shape === 'round'
              ? e.d
              : Math.min(e.w, e.h);
          if (od > sz - 10)
            add_(
              e,
              'bad',
              sholeFree(e)
                ? `Труба Ø${p.d}${insTh(p) ? ' в изоляции' : ''} проходит вплотную к краю отверстия свободной формы — нужен зазор ≥ 10 мм (по 5 мм с каждой стороны).`
                : `Отверстие ${sholeTag(e)} мало для трубы Ø${p.d}${insTh(p) ? ' в изоляции' : ''} — нужен зазор ≥ 10 мм (гильза на 1–2 размера больше).`,
              sholeCen(e)
            );
        }
      if (e.shape === 'free') sholeFreeIssues(e, add_);
    }
  }
}
/**
 * Issues of an opening of a free shape: an outline that is not set, an outline that crosses itself (it does not cut the
 * slab), an outline that goes beyond the edge of the slab (a slab is cut only by an opening that lies inside it), an
 * opening that overlaps another one.
 * @param {object} e opening with `shape: 'free'`
 * @param {function(object,string,string,{x:number,y:number}=):void} add_ add(element, level, text, point)
 */
function sholeFreeIssues(e, add_) {
  if (!sholeFree(e)) {
    add_(e, 'warn', 'Отверстие свободной формы без контура — нарисуйте его заново.');
    return;
  }
  const q = sholePoly(e),
    c = sholeCen(e);
  if (sholeBad(e)) {
    add_(
      e,
      'warn',
      'Контур отверстия пересекает сам себя — плита им не вырезается, площадь не вычитается. Поправьте вершины.',
      c
    );
    return;
  }
  const slabs = query('slab', x => x.pts && x.pts.length > 2);
  if (slabs.length && !slabs.some(sl => q.every(p => inPoly(p, sl.pts)))) {
    const part = slabs.some(sl => q.some(p => inPoly(p, sl.pts)));
    add_(
      e,
      'warn',
      part
        ? 'Отверстие выходит за контур плиты — плита им не вырезается. Уведите вершины внутрь плиты (край плиты правится её контуром).'
        : 'Отверстие лежит вне плит этажа — оно ничего не вырезает.',
      q.find(p => !slabs.some(sl => inPoly(p, sl.pts))) || c
    );
  }
  for (const o of query('shole', x => x !== e && (x.shape !== 'free' || x.id < e.id))) {
    const oq = sholePoly(o);
    if (oq.length < 3) continue;
    if (q.some(p => inPoly(p, oq)) || oq.some(p => inPoly(p, q))) {
      add_(e, 'warn', `Отверстие пересекается с другим отверстием (${sholeTag(o)}) — объедините их в один контур.`, c);
      break;
    }
  }
}

/* ---------- tools ---------- */
defineTools({
  shole: {
    command: { t: 'ОТВЕРСТИЕ В ПЛИТЕ', m: mkSHole, a: ['shole', 'проходка', 'отверстие', 'гильза'] },
    title: 'Отверстие в плите (проходка) · ПРОХОДКА',
    icon: '<path d="M2 12l8-4 8 4-8 4z"/><ellipse cx="10" cy="12" rx="2.6" ry="1.3"/><path d="M10 3v6.5"/>',
    help: 'Отверстие в плите: щёлкните центр (у точки подключения — по её оси); «Свободный контур» — проём любой формы: обведите его точками (дуга — «Д», замкнуть — «З» или Enter), потом правьте ручками вершин и рёбер. Трубы проходят плиту только через отверстия; гильза и противопожарная муфта — в свойствах.'
  }
});
