/**
 * blocks/assembly/asm-ops
 *
 * The operations of the core of an assembly that the collector constructor did not have: the chain (insert and go on from the free port of the new part), the
 * branch into a cut of a pipe, the replacement of a part within its family without tearing the chain, the length of a piece and «line → pieces» — a segment from
 * point to point cut into the pipes of the stock lengths of the series and joined (by the sockets of the pipes, or by couplings where the pipes are plain).
 * Like the operations of asm-core.js they change the configuration only (no undo step, no change event). The first argument is the record of the system
 * (asmSys: its kit and what the system knows about its pipes — stock, pipeOf, joinOf).
 */
import {
  asmConnect,
  asmDisconnect,
  asmFixLinks,
  asmInsertAt,
  asmLinkOf,
  asmMate,
  asmPart,
  asmPortAt,
  asmPortPos,
  asmRotP,
  asmTail,
  asmXf
} from './asm-core.js';
import { asmJointOf } from './asm-ports.js';

/**
 * The pieces of a run of the length L from the stock lengths lens (longest first): whole stock pipes and one cut one — one cut pipe when the waste is small
 * (up to 250 mm), otherwise whole pipes first and a short cut. Returns { pieces: [{ L, stock, cut, at }], joints: [position] } (the rule of the sewer runs of the
 * auto route, plumbing/sewer-fit.js sfitPieces, which calls this function).
 */
export function asmCutLens(L, lens) {
  const pieces = [],
    joints = [];
  let rest = L,
    pos = 0;
  const mx = lens[0];
  while (rest > 5) {
    let l;
    if (rest <= mx + 5) {
      // one cut pipe when the waste is small, otherwise whole pipes first
      const one1 = lens
        .slice()
        .reverse()
        .find(x => x >= rest - 5);
      l = one1 && one1 - rest <= 250 ? one1 : lens.find(x => x <= rest + 5) || one1;
    } else l = lens.find(x => x <= rest + 5);
    const use = Math.min(l, rest);
    pieces.push({ L: use, stock: l, cut: use < l - 5, at: pos });
    pos += use;
    rest -= use;
    if (rest > 5) joints.push(pos);
  }
  return { pieces, joints };
}
/** The map «shift by the vector d». */
const asmShiftBy = d => ({ pt: p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]], vec: v => v });
/** The distance between two points. */
const asmGap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The distance between the ports a and b of a part (0 when one is missing). */
function asmSpan(kit, pt, a = 'a', b = 'b') {
  const ps = kit.ports(pt);
  const qa = ps.find(q => q.id === a),
    qb = ps.find(q => q.id === b);
  return qa && qb ? asmGap(qa.p, qb.p) : 0;
}
/** Whether the tail (ids of parts) that hangs on the port `port` of the part id comes back to the part through another of its ports (a loop). */
function asmLoops(kit, c, id, port, tail) {
  const pt = asmPart(c, id);
  return kit.ports(pt).some(q => {
    if (q.id === port) return false;
    const m = asmMate(c, { part: id, port: q.id });
    return !!m && tail.includes(m.part);
  });
}
/** Runs an operation fn over the configuration c and, when it fails (ok false), puts the parts and the links back as they were: a failed operation changes nothing. */
function asmSafe(c, fn) {
  const keep = JSON.stringify([c.parts || [], c.links || []]);
  const r = fn();
  if (!r.ok) [c.parts, c.links] = JSON.parse(keep);
  return r;
}
/** The verdict of a joint is «may be joined as it is». */
const asmFits = j => j.st === 'ok' || j.st === 'free';
/**
 * Moves the part pt so that its port portId stands at the point P and looks along dOut (a unit vector outward). The part must not be linked yet.
 */
