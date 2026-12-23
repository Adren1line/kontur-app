/**
 * blocks/mep/mepm-align
 *
 * «Выставить» of the MEP mode (TASK-mal1): two ports are brought together by the parts that are already there — the program sets the lengths of the
 * pipes, the turns of the fittings about the axes of their joined ports, the slope of the horizontal pipes and, when that is not enough, takes an elbow
 * of another angle of the series or puts an elbow at the free port. Nothing here touches the DOM, the 3D or the document: the plan is computed on a copy
 * of the assembly (mepmAlignPlan) and the editor applies it as one undo step (mepm-ed.js, mepmOp — the guard of the locked parts stays there).
 *
 * The solver. A degree of freedom (a «dof») is a change of one part that moves the side of the assembly beyond it: the length of a pipe (the end on the
 * other side stays, the far end moves along the axis), the turn of a fitting about the axis of its port to the other side, the tilt of a horizontal pipe
 * about the horizontal axis across it through the end that stays. A dof is allowed only when the side it moves holds one of the two ports and not the
 * other, holds no locked part (`part.lock`) and no docked port (the outlet of a fixture, a riser — they never move; the docked port may be the pivot
 * itself). The moved sides are nested, so the place of a port is the product of the exponentials of the dofs from the base to the tip (the «product of
 * exponentials» of a serial chain, the axes taken in the present state). The unknowns are found by Levenberg–Marquardt on the residual: the gap of the
 * ports (mm), the sum of their directions (they must look at each other), the slope of every horizontal pipe that is moved (a sewer — not less than
 * 1/D: Y.slopeMin, sewSlopeMin; not less than it was if it was less already; any — not over ALN.imax), the verticality of the vertical pipes, and a
 * small weight on every change (the least change is taken). The stages go from the mildest: lengths and turns; + tilts; + another elbow of the series
 * (asmSwap, family of the same DN); + an elbow put at the free port (mepmInsert). A part of the assembly that is not fixed at all (no lock, no docking)
 * is moved whole instead (asmConnect — as «Соединить»). The plan is checked by the real operations of the core (asmSetLen, asmRotate) on a copy.
 */
import {
  asmConnect,
  asmGroup,
  asmJointOf,
  asmLinkOf,
  asmMate,
  asmPart,
  asmRotate,
  asmSetLen,
  asmSwap,
  asmW
} from '../assembly/index.js';
import { mepmInsert, mepmRun } from './mepm-core.js';

/**
 * The tolerances and the weights of the solver (not data of a product): tol — the gap of the ports, mm; ang — the angle between their axes, degrees;
 * min — the shortest piece of a pipe the solver leaves, mm; imax — the steepest slope of a horizontal pipe; kd — mm per unit of the direction error;
 * ks — mm per unit of the slope error; starts / iters — the starts and the iterations of a solve.
 */
const ALN = { tol: 0.5, ang: 0.2, min: 20, imax: 0.15, kd: 400, ks: 4000, starts: 8, iters: 70 };

/** a + b of two 3D vectors. */
const alnAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** a − b of two 3D vectors. */
const alnSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The dot product. */
const alnDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The length of a 3D vector. */
const alnLen = a => Math.hypot(a[0], a[1], a[2]);
/** A vector of the unit length (zero stays zero). */
const alnUnit = a => {
  const l = alnLen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** A deep copy of plain data. */
const alnClone = x => JSON.parse(JSON.stringify(x));
/** A number with the decimal comma. */
const alnNum = (v, n = 0) => String(Math.round(v * 10 ** n) / 10 ** n).replace('.', ',');

/* ---- rigid maps { R (3×3, rows), t } ---- */
/** The identity map. */
const alnXI = () => ({
  R: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ],
  t: [0, 0, 0]
});
/** The map of a turn by th radians about the unit axis u through the point c (Rodrigues). */
function alnXRot(u, c, th) {
  const cs = Math.cos(th),
    sn = Math.sin(th),
    k = 1 - cs;
  const [x, y, z] = u;
  const R = [
    [cs + x * x * k, x * y * k - z * sn, x * z * k + y * sn],
    [y * x * k + z * sn, cs + y * y * k, y * z * k - x * sn],
    [z * x * k - y * sn, z * y * k + x * sn, cs + z * z * k]
  ];
  return { R, t: alnSub(c, alnXVec({ R }, c)) };
}
/** The map of a shift by s along u. */
const alnXShift = (u, s) => ({ ...alnXI(), t: [u[0] * s, u[1] * s, u[2] * s] });
/** The vector v turned by the map X (its R only). */
const alnXVec = (X, v) => [alnDot(X.R[0], v), alnDot(X.R[1], v), alnDot(X.R[2], v)];
/** The point p mapped by X. */
const alnXPt = (X, p) => alnAdd(alnXVec(X, p), X.t);
/** The map X ∘ Y (Y first). */
function alnXMul(X, Y) {
  const col = j => [Y.R[0][j], Y.R[1][j], Y.R[2][j]];
  const R = [0, 1, 2].map(i => [0, 1, 2].map(j => alnDot(X.R[i], col(j))));
  return { R, t: alnAdd(alnXVec(X, Y.t), X.t) };
}

