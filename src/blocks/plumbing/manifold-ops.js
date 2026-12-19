/**
 * blocks/plumbing/manifold-ops
 *
 * Operations on the parts of a collector node of version 2: the migration of a node of the old format into parts, the templates, insert, move, copy, rotate,
 * mirror, connect port to port, disconnect, pipe, delete. The operations themselves are the common core of an assembly by ports (blocks/assembly/asm-core.js):
 * here are the kit of the collector node (MP_KIT — what the core asks about the kinds of its parts), the registration of the node as the system 'mf' and the
 * wrappers with the old names. The functions change the configuration of the node only (no undo step and no change event: the caller wraps them in one step,
 * mpDo); a link exists only while its two ports meet, so every operation that moves parts cuts the links it has torn.
 */
import { migrate } from '../../app/migrate.js';
import { S } from '../../core/document.js';
import { D2R } from '../../core/env.js';
import { changed, pushUndo } from '../../core/history.js';
import {
  asmAddPipe,
  asmConnect,
  asmCopy,
  asmDelete,
  asmDisconnect,
  asmFixLinks,
  asmGroup,
  asmInsertAt,
  asmInsertFree,
  asmLinkOf,
  asmMirror,
  asmMove,
  asmPart,
  asmR3,
  asmR6,
  asmRotate,
  asmSub,
  asmXf
} from '../assembly/index.js';
import { MP_KIT, mpFrame, mpId, mpKind, mpPorts } from './manifold-parts.js';
import { mfCabFit } from './manifold-tece.js';
import { MF_UFH, mfAutoWater, mfCfg, mfEnsureSocket, mfLayLegacy, mfNum, mfRotP, mfTemplateCfg } from './manifold.js';
import { cross3 } from './mixers.js';
import { PSYS } from './pipes.js';

/** A point rounded to 0.001 mm. */
const mpR3 = asmR3;
/** A vector rounded to 6 digits. */
const mpR6 = asmR6;
/** The difference a − b of two vectors. */
const mpSub = asmSub;
/** Pipe Ø of the inlet of a bar of the thread dn (old rule of the inlet connection point). */
const mpInD = dn => (dn === '1 1/4″' ? 40 : dn === '1″' ? 32 : 25);

/**
 * Migration: the parts and links of a node of the old format (lines with chains, the pipes of the editor), laid out by the old layout mfLayLegacy: every
 * item of a chain becomes a part at its place, joined with its neighbour. Returns the new configuration (the node is not changed).
 */
