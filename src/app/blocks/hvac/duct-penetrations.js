import { computeType, typeOf } from '../building/walls/wall-types.js';
import { opInfo, wallInfo } from '../building/walls/walls.js';
import { ductPath3 } from './air-units.js';
import { S, documentState, visible } from '../../core/document.js';
import { P, dist, inPoly, segSeg } from '../../core/geom.js';
import { query, queryAny } from '../../core/query.js';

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
      const p = segSeg(P(a[0], a[1]), P(b[0], b[1]), w.a, w.b);
      if (!p) continue;
      const tz = Math.hypot(p.x - a[0], p.y - a[1]) / lh;
      const zc = a[2] + (b[2] - a[2]) * tz;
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
      'Пена монтажная для заполнения зазоров проходок (по объёму, с запасом 50%)',
      Math.max(0.1, c.foamL * 1.5),
      'л'
    );
  }
  return rows;
}
/** 3D of the passes: the foam ring in the wall and, in a framed wall, the profile frame. mb in world coords. */
export function penetrationMesh(mb, e) {
  for (const c of ductWallCrossings(e)) {
    // only inside the wall: from face to face along the duct (a skew crossing is longer than the thickness)
    const nw = wallInfo(c.w).n;
    const cs = Math.max(0.2, Math.abs(c.u[0] * nw.x + c.u[1] * nw.y));
    const half = c.depth / 2 / cs - 1;
    const A = [c.p.x - c.u[0] * half, c.p.y - c.u[1] * half, c.z],
      B = [c.p.x + c.u[0] * half, c.p.y + c.u[1] * half, c.z];
    const Wd = c.round ? c.hole.D : c.hole.W,
      Hd = c.round ? c.hole.D : c.hole.H;
    mb.tag(
      `Проходка: пена монтажная (${c.kind === 'frame' ? 'обход в каркасе' : c.round ? 'алмазное бурение' : 'вырезка'})`
    );
    if (c.round) mb.tube(A, B, Wd / 2, '#e8d48a', 24);
    else mb.obox(A, B, Wd, Hd, '#e8d48a');
    if (c.kind === 'frame') {
      mb.tag('Проходка: обрамление профилем');
      mb.obox(A, B, Wd + 2 * 27, Hd + 2 * 27, '#b9bec4');
    }
  }
}

