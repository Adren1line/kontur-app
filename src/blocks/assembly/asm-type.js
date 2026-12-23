/**
 * blocks/assembly/asm-type
 *
 * The element type «asm» — an assembly: parts and the links between their ports inside one element of the level (the format of a collector node of version 2):
 *   { type: 'asm', sys (the id of the system, asmSystem), name, p: {x, y}, z (the height of the origin over the floor), rot,
 *     parts: [{ id, k, p: [x, y, z], r: [[…],[…],[…]], prm }], links: [{ a: { part, port }, b: { part, port } }],
 *     ext: [{ part, port, to: { ent, port } }], v: 1 }
 * The parts stand in the axes of the assembly (x, y — the plan turned by rot about p, z — up from z), so a move of the assembly is one field. In the
 * architectural mode the assembly is one object: it is picked by any of its parts, moved, copied, turned, mirrored and deleted as a whole by the common code
 * (the hooks map / mirror). The plan, the 3D, the bodies for the intersection checks and the specification rows are asked from the system of the assembly.
 * ext — the dockings with the ports of other elements (fixtures, risers, other assemblies) by the id of the element and the name of the port (entPorts of the
 * routing block), not by coordinates: a docking whose port has gone away is reported by the checks.
 */
import { bus } from '../../core/bus.js';
import { S, ensureLayer, uiHooks, view, visible } from '../../core/document.js';
import { TAU, ctx } from '../../core/env.js';
import { P, dist, segPt } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB, meshState } from '../../core/mesh.js';
import { TN, XT } from '../../core/xt.js';
import { checkRule } from '../checks/index.js';
import { entPortAt, entPorts, portHooks } from '../routing/index.js';
import { esc, xGroups } from '../uikit/index.js';
import { captionBoxRot, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { asmFreePorts, asmKey, asmLinkEnds, asmLinked, asmPart } from './asm-core.js';
import { asmLibAxes, asmLibBuild, asmLibLabel, asmLibReady } from './asm-lib.js';
import { asmJointOf, asmPort, asmSys } from './asm-ports.js';

TN.asm = 'Сборка';

/** The system record of an assembly (asmSys), or null when the system is not registered (a project of a newer version). */
const asmSysOf = e => asmSys(e.sys);
/**
 * The view of an assembly — what the system of the assembly gives for the kind of assembly it is (`e.view`, the record `views[e.view]` of asmSystem):
 * { n (the name of the kind), draw(e, color, o, ghost) (drawn over the parts on the plan), panel(e) (the HTML of its own properties, over the common
 * ones), onSet(e, path, v, old), action(e, a), checks(e) → [{ sev, msg }], keys(e) }; null for a plain assembly. The sewer riser of plumbing is one
 * (asm-riser.js, view 'riser').
 */
export const asmViewOf = e => {
  const Y = e && e.view ? asmSys(e.sys) : null;
  return (Y && Y.views && Y.views[e.view]) || null;
};
/** The kit of the system of an assembly (a kit without parts when the system is unknown). */
const asmKitOf = e => (asmSysOf(e) || { kit: { ports: () => [], make: () => null } }).kit;
/**
 * A new assembly of the system sysId (not yet in the document): o: { name, p, z, rot, layer }.
 * @returns {object} the element record
 */
export function asmNew(sysId, o = {}) {
  const Y = asmSys(sysId) || {};
  return {
    type: 'asm',
    sys: sysId,
    name: o.name || Y.n || 'Сборка',
    layer: o.layer || Y.layer || 'Сборки',
    p: o.p ? P(o.p.x, o.p.y) : P(0, 0),
    z: o.z || 0,
    rot: o.rot || 0,
    parts: [],
    links: [],
    ext: [],
    v: 1
  };
}
/** Puts a new assembly of the system into the document (one undo step) and returns it; o as in asmNew, o.fill(e) fills its parts before it is added. */
export function asmAdd(sysId, o = {}) {
  const e = asmNew(sysId, o);
  ensureLayer(e.layer);
  if (o.fill) o.fill(e);
  return addEnt(e);
}
/** One undo step over an assembly: pushUndo(), the change fn(e) of its parts and links, changed(). fn returns the messages (or nothing); they are returned. */
export function asmDo(e, fn) {
  pushUndo();
  const r = fn(e);
  changed();
  return r === undefined ? [] : r;
}
/** The raw meshes of the parts by the key of their content (asmPartMeshes): the last ASM_MESH_MAX kinds, the oldest goes first. */
const ASM_MESH = new Map();
const ASM_MESH_MAX = 400;
/** The determinant of the axes r of a part (negative — a mirrored part). */
const asmDet3 = r =>
  r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
  r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
  r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
/**
 * The raw meshes of the part pt of the assembly of the system Y and the key of their content: a local part (Y.local, or every part without
 * Y.build) is built in its own axes — at the origin, the axes r replaced by the unit ones (the third one turned over for a mirrored part, so the
 * model keeps its winding), any other part in the axes of the assembly. Built once per key; the 3D of the next change of the assembly takes the
 * meshes and their geometries (meshGroup opts.key) of the parts that did not change.
 * @param {object} Y the system
 * @param {object} pt the part
 * @param {boolean} loc built in its own axes
 * @returns {{key:string, meshes:object[]}}
 */
function asmPartMeshes(Y, pt, loc) {
  const flip = loc && asmDet3(pt.r) < 0;
  const q = loc
    ? {
        ...pt,
        id: '',
        p: [0, 0, 0],
        r: [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, flip ? -1 : 1]
        ]
      }
    : { ...pt, id: '' };
  const key = JSON.stringify([Y.id, q, Y.ready ? Y.ready(pt) : asmLibReady(pt), meshState.TQK, Y.col || null]);
  let meshes = ASM_MESH.get(key);
  if (meshes) {
    ASM_MESH.delete(key);
    ASM_MESH.set(key, meshes);
    return { key, meshes };
  }
  const mb = MB();
  const o = { ...(Y.col || {}), tag: '' };
  if (Y.build) Y.build(q, mb, o);
  else asmLibBuild(Y.kit, q, mb, o);
  meshes = mb.meshes();
  ASM_MESH.set(key, meshes);
  if (ASM_MESH.size > ASM_MESH_MAX) ASM_MESH.delete(ASM_MESH.keys().next().value);
  return { key, meshes };
}
/**
 * The 3D of an assembly (XT.asm.build3): a group of the groups of its parts. Each part is the shared geometry of its kind (asmPartMeshes) placed
 * by its axes and by the axes of the assembly, so a change of one part (a length, a turn, an insert) builds only that part: the rest take the
 * geometries already in the scene.
 * @param {object} e the assembly
 * @returns {object|null} THREE group
 */