function asmPlace(kit, pt, portId, P, dOut) {
  const q = kit.ports(pt).find(x => x.id === portId);
  if (!q) return false;
  // a virtual port at P that looks against dOut: the part meets it as in asmConnect
  const c = { parts: [pt, { id: '__at', k: '__at', p: P, r: pt.r, prm: {} }], links: [] };
  const k2 = { ...kit, ports: x => (x.id === '__at' ? [{ id: 'o', p: P, d: dOut.map(v => -v) }] : kit.ports(x)) };
  return asmConnect(k2, c, { part: pt.id, port: portId }, { part: '__at', port: 'o' }).ok;
}
/** Puts a new part of the kind joined by its port portId to the free port ref (asmInsertAt chooses the port by its number). Returns the part or null. */
function asmInsertPort(kit, c, kind, ref, portId, prm) {
  const tp = asmPart(c, ref.part);
  if (!tp || asmLinkOf(c, ref)) return null;
  const tq = kit.ports(tp).find(q => q.id === ref.port);
  const seed = kit.seed ? kit.seed(tp, tq) : { sys: tp.prm.sys };
  const pt = kit.make(kind, { ...seed, p: tq ? tq.p : [0, 0, 0], prm });
  c.parts.push(pt);
  const r = asmConnect(kit, c, { part: pt.id, port: portId }, ref);
  if (!r.ok) {
    c.parts.pop();
    return null;
  }
  return pt;
}
/**
 * Turns the part id about the axis of its port pivot so that its port `port` looks to the direction dir as near as the turn allows (the branch of a tee
 * to a side, the outlet of an elbow along a wall). The port pivot stays in place, so its link holds; carry — the ids of the parts that turn together
 * with the part (what hangs on its other ports). Returns the messages about the links torn.
 */
export function asmAim(kit, c, id, pivot, port, dir, carry) {
  const pt = asmPart(c, id);
  const ps = pt ? kit.ports(pt) : [];
  const qp = ps.find(q => q.id === pivot),
    q = ps.find(x => x.id === port);
  if (!qp || !q) return ['Порт не найден'];
  const u = qp.d;
  const perp = v => {
    const al = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
    const w = [v[0] - u[0] * al, v[1] - u[1] * al, v[2] - u[2] * al];
    const l = Math.hypot(...w);
    return l < 1e-6 ? null : w.map(x => x / l);
  };
  const from = perp(q.d),
    to = perp(dir);
  if (!from || !to) return [];
  const cs = Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]));
  const cr = [from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]];
  const ang = Math.acos(cs) * (cr[0] * u[0] + cr[1] * u[1] + cr[2] * u[2] < 0 ? -1 : 1);
  if (Math.abs(ang) < 1e-9) return [];
  const f = { pt: p => asmRotP(p, qp.p, u, ang), vec: v => asmRotP(v, [0, 0, 0], u, ang) };
  asmXf(kit, pt, f);
  for (const x of carry || []) if (x !== id && asmPart(c, x)) asmXf(kit, asmPart(c, x), f);
  return asmFixLinks(kit, c);
}
/**
 * The chain: puts a new part of the kind into the free port ref (as asmInsertAt) and names the port to go on from — the free port of the new part that looks
 * straight on (most against the joined one), so that a line of parts is assembled «from the hand», without a return to the palette.
 * Returns { part, next: { part, port } | null } (part null when the target is busy).
 */
export function asmChain(sys, c, kind, ref, portIdx, prm) {
  const kit = sys.kit;
  const pt = asmInsertAt(kit, c, kind, ref, portIdx, prm);
  if (!pt) return { part: null, next: null };
  const ps = kit.ports(pt);
  const mine = ps.find(q => asmLinkOf(c, { part: pt.id, port: q.id }));
  const free = ps.filter(q => q !== mine && !q.closed);
  free.sort(
    (a, b) =>
      a.d[0] * mine.d[0] +
      a.d[1] * mine.d[1] +
      a.d[2] * mine.d[2] -
      (b.d[0] * mine.d[0] + b.d[1] * mine.d[1] + b.d[2] * mine.d[2])
  );
  return { part: pt, next: free.length ? { part: pt.id, port: free[0].id } : null };
}
/**
 * The pipe part of the system for the length len: { kind, prm } with the stock length it is cut from (the shortest stock that is not shorter), or null when the
 * series has no pipe of the DN d or the length is over its longest pipe.
 */
