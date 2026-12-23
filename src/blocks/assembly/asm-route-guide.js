/**
 * blocks/assembly/asm-route-guide
 *
 * The way round for a sketched route («Собрать», asm-route.js): where no template of the drawn line passes between what stands on the level, rgGuide looks for a way on a
 * grid of the plan and gives it back as a new line to be laid by the fittings of the series (asm-route-way.js). The grid has the eight directions of the walls and of the ports; the
 * height is known at every cell: from the riser the line rises by its least slope («the low run»), from the outlet it falls by it («the high run»), a vertical drop joins the two.
 * The cost is the length, the bends and the distance from the line drawn, so that the nearest way is taken. Pure, no clock: the search is limited by the number of the steps.
 */
import { asmAt, asmSub } from './asm-core.js';
import { azDiff, rtAz, rtLen } from './asm-route-fit.js';
import { ROUTE, rtInside } from './asm-route-parts.js';

/** The settings of the grid, mm: step — the cell; pad — how far round the drawn line it reaches; high — how far the line may go at the height of the outlet; turn — the price of a bend of 45°, drop — of a vertical piece; pops — the steps of one search, spare — how far from a body the axis is led over its own radius: the fittings do not stand exactly on the grid. */
const RGS = { step: 50, pad: 1000, high: 1600, turn: 95, drop: 60, pops: 60000, spare: 10 };

/** A binary heap of numbers by their costs. */
export function rgHeap() {
  let C = new Float64Array(4096),
    V = new Int32Array(4096),
    n = 0;
  return {
    size: () => n,
    top: () => C[0],
    push(c, v) {
      if (n === C.length) {
        const c2 = new Float64Array(n * 2),
          v2 = new Int32Array(n * 2);
        c2.set(C);
        v2.set(V);
        C = c2;
        V = v2;
      }
      let i = n++;
      while (i) {
        const p = (i - 1) >> 1;
        if (C[p] <= c) break;
        C[i] = C[p];
        V[i] = V[p];
        i = p;
      }
      C[i] = c;
      V[i] = v;
    },
    pop() {
      const r = V[0],
        c = C[--n],
        v = V[n];
      let i = 0;
      for (;;) {
        let x = 2 * i + 1;
        if (x >= n) break;
        if (x + 1 < n && C[x + 1] < C[x]) x++;
        if (c <= C[x]) break;
        C[i] = C[x];
        V[i] = V[x];
        i = x;
      }
      C[i] = c;
      V[i] = v;
      return r;
    }
  };
}

/**
 * The field of what stands in the way of a pipe of DN d: at(ix, iy) → { iv: [[lo, hi, soft]] (the heights of the axis that are taken), walls: [{ w, y }] }. env — the obstacles
 * near the line (routeHits), skip — the ids that are not judged, bodies — the lines laid before, xy(ix, iy) — the place of a cell.
 */
