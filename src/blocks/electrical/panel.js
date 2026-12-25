/**
 * blocks/electrical/panel
 *
 * Electrical panel: enclosure, DIN modules layout, drawing and 3D.
 */
import { migrate } from '../../app/migrate.js';
import { bus } from '../../core/bus.js';
import { S, uid } from '../../core/document.js';
import { clamp, fmtNum, plural } from '../../core/geom.js';
import { changed, pushUndo, say } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { groupStats, renderMEP } from '../../ui/mep-dialog.js';
import { byId, isFramedType, typeOf } from '../building/index.js';
import { libModelReady } from '../catalog/index.js';
import {
  DEVK,
  PHASE_HOOK,
  brkA,
  cableMm,
  groupOf,
  groupPhases,
  moduleDes,
  panelDesignations,
  panelIs3ph
} from '../routing/index.js';
import { esc, escNum } from '../uikit/index.js';
import { glCreate, meshGroup } from '../view3d/index.js';
import { elecSchemeSvg } from '../views/index.js';
import { combN3D, combNSpec, combNSvg, combWin, feedIn3D, feedInSvg } from './comb-n.js';
import { DIN_GROUPS, DIN_KINDS, dinArt, dinKind, dinRole } from './din-kinds.js';
import {
  comb3D,
  combPhases,
  dinCell,
  dinModelOf,
  dinModelsKey,
  dinReach,
  dinSchemeSvg,
  dinStages,
  dinTerminals,
  duct3D,
  modArt,
  modPoles,
  module3D,
  moduleSvg,
  rail3D
} from './din-modules.js';
import { elecGroupPhase } from './elec-api.js';
import { PBOX_MOUNT, box3D, boxArt, boxNicheOf, boxPick, boxSeen, boxesOf } from './panel-boxes.js';
import { entries3D, entriesKey, entriesSvg, entryChecks, linesUp, stripsUp } from './panel-entries.js';
import { PF_COMBN, pfPlan, pfWiresSvg } from './panel-front.js';
import {
  STRIP_TYPES,
  barLevels,
  strip3D,
  stripModules,
  stripParts,
  stripPlans,
  stripRole,
  stripSvg,
  stripType
} from './panel-strips.js';
import {
  PWNAME,
  feedInPoints,
  panelChannels,
  panelDuct,
  panelOn,
  panelWireClash,
  panelWires,
  termsSvg,
  wires3D
} from './panel-wiring.js';
import { panelPsuModules } from './power-supplies.js';

// the 3D of the panel depends on which library models of the devices are loaded (a loaded model replaces the stub)
DEVK.panel.k3 = e => {
  const P_ = S.x.panel;
  return (
    dinModelsKey(
      P_.mods.map(m => ({ k: m.k, w: modW(m) })),
      P_.mods,
      P_.cover === false
    ) +
    (libModelReady(panelBox().id) ? 1 : 0) +
    (e && e.p ? entriesKey(e) : '')
  );
};
moduleDes(Object.fromEntries(DIN_KINDS.filter(q => q.des).map(q => [q.k, q.des])));

/* ---------- electrical panel (editable list of devices) ---------- */
/**
 * Kinds of the devices of the panel by the key: the records of `din-kinds.js` (n — the name, w — the width in modules of 17.5 mm, wv — the widths to choose from, `m.wd` of the
 * device, r — the rating). Widths by the drawings of the samples, see «База знаний Контур/10 Производители/Ширины аппаратов щита.md»; read the width of a device by `modW(m)`.
 */
const MODL = Object.fromEntries(DIN_KINDS.map(q => [q.k, q]));
/** The record of a kind (a kind that is not known — a plain device of one module). */
const kindOf = k => dinKind(k) || { k, n: k, w: 1, r: '' };
/**
 * Width of a device of the panel in modules: its own `m.wd` when the kind has that choice (`kindOf(k).wv`), else the width of the kind.
 * @param {{k:string,wd?:number}} m device of the panel (`S.x.panel.mods` item)
 * @returns {number} width in modules of 17.5 mm
 */
export function modW(m) {
  const M = kindOf(m.k);
  // the terminals N / PE: as wide as the lines of the panel need (panel-strips.js), nothing for the open bars
  if (dinRole(m.k, 'bus')) return stripModules(m, stripType());
  return M.wv && M.wv.includes(+m.wd) ? +m.wd : M.w;
}
/**
 * Assembles the panel anew by the groups (the button «Собрать заново по группам», the input devices). A three-phase input
 * (`head.ph3`, TASK-ph1): the main breaker 3P+N, the meter, the surge arrester and the fire RCD in their 3P+N versions, no voltage relay
 * (the relay of the palette is single-phase); the breakers of the groups go by their phases (L1, then L2, then L3 — so that a single-phase
 * comb joins one phase), the RCDs of the groups take the groups of one phase; the main breaker by the most loaded phase.
 */
function buildPanel() {
  const P_ = S.x.panel;
  const st = groupStats();
  const ph3 = !!P_.head.ph3;
  const GP = groupPhases(st, ph3);
  let Ptot = 0;
  for (const [, s] of st) Ptot += s.P;
  const I = ((ph3 ? Math.max(...GP.load) : Ptot) * 0.7) / 230;
  const main = [25, 32, 40, 50, 63].find(a => a >= I * 1.25) || 63;
  const mods = [];
  const add_ = (k, r, g, label) => mods.push({ id: uid(), k, r: r ?? kindOf(k).r, g: g || [], label: label || '' });
  add_(ph3 ? 'mcb4' : 'main2', 'C' + Math.max(32, main), [], ph3 ? 'Вводной автомат 3P+N' : '');
  if (P_.head.meter) add_(ph3 ? 'meter3' : 'meter');
  if (P_.head.relay && !ph3) add_('relay');
  if (P_.head.surge) add_(ph3 ? 'surge4' : 'surge');
  if (P_.head.uzoF) {
    if (ph3) {
      add_('uzo4', '63 А / 100 мА', [], 'УЗО противопожарное 4P');
      mods[mods.length - 1].head = true;
    } else add_('uzoF');
  }
  const uz = [];
  const G = S.elec.groups.filter(g => String(g.brk) !== '—');
  const phOf = g => GP.ph.get(g.n) || 1;
  if (ph3) G.sort((a, b) => phOf(a) - phOf(b));
  for (const g of G) {
    const b = String(g.brk);
    const A = brkA(b) || 16;
    if (/Диф/i.test(b)) add_('rcbo', `C${A} / 30 мА`, [g.n], g.name);
    else if (/УЗО/i.test(b)) uz.push({ g, A });
    else add_('mcb1', 'C' + A, [g.n], g.name);
  }
  // the RCDs of the groups: up to 4 groups each, the groups of one RCD on one phase
  for (let i = 0; i < uz.length; ) {
    const ch = [uz[i++]];
    while (i < uz.length && ch.length < 4 && phOf(uz[i].g) === phOf(ch[0].g)) ch.push(uz[i++]);
    add_(
      'uzo',
      '40 А / 30 мА',
      ch.map(x => x.g.n),
      'УЗО для групп ' + ch.map(x => x.g.n).join(', ')
    );
    for (const x of ch) add_('mcb1', 'C' + x.A, [x.g.n], x.g.name);
  }
  // power supplies of 24/48 V consumers placed in the panel, behind their own breaker
  const psu = panelPsuModules();
  if (psu.length) {
    add_('mcb1', 'C6', [], 'Блоки питания 24/48 В');
    for (const m of psu) add_(m.k, m.r, [], m.label);
  }
  // the terminals PE and N of the lines
  add_('pebus', '', [], 'Клеммы PE');
  add_('nbus', '', [], 'Клеммы N');
  P_.bars = stripType();
  P_.mods = mods;
  P_.auto = true;
}
/**
 * The library record of the enclosure of the panel (panel-boxes.js): by the mounting and the number of modules chosen, or by the devices with a reserve of 20 % — the smallest in which all the rows, the
 * terminals N and PE among them, find their places.
 */
export function panelBox() {
  const P_ = S.x.panel,
    mount = P_.mount || 'surface';
  if (+P_.box) return boxPick(mount, +P_.box, 0);
  const need = Math.max(12, Math.ceil(P_.mods.reduce((s, m) => s + modW(m), 0) * 1.2)); // the smaller ones — by hand
  return boxesOf(mount).find(r => r.meta.mod >= need && layoutFits(r)) || boxPick(mount, 0, need);
}
function panelSize() {
  const used = S.x.panel.mods.reduce((s, m) => s + modW(m), 0);
  const M = panelBox().meta;
  return { used, need: Math.ceil(used * 1.2), box: M.mod, row: M.per };
}
/* electrical panel (enclosure, manual DIN assembly, 3D to scale)
        engineering wire routing (orthogonal, walls, chases, corrugation) */
DEVK.swx = { f: 'switch', n: 'Переключатель перекрёстный', kw: 'Перекрёстный', mount: 'wall', z: 900, pw: 0, box: 1 };
DEVK.swp2 = {
  f: 'switch',
  n: 'Переключатель проходной 2-клавишный',
  kw: 'Проходной2',
  mount: 'wall',
  z: 900,
  pw: 0,
  box: 1
};
/** Half of the height of the cable duct between the rows (`duct3D`), mm. */
const DUCT_HALF = 14.5;
const MOD_W = 17.5,
  MOD_H = 90,
  MOD_D = 70;
/** Rail TS35×7,5 (EN 60715): width 35, the back 27, the depth 7.5, the wall 1; the rail ends 10 mm short of the outer face of the side walls. */
const RAIL_END = 10,
  RAIL_DEPTH = 7.5;
/**
 * The planes of a panel in the depth (y of the panel 3D, −y out of the wall, 0 — the face of the wall): the back of the box `yB`, the plane the rails and the ducts stand on `yp`,
 * the flange faces of the rails `yFl`, the front plane of the row `yM`.
 * @param {{rec: object}} L panelLayout()
 * @returns {{yB: number, yp: number, yFl: number, yM: number}}
 */
export function panelDepths(L) {
  const M = L.rec.meta;
  return { yB: M.back, yp: M.rail + RAIL_DEPTH, yFl: M.rail, yM: M.rail - MOD_D };
}
/** Length of the DIN rail of a panel, mm: the width of the box less 2 × 10 mm (the same number in the models of tools/sc-din.py and in the list of parts). */
function railLength(W) {
  return Math.round(W - 2 * RAIL_END);
}
const PMOUNT = Object.fromEntries(Object.entries(PBOX_MOUNT).map(([k, v]) => [k, v.n]));
const PDOOR = { open: 'Дверца открыта', closed: 'Дверца закрыта', none: 'Без дверцы (вид)' };
/**
 * The enclosure of the panel: rows, per — the places of a row (the spare ones included), nom — without them, W × H × D, the axes of the rails from the top of the box (`railY`), for a box in the wall — the
 * frame and the niche (by the material of the wall of `e`, masonry without it).
 * @param {object} [e] the device «Щит» in the model
 */
