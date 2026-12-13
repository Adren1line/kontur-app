/**
 * blocks/hvac/vent-links
 *
 * Links of the ventilation risers of neighbouring levels through the slab (the common mechanism is
 * blocks/building/slabs/level-links.js; here is what belongs to ventilation): the ends of the risers — a channel of a
 * shaft (`vshaft`) or a vertical run of a duct (`duct`), the build of the transition between two risers that are not in
 * line (two elbows from the catalogue of the duct material, a horizontal or slanted run under the ceiling of the lower
 * floor or over the floor of the upper one, a reducer where the sections differ, a hole in the slab), the command
 * СОЕДИНИТЬСТОЯКИ and the automatic link of risers that stand in line.
 * What a link builds are ordinary elements (`duct`, `hvu`, `shole`) marked `rlk: <id of the link>`: the network, the
 * specification, the checks and the 3D treat them like any other duct. A link without an offset builds a vertical piece
 * of duct through the slab (for duct risers) or nothing (shafts already pass the slab).
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { P, dist } from '../../core/geom.js';
import { afterAdd, changed, pushUndo } from '../../core/history.js';
import {
  LV,
  RL_TOL,
  lvCur,
  lvErase,
  lvFind,
  lvLocalZ,
  lvNeighbour,
  lvPush,
  rlinkAdd,
  rlinkAt,
  rlinkAxial,
  rlinkDel,
  rlinkEnd,
  rlinkGet,
  rlinkLevels,
  rlinkPierce,
  rlinkPlan,
  rlinkProvider
} from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { DUCT_MATS } from '../routing/index.js';
import { esc, escNum, log } from '../uikit/index.js';
import { hvDim, trName } from './air-units.js';
import { ductLib, elbowLeg } from './duct-fittings.js';
import { rfDefaults } from './rect-fittings.js';
import { vshaftChannel } from './vent-shafts.js';

const SYS = 'vent';
/** Height of a point of a duct: its own, else the height of the duct, mm. */
const pz = (e, p) => (p.z != null ? +p.z : +e.z || 0);
/** Rounds to ten millimetres. */
const round10 = v => Math.round(v / 10) * 10;
/** The level of the project by id. */
const lvOf = id => LV().list.find(l => l.id === id);

/**
 * The vertical ends of a duct: [{ end: 'top' | 'bottom', i (index of the point), z }] — an end of the path whose last run is
 * vertical (the neighbouring point is within 2.5 mm in the plan and more than 50 mm off in height).
 */
export function ductVertEnds(e) {
  const out = [];
  if (!e.pts || e.pts.length < 2) return out;
  const n = e.pts.length;
  for (const i of [0, n - 1]) {
    const nb = e.pts[i === 0 ? 1 : n - 2];
    const dz = pz(e, e.pts[i]) - pz(e, nb);
    if (dist(e.pts[i], nb) < 2.5 && Math.abs(dz) > 50)
      out.push({ end: dz > 0 ? 'top' : 'bottom', i, z: pz(e, e.pts[i]) });
  }
  return out;
}
/** The system for the transition of a shaft channel: the first extract system, else the current one. */
function shaftSys() {
  const s = S.vent.systems.find(x => /Вытяж/i.test(x.kind || ''));
  return (s && s.id) || S.vent.cur || S.vent.systems[0].id;
}
/**
 * The provider of ventilation risers for the links (`rlinkProvider('vent')`): the end of the riser of ref { lv, id, ch?,
 * end } as { x, y, z (in the coordinates of its level), kind: 'shaft' | 'duct', shape, d, w, hh, ins, sys, mat, label },
 * or null when the element is gone or has no such end.
 */
