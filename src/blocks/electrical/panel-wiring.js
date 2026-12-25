/**
 * blocks/electrical/panel-wiring
 *
 * Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D:
 * - terminals: the clamps of every pole of a module, top and bottom (the hole for the wire on the shoulder), the clamps
 *   of the terminals N and PE (panel-strips.js); the outgoing lines leave through the bottom of the enclosure, the input comes from the top;
 * - automatic wiring: input → the input device → the next devices of the input chain (a surge arrester in parallel) →
 *   the RCDs and the breakers (a run of breakers is fed once, the comb bus does the rest) → the outgoing lines: L from
 *   the breaker, N from the bus (or from the 2nd pole of a 2-pole device), PE from the PE bus;
 * - wires drawn by hand: from a terminal to a terminal, the colour of the core chosen (L1, L2, L3, N, PE, control);
 * - routing: from the terminal into the gutter / cable duct next to the row, along it, across the side gutter to another
 *   row, into the terminal; parallel wires take lanes.
 * Colours — one table with the front drawing (`PANEL_CORE`): L1 yellow, L2 black, L3 red, N blue, PE yellow with green bands, control brown;
 * the phase of a wire L — `ph` (`panelWires`); the front drawing (bundles, marker sleeves) — panel-front.js.
 */
import { S } from '../../core/document.js';
import { libModelInfo } from '../catalog/index.js';
import { groupOf } from '../routing/index.js';
import { cableOD } from './cables.js';
import { combNBox, combWin, combsTop, feedInBox } from './comb-n.js';
import { dinRole } from './din-kinds.js';
import { COMB1, dinReach, dinTerminals, modPoles } from './din-modules.js';
import { BEND_MIN, wireCurve } from './panel-bends.js';
import { cableZone, harness, placeCables, underBundle } from './panel-cables.js';
import { giveEntries, linesUp, panelCables } from './panel-entries.js';
import { rearDepths, rearRoutes, rearTies } from './panel-rear.js';
import { modSection, panelFeed, stripClamps, stripPlans, stripRole } from './panel-strips.js';
import { tie3D, tiePlace } from './panel-ties.js';
import { modW, panelCombRuns, panelDepths, panelLayout, panelModPhases } from './panel.js';
import { ferrule3D, lugOf } from './wire-lugs.js';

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
      // the terminals N / PE: every clamp is a point and a direction (panel-strips.js)
      if (it.s) {
        const dp = panelDepths(L),
          yS = R.bar ? dp.yB - dp.yM : dp.yFl - dp.yM;
        for (const c of stripClamps(it.s, X - L.W / 2, L.H - R.y, yS, it.u))
          T.set(`${m.id}|${c.k}|bus`, {
            x: c.x + L.W / 2,
            y: R.y + (R.bar ? 4 : c.front ? c.g * 37 : c.g * c.edge),
            // where the wire goes in on the drawing
            yd: L.H - c.z,
            g: c.g,
            row: ri,
            bus: m.k,
            m,
            w3: c,
            edge: c.edge
          });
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
  // the places of the terminals N / PE by what comes to them (`stripPlans`): the feed of a group, the line of a breaker
  const plans = [...stripPlans(mods)].map(([id, P]) => ({ id, P })),
    place = (kind, t, id, g) => {
      for (const { id: s, P } of plans)
        if (P.k === kind)
          for (const p of P.places)
            if (p.t === t && p.id === id && (g == null || p.g === g)) return `${s}|${2 * p.i + 1}|bus`;
      return null;
    };
  const poles = m => modPoles(m.k, modW(m));
  const is3 = m => dinRole(m.k, 'ph3');
  // the input chain
  const { heads, main, F, rcds, src: srcOf } = panelFeed(mods);
  // the cables of the plan: of the lines, of the input, the rest
  const real = panelCables(),
    side = linesUp() ? 't' : 'b',
    plan = [],
    cabOf = (key, c, g, mm) => {
      plan.push({
        key,
        side: c ? c.side : key === 'in' ? 't' : side,
        w: c ? c.w : null,
        end: c ? c.end : null,
        port: c ? c.port : null,
        g,
        od: c ? c.od : mm
      });
      return key;
    };
  const mine = new Set(),
    linesOf = m => real.filter(c => !c.lv && !mine.has(c) && (m.g || []).includes(c.g));
  Object.defineProperty(out, 'cables', { value: [], configurable: true });
  if (!main) return out;
  const inX = L.x0 + 20,
    feed = real.find(c => !c.lv && c.g == null);
  if (feed) mine.add(feed);
  cabOf('in', feed, null, cableOD(`${is3(main) ? 5 : 3}×${String(modSection(main) || 6).replace('.', ',')}`));
  if (is3(main) && poles(main) >= 3) {
    for (let p = 0; p < 3; p++)
      W_({ input: { x: inX + p * 6, cab: 'in' } }, `${main.id}|${p}|t`, 'L', null, { ph: p + 1 });
    if (poles(main) > 3) W_({ input: { x: inX + 18, cab: 'in' } }, `${main.id}|${poles(main) - 1}|t`, 'N');
  } else {
    W_({ input: { x: inX, cab: 'in' } }, `${main.id}|0|t`, 'L', null, { ph: 1 });
    if (poles(main) > 1) W_({ input: { x: inX + 6, cab: 'in' } }, `${main.id}|${poles(main) - 1}|t`, 'N');
  }
  // the protective conductor of the input has the section of its phase (up to 16 mm²: PUE 1.7.126)
  const pe0 = place('pebus', 'feed', main.id);
  if (pe0)
    W_({ input: { x: inX + (is3(main) ? 24 : 12), cab: 'in' } }, pe0, 'PE', null, { mm: modSection(main) || 2.5 });
  let P0 = main;
  for (const m of heads) {
    if (m === main) continue;
    const n = Math.min(poles(P0), poles(m));
    for (let p = 0; p < n; p++) {
      const isN = p === n - 1 && n > 1;
      W_(
        `${P0.id}|${isN ? poles(P0) - 1 : p}|b`,
        `${m.id}|${p}|t`,
        isN ? 'N' : 'L',
        null,
        isN ? null : { ph: is3(P0) && is3(m) ? p + 1 : 1 }
      );
    }
    if (!dinRole(m.k, 'sur')) P0 = m;
  }
  const fN = poles(F) > 1 ? `${F.id}|${poles(F) - 1}|b` : null;
  // the pole of the feeder for a phase: a three-phase feeder — poles 1–3, a single-phase one — its first pole
  const fL = ph => `${F.id}|${is3(F) && poles(F) >= 3 ? ph - 1 : 0}|b`;
  const mph = panelModPhases(L);
  const phOf = m => mph.get(m.id) || 1;
  // RCDs from the feeder; their N to the N bus
  for (const r of rcds) {
    if (is3(r) && is3(F)) for (let p = 0; p < 3; p++) W_(fL(p + 1), `${r.id}|${p}|t`, 'L', null, { ph: p + 1 });
    else W_(fL(phOf(r)), `${r.id}|0|t`, 'L', null, { ph: phOf(r) });
    if (fN) W_(fN, `${r.id}|${poles(r) - 1}|t`, 'N');
  }
  // every group N of the terminals from its own feeder (an RCD, the last device of the input chain)
  for (const s of new Set([...rcds, F])) {
    const nb = place('nbus', 'feed', s.id);
    if (nb && poles(s) > 1) W_(`${s.id}|${poles(s) - 1}|b`, nb, 'N');
  }
  // the parts of one group (a strip per row, several blocks or bars) are joined
  const links = new Map();
  for (const { id, P } of plans)
    for (const p of P.places)
      if (p.t === 'link') {
        const k = P.k + p.id,
          a = links.get(k),
          e = `${id}|${2 * p.i + 1}|bus`;
        if (a) W_(a, e, P.role, null, { mm: p.mm });
        else links.set(k, e);
      }
  // breakers: a run under one comb with the same source is fed once per phase (the comb feeds the rest), the comb N — once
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
      const gn = m.g[0],
        own = linesOf(m);
      own.forEach(c => mine.add(c));
      // the first cable takes the clamps of the line, the second one — the other wire of the same clamps (`nestClamps`), more do not fit
      (own.length ? own : [null]).forEach((c, k) => {
        const x = 0,
          cab = cabOf(m.id + (k ? '#' + k : ''), c, m.g.join(', '), cableOD(groupOf(gn).cable));
        if (k > 1) return;
        const ex = k ? { ex: true } : null,
          to = { exit: { x, cab } };
        W_(`${m.id}|0|b`, to, 'L', gn, { ph, ...ex });
        if (poles(m) > 1) W_(`${m.id}|${poles(m) - 1}|b`, { exit: { x, cab } }, 'N', gn, ex);
        else {
          const nb = place('nbus', 'line', m.id);
          if (nb) W_(nb, { exit: { x, cab } }, 'N', gn, ex);
        }
        const pb = place('pebus', 'line', m.id);
        if (pb) W_(pb, { exit: { x, cab } }, 'PE', gn, ex);
      });
    }
  }
  for (const c of real) if (!mine.has(c)) cabOf('w' + c.w.id, c, c.g, 0);
  chainFeeds(out, T);
  Object.defineProperty(out, 'cables', { value: cableEnds(out, T, L, plan), configurable: true });
  return out;
}
/**
 * The cables of the panel and the places of their cores: a line of a device — the cable of its group on the plan (more of them — `#1`), else a stub; the input; the other cables that end at the panel.
 * Writes the places of the cores into the ends of the wires: x, cx — of the core over the cable, cab — the key of the cable.
 * @returns {{key: string, side: 't'|'b', X: number, od: number, w: object|null, g: *, cores: object[], entry: object}[]} X — the axis of the cable from the left wall
 */
