/**
 * blocks/building/walls/frame-shift.js
 *
 * The shift of the layout of a framed wall: the ordinary studs TOGETHER with the sheets go along the wall, the pipe stays (the decision of the owner of
 * 2026-12-23 «Нужны оба варианта»: a pipe at a stud under a joint of the sheets is moved, or the layout is). The property of the wall is `gko` (mm from
 * its start to its end, none — 0); the program never sets it itself, only the button of the remark or the user does. gklWall (walls.js) builds by it.
 */
import { plural } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { log } from '../../uikit/index.js';
import { FRAME_GAP, sheetJoints, underJoint, wallBodySig } from './frame-bodies.js';
import { SH_W } from './gkl-sheets.js';
import { byId, gklLayout, gklWall } from './walls.js';

/** The narrowest strip of a sheet at the end of a row the search may leave, mm — the rule of the owner of 2026-12-23. A row that is narrower already may stay as it is. */
const STRIP_MIN = 150;
/** A shift within one sheet: more repeats the same layout. */
const shiftNorm = v => {
  const r = ((Math.round(v) % SH_W) + SH_W) % SH_W;
  return r > SH_W / 2 ? r - SH_W : r;
};
/**
 * The field «Сдвиг раскладки стоек и листов» of the wall (XT.wall.set): any number is brought to −600…600 mm, 0 takes the property away.
 * @param {object} e wall
 * @param {string} k key of the field
 * @param {string|number} raw
 * @returns {boolean} true — the field is handled here
 */
export function layoutShiftSet(e, k, raw) {
  if (k !== 'gko') return false;
  const v = shiftNorm(parseFloat(String(raw).replace(',', '.')) || 0);
  if (v) e.gko = v;
  else delete e.gko;
  return true;
}
/** What the search compares: the joints that are not on a stud, the narrowest strip, the widest bay, the sheets, the pieces that are cut. */
function layoutMeasure(G) {
  const xs = [...new Set(G.studs.map(s => s.x))].sort((a, b) => a - b);
  const J = sheetJoints(G.sides, G.fx0);
  let strip = SH_W,
    sheets = 0,
    cut = 0;
  for (const sd of G.sides)
    for (const ly of sd.layers) {
      sheets += ly.count;
      for (const p of ly.pieces) {
        strip = Math.min(strip, p.w);
        if (p.cut || p.w < SH_W - 1 || p.h < G.Ls - 1) cut++;
      }
    }
  return {
    loose: J.filter(q => !G.studs.some(s => underJoint(q, s.dir > 0 ? s.x : s.x - 50))).length,
    strip,
    sheets,
    cut,
    bay: xs.reduce((m, x, i) => (i ? Math.max(m, x - xs[i - 1]) : m), 0)
  };
}
const shiftMemo = new Map();
/** What the search depends on: the studs, the rows of the sheets, the openings of the wall and the bodies in it. */
const shiftKey = (w, G) =>
  JSON.stringify([
    w.gko || 0,
    G.fx0,
    G.fx1,
    G.Hh,
    G.step,
    G.studs.map(s => [s.x, s.dir, s.z0, s.z1, s.kind]),
    G.sides.map(s => s.layers.map(l => [l.sx0, l.sx1, l.off, l.y0])),
    G.ops.map(o => [o.x0, o.x1, o.z0, o.z1]),
    wallBodySig(w)
  ]);
/** The narrower of the strips at the two ends of the rows of the sheets when the layout goes by s more (gkl-sheets.js surfPieces), without building it. */
function endStrip(G, s) {
  let m = SH_W;
  for (const sd of G.sides)
    for (const l of sd.layers) {
      if (!l.pieces.length) continue;
      const W = l.sx1 - l.sx0,
        off = (((l.off - s) % SH_W) + SH_W) % SH_W;
      const a = Math.min(W, SH_W - off),
        b = (W + off) % SH_W;
      if (a > 1) m = Math.min(m, a);
      if (b > 1 && W > a) m = Math.min(m, b);
    }
  return m;
}
/** A clash of a stud the layout does not move: it stays the same whatever the shift is. */
const stuck = h => h.k === 'stud' && /крайняя|проём|ниши|примыкания/.test(h.why);
/**
 * The least shift of the layout of the wall (from the one it has) with which every pipe of the wall passes between its studs: with the clearance the
 * program keeps, else with the least one; the pitch is not over the design one, the joints of all sides and layers stay on the studs, no strip of a
 * sheet is narrower than STRIP_MIN. A thing on a stud the layout does not move (at an opening, at the end) does not hinder the shift for the others:
 * `left` — how many such are left. Kept while the frame and the bodies in it are the same.
 * @param {object} w wall
 * @returns {{s:number, sheets:number[], cut:number[], left:number}|{why:string}} s — the shift, mm; sheets, cut — [before, after] the sheets and the pieces that are
 *   cut; why — there is no such shift
 */