function asmBuild3(e) {
  const Y = asmSysOf(e);
  if (!Y) return null;
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    W = asmW(e);
  const g = meshGroup([]);
  for (const pt of e.parts || []) {
    const loc = Y.build ? !!(Y.local && Y.local(pt)) : true;
    const { key, meshes } = asmPartMeshes(Y, pt, loc);
    // the placement: the axes of the assembly (turned by rot about z, shifted to p, z) times the axes of the part (column-major 4×4)
    let m;
    if (loc) {
      const f = asmDet3(pt.r) < 0 ? -1 : 1;
      const col = (v, k) => [c * v[0] * k - s * v[1] * k, s * v[0] * k + c * v[1] * k, v[2] * k, 0];
      m = [...col(pt.r[0], 1), ...col(pt.r[1], 1), ...col(pt.r[2], f), ...W.pt(pt.p), 1];
    } else m = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, e.p.x, e.p.y, e.z || 0, 1];
    const pg = meshGroup(meshes, { edges: true, key: (x, i) => key + '#' + i, matrix: m });
    const tag = `${Y.kit.name ? Y.kit.name(e, pt) : pt.k}@${pt.id}`;
    if (pg.traverse) pg.traverse(x => x !== pg && (x.userData.part = tag));
    else for (const x of pg.raw || []) x.tag = tag;
    if (pg.isRaw) for (const x of pg.raw) g.raw.push(x);
    else g.add(pg);
  }
  return g;
}
/** The map of the axes of an assembly to the level: { pt (point [x, y, z] → [X, Y, Z]), vec (direction), inv (a level point → the axes of the assembly) }. */
export function asmW(e) {
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    z0 = e.z || 0;
  return {
    pt: q => [e.p.x + c * q[0] - s * q[1], e.p.y + s * q[0] + c * q[1], z0 + q[2]],
    vec: v => [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]],
    inv: w => {
      const x = w[0] - e.p.x,
        y = w[1] - e.p.y;
      return [c * x + s * y, -s * x + c * y, w[2] - z0];
    }
  };
}
/** The axes of the parts of an assembly in the level: [{ part, a, b, d, sock }] (see asmLibAxes; a system may give its own by `axes`). */
function asmAxes(e) {
  const Y = asmSysOf(e);
  if (!Y) return [];
  const W = asmW(e),
    out = [];
  for (const pt of e.parts || [])
    for (const s of Y.axes ? Y.axes(pt) : asmLibAxes(Y.kit, pt))
      out.push({ part: pt.id, a: W.pt(s.a), b: W.pt(s.b), d: s.d, sock: !!s.sock });
  return out;
}
/** The ports of an assembly in the level: [{ part, id, p: [x, y, z], d, tip, free, port (the common record, asmPort) }]. */
export function asmPortsW(e) {
  const kit = asmKitOf(e),
    W = asmW(e),
    lk = asmLinked(e),
    out = [];
  const docked = new Set((e.ext || []).map(x => asmKey(x.part, x.port)));
  for (const pt of e.parts || [])
    for (const q of kit.ports(pt))
      out.push({
        part: pt.id,
        id: q.id,
        p: W.pt(q.p),
        d: W.vec(q.d),
        tip: W.pt(q.tip || q.p),
        free: !q.closed && !lk.has(asmKey(pt.id, q.id)) && !docked.has(asmKey(pt.id, q.id)),
        port: asmPort(q)
      });
  return out;
}
/** The free ports of an assembly as connection points of the pipe command and of other assemblies (the format of portHooks: { k, n, s, d, p, z, dir, inst, port, id }). */
function asmExtPorts(e) {
  return asmPortsW(e)
    .filter(q => q.free)
    .map(q => ({
      k: q.port.med,
      n: q.port.n || `${e.name}: ${q.id}`,
      s: q.port.med,
      d: q.port.pd || (typeof q.port.size === 'number' ? q.port.size : 0),
      p: P(q.tip[0], q.tip[1]),
      z: q.tip[2],
      dir: q.d,
      inst: e,
      port: true,
      // the bottom of a socket (where the end that goes into it stops): a docking is measured along the seat of either port
      seat: q.p.slice(),
      id: asmKey(q.part, q.id),
      conn: q.port.conn
    }));
}
portHooks.ext.push(() => S.ents.filter(e => e.type === 'asm' && visible(e)).flatMap(asmExtPorts));
portHooks.ent.push(e => (e.type === 'asm' ? asmExtPorts(e) : null));

