/**
 * blocks/hvac/air-conditioners
 *
 * Air conditioners: split, ducted, cassette; routes, grilles, checks.
 */
import { S, ensureLayer, ovDraw, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { C, D2R, TAU, ctx } from '../../core/env.js';
import { P, add, dist, fmt, fmtNum, inPoly, mid, mul, segSeg } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB, roundPath } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { prism3 } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { lvCur } from '../building/index.js';
import { heldZ, spanTop } from '../building/slabs/z-limit.js';
import { libModel, libModelDef, libModelInfo, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { defineTools, placeOnWall } from '../commands/index.js';
import { LP, VKCOL, sysOf } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { ACD_INS, ACD_LEAD, acdHatch, acdPlan, acdPort, acdPut, acdRods, acdSleeve, acdSvc } from './ac-duct-unit.js';
import { acSplitLines, aclLen, aclMinSlope } from './ac-lines.js';
import { avSlabU, hvHooksAv } from './air-calc.js';
import { addPower, flexConnect, hvFollow, hvHooks, hvPorts, powerNear, powerRows, unitPower } from './air-units.js';
import { acDetail, acOutDetail } from './clim-detail.js';
import { climChecks, climCtlRows, climCtlSummary, climDrawPorts, climSpec, climSync } from './clim-ports.js';
import { acFrameBodies } from './hvac-frame.js';

/* кондиционеры: настенный сплит, канальный (с камерой статического давления, щелевыми решётками, возвратом с фильтром, помпой), кассетный;
   наружный блок (фасад/балкон/корзина), трасса: фреон (медь в изоляции), дренаж, межблочный кабель */
export var ACK = {
  split: 'Настенная сплит-система',
  duct: 'Канальный кондиционер (за потолком)',
  cassette: 'Кассетный (в потолке)'
};
var ACCAP = [2.5, 3.5, 5.0, 7.0];
export var ACD = {
  split: { 2.5: [800, 215, 290], 3.5: [850, 220, 295], 5: [1000, 235, 315], 7: [1100, 250, 330] },
  duct: { 2.5: [700, 450, 200], 3.5: [900, 450, 200], 5: [1000, 500, 250], 7: [1200, 550, 270] },
  cassette: { 2.5: [570, 570, 260], 3.5: [570, 570, 260], 5: [570, 570, 260], 7: [840, 840, 250] },
  out: { 2.5: [720, 270, 540], 3.5: [780, 290, 550], 5: [860, 310, 650], 7: [950, 340, 800] }
};
/** One-way cassette units (variants of the type «Кассетный»): key of the property `cas` → body W × D × H, mm (the sizes of the LG models). */
var ACCAS = { 1420: [1420, 500, 252], 1100: [1100, 500, 240] };
/** The model of the split indoor unit (the database record) or null. */
const acSplitRec = () => libModelDef('hvac', 'ac');
/** The model of the one-way cassette of the unit (record by the length of the casing) or null. */
const acCasRec = e =>
  ACCAS[e.cas] ? libModelsOf('hvac', 'accas').find(m => m.meta && m.meta.w === ACCAS[e.cas][0]) || null : null;
/** Whether the geometry of the model of the unit (split, one-way cassette, ducted unit by the drawing) is loaded: part of the 3D cache key. */
const acModelReady = e => {
  const r = e.kind === 'split' ? acSplitRec() : e.kind === 'cassette' ? acCasRec(e) : acRec(e);
  return r ? libModelReady(r.id) : null;
};
export var ACP = {
  2.5: ['1/4″', '3/8″', 6.35, 9.52],
  3.5: ['1/4″', '3/8″', 6.35, 9.52],
  5: ['1/4″', '1/2″', 6.35, 12.7],
  7: ['3/8″', '5/8″', 9.52, 15.88]
};
/**
 * Ducted indoor units by model (sources: Midea MTI(U) 2025 leaflet, Haier, Gree, Hisense datasheets — see
 * docs/hvac-catalog-sources.md): cooling kW, airflow m³/h (high speed), max external static pressure Pa,
 * body W × D × H mm; sup / ret — typical size of the rectangular flange of the supply / return outlet, W × H mm
 * (typical values of the class, not passport figures: the passport of the chosen model is the last word).
 * `mdl` — the record hvac/acduct built to the drawing of the manufacturer (ac-duct-unit.js): the outlets, the pipes and the rods come from it; sup / ret of
 * such an entry are the old typical figures, they stay for the units of the projects made before (acExact). `drw` — the series of the drawing when it is not
 * the series of the entry. `pp` — the pipes when they are not those of the power. `est` — what the papers do not give (typical by the power).
 */
const AC_CAT = {
  'midea-mtiu12': {
    mdl: 'midea-mtiu-fnxd0-12',
    drw: 'FNXD0',
    n: 'Midea MTIU-12HW1FNXP',
    cap: 3.52,
    q: 600,
    esp: 60,
    dim: [700, 506, 200],
    sup: [520, 140],
    ret: [520, 150]
  },
  'midea-mtiu18': {
    mdl: 'midea-mtiu-fnxd0-18',
    drw: 'FNXD0',
    n: 'Midea MTIU-18HW1FNXP',
    cap: 5.28,
    q: 911,
    esp: 100,
    dim: [880, 674, 210],
    sup: [700, 150],
    ret: [700, 160]
  },
  'midea-mti24': {
    mdl: 'midea-mtiu-fnxd0-24',
    drw: 'FNXD0',
    n: 'Midea MTI-24HW1FNXP',
    cap: 7.03,
    q: 1229,
    esp: 160,
    dim: [1100, 774, 249],
    sup: [900, 160],
    ret: [900, 170]
  },
  'midea-mti36': {
    mdl: 'midea-mtiu-fnxd0-36',
    drw: 'FNXD0',
    n: 'Midea MTI-36HW1FNXP',
    cap: 10.55,
    q: 2100,
    esp: 160,
    dim: [1360, 774, 249],
    sup: [1150, 170],
    ret: [1150, 180]
  },
  'midea-mti48': {
    mdl: 'midea-mtiu-fnxd0-48',
    drw: 'FNXD0',
    n: 'Midea MTI-48HW1FNXP',
    cap: 14.07,
    q: 2400,
    esp: 160,
    dim: [1200, 874, 300],
    sup: [1000, 200],
    ret: [1000, 210]
  },
  'midea-mti55': {
    mdl: 'midea-mtiu-fnxd0-48',
    drw: 'FNXD0',
    n: 'Midea MTI-55HW1FNXP',
    cap: 16.12,
    q: 2600,
    esp: 160,
    dim: [1200, 874, 300],
    sup: [1000, 200],
    ret: [1000, 210]
  },
  'midea-mtb09': {
    n: 'Midea MTBI-09 (низконапорный)',
    cap: 2.64,
    q: 530,
    esp: 40,
    dim: [700, 635, 210],
    sup: [540, 150],
    ret: [540, 160]
  },
  'haier-ad12': {
    n: 'Haier AD12MS1ERA',
    cap: 3.5,
    q: 550,
    esp: 100,
    dim: [720, 650, 270],
    sup: [560, 170],
    ret: [560, 180]
  },
  'haier-ad24': {
    n: 'Haier AD24MS1ERA',
    cap: 7.1,
    q: 1050,
    esp: 100,
    dim: [950, 650, 270],
    sup: [780, 170],
    ret: [780, 180]
  },
  'haier-ad36': {
    n: 'Haier AD36NS1ERA',
    cap: 9.9,
    q: 2090,
    esp: 150,
    dim: [1135, 742, 270],
    sup: [940, 180],
    ret: [940, 190]
  },
  'gree-gfh12': {
    n: 'Gree GFH12EAK3DNA1A',
    cap: 3.5,
    q: 550,
    esp: 0,
    dim: [700, 615, 200],
    sup: [540, 140],
    ret: [540, 150]
  },
  'gree-gfh24': {
    n: 'Gree GFH24EAK3DNA1A',
    cap: 7.1,
    q: 1000,
    esp: 0,
    dim: [1100, 615, 200],
    sup: [900, 140],
    ret: [900, 150]
  },
  'hisense-aud24': {
    n: 'Hisense AUD24HX4SLH1',
    cap: 7.05,
    q: 1250,
    esp: 80,
    dim: [900, 720, 270],
    sup: [760, 180],
    ret: [760, 190]
  },
  'hisense-aud36': {
    n: 'Hisense AUD36HX4SHH1',
    cap: 10.55,
    q: 1800,
    esp: 80,
    dim: [1386, 800, 350],
    sup: [1200, 220],
    ret: [1200, 230]
  },
  'midea-mti30': {
    mdl: 'midea-mtiu-fnxd0-36',
    n: 'Midea MTI-30FNXD0',
    cap: 8.79,
    q: 1400,
    esp: 160,
    dim: [1360, 774, 249],
    sup: [1186, 175],
    ret: [1261, 228]
  },
  'midea-mti42': {
    mdl: 'midea-mtiu-fnxd0-48',
    est: 'расход (в бумагах не найден, принят по мощности)',
    n: 'Midea MTI-42 (чертёж FNXD0)',
    cap: 12.5,
    q: 2000,
    esp: 160,
    dim: [1200, 874, 300],
    sup: [1044, 227],
    ret: [1101, 280]
  },
  'aux-h12': {
    mdl: 'aux-alld-h12',
    pp: ['1/4″', '1/2″', 6.35, 12.7],
    n: 'AUX ALLD-H12/4R1B [v2]',
    cap: 3.52,
    q: 610,
    esp: 20,
    dim: [700, 507, 200],
    sup: [532, 110],
    ret: [612, 172]
  },
  'aux-h18': {
    mdl: 'aux-almd-h18',
    n: 'AUX ALMD-H18/4R1B [v2]',
    cap: 5.28,
    q: 950,
    esp: 80,
    dim: [890, 792, 290],
    sup: [652, 202],
    ret: [810, 250]
  },
  'aux-h24': {
    mdl: 'aux-almd-h24',
    n: 'AUX ALMD-H24/4R1B [v2]',
    cap: 7.03,
    q: 1400,
    esp: 80,
    dim: [890, 792, 290],
    sup: [652, 202],
    ret: [810, 250]
  },
  'aux-h36': {
    mdl: 'aux-almd-h36',
    n: 'AUX ALMD-H36/5R1B [v2]',
    cap: 10.55,
    q: 2000,
    esp: 80,
    dim: [890, 792, 290],
    sup: [652, 183],
    ret: [810, 250]
  },
  'aux-h48': {
    mdl: 'aux-almd-h48',
    pp: ['3/8″', '3/4″', 9.52, 19.05],
    n: 'AUX ALMD-H48/5R1B [v2]',
    cap: 14.07,
    q: 2400,
    esp: 80,
    dim: [1250, 792, 290],
    sup: [967, 183],
    ret: [1175, 250]
  },
  'aux-h60': {
    mdl: 'aux-almd-h48',
    pp: ['3/8″', '3/4″', 9.52, 19.05],
    n: 'AUX ALMD-H60/5R1B [v2]',
    cap: 17.6,
    q: 2600,
    esp: 80,
    dim: [1250, 792, 290],
    sup: [967, 183],
    ret: [1175, 250]
  },
  'haier-ad25p': {
    mdl: 'haier-ads2ps1fa-35',
    est: 'мощность (по обозначению) и расход (в руководстве не найдены)',
    n: 'Haier AD25S2PS1FA (низкий, 185 мм)',
    cap: 2.5,
    q: 400,
    esp: 30,
    dim: [850, 451, 185],
    sup: [640, 90],
    ret: [760, 152]
  },
  'haier-ad35p': {
    mdl: 'haier-ads2ps1fa-35',
    est: 'мощность (по обозначению) и расход (в руководстве не найдены)',
    n: 'Haier AD35S2PS1FA (низкий, 185 мм)',
    cap: 3.5,
    q: 560,
    esp: 30,
    dim: [850, 451, 185],
    sup: [640, 90],
    ret: [760, 152]
  },
  'haier-ad50p': {
    mdl: 'haier-ads2ps1fa-50',
    est: 'мощность (по обозначению) и расход (в руководстве не найдены)',
    n: 'Haier AD50S2PS1FA (низкий, 185 мм)',
    cap: 5,
    q: 800,
    esp: 30,
    dim: [1170, 451, 185],
    sup: [960, 90],
    ret: [1080, 152]
  },
  'haier-ad71p': {
    mdl: 'haier-ads2ps1fa-71',
    est: 'мощность (по обозначению) и расход (в руководстве не найдены)',
    n: 'Haier AD71S2PS1FA (низкий, 185 мм)',
    cap: 7.1,
    q: 1140,
    esp: 30,
    dim: [1170, 451, 185],
    sup: [960, 90],
    ret: [1080, 152]
  }
};
const acModel = e => (e.kind === 'duct' && e.model && AC_CAT[e.model]) || null;
/** The record of the unit built to the drawing of the manufacturer (hvac/acduct) or null: a fan coil keeps the generated casing. */
export function acRec(e) {
  const m = e.fc === 'water' ? null : acModel(e);
  return (m && m.mdl && libModelInfo(m.mdl)) || null;
}
/**
 * The record when the unit is connected by its drawing (`cx`: '1'), else null. A unit of a project made before v59.261 has no `cx`: it is shown with the model of the
 * drawing, but its outlets, pipes and cables stay where the ducts and the lines of that project come (acFlange, acPorts); the property «Проёмы и подключения» or
 * a choice of the model turns it to the drawing.
 */
export const acExact = e => (e.cx === '1' ? acRec(e) : null);
/** The intake is at the bottom of the unit (`rin`: 'bot'; only where the manufacturer lets the panels be swapped). */
const acBot = e => {
  const r = e.rin === 'bot' ? acExact(e) : null;
  return !!(r && acdPort(r, 'retb'));
};
/** The spigot id of the condensate: the built-in pump, or the gravity outlet of the connection side / of the other one (`drs`: 'far'). */
const acDrainId = e => (e.drain === 'pump' || !e.drain ? 'pump' : e.drs === 'far' ? 'drain2' : 'drain');
/** A port of a unit connected by its drawing in the world: { p, z, dir, d } (k mm further along its direction) or null. */
export function acPortW(e, id, k = 0) {
  const r = acExact(e),
    q = r && acdPort(r, id === 'cond' ? acDrainId(e) : id);
  if (!q) return null;
  const o = LP(e, 0, 0),
    v = LP(e, q.dir[0], q.dir[1]),
    w = LP(e, q.p[0] + q.dir[0] * k, q.p[1] + q.dir[1] * k);
  return { p: P(w.x, w.y), z: acZ(e) + q.p[2] + q.dir[2] * k, dir: [v.x - o.x, v.y - o.y, q.dir[2]], d: q.d || 0 };
}
/** Tubes of the refrigerant of a unit [liquid, gas (inches), liquid, gas (mm)]: of the model, else of the power. */
export const acPipes = e => (acModel(e) && acModel(e).pp) || ACP[acCap(e)];
/** Start of the line set of a unit connected by its drawing: { p, z, dir } between the two unions, ACD_LEAD mm in front of them, or null. */
export function acLead(e) {
  const a = acPortW(e, 'liq', ACD_LEAD),
    b = acPortW(e, 'gas', ACD_LEAD);
  return a && b ? { p: mid(a.p, b.p), z: (a.z + b.z) / 2, dir: a.dir } : null;
}
/**
 * The first points of a tube (cable) of a line set that comes exactly into the unit: the tip of the union and a straight piece in front of it.
 * @param {object} e unit
 * @param {'liq'|'gas'|'pwr'|'cond'} id port
 * @returns {number[][]} [] for a unit not connected by its drawing
 */
export function acTail(e, id) {
  const a = acPortW(e, id, id === 'liq' || id === 'gas' ? -8 : 0),
    b = acPortW(e, id, 35);
  return a ? [a, b].map(q => [q.p.x, q.p.y, q.z]) : [];
}
/**
 * Which way the pair of tubes stands across the line that starts at the unit: +1 — the gas tube on the left of the run (u — its direction on the plan), −1 — on the
 * right: the side on which the tubes keep farther apart on their way from the unions to the pair.
 */
export function acPairSide(e, u) {
  const a = acPortW(e, 'liq', 35),
    b = acPortW(e, 'gas', 35),
    c = acLead(e),
    l = Math.hypot(u[0], u[1]) || 1;
  if (!c) return 1;
  const gap = s => {
    // from the union to the pair and 150 mm along the line, 10 points a piece
    const way = (q, g) => {
      const m = [c.p.x - (u[1] / l) * g, c.p.y + (u[0] / l) * g, c.z],
        w = [[q.p.x, q.p.y, q.z], m, [m[0] + (u[0] / l) * 150, m[1] + (u[1] / l) * 150, m[2]]];
      return [0, 1].flatMap(i =>
        Array.from({ length: 11 }, (_, k) => w[i].map((v, j) => v + ((w[i + 1][j] - v) * k) / 10))
      );
    };
    const A = way(a, -18 * s),
      B = way(b, 18 * s);
    return Math.min(...A.flatMap(p => B.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))));
  };
  return gap(-1) > gap(1) ? -1 : 1;
}
export const acCap = e => {
  const m = acModel(e);
  const c = m ? m.cap : e.cap;
  return [2.5, 3.5, 5, 7].reduce((a, x) => (Math.abs(x - c) < Math.abs(a - c) ? x : a), 3.5);
};
/** Characteristic of a ducted unit: { q, pa, qmax, curve, setQ } — flow and external static pressure of the model (at least 20 Pa: a unit with 0 still pushes through its grille). */
export function acMachine(e) {
  const m = acModel(e);
  const q = m && m.q ? m.q : Math.round(((+e.cap || 3.5) * 160) / 10) * 10;
  return { q, pa: Math.max(20, m ? m.esp : 50), qmax: 0, curve: m && m.curve, setQ: +e.flow || q };
}
export const acDim = e =>
  acModel(e)
    ? acModel(e).dim
    : e.kind === 'cassette' && ACCAS[e.cas]
      ? ACCAS[e.cas]
      : ACD[e.kind][acCap(e)] || ACD.split[3.5];
