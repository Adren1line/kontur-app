/**
 * blocks/mep/mepm-riser
 *
 * The sewer riser in the MEP mode as an object that is edited: it is taken by a click (the first — the whole riser, the second — a part of it), turned
 * about its axis (the whole of it on all the levels or on this one, or one tee / outlet / inspection tee), moved in the plan, its heights are changed, a
 * tee is added or taken away. The parameters and the parts belong to plumbing: the edits go through the record of the series (`riser` of asmSystem,
 * plumbing/asm-riser-edit.js). Here are the undo step, the branches docked with the riser (mepmRiserDo: a branch made by a sketch is assembled again, one
 * put together by hand is led to the port by the solver of «Выставить», one that cannot follow stays and is shown), the handles over the 3D window (the
 * ring, the floor, the heights; while one is dragged only a ghost moves, everything is computed when it is let go) and the command «+ Тройник».
 */
import { S, documentState, visible } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { changed, pushUndo, undo } from '../../core/history.js';
import { query } from '../../core/query.js';
import { asmBodies, asmClash, asmDocks, asmSys, asmW, routeHits } from '../assembly/index.js';
import { lvCur, lvEntsOf, withLevel } from '../building/index.js';
import { placeOnWall } from '../commands/index.js';
import { log } from '../uikit/index.js';
import { V3, req3 } from '../view3d/index.js';
import {
  MEPM,
  MEPV,
  mepmAlignPlan,
  mepmAsm,
  mepmAxisT,
  mepmDraw,
  mepmLockGuard,
  mepmPickAt,
  mepmProjW,
  mepmRayW,
  mepmRect,
  mepmXPorts,
  skCommit,
  skOf,
  skSolve
} from './index.js';

/** What the editor gives to this file (mepm-ed.js fills it): refresh(), select(ids), tool(tool), hint(text), side(). */
export const MEPRV = { refresh() {}, select() {}, tool() {}, hint() {}, side() {} };
/**
 * The state of the edit of the riser (not a part of the document): all — the edits go to all the levels, whole — the whole riser is selected, back — the
 * assembly that was edited before the riser was taken, step — the step of the arrows, mm, drag — the handle being dragged, torn — what the last edit has
 * parted: { depth (of the undo list before it), list: [{ lv, asm, part, port, n, why }] }.
 */
export const MEPR = { all: true, whole: false, back: null, step: 50, drag: null, hot: null, torn: null };
const RS_STEP = 15;
/** A deep copy of plain data. */
const rsClone = x => JSON.parse(JSON.stringify(x));
/** An angle in words: «30°», «−7,5°». */
const rsDeg = a =>
  `${String(Math.round(a * 10) / 10)
    .replace('.', ',')
    .replace('-', '−')}°`;

/** The riser being edited in the mode, or null. */
export function mepmRiser() {
  const e = mepmAsm(),
    Y = e && e.view === 'riser' ? asmSys(e.sys) : null;
  return Y && Y.riser && Y.riser.turn ? e : null;
}
/** The edits of the riser by its series (plumbing/asm-riser-edit.js). */
export const mepmRiserR = e => asmSys(e.sys).riser;
/** Is the whole riser selected (not a part of it). */
export const mepmRiserWhole = () => !!(MEPR.whole && MEPM.ed.sel.length && mepmRiser());
/** The ids of the parts the selection of the whole riser is shown by. */
const rsAllIds = e => e.parts.map(p => p.id);
/** The levels the edits go to: all of the riser, or the open one. */
const rsScope = (e, list) => (MEPR.all ? list : list.filter(x => x.e === e));

/** Takes the riser e whole (the assembly edited before is remembered: it comes back when the riser is let go). */
function rsTake(e) {
  const cur = mepmAsm();
  if (!cur || cur.view !== 'riser') MEPR.back = cur ? cur.id : null;
  MEPM.asm = e.id;
  MEPM.port = null;
  MEPR.whole = true;
  MEPM.ed.sel = rsAllIds(e);
  MEPRV.refresh();
}
/** Lets the riser go: the assembly edited before it comes back. Returns true when there was one to let go. */
export function mepmRiserLeave() {
  if (!mepmRiser()) return false;
  MEPR.whole = false;
  MEPM.asm = MEPR.back != null && S.ents.some(x => x.id === MEPR.back) ? MEPR.back : null;
  MEPR.back = null;
  MEPM.ed.sel = [];
  MEPM.port = null;
  MEPRV.refresh();
  return true;
}
/** The selection of the editor was set to ids: the whole riser or its parts. */
export function mepmRiserSelected(ids) {
  const e = mepmRiser();
  MEPR.whole = !!e && ids.length > 1 && ids.length === e.parts.length;
}
/** After the document changed: the parts of a riser selected whole are those it has now; when its selected part is gone the whole of it is selected. */
export function mepmRiserSync() {
  const e = mepmRiser();
  if (!e) MEPR.whole = false;
  else if (!MEPM.ed.sel.length && !MEPM.ed.tool && !MEPM.ro) MEPR.whole = true;
  if (!e) return;
  if (MEPR.whole) MEPM.ed.sel = rsAllIds(e);
}
/** The riser of the level under the cursor: { e, pk (mepmPickAt) } or null; from a riser the other assemblies of the system are found too (`any`). */
function rsPick(ev, any) {
  let best = null;
  for (const o of query('asm', x => x.sys === MEPM.sysId && x.parts && visible(x))) {
    if (o.view !== 'riser' && !any) continue;
    const pk = mepmPickAt(ev, o);
    if (pk && (!best || pk.key < best.pk.key)) best = { e: o, pk };
  }
  return best;
}
/**
 * A click without a command: on a riser — it is taken whole, a click on a part of the riser taken — that part; on another assembly from a riser — that
 * assembly, on an empty place — the riser is let go. Returns true when the click was taken.
 */
