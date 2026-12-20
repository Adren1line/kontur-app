/**
 * blocks/drafting/prims-xt
 *
 * XT.line, XT.pline, XT.circle, XT.arc — the plain drafting primitives in the registry of element types: plan
 * primitives, snap points, sample points, mapping (move / rotate / mirror), grips, plan drawing, the 3D line model
 * (cache key and model), the rows of the properties panel and the simple field of a circle. The bodies are the former
 * cases of the generic dispatchers (core/entity-geometry.js, view2d/picking.js, view2d/render.js, view3d/build.js,
 * ui/properties.js, blocks/drafting/modify-commands); the generic code reaches them only through XT.
 * Entities: line { a, b }, pline { pts, closed, b (bulges) }, circle { c, r }, arc { c, r, a0, a1 } — see polyline.js, arcs.js.
 */
import { layerOf } from '../../core/document.js';
import { D2R, TAU, ctx } from '../../core/env.js';
import { ang, angIn, dist, fmt, fmtNum, mid, nAng, polar, polyArea, sub, sweepOf } from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { pathPoly, strokePrims } from '../view2d/index.js';
import { edgeGrips } from './dynamic-input.js';
import { arcMid, hasB, plineArea, plineSegs, primLen } from './polyline.js';

/** Row of the properties table. */
const ro = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
/** 3D: the line drawing hangs 2 mm over the floor; the 3D model of every primitive is its prims as line segments. */
function lineModel3(e) {
  const pts = [];
  for (const q of XT[e.type].prims(e)) {
    if (q.t === 's') {
      pts.push(q.a.x, q.a.y, 2, q.b.x, q.b.y, 2);
    } else {
      const s = q.t === 'c' ? TAU : sweepOf(q.a0, q.a1),
        a0 = q.t === 'c' ? 0 : q.a0,
        N = 48;
      for (let i = 0; i < N; i++) {
        const p1 = polar(q.c, a0 + (s * i) / N, q.r),
          p2 = polar(q.c, a0 + (s * (i + 1)) / N, q.r);
        pts.push(p1.x, p1.y, 2, p2.x, p2.y, 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const L = layerOf(e);
  const l = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({
      color: new THREE.Color(L ? L.color : '#ffffff').convertSRGBToLinear(),
      transparent: true,
      opacity: 0.7
    })
  );
  const g = new THREE.Group();
  g.add(l);
  return g;
}
const k3Lines = e => {
  const L = layerOf(e);
  return [e.a, e.b, e.pts, e.b, e.closed, e.c, e.r, e.a0, e.a1, L && L.color];
};
const drawPrims = e => strokePrims(XT[e.type].prims(e));

XT.line = {
  prims: e => [{ t: 's', a: e.a, b: e.b }],
  keys: e => [
    { p: e.a, k: 'end' },
    { p: e.b, k: 'end' },
    { p: mid(e.a, e.b), k: 'mid' }
  ],
  sample: e => [e.a, e.b],
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
  },
  grips: (e, set, mv) => [
    { p: e.a, apply: set((n, p) => (n.a = p)) },
    { p: e.b, apply: set((n, p) => (n.b = p)) },
    { p: mid(e.a, e.b), apply: mv(mid(e.a, e.b)) }
  ],
  draw: drawPrims,
  k3own: true,
  k3: k3Lines,
  build3: lineModel3,
  panel: e => ro('Длина', fmt(dist(e.a, e.b))) + ro('Угол', fmt(nAng(ang(sub(e.b, e.a))) / D2R) + '°')
};

XT.pline = {
  prims: e => {
    if (hasB(e))
      return plineSegs(e).map(q =>
        q.t === 's' ? { t: 's', a: q.a, b: q.b } : { t: 'a', c: q.c, r: q.r, a0: q.a0, a1: q.a1 }
      );
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    if (e.closed && e.pts.length > 2) r.push({ t: 's', a: e.pts[e.pts.length - 1], b: e.pts[0] });
    return r;
  },
  keys: e => {
    const r = [];
    e.pts.forEach(p => r.push({ p, k: 'end' }));
    XT.pline.prims(e).forEach(s => r.push({ p: s.t === 's' ? mid(s.a, s.b) : arcMid(s), k: 'mid' }));
    XT.pline.prims(e).forEach(s => {
      if (s.t === 'a') r.push({ p: s.c, k: 'cen' });
    });
    return r;
  },
  sample: e => {
    if (hasB(e))
      return e.pts.concat(
        XT.pline
          .prims(e)
          .filter(q => q.t === 'a')
          .map(arcMid)
      );
    return e.pts;
  },
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  /** Mirror: the bulges change their sign. */
  mirror: (n, e) => {
    if (e.b) n.b = e.b.map(x => -(x || 0));
  },
  grips: (e, set) =>
    e.pts
      .map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) }))
      .concat(e.pts.length <= 200 ? edgeGrips(e, set) : []),
  /** A polyline keeps arc segments as bulges `e.b`: the vertex editing keeps them in step, an edge is bent from the menu of its grip. */
  arcEdges: () => true,
  draw: e => {
    if (hasB(e)) {
      strokePrims(XT.pline.prims(e));
    } else {
      pathPoly(e.pts, e.closed);
      ctx.lineJoin = 'miter';
      ctx.stroke();
    }
  },
  k3own: true,
  k3: k3Lines,
  build3: lineModel3,
  panel: e => {
    const L = XT.pline.prims(e).reduce((a, q) => a + primLen(q), 0);
    let h = ro('Вершин', e.pts.length) + ro('Длина', fmt(L));
    if (hasB(e)) h += ro('Дуговых сегментов', e.b.filter(x => Math.abs(x || 0) > 1e-9).length);
    if (e.closed) h += ro('Площадь', fmtNum(Math.abs(hasB(e) ? plineArea(e) : polyArea(e.pts)) / 1e6, 2) + ' м²');
    return h;
  }
};

