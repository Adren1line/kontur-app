/**
 * blocks/plumbing/asm-riser
 *
 * The sewer riser as an active object: an assembly (the element «asm», system POLO-KAL NG) with its own view 'riser'. The riser keeps its parameters in
 * `cfg` — the same record as the old riser of plumbing had (riser-sewer.js: `tees` [{ id, z, dn, ang, dir }], `rev`, `y`, `top`, `sser`), plus its own
 * ends and options — and its parts are laid out by the layout of the riser of the series (riser-sewer.js: rkLayout — the tees PKEA / the crosses, the
 * inspection tee PKRE, the pipes PKEM between them with the sockets up): every fitting and every piece becomes a part of the assembly at its place, the
 * ports that meet are linked (asm-sewer-mep.js: pkmPutItems, pkmSeat). On top of that: the elbow of the outlet at the foot, the cap at the head, two
 * clamps POLO-CLIP a level (the manual of Poloplast, p. 47: «на стояк — два хомута на этаж»).
 *
 * The axes of the riser assembly: x along the wall, y from the wall into the room (the axis of the riser at y = cfg.y), z up from the floor of its level —
 * the frame of the old riser turned into a right-handed one (the old riser mapped its local y by LP: x → right, y → away from the wall, so its frame
 * was mirrored; a converted riser takes rot + π and the branches «влево» / «вправо» swap places, its world geometry stays).
 *
 * A riser through several levels is one assembly a level (an assembly belongs to its level) with one riser id `cfg.rid` and one name; the end of the
 * riser of a level stands in the socket of the riser of the level below it, the two are linked through the slab by the common mechanism of the
 * assemblies (blocks/mep/mepm-levels.js, `S.x.rl`; plumbing asks it by the hook `uiHooks.asmLevelJoin`). The hole in the slab is made by the type
 * itself (XT.asm.slabHole). The ids of the parts are stable (a tee — 'T' + its id, its elbow — + 'e', the inspection tee 'RV', the pieces 'P<run>_<n>',
 * the foot 'FT', the cap 'CP', the clamps 'C<n>'): the dockings of the branches by «part:port» survive a rebuild.
 */
import { S, documentState, uiHooks, view } from '../../core/document.js';
import { TAU, ctx } from '../../core/env.js';
import { P, convexHull, dist } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { asmAim, asmInsertAt, asmLinkOf, asmSys, asmW } from '../assembly/index.js';
import { LV, lvEntsOf, lvPush, withLevel } from '../building/index.js';
import { libModelInfo } from '../catalog/index.js';
import { esc, escNum, xGroups } from '../uikit/index.js';
import { w2s } from '../view2d/index.js';
import {
  V3m,
  pkElbowRec,
  pkFind,
  pkmClampAt,
  pkmPutItems,
  pkmSeat,
  portsBy,
  rkAngOf,
  rkChecks,
  rkDirXY,
  rkLayout,
  rkPorts,
  rkSideOf,
  rkTees
} from './index.js';

/** The view of an assembly that is a sewer riser. */
const RS_VIEW = 'riser';
/** The system of the riser assembly. */
const RS_SYS = 'polokal';
/** The DN of the riser (the layout of the series is for DN110: riser-sewer.js). */
const RS_D = 110;
/** The clamps of the riser a level by default: the manual of Poloplast, 7.2.1, p. 47 («на стояк — два хомута на этаж»). */
const RS_CLAMPS = 2;
/** The height of the inspection tee over the floor a new riser is offered (the old riser had it: risers.js, cfg().rev); the user changes it. */
const RS_REV = 1000;
/** Two levels of a riser stand on one axis when their axes are this close in the plan, mm (the link of the levels has its own RL_TOL). */
const RS_AXIS = 30;

/** Is the element a riser assembly. */
export const rsIs = e => !!e && e.type === 'asm' && e.view === RS_VIEW;
/** The riser assemblies of a list of elements (the open level by default). */
export const rsList = (ents = S.ents) => ents.filter(rsIs);

/**
 * The branches of the riser e (cfg.tees), every one with its own id (the id of its tee part): a branch added by the auto route or by the panel without
 * an id gets the next one of the riser (cfg.tid).
 */
