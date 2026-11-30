/**
 * blocks/hvac/duct-joints
 *
 * Joints of a flexible duct (and the saddle of a rigid tap) with what it is joined to, so that nothing is left open:
 * the hose slips over a spigot with an overlap and the clamp sits on the overlap; a tap into a main duct is a visible
 * collar from the wall of the main to the start of the hose (the hose slips over the collar, the clamp sits on the
 * overlap). The module also owns the 3D route of a flexible duct (the drawn route with the detours, rounded like on the
 * plan: flexRoundR) and builds its mesh (flexBuild); the collisions (hvac-clash) take the same route.
 */
import { S, documentState, visible } from '../../core/document.js';
import { flexRoundR, meshState, roundPath } from '../../core/mesh.js';
import { ductW } from '../routing/index.js';
import { allSpigots, ductPath3 } from './air-units.js';
import { ductTransition3 } from './duct-fittings.js';

const JT_OV = 40, // mm: the hose over a spigot / a collar
  JT_VIS = 35, // mm: the collar seen between the wall of the main and the start of the hose
  JT_XY = 8, // mm: an end this close (plan) to a spigot is joined to it
  JT_Z = 40, // mm: and this close in height
  JT_IN = 6, // mm: an end this close to the body of a main duct is on it
  JT_TR = 175; // mm: the adapter «rectangle → round» of a hose on a rectangular spigot
const GREY = '#8b939d';
const jv = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: a => Math.hypot(a[0], a[1], a[2]),
  unit: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
};

/** The 3D route of a flexible duct as the model draws it: the route with the detours, rounded with flexRoundR. */
export const flexTrace = e => roundPath(ductPath3(e), flexRoundR(e)).pts;

let SPG = { v: -1, l: [] };
/** The spigots of the model, once per document version. */
function spigotsNow() {
  if (SPG.v !== documentState.docVer) SPG = { v: documentState.docVer, l: allSpigots() };
  return SPG.l;
}
/** Closest point of the 3D segment a–b to p: { c, d, u (unit along the segment), t (0..1) }. */
function closestOn(a, b, p) {
  const ab = jv.sub(b, a),
    l2 = jv.dot(ab, ab);
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, jv.dot(jv.sub(p, a), ab) / l2)) : 0;
  const c = jv.add(a, jv.mul(ab, t));
  return { c, d: jv.len(jv.sub(p, c)), u: jv.unit(ab), t };
}
/** The half sizes of the section of a main with its insulation: { hw, hh, round }. */
function mainHalf(M) {
  const ins = +M.ins || 0,
    round = M.shape !== 'rect';
  return { hw: ductW(M) / 2 + ins, hh: (round ? +M.d : +M.hh) / 2 + ins, round };
}
/**
 * The joint of end i of a duct (0 — the first point, 1 — the last) with what stands there, or null:
 * { kind: 'spigot', q, u } — at a spigot of a unit; { kind: 'end', M, u } — at the open end of a rigid duct;
 * { kind: 'main', M, u, t } — on the axis of a rigid main, t is the distance along u from the axis to the wall of the
 * main. u is the unit vector from the joint into the route.
 */