/* ---- the graph of the assembly ---- */
/** The ports of the part pt (the kit of the system), cached on the model m. */
function alnPorts(m, pt) {
  let ps = m.ports.get(pt.id);
  if (!ps) m.ports.set(pt.id, (ps = m.kit.ports(pt)));
  return ps;
}
/**
 * The side of the part id beyond its port pivot: the part itself and every part reached through its other ports without passing through it.
 * loop — the side comes back to the mate of the pivot (a ring: the dof would tear it).
 */
function alnSide(m, id, pivot) {
  const c = m.c;
  const set = new Set([id]);
  const front = [];
  for (const q of alnPorts(m, asmPart(c, id))) {
    if (q.id === pivot) continue;
    const o = asmMate(c, { part: id, port: q.id });
    if (o && !set.has(o.part)) {
      set.add(o.part);
      front.push(o.part);
    }
  }
  while (front.length) {
    const u = front.pop();
    for (const l of c.links || []) {
      const v = l.a.part === u ? l.b.part : l.b.part === u ? l.a.part : null;
      if (v == null || v === id || set.has(v)) continue;
      set.add(v);
      front.push(v);
    }
  }
  const pm = asmMate(c, { part: id, port: pivot });
  return { set, loop: !!pm && set.has(pm.part) };
}
/** Whether the part pt is a straight piece of a pipe. */
const alnPipe = pt => !!pt && pt.prm && pt.prm.len != null;
/** The name of a part for the messages. */
const alnName = (m, pt) => (pt ? (m.kit.name ? m.kit.name(m.c, pt) : pt.k) : '?');

/**
 * The dofs of the configuration c for the ports A (a free port of the assembly) and B ({ part, port } of the assembly, or null — the port of another
 * element, it never moves). o.kinds — the kinds allowed ('len', 'rot', 'tilt'); o.free — the locks are ignored (to tell what to unlock).
 * Returns { dofs (sorted: each side from the base to the tip), parts (the ids of the parts that may change), locked, docked (what stopped a dof) }.
 */
function alnDofs(m, A, B, o) {
  const c = m.c,
    Y = m.Y;
  const kinds = new Set(o.kinds || ['len', 'rot']);
  const docked = new Set((c.ext || []).map(x => x.part + ':' + x.port));
  const lockedSeen = new Set(),
    dockSeen = new Set();
  const cands = [];
  for (const pt of c.parts) {
    const ps = alnPorts(m, pt);
    if (ps.length < 2 || pt.prm.host) continue;
    let mine = null;
    for (const q of ps) {
      const key = pt.id + ':' + q.id;
      if (!asmLinkOf(c, { part: pt.id, port: q.id }) && !docked.has(key)) continue;
      if (alnPipe(pt) && q.id !== 'a' && q.id !== 'b') continue;
      const S = alnSide(m, pt.id, q.id);
      if (S.loop) continue;
      const hasA = S.set.has(A.part),
        hasB = !!B && S.set.has(B.part);
      if (hasA === hasB) continue;
      // what holds the side: a locked part, a docked port other than the pivot
      let stop = false;
      for (const id of S.set) {
        const p = asmPart(c, id);
        if (p && p.lock && !o.free) {
          lockedSeen.add(id);
          stop = true;
        }
      }
      for (const x of c.ext || [])
        if (S.set.has(x.part) && !(x.part === pt.id && x.port === q.id)) {
          dockSeen.add(x.part);
          stop = true;
        }
      if (stop) continue;
      const cand = { pt, q, side: hasA ? 'A' : 'B', set: S.set };
      if (!mine || (mine.side === 'B' && cand.side === 'A')) mine = cand;
    }
    if (mine) cands.push(mine);
  }
  // the two sides must not share a part (the maps of the two sides are taken apart)
  const inA = new Set();
  for (const k of cands) if (k.side === 'A') for (const id of k.set) inA.add(id);
  const use = cands.filter(k => k.side === 'A' || ![...k.set].some(id => inA.has(id)));
  const dofs = [];
  for (const k of use) {
    const { pt, q } = k;
    if (alnPipe(pt)) {
      const go = alnPorts(m, pt).find(x => x.id === (q.id === 'a' ? 'b' : 'a'));
      if (!go) continue;
      const u = alnUnit(alnSub(go.p, q.p));
      const len0 = pt.prm.len;
      const st = Y.stock ? Y.stock(pt.prm.d) || [] : [];
      const mx = st.length ? Math.max(...st) : Infinity;
      const tail = new Set(k.set);
      tail.delete(pt.id);
      if (kinds.has('len'))
        dofs.push({
          k: 'len',
          part: pt.id,
          pivot: q.id,
          side: k.side,
          set: tail,
          size: k.set.size - 0.5,
          u,
          c: q.p,
          len0,
          lo: Math.min(0, ALN.min - len0),
          hi: Math.max(0, mx - len0)
        });
      const R = mepmRun(Y, pt);
      if (kinds.has('tilt') && R && !R.vert && Math.abs(u[2]) < 0.3) {
        const h = alnUnit([-u[1], u[0], 0]);
        dofs.push({ k: 'tilt', part: pt.id, pivot: q.id, side: k.side, set: k.set, size: k.set.size, u: h, c: q.p });
      }
    } else if (kinds.has('rot'))
      dofs.push({
        k: 'rot',
        part: pt.id,
        pivot: q.id,
        side: k.side,
        set: k.set,
        size: k.set.size,
        u: alnUnit(q.d),
        c: q.p
      });
  }
  // from the base to the tip: the larger side first
  dofs.sort((a, b) => b.size - a.size);
  return { dofs, parts: [...new Set(use.map(k => k.pt.id))], locked: [...lockedSeen], docked: [...dockSeen] };
}
/** The map of the dof d by its value v (mm for a length, radians for a turn or a tilt). */
const alnMap = (d, v) => (d.k === 'len' ? alnXShift(d.u, v) : alnXRot(d.u, d.c, v));