export function mepmRiserTap(ev) {
  if (MEPM.ro || MEPM.ed.tool) return false;
  const cur = mepmAsm(),
    rs = mepmRiser();
  const h = rsPick(ev, !!rs);
  if (!h) return rs ? mepmRiserLeave() : false;
  if (h.e === rs) {
    if (!MEPM.ed.sel.length) rsTake(rs);
    else MEPRV.select([h.pk.part]);
    return true;
  }
  if (h.e.view === 'riser') {
    const own = cur ? mepmPickAt(ev, cur) : null;
    if (own && own.key <= h.pk.key) return false;
    rsTake(h.e);
    return true;
  }
  MEPR.back = null;
  MEPR.whole = false;
  MEPM.asm = h.e.id;
  MEPM.ed.sel = [h.pk.part];
  MEPRV.refresh();
  return true;
}
/** Takes the riser of the id whole (a click on the port of its tee). Returns false when the element is not a riser. */
export function mepmRiserTake(id) {
  const e = query('asm', x => x.id === id && x.view === 'riser')[0];
  if (!e || MEPM.ro) return false;
  rsTake(e);
  return true;
}

/* ---- one edit: the undo step and the branches ---- */
/** Runs fn with the level lv as the current one. */
const rsOn = (lv, fn) => (lv.id === lvCur().id ? fn() : withLevel(lv.id, fn));
/** The branches docked with the risers of the list: [{ lv, e, a (the assembly), x (its record), tee (the id of the tee) }]. */
function rsBranches(R, list) {
  const out = [];
  for (const { lv, e } of list) {
    const by = new Map([...R.ports(e)].map(([t, k]) => [k, t]));
    for (const a of lvEntsOf(lv.id))
      if (a !== e && a.type === 'asm')
        for (const x of a.ext || [])
          if (x.to && x.to.lv == null && x.to.ent === e.id) out.push({ lv, e, a, x, tee: by.get(x.to.port) });
  }
  return out;
}
/** The docking x of the assembly a now: { p, d — the port of the riser (the point, the way it looks), e — the way the end of the branch looks, gap }, or null. */
function rsDockAt(a, x) {
  const q = asmDocks(a).find(k => k.x === x);
  if (!q || !q.mine || !q.port) return null;
  const o = q.port;
  return { p: [o.p.x, o.p.y, o.z || 0], d: o.dirW || o.dir || q.mine.d.map(v => -v), e: q.mine.d, gap: q.gap };
}
/** Has the port of the docking b moved or turned away from its place before the edit (b.was). */
function rsMoved(b) {
  const n = rsDockAt(b.a, b.x),
    w = b.was;
  if (!n || !w) return true;
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  return far(n.p, w.p) > 0.3 || far(n.d, w.d) > 0.003;
}
/** Assembles the sketch the assembly a was made by again, with its branches on the same tees; returns the reason when it does not come out. */
function rsBySketch(a, bs, depth) {
  const sk = skOf(a.sys),
    s = skSolve(a.sys);
  if (s.err) return s.err;
  const n = s.r.chains.filter(c => c.ok).length;
  const on = new Set(s.r.ext.map(x => (x.to.tap ? x.to.tap.move : x.to.port)));
  if (n < ((sk.built.sum || {}).ok || 0) || !bs.every(b => on.has(b.tee) || on.has(b.x.to.port))) {
    const p = s.r.probs[0];
    return p ? p.msg : 'трасса к этому месту не собирается';
  }
  skCommit(a.sys, s, depth, true);
  return '';
}
/**
 * What the assembly a stands in: Map(the obstacle and its kind → how deep, mm) — the walls along it, the slabs, the fixtures, the other pipes, the riser it is docked with (but for the part
 * that stands in its socket), as «Собрать» of a sketch judges them (RouteSeries.env, routeHits).
 */
