/**
 * blocks/mep/mepm-core
 *
 * The state of the MEP mode and its operations over the assembly being edited (no DOM, no 3D): the mode is a state of the main 3D scene, not a part of
 * the document — { on, asm (the id of the assembly), sysId, show, scope, ro (a phone: view only), port (the active port) }. The operations here are what the
 * mode adds to the core of an assembly (blocks/assembly): the choice of the port of a new part by the rules of the joints with the reason of a refusal, the
 * start of an assembly from the port of a fixture or of a riser, the turn of a part about its joined port, the slope of a horizontal piece, the deletion with
 * the fasteners of the deleted pipes, the settings of a part for the panel. Everything that depends on the series is asked of the record of the system
 * (asmSys): palette, family, flow, slopeMin, clampAt, settle.
 */
import { S, visible } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { query } from '../../core/query.js';
import {
  asmAdd,
  asmAim,
  asmChain,
  asmDelete,
  asmDockNear,
  asmDocks,
  asmJointOf,
  asmLinkOf,
  asmMate,
  asmPart,
  asmPortsW,
  asmRecOf,
  asmRotate,
  asmSys,
  asmTail,
  asmW
} from '../assembly/index.js';
import { byId } from '../building/index.js';
import { entPorts } from '../routing/index.js';

/** The state of the MEP mode (not a part of the document). */
export const MEPM = {
  on: false,
  /** the id of the assembly being edited (null — none yet: the first part starts one) */
  asm: null,
  sysId: 'polokal',
  /** what is shown: 'sys' | 'fix' | 'all' | 'str' */
  show: 'fix',
  /** the cut of the view: 'room' | 'level' | 'house' */
  scope: 'level',
  /** view only (a phone): no palette, no editing */
  ro: false,
  /** the active port { part, port } a new part goes to */
  port: null,
  /** the turn of the part being inserted about the axis of the port, degrees */
  ang: 0,
  /** the slope of a line drawn free, mm per m */
  slope: 20,
  /** the DN of the palette */
  dn: 50,
  /**
   * the working plane of the editor: 'floor' (horizontal through the point of the base, the floor at first) or a vertical plane in the level —
   * { k: 'wall' | 'riser' | 'free', n: [nx, ny, 0] (the unit normal), o: [x, y, z] (a point of it), n0 (its name) }; wpPick — the plane being
   * picked ('wall' — a click on a wall, 'free' — two clicks on the floor: wpA is the first one)
   */
  wp: 'floor',
  wpPick: null,
  wpA: null,
  /** the options of a new riser of the command «Стояк» (blocks/plumbing/asm-riser.js: rsAddLevels) */
  rs: { foot: '', head: '', rev: 1000, tees: [{ z: 300, dn: 110, ang: 45, dir: 'front' }] },
  /** the fasteners offered by the step (ghosts until confirmed) */
  offer: null,
  /** what the view was before the mode (restored on exit) */
  saved: null,
  /** the state of the common editor (asmEditor): selection, command, ports … */
  ed: {
    sel: [],
    tool: null,
    snap: 5,
    plane: 'floor',
    ortho: false,
    rot: 0,
    tab: 0,
    lock: null,
    hov: null,
    cur: null,
    ports: [],
    ghost: null
  }
};
/** An empty configuration: what the editor works on while there is no assembly yet. */
const MEPM_BLANK = { parts: [], links: [] };

/** The assembly being edited (re-read by id: undo replaces the elements), or null. */
export function mepmAsm() {
  const e = MEPM.asm != null ? byId(MEPM.asm) : null;
  return e && e.parts && e.links ? e : null;
}
/** The record of the system of the mode (asmSys). */
export const mepmSys = () => asmSys((mepmAsm() || {}).sys || MEPM.sysId);
/** The configuration being edited: the assembly, or an empty one while there is none. */
export const mepmCfg = () => mepmAsm() || MEPM_BLANK;

/** The difference a − b of two 3D points. */
export const mepmSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The mepmDot product of two 3D vectors. */
const mepmDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The ports of the assembly e in its own axes with their state for the picking and the overlay: [{ part, port, p, d, tip, q, state }];
 * state: 'free' | 'linked' | 'docked' | 'closed' | 'bad' (a joint the rules forbid) | 'via' (a joint that needs a transition part).
 */
