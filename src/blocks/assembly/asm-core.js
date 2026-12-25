/**
 * blocks/assembly/asm-core
 *
 * The core of an assembly by ports: pure operations on a configuration c = { parts: [{ id, k, p, r, prm }], links: [{ a: { part, port }, b: { part, port } }] }
 * (the format of a collector node of version 2). A part has a place p, a frame r of three directions (flow, branch, top) and its own parameters; a link joins
 * two ports and lives only while they meet, so every operation that moves parts cuts the links it has torn. Nothing here knows the kinds of the parts: what a
 * part is (its ports, how a new one is made, its name, its own points) is asked from the kit — the supplier of the kinds of a system (the collector node of
 * the plumbing block is the first one, see asmSystem in asm-ports.js). The functions change the configuration only: no undo step and no change event
 * (the caller wraps them in one step).
 *
 * @typedef {Object} AsmKit the supplier of the kinds of the parts of one system
 * @property {(pt)=>Array<{id:string,p:number[],d:number[],closed?:boolean}>} ports  the ports of a part in the axes of the assembly (d — the unit direction outward)
 * @property {(kind:string,o:object)=>object} make  a new part of the kind; o: { sys, dn, p, r, prm, pts, d }
 * @property {()=>string} [id]  a new part id (asmId by default)
 * @property {(c,pt)=>string} [name]  the name of a part for the messages
 * @property {(pt,f)=>void} [xf]  after the common map of a part: maps the points the kind keeps itself (the wall place of a tank)
 * @property {(n)=>void} [onCopy]  after a part was copied (drops what a copy must not keep: the link to a fixture)
 * @property {(pt)=>void} [onMirror]  after a part was mirrored
 * @property {(pa,qa)=>(number[]|null)} [flipAxis]  the axis a part turns about when its port has to turn by 180° (null — across the port)
 * @property {(tp,tq)=>object} [seed]  what a part inserted into the port tq of the part tp inherits: { sys, dn }
 */
import { D2R } from '../../core/env.js';