/**
 * The model of a solve: the ports (their place and direction in the present state), the dofs and the pipes whose slope is watched.
 * T — the target: { p, d } of the port B, or of the port of another element (fixed).
 */
function alnModel(m, A, B, T, o) {
  const c = m.c,
    Y = m.Y;
  const D = alnDofs(m, A, B, o);
  const qa = alnPorts(m, asmPart(c, A.part)).find(q => q.id === A.port);
  const watch = [];
  const moved = new Set();
  for (const d of D.dofs) for (const id of d.set) moved.add(id);
  for (const d of D.dofs) moved.add(d.part);
  for (const id of moved) {
    const pt = asmPart(c, id);
    const R = alnPipe(pt) ? mepmRun(Y, pt) : null;
    if (!R || R.len < 1) continue;
    const v = alnUnit(alnSub(R.to, R.from));
    const hz = Math.hypot(v[0], v[1]);
    const i0 = hz > 1e-9 ? -v[2] / hz : 0;
    const w = { id, v, dofs: D.dofs.filter(d => d.set.has(id)) };
    if (hz > 0.98 && Math.abs(i0) <= 0.2) {
      w.hor = true;
      const mn = !o.noSlope && Y.slopeMin ? Y.slopeMin(pt.prm.d) || 0 : null;
      // a slope already less than 1/D may stay as it is, but a pipe the plan tilts gets 1/D (alnSolve makes it strict then)
      w.min = mn != null ? Math.min(mn, i0) : null;
      w.mn = mn;
      w.i0 = i0;
      w.max = Math.max(ALN.imax, Math.abs(i0));
    } else if (hz < 0.02) w.vert = true;
    else continue;
    watch.push(w);
  }
  return { A: { p: qa.p, d: qa.d }, T, dofs: D.dofs, D, watch, side: o.side };
}
/** The scale of a dof: mm per unit of its value (a turn of 1 rad weighs as 300 mm of a length). */
const alnScale = d => (d.k === 'len' ? 1 : 300);
/**
 * The weights of the change of the dofs (the least change — fewest parts): a dof nearer to the tip of its side (the port that moves) is cheaper, and a
 * dof that already changes much gets cheaper still (iteratively reweighted least squares ≈ the sum of the changes, not of their squares: one pipe takes
 * the whole difference instead of every pipe of the line taking a part of it).
 */
function alnWeights(M, q) {
  const tip = { A: 0, B: 0 };
  const w = new Array(M.dofs.length);
  for (let i = M.dofs.length - 1; i >= 0; i--) {
    const d = M.dofs[i];
    const rank = 1 + 0.3 * tip[d.side]++;
    w[i] = rank / Math.sqrt(Math.abs(q ? q[i] : 0) * alnScale(d) + 1);
  }
  return w;
}
/**
 * The residual of the model M for the values q (one per dof): the gap of the ports (mm), the error of the directions (×kd), the slopes and the
 * verticality of the watched pipes (×ks), the change itself (×wr — the least change wins). Also returns gap and ang (degrees) of the ports.
 */
function alnRes(M, q, wr) {
  let GA = alnXI(),
    GB = alnXI();
  M.dofs.forEach((d, i) => {
    const X = alnMap(d, q[i]);
    if (d.side === 'A') GA = alnXMul(GA, X);
    else GB = alnXMul(GB, X);
  });
  const pa = alnXPt(GA, M.A.p),
    da = alnXVec(GA, M.A.d);
  const pb = alnXPt(GB, M.T.p),
    db = alnXVec(GB, M.T.d);
  const r = [...alnSub(pa, pb), ...alnAdd(da, db).map(v => v * ALN.kd)];
  let viol = 0;
  const flat = [];
  for (const w of M.watch) {
    let G = alnXI();
    for (const d of w.dofs) G = alnXMul(G, alnMap(d, q[M.dofs.indexOf(d)]));
    const v = alnXVec(G, w.v);
    const hz = Math.hypot(v[0], v[1]);
    if (w.hor) {
      const i = hz > 1e-9 ? -v[2] / hz : 0;
      const lo = w.min != null ? Math.max(0, w.min - i) : 0,
        hi = Math.max(0, Math.abs(i) - w.max);
      r.push(lo * ALN.ks, hi * ALN.ks);
      viol = Math.max(viol, lo, hi);
      if (w.mn != null && w.min < w.mn && i < w.mn - 1e-6 && Math.abs(i - w.i0) > 1e-4) flat.push(w);
    } else {
      r.push(v[0] * ALN.ks, v[1] * ALN.ks);
      viol = Math.max(viol, hz > 2e-3 ? hz : 0);
    }
  }
  if (wr) M.dofs.forEach((d, i) => r.push(q[i] * wr * alnScale(d) * (M.wt ? M.wt[i] : 1)));
  const ca = Math.max(-1, Math.min(1, -alnDot(alnUnit(da), alnUnit(db))));
  return { r, gap: alnLen(alnSub(pa, pb)), ang: (Math.acos(ca) * 180) / Math.PI, viol, flat };
}
/** Solves the square system A x = b (Gauss with the choice of the pivot); null when singular. */
function alnGauss(A, b) {
  const n = b.length,
    M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    if (Math.abs(M[p][i]) < 1e-14) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / M[i][i];
      if (f) for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}
