/**
 * blocks/plumbing/asm-water-mep
 *
 * What the water supply gives to the MEP mode besides its parts (asm-water.js): the bend of the PE-Xc pipe (a part 'bend': an arc of the radius R, the
 * angle ang; the radius of the palette is 5·D — BEND_K, the knowledge base «Изгиб труб PE-Xc»), the 3D of the library parts with the PPR models painted by
 * the system, the holders set by hand (the owner: a fastener is set at a point of a pipe and reaches the nearest wall; two points — on the pipe and on the
 * surface; the turn about the pipe and the point on the wall move it), the checks of the series (the bend under the least radius, a pipe end docked with
 * a fixture without a fitting, a holder without a support), the ports of the fixtures and of the manifold (a thread: Y.xport 'fixw') and «open the auto
 * route of the water in the MEP mode» — the pipes of the auto route of the level with their TECE fittings (pipe-fit.js: the jobs of the sites) become the
 * parts of the assemblies of their media; the arcs of the bend plan become bends, the holders of the route become holders of the assembly.
 *
 * A holder is a part of the kind 'clamp' without ports: p — the point on the axis of the pipe, r — [the axis of the pipe, the direction to the surface,
 * their cross product], prm: { host (the id of the pipe), s (mm from the end a), d, hk ('pex' — the section of the comb, 'ppr' — the PPR clip), kind
 * ('wall' | 'ceil' | 'slab' (the floor) | 'far' | 'none'), t (the axis → the surface, mm), rod, direct, man (the direction is set by hand) }.
 * No step of the holders of the water is offered: the knowledge base has no source of the step yet (the table CLAMP of the program is marked «типовые
 * значения»).
 */
import { S } from '../../core/document.js';
import {
  asmDockNear,
  asmJointOf,
  asmLibBuild,
  asmLinkOf,
  asmNew,
  asmPart,
  asmRecOf,
  asmSys,
  asmW
} from '../assembly/index.js';
import { libModel, libModelPut } from '../catalog/index.js';
import { entPortAt } from '../routing/index.js';
import { DIRECT_MAX, clampRay, clampRodRows, clampSurface, drawClampRod } from './clamp-fix.js';
import { fitAlignPaths, fitCutPath, fitSites, pprPaint } from './pipe-fit.js';
import { holderModelsKey } from './pipe-holder-models.js';
import { holderDrawOne, holderTop, pipeHolders } from './pipe-holders.js';
import { insTh } from './pipe-network.js';
import { PSYS, pipeAxis3 } from './pipes.js';

/** The point A moved along d by s. */
const wtrAt = (A, d, s) => [A[0] + d[0] * s, A[1] + d[1] * s, A[2] + d[2] * s];
/** a − b. */
const wtrSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The dot product. */
const wtrDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The cross product. */
const wtrX = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A vector of the unit length. */
const wtrU = v => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** The direction v of the level in the axes of the assembly (W — asmW). */
const wtrInvVec = (W, v) => wtrSub(W.inv(v), W.inv([0, 0, 0]));
/** An orthonormal frame [x, y, z] of a part whose axis z is the given unit vector. */
function wtrFrame(z) {
  const h = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const x = wtrU(wtrX(h, z));
  return [x, wtrX(z, x), z.slice()];
}
/** Is the part a holder set by hand. */
export const wtrIsClamp = pt => !!pt && pt.k === 'clamp';

/* ---- the bend of a PE-Xc pipe ---- */
/** The point of the arc of the bend pt at the angle t (rad) from its end a: the arc starts along r[2] and turns to r[0]. */
function wtrBendPt(pt, t) {
  const R = +pt.prm.R || 0,
    x = pt.r[0],
    z = pt.r[2];
  return [0, 1, 2].map(i => pt.p[i] + x[i] * R * (1 - Math.cos(t)) + z[i] * R * Math.sin(t));
}
/**
 * The two ports of a bend: a at its place (looks back along r[2]), b at the end of the arc (looks along the tangent). The kind of the ports is the pipe
 * itself (conn — 'pexc'): a bend joins a pipe end directly.
 * @param {object} pt the bend
 * @param {string} conn the kind of the ports
 */
