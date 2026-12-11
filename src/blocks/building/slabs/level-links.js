/**
 * blocks/building/slabs/level-links.js
 *
 * Links of the risers of neighbouring levels (floors) through the slab: a riser of the lower level is joined to the
 * riser of the upper one, in line (coaxial) or off-axis — with an offset under the ceiling of the lower floor or over
 * the floor of the upper one. This module is the common mechanism of every kind of riser (ventilation, sewer, …) and
 * knows nothing of a particular system:
 * - the records of the links, `S.x.rl` (a list), written only by the functions here;
 * - the providers: a block that owns a kind of riser registers `rlinkProvider(sys, fn)`, and `fn(ref)` gives the end
 *   of its riser as { x, y, z, … } in the coordinates of the level of the riser;
 * - the geometry that does not depend on the system: coaxiality and offset, heights between the levels, the planner of the
 *   path of the transition (`rlinkPlan`), a hole in the slab (`rlinkPierce`), adding and deleting elements of any level
 *   without switching to it (`lvPush`, `lvErase`), the marks on the plan.
 * A link record: { id, sys, a: ref of the lower riser (its top end), b: ref of the upper riser (its bottom end), mode:
 * 'under' | 'over', form: 'auto' | 'ortho' | 'diag', made: [{ lv, id }] elements that the system built for the link }.
 * A ref is { lv: id of the level, id: id of the element, ch?: number of the channel, end: 'top' | 'bottom' }.
 */
import { S, documentState, ensureLayer, view } from '../../../core/document.js';
import { C, ctx } from '../../../core/env.js';
import { P, dist } from '../../../core/geom.js';
import { entsPush, newId } from '../../../core/model-api.js';
import { checkRule } from '../../checks/index.js';
import { hexA, w2s } from '../../view2d/index.js';
import { LV, lvCur } from './levels.js';

/** The plan distance, mm, within which two risers of neighbouring levels count as one axis. */
export const RL_TOL = 30;
/** Clear gap, mm, of a transition duct to the slab and to the floor. */
const RL_CLEAR = 50;
const PROV = {};

/** The list of the link records for reading: a document that has none is not changed by a read (an empty list that is not stored). */
function rlinks() {
  return S.x && Array.isArray(S.x.rl) ? S.x.rl : [];
}
/** The list of the link records for writing (created on the first record). */
function rlinksW() {
  const x = S.x;
  if (!Array.isArray(x.rl)) x.rl = [];
  return x.rl;
}
/** Registers the provider of the risers of a system: fn(ref) → { x, y, z, shape, d, w, hh, ins, … } or null. */
export function rlinkProvider(sys, fn) {
  PROV[sys] = fn;
}
/** The levels sorted from the lowest. */
function lvSortedAll() {
  return LV()
    .list.slice()
    .sort((a, b) => a.z - b.z);
}
/** The level just above (dir = 1) or below (dir = −1) the level id, or null. */
export function lvNeighbour(id, dir) {
  const s = lvSortedAll(),
    i = s.findIndex(l => l.id === id);
  return i < 0 ? null : s[i + dir] || null;
}
/** The elements of a level by its id without switching to it (the open level — S.ents). */
export function lvEntsOf(id) {
  const L = LV();
  return id === L.cur ? S.ents : L.ents[id] || (L.ents[id] = []);
}
/** An element of any level by id. */
export function lvFind(lvId, id) {
  return lvEntsOf(lvId).find(e => e.id === id) || null;
}
/** Adds an element to any level (a new id if it has none); the caller calls changed() and pushUndo(). */
export function lvPush(lvId, e) {
  if (e.id == null) e.id = newId();
  if (lvId === LV().cur) entsPush(e);
  else lvEntsOf(lvId).push(e);
  documentState.docVer++;
  return e;
}
/** Deletes the elements with the given ids from a level; returns how many went. */
export function lvErase(lvId, ids) {
  const set = new Set(ids),
    a = lvEntsOf(lvId);
  let n = 0;
  for (let i = a.length - 1; i >= 0; i--)
    if (set.has(a[i].id)) {
      a.splice(i, 1);
      n++;
    }
  if (n) documentState.docVer++;
  return n;
}
/** A height given in the coordinates of the level `from` as a height in the coordinates of the level `to`. */
export function lvLocalZ(from, to, z) {
  return z + from.z - to.z;
}
/**
 * The heights between the lower level and the upper one in the coordinates of the lower one: the underside of the
 * slab between them, its top, the finished floor of the upper level.
 */
export function rlinkLevels(lo, up) {
  const k = up.z - lo.z;
  const slab = up.slab || 200;
  const top = k + (up.top ?? -80);
  return { slabBot: top - slab, slabTop: top, floorUp: k, h: lo.h };
}

