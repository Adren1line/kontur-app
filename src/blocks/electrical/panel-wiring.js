/**
 * blocks/electrical/panel-wiring
 *
 * Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D:
 * - terminals: the clamps of every pole of a module, top and bottom (the hole for the wire on the shoulder), the screws
 *   of the N and PE bus bars; the outgoing lines leave through the bottom of the enclosure, the input comes from the top;
 * - automatic wiring: input → the input device → the next devices of the input chain (a surge arrester in parallel) →
 *   the RCDs and the breakers (a run of breakers is fed once, the comb bus does the rest) → the outgoing lines: L from
 *   the breaker, N from the bus (or from the 2nd pole of a 2-pole device), PE from the PE bus;
 * - wires drawn by hand: from a terminal to a terminal, the colour of the core chosen (L1, L2, L3, N, PE, control);
 * - routing: from the terminal into the gutter / cable duct next to the row, along it, across the side gutter to another
 *   row, into the terminal; parallel wires take lanes.
 * - an upright bus bar (ШНИ, TDM): the wires of its screws are loops in the front view — out of the lug sideways (the lug lies along the row,
 *   `ringLug3D` horiz), past the end of the bar, along the bar to the gutter and into it; the loops are nested by the order of the screws
 *   (`busLoops`), so they cross neither each other nor the bar; `panelWireClash` checks the result in 3D.
 * Colours — one table with the front drawing (`PANEL_CORE`): L1 yellow, L2 black, L3 red, N blue, PE yellow with green bands, control brown;
 * the phase of a wire L — `ph` (`panelWires`); the front drawing (bundles, marker sleeves) — panel-front.js.
 */
import { S } from '../../core/document.js';
import { roundPath } from '../../core/mesh.js';
import { brkA, cableMm, groupOf } from '../routing/index.js';
import { combNBox, combWin, feedInBox } from './comb-n.js';
import { dinRole } from './din-kinds.js';
import { busModules, busPick, busReach, busScrews, dinReach, dinTerminals, modPoles } from './din-modules.js';
import { modW, panelCombRuns, panelDepths, panelLayout, panelModPhases } from './panel.js';
import { BUS_LAYER, BUS_PITCH, busLugKinds, busLugLayer, ferrule3D, lugKindOf, lugOf, ringLug3D } from './wire-lugs.js';

/**
 * The colours of the cores of the panel — one table for the front drawing (panel-front.js) and the 3D (`wires3D`), owner 2026-12-20
 * («цвет так же»): L1 yellow, L2 black, L3 red, N blue, PE yellow with green (the drawing — dashes, the 3D — bands), the control wires
 * brown. `n` — the name in the choice of the core of a wire drawn by hand.
 */
export const PANEL_CORE = {
  L1: { col: '#f2b705', n: 'L1 — фаза (жёлтый)' },
  L2: { col: '#1d1d1f', n: 'L2 — фаза (чёрный)' },
  L3: { col: '#e02020', n: 'L3 — фаза (красный)' },
  N: { col: '#1f6fd1', n: 'N — ноль (синий)' },
  PE: { col: '#f2cf3a', alt: '#2e9e44', n: 'PE — земля (жёлто-зелёный)' },
  X: { col: '#8b5a2b', n: 'управление (коричневый)' }
};
/** The choice of the core of a wire drawn by hand (key → name): the phases L1…L3, N, PE, control. */
export const PWNAME = Object.fromEntries(Object.entries(PANEL_CORE).map(([k, v]) => [k, v.n]));
/**
 * The core of a wire of the panel for the colour table: L with its phase (`w.ph`, 1 when not known) → 'L1'…'L3', N, PE, the rest 'X'.
 * @param {{c: string, ph?: number}} w wire of the panel (`panelWires`)
 * @returns {'L1'|'L2'|'L3'|'N'|'PE'|'X'}
 */
export function panelCoreOf(w) {
  if (w.c === 'L') return /** @type {*} */ ('L' + (w.ph >= 1 && w.ph <= 3 ? w.ph : 1));
  return w.c === 'N' || w.c === 'PE' ? w.c : 'X';
}
const PW_MODW = 17.5;
/**
 * Outer diameter of a single-core wire with insulation by the section, mm. Assumption (the programme has no table of the makers): the
 * typical values of the catalogues of single-core wires PV-1 / PuV; 2.5 mm² is the 3.4 mm that the wires of the panel have always had in 3D.
 * ДОПУЩЕНИЕ, УТОЧНИТЬ: the numbers have no source (a passport of the wire PuGV / PV-3 is needed, see MISSING-pw1.md).
 */
const WIRE_DIA = [
  [1.5, 3.0],
  [2.5, 3.4],
  [4, 4.0],
  [6, 4.6],
  [10, 6.0]
];
/** Outer diameter (mm) of the wire of the section mm2: the nearest larger row of WIRE_DIA (the largest row above the table). */
export function wireDia(mm2) {
  return (WIRE_DIA.find(r => r[0] >= mm2 - 1e-9) || WIRE_DIA[WIRE_DIA.length - 1])[1];
}
/** Clear gap between the neighbour wires of the loops of a bar, mm. */
const LOOP_GAP = 1.6;
/** Where the loops of an upright bar start from the screw along the row: the longest lug of the table KYK (L − B/2 = 28.6) and a straight piece of the wire, mm. */
const LOOP_X0 = 28.6 + 8;
/** Clear space between two bands of loops in one gutter, mm. */
const BAND_GAP = 4;
/** Depth of the wire of an upright bar in front of the plane of its lug (a bar between neighbours, no loops): every wire of the bar runs in its own plane of depth along its whole route (wires of the bar do not cross in the depth), the level is odd for the screws that go up, even for the ones that go down; 5.4 mm a level (the wire of 4.6 and a gap). */
const busLevelDepth = lv => lv * 5.4;
/**
 * All terminals of the panel: key → {x, y (the hole / the screw), g (gutter side: −1 up, +1 down), row, kind}.
 * @param {object} [L] panelLayout()
 * @param {boolean} [real] x of the wire window of the model (the routes in 3D: the clamps L and N of a device 1P+N may be both in one module), else the middle of the pole (the front drawing)
 */
function panelTerms(L = panelLayout(), real = false) {
  const T = new Map();
  L.rowsL.forEach((R, ri) => {
    for (const it of R.items) {
      const m = it.m,
        X = L.x0 + it.x * PW_MODW,
        w = it.w * PW_MODW;
      if (dinRole(m.k, 'bus')) {
        // the screws of the bar: of the library model chosen for the panel (the ports `screw`), else the old pitch
        const rec = busPick(m.k, S.x.panel.mods),
          sc = rec ? busScrews(rec, X - L.W / 2, 0, 0) : [],
          rc = busReach(rec);
        // the side of the row the loops of an upright bar go to: the end of the row is free (no module there), else the beginning, else none
        const side = !R.items.some(j => !dinRole(j.m.k, 'blank') && j.x > it.x)
          ? 1
          : !R.items.some(j => !dinRole(j.m.k, 'blank') && j.x < it.x)
            ? -1
            : 0;
        if (sc.length)
          sc.forEach((q, k) => {
            // the neighbours send their wires to opposite sides (even screws up, odd down); of the screws of one side the one nearest to
            // the end of an upright bar is the first (rank): the wires fan out sideways (lane) and in depth (level) beyond the bar
            const g = (k + 1) % 2 ? -1 : 1;
            const rank = g < 0 ? Math.floor(k / 2) : Math.floor((sc.length - 1 - k) / 2);
            T.set(`${m.id}|${k}|bus`, {
              x: q.x + L.W / 2,
              y: R.y - q.z,
              g,
              row: ri,
              bus: m.k,
              m,
              fy: q.y,
              dx: q.dx,
              sk: k,
              vb: rc
                ? {
                    endY: g < 0 ? R.y - rc.up - 8 : R.y + rc.down + 8,
                    eu: R.y - rc.up - 8,
                    ed: R.y + rc.down + 8,
                    lane: 0,
                    level: 1 + rank * 2 + (g > 0 ? 1 : 0),
                    side,
                    k,
                    n: sc.length,
                    bar: m.id
                  }
                : null
            });
          });
        else {
          let k = 0;
          for (let x = X + 5; x < X + w - 2; x += BUS_PITCH)
            T.set(`${m.id}|${k++}|bus`, { x, y: R.y, g: k % 2 ? -1 : 1, row: ri, bus: m.k, m });
        }
        continue;
      }
      if (dinRole(m.k, 'blank')) continue;
      const poles = modPoles(m.k, it.w),
        pw = w / poles;
      // the wire windows of the loaded model (panel 3D, y from the front plane of the modules, z from the bottom of the panel)
      const win = dinTerminals(m.k, X - L.W / 2, w, L.H - R.y, 0);
      for (let p = 0; p < poles; p++) {
        const wp = win && win[p],
          xOf = q => (real && q ? q.x + L.W / 2 : X + pw * (p + 0.5));
        T.set(`${m.id}|${p}|t`, { x: xOf(wp && wp.t), y: R.y - 37, g: -1, row: ri, m, w3: wp && wp.t });
        T.set(`${m.id}|${p}|b`, { x: xOf(wp && wp.b), y: R.y + 37, g: 1, row: ri, m, w3: wp && wp.b });
      }
    }
  });
  return T;
}
/**
 * Automatic wiring: [{a, b, c, ph?, g?, fi?}] — keys of terminals, or {exit|input: {x}} for the outgoing lines and the input. ph — the phase
 * of a wire L (1…3, TASK-ph1): a three-phase input brings L1, L2, L3 to the poles 1–3 of the main breaker 3P+N, the input chain keeps the
 * poles, every breaker of a group is fed from the pole of its phase (`panelModPhases`); a run under a comb is fed once per phase (a 3P comb —
 * one wire per phase, to the first breaker of the phase), the blue comb N of a run — one N wire to the first pole N. fi — the wire feeds a
 * comb (the end on the comb takes the feed-in terminal when «Ввод на гребёнку: клемма»).
 */
