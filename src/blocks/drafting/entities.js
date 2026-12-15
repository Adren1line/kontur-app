/**
 * blocks/drafting/entities
 *
 * Drafting entity types: ellipse, spline, xline/ray, point, hatch, aligned/radial dimensions.
 */
import { S, view, visible } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { D2R, DS, TAU, ctx } from '../../core/env.js';
import {
  P,
  add,
  ang,
  angIn,
  clamp,
  cross,
  dist,
  dot,
  fmt,
  inPoly,
  len,
  mid,
  mul,
  nAng,
  nrm,
  polar,
  polyArea,
  rotP,
  segPt,
  sub,
  sweepOf
} from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { xGroups } from '../uikit/index.js';
import { H, W, drawTextW, hexA, pathPoly, s2w, seg, strokePrims, w2s } from '../view2d/index.js';
import { hasB, plineSegs } from './polyline.js';

/* ---------------- geometry helpers ---------------- */
const BIGL = 1e7;
export function ellPts(e, n = 96) {
  const ax = e.ax,
    L = len(ax) || 1,
    u = mul(ax, 1 / L),
    v = P(-u.y, u.x),
    b = L * e.ratio;
  const a0 = e.a0 ?? 0,
    a1 = e.a1 ?? TAU,
    sw = e.a1 == null ? TAU : sweepOf(a0, a1);
  const k = Math.max(8, Math.round((n * sw) / TAU));
  const r = [];
  for (let i = 0; i <= k; i++) {
    const t = a0 + (sw * i) / k;
    r.push(add(e.c, add(mul(u, L * Math.cos(t)), mul(v, b * Math.sin(t)))));
  }
  return r;
}
export function catmull(pts, closed, k = 16) {
  const n = pts.length;
  if (n < 2) return pts.slice();
  if (n === 2 && !closed) return pts.slice();
  const out = [];
  const g = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p0 = g(i - 1),
      p1 = g(i),
      p2 = g(i + 1),
      p3 = g(i + 2);
    const t0 = 0,
      t1 = t0 + Math.pow(Math.max(1e-6, dist(p0, p1)), 0.5),
      t2 = t1 + Math.pow(Math.max(1e-6, dist(p1, p2)), 0.5),
      t3 = t2 + Math.pow(Math.max(1e-6, dist(p2, p3)), 0.5);
    for (let s = 0; s < k; s++) {
      const t = t1 + ((t2 - t1) * s) / k;
      const L = (a, b, ta, tb) => add(mul(a, (tb - t) / (tb - ta)), mul(b, (t - ta) / (tb - ta)));
      const A1 = L(p0, p1, t0, t1),
        A2 = L(p1, p2, t1, t2),
        A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2),
        B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  out.push(closed ? pts[0] : pts[n - 1]);
  return out;
}
const polySegs = (pts, closed) => {
  const r = [];
  for (let i = 0; i < pts.length - 1; i++) r.push({ t: 's', a: pts[i], b: pts[i + 1] });
  if (closed && pts.length > 2) r.push({ t: 's', a: pts[pts.length - 1], b: pts[0] });
  return r;
};
const minSegDist = (segs, p) => {
  let m = Infinity;
  for (const q of segs) m = Math.min(m, dist(segPt(q.a, q.b, p), p));
  return m;
};
// length along a path of primitives, point at a distance
export function pathOf(e) {
  if (e.type === 'line') return [e.a, e.b];
  if (e.type === 'circle') return Array.from({ length: 129 }, (_, i) => polar(e.c, (i / 128) * TAU, e.r));
  if (e.type === 'arc') {
    const s = sweepOf(e.a0, e.a1);
    return Array.from({ length: 65 }, (_, i) => polar(e.c, e.a0 + (s * i) / 64, e.r));
  }
  if (e.type === 'pline') {
    const r = [];
    for (const sg of plineSegs(e)) {
      if (sg.t === 's') {
        if (!r.length) r.push(sg.a);
        r.push(sg.b);
      } else {
        const th = 4 * Math.atan(sg.bu);
        for (let i = r.length ? 1 : 0; i <= 24; i++) r.push(rotP(sg.p1, sg.c, (th * i) / 24));
      }
    }
    return r;
  }
  if (e.type === 'spline') return catmull(e.pts, e.closed);
  if (e.type === 'ellipse') return ellPts(e, 160);
  if (e.type === 'slab') return e.pts.concat([e.pts[0]]);
  return null;
}
export function pathAt(pts, s) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = dist(pts[i - 1], pts[i]);
    if (acc + L >= s - 1e-9) {
      const t = L > 0 ? (s - acc) / L : 0;
      return add(pts[i - 1], mul(sub(pts[i], pts[i - 1]), t));
    }
    acc += L;
  }
  return pts[pts.length - 1];
}
export const pathLen = pts => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  return L;
};
export const annoK = () => (S.x && S.x.ascale) || 50;