export function mepmPorts(e) {
  const Y = e ? asmSys(e.sys) : null;
  if (!e || !Y) return [];
  const kit = Y.kit,
    out = [];
  const docked = new Set((e.ext || []).map(x => x.part + ':' + x.port));
  const byKey = new Map();
  for (const pt of e.parts) for (const q of kit.ports(pt)) byKey.set(pt.id + ':' + q.id, q);
  for (const pt of e.parts)
    for (const q of kit.ports(pt)) {
      const l = asmLinkOf(e, { part: pt.id, port: q.id });
      let state = q.closed ? 'closed' : l ? 'linked' : docked.has(pt.id + ':' + q.id) ? 'docked' : 'free';
      if (l) {
        const o = l.a.part === pt.id && l.a.port === q.id ? l.b : l.a;
        const qb = byKey.get(o.part + ':' + o.port);
        const j = qb ? asmJointOf(q, qb) : null;
        if (j && (j.st === 'bad' || j.st === 'via')) state = j.st;
      }
      out.push({ part: pt.id, port: q.id, p: q.p, d: q.d, tip: q.tip || q.p, q, state });
    }
  return out;
}
/**
 * The ports of the other elements of the level the assembly may dock with (fixtures, risers, other assemblies) in the medium of the system:
 * [{ ent, port, n, pd, pw (the point in the level), dw (the direction outward, the level), used }]. e — the assembly being edited (its own ports are skipped).
 */
export function mepmXPorts(e, Y) {
  const out = [];
  if (!Y) return out;
  const used = new Set();
  for (const o of query('asm')) for (const x of o.ext || []) used.add(x.to.ent + ':' + x.to.port);
  for (const o of S.ents) {
    if (o === e || !visible(o)) continue;
    let ps;
    try {
      ps = entPorts(o);
    } catch (err) {
      ps = [];
    }
    for (const w of ps) {
      if ((w.s || w.k) !== Y.med) continue;
      out.push({
        ent: o.id,
        port: w.id,
        n: w.n || w.id,
        pd: w.d || 0,
        pw: [w.p.x, w.p.y, w.z || 0],
        dw: w.dirW || (w.inst && w.dir && Math.hypot(...w.dir) > 1e-6 ? w.dir.slice() : null),
        used: used.has(o.id + ':' + w.id),
        raw: w
      });
    }
  }
  return out;
}
/**
 * The ports of a part of the palette (item: { kind, prm }) in the order in which they are tried against the port tq of the target: those the rules of the
 * joints allow first. Returns { ids (the port ids to try, the allowed ones first), ok (how many are allowed), why (the reason and the transition part of the
 * best refusal, a string) }.
 */
function mepmFit(Y, item, tq) {
  const kit = Y.kit;
  const probe = kit.make(item.kind, { prm: item.prm });
  const ps = kit.ports(probe).filter(q => !q.closed);
  const rank = { ok: 0, free: 1, via: 2, bad: 3 };
  const js = ps.map((q, i) => ({ id: q.id, i, j: tq ? asmJointOf(tq, q) : { st: 'ok' } }));
  js.sort((a, b) => rank[a.j.st] - rank[b.j.st] || a.i - b.i);
  const ok = js.filter(x => x.j.st === 'ok' || x.j.st === 'free').length;
  let why = '';
  if (!ok && js.length) {
    const j = js[0].j;
    why =
      (j.why || 'Детали не соединяются') +
      (j.via ? ` — нужен переход: ${[j.via.art, j.via.name].filter(Boolean).join(' ')}` : '');
  }
  return { ids: js.map(x => x.id), idx: js.map(x => x.i), ok, why };
}
/**
 * Turns the new part id about its joined port `pivot` so that its free port `port` looks level (a horizontal run goes on from it) when the turn allows it:
 * an elbow put on a horizontal outlet looks to a side, not into the floor. A joint with a vertical axis is left as it is.
 */
