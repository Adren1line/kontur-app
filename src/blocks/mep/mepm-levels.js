/**
 * blocks/mep/mepm-levels
 *
 * An assembly through the slab: a riser drawn by a vertical line leaves its level, and the assembly of the neighbouring level goes on from its end.
 * The two assemblies are joined by a link of the levels — the common mechanism of the risers (building/slabs/level-links.js, `S.x.rl`, system 'asm'):
 * - a free vertical port of an assembly that stands on a free vertical port of an assembly of the level above or below (one axis in the plan within
 *   RL_TOL, the ends meet, the rule of the joint allows it) is linked to it: a record of `S.x.rl` and a docking record in each of the two assemblies
 *   (`ext`: { part, port, to: { lv, ent, part, port } }), so neither port is an open one;
 * - the provider of the links gives the end of an assembly of any level by its port; the hook uiHooks.asmLevelPort answers the type «asm» where the
 *   port of the other level stands (assembly/asm-type.js: asmDocks);
 * - a link whose docking record is gone (the part was deleted, the port undocked) is removed with the record of the other side.
 * The hole in the slab is made by the type itself (XT.asm.slabHole), the holes in the walls — by XT.asm.wallPass.
 */
import { uiHooks } from '../../core/document.js';
import { asmJointOf, asmKey, asmPart, asmPortsW, asmSys } from '../assembly/index.js';
import {
  LV,
  RL_TOL,
  lvCur,
  lvEntsOf,
  lvFind,
  lvLocalZ,
  lvNeighbour,
  rlinkAdd,
  rlinkDel,
  rlinkList,
  rlinkProvider
} from '../building/index.js';

/** The system of the links of the levels the assemblies use. */
const MEPL_SYS = 'asm';
/** Two ends of risers of neighbouring levels meet when the end of the one stands in the seat of the other within this, mm. */
const MEPL_GAP = 12;

/** An assembly (the record of the type «asm»): parts, links and a known system — read by its data, as mepm-mode does. */
const meplIsAsm = e => !!(e && e.parts && e.links && asmSys(e.sys));
/** The part and the port of a key `part:port` (asmKey). */
function meplRef(ch) {
  const s = String(ch),
    i = s.lastIndexOf(':');
  return { part: s.slice(0, i), port: s.slice(i + 1) };
}
/** The port of the assembly e by the key ch: the record of asmPortsW, or null. */
function meplPort(e, ch) {
  const r = meplRef(ch);
  return meplIsAsm(e) ? asmPortsW(e).find(q => q.part === r.part && q.id === r.port) || null : null;
}
/** The level (record) the element e stands on, or null. */
function meplLevelOf(e) {
  return LV().list.find(l => lvEntsOf(l.id).includes(e)) || null;
}
/** The provider of the links: the end of the assembly of the ref { lv, id, ch } — { x, y, z, d, shape } in its level, or null. */
function meplEnd(ref) {
  const q = meplPort(lvFind(ref.lv, ref.id), ref.ch);
  return q ? { x: q.tip[0], y: q.tip[1], z: q.tip[2], d: q.port.pd || 0, shape: 'round' } : null;
}
rlinkProvider(MEPL_SYS, meplEnd);
/**
 * Where the port `to` ({ lv, ent, part, port }) of the assembly of another level stands, in the level of the assembly e (asmDocks asks): the point of
 * its seat (from the bottom of a socket to its mouth) nearest to tip — the end of the port of e ([x, y, z]); its mouth without tip.
 */
uiHooks.asmLevelPort = (e, to, tip) => {
  const mine = meplLevelOf(e),
    lv = LV().list.find(l => l.id === to.lv);
  const q = lv ? meplPort(lvFind(to.lv, to.ent), asmKey(to.part, to.port)) : null;
  if (!q || !mine) return null;
  const a = [q.p[0], q.p[1], lvLocalZ(lv, mine, q.p[2])],
    b = [q.tip[0], q.tip[1], lvLocalZ(lv, mine, q.tip[2])];
  if (!tip) return { p: { x: b[0], y: b[1] }, z: b[2] };
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t =
    l2 < 1e-9
      ? 0
      : Math.max(0, Math.min(1, ((tip[0] - a[0]) * ab[0] + (tip[1] - a[1]) * ab[1] + (tip[2] - a[2]) * ab[2]) / l2));
  return { p: { x: a[0] + ab[0] * t, y: a[1] + ab[1] * t }, z: a[2] + ab[2] * t };
};
/** The docking records of the assembly e that go through the slab. */
const meplExt = e => (e.ext || []).filter(x => x.to && x.to.lv != null);
/**
 * Brings the links of the assemblies in step with their docking records: a link without its two records or without one of its two ports (the part
 * was deleted) is removed, and so is a docking record without its link. Returns the number of the links removed.
 */
