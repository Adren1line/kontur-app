/**
 * blocks/electrical/backboxes
 *
 * The backboxes behind sockets, switches and wall panels: the models of the library (catalog/backbox.js) put together into a block of posts,
 * the knock-outs opened for the conduits, the hole in the wall and the checks of the depth.
 * - The joint (by the drawing of KU1103) is on one axis of the box: the lock with a tongue and the wide tunnel on one side, the lock with
 *   a socket and the narrow tunnel on the other; the narrow tunnel goes into the wide one, the step is 71 mm. The screw posts stand on both
 *   axes, 60 mm apart, so a box turned by 90° for a horizontal block holds the mechanism the same way. The tunnels and locks reach past the
 *   niche of the box (Ø64), so at the free sides of a block they are cut off; the round knock-out behind a cut tunnel stays.
 * - A conduit comes into a real knock-out: straight into the free end of the joint axis (Ø17,6 — conduit 16) or at 45° into the wall of the box
 *   (20 × 24 — conduit up to 20). Every conduit of a device gets its own one; its drop stands over that knock-out.
 * Frame of a device: x along the wall, y into the wall (the face at 0), z up. Frame of the model: z along the joint axis, −y into the wall.
 */
import { documentState } from '../../core/document.js';
import { P, dist, dot, sub } from '../../core/geom.js';
import { MB, roundPath } from '../../core/mesh.js';
import { query, queryFirst } from '../../core/query.js';
import { computeType, isKnauf, typeOf, wallInfo } from '../building/index.js';
import { backboxAuto, backboxRec, libModel, libModelPut, libModelReady } from '../catalog/index.js';
import { DEVK, devF, devS } from '../routing/index.js';
import { meshGroup } from '../view3d/index.js';
import { wireBendR, wireRoute } from './routing.js';

/** The old kinds of a box (blk.box before the models) → the mark of the record; '' — by the wall. */
const OLD_MARK = { brick: '', conc: '', deep: 'ku1104' };
/** The new value of an old `blk.box` ('auto' for a kind that named only the material of the wall). */
export const boxMarkOf = v => (v in OLD_MARK ? OLD_MARK[v] || 'auto' : v || 'auto');

/** The wall a device stands on, or null (a column, no host). */
const boxWall = e => (e.host != null && queryFirst('wall', w => w.id === e.host)) || null;
/** Does the device stand in a hollow wall (plasterboard on a frame). */
function inHollow(e) {
  const h = boxWall(e);
  return !!h && isKnauf(h);
}
/**
 * The record of the backbox of a device: the mark chosen in the block or the usual one for its wall; null — no box (a surface mounted
 * block, a device of a kind without a box).
 * @param {object} e device
 * @returns {object|null}
 */
export function devBackbox(e) {
  if (!e.blk && !(DEVK[e.kind] || {}).box) return null;
  const v = boxMarkOf(e.blk && e.blk.box);
  if (v === 'none') return null;
  return (v !== 'auto' && backboxRec(v)) || backboxAuto(inHollow(e));
}
/** Number of the boxes of a device (posts of the block, else the number of the kind). */
const devBoxCount = e => Math.max(1, (e.blk ? e.blk.posts : (DEVK[e.kind] || {}).box) | 0);

/**
 * The boxes of a device in its frame.
 * @param {object} e device
 * @returns {{rec: object, posts: {x:number, z:number, up:boolean, down:boolean, map:Function, dir:Function}[], vert: boolean}|null}
 *   up / down — joined to the previous / the next box; map — a point of the model → the frame of the device, dir — a direction
 */