function rsHits(a) {
  const Y = asmSys(a.sys),
    out = new Map();
  if (!Y.route || !Y.route.env) return out;
  const env = Y.route.env(new Set([a.id]));
  const ends = new Map((a.ext || []).map(x => [x.part, x.to.ent]));
  for (const l of a.links)
    for (const [p, q] of [
      [l.a.part, l.b.part],
      [l.b.part, l.a.part]
    ])
      if (ends.has(p) && !ends.has(q)) out.set(q, ends.get(p));
  // the parts next to the docked ones stand at the riser or the fixture too
  const near = new Map([...out, ...ends]);
  out.clear();
  for (const b of asmBodies(a)) {
    if (!b.a) continue;
    const level = Math.abs(b.b[2] - b.a[2]) < Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) * 0.2;
    for (const h of routeHits({ ...b, level }, env, new Set([a.id, near.get(b.part)]))) {
      if (h.soft || h.k === 'face') continue;
      const k = h.k + ':' + (h.o.id != null ? h.o.id : h.n);
      out.set(k, { k: h.k, n: h.n, mm: Math.max(h.mm, (out.get(k) || { mm: 0 }).mm) });
    }
  }
  return out;
}
/** Leads the end of the assembly a docked by the record b.x to its port by the solver of «Выставить»; returns the reason when it does not come out. */
function rsByHand(a, b) {
  const Y = asmSys(a.sys),
    c = { ...a, ext: a.ext.filter(x => x !== b.x) };
  const w = mepmXPorts(a, Y).find(q => q.ent === b.e.id && q.port === b.x.to.port);
  if (!w) return 'у стояка нет этого отвода';
  const k = Y.xport ? Y.xport(w.raw) : null;
  // the end goes to the bottom of the socket at the angle it stood in it (the slope of the branch), turned with the riser
  const d1 = rsDockAt(a, b.x).d,
    t = Math.atan2(d1[1], d1[0]) - Math.atan2(b.was.d[1], b.was.d[0]),
    d = b.was.e;
  const dw = [Math.sin(t) * d[1] - Math.cos(t) * d[0], -Math.sin(t) * d[0] - Math.cos(t) * d[1], -d[2]];
  const B = { ...w, used: false, pw: w.raw.seat || w.pw, ...(k ? { conn: k.conn } : {}), dw };
  const plan = mepmAlignPlan(Y, c, { part: b.x.part, port: b.x.port }, B);
  if (!plan.ok) return plan.err + (plan.hint ? ': ' + plan.hint : '');
  const n = { ...a, ...rsClone(plan.cfg) };
  const lk = mepmLockGuard(Y, a, n);
  if (lk) return lk;
  if (asmClash(n).length > asmClash(a).length) return 'детали ветки встали бы одна в другую';
  for (const [key, h] of rsHits(n))
    if (h.mm > (b.hits.get(key) || { mm: 0 }).mm + 2)
      return h.k === 'out'
        ? 'ветка вышла бы наружу, за стену'
        : `ветка прошла бы сквозь: ${h.n} (${Math.round(h.mm)} мм)`;
  for (const p of n.parts) if (p.sk && plan.changed.includes(p.id)) p.man = 1;
  a.parts = n.parts;
  a.links = n.links;
  a.ext = n.ext;
  if (Y.settle) Y.settle(a);
  documentState.docVer++;
  return '';
}
/** Brings the branches to the riser after its parts were laid out again; returns those that have stayed: [{ lv, asm, part, port, n, why }]. */
function rsFollow(R, list, br, depth) {
  const torn = [];
  const ports = new Map(list.map(({ e }) => [e.id, R.ports(e)]));
  // the names of the ports by their tees
  for (const b of br) {
    const to = ports.get(b.e.id).get(b.tee);
    if (!to || to === b.x.to.port) continue;
    const was = b.x.to.port,
      all = (S.x.mepSk || {})[String(b.lv.id)] || {};
    for (const sk of Object.values(all))
      for (const n of sk.nodes) if (n.at && n.at.ent === b.e.id && n.at.port === was) n.at.port = to;
    b.x.to.port = to;
  }
  documentState.docVer++;
  const by = new Map();
  for (const b of br) by.set(b.a, [...(by.get(b.a) || []), b]);
  for (const [a, bs] of by)
    rsOn(bs[0].lv, () => {
      const off = bs.filter(b => !b.bad && !(ports.get(b.e.id).has(b.tee) && !rsMoved(b)));
      if (!off.length) return;
      const sk = skOf(a.sys);
      const made = sk && sk.built && sk.built.asm === a.id && off.every(b => ports.get(b.e.id).has(b.tee));
      const all = made ? rsBySketch(a, off, depth) : '';
      if (made && !all) return void documentState.docVer++;
      for (const b of off) {
        const why = made ? all : ports.get(b.e.id).has(b.tee) ? rsByHand(a, b) : 'тройника больше нет';
        if (!why) continue;
        a.ext = a.ext.filter(x => x !== b.x && !(x.part === b.x.part && x.port === b.x.port));
        torn.push({ lv: b.lv.id, asm: a.id, part: b.x.part, port: b.x.port, n: a.name || 'ветка', why });
      }
      documentState.docVer++;
    });
  return torn;
}
/**
 * One edit of the riser e: fn(R, list) changes its parameters (R — the edits of the series, list — its levels) and returns what was done in words
 * («повернули тройник на 30°»), or '' — nothing. The parts are laid out again, the levels joined, the branches follow; one undo step. o.move — the riser goes to another place.
 * Returns { ok, torn, msgs }.
 */
