/**
 * blocks/electrical/cable-hops
 *
 * The cables of a level laid clear of one another (wr1). The planner (routing.js) gives every cable its corners in plan (`R.sk`); here every end gets its own place (the knock-out of the box, a row over the
 * panel, round a light), the cables that lie on one line move side by side, the crossings — with cables, their drops, pipes and beams — change the height along the route (`R.lv`, `R.hops`), and
 * the axis is built in space with every bend of the radius of the conduit (`cable-bends.js`). The 3D, the lengths, the holders and the specification take this axis (`R.pts3`).
 */
import { S, visible } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { NV, XT } from '../../core/xt.js';
import { byId, lvCur, scrMinAll } from '../building/index.js';
import { insTh, pipeAxisZ, pipeZ } from '../plumbing/index.js';
import { devF, devS } from '../routing/index.js';
import { boxEndPts, boxReach, boxSlotX } from './backboxes.js';
import {
  bendLeg,
  curveAt,
  dir2,
  jogLen,
  planCurve,
  rampPts,
  roomyCorners,
  roundCorners3,
  tidyCorners
} from './cable-bends.js';
import { clipB, clipSize, clipsOn } from './conduit-clips.js';
import { RTE, measureRoute, routeAll, wireBendR, wireRoute } from './routing.js';

/** The gap between the axes of two conduits side by side, mm: the holders touch (the width B of a holder); without holders — 4 mm between the conduits. */
const sidePitch = (a, b) => (clipsOn() && clipSize(a) && clipSize(b) ? (clipB(a) + clipB(b)) / 2 : (a + b) / 2 + 4);
/** The least distance of the axes of two conduits that cross, mm. */
const crossGap = (a, b) => (a + b) / 2 + 2;
/** The cross product of two vectors in plan. */
const cross2 = (u, v) => u[0] * v[1] - u[1] * v[0];
/** The distance of two points in plan, mm. */
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The crossing of the line p + u t with the line q + v t; null — they are nearly parallel. */
function meet2(p, u, q, v) {
  const d = cross2(u, v);
  if (Math.abs(d) < 0.3) return null;
  const t = cross2([q[0] - p[0], q[1] - p[1]], v) / d;
  return [p[0] + u[0] * t, p[1] + u[1] * t];
}
/** Moves the start of the corners C by v: the first leg goes along with it, a step in its middle where the next leg cannot take it up. */
function moveStart(C, v) {
  const a = [C[0][0] + v[0], C[0][1] + v[1]],
    u = dir2(C[0], C[1]),
    side = Math.abs(cross2(u, v));
  if (side < 0.3) return [a, ...C.slice(1)];
  if (C.length > 2) {
    const X = meet2(a, u, C[1], dir2(C[1], C[2]));
    if (X && dist2(X, C[1]) < 3 * side + 1 && (C.length > 3 || dist2(X, C[2]) > 1)) return [a, X, ...C.slice(2)];
  }
  const m = dist2(C[0], C[1]) / 2,
    al = u[0] * v[0] + u[1] * v[1];
  return [a, [a[0] + u[0] * (m - al), a[1] + u[1] * (m - al)], [C[0][0] + u[0] * m, C[0][1] + u[1] * m], ...C.slice(1)];
}
/** The corners from the other end when on. */
const flip = (C, on) => (on ? C.slice().reverse() : C);
/** The cables of the open level with their corners and their ends: the ends stand on their own places. */
function wireRuns() {
  const list = [],
    at = new Map();
  for (const e of S.ents) {
    if (e.type !== 'wire' || !visible(e)) continue;
    const R = RTE.m.get(e.id);
    if (!R || !R.sk || R.sk.Q.length < 2) continue;
    const W = {
      e,
      R,
      g: R.gof,
      r: wireBendR(R.gof, R.od),
      zR: R.zR,
      dir: R.method === 'floor' ? 1 : -1,
      E: [R.sk.A, R.sk.B].map(q => ({ ...q })),
      C: R.sk.Q.map(p => p.slice())
    };
    // the two ends of a cable may stand at one place: a leg of no length has no direction
    if (dist2(W.C[0], W.C[W.C.length - 1]) < 1 && W.C.length < 3) W.C[1] = [W.C[1][0] + 1, W.C[1][1]];
    // the drop in a wall is the first corner: the leg out of the wall belongs to the route
    W.E.forEach((E, i) => {
      if (E.k !== 'w') return;
      const C = flip(W.C, i);
      if (R.method === 'wall' && Math.abs(cross2(dir2(C[0], C[1]), E.f)) > 0.5) return;
      if (R.method === 'wall' && C.length > 2 && dist2(E.pin, C[1]) < 2 * W.r) {
        // the run in the wall passes beside the drop: the cable turns down from it at once, there is no place for a leg between them
        W.C = flip(C.slice(1), i);
        return;
      }
      W.C = flip([E.pin.slice(), ...(R.method === 'wall' ? C.slice(1) : C)], i);
      E.out = true;
    });
    W.C = tidyCorners(W.C, W.r);
    // a run along the wall stands off its drop by the two bends
    W.E.forEach((E, i) => {
      const C = flip(W.C, i),
        l = dist2(C[0], C[1]),
        v = 2 * W.r + 2 - l;
      if (!E.out || C.length < 4 || v <= 0 || l < 1 || Math.abs(cross2(dir2(C[0], C[1]), dir2(C[1], C[2]))) < 0.9)
        return;
      const u = dir2(C[0], C[1]);
      for (const k of [1, 2]) C[k] = [C[k][0] + u[0] * v, C[k][1] + u[1] * v];
      W.C = flip(C, i);
    });
    // the cable goes from one face of a wall to the other over its top
    W.over = W.C.length === 2 && W.E.every(E => E.out) && dist2(W.C[0], W.C[1]) < 4 * W.r;
    list.push(W);
    W.E.forEach((E, i) => {
      const id = i ? e.to : e.from;
      if (id == null || E.k === 'n' || E.port) return;
      const k = E.k + id;
      (at.get(k) || at.set(k, []).get(k)).push({ W, E, i });
    });
  }
  list.sort((a, b) => a.e.id - b.e.id);
  const shift = ({ W, i }, v) => (W.C = flip(moveStart(flip(W.C, i), v), i));
  const drops = [];
  for (const L of at.values()) {
    const { E, W: W0, i: i0 } = L[0],
      d = byId(i0 ? W0.e.to : W0.e.from);
    if (E.k === 'w') {
      const s = devS(d),
        go = (q, x) => {
          q.E.x = x;
          q.E.lane = [0, 0];
          q.E.pin = [q.E.pin[0] + s.x * x, q.E.pin[1] + s.y * x];
          drops.push({ ...q, d, s });
        };
      const rest = [];
      for (const q of L) {
        const x = boxSlotX(d, q.W.e, !q.i);
        if (x == null) rest.push(q);
        else go(q, x);
      }
      // the ends that have their own places along the device already (the entries of the panel, `pin` beside its middle) stay there
      const along = q => (q.E.pin[0] - d.p.x) * s.x + (q.E.pin[1] - d.p.y) * s.y,
        own = rest.some(q => Math.abs(along(q)) > 0.5);
      if (own)
        for (const q of rest) {
          q.E.x0 = along(q);
          q.E.x = q.E.x0;
          q.E.lane = [0, 0];
          drops.push({ ...q, d, s });
        }
      // no box (the panel): a row in the order of the places the cables go to
      for (const up of own ? [] : [-1, 1]) {
        const row = rest.filter(q => q.W.dir === up),
          far = q => {
            const c = flip(q.W.C, q.i),
              z = c[c.length - 1];
            return (z[0] - d.p.x) * s.x + (z[1] - d.p.y) * s.y;
          };
        row.sort((a, b) => far(a) - far(b) || a.W.e.id - b.W.e.id);
        const X = [0];
        for (let k = 1; k < row.length; k++) X.push(X[k - 1] + sidePitch(row[k - 1].W.g, row[k].W.g));
        row.forEach((q, k) => go(q, X[k] - X[X.length - 1] / 2));
      }
    } else if (L.length > 1) {
      // a light: the cables come to it from their sides, the ones from one side — side by side
      const by = new Map();
      for (const q of L) {
        const c = flip(q.W.C, q.i);
        q.u = dir2(c[0], c[1]);
        const k = q.u.map(v => Math.round(v)).join();
        (by.get(k) || by.set(k, []).get(k)).push(q);
      }
      const g = Math.max(...L.map(q => q.W.g)),
        pt = sidePitch(g, g),
        M = Math.max(...[...by.values()].map(q => q.length)),
        r0 = by.size > 1 ? (0.71 + (M - 1) / 2) * pt : 0;
      for (const B of by.values()) {
        // the cables may come side by side already: they keep their order
        for (const q of B) {
          q.c = flip(q.W.C, q.i)[0];
          q.o = (q.c[1] - d.p.y) * q.u[0] - (q.c[0] - d.p.x) * q.u[1];
        }
        B.sort((a, b) => (Math.abs(a.o - b.o) > 1 ? a.o - b.o : 0));
        B.forEach((q, k) => {
          const o = (k - (B.length - 1) / 2) * pt;
          shift(q, [d.p.x + q.u[0] * r0 - q.u[1] * o - q.c[0], d.p.y + q.u[1] * r0 + q.u[0] * o - q.c[1]]);
        });
      }
    }
  }
  dropLanes(drops);
  for (const q of drops) {
    const { E, s, W, i } = q;
    const x = E.x - (E.x0 || 0);
    if (!W.over) shift(q, [s.x * x + E.lane[0], s.y * x + E.lane[1]]);
    else W.C[i ? W.C.length - 1 : 0] = [E.pin[0] + E.lane[0], E.pin[1] + E.lane[1]];
  }
  return list;
}
/** Two chases on the two faces of a partition do not lie one behind the other, mm between their edges — an assumption: the owner asked to keep them apart, no source gives the number. */
const CHASE_APART = 30;
/**
 * The places of the drops along their walls (`E.lane` — how far a drop steps aside from its entry): the drops of one face stand by the pitch of the conduits, the ones on the two faces of a wall — apart by the
 * width of their chases, a drop goes past the box of another device; a cable that goes over the wall gets the way for its two bends. The order along the wall is the order of the places the cables go to.
 * @param {object[]} drops { W, E, i, d (device), s (along the wall) }
 */