function asmPipeFor(sys, d, len) {
  const lens = (sys.stock ? sys.stock(d) : null) || [];
  if (!lens.length || !sys.pipeOf) return null;
  const stock = lens
    .slice()
    .reverse()
    .find(x => x >= len - 5);
  if (stock == null) return null;
  return sys.pipeOf(d, Math.min(len, stock), stock);
}
/**
 * «Line → pieces»: the straight run from the point A to the point B (the axes of the assembly) of the pipes of DN d is cut into the stock lengths of the series —
 * whole pipes and the last one cut to the place — and the pieces are joined: by their sockets where a pipe has one, by the coupling of the series (sys.joinOf)
 * where two plain ends meet. The end a of the first piece stands at A, the end b of the last one at B.
 * o: { from — a free port { part, port } the run starts at (A is then its place, the run goes along the port and is o.len long, or reaches B along the port),
 * to — a free port the end is linked to when it meets it, rev — lay the pieces from B to A (the sockets look the other way) }.
 * Returns { ok, ids (the new parts in the order of the run), pieces: [{ id, len, stock, cut }], msgs }.
 */
export function asmLine(sys, c, A, B, d, o = {}) {
  return asmSafe(c, () => asmLine0(sys, c, A, B, d, o));
}
/** The work of asmLine (the configuration may be left half-changed when it fails: asmLine restores it). */
function asmLine0(sys, c, A, B, d, o) {
  const kit = sys.kit;
  const fail = m => ({ ok: false, ids: [], pieces: [], msgs: [m] });
  const lens = (sys.stock ? sys.stock(d) : null) || [];
  if (!lens.length || !sys.pipeOf) return fail(`В серии нет труб Ø${d}`);
  let P0 = A,
    P1 = B;
  const fq = o.from ? asmPortAt(kit, c, o.from) : null;
  if (o.from && (!fq || asmLinkOf(c, o.from))) return fail('Порт начала занят или не найден');
  if (fq) P0 = fq.p;
  else if (o.rev) [P0, P1] = [B, A];
  // from a port the run goes along the port: its length is o.len, or the distance to B along the port
  const L = fq
    ? o.len != null
      ? +o.len
      : P1
        ? (P1[0] - P0[0]) * fq.d[0] + (P1[1] - P0[1]) * fq.d[1] + (P1[2] - P0[2]) * fq.d[2]
        : 0
    : asmGap(P0, P1);
  if (!(L > 5)) return fail('Слишком короткий участок');
  const u = fq ? fq.d : [0, 1, 2].map(i => (P1[i] - P0[i]) / L);
  // what a pipe adds to its own length (the seat of the socket) and whether two pipes join without a coupling
  const probe = kit.make(sys.pipeOf(d, lens[0], lens[0]).kind, { prm: sys.pipeOf(d, lens[0], lens[0]).prm });
  const pp = kit.ports(probe);
  const dl = asmSpan(kit, probe) - probe.prm.len;
  if (
    fq &&
    !asmFits(
      asmJointOf(
        fq,
        pp.find(q => q.id === 'a')
      )
    )
  )
    return fail(
      'Труба не подходит к порту начала: ' +
        (asmJointOf(
          fq,
          pp.find(q => q.id === 'a')
        ).why || 'другой вид соединения')
    );
  const direct = asmFits(
    asmJointOf(
      pp.find(q => q.id === 'b'),
      pp.find(q => q.id === 'a')
    )
  );
  const join = direct || !sys.joinOf ? null : sys.joinOf(d);
  if (!direct && !join) return fail(`Трубы Ø${d} не соединяются друг с другом, а муфты в серии нет`);
  let jl = 0,
    jp = null;
  if (join) {
    const jprobe = kit.make(join.kind, { prm: join.prm });
    jp = [join.a || 'a', join.b || 'b'];
    jl = asmSpan(kit, jprobe, jp[0], jp[1]);
  }
  const step = dl + jl;
  const cut = asmCutLens(
    L + jl,
    lens.map(x => x + step)
  );
  const ids = [],
    pieces = [],
    msgs = [];
  let prev = fq ? o.from : null;
  cut.pieces.forEach((pc, i) => {
    const len = Math.max(1, Math.round((pc.L - step) * 1000) / 1000),
      stock = pc.stock - step;
    const spec = sys.pipeOf(d, len, stock);
    if (join && i > 0) {
      const J = asmInsertPort(kit, c, join.kind, prev, jp[0], join.prm);
      ids.push(J.id);
      prev = { part: J.id, port: jp[1] };
    }
    let pt;
    if (prev) pt = asmInsertPort(kit, c, spec.kind, prev, 'a', spec.prm);
    else {
      pt = kit.make(spec.kind, { prm: spec.prm });
      c.parts.push(pt);
      asmPlace(
        kit,
        pt,
        'a',
        P0,
        u.map(v => -v)
      );
    }
    ids.push(pt.id);
    pieces.push({ id: pt.id, len, stock, cut: len < stock - 5 });
    prev = { part: pt.id, port: 'b' };
  });
  if (o.to && !asmLinkOf(c, o.to)) {
    const q = asmPortPos(kit, c, o.to),
      mine = asmPortPos(kit, c, prev);
    if (q && mine && asmGap(q, mine) <= 2) c.links.push({ a: { part: prev.part, port: prev.port }, b: { ...o.to } });
    else if (q && mine) msgs.push(`Конец участка не дошёл до порта на ${Math.round(asmGap(q, mine))} мм`);
  }
  return { ok: true, ids, pieces, msgs };
}
/**
 * The length of a piece of a pipe: sets the length len (mm) of the part id — the stock length of the series is taken for it (the shortest that is not shorter)
 * and the piece is a cut of it. The end o.anchor ('a' by default) stays, the other end moves, and everything that hangs on it moves with it (the chain is not
 * torn). o.to — a port { part, port }: the length is taken so that the moving end reaches it («до порта»), and the two are linked when they meet.
 * A locked piece or a locked part in the moving tail (`part.lock`) refuses the change with the reason (which end to keep is chosen by the caller:
 * the MEP mode — mepmLenKeep). Returns { ok, len, msgs }.
 */
