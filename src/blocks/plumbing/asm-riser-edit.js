/**
 * blocks/plumbing/asm-riser-edit
 *
 * The edits of a sewer riser (asm-riser.js) by hand, as the MEP mode asks for them (blocks/mep/mepm-riser.js, by the record of the system: `riser` of
 * asmSystem): the riser through the levels as one object, the turn of the whole riser or of one of its parts about its axis, its place, the heights, a
 * tee more or less. Every edit changes the parameters `cfg` only and lays the parts out again; the undo step, changed() and the branches docked with the
 * riser are the caller's.
 *
 * The turn. The frame of a riser belongs to its wall (y — the distance of the axis from it), so a riser is turned by the angles of what looks aside from
 * its axis: the branches (`cfg.tees[i].a`), the outlet at the foot (`cfg.footA`), the cleanout of the inspection tee (`cfg.revA`) — degrees round the
 * axis seen from above, counterclockwise, 0 — from the wall (riser-sewer.js: rkDirXY); `cfg.turn` is the sum of the turns of the whole riser, for the
 * panel. The axis, the pipes, the joints of the levels and the clamps stay. `tees[i].hz` — the height was set by hand: «Собрать» of a sketch keeps it.
 */
import { P } from '../../core/geom.js';
import { asmSys, asmW } from '../assembly/index.js';
import { LV, lvEntsOf } from '../building/index.js';
import { libModelInfo } from '../catalog/index.js';
import { rsAxis, rsBuildOn, rsDirOpts, rsFootTip, rsHeadSeat, rsIs, rsJoin, rsTees } from './asm-riser.js';
import { rkAngOf, rkLayout, rkPorts, rkSideOf, rkTeeShift, sewClampGap } from './index.js';

/** The angle v in degrees, −180 < a ≤ 180, to 0.01. */
const reNorm = v => {
  const a = Math.round(((((+v || 0) % 360) + 360) % 360) * 100) / 100;
  return a > 180 ? Math.round((a - 360) * 100) / 100 : a;
};
/** The assemblies of the riser e on all the levels, bottom up: [{ lv (the level), e }]. */
function reOf(e) {
  const out = [];
  for (const lv of LV()
    .list.slice()
    .sort((p, q) => p.z - q.z))
    for (const x of lvEntsOf(lv.id)) if (x === e || (rsIs(x) && x.cfg.rid === e.cfg.rid)) out.push({ lv, e: x });
  return out;
}
/**
 * Lays the riser of the list (reOf) out again on its levels: the head of a level comes to the seat of the end that stands on it, the levels are linked
 * through the slabs again. relink — the riser stands at another place: the links are made anew. Returns the messages.
 */
function reLay(list, relink) {
  const msgs = [];
  const had = list.map(({ e }) => (e.ext || []).some(x => x.to && x.to.lv != null));
  for (const { lv, e } of list) {
    if (relink) e.ext = (e.ext || []).filter(x => !x.to || x.to.lv == null);
    msgs.push(...rsBuildOn(lv, e).msgs);
  }
  for (let i = 0; i + 1 < list.length; i++) {
    const { lv, e } = list[i],
      up = list[i + 1];
    if (!had[i] || !had[i + 1]) continue;
    const seat = rsHeadSeat(e),
      want = up.lv.z - lv.z + rsFootTip(up.e);
    if (seat == null || Math.abs(seat - want) <= 0.05) continue;
    e.cfg.top = Math.round((+e.cfg.top + want - seat) * 100) / 100;
    rsBuildOn(lv, e);
  }
  if (had.some(Boolean)) rsJoin(list);
  return [...new Set(msgs)];
}
/** Turns the branch, the outlet or the cleanout that has its angle in o[k] and its side in o[side] by deg. */
function reAim(o, k, side, deg) {
  o[k] = reNorm((o[k] != null ? +o[k] : rkAngOf({ dir: o[side] })) + deg);
  if (side in o) o[side] = rkSideOf(o[k]);
}
/** Turns everything that looks aside from the axis of the risers of the list by deg (counterclockwise seen from above). */
function reTurn(list, deg) {
  for (const { e } of list) {
    const c = e.cfg;
    for (const t of rsTees(e)) reAim(t, 'a', 'dir', deg);
    if (c.foot) reAim(c, 'footA', 'footDir', deg);
    if (+c.rev > 0) c.revA = reNorm((+c.revA || 0) + deg);
    c.turn = reNorm((+c.turn || 0) + deg);
  }
}
/**
 * What the part id of the riser e is to the edits: { k: 'tee', i (the index in cfg.tees), ids (the indices of the branches of its fitting — two in a cross),
 * a, z } | { k: 'rev' | 'foot', a, z } | { k: 'cap' } | { k: 'top' | 'zb', z } — the highest and the lowest pipe | null.
 */
