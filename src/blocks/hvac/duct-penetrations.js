/**
 * blocks/hvac/duct-penetrations
 *
 * Where a duct passes a wall. Block and monolithic walls (concrete, aerated / gas blocks, brick, gypsum blocks,
 * stone): a hole — diamond core drilling for a round duct, a diamond-cut (or chased) rectangular opening for a
 * rectangular one, 20 mm larger than the duct with its insulation. Framed walls and constructions (Knauf partitions,
 * wall linings on a frame): the frame goes round the duct — a framed opening of PN / PS profiles, 20 mm larger.
 * The gap between the duct and the hole / the frame is filled with mounting foam (volume counted). The 3D shows the
 * foam ring and, in a framed wall, the profile frame. Flexible connections (sloped legs to grilles and diffusers)
 * get their holes the same way.
 */
import { S, documentState, visible } from '../../core/document.js';
import { P, dist, inPoly } from '../../core/geom.js';
import { query, queryAny } from '../../core/query.js';
import {
  computeType,
  opInfo,
  passOutline,
  passPlanPoly,
  passRing,
  passSpan,
  typeOf,
  wallAxisHit,
  wallInfo,
  wallPassGeom
} from '../building/index.js';
import { ductPath3 } from './air-units.js';

const PEN_GAP = 20;
/** How a wall is passed: 'frame' (a framed wall or construction), 'core' (block / monolithic), 'other'. */
export function wallPassKind(w) {
  const t = typeOf(w);
  if (!t) return 'core';
  const C = computeType(t);
  if (t.kind === 'knauf' || (C.info && C.info.sys)) return 'frame';
  const cls = (C.layers || []).map(l => l.cls);
  if (cls.some(c => ['conc', 'aer', 'block', 'brick', 'pgp'].includes(c))) return 'core';
  if (cls.some(c => c === 'gkl') && cls.some(c => c === 'ins' || c === 'air')) return 'frame';
  return 'core';
}
function wallMatName(w) {
  const t = typeOf(w);
  const ms = t
    ? (computeType(t).layers || []).filter(l => ['conc', 'aer', 'block', 'brick', 'pgp'].includes(l.cls)).map(l => l.m)
    : [];
  return ms[0] || 'кладка';
}
const PEN_MEMO = new WeakMap();
/** Crossings of duct e with the walls: [{ w, p, z, kind, round, D | W×H (hole), depth, foamL }]. Memoised per
 * document version and the duct's own geometry (the plan draws the holes every frame). */
export function ductWallCrossings(e) {
  const k = documentState.docVer + JSON.stringify([e.pts, e.z, e.d, e.w, e.hh, e.ins, e.shape, e.flex, e.from, e.to]);
  const m = PEN_MEMO.get(e);
  if (m && m.k === k) return m.r;
  const r = ductWallCrossings0(e);
  PEN_MEMO.set(e, { k, r });
  return r;
}
function ductWallCrossings0(e) {
  const q = ductPath3(e);
  const ins = +e.ins || 0;
  const round = e.shape !== 'rect';
  const W = (round ? +e.d : +e.w) + 2 * ins,
    H = (round ? +e.d : +e.hh) + 2 * ins;
  const out = [];
  for (const w of query('wall')) {
    if (!visible(w) || !w.a || !w.b) continue;
    const w0 = +w.z || 0,
      w1 = w0 + (+w.h || S.ceil || 2700);
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1],
        b = q[i];
      // level and sloped segments (a flexible connection goes down to a grille at a slope); a riser steeper than
      // 60° does not pass a wall sideways
      const lh = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (lh < 1 || Math.abs(b[2] - a[2]) > lh * 1.75) continue;
      // the centre surface of the wall: its axis, the arc of a curved one (building/walls/wall-passes.js)
      const hit = wallAxisHit(w, a, b);
      if (!hit) continue;
      const p = hit.p,
        zc = hit.z;
      if (zc + H / 2 <= w0 || zc - H / 2 >= w1) continue;
      if (out.some(x => x.w === w && dist(x.p, p) < 150)) continue;
      // through a door / window opening: nothing to make
      if (
        queryAny(
          ['door', 'window', 'opening'],
          o =>
            o.host === w.id &&
            (() => {
              const I = opInfo(o);
              return I && inPoly(p, I.rect);
            })()
        )
      )
        continue;
      const kind = wallPassKind(w);
      const depth = +w.th || 100;
      const hole = round ? { D: Math.round(W + PEN_GAP) } : { W: Math.round(W + PEN_GAP), H: Math.round(H + PEN_GAP) };
      const holeA = round ? (Math.PI * (W + PEN_GAP) ** 2) / 4 : (W + PEN_GAP) * (H + PEN_GAP);
      const ductA = round ? (Math.PI * W * W) / 4 : W * H;
      out.push({
        w,
        p,
        z: Math.round(zc),
        // the axis of the pass in 3D (a sloped leg passes the wall at its slope) and the size of the duct with its insulation
        zc,
        d3: (() => {
          const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
          return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
        })(),
        n: hit.n,
        size: [W, H],
        flex: !!e.flex,
        u: [
          (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1),
          (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)
        ],
        kind,
        round,
        hole,
        depth,
        mat: kind === 'core' ? wallMatName(w) : '',
        foamL: Math.round((((holeA - ductA) * depth) / 1e6) * 10) / 10
      });
    }
  }
  return out;
}
/** Specification rows of the passes of duct e: [{ k, name, u, q }]. */
export function penetrationRows(e) {
  const rows = [];
  const add = (k, name, q, u = 'шт') => {
    const r = rows.find(x => x.k === k);
    if (r) r.q = Math.round((r.q + q) * 10) / 10;
    else rows.push({ k, name, q, u });
  };
  for (const c of ductWallCrossings(e)) {
    const hs = c.round ? `Ø${c.hole.D}` : `${c.hole.W}×${c.hole.H}`;
    if (c.kind === 'frame')
      add(`pf${hs}`, `Обход в каркасе стены: обрамление проёма ${hs} мм профилем ПН/ПС (вокруг воздуховода)`, 1);
    else if (c.round)
      add(`pd${hs}${c.depth}`, `Алмазное бурение отверстия ${hs} мм, глубина ${c.depth} мм (${c.mat})`, 1);
    else
      add(
        `pc${hs}${c.depth}`,
        `Вырезка проёма ${hs} мм алмазной резкой (или штроба), глубина ${c.depth} мм (${c.mat})`,
        1
      );
    add(
      'foam',
      'Пена монтажная для заполнения зазоров проходок (по объёму, с запасом 50 %)',
      Math.max(0.1, c.foamL * 1.5),
      'л'
    );
  }
  return rows;
}
/**
 * The pass of a crossing as the wall cuts it (XT.duct.wallPass → building/walls/wall-passes.js): the point of the axis on the centre
 * surface of the wall, the 3D direction of the axis and the size of the hole.
 * @param {object} c a crossing of ductWallCrossings
 * @returns {{wall:object, p:number[], d:number[], n:number[], r?:number, w?:number, h?:number}}
 */