function dropLanes(drops) {
  const by = new Map();
  for (const q of drops) {
    const w = q.d.host != null ? byId(q.d.host) : null;
    if (!w || !w.a || w.arc) continue;
    const u = dir2([w.a.x, w.a.y], [w.b.x, w.b.y]),
      C = flip(q.W.C, q.i),
      z = C[C.length - 1];
    q.u = u;
    q.t = q.E.pin[0] * u[0] + q.E.pin[1] * u[1];
    q.p = q.t;
    q.far = Math.max(-1e4, Math.min(1e4, z[0] * u[0] + z[1] * u[1] - (q.d.p.x * u[0] + q.d.p.y * u[1])));
    q.side = Math.sign(cross2(u, q.E.f)) || 1;
    q.z0 = Math.min(q.E.z, q.W.zR);
    q.z1 = Math.max(q.E.z, q.W.zR);
    (by.get(w) || by.set(w, []).get(w)).push(q);
  }
  for (const [w, L] of by) {
    // the boxes of the devices on this wall stand where they are
    for (const d of query('dev', x => x.host === w.id)) {
      const h = boxReach(d);
      if (!h) continue;
      const u = L[0].u,
        f = devF(d);
      L.push({
        box: d,
        p: d.p.x * u[0] + d.p.y * u[1],
        t: d.p.x * u[0] + d.p.y * u[1],
        far: 0,
        side: Math.sign(cross2(u, [f.x, f.y])) || 1,
        z0: d.z - h.z,
        z1: d.z + h.z,
        half: h.x
      });
    }
    L.sort((a, b) => a.t - b.t || a.far - b.far);
    const pairs = [];
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const [a, b] = [L[i], L[j]];
        if ((a.box && b.box) || Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) < 20) continue;
        let gap;
        if (a.box || b.box) {
          const [q, x] = a.box ? [b, a] : [a, b];
          if (a.side !== b.side || q.d === x.box) continue;
          gap = x.half + q.W.g / 2 + 4;
        } else if (a.side === b.side) gap = sidePitch(a.W.g, b.W.g);
        else if (w.th > 200) continue;
        else gap = (a.W.g + b.W.g) / 2 + 10 + CHASE_APART;
        // out of the wall and back into it: the way along it holds two bends
        if (!a.box && !b.box && a.W === b.W && a.side === b.side && a.W.C.length < (a.E.out ? 1e3 : 3))
          gap = Math.max(gap, 2 * a.W.r + 2);
        if (!a.box && !b.box && a.W === b.W && a.W.over) {
          const n = Math.abs(cross2(a.u, [b.E.pin[0] - a.E.pin[0], b.E.pin[1] - a.E.pin[1]])),
            m = 2 * a.W.r + 4;
          gap = Math.max(gap, n < m ? Math.sqrt(m * m - n * n) : 0);
        }
        pairs.push([a, b, gap]);
      }
    for (let it = 0; it < 300; it++) {
      let done = true;
      for (const [a, b, gap] of pairs) {
        const lack = gap - (b.p - a.p);
        if (lack < 0.2) continue;
        done = false;
        const ka = a.box ? 0 : b.box ? 1 : 0.5;
        a.p -= lack * ka;
        b.p += lack * (1 - ka);
      }
      if (done) break;
    }
    for (const q of L)
      if (!q.box && Math.abs(q.p - q.t) > 0.5) {
        // the step aside lies in the drop: it has to fit there
        const o = q.p - q.t;
        if (jogLen(Math.abs(o), q.W.r) + 1.5 * q.W.r + 110 < q.z1 - q.z0) q.E.lane = [q.u[0] * o, q.u[1] * o];
      }
  }
}
/** A drop goes aside to its place by 1 mm on this many millimetres of its height — an assumption for the look of the chases: no source gives the slant. */
const LANE_SLANT = 5;
/** What the bend into the drop takes of the leg at the end i of the cable, mm; more — the height added to the drop. */
const endTake = (W, i, more = 0) => {
  const E = W.E[i];
  if (E.k === 'n') return 0;
  const h = Math.abs((E.z ?? W.zR) - W.zR) + more;
  if (h < more + 1) return 0;
  return h < W.r ? Math.sqrt(h * (2 * W.r - h)) : W.r;
};
/** Things in the plan by squares of 400 mm. */
class Cells {
  constructor() {
    this.m = new Map();
  }
  each(x0, y0, x1, y1, fn) {
    for (let i = Math.floor(x0 / 400); i <= Math.floor(x1 / 400); i++)
      for (let j = Math.floor(y0 / 400); j <= Math.floor(y1 / 400); j++) fn(i * 1e5 + j);
  }
  add(o, a, b, m) {
    this.each(
      Math.min(a[0], b[0]) - m,
      Math.min(a[1], b[1]) - m,
      Math.max(a[0], b[0]) + m,
      Math.max(a[1], b[1]) + m,
      k => (this.m.get(k) || this.m.set(k, []).get(k)).push(o)
    );
  }
  near(a, b) {
    const out = new Set();
    this.each(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), k => {
      for (const o of this.m.get(k) || []) if (!o.off) out.add(o);
    });
    return out;
  }
}
let RUNS = [];
/** How far the leg from a along u (n — across it) that goes in a wall may move aside: [least, greatest], mm; null — it is not in a wall. */
function wallRoom(a, u, n, g) {
  for (const w of query('wall', x => x.a && !x.arc && visible(x))) {
    const q = [w.a.x - a[0], w.a.y - a[1]],
      v = dir2([w.a.x, w.a.y], [w.b.x, w.b.y]),
      c = q[0] * n[0] + q[1] * n[1],
      t = -(q[0] * v[0] + q[1] * v[1]);
    if (Math.abs(cross2(u, v)) > 0.03 || Math.abs(c) > w.th / 2) continue;
    if (t < -w.th || t > Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) + w.th) continue;
    const m = Math.max(0, w.th / 2 - g / 2);
    return [c - m, c + m];
  }
  return null;
}
/**
 * The cables that lie on one line move side by side, the pitch is the width of their holders: every leg takes the nearest place along its line that is free of the cables laid before it. A leg stays where it
 * is when there is no room beside (a wall, a column): the cables pass there one under the other (`wireHopPass`). Returns the number of the legs moved.
 */