function autoWires(L = panelLayout()) {
  const P_ = S.x.panel,
    mods = P_.mods || [];
  const out = [];
  const T = panelTerms(L);
  const has = k => T.has(k);
  // g — the group of an outgoing line (the marking of the wire on the drawing, panel-front.js)
  const W_ = (a, b, c, g, ex) => {
    if ((typeof a !== 'string' || has(a)) && (typeof b !== 'string' || has(b))) {
      const w = g == null ? { a, b, c, auto: true } : { a, b, c, auto: true, g };
      out.push(ex ? Object.assign(w, ex) : w);
    }
  };
  const busFree = { nbus: [], pebus: [] };
  for (const [k, t] of T) if (t.bus) busFree[t.bus].push(k);
  const bus = kind => busFree[kind].shift() || null;
  const poles = m => modPoles(m.k, modW(m));
  const is3 = m => dinRole(m.k, 'ph3');
  // the input chain
  const heads = [];
  for (const m of mods) {
    if (dinRole(m.k, 'head') || dinRole(m.k, 'sur') || m.head) heads.push(m);
    else if (heads.length) break;
  }
  const main = heads.find(m => !dinRole(m.k, 'sur')) || mods.find(m => dinRole(m.k, 'brk'));
  if (!main) return out;
  const inX = L.x0 + 20;
  if (is3(main) && poles(main) >= 3) {
    for (let p = 0; p < 3; p++) W_({ input: { x: inX + p * 6 } }, `${main.id}|${p}|t`, 'L', null, { ph: p + 1 });
    if (poles(main) > 3) W_({ input: { x: inX + 18 } }, `${main.id}|${poles(main) - 1}|t`, 'N');
  } else {
    W_({ input: { x: inX } }, `${main.id}|0|t`, 'L', null, { ph: 1 });
    if (poles(main) > 1) W_({ input: { x: inX + 6 } }, `${main.id}|${poles(main) - 1}|t`, 'N');
  }
  const pe0 = bus('pebus');
  if (pe0) W_({ input: { x: inX + (is3(main) ? 24 : 12) } }, pe0, 'PE');
  let F = main;
  for (const m of heads) {
    if (m === main) continue;
    const n = Math.min(poles(F), poles(m));
    for (let p = 0; p < n; p++) {
      const isN = p === n - 1 && n > 1;
      W_(
        `${F.id}|${isN ? poles(F) - 1 : p}|b`,
        `${m.id}|${p}|t`,
        isN ? 'N' : 'L',
        null,
        isN ? null : { ph: is3(F) && is3(m) ? p + 1 : 1 }
      );
    }
    if (!dinRole(m.k, 'sur')) F = m;
  }
  const fN = poles(F) > 1 ? `${F.id}|${poles(F) - 1}|b` : null;
  // the pole of the feeder for a phase: a three-phase feeder — poles 1–3, a single-phase one — its first pole
  const fL = ph => `${F.id}|${is3(F) && poles(F) >= 3 ? ph - 1 : 0}|b`;
  const mph = panelModPhases(L);
  const phOf = m => mph.get(m.id) || 1;
  // RCDs from the feeder; their N to the N bus
  const rcds = mods.filter(m => dinRole(m.k, 'rcd') && !heads.includes(m));
  for (const r of rcds) {
    if (is3(r) && is3(F)) for (let p = 0; p < 3; p++) W_(fL(p + 1), `${r.id}|${p}|t`, 'L', null, { ph: p + 1 });
    else W_(fL(phOf(r)), `${r.id}|0|t`, 'L', null, { ph: phOf(r) });
    if (fN) W_(fN, `${r.id}|${poles(r) - 1}|t`, 'N');
    const nb = bus('nbus');
    if (nb) W_(`${r.id}|${poles(r) - 1}|b`, nb, 'N');
  }
  if (!rcds.length && fN) {
    const nb = bus('nbus');
    if (nb) W_(fN, nb, 'N');
  }
  // breakers: a run under one comb with the same source is fed once per phase (the comb feeds the rest), the comb N — once
  const srcOf = m => rcds.find(r => (r.g || []).some(g => (m.g || []).includes(g))) || F;
  const runOf = new Map();
  panelCombRuns(L).forEach((c, i) => c.ids.forEach(id => runOf.set(id, { i, c })));
  const fed = new Set();
  for (const m of mods) {
    if (!dinRole(m.k, 'brk') || m === main || heads.includes(m)) continue;
    const S_ = srcOf(m);
    const ph = phOf(m);
    const run = runOf.get(m.id);
    // the source pole of the phase: the feeder by the phase, an RCD — its first pole (its phase)
    const sL = S_ === F ? fL(ph) : `${S_.id}|0|b`;
    const kL = run ? `${run.i}|${S_.id}|L${run.c.ph === 3 ? ph : ''}` : null;
    if (!kL || !fed.has(kL)) W_(sL, `${m.id}|0|t`, 'L', null, run ? { ph, fi: true } : { ph });
    if (kL) fed.add(kL);
    if (poles(m) > 1 && (dinRole(m.k, 'nl') || poles(m) > 3)) {
      const sN = `${S_.id}|${poles(S_) - 1}|b`;
      const kN = run && run.c.nx.length ? `${run.i}|${S_.id}|N` : null;
      if (!kN || !fed.has(kN)) W_(sN, `${m.id}|${poles(m) - 1}|t`, 'N', null, kN ? { fi: true } : null);
      if (kN) fed.add(kN);
    }
    // the outgoing line of the group
    if ((m.g || []).length) {
      const at = L.rowsL.flatMap(R => R.items).find(it => it.m === m);
      const ex = L.x0 + (at ? at.x * PW_MODW + 8 : 0);
      const gn = m.g[0];
      W_(`${m.id}|0|b`, { exit: { x: ex } }, 'L', gn, { ph });
      if (poles(m) > 1) W_(`${m.id}|${poles(m) - 1}|b`, { exit: { x: ex + 4 } }, 'N', gn);
      else {
        const nb = bus('nbus');
        if (nb) W_(nb, { exit: { x: ex + 4 } }, 'N', gn);
      }
      const pb = bus('pebus');
      if (pb) W_(pb, { exit: { x: ex + 8 } }, 'PE', gn);
    }
  }
  return out;
}
/**
 * The phase of a wire L that does not carry one (a wire drawn by hand, old 'L'): a pole 1–3 of a three-phase device at one of its ends,
 * else the phase of the device of the group at an end (`panelModPhases`), else 1.
 * @param {{a: *, b: *}} w wire
 * @param {Map} T terminals (`panelTerms`)
 * @param {Map<string, number>} mph phases of the devices
 * @returns {1|2|3}
 */
