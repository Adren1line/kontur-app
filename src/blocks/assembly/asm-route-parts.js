/**
 * blocks/assembly/asm-route-parts
 *
 * What the solver of the sketched routes (asm-route.js) stands on: the graph of a sketch and its trees of the flow (routeTree), the geometry of the parts of a series read from the
 * ports of its kit (routeSeries, routePart) and the obstacles on the way of a pipe (routeHits). Pure functions: no document, no DOM, no 3D.
 */
import { asmAt, asmCross, asmDot, asmSegGap, asmSub, asmUnit } from './asm-core.js';
import { asmCutLens } from './asm-ops.js';
import { rtAngle, rtLen, rtSegDist } from './asm-route-fit.js';

/** The settings of the search (not the data of a series), mm: far — a way moved farther than this is marked, near — a way moved no farther than this is not looked for by side steps, down — how much lower
 * down the line a branch may join than it is drawn, spare — the height a branch needs over its slope for its fittings, better — the tries of the step that looks for a nearer way when everything is assembled, cut — the price of a way through what has to be cut or boxed in (furniture, a tray); clash — how deep two bodies may touch; wall — how near to a wall a line is taken to run along it. */
export const ROUTE = {
  far: 150,
  near: 250,
  down: 350,
  clash: 3,
  wall: 210,
  clear: 6,
  spare: 14,
  cut: 4000,
  fits: 1500,
  none: 1000,
  idle: 160,
  all: 5000,
  better: 2500,
  again: 5
};

/* ---- the graph ---- */
/**
 * The trees of the flow of the graph g = { nodes: [{ id, p, port? }], edges: [{ id, a, b }] }; port of a node: { sink (it takes the line), p, d (outward),
 * dn, n (the name), ent, port, tapsOf(d, taken)? — for the axis of a riser: the tees it may be given for a line of DN d, taken — those
 * chosen before }. Returns { trees: [{ sink (a node id), order: [node ids], up: Map(node → { node, edge }) (the way to the riser) }], probs } — probs: the pieces
 * that cannot be assembled by their form: { code: 'open' | 'loop' | 'two' | 'nosink' | 'lone', edges, node, msg, hint }. W — the words of the series for them instead of those of a
 * sewer: { two(a, b), lone, loop: [msg, hint] }.
 */
export function routeTree(g, W = {}) {
  const nb = new Map(g.nodes.map(n => [n.id, []]));
  const byId = new Map(g.nodes.map(n => [n.id, n]));
  for (const e of g.edges) {
    if (!nb.has(e.a) || !nb.has(e.b) || e.a === e.b) continue;
    nb.get(e.a).push({ node: e.b, edge: e.id });
    nb.get(e.b).push({ node: e.a, edge: e.id });
  }
  const seen = new Set(),
    trees = [],
    probs = [];
  for (const n0 of g.nodes) {
    if (seen.has(n0.id) || !nb.get(n0.id).length) continue;
    const comp = [n0.id];
    seen.add(n0.id);
    for (let i = 0; i < comp.length; i++)
      for (const x of nb.get(comp[i]))
        if (!seen.has(x.node)) {
          seen.add(x.node);
          comp.push(x.node);
        }
    const edges = [...new Set(comp.flatMap(id => nb.get(id).map(x => x.edge)))];
    const sinks = comp.filter(id => byId.get(id).port && byId.get(id).port.sink);
    const srcs = comp.filter(id => byId.get(id).port && !byId.get(id).port.sink);
    if (!sinks.length) {
      probs.push({
        code: 'nosink',
        edges,
        node: comp[0],
        msg: W.none || 'Направление стока не определяется: линия не приходит ни к стояку, ни к выпуску',
        hint: W.nosink || 'доведите линию до раструба тройника или до оси стояка'
      });
      continue;
    }
    if (sinks.length > 1) {
      probs.push({
        code: 'two',
        edges,
        node: sinks[1],
        msg: (W.two || ((a, b) => `Линия приходит к двум выпускам сразу: «${a}» и «${b}»`))(
          byId.get(sinks[0]).port.n,
          byId.get(sinks[1]).port.n
        ),
        hint: 'оставьте один: удалите отрезок между ними'
      });
      continue;
    }
    if (!srcs.length) {
      probs.push({
        code: 'lone',
        edges,
        node: sinks[0],
        msg: 'К линии не подключён ни один прибор',
        hint: W.lone || 'доведите её до выпуска прибора'
      });
      continue;
    }
    // the way of every node to the sink; an edge that closes a ring
    const up = new Map([[sinks[0], null]]),
      order = [sinks[0]],
      used = new Set();
    let ring = null;
    for (let i = 0; i < order.length; i++)
      for (const x of nb.get(order[i])) {
        if (used.has(x.edge)) continue;
        used.add(x.edge);
        if (up.has(x.node)) ring = ring || x.edge;
        else {
          up.set(x.node, { node: order[i], edge: x.edge });
          order.push(x.node);
        }
      }
    if (ring) {
      probs.push({
        code: 'loop',
        edges: [ring],
        all: edges,
        node: byId.get(g.edges.find(e => e.id === ring).a).id,
        msg: W.loop || 'Линия замкнута в кольцо: у стока должен быть один путь',
        hint: 'удалите лишний отрезок'
      });
      continue;
    }
    trees.push({ sink: sinks[0], order, up });
  }
  return { trees, probs };
}

