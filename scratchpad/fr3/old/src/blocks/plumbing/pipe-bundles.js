/**
 * blocks/plumbing/pipe-bundles
 *
 * Pipes running side by side on one level are fastened by modular (stackable) clips: each pipe sits in its own
 * module, the modules lock into each other along the bundle. The bundle is found automatically: parallel horizontal
 * segments of supply / heating pipes, axes 0…45 mm apart beyond touching, the same height, overlapping by ≥ 300 mm.
 * The modules replace the single clips of those pipes on the overlap; stations follow the smallest clip step.
 */
import { S, documentState, visible } from '../../core/document.js';
import { P, dist } from '../../core/geom.js';
import { holderClear, holderKind, holderPitch } from './pipe-holders.js';
import { clampStep, insTh } from './pipe-network.js';
import { pipeZ, pkind } from './pipes.js';

const PB = { v: -1, list: [] };
/** Bundles of the level: [{ O, u, n, z, S0, S1, items: [{e, i, off}], stations: [s] }]. */
function pipeBundles() {
  if (PB.v === documentState.docVer) return PB.list;
  PB.v = documentState.docVer;
  const segs = [];
  for (const e of S.ents) {
    if (e.type !== 'pipe' || !e.pts || e.pts.length < 2 || !visible(e) || pkind(e) === 'sewer') continue;
    const zs = pipeZ(e);
    for (let i = 0; i + 1 < e.pts.length; i++) {
      if (Math.abs(zs[i] - zs[i + 1]) > 5) continue;
      const a = e.pts[i],
        b = e.pts[i + 1],
        L = dist(a, b);
      if (L < 300) continue;
      segs.push({ e, i, a, b, L, z: zs[i], u: { x: (b.x - a.x) / L, y: (b.y - a.y) / L } });
    }
  }
  const par = segs.map((_, k) => k);
  const find = k => (par[k] === k ? k : (par[k] = find(par[k])));
  for (let p = 0; p < segs.length; p++)
    for (let q = p + 1; q < segs.length; q++) {
      const A = segs[p],
        B = segs[q];
      if (A.e === B.e || Math.abs(A.z - B.z) > 25) continue;
      if (Math.abs(A.u.x * B.u.y - A.u.y * B.u.x) > 0.03) continue;
      const nx = -A.u.y,
        ny = A.u.x;
      const off = Math.abs((B.a.x - A.a.x) * nx + (B.a.y - A.a.y) * ny),
        touch = (A.e.d + B.e.d) / 2;
      if (off < touch - 1 || off > touch + 45) continue;
      const pr = p_ => (p_.x - A.a.x) * A.u.x + (p_.y - A.a.y) * A.u.y;
      const b0 = Math.min(pr(B.a), pr(B.b)),
        b1 = Math.max(pr(B.a), pr(B.b));
      if (Math.min(A.L, b1) - Math.max(0, b0) < 300) continue;
      par[find(p)] = find(q);
    }
  const comp = new Map();
  segs.forEach((s, k) => {
    const r = find(k);
    if (!comp.has(r)) comp.set(r, []);
    comp.get(r).push(s);
  });
  const out = [];
  for (const list of comp.values()) {
    if (list.length < 2) continue;
    const R = list[0],
      O = R.a,
      u = R.u,
      n = { x: -u.y, y: u.x };
    const pr = p => (p.x - O.x) * u.x + (p.y - O.y) * u.y;
    let S0 = -Infinity,
      S1 = Infinity,
      step = Infinity;
    const items = list.map(s => {
      const a = pr(s.a),
        b = pr(s.b);
      S0 = Math.max(S0, Math.min(a, b));
      S1 = Math.min(S1, Math.max(a, b));
      step = Math.min(step, clampStep(s.e, false));
      return { e: s.e, i: s.i, off: (s.a.x - O.x) * n.x + (s.a.y - O.y) * n.y, z: s.z };
    });
    if (S1 - S0 < 300) continue;
    items.sort((p, q) => p.off - q.off);
    const k = Math.max(1, Math.ceil((S1 - S0 - 80) / step));
    const stations = [];
    for (let j = 0; j <= k; j++) stations.push(S0 + 40 + ((S1 - S0 - 80) * j) / k);
    // a station keeps clear of the fittings of every pipe of the bundle (turns, tees, joints, crossovers: holderKeepOut): it moves along
    // the bundle to the nearest clear place; where there is none, the pipes that are not clear get no module there (pipeModuleClips)
    const clearAll = s =>
      items.every(it => holderClear(it.e, O.x + u.x * s + n.x * it.off, O.y + u.y * s + n.y * it.off));
    const moved = [];
    for (const s of stations) {
      let t = s;
      if (!clearAll(s))
        search: for (let d = 20; d <= 300; d += 20)
          for (const sg of [1, -1]) {
            const q = s + sg * d;
            if (q >= S0 + 20 && q <= S1 - 20 && clearAll(q)) {
              t = q;
              break search;
            }
          }
      if (!moved.some(x => Math.abs(x - t) < 80)) moved.push(t);
    }
    moved.sort((p, q) => p - q);
    out.push({ O, u, n, z: R.z, S0, S1, items, stations: moved });
  }
  PB.list = out;
  return out;
}
/** The modules of a pipe: [{p:[x,y,z], u, n, wL, wR, r, down}] and the covered stretches of its segments. */
export function pipeModuleClips(e) {
  const mods = [],
    cover = [];
  for (const B of pipeBundles()) {
    const k = B.items.findIndex(it => it.e === e);
    if (k < 0) continue;
    const it = B.items[k],
      r = e.d / 2;
    const prev = B.items[k - 1],
      next = B.items[k + 1];
    const wL = prev ? (it.off - prev.off) / 2 : r + 7,
      wR = next ? (next.off - it.off) / 2 : r + 7;
    const down = it.z < 1500;
    for (const s of B.stations) {
      const x = B.O.x + B.u.x * s + B.n.x * it.off,
        y = B.O.y + B.u.y * s + B.n.y * it.off;
      if (!holderClear(e, x, y)) continue;
      mods.push({
        p: [x, y, it.z],
        u: B.u,
        n: B.n,
        wL,
        wR,
        r,
        down,
        first: !prev,
        last: !next,
        nb: B.items.length,
        k,
        mate: B.items.length === 2 ? { e: (prev || next).e, off: (prev || next).off - it.off } : null
      });
    }
    const a = e.pts[it.i],
      b = e.pts[it.i + 1];
    const toS = p => (p.x - B.O.x) * B.u.x + (p.y - B.O.y) * B.u.y;
    cover.push({ i: it.i, s0: B.S0, s1: B.S1, toS, a, b });
  }
  return { mods, cover };
}
/** True when a clamp point of the pipe lies on a stretch held by modular clips. */
export function clampCovered(cover, c) {
  for (const cv of cover) {
    const s = cv.toS({ x: c[0], y: c[1] });
    const L = dist(cv.a, cv.b),
      t = ((c[0] - cv.a.x) * (cv.b.x - cv.a.x) + (c[1] - cv.a.y) * (cv.b.y - cv.a.y)) / (L * L || 1);
    if (t < -0.01 || t > 1.01) continue;
    if (s >= cv.s0 - 60 && s <= cv.s1 + 60) return true;
  }
  return false;
}
/** Modular clips of a pipe in 3D: a base block per pipe (blocks of a bundle touch and lock), a clip around the pipe. */
export function drawModuleClips(mb, e) {
  if (holderKind(e)) return; // PPR clips and PEX combs are drawn by pipe-holders.js
  const { mods } = pipeModuleClips(e);
  if (!mods.length) return;
  mb.tag('Клипсы модульные (сцепляемые)');
  const col = '#3d4248',
    lk = '#5a6068';
  for (const m of mods) {
    const [x, y, z] = m.p,
      sg = m.down ? -1 : 1,
      zb = z + sg * (m.r + 6);
    const A = [x - m.n.x * m.wL + 0.3 * m.n.x, y - m.n.y * m.wL + 0.3 * m.n.y, zb],
      B = [x + m.n.x * m.wR - 0.3 * m.n.x, y + m.n.y * m.wR - 0.3 * m.n.y, zb];
    mb.obox(A, B, 18, 12, col);
    // the clip: a collar round the pipe on a short neck
    mb.tube([x - m.u.x * 8, y - m.u.y * 8, z], [x + m.u.x * 8, y + m.u.y * 8, z], m.r + 2.4, col, 18);
    mb.obox([x, y, z + sg * m.r * 0.6], [x, y, zb], 10, 14, col);
    mb.lod('n');
    // the dovetail lock to the next module and the screw of the end module
    if (!m.last) mb.obox([B[0] - m.n.x * 3, B[1] - m.n.y * 3, zb], [B[0] + m.n.x * 3, B[1] + m.n.y * 3, zb], 8, 8, lk);
    if (m.first)
      mb.tube(
        [A[0] + m.n.x * 6, A[1] + m.n.y * 6, zb],
        [A[0] + m.n.x * 6, A[1] + m.n.y * 6, zb - sg * 8],
        2.6,
        '#9aa1a9',
        10
      );
    mb.lod('');
  }
}
/**
 * Snaps a newly drawn pipe to the pipes running next to it, so that they sit in one row of modular clips:
 * - a piece running along an existing pipe (within 20°) closer than two diameters of the new pipe (surface to surface)
 *   is moved to the clip pitch from it — beside it, not on top of it; a pipe drawn on top goes beside;
 * - only the part inside that zone and along the existing pipe moves; the rest stays as drawn, with 45° transitions;
 * - the row is filled outwards: a taken place goes to the next one.
 * Returns the number of moved pieces. Supply and heating only, horizontal pieces only.
 */
