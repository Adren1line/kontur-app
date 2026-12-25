/**
 * blocks/building/slabs/plan-cutters.js
 *
 * Что прорезает пол и потолок: внутрипольные конвекторы, напольные лючки и розетки, колонны, вентшахты,
 * отверстия в плите. Каждый тип сам сообщает свой контур (XT[тип].cut(e, 'floor' | 'ceil') или CUTK['dev:вид']
 * для устройств); здесь — сбор контуров и вычитание их из многоугольников (триангуляция пола, раскладка покрытия)
 * и маска для 2D (заливка помещения не закрывает колонну или решётку конвектора).
 */
import { S } from '../../../core/document.js';
import { ctx } from '../../../core/env.js';
import { segPt, segSeg } from '../../../core/geom.js';
import { XT } from '../../../core/xt.js';
import { w2s } from '../../view2d/index.js';

/** Cut outlines by type and kind: CUTK['dev:flbox'] = (e, where) => [{x, y}] | null. */
export const CUTK = {};
const cutArea = q => {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const p = q[i],
      r = q[(i + 1) % q.length];
    a += p[0] * r[1] - r[0] * p[1];
  }
  return a / 2;
};
/** Convex hull (CCW) of [x, y] points. */
export function cutHull(P_) {
  const p = P_.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [],
    up = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/**
 * The property «Чистовой пол под элементом» of an element: null when its type has none (no hook `floorFin`).
 * @param {object} e element
 * @returns {{on:boolean, def:boolean}|null} `on` — the top finishing layer goes under the element
 */
export function floorFinOf(e) {
  const X = XT[e.type];
  if (!X || !X.floorFin) return null;
  let d = null;
  try {
    d = X.floorFin(e);
  } catch (err) {
    return null;
  }
  if (!d) return null;
  return { def: !!d.def, on: typeof e.finUnder === 'boolean' ? e.finUnder : !!d.def };
}
/**
 * Outlines that cut the floor (where 'floor') or the ceiling ('ceil') of the current level:
 * [{ e, poly: [{x,y}], q: [[x,y]] convex CCW, box: [x0,y0,x1,y1] }].
 */
function planCutters(where, lv) {
  const out = [];
  for (const e of S.ents) {
    // the specification walks all levels at once: a zone is cut only by what stands on its own level
    if (lv !== undefined && e.__lv !== undefined && e.__lv !== lv) continue;
    let poly = null;
    try {
      const X = XT[e.type];
      const K = e.kind != null ? CUTK[e.type + ':' + e.kind] : null;
      // a body that stands on the floor: the screed and the layers under the finish go under it; its footprint cuts the finish only
      const F = X && X.floorFinFoot && (where === 'floor' || where === 'cover') ? floorFinOf(e) : null;
      let wh = where;
      if (F) {
        if (where === 'floor' || F.on) continue;
        wh = 'floor';
      }
      if (K) poly = K(e, wh);
      else if (X && X.cut) poly = X.cut(e, wh);
    } catch (err) {
      poly = null;
    }
    if (!poly || !poly.length) continue;
    // a hook may give several outlines (a wall with doors: the pieces between the openings)
    for (const pl of Array.isArray(poly[0]) ? poly : [poly]) {
      if (pl.length < 3) continue;
      const q = cutHull(pl.map(p => [p.x, p.y]));
      if (q.length < 3 || Math.abs(cutArea(q)) < 1) continue;
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const [x, y] of q) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
      out.push({ e, poly: pl, q, box: [x0, y0, x1, y1] });
    }
  }
  return out;
}
/** Part of the polygon on the left of a→b (keep) or on the right. */
function cutHalf(poly, a, b, left) {
  const out = [];
  const side = p => {
    const v = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    return left ? v : -v;
  };
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    const sp = side(p),
      sq = side(q);
    if (sp >= 0) out.push(p);
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
/** Polygon [[x,y]] minus a convex CCW polygon → list of polygons. */
function subtractConvex(poly, cut) {
  const res = [];
  let rem = poly;
  for (let i = 0; i < cut.length && rem.length >= 3; i++) {
    const a = cut[i],
      b = cut[(i + 1) % cut.length];
    const outside = cutHalf(rem, a, b, false);
    if (outside.length >= 3 && Math.abs(cutArea(outside)) > 0.5) res.push(outside);
    rem = cutHalf(rem, a, b, true);
  }
  return res;
}
const cutBoxOf = poly => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of poly) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
};
const boxOverlap = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
/** Polygons [[x,y]] with all cutters removed (cutters from planCutters). */
export function cutPolys(polys, cutters) {
  let cur = polys;
  for (const c of cutters) {
    const nxt = [];
    for (const p of cur) {
      if (!boxOverlap(cutBoxOf(p), c.box)) nxt.push(p);
      else nxt.push(...subtractConvex(p, c.q));
    }
    cur = nxt;
  }
  return cur;
}
/** Cutters that boxOverlap the zone polygon ({x,y} points). */
export function cuttersIn(pts, where, lv) {
  const b = cutBoxOf(pts.map(p => [p.x, p.y]));
  return planCutters(where, lv).filter(c => boxOverlap(b, c.box));
}
/** What cuts a floor covering: everything that cuts the floor, and what stands on the floor with no finish under
 * it (where 'cover': a bath, a column, a box, an island of walls whose property «Чистовой пол под элементом» is off). */