function wirePhase(w, T, mph) {
  let alt = 0;
  for (const e of [w.a, w.b]) {
    if (typeof e !== 'string') continue;
    const t = T.get(e);
    if (!t || t.bus || !t.m) continue;
    const p = +e.split('|')[1];
    if (dinRole(t.m.k, 'ph3') && p < 3) return /** @type {1|2|3} */ (p + 1);
    if (!alt && mph.has(t.m.id)) alt = mph.get(t.m.id);
  }
  return /** @type {1|2|3} */ (alt || 1);
}
/**
 * All wires: the automatic ones (unless switched off) and the ones drawn by hand. A wire drawn by hand with the core 'L1'…'L3' is the wire
 * L of that phase; every wire L gets its phase `ph` (`wirePhase` when it has none) — the colour of the drawing and the 3D (`PANEL_CORE`).
 */
export function panelWires(L = panelLayout()) {
  const P_ = S.x.panel;
  const man = (P_.wires || []).map((w, i) => {
    const m = /^L([123])$/.exec(w.c || '');
    return m ? { ...w, c: 'L', ph: +m[1], man: i } : { ...w, man: i };
  });
  const all = (P_.autoW === false ? [] : nestBusScrews(L, autoWires(L))).concat(man);
  if (all.some(w => w.c === 'L' && !w.ph)) {
    const T = panelTerms(L),
      mph = panelModPhases(L);
    for (const w of all) if (w.c === 'L' && !w.ph) w.ph = wirePhase(w, T, mph);
  }
  return all;
}
/**
 * The feed-in terminals of the combs (TASK-ph1, «Ввод на гребёнку: клемма» — `S.x.panel.feedIn === 'clamp'`): the end on a comb of every
 * wire that feeds it (`fi` of `autoWires`) — L on the phase comb (3P: a terminal per phase), N on the comb N. Empty with the choice «провод».
 * @param {object} [L] panelLayout()
 * @returns {{key: string, x: number, y: number, row: number, c: string, ph: number, comb: 1|3, onN: boolean, run: object}[]} x, y — the clamp
 *   (2D, mm of the panel)
 */
export function feedInPoints(L = panelLayout()) {
  if (S.x.panel.feedIn !== 'clamp') return [];
  const T = panelTerms(L),
    runs = panelCombRuns(L),
    out = [];
  for (const w of panelWires(L)) {
    if (!w.fi || w.man != null || typeof w.b !== 'string') continue;
    const t = T.get(w.b);
    if (!t || !t.m) continue;
    const run = runs.find(c => c.ids.includes(t.m.id));
    if (!run) continue;
    out.push({ key: w.b, x: t.x, y: t.y, row: t.row, c: w.c, ph: w.ph || 0, comb: run.ph, onN: w.c === 'N', run });
  }
  return out;
}
/**
 * Where the far end of a wire is: { gi (the gutter of its side), x (mm, 2D), toward (true: the wire goes from the gutter on to a clamp, towards
 * the row; false: out of the box through the gutter's side — the input / the exit) }; null for an end that is not known.
 */
function farEnd(T, G, e) {
  if (typeof e === 'string') {
    const t = T.get(e);
    return t ? { gi: t.g < 0 ? t.row : t.row + 1, x: t.x, toward: true } : null;
  }
  if (e.exit) return { gi: G.ys.length - 1, x: e.exit.x, toward: false };
  if (e.input) return { gi: 0, x: e.input.x, toward: false };
  return null;
}
/** The side of a bar's loops the wire to the far end leaves to: −1 up (the gutter above the row), +1 down. */
const loopDir = (t, far) => (far.gi <= t.row ? -1 : 1);
/** How many gutters the loop passes beyond the one next to the row on its side (0 — the gutter next to the row). */
const loopDepth = (t, far) => (far.gi <= t.row ? t.row - far.gi : far.gi - t.row - 1);
/**
 * The automatic wires take the screws of an upright bar in the order that keeps the loops from crossing (the loops of a bar nest by the
 * order of the screws): the wires that go up take the top screws, the ones that go down — the bottom ones; the loop to the nearer gutter is
 * inside the one to the farther gutter; in a gutter the wires whose far end is a clamp: the farthest to the left on the outermost loop, the
 * wires out of the box (exit, input): the farthest to the left on the innermost loop; the out-of-the-box wires go inside the clamp ones.
 */
function nestBusScrews(L, W) {
  const T = panelTerms(L),
    G = gutters(L);
  const bars = new Map();
  for (const w of W)
    for (const [en, on] of [
      ['a', 'b'],
      ['b', 'a']
    ]) {
      const t = typeof w[en] === 'string' ? T.get(w[en]) : null;
      if (!t || !t.vb) continue;
      const far = farEnd(T, G, w[on]);
      if (!far) continue;
      if (!bars.has(t.vb.bar)) bars.set(t.vb.bar, { n: t.vb.n, up: [], down: [] });
      bars.get(t.vb.bar)[loopDir(t, far) < 0 ? 'up' : 'down'].push({ w, en, far, depth: loopDepth(t, far) });
    }
  for (const [id, B] of bars) {
    if (B.up.length + B.down.length > B.n) continue;
    const order = list =>
      list.sort((p, q) =>
        p.depth !== q.depth
          ? p.depth - q.depth
          : p.far.toward === q.far.toward
            ? p.far.toward
              ? q.far.x - p.far.x
              : p.far.x - q.far.x
            : p.far.toward
              ? 1
              : -1
      );
    order(B.up).forEach((e, i) => (e.w[e.en] = `${id}|${i}|bus`));
    order(B.down).forEach((e, i) => (e.w[e.en] = `${id}|${B.n - 1 - i}|bus`));
  }
  return W;
}
/**
 * A bar without a free side (no loops): its screws send the wire to the side of the far end (up / down), not by the parity of the screw; the
 * wires that go up sit on the top screws, the ones that go down on the bottom ones (`nestBusScrews`), so the two groups do not meet along the bar
 * and share the planes of the levels: the level is the order of the screw in its group from the end of the bar. Changes the terminals of `T`.
 */
function legacyBars(T, G, W, loops) {
  const bars = new Map();
  for (const w of W)
    for (const [en, on] of [
      ['a', 'b'],
      ['b', 'a']
    ]) {
      const t = typeof w[en] === 'string' ? T.get(w[en]) : null;
      if (!t || !t.vb || loops.has(w[en])) continue;
      const far = farEnd(T, G, w[on]);
      if (!far) continue;
      const B = bars.get(t.vb.bar) || bars.set(t.vb.bar, { up: new Set(), down: new Set() }).get(t.vb.bar);
      B[loopDir(t, far) < 0 ? 'up' : 'down'].add(w[en]);
    }
  for (const B of bars.values()) {
    [...B.up]
      .sort((p, q) => T.get(p).sk - T.get(q).sk)
      .forEach(
        (k, i) =>
          Object.assign(T.get(k), { g: -1 }) && Object.assign(T.get(k).vb, { level: 1 + i, endY: T.get(k).vb.eu })
      );
    [...B.down]
      .sort((p, q) => T.get(q).sk - T.get(p).sk)
      .forEach(
        (k, i) =>
          Object.assign(T.get(k), { g: 1 }) && Object.assign(T.get(k).vb, { level: 1 + i, endY: T.get(k).vb.ed })
      );
  }
}
/**
 * The loops of the wires of the upright bars (the ones that have free room at an end of the row): key of the screw → { dir (−1 up, +1 down),
 * side (+1 right, −1 left), gi (the gutter the wire runs in: the one of its far end), rank (0 — the innermost loop), o (mm, the offset of
 * the loop from the innermost one: the loops of one bar are nested, the pitch is the diameter of the wire with the insulation and LOOP_GAP),
 * xl (2D x of the vertical piece beside the bar; it goes as far as the gutter gi, past the rows between), yh (2D y of the run in the
 * gutter) }. The wires that go up use the top screws (the innermost is the top one), the wires that go down — the bottom ones (the
 * innermost is the bottom one); if the screws of the groups are mixed, or the loops do not fit into the box, the bar has no loops
 * (the old route along the bar).
 */
