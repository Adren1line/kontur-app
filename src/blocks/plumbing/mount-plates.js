/**
 * blocks/plumbing/mount-plates
 *
 * The system of the TECE mounting plates for the wall elbows ½″: the plates 720527 (one elbow), 720528 (two, 80 / 150 apart), 721005 (three, reinforced), the kits 720565 / 721009 / 765130 / 720550
 * (one article: the plate, two elbows and the sound insulation), the pads 718026, the sound elements 718017, the box 718031, the screws 720524 and the TECE Seal System (704801 / 704803).
 * The sizes of a plate are the field `meta.plate` of its library record (tools/sc-tece-plates.py): L — L1…L4 of the catalogue, t — the sheet, at — the places of the elbow axes along the plate,
 * z — the height range from the axis of the elbows, mid / wings — the ranges of the deep part and of the fixing shelves, seat 'mid' — the plate is fixed by its middle (720550),
 * turn / dz — the frame of the maker's model 720528. Nothing about the sizes is written in the code.
 * The seat (mtpSeat): the shelves lie on the bearing face (the studs / the cross-piece of a frame, the masonry under the plaster), the part with the elbows goes L4 deep into the wall; the thread
 * of an elbow ends 42 mm from its flange. What is missing up to the finished face is an extension piece ½″; a thread of the ordinary elbow that would stand out of the finished face sinks the plate.
 * An outlet with the field `cfg.elb` (a new one; the decision of the owner 2026-12-23: a longer elbow, not an extension) takes the shortest elbow whose thread comes to the finished face or stays
 * at most MTP_SUNK under it: 42 mm, 768503 (54), 768502 / 708614 (82) — the kind `walle2` of the library, `meta.len`, `meta.thrd` (the depth of the thread). Its port is the real mouth of the thread;
 * its shelves are flush with the studs of a frame (the board lies flat over them) and the backing is a plywood sheet with a window (mtpPly). An outlet without the field stays as it was.
 */
import { documentState } from '../../core/document.js';
import { dot } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { computeType, gklWall, isKnauf, typeOf, wallInfo } from '../building/index.js';
import { libModel, libModelInfo, libModelPut, libModelsOf } from '../catalog/index.js';
import { devF, devS } from '../routing/index.js';
import { fitFind } from './pipe-fit.js';
import { pwHost, pwSide } from './pipe-inwall.js';
import { WV_ELB } from './wall-valve.js';

/** The flange of the wall elbow — the end of its thread, mm (L3 of 768516 / 768520 / 708610, the table p. 55 of the catalogue). */
const MTP_ELB = 42;
/** The ears of the elbow are this wide, mm (the library model 768516): two elbows cannot stand closer. */
const MTP_EARS = 52;
/** The circle of the ears (three screws of an elbow), mm. */
const MTP_EAR = 20;
/** The plates and the kits by the article: how many elbows they are for, the order of the automatic choice; kits — composition in words. */
const MTP_ART = {
  720527: { n: [1], auto: 1, name: 'пластина на 1 уголок' },
  720528: { n: [1, 2], auto: 2, name: 'пластина на 2 уголка (80 / 150)', pitch: [80, 150] },
  721005: { n: [1, 2, 3], auto: 3, name: 'усиленная пластина на 3 уголка' },
  720565: { n: [2], kit: true, name: 'комплект, шаг 80, с шумоизоляцией и держателем отвода' },
  721009: { n: [2], kit: true, name: 'комплект, шаг 150, усиленная пластина, прокладки' },
  765130: { n: [2], kit: true, name: 'комплект, шаг 150' },
  720550: { n: [2], kit: true, name: 'комплект, шаг 150, уголки на отогнутых полках' }
};
/** What stands under the flanges of the elbows of a loose plate: the pad, the sound element, the box for the Seal System or nothing. */
export const MTP_SND = {
  pad: 'прокладка 718026',
  foam: 'шумопоглощающий элемент 718017',
  box: 'короб 718031 (под Seal System)',
  none: 'без шумоизоляции'
};
const MTP_SEAL_L = 80; // the length of the sleeve 704801 (the model; no number in the catalogue), mm
const MTP_FREE = 5; // the free depth behind the plate in a niche (the tips of the screws), mm
/** The mouth of a thread may stay this deep under the finished face, mm: the tail of the angle valve is 12.6 mm long (the maker's model), 7.6 mm = 4 turns stay in the thread (conditional: MISSING-mp2.md). */
const MTP_SUNK = 5;
/** The depth of the thread of the ordinary elbow (L2 − Z2 = 27 − 12, the table p. 55), mm: a longer elbow may be cut by the milling cutter 740131 as long as this much is left. */
const MTP_THR = 15;

