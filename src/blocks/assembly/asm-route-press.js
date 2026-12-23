/**
 * blocks/assembly/asm-route-press
 *
 * One chain of a sketched route under pressure («Собрать», asm-route.js; a series with route.gravity = false: the water). A pressure line has no slope and may go up and down, so
 * its way is the broken line of the axes itself: the corners are free points, a fitting (an elbow of the series or a bend of the pipe) stands at every one of them and
 * both ends meet exactly without a fit. pwSearch looks for the corners on a lattice of the planes that matter — the ports, the corners drawn, the faces of the walls at the distance of
 * the holder, the sides of what stands in the way — by the length, the turns and the distance from the line drawn; the turns of 45°, the small offset of two ports and the
 * line as it is drawn are tried beside it. pwSizes gives the diameters of the segments by the flow, pwTees — the places of a branch, pwBuild — the parts.
 *
 * What the series says besides RouteSeries (asm-route.js):
 * @typedef {Object} RoutePress
 * @property {(d:number)=>number} over  what lies over the pipe on a side (the insulation, the protective tube), mm
 * @property {(d:number)=>boolean} studs  may the pipe go through the holes in the studs of a framed wall
 * @property {(d:number,ang:number)=>{item:object,leg:number}|null} bend  a bend of the pipe itself, null — the series is not bent
 * @property {(a:number,b:number)=>{item:object,inn:string,out:string,len:number}|null} red  the reducer from Ø a to Ø b
 * @property {(port:object,d:number)=>{list?:object[],err?:string,hint?:string}} ends  how a pipe Ø d joins a port: [{ p, d, dn, c, parts, ext, own }]
 * @property {(flows:number[],dmin:number)=>number} size  the diameter for the flows of the outlets, not less than dmin
 * @property {(d:number,e:number)=>number} pitch  the distance between the axes of two pipes side by side in the holders of the series
 */
import {
  ROUTE,
  asmAt,
  asmCross,
  asmDot,
  asmSegGap,
  asmSub,
  asmUnit,
  rgHeap,
  routeCut,
  routeHits,
  routePart,
  rtAngle,
  rtAz,
  rtLen,
  rtSimplify,
  rwBodyHits,
  rwDist,
  rwEdgeAt,
  rwMm,
  rwNear,
  rwNearOn
} from './index.js';

/** The settings of the search (not the data of a series), mm: turn — the price of a corner, odd — of a corner that is not a right angle, free — up to this distance from the line drawn a way costs nearly the same, dev — the distance over it that doubles the price, stud — how far from the line of a stud the body of a fitting stands in a framed wall (the flange is up to 50 to a side), greedy — how much the distance left weighs (a little over 1: a quicker search), inwall — the price of a mm along a wall inside it, block — of a body in the way (only to name it), max — the planes of one axis, pops — the steps, reach — how far round the line the obstacles count. */
const PRESS = {
  turn: 110,
  odd: 60,
  dev: 120,
  free: 100,
  inwall: 0.4,
  block: 6000,
  max: 28,
  pops: 60000,
  reach: 700,
  greedy: 1.12,
  stud: 55
};

/* ---- the diameters ---- */
/**
 * The diameters of the segments of a tree of the flow t (routeTree): Map(edge → d), by the flows of the outlets behind it (port.q), not less than that of the ports and never
 * smaller towards the source; a segment may have its own (edge.d: set by hand). cap — the diameter of the port of the source when it is fixed. notes — what is said of them.
 */
export function pwSizes(D, g, t, cap, notes) {
  const node = new Map(g.nodes.map(n => [n.id, n])),
    edge = new Map(g.edges.map(e => [e.id, e])),
    dn = new Map(),
    has = new Map();
  for (const id of t.order.slice().reverse()) {
    const u = t.up.get(id),
      n = node.get(id),
      H = has.get(id) || { q: [], d: 0, auto: 0 };
    if (n.port && !n.port.sink) {
      H.q.push(n.port.q || 0);
      H.d = Math.max(H.d, D.dnOf(n.port.dn) || 0);
    }
    if (!u) continue;
    const e = edge.get(u.edge);
    let d = Math.max(H.d, H.d ? D.size(H.q, H.d) : 0);
    if (e.d) {
      if (e.d < H.d && H.d)
        notes.push({
          code: 'hand',
          msg: `Ø${e.d} задан вручную, а дальше по линии Ø${H.d}: к источнику диаметр не уменьшается, оставлен Ø${H.d}`,
          p: n.p,
          edges: [e.id]
        });
      d = Math.max(e.d, H.d);
    }
    if (cap && d > cap) {
      notes.push({
        code: 'cap',
        msg: `По расходу нужен Ø${d}, а порт источника Ø${cap}: линия собрана Ø${cap}`,
        p: n.p,
        edges: [e.id]
      });
      d = cap;
    }
    dn.set(e.id, d);
    const P = has.get(u.node) || { q: [], d: 0 };
    P.q.push(...H.q);
    P.d = Math.max(P.d, d);
    has.set(u.node, P);
  }
  return dn;
}
/** The branches of the chain in their order from the source with the diameters of the line before and after every one of them: [{ k, up, thru }]. */
function pwOrder(C, ch) {
  const at = k => ch.nodes.indexOf(k.at);
  const list = ch.kids.slice().sort((a, b) => at(a) - at(b) || a.ch.leaf - b.ch.leaf);
  const d = i => C.dn.get(ch.edges[Math.max(0, Math.min(ch.edges.length - 1, i))]);
  return list.map((k, i) => {
    const n = at(k),
      last = !list[i + 1] || at(list[i + 1]) !== n;
    return { k, up: d(n - 1), thru: last ? d(n) : d(n - 1) };
  });
}

/**
 * The way the chain ch goes beside (a pair): the one given for its outlet, w = { edges (the segments from the source to it), way }, from the place the chain begins at (Q — its drawn line); null when
 * it goes by other segments.
 */
export function pwBeside(ch, w) {
  if (!w || !w.edges.join().endsWith(ch.edges.join())) return null;
  if (w.edges.length === ch.edges.length) return w.way;
  const Q = ch.Q[0];
  let bi = 0,
    bp = w.way[0],
    bd = Infinity;
  for (let i = 0; i + 1 < w.way.length; i++) {
    const p = rwNearOn(Q, [w.way[i], w.way[i + 1]]),
      g = rtLen(asmSub(p, Q));
    if (g < bd - 1) {
      bd = g;
      bi = i;
      bp = p;
    }
  }
  return [bp, ...w.way.slice(bi + 1)];
}