export function boxLayout(e) {
  const rec = devBackbox(e);
  if (!rec) return null;
  const n = devBoxCount(e),
    pitch = rec.meta.pitch,
    z0 = +e.z || 0;
  // a single box is turned with its joint axis upright: the straight knock-outs look up and down, to the conduits
  const vert = n === 1 || !!(e.blk && e.blk.orient === 'v');
  const posts = [];
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * pitch;
    const x = vert ? 0 : o,
      z = vert ? z0 - o : z0;
    const dir = vert ? (a, b, c) => [-a, -b, c] : (a, b, c) => [-c, -b, -a];
    posts.push({
      x,
      z,
      up: i > 0,
      down: i < n - 1,
      dir,
      map: (a, b, c) => {
        const q = dir(a, b, c);
        return [x + q[0], q[1], z + q[2]];
      }
    });
  }
  return { rec, posts, vert };
}
/** Free knock-outs of the walls of the boxes that look up (or down): { post, id, x (of the conduit), kx, kz, y, dir, d, dMax (the
 * whole plate behind a cut tunnel broken out) }, the nearest to the axis first. */
function boxSlots(L, up) {
  const { ko, link } = L.rec.meta,
    out = [];
  L.posts.forEach((p, i) => {
    for (const k of ko) {
      if ((p.up && k.id === link.up.off) || (p.down && k.id === link.down.off)) continue;
      const u = p.dir(...k.dir);
      if (Math.abs(u[1]) > 0.5 || (up ? u[2] < 0.3 : u[2] > -0.3)) continue;
      // another box of the block stands in the way of a knock-out of an inner box of an upright block
      if (L.vert && (up ? i > 0 : i < L.posts.length - 1)) continue;
      const q = p.map(...k.p);
      const x = q[0] + u[0] * BEND;
      out.push({ post: i, id: k.id, x, kx: q[0], kz: q[2], y: q[1], dir: u, d: k.d, dMax: k.dMax || k.d });
    }
  });
  return out.sort((a, b) => Math.abs(a.x) - Math.abs(b.x) || b.x - a.x);
}
/** How far from a knock-out the axis of the drop meets the axis of the entry, mm: the arc of a conduit 20 at 45° (R 80) fits into it. */
const BEND = 36;
/** The piece of a conduit over which its depth in the wall changes to the depth of the knock-out, mm. */
const DIVE = 60;

/**
 * The least distance between the axes of two conduits that come into the knock-outs a and b (the entry at 45° and the drop over it), mm: the
 * conduits of two boxes side by side that lean towards each other would cross.
 */