function jointAt(e, i) {
  const q = ductPath3(e);
  const end = i === 0 ? q[0] : q[q.length - 1];
  const seq = i === 0 ? q.slice(1) : q.slice(0, -1).reverse();
  const nb = seq.find(n => jv.len(jv.sub(n, end)) > 5);
  if (!nb) return null;
  const u = jv.unit(jv.sub(nb, end));
  const sp = spigotsNow().find(
    s => Math.hypot(end[0] - s.p[0], end[1] - s.p[1]) < JT_XY && Math.abs(end[2] - s.p[2]) < JT_Z
  );
  if (sp) return { kind: 'spigot', q: sp, u };
  let best = null;
  for (const M of S.ents) {
    if (M === e || M.type !== 'duct' || M.flex || M.tap || M.link || !M.pts || M.pts.length < 2 || !visible(M))
      continue;
    const mq = ductPath3(M),
      h = mainHalf(M);
    for (let k = 1; k < mq.length; k++) {
      const c = closestOn(mq[k - 1], mq[k], end);
      let inside = c.d <= Math.max(h.hw, h.hh) + JT_IN;
      if (inside && !h.round) {
        const n = Math.abs(c.u[2]) > 0.95 ? [1, 0, 0] : jv.unit(jv.cross(c.u, [0, 0, 1])),
          d = jv.sub(end, c.c);
        inside = Math.abs(jv.dot(d, n)) <= h.hw + JT_IN && Math.abs(jv.dot(d, jv.cross(n, c.u))) <= h.hh + JT_IN;
      }
      if (inside && (!best || c.d < best.c.d)) best = { M, c, h, k, last: mq.length };
    }
  }
  if (!best) return null;
  const { M, c, h } = best,
    m = c.u;
  const onEnd = (best.k === 1 && c.t < 1e-6) || (best.k === best.last - 1 && c.t > 1 - 1e-6);
  const along = jv.dot(u, m);
  if (onEnd && Math.abs(along) >= 0.9) return { kind: 'end', M, u };
  const lat = jv.sub(u, jv.mul(m, along)),
    s = jv.len(lat);
  if (s < 0.35) return null;
  let t;
  if (h.round) t = Math.max(h.hw, h.hh) / s;
  else {
    const n = Math.abs(m[2]) > 0.95 ? [1, 0, 0] : jv.unit(jv.cross(m, [0, 0, 1])),
      vv = jv.cross(n, m);
    const un = Math.abs(jv.dot(u, n)),
      uv = Math.abs(jv.dot(u, vv));
    t = Math.min(un > 1e-6 ? h.hw / un : Infinity, uv > 1e-6 ? h.hh / uv : Infinity);
  }
  return { kind: 'main', M, u, t: Math.min(t, 3 * Math.max(h.hw, h.hh)) };
}
const JT_MEMO = new WeakMap();
/** The joints of both ends of a flexible duct or a rigid tap: [joint | null, joint | null]; once per document version. */
export function ductJoints3(e) {
  if (!(e.flex || e.tap) || !e.pts || e.pts.length < 2) return [null, null];
  const k = [documentState.docVer, JSON.stringify(e.pts), e.z, e.d, e.ins].join('|');
  const m = JT_MEMO.get(e);
  if (m && m.k === k) return m.v;
  const v = [jointAt(e, 0), jointAt(e, 1)];
  JT_MEMO.set(e, { k, v });
  return v;
}
/** The joints as a plain key for the 3D cache: what each end is joined to and the collar length. */
export const ductJointsKey = e =>
  JSON.stringify(
    ductJoints3(e).map(j =>
      j
        ? [
            j.kind,
            Math.round(j.t || 0),
            j.q ? j.q.e.id : j.M ? j.M.id : 0,
            j.M ? j.M.d : 0,
            j.q && j.q.shape === 'rect' ? j.q.w + 'x' + j.q.hh : 0
          ]
        : 0
    )
  );

/** The polyline from arc length s on (the part before s is dropped). */
function cutFrom(path, s) {
  let left = s;
  for (let i = 1; i < path.length; i++) {
    const l = jv.len(jv.sub(path[i], path[i - 1]));
    if (left < l) return [jv.add(path[i - 1], jv.mul(jv.unit(jv.sub(path[i], path[i - 1])), left)), ...path.slice(i)];
    left -= l;
  }
  return path.slice(-2);
}
/**
 * One end of a flexible duct, the path starting at the joint. Returns the path with the end made ready, the clamp
 * { a, b, r }, the extra parts [{ a, b, r, tag }] and ext — the length of the overlap segment put in front of the path.
 * A spigot or an open end: the hose goes back over it by JT_OV, the clamp is on the overlap. A main duct: the hose
 * starts JT_VIS beyond the wall, a collar runs from inside the main to JT_OV under the hose, the clamp is on it.
 * No joint (a free end): the clamp near the end.
 */
