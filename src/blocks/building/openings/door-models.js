/**
 * blocks/building/openings/door-models.js
 *
 * Manufacturer models of the hardware of an interior door (hinges, mortise locks, euro cylinders with a thumb-turn) placed by their data:
 * which models serve the choice of the door (`meta.use` 'door-interior', `meta.door.key` = the key of HINGE_T / LOCK_T, a cylinder for the
 * lock 'cyl'), where the model stands in the door (`meta.door`: origin, axes, which parts go to the frame, the pose of the moving parts of a
 * closed door, the parts not drawn, the parts that slide when the door is open), how it moves (`meta.kin`: the scissor of a concealed hinge) and what it mills out of the leaf and the
 * frame (`meta.cut`: boxes, round holes, profile holes in the coordinates of the model). A new model of the same type is a new choice with no
 * change of the code (docs/MODELS.md, section «Дверная фурнитура»). The entry door is not touched. While a model is not loaded the door
 * keeps its parametric graphics (door-hw.js).
 *
 * The frame of a door: s along the wall, d across it, z up (doors.js). A hinge stands on the hinge edge of the leaf (s = l.hs), a lock on the
 * free edge; the axes of the data: n — into the leaf from its edge, t — across the leaf towards the swing face (+d), z — up.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../../catalog/index.js';
import { lockMill } from './door-drawings.js';
import { leafRot } from './doors.js';
import { jambFace } from './hinge-mill.js';

/** The use of the models of an interior door (model.json «use»). */
const DOOR_USE = 'door-interior';
/** How far a cut open to a face goes past it, mm: a pocket open to the edge of the leaf has no face left in the plane of the edge. */
const CUT_OVER = 0.05;
/** How far a through hole goes along its axis each way, mm (it cuts only the leaf or the frame it belongs to). */
const CUT_THRU = 400;
/**
 * The interior door models of a type ('doorhinge', 'doorlock', 'doorcyl') that serve the key of the choice of the door (HINGE_T / LOCK_T key;
 * no key — all of the type), sorted by id.
 * @param {string} type
 * @param {string} [key]
 */
export function doorModelsOf(type, key) {
  return libModelsOf('building', type)
    .filter(m => m.meta && (m.meta.use || []).includes(DOOR_USE) && m.meta.door && (!key || m.meta.door.key === key))
    .sort((a, b) => a.id.localeCompare(b.id));
}
/** The model of a list asked by id, else the default one (`def`), else the first one; null for an empty list. */
const pickOf = (list, id, test) =>
  list.find(m => m.id === id) || (test && list.find(test)) || list.find(m => m.def) || list[0] || null;
/**
 * The records of the hardware models of a door by its choice: { hinge, lock, cyl } (null where no model serves the choice, and for the entry
 * door). The lock: the asked one (`c.lock.model`), else the one of the backset of the door (`meta.backset`, 50 by default); the cylinder: the
 * asked one (`c.lock.cyl`), else the shortest whose range of the leaf thickness (`meta.doorThickness`, the rule «Цилиндр — подбор по толщине
 * двери» of the knowledge base) holds the leaf, else the one nearest to it.
 * @param {object} c the configuration of the door (e.cfg)
 */
function doorHwPick(c) {
  const out = { hinge: null, lock: null, cyl: null };
  if (!c || c.mode === 'entry') return out;
  out.hinge = pickOf(doorModelsOf('doorhinge', c.hinges.type), c.hinges.model);
  out.lock = pickOf(doorModelsOf('doorlock', c.lock.type), c.lock.model, m => m.meta.backset === (c.lock.bs || 50));
  if (c.lock.type === 'cyl') {
    const th = +c.leaf.th || 40;
    const cs = doorModelsOf('doorcyl').sort((a, b) => (a.meta.L || 0) - (b.meta.L || 0));
    const fit = m => m.meta.doorThickness && th >= m.meta.doorThickness.min && th <= m.meta.doorThickness.max;
    const far = m =>
      m.meta.doorThickness ? Math.max(m.meta.doorThickness.min - th, th - m.meta.doorThickness.max, 0) : 1e9;
    out.cyl =
      cs.find(m => m.id === c.lock.cyl) || cs.find(fit) || cs.slice().sort((a, b) => far(a) - far(b))[0] || null;
  }
  return out;
}
/** Key for the 3D cache of the doors: how many door models are loaded (the door is rebuilt when a file arrives). */
export function doorModelsReady() {
  let n = 0;
  for (const t of ['doorhinge', 'doorlock', 'doorcyl']) for (const m of doorModelsOf(t)) if (libModelReady(m.id)) n++;
  return n;
}