/* ---------- the records ---------- */
/** A link by id, or null. */
export function rlinkGet(id) {
  return rlinks().find(l => l.id === id) || null;
}
/** The links of a system (all when sys is omitted). */
export function rlinkList(sys) {
  return rlinks().filter(l => !sys || l.sys === sys);
}
/** The links that an element touches (its channel, when ch is given). */
export function rlinkAt(lvId, id, ch) {
  return rlinks().filter(l =>
    [l.a, l.b].some(r => r.lv === lvId && r.id === id && (ch == null || r.ch == null || r.ch === ch))
  );
}
/** The other end of a link as seen from the ref (lv, id, ch). */
function rlinkPeer(l, lvId, id, ch) {
  const mine = r => r.lv === lvId && r.id === id && (ch == null || r.ch == null || r.ch === ch);
  return mine(l.a) ? l.b : mine(l.b) ? l.a : null;
}
/** The end of a link resolved by the provider of its system: { …provider data, ref, lv (the level) } or null. */
export function rlinkEnd(l, which) {
  const r = which === 'b' ? l.b : l.a;
  const f = PROV[l.sys];
  const lv = LV().list.find(v => v.id === r.lv);
  if (!f || !lv) return null;
  const o = f(r);
  return o ? { ...o, ref: r, lvl: lv } : null;
}
/** Whether two ends lie on one axis in the plan (within the tolerance). */
export function rlinkAxial(a, b, tol = RL_TOL) {
  return dist(P(a.x, a.y), P(b.x, b.y)) <= tol;
}
/**
 * Adds a link of the lower riser `a` to the upper riser `b` (refs). A level pair that is not neighbouring, two ends
 * on one level or an end already joined is refused: { err } instead of the record.
 */
export function rlinkAdd(o) {
  const la = LV().list.find(l => l.id === o.a.lv),
    lb = LV().list.find(l => l.id === o.b.lv);
  if (!la || !lb) return { err: 'Нет такого этажа' };
  if (la.id === lb.id) return { err: 'Стояки одного этажа не соединяются через перекрытие' };
  const lo = la.z < lb.z ? la : lb,
    up = lo === la ? lb : la;
  const [a, b] = lo === la ? [o.a, o.b] : [o.b, o.a];
  const nb = lvNeighbour(lo.id, 1);
  if (!nb || nb.id !== up.id) return { err: 'Соединяются стояки соседних этажей (через одно перекрытие)' };
  const same = (r, s) => r.lv === s.lv && r.id === s.id && (r.ch ?? null) === (s.ch ?? null) && r.end === s.end;
  const busy = rlinks().find(l => l.sys === o.sys && (same(l.a, a) || same(l.b, b)));
  if (busy) return { err: 'Этот конец стояка уже соединён', link: busy };
  const l = {
    id: newId(),
    sys: o.sys,
    a: { ...a, end: 'top' },
    b: { ...b, end: 'bottom' },
    mode: o.mode === 'over' ? 'over' : 'under',
    form: ['ortho', 'diag'].includes(o.form) ? o.form : 'auto',
    made: []
  };
  rlinksW().push(l);
  return l;
}
/** Removes the record of a link (what the system built for it is removed by the system: `made`); returns it. */
export function rlinkDel(id) {
  const a = rlinks(),
    i = a.findIndex(l => l.id === id);
  return i < 0 ? null : a.splice(i, 1)[0];
}

/* ---------- the path of the transition ---------- */
/**
 * Plans the path of a transition between two risers. In: A (top end of the lower riser) and B (bottom end of the
 * upper one) — { x, y, z } in the coordinates of the lower level; mode 'under' (the horizontal run just under the slab,
 * on the lower floor) or 'over' (just over the floor of the upper one); form 'ortho' (two 90° elbows), 'diag' (two
 * elbows of `ang` with a slanted run between), 'auto' (90° if the elbows have it and the offset is long enough); the
 * slab heights `slabBot`, `slabTop`, `floorUp`; `half` — half of the section height with the insulation; `ang` — the
 * angles of the elbows of the material; `legOf(deg)` — the leg of an elbow (corner to its end) for the section.
 * Out: { ok, err?, coaxial, offset, pts: [{ x, y, z }] (corners of the path, A first, B last), form, ang (of the slant),
 * zh (the height of the horizontal run, or of the slant ends), hole: { x, y } (where the path crosses the slab),
 * at: 'lower' | 'upper' (the level the path is drawn on), turns: [deg] }.
 */