export function rsTees(e) {
  const T = rkTees(e);
  for (const t of T)
    if (t.id == null) {
      e.cfg.tid = (e.cfg.tid || 0) + 1;
      t.id = e.cfg.tid;
    }
  return T;
}
/** The world point of the axis of the riser e at its floor (x, y). */
export const rsAxis = e => {
  const w = asmW(e).pt([0, (e.cfg && e.cfg.y) || 0, 0]);
  return P(w[0], w[1]);
};

/**
 * The configuration of a new riser of one level: o: { y (the axis from the wall, mm), zb, top (the ends from the floor of the level), tees, rev, foot
 * ('' | '87' | '2x45'), footDir ('front' | 'left' | 'right'), head ('' — the vent pipe goes on, 'cap' — a cap), clamps, rid, num }.
 */
function rsCfg(o = {}) {
  return {
    sser: RS_SYS,
    y: o.y || 0,
    zb: o.zb,
    top: o.top,
    rev: o.rev == null ? 0 : o.rev,
    tees: (o.tees || [{ z: 300, dn: 110, ang: 45, dir: 'front' }]).map(t => ({ ...t })),
    foot: o.foot || '',
    footDir: o.footDir || 'front',
    head: o.head || '',
    clamps: o.clamps == null ? RS_CLAMPS : o.clamps,
    slabHole: true,
    rid: o.rid || 1,
    num: o.num || 1
  };
}
/** The name of the riser of the number n: «Ст К1-n». */
const rsName = n => `Ст К1-${n}`;
/** The next free number of a sewer riser over all the levels. */
function rsNextNum() {
  let n = 0;
  for (const l of LV().list) for (const e of lvEntsOf(l.id)) if (rsIs(e)) n = Math.max(n, e.cfg.num || 0);
  return n + 1;
}
/**
 * A new riser assembly of one level (not in the document): o: { p (the point on the wall face, or the axis when there is no wall), rot, ... rsCfg }.
 * The parts are laid out by rsBuild.
 */
function rsNew(o = {}) {
  const cfg = rsCfg(o);
  return {
    type: 'asm',
    sys: RS_SYS,
    view: RS_VIEW,
    name: o.name || rsName(cfg.num),
    layer: 'Канализация',
    p: o.p ? P(o.p.x, o.p.y) : P(0, 0),
    z: 0,
    rot: o.rot || 0,
    cfg,
    parts: [],
    links: [],
    ext: [],
    v: 1
  };
}