/** Range of the unit along its depth [y0, y1] in the local frame: a four-way cassette is centred on its square, the others stand on y = 0. */
export const acYRange = e => {
  const [w, d] = acDim(e);
  return e.kind === 'cassette' && !ACCAS[e.cas] ? [-w / 2 + d / 2, w / 2 + d / 2] : [0, d];
};
/**
 * Chambers of a ducted unit with round spigots (supply in front, return behind), in the local frame of the unit:
 * [{ x, y, z, dir, d, role, sys, n }]; empty when the unit keeps the built-in plenum and grille.
 */
/** How the air leaves and enters a ducted unit: each side on its own. */
const AC_SIDE = {
  cam: 'круглые патрубки Ø (камера)',
  rect: 'прямоугольный фланец Ш×В (как в паспорте)',
  grille: 'встроенный короб с решёткой',
  free: 'свободно, из запотолочного пространства'
};
/** The unit was set up with chambers (their count, Ø or depth is in the project): it keeps them; a new unit has none. */
const acCams = e => ['cn', 'cd', 'rn', 'rd', 'ch', 'rch'].some(k => e[k] != null);
/** The spigot of a side: the flange of the unit as the model has it (rect) unless chambers were chosen or set up. */
const acSup = e => (AC_SIDE[e.supply] && e.supply !== 'free' ? e.supply : acCams(e) ? 'cam' : 'rect');
const acRet = e => (AC_SIDE[e.ret] ? e.ret : acCams(e) ? 'cam' : 'rect');
/** The system of a side of the unit: its own, else the project's system of that kind (made when the project has none). */
function acSysOf(e, k) {
  if (e[k]) return e[k];
  const kind = k === 'sysS' ? 'Кондиционер: подача' : 'Кондиционер: забор';
  let x = S.vent.systems.find(y => y.kind === kind);
  if (!x) {
    const base = k === 'sysS' ? 'К1п' : 'К1з';
    let id = base,
      i = 1;
    while (S.vent.systems.some(y => y.id === id)) id = base + ++i;
    x = { id, name: kind, kind, col: VKCOL[kind] };
    S.vent.systems.push(x);
  }
  return x.id;
}
/** Length of the spigot of the fresh air Ø125 on the side of the unit, mm (of the model; the drawing gives only the opening). */
const ACD_FRESH = 40;
/** Depth of the chamber of a side. */
const acCH = (e, side) => Math.max(120, +(side === 'sup' ? e.ch : e.rch) || 260);
/** The intake or supply port of the drawing for a side of the unit (null — the unit is not connected by its drawing). */
function acOpen(e, role) {
  const r = acExact(e);
  return r ? acdPort(r, role === 'sup' ? 'sup' : acBot(e) ? 'retb' : 'ret') : null;
}
/** Size of the rectangular flange of a side, mm [W, H]: set in the project, else of the drawing, else the model's catalogue figure, else by the body. */
function acFlange(e, role) {
  const [w, , h] = acDim(e),
    m = acModel(e),
    x = acOpen(e, role),
    c = x ? x.size : m && m[role];
  if (role === 'ret' && acBot(e)) return [+e.rw || c[0], +e.rh || c[1]];
  const sw = +(role === 'sup' ? e.sw : e.rw),
    sh = +(role === 'sup' ? e.sh : e.rh);
  return [Math.min(w - 40, sw || (c ? c[0] : w - 120)), Math.min(h - 10, sh || (c ? c[1] : h - 50))];
}
export function acSpigotsL(e) {
  if (e.kind !== 'duct') return [];
  const [w, d, h] = acDim(e);
  const out = [];
  const sm = acSup(e),
    rm = acRet(e),
    bot = acBot(e) ? acOpen(e, 'ret') : null,
    fr = e.fresh === '1' && acExact(e) && acdPort(acExact(e), 'fresh');
  const side = (role, mode, n, dia, sys, y0, dy, nm) => {
    if (mode === 'cam') {
      const CH = acCH(e, role);
      for (let i = 0; i < n; i++)
        out.push({
          x: -w / 2 + (w * (i + 0.5)) / n,
          y: role === 'ret' && bot ? bot.p[1] - bot.size[1] / 2 - 60 : y0 + dy * (CH + 60),
          z: role === 'ret' && bot ? -CH / 2 : h / 2,
          dir: [0, dy, 0],
          d: dia,
          role,
          sys,
          n: `${nm} ${i + 1}`
        });
    } else if (mode === 'rect') {
      const [rw, rh] = acFlange(e, role),
        q = acOpen(e, role),
        v = q ? q.dir : [0, dy, 0],
        o = q ? q.p : [0, y0, h / 2];
      out.push({
        x: o[0],
        y: o[1] + v[1] * ACD_INS,
        z: o[2] + v[2] * ACD_INS,
        dir: v,
        d: Math.round(Math.sqrt(rw * rh)),
        shape: 'rect',
        w: rw,
        hh: rh,
        role,
        sys,
        n: nm
      });
    }
  };
  side('sup', sm, Math.max(1, Math.round(+e.cn || 3)), +e.cd || 160, acSysOf(e, 'sysS'), d, 1, 'Подача');
  side('ret', rm, Math.max(1, Math.round(+e.rn || 2)), +e.rd || 200, acSysOf(e, 'sysR'), 0, -1, 'Забор');
  if (fr)
    out.push({
      x: fr.p[0] + fr.dir[0] * ACD_FRESH,
      y: fr.p[1],
      z: fr.p[2],
      dir: fr.dir,
      d: fr.d,
      role: 'fresh',
      sys: e.sysF || (S.vent.systems.find(x => /прит/i.test(x.kind)) || {}).id || acSysOf(e, 'sysR'),
      n: 'Приток свежего воздуха'
    });
  return out;
}
export function acSpigots(e) {
  const z0 = acZ(e);
  const s = P(Math.cos(e.rot || 0), Math.sin(e.rot || 0)),
    f = P(Math.sin(e.rot || 0), -Math.cos(e.rot || 0));
  return acSpigotsL(e).map(q => {
    const w = LP(e, q.x, q.y);
    return {
      ...q,
      p: [w.x, w.y, z0 + q.z],
      dir: [s.x * q.dir[0] + f.x * q.dir[1], s.y * q.dir[0] + f.y * q.dir[1], q.dir[2]],
      e
    };
  });
}
hvHooksAv.acSpigots = e => acSpigots(e);
/** `short` is the drawing form: the mark and the figures; the catalogue model stays in the properties. */
function acLabel(e, short) {
  const m = acModel(e);
  const q = +e.flow || (m ? m.q : 0);
  const ql = q ? `\nL=${fmt(q)} м³/ч` : '';
  if (short) {
    const mark = e.name || [e.sysS, e.sysR].filter(Boolean).join('/') || 'КБ';
    return `${mark} · ${String(acCap(e)).replace('.', ',')} кВт${ql}`;
  }
  return `${e.name ? e.name + ' · ' : ''}${m ? m.n : 'Канальный кондиционер ' + String(acCap(e)).replace('.', ',') + ' кВт'}${ql}`;
}
hvHooks.acSpigots = acSpigots;
hvHooks.acLabel = acLabel;
export function acZ(e) {
  const c = lvCur();
  const ceil = S.ceil || 2700;
  if (e.kind === 'split') return heldZ(e, 'z', e.z) ?? ceil - 200 - acDim(e)[2];
  if (e.kind === 'duct') return heldZ(e, 'z', e.z) ?? Math.round(Math.min(ceil + 80, avSlabU() - acDim(e)[2] - 20));
  return ceil;
}
// route: indoor exit → user points → outdoor unit, all at the route height
function acRoute(e) {
  const D = acDim(e),
    z = acZ(e);
  const ld = acLead(e);
  let a;
  if (ld) a = ld.p;
  else if (e.kind === 'split') a = LP(e, -D[0] / 2 + 60, 15);
  else a = LP(e, -D[0] / 2 - 40, D[1] / 2);
  const zr = ld ? ld.z : e.kind === 'split' ? z + D[2] - 60 : z + D[2] / 2;
  const pts = [{ p: a, z: zr }];
  for (const q of e.route || []) pts.push({ p: q, z: zr });
  if (e.out && e.out.p) pts.push({ p: e.out.p, z: (e.out.z ?? zr) + 120 });
  return pts;
}
function acLen(e) {
  const R = acRoute(e);
  let L = 0;
  for (let i = 1; i < R.length; i++) L += Math.hypot(dist(R[i].p, R[i - 1].p), R[i].z - R[i - 1].z);
  return L;
}
export function acOutF(e) {
  if (!e.out) return null;
  const r = e.out.rot ?? (e.rot || 0);
  return {
    p: e.out.p,
    s: P(Math.cos(r), Math.sin(r)),
    f: P(Math.sin(r), -Math.cos(r)),
    z: e.out.z ?? (S.ceil || 2700) - 900
  };
}
/** Separate freon / drain lines drawn for this unit (blocks/hvac/ac-lines) replace the built-in line set. */
const acHasLine = (e, k) => S.ents.some(l => l.type === 'acl' && l.ac === e.id && l.kind === k);
/** Supply and return chambers with spigots or flanges, a flow arrow on the body. */
function acChambers(e, mb, box, L_, z, w, d, h) {
  const sm = acSup(e),
    rm = acRet(e);
  const cs = sysOf(acSysOf(e, 'sysS') || '').col,
    cr = sysOf(acSysOf(e, 'sysR') || '').col;
  const CH = sm === 'cam' ? acCH(e, 'sup') : ACD_INS;
  const rec = acRec(e),
    bot = acBot(e) ? acOpen(e, 'ret') : null,
    // the chamber of a unit by the drawing covers the whole end: the flange stands within its wall
    m = rec ? 0 : 20,
    k = rec ? 0 : 10;
  if (sm === 'cam') {
    mb.tag('Камера подачи с патрубками');
    box(-w / 2 + m, d, z + k, w / 2 - m, d + acCH(e, 'sup'), z + h - k, cs);
  }
  if (rm === 'cam') {
    mb.tag('Камера забора с патрубками');
    if (bot) box(-w / 2, bot.p[1] - bot.size[1] / 2, z - acCH(e, 'ret'), w / 2, bot.p[1] + bot.size[1] / 2, z, cr);
    else box(-w / 2 + m, -acCH(e, 'ret'), z + k, w / 2 - m, 0, z + h - k, cr);
  }
  mb.tag('Патрубки и фланцы');
  for (const q of acSpigotsL(e)) {
    if (q.role === 'fresh') continue; // a part of the model
    const col = q.role === 'sup' ? cs : cr;
    if (q.shape === 'rect' && rec) {
      // the flexible insert from the flange of the machine to the duct; the flange of the duct at its end
      const f = acdPort(rec, q.role === 'sup' ? 'sup' : bot ? 'retb' : 'ret'),
        ring = (x, y, zz, rw, rh) =>
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
          ].map(([a, b]) =>
            q.dir[2] ? [x + (a * rw) / 2, y + (b * rh) / 2, zz] : [x + (a * rw) / 2, y, zz + (b * rh) / 2]
          ),
        L0 = (x, y, zz) => L_(x, y, z + zz),
        end = t => [q.x, q.y - q.dir[1] * t, q.z - q.dir[2] * t];
      mb.tag('Гибкая вставка на фланец блока');
      acdSleeve(mb, col, ring(...f.p, ...f.size), ring(...end(12), q.w, q.hh), L0);
      mb.tag('Патрубки и фланцы');
      const F = 28;
      acdSleeve(mb, '#7d848c', ring(...end(12), q.w + F, q.hh + F), ring(...end(0), q.w + F, q.hh + F), L0);
      for (const t of [12, 0])
        acdSleeve(mb, '#7d848c', ring(...end(t), q.w, q.hh), ring(...end(t), q.w + F, q.hh + F), L0);
    } else if (q.shape === 'rect') {
      const y0 = Math.min(q.y, q.y - q.dir[1] * 80),
        y1 = Math.max(q.y, q.y - q.dir[1] * 80);
      box(q.x - q.w / 2, y0, z + q.z - q.hh / 2, q.x + q.w / 2, y1, z + q.z + q.hh / 2, col);
      const yf = q.dir[1] > 0 ? y1 - 12 : y0;
      box(
        q.x - q.w / 2 - 14,
        yf,
        z + q.z - q.hh / 2 - 14,
        q.x + q.w / 2 + 14,
        yf + 12,
        z + q.z + q.hh / 2 + 14,
        '#7d848c'
      );
    } else {
      mb.smooth(true);
      mb.tube(L_(q.x, q.y - q.dir[1] * 70, z + q.z), L_(q.x, q.y, z + q.z), q.d / 2, col, 24);
      mb.smooth(false);
    }
  }
  mb.tag('Стрелка потока');
  const A = L_(0, -CH / 2, z + h + 2),
    B = L_(0, d + CH / 2, z + h + 2);
  const ux = B[0] - A[0],
    uy = B[1] - A[1],
    l = Math.hypot(ux, uy) || 1;
  const nx = -uy / l,
    ny = ux / l,
    hw = Math.min(140, w / 6);
  const T = [B[0], B[1], B[2]],
    K = [B[0] - (ux / l) * hw * 1.6, B[1] - (uy / l) * hw * 1.6, B[2]];
  const p = (P0, k) => [P0[0] + nx * k, P0[1] + ny * k, P0[2]];
  for (const [a, b, c] of [
    [p(A, -hw / 3), p(K, -hw / 3), p(K, hw / 3)],
    [p(A, -hw / 3), p(K, hw / 3), p(A, hw / 3)],
    [p(K, -hw), T, p(K, hw)]
  ]) {
    mb.tri3(cs, a, b, c);
    mb.tri3(cs, a, c, b);
  }
}
/**
 * The line set a unit draws itself (no separate lines, ac-lines.js): the axis moved across and up.
 * @param {object} e air conditioner
 * @returns {{off:(dx:number,dz:number)=>number[][], sepF:boolean, sepD:boolean}|null} sepF / sepD — the freon / the drain has its own line; null — nothing is drawn
 */