function rgField(env, d, skip, bodies, xy) {
  const r = d / 2 + 7,
    m = r + RGS.spare,
    memo = [];
  const floor = env.slab ? env.slab.z1 + r - ROUTE.clash + 0.5 : -1e9;
  const caps = [];
  const cap = (a, b, ro, soft) => {
    const n = Math.max(
      1,
      Math.abs(b[2] - a[2]) > 40 && rtLen(asmSub(b, a)) > 60 ? Math.ceil(rtLen(asmSub(b, a)) / 40) : 1
    );
    const v = asmSub(b, a);
    // an upright body is one piece
    if (Math.hypot(v[0], v[1]) < 5) caps.push({ a, b, R: ro + m, soft });
    else for (let i = 0; i < n; i++) caps.push({ a: asmAt(a, v, i / n), b: asmAt(a, v, (i + 1) / n), R: ro + m, soft });
  };
  for (const o of env.caps) if (!skip.has(o.id)) cap(o.a, o.b, o.r, false);
  for (const q of bodies) cap(q.a, q.b, q.r + (q.pipe ? 7 : 0), false);
  for (const c of caps) c.box = [0, 1].flatMap(k => [Math.min(c.a[k], c.b[k]) - c.R, Math.max(c.a[k], c.b[k]) + c.R]);
  const prisms = env.prisms
    .filter(o => !skip.has(o.id))
    .map(o => ({
      o,
      box: [0, 1].flatMap(k => [Math.min(...o.poly.map(p => p[k])) - m, Math.max(...o.poly.map(p => p[k])) + m])
    }));
  const inBox = (b, x, y) => x > b[0] && x < b[1] && y > b[2] && y < b[3];
  const polyDist = (x, y, P) => {
    let c = false,
      g = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[i],
        [bx, by] = P[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
      const dx = bx - ax,
        dy = by - ay,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      g = Math.min(g, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    return c ? 0 : g;
  };
  return {
    floor,
    at(ix, iy) {
      const k = ix * 512 + iy;
      let q = memo[k];
      if (q) return q;
      const [x, y] = xy(ix, iy);
      q = { iv: [], walls: [], out: !!env.hull && !rtInside([x, y], env.hull) };
      for (const { o, box } of prisms)
        if (inBox(box, x, y)) {
          const g = polyDist(x, y, o.poly);
          if (g < m) q.iv.push([o.z0 - r, o.z1 + r, !!o.soft]);
        }
      for (const c of caps)
        if (inBox(c.box, x, y)) {
          const v = asmSub(c.b, c.a),
            l2 = v[0] * v[0] + v[1] * v[1];
          const t = l2 < 1 ? 0 : Math.max(0, Math.min(1, ((x - c.a[0]) * v[0] + (y - c.a[1]) * v[1]) / l2));
          const g = Math.hypot(x - c.a[0] - v[0] * t, y - c.a[1] - v[1] * t);
          if (g >= c.R) continue;
          const h = Math.sqrt(c.R * c.R - g * g);
          if (l2 < 25) q.iv.push([Math.min(c.a[2], c.b[2]) - h, Math.max(c.a[2], c.b[2]) + h, false]);
          else q.iv.push([c.a[2] + v[2] * t - h, c.a[2] + v[2] * t + h, false]);
        }
      for (const w of env.walls) {
        const wx = (x - w.a[0]) * w.u[0] + (y - w.a[1]) * w.u[1],
          wy = (x - w.a[0]) * w.nn[0] + (y - w.a[1]) * w.nn[1];
        if (wx > -r && wx < w.L + r && wy > w.y0 - r && wy < w.y1 + r) q.walls.push({ w, y: wy });
      }
      memo[k] = q;
      return q;
    }
  };
}

/**
 * The ways round for a chain of DN d. J: { d, rd (the limits of the DN), Q (the line drawn), leaf (the port of the outlet), src: [{ p, dir (the first direction in the plan), z, c, key }]
 * (the places the line may begin at), env, skip, bodies, base (the azimuth of the grid, degrees), soft (may it go through what can be cut: at a price) }. A generator that yields now and
 * then for a long search to be broken into portions; returns null or { Q (the way as a line from the beginning to the outlet), src, cost }.
 */
export function* rgGuide(J) {
  const { rd, leaf } = J,
    g = RGS.step,
    E = leaf.p;
  const leg = rd.legs[87.5] || rd.legs[90] || rd.legs[45],
    l45 = rd.legs[45] || leg,
    e1 = [Math.cos((J.base * Math.PI) / 180), Math.sin((J.base * Math.PI) / 180)],
    e2 = [-e1[1], e1[0]];
  // the axes of the grid are those of the walls; its lattice passes the outlet
  const flat = Math.hypot(leaf.d[0], leaf.d[1]) > 0.7;
  const P1 = flat ? [E[0] + leaf.d[0] * leg.b, E[1] + leaf.d[1] * leg.b] : [E[0], E[1]];
  const loc = p => [(p[0] - P1[0]) * e1[0] + (p[1] - P1[1]) * e1[1], (p[0] - P1[0]) * e2[0] + (p[1] - P1[1]) * e2[1]];
  const pts = J.Q.map(loc);
  const lo = [0, 1].map(k => Math.ceil((RGS.pad - Math.min(0, ...pts.map(p => p[k]))) / g)),
    size = [0, 1].map(k => lo[k] + Math.ceil((RGS.pad + Math.max(0, ...pts.map(p => p[k]))) / g));
  if (size[0] > 500 || size[1] > 500) return null;
  const cell = p => loc(p).map((v, k) => Math.round(v / g) + lo[k]);
  const xy = (ix, iy) => {
    const u = (ix - lo[0]) * g,
      v = (iy - lo[1]) * g;
    return [P1[0] + e1[0] * u + e2[0] * v, P1[1] + e1[1] * u + e2[1] * v];
  };
  // the field and the high run are the same for every beginning of the line
  const sig = JSON.stringify([
    J.d,
    E,
    leaf.d,
    J.base,
    !!J.soft,
    J.Q,
    J.bodies.map(q => [Math.round(q.a[0] + q.b[0] * 3), Math.round(q.a[1] + q.b[1] * 3), Math.round(q.a[2] + q.b[2])])
  ]);
  let W = J.cache.get(sig);
  if (!W) J.cache.set(sig, (W = { F: rgField(J.env, J.d, J.skip, J.bodies, xy), dev: [], high: null }));
  const F = W.F;
  const STEP = [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1]
    ],
    LEN = STEP.map(s => Math.hypot(s[0], s[1]) * g),
    DIR = STEP.map((s, i) => [0, 1].map(k => ((e1[k] * s[0] + e2[k] * s[1]) * g) / LEN[i]));
  /** The direction of the grid nearest to the vector v. */
  const dirOf = v => {
    const a = rtAz([v[0], v[1], 0]);
    let b = 0;
    DIR.forEach((q, i) => {
      if (azDiff(rtAz([...q, 0]), a) < azDiff(rtAz([...DIR[b], 0]), a) - 1e-6) b = i;
    });
    return b;
  };
  const dev = (ix, iy) => {
    const k = ix * 512 + iy;
    if (W.dev[k] == null) {
      const [x, y] = xy(ix, iy);
      let m = Infinity;
      for (let i = 0; i + 1 < J.Q.length; i++) {
        const a = J.Q[i],
          dx = J.Q[i + 1][0] - a[0],
          dy = J.Q[i + 1][1] - a[1],
          t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
      }
      W.dev[k] = m;
    }
    return W.dev[k];
  };
  const SOFT = 6;
  /** The price of a mm of the way at the cell and the height z along the direction di, or Infinity where it cannot pass. */
  const price = (ix, iy, z, di) => {
    if (z < F.floor) return Infinity;
    const c = F.at(ix, iy);
    if (c.out) return Infinity;
    let k = 1 + Math.min(1.5, dev(ix, iy) / 500);
    for (let i = 0; i < c.iv.length; i++) {
      const v = c.iv[i];
      if (z > v[0] && z < v[1]) {
        if (!v[2] || !J.soft) return Infinity;
        k += SOFT;
      }
    }
    for (let i = 0; i < c.walls.length; i++) {
      const { w, y } = c.walls[i];
      if (z + J.d / 2 <= w.z0 || z - J.d / 2 >= w.z1) continue;
      const along = Math.abs(DIR[di][0] * w.u[0] + DIR[di][1] * w.u[1]);
      if (along < 0.73) continue;
      if (w.framed) return Infinity;
      k += y > w.y0 + J.d / 2 && y < w.y1 - J.d / 2 ? 0.7 : 1.6;
    }
    return k;
  };
  /** Is the column of the cell free between the heights z0 and z1 for a vertical pipe: its price or Infinity. */
  const shaft = (ix, iy, z0, z1) => {
    const c = F.at(ix, iy);
    let k = 0;
    for (const [a, b, soft] of c.iv)
      if (z1 > a && z0 < b) {
        if (!soft || !J.soft) return Infinity;
        k += SOFT * 100;
      }
    for (const { w, y } of c.walls) {
      if (z1 <= w.z0 || z0 >= w.z1) continue;
      const cav = w.framed && w.cav ? w.cav : [w.y0, w.y1];
      if (y <= w.y0 || y >= w.y1) {
        if (!w.framed) k += 60;
        continue;
      }
      if (w.framed && cav[1] - cav[0] < J.d) return Infinity;
      k += w.framed ? 20 : 60;
    }
    return k;
  };
  // the least straight piece between two bends, in the half steps of the grid
  const K = Math.max(2, Math.ceil(((rd.lmin + l45.a + l45.b) / g) * 2)),
    KD = Math.max(K, Math.ceil(((rd.lmin + Math.max(l45.a + leg.b, leg.a + l45.b)) / g) * 2));
  const s1 = rd.smin * 1.05 + 0.0005;
  let n = 0;

  /** One search over the states (cell, direction, the piece since the last bend): begin — [{ ix, iy, di, z, c, run }], zd — the sign of the slope, stop(state, cost) → the end is found. */
  function* walk(begin, zd, limit, heur, visit) {
    const H = rgHeap(),
      best = new Float64Array((size[0] + 1) * (size[1] + 1) * 8 * (KD + 1)).fill(Infinity),
      N = [];
    const push = (ix, iy, di, run, z, len, c, from) => {
      if (ix < 0 || iy < 0 || ix > size[0] || iy > size[1]) return;
      // a state no better than the same one with a longer piece behind it is not needed
      const k = ((ix * (size[1] + 1) + iy) * 8 + di) * (KD + 1) + run;
      if (best[k] <= c + 1e-9 || best[k - run + KD] <= c + 1e-9) return;
      best[k] = c;
      N.push({ ix, iy, di, run, z, len, c, from, k });
      H.push(c + heur(ix, iy), N.length - 1);
    };
    for (const b of begin) push(b.ix, b.iy, b.di, b.run, b.z, 0, b.c, null);
    let pops = 0;
    /** A step of the state s along the direction di. */
    const go = (s, di, run, c) => {
      const L = LEN[di],
        ix = s.ix + STEP[di][0],
        iy = s.iy + STEP[di][1],
        z = s.z + zd * s1 * L;
      if (ix < 0 || iy < 0 || ix > size[0] || iy > size[1]) return;
      const p = price(ix, iy, z, di);
      if (p !== Infinity) push(ix, iy, di, Math.min(KD, run + (di % 2 ? 3 : 2)), z, s.len + L, c + p * L, s);
    };
    while (H.size()) {
      const f = H.top(),
        s = N[H.pop()];
      if (best[s.k] < s.c - 1e-9) continue;
      if (++pops > RGS.pops) break;
      if (!(++n % 1500)) yield;
      if (visit(s, f)) break;
      if (s.c > limit) break;
      go(s, s.di, s.run, s.c);
      // a bend of 45° after a piece of the least length; two bends one in another — a turn of 90°
      if (s.run >= K)
        for (const q of [1, 7]) {
          go(s, (s.di + q) % 8, 0, s.c + RGS.turn);
          go(s, (s.di + 2 * q) % 8, 0, s.c + 2 * RGS.turn);
        }
    }
    return null;
  }

  // the high run: from the outlet at its height
  const high = W.high || new Map();
  const [px, py] = cell(P1);
  const dOut = flat ? dirOf(leaf.d) : 0;
  const hb = [];
  const z1 = E[2];
  if (flat) {
    const first = { ix: px, iy: py, z: z1, run: KD };
    hb.push({ ...first, di: dOut, c: 0 });
    // an elbow right on the outlet that turns the line aside
    for (const q of [1, 7, 2, 6]) hb.push({ ...first, di: (dOut + q) % 8, c: RGS.turn * (q === 1 || q === 7 ? 1 : 2) });
  } else hb.push({ ix: px, iy: py, z: z1, run: 0, di: 0, c: 0 });
  if (!W.high && (flat || leaf.d[2] < -0.7)) {
    const only = !flat;
    yield* walk(
      hb,
      -1,
      RGS.high,
      () => 0,
      s => {
        const k = s.ix * 4096 + s.iy;
        const o = high.get(k);
        if (!o) high.set(k, [s]);
        else if (o.length < 6 && !o.some(x => x.di === s.di)) o.push(s);
        return only;
      }
    );
  }
  W.high = high;
  if (!high.size) return null;

  // the low run: from the riser (the line) upwards to a cell of the high one
  const begin = J.src
    .map((s, i) => {
      const di = dirOf(s.dir),
        q = asmAt(s.p, [s.dir[0], s.dir[1], 0], l45.a),
        [ix, iy] = cell(q);
      return { ix, iy, di, z: s.z, c: s.c || 0, run: KD, src: i };
    })
    .filter(b => b.ix >= 0 && b.iy >= 0);
  const srcAt = new Map(begin.map(b => [[b.ix, b.iy, b.di, Math.round(b.z)].join(), b.src]));
  const dMin = leg.a + leg.b + 2;
  let win = null;
  const h = (ix, iy) => {
    const a = Math.abs(ix - px),
      b = Math.abs(iy - py);
    return (Math.max(a, b) + Math.min(a, b) * 0.4142) * g;
  };
  const lowWalk = walk(begin, 1, 1e9, h, (s, f) => {
    if (win && f >= win.c) return true;
    for (const t of high.get(s.ix * 4096 + s.iy) || []) {
      const dz = t.z - s.z;
      let c = s.c + t.c;
      if (win && c >= win.c) continue;
      if (dz >= dMin) {
        // a vertical piece: two elbows
        if (s.run < KD || t.run < KD) continue;
        const q = shaft(s.ix, s.iy, s.z, t.z);
        if (q === Infinity) continue;
        c += RGS.drop + q + 2 * RGS.turn;
      } else if (flat && dz > -3 && dz <= Math.max(12, (rd.smax - rd.smin) * 0.6 * (s.len + t.len))) {
        // the two runs meet face to face
        const a = (((s.di + 4 - t.di) % 8) + 8) % 8;
        if (a > 1 && a < 7) continue;
        c += a ? RGS.turn : 0;
      } else continue;
      if (!win || c < win.c) win = { c, s, t };
    }
    return false;
  });
  yield* lowWalk;
  if (!win) return null;
  // the line back: the corners only
  const chain = s => {
    const r = [];
    for (let q = s; q; q = q.from) r.push(q);
    return r;
  };
  const A = chain(win.s).reverse(),
    B = chain(win.t);
  const b0 = A[0];
  const si = srcAt.get([b0.ix, b0.iy, b0.di, Math.round(b0.z)].join());
  const src = J.src[si];
  const line = [[src.p[0], src.p[1], src.z]];
  const add = q => line.push([...xy(q.ix, q.iy), q.z]);
  const corners = list =>
    list.forEach((q, i) => {
      const nx1 = list[i + 1],
        pv = list[i - 1];
      if (!nx1 || !pv) return;
      const u = [q.ix - pv.ix, q.iy - pv.iy],
        w = [nx1.ix - q.ix, nx1.iy - q.iy];
      if (Math.abs(u[0] * w[1] - u[1] * w[0]) > 1e-9 || u[0] * w[0] + u[1] * w[1] < 0) add(q);
    });
  // a bend right at the beginning
  if (A.length > 1 && A[1].di !== A[0].di) add(A[0]);
  corners(A);
  add(win.s);
  if (win.t.z - win.s.z >= dMin) add(win.t);
  corners(B);
  if (B.length > 1 && flat) add(B[B.length - 1]);
  line.push(E.slice());
  return { Q: line.filter((p, i) => !i || rtLen(asmSub(p, line[i - 1])) > 5), src, cost: win.c };
}