export function bundleSnap(e) {
  if (!e || e.type !== 'pipe' || pkind(e) === 'sewer' || !e.pts || e.pts.length < 2) return 0;
  const Dn = e.d + 2 * insTh(e);
  const zs = pipeZ(e);
  const others = [];
  for (const o of S.ents) {
    if (o === e || o.type !== 'pipe' || !visible(o) || pkind(o) === 'sewer' || !o.pts || o.pts.length < 2) continue;
    const zo = pipeZ(o);
    for (let i = 0; i + 1 < o.pts.length; i++) {
      if (Math.abs(zo[i] - zo[i + 1]) > 5) continue;
      const a = o.pts[i],
        b = o.pts[i + 1],
        L = dist(a, b);
      if (L < 200) continue;
      const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      others.push({ o, a, L, u, n: { x: -u.y, y: u.x }, z: zo[i], D: o.d + 2 * insTh(o) });
    }
  }
  if (!others.length) return 0;
  const out = [e.pts[0]];
  let moved = 0;
  for (let i = 0; i + 1 < e.pts.length; i++) {
    const a = e.pts[i],
      b = e.pts[i + 1],
      L = dist(a, b);
    const flat = Math.abs(zs[i] - zs[i + 1]) <= 5;
    let best = null;
    if (flat && L >= 300) {
      const us = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      for (const E of others) {
        if (Math.abs(E.z - zs[i]) > 25) continue;
        const cr = us.x * E.u.y - us.y * E.u.x;
        if (Math.abs(cr) > 0.34) continue;
        const off = p => (p.x - E.a.x) * E.n.x + (p.y - E.a.y) * E.n.y,
          prj = p => (p.x - E.a.x) * E.u.x + (p.y - E.a.y) * E.u.y;
        const oa = off(a),
          ob = off(b),
          pa = prj(a),
          pb = prj(b);
        const Z = (Dn + E.D) / 2 + 2 * Dn;
        // the part of the piece inside the zone and alongside the existing pipe
        let t0 = 0,
          t1 = 1;
        const clip = (f0, f1, lo, hi) => {
          // keep t where lo < f(t) < hi, f linear from f0 to f1
          if (Math.abs(f1 - f0) < 1e-9) {
            if (f0 <= lo || f0 >= hi) t1 = -1;
            return;
          }
          const ta = (lo - f0) / (f1 - f0),
            tb = (hi - f0) / (f1 - f0);
          t0 = Math.max(t0, Math.min(ta, tb));
          t1 = Math.min(t1, Math.max(ta, tb));
        };
        clip(oa, ob, -Z, Z);
        clip(pa, pb, 0, E.L);
        if (t1 - t0 < 300 / L) continue;
        // a pipe crossing the existing one at an angle is a crossing, not a run alongside
        const o0 = oa + (ob - oa) * t0,
          o1 = oa + (ob - oa) * t1;
        if (Math.abs(cr) > 0.03 && Math.sign(o0) !== Math.sign(o1)) continue;
        const len = (t1 - t0) * L;
        if (!best || len > best.len) best = { E, t0, t1, len, oa, ob, pa, pb, us };
      }
    }
    if (!best) {
      out.push(b);
      continue;
    }
    const { E, t0, t1, oa, ob, pa, pb } = best;
    const om = oa + ((ob - oa) * (t0 + t1)) / 2;
    const sg = om >= 0 ? 1 : -1;
    // the row: other pipes parallel to E and overlapping this stretch
    const sm = pa + ((pb - pa) * (t0 + t1)) / 2;
    const taken = others
      .filter(F => Math.abs(F.u.x * E.u.y - F.u.y * E.u.x) < 0.03 && Math.abs(F.z - E.z) < 25)
      .filter(F => {
        const s0 = (F.a.x - E.a.x) * E.u.x + (F.a.y - E.a.y) * E.u.y,
          s1 = s0 + F.L * (F.u.x * E.u.x + F.u.y * E.u.y);
        return sm >= Math.min(s0, s1) && sm <= Math.max(s0, s1);
      })
      .map(F => ({ c: (F.a.x - E.a.x) * E.n.x + (F.a.y - E.a.y) * E.n.y, D: F.D, o: F.o }));
    let tg = 0,
      prevD = E.D,
      prevO = E.o;
    for (let k = 0; k < 40; k++) {
      // PPR clips and PEX combs set their own pitch (pipe-holders.js); other pipes: 6 mm between the surfaces
      tg += sg * (holderPitch(e, prevO, taken.length) || (Dn + prevD) / 2 + 6);
      const hit = taken.find(t => Math.abs(t.c - tg) < (Dn + t.D) / 2 + 2 && Math.abs(t.c) > 1);
      if (!hit) break;
      tg = hit.c;
      prevD = hit.D;
      prevO = hit.o;
    }
    const Q = s => {
      const q = P(E.a.x + E.u.x * s + E.n.x * tg, E.a.y + E.u.y * s + E.n.y * tg);
      if (a.z != null || b.z != null) q.z = zs[i];
      return q;
    };
    const dirS = pb >= pa ? 1 : -1;
    const at = t => {
      const q = P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      if (a.z != null || b.z != null) q.z = zs[i];
      return q;
    };
    const pAt = t => pa + (pb - pa) * t,
      oAt = t => oa + (ob - oa) * t;
    let s0 = pAt(t0),
      s1 = pAt(t1);
    if (t0 > 1e-6) {
      const dI = Math.abs(tg - oAt(t0));
      out.push(at(t0));
      s0 += dirS * dI;
    } else out[out.length - 1] = Q(s0);
    let tail = null;
    if (t1 < 1 - 1e-6) {
      const dO = Math.abs(tg - oAt(t1));
      s1 -= dirS * dO;
      tail = at(t1);
    }
    if ((s1 - s0) * dirS < 50) {
      // too short to run alongside: leave the piece as drawn
      if (t0 > 1e-6) out.pop();
      else out[out.length - 1] = a;
      out.push(b);
      continue;
    }
    out.push(Q(s0), Q(s1));
    if (tail) out.push(tail, b);
    moved++;
  }
  if (!moved) return 0;
  e.pts = out.filter((p, k) => !k || dist(p, out[k - 1]) > 1);
  return moved;
}
/** After a move / copy / paste: the moved or new pipes join the rows next to them (one by one, so they stack). */
export function snapPipes(list) {
  let n = 0;
  for (const e of list) if (e && e.type === 'pipe') n += bundleSnap(e) ? 1 : 0;
  return n;
}