function mepmLevel(Y, c, id, pivot, port) {
  const pt = asmPart(c, id);
  const ps = pt ? Y.kit.ports(pt) : [];
  const qp = ps.find(q => q.id === pivot),
    q = ps.find(x => x.id === port);
  if (!qp || !q || Math.abs(qp.d[2]) > 0.9 || Math.abs(q.d[2]) < 0.02) return;
  // the level direction across the axis of the joint, to the side the port already leans to
  let dir = [-qp.d[1], qp.d[0], 0];
  const l = Math.hypot(dir[0], dir[1]) || 1;
  dir = dir.map(v => v / l);
  if (mepmDot(dir, q.d) < -1e-9) dir = dir.map(v => -v);
  asmAim(Y.kit, c, id, pivot, port, dir);
}
/**
 * Puts a part of the palette into the free port ref of the configuration c (the chain of the core: asmChain) by the port the rules allow (tab — the next
 * allowed one) and turns it by ang degrees about the axis of the port. Returns { part, next (the port to go on from), msg (the reason when part is null) }.
 */
export function mepmInsert(Y, c, item, ref, tab, ang) {
  const kit = Y.kit;
  const tp = asmPart(c, ref.part);
  const tq = tp ? kit.ports(tp).find(q => q.id === ref.port) : null;
  if (!tq) return { part: null, next: null, msg: 'Порт не найден' };
  if (asmLinkOf(c, ref)) return { part: null, next: null, msg: 'Порт уже соединён: сначала разъедините его' };
  const fit = mepmFit(Y, item, tq);
  if (!fit.ok) return { part: null, next: null, msg: fit.why };
  const idx = fit.idx[(((tab || 0) % fit.ok) + fit.ok) % fit.ok];
  const r = asmChain(Y, c, item.kind, ref, idx, { ...item.prm });
  if (!r.part) return { part: null, next: null, msg: 'Деталь не встала в порт' };
  const mine = kit.ports(r.part).find(q => asmLinkOf(c, { part: r.part.id, port: q.id }));
  if (r.next && mine) mepmLevel(Y, c, r.part.id, mine.id, r.next.port);
  if (ang) asmRotate(kit, c, [r.part.id], tq.d, ang, tq.p);
  return { part: r.part, next: r.next, msg: '' };
}
/**
 * Starts from the port xp of another element (mepmXPorts): the part of the palette stands with its allowed port on the port of the element and is docked
 * with it. The assembly is created at the port when there is none yet (one undo step is the caller's). e — the assembly or null.
 * Returns { e, part, next, msg }.
 */
export function mepmStartAt(Y, e, item, xp, tab, ang, name) {
  const kit = Y.kit;
  // the outlet of a fixture is a plain end of its DN that looks along dw
  const dw = xp.dw || [0, 0, -1];
  const mk = a => {
    const W = asmW(a);
    const p = W.inv(xp.pw),
      o0 = W.inv([0, 0, 0]),
      d1 = W.inv(dw);
    const d = mepmSub(d1, o0);
    const tq = { id: xp.port, p, d, kind: xp.conn || 'spig', pd: xp.pd, sys: Y.med, stop: 0 };
    const fit = mepmFit(Y, item, tq);
    if (!fit.ok) return { part: null, msg: fit.why };
    // a stand-in part whose single port is the port of the element: the new part is joined to it by the core, then the stand-in goes away
    const stub = {
      id: '~x',
      k: '~x',
      p: p.slice(),
      r: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1]
      ],
      prm: { sys: Y.med }
    };
    const kitX = { ...kit, ports: pt => (pt === stub || pt.id === '~x' ? [tq] : kit.ports(pt)) };
    a.parts.push(stub);
    const idx = fit.idx[(((tab || 0) % fit.ok) + fit.ok) % fit.ok];
    const r = asmChain({ ...Y, kit: kitX }, a, item.kind, { part: '~x', port: xp.port }, idx, { ...item.prm });
    a.parts = a.parts.filter(x => x.id !== '~x');
    a.links = a.links.filter(l => l.a.part !== '~x' && l.b.part !== '~x');
    if (!r.part) return { part: null, msg: 'Деталь не встала в порт' };
    const mine = kit.ports(r.part).find(q => Math.hypot(...mepmSub(q.p, p)) < 3 && mepmDot(q.d, d) < -0.9);
    if (r.next && mine) mepmLevel(Y, a, r.part.id, mine.id, r.next.port);
    if (ang) asmRotate(kit, a, [r.part.id], d, ang, p);
    if (mine) (a.ext || (a.ext = [])).push({ part: r.part.id, port: mine.id, to: { ent: xp.ent, port: xp.port } });
    return { part: r.part, next: r.next && mine && r.next.port === mine.id ? null : r.next, msg: '' };
  };
  if (e) {
    const r = mk(e);
    return { e, ...r };
  }
  let res = null;
  const a = asmAdd(Y.id || MEPM.sysId, {
    name: name || Y.n,
    p: P(xp.pw[0], xp.pw[1]),
    z: xp.pw[2],
    fill(n) {
      res = mk(n);
    }
  });
  return { e: a, ...res };
}
/** The ids of the parts that hang on the ports of the part id other than the port keep (they move with the part). */
function mepmCarry(Y, c, id, keep) {
  const pt = asmPart(c, id);
  const out = new Set();
  if (pt)
    for (const q of Y.kit.ports(pt))
      if (q.id !== keep) for (const x of asmTail(c, { part: id, port: q.id })) if (x !== id) out.add(x);
  return [...out];
}
/**
 * The joined port of the part id that a turn or a slope keeps in place: its docked port (a fixture does not move); else the linked port behind which the
 * chain is docked (the side of the fixture or of the riser stays, the free side moves); else the first linked one; null for a free part.
 */