/** A unit vector of the door (s, d, z) for an axis name of the data ('n', '-t', 'z' …) at a door edge whose `n` is ns. */
function axisVec(name, ns) {
  const sg = name[0] === '-' ? -1 : 1,
    k = name.replace('-', '');
  const v = k === 'n' ? [ns, 0, 0] : k === 't' ? [0, 1, 0] : [0, 0, 1];
  return v.map(x => x * sg);
}
/**
 * The placement of a model in the door: { B: rows — the door vector of each model axis, O: the door point of the model origin `meta.door.o`,
 * o, R: the diagonal of the turn of the moving parts of a closed door, det } and P(p, mv) — the door point of a model point (mv: a moving part).
 * @param {object} D meta.door of the record
 * @param {number} ns the sign of `n` along s (+1: into the leaf towards +s)
 * @param {number[]} O the door point of the origin
 * @param {number} [apart] how far along `n` the moving half stands from the fixed one in a closed door (the gap between the cards of a
 * concealed hinge, `meta.kin.gap`)
 * @param {number} [over] how far the pockets open to a face go past the item, mm (the cards sunk under the wood: seatOf)
 */
function placeOf(D, ns, O, apart = 0, over = CUT_OVER) {
  const ax = D.axes || { x: 'n', y: 't', z: 'z' };
  const B = [axisVec(ax.x, ns), axisVec(ax.y, ns), axisVec(ax.z, ns)];
  const o = D.o || [0, 0, 0],
    R = D.closed || [1, 1, 1];
  const det =
    B[0][0] * (B[1][1] * B[2][2] - B[1][2] * B[2][1]) -
    B[0][1] * (B[1][0] * B[2][2] - B[1][2] * B[2][0]) +
    B[0][2] * (B[1][0] * B[2][1] - B[1][1] * B[2][0]);
  const P = (p, mv) => {
    const q = mv ? [p[0] * R[0], p[1] * R[1], p[2] * R[2]] : p;
    const v = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
    return [0, 1, 2].map(i => O[i] + v[0] * B[0][i] + v[1] * B[1][i] + v[2] * B[2][i] + (mv && !i ? apart * ns : 0));
  };
  /** The door axis (0 s, 1 d, 2 z) of a model axis. */
  const A = i => B[i].findIndex(x => x !== 0);
  return { B, O, o, R, det, P, A, over };
}
/**
 * The cuts of a model (`meta.cut`) of one host ('leaf' | 'frame') in the coordinates of the door, for MB.cuts: a box — by two corners
 * (`open`: the faces that the pocket opens to are moved out by `pl.over`), a round hole `cyl` and an outline `poly` (the outline of the item
 * with its rounded ends: the cards, the faceplate, the strike; `open` along its axis) — prisms along their axis (`thru`: through the host). `mv` — the cuts belong to the moving parts (turned by `closed`).
 * @param {object[]} cuts meta.cut
 * @param {string} host
 * @param {object} pl placeOf
 * @param {boolean} mv
 */