/** The library record of a TECE article (or undefined). */
const mtpRec = art => libModelInfo('tece-' + art);
/** The options of the field «Крепление» of an outlet: [[value, name]…]. */
export const mtpOptions = () => [
  ['auto', 'авто (по числу выводов, шагу и стене)'],
  ...Object.entries(MTP_ART).map(([a, r]) => [a, `TECE ${a} — ${r.name}`])
];
/** The kit data of an article (meta.kit of its record: plate, pitch, under, stand, tilt) or null for a loose plate. */
export const mtpKit = art => (MTP_ART[art] && MTP_ART[art].kit && mtpRec(art) && mtpRec(art).meta.kit) || null;

/** The longer wall elbows for the pipe Ø d with the thread ½″, the shortest first, brass before bronze. */
const mtpLong = d =>
  libModelsOf('plumbing', 'fit')
    .filter(m => m.meta && m.meta.fit === 'walle2' && m.meta.d[0] === d && m.meta.thr === '1/2')
    .sort((a, b) => a.meta.len - b.meta.len || (a.art < b.art ? 1 : -1));
/** The options of the field «Уголок» of an outlet for the pipe Ø d: [[value, name]…]. */
export const mtpElbOptions = d => [
  ['auto', 'авто (по расстоянию до чистовой поверхности)'],
  ['std', `обычный, ${MTP_ELB} мм`],
  ...mtpLong(d).map(m => [
    m.art,
    `TECE ${m.art} — ${m.meta.len} мм${m.art[0] === '7' && m.art[1] === '0' ? ', бронза' : ''}`
  ])
];
/**
 * The elbow of the seat: { art (null — the ordinary one), len, thrd } — by hand, or the shortest whose length covers `need` (from the flange to the finished face) less MTP_SUNK; nothing does —
 * the longest one, the rest is an extension. A kit has its own elbows.
 */
function mtpElbow(q, kit, need) {
  const std = { art: null, len: MTP_ELB, thrd: MTP_THR };
  if (kit || !q.elb || q.elb === 'std') return std;
  const L = mtpLong(q.d).map(m => ({ art: m.art, len: m.meta.len, thrd: m.meta.thrd }));
  if (q.elb !== 'auto') return L.find(x => x.art === q.elb) || std;
  const A = [std, ...L];
  return A.find(x => x.len >= need - MTP_SUNK) || A.find(x => x.len === A[A.length - 1].len);
}

const mtpMemo = new WeakMap();
/**
 * The wall behind the outlet e: { w, sgn (the direction of the local x along the wall), t (the place along it), frame, skin (plaster and boards over the bearing face), cav (the free depth
 * behind that face, up to the boards of the other side), th } or null without a wall.
 */
function mtpWall(e) {
  const key = documentState.docVer + '|' + [e.p.x, e.p.y, e.rot, e.host].join('|');
  const m = mtpMemo.get(e);
  if (m && m.key === key) return m.v;
  const walls = query('wall');
  const w = walls.find(x => x.id === e.host) || (pwHost(e.p, walls) || {}).w || null;
  const wi = w && wallInfo(w);
  let v = null;
  if (wi) {
    const sd = dot(devF(e), wi.n) >= 0 ? 1 : -1;
    const s = pwSide(w, sd),
      frame = isKnauf(w);
    let cav = Math.max(0, w.th - s.fin - s.sheets);
    if (frame) {
      const L = computeType(typeOf(w)).layers;
      cav = 0;
      let seen = false;
      for (const l of sd > 0 ? L : L.slice().reverse()) {
        if (!seen && (l.cls === 'gkl' || l.cls === 'plas')) continue;
        if (l.cls === 'gkl') break;
        seen = true;
        cav += l.th;
      }
    }
    v = {
      w,
      frame,
      skin: s.fin + s.sheets,
      cav,
      th: w.th,
      sgn: dot(devS(e), wi.u) >= 0 ? 1 : -1,
      t: dot({ x: e.p.x - w.a.x, y: e.p.y - w.a.y }, wi.u)
    };
  }
  mtpMemo.set(e, { key, v });
  return v;
}