export function wireStackPass() {
  RUNS = wireRuns();
  const laid = new Cells();
  let moved = 0;
  for (const W of RUNS) {
    const G = W.R.G || W.R.grid,
      bad = p => {
        if (!G) return false;
        const k = G.cell(P(p[0], p[1]));
        return G.wall[k] >= 0 || G.obs[k] || !!(G.out && G.out[k]);
      };
    for (let k = 0; k + 1 < W.C.length; k++) {
      const a = W.C[k],
        b = W.C[k + 1],
        L = dist2(a, b),
        u = dir2(a, b),
        n = [-u[1], u[0]],
        last = k + 2 === W.C.length;
      // the legs that leave the wall stand over their own drops
      const out = i => W.E[i].k === 'w' && Math.abs(cross2(u, W.E[i].f)) < 0.5;
      if (L < 30 || (k === 0 && out(0)) || (last && out(1))) continue;
      const on = () => {
        // the taken places across the line: [centre, half-width]
        const T = [];
        for (const q of laid.near([a[0] - 200, a[1] - 200], [b[0] + 200, b[1] + 200])) {
          if (Math.abs(q.zR - W.zR) >= crossGap(q.g, W.g) || Math.abs(cross2(u, q.u)) > 0.03) continue;
          const t0 = (q.a[0] - a[0]) * u[0] + (q.a[1] - a[1]) * u[1],
            t1 = (q.b[0] - a[0]) * u[0] + (q.b[1] - a[1]) * u[1];
          if (Math.min(Math.max(t0, t1), L) - Math.max(Math.min(t0, t1), 0) <= 20) continue;
          T.push([(q.a[0] - a[0]) * n[0] + (q.a[1] - a[1]) * n[1], sidePitch(q.g, W.g)]);
        }
        // the way down to a light or another device under the line
        for (const V of RUNS)
          V.E.forEach((E, i) => {
            if (V === W || E.k !== 'c' || V.R.method !== W.R.method) return;
            const p = V.C[i ? V.C.length - 1 : 0],
              t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1],
              c = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];
            if (t > V.g && t < L - V.g && Math.abs(c) < 300) T.push([c, sidePitch(V.g, W.g)]);
          });
        // the drops of the ceiling cables in the same wall: the cable goes past them deeper
        if (W.R.method === 'wall')
          for (const V of RUNS) {
            if (V === W || V.R.method === 'wall') continue;
            V.E.forEach(E => {
              if (E.k !== 'w' || Math.min(E.z, V.zR) > W.zR || Math.max(E.z, V.zR) < W.zR) return;
              const x = E.pin[0] + (E.lane ? E.lane[0] : 0) - a[0],
                y = E.pin[1] + (E.lane ? E.lane[1] : 0) - a[1],
                t = x * u[0] + y * u[1],
                c = x * n[0] + y * n[1];
              if (t > -V.g && t < L + V.g && Math.abs(c) < 300) T.push([c, crossGap(V.g, W.g), 1]);
            });
          }
        return T;
      };
      const T = on();
      const free = (o, all = true) => T.every(q => (!all && !q[2]) || Math.abs(q[0] - o) > q[1] - 0.6);
      if (free(0)) {
        // nothing on the line
      } else {
        const steps = Math.max(2, Math.ceil(L / 100)),
          wr = W.R.method === 'wall' ? wallRoom(a, u, n, W.g) : null,
          room = o => {
            if (wr && (o < wr[0] || o > wr[1])) return false;
            for (let i = 1; i < steps; i++) {
              const p = [a[0] + (u[0] * L * i) / steps, a[1] + (u[1] * L * i) / steps];
              if (bad([p[0] + n[0] * o, p[1] + n[1] * o]) && !bad(p)) return false;
            }
            // beside the wall the bends of the drop need their room
            for (const [i, c] of [
              [0, k === 1],
              [1, k + 3 === W.C.length]
            ]) {
              const E = W.E[i];
              if (!c || !E.out) continue;
              const q = i ? b : a;
              if ((q[0] + n[0] * o - E.pin[0]) * E.f[0] + (q[1] + n[1] * o - E.pin[1]) * E.f[1] < 2 * W.r) return false;
            }
            return true;
          };
        const list = T.flatMap(q => [q[0] - q[1], q[0] + q[1]]).sort((p, q) => Math.abs(p) - Math.abs(q) || q - p),
          ok = o => Math.abs(o) < 260 && room(o) && canShift(W, k, o);
        let o = list.find(o => free(o) && ok(o));
        // a thin wall full of cables: past the drops at least, the cables one under another
        if (o === undefined && wr && !free(0, false)) o = list.find(o => free(o, false) && ok(o));
        if (o !== undefined) {
          const n0 = W.C.length;
          W.C = shiftLeg(W, k, o);
          k += W.C.length > n0 && k === 0 ? 2 : 0;
          moved++;
        }
      }
    }
    W.C = tidyCorners(W.C, W.r);
    for (let k = 0; k + 1 < W.C.length; k++) {
      const q = { a: W.C[k], b: W.C[k + 1], u: dir2(W.C[k], W.C[k + 1]), g: W.g, zR: W.zR };
      laid.add(q, q.a, q.b, 40);
    }
    W.R.moved = moved;
  }
  return moved;
}
/** Is an end of the leg k held by a device (the leg cannot simply move aside with it)? */
const heldEnd = (W, i, u) => W.E[i].k !== 'w' || Math.abs(cross2(u, W.E[i].f)) < 0.5;
/** Has the leg k the length for the steps at its held ends? */
function canShift(W, k, o) {
  const a = W.C[k],
    b = W.C[k + 1],
    u = dir2(a, b);
  let need = 0;
  if (k === 0 && heldEnd(W, 0, u)) need += endTake(W, 0) + jogLen(Math.abs(o), W.r);
  if (k + 2 === W.C.length && heldEnd(W, 1, u)) need += endTake(W, 1) + jogLen(Math.abs(o), W.r);
  return dist2(a, b) > need + 4;
}
/** The corners with the leg k moved by o across: its neighbours reach to it, at a device — a step beside the device. */
function shiftLeg(W, k, o) {
  const C = W.C.map(p => p.slice()),
    a = C[k],
    b = C[k + 1],
    u = dir2(a, b),
    v = [-u[1] * o, u[0] * o],
    // the S of two arcs: its corners stand in by the tangent of an arc
    J = jogLen(Math.abs(o), W.r),
    q = Math.abs(o) < 2 * W.r ? Math.sqrt(Math.abs(o) / (4 * W.r - Math.abs(o))) * W.r : W.r,
    a2 = [a[0] + v[0], a[1] + v[1]],
    b2 = [b[0] + v[0], b[1] + v[1]],
    along = (p, t) => [p[0] + u[0] * t, p[1] + u[1] * t];
  let A = [a2],
    B = [b2];
  if (k === 0) {
    if (heldEnd(W, 0, u)) {
      const t = endTake(W, 0) + 1;
      A = [a, along(a, t + q), along(a2, t + J - q)];
    }
  } else A = [meet2(a2, u, C[k - 1], dir2(C[k - 1], a)) || a2];
  if (k + 2 === C.length) {
    if (heldEnd(W, 1, u)) {
      const t = endTake(W, 1) + 1;
      B = [along(b2, q - t - J), along(b, -t - q), b];
    }
  } else B = [meet2(b2, u, b, dir2(b, C[k + 2])) || b2];
  return [...C.slice(0, k), ...A, ...B, ...C.slice(k + 2)];
}