/** The pieces of the pipes of the runs of the layout as items of pkmPutItems (the conversion of sfitAsmParts in sewer-fit.js for the pipes of the riser). */
function rsRunItems(L) {
  const out = [];
  L.runs.forEach((run, ri) => {
    if (run.L < 1) return;
    run.pieces.forEach((pc, pi) => {
      const sd = pc.sd < 0 ? -1 : 1;
      const z = sd < 0 ? run.u3.map(v => -v) : run.u3;
      const J = V3m(run.a3, run.u3, pc.ext ? pc.bj : sd > 0 ? pc.at + pc.L : pc.at);
      const more = pc.ext && pc.nosock ? pc.ext : 0;
      out.push({
        id: `P${ri}_${pi}`,
        run: {
          a: V3m(J, z, -pc.L),
          z,
          len: pc.L + more,
          sock: !!pc.ext && !pc.nosock,
          stock: pc.stock || 0,
          cut: !!pc.cut
        }
      });
    });
  });
  return out;
}
/** The free port of the configuration a that looks straight down (sign −1) or up (+1) and stands lowest / highest: { part, port, q } or null. */
function rsEndPort(kit, a, sign) {
  let best = null;
  for (const pt of a.parts)
    for (const q of kit.ports(pt)) {
      if (q.d[2] * sign < 0.99 || asmLinkOf(a, { part: pt.id, port: q.id })) continue;
      if (!best || q.p[2] * sign > best.q.p[2] * sign) best = { part: pt.id, port: q.id, q };
    }
  return best;
}
/** Puts the library part rec into the free port ref by its port `mine` and renames it to id; returns the part or null. */
function rsPutAt(kit, a, rec, ref, mine, id) {
  const m = libModelInfo(rec);
  if (!m) return null;
  const probe = kit.make('lib', { prm: { sys: 'k', rec } });
  const idx = kit
    .ports(probe)
    .filter(q => !q.closed)
    .findIndex(q => q.id === mine);
  if (idx < 0) return null;
  const pt = asmInsertAt(kit, a, 'lib', ref, idx, { sys: 'k', rec });
  if (!pt) return null;
  for (const l of a.links) for (const r of [l.a, l.b]) if (r.part === pt.id) r.part = id;
  pt.id = id;
  return pt;
}
/** The foot of the riser: the elbow 87,5° or two elbows 45° that turn the riser into the outlet; the outlet looks along cfg.footDir. Returns the messages. */
function rsFoot(kit, a, c) {
  if (!c.foot) return [];
  const end = rsEndPort(kit, a, -1);
  if (!end) return ['Низ стояка занят: отвод выпуска не поставлен'];
  const dir = rkDirXY({ dir: c.footDir, a: c.footA });
  const angs = c.foot === '2x45' ? [45, 45] : [87.5];
  let ref = end;
  for (let i = 0; i < angs.length; i++) {
    const m = pkElbowRec(RS_D, angs[i]);
    if (!m) return [`В серии нет отвода DN${RS_D} ${String(angs[i]).replace('.', ',')}°`];
    const id = i ? 'FT' + i : 'FT';
    // the plain end of the riser goes into the socket b of the elbow, its spigot a looks to the outlet
    const pt = rsPutAt(kit, a, m.id, ref, 'b', id);
    if (!pt) return ['Отвод выпуска не встал на низ стояка'];
    asmAim(kit, a, id, 'b', 'a', [dir[0], dir[1], i || angs.length === 1 ? 0 : -1]);
    ref = { part: id, port: 'a' };
  }
  return [];
}
/** The head of the riser: the cap PKM in the socket at the top (cfg.head = 'cap'); the vent pipe without a cap otherwise. Returns the messages. */
function rsHead(kit, a, c) {
  if (c.head !== 'cap') return [];
  const end = rsEndPort(kit, a, 1);
  if (!end) return [];
  const m = pkFind('cap', mt => mt.dn.a === RS_D);
  if (!m) return [`В серии нет заглушки DN${RS_D}`];
  const pt = rsPutAt(kit, a, m.id, end, m.ports[0].id, 'CP');
  return pt ? [] : ['Заглушка не встала на верх стояка'];
}
/**
 * The clamps of the riser: cfg.clamps of them on the height of the riser in its level (from the floor or its foot to its head), evenly, each on the
 * plain part of a pipe nearest to its place (not on a socket, not in a fitting); the clamp is fixed to the nearest wall or slab of the level (pkmClampAt).
 */
function rsClamps(kit, e, a, c) {
  const n = Math.max(0, Math.round(+c.clamps || 0));
  if (!n) return [];
  const pipes = a.parts.filter(pt => pt.k === 'run' && Math.abs(pt.r[2][2]) > 0.99 && pt.prm.len > 60);
  if (!pipes.length) return [];
  const lo = Math.max(+c.zb || 0, 0),
    hi = +c.top || 0;
  if (!(hi > lo)) return [];
  const probe = { ...e, parts: a.parts, links: a.links };
  const out = [];
  for (let k = 0; k < n; k++) {
    const z = lo + ((k + 1) * (hi - lo)) / (n + 1);
    let best = null;
    for (const pt of pipes) {
      const z0 = Math.min(pt.p[2], pt.p[2] + pt.r[2][2] * pt.prm.len),
        z1 = Math.max(pt.p[2], pt.p[2] + pt.r[2][2] * pt.prm.len);
      const zc = Math.max(z0 + 30, Math.min(z1 - 30, z));
      if (z1 - z0 < 60) continue;
      const g = Math.abs(zc - z);
      if (!best || g < best.g) best = { pt, zc, g };
    }
    if (!best) continue;
    const s = (best.zc - best.pt.p[2]) / best.pt.r[2][2];
    const r = pkmClampAt(kit, probe, best.pt.id, s, { clip: c.clip || 'm8' });
    if (!r.part) continue;
    r.part.id = 'C' + k;
    out.push(r.part);
  }
  return out;
}
/** The id of the level the element e stands on (the open level first), or null. */
function rsLevelOf(e) {
  const L = LV();
  if (S.ents.includes(e)) return L.cur;
  const l = L.list.find(x => lvEntsOf(x.id).includes(e));
  return l ? l.id : null;
}
/**
 * Lays the parts of the riser e out again by its parameters (cfg): the parts and the links are replaced, the dockings of the ports that are still there
 * are kept. The surfaces of the clamps are looked for on the level of the riser. Returns { ok, msgs } (ok false — the parts stay as they were: the
 * library has no part of the series the riser needs).
 */