function doorCutsOf(cuts, host, pl, mv) {
  const out = [];
  const AX = { x: 0, y: 1, z: 2 };
  for (const c of cuts || []) {
    if ((c.host || 'leaf') !== host) continue;
    if (c.box) {
      const lo = c.box.slice(0, 3),
        hi = c.box.slice(3, 6);
      for (const f of [].concat(c.open || [])) {
        const i = AX[f.replace(/[+-]/, '')];
        if (f[0] === '-') lo[i] -= pl.over;
        else hi[i] += pl.over;
      }
      const a = pl.P(lo, mv),
        b = pl.P(hi, mv);
      out.push({ box: [a[0], a[1], a[2], b[0], b[1], b[2]], id: c.id });
      continue;
    }
    const ia = AX[c.a || 'x'],
      ib = (ia + 1) % 3,
      ic = (ia + 2) % 3;
    let t0 = c.thru ? -CUT_THRU : c.t[0],
      t1 = c.thru ? CUT_THRU : c.t[1];
    // a prism open to the face across its axis goes past it as a box does
    for (const f of [].concat(c.open || []))
      if (AX[f.replace(/[+-]/, '')] === ia) {
        if (f[0] === '-') t0 -= pl.over;
        else t1 += pl.over;
      }
    // the outline in the model plane (ib, ic) at the axis value 0 → door points; the door axis of the prism and its range
    const pt = (u, v, t) => {
      const p = [0, 0, 0];
      p[ia] = t;
      p[ib] = u;
      p[ic] = v;
      return pl.P(p, mv);
    };
    const pts2 = c.cyl ? [c.cyl] : c.poly;
    const A0 = pl.P([0, 0, 0], mv),
      u3 = [0, 0, 0];
    u3[ia] = 1;
    const A1 = pl.P(u3, mv);
    const da = [0, 1, 2].find(i => Math.abs(A1[i] - A0[i]) > 0.5);
    const db = (da + 1) % 3,
      dc = (da + 2) % 3;
    const to2 = q => [q[db], q[dc]];
    const p0 = pt(0, 0, t0)[da],
      p1 = pt(0, 0, t1)[da];
    if (c.cyl) {
      const q = pt(c.cyl[0], c.cyl[1], 0);
      out.push({ cyl: to2(q), r: c.d / 2, a: da, t0: p0, t1: p1, id: c.id });
    } else out.push({ poly: pts2.map(q => to2(pt(q[0], q[1], 0))), a: da, t0: p0, t1: p1, id: c.id });
  }
  return out;
}
/**
 * The seat of a concealed hinge between the leaf and the frame: the gap of the hinge between its cards in a closed door (`meta.kin.gap`,
 * the maker: 1.6 … 4.6) against the gap of the door (HINGE_MILL `clear`, hingeClear): when they are equal the cards are flush with the
 * wood; a hinge with a wider gap has both its cards sunk alike by the half of the difference, the closed leaf stays in its place.
 * @param {object} rec the record of the hinge model
 * @param {object} l the leaf
 * @param {object} M doorModel
 * @returns {{gap:number, clear:number, sink:number}} the gap of the hinge, the gap leaf — jamb, how deep a card is under the wood, mm
 */
function seatOf(rec, l, M) {
  const gap = (rec.meta.kin && +rec.meta.kin.gap) || 0;
  if (!gap) return { gap: 0, clear: 0, sink: 0 };
  const e = l.dir > 0 ? l.hs : M.W - l.hs;
  const clear = e - jambFace(M.frPts, e);
  return { gap, clear, sink: (gap - clear) / 2 };
}
/** The pose of a scissor by the angle `ph` of the arm «axis of link 1 — common axis» in the plane (x, z) of the model (see hingeKinOf). */
function scissorPose(k, ph) {
  const [px, pz] = k.p,
    [sx, sz] = k.s,
    cz = k.c[1];
  const a = Math.hypot(px, cz - pz),
    b = Math.hypot(sx, cz - sz);
  const c = [-px + a * Math.cos(ph), pz + a * Math.sin(ph)];
  // the slider of link 2 stays in the slot x = −sx of the left half, link 2 is rigid
  const z2 = c[1] - Math.sqrt(Math.max(0, b * b - (c[0] + sx) ** 2));
  const t1 = ph - Math.atan2(cz - pz, px);
  let t2 = Math.atan2(z2 - c[1], -sx - c[0]) - Math.atan2(sz - cz, -sx);
  t2 -= 2 * Math.PI * Math.round(t2 / (2 * Math.PI));
  return { c, t: [t1, t2], slide: z2, turn: t1 + t2 };
}
/**
 * The scissor of a concealed hinge (`meta.kin` with `type: 'scissor'`) in a door open by `a`°. Two links are joined by a common axis `c`
 * in their middle; link 1 has its fixed axis in the left half (−p) and a slider in the slot of the right one (+s, the slot runs along
 * z), link 2 — the other way round. The halves mirror each other about the bisector through `c`, one degree of freedom; the solution is
 * exact from the closed door (0°) to the flat pose of the drawing (180°). In the plane (x, z) of the model, the left half stands still.
 * @param {object} rec the record of the hinge model
 * @param {number} a the angle of the leaf, °
 * @returns {{c:number[], t:number[], slide:number, turn:number, right:Function}|null} c — the common axis, t — the turns of the links,
 *   slide — the depth of the sliders in the slots, turn — the turn of the right half, right(x, z) — a point of it; null — no scissor
 */