/** How far the tips of the screws 720524 (16 mm) stand out behind the sheet of the seat, mm: less the ear of the elbow (4 / 5), the insulation and the sheet. */
const mtpTail = (P, stand, long) => Math.max(0, 16 - (long ? 4 : 5) - stand - P.t);
/** How far the tips of the screws of the seat st go into the board of the other side of a frame, mm (<= 0 — they stay in the cavity; masonry — never). */
const mtpProud = st =>
  st && st.W && st.W.frame ? mtpTail(st.P, st.stand, !!(st.elb && st.elb.art)) - st.y0 - st.W.skin - st.W.cav : 0;
/** The span [a, b] of a seat (its deep part) along its wall. */
const mtpSpan = st => st.mid.map(x => st.W.t + st.W.sgn * x).sort((a, b) => a - b);
/**
 * How much deeper the plate of the seat st may go, mm, and what stops it: { mm (< 0 — it is over the limit already), why }. A frame: the tips of the screws stay 1 mm off the board of the other side;
 * masonry: the niche is not deeper than half of the wall (the rule of the chases, pwIssues); an outlet on the other side of the wall behind it: the free depth between the two plates, in halves when
 * the other one looks for its place too.
 */
function mtpRoom(st, q) {
  const { W, P } = st;
  if (!W) return { mm: 0, why: 'нет стены' };
  const long = !!(st.elb && st.elb.art),
    tail = mtpTail(P, st.stand, long),
    dep = -st.y0;
  let r = W.frame
    ? { mm: W.skin + W.cav - dep - tail - 1, why: 'мешает лист с другой стороны' }
    : { mm: W.th / 2 - dep - Math.max(MTP_FREE, tail + 1), why: 'ниша — не глубже половины стены' };
  const [a, b] = mtpSpan(st);
  for (const o of q.opp ? q.opp() : []) {
    if (o.st.W.w !== W.w || o.st.W.sgn === W.sgn) continue;
    const [c, d] = mtpSpan(o.st);
    if (c > b || d < a || o.z + o.st.P.z[0] > q.z + P.z[1] || o.z + o.st.P.z[1] < q.z + P.z[0]) continue;
    const free = W.th - dep - tail + o.st.y0 - mtpTail(o.st.P, o.st.stand, !!(o.st.elb && o.st.elb.art)) - 1;
    const mm = o.auto && free > 0 ? free / 2 : free;
    if (mm < r.mm) r = { mm, why: 'мешает вывод с другой стороны стены', opp: true };
  }
  return r;
}

/** The places of n elbows with the given pitch on the plate P: the coordinate along the plate of the middle of the group, or null when the plate has no such places (the most central group wins). */
function mtpPlace(art, P, n, pitch) {
  const A = MTP_ART[art];
  if (!A.n.includes(n) || (n > 1 && (pitch < MTP_EARS || (A.pitch && !A.pitch.includes(pitch))))) return null;
  let best = null;
  for (const a of P.at) {
    const xs = Array.from({ length: n }, (_, i) => a + i * pitch);
    if (!xs.every(x => P.at.some(b => Math.abs(b - x) < 0.5))) continue;
    const mid = (xs[0] + xs[n - 1]) / 2;
    if (best == null || Math.abs(mid) < Math.abs(best)) best = mid;
  }
  return best;
}

/** The pitches of a plate for n elbows, words for the messages: «50, 75, 100, 125, 150». */
function mtpPitches(art, n) {
  const P = mtpRec(art).meta.plate;
  const out = new Set();
  for (const a of P.at) for (const b of P.at) if (b > a && mtpPlace(art, P, n, b - a) != null) out.add(b - a);
  return [...out].sort((a, b) => a - b);
}