export function panelDims(e) {
  return boxDims(panelBox(), !!e && panelWallGkl(e));
}
/** `panelDims` for an enclosure; gkl — it stands in a wall of plasterboard sheets. */
function boxDims(rec, gkl = false) {
  const M = rec.meta,
    fl = !!PBOX_MOUNT[M.mount].in;
  return {
    rec,
    rows: M.rows,
    per: M.cap,
    nom: M.per,
    W: M.W,
    H: M.H,
    D: M.D,
    box: M.mod,
    fl,
    railY: i => M.H / 2 - M.z[i],
    frame: fl ? { W: M.frame[0], H: M.frame[1], t: M.frame[2] } : null,
    niche: fl ? boxNicheOf(M, gkl) : null
  };
}
/** Stands the panel in a wall of plasterboard sheets on a frame (its niche is smaller there). */
const panelWallGkl = e => {
  const w = e.host != null ? byId(e.host) : null;
  return !!(w && w.a && w.b && isFramedType(typeOf(w)));
};
/**
 * The devices of the panel by the rows: { …panelDims(), rowsL: [{ items: [{ m, x, w }], used, over, y }], x0 }. A free place («Резерв») of an overfull row gives way to the devices: it gets
 * narrower down to nothing (`free` — such places), so a device that has become wider does not push the others out.
 * The terminals N and PE without a row of their own (`m.row`) take a place after the devices (`placeStrips`); the ones that find none are in `unplaced`, they are not drawn. The open bars are rows of
 * their own under the last rail: `bar: true`, y — the axis of the bar, items with `u` — the unit of the strip. An item of a strip carries `s` (`stripPlans`).
 */
export function panelLayout() {
  return layoutIn(panelDims());
}
/**
 * `panelLayout` in the given enclosure and for the given kind of the terminals N / PE.
 * @param {object} d `boxDims`
 * @param {string} [type] `STRIP_TYPES`
 */
function layoutIn(d, type = stripType()) {
  const P_ = S.x.panel;
  const plans = stripPlans(P_.mods, type),
    rows = Array.from({ length: d.rows }, () => ({ items: [], used: 0, free: [] })),
    strips = P_.mods.filter(m => plans.has(m.id)),
    put = (R, m, w) => {
      R.items.push({ m, x: R.used, w, ...(plans.has(m.id) ? { s: plans.get(m.id) } : {}) });
      R.used += w;
    };
  // the terminals on the side the cables come from: above — the first row keeps a place for them after its devices
  const up = stripsUp(),
    auto = strips.filter(m => m.row == null),
    own = P_.mods.filter(m => !plans.has(m.id)),
    wide = auto.map(m => stripModules(m, type)),
    // all of them in the first row, else one in each of the first rows
    keep =
      !up || type === 'open' || !auto.length
        ? null
        : [[wide.reduce((s, w) => s + w, 0)], wide].find(
            q => q.length < d.rows && q.every(w => w <= d.nom) && rowsFit(own, d, q)
          ),
    room = i => (keep && keep[i]) || 0;
  let r = 0;
  for (const m of P_.mods) {
    const st = plans.has(m.id);
    if (st && (type === 'open' || m.row == null)) continue;
    const w = st ? stripModules(m, type) : modW(m);
    let ri;
    if (m.row != null) ri = clamp(m.row, 0, d.rows - 1);
    else {
      while (r < d.rows - 1 && rows[r].used + w > d.nom - room(r)) r++;
      ri = r;
    }
    put(rows[ri], m, w);
  }
  let unplaced = [],
    levels = [];
  if (type === 'open') {
    const L = barLevels(d.W, d.H - d.railY(d.rows - 1), P_.mods);
    if (L.fit) levels = L.levels;
    else unplaced = strips;
  } else
    unplaced = placeStrips(
      rows,
      d,
      auto.map(m => ({ m, w: stripModules(m, type) })),
      put,
      up
    );
  rows.forEach((R, i) => {
    for (let k = R.items.length - 1; k >= 0 && R.used > d.per; k--) {
      const it = R.items[k];
      if (!dinRole(it.m.k, 'blank')) continue;
      const cut = Math.min(it.w, R.used - d.per);
      it.w -= cut;
      R.used -= cut;
      for (let q = k + 1; q < R.items.length; q++) R.items[q].x -= cut;
      if (it.w <= 0) R.free.push(R.items.splice(k, 1)[0].m);
    }
    R.over = R.used > d.per;
    R.y = d.railY(i);
  });
  const x0 = (d.W - d.per * MOD_W) / 2,
    y1 = d.railY(d.rows - 1);
  for (const l of levels)
    rows.push({
      bar: true,
      y: y1 + l.y,
      items: l.items.map(q => ({ m: q.m, u: q.u, s: plans.get(q.m.id), x: (q.x - x0) / MOD_W, w: q.w / MOD_W })),
      used: 0,
      free: [],
      over: false
    });
  return { ...d, rowsL: rows, x0, unplaced };
}
/** Do the devices stand in the rows when the first ones keep places for the terminals: keep — modules by the rows. */
function rowsFit(mods, d, keep) {
  let r = 0,
    used = 0;
  for (const m of mods) {
    if (m.row != null) return false;
    const w = modW(m);
    while (r < d.rows && used + w > d.nom - (keep[r] || 0)) (r++, (used = 0));
    if (r >= d.rows) return false;
    used += w;
  }
  return true;
}
/**
 * Places the terminals N and PE that have no row of their own: together in one row (after the devices: the last rows with devices first), else each in a row where it fits; the free places of a row give way last.
 * @param {object[]} rows rows of `layoutIn`
 * @param {object} d the enclosure
 * @param {{m: object, w: number}[]} list
 * @param {function(object, object, number): void} put
 * @returns {object[]} the ones that find no place
 */
function placeStrips(rows, d, list, put, up = false) {
  if (!list.length) return [];
  const used = rows.map(R => R.items.length > 0).lastIndexOf(true),
    // from the last row with devices: down, then up
    order = [...rows.keys()].sort((a, b) => (up ? a - b : (a < used) - (b < used) || (a < used ? b - a : a - b))),
    blank = R => R.items.reduce((s, it) => s + (dinRole(it.m.k, 'blank') ? it.w : 0), 0),
    find = w => {
      for (const room of [R => d.nom - R.used, R => d.per - R.used, R => d.per - R.used + blank(R)]) {
        const i = order.find(q => room(rows[q]) >= w - 1e-9);
        if (i !== undefined) return rows[i];
      }
      return null;
    };
  const all = find(list.reduce((s, q) => s + q.w, 0));
  if (all) {
    for (const q of list) put(all, q.m, q.w);
    return [];
  }
  const out = [];
  for (const q of [...list].sort((a, b) => b.w - a.w)) {
    const R = find(q.w);
    if (R) put(R, q.m, q.w);
    else out.push(q.m);
  }
  return out;
}
/** Do all the devices and the terminals N / PE stand in the enclosure: rec — its record, type — the kind of the terminals, anew — the rows chosen by hand are left out. */
function layoutFits(rec, type = stripType(), anew = false) {
  const P_ = S.x.panel,
    mods = P_.mods;
  if (anew) P_.mods = mods.map(m => ({ ...m, row: undefined }));
  try {
    const L = layoutIn(boxDims(rec), type);
    return !L.unplaced.length && L.rowsL.every(R => !R.over);
  } finally {
    P_.mods = mods;
  }
}
function freezeRows() {
  const L = panelLayout();
  // the terminals N / PE keep looking for their place by themselves until they are moved by hand
  L.rowsL.forEach((R, i) =>
    R.items.forEach(it => {
      if (!it.s) it.m.row = i;
    })
  );
}
/**
 * The main (input) device of the panel: the first breaker 2P (`main2`) or 3P+N (`mcb4`) of the assembly that stands at the head of the
 * list (before the first group breaker), or null.
 * @param {object[]} [mods] devices of the panel
 * @returns {object|null}
 */
function panelMain(mods = S.x.panel.mods || []) {
  for (const m of mods) {
    if (dinRole(m.k, 'main') && (!dinRole(m.k, 'brk') || !(m.g || []).length)) return m;
    if (dinRole(m.k, 'brk')) return null;
  }
  return null;
}
/** Has the kind the last pole N (the blue comb N takes it). */
const nPole = k => dinRole(k, 'nl');
/**
 * The comb buses of the panel: every run of neighbouring breakers (mcb…, rcbo; not the main switch) of two and more modules in a row
 * gets one comb. ph — its phases (`combPhases`: the choice of the row `S.x.panel.comb[row]` '1p' / '3p', else 3 for a run with a
 * three-pole breaker); poles — its teeth (one per 17.5 mm module of the run). With a three-phase input a single-phase comb never joins
 * breakers of different phases (TASK-ph1): the run is cut where the phase of the group changes (`groupPhases`). n — the poles N of the
 * run (the devices 1P+N: rcbo, mcb1n) for the blue comb N over it (`combN`, unless switched off by `S.x.panel.combN === false`).
 * @param {object} [L] panelLayout()
 * @returns {{ri: number, x: number, w: number, poles: number, ph: 1|3, ids: string[], ks: string[], ws: number[], nx: number[], skip: number[]}[]}
 *   x, w — in modules of the row; nx — x of the poles N (in modules of the row) when the run gets the comb N; skip — the teeth of the
 *   phase comb left out (the modules of the poles N under the comb N, counted from the start of the run)
 */
export function panelCombRuns(L = panelLayout()) {
  const out = [],
    P_ = S.x.panel,
    ch = P_.comb || {},
    main = panelMain(P_.mods),
    ph3 = panelIs3ph(),
    gp = ph3 ? groupPhases(groupStats(), true).ph : null,
    basePh = m => (gp && gp.get((m.g || [])[0])) || 1;
  L.rowsL.forEach((R, ri) => {
    const runs = [];
    let run = null;
    for (const it of R.items) {
      if (dinRole(it.m.k, 'brk') && it.m !== main) {
        if (run && Math.abs(run.x + run.w - it.x) < 0.01) (run.its.push(it), (run.w += it.w));
        else runs.push((run = { x: it.x, w: it.w, its: [it] }));
      } else run = null;
    }
    for (const r of runs) {
      const ph = combPhases(
        r.its.map(it => it.m.k),
        ch[ri]
      );
      // a single-phase comb with a three-phase input: the pieces of one phase
      const parts = [];
      if (ph === 1 && ph3)
        for (const it of r.its) {
          const last = parts[parts.length - 1];
          if (last && last.ph === basePh(it.m)) last.its.push(it);
          else parts.push({ ph: basePh(it.m), its: [it] });
        }
      else parts.push({ its: r.its });
      for (const q of parts) {
        if (q.its.length < 2) continue;
        const x = q.its[0].x,
          w = q.its.reduce((a, it) => a + it.w, 0);
        const withN = P_.combN !== false && q.its.some(it => nPole(it.m.k));
        const nx = [],
          skip = [];
        if (withN)
          for (const it of q.its) {
            if (!nPole(it.m.k)) continue;
            const np = modPoles(it.m.k, it.w);
            nx.push(it.x + (it.w / np) * (np - 0.5));
            if (it.w >= np - 0.01) skip.push(Math.round(it.x - x) + np - 1);
          }
        out.push({
          ri,
          x,
          w,
          poles: Math.max(2, Math.round(w)),
          ph,
          ids: q.its.map(it => it.m.id),
          ks: q.its.map(it => it.m.k),
          ws: q.its.map(it => it.w),
          nx,
          skip
        });
      }
    }
  });
  return out;
}
/**
 * The phases that a 3P comb fixes (TASK-ph1, hook `PHASE_HOOK.fixed` of `groupPhases`): the group of a breaker under a 3P comb takes the
 * phase of the tooth of its first pole (module i of the run → (i mod 3) + 1); groups with a phase set by hand are left out.
 * @param {object} [L] panelLayout()
 * @returns {Map<number, number>} number of the group → phase
 */
