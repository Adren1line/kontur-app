/**
 * view2d/picking.js
 *
 * Picking and selection on the plan, grips, box selection.
 */
import { S, pickable, view } from '../../core/document.js';
import { entDist, mapEnt, prims, samplePts } from '../../core/entity-geometry.js';
import { INPUT } from '../../core/env.js';
import { P, add, dist, mid, onArc, segCirc, segSeg, sub } from '../../core/geom.js';
import { selAdd, selDel } from '../../core/model-api.js';
import { NV, XT } from '../../core/xt.js';
import { refreshPrompt } from '../../ui/command-line.js';
import { updateProps } from '../../ui/properties.js';
import { commandsState, selEnts } from '../commands/index.js';
import { isClosedPts } from '../drafting/index.js';
import { applySel3D, netShown } from '../view3d/index.js';
import { dirty } from './render.js';
import { fromFrame, s2w, toFrame, viewAng, w2s } from './viewport.js';

/* picking & grips */
const LINEAR_NET = new Set(['wire', 'duct', 'pipe']);
export function pickEnt(sx, sy) {
  const w = s2w(sx, sy),
    tol = (7 * INPUT.k) / view.k;
  let best = null,
    bd = tol;
  for (const e of S.ents) {
    if (!pickable(e)) continue;
    if (NV.on && !netShown(e)) continue;
    let d = entDist(e, w);
    if (LINEAR_NET.has(e.type) && d < tol) d = Math.max(-1.5, d - tol);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
export function pickAt(p, filter) {
  let best = null,
    bd = 8 / view.k;
  for (const e of S.ents) {
    if (!pickable(e) || !filter(e)) continue;
    const d = entDist(e, p);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
function gripsOf(e) {
  const g = gripsOf0(e);
  return g.length ? g.concat(segGrips(e, g)) : g;
}
/**
 * Middle grips of the segments of anything drawn through points (pipes, splines, wires, ducts, tracks…), when the
 * object has only vertex grips: dragging one moves the segment between its two points (snapped by its middle,
 * pipe heights kept); Ctrl + click adds a vertex there. A spline's grip stands on the curve.
 */
function segGrips(e, g) {
  if (!Array.isArray(e.pts) || e.pts.length < 2 || g.some(x => x.edge) || g.length !== e.pts.length) return [];
  if (!g.every((x, i) => x.p === e.pts[i])) return [];
  const pts = e.pts,
    n = pts.length,
    closed = isClosedPts(e);
  const m = closed && n > 2 ? n : n - 1;
  const out = [];
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % n,
      a = pts[i],
      b = pts[j];
    if (dist(a, b) < 1e-6) continue;
    let M = mid(a, b);
    if (e.type === 'spline' && n > 2) {
      // Catmull–Rom at t = ½ between a and b
      const p0 = pts[i > 0 ? i - 1 : closed ? n - 1 : i],
        p3 = pts[j + 1 < n ? j + 1 : closed ? (j + 1) % n : j];
      M = P((-p0.x + 9 * a.x + 9 * b.x - p3.x) / 16, (-p0.y + 9 * a.y + 9 * b.y - p3.y) / 16);
    }
    const set = f => (o, p) => {
      const nn = JSON.parse(JSON.stringify(o));
      f(nn, p, o);
      return nn;
    };
    out.push({
      p: M,
      edge: true,
      seg: i,
      apply: set((nn, p, o) => {
        const d = sub(p, M);
        for (const k of [i, j]) {
          const q = P(o.pts[k].x + d.x, o.pts[k].y + d.y);
          if (o.pts[k].z != null) q.z = o.pts[k].z;
          nn.pts[k] = q;
        }
        if (nn.rt) delete nn.rt;
      })
    });
  }
  return out;
}
function gripsOf0(e) {
  const set = f => (o, p) => {
    const n = JSON.parse(JSON.stringify(o));
    f(n, p, o);
    return n;
  };
  const mv = ref => (o, p) => mapEnt(o, q => add(q, sub(p, ref)));
  if (e.type === 'inst') return [{ p: e.p, apply: set((n, p) => (n.p = p)) }];
  const X = XT[e.type];
  if (X && X.grips) return X.grips(e, set, mv);
  return [];
}
export function gripList() {
  if (commandsState.cmd) return [];
  const es = selEnts().filter(pickable);
  if (es.length > 60) return [];
  return es.flatMap(e => gripsOf(e).map(g => ({ e, g })));
}
export function hitGrip(sx, sy, r = 6) {
  let best = null,
    bd = Infinity;
  for (const it of gripList()) {
    const s = w2s(it.g.p);
    const d = Math.max(Math.abs(s.x - sx), Math.abs(s.y - sy));
    if (d <= r && d < bd) {
      bd = d;
      best = it;
    }
  }
  return best;
}
/** True when the world point lies in the box r; a box with `turned` is given in the axes of the turned screen. */
function inBox(p, r) {
  const q = r.turned ? toFrame(p) : p;
  return q.x >= r.x0 && q.x <= r.x1 && q.y >= r.y0 && q.y <= r.y1;
}
function entInside(e, r) {
  const ps = samplePts(e);
  return ps.length && ps.every(p => inBox(p, r));
}
/** True when the element crosses or lies in the box r ({x0, y0, x1, y1}, plus `turned` for the axes of the turned screen). */
export function entCross(e, r) {
  if (samplePts(e).some(p => inBox(p, r))) return true;
  const c = [P(r.x0, r.y0), P(r.x1, r.y0), P(r.x1, r.y1), P(r.x0, r.y1)].map(q => (r.turned ? fromFrame(q) : q));
  for (const q of prims(e))
    for (let i = 0; i < 4; i++) {
      const a = c[i],
        b = c[(i + 1) % 4];
      if (q.t === 's' ? segSeg(q.a, q.b, a, b) : segCirc(a, b, q.c, q.r).some(x => onArc(q, x))) return true;
    }
  return false;
}
/** Mutable state of this module that other modules read or change. */
export const pickingState = {
  box: null
};
export function finishBox(sx, sy, shift) {
  // the box is rectangular on the screen: kept in the axes of the screen (turned = the screen is rotated)
  const a0 = s2w(pickingState.box.s.x, pickingState.box.s.y),
    b0 = s2w(sx, sy),
    turned = !!viewAng(),
    a = turned ? toFrame(a0) : a0,
    b = turned ? toFrame(b0) : b0,
    win = sx > pickingState.box.s.x;
  const r = {
    x0: Math.min(a.x, b.x),
    x1: Math.max(a.x, b.x),
    y0: Math.min(a.y, b.y),
    y1: Math.max(a.y, b.y),
    turned
  };
  const cmd = commandsState.cmd;
  const got = [];
  for (const e of S.ents) {
    if (!pickable(e)) continue;
    if (win ? entInside(e, r) : entCross(e, r)) {
      if (cmd && cmd.pickEnts) got.push(e);
      else shift ? selDel(e.id) : selAdd(e.id);
    }
  }
  pickingState.box = null;
  // a command that takes the boxed objects itself (КОПИРОВАТЬСВОЙСТВА): they go to it, the selection stays
  if (cmd && cmd.pickEnts) {
    cmd.pickEnts(got, 'box');
    refreshPrompt();
    dirty();
    return;
  }
  selChanged();
  refreshPrompt();
}
export function selChanged() {
  updateProps();
  dirty();
  applySel3D();
}