function rePart(e, id) {
  const c = e.cfg,
    m = /^T(\d+)e?$/.exec(id || '');
  if (m) {
    const T = rsTees(e),
      i = T.findIndex(t => String(t.id) === m[1]);
    if (i < 0) return null;
    const f = rkLayout(e, T).fits.find(q => q.ports.some(p => p.i === i));
    return { k: 'tee', i, ids: f ? f.ports.map(p => p.i) : [i], a: rkAngOf(T[i]), z: +T[i].z || 0 };
  }
  if (id === 'RV') return { k: 'rev', a: +c.revA || 0, z: +c.rev || 0 };
  if (/^FT\d*$/.test(id || '')) return { k: 'foot', a: rkAngOf({ dir: c.footDir, a: c.footA }), z: +c.zb || 0 };
  if (id === 'CP') return { k: 'cap' };
  const pt = e.parts.find(x => x.id === id && x.k === 'run');
  if (!pt) return null;
  const runs = e.parts.filter(x => x.k === 'run');
  const end = (x, f) => f(x.p[2], x.p[2] + x.r[2][2] * x.prm.len);
  if (end(pt, Math.max) >= Math.max(...runs.map(x => end(x, Math.max))) - 0.5) return { k: 'top', z: +c.top || 0 };
  if (end(pt, Math.min) <= Math.min(...runs.map(x => end(x, Math.min))) + 0.5) return { k: 'zb', z: +c.zb || 0 };
  return null;
}
/** Turns one part of the riser e (rePart: a tee with both branches of a cross, the outlet, the inspection tee) by deg; returns what it was, or null. */
function reTurnPart(e, id, deg) {
  const G = rePart(e, id),
    c = e.cfg;
  if (!G || G.a == null) return null;
  if (G.k === 'tee') for (const i of G.ids) reAim(c.tees[i], 'a', 'dir', deg);
  else if (G.k === 'foot') reAim(c, 'footA', 'footDir', deg);
  else c.revA = reNorm((+c.revA || 0) + deg);
  return G;
}
/**
 * Sets a parameter of the riser e by its part (rePart): f = 'z' — the height of a branch (both of a cross), of the inspection tee, of the head or of the foot
 * (the end of the neighbouring level goes with it); 'a' — the angle, 'dir' — the side; 'dn', 'ang' (45 | 90) — of a branch. list — reOf(e). Returns true when it is set.
 */
function reSet(list, e, G, f, v) {
  const c = e.cfg,
    T = G.k === 'tee' ? c.tees[G.i] : null;
  if (f === 'a') {
    const d = reNorm(v) - G.a;
    const id = T ? 'T' + T.id : G.k === 'rev' ? 'RV' : 'FT';
    return !!reTurnPart(e, id, d);
  }
  if (f === 'dir' && T) {
    T.dir = v;
    delete T.a;
    return true;
  }
  if ((f === 'dn' || f === 'ang') && T) {
    T[f] = +v;
    return true;
  }
  if (f !== 'z' || !isFinite(+v)) return false;
  if (T) {
    const d = +v - G.z;
    for (const i of G.ids) {
      c.tees[i].z = Math.round((+c.tees[i].z + d) * 100) / 100;
      c.tees[i].hz = 1;
    }
    return true;
  }
  if (G.k === 'rev') {
    c.rev = Math.max(1, +v);
    return true;
  }
  if (G.k !== 'top' && G.k !== 'zb') return false;
  if (G.k === 'top' ? !(+v > +c.zb + 200) : !(+v < +c.top - 200)) return false;
  // the joint of two levels goes up or down as one: the head of the lower one is brought to the end of the upper one by reLay
  const n = list.findIndex(x => x.e === e),
    nb = list[n + (G.k === 'top' ? 1 : -1)];
  const tied = nb && (e.ext || []).some(x => x.to && x.to.lv === nb.lv.id);
  if (tied && G.k === 'top') nb.e.cfg.zb = +nb.e.cfg.zb + +v - +c.top;
  c[G.k] = +v;
  return true;
}
/** Puts the risers of the list at another place: at — { p, rot, y } as rsNew takes it (one place for all the levels). */
function rePlace(list, at) {
  for (const { e } of list) {
    e.p = P(at.p.x, at.p.y);
    e.rot = at.rot;
    e.cfg.y = at.y;
  }
}
/**
 * One tee more on the riser e: o — { z (the height of its branch), dn (50 | 110), ang (45 | 90), a (its angle, 0 — from the wall) }. Returns { id (of its
 * part), shift (how far it stands from the height asked: there is no room, mm) }.
 */