/* ---------- the heights: cable × cable, cable × drop, cable × pipe, cable × beam ---------- */
/** The height of the cable W at the way s: the level of laying, the levels of the places where it goes past something, the ramps between them. */
function heightAt(W, s) {
  let dz = 0;
  for (const b of W.lv) {
    const L = jogLen(Math.abs(b.dz), W.r);
    if (s >= b.s0 && s <= b.s1) dz = Math.abs(b.dz) > Math.abs(dz) ? b.dz : dz;
    else if (s > b.s0 - L && s < b.s1 + L) {
      const x = s < b.s0 ? s - (b.s0 - L) : b.s1 + L - s,
        pts = rampPts(b.dz, W.r);
      let k = 1;
      while (k < pts.length - 1 && pts[k][0] < x) k++;
      const [x0, h0] = pts[k - 1],
        [x1, h1] = pts[k],
        h = x1 > x0 ? h0 + ((h1 - h0) * (x - x0)) / (x1 - x0) : h1;
      dz = Math.abs(h) > Math.abs(dz) ? h : dz;
    }
  }
  return W.zR + dz;
}
/** Adds a level dz over the way s0…s1 of the cable: levels too close for their ramps become one, a level near an end goes on to the end (the drop begins there). */
function hopLevel(W, s0, s1, dz, it) {
  const T = [0, 1].map(i => W.take[i] + (W.E[i].k === 'n' ? 0 : W.r * 0.25));
  let N = { s0, s1, dz, items: it ? [it] : [] };
  for (let guard = 0; guard < 20; guard++) {
    const L = jogLen(Math.abs(N.dz), W.r);
    // the ramps lie on straight pieces: a bend in plan and in height at once would be sharper than the radius
    for (let k = W.K.arcs.length - 1; k >= 0; k--) {
      const [a0, a1] = W.K.arcs[k];
      if (N.s0 > a0 && N.s0 - L < a1) N.s0 = a0 - 0.5;
    }
    for (const [a0, a1] of W.K.arcs) if (N.s1 < a1 && N.s1 + L > a0) N.s1 = a1 + 0.5;
    if (N.s0 - L < T[0]) N.s0 = -1e6;
    if (N.s1 + L > W.K.L - T[1]) N.s1 = 1e6;
    const o = W.lv.find(
      b => b.s1 + jogLen(Math.abs(b.dz), W.r) + L + 2 > N.s0 && b.s0 - jogLen(Math.abs(b.dz), W.r) - L - 2 < N.s1
    );
    if (!o) break;
    W.lv.splice(W.lv.indexOf(o), 1);
    N = {
      s0: Math.min(o.s0, N.s0),
      s1: Math.max(o.s1, N.s1),
      dz:
        Math.sign(o.dz) === Math.sign(N.dz) || !o.dz
          ? Math.abs(o.dz) > Math.abs(N.dz)
            ? o.dz
            : N.dz
          : W.dir * Math.max(Math.abs(o.dz), Math.abs(N.dz)),
      items: [...o.items, ...N.items]
    };
  }
  W.lv.push(N);
}
/**
 * The places of the cable W near a straight piece (or a point) of another thing: the way along W where the axes are nearer than `gap` in plan.
 * @returns {number[]|null} [from, to, the way of the nearest point]
 */