/** Levenberg–Marquardt over the residual of the model from q0 within the bounds of the lengths; wr — the weight of the change. Returns q. */
function alnLM(M, q0, wr, iters) {
  const n = M.dofs.length;
  const clamp = q =>
    q.map((v, i) =>
      M.fix && M.fix.has(i) ? 0 : M.dofs[i].k === 'len' ? Math.max(M.dofs[i].lo, Math.min(M.dofs[i].hi, v)) : v
    );
  const cost = q => alnRes(M, q, wr).r.reduce((s, v) => s + v * v, 0);
  let q = clamp(q0.slice()),
    f = cost(q),
    mu = 1e-3;
  for (let it = 0; it < iters && f > 1e-12; it++) {
    const r0 = alnRes(M, q, wr).r;
    const J = M.dofs.map((d, j) => {
      const h = d.k === 'len' ? 1e-3 : 1e-6;
      const q1 = q.slice();
      q1[j] += h;
      const r1 = alnRes(M, q1, wr).r;
      return r1.map((v, i) => (v - r0[i]) / h);
    });
    const H = J.map(a => J.map(b => a.reduce((s, v, i) => s + v * b[i], 0)));
    const g = J.map(a => a.reduce((s, v, i) => s + v * r0[i], 0));
    let done = false;
    for (let k = 0; k < 12 && !done; k++) {
      const A = H.map((row, i) => row.map((v, j) => (i === j ? v + mu * (v + 1e-9) : v)));
      const dx = alnGauss(
        A,
        g.map(v => -v)
      );
      if (!dx) {
        mu *= 10;
        continue;
      }
      const qn = clamp(q.map((v, i) => v + dx[i]));
      const fn = cost(qn);
      if (fn < f) {
        const small = dx.every((v, i) => Math.abs(v) < (M.dofs[i].k === 'len' ? 1e-5 : 1e-9));
        q = qn;
        f = fn;
        mu = Math.max(1e-9, mu / 4);
        done = true;
        if (small) it = iters;
      } else mu *= 5;
    }
    if (!done) break;
  }
  return q;
}
/** An angle brought to (−π, π]. */
const alnWrap = a => {
  let x = a % (2 * Math.PI);
  if (x > Math.PI) x -= 2 * Math.PI;
  if (x <= -Math.PI) x += 2 * Math.PI;
  return x;
};
/**
 * Solves the model: the start from the present state, then the starts with the fittings turned by a quarter, a half … (a fixed sequence: the same
 * plan every time). Returns { q, ok, gap, ang, viol } of the first plan that meets the tolerances, or the best one found.
 */