/* ---- docking ---- */
/**
 * How far the port w of another element ({ p: {x, y}, z }) is from the port q of an assembly, mm: the distance to the segment from the seat of the port to
 * its mouth (the end of an outlet stands somewhere inside a socket; for a plain end the segment is its tip).
 */
function asmDockGap(q, w) {
  const c = [w.p.x, w.p.y, w.z || 0];
  const g = asmPtGap(q.p, q.tip, c);
  // the port of another assembly has a seat of its own (a socket of the riser assembly): the end of this one may stand anywhere in it
  return w.seat ? Math.min(g, asmPtGap(w.seat, c, q.tip), asmPtGap(w.seat, c, q.p)) : g;
}
/** The distance from the point c to the segment [a, b], mm. */
function asmPtGap(a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t =
    l2 < 1e-9
      ? 0
      : Math.max(0, Math.min(1, ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / l2));
  return Math.hypot(c[0] - a[0] - ab[0] * t, c[1] - a[1] - ab[1] * t, c[2] - a[2] - ab[2] * t);
}
/** The docking record of the port ref { part, port } of an assembly, or undefined. */
const asmDockOf = (e, ref) => (e.ext || []).find(x => x.part === ref.part && x.port === ref.port);
/**
 * Docks the free port ref { part, port } of an assembly with the port portName of the element entId (a fixture, a riser, another assembly): the docking is
 * kept by the id and the name, not by the place. Returns { ok, msgs } (the geometry is not changed: the caller brings the port to its place).
 */
export function asmDock(e, ref, entId, portName) {
  const q = asmPortsW(e).find(x => x.part === ref.part && x.id === ref.port);
  if (!q) return { ok: false, msgs: ['Порт не найден'] };
  if (!q.free) return { ok: false, msgs: ['Порт занят: сначала разъедините его'] };
  if (!entPortAt(entId, portName)) return { ok: false, msgs: ['У элемента нет такого порта'] };
  (e.ext || (e.ext = [])).push({ part: ref.part, port: ref.port, to: { ent: entId, port: portName } });
  return { ok: true, msgs: [] };
}
/** Removes the docking of the port ref; returns true when there was one. */
export function asmUndock(e, ref) {
  const n = (e.ext || []).length;
  e.ext = (e.ext || []).filter(x => !(x.part === ref.part && x.port === ref.port));
  return e.ext.length < n;
}
/**
 * Docks the free port ref with the nearest port of another element within tol mm of it (asmDockGap; the ports of fixtures, risers, radiators, other assemblies:
 * entPorts of the routing block). Returns { ok, to: { ent, port }, gap, msgs }.
 */
export function asmDockNear(e, ref, tol = 30) {
  const q = asmPortsW(e).find(x => x.part === ref.part && x.id === ref.port);
  if (!q) return { ok: false, msgs: ['Порт не найден'] };
  let best = null,
    bd = tol;
  for (const o of S.ents) {
    if (o === e || !visible(o)) continue;
    for (const w of entPorts(o)) {
      const g = asmDockGap(q, w);
      if (g <= bd) {
        bd = g;
        best = { ent: o.id, port: w.id };
      }
    }
  }
  if (!best) return { ok: false, msgs: [`Рядом (до ${tol} мм) нет порта`] };
  const r = asmDock(e, ref, best.ent, best.port);
  return { ...r, to: best, gap: bd };
}
/** The state of the dockings of an assembly: [{ x (the record), port (the port of the other element or null), gap (mm between the two ports) }]. */
export function asmDocks(e) {
  const ps = asmPortsW(e);
  return (e.ext || []).map(x => {
    const mine = ps.find(q => q.part === x.part && q.id === x.port);
    // a docking through the slab (to.lv — the level of the other assembly) is resolved by the owner of the links of the levels (blocks/mep)
    const port = x.to.lv != null ? asmLevelPeer(e, x) : entPortAt(x.to.ent, x.to.port);
    const gap = mine && port ? asmDockGap(mine, port) : Infinity;
    return { x, mine, port, gap, ...(x.to.lv != null ? { level: true } : {}) };
  });
}
/**
 * The port of the assembly of another level the record x of e is docked with through the slab, in the coordinates of the level of e:
 * { p: {x, y}, z } or null (the assembly or its port is gone). The levels belong to the building block: the answer comes by the hook
 * uiHooks.asmLevelPort(e, x.to, tip) (blocks/mep/mepm-levels.js; tip — the end of the own port: the point of the other port nearest to it is
 * given, a plain end stands somewhere in the seat of a socket); without the hook the record is taken as it is written.
 */