/** Why the article does not suit the outlet q = { n, pitch, d, seal } in the wall W: a phrase, or '' when it does. */
function mtpWhy(art, q, W) {
  const P = (mtpRec(art) || { meta: {} }).meta.plate;
  if (!P) return 'нет в библиотеке';
  const K = mtpKit(art);
  if (!MTP_ART[art].n.includes(q.n)) return `рассчитана на ${MTP_ART[art].n.join(' / ')} уголка, а выводов ${q.n}`;
  if (K && q.d !== 16) return `комплект — только под трубу Ø16, а подводка Ø${q.d}`;
  if (mtpPlace(art, P, q.n, q.pitch) == null)
    return `нет мест под шаг ${q.pitch} мм (есть ${mtpPitches(art, q.n).join(' / ')})`;
  if (q.seal && K && (K.under === 'foam' || K.under === 'cover'))
    return 'шумопоглощающие элементы (чехлы) комплекта несовместимы с муфтой Seal System';
  const L4 = P.L[3] + (+q.sink || 0);
  if (W && W.frame && L4 > W.cav)
    return `глубина ${L4} мм${q.sink ? ` (с утапливанием ${q.sink} мм)` : ''} больше полости каркаса ${Math.round(W.cav)} мм`;
  if (W && !W.frame && W.skin + L4 - P.t + MTP_FREE > W.th / 2)
    return `ниша ${Math.round(W.skin + L4 - P.t + MTP_FREE)} мм глубже половины стены ${Math.round(W.th)} мм`;
  return '';
}

/** The articles that suit the outlet q in the wall W, the loose plates in the order of the automatic choice first, then the kits. */
function mtpFits(q, W) {
  return Object.keys(MTP_ART)
    .filter(a => !mtpWhy(a, q, W))
    .sort((a, b) => (MTP_ART[a].auto || 9) - (MTP_ART[b].auto || 9));
}

/**
 * The seat of the plate of an outlet. q: { e (the fixture), fix ('auto' or an article), n, pitch, d, fin (the finished face from the wall surface), snd (MTP_SND), seal, elb (the elbow; undefined —
 * an outlet of an older project), sinkA (the plate is sunk by the program: exactly as far as the thread stands out, while there is room — mtpRoom; what is left is cut off when the thread allows it),
 * sink (by hand, mm), trim (by hand: the thread that stands out is cut flush with the finish), opp() (the outlets of the other side of the wall: [{ st, z, auto }]), z (the height of the axes) }.
 * Returns { art, kit, P (meta.plate), why (what is wrong, '' — nothing), fits (the articles that suit), W, dx (the place of the plate's zero from the middle of the outlets, local), y0 (the back
 * of the sheet with the elbows), yT (the end of the threads), axis (the axis of the pipes), ext (the extension up to the finished face), rec (how deep the shelves are sunk), under, stand,
 * tilt, mid / wings (local ranges along the wall), deep (the depth of the plate from the wall surface), elb (mtpElbow; null — an outlet without the field), over (how far the thread stands out of the
 * finished face), cut (how much of it is cut off), front (the front of the shelves), port (the mouth: the end of the thread or of the extension) } or null when no plate of TECE has such places at all.
 */
