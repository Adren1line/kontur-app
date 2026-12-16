/**
 * blocks/building/openings/door-models.js
 *
 * Manufacturer models of the hardware of an interior door (hinges, mortise locks, euro cylinders with a thumb-turn) placed by their data:
 * which models serve the choice of the door (`meta.use` 'door-interior', `meta.door.key` = the key of HINGE_T / LOCK_T, a cylinder for the
 * lock 'cyl'), where the model stands in the door (`meta.door`: origin, axes, which parts go to the frame, the pose of the moving parts of a
 * closed door, the parts hidden in a closed door, the parts that slide when the door is open) and what it mills out of the leaf and the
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

/** The use of the models of an interior door (model.json «use»). */
const DOOR_USE = 'door-interior';
/** How far a cut open to a face goes past it, mm: a pocket open to the edge of the leaf has no face left in the plane of the edge. */
const CUT_OVER = 0.05;
/** How far a through hole goes along its axis each way, mm (it cuts only the leaf or the frame it belongs to). */
const CUT_THRU = 400;
/**
 * The angle of the leaf, °, from which the leaf of a door with a concealed hinge of links (`meta.kin.links`) goes as the coupler
 * of the four-bar and the links are drawn; below it the leaf comes to the four-bar smoothly from its closed place and the
 * links stay folded in the bodies (not drawn): the simplified four-bar of a model does not close. The default for a model that
 * does not give its own angle `meta.kin.showFrom` (Morelli HH: 10 — its axes lie deep in the bodies, mz5).
 */
const KIN_IN = 30;
/** The angle of the leaf, °, from which the links of a hinge model are drawn: `meta.kin.showFrom` of the record, else KIN_IN. */
const kinInOf = rec => {
  const v = rec && rec.meta && rec.meta.kin && +rec.meta.kin.showFrom;
  return v > 0 ? v : KIN_IN;
};
/** Smooth step 0 → 1 with flat ends (t in 0..1). */
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);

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
 */
function placeOf(D, ns, O) {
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
    return [0, 1, 2].map(i => O[i] + v[0] * B[0][i] + v[1] * B[1][i] + v[2] * B[2][i]);
  };
  /** The door axis (0 s, 1 d, 2 z) of a model axis. */
  const A = i => B[i].findIndex(x => x !== 0);
  return { B, O, o, R, det, P, A };
}
/**
 * The cuts of a model (`meta.cut`) of one host ('leaf' | 'frame') in the coordinates of the door, for MB.cuts: a box — by two corners
 * (`open`: the faces that the pocket opens to are moved out by CUT_OVER), a round hole `cyl` and an outline `poly` (the outline of the item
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
        if (f[0] === '-') lo[i] -= CUT_OVER;
        else hi[i] += CUT_OVER;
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
        if (f[0] === '-') t0 -= CUT_OVER;
        else t1 += CUT_OVER;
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
 * The four-bar of a concealed hinge (`meta.kin.links`: the axis `a` of each link in the fixed half, `b` in the moving one, the
 * length L) in a door open by `a`°, in the plane of the door (s, d): the leaf turns by its angle (leafRot) and the four-bar gives
 * where the moving half must stand — the shift T of the leaf (the branch on the side of the leaf: the larger along `n`), the
 * axes A of the links in the frame and their ends E on the moving half. Null when the model has no links or no solution.
 * @param {object} rec the record of the hinge model
 * @param {object} pl placeOf of one hinge
 * @param {object} l the leaf
 * @param {number} a the angle of the leaf, °
 * @returns {{T:number[], A:number[][], E:number[][], R:number[][], links:object[]}|null} R — the ends of the links in the drawing (rest) pose
 */
function hingeKinOf(rec, pl, l, a) {
  const links = rec && rec.meta && rec.meta.kin && rec.meta.kin.links;
  if (!links || links.length < 2) return null;
  const l0 = { ...l, hw: null };
  const A = links.map(k => pl.P(k.a, false)),
    R = links.map(k => pl.P(k.b, false)),
    Q = links.map(k => leafRot(l0, ...pl.P(k.b, true).slice(0, 2), a));
  // T lies on the circle of the radius L_i round A_i − Q_i for both links
  const c1 = [A[0][0] - Q[0][0], A[0][1] - Q[0][1]],
    c2 = [A[1][0] - Q[1][0], A[1][1] - Q[1][1]],
    r1 = links[0].L,
    r2 = links[1].L;
  const dx = c2[0] - c1[0],
    dy = c2[1] - c1[1],
    dd = Math.hypot(dx, dy);
  if (dd < 1e-9 || dd > r1 + r2 || dd < Math.abs(r1 - r2)) return null;
  const f = (r1 * r1 - r2 * r2 + dd * dd) / (2 * dd),
    h = Math.sqrt(Math.max(0, r1 * r1 - f * f));
  const mx = c1[0] + (f * dx) / dd,
    my = c1[1] + (f * dy) / dd;
  const sols = [
    [mx - (h * dy) / dd, my + (h * dx) / dd],
    [mx + (h * dy) / dd, my - (h * dx) / dd]
  ];
  const n = [pl.B[2][0], pl.B[2][1]];
  const T = sols.sort((p, q) => q[0] * n[0] + q[1] * n[1] - (p[0] * n[0] + p[1] * n[1]))[0];
  return { T, A, R, E: Q.map(q => [q[0] + T[0], q[1] + T[1]]), links };
}
/**
 * The kinematics of the hinges of a leaf open by `a`° for the plan of its models: { show — the links are drawn, w — how far the
 * leaf follows the four-bar, shift [s, d] — the shift of the leaf (leafRot adds it), k — hingeKinOf }; null without links.
 * @param {object} rec the record of the hinge model
 * @param {object} pl placeOf of one hinge
 * @param {object} l the leaf
 * @param {number} a the angle of the leaf, °
 */