export function rsBuild(e) {
  const Y = asmSys(RS_SYS);
  if (!Y || !rsIs(e)) return { ok: false, msgs: ['Не стояк'] };
  const kit = Y.kit,
    c = e.cfg;
  const tees = rsTees(e);
  const L = rkLayout(e, tees);
  if (!L) return { ok: false, msgs: ['Стояк не серии POLO-KAL NG'] };
  if (L.fits.some(f => !f.parts.length))
    return { ok: false, msgs: ['В библиотеке нет фитинга серии POLO-KAL NG для этого стояка'] };
  const items = [];
  for (const f of L.fits) {
    const base = f.kind === 'rev' ? 'RV' : 'T' + tees[f.ports[0].i].id;
    f.parts.forEach((p, k) => items.push({ id: k ? base + 'e' : base, rec: p.m.id, xf: p.xf }));
  }
  items.push(...rsRunItems(L));
  const a = { parts: [], links: [] };
  pkmPutItems(kit, a, items, RS_D, null);
  pkmSeat(kit, a);
  const msgs = [...rsFoot(kit, a, c), ...rsHead(kit, a, c)];
  const lv = rsLevelOf(e);
  const put = () => rsClamps(kit, e, a, c);
  const cl = lv == null || lv === LV().cur ? put() : withLevel(lv, put);
  a.parts.push(...cl);
  e.parts = a.parts;
  e.links = a.links;
  const have = new Set(a.parts.flatMap(pt => kit.ports(pt).map(q => pt.id + ':' + q.id)));
  e.ext = (e.ext || []).filter(x => have.has(x.part + ':' + x.port));
  return {
    ok: true,
    msgs: [...msgs, ...L.fits.filter(f => f.shift).map(() => 'Детали стояка сдвинуты: см. проверки')]
  };
}
/** The seat of the free socket at the head of the riser e (its port point, the height from the floor of its level), or null. */
export function rsHeadSeat(e) {
  const kit = asmSys(RS_SYS).kit;
  const end = rsEndPort(kit, e, 1);
  return end ? end.q.p[2] : null;
}
/**
 * The tip of the lowest end of the riser e (the height from the floor of its level): the plain end of its lowest pipe, or of the tee that stands at its
 * very bottom; cfg.zb when it has none.
 */
export function rsFootTip(e) {
  const kit = asmSys(RS_SYS).kit;
  const end = rsEndPort(kit, e, -1);
  return end ? end.q.tip[2] : +e.cfg.zb || 0;
}

/**
 * The connection points of the riser e in the format of the fixtures (pipes.js: portsBy): the branches of its tees in the order of cfg.tees — the point
 * is the tip of the pipe in the socket of the part, rk is what the pipe needs at its end (riser-sewer.js: rkPorts).
 */
function rsPorts(e) {
  const W = asmW(e);
  return rkPorts(e, rsTees(e)).map(q => {
    if (!q) return q;
    const w = W.pt([q.x, q.y, q.z]);
    return { ...q, p: P(w[0], w[1]), z: w[2], fix: e };
  });
}

/* ---- a riser through the levels ---- */
/** The underside of the slab of the level l from its floor, mm: the riser of the level starts there (as the old riser did: rkSpan). */
const rsBase = l => (l.top ?? -80) - (l.slab || 200);
/**
 * The levels of a riser from the level a to the level b (ids, in any order) sorted bottom up, with the ends of the riser in each: [{ lv, zb, top }] —
 * the lowest starts at zb0 (under its slab by default), the highest ends at top1 (the height of its level by default), the riser of a level ends where
 * the riser of the level above starts (its end then stands in the socket of the one below: rsAddLevels takes the seat into account).
 */
export function rsSpans(a, b, zb0, top1) {
  const all = LV()
    .list.slice()
    .sort((p, q) => p.z - q.z);
  const ia = all.findIndex(l => l.id === a),
    ib = all.findIndex(l => l.id === b);
  if (ia < 0 || ib < 0) return [];
  const ls = all.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
  return ls.map((l, i) => {
    const nx = ls[i + 1];
    return {
      lv: l,
      zb: i === 0 && zb0 != null ? zb0 : rsBase(l),
      top: nx ? nx.z - l.z + rsBase(nx) : top1 != null ? top1 : l.h || 3000
    };
  });
}
/**
 * Which levels of a riser of n levels get an inspection tee (СП 30.13330.2020, п. 18.26 — «Нормы MEP — канализация», раздел 8): the lowest and the
 * highest; in a building of five levels and more — not less than every three levels too. Returns the indices from the bottom.
 */