/* ---- the geometry of a way ---- */
/** The free length the end of a pipe needs between a port and a corner, two corners … : the least piece of the pipe; with a change of the diameter — a reducer with a piece on each side. */
function pwRoom(D, a, b) {
  if (!a || !b || a === b) return D.lmin(b || a);
  const m = D.red(a, b);
  return m ? D.lmin(a) + m.len + D.lmin(b) : Infinity;
}
/**
 * The fitting at a turn of ang degrees of a pipe Ø d: { ang, item, leg, bend } — the elbow of the series, or the bend of the pipe itself (when the series has no such elbow, or by
 * `bent`: the arcs first); null — the series has neither.
 */
function pwTurn(R, d, ang, bent) {
  const rd = R.dn(d),
    a = rd.angs.find(x => Math.abs(x - ang) <= rd.tol);
  const el =
      a != null ? { ang: a, item: rd.item[a], leg: Math.max(rd.legs[a].a, rd.legs[a].b), legs: rd.legs[a] } : null,
    b = R.D.bend(d, ang),
    be = b ? { ang, item: b.item, leg: b.leg, bend: true } : null;
  return bent ? be || el : el || be;
}
/**
 * The way pts (the seat of the port of the source, the corners, the seat of the outlet) as the layout of a chain: { U, seg, bend, el } with the legs of the fittings of Ø d, or null when a turn or
 * a piece between two fittings cannot be made. bent — a bend of the pipe where it has room; d0, d1 — the free length the first and the last pieces need.
 */
function pwLay(R, pts, d, bent, d0, d1) {
  const n = pts.length - 1,
    U = [],
    L = [];
  for (let i = 0; i < n; i++) {
    const v = asmSub(pts[i + 1], pts[i]);
    L.push(rtLen(v));
    if (L[i] < 1) return null;
    U.push(asmUnit(v));
  }
  const lmin = R.D.lmin(d);
  const T = [];
  for (let i = 0; i + 1 < n; i++) {
    const t = pwTurn(R, d, rtAngle(U[i], U[i + 1]), false);
    if (!t) return null;
    T.push(t);
  }
  /** The free length of the piece i with the fittings as they are now, less what it needs. */
  const spare = i => {
    const a = T[i - 1],
      b = T[i];
    const free = L[i] - (a ? a.leg : 0) - (b ? b.leg : 0);
    // two bends of one pipe go one into another
    const need = i === 0 ? d0 : i === n - 1 ? d1 : a.bend && b.bend ? 0 : lmin;
    return free - (n === 1 ? Math.max(d0, d1) : need);
  };
  const fits = () => L.every((_, i) => spare(i) > -0.01);
  if (bent || !fits())
    for (let i = 0; i < T.length; i++) {
      // an arc instead of an elbow: by the choice of the pipe, or where the elbows stand too close
      const b = pwTurn(R, d, rtAngle(U[i], U[i + 1]), true),
        was = T[i];
      if (!b || !b.bend || was.bend) continue;
      const bad = Math.min(spare(i), spare(i + 1));
      T[i] = b;
      const now = Math.min(spare(i), spare(i + 1));
      if (bent ? now < -0.01 : now <= bad) T[i] = was;
    }
  if (!fits()) return null;
  const seg = [],
    bend = [];
  for (let i = 0; i < n; i++)
    seg.push({
      a: i ? asmAt(pts[i], U[i], T[i - 1].leg) : pts[0],
      b: i < n - 1 ? asmAt(pts[i + 1], U[i], -T[i].leg) : pts[n]
    });
  T.forEach((t, i) =>
    bend.push({ i, th: t.ang, t, w1: U[i], w2: U[i + 1], a: seg[i].b, c: pts[i + 1], b: seg[i + 1].a })
  );
  return { U, seg, bend, end: pts[n], el: T.map(t => t.ang) };
}
/** The bodies of a laid way (Ø d with what lies over it): capsules { a, b, r, pipe, dir, i, level, thru }. */
function pwBodies(R, lay, d) {
  const r = d / 2 + R.D.over(d),
    thru = R.D.studs(d),
    bare = d / 2,
    out = [];
  let i = 0;
  lay.seg.forEach((s, k) => {
    if (rtLen(asmSub(s.b, s.a)) > 1) out.push({ a: s.a, b: s.b, r, bare, pipe: true, dir: k, i: i++, thru });
    const b = lay.bend[k];
    if (b) {
      out.push({ a: b.a, b: b.c, r, bare, dir: k, i, thru }, { a: b.c, b: b.b, r, bare, dir: k, i, thru });
      i++;
    }
  });
  return out;
}
/** Does the laid body q end right at the place p: its line comes to the fitting (set by hand) the next one goes on from. */
const pwBy = (q, p) => Math.min(rtLen(asmSub(q.a, p)), rtLen(asmSub(q.b, p))) < 60;
/** What a mm of the way costs at the distance g from the line drawn; near — beside the other thread of a pair: the distance of the holders is kept. */
const pwDev = (g, near) =>
  near ? 1 + Math.min(4, g / 150) : 1 + g * 0.0015 + Math.min(8, Math.max(0, g - PRESS.free) / PRESS.dev);
/** The cost of the way pts against the line W and how far it goes from it: { cost, far, p (the farthest point) }. */
function pwCost(pts, W, near) {
  let cost = 0,
    far = 0,
    fp = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const v = asmSub(pts[i + 1], pts[i]),
      L = rtLen(v),
      n = Math.max(1, Math.ceil(L / 80));
    for (let k = 0; k < n; k++) {
      const p = asmAt(pts[i], v, (k + 0.5) / n),
        g = rwDist(p, W);
      cost += (L / n) * pwDev(g, near);
      if (g > far) {
        far = g;
        fp = p;
      }
    }
    if (i) {
      const a = rtAngle(asmUnit(asmSub(pts[i], pts[i - 1])), asmUnit(v));
      cost += PRESS.turn + (Math.abs(a - 90) > 0.5 ? PRESS.odd : 0);
    }
  }
  return { cost, far, p: fp };
}

