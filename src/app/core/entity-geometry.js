import { distToPoly } from '../blocks/building/slabs/floors.js';
import { ASSETS } from '../blocks/catalog/assets.js';
import { dimTxt, view } from './document.js';
import { DS, INPUT, TFONT } from './env.js';
import {
  P,
  add,
  ang,
  angIn,
  circCirc,
  dist,
  dot,
  inPoly,
  len,
  mid,
  mul,
  nrm,
  onArc,
  polar,
  polyCentroid,
  rotP,
  segCirc,
  segPt,
  segSeg,
  sub,
} from './geom.js';
import { XT } from './xt.js';

/**
 * core/entity-geometry.js
 *
 * Geometry protocol of entities: primitives for picking/snapping/trim, key points, distances, sampling, mapping
 * (move/rotate/mirror), dimension geometry. The geometry of each type comes from its XT record; here is the dispatch
 * and the objects of the catalog (inst).
 */







export function instHull(e) {
  const a = ASSETS.get(e.asset);
  const r = e.rot || 0;
  const pts =
    a && a.hull.length >= 3
      ? a.hull
      : [
          [-150, -150],
          [150, -150],
          [150, 150],
          [-150, 150]
        ];
  return pts.map(([x, y]) => add(rotP(P(x, y), P(0, 0), r), e.p));
}
export const flatCat = c => c === 'Перекрытия' || c === 'Отделка';

export let measureCtx = document.createElement('canvas').getContext('2d');
export function textW(s, h) {
  measureCtx.font = `100px ${TFONT}`;
  return (measureCtx.measureText(s).width * h) / 100;
}
export function dimGeom(e) {
  const { a, b, loc } = e;
  if (e.kind === 'al') {
    const d = sub(b, a),
      L = len(d) || 1,
      u = mul(d, 1 / L),
      nn = P(-u.y, u.x);
    const off = dot(sub(loc, a), nn);
    const p1 = add(a, mul(nn, off)),
      p2 = add(b, mul(nn, off));
    const segs = [];
    const ex = (o, p) => {
      const dd = sub(p, o),
        LL = len(dd);
      if (LL < 1e-6) return;
      const uu = mul(dd, 1 / LL);
      segs.push([add(o, mul(uu, Math.min(DS.gap, LL))), add(p, mul(uu, DS.ext))]);
    };
    ex(a, p1);
    ex(b, p2);
    segs.push([sub(p1, mul(u, DS.dle)), add(p2, mul(u, DS.dle))]);
    const t = nrm(add(u, nn));
    const ticks = [
      [sub(p1, mul(t, DS.tick)), add(p1, mul(t, DS.tick))],
      [sub(p2, mul(t, DS.tick)), add(p2, mul(t, DS.tick))]
    ];
    let rot = ang(u);
    if (Math.cos(rot) < -1e-6 || (Math.abs(Math.cos(rot)) <= 1e-6 && Math.sin(rot) < 0)) rot += Math.PI;
    const tn = P(-Math.sin(rot), Math.cos(rot));
    return { segs, ticks, val: L, rot, txt: dimTxt(L), tp: add(mid(p1, p2), mul(tn, DS.tgap)), p1, p2 };
  }
  const minx = Math.min(a.x, b.x),
    maxx = Math.max(a.x, b.x),
    miny = Math.min(a.y, b.y),
    maxy = Math.max(a.y, b.y);
  const inX = loc.x > minx && loc.x < maxx,
    inY = loc.y > miny && loc.y < maxy;
  const hor = inX ? true : inY ? false : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  let p1, p2, val, rot;
  if (hor) {
    p1 = P(a.x, loc.y);
    p2 = P(b.x, loc.y);
    val = Math.abs(b.x - a.x);
    rot = 0;
  } else {
    p1 = P(loc.x, a.y);
    p2 = P(loc.x, b.y);
    val = Math.abs(b.y - a.y);
    rot = Math.PI / 2;
  }
  const segs = [];
  const ext = (o, p) => {
    const d = sub(p, o),
      L = len(d);
    if (L < 1e-6) return;
    const u = mul(d, 1 / L);
    segs.push([add(o, mul(u, Math.min(DS.gap, L))), add(p, mul(u, DS.ext))]);
  };
  ext(a, p1);
  ext(b, p2);
  const u = hor ? P(1, 0) : P(0, 1);
  const lo = hor ? (p1.x < p2.x ? p1 : p2) : p1.y < p2.y ? p1 : p2,
    hi = lo === p1 ? p2 : p1;
  segs.push([sub(lo, mul(u, DS.dle)), add(hi, mul(u, DS.dle))]);
  const t = nrm(add(u, P(-u.y, u.x)));
  const ticks = [
    [sub(p1, mul(t, DS.tick)), add(p1, mul(t, DS.tick))],
    [sub(p2, mul(t, DS.tick)), add(p2, mul(t, DS.tick))]
  ];
  const n = hor ? P(0, 1) : P(-1, 0);
  return { segs, ticks, val, rot, txt: dimTxt(val), tp: add(mid(p1, p2), mul(n, DS.tgap)), p1, p2 };
}
export const closedSegs = pts => pts.map((p, i) => ({ t: 's', a: p, b: pts[(i + 1) % pts.length] }));
/** True when the segment a–b crosses the closed polygon or lies inside it (used by the checks). */
export function segCrossPoly(a, b, poly) {
  for (const s of closedSegs(poly)) if (segSeg(a, b, s.a, s.b)) return true;
  return inPoly(a, poly) || inPoly(b, poly);
}
export function prims(e) {
  if (e.type === 'inst') return closedSegs(instHull(e));
  const X = XT[e.type];
  if (X && X.prims) return X.prims(e);
  // a pipe, a track, a profile…: its axis is a cutting edge for trim / extend
  if (
    Array.isArray(e.pts) &&
    e.pts.length > 1 &&
    typeof e.pts[0].x === 'number' &&
    ['pipe', 'trim', 'rail', 'track', 'acl', 'ufh'].includes(e.type)
  ) {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  }
  return [];
}
export function primDist(q, p) {
  if (q.t === 's') return dist(segPt(q.a, q.b, p), p);
  const d = Math.abs(dist(p, q.c) - q.r);
  if (q.t === 'c' || angIn(ang(sub(p, q.c)), q.a0, q.a1)) return d;
  return Math.min(dist(p, polar(q.c, q.a0, q.r)), dist(p, polar(q.c, q.a1, q.r)));
}
export function primNear(q, p) {
  if (q.t === 's') return segPt(q.a, q.b, p);
  const a = ang(sub(p, q.c));
  if (q.t === 'c' || angIn(a, q.a0, q.a1)) return polar(q.c, a, q.r);
  const e0 = polar(q.c, q.a0, q.r),
    e1 = polar(q.c, q.a1, q.r);
  return dist(p, e0) < dist(p, e1) ? e0 : e1;
}
/**
 * Picking distance of a large area element (a floor zone, a heated floor, a light calculation zone): its edge is
 * picked like a line; inside it answers at the very edge of the pick radius, so anything else under the cursor —
 * furniture, a dimension, a molding, a text — wins, and the area is taken only when nothing else is there.
 */