function rsRevLevels(n) {
  const out = new Set([0, n - 1]);
  if (n >= 5) for (let i = 3; i < n - 1; i += 3) out.add(i);
  return [...out].filter(i => i >= 0 && i < n).sort((a, b) => a - b);
}
/**
 * Puts a riser through the levels a … b at the plan point o.p (the axis; o.wall — { p, rot, y }: the point on the wall face, the turn and the distance
 * to the axis when the riser stands at a wall): one assembly a level, the parts laid out, the levels linked through the slabs. o: { a, b (level ids),
 * zb, top (the lowest end and the highest end), tees (the branches of every level), rev (the height of the inspection tee; the levels by the norm:
 * rsRevLevels), revAll (an inspection tee on every level), foot, footDir, head, clamps }. The caller takes the undo step and calls changed().
 * Returns { list: [{ lv, e }], msgs }.
 */
export function rsAddLevels(o) {
  const spans = rsSpans(o.a, o.b, o.zb, o.top);
  if (!spans.length) return { list: [], msgs: ['Этажи стояка не найдены'] };
  const num = rsNextNum();
  const revAt = new Set(o.revAll ? spans.map((_, i) => i) : rsRevLevels(spans.length));
  const list = [],
    msgs = [];
  const at = o.wall || { p: o.p, rot: 0, y: 0 };
  spans.forEach((sp, i) => {
    const e = rsNew({
      p: at.p,
      rot: at.rot,
      y: at.y,
      zb: sp.zb,
      top: sp.top,
      tees: o.tees,
      rev: revAt.has(i) ? (o.rev == null ? RS_REV : o.rev) : 0,
      foot: i === 0 ? o.foot : '',
      footDir: o.footDir,
      head: i === spans.length - 1 ? o.head : '',
      clamps: o.clamps,
      rid: num,
      num
    });
    list.push({ lv: sp.lv, e, sp });
  });
  // the end of the riser of a level stands in the socket at the head of the riser of the level below: the head is taken up or down by the depth of the seat
  for (const { lv, e } of list) {
    rsPush(lv.id, e);
    msgs.push(...rsBuildOn(lv, e).msgs);
  }
  for (let i = 0; i + 1 < list.length; i++) {
    const { lv, e } = list[i],
      nx = list[i + 1];
    const seat = rsHeadSeat(e);
    const want = nx.lv.z - lv.z + rsFootTip(nx.e);
    if (seat != null && Math.abs(seat - want) > 0.05) {
      e.cfg.top = Math.round((e.cfg.top + want - seat) * 100) / 100;
      rsBuildOn(lv, e);
    }
  }
  rsJoin(list);
  return { list, msgs };
}
/** Puts the element e into the level lvId (the open level — through the document, another one — into its list). */
function rsPush(lvId, e) {
  return lvPush(lvId, e);
}
/** Links the risers of the neighbouring levels of the list through the slabs (the owner of the links of the assemblies answers the hook asmLevelJoin). */
export function rsJoin(list) {
  if (!uiHooks.asmLevelJoin) return 0;
  let n = 0;
  for (const { lv, e } of list) n += uiHooks.asmLevelJoin(e, lv.id) || 0;
  return n;
}

/* ---- the old riser (a fixture riserK) → the riser assembly ---- */
/** The branches «влево» / «вправо» of the old riser in the right-handed axes of the assembly. */
const RS_SWAP = {
  left: 'right',
  right: 'left',
  frontleft: 'frontright',
  frontright: 'frontleft',
  backleft: 'backright',
  backright: 'backleft'
};
/**
 * The riser assembly that stands for the old sewer riser f (a fixture riserK of the level lv): the same place, height, branches, inspection tee and
 * hole; the series POLO-KAL NG (a riser of the parametric series pp takes it). Returns { e } or { why } when it cannot be converted (the library has no
 * part of the series the riser needs) — the old riser then stays with the remark «старый стояк — замените».
 */