function hingeKinOf(rec, a) {
  const k = rec && rec.meta && rec.meta.kin;
  if (!k || k.type !== 'scissor') return null;
  const flat = Math.atan2(k.c[1] - k.p[1], k.p[0]);
  let lo = flat,
    hi = flat + 2.6;
  const want = ((180 - a) * Math.PI) / 180;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (scissorPose(k, m).turn < want) lo = m;
    else hi = m;
  }
  const q = scissorPose(k, (lo + hi) / 2);
  const rot = (x, z, t) => [x * Math.cos(t) - z * Math.sin(t), x * Math.sin(t) + z * Math.cos(t)];
  // the fixed axis of link 2 carries the right half
  const u = rot(k.p[0], k.p[1] - k.c[1], q.t[1]),
    v = rot(k.p[0], k.p[1], q.turn);
  const T = [q.c[0] + u[0] - v[0], q.c[1] + u[1] - v[1]];
  const right = (x, z) => {
    const w = rot(x, z, q.turn);
    return [w[0] + T[0], w[1] + T[1]];
  };
  return { ...q, right };
}
/**
 * The map of the model points of link i of a scissor (`meta.kin.links[i].parts`) to the door at the pose q (hingeKinOf): the link turns round
 * the common axis. One function for the built hinge (doorHingesPut) and for every frame of the opening animation (plan.subs).
 * @param {object} rec the record of the hinge model
 * @param {object} pl placeOf of the hinge
 * @param {object} q the pose
 * @param {number} i
 * @returns {function(number, number, number): number[]}
 */
function linkAt(rec, pl, q, i) {
  const k = rec.meta.kin,
    cs = Math.cos(q.t[i]),
    sn = Math.sin(q.t[i]);
  return (x, y, z) => {
    const u = x - k.c[0],
      v = z - k.c[1];
    return pl.P([q.c[0] + u * cs - v * sn, y, q.c[1] + u * sn + v * cs], false);
  };
}
/** How far a part of the lock (`meta.door.slide`) is moved in the model at the angle a of the leaf, mm. */
const slideOf = (q, a) => ((q.if === 'open' ? a > 0 : a <= 0) ? q.d : [0, 0, 0]);
/**
 * The shift [s, d] of the leaf on a scissor (leafRot adds it to the turn round the hinge edge): the axis of link 2 in the leaf goes where
 * the scissor holds it. Zero in a closed door.
 * @param {object} rec the record of the hinge model
 * @param {object} pl placeOf of one hinge
 * @param {object} l the leaf
 * @param {number} a the angle of the leaf, °
 * @param {object} q hingeKinOf at the same angle
 */
function hingeShift(rec, pl, l, a, q) {
  const [x, z] = rec.meta.kin.p;
  const w = q.right(x, z),
    to = pl.P([w[0], 0, w[1]], false),
    from = leafRot({ ...l, hw: null }, ...pl.P([x, 0, z], true).slice(0, 2), a);
  return [to[0] - from[0], to[1] - from[1]];
}
/**
 * The plan of the hardware models of one leaf: { hinge, lock, cyl } (each { rec, m, pl } or null), the cuts of the leaf and of the frame,
 * and the door point of the handle axis of the lock (`hx`, `hz`); `subs` — the parts that do not go with the leaf as one body (the links of a
 * scissor, the sliding parts of the lock): their moving groups and their maps to the door at any angle (view3d buildDoor3 doorMove).
 * Null for the entry door or when no model of the choice is loaded.
 * @param {object} l the leaf (doors.js doorModel)
 * @param {object} M doorModel
 * @param {object} c the configuration
 * @param {number[]} hz the heights of the middles of the hinges
 * @param {number} [hp] the height of the axis of the latch when the model has no handle port (default: by LOCK_MILL)
 */