/* ---- the lattice ---- */
/** The azimuth of the axes of the lattice, degrees 0…90: of the level end of a port, else of the nearest wall. */
function pwBase(env, S, E, W) {
  for (const q of [...E, ...S]) if (Math.abs(q.d[2]) < 0.09) return rtAz(q.d) % 90;
  let best = 0,
    bd = Infinity;
  for (const w of env.walls || []) {
    const a = [...w.a, 0],
      b = [w.a[0] + w.u[0] * w.L, w.a[1] + w.u[1] * w.L, 0];
    for (const p of W) {
      const g = rwDist([p[0], p[1], 0], [a, b]);
      if (g < bd - 1) {
        bd = g;
        best = rtAz([w.u[0], w.u[1], 0]) % 90;
      }
    }
  }
  return best;
}
/** The lattice of the planes for the chain: { P([ix, iy, iz]) → the point, C (the planes of every axis), loc(p) → the point in the axes of the lattice, at(p) → the indices or null, ax(d) → { k, s } the axis of a direction or null }. */
function pwLattice(C, J) {
  const { S, E, W, near, bodies, d, r, cc } = J,
    D = C.R.D;
  const b = (J.base * Math.PI) / 180,
    e = [
      [Math.cos(b), Math.sin(b), 0],
      [-Math.sin(b), Math.cos(b), 0],
      [0, 0, 1]
    ];
  const loc = p => e.map(u => asmDot(p, u));
  const cand = [[], [], []];
  const mid = [0, 1, 2].map(k => W.map(p => loc(p)[k]));
  const lo = mid.map(v => Math.min(...v)),
    hi = mid.map(v => Math.max(...v));
  const add = (k, v, w) => {
    const off = Math.max(lo[k] - v, v - hi[k], 0);
    // a level pipe half in the floor is not laid
    if (k === 2 && w && Math.abs(v) < r - 0.5) return;
    if (w === 0 || off < PRESS.reach) cand[k].push({ v, w, off });
  };
  const pt = (p, w) => loc(p).forEach((v, k) => add(k, v, w));
  const gap = D.gap(d);
  for (const [list, s0] of [
    [S, J.s0],
    [E, J.s1]
  ])
    for (const q of list) {
      const s = s0(q);
      pt(q.p, 0);
      pt(asmAt(q.p, q.d, s), 0);
      for (const m of [1, 2])
        loc(q.p).forEach((v, k) => {
          add(k, v - cc * m, 2);
          add(k, v + cc * m, 2);
        });
    }
  for (const p of W) {
    const q = loc(p);
    add(0, q[0], 1);
    add(1, q[1], 1);
    // a point of the floor: the pipe lies on it
    add(2, Math.abs(q[2]) < gap ? gap : q[2], 1);
  }
  add(2, gap, 1);
  for (const w of near.walls) {
    const n = [...w.nn, 0],
      k = Math.abs(asmDot(n, e[0])) > 0.9995 ? 0 : Math.abs(asmDot(n, e[1])) > 0.9995 ? 1 : -1;
    if (k < 0) continue;
    const at = y => asmDot([w.a[0] + n[0] * y, w.a[1] + n[1] * y, 0], e[k]);
    add(k, at(w.y0 - gap), 1.5);
    add(k, at(w.y1 + gap), 1.5);
    if (w.framed && w.cav && w.cav[1] - w.cav[0] > 2 * r) add(k, at((w.cav[0] + w.cav[1]) / 2), 1.7);
  }
  const m = r + ROUTE.clear;
  const box = (ps, ro, z0, z1) => {
    for (const k of [0, 1]) {
      const v = ps.map(p => asmDot([p[0], p[1], 0], e[k]));
      add(k, Math.min(...v) - ro - m, 3);
      add(k, Math.max(...v) + ro + m, 3);
    }
    add(2, z0 - ro - m, 3);
    add(2, z1 + ro + m, 3);
  };
  for (const o of near.prisms) box(o.poly, 0, o.z0, o.z1);
  for (const o of near.caps) box([o.a, o.b], o.r, Math.min(o.a[2], o.b[2]), Math.max(o.a[2], o.b[2]));
  for (const o of bodies) box([o.a, o.b], o.r, Math.min(o.a[2], o.b[2]), Math.max(o.a[2], o.b[2]));
  const P = cand.map(list => {
    list.sort((p, q) => p.w - q.w || p.off - q.off || p.v - q.v);
    const v = [];
    for (const x of list) {
      if (v.length >= PRESS.max && x.w > 0) break;
      const min = x.w === 0 ? 0.01 : 5;
      if (!v.some(q => Math.abs(q - x.v) < min)) v.push(x.v);
    }
    return v.sort((p, q) => p - q);
  });
  const find = (k, v) => P[k].findIndex(q => Math.abs(q - v) < 0.02);
  return {
    C: P,
    loc,
    P: i => [0, 1, 2].map(k => e[0][k] * P[0][i[0]] + e[1][k] * P[1][i[1]] + e[2][k] * P[2][i[2]]),
    at(p) {
      const i = loc(p).map((v, k) => find(k, v));
      return i.some(v => v < 0) ? null : i;
    },
    ax(u) {
      for (let k = 0; k < 3; k++) {
        const c = asmDot(u, e[k]);
        if (Math.abs(c) > 0.99999) return { k, s: Math.sign(c) };
      }
      return null;
    }
  };
}
/**
 * The way on the lattice from one of the starts to one of the ends: a generator that returns [{ pts, s, e }] (up to `want` ways from different starts, the cheapest first). Every corner is a
 * right angle, the pieces are not shorter than their fittings need. hold — the price of a body in the way: Infinity (never), or a number (to name what stands there).
 */