export function wtrBendPorts(pt, conn) {
  const a = ((+pt.prm.ang || 0) * Math.PI) / 180,
    x = pt.r[0],
    z = pt.r[2];
  const shut = new Set(pt.prm.closed || []);
  const end = id => ({
    sys: pt.prm.sys,
    med: pt.prm.sys,
    pd: pt.prm.d,
    size: pt.prm.d,
    thr: null,
    kind: conn,
    conn,
    stop: 0,
    closed: shut.has(id)
  });
  const B = wtrBendPt(pt, a);
  return [
    { id: 'a', p: pt.p.slice(), d: z.map(v => -v), tip: pt.p.slice(), ...end('a') },
    { id: 'b', p: B, d: [0, 1, 2].map(i => x[i] * Math.sin(a) + z[i] * Math.cos(a)), tip: B.slice(), ...end('b') }
  ];
}
/** The axis of a bend as segments [{ a, b, d }] (the plan symbol, the bodies, the stand-in in 3D): a step of 15° at most. */
function wtrBendAxes(pt) {
  const a = ((+pt.prm.ang || 0) * Math.PI) / 180,
    n = Math.max(2, Math.ceil((+pt.prm.ang || 0) / 15));
  const out = [];
  for (let i = 0; i < n; i++)
    out.push({ a: wtrBendPt(pt, (a * i) / n), b: wtrBendPt(pt, (a * (i + 1)) / n), d: pt.prm.d });
  return out;
}
/** The points of a free piece of the pipe (a part 'flex') in the axes of the assembly. */
const wtrFlexPts = pt =>
  (pt.prm.pts || []).map(v => [0, 1, 2].map(i => pt.p[i] + pt.r[0][i] * v[0] + pt.r[1][i] * v[1] + pt.r[2][i] * v[2]));
/** The two ports of a free piece of the pipe: at its first and its last point, looking out along its end segments (the kind of the bend: the pipe itself). */
export function wtrFlexPorts(pt, conn) {
  const ps = wtrFlexPts(pt),
    n = ps.length;
  if (n < 2) return [];
  const shut = new Set(pt.prm.closed || []);
  const end = id => ({
    sys: pt.prm.sys,
    med: pt.prm.sys,
    pd: pt.prm.d,
    size: pt.prm.d,
    thr: null,
    kind: conn,
    conn,
    stop: 0,
    closed: shut.has(id)
  });
  return [
    { id: 'a', p: ps[0].slice(), d: wtrU(wtrSub(ps[0], ps[1])), tip: ps[0].slice(), ...end('a') },
    { id: 'b', p: ps[n - 1].slice(), d: wtrU(wtrSub(ps[n - 1], ps[n - 2])), tip: ps[n - 1].slice(), ...end('b') }
  ];
}
/** The axis of a part of the pipe as segments [{ a, b, d }]: a free piece by its points, a bend by its arc. */
export function wtrPipeAxes(pt) {
  if (pt.k === 'bend') return wtrBendAxes(pt);
  const ps = wtrFlexPts(pt),
    out = [];
  for (let i = 0; i + 1 < ps.length; i++) out.push({ a: ps[i], b: ps[i + 1], d: pt.prm.d });
  return out;
}
/** The length of the pipe of a part along its axis, mm: a piece, a bend (R · angle), a free piece (its polyline); 0 for a fitting. */
export function wtrPipeLen(pt) {
  if (pt.k === 'run') return +pt.prm.len || 0;
  if (pt.k === 'bend') return ((+pt.prm.R || 0) * (+pt.prm.ang || 0) * Math.PI) / 180;
  if (pt.k === 'flex') return wtrPipeAxes(pt).reduce((s, x) => s + Math.hypot(...wtrSub(x.b, x.a)), 0);
  return 0;
}
/** The 3D of a bend or of a free piece: the tube of the pipe along its axis. */
export function wtrPipeBuild(pt, mb, o = {}) {
  mb.tag(o.tag || '');
  const col = o.pipe || '#d8dde2',
    r = pt.prm.d / 2;
  const ax = wtrPipeAxes(pt);
  ax.forEach((s, i) => {
    // the inner joints of the segments overlap a little: the tube stays whole at the turns
    const u = wtrU(wtrSub(s.b, s.a)),
      e0 = i ? Math.min(r * 0.5, Math.hypot(...wtrSub(s.b, s.a)) / 2) : 0,
      e1 = i < ax.length - 1 ? Math.min(r * 0.5, Math.hypot(...wtrSub(s.b, s.a)) / 2) : 0;
    mb.tube(wtrAt(s.a, u, -e0), wtrAt(s.b, u, e1), r, col, 20);
  });
  mb.tag('');
}
/** The smallest radius of the turns of a free piece of the pipe, mm (the circle through three of its points where the pipe turns by over 1°), or Infinity. */
function wtrFlexRmin(pt) {
  const ps = wtrFlexPts(pt);
  let mn = Infinity;
  for (let i = 1; i + 1 < ps.length; i++) {
    const a = wtrSub(ps[i], ps[i - 1]),
      b = wtrSub(ps[i + 1], ps[i]);
    const la = Math.hypot(...a),
      lb = Math.hypot(...b);
    if (la < 1e-6 || lb < 1e-6) continue;
    const t = Math.acos(Math.max(-1, Math.min(1, wtrDot(a, b) / (la * lb))));
    if (t < Math.PI / 180) continue;
    // the arc through the turn: the shorter of the two legs is its chord
    mn = Math.min(mn, Math.min(la, lb) / (2 * Math.sin(t / 2)));
  }
  return mn;
}
/** The determinant of a frame: negative for a mirrored part. */
const wtrDet = r =>
  r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
  r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
  r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