function ventRiserEnd(ref) {
  const e = lvFind(ref.lv, ref.id);
  const lv = lvOf(ref.lv);
  if (!e || !lv) return null;
  if (e.type === 'vshaft') {
    const c = vshaftChannel(e, ref.ch ?? 0);
    if (!c) return null;
    const z = ref.end === 'top' ? e.top || lv.h : lv.top - (lv.slab || 200);
    return { ...c, z, ins: 0, kind: 'shaft', sys: shaftSys(), mat: DUCT_MATS[0], label: `ВК${(ref.ch ?? 0) + 1}` };
  }
  if (e.type === 'duct') {
    const v = ductVertEnds(e).find(q => q.end === ref.end);
    if (!v) return null;
    const p = e.pts[v.i];
    return {
      x: p.x,
      y: p.y,
      z: v.z,
      kind: 'duct',
      shape: e.shape === 'rect' ? 'rect' : 'round',
      d: +e.d || 160,
      w: +e.w || +e.d || 160,
      hh: +e.hh || +e.d || 160,
      ins: +e.ins || 0,
      sys: e.sys,
      mat: e.mat,
      label: 'воздуховод'
    };
  }
  return null;
}
rlinkProvider(SYS, ventRiserEnd);

/**
 * Every riser end of a level: [{ ref, x, y, z, kind, label, ...section }] — the top and the bottom of each channel of a shaft and the
 * vertical ends of the ducts.
 */
function ventRiserEnds(lvId) {
  const out = [];
  for (const e of lvEntsOfLevel(lvId)) {
    if (e.type === 'vshaft')
      e.ch.forEach((_, i) => {
        for (const end of ['top', 'bottom']) {
          const ref = { lv: lvId, id: e.id, ch: i, end };
          const o = ventRiserEnd(ref);
          if (o) out.push({ ref, ...o });
        }
      });
    else if (e.type === 'duct')
      for (const v of ductVertEnds(e)) {
        const ref = { lv: lvId, id: e.id, end: v.end };
        const o = ventRiserEnd(ref);
        if (o) out.push({ ref, ...o });
      }
  }
  return out;
}
/** The elements of a level by id (S.ents for the open one). */
function lvEntsOfLevel(id) {
  return id === LV().cur ? S.ents : LV().ents[id] || [];
}

/* ---------- build ---------- */
/** The section of a riser end as a duct has it: { shape, d, w, hh }. */
const vlSec = o => ({
  shape: o.shape === 'rect' ? 'rect' : 'round',
  d: o.d,
  w: o.shape === 'rect' ? o.w : o.d,
  hh: o.shape === 'rect' ? o.hh : o.d
});
/** Whether two sections are the same size. */
const sameSec = (a, b) =>
  a.shape === b.shape &&
  (a.shape === 'round' ? Math.abs(a.d - b.d) < 0.5 : Math.abs(a.w - b.w) < 0.5 && Math.abs(a.hh - b.hh) < 0.5);
/** Half of the height of a section with the insulation, mm. */
const halfH = (s, ins) => (s.shape === 'rect' ? s.hh : s.d) / 2 + ins;

/** Removes what a link has built (its ducts, parts and holes) and gives a shaft its own top back. */
function ventLinkClear(l) {
  for (const m of l.made || []) lvErase(m.lv, [m.id]);
  l.made = [];
  if (l.topWas !== undefined) {
    const e = lvFind(l.a.lv, l.a.id);
    if (e) e.top = l.topWas;
    delete l.topWas;
  }
  delete l.jl;
  delete l.ju;
}
/** The one-millimetre shift of the plan point of a vertical run that the duct command makes (the plan keeps a direction). */
function shiftVertical(pts) {
  for (let i = 0; i + 1 < pts.length; i++) {
    if (dist(pts[i], pts[i + 1]) > 0.5) continue;
    const nx = pts.slice(i + 2).find(q => dist(q, pts[i + 1]) > 1),
      pv = pts
        .slice(0, i)
        .reverse()
        .find(q => dist(q, pts[i]) > 1);
    const tgt = nx ? [pts[i + 1], nx, 1] : pv ? [pts[i], pv, 1] : [pts[i + 1], null];
    const [m, o] = tgt;
    if (o) {
      const d = dist(m, o) || 1;
      m.x += (o.x - m.x) / d;
      m.y += (o.y - m.y) / d;
    } else m.x += 1;
  }
}
/** The reducer between two sections on a horizontal run: { kind, part, flip } or { err }. */
function reducerFor(a, b) {
  if (a.shape === 'round' && b.shape === 'round') {
    const big = Math.max(a.d, b.d),
      small = Math.min(a.d, b.d);
    return { kind: 'red', part: { d: big, d2: small }, flip: b.d > a.d };
  }
  if (a.shape === 'rect' && b.shape === 'rect') {
    const grow = b.w >= a.w && b.hh >= a.hh,
      shrink = b.w <= a.w && b.hh <= a.hh;
    if (!grow && !shrink)
      return { err: 'прямоугольные сечения стояков меняются в разные стороны — один переход их не свяжет' };
    const big = grow ? b : a,
      small = grow ? a : b;
    return {
      kind: 'rred',
      part: { ...rfDefaults('rred', { w: big.w, hh: big.hh, w2: small.w, hh2: small.hh }) },
      flip: grow
    };
  }
  const rect = a.shape === 'rect' ? a : b,
    rnd = a.shape === 'rect' ? b : a;
  return {
    kind: 'rrc',
    part: { ...rfDefaults('rrc', { w: rect.w, hh: rect.hh, d: rnd.d }) },
    flip: a.shape === 'round'
  };
}
/**
 * Builds (or rebuilds) what the link needs: the transition between the two risers, the reducer where their sections differ
 * and the hole in the slab; a shaft below gets its top lowered to the transition. Returns { ok, err?, plan }. Undo and
 * changed() are the caller's.
 */