XT.circle = {
  prims: e => [{ t: 'c', c: e.c, r: e.r }],
  keys: e => {
    const r = [{ p: e.c, k: 'cen' }];
    for (let i = 0; i < 4; i++) r.push({ p: polar(e.c, (i * Math.PI) / 2, e.r), k: 'quad' });
    return r;
  },
  sample: e => Array.from({ length: 48 }, (_, i) => polar(e.c, (i / 48) * TAU, e.r)),
  map: (n, e, f) => {
    n.c = f(e.c);
  },
  grips: (e, set, mv) =>
    [{ p: e.c, apply: mv(e.c) }].concat(
      [0, 1, 2, 3].map(i => ({
        p: polar(e.c, (i * Math.PI) / 2, e.r),
        apply: set((n, p) => (n.r = Math.max(1e-6, dist(p, n.c))))
      }))
    ),
  draw: drawPrims,
  k3own: true,
  k3: k3Lines,
  build3: lineModel3,
  fields: () => [{ l: 'Радиус', k: 'r', num: true }],
  panel: e => ro('Площадь', fmtNum((Math.PI * e.r * e.r) / 1e6, 3) + ' м²')
};

XT.arc = {
  prims: e => [{ t: 'a', c: e.c, r: e.r, a0: e.a0, a1: e.a1 }],
  keys: e => {
    const r = [
      { p: polar(e.c, e.a0, e.r), k: 'end' },
      { p: polar(e.c, e.a1, e.r), k: 'end' },
      { p: polar(e.c, e.a0 + sweepOf(e.a0, e.a1) / 2, e.r), k: 'mid' },
      { p: e.c, k: 'cen' }
    ];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      if (angIn(a, e.a0, e.a1)) r.push({ p: polar(e.c, a, e.r), k: 'quad' });
    }
    return r;
  },
  sample: e => {
    const s = sweepOf(e.a0, e.a1);
    return Array.from({ length: 33 }, (_, i) => polar(e.c, e.a0 + (s * i) / 32, e.r));
  },
  map: (n, e, f, dA) => {
    n.c = f(e.c);
    n.a0 = e.a0 + dA;
    n.a1 = e.a1 + dA;
  },
  /** Mirror: the ends swap places (the arc keeps running counter-clockwise). */
  mirror: (n, e, f) => {
    const c = f(e.c),
      p0 = f(polar(e.c, e.a0, e.r)),
      p1 = f(polar(e.c, e.a1, e.r));
    n.c = c;
    n.a0 = ang(sub(p1, c));
    n.a1 = ang(sub(p0, c));
  },
  grips: (e, set, mv) => [
    { p: e.c, apply: mv(e.c) },
    { p: polar(e.c, e.a0, e.r), apply: set((n, p) => (n.a0 = ang(sub(p, n.c)))) },
    { p: polar(e.c, e.a1, e.r), apply: set((n, p) => (n.a1 = ang(sub(p, n.c)))) },
    {
      p: polar(e.c, e.a0 + sweepOf(e.a0, e.a1) / 2, e.r),
      apply: set((n, p) => (n.r = Math.max(1e-6, dist(p, n.c))))
    }
  ],
  draw: drawPrims,
  k3own: true,
  k3: k3Lines,
  build3: lineModel3,
  panel: e => ro('Радиус', fmt(e.r)) + ro('Угол', fmt(sweepOf(e.a0, e.a1) / D2R) + '°')
};