export function doorHwPlan(l, M, c, hz, hp) {
  if (c.mode === 'entry') return null;
  if (hp == null) hp = c.handle.h - ((lockMill(c) || {}).sp || 0);
  const pk = doorHwPick(c);
  const ld = r => (r ? libModel(r.id) : null);
  const plan = {
    hinge: null,
    lock: null,
    cyl: null,
    leafCuts: [],
    frameCuts: [],
    hinges: [],
    subs: [],
    gid: l.gid || ''
  };
  const dm = (l.dlo + l.dhi) / 2;
  const hm = ld(pk.hinge);
  if (hm) {
    const D = pk.hinge.meta.door;
    plan.hinge = { rec: pk.hinge, m: hm };
    const seat = seatOf(pk.hinge, l, M);
    const s0 = l.hs - l.dir * (seat.clear + seat.sink);
    for (const z of hz) {
      const at = [seat.gap ? s0 : l.hs, D.at === 'mid' ? dm : l.dp, z];
      const pl = placeOf(D, l.dir, at, seat.gap, CUT_OVER + Math.max(0, seat.sink));
      plan.hinges.push(pl);
      plan.leafCuts.push(...doorCutsOf(pk.hinge.meta.cut, 'leaf', pl, true));
      plan.frameCuts.push(...doorCutsOf(pk.hinge.meta.cut, 'frame', pl, false));
    }
    // a concealed hinge: the leaf goes as the scissor leads it (the same shift for every hinge of the leaf)
    const open = Math.max(0, Math.min(110, +c.open || 0));
    const kin = plan.hinges.length ? hingeKinOf(pk.hinge, open) : null;
    if (kin) {
      plan.kin = { ...kin, a: open, seat };
      const shift = hingeShift(pk.hinge, plan.hinges[0], l, open, kin);
      // the pose at another angle (a frame of the animation) is asked for several points in a row
      let was = { a: open, kin, shift };
      const poseAt = a => {
        if (Math.abs(a - was.a) > 1e-9) {
          const q = hingeKinOf(pk.hinge, a);
          was = { a, kin: q, shift: hingeShift(pk.hinge, plan.hinges[0], l, a, q) };
        }
        return was;
      };
      plan.shiftAt = a => poseAt(a).shift;
      // the hinges of a leaf differ by the height only: their links go by one motion
      (pk.hinge.meta.kin.links || []).forEach((_, i) =>
        plan.subs.push({ grp: plan.gid + 'k' + i, at: a => linkAt(pk.hinge, plan.hinges[0], poseAt(a).kin, i) })
      );
    }
  }
  const lm_ = l.act ? ld(pk.lock) : null;
  if (lm_) {
    const free = l.dir > 0 ? l.sb : l.sa;
    const D = pk.lock.meta.door;
    const port = id => (lm_.ports || []).find(p => p.id === id);
    const hpo = port('handle');
    // the handle stays at its height: the lock stands by the axis of its handle (the port of the model)
    const pl = placeOf(D, -l.dir, [free, dm, hpo ? c.handle.h - hpo.p[2] + (D.o || [0, 0, 0])[2] : hp]);
    plan.lock = { rec: pk.lock, m: lm_, pl };
    plan.leafCuts.push(...doorCutsOf(pk.lock.meta.cut, 'leaf', pl, false));
    if (M.leaves.length === 1) plan.frameCuts.push(...doorCutsOf(pk.lock.meta.cut, 'frame', pl, false));
    const inFrame = new Set(D.frame || []);
    (D.slide || []).forEach((q, i) => {
      if (inFrame.has(q.part)) return;
      const at = a => {
        const d = slideOf(q, a);
        return (x, y, z) => {
          const v = pl.P([x + d[0], y + d[1], z + d[2]]);
          return [...leafRot(l, v[0], v[1], a), v[2]];
        };
      };
      plan.subs.push({ grp: plan.gid + 't' + i, part: q.part, at });
    });
    if (hpo) {
      const q = pl.P(hpo.p);
      plan.hx = q[0];
      plan.hz = q[2];
    }
    const cm = ld(pk.cyl),
      cp = port('cyl');
    if (cm && cp) {
      const Dc = pk.cyl.meta.door;
      const pc = placeOf(Dc, -l.dir, pl.P(cp.p));
      plan.cyl = { rec: pk.cyl, m: cm, pl: pc };
      plan.leafCuts.push(...doorCutsOf(pk.cyl.meta.cut, 'leaf', pc, false));
    }
  }
  return plan.hinge || plan.lock ? plan : null;
}
/** The part ids of a model minus the hidden ones. */
const partIds = (m, D, keep) => Object.keys(m.parts).filter(id => !(D.hide || []).includes(id) && keep(id));
/**
 * Draws the hinge models of a plan: the fixed parts into the frame builder `mb`, the moving parts (`meta.kin.moving`) turned to the closed
 * door into the leaf builder `lm` (they turn with the leaf); the parts of the links of a scissor (`meta.kin.links[i].parts`: the link, its
 * slider, the common axis) — into the frame builder, turned round the common axis as the scissor holds them at the angle of the leaf.
 * @param {object} plan doorHwPlan
 * @param {object} mb the frame builder
 * @param {object} lm the leaf builder
 * @param {string} [col] the colour of the hinges (the choice of the door), none — the colours of the model
 */
