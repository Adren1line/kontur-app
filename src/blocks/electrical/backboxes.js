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
 * - More conduits on a side than free knock-outs there: the rest go past the box, beside it, and come into its oblique knock-outs from the other
 *   side. A conduit larger than any knock-out ends before the box, the cable itself goes in.
 * Frame of a device: x along the wall, y into the wall (the face at 0), z up. Frame of the model: z along the joint axis, −y into the wall.
 */
import { S, documentState } from '../../core/document.js';
import { P, dist, dot, sub } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { query, queryFirst } from '../../core/query.js';
import { NV } from '../../core/xt.js';
import { byId, computeType, isKnauf, stayStuds, typeOf, wallInfo } from '../building/index.js';
import { backboxAuto, backboxRec, libModel, libModelPut, libModelReady } from '../catalog/index.js';
import { DEVK, devF, devS } from '../routing/index.js';
import { meshGroup } from '../view3d/index.js';
import { btBox, btSup } from './bticino.js';
import { roundCorners3 } from './cable-bends.js';
import { cableOD, gofraFor } from './cables.js';
import { serKey } from './device-series.js';
import { routeZ, wireBendR } from './routing.js';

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
  if (inBtBox(e.blk)) return btBox(e.blk, inHollow(e));
  return (v !== 'auto' && backboxRec(v)) || backboxAuto(inHollow(e));
}
/** Is the block one support in a box of BTicino (`blk.inst`, bticino.js): one rectangular box for the whole block. */
const inBtBox = b => !!b && serKey(b) === 'bt' && b.inst !== 'round';
/** Number of the boxes of a device (posts of the block, else the number of the kind). */
const devBoxCount = e =>
  inBtBox(e.blk)
    ? 1
    : Math.max(1, (!e.blk ? (DEVK[e.kind] || {}).box : serKey(e.blk) === 'bt' ? btSup(e.blk) : e.blk.posts) | 0);
/**
 * Half of the niche of one box of a layout along the wall and in height, mm: a round one or a rectangular one (`meta.w` × `meta.h`, bticino.js), lying or upright.
 * @param {object} L boxLayout
 * @returns {{x:number, z:number}}
 */
export function boxHalf(L) {
  const M = L.rec.meta;
  if (!M.w) return { x: M.niche / 2, z: M.niche / 2 };
  return L.vert ? { x: M.h / 2, z: M.w / 2 } : { x: M.w / 2, z: M.h / 2 };
}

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
  const vert = (n === 1 && !rec.meta.w) || !!(e.blk && e.blk.orient === 'v');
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

/** The points of the axis of a conduit that goes past the box and comes into it from the other side, in the plane of the wall [x, z]: the knock-out, the foot of
 * the entry at 45°, the turn upright beside the box (sg = 1 — the drop goes up). */
const wrapPts = (s, sg) => {
  const z = s.kz + s.dir[2] * BEND;
  return [
    [s.kx, s.kz],
    [s.kx + s.dir[0] * BEND, z],
    [s.x, z],
    [s.x, z + sg * 2 * (Math.abs(z - s.kz) + 200)]
  ];
};
/**
 * The least distance between the axes of two conduits that come into the knock-outs a and b (the entry at 45° and the drop over it), mm: the
 * conduits of two boxes side by side that lean towards each other would cross.
 * @param {object} a knock-out (boxSlots); `wrap` — its conduit goes past the box from the other side
 * @param {object} b
 * @param {boolean} upA does the drop of a go up
 * @param {boolean} upB the same for b
 */
