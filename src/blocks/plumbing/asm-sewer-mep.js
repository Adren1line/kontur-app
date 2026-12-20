/**
 * blocks/plumbing/asm-sewer-mep
 *
 * What the sewer POLO-KAL NG gives to the MEP mode (blocks/mep) besides its parts (asm-sewer.js): the fasteners set by hand — a clamp POLO-CLIP of the
 * library at a point of a pipe with the rod to the nearest wall or slab (clamp-fix.js: clampSurface, the same fixing as the auto route), its turn about the
 * pipe and the move of its point on the wall, the offer of the clamps by the step of the manual of Poloplast (sewer-fit.js: sfitClampStep, 7.2.1, p. 47);
 * the direction of the flow in a piece and the checks of a gravity sewer (the slope against the flow, the slope under the least one, a socket that looks
 * along the flow); the kind and the direction of the ports of the fixtures and of the riser an assembly docks with; the auto route as parts of an assembly
 * (sfitAsmParts) — «open the auto route in the MEP mode».
 *
 * A fastener is a part of the kind 'clamp' without ports: p — the point on the axis of the pipe, r — [the axis of the pipe, the direction to the surface,
 * their cross product], prm: { host (the id of the pipe), s (mm from the end a of the pipe), d, clip ('m8' | 'm10' | 'hs'), rec, kind ('wall' | 'ceil' | 'far'
 * | 'floor'), t (the axis → the surface, mm), rod, direct, thr, man (the direction is set by hand) }. Its two points are p and p + r[1] · t.
 */
import { visible } from '../../core/document.js';
import { query } from '../../core/query.js';
import { asmDockNear, asmJointOf, asmLibAxes, asmLinkOf, asmPart, asmPortsW, asmW } from '../assembly/index.js';
import { wallAxisHit } from '../building/index.js';
import { libModelReady } from '../catalog/index.js';
import { LP } from '../routing/index.js';
import { SEW_SLOPE_SRC, sewSlopeMin } from './asm-sewer-sim.js';
import { clampRay, clampRodRows, clampSurface, clampTop, drawClampRod } from './clamp-fix.js';
import { pipeClampFix } from './pipe-network.js';
import { pkRow, pkSockRec, sfitAsmParts, sfitClampStep, sfitClipRec, sfitDrawClamps } from './sewer-fit.js';