function slotGap(a, b, up) {
  const line = s => {
    const z = s.kz + s.dir[2] * BEND,
      out = [];
    for (let i = 0; i <= 12; i++) out.push([s.kx + ((s.x - s.kx) * i) / 12, s.kz + ((z - s.kz) * i) / 12]);
    for (let i = 1; i <= 24; i++) out.push([s.x, z + (up ? 1 : -1) * i * 6]);
    return out;
  };
  const A = line(a),
    B = line(b);
  return Math.min(...A.map(p => Math.min(...B.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
}
const BXE = { ver: -1, by: new Map() };
/**
 * Which knock-out every conduit of a device comes into. The conduits are taken in the order of their numbers, each gets the free knock-out
 * nearest to the axis of the device, large enough for it, so that the conduits do not touch one another. More conduits than knock-outs: the
 * rest share the nearest one (`over`).
 * @param {object} d device
 * @returns {{w: object, st: boolean, slot: object, up: boolean, gof: number, over: boolean}[]} st — the start of the cable is at the device
 */
function boxEntries(d) {
  if (BXE.ver !== documentState.docVer) {
    BXE.ver = documentState.docVer;
    BXE.by = new Map();
  }
  let out = BXE.by.get(d.id);
  if (out) return out;
  BXE.by.set(d.id, (out = []));
  const L = boxLayout(d);
  if (!L || (DEVK[d.kind] || {}).mount === 'ceil') return out;
  const ws = query('wire', w => w.from === d.id || w.to === d.id).sort((a, b) => a.id - b.id);
  const z0 = +d.z || 0;
  for (const w of ws)
    for (const st of [true, false]) {
      if ((st ? w.from : w.to) !== d.id) continue;
      const R = wireRoute(w);
      if (!R || !R.pts3.length) continue;
      const up = R.zR > z0;
      const all = boxSlots(L, up);
      const fit = all.filter(s => s.d >= R.gof).concat(all.filter(s => s.d < R.gof && s.dMax >= R.gof));
      const free = fit.find(s => out.every(o => o.up !== up || slotGap(o.slot, s, up) >= (o.gof + R.gof) / 2 + 1));
      const slot = free || fit[0] || all[0];
      if (slot) out.push({ w, st, slot, up, gof: R.gof, over: !free });
    }
  return out;
}
/**
 * The chase of a drop to a box in 3D: it goes along the conduit (its shift along the wall and its arcs) from the box up to the height of the route,
 * a trough from the face of the wall to the axis of the conduit.
 * @param {object} mb mesh builder in the plan coordinates
 * @param {number[][]} axis axis of the conduit, plan coordinates
 * @param {object} d device
 * @param {object} w cable
 * @param {boolean} st the start of the cable is at the device
 * @param {number} zR height of the route
 * @param {number} width width of the chase, mm
 * @param {string} col colour
 * @returns {boolean} false — the cable has no knock-out at the device, nothing is drawn
 */
export function boxChase3D(mb, axis, d, w, st, zR, width, col) {
  if (!axis || !boxEntries(d).some(x => x.w === w && x.st === st)) return false;
  const s = devS(d),
    f = devF(d);
  // in the frame of the device: along the wall, depth, height
  const Q = [];
  for (const p of st ? axis : axis.slice().reverse()) {
    const dx = p[0] - d.p.x,
      dy = p[1] - d.p.y;
    const q = [dx * s.x + dy * s.y, -(dx * f.x + dy * f.y), p[2]];
    if (q[1] < 1) break;
    Q.push(q);
    if (Math.abs(q[2] - zR) < 0.5) break;
  }
  if (Q.length < 2) return false;
  const at = (x, y, z) => [d.p.x + s.x * x - f.x * y, d.p.y + s.y * x - f.y * y, z];
  const rings = Q.map((q, i) => {
    const a = Q[Math.max(0, i - 1)],
      b = Q[Math.min(Q.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
      nx = ((b[2] - a[2]) / l) * (width / 2),
      nz = (-(b[0] - a[0]) / l) * (width / 2);
    return [
      at(q[0] - nx, q[1], q[2] - nz),
      at(q[0] - nx, -1.5, q[2] - nz),
      at(q[0] + nx, -1.5, q[2] + nz),
      at(q[0] + nx, q[1], q[2] + nz)
    ];
  });
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < 3; k++) {
      const [a, b, c, e] = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]];
      // a thin sheet seen from both sides
      mb.tri3(col, a, b, c);
      mb.tri3(col, a, c, e);
      mb.tri3(col, a, c, b);
      mb.tri3(col, a, e, c);
    }
  return true;
}
/**
 * The end of a conduit at a device with boxes: the drop is moved along the wall over its knock-out, goes to the depth of the knock-out in
 * front of it and enters the box.
 * @param {number[][]} pts axis of the conduit, plan coordinates
 * @param {object} d device
 * @param {object} w cable
 * @param {boolean} st the start of the cable is at the device (else the end)
 * @returns {number[][]} the new axis
 */
export function boxConduitEnd(pts, d, w, st) {
  const E = boxEntries(d).find(x => x.w === w && x.st === st);
  if (!E || pts.length < 2) return pts;
  const s = devS(d),
    f = devF(d),
    K = E.slot,
    sg = E.up ? 1 : -1;
  const L = pts.map(p => p.slice());
  if (!st) L.reverse();
  // the points of the drop: over the place of the device, in the wall and on its face
  const xy = L[0];
  let k = 0;
  while (
    k < L.length - 1 &&
    (Math.hypot(L[k][0] - xy[0], L[k][1] - xy[1]) < 1 || Math.hypot(L[k][0] - d.p.x, L[k][1] - d.p.y) < 1)
  ) {
    L[k] = [L[k][0] + s.x * K.x, L[k][1] + s.y * K.x, L[k][2]];
    k++;
  }
  const at = (x, y, z) => [d.p.x + s.x * x - f.x * y, d.p.y + s.y * x - f.y * y, z];
  const y0 = -((L[0][0] - d.p.x) * f.x + (L[0][1] - d.p.y) * f.y);
  const zo = K.kz + K.dir[2] * BEND,
    top = L[1][2];
  const zd = sg * (top - zo) > DIVE + 20 ? zo + sg * DIVE : (zo + top) / 2;
  const out = [
    [K.kx - K.dir[0] * 4, K.y, K.kz - K.dir[2] * 4],
    [K.x, K.y, zo]
  ].map(q => at(...q));
  if (sg * (top - zo) > 4) out.push(at(K.x, y0, zd));
  // the arcs: at 45° into the box and at both ends of the piece where the depth changes, of the radius the routes keep (wireBendR); a short leg
  // makes it the largest one that fits, so the legs between two arcs are shared
  const R = wireBendR(E.gof),
    m = out.length;
  const arc = roundPath(
    out.concat([L[1]]),
    (i, deg, l1, l2) =>
      Math.min(R * Math.tan((deg * Math.PI) / 360), l1 * (i === 1 ? 0.9 : 0.35), l2 * (i === m - 1 ? 0.9 : 0.6)),
    true
  ).pts;
  const r = arc.concat(L.slice(2));
  return st ? r : r.reverse();
}
/**
 * Puts the boxes of a device into a mesh builder in the frame of the device: joined sides with their locks and tunnels, open knock-outs where
 * a conduit or a jumper goes, the rest closed. Until the model is loaded — plain cups of the size of the box.
 * @param {object} mb mesh builder
 * @param {object} e device
 */
export function putBackboxes(mb, e) {
  const L = boxLayout(e);
  if (!L) return;
  const { rec, posts } = L,
    M = rec.meta,
    m = libModel(rec.id);
  const open = e.id != null ? boxEntries(e) : [];
  posts.forEach((p, i) => {
    if (!m) {
      mb.tag('Подрозетник');
      mb.tube([p.x, 0, p.z], [p.x, M.dep, p.z], M.niche / 2, M.col, 24);
      return;
    }
    const off = new Set(open.filter(o => o.slot.post === i).map(o => o.slot.id));
    const ids = ['body'];
    for (const [on, l] of [
      [p.up, M.link.up],
      [p.down, M.link.down]
    ])
      if (on) {
        ids.push(...l.on);
        off.add(l.off);
      }
    for (const k of M.ko) if (!off.has(k.id)) ids.push(k.id);
    libModelPut(mb, m, ids, p.map, false, null, true);
  });
}
/** The boxes of a device as a group of its 3D (null — a device without boxes or one that does not stand on a wall). */
export function backboxGroup(e) {
  if ((DEVK[e.kind] || {}).mount !== 'wall' || e.host == null || !devBackbox(e)) return null;
  const mb = MB();
  putBackboxes(mb, e);
  return meshGroup(mb.meshes(), { edges: false });
}
/** What the 3D of the boxes depends on besides the device: the wall (the choice of the box), the loaded model, the open knock-outs. */
export function backboxKey(e) {
  const rec = e.host != null ? devBackbox(e) : null;
  if (!rec) return '';
  return (
    '|' +
    rec.id +
    (libModelReady(rec.id) ? 1 : 0) +
    boxEntries(e)
      .map(o => `${o.slot.post}${o.slot.id}`)
      .join()
  );
}
/**
 * The holes of the boxes in the host wall (XT.dev.wallPass): a row of blind round holes by the niche of the maker, with slots between the
 * joined boxes for their tunnels.
 * @param {object} e device
 * @returns {object[]} passes with `depth` (wall-passes.js)
 */
export function boxWallHoles(e) {
  const w = (DEVK[e.kind] || {}).mount === 'wall' ? boxWall(e) : null;
  if (!w || w.arc) return [];
  const L = boxLayout(e);
  if (!L) return [];
  const M = L.rec.meta,
    wi = wallInfo(w),
    f = devF(e),
    t = dot(sub(e.p, w.a), wi.u);
  if (t < 0 || t > wi.L) return [];
  // one row of round niches; the bridge of the wall left between two of them gives way to the tunnel of the joint (its width, clear 1 mm a side)
  const q = P(e.p.x - f.x * (w.th / 2), e.p.y - f.y * (w.th / 2));
  return [
    {
      wall: w,
      p: [q.x, q.y, +e.z || 0],
      d: [-f.x, -f.y, 0],
      depth: M.nicheDep,
      row: { n: L.posts.length, pitch: M.pitch, r: M.niche / 2, a: M.link.w / 2 + 1, vert: L.vert }
    }
  ];
}
/** Thickness of what closes the far side of a wall behind a box (plaster, boards), mm: a box must not reach it. */
function farSkin(w, p) {
  const near = dot(sub(p, w.a), wallInfo(w).n) >= 0,
    ct = computeType(typeOf(w));
  // a lining has its boards on one side only, behind its frame there is the base wall
  if (ct.info && ct.info.lin) return 0;
  const ls = ct.layers;
  let r = 0;
  for (const l of near ? ls.slice().reverse() : ls) {
    if (l.cls !== 'plas' && l.cls !== 'gkl') break;
    r += l.th;
  }
  return r;
}
/**
 * Checks of the depth of the boxes: the niche deeper than the wall; the box of another device behind this one, back to back.
 * @param {object} e device
 * @param {Function} add add(element, level, text, point)
 */
export function boxDepthIssues(e, add) {
  const w = boxWall(e),
    L = w && !w.arc ? boxLayout(e) : null;
  if (!L) return;
  const M = L.rec.meta,
    room = w.th - farSkin(w, e.p);
  if (M.nicheDep > room) {
    add(
      e,
      'bad',
      `Подрозетник не помещается в стену: ниша ${M.nicheDep} мм, а до обшивки или штукатурки другой стороны ${Math.round(room)} мм (стена ${Math.round(w.th)} мм). Возьмите мелкую коробку, накладной монтаж или перенесите блок.`,
      e.p
    );
    return;
  }
  const s = devS(e),
    f = devF(e);
  for (const o of query('dev', x => x.host === e.host && x.id > e.id && dist(x.p, e.p) < 1000)) {
    if (dot(devF(o), f) > 0) continue;
    const B = boxLayout(o);
    if (!B || M.nicheDep + B.rec.meta.nicheDep <= w.th) continue;
    const so = devS(o),
      min = (M.niche + B.rec.meta.niche) / 2;
    const hit = L.posts.some(p =>
      B.posts.some(q => {
        const dx = (o.p.x + so.x * q.x - e.p.x) * s.x + (o.p.y + so.y * q.x - e.p.y) * s.y - p.x;
        return Math.hypot(dx, q.z - p.z) < min;
      })
    );
    if (hit)
      add(
        e,
        'bad',
        `Подрозетники спина к спине: с другой стороны стены на этом месте стоит устройство № ${o.id}, ниши ${M.nicheDep} + ${B.rec.meta.nicheDep} мм не помещаются в стену ${Math.round(w.th)} мм. Сдвиньте один из блоков.`,
        e.p
      );
  }
}
/**
 * Checks of the conduits of a device: a conduit larger than any knock-out of its box, more conduits than free knock-outs on that side.
 * @param {object} e device
 * @param {Function} add add(element, level, text, point)
 */
export function boxEntryIssues(e, add) {
  const O = boxEntries(e).filter(o => o.over);
  if (!O.length) return;
  const top = Math.max(...devBackbox(e).meta.ko.map(k => k.d)),
    big = O.find(o => o.gof > top);
  add(
    e,
    'warn',
    big
      ? `Гофра Ø${big.gof} не входит в подрозетник: вводы — под трубу до Ø${top}. Кабель заведите без гофры на последнем участке или поставьте распаячную коробку.`
      : `В подрозетник ${O[0].up ? 'сверху' : 'снизу'} заходит больше гофр, чем у него свободных вводов (лишних: ${O.length}). Заведите часть с другой стороны, добавьте пост или распаячную коробку.`,
    e.p
  );
}