export function mtpSeat(q) {
  const W = mtpWall(q.e);
  const fits = mtpFits(q, W);
  let art = q.fix;
  if (!MTP_ART[art]) {
    // automatic: the first loose plate that suits, with room for the tips of the screws behind it (an outlet of an older project — without that rule); nothing suits — the shallowest one with such places (the check tells what is wrong)
    const loose = fits.filter(a => MTP_ART[a].auto);
    art = (q.elb && loose.find(a => mtpProud(mtpSeat({ ...q, fix: a })) <= 0)) || loose[0];
    if (!art)
      art = Object.keys(MTP_ART)
        .filter(a => MTP_ART[a].auto && mtpRec(a) && mtpPlace(a, mtpRec(a).meta.plate, q.n, q.pitch) != null)
        .sort((a, b) => mtpRec(a).meta.plate.L[3] - mtpRec(b).meta.plate.L[3])[0];
  }
  const R = art && mtpRec(art);
  if (!R || !R.meta.plate) return null;
  const P = R.meta.plate,
    kit = mtpKit(art);
  const c = mtpPlace(art, P, q.n, q.pitch);
  const under = kit ? kit.under || 'none' : MTP_SND[q.snd] ? q.snd : 'pad';
  const stand = kit
    ? kit.stand
    : under === 'none'
      ? 0
      : (fitFind(under === 'foam' ? 'foam' : 'pad', () => true) || { meta: {} }).meta.stand || 0;
  const skin = W ? W.skin : 0,
    L4 = P.L[3];
  // the older outlets: the back of the shelves on the bearing face; now in a frame their front is flush with it, the board does not rest on the plate
  const flush = !!q.elb && !!W && W.frame;
  let y0 = (flush ? 0 : P.t) - skin - L4 - (+q.sink || 0);
  const elb = mtpElbow(q, kit, q.fin - (y0 + P.t + stand));
  let yT = y0 + P.t + stand + elb.len;
  // the local frame of the model: it looks into the room with its +x to the left, a fixture has it to the right
  const dx = c || 0,
    neg = r => [dx - r[1], dx - r[0]];
  const mid = neg(P.mid);
  let rec = 0,
    room = null;
  if (!q.elb) rec = Math.max(0, yT - q.fin);
  else if (q.sinkA && yT > q.fin) {
    room = mtpRoom({ W, P, y0, stand, elb, mid }, q);
    rec = yT - q.fin <= room.mm ? yT - q.fin : Math.max(0, Math.floor(room.mm));
  }
  y0 -= rec;
  yT -= rec;
  const axis = y0 + P.t + stand + MTP_ELB - WV_ELB,
    out = Math.max(0, yT - q.fin),
    cut = (q.trim || q.sinkA) && out <= mtpCut(elb) ? out : 0;
  yT -= cut;
  const ext = q.fin - yT;
  return {
    art,
    kit,
    P,
    why: mtpWhy(art, q, W),
    fits,
    W,
    dx,
    y0,
    yT,
    axis,
    ext,
    rec: rec + (+q.sink || 0),
    elb: q.elb ? elb : null,
    over: Math.max(0, -ext),
    cut,
    front: y0 + L4,
    port: !q.elb || ext > MTP_SUNK ? q.fin : yT,
    under,
    stand,
    tilt: kit ? kit.tilt || 0 : 0,
    mid,
    room,
    wings: P.wings.map(neg),
    deep: -y0 + (q.elb ? Math.max(MTP_FREE, mtpTail(P, stand, !!elb.art) + 1) : MTP_FREE)
  };
}

/** The plywood backing: the thickness and the height of the strip as the program has always had them for this backing («Фанера 18 мм, полоса 150 мм»), mm. */
const MTP_PLY = { th: 18, h: 150 };
/** How much of the thread of the elbow may be cut off after the finish (the cutter 740131): the depth of the thread over that of the ordinary elbow, mm. */
const mtpCut = elb => (elb.art ? Math.max(0, elb.thrd - MTP_THR) : 0);
/** True when the thread of the seat is brought to the finished face by an extension piece. */
export const mtpExt = st => st.ext > MTP_SUNK;
/** The library record of the longer elbow of the seat, or null for the ordinary one / a kit. */
export const mtpElbRec = st => (st && st.elb && st.elb.art && mtpRec(st.elb.art)) || null;

/** The key of the readiness of the models of a seat (part of the 3D key of the outlet). */
export const mtpKey = (st, seal) =>
  st && [
    st.art,
    ...[...mtpParts(st), ...(seal ? ['704801', '704803'] : [])].map(a => !!libModel('tece-' + a)),
    Math.round(st.y0 * 10),
    Math.round(st.dx),
    st.under,
    ...(st.elb ? [st.elb.art, mtpElbRec(st) && !!libModel(mtpElbRec(st).id), Math.round(st.cut * 10), st.port] : [])
  ];
/** The articles of the models a seat is drawn of (the elbows are drawn by the outlet). */
const mtpParts = st => [
  st.art,
  ...(st.kit
    ? []
    : [
        '720524',
        ...(st.under === 'pad' || st.under === 'box' ? ['718026'] : []),
        ...(st.under === 'foam' ? ['718017'] : [])
      ])
];

/** Draws a library model in the local frame of a fixture with its origin at [x, y, z] (the model is turned, not mirrored: its +x looks to the left from the room); false until it is loaded. */
function mtpPut(mb, art, at, map) {
  const M = libModel('tece-' + art);
  if (!M) return false;
  const f = map || ((x, y, z) => [x, y, z]);
  libModelPut(
    mb,
    M,
    Object.keys(M.parts),
    (x, y, z) => {
      const p = f(x, y, z);
      return [at[0] - p[0], at[1] + p[1], at[2] + p[2]];
    },
    true
  );
  return true;
}