function hingeKinAt(rec, pl, l, a) {
  if (!(a > 0)) return null;
  const k = hingeKinOf(rec, pl, l, a);
  if (!k) return null;
  const from = kinInOf(rec);
  const w = a >= from ? 1 : smoother(a / from);
  return { show: a >= from, w, shift: [k.T[0] * w, k.T[1] * w], k };
}
/**
 * The plan of the hardware models of one leaf: { hinge, lock, cyl } (each { rec, m, pl } or null), the cuts of the leaf and of the frame,
 * and the door point of the handle axis of the lock (`hx`, `hz`). Null for the entry door or when no model of the choice is loaded.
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
  const plan = { hinge: null, lock: null, cyl: null, leafCuts: [], frameCuts: [], hinges: [] };
  const dm = (l.dlo + l.dhi) / 2;
  const hm = ld(pk.hinge);
  if (hm) {
    const D = pk.hinge.meta.door;
    plan.hinge = { rec: pk.hinge, m: hm };
    for (const z of hz) {
      const pl = placeOf(D, l.dir, [l.hs, D.at === 'mid' ? dm : l.dp, z]);
      plan.hinges.push(pl);
      plan.leafCuts.push(...doorCutsOf(pk.hinge.meta.cut, 'leaf', pl, true));
      plan.frameCuts.push(...doorCutsOf(pk.hinge.meta.cut, 'frame', pl, false));
    }
    // the links of a concealed hinge: the leaf goes as the coupler of the four-bar (the same shift for every hinge of the leaf)
    const open = Math.max(0, Math.min(110, +c.open || 0));
    const kin = plan.hinges.length ? hingeKinAt(pk.hinge, plan.hinges[0], l, open) : null;
    if (kin) {
      plan.kin = { ...kin, a: open, per: plan.hinges.map(pl => hingeKinOf(pk.hinge, pl, l, open)) };
      plan.shiftAt = ang => (Math.abs(ang - open) < 1e-9 ? plan.kin.shift : null);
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
 * door into the leaf builder `lm` (they turn with the leaf); the parts of `meta.door.hide` (links folded inside the bodies) are not drawn
 * in a closed door; in a door open by `meta.kin.showFrom`° (else KIN_IN°) and more the links of `meta.kin.links` are drawn into the frame builder, each turned
 * round its axis to its end on the moving half (the four-bar, hingeKinOf), with their axes.
 * @param {object} plan doorHwPlan
 * @param {object} mb the frame builder
 * @param {object} lm the leaf builder
 * @param {string} [col] the colour of the hinges (the choice of the door), none — the colours of the model
 */
export function doorHingesPut(plan, mb, lm, col) {
  if (!plan || !plan.hinge) return;
  const { rec, m } = plan.hinge,
    D = rec.meta.door,
    mov = new Set((rec.meta.kin && rec.meta.kin.moving) || []);
  const kin = plan.kin && plan.kin.show ? plan.kin : null;
  const links = (kin && rec.meta.kin.links) || [];
  const linkIds = new Set(links.map(k => k.part));
  // an open door shows the links and the axes of its four-bar (hidden while they are folded in a closed one)
  const D2 = kin
    ? { ...D, hide: (D.hide || []).filter(id => !linkIds.has(id) && !links.some(k => k.pins.includes(id))) }
    : D;
  plan.hinges.forEach((pl, hi) => {
    for (const [b, mv] of [
      [mb, false],
      [lm, true]
    ]) {
      b.hw(true);
      libModelPut(
        b,
        m,
        partIds(m, D2, id => !linkIds.has(id) && mov.has(id) === mv),
        (x, y, z) => pl.P([x, y, z], mv),
        pl.det < 0,
        col
      );
      b.hw(false);
    }
    const k = kin && kin.per[hi];
    if (!k) return;
    // each link turns round its axis in the frame from its rest pose (the drawing: along the cards) to its end on the moving half
    mb.hw(true);
    links.forEach((lk, i) => {
      const A = k.A[i],
        r = Math.atan2(k.R[i][1] - A[1], k.R[i][0] - A[0]),
        e = Math.atan2(k.E[i][1] - A[1], k.E[i][0] - A[0]),
        cs = Math.cos(e - r),
        sn = Math.sin(e - r);
      libModelPut(
        mb,
        m,
        [lk.part],
        (x, y, z) => {
          const p = pl.P([x, y, z], false),
            u = p[0] - A[0],
            v = p[1] - A[1];
          return [A[0] + u * cs - v * sn, A[1] + u * sn + v * cs, p[2]];
        },
        pl.det < 0,
        col
      );
    });
    mb.hw(false);
  });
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
  const slide = new Map((D.slide || []).filter(s => (s.if === 'open' ? open > 0 : open <= 0)).map(s => [s.part, s.d]));
  lm.hw(true);
  mb.hw(true);
  for (const id of partIds(m, D, () => true)) {
    const d = slide.get(id) || [0, 0, 0];
    libModelPut(fr.has(id) ? mb : lm, m, [id], (x, y, z) => pl.P([x + d[0], y + d[1], z + d[2]]), pl.det < 0);
  }
  if (plan.cyl) {
    const { m: cm, pl: pc } = plan.cyl;
    libModelPut(lm, cm, Object.keys(cm.parts), (x, y, z) => pc.P([x, y, z]), pc.det < 0);
  }
  lm.hw(false);
  mb.hw(false);
}