function alnSolve(M) {
  const n = M.dofs.length;
  const turns = [Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let best = null,
    strict = 0;
  for (let s = 0; s < ALN.starts; s++) {
    const q0 = M.dofs.map(d => (s && d.k === 'rot' && rnd() < 0.6 ? turns[Math.floor(rnd() * turns.length)] : 0));
    let q = q0;
    M.wt = alnWeights(M, null);
    for (let k = 0; k < 4; k++) {
      q = alnLM(M, q, 0.02, ALN.iters);
      M.wt = alnWeights(M, q);
    }
    q = alnLM(M, q, 1e-5, ALN.iters);
    q = q.map((v, i) => (M.dofs[i].k === 'len' ? v : alnWrap(v)));
    const R = alnRes(M, q, 0);
    let ok = R.gap <= ALN.tol && R.ang <= ALN.ang && R.viol <= 1e-5;
    // a flat pipe (less than 1/D before) that the plan tilts must get 1/D: the start is solved again with the strict bound for it
    if (ok && R.flat.length) {
      if (strict++ < 3) {
        for (const w of R.flat) w.min = w.mn;
        s--;
        continue;
      }
      ok = false;
    }
    const res = { q, ok, gap: R.gap, ang: R.ang, viol: R.viol };
    if (ok) return alnPrune(M, res);
    if (!best || R.gap + R.ang * 10 < best.gap + best.ang * 10) best = res;
    if (!n) break;
  }
  return best || { q: [], ok: false, gap: Infinity, ang: 180, viol: 0 };
}
/**
 * Fewer parts changed: the dofs with the smallest change are tried at zero one by one (the others solve again); a dof stays at zero when the ports
 * still meet. Returns the solution (the same object when nothing could be dropped).
 */
function alnPrune(M, res) {
  const ok = R => R.gap <= ALN.tol && R.ang <= ALN.ang && R.viol <= 1e-5 && !R.flat.length;
  const order = M.dofs
    .map((d, i) => ({ i, x: Math.abs(res.q[i]) * alnScale(d) }))
    .filter(o => o.x > 1e-6)
    .sort((a, b) => a.x - b.x);
  let best = res;
  M.fix = new Set();
  for (const o of order) {
    if (order.length - M.fix.size <= 1) break;
    M.fix.add(o.i);
    const q = alnLM(M, alnLM(M, best.q, 0.02, ALN.iters), 1e-5, ALN.iters).map((v, i) =>
      M.dofs[i].k === 'len' ? v : alnWrap(v)
    );
    const R = alnRes(M, q, 0);
    if (ok(R)) best = { q, ok: true, gap: R.gap, ang: R.ang, viol: R.viol };
    else M.fix.delete(o.i);
  }
  M.fix = null;
  return best;
}
/**
 * Applies the values q of the dofs of the model M to the configuration c by the operations of the core, from the tip to the base (the axes of every dof
 * are those of the present state, so the order is the one of the product of exponentials). Returns the messages of the core.
 */
function alnApply(m, M, q) {
  const c = m.c,
    Y = m.Y,
    msgs = [];
  for (let i = M.dofs.length - 1; i >= 0; i--) {
    const d = M.dofs[i],
      v = q[i];
    if (d.k === 'len') {
      if (Math.abs(v) < 1e-4) continue;
      const r = asmSetLen(Y, c, d.part, d.len0 + v, { anchor: d.pivot });
      if (!r.ok) return { err: r.msgs.join(' ') };
      msgs.push(...r.msgs);
    } else if (Math.abs(v) > 1e-9) msgs.push(...asmRotate(Y.kit, c, [...d.set], d.u, (v * 180) / Math.PI, d.c));
  }
  m.ports.clear();
  return { msgs };
}

/**
 * The target of the port B in the axes of the assembly e: a port of the assembly ({ part, port }) or a port of another element (an item of mepmXPorts:
 * { ent, port, pw, dw, raw }). Returns { p, d, q (a port record for the rule of the joint), ref | xp } or { err }.
 */
function alnTarget(m, e, B) {
  if (B && B.ent != null) {
    const W = asmW(e);
    const x = m.Y.xport && B.raw ? m.Y.xport(B.raw) : null;
    const dw = B.dw || (x && x.dir) || [0, 0, -1];
    const p = W.inv(B.pw),
      d = alnUnit(alnSub(W.inv(dw), W.inv([0, 0, 0])));
    const q = { id: B.port, p, d, kind: (x && x.conn) || B.conn || 'spig', pd: B.pd, sys: m.Y.med, stop: 0 };
    return { p, d, q, xp: B };
  }
  const pt = B ? asmPart(m.c, B.part) : null;
  const q = pt ? alnPorts(m, pt).find(x => x.id === B.port) : null;
  if (!q) return { err: 'Второй порт не найден' };
  return { p: q.p, d: q.d, q, ref: { part: B.part, port: B.port } };
}
/** Whether the port ref of the configuration c is free: not linked, not docked, not closed. */
function alnFree(m, ref) {
  const pt = asmPart(m.c, ref.part);
  const q = pt ? alnPorts(m, pt).find(x => x.id === ref.port) : null;
  if (!q) return { err: 'Порт не найден' };
  if (q.closed) return { err: 'Порт закрыт' };
  if (asmLinkOf(m.c, ref)) return { err: 'Порт уже соединён: сначала разъедините его' };
  if ((m.c.ext || []).some(x => x.part === ref.part && x.port === ref.port))
    return { err: 'Порт состыкован с прибором или стояком: сначала отстыкуйте его' };
  return { q };
}
/** The parts of the configuration that hold their place: locked (`part.lock`) or docked with another element. */
const alnHeld = (c, ids) =>
  ids.some(id => {
    const p = asmPart(c, id);
    return (p && p.lock) || (c.ext || []).some(x => x.part === id);
  });

/**
 * The editable chain between the port A and the port B (for the highlight while the second port is chosen): { parts — the ids of the parts the
 * solver may change, locked, docked — the ids that hold a side, whole: 'A' | 'B' | '' — a part of the assembly that is not fixed and moves whole }.
 */
export function mepmAlignChain(Y, e, A, B) {
  const m = { Y, kit: Y.kit, c: e, ports: new Map() };
  const Bref = B && B.ent == null ? B : null;
  const whole = alnWhole(m, A, Bref);
  if (whole) return { parts: whole.ids, locked: [], docked: [], whole: whole.side };
  const D = alnDofs(m, A, Bref, { kinds: ['len', 'rot', 'tilt'] });
  return { parts: D.parts, locked: D.locked, docked: D.docked, whole: '' };
}
/**
 * The side moved whole: when A and B are in different groups of linked parts and one group holds nothing (no lock, no docking), that group goes to the
 * other port as by «Соединить». Returns { side: 'A' | 'B', ids } or null.
 */
function alnWhole(m, A, Bref) {
  const c = m.c;
  const gA = asmGroup(c, A.part);
  if (Bref && gA.includes(Bref.part)) return null;
  if (!alnHeld(c, gA)) return { side: 'A', ids: gA };
  if (Bref) {
    const gB = asmGroup(c, Bref.part);
    if (!alnHeld(c, gB)) return { side: 'B', ids: gB };
  }
  return null;
}
/** Links (or docks) the ports A and B of the configuration c when they meet (≤ 2 mm). */
function alnJoin(m, A, T) {
  const c = m.c;
  const qa = alnPorts(m, asmPart(c, A.part)).find(q => q.id === A.port);
  if (!qa) return false;
  if (T.ref) {
    const qb = alnPorts(m, asmPart(c, T.ref.part)).find(q => q.id === T.ref.port);
    if (!qb || alnLen(alnSub(qa.p, qb.p)) > 2) return false;
    if (!asmLinkOf(c, A) && !asmLinkOf(c, T.ref)) c.links.push({ a: { ...A }, b: { ...T.ref } });
    return true;
  }
  if (alnLen(alnSub(qa.p, T.p)) > 2) return false;
  (c.ext || (c.ext = [])).push({ part: A.part, port: A.port, to: { ent: T.xp.ent, port: T.xp.port } });
  return true;
}
/** The whole group moved to the other port (asmConnect; a port of another element — through a stand-in part, as mepmStartAt). */
function alnMoveWhole(m, A, T, w) {
  const c = m.c,
    kit = m.kit;
  if (w.side === 'B') return asmConnect(kit, c, T.ref, A, w.ids);
  if (T.ref) return asmConnect(kit, c, A, T.ref, w.ids);
  const stub = {
    id: '~x',
    k: '~x',
    p: T.p.slice(),
    r: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ],
    prm: {}
  };
  const kitX = { ...kit, ports: pt => (pt.id === '~x' ? [T.q] : kit.ports(pt)) };
  c.parts.push(stub);
  const r = asmConnect(kitX, c, A, { part: '~x', port: T.q.id }, w.ids);
  c.parts = c.parts.filter(x => x.id !== '~x');
  c.links = c.links.filter(l => l.a.part !== '~x' && l.b.part !== '~x');
  return r;
}
/** The elbows of the palette for the port q: two ports of its DN that do not look apart (not a coupling). */
function alnElbows(m, q) {
  const Y = m.Y;
  const items = Y.palette ? Y.palette() : [];
  const out = [];
  for (const it of items) {
    if (it.fit && it.fit !== 'elbow') continue;
    const probe = m.kit.make(it.kind, { prm: it.prm });
    const ps = m.kit.ports(probe).filter(x => !x.closed);
    if (ps.length !== 2 || ps.some(x => x.pd !== q.pd)) continue;
    const ang = (Math.acos(Math.max(-1, Math.min(1, -alnDot(ps[0].d, ps[1].d)))) * 180) / Math.PI;
    if (ang < 1) continue;
    out.push({ ...it, ang });
  }
  return out.sort((a, b) => a.ang - b.ang);
}
/** The angle of a part (an elbow): the angle between the axes of its two ports, degrees (0 — not a bend). */
function alnBend(m, pt) {
  const ps = alnPorts(m, pt).filter(x => !x.closed);
  if (ps.length !== 2) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, -alnDot(ps[0].d, ps[1].d)))) * 180) / Math.PI;
}