/**
 * Draws the plate of the seat st with the insulation and the screws (a kit — with its elbows too) at the height h: xs — the places of the outlets. Returns true when the elbows are drawn
 * (a loaded kit): the outlet then does not draw them.
 */
export function mtpBuild(mb, st, xs, h) {
  const P = st.P;
  const ok = mtpPut(mb, st.art, [st.dx, st.y0, h], P.turn ? (x, y, z) => [-x, -y, z + (P.dz || 0)] : null);
  if (!ok) {
    // while the file loads: the bent sheet by the sizes of the record
    mb.tag('TECE ' + st.art);
    const y1 = st.y0 + P.L[3];
    mb.box(st.mid[0], st.y0, h + P.z[0], st.mid[1], st.y0 + P.t, h + P.z[1], '#b4bac0');
    for (const w of st.wings) mb.box(w[0], y1 - P.t, h + P.z[0], w[1], y1, h + P.z[1], '#b4bac0');
  }
  if (st.kit) return ok;
  const yF = st.y0 + P.t;
  for (const x of xs) {
    if (st.under === 'foam') mtpPut(mb, '718017', [x, yF, h]);
    else if (st.under !== 'none') mtpPut(mb, '718026', [x, yF, h]);
    for (const [a, b] of [
      [MTP_EAR, 0],
      [0, MTP_EAR],
      [-MTP_EAR, 0]
    ])
      mtpPut(mb, '720524', [x + a, yF + st.stand + (mtpElbRec(st) ? 4 : 5), h + b]);
  }
  return false;
}

/** Draws the Seal System of an outlet: the sleeve 704801 from the thread to the finished face (cut flush with it) and the collar 704803 on the wall surface under the finish. */
export function mtpBuildSeal(mb, xs, h, yT, fin) {
  const y0 = yT - 8;
  xs.forEach((x, i) => {
    mtpPut(mb, '704801', [x, y0, h], (a, b, c) => [a, Math.min(b, Math.max(1, fin - y0)), c]);
    mtpPut(mb, '704803', [x, Math.min(0, fin - 0.6) - i * 1.2, h]);
  });
}

/** One specification row of an article of the library. */
const mtpRow = (art, q) => ['tece' + art, `TECE ${art} ${(mtpRec(art) || {}).name || ''}`, q, 'шт'];
/** The specification rows [key, name, q, unit] of the seat for n outlets: a kit is one row (its parts are not counted again), a loose plate — the plate, the insulation, the screws. */
export function mtpRows(st, n) {
  const rows = [mtpRow(st.art, 1)];
  if (!st.kit) {
    if (st.under === 'pad') rows.push(mtpRow('718026', n));
    if (st.under === 'foam')
      rows.push(
        st.elb && st.elb.art
          ? ['tece718022', 'TECE 718022 Шумопоглощающий элемент для настенного уголка, удлинённого ½″', n, 'шт']
          : mtpRow('718017', n)
      );
    if (st.under === 'box')
      rows.push(['tece718031', 'TECE 718031 Звукоизолирующий короб для настенных уголков 16–20 × Rp ½″', n, 'шт']);
    rows.push(mtpRow('720524', 3 * n));
  }
  if (st.cut > 0.5)
    rows.push([
      'wocut' + Math.round(st.cut),
      `Подрезка уголка ½″ по чистовой поверхности фрезой TECE 740131, ${Math.round(st.cut)} мм`,
      n,
      'шт'
    ]);
  if (mtpExt(st))
    rows.push([
      'woext' + Math.round(st.ext),
      `Удлинитель ½″ от уголка до чистовой поверхности, ${Math.round(st.ext)} мм (артикул уточнить)`,
      n,
      'шт'
    ]);
  rows.push([
    'wofixk',
    'Крепёж полок монтажной пластины к основанию (дюбель / саморез, уточнить)',
    st.wings.length * 2,
    'шт'
  ]);
  return rows;
}
/** The specification rows of the Seal System of n outlets. */
export const mtpSealRows = n => [mtpRow('704801', n), mtpRow('704803', n)];

/** The size of the niche in masonry for the seat: { x0, x1 (local), z0, z1 (from the axis), dep (from the wall surface) }. */
export const mtpNiche = st => ({
  x0: st.mid[0] - 5,
  x1: st.mid[1] + 5,
  z0: st.P.z[0] - 5,
  z1: st.P.z[1] + 5,
  dep: st.deep
});

