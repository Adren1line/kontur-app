/**
 * blocks/building/walls/frame-acts.js
 *
 * What to say and what to offer about a clash of a route with the frame of a wall (frame-bodies.js frameClash): the text of the remark and the
 * actions on the side of the wall — move the wall (the lining), take a wider profile. The program does none of them itself: each is a button
 * of the remark (checks/validation.js, `acts`), one step of undo. The action on the side of the pipe is given by the owner of the pipe.
 */
import { dot, mul, plural } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { log } from '../../uikit/index.js';
import { profsAll } from '../build-catalog.js';
import { FRAME_GAP, PIPE_WORD, frameClash } from './frame-bodies.js';
import { layoutShiftAct } from './frame-shift.js';
import { KN, computeType, findOrMakeType, isMasonryCls, typeOf } from './wall-types.js';
import { byId, shiftWalls, syncWalls, wallInfo } from './walls.js';

/** A size in mm for a text: one decimal at most, the comma. */
const mmTxt = v => String(Math.round(v * 10) / 10).replace('.', ',');
/**
 * The word for a way along the axis of a wall as it is seen on the plan.
 * @param {object} w wall
 * @param {number} sg +1 — along the axis, −1 — back
 * @returns {string} «вправо», «влево», «вверх по плану», «вниз по плану»
 */
export function planWay(w, sg) {
  const u = mul(wallInfo(w).u, sg);
  if (Math.abs(u.x) >= Math.abs(u.y)) return u.x > 0 ? 'вправо' : 'влево';
  return u.y > 0 ? 'вверх по плану' : 'вниз по плану';
}
/** How far the wall must go across itself (along its normal, mm, signed) for the pipe of the clash h to get clear; null — a shift does not help. */
function wallShiftOf(h) {
  const { b, y } = h,
    R = b.ry,
    K = FRAME_GAP.keep;
  if (h.k === 'lining') return h.frame.y0 >= h.gap.y1 - 0.1 ? y + R + K - h.frame.y0 : y - R - K - h.frame.y1;
  let lo, hi, r;
  if (h.k === 'board') [lo, hi, r] = [h.r0, h.r1, R];
  else if (h.k === 'hole') [lo, hi, r] = [h.y0, h.y1, h.r];
  else return null;
  const room = hi - lo - 2 * r,
    min = h.k === 'hole' ? 0 : FRAME_GAP.min;
  if (room < 2 * min) return null;
  const g = h.k === 'hole' ? 0 : Math.min(K, room / 2);
  return y - Math.max(lo + r + g, Math.min(hi - r - g, y));
}
/** The type of the wall with the least wider profile that holds the pipe of the clash h: { t, name } or null. */
function widerType(h) {
  const t = typeOf(h.w);
  if (!t || (h.k !== 'board' && h.k !== 'hole')) return null;
  const board = h.k === 'board';
  const need = board ? 2 * h.b.ry + 2 * FRAME_GAP.min : 2 * h.r;
  const room = board ? h.r1 - h.r0 : h.y1 - h.y0;
  if (!(room < need) || room > 1e6) return null; // wide enough: a shift of the wall solves it
  const nt = JSON.parse(JSON.stringify(t));
  delete nt.id;
  if (t.kind === 'knauf') {
    const s = KN[t.sys],
      cur = computeType(t).info.prof;
    const p = s && s.profs.find(q => q > cur && room + (q - cur) * (board ? s.fr || 1 : 1) >= need);
    if (!p) return null;
    nt.prof = p;
    return { t: nt, name: `ПС ${p}` };
  }
  // a type of the constructor: its only frame takes the next stud profile
  const fr = (nt.layers || []).filter(l => l.k === 'frame');
  const PR = profsAll();
  if (fr.length !== 1 || !PR[fr[0].p] || PR[fr[0].p].kind !== 'stud') return null;
  const cur = PR[fr[0].p].depth;
  const q = Object.entries(PR)
    .filter(([id, p]) => p.kind === 'stud' && !/^ua/.test(id) && p.depth > cur && room + p.depth - cur >= need)
    .sort((a, b) => a[1].depth - b[1].depth)[0];
  if (!q) return null;
  fr[0].p = q[0];
  return { t: nt, name: q[1].n.split(' + ')[0] };
}
/** The place of the masonry of a composite wall across it on the plan (a number along the normal), to keep it where it is. */
function baseAt(w) {
  let y = w.th / 2;
  const mas = [];
  for (const l of computeType(typeOf(w)).layers) {
    if (!l.frame && isMasonryCls(l.cls)) mas.push(y - l.th / 2);
    y -= l.th;
  }
  return mas.length ? dot(w.a, wallInfo(w).n) + mas[0] : null;
}
/**
 * Moves the wall across itself with the walls joined to it (shiftWalls, the same as a change of the thickness does). The lining of a composite
 * wall moves by the gap of its type: the base stays. One step of undo.
 * @param {number} id wall
 * @param {number} s way along the normal of the wall, mm
 * @returns {boolean}
 */