function rsFromFix(f, lv) {
  const c = f.cfg || {};
  const e = rsNew({
    p: f.p,
    rot: (f.rot || 0) + Math.PI,
    y: c.y || 0,
    zb: rsBase(lv),
    top: c.top || lv.h || 3000,
    tees: rkTees(f).map(t => ({ ...t, dir: RS_SWAP[t.dir] || t.dir || 'front' })),
    rev: +c.rev || 0,
    clamps: c.sclon === '0' || c.sat === 'none' ? 0 : RS_CLAMPS
  });
  e.id = f.id;
  if (f.layer) e.layer = f.layer;
  if (c.sclip) e.cfg.clip = c.sclip;
  if (f.host != null) e.host = f.host;
  return e;
}
/**
 * The migration of a project: every old sewer riser (fixture riserK) of every level becomes the riser assembly with the same id (the links of the
 * other elements by the id stay); the risers of the neighbouring levels on one axis get one number and are linked through the slab. A riser that
 * cannot be converted stays as it is (its remark: checks-plumbing.js). Returns the number converted.
 */
export function rsMigrate() {
  const L = LV();
  const done = [];
  // the numbers of the risers there are before (the converted ones are numbered after them)
  const num0 = rsNextNum() - 1;
  for (const l of L.list) {
    const ents = lvEntsOf(l.id);
    for (let i = 0; i < ents.length; i++) {
      const f = ents[i];
      if (f.type !== 'fix' || f.kind !== 'riserK') continue;
      const e = rsFromFix(f, l);
      ents[i] = e;
      const r = l.id === L.cur ? rsBuild(e) : withLevel(l.id, () => rsBuild(e));
      if (!r.ok) {
        ents[i] = f;
        f.cfg.old = r.msgs[0] || 'нет деталей серии';
        continue;
      }
      done.push({ lv: l, e });
    }
  }
  if (!done.length) return 0;
  // one number a riser: the levels on one axis (bottom up) take the number of the lowest
  const sorted = done.slice().sort((p, q) => p.lv.z - q.lv.z);
  let num = num0;
  const seen = new Set();
  for (const x of sorted) {
    if (seen.has(x)) continue;
    num++;
    const group = [x];
    let cur = x;
    for (;;) {
      const nx = sorted.find(
        y => !seen.has(y) && y !== cur && y.lv.z > cur.lv.z && dist(rsAxis(y.e), rsAxis(cur.e)) < RS_AXIS
      );
      if (!nx) break;
      group.push(nx);
      seen.add(nx);
      cur = nx;
    }
    seen.add(x);
    for (const g of group) {
      g.e.cfg.num = g.e.cfg.rid = num;
      g.e.name = rsName(num);
    }
  }
  documentState.docVer++;
  return done.length;
}

/* ---- the view «стояк» of the assembly: the plan sign, the properties, the checks ---- */
/** The directions of a branch for the panel. */
const RS_DIRS = [
  ['front', 'от стены'],
  ['left', 'влево'],
  ['right', 'вправо'],
  ['back', 'к стене, сквозь неё'],
  ['frontleft', 'от стены влево 45°'],
  ['frontright', 'от стены вправо 45°'],
  ['backleft', 'к стене влево 45°'],
  ['backright', 'к стене вправо 45°']
];
/**
 * The choice of the side of a branch for a panel: the eight sides, and the angle of a branch turned by hand to another one («угол 37°») in the place of
 * the side nearest to it. t — { dir, a } (riser-sewer.js: rkDirXY).
 */