function* pwWalk(C, J, hold, want) {
  const { S, E, W, near, skip, bodies, r, cc } = J,
    thru = C.R.D.studs(J.d);
  const G = pwLattice(C, J),
    N = G.C.map(c => c.length);
  /** The price of the piece from a to b (points) with the elements sk not judged, or Infinity. */
  const price = (a, b, sk, own) => {
    const L = rtLen(asmSub(b, a)),
      B = { a, b, r, bare: J.d / 2, pipe: true, thru };
    let k = pwDev(
        rwDist(
          [0, 1, 2].map(q => (a[q] + b[q]) / 2),
          W
        ),
        J.beside
      ),
      x = 0;
    for (const h of routeHits(B, near, sk)) {
      if (h.soft) x += h.k === 'face' ? 30 : ROUTE.cut / 4;
      else if (hold === Infinity) return Infinity;
      else x += hold + h.mm;
    }
    for (const q of bodies) {
      if (own && own(q)) continue;
      if (r + q.r - asmSegGap(a, b, q.a, q.b) > 1) {
        if (hold === Infinity) return Infinity;
        x += hold;
      }
    }
    if (Math.abs(a[2] - b[2]) < 1)
      for (const w of near.walls) {
        const y = p => (p[0] - w.a[0]) * w.nn[0] + (p[1] - w.a[1]) * w.nn[1];
        const ya = y(a),
          yb = y(b);
        if (Math.abs(ya - yb) < 1 && ya > w.y0 && ya < w.y1 && a[2] > w.z0 && a[2] < w.z1) k += PRESS.inwall;
      }
    return L * k + x;
  };
  const total = N[0] * N[1] * N[2],
    MUL = [N[1] * N[2], N[2], 1];
  const pack = i => (i[0] * N[1] + i[1]) * N[2] + i[2];
  const open3 = m => [Math.floor(m / MUL[0]), Math.floor(m / N[2]) % N[1], m % N[2]];
  /** The price of the step of the lattice from the point m (packed) along the axis k up; NaN — not asked yet. */
  const memo = new Float64Array(total * 3).fill(NaN);
  const step = (m, k) => {
    let v = memo[m * 3 + k];
    if (v !== v) memo[m * 3 + k] = v = price(G.P(open3(m)), G.P(open3(m + MUL[k])), skip, null);
    return v;
  };
  /** May a fitting stand at the point m (packed): inside a framed wall — not on a stud. */
  const spot = new Map();
  const free = m => {
    if (!near.walls.some(w => w.framed)) return true;
    if (!spot.has(m)) {
      const p = G.P(open3(m));
      spot.set(
        m,
        near.walls.every(w => {
          if (!w.framed || p[2] < w.z0 || p[2] > w.z1) return true;
          const x = (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1],
            y = (p[0] - w.a[0]) * w.nn[0] + (p[1] - w.a[1]) * w.nn[1];
          return y < w.y0 || y > w.y1 || !(w.studs || []).some(s => Math.abs(s - x) < PRESS.stud + J.spot);
        })
      );
    }
    return spot.get(m);
  };
  /** The corners a straight piece from the port q may end at: [{ i, c }] — on the lattice along its direction, not nearer than `min`; sk, own — what is not judged on it. */
  const rays = (q, min, sk, own) => {
    const a = G.ax(q.d),
      out = [];
    if (!a) {
      if (Math.abs(q.d[2]) > 0.01) return out;
      const p = asmAt(q.p, q.d, min),
        i = G.at(p),
        c = i ? price(q.p, p, sk, own) : Infinity;
      return c < Infinity ? [{ i, c }] : [];
    }
    const i = G.at(q.p);
    if (!i) return out;
    let c = 0,
      last = q.p;
    for (let j = i[a.k] + a.s; j >= 0 && j < N[a.k]; j += a.s) {
      const n = i.slice();
      n[a.k] = j;
      const p = G.P(n);
      c += price(last, p, sk, own);
      if (c === Infinity) break;
      last = p;
      if (rtLen(asmSub(p, q.p)) >= min - 0.01 && (hold !== Infinity || free(pack(n)))) out.push({ i: n, c });
    }
    return out;
  };
  const H = rgHeap(),
    Q = [],
    best = new Float64Array(total * 4).fill(Infinity);
  const goal = new Map();
  E.forEach((e, ei) => {
    const a = G.ax(e.d);
    for (const x of rays(e, J.s1(e), skip, null)) {
      const id = pack(x.i);
      if (!goal.has(id)) goal.set(id, []);
      goal.get(id).push({ e: ei, c: x.c + (e.c || 0), ax: a ? a.k : -1, d: e.d });
    }
  });
  // the way left goes along the axes of the lattice: not shorter than the sum of the three distances
  const Eq = E.map(e => G.loc(e.p)),
    left = new Float64Array(total).fill(NaN);
  const heur = m => {
    let v = left[m];
    if (v !== v) {
      const i = open3(m);
      v = Infinity;
      for (const e of Eq)
        v = Math.min(v, Math.abs(G.C[0][i[0]] - e[0]) + Math.abs(G.C[1][i[1]] - e[1]) + Math.abs(G.C[2][i[2]] - e[2]));
      left[m] = v *= PRESS.greedy;
    }
    return v;
  };
  const push = (m, k, c, from, s) => {
    const id = m * 4 + k;
    if (best[id] <= c + 1e-9) return;
    best[id] = c;
    Q.push({ m, k, c, from, s, id });
    H.push(c + heur(m), Q.length - 1);
  };
  const res = [];
  S.forEach((s, si) => {
    const a = G.ax(s.d);
    const sk = s.ent != null ? new Set([...skip, s.ent]) : skip,
      own = s.tee
        ? q => q.ch === s.ch && (q.dir === s.i || (!q.pipe && q.dir === s.i - 1))
        : s.own
          ? q => pwBy(q, s.p)
          : null;
    for (const x of rays(s, J.s0(s), sk, own)) push(pack(x.i), a ? a.k : 3, x.c + (s.c || 0) + PRESS.turn, null, si);
    // the outlet right before the port: no corner at all
    E.forEach((e, ei) => {
      const v = asmSub(e.p, s.p),
        L = asmDot(v, s.d);
      if (
        asmDot(s.d, e.d) > -0.99999 ||
        L < J.straight(s, e) ||
        rtLen(
          asmSub(
            v,
            s.d.map(q => q * L)
          )
        ) > 0.5
      )
        return;
      const c = price(s.p, e.p, sk, own);
      if (c < Infinity) res.push({ pts: [s.p, e.p], s: si, e: ei, c: c + (s.c || 0) + (e.c || 0) });
    });
  });
  const dirs = S.map(s => s.d);
  let pops = 0,
    lim = Infinity;
  while (H.size()) {
    const f = H.top(),
      s = Q[H.pop()];
    if (best[s.id] < s.c - 1e-9) continue;
    if (f > lim || ++pops > PRESS.pops) break;
    if (!(pops % 400)) yield;
    const i = open3(s.m);
    for (const g of goal.get(s.m) || []) {
      // the last piece stands across the one before it
      const across =
        s.k === 3
          ? Math.abs(asmDot(dirs[s.s], g.d)) < 0.01
          : g.ax >= 0
            ? g.ax !== s.k
            : s.k === 2 && Math.abs(g.d[2]) < 0.01;
      if (!across) continue;
      const c = s.c + g.c,
        had = res.find(x => x.s === s.s);
      if (had && had.c <= c) continue;
      const line = [G.P(i), E[g.e].p];
      for (let q = s.from; q; q = q.from) line.unshift(G.P(open3(q.m)));
      if (had) res.splice(res.indexOf(had), 1);
      res.push({ pts: [S[s.s].p, ...line], s: s.s, e: g.e, c });
      if (res.length >= want) lim = Math.min(lim, Math.max(...res.map(x => x.c)));
      else if (want > 1) lim = Math.min(lim, Math.min(...res.map(x => x.c)) * 1.25 + 300);
    }
    for (let k = 0; k < 3; k++) {
      // from an oblique level port only up or down: the lattice has no right angle to it in the plan
      if (k === s.k || (s.k === 3 && k !== 2)) continue;
      for (const sg of [1, -1]) {
        let c = s.c + PRESS.turn,
          m = s.m;
        const v0 = G.C[k][i[k]];
        for (let j = i[k] + sg; j >= 0 && j < N[k]; j += sg) {
          c += step(sg < 0 ? m - MUL[k] : m, k);
          if (c === Infinity) break;
          m += sg * MUL[k];
          if (Math.abs(G.C[k][j] - v0) >= cc - 0.01 && (hold !== Infinity || free(m))) push(m, k, c, s, s.s);
        }
      }
    }
  }
  return res.sort((a, b) => a.c - b.c || a.s - b.s).slice(0, want);
}