const ductPassOf = c => ({
  wall: c.w,
  p: [c.p.x, c.p.y, c.zc],
  d: c.d3,
  n: c.n,
  ...(c.round ? { r: c.hole.D / 2 } : { w: c.hole.W, h: c.hole.H })
});
/** The passes of duct e through the walls (XT.duct.wallPass): one per crossing. */
export const ductWallPasses = e => ductWallCrossings(e).map(ductPassOf);
/** Signed area × 2 of a plan polygon (positive — counter-clockwise). */
const polyArea2 = q => q.reduce((t, p, i) => t + p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y, 0);
/**
 * The strip of a pass cut by the outline of its wall (a mitred end at a corner cuts it): the part of the convex polygon `q` inside the
 * convex outline of wall `w`. A curved wall or an outline that is not convex — `q` itself.
 * @param {Array<{x:number,y:number}>} q the strip
 * @param {object} w wall
 * @returns {Array<{x:number,y:number}>} the cut polygon, or `q` (the same array) when nothing is cut
 */
function holeInWall(q, w) {
  if (w.arc) return q;
  const wp = wallInfo(w).poly;
  if (!wp || wp.length < 3) return q;
  const sg = polyArea2(wp) > 0 ? 1 : -1;
  let out = q,
    cut = false;
  for (let i = 0; i < wp.length; i++) {
    const a = wp[i],
      b = wp[(i + 1) % wp.length],
      c = wp[(i + 2) % wp.length];
    // a reflex vertex: the outline is not convex (a rounded inner corner) — leave the strip whole
    if (sg * ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < -1e-6) return q;
    const side = p => sg * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const nx = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k],
        r = out[(k + 1) % out.length];
      const sp = side(p),
        sr = side(r);
      if (sp >= -1e-6) nx.push(p);
      if ((sp > 1e-6 && sr < -1e-6) || (sp < -1e-6 && sr > 1e-6)) {
        const t = sp / (sp - sr);
        nx.push(P(p.x + (r.x - p.x) * t, p.y + (r.y - p.y) * t));
        cut = true;
      } else if (sp < -1e-6) cut = true;
    }
    out = nx;
    if (out.length < 3) return q;
  }
  return cut ? out : q;
}
/** The part of the segment a–b inside the convex polygon `q` ([p, r]), or null. */
function clipSegConvex(a, b, q) {
  const sg = polyArea2(q) > 0 ? 1 : -1;
  let t0 = 0,
    t1 = 1;
  for (let i = 0; i < q.length; i++) {
    const u = q[i],
      v = q[(i + 1) % q.length];
    const side = p => sg * ((v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x));
    const sa = side(a),
      sb = side(b);
    if (sa < 0 && sb < 0) return null;
    if (sa < 0) t0 = Math.max(t0, sa / (sa - sb));
    else if (sb < 0) t1 = Math.min(t1, sa / (sa - sb));
  }
  if (t1 - t0 < 1e-6) return null;
  return [P(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0), P(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1)];
}
/**
 * The plan symbols of the passes of duct e: for every pass the strip of the channel between the faces of the wall — a parallelogram
 * along the real axis of the duct (a rectangle for a pass square to the wall), the same geometry the 3D hole is cut by.
 * @param {object} e duct
 * @returns {Array<{kind:string, poly:Array<{x:number,y:number}>, cross:Array<Array<{x:number,y:number}>>, wide:number, box:Array<{x:number,y:number}>|null, at:{x:number,y:number}, n:{x:number,y:number}, label:string}>}
 *   poly — the points of the strip (four; more or fewer where a corner of the walls cuts it); cross — the two diagonals; box — the outline of the framed opening of a framed wall (it follows the wall), else null;
 *   at — the point on the face of the wall the caption stands at, n — the unit normal of the wall there; label — «отв. …»
 */