function mepmRiserDo(e, fn, o = {}) {
  if (!e || MEPM.ro) return { ok: false, torn: [], msgs: [] };
  const R = mepmRiserR(e),
    list = R.of(e),
    depth = documentState.undoS.length,
    redo = documentState.redoS;
  const br = rsBranches(R, list);
  for (const b of br) {
    b.was = rsOn(b.lv, () => rsDockAt(b.a, b.x));
    // an end that was apart before is not led anywhere
    b.bad = !b.was || b.was.gap > 5;
    b.hits = b.bad ? null : rsOn(b.lv, () => rsHits(b.a));
  }
  const sig = () => JSON.stringify(list.map(x => [x.e.p, x.e.rot, x.e.cfg]));
  const s0 = sig();
  pushUndo();
  const did = fn(R, list);
  if (!did || sig() === s0) {
    documentState.undoS.length = depth;
    documentState.redoS = redo;
    MEPRV.refresh();
    return { ok: false, torn: [], msgs: [] };
  }
  const msgs = R.lay(list, !!o.move);
  const torn = rsFollow(R, list, br, depth);
  changed();
  MEPR.torn = torn.length ? { depth, list: torn } : null;
  for (const m of msgs) log(m);
  log(`${e.name}: ${did}${list.length > 1 && (o.move || MEPR.all) && !o.one ? ` (этажей: ${list.length})` : ''}`);
  for (const t of torn) log(`Ветка «${t.n}» отстыкована: ${did}. Причина: ${t.why}`, true);
  MEPRV.refresh();
  return { ok: true, torn, msgs };
}
/** What of the last edit has stayed parted and is still so: the records of MEPR.torn whose end is free. */
export function mepmRiserTorn() {
  const T = MEPR.torn;
  if (!T) return [];
  return T.list.filter(t => {
    const a = lvEntsOf(t.lv).find(x => x.id === t.asm);
    return a && a.parts.some(p => p.id === t.part) && !(a.ext || []).some(x => x.part === t.part && x.port === t.port);
  });
}
/** Can «Вернуть» take the edit back: it is the last step of the undo list. */
export const mepmRiserCanBack = () => !!MEPR.torn && documentState.undoS.length === MEPR.torn.depth + 1;
/** «Вернуть»: takes the edit that has parted a branch back. */
export function mepmRiserBack() {
  if (!mepmRiserCanBack()) return log('После поворота были другие правки: вернитесь к нему по Ctrl+Z', true);
  MEPR.torn = null;
  undo();
  MEPRV.refresh();
}

/* ---- the edits ---- */
/** Turns what is selected on the riser by deg, counterclockwise seen from above: the whole riser, or the tee / the outlet / the inspection tee id. */
export function mepmRiserTurn(deg, id) {
  const e = mepmRiser();
  if (!e || !deg) return { ok: false };
  deg = mepmRiserR(e).norm(deg);
  if (id == null && mepmRiserWhole())
    return mepmRiserDo(e, (R, list) => (R.turn(rsScope(e, list), deg), `повернули стояк на ${rsDeg(deg)}`));
  const pid = id == null ? MEPM.ed.sel[0] : id,
    G = mepmRiserR(e).part(e, pid);
  if (!G || G.a == null) {
    log('Повернуть можно весь стояк, тройник, выпуск или ревизию: труба стояка круглая', true);
    return { ok: false };
  }
  const nm = { tee: G.ids && G.ids.length > 1 ? 'крестовину' : 'тройник', rev: 'ревизию', foot: 'выпуск' }[G.k];
  return mepmRiserDo(e, R => (R.turnPart(e, pid, deg), `повернули ${nm} на ${rsDeg(deg)}`), { one: true });
}
/**
 * The place of the axis at the level point (x, y): at the wall near it — in its axes, not nearer than the clamp of the series; else free, in the axes the
 * riser has. keep — the riser keeps its axes (a step, a typed number): a wall of another direction does not turn it. Returns { p, rot, y, wall }.
 */