/**
 * One try: the model of the configuration m.c for the ports A, B solved with the kinds of the dofs; on success the configuration is changed by the
 * operations of the core and the ports are joined. Returns { ok, M, q, gap, ang } (m.c is changed only when ok).
 */
function alnTry(m, A, B, o) {
  const T = alnTarget(m, m.c, B);
  if (T.err) return { ok: false, gap: Infinity, ang: 180 };
  const M = alnModel(m, A, T.ref || null, T, o);
  if (!M.dofs.length) return { ok: false, M, gap: alnLen(alnSub(M.A.p, T.p)), ang: 180, none: true };
  const S = alnSolve(M);
  if (!S.ok) return { ok: false, M, ...S };
  const keep = alnClone(m.c);
  const r = alnApply(m, M, S.q);
  if (r.err || !alnJoin(m, A, alnTarget(m, m.c, B))) {
    Object.assign(m.c, keep);
    m.ports.clear();
    return { ok: false, M, ...S, err: r.err };
  }
  return { ok: true, M, ...S, msgs: r.msgs };
}
/** The lines «что изменится» of a solved try: the lengths and the turns that changed, with the names of the parts (the slopes — alnDone). */
function alnLines(m, c0, M, q) {
  const out = [];
  const name = id => alnName({ ...m, c: c0 }, asmPart(c0, id));
  M.dofs.forEach((d, i) => {
    const v = q[i];
    if (d.k === 'len' && Math.abs(v) >= 0.5)
      out.push({ part: d.part, k: 'len', n: `${name(d.part)}: длина ${alnNum(d.len0)} → ${alnNum(d.len0 + v)} мм` });
    else if (d.k === 'rot' && Math.abs(v) >= 0.0009)
      out.push({
        part: d.part,
        k: 'rot',
        n: `${name(d.part)}: поворот ${v > 0 ? '+' : '−'}${alnNum((Math.abs(v) * 180) / Math.PI, 1)}°`
      });
  });
  // the slopes are told by alnDone as they come out after the whole change (the turns of the fittings before a pipe change its slope too)
  return { out };
}
/** The slope of a horizontal piece id of the configuration c along the flow, mm per m (null — not a horizontal piece: steeper than 200 mm/m). */
function alnSlope(Y, c, id) {
  const R = mepmRun(Y, asmPart(c, id));
  return R && !R.vert && Math.abs(R.i) <= 0.2 ? R.i * 1000 : null;
}

/**
 * Plans «Выставить» of the assembly e: the free port A ({ part, port }) of the assembly is brought to the port B — a free port of the assembly
 * ({ part, port }) or the port of another element (an item of mepmXPorts: { ent, port, pw, dw, raw }). Nothing in e is changed: the plan is a new
 * configuration. Returns
 *   { ok: true, cfg: { parts, links, ext }, lines: [{ part, k, n }], text (one line «что изменится»), changed (the ids of the parts that change or
 *     move), stage ('none' | 'whole' | 'len' | 'tilt' | 'swap' | 'insert'), gap, ang }
 * or { ok: false, err (the reason), hint (what to unlock or to add), parts (the editable chain) }.
 */
