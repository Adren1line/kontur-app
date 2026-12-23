/**
 * blocks/plumbing/mount-plates
 *
 * The system of the TECE mounting plates for the wall elbows ½″: the plates 720527 (one elbow), 720528 (two, 80 / 150 apart), 721005 (three, reinforced), the kits 720565 / 721009 / 765130 / 720550
 * (one article: the plate, two elbows and the sound insulation), the pads 718026, the sound elements 718017, the box 718031, the screws 720524 and the TECE Seal System (704801 / 704803).
 * The sizes of a plate are the field `meta.plate` of its library record (tools/sc-tece-plates.py): L — L1…L4 of the catalogue, t — the sheet, at — the places of the elbow axes along the plate,
 * z — the height range from the axis of the elbows, mid / wings — the ranges of the deep part and of the fixing shelves, seat 'mid' — the plate is fixed by its middle (720550),
 * turn / dz — the frame of the maker's model 720528. Nothing about the sizes is written in the code.
 * The seat (mtpSeat): the shelves lie on the bearing face (the studs / the cross-piece of a frame, the masonry under the plaster), the part with the elbows goes L4 deep into the wall; the thread
 * of an elbow ends 42 mm from its flange. The finished face is the port of the outlet as before: what is missing up to it is an extension piece ½″; a thread that would stand out of the finished
 * face sinks the whole plate.
 */
import { documentState } from '../../core/document.js';
import { dot } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { computeType, gklWall, isKnauf, typeOf, wallInfo } from '../building/index.js';
import { libModel, libModelInfo, libModelPut } from '../catalog/index.js';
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

/** The library record of a TECE article (or undefined). */
const mtpRec = art => libModelInfo('tece-' + art);
/** The options of the field «Крепление» of an outlet: [[value, name]…]. */
export const mtpOptions = () => [
  ['auto', 'авто (по числу выводов, шагу и стене)'],
  ...Object.entries(MTP_ART).map(([a, r]) => [a, `TECE ${a} — ${r.name}`])
];
/** The kit data of an article (meta.kit of its record: plate, pitch, under, stand, tilt) or null for a loose plate. */
export const mtpKit = art => (MTP_ART[art] && MTP_ART[art].kit && mtpRec(art) && mtpRec(art).meta.kit) || null;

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
  const L4 = P.L[3];
  if (W && W.frame && L4 > W.cav) return `глубина ${L4} мм больше полости каркаса ${Math.round(W.cav)} мм`;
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
 * The seat of the plate of an outlet. q: { e (the fixture), fix ('auto' or an article), n, pitch, d, fin (the finished face from the wall surface), snd (MTP_SND), seal }.
 * Returns { art, kit, P (meta.plate), why (what is wrong, '' — nothing), fits (the articles that suit), W, dx (the place of the plate's zero from the middle of the outlets, local), y0 (the back
 * of the sheet with the elbows), yT (the end of the threads), axis (the axis of the pipes), ext (the extension up to the finished face), rec (how deep the shelves are sunk), under, stand,
 * tilt, mid / wings (local ranges along the wall), deep (the depth of the plate from the wall surface) } or null when no plate of TECE has such places at all.
 */
export function mtpSeat(q) {
  const W = mtpWall(q.e);
  const fits = mtpFits(q, W);
  let art = q.fix;
  if (!MTP_ART[art]) {
    // automatic: the first loose plate that suits; nothing suits — the shallowest one with such places (the check tells what is wrong)
    art = fits.find(a => MTP_ART[a].auto);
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
  let y0 = P.t - skin - L4,
    yT = y0 + P.t + stand + MTP_ELB;
  const rec = Math.max(0, yT - q.fin);
  y0 -= rec;
  yT -= rec;
  // the model looks into the room with its +x to the left, the local frame of a fixture has it to the right
  const dx = c || 0,
    neg = r => [dx - r[1], dx - r[0]];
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
    axis: yT - WV_ELB,
    ext: q.fin - yT,
    rec,
    under,
    stand,
    tilt: kit ? kit.tilt || 0 : 0,
    mid: neg(P.mid),
    wings: P.wings.map(neg),
    deep: -y0 + MTP_FREE
  };
}

/** The key of the readiness of the models of a seat (part of the 3D key of the outlet). */
export const mtpKey = (st, seal) =>
  st && [
    st.art,
    ...[...mtpParts(st), ...(seal ? ['704801', '704803'] : [])].map(a => !!libModel('tece-' + a)),
    Math.round(st.y0 * 10),
    Math.round(st.dx),
    st.under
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
      mtpPut(mb, '720524', [x + a, yF + st.stand + 5, h + b]);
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
    if (st.under === 'foam') rows.push(mtpRow('718017', n));
    if (st.under === 'box')
      rows.push(['tece718031', 'TECE 718031 Звукоизолирующий короб для настенных уголков 16–20 × Rp ½″', n, 'шт']);
    rows.push(mtpRow('720524', 3 * n));
  }
  if (st.ext > 5)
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