function busLoops(L, T, W, G) {
  const bars = new Map();
  for (const w of W) {
    const mm = wireSection(w, T);
    for (const [e, o] of [
      [w.a, w.b],
      [w.b, w.a]
    ]) {
      const t = typeof e === 'string' ? T.get(e) : null;
      if (!t || !t.vb || !t.vb.side) continue;
      const far = farEnd(T, G, o);
      if (!far) continue;
      const B = bars.get(t.vb.bar) || bars.set(t.vb.bar, { t, up: new Map(), down: new Map() }).get(t.vb.bar);
      const g = B[loopDir(t, far) < 0 ? 'up' : 'down'];
      const old = g.get(e);
      g.set(e, { t, mm: Math.max(mm, old ? old.mm : 0), gi: old ? old.gi : far.gi });
    }
  }
  // the edge of the modules of the rows a loop passes beside
  const edge = (side, r0, r1) => {
    let v = side > 0 ? 0 : L.W;
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
      const R = L.rowsL[r];
      if (!R) continue;
      for (const it of R.items) {
        // a bar that has loops of its own on this side: its lugs and its loops (the most it can take: every screw with a wire of the biggest size)
        const bar = dinRole(it.m.k, 'bus') && T.get(`${it.m.id}|0|bus`);
        const own = bar && bar.vb && bar.vb.side === side ? LOOP_X0 + 4 + (bar.vb.n - 1) * (wireDia(10) + LOOP_GAP) : 0;
        v = side > 0 ? Math.max(v, L.x0 + (it.x + it.w) * PW_MODW + own) : Math.min(v, L.x0 + it.x * PW_MODW - own);
      }
    }
    return v;
  };
  const plan = new Map(),
    bands = [];
  for (const B of bars.values()) {
    const ks = g => [...g.values()].map(q => q.t.vb.k);
    if (B.up.size && B.down.size && Math.max(...ks(B.up)) >= Math.min(...ks(B.down))) continue;
    const side = B.t.vb.side,
      row = B.t.row;
    const mk = (g, dir) => {
      const list = [...g].sort((p, q) => (dir < 0 ? p[1].t.vb.k - q[1].t.vb.k : q[1].t.vb.k - p[1].t.vb.k));
      let o = 0;
      const ent = list.map(([key, q], rank) => {
        const d = wireDia(q.mm);
        if (rank) o += (wireDia(list[rank - 1][1].mm) + d) / 2 + LOOP_GAP;
        return { key, t: q.t, rank, o, d, gi: q.gi };
      });
      return { dir, ent, oMax: o };
    };
    const gs = [B.up.size && mk(B.up, -1), B.down.size && mk(B.down, 1)].filter(Boolean);
    // the first loop clears the lugs and the modules of the rows it passes; the farthest end of the loops is the farthest gutter
    let base = LOOP_X0;
    for (const g of gs) {
      const far = g.ent.reduce(
        (a, e) => (g.dir < 0 ? Math.min(a, e.gi) : Math.max(a, e.gi)),
        g.dir < 0 ? row : row + 1
      );
      if (far !== (g.dir < 0 ? row : row + 1)) {
        const ed = g.dir < 0 ? edge(side, far, row - 1) : edge(side, row + 1, far - 1);
        base = Math.max(base, side > 0 ? ed + 6 - B.t.x : B.t.x - ed + 6);
      }
    }
    const reach = Math.max(...gs.map(q => q.oMax)) + base + 4;
    if (B.t.x + side * reach < 8 || B.t.x + side * reach > L.W - 8) continue;
    for (const g of gs) {
      for (const e of g.ent) {
        plan.set(e.key, {
          dir: g.dir,
          side,
          gi: e.gi,
          rank: e.rank,
          fy: e.t.fy === undefined ? 22 : e.t.fy,
          o: e.o,
          d: e.d,
          xl: B.t.x + side * (base + e.o),
          yh: 0
        });
      }
      // the wires of the group that run in one gutter make a band of it
      const byGi = new Map();
      for (const e of g.ent) (byGi.get(e.gi) || byGi.set(e.gi, []).get(e.gi)).push(e);
      for (const [gi, es] of byGi)
        bands.push({ gi, dir: g.dir, x: B.t.x, es, o0: es[0].o, span: es[es.length - 1].o - es[0].o });
    }
  }
  // the bands in a gutter: the loops that go down from the rows above first, then the ones that go up from the rows below
  const byGutter = new Map();
  for (const b of bands) (byGutter.get(b.gi) || byGutter.set(b.gi, []).get(b.gi)).push(b);
  for (const [gi, list] of byGutter) {
    list.sort((p, q) => q.dir - p.dir || p.x - q.x);
    const tot = list.reduce((a, b) => a + b.span, 0) + (list.length - 1) * BAND_GAP;
    let s = G.ys[gi] - tot / 2;
    for (const b of list) {
      for (const e of b.es) plan.get(e.key).yh = b.dir > 0 ? s + (e.o - b.o0) : s + b.span - (e.o - b.o0);
      s += b.span + BAND_GAP;
    }
  }
  return plan;
}
/**
 * The wires that cross from one gutter to another through the side channel (the chain of the devices, the lines of the bars to the input),
 * nested like the loops of a bar: the nearer to the row the clamp is on the left, the inner the loop, so that in the front view they do not
 * cross; the lanes across the channel are `chanLanes` wide, the next lanes lie in the next layer of depth. Map: wire → { r (rank), nl (lanes across) }.
 */
function chanPlan(L, W, T, G, loops) {
  const nl = Math.max(1, Math.min(3, Math.floor((L.x0 - 4 - 6) / CHAN_PITCH) + 1));
  const gi = e => {
    if (typeof e === 'string') {
      const t = T.get(e);
      return t ? (loops.has(e) ? -1 : t.g < 0 ? t.row : t.row + 1) : -1;
    }
    return e.exit ? G.ys.length - 1 : e.input ? 0 : -1;
  };
  const xOf = e => (typeof e === 'string' ? (T.get(e) || { x: 0 }).x : (e.exit || e.input).x);
  const list = [];
  for (const w of W) {
    const a = gi(w.a),
      b = gi(w.b);
    if (a < 0 || b < 0 || a === b) continue;
    list.push({ w, lo: a > b ? w.a : w.b, hi: a > b ? w.b : w.a });
  }
  list.sort((p, q) => xOf(p.lo) - xOf(q.lo) || xOf(p.hi) - xOf(q.hi));
  const m = new Map();
  list.forEach((e, r) => m.set(e.w, { r, nl, lo: e.lo }));
  return m;
}
/** Pitch of the lanes of the side channel, mm: the wire of 2.5 mm² and a gap. */
const CHAN_PITCH = 5;
/** Pitch of the lanes of the gutters (in the front view), mm: the wire of 4 mm² and a gap (assumption, see MISSING-pw1.md). */
const LANE_PITCH = 2.6;
/** What the routes of the wires of a panel share: the terminals, the gutters, the loops of the upright bars and the plan of the side channel. */
export function routeCtx(L = panelLayout(), W = panelWires(L), real = false) {
  const T = panelTerms(L, real),
    G = gutters(L),
    loops = busLoops(L, T, W, G);
  legacyBars(T, G, W, loops);
  return { T, G, loops, chan: chanPlan(L, W, T, G, loops) };
}
/** The gutters of the panel: above / between / below the rows (2D y) and the side gutter (2D x). */
function gutters(L) {
  const R = L.rowsL;
  const ys = [R[0].y - 64];
  // between the rows — in the middle of what the devices leave free (a device taller than the ordinary ones moves the duct away)
  const far = (Rw, s) =>
    Math.max(40.5, ...Rw.items.filter(it => !dinRole(it.m.k, 'bus')).map(it => dinReach(it.m.k, it.w)[s]));
  for (let i = 0; i + 1 < R.length; i++) ys.push((R[i].y + far(R[i], 'down') + R[i + 1].y - far(R[i + 1], 'up')) / 2);
  ys.push(R[R.length - 1].y + 64);
  // the part of every gutter that no upright bar enters (the bar of a row may stand into the duct next to it): the lanes of the wires lie in it
  const bars = L.rowsL.map(Rw => {
    let up = 0,
      down = 0;
    for (const it of Rw.items)
      if (dinRole(it.m.k, 'bus')) {
        const rc = busReach(busPick(it.m.k, S.x.panel.mods));
        if (rc) {
          up = Math.max(up, rc.up);
          down = Math.max(down, rc.down);
        }
      }
    return { up, down };
  });
  const band = ys.map((y, gi) => {
    let lo = y - CHANNEL_HALF,
      hi = y + CHANNEL_HALF;
    if (gi > 0) lo = Math.max(lo, R[gi - 1].y + bars[gi - 1].down + BAR_CLEAR);
    if (gi < R.length) hi = Math.min(hi, R[gi].y - bars[gi].up - BAR_CLEAR);
    if (hi - lo < 2) lo = hi = (lo + hi) / 2;
    return [lo, hi];
  });
  return {
    ys,
    band,
    xs: Math.max(L.x0 - 26, 18),
    at: (gi, f) => (band[gi][0] + band[gi][1]) / 2 + (f * (band[gi][1] - band[gi][0])) / 2
  };
}
/** Clear space between the end of an upright bar and the nearest lane of the wires in the duct, mm (the wire and a gap). */
const BAR_CLEAR = 3.5;
/**
 * The route of a wire in 2D: [[x, y, extra?], …] (first and last — at the terminals / outside the box). A point with the third element
 * carries the terminal of an upright bar (`vb`: the old route along the bar) or is a point of the loop of a screw (`loop`: the depth of the
 * wire in 3D is the one of the lug). ctx — `routeCtx` (made when not given).
 */