function asmLevelPeer(e, x) {
  const mine = asmPortsW(e).find(q => q.part === x.part && q.id === x.port);
  if (!uiHooks.asmLevelPort) return mine ? { p: P(mine.tip[0], mine.tip[1]), z: mine.tip[2] } : null;
  return uiHooks.asmLevelPort(e, x.to, mine ? mine.tip : null);
}
/** The gap of the hole in a slab round a pipe of an assembly, mm on a side (as the riser of plumbing makes it: risers.js). */
const ASM_HOLE_GAP = 20;
/**
 * The holes the assembly e makes itself in the slabs: every vertical piece of a pipe that leaves the room of its level `lv` — goes under the top of
 * the slab of the floor or over the room height — gives a round contour Ø(pipe + 2 gaps) at its axis; { polys, z0, z1 } with the height range of
 * those pieces from the floor of the level (the slab the range crosses takes the holes: building/slabs/slab-pass.js), or null. A system may set
 * the gap by `holeGap`.
 */
function asmSlabHole(e, lv) {
  const Y = asmSysOf(e);
  if (!Y || !lv) return null;
  const g = Y.holeGap >= 0 ? +Y.holeGap : ASM_HOLE_GAP;
  const lo = (lv.top ?? -80) - 1,
    hi = (lv.h || 3000) - (lv.slab || 200);
  const polys = [],
    seen = [];
  let z0 = Infinity,
    z1 = -Infinity;
  for (const x of asmAxes(e)) {
    const dz = x.b[2] - x.a[2];
    const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], dz);
    if (l < 1 || Math.abs(dz) / l < 0.999) continue;
    const a = Math.min(x.a[2], x.b[2]),
      b = Math.max(x.a[2], x.b[2]);
    if (a >= lo && b <= hi) continue;
    z0 = Math.min(z0, a);
    z1 = Math.max(z1, b);
    // the pieces of one riser stand on one axis: one contour for them, by the pipe itself (the axis of a socket is wider than its pipe)
    if (x.sock) continue;
    const have = seen.find(q => Math.hypot(q.x - x.a[0], q.y - x.a[1]) < 1);
    if (have) have.d = Math.max(have.d, x.d);
    else seen.push({ x: x.a[0], y: x.a[1], d: x.d });
  }
  for (const q of seen) {
    const r = Math.ceil((q.d + 2 * g) / 10) * 5;
    polys.push(
      Array.from({ length: 32 }, (_, i) => P(q.x + Math.cos((i / 32) * TAU) * r, q.y + Math.sin((i / 32) * TAU) * r))
    );
  }
  return polys.length ? { polys, z0, z1 } : null;
}

/* ---- bodies and checks ---- */
/**
 * The bodies of an assembly for the intersection checks, in the level: capsules { a, b, r, part } — the axis of every pipe and of every arm of a fitting with
 * the radius of the pipe (a system may give the bodies of a part itself by `bodies(pt)`, in the axes of the assembly).
 */
export function asmBodies(e) {
  const Y = asmSysOf(e);
  if (!Y) return [];
  const W = asmW(e),
    out = [];
  for (const pt of e.parts || []) {
    const bs = Y.bodies ? Y.bodies(pt) : asmLibAxes(Y.kit, pt).map(s => ({ a: s.a, b: s.b, r: s.d / 2 }));
    for (const b of bs)
      if (b.mn) {
        // a box of a part: its corners in the level
        const cs = [0, 1, 2, 3, 4, 5, 6, 7].map(i =>
          W.pt([i & 1 ? b.mx[0] : b.mn[0], i & 2 ? b.mx[1] : b.mn[1], i & 4 ? b.mx[2] : b.mn[2]])
        );
        out.push({
          mn: [0, 1, 2].map(k => Math.min(...cs.map(c => c[k]))),
          mx: [0, 1, 2].map(k => Math.max(...cs.map(c => c[k]))),
          part: pt.id
        });
      } else out.push({ a: W.pt(b.a), b: W.pt(b.b), r: b.r, part: pt.id });
  }
  return out;
}
/** The smallest distance between two segments [a1, b1] and [a2, b2] in 3D. */
function asmSegGap(a1, b1, a2, b2) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d1 = sub(b1, a1),
    d2 = sub(b2, a2),
    r = sub(a1, a2);
  const A = dot(d1, d1),
    E = dot(d2, d2),
    F = dot(d2, r);
  let s = 0,
    t = 0;
  const cl = v => Math.max(0, Math.min(1, v));
  if (A <= 1e-9 && E <= 1e-9) return Math.hypot(...r);
  if (A <= 1e-9) t = cl(F / E);
  else {
    const C = dot(d1, r);
    if (E <= 1e-9) s = cl(-C / A);
    else {
      const B = dot(d1, d2),
        den = A * E - B * B;
      s = den > 1e-9 ? cl((B * F - C * E) / den) : 0;
      t = (B * s + F) / E;
      if (t < 0) {
        t = 0;
        s = cl(-C / A);
      } else if (t > 1) {
        t = 1;
        s = cl((B - C) / A);
      }
    }
  }
  const p = [0, 1, 2].map(i => a1[i] + d1[i] * s - (a2[i] + d2[i] * t));
  return Math.hypot(...p);
}
/** How deep two bodies (capsules { a, b, r } or boxes { mn, mx }) go into each other, mm (≤ 0 — they do not meet). A box is taken by its diagonal capsule. */
function asmBodyHit(A, B) {
  const cap = b =>
    b.mn
      ? {
          a: [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, b.mn[2]],
          b: [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, b.mx[2]],
          r: Math.min(b.mx[0] - b.mn[0], b.mx[1] - b.mn[1]) / 2
        }
      : b;
  if (A.mn && B.mn) return Math.min(...[0, 1, 2].map(k => Math.min(A.mx[k], B.mx[k]) - Math.max(A.mn[k], B.mn[k])));
  const a = cap(A),
    b = cap(B);
  return a.r + b.r - asmSegGap(a.a, a.b, b.a, b.b);
}
/**
 * The intersections of the parts of an assembly between themselves: two parts whose bodies go into each other by more than 3 mm. The parts joined by a link
 * directly or through one part between them do not count (a plain end stands in a socket). Returns [{ a, b, msg }] with the ids of the parts.
 */