/* ---- the parts of the series ---- */
/** What the solver needs of the series Y (asmSys) by the DN: the legs and the angles of the elbows, the geometry of the tees — read from the ports of the parts of its kit once. */
export function routeSeries(Y) {
  const D = Y.route,
    kit = Y.kit,
    memo = new Map();
  const mem = (k, f) => {
    if (!memo.has(k)) memo.set(k, f());
    return memo.get(k);
  };
  /** The ports of the item in its own axes: the end against the riser (a plain end), the others. */
  const probe = item => mem('p' + JSON.stringify(item.prm), () => kit.ports(kit.make(item.kind, { prm: item.prm })));
  /** The legs of an elbow from its two seats to the point where their axes meet: { a, b }. */
  const legs = item => {
    const [a, b] = probe(item),
      e1 = a.d.map(v => -v),
      v = asmSub(b.p, a.p);
    const c = asmDot(e1, b.d),
      s2 = 1 - c * c;
    const lb = (asmDot(v, b.d) - c * asmDot(v, e1)) / s2;
    return { a: asmDot(v, e1) - lb * c, b: lb };
  };
  const R = {
    Y,
    D,
    kit,
    probe,
    /** The distance between the seats of the two ends of the straight fitting item (a coupling: its ports item.a and item.b), mm. */
    span: item => rtLen(asmSub(...['a', 'b'].map(k => probe(item).find(q => q.id === item[k]).p))),
    /** The limits of a chain of DN d for asm-route-fit.js. */
    dn: d =>
      mem('d' + d, () => {
        const E = D.elbows(d),
          L = {};
        for (const e of E) L[e.ang] = legs(e.item);
        return {
          d,
          angs: E.map(e => e.ang),
          legs: L,
          item: Object.fromEntries(E.map(e => [e.ang, e.item])),
          lmin: D.lmin(d),
          dl: D.dl(d),
          smin: D.smin(d) + 1e-5,
          smax: D.smax,
          tol: D.tol
        };
      }),
    /** The tees of the line d with the branch b (thru — the diameter wanted after the tee, for a series that has reducing ones); thruDn — the one it gives. */
    tees: (d, b, thru) => {
      const list = D.tees(d, b, thru);
      return list.map(t => {
        const ps = probe(t.item),
          a = ps[0];
        const br = ps.find(q => q !== a && asmDot(q.d, a.d) > -0.98),
          th = ps.find(q => q !== a && q !== br);
        return {
          ...t,
          in: a.id,
          thru: th.id,
          thruDn: th.pd,
          br: br.id,
          len: rtLen(asmSub(th.p, a.p)),
          ang: rtAngle(
            br.d,
            a.d.map(v => -v)
          )
        };
      });
    }
  };
  return R;
}
/**
 * A part of the series placed so that its port `inId` stands at P and looks against w (w — the way of the line through it), and its port `outId` looks as near
 * to the direction `to` as the turn about w allows (for a straight part `to` turns the offset of its far port).
 */