function rsPlace(e, x, y, keep) {
  const pt = P(x, y),
    pl = placeOnWall(pt, 'wall'),
    gap = mepmRiserR(e).gap();
  if (pl.host != null) {
    const n = [Math.sin(pl.rot), -Math.cos(pl.rot)],
      rot = pl.rot + Math.PI;
    let d = (x - pl.p.x) * n[0] + (y - pl.p.y) * n[1];
    if (!keep && d > -200 && d < gap + 60) d = gap;
    if (d >= 0 && d <= 400 && (!keep || Math.cos(rot - (e.rot || 0)) > 0.99999))
      return { p: pl.p, rot, y: Math.round(d * 100) / 100, wall: true };
  }
  return { p: pt, rot: e.rot || 0, y: 0, wall: false };
}
/** Puts the axis of the riser at the level point (x, y) on all its levels; keep — see rsPlace. */
function mepmRiserMoveTo(x, y, keep) {
  const e = mepmRiser();
  if (!e || !isFinite(x) || !isFinite(y)) return { ok: false };
  const at = rsPlace(e, x, y, keep);
  return mepmRiserDo(
    e,
    (R, list) => (R.place(list, at), `перенесли стояк${at.wall ? `, ${Math.round(at.y)} мм от стены` : ''}`),
    {
      move: true
    }
  );
}
/** Moves the riser by a step of the arrows: right / up as they are seen in the 3D window (along the axis of the level nearest to them). */
export function mepmRiserStep(right, up, k = 1) {
  const e = mepmRiser();
  if (!e) return { ok: false };
  const m = V3.cam.matrixWorld.elements,
    a = mepmRiserR(e).axis(e);
  // the direction to the right of the screen snapped to an axis of the plan; up — a quarter turn from it
  const r = Math.abs(m[0]) >= Math.abs(m[1]) ? [Math.sign(m[0]) || 1, 0] : [0, Math.sign(m[1])];
  const s = MEPR.step * k;
  return mepmRiserMoveTo(a[0] + (r[0] * right - r[1] * up) * s, a[1] + (r[1] * right + r[0] * up) * s, true);
}
const RS_WORD = { tee: 'высоту тройника', rev: 'высоту ревизии', top: 'верх стояка', zb: 'низ стояка' };
/** Sets the field f ('z', 'a', 'dir', 'dn', 'ang') of the part id of the riser (plumbing/asm-riser-edit.js: reSet). */
export function mepmRiserSet(id, f, v) {
  const e = mepmRiser(),
    G = e ? mepmRiserR(e).part(e, id) : null;
  if (!G) return { ok: false };
  const did = { a: 'повернули', dir: 'повернули', dn: 'сменили диаметр отвода', ang: 'сменили угол тройника' }[f];
  const say =
    f === 'z'
      ? `изменили ${RS_WORD[G.k]}`
      : f === 'a'
        ? `${did} до ${rsDeg(+v)}`
        : f === 'dir'
          ? 'сменили сторону тройника'
          : did;
  const r = mepmRiserDo(e, (R, list) => (R.set(list, e, R.part(e, id), f, v) ? say : ''), { one: true });
  if (!r.ok) log('Стояк не изменён: такое значение не подходит', true);
  return r;
}
/** Sets a parameter of the whole riser typed in its card: 'turn' (the angle), 'x', 'y' (the axis), 'wall' (from the wall), 'top', 'zb', 'rev'. */
export function mepmRiserField(f, v) {
  const e = mepmRiser();
  if (!e || !isFinite(v)) return { ok: false };
  const R = mepmRiserR(e),
    a = R.axis(e),
    c = e.cfg;
  if (f === 'turn') return mepmRiserTurn(R.norm(v - (+c.turn || 0)));
  if (f === 'x') return mepmRiserMoveTo(v, a[1], true);
  if (f === 'y') return mepmRiserMoveTo(a[0], v, true);
  if (f === 'wall')
    return v < 0
      ? { ok: false }
      : mepmRiserDo(
          e,
          (R2, list) => (R2.place(list, { p: e.p, rot: e.rot, y: v }), `перенесли стояк, ${Math.round(v)} мм от стены`),
          { move: true }
        );
  if (f === 'rev') return mepmRiserDo(e, () => ((c.rev = Math.max(0, v)), 'изменили высоту ревизии'), { one: true });
  return mepmRiserDo(e, (R2, list) => (R2.set(list, e, { k: f, z: +c[f] }, 'z', v) ? `изменили ${RS_WORD[f]}` : ''), {
    one: true
  });
}
/**
 * The handle of a riser being edited in the mode: the part id of the riser (a tee — its height, the highest pipe — the head, the lowest — the foot)
 * goes up or down by dz mm (one undo step). Returns what was changed: 'tee' | 'rev' | 'top' | 'zb' | ''.
 */
export function mepmRiserNudge(id, dz) {
  const e = mepmRiser(),
    G = e ? mepmRiserR(e).part(e, id) : null;
  if (!G || !RS_WORD[G.k]) return '';
  if (!mepmRiserSet(id, 'z', Math.round(G.z + dz)).ok) return '';
  // the pipes of the riser are named by their place: the end that was moved stays selected
  const e2 = mepmRiser();
  const now = e2.parts.find(p => (mepmRiserR(e2).part(e2, p.id) || {}).k === G.k);
  if (G.k === 'top' || G.k === 'zb') MEPRV.select(now ? [now.id] : []);
  return G.k;
}
/** What the part id of the riser e is a handle of: { tee (the index in cfg.tees), z } | { k: 'top' | 'zb' | 'rev', z } | null. */
function mepmRiserGrip(e, id) {
  const Y = asmSys(e.sys),
    G = Y && Y.riser && Y.riser.part ? Y.riser.part(e, id) : null;
  if (!G || !RS_WORD[G.k]) return null;
  return G.k === 'tee' ? { tee: G.i, z: G.z } : { k: G.k, z: G.z };
}
/** Deletes the parts ids of the riser (tees, the inspection tee, the outlet, the cap). */
export function mepmRiserDel(ids) {
  const e = mepmRiser();
  if (!e) return { ok: false };
  if (mepmRiserWhole()) {
    log('Удалить тройник: щёлкните по нему ещё раз и нажмите Delete. Стояк целиком удаляется вне MEP-режима', true);
    return { ok: false };
  }
  const nm = { tee: 'тройник', rev: 'ревизию', foot: 'выпуск', cap: 'заглушку' };
  const r = mepmRiserDo(
    e,
    R => {
      const d = ids.map(id => R.del(e, id)).filter(Boolean);
      return d.length ? 'убрали ' + [...new Set(d.map(k => nm[k]))].join(', ') : '';
    },
    { one: true }
  );
  if (!r.ok)
    log(
      'Эта деталь держит стояк: трубы и хомуты ставятся сами. Верх и низ — ручкой или числом, число хомутов — в свойствах',
      true
    );
  return r;
}
/** Adds a tee to the riser e at the height z of its level: o — { dn, ang, a }. Returns { ok, id }. */
export function mepmRiserTee(e, z, o = {}) {
  let id = null,
    sh = 0;
  const r = mepmRiserDo(
    e,
    R => {
      const t = R.teeAdd(e, { z, dn: o.dn || (MEPM.dn === 110 ? 110 : 50), ang: o.ang || 45, a: o.a || 0 });
      id = t.id;
      sh = t.shift;
      return `добавили тройник на ${Math.round(z)} мм`;
    },
    { one: true }
  );
  if (r.ok && sh)
    log(`Тройник не помещается на ${Math.round(z)} мм: детали стояка сдвинуты на ${sh} мм — измените высоту`, true);
  if (r.ok) {
    if (mepmAsm() !== e) rsTake(e);
    MEPRV.select([id]);
  }
  return { ...r, id };
}
/** The pipe or the fitting of a riser under the cursor: { e, z (the height on its axis) } or null. */
export function mepmRiserPipeAt(ev) {
  const h = rsPick(ev, false);
  if (!h) return null;
  const z = h.pk.a[2] + (h.pk.b[2] - h.pk.a[2]) * h.pk.s;
  return { e: h.e, z: Math.round((z - (+h.e.z || 0)) / 10) * 10, key: h.pk.key };
}
/** Shows a level on the axis of the riser at the height z with the text (the place of a tee being put). */
export function mepmRiserMark(h, text) {
  const a = mepmRiserR(h.e).axis(h.e, h.z);
  MEPR.mark = { p: a, text };
}
/** The command «+ Тройник»: a click on a pipe of a riser puts a tee there. */
export const MEP_RSTEE = {
  move(ev) {
    const h = mepmRiserPipeAt(ev);
    MEPR.mark = null;
    if (h) mepmRiserMark(h, `Тройник на ${h.z} мм`);
    mepmDraw();
  },
  click(ev, T) {
    const h = mepmRiserPipeAt(ev);
    if (!h) return log('Укажите точку на трубе стояка', true);
    MEPR.mark = null;
    MEPRV.tool(null);
    mepmRiserTee(h.e, h.z, T);
  },
  esc() {
    MEPR.mark = null;
    return false;
  },
  wants: () => false
};