/** The 3D of a library part or of a piece of a pipe: the PPR models are painted by the colour of the system (pipe-fit.js pprPaint), the rest as the library kit draws them. */
export function wtrLibBuild(kit, pt, mb, o = {}) {
  const m = pt.k === 'lib' ? asmRecOf(pt) : null;
  if (m && m.meta && m.meta.mat === 'ppr') {
    const mod = libModel(m.id);
    if (mod) {
      mb.tag(o.tag || '');
      const map = (x, y, z) => [0, 1, 2].map(i => pt.p[i] + pt.r[0][i] * x + pt.r[1][i] * y + pt.r[2][i] * z);
      libModelPut(mb, pprPaint(mod, o.pipe), Object.keys(mod.parts), map, wtrDet(pt.r) < 0);
      mb.tag('');
      return;
    }
  }
  asmLibBuild(kit, pt, mb, o);
}

/* ---- the holders set by hand ---- */
/**
 * Finds the support of the holder pt of the assembly e again and writes its fixing: the place on the pipe by prm.s; the nearest wall or slab (clampSurface,
 * as the clamps of the auto route), a pipe low over the floor — the floor; or along the direction set by hand (prm.man) the first surface it meets.
 * Returns false when the pipe of the holder is gone.
 */
function wtrClampSeat(e, pt) {
  const host = asmPart(e, pt.prm.host);
  if (!host || host.k !== 'run' || host.prm.len == null) return false;
  const u = host.r[2],
    W = asmW(e);
  const s = Math.max(10, Math.min(host.prm.len - 10, pt.prm.s));
  pt.prm.s = s;
  pt.prm.d = host.prm.d;
  pt.p = wtrAt(host.p, u, s);
  const pw = W.pt(pt.p),
    uw = W.vec(u);
  const top = holderTop(pt.prm.hk, pt.prm.d);
  const perp = d0 => {
    const al = wtrDot(d0, u);
    return wtrU([d0[0] - u[0] * al, d0[1] - u[1] * al, d0[2] - u[2] * al]);
  };
  let dir, t, kind;
  if (pt.prm.man) {
    dir = perp(pt.r[1]);
    const dw = W.vec(dir);
    if (dw[2] < -0.7) {
      // down to the floor of the level
      kind = 'slab';
      t = pw[2] / -dw[2];
    } else {
      const h = clampRay(pw, dw);
      t = h.t;
      kind = h.kind;
    }
  } else {
    const f = clampSurface(pw, uw, pt.prm.d, { top, mode: 'auto' });
    if (f.kind === 'floor') {
      // the sewer takes it for «no clamps»; a water pipe low over the floor stands on it (a pipe in a wall — in a chase — has no holder)
      const low = Math.abs(uw[2]) < 0.7 && pw[2] < 300;
      kind = low ? 'slab' : 'none';
      t = low ? pw[2] : 0;
      dir = low ? wtrInvVec(W, [0, 0, -1]) : perp(pt.r[1]);
    } else {
      kind = f.kind === 'far' || f.kind === 'none' ? f.kind : f.fixKind || f.kind;
      t = f.t;
      dir = perp(wtrInvVec(W, f.dir));
    }
  }
  const fixed = kind === 'wall' || kind === 'ceil' || kind === 'slab';
  const rod = fixed && isFinite(t) ? Math.max(0, t - top) : 0;
  Object.assign(pt.prm, {
    kind,
    t: fixed && isFinite(t) ? Math.round(t * 10) / 10 : 0,
    rod: Math.round(rod * 10) / 10,
    // a holder on the floor is screwed on (the comb, the clip stand on the slab); to a wall — screwed on when it is near
    direct: fixed && (kind === 'slab' || rod < DIRECT_MAX),
    thr: 'M8'
  });
  pt.r = [u.slice(), dir, wtrX(u, dir)];
  return true;
}
/**
 * A holder of the series on the pipe hostId of the assembly e at s mm from its end a (not yet in the assembly), fixed to the nearest wall, slab or the floor.
 * o: { wall (a point of the surface in the axes of the assembly: the holder looks to it), dir (the direction to the surface) }. Returns { part } or { err }.
 * @param {string} sk the series ('teceflex' | 'ppr')
 */