/* ---- the other ways ---- */
/** The lengths of the pieces along the directions U that lead from A to B and are the nearest to `est`, none under `min`: an array or null. */
function pwClose(A, B, U, est, min) {
  const n = U.length,
    held = new Set();
  let L = est.slice();
  for (let it = 0; it <= n; it++) {
    const free = U.map((_, i) => i).filter(i => !held.has(i));
    const r = asmSub(B, A);
    L = est.map((v, i) => (held.has(i) ? min[i] : v));
    U.forEach((u, i) => [0, 1, 2].forEach(k => (r[k] -= u[k] * L[i])));
    // the least change: L += Uᵀ(U Uᵀ)⁻¹ r with a small weight for the directions the pieces do not have
    const M = [0, 1, 2].map(a => [0, 1, 2].map(b => free.reduce((s, i) => s + U[i][a] * U[i][b], a === b ? 1e-9 : 0)));
    const det = asmDot(M[0], asmCross(M[1], M[2]));
    if (Math.abs(det) < 1e-24) return null;
    const x = [asmCross(M[1], M[2]), asmCross(M[2], M[0]), asmCross(M[0], M[1])];
    const y = [0, 1, 2].map(k => (x[0][k] * r[0] + x[1][k] * r[1] + x[2][k] * r[2]) / det);
    for (const i of free) L[i] += asmDot(U[i], y);
    const bad = free.filter(i => L[i] < min[i] - 0.01);
    if (!bad.length) break;
    bad.forEach(i => held.add(i));
  }
  const e = U.reduce((p, u, i) => asmAt(p, u, L[i]), A);
  return rtLen(asmSub(e, B)) < 0.05 && L.every((v, i) => v >= min[i] - 0.02) ? L : null;
}
/** The points of the way from A by the directions U and the lengths L; the last one is B itself. */
const pwPts = (A, B, U, L) => {
  const pts = [A];
  U.forEach((u, i) => pts.push(asmAt(pts[i], u, L[i])));
  pts[pts.length - 1] = B;
  return pts;
};
/** The ways with turns of 45° along the line drawn, when it goes aslant: the directions of its pieces taken to the steps of 45° from the walls. */
function pwSlant(J, s, e) {
  const { W, base } = J,
    pts = rtSimplify(W, 60).map(i => W[i]);
  const dirs = [],
    est = [];
  let aslant = false;
  const put = (u, L) => {
    const n = dirs.length;
    if (n && rtAngle(dirs[n - 1], u) < 1) est[n - 1] += L;
    else {
      dirs.push(u);
      est.push(L);
    }
  };
  put(s.d, J.s0(s));
  for (let i = 0; i + 1 < pts.length; i++) {
    const v = asmSub(pts[i + 1], pts[i]),
      L = rtLen(v);
    if (L < 60) continue;
    const el = Math.round((Math.atan2(v[2], Math.hypot(v[0], v[1])) * 4) / Math.PI) * 45;
    const az = ((base + Math.round((rtAz(v) - base) / 45) * 45) * Math.PI) / 180,
      c = Math.cos((el * Math.PI) / 180);
    const u =
      Math.abs(el) === 90
        ? [0, 0, Math.sign(el)]
        : [Math.cos(az) * c, Math.sin(az) * c, Math.sin((el * Math.PI) / 180)];
    if (Math.abs(el) === 45 || (!el && Math.round((rtAz(v) - base) / 45) % 2)) aslant = true;
    put(u, L);
  }
  const n0 = dirs.length;
  put(
    e.d.map(v => -v),
    J.s1(e)
  );
  const whole = dirs.length === n0;
  if (!aslant || dirs.length > 9 || dirs.length < 2) return [];
  for (let i = 0; i + 1 < dirs.length; i++) if (rtAngle(dirs[i], dirs[i + 1]) > 91) return [];
  // the line begins and ends at the fittings, not at the ports drawn to: the pieces next to them take the difference, the rest stays where it is drawn
  const n = dirs.length,
    A = asmAt(s.p, s.d, J.s0(s)),
    last = pts[pts.length - 1];
  if (n > 3) {
    est[1] += asmDot(asmSub(pts[0], A), dirs[1]);
    if (whole) est[n - 1] = asmDot(asmSub(e.p, last), dirs[n - 1]) + est[n - 1] - J.s1(e);
    else est[n - 2] += asmDot(asmSub(asmAt(e.p, e.d, J.s1(e)), last), dirs[n - 2]);
  }
  const min = dirs.map((_, i) => (i === 0 ? J.s0(s) : i === dirs.length - 1 ? J.s1(e) : J.cc));
  const out = [];
  // the first piece longer: past the body of what the line begins at
  for (const more of [0, 60, 120]) {
    const m = min.map((v, i) => v + (i ? 0 : more)),
      L = pwClose(
        s.p,
        e.p,
        dirs,
        est.map((v, i) => Math.max(v, m[i])),
        m
      );
    if (L) out.push(pwPts(s.p, e.p, dirs, L));
  }
  return out;
}
/** Two ports that look at one another a little aside: the way with a slanted piece between them (the angles of the fittings, or of a bend of the pipe). */
function pwAside(R, J, s, e) {
  if (asmDot(s.d, e.d) > -0.9999) return [];
  const v = asmSub(e.p, s.p),
    T = asmDot(v, s.d),
    w = asmSub(
      v,
      s.d.map(q => q * T)
    ),
    h = rtLen(w),
    out = [];
  if (h < 0.5 || h > 400 || T < 20) return out;
  for (const a of [45, 30, 15]) {
    const t = pwTurn(R, J.d, a, false);
    if (!t) continue;
    const m = h / Math.tan((a * Math.PI) / 180),
      x = (T - m) / 2;
    if (x < 1) continue;
    const A = asmAt(s.p, s.d, x);
    out.push([s.p, A, asmAt(asmAt(A, w, 1), s.d, m), e.p]);
  }
  return out;
}
/** The line as it is drawn, its first and last pieces along the ports: for a pipe that is bent by any angle. */
function pwDrawn(J, s, e) {
  const pts = rtSimplify(J.W, 60).map(i => J.W[i]);
  return [[s.p, asmAt(s.p, s.d, J.s0(s) + 40), ...pts.slice(1, -1), asmAt(e.p, e.d, J.s1(e) + 40), e.p]];
}