function nearWay(W, a, b, gap) {
  const K = W.K,
    d = [b[0] - a[0], b[1] - a[1]],
    l2 = d[0] * d[0] + d[1] * d[1] || 1e-9;
  let s0 = Infinity,
    s1 = -Infinity,
    best = Infinity,
    sb = 0;
  const x0 = Math.min(a[0], b[0]) - gap,
    x1 = Math.max(a[0], b[0]) + gap,
    y0 = Math.min(a[1], b[1]) - gap,
    y1 = Math.max(a[1], b[1]) + gap;
  for (let i = 1; i < K.p.length; i++) {
    const p = K.p[i - 1],
      q = K.p[i];
    if (
      Math.max(p[0], q[0]) < x0 ||
      Math.min(p[0], q[0]) > x1 ||
      Math.max(p[1], q[1]) < y0 ||
      Math.min(p[1], q[1]) > y1
    )
      continue;
    // the part of the piece inside the frame
    let t0 = 0,
      t1 = 1;
    for (const [v, w, lo, hi] of [
      [p[0], q[0], x0, x1],
      [p[1], q[1], y0, y1]
    ]) {
      const e = w - v;
      if (Math.abs(e) < 1e-9) continue;
      const [m, n] = [(lo - v) / e, (hi - v) / e].sort((x, y) => x - y);
      t0 = Math.max(t0, m);
      t1 = Math.min(t1, n);
    }
    if (t0 > t1) continue;
    const L = K.s[i] - K.s[i - 1],
      n = Math.max(1, Math.ceil(((t1 - t0) * L) / 6));
    for (let k = 0; k <= n; k++) {
      const t = t0 + ((t1 - t0) * k) / n,
        x = p[0] + (q[0] - p[0]) * t,
        y = p[1] + (q[1] - p[1]) * t,
        w = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / l2)),
        h = Math.hypot(x - a[0] - d[0] * w, y - a[1] - d[1] * w);
      if (h >= gap) continue;
      const s = K.s[i - 1] + t * L;
      if (s < s0) s0 = s;
      if (s > s1) s1 = s;
      if (h < best) [best, sb] = [h, s];
    }
  }
  return s1 >= s0 ? [s0, s1, sb] : null;
}
/** The lowest and the highest point of the cable on the way s0…s1. */
function heightRange(W, s0, s1) {
  let lo = Infinity,
    hi = -Infinity;
  const n = Math.max(2, Math.ceil((s1 - s0) / 10));
  for (let k = 0; k <= n; k++) {
    const z = heightAt(W, s0 + ((s1 - s0) * k) / n);
    lo = Math.min(lo, z);
    hi = Math.max(hi, z);
  }
  return [lo, hi];
}
/** What stands in the way of the cables besides them: pipes (their axes and radii) and beams (the space over their soffit). */
function hopObstacles(laid) {
  for (const p of query('pipe', e => visible(e) && e.pts && e.pts.length > 1)) {
    const zs = pipeZ(p),
      r = p.d / 2 + insTh(p);
    for (let j = 0; j + 1 < p.pts.length; j++) {
      const a = p.pts[j],
        b = p.pts[j + 1];
      const o = {
        kind: 'pipe',
        id: p.id,
        a: [a.x, a.y],
        b: [b.x, b.y],
        za: pipeAxisZ(p, zs, j, 0),
        zb: pipeAxisZ(p, zs, j, 1),
        g: 2 * r,
        add: 1
      };
      laid.add(o, o.a, o.b, r + 20);
    }
  }
  return query('beam').map(b => ({ poly: XT.beam.poly(b), zb: (b.zt || S.ceil) - (b.h || 0) }));
}
/** The ways of the cable under a beam: [from, to] while its axis is within m of the plan of the beam. */
function underBeam(W, poly, m) {
  const out = [],
    K = W.K,
    inside = p => {
      let on = true,
        sg = 0;
      for (let i = 0; i < poly.length && on; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length],
          l = Math.hypot(b.x - a.x, b.y - a.y) || 1,
          c = ((b.x - a.x) * (p[1] - a.y) - (b.y - a.y) * (p[0] - a.x)) / l;
        if (!sg) sg = polySign(poly);
        if (c * sg < -m) on = false;
      }
      return on;
    };
  let from = null;
  const n = Math.ceil(K.L / 20);
  for (let k = 0; k <= n; k++) {
    const s = (K.L * k) / n,
      hit = inside(curveAt(K, s).p);
    if (hit && from == null) from = s;
    if ((!hit || k === n) && from != null) {
      out.push([from, s]);
      from = null;
    }
  }
  return out;
}
/** +1 — the corners of the polygon go counter-clockwise, −1 — clockwise. */
const polySign = q =>
  Math.sign(q.reduce((s, a, i) => s + a.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * a.y, 0)) || 1;