export function asmClash(e) {
  const kit = asmKitOf(e);
  const nb = new Map();
  for (const l of e.links || []) {
    if (!nb.has(l.a.part)) nb.set(l.a.part, new Set());
    if (!nb.has(l.b.part)) nb.set(l.b.part, new Set());
    nb.get(l.a.part).add(l.b.part);
    nb.get(l.b.part).add(l.a.part);
  }
  const near = (a, b) => {
    const s = nb.get(a);
    if (!s) return false;
    if (s.has(b)) return true;
    for (const m of s) if (nb.get(m).has(b)) return true;
    return false;
  };
  const bs = asmBodies(e),
    seen = new Set(),
    out = [];
  const nm = id => (kit.name ? kit.name(e, asmPart(e, id)) : id);
  for (let i = 0; i < bs.length; i++)
    for (let j = i + 1; j < bs.length; j++) {
      const A = bs[i],
        B = bs[j];
      if (A.part === B.part || near(A.part, B.part)) continue;
      const k = A.part < B.part ? A.part + '|' + B.part : B.part + '|' + A.part;
      if (seen.has(k)) continue;
      const dp = asmBodyHit(A, B);
      if (dp > 3) {
        seen.add(k);
        out.push({ a: A.part, b: B.part, msg: `Пересечение: ${nm(A.part)} и ${nm(B.part)} (≈${Math.round(dp)} мм)` });
      }
    }
  return out;
}
/**
 * The intersections of an assembly with the other elements that give their bodies (the hook `bodies` of the type): [{ e (the other element), part, msg }].
 * The elements docked with the assembly are skipped (their ports meet by design).
 */
function asmClashOthers(e) {
  const mine = asmBodies(e),
    out = [];
  const docked = new Set((e.ext || []).map(x => x.to.ent));
  for (const o of S.ents) {
    if (o === e || !visible(o) || docked.has(o.id)) continue;
    const X = XT[o.type];
    if (!X || !X.bodies) continue;
    const theirs = X.bodies(o);
    let worst = 0,
      part = null;
    for (const A of mine)
      for (const B of theirs) {
        const dp = asmBodyHit(A, B);
        if (dp > worst) {
          worst = dp;
          part = A.part;
        }
      }
    if (worst > 3)
      out.push({
        e: o,
        part,
        msg: `Пересечение с «${(X.name ? X.name(o) : TN[o.type]) || o.type}» (≈${Math.round(worst)} мм)`
      });
  }
  return out;
}
/**
 * The checks of an assembly: an open port (not joined, not docked, not plugged), a joint the rules forbid or allow only through a transition part, a link whose
 * ports do not meet, a docking that is torn (the element or its port is gone, the port has moved away), the intersections of the parts between themselves
 * and with the other elements that give bodies. Returns [{ sev: 'bad' | 'warn' | 'info', msg, part }].
 */