function wireRoute2D(L, w, lane = 0, ctx = routeCtx(L)) {
  const { T, G, loops } = ctx;
  const end = e => {
    if (typeof e === 'string') {
      const t = T.get(e);
      if (!t) return null;
      // the gutter next to the terminal: above the row for a top clamp, below for a bottom one
      const lp = loops.get(e) || null;
      const gi = lp ? lp.gi : t.g < 0 ? t.row : t.row + 1;
      return { p: [t.x, t.y], gi, vb: lp ? null : t.vb || null, t, lp };
    }
    if (e.exit) return { p: [e.exit.x, L.H + 12], gi: G.ys.length - 1, out: true };
    if (e.input) return { p: [e.input.x, -12], gi: 0, out: true };
    return null;
  };
  const A = end(w.a),
    B = end(w.b);
  if (!A || !B) return null;
  const off = ((lane % 9) - 4) * LANE_PITCH,
    f0 = ((lane % 9) - 4) / 4.5;
  // the run in the gutter: the loop has its own height; the end that meets a loop in the same gutter goes level with it
  const gy = (E, O) => (E.lp ? E.lp.yh : O.lp && O.gi === E.gi ? O.lp.yh : G.at(E.gi, f0));
  let ya = gy(A, B),
    yb = gy(B, A),
    xs = Math.max(8, Math.min(L.x0 - 4, G.xs + off));
  // through the side channel: nested by the order of the clamps (rank), the lanes across the channel, the same lanes along the gutters
  const ch = ctx.chan.get(w);
  if (ch && !A.lp && !B.lp) {
    const k = (ch.r % ch.nl) * CHAN_PITCH;
    const aLow = A.gi > B.gi;
    ya = G.at(A.gi, (aLow ? k : -k) / 10.5);
    yb = G.at(B.gi, (aLow ? -k : k) / 10.5);
    xs = Math.max(6, L.x0 - 4 - k);
  }
  // an upright bar: the wire leaves along the bar, steps sideways into its lane at the end of the bar (the point carries the terminal: 3D depth)
  const lx = E => E.p[0] + (E.vb ? E.vb.lane : 0);
  const endAt = (E, yg) =>
    E.vb && (E.p[1] - yg) * (E.p[1] - E.vb.endY) > 0 && Math.abs(E.vb.endY - E.p[1]) < Math.abs(yg - E.p[1]) - 0.1
      ? [[lx(E), E.vb.endY, E.t]]
      : [];
  // the loop: out of the screw sideways, along the bar to the run in the gutter
  const loop = (E, y) => [
    [E.lp.xl, E.p[1], E.lp],
    [E.lp.xl, y, E.lp]
  ];
  const xa = E => (E.lp ? E.lp.xl : lx(E));
  const pa = [A.p, ...(A.lp ? loop(A, ya) : [...endAt(A, ya), [lx(A), ya]])];
  const pb = [...(B.lp ? loop(B, yb).reverse() : [[lx(B), yb], ...endAt(B, yb).reverse()]), B.p];
  const pts = pa;
  if (A.gi !== B.gi) pts.push([xs, ya], [xs, yb]);
  else if (Math.abs(ya - yb) > 0.05) pts.push([xa(B), ya]);
  pts.push(...pb);
  return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.1);
}
/**
 * Hit circles over the terminals for drawing wires by hand.
 * @param {object} L layout of the panel
 * @param {string|null} pick the terminal picked first
 * @param {function(number, number, number): number[]} [map] panel mm → the drawing (`pfPlan().map`; the drawing may widen the gaps)
 * @returns {string}
 */
export function termsSvg(L, pick, map = (x, y) => [x, y]) {
  let s = '';
  for (const [k, t] of panelTerms(L)) {
    const [cx, cy] = map(t.x, t.y, t.row);
    s += `<circle class="pnterm${pick === k ? ' on' : ''}" data-term="${k}" cx="${Number(cx)}" cy="${Number(cy)}" r="4.2"/>`;
  }
  return s;
}
/** Smallest section (mm²) of the table of the permissible current of the programme (checks of the panel) for the current A; the largest of the table above it. */
const PW_IDOP = [
  [1.5, 17],
  [2.5, 25],
  [4, 35],
  [6, 42],
  [10, 60]
];
/** Section of the wire at a module, mm²: the cable of its groups, else by the rating (PW_IDOP); 0 — unknown (a bus bar, a terminal block). */
function modSection(m) {
  const g = (m.g || []).map(n => cableMm(groupOf(n).cable) || 0).filter(Boolean);
  if (g.length) return Math.max(...g);
  const A = brkA(String(m.r || ''));
  if (!A) return 0;
  return (PW_IDOP.find(r => r[1] >= A) || PW_IDOP[PW_IDOP.length - 1])[0];
}
/** Section of a wire, mm²: the larger of the two ends; 2.5 (assumption) when neither end tells. */
export function wireSection(w, T) {
  const ends = [w.a, w.b].map(e => (typeof e === 'string' && T.get(e) && !T.get(e).bus ? modSection(T.get(e).m) : 0));
  return Math.max(...ends) || 2.5;
}
/** The depth of the wire in a window of a module without a model, mm (assumption: the sleeve of a ferrule goes in fully). */
const GEN_DEPTH = 8;
/**
 * The ends of the wires at the terminals in 3D (coordinates of panelMeshes less z0 and yM: z from the bottom of the panel, y from
 * the front plane of the modules): key → { x, y, z (the face of the clamp / the screw), out (±1: where the wire goes out), w3 (true:
 * the window of the model) }. The wire enters the window along its axis; before the model is loaded — the old points of the drawing.
 */
function termEnds3D(L = panelLayout()) {
  const out = new Map();
  for (const [k, t] of panelTerms(L)) {
    if (t.bus) out.set(k, { x: t.x - L.W / 2, y: 27 - 8, z: L.H - t.y, out: 1, bus: true, fy: t.fy, k });
    else if (t.w3)
      out.set(k, {
        x: t.w3.x,
        y: t.w3.y,
        z: t.w3.z,
        out: -t.w3.dz,
        w3: true,
        depth: t.w3.depth,
        sx: t.w3.sx,
        sy: t.w3.sy,
        k
      });
    else out.set(k, { x: t.x - L.W / 2, y: 19, z: L.H - t.y, out: -t.g, depth: GEN_DEPTH, k });
  }
  return out;
}
/**
 * The screw lugs of the bus bars: key of the screw → { kind: 'ring'|'fork', k (the number of the screw along the bar), row }. The
 * section of the lug is the largest of the wires on the screw; the kind is chosen along the bar (busLugKinds: a ring that overlaps
 * its neighbour by FORK_OVERLAP of the width or more becomes a fork).
 */