function mepmAnchor(Y, e, id) {
  const pt = asmPart(e, id);
  if (!pt) return null;
  const ps = Y.kit.ports(pt);
  const docked = new Set((e.ext || []).map(x => x.part));
  const locked = mepmLocked(e);
  const dk = ps.find(q => (e.ext || []).some(x => x.part === id && x.port === q.id));
  if (dk) return dk;
  const ln = ps.filter(q => asmLinkOf(e, { part: id, port: q.id }));
  const tails = new Map(ln.map(q => [q.id, asmTail(e, { part: id, port: q.id })]));
  return (
    ln.find(q => tails.get(q.id).some(x => locked.has(x))) ||
    ln.find(q => tails.get(q.id).some(x => docked.has(x))) ||
    ln[0] ||
    null
  );
}
/** The ids of the parts of the assembly e that are locked (`part.lock`: no operation moves them). */
function mepmLocked(e) {
  return new Set(((e && e.parts) || []).filter(p => p.lock).map(p => p.id));
}
/**
 * The number of links from the port port of the part id to the nearest docked part (the outlet of a fixture, a riser, a link through a slab) along the
 * chain that hangs on the port: 0 — the port itself is docked; Infinity — no docking behind the port. The part id itself is not passed through.
 */
function mepmDockDist(e, id, port) {
  const ext = e.ext || [];
  if (ext.some(x => x.part === id && x.port === port)) return 0;
  const m = asmMate(e, { part: id, port });
  if (!m) return Infinity;
  const docked = new Set(ext.map(x => x.part));
  let front = [m.part],
    d = 1;
  const seen = new Set([id, m.part]);
  while (front.length) {
    if (front.some(x => docked.has(x))) return d;
    const next = [];
    for (const l of e.links || [])
      for (const [u, v] of [
        [l.a.part, l.b.part],
        [l.b.part, l.a.part]
      ])
        if (front.includes(u) && !seen.has(v)) {
          seen.add(v);
          next.push(v);
        }
    front = next;
    d++;
  }
  return Infinity;
}
/**
 * Which end of the straight piece id stays when its length changes: { keep: 'a' | 'b', why } or { err } (the change is refused with the reason).
 * An end is fixed when it is docked itself (the outlet of a fixture, the riser — they never move) or a locked part hangs behind it; the fixed end stays,
 * both ends fixed — refused; a locked piece is not changed. Else the end the user chose (`part.hold`); else the end nearer to a docking by the graph
 * (the start of the chain: what is behind the other end moves, a docking there tears and is shown by the checks); else the linked end (a before b).
 */