/* ---- the search of a chain ---- */
/**
 * The candidates of a chain under pressure, as rwSearch gives them: { list: [cand], why }. starts, leaf — the ports (a port with `raw` gets its fittings from the series: D.ends), par — the
 * line it joins, wide — other starts than the ones taken at first.
 */
export function* pwSearch(C, ch, rd, starts, leaf, st, zmax, memo, par, wide) {
  const { R, o, out, env } = C,
    D = R.D;
  const dns = ch.edges.map(e => C.dn.get(e)),
    da = dns[0],
    db = dns[dns.length - 1],
    d = Math.max(...dns);
  const fail = (code, msg, hint, x = {}) => ({
    list: [],
    why: { code, edges: [ch.edges[ch.edges.length - 1]], p: leaf.p, msg, hint, ...x }
  });
  if (!da || !db)
    return fail(
      'dn',
      `«${leaf.n || 'Вывод'}»: диаметр Ø${leaf.dn} в серии не найден`,
      `в серии есть Ø${D.dns().join(', ')}`
    );
  /** The joints of a port with a pipe Ø x. */
  const ends = (q, x) => {
    if (!q.raw) return { list: [q] };
    const r = D.ends(q, x);
    return { ...r, list: (r.list || []).map(v => ({ ...q, ...v, ent: q.ent, raw: null })) };
  };
  let S = [];
  for (const s of starts) {
    const r = ends(s, da);
    if (!r.list.length) return fail('dn', r.err, r.hint || '', { edges: [ch.edges[0]], p: s.p });
    S.push(...r.list);
  }
  const re = ends(leaf, db);
  if (!re.list.length) return fail('dn', re.err, re.hint || '');
  const E = re.list.filter(e => pwRoom(D, db, e.dn) < Infinity);
  S = S.filter(s => pwRoom(D, s.dn || da, da) < Infinity);
  if (!E.length || !S.length)
    return fail(
      'dn',
      `В серии нет перехода с Ø${E.length ? S[0] && S[0].dn : re.list[0].dn} на Ø${E.length ? da : db}`,
      'задайте диаметр отрезка вручную'
    );
  // the places of a branch along its line, one by one: the junction drawn first, then those before the outlet
  S = S.flatMap(s => {
    if (!s.t) return [s];
    const at = (want, c) => {
      const q = (s.ts || [s.t])
        .slice()
        .sort((x, y) => Math.max(x[0] - want, want - x[1], 0) - Math.max(y[0] - want, want - y[1], 0))[0];
      return { t: Math.max(q[0], Math.min(q[1], want)), c };
    };
    const list = [at(s.t0, 0), ...E.slice(0, 2).map(e => at(asmDot(asmSub(e.p, s.p), s.u), 0))];
    if (wide) list.push(at(s.t0 - 200, 0), at(s.t0 + 200, 0));
    const seen = [];
    return list
      .filter(x => !seen.some(q => Math.abs(q - x.t) < 5) && seen.push(x.t))
      .map(x => ({ ...s, at: x.t, base: s.p, p: asmAt(s.p, s.u, x.t), c: (s.c || 0) + Math.abs(x.t - s.t0) * 0.6 }));
  });
  const W = (ch.way || ch.Q).filter((p, i, a) => !i || rtLen(asmSub(p, a[i - 1])) > 1);
  if (W.length < 2) W.push(E[0].p);
  const g90 = (pwTurn(R, d, 90, false) || { leg: 0 }).leg,
    lmin = D.lmin(d),
    r = d / 2 + D.over(d);
  const skip = new Set([...(o.skip || []), leaf.ent, leaf.host]);
  const near = rwNear(C, [...W, S[0].p, E[0].p]);
  const J = {
    S,
    E,
    W,
    d,
    r,
    near,
    skip,
    beside: !!ch.way,
    bodies: st.bodies,
    cc: 2 * g90 + lmin,
    spot: r + g90,
    s0: s => g90 + pwRoom(D, s.dn || da, da),
    s1: e => g90 + pwRoom(D, db, e.dn),
    straight: (s, e) => (da !== db ? pwRoom(D, da, db) : 0) + Math.max(pwRoom(D, s.dn || da, da), pwRoom(D, db, e.dn))
  };
  J.base = pwBase(env, S, E, W);
  const list = [],
    stat = { clash: null };
  const bent = o.turns === 'auto';
  /** Lays the way pts from the start s to the end e and judges it: a candidate of the list, or nothing. */
  const take = (pts, s, e) => {
    const lay = pwLay(R, pts, d, bent, pwRoom(D, s.dn || da, da), pwRoom(D, db, e.dn));
    if (!lay) return null;
    const k = pwCost(pts, W, !!ch.way);
    const c = {
      T: { pipe: lay.seg.map(q => rtLen(asmSub(q.b, q.a)) > 1), el: lay.el },
      f: { lay, x: { t: s.at || 0 } },
      red: { list: [] },
      start: s,
      end: e,
      pts,
      cost: k.cost + (s.c || 0) + (e.c || 0),
      shift: k.far,
      farP: k.p,
      memo: { pts, s: s.id || '', at: s.at, e: e.id || '' }
    };
    c.bodies = pwBodies(R, lay, d);
    Object.assign(c, rwBodyHits(c, near, skip, st.bodies, 0));
    c.cost += c.soft.reduce((q, x) => q + (x.k === 'face' ? 24 : ROUTE.cut / 4), 0);
    if (c.hard.length) {
      if (!stat.clash || c.hard[0].mm < stat.clash.mm) stat.clash = c.hard[0];
      return null;
    }
    if (!list.some(x => Math.abs(x.cost - c.cost) < 1 && x.start === s && x.end === e)) list.push(c);
    return c;
  };
  // the way laid before with the same input is taken when it still holds
  if (memo && memo.pts) {
    const s = S.find(x => (x.id || '') === memo.s && rtLen(asmSub(x.p, memo.pts[0])) < 0.05),
      e = E.find(x => (x.id || '') === memo.e && rtLen(asmSub(x.p, memo.pts[memo.pts.length - 1])) < 0.05);
    if (s && e && take(memo.pts, s, e)) return { list };
  }
  const ways = yield* pwWalk(C, J, Infinity, wide ? 6 : 3);
  for (const w of ways) take(w.pts, S[w.s], E[w.e]);
  for (const s of S.slice(0, 8))
    for (const e of E) for (const p of [...pwSlant(J, s, e), ...pwAside(R, J, s, e)]) take(p, s, e);
  if (!list.length && D.bend(d, 30)) for (const s of S.slice(0, 4)) for (const e of E) take(pwDrawn(J, s, e)[0], s, e);
  out.tries++;
  list.sort((a, b) => a.cost - b.cost);
  if (list.length) return { list };
  // nothing has come: what stands in the way of the shortest one, or no place for the fittings
  const hard = yield* pwWalk(C, J, PRESS.block, 1);
  for (const w of hard) take(w.pts, S[w.s], E[w.e]);
  if (stat.clash) {
    const h = stat.clash,
      p = [0, 1, 2].map(k => (h.b.a[k] + h.b.b[k]) / 2);
    const nm = h.k === 'cap' && /эскиз/.test(h.n) ? 'соседнюю линию эскиза' : `«${h.n}»`;
    return fail(
      'clash',
      h.k === 'stud' && D.studs(d)
        ? `«${leaf.n || 'Вывод'}»: поворот Ø${d} внутри каркасной стены попадает на стойку`
        : h.k === 'stud'
          ? `Труба Ø${d} идёт вдоль каркасной стены сквозь стойки: можно только до Ø20`
          : `«${leaf.n || 'Вывод'}»: труба Ø${d} попадает в ${nm} на ${rwMm(h.mm)} мм, обхода рядом нет`,
      h.k === 'stud'
        ? 'проведите линию перед стеной или по полу'
        : 'проведите линию в обход или отодвиньте препятствие',
      { edges: [rwEdgeAt(ch, p)], p, mm: h.mm, what: h.n, obj: h.o && h.o.id }
    );
  }
  const have = rtLen(asmSub(S[0].p, E[0].p));
  return fail(
    'short',
    `«${leaf.n || 'Вывод'}»: между ${S[0].tee ? 'врезкой' : 'портом источника'} и выводом ${rwMm(have)} мм, поворотам Ø${d} нужно не меньше ${rwMm(J.cc)} мм на сторону`,
    'раздвиньте повороты: ведите линию длиннее',
    { mm: Math.max(0, J.cc - have), need: J.cc }
  );
}