function wallShiftBy(id, s) {
  const w = byId(id);
  if (!w || w.type !== 'wall') return false;
  const n = wallInfo(w).n;
  pushUndo();
  const base = baseAt(w);
  if (base != null) {
    const nt = JSON.parse(JSON.stringify(typeOf(w)));
    delete nt.id;
    // the gap of the side the lining stands on (the layers go from +n to −n)
    const ls = nt.layers || [];
    const fr = ls.map((l, i) => (l.k === 'frame' ? i : -1)).filter(i => i >= 0);
    const i =
      s > 0
        ? ls.findIndex((l, k) => l.k === 'air' && k > fr[0])
        : ls.findIndex((l, k) => l.k === 'air' && k < fr[fr.length - 1]);
    if (i < 0) return false;
    ls[i].th = Math.round((+ls[i].th + Math.abs(s)) * 10) / 10;
    w.wt = findOrMakeType(nt).id;
    syncWalls();
    // the base stays where it was
    shiftWalls(new Map([[w.id, mul(n, base - baseAt(w))]]));
  } else shiftWalls(new Map([[w.id, mul(n, s)]]));
  changed();
  log(`Стена №${w.id}: ${base != null ? 'облицовка сдвинута' : 'сдвинута'} на ${mmTxt(Math.abs(s))} мм`);
  return true;
}
/** Gives the wall another type (a wider profile), its location line stays. One step of undo. */
function wallTypeSet(id, t, name) {
  const w = byId(id);
  if (!w) return;
  pushUndo();
  w.wt = findOrMakeType(t).id;
  syncWalls();
  changed();
  log(`Стена №${id}: профиль ${name}`);
}
/**
 * The actions of a clash on the side of the wall: «Сдвинуть стену / облицовку на N мм», «Профиль шире: ПС 75».
 * @param {object} h a clash of frameClash
 * @returns {{l:string, t:string, run:()=>void}[]} l — the caption of the button, t — its tip
 */
function frameActs(h) {
  const out = [];
  const w = h.w;
  const W = h.b.src.word || PIPE_WORD;
  const s0 = wallShiftOf(h);
  if (s0 != null && Math.abs(s0) > 0.05) {
    const s = Math.sign(s0) * Math.ceil(Math.abs(s0) - 0.01);
    const lin = h.k === 'lining';
    out.push({
      l: `Сдвинуть ${lin ? 'облицовку' : 'стену'} на ${Math.abs(s)} мм`,
      t: lin
        ? `Облицовка отходит от ${W.gen}; примыкающие стены и проёмы — вместе с ней. Размер помещения изменится.`
        : `Стена смещается так, чтобы принять ${W.acc} в полость; примыкающие стены и проёмы — вместе с ней. Размер помещения изменится.`,
      run: () => wallShiftBy(w.id, s)
    });
  }
  const q = widerType(h);
  if (q)
    out.push({
      l: `Профиль шире: ${q.name}`,
      t: 'Тип стены с более глубоким профилем: линия привязки стены остаётся на месте, толщина растёт.',
      run: () => wallTypeSet(w.id, q.t, q.name)
    });
  return out;
}
/**
 * The text of a clash.
 * @param {object} h a clash of frameClash
 * @returns {string}
 */