function ventLinkBuild(l) {
  ventLinkClear(l);
  let A = rlinkEnd(l, 'a');
  const B = rlinkEnd(l, 'b');
  if (!A || !B) return { ok: false, err: 'не найден один из стояков' };
  const lo = A.lvl,
    up = B.lvl;
  const H = rlinkLevels(lo, up);
  const secA = vlSec(A),
    secB = vlSec(B);
  const ins = Math.max(A.ins || 0, B.ins || 0);
  const mat = A.mat || B.mat || DUCT_MATS[0];
  const half = Math.max(halfH(secA, ins), halfH(secB, ins));
  const lib = ductLib({ mat, shape: secA.shape });
  const bigSec =
    secA.shape === 'rect' || secB.shape === 'rect'
      ? { ...(secA.shape === 'rect' ? secA : secB) }
      : secA.d >= secB.d
        ? secA
        : secB;
  // a round elbow is the segmented one (R = 1.5·D, duct-catalog.js): its leg comes from the angle; a rectangular leg grows with tg(θ/2)
  const legOf = deg =>
    Math.max(
      40,
      bigSec.shape === 'rect'
        ? elbowLeg({ ...bigSec, ins }, true) * Math.tan((deg * Math.PI) / 360)
        : elbowLeg({ ...bigSec, ins }, true, deg)
    );
  const diff = !sameSec(secA, secB);
  const base = {
    mode: l.mode,
    form: diff ? 'ortho' : l.form,
    slabBot: H.slabBot,
    slabTop: H.slabTop,
    floorUp: H.floorUp,
    half,
    ang: lib.vang || lib.ang,
    legOf
  };
  const Bz = lvLocalZ(up, lo, B.z);
  let Az = A.z;
  const axial = rlinkAxial(A, B);
  // a shaft below stops at the transition: its top goes down to the elbow
  if (A.kind === 'shaft' && !axial) {
    const probe = rlinkPlan({
      ...base,
      A: { x: A.x, y: A.y, z: lo.top - (lo.slab || 200) + 200 },
      B: { x: B.x, y: B.y, z: Bz }
    });
    if (!probe.ok) return { ok: false, err: probe.err, plan: probe };
    const top = round10(probe.pts[1].z - legOf(probe.turns[0]) - 20);
    const ent = lvFind(l.a.lv, l.a.id);
    l.topWas = ent.top || 0;
    ent.top = top;
    A = rlinkEnd(l, 'a');
    Az = A.z;
  }
  const plan = rlinkPlan({ ...base, A: { x: A.x, y: A.y, z: Az }, B: { x: B.x, y: B.y, z: Bz } });
  if (!plan.ok) {
    if (l.topWas !== undefined) {
      lvFind(l.a.lv, l.a.id).top = l.topWas;
      delete l.topWas;
    }
    return { ok: false, err: plan.err, plan };
  }
  const lay = ensureLayer('Вентиляция');
  const sys = A.sys || B.sys || S.vent.cur;
  l.sysId = sys;
  const toLv = plan.at === 'upper' ? up : lo;
  const zc = z => lvLocalZ(lo, toLv, z);
  const note = e => {
    l.made.push({ lv: toLv.id, id: e.id });
    return e;
  };
  const mkDuct = (pts, sec) => {
    const q = pts.map(p => Object.assign(P(p.x, p.y), { z: Math.round(p.z * 10) / 10 }));
    shiftVertical(q);
    return note(
      lvPush(toLv.id, {
        type: 'duct',
        pts: q,
        shape: sec.shape,
        d: sec.d,
        w: sec.w,
        hh: sec.hh,
        z: q[0].z,
        sys,
        flow: 0,
        mat,
        ins,
        from: null,
        to: null,
        rlk: l.id,
        layer: lay
      })
    );
  };
  const pts = plan.pts.map(p => ({ x: p.x, y: p.y, z: zc(p.z) }));
  if (plan.coaxial) {
    if (A.kind === 'duct' || B.kind === 'duct') {
      if (pts.length) mkDuct(pts, secA);
      rlinkPierceFor(l, up.id, A, secA, ins);
    }
    l.jl = { x: A.x, y: A.y, z: pts.length ? plan.pts[1].z : Az };
  } else {
    if (diff) {
      // a reducer in the middle of the horizontal run (a part stands on a horizontal run)
      const r = reducerFor(secA, secB);
      if (r.err) return failBuild(l, r.err);
      const Lp = hvDim({ kind: r.kind, ...r.part })[0];
      const a = pts[1],
        b = pts[2],
        run = dist(a, b),
        half2 = Lp / 2 + 40;
      if (run < 2 * half2 + 40)
        return failBuild(
          l,
          `на горизонтальном участке ${Math.round(run)} мм не помещается переход сечения (${Math.round(2 * half2)} мм)`
        );
      const u = { x: (b.x - a.x) / run, y: (b.y - a.y) / run },
        m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      mkDuct([pts[0], pts[1], { x: m.x - u.x * half2, y: m.y - u.y * half2, z: pts[1].z }], secA);
      note(
        lvPush(toLv.id, {
          type: 'hvu',
          kind: r.kind,
          p: P(m.x, m.y),
          rot: Math.atan2(u.y, u.x) + (r.flip ? Math.PI : 0),
          ...r.part,
          sys,
          z: Math.round(pts[1].z),
          rlk: l.id,
          layer: lay
        })
      );
      mkDuct([{ x: m.x + u.x * half2, y: m.y + u.y * half2, z: pts[1].z }, pts[2], pts[3]], secB);
      l.tr = trName({ s1: secA, s2: secB });
    } else mkDuct(pts, secA);
    rlinkPierceFor(
      l,
      up.id,
      plan.hole,
      secA.shape === 'rect' && secB.shape === 'rect' ? bigSec : { ...secA, d: Math.max(secA.d, secB.d) },
      ins
    );
    l.jl = plan.at === 'lower' ? { x: B.x, y: B.y, z: plan.pts[3].z } : { x: A.x, y: A.y, z: plan.pts[0].z };
  }
  l.ju = plan.at === 'upper' && !plan.coaxial ? { x: A.x, y: A.y, z: zc(plan.pts[0].z) } : { x: B.x, y: B.y, z: B.z };
  l.off = Math.round(plan.offset);
  l.form = l.form || 'auto';
  l.done = plan.form;
  l.zh = plan.zh != null ? Math.round(plan.zh) : null;
  l.angs = plan.turns;
  l.at = plan.at;
  l.secs = [secA, secB];
  l.pa = { x: A.x, y: A.y };
  l.pb = { x: B.x, y: B.y };
  return { ok: true, plan };
}
/** Undoes what a failed build left (including the lowered top of a shaft) and returns the refusal. */
function failBuild(l, err) {
  const keep = l.topWas;
  ventLinkClear(l);
  if (keep !== undefined) lvFind(l.a.lv, l.a.id).top = keep;
  return { ok: false, err };
}
/** The hole in the slab of the upper level for the transition (a new one is tied to the link). */
function rlinkPierceFor(l, upId, at, sec, ins) {
  const size =
    sec.shape === 'rect'
      ? { shape: 'rect', w: sec.w + 2 * ins, h: sec.hh + 2 * ins }
      : { shape: 'round', d: sec.d + 2 * ins };
  const h = rlinkPierce(upId, { x: at.x, y: at.y }, size, l.id);
  if (h.rlk === l.id) l.made.push({ lv: upId, id: h.id });
}