export function wtrClampAt(sk, kit, e, hostId, s, o = {}) {
  const host = asmPart(e, hostId);
  if (!host || host.k !== 'run' || host.prm.len == null)
    return { err: 'Крепление ставится на прямую трубу: укажите точку на трубе' };
  const pt = {
    id: kit.id(),
    k: 'clamp',
    p: host.p.slice(),
    r: [host.r[2].slice(), [0, 0, -1], [0, 1, 0]],
    prm: { sys: host.prm.sys, host: hostId, s, d: host.prm.d, hk: sk === 'ppr' ? 'ppr' : 'pex' }
  };
  if (o.wall || o.dir) {
    const p = wtrAt(host.p, host.r[2], s);
    pt.r[1] = wtrU(o.dir || wtrSub(o.wall, p));
    pt.prm.man = true;
  }
  wtrClampSeat(e, pt);
  return { part: pt };
}
/** Turns the holder id about its pipe by deg degrees: the direction is then set by hand, the holder goes to the surface it meets. */
export function wtrClampTurn(e, id, deg) {
  const pt = asmPart(e, id);
  if (!wtrIsClamp(pt)) return false;
  const u = pt.r[0],
    d = pt.r[1],
    a = (deg * Math.PI) / 180;
  const x = wtrX(u, d);
  pt.r[1] = wtrU([0, 1, 2].map(i => d[i] * Math.cos(a) + x[i] * Math.sin(a)));
  pt.prm.man = true;
  return wtrClampSeat(e, pt);
}
/** Moves the point of the holder id on the surface to the point w (the axes of the assembly); null — back to the nearest support. */
export function wtrClampWall(e, id, w) {
  const pt = asmPart(e, id);
  if (!wtrIsClamp(pt)) return false;
  if (!w) delete pt.prm.man;
  else {
    pt.r[1] = wtrU(wtrSub(w, pt.p));
    pt.prm.man = true;
  }
  return wtrClampSeat(e, pt);
}
/** After the pipes of the assembly changed: the holders follow their pipes and find their supports again; the holders of the deleted pipes go away. */
export function wtrSettle(e) {
  const gone = new Set();
  for (const pt of e.parts) if (wtrIsClamp(pt) && !wtrClampSeat(e, pt)) gone.add(pt.id);
  if (gone.size) e.parts = e.parts.filter(pt => !gone.has(pt.id));
}
/**
 * The offer of the holders by a step: the knowledge base has no source of the step of the holders of the water yet — nothing is offered, the diameters
 * of the pipes are named (the panel says that there is no step for them).
 */