/* ---- the branches ---- */
/** The tees the branch k may leave the line `me` by, near the junction Pj: the starts for the chain (as rwTees), the nearest and the simplest ones first. */
export function pwTees(C, me, k, Pj) {
  const { R } = C,
    { ch, c } = me,
    lay = c.f.lay;
  const ord = pwOrder(C, ch),
    n = ord.findIndex(x => x.k === k),
    { up, thru } = ord[n],
    b = C.dn.get(k.ch.edges[0]),
    lmin = R.D.lmin(ch.d);
  const Q = k.ch.way || k.ch.Q,
    far = Q.find((p, i) => i && rtLen(asmSub(p, Pj)) > 150) || Q[Q.length - 1],
    go = asmUnit(asmSub(far, Pj));
  /** Is the place (segment i, t) between the tees of the branches before and after this one. */
  const between = (i, t) =>
    me.tees.every(q => {
      const m = ord.findIndex(x => 't' + x.k.ch.leaf === q.id),
        after = q.i > i || (q.i === i && q.t > t);
      return m < n ? !after : after;
    });
  const out = [];
  const tees = R.tees(up, b, thru);
  lay.seg.forEach((s, i) => {
    if (!c.T.pipe[i]) return;
    const u = lay.U[i];
    const tj = asmDot(asmSub(Pj, s.a), u),
      L = rtLen(asmSub(s.b, s.a)),
      off = rwDist(Pj, [s.a, s.b]);
    const v = asmUnit(Math.abs(u[2]) > 0.7 ? [1, 0, 0] : [-u[1], u[0], 0]);
    let w1 = v;
    if (Math.abs(u[2]) > 0.7) {
      // round an upright pipe: along the walls
      const a = (pwBase(C.env, [], [], [Pj]) * Math.PI) / 180;
      w1 = [Math.cos(a), Math.sin(a), 0];
    }
    const w2 = asmUnit(asmCross(u, w1));
    for (const [ti, tee] of tees.entries())
      for (const [wi, w] of [w1, w1.map(x => -x), w2, w2.map(x => -x)].entries()) {
        const pt = routePart(R.kit, tee.item, 'x', tee.in, [0, 0, 0], u, tee.br, w),
          q = R.kit.ports(pt).find(x => x.id === tee.br);
        const ts = [];
        for (const sp of me.spans[i]) {
          const lo = sp.a + lmin,
            // after a tee that keeps the diameter a reducer may be needed
            hi = sp.b - tee.len - (tee.thruDn === thru ? lmin : pwRoom(R.D, up, thru));
          if (hi >= lo && (between(i, lo) || between(i, hi))) ts.push([lo, hi]);
        }
        if (!ts.length) continue;
        const t0 = Math.max(0, Math.min(L, tj - asmDot(q.p, u)));
        ts.sort((x, y) => Math.max(x[0] - t0, t0 - x[1], 0) - Math.max(y[0] - t0, t0 - y[1], 0));
        out.push({
          id: `${i}:${ti}:${wi}`,
          p: asmAt(s.a, q.p, 1),
          d: q.d,
          dn: q.pd,
          u,
          t: ts[0],
          ts: ts.slice(0, 3),
          t0,
          i,
          tee,
          w,
          ch,
          n: 'ответвление',
          c: 60 * (1 - asmDot(q.d, go)) + ti * 40 + Math.min(900, off) * 0.8
        });
      }
  });
  return out.sort((p, q) => p.c - q.c).slice(0, 8);
}