export function frameClashText(h) {
  const { b, w } = h,
    W = b.src.word || PIPE_WORD,
    n = b.src.label || 'Труба',
    at = `стена №${w.id}`;
  if (h.k === 'lining')
    return `${n} заходит в каркас облицовки на ${Math.round(h.mm)} мм (${at}): стойки и направляющие не встанут на проектное место — сдвиньте ${W.acc} или облицовку.`;
  if (h.k === 'board') {
    const room = h.r1 - h.r0,
      thick = 2 * b.ry + 2 * FRAME_GAP.min > room;
    return (
      `${n} выходит из полости каркаса в листы на ${mmTxt(h.mm)} мм (${at}): ` +
      (thick
        ? `с изоляцией ${mmTxt(2 * b.ry)} мм, в полости ${mmTxt(room)} мм — нужен профиль шире, двойной раздвинутый каркас (С116) или облицовка с зазором.`
        : `сдвиньте ${W.acc} или стену.`)
    );
  }
  if (h.k === 'hole')
    return `${n} вдоль стены (${at}): отверстие Ø${mmTxt(2 * h.r)} не умещается в стенку профиля ${mmTxt(h.y1 - h.y0)} мм — ведите ${W.acc} по оси профиля или возьмите профиль шире.`;
  if (h.k === 'slope') {
    const N = h.xs.size;
    return (
      `${n} идёт вдоль стены сквозь стойки каркаса (${N} ${plural(N, 'стойка', 'стойки', 'стоек')}, ${at}): отверстия в стойках идут ` +
      (h.fall > 1e-4 ? `с уклоном ${mmTxt(h.fall * 100)} %` : h.fall < -1e-4 ? 'с подъёмом' : 'без уклона') +
      `, а нужно не меньше ${mmTxt(b.src.fall * 100)} % — вода встанет. Задайте уклон трассы: каждое следующее отверстие ниже предыдущего.`
    );
  }
  if (h.k === 'along') {
    const N = h.xs.size;
    return (
      `${n} идёт вдоль стены сквозь стойки каркаса (${N} ${plural(N, 'стойка', 'стойки', 'стоек')}, ${at}): ` +
      (b.src.sewer
        ? 'канализацию сквозь стойки не ведут'
        : b.src.no || 'сквозь стойки проходит только водоснабжение и отопление Ø16–20 в гофре') +
      ' — измените трассу, возьмите двойной раздвинутый каркас (С116) или облицовку с зазором.'
    );
  }
  const go = [
    h.minus ? `на ${h.minus} мм ${planWay(w, -1)}` : '',
    h.plus ? `на ${h.plus} мм ${planWay(w, 1)}` : ''
  ].filter(Boolean);
  if (h.minus && h.plus && h.plus < h.minus) go.reverse();
  if (h.big)
    return (
      `${n} шириной ${mmTxt(h.big)} мм не помещается между стойками каркаса (${at}): в свету ${mmTxt(h.room)} мм, с зазором ${FRAME_GAP.min} мм на сторону нужно ${mmTxt(h.big + 2 * FRAME_GAP.min)} мм — ` +
      `разделите ${W.acc} на два или выберите тип стены с большим шагом стоек${go.length ? `; место без стойки, которую нельзя подвинуть, — ${go.join(' или ')}` : ''}.`
    );
  return (
    `${n} ${h.mm > 0.5 ? 'попадает на стойку каркаса' : `ближе ${FRAME_GAP.min} мм к стойке каркаса`} (${at}): ${h.why}, её не сдвинуть — ` +
    (go.length ? `сдвиньте ${W.acc} ${go.join(' или ')}.` : `перенесите ${W.acc} в другой пролёт между стойками.`)
  );
}
/**
 * The remarks about the clashes of an element (a pipe, a device, a duct…) with the frames of the walls, with the buttons of both sides: the element moved
 * (its owner gives that), the layout of the wall moved, the wall moved or its profile wider.
 * @param {object} e the element whose type gives `frameBodies`
 * @param {(h:object)=>({h?:object,acts?:object[],tail?:string})} [side] what the owner of the element adds to a clash of frameClash: `h` — the clash with its
 *   own ways (minus / plus), acts — its buttons (they go first), tail — words after the text
 * @returns {{lvl:string,msg:string,p:object,acts:object[]}[]}
 */
export function frameIssues(e, side) {
  return (frameClash().get(e.id) || []).map(h => {
    const s = (side && side(h)) || {};
    // a stud under a joint of the sheets: the element goes, or the whole layout of the wall does
    const lay = layoutShiftAct(h);
    return {
      lvl: 'bad',
      msg:
        frameClashText(s.h || h) +
        (s.tail || '') +
        (lay.why ? ` Раскладку стоек и листов не сдвинуть: ${lay.why}.` : ''),
      p: h.p,
      acts: [...(s.acts || []), ...(lay.act ? [lay.act] : []), ...frameActs(h)]
    };
  });
}