export function acLineSet(e) {
  const R = acRoute(e),
    sepF = acHasLine(e, 'freon'),
    sepD = acHasLine(e, 'drain');
  if (R.length < 2 || (sepF && sepD)) return null;
  const pts = R.map(r => [r.p.x, r.p.y, r.z]);
  // a unit by its drawing: every tube starts at its own union, the pair does not cross on the way to the route
  const sg = acExact(e) ? acPairSide(e, [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]) : 1;
  const cond = sepD ? null : acPortW(e, 'cond');
  const off = (dx0, dz) => {
    const dx = dx0 * sg,
      // the drain stays level at the height of its outlet, not above the line set
      dy = cond && dz < 0 ? Math.min(dz, cond.z - pts[0][2]) : dz;
    const run = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        l = Math.hypot(ux, uy) || 1;
      return [p[0] - (uy / l) * dx, p[1] + (ux / l) * dx, p[2] + dy];
    });
    return [...acTail(e, dx0 < 0 ? 'liq' : dx0 > 0 ? 'gas' : dz < 0 ? 'cond' : 'pwr'), ...run];
  };
  return { off, sepF, sepD };
}
/** Centre of the return grille 600×300 in the local frame: { x, y, q } (q — the opening of the drawing or null). */
function acRetGrille(e) {
  const q = acOpen(e, 'ret');
  return q ? { x: q.p[0], y: q.dir[2] ? q.p[1] : -150, q } : { x: 0, y: -110, q: null };
}
/** Ducted unit by its drawing: the clearances of the manufacturer that a wall breaks — [{ side, need }]. */
function acTight(e) {
  const r = acExact(e),
    s = r && acdSvc(r);
  if (!s) return [];
  const w = r.meta.w / 2,
    [y0, y1] = r.meta.body;
  return [
    ['стороны подключений и электроотсека', s.conn, w + 1, w + s.conn],
    ['другой стороны', s.far, -w - s.far, -w - 1]
  ]
    .filter(([, , a, b]) => {
      const q = [LP(e, a, y0), LP(e, b, y0), LP(e, b, y1), LP(e, a, y1)];
      return query('wall', v => v.a && v.b).some(v =>
        Array.from({ length: 41 }, (_, i) => P(v.a.x + ((v.b.x - v.a.x) * i) / 40, v.a.y + ((v.b.y - v.a.y) * i) / 40))
          .concat(q.flatMap((c, i) => (segSeg(c, q[(i + 1) % 4], v.a, v.b) ? [mid(q[0], q[2])] : [])))
          .some(c => inPoly(c, q))
      );
    })
    .map(([side, need]) => ({ side, need }));
}
function acBuild(e, mb) {
  const D = acDim(e),
    z = acZ(e),
    cap = acCap(e);
  const W = '#f4f5f6',
    GR = '#2b2f35';
  const L_ = (x, y, zz) => {
    const q = LP(e, x, y);
    return [q.x, q.y, zz];
  };
  const st = { grilles: 0, flex: 0 };
  const box = (x0, y0, z0, x1, y1, z1, col, op) => {
    const q = [L_(x0, y0, z0), L_(x1, y0, z0), L_(x1, y1, z0), L_(x0, y1, z0)];
    prism3(mb, q, [0, 0, z1 - z0], col, op);
  };
  if (e.kind === 'split') {
    const [w, d, h] = D;
    // the LG model, scaled evenly by the width of the unit of this power (k = w / 998); the top of the casing stays where it was
    const rec = acSplitRec(),
      sm = rec ? libModel(rec.id) : null,
      k = rec ? w / rec.meta.w : 1,
      zt = z + h - (rec ? rec.meta.h : 0) * k;
    if (sm) {
      mb.tag(`Внутренний блок ${cap} кВт`);
      libModelPut(mb, sm, ['body'], (x, y, zz) => {
        const q = L_(x * k, y * k, 0);
        return [q[0], q[1], zt + zz * k];
      });
    }
  } else if (e.kind === 'duct') {
    const [w, d, h] = D,
      rec = acRec(e),
      zSlab = Math.max(z + h + 50, lvCur().h + lvCur().top - (lvCur().slab || 200));
    if (rec) {
      const L0 = (x, y, zz) => L_(x, y, z + zz);
      const o = {
        bot: acBot(e),
        filt: e.filt !== '0',
        pump: acDrainId(e) === 'pump',
        fresh: e.fresh === '1' && !!acExact(e)
      };
      acdPut(mb, rec, o, L0);
      acdRods(mb, rec, L0, zSlab - z);
    } else {
      mb.tag(`Канальный блок ${cap} кВт`);
      box(-w / 2, 0, z, w / 2, d, z + h, '#c7ccd2');
      mb.tag('Подвесы (шпильки М8)');
      for (const [x, y] of [
        [-w / 2 + 30, 30],
        [w / 2 - 30, 30],
        [-w / 2 + 30, d - 30],
        [w / 2 - 30, d - 30]
      ]) {
        const q = L_(x, y, 0);
        mb.box(q[0] - 4, q[1] - 4, z + h, q[0] + 4, q[1] + 4, zSlab, '#9aa1a9');
      }
    }
    acChambers(e, mb, box, L_, z, w, d, h);
    if (acSup(e) === 'grille') {
      const sd = +e.sdist || 1500,
        gl = +e.gl || 1000;
      mb.tag('Камера статического давления (приток)');
      if (rec) box(-w / 2, d, z, w / 2, d + 300, z + h, '#b9c0c8');
      else box(-w / 2 + 40, d, z + 20, w / 2 - 40, d + 300, z + h - 10, '#b9c0c8');
      mb.tag('Воздуховод приточный (утеплённый)');
      box(-gl / 2, d + 300, z + 40, gl / 2, d + sd - 150, z + h - 30, '#a9b0b8');
      mb.tag('Пленум решётки');
      box(-gl / 2 - 20, d + sd - 150, (S.ceil || 2700) + 5, gl / 2 + 20, d + sd + 50, z + h - 30, '#a9b0b8');
      mb.tag(`Щелевая решётка приточная ${gl} мм`);
      box(-gl / 2, d + sd - 80, (S.ceil || 2700) - 6, gl / 2, d + sd + 30, S.ceil || 2700, W);
      for (let k = 0; k < 3; k++)
        box(
          -gl / 2 + 20,
          d + sd - 65 + k * 32,
          (S.ceil || 2700) - 7,
          gl / 2 - 20,
          d + sd - 50 + k * 32,
          (S.ceil || 2700) - 6,
          GR
        );
      st.grilles++;
    }
    if (acRet(e) === 'grille') {
      const G = acRetGrille(e);
      mb.tag('Возвратная решётка с фильтром 600×300');
      box(G.x - 300, G.y - 150, (S.ceil || 2700) - 6, G.x + 300, G.y + 150, S.ceil || 2700, W);
      for (let k = 0; k < 8; k++)
        box(
          G.x - 280,
          G.y - 135 + k * 35,
          (S.ceil || 2700) - 7,
          G.x + 280,
          G.y - 120 + k * 35,
          (S.ceil || 2700) - 6,
          GR
        );
      if (G.q) {
        // the box between the opening of the unit and the grille: over the flange behind the unit, or a funnel under the bottom opening
        mb.tag('Короб возвратной решётки');
        const c = S.ceil || 2700,
          R = (y0, y1, zz, hw) => [
            [G.x - hw, y0, zz],
            [G.x + hw, y0, zz],
            [G.x + hw, y1, zz],
            [G.x - hw, y1, zz]
          ],
          [qw, qh] = G.q.size;
        if (G.q.dir[2])
          acdSleeve(
            mb,
            '#b9c0c8',
            R(G.y - 150, G.y + 150, c, 300),
            R(G.q.p[1] - qh / 2, G.q.p[1] + qh / 2, z, qw / 2),
            L_
          );
        else
          acdSleeve(
            mb,
            '#b9c0c8',
            R(-300, 0, c, Math.max(300, qw / 2)),
            R(-300, 0, z + h, Math.max(300, qw / 2)),
            L_,
            true
          );
      } else box(-300, -260, S.ceil || 2700, 300, 40, z + 30, '#b9c0c8', 0.9);
      st.grilles++;
    }
    if (!rec && (e.drain === 'pump' || !e.drain)) {
      mb.tag('Дренажная помпа');
      box(w / 2 - 160, d - 120, z - 90, w / 2 - 40, d - 20, z, '#eef0f2');
    }
  } else {
    const [w, d, h] = D;
    const pn = cap >= 7 ? 950 : 620;
    const crec = acCasRec(e);
    if (crec) {
      // one-way cassette (LG model): the panel bottom of the model is 20 mm under the plane of the unit, as the panel of the four-way one
      const cm = libModel(crec.id);
      if (cm) {
        mb.tag(`Кассетный однопоточный блок ${w}×${d}`);
        libModelPut(mb, cm, ['body'], (x, y, zz) => {
          const q = L_(x, d / 2 + y, 0);
          return [q[0], q[1], z - 20 + zz];
        });
      }
    } else {
      mb.tag(`Кассетный блок ${cap} кВт`);
      box(-w / 2, -w / 2 + d / 2, z, w / 2, w / 2 + d / 2, z + h, '#c7ccd2');
      mb.tag(`Декоративная панель ${pn}×${pn}`);
      box(-pn / 2, -pn / 2 + d / 2, z - 20, pn / 2, pn / 2 + d / 2, z, W);
      mb.tag('Выходы воздуха');
      for (const [x0, y0, x1, y1] of [
        [-pn / 2 + 40, -pn / 2 + d / 2 + 20, pn / 2 - 40, -pn / 2 + d / 2 + 70],
        [-pn / 2 + 40, pn / 2 + d / 2 - 70, pn / 2 - 40, pn / 2 + d / 2 - 20],
        [-pn / 2 + 20, -pn / 2 + d / 2 + 90, -pn / 2 + 70, pn / 2 + d / 2 - 90],
        [pn / 2 - 70, -pn / 2 + d / 2 + 90, pn / 2 - 20, pn / 2 + d / 2 - 90]
      ])
        box(x0, y0, z - 21, x1, y1, z - 20, GR);
      mb.tag('Решётка забора с фильтром');
      box(-pn * 0.28, -pn * 0.28 + d / 2, z - 21, pn * 0.28, pn * 0.28 + d / 2, z - 20.5, '#e4e6e9');
    }
  }
  acDetail(e, mb, box, L_, z);
  // outdoor unit
  const O = acOutF(e);
  let ob_ = null;
  if (O) {
    const [ow, od, oh] = ACD.out[cap];
    const Lo = (x, y, zz) => {
      const q = add(add(O.p, mul(O.s, x)), mul(O.f, y));
      return [q.x, q.y, zz];
    };
    const ob = (x0, y0, z0, x1, y1, z1, col) =>
      prism3(mb, [Lo(x0, y0, z0), Lo(x1, y0, z0), Lo(x1, y1, z0), Lo(x0, y1, z0)], [0, 0, z1 - z0], col);
    ob_ = ob;
    mb.tag(`Наружный блок ${cap} кВт`);
    ob(-ow / 2, -od - 120, O.z, ow / 2, -120, O.z + oh, '#eceef0');
    mb.tag('Решётка вентилятора');
    mb.smooth(true);
    const c = Lo(-ow * 0.12, -od - 121, O.z + oh / 2);
    const c2 = Lo(-ow * 0.12, -od - 130, O.z + oh / 2);
    mb.tube(c, c2, oh * 0.38, '#3d4248', 28);
    mb.smooth(false);
    mb.tag(e.out.mount === 'basket' ? 'Корзина (защитный короб)' : 'Кронштейны на фасад');
    if (e.out.mount === 'basket') {
      ob(-ow / 2 - 80, -od - 200, O.z - 40, ow / 2 + 80, 0, O.z - 20, '#5d646c');
      ob(-ow / 2 - 80, -od - 200, O.z - 20, -ow / 2 - 60, 0, O.z + oh + 60, '#5d646c');
      ob(ow / 2 + 60, -od - 200, O.z - 20, ow / 2 + 80, 0, O.z + oh + 60, '#5d646c');
      for (let x = -ow / 2 - 60; x < ow / 2 + 60; x += 60)
        ob(x, -od - 200, O.z - 20, x + 8, -od - 192, O.z + oh + 60, '#5d646c');
    } else {
      for (const x of [-ow / 2 + 80, ow / 2 - 80]) ob(x - 20, -od - 160, O.z - 40, x + 20, 0, O.z, '#5d646c');
    }
  }
  if (O) acOutDetail(e, mb, ob_);
  // line set
  const LS = acLineSet(e);
  if (LS) {
    const pp = acPipes(e),
      { off, sepF, sepD } = LS;
    const rp = roundPath(off(-14, 0), 120).pts,
      rg = roundPath(off(14, 0), 120).pts;
    if (!sepF) {
      mb.tag(`Медь ${pp[0]} (жидкость) в изоляции 9 мм`);
      mb.sweep(rp, pp[2] / 2 + 9, '#2e9d4a', 14);
      mb.tag(`Медь ${pp[1]} (газ) в изоляции 9 мм`);
      mb.sweep(rg, pp[3] / 2 + 9, '#2e9d4a', 14);
      mb.tag('Кабель межблочный');
      mb.sweep(roundPath(off(0, 28), 120).pts, 5, '#3d4248', 10);
    }
    if (!sepD) {
      const dd = acExact(e) ? acPortW(e, 'cond').d : 16;
      mb.tag(`Дренаж Ø${dd}`);
      mb.sweep(roundPath(off(0, -38), 120).pts, dd / 2, '#e6b800', 12);
    }
  }
  return st;
}
export function acChecks(e) {
  const out = [];
  const L = acLen(e) / 1000,
    cap = acCap(e);
  const max = cap >= 5 ? 25 : 15;
  if (!e.out && e.fc !== 'water')
    out.push(['warn', 'Не задан наружный блок — укажите место (фасад, балкон, корзина).']);
  if (e.fc === 'water')
    out.push([
      'info',
      'Фанкойл: подача и обратка теплоносителя / холодоносителя от чиллера или котла, узел обвязки с клапаном и балансировкой, дренаж.'
    ]);
  else {
    if (L > max) out.push(['bad', `Трасса ${fmtNum(L, 1)} м длиннее допустимой ${max} м для ${cap} кВт.`]);
    if (L > 5)
      out.push([
        'info',
        `Трасса ${fmtNum(L, 1)} м: дозаправка хладагентом ≈${Math.round((L - 5) * 20)} г (сверх 5 м заводской заправки).`
      ]);
    if (L < 3) out.push(['info', 'Трасса короче 3 м — шумно и плохо для компрессора; сделайте петлю или 3 м.']);
  }
  const D = acDim(e);
  if (e.kind === 'split') {
    const top = acZ(e) + D[2];
    if ((S.ceil || 2700) - top < 150)
      out.push(['warn', `До потолка ${Math.round((S.ceil || 2700) - top)} мм — нужно ≥ 150 мм для забора воздуха.`]);
  }
  if (e.kind !== 'split') {
    const hs = query('rhatch', h => h.plane === 'ceil' && dist(h.p, e.p) < 1200 && h.w >= 500 && h.h >= 500);
    if (!hs.length)
      out.push(['warn', `${ACK[e.kind]}: нужен сервисный люк в потолке ≥ 600×600 под блоком (фильтр, помпа, плата).`]);
  }
  const rx = acRec(e);
  if (rx && !acExact(e))
    out.push([
      'info',
      `Проёмы и подключения — как в проекте, сделанном до v59.261; по чертежу ${acModel(e).drw || 'производителя'} подача ${acdPort(rx, 'sup').size.join('×')}, забор ${acdPort(rx, 'ret').size.join('×')}, трубы с другой стороны. Перейти — свойство «Проёмы и подключения».`
    ]);
  for (const t of acTight(e))
    out.push(['warn', `Зона обслуживания: от ${t.side} до стены меньше ${t.need} мм (${acdSvc(rx).src}).`]);
  if (e.fresh === '1' && acExact(e))
    out.push([
      'info',
      'Приток свежего воздуха в блок — не больше 10 % расхода блока, через фильтр, вентилятор притока — вместе с блоком (руководство Midea, стр. 14).'
    ]);
  if (acModel(e) && acModel(e).est) out.push(['info', `${acModel(e).n}: нет в документах — ${acModel(e).est}.`]);
  if ((e.drain || '') === 'out')
    out.push([
      'info',
      'Дренаж на фасад: в МКД часто запрещено — уточните в УК; лучше в канализацию через сухой гидрозатвор.'
    ]);
  if (e.drain === 'sewer' && !queryAny('fix', f => f.kind === 'vtrap'))
    out.push(['info', 'Дренаж в канализацию: поставьте гидрозатвор для кондиционера (сухой сифон) рядом с трассой.']);
  if (!powerNear(e))
    out.push([
      e.kind === 'split' ? 'info' : 'warn',
      `Нет питания внутреннего блока (≈ ${unitPower(e)} Вт на систему): электровывод или розетка рядом, либо кабель от щита (C16 для 2,5–3,5 кВт, C20–C25 для 5–7 кВт).`
    ]);
  out.push(...climChecks(e));
  return out;
}
XT.ac = {
  /** The line set the unit draws itself, for the studs of the framed walls. */
  frameBodies: acFrameBodies,
  /** The height of the bottom of the unit (`z`): the top of the body not above the top of the wall (a wall unit) / the underside of the slab (the others). */
  zLim: (e, k) => {
    if (k !== 'z' || (e.kind !== 'split' && e.kind !== 'duct')) return null;
    return {
      lo: 0,
      hi: spanTop(e.p) - acDim(e)[2],
      why: e.kind === 'split' ? 'верха стены (низа плиты)' : 'низа плиты',
      whyLo: 'пола'
    };
  },
  /** Miniature of a row: the unit itself for its own rows «… кондиционер / сплит-система»; the flexible insert, the chambers, the breaker are its parts. */
  specThumb: (e, row) =>
    /^(Канальный|Настенная|Кассетный|Напольный|Колонный) (кондиционер|сплит)/i.test(row.name || ''),
  /** concealed units (ducted, cassette in a GKL ceiling) need a service hatch — see revision-hatches.js */
  needsAccess: e =>
    e.kind !== 'split' ? `${ACK[e.kind]} за потолком — нужен сервисный люк ≥ 600×600 (фильтр, помпа, плата)` : null,
  accessPoints: e => {
    const r = acExact(e),
      h = r && acdHatch(r);
    return [{ p: h ? LP(e, h[0], h[1]) : e.p, z: acZ(e) + (e.kind === 'duct' ? acDim(e)[2] / 2 : 0) }];
  },
  layer: 'Кондиционирование',
  prims: e => closedSegs(acPoly(e)),
  dist: (e, p) => (inPoly(p, acPoly(e)) ? -0.3 : e.out && dist(p, e.out.p) < 400 ? -0.2 : null),
  inside: (e, p) => inPoly(p, acPoly(e)),
  keys: e => [
    { p: e.p, k: 'ins' },
    ...(e.out ? [{ p: e.out.p, k: 'end' }] : []),
    ...acSpigots(e).map(q => ({ p: P(q.p[0], q.p[1]), k: 'end' }))
  ],
  sample: e => [...acPoly(e), ...(e.out ? [e.out.p] : [])],
  portsOf: hvPorts,
  followPorts: hvFollow,
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
    if (e.out) {
      n.out = { ...e.out, p: f(e.out.p) };
    }
    if (e.route) n.route = e.route.map(f);
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        if (e.kind === 'split') {
          const pl = placeOnWall(p, 'wall');
          if (pl.host && dist(pl.p, p) < 400) {
            n.p = pl.p;
            n.rot = pl.rot;
            return;
          }
        }
        n.p = p;
      })
    },
    ...(e.out
      ? [
          {
            p: e.out.p,
            apply: set((n, p) => {
              n.out = { ...n.out, p };
            })
          }
        ]
      : []),
    ...(e.route || []).map((q, i) => ({
      p: q,
      apply: set((n, p) => {
        n.route[i] = p;
      })
    }))
  ],
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : '#62c7f0';
    ctx.save();
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = o.hover ? 2.2 : 1.4;
    if (e.kind !== 'split') ctx.setLineDash([7, 4]);
    if (acRec(e)) acPlan(e, ghost, o);
    else {
      pathPoly(acPoly(e));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (e.kind === 'duct') {
      const D = acDim(e);
      const bq = acBot(e) ? acOpen(e, 'ret') : null;
      for (const [on, y0, y1, sy] of [
        [acSup(e) === 'cam', D[1], D[1] + acCH(e, 'sup'), acSysOf(e, 'sysS')],
        [
          acRet(e) === 'cam',
          bq ? bq.p[1] - bq.size[1] / 2 : -acCH(e, 'ret'),
          bq ? bq.p[1] + bq.size[1] / 2 : 0,
          acSysOf(e, 'sysR')
        ]
      ]) {
        if (!on) continue;
        ctx.strokeStyle = ghost ? C.ghost : sysOf(sy || '').col;
        pathPoly([
          LP(e, -D[0] / 2 + 20, y0),
          LP(e, D[0] / 2 - 20, y0),
          LP(e, D[0] / 2 - 20, y1),
          LP(e, -D[0] / 2 + 20, y1)
        ]);
        ctx.stroke();
      }
      for (const q of acSpigotsL(e)) {
        ctx.strokeStyle = ghost ? C.ghost : sysOf(q.sys || '').col;
        const r = q.shape === 'rect' ? q.w / 2 : q.d / 2,
          y0 = q.y - q.dir[1] * 70;
        if (Math.abs(q.dir[1]) < 0.5) {
          // a spigot that looks down (the bottom intake) or to the side (the fresh air)
          const a = q.dir[2] ? r : ACD_FRESH / 2,
            b = q.dir[2] ? q.hh / 2 : r,
            c0 = q.x - (q.dir[2] ? 0 : (q.dir[0] * ACD_FRESH) / 2);
          pathPoly([LP(e, c0 - a, q.y - b), LP(e, c0 + a, q.y - b), LP(e, c0 + a, q.y + b), LP(e, c0 - a, q.y + b)]);
          ctx.stroke();
          continue;
        }
        pathPoly([LP(e, q.x - r, y0), LP(e, q.x + r, y0), LP(e, q.x + r, q.y), LP(e, q.x - r, q.y)]);
        ctx.stroke();
      }
      // the flow arrow through the unit
      ctx.fillStyle = ghost ? C.ghost : sysOf(acSysOf(e, 'sysS') || '').col;
      const t = LP(e, 0, D[1] * 0.85),
        b0 = LP(e, -60, D[1] * 0.55),
        b1 = LP(e, 60, D[1] * 0.55);
      pathPoly([t, b0, b1]);
      ctx.fill();
      ctx.strokeStyle = c;
    }
    if (e.kind === 'duct' && acRet(e) === 'grille') {
      const G = acRetGrille(e);
      pathPoly([
        LP(e, G.x - 300, G.y - 150),
        LP(e, G.x + 300, G.y - 150),
        LP(e, G.x + 300, G.y + 150),
        LP(e, G.x - 300, G.y + 150)
      ]);
      ctx.stroke();
    }
    if (e.kind === 'duct' && acSup(e) === 'grille') {
      const D = acDim(e),
        sd = +e.sdist || 1500,
        gl = +e.gl || 1000;
      pathPoly([
        LP(e, -gl / 2, D[1] + sd - 80),
        LP(e, gl / 2, D[1] + sd - 80),
        LP(e, gl / 2, D[1] + sd + 30),
        LP(e, -gl / 2, D[1] + sd + 30)
      ]);
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      pathPoly([LP(e, 0, D[1]), LP(e, 0, D[1] + sd - 80)], false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const O = acOutF(e);
    if (O) {
      const [ow, od] = ACD.out[acCap(e)];
      const q = [
        [-ow / 2, -od - 120],
        [ow / 2, -od - 120],
        [ow / 2, -120],
        [-ow / 2, -120]
      ].map(([x, y]) => add(add(O.p, mul(O.s, x)), mul(O.f, y)));
      pathPoly(q);
      ctx.stroke();
      const m = add(add(O.p, mul(O.s, -ow * 0.12)), mul(O.f, -od / 2 - 120));
      const s = w2s(m);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(3, od * 0.4 * view.k), 0, TAU);
      ctx.stroke();
    }
    const R = acRoute(e);
    if (R.length > 1 && !(acHasLine(e, 'freon') && acHasLine(e, 'drain'))) {
      ctx.setLineDash([10, 3, 2, 3]);
      pathPoly(
        R.map(r => r.p),
        false
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!ghost && view.k > 0.05) {
      ovDraw('ufh', () => {
        const s = w2s(LP(e, 0, acDim(e)[1] + 120));
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${e.name || 'К'} ${String(acCap(e)).replace('.', ',')} кВт${e.out ? ` · трасса ${fmtNum(acLen(e) / 1000, 1)} м` : ''}`,
          s.x,
          s.y
        );
      });
    }
    ctx.restore();
    climDrawPorts(e, ghost);
  },
  k3: e => [S.ceil, lvCur().h, acModelReady(e), acZ(e)],
  build3(e) {
    const mb = MB();
    acBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `${ACK[e.kind]} ${String(acCap(e)).replace('.', ',')} кВт`,
  panel(e) {
    if (e.z == null) e.z = Math.round(acZ(e));
    // the flange sizes the model has are shown in the fields (the catalogue figure until they are set)
    if (e.kind === 'duct') {
      const s_ = acFlange(e, 'sup'),
        r_ = acFlange(e, 'ret');
      if (e.sw == null) e.sw = s_[0];
      if (e.sh == null) e.sh = s_[1];
      if (e.rw == null) e.rw = r_[0];
      if (e.rh == null) e.rh = r_[1];
    }
    return xGroups(e, [
      [
        'Кондиционер',
        `${String(acCap(e)).replace('.', ',')} кВт`,
        [
          ['Тип', 'kind', 's', Object.entries(ACK)],
          [
            'Агрегат',
            'fc',
            's',
            [
              ['', 'кондиционер (фреон, наружный блок)'],
              ['water', 'фанкойл (вода: охлаждение и нагрев)']
            ]
          ],
          ...(e.fc === 'water'
            ? [
                [
                  'Трубы',
                  'fcp',
                  's',
                  [
                    ['', '2-трубный (один контур)'],
                    ['4', '4-трубный (отопление Т1/Т2 + холод Т11/Т21)']
                  ]
                ],
                ...(e.fcp === '4'
                  ? []
                  : [
                      [
                        'Контур 2-трубного',
                        'fcc',
                        's',
                        [
                          ['', 'отопление Т1/Т2'],
                          ['cool', 'холод Т11/Т21']
                        ]
                      ]
                    ])
              ]
            : []),
          ...(e.kind === 'cassette'
            ? [
                [
                  'Кассета',
                  'cas',
                  's',
                  [
                    ['', 'четырёхпоточная (панель по мощности)'],
                    ['1420', 'однопоточная 1420×500×252'],
                    ['1100', 'однопоточная 1100×500×240']
                  ]
                ]
              ]
            : []),
          ['Мощность охлаждения', 'cap', 's', ACCAP.map(c => [c, String(c).replace('.', ',') + ' кВт'])],
          ['Нагрев, кВт (пусто — по типу)', 'heat', 't'],
          [
            'Работает на нагрев зимой',
            'heatOn',
            's',
            [
              ['', 'да'],
              ['0', 'нет (только охлаждение)']
            ]
          ],
          ['Расход воздуха, м³/ч (пусто — по мощности)', 'flow', 't'],
          ...(e.kind === 'split'
            ? [
                [
                  'Установка',
                  'mnt',
                  's',
                  [
                    ['', 'настенный, под потолком'],
                    ['floor', 'напольно-потолочный у пола (консоль)']
                  ]
                ]
              ]
            : []),
          ['Обозначение', 'name', 't'],
          ['Отметка низа блока, мм', e.kind === 'cassette' ? 'z' : 'z', 'n'],
          ['Поворот, °', 'rotd', 'n'],
          ...(e.kind === 'duct'
            ? [
                [
                  'Модель',
                  'model',
                  's',
                  [
                    ['', 'по мощности (типовой блок)'],
                    ...Object.entries(AC_CAT).map(([k, v]) => [k, `${v.n} · ${String(v.cap).replace('.', ',')} кВт`])
                  ]
                ],
                ...acRecRows(e),
                ['Расход, м³/ч', 'flow', 'n'],
                ['Подача воздуха', 'supply', 's', ['cam', 'rect', 'grille'].map(k => [k, AC_SIDE[k]])],
                ...(acSup(e) === 'cam'
                  ? [
                      ['· патрубков', 'cn', 'n'],
                      ['· Ø патрубков', 'cd', 's', [100, 125, 160, 200, 250, 315].map(d => [d, 'Ø' + d])],
                      ['· глубина камеры, мм', 'ch', 'n']
                    ]
                  : acSup(e) === 'rect'
                    ? [
                        ['· ширина фланца, мм', 'sw', 'n'],
                        ['· высота фланца, мм', 'sh', 'n']
                      ]
                    : [
                        ['· до решётки, мм', 'sdist', 'n'],
                        ['· длина решётки, мм', 'gl', 'n']
                      ]),
                ['· система', 'sysS', 's', [['', 'авто'], ...S.vent.systems.map(x => [x.id, `${x.id} · ${x.name}`])]],
                ['Забор воздуха', 'ret', 's', ['cam', 'rect', 'grille', 'free'].map(k => [k, AC_SIDE[k]])],
                ...(acRet(e) === 'cam'
                  ? [
                      ['· патрубков ', 'rn', 'n'],
                      ['· Ø патрубков ', 'rd', 's', [100, 125, 160, 200, 250, 315].map(d => [d, 'Ø' + d])],
                      ['· глубина камеры, мм ', 'rch', 'n']
                    ]
                  : acRet(e) === 'rect'
                    ? [
                        ['· ширина фланца, мм ', 'rw', 'n'],
                        ['· высота фланца, мм ', 'rh', 'n']
                      ]
                    : []),
                ...(acRet(e) === 'cam' || acRet(e) === 'rect'
                  ? [
                      [
                        '· система ',
                        'sysR',
                        's',
                        [['', 'авто'], ...S.vent.systems.map(x => [x.id, `${x.id} · ${x.name}`])]
                      ]
                    ]
                  : [])
              ]
            : []),
          [
            'Дренаж',
            'drain',
            's',
            [
              ['sewer', 'в канализацию (сухой гидрозатвор)'],
              ['pump', 'дренажная помпа → канализация'],
              ['out', 'на фасад']
            ]
          ]
        ]
      ],
      [
        'Наружный блок',
        e.out
          ? `${e.out.mount === 'basket' ? 'в корзине' : e.out.mount === 'balcony' ? 'на балконе' : 'на фасаде'}`
          : 'не задан',
        e.out
          ? xRows(e, [
              [
                'Крепление',
                'out.mount',
                's',
                [
                  ['facade', 'кронштейны на фасад'],
                  ['basket', 'корзина (короб)'],
                  ['balcony', 'балкон / лоджия (на полу)']
                ]
              ],
              ['Отметка низа, мм', 'out.z', 'n'],
              ['Поворот, °', 'outrotd', 'n']
            ])
          : `<dt></dt><dd class="hint">Укажите место при вставке или командой заново.</dd>`
      ],
      [
        'Трасса',
        `${fmtNum(acLen(e) / 1000, 1)} м`,
        `${cR('Медь', `${acPipes(e)[0]} + ${acPipes(e)[1]}`)}${cR('Точек поворота', (e.route || []).length)}${S.ents
          .filter(l => l.type === 'acl' && l.ac === e.id)
          .map(l =>
            cR(
              l.kind === 'drain' ? 'Дренаж отдельно' : 'Фреон отдельно',
              `${(l.kind === 'drain' ? aclLen(l) : aclLen(l)) / 1000 > 0 ? fmtNum(aclLen(l) / 1000, 1) + ' м' : '—'}${l.kind === 'drain' ? ' · мин. i ' + (aclMinSlope(l) * 100).toFixed(1).replace('.', ',') + ' %' : ''}`
            )
          )
          .join(
            ''
          )}<dt></dt><dd><button class="btn" data-xa="acpt">+ Точка трассы</button> <button class="btn" data-xa="acclr">Прямая трасса</button></dd><dt></dt><dd><button class="btn" data-xa="acsplit" title="Отдельные трассы: фреон (медь в изоляции, кабель) и дренаж с уклоном до гидрозатвора">Развести фреон и дренаж отдельно</button></dd>`
      ],
      ['Питание', powerNear(e) ? 'есть' : 'нет', powerRows(e)],
      ['Управление', climCtlSummary(e), climCtlRows(e)],
      [
        'Проверки',
        '',
        acChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'outrotd' && e.out) e.out.rot = v * D2R;
    if (p === 'kind') {
      e.z = null;
      if (v !== 'split' && !e.drain) e.drain = 'pump';
    }
    if (p === 'mnt') e.z = v === 'floor' ? 100 : null;
    if (p === 'fcp' && v === '') delete e.fcp;
    if (p === 'fcc' && v === '') delete e.fcc;
    if (p.startsWith('ctl.')) climSync(e);
    if (p === 'fc' && v === 'water' && e.out) e.outOld = e.out;
    if (p === 'fc' && v === 'water') e.out = null;
    if (p === 'fc' && v === '' && e.outOld) e.out = e.outOld;
    if (p === 'model' && AC_CAT[v]) {
      e.cap = AC_CAT[v].cap;
      e.flow = AC_CAT[v].q;
      // the outlets of another model: its own flange sizes; a model with a drawing is connected by it
      for (const k of ['sw', 'sh', 'rw', 'rh']) delete e[k];
      if (AC_CAT[v].mdl) e.cx = '1';
      else for (const k of ['cx', 'rin', 'drs', 'filt', 'fresh', 'svc']) delete e[k];
    }
    if (p === 'cx' || p === 'rin') for (const k of ['sw', 'sh', 'rw', 'rh']) delete e[k];
    for (const k of ['cx', 'rin', 'drs', 'filt', 'fresh', 'svc']) if (p === k && v === '') delete e[k];
    for (const k of ['supply', 'ret', 'sysS', 'sysR', 'model']) if (p === k && v === '') delete e[k];
  },
  action(e, a) {
    if (a === 'acsplit') return acSplitLines(e);
    if (a === 'unitpwr') return addPower(e);
    if (a === 'acflex' || a === 'acrigid') {
      const n = flexConnect(e, null, { rigid: a === 'acrigid' });
      log(n ? `Подводок: ${n}` : flexConnect.why, !n);
      return;
    }
    pushUndo();
    if (a === 'acclr') e.route = [];
    if (a === 'acpt') {
      const R = acRoute(e);
      const A = R[R.length - 2].p,
        B = R[R.length - 1].p;
      e.route = [...(e.route || []), mid(A, B)];
    }
    changed();
  },
  fields: e => [],
  spec(e, put) {
    const cap = acCap(e),
      pp = acPipes(e),
      L = (acLen(e) / 1000) * 1.1 + 1,
      S_ = 'Кондиционирование';
    put(
      S_,
      'ac' + e.kind + cap,
      {
        name:
          e.fc === 'water'
            ? `Фанкойл ${ACK[e.kind]
                .replace(/^Настенная сплит-система/, 'настенный')
                .replace(/кондиционер /i, '')
                .toLowerCase()} ${String(cap).replace('.', ',')} кВт холод / ${String(e.heat || Math.round(cap * 15) / 10).replace('.', ',')} кВт тепло`
            : `${ACK[e.kind]} ${String(cap).replace('.', ',')} кВт (внутр. + наружн. блок)`,
        u: e.fc === 'water' ? 'шт' : 'компл'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    climSpec(e, put);
    if (!acHasLine(e, 'freon') && e.fc !== 'water') {
      put(S_, 'acp' + pp[0] + pp[1], { name: `Медная труба ${pp[0]} + ${pp[1]} в изоляции 9 мм, м`, u: 'м' }, r => {
        r.q = Math.round((r.q + L) * 10) / 10;
        r.ids.push(e.id);
      });
      put(S_, 'accb', { name: 'Кабель межблочный ВВГнг(А)-LS 4×1,5, м', u: 'м' }, r => {
        r.q = Math.round((r.q + L) * 10) / 10;
        r.ids.push(e.id);
      });
    }
    const dd = acExact(e) ? acPortW(e, 'cond').d : 16;
    if (!acHasLine(e, 'drain'))
      put(S_, dd === 16 ? 'acdr' : 'acdr' + dd, { name: `Дренажный шланг/труба Ø${dd}, м`, u: 'м' }, r => {
        r.q = Math.round((r.q + L) * 10) / 10;
        r.ids.push(e.id);
      });
    if (e.out)
      put(
        S_,
        'acout' + (e.out.mount || 'facade'),
        {
          name:
            e.out.mount === 'basket'
              ? 'Корзина для наружного блока'
              : e.out.mount === 'balcony'
                ? 'Опоры (подставка) наружного блока'
                : 'Кронштейны наружного блока (пара) + виброопоры',
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    if (!acHasLine(e, 'drain') && (e.drain === 'pump' || (e.kind !== 'split' && !e.drain)))
      put(
        S_,
        acExact(e) ? 'acpumpi' : 'acpump',
        { name: acExact(e) ? 'Насос дренажный, встроенный в канальный блок (опция)' : 'Дренажная помпа', u: 'шт' },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    if (!acHasLine(e, 'drain') && (e.drain === 'sewer' || e.drain === 'pump'))
      put(S_, 'actrap', { name: 'Гидрозатвор сухой для дренажа кондиционера', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.kind === 'duct' && e.model && AC_CAT[e.model])
      put(S_, 'acm' + e.model, { name: `Канальный кондиционер ${AC_CAT[e.model].n}`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.kind === 'duct') {
      const n = Math.round(+e.cn || 3),
        rn = Math.round(+e.rn || 2);
      if (acSup(e) === 'cam')
        put(S_, `accs${n}-${e.cd}`, { name: `Камера подачи с ${n} патрубками Ø${+e.cd || 160}`, u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      for (const q of acSpigotsL(e))
        if (q.shape === 'rect')
          put(
            S_,
            `acfl${q.w}-${q.hh}`,
            { name: `Вставка гибкая прямоугольная ${q.w}×${q.hh} на фланец блока`, u: 'шт' },
            r => {
              r.q++;
              r.ids.push(e.id);
            }
          );
      put(S_, 'achang', { name: 'Шпилька М8 + виброподвес, комплект', u: 'компл' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      if (acRet(e) === 'cam')
        put(S_, `accr${rn}-${e.rd}`, { name: `Камера забора с ${rn} патрубками Ø${+e.rd || 200}`, u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
    }
    if (e.kind === 'duct' && acRet(e) === 'grille')
      put(S_, 'acgr', { name: 'Решётка возвратная 600×300 с фильтром', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.kind === 'duct' && acSup(e) === 'grille') {
      put(S_, 'acksd', { name: 'Камера статического давления (пленум) приточная', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      put(
        S_,
        'acgl' + (e.gl || 1000),
        { name: `Щелевая решётка приточная L=${e.gl || 1000} мм, 3 щели, с пленумом`, u: 'шт' },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
      put(S_, 'acdu', { name: 'Воздуховод приточный утеплённый, м', u: 'м' }, r => {
        r.q = Math.round((r.q + (+e.sdist || 1500) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
    }
    if (e.kind === 'cassette')
      put(
        S_,
        'accp',
        {
          name: ACCAS[e.cas]
            ? `Декоративная панель однопоточного кассетного блока ${ACCAS[e.cas][0]}×${ACCAS[e.cas][1]}`
            : `Декоративная панель кассетного блока ${cap >= 7 ? '950×950' : '620×620'}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
  }
};
/** Plan of a ducted unit by its drawing: the body with the electrical box, the flanges, the brackets with the rods, the unions; the service zone of the maker. */
function acPlan(e, ghost, o) {
  const rec = acRec(e),
    main = ctx.strokeStyle,
    lw = ctx.lineWidth;
  for (const t of acdPlan(rec, acBot(e))) {
    // the unions of a unit of an old project stand on the old side: the pipes of the project come there
    ctx.setLineDash(t.k === 'bot' ? [3, 3] : [7, 4]);
    ctx.lineWidth = t.k === 'body' ? lw : lw * 0.6;
    pathPoly(t.q.map(([x, y]) => LP(e, x, y)));
    ctx.stroke();
    if (t.c) {
      const s = w2s(LP(e, t.c[0], t.c[1]));
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(1.2, 5 * view.k), 0, TAU);
      ctx.stroke();
    }
  }
  const s = acdSvc(rec);
  if (!ghost && s && acExact(e) && (e.svc === '1' || (o && o.sel))) {
    const w = rec.meta.w / 2,
      [y0, y1] = rec.meta.body,
      [hx, hy] = acdHatch(rec),
      r = s.hatch / 2;
    ctx.strokeStyle = C.dim || main;
    ctx.lineWidth = lw * 0.6;
    ctx.setLineDash([10, 3, 2, 3]);
    pathPoly([LP(e, -w - s.far, y0), LP(e, w + s.conn, y0), LP(e, w + s.conn, y1), LP(e, -w - s.far, y1)]);
    ctx.stroke();
    const q = [LP(e, hx - r, hy - r), LP(e, hx + r, hy - r), LP(e, hx + r, hy + r), LP(e, hx - r, hy + r)];
    ctx.setLineDash([4, 3]);
    pathPoly(q);
    ctx.stroke();
    for (const i of [0, 1]) {
      pathPoly([q[i], q[i + 2]], false);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = main;
  ctx.lineWidth = lw;
}
function acPoly(e) {
  const D = acDim(e),
    [y0, y1] = acYRange(e);
  return [
    [-D[0] / 2, y0],
    [D[0] / 2, y0],
    [D[0] / 2, y1],
    [-D[0] / 2, y1]
  ].map(([x, y]) => LP(e, x, y));
}
/** Rows of the properties of a ducted unit built to a drawing. */
function acRecRows(e) {
  const r = acRec(e),
    m = acModel(e);
  if (!r) return [];
  const own = m.drw ? `по чертежу серии ${m.drw}` : 'по чертежу производителя';
  const rows = [
    [
      'Проёмы и подключения',
      'cx',
      's',
      [
        ['1', own],
        ['', 'как в проекте до v59.261 (типовые)']
      ]
    ]
  ];
  if (!acExact(e)) return rows;
  if (acdPort(r, 'retb'))
    rows.push([
      'Забор',
      'rin',
      's',
      [
        ['', 'сзади'],
        ['bot', 'снизу (панели переставлены)']
      ]
    ]);
  rows.push([
    'Дренаж самотёком',
    'drs',
    's',
    [
      ['', 'сторона подключений'],
      ['far', 'другая сторона']
    ]
  ]);
  if (r.parts.includes('filRear'))
    rows.push([
      'Фильтр в блоке',
      'filt',
      's',
      [
        ['', 'есть'],
        ['0', 'нет']
      ]
    ]);
  if (acdPort(r, 'fresh'))
    rows.push([
      'Приток свежего воздуха Ø125',
      'fresh',
      's',
      [
        ['', 'заглушен'],
        ['1', 'подключён']
      ]
    ]);
  if (acdSvc(r))
    rows.push([
      'Зона обслуживания и люк на плане',
      'svc',
      's',
      [
        ['', 'при выборе блока'],
        ['1', 'всегда']
      ]
    ]);
  return rows;
}
function acName() {
  const used = new Set(S.ents.filter(e => e.type === 'ac').map(e => e.name));
  let k = 1;
  while (used.has('К' + k)) k++;
  return 'К' + k;
}
function mkAC() {
  let kind = mkAC.k || 'split',
    cap = mkAC.cap || 3.5,
    ins = null;
  const mk = p => {
    if (kind === 'split') {
      const pl = placeOnWall(p, 'wall');
      if (pl.host && dist(pl.p, p) < 500)
        return { type: 'ac', kind, cap, p: pl.p, rot: pl.rot, host: pl.host, z: null, drain: 'sewer', route: [] };
    }
    return {
      type: 'ac',
      kind,
      cap,
      p,
      rot: mkAC.rot || 0,
      z: null,
      drain: kind === 'split' ? 'sewer' : 'pump',
      route: []
    };
  };
  return {
    name: 'ac',
    base: () => (ins ? ins.p : null),
    prompt: () =>
      ins
        ? 'Наружный блок: точка на фасаде/балконе (Enter — без него):'
        : `${mkAC.fc === 'water' ? 'Фанкойл' : 'Кондиционер'} ${ACK[kind]} ${String(cap).replace('.', ',')} кВт: место внутреннего блока [Сплит/Канальный/Кассетный/Фанкойл/2.5/3.5/5/7]:`,
    hasValue: () => !ins,
    onValue(v) {
      const c = [2.5, 3.5, 5, 7].find(x => Math.abs(x - v) < 0.3);
      if (c) cap = mkAC.cap = c;
    },
    onInput(s) {
      const m = { сплит: 'split', канальный: 'duct', кассетный: 'cassette' };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        kind = mkAC.k = k;
        return true;
      }
      if (/^ф(анкойл)?$/i.test(s.trim())) {
        mkAC.fc = mkAC.fc === 'water' ? '' : 'water';
        log(mkAC.fc ? 'Фанкойл: без наружного блока, охлаждение и нагрев' : 'Кондиционер с наружным блоком');
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!ins) {
        ins = { ...mk(p), ...(mkAC.fc === 'water' ? { fc: 'water' } : {}) };
        // a fan coil has no outdoor unit
        if (ins.fc === 'water') {
          addEnt({ ...ins, out: null, name: acName(), layer: ensureLayer('Кондиционирование') });
          return 'end';
        }
        return;
      }
      const O = { p, z: (S.ceil || 2700) - 900, mount: 'facade', rot: ins.rot || 0 };
      const pl = placeOnWall(p, 'wall');
      if (pl.host && dist(pl.p, p) < 600) {
        O.p = pl.p;
        O.rot = pl.rot + Math.PI;
      }
      addEnt({ ...ins, out: O, name: acName(), layer: ensureLayer('Кондиционирование') });
      return 'end';
    },
    onEnter() {
      if (ins) addEnt({ ...ins, out: null, name: acName(), layer: ensureLayer('Кондиционирование') });
      return 'end';
    },
    preview(cur) {
      if (!ins) drawEnt({ ...mk(cur), name: '' }, 'ghost');
      else drawEnt({ ...ins, out: { p: cur, mount: 'facade' }, name: '' }, 'ghost');
    }
  };
}
/* hatch requirement for concealed AC units */

/* ---------- tools ---------- */
defineTools({
  ac: {
    command: { t: 'КОНДИЦИОНЕР', m: mkAC, a: ['ac', 'кондиционер', 'кондей', 'сплит'] },
    title: 'Кондиционер · КОНДИЦИОНЕР',
    icon: '<rect x="2.5" y="5" width="15" height="6" rx="2"/><path d="M5 13.5l-1 2.5M10 13.5V16M15 13.5l1 2.5"/>',
    help: 'Кондиционер: место внутреннего блока (сплит — у стены), затем наружный блок; Enter — без наружного. Трасса, дренаж, решётки канального — в свойствах.'
  }
});