/* ---------- making and removing ---------- */
/**
 * Links the riser end `a` (refs { lv, id, ch?, end }) to `b` and builds the transition. o: { mode: 'under' | 'over', form }.
 * Returns { ok, link, err? }; on a failure of the build nothing is left (the record is removed).
 */
export function ventLinkMake(a, b, o = {}) {
  const l = rlinkAdd({ sys: SYS, a, b, mode: o.mode, form: o.form });
  if (l.err) return { ok: false, err: l.err, link: l.link || null };
  const r = ventLinkBuild(l);
  if (!r.ok) {
    rlinkDel(l.id);
    return { ok: false, err: r.err };
  }
  return { ok: true, link: l, plan: r.plan };
}
/** Removes a link with everything it built. */
export function ventLinkRemove(id) {
  const l = rlinkGet(id);
  if (!l) return false;
  ventLinkClear(l);
  rlinkDel(id);
  return true;
}
/**
 * Links the risers that stand in line (within the tolerance in the plan) on neighbouring levels: the top of each riser
 * of a level to the bottom of the riser above it. lvId — only the pairs that touch the level. Returns the links made.
 */
export function ventLinkAuto(lvId) {
  const made = [];
  for (const lo of LV().list) {
    const up = lvNeighbour(lo.id, 1);
    if (!up || (lvId != null && lo.id !== lvId && up.id !== lvId)) continue;
    const tops = ventRiserEnds(lo.id).filter(q => q.ref.end === 'top'),
      bots = ventRiserEnds(up.id).filter(q => q.ref.end === 'bottom');
    for (const t of tops)
      for (const b of bots) {
        if (!rlinkAxial(t, b, RL_TOL)) continue;
        const r = ventLinkMake(t.ref, b.ref);
        if (r.ok) made.push(r.link);
      }
  }
  return made;
}
/** The link of the riser of an element on a level (any of its ends), or []. */
export function ventLinksOf(lvId, id, ch) {
  return rlinkAt(lvId, id, ch).filter(l => l.sys === SYS);
}
/** Whether the element is a riser the links know (a shaft or a duct with a vertical end). */
function isRiser(e) {
  return e.type === 'vshaft' || (e.type === 'duct' && ductVertEnds(e).length > 0);
}
// a new riser over or under a riser in line joins it at once (a transition off the axis is made only by the command)
afterAdd(e => {
  if (!isRiser(e) || e.rlk != null || !S.x.lv || S.x.lv.list.length < 2) return;
  const cur = lvCur().id;
  const made = ventLinkAuto(cur).filter(l => [l.a, l.b].some(r => r.lv === cur && r.id === e.id));
  if (made.length) {
    changed();
    log(`Стояк соединён со стояком соседнего этажа (в одной оси): связей ${made.length}`);
  }
}, 60);