/** A pipe of the series for the functions of the auto route: { sser, d, sclip }. */
const pkmPipe = (d, clip) => ({ sser: 'polokal', d, sclip: clip || 'm8', sfix: 'rod' });
/** The point A moved along d by s. */
const pkmAt = (A, d, s) => [A[0] + d[0] * s, A[1] + d[1] * s, A[2] + d[2] * s];
/** The cross product of two 3D vectors. */
const pkmX = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A 3D vector of the unit length. */
const pkmU = v => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** The direction v of the level in the axes of the assembly (W — asmW). */
const pkmInvVec = (W, v) => {
  const o = W.inv([0, 0, 0]),
    q = W.inv(v);
  return [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
};
/** Is the part a fastener of this module. */
export const pkmIsClamp = pt => !!pt && pt.k === 'clamp';

/**
 * Finds the surface of the clamp pt of the assembly e again and writes its fixing: the place on the pipe by prm.s, the direction to the nearest wall or
 * slab (clampSurface) — or along the direction set by hand (prm.man) to the first surface it meets (clampRay). Returns false when the pipe of the clamp is gone.
 */
function pkmClampSeat(e, pt) {
  const host = asmPart(e, pt.prm.host);
  if (!host || host.prm.len == null) return false;
  const u = host.r[2],
    W = asmW(e);
  const s = Math.max(15, Math.min(host.prm.len - 15, pt.prm.s));
  pt.prm.s = s;
  pt.p = pkmAt(host.p, u, s);
  const pw = W.pt(pt.p),
    uw = W.vec(u);
  const top = clampTop(pt.prm.d, { ser: 'polokal', clip: pt.prm.clip });
  let dir, t, kind;
  if (pt.prm.man) {
    // the direction set by hand stays across the pipe
    const d0 = pt.r[1],
      al = d0[0] * u[0] + d0[1] * u[1] + d0[2] * u[2];
    dir = pkmU([d0[0] - u[0] * al, d0[1] - u[1] * al, d0[2] - u[2] * al]);
    const h = clampRay(pw, W.vec(dir));
    t = h.t;
    kind = h.kind;
  } else {
    const f = clampSurface(pw, uw, pt.prm.d, { top, mode: 'auto' });
    kind = f.kind === 'far' || f.kind === 'none' || f.kind === 'floor' ? f.kind : f.fixKind || f.kind;
    t = f.t;
    dir = pkmInvVec(W, f.dir);
    // the direction of the fixing across the pipe (a sloped pipe under a slab: the rod stays vertical within the slope)
    const al = dir[0] * u[0] + dir[1] * u[1] + dir[2] * u[2];
    dir = pkmU([dir[0] - u[0] * al, dir[1] - u[1] * al, dir[2] - u[2] * al]);
  }
  const fixed = kind === 'wall' || kind === 'ceil';
  const rod = fixed && isFinite(t) ? Math.max(0, t - top) : 0;
  Object.assign(pt.prm, {
    kind,
    t: fixed && isFinite(t) ? Math.round(t * 10) / 10 : 0,
    rod: Math.round(rod * 10) / 10,
    direct: fixed && rod < 20,
    thr: pt.prm.clip === 'm10' ? 'M10' : 'M8'
  });
  pt.r = [u.slice(), dir, pkmX(u, dir)];
  return true;
}
/**
 * A clamp on the pipe hostId of the assembly e at s mm from its end a (not yet in the assembly): the clamp of the series for the DN of the pipe, fixed to
 * the nearest wall or slab. o: { clip, wall (a point of the surface in the axes of the assembly: the clamp looks to it) }.
 * Returns { part } or { err }.
 */
export function pkmClampAt(kit, e, hostId, s, o = {}) {
  const host = asmPart(e, hostId);
  if (!host || host.prm.len == null) return { err: 'Крепление ставится на трубу: укажите точку на трубе' };
  const d = host.prm.d;
  const rec = sfitClipRec(pkmPipe(d, o.clip));
  if (!rec) return { err: `В серии нет хомута для DN${d}` };
  const pt = {
    id: kit.id(),
    k: 'clamp',
    p: host.p.slice(),
    r: [host.r[2].slice(), [0, 0, 1], [0, 1, 0]],
    prm: { sys: 'k', host: hostId, s, d, clip: o.clip || 'm8', rec: rec.id }
  };
  if (o.wall) {
    const p = pkmAt(host.p, host.r[2], s);
    pt.r[1] = pkmU([o.wall[0] - p[0], o.wall[1] - p[1], o.wall[2] - p[2]]);
    pt.prm.man = true;
  }
  pkmClampSeat(e, pt);
  return { part: pt };
}
/** Turns the clamp id of the assembly e about its pipe by deg degrees: the direction is then set by hand, the rod goes to the surface it meets. */
export function pkmClampTurn(e, id, deg) {
  const pt = asmPart(e, id);
  if (!pkmIsClamp(pt)) return false;
  const u = pt.r[0],
    d = pt.r[1],
    a = (deg * Math.PI) / 180;
  const c = Math.cos(a),
    s = Math.sin(a),
    x = pkmX(u, d);
  pt.r[1] = pkmU([d[0] * c + x[0] * s, d[1] * c + x[1] * s, d[2] * c + x[2] * s]);
  pt.prm.man = true;
  return pkmClampSeat(e, pt);
}
/** Moves the point of the clamp id on the wall to the point w (the axes of the assembly): the clamp looks to it; null — back to the nearest surface. */
export function pkmClampWall(e, id, w) {
  const pt = asmPart(e, id);
  if (!pkmIsClamp(pt)) return false;
  if (!w) delete pt.prm.man;
  else {
    pt.r[1] = pkmU([w[0] - pt.p[0], w[1] - pt.p[1], w[2] - pt.p[2]]);
    pt.prm.man = true;
  }
  return pkmClampSeat(e, pt);
}
/** After the pipes of the assembly e changed: the clamps follow their pipes and find their surfaces again; the clamps of the deleted pipes go away. */
export function pkmSettle(e) {
  const gone = new Set();
  for (const pt of e.parts) if (pkmIsClamp(pt) && !pkmClampSeat(e, pt)) gone.add(pt.id);
  if (gone.size) e.parts = e.parts.filter(pt => !gone.has(pt.id));
}
/** The straight chains of the pipes of the assembly: [[{ pt, s0 (the start of the pipe along the chain) }], …] — the pieces joined end to end on one line. */
function pkmChains(kit, e) {
  const runs = e.parts.filter(pt => pt.k === 'run');
  const next = new Map(),
    hasPrev = new Set();
  for (const pt of runs) {
    const l = asmLinkOf(e, { part: pt.id, port: 'b' });
    if (!l) continue;
    const o = l.a.part === pt.id ? l.b : l.a;
    const n = asmPart(e, o.part);
    if (!n || n.k !== 'run' || o.port !== 'a') continue;
    if (n.r[2][0] * pt.r[2][0] + n.r[2][1] * pt.r[2][1] + n.r[2][2] * pt.r[2][2] < 0.999) continue;
    next.set(pt.id, n);
    hasPrev.add(n.id);
  }
  const out = [];
  for (const pt of runs) {
    if (hasPrev.has(pt.id)) continue;
    const ch = [];
    let s0 = 0;
    for (let c = pt; c; c = next.get(c.id)) {
      ch.push({ pt: c, s0 });
      const ps = kit.ports(c);
      s0 += Math.hypot(...[0, 1, 2].map(i => ps[1].p[i] - ps[0].p[i]));
    }
    out.push(ch);
  }
  return out;
}
/**
 * The clamps the manual asks for where there are none yet: along every straight chain of pipes the clamps stand evenly with the spacing not over the step
 * of the manual of Poloplast for the DN (horizontal / vertical), on the pipe and not on a socket. Returns the parts (not in the assembly: the mode shows them
 * as ghosts until confirmed) and the step: { parts, steps: [{ d, vert, step }], none (a DN without a step in the manual) }.
 */
export function pkmClampOffer(kit, e, o = {}) {
  const parts = [],
    steps = [],
    none = [];
  for (const ch of pkmChains(kit, e)) {
    const d = ch[0].pt.prm.d,
      vert = Math.abs(ch[0].pt.r[2][2]) >= 0.7;
    const step = sfitClampStep(pkmPipe(d), vert);
    if (!step) {
      if (!none.includes(d)) none.push(d);
      continue;
    }
    if (!steps.some(x => x.d === d && x.vert === vert)) steps.push({ d, vert, step });
    const last = ch[ch.length - 1];
    const L = last.s0 + last.pt.prm.len;
    if (L < 150) continue;
    const n = Math.max(1, Math.ceil(L / step));
    const have = [];
    for (const x of ch) for (const c of e.parts) if (pkmIsClamp(c) && c.prm.host === x.pt.id) have.push(x.s0 + c.prm.s);
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) * L) / n;
      if (have.some(h => Math.abs(h - s) < step * 0.45)) continue;
      // the piece the place falls on; a place on a socket goes back onto the pipe
      let x = ch[0];
      for (const y of ch) if (y.s0 <= s) x = y;
      const r = pkmClampAt(kit, e, x.pt.id, Math.min(s - x.s0, x.pt.prm.len - 25), o);
      if (r.part && r.part.prm.kind !== 'floor' && r.part.prm.kind !== 'none') parts.push(r.part);
    }
  }
  return { parts, steps, none };
}
/** The fixing of a clamp as an item of the auto route (pipeClampFix) in the axes of the assembly, for the 3D of the rod and its specification rows. */
const pkmItem = pt => ({
  kind: pt.prm.kind,
  dir: pt.r[1],
  t: pt.prm.t,
  rod: pt.prm.rod,
  direct: pt.prm.direct,
  thr: pt.prm.thr
});
/** The 3D of a clamp into the mesh builder (the axes of the assembly): the model POLO-CLIP with its rod; a ring while the file is not loaded. */
export function pkmClampBuild(pt, mb, o = {}) {
  const e = pkmPipe(pt.prm.d, pt.prm.clip),
    it = pkmItem(pt);
  mb.tag(o.tag || '');
  if (!sfitDrawClamps(e, mb, null, [0], () => ({ p: pt.p, u: pt.r[0] }), null, [it])) {
    mb.tube(pkmAt(pt.p, pt.r[0], -9), pkmAt(pt.p, pt.r[0], 9), pt.prm.d / 2 + 6, '#5d646b', 20);
    drawClampRod(mb, pt.p, it, clampTop(pt.prm.d, { ser: 'polokal', clip: pt.prm.clip }));
  }
  mb.tag('');
}
/** The readiness of the model of a clamp (the 3D is rebuilt when the file arrives). */
export const pkmClampReady = pt => [libModelReady(pt.prm.rec) ? 1 : 2, pt.prm.kind, pt.prm.t];
/** The specification row of a clamp: the row of the clamps of the auto route (sfitFixRows: «Poloplast POLO-KAL NG <art> …»). */
export function pkmClampSpec(pt) {
  const rec = sfitClipRec(pkmPipe(pt.prm.d, pt.prm.clip));
  return rec ? [{ key: 'pkclip' + rec.art, name: pkRow(rec), u: 'шт', q: 1 }] : [];
}
/** The rows of the rods, the hanger bolts and the anchors of all the clamps of the assembly e (the rods are cut together, as in the auto route). */
export const pkmRodRows = e => clampRodRows(e.parts.filter(pkmIsClamp).map(pkmItem));