export function asmChecks(e) {
  const Y = asmSysOf(e),
    out = [];
  if (!Y) return [{ sev: 'warn', msg: `Система сборки «${e.sys}» неизвестна этой версии программы`, part: null }];
  const kit = Y.kit,
    nm = pt => (kit.name ? kit.name(e, pt) : String(pt.k));
  const docked = new Set((e.ext || []).map(x => asmKey(x.part, x.port)));
  for (const { pt, q } of asmFreePorts(kit, e)) {
    if (docked.has(asmKey(pt.id, q.id))) continue;
    out.push({
      sev: 'warn',
      msg: `${nm(pt)}: порт «${q.id}» открыт — подключите его или поставьте заглушку`,
      part: pt.id
    });
  }
  for (const { pa, pb, qa, qb } of asmLinkEnds(kit, e)) {
    const j = asmJointOf(qa, qb);
    if (j.st === 'bad')
      out.push({ sev: 'bad', msg: `${nm(pa)} — ${nm(pb)}: ${j.why || 'детали не соединяются'}`, part: pa.id });
    else if (j.st === 'via')
      out.push({
        sev: 'warn',
        msg: `${nm(pa)} — ${nm(pb)}: нужен переход ${j.via ? [j.via.art, j.via.name].filter(Boolean).join(' ') : ''}`.trim(),
        part: pa.id
      });
    if (Math.hypot(qa.p[0] - qb.p[0], qa.p[1] - qb.p[1], qa.p[2] - qb.p[2]) > 3)
      out.push({ sev: 'warn', msg: `Порты соединения ${nm(pa)} — ${nm(pb)} не совпадают по месту`, part: pa.id });
  }
  for (const d of asmDocks(e)) {
    const pt = asmPart(e, d.x.part);
    const who = pt ? nm(pt) : '?';
    if (!d.mine) out.push({ sev: 'warn', msg: `Стыковка без порта: деталь удалена`, part: d.x.part });
    else if (!d.port)
      out.push({
        sev: 'warn',
        msg: d.level
          ? `${who}: связь со сборкой соседнего этажа разорвана — сборка или её деталь удалена`
          : `${who}: стыковка разорвана — элемент или его порт удалён`,
        part: d.x.part
      });
    else if (d.gap > 5)
      out.push({
        sev: 'warn',
        msg: `${who}: стыковка разорвана — порт ушёл на ${Math.round(d.gap)} мм`,
        part: d.x.part
      });
  }
  // the checks of the series (the slope and the direction of the sockets of a gravity sewer …)
  if (Y.checks) for (const c of Y.checks(e)) out.push(c);
  for (const c of asmClash(e)) out.push({ sev: 'bad', msg: c.msg, part: c.a });
  for (const c of asmClashOthers(e)) out.push({ sev: 'bad', msg: c.msg, part: c.part });
  // the view of the assembly judges the list (a riser: the branches of its tees wait open for the lines, its own checks are added)
  const V = asmViewOf(e);
  return V && V.checks ? V.checks(e, out) : out;
}
checkRule('assembly', {
  order: 79,
  run({ add: put }) {
    for (const e of S.ents)
      if (e.type === 'asm' && visible(e))
        for (const c of asmChecks(e)) if (c.sev !== 'info') put(e, c.sev, `${e.name}: ${c.msg}`, e.p);
  }
});

/* ---- the composition ---- */
/** The composition of an assembly in short: { parts, pipes, fits, fixes (fasteners), len (mm of pipes), ds (the diameters), free (open ports), docks }. */
export function asmSummary(e) {
  const kit = asmKitOf(e);
  const ps = e.parts || [];
  const Y = asmSysOf(e);
  const fixes = Y && Y.isFix ? ps.filter(p => Y.isFix(p)).length : 0;
  const pipes = ps.filter(p => p.prm.len != null);
  const ds = new Set();
  for (const pt of ps) for (const q of kit.ports(pt)) if (q.pd) ds.add(q.pd);
  const docked = new Set((e.ext || []).map(x => asmKey(x.part, x.port)));
  return {
    parts: ps.length,
    pipes: pipes.length,
    fits: ps.length - pipes.length - fixes,
    fixes,
    len: pipes.reduce((s, p) => s + (+p.prm.len || 0), 0),
    ds: [...ds].sort((a, b) => a - b),
    free: asmFreePorts(kit, e).filter(x => !docked.has(asmKey(x.pt.id, x.q.id))).length,
    docks: (e.ext || []).length
  };
}
/** The specification rows of an assembly, part by part: [{ sec, key, name, u, q }] (the rows of the system, or one row by the label of a part). */
export function asmSpecRows(e) {
  const Y = asmSysOf(e);
  if (!Y) return [];
  const sec = Y.sec || 'Сборки',
    out = [];
  for (const pt of e.parts || []) {
    const rows = Y.spec ? Y.spec(pt) : [{ key: 'asm:' + asmLibLabel(pt), name: asmLibLabel(pt), u: 'шт', q: 1 }];
    for (const r of rows)
      out.push({ sec: r.sec || sec, key: r.key, name: r.name, u: r.u || 'шт', q: r.q == null ? 1 : r.q });
  }
  // the rows counted over the whole assembly (the rods of the fasteners are cut together)
  if (Y.specMore)
    for (const r of Y.specMore(e))
      out.push({ sec: r.sec || sec, key: r.key, name: r.name, u: r.u || 'шт', q: r.q == null ? 1 : r.q });
  return out;
}

/** The plan segments of an assembly: [{ a: {x, y}, b: {x, y}, d, sock, vert (a vertical piece: a point in the plan) }]. */
function asmPlanSegs(e) {
  return asmAxes(e).map(s => {
    const a = P(s.a[0], s.a[1]),
      b = P(s.b[0], s.b[1]);
    return { a, b, d: s.d, sock: s.sock, vert: dist(a, b) < 1, part: s.part };
  });
}