export function wtrClampOffer(kit, e) {
  const none = [...new Set((e.parts || []).filter(p => p.k === 'run').map(p => p.prm.d))].sort((a, b) => a - b);
  return { parts: [], steps: [], none };
}
/** The fixing of a holder as an item of clamp-fix.js (the rod and its rows). */
const wtrItem = pt => ({
  kind: pt.prm.kind === 'slab' ? 'wall' : pt.prm.kind,
  dir: pt.r[1],
  t: pt.prm.t,
  rod: pt.prm.rod,
  direct: pt.prm.direct,
  thr: 'M8'
});
/** The 3D of a holder: the comb section or the PPR clip at the point of the pipe, the base to the support; a stand-off rod to a far wall. */
export function wtrClampBuild(sk, pt, mb, o = {}) {
  mb.tag(o.tag || '');
  holderDrawOne(mb, pt.prm.hk || (sk === 'ppr' ? 'ppr' : 'pex'), pt.prm.d, pt.p, pt.r[0], pt.r[1]);
  if (!pt.prm.direct) drawClampRod(mb, pt.p, wtrItem(pt), holderTop(pt.prm.hk, pt.prm.d));
  mb.tag('');
}
/** The key of the 3D of a holder (it is drawn again when its support changes). */
export const wtrClampReady = pt => [pt.prm.kind, pt.prm.t, pt.prm.s, holderModelsKey(pt.prm.hk || 'pex', pt.prm.d)];
/** The specification row of a holder: the rows of the holders of the auto route (pipe-holders.js holderRows). */
export function wtrClampSpec(sk, pt) {
  const d = pt.prm.d;
  return pt.prm.hk === 'ppr' || sk === 'ppr'
    ? [{ key: 'pprs' + d, name: `Опора-клипса для труб PPR Ø${d} (одинарная)`, u: 'шт', q: 1 }]
    : [{ key: 'pexh' + d, name: `Держатель-гребёнка для труб PE (PEX, металлопластик) Ø${d}, секций`, u: 'шт', q: 1 }];
}
/** The rows of the stand-off rods of the holders far from their walls (a holder screwed on needs no rod: its screw is a part of the holder). */
export const wtrRodRows = e => clampRodRows(e.parts.filter(pt => wtrIsClamp(pt) && !pt.prm.direct).map(wtrItem));

/**
 * The rows of the pipe ends docked with a fixture without a fitting (as the auto route counts such an end: «Водорозетка / угольник настенный под ½″ / ¾″»,
 * by the size of the port of the fixture) and of the insulation of the pieces of the pipe («Теплоизоляция <t> мм для Ø<d>», metres).
 */
export function wtrMoreRows(kit, e, mat) {
  const out = [];
  for (const x of e.ext || []) {
    const pt = asmPart(e, x.part);
    const q = pt ? kit.ports(pt).find(p => p.id === x.port) : null;
    if (!q || !['pex', 'pprp', 'pexc'].includes(q.conn)) continue;
    const w = entPortAt(x.to.ent, x.to.port);
    // the outlet has its elbow already (an outlet of the wall)
    if (w && (w.conn || (w.elb && w.elb.d === q.pd))) continue;
    const wd = (w && w.d) || q.pd;
    out.push({
      key: 'fconn' + q.med + wd + q.pd + mat,
      name: `Водорозетка / угольник настенный под ${wd <= 16 ? '½″' : '¾″'} (${mat.split(' ')[0]})`,
      u: 'шт',
      q: 1
    });
  }
  for (const pt of e.parts || []) {
    const th = +pt.prm.ins || 0;
    const L = wtrPipeLen(pt);
    if (!th || !L) continue;
    out.push({ key: 'pi' + pt.prm.d + '_' + th, name: `Теплоизоляция ${th} мм для Ø${pt.prm.d}`, u: 'м', q: L / 1000 });
  }
  return out;
}

/* ---- the checks ---- */
/**
 * The checks of the water over the assembly e: a bend under the least radius (5·D: BEND_K, «Изгиб труб PE-Xc»), a pipe end or a press port docked with a
 * port of a fixture or of the manifold (a thread is needed there), a holder without a support. Returns [{ sev, msg, part }].
 */