export function asmSetLen(sys, c, id, len, o = {}) {
  return asmSafe(c, () => asmSetLen0(sys, c, id, len, o));
}
/** The work of asmSetLen (the configuration may be left half-changed when it fails: asmSetLen restores it). */
function asmSetLen0(sys, c, id, len, o) {
  const kit = sys.kit,
    pt = asmPart(c, id);
  const fail = m => ({ ok: false, len: pt && pt.prm ? pt.prm.len : 0, msgs: [m] });
  if (!pt || pt.prm.len == null) return fail('Длина задаётся у прямого куска трубы');
  const keep = o.anchor === 'b' ? 'b' : 'a',
    go = keep === 'a' ? 'b' : 'a';
  const q0 = kit.ports(pt);
  const K0 = q0.find(q => q.id === keep),
    G0 = q0.find(q => q.id === go);
  if (o.to) {
    const T = asmPortPos(kit, c, o.to);
    if (!T) return fail('Порт не найден');
    len = pt.prm.len + (T[0] - G0.p[0]) * G0.d[0] + (T[1] - G0.p[1]) * G0.d[1] + (T[2] - G0.p[2]) * G0.d[2];
  }
  len = Math.round(len * 1000) / 1000;
  if (!(len >= 1)) return fail('Длина куска — не меньше 1 мм');
  const spec = asmPipeFor(sys, pt.prm.d, len);
  if (!spec) {
    const mx = ((sys.stock && sys.stock(pt.prm.d)) || [])[0];
    return fail(
      mx
        ? `Длиннее самой длинной трубы серии (${mx} мм): проведите участок линией — он нарежется на трубы`
        : `В серии нет труб Ø${pt.prm.d}`
    );
  }
  // the tail on the moving end: it moves with the end unless it comes back to the part by a loop
  const tail = asmTail(c, { part: id, port: go });
  const loop = asmLoops(kit, c, id, go, tail);
  // a locked part (`part.lock`) is moved by no operation: the change of the length that would move it is refused
  if (pt.lock) return fail('Труба закреплена: длину не изменить');
  const held = loop ? null : tail.map(t => asmPart(c, t)).find(p => p && p.lock);
  if (held)
    return fail(
      `За концом ${go} закреплённая деталь «${kit.name ? kit.name(c, held) : held.k}»: её не сдвинуть — держите другой конец`
    );
  Object.assign(pt.prm, spec.prm, { len });
  const q1 = kit.ports(pt);
  const K1 = q1.find(q => q.id === keep);
  asmXf(kit, pt, asmShiftBy([K0.p[0] - K1.p[0], K0.p[1] - K1.p[1], K0.p[2] - K1.p[2]]));
  const G1 = kit.ports(pt).find(q => q.id === go);
  const dv = [G1.p[0] - G0.p[0], G1.p[1] - G0.p[1], G1.p[2] - G0.p[2]];
  if (!loop) for (const t of tail) asmXf(kit, asmPart(c, t), asmShiftBy(dv));
  const msgs = asmFixLinks(kit, c);
  if (o.to && !asmLinkOf(c, o.to) && !asmLinkOf(c, { part: id, port: go })) {
    const T = asmPortPos(kit, c, o.to);
    if (T && asmGap(T, G1.p) <= 2) c.links.push({ a: { part: id, port: go }, b: { ...o.to } });
  }
  return { ok: true, len, msgs };
}
/**
 * The branch into a cut of a pipe: the straight piece id is divided in two and the part tee ({ kind, prm } — a tee of the series) stands in the cut with its
 * run along the pipe. t — the distance from the end a of the piece to the nearer port of the tee, mm. The far ends of the piece stay where they are with what
 * is joined to them: the piece itself is shortened from its end a (it keeps its end b), a new piece of the same pipe takes the place from the old end a to
 * the tee. The tee is turned along the pipe so that its joints are allowed (a plain end goes into a socket). o.side — the direction the branch looks to
 * (a vector across the pipe; the tee is turned about the pipe to it).
 * Returns { ok, tee, piece, msgs }.
 */