export function mepmLenKeep(Y, e, id) {
  const pt = asmPart(e, id);
  if (!pt) return { err: 'Деталь не найдена' };
  if (pt.lock) return { err: 'Труба закреплена: длину не изменить (сначала «Открепить»)' };
  const locked = mepmLocked(e);
  const fixed = s =>
    mepmDockDist(e, id, s) === 0
      ? 'выпуск / стояк'
      : asmTail(e, { part: id, port: s }).some(x => locked.has(x) && x !== id)
        ? 'закреплённая деталь'
        : '';
  const fa = fixed('a'),
    fb = fixed('b');
  if (fa && fb)
    return {
      err: `Оба конца трубы неподвижны (a — ${fa}, b — ${fb}): длину не изменить, не сдвинув одну из сторон (откройте замок или отстыкуйте)`
    };
  if (fa || fb) {
    const keep = fa ? 'a' : 'b';
    if (pt.hold && pt.hold !== keep)
      return {
        err: `Выбрано держать конец ${pt.hold}, но конец ${keep} неподвижен (${fa || fb}): переключите «Держать конец» на ${keep} или «авто»`
      };
    return { keep, why: fa || fb };
  }
  if (pt.hold === 'a' || pt.hold === 'b') return { keep: pt.hold, why: 'выбрано вручную' };
  const da = mepmDockDist(e, id, 'a'),
    db = mepmDockDist(e, id, 'b');
  if (da !== db) return { keep: da < db ? 'a' : 'b', why: 'сторона выпуска / стояка' };
  const keep = asmLinkOf(e, { part: id, port: 'a' }) || !asmLinkOf(e, { part: id, port: 'b' }) ? 'a' : 'b';
  return { keep, why: '' };
}
/**
 * The reason to refuse a change of the assembly from `before` to `after` when it moved, changed or removed a part that was locked in `before`
 * ('' — the change keeps every locked part as it was). The lock itself and `hold` are not the geometry: they may change.
 */
export function mepmLockGuard(Y, before, after) {
  const sig = p => JSON.stringify([p.k, p.p, p.r, p.prm]);
  for (const p of before.parts || []) {
    if (!p.lock) continue;
    const q = asmPart(after, p.id);
    const nm = Y && Y.kit.name ? Y.kit.name(before, p) : p.k;
    if (!q) return `Деталь «${nm}» закреплена: её не удалить и не заменить (сначала «Открепить»)`;
    if (sig(p) !== sig(q)) return `Деталь «${nm}» закреплена: операция сдвинула бы её — отменено (сначала «Открепить»)`;
  }
  return '';
}
/** Locks (on true) or unlocks the parts ids of the assembly e; returns the number of the parts changed. */
export function mepmLockSet(e, ids, on) {
  let n = 0;
  for (const id of ids || []) {
    const p = asmPart(e, id);
    if (!p || !!p.lock === !!on) continue;
    if (on) p.lock = true;
    else delete p.lock;
    n++;
  }
  return n;
}
/** Turns the part id by deg degrees about the axis of its joined port (what hangs on its other ports turns with it); a free part turns about its own axis z. */
export function mepmTurn(Y, c, id, deg) {
  const pt = asmPart(c, id);
  if (!pt) return ['Деталь не найдена'];
  const an = mepmAnchor(Y, c, id);
  const ids = [id, ...(an ? mepmCarry(Y, c, id, an.id) : [])];
  return asmRotate(Y.kit, c, ids, an ? an.d : pt.r[2], deg, an ? an.p : pt.p);
}
/**
 * The run of a straight piece: { a, b (its ends, the axes of the assembly), len, hl (the horizontal length), i (the slope along the flow: positive — the
 * piece goes down by the flow), vert, flow: [from, to] (the port ids by the flow) } or null for a part that is not a straight piece.
 */
export function mepmRun(Y, pt) {
  if (!pt || pt.prm.len == null) return null;
  const ps = Y.kit.ports(pt);
  const a = ps.find(q => q.id === 'a'),
    b = ps.find(q => q.id === 'b');
  if (!a || !b) return null;
  const fl = Y.flow ? Y.flow(pt) : null;
  const from = fl ? ps.find(q => q.id === fl[0]) : b,
    to = fl ? ps.find(q => q.id === fl[1]) : a;
  const v = mepmSub(to.p, from.p);
  const hl = Math.hypot(v[0], v[1]),
    len = Math.hypot(...v);
  const vert = hl < len * 0.5;
  return { a: a.p, b: b.p, len, hl, i: hl > 1 ? -v[2] / hl : 0, vert, flow: [from.id, to.id], from: from.p, to: to.p };
}
/**
 * Sets the slope i (a fraction: 0.02 is 20 mm per m) of the horizontal piece id: the piece turns about a horizontal axis through its joined end so that it
 * goes down by the flow, and what hangs on its other end goes with it. Returns the messages.
 */