/* ---- the flow and the checks of a gravity sewer ---- */
/** The flow in a piece of a pipe: it enters at the socket and leaves at the plain end (the socket looks against the flow): [from, to] port ids. */
export const pkmFlow = pt => (pt.k === 'run' ? ['b', 'a'] : null);
/** What a piece may fall by less than the least slope (a fraction): the play of the fittings of the series, the same in the checks of the pipes. */
export const SEW_SLOPE_TOL = 0.0005;
/** The least slope of a horizontal pipe of DN d: the rule 1/d of СП 30.13330.2020, 19.1 (sewSlopeMin — the same one the simulation takes). */
export const pkmSlopeMin = d => sewSlopeMin(d) || 0;
/** The caption of a piece of a pipe on the plan: «Ø110 · i 0,02» (the slope of a horizontal piece along the flow), «Ø110» for a vertical one. */
export function pkmCaption(pt) {
  if (pt.k !== 'run') return '';
  const z = pt.r[2],
    hl = Math.hypot(z[0], z[1]);
  if (hl < 0.5) return `Ø${pt.prm.d}`;
  const i = Math.round((z[2] / hl) * 1000) / 1000;
  return `Ø${pt.prm.d} · i ${String(i).replace('.', ',')}`;
}
/** A number as a slope in mm per m. */
const pkmMm = i => String(Math.round(i * 10000) / 10).replace('.', ',');
/**
 * The checks of a gravity sewer over the assembly e: a horizontal piece that rises by the flow (a back slope), a slope under the least one for the DN, a
 * vertical piece with its socket down, a joint where the socket looks along the flow (by the way to the riser the assembly is docked with).
 * Returns [{ sev, msg, part }].
 */