/* ---------- command ---------- */
/** The riser end under a click on the open level: { ref, x, y, … } or null; `end` — the end that goes through the slab. */
function riserAt(p, end) {
  let best = null;
  for (const q of ventRiserEnds(lvCur().id)) {
    if (q.ref.end !== end) continue;
    const e = lvFind(q.ref.lv, q.ref.id);
    const r = Math.max(q.w || 0, q.hh || 0, q.d || 0) / 2 + 12 / (view.k || 1);
    const d = e.type === 'vshaft' ? dist(P(q.x, q.y), p) : dist(P(q.x, q.y), p);
    if (d < Math.max(r, 90) && (!best || d < best.d)) best = { ...q, d };
  }
  return best;
}
/** The command СОЕДИНИТЬСТОЯКИ: a riser of this level, then the nearest riser of the level above or below; Enter joins them. */
function mkVentLink() {
  let dir = mkVentLink.dir || 1,
    mode = mkVentLink.mode || 'under',
    form = mkVentLink.form || 'auto',
    from = null,
    cands = [],
    ci = 0;
  const lab = q => {
    const lv = lvOf(q.ref.lv);
    return `${q.label} (${lv ? lv.n : ''}, смещение ${Math.round(dist(P(q.x, q.y), P(from.x, from.y)))} мм)`;
  };
  return {
    name: 'ventlink',
    base: () => null,
    prompt: () =>
      !from
        ? `Связь стояков: щёлкните стояк (вентканал или вертикальный воздуховод) этого этажа [${dir > 0 ? 'Вверх' : 'Вниз'}/Под потолком/Над полом/Ортогонально/45/Авто] (${dir > 0 ? 'к этажу выше' : 'к этажу ниже'}, ${mode === 'under' ? 'под потолком нижнего' : 'над полом верхнего'}):`
        : `Стояк на соседнем этаже: ${cands.length ? lab(cands[ci]) : 'нет'} — Enter соединить [Следующий/Под потолком/Над полом/Ортогонально/45]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const set = (k, v) => ((mkVentLink[k] = v), true);
      if (/^(вверх|в)$/.test(t)) return ((dir = 1), set('dir', 1));
      if (/^(вниз|н)$/.test(t)) return ((dir = -1), set('dir', -1));
      if (/^под/.test(t)) return ((mode = 'under'), set('mode', 'under'));
      if (/^над/.test(t)) return ((mode = 'over'), set('mode', 'over'));
      if (/^ортог|^90/.test(t)) return ((form = 'ortho'), set('form', 'ortho'));
      if (/^45|^диаг|^утк/.test(t)) return ((form = 'diag'), set('form', 'diag'));
      if (/^авто/.test(t)) return ((form = 'auto'), set('form', 'auto'));
      if (/^след|^с$/.test(t) && cands.length) {
        ci = (ci + 1) % cands.length;
        return true;
      }
      return false;
    },
    onPoint(p) {
      const mine = riserAt(p, dir > 0 ? 'top' : 'bottom');
      if (!mine) {
        log('Здесь нет стояка с концом, который идёт через перекрытие', true);
        return;
      }
      const cur = lvCur(),
        nb = lvNeighbour(cur.id, dir);
      if (!nb) {
        log(dir > 0 ? 'Выше нет этажа' : 'Ниже нет этажа', true);
        return;
      }
      from = mine;
      cands = ventRiserEnds(nb.id)
        .filter(q => q.ref.end === (dir > 0 ? 'bottom' : 'top'))
        .sort((a, b) => dist(P(a.x, a.y), P(mine.x, mine.y)) - dist(P(b.x, b.y), P(mine.x, mine.y)));
      ci = 0;
      if (!cands.length) {
        log(`На этаже «${nb.n}» нет стояков`, true);
        from = null;
      }
    },
    onEnter() {
      if (!from || !cands.length) return 'end';
      const o = cands[ci];
      const [a, b] = dir > 0 ? [from.ref, o.ref] : [o.ref, from.ref];
      pushUndo();
      const r = ventLinkMake(a, b, { mode, form });
      if (r.ok) {
        changed();
        const l = r.link;
        log(
          l.off <= RL_TOL
            ? 'Стояки соединены в одной оси'
            : `Стояки соединены со смещением ${l.off} мм: ${l.done === 'diag' ? `два отвода по ${l.angs[0]}°` : 'два отвода 90°'}, ${l.at === 'lower' ? 'под потолком нижнего этажа' : 'над полом верхнего этажа'}${l.tr ? `, переход ${l.tr}` : ''}`
        );
      } else log(`Связь не построена: ${r.err}`, true);
      return 'end';
    }
  };
}
defineTools({
  ventlink: {
    command: { t: 'СОЕДИНИТЬСТОЯКИ', m: mkVentLink, a: ['ventlink', 'соединитьстояки', 'связьэтажей', 'стояксвязь'] },
    title: 'Связь вентиляционных стояков соседних этажей · СОЕДИНИТЬСТОЯКИ',
    icon: '<rect x="3" y="2" width="5" height="7"/><rect x="12" y="11" width="5" height="7"/><path d="M5.5 9v3h9v-1M14.5 11"/>',
    help: 'Связь стояков: щёлкните вентканал или вертикальный воздуховод этого этажа — программа найдёт ближайший стояк соседнего этажа. Соосные соединяются прямо, остальные — переходом под потолком нижнего этажа или над полом верхнего: два отвода из ряда материала, участок между ними, переход сечения и проходка в плите.'
  }
});
/**
 * Properties of a riser for the panel: the links of the element and the buttons (`data-xa`): link with the level above /
 * below, remove the link. Returns the HTML of a group body.
 */
export function ventLinkPanel(e, lvId) {
  const rows = ventLinksOf(lvId, e.id).map(l => {
    const mine = l.a.id === e.id && l.a.lv === lvId;
    const peer = lvOf(mine ? l.b.lv : l.a.lv);
    return `<dt>${mine ? '↑ к этажу' : '↓ к этажу'}</dt><dd>${esc(peer ? peer.n : '?')}: ${l.off > RL_TOL ? `смещение ${l.off} мм, ${l.at === 'lower' ? 'под потолком' : 'над полом'}${l.tr ? esc(', переход ' + l.tr) : ''}` : 'в одной оси'} <button class="btn" data-xa="vldel:${escNum(l.id)}">Разорвать</button></dd>`;
  });
  return (
    rows.join('') +
    `<dt></dt><dd><button class="btn" data-xa="vlup">Соединить со стояком этажа выше</button> <button class="btn" data-xa="vldown">Соединить со стояком этажа ниже</button></dd>`
  );
}
/**
 * The panel buttons of a riser: 'vlup' / 'vldown' link its nearest end to the nearest riser of the level above / below,
 * 'vldel:<id>' removes a link. Returns true when the action was one of these.
 */
export function ventLinkAction(e, a) {
  const lvId = lvCur().id;
  if (a.startsWith('vldel:')) {
    pushUndo();
    ventLinkRemove(+a.slice(6));
    changed();
    return true;
  }
  if (a !== 'vlup' && a !== 'vldown') return false;
  const dir = a === 'vlup' ? 1 : -1,
    nb = lvNeighbour(lvId, dir);
  if (!nb) {
    log(dir > 0 ? 'Выше нет этажа' : 'Ниже нет этажа', true);
    return true;
  }
  const end = dir > 0 ? 'top' : 'bottom';
  const mine = ventRiserEnds(lvId).filter(q => q.ref.id === e.id && q.ref.end === end);
  const others = ventRiserEnds(nb.id).filter(q => q.ref.end === (dir > 0 ? 'bottom' : 'top'));
  let best = null;
  for (const m of mine)
    for (const o of others) {
      const d = dist(P(m.x, m.y), P(o.x, o.y));
      if (!best || d < best.d) best = { m, o, d };
    }
  if (!best) {
    log('Нет пары: у этого стояка нет конца в нужную сторону или на соседнем этаже нет стояков', true);
    return true;
  }
  pushUndo();
  const [x, y] = dir > 0 ? [best.m.ref, best.o.ref] : [best.o.ref, best.m.ref];
  const r = ventLinkMake(x, y, { mode: mkVentLink.mode || 'under', form: mkVentLink.form || 'auto' });
  changed();
  log(
    r.ok
      ? r.link.off <= RL_TOL
        ? 'Стояки соединены в одной оси'
        : `Стояки соединены со смещением ${r.link.off} мм`
      : `Связь не построена: ${r.err}`,
    !r.ok
  );
  return true;
}
/** Rows of the properties of a duct: the link of floors that it belongs to (a transition it was built by) or its vertical end is joined by. */
export function ventLinkInfo(e) {
  const rows = [];
  const l = e.rlk != null ? rlinkGet(e.rlk) : null;
  if (l)
    rows.push(
      `<dt>Переход между этажами</dt><dd>${esc(lvOf(l.a.lv).n)} → ${esc(lvOf(l.b.lv).n)}: ${l.off > RL_TOL ? `смещение ${l.off} мм, ${l.at === 'lower' ? 'под потолком' : 'над полом'}` : 'в одной оси'}${l.tr ? esc(', переход ' + l.tr) : ''}</dd>`
    );
  const lv = lvCur();
  for (const k of rlinkAt(lv.id, e.id)) {
    if (k.sys !== SYS || k === l) continue;
    const mine = k.a.lv === lv.id && k.a.id === e.id;
    const peer = lvOf(mine ? k.b.lv : k.a.lv);
    rows.push(
      `<dt>Связь стояка</dt><dd>${mine ? '↑' : '↓'} ${esc(peer ? peer.n : '?')}${k.off > RL_TOL ? `, смещение ${k.off} мм` : ', в одной оси'}</dd>`
    );
  }
  return rows.join('');
}