/** The difference a − b of two 3D vectors. */
export const asmSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The dot product of two 3D vectors. */
export const asmDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The cross product of two 3D vectors. */
export const asmCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A 3D vector of the unit length (a zero vector stays zero). */
export const asmUnit = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return a.map(v => v / l);
};
/** The point A moved along the direction d by s. */
export const asmAt = (A, d, s) => [A[0] + d[0] * s, A[1] + d[1] * s, A[2] + d[2] * s];
/** The point p turned about the axis d (a unit vector) through the point A by the angle a, radians. */
export function asmRotP(p, A, d, a) {
  const v = asmSub(p, A),
    c = Math.cos(a),
    s = Math.sin(a),
    x = asmCross(d, v),
    k = asmDot(d, v) * (1 - c);
  return [
    A[0] + v[0] * c + x[0] * s + d[0] * k,
    A[1] + v[1] * c + x[1] * s + d[1] * k,
    A[2] + v[2] * c + x[2] * s + d[2] * k
  ];
}
/** The smallest distance between two segments [a1, b1] and [a2, b2] in 3D. */
export function asmSegGap(a1, b1, a2, b2) {
  const ux = b1[0] - a1[0],
    uy = b1[1] - a1[1],
    uz = b1[2] - a1[2],
    vx = b2[0] - a2[0],
    vy = b2[1] - a2[1],
    vz = b2[2] - a2[2],
    rx = a1[0] - a2[0],
    ry = a1[1] - a2[1],
    rz = a1[2] - a2[2];
  const A = ux * ux + uy * uy + uz * uz,
    E = vx * vx + vy * vy + vz * vz,
    F = vx * rx + vy * ry + vz * rz;
  let s = 0,
    t = 0;
  const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  if (A <= 1e-9 && E <= 1e-9) return Math.hypot(rx, ry, rz);
  if (A <= 1e-9) t = cl(F / E);
  else {
    const C = ux * rx + uy * ry + uz * rz;
    if (E <= 1e-9) s = cl(-C / A);
    else {
      const B = ux * vx + uy * vy + uz * vz,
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
  return Math.hypot(rx + ux * s - vx * t, ry + uy * s - vy * t, rz + uz * s - vz * t);
}
/** A point rounded to 0.001 mm. */
export const asmR3 = p => p.map(v => Math.round(v * 1000) / 1000);
/** A vector rounded to 6 digits. */
export const asmR6 = v => v.map(x => Math.round(x * 1e6) / 1e6);
/** Default frame for the flow axis d: [d, branch, top] — the top up (Z, or Y for a vertical axis), the branch across (top × d). */
function asmFrame(d) {
  const a = asmUnit(d);
  const tp = Math.abs(a[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  let br = asmCross(tp, a);
  br = Math.hypot(...br) < 1e-6 ? [0, 1, 0] : asmUnit(br);
  return [a, br, tp];
}
let ASM_SEQ = 0;
/** A new part id: unique within the assembly (time + counter + random). */
export const asmId = () =>
  'p' + Date.now().toString(36) + (ASM_SEQ++).toString(36) + Math.random().toString(36).slice(2, 4);

/* ---- the parts as a set ---- */
/** A part of the configuration by id (or undefined). */
export const asmPart = (c, id) => (c.parts || []).find(p => p.id === id);
/** The parts of the configuration by the ids (the missing ones dropped). */
const asmSel = (c, ids) => (ids || []).map(id => asmPart(c, id)).filter(Boolean);
/** The key of a port reference { part, port } as a string. */
export const asmKey = (part, port) => part + ':' + port;
/** The set of the keys of the ports that are connected by a link. */
export function asmLinked(c) {
  const s = new Set();
  for (const l of c.links || []) {
    s.add(asmKey(l.a.part, l.a.port));
    s.add(asmKey(l.b.part, l.b.port));
  }
  return s;
}
/** The link that holds a port { part, port }, or undefined. */
export const asmLinkOf = (c, ref) =>
  (c.links || []).find(
    l => (l.a.part === ref.part && l.a.port === ref.port) || (l.b.part === ref.part && l.b.port === ref.port)
  );
/** The other end { part, port } of the link at the port ref, or null when the port is free. */
export function asmMate(c, ref) {
  const l = asmLinkOf(c, ref);
  if (!l) return null;
  return l.a.part === ref.part && l.a.port === ref.port ? l.b : l.a;
}
/** The port ref { part, port } of the configuration as the kit gives it (or null when the part or the port is missing). */
export function asmPortAt(kit, c, ref) {
  const pt = asmPart(c, ref.part);
  return (pt && kit.ports(pt).find(x => x.id === ref.port)) || null;
}
/** The point where a link joins: the position of the port ref, or null when a part or a port is missing. */
export function asmPortPos(kit, c, ref) {
  const q = asmPortAt(kit, c, ref);
  return q ? q.p : null;
}
/** The free ports of the configuration (not linked, not closed): [{ pt, q }] in the order of the parts. */
export function asmFreePorts(kit, c) {
  const lk = asmLinked(c),
    out = [];
  for (const pt of c.parts || [])
    for (const q of kit.ports(pt)) if (!q.closed && !lk.has(asmKey(pt.id, q.id))) out.push({ pt, q });
  return out;
}
/** The links of the configuration with their parts and ports: [{ l, pa, pb, qa, qb }] (a link whose part or port is gone is skipped). */
export function asmLinkEnds(kit, c) {
  const byId = new Map((c.parts || []).map(p => [p.id, p])),
    out = [];
  for (const l of c.links || []) {
    const pa = byId.get(l.a.part),
      pb = byId.get(l.b.part);
    if (!pa || !pb) continue;
    const qa = kit.ports(pa).find(q => q.id === l.a.port),
      qb = kit.ports(pb).find(q => q.id === l.b.port);
    if (!qa || !qb) continue;
    out.push({ l, pa, pb, qa, qb });
  }
  return out;
}
/** The ids of the parts connected to the part id through links (with it), for «select connected». */
export function asmGroup(c, id) {
  const s = new Set([id]);
  let grow = true;
  while (grow) {
    grow = false;
    for (const l of c.links || []) {
      const A = s.has(l.a.part),
        B = s.has(l.b.part);
      if (A !== B) {
        s.add(A ? l.b.part : l.a.part);
        grow = true;
      }
    }
  }
  return [...s];
}
/** The ids of the parts reached from the port ref through its link and further (the tail that hangs on the port); empty when the port is free. The part of ref itself is not passed through. */
export function asmTail(c, ref) {
  const m = asmMate(c, ref);
  if (!m) return [];
  const s = new Set([m.part]),
    stop = ref.part;
  let grow = true;
  while (grow) {
    grow = false;
    for (const l of c.links || []) {
      if (l.a.part === stop || l.b.part === stop) continue;
      const A = s.has(l.a.part),
        B = s.has(l.b.part);
      if (A !== B) {
        s.add(A ? l.b.part : l.a.part);
        grow = true;
      }
    }
  }
  return [...s];
}
/** The name of a part for the messages (the kit's, or its kind). */
const asmNameOf = (kit, c, id) => {
  const p = asmPart(c, id);
  return p ? (kit.name ? kit.name(c, p) : String(p.k)) : '?';
};
/** Drops the links whose ports no longer meet (distance over tol, mm) or whose part is gone; returns the messages about the torn ones. */
export function asmFixLinks(kit, c, tol = 2) {
  const msgs = [];
  c.links = (c.links || []).filter(l => {
    const pa = asmPortPos(kit, c, l.a),
      pb = asmPortPos(kit, c, l.b);
    if (!pa || !pb) return false;
    if (Math.hypot(...asmSub(pa, pb)) <= tol) return true;
    msgs.push(`Связь ${asmNameOf(kit, c, l.a.part)} — ${asmNameOf(kit, c, l.b.part)} разорвана: порты разошлись`);
    return false;
  });
  return msgs;
}
/** Applies a map { pt (point → point), vec (vector → vector) } to a part: its place, its frame and its own points (the points of a pipe; the rest — by the kit). */
export function asmXf(kit, pt, f) {
  pt.p = asmR3(f.pt(pt.p));
  pt.r = pt.r.map(v => asmR6(f.vec(v)));
  if (pt.prm.pts) {
    pt.prm.pts = pt.prm.pts.map(q => asmR3(f.pt(q)));
    pt.p = pt.prm.pts[0].slice();
  }
  if (kit.xf) kit.xf(pt, f);
}
/** The map «shift by the vector d». */
export const asmShift = d => ({ pt: p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]], vec: v => v });
/** Moves the parts ids by the vector d (mm); the links to the parts left behind are cut. Returns messages. */
export function asmMove(kit, c, ids, d) {
  const f = asmShift(d);
  for (const pt of asmSel(c, ids)) asmXf(kit, pt, f);
  return asmFixLinks(kit, c);
}
/** Copies the parts ids (with the links between them) shifted by d; returns the new ids. */
export function asmCopy(kit, c, ids, d) {
  const map = new Map(),
    out = [];
  for (const pt of asmSel(c, ids)) {
    const n = JSON.parse(JSON.stringify(pt));
    n.id = (kit.id || asmId)();
    if (kit.onCopy) kit.onCopy(n);
    map.set(pt.id, n.id);
    c.parts.push(n);
    out.push(n);
  }
  for (const l of (c.links || []).slice())
    if (map.has(l.a.part) && map.has(l.b.part))
      c.links.push({ a: { part: map.get(l.a.part), port: l.a.port }, b: { part: map.get(l.b.part), port: l.b.port } });
  for (const n of out) asmXf(kit, n, asmShift(d));
  return out.map(n => n.id);
}
/** The point about which a selection turns or mirrors: the middle of the bounding box of the origins of the parts. */
function asmCentre(c, ids) {
  const ps = asmSel(c, ids).map(p => p.p);
  if (!ps.length) return [0, 0, 0];
  return [0, 1, 2].map(i => (Math.min(...ps.map(p => p[i])) + Math.max(...ps.map(p => p[i]))) / 2);
}
/** Rotates the parts ids about the axis (a unit vector) through the point pivot (the centre of the selection by default) by deg degrees; cuts the torn links. */
export function asmRotate(kit, c, ids, axis, deg, pivot) {
  const P = pivot || asmCentre(c, ids),
    a = deg * D2R;
  const f = { pt: p => asmRotP(p, P, axis, a), vec: v => asmRotP(v, [0, 0, 0], axis, a) };
  for (const pt of asmSel(c, ids)) asmXf(kit, pt, f);
  return asmFixLinks(kit, c);
}
/** Mirrors the parts ids (all when empty) about the plane x = the centre of the selection (left ↔ right of the assembly). */
export function asmMirror(kit, c, ids) {
  const list = ids && ids.length ? ids : c.parts.map(p => p.id);
  const x0 = asmCentre(c, list)[0];
  const f = { pt: p => [2 * x0 - p[0], p[1], p[2]], vec: v => [-v[0], v[1], v[2]] };
  for (const pt of asmSel(c, list)) {
    asmXf(kit, pt, f);
    if (kit.onMirror) kit.onMirror(pt);
  }
  return asmFixLinks(kit, c);
}
/** Deletes the parts ids and their links; the neighbours stay where they are. */
export function asmDelete(c, ids) {
  const s = new Set(ids);
  c.parts = c.parts.filter(p => !s.has(p.id));
  c.links = (c.links || []).filter(l => !s.has(l.a.part) && !s.has(l.b.part));
}
/** Cuts the link at the port ref { part, port }; returns true when there was one. */
export function asmDisconnect(c, ref) {
  const l = asmLinkOf(c, ref),
    n = (c.links || []).length;
  c.links = (c.links || []).filter(x => x !== l);
  return c.links.length < n;
}
/**
 * The map that brings the port qa of a part to the port qb head to head (coaxial, facing each other): first the turn about the port qa, then the shift.
 * Returns [turn, shiftOf(port after the turn)]: the turn is a map { pt, vec }, shiftOf gives the map of the shift by the new place of the port. pa — the part
 * (for the axis of a turn by 180°).
 */
function asmMeet(kit, pa, qa, qb) {
  const want = qb.d.map(v => -v);
  const cs = asmDot(qa.d, want);
  let axis = asmCross(qa.d, want),
    ang = Math.acos(Math.max(-1, Math.min(1, cs)));
  if (Math.hypot(...axis) < 1e-6) {
    if (cs > 0) ang = 0;
    else {
      const t = Math.abs(qa.d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
      // the kit may name the axis of the turn (a valve keeps its handle up); otherwise the part turns about the axis across the port
      axis = (kit.flipAxis && kit.flipAxis(pa, qa)) || asmCross(qa.d, t);
      ang = Math.PI;
    }
  }
  const u = ang ? asmUnit(axis) : [0, 0, 1];
  return ang
    ? { pt: p => asmRotP(p, qa.p, u, ang), vec: v => asmRotP(v, [0, 0, 0], u, ang) }
    : { pt: p => p, vec: v => v };
}
/**
 * Joins the port A (of a part that moves) to the port B: the part A turns so that the ports meet head to head (coaxial, facing each other) and moves; its other
 * links are cut when they no longer hold. With carry (ids of parts) those parts move together with the part A (the tail of a chain). Returns { ok, msgs }
 * (ok false with the reason in msgs when the ports are busy or on one part).
 */
export function asmConnect(kit, c, A, B, carry) {
  const pa = asmPart(c, A.part),
    pb = asmPart(c, B.part);
  if (!pa || !pb || pa === pb) return { ok: false, msgs: ['Соединяются порты двух разных деталей'] };
  if (asmLinkOf(c, B)) return { ok: false, msgs: ['Порт занят: сначала разъедините его'] };
  const qa = kit.ports(pa).find(q => q.id === A.port),
    qb = kit.ports(pb).find(q => q.id === B.port);
  if (!qa || !qb) return { ok: false, msgs: ['Порт не найден'] };
  asmDisconnect(c, A);
  // the parts joined to A through links do not move with it (unless they are carried): the links torn are reported
  const more = asmSel(c, carry).filter(p => p !== pa && p !== pb);
  const f1 = asmMeet(kit, pa, qa, qb);
  asmXf(kit, pa, f1);
  for (const p of more) asmXf(kit, p, f1);
  const q2 = kit.ports(pa).find(q => q.id === A.port);
  const f2 = asmShift(asmSub(qb.p, q2.p));
  asmXf(kit, pa, f2);
  for (const p of more) asmXf(kit, p, f2);
  const msgs = asmFixLinks(kit, c);
  c.links.push({ a: { part: A.part, port: A.port }, b: { part: B.part, port: B.port } });
  return { ok: true, msgs };
}
/**
 * Puts a new part of the kind joined to the free port ref: the part takes what the kit lets it inherit from the port (the system, the thread) and meets it with
 * its port number portIdx (Tab in the editor takes the next one). Returns the part (or null when the target is busy).
 */
export function asmInsertAt(kit, c, kind, ref, portIdx, prm) {
  const tp = asmPart(c, ref.part);
  if (!tp || asmLinkOf(c, ref)) return null;
  const tq = kit.ports(tp).find(q => q.id === ref.port);
  const seed = kit.seed ? kit.seed(tp, tq) : { sys: tp.prm.sys };
  const pt = kit.make(kind, { ...seed, p: tq ? tq.p : [0, 0, 0], prm });
  const ports = kit.ports(pt).filter(q => !q.closed);
  if (!ports.length) return null;
  c.parts.push(pt);
  const mine = ports[(((portIdx || 0) % ports.length) + ports.length) % ports.length];
  const r = asmConnect(kit, c, { part: pt.id, port: mine.id }, ref);
  if (!r.ok) {
    c.parts.pop();
    return null;
  }
  return pt;
}
/** Puts a new part of the kind at a point (free in space) with the frame r; returns it. */
export function asmInsertFree(kit, c, kind, p, r, prm, sys) {
  const pt = kit.make(kind, { p, r, prm, sys });
  c.parts.push(pt);
  return pt;
}
/**
 * A pipe by the points pts (orthogonal runs): a part «pipe» of the Ø d in the system sys; its ends are joined to the ports a / b (refs, or null) when they are
 * free and meet the ends. Returns the part.
 */
export function asmAddPipe(kit, c, pts, sys, d, a, b) {
  const pt = kit.make('pipe', { sys, d, pts: pts.map(asmR3) });
  c.parts.push(pt);
  for (const [ref, id] of [
    [a, 'a'],
    [b, 'b']
  ]) {
    if (!ref || asmLinkOf(c, ref)) continue;
    const q = asmPortPos(kit, c, ref),
      mine = asmPortPos(kit, c, { part: pt.id, port: id });
    if (q && mine && Math.hypot(...asmSub(q, mine)) <= 2)
      c.links.push({ a: { part: pt.id, port: id }, b: { part: ref.part, port: ref.port } });
  }
  return pt;
}

/* ---- intersections ---- */
/**
 * The intersections of the bodies of an assembly given as boxes [{ a (id of the body: «part|…»), mn, mx, n (name) }]: two boxes of different parts that go into
 * each other by more than 3 mm. The parts joined by a link directly or through one part between them (a fitting between a valve and an end) do not count.
 * o: { skip(box) — the box is not checked, each(box) — an own remark of a box (a body in the wall) put before the pairs, grp(a) — the part of a body id }.
 * Returns [{ a, b, msg }].
 */
export function asmClashBoxes(boxes, links, o = {}) {
  const out = [];
  const nb = new Map();
  for (const l of links || []) {
    if (!nb.has(l.a.part)) nb.set(l.a.part, new Set());
    if (!nb.has(l.b.part)) nb.set(l.b.part, new Set());
    nb.get(l.a.part).add(l.b.part);
    nb.get(l.b.part).add(l.a.part);
  }
  const linked = new Set();
  for (const [a, s1] of nb)
    for (const b of s1) {
      linked.add(a + '|' + b);
      for (const d of nb.get(b)) linked.add(a + '|' + d);
    }
  const grp = o.grp || (a => a.split('|')[0]);
  const bx = o.skip ? boxes.filter(b => !o.skip(b)) : boxes.slice();
  if (o.each)
    for (const b of bx) {
      const m = o.each(b);
      if (m) out.push(m);
    }
  for (let i = 0; i < bx.length; i++)
    for (let j = i + 1; j < bx.length; j++) {
      const A = bx[i],
        B = bx[j];
      const ga = grp(A.a),
        gb = grp(B.a);
      if (ga === gb || linked.has(ga + '|' + gb)) continue;
      const tol = 2;
      let ov = true;
      for (let k = 0; k < 3; k++)
        if (A.mx[k] - tol <= B.mn[k] || B.mx[k] - tol <= A.mn[k]) {
          ov = false;
          break;
        }
      if (ov) {
        const dpt = Math.min(...[0, 1, 2].map(k => Math.min(A.mx[k], B.mx[k]) - Math.max(A.mn[k], B.mn[k])));
        if (dpt > 3) out.push({ a: A.a, b: B.a, msg: `Пересечение: ${A.n} и ${B.n} (≈${Math.round(dpt)} мм)` });
      }
    }
  return out;
}