export function rlinkPlan(o) {
  const A = o.A,
    B = o.B;
  const D = Math.hypot(B.x - A.x, B.y - A.y);
  const out = { ok: false, coaxial: D <= (o.tol ?? RL_TOL), offset: D, pts: [], turns: [], form: null };
  const under = o.mode !== 'over';
  out.at = under ? 'lower' : 'upper';
  if (out.coaxial) {
    out.ok = true;
    out.form = 'coaxial';
    out.at = 'lower';
    out.hole = { x: B.x, y: B.y };
    out.pts = B.z - A.z > 1 ? [rlPt3(A.x, A.y, A.z), rlPt3(A.x, A.y, B.z)] : [];
    return out;
  }
  const clear = o.clear ?? RL_CLEAR,
    half = o.half || 80,
    angs = (o.ang || [45, 90]).slice();
  const ux = (B.x - A.x) / D,
    uy = (B.y - A.y) / D;
  out.hole = under ? { x: B.x, y: B.y } : { x: A.x, y: A.y };
  const tryOrtho = () => {
    if (!angs.includes(90)) return 'у материала нет отводов 90°';
    const L = o.legOf(90);
    if (D < 2 * L) return `смещение ${Math.round(D)} мм меньше двух отводов 90° (${Math.round(2 * L)} мм)`;
    const zh = under ? Math.min(B.z - L, o.slabBot - clear - half) : Math.max(A.z + L, o.floorUp + clear + half);
    if (zh < A.z + L - 0.5)
      return `нет места: верх нижнего стояка на ${Math.round(A.z)} мм, горизонтальный участок нужен не ниже ${Math.round(A.z + L)} мм`;
    if (zh > B.z - L + 0.5)
      return `нет места: низ верхнего стояка на ${Math.round(B.z)} мм, горизонтальный участок нужен не выше ${Math.round(B.z - L)} мм`;
    out.pts = [rlPt3(A.x, A.y, A.z), rlPt3(A.x, A.y, zh), rlPt3(B.x, B.y, zh), rlPt3(B.x, B.y, B.z)];
    out.turns = [90, 90];
    out.zh = zh;
    out.form = 'ortho';
    return null;
  };
  const tryDiag = () => {
    const th = angs.includes(45) ? 45 : angs.filter(a => a < 90).sort((p, q) => q - p)[0];
    if (!th) return 'у материала нет отводов меньше 90°';
    const L = o.legOf(th),
      rise = D / Math.tan((th * Math.PI) / 180),
      slant = D / Math.sin((th * Math.PI) / 180);
    if (slant < 2 * L) return `смещение ${Math.round(D)} мм мало для двух отводов по ${th}°`;
    const zs = under ? Math.min(B.z - L, o.slabBot - clear - half) - rise : Math.max(A.z + L, o.floorUp + clear + half);
    const ze = zs + rise;
    if (zs < A.z + L - 0.5 || ze > B.z - L + 0.5)
      return `нет места по высоте для перехода под ${th}°: нужно ${Math.round(rise + 2 * L)} мм между концами стояков, есть ${Math.round(B.z - A.z)} мм`;
    out.pts = [rlPt3(A.x, A.y, A.z), rlPt3(A.x, A.y, zs), rlPt3(B.x, B.y, ze), rlPt3(B.x, B.y, B.z)];
    out.turns = [th, th];
    out.zh = zs;
    out.ang = th;
    out.form = 'diag';
    return null;
  };
  let err;
  if (o.form === 'diag') err = tryDiag();
  else if (o.form === 'ortho') err = tryOrtho();
  else {
    err = tryOrtho();
    if (err) {
      const e2 = tryDiag();
      err = e2 ? err : null;
    }
  }
  if (err) {
    out.err = err;
    out.pts = [];
    return out;
  }
  out.ux = ux;
  out.uy = uy;
  out.ok = true;
  return out;
}
/** A point of a path: { x, y, z }. */
const rlPt3 = (x, y, z) => ({ x, y, z });

/**
 * A hole in the slab of the upper level at a point for a transition of the given size, if there is none yet: round
 * (Ø) or rectangular (w × h); returns the element ('shole'), existing or new. The caller calls changed().
 */