/** The font of the captions of an assembly on the plan. */
const ASM_CAP_FONT = '10px "IBM Plex Mono", monospace';
/**
 * The captions of the pipes of an assembly on the plan (Ø and what the system adds: the slope of a sewer piece): [{ t, s (the screen point), rot }] — over
 * the middle of every straight piece that is long enough on the screen. XT.asm.draw draws them and XT.asm.labelBox measures them by the same descriptors.
 */
function asmCaptions(e) {
  const Y = asmSysOf(e),
    out = [];
  if (!Y || !(view.k > 0.09)) return out;
  const W = asmW(e);
  for (const pt of e.parts || []) {
    if (pt.prm.len == null) continue;
    const a3 = W.pt(pt.p),
      b3 = W.pt([0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * pt.prm.len));
    const a = w2s(P(a3[0], a3[1])),
      b = w2s(P(b3[0], b3[1]));
    const t = Y.caption ? Y.caption(pt) : `Ø${pt.prm.d}`;
    if (!t || Math.hypot(b.x - a.x, b.y - a.y) < t.length * 6.4 + 16) continue;
    let rot = Math.atan2(b.y - a.y, b.x - a.x);
    if (rot > Math.PI / 2 + 1e-6 || rot < -Math.PI / 2 - 1e-6) rot += Math.PI;
    out.push({ t, s: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, rot, dy: -Math.max(4, (pt.prm.d / 2) * view.k + 3) });
  }
  return out;
}