export function rsDirOpts(t) {
  if (t.a == null) return RS_DIRS;
  const a = rkAngOf(t),
    near = rkSideOf(a),
    even = Math.abs(rkAngOf({ dir: near }) - a) < 0.01 || Math.abs(Math.abs(a) - 180) < 0.01;
  return RS_DIRS.map(([k, n]) => [
    k,
    k === near && !even ? `угол ${String(a).replace('.', ',').replace('-', '−')}°` : n
  ]);
}
/** The levels (names) a riser stands on: the assemblies of its number on all the levels, bottom up. */
function rsLevels(e) {
  const out = [];
  for (const l of LV()
    .list.slice()
    .sort((p, q) => p.z - q.z))
    if (lvEntsOf(l.id).some(x => rsIs(x) && x.cfg.rid === e.cfg.rid)) out.push(l.n);
  return out;
}
/** The text of the caption of the riser on the plan: «Ст К1-1, Ø110». */
const rsCaption = e => `${e.name || rsName(e.cfg.num)}, Ø${RS_D}`;
/** The record of the view 'riser' of the assembly (assembly/asm-type.js: asmViewOf). */
export const RS_VIEW_REC = {
  n: 'Стояк',
  /** The sign of the riser on the plan over its parts: the dashed ring of the riser and the caption «Ст К1-1, Ø110». */
  draw(e, color, o, ghost) {
    if (ghost) return;
    const a = w2s(rsAxis(e)),
      k = view.k;
    const r = Math.max(7, 90 * k);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = o.sel || o.hover ? 1.8 : 1.1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(a.x, a.y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(a.x, a.y, Math.max(3.5, (RS_D / 2) * k), 0, TAU);
    ctx.stroke();
    if (k > 0.03) {
      ctx.fillStyle = color;
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(rsCaption(e), a.x + r + 4, a.y - r - 2);
    }
    ctx.restore();
  },
  panel(e) {
    const c = e.cfg;
    const rows = [
      ['Название', 'name', 't'],
      ['Этажи', esc(rsLevels(e).join(', ') || '—'), 'r'],
      ['Труба', `DN${RS_D} Poloplast POLO-KAL NG`, 'r'],
      ['От стены до оси, мм', 'cfg.y', 'n'],
      ['Низ, мм от пола этажа', 'cfg.zb', 'n'],
      ['Верх, мм от пола этажа', 'cfg.top', 'n'],
      ['Ревизия на высоте, мм (0 — нет)', 'cfg.rev', 'n'],
      [
        'Внизу',
        'cfg.foot',
        's',
        [
          ['', 'труба дальше вниз'],
          ['87', 'выпуск: отвод 87,5°'],
          ['2x45', 'выпуск: два отвода 45°']
        ]
      ],
      ...(c.foot ? [['Выпуск смотрит', 'cfg.footDir', 's', rsDirOpts({ dir: c.footDir, a: c.footA })]] : []),
      [
        'Вверху',
        'cfg.head',
        's',
        [
          ['', 'вытяжная часть (открыта)'],
          ['cap', 'заглушка PKM']
        ]
      ],
      ['Хомутов на этаж', 'cfg.clamps', 'n']
    ];
    rsTees(e).forEach((t, i) => {
      const P_ = `cfg.tees.${i}.`;
      rows.push(
        ['', `<b>Тройник ${escNum(i + 1)}</b>`, 'r'],
        ['Высота оси отвода, мм', P_ + 'z', 'n'],
        [
          'Угол',
          P_ + 'ang',
          's',
          [
            [45, '45° (с отводом 45°)'],
            [90, '87,5°']
          ]
        ],
        [
          'Отвод',
          P_ + 'dn',
          's',
          [
            [50, 'DN50'],
            [110, 'DN110']
          ]
        ],
        ['Сторона', P_ + 'dir', 's', rsDirOpts(t)],
        ['Угол от стены, ° (влево +)', P_ + 'a', 'n']
      );
    });
    return xGroups(e, [
      ['Стояк', 'riser', rows],
      [
        'Тройники',
        'risert',
        `<div class="btnrow"><button class="btn" data-xa="rsadd">+ Тройник</button> <button class="btn" data-xa="rsdel">− последний</button></div>` +
          `<div class="hint">Вакуумного клапана и противопожарных муфт в библиотеке серии нет — не ставятся.</div>`
      ]
    ]);
  },
  /** A parameter of the riser changed in the panel: the parts are laid out again. */
  onSet(e, path) {
    if (!/^cfg\./.test(path)) return;
    // the side chosen in the list takes the angle set by hand away, the angle typed gives the nearest side
    const m = /^cfg\.tees\.(\d+)\.(dir|a)$/.exec(path),
      t = m && rsTees(e)[+m[1]];
    if (t && m[2] === 'dir') delete t.a;
    else if (t) t.dir = rkSideOf(t.a);
    if (path === 'cfg.footDir') delete e.cfg.footA;
    rsBuild(e);
  },
  /** The buttons «+ Тройник» / «− последний». */
  action(e, a) {
    const T = rsTees(e);
    if (a === 'rsadd') {
      pushUndo();
      const l = T.slice().sort((p, q) => q.z - p.z)[0];
      T.push({ z: (l ? +l.z : 300) + 400, dn: 50, ang: 45, dir: 'front' });
      rsTees(e);
      rsBuild(e);
      changed();
    } else if (a === 'rsdel' && T.length > 1) {
      pushUndo();
      T.pop();
      rsBuild(e);
      changed();
    }
  },
  /**
   * The checks of the riser: the ports of its tees, its head and its foot wait open for the lines and the levels (no remark for them); the remarks of
   * the layout of the series (the fittings that do not fit at their heights, the clamp at the wall: riser-sewer.js rkChecks) are added.
   */
  checks(e, out) {
    const res = out.filter(c => !/открыт — подключите/.test(c.msg));
    for (const m of rkChecks(e, rsTees(e)))
      if (!/далеко до опоры/.test(m)) res.push({ sev: 'warn', msg: m, part: null });
    return res;
  }
};
portsBy.set(RS_VIEW, rsPorts);

/* ---- the levels of the risers linked; the riser of a demo project ---- */
/** Lays the riser e of the level l out again (on its level: the surfaces of the clamps are those of the level). */
export function rsBuildOn(l, e) {
  return l.id === LV().cur ? rsBuild(e) : withLevel(l.id, () => rsBuild(e));
}
/**
 * Links the risers of one number on the neighbouring levels that are not linked yet: the head of the lower one is taken to the seat where the end of
 * the upper one stands (its socket takes it), then the two are linked through the slab (uiHooks.asmLevelJoin). Called when a project is opened after
 * the old risers are converted (rsMigrate) and by the demo projects. Returns the number of the links made.
 */
export function rsLinkAll() {
  if (!uiHooks.asmLevelJoin) return 0;
  const ls = LV()
    .list.slice()
    .sort((p, q) => p.z - q.z);
  const by = new Map();
  ls.forEach((l, i) => {
    for (const e of lvEntsOf(l.id)) if (rsIs(e)) by.set(e.cfg.rid, [...(by.get(e.cfg.rid) || []), { l, i, e }]);
  });
  let n = 0;
  for (const g of by.values()) {
    g.sort((p, q) => p.i - q.i);
    for (let k = 0; k + 1 < g.length; k++) {
      const lo = g[k],
        up = g[k + 1];
      if (up.i !== lo.i + 1 || dist(rsAxis(lo.e), rsAxis(up.e)) > RS_AXIS) continue;
      if ((lo.e.ext || []).some(x => x.to && x.to.lv === up.l.id)) continue;
      const want = up.l.z - lo.l.z + rsFootTip(up.e);
      const seat = rsHeadSeat(lo.e);
      if (seat != null && Math.abs(seat - want) > 0.05) {
        lo.e.cfg.top = Math.round((lo.e.cfg.top + want - seat) * 100) / 100;
        rsBuildOn(lo.l, lo.e);
      }
      n += uiHooks.asmLevelJoin(lo.e, lo.l.id) || 0;
    }
  }
  if (n) documentState.docVer++;
  return n;
}
/**
 * The riser of a demo project on the level being built (samples/*.js): E — the adder of the sample (it gives the id and the layer); o: { p (the point
 * on the wall face), rot (the turn of a fixture at that wall: its y looks into the room), y (the axis from the face), num (one number for the levels of
 * one riser), tees, rev, foot, head }. The levels are linked when the project is finished (rsLinkAll by the migration). Returns the element.
 */
export function rsDemo(E, o) {
  const l = LV().list.find(x => x.id === LV().cur) || LV().list[0];
  const e = rsNew({
    p: o.p,
    rot: (o.rot || 0) + Math.PI,
    y: o.y || 0,
    zb: rsBase(l),
    top: o.top || l.h || 3000,
    tees: o.tees,
    rev: o.rev == null ? RS_REV : o.rev,
    foot: o.foot,
    head: o.head,
    rid: o.num || 1,
    num: o.num || 1
  });
  const el = E('Канализация', e);
  rsBuild(el);
  return el;
}
/**
 * The footprint of the riser e in the plan for the auto route (an obstacle the lines go round, as the old riser was: its ring Ø180 and the stubs of
 * its branches 110 mm long, risers.js FIXK.riserK.plan): the convex hull in the level.
 */
export function rsHull(e) {
  const W = asmW(e),
    y = e.cfg.y || 0,
    pts = [];
  for (let i = 0; i < 12; i++) pts.push(W.pt([Math.cos((i / 12) * TAU) * 90, y + Math.sin((i / 12) * TAU) * 90, 0]));
  for (const t of rsTees(e)) {
    const d = rkDirXY(t);
    pts.push(W.pt([d[0] * 110, y + d[1] * 110, 0]));
  }
  return convexHull(pts.map(q => P(q[0], q[1])));
}