function busLugPlan(L, T, W) {
  const sec = new Map();
  for (const w of W) {
    const mm = wireSection(w, T);
    for (const e of [w.a, w.b])
      if (typeof e === 'string' && T.get(e) && T.get(e).bus) sec.set(e, Math.max(sec.get(e) || 0, mm));
  }
  const bars = new Map();
  for (const [key, mm] of sec) {
    const [id, k] = key.split('|');
    if (!bars.has(id)) bars.set(id, []);
    bars.get(id)[+k] = { key, row: lugOf('ring', mm).row, dx: T.get(key).dx };
  }
  const plan = new Map();
  for (const list of bars.values()) {
    const kinds = busLugKinds(
      Array.from(list, q => (q && q.row) || null),
      Array.from(list, q => (q && q.dx) || undefined)
    );
    list.forEach((q, k) => q && plan.set(q.key, { kind: kinds[k] || 'ring', k, row: q.row }));
  }
  return plan;
}
/** Lugs of the wire ends of the panel: [{ kind, mm2, row, key }] — a ferrule on a wire into a clamp, a ring lug on a bus screw. */
export function panelLugs(L = panelLayout()) {
  const T = panelTerms(L),
    W = panelWires(L),
    res = [],
    plan = busLugPlan(L, T, W);
  W.forEach(w => {
    const mm = wireSection(w, T);
    for (const e of [w.a, w.b])
      if (typeof e === 'string' && T.get(e)) {
        const pk = plan.get(e);
        res.push({ ...lugOf(pk ? pk.kind : lugKindOf(T.get(e)), mm), key: e });
      }
  });
  return res;
}
/** Half of the height of a cable channel (a duct between the rows, a gutter above the first / below the last row), mm. */
const CHANNEL_HALF = 14.5;
/**
 * The cable channels of a panel (one layout for the drawing of the ducts in `panelMeshes` and for the wires): `ys` — the axes of the gutters
 * across the front (the ducts between the rows are the inner ones, the first and the last are the gutters for the input and for the outgoing lines),
 * `x0…x1` — their run, `side` — the side channel along the left wall, `depth` — the depth of the duct from the mounting plate, `half`.
 * @param {object} L panelLayout
 * @returns {{ys:number[], ducts:number[], x0:number, x1:number, side:number[], depth:number, half:number}}
 */
export function panelChannels(L) {
  const ys = gutters(L).ys;
  return {
    ys,
    ducts: ys.slice(1, -1),
    x0: L.x0 - 12,
    x1: L.x0 + L.per * PW_MODW + 12,
    side: [2, L.x0 - 2],
    depth: 41,
    half: CHANNEL_HALF
  };
}
/**
 * The wires of the panel in 3D (coordinates of panelMeshes less nothing: z0 — the bottom of the panel, yM — the front plane of the modules,
 * yB — the plane of the mounting side of the box): [{ w, i, mm, R (the rounded path, the axis of the wire), r (the radius of the wire),
 * ta, tb (the terminals) }] and the lugs [{ f, tip | c0, up, row, fork, horiz }]. One route for the picture (`wires3D`) and the check
 * (`panelWireClash`); the ends of the wires are at the windows of the models by the ports of the records, loaded or not.
 */
function wirePaths3D(L, z0, yM) {
  const W = L.W,
    H = L.H;
  const W_ = panelWires(L),
    ctx = routeCtx(L, W_, true),
    { T } = ctx,
    E = termEnds3D(L);
  const plan = busLugPlan(L, T, W_);
  const end = e => (typeof e === 'string' ? T.get(e) : null);
  // the number of the wire on its screw (the neighbour screws take the next layer of the lug)
  const seen = new Map(),
    nOn = W_.map(w =>
      [w.a, w.b].map(e => {
        const n = seen.get(e) || 0;
        if (typeof e === 'string') seen.set(e, n + 1);
        return n;
      })
    );
  const boxes = panelBoxes(L, yM, z0);
  // the cable channels: the wires of a bundle lie in them (touching there is not a collision); the depth of the lane inside the channel
  const CH = panelChannels(L),
    yp = panelDepths(L).yp;
  const chD = lane => yp - CH.depth + 3 + (lane % 9) * ((CH.depth - 6) / 9);
  const inChannel = q => {
    const x = q[0] + W / 2,
      z = q[2] - z0,
      y2 = H - z;
    if (z < 0 || z > H) return true;
    if (q[1] > yp + 2) return false;
    if (x >= CH.side[0] && x <= CH.side[1]) return q[1] >= yp - CH.depth - 2;
    return x >= CH.side[0] && x <= CH.x1 + 2 && CH.ys.some(y => Math.abs(y2 - y) <= CH.half + 1.5);
  };
  // one wire at the depth `dp` (mm from the front plane of the modules) in the gutters; null for a route that does not exist
  const build = (w, i) => {
    const lane = i;
    const P = wireRoute2D(L, w, lane, ctx);
    if (!P) return null;
    const ta = end(w.a),
      tb = end(w.b);
    const mm = wireSection(w, T);
    const lw = ctx.loops.get(w.a) || ctx.loops.get(w.b);
    // a wire to a bar that has no free side (no loops): the whole wire in the plane of its level
    const tv = [
      [w.a, ta],
      [w.b, tb]
    ].find(([k, t]) => t && t.vb && !ctx.loops.has(k));
    const lg =
      !lw && tv
        ? yM + (tv[1].fy === undefined ? 22 : tv[1].fy) - 0.4 - busLugLayer(tv[1].sk) - busLevelDepth(tv[1].vb.level)
        : null;
    const lugs = [];
    const pts = P.map((p, k) => {
      const first = k === 0,
        last = k === P.length - 1;
      const t = first ? ta : last ? tb : null;
      // the run of the wire (the gutter, the cable duct, the side channel) lies in the cable channel, at the depth of its lane; only the loop of a bar
      // (beside the bar) and the end of a wire to a bar without a free side lie in the plane of the lugs / of the level
      let d = chD(lane);
      if (p[2] && p[2].xl !== undefined) d = yM + p[2].fy - 0.4;
      else if (p[2] && p[2].vb)
        d = lg !== null ? lg : yM + p[2].fy - 0.4 - busLugLayer(p[2].sk) - busLevelDepth(p[2].vb.level);
      else if (t) d = t.bus ? yM + (t.fy === undefined ? 22 : t.fy) + 5 : yM + 19;
      return [p[0] - W / 2, d, z0 + H - p[1]];
    });
    // the end at a terminal: the lug stands on the axis of the clamp / on the screw, the wire goes out of its collar and bends
    const fix = (k, t, key, k2, n) => {
      if (!t) return;
      const e = E.get(key);
      const pk = plan.get(key);
      const lug = lugOf(pk ? pk.kind : lugKindOf(t), mm);
      let q;
      if (t.bus) {
        // the ring lies on the bar (the plane of the front face of the bar yM + 22), the neighbour screws take the next layer
        const lay = busLugLayer(+key.split('|')[1] || 0) + n * BUS_LAYER;
        const c0 = [e.x, yM + (e.fy === undefined ? 22 : e.fy) - 0.4 - lay, z0 + e.z];
        const lp = ctx.loops.get(key);
        if (lp) {
          // a loop: the lug lies along the row, the wire goes out of its collar sideways (the next point of the route is the corner of the loop)
          if (lug.row) lugs.push({ f: false, c0, up: lp.side, row: lug.row, fork: lug.kind === 'fork', horiz: true });
          q = [c0[0] + lp.side * (lug.row ? lug.row.reach : 12), c0[1], c0[2]];
          pts[k] = q;
          return;
        }
        const up = -t.g > 0 ? 1 : -1;
        if (lug.row) lugs.push({ f: false, c0, up, row: lug.row, fork: lug.kind === 'fork' });
        q = [c0[0], c0[1], c0[2] + up * (lug.row ? lug.row.reach : 12)];
        pts[k] = q;
        // 10 mm along the lug's tail the wire goes to the plane of its level (not past the lugs of the neighbours in the plane of the lugs)
        // the step of the depth is at the end of the lug (the neighbour screws are 13 mm away)
        // (shorter when the lane of the gutter is nearer: the wire does not go beyond it and back)
        const room = (pts[k ? k - 1 : 1][2] - q[2]) * up;
        const tail = [q[0], lg !== null ? lg : q[1], q[2] + up * (room > 0 ? Math.min(10, room) : 10)];
        pts.splice(k2, 0, ...(lg !== null ? (k2 === 1 ? [[q[0], lg, q[2]], tail] : [tail, [q[0], lg, q[2]]]) : [tail]));
        return;
      }
      const up = e.out;
      const row = lug.row;
      const tip = [e.x, yM + e.y, z0 + e.z - up * row.l2];
      lugs.push({ f: true, tip, up, row });
      const q2 = [tip[0], tip[1], tip[2] + up * row.l1];
      pts[k] = q2;
      pts.splice(k2, 0, [q2[0], q2[1], q2[2] + up * 10]);
    };
    fix(0, ta, w.a, 1, nOn[i][0]);
    fix(pts.length - 1, tb, w.b, pts.length - 1, nOn[i][1]);
    // a change of the depth lies where the wire gets into its channel: a run along the row (a rise out of a clamp, along a bar) keeps its depth
    // up to the lane, a run along the gutter changes it at once
    for (let k = pts.length - 1; k >= 1; k--) {
      const a = pts[k - 1],
        b = pts[k];
      if (Math.abs(a[1] - b[1]) < 1) continue;
      const dx = Math.abs(b[0] - a[0]),
        dz = Math.abs(b[2] - a[2]);
      if (dx < 0.5 && dz < 0.5) continue;
      pts.splice(k, 0, dz >= dx ? [b[0], a[1], b[2]] : [a[0], b[1], a[2]]);
    }
    const r = wireDia(mm) / 2;
    return {
      w,
      i,
      mm,
      pts,
      R: roundPath(pts, 7).pts,
      r,
      ta,
      tb,
      lugs,
      loop: !!lw || lg !== null,
      fixed: !!lw,
      plane: lw ? lw.fy - 0.4 : lg !== null ? lg - yM : null,
      lane
    };
  };
  // one pass, no search: every wire has its lane and the depth of the lane in the channel, so the result does not depend on the order
  const placed = W_.map((w, i) => build(w, i)).filter(Boolean);
  return { paths: placed, lugs: placed.flatMap(p => p.lugs), boxes, inChannel };
}
/** Length of a yellow and of a green band of the wire PE in 3D, mm. */
const PE_BAND = 24;
/** Pieces of a bend of a wire and its sides: a wire is 3–6 mm thick, more is not seen (em1: 186 000 triangles of the wires of a small panel → 9 000). */
const WIRE_BEND = 3,
  WIRE_SIDES = 6;