function panelTeethPhases(L = panelLayout()) {
  const out = new Map(),
    P_ = S.x.panel,
    ch = P_.comb || {},
    main = panelMain(P_.mods);
  L.rowsL.forEach((R, ri) => {
    let run = null;
    const runs = [];
    for (const it of R.items) {
      if (dinRole(it.m.k, 'brk') && it.m !== main) {
        if (run && Math.abs(run.x + run.w - it.x) < 0.01) (run.its.push(it), (run.w += it.w));
        else runs.push((run = { x: it.x, w: it.w, its: [it] }));
      } else run = null;
    }
    for (const r of runs)
      if (
        r.its.length > 1 &&
        combPhases(
          r.its.map(it => it.m.k),
          ch[ri]
        ) === 3
      )
        for (const it of r.its) {
          const g = (it.m.g || [])[0],
            gr = g != null && S.elec.groups.find(x => x.n === g);
          if (gr && !(+gr.ph >= 1 && +gr.ph <= 3)) out.set(g, (Math.round(it.x - r.x) % 3) + 1);
        }
  });
  return out;
}
PHASE_HOOK.fixed = () => panelTeethPhases();
PHASE_HOOK.main = mods => {
  const m = mods.find(q => dinRole(q.k, 'main'));
  return m ? dinRole(m.k, 'ph3') : null;
};
/**
 * The phase of every device of the groups of the panel (TASK-ph1): a breaker under a 3P comb — the phase of the tooth of its first pole
 * (module i of the run → (i mod 3) + 1, as `comb3pD` lays the teeth); otherwise the phase of its group (`groupPhases`: by hand or spread
 * automatically); a single-phase input — L1. The RCDs of the groups take the phase of their first group.
 * @param {object} [L] panelLayout()
 * @returns {Map<string, 1|2|3>} id of the device → phase
 */
export function panelModPhases(L = panelLayout()) {
  const out = new Map();
  if (!panelIs3ph()) return out;
  const gp = groupPhases(groupStats(), true).ph;
  for (const m of S.x.panel.mods || []) if ((m.g || []).length) out.set(m.id, gp.get(m.g[0]) || 1);
  for (const c of panelCombRuns(L)) {
    if (c.ph !== 3) continue;
    for (const it of L.rowsL[c.ri].items)
      if (c.ids.includes(it.m.id)) out.set(it.m.id, (Math.round(it.x - c.x) % 3) + 1);
  }
  return out;
}
const MODCOL = k => kindOf(k).col || '#2b2f35';
/** Designations of the modules in the order of the panel: QF1, QF2…, QD1…, FV1… (the same ones as in the diagram). */
const panelDes = () => panelDesignations().byMod;
/** The plan of the last front drawing (`pfPlan`): the drawing may widen the gaps of the panel, the drag of a device maps back by it. */
let PFP = null;
/**
 * The front drawing of the panel (the «Сборка» tab and the inserted drawing of a sheet), mm of the panel; the gaps between the rows and
 * the side channels grow when the wires need more lanes (`pfPlan`): the devices keep their widths. Devices — front view with the maker's
 * name and colours (`moduleSvg`), DIN rails with the end stops, comb buses with «1P» / «2P» / «3P», the input terminal block, wires by
 * phase with the marker sleeves (`pfWiresSvg`).
 * @param {string|null} selId the selected device
 * @returns {string} SVG
 */
export function panelSvgMM(selId) {
  const L = panelLayout();
  const des = panelDes();
  const FP = pfPlan(L);
  PFP = FP;
  const pad = 34,
    rails = L.rowsL.filter(R => !R.bar),
    W = FP.Wd,
    H = FP.Hd,
    dx = FP.dx;
  const vb = [-pad, -pad, W + 2 * pad + 40, H + 2 * pad + 40];
  const stripG = (it, X, Y) =>
    `<g data-mi="${esc(it.m.id)}" style="cursor:grab"><title>${esc(kindOf(it.m.k).n + ' — ' + modArt(it.m, S.x.panel.mods))}</title>${stripSvg(it.s, X, Y, it.m.id === selId, it.u)}</g>`;
  let s = `<svg id="pnSvg" viewBox="${vb.join(' ')}" role="img" aria-label="Сборка щита: аппараты, провода и бирки" font-family="Arial, Helvetica, sans-serif">`;
  if (L.fl)
    s += `<rect x="${Number((W - L.frame.W - (W - L.W)) / 2)}" y="${Number((H - L.frame.H - (H - L.H)) / 2)}" width="${Number(L.frame.W + W - L.W)}" height="${Number(L.frame.H + H - L.H)}" rx="6" fill="#d9dde1" stroke="#8b939d" stroke-width="1"/>`;
  s += `<rect x="0" y="0" width="${Number(W)}" height="${Number(H)}" rx="5" fill="#f4f5f6" stroke="#5d656f" stroke-width="1.4"/><rect x="9" y="9" width="${Number(W - 18)}" height="${Number(H - 18)}" rx="2" fill="#ffffff" stroke="#c9ced3" stroke-width="0.6"/>`;
  const xa = L.x0 + dx,
    xb = L.x0 + L.per * MOD_W + dx,
    ups = panelOn();
  const runs = panelCombRuns(L);
  // cable ducts between the rows (the gutters with the bundles)
  rails.forEach((R, i) => {
    if (!rails[i + 1]) return;
    if (!panelDuct()) return;
    const y1 = FP.rowY[i] + 45 + 3,
      y2 = FP.rowY[i + 1] - FP.top[i + 1] - 3;
    if (y2 - y1 > 4)
      s += `<rect x="${Number(xa - 10)}" y="${Number(y1)}" width="${Number(xb - xa + 20)}" height="${Number(y2 - y1)}" rx="1.5" fill="#eef0f2" stroke="#d3d7dc" stroke-width="0.4"/>`;
  });
  rails.forEach((R, i) => {
    const Ry = FP.rowY[i];
    const x1 = xa - 12,
      x2 = xb + 12;
    // the DIN rail
    s += `<rect x="${Number(x1)}" y="${Number(Ry - 17.5)}" width="${Number(x2 - x1)}" height="35" fill="#b9bfc6" stroke="#8b939d" stroke-width="0.4"/><rect x="${Number(x1)}" y="${Number(Ry - 12.5)}" width="${Number(x2 - x1)}" height="25" fill="#c9ced4"/>`;
    for (let x = x1 + 6; x < x2 - 6; x += 12.5)
      s += `<rect x="${Number(x)}" y="${Number(Ry - 2.5)}" width="7" height="5" rx="2.5" fill="#9aa1a9"/>`;
    s += `<text x="${Number(W + 8)}" y="${Number(Ry + 4)}" font-size="10" font-weight="600" fill="${R.over ? '#d23c3c' : '#5d656f'}">ряд ${Number(i + 1)}</text><text x="${Number(W + 8)}" y="${Number(Ry + 16)}" font-size="9" fill="${R.over ? '#d23c3c' : '#5d656f'}">${fmtNum(R.used, R.used % 1 ? 1 : 0)}/${Number(L.per)} мод.</text>`;
    if (R.over)
      s += `<rect x="${Number(x1 - 3)}" y="${Number(Ry - 50)}" width="${Number(x2 - x1 + 6)}" height="100" fill="none" stroke="#d23c3c" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    // the end stops of the rail at both ends of the devices
    const its = R.items.filter(it => !dinRole(it.m.k, 'blank') || R.items.length === 1);
    if (its.length) {
      const sa = xa + its[0].x * MOD_W,
        sb = xa + (its[its.length - 1].x + its[its.length - 1].w) * MOD_W;
      for (const xs of [sa - 7.5, sb + 0.5])
        s += `<g class="pnstop"><rect x="${Number(xs)}" y="${Number(Ry - 16)}" width="7" height="32" rx="1.2" fill="#f2c230" stroke="#9c7a12" stroke-width="0.5"/><circle cx="${Number(xs + 3.5)}" cy="${Number(Ry)}" r="2.2" fill="#d9a514" stroke="#6b540c" stroke-width="0.4"/><circle cx="${Number(xs + 3.5)}" cy="${Number(Ry)}" r="0.9" fill="#6b540c"/></g>`;
    }
    for (const it of R.items) {
      if (it.s) {
        s += stripG(it, xa + it.x * MOD_W, Ry);
        continue;
      }
      const m = it.m,
        X = xa + it.x * MOD_W,
        Y = Ry - MOD_H / 2,
        w = it.w * MOD_W;
      const on = m.id === selId;
      const grp = m.g && m.g.length ? 'гр. ' + m.g.join(', ') : m === panelMain() ? 'ввод' : '';
      s +=
        `<g data-mi="${esc(m.id)}" style="cursor:grab"><title>${esc(((des.get(m.id) || '') + ' ' + kindOf(m.k).n + ' ' + (m.r || '') + (m.label ? ' — ' + m.label : '')).trim())}</title>` +
        moduleSvg(m, m.k, X, Y, w, MODCOL(m.k), on, des.get(m.id) || '', grp, ups.has(m.id)) +
        '</g>';
    }
    // the comb bus over every run of breakers (panelCombRuns): a strip with the number of poles, the teeth (none at the poles N under the
    // comb N); the blue comb N above it (TASK-ph1)
    for (const c of runs.filter(q => q.ri === i)) {
      const its = R.items.filter(it => c.ids.includes(it.m.id));
      const a = xa + c.x * MOD_W,
        b = a + c.w * MOD_W;
      const np = new Set(its.map(it => (nPole(it.m.k) ? 1 : modPoles(it.m.k, it.w))));
      const pl = c.ph === 3 ? 3 : np.size === 1 ? [...np][0] : 0;
      const nset = c.nx.map(x => xa + x * MOD_W);
      const xs = its.flatMap(it => {
        const n = modPoles(it.m.k, it.w),
          pw = (it.w * MOD_W) / n,
          X = xa + it.x * MOD_W;
        return Array.from({ length: n }, (_, k) => X + pw * (k + 0.5)).filter(
          x => !nset.some(q => Math.abs(q - x) < 0.5)
        );
      });
      s += `<g class="pncomb"><rect x="${Number(a + 0.6)}" y="${Number(Ry - 45 - 4.4)}" width="${Number(b - a - 1.2)}" height="3.8" rx="0.8" fill="#fbfbf8" stroke="#6f7780" stroke-width="0.4"/>`;
      for (const xc of xs)
        s += `<line x1="${Number(xc)}" y1="${Number(Ry - 45 - 0.6)}" x2="${Number(xc)}" y2="${Number(Ry - 45 + 2.5)}" stroke="#6f7780" stroke-width="0.8"/>`;
      if (pl)
        s += `<text x="${Number(a + 1.6)}" y="${Number(Ry - 45 - 1.4)}" font-size="2.8" font-weight="700" fill="#2b2f35">${Number(pl)}P</text>`;
      s += '</g>';
      if (nset.length) s += combNSvg(a, b, nset, Ry - 45 - 4.4 - PF_COMBN, Ry - 45 + 2.5);
    }
  });
  // the open bars N / PE on the back of the box
  L.rowsL.forEach((R, i) => {
    if (R.bar) for (const it of R.items) s += stripG(it, xa + it.x * MOD_W, FP.rowY[i]);
  });
  s += pfWiresSvg(FP, PW.sel) + entriesSvg(L, FP.dx, H);
  // the feed-in terminals on the combs (over the wires: the wire enters the terminal from above)
  for (const f of feedInPoints(L)) {
    const Ry = FP.rowY[f.row];
    const yb = Ry - 45 - 4.4 - (f.onN ? PF_COMBN : 0);
    s += feedInSvg(f.x + dx, yb, f.onN ? 'N' : 'L' + (f.ph || 1));
  }
  if (FP.input)
    s += `<g class="pnin" pointer-events="none"><rect x="${Number(FP.input.x1)}" y="${Number(FP.input.y1)}" width="${Number(FP.input.x2 - FP.input.x1)}" height="${Number(FP.input.y2 - FP.input.y1)}" rx="1" fill="#ffffff" stroke="#3a4049" stroke-width="0.6"/><text x="${Number((FP.input.x1 + FP.input.x2) / 2)}" y="${Number(FP.input.y1 + 7.2)}" font-size="4.2" text-anchor="middle" fill="#1f2328">Ввод</text></g>`;
  if (PW.mode) s += termsSvg(L, PW.pick, FP.map);
  const sb = 100;
  const str = FP.Hd > L.H + 0.5 || FP.Wd > L.W + 0.5;
  s += `<g transform="translate(0,${Number(H + 24)})"><rect x="0" y="0" width="${Number(sb)}" height="4" fill="#5d656f"/><text x="${Number(sb + 6)}" y="5" font-size="10" fill="#3a4049">100 мм</text><text x="${Number(W)}" y="5" font-size="10" fill="#3a4049" text-anchor="end">${Number(L.W)}×${Number(L.H)}×${Number(L.D)} мм${L.fl ? ` · ниша ${Number(L.niche.W)}×${Number(L.niche.H)}×${Number(L.niche.D)}` : ''}</text>${str ? `<text x="0" y="18" font-size="8" fill="#5d656f">аппараты в масштабе; промежутки для проводов на схеме раздвинуты</text>` : ''}</g>`;
  return s + '</svg>';
}
let PSEL = null;
/** The groups of the choice that are unfolded (their numbers). */
const PGR = new Set([0]);
/** Drawing wires by hand in the assembly: the mode, the first terminal picked, the colour, the selected wire. */
const PW = { mode: false, pick: null, c: 'L1', sel: null };
/** The devices to choose from by the groups of `din-kinds.js`: [name of the group, records]. */
const paletteGroups = () => DIN_GROUPS.map(([g, n]) => [n, DIN_KINDS.filter(q => q.g === g && !q.hid)]);
/** Choice of the comb bus per row (rows that have a run of breakers): «авто» (by the poles of the run, `combPhases`), 1P or 3P. */
function combRowsHTML(L) {
  const runs = panelCombRuns(L);
  const rows = [...new Set(runs.map(c => c.ri))];
  if (!rows.length) return '';
  const ch = S.x.panel.comb || {};
  return (
    '<div class="sech mep-mt10">Шина-гребёнка по рядам</div>' +
    rows
      .map(ri => {
        const auto = combPhases(runs.filter(c => c.ri === ri).flatMap(c => c.ks));
        const opts = [
          ['', `авто (${auto}P)`],
          ['1p', '1P — одна фаза'],
          ['3p', '3P — фазы L1, L2, L3 по очереди']
        ];
        return `<label class="fl mep-fl">Ряд ${escNum(ri + 1)} <select data-comb="${escNum(ri)}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${(ch[ri] || '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
      })
      .join('')
  );
}
/**
 * The phases of the groups in the assembly (TASK-ph1): with a three-phase input — the load of L1, L2, L3, the imbalance (without a
 * judgement: the knowledge base has no norm for it), how many groups are set by hand; the choice «Ввод на гребёнку» (a wire to the first
 * breaker or the feed-in terminal on the comb) and the blue comb N.
 * @returns {string} HTML
 */