function reTeeAdd(e, o) {
  const T = rsTees(e);
  const t = { z: Math.round(o.z), dn: o.dn, ang: o.ang, dir: rkSideOf(o.a || 0), hz: 1 };
  if (o.a) t.a = reNorm(o.a);
  T.push(t);
  rsTees(e);
  return { id: 'T' + t.id, shift: Math.round(rkTeeShift(e, T)) };
}
/** Takes the part id away from the riser e (a tee with its branch, the inspection tee, the elbow of the outlet, the cap); returns its kind, or null. */
function reDel(e, id) {
  const G = rePart(e, id),
    c = e.cfg;
  if (!G || G.k === 'top' || G.k === 'zb') return null;
  if (G.k === 'tee') c.tees.splice(G.i, 1);
  else if (G.k === 'rev') c.rev = 0;
  else if (G.k === 'foot') c.foot = '';
  else c.head = '';
  return G.k;
}
/** What the library part prm of the palette becomes on a riser: { k: 'tee', dn, ang } — a tee into a pipe DN110, { k: 'rev' }, or null — it does not stand in a riser. */
function reFits(prm) {
  const m = prm && prm.rec ? libModelInfo(prm.rec) : null,
    M = m && m.meta;
  if (!M || !M.dn || M.dn.a !== 110) return null;
  if (M.fit === 'rev') return { k: 'rev' };
  return M.fit === 'tee' && M.dn.t === 110 && [50, 110].includes(M.dn.b)
    ? { k: 'tee', dn: M.dn.b, ang: M.ang === 45 ? 45 : 90 }
    : null;
}
/**
 * The ports of the branches of the riser e by the ids of its tees: Map(id → 'part:port'). A branch keeps its tee when the parts of the riser change (45° with
 * an elbow — 87,5° without it, two tees — a cross), the name of its port does not: the dockings are carried over by it.
 */
function rePorts(e) {
  const T = rsTees(e),
    kit = asmSys(e.sys).kit,
    out = new Map();
  const ps = e.parts
    .filter(pt => /^T\d/.test(pt.id))
    .flatMap(pt => kit.ports(pt).map(q => ({ k: pt.id + ':' + q.id, p: q.p, d: q.d })))
    .filter(q => Math.abs(q.d[2]) < 0.9);
  rkPorts(e, T).forEach((w, i) => {
    if (!w) return;
    const g = q => Math.hypot(q.p[0] - w.x, q.p[1] - w.y, q.p[2] - w.z);
    const b = ps.reduce((m, q) => (!m || g(q) < g(m) ? q : m), null);
    if (b && g(b) < 40) out.set(T[i].id, b.k);
  });
  return out;
}
/** The world point [x, y, z] of the axis of the riser e at the height z. */
const reAxis = (e, z = 0) => {
  const a = rsAxis(e);
  return [a.x, a.y, (+e.z || 0) + z];
};
/** The angle of rkDirXY of the direction d ([x, y] of the level) in the axes of the riser e. */
const reAngOf = (e, d) => {
  const W = asmW(e),
    o = W.inv([0, 0, 0]),
    q = W.inv([d[0], d[1], 0]);
  return reNorm((Math.atan2(-(q[0] - o[0]), q[1] - o[1]) * 180) / Math.PI);
};
/** The edits of the riser for the record of the series (asm-sewer.js: asmSystem 'polokal', `riser`). */
export const RS_EDIT = {
  of: reOf,
  lay: reLay,
  turn: reTurn,
  part: rePart,
  ports: rePorts,
  turnPart: reTurnPart,
  set: reSet,
  place: rePlace,
  teeAdd: reTeeAdd,
  del: reDel,
  dirs: rsDirOpts,
  fits: reFits,
  axis: reAxis,
  angOf: reAngOf,
  norm: reNorm,
  /** The least distance of the axis from a wall: the clamp of the series fits there. */
  gap: () => sewClampGap(110, { ser: 'polokal' })
};