/**
 * The axis of a wire for drawing: the corners rounded by a few pieces.
 * @param {number[][]} pts corners of the route
 * @param {number} rad bend radius, mm
 * @returns {number[][]}
 */
function wireAxis(pts, rad) {
  const { pts: R, bends } = roundPath(pts, rad);
  const skip = new Set();
  for (const b of bends) {
    const keep = Array.from({ length: WIRE_BEND + 1 }, (_, k) => b.a + Math.round(((b.b - b.a) * k) / WIRE_BEND));
    for (let k = b.a; k <= b.b; k++) if (!keep.includes(k)) skip.add(k);
  }
  return R.filter((_, k) => !skip.has(k));
}
/**
 * A tube of a wire without the quality of the big pipes: n sides, one ring a point; the pieces between the rings take the colours by turns when there are two of them (the wire PE).
 * @param {object} mb mesh builder
 * @param {number[][]} P the axis
 * @param {number} r radius
 * @param {string[]} cols one colour or two
 * @param {number} n sides
 */
function wireTube(mb, P, r, cols, n) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    unit = v => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    },
    cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // two colours: a straight run is cut into the bands
  const Q = [];
  P.forEach((p, i) => {
    const q = Q[Q.length - 1];
    if (q) {
      const L = Math.hypot(...sub(p, q));
      if (L < 0.05) return;
      const k = cols.length > 1 ? Math.max(1, Math.round(L / PE_BAND)) : 1;
      for (let j = 1; j < k; j++) Q.push([0, 1, 2].map(a => q[a] + ((p[a] - q[a]) * j) / k));
    }
    Q.push(i ? p : P[0]);
  });
  if (Q.length < 2) return;
  let u = null,
    prev = null;
  mb.smooth(true);
  Q.forEach((p, i) => {
    const d0 = i ? unit(sub(p, Q[i - 1])) : null,
      d1 = i + 1 < Q.length ? unit(sub(Q[i + 1], p)) : null,
      t = d0 && d1 ? unit([d0[0] + d1[0], d0[1] + d1[1], d0[2] + d1[2]]) : d0 || d1;
    const k = u ? u[0] * t[0] + u[1] * t[1] + u[2] * t[2] : 0;
    u = unit(
      u ? [u[0] - t[0] * k, u[1] - t[1] * k, u[2] - t[2] * k] : cr(Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t)
    );
    const v = cr(t, u);
    const ring = Array.from({ length: n }, (_, j) => {
      const a = (2 * Math.PI * j) / n,
        c = Math.cos(a) * r,
        s = Math.sin(a) * r;
      return [0, 1, 2].map(q => p[q] + u[q] * c + v[q] * s);
    });
    if (prev) {
      const col = cols[(i - 1) % cols.length];
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n;
        mb.tri3(col, prev[j], prev[j2], ring[j2]);
        mb.tri3(col, prev[j], ring[j2], ring[j]);
      }
    }
    prev = ring;
  });
  mb.smooth(false);
}
/**
 * The wires in 3D (in the coordinates of panelMeshes), with the lugs on their ends.
 * @param {object} mb mesh builder
 * @param {object} L panelLayout()
 * @param {number} z0 the bottom of the box
 * @param {number} yM front plane of the row
 * @param {string} [stage] 'mid' — thin prisms by the corners, without bands and lugs
 */
export function wires3D(mb, L, z0, yM, stage = 'near') {
  const H = L.H,
    near = stage !== 'mid';
  const { paths, lugs } = wirePaths3D(L, z0, yM);
  for (const { w, pts, ta, tb, r } of paths) {
    const core = panelCoreOf(w),
      C = PANEL_CORE[core];
    mb.tag(`Провод ${core}${w.man != null ? ' (свой)' : ''}`);
    // PE: green bands by turns with the yellow ones (the drawing — green dashes), near the camera only
    wireTube(mb, near ? wireAxis(pts, 7) : pts, r, near && C.alt ? [C.col, C.alt] : [C.col], near ? WIRE_SIDES : 3);
    // the outgoing / incoming cable sheath through the gland
    if ((!ta || !tb) && w.c === 'L') {
      // the sheath of the cable through the gland (one per line, round its cores)
      const q = !ta ? pts[0] : pts[pts.length - 1];
      const up = q[2] > z0 + H / 2 ? 1 : -1;
      mb.tag('Кабель (оболочка)');
      wireTube(
        mb,
        [
          [q[0] + 4, q[1], q[2] - up * 4],
          [q[0] + 4, q[1], q[2] + up * 60]
        ],
        5,
        ['#4a5058'],
        near ? 8 : 4
      );
    }
  }
  if (!near) return;
  // the lugs: small parts, near the camera only
  mb.lod('n');
  for (const l of lugs) {
    if (l.f) ferrule3D(mb, l.tip, l.up, l.row);
    else ringLug3D(mb, l.c0, l.up, l.row, l.fork, l.horiz);
  }
  mb.lod('');
}

/** The closest points of two segments in 3D: { d, p (on the first), q (on the second) } (Ericson, «Real-Time Collision Detection», 5.1.9). */
function segDist3(p1, q1, p2, q2) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d1 = sub(q1, p1),
    d2 = sub(q2, p2),
    r = sub(p1, p2);
  const a = dot(d1, d1),
    e = dot(d2, d2),
    f = dot(d2, r);
  const cl = v => Math.max(0, Math.min(1, v));
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) s = t = 0;
  else if (a <= 1e-12) {
    s = 0;
    t = cl(f / e);
  } else {
    const c = dot(d1, r);
    if (e <= 1e-12) {
      t = 0;
      s = cl(-c / a);
    } else {
      const b = dot(d1, d2),
        den = a * e - b * b;
      s = den > 1e-12 ? cl((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = cl(-c / a);
      } else if (t > 1) {
        t = 1;
        s = cl((b - c) / a);
      }
    }
  }
  const p = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s],
    q = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), p, q };
}
/** True when the segment a–b passes through the box [lo, hi] (the slab method). */
function segBox(a, b, lo, hi) {
  let t0 = 0,
    t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-12) {
      if (a[k] < lo[k] || a[k] > hi[k]) return false;
    } else {
      let u = (lo[k] - a[k]) / d,
        v = (hi[k] - a[k]) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u);
      t1 = Math.min(t1, v);
      if (t0 > t1) return false;
    }
  }
  return true;
}
/**
 * Two wires touch: the closest points of their axes are nearer than the sum of the radii (not within 30 mm of a terminal that the wires share).
 * rough — the polyline of the route before the rounding of the bends (the check of the panel and the choice of the layers use it: nested
 * wires keep their gap on a bend, rounding does not bring them closer); else the rounded path. m — the gap added to the sum of the radii, mm. Returns
 * the closest pair of points or null.
 */