/**
 * The plywood backing of a seat in a frame: one sheet between two studs with a window for each deep part of the plate and a slot down for each pipe that runs through its thickness; the shelves are
 * fixed to it. Returns { h (height), th, z0 (its bottom from the axis of the elbows), y (its front from the wall surface: behind the shelves, so that they stay flush with the studs),
 * holes: [[x0, z0, x1, z1]…] (local along the wall, from the axis) }; od — the outer Ø of a pipe in its sleeve, xs — the outlets.
 */
export function mtpPly(st, xs, od) {
  const zc = (st.P.z[0] + st.P.z[1]) / 2,
    z0 = zc - MTP_PLY.h / 2,
    y = st.front - st.P.t;
  const deep =
    st.P.seat === 'mid'
      ? [
          [st.mid[0], st.wings[0][0]],
          [st.wings[0][1], st.mid[1]]
        ]
      : [st.mid];
  const holes = deep.map(r => [r[0] - 2, st.P.z[0] - 2, r[1] + 2, st.P.z[1] + 2]);
  const r = Math.max(od, st.under === 'foam' || st.under === 'cover' ? 31 : 0) / 2 + 3;
  // the sleeve of the pipe is in the thickness of the sheet
  if (st.axis + r > y - MTP_PLY.th) for (const x of xs) holes.push([x - r, z0, x + r, st.P.z[0]]);
  return { ...MTP_PLY, z0, y, holes };
}