export function areaPickDist(pts, p) {
  if (!pts || pts.length < 3) return null;
  const de = distToPoly(p, pts);
  const k = (INPUT && INPUT.k) || 1;
  if (de * view.k < 4 * k) return de;
  // just inside the pick radius (7 px × input scale)
  return inPoly(p, pts) ? (6.9 * k) / view.k : null;
}
export function entDist(e, p) {
  {
    const X = XT[e.type];
    if (X && X.dist) {
      const d = X.dist(e, p);
      if (d != null) return d;
    }
  }
  if (e.type === 'inst' && !flatCat(e.layer) && inPoly(p, instHull(e))) return -0.5;
  let m = Infinity;
  for (const q of prims(e)) m = Math.min(m, primDist(q, p));
  return m;
}
export function interPrims(p, q) {
  if (p.t === 's' && q.t === 's') {
    const r = segSeg(p.a, p.b, q.a, q.b);
    return r ? [r] : [];
  }
  if (p.t === 's') return segCirc(p.a, p.b, q.c, q.r).filter(x => onArc(q, x));
  if (q.t === 's') return segCirc(q.a, q.b, p.c, p.r).filter(x => onArc(p, x));
  return circCirc(p.c, p.r, q.c, q.r).filter(x => onArc(p, x) && onArc(q, x));
}
export function keyPts(e) {
  const r = [];
  if (e.type === 'inst') {
    r.push({ p: e.p, k: 'ins' });
    instHull(e).forEach(p => r.push({ p, k: 'end' }));
    return r;
  }
  const X = XT[e.type];
  if (X && X.keys) X.keys(e).forEach(x => r.push(x));
  return r;
}
export function gcenOf(e) {
  if ((e.type === 'pline' && e.closed && e.pts.length > 2) || e.type === 'slab') return polyCentroid(e.pts);
  if (e.type === 'inst') return polyCentroid(instHull(e));
  return null;
}
export function samplePts(e) {
  if (e.type === 'inst') return instHull(e);
  const X = XT[e.type];
  if (X && X.sample) return X.sample(e);
  return [];
}
/** Why the copy n made by mapEnt(e, …) cannot stand (XT.<type>.mapOff(n, except): an opening without a wall or on a taken place), '' when it can. */
function mapOff(e, n, except) {
  const X = XT[e.type];
  return X && X.mapOff ? X.mapOff(n, except) : '';
}
/**
 * mapOff for a whole group of pairs [original, copy]: a type with XT.<type>.mapOffGroup judges its pairs together (by the final places of the group),
 * the others one by one. `leaving` is a Set of the ids whose originals go away (null for a copy). Returns the messages aligned with the pairs.
 */
export function mapOffGroup(pairs, leaving) {
  const msgs = pairs.map(() => '');
  const groups = new Map();
  pairs.forEach(([e, n], i) => {
    const X = XT[e.type];
    if (X && X.mapOffGroup) {
      if (!groups.has(X.mapOffGroup)) groups.set(X.mapOffGroup, []);
      groups.get(X.mapOffGroup).push(i);
    } else msgs[i] = mapOff(e, n, leaving);
  });
  for (const [fn, idx] of groups)
    fn(
      idx.map(i => pairs[i]),
      leaving
    ).forEach((m, k) => (msgs[idx[k]] = m));
  return msgs;
}
export function mapEnt(e, f, dA = 0) {
  const n = JSON.parse(JSON.stringify(e));
  if (e.type === 'inst') {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
    return n;
  }
  const X = XT[n.type];
  if (X && X.map) X.map(n, e, f, dA);
  else if (Array.isArray(e.pts) && e.pts.length && typeof e.pts[0].x === 'number')
    // anything drawn through points: the points move, their heights stay
    n.pts = e.pts.map(p => {
      const q = f(p);
      if (p.z != null) q.z = p.z;
      return q;
    });
  return n;
}