export function wtrChecks(kit, e, sk) {
  const out = [];
  const Y = asmSys(e.sys) || {};
  for (const pt of e.parts || []) {
    if (pt.k === 'bend') {
      const mn = Y.bendR ? Y.bendR(pt.prm.d) : 0;
      if (mn && pt.prm.R < mn - 0.5)
        out.push({
          sev: 'warn',
          msg: `Изгиб Ø${pt.prm.d}: радиус ${Math.round(pt.prm.R)} мм меньше 5·D = ${mn} мм — нужен уголок или больший радиус (правило «Изгиб труб PE-Xc»)`,
          part: pt.id
        });
    }
    if (pt.k === 'flex') {
      const mn = Y.bendR ? Y.bendR(pt.prm.d) : 0,
        r = wtrFlexRmin(pt);
      if (mn && r < mn - 0.5)
        out.push({
          sev: 'warn',
          msg: `Труба Ø${pt.prm.d}: изгиб радиусом ≈${Math.round(r)} мм меньше 5·D = ${mn} мм (правило «Изгиб труб PE-Xc»)`,
          part: pt.id
        });
    }
    if (wtrIsClamp(pt) && (pt.prm.kind === 'far' || pt.prm.kind === 'none'))
      out.push({
        sev: 'warn',
        msg: `${kit.name(e, pt)}: ${pt.prm.kind === 'far' ? 'стена или плита далеко' : 'опоры нет'} — укажите точку крепления`,
        part: pt.id
      });
  }
  for (const x of e.ext || []) {
    const pt = asmPart(e, x.part);
    const q = pt ? kit.ports(pt).find(p => p.id === x.port) : null;
    const w = q && entPortAt(x.to.ent, x.to.port);
    // a pipe in the elbow of an outlet of the wall is joined
    if (w && w.elb && w.elb.d === q.pd && asmJointOf({ ...w.elb, pd: w.elb.d, med: q.med }, q).st === 'ok') continue;
    if (q && ['pex', 'pprp', 'pexc', 'press', 'weld'].includes(q.conn) && !(w && w.conn))
      out.push({
        sev: 'warn',
        msg: `${kit.name(e, pt)}: к выпуску «${x.to.port}» труба подключается через фитинг с резьбой — поставьте уголок настенный или соединение с резьбой (пока в спецификации — «Водорозетка / угольник настенный»)`,
        part: pt.id
      });
  }
  return out;
}
/**
 * The kind and the direction of a water port of another element the assembly docks with: a thread of a fixture or of the manifold ('fixw'); the direction
 * looks from the port to where the pipe comes from (into the wall behind a fixture: dirW; down from an outlet of the manifold).
 */
export function wtrXPort(w) {
  const dir = w.dirW || (w.inst && w.dir && Math.hypot(...w.dir) > 1e-6 ? w.dir : null);
  return { conn: 'fixw', dir: dir || [0, 0, -1], sink: false };
}

/* ---- the auto route as assemblies ---- */
/** The water pipes of the auto route of the level (every medium: the variant «water» is one for them). */
export const wtrAutoPipes = () => S.ents.filter(e => e.type === 'pipe' && e.gen === 'water');
/**
 * The pipe e of the auto route as the pieces of an assembly: { jobs (the fittings of the sites it takes part in, pipe-fit.js), paths (the 3D polylines of
 * the pipe between the fittings in the level, the ends on the axes of the ports of the fittings: fitCutPath, fitAlignPaths — as the 3D of the pipe) }.
 */
function wtrAutoPlan(e) {
  const s = fitSites().get(e.id);
  const jobs = s ? s.jobs.filter(j => j.m && j.xf && !j.m.virtual) : [];
  const pts = pipeAxis3(e);
  let t0 = 0,
    t1 = 0;
  const cuts = [];
  for (const j of jobs) {
    for (const t of j.trims) if (t.id === e.id) t.i === 0 ? (t0 = Math.max(t0, t.t)) : (t1 = Math.max(t1, t.t));
    for (const c of j.cuts) if (c.id === e.id) cuts.push(c);
  }
  return { jobs, paths: pts.length > 1 ? fitAlignPaths(fitCutPath(pts, t0, t1, cuts), jobs) : [] };
}
/**
 * A polyline of a pipe (the axes of the assembly) as parts: the straight stretches not shorter than 4·D (and 60 mm) that are not chords of an arc are pieces 'run' (the length of a piece
 * can be changed, a tee can stand in it); what lies between them — the arcs of the bend plan, the humps over the other pipes, the blends at the fittings —
 * is one piece of the flexible PE-Xc pipe laid as it goes (a part 'flex': its points). The parts are added to the assembly a and linked one after another;
 * ins — the thickness of the insulation of the pipe, mm (0 — none). Returns the new parts.
 */