XT.asm = {
  layer: null,
  net: e => (asmSysOf(e) || {}).net || null,
  prims: e =>
    asmPlanSegs(e)
      .filter(s => !s.vert)
      .map(s => ({ t: 's', a: s.a, b: s.b })),
  dist: (e, p) => {
    let m = Infinity;
    for (const s of asmPlanSegs(e)) m = Math.min(m, Math.max(0, dist(segPt(s.a, s.b, p), p) - s.d / 2));
    return m === Infinity ? null : m;
  },
  keys: e => [
    { p: e.p, k: 'ins' },
    ...asmPortsW(e)
      .filter(q => q.free)
      .map(q => ({ p: P(q.tip[0], q.tip[1]), k: 'end' }))
  ],
  sample: e => {
    const ps = asmPlanSegs(e).flatMap(s => [s.a, s.b]);
    return ps.length ? ps : [e.p];
  },
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  /** A mirrored assembly: the common map has turned its axes, the parts are reflected across its own x axis (a mirrored part is drawn with its model flipped). */
  mirror: n => {
    const kit = asmKitOf(n);
    const f = { pt: p => [p[0], -p[1], p[2]], vec: v => [v[0], -v[1], v[2]] };
    for (const pt of n.parts || []) {
      pt.p = f.pt(pt.p);
      pt.r = pt.r.map(f.vec);
      if (pt.prm.pts) pt.prm.pts = pt.prm.pts.map(f.pt);
      if (kit.xf) kit.xf(pt, f);
    }
  },
  draw(e, color, o, ghost) {
    const Y = asmSysOf(e);
    const k = view.k;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = color;
    for (const s of asmPlanSegs(e)) {
      const a = w2s(s.a),
        b = w2s(s.b);
      if (s.vert) {
        // a vertical piece: a circle of its diameter
        ctx.lineWidth = o.hover || o.sel ? 2 : 1.3;
        ctx.beginPath();
        ctx.arc(a.x, a.y, Math.max(3.5, (s.d / 2) * k), 0, TAU);
        ctx.stroke();
        continue;
      }
      ctx.lineWidth = Math.max(o.hover || o.sel ? 2.6 : 1.6, s.d * k);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (!ghost && k > 0.07) {
      // the symbols of the fittings (a ring at the centre of a fitting) and of the fasteners (a cross on the pipe)
      const W = asmW(e);
      ctx.lineWidth = 1.2;
      ctx.fillStyle = '#fff';
      const seen = new Set();
      for (const s of asmPlanSegs(e)) {
        const pt = asmPart(e, s.part);
        if (!pt || pt.prm.len != null || seen.has(s.part)) continue;
        seen.add(s.part);
        const c = w2s(s.b);
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(2.6, Math.min(5, (s.d / 3) * k)), 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      for (const pt of e.parts || []) {
        if (!pt.prm.host) continue;
        const w = W.pt(pt.p),
          c = w2s(P(w[0], w[1]));
        ctx.beginPath();
        ctx.moveTo(c.x - 4, c.y - 4);
        ctx.lineTo(c.x + 4, c.y + 4);
        ctx.moveTo(c.x - 4, c.y + 4);
        ctx.lineTo(c.x + 4, c.y - 4);
        ctx.stroke();
      }
      // the captions: Ø and the slope
      ctx.fillStyle = color;
      ctx.font = ASM_CAP_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const c of asmCaptions(e)) {
        ctx.save();
        ctx.translate(c.s.x, c.s.y);
        ctx.rotate(c.rot);
        ctx.fillText(c.t, 0, c.dy);
        ctx.restore();
      }
    }
    if (!ghost && (o.sel || o.hover || k > 0.12)) {
      ctx.fillStyle = (Y && Y.col && Y.col.port) || color;
      for (const q of asmPortsW(e)) {
        if (!q.free) continue;
        const s = w2s(P(q.tip[0], q.tip[1]));
        ctx.beginPath();
        ctx.arc(s.x, s.y, o.sel ? 4 : 3, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    const V = asmViewOf(e);
    if (V && V.draw) V.draw(e, color, o, ghost);
  },
  k3: e => {
    const Y = asmSysOf(e);
    return (e.parts || []).map(pt => (Y && Y.ready ? Y.ready(pt) : asmLibReady(pt)));
  },
  build3: e => asmBuild3(e),
  /** The screen boxes of the captions of the pipes on the plan (the callouts of other types keep off them). */
  labelBox: e => asmCaptions(e).map(c => captionBoxRot(c.t, c.s, ASM_CAP_FONT, c.rot, 'center', 'bottom', c.dy)),
  /** IFC export: an assembly of pipes and fittings goes as a pipe segment (the parts are not exported one by one). */
  ifc: () => ['IFCPIPESEGMENT', 'NOTDEFINED', null],
  /** The bodies of the assembly for the intersection checks (see asmBodies). */
  bodies: e => asmBodies(e),
  /** The pipes and the fittings of the assembly the studs of the framed walls are fitted to (building/walls/frame-bodies.js): water Ø16–20 goes through the studs, the sewer never. */
  frameBodies: e => {
    const sewer = (asmSysOf(e) || {}).med === 'k',
      label = XT.asm.name(e);
    return asmBodies(e)
      .filter(b => b.a)
      .map(b => {
        const d = Math.round(b.r * 2);
        return { a: b.a, b: b.b, r: b.r, rh: b.r + 4, d, sewer, thru: !sewer && d <= 20, label: `${label}, Ø${d}` };
      });
  },
  /** The holes in the slabs under the vertical pipes that leave the level (see asmSlabHole). */
  slabHole: asmSlabHole,
  /** The holes in the walls the pipes of the assembly pass: the system of the assembly gives them (`wallPass(e)`, the format of XT.wallPass). */
  wallPass: e => {
    const Y = asmSysOf(e);
    return Y && Y.wallPass ? Y.wallPass(e) : [];
  },
  /** The checks of the assembly for its panel and the check rule «assembly» (see asmChecks). */
  checks: e => asmChecks(e).map(c => [c.sev, c.msg]),
  group: e => `${(asmViewOf(e) || { n: 'Сборка' }).n} · ${(asmSysOf(e) || { n: e.sys }).n}`,
  name: e => (asmViewOf(e) || { n: 'Сборка' }).n + ': ' + (e.name || (asmSysOf(e) || { n: e.sys }).n),
  /** A field of the panel changed: the view of the assembly takes it (the riser lays its parts out again by its parameters). */
  onSet(e, path, v, old) {
    const V = asmViewOf(e);
    if (V && V.onSet) V.onSet(e, path, v, old);
  },
  panel(e) {
    const Y = asmSysOf(e),
      M = asmSummary(e),
      ch = asmChecks(e).filter(c => c.sev !== 'info');
    const comp =
      `деталей ${M.parts}: труб ${M.pipes}` +
      (M.pipes ? ` (${(M.len / 1000).toFixed(2).replace('.', ',')} м)` : '') +
      `, фитингов ${M.fits}` +
      (M.ds.length ? ` · Ø ${M.ds.join(', ')}` : '');
    const mep = `<div class="btnrow"><button class="btn pri" data-xa="mep" title="Открыть сборку в MEP-режиме: выбор и настройка каждой детали · МЕП">Открыть в MEP</button></div>`;
    const V = asmViewOf(e);
    return (
      mep +
      (V && V.panel ? V.panel(e) : '') +
      xGroups(e, [
        [
          'Сборка',
          'asm',
          [
            ['Название', 'name', 't'],
            ['Система', esc(Y ? Y.n : e.sys), 'r'],
            ['Состав', esc(comp), 'r'],
            ['Открытых портов', String(M.free), 'r'],
            ['Стыковок', String(M.docks), 'r'],
            [
              'Замечаний',
              ch.length ? esc(String(ch.length) + ': ' + ch[0].msg + (ch.length > 1 ? ' …' : '')) : 'нет',
              'r'
            ]
          ]
        ],
        [
          'Положение',
          'asmpos',
          [
            ['Отметка начала, мм', 'z', 'n'],
            ['Поворот, °', 'rotd', 'n']
          ]
        ]
      ])
    );
  },
  /** The button «Открыть в MEP» of the panel: the MEP mode (blocks/mep) listens to the event. */
  action(e, a) {
    if (a === 'mep') return bus.emit('mep:open', { asm: e.id });
    const V = asmViewOf(e);
    if (V && V.action) V.action(e, a);
  },
  spec(e, put) {
    for (const r of asmSpecRows(e))
      put(r.sec, r.key, { name: r.name, u: r.u }, row => {
        row.q += r.q;
        row.ids.push(e.id);
      });
  }
};