export function doorHingesPut(plan, mb, lm, col) {
  if (!plan || !plan.hinge) return;
  const { rec, m } = plan.hinge,
    D = rec.meta.door,
    K = rec.meta.kin || {},
    mov = new Set(K.moving || []);
  const links = (plan.kin && K.links) || [],
    linked = new Set(links.flatMap(k => k.parts));
  for (const pl of plan.hinges) {
    for (const [b, mv] of [
      [mb, false],
      [lm, true]
    ]) {
      const ids = partIds(m, D, id => !linked.has(id) && mov.has(id) === mv);
      b.hw(true);
      libModelPut(b, m, ids, (x, y, z) => pl.P([x, y, z], mv), pl.det < 0, col);
      b.hw(false);
    }
    mb.hw(true);
    links.forEach((k, i) => {
      if (plan.gid) mb.grp(plan.gid + 'k' + i);
      libModelPut(mb, m, k.parts, linkAt(rec, pl, plan.kin, i), pl.det < 0, col);
    });
    if (plan.gid) mb.grp('');
    mb.hw(false);
  }
}
/**
 * Draws the lock and the cylinder of a plan: the lock into the leaf (the parts of `meta.door.frame` — the strike — into the frame builder),
 * the parts of `meta.door.slide` moved by their `d` when the door is open (a magnetic tongue goes into the case), the cylinder into the leaf.
 * @param {object} plan doorHwPlan
 * @param {object} mb the frame builder
 * @param {object} lm the leaf builder
 * @param {number} open the angle of the leaf, °
 */
export function doorLockPut(plan, mb, lm, open) {
  if (!plan || !plan.lock) return;
  const { rec, m, pl } = plan.lock,
    D = rec.meta.door,
    fr = new Set(D.frame || []);
  const slide = new Map((D.slide || []).map(s => [s.part, slideOf(s, open)]));
  lm.hw(true);
  mb.hw(true);
  for (const id of partIds(m, D, () => true)) {
    const d = slide.get(id) || [0, 0, 0],
      sub = plan.gid && plan.subs.find(q => q.part === id);
    if (sub) lm.grp(sub.grp);
    libModelPut(fr.has(id) ? mb : lm, m, [id], (x, y, z) => pl.P([x + d[0], y + d[1], z + d[2]]), pl.det < 0);
    if (sub) lm.grp('');
  }
  if (plan.cyl) {
    const { m: cm, pl: pc } = plan.cyl;
    libModelPut(lm, cm, Object.keys(cm.parts), (x, y, z) => pc.P([x, y, z]), pc.det < 0);
  }
  lm.hw(false);
  mb.hw(false);
}