/* ---------------- new entity types ---------------- */
XT.ellipse = {
  layer: null,
  prims: e => polySegs(ellPts(e), false),
  dist: (e, p) => minSegDist(polySegs(ellPts(e, 72), false), p),
  keys: e => {
    const L = len(e.ax),
      u = mul(e.ax, 1 / (L || 1)),
      v = P(-u.y, u.x);
    return [
      { p: e.c, k: 'cen' },
      { p: add(e.c, e.ax), k: 'quad' },
      { p: sub(e.c, e.ax), k: 'quad' },
      { p: add(e.c, mul(v, L * e.ratio)), k: 'quad' },
      { p: sub(e.c, mul(v, L * e.ratio)), k: 'quad' }
    ];
  },
  sample: e => ellPts(e, 32),
  map: (n, e, f) => {
    n.c = f(e.c);
    n.ax = sub(f(add(e.c, e.ax)), n.c);
    const v = P(-e.ax.y, e.ax.x);
    const vb = sub(f(add(e.c, v)), n.c);
    if (cross(n.ax, vb) < 0 && e.a1 != null) {
      n.a0 = -e.a1;
      n.a1 = -e.a0;
    }
  },
  grips: (e, set, mv) => {
    const L = len(e.ax),
      u = mul(e.ax, 1 / (L || 1)),
      v = P(-u.y, u.x);
    return [
      { p: e.c, apply: mv(e.c) },
      {
        p: add(e.c, e.ax),
        apply: set((n, p) => {
          n.ax = sub(p, n.c);
        })
      },
      {
        p: add(e.c, mul(v, L * e.ratio)),
        apply: set((n, p) => {
          n.ratio = clamp(dist(p, n.c) / (len(n.ax) || 1), 0.01, 100);
        })
      }
    ];
  },
  draw(e, color, o, ghost, col) {
    pathPoly(ellPts(e), e.a1 == null);
    ctx.stroke();
  },
  k3: () => null,
  group: () => 'Эллипс',
  panel: e =>
    xGroups(e, [
      [
        'Эллипс',
        '',
        [
          ['Большая полуось', fmt(len(e.ax)), 'r'],
          ['Отношение осей', 'ratio', 'n'],
          ['Площадь', `${fmt((Math.PI * len(e.ax) * len(e.ax) * e.ratio) / 1e6)} м²`, 'r']
        ]
      ]
    ]),
  spec() {}
};
XT.spline = {
  layer: null,
  prims: e => polySegs(catmull(e.pts, e.closed), false),
  dist: (e, p) => minSegDist(polySegs(catmull(e.pts, e.closed, 8), false), p),
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => catmull(e.pts, e.closed, 4),
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e) {
    pathPoly(catmull(e.pts, e.closed), false);
    ctx.stroke();
    if (S.sel.has(e.id)) {
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 0.8;
      pathPoly(e.pts, !!e.closed);
      ctx.stroke();
      ctx.restore();
    }
  },
  k3: () => null,
  group: () => 'Сплайн',
  panel: e =>
    xGroups(e, [
      [
        'Сплайн',
        '',
        [
          ['Замкнут', 'closed', 'b'],
          ['Определяющих точек', String(e.pts.length), 'r'],
          ['Длина', fmt(pathLen(catmull(e.pts, e.closed))), 'r']
        ]
      ]
    ]),
  spec() {}
};
XT.xline = {
  layer: null,
  prims: e => [{ t: 's', a: e.ray ? e.p : sub(e.p, mul(e.d, BIGL)), b: add(e.p, mul(e.d, BIGL)) }],
  dist: (e, p) => {
    const a = e.ray ? e.p : sub(e.p, mul(e.d, BIGL));
    return dist(segPt(a, add(e.p, mul(e.d, BIGL)), p), p);
  },
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => [e.p],
  map: (n, e, f) => {
    n.p = f(e.p);
    n.d = nrm(sub(f(add(e.p, e.d)), n.p));
  },
  grips: (e, set, mv) => {
    const g = add(e.p, mul(e.d, 40 / view.k));
    return [
      { p: e.p, apply: mv(e.p) },
      {
        p: g,
        apply: set((n, p) => {
          const d = sub(p, n.p);
          if (len(d) > 1e-6) n.d = nrm(d);
        })
      }
    ];
  },
  draw(e) {
    const c = s2w(W / 2, H / 2),
      R = dist(c, e.p) + Math.hypot(W, H) / view.k;
    const a = e.ray ? e.p : sub(e.p, mul(e.d, R)),
      b = add(e.p, mul(e.d, R));
    seg(a, b);
  },
  k3: () => null,
  group: e => (e.ray ? 'Луч' : 'Прямая'),
  panel: e =>
    xGroups(e, [
      [
        e.ray ? 'Луч' : 'Прямая',
        '',
        [
          ['Угол', `${fmt(nAng(ang(e.d)) / D2R)}°`, 'r'],
          ['Луч (в одну сторону)', 'ray', 'b']
        ]
      ]
    ]),
  spec() {}
};
XT.point = {
  layer: null,
  prims: () => [],
  dist: (e, p) => dist(e.p, p),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => [e.p],
  map: (n, e, f) => {
    n.p = f(e.p);
  },
  grips: (e, set, mv) => [{ p: e.p, apply: mv(e.p) }],
  draw(e) {
    const s = w2s(e.p);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.5, 0, TAU);
    ctx.moveTo(s.x - 6, s.y);
    ctx.lineTo(s.x + 6, s.y);
    ctx.moveTo(s.x, s.y - 6);
    ctx.lineTo(s.x, s.y + 6);
    ctx.stroke();
  },
  k3: () => null,
  group: () => 'Точка',
  panel: e =>
    xGroups(e, [
      [
        'Точка',
        '',
        [
          ['X', fmt(e.p.x), 'r'],
          ['Y', fmt(e.p.y), 'r']
        ]
      ]
    ]),
  spec() {}
};
export const HPAT = {
  ANSI31: 'Наклонные 45° (ANSI31, металл / общая)',
  ANSI37: 'Сетка 45° (ANSI37, неметалл)',
  SOLID: 'Сплошная заливка',
  DOTS: 'Точки (бетон, засыпка)',
  BRICK: 'Кладка (кирпич)',
  LINE: 'Параллельные линии'
};
function hatchLines(pts, angDeg, step) {
  const a = angDeg * D2R,
    u = P(Math.cos(a), Math.sin(a)),
    nn = P(-u.y, u.x);
  let lo = Infinity,
    hi = -Infinity,
    lu = Infinity,
    hu = -Infinity;
  for (const p of pts) {
    const s = dot(p, nn),
      t = dot(p, u);
    lo = Math.min(lo, s);
    hi = Math.max(hi, s);
    lu = Math.min(lu, t);
    hu = Math.max(hu, t);
  }
  const out = [];
  const n = Math.ceil((hi - lo) / step);
  if (n > 4000) return out;
  for (let i = Math.floor(lo / step); i * step <= hi; i++) {
    const s = i * step;
    out.push([add(mul(nn, s), mul(u, lu - 10)), add(mul(nn, s), mul(u, hu + 10))]);
  }
  return out;
}
function boundaryOf(e) {
  if (!e) return null;
  if (e.type === 'circle' || e.type === 'ellipse' || e.type === 'spline') {
    const p = pathOf(e);
    return p ? p.slice(0, -1) : null;
  }
  if (e.type === 'pline' && e.closed) return hasB(e) ? pathOf(e) : e.pts;
  if (e.pts && (e.closed || e.type === 'slab')) return e.pts;
  return null;
}
// associative: follows its boundary object while it exists
const hPts = e => {
  if (e.src != null) {
    const b = byId(e.src);
    const q = b && visible(b) ? boundaryOf(b) : null;
    if (q && q.length > 2) return q;
  }
  return e.pts;
};
XT.hatch = {
  layer: 'Штриховка',
  prims: e => closedSegs(hPts(e)),
  dist: (e, p) => (inPoly(p, hPts(e)) ? 5.5 / view.k : null),
  keys: () => [],
  sample: e => hPts(e),
  map: (n, e, f) => {
    n.pts = hPts(e).map(f);
    delete n.src;
  },
  grips: (e, set) =>
    e.src == null && e.pts.length <= 40 ? e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })) : [],
  draw(e0, color, o, ghost, col) {
    const e = { ...e0, pts: hPts(e0) };
    const sc = +e.sc || 1,
      step = Math.max(1, 3.175 * annoK() * sc);
    ctx.save();
    pathPoly(e.pts);
    if (!ghost) ctx.clip();
    if (e.pat === 'SOLID') {
      ctx.fillStyle = ghost
        ? 'rgba(225,232,242,.1)'
        : hexA(typeof col === 'string' && col[0] === '#' ? col : '#9aa3ad', o.sel ? 0.5 : 0.42);
      ctx.fill();
    } else {
      ctx.lineWidth = 0.8;
      const L = [];
      const A = +e.ang || 0;
      if (e.pat === 'ANSI37') {
        L.push(...hatchLines(e.pts, 45 + A, step), ...hatchLines(e.pts, -45 + A, step));
      } else if (e.pat === 'LINE') L.push(...hatchLines(e.pts, A, step));
      else if (e.pat === 'BRICK') {
        const hgt = step * 1.4,
          wid = hgt * 2.6;
        L.push(...hatchLines(e.pts, A, hgt));
        const u = P(Math.cos(A * D2R), Math.sin(A * D2R)),
          nn = P(-u.y, u.x);
        let lo = Infinity,
          hi = -Infinity,
          lu = Infinity,
          hu = -Infinity;
        for (const p of e.pts) {
          lo = Math.min(lo, dot(p, nn));
          hi = Math.max(hi, dot(p, nn));
          lu = Math.min(lu, dot(p, u));
          hu = Math.max(hu, dot(p, u));
        }
        let rows = 0;
        for (let i = Math.floor(lo / hgt); i * hgt <= hi && rows < 800; i++, rows++)
          for (let t = Math.floor(lu / wid) * wid + (i % 2 ? wid / 2 : 0), nc = 0; t <= hu && nc < 800; t += wid, nc++)
            L.push([add(mul(nn, i * hgt), mul(u, t)), add(mul(nn, (i + 1) * hgt), mul(u, t))]);
      } else if (e.pat === 'DOTS') {
        const s = w2s(e.pts[0]);
        ctx.fillStyle = col;
        let k = 0;
        const xs = e.pts.map(p => p.x),
          ys = e.pts.map(p => p.y);
        const st = step * 1.2;
        if ((((Math.max(...xs) - Math.min(...xs)) / st) * (Math.max(...ys) - Math.min(...ys))) / st < 60000)
          for (let x = Math.floor(Math.min(...xs) / st) * st; x <= Math.max(...xs); x += st)
            for (let y = Math.floor(Math.min(...ys) / st) * st; y <= Math.max(...ys); y += st) {
              const q = w2s(P(x + (((k++ * 37) % 7) / 7) * st * 0.5, y + (((k * 53) % 5) / 5) * st * 0.5));
              ctx.fillRect(q.x - 0.8, q.y - 0.8, 1.6, 1.6);
            }
      } else L.push(...hatchLines(e.pts, 45 + A, step));
      if (L.length && step * view.k >= 1.6) strokePrims(L.map(([a, b]) => ({ t: 's', a, b })));
    }
    ctx.restore();
    if (o.sel || o.hover || ghost) {
      pathPoly(e.pts);
      ctx.stroke();
    }
  },
  k3: () => null,
  group: e => 'Штриховка ' + (e.pat || ''),
  panel: e =>
    xGroups(e, [
      [
        'Штриховка',
        '',
        [
          ['Образец', 'pat', 's', Object.entries(HPAT)],
          ['Угол, °', 'ang', 'n'],
          ['Масштаб', 'sc', 'n'],
          ['Площадь', `${fmt(Math.abs(polyArea(hPts(e))) / 1e6)} м²`, 'r'],
          ['Ассоциативная', e.src != null && byId(e.src) ? 'да — следует за контуром' : 'нет', 'r']
        ]
      ]
    ]),
  spec() {}
};
// angular and radial dimensions
XT.adim = {
  layer: 'Размеры',
  anno: true,
  /** Geometry of the angular dimension: radius, end angles, sweep, value, the point of the caption (hook geo of the contract). */
  geo: e => {
    const r = dist(e.c, e.loc),
      a0 = ang(sub(e.a, e.c)),
      a1 = ang(sub(e.b, e.c));
    const sw = sweepOf(a0, a1);
    return { r, a0, a1, sw, val: sw / D2R, tp: polar(e.c, a0 + sw / 2, r + DS.tgap * 1.8) };
  },
  prims: e => {
    const g = XT.adim.geo(e);
    const pts = Array.from({ length: 33 }, (_, i) => polar(e.c, g.a0 + (g.sw * i) / 32, g.r));
    return polySegs(pts, false);
  },
  dist: (e, p) => {
    const g = XT.adim.geo(e);
    return Math.min(
      Math.abs(dist(p, e.c) - g.r) + (angIn(ang(sub(p, e.c)), g.a0, g.a1) ? 0 : 1e9),
      dist(p, g.tp) < DS.th * 2 ? 0 : 1e9
    );
  },
  keys: e => [{ p: e.c, k: 'cen' }],
  sample: e => {
    const g = XT.adim.geo(e);
    return [polar(e.c, g.a0, g.r), polar(e.c, g.a1, g.r), g.tp];
  },
  map: (n, e, f) => {
    n.c = f(e.c);
    n.a = f(e.a);
    n.b = f(e.b);
    n.loc = f(e.loc);
  },
  grips: (e, set, mv) => [
    { p: e.loc, apply: set((n, p) => (n.loc = p)) },
    { p: e.c, apply: mv(e.c) }
  ],
  /** Mirror: the ends swap places (the angle keeps running counter-clockwise). */
  mirror: n => {
    const t = n.a;
    n.a = n.b;
    n.b = t;
  },
  draw(e, color, o, ghost, col) {
    const g = XT.adim.geo(e);
    ctx.lineWidth = 0.9;
    const ext = (a, ra) => {
      const d0 = dist(e.c, ra);
      const u = P(Math.cos(a), Math.sin(a));
      if (g.r > d0) seg(add(e.c, mul(u, d0 + DS.gap)), add(e.c, mul(u, g.r + DS.ext)));
    };
    ext(g.a0, e.a);
    ext(g.a1, e.b);
    strokePrims([{ t: 'a', c: e.c, r: g.r, a0: g.a0, a1: g.a1 }]);
    for (const a of [g.a0, g.a1]) {
      const p = polar(e.c, a, g.r),
        t = nrm(add(P(Math.cos(a), Math.sin(a)), P(-Math.sin(a), Math.cos(a))));
      ctx.lineWidth = 1.8;
      seg(sub(p, mul(t, DS.tick)), add(p, mul(t, DS.tick)));
      ctx.lineWidth = 0.9;
    }
    const am = g.a0 + g.sw / 2;
    let rot = am - Math.PI / 2;
    if (Math.cos(rot) < -1e-6) rot += Math.PI;
    drawTextW(g.tp, `${fmt(g.val)}°`, DS.th, rot, col, 'center');
  },
  k3: () => null,
  group: () => 'Угловой размер',
  panel: e => xGroups(e, [['Угловой размер', '', [['Угол', `${fmt(XT.adim.geo(e).val)}°`, 'r']]]]),
  spec() {}
};
XT.rdim = {
  layer: 'Размеры',
  anno: true,
  prims: e => {
    const u = nrm(sub(e.loc, e.c));
    return [{ t: 's', a: e.dia ? sub(e.c, mul(u, e.r)) : e.c, b: e.loc }];
  },
  dist: (e, p) => {
    const u = nrm(sub(e.loc, e.c));
    return dist(segPt(e.dia ? sub(e.c, mul(u, e.r)) : e.c, e.loc, p), p);
  },
  keys: e => [{ p: e.c, k: 'cen' }],
  sample: e => [e.c, e.loc],
  map: (n, e, f) => {
    n.c = f(e.c);
    n.loc = f(e.loc);
    const q = f(add(e.c, P(e.r, 0)));
    n.r = dist(q, n.c);
  },
  grips: (e, set) => [{ p: e.loc, apply: set((n, p) => (n.loc = p)) }],
  draw(e, color, o, ghost, col) {
    const u = nrm(sub(e.loc, e.c));
    const pe = add(e.c, mul(u, e.r));
    ctx.lineWidth = 0.9;
    seg(e.dia ? sub(e.c, mul(u, e.r)) : e.c, e.loc);
    const t = nrm(add(u, P(-u.y, u.x)));
    ctx.lineWidth = 1.8;
    seg(sub(pe, mul(t, DS.tick)), add(pe, mul(t, DS.tick)));
    if (e.dia) {
      const pa = sub(e.c, mul(u, e.r));
      seg(sub(pa, mul(t, DS.tick)), add(pa, mul(t, DS.tick)));
    }
    let rot = ang(u);
    if (Math.cos(rot) < -1e-6) rot += Math.PI;
    const tx = (e.dia ? 'Ø' : 'R') + fmt(e.dia ? e.r * 2 : e.r);
    const n = P(-Math.sin(rot), Math.cos(rot));
    drawTextW(add(mid(pe, e.loc), mul(n, DS.tgap)), tx, DS.th, rot, col, 'center');
  },
  k3: () => null,
  group: e => (e.dia ? 'Диаметр' : 'Радиус'),
  panel: e =>
    xGroups(e, [
      [
        e.dia ? 'Диаметральный размер' : 'Радиальный размер',
        '',
        [
          ['Значение', (e.dia ? 'Ø' : 'R') + fmt(e.dia ? e.r * 2 : e.r), 'r'],
          ['Диаметр', 'dia', 'b']
        ]
      ]
    ]),
  spec() {}
};