export function coverCuttersIn(pts, lv) {
  return [...cuttersIn(pts, 'floor', lv), ...cuttersIn(pts, 'cover', lv)];
}
/** 2D: limits the following drawing to the zone minus the cutters (even–odd clip); call inside ctx.save(). */
export function clipZone(pts, cutters) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const s = w2s(p);
    i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
  });
  ctx.closePath();
  for (const c of cutters) {
    c.q.forEach(([x, y], i) => {
      const s = w2s({ x, y });
      i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  }
  ctx.clip('evenodd');
}

/* ---------- outline of a region given by a point test (raster trace, then snapped to the source lines) ---------- */
function cutSimplify(pts, tol) {
  const n = pts.length;
  if (n < 4) return pts;
  const d2 = (p, a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  };
  let far = 0;
  for (let i = 1; i < n; i++)
    if (Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y) > Math.hypot(pts[far].x - pts[0].x, pts[far].y - pts[0].y))
      far = i;
  const rec = arr => {
    if (arr.length < 3) return arr;
    let md = 0,
      mi = -1;
    for (let i = 1; i < arr.length - 1; i++) {
      const d = d2(arr[i], arr[0], arr[arr.length - 1]);
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    if (md > tol) return [...rec(arr.slice(0, mi + 1)).slice(0, -1), ...rec(arr.slice(mi))];
    return [arr[0], arr[arr.length - 1]];
  };
  const A = rec(pts.slice(0, far + 1)),
    B = rec([...pts.slice(far), pts[0]]);
  return [...A.slice(0, -1), ...B.slice(0, -1)];
}
/**
 * Outer outline of the region where inside(x, y) is true, traced on a grid of st mm inside box [x0, y0, x1, y1];
 * each edge is snapped onto the nearest parallel source line ([[{x,y},{x,y}]]) and corners rebuilt.
 * Returns the largest loop as [{x, y}] (CCW) or null.
 */
export function rasterOutline(inside, box, st, lines) {
  const [bx0, by0, bx1, by1] = box;
  const nx = Math.ceil((bx1 - bx0) / st) + 3,
    ny = Math.ceil((by1 - by0) / st) + 3;
  if (nx * ny > 6e6) return null;
  const ox = bx0 - st,
    oy = by0 - st;
  const F = new Uint8Array(nx * ny);
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) if (inside(ox + (i + 0.5) * st, oy + (j + 0.5) * st)) F[j * nx + i] = 1;
  const E = new Map();
  const key = (i, j) => i * 100003 + j;
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      if (!F[j * nx + i]) continue;
      if (!F[j * nx + i - nx]) E.set(key(i, j), [i + 1, j]);
      if (!F[j * nx + i + 1]) E.set(key(i + 1, j), [i + 1, j + 1]);
      if (!F[j * nx + i + nx]) E.set(key(i + 1, j + 1), [i, j + 1]);
      if (!F[j * nx + i - 1]) E.set(key(i, j + 1), [i, j]);
    }
  let best = null,
    bestA = 0;
  const used = new Set();
  for (const k0 of E.keys()) {
    if (used.has(k0)) continue;
    const loop = [];
    let k = k0,
      g = 0;
    while (!used.has(k) && g++ < 2e6) {
      used.add(k);
      const i = Math.floor(k / 100003),
        j = k - i * 100003;
      loop.push({ x: ox + i * st, y: oy + j * st });
      const n_ = E.get(k);
      if (!n_) break;
      k = key(n_[0], n_[1]);
    }
    let a = 0;
    for (let q = 0; q < loop.length; q++) {
      const p = loop[q],
        r = loop[(q + 1) % loop.length];
      a += p.x * r.y - r.x * p.y;
    }
    if (Math.abs(a) > bestA) {
      bestA = Math.abs(a);
      best = a < 0 ? loop.reverse() : loop;
    }
  }
  if (!best || best.length < 4) return null;
  const poly = cutSimplify(best, st * 0.9);
  if (poly.length < 3) return null;
  // snap edges onto the source lines
  const fit = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const ux = b.x - a.x,
      uy = b.y - a.y,
      ul = Math.hypot(ux, uy) || 1;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let bestL = null,
      bd = st * 1.6;
    for (const [p0, p1] of lines) {
      const fx = p1.x - p0.x,
        fy = p1.y - p0.y,
        fl = Math.hypot(fx, fy) || 1;
      if (Math.abs((ux * fy - uy * fx) / (ul * fl)) > 0.05) continue;
      const d = Math.abs((fx * (m.y - p0.y) - fy * (m.x - p0.x)) / fl);
      if (d < bd) {
        bd = d;
        bestL = { p: p0, u: { x: fx / fl, y: fy / fl } };
      }
    }
    return bestL || { p: a, u: { x: ux / ul, y: uy / ul } };
  });
  const out = [];
  for (let i = 0; i < fit.length; i++) {
    const A = fit[(i + fit.length - 1) % fit.length],
      B = fit[i];
    const den = A.u.x * B.u.y - A.u.y * B.u.x;
    let q = poly[i];
    if (Math.abs(den) > 1e-9) {
      const t = ((B.p.x - A.p.x) * B.u.y - (B.p.y - A.p.y) * B.u.x) / den;
      const c = { x: A.p.x + A.u.x * t, y: A.p.y + A.u.y * t };
      if (Math.hypot(c.x - q.x, c.y - q.y) < st * 4) q = c;
    }
    out.push(q);
  }
  return out.filter((q, i) => Math.hypot(q.x - out[(i + 1) % out.length].x, q.y - out[(i + 1) % out.length].y) > 1);
}
/** True when an edge of the outline a crosses an edge of the outline b (a wall that runs through a zone from side to side has no vertex inside it). */
function crossesEdge(a, b) {
  for (let i = 0; i < a.length; i++)
    for (let k = 0; k < b.length; k++)
      if (segSeg(a[i], a[(i + 1) % a.length], b[k], b[(k + 1) % b.length])) return true;
  return false;
}
/** True when a vertex of the outline b lies within 6 mm of an edge of the outline a. */
function nearEdge(a, b) {
  for (const v of b)
    for (let i = 0; i < a.length; i++) {
      const p = segPt(a[i], a[(i + 1) % a.length], v);
      if (Math.hypot(p.x - v.x, p.y - v.y) < 6) return true;
    }
  return false;
}
const segsOf = q => q.map((p, i) => [p, q[(i + 1) % q.length]]);
/**
 * A zone outline with the cutters that cross its edge taken out (columns at walls, shafts in corners):
 * { pts, holes } — holes are the cutters lying fully inside. Cached by the caller. `only(cutter)` limits the cutters taken out (the walls only).
 */