export function mepmSetSlope(Y, c, id, i) {
  const pt = asmPart(c, id);
  const R = mepmRun(Y, pt);
  if (!R || R.vert) return ['Уклон задаётся горизонтальному участку трубы'];
  const an = mepmAnchor(Y, c, id) || Y.kit.ports(pt).find(q => q.id === R.flow[0]);
  const v = mepmSub(R.to, R.from);
  const h = [v[0] / R.hl, v[1] / R.hl, 0];
  // the axis across the piece in the plan; the angle from the present slope to the wanted one
  const ax = [-h[1], h[0], 0];
  const d = (Math.atan(i) - Math.atan(R.i)) * (180 / Math.PI);
  if (Math.abs(d) < 1e-7) return [];
  const ids = [id, ...mepmCarry(Y, c, id, an.id)];
  return asmRotate(Y.kit, c, ids, ax, d, an.p);
}
/** Deletes the parts ids with the fasteners that stand on them and the dockings of their ports. */
export function mepmDelete(Y, e, ids) {
  const gone = new Set(ids);
  for (const pt of e.parts) if (pt.prm.host && gone.has(pt.prm.host)) gone.add(pt.id);
  asmDelete(e, [...gone]);
  e.ext = (e.ext || []).filter(x => !gone.has(x.part));
  if (Y.settle) Y.settle(e);
  return [];
}
/** Docks every free port of the assembly that stands on a port of another element (within tol mm); returns the number of the new dockings. */
export function mepmDockAll(e, tol = 12) {
  let n = 0;
  for (const q of asmPortsW(e)) if (q.free && asmDockNear(e, { part: q.part, port: q.id }, tol).ok) n++;
  return n;
}
/**
 * The settings of the part id for the panel: { id, k, name, art, dn (text), ang, len, stock, cut, run (mepmRun), family ([{ kind, prm, n, art }]), ports:
 * [{ id, n, conn, pd, state, to (the name of what it is joined to) }], fix (a fastener) }.
 */
export function mepmPartInfo(Y, e, id) {
  const pt = asmPart(e, id);
  if (!pt) return null;
  const kit = Y.kit;
  const m = pt.k === 'run' || pt.prm.rec ? asmRecOf(pt) : null;
  const nm = x => (kit.name ? kit.name(e, x) : x.k);
  const docks = asmDocks(e);
  const ports = mepmPorts(e)
    .filter(q => q.part === id)
    .map(q => {
      const l = asmLinkOf(e, { part: id, port: q.port });
      const o = l ? (l.a.part === id && l.a.port === q.port ? l.b : l.a) : null;
      const dk = docks.find(x => x.x.part === id && x.x.port === q.port);
      const oe = dk ? byId(dk.x.to.ent) : null;
      return {
        id: q.port,
        conn: q.q.kind === 'sock' ? 'раструб' : q.q.kind === 'spig' ? 'гладкий конец' : q.q.kind || '',
        pd: q.q.pd,
        state: q.state,
        to: o
          ? nm(asmPart(e, o.part))
          : dk
            ? oe
              ? (oe.name || (dk.port && dk.port.n) || 'объект') + ' · ' + dk.x.to.port
              : 'нет объекта'
            : ''
      };
    });
  const meta = (m && m.meta) || {};
  return {
    id,
    k: pt.k,
    name: nm(pt),
    art: pt.k === 'run' ? '' : (m && m.art) || '',
    rec: m ? m.id : null,
    dn: [
      ...new Set(
        kit
          .ports(pt)
          .map(q => q.pd)
          .filter(Boolean)
      )
    ].join(' × '),
    ang: pt.k === 'lib' ? meta.ang || null : null,
    len: pt.prm.len != null ? pt.prm.len : null,
    stock: pt.prm.stock || null,
    cut: !!pt.prm.cut,
    run: mepmRun(Y, pt),
    family: Y.family ? Y.family(pt) : [],
    ports,
    fix: pt.prm.host ? pt.prm : null,
    lock: !!pt.lock,
    hold: pt.hold || null,
    keep: pt.prm.len != null ? mepmLenKeep(Y, e, id) : null
  };
}