function phasesHTML() {
  const P_ = S.x.panel;
  const L = panelLayout();
  const runs = panelCombRuns(L);
  let s = '';
  if (panelIs3ph()) {
    const GP = groupPhases(groupStats(), true);
    s += `<div class="sech mep-mt10">Фазы групп</div><p class="hint" id="pnPhases">L1 ${fmtNum(GP.load[0] / 1000, 2)} · L2 ${fmtNum(GP.load[1] / 1000, 2)} · L3 ${fmtNum(GP.load[2] / 1000, 2)} кВт; перекос ${Math.round(GP.skew)} % ((макс − мин) / макс). Распределение автоматическое по мощности${GP.man.size ? `, вручную — ${GP.man.size} ${plural(GP.man.size, 'группа', 'группы', 'групп')}` : ''}; фазу группы меняют у аппарата или в таблице групп.</p>`;
  }
  s += `<label class="fl mep-fl">Клеммы N и PE <select id="pnBars">${Object.entries(STRIP_TYPES)
    .map(([k, n]) => `<option value="${esc(k)}" ${stripType() === k ? 'selected' : ''}>${esc(n)}</option>`)
    .join('')}</select></label>`;
  const up = linesUp(),
    sv = P_.lineSide || '',
    rv = P_.stripRow || '',
    opts = (v, a, t, b) =>
      [
        ['', v ? 'авто' : `авто (${a})`],
        ['t', t],
        ['b', b]
      ]
        .map(([k, n]) => `<option value="${esc(k)}" ${v === k ? 'selected' : ''}>${esc(n)}</option>`)
        .join('');
  s +=
    '<label class="fl mep-fl">Кабели входят <select id="pnSide">' +
    opts(sv, up ? 'сверху' : 'снизу', 'сверху', 'снизу') +
    '</select></label>';
  if (L.rows > 1 && stripType() !== 'open')
    s +=
      '<label class="fl mep-fl">Ряд клемм N и PE <select id="pnStripRow">' +
      opts(rv, up ? 'верхний' : 'нижний', 'верхний', 'нижний') +
      '</select></label>';
  if (L.rows > 1)
    s += `<label class="fl mep-fl">Кабель-канал между рядами <select id="pnDuct"><option value="0" ${panelDuct() ? '' : 'selected'}>нет</option><option value="1" ${panelDuct() ? 'selected' : ''}>есть</option></select></label>`;
  if (runs.length)
    s += `<label class="fl mep-fl">Ввод на гребёнку <select id="pnFeed"><option value="wire" ${P_.feedIn === 'clamp' ? '' : 'selected'}>провод к первому автомату</option><option value="clamp" ${P_.feedIn === 'clamp' ? 'selected' : ''}>клемма Feed-in</option></select></label>`;
  if (runs.some(c => c.nx.length) || P_.combN === false)
    s += `<label class="fl mep-fl"><input type="checkbox" id="pnCombN" ${P_.combN === false ? '' : 'checked'}>Гребёнка N (синяя) над аппаратами 1P+N</label>`;
  return s;
}
/** The position of the lever of a device in its editor: «авто» — up when the device is in use (`panelOn`), or chosen by hand. */
function modPosHTML(m) {
  const M = (dinModelOf(m.k, modW(m)) || { meta: {} }).meta;
  if (!M.lever) return '';
  const auto = panelOn(panelWires()).has(m.id) ? 'вкл' : 'выкл',
    opt = (v, t) => `<option value="${esc(v)}" ${(m.pos || '') === v ? 'selected' : ''}>${esc(t)}</option>`;
  return (
    '<label>Положение<select data-pe="pos">' +
    opt('', m.pos ? 'авто' : 'авто (' + auto + ')') +
    opt('on', 'вкл') +
    opt('off', 'выкл') +
    '</select></label>'
  );
}
/**
 * The phase of the groups of a device in its editor (three-phase input only): «авто (Lx)» / L1 / L2 / L3; under a 3P comb the phase is
 * the one of the tooth, shown as a hint.
 * @param {object} m device of the panel
 * @returns {string} HTML
 */