export function zoneMinusCutters(pts, where, lv, only) {
  const cuts = cuttersIn(pts, where, lv).filter(c => !only || only(c));
  if (!cuts.length) return { pts, holes: [] };
  const inP = (x, y, q) => {
    let c = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const a = q[i],
        b = q[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const holes = [],
    edge = [];
  for (const c of cuts) {
    const ins = c.poly.map(p => inP(p.x, p.y, pts));
    // a cutter that reaches the edge of the zone (a partition from wall to wall, drawn in by 1.5 mm) cuts the outline, it is not a hole
    if (ins.every(Boolean) && !nearEdge(pts, c.poly)) holes.push(c.q.map(([x, y]) => ({ x, y })));
    else if (ins.every(Boolean)) edge.push(c);
    else if (ins.some(Boolean) || pts.some(p => inP(p.x, p.y, c.poly)) || crossesEdge(pts, c.poly)) edge.push(c);
  }
  if (!edge.length) return { pts, holes };
  const box = cutBoxOf(pts.map(p => [p.x, p.y]));
  const qs = edge.map(c => c.poly);
  const o = rasterOutline((x, y) => inP(x, y, pts) && !qs.some(q => inP(x, y, q)), box, 10, [
    ...segsOf(pts),
    ...qs.flatMap(segsOf)
  ]);
  return { pts: o && o.length > 2 ? o : pts, holes };
}