function layoutShiftFor(w) {
  const G = gklWall(w),
    k = shiftKey(w, G),
    was = shiftMemo.get(w.id);
  if (was && was.k === k) return was.r;
  if (shiftMemo.size > 200) shiftMemo.clear();
  const r = findShift(w, G);
  shiftMemo.set(w.id, { k, r });
  return r;
}
/** The search of layoutShiftFor. */
function findShift(w, G) {
  const was = +w.gko || 0,
    left = new Set(G.fit.clash.filter(stuck).map(h => h.b.id)).size,
    built = new Map();
  const M = layoutMeasure(G);
  let tried = false;
  for (const g of [FRAME_GAP.keep, FRAME_GAP.min]) {
    const Z = G.fit.zones(g);
    // the studs under the joints repeat with the sheets: quick — only by them, then the whole layout
    const R = [...new Set(G.fit.jointX.map(x => (((x - G.fx0) % SH_W) + SH_W) % SH_W))];
    const free = s =>
      Z.every(([a, b]) =>
        R.every(r => {
          const x = G.fx0 + r + s,
            k = Math.ceil((a - 50 - x + 0.01) / SH_W); // the first stud whose flange ends past a
          const q = x + k * SH_W;
          return q >= b - 0.01 || q <= G.fx0 || q >= G.fx1 - 50;
        })
      );
    for (let n = 1; n <= SH_W / 2; n++)
      for (const s of [n, -n]) {
        if (!free(s)) continue;
        tried = true;
        if (endStrip(G, s) < Math.min(STRIP_MIN, M.strip) - 0.5) continue;
        const N = built.get(s) || gklLayout(w, was + s);
        built.set(s, N);
        if (N.fit.clash.some(h => h.k === 'stud' && !stuck(h)) || (g === FRAME_GAP.keep && N.fit.tight)) continue;
        const m = layoutMeasure(N);
        if (m.loose > M.loose || m.strip < Math.min(STRIP_MIN, M.strip) - 0.5 || m.bay > Math.max(G.step, M.bay) + 1)
          continue;
        return { s, sheets: [M.sheets, m.sheets], cut: [M.cut, m.cut], left };
      }
  }
  return {
    why: tried
      ? `при подходящем сдвиге стык листов сходит со стойки или остаётся полоса уже ${STRIP_MIN} мм`
      : 'при любом сдвиге стойка под стыком попадает на трубу, подрозетник или трассу этой стены'
  };
}
/** The price of a shift in words: the sheets and the pieces that are cut. */
function shiftPrice(r) {
  const d = r.sheets[1] - r.sheets[0],
    c = r.cut[1] - r.cut[0];
  const n = Math.abs(d);
  return (
    (d ? `${d > 0 ? '+' : '−'}${n} ${plural(n, 'лист', 'листа', 'листов')}` : 'листов столько же') +
    (c ? `, подрезка ${r.cut[0]} → ${r.cut[1]}` : '')
  );
}
/**
 * The second way out of a clash with a stud under a joint of the sheets: the button «Сдвинуть раскладку на N мм», or the reason why there is none.
 * @param {object} h a clash of frameClash
 * @returns {{act?:{l:string,t:string,run:()=>void}, why?:string}} {} — the clash is of another kind
 */
export function layoutShiftAct(h) {
  if (h.k !== 'stud' || !/стык/.test(h.why)) return {};
  const id = h.w.id,
    r = layoutShiftFor(h.w);
  if (r.why) return { why: r.why };
  const p = shiftPrice(r);
  return {
    act: {
      l: `Сдвинуть раскладку на ${Math.abs(r.s)} мм (${p})`,
      t:
        `Рядовые стойки и листы обеих сторон сдвигаются вместе ${r.s > 0 ? 'от начала к концу стены' : 'к началу стены'}, трубы, подрозетники и трассы остаются на месте; стойки у проёмов и крайние стоят. ` +
        `Листов: было ${r.sheets[0]}, станет ${r.sheets[1]}; кусков с подрезкой: было ${r.cut[0]}, станет ${r.cut[1]}. ${r.left ? 'То, что стоит на крайней стойке, у проёма или примыкания, раскладка не освободит. ' : ''}Сбросить — в свойствах стены.`,
      run: () => {
        const w = byId(id);
        if (!w) return;
        pushUndo();
        layoutShiftSet(w, 'gko', (+w.gko || 0) + r.s);
        changed();
        log(`Стена №${id}: раскладка стоек и листов сдвинута на ${Math.abs(r.s)} мм (${p})`);
      }
    }
  };
}