function modPhaseHTML(m) {
  return phaseOfMod(m) + modPosHTML(m);
}
/** The choice of the phase (three-phase input only). */
function phaseOfMod(m) {
  if (!panelIs3ph() || !(m.g || []).length) return '';
  const n = m.g[0],
    gr = S.elec.groups.find(g => g.n === n);
  if (!gr) return '';
  const GP = groupPhases(groupStats(), true);
  const cur = +gr.ph >= 1 && +gr.ph <= 3 ? +gr.ph : 0;
  const auto = GP.ph.get(n) || 1;
  const real = panelModPhases().get(m.id);
  const opts = [
    [0, `авто (L${cur ? '?' : auto})`],
    [1, 'L1'],
    [2, 'L2'],
    [3, 'L3']
  ];
  if (cur) opts[0][1] = 'авто';
  return `<label>Фаза группы ${escNum(n)}<select data-gph="${escNum(n)}">${opts.map(([v, t]) => `<option value="${escNum(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>${real && real !== (cur || auto) ? `<p class="hint warn">Аппарат стоит на зубе L${escNum(real)} гребёнки 3P.</p>` : ''}`;
}
function renderPanelAsm(el) {
  const P_ = S.x.panel;
  P_.mount = P_.mount || 'surface';
  P_.door = P_.door || 'open';
  const L = panelLayout();
  const sel = P_.mods.find(m => m.id === PSEL);
  const sz = panelSize();
  const over = L.rowsL.map((R, i) => (R.over ? i + 1 : 0)).filter(Boolean);
  const pd = S.ents.filter(e => e.type === 'dev' && e.kind === 'panel');
  const ck = (id, k, t) =>
    `<label class="fl mep-fl"><input type="checkbox" id="${id}" ${P_.head[k] ? 'checked' : ''}>${t}</label>`;
  el.innerHTML = `<p class="hint">Аппараты в масштабе 1:1 по модулю 17,5 мм (промежутки между рядами и боковые каналы для проводов на схеме раздвигаются): перетаскивайте аппараты мышью между местами и рядами, щёлкните — чтобы изменить. Палитра слева добавляет аппарат в выбранный ряд. Та же модель стоит в сцене у устройства «Щит»${pd.length ? '' : ' (сейчас в проекте его нет — поставьте инструментом «Щит» в разделе Инженерия)'}. Размеры корпусов — по чертежам образцов.</p>
  <div class="kpis"><div class="kpi"><b>${fmtNum(sz.used, 1)}</b><span>модулей занято</span></div><div class="kpi"><b>${escNum(L.box)}</b><span>модулей в корпусе</span></div><div class="kpi"><b>${[L.W, L.H, L.D].map(v => fmtNum(v, v % 1 ? 1 : 0)).join('×')}</b><span>${esc(boxArt(L.rec))}, мм</span></div><div class="kpi"><b class="${over.length ? 'bad' : ''}">${over.length ? 'ряд ' + over.join(', ') : 'нет'}</b><span>перегрузка рядов</span></div></div>
  <div class="btnrow mep-row"><label class="fl mep-fl">Тип <select id="pnMount">${Object.entries(PMOUNT)
    .map(([k, v]) => `<option value="${k}" ${P_.mount === k ? 'selected' : ''}>${v}</option>`)
    .join('')}</select></label>
   <label class="fl mep-fl">Корпус <select id="pnBox"><option value="0">авто</option>${boxesOf(P_.mount)
     .map(
       ({ meta: b }) =>
         `<option value="${escNum(b.mod)}" ${P_.box && L.box === b.mod ? 'selected' : ''}>${escNum(b.mod)} мод. (${escNum(b.rows)}×${escNum(b.per)}${b.cap > b.per ? ' + ' + escNum(b.cap - b.per) : ''})</option>`
     )
     .join('')}</select></label>
   <label class="fl mep-fl">В сцене <select id="pnDoor">${Object.entries(PDOOR)
     .map(([k, v]) => `<option value="${k}" ${P_.door === k ? 'selected' : ''}>${v}</option>`)
     .join('')}</select></label></div>
  <div class="pnwrap"><div class="pnpal">${paletteGroups()
    .map(
      ([g, L_], i) =>
        `<details class="pngr" data-pg="${Number(i)}" ${PGR.has(i) ? 'open' : ''}><summary class="sech">${esc(g)}</summary>` +
        L_.map(
          q =>
            `<button class="btn" data-pa="${esc(q.k)}" title="${esc(`${q.n} — ${dinArt(q)}, ${fmtNum(q.w, 1)} мод.`)}"><span class="mw" style="width:${Number(Math.min(q.w, 7) * 9)}px;background:${esc(q.col || '#2b2f35')}"></span>${esc(q.n)}</button>`
        ).join('') +
        '</details>'
    )
    .join('')}</div>
   <div class="pnsvg">${panelSvgMM(PSEL)}</div>
   <div class="pnedit">${
     sel
       ? `<div class="sech">Аппарат</div><div class="form mep-form1"><label>Тип<select data-pe="k">${DIN_GROUPS.map(
           ([g, n]) =>
             `<optgroup label="${esc(n)}">${DIN_KINDS.filter(q => q.g === g && (!q.hid || q.k === sel.k))
               .map(q => `<option value="${esc(q.k)}" ${q.k === sel.k ? 'selected' : ''}>${esc(q.n)}</option>`)
               .join('')}</optgroup>`
         ).join(
           ''
         )}</select></label><label>Номинал<input data-pe="r" value="${esc(sel.r || '')}" list="pnRv"></label><datalist id="pnRv">${(kindOf(sel.k).rv || []).map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist><label>Артикул (внутренний)<input value="${esc(modArt(sel, P_.mods))}" readonly></label>${
           kindOf(sel.k).wv
             ? `<label>Ширина, модулей<select data-pe="wd">${kindOf(sel.k)
                 .wv.map(
                   v =>
                     `<option value="${escNum(v)}" ${v === modW(sel) ? 'selected' : ''}>${escNum(v)}${v === kindOf(sel.k).w ? ' (типовая)' : ''}</option>`
                 )
                 .join('')}</select></label>`
             : ''
         }<label>Группы (через запятую)<input data-pe="g" value="${esc((sel.g || []).join(', '))}"></label>${modPhaseHTML(sel)}<label>Подпись<input data-pe="label" value="${esc(sel.label || '')}"></label><label>Ряд<select data-pe="row">${L.rowsL
           .filter(R => !R.bar)
           .map(
             (_, i) =>
               `<option value="${i}" ${(sel.row ?? L.rowsL.findIndex(R => R.items.some(it => it.m === sel))) === i ? 'selected' : ''}>${i + 1}</option>`
           )
           .join('')}</select></label></div>
     ${dinSchemeSvg(sel.k)}<div class="btnrow"><button class="btn" id="pnL">◀</button><button class="btn" id="pnR">▶</button><button class="btn" id="pnDup">Копия</button><button class="btn" id="pnDel">Удалить</button></div>`
       : '<p class="hint">Выберите аппарат на щите. Перетаскивание — изменить место или ряд.</p>'
   }
     <div class="sech mep-mt8">Вводные аппараты <span class="hint">(пересоберут щит)</span></div><label class="fl mep-fl"><input type="checkbox" id="pnPh3" ${panelIs3ph() ? 'checked' : ''}>Трёхфазный ввод (3P+N)</label>${ck('pnRelay', 'relay', 'Реле напряжения')}${ck('pnUzoF', 'uzoF', 'УЗО 100 мА')}${ck('pnSurge', 'surge', 'УЗИП')}${ck('pnMeter', 'meter', 'Счётчик в щите')}
     <div class="btnrow"><button class="btn pri" id="pnAuto">Собрать заново по группам</button></div>
     ${phasesHTML()}
     ${combRowsHTML(L)}
     <div class="sech mep-mt10">Провода в щите</div>
     <label class="fl mep-fl"><input type="checkbox" id="pnAutoW" ${P_.autoW === false ? '' : 'checked'}>Разводка автоматически (по схеме щита)</label>
     <label class="fl">Цвет жилы<select id="pnWc">${Object.entries(PWNAME)
       .map(([k, v]) => `<option value="${k}" ${PW.c === k ? 'selected' : ''}>${v}</option>`)
       .join('')}</select></label>
     <div class="btnrow"><button class="btn ${PW.mode ? 'pri' : ''}" id="pnWire">${PW.mode ? 'Готово' : 'Нарисовать провод'}</button>${PW.sel != null ? '<button class="btn" id="pnWDel">Удалить провод</button>' : ''}</div>
     <p class="hint">${PW.mode ? (PW.pick ? 'Щёлкните второй зажим — провод проложится сам.' : 'Щёлкните зажим аппарата (кружок у винта) или клеммы N / PE. Свой провод — щелчок по нему, затем «Удалить».') : `Своих проводов: ${(P_.wires || []).length}. Автоматические — тонкие, свои — толще.`}</p>
     <label class="fl mep-fl"><input type="checkbox" id="pnCover" ${P_.cover === false ? '' : 'checked'}>Лицевая панель в 3D (сними, чтобы видеть провода)</label></div></div>`;
  const re = () => {
    changed();
    renderMEP();
  };
  const q = x => el.querySelector(x);
  q('#pnAuto').onclick = () => {
    pushUndo();
    buildPanel();
    PSEL = null;
    re();
  };
  for (const [id, k] of [
    ['pnPh3', 'ph3'],
    ['pnRelay', 'relay'],
    ['pnUzoF', 'uzoF'],
    ['pnSurge', 'surge'],
    ['pnMeter', 'meter']
  ])
    q('#' + id).onchange = ev => {
      pushUndo();
      P_.head[k] = ev.target.checked;
      buildPanel();
      re();
    };
  q('#pnBox').onchange = ev => {
    pushUndo();
    P_.box = +ev.target.value;
    re();
  };
  q('#pnMount').onchange = ev => {
    pushUndo();
    P_.mount = ev.target.value;
    re();
  };
  q('#pnDoor').onchange = ev => {
    pushUndo();
    P_.door = ev.target.value;
    re();
  };
  q('#pnAutoW').onchange = ev => {
    pushUndo();
    P_.autoW = ev.target.checked;
    re();
  };
  el.querySelectorAll('[data-comb]').forEach(
    sl =>
      (sl.onchange = () => {
        pushUndo();
        const c = (P_.comb = P_.comb || {});
        if (sl.value) c[sl.dataset.comb] = sl.value;
        else delete c[sl.dataset.comb];
        re();
      })
  );
  el.querySelectorAll('[data-gph]').forEach(
    sl =>
      (sl.onchange = () => {
        pushUndo();
        elecGroupPhase(+sl.dataset.gph, +sl.value || 0);
        re();
      })
  );
  q('#pnBars').onchange = ev => {
    pushUndo();
    P_.bars = ev.target.value;
    re();
  };
  for (const [id, k] of [
    ['#pnSide', 'lineSide'],
    ['#pnStripRow', 'stripRow']
  ])
    if (q(id))
      q(id).onchange = ev => {
        pushUndo();
        if (ev.target.value) P_[k] = ev.target.value;
        else delete P_[k];
        // the choice of the row is for the terminals that were moved by hand too
        if (k === 'stripRow') for (const m of P_.mods) if (dinRole(m.k, 'bus')) delete m.row;
        re();
      };
  if (q('#pnDuct'))
    q('#pnDuct').onchange = ev => {
      pushUndo();
      P_.duct = ev.target.value === '1';
      re();
    };
  if (q('#pnFeed'))
    q('#pnFeed').onchange = ev => {
      pushUndo();
      P_.feedIn = ev.target.value === 'clamp' ? 'clamp' : 'wire';
      re();
    };
  if (q('#pnCombN'))
    q('#pnCombN').onchange = ev => {
      pushUndo();
      P_.combN = ev.target.checked;
      re();
    };
  q('#pnCover').onchange = ev => {
    pushUndo();
    P_.cover = ev.target.checked;
    re();
  };
  q('#pnWc').onchange = ev => {
    PW.c = ev.target.value;
  };
  q('#pnWire').onclick = () => {
    PW.mode = !PW.mode;
    PW.pick = null;
    renderMEP();
  };
  if (q('#pnWDel'))
    q('#pnWDel').onclick = () => {
      pushUndo();
      P_.wires.splice(PW.sel, 1);
      PW.sel = null;
      re();
    };
  el.querySelectorAll('[data-term]').forEach(c =>
    c.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const k = c.dataset.term;
      if (!PW.pick) PW.pick = k;
      else if (PW.pick !== k) {
        pushUndo();
        (P_.wires = P_.wires || []).push({ a: PW.pick, b: k, c: PW.c });
        PW.pick = null;
        changed();
      }
      renderMEP();
    })
  );
  el.querySelectorAll('[data-wi]').forEach(pth =>
    pth.addEventListener('pointerdown', ev => {
      ev.stopPropagation();
      PW.sel = +pth.dataset.wi;
      renderMEP();
    })
  );
  el.querySelectorAll('[data-pa]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        freezeRows();
        const k = b.dataset.pa;
        const Lr = panelLayout();
        let ri = sel ? (sel.row ?? 0) : Lr.rowsL.findIndex(R => !R.bar && R.used + kindOf(k).w <= Lr.per);
        if (ri < 0) ri = Lr.rows - 1;
        const m = { id: uid(), k, r: kindOf(k).r, g: [], label: '', row: ri };
        if (sel) P_.mods.splice(P_.mods.indexOf(sel) + 1, 0, m);
        else {
          const last = Lr.rowsL[ri].items.slice(-1)[0];
          if (last) P_.mods.splice(P_.mods.indexOf(last.m) + 1, 0, m);
          else P_.mods.push(m);
        }
        P_.auto = false;
        PSEL = m.id;
        re();
      })
  );
  if (sel) {
    el.querySelectorAll('[data-pe]').forEach(
      inp =>
        (inp.onchange = () => {
          pushUndo();
          const k = inp.dataset.pe;
          if (k === 'g')
            sel.g = inp.value
              .split(/[,\s]+/)
              .map(Number)
              .filter(x => x > 0);
          else if (k === 'row') {
            freezeRows();
            sel.row = +inp.value;
          } else if (k === 'wd') {
            freezeRows();
            sel.wd = +inp.value;
            const rw = kindOf(sel.k).rw;
            if (rw && Object.values(rw).includes(sel.r)) sel.r = rw[sel.wd] || sel.r;
          } else sel[k] = inp.value;
          if (k === 'k') {
            sel.r = kindOf(sel.k).r;
            delete sel.wd;
          }
          P_.auto = false;
          re();
        })
    );
    const nb = d => {
      freezeRows();
      if (sel.row == null)
        sel.row = Math.max(
          0,
          panelLayout().rowsL.findIndex(R => !R.bar && R.items.some(it => it.m === sel))
        );
      const L2 = panelLayout();
      const R = L2.rowsL[sel.row];
      const i = R.items.findIndex(it => it.m === sel);
      const j = i + d;
      if (j < 0 || j >= R.items.length) return;
      const a = P_.mods.indexOf(sel),
        b = P_.mods.indexOf(R.items[j].m);
      P_.mods[a] = R.items[j].m;
      P_.mods[b] = sel;
    };
    q('#pnL').onclick = () => {
      pushUndo();
      nb(-1);
      P_.auto = false;
      re();
    };
    q('#pnR').onclick = () => {
      pushUndo();
      nb(1);
      P_.auto = false;
      re();
    };
    q('#pnDel').onclick = () => {
      pushUndo();
      P_.mods.splice(P_.mods.indexOf(sel), 1);
      PSEL = null;
      P_.auto = false;
      re();
    };
    q('#pnDup').onclick = () => {
      pushUndo();
      freezeRows();
      const m = { ...JSON.parse(JSON.stringify(sel)), id: uid() };
      P_.mods.splice(P_.mods.indexOf(sel) + 1, 0, m);
      PSEL = m.id;
      P_.auto = false;
      re();
    };
  }
  el.querySelectorAll('[data-pg]').forEach(
    d =>
      (d.ontoggle = () => {
        if (d.open) PGR.add(+d.dataset.pg);
        else PGR.delete(+d.dataset.pg);
      })
  );
  const svg = q('#pnSvg');
  const pt = ev => {
    const p = svg.createSVGPoint();
    p.x = ev.clientX;
    p.y = ev.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  };
  svg.querySelectorAll('[data-mi]').forEach(g =>
    g.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      const id = g.dataset.mi;
      const s0 = pt(ev);
      let moved = false;
      try {
        g.setPointerCapture(ev.pointerId);
      } catch (_) {}
      const mv = e2 => {
        const p = pt(e2);
        const dx = p.x - s0.x,
          dy = p.y - s0.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        g.setAttribute('transform', `translate(${dx},${dy})`);
        g.style.opacity = 0.75;
      };
      const up = e2 => {
        g.removeEventListener('pointermove', mv);
        g.removeEventListener('pointerup', up);
        if (!moved) {
          PSEL = id;
          renderMEP();
          return;
        }
        const p = pt(e2);
        pushUndo();
        freezeRows();
        const m = P_.mods.find(x => x.id === id);
        const Ld = panelLayout();
        let ri = 0,
          bd = 1e9;
        Ld.rowsL.forEach((R, i) => {
          if (R.bar) return;
          const d = Math.abs((PFP && PFP.rowY[i] != null ? PFP.rowY[i] : R.y) - p.y);
          if (d < bd) {
            bd = d;
            ri = i;
          }
        });
        const slot = (p.x - Ld.x0 - (PFP ? PFP.dx : 0)) / MOD_W;
        P_.mods.splice(P_.mods.indexOf(m), 1);
        m.row = ri;
        const L2 = panelLayout();
        const tg = L2.rowsL[ri].items.find(it => it.x + it.w / 2 > slot);
        if (tg) P_.mods.splice(P_.mods.indexOf(tg.m), 0, m);
        else {
          const li = L2.rowsL[ri].items.slice(-1)[0];
          if (li) P_.mods.splice(P_.mods.indexOf(li.m) + 1, 0, m);
          else P_.mods.push(m);
        }
        P_.auto = false;
        PSEL = id;
        changed();
        renderMEP();
      };
      g.addEventListener('pointermove', mv);
      g.addEventListener('pointerup', up);
    })
  );
}