function mpFromLegacy(e) {
  const c = mfCfg(e);
  const g = mfLayLegacy(e);
  const parts = [],
    links = [];
  const add = (k, p, r, prm) => {
    const pt = { id: mpId(), k, p: mpR3(p), r: r.map(mpR6), prm };
    parts.push(pt);
    return pt;
  };
  const link = (a, pa, b, pb) => links.push({ a: { part: a.id, port: pa }, b: { part: b.id, port: pb } });
  const close = (pt, id) => {
    pt.prm.closed = (pt.prm.closed || []).concat(id);
  };
  const frameOf = (it, kk) => {
    if (it.turn) return [it.d, it.d2, cross3(it.d, it.d2)];
    const d = it.d;
    let br = [0, 1, 0],
      tp = [0, 0, 1];
    // a vertical flow: the handle looks to the room (Y) and the branch is across it, so that the frame stays a frame (not a flat one)
    if (Math.abs(d[2]) > 0.9) [, br, tp] = mpFrame(d);
    if (kk.k === 'tgrp') {
      tp = it.up || tp;
      br = cross3(tp, d);
    }
    const rot = (((+kk.rot || 0) % 360) + 360) % 360;
    if (rot) {
      br = mfRotP(br, [0, 0, 0], d, rot * D2R);
      tp = mfRotP(tp, [0, 0, 0], d, rot * D2R);
    }
    return [d, br, tp];
  };
  const mkComp = (it, dn, sys) => {
    const kk = it.k;
    const kind = kk.k === 'tgrp' ? 'grp' : kk.k === 'pipe' ? 'seg' : kk.k;
    const prm = { sys, dn };
    for (const [a, v] of Object.entries(kk)) if (!['id', 'k', 'gap', 'rot', 'dir'].includes(a)) prm[a] = v;
    if (it.gap > 0) prm.gap = it.gap;
    if (it.top) prm.top = true;
    return add(kind, it.A, frameOf(it, kk), prm);
  };
  const chain = (its, grp) =>
    its
      .filter(i => i.grp === grp && i.kind === 'comp')
      .sort((a, b) => +a.addr.split('|').pop() - +b.addr.split('|').pop());
  const ends = [];
  c.lines.forEach((L, li) => {
    const its = g.items.filter(i => i.li === li);
    const ln = g.lines[li];
    const bar = its.find(i => i.kind === 'bar');
    const sys = L.sys;
    const frame = [bar.ax, bar.od, cross3(bar.ax, bar.od)];
    const B = add('bar', bar.C, frame, {
      sys,
      n: Math.max(1, bar.pos.length),
      step: ln.step,
      dn: L.dn,
      out: L.out,
      ufh: c.type === MF_UFH
    });
    // the inlet: riser → parts → tail → the start of the bar
    const riser = its.find(i => i.kind === 'riser'),
      tail = its.find(i => i.kind === 'tail');
    const pf = mpFrame([1, 0, 0]);
    const R = add('pipe', riser.pts[0], pf, {
      sys,
      as: 'riser',
      pts: riser.pts.map(mpR3),
      d: mpInD(L.dn),
      dn: L.dn,
      rb: riser.r,
      bend: riser.bend
    });
    const T = add('pipe', tail.pts[0], pf, {
      sys,
      as: 'tail',
      pts: tail.pts.map(mpR3),
      d: 25,
      rb: tail.r,
      bend: tail.bend
    });
    let cur = [R, 'b'];
    for (const it of chain(its, `${li}|in`)) {
      const pt = mkComp(it, L.dn, sys);
      link(cur[0], cur[1], pt, 'a');
      cur = [pt, 'b'];
    }
    link(cur[0], cur[1], T, 'a');
    link(T, 'b', B, 'S');
    // the end of the bar
    const ec = chain(its, `${li}|end`);
    cur = [B, 'F'];
    for (const it of ec) {
      const pt = mkComp(it, L.dn, sys);
      link(cur[0], cur[1], pt, 'a');
      cur = [pt, 'b'];
    }
    if (ec.length) close(cur[0], 'b');
    else close(B, 'F');
    // the outlets
    L.outs.forEach((ob, k) => {
      const oc = chain(its, `${li}|o${k}`);
      const tops = oc.filter(i => i.top),
        rest = oc.filter(i => !i.top);
      let t = [B, 't' + k];
      for (const it of tops) {
        const pt = mkComp(it, L.out, sys);
        link(t[0], t[1], pt, 'a');
        t = [pt, 'b'];
      }
      if (tops.length) close(t[0], 'b');
      else close(B, 't' + k);
      cur = [B, 'o' + k];
      for (const it of rest) {
        const pt = mkComp(it, L.out, sys);
        link(cur[0], cur[1], pt, 'a');
        cur = [pt, 'b'];
      }
      const out = its.find(i => i.kind === 'out' && i.addr === `${li}|out${k}`);
      const O = add('oend', out.top, [out.od, out.sd, cross3(out.od, out.sd)], {
        sys,
        d: ob.d,
        thr: L.out,
        pt: ob.pt,
        tl: Math.max(10, mfNum(ob.len, 28)),
        ext: out.ext || 0,
        sp: !!ob.sp,
        to: ob.to,
        fix: ob.fix,
        no: k + 1
      });
      if (!ob.pt) delete O.prm.pt;
      if (!ob.to) delete O.prm.to;
      if (ob.fix == null) delete O.prm.fix;
      link(cur[0], cur[1], O, 'a');
      ends.push(O);
    });
  });
  // the pipes of the editor: joined to the ports they end at
  const userPipes = g.items
    .filter(i => i.kind === 'pipe')
    .map(i => add('pipe', i.pts[0], mpFrame([1, 0, 0]), { sys: i.sys, d: i.d, pts: i.pts.map(mpR3) }));
  const linked = new Set(links.flatMap(l => [l.a.part + ':' + l.a.port, l.b.part + ':' + l.b.port]));
  const near = (a, b) => Math.hypot(...mpSub(a, b)) < 8;
  const freePorts = () => {
    const out = [];
    for (const pt of parts)
      for (const q of mpPorts(pt))
        if (!linked.has(pt.id + ':' + q.id) && !(pt.prm.closed || []).includes(q.id)) out.push({ pt, q });
    return out;
  };
  for (const U of userPipes) {
    const ps = mpPorts(U);
    for (const u of ps) {
      const cand = freePorts().filter(x => x.pt !== U && near(x.q.p, u.p) && x.pt.prm.as !== 'tail');
      const hit = cand.find(x => x.pt.k !== 'pipe') || cand[0];
      if (hit && !linked.has(U.id + ':' + u.id)) {
        link(U, u.id, hit.pt, hit.q.id);
        linked.add(U.id + ':' + u.id);
        linked.add(hit.pt.id + ':' + hit.q.id);
      } else if (!linked.has(U.id + ':' + u.id)) {
        const onLine = userPipes.some(o => o !== U && o.prm.pts.slice(1, -1).some(v => near(v, u.p)));
        if (onLine) close(U, u.id);
      }
    }
  }
  // a side branch of a tee that nothing is attached to is blind
  for (const pt of parts) if (mpKind(pt).fam === 'tee3' && !linked.has(pt.id + ':c')) close(pt, 'c');
  // the cabinet
  if (c.cab === 'cab') {
    const f = mfCabFit(g);
    if (f)
      add(
        'cab',
        [(f.box[0] + f.box[1]) / 2, 0, (f.box[2] + f.box[3]) / 2 - f.rec.meta.h / 2],
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1]
        ],
        {
          sys: 'hvs',
          art: f.rec.art,
          door: c.door === 'closed' ? 'closed' : 'open'
        }
      );
    else
      add(
        'cab',
        [(g.xMin + g.xMax) / 2, 0, g.zMin - 60],
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1]
        ],
        {
          sys: 'hvs',
          art: null,
          door: c.door || 'open',
          fb: { w: g.xMax - g.xMin + 120, h: g.zMax - g.zMin + 140, d: g.yMax + 60 }
        }
      );
  }
  const out = { v: 2, type: c.type, mode: c.mode, preset: c.preset, ctrl: c.ctrl, z: c.z, dy: c.dy, parts, links };
  if (!out.preset) delete out.preset;
  return out;
}
/** Moves a node of the old format to parts (lossless: the 3D, the ports and the bill of materials stay). Returns true when it was migrated, false when it already is of version 2. */
export function mfMigrate(e) {
  if (e.cfg && e.cfg.v === 2) return false;
  e.cfg = mpFromLegacy(e);
  return true;
}
/** The determinant of the frame of a part (three directions). */
const mpDet = r =>
  r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
  r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
  r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