export function routePart(kit, item, id, inId, P, w, outId, to) {
  const pt = kit.make(item.kind, { prm: { ...item.prm } });
  pt.id = id;
  const ps = kit.ports(pt),
    a = ps.find(q => q.id === inId),
    o = ps.find(q => q.id === outId);
  const e1 = a.d.map(v => -v);
  /** The part of v across the unit vector u, of the unit length, or null. */
  const across = (v, u) => {
    const k = asmDot(v, u),
      r = [v[0] - u[0] * k, v[1] - u[1] * k, v[2] - u[2] * k];
    return rtLen(r) < 1e-6 ? null : asmUnit(r);
  };
  const any = u => across(Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u);
  const e2 = across(o.d, e1) || across(asmSub(o.p, a.p), e1) || any(e1);
  const w2 = across(to, w) || any(w);
  const e3 = asmCross(e1, e2),
    w3 = asmCross(w, w2);
  const map = v => {
    const x = asmDot(v, e1),
      y = asmDot(v, e2),
      z = asmDot(v, e3);
    return [0, 1, 2].map(k => w[k] * x + w2[k] * y + w3[k] * z);
  };
  pt.r = pt.r.map(map);
  const off = map(asmSub(a.p, pt.p));
  pt.p = asmSub(P, off);
  return pt;
}

/**
 * A run of the length all from the stock lengths of the series Y of DN d: the seat-to-seat lengths of its pieces — whole pipes and a rest that is not shorter than lmin. dl — how much
 * of a piece is over the pipe itself (its socket, the coupling after it).
 */
export function routeCut(Y, d, all, dl, lmin) {
  const lens = Y.stock(d);
  // a pipe from a coil is one piece
  if (!isFinite(lens[0])) return [all];
  const pcs = asmCutLens(
    all,
    lens.map(x => x + dl)
  ).pieces.map(p => p.L);
  pcs[pcs.length - 1] += all - pcs.reduce((q, x) => q + x, 0);
  if (pcs.length > 1 && pcs[pcs.length - 1] < lmin) {
    const two = pcs.pop() + pcs.pop();
    pcs.push(...(two - dl <= lens[0] ? [two] : [two / 2, two / 2]));
  }
  return pcs;
}

/* ---- what stands in the way ---- */
/** The place outside the building as an obstacle. */
const OUTSIDE = { n: 'Улица за наружной стеной' };
/** Is the point p ([x, y]) in the polygon of the plan. */
export const rtInside = (p, poly) => polyHas(p, poly);
/** The test of rtInside: the ray to the right crosses the sides an odd number of times. */
function polyHas(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const P = poly[i],
      Q = poly[j];
    if (P[1] > p[1] !== Q[1] > p[1] && p[0] < ((Q[0] - P[0]) * (p[1] - P[1])) / (Q[1] - P[1]) + P[0]) c = !c;
  }
  return c;
}
/** The distance in the plan from the segment a–b ([x, y]) to the polygon, mm: negative inside (by how much the nearer end or the middle lies in it). */
function polyGap(a, b, poly) {
  let g = Infinity,
    deep = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const P = [...poly[i], 0],
      Q = [...poly[j], 0];
    g = Math.min(g, asmSegGap([a[0], a[1], 0], [b[0], b[1], 0], P, Q));
  }
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (!polyHas(p, poly)) continue;
    let q = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
      q = Math.min(q, rtSegDist([p[0], p[1], 0], [...poly[i], 0], [...poly[j], 0]));
    deep = Math.max(deep, q);
  }
  return deep > 0 ? -deep : g;
}
/** The part of the segment a–b between the heights z0 and z1: [a', b'] or null. */
function clipZ(a, b, z0, z1) {
  const d = b[2] - a[2];
  if (Math.abs(d) < 1e-6) return a[2] > z0 && a[2] < z1 ? [a, b] : null;
  const p = (z0 - a[2]) / d,
    q = (z1 - a[2]) / d;
  const s0 = Math.max(0, Math.min(p, q)),
    s1 = Math.min(1, Math.max(p, q));
  if (s1 <= s0) return null;
  const v = asmSub(b, a);
  return [asmAt(a, v, s0), asmAt(a, v, s1)];
}
/**
 * What the body { a, b, r, level (a level piece of a pipe), thru (it may go through the holes in the studs), bare (the radius without the insulation) } goes into: [{ o (the obstacle), n (its name), mm (how deep), soft, k: 'prism' | 'cap' | 'wall' |
 * 'slab', nn (the direction across it) }]. env: { walls, prisms, caps, slab } of the series (RouteSeries.env); skip — the ids that are not judged.
 */