export function rlinkPierce(upId, p, size, tag) {
  const a = lvEntsOf(upId);
  const have = a.find(
    e =>
      e.type === 'shole' &&
      (e.shape === 'round'
        ? dist(e.p, p) + (size.d || 0) / 2 <= (e.d || 110) / 2 + 1
        : Math.abs(e.p.x - p.x) <= (e.w || 200) / 2 - (size.w || size.d || 0) / 2 + 1 &&
          Math.abs(e.p.y - p.y) <= (e.h || 200) / 2 - (size.h || size.d || 0) / 2 + 1)
  );
  if (have) return have;
  const rnd = size.shape !== 'rect';
  const e = {
    type: 'shole',
    shape: rnd ? 'round' : 'rect',
    d: Math.ceil(((size.d || 100) + 40) / 10) * 10,
    w: Math.ceil(((size.w || 100) + 40) / 10) * 10,
    h: Math.ceil(((size.h || 100) + 40) / 10) * 10,
    rot: 0,
    p: P(p.x, p.y),
    sleeve: true,
    fire: false,
    layer: ensureLayer('Отверстия и проходки')
  };
  if (tag != null) e.rlk = tag;
  return lvPush(upId, e);
}

/* ---------- marks on the plan ---------- */
/**
 * The marks of the links on the plan of the open level: a ring at the axis of the riser, an arrow up (↑) or down (↓)
 * and the name of the level the riser goes to. The points are taken from the ends of the links.
 */
function rlinkMarks() {
  const cur = lvCur(),
    out = [];
  for (const l of rlinks()) {
    for (const w of ['a', 'b']) {
      const r = w === 'a' ? l.a : l.b;
      if (r.lv !== cur.id) continue;
      const peer = LV().list.find(v => v.id === (w === 'a' ? l.b.lv : l.a.lv));
      const end = rlinkEnd(l, w);
      if (!end || !peer) continue;
      out.push({
        link: l,
        p: P(end.x, end.y),
        up: w === 'a',
        to: peer,
        r: Math.max(60, (end.d || end.w || 100) / 2 + 30)
      });
    }
  }
  return out;
}
/** Draws the marks of the links on the plan (called from drawLvOverlay). */
export function drawRlinkMarks() {
  if (!S.x || !Array.isArray(S.x.rl) || !S.x.rl.length) return;
  const marks = rlinkMarks();
  if (!marks.length) return;
  ctx.save();
  for (const m of marks) {
    const s = w2s(m.p);
    const rr = Math.max(6, m.r * view.k);
    const col = C.sel || '#2a7fff';
    ctx.strokeStyle = col;
    ctx.fillStyle = hexA(col, 0.12);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // the arrow: up or down
    const dir = m.up ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y + dir * rr * 0.55);
    ctx.lineTo(s.x, s.y - dir * rr * 0.55);
    ctx.moveTo(s.x - rr * 0.3, s.y - dir * rr * 0.2);
    ctx.lineTo(s.x, s.y - dir * rr * 0.55);
    ctx.lineTo(s.x + rr * 0.3, s.y - dir * rr * 0.2);
    ctx.stroke();
    if (view.k > 0.05) {
      ctx.fillStyle = col;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${m.up ? '↑' : '↓'} ${m.to.n}`, s.x + rr + 4, s.y);
    }
  }
  ctx.restore();
}

/* ---------- checks ---------- */
/**
 * Problems of the records: an element of a link is gone, the levels are not neighbours any more, the ends do not
 * exist for the provider. [{ link, msg, lv (the level where to show it), id }]
 */
function rlinkProblems() {
  const out = [];
  for (const l of rlinks()) {
    const lo = LV().list.find(v => v.id === l.a.lv),
      up = LV().list.find(v => v.id === l.b.lv);
    if (!lo || !up) {
      out.push({ link: l, msg: 'Связь стояков: этаж удалён', lv: l.a.lv, id: l.a.id });
      continue;
    }
    const nb = lvNeighbour(lo.id, 1);
    if (!nb || nb.id !== up.id)
      out.push({ link: l, msg: 'Связь стояков: этажи больше не соседние', lv: lo.id, id: l.a.id });
    for (const w of ['a', 'b']) {
      const r = l[w],
        en = rlinkEnd(l, w),
        was = w === 'a' ? l.pa : l.pb;
      if (en && was && Math.hypot(en.x - was.x, en.y - was.y) > 5)
        out.push({
          link: l,
          msg: `Связь стояков: ${w === 'a' ? 'нижний' : 'верхний'} стояк сдвинут — переход построен для прежнего места, соедините заново`,
          lv: r.lv,
          id: r.id
        });
      if (!lvFind(r.lv, r.id) || !en)
        out.push({
          link: l,
          msg: `Связь стояков: ${w === 'a' ? 'нижний' : 'верхний'} стояк удалён или изменён`,
          lv: r.lv,
          id: r.id
        });
    }
  }
  return out;
}
checkRule('level-links', {
  order: 83,
  run: ({ add }) => {
    const cur = lvCur().id;
    for (const pr of rlinkProblems()) {
      if (pr.lv !== cur) continue;
      const e = lvFind(pr.lv, pr.id);
      if (e) add(e, 'warn', pr.msg, e.p);
    }
  }
});