export function mepmLevelSync() {
  let n = 0;
  const has = (lv, id, ch, to) => {
    const e = lvFind(lv, id),
      r = meplRef(ch);
    return (
      !!meplPort(e, ch) &&
      meplExt(e).some(
        x =>
          x.part === r.part &&
          x.port === r.port &&
          x.to.lv === to.lv &&
          x.to.ent === to.id &&
          asmKey(x.to.part, x.to.port) === to.ch
      )
    );
  };
  for (const l of rlinkList(MEPL_SYS).slice()) {
    if (has(l.a.lv, l.a.id, l.a.ch, l.b) && has(l.b.lv, l.b.id, l.b.ch, l.a)) continue;
    rlinkDel(l.id);
    n++;
  }
  const links = rlinkList(MEPL_SYS);
  for (const lv of LV().list)
    for (const e of lvEntsOf(lv.id)) {
      if (!meplIsAsm(e) || !e.ext) continue;
      e.ext = e.ext.filter(
        x =>
          !x.to ||
          x.to.lv == null ||
          links.some(l => [l.a, l.b].some(r => r.lv === lv.id && r.id === e.id && r.ch === asmKey(x.part, x.port)))
      );
    }
  return n;
}
/**
 * Links the free vertical ends of the assembly e of the open level with the assemblies of the neighbouring levels they stand on (see the head of the
 * file). The caller takes the undo step and calls changed().
 * @param {object} e assembly of the open level (or of the level lvId)
 * @param {number} [lvId] the level of the assembly when it is not the open one (the riser put through the levels: plumbing/asm-riser.js)
 * @returns {Array<{link:object, level:object, peer:object}>} the links made: the record of S.x.rl, the level and the assembly of the other end
 */
export function mepmLevelLinks(e, lvId) {
  const out = [];
  const Y = meplIsAsm(e) ? asmSys(e.sys) : null;
  if (!Y) return out;
  mepmLevelSync();
  const cur = (lvId != null && LV().list.find(l => l.id === lvId)) || lvCur();
  const raw = (a, q) => Y.kit.ports(asmPart(a, q.part)).find(x => x.id === q.id);
  for (const q of asmPortsW(e)) {
    if (!q.free || Math.abs(q.d[2]) < 0.999) continue;
    const nb = lvNeighbour(cur.id, q.d[2] > 0 ? 1 : -1);
    if (!nb) continue;
    let best = null;
    for (const o of lvEntsOf(nb.id)) {
      if (!meplIsAsm(o) || o.sys !== e.sys) continue;
      for (const w of asmPortsW(o)) {
        if (!w.free || w.d[2] * q.d[2] > -0.999) continue;
        if (Math.hypot(w.tip[0] - q.tip[0], w.tip[1] - q.tip[1]) > RL_TOL) continue;
        // the end of the one stands in the seat of the other (between the bottom of a socket and its mouth), in the coordinates of the open level
        const z = lvLocalZ(nb, cur, w.tip[2]),
          zs = lvLocalZ(nb, cur, w.p[2]);
        const lo = Math.min(q.p[2], q.tip[2]) - MEPL_GAP,
          hi = Math.max(q.p[2], q.tip[2]) + MEPL_GAP;
        const meets =
          (z >= lo && z <= hi) || (q.tip[2] >= Math.min(z, zs) - MEPL_GAP && q.tip[2] <= Math.max(z, zs) + MEPL_GAP);
        if (!meets) continue;
        const j = asmJointOf(raw(e, q), raw(o, w));
        if (j.st !== 'ok' && j.st !== 'free') continue;
        const g = Math.abs(z - q.tip[2]);
        if (!best || g < best.g) best = { o, w, g };
      }
    }
    if (!best) continue;
    const a = { lv: cur.id, id: e.id, ch: asmKey(q.part, q.id) },
      b = { lv: nb.id, id: best.o.id, ch: asmKey(best.w.part, best.w.id) };
    const l = rlinkAdd({ sys: MEPL_SYS, a, b });
    if (!l || l.err) continue;
    // the places the link was made for (the check of the links reports an end moved away)
    for (const [k, r] of [
      ['pa', l.a],
      ['pb', l.b]
    ]) {
      const en = meplEnd(r);
      if (en) l[k] = { x: en.x, y: en.y };
    }
    (e.ext || (e.ext = [])).push({
      part: q.part,
      port: q.id,
      to: { lv: nb.id, ent: best.o.id, part: best.w.part, port: best.w.id }
    });
    (best.o.ext || (best.o.ext = [])).push({
      part: best.w.part,
      port: best.w.id,
      to: { lv: cur.id, ent: e.id, part: q.part, port: q.id }
    });
    out.push({ link: l, level: nb, peer: best.o });
  }
  return out;
}
/** The hook of the riser of plumbing (asm-riser.js): links the assembly e of the level lvId with its neighbours; returns the number of the links made. */
uiHooks.asmLevelJoin = (e, lvId) => mepmLevelLinks(e, lvId).length;