function cableEnds(W, T, L, plan) {
  // the middle of a strip: its places are given out later (`nestClamps`)
  const sp = new Map();
  for (const t of T.values()) {
    if (!t.bus) continue;
    const q = sp.get(t.m.id) || sp.set(t.m.id, [1e9, -1e9]).get(t.m.id);
    q[0] = Math.min(q[0], t.x);
    q[1] = Math.max(q[1], t.x);
  }
  const mid = t => (sp.get(t.m.id)[0] + sp.get(t.m.id)[1]) / 2,
    dc = panelDepths(L).yp - CABLE_D,
    ents = L.rec.meta.ent || [],
    by = new Map(plan.map(c => [c.key, { ...c, x: L.W / 2, cores: [], dc }]));
  for (const w of W) {
    const io = [w.a, w.b].find(q => typeof q !== 'string'),
      t = T.get([w.a, w.b].find(q => typeof q === 'string'));
    if (!io || !t) continue;
    const e = io.input || io.exit,
      C = by.get(e.cab);
    e.side = C.side;
    C.cores.push({ c: w.c, ph: w.ph, r: wireDia(wireSection(w, T)) / 2, e, from: t.bus ? mid(t) : t.x });
    if (w.c === 'L') C.x = C.cores.filter(c => c.c === 'L').length > 1 ? C.x : t.x;
  }
  for (const sd of ['t', 'b']) {
    const list = [...by.values()].filter(c => c.side === sd);
    if (!list.length) continue;
    const lay = () => {
      placeCables(list, L.W);
      for (const C of list) C.X = (C.x0 + C.x1) / 2;
    };
    lay();
    list.sort((p, q) => p.X - q.X);
    for (const C of list) C.X -= L.W / 2;
    giveEntries(list, ents, sd);
    // under a gland of its own the cable goes straight
    for (const C of list) if (C.entry) C.x = C.entry.x + L.W / 2 + (C.cores.length ? 0.001 : 0);
    if (ents.some(q => q.t === 'ko' && !q.multi)) lay();
    else for (const C of list) C.X += L.W / 2;
    for (const C of list) for (const c of C.cores) Object.assign(c.e, { x: c.x, cx: c.x, X: C.X, r: C.od / 2 });
  }
  return [...by.values()];
}
/** The depth the cables are cut at, mm in front of the plane the rails stand on: over the wires that come down behind the rails. */
const CABLE_D = 22;
/**
 * A clamp of a device takes two wires at most: a pole that feeds more devices feeds the first ones, every next one is fed from the clamp of the one before it (a daisy chain along the row,
 * then down to the next row). The wire on a comb ends its chain — the tooth of the comb stands in that clamp too.
 * @param {object[]} W the wires of `autoWires`; changed in place
 * @param {Map} T terminals (`panelTerms`)
 * @returns {object[]}
 */
function chainFeeds(W, T) {
  const by = new Map();
  for (const w of W)
    if (typeof w.a === 'string' && typeof w.b === 'string' && T.get(w.a).g > 0 && T.get(w.b).g < 0)
      (by.get(w.a) || by.set(w.a, []).get(w.a)).push(w);
  for (const [k, list] of by) {
    const own = W.filter(w => (w.a === k || w.b === k) && !list.includes(w)).length;
    if (list.length + own < 3) continue;
    const src = T.get(k),
      at = w => T.get(w.b),
      far = w => Math.abs(at(w).row - src.row) * 1e4 + Math.abs(at(w).x - src.x);
    const ends = list.filter(w => w.fi),
      pass = list.filter(w => !w.fi).sort((p, q) => far(p) - far(q));
    // two chains: to the left and to the right of the nearest device, or by the rows
    const tails = own ? [null] : [null, null];
    for (const w of [...pass, ...ends.sort((p, q) => far(p) - far(q))]) {
      const open = tails.map((z, i) => [z, i]).filter(([z]) => !z || !z.fi);
      if (!open.length) break;
      const [z, i] = open.sort(
        ([p], [q]) => (p ? chainStep(at(p), at(w)) : far(w)) - (q ? chainStep(at(q), at(w)) : far(w))
      )[0];
      if (z) {
        // the section stays: the first pieces of a chain carry the current of the rest
        w.mm = wireSection(w, T);
        w.a = z.b;
      }
      tails[i] = w;
    }
  }
  return W;
}
/** How far two clamps stand along a chain: another row is worse than any place in this one, mm. */
const chainStep = (p, q) => Math.abs(p.row - q.row) * 1e4 + Math.abs(p.x - q.x);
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
  const auto = P_.autoW === false ? null : nestClamps(L, autoWires(L)),
    all = (auto || []).filter(w => w.a !== '').concat(man);
  Object.defineProperty(all, 'cables', { value: auto ? auto.cables : [] });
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
  const n = G.ys.length - 1;
  if (typeof e === 'string') {
    const t = T.get(e);
    return t ? { gi: t.g < 0 ? t.row : t.row + 1, x: t.x, toward: true, n } : null;
  }
  if (e.exit) return { gi: e.exit.side === 't' ? 0 : n, x: e.exit.cx ?? e.exit.x, toward: false, n };
  if (e.input) return { gi: 0, x: e.input.cx ?? e.input.x, toward: false, n };
  return null;
}
/**
 * The wires of the lines take the places of their group and size in the order of their far ends (the left one — the left place), so the wires of a strip are parallel; a wire of a rail terminal takes its clamp
 * on the side it goes to: on top — up, at the bottom — down.
 */
function nestClamps(L, W) {
  const T = panelTerms(L),
    G = gutters(L),
    sets = new Map();
  const at = new Map(),
    places = new Set();
  for (const [id, P] of stripPlans())
    for (const p of P.places) {
      at.set(`${id}|${p.i}`, p);
      places.add(`${id}|${2 * p.i + 1}|bus`);
    }
  for (const w of W)
    for (const [en, on] of w.ex
      ? []
      : [
          ['a', 'b'],
          ['b', 'a']
        ]) {
      const t = typeof w[en] === 'string' ? T.get(w[en]) : null;
      if (!t || !t.bus) continue;
      const [id, k] = w[en].split('|'),
        i = k >> 1,
        p = at.get(`${id}|${i}`),
        far = farEnd(T, G, w[on]);
      if (!p || !far) continue;
      const g = p.t === 'line' ? `${id}|${p.g}|${wireSection(w, T) > 4}` : `${id}|${i}`;
      (sets.get(g) || sets.set(g, []).get(g)).push({
        w,
        en,
        id,
        i,
        x: far.x,
        up: far.gi <= t.row
      });
    }
  for (const list of sets.values()) {
    // the places from the left to the right: in a block the numbers follow the sizes of the wires
    const is = list
      .map(e => e.i)
      .sort((p, q) => T.get(`${list[0].id}|${2 * p + 1}|bus`).x - T.get(`${list[0].id}|${2 * q + 1}|bus`).x);
    list
      .sort((p, q) => p.x - q.x)
      .forEach((e, j) => {
        const top = `${e.id}|${2 * is[j]}|bus`;
        e.w[e.en] = e.up && T.has(top) ? top : `${e.id}|${2 * is[j] + 1}|bus`;
      });
  }
  // the second cable of a line: the other clamp of the same terminal, else a free one of the strip
  const busy = new Set(
    W.filter(w => !w.ex)
      .flatMap(w => [w.a, w.b])
      .filter(e => typeof e === 'string')
  );
  for (const w of W) {
    if (!w.ex || !T.get(w.a).bus) continue;
    const base = W.find(
        q => !q.ex && q.g === w.g && q.c === w.c && q.b.exit && q.b.exit.cab === w.b.exit.cab.split('#')[0]
      ),
      [id, k] = base.a.split('|'),
      flip = `${id}|${k ^ 1}|bus`,
      free =
        T.has(flip) && !busy.has(flip)
          ? flip
          : [...T.keys()].find(e => e.startsWith(id + '|') && !busy.has(e) && !places.has(e));
    w.a = free || '';
    busy.add(free);
  }
  return W;
}
/** Pitch of the lanes of a side channel, mm: the wire of 2.5…4 mm² and a gap; while the channel has room, the lanes stand wider — up to CHAN_WIDE. */
const CHAN_PITCH = 5,
  CHAN_WIDE = 7;