/** The cable as obstacles for the next ones: its pieces with their heights, its drops. */
function layRun(W, laid) {
  W.own = [];
  const put = (o, a, b, m) => {
    o.W = W;
    W.own.push(o);
    laid.add(o, a, b, m);
  };
  const S_ = new Set([
    ...W.K.s,
    ...W.lv.flatMap(b => {
      const L = jogLen(Math.abs(b.dz), W.r);
      return [b.s0 - L, b.s0 - L / 2, b.s0, b.s1, b.s1 + L / 2, b.s1 + L];
    })
  ]);
  const s = [...S_].filter(v => v >= 0 && v <= W.K.L).sort((a, b) => a - b);
  for (let i = 1; i < s.length; i++) {
    if (s[i] - s[i - 1] < 0.05) continue;
    const a = curveAt(W.K, s[i - 1]).p,
      b = curveAt(W.K, s[i]).p;
    put(
      {
        kind: 'wire',
        id: W.e.id,
        a,
        b,
        za: heightAt(W, s[i - 1] + 1e-6),
        zb: heightAt(W, s[i] - 1e-6),
        g: W.g,
        add: 0
      },
      a,
      b,
      40
    );
  }
  W.E.forEach((E, i) => {
    if (E.k !== 'w') return;
    const top = heightAt(W, i ? W.K.L : 0),
      q = E.lane ? [E.pin[0] + E.lane[0], E.pin[1] + E.lane[1]] : E.pin;
    put({ kind: 'drop', id: W.e.id, a: q, b: q, za: E.z, zb: top, g: W.g, add: 0, i }, q, q, 40);
  });
}
/** Finds the heights of the cable W clear of everything laid; returns the cables whose drops stand in its way (they must begin lower and are laid after it). */
function levelRun(W, laid, beams) {
  const later = new Set(),
    hits = [];
  W.lv = W.lv.filter(b => b.fix);
  for (const bm of beams) {
    const z = bm.zb - W.g / 2 - 2;
    if (z >= W.zR - 0.5) continue;
    for (const [s0, s1] of underBeam(W, bm.poly, W.g / 2 + 2)) {
      hopLevel(W, s0, s1, z - W.zR);
      const m = curveAt(W.K, (s0 + s1) / 2).p;
      W.R.dips.push({ p: P(m[0], m[1]), z, zb: bm.zb });
    }
  }
  const K = W.K;
  const seen = new Set();
  for (let i = 1; i < K.p.length; i++)
    for (const o of laid.near(K.p[i - 1], K.p[i])) {
      if (o.W === W || seen.has(o)) continue;
      seen.add(o);
      const gap = crossGap(o.g, W.g) + o.add,
        w = nearWay(W, o.a, o.b, gap);
      if (w) hits.push({ o, gap, w });
    }
  hits.sort((a, b) => a.w[0] - b.w[0]);
  for (let guard = 0; guard < 24; guard++) {
    let done = true;
    for (const { o, gap, w } of hits) {
      if (o.skip === W) continue;
      const [lo, hi] = heightRange(W, w[0], w[1]),
        z0 = Math.min(o.za, o.zb),
        z1 = Math.max(o.za, o.zb);
      if (lo >= z1 + gap - 0.6 || hi <= z0 - gap + 0.6) continue;
      let dz = W.dir > 0 ? z1 + gap - W.zR : z0 - gap - W.zR;
      if (o.kind === 'pipe' && W.R.method === 'ceil') {
        const up = z1 + gap - W.zR;
        if (Math.abs(up) < Math.abs(dz)) dz = up;
      }
      if (o.kind === 'drop' && Math.abs(dz) > 60) {
        later.add(o.W);
        o.skip = W;
        continue;
      }
      if (W.lv.some(b => Math.abs(b.dz) > 400)) continue;
      hopLevel(W, w[0], w[1], dz, { id: o.id, kind: o.kind, s: w[2], w: o.g });
      done = false;
    }
    if (done) break;
  }
  return later;
}
/** The crossings of the finished cable for the holders, the specification and the checks (`R.hops`). */
function hopList(W) {
  W.R.hops = [];
  W.R.stackedZ = 0;
  for (const b of W.lv) {
    if (!b.items.length) continue;
    const L = jogLen(Math.abs(b.dz), W.r),
      s0 = Math.max(0, b.s0),
      s1 = Math.min(W.K.L, b.s1),
      by = [...new Map(b.items.map(h => [h.kind + h.id, h])).values()],
      m = by[Math.floor(by.length / 2)],
      q = curveAt(W.K, m.s).p,
      at = s => curveAt(W.K, Math.max(0, Math.min(W.K.L, s))).p;
    if (s1 - s0 > 700 && !by.some(h => h.kind === 'pipe')) W.R.stackedZ++;
    W.R.hops.push({
      s0,
      s1,
      sm: (s0 + s1) / 2,
      ramp: L,
      p: P(q[0], q[1]),
      dz: b.dz,
      n: by.length,
      o: by[0].id,
      os: by.map(h => h.id),
      kind: by.some(h => h.kind === 'pipe') ? 'pipe' : 'wire',
      pipes: by.filter(h => h.kind === 'pipe').map(h => ({ o: h.id })),
      a0: at(s0 - L),
      a1: at(s1 + L)
    });
  }
}
/** The axis of the cable in space: the drops with their entries into the boxes, the way along the plan with its heights, every bend an arc. */
function runAxis(W) {
  const K = W.K,
    L = K.L,
    mid = [];
  const S_ = [];
  for (const s of K.s) S_.push([s, null]);
  // a point of the plan next to a point of a ramp says nothing new
  const ramp = W.lv.flatMap(b => [b.s0 - jogLen(Math.abs(b.dz), W.r), b.s0, b.s1, b.s1 + jogLen(Math.abs(b.dz), W.r)]);
  for (const b of W.lv) {
    const J = jogLen(Math.abs(b.dz), W.r),
      q = rampPts(b.dz, W.r);
    if (b.s0 > -1e5) for (const [x, h] of q) S_.push([b.s0 - J + x, h]);
    if (b.s1 < 1e5) for (const [x, h] of q) S_.push([b.s1 + J - x, h, 1]);
  }
  S_.forEach((q, i) => (q[3] = i));
  S_.sort((a, b) => a[0] - b[0] || (a[2] && b[2] ? b[3] - a[3] : a[3] - b[3]));
  const cut = [0, 1].map(i => (W.E[i].k === 'n' && !W.take[i] ? 0 : Math.min(W.take[i] + 0.5, L / 2)));
  for (const [s, h] of S_) {
    if (s < cut[0] + (cut[0] ? 2 : -0.01) || s > L - cut[1] - (cut[1] ? 2 : -0.01)) continue;
    if (h == null && ramp.some(v => Math.abs(v - s) < 2)) continue;
    const p = curveAt(K, s).p,
      z = h == null ? heightAt(W, s) : W.zR + h;
    mid.push([p[0], p[1], z]);
  }
  const end = i => {
    const E = W.E[i],
      s = i ? L : 0,
      z = heightAt(W, s),
      c = curveAt(K, s).p,
      at = curveAt(K, i ? L - cut[1] : cut[0]).p,
      inn = [at[0], at[1], z];
    if (E.k === 'n') return cut[i] ? [[c[0], c[1], z], inn] : [];
    const d = E.k === 'w' ? byId(i ? W.e.to : W.e.from) : null,
      h = Math.abs(E.z - z);
    if (E.k === 'c') {
      if (h < 1) return [[c[0], c[1], E.z], inn];
      if (h < W.r) {
        // a short way down: the end of an arc, a tighter one where the leg is short
        const w0 = Math.sqrt(h * (2 * W.r - h)),
          l = dist2(c, at),
          r = w0 > l && l > h ? (l * l + h * h) / (2 * h) : W.r,
          q = Math.acos(1 - h / r),
          w = r * Math.sin(q),
          u = dir2(c, at),
          sg = Math.sign(E.z - z),
          out = [];
        for (let k = 6; k >= 0; k--) {
          const f = (q * k) / 6,
            x = Math.max(0, w - r * Math.sin(f));
          out.push([c[0] + u[0] * x, c[1] + u[1] * x, z + sg * r * (1 - Math.cos(f))]);
        }
        return [...out, ...(dist2(c, at) > w + 0.5 ? [inn] : [])];
      }
      return roundCorners3([[c[0], c[1], E.z], [c[0], c[1], z], inn], W.r);
    }
    // a drop in the wall: out of the box, past the drops beside it, to the depth of the run, over the top
    const sg = Math.sign(z - E.z) || 1,
      V = boxEndPts(d, W.e, !i, E.y0, z) || [[E.pin[0], E.pin[1], E.z]];
    let xy = E.pin;
    if (E.lane && Math.hypot(...E.lane) > 0.5) {
      // aside to its place on the wall: a gentle slant where the drop has the height for it, not a step at the box
      const v = V[V.length - 1][2],
        o = Math.hypot(...E.lane),
        J0 = jogLen(o, W.r) + 1,
        J = Math.max(J0, Math.min(LANE_SLANT * o, (Math.abs(z - v) - W.r) * 0.6)),
        q = v + sg * Math.min(W.r * 0.6, Math.max(0, (Math.abs(z - v) - J - W.r) / 2));
      V.push([xy[0], xy[1], q]);
      xy = [xy[0] + E.lane[0], xy[1] + E.lane[1]];
      V.push([xy[0], xy[1], q + sg * J]);
    }
    const inWall = W.R.method === 'wall' && Math.abs(cross2(dir2(c, at), E.f)) > 0.5;
    if (inWall && dist2(xy, c) > 0.5) {
      const J = Math.min(jogLen(dist2(xy, c), W.r) + 1, Math.abs(z - V[V.length - 1][2]) * 0.5),
        top = z - sg * W.r * 1.4;
      V.push([xy[0], xy[1], top - sg * J], [c[0], c[1], top]);
      xy = c;
    }
    V.push([xy[0], xy[1], z]);
    if (dist2(xy, c) > 0.5) V.push([c[0], c[1], z]);
    V.push(inn);
    return roundCorners3(tidy3(V), W.r);
  };
  const A = end(0),
    B = end(1).reverse(),
    out = [];
  [A, mid, B].forEach((part, k) =>
    part.forEach(p => {
      const l = out[out.length - 1];
      if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 0.6) out.push(p);
      // where two parts meet the points of the arc stay
      else if (k === 2 && out.length > 1) out[out.length - 1] = p;
    })
  );
  return out;
}
/** The points of a polyline in space without the ones on straight lines. */
function tidy3(V) {
  const out = [];
  for (const p of V) {
    while (out.length > 1) {
      const a = out[out.length - 2],
        b = out[out.length - 1],
        u = b.map((v, k) => v - a[k]),
        w = p.map((v, k) => v - b[k]),
        l = Math.hypot(...u) * Math.hypot(...w);
      if (l > 1e-6 && u[0] * w[0] + u[1] * w[1] + u[2] * w[2] > 0.99999 * l) out.pop();
      else break;
    }
    const l = out[out.length - 1];
    if (!l || Math.hypot(...p.map((v, k) => v - l[k])) > 0.05) out.push(p);
  }
  return out;
}
/**
 * The radii of the corners (`W.rk`): conduits that turn side by side turn round one centre — the outer one has a larger radius, so the row keeps its pitch on the bend and its holders before and after it
 * stand on one line. A radius grows only where both legs of the corner have the room for it.
 */
