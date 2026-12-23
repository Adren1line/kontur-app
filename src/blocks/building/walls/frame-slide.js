/**
 * blocks/building/walls/frame-slide.js
 *
 * The way of a thing that stands on the face of a framed wall (a block of sockets, a panel) off a stud that must stay (frame-bodies.js): how far it goes
 * along the wall back and forth, and the buttons «Сдвинуть блок на N мм …». The new place is never in an opening, over a corner or behind another wall or a
 * column, on another block, over another body in the wall, behind furniture it was not behind before; nowhere to go — no button. What the shift touches (a
 * dimension to the block, the furniture at it) is told in words.
 */
import { S, visible } from '../../../core/document.js';
import { P, add, dot, inPoly, mul, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { log } from '../../uikit/index.js';
import { structBox } from '../structure/structure.js';
import { planWay } from './frame-acts.js';
import { byId, wallInfo } from './walls.js';

/** What may stand before a wall and close a block (the height is not asked: the same thing stays the same, a new one is not entered). */
const SLIDE_FURN = ['cab', 'casework', 'kitchen', 'kisland', 'tv', 'fix', 'rad'];
/** The way that is still beside the old place, mm (the design pitch of the studs). */
const FAR = 600;
/** The farthest way that is looked for, mm. */
const WAY = 1200;
/** How far from its sample points a body of furniture may come, mm (a kitchen gives the line of its back only). */
const DEEP = 800;
/** A dimension measures the block when its end is on the axis of the block, mm along the wall. */
const DIM_ON = 2;

/**
 * The ways and the buttons of a clash for a thing on the face of the wall (the `side` of frameIssues, frame-acts.js).
 * @param {object} h clash of frameClash
 * @param {object} o the thing: e (the entity with `p` on the face), out (the unit vector out of the wall), hw (half its plate along the wall, mm), z0, z1 (the
 *   plate, over the floor of the level), acc (accusative: «блок розеток»), others — [{ x0, x1, z0, z1 }] the places of the other things on the wall, along it
 * @returns {{h?:object, acts?:object[], tail?:string}}
 */
export function slideSide(h, o) {
  if (h.k !== 'stud' || !h.way) return {};
  const { e, out, hw, z0, z1 } = o,
    w = h.w,
    wi = wallInfo(w),
    u = wi.u,
    t0 = dot(sub(e.p, w.a), u);
  const over = (a0, a1, b0, b1) => a0 < b1 - 0.01 && a1 > b0 + 0.01;
  /** The points before the plate moved by d, `off` mm out of the face (minus — into the wall). */
  const pts = (d, off) => {
    const n = Math.max(2, Math.ceil((2 * hw) / 30));
    const r = [];
    for (let i = 0; i <= n; i++) r.push(add(add(e.p, mul(u, d - hw + (2 * hw * i) / n)), mul(out, off)));
    return r;
  };
  const blocks = [
    ...query('wall', q => q !== w && visible(q) && over(z0, z1, q.z || 0, (q.z || 0) + q.h)).map(q => wallInfo(q).poly),
    ...query('col', q => visible(q))
      .map(structBox)
      .filter(b => b && over(z0, z1, b.z0, b.z1))
      .map(b => b.poly)
  ].filter(q => q && q.length > 2);
  // only what comes to the strip the block may go along (its shape is dear to ask)
  const strip = [-1, 1].map(sg => add(add(e.p, mul(u, sg * (WAY + hw))), mul(out, sg > 0 ? 60 : 0)));
  const lo = k => Math.min(strip[0][k], strip[1][k]) - DEEP,
    hi = k => Math.max(strip[0][k], strip[1][k]) + DEEP;
  const furn = [];
  for (const t of SLIDE_FURN) {
    const X = XT[t];
    if (!X || !X.dist) continue;
    for (const q of query(t, visible)) {
      const Q = (X.sample && X.sample(q)) || [];
      const far = k => Math.min(...Q.map(p => p[k])) > hi(k) || Math.max(...Q.map(p => p[k])) < lo(k);
      if (Q.length && (far('x') || far('y'))) continue;
      // the outline of a fixture is its sample: `dist` would build it anew for every point
      furn.push({ q, has: t === 'fix' ? p => Q.length > 2 && inPoly(p, Q) : p => (X.dist(q, p) ?? 1) <= 0 });
    }
  }
  const behind = d => {
    const L = pts(d, 30);
    return furn.filter(f => [L[0], L[L.length >> 1], L[L.length - 1]].some(f.has)).map(f => f.q);
  };
  const was = behind(0);
  /** What ends the way at the shift d: the end of the face of its own wall, an opening, a wall or a column before the wall. */
  const ends = (d, x0, x1) => [
    ...(pts(d, -1).some(p => !inPoly(p, wi.poly)) ? [w] : []),
    ...wi.ops
      .filter(q => over(x0, x1, q.s0, q.s1) && over(z0, z1, q.o.sill || 0, (q.o.sill || 0) + q.o.h))
      .map(q => q.o),
    ...blocks.filter(q => pts(d, 5).some(p => inPoly(p, q)))
  ];
  // what it stands in already does not hold it: it goes out of there
  const stands = ends(0, t0 - hw, t0 + hw);
  /** true — a place for it, false — taken (farther there may be one), null — the end of the way: an opening, a corner, a column. */
  const ok = d => {
    if (Math.abs(d) > WAY) return null;
    const x0 = t0 + d - hw,
      x1 = t0 + d + hw;
    if (ends(d, x0, x1).some(q => !stands.includes(q))) return null;
    if (o.others.some(q => over(x0, x1, q.x0, q.x1) && over(z0, z1, q.z0, q.z1))) return false;
    return behind(d).every(q => was.includes(q));
  };
  let minus = h.way(-1, ok),
    plus = h.way(1, ok);
  // farther than a bay is another place of the room: told only when there is nothing nearer
  if (minus && plus && Math.max(minus, plus) > FAR) {
    if (minus < plus) plus = null;
    else minus = null;
  }
  const acts = [
    [-1, minus],
    [1, plus]
  ]
    .filter(q => q[1])
    .sort((a, b) => a[1] - b[1])
    .map(([sg, mm]) => ({
      l: `Сдвинуть ${o.acc} на ${mm} мм ${planWay(w, sg)}`,
      t: 'Смещается вдоль стены на своей высоте, кабели переложатся сами.',
      run: () => {
        const n = byId(e.id);
        if (!n) return;
        pushUndo();
        const q = P(n.p.x + u.x * sg * mm, n.p.y + u.y * sg * mm);
        if (n.p.z != null) q.z = n.p.z;
        n.p = q;
        changed();
        log(`№${e.id}: ${o.acc} — сдвиг на ${mm} мм ${planWay(w, sg)}`);
      }
    }));
  let tail = '';
  if (!acts.length) tail += ' Рядом свободного места нет: мешают проём, угол, мебель или другой блок.';
  else {
    const at = q => Math.abs(dot(sub(q, e.p), u)) < DIM_ON && Math.abs(dot(sub(q, e.p), out)) < w.th + 400;
    if (S.ents.some(q => XT[q.type] && XT[q.type].dimPts && visible(q) && XT[q.type].dimPts(q).some(at)))
      tail += ' К блоку поставлен размер: после сдвига его нужно поправить.';
    if (was.length) {
      const X = XT[was[0].type];
      const n = X.name ? X.name(was[0]) : X.group ? X.group(was[0]) : '';
      tail += ` Блок стоит у мебели или прибора${n ? ` («${n}»)` : ''}: проверьте место после сдвига.`;
    }
  }
  return { h: { ...h, minus, plus }, acts, tail };
}