// nodes migrated before the fix have flat frames (the outlet chains): the handle and the branch are restored from the flow axis, so that rotate and mirror work
migrate.step(() => {
  for (const e of S.ents)
    if (e.type === 'fix' && e.kind === 'manifold' && e.cfg && e.cfg.v === 2)
      for (const pt of e.cfg.parts || [])
        if (pt.r && pt.r.length === 3 && Math.abs(mpDet(pt.r)) < 1e-3) {
          const [, br, tp] = mpFrame(pt.r[0]);
          pt.r = [pt.r[0], mpR6(br), mpR6(tp)];
        }
}, 56);
/**
 * Lays a template of the type (water / heat / ufh), the mode and the version out in the node: only the parts and the links are put, afterwards everything is
 * edited by hand. The height of the node is kept, the offset from the wall is the template's own (as of a fresh node of the type); a socket is added when the node needs power; auto — the outlets of a water node by the fixtures of the project.
 */
export function mpApplyTemplate(e, type, mode, preset, auto) {
  const old = e.cfg && e.cfg.v === 2 ? e.cfg : null;
  const t = mfTemplateCfg(type, mode, preset);
  if (old) {
    t.z = old.z;
    // the offset from the wall (and the stagger of the bars) is the template's own, as of a fresh node of this type: with a cabinet 32 mm, without 90 mm,
    // so a water template over a node made as heating / floor heating does not sink its parts into the wall
  }
  const tmp = { cfg: t };
  if (auto && type === 'water') mfAutoWater(tmp);
  const nc = mpFromLegacy(tmp);
  e.cfg = nc;
  mfEnsureSocket(e);
  return nc;
}
/** One undo step: pushUndo(), the change fn(c) of the configuration, changed(). fn returns the messages (or nothing); they are returned. */
export function mpDo(e, fn) {
  pushUndo();
  const msgs = fn(mfCfg(e)) || [];
  changed();
  return msgs;
}