export function asmBranch(sys, c, id, t, tee, o = {}) {
  return asmSafe(c, () => asmBranch0(sys, c, id, t, tee, o));
}
/** The work of asmBranch (the configuration may be left half-changed when it fails: asmBranch restores it). */
function asmBranch0(sys, c, id, t, tee, o) {
  const kit = sys.kit,
    P = asmPart(c, id);
  const fail = m => ({ ok: false, tee: null, piece: null, msgs: [m] });
  if (!P || P.prm.len == null) return fail('Ветка ставится в прямой кусок трубы');
  const ps = kit.ports(P);
  const qa = ps.find(q => q.id === 'a'),
    qb = ps.find(q => q.id === 'b');
  const Ltot = asmGap(qa.p, qb.p),
    dl = Ltot - P.prm.len;
  const T = kit.make(tee.kind, { sys: P.prm.sys, prm: tee.prm });
  const tps = kit.ports(T);
  // the run of the tee: two ports on one line that look apart
  let thru = null;
  for (let i = 0; i < tps.length && !thru; i++)
    for (let j = i + 1; j < tps.length && !thru; j++) {
      const dd = tps[i].d[0] * tps[j].d[0] + tps[i].d[1] * tps[j].d[1] + tps[i].d[2] * tps[j].d[2];
      const v = [tps[j].p[0] - tps[i].p[0], tps[j].p[1] - tps[i].p[1], tps[j].p[2] - tps[i].p[2]];
      const al = v[0] * tps[i].d[0] + v[1] * tps[i].d[1] + v[2] * tps[i].d[2];
      const off = Math.hypot(v[0] - tps[i].d[0] * al, v[1] - tps[i].d[1] * al, v[2] - tps[i].d[2] * al);
      if (dd < -0.98 && off < 1) thru = [tps[i], tps[j]];
    }
  if (!thru) return fail('У детали нет прохода: в разрыв трубы ставится тройник или крестовина');
  // which port of the run looks to the old end a: the new piece meets it with its end b, the old piece with its end a
  const ways = [
    [thru[0], thru[1]],
    [thru[1], thru[0]]
  ];
  const way = ways.find(([toA, toB]) => asmFits(asmJointOf(qb, toA)) && asmFits(asmJointOf(qa, toB)));
  if (!way) {
    const j = asmJointOf(qb, thru[0]);
    return fail('Тройник не подходит к трубе' + (j.why ? ': ' + j.why : ''));
  }
  const [toA, toB] = way;
  const Lt = asmGap(toA.p, toB.p);
  const lenN = Math.round((t - dl) * 1000) / 1000,
    lenP = Math.round((Ltot - t - Lt - dl) * 1000) / 1000;
  if (!(lenN >= 1) || !(lenP >= 1)) return fail('Тройник не помещается на трубе в этом месте');
  const specN = asmPipeFor(sys, P.prm.d, lenN);
  if (!specN) return fail(`В серии нет труб Ø${P.prm.d}`);
  const mateA = asmMate(c, { part: id, port: 'a' });
  asmDisconnect(c, { part: id, port: 'a' });
  // the old piece: shorter, its end b in place
  // (it is the same pipe cut shorter: its stock length and its socket stay)
  Object.assign(P.prm, { len: lenP, cut: true });
  const b1 = kit.ports(P).find(q => q.id === 'b');
  asmXf(kit, P, asmShiftBy([qb.p[0] - b1.p[0], qb.p[1] - b1.p[1], qb.p[2] - b1.p[2]]));
  // the tee on the end a of the old piece
  c.parts.push(T);
  let r = asmConnect(kit, c, { part: T.id, port: toB.id }, { part: id, port: 'a' });
  if (!r.ok) {
    c.parts.pop();
    return fail(r.msgs.join('; '));
  }
  if (o.side) {
    const br = kit.ports(T).find(q => q.id !== toA.id && q.id !== toB.id);
    if (br) asmAim(kit, c, T.id, toB.id, br.id, o.side);
  }
  // the new piece from the old end a to the tee
  const N = kit.make(P.k, { sys: P.prm.sys, prm: { ...specN.prm, len: lenN } });
  c.parts.push(N);
  r = asmConnect(kit, c, { part: N.id, port: 'b' }, { part: T.id, port: toA.id });
  if (!r.ok) return fail(r.msgs.join('; '));
  if (mateA) c.links.push({ a: { part: N.id, port: 'a' }, b: { ...mateA } });
  const msgs = asmFixLinks(kit, c);
  return { ok: true, tee: T, piece: N, msgs };
}
/**
 * The replacement of a part within its family: the part id becomes the part repl ({ kind, prm }: an elbow 45° instead of 30°, a tee of another angle, the
 * same fitting of another DN) in the same place — the port o.anchor (the first joined one by default) stays where it was, and what hangs on the other
 * ports moves with them, so the chain is not torn. Where the rule of a joint names a transition part (via.part: a reducer between two DN, a coupling
 * between two plain ends) the part is put between (o.via: false — not put); at the anchor the neighbour stays and the new part moves off by the
 * transition. A link is cut (with a message) where the new part has no such port or the rule of the joint forbids it; with o.keep such a replacement
 * is refused instead — nothing changes and msgs give the reason.
 * Returns { ok, part, msgs }.
 */
