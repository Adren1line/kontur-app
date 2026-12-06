/**
 * view2d/snapping.js
 *
 * Object snaps and tracking.
 */
import { OSN, S, documentState, in2d, modes, osTypes, view, visible } from '../../core/document.js';
import { entDist, gcenOf, interPrims, keyPts, primNear, prims, snapOnly } from '../../core/entity-geometry.js';
import { D2R, INPUT, TAU } from '../../core/env.js';
import { P, add, ang, angIn, cross, dist, dot, lineLine, mul, nrm, onArc, polar, segPt, sub } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { updateCursor } from '../../ui/pointer.js';
import { commandsState, getBase, wantsPoint } from '../commands/index.js';
import { M3_T, entLines } from './model-lines.js';
import { cur, dirty } from './render.js';
import { fromFrame, gridStep, s2w, toFrame, viewAng } from './viewport.js';

/* snapping & tracking */
export let acqTimer = null;
/* snap strength per type: capture radius (px) and priority; small hysteresis so the cursor tears off with little effort */
export const SNAPK_DEF = {
  end: 70,
  int: 70,
  mid: 55,
  ins: 55,
  quad: 45,
  cen: 45,
  gcen: 28,
  perp: 45,
  tan: 45,
  ext: 50,
  par: 50,
  near: 25,
  port: 75
};
/** Mutable state of this module that other modules read or change. */
export const snappingState = {
  tracked: [],
  acqKey: null,
  parDir: null,
  SNAPREL: 3,
  /** snap strength per type (0…100), user-adjustable, stored in localStorage */
  SNAPK: { ...SNAPK_DEF }
};
try {
  const o = JSON.parse(localStorage.getItem('kontur.snapk') || 'null');
  if (o) {
    Object.assign(snappingState.SNAPK, o.k || {});
    if (o.rel != null) snappingState.SNAPREL = o.rel;
  }
} catch (_) {}
export const saveSnapK = () => {
  try {
    localStorage.setItem('kontur.snapk', JSON.stringify({ k: snappingState.SNAPK, rel: snappingState.SNAPREL }));
  } catch (_) {}
};
export const snapCap = k => 3 + (snappingState.SNAPK[k] ?? 50) * 0.17; // px
export const snapW = k => 0.4 + ((snappingState.SNAPK[k] ?? 50) / 100) * 0.8;
let SNAPLAST = null;
function findSnap(w, base, only) {
  const kpx = view.k;
  const allow = k => (only ? k === only : osTypes[k]);
  const cap = k => (only ? Math.max(snapCap(k), 14) : snapCap(k));
  const tolW = Math.max(...Object.keys(OSN).map(cap)) / kpx + snappingState.SNAPREL / kpx;
  // an element whose snaps are only its keys (a light) is near when one of its keys is: its outline is wider than its symbol
  const keysNear = e =>
    dist(e.p || w, w) < tolW * 1.5 + 3500 && keyPts(e).some(kp => dist(kp.p, w) < tolW * 1.5 + (kp.area || 0));
  const near = S.ents.filter(
    e => visible(e) && in2d(e) && (entDist(e, w) < tolW * 1.5 || (e.p && snapOnly(e) && keysNear(e)))
  );
  // «Ближайшая», «Нормаль», «Пересечение» and the edges of the 3D take only elements with a geometry of their own
  const nearG = near.filter(e => !snapOnly(e));
  let best = null,
    bs = Infinity;
  const consider = (p, k, d, m3) => {
    if (!allow(k)) return;
    const dpx = d * kpx;
    const sticky = SNAPLAST && SNAPLAST.k === k && dist(SNAPLAST.p, p) < 1e-6;
    if (dpx > cap(k) + (sticky ? snappingState.SNAPREL : 0)) return;
    // a point of the element's own plan graphics wins over the same kind of point of its 3D at the same spot
    const sc = (dpx / snapW(k)) * (sticky ? 0.85 : 1) * (m3 ? 1.05 : 1);
    if (sc < bs) {
      bs = sc;
      best = m3 ? { p, k, m3: true } : { p, k };
    }
  };
  for (const e of near) {
    const so = snapOnly(e);
    for (const kp of keyPts(e)) {
      if (kp.k === 'cen' && !so) continue;
      // the centre of a symbol is caught from its whole area
      consider(kp.p, kp.k, kp.area ? Math.max(0, dist(kp.p, w) - kp.area) : dist(kp.p, w));
    }
  }
  if (allow('int')) {
    const ps = [];
    for (const e of nearG) if (e.type !== 'text' && e.type !== 'dim') for (const q of prims(e)) ps.push({ q, e });
    if (ps.length < 400)
      for (let i = 0; i < ps.length; i++)
        for (let j = i + 1; j < ps.length; j++) {
          if (ps[i].e === ps[j].e && ps[i].e.type !== 'pline') continue;
          for (const x of interPrims(ps[i].q, ps[j].q)) consider(x, 'int', dist(x, w));
        }
  }
  // 3D snaps: corners, middles and edges of the elements' 3D seen from above (models, air conditioners, radiators…)
  let m3near = null;
  if (only ? only === 'end' || only === 'mid' || only === 'near' || only === 'perp' : osTypes.m3) {
    const R = tolW * 1.2,
      R2 = R * R;
    let md = Infinity;
    // the 3D of equipment reaches past its plan symbol (spigots, flanges, brackets): candidates within 1.5 m
    const near3 = S.ents.filter(
      e => M3_T.has(e.type) && visible(e) && in2d(e) && !snapOnly(e) && entDist(e, w) < Math.max(tolW * 1.5, 1500)
    );
    for (const e of near3) {
      const L = entLines(e);
      if (!L) continue;
      for (let i = 0; i < L.length; i += 4) {
        const ax = L[i],
          ay = L[i + 1],
          bx = L[i + 2],
          by = L[i + 3];
        // quick reject: the segment's box against the capture circle
        if (Math.min(ax, bx) > w.x + R || Math.max(ax, bx) < w.x - R) continue;
        if (Math.min(ay, by) > w.y + R || Math.max(ay, by) < w.y - R) continue;
        const a = P(ax, ay),
          b = P(bx, by);
        if ((ax - w.x) ** 2 + (ay - w.y) ** 2 < R2) consider(a, 'end', dist(a, w), true);
        if ((bx - w.x) ** 2 + (by - w.y) ** 2 < R2) consider(b, 'end', dist(b, w), true);
        const m = P((ax + bx) / 2, (ay + by) / 2);
        consider(m, 'mid', dist(m, w), true);
        if (base) {
          const d = sub(b, a),
            L2 = dot(d, d);
          if (L2) {
            const t = dot(sub(base, a), d) / L2;
            if (t >= 0 && t <= 1) {
              const q = add(a, mul(d, t));
              consider(q, 'perp', dist(q, w), true);
            }
          }
        }
        const n = segPt(a, b, w),
          dn = dist(n, w);
        if (dn < md) {
          md = dn;
          m3near = n;
        }
      }
    }
    if (m3near && !(md * kpx < cap('near'))) m3near = null;
  }
  // connection points: water / drain / heating outlets of fixtures and the anchors of catalogue elements
  if (allow('port') && snapHooks.ports)
    for (const q of snapHooks.ports(w, tolW * 1.5)) consider(q.p, 'port', dist(q.p, w));
  for (const e of S.ents) {
    if (!visible(e) || !in2d(e)) continue;
    if (e.type === 'circle' || e.type === 'arc') consider(e.c, 'cen', dist(e.c, w));
    if (allow('gcen') && (e.type === 'pline' || e.type === 'slab' || e.type === 'inst')) {
      const g = gcenOf(e);
      if (g) consider(g, 'gcen', dist(g, w));
    }
  }
  if (base && allow('tan'))
    for (const e of query(['circle', 'arc'], null, near)) {
      const dd = dist(base, e.c);
      if (dd <= e.r + 1e-6) continue;
      const th = Math.acos(e.r / dd),
        f = ang(sub(base, e.c));
      for (const t of [polar(e.c, f + th, e.r), polar(e.c, f - th, e.r)]) {
        if (e.type === 'arc' && !angIn(ang(sub(t, e.c)), e.a0, e.a1)) continue;
        consider(t, 'tan', dist(t, w));
      }
    }
  if (base && allow('perp'))
    for (const e of nearG) {
      for (const q of prims(e)) {
        if (q.t === 's') {
          const d = sub(q.b, q.a),
            L2 = dot(d, d);
          if (!L2) continue;
          const t = dot(sub(base, q.a), d) / L2;
          if (t < 0 || t > 1) continue;
          consider(add(q.a, mul(d, t)), 'perp', dist(add(q.a, mul(d, t)), w));
        } else {
          const f = polar(q.c, ang(sub(base, q.c)), q.r);
          const g = polar(q.c, ang(sub(base, q.c)) + Math.PI, q.r);
          for (const x of [f, g]) if (onArc(q, x)) consider(x, 'perp', dist(x, w));
        }
      }
    }
  if (!best && m3near && allow('near')) best = { p: m3near, k: 'near', m3: true };
  if (!best && allow('near') && nearG.length) {
    let m = Infinity,
      pt = null;
    for (const e of nearG)
      for (const q of prims(e)) {
        const n = primNear(q, w),
          d = dist(n, w);
        if (d < m) {
          m = d;
          pt = n;
        }
      }
    if (pt && m * kpx < cap('near')) best = { p: pt, k: 'near' };
  }
  // sheets: points of the model seen through the viewports (plan geometry, 3D vertices)
  if (snapHooks.extra && !snapHooks.inner) {
    snapHooks.inner = true;
    try {
      const x = snapHooks.extra(w, base, only);
      if (x && allow(x.k) && (!best || dist(x.p, w) < dist(best.p, w) - 0.5 / kpx)) best = x;
    } finally {
      snapHooks.inner = false;
    }
  }
  SNAPLAST = best && best.k !== 'near' ? best : null;
  return best;
}
/** Extra snap sources (sheets register viewport snapping here). */
export const snapHooks = { extra: null, inner: false, ports: null };
/** Object snap at a point in the current view (used through sheet viewports). */
export function findSnapAt(w, base, only) {
  return findSnap(w, base, only);
}
/** Tracking lines and polar angles follow the axes of the screen: a screen angle a is the world direction a − screen angle. */
function trackLines(base) {
  const L = [];
  const rot = -viewAng();
  const inc = documentState.polarInc * D2R,
    n = Math.round(TAU / inc);
  const angs =
    modes.polar && !modes.ortho
      ? Array.from({ length: n }, (_, i) => i * inc)
      : [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  if (base && modes.polar && !modes.ortho)
    for (const a of angs) L.push({ o: base, d: P(Math.cos(a + rot), Math.sin(a + rot)), kind: 'polar', ray: true });
  if (modes.otrack)
    for (const t of snappingState.tracked)
      for (const a of angs.filter(a => a < Math.PI - 1e-9))
        L.push({ o: t.p, d: P(Math.cos(a + rot), Math.sin(a + rot)), kind: 'track', ray: false });
  if ((modes.osnap && osTypes.ext) || commandsState.ovr === 'ext')
    for (const t of snappingState.tracked) for (const d of t.dirs) L.push({ o: t.p, d, kind: 'ext', ray: true });
  return L;
}
function trackResolve(w, lines) {
  const cand = [];
  for (const l of lines) {
    const s = dot(sub(w, l.o), l.d);
    if (l.ray && s <= 1e-6) continue;
    const q = add(l.o, mul(l.d, s));
    const dpx = dist(q, w) * view.k;
    if (dpx < 8) cand.push({ l, q, dpx, s });
  }
  if (!cand.length) return null;
  cand.sort((a, b) => a.dpx - b.dpx);
  const A = cand[0];
  for (let i = 1; i < cand.length; i++) {
    const B = cand[i];
    if (Math.abs(cross(A.l.d, B.l.d)) < 1e-6 || dist(A.l.o, B.l.o) < 1e-9) continue;
    const x = lineLine(A.l.o, A.l.d, B.l.o, B.l.d);
    if (x && dist(x, w) * view.k < 14) return { p: x, track: { lines: [A, B], x: true } };
  }
  return { p: A.q, track: { lines: [A] } };
}
export function resolvePoint(sx, sy) {
  let w = s2w(sx, sy);
  if (!wantsPoint() || commandsState.cmd.noSnap) return { p: w };
  if (commandsState.cmd.resolve) return commandsState.cmd.resolve(sx, sy, w) || { p: w };
  const base = getBase();
  if (modes.osnap || commandsState.ovr) {
    const only =
      commandsState.ovr && commandsState.ovr !== 'ext' && commandsState.ovr !== 'par' ? commandsState.ovr : null;
    if (!(commandsState.ovr === 'ext' || commandsState.ovr === 'par')) {
      const s = findSnap(w, base, only);
      if (s) return { p: s.p, snap: s };
      if (only) return { p: w };
    }
  }
  if (base && snappingState.parDir && ((modes.osnap && osTypes.par) || commandsState.ovr === 'par')) {
    const s = dot(sub(w, base), snappingState.parDir.dir);
    const q = add(base, mul(snappingState.parDir.dir, s));
    if (dist(q, w) * view.k < 8 && Math.abs(s) > 1e-6) return { p: q, par: { d: Math.abs(s) } };
  }
  const r = trackResolve(w, trackLines(base));
  if (r) return r;
  if (base && modes.ortho) {
    // along the axes of the screen: the point is computed there and written in world coordinates
    const d = toFrame(sub(w, base));
    if (!viewAng()) w = Math.abs(d.x) >= Math.abs(d.y) ? P(w.x, base.y) : P(base.x, w.y);
    else w = add(base, fromFrame(Math.abs(d.x) >= Math.abs(d.y) ? P(d.x, 0) : P(0, d.y)));
    return { p: w, ortho: true };
  }
  if (modes.snap) {
    const st = gridStep();
    const f = toFrame(w);
    w = fromFrame(P(Math.round(f.x / st) * st, Math.round(f.y / st) * st));
  }
  return { p: w };
}
function segDirsAt(p) {
  const dirs = [];
  for (const e of S.ents) {
    if (!visible(e) || !in2d(e) || e.type === 'dim' || e.type === 'text') continue;
    if (entDist(e, p) > 1) continue;
    const ss = prims(e).filter(q => q.t === 's');
    if (e.type === 'wall') ss.push({ t: 's', a: e.a, b: e.b });
    for (const q of ss) {
      if (dist(q.a, p) < 1e-6) dirs.push(nrm(sub(q.a, q.b)));
      else if (dist(q.b, p) < 1e-6) dirs.push(nrm(sub(q.b, q.a)));
    }
  }
  return dirs;
}
function nearSeg(w) {
  let best = null,
    bd = (8 * INPUT.k) / view.k;
  for (const e of S.ents) {
    if (!visible(e) || !in2d(e) || e.type === 'dim' || e.type === 'text') continue;
    for (const q of prims(e)) {
      if (q.t !== 's') continue;
      const d = dist(segPt(q.a, q.b, w), w);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
  }
  return best;
}
export function acquire(r, w) {
  let key = null,
    act = null;
  if (wantsPoint() && !commandsState.cmd.noSnap) {
    if (r.snap && r.snap.k !== 'near' && (modes.otrack || osTypes.ext)) {
      const p = r.snap.p;
      key = 't' + p.x.toFixed(3) + ',' + p.y.toFixed(3);
      act = () => {
        const i = snappingState.tracked.findIndex(t => dist(t.p, p) < 1e-6);
        if (i >= 0) snappingState.tracked.splice(i, 1);
        else {
          snappingState.tracked.push({ p, dirs: segDirsAt(p) });
          if (snappingState.tracked.length > 6) snappingState.tracked.shift();
        }
      };
    } else if (!r.snap && !r.track && getBase() && modes.osnap && osTypes.par) {
      const q = nearSeg(w);
      if (q) {
        key = 'p' + q.a.x + ',' + q.a.y + ',' + q.b.x + ',' + q.b.y;
        act = () => {
          snappingState.parDir = { dir: nrm(sub(q.b, q.a)), a: q.a, b: q.b };
        };
      }
    }
  }
  if (key === snappingState.acqKey) return;
  snappingState.acqKey = key;
  clearTimeout(acqTimer);
  if (act)
    acqTimer = setTimeout(() => {
      act();
      if (cur.in) updateCursor(cur.sx, cur.sy);
      dirty();
    }, 420);
}