/* ---------- the panel tab: assembly, 3D, single-line diagram, checks, list of devices ---------- */
let PTAB = 'asm';
const PTABS = [
  ['asm', 'Сборка'],
  ['3d', '3D'],
  ['scheme', 'Однолинейная схема'],
  ['checks', 'Проверки'],
  ['list', 'Ведомость аппаратов']
];
/** Draws the «Щит» tab into `el`: the second row of tabs (.wtabs.sub) and the chosen section (assembly, 3D, scheme, checks, list). */
export function renderPanelTab(el) {
  const P_ = S.x.panel;
  if (!P_.mods.length) buildPanel();
  const ck = panelChecks();
  const nb = ck.filter(c => c.lvl === 'bad').length,
    nw = ck.filter(c => c.lvl === 'warn').length;
  el.innerHTML = `<div class="wtabs sub" role="tablist" aria-label="Разделы щита">${PTABS.map(
    ([k, n]) =>
      `<button type="button" class="${PTAB === k ? 'on' : ''}" data-ptab="${k}" role="tab" aria-selected="${PTAB === k}">${n}${k === 'checks' && nb + nw ? ` <span class="pnbadge ${nb ? 'bad' : 'warn'}">${nb + nw}</span>` : ''}</button>`
  ).join('')}</div><div class="pnbody"></div>`;
  el.querySelectorAll('[data-ptab]').forEach(
    b =>
      (b.onclick = () => {
        PTAB = b.dataset.ptab;
        renderPanelTab(el);
      })
  );
  const body = el.querySelector('.pnbody');
  if (PTAB === 'asm') renderPanelAsm(body);
  else if (PTAB === '3d') renderPanel3D(body);
  else if (PTAB === 'scheme')
    body.innerHTML = `<p class="hint">Однолинейная схема по группам проекта — та же, что ставится на лист «Схемы». Номиналы и кабели берутся из групп (Электрика → Группы) и сборки щита.</p><div class="pnsch">${elecSchemeSvg().svg}</div>`;
  else if (PTAB === 'checks') {
    body.innerHTML = checksHTML(ck);
    body.querySelectorAll('[data-pfix]').forEach(
      b =>
        (b.onclick = () => {
          const [i, k] = b.dataset.pfix.split(',').map(Number);
          ck[i].acts[k].run();
          renderMEP();
        })
    );
  } else body.innerHTML = listHTML();
}
/**
 * Does the wall hold the box of a panel set into it: the niche and 15 mm of the wall behind it. '' — it does, or the panel is not in a wall.
 * @param {object} [e] the device «Щит»
 * @returns {string} the remark
 */
function panelWallCheck(e = S.ents.find(q => q.type === 'dev' && q.kind === 'panel')) {
  const w = e && e.host != null ? byId(e.host) : null;
  if (!w || !w.th) return '';
  const D = panelDims(e);
  return D.fl && D.niche.D + 15 > w.th
    ? `Щит ${boxArt(D.rec)} не помещается в стену: ниша ${D.niche.W}×${D.niche.H}, глубина ${D.niche.D} мм, стена ${Math.round(w.th)} мм`
    : '';
}
/**
 * The ways out of an overfull row: to move its last device to a row with enough room, to take the next larger enclosure of the same mounting. Nothing is thrown out by itself.
 * @param {object} L panelLayout()
 * @returns {{l: string, t: string, run: function(): void}[]}
 */
