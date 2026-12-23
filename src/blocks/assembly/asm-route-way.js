/**
 * blocks/assembly/asm-route-way
 *
 * One chain of a sketched route («Собрать», asm-route.js): the search of its way among what stands on the level. rwSearch tries the templates of the line drawn (asm-route-fit.js),
 * judges every candidate by the obstacles (routeHits), moves the way aside; rwTees — the places of a branch on the line laid before; the small geometry of the drawn line.
 * Every function takes the context C of a solution: { R (the series), env, o (the options), out (the answer), node (Map of the nodes) }. No document, no DOM, no 3D.
 */
import { D2R } from '../../core/env.js';
import { asmAt, asmCross, asmDot, asmSegGap, asmSub, asmUnit } from './asm-core.js';
import {
  azDiff,
  chainDeflection,
  chainTemplates,
  fitChain,
  rtAz,
  rtLen,
  rtSegDist,
  templateRise
} from './asm-route-fit.js';
import { rgGuide } from './asm-route-guide.js';
import { ROUTE, routeHits, routePart, rtInside } from './asm-route-parts.js';
import { rwReason, rwTooLow } from './asm-route-why.js';

/** The distance from the point p to the polyline Q. */
export function rwDist(p, Q) {
  let m = Infinity;
  for (let i = 0; i + 1 < Q.length; i++) m = Math.min(m, rtSegDist(p, Q[i], Q[i + 1]));
  return Q.length === 1 ? rtLen(asmSub(p, Q[0])) : m;
}

/** The nearest point of the polyline Q to p. */
export function rwNearOn(p, Q) {
  let best = Q[0],
    bd = Infinity;
  for (let i = 0; i + 1 < Q.length; i++) {
    const v = asmSub(Q[i + 1], Q[i]),
      l2 = asmDot(v, v) || 1;
    const q = asmAt(Q[i], v, Math.max(0, Math.min(1, asmDot(asmSub(p, Q[i]), v) / l2)));
    const d = rtLen(asmSub(p, q));
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

/** The segment of the sketch of the chain nearest to the point p. */
export function rwEdgeAt(ch, p) {
  let bi = 0,
    bd = Infinity;
  for (let i = 0; i + 1 < ch.Q.length; i++) {
    const d = rtSegDist(p, ch.Q[i], ch.Q[i + 1]);
    if (d < bd - 1e-6) {
      bd = d;
      bi = i;
    }
  }
  return ch.edges[bi];
}

/** The places along the line `me` where a branch of the chain ch may leave it, for the ways round: at 45° to both sides, wherever a tee fits: [{ p, dir, z, c }]. */
function rwSources(C, me, ch, leaf) {
  const { R } = C;
  const lay = me.c.f.lay,
    bd = rwTeeDn(C, me.ch.d, ch.d),
    tee = R.tees(me.ch.d, bd).find(t => t.level),
    out = [];
  if (!tee) return out;
  lay.seg.forEach((s, i) => {
    const u = lay.U[i];
    if (!me.c.T.pipe[i] || Math.abs(u[2]) > 0.3) return;
    for (const sp of me.spans[i])
      for (let t = sp.a + tee.len / 2; t <= sp.b - tee.len / 2; t += 60) {
        const p = asmAt(s.a, u, t);
        if (p[2] > leaf.p[2]) continue;
        for (const q of [1, -1]) {
          const c = Math.SQRT1_2;
          out.push({
            p,
            dir: [c * (u[0] - q * u[1]), c * (u[1] + q * u[0]), 0],
            z: p[2] + 3,
            c: rwDist(p, ch.Q.slice(0, 1)) * 0.2
          });
        }
      }
  });
  return out;
}

/** The distance from t to the interval p. */
function rwGap(p, t) {
  return Math.max(p[0] - t, t - p[1], 0) + (p[1] - p[0] < 0.01 ? 25 : 0);
}

/** The drawn points of the chain lowered so that the lines that join it can fall to it (zmax: [{ at (a node), z }]), and what follows them down the flow. */
function rwLowered(C, ch, zmax) {
  const { R } = C;
  const Q = ch.Q.map(p => p.slice());
  if (!R.D.gravity || !zmax.length || Q.length !== ch.nodes.length) return Q;
  let cap = Infinity;
  for (let i = Q.length - 2; i >= 0; i--) {
    if (cap < Infinity) cap -= R.D.smin(ch.d) * Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]);
    for (const z of zmax) if (z.at === ch.nodes[i]) cap = Math.min(cap, z.z - 12);
    Q[i][2] = Math.min(Q[i][2], cap);
  }
  return Q;
}

/** The azimuths (modulo 45°) of the walls near the line and of its two ports. */
function rwBases(C, ch, starts, leaf) {
  const { env } = C;
  const out = [];
  const add = a => {
    const m = ((a % 45) + 45) % 45;
    if (!out.some(x => Math.min(Math.abs(x - m), 45 - Math.abs(x - m)) < 1)) out.push(m);
  };
  for (const d of [starts[0].u || starts[0].d, leaf.d]) if (Math.abs(d[2]) < 0.7) add(rtAz(d));
  for (const w of env.walls || []) {
    const near = ch.Q.some(p => {
      const x = (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1],
        y = (p[0] - w.a[0]) * w.nn[0] + (p[1] - w.a[1]) * w.nn[1];
      return x > -300 && x < w.L + 300 && Math.abs(y) < 700;
    });
    if (near) add(rtAz([w.u[0], w.u[1], 0]));
  }
  return out.slice(0, 3);
}

/**
 * The planes a drawn segment a–b has to lie on: along a wall — in front of its face at the distance of the clamp of the series, inside it — within the cavity (or
 * the body) of the wall; near the floor — a pipe on the floor. vert — a vertical segment (it stands at the wall).
 */