export function mepmAlignPlan(Y, e, A, B) {
  if (!Y || !e) return { ok: false, err: 'Нет сборки' };
  const c0 = { parts: e.parts, links: e.links, ext: e.ext || [] };
  const mk = c => ({ Y, kit: Y.kit, c, ports: new Map() });
  const m0 = mk(c0);
  const fa = alnFree(m0, A);
  if (fa.err) return { ok: false, err: 'Первый порт: ' + fa.err };
  const Bref = B && B.ent == null ? B : null;
  if (Bref) {
    if (Bref.part === A.part) return { ok: false, err: 'Порты одной детали не сводятся: укажите порт другой детали' };
    const fb = alnFree(m0, Bref);
    if (fb.err) return { ok: false, err: 'Второй порт: ' + fb.err };
  } else if (!B || B.ent == null) return { ok: false, err: 'Укажите второй порт' };
  else if (B.used) return { ok: false, err: 'Этот выпуск уже занят другой сборкой' };
  const T0 = alnTarget(m0, e, B);
  if (T0.err) return { ok: false, err: T0.err };
  // the joint of the two ports by the rules of the series (asmJoint)
  const j = asmJointOf(fa.q, T0.q);
  if (j.st === 'bad') return { ok: false, err: `Порты не соединяются: ${j.why || 'правило стыка запрещает'}` };
  if (j.st === 'via')
    return {
      ok: false,
      err: `Порты не соединяются напрямую${j.why ? ': ' + j.why : ''}`,
      hint: j.via
        ? `Нужен переход: ${[j.via.art, j.via.name].filter(Boolean).join(' ')} — поставьте его на один из портов`
        : ''
    };
  // with the place of the assembly: the port of another element is brought into its axes (alnTarget)
  const base = () => alnClone({ p: e.p, z: e.z, rot: e.rot, parts: e.parts, links: e.links, ext: e.ext || [] });
  const done = (m, stage, lines, extra) => alnDone(Y, e, m.c, stage, lines, extra);
  // already together: only the link
  const g0 = alnLen(alnSub(fa.q.p, T0.p)),
    a0 = (Math.acos(Math.max(-1, Math.min(1, -alnDot(fa.q.d, T0.d)))) * 180) / Math.PI;
  if (g0 <= 2 && a0 <= ALN.ang) {
    const m = mk(base());
    alnJoin(m, A, alnTarget(m, m.c, B));
    return done(m, 'none', [], {});
  }
  // a group that holds nothing goes whole
  const w = alnWhole(m0, A, Bref);
  if (w) {
    const m = mk(base());
    const r = alnMoveWhole(m, A, alnTarget(m, m.c, B), w);
    m.ports.clear();
    if (r.ok && (w.side === 'B' || !Bref ? alnJoin(m, A, alnTarget(m, m.c, B)) : true))
      return done(
        m,
        'whole',
        [
          {
            part: w.side === 'A' ? A.part : Bref.part,
            k: 'whole',
            n: `Перенесена целиком незакреплённая часть: ${w.ids.length} дет.`
          }
        ],
        {}
      );
  }
  const t0 = Date.now();
  const tryKinds = (m, kinds, o2) => alnTry(m, A, B, { kinds, ...(o2 || {}) });
  // 1 — lengths and turns; 2 — and the tilts
  let last = null;
  for (const [stage, kinds] of [
    ['len', ['len', 'rot']],
    ['tilt', ['len', 'rot', 'tilt']]
  ]) {
    const m = mk(base());
    const r = tryKinds(m, kinds);
    last = r;
    if (r.ok) return done(m, stage, alnLines(m, c0, r.M, r.q).out, { r });
  }
  // 3 — an elbow of another angle of the series instead of one of the chain
  const all = ['len', 'rot', 'tilt'];
  const chain = alnDofs(m0, A, Bref, { kinds: all });
  const elbows = chain.dofs.filter(d => d.k === 'rot' && alnBend(m0, asmPart(c0, d.part)) > 1);
  for (const d of elbows) {
    const pt = asmPart(c0, d.part);
    const a = alnBend(m0, pt);
    const fam = (Y.family ? Y.family(pt) : []).filter(f => !f.other && !(f.prm && pt.prm && f.prm.rec === pt.prm.rec));
    const alts = fam
      .map(f => ({ f, ang: alnBend(m0, Y.kit.make(f.kind, { prm: f.prm })) }))
      .filter(x => x.ang > 1 && Math.abs(x.ang - a) > 0.5)
      .sort((x, y) => Math.abs(x.ang - a) - Math.abs(y.ang - a));
    for (const x of alts) {
      if (Date.now() - t0 > 6000) break;
      const m = mk(base());
      const s = asmSwap(Y, m.c, d.part, { kind: x.f.kind, prm: { ...x.f.prm } }, { keep: true, anchor: d.pivot });
      m.ports.clear();
      if (!s.ok) continue;
      const r = tryKinds(m, all);
      if (r.ok)
        return done(
          m,
          'swap',
          [
            { part: d.part, k: 'swap', n: `${alnName(m0, pt)} → ${alnName(m, asmPart(m.c, d.part))}` },
            ...alnLines(m, c0, r.M, r.q).out.filter(l => l.part !== d.part || l.k !== 'rot')
          ],
          { r }
        );
    }
  }
  // 4 — an elbow put at a free port that moves (A; B when it is a port of the assembly on a side that moves)
  const ends = [{ ref: A, q: fa.q, side: 'A' }];
  if (Bref) ends.push({ ref: Bref, q: T0.q, side: 'B' });
  for (const end of ends) {
    if (!chain.dofs.some(d => d.side === end.side)) continue;
    for (const it of alnElbows(m0, end.q)) {
      if (Date.now() - t0 > 9000) break;
      for (let tab = 0; tab < 2; tab++) {
        const m = mk(base());
        const ins = mepmInsert(Y, m.c, it, end.ref, tab, 0);
        m.ports.clear();
        if (!ins.part || !ins.next) continue;
        const A2 = end.side === 'A' ? ins.next : A,
          B2 = end.side === 'A' ? B : ins.next;
        const r = alnTry(m, A2, B2, { kinds: all });
        if (r.ok)
          return done(
            m,
            'insert',
            [
              { part: ins.part.id, k: 'insert', n: `добавлен ${alnName(m, ins.part)}` },
              ...alnLines(m, c0, r.M, r.q).out
            ],
            { r }
          );
      }
    }
  }
  return alnWhy(Y, mk, base, A, B, Bref, chain, last);
}
/**
 * The reason of a refusal and what to do: nothing may change between the ports (locked parts, dockings), the slope of the sewer would be less than
 * 1/D, or the chain has too few joints (a pipe or an elbow is needed).
 */