/* ---- the parts ---- */
/**
 * The parts of the laid chain `me` (a pressure line): the fittings of its ends, the pipes with the tees in them, the elbows and the bends, the reducers where the diameter changes. Returns { parts, links, ext }
 * or null when a reducer has no place.
 */
export function pwBuild(C, me) {
  const { R } = C,
    D = R.D,
    { ch, c } = me,
    lay = c.f.lay,
    pts = c.pts;
  const parts = [],
    links = [],
    ext = [];
  let n = 0,
    prev = null,
    first = null;
  const id = k => `${ch.id}_${k}${n++}`;
  const up = u => (Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
  const put = (item, k, inId, P, u, outId, to) => {
    const pt = routePart(R.kit, item, id(k), inId, P, u, outId, to || up(u));
    pt.sk = rwEdgeAt(ch, P);
    parts.push(pt);
    if (prev) links.push({ a: { part: pt.id, port: inId }, b: prev });
    else first = { part: pt.id, port: inId };
    prev = { part: pt.id, port: outId };
    return R.kit.ports(pt).find(q => q.id === outId).p;
  };
  /** The pipe Ø d from A to B along u: one piece, or sticks with the couplings of the series between them. */
  const pipe = (A, B, u, d) => {
    const L = asmDot(asmSub(B, A), u);
    if (L < 1) return;
    const J = R.Y.joinOf(d),
      cl = J ? R.span(J) : 0;
    const lens = routeCut(R.Y, d, L + cl, cl, D.lmin(d) + cl);
    let P = A;
    lens.forEach((x, i) => {
      const len = x - cl,
        stock = R.Y.stock(d)
          .filter(q => q >= len - 0.01)
          .sort((p, q) => p - q)[0];
      const it = R.Y.pipeOf(d, len, stock);
      if (D.over(d)) it.prm.ins = D.over(d);
      P = put(it, 'p', 'a', P, u, 'b');
      if (i < lens.length - 1) P = put(J, 'c', J.a, P, u, J.b);
    });
  };
  const ord = pwOrder(C, ch),
    db = C.dn.get(ch.edges[ch.edges.length - 1]);
  const S = c.start,
    E = c.end;
  // the diameter now, the one the line has to have here
  let d = S.dn || C.dn.get(ch.edges[0]),
    want = C.dn.get(ch.edges[0]);
  let P = pts[0];
  /** A straight stretch along u to the place B(d) of the next fitting; must — the diameter has to be `want` there; late — the change stands at its end. */
  const run = (u, B, must, late) => {
    const m = d !== want ? D.red(d, want) : null;
    if (d !== want && !m) return false;
    if (m) {
      const to = B(want),
        L = asmDot(asmSub(to, P), u),
        a = D.lmin(d),
        b = D.lmin(want);
      if (L >= a + m.len + b - 0.05) {
        const s = late ? L - b - m.len : a,
          Q = asmAt(P, u, s);
        pipe(P, Q, u, d);
        P = put(m.item, 'r', m.inn, Q, u, m.out);
        d = want;
        pipe(P, to, u, d);
        P = to;
        return true;
      }
      if (must) return false;
    }
    const to = B(d);
    pipe(P, to, u, d);
    P = to;
    return true;
  };
  for (let i = 0; i < lay.seg.length; i++) {
    const u = lay.U[i],
      A0 = lay.seg[i].a;
    for (const q of me.tees.filter(x => x.i === i).sort((a, b) => a.t - b.t)) {
      const at = asmAt(A0, u, q.t);
      if (!run(u, () => at, true)) return null;
      const pt = routePart(R.kit, q.tee.item, q.id, q.tee.in, at, u, q.tee.br, q.w);
      pt.sk = rwEdgeAt(ch, at);
      parts.push(pt);
      if (prev) links.push({ a: { part: pt.id, port: q.tee.in }, b: prev });
      else first = { part: pt.id, port: q.tee.in };
      prev = { part: pt.id, port: q.tee.thru };
      P = asmAt(at, u, q.tee.len);
      d = q.tee.thruDn;
      const o = ord.find(x => 't' + x.k.ch.leaf === q.id);
      want = o ? o.thru : d;
    }
    const b = lay.bend[i];
    if (!b) break;
    const turn = x => (b.t.bend ? pwTurn(R, x, b.th, true) : pwTurn(R, x, b.th, false));
    if (!run(u, x => asmAt(b.c, u, -turn(x).leg), false)) return null;
    const t = turn(d),
      ps = R.probe(t.item);
    P = put(t.item, t.bend ? 'b' : 'e', ps[0].id, P, u, ps[1].id, b.w2);
    if (t.bend && D.over(d)) parts[parts.length - 1].prm.ins = D.over(d);
  }
  const u = lay.U[lay.U.length - 1],
    end = pts[pts.length - 1];
  if (want !== db) want = db;
  if (E.dn && E.dn !== want) {
    // the change before the outlet: first to the diameter of the segment, then to that of the port
    if (d !== want) return null;
    want = E.dn;
  }
  if (!run(u, () => end, true, true)) return null;
  // the ends: the fittings of the ports, a tee of the line, a port of the same series
  const tie = (ref, q) => {
    for (const x of q.parts || []) parts.push({ ...x, sk: ch.edges[q === E ? ch.edges.length - 1 : 0] });
    for (const x of q.ext || []) ext.push(x);
    if (q.own) links.push({ a: ref, b: { ...q.own } });
    else if (q.ent != null && !q.free) ext.push({ ...ref, to: { ent: q.ent, port: q.port } });
  };
  if (S.tee) links.push({ a: first, b: { part: 't' + ch.leaf, port: S.tee.br } });
  else if (!S.free) tie(first, S);
  if (!E.free) tie({ ...prev }, E);
  return { parts, links, ext };
}