function prepEnd(path, j, r, rc) {
  const a = path[0],
    l = jv.len(jv.sub(path[1], a)),
    u = jv.unit(jv.sub(path[1], a));
  const at = s => jv.add(a, jv.mul(u, s));
  const free = { path, ext: 0, clamp: { a: at(20), b: at(34), r: r + 2 }, parts: [] };
  if (!j || l < 1) return free;
  if (j.kind === 'spigot' && j.q.shape === 'rect') {
    // a rectangular spigot: the adapter «rectangle → round» (a loft) first, the hose slips over its round end
    const len = Math.min(JT_TR, l * 0.9),
      b = at(len);
    const o = prepEnd([b, ...path.slice(1)], { kind: 'end' }, r, rc);
    return {
      ...o,
      loft: [a, b, { shape: 'rect', w: j.q.w, hh: j.q.hh }, { shape: 'round', d: 2 * r }]
    };
  }
  if (j.kind === 'spigot' || j.kind === 'end')
    return { path: [at(-JT_OV), ...path], ext: JT_OV, clamp: { a: at(-14), b: at(-28), r: r + 6 }, parts: [] };
  const s = j.t + JT_VIS;
  if (s + JT_OV + 10 > l) return free;
  const c = at(s);
  return {
    path: [c, ...path.slice(1)],
    ext: 0,
    clamp: { a: at(s + 10), b: at(s + 24), r: r + 3 },
    parts: [
      { a: at(j.t - 25), b: at(s + JT_OV), r: rc, tag: 'Врезка в магистраль: патрубок' },
      { a: at(j.t - 3), b: at(j.t + 9), r: rc + 7, tag: 'Врезка в магистраль: хомут' }
    ]
  };
}
/** Builds a flexible duct: a coiled sleeve along the rounded path, put over the spigots and the collars with clamps. */
export function flexBuild(e, mb, col) {
  const r = ductW(e) / 2 + (+e.ins || 0),
    rc = (ductW(e) / 2) * 0.9;
  const J = ductJoints3(e);
  const e0 = prepEnd(flexTrace(e), J[0], r, rc);
  const e1 = prepEnd(e0.path.slice().reverse(), J[1], r, rc);
  const path = e1.path.slice().reverse();
  // resample with a step, radius alternating — the wire coils; the overlap over a spigot is a little wider
  const step = meshState.lite ? 44 : 22,
    rib = Math.min(r * 0.2, Math.max(4.5, r * 0.07)); // depth of the corrugation, mm
  const pts = [],
    rs = [];
  let k = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.round(l / (step / 2)));
    const over = (i === 1 && e0.ext > 0) || (i === path.length - 1 && e1.ext > 0);
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const t = j / n;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      rs.push(over ? r + 4 : k++ % 2 ? r - rib : r);
    }
  }
  mb.tag(`Гибкий воздуховод ø${ductW(e)}${e.ins ? ' в изоляции' : ''}`);
  mb.smooth(true);
  mb.ribbed(true);
  mb.sweep(pts, rs, col, meshState.lite ? 12 : 18);
  mb.ribbed(false);
  mb.smooth(false);
  for (const p of [...e0.parts, ...e1.parts]) {
    mb.tag(p.tag);
    mb.tube(p.a, p.b, p.r, GREY, 24);
  }
  for (const L of [e0.loft, e1.loft])
    if (L) {
      mb.tag('Переходник «прямоугольник → круг» на патрубке');
      ductTransition3(mb, L[0], L[1], L[2], L[3], '#6e757d');
    }
  mb.tag('Хомуты');
  for (const c of [e0.clamp, e1.clamp]) mb.tube(c.a, c.b, c.r, '#8b939d', 20);
}
/**
 * The saddle on the main and the rolled (beaded) joint at the spigot of a rigid tap (XT.duct.build3 → ductDetails3).
 * The saddle sits on the wall of the main (the main is found under the end), not inside it.
 */
export function tapRings(mb, e, rr, hh) {
  const pts = ductPath3(e);
  if (!e.tap || pts.length < 2) return;
  const J = ductJoints3(e),
    n = pts.length - 1;
  const mi = J[1] && J[1].kind === 'main' ? 1 : J[0] && J[0].kind === 'main' ? 0 : 1;
  const rect = e.shape === 'rect';
  // a rectangular tap: a flat frame (saddle collar) around the section instead of a round ring (r - the half-width + margin)
  const ring = (a, b, s0, s1, r) => {
    const u = jv.unit(jv.sub(b, a));
    const A = jv.add(a, jv.mul(u, s0)),
      B = jv.add(a, jv.mul(u, s1));
    if (rect) mb.obox(A, B, 2 * (r - 6) + 12, hh + 12, GREY);
    else mb.tube(A, B, r, GREY, 24);
  };
  const jm = J[mi] && J[mi].kind === 'main' ? J[mi] : null;
  mb.tag('Врезка в магистраль');
  if (mi === 1) ring(pts[n], pts[n - 1], jm ? jm.t - 3 : 40, jm ? jm.t + 9 : 70, rr + 6);
  else ring(pts[0], pts[1], jm ? jm.t - 3 : 40, jm ? jm.t + 9 : 70, rr + 6);
  if (rect) return; // the rolled bead is for round ducts; a rectangular one has flanges (ductDetails3)
  mb.tag('Вальцовка');
  if (mi === 1) ring(pts[0], pts[1], 14, 22, rr + 3);
  else ring(pts[n], pts[n - 1], 14, 22, rr + 3);
}