export function pkmChecks(kit, e) {
  const out = [],
    seen = new Set();
  for (const pt of e.parts) {
    if (pt.k !== 'run') continue;
    const z = pt.r[2],
      L = pt.prm.len || 0;
    const hl = Math.hypot(z[0], z[1]) * L,
      dz = z[2] * L; // from the plain end up to the socket
    const nm = `Труба DN${pt.prm.d}`;
    if (hl < L * 0.5) {
      if (dz < 0) {
        out.push({
          sev: 'warn',
          msg: `${nm}: раструб смотрит вниз — по ходу стока; разверните трубу раструбом вверх`,
          part: pt.id
        });
        seen.add(pt.id);
      }
      continue;
    }
    const i = dz / hl,
      mn = pkmSlopeMin(pt.prm.d);
    if (i < -SEW_SLOPE_TOL) {
      out.push({
        sev: 'bad',
        msg: `${nm}: контруклон ${pkmMm(-i)} мм/м — участок поднимается по ходу стока (раструб ниже гладкого конца)`,
        part: pt.id
      });
      seen.add(pt.id);
    } else if (i < mn - SEW_SLOPE_TOL)
      out.push({
        sev: 'warn',
        msg: `${nm}: уклон ${pkmMm(i)} мм/м меньше наименьшего ${pkmMm(mn)} мм/м (1/D; ${SEW_SLOPE_SRC.split(';')[0]})`,
        part: pt.id
      });
  }
  // by the way to the riser: from the part docked with a socket of another element, joint by joint
  const sinks = [];
  for (const x of e.ext || []) {
    const pt = asmPart(e, x.part);
    const q = pt ? kit.ports(pt).find(p => p.id === x.port) : null;
    if (q && q.kind === 'spig') sinks.push(x.part);
  }
  const done = new Set(sinks);
  let wave = sinks.slice();
  while (wave.length) {
    const nx = [];
    for (const id of wave) {
      const pt = asmPart(e, id);
      for (const q of kit.ports(pt)) {
        const l = asmLinkOf(e, { part: id, port: q.id });
        if (!l) continue;
        const o = l.a.part === id && l.a.port === q.id ? l.b : l.a;
        if (done.has(o.part)) continue;
        done.add(o.part);
        nx.push(o.part);
        const op = asmPart(e, o.part),
          oq = op ? kit.ports(op).find(p => p.id === o.port) : null;
        // the flow comes from the far part: it must go with its plain end into the socket of the near one
        if (oq && q.kind === 'spig' && oq.kind === 'sock' && !seen.has(o.part) && asmJointOf(q, oq).st === 'ok') {
          seen.add(o.part);
          out.push({
            sev: 'warn',
            msg: `${kit.name(e, op)}: раструб смотрит по ходу стока — разверните деталь раструбом против потока`,
            part: o.part
          });
        }
      }
    }
    wave = nx;
  }
  return out;
}
/** The kind and the direction of a sewer port of another element the assembly docks with: a riser takes a plain end into its socket, a fixture gives its outlet. */
export function pkmXPort(w) {
  const f = w.fix;
  // the old riser (a fixture) or the riser assembly (asm-riser.js): the line flows into it
  const riser = (!!f && f.kind === 'riserK') || (!!w.inst && w.inst.view === 'riser');
  let dir = w.dirW || (w.inst ? w.dir : null);
  if ((!dir || Math.hypot(...dir) < 1e-6) && f && f.p) {
    const v = [w.p.x - f.p.x, w.p.y - f.p.y, 0];
    // off the origin of the element — outward from it (the tee of a riser); at the origin: an outlet over the floor goes back into the wall the
    // fixture stands at (its own −y), an outlet in the floor goes down
    const o = LP(f, 0, 0),
      b = LP(f, 0, -1);
    dir = Math.hypot(...v) > 1 ? pkmU(v) : (w.z || 0) - (f.z || 0) > 30 ? [b.x - o.x, b.y - o.y, 0] : [0, 0, -1];
  }
  return { conn: w.conn || (riser ? 'sock' : 'spig'), dir: dir || [0, 0, -1], sink: riser };
}