function rowBends() {
  const all = [];
  for (const W of RUNS) {
    W.rk = W.C.map(() => W.r);
    for (let i = 1; i + 1 < W.C.length; i++) {
      const u = dir2(W.C[i - 1], W.C[i]),
        v = dir2(W.C[i], W.C[i + 1]),
        m = [v[0] - u[0], v[1] - u[1]],
        l = Math.hypot(...m);
      // m — to the centre of the bend; the legs as an unordered pair of the directions out of the corner
      if (l > 0.3) all.push({ W, i, p: W.C[i], m: [m[0] / l, m[1] / l], c: Math.sqrt(1 - (l * l) / 4), l });
    }
  }
  const t = o => o.p[0] * o.m[0] + o.p[1] * o.m[1];
  all.sort((a, b) => t(b) - t(a));
  all.forEach((o, k) => {
    let best = null;
    for (let j = 0; j < k; j++) {
      const q = all[j],
        dx = q.p[0] - o.p[0],
        dy = q.p[1] - o.p[1];
      if (
        q.W === o.W ||
        Math.abs(dx) > 200 ||
        Math.abs(dy) > 200 ||
        Math.abs(q.l - o.l) > 0.02 ||
        q.m[0] * o.m[0] + q.m[1] * o.m[1] < 0.9995
      )
        continue;
      const d = dx * o.m[0] + dy * o.m[1],
        pitch = d * o.c;
      if (
        Math.abs(cross2([dx, dy], o.m)) > 1.5 ||
        pitch < 1 ||
        pitch > sidePitch(q.W.g, o.W.g) + 6 ||
        Math.abs(q.W.zR - o.W.zR) > 20
      )
        continue;
      if (!best || pitch < best[0]) best = [pitch, q];
    }
    if (!best) return;
    const { W, i } = o,
      r = best[1].W.rk[best[1].i] + best[0],
      T = n =>
        n <= 0
          ? W.take[0]
          : n + 1 >= W.C.length
            ? W.take[1]
            : bendLeg(W.C[n - 1], W.C[n], W.C[n + 1], n === i ? r : W.rk[n]);
    if (r > W.r && [i, i + 1].every(n => T(n - 1) + T(n) < dist2(W.C[n - 1], W.C[n]) - 0.5)) W.rk[i] = r;
  });
}
/**
 * The heights and the axes of all the cables (`wireStackPass` has laid them in plan): a cable that crosses another one, a pipe or a beam goes past it on the side of the room (in the screed — over it),
 * by smooth ramps; near its end it keeps the height to the end, the drop begins there.
 */