/** The largest pitch of the runs in a gutter, mm (the wire of 4 mm² and a gap); many wires share the height of the gutter. */
const RUN_PITCH = 5;
/** The side channel nearer to the clamps of a group of wires: −1 left, 1 right. */
const nearSide = (g, mid) => {
  const xs = g.flatMap(q => [q.lo, q.hi]).filter(e => !e.io);
  return xs.reduce((v, e) => v + e.x, 0) / (xs.length || 1) <= mid ? -1 : 1;
};
/**
 * The layout of the wires in the front view (em4; the rules of a fitter — «База знаний Контур/10 Производители/Подвод проводов к гребёнкам.md»): a wire leaves its clamp vertically into the gutter
 * next to the row, runs there and
 * - a line in or out of the box at the gutter of its clamp goes straight (the end outside stands over / under the clamp: no run at all);
 * - a wire between different gutters (and a line of an inner row out of the box) goes round the rows by the left or the right side channel. The ends cut a side channel into intervals; intervals
 *   that contain each other are nested (the longer one — the outer lane), so nothing crosses; the side of every wire is the one with fewer crossings in sight: with the intervals that overlap
 *   partly and with the straight lines in the open gutters (above the first row, below the last one);
 * - the runs of a gutter keep the order of the lanes: the ones that go up — above, the inner nearer to the top edge; the ones that go down — below; in an open gutter the farther clamp has the
 *   run farther from the row, so the drop of a wire never meets the run of another.
 * Wires of one device to one device (L and N) stay on one side, next to each other.
 * @returns {Map<object, {ya: number, yb: number, xs: number|null, xo: number|null, s: number, rank: number, dep: number}>} wire → heights of the runs at its ends a / b, x of its lane (null — no side channel), x of its end outside the box, s — the side (−1 / 1, 0 — none),
 *   rank — its order in the side channel (0 — the outer), dep — its place in the depth of its lane (0 — the nearest to the plate); the front drawing (panel-front.js) lays its lanes by them
 */