/* ---- the auto route as an assembly ---- */
/** By how much a fitting of the auto route is pushed home into the fitting it is joined with directly, mm (the play of a socket joint of the route). */
const PKM_PUSH = 12;
/**
 * Fills the assembly a (new, its place is set) with the parts of the auto route — the pipes `pipes` of the series (sfitAsmParts): every piece and every
 * fitting becomes a part at its place, the ports that meet are linked, the ends that stand on the ports of the fixtures and of the riser are docked.
 * Returns { parts, links, docks, open (free ports left) }.
 */
export function pkmFromAuto(kit, a, pipes) {
  const W = asmW(a);
  for (const e of pipes) pkmPutItems(kit, a, sfitAsmParts(e), e.d, W);
  pkmSeat(kit, a);
  return pkmFromAutoEnd(kit, a, pipes, W);
}
/**
 * Puts the items of a layout as parts of the assembly a: a fitting { rec, xf (model → level) } becomes a part 'lib', a piece { run: { a, z, len, sock,
 * stock, cut } } — a part 'run' of DN d. W — the map of the axes of the assembly (asmW; null — the items are already in its axes); an item with `id`
 * keeps it (the riser gives its parts the ids of its tees: the dockings of the branches survive a rebuild).
 * @param {object} kit  the kit of the series
 * @param {object} a  the assembly
 * @param {Array<object>} items  the items (sfitAsmParts, the layout of the riser)
 * @param {number} d  the DN of the pieces
 * @param {object|null} W  the map of the axes (asmW) or null
 */