function slotGap(a, b, upA, upB) {
  const line = (s, up) => {
    const sg = up ? 1 : -1;
    if (s.wrap) {
      const q = wrapPts(s, sg),
        out = [];
      for (let k = 0; k + 1 < q.length; k++) {
        const n = Math.ceil(Math.hypot(q[k + 1][0] - q[k][0], q[k + 1][1] - q[k][1]) / 5);
        for (let i = 0; i <= n; i++) out.push([0, 1].map(c => q[k][c] + ((q[k + 1][c] - q[k][c]) * i) / n));
      }
      return out;
    }
    const z = s.kz + s.dir[2] * BEND,
      out = [];
    for (let i = 0; i <= 12; i++) out.push([s.kx + ((s.x - s.kx) * i) / 12, s.kz + ((z - s.kz) * i) / 12]);
    for (let i = 1; i <= 24; i++) out.push([s.x, z + sg * i * 6]);
    return out;
  };
  const A = line(a, upA),
    B = line(b, upB);
  return Math.min(...A.map(p => Math.min(...B.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
}
/**
 * May the conduit of a device drop beside its box, x mm from the axis along the wall: inside the wall, clear of its openings, of the studs that
 * must stay and of the boxes of the other devices on the same face.
 * @param {object} d device
 * @param {number} x the axis of the drop, mm along the wall (the frame of the device)
 * @param {number} g outer diameter of the conduit, mm
 * @param {number} zf the foot of the turn under (over) the box, mm
 * @param {number} zR height of the route, mm
 */
function besideFree(d, x, g, zf, zR) {
  const w = boxWall(d);
  if (!w || w.arc) return false;
  const wi = wallInfo(w),
    s = devS(d),
    t = dot(sub(P(d.p.x + s.x * x, d.p.y + s.y * x), w.a), wi.u),
    m = g / 2 + 10,
    z0 = Math.min(zf, zR) - m,
    z1 = Math.max(zf, zR) + m,
    base = +w.z || 0;
  if (t < m || t > wi.L - m) return false;
  if (
    wi.ops.some(o => t > o.s0 - m && t < o.s1 + m && z1 > base + (o.o.sill || 0) && z0 < base + (o.o.sill || 0) + o.o.h)
  )
    return false;
  if (stayStuds(w).some(q => t > q.x0 - g / 2 && t < q.x1 + g / 2)) return false;
  return !query('dev', o => o !== d && o.host === d.host && dist(o.p, d.p) < 1000 && dot(devF(o), devF(d)) > 0).some(
    o => {
      const L = boxLayout(o);
      if (!L) return false;
      const xo = dot(sub(o.p, d.p), s),
        H = boxHalf(L),
        half = Math.max(...L.posts.map(q => Math.abs(q.x))) + H.x;
      // round boxes: the height of the whole row on both sides, as before
      const hz = L.rec.meta.w ? H.z : half;
      return Math.abs(xo - x) < half + m && L.posts.some(q => q.z > z0 - hz && q.z < z1 + hz);
    }
  );
}
/**
 * The oblique knock-outs of the other side of the boxes that a conduit may come into past them, its drop beside all the boxes of the block.
 * @param {object} d device
 * @param {object} L its boxes (boxLayout)
 * @param {boolean} up does the conduit come from above
 * @param {number} gof its outer diameter, mm
 * @param {number} zR height of its route, mm
 * @returns {object[]} as boxSlots, x — the axis of the drop, `wrap`
 */
function wrapSlots(d, L, up, gof, zR) {
  const far = Math.max(...L.posts.map(p => Math.abs(p.x))),
    reach = Math.ceil((1 + Math.tan(Math.PI / 8)) * wireBendR(gof)) + 4;
  return boxSlots(L, !up)
    .filter(s => Math.abs(s.dir[0]) > 0.3 && s.dMax >= gof && Math.sign(s.dir[0]) * s.kx > far)
    .map(s => ({ ...s, x: s.kx + s.dir[0] * BEND + Math.sign(s.dir[0]) * reach, wrap: true }))
    .filter(s => besideFree(d, s.x, gof, s.kz - (up ? BEND : -BEND), zR));
}
const BXE = { ver: -1, by: new Map() };
/**
 * Which knock-out every conduit of a device comes into. The conduits are taken in the order of their numbers, each gets the free knock-out
 * nearest to the axis of the device, large enough for it, so that the conduits do not touch one another. More conduits than knock-outs on
 * a side: the rest go past the box to the oblique knock-outs of the other side (`slot.wrap`); no place there either — they share the nearest one
 * (`over`). A conduit larger than any knock-out stops before the box and its cable goes in alone (`bare`).
 * @param {object} d device
 * @returns {{w: object, st: boolean, slot: object, up: boolean, gof: number, over: boolean, bare?: boolean}[]} st — the start of the cable is at the device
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
  const z0 = +d.z || 0,
    rest = [];
  const clear = (s, up, gof) => out.every(o => slotGap(o.slot, s, o.up, up) >= (o.gof + gof) / 2 + 1);
  for (const w of ws)
    for (const st of [true, false]) {
      if ((st ? w.from : w.to) !== d.id) continue;
      if (!w.pts || w.pts.length < 2) continue;
      const R = { zR: routeZ(w), gof: gofraFor(w.cable), od: cableOD(w.cable) },
        up = R.zR > z0;
      const all = boxSlots(L, up);
      const fits = g => all.filter(s => s.d >= g).concat(all.filter(s => s.d < g && s.dMax >= g));
      let fit = fits(R.gof);
      // a conduit larger than any knock-out: only its cable goes in
      const bare = !fit.length && all.some(s => s.d >= R.od);
      if (bare) fit = all.filter(s => s.d >= R.od);
      const free = fit.find(s => clear(s, up, R.gof));
      const q = { w, st, up, gof: R.gof, ...(bare ? { bare } : {}) };
      if (free) out.push({ ...q, slot: free, over: false });
      else if (all.length) rest.push({ ...q, slot: fit[0] || all[0], over: true, fits: !!fit.length, zR: R.zR });
    }
  // the knock-outs go to the cables in the order of the places they come from along the wall: their drops do not cross
  const s = devS(d),
    far = q => {
      const o = byId(q.st ? q.w.to : q.w.from),
        z = o && o.p ? o.p : q.st ? q.w.pts[q.w.pts.length - 1] : q.w.pts[0];
      return (z.x - d.p.x) * s.x + (z.y - d.p.y) * s.y;
    };
  for (const up of [true, false]) {
    const L_ = out.filter(q => q.up === up && !q.bare),
      X = L_.map(q => q.slot).sort((a, b) => a.x - b.x),
      ord = L_.slice().sort((a, b) => far(a) - far(b) || a.w.id - b.w.id);
    if (ord.every((q, i) => X[i].dMax >= q.gof)) ord.forEach((q, i) => (q.slot = X[i]));
  }
  for (const { fits, zR, ...q } of rest) {
    const slot = fits && !q.bare && wrapSlots(d, L, q.up, q.gof, zR).find(s => clear(s, q.up, q.gof));
    out.push(slot ? { ...q, slot, over: false } : q);
  }
  return out;
}
/**
 * How many conduits Ø16 a device takes from above without their touching one another: a tree of cables brings no more to one device while there is another
 * way (wiring.js boxPlaces).
 * @param {object} d device
 * @returns {{up:number, all:number}} up — straight into the upper knock-outs, all — with those that go past the box to the lower ones; Infinity — no box
 */
export function boxRoom(d) {
  const L = (DEVK[d.kind] || {}).mount === 'ceil' ? null : boxLayout(d);
  if (!L) return { up: Infinity, all: Infinity };
  const took = [];
  for (const s of boxSlots(L, true)) if (s.dMax >= 16 && took.every(o => slotGap(o, s, true, true) >= 17)) took.push(s);
  return { up: took.length, all: took.length + wrapSlots(d, L, true, 16, S.ceil).length };
}
/** The device at an end of the cable (st — the start) and its entry there (boxEntries): { d, E }. */
function entryOf(w, st) {
  const id = st ? w.from : w.to,
    d = id != null ? queryFirst('dev', x => x.id === id) : null;
  return { d, E: d ? boxEntries(d).find(x => x.w === w && x.st === st) : null };
}
/** The part of the key of the 3D of a cable that follows its entries into the boxes: the knock-outs at its ends. */
export const boxEndKey = w =>
  [true, false]
    .map(st => entryOf(w, st).E)
    .map(E => (E ? `${E.slot.post}${E.slot.id}${E.slot.wrap ? 'w' : ''}${E.bare ? 'b' : ''}` : ''))
    .join();
/** The length of the cable w without its conduit at its start (st) or end, mm: from the knock-out to the straight drop; 0 — the conduit comes into the box. */
export const boxBareEnd = (w, st) => ((entryOf(w, st).E || {}).bare ? BEND + DIVE : 0);
/**
 * The chase of a drop in 3D: it goes along the conduit (its shift along the wall and its arcs) from the device to the place where the conduit leaves the wall,
 * a trough from the face of the wall to the axis of the conduit.
 * @param {object} mb mesh builder in the plan coordinates
 * @param {number[][]} axis axis of the conduit, plan coordinates
 * @param {object} d device
 * @param {boolean} st the start of the cable is at the device
 * @param {number} width width of the chase, mm
 * @param {string} col colour
 * @param {boolean} [deep] the run lies in the wall: the chase goes on to its depth
 * @returns {boolean} false — nothing of the conduit is in the wall, nothing is drawn
 */
export function boxChase3D(mb, axis, d, st, width, col, deep = false) {
  if (!axis) return false;
  const s = devS(d),
    f = devF(d);
  // in the frame of the device: along the wall, depth, height
  const Q = [];
  let flat = Infinity; // depth of the straight drop
  for (const p of st ? axis : axis.slice().reverse()) {
    const dx = p[0] - d.p.x,
      dy = p[1] - d.p.y;
    const q = [dx * s.x + dy * s.y, -(dx * f.x + dy * f.y), p[2]];
    if (q[1] < 1) break;
    // the run itself goes along the wall: its chase is another one; a cable that goes deeper than its drop has left the chase (through the wall to the other side)
    const l = Q[Q.length - 1];
    if (l && Math.abs(q[2] - l[2]) < 0.3 * Math.hypot(q[0] - l[0], q[1] - l[1])) break;
    if (!deep && l && Math.abs(q[2] - Q[0][2]) > 2 * (BEND + DIVE)) {
      flat = Math.min(flat, l[1]);
      if (q[1] > flat + 3) break;
    }
    Q.push(q);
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
/** Half of the place the boxes of a device take on the wall, mm: { x — along it, z — in height }; null — no boxes. */
export function boxReach(d) {
  const L = (DEVK[d.kind] || {}).mount === 'ceil' ? null : boxLayout(d);
  if (!L) return null;
  const H = boxHalf(L);
  return {
    x: Math.max(...L.posts.map(q => Math.abs(q.x))) + H.x,
    z: Math.max(...L.posts.map(q => Math.abs(q.z - (+d.z || 0)))) + H.z
  };
}
/** The place of the drop of the cable w at a device with boxes, mm along the wall from the axis of the device; null — no box takes it. */
export function boxSlotX(d, w, st) {
  const E = boxEntries(d).find(x => x.w === w && x.st === st);
  return E ? E.slot.x : null;
}
/**
 * The corners of the end of a conduit at a device with boxes: out of the knock-out, the foot of the entry, the depth of the drop (past the box from the other side — also the turn beside it).
 * @param {object} d device
 * @param {object} w cable
 * @param {boolean} st the start of the cable is at the device
 * @param {number} y0 depth of the drop from the face of the wall, mm
 * @param {number} top height the drop goes to, mm
 * @returns {number[][]|null} plan coordinates, from the box on; null — the device has no box for it
 */
export function boxEndPts(d, w, st, y0, top) {
  const E = boxEntries(d).find(x => x.w === w && x.st === st);
  if (!E) return null;
  const s = devS(d),
    f = devF(d),
    K = E.slot,
    sg = E.up ? 1 : -1,
    at = (x, y, z) => [d.p.x + s.x * x - f.x * y, d.p.y + s.y * x - f.y * y, z];
  if (K.wrap) {
    // past the box: under it (over it), up beside it, then the depth of the route
    const [q0, q1, q2] = wrapPts(K, sg),
      zu = q2[1] + sg * (wireBendR(E.gof) + 14);
    return [
      at(q0[0] - K.dir[0] * 4, K.y, q0[1] - K.dir[2] * 4),
      at(q1[0], K.y, q1[1]),
      at(q2[0], K.y, q2[1]),
      at(K.x, K.y, zu),
      at(K.x, y0, zu + sg * DIVE)
    ];
  }
  const zo = K.kz + K.dir[2] * BEND,
    zd = sg * (top - zo) > DIVE + 20 ? zo + sg * DIVE : (zo + top) / 2,
    out = [at(K.kx - K.dir[0] * 4, K.y, K.kz - K.dir[2] * 4), at(K.x, K.y, zo)];
  if (sg * (top - zo) > 4) out.push(at(K.x, y0, zd));
  return out;
}
/**
 * The end of a conduit at a device with boxes for an axis that comes to the place of the device: the drop moved over its knock-out, the entry, every bend an arc.
 * @param {number[][]} pts axis of the conduit, plan coordinates
 * @param {object} d device
 * @param {object} w cable
 * @param {boolean} st the start of the cable is at the device (else the end)
 * @returns {number[][]} the new axis
 */
function boxConduitEnd(pts, d, w, st) {
  const L = st ? pts.slice() : pts.slice().reverse(),
    x = boxSlotX(d, w, st);
  if (x == null || pts.length < 2) return pts;
  const s = devS(d),
    f = devF(d),
    y0 = -((L[0][0] - d.p.x) * f.x + (L[0][1] - d.p.y) * f.y),
    V = boxEndPts(d, w, st, y0, L[1][2]);
  const r = roundCorners3(
    V.concat([[L[1][0] + s.x * x, L[1][1] + s.y * x, L[1][2]]]),
    wireBendR(gofraFor(w.cable), cableOD(w.cable))
  ).concat(L.slice(2));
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
      if (M.w) {
        const H = boxHalf(L);
        mb.box(p.x - H.x + 4, 0, p.z - H.z + 4, p.x + H.x - 4, M.dep, p.z + H.z - 4, M.col);
        return;
      }
      mb.tube([p.x, 0, p.z], [p.x, M.dep, p.z], M.niche / 2, M.col, 24);
      return;
    }
    const off = new Set(open.filter(o => o.slot.post === i).map(o => o.slot.id));
    const ids = ['body'];
    for (const [on, l] of [
      [p.up, (M.link || {}).up],
      [p.down, (M.link || {}).down]
    ])
      if (on) {
        ids.push(...l.on);
        off.add(l.off);
      }
    for (const k of M.ko) if (!off.has(k.id)) ids.push(k.id);
    // the view of the networks and the MEP mode show what is behind the finish: the mechanism is seen through the box
    libModelPut(mb, m, ids, p.map, false, null, true, NV.on ? { op: 0.35 } : {});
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
/** The height of a rectangular niche at the face of the wall that the plate of BTicino (86 mm) still covers. */
const NICHE_MAX = 82;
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
  const q = P(e.p.x - f.x * (w.th / 2), e.p.y - f.y * (w.th / 2));
  if (M.w) {
    // a box of BTicino: a rectangular niche in masonry (3 mm of mortar round the box), round holes Ø68 run into one in the boards (`drill`, sheet IDP002016);
    // the rim of 506L (90 mm) stands 13 mm deep under the plaster, so at the face the niche stays under the plate (86 mm)
    const w_ = M.w + 6,
      h_ = Math.min(M.h + 6, NICHE_MAX);
    const hole = M.drill
      ? { row: { n: M.drill.n, pitch: M.drill.step, r: M.drill.d / 2, a: M.drill.d / 2 - 1, vert: L.vert } }
      : L.vert
        ? { w: h_, h: w_ }
        : { w: w_, h: h_ };
    return [{ wall: w, p: [q.x, q.y, +e.z || 0], d: [-f.x, -f.y, 0], depth: M.nicheDep, ...hole }];
  }
  // one row of round niches; the bridge of the wall left between two of them gives way to the tunnel of the joint (its width, clear 1 mm a side)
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
      min = (M.niche + B.rec.meta.niche) / 2,
      A = boxHalf(L),
      C = boxHalf(B),
      rect = M.w || B.rec.meta.w;
    const hit = L.posts.some(p =>
      B.posts.some(q => {
        const dx = (o.p.x + so.x * q.x - e.p.x) * s.x + (o.p.y + so.y * q.x - e.p.y) * s.y - p.x;
        return rect ? Math.abs(dx) < A.x + C.x && Math.abs(q.z - p.z) < A.z + C.z : Math.hypot(dx, q.z - p.z) < min;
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
 * Checks of the conduits of a device: a cable larger than any knock-out of its box, more conduits than free knock-outs on both sides.
 * @param {object} e device
 * @param {Function} add add(element, level, text, point)
 */
export function boxEntryIssues(e, add) {
  const O = boxEntries(e).filter(o => o.over);
  if (!O.length) return;
  const top = Math.max(...devBackbox(e).meta.ko.map(k => k.d)),
    big = O.find(o => o.gof > top && !o.bare);
  add(
    e,
    'warn',
    big
      ? `Гофра Ø${big.gof} не входит в подрозетник: вводы — под трубу до Ø${top}. Кабель толще ввода — поставьте распаячную коробку.`
      : `В подрозетник ${O[0].up ? 'сверху' : 'снизу'} заходит больше гофр, чем у него свободных вводов (лишних: ${O.length}), места для обхода к вводам с другой стороны нет. Добавьте пост или распаячную коробку.`,
    e.p
  );
}