function panelFitActs(L = panelLayout()) {
  const P_ = S.x.panel,
    acts = [],
    ri = L.rowsL.findIndex(R => R.over);
  if (ri < 0) return acts;
  const last = L.rowsL[ri].items[L.rowsL[ri].items.length - 1],
    to = L.rowsL.findIndex((R, i) => i !== ri && !R.bar && R.used + last.w <= L.per);
  if (to >= 0)
    acts.push({
      l: `Перенести в ряд ${to + 1}`,
      t: `${kindOf(last.m.k).n} — в конец ряда ${to + 1}`,
      run: () => {
        pushUndo();
        freezeRows();
        last.m.row = to;
        P_.mods.splice(P_.mods.indexOf(last.m), 1);
        const end = P_.mods.filter(m => m.row === to).pop();
        P_.mods.splice(end ? P_.mods.indexOf(end) + 1 : P_.mods.length, 0, last.m);
        P_.auto = false;
        changed();
      }
    });
  const up = boxesOf(P_.mount || 'surface').find(r => r.meta.mod > L.box && r.meta.mod >= panelSize().used);
  if (up)
    acts.push({
      l: `Корпус ${boxArt(up)}`,
      t: `Взять корпус на ${up.meta.mod} ${plural(up.meta.mod, 'модуль', 'модуля', 'модулей')}, аппараты разложить по рядам заново`,
      run: () => {
        pushUndo();
        P_.box = up.meta.mod;
        for (const m of P_.mods) delete m.row;
        changed();
      }
    });
  return acts;
}
/** Tells how many modules the terminals N and PE lack and what may be done; nothing is changed by itself. */
function stripsShort(L) {
  const P_ = S.x.panel,
    type = stripType(),
    names = [...new Set(L.unplaced.map(m => stripRole(m.k)))].sort().join(' и '),
    acts = [];
  const set = (l, t, run) =>
    acts.push({
      l,
      t,
      run: () => {
        pushUndo();
        run();
        changed();
      }
    });
  for (const k of ['open', 'quick', 'row'])
    if (k !== type && layoutFits(L.rec, k)) set(STRIP_TYPES[k], 'Аппараты останутся на местах', () => (P_.bars = k));
  const big = (type_, anew) =>
      boxesOf(P_.mount || 'surface').find(r => r.meta.mod > L.box && layoutFits(r, type_, anew)),
    up = big(type, true);
  if (up)
    set(
      `Щит больше: ${boxArt(up)}`,
      `Корпус на ${up.meta.mod} ${plural(up.meta.mod, 'модуль', 'модуля', 'модулей')}, аппараты разложить по рядам заново`,
      () => {
        P_.box = up.meta.mod;
        for (const m of P_.mods) delete m.row;
      }
    );
  const sum = L.unplaced.reduce((a, m) => a + stripModules(m, type), 0),
    room = Math.max(0, ...L.rowsL.filter(R => !R.bar).map(R => L.per - R.used)),
    lack = Math.ceil(2 * (sum - room)) / 2;
  return {
    lvl: 'bad',
    t:
      type === 'open'
        ? `Открытые шины ${names} не помещаются под последним рядом щита на ${L.box}`
        : `Клеммы ${names}: не хватает ${String(lack).replace('.', ',')} ${lack % 1 ? 'модуля' : plural(lack, 'модуля', 'модулей', 'модулей')} в щите на ${L.box}`,
    d: `Клеммы не поставлены и на щите не показаны, линии остаются подключёнными, в спецификацию клеммы входят.${acts.length ? ' Выберите решение:' : ' Освободите место в ряду или разделите щит на два.'}`,
    acts
  };
}
/** The checks of the panel: what is wrong, why and what to do (with the rule it comes from). */
function panelChecks() {
  const P_ = S.x.panel,
    L = panelLayout(),
    sz = panelSize();
  const out = [];
  const put = (lvl, t, d) => out.push({ lvl, t, d });
  const over = L.rowsL.map((R, i) => (R.over ? i + 1 : 0)).filter(Boolean);
  if (over.length) {
    out.push({
      lvl: 'bad',
      t: `Ряд ${over.join(', ')}: аппараты не помещаются на DIN-рейку`,
      d: `В ряду ${L.per} ${plural(L.per, 'модуль', 'модуля', 'модулей')}. Перенесите аппараты в другой ряд или возьмите корпус больше.`,
      acts: panelFitActs(L)
    });
  } else
    put(
      'ok',
      'Аппараты помещаются в ряды',
      `${sz.used} ${plural(sz.used, 'модуль', 'модуля', 'модулей')} из ${L.box}.`
    );
  const free = L.box - sz.used;
  // (terminals that do not fit have a check of their own)
  if (free >= 0 && free < L.box * 0.2)
    put(
      'warn',
      `Резерв мест ${free} мод. — меньше 20 %`,
      'Для будущих линий принято оставлять не меньше 20 % мест (СП 256.1325800, п. 13.2). Возьмите корпус на ступень больше.'
    );
  else if (free >= 0)
    put(
      'ok',
      `Резерв мест ${free} мод. (${Math.round((100 * free) / L.box)} %)`,
      'Не меньше 20 % — для будущих линий.'
    );
  out.push(...entryChecks());
  // the phases of the groups (TASK-ph1): the imbalance shown without a judgement (no norm in the knowledge base), a breaker on a tooth
  // of a 3P comb that is not the phase chosen for its group
  if (panelIs3ph()) {
    const GP = groupPhases(groupStats(), true);
    const kw = w => fmtNum(w / 1000, 2);
    put(
      'info',
      `Нагрузка фаз: L1 ${kw(GP.load[0])}, L2 ${kw(GP.load[1])}, L3 ${kw(GP.load[2])} кВт; перекос ${Math.round(GP.skew)} %`,
      'Перекос — (макс − мин) / макс по расчётной мощности групп. Группы распределены по фазам автоматически (крупные — первыми, на наименее загруженную фазу); фазу можно задать вручную у аппарата или в таблице групп. Нормы допустимого перекоса в базе знаний нет — оценка не даётся.'
    );
    const real = panelModPhases(L);
    for (const m of P_.mods) {
      const g = (m.g || [])[0],
        gr = g != null && S.elec.groups.find(x => x.n === g);
      if (!gr || !real.has(m.id)) continue;
      const want = GP.ph.get(g) || 1;
      if (real.get(m.id) !== want)
        put(
          'warn',
          `Группа ${g}: назначена L${want}, а автомат стоит на зубе L${real.get(m.id)} гребёнки 3P`,
          'Переставьте автомат на место своей фазы, смените фазу группы или поставьте в ряду гребёнку 1P.'
        );
    }
  }
  const main = P_.mods.find(m => dinRole(m.k, 'main'));
  const grpA = S.elec.groups.map(g => brkA(String(g.brk)) || 0);
  const maxA = Math.max(0, ...grpA);
  const mainA = main ? brkA(String(main.r)) || 0 : 0;
  if (!main)
    put('bad', 'Нет вводного аппарата', 'Поставьте вводной автомат или выключатель нагрузки (палитра «Ввод и учёт»).');
  else if (mainA && maxA && mainA <= maxA)
    put(
      'warn',
      `Вводной ${main.r} не больше самого крупного группового (${maxA} А)`,
      'Для селективности вводной должен быть хотя бы на ступень больше любого группового: при КЗ в группе первым отключается групповой.'
    );
  else if (main) put('ok', `Вводной ${main.r}: выше групповых (до ${maxA} А)`, 'Селективность по номиналам соблюдена.');
  const st = groupStats();
  const IDOP = { 1.5: 17, 2.5: 25, 4: 35, 6: 42, 10: 60 };
  for (const g of S.elec.groups) {
    const b = String(g.brk);
    if (b === '—') continue;
    const A = brkA(b) || 0;
    const mm = cableMm(g.cable) || 0;
    const Id = IDOP[mm] || 0;
    if (A && Id && A > Id)
      put(
        'bad',
        `Гр. ${g.n} «${g.name}»: автомат ${A} А больше допустимого тока кабеля ${mm} мм² (${Id} А)`,
        'Автомат должен защищать кабель (ПУЭ 3.1.10, табл. 1.3.4): возьмите кабель толще или автомат меньше.'
      );
    const P = (st.get(g.n) || {}).P || 0;
    if (A && P / 230 > A)
      put(
        'warn',
        `Гр. ${g.n}: расчётный ток ${fmtNum(P / 230, 1)} А больше номинала автомата ${A} А`,
        'Разделите группу или увеличьте номинал вместе с сечением кабеля.'
      );
    const socket = S.ents.some(d => d.type === 'dev' && d.group === g.n && DEVK[d.kind] && DEVK[d.kind].f === 'socket');
    const rcd = /Диф|УЗО/i.test(b) || P_.mods.some(m => kindOf(m.k).look === 'rcd' && (m.g || []).includes(g.n));
    if (socket && !rcd)
      put(
        'warn',
        `Гр. ${g.n} «${g.name}»: розеточная линия без УЗО`,
        'Розеточные группы защищают УЗО 30 мА (ПУЭ 7.1.79). Поставьте дифавтомат или УЗО на группу.'
      );
  }
  for (const m of P_.mods.filter(m => dinRole(m.k, 'rcd'))) {
    const In = parseFloat(String(m.r)) || 40;
    const sumA = (m.g || []).reduce((a, n) => a + (brkA(String(groupOf(n).brk)) || 0), 0);
    const Ip = (m.g || []).reduce((a, n) => a + ((st.get(n) || {}).P || 0), 0) / 230;
    if (Ip > In)
      put(
        'bad',
        `УЗО ${m.r}: нагрузка групп ${fmtNum(Ip, 1)} А больше его номинала`,
        'Номинал УЗО — не меньше расчётного тока групп за ним. Возьмите УЗО больше или разделите группы.'
      );
    else if (sumA > In * 1.6)
      put(
        'warn',
        `УЗО ${m.r}: за ним автоматы на ${sumA} А`,
        'УЗО не защищено от перегрузки само: номинал УЗО — на ступень выше суммы с коэффициентом спроса или поставьте перед ним автомат.'
      );
  }
  if (!P_.mods.some(m => m.k === 'nbus') || !P_.mods.some(m => m.k === 'pebus'))
    put(
      'warn',
      'Нет клемм N и PE',
      'Нулевые и защитные проводники групп собирают на клеммах (ПУЭ 7.1.68 — PE и N раздельно). Добавьте «Клеммы N» и «Клеммы PE» из палитры «Шины и клеммы».'
    );
  else if (L.unplaced.length) out.push(stripsShort(L));
  else {
    const n = k => [...stripPlans().values()].filter(P => P.k === k).reduce((a, P) => a + P.places.length, 0);
    put(
      'ok',
      `Клеммы N и PE: ${STRIP_TYPES[stripType()].toLowerCase()}`,
      `Зажимов PE — ${n('pebus')}, N — ${n('nbus')}: каждому проводнику свой; N линий за разными УЗО не соединены.`
    );
  }
  // a device that reaches farther than the ordinary ones: its ends must stay clear of the cable ducts between the rows (and of the walls of the box)
  const CH = panelChannels(L),
    dHalf = panelDuct() ? DUCT_HALF : 0,
    [past, to] = panelDuct()
      ? ['за кабель-канал', 'до кабель-канала']
      : ['за середину промежутка между рядами', 'до неё'];
  L.rowsL.forEach((R, i) => {
    if (R.bar) return;
    for (const it of R.items) {
      if (it.s) continue;
      const rc = dinReach(it.m.k, it.w);
      const room = {
        up: i > 0 ? R.y - CH.ducts[i - 1] - dHalf : R.y - 12,
        down: i < L.rows - 1 ? CH.ducts[i] - dHalf - R.y : L.H - R.y - 12
      };
      const over = Math.max(rc.up - room.up, rc.down - room.down);
      if (over <= 0.5) continue;
      put(
        'warn',
        `${kindOf(it.m.k).n} (ряд ${i + 1}): аппарат выше обычного, выходит на ${Math.round(over)} мм ${past}`,
        'Поставьте его в крайний ряд или в корпус с большим шагом реек.'
      );
    }
  });
  const tall = P_.mods.filter(m => kindOf(m.k).tall);
  if (tall.length && P_.cover !== false)
    put(
      'warn',
      `${tall.map(m => kindOf(m.k).n).join(', ')}: выше окна лицевой панели (45 мм)`,
      'Аппарат не модульный: под лицевую панель не встаёт. Поставьте его в слаботочный щит или снимите панель.'
    );
  const wall = panelWallCheck();
  if (wall) put('bad', wall, 'Возьмите стену толще, накладной корпус или другое место для щита.');
  // the wires of the panel in 3D: wire against wire, the bus bar, a device, the comb
  const clash = panelWireClash(L);
  if (clash.length)
    put(
      'warn',
      `Провода пересекаются: ${clash.length}`,
      `${clash
        .slice(0, 4)
        .map(c => c.msg)
        .join('; ')}${clash.length > 4 ? '; …' : ''}. Переставьте аппарат или провод на другой зажим.`
    );
  if (!P_.head.surge)
    put(
      'info',
      'УЗИП не установлен',
      'Для частного дома с воздушным вводом УЗИП тип 2 обязателен (ПУЭ 7.1.22, СП 256), для квартиры — по решению проектировщика.'
    );
  return out;
}
function checksHTML(ck) {
  const ic = { ok: '✓', warn: '!', bad: '✕', info: 'i' };
  return `<p class="hint">Проверки по нормам, которые видно на этапе сборки щита. Всё, что отмечено, можно исправить в «Сборке» или в группах (Электрика → Группы).</p><div class="pnchk">${ck
    .map(
      (c, i) =>
        `<div class="pnck ${esc(c.lvl)}"><span class="pnci">${ic[c.lvl]}</span><div><b>${esc(c.t)}</b><div class="hint">${esc(c.d)}</div>${(c.acts || []).map((a, k) => `<button class="btn" data-pfix="${escNum(i)},${escNum(k)}" title="${esc(a.t)}">${esc(a.l)}</button>`).join('')}</div></div>`
    )
    .join('')}</div>`;
}
/** The line of the 3P comb buses in the list of parts of the panel (rows and poles), or '' without them; nf — the lines of the comb N and of the feed-in terminals instead. */
function comb3RowHTML(L, nf = false) {
  // nf: the lines of the blue comb N and of the feed-in terminals (comb-n.js combNSpec, TASK-ph1)
  if (nf) {
    const fi = feedInPoints(L);
    return combNSpec(
      panelCombRuns(L)
        .filter(c => c.nx.length)
        .map(c => c.poles),
      { p3: fi.filter(f => !f.onN && f.comb === 3).length, p1: fi.filter(f => f.onN || f.comb !== 3).length }
    )
      .map(r => `<tr><td>${esc(r.name)}</td><td>${escNum(r.q)} шт</td></tr>`)
      .join('');
  }
  const c3 = panelCombRuns(L).filter(c => c.ph === 3);
  return c3.length
    ? `<tr><td>Шина-гребёнка 3P PIN, шаг 17,8 мм (L1, L2, L3 по очереди), заглушки торцевые</td><td>${esc(c3.map(c => `ряд ${c.ri + 1}: ${c.poles} полюс.`).join('; '))}</td></tr>`
    : '';
}
function listHTML() {
  const P_ = S.x.panel,
    L = panelLayout(),
    des = panelDes(),
    mph = panelModPhases(L);
  const rows = P_.mods.map((m, i) => {
    const M = kindOf(m.k);
    const g = m.g && m.g.length ? 'гр. ' + m.g.join(', ') + (mph.has(m.id) ? ' · L' + mph.get(m.id) : '') : '';
    return `<tr><td>${i + 1}</td><td><b>${esc(des.get(m.id) || '')}</b></td><td>${esc(M.n)}</td><td>${esc(modArt(m, P_.mods))}</td><td>${esc(m.r || '')}</td><td>${dinRole(m.k, 'bus') ? '' : escNum(modPoles(m.k, modW(m)))}</td><td>${escNum(modW(m))}</td><td>${esc([g, m.label].filter(Boolean).join(' · '))}</td></tr>`;
  });
  const runs = L.rowsL.reduce((a, R) => a + R.items.filter(it => dinRole(it.m.k, 'brk')).length, 0);

  return `<p class="hint">Перечень аппаратов щита в порядке установки, с позиционными обозначениями по ГОСТ 2.710 — для схемы и для сборщика.</p>
  <table class="pntbl"><thead><tr><th>№</th><th>Поз.</th><th>Аппарат</th><th>Артикул</th><th>Номинал</th><th>Полюсов</th><th>Модулей</th><th>Назначение</th></tr></thead><tbody>${rows.join('')}</tbody></table>
  <table class="pntbl mep-mt10"><thead><tr><th colspan="2">Корпус и комплектующие</th></tr></thead><tbody>
  <tr><td>${esc(L.rec.name)}, ${esc(boxArt(L.rec))} (${escNum(L.rows)}×${escNum(L.nom)})</td><td>${L.W}×${L.H}×${L.D} мм</td></tr>
  <tr><td>DIN-рейка TS35 перфорированная, ЭМ-DIN-35</td><td>${L.rows} × ${escNum(railLength(L.W))} мм</td></tr>
  ${stripParts()
    .map(q => `<tr><td>${esc(q.name)}, ${esc(q.art)}</td><td>${escNum(q.q)} шт</td></tr>`)
    .join('')}
  <tr><td>Шина-гребёнка (по рядам автоматов)</td><td>${runs} ${plural(runs, 'полюсное место', 'полюсных места', 'полюсных мест')}</td></tr>
  ${comb3RowHTML(L)}
  ${comb3RowHTML(L, true)}
  ${panelDuct() && L.rows > 1 ? `<tr><td>Кабель-канал перфорированный 25×40</td><td>${L.rows - 1} × ${Math.round(panelChannels(L).x1 - panelChannels(L).x0)} мм</td></tr>` : ''}
  </tbody></table>`;
}
/* 3D of the panel in the tab: its own small view (orbit, zoom) of the same model as in the scene */
const PV = { r: null };
function renderPanel3D(el) {
  el.innerHTML =
    '<p class="hint">Модель щита как в сцене: тяните — повернуть, колесо — приблизить, правая кнопка — сдвинуть. Вид дверцы — в «Сборке» (В сцене).</p><div class="pn3d"></div>';
  const host = el.querySelector('.pn3d');
  if (!window.THREE || !THREE.OrbitControls) {
    host.textContent = '3D-библиотека не загрузилась.';
    return;
  }
  if (!PV.r) {
    const r = glCreate(
      'panel',
      { antialias: true, alpha: true },
      {
        onRelease: () => {
          // the tab is closed for long: the context goes back to the browser, the next opening builds a new one
          if (PV.ro) PV.ro.disconnect();
          PV.ro = null;
          PV.r = null;
          PV.g = null;
        },
        onRestored: () => PV.r && PV.r.render(PV.scene, PV.cam)
      }
    );
    if (!r) {
      host.textContent = '3D недоступно: браузер не дал WebGL.';
      return;
    }
    r.outputEncoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x3a4048, 0.8));
    const d = new THREE.DirectionalLight(0xffffff, 0.75);
    d.position.set(-0.6, -1.6, 1.2);
    scene.add(d);
    const cam = new THREE.PerspectiveCamera(30, 1, 5, 1e5);
    cam.up.set(0, 0, 1);
    const ctl = new THREE.OrbitControls(cam, r.domElement);
    ctl.screenSpacePanning = true;
    Object.assign(PV, { r, scene, cam, ctl, g: null });
    ctl.addEventListener('change', () => PV.r.render(PV.scene, PV.cam));
    PV.ro = new ResizeObserver(() => {
      const h = PV.r.domElement.parentNode;
      if (!h) return;
      const w = h.clientWidth,
        hh = h.clientHeight;
      if (!w || !hh) return;
      PV.r.setSize(w, hh, false);
      PV.cam.aspect = w / hh;
      PV.cam.updateProjectionMatrix();
      PV.r.render(PV.scene, PV.cam);
    }).observe(r.domElement);
  }
  host.appendChild(PV.r.domElement);
  PV.r.domElement.style.width = '100%';
  PV.r.domElement.style.height = '100%';
  if (!PV.busOn) {
    // a model of a device came from the network: the 3D of the tab is built again
    PV.busOn = true;
    bus.on('libmodel', () => {
      if (!PV.r || !PV.g || !PV.scene) return;
      PV.scene.remove(PV.g);
      PV.g = panelMeshes({ z: panelDims().H / 2, near: true });
      PV.scene.add(PV.g);
      PV.r.render(PV.scene, PV.cam);
    });
  }
  if (PV.g) PV.scene.remove(PV.g);
  const L = panelDims();
  PV.g = panelMeshes({ z: L.H / 2, near: true });
  PV.scene.add(PV.g);
  const R = Math.max(L.W, L.H);
  PV.ctl.target.set(0, -L.D / 2, L.H / 2);
  PV.cam.position.set(R * 0.35, -R * 2.3, L.H / 2 + R * 0.25);
  PV.ctl.update();
  requestAnimationFrame(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (w && h) {
      PV.r.setSize(w, h, false);
      PV.cam.aspect = w / h;
      PV.cam.updateProjectionMatrix();
    }
    PV.r.render(PV.scene, PV.cam);
  });
}
/**
 * The panel in 3D in the axes of the device (x across, −y out of the wall, z up; the centre at e.z): the enclosure (`box3D`), the devices in three stages (`dinCell`), with the cover taken off — the ducts, the combs
 * and the wires (under the cover they are not seen and are not built), behind a closed door that is not glazed — the silhouettes of the devices only.
 * @param {{z?: number, near?: boolean, meshes?: object[]}} e near — the near stage only (the tab «3D»); meshes — an array that receives the meshes (tests)
 */