export function ductHoleMarks(e) {
  const out = [];
  for (const c of ductWallCrossings(e)) {
    const g = wallPassGeom(ductPassOf(c));
    if (!g) continue;
    // at a corner the strip ends at the joint of the walls: it is cut by the outline of its own wall
    const full = passPlanPoly(g),
      poly = holeInWall(full, c.w);
    const ht = c.depth / 2;
    const at = (x, y) => P(c.p.x - g.n[1] * x + g.n[0] * y, c.p.y + g.n[0] * x + g.n[1] * y);
    let box = null;
    if (c.kind === 'frame') {
      const sp = passSpan(g);
      box = [at(sp.x0, -ht), at(sp.x1, -ht), at(sp.x1, ht), at(sp.x0, ht)];
    }
    out.push({
      kind: c.kind,
      poly,
      // the cross: the diagonals of the strip (of a strip cut to another number of points — of the whole one, inside the cut outline)
      cross:
        poly.length === 4
          ? [
              [poly[0], poly[2]],
              [poly[1], poly[3]]
            ]
          : [
              [full[0], full[2]],
              [full[1], full[3]]
            ]
              .map(d => clipSegConvex(d[0], d[1], poly))
              .filter(Boolean),
      box,
      // the width of the strip on the face of the wall, mm (the caption is drawn when there is room for it)
      wide: Math.hypot(full[1].x - full[0].x, full[1].y - full[0].y),
      at: at(0, ht),
      n: P(g.n[0], g.n[1]),
      label: c.round ? `отв. Ø${c.hole.D}` : `отв. ${c.hole.W}×${c.hole.H}`
    });
  }
  return out;
}
/** Thickness of the profile of the frame round a pass in a framed wall and the sheets it sits behind, mm (as drawn before: 27 round the hole). */
const PEN_FRAME = 27,
  PEN_SHEET = 13;
/**
 * 3D of the passes: the mounting foam — a ring between the hole and the duct along the axis of the pass, its ends in the faces of
 * the wall (nothing sticks out at an angle); in a framed wall also the frame of profiles round the opening, inside the wall behind
 * the sheets. mb in world coords.
 */
export function penetrationMesh(mb, e) {
  for (const c of ductWallCrossings(e)) {
    const g = wallPassGeom(ductPassOf(c));
    if (!g) continue;
    mb.tag(
      `Проходка: пена монтажная (${c.kind === 'frame' ? 'обход в каркасе' : c.round ? 'алмазное бурение' : 'вырезка'})`
    );
    passRing(mb, g, passOutline(c.round, c.size[0] / 2, c.size[1] / 2), '#e8d48a', 2);
    if (c.kind === 'frame') {
      // the frame follows the wall, not the duct: four profiles round the box of the channel, between the sheets
      mb.tag('Проходка: обрамление профилем');
      const sp = passSpan(g),
        t = sp.t,
        wd = Math.max(10, g.th - 2 * PEN_SHEET);
      const at = (x, z) => [g.p[0] + t[0] * x, g.p[1] + t[1] * x, z];
      const bar = (x0, x1, z0, z1) => mb.obox(at(x0, (z0 + z1) / 2), at(x1, (z0 + z1) / 2), wd, z1 - z0, '#b9bec4');
      bar(sp.x0 - PEN_FRAME, sp.x1 + PEN_FRAME, sp.z1, sp.z1 + PEN_FRAME);
      bar(sp.x0 - PEN_FRAME, sp.x1 + PEN_FRAME, sp.z0 - PEN_FRAME, sp.z0);
      bar(sp.x0 - PEN_FRAME, sp.x0, sp.z0, sp.z1);
      bar(sp.x1, sp.x1 + PEN_FRAME, sp.z0, sp.z1);
    }
  }
}