/* ---- the handles over the 3D window ---- */
/** The radius of the ring, mm. */
const RS_RING = 260;
/** The handles of what is selected: { ring: { z, a (the angle of its knob), r }, floor: [x, y, z], up: { z (the height), at (the point), k } }. */
export function mepmRiserHandles() {
  const e = MEPM.on && !MEPM.ro && !MEPM.ed.tool ? mepmRiser() : null,
    sel = MEPM.ed.sel;
  if (!e || !sel.length) return null;
  const R = mepmRiserR(e),
    c = e.cfg;
  if (mepmRiserWhole()) {
    const lo = Math.max(+c.zb || 0, 0),
      z = Math.max(lo + 100, Math.min(1300, (+c.top || 2700) - 150));
    return {
      e,
      ring: { z, a: +c.turn || 0, r: RS_RING },
      floor: R.axis(e, lo),
      up: { k: 'top', z: +c.top || 0, at: R.axis(e, +c.top || 0) }
    };
  }
  const G = sel.length === 1 ? R.part(e, sel[0]) : null;
  if (!G) return null;
  const pt = e.parts.find(p => p.id === sel[0]);
  return {
    e,
    G,
    ring: G.a != null ? { z: G.k === 'foot' ? pt.p[2] : G.z, a: G.a, r: RS_RING } : null,
    up: RS_WORD[G.k] ? { k: G.k, z: G.z, at: R.axis(e, G.z + (G.k === 'tee' || G.k === 'rev' ? 190 : 0)) } : null
  };
}
/** The level point of the ring of the handles H at the angle a (degrees from the wall, counterclockwise). */
function rsRingPt(H, a, k = 1) {
  const R = mepmRiserR(H.e),
    o = R.axis(H.e, H.ring.z),
    v = asmW(H.e).vec([-Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0]);
  return [o[0] + v[0] * H.ring.r * k, o[1] + v[1] * H.ring.r * k, o[2]];
}
/** The screen points of the handles (px from the corner of the 3D window): the panel of the actions stands clear of them. */
export function mepmRiserHandlePts() {
  const H = mepmRiserHandles();
  if (!H) return [];
  const out = [H.floor, H.up && H.up.at].filter(Boolean);
  if (H.ring) for (let a = 0; a < 360; a += 30) out.push(rsRingPt(H, H.ring.a + a));
  return out.map(mepmProjW).filter(q => q.ok);
}
/** The handle under the cursor: 'ring' | 'floor' | 'up' | null. */
function rsHandleAt(ev) {
  const H = mepmRiserHandles();
  if (!H) return null;
  const r = mepmRect();
  const px = p => {
    const q = mepmProjW(p);
    return q.ok ? Math.hypot(ev.clientX - r.left - q.x, ev.clientY - r.top - q.y) : 1e9;
  };
  if (H.floor && px(H.floor) < 14) return 'floor';
  if (H.up && px(H.up.at) < 13) return 'up';
  if (!H.ring) return null;
  if (px(rsRingPt(H, H.ring.a)) < 13) return 'ring';
  // the ring itself, but not where it goes over the riser
  if (px(mepmRiserR(H.e).axis(H.e, H.ring.z)) < 12) return null;
  for (let a = 0; a < 360; a += 4) if (px(rsRingPt(H, a)) < 6) return 'ring';
  return null;
}
/** The point of the ray of the cursor at the height z of the level, or null (the ray goes along the floor). */
function rsAtZ(ev, z) {
  const { o, d } = mepmRayW(ev),
    l = Math.hypot(...d);
  if (Math.abs(d[2]) / l < 0.05) return null;
  const t = (z - o[2]) / d[2];
  return t > 0 ? [o[0] + d[0] * t, o[1] + d[1] * t] : null;
}
/** The angle of the cursor about the axis on the plane of the ring, degrees; null — the ring is seen from its edge. */
function rsAngAt(ev, H) {
  const p = rsAtZ(ev, H.ring.z + (+H.e.z || 0));
  if (!p) return null;
  const R = mepmRiserR(H.e),
    o = R.axis(H.e);
  return R.angOf(H.e, [p[0] - o[0], p[1] - o[1]]);
}
/** The parts the ghost shows while the handle of D is dragged. */
function rsGhostParts(D) {
  const e = D.H.e,
    G = D.H.G;
  if (!G) return D.k === 'up' ? [] : e.parts.filter(p => !p.prm.host);
  const id = MEPM.ed.sel[0].replace(/e$/, '');
  return e.parts.filter(p =>
    G.k === 'tee'
      ? p.id === id || p.id === id + 'e'
      : G.k === 'foot'
        ? /^FT/.test(p.id)
        : G.k === 'rev' && p.id === 'RV'
  );
}
/** The drag D goes on to the cursor of the event: only its value, the ghost and the label change. */
function rsDragTo(D, ev) {
  const H = D.H,
    R = mepmRiserR(H.e),
    o = R.axis(H.e);
  let tr = null;
  if (D.k === 'ring') {
    const a = rsAngAt(ev, H);
    // the ring from its edge: the way of the cursor across the screen
    let d = a == null || D.a0 == null ? (ev.clientX - D.x0) * 0.5 : R.norm(a - D.a0);
    d = ev.shiftKey ? Math.round(d * 2) / 2 : Math.round(d / RS_STEP) * RS_STEP;
    D.v = R.norm(d);
    D.text = `Поворот ${rsDeg(D.v)} → ${rsDeg(R.norm(H.ring.a + D.v))}`;
    tr = { o, ang: (D.v * Math.PI) / 180, d: [0, 0, 0] };
  } else if (D.k === 'floor') {
    const p = rsAtZ(ev, H.floor[2]);
    if (!p) return;
    const g = ev.shiftKey ? 1 : 10;
    D.v = rsPlace(H.e, Math.round((p[0] - D.off[0]) / g) * g, Math.round((p[1] - D.off[1]) / g) * g);
    const w = asmW({ ...H.e, p: D.v.p, rot: D.v.rot }).pt([0, D.v.y, 0]);
    D.at = [w[0], w[1]];
    D.text = `X ${Math.round(w[0])}  Y ${Math.round(w[1])}${D.v.wall ? ` · ${Math.round(D.v.y)} мм от стены` : ''}`;
    tr = { o, ang: D.v.rot - (H.e.rot || 0), d: [w[0] - o[0], w[1] - o[1], 0] };
  } else {
    const W = asmW(H.e),
      t = mepmAxisT(ev, W.inv(H.up.at), [0, 0, 1]);
    if (t == null) return;
    const g = ev.shiftKey ? 1 : 10;
    D.v = Math.round((H.up.z + t - D.t0) / g) * g;
    D.text = `${{ tee: 'Высота', rev: 'Высота', top: 'Верх', zb: 'Низ' }[H.up.k]} ${D.v} мм`;
    tr = { o, ang: 0, d: [0, 0, D.v - H.up.z] };
  }
  MEPM.ed.ghost = { key: 'riser', meshes: D.parts, tr };
}
/** Lets the drag go without a change (Esc). Returns true when there was one. */
export function mepmRiserDragStop() {
  if (!MEPR.drag) return false;
  MEPR.drag = null;
  MEPM.ed.ghost = null;
  mepmDraw();
  req3();
  return true;
}
/** Applies the drag D: one undo step. */
function rsDrop(D) {
  if (D.k === 'ring') return D.v ? mepmRiserTurn(D.v, D.H.G ? MEPM.ed.sel[0] : null) : null;
  if (D.k === 'floor') {
    if (!D.v) return null;
    const at = D.v;
    return mepmRiserDo(
      D.H.e,
      (R, list) => (R.place(list, at), `перенесли стояк${at.wall ? `, ${Math.round(at.y)} мм от стены` : ''}`),
      { move: true }
    );
  }
  if (D.v == null || D.v === D.H.up.z) return null;
  return D.H.G ? mepmRiserNudge(MEPM.ed.sel[0], D.v - D.H.up.z) : mepmRiserField(D.H.up.k, D.v);
}
/** Wires the dragging of the handles to the 3D window el; tap(ev) — a press without a move is a click there. */
export function mepmRiserDragOn(el, tap) {
  const eat = ev => ev.stopImmediatePropagation();
  el.addEventListener(
    'pointerdown',
    ev => {
      if (ev.button !== 0 || ev.ctrlKey || ev.metaKey) return;
      const k = rsHandleAt(ev);
      if (!k) return;
      const H = mepmRiserHandles();
      const D = { k, H, x0: ev.clientX, y0: ev.clientY, on: false, v: null, text: '' };
      if (k === 'ring') D.a0 = rsAngAt(ev, H);
      if (k === 'floor') {
        const p = rsAtZ(ev, H.floor[2]) || H.floor;
        D.off = [p[0] - H.floor[0], p[1] - H.floor[1]];
      }
      if (k === 'up') D.t0 = mepmAxisT(ev, asmW(H.e).inv(H.up.at), [0, 0, 1]) || 0;
      D.parts = rsGhostParts(D);
      MEPR.drag = D;
      eat(ev);
      ev.preventDefault();
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (err) {
        // a synthetic event has no pointer to capture
      }
    },
    true
  );
  el.addEventListener(
    'pointermove',
    ev => {
      const D = MEPR.drag;
      if (!D) {
        // the handle under the cursor is lit up
        const k = ev.buttons || !mepmRiser() ? null : rsHandleAt(ev);
        if (k !== MEPR.hot) {
          MEPR.hot = k;
          mepmDraw();
        }
        return;
      }
      eat(ev);
      if (!D.on && Math.hypot(ev.clientX - D.x0, ev.clientY - D.y0) < 4) return;
      D.on = true;
      rsDragTo(D, ev);
      mepmDraw();
      req3();
    },
    true
  );
  el.addEventListener(
    'pointerup',
    ev => {
      const D = MEPR.drag;
      if (!D) return;
      eat(ev);
      if (D.on) rsDragTo(D, ev);
      mepmRiserDragStop();
      if (D.on) rsDrop(D);
      else tap(ev);
    },
    true
  );
}