export function panelMeshes(e) {
  const L = panelLayout();
  const P_ = S.x.panel;
  const mb = MB();
  const W = L.W,
    H = L.H,
    z0 = (e.z || 1700) - H / 2;
  const door = P_.door || 'open',
    cover = P_.cover !== false,
    seen = boxSeen(L.rec, door);
  const { yp, yM } = panelDepths(L);
  box3D(mb, L.rec, z0, { cover, door });
  dinStages(mb, { cell: e.near ? null : dinCell([0, yM, z0 + H / 2], Math.hypot(W, H) / 2) }, s =>
    entries3D(mb, L, z0, e, { inside: !cover, near: s === 'near' })
  );
  const cell = e.near ? null : dinCell([0, yM, z0 + H / 2], Math.hypot(W, H) / 2);
  // the run of the modules (the ducts follow it)
  const CH = panelChannels(L),
    xa = CH.x0 - W / 2,
    xb = CH.x1 - W / 2;
  const on = panelOn(),
    yB = L.rec.meta.back,
    st = { cell, mode: seen ? '' : 'mid' };
  for (const R of L.rowsL) {
    if (!R.bar) rail3D(mb, RAIL_END - W / 2, W / 2 - RAIL_END, z0 + H - R.y, yM + MOD_D, st);
    for (const it of R.items) {
      const m = it.m;
      if (it.s) {
        strip3D(mb, it.s, L.x0 - W / 2 + it.x * MOD_W, z0 + H - R.y, R.bar ? yB : yM + MOD_D, st, it.u);
        continue;
      }
      module3D(mb, m.k, L.x0 - W / 2 + it.x * MOD_W, it.w * MOD_W, z0 + H - R.y, yM, kindOf(m.k).n, {
        ...st,
        r: m.r,
        wd: m.wd,
        on: on.has(m.id)
      });
    }
  }
  if (cover && seen) {
    // the caps of the free places of the rows in the windows of the cover: one strip per row with the seams of the modules
    mb.tag('Заглушки свободных мест');
    for (const R of L.rowsL.filter(q => !q.bar)) {
      const a = L.x0 - W / 2 + R.used * MOD_W,
        b = L.x0 - W / 2 + L.per * MOD_W,
        zr = z0 + H - R.y;
      if (b - a < 1) continue;
      mb.box(a + 0.3, yM + 10.4, zr - 22.5, b - 0.3, yM + 14, zr + 22.5, '#ecece7');
      for (let x = a + MOD_W; x < b - 1; x += MOD_W)
        mb.tri3('#b9bdc1', [x - 0.2, yM + 10.3, zr - 22.5], [x + 0.2, yM + 10.3, zr - 22.5], [x, yM + 10.3, zr + 22.5]);
    }
  }
  if (!cover) panelInside3D(mb, L, { z0, yM, yp, xa, xb, cell });
  const ms = mb.meshes();
  if (e.meshes) e.meshes.push(...ms); // the tagged meshes for the tests (pos, tag)
  return meshGroup(ms, { edges: false });
}
/** What stands behind the cover: the cable ducts, the combs with the feed-in terminals, the wires. */
function panelInside3D(mb, L, { z0, yM, yp, xa, xb, cell }) {
  const W = L.W,
    H = L.H;
  // cable ducts between the rows (on the back plate)
  const o = { cell };
  for (const y of panelDuct() ? panelChannels(L).ducts : [])
    dinStages(mb, o, s => {
      const zc = z0 + H - y;
      if (s === 'near') return void duct3D(mb, xa, xb, zc, yp + 1);
      mb.tag('Кабель-канал перфорированный');
      mb.box(xa, yp - 43, zc - 14.5, xb, yp, zc + 14.5, '#d5d8dc');
    });
  // the comb bus over every run of breakers: 1P or 3P by the choice of the row (panelCombRuns)
  // the poles N of a run under the blue comb N (TASK-ph1, comb-n.js) and the feed-in terminals of the combs
  for (const c of panelCombRuns(L)) {
    const x0 = L.x0 - W / 2 + c.x * MOD_W,
      zr = z0 + H - L.rowsL[c.ri].y;
    const at = combWin(c.ks, x0, zr, yM, c.ph, c.ws);
    // the teeth of the devices 1P+N stand over their own windows L (both clamps may be in one module)
    at.tx = {};
    for (const it of L.rowsL[c.ri].items)
      if (c.ids.includes(it.m.id) && nPole(it.m.k)) {
        const win = dinTerminals(it.m.k, L.x0 - W / 2 + it.x * MOD_W, it.w * MOD_W, zr, yM);
        if (win && win[0]) at.tx[Math.round(it.x - c.x)] = win[0].t.x;
      }
    dinStages(mb, o, s => {
      const b = x0 + c.w * MOD_W;
      if (s === 'near') return void comb3D(mb, x0, b, zr, yM, c.ks[0], c.ph, c.skip, at);
      mb.tag('Шина-гребёнка' + (c.ph === 3 ? ' 3P' : ''));
      mb.box(x0 + 1, at.wy - 7, at.wz, b - 1, at.wy + 2, at.wz + (c.ph === 3 ? 13.9 : 4.3), '#efefeb');
    });
    if (c.nx.length) {
      const { wy, wz } = at;
      // the pins over the windows N of the loaded models (the model of a device 1P+N may have both clamps in one module), else the nominal poles
      const xs = L.rowsL[c.ri].items
        .filter(it => c.ids.includes(it.m.id) && nPole(it.m.k))
        .map(it => {
          const X = L.x0 - W / 2 + it.x * MOD_W,
            np = modPoles(it.m.k, it.w),
            win = dinTerminals(it.m.k, X, it.w * MOD_W, zr, yM);
          return win && win[np - 1] ? win[np - 1].t.x : X + ((it.w * MOD_W) / np) * (np - 0.5);
        });
      combN3D(mb, x0, x0 + c.w * MOD_W, xs, wy, wz, c.ph);
    }
  }
  for (const f of feedInPoints(L)) {
    const zr = z0 + H - L.rowsL[f.row].y,
      xr = L.x0 - W / 2 + f.run.x * MOD_W;
    const { wy, wz } = combWin(f.run.ks, xr, zr, yM, f.comb, f.run.ws);
    // over the window of the loaded model of the device, else the nominal clamp
    const [id, p] = f.key.split('|'),
      it = L.rowsL[f.row].items.find(q => q.m.id === id),
      win = it && dinTerminals(it.m.k, L.x0 - W / 2 + it.x * MOD_W, it.w * MOD_W, zr, yM);
    feedIn3D(mb, win && win[+p] ? win[+p].t.x : f.x - W / 2, wy, wz, f.comb, f.onN);
  }
  // the wires inside
  dinStages(mb, o, s => {
    if (s !== 'far') wires3D(mb, L, z0, yM, s);
  });
}
/**
 * An older project had upright bars N / PE: at the first opening a bar becomes a row of terminals of its role. The lines, the sections and the wires drawn by hand stay: the screw i is the terminal i (the even
 * ones — its clamp on top, the odd — at the bottom, where those wires went). Runs once: a panel with terminals has `bars`.
 */
migrate.step(() => {
  const P_ = S.x.panel;
  if (!P_ || P_.bars) return;
  const bars = (P_.mods || []).filter(m => dinRole(m.k, 'bus'));
  if (!bars.length) return;
  P_.bars = 'row';
  for (const m of bars) {
    delete m.row;
    m.label = String(m.label || '').replace(/^Шина (N|PE)$/, 'Клеммы $1');
    const key = e => {
      const [id, i, t] = String(e).split('|');
      return id === m.id && t === 'bus' ? `${id}|${2 * +i + (+i % 2)}|bus` : e;
    };
    for (const w of P_.wires || []) Object.assign(w, { a: key(w.a), b: key(w.b) });
  }
  const short = panelLayout().unplaced.length;
  say(
    `Щит: шины N и PE заменены рядом клемм, линии и подключения сохранены.${short ? ' Клеммам не хватает места — решение во вкладке «Щит» → «Проверки».' : ''}`,
    !!short
  );
}, 63);