export function wireHopPass() {
  const laid = new Cells(),
    beams = hopObstacles(laid);
  for (const W of RUNS) {
    W.R.dips = [];
    W.lv = [];
    W.take = [0, 1].map(i => {
      if (W.E[i].k !== 'c') return endTake(W, i);
      // the cable may come to a light one level lower, under another one: where the leg has the length for it
      const C = flip(W.C, i),
        t = endTake(W, i, W.g + 2),
        q = C.length > 2 ? bendLeg(C[0], C[1], C[2], W.r) : endTake(W, 1 - i);
      return t + q < dist2(C[0], C[1]) - 1 ? t : endTake(W, i);
    });
    W.C = roomyCorners(W.C, W.r, W.take);
  }
  rowBends();
  for (const W of RUNS) {
    W.K = planCurve(W.C, W.rk, W.take);
    W.take = [0, 1].map(i => Math.min(W.take[i], W.K.end[i]));
    W.E.forEach((E, i) => {
      // an entry of a box on the slab: the cable comes to its height
      if (E.k === 'n' && E.z != null && Math.abs(E.z - W.zR) > 0.5)
        hopLevel(W, i ? W.K.L : 0, i ? W.K.L : 0, E.z - W.zR);
    });
    W.lv.forEach(b => (b.fix = true));
  }
  const queue = RUNS.slice(),
    tries = new Map();
  while (queue.length) {
    const W = queue.shift();
    W.R.dips = [];
    const later = levelRun(W, laid, W.R.method === 'ceil' ? beams : []);
    layRun(W, laid);
    for (const V of later) {
      const n = tries.get(V) || 0;
      if (n > 2) continue;
      tries.set(V, n + 1);
      V.own.forEach(o => (o.off = true));
      queue.push(V);
    }
  }
  for (const W of RUNS) {
    const R = W.R;
    hopList(W);
    R.pts3 = runAxis(W);
    R.stacked = W.lv.length > 0 || !!R.moved;
    R.drops.forEach(d => {
      const E = W.E[d.st ? 0 : 1];
      if (E.k !== 'w' || !d.d || E.x === undefined) return;
      const s = devS(d.d);
      d.p = P(d.d.p.x + s.x * E.x, d.d.p.y + s.y * E.x);
      d.pin = P(E.pin[0], E.pin[1]);
    });
    measureRoute(R);
    if (W.e.rt) W.e.rt.pts3 = R.pts3.map(p => p.map(v => Math.round(v * 10) / 10));
    for (const h of R.hops)
      if (h.kind === 'pipe' && R.method === 'floor') {
        const top = (lvCur().top || 0) + (typeof scrMinAll === 'function' ? scrMinAll() : 0),
          zt = R.zR + h.dz + R.gof / 2;
        if (zt > top - 10 && !R.issues.some(x => x.hop === h.o))
          R.issues.push({
            lvl: 'warn',
            hop: h.o,
            msg: `Кабель в стяжке переходит над трубой №${h.o}: над гофрой остаётся < 10 мм стяжки — нужна стяжка толще или обход трубы в плане.`,
            p: h.p
          });
      }
  }
}
export function wireHopSpec(put) {
  routeAll();
  let n = 0,
    np = 0;
  for (const R of RTE.m.values()) for (const h of R.hops || []) h.kind === 'pipe' ? np++ : n++;
  const S_ = 'Электромонтаж: трассы (обходы)';
  if (n)
    put(S_, 'hopw', { name: 'Обход пересечения кабелей (гофра огибает соседнюю линию)', u: 'шт' }, r => {
      r.q += n;
    });
  if (np)
    put(S_, 'hopp', { name: 'Переход кабеля над/под трубой (гофра огибает трубу)', u: 'шт' }, r => {
      r.q += np;
    });
}

/** Part of the 3D cache key of a wire: its hops (so the tube is rebuilt when a crossing appears/disappears). */
export function wireHopsKey(e) {
  if (!(NV.on && S.elec.eng !== false)) return '';
  try {
    const R = wireRoute(e);
    if (R.hops && R.hops.length)
      return '|h' + R.hops.map(h => Math.round(h.p.x) + ',' + Math.round(h.p.y) + ',' + Math.round(h.dz)).join(';');
  } catch (_) {}
  return '';
}