export function pkmPutItems(kit, a, items, d, W) {
  const inv = W ? W.inv : q => q.slice();
  const invV = W ? v => pkmInvVec(W, v) : v => v.slice();
  for (const x of items) {
    if (x.rec) {
      const p = inv(x.xf(0, 0, 0));
      const ax = v => {
        const q = inv(x.xf(...v));
        return pkmU([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
      };
      a.parts.push({
        id: x.id || kit.id(),
        k: 'lib',
        p,
        r: [ax([1, 0, 0]), ax([0, 1, 0]), ax([0, 0, 1])],
        prm: { sys: 'k', rec: x.rec }
      });
    } else {
      const z = invV(x.run.z);
      const side = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const r0 = pkmU(pkmX(side, z));
      const sk = x.run.sock ? pkSockRec(d) : null;
      a.parts.push({
        id: x.id || kit.id(),
        k: 'run',
        p: inv(x.run.a),
        r: [r0, pkmX(z, r0), z],
        prm: {
          sys: 'k',
          d,
          len: Math.round(x.run.len * 10) / 10,
          ...(sk ? { sock: sk.id } : {}),
          stock: x.run.stock || undefined,
          cut: x.run.cut
        }
      });
    }
  }
}
/**
 * Brings the parts of the assembly a laid out by pkmPutItems together as they are mounted: a fitting joined to another one directly is pushed home, the
 * end of a pipe is taken to the port it meets, the ports that meet head to head are linked.
 */
export function pkmSeat(kit, a) {
  // Two fittings the auto route joins directly (a run shorter than a socket holds no pipe: sfitRunPieces) stand a few millimetres apart or into one
  // another — the legs of the route are not cut to the fittings: the fitting with fewer ports is pushed home along the joint, as it is mounted. A
  // fitting that already stands exactly in another one (the elbows of one bend) stays.
  {
    const fp = a.parts.filter(pt => pt.k !== 'run').flatMap(pt => kit.ports(pt).map(q => ({ pt, q })));
    const gapOf = (A, B) => Math.hypot(A.q.p[0] - B.q.p[0], A.q.p[1] - B.q.p[1], A.q.p[2] - B.q.p[2]);
    const face = (A, B) => A.q.d[0] * B.q.d[0] + A.q.d[1] * B.q.d[1] + A.q.d[2] * B.q.d[2] < -0.97;
    const seated = pt => fp.some(A => A.pt === pt && fp.some(B => B.pt !== pt && face(A, B) && gapOf(A, B) < 0.05));
    const cand = [];
    for (let x = 0; x < fp.length; x++)
      for (let y = x + 1; y < fp.length; y++) {
        const A = fp[x],
          B = fp[y];
        if (A.pt === B.pt || !face(A, B) || A.q.kind === B.q.kind) continue;
        const g = gapOf(A, B);
        if (g >= 0.05 && g <= PKM_PUSH) cand.push({ A, B, g });
      }
    cand.sort((p, q) => p.g - q.g);
    const done = new Set();
    for (const { A, B } of cand) {
      if (done.has(A.pt) || done.has(B.pt)) continue;
      const na = kit.ports(A.pt).length,
        nb = kit.ports(B.pt).length;
      const [M, F] = na <= nb ? [A, B] : [B, A];
      if (seated(M.pt)) continue;
      // the ports as they stand now (an earlier push may have moved the part)
      const pm = kit.ports(M.pt).find(q => q.id === M.q.id).p,
        pf = kit.ports(F.pt).find(q => q.id === F.q.id).p;
      M.pt.p = [0, 1, 2].map(k => M.pt.p[k] + pf[k] - pm[k]);
      done.add(M.pt);
      done.add(F.pt);
    }
  }
  // Two ports of a joint do not stand exactly on one another (the auto route draws a socket over a plain end by another depth, an elbow of 87,5° on
  // an outlet leaves a few millimetres aside): the pipe of the joint is taken longer or shorter and aimed so that its end stands on the other port,
  // as it is mounted. The nearest pairs first; an end of a pipe is moved once.
  const pairs = [];
  const ports0 = a.parts.flatMap(pt => kit.ports(pt).map(q => ({ pt, id: q.id, q })));
  for (let x = 0; x < ports0.length; x++)
    for (let y = x + 1; y < ports0.length; y++) {
      const A = ports0[x],
        B = ports0[y];
      if (A.pt === B.pt || (A.pt.k !== 'run' && B.pt.k !== 'run')) continue;
      if (A.q.d[0] * B.q.d[0] + A.q.d[1] * B.q.d[1] + A.q.d[2] * B.q.d[2] > -0.97) continue;
      const g = Math.hypot(A.q.p[0] - B.q.p[0], A.q.p[1] - B.q.p[1], A.q.p[2] - B.q.p[2]);
      if (g <= 45) pairs.push({ A, B, g });
    }
  pairs.sort((p, q) => p.g - q.g);
  const moved = new Set(),
    taken = new Set();
  for (const { A, B, g } of pairs) {
    const ka = A.pt.id + ':' + A.id,
      kb = B.pt.id + ':' + B.id;
    if (taken.has(ka) || taken.has(kb)) continue;
    taken.add(ka);
    taken.add(kb);
    if (g < 0.05) continue;
    // the end of a pipe goes to the port of the other part (a fitting stays; of two pipes the first one moves)
    const [M, F] = A.pt.k === 'run' && !moved.has(ka) ? [A, B] : [B, A];
    // a stub shorter than its own socket (the auto route draws only the socket of such a piece) is left where it is
    if (M.pt.k !== 'run' || M.pt.prm.len < 5) continue;
    const pt = M.pt,
      target = kit.ports(F.pt).find(q => q.id === F.id).p;
    const far = M.id === 'a' ? kit.ports(pt).find(q => q.id === 'b').p : pt.p;
    // the end b of a pipe with a socket stands beyond its length by the seat of the socket
    const ext =
      M.id === 'a'
        ? 0
        : Math.hypot(...[0, 1, 2].map(k => kit.ports(pt).find(q => q.id === 'b').p[k] - pt.p[k])) - pt.prm.len;
    const extA = M.id === 'a' ? Math.hypot(...[0, 1, 2].map(k => far[k] - pt.p[k])) - pt.prm.len : 0;
    const v =
      M.id === 'a'
        ? [far[0] - target[0], far[1] - target[1], far[2] - target[2]]
        : [target[0] - far[0], target[1] - far[1], target[2] - far[2]];
    const L = Math.hypot(...v);
    if (L - ext - extA < 10) continue;
    const z = pkmU(v);
    const side = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const r0 = pkmU(pkmX(side, z));
    if (M.id === 'a') pt.p = target.slice();
    pt.r = [r0, pkmX(z, r0), z];
    pt.prm.len = Math.round((L - ext - extA) * 100) / 100;
    moved.add(pt.id + ':' + M.id);
  }
  // the ports that meet head to head are linked
  const free = [];
  for (const pt of a.parts) for (const q of kit.ports(pt)) free.push({ part: pt.id, q, used: false });
  for (let i = 0; i < free.length; i++) {
    const A = free[i];
    if (A.used) continue;
    for (let j = i + 1; j < free.length; j++) {
      const B = free[j];
      if (B.used || B.part === A.part) continue;
      if (Math.hypot(A.q.p[0] - B.q.p[0], A.q.p[1] - B.q.p[1], A.q.p[2] - B.q.p[2]) > 1.5) continue;
      if (A.q.d[0] * B.q.d[0] + A.q.d[1] * B.q.d[1] + A.q.d[2] * B.q.d[2] > -0.9) continue;
      a.links.push({ a: { part: A.part, port: A.q.id }, b: { part: B.part, port: B.q.id } });
      A.used = B.used = true;
      break;
    }
  }
}
/** The end of pkmFromAuto: the clamps of the auto route and the dockings. */
function pkmFromAutoEnd(kit, a, pipes, W) {
  // the clamps of the auto route become fasteners on the pipes they stand on (the same fixing: clampSurface)
  let clamps = 0;
  for (const e of pipes) {
    let fx = [];
    try {
      fx = pipeClampFix(e);
    } catch (err) {
      fx = [];
    }
    for (const c of fx) {
      const cp = W.inv(c.p);
      let host = null,
        hs = 0,
        hd = 12;
      for (const pt of a.parts) {
        if (pt.k !== 'run' || pt.prm.d !== e.d) continue;
        const v = [cp[0] - pt.p[0], cp[1] - pt.p[1], cp[2] - pt.p[2]],
          z = pt.r[2];
        const t = v[0] * z[0] + v[1] * z[1] + v[2] * z[2];
        if (t < -5 || t > pt.prm.len + 5) continue;
        const off = Math.hypot(v[0] - z[0] * t, v[1] - z[1] * t, v[2] - z[2] * t);
        if (off < hd) {
          hd = off;
          host = pt;
          hs = t;
        }
      }
      if (!host) continue;
      const r = pkmClampAt(kit, a, host.id, hs, { clip: e.sclip || 'm8' });
      if (r.part) {
        a.parts.push(r.part);
        clamps++;
      }
    }
  }
  let docks = 0;
  for (const q of asmPortsW(a)) if (q.free && asmDockNear(a, { part: q.part, port: q.id }, 40).ok) docks++;
  return { parts: a.parts.length, links: a.links.length, docks, clamps, open: asmPortsW(a).filter(q => q.free).length };
}
/** The hole in a wall is this much larger than a pipe of an assembly, mm on the diameter (as for a pipe of the auto route: pipe-wall-pass.js). */
const PKM_PASS_GAP = 10;
/**
 * The passes of the pipes of the assembly e through the walls of the level (the format of XT.wallPass, core/xt.js): one for every crossing of the axis
 * of a piece of a pipe with the centre surface of a wall within its height; a vertical piece makes none (it goes along the wall).
 * @param {object} kit the kit of the series
 * @param {object} e assembly
 * @returns {Array<{wall:object, p:number[], d:number[], n:number[], r:number}>}
 */
export function pkmWallPasses(kit, e) {
  const out = [];
  const W = asmW(e);
  const runs = [];
  for (const pt of e.parts || []) {
    if (pt.k !== 'run') continue;
    for (const x of asmLibAxes(kit, pt)) runs.push({ a: W.pt(x.a), b: W.pt(x.b), d: x.d });
  }
  if (!runs.length) return out;
  for (const w of query('wall')) {
    if (!visible(w) || !w.a || !w.b) continue;
    const w0 = +w.z || 0,
      w1 = w0 + (+w.h || 0);
    for (const s of runs) {
      const A = s.a,
        B = s.b;
      const lh = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (lh < 1 || Math.abs(B[2] - A[2]) > lh * 1.75) continue;
      const hit = wallAxisHit(w, A, B);
      if (!hit || hit.z <= w0 || hit.z >= w1) continue;
      const r = (s.d + PKM_PASS_GAP) / 2;
      if (out.some(x => x.wall === w && Math.hypot(x.p[0] - hit.p.x, x.p[1] - hit.p.y, x.p[2] - hit.z) < 2 * r))
        continue;
      const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      out.push({
        wall: w,
        p: [hit.p.x, hit.p.y, hit.z],
        d: [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l],
        n: hit.n,
        r
      });
    }
  }
  return out;
}
/** The axes of a part for the plan and the bodies: a fastener has none. */
export const pkmAxes = (kit, pt) => (pkmIsClamp(pt) ? [] : asmLibAxes(kit, pt));