function rwPlane(C, d, a, b, vert) {
  const { R, env } = C;
  const res = [];
  let bw = null;
  for (const w of env.walls || []) {
    const loc = p => [
      (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1],
      (p[0] - w.a[0]) * w.nn[0] + (p[1] - w.a[1]) * w.nn[1]
    ];
    const A = loc(a),
      B = loc(b);
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (!vert && (L < 60 || Math.abs(B[1] - A[1]) > L * 0.45)) continue;
    const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2],
      z = (a[2] + b[2]) / 2;
    if (m[0] < -20 || m[0] > w.L + 20 || z > w.z1 || z < w.z0 - 100) continue;
    // both ends in an opening of the wall: there is no wall
    const y = m[1];
    const out = Math.max(w.y0 - y, y - w.y1);
    if (out > ROUTE.wall) continue;
    if (!bw || out < bw.out) bw = { w, y, out };
  }
  if (bw) {
    const { w, y, out } = bw;
    const side = y > (w.y0 + w.y1) / 2 ? 1 : -1;
    const r = d / 2;
    const cav = w.framed && w.cav ? w.cav : [w.y0 + 5, w.y1 - 5];
    let v = null;
    if (out <= -8 && cav[1] - cav[0] >= 2 * r && !(w.framed && !vert))
      v = Math.max(cav[0] + r, Math.min(cav[1] - r, y));
    else if (out > -8 || w.framed || cav[1] - cav[0] < 2 * r) v = side > 0 ? w.y1 + R.D.gap(d) : w.y0 - R.D.gap(d);
    if (v != null) res.push({ n: [w.nn[0], w.nn[1], 0], v: v + w.a[0] * w.nn[0] + w.a[1] * w.nn[1], w: 1 / 16 });
  }
  return res;
}

/** The obstacles near the line Q only: the search asks them thousands of times. */
export function rwNear(C, Q) {
  const { env } = C;
  const M = 1300,
    lo = [0, 1].map(k => Math.min(...Q.map(p => p[k])) - M),
    hi = [0, 1].map(k => Math.max(...Q.map(p => p[k])) + M);
  const inBox = ps =>
    [0, 1].every(k => Math.max(...ps.map(p => p[k])) > lo[k] && Math.min(...ps.map(p => p[k])) < hi[k]);
  const hull = env.hull && [Q[0], Q[Q.length - 1]].every(p => rtInside(p, env.hull)) ? env.hull : null;
  return {
    hull,
    slab: env.slab,
    prisms: (env.prisms || []).filter(o => inBox(o.poly)),
    caps: (env.caps || []).filter(o => inBox([o.a, o.b])),
    walls: (env.walls || []).filter(w => inBox([w.a, [w.a[0] + w.u[0] * w.L, w.a[1] + w.u[1] * w.L]]))
  };
}