/* ---- the picture ---- */
const RS_COL = '#7c3aed',
  RS_HOT = '#f59e0b';
/** Draws the handles, the place of a tee being put and the ends parted by the last edit over the 3D window (MEPV.layers). */
function rsDraw(g, U) {
  const dot = (p, r, fill, sq) => {
    const q = mepmProjW(p);
    if (!q.ok) return;
    g.save();
    g.beginPath();
    if (sq) g.rect(q.x - r, q.y - r, 2 * r, 2 * r);
    else g.arc(q.x, q.y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
    g.restore();
  };
  /** A sign inside a handle: '↕' or '✥' drawn by lines. */
  const sign = (p, four) => {
    const q = mepmProjW(p);
    if (!q.ok) return;
    g.save();
    g.translate(q.x, q.y);
    g.strokeStyle = '#fff';
    g.lineWidth = 1.6;
    for (let i = 0; i < 4; i += four ? 1 : 2) {
      g.save();
      g.rotate((i * Math.PI) / 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -6);
      g.moveTo(-2.6, -3.4);
      g.lineTo(0, -6);
      g.lineTo(2.6, -3.4);
      g.stroke();
      g.restore();
    }
    g.restore();
  };
  if (MEPR.mark && MEPM.ed.tool) {
    dot(MEPR.mark.p, 7, RS_HOT);
    U.label(MEPR.mark.p, MEPR.mark.text);
  }
  if (MEPR.torn && MEPM.on)
    for (const t of mepmRiserTorn()) {
      if (t.lv !== lvCur().id) continue;
      const a = S.ents.find(x => x.id === t.asm),
        pt = a.parts.find(p => p.id === t.part),
        q = asmSys(a.sys)
          .kit.ports(pt)
          .find(x => x.id === t.port);
      if (!q) continue;
      const w = asmW(a).pt(q.p),
        s = mepmProjW(w);
      if (!s.ok) continue;
      g.save();
      g.strokeStyle = '#e23c3c';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(s.x, s.y, 13, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      U.label(w, 'Отстыкована', '#b91c1c');
    }
  const H = mepmRiserHandles(),
    D = MEPR.drag && MEPR.drag.on ? MEPR.drag : null;
  if (!H) return;
  const col = k => ((D ? D.k : MEPR.hot) === k ? RS_HOT : RS_COL);
  if (H.ring && (!D || D.k === 'ring')) {
    for (let a = 0; a < 360; a += 10) U.seg(rsRingPt(H, a), rsRingPt(H, a + 10), 3.5, col('ring'));
    for (let a = 0; a < 360; a += 45) U.seg(rsRingPt(H, a, 0.92), rsRingPt(H, a, 1.08), 1.6, col('ring'));
    const a = H.ring.a + (D ? D.v || 0 : 0);
    U.seg(mepmRiserR(H.e).axis(H.e, H.ring.z), rsRingPt(H, a), 1.4, col('ring'), [5, 4]);
    dot(rsRingPt(H, a), 9, col('ring'));
    if (D) U.label(rsRingPt(H, a), D.text);
  }
  if (H.floor && (!D || D.k === 'floor')) {
    const p = D && D.at ? [D.at[0], D.at[1], H.floor[2]] : H.floor;
    if (D && D.at) U.seg(H.floor, p, 1.6, RS_HOT, [6, 4]);
    dot(p, 10, col('floor'), true);
    sign(p, true);
    if (D) U.label(p, D.text);
  }
  if (H.up && (!D || D.k === 'up')) {
    const p = H.up.at.slice();
    if (D && D.v != null) p[2] += D.v - H.up.z;
    if (D) U.seg(H.up.at, p, 2, RS_HOT, [6, 4]);
    dot(p, 9.5, col('up'), true);
    sign(p, false);
    if (D) U.label(p, D.text);
  }
}
MEPV.layers.push(rsDraw);