function wtrPathParts(a, kit, pts0, d, sys, ins) {
  // the points closer than 1.5 mm are one point (the joints of the pieces of the swept path step back by a fraction of a mm); the ends stay
  const pts = [];
  for (const p of pts0) if (!pts.length || Math.hypot(...wtrSub(p, pts[pts.length - 1])) > 1.5) pts.push(p);
  if (pts.length > 1) pts[pts.length - 1] = pts0[pts0.length - 1];
  else if (pts0.length > 1) pts.push(pts0[pts0.length - 1]);
  if (pts.length < 2) return [];
  // the straight stretches: the segments that go on within 1° are one stretch [i0, i1] (indices of the points)
  const cos1 = Math.cos(Math.PI / 180);
  const st = [];
  let i0 = 0;
  for (let k = 1; k < pts.length; k++) {
    const last = k === pts.length - 1;
    const goes =
      !last &&
      wtrDot(wtrU(wtrSub(pts[k], pts[k - 1])), wtrU(wtrSub(pts[k + 1], pts[k]))) > cos1 &&
      wtrDot(wtrU(wtrSub(pts[k], pts[i0])), wtrU(wtrSub(pts[k + 1], pts[k]))) > cos1;
    if (!goes) {
      st.push([i0, k]);
      i0 = k;
    }
  }
  const Lmin = Math.max(60, 4 * d);
  const sl = ([x, y]) => Math.hypot(...wtrSub(pts[y], pts[x]));
  const sd = ([x, y]) => wtrU(wtrSub(pts[y], pts[x]));
  // a chord of a sampled arc: a neighbour stretch of the same length that turns from it by a small angle (an arc of a large radius has long chords)
  const chord = k =>
    [k - 1, k + 1].some(j => {
      if (j < 0 || j >= st.length) return false;
      const t = (Math.acos(Math.max(-1, Math.min(1, wtrDot(sd(st[k]), sd(st[j]))))) * 180) / Math.PI;
      return Math.abs(sl(st[j]) - sl(st[k])) <= sl(st[k]) * 0.2 + 1 && t > 0.3 && t < 15;
    });
  const long = k => sl(st[k]) >= Lmin && !chord(k);
  const out = [];
  const put = pt => {
    const prev = out[out.length - 1];
    a.parts.push(pt);
    if (prev) a.links.push({ a: { part: prev.id, port: 'b' }, b: { part: pt.id, port: 'a' } });
    out.push(pt);
  };
  const extra = ins ? { ins } : {};
  const run = (A, B) => {
    const v = wtrSub(B, A);
    const pt = kit.make('run', { sys, prm: { d, len: Math.round(Math.hypot(...v) * 1000) / 1000, sys, ...extra } });
    pt.p = A.slice();
    pt.r = wtrFrame(wtrU(v));
    put(pt);
  };
  const flex = ps => {
    if (ps.length < 2 || Math.hypot(...wtrSub(ps[ps.length - 1], ps[0])) < 0.5) return;
    const pt = kit.make('flex', { sys, prm: { d, sys, pts: ps.map(q => wtrSub(q, ps[0])), ...extra } });
    pt.p = ps[0].slice();
    pt.r = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
    put(pt);
  };
  let buf = null;
  for (let k = 0; k < st.length; k++) {
    const [x, y] = st[k];
    if (long(k)) {
      if (buf) {
        // the free piece goes on to the start of this stretch; two long stretches that meet at a corner get a short free piece round it
        buf.push(pts[x]);
        flex(buf);
        buf = null;
      } else if (out.length && out[out.length - 1].k === 'run') {
        const prev = out[out.length - 1];
        const cut = Math.min(10, prev.prm.len / 3, Math.hypot(...wtrSub(pts[y], pts[x])) / 3);
        prev.prm.len -= cut;
        const A = wtrAt(prev.p, prev.r[2], prev.prm.len),
          u = wtrU(wtrSub(pts[y], pts[x])),
          B = wtrAt(pts[x], u, cut);
        flex([A, pts[x], B]);
        run(B, pts[y]);
        continue;
      }
      run(pts[x], pts[y]);
    } else {
      if (!buf) buf = [pts[x]];
      buf.push(pts[y]);
    }
  }
  if (buf) flex(buf);
  return out;
}
/** Links every two free ports of the assembly a that meet (≤ 3 mm, looking at each other) and whose joint the rules allow. Returns the number of the new links. */
function wtrLinkAll(kit, a) {
  const free = [];
  for (const pt of a.parts)
    for (const q of kit.ports(pt)) if (!q.closed && !asmLinkOf(a, { part: pt.id, port: q.id })) free.push({ pt, q });
  const used = new Set();
  let n = 0;
  for (let i = 0; i < free.length; i++)
    for (let j = i + 1; j < free.length; j++) {
      const A = free[i],
        B = free[j];
      if (used.has(i) || used.has(j) || A.pt === B.pt) continue;
      if (Math.hypot(...wtrSub(A.q.p, B.q.p)) > 3 || wtrDot(A.q.d, B.q.d) > -0.9) continue;
      if (asmJointOf(A.q, B.q).st === 'bad') continue;
      a.links.push({ a: { part: A.pt.id, port: A.q.id }, b: { part: B.pt.id, port: B.q.id } });
      used.add(i);
      used.add(j);
      n++;
    }
  return n;
}
/**
 * Fills the assembly a with the auto route of its medium and makes the assemblies of the other media of the route (the hot water, the recirculation):
 * every TECE fitting of the sites becomes a part at its place, every pipe between the fittings — pieces and bends, the ports that meet are linked, the ends
 * at the ports of the fixtures and of the manifold are docked, the holders of the route become holders of the assembly.
 * Returns { parts, links, docks, clamps, open, more (the new assemblies of the other media, not yet in the document) }.
 */