export function asmSwap(sys, c, id, repl, o = {}) {
  return asmSafe(c, () => asmSwap0(sys, c, id, repl, o));
}
/** The work of asmSwap (the configuration may be left half-changed when it fails: asmSwap restores it). */
function asmSwap0(sys, c, id, repl, o) {
  const kit = sys.kit,
    old = asmPart(c, id);
  if (!old) return { ok: false, part: null, msgs: ['Деталь не найдена'] };
  const msgs = [];
  const oldPorts = kit.ports(old);
  const joined = oldPorts.filter(q => asmLinkOf(c, { part: id, port: q.id }));
  const anchor = o.anchor || (joined[0] || oldPorts[0] || {}).id;
  const N = kit.make(repl.kind, { sys: old.prm.sys, p: old.p, r: old.r, prm: repl.prm });
  N.id = old.id;
  const newPorts = kit.ports(N);
  const newIds = new Set(newPorts.map(q => q.id));
  const nameOf = v => (v ? [v.art, v.name].filter(Boolean).join(' ') : '');
  // every joint of the old part is judged for the new one before anything moves: what joins it, what hangs on it, the verdict of the rule
  const recs = [],
    why = [];
  for (const q of joined) {
    const ref = { part: id, port: q.id };
    if (!newIds.has(q.id)) {
      why.push(`у новой детали нет порта «${q.id}»`);
      recs.push({ q, ref, gone: true });
      continue;
    }
    const mate = asmMate(c, ref);
    if (!mate) continue;
    const tail = asmTail(c, ref),
      loop = asmLoops(kit, c, id, q.id, tail);
    const j = asmJointOf(
      newPorts.find(x => x.id === q.id),
      asmPortAt(kit, c, mate)
    );
    const via = j.st === 'via' && j.via && j.via.part && o.via !== false ? j.via.part : null;
    const cut = j.st === 'bad' || (j.st === 'via' && !via);
    if (cut) why.push(j.st === 'via' ? `нужен переход: ${nameOf(j.via)}`.trim() : j.why || 'детали не подходят');
    recs.push({ q, ref, mate, tail, loop, j, via, cut });
  }
  if (o.keep && why.length) return { ok: false, part: null, msgs: [`Замена не выполнена: ${why.join('; ')}`] };
  for (const r of recs) {
    asmDisconnect(c, r.ref);
    if (r.gone) msgs.push(`У новой детали нет порта «${r.q.id}»: связь разорвана`);
    else if (r.cut)
      msgs.push(
        r.j.st === 'via'
          ? `Нужен переход: ${nameOf(r.j.via)}`.trim()
          : `Соединение разорвано: ${r.j.why || 'детали не подходят'}`
      );
  }
  c.parts[c.parts.indexOf(old)] = N;
  // the anchor port back to its place and direction; through a transition part the neighbour stays and the new part stands off by the transition
  const A0 = oldPorts.find(q => q.id === anchor);
  if (A0 && newIds.has(anchor)) asmPlace(kit, N, anchor, A0.p, A0.d);
  const ra = recs.find(r => r.q.id === anchor && !r.gone && !r.cut);
  if (ra) {
    let target = ra.mate;
    if (ra.via) {
      const V = asmInsertPort(kit, c, ra.via.kind, ra.mate, ra.via.b || 'b', ra.via.prm);
      if (V) {
        target = { part: V.id, port: ra.via.a || 'a' };
        msgs.push(`Поставлен переход: ${nameOf(ra.j.via)}`);
      } else {
        target = null;
        msgs.push('Переход не встал: связь разорвана');
      }
    }
    if (target) msgs.push(...asmConnect(kit, c, { part: id, port: anchor }, target, []).msgs);
  }
  // the tails of the other ports follow their ports
  for (const r of recs) {
    if (r.gone || r.cut || r.q.id === anchor) continue;
    let target = r.ref;
    if (r.via) {
      // the transition part of the rule between the new part and the tail
      const V = asmInsertPort(kit, c, r.via.kind, r.ref, r.via.a || 'a', r.via.prm);
      if (!V) {
        msgs.push('Переход не встал: связь разорвана');
        continue;
      }
      target = { part: V.id, port: r.via.b || 'b' };
      msgs.push(`Поставлен переход: ${nameOf(r.j.via)}`);
    }
    // a tail that comes back to the part by a loop stays (its links are checked below)
    const carry = r.loop ? [] : r.tail.filter(x => x !== r.mate.part);
    msgs.push(...asmConnect(kit, c, r.mate, target, carry).msgs);
  }
  msgs.push(...asmFixLinks(kit, c));
  if (o.keep && recs.some(r => !r.gone && !r.cut && !asmLinkOf(c, r.mate)))
    return { ok: false, part: null, msgs: ['Замена не выполнена: цепочка не сошлась с новой деталью', ...msgs] };
  return { ok: true, part: N, msgs };
}