function wireTouch(A, B, rough, m = 0, ign = null) {
  const a = rough ? A.pts : A.R,
    b = rough ? B.pts : B.R;
  const lim = A.r + B.r - 0.05 + m;
  const bb = P => {
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const p of P)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
    return [lo, hi];
  };
  const [al, ah] = bb(a),
    [bl, bh] = bb(b);
  for (let k = 0; k < 3; k++) if (al[k] > bh[k] + lim || bl[k] > ah[k] + lim) return null;
  const keys = P => [P.w.a, P.w.b].filter(e => typeof e === 'string');
  const shared = keys(A)
    .filter(k => keys(B).includes(k))
    .map(k => (A.w.a === k ? A.R[0] : A.R[A.R.length - 1]));
  for (let s = 0; s + 1 < a.length; s++)
    for (let t = 0; t + 1 < b.length; t++) {
      const c = segDist3(a[s], a[s + 1], b[t], b[t + 1]);
      if (c.d >= lim) continue;
      if (shared.some(e => Math.hypot(c.p[0] - e[0], c.p[1] - e[1], c.p[2] - e[2]) < 30)) continue;
      if (ign && ign(c.p)) continue;
      return c;
    }
  return null;
}
/** The boxes a wire must not pass through: upright / lying bus bars (in front of the face of the lugs), the core of a device (between the clamps), the comb bus over a run of breakers. */
function panelBoxes(L, yM, z0 = 0) {
  const W = L.W,
    H = L.H,
    mods = S.x.panel.mods || [];
  const boxes = [];
  // the combs: the place of the teeth over the windows of the run (combWin); the 3P comb — its housing 15.5 × 13.5 mm
  // in front of the pins (din-modules.js comb3pD); the comb N — its bar above the phase comb (comb-n.js combNBox)
  for (const c of panelCombRuns(L)) {
    const zr = z0 + H - L.rowsL[c.ri].y;
    const a = L.x0 - W / 2 + c.x * PW_MODW,
      b = a + c.w * PW_MODW;
    const { wy, wz } = combWin(c.ks, a, zr, yM, c.ph, c.ws);
    const p3 = c.ph === 3;
    boxes.push({
      kind: 'comb',
      n: p3 ? 'шина-гребёнка 3P' : 'шина-гребёнка',
      lo: p3 ? [a + 1, wy - 13.5, wz] : [a + 1, wy - 7.1, wz],
      hi: p3 ? [b - 1, wy + 2, wz + 13.9] : [b - 1, wy + 7.1, wz + 4.3],
      mods: c.ids
    });
    if (c.nx.length) {
      const nb = combNBox(a, b, wy, wz, c.ph);
      boxes.push({ kind: 'comb', n: 'шина-гребёнка N', lo: nb.lo, hi: nb.hi, mods: c.ids });
    }
  }
  // the feed-in terminals on the combs (comb-n.js feedInBox)
  for (const f of feedInPoints(L)) {
    const zr = z0 + H - L.rowsL[f.row].y,
      at = combWin(f.run.ks, 0, zr, yM, f.comb, f.run.ws);
    const b = feedInBox(f.x - W / 2, at.wy, at.wz, f.comb, f.onN);
    boxes.push({
      kind: 'comb',
      n: f.onN ? 'клемма вводная N' : 'клемма вводная',
      lo: b.lo,
      hi: b.hi,
      mods: [f.key.split('|')[0]]
    });
  }
  L.rowsL.forEach((R, ri) => {
    const zr = z0 + H - R.y;
    for (const it of R.items) {
      const m = it.m,
        X0 = L.x0 - W / 2 + it.x * PW_MODW,
        w = it.w * PW_MODW;
      if (dinRole(m.k, 'blank')) continue;
      if (dinRole(m.k, 'bus')) {
        const rec = busPick(m.k, mods);
        const sc = rec ? busScrews(rec, X0, 0, yM) : [];
        if (!rec || !sc.length) continue;
        const face = Math.min(...sc.map(q => q.y)),
          rc = busReach(rec),
          M = rec.meta;
        const nm = m.k === 'nbus' ? 'шина N' : 'шина PE';
        if (rc) {
          const xc = X0 + 0.1 + (busModules(rec) * PW_MODW - 0.2) / 2;
          boxes.push({
            kind: 'bus',
            n: nm,
            lo: [xc - M.bh / 2, face, zr - rc.down],
            hi: [xc + M.bh / 2, yM + 70, zr + rc.up]
          });
        } else
          boxes.push({
            kind: 'bus',
            n: nm,
            lo: [X0 + 0.1, face, zr - M.bh / 2],
            hi: [X0 + 0.1 + M.w, yM + 70, zr + M.bh / 2]
          });
        continue;
      }
      boxes.push({
        kind: 'device',
        n: `аппарат ${m.k}`,
        lo: [X0 + 0.15, yM + 1, zr - 32],
        hi: [X0 + w - 0.15, yM + 70, zr + 32]
      });
    }
  });
  return boxes;
}
/** The boxes a wire passes through: [{ kind, n, at }]. */
function boxHits(P, boxes, rough) {
  const out = [];
  const R = rough ? P.pts : P.R;
  const keys = [P.w.a, P.w.b].filter(e => typeof e === 'string');
  for (const b of boxes) {
    if (b.kind === 'comb' && b.mods.some(id => keys.some(k => k.startsWith(id + '|')))) continue;
    for (let s = 0; s + 1 < R.length; s++)
      if (segBox(R[s], R[s + 1], b.lo, b.hi)) {
        out.push({ kind: b.kind, n: b.n, at: R[s] });
        break;
      }
  }
  return out;
}
/**
 * The check of the wires of the panel in 3D (the rule R14): the axes of the wires (the rounded routes of `wires3D`, with the radius of the
 * wire by its section, `wireDia`) against each other (not within 30 mm of a terminal that two wires share), the front of an upright / lying
 * bus bar (the wire that lies on the face of the lug does not count), the core of a device (between the clamps) and the comb bus over a run
 * of breakers (not for the wires of the run itself). The same route as in the picture (`wirePaths3D`), where every wire has taken the first
 * layer of depth in which it touches nothing. A new function: the plumbing `mpClash` and the structure `struct-clash` work with boxes of
 * parts and of structure, `segSeg` of the core is 2D — a segment against a segment with a radius in 3D did not exist.
 * @param {object} [L] panelLayout()
 * @returns {{kind: 'wire'|'bus'|'device'|'comb', a: string, b: string, msg: string, at: number[]}[]} the pairs that touch, in the order of the wires
 */
export function panelWireClash(L = panelLayout()) {
  const { yM } = panelDepths(L);
  return pathsClash(wirePaths3D(L, 0, yM));
}
/**
 * The pairs that touch among the routes of `wirePaths3D` (the check of `panelWireClash` for given routes): the wires against each other outside
 * the cable channels (a bundle in a channel is how a panel is wired, `inChannel`), the wires against the boxes of the parts everywhere.
 * @param {{paths: object[], boxes: object[], inChannel: function}} R the result of wirePaths3D
 * @returns {{kind: string, a: string, b: string, msg: string, at: number[]}[]}
 */
function pathsClash({ paths, boxes, inChannel }) {
  const name = p => `провод ${p.w.c || '?'} №${p.i + 1}`;
  const out = [];
  for (let i = 0; i < paths.length; i++)
    for (let j = i + 1; j < paths.length; j++) {
      const c = wireTouch(paths[i], paths[j], true, 0.4, inChannel);
      if (c)
        out.push({
          kind: 'wire',
          a: name(paths[i]),
          b: name(paths[j]),
          msg: `${name(paths[i])} × ${name(paths[j])}`,
          at: c.p
        });
    }
  for (const P of paths)
    for (const h of boxHits(P, boxes, true))
      out.push({ kind: h.kind, a: name(P), b: h.n, msg: `${name(P)} × ${h.n}`, at: h.at });
  return out;
}