function sidePlan(L, W, T, G, cab = false) {
  const n = G.ys.length - 1,
    x1 = L.x0 + L.per * PW_MODW,
    mid = (L.x0 + x1) / 2;
  const end = e => {
    if (typeof e !== 'string') {
      const q = e && (e.input || e.exit);
      if (!q) return null;
      const top = q.side ? q.side === 't' : !!e.input;
      // on the drawing a core comes to its cable: an end in the outer gutter, as a clamp on its other side
      if (cab && q.cx != null) return { gi: top ? 0 : n, x: q.cx, above: top };
      return { gi: top ? -1 : n + 1, io: true };
    }
    const t = T.get(e);
    if (!t) return null;
    return { gi: t.g < 0 ? t.row : t.row + 1, x: t.x, above: t.g > 0 };
  };
  const dev = e => (typeof e === 'string' ? e.split('|')[0] : e.exit ? 'out' : 'in');
  const list = W.map((w, i) => {
    const A = end(w.a),
      B = end(w.b);
    if (!A || !B) return null;
    const io = A.io ? A : B.io ? B : null,
      cl = A.io ? B : A,
      straight = !!io && !cl.io && (io.gi < 0 ? cl.gi === 0 : cl.gi === n),
      [lo, hi] = A.gi <= B.gi ? [A, B] : [B, A];
    const side = !straight && lo.gi !== hi.gi;
    return {
      w,
      i,
      A,
      B,
      io,
      cl,
      straight,
      side,
      a: lo.gi,
      b: hi.gi,
      lo,
      hi,
      s: 0,
      grp: `${dev(w.a)}>${dev(w.b)}>${lo.gi}>${hi.gi}>${w.c === 'PE'}`
    };
  }).filter(Boolean);
  const sd = list.filter(q => q.side),
    st = list.filter(q => q.straight);
  // what a wire cuts in sight on the side s alone: the straight lines between its clamp and the side in an open gutter
  const alone = (q, s) => {
    let c = 0;
    for (const e of [q.lo, q.hi])
      if (!e.io && (e.gi === 0 || e.gi === n))
        c += st.filter(o => o.cl.gi === e.gi && (s < 0 ? o.cl.x < e.x - 0.1 : o.cl.x > e.x + 0.1)).length;
    return c;
  };
  // two intervals on one side cut each other when they overlap partly
  const partly = (p, q) => (p.a < q.a && q.a < p.b && p.b < q.b) || (q.a < p.a && p.a < q.b && q.b < p.b);
  const groups = new Map();
  for (const q of sd) (groups.get(q.grp) || groups.set(q.grp, []).get(q.grp)).push(q);
  const gs = [...groups.values()].sort((p, q) => q[0].b - q[0].a - (p[0].b - p[0].a) || p[0].i - q[0].i);
  const cost = (g, s) => {
    let c = nearSide(g, mid) === s ? 0 : 0.4;
    for (const q of g) {
      c += alone(q, s);
      for (const o of sd) if (o.s === s && !g.includes(o) && partly(q, o)) c++;
    }
    return c;
  };
  // a few starts (the nearer sides, all left, all right), each improved group by group; the best total is taken
  let best = null;
  for (const st0 of [g => nearSide(g, mid), () => -1, () => 1]) {
    for (const g of gs) g.forEach(q => (q.s = st0(g)));
    for (let pass = 0; pass < 6; pass++) {
      let ch = false;
      for (const g of gs) {
        const s = g[0].s;
        if (cost(g, -s) >= cost(g, s) - 1e-9) continue;
        ch = true;
        g.forEach(q => (q.s = -s));
      }
      if (!ch) break;
    }
    const v = gs.reduce((a, g) => a + cost(g, g[0].s), 0);
    if (!best || v < best.v - 1e-9) best = { v, s: gs.map(g => g[0].s) };
  }
  gs.forEach((g, i) => g.forEach(q => (q.s = best.s[i])));
  const yAt = e => G.ys[Math.max(0, Math.min(n, e.gi))];
  const res = new Map(
    list.map(q => [
      q.w,
      { ya: yAt(q.A), yb: yAt(q.B), xs: null, xo: q.straight ? q.cl.x : null, s: q.s, rank: 0, dep: 0 }
    ])
  );
  const setY = (q, e, y) => (res.get(q.w)[q.A === e ? 'ya' : 'yb'] = y);
  // k runs in a gutter: the first height and the pitch; in a duct — about its axis, in an open gutter — in its half away from the row (clear of the combs)
  const own = Array.from({ length: n + 1 }, (_, g) =>
    list
      .filter(q => !q.side && !q.straight && q.a === g)
      .sort((p, q) => Math.abs(q.lo.x - q.hi.x) - Math.abs(p.lo.x - p.hi.x) || p.i - q.i)
  );
  // in a duct the runs inside the gutter lie at its upper edge, the runs to the side channels below them
  const OWN = 1.5;
  const slots = (g, k, inner) => {
    const [y0_, y1] = G.band[g],
      duct = g > 0 && g < n;
    if (duct && inner) return { pit: OWN, y: y0_ };
    const y0 = duct ? Math.min(y1, y0_ + own[g].length * OWN) : y0_,
      m = G.ys[g],
      [p, q] = g === 0 ? [Math.min(y0, m), Math.min(m, y1)] : g === n ? [Math.max(m, y0), Math.max(m, y1)] : [y0, y1];
    const pit = Math.min(RUN_PITCH, (q - p) / Math.max(1, k - 1));
    return { pit, y: (p + q) / 2 - (pit * (k - 1)) / 2 };
  };
  for (const s of [-1, 1]) {
    // outer → inner; the same interval — the run of the clamp farther from the side must pass the drop of the nearer one on the free side: over it when the clamps are below the gutter
    // (the first gutter: the farther is the outer), under it when they are above (a line down: the farther is the inner; a wire up from the last gutter: the outer)
    const farX = q => {
      if (q.a === 0) return -s * q.lo.x;
      if (q.b === n) return -s * q.hi.x;
      const e = q.lo.io ? q.hi : q.lo;
      return e.above === !q.lo.io ? s * e.x : -s * e.x;
    };
    const S_ = sd
      .filter(q => q.s === s)
      .sort((p, q) => q.b - q.a - (p.b - p.a) || p.a - q.a || farX(q) - farX(p) || p.i - q.i);
    const xo = s < 0 ? 6 : L.W - 6,
      xe = s < 0 ? L.x0 - 6 : x1 + 6,
      nl = Math.max(1, Math.floor(Math.abs(xe - xo) / CHAN_PITCH) + 1);
    // the level: how many wires lie inside it one over another (disjoint intervals share a lane)
    const lev = new Map();
    for (let i = S_.length - 1; i >= 0; i--) {
      let v = 0;
      for (let j = i + 1; j < S_.length; j++)
        if (S_[j].a < S_[i].b && S_[j].b > S_[i].a) v = Math.max(v, lev.get(S_[j]) + 1);
      lev.set(S_[i], v);
    }
    const top = Math.max(0, ...lev.values());
    S_.forEach((q, i) => (res.get(q.w).rank = i));
    for (const q of S_) {
      // more wires than lanes: a regular grid — the wires of a lane stand one behind another (`dep`)
      const v = lev.get(q),
        few = top < nl,
        k = few ? v : Math.floor((v * nl) / (top + 1)),
        r = res.get(q.w);
      r.dep = few ? 0 : v - Math.ceil((k * (top + 1)) / nl);
      r.xs = xe + s * k * (few ? Math.min(CHAN_WIDE, Math.abs(xe - xo) / Math.max(1, top)) : CHAN_PITCH);
      if (q.io) r.xo = r.xs;
    }
    // the ends in the gutters: the wires that go up (inner first), then the ones that go down (outer first)
    for (let g = 0; g <= n; g++) {
      const all = [
        ...S_.filter(q => q.b === g)
          .reverse()
          .map(q => [q, q.hi]),
        ...S_.filter(q => q.a === g).map(q => [q, q.lo])
      ];
      const { y, pit } = slots(g, all.length);
      all.forEach(([q, e], k) => setY(q, e, y + k * pit));
    }
  }
  // the runs inside one gutter: the longer one is farther from the row
  for (let g = 0; g <= n; g++) {
    const rs = own[g];
    const { y, pit } = slots(g, rs.length, true);
    rs.forEach((q, k) => {
      const v = y + (g === n ? rs.length - 1 - k : k) * pit;
      setY(q, q.A, v);
      setY(q, q.B, v);
    });
  }
  // the ends outside the box: the drawing of the front uses the same places
  for (const q of list) {
    const r = res.get(q.w);
    if (!q.io || r.xo == null) continue;
    const e = q.A === q.io ? q.w.a : q.w.b;
    (e.input || e.exit).x = r.xo;
  }
  return res;
}
/** What the routes of the wires of a panel share: the terminals, the gutters and the layout of the runs (`sidePlan`); cab — the cores of the lines come to the places of their cables (the front drawing). */
export function routeCtx(L = panelLayout(), W = panelWires(L), real = false, cab = false) {
  const T = panelTerms(L, real),
    G = gutters(L);
  return { T, G, W, plan: sidePlan(L, W, T, G, cab) };
}
/** Height of a feed-in terminal with its gap over a comb, mm (comb-n.js `feedInBox`). */
const FEED_H = 13;
/** The gutters of the panel: above / between / below the rows (2D y) and the side gutter (2D x). */
function gutters(L) {
  const R = L.rowsL;
  const ys = [R[0].y - 64],
    end = R[R.length - 1];
  // between the rows — in the middle of what the devices leave free (a device taller than the ordinary ones moves the duct away)
  const runs = panelCombRuns(L);
  const far = (Rw, s) => {
    if (Rw.bar) return BAR_HALF;
    const v = Math.max(40.5, ...Rw.items.filter(it => !it.s).map(it => dinReach(it.m.k, it.w)[s]));
    // the combs lie on the clamps
    return s === 'up'
      ? v + Math.max(0, ...runs.filter(c => c.ri === R.indexOf(Rw)).map(c => combsTop(c.ph, c.nx.length > 0)))
      : v;
  };
  for (let i = 0; i + 1 < R.length; i++) ys.push((R[i].y + far(R[i], 'down') + R[i + 1].y - far(R[i + 1], 'up')) / 2);
  ys.push(end.bar ? (end.y + BAR_HALF + L.H) / 2 : end.y + 64);
  // what a row takes of the gutters next to it: an open bar — its insulators, the combs of the row and the feed-in terminals on them
  const bars = L.rowsL.map(Rw => {
    let up = Rw.bar ? BAR_HALF : 0;
    for (const c of runs)
      if (R[c.ri] === Rw)
        up = Math.max(up, 40.5 + combsTop(c.ph, c.nx.length > 0) + (S.x.panel.feedIn === 'clamp' ? FEED_H : 0));
    return { up, down: Rw.bar ? BAR_HALF : 0 };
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
/** Half of the height of an open bar with its insulators, mm. */
const BAR_HALF = 7.5;
/** Clear space between a comb or an open bar and the nearest lane of the wires, mm (the wire and a gap). */
const BAR_CLEAR = 3.5;
/**
 * The route of a wire in 2D: [[x, y, extra?], …] (first and last — at the terminals / outside the box). ctx — `routeCtx` (made when not given).
 */
function wireRoute2D(L, w, lane = 0, ctx = routeCtx(L)) {
  const { T, G } = ctx,
    q = ctx.plan.get(w) || ctx.plan.get(ctx.W[lane]) || sidePlan(L, [w], T, G).get(w);
  if (!q) return null;
  const end = e => {
    if (typeof e === 'string') {
      const t = T.get(e);
      return t ? { p: [t.x, t.y] } : null;
    }
    const io = e.exit || e.input;
    if (!io) return null;
    const top = io.side ? io.side === 't' : !!e.input;
    return { p: [q.xo == null ? io.x : q.xo, top ? -12 : L.H + 12], out: true };
  };
  const A = end(w.a),
    B = end(w.b);
  if (!A || !B) return null;
  const { ya, yb, xs } = q;
  const arm = (E, y) => (E.out ? [E.p] : [E.p, [E.p[0], y]]);
  const pts = arm(A, ya);
  if (xs != null) {
    if (!A.out) pts.push([xs, ya]);
    if (!B.out) pts.push([xs, yb]);
  } else if (!A.out && !B.out && Math.abs(ya - yb) > 0.05) pts.push([B.p[0], ya]);
  pts.push(...arm(B, yb).reverse());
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
    const [cx, cy] = map(t.x, t.yd ?? t.y, t.row);
    s += `<circle class="pnterm${pick === k ? ' on' : ''}" data-term="${k}" cx="${Number(cx)}" cy="${Number(cy)}" r="4.2"/>`;
  }
  return s;
}
/** Section of a wire, mm²: its own (`mm`), else the larger of the two ends; 2.5 (assumption) when neither end tells. */
export function wireSection(w, T) {
  if (w.mm) return w.mm;
  const ends = [w.a, w.b].map(e => (typeof e === 'string' && T.get(e) && !T.get(e).bus ? modSection(T.get(e).m) : 0));
  return Math.max(...ends) || 2.5;
}
/** The depth of the wire in a window of a module without a model, mm (assumption: the sleeve of a ferrule goes in fully). */
const GEN_DEPTH = 8;
/**
 * The ends of the wires at the terminals in 3D (coordinates of panelMeshes less z0 and yM: z from the bottom of the panel, y from
 * the front plane of the modules): key → { x, y, z (the face of the clamp), out (±1: where the wire goes out), w3 (true:
 * the window of the model) }. The wire enters the window along its axis; before the model is loaded — the old points of the drawing.
 */
function termEnds3D(L = panelLayout()) {
  const out = new Map();
  for (const [k, t] of panelTerms(L)) {
    if (t.w3)
      out.set(k, {
        x: t.w3.x,
        y: t.w3.y,
        z: t.w3.z,
        out: -t.w3.dz,
        w3: true,
        front: !!t.w3.front,
        depth: t.w3.depth,
        sx: t.w3.sx,
        sy: t.w3.sy,
        k
      });
    else out.set(k, { x: t.x - L.W / 2, y: 19, z: L.H - t.y, out: -t.g, depth: GEN_DEPTH, k });
  }
  return out;
}
/** Lugs of the wire ends of the panel: [{ kind, mm2, row, key }] — a ferrule on every wire into a clamp. */
export function panelLugs(L = panelLayout()) {
  const T = panelTerms(L),
    W = panelWires(L),
    res = [];
  W.forEach(w => {
    const mm = wireSection(w, T);
    for (const e of [w.a, w.b]) if (typeof e === 'string' && T.get(e)) res.push({ ...lugOf('ferrule', mm), key: e });
  });
  return res;
}
/** Half of the height of a cable channel (a duct between the rows, a gutter above the first / below the last row), mm. */
const CHANNEL_HALF = 14.5;
/**
 * The cable channels of a panel (one layout for the drawing of the ducts in `panelMeshes` and for the wires): `ys` — the axes of the gutters
 * across the front (the ducts between the rows are the inner ones, the first and the last are the gutters for the input and for the outgoing lines),
 * `x0…x1` — their run, `side`, `side2` — the side channels along the left and the right wall, `depth` — the depth of the duct from the mounting plate, `half`.
 * @param {object} L panelLayout
 * @returns {{ys:number[], ducts:number[], x0:number, x1:number, side:number[], side2:number[], depth:number, half:number}}
 */
export function panelChannels(L) {
  const ys = gutters(L).ys;
  return {
    ys,
    ducts: ys.slice(1, -1),
    x0: L.x0 - 3,
    x1: L.x0 + L.per * PW_MODW + 3,
    side: [2, L.x0 - 2],
    side2: [L.x0 + L.per * PW_MODW + 2, L.W - 2],
    depth: 41,
    half: CHANNEL_HALF
  };
}
/**
 * The wires of the panel in 3D (coordinates of panelMeshes less nothing: z0 — the bottom of the panel, yM — the front plane of the modules,
 * yB — the plane of the mounting side of the box): [{ w, i, mm, R (the rounded path, the axis of the wire), r (the radius of the wire),
 * ta, tb (the terminals) }] and the lugs [{ tip, up, row, front }]. One route for the picture (`wires3D`) and the check
 * (`panelWireClash`); the ends of the wires are at the windows of the models by the ports of the records, loaded or not.
 */
function wirePaths3D(L, z0, yM) {
  const W = L.W,
    H = L.H;
  const W_ = panelWires(L),
    ctx = routeCtx(L, W_, true),
    { T } = ctx,
    E = termEnds3D(L);
  const end = e => (typeof e === 'string' ? T.get(e) : null);
  const boxes = panelBoxes(L, yM, z0);
  // the devices under a comb: a wire goes into the window before the pin of the comb
  const combed = new Set(panelCombRuns(L).flatMap(c => c.ids));
  // the cable channels: the wires of a bundle lie in them (touching there is not a collision); the depth of the lane inside the channel
  const CH = panelChannels(L),
    yp = panelDepths(L).yp;
  const chD = lane => yp - CH.depth + 3 + (lane % 9) * ((CH.depth - 6) / 9);
  // a wire of a side channel — by its place in the lane, from the plate to the front with an equal pitch
  const sideD = dep => yp - 8 - (dep % 6) * CHAN_PITCH;
  const inChannel = q => {
    const x = q[0] + W / 2,
      z = q[2] - z0,
      y2 = H - z;
    if (z < 0 || z > H) return true;
    if (q[1] > yp + 2) return false;
    for (const c of [CH.side, CH.side2]) if (x >= c[0] && x <= c[1]) return q[1] >= yp - CH.depth - 2;
    return x >= CH.side[0] && x <= CH.x1 + 2 && CH.ys.some(y => Math.abs(y2 - y) <= CH.half + 1.5);
  };
  // without the duct between the rows the wires run behind the devices (panel-rear.js)
  const rear = rearPlan(L, W_, ctx, E, yM);
  const inRear = q => q[1] >= rear.D.h - 2.6 || q[2] < z0 || q[2] > z0 + H;
  // one wire at the depth `dp` (mm from the front plane of the modules) in the gutters; null for a route that does not exist
  const build = (w, i) => {
    const lane = i;
    const P = wireRoute2D(L, w, lane, ctx);
    if (!P) return null;
    const ta = end(w.a),
      tb = end(w.b);
    const mm = wireSection(w, T);
    // a line straight in / out of the box from its clamp
    const pl = ctx.plan.get(w),
      straight = !!pl && pl.xo != null && pl.xs == null;
    // the depth of the run: a line straight out of the box — one plane for all of them (the clamps stand side by side)
    const rr = rear && rear.R[i];
    const run = pl && pl.xs != null ? sideD(pl.dep) : straight ? chD(4) : chD(lane);
    const lugs = [];
    const pts = (rr ? [] : P).map((p, k) => {
      const first = k === 0,
        last = k === P.length - 1;
      const t = first ? ta : last ? tb : null;
      // the run of the wire (the gutter, the cable duct, the side channel) lies in the cable channel, at the depth of its lane
      const d = t ? yM + (t.bus ? t.w3.y - t.w3.depth : 19) : run;
      return [p[0] - W / 2, d, z0 + H - p[1]];
    });
    if (rr) pts.push(...rr.pts.map(p => [p[0] - W / 2, p[2], z0 + H - p[1]]));
    // the end at a terminal: the ferrule stands on the axis of the clamp, the wire goes out of its collar and bends
    const fix = (k, t, key, k2) => {
      if (!t) return;
      const e = E.get(key);
      const row = lugOf('ferrule', mm).row;
      const up = e.out;
      if (e.front) {
        // the clamp takes the wire from its face: the ferrule stands along the depth, the wire bends to the edge of the row and goes behind it there
        const tipF = [e.x, yM + e.y + row.l2, z0 + e.z],
          y1 = tipF[1] - row.l1 - FACE_BEND;
        lugs.push({ tip: tipF, up, row, front: true });
        pts[k] = [e.x, tipF[1] - row.l1, tipF[2]];
        const ze = z0 + H - (L.rowsL[t.row].y - up * (t.edge + DUCT_IN)),
          mid = [[e.x, y1, tipF[2]]];
        if (!rr) mid.push([e.x, y1, ze], [e.x, pts[k ? k - 1 : 1][1], ze]);
        pts.splice(k2, 0, ...(k ? mid.reverse() : mid));
        return;
      }
      const tip = [e.x, yM + e.y - (up > 0 && t.m && combed.has(t.m.id) ? COMB1.wire : 0), z0 + e.z - up * row.l2];
      lugs.push({ tip, up, row });
      const q2 = [tip[0], tip[1], tip[2] + up * row.l1];
      pts[k] = q2;
      // straight on along the axis of the clamp, not past the run in the gutter (no step at the clamp)
      const room = (pts[k ? k - 1 : 1][2] - q2[2]) * up;
      pts.splice(k2, 0, [q2[0], q2[1], q2[2] + up * Math.max(0.5, Math.min(10, room))]);
    };
    fix(0, ta, w.a, 1);
    fix(pts.length - 1, tb, w.b, pts.length - 1);
    // a change of the depth lies where the wire gets into its channel: a run along the row (a rise out of a clamp) keeps its depth
    // up to the lane, a run along the gutter changes it at once
    for (let k = rr ? 0 : pts.length - 1; k >= 1; k--) {
      const a = pts[k - 1],
        b = pts[k];
      if (Math.abs(a[1] - b[1]) < 1) continue;
      const dx = Math.abs(b[0] - a[0]),
        dz = Math.abs(b[2] - a[2]);
      if (dx < 0.5 && dz < 0.5) continue;
      pts.splice(k, 0, dz >= dx ? [b[0], a[1], b[2]] : [a[0], b[1], a[2]]);
    }
    if (!rr || rr.straight) slope(pts);
    const r = wireDia(mm) / 2;
    return {
      w,
      i,
      mm,
      pts,
      r,
      ta,
      tb,
      lugs,
      lane
    };
  };
  /** The wires of the lines come to their cables. */
  const cables = placed => {
    const ties = [],
      edge = [],
      hide = [];
    for (const side of ['t', 'b']) {
      const Z = panelZone(L, side),
        E_ = [];
      for (const p of placed)
        for (const [en, last] of [
          ['a', false],
          ['b', true]
        ]) {
          const q = typeof p.w[en] === 'string' ? null : p.w[en].exit || p.w[en].input;
          if (!q || q.cx == null || q.side !== side) continue;
          const e = p.pts[last ? p.pts.length - 1 : 0];
          E_.push({ p, last, x: e[0] + W / 2, d: e[1], cx: q.cx, X: q.X, r: p.r, rs: q.r, c: p.w.c, cab: q.cab });
        }
      if (!E_.length) continue;
      edge.push(Z);
      const J = harness(E_, Z, yp - CABLE_D);
      E_.forEach((e, k) => {
        const T = J.pts[k].map(q => [q[0] - W / 2, q[2], z0 + H - q[1], ...(q[3] ? [q[3]] : [])]);
        // out of the side channel of a panel with the duct the wire goes on at its depth down to the cables
        const q = e.p.pts[e.last ? e.p.pts.length - 2 : 1];
        if (!rear && q && Math.abs(q[1] - T[0][1]) > 1 && Math.abs(q[0] - T[0][0]) < 0.1)
          T.unshift([T[0][0], q[1], T[0][2]]);
        if (e.last) e.p.pts.splice(-1, 1, ...T);
        else e.p.pts.splice(0, 1, ...T.reverse());
      });
      ties.push(...J.ties);
      hide.push(...J.box);
    }
    return { ties, hide, at: y => edge.some(Z => (y - Z.j0) * Z.o > (panelDuct() ? -12 : -6)) };
  };
  // one pass, no search: every wire has its lane and the depth of the lane in the channel, so the result does not depend on the order
  const placed = W_.map((w, i) => build(w, i)).filter(Boolean);
  const CB = cables(placed);
  bendAll(placed, boxes, q => (rear ? inRear(q) : inChannel(q)) || CB.at(z0 + H - q[2]));
  return {
    hide: CB.hide,
    straps: CB.ties,
    // the cables: from the cut of the sheath to the edge of the box
    cables: (W_.cables || []).map(c => {
      const Z = panelZone(L, c.side),
        x = c.X - W / 2,
        E = c.entry || { x, y: yp - CABLE_D },
        z = y => z0 + H - y,
        ed = c.side === 't' ? 0 : H,
        d = yp - CABLE_D;
      return {
        key: c.key,
        side: c.side,
        r: c.od / 2,
        w: c.w,
        n: c.cores.length,
        pts: [
          [x, d, z(Z.cut)],
          [x, d, z(Z.cut + Z.o * Math.min(9, Math.abs(ed - Z.cut) * 0.4))],
          [E.x, E.y, z(ed - Z.o * Math.min(4, Math.abs(ed - Z.cut) * 0.2))],
          [E.x, E.y, z(ed)]
        ]
      };
    }),
    paths: placed,
    lugs: placed.flatMap(p => p.lugs),
    boxes,
    // the tied bundle at the cables and the fan of the cores lie side by side, as in a duct
    inChannel: q => (rear ? inRear(q) : inChannel(q)) || CB.at(z0 + H - q[2]),
    ties: rear ? rear.ties.map(t => ({ x0: t.x0 - W / 2, x1: t.x1 - W / 2, z: z0 + H - t.y, d: rear.D.v })) : [],
    rear: rear ? rear.D : null
  };
}
/** How far the wire goes straight out of a clamp on the face of a terminal before it bends, mm. */
const FACE_BEND = 13;
/** How far past the edge of the body of a terminal the wire bends into the depth, mm (its radius and a gap). */
const DUCT_IN = 4;
/**
 * A change of the depth on a rise out of a clamp is one gentle slope, not two corners: [a, corner, b] with the corner straight in the depth off one of them becomes [a, b].
 * Only outside the ducts and only where the rise is long enough (the slope not flatter than 45°). Changes `pts`.
 */
function slope(pts) {
  for (let k = pts.length - 3; k >= 1; k--) {
    const [p, a, b, c] = [pts[k - 1], pts[k], pts[k + 1], pts[k + 2]];
    if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.1 || Math.abs(a[1] - b[1]) < 1) continue;
    const rise = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.1,
      need = Math.max(12, Math.abs(a[1] - b[1]) * SLOPE);
    if (!rise(p, a) || !rise(b, c) || Math.sign(a[2] - p[2]) !== Math.sign(c[2] - b[2])) continue;
    const before = Math.abs(p[2] - a[2]),
      after = Math.abs(b[2] - c[2]);
    const up = Math.sign(c[2] - b[2]);
    if (after >= need) pts.splice(k + 1, 1, [b[0], b[1], b[2] + up * need]);
    else if (before >= need) pts.splice(k, 1, [a[0], a[1], a[2] - up * need]);
  }
}
/** The slope of a wire that changes its depth: mm along the wire per 1 mm of the depth. */
const SLOPE = 1.6;
/**
 * The devices whose lever is up («вкл»): the position chosen by hand (`pos` of the device: 'on' / 'off'), else — in use or not (the owner: «если автомат задействован, то у него положение вкл, а если он не
 * задействован, то у него положение выкл»). A breaker of the lines is in use when it has a group or a wire on its output (the wire that only feeds the comb over it does not count); a device of the
 * input chain and an RCD — when a wire comes to it or a breaker after it is in use.
 * @param {object[]} [W] wires (`panelWires`)
 * @returns {Set<string>} ids of the devices that are on
 */
export function panelOn(W = panelWires()) {
  const mods = S.x.panel.mods || [],
    on = new Set(),
    wired = new Set();
  for (const w of W)
    for (const e of [w.a, w.b])
      if (typeof e === 'string') {
        const [id, , side] = e.split('|');
        wired.add(id);
        if (side === 'b' || w.man != null) wired.add(id + '|out');
      }
  const line = m =>
      dinRole(m.k, 'brk') && !dinRole(m.k, 'main') ? !!(m.g || []).length || wired.has(m.id + '|out') : false,
    any = mods.some(line);
  for (const m of mods) {
    const chain = m.k === 'aux' || m.k === 'trip' || ['main', 'head', 'rcd'].some(r => dinRole(m.k, r));
    if (
      m.pos
        ? m.pos === 'on'
        : line(m) || (m.g || []).length || (chain ? any || wired.has(m.id) : !dinRole(m.k, 'brk') && wired.has(m.id))
    )
      on.add(m.id);
  }
  return on;
}
/** Length of an insulator of an open bar, mm (tools/sc-pe.py `sho`). */
const INS = 29;
/** The zone of the cables at an edge of the box (`cableZone`): side — 't' above the first row, 'b' under the last one. */
function panelZone(L, side) {
  const R = side === 't' ? L.rowsL[0] : L.rowsL[L.rowsL.length - 1],
    reach = R.bar
      ? BAR_HALF + 4
      : Math.max(41, ...R.items.filter(it => !it.s).map(it => dinReach(it.m.k, it.w)[side === 't' ? 'up' : 'down'])) +
        8;
  return side === 't' ? cableZone(R.y - reach, 0) : cableZone(R.y + reach, L.H);
}
/** The bodies of the devices that hide the back of the box, seen from the front, mm of the panel: [x0, x1, y0, y1]; the free places hide nothing. */
function rowBodies(L) {
  // the rail itself: 35 mm high, all along the row
  const rails = L.rowsL.filter(R => !R.bar).map(R => [10, L.W - 10, R.y - 17.5, R.y + 17.5]);
  return rails.concat(
    L.rowsL.flatMap(R =>
      R.items
        .filter(it => !dinRole(it.m.k, 'blank'))
        .flatMap(it => {
          const x = L.x0 + it.x * PW_MODW,
            w = it.w * PW_MODW;
          if (R.bar)
            return [
              [x, x + INS, R.y - BAR_HALF, R.y + BAR_HALF],
              [x + INS, x + w - INS, R.y - 4, R.y + 4],
              [x + w - INS, x + w, R.y - BAR_HALF, R.y + BAR_HALF]
            ];
          if (!it.s) {
            const r = dinReach(it.m.k, it.w);
            return [[x - 0.3, x + w + 0.3, R.y - r.up, R.y + r.down]];
          }
          return it.s.units.map(u => {
            const M = libModelInfo(u.id).meta,
              [z0, z1] = M.z || [-20, 20],
              a = x + (it.s.flip ? it.s.w - u.x - M.w : u.x);
            return [a - 0.3, a + M.w + 0.3, R.y - (it.s.flip ? -z0 : z1), R.y - (it.s.flip ? -z1 : z0)];
          });
        })
    )
  );
}
/** The cable duct between the rows is installed (the setting of the panel; by default there is none). */
export const panelDuct = () => S.x.panel.duct === true;
/**
 * The routes of the wires behind the devices (`rearRoutes`) with the ends of the panel: a clamp, a line outside the box. An open bar is a row whose wires go behind it, between its
 * insulators (`lanes`, `shut`); then the layers lie at the very back. null — there is a duct, or the box has no room behind the rails.
 * @returns {{R: object[], D: {h: number, v: number}, ties: object[]}|null}
 */
function rearPlan(L, W_, ctx, E, yM) {
  const dp = panelDepths(L),
    bars = L.rowsL.some(R => R.bar),
    D = panelDuct() ? null : rearDepths(dp.yFl, dp.yB, bars);
  if (!D) return null;
  const { T, G } = ctx,
    rowY = L.rowsL.map(R => R.y),
    n = rowY.length,
    runs = panelCombRuns(L);
  // the height of the combs over the clamps of a device
  const over = id => {
    const c = runs.find(q => q.ids.includes(id));
    return c ? combsTop(c.ph, c.nx.length > 0) + (S.x.panel.feedIn === 'clamp' ? FEED_H : 0) : 0;
  };
  const Z = { t: panelZone(L, 't'), b: panelZone(L, 'b') },
    outY = q => (q.cx == null ? (q.side === 't' ? -12 : L.H + 12) : Z[q.side].j0);
  // the line leaves the box on the side of its clamp with no row between
  const outside = (io, o, row) => {
    const up = io.input ? io.input.side !== 'b' : io.exit.side === 't';
    return up ? o < 0 && row === 0 : o > 0 && row === n - 1;
  };
  const used = new Map();
  let reach = 1;
  // the clamps of a block stand in two rows one behind the other: the wire of the front row turns back past the one of the back row
  const taken = [
    ...new Set(W_.flatMap(w => [w.a, w.b]).filter(e => typeof e === 'string' && T.get(e) && T.get(e).bus))
  ].map(e => ({ e, t: T.get(e), c: E.get(e) }));
  const behindIt = (t, c) =>
    t.bus && c
      ? taken.filter(q => q.t.row === t.row && q.t.g === t.g && Math.abs(q.t.x - t.x) < 4 && q.c.y > c.y + 2).length
      : 0;
  // how far a wire goes on out of its clamp before it turns back: the radius of the bend, as much as the gap between the rows gives (a clamp just opposite takes a half of it)
  const turn = (key, t, yc, base, o, col) => {
    const q = t.row + o,
      my = Math.abs(yc - rowY[t.row]) + base;
    if (q < 0 || q >= n) return 11;
    if (L.rowsL[q].bar || L.rowsL[t.row].bar) return 0;
    const top = Math.max(
        0,
        ...runs.filter(c => c.ri === (o > 0 ? q : t.row)).map(c => combsTop(c.ph, c.nx.length > 0))
      ),
      F = Math.abs(rowY[q] - rowY[t.row]) - my - 37 - (o > 0 ? Math.max(8, top) : 8),
      opp = taken2.find(p => p.t.row === q && p.t.g === -o && Math.abs(p.t.x - t.x) < 4.4),
      // the wires of one clamp turn back one behind the other
      own = 5 * (wiresOf.get(key) - 1);
    if (!opp) return Math.max(0, Math.min(12, F - own - 4)) * reach;
    // the clamp opposite has its own way out: the rest of the gap is shared
    const c = E.get(opp.e),
      yo = c && c.w3 ? L.H - c.z : opp.t.y,
      other = Math.max(col + (o < 0 ? 2.5 : 6), (o > 0 && opp.t.m ? over(opp.t.m.id) : 0) + 3),
      room = Math.abs(yo - yc) - base - other - own - 5 * (wiresOf.get(opp.e) - 1);
    return Math.max(0, Math.min(12, room / 2 - 2.6)) * reach;
  };
  const wiresOf = new Map();
  for (const e of W_.flatMap(w => [w.a, w.b]))
    if (typeof e === 'string' && T.get(e)) wiresOf.set(e, (wiresOf.get(e) || 0) + 1);
  const taken2 = [...wiresOf.keys()].map(e => ({ e, t: T.get(e) }));
  const end = (e, other, mm) => {
    if (typeof e !== 'string') {
      const q = e && (e.exit || e.input);
      return q ? { out: true, y: outY(q), x: q.cx } : null;
    }
    const t = T.get(e);
    if (!t) return null;
    const o = t.g < 0 ? -1 : 1;
    const c = E.get(e),
      yc = c && c.w3 ? L.H - c.z : t.y,
      up = o < 0 && t.m ? over(t.m.id) : 0,
      // two wires in one clamp turn back one behind the other
      nth = used.get(e) || 0,
      // how far the collar of the ferrule stands out of the clamp
      fr = lugOf('ferrule', mm).row,
      col = fr.l1 - fr.l2,
      base = Math.max(col + (o > 0 ? 2.5 : 6), up + 3),
      ap = yc + o * (base + turn(e, t, yc, base, o, col) + 5 * (nth + behindIt(t, c))),
      d = yM + (c ? c.y : 19) - (up ? COMB1.wire : 0);
    used.set(e, nth + 1);
    const io = typeof other === 'string' ? null : other;
    const x = c && c.w3 ? c.x + L.W / 2 : t.x;
    if (c && c.front) {
      const df = yM + c.y - col - FACE_BEND,
        af = rowY[t.row] + o * (t.edge + 14 + 5 * nth);
      return {
        x,
        y: yc,
        o,
        ap: af,
        face: true,
        dOut: df,
        row: t.row,
        straight: !!io && outside(io, o, t.row),
        nth,
        many: wiresOf.get(e) > 1,
        front: [
          [x, yc, df],
          [x, af, df]
        ]
      };
    }
    return {
      x,
      y: yc,
      o,
      ap,
      row: t.row,
      straight: !!io && outside(io, o, t.row),
      dOut: t.bus ? d : undefined,
      nth,
      many: wiresOf.get(e) > 1,
      front: [
        [x, yc, d],
        [x, ap, d]
      ]
    };
  };
  const lines = k => {
    reach = k;
    used.clear();
    return W_.map((w, i) => ({
      a: end(w.a, w.b, wireSection(w, T)),
      b: end(w.b, w.a, wireSection(w, T)),
      r: wireDia(wireSection(W_[i], T)) / 2
    }));
  };
  const list = lines(1),
    ok = list.map(w => !!(w.a && w.b));
  const P = {
    rowY,
    ...D,
    x0: 5,
    x1: L.W - 5,
    yF: bars ? L.rowsL[L.rows - 1].y + 54 : null,
    bar: row => !!L.rowsL[row].bar,
    shut: L.rowsL
      .filter(R => R.bar)
      .flatMap(R =>
        R.items.flatMap(it => [0, it.w * PW_MODW - INS].map(a => ({ x: L.x0 + it.x * PW_MODW + a, w: INS, y: R.y })))
      ),
    dOut: dp.yp - 22,
    back: dp.yp,
    yB: dp.yB,
    cov: rowBodies(L)
  };
  // over the cables at once; when that does not go without a crossing — where there is room, the bundle at the cables does the rest
  // a wide turn at the clamps first, a narrower one where the wires do not get past one another
  const sum = Q => Q.reduce((v, q) => v + q.bad, 0),
    free = E => (E.out ? { ...E, x: undefined } : E);
  let R = null,
    c0 = 1e9,
    tried = 0;
  for (const [turnK, seed, fixed] of [
    [1, 7, 1],
    [1, 7, 0],
    [0.4, 7, 1],
    [0.4, 7, 0],
    [0, 7, 1],
    [0, 41, 0],
    [0, 113, 1]
  ]) {
    const own = lines(turnK).filter((_, i) => ok[i]),
      Q = rearRoutes(fixed ? own : own.map(w => ({ ...w, a: free(w.a), b: free(w.b) })), P, seed);
    // (the narrow turns are seen on every clamp: only for what is worth it)
    const c = sum(Q) + (1 - turnK) * 25;
    if (c < c0 - 1e-6) [R, c0] = [Q, c];
    // (a big panel and the open bars are not tried for long: the picture must not wait for seconds)
    if (!sum(R) || sum(R) > 400 || ++tried >= (bars ? 2 : W_.length > 60 ? 4 : 7)) break;
  }
  let k = 0;
  const all = list.map((_, i) => (ok[i] ? R[k++] : null));
  const ys = [...G.ys.slice(1, -1), rowY[n - 1] + 62].filter(y => y < L.H - 14);
  return { R: all, D, ties: rearTies(R, ys) };
}
/** The sheath of a cable and the filler seen at its cut. */
export const SHEATH = '#3d4248';
const FILLER = '#b9bec4';
/** Sides of a wire: it is 3–6 mm thick, more is not seen (em1: 186 000 triangles of the wires of a small panel → 9 000). */
const WIRE_SIDES = 6;
/**
 * A tube of a wire without the quality of the big pipes: n sides, one ring a point; two colours go by turns round the sides (the wire PE: the stripes run along the core and are seen from any side, no extra triangles).
 * @param {object} mb mesh builder
 * @param {number[][]} P the axis
 * @param {number} r radius
 * @param {string[]} cols one colour or two
 * @param {number} n sides
 */
export function wireTube(mb, P, r, cols, n) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    unit = v => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    },
    cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const Q = [];
  P.forEach((p, i) => {
    const q = Q[Q.length - 1];
    if (!q || Math.hypot(...sub(p, q)) >= 0.05) Q.push(i ? p : P[0]);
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
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n,
          col = cols.length > 1 && j % 2 ? cols[1] : cols[0];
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
  const { paths, lugs, ties, cables, straps } = wirePaths3D(L, z0, yM);
  for (const { w, pts, R, k, r } of paths) {
    const core = panelCoreOf(w),
      C = PANEL_CORE[core];
    mb.tag(`Провод ${core}${w.man != null ? ' (свой)' : ''}`);
    // PE: yellow stripes along the green core (the drawing — green dashes), near the camera only
    wireTube(
      mb,
      near ? R : wireCurve(pts, 2 * r, Math.abs(k), 2, k > 0).pts,
      r,
      near && C.alt ? [C.col, C.alt] : [C.col],
      near ? WIRE_SIDES : 3
    );
  }
  // the cables: the sheath comes through its entry and is cut, the cores fan out to the clamps
  mb.tag('Кабель (оболочка)');
  for (const c of cables) {
    wireTube(mb, wireCurve(c.pts, 2 * c.r, 3, near ? 4 : 2).pts, c.r, [SHEATH], near ? 8 : 4);
    if (!near) continue;
    // the face of the cut
    const [x, d, e] = c.pts[0],
      up = c.side === 't' ? 1 : -1;
    const P = Array.from({ length: 8 }, (_, k) => [
      x + c.r * Math.cos((k * Math.PI) / 4),
      d + c.r * Math.sin((k * Math.PI) / 4),
      e - up * 0.05
    ]);
    for (let k = 1; k < 7; k++) up > 0 ? mb.tri3(FILLER, P[0], P[k + 1], P[k]) : mb.tri3(FILLER, P[0], P[k], P[k + 1]);
  }
  if (!near) return;
  // the lugs and the ties of the bundles: small parts, near the camera only
  mb.lod('n');
  if (ties.length || straps.length) mb.tag('Хомут кабельный (нейлоновая стяжка)');
  for (const t of [
    ...ties.map(t => ({ ax: 2, at: t.z, s0: t.x0, s1: t.x1, d0: t.d - 3, d1: t.d + 3 })),
    ...straps.map(t => ({ ax: 0, at: t.x - L.W / 2, s0: z0 + H - t.y1, s1: z0 + H - t.y0, d0: t.d0, d1: t.d1 }))
  ]) {
    const q = tiePlace(paths, t);
    if (q) tie3D(mb, t.ax, q);
  }
  for (const l of lugs) ferrule3D(mb, l.tip, l.up, l.row, l.front);
  mb.lod('');
}

/** The closest points of two segments in 3D: { d, p (on the first), q (on the second) } (Ericson, «Real-Time Collision Detection», 5.1.9). */
export function segDist3(p1, q1, p2, q2) {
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
  // the segments whose boxes are apart are not measured
  const apart = (p, q, u, v) => {
    for (let k = 0; k < 3; k++)
      if (Math.min(p[k], q[k]) > Math.max(u[k], v[k]) + lim || Math.max(p[k], q[k]) < Math.min(u[k], v[k]) - lim)
        return true;
    return false;
  };
  for (let s = 0; s + 1 < a.length; s++)
    for (let t = 0; t + 1 < b.length; t++) {
      if (apart(a[s], a[s + 1], b[t], b[t + 1])) continue;
      const c = segDist3(a[s], a[s + 1], b[t], b[t + 1]);
      if (c.d >= lim) continue;
      // (on their way to the back two wires of one clamp may lean on one another)
      const by = shared.map(e => [Math.hypot(c.p[0] - e[0], c.p[2] - e[2]), Math.abs(c.p[1] - e[1])]);
      if (by.some(([u, v]) => Math.hypot(u, v) < 30 || (u < 30 && c.d > 0.8 * lim))) continue;
      if (ign && ign(c.p)) continue;
      return c;
    }
  return null;
}
/** The boxes a wire must not pass through: the terminals N / PE (between their clamps; of an open bar — the brass and the insulators), the core of a device (between the clamps), the comb bus over a run of breakers. */
function panelBoxes(L, yM, z0 = 0) {
  const W = L.W,
    H = L.H;
  const boxes = [],
    dp = panelDepths(L);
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
      lo: p3 ? [a + 1, wy - 13.5, wz] : [a + 1, wy + COMB1.pin - COMB1.front, wz],
      hi: p3 ? [b - 1, wy + 2, wz + 13.9] : [b - 1, wy + COMB1.pin + COMB1.back, wz + COMB1.z + COMB1.h],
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
      if (it.s) {
        const n = 'клеммы ' + stripRole(m.k);
        if (R.bar) {
          const yB = yM + dp.yB - dp.yM;
          boxes.push({ kind: 'bus', n, lo: [X0 + 17, yB - 29, zr - 3.9], hi: [X0 + w - 17, yB - 15, zr + 3.9] });
          for (const a of [0, w - INS])
            boxes.push({ kind: 'bus', n, lo: [X0 + a, yB - 9, zr - 7.4], hi: [X0 + a + INS, yB, zr + 7.4] });
        } else {
          const q = it.s.type === 'quick',
            f = yM + dp.yFl - dp.yM;
          boxes.push({
            kind: 'bus',
            n,
            lo: [X0, f - (q ? 33 : 29), zr - (q ? (it.s.flip ? 14 : 11) : 9)],
            hi: [X0 + it.s.w, f, zr + (q ? (it.s.flip ? 11 : 14) : 17)]
          });
        }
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
/** The curves of the last panels by their corners: the picture, the check and the list ask for the same ones. */
const BEND_MEMO = new Map();
/**
 * The smooth curves of the wires (`wireCurve`): as large radii as the legs allow, smaller ones only for the wires that would touch another one or a part. Writes R — the axis, k — the radius in
 * diameters, rmin — the least radius of the wire, mm.
 */
function bendAll(paths, boxes, ign) {
  const key = JSON.stringify(paths.map(p => [p.pts, p.r]));
  let ks = BEND_MEMO.get(key);
  const lay = (p, k) => {
    const c = wireCurve(p.pts, 2 * p.r, Math.abs(k), 6, k > 0);
    Object.assign(p, { R: c.pts, k, rmin: c.rmin, rat: c.at });
  };
  paths.forEach((p, i) => lay(p, ks ? ks[i] : BEND_STEPS[0]));
  if (ks) return;
  let look = paths.map((_, i) => i);
  for (let step = 1; step < BEND_STEPS.length && look.length; step++) {
    const bad = new Set();
    for (const i of look) {
      for (let j = 0; j < paths.length; j++)
        if (j !== i && wireTouch(paths[i], paths[j], false, 0.4, ign)) {
          bad.add(i);
          bad.add(j);
        }
      if (boxHits(paths[i], boxes, false).length) bad.add(i);
    }
    look = [...bad];
    for (const i of look) lay(paths[i], BEND_STEPS[step]);
  }
  ks = paths.map(p => p.k);
  if (BEND_MEMO.size > 7) BEND_MEMO.delete(BEND_MEMO.keys().next().value);
  BEND_MEMO.set(key, ks);
}
/** The radii tried, in diameters of the wire; below zero — with the narrow hairpins left (`wireCurve`). */
const BEND_STEPS = [7, -7, -5, -4, -3, -BEND_MIN];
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
 * wire by its section, `wireDia`) against each other (not within 30 mm of a terminal that two wires share), the
 * terminals N / PE, the core of a device (between the clamps) and the comb bus over a run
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
      const c = wireTouch(paths[i], paths[j], false, 0.4, inChannel);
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
    for (const h of boxHits(P, boxes, false))
      out.push({ kind: h.kind, a: name(P), b: h.n, msg: `${name(P)} × ${h.n}`, at: h.at });
  return out;
}
/**
 * The crossings of the wires seen from the front (em4): the axes of two wires of the picture (`wirePaths3D`) cut each other in the front view (x–z) outside the covered cable ducts between
 * the rows and not at a clamp they share; `panelWireClash` does not see them, the wires lie at different depths. A crossing at a comb — inside the run of the comb (± 8 mm) and not farther
 * from its row than the axis of the gutter above it.
 * @param {object} [L] panelLayout()
 * @returns {{a: string, b: string, x: number, y: number, comb: boolean, right: boolean}[]} x, y — mm of the panel front (y down); right — the wires cross at a right angle
 */
function panelFrontCross(L = panelLayout()) {
  const { yM } = panelDepths(L),
    { paths, rear, hide } = wirePaths3D(L, 0, yM),
    CH = panelChannels(L),
    runs = panelCombRuns(L),
    ys = CH.ys,
    out = [];
  const name = p => `${panelCoreOf(p.w)} №${p.i + 1}`;
  // the corners only: a point on a straight piece would hide a crossing at it
  const F = paths.map(p =>
    p.pts
      // [x, y, the depth the wire comes with, the depth it goes on with]: a step in the depth is one point in front
      .reduce((A, q) => {
        const [x, y] = [q[0] + L.W / 2, L.H - q[2]],
          e = A[A.length - 1];
        if (e && Math.hypot(x - e[0], y - e[1]) < 0.05) e[3] = q[1];
        else A.push([x, y, q[1], q[1]]);
        return A;
      }, [])
      .filter((q, i, P) => {
        if (!i || i === P.length - 1) return true;
        const [u, v] = [P[i - 1], P[i + 1]];
        if (Math.abs(q[2] - q[3]) > 1) return true;
        return Math.abs((q[0] - u[0]) * (v[1] - q[1]) - (q[1] - u[1]) * (v[0] - q[0])) > 0.05;
      })
  );
  // behind the devices of a row (the wires without the duct run there): one of the two wires lies in a rear layer and is not seen
  const items = rowBodies(L);
  const behind = (x, y, p, q) =>
    rear && (p[2] > rear.h - 3 || q[2] > rear.h - 3) && items.some(b => x > b[0] && x < b[1] && y > b[2] && y < b[3]);
  // behind the tied bundle at the cables
  const bundle = (x, y) => underBundle(hide, x, y);
  const hid = (x, y) =>
    bundle(x, y) || (panelDuct() && x >= CH.x0 && x <= CH.x1 && CH.ducts.some(d => Math.abs(y - d) <= 14.6));
  for (let i = 0; i < F.length; i++)
    for (let j = i + 1; j < F.length; j++) {
      const ea = [paths[i].w.a, paths[i].w.b],
        sh = [paths[j].w.a, paths[j].w.b].filter(e => typeof e === 'string' && ea.includes(e));
      const near = sh.map(e => (paths[i].w.a === e ? F[i][0] : F[i][F[i].length - 1]));
      for (let s = 0; s + 1 < F[i].length; s++)
        for (let t = 0; t + 1 < F[j].length; t++) {
          const [a, b, c, d] = [F[i][s], F[i][s + 1], F[j][t], F[j][t + 1]];
          const r = [b[0] - a[0], b[1] - a[1]],
            q = [d[0] - c[0], d[1] - c[1]],
            den = r[0] * q[1] - r[1] * q[0];
          if (Math.abs(den) < 1e-6) continue;
          const u = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den,
            v = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
          if (u <= 0 || u >= 1 || v <= 0 || v >= 1) continue;
          const x = a[0] + u * r[0],
            y = a[1] + u * r[1];
          const at = (m, k, h) => [0, 0, m[3] + (k[2] - m[3]) * h];
          if (
            hid(x, y) ||
            behind(x, y, at(a, b, u), at(c, d, v)) ||
            near.some(n => Math.hypot(x - n[0], y - n[1]) < 30)
          )
            continue;
          const comb = runs.some(
            k =>
              x > L.x0 + k.x * PW_MODW - 12 &&
              x < L.x0 + (k.x + k.w) * PW_MODW + 12 &&
              y < L.rowsL[k.ri].y &&
              y > ys[k.ri] + 0.5
          );
          const right = Math.abs(r[0] * q[0] + r[1] * q[1]) < 0.02 * Math.hypot(...r) * Math.hypot(...q);
          out.push({ a: name(paths[i]), b: name(paths[j]), x, y, comb, right });
        }
    }
  return out;
}