export function routeHits(b, env, skip) {
  const out = [];
  // the outline of the building: no pipe goes out through its wall and back
  if (env.hull && !(polyHas(b.a, env.hull) && polyHas(b.b, env.hull))) {
    const m = Math.max(polyGap(b.a, b.a, env.hull), polyGap(b.b, b.b, env.hull));
    if (m > ROUTE.clash) out.push({ o: OUTSIDE, n: OUTSIDE.n, mm: m, soft: false, k: 'out' });
  }
  const x0 = Math.min(b.a[0], b.b[0]) - b.r,
    x1 = Math.max(b.a[0], b.b[0]) + b.r,
    y0 = Math.min(b.a[1], b.b[1]) - b.r,
    y1 = Math.max(b.a[1], b.b[1]) + b.r,
    z0 = Math.min(b.a[2], b.b[2]) - b.r,
    z1 = Math.max(b.a[2], b.b[2]) + b.r;
  for (const o of env.prisms || []) {
    if (skip.has(o.id)) continue;
    if (!o.box) {
      const xs = o.poly.map(p => p[0]),
        ys = o.poly.map(p => p[1]);
      o.box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    }
    if (o.box[0] > x1 || o.box[1] < x0 || o.box[2] > y1 || o.box[3] < y0) continue;
    const c = clipZ(b.a, b.b, o.z0 - b.r, o.z1 + b.r);
    if (!c) continue;
    const deep = Math.min(
      b.r - polyGap(c[0], c[1], o.poly),
      // over the top or under the bottom of the body
      Math.max(b.r + o.z1 - Math.min(c[0][2], c[1][2]), 0),
      Math.max(b.r + Math.max(c[0][2], c[1][2]) - o.z0, 0)
    );
    if (deep > ROUTE.clash) out.push({ o, n: o.n, mm: deep, soft: !!o.soft, k: 'prism' });
  }
  for (const o of env.caps || []) {
    if (skip.has(o.id)) continue;
    if (Math.min(o.a[0], o.b[0]) - o.r > x1 || Math.max(o.a[0], o.b[0]) + o.r < x0) continue;
    if (Math.min(o.a[1], o.b[1]) - o.r > y1 || Math.max(o.a[1], o.b[1]) + o.r < y0) continue;
    if (Math.min(o.a[2], o.b[2]) - o.r > z1 || Math.max(o.a[2], o.b[2]) + o.r < z0) continue;
    const deep = b.r + o.r - asmSegGap(b.a, b.b, o.a, o.b);
    if (deep > ROUTE.clash) out.push({ o, n: o.n, mm: deep, soft: false, k: 'cap' });
  }
  const v = asmSub(b.b, b.a),
    lp = Math.hypot(v[0], v[1]),
    steep = Math.abs(v[2]) > lp * 1.2;
  if (env.slab && !steep) {
    const deep = Math.min(env.slab.z1 - (Math.min(b.a[2], b.b[2]) - b.r), Math.max(b.a[2], b.b[2]) + b.r - env.slab.z0);
    if (deep > ROUTE.clash)
      out.push({ o: env.slab, n: 'Плита перекрытия', mm: deep, soft: false, k: 'slab', lift: true });
  }
  for (const w of env.walls || []) {
    if (z1 <= w.z0 || z0 >= w.z1) continue;
    const loc = p => [
      (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1],
      (p[0] - w.a[0]) * w.nn[0] + (p[1] - w.a[1]) * w.nn[1]
    ];
    const A = loc(b.a),
      B = loc(b.b);
    if (Math.max(A[0], B[0]) + b.r < 0 || Math.min(A[0], B[0]) - b.r > w.L) continue;
    if (Math.max(A[1], B[1]) + b.r <= w.y0 || Math.min(A[1], B[1]) - b.r >= w.y1) continue;
    // through the wall across it: allowed (a hole)
    if (!steep && lp > 1 && Math.abs(B[0] - A[0]) / lp < Math.SQRT1_2 + 0.02) {
      // a line under pressure goes between the studs that stay in their places, an ordinary one gives way to it
      const m = b.r + (w.keep || 0),
        lo = Math.min(A[0], B[0]) - m,
        hi = Math.max(A[0], B[0]) + m,
        s = b.bare ? (w.stay || []).find(q => q[0] < hi && q[1] > lo && q[2] < z1 && q[3] > z0) : null;
      if (s)
        out.push({
          o: w,
          n: 'Стойка каркаса стены',
          mm: Math.min(hi - s[0], s[1] - lo),
          soft: false,
          k: 'across',
          nn: [w.nn[0], w.nn[1], 0]
        });
      continue;
    }
    const lo = Math.min(A[1], B[1]) - b.r,
      hi = Math.max(A[1], B[1]) + b.r;
    const nn = [w.nn[0], w.nn[1], 0],
      mid = (A[1] + B[1]) / 2;
    if (w.framed) {
      // along the wall the sewer does not go through the studs; a vertical pipe stands wholly in the cavity (the studs give way) or outside
      if (!steep && lp > 1) {
        const s0 = Math.min(A[0], B[0]) - b.r - 3,
          s1 = Math.max(A[0], B[0]) + b.r + 3;
        const st = (w.studs || []).filter(x => x + 50 > s0 && x - 50 < s1);
        const cav = w.cav || [w.y0, w.y1];
        // a thin water pipe goes through the holes in the studs, wholly in the cavity
        // (a fitting is wider than the hole: it stands between the studs)
        if ((b.pipe ? b.thru : !st.length) && b.bare && mid - b.bare > cav[0] - 0.4 && mid + b.bare < cav[1] + 0.4)
          continue;
        if (st.length && hi > cav[0] + 1 && lo < cav[1] - 1)
          out.push({
            o: w,
            n: `Стойка каркаса стены`,
            mm: Math.min(hi - w.y0, w.y1 - lo),
            soft: false,
            k: 'stud',
            nn,
            to: [w.y0 - b.r - mid, w.y1 + b.r - mid]
          });
        else if (hi > w.y0 + 1 && lo < w.y1 - 1 && b.pipe)
          out.push({
            o: w,
            n: 'Обшивка стены',
            mm: Math.min(hi - w.y0, w.y1 - lo),
            soft: false,
            k: 'board',
            nn,
            to: [w.y0 - b.r - mid, w.y1 + b.r - mid]
          });
      } else if (b.pipe) {
        const cav = w.cav || [w.y0, w.y1];
        // the insulation is pressed by the board where the pipe itself fits
        const x = b.bare ? b.r - b.bare : 0;
        if (mid > w.y0 && mid < w.y1 && (lo + x < cav[0] - 0.4 || hi - x > cav[1] + 0.4)) {
          const room = cav[1] - cav[0] - 2 * b.r;
          out.push({
            o: w,
            n: 'Обшивка стены',
            mm: Math.max(cav[0] - lo, hi - cav[1]),
            soft: false,
            k: 'board',
            nn,
            to: room >= 0 ? [cav[0] + b.r - mid, cav[1] - b.r - mid] : [w.y0 - b.r - mid, w.y1 + b.r - mid]
          });
        }
      }
    } else if (b.pipe && (lo < w.y0 - 1 || hi > w.y1 + 1)) {
      // half in the face of a solid wall: a chase is cut, not wanted
      out.push({
        o: w,
        n: 'Стена',
        mm: Math.min(hi - w.y0, w.y1 - lo),
        soft: true,
        k: 'face',
        nn,
        to: [w.y0 - b.r - mid, w.y1 + b.r - mid]
      });
    }
  }
  return out;
}