/* ---- the parts as a set: the wrappers of the core of an assembly (blocks/assembly) with the kit of the collector node ---- */
/** A part of the node by id (or undefined). */
export const mpPart = asmPart;
/** The name of a part for messages. */
export const mpName = (c, id) => {
  const p = mpPart(c, id);
  return p ? `${mpKind(p).s} ${(PSYS[p.prm.sys] || PSYS.hvs).n}` : '?';
};
/** The link that holds a port { part, port }, or undefined. */
export const mpLinkOf = asmLinkOf;
/** The ids of the parts connected to the part id through links (with it), for «select connected». */
export const mpGroup = asmGroup;
/** Drops the links whose ports no longer meet (distance over tol, mm) or whose part is gone; returns the messages about the torn ones. */
export const mpFixLinks = (c, tol) => asmFixLinks(MP_KIT, c, tol);
/** Applies a map { pt (point → point), vec (vector → vector) } to a part: its place, its frame and its own points (pipes, the wall place of a tank). */
export const mpXf = (pt, f) => asmXf(MP_KIT, pt, f);
/** Moves the parts ids by the vector d (mm); the links to the parts left behind are cut. Returns messages. */
export const mpMove = (c, ids, d) => asmMove(MP_KIT, c, ids, d);
/** Copies the parts ids (with the links between them) shifted by d; returns the new ids. */
export const mpCopy = (c, ids, d) => asmCopy(MP_KIT, c, ids, d);
/** Rotates the parts ids about the axis (a unit vector) through the point pivot (the centre of the selection by default) by deg degrees; cuts the torn links. */
export const mpRotate = (c, ids, axis, deg, pivot) => asmRotate(MP_KIT, c, ids, axis, deg, pivot);
/** Mirrors the parts ids (all when empty) about the plane x = the centre of the selection (left ↔ right of the node). */
export const mpMirror = (c, ids) => asmMirror(MP_KIT, c, ids);
/** Deletes the parts ids and their links; the neighbours stay where they are. */
export const mpDelete = asmDelete;
/** Cuts the link at the port ref { part, port }; returns true when there was one. */
export const mpDisconnect = asmDisconnect;
/**
 * Joins the port A (of a part that moves) to the port B: the part A turns so that the ports meet head to head (coaxial, facing each other) and moves; its other
 * links are cut when they no longer hold. Returns { ok, msgs } (ok false with the reason in msgs when the ports are busy or on one part).
 */
export const mpConnect = (c, A, B) => asmConnect(MP_KIT, c, A, B);
/**
 * Puts a new part of the kind joined to the free port ref: the part takes the system (and the thread) of the port and meets it with its port number
 * portIdx (Tab in the editor takes the next one). Returns the part (or null when the target is busy).
 */
export const mpInsertAt = (c, kind, ref, portIdx, prm) => asmInsertAt(MP_KIT, c, kind, ref, portIdx, prm);
/** Puts a new part of the kind at a point (free in space) with the frame r; returns it. */
export const mpInsertFree = (c, kind, p, r, prm, sys) => asmInsertFree(MP_KIT, c, kind, p, r, prm, sys);
/**
 * A pipe by the points pts (orthogonal runs): a part «pipe» of the Ø d in the system sys; its ends are joined to the ports a / b (refs, or null) when they are
 * free and meet the ends. Returns the part.
 */
export const mpAddPipe = (c, pts, sys, d, a, b) => asmAddPipe(MP_KIT, c, pts, sys, d, a, b);