/** The reducers from the socket of the start s to the line of DN d: { items, p, d (the seat and the direction after them), parts(id) } or null. */
function rwRed(C, s, d) {
  const { R } = C;
  const items = R.D.reducers(s.dn, d);
  if (!items) return null;
  let p = s.p;
  const list = [];
  for (const it of items) {
    const [a, b] = R.probe(it);
    const pt = routePart(R.kit, it, 'r', a.id, p, s.d, b.id, Math.abs(s.d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
    const q = R.kit.ports(pt).find(x => x.id === b.id);
    list.push({ it, a: a.id, b: b.id, p });
    p = q.p;
  }
  return { list, p, d: s.d };
}

/** The bodies of a laid chain: capsules { a, b, r, pipe, dir (the number of its direction), i (the number of the part from the start) }. */
function rwBodies(C, c, d) {
  const { R } = C;
  const out = [],
    lay = c.f.lay;
  const rd = R.dn(d),
    stop = (rd.lmin - rd.dl) / 2;
  let i = c.red.list.length ? 1 : 0;
  lay.seg.forEach((s, k) => {
    if (c.T.pipe[k])
      // the pipe and its socket: it reaches over the seat to its mouth and is wider than the pipe
      // (the one on the outlet itself stands where the outlet does: it is not judged)
      (out.push(
        { a: s.a, b: s.b, r: d / 2, pipe: true, dir: k, i },
        ...(k < lay.seg.length - 1 ? [{ a: s.b, b: asmAt(s.b, lay.U[k], stop), r: d / 2 + 7, dir: k, i }] : [])
      ),
        i++);
    const b = lay.bend[k];
    if (b) {
      out.push({ a: b.a, b: b.c, r: d / 2, dir: k, i }, { a: b.c, b: b.b, r: d / 2 + 7, dir: k, i });
      i++;
    }
  });
  return out;
}

/**
 * What the bodies of the candidate c go into: { hard, soft } — the lists of routeHits (the deepest first) with the body b, by the obstacles `near` (but the ids skip), by the lines
 * laid before (laid) and by the chain itself. sock — how much wider than its pipe a line may be at any place (the socket of a cut or of a tee), mm.
 */
export function rwBodyHits(c, near, skip, laid, sock) {
  const hard = [],
    soft = [];
  const wide = q => (q.pipe ? q.r + sock : q.r);
  for (const b of c.bodies) {
    const sk = b.i <= 1 && c.start.ent != null ? new Set([...skip, c.start.ent]) : skip;
    const hs = routeHits(b, near, sk);
    for (const x of hs) {
      // the fittings at the ports of a fixture stand in the wall it hangs on
      if ((x.k === 'board' || x.k === 'face') && !b.pipe) continue;
      (x.soft ? soft : hard).push({ ...x, b });
    }
    // the lines laid before
    for (const q of laid) {
      // the first part of a branch stands at the tee: the pieces of the line beside the tee are its neighbours
      if (b.i <= 0 && q.ch === c.start.ch && (q.dir === c.start.i || (!q.pipe && q.dir === c.start.i - 1))) continue;
      // a line under pressure that goes on from a part set by hand: the piece before that part
      if (c.pts && b.i <= 1 && c.start.own && Math.min(...[q.a, q.b].map(p => rtLen(asmSub(p, c.start.p)))) < 60)
        continue;
      const deep = wide(b) + wide(q) - asmSegGap(b.a, b.b, q.a, q.b);
      if (deep > ROUTE.clash)
        hard.push({ k: 'cap', n: 'Соседняя линия эскиза', mm: deep, o: { a: q.a, b: q.b, r: q.r }, b });
    }
  }
  // the chain with itself
  for (let i = 0; i < c.bodies.length; i++)
    for (let j = i + 1; j < c.bodies.length; j++) {
      const A = c.bodies[i],
        B = c.bodies[j];
      if (Math.abs(A.i - B.i) <= 2) continue;
      const deep = wide(A) + wide(B) - asmSegGap(A.a, A.b, B.a, B.b);
      if (deep > ROUTE.clash) hard.push({ k: 'self', n: 'Своя линия', mm: deep, o: {}, b: B });
    }
  hard.sort((a, b) => b.mm - a.mm);
  return { hard, soft };
}

/** The DN of the branch of a tee on the line d for a chain of DN b: the same one, or the next one the series has a tee for. */
export function rwTeeDn(C, d, b) {
  const { R } = C;
  if (R.D.tees(d, b).length) return b;
  return R.D.dns().find(x => x > b && x <= d && R.D.tees(d, x).length && R.D.reducers(x, b)) || b;
}

/** The tees a chain k may join the line `me` by, near the junction Pj: the starts for layChain, the nearest and the usual ones first. */
export function rwTees(C, me, k, Pj) {
  const { R, node } = C;
  const { ch, c } = me,
    lay = c.f.lay,
    rd = R.dn(ch.d);
  const bd = rwTeeDn(C, ch.d, k.ch.d);
  const tees = R.tees(ch.d, bd);
  // the way the branch goes on from the junction
  const Q = k.ch.Q;
  let far = Q[Q.length - 1];
  for (const p of Q.slice(1))
    if (rtLen(asmSub(p, Pj)) > 180) {
      far = p;
      break;
    }
  const go = asmSub(far, Pj);
  const out = [];
  lay.seg.forEach((s, i) => {
    if (!c.T.pipe[i]) return;
    const u = lay.U[i],
      vert = Math.abs(u[2]) > 0.7;
    const tj = asmDot(asmSub(Pj, s.a), u),
      L = rtLen(asmSub(s.b, s.a));
    const off = rtSegDist(Pj, s.a, s.b);
    const wants = [];
    if (vert) {
      // round a vertical pipe: to the side of the branch
      const az = rtAz(go);
      for (const b of [0, 1]) {
        const base = rwBases(C, k.ch, [{ p: Pj, d: [1, 0, 0] }], node.get(k.ch.leaf).port)[b];
        if (base == null) continue;
        for (let j = 0; j < 8; j++) {
          const a = base + j * 45;
          if (azDiff(a, az) < 80) wants.push({ w: [Math.cos(a * D2R), Math.sin(a * D2R), 0], c: azDiff(a, az) * 0.5 });
        }
      }
    } else {
      const h = asmUnit([-u[1], u[0], 0]),
        up = asmCross(u, h)[2] > 0 ? asmCross(u, h) : asmCross(h, u);
      const sd = asmDot(go, h) >= 0 ? 1 : -1;
      const rise = go[2] > 200 && go[2] > Math.hypot(go[0], go[1]) * 0.8;
      for (const sg of [sd, -sd]) wants.push({ h, up, sg, side: true, c: sg === sd ? (rise ? 40 : 0) : 70 });
      wants.push({ w: up, c: rise ? 6 : 55 });
      for (const sg of [sd, -sd])
        wants.push({ w: asmUnit([0, 1, 2].map(q => h[q] * sg + up[q])), c: rise ? 20 : 60 + (sg === sd ? 0 : 40) });
    }
    for (const [ti, tee] of tees.entries()) {
      if (!vert && !tee.level) continue;
      for (const w0 of wants) {
        let w = w0.w;
        if (w0.side) {
          // rolled up so that the branch falls by its least slope
          const sn = Math.sin(tee.ang * D2R),
            cs = Math.cos(tee.ang * D2R);
          const s1 = R.D.gravity ? R.D.smin(k.ch.d) : 0;
          const x = Math.max(-0.5, Math.min(0.5, (s1 / Math.sqrt(1 + s1 * s1) - cs * u[2]) / (sn * w0.up[2])));
          const y = Math.sqrt(1 - x * x) * w0.sg;
          w = [0, 1, 2].map(q => w0.h[q] * y + w0.up[q] * x);
        }
        const pt = routePart(R.kit, tee.item, 'x', tee.in, [0, 0, 0], u, tee.br, w);
        const q = R.kit.ports(pt).find(x => x.id === tee.br);
        // the free stretches of the line: a pipe of the least length or none on each side of the tee
        const ts = [];
        for (const sp of me.spans[i]) {
          const room = sp.b - sp.a;
          if (room < tee.len - 0.01) continue;
          const lo = sp.a + rd.lmin,
            hi = sp.b - rd.lmin - tee.len;
          if (hi >= lo) ts.push([lo, hi]);
          for (const [t0, rest] of [
            [sp.a, room - tee.len],
            [sp.b - tee.len, room - tee.len]
          ])
            if (rest < 0.01 || rest >= rd.lmin) ts.push([t0, t0]);
        }
        if (!ts.length) continue;
        // the axis of the branch passes the junction drawn
        const t0 = tj - asmDot(q.p, u);
        // the branch joins at the junction drawn, or lower down the line: it comes to the junction and goes along the line for a while
        for (const down of !vert && w0.side && !w0.c && tj > 150 ? [0, ROUTE.down] : [0]) {
          const td = Math.max(0, Math.min(L, t0 - down));
          const near = ts.slice().sort((p, r) => rwGap(p, td) - rwGap(r, td));
          out.push({
            id: `${i}:${ti}:${w.map(v => Math.round(v * 100)).join()}:${down}`,
            p: asmAt(s.a, q.p, 1),
            d: q.d,
            dn: bd,
            u,
            t: near[0],
            ts: near.slice(0, 3),
            t0: td,
            i,
            tee,
            w,
            ch,
            n: 'ответвление',
            ...(down ? { via: Pj } : {}),
            c: w0.c + (down ? 22 : 0) + ti * 18 + Math.min(600, off) * 0.35
          });
        }
      }
    }
  });
  out.sort((p, q) => p.c - q.c);
  return out.slice(0, 7);
}

/**
 * The candidates of a chain, the cheapest first: { list: [cand], why (the reason when the list is empty) }. The stages: the drawn way with other fittings → vertical
 * pieces where none is drawn, side steps → the way moved aside round what stands in it.
 */
export function* rwSearch(C, ch, rd, starts, leaf, st, zmax, memo, par, sides) {
  const { R, node, o, out } = C;
  const bases = rwBases(C, ch, starts, leaf);
  const E = leaf.p,
    d1 = leaf.d.map(v => -v);
  const list = [];
  // a line others join keeps to its height: they have to fall to it
  const zw = zmax.length ? 40 : 1;
  const reach = ch.Q.slice(1).reduce((q, p, i) => q + rtLen(asmSub(p, ch.Q[i])), 0) + 300;
  const stat = { fits: 0, diag: 0, dodge: 0, low: 0, height: null, excess: null, short: null, clash: null, any: 0 };
  const skip = new Set([...(o.skip || []), leaf.ent, leaf.host]);
  const sg = Math.max(0.0001, Math.tan(R.D.tol * 0.97 * D2R));
  const near = rwNear(C, ch.Q);
  const planeCache = new Map();
  const plane = (a, b, vert) => {
    const k = a.join() + '|' + b.join() + (vert ? 'v' : '');
    if (!planeCache.has(k)) planeCache.set(k, rwPlane(C, ch.d, a, b, vert));
    return planeCache.get(k);
  };
  const seenRed = starts.map(s => rwRed(C, s, ch.d));
  if (seenRed.every(x => !x))
    return {
      list,
      why: {
        code: 'dn',
        edges: [ch.edges[0]],
        p: starts[0].p,
        msg: `В серии нет перехода с Ø${starts[0].dn} на Ø${ch.d}`,
        hint: 'выберите другой раструб'
      }
    };
  // a line that is too high at every point for the outlet to fall to it by the shortest way: nothing is looked for
  if (par && R.D.gravity) {
    let lack = Infinity,
      have = 0;
    par.c.f.lay.seg.forEach((g, i) => {
      if (!par.c.T.pipe[i]) return;
      const v = asmSub(g.b, g.a);
      for (let k = 0; k <= 8; k++) {
        const p = asmAt(g.a, v, k / 8);
        const h = Math.max(0, Math.hypot(p[0] - E[0], p[1] - E[1]) - rtLen(v) / 16 - 60) * rd.smin;
        if (p[2] - Math.abs(v[2]) / 16 + h - E[2] < lack) {
          lack = p[2] - Math.abs(v[2]) / 16 + h - E[2];
          have = E[2] - p[2];
        }
      }
    });
    if (lack > 1 && lack < Infinity) return { list, why: rwTooLow(ch, rd, starts[0], leaf, have, lack) };
  }
  // the place laid before with the same input: tried first and taken when it still holds
  if (memo) {
    const s = starts.find(x => (x.id || '') === (memo.start || ''));
    const red = s ? rwRed(C, s, ch.d) : null;
    if (red) {
      const c = tryOne(memo.T, s, red, memo.t);
      if (c && !c.hard.length) return { list: [c] };
    }
  }
  const good = () => list.some(c => c.cost < 260 && c.shift <= ROUTE.far && !c.high && !c.odd && !cuts(c));
  /** Does the candidate go through what has to be cut. */
  const cuts = c => c.soft.some(s => s.k !== 'face');
  // a place low enough for the lines that join it
  const low = () => list.some(c => !c.high);
  const clean = () => list.some(c => !c.high && !c.odd && !cuts(c));
  let hit = 0,
    ways = 0;
  const seen = new Map();
  // other lines for the branches that have not come to the first one: the ways round from every side of the riser
  if (sides) yield* round();
  for (const stage of sides ? [] : [0, 1, 2]) {
    if (stage && good()) break;
    if (stage === 1 && !clean()) yield* round();
    // the way of the grid is enough when it is a near one, or when the fittings of the second stage have not given a better one
    if (stage && ways && (stage === 2 ? low() : list.some(c => !c.high && c.shift <= ROUTE.far))) break;
    if (stage === 2 && list.some(c => !c.high && c.shift <= ROUTE.near)) break;
    // the wider search of the last stage starts its own count of the tries without a better place
    hit = Math.max(hit, stage ? stat.fits : 0);
    const lim = [0.42, 0.75, 1][stage] * ROUTE.fits;
    // the templates of every start, taken in turn by their cost
    const pool = [];
    starts.forEach((s, si) => {
      const red = seenRed[si];
      if (!red) return;
      const Q = rwLowered(C, ch, zmax);
      if (s.tap) s.t0 = Math.min(s.t0, Q[0][2]);
      const p0 = s.t ? asmAt(red.p, s.u, s.t0) : red.p;
      Q[0] = p0;
      if (s.via) Q.splice(1, 0, [s.via[0], s.via[1], Q[1] ? Math.min(s.via[2], Q[1][2]) : s.via[2]]);
      Q[Q.length - 1] = E;
      const ts = templatesOf(Q, red.d, {
        bases,
        plane,
        drops: stage > 0,
        jogs: stage > 1,
        max: stage === 0 ? 120 : 220
      });
      for (const T of ts) pool.push({ T, s, red, c: T.c + (s.c || 0) });
    });
    pool.sort((a, b) => a.c - b.c);
    for (const x of pool) {
      if (
        stat.fits > (list.length ? lim : Math.min(lim, [0.4, 0.7, 1][stage] * ROUTE.none)) ||
        (low() && stat.fits - hit > ROUTE.idle)
      )
        break;
      const worst = list.length >= 5 ? list[4].cost : Infinity;
      if (x.c > worst + 40) break;
      // the nearest free places of the start first
      const ts = x.s.ts
        ? x.s.ts
            .slice()
            .sort((p, q) => rwGap(p, x.s.t0) - rwGap(q, x.s.t0))
            .slice(0, 3)
        : [null];
      for (const t of ts) {
        const c = tryOne(x.T, x.s, x.red, t);
        if (!(++C.steps % 12)) yield;
        if (!c) continue;
        stat.any++;
        if (c.hard.length) {
          if (!stat.clash || c.hard[0].mm < stat.clash.mm) stat.clash = { ...c.hard[0], c };
          for (const f of dodge(c, 3)) push(f);
        } else push(c);
      }
    }
  }
  // a way moved far from the line drawn or a crooked one: the grid may know a nearer one
  if (C.better > out.tries && !sides && !ways && list.length && (list[0].shift > ROUTE.far || list[0].T.el.length > 4))
    yield* round(true);
  out.tries += stat.fits;
  return { list, why: list.length ? null : rwReason(C, ch, rd, starts, leaf, stat) };

  /** The ways round on the grid (asm-route-guide.js): from the drawn start and from the lowest one, past everything first, then through what may be cut. */
  function* round(better) {
    const shut = new Set();
    const flatDir = d => Math.hypot(d[0], d[1]) > 0.7;
    const d0 = flatDir(leaf.d) ? leaf.d : starts[0].d;
    const J = {
      d: ch.d,
      rd,
      Q: ch.Q,
      leaf,
      env: near,
      skip,
      cache: C.cache,
      base: flatDir(d0) ? rtAz(d0) % 90 : bases[0] || 0
    };
    const enough = soft => !sides && !better && (clean() || (soft && low()));
    for (const soft of sides ? [true] : better ? [false] : [false, true]) {
      seen.clear();
      for (const way of sides ? [1, 0, 2] : better ? [0, 1] : [0, 1, 2, 3, 4])
        for (let side = 0; side < (sides ? 8 : better ? (par ? 1 : 3) : zmax.length ? 4 : 1); side++) {
          if (!side) shut.clear();
          const src = (par ? (way ? [] : rwSources(C, par, ch, leaf)) : srcOf(way)).filter(
            x => !x.s || !shut.has(x.s.id)
          );
          if (!src.length) break;
          const own = par ? b => !(b.ch === par.ch) : () => true;
          const w = yield* rgGuide({ ...J, src, soft, bodies: st.bodies.filter(own) });
          if (!w) break;
          if (w.src.s) shut.add(w.src.s.id);
          let got = false;
          for (const s of par ? rwTees(C, par, { ch: { ...ch, Q: w.Q } }, w.Q[0]) : [w.src.s]) {
            const red = rwRed(C, s, ch.d);
            if (!red) continue;
            const t0 = par ? s.t0 : w.src.t;
            const s2 = s.t ? { ...s, t0 } : s;
            const Q = [s.t ? asmAt(red.p, s.u, t0) : red.p, ...w.Q.slice(1)];
            // the height between the slope and a whole vertical piece is taken by a step of the line: only where the plain templates do not close
            const plain = templatesOf(Q, red.d, { bases, eps: [30, 90], drops: false, jogs: false, max: 40 });
            const T = [...plain, ...templatesOf(Q, red.d, { bases, eps: [30, 90], drops: true, jogs: false, max: 90 })];
            let k = 0;
            for (const x of T) {
              if (k++ >= plain.length && got) break;
              const ts = s.ts
                ? s.ts
                    .slice()
                    .sort((p, q) => rwGap(p, t0) - rwGap(q, t0))
                    .slice(0, 2)
                : [null];
              for (const t of ts) {
                const c = tryOne(x, s2, red, t);
                if (!(++C.steps % 12)) yield;
                if (!c) continue;
                stat.any++;
                if (!c.hard.length) {
                  push(c);
                  got = true;
                } else {
                  if (!stat.clash || c.hard[0].mm < stat.clash.mm) stat.clash = { ...c.hard[0], c };
                  for (const f of dodge(c, 2)) push(f);
                }
              }
              if (enough(soft) || ((sides || better) && got)) break;
            }
            if (enough(soft) || ((sides || better) && got)) break;
          }
          if (enough(soft)) {
            ways++;
            return;
          }
        }
    }
  }
  /**
   * The places the riser (a port) offers to the ways round: way 0 — at the height drawn, 1 — the lowest one, 2 — the highest one with a drop at the outlet, 3 — half way
   * between them, 4 — the highest one without a drop.
   */
  function srcOf(way) {
    const res = [];
    starts.forEach((s, i) => {
      const red = seenRed[i];
      if (!red || Math.hypot(red.d[0], red.d[1]) < 0.7) return;
      if (!s.t) {
        if (!way) res.push({ s, p: red.p, dir: red.d, z: red.p[2], c: s.c });
        return;
      }
      const L = Math.hypot(E[0] - red.p[0], E[1] - red.p[1]);
      const top = E[2] - rd.smin * L * 1.3 - red.p[2];
      const lg = rd.legs[87.5] || rd.legs[45],
        low = Math.min(...s.ts.map(q => q[0])),
        drop = top - lg.a - lg.b - 15;
      const want = [s.t0, low, drop, (low + drop) / 2, top][way];
      const q = s.ts.slice().sort((x, y) => rwGap(x, want) - rwGap(y, want))[0];
      const t = Math.max(q[0], Math.min(q[1], want));
      if (t > top + 30) return;
      const p = asmAt(red.p, s.u, t);
      const k = i + ':' + Math.round(t / 25);
      if (seen.has(k) && seen.get(k) !== way) return;
      seen.set(k, way);
      res.push({ s, t, p, dir: red.d, z: p[2], c: (s.c || 0) + Math.abs(t - s.t0) * 0.2 });
    });
    return res;
  }
  /** chainTemplates of the line Q: the same line is asked for by the next tries, the templates are kept; the callers get copies they may fill. */
  function templatesOf(Q, d0, opt) {
    const k = JSON.stringify([Q, d0, E, d1, ch.d, opt.bases, !!opt.drops, !!opt.jogs, opt.eps, opt.max]);
    if (!C.cache.has(k)) C.cache.set(k, chainTemplates(Q, d0, d1, rd, opt));
    return C.cache.get(k).map(T => ({ ...T }));
  }
  /** Adds a candidate to the list (one of a kind). */
  function push(c) {
    // the same way by another template is no other candidate
    if (list.some(x => Math.abs(x.cost - c.cost) < 6 && x.start.id === c.start.id && alike(x, c))) return;
    if (c.cost < (list[0] ? list[0].cost : Infinity)) hit = stat.fits;
    list.push(c);
    list.sort((a, b) => a.cost - b.cost);
    if (list.length > (sides ? 14 : 8)) list.pop();
  }
  /** Do two candidates have their bends at the same places. */
  function alike(x, y) {
    const a = x.f.lay.bend,
      b = y.f.lay.bend;
    return a.length === b.length && a.every((q, i) => rtLen(asmSub(q.c, b[i].c)) < 25);
  }
  /** Fits the template T from the start s: the candidate { T, x, lay, start, cost, shift, hard, soft } or null. */
  function tryOne(T, s, red, t) {
    T.smax = R.D.smax;
    const n = T.dirs.length;
    const level = d => Math.abs(d[2]) < 0.09;
    if ((T.pipe[0] && level(red.d) && red.d[2] < 0.001) || (T.pipe[n - 1] && level(d1))) T.smax = Math.max(rd.smin, sg);
    const S = { p: red.p };
    if (s.t) Object.assign(S, { u: s.u, t: t || s.t, t0: s.t0, ts: s.ts });
    // can it come to the height of the outlet at all
    const rise = templateRise(T, rd);
    if (!rise) return null;
    const z1 = E[2] - red.p[2] - (s.t ? Math.min(S.t[0] * s.u[2], S.t[1] * s.u[2]) : 0),
      z0 = E[2] - red.p[2] - (s.t ? Math.max(S.t[0] * s.u[2], S.t[1] * s.u[2]) : 0);
    if (rise.lo > z1 + 25 + Math.abs(z1) * 0.1 || rise.hi < z0 - 60 - Math.abs(z0) * 0.3) {
      if (rise.lo > z1 && stat.low++ < 25) diagnose(T, S);
      return null;
    }
    stat.fits++;
    reserve(T, red);
    // the pipes at their nominal directions first; a small turn of them in the sockets — where it does not close without it
    const fit = () => {
      const a = fitChain(T, S, E, rd, { straight: true, zw });
      return a.ok || a.miss > 0.045 * reach ? a : fitChain(T, S, E, rd, { zw });
    };
    let f = fit();
    if (!f.ok && T.lmin) {
      T.lmin = null;
      f = fit();
    }
    if (!f.ok) {
      if (stat.diag++ < 70) diagnose(T, S);
      return null;
    }
    // nothing goes up along the flow (a pair of elbows that dips is a trap)
    if (R.D.gravity && f.lay.U.some(u => u[2] < -0.004)) return null;
    // a pipe lies within the slopes of the series or goes down steeply
    if (
      R.D.gravity &&
      f.lay.U.some((u, i) => {
        const q = u[2] / Math.max(1e-9, Math.hypot(u[0], u[1]));
        return T.pipe[i] && (q < rd.smin - 2e-5 || (q > R.D.smax + 1e-6 && q < 0.5));
      })
    )
      return null;
    if (chainDeflection(T, f.lay) > R.D.tol + 1e-3) return null;
    return judge({ T, f, start: s, red, t: t || null });
  }
  /** Room for the tees of the chains that join this one: the least lengths of the pieces they come to. */
  function reserve(T, red) {
    if (!ch.kids.length || T.lmin) return;
    const cor = [red.p, ...T.q, E];
    const lm = T.dirs.map(() => rd.lmin);
    let any = false;
    for (const k of ch.kids) {
      const tee = R.tees(ch.d, rwTeeDn(C, ch.d, k.ch.d))[0];
      if (!tee) continue;
      const Pj = node.get(k.at).p;
      let bi = -1,
        bd = 500;
      for (let i = 0; i < T.dirs.length; i++) {
        if (!T.pipe[i]) continue;
        const q = rtSegDist(Pj, cor[i], cor[i + 1]);
        if (q < bd - 1) {
          bd = q;
          bi = i;
        }
      }
      if (bi < 0) continue;
      lm[bi] += tee.len + rd.lmin;
      any = true;
    }
    if (any) T.lmin = lm;
  }
  /** What a template lacks: the height, the length of a piece. */
  function diagnose(T, S) {
    const f = fitChain(T, S, E, rd, { noz: true });
    // a pair of elbows that dips against the flow is no way
    if (f.lay && R.D.gravity && f.lay.U.some(u => u[2] < -0.004)) return;
    if (f.ok) {
      // the start of a line at the axis of a riser may go down to its lowest place
      const down = S.ts && S.u[2] > 0.9 ? f.x.t - Math.min(...S.ts.map(q => q[0])) : 0;
      const dz = f.lay.end[2] - down - E[2],
        z0 = f.lay.seg[0].a[2] - down;
      if (dz > 0.05) {
        if (!stat.height || dz < stat.height.mm) stat.height = { mm: dz, T, f, have: E[2] - z0 };
      } else if (!stat.excess || -dz < stat.excess.mm) stat.excess = { mm: -dz, T, f };
      return;
    }
    const q = fitChain(T, S, E, rd, { free: true });
    if (!q.ok) return;
    let i = -1;
    for (let j = 0; j < T.dirs.length; j++)
      if (T.pipe[j] && q.x.L[j] < rd.lmin && (i < 0 || q.x.L[j] < q.x.L[i])) i = j;
    if (i < 0) return;
    const have = q.x.L[i];
    if (!stat.short || have > stat.short.have) stat.short = { have, T, i, p: q.lay.seg[i].a };
  }
  /** The cost of a candidate and what it goes into. */
  function judge(c) {
    const { T, f } = c,
      lay = f.lay;
    // the axis of the chain against the line drawn
    let far = 0,
      fp = null,
      mean = 0,
      k = 0;
    const see = p => {
      const q = rwDist(p, ch.Q);
      mean += q;
      k++;
      if (q > far) {
        far = q;
        fp = p;
      }
    };
    for (const b of lay.bend) see(b.c);
    T.pipe.forEach((on, i) => {
      if (on) see([0, 1, 2].map(j => (lay.seg[i].a[j] + lay.seg[i].b[j]) / 2));
    });
    const axis = [lay.seg[0].a, ...lay.bend.map(b => b.c), lay.end];
    let cover = 0;
    for (const p of ch.Q) cover = Math.max(cover, rwDist(p, axis));
    c.shift = far;
    c.farP = fp;
    const pipes = T.pipe.filter(Boolean).length;
    c.cost =
      far * 0.55 + (mean / Math.max(1, k)) * 0.5 + cover * 0.25 + T.el.length * 26 + pipes * 9 + (c.start.c || 0);
    if (far > ROUTE.far) c.cost += 220;
    T.el.forEach((a, i) => {
      if (a > 80 && Math.abs(lay.U[i][2]) < 0.5 && Math.abs(lay.U[i + 1][2]) < 0.5) c.cost += 110;
    });
    for (const z of zmax) {
      // the outlets that join the line have to fall to it somewhere: by the shortest way in steps of 45° from each of them
      let lack = -Infinity;
      for (const q of z.src) {
        let m = Infinity,
          fair = false;
        for (let i = 0; i + 1 < axis.length; i++) {
          if (!T.pipe[i] || Math.abs(lay.U[i][2]) > 0.3) continue;
          const A = lay.seg[i].a,
            v = asmSub(lay.seg[i].b, A);
          for (const tt of [0, 0.25, 0.5, 0.75, 1]) {
            const dx = Math.abs(A[0] + v[0] * tt - q.p[0]),
              dy = Math.abs(A[1] + v[1] * tt - q.p[1]);
            const L = Math.max(dx, dy) + Math.min(dx, dy) * (Math.SQRT2 - 1);
            const g = A[2] + v[2] * tt + q.s * L + ROUTE.spare - q.p[2];
            m = Math.min(m, g);
            // the height over it is taken by the slope or is enough for a vertical piece
            if (g <= 0 && (-g < L * (R.D.smax - q.s) * 0.5 || -g > q.drop)) fair = true;
          }
        }
        lack = Math.max(lack, m);
        if (m <= 0 && !fair) {
          c.cost += 150;
          c.odd = true;
        }
      }
      lack = Math.max(lack, z.low ? lack + z.low : lack);
      if (lack > 0 && lack < Infinity) {
        c.cost += 200 + lack * 3;
        c.high = true;
      }
    }
    // a candidate dearer than those that are kept already is not looked at further
    if (!sides && list.length >= 6 && c.cost > list[5].cost) return null;
    // the bodies: the pipes and the arms of the fittings
    c.bodies = rwBodies(C, c, ch.d);
    Object.assign(c, rwBodyHits(c, near, skip, st.bodies, 7));
    // what has to be cut or boxed in counts once for every thing: a way round it is taken first
    const cut = new Set();
    for (const s of c.soft) {
      if (s.k === 'face') c.cost += 24;
      else if (!cut.has(s.o.id + s.n)) c.cost += ROUTE.cut;
      cut.add(s.o.id + s.n);
    }
    return c;
  }
  /** Moves the way aside from what stands in it: the piece that hits goes across itself, first the shorter way; depth — how many obstacles in a row. */
  function dodge(c, depth) {
    if (!depth || !c.hard.length || stat.fits > ROUTE.fits || stat.dodge > 90) return [];
    const h = c.hard.find(x => x.b.pipe && x.k !== 'self') || c.hard.find(x => x.k !== 'self');
    if (!h) return [];
    const { T } = c,
      i = h.b.dir;
    const u = c.f.lay.U[i];
    const moves = [];
    const side = Math.abs(u[2]) > 0.7 ? null : asmUnit([-u[1], u[0], 0]);
    const mid = [0, 1, 2].map(k => (h.b.a[k] + h.b.b[k]) / 2);
    const add = (n, by) => {
      if (Math.abs(by) < 1200) moves.push({ n, v: asmDot(mid, n) + by, by: Math.abs(by) });
    };
    if (h.to) for (const q of h.to) add(h.nn, q + (q < 0 ? -1 : 1) * 0.5);
    else {
      for (const n of side
        ? [side]
        : [
            [1, 0, 0],
            [0, 1, 0]
          ]) {
        // the stretch of the obstacle across the piece
        let lo, hi;
        if (h.o.poly) {
          const s = h.o.poly.map(p => p[0] * n[0] + p[1] * n[1]);
          lo = Math.min(...s);
          hi = Math.max(...s);
        } else if (h.o.a) {
          const s = [asmDot(h.o.a, n), asmDot(h.o.b, n)];
          lo = Math.min(...s) - h.o.r;
          hi = Math.max(...s) + h.o.r;
        } else continue;
        const m = asmDot(mid, n);
        add(n, lo - h.b.r - ROUTE.clear - m);
        add(n, hi + h.b.r + ROUTE.clear - m);
      }
      if (h.k === 'slab') add([0, 0, 1], h.mm + 1);
    }
    moves.sort((a, b) => a.by - b.by);
    const res = [];
    for (const mv of moves.slice(0, 3)) {
      const T2 = {
        ...T,
        lines: [...(T.lines || []).filter(l => !((l.i === i - 1 || l.i === i) && Math.abs(asmDot(l.n, mv.n)) > 0.5))]
      };
      if (i > 0) T2.lines.push({ i: i - 1, n: mv.n, v: mv.v, w: 1 });
      if (i < T.dirs.length - 1) T2.lines.push({ i, n: mv.n, v: mv.v, w: 1 });
      if (i === 0 && i === T.dirs.length - 1) continue;
      stat.dodge++;
      const q = tryOne(T2, c.start, c.red, c.t);
      if (!q) continue;
      // the way did not go aside (its ends hold it)
      if (q.hard.length && q.hard[0].o === c.hard[0].o && q.hard[0].mm > c.hard[0].mm - 2) continue;
      if (!q.hard.length) {
        res.push(q);
        break;
      }
      const more = dodge(q, depth - 1);
      if (more.length) {
        res.push(...more);
        break;
      }
    }
    if (!res.length && side && T.pipe[i] && depth > 1)
      for (const mv of moves.filter(m => Math.abs(m.n[2]) < 0.1).slice(0, 2)) {
        const T2 = around(c, h, i, side, mv);
        if (!T2) continue;
        stat.dodge++;
        const q = tryOne(T2, c.start, c.red, c.t);
        if (q && !q.hard.length) return [q];
        if (q && (q.hard[0].o !== c.hard[0].o || q.hard[0].mm < c.hard[0].mm - 2)) {
          const more = dodge(q, depth - 1);
          if (more.length) return more;
        }
      }
    return res;
  }
  /** The template of the candidate c whose level piece i goes round the obstacle: aside by 45°, along it at the place mv, and back. */
  function around(c, h, i, side, mv) {
    const { T } = c,
      d = T.dirs[i];
    if (d.k !== 'H' || T.dirs.length > 9 || !rd.legs[45]) return null;
    const u = c.f.lay.U[i],
      s0 = c.f.lay.seg[i],
      L = rtLen(asmSub(s0.b, s0.a));
    const mid = [0, 1, 2].map(k => (h.b.a[k] + h.b.b[k]) / 2);
    const sg = mv.v - asmDot(mid, mv.n) > 0 === asmDot(side, mv.n) > 0 ? 1 : -1;
    // the stretch of the obstacle along the piece
    let lo, hi;
    if (h.o.poly) {
      const s = h.o.poly.map(p => (p[0] - s0.a[0]) * u[0] + (p[1] - s0.a[1]) * u[1]);
      lo = Math.min(...s);
      hi = Math.max(...s);
    } else if (h.o.a && h.o.r) {
      const s = [h.o.a, h.o.b].map(p => asmDot(asmSub(p, s0.a), u));
      lo = Math.min(...s) - h.o.r;
      hi = Math.max(...s) + h.o.r;
    } else return null;
    lo -= h.b.r + ROUTE.clear;
    hi += h.b.r + ROUTE.clear;
    const by = Math.abs(mv.v - asmDot(mid, mv.n));
    const at = (t, w) => [0, 1, 2].map(k => s0.a[k] + u[k] * t + side[k] * sg * w);
    const az = q => (d.az + q * sg + 360) % 360;
    const dirs = [d, { k: 'H', az: az(45) }, { k: 'H', az: d.az }, { k: 'H', az: az(-45) }, { ...d }];
    const cor = [at(lo - by, 0), at(lo, by), at(hi, by), at(hi + by, 0)];
    const T2 = { ...T, c: T.c + 130, lmin: null };
    const skewed = by > (rd.legs[45].a + rd.legs[45].b + rd.lmin) * Math.SQRT1_2;
    const pipe = [
      lo - by > rd.lmin * 0.6 || i > 0,
      skewed,
      true,
      skewed,
      L - hi - by > rd.lmin * 0.6 || i < T.dirs.length - 1
    ];
    T2.dirs = [...T.dirs.slice(0, i), ...dirs, ...T.dirs.slice(i + 1)];
    T2.pipe = [...T.pipe.slice(0, i), ...pipe, ...T.pipe.slice(i + 1)];
    T2.el = [...T.el.slice(0, i), 45, 45, 45, 45, ...T.el.slice(i)];
    T2.q = [...T.q.slice(0, i), ...cor, ...T.q.slice(i)];
    T2.est = [
      ...T.est.slice(0, i),
      Math.max(0, lo - by),
      by,
      hi - lo,
      by,
      Math.max(0, L - hi - by),
      ...T.est.slice(i + 1)
    ];
    T2.lines = (T.lines || []).map(l => (l.i >= i ? { ...l, i: l.i + 4 } : l));
    T2.lines.push({ i: i + 1, n: mv.n, v: mv.v, w: 1 }, { i: i + 2, n: mv.n, v: mv.v, w: 1 });
    return T2;
  }
}