/** The remarks of a seat: [{ lvl, msg }] — an unsuitable article with the ones that suit, a stud of the frame in the deep part of the plate, the thread deeper than the sleeve reaches. */
export function mtpIssues(st, q, h) {
  const out = [];
  const list = st.fits.length
    ? 'Подойдёт: TECE ' + st.fits.map(a => `${a}${MTP_ART[a].kit ? ' (комплект)' : ''}`).join(', ') + '.'
    : mtpAdvice(q, st.W);
  if (st.why) out.push({ lvl: 'bad', msg: `Монтажная пластина TECE ${st.art}: ${st.why}. ${list}` });
  if (q.seal && !st.kit && st.under === 'foam')
    out.push({
      lvl: 'bad',
      msg: 'Шумопоглощающий элемент TECE 718017 несовместим с гидроизоляционной муфтой Seal System: поставьте короб TECE 718031.'
    });
  if (q.seal && st.ext + 8 > MTP_SEAL_L)
    out.push({
      lvl: 'warn',
      msg: `Муфта Seal System (${MTP_SEAL_L} мм) не доходит до чистовой поверхности: резьба уголка на ${Math.round(st.ext)} мм глубже.`
    });
  if (q.elb) out.push(...mtpElbIssues(st, q));
  const W = st.W;
  if (W && W.frame) {
    const G = gklWall(W.w);
    // the plate goes through the plane of the studs with its deep part; the kit 720550 (seat 'mid') — with its two shelves
    const zones =
      st.P.seat === 'mid'
        ? [
            [st.mid[0], st.wings[0][0]],
            [st.wings[0][1], st.mid[1]]
          ]
        : [st.mid];
    const hit = ((G && G.studs) || []).some(s => {
      if (s.z0 > h || s.z1 < h) return false;
      const x = (s.x - W.t) * W.sgn;
      if (q.elb) {
        // the real body of the stud: the web on its plane, the flanges 50 mm to one side
        const x2 = (s.x + (s.dir || 1) * 50 - W.t) * W.sgn;
        return zones.some(r => Math.max(x, x2) > r[0] && Math.min(x, x2) < r[1]);
      }
      return zones.some(r => x > r[0] - 25 && x < r[1] + 25);
    });
    if (hit)
      out.push({
        lvl: 'warn',
        msg: `Стойка каркаса попадает в утопленную часть пластины TECE ${st.art} (${Math.round(st.mid[1] - st.mid[0])} мм): сдвиньте вывод между стойками.`
      });
  }
  return out;
}
/** The remarks of the elbow of a seat: the thread stands out of the finished face (how far and what to do), or an extension stays (why no longer elbow). */
function mtpElbIssues(st, q) {
  const out = [],
    W = st.W,
    mm = Math.round(st.over),
    name = st.elb.art ? `Уголок TECE ${st.elb.art} (${st.elb.len} мм)` : `Уголок ${MTP_ELB} мм`;
  const sunk = st.rec > 0.5 ? `, пластина утоплена на ${Math.round(st.rec)} мм` : '',
    lim = st.room || mtpRoom(st, q);
  if (st.cut > 0.5 && !q.trim)
    out.push({
      lvl: 'info',
      msg: `${name}${sunk} (глубже нельзя: ${lim.why}): подрезать по плитке на ${Math.round(st.cut)} мм (фреза TECE 740131).`
    });
  if (st.over > 1) {
    const how = [];
    if (lim.mm >= st.over && !q.sinkA)
      how.push(
        `утопите пластину ещё на ${Math.ceil(st.over)} мм${W && W.frame ? '' : ' (ниша глубже)'} — поле «Утопить пластину» или «Утопить автоматически»`
      );
    const oth = st.fits.filter(a => {
      const s = a !== st.art && mtpSeat({ ...q, fix: a });
      return s && !s.why && s.over <= 1 && !mtpExt(s);
    });
    if (oth.length) how.push(`другая пластина: TECE ${oth.join(', ')}`);
    if (st.over <= mtpCut(st.elb))
      how.push('подрежьте уголок после отделки фрезой TECE 740131 — поле «Подрезать по чистовой»');
    out.push({
      lvl: 'warn',
      msg: `${name}${sunk}${q.sinkA ? ` (глубже нельзя: ${lim.why})` : ''} торчит из чистовой поверхности на ${mm} мм. ${how.length ? 'Что сделать: ' + how.join('; ') + '.' : 'Возьмите уголок короче: остаток закроет удлинитель ½″.'}`
    });
  }
  const proud = st.why ? 0 : mtpProud(st);
  if (proud > 0.05) {
    const oth = st.fits.filter(a => a !== st.art && mtpProud(mtpSeat({ ...q, fix: a })) <= 0);
    out.push({
      lvl: 'warn',
      msg: `Пластина TECE ${st.art}: саморезы заходят в лист с другой стороны на ${Math.max(1, Math.round(proud))} мм; ${oth.length ? `возьмите ${oth.join(' / ')}` : 'возьмите профиль шире или саморез короче'}.`
    });
  }
  const gap = mtpRoom(st, q);
  if (gap.opp && gap.mm < -1)
    out.push({
      lvl: 'warn',
      msg: `Пластина TECE ${st.art} упирается в пластину вывода с другой стороны стены: сдвиньте один из выводов или возьмите стену толще.`
    });
  if (mtpExt(st)) {
    const L = mtpLong(q.d);
    const why = st.kit
      ? `в комплекте TECE ${st.art} уголки ${MTP_ELB} мм, удлинённые ставятся на отдельную пластину`
      : !L.length
        ? `удлинённого уголка под трубу Ø${q.d} у TECE нет (только Ø16)`
        : st.elb.len < L[L.length - 1].meta.len
          ? 'выберите уголок «авто» или длиннее'
          : 'длиннее уголка у TECE нет';
    out.push({
      lvl: 'info',
      msg: `Резьба уголка на ${Math.round(st.ext)} мм глубже чистовой поверхности: остаток закрывает удлинитель ½″ (${why}).`
    });
  }
  return out;
}
/** What to change when no article suits: the pitches that have a plate in this wall, or the thickness of the wall. */
function mtpAdvice(q, W) {
  const ps = [75, 80, 100, 150].filter(p => q.n > 1 && mtpFits({ ...q, pitch: p }, W).length);
  if (ps.length)
    return `Подойдёт шаг ${ps.map(p => `${p} мм (TECE ${mtpFits({ ...q, pitch: p }, W)[0]})`).join(', ')}.`;
  const as = Object.keys(MTP_ART).filter(a => mtpRec(a) && mtpPlace(a, mtpRec(a).meta.plate, q.n, q.pitch) != null);
  return `Нужна стена толще: глубина ${as.map(a => `${a} — ${mtpRec(a).meta.plate.L[3]} мм`).join(', ')}.`;
}
/** The remark for an outlet whose pitch has no plate at all: the pitches that have one. */
export const mtpNoPlate = q =>
  `Для ${q.n} выводов с шагом ${q.pitch} мм монтажной пластины TECE нет. ${mtpAdvice(q, mtpWall(q.e))}`;