function alnWhy(Y, mk, base, A, B, Bref, chain, last) {
  const m0 = mk(base());
  const names = ids => ids.map(id => `«${alnName(m0, asmPart(m0.c, id))}»`).join(', ');
  const all = ['len', 'rot', 'tilt'];
  // would it go without the locks? with any slope?
  const freeOK = chain.locked.length > 0 && alnTry(mk(base()), A, B, { kinds: all, free: true }).ok;
  const unlock = freeOK ? ` Свести можно, если открепить: ${names(chain.locked)}.` : '';
  if (!chain.dofs.length)
    return {
      ok: false,
      err: 'Между портами нет деталей, которые можно менять',
      hint:
        (freeOK
          ? `Открепите: ${names(chain.locked)}. `
          : chain.locked.length
            ? `Закреплены: ${names(chain.locked)}. `
            : '') +
        (chain.docked.length ? `Состыкованы с прибором или стояком: ${names(chain.docked)}. ` : '') +
        (freeOK ? '' : 'Добавьте трубу и отвод между портами'),
      parts: chain.parts
    };
  if (Y.slopeMin && chain.dofs.length && alnTry(mk(base()), A, B, { kinds: all, noSlope: true }).ok)
    return {
      ok: false,
      err: 'Свести можно только с уклоном канализации меньше 1/D (против стока)',
      hint: `Уклон не меньше 1/D (СП 30.13330.2020, п. 19.1): измените высоту второго порта или добавьте отвод.${unlock}`,
      parts: chain.parts
    };
  if (freeOK)
    return {
      ok: false,
      err: 'Свести нельзя, не сдвинув закреплённые детали',
      hint: `Открепите: ${names(chain.locked)} — или закрепите другую сторону`,
      parts: chain.parts
    };
  const gap = last && isFinite(last.gap) ? alnNum(last.gap) : '?',
    ang = last && isFinite(last.ang) ? alnNum(last.ang, 1) : '?';
  return {
    ok: false,
    err: `Не хватает подвижности цепочки: остаётся ${gap} мм и ${ang}°`,
    hint: 'Добавьте трубу или отвод между портами, или откройте замок у детали цепочки',
    parts: chain.parts
  };
}
/** The plan as the caller gets it: the new configuration, the lines «что изменится» (with the slopes as they come out) and the ids that change. */
function alnDone(Y, e, c1, stage, lines, extra) {
  const c0 = { parts: e.parts, links: e.links, ext: e.ext || [] };
  const L = lines.slice();
  const told = new Set(L.map(l => l.part));
  const changed = [];
  const nm = (c, pt) => (Y.kit.name ? Y.kit.name(c, pt) : pt.k);
  for (const pt of c1.parts) {
    const p0 = asmPart(c0, pt.id);
    if (!p0 || JSON.stringify([p0.p, p0.r, p0.prm, p0.k]) !== JSON.stringify([pt.p, pt.r, pt.prm, pt.k]))
      changed.push(pt.id);
    if (!p0 || pt.prm.host) continue;
    const i0 = alnSlope(Y, c0, pt.id),
      i1 = alnSlope(Y, c1, pt.id);
    if (
      i0 != null &&
      i1 != null &&
      Math.abs(i1 - i0) >= 0.2 &&
      (told.has(pt.id) || (extra.r && extra.r.M && extra.r.M.watch.some(w => w.id === pt.id)))
    )
      L.push({ part: pt.id, k: 'slope', n: `${nm(c0, p0)}: уклон ${alnNum(i0, 1)} → ${alnNum(i1, 1)} мм/м` });
  }
  const moved = changed.filter(id => !L.some(l => l.part === id) && !asmPart(c1, id).prm.host).length;
  if (moved) L.push({ part: null, k: 'move', n: `сдвинутся вместе с цепочкой: ${moved} дет.` });
  const text = L.length ? L.map(l => l.n).join('; ') : 'Порты уже сходятся — будут соединены';
  const r = extra.r || {};
  return {
    ok: true,
    cfg: { parts: c1.parts, links: c1.links, ext: c1.ext || [] },
    lines: L,
    text,
    changed,
    stage,
    gap: r.gap || 0,
    ang: r.ang || 0
  };
}