export function wtrFromAuto(a, pipes) {
  const Y0 = asmSys(a.sys);
  const sysOf = med => (Y0.serKey || 'teceflex') + (med === 'hvs' ? '' : '-' + med);
  const by = new Map();
  for (const e of pipes) {
    const med = PSYS[e.sys] && PSYS[e.sys].kind === 'water' ? e.sys : 'hvs';
    if (!by.has(med)) by.set(med, []);
    by.get(med).push(e);
  }
  const st = { parts: 0, links: 0, docks: 0, clamps: 0, open: 0, more: [] };
  const done = new Set();
  for (const [med, list] of by) {
    const id = sysOf(med);
    const Y = asmSys(id);
    if (!Y) continue;
    const A = Y.med === Y0.med ? a : asmNew(id, { name: `${Y.n.split(' ')[0]} · из автотрассы`, p: a.p, z: a.z || 0 });
    if (A !== a) st.more.push(A);
    const kit = Y.kit,
      W = asmW(A);
    for (const e of list) {
      const pl = wtrAutoPlan(e);
      for (const j of pl.jobs) {
        if (done.has(j)) continue;
        done.add(j);
        const o = j.xf(0, 0, 0);
        const ax = v => wtrU(wtrInvVec(W, wtrSub(j.xf(...v), o)));
        const pt = kit.make('lib', { sys: med, prm: { rec: j.m.id, sys: med } });
        pt.p = W.inv(o);
        pt.r = [ax([1, 0, 0]), ax([0, 1, 0]), ax([0, 0, 1])];
        A.parts.push(pt);
      }
      for (const path of pl.paths)
        wtrPathParts(
          A,
          kit,
          path.map(p => W.inv(p)),
          e.d,
          med,
          insTh(e)
        );
    }
    wtrLinkAll(kit, A);
    for (const pt of A.parts)
      for (const q of kit.ports(pt))
        if (!q.closed && !asmLinkOf(A, { part: pt.id, port: q.id })) asmDockNear(A, { part: pt.id, port: q.id }, 30);
    // the holders of the route: on the nearest piece of the pipe
    for (const e of list)
      for (const h of pipeHolders(e)) {
        const p = W.inv(h.p);
        let best = null,
          bd = 30;
        for (const pt of A.parts) {
          if (pt.k !== 'run') continue;
          const s = wtrDot(wtrSub(p, pt.p), pt.r[2]);
          if (s < 0 || s > pt.prm.len) continue;
          const g = Math.hypot(...wtrSub(p, wtrAt(pt.p, pt.r[2], s)));
          if (g < bd) {
            bd = g;
            best = { pt, s };
          }
        }
        if (!best) continue;
        const r = wtrClampAt(Y.serKey, kit, A, best.pt.id, best.s, { dir: wtrInvVec(W, h.W) });
        if (r.part) {
          A.parts.push(r.part);
          st.clamps++;
        }
      }
    st.parts += A.parts.length;
    st.links += A.links.length;
    st.docks += (A.ext || []).length;
    const dk = new Set((A.ext || []).map(x => x.part + ':' + x.port));
    for (const pt of A.parts)
      for (const q of kit.ports(pt))
        if (!q.closed && !asmLinkOf(A, { part: pt.id, port: q.id }) && !dk.has(pt.id + ':' + q.id)) st.open++;
  }
  return st;
}
