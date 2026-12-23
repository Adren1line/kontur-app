/**
 * blocks/furniture/kitchen
 *
 * Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { $, C, TAU, ctx } from '../../core/env.js';
import { P, add, dist, dot, fmtNum, inPoly, mid, mul, nrm, plural, segPt, sub } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { prism3, slabCut } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { byId, wallInfo } from '../building/index.js';
import { spanTop } from '../building/slabs/z-limit.js';
import { libModel, libModelDef, libModelPut, libModelReady } from '../catalog/index.js';
import { defineTools } from '../commands/index.js';
import { pipeInWallZone } from '../plumbing/index.js';
import { DEVK } from '../routing/index.js';
import { cR, esc, openWindow, xGroups } from '../uikit/index.js';
import { captionBox, pathPoly, w2s } from '../view2d/index.js';
import {
  meshGroup,
  oa3Action,
  oa3Attach,
  oa3Btns,
  oaRotX,
  oaRotZ,
  oaShift,
  oaStep,
  oaTravel
} from '../view3d/index.js';
import {
  avArms,
  avBill,
  avChecks,
  avChosen,
  avFieldChanged,
  avFrontKg,
  avFrontLocal,
  avHalves,
  avLiftFields,
  avMdfKg,
  avMech,
  avMechTop,
  avRec
} from './aventos.js';
import { BLUM_DR, BLUM_NL, cabParts, hingesFor } from './cabinets.js';
import { dr3Box, dr3Cut, dr3FrontBores, dr3Handle, dr3HandleSpots, dr3Screws } from './drill-3d.js';
import { drBores, drRows, drillUnit } from './drilling.js';
import { openFurnDraw } from './furniture-drawings.js';
import {
  HW_BOX_UP,
  HW_RUN_UP,
  hwBoxFits,
  hwBoxFrontNote,
  hwCupPockets,
  hwDoorMotion,
  hwDrawerModel,
  hwHingePick,
  hwHingeZs,
  hwLegNote,
  hwLegsPut,
  hwPutDrawer,
  hwPutHinges,
  hwPutLift,
  hwPutLiftArms,
  hwPutRunners,
  hwReady,
  hwRunnerModel
} from './hw-models.js';
import { K3, drawKitchen3D, k3Btns, k3Draw } from './kitchen-3d.js';
import { KFS, KHC, kitApplianceShape, kitFrontPanel, kitGola, kitHandleShape, kitSub } from './kitchen-fronts.js';
import { partCarcass, partCol, partsEditor, partsMesh, partsToCut } from './parts-editor.js';

/* кухня: зона по стенам (прямая, Г, П), модули в отдельном конструкторе — нижние, навесные, пеналы, техника;
   столешница, цоколь, фартук; фурнитура Blum (CLIP top BLUMOTION, LEGRABOX/TANDEMBOX, AVENTOS) и Häfele (опоры, навесы, Gola, LeMans) */
export var KM = {
  b_door: { n: 'Нижний с дверцей', row: 'low', w: [300, 400, 450, 500, 600, 800], g: 'Нижние' },
  b_drawers: { n: 'Нижний с ящиками (3)', row: 'low', w: [300, 400, 450, 500, 600, 800, 900], g: 'Нижние' },
  b_sink: { n: 'Под мойку', row: 'low', w: [500, 600, 800, 900], g: 'Нижние' },
  b_hob: { n: 'Под варочную (ящики)', row: 'low', w: [600, 800, 900], g: 'Нижние' },
  b_corner: { n: 'Угловой (слепой угол, LeMans)', row: 'low', w: [1000, 1050, 1100], g: 'Нижние' },
  b_bottle: { n: 'Бутылочница выдвижная', row: 'low', w: [150, 200, 300], g: 'Нижние' },
  b_oven: { n: 'Под духовой шкаф', row: 'low', w: [600], g: 'Встроенная техника' },
  b_dw: { n: 'Посудомоечная машина (встр.)', row: 'low', w: [450, 600], g: 'Встроенная техника' },
  b_wm: { n: 'Стиральная машина встроенная', row: 'low', w: [600], g: 'Встроенная техника' },
  b_fridgeU: { n: 'Холодильник подстольный', row: 'low', w: [600], g: 'Встроенная техника' },
  b_wine: { n: 'Винный шкаф подстольный', row: 'low', w: [300, 450, 600], g: 'Встроенная техника' },
  t_fridge: { n: 'Пенал: встроенный холодильник', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_freezer: { n: 'Пенал: морозильник', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_oven: { n: 'Пенал: духовка + СВЧ', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_oven2: { n: 'Пенал: две духовки', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_steam: { n: 'Пенал: духовка + пароварка + подогреватель', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_coffee: { n: 'Пенал: кофемашина + СВЧ + подогреватель', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_wine: { n: 'Пенал: винный шкаф', row: 'low', tall: true, w: [600], g: 'Пеналы' },
  t_store: { n: 'Пенал хранения', row: 'low', tall: true, w: [400, 450, 500, 600], g: 'Пеналы' },
  b_fridgeF: { n: 'Холодильник отдельностоящий', row: 'low', w: [600, 700], fs: 2000, g: 'Отдельностоящие' },
  f_sbs: { n: 'Холодильник Side-by-Side', row: 'low', w: [910], fs: 1790, g: 'Отдельностоящие' },
  f_french: { n: 'Холодильник French Door', row: 'low', w: [830, 900], fs: 1830, g: 'Отдельностоящие' },
  f_stove: { n: 'Плита отдельностоящая', row: 'low', w: [500, 600], fs: 850, g: 'Отдельностоящие' },
  f_wm: { n: 'Стиральная машина отдельностоящая', row: 'low', w: [600], fs: 850, g: 'Отдельностоящие' },
  gap: { n: 'Проём / зазор', row: 'low', w: [50, 100, 150, 600], g: 'Нижние' },
  b_custom: { n: 'Свой модуль из деталей', row: 'low', w: [300, 400, 450, 500, 600, 800, 900], own: true, g: 'Свои' },
  t_custom: { n: 'Свой пенал из деталей', row: 'low', tall: true, w: [400, 450, 500, 600], own: true, g: 'Свои' },
  w_door: { n: 'Навесной с дверцей', row: 'up', w: [300, 400, 450, 500, 600, 800], g: 'Навесные' },
  w_lift: { n: 'Навесной с подъёмником AVENTOS', row: 'up', w: [450, 600, 800, 900], g: 'Навесные' },
  w_hood: { n: 'Вытяжка (тип — в свойствах модуля)', row: 'up', w: [600, 900], g: 'Навесные' },
  w_mw: { n: 'Навесной со встроенной СВЧ', row: 'up', w: [600], g: 'Навесные' },
  w_dry: { n: 'Навесной с сушилкой', row: 'up', w: [500, 600, 800], g: 'Навесные' },
  w_open: { n: 'Открытая полка', row: 'up', w: [300, 400, 600, 800], g: 'Навесные' },
  wgap: { n: 'Проём / зазор', row: 'up', w: [50, 100, 300, 600], g: 'Навесные' },
  w_custom: { n: 'Свой навесной из деталей', row: 'up', w: [300, 400, 450, 500, 600, 800], own: true, g: 'Свои' }
};
/** Hoods: the hidden ones are closed by the front of their cabinet. */
const HOOD_T = {
  built: 'встроенная телескопическая (скрыта в шкафу)',
  integr: 'полностью встроенная (скрыта, снизу — панель)',
  flat: 'плоская под шкафом',
  dome: 'купольная (каминная)',
  incl: 'наклонная настенная',
  ceil: 'встроенная в потолок',
  none: 'без вытяжки (шкаф)'
};
/** Hobs; «vent» — induction with the hood built into the hob (no hood above needed). */
const HOB_T = {
  ind: 'индукция, 4 зоны',
  flex: 'индукция Flex (зоны-полосы)',
  gas: 'газовая, 4 конфорки',
  domino: 'два «домино» по 30 см',
  vent: 'индукция со встроенной вытяжкой'
};
/** Sinks: bowls [w, d] side by side, a drainer wing, or a round bowl. */
const SINK_T = {
  single: { n: 'одна чаша 500×420', b: [[500, 420]] },
  compact: { n: 'компактная 400×400', b: [[400, 400]] },
  big: { n: 'большая чаша 700×450', b: [[700, 450]] },
  drainer: { n: 'чаша + крыло 780×480', b: [[420, 400]], wing: 300 },
  onehalf: {
    n: 'полторы чаши 600×450',
    b: [
      [340, 400],
      [180, 300]
    ]
  },
  double: {
    n: 'две чаши 780×450',
    b: [
      [350, 400],
      [350, 400]
    ]
  },
  round: { n: 'круглая Ø450', r: 225 }
};
const SINK_M = { top: 'врезная сверху', under: 'подстольная (под столешницу)', flush: 'в уровень со столешницей' };
const SINK_MAT = { steel: 'нержавеющая сталь', granite: 'кварцевый гранит', ceramic: 'керамика' };
const SINK_COL = { steel: '#c7ccd2', granite: '#4b4f55', ceramic: '#f1f0ec' };
/** Depth of the worktop of a run (an island's back side has its own). */
const kdep = (e, r) => (r && r.depth) || e.cfg.depth;
/** Freestanding units: own height, no carcass, the worktop stops at them. */
export const kmFS = k => (KM[k] && KM[k].fs) || 0;
var KH = {
  gola: 'профиль Gola (без ручек)',
  tipon: 'TIP-ON / SERVO-DRIVE',
  bar: 'ручка-рейлинг на стойках',
  edge: 'профиль-ручка на кромке',
  knob: 'ручка-кнопка'
};
export function kitDefaults() {
  return {
    legs: 100,
    baseH: 720,
    top: 38,
    depth: 600,
    wallZ: 1530,
    wallH: 720,
    wallD: 320,
    fcol: '#e7e2d8',
    ccol: '#f2f2f0',
    topCol: '#3d3d3d',
    handle: 'gola',
    fstyle: 'flat',
    hcol: '#1c1c1c',
    drawer: 'legrabox',
    apron: 'tile',
    apronCol: '#e3e0d8',
    hood: 'built',
    sink: 'steel'
  };
}
/** Is there a wall right past an end of a run (then no end panel is needed there)? */
function kitWallPast(p, u, n, sgn) {
  try {
    return !!pipeInWallZone(add(add(p, mul(u, 40 * sgn)), mul(n, 300)), 0);
  } catch (_) {
    return false;
  }
}
function kitRuns(e) {
  const c = e.cfg || {};
  const ET = +c.endT || 18;
  return e.runs.map((r, i) => {
    const u = nrm(sub(r.b, r.a)),
      L = dist(r.a, r.b);
    const n = r.n ? P(r.n.x, r.n.y) : P(-u.y, u.x);
    const prev = i > 0 ? e.runs[i - 1] : null,
      next = e.runs[i + 1];
    const corner = !e.island && !!(prev && dist(prev.b, r.a) < 50);
    const cornerB = !e.island && !!(next && dist(next.a, r.b) < 50);
    // end panels: «auto» — at a free end (no corner and no wall right past it)
    const end = (v, auto) => (v === 'panel' ? true : v === 'none' ? false : c.ends === 'none' ? false : auto);
    const wallA = kitWallPast(r.a, u, n, -1),
      wallB = kitWallPast(r.b, u, n, 1);
    // the panels stand outside the modules: before the first one and after the last one
    const endA = !corner && end(r.endA, !wallA);
    const endB = !cornerB && end(r.endB, !wallB);
    return { i, a: r.a, b: r.b, u, n, L, corner, endA, endB, ET, wallA, wallB, depth: +r.depth || 0 };
  });
}
export function kitLayout(e) {
  const c = e.cfg,
    R = kitRuns(e);
  const out = { runs: R, items: [], over: [] };
  for (const r of R) {
    const low = e.mods.filter(m => m.run === r.i && (KM[m.kind] || {}).row === 'low');
    const up = e.mods.filter(m => m.run === r.i && (KM[m.kind] || {}).row === 'up');
    let s = r.corner ? c.depth : 0;
    const tall = [];
    for (const m of low) {
      const it = { m, r, s0: s, s1: s + +m.w, row: 'low', tall: !!KM[m.kind].tall };
      out.items.push(it);
      if (it.tall) tall.push(it);
      s += +m.w;
    }
    r.lowEnd = s;
    const eb = r.endB && r.wallB ? r.ET : 0;
    if (s + eb > r.L + 1) out.over.push({ r, row: 'low', d: s + eb - r.L });
    if (r.endA && r.wallA) out.over.push({ r, row: 'low', d: r.ET, endA: true });
    s = r.corner ? c.wallD : 0;
    for (const m of up) {
      for (const t of tall) if (s < t.s1 && s + +m.w > t.s0) s = t.s1;
      out.items.push({ m, r, s0: s, s1: s + +m.w, row: 'up' });
      s += +m.w;
    }
    r.upEnd = s;
    if (s > r.L + 1) out.over.push({ r, row: 'up', d: s - r.L });
  }
  return out;
}
/** Fills the modules of a kitchen by its runs: tall cabinet and base cabinets, the hob, the upper row; long walls are filled to the end. */
export function kitAutofill(e) {
  const R = kitRuns(e);
  e.mods = [];
  let id = 1;
  const M = (run, kind, w, o = {}) => e.mods.push({ id: id++, run, kind, w, ...o });
  // the rest of a row is taken up by modules of valid widths (the last piece is not left below 150 mm)
  const chunks = (run, kind, rest) => {
    while (rest >= 300) {
      const c = [600, 500, 450, 400, 300].find(w => w <= rest && (rest - w === 0 || rest - w >= 150));
      if (!c) break;
      M(run, kind, c);
      rest -= c;
    }
    return rest;
  };
  const fill = (run, L, seq, useq) => {
    let s = 0;
    const tall = [];
    for (const [k, w] of seq) {
      if (s + w > L) break;
      M(run, k, w);
      if (KM[k].tall) tall.push({ s0: s, s1: s + w });
      s += w;
    }
    const rest = Math.floor((L - s) / 50) * 50;
    const left = chunks(run, 'b_door', rest);
    if (left >= 150) M(run, 'b_bottle', left >= 300 ? 300 : left >= 200 ? 200 : 150);
    // the upper row goes round the tall cabinets, as kitLayout places it: they take its length too
    let su = 0;
    const put = w => {
      for (const t of tall) if (su < t.s1 && su + w > t.s0) su = t.s1;
    };
    for (const [k, w] of useq) {
      put(w);
      if (su + w > L) break;
      M(run, k, w);
      su += w;
    }
    // a long wall: the upper row is filled to the end with doors
    put(300);
    chunks(run, 'w_door', Math.floor((L - su) / 50) * 50);
  };
  if (R.length === 1) {
    const L = R[0].L;
    fill(
      0,
      L,
      [
        ['t_fridge', 600],
        ['b_drawers', 400],
        ['b_oven', 600],
        ['b_drawers', 600],
        ['b_sink', 600],
        ['b_dw', 450]
      ],
      [
        ['w_lift', 400],
        ['w_hood', 600],
        ['w_door', 600],
        ['w_dry', 600],
        ['w_door', 450]
      ]
    );
    const ho = e.mods.find(m => m.kind === 'b_oven');
    if (ho) ho.hob = true;
  } else {
    const L0 = R[0].L,
      L1 = R[1].L;
    fill(
      0,
      L0 - 1050,
      [
        ['t_fridge', 600],
        ['b_drawers', 600],
        ['b_oven', 600]
      ],
      [
        ['w_lift', 600],
        ['w_hood', 600]
      ]
    );
    const ho = e.mods.find(m => m.kind === 'b_oven');
    if (ho) ho.hob = true;
    const used = e.mods.filter(m => m.run === 0 && KM[m.kind].row === 'low').reduce((a, m) => a + m.w, 0);
    const cw = Math.max(1000, Math.min(1100, Math.floor((L0 - used) / 50) * 50));
    if (L0 - used >= 1000) M(0, 'b_corner', cw);
    fill(
      1,
      L1 - e.cfg.depth,
      [
        ['b_sink', 600],
        ['b_dw', 600],
        ['b_drawers', 400]
      ],
      [
        ['w_dry', 600],
        ['w_door', 600],
        ['w_door', 400]
      ]
    );
    for (let i = 2; i < R.length; i++)
      fill(
        i,
        R[i].L - e.cfg.depth,
        [
          ['b_door', 600],
          ['b_drawers', 600]
        ],
        [['w_door', 600]]
      );
  }
}
/* ---------- geometry ---------- */
export function kitXF(r) {
  return (x, y, z) => {
    const q = add(add(r.a, mul(r.u, x)), mul(r.n, y));
    return [q.x, q.y, z];
  };
}
/** Hood type of a hood module (its own or the kitchen's). */
const kitHoodT = (e, m) => (m && m.hood) || e.cfg.hood || 'built';
/** Hob type of a module with a hob. */
const kitHobT = (e, m) => (m && m.hobT) || e.cfg.hobT || 'ind';
/**
 * Modules whose carcass is a niche for built-in appliances (fridge, freezer, ovens, steamer, coffee machine, wine cabinet, the microwave of a wall cabinet): no shelves —
 * neither in the 3D, nor in the cutting list, the drilling and the bill.
 */
const KIT_NICHE = { t_fridge: 1, t_freezer: 1, t_oven: 1, t_oven2: 1, t_steam: 1, t_coffee: 1, t_wine: 1, w_mw: 1 };
/** Appliance fronts: f.tech — not a front of the carcass (no hinges, not in the cutting list). */
const TECH_F = { oven: 1, mw: 1, steam: 1, coffee: 1, warm: 1 };
/** Gap between the fronts of a kitchen module, mm (kitFrontsOf; the halves of an HF flap, aventos.js avHalves). */
const KIT_FG = 3;
export function kitFrontsOf(e, it) {
  const c = e.cfg,
    m = it.m,
    w = +m.w,
    k = m.kind;
  if (m.parts) return [];
  const g = KIT_FG;
  const F = [];
  const zb = c.legs,
    zt = c.legs + c.baseH;
  const H = c.wallZ + c.wallH;
  const door = (x0, x1, z0, z1, h, kind = 'door') =>
    F.push({ kind, x0: x0 + g / 2, x1: x1 - g / 2, z0: z0 + g / 2, z1: z1 - g / 2, hinge: h });
  const drw = (z0, z1) => F.push({ kind: 'drawer', x0: g / 2, x1: w - g / 2, z0: z0 + g / 2, z1: z1 - g / 2 });
  // a built-in appliance of 595 mm width, h tall, its bottom at z0
  const ap = (kind, z0, h) => F.push({ kind, tech: true, x0: (w - 595) / 2, x1: (w + 595) / 2, z0, z1: z0 + h - 2 });
  const doors2 = (z0, z1) => {
    if (w <= 500) door(0, w, z0, z1, 'L');
    else {
      door(0, w / 2, z0, z1, 'L');
      door(w / 2, w, z0, z1, 'R');
    }
  };
  if (it.row === 'low') {
    if (k === 'b_door' || k === 'b_sink') doors2(zb, zt);
    else if (k === 'b_drawers' || k === 'b_hob') {
      const h = c.baseH;
      drw(zb, zb + h * 0.375);
      drw(zb + h * 0.375, zb + h * 0.75);
      drw(zb + h * 0.75, zt);
    } else if (k === 'b_oven') {
      drw(zb, zt - 600);
      ap('oven', zt - 597, 597);
    } else if (k === 'b_dw') F.push({ kind: 'dw', x0: g / 2, x1: w - g / 2, z0: zb + g / 2, z1: zt - g / 2 });
    else if (k === 'b_wm' || k === 'b_fridgeU') door(0, w, zb, zt, 'L');
    else if (k === 'b_wine') door(0, w, zb, zt, 'L', 'glass');
    else if (k === 'b_bottle') F.push({ kind: 'drawer', x0: g / 2, x1: w - g / 2, z0: zb + g / 2, z1: zt - g / 2 });
    else if (k === 'b_corner') {
      door(c.depth + 20, w, zb, zt, 'R');
      F.push({ kind: 'blind', x0: 0, x1: c.depth + 20, z0: zb, z1: zt });
    } else if (k === 't_fridge') {
      door(0, w, zb, zb + 720, 'L');
      door(0, w, zb + 720, zb + 1780, 'L');
      door(0, w, zb + 1780, H, 'L');
    } else if (k === 't_freezer') {
      door(0, w, zb, zb + 1780, 'L');
      door(0, w, zb + 1780, H, 'L');
    } else if (k === 't_oven') {
      drw(zb, zb + 380);
      drw(zb + 380, zb + 760);
      ap('oven', zb + 800, 597);
      ap('mw', zb + 1400, 380);
      door(0, w, zb + 1780, H, 'L');
    } else if (k === 't_oven2') {
      drw(zb, zb + 300);
      drw(zb + 300, zb + 600);
      ap('oven', zb + 600, 597);
      ap('oven', zb + 1200, 597);
      door(0, w, zb + 1800, H, 'L');
    } else if (k === 't_steam') {
      drw(zb, zb + 460);
      ap('warm', zb + 460, 140);
      ap('oven', zb + 600, 597);
      ap('steam', zb + 1200, 455);
      door(0, w, zb + 1655, H, 'L');
    } else if (k === 't_coffee') {
      drw(zb, zb + 600);
      ap('warm', zb + 600, 140);
      ap('coffee', zb + 740, 455);
      ap('mw', zb + 1195, 455);
      door(0, w, zb + 1650, H, 'L');
    } else if (k === 't_wine') {
      door(0, w, zb, zb + 1780, 'L', 'glass');
      door(0, w, zb + 1780, H, 'L');
    } else if (k === 't_store') {
      door(0, w, zb, zb + 1350, 'L');
      door(0, w, zb + 1350, H, 'L');
    }
  } else {
    const z0 = c.wallZ,
      z1 = c.wallZ + c.wallH;
    if (k === 'w_door' || k === 'w_dry') doors2(z0, z1);
    else if (k === 'w_lift') F.push({ kind: 'flap', x0: g / 2, x1: w - g / 2, z0: z0 + g / 2, z1: z1 - g / 2 });
    else if (k === 'w_mw') {
      ap('mw', z0 + 2, 380);
      door(0, w, z0 + 390, z1, 'L');
    } else if (k === 'w_hood') {
      const ht = kitHoodT(e, m);
      // hidden hoods: the cabinet (raised over the hob) is closed by its front from the bottom to the top
      if (ht === 'built' || ht === 'integr' || ht === 'flat' || ht === 'none') {
        const hz = kitHoodCab(e, m);
        F.push({ kind: 'flap', x0: g / 2, x1: w - g / 2, z0: hz + g / 2, z1: z1 - g / 2 });
      }
    }
  }
  return F;
}
const BKc = '#16181b';
/** The library record of the steel single-bowl sink (Omoikiri) when the sink sk is such a sink, otherwise null. */
function kitSinkOwn(sk) {
  return sk.t === 'single' && sk.mat === 'steel' ? libModelDef('plumbing', 'ksink') : null;
}
/** Winding flip of a run frame: true when its frame (x along the run, y from the wall) is mirrored. */
const kitXFlip = r => r.u.x * r.n.y - r.u.y * r.n.x < 0;
/** Config of the pseudo cabinet of a kitchen module (cabParts): the same carcass for the cutting list, the drawings, the 3D and the drilling. */
function kitUnitCfg(e, it) {
  const c = e.cfg,
    m = it.m,
    k = m.kind,
    w = +m.w;
  const cd = ((it.r && it.r.depth) || c.depth) - 40;
  if (it.row === 'low') {
    const tall = it.tall;
    return {
      w,
      h: tall ? c.wallZ + c.wallH - c.legs : c.baseH,
      d: cd,
      t: 16,
      sec: 1,
      doors: false,
      fills: ['shelves'],
      nf: [KIT_NICHE[k] ? 0 : /b_door|b_corner|t_store/.test(k) ? 1 : tall ? 3 : 0],
      back: k === 'b_sink' ? 'none' : 'hdf',
      plinth: 0,
      legs: false,
      drawer: c.drawer,
      handle: c.handle,
      col: c.ccol,
      fcol: c.fcol,
      kitchen: true
    };
  }
  return {
    w,
    h: c.wallH,
    d: c.wallD,
    t: 16,
    sec: 1,
    doors: false,
    fills: ['shelves'],
    nf: [k === 'w_hood' || KIT_NICHE[k] ? 0 : 1],
    back: 'hdf',
    plinth: 0,
    legs: false,
    drawer: c.drawer,
    handle: c.handle,
    col: c.ccol,
    fcol: c.fcol
  };
}
/**
 * The unit of a kitchen module: the carcass (sides, bottom, roof or rails, back, shelves — cabParts), the fronts and the drawer boxes, with the boxes in the coordinates of the module
 * (x along the run from the module, y from the wall, z from the legs / the wall row). The cutting list, the drawings, the drilling, the 3D (kitBuild) and the bill (kitHardware) take
 * the parts of this one list. `nobuild` marks a module without a carcass (an open hood): its holes are not in the bill; `custom` — a module of own parts (m.parts), drilled like the rest.
 * @param {object} e kitchen element
 * @param {object} it item of kitLayout
 * @param {number} n number of the unit in the drawing set
 * @returns {object} unit { name, c, R, parts, mod, it, no, nobuild, custom }
 */
export function kitUnit(e, it, n) {
  const c = e.cfg,
    k = it.m.kind;
  const cc = kitUnitCfg(e, it);
  // a hood module stands higher over a gas hob; the open shelf has no back
  const zOff = it.row === 'up' && k === 'w_hood' ? kitHoodCab(e, it.m) - c.wallZ : 0;
  if (zOff) cc.h = c.wallH - zOff;
  if (k === 'w_open') cc.back = 'none';
  const R = cabParts(cc);
  const U = {
    name: `М${n} · ${KM[k].n} ${it.m.w}${it.m.parts ? ' (свои детали)' : ''}`,
    c: cc,
    R,
    parts: R.parts.map(p => ({ ...p })),
    mod: it.m.id,
    it,
    no: n
  };
  if (it.m.parts) {
    // own parts: exactly as drawn in the constructor; drilled like a carcass (the holes go to the drawings, the 3D and the bill)
    U.parts = partsToCut(it.m.parts, it.row === 'low' ? 0 : c.wallZ);
    U.custom = true;
    return U;
  }
  if (zOff)
    for (const p of U.parts)
      if (p.box) p.box = [p.box[0], p.box[1], p.box[2] + zOff, p.box[3], p.box[4], p.box[5] + zOff];
  if (it.row === 'up' && k === 'w_hood' && ['dome', 'incl', 'ceil'].includes(kitHoodT(e, it.m))) {
    // an open hood (dome, inclined, in the ceiling) has no cabinet
    U.parts = U.parts.filter(p => p.grp !== 'Корпус');
    U.nobuild = true;
  }
  if (it.row === 'low' && !it.tall) {
    U.parts = U.parts.filter(p => p.name !== 'Крыша');
    const rail = (y0, y1) => ({
      name: 'Царга (планка) верхняя',
      L: cc.w - 2 * cc.t,
      W: 100,
      t: cc.t,
      mat: 'ldsp',
      edge: 'Д1 0,4 мм',
      box: [cc.t, y0, cc.h - cc.t, cc.w - cc.t, y1, cc.h],
      qty: 1,
      grp: 'Корпус'
    });
    U.parts.push(rail(0, 100), rail(cc.d - 100, cc.d));
  }
  // fronts and drawer boxes from the kitchen layout
  // the flap of HF top is two fronts on the middle hinges (aventos.js avHalves): two panels of the cut list
  const frontsCut = kitFrontsOf(e, it).flatMap(f =>
    f.kind === 'flap'
      ? avHalves(c.lift, f.z0, f.z1, KIT_FG).map(h => ({
          ...f,
          z0: h.z0,
          z1: h.z1,
          half: h.id === 'front' ? '' : h.id
        }))
      : [f]
  );
  for (const f of frontsCut) {
    const H_ = Math.round(f.z1 - f.z0),
      W_ = Math.round(f.x1 - f.x0);
    if (f.tech) continue;
    U.parts.push({
      name:
        f.half === 'upper'
          ? 'Фасад подъёмный верхний (HF)'
          : f.half === 'lower'
            ? 'Фасад подъёмный нижний (HF)'
            : f.kind === 'door'
              ? 'Фасад распашной'
              : f.kind === 'drawer'
                ? 'Фасад ящика'
                : f.kind === 'flap'
                  ? 'Фасад подъёмный'
                  : f.kind === 'dw'
                    ? 'Фасад ПММ (на петлях ПММ)'
                    : f.kind === 'glass'
                      ? 'Дверь стеклянная (рамка)'
                      : 'Панель глухая углового модуля',
      L: H_,
      W: W_,
      t: 18,
      mat: 'front',
      edge: 'по периметру 2 мм',
      box: [
        f.x0,
        cc.d,
        f.z0 - (it.row === 'low' ? c.legs : c.wallZ),
        f.x1,
        cc.d + 18,
        f.z1 - (it.row === 'low' ? c.legs : c.wallZ)
      ],
      qty: 1,
      grp: 'Фасады',
      hinge: f.hinge
    });
    if (f.kind === 'drawer') {
      const NL = BLUM_NL(cc.d);
      const LW = cc.w - 2 * cc.t;
      const bh = Math.min(186, Math.max(90, H_ - 60), H_ - 22);
      U.parts.push(
        {
          name: 'Дно ящика ЛДСП 16 (по формуле Blum)',
          L: NL - 10,
          W: LW - (cc.drawer === 'legrabox' ? 35 : cc.drawer === 'tandembox' ? 75 : 42),
          t: 16,
          mat: 'ldsp',
          edge: '',
          qty: 1,
          grp: 'Ящики'
        },
        {
          name: 'Задняя стенка ящика ЛДСП 16',
          L: LW - (cc.drawer === 'legrabox' ? 38 : 87),
          W: bh - 30,
          t: 16,
          mat: 'ldsp',
          edge: '',
          qty: 1,
          grp: 'Ящики'
        }
      );
    }
  }
  return U;
}
/**
 * The drilling of the kitchen (the same holes as the drawings): every module with a carcass of its own is drilled as the unit of kitUnit, the counts are summed.
 * The bill (kitHardware) takes the fasteners from `N`, the 3D (kitBuild) cuts the bores of `items` into the panels.
 * @param {object} e kitchen element
 * @param {object} [L] kitLayout(e)
 * @returns {{ N: object, join: string, items: Map<object, object> }} `items`: item of the layout → unit with `holes` in its parts
 */
function kitDrill(e, L = kitLayout(e)) {
  const c = e.cfg,
    join = c.join === 'minifix' ? 'minifix' : 'conf';
  const N = {},
    items = new Map();
  for (const it of L.items) {
    const k = it.m.kind;
    if (k === 'gap' || k === 'wgap' || kmFS(k)) continue;
    const U = kitUnit(e, it, 0);
    if (U.nobuild) continue;
    const n = drillUnit(U, { join, shelfFix: '', handle: c.handle, hSize: 160, wallUnit: it.row !== 'low' });
    for (const [kk, v] of Object.entries(n)) N[kk] = (N[kk] || 0) + v;
    items.set(it, U);
  }
  return { N, join, items };
}
/**
 * The carcass of a module into the sub-builder `F` (x along the module): the panels of the unit with the bores of its drilling near the camera, the confirmats in the bores.
 * @param {object} F sub-builder (kitSub)
 * @param {object} U unit of kitDrill
 * @param {string} tag tag of the panels
 * @param {number} zb height of the unit's zero above the floor, mm
 * @param {string} col colour of the panels
 */
function kitCarcassPut(F, U, tag, zb, col) {
  if (!U) return;
  const bores = drBores(
    U.parts.filter(p => p.box && p.grp === 'Корпус'),
    [0, 0, zb]
  );
  for (const p of U.parts) {
    if (!p.box || p.grp !== 'Корпус') continue;
    const b = p.box;
    F.tag(p.name === 'Полка' ? 'Полка' : tag);
    dr3Box(F, [b[0], b[1], b[2] + zb, b[3], b[4], b[5] + zb], p.mat === 'hdf' ? '#d8d0c2' : col, bores.get(p));
  }
  F.tag(tag);
  dr3Screws(F, bores, col);
}
/** Sink of a module: type, mounting, material (the kitchen's material by default). */
function kitSink(e, m) {
  return {
    t: SINK_T[m.sinkT] ? m.sinkT : 'single',
    mo: SINK_M[m.sinkM] ? m.sinkM : 'top',
    mat: SINK_MAT[m.sinkMat]
      ? m.sinkMat
      : e.cfg.sink === 'granite'
        ? 'granite'
        : e.cfg.sink === 'ceramic'
          ? 'ceramic'
          : 'steel'
  };
}
/**
 * Geometry of a sink in the module frame (x along the run from the module's left edge, y from the wall):
 * bowls (rectangles or a circle), the drainer wing, the rim and the cut-out of the worktop.
 */
function kitSinkGeom(e, m, D = e.cfg.depth) {
  const w = +m.w,
    sk = kitSink(e, m),
    T = SINK_T[sk.t];
  const yc = D / 2 + 10;
  const rim = sk.mo === 'under' ? 0 : 25;
  const bowls = [];
  let wing = null;
  if (T.r) bowls.push({ cx: w / 2, cy: yc, r: T.r });
  else {
    const gap = 40;
    const tw = T.b.reduce((a, b) => a + b[0], 0) + gap * (T.b.length - 1) + (T.wing ? T.wing + gap : 0);
    let x = w / 2 - tw / 2;
    for (const [bw, bd] of T.b) {
      bowls.push({ x0: x, x1: x + bw, y0: yc - bd / 2, y1: yc + bd / 2 });
      x += bw + gap;
    }
    if (T.wing) wing = { x0: x, x1: x + T.wing, y0: yc - 190, y1: yc + 190 };
  }
  const xs = bowls.flatMap(b => (b.r ? [b.cx - b.r, b.cx + b.r] : [b.x0, b.x1])).concat(wing ? [wing.x0, wing.x1] : []);
  const ys = bowls.flatMap(b => (b.r ? [b.cy - b.r, b.cy + b.r] : [b.y0, b.y1]));
  let R = {
    x0: Math.min(...xs) - rim,
    x1: Math.max(...xs) + rim,
    y0: Math.min(...ys) - rim,
    y1: Math.max(...ys) + rim
  };
  // the steel single bowl is the library model: the bowl and the flange take their size from its record
  const own = kitSinkOwn(sk);
  if (own) {
    const M = own.meta,
      fy = yc - M.d / 2;
    bowls.length = 0;
    bowls.push({ x0: w / 2 - M.bw / 2, x1: w / 2 + M.bw / 2, y0: fy + M.by, y1: fy + M.by + M.bd });
    R = { x0: w / 2 - M.w / 2, x1: w / 2 + M.w / 2, y0: fy, y1: fy + M.d };
  }
  const circ = (cx, cy, r, n = 36) =>
    Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r]);
  const rect = (a, b, c2, d) => [
    [a, b],
    [c2, b],
    [c2, d],
    [a, d]
  ];
  // the worktop opening: under-mount — each bowl; over-mount — inside the rim; flush — the whole rim
  let holes;
  if (sk.mo === 'flush') holes = [T.r ? circ(w / 2, yc, T.r + rim) : rect(R.x0, R.y0, R.x1, R.y1)];
  else if (sk.mo === 'under' || own)
    holes = bowls.map(b => (b.r ? circ(b.cx, b.cy, b.r) : rect(b.x0, b.y0, b.x1, b.y1)));
  else holes = [T.r ? circ(w / 2, yc, T.r + 8) : rect(R.x0 + 12, R.y0 + 12, R.x1 - 12, R.y1 - 12)];
  return { sk, T, bowls, wing, rim: R, holes, circ, yc, own };
}
/** Cut-outs of the worktop in the run frame (x from the run start): sinks, and the opening of a vent hob. */
export function kitTopHoles(e, it) {
  const m = it.m;
  if (m.kind === 'b_sink') return kitSinkGeom(e, m, kdep(e, it.r)).holes.map(h => h.map(([x, y]) => [it.s0 + x, y]));
  return [];
}
/**
 * Records the motion of one front of a module for the opening animation (blocks/view3d/open-anim): a door turns about its hinge
 * edge (95°), a drawer comes out by 0.9·NL, a flap of a lift goes up and out by the kind of the lift `lift` (cfg.lift, aventos.js avMove; none — as HK),
 * a dishwasher door folds down. `xf` takes the run to the world.
 */
function kitMove(A, gid, f, it, xf, d, ft, nl, hg, lift = '', arm = '') {
  const base = (x, y, z) => xf(it.s0 + x, y, z);
  const mv = { gid, kind: f.kind, base };
  const py = d + ft;
  if (f.kind === 'drawer') {
    mv.local = u => oaShift(0, oaTravel(nl) * u, 0);
    // the middle rail of the runner goes half the way (group gid + 'M')
    mv.sub = [{ grp: gid + 'M', local: u => oaShift(0, oaTravel(nl) * 0.5 * u, 0) }];
  } else if (f.kind === 'door' && hg && hwDoorMotion(hg.hp, f.hinge, hg.xi, d, hg.ang)) {
    // fh6: the door goes as its CLIP hinges do (the cup rides with the door, the links are rebuilt by the angle)
    mv.local = u => hwDoorMotion(hg.hp, f.hinge, hg.xi, d, hg.ang * u);
    mv.ang = hg.ang;
    mv.links = {
      grp: gid + 'L',
      step: u => oaStep(hg.ang, u) * 1000,
      build: u => {
        const lb = MB(base);
        lb.grp(gid + 'L');
        hwPutHinges(lb, lb, hg.hp, f.hinge, hg.xi, d, f.z0, hg.zs, hg.ang * u, 'links', hg.mir);
        return lb.meshes();
      }
    };
  }
  if (!mv.local) {
    if (f.kind === 'flap') {
      const dm = kitFlapDims(f, ft, arm);
      mv.local = avFrontLocal(lift, dm, py, f.z1, 'upper');
      // HF: the lower front folds on the upper one (its group gid + 'B', kitUnitMeshes)
      if (avHalves(lift, f.z0, f.z1, KIT_FG).length > 1)
        mv.sub = [{ grp: gid + 'B', local: avFrontLocal(lift, dm, py, f.z1, 'lower') }];
      // the levers on both side panels (hw-models.js hwPutLiftArms, as in the casework), rebuilt by steps; the closed ones — kitLiftArms in the static build
      if (avArms(lift, 0, dm).length)
        mv.links = {
          grp: gid + 'L',
          step: u => Math.round(u * 60),
          build: u => {
            const lb = MB(base);
            lb.grp(gid + 'L');
            kitLiftArms(lb, lift, dm, +it.m.w, py, f.z1, u);
            return lb.meshes();
          }
        };
    } else if (f.kind === 'dw') mv.local = u => oaRotX(py, f.z0, -1.5 * u);
    else {
      const sg = f.hinge === 'R' ? -1 : 1,
        ang = (95 * Math.PI) / 180;
      mv.local = u => oaRotZ(f.hinge === 'R' ? f.x1 : f.x0, py, ang * sg * u);
    }
  }
  A.moves.push(mv);
}
/** Thickness of the carcass panels of a kitchen module, mm (the inner faces of the side panels: kitHingeSpec, kitLiftArms). */
const KIT_CT = 16;
/** Thickness of the fronts of the kitchen modules, mm. */
const KIT_FT = 18;
/**
 * Sizes of a kitchen flap for the choice of the AVENTOS lift (aventos.js avHint / avChecks / avBill): the height of the cabinet KH (the flap and a gap), the width of the front, the
 * inner width of the module, the weight of the front (MDF of the thickness of the kitchen fronts, program data), the weight of one handle (cfg.liftHg) and TIP-ON (no handle).
 * @param {object} e kitchen
 * @param {object} f front (kind 'flap', kitFrontsOf)
 * @param {number} w width of the module
 * @returns {{KH:number,KB:number,LW:number,FG:number|null,HG:number,push:boolean}}
 */
function kitLiftDims(e, f, w) {
  return {
    KH: kitFlapDims(f, KIT_FT).KH,
    KB: f.x1 - f.x0,
    LW: w - 2 * KIT_CT,
    FG: avFrontKg({ ...f, ft: { kg: avMdfKg(KIT_FT) } }),
    HG: +e.cfg.liftHg || 0,
    push: e.cfg.handle === 'tipon'
  };
}
/**
 * The flaps of the wall modules of a kitchen (the modules with the AVENTOS lift): [{ it, f }] in the order of the layout.
 * @param {object} e kitchen
 * @param {object} [L] kitLayout(e)
 */
function kitFlaps(e, L = kitLayout(e)) {
  const out = [];
  for (const it of L.items)
    if (it.row === 'up' && !it.m.parts) for (const f of kitFrontsOf(e, it)) if (f.kind === 'flap') out.push({ it, f });
  return out;
}
/**
 * The power mechanisms of the chosen AVENTOS on both side panels of a wall module (hw-models.js hwPutLift, as in the casework): the front end at the front edge of the panel, the top
 * under the top panel by the instruction of Blum (aventos.js avMechTop; HK-S, HK-XS, HKi — no number: under the top panel). Nothing while no lift is chosen or its model is not loaded.
 * @param {object} mb builder of the carcass in the frame of the module
 * @param {object} c kitchen config (lift, liftArt)
 * @param {object} f front (kind 'flap')
 * @param {number} w width of the module
 * @param {number} d y of the front edge of the side panel
 * @param {object} dm kitFlapDims
 */
function kitLiftPut(mb, c, f, w, d, dm) {
  if (!avChosen(c)) return;
  const rec = avRec(avMech(c));
  if (!rec) return;
  const mt = avMechTop(c.lift, dm);
  mb.tag('Подъёмник AVENTOS (механизм)');
  for (const sd of ['L', 'R'])
    hwPutLift(mb, rec, sd, sd === 'L' ? KIT_CT : w - KIT_CT, d, f.z1 + (mt === null ? dm.zu : mt));
}
/**
 * Sizes of the kinematics of the lift of a kitchen flap (aventos.js AvMoveDims): the carcass of KIT_CT mm, its top half a gap of the fronts over the front.
 * @param {object} f front (kind 'flap')
 * @param {number} ft thickness of the front
 * @param {string} [arm] article of the lever (cfg.liftArm: the kinds with a choice of levers draw it by its length)
 */
function kitFlapDims(f, ft, arm = '') {
  return { H: f.z1 - f.z0, T: ft, g: KIT_FG, zc: KIT_FG / 2, zu: KIT_FG / 2 - KIT_CT, KH: f.z1 - f.z0 + KIT_FG, arm };
}
/**
 * The levers of the lift of a flap of a kitchen module on both side panels (aventos.js avArms → hw-models.js hwPutLiftArms; approximation, MISSING-av4).
 * @param {object} mb builder in the frame of the module
 * @param {string} lift cfg.lift
 * @param {object} dm sizes of the kinematics (aventos.js AvMoveDims)
 * @param {number} w width of the module
 * @param {number} py y of the outer face of the front
 * @param {number} pz z of the top edge of the front
 * @param {number} u progress 0…1
 */
function kitLiftArms(mb, lift, dm, w, py, pz, u) {
  const arms = avArms(lift, u, dm);
  if (arms.length) for (const sd of ['L', 'R']) hwPutLiftArms(mb, arms, sd, sd === 'L' ? KIT_CT : w - KIT_CT, py, pz);
}
/**
 * CLIP hinges of a kitchen door from the Blum models (fh6), the same places as the corpus (hwHingeZs by hingesFor): the cup into `F` (rides with the door,
 * the group of F), the plate and the arm into `Fp` (stay on the panel), the links in the closed pose into `Fp` (group gid + 'L' with the animation).
 * @param {object} F builder of the door (module frame)
 * @param {object} Fp builder of the carcass (module frame)
 * @param {object} f front
 * @param {number} w width of the module
 * @param {number} d y of the back of the door
 * @param {boolean} mir the run is mirrored
 * @param {string} gid group of the door, '' without the animation
 * @returns {object|null} { hp, xi, zs, ang, mir } for kitMove, or null while the model is not loaded
 */
function kitHingeSpec(f, w) {
  const xi = f.hinge === 'L' ? (f.x0 < 5 ? 16 : f.x0 - 1.5 + 8) : f.x1 > w - 5 ? w - 16 : f.x1 + 1.5 - 8;
  const hp = hwHingePick(f.hinge === 'L' ? xi - f.x0 : f.x1 - xi);
  if (!hp) return null;
  const L = f.z1 - f.z0;
  return { hp, xi, zs: hwHingeZs(L, hingesFor(L, f.x1 - f.x0), []) };
}
/** Round pockets of the hinge cups in the back of a kitchen door (MB.pockets; fh6): set before kitFrontPanel, `null` after. */
function kitCupPockets(F, f, w, d, on) {
  const sp = f.kind === 'door' && on ? kitHingeSpec(f, w) : null;
  F.pockets(sp ? hwCupPockets(sp.hp, f.hinge, sp.xi, d, f.z0, sp.zs) : null);
}
/** Blum hinges and mounting plates of a kitchen door (models; the arm on the carcass, the cup moves with the door group gid). */
function kitHingesPut(F, Fp, f, w, d, mir, gid) {
  const sp = kitHingeSpec(f, w);
  if (!sp) return null;
  const { hp, xi, zs } = sp;
  if (!hwPutHinges(F, Fp, hp, f.hinge, xi, d, f.z0, zs, 0, gid ? 'rest' : 'all', mir)) return null;
  if (gid) {
    Fp.grp(gid + 'L');
    hwPutHinges(Fp, Fp, hp, f.hinge, xi, d, f.z0, zs, 0, 'links', mir);
    Fp.grp('');
  }
  return { hp, xi, zs, ang: (95 * Math.PI) / 180, mir };
}
/**
 * The meshes of the kitchen into `mb`. With `o.anim` the fronts that open are tagged as groups (mesh.grp = 'k' + the module id + '_' + the
 * index of the front), a plain box of the drawer is added behind every drawer front, and `o.moves` gets the motions (kitMove).
 * @param {object} e kitchen element
 * @param {object} mb mesh builder
 * @param {{anim?:boolean, moves?:object[]}} [o]
 */
export function kitBuild(e, mb, o) {
  const A = o && o.anim ? o : null;
  if (A) A.moves = A.moves || [];
  const c = e.cfg,
    L = kitLayout(e);
  const cd = c.depth - 40,
    ft = KIT_FT;
  const zt = c.legs + c.baseH;
  const BK = '#16181b';
  const SUBS = [];
  // the drilling of the carcasses: the bores of the panels and the confirmats (the same holes as the drawings and the bill)
  const DRL = kitDrill(e, L);
  // the bores of the fronts of a module (handle holes, INSERTA holes): drilled once per module
  const FBs = new Map();
  const FB = (it, zb) => {
    if (!FBs.has(it)) {
      const U = DRL.items.get(it);
      FBs.set(
        it,
        U
          ? drBores(
              U.parts.filter(p => p.box && p.grp === 'Фасады'),
              [0, 0, zb]
            )
          : new Map()
      );
    }
    return FBs.get(it);
  };
  for (const it of L.items) {
    const m = it.m,
      k = m.kind,
      r = it.r,
      xf = kitXF(r);
    const B = (x0, y0, z0, x1, y1, z1, col, op) => {
      const q = [xf(it.s0 + x0, y0, z0), xf(it.s0 + x1, y0, z0), xf(it.s0 + x1, y1, z0), xf(it.s0 + x0, y1, z0)];
      prism3(mb, q, [0, 0, z1 - z0], col, op);
    };
    const w = +m.w;
    if (k === 'gap' || k === 'wgap') continue;
    const cd = kdep(e, r) - 40;
    const SB = kitSub(mb, xf, it.s0),
      F = SB.F,
      hk = ['bar', 'edge', 'knob'].includes(c.handle) ? c.handle : null,
      hcol = c.hcol || '#1c1c1c';
    SUBS.push(SB);
    const SBp = kitSub(mb, xf, it.s0); // the parts of the Blum hardware that stay on the carcass (hinge plates, runners)
    SUBS.push(SBp);
    const custom = !!m.parts;
    if (custom) {
      // own parts: the panels and the fronts are cut by the holes of their drilling, the handles stand on the axes of the handle holes
      const zb = it.row === 'low' ? 0 : c.wallZ,
        U = DRL.items.get(it),
        bores = U
          ? drBores(
              U.parts.filter(p => p.box),
              [0, 0, zb],
              { cups: true }
            )
          : new Map(),
        key = b => b.map(v => Math.round(v * 10)).join(','),
        byBox = new Map();
      for (const [p, l] of bores) byBox.set(key(p.box), l);
      partsMesh(mb, m.parts, c, (x0, y0, z0, x1, y1, z1, col, op, p, tag) => {
        const l = byBox.get(key([x0, y0, z0 - zb, x1, y1, z1 - zb]));
        if (!l) return B(x0, y0, z0, x1, y1, z1, col, op);
        F.tag(tag);
        dr3Box(F, [x0, y0, z0, x1, y1, z1], col, l);
      });
      F.tag('Корпус (свои детали)');
      dr3Screws(F, bores, c.ccol);
      for (const [p, l] of bores) {
        const sp = dr3HandleSpots(l);
        if (sp.length) dr3Handle(F, sp, p.box[4], hcol);
      }
    }
    if (it.row === 'low') {
      if (kmFS(k) && !custom) {
        kitFreeUnit(F, k, w, c);
        continue;
      }
      const H = it.tall ? c.wallZ + c.wallH : zt;
      if (!custom) {
        kitCarcassPut(
          SB.F,
          DRL.items.get(it),
          it.tall ? 'Пенал (корпус ЛДСП 16)' : 'Корпус нижний (ЛДСП 16)',
          c.legs,
          c.ccol
        );
        mb.tag('Опоры Häfele + цоколь');
        // the legs: the model of the adjustable leg under the bottom (the number as in the bill: 4, from 900 mm wide 6); the front ones stand behind the plinth
        hwLegsPut(mb, [it.s0, 0, it.s0 + w, cd], 0, c.legs, { yb: 100, mid: w > 900, map: xf, flip: kitXFlip(it.r) });
        B(0, cd - 60, 0, w, cd - 44, c.legs, '#3d4248');
        const FR = kitFrontsOf(e, it);
        for (const f of FR) {
          if (f.tech) {
            mb.tag(AP_N[f.kind] || 'Техника');
            F.tag(AP_N[f.kind] || 'Техника');
            kitApplianceShape(F, f, cd, hcol);
            continue;
          }
          if (f.kind === 'blind') {
            mb.tag('Фальш-панель углового модуля');
            B(f.x0, cd, f.z0 + 2, f.x1, cd + ft, f.z1 - 2, c.fcol);
            continue;
          }
          if (f.kind === 'glass') {
            mb.tag('Дверь стеклянная (винный шкаф)');
            if (A) {
              mb.grp('k' + m.id + '_' + FR.indexOf(f));
              kitMove(A, 'k' + m.id + '_' + FR.indexOf(f), f, it, xf, cd, 6);
            }
            B(f.x0, cd, f.z0, f.x1, cd + 6, f.z1, '#2b2f35');
            B(f.x0 + 40, cd + 6, f.z0 + 60, f.x1 - 40, cd + 7, f.z1 - 60, '#5b6b78', 0.55);
            mb.grp('');
            mb.tag('Полки для бутылок');
            for (let z = f.z0 + 120; z < f.z1 - 60; z += 160) B(30, 60, z, w - 30, cd - 20, z + 10, '#8b6a4c');
            continue;
          }
          mb.tag(
            f.kind === 'dw' ? 'Фасад ПММ (на петлях ПММ)' : f.kind === 'drawer' ? 'Фасады ящиков' : 'Фасады распашные'
          );
          F.tag(
            f.kind === 'dw' ? 'Фасад ПММ (на петлях ПММ)' : f.kind === 'drawer' ? 'Фасады ящиков' : 'Фасады распашные'
          );
          const gid = A ? 'k' + m.id + '_' + FR.indexOf(f) : '';
          F.grp(gid);
          kitCupPockets(F, f, w, cd, true);
          // the holes of the handle and the INSERTA holes of the drilling are cut into the front (the cups are the pockets), the handle stands on the axes of the holes
          const fb = dr3FrontBores(FB(it, c.legs), f, 0, c.legs);
          dr3Cut(F, fb);
          kitFrontPanel(F, f, cd, ft, c.fcol, c.fstyle);
          dr3Cut(F, null);
          F.pockets(null);
          if (hk) {
            F.tag('Ручки');
            F.hw(true);
            kitHandleShape(F, f, cd + ft, hk, hcol, { tall: it.tall, spots: dr3HandleSpots(fb) });
            F.hw(false);
          }
          F.grp('');
          // fh6: CLIP hinges of the doors and the Blum runners of the drawers from the models (the same places as in the corpus)
          let hg = null;
          if (f.kind === 'door') {
            F.grp(gid);
            hg = kitHingesPut(F, SBp.F, f, w, cd, kitXFlip(it.r), gid);
            F.grp('');
          }
          const nl = BLUM_NL(cd);
          const rn = f.kind === 'drawer' ? hwRunnerModel() : null;
          if (rn)
            hwPutRunners(SBp.F, SBp.F, SBp.F, rn, {
              xa: 16,
              xb: w - 16,
              y0: cd - 4,
              z0: f.z0 + HW_RUN_UP,
              nl,
              grps: { cab: '', mid: gid ? gid + 'M' : '', drw: gid },
              keep: { C: '', M: '', D: '' }
            });
          // TANDEMBOX antaro M from the library (the nearest NL, stretched between the panels as in the cabinets); until it is loaded the plain box stays (animation only)
          const dm = f.kind === 'drawer' && hwBoxFits(hwDrawerModel(nl), f.z1 - f.z0) ? hwDrawerModel(nl) : null;
          if (dm) {
            F.grp(gid);
            hwPutDrawer(F, dm, w / 2, w - 32 - 8, cd, f.z0 + HW_BOX_UP);
            F.grp('');
          }
          if (gid) {
            kitMove(A, gid, f, it, xf, cd, ft, nl, hg, c.lift, c.liftArm);
            if (f.kind === 'drawer' && !dm) {
              // the box of the drawer behind its front, it comes out with it (only in the animation: closed it is hidden in the carcass)
              mb.tag('Ящик (корпус выдвижной)');
              mb.grp(gid);
              mb.hw(true);
              const x0 = 16 + 13,
                x1 = w - 16 - 13,
                z0 = f.z0 + HW_BOX_UP,
                z1 = Math.min(f.z1 - 30, z0 + 150),
                y1 = cd - 4,
                y0 = Math.max(60, y1 - nl);
              B(x0, y0, z0, x1, y1, z0 + 8, '#c3c7cc');
              B(x0, y0, z0, x0 + 12, y1, z1, '#c3c7cc');
              B(x1 - 12, y0, z0, x1, y1, z1, '#c3c7cc');
              B(x0, y0, z0, x1, y0 + 12, z1, '#c3c7cc');
              B(x0, y1 - 12, z0, x1, y1, z1, '#c3c7cc');
              mb.hw(false);
              mb.grp('');
            }
          }
        }
        if (c.handle === 'gola' && !it.tall) {
          F.tag('Профиль Gola');
          kitGola(F, w, cd, zt);
        }
        if (k === 'b_dw') {
          mb.tag('Посудомоечная машина');
          B(16, 40, c.legs + 20, w - 16, cd - 2, zt - 20, '#c7ccd2');
        }
        if (k === 'b_wm') {
          mb.tag('Стиральная машина встраиваемая');
          B(16, 40, c.legs + 10, w - 16, cd - 2, zt - 20, '#e9ecef');
        }
        if (k === 'b_fridgeU') {
          mb.tag('Холодильник подстольный');
          B(16, 40, c.legs + 10, w - 16, cd - 2, zt - 20, '#e9ecef');
        }
      }
      if (k === 'b_sink') kitSinkMesh(mb, e, it, B, xf, zt);
      if (k === 'b_hob' || (k === 'b_oven' && m.hob)) kitHobMesh(mb, e, it, B, xf, zt + c.top);
    } else {
      if (custom) continue;
      if (k === 'w_hood') {
        const ht = kitHoodT(e, m);
        if (ht === 'dome' || ht === 'incl' || ht === 'ceil') {
          kitHoodOpen(mb, e, it, B, ht);
          continue;
        }
      }
      const z0 = k === 'w_hood' ? kitHoodCab(e, m) : c.wallZ,
        z1 = c.wallZ + c.wallH,
        d = c.wallD;
      kitCarcassPut(SB.F, DRL.items.get(it), 'Корпус навесной (ЛДСП 16)', c.wallZ, c.ccol);
      if (k === 'w_hood') {
        const ht = kitHoodT(e, m);
        if (ht === 'built') {
          mb.tag('Вытяжка встроенная телескопическая (внутри шкафа)');
          B(30, 30, z0 + 16, w - 30, d - 10, z0 + 200, '#9aa1a9');
          mb.tag('Выдвижной козырёк вытяжки (закрыт)');
          B(20, d - 260, z0 - 20, w - 20, d + ft, z0, '#c7ccd2');
        } else if (ht === 'integr') {
          mb.tag('Вытяжка полностью встроенная: панель снизу шкафа');
          B(20, 20, z0 - 2, w - 20, d - 10, z0 + 200, '#5d646c');
        } else if (ht === 'flat') {
          mb.tag('Вытяжка плоская подвесная');
          B(0, 0, z0 - 60, w, d + 20, z0, '#c7ccd2');
        }
      }
      if (k === 'w_dry') {
        mb.tag('Сушилка для посуды');
        for (const zz of [z0 + 80, z0 + 330]) B(30, 30, zz, w - 30, d - 30, zz + 6, '#c7ccd2');
      }
      if (k === 'w_mw') {
        mb.tag('СВЧ встраиваемая (корпус)');
        B(30, 30, z0 + 16, w - 30, d - 2, z0 + 380, '#2b2f35');
      }
      mb.tag('Навесы Häfele + монтажная шина');
      B(30, -6, z1 - 80, w - 30, 0, z1 - 50, '#7d848c');
      const FR = kitFrontsOf(e, it);
      for (const f of FR) {
        if (f.tech) {
          F.tag(AP_N[f.kind] || 'Техника');
          kitApplianceShape(F, f, d, hcol);
          continue;
        }
        const gid = A ? 'k' + m.id + '_' + FR.indexOf(f) : '';
        F.grp(gid);
        F.tag(f.kind === 'flap' ? 'Фасад откидной (AVENTOS)' : 'Фасады навесные');
        kitCupPockets(F, f, w, d, true);
        const fb = dr3FrontBores(FB(it, c.wallZ), f, 0, c.wallZ);
        dr3Cut(F, fb);
        // HF top: two fronts, the lower one in the group gid + 'B' with its part of the motion (kitMove), the handle (at the bottom of a wall unit) on it
        const hv = f.kind === 'flap' ? avHalves(c.lift, f.z0, f.z1, KIT_FG) : [f];
        hv.forEach((h, i) => {
          if (i) F.grp(gid && gid + 'B');
          kitFrontPanel(F, { ...f, z0: h.z0, z1: h.z1 }, d, ft, c.fcol, c.fstyle);
        });
        if (hv.length > 1) {
          const sp = dr3HandleSpots(fb);
          F.grp((sp.length ? sp[0][1] : f.z0 + 50) < hv[1].z1 ? gid && gid + 'B' : gid);
        }
        dr3Cut(F, null);
        F.pockets(null);
        if (hk) {
          F.tag('Ручки');
          F.hw(true);
          kitHandleShape(F, f, d + ft, hk, hcol, { up: true, spots: dr3HandleSpots(fb) });
          F.hw(false);
        }
        F.grp('');
        let hg = null;
        if (f.kind === 'door') {
          F.grp(gid);
          hg = kitHingesPut(F, SBp.F, f, w, d, kitXFlip(it.r), gid);
          F.grp('');
        }
        if (gid) kitMove(A, gid, f, it, xf, d, ft, 0, hg, c.lift, c.liftArm);
        if (f.kind === 'flap') {
          // the levers of the lift: closed in the static build (the animation rebuilds them: kitMove)
          const dm = kitFlapDims(f, ft, c.liftArm);
          F.grp(gid && gid + 'L');
          kitLiftArms(F, c.lift, dm, w, d + ft, f.z1, 0);
          F.grp('');
          kitLiftPut(SBp.F, c, f, w, d, dm);
        }
      }
    }
  }
  for (const sb of SUBS) sb.flush();
  // end panels of the runs
  for (const r of L.runs) kitEndPanels(mb, e, L, r);
  // worktop with the sink cut-outs, apron (islands draw their own top: cfg.noTop)
  for (const r of c.noTop ? [] : L.runs) {
    const xf = kitXF(r);
    for (const sg of kitTopSegs(e, L, r)) {
      mb.tag('Столешница ' + c.top + ' мм');
      const outer = [
        [sg.s0, 0],
        [sg.s1, 0],
        [sg.s1, c.depth],
        [sg.s0, c.depth]
      ];
      slabCut(mb, outer, sg.holes, zt, zt + c.top, c.topCol, (x, y, z) => xf(x, y, z));
      if (c.apron !== 'none') {
        mb.tag(c.apron === 'glass' ? 'Фартук: стекло (скинали)' : 'Фартук: плитка');
        // in a corner the plates of the two walls meet on the bisector (под 45) or one butts into the other
        const AT = 6,
          kA = kitApronCorner(e, L, r, sg, 'a'),
          kB = kitApronCorner(e, L, r, sg, 'b');
        const butt = c.apronJ === 'butt';
        const a0 = kA == null ? sg.s0 : butt ? sg.s0 + AT : sg.s0,
          b0 = kA == null ? sg.s0 : butt ? sg.s0 + AT : sg.s0 + AT * kA;
        const a1 = kB == null ? sg.s1 : sg.s1,
          b1 = kB == null || butt ? sg.s1 : sg.s1 - AT * kB;
        const a = [xf(a0, 0, zt + c.top), xf(a1, 0, zt + c.top), xf(b1, AT, zt + c.top), xf(b0, AT, zt + c.top)];
        prism3(mb, a, [0, 0, c.wallZ - zt - c.top], c.apronCol);
      }
    }
  }
}
/**
 * The corner joint of the apron at the start ('a') or the end ('b') of a worktop piece: the mitre factor
 * cot(φ/2) of the corner angle φ, or null when the piece does not meet another wall's apron there.
 */
function kitApronCorner(e, L, r, sg, end) {
  const R = L.runs;
  const o = end === 'a' ? (r.corner ? R[r.i - 1] : null) : R[r.i + 1] && R[r.i + 1].corner ? R[r.i + 1] : null;
  if (!o) return null;
  if (end === 'a' ? sg.s0 > 1 : sg.s1 < r.L - 1) return null;
  const os = kitTopSegs(e, L, o);
  const meet = end === 'a' ? os.length && os[os.length - 1].s1 >= o.L - 1 : os.length && os[0].s0 <= 1;
  if (!meet) return null;
  const ua = end === 'a' ? o.u : r.u,
    ub = end === 'a' ? r.u : o.u;
  const cs = -(ua.x * ub.x + ua.y * ub.y),
    sn = Math.abs(ua.x * ub.y - ua.y * ub.x);
  if (sn < 1e-3) return null;
  return (1 + cs) / sn;
}
/** Pieces of the worktop of a run (they stop at tall units and freestanding appliances) with their cut-outs. */
function kitTopSegs(e, L, r) {
  const low = L.items.filter(it => it.r === r && it.row === 'low');
  const segs = [];
  let cur = null;
  for (const it of low) {
    const cut = it.tall || kmFS(it.m.kind) || it.m.kind === 'gap';
    if (cut) {
      if (cur) segs.push(cur);
      cur = null;
      continue;
    }
    if (!cur)
      cur = { s0: it === low[0] ? (r.corner ? 0 : r.endA ? it.s0 - r.ET : it.s0) : it.s0, s1: it.s1, holes: [] };
    else cur.s1 = it.s1;
    cur.holes.push(...kitTopHoles(e, it));
    cur.last = it;
  }
  if (cur) segs.push(cur);
  // over the end panel at the free end
  const lastLow = low[low.length - 1];
  if (r.endB && segs.length && lastLow && segs[segs.length - 1].last === lastLow) segs[segs.length - 1].s1 += r.ET;
  return segs;
}
/** Decorative end panels (боковины) at the free ends of a run: the low row and the wall row. */
function kitEndPanels(mb, e, L, r) {
  const c = e.cfg,
    xf = kitXF(r);
  const zt = c.legs + c.baseH,
    cd = c.depth - 40;
  const B = (x0, y0, z0, x1, y1, z1, col) =>
    prism3(mb, [xf(x0, y0, z0), xf(x1, y0, z0), xf(x1, y1, z0), xf(x0, y1, z0)], [0, 0, z1 - z0], col);
  const col = c.endCol || c.fcol;
  const ET = r.ET;
  const low = L.items.filter(it => it.r === r && it.row === 'low' && !['gap'].includes(it.m.kind));
  const up = L.items.filter(it => it.r === r && it.row === 'up' && !['wgap'].includes(it.m.kind));
  const lowTop = it => (it.tall ? c.wallZ + c.wallH : zt);
  const at = (x0, lowIt, upIt) => {
    mb.tag(`Боковина декоративная ${ET} мм`);
    if (lowIt && !kmFS(lowIt.m.kind)) B(x0, 0, 0, x0 + ET, cd + 18, lowTop(lowIt), col);
    if (upIt && !(lowIt && lowIt.tall)) B(x0, 0, c.wallZ, x0 + ET, c.wallD + 18, c.wallZ + c.wallH, col);
  };
  if (r.endA) at(-ET, low[0] && low[0].s0 <= 1 ? low[0] : null, up[0] && up[0].s0 <= 1 ? up[0] : null);
  if (r.endB) {
    const lo = low[low.length - 1],
      u = up[up.length - 1];
    const x = Math.max(lo ? lo.s1 : 0, u ? u.s1 : 0);
    at(x, lo && lo.s1 >= x - 1 ? lo : null, u && u.s1 >= x - 1 ? u : null);
  }
}
/** End panels as parts of the drawings (one unit). */
export function kitEndParts(e) {
  const c = e.cfg,
    L = kitLayout(e),
    zt = c.legs + c.baseH,
    cd = c.depth - 40;
  const out = [];
  for (const r of L.runs) {
    const n = (r.endA ? 1 : 0) + (r.endB ? 1 : 0);
    if (!n) continue;
    const low = L.items.filter(it => it.r === r && it.row === 'low');
    const tall = low.some(it => it.tall && (it === low[0] || it === low[low.length - 1]));
    out.push({
      name: 'Боковина декоративная нижнего ряда',
      L: tall ? c.wallZ + c.wallH : zt,
      W: cd + 18,
      t: +c.endT || 18,
      mat: 'front',
      edge: 'по периметру 2 мм',
      box: [0, 0, 0, +c.endT || 18, cd + 18, zt],
      qty: n,
      grp: 'Фасады'
    });
    if (L.items.some(it => it.r === r && it.row === 'up'))
      out.push({
        name: 'Боковина декоративная навесного ряда',
        L: c.wallH,
        W: c.wallD + 18,
        t: +c.endT || 18,
        mat: 'front',
        edge: 'по периметру 2 мм',
        box: [0, 0, 0, +c.endT || 18, c.wallD + 18, c.wallH],
        qty: n,
        grp: 'Фасады'
      });
  }
  return out;
}
/** Handles of a front (bar handles only; Gola and TIP-ON have none). */
const AP_N = {
  oven: 'Духовой шкаф 60 см',
  mw: 'СВЧ встраиваемая',
  steam: 'Пароварка компактная 45 см',
  coffee: 'Кофемашина встраиваемая 45 см',
  warm: 'Подогреватель посуды 14 см'
};
/** Freestanding appliances: fridges (single, side-by-side, French door), a cooker, a washing machine. */
function kitFreeUnit(F, k, w, c) {
  const H = kmFS(k),
    D = k === 'f_stove' || k === 'f_wm' ? 600 : 680;
  const body = '#d9dde1',
    door = c.applCol || '#e9ecef',
    hd = '#a9adb0',
    ST = '#c7ccd2';
  F.tag(KM[k].n);
  // a vertical handle on two posts (fridges)
  const vHandle = (x, z0, z1) => {
    for (const z of [z0 + 20, z1 - 20]) F.tube([x, D - 28, z], [x, D + 4, z], 6, hd, 16);
    F.rbox(x - 9, D, z0, x + 9, D + 14, z1, 5, hd, 3);
  };
  const doorP = (x0, x1, z0, z1) => F.rbox(x0, D - 30, z0, x1, D - 26, z1, 3, door, 2);
  if (k === 'b_fridgeF' || k === 'f_sbs' || k === 'f_french') {
    F.rbox(0, 0, 0, w - 10, D - 30, H, 6, body, 3);
    F.lod('n');
    F.tag('Решётка вентиляции');
    F.box(40, D - 31, 8, w - 50, D - 29, 28, '#3a3d41');
    F.lod('');
    F.tag(KM[k].n);
  }
  if (k === 'b_fridgeF') {
    doorP(5, w - 15, 1200, H - 10);
    doorP(5, w - 15, 40, 1190);
    F.tag('Ручки');
    vHandle(w - 60, 1300, 1650);
    vHandle(w - 60, 850, 1150);
  } else if (k === 'f_sbs') {
    doorP(5, w / 2 - 8, 40, H - 10);
    doorP(w / 2 - 2, w - 15, 40, H - 10);
    F.tag('Диспенсер льда и воды');
    F.rbox(w / 4 - 110, D - 30, 1050, w / 4 + 110, D - 24, 1400, 8, '#2f3337', 3);
    F.box(w / 4 - 80, D - 26, 1080, w / 4 + 80, D - 23.5, 1300, '#0f1012');
    F.lod('n');
    F.rbox(w / 4 - 60, D - 24, 1330, w / 4 + 60, D - 22, 1385, 3, '#1a1c1f', 2);
    F.lod('');
    F.tag('Ручки');
    vHandle(w / 2 - 36, 700, 1500);
    vHandle(w / 2 + 28, 700, 1500);
  } else if (k === 'f_french') {
    doorP(5, w / 2 - 8, 760, H - 10);
    doorP(w / 2 - 2, w - 15, 760, H - 10);
    doorP(5, w - 15, 40, 740);
    F.tag('Ручки');
    vHandle(w / 2 - 36, 1000, 1600);
    vHandle(w / 2 + 28, 1000, 1600);
    for (const x of [100, w - 110]) F.tube([x, D - 28, 640], [x, D + 4, 640], 6, hd, 16);
    F.rbox(80, D, 631, w - 90, D + 14, 649, 5, hd, 3);
  } else if (k === 'f_stove') {
    F.rbox(0, 0, 0, w, D, H - 10, 4, '#e9ecef', 3);
    F.tag('Варочная поверхность плиты');
    F.rbox(0, 0, H - 10, w, D, H, 3, '#16181b', 2);
    F.tag('Дверца духовки');
    F.rbox(30, D, 110, w - 30, D + 22, H - 160, 3, '#16181b', 2);
    F.box(70, D + 21.5, 150, w - 70, D + 23, H - 210, '#22262b', 0.85);
    for (const x of [80, w - 80]) F.tube([x, D + 22, H - 185], [x, D + 52, H - 185], 6, ST, 16);
    F.rbox(60, D + 46, H - 193, w - 60, D + 58, H - 177, 5, ST, 3);
    F.tag('Панель управления');
    F.rbox(0, D, H - 130, w, D + 6, H - 20, 3, '#c7ccd2', 2);
    for (let i = 0; i < 4; i++) {
      const x = 80 + (i * (w - 160)) / 3;
      F.sweep(
        [
          [x, D + 6, H - 75],
          [x, D + 28, H - 75]
        ],
        17,
        '#2b2f35',
        28
      );
      F.lod('n');
      F.box(x - 1.5, D + 28, H - 70, x + 1.5, D + 28.6, H - 60, ST);
      F.lod('');
    }
  } else if (k === 'f_wm') {
    F.rbox(0, 0, 0, w, D, H, 6, '#f1f2f4', 3);
    F.tag('Люк');
    F.sweep(
      [
        [w / 2, D, 330],
        [w / 2, D + 18, 330]
      ],
      160,
      '#c7ccd2',
      64
    );
    F.sweep(
      [
        [w / 2, D + 18, 330],
        [w / 2, D + 22, 330]
      ],
      128,
      '#5b6b78',
      64,
      0.7
    );
    F.tag('Панель управления');
    F.rbox(30, D - 1, H - 110, w - 30, D + 3, H - 20, 3, '#c7ccd2', 2);
    F.sweep(
      [
        [w - 120, D + 3, H - 65],
        [w - 120, D + 20, H - 65]
      ],
      26,
      '#e9ecef',
      32
    );
    F.lod('n');
    F.box(60, D + 2.6, H - 90, 200, D + 3.4, H - 40, '#0f1012');
    F.lod('');
  }
}
/** The sink: bowls, a drainer wing, the rim at the mounting height, the mixer. */
function kitSinkMesh(mb, e, it, B, xf, zt) {
  const c = e.cfg,
    m = it.m;
  const G = kitSinkGeom(e, m, kdep(e, it.r));
  const sc = SINK_COL[G.sk.mat];
  const zs = zt + c.top;
  const zr = G.sk.mo === 'top' ? zs : G.sk.mo === 'flush' ? zs - 1 : zt - 1;
  const depthB = 190;
  mb.tag(`Мойка ${SINK_T[G.sk.t].n} · ${SINK_M[G.sk.mo]} · ${SINK_MAT[G.sk.mat]}`);
  const Rr = G.rim;
  const flip = kitXFlip(it.r);
  if (G.own) {
    // the manufacturer model (flange at the top, the back edge at Rr.y0): nothing is drawn until it is loaded
    const sm = libModel(G.own.id);
    if (sm) {
      const zf = zr + (G.sk.mo === 'under' ? 1 : 2);
      libModelPut(mb, sm, ['body'], (x, y, z) => xf(it.s0 + (Rr.x0 + Rr.x1) / 2 + x, Rr.y0 + y, zf + z), flip);
    }
  }
  // the rim (an outline ring around the bowls) and the wing
  const quad = (pts, z0, z1, col) =>
    prism3(
      mb,
      pts.map(([x, y]) => xf(it.s0 + x, y, z0)),
      [0, 0, z1 - z0],
      col
    );
  if (G.sk.mo !== 'under' && !G.own) {
    if (G.T.r) {
      const n = 36,
        r0 = G.T.r,
        r1 = G.T.r + 25;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU,
          a1 = ((i + 1) / n) * TAU;
        const cx = +m.w / 2,
          cy = G.yc;
        quad(
          [
            [cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0],
            [cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1],
            [cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1],
            [cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0]
          ],
          zr,
          zr + 2,
          sc
        );
      }
    } else {
      const inner = G.bowls.concat(G.wing ? [G.wing] : []);
      // rim strips: front, back, the ends and between the bowls
      const xs = [Rr.x0, ...inner.flatMap(b => [b.x0, b.x1]), Rr.x1].sort((a, b) => a - b);
      B(Rr.x0, Rr.y0, zr, Rr.x1, Rr.y0 + 25, zr + 2, sc);
      B(Rr.x0, Rr.y1 - 25, zr, Rr.x1, Rr.y1, zr + 2, sc);
      for (let i = 0; i + 1 < xs.length; i += 2)
        if (xs[i + 1] - xs[i] > 1) B(xs[i], Rr.y0 + 25, zr, xs[i + 1], Rr.y1 - 25, zr + 2, sc);
    }
  }
  if (G.wing && !G.own) {
    mb.tag('Крыло мойки (рифлёное)');
    B(G.wing.x0, G.wing.y0, zr - 6, G.wing.x1, G.wing.y1, zr - 4, sc);
    for (let y = G.wing.y0 + 30; y < G.wing.y1 - 20; y += 40)
      B(G.wing.x0 + 20, y, zr - 4, G.wing.x1 - 20, y + 8, zr, sc);
  }
  mb.tag('Чаши мойки');
  for (const b of G.own ? [] : G.bowls) {
    if (b.r) {
      mb.smooth(true);
      const q = xf(it.s0 + b.cx, b.cy, 0);
      mb.cyl(q[0], q[1], zr - depthB, zr - depthB + 6, b.r, sc, 36);
      const n = 36;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU,
          a1 = ((i + 1) / n) * TAU,
          r0 = b.r,
          r1 = b.r + 6;
        quad(
          [
            [b.cx + Math.cos(a0) * r0, b.cy + Math.sin(a0) * r0],
            [b.cx + Math.cos(a0) * r1, b.cy + Math.sin(a0) * r1],
            [b.cx + Math.cos(a1) * r1, b.cy + Math.sin(a1) * r1],
            [b.cx + Math.cos(a1) * r0, b.cy + Math.sin(a1) * r0]
          ],
          zr - depthB,
          zr,
          sc
        );
      }
      mb.smooth(false);
      continue;
    }
    const d = b.x1 - b.x0 < 250 ? depthB - 60 : depthB;
    B(b.x0, b.y0, zr - d, b.x1, b.y1, zr - d + 6, sc);
    for (const [a, b2, cc, d2] of [
      [b.x0 - 6, b.y0 - 6, b.x0, b.y1 + 6],
      [b.x1, b.y0 - 6, b.x1 + 6, b.y1 + 6],
      [b.x0, b.y0 - 6, b.x1, b.y0],
      [b.x0, b.y1, b.x1, b.y1 + 6]
    ])
      B(a, b2, zr - d, cc, d2, zr, sc);
    mb.tag('Слив');
    mb.smooth(true);
    const q = xf(it.s0 + (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0);
    mb.cyl(q[0], q[1], zr - d + 6, zr - d + 8, 40, '#9aa1a9', 20);
    mb.smooth(false);
    mb.tag('Чаши мойки');
  }
  // the mixer behind the (first) bowl: the manufacturer model (Omoikiri), the spout goes into the bowl
  const km = libModelDef('plumbing', 'kmix'),
    kmm = km ? libModel(km.id) : null;
  if (kmm) {
    const bx = G.bowls[0].r ? G.bowls[0].cx : (G.bowls[0].x0 + G.bowls[0].x1) / 2;
    const by = Rr.y0 - (G.sk.mo === 'under' ? 40 : 0) + 12;
    libModelPut(mb, kmm, ['body'], (x, y, z) => xf(it.s0 + bx + x, by - 30 + y, zs + z), flip);
  }
}
/** Which of the manufacturer models of a kitchen (sink, mixer, hob with the hood) are loaded: part of the 3D cache key. */
export const kitModelsReady = () => [
  libModelReady((libModelDef('plumbing', 'ksink') || {}).id),
  libModelReady((libModelDef('plumbing', 'kmix') || {}).id),
  libModelReady((libModelDef('furniture', 'kitchob') || {}).id),
  libModelReady((libModelDef('furniture', 'leg') || {}).id),
  // the confirmats and the caps of the carcass (drill-3d.js) and the other Blum models come as files: the 3D is rebuilt when one arrives
  hwReady()
];
/** Hobs: induction, flex, gas with grates, domino, induction with a built-in hood. */
function kitHobMesh(mb, e, it, B, xf, zs) {
  const c = e.cfg,
    m = it.m,
    w = +m.w;
  const t = kitHobT(e, m);
  const hw = t === 'domino' ? Math.min(w - 20, 580) : Math.min(w - 20, w >= 800 ? 780 : 590),
    hd = 520;
  const x0 = (w - hw) / 2,
    y0 = (kdep(e, it.r) - hd) / 2;
  mb.tag(`Варочная панель: ${HOB_T[t]}`);
  if (t === 'vent') {
    // the induction hob with the built-in hood is the model of the manufacturer (Tramontina 94754221, 770×520, the duct box under the top);
    // narrower than the model — scaled evenly to the width of the hob; nothing is drawn until the model is loaded
    const vr = libModelDef('furniture', 'kitchob'),
      vm = vr ? libModel(vr.id) : null;
    if (vm) {
      const k = Math.min(1, hw / vr.meta.w),
        cx = it.s0 + w / 2,
        yb = y0 + (hd - vr.meta.d * k) / 2;
      libModelPut(mb, vm, ['body'], (x, y, z) => xf(cx + x * k, yb + y * k, zs + 5 + z * k), kitXFlip(it.r));
    }
    return;
  }
  if (t === 'domino') {
    B(x0, y0, zs, x0 + hw / 2 - 2, y0 + hd, zs + 5, BKc);
    B(x0 + hw / 2 + 2, y0, zs, x0 + hw, y0 + hd, zs + 5, BKc);
  } else B(x0, y0, zs, x0 + hw, y0 + hd, zs + 5, t === 'gas' ? '#3a3f45' : BKc);
  if (t === 'flex') {
    mb.tag('Зоны Flex');
    for (const dx of [0.08, 0.58])
      B(x0 + hw * dx, y0 + 40, zs + 5, x0 + hw * (dx + 0.34), y0 + hd - 40, zs + 5.3, '#3a3f45');
    return;
  }
  const zones =
    t === 'domino'
      ? [
          [0.25, 0.3, 80],
          [0.25, 0.72, 80],
          [0.75, 0.5, 110]
        ]
      : [
          [0.27, 0.3, 90],
          [0.73, 0.3, 70],
          [0.27, 0.72, 70],
          [0.73, 0.72, 100]
        ];
  mb.tag(t === 'gas' ? 'Конфорки и решётки' : 'Конфорки');
  mb.smooth(true);
  for (const [dx, dy, rr] of zones) {
    const q = xf(it.s0 + x0 + hw * dx, y0 + hd * dy, zs + 5.2);
    if (t === 'gas') {
      mb.cyl(q[0], q[1], zs + 5, zs + 25, rr * 0.45, '#2b2f35', 20);
      mb.cyl(q[0], q[1], zs + 25, zs + 30, rr * 0.3, '#16181b', 20);
    } else {
      mb.cyl(q[0], q[1], zs + 5.1, zs + 5.4, rr, '#3a3f45', 28);
      mb.cyl(q[0], q[1], zs + 5.1, zs + 5.5, rr - 12, BKc, 28);
    }
  }
  mb.smooth(false);
  if (t === 'gas') {
    mb.tag('Решётки чугунные');
    for (const dy of [0.12, 0.5, 0.88])
      B(x0 + 10, y0 + hd * dy - 6, zs + 30, x0 + hw - 10, y0 + hd * dy + 6, zs + 40, '#16181b');
    for (const dx of [0.04, 0.5, 0.96])
      B(x0 + hw * dx - 6, y0 + 10, zs + 30, x0 + hw * dx + 6, y0 + hd - 10, zs + 40, '#16181b');
  }
}
/** Open hoods: dome (chimney), inclined, built into the ceiling. */
function kitHoodOpen(mb, e, it, B, ht) {
  const c = e.cfg,
    w = +it.m.w,
    r = it.r,
    xf = kitXF(r);
  const hz = kitHoodZ(e);
  const ceil = S.ceil || 2700;
  if (ht === 'dome') {
    mb.tag('Вытяжка купольная');
    B(0, 0, hz, w, 500, hz + 80, '#c7ccd2');
    const q = [
      xf(it.s0 + w * 0.1, 0, hz + 80),
      xf(it.s0 + w * 0.9, 0, hz + 80),
      xf(it.s0 + w * 0.65, 0, hz + 380),
      xf(it.s0 + w * 0.35, 0, hz + 380)
    ];
    mb.tag('Купол');
    prism3(mb, q, [r.n.x * 350, r.n.y * 350, 0], '#c7ccd2');
    mb.tag('Короб вытяжки');
    B(w / 2 - 150, 0, hz + 380, w / 2 + 150, 250, ceil, '#c7ccd2');
  } else if (ht === 'incl') {
    mb.tag('Вытяжка наклонная: корпус');
    B(40, 0, hz + 120, w - 40, 260, hz + 520, '#2b2f35');
    mb.tag('Вытяжка наклонная: стеклянная панель');
    const a = [
      xf(it.s0 + 20, 250, hz + 520),
      xf(it.s0 + w - 20, 250, hz + 520),
      xf(it.s0 + w - 20, 420, hz + 60),
      xf(it.s0 + 20, 420, hz + 60)
    ];
    prism3(mb, a, [-r.n.x * 8, -r.n.y * 8, 0], '#16181b');
    mb.tag('Короб вытяжки');
    B(w / 2 - 140, 0, hz + 520, w / 2 + 140, 220, ceil, '#2b2f35');
  } else if (ht === 'ceil') {
    mb.tag('Вытяжка встроенная в потолок');
    B(w / 2 - 450, 100, ceil - 30, w / 2 + 450, 100 + 500, ceil, '#c7ccd2');
    B(w / 2 - 420, 120, ceil - 32, w / 2 + 420, 100 + 480, ceil - 30, '#9aa1a9');
  }
}
function r_n(r) {
  return r.n;
}
/** Hood height modes: flush with the wall row (default), by the norm (gas 750 / electric 650 over the worktop), custom. */
const HOOD_H = {
  flush: 'вровень с навесными',
  norm: 'по норме (газ 750, электро 650)',
  custom: 'своя высота'
};
/** Height of the hood over the worktop by the norm: gas 750, electric 650 mm. */
const kitHoodNorm = e => (kitHobGas(e) ? 750 : 650);
/** Bottom of the hood (its cabinet) above the floor. Flush: at the wall row; a gas hob still keeps 750 mm. */
function kitHoodZ(e) {
  const c = e.cfg;
  const zt = c.legs + c.baseH + c.top;
  const mode = c.hoodH || 'flush';
  // the norm is for the underside of the hood: a built-in one hangs 20 mm below its cabinet
  const under = 20;
  if (mode === 'custom') return zt + (+c.hoodZc > 0 ? +c.hoodZc : kitHoodNorm(e)) + under;
  if (mode === 'norm') return zt + kitHoodNorm(e) + under;
  return kitHobGas(e) ? Math.max(c.wallZ, zt + 750 + under) : c.wallZ;
}
const kitHobGas = e => e.cfg.hob === 'gas' || (e.mods || []).some(m => m.hobT === 'gas');
/** Bottom of the cabinet of a hood module (raised over the hob so that the hood is high enough). */
function kitHoodCab(e, m) {
  const ht = kitHoodT(e, m);
  return ht === 'flat' ? kitHoodZ(e) + 60 : ht === 'none' ? e.cfg.wallZ : kitHoodZ(e);
}
/** Height of the hood's underside above the floor (for the check over the hob); null — none / in the ceiling. */
function kitHoodBottom(e, m) {
  const ht = kitHoodT(e, m);
  if (ht === 'none' || ht === 'ceil') return null;
  if (ht === 'built') return kitHoodZ(e) - 20;
  return kitHoodZ(e);
}
/** Plan depth of a base-row module (mm): appliances 600/680, a module with parts — by the parts, else the carcase depth + 18. */
function kitLowDepth(e, it) {
  const k = it.m.kind,
    cd = kdep(e, it.r) - 40;
  return kmFS(k)
    ? k === 'f_stove' || k === 'f_wm'
      ? 600
      : 680
    : it.m.parts
      ? Math.max(cd + 18, ...it.m.parts.map(p => p.y + p.d))
      : cd + 18;
}
/** Font of the module width captions on the plan. */
const KIT_CAP_FONT = '9.5px "IBM Plex Mono", monospace';
/**
 * The captions of the base modules on the plan (the width in mm): text, screen point, font, align, baseline. kitDraw draws them
 * and XT.kitchen.labelBox measures them with the same descriptors (one truth for the caption box). Empty when the plan is too small.
 * @param {object} e kitchen
 * @param {object} [L=kitLayout(e)]
 * @returns {{t:string,s:{x:number,y:number},font:string,align:string,base:string}[]}
 */
function kitCaptions(e, L = kitLayout(e)) {
  const out = [];
  if (!(view.k > 0.06)) return out;
  for (const it of L.items) {
    const k = it.m.kind;
    if (k === 'gap' || k === 'wgap' || it.row !== 'low') continue;
    const q = kitXF(it.r)(it.s0 + +it.m.w / 2, kitLowDepth(e, it) - 60, 0);
    out.push({ t: String(+it.m.w), s: w2s(P(q[0], q[1])), font: KIT_CAP_FONT, align: 'center', base: 'alphabetic' });
  }
  return out;
}
/* ---------- plan ---------- */
export function kitDraw(e, col, o, ghost) {
  const c = e.cfg,
    L = kitLayout(e);
  const cd = c.depth - 40;
  ctx.save();
  ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : col;
  ctx.lineWidth = o.hover ? 1.8 : 1.1;
  for (const it of L.items) {
    const xf = kitXF(it.r);
    const P2 = (x, y) => {
      const q = xf(it.s0 + x, y, 0);
      return P(q[0], q[1]);
    };
    const w = +it.m.w,
      k = it.m.kind;
    if (k === 'gap' || k === 'wgap') continue;
    const cd = kdep(e, it.r) - 40;
    if (it.row === 'low') {
      const D = kitLowDepth(e, it);
      pathPoly([P2(0, 0), P2(w, 0), P2(w, D), P2(0, D)]);
      ctx.stroke();
      if (it.tall || kmFS(k)) {
        pathPoly([P2(0, 0), P2(w, D)], false);
        ctx.stroke();
        pathPoly([P2(w, 0), P2(0, D)], false);
        ctx.stroke();
      }
      if (k === 'b_sink') {
        const G = kitSinkGeom(e, it.m, kdep(e, it.r));
        for (const b of G.bowls) {
          pathPoly(
            b.r
              ? G.circ(b.cx, b.cy, b.r, 28).map(([x, y]) => P2(x, y))
              : [P2(b.x0, b.y0), P2(b.x1, b.y0), P2(b.x1, b.y1), P2(b.x0, b.y1)]
          );
          ctx.stroke();
        }
        if (G.wing) {
          pathPoly([
            P2(G.wing.x0, G.wing.y0),
            P2(G.wing.x1, G.wing.y0),
            P2(G.wing.x1, G.wing.y1),
            P2(G.wing.x0, G.wing.y1)
          ]);
          ctx.stroke();
        }
      }
      if (k === 'b_hob' || (k === 'b_oven' && it.m.hob)) {
        const hw = Math.min(w - 20, 590),
          hd = 520,
          x0 = (w - hw) / 2,
          y0 = (c.depth - hd) / 2;
        for (const [dx, dy, rr] of [
          [0.27, 0.3, 90],
          [0.73, 0.3, 70],
          [0.27, 0.72, 70],
          [0.73, 0.72, 100]
        ]) {
          const s = w2s(P2(x0 + hw * dx, y0 + hd * dy));
          ctx.beginPath();
          ctx.arc(s.x, s.y, rr * view.k, 0, TAU);
          ctx.stroke();
        }
      }
    } else {
      ctx.setLineDash([6, 4]);
      pathPoly([P2(0, 0), P2(w, 0), P2(w, c.wallD), P2(0, c.wallD)]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.fillStyle = ctx.strokeStyle;
  for (const c of kitCaptions(e, L)) {
    ctx.font = c.font;
    ctx.textAlign = c.align;
    ctx.textBaseline = c.base;
    ctx.fillText(c.t, c.s.x, c.s.y);
  }
  // end panels
  for (const r of L.runs) {
    const xf = kitXF(r);
    const P2 = (x, y) => {
      const q = xf(x, y, 0);
      return P(q[0], q[1]);
    };
    const xs = [];
    if (r.endA) xs.push(-r.ET);
    if (r.endB) xs.push(Math.max(r.lowEnd || 0, r.upEnd || 0));
    for (const x of xs) {
      pathPoly([P2(x, 0), P2(x + r.ET, 0), P2(x + r.ET, cd + 18), P2(x, cd + 18)]);
      ctx.stroke();
    }
  }
  for (const r of L.runs) {
    const xf = kitXF(r);
    const q = [xf(0, c.depth, 0), xf(r.L, c.depth, 0)];
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    pathPoly([P(q[0][0], q[0][1]), P(q[1][0], q[1][1])], false);
    ctx.globalAlpha = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
/* ---------- hardware & checks ---------- */
export function kitHardware(e) {
  const c = e.cfg,
    L = kitLayout(e);
  const H = new Map();
  const add_ = (n, q, u = 'шт') => {
    if (!q) return;
    H.set(n, { n, q: (H.has(n) ? H.get(n).q : 0) + q, u });
  };
  const cd = c.depth - 40;
  for (const it of L.items) {
    const k = it.m.kind;
    if (k === 'gap' || k === 'wgap' || kmFS(k)) continue;
    // own modules: hinges by their fronts
    for (const p of it.m.parts || [])
      if (p.k === 'front') add_('Blum CLIP top BLUMOTION 110° (петля + планка)', hingesFor(p.h, p.w));
    const F = kitFrontsOf(e, it);
    for (const f of F) {
      if (f.kind === 'door')
        add_(
          c.handle === 'tipon'
            ? 'Blum CLIP top 110° без пружины + TIP-ON'
            : 'Blum CLIP top BLUMOTION 110° (петля + планка)',
          hingesFor(f.z1 - f.z0, f.x1 - f.x0)
        );
      if (f.kind === 'drawer')
        add_(`${BLUM_DR[c.drawer]}, NL ${BLUM_NL(cd)} мм${c.handle === 'tipon' ? ', SERVO-DRIVE' : ', BLUMOTION'}`, 1);
      if (f.kind === 'flap') {
        // the lift chosen by hand (cfg.lift, aventos.js) — the same rows as the casework; no choice — the old row by the height
        if (avChosen(c)) for (const [n, q] of avBill(c, kitLiftDims(e, f, +it.m.w)) || []) add_(n, q);
        else add_(f.z1 - f.z0 > 450 ? 'Blum AVENTOS HF (складной подъёмник)' : 'Blum AVENTOS HK top (подъёмник)', 1);
      }
      if (f.kind === 'dw') add_('Петли для фасада ПММ (комплект Häfele)', 1);
      if (c.handle === 'bar' && !f.tech && f.kind !== 'blind') add_('Ручка-скоба Häfele 160 мм', 1);
    }
    if (it.row === 'low') {
      // a wide module sags in the middle: 6 legs from 900 mm
      add_('Опора регулируемая Häfele AXILO 100–150 мм', +it.m.w > 900 ? 6 : 4);
      add_('Клипса цоколя Häfele', 2);
    } else add_('Навес для навесного шкафа Häfele + монтажная шина (пара)', 1);
    if (k === 'b_corner') add_('Угловая система LeMans II (Kesseböhmer / Häfele)', 1);
    if (k === 'b_sink') {
      add_('Поддон под мойку алюминиевый Häfele', 1);
      const sk = kitSink(e, it.m);
      add_(`Мойка ${SINK_T[sk.t].n}, ${SINK_MAT[sk.mat]}, ${SINK_M[sk.mo]}`, 1);
      if (sk.mo === 'under') add_('Крепёж подстольной мойки (комплект)', 1);
    }
    if (k === 'b_wm') add_('Петли для фасада встраиваемой стиральной машины (комплект)', 1);
    if (k === 'b_fridgeU' || k === 't_fridge' || k === 't_freezer')
      add_('Направляющие фасада встраиваемого холодильника', 1);
    if (it.row === 'up' && k === 'w_hood') add_(`Вытяжка: ${HOOD_T[kitHoodT(e, it.m)]}`, 1);
    if (k === 'b_bottle') add_('Бутылочница выдвижная Häfele (каркас + направляющие)', 1);
  }
  // the fasteners: the holes of the drilling (the same as in the 3D and in the drawings)
  const D = kitDrill(e, L);
  if (D.N.pin) add_('Полкодержатель Ø5 (под переставные полки)', D.N.pin);
  for (const [n, q, u] of drRows([], D.N, D.join)) add_(n, q, u);
  if (c.handle === 'gola') {
    const Lm =
      L.items
        .filter(it => it.row === 'low' && !it.tall && it.m.kind !== 'gap' && !kmFS(it.m.kind))
        .reduce((a, it) => a + +it.m.w, 0) / 1000;
    add_('Профиль Gola горизонтальный (L-образный), м', Math.round(Lm * 1.05 * 10) / 10, 'м');
  }
  return [...H.values()];
}
function kitWorktopLen(e) {
  const L = kitLayout(e);
  let s = 0;
  for (const r of L.runs) for (const sg of kitTopSegs(e, L, r)) s += sg.s1 - sg.s0;
  return s;
}
/** The underside of the finished ceiling over the runs of a kitchen (the lowest one), mm; Infinity for a kitchen without runs. */
function kitFinTop(e) {
  return Math.min(Infinity, ...(e.runs || []).map(r => spanTop(r.a, { fin: true })));
}
export function kitChecks(e) {
  const c = e.cfg,
    L = kitLayout(e),
    out = [];
  for (const o of L.over)
    out.push([
      'bad',
      o.endA
        ? `Стена ${o.r.i + 1}: боковина слева упирается в стену — уберите её (Торцы → нет) или сдвиньте модули.`
        : `Стена ${o.r.i + 1}: ${o.row === 'low' ? 'нижний ряд' : 'верхний ряд'} длиннее стены на ${Math.round(o.d)} мм.`
    ]);
  const low = L.items.filter(it => it.row === 'low');
  const legNote = hwLegNote(+c.legs);
  if (legNote && low.length) out.push(['info', legNote]);
  const by = k =>
    low.filter(
      it => it.m.kind === k || (k === 'hob' && (it.m.kind === 'b_hob' || (it.m.kind === 'b_oven' && it.m.hob)))
    );
  const sink = by('b_sink')[0],
    hob = by('hob')[0];
  if (!sink) out.push(['info', 'Нет модуля под мойку.']);
  if (!hob) out.push(['info', 'Нет варочной панели.']);
  if (sink && hob && sink.r === hob.r) {
    const gap = Math.max(hob.s0 - sink.s1, sink.s0 - hob.s1);
    if (gap < 400)
      out.push([
        'warn',
        `Рабочая зона между мойкой и варочной ${Math.round(gap)} мм — удобно 600–900 мм (не меньше 400).`
      ]);
  }
  if (hob) {
    for (const it of low)
      if (it.r === hob.r && /fridge|freezer|f_sbs|f_french/.test(it.m.kind)) {
        const gap = Math.max(hob.s0 - it.s1, it.s0 - hob.s1);
        if (gap < 300)
          out.push(['warn', 'Варочная панель рядом с холодильником — нужен отступ ≥ 300 мм (тумба/пенал между ними).']);
      }
    const hood = L.items.find(
      it => it.row === 'up' && it.m.kind === 'w_hood' && it.r === hob.r && it.s0 < hob.s1 && it.s1 > hob.s0
    );
    const zt = c.legs + c.baseH + c.top;
    const vent = kitHobT(e, hob.m) === 'vent';
    if (vent) out.push(['info', 'Вытяжка встроена в варочную панель — короб воздуховода или рециркуляция в цоколе.']);
    else if (!hood || kitHoodT(e, hood.m) === 'none') out.push(['warn', 'Над варочной нет вытяжки.']);
    else if (kitHoodT(e, hood.m) === 'ceil')
      out.push([
        'info',
        'Вытяжка в потолке — высоту и производительность проверьте по паспорту (обычно до 1,5 м над варочной).'
      ]);
    else {
      const hz = Math.round(kitHoodBottom(e, hood.m) - zt);
      const gas = kitHobGas(e),
        nrm = gas ? 750 : 650;
      if (hz < nrm)
        out.push([
          gas || hz < 550 ? 'bad' : 'warn',
          `Вытяжка ${hz} мм над ${gas ? 'газовой' : 'электрической'} панелью — ниже нормы ${nrm} мм. Высота вытяжки → «по норме» или поднимите навесные.`
        ]);
      if (hz > 850) out.push(['info', `Вытяжка высоко (${hz} мм) — хуже тяга.`]);
    }
  }
  for (const it of by('b_sink')) {
    const G = kitSinkGeom(e, it.m);
    const bw =
      Math.max(...G.bowls.map(b => (b.r ? b.cx + b.r : b.x1))) -
      Math.min(...G.bowls.map(b => (b.r ? b.cx - b.r : b.x0)));
    if (bw > +it.m.w - 60)
      out.push([
        'bad',
        `Мойка ${SINK_T[G.sk.t].n}: чаши ${Math.round(bw)} мм не помещаются в модуль ${it.m.w} мм — нужен модуль шире.`
      ]);
  }
  const dw = by('b_dw')[0];
  if (dw && sink) {
    const near = dw.r === sink.r && Math.min(Math.abs(dw.s0 - sink.s1), Math.abs(sink.s0 - dw.s1)) <= 10;
    if (!near) out.push(['info', 'Посудомойку лучше ставить вплотную к мойке (слив и подвод).']);
  }
  for (const r of L.runs)
    if (r.corner) {
      const prevEnd = L.items.filter(it => it.r.i === r.i - 1 && it.row === 'low').slice(-1)[0];
      if (!prevEnd || prevEnd.m.kind !== 'b_corner')
        out.push([
          'warn',
          `Угол между стенами ${r.i} и ${r.i + 1}: последний модуль стены ${r.i} — угловой (слепой угол), иначе ящики/двери упрутся.`
        ]);
    }
  // the drawer fronts against the TANDEMBOX box (hwBoxFrontNote: the same function as the casework and the cab module)
  for (const it of low)
    for (const f of kitFrontsOf(e, it))
      if (f.kind === 'drawer') {
        const tb = hwBoxFrontNote(c.drawer, f.z1 - f.z0, BLUM_NL(kdep(e, it.r) - 40));
        if (tb && !out.some(o => o[1] === tb)) out.push(['warn', tb]);
      }
  const zt = c.legs + c.baseH + c.top;
  const fin = kitFinTop(e);
  if (c.wallZ + c.wallH > fin)
    out.push([
      'warn',
      `Верх навесных шкафов ${c.wallZ + c.wallH} мм выше чистового потолка (${Math.round(fin)} мм) — опустите навесные или уменьшите высоту.`
    ]);
  if (c.wallZ - zt < 500)
    out.push(['warn', `Между столешницей и навесными ${c.wallZ - zt} мм — мало (обычно 550–650).`]);
  const socks = query(
    'dev',
    d =>
      DEVK[d.kind] &&
      DEVK[d.kind].f === 'socket' &&
      L.runs.some(r => {
        const t = dot(sub(d.p, r.a), r.u);
        return t > -300 && t < r.L + 300 && Math.abs(dot(sub(d.p, r.a), r.n)) < 900;
      })
  ).length;
  const need =
    low.reduce(
      (a, it) =>
        a +
        ([
          'b_dw',
          'b_oven',
          'b_wm',
          'b_fridgeU',
          'b_wine',
          't_fridge',
          't_freezer',
          't_wine',
          'b_fridgeF',
          'f_sbs',
          'f_french',
          'f_wm'
        ].includes(it.m.kind)
          ? 1
          : it.m.kind === 't_oven2' || it.m.kind === 't_oven'
            ? 2
            : it.m.kind === 't_steam' || it.m.kind === 't_coffee'
              ? 3
              : 0),
      0
    ) +
    (hob ? 1 : 0) +
    (L.items.some(it => it.m.kind === 'w_hood') ? 1 : 0) +
    3;
  if (socks < need)
    out.push([
      'info',
      `Розеток у кухни ${socks}, нужно ≈ ${need}: техника (${need - 3}) + 3 над столешницей; варочной — силовая 32 А.`
    ]);
  if (sink) {
    const ws = query('fix', f => f.kind === 'riserW' || f.kind === 'manifold' || f.kind === 'riserK');
    const sp = (() => {
      const q = kitXF(sink.r)(sink.s0 + sink.m.w / 2, 100, 0);
      return P(q[0], q[1]);
    })();
    if (ws.length && Math.min(...ws.map(f => dist(f.p, sp))) > 4000)
      out.push(['info', 'Мойка далеко от стояка (> 4 м): канализацию тянуть с уклоном ≥ 2–3 % — проверьте высоту.']);
  }
  // the AVENTOS lift chosen by hand (aventos.js avChecks — the same as in the casework): a mismatch with the catalogue is a warning
  const seenLift = new Set();
  for (const { it, f } of kitFlaps(e, L))
    for (const q of avChecks(c, { ...kitLiftDims(e, f, +it.m.w), where: `${KM[it.m.kind].n} ${it.m.w}` }))
      if (!seenLift.has(q.text)) {
        seenLift.add(q.text);
        out.push([q.lvl, q.text]);
      }
  return out;
}
/* ---------- entity ---------- */
function kitchenPanelForm(e) {
  const L = kitLayout(e);
  const hw = kitHardware(e);
  const c = e.cfg;
  return xGroups(e, [
    [
      'Высоты',
      `низ ${c.legs + c.baseH + c.top} · верх ${c.wallZ + c.wallH} мм`,
      [
        ['Цоколь / опоры, мм', 'cfg.legs', 'n', '10'],
        ['Нижние корпуса, мм', 'cfg.baseH', 'n', '10'],
        ['Столешница, мм', 'cfg.top', 'n', '1'],
        ['Низ навесных от пола, мм', 'cfg.wallZ', 'n', '10'],
        ['Высота навесных, мм', 'cfg.wallH', 'n', '10'],
        ['Глубина навесных, мм', 'cfg.wallD', 'n', '10']
      ]
    ],
    [
      'Кухня',
      `${e.runs.length} ${plural(e.runs.length, 'стена', 'стены', 'стен')} · ${e.mods.length} мод.`,
      `<dt></dt><dd><button class="btn pri" data-xa="kitopen">Открыть конструктор кухни</button></dd><dt></dt><dd>${oa3Btns()}</dd>` +
        L.runs
          .map(r =>
            cR(
              `Стена ${r.i + 1}`,
              `${Math.round(r.L)} мм · низ ${Math.round(L.items.filter(it => it.r === r && it.row === 'low').reduce((a, it) => Math.max(a, it.s1), 0))} · верх ${Math.round(L.items.filter(it => it.r === r && it.row === 'up').reduce((a, it) => Math.max(a, it.s1), 0))}`
            )
          )
          .join('')
    ],
    ['Фурнитура Blum / Häfele', `${hw.length} поз.`, hw.map(h => cR(esc(h.n), h.q + ' ' + h.u)).join('')],
    [
      'Проверки',
      '',
      kitChecks(e)
        .map(([l, m]) => `<dt></dt><dd class="${l} bld-left">${esc(m)}</dd>`)
        .join('') || cR('Эргономика', '✓')
    ]
  ]);
}
XT.kitchen = {
  /** The bottom (`cfg.wallZ`) and the height (`cfg.wallH`) of the wall cabinets: their top not above the underside of the finished ceiling over the runs. */
  zLim: (e, k) => {
    if ((k !== 'cfg.wallZ' && k !== 'cfg.wallH') || !e.cfg) return null;
    const fin = kitFinTop(e);
    return k === 'cfg.wallZ'
      ? { lo: 0, hi: Math.max(0, fin - (+e.cfg.wallH || 0)), why: 'чистового потолка', whyLo: 'пола' }
      : { hi: Math.max(0, fin - (+e.cfg.wallZ || 0)), why: 'чистового потолка' };
  },
  layer: 'Кухня',
  prims: e => {
    const r = [];
    for (const R of kitRuns(e)) r.push({ t: 's', a: R.a, b: R.b });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (const R of kitRuns(e)) {
      const q = add(segPt(R.a, R.b, p), mul(R.n, e.cfg.depth / 2));
      m = Math.min(
        m,
        Math.max(
          0,
          dist(segPt(add(R.a, mul(R.n, e.cfg.depth / 2)), add(R.b, mul(R.n, e.cfg.depth / 2)), p), p) - e.cfg.depth / 2
        )
      );
    }
    return m;
  },
  keys: e =>
    e.runs.flatMap(r => [
      { p: r.a, k: 'end' },
      { p: r.b, k: 'end' }
    ]),
  sample: e => e.runs.flatMap(r => [r.a, r.b]),
  /** For a pipe laid by a sketch: the base units of every run over their legs. */
  routeBodies: e => {
    const c = e.cfg,
      z = +e.z || 0;
    return kitRuns(e).map(R => ({
      poly: [R.a, R.b, add(R.b, mul(R.n, c.depth)), add(R.a, mul(R.n, c.depth))].map(p => [p.x, p.y]),
      z0: z + (+c.legs || 0),
      z1: z + (+c.legs || 0) + c.baseH,
      n: 'Кухня',
      soft: true
    }));
  },
  map: (n, e, f) => {
    n.runs = e.runs.map(r => {
      const a = f(r.a),
        b = f(r.b);
      const n2 = r.n ? sub(f(add(r.a, r.n)), a) : null;
      return { ...r, a, b, n: n2 ? nrm(n2) : r.n };
    });
  },
  grips: (e, set) => [],
  draw(e, color, o, ghost, col) {
    kitDraw(e, ghost ? C.ghost : col, o, ghost);
  },
  /** screen boxes of the module width captions on the plan (the lighting callouts keep off them); [] when the plan does not draw them */
  labelBox: e => kitCaptions(e).map(c => captionBox(c.t, c.s, c.font, c.align, c.base)),
  k3: e => [S.ceil, ...kitModelsReady()],
  build3(e) {
    const mb = MB(),
      A = { anim: true };
    kitBuild(e, mb, A);
    return oa3Attach(e, meshGroup(mb.meshes(), { edges: true }), A.moves, false);
  },
  group: e => `Кухня · ${e.mods.length} ${plural(e.mods.length, 'модуль', 'модуля', 'модулей')}`,
  panel(e) {
    return (
      kitchenPanelForm(e) +
      `<div class="btnrow"><button class="btn" data-xa="kitdraw">Чертежи кухни: деталировка и раскрой</button></div>`
    );
  },
  action(e, a) {
    if (oa3Action(e, a)) return;
    if (a === 'kitopen') openKitchen(e.id);
    if (a === 'kitdraw') openFurnDraw('kitchen', e.id);
  },
  fields: e => [],
  spec(e, put) {
    const c = e.cfg,
      L = kitLayout(e),
      S_ = 'Кухня';
    for (const it of L.items) {
      const k = it.m.kind;
      if (k === 'gap' || k === 'wgap') continue;
      const det =
        k === 'b_sink'
          ? ` · мойка ${SINK_T[kitSink(e, it.m).t].n} (${SINK_M[kitSink(e, it.m).mo]})`
          : k === 'b_hob' || it.m.hob
            ? ` · ${HOB_T[kitHobT(e, it.m)]}`
            : k === 'w_hood'
              ? ` · ${HOOD_T[kitHoodT(e, it.m)]}`
              : '';
      put(
        S_,
        'km' +
          k +
          it.m.w +
          (it.m.hob ? 'h' : '') +
          det +
          (it.m.parts ? 'p' + JSON.stringify(it.m.parts.map(p => [p.k, p.w, p.d, p.h])) : ''),
        {
          name: `${KM[k].n} ${it.m.w}${it.m.hob ? ' + варочная над ним' : ''}${det}${it.m.parts ? ' — свои детали (' + it.m.parts.length + ')' : ''}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    }
    const top = kitWorktopLen(e) / 1000;
    put(S_, 'kt' + c.top, { name: `Столешница ${c.top} мм, глубина ${c.depth} (${c.topCol}), м.п.`, u: 'м' }, r => {
      r.q = Math.round((r.q + top * 1.05) * 100) / 100;
      r.ids.push(e.id);
    });
    const ends = L.runs.reduce((a, r) => a + (r.endA ? 1 : 0) + (r.endB ? 1 : 0), 0);
    if (ends)
      put(S_, 'kend', { name: `Боковина декоративная ${c.endT || 18} мм (в цвет фасадов)`, u: 'шт' }, r => {
        r.q += ends;
        r.ids.push(e.id);
      });
    const under = L.items.filter(it => it.m.kind === 'b_sink' && kitSink(e, it.m).mo !== 'top').length;
    if (under)
      put(
        S_,
        'ktcu',
        { name: 'Вырез под подстольную / врезную в уровень мойку: фрезеровка и полировка кромки', u: 'шт' },
        r => {
          r.q += under;
          r.ids.push(e.id);
        }
      );
    const cut = L.items.filter(it => it.m.kind === 'b_sink' || it.m.kind === 'b_hob' || it.m.hob).length;
    if (cut)
      put(S_, 'ktc', { name: 'Вырез в столешнице (мойка/варочная) + обработка торцов', u: 'шт' }, r => {
        r.q += cut;
        r.ids.push(e.id);
      });
    const pl =
      L.items
        .filter(it => it.row === 'low' && it.m.kind !== 'gap' && !kmFS(it.m.kind))
        .reduce((a, it) => a + +it.m.w, 0) / 1000;
    put(S_, 'kpl', { name: `Цоколь ${c.legs} мм, м`, u: 'м' }, r => {
      r.q = Math.round((r.q + pl) * 100) / 100;
      r.ids.push(e.id);
    });
    if (c.apron !== 'none')
      put(
        S_,
        'kap' + c.apron,
        { name: c.apron === 'glass' ? 'Фартук: стекло каленое (скинали), м²' : 'Фартук: плитка, м²', u: 'м²' },
        r => {
          r.q = Math.round((r.q + (top * (c.wallZ - c.legs - c.baseH - c.top)) / 1000) * 100) / 100;
          r.ids.push(e.id);
        }
      );
    const AP = {
      b_oven: 'Духовой шкаф встраиваемый 60 см',
      t_oven: 'Духовой шкаф встраиваемый 60 см + СВЧ встраиваемая',
      b_dw: 'Посудомоечная машина встраиваемая',
      t_fridge: 'Холодильник встраиваемый 1770',
      b_fridgeF: 'Холодильник отдельностоящий',
      b_sink: 'Мойка + смеситель + сифон',
      w_hood: 'Вытяжка'
    };
    for (const it of L.items) {
      const n = AP[it.m.kind];
      if (n)
        put(
          S_,
          'ka' + it.m.kind + it.m.w,
          { name: n + (it.m.kind === 'b_dw' ? ' ' + (it.m.w >= 600 ? 60 : 45) + ' см' : ''), u: 'шт' },
          r => {
            r.q++;
            r.ids.push(e.id);
          }
        );
      if (it.m.kind === 'b_hob' || it.m.hob)
        put(S_, 'kahob', { name: 'Варочная панель 60 см (индукция)', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
    }
    for (const h of kitHardware(e))
      put('Фурнитура Blum / Häfele', h.n, { name: h.n, u: h.u }, r => {
        r.q = Math.round((r.q + h.q) * 100) / 100;
        r.ids.push(e.id);
      });
  }
};
export function kitNormal(a, b) {
  const u = nrm(sub(b, a)),
    n = P(-u.y, u.x);
  const m = mid(a, b);
  const inWall = q => queryAny('wall', w => inPoly(q, wallInfo(w).poly));
  if (inWall(sub(m, mul(n, 60))) && !inWall(add(m, mul(n, 60)))) return n;
  if (inWall(add(m, mul(n, 60))) && !inWall(sub(m, mul(n, 60)))) return mul(n, -1);
  return n;
}
function mkKitchen() {
  const pts = [];
  return {
    name: 'kitchen',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      `Кухня: точки вдоль стен (по чистовой стене) — ${pts.length ? 'следующая точка или Enter' : 'начало'}:`,
    onPoint(p) {
      pts.push(p);
    },
    onEnter() {
      if (pts.length < 2) return 'end';
      const runs = [];
      for (let i = 1; i < pts.length; i++) runs.push({ a: pts[i - 1], b: pts[i], n: kitNormal(pts[i - 1], pts[i]) });
      const e = addEnt({ type: 'kitchen', runs, cfg: kitDefaults(), mods: [], layer: ensureLayer('Кухня') });
      kitAutofill(e);
      changed();
      setTimeout(() => openKitchen(e.id), 50);
      return 'end';
    },
    preview(cur) {
      if (pts.length) {
        ctx.save();
        ctx.strokeStyle = C.ghost;
        pathPoly([...pts, cur], false);
        ctx.stroke();
        ctx.restore();
      }
    }
  };
}
/* ---------- constructor dialog ---------- */
/** The frame of a module for its parts: width, carcass depth, bottom and top heights. */
function kitModU(e, it) {
  const c = e.cfg,
    w = +it.m.w;
  if (it.row !== 'low') return { w, d: c.wallD, z0: c.wallZ, z1: c.wallZ + c.wallH, t: 16, legs: 0, base: false };
  const cd = kdep(e, it.r) - 40;
  return {
    w,
    d: cd,
    z0: c.legs,
    z1: it.tall ? c.wallZ + c.wallH : c.legs + c.baseH,
    t: 16,
    legs: c.legs,
    base: !it.tall
  };
}
/** A standard module as separate parts (carcass, fronts, appliance envelopes) — to edit them one by one. */
function kitModToParts(e, it) {
  const c = e.cfg,
    m = it.m,
    w = +m.w,
    U = kitModU(e, it);
  const k = m.kind;
  const out = [];
  let id = 1;
  const add = (kk, n, mat, x, y, z, ww, d, h) =>
    out.push({
      id: id++,
      k: kk,
      n,
      mat,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      z: Math.round(z * 10) / 10,
      w: Math.round(ww * 10) / 10,
      d: Math.round(d * 10) / 10,
      h: Math.round(h * 10) / 10
    });
  if (kmFS(k)) {
    add('tech', KM[k].n, 'tech', 0, 0, 0, w - 10, k === 'f_stove' || k === 'f_wm' ? 600 : 680, kmFS(k));
    return out;
  }
  for (const p of partCarcass(U, U.base)) out.push({ ...p, id: id++ });
  const F = kitFrontsOf(e, { ...it, m: { ...m, parts: null } });
  const y = U.d;
  for (const f of F) {
    if (f.tech) add('tech', AP_N[f.kind] || 'Техника', 'tech', f.x0, y - 540, f.z0, f.x1 - f.x0, 562, f.z1 - f.z0);
    else
      add(
        'front',
        f.kind === 'drawer'
          ? 'Фасад ящика'
          : f.kind === 'flap'
            ? 'Фасад подъёмный'
            : f.kind === 'dw'
              ? 'Фасад ПММ'
              : f.kind === 'blind'
                ? 'Фальш-панель'
                : f.kind === 'glass'
                  ? 'Дверь стеклянная'
                  : 'Фасад распашной',
        f.kind === 'glass' ? 'glass' : 'front',
        f.x0,
        y,
        f.z0,
        f.x1 - f.x0,
        18,
        f.z1 - f.z0
      );
  }
  if (k === 'b_dw' || k === 'b_wm' || k === 'b_fridgeU')
    add(
      'tech',
      k === 'b_dw' ? 'Посудомоечная машина' : k === 'b_wm' ? 'Стиральная машина' : 'Холодильник подстольный',
      'tech',
      16,
      40,
      c.legs + 20,
      w - 32,
      U.d - 42,
      c.baseH - 40
    );
  if (k === 'w_hood') add('tech', 'Вытяжка встроенная', 'tech', 30, 30, U.z0 + 16, w - 60, U.d - 40, 180);
  return out;
}
export var KD = { id: null, run: 0, sel: null, win: null };
/** Kitchen constructor dialog: 3D view or 2D elevation of the selected wall, module catalogue and settings. */
export function openKitchen(id) {
  KD.id = id;
  KD.run = 0;
  KD.sel = null;
  let d = $('#kitdlg');
  if (!d || !KD.win) {
    const mode = m => () => {
      if (m === 'dw') openFurnDraw('kitchen', KD.id);
      else if (m === 'open' || m === 'xray') {
        // only a show: nothing is written into the document (blocks/view3d/open-anim)
        K3.mode = '3d';
        kdDraw();
        if (m === 'open') K3.toggleAll();
        else K3.setXray(!K3.xray);
      } else {
        K3.mode = m;
        kdDraw();
      }
    };
    KD.win = openWindow({
      id: 'kitdlg',
      title: 'Конструктор кухни',
      size: 'xl',
      cls: 'bldwin kitwin',
      closeId: 'kdClose',
      actions: [
        { n: '3D', data: { kdm: '3d' }, a: mode('3d') },
        { n: 'Развёртка', data: { kdm: '2d' }, a: mode('2d') },
        { n: 'Чертёж и раскрой', data: { kdm: 'dw' }, a: mode('dw') }
      ],
      left: '<div id="kdLeft" class="bld-side"></div>',
      right: '<div id="kdRight" class="bld-side"></div>',
      body: `<div class="bld-view"><canvas id="kdCv" class="bld-cv2"></canvas><canvas id="kd3" class="bld-cv3"></canvas><div class="bld-tools" id="kd3tools" hidden><button class="btn" data-kdm="open" title="Открыть или закрыть все фасады кухни (только показ, в документ не пишется). Щелчок по фасаду в 3D открывает его одного">Открыть / Закрыть</button><button class="btn" data-kdm="xray" title="Рентген: корпус и фасады полупрозрачные, фурнитура видна поверх">Рентген</button></div><div class="hint bld-hint" id="kd3hint">3D: щелчок — выбрать модуль, по фасаду — открыть · перетаскивание — вращение · колесо — масштаб · правая кнопка / Shift — сдвиг</div></div><div id="kdMod" class="bld-bottom"></div>`
    });
    d = KD.win.el;
    d.querySelectorAll('.bld-tools [data-kdm]').forEach(b => b.addEventListener('click', mode(b.dataset.kdm)));
    d.querySelector('#kdCv').addEventListener('click', ev => {
      const r = ev.target.getBoundingClientRect();
      const hit = (KD.hits || []).find(
        h =>
          ev.clientX - r.left >= h.x0 &&
          ev.clientX - r.left <= h.x1 &&
          ev.clientY - r.top >= h.y0 &&
          ev.clientY - r.top <= h.y1
      );
      KD.sel = hit ? hit.id : null;
      renderKitchen();
    });
    new ResizeObserver(() => {
      if (!d.hidden) kdDraw();
    }).observe(d.querySelector('#kdCv'));
    new ResizeObserver(() => {
      if (!d.hidden && K3.mode === '3d') k3Draw();
    }).observe(d.querySelector('#kd3'));
  }
  d.hidden = false;
  renderKitchen();
}
export function kdE() {
  const e = KD.id != null ? byId(KD.id) : null;
  if (e && e.type === 'kisland') return kitHooks.islandKit ? kitHooks.islandKit(e) : null;
  return e;
}
/** Hooks filled by other modules (the island registers its constructor proxy). */
export const kitHooks = {};
/** A number field of the lift group (the weight of the handle: step 0,05 kg, not negative). */
const kitNum = (lab, k, v) =>
  `<label class="fl">${esc(lab)}<input type="number" data-kc="${esc(k)}" value="${Number(v)}" step="0.05" min="0"></label>`;
/**
 * The choice of the AVENTOS lift of the wall modules with a flap by hand (cfg.lift…, aventos.js avLiftFields — the same fields and the hint as in the casework): only while the
 * kitchen has such a module; the hint is counted by the flap of the selected module (else by the first one).
 * @param {object} e kitchen
 * @param {object} L kitLayout(e)
 * @param {function} sel builder of a select of the window (label, key, value, options)
 * @returns {string} html
 */
function kitLiftUi(e, L, sel) {
  const FL = kitFlaps(e, L);
  if (!FL.length || e.island) return '';
  const m = e.mods.find(x => x.id === KD.sel),
    q = FL.find(x => x.it.m === m) || FL[0];
  return `<div class="sech bld-sech">Подъёмник AVENTOS (верхние шкафы)</div><div class="bld-grid">${avLiftFields(e.cfg, kitLiftDims(e, q.f, +q.it.m.w), { sel, num: kitNum })}</div>`;
}
export function renderKitchen() {
  const e = kdE();
  if (!e) return;
  const c = e.cfg,
    L = kitLayout(e);
  const R = L.runs;
  KD.run = Math.min(KD.run, R.length - 1);
  const isl = !!e.island;
  const num = (lab, k, v) => `<label class="fl">${lab}<input type="number" data-kc="${k}" value="${v}"></label>`;
  const sel = (lab, k, v, o, attr = 'data-kc') =>
    `<label class="fl">${lab}<select ${attr}="${k}">${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  const col = (lab, k, v) => `<label class="fl">${lab}<input type="color" data-kc="${k}" value="${v}"></label>`;
  const run = e.runs[KD.run] || {};
  const ENDS = [
    ['auto', 'авто (у свободного торца)'],
    ['panel', 'боковина'],
    ['none', 'нет']
  ];
  $('#kdLeft').innerHTML =
    `<div class="sech">${isl ? 'Стороны острова' : 'Стены кухни'}</div>${R.map(r => `<button class="btn bld-item ${r.i === KD.run ? 'pri' : ''}" data-run="${esc(r.i)}">${isl ? (r.i ? 'Задняя сторона' : 'Рабочая сторона') : 'Стена ' + (r.i + 1)} · ${Math.round(r.L)} мм</button>`).join('')}
    ${
      isl
        ? ''
        : `<div class="sech bld-sech">Торцы стены ${KD.run + 1}</div><div class="bld-grid">${sel('Слева', 'endA', run.endA || 'auto', ENDS, 'data-kr')}${sel('Справа', 'endB', run.endB || 'auto', ENDS, 'data-kr')}${num('Толщина боковины, мм', 'endT', c.endT || 18)}</div>`
    }
    <div class="sech bld-sech">Параметры</div><div class="bld-grid">${num('Опоры / цоколь, мм', 'legs', c.legs)}${isl ? '' : num('Корпус нижний, мм', 'baseH', c.baseH)}${isl ? '' : num('Столешница, мм', 'top', c.top) + num('Глубина столешницы', 'depth', c.depth)}${isl ? '' : num('Низ навесных, мм', 'wallZ', c.wallZ) + num('Высота навесных', 'wallH', c.wallH) + num('Глубина навесных', 'wallD', c.wallD)}
    ${sel('Фасады: исполнение', 'fstyle', c.fstyle || 'flat', Object.entries(KFS))}${sel('Открывание', 'handle', c.handle, Object.entries(KH))}${['bar', 'edge', 'knob'].includes(c.handle) ? sel('Цвет ручек', 'hcol', c.hcol || '#1c1c1c', KHC) : ''}${sel('Ящики Blum', 'drawer', c.drawer, Object.entries(BLUM_DR))}${isl ? '' : sel('Вытяжка (по умолчанию)', 'hood', c.hood || 'built', Object.entries(HOOD_T)) + sel('Высота вытяжки', 'hoodH', c.hoodH || 'flush', Object.entries(HOOD_H)) + ((c.hoodH || 'flush') === 'custom' ? num('Над столешницей, мм', 'hoodZc', c.hoodZc || kitHoodNorm(e)) : '')}${sel('Варочная (по умолчанию)', 'hobT', c.hobT || 'ind', Object.entries(HOB_T))}${sel('Материал мойки', 'sink', c.sink, Object.entries(SINK_MAT))}${
      isl
        ? ''
        : sel('Фартук', 'apron', c.apron, [
            ['tile', 'плитка'],
            ['glass', 'стекло'],
            ['none', 'нет']
          ]) +
          (R.some(r => r.corner) && c.apron !== 'none'
            ? sel('Фартук в углу', 'apronJ', c.apronJ || 'mitre', [
                ['mitre', 'под 45°'],
                ['butt', 'встык']
              ])
            : '')
    }
    ${col('Фасады', 'fcol', c.fcol)}${col('Корпуса', 'ccol', c.ccol)}${isl ? '' : col('Столешница', 'topCol', c.topCol)}${isl ? '' : '<button class="btn" id="kdAuto">Заполнить автоматически</button>'}</div>${kitLiftUi(e, L, sel)}`;
  const groups = {};
  for (const [k, v] of Object.entries(KM)) {
    if (isl && (v.row !== 'low' || v.tall || v.fs)) continue;
    (groups[v.g || 'Прочее'] = groups[v.g || 'Прочее'] || []).push([k, v]);
  }
  $('#kdRight').innerHTML =
    Object.entries(groups)
      .map(
        ([g, list]) =>
          `<details class="kdcat" ${g === 'Нижние' || g === 'Навесные' ? 'open' : ''}><summary class="sech">${esc(g)} <span class="cnt">${list.length}</span></summary>${list
            .map(([k, v]) => `<button class="btn bld-item" data-add="${k}">+ ${esc(v.n)}</button>`)
            .join('')}</details>`
      )
      .join('') +
    `<div class="sech bld-sech">Проверки</div>${
      kitChecks(e)
        .map(([l, m]) => `<div class="${l} bld-chk">${esc(m)}</div>`)
        .join('') || '<div class="hint">Эргономика ✓</div>'
    }`;
  const m = e.mods.find(x => x.id === KD.sel);
  const it = m && L.items.find(i => i.m === m);
  const box = $('#kdMod');
  if (m && it) {
    const row = KM[m.kind].row;
    const kinds = Object.entries(KM)
      .filter(([k, v]) => v.row === row && !(isl && (v.tall || v.fs)))
      .map(([k, v]) => [k, v.n]);
    const extra = [];
    if (m.kind === 'b_sink') {
      const sk = kitSink(e, m);
      extra.push(
        sel(
          'Мойка',
          'sinkT',
          sk.t,
          Object.entries(SINK_T).map(([k, v]) => [k, v.n]),
          'data-km'
        ),
        sel('Установка', 'sinkM', sk.mo, Object.entries(SINK_M), 'data-km'),
        sel('Материал', 'sinkMat', sk.mat, Object.entries(SINK_MAT), 'data-km')
      );
    }
    if (m.kind === 'b_hob' || (m.kind === 'b_oven' && m.hob))
      extra.push(sel('Варочная', 'hobT', kitHobT(e, m), Object.entries(HOB_T), 'data-km'));
    if (m.kind === 'w_hood') extra.push(sel('Вытяжка', 'hood', kitHoodT(e, m), Object.entries(HOOD_T), 'data-km'));
    box.innerHTML = `<div class="bld-row"><b class="bld-ttl">${esc(KM[m.kind].n)}</b>${sel('Тип', 'kind', m.kind, kinds, 'data-km')}<label class="fl">Ширина<select data-km="w">${[
      ...new Set([...KM[m.kind].w, +m.w])
    ]
      .sort((a, b) => a - b)
      .map(w => `<option value="${w}" ${w === +m.w ? 'selected' : ''}>${w}</option>`)
      .join(
        ''
      )}</select></label><label class="fl">Своя ширина<input type="number" data-km="w" value="${esc(m.w)}" class="bld-w"></label>${m.kind === 'b_oven' ? `<label class="ck"><input type="checkbox" data-km="hob" ${m.hob ? 'checked' : ''}>варочная над духовкой</label>` : ''}${extra.join('')}<button class="btn" data-mv="-1">← левее</button><button class="btn" data-mv="1">правее →</button>${m.parts ? (KM[m.kind].own ? '' : '<button class="btn" data-kp="std" title="Вернуть стандартный модуль (свои детали удалятся)">Стандартный модуль</button>') : '<button class="btn pri" data-kp="split" title="Разобрать модуль на боковины, дно, царги, фасады — и править каждую деталь">Разобрать на детали</button>'}<button class="btn" data-del="1">Удалить</button><span class="hint">позиция ${Math.round(it.s0)}…${Math.round(it.s1)} мм</span></div><div id="kdParts"></div>`;
    if (m.parts)
      partsEditor(
        box.querySelector('#kdParts'),
        () => m.parts,
        kitModU(e, it),
        () => {
          changed();
          renderKitchen();
        },
        `Детали модуля «${KM[m.kind].n}» ${m.w} мм`
      );
  } else
    box.innerHTML = `<span class="hint">Щёлкните модуль на развёртке или в 3D, чтобы изменить. Добавление — справа (в конец ${isl ? 'выбранной стороны' : 'выбранной стены'}), порядок — кнопками ← →. Любой модуль можно разобрать на детали, а «Свой модуль из деталей» собрать с нуля.</span>`;
  const used = r =>
    Math.round(L.items.filter(it => it.r === r && it.row === 'low').reduce((a, it) => Math.max(a, it.s1), 0));
  if (KD.win)
    KD.win.setTitle(
      isl ? 'Конструктор острова' : 'Конструктор кухни',
      isl
        ? `${R[KD.run].i ? 'Задняя' : 'Рабочая'} сторона: ${used(R[KD.run])} мм модулей`
        : `Стена ${KD.run + 1}: ${Math.round(R[KD.run].L)} мм · занято низом ${used(R[KD.run])} · столешница ${fmtNum(kitWorktopLen(e) / 1000, 2)} м`
    );
  const ch = () => {
    changed();
    renderKitchen();
  };
  $('#kdLeft')
    .querySelectorAll('[data-run]')
    .forEach(
      b =>
        (b.onclick = () => {
          KD.run = +b.dataset.run;
          KD.sel = null;
          renderKitchen();
        })
    );
  $('#kdLeft')
    .querySelectorAll('[data-kc]')
    .forEach(
      i =>
        (i.onchange = () => {
          pushUndo();
          c[i.dataset.kc] = i.type === 'number' ? parseFloat(i.value) || 0 : i.value;
          avFieldChanged(c, i.dataset.kc);
          ch();
        })
    );
  $('#kdLeft')
    .querySelectorAll('[data-kr]')
    .forEach(
      i =>
        (i.onchange = () => {
          pushUndo();
          if (e.runs[KD.run]) e.runs[KD.run][i.dataset.kr] = i.value;
          ch();
        })
    );
  const auto = $('#kdAuto');
  if (auto)
    auto.onclick = () => {
      pushUndo();
      kitAutofill(e);
      KD.sel = null;
      ch();
    };
  $('#kdRight')
    .querySelectorAll('[data-add]')
    .forEach(
      b =>
        (b.onclick = () => {
          pushUndo();
          const k = b.dataset.add;
          const id = Math.max(0, ...e.mods.map(x => x.id)) + 1;
          const nm = { id, run: KD.run, kind: k, w: KM[k].w.includes(600) ? 600 : KM[k].w[0] };
          e.mods.push(nm);
          if (KM[k].own) {
            const L2 = kitLayout(e);
            const it2 = L2.items.find(x => x.m === nm);
            if (it2) nm.parts = partCarcass(kitModU(e, it2), KM[k].row === 'low' && !KM[k].tall);
          }
          KD.sel = id;
          ch();
        })
    );
  if (!m) return kdDraw();
  box.querySelectorAll('[data-km]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const k = i.dataset.km;
        if (k === 'hob') m.hob = i.checked;
        else if (k === 'w') m.w = Math.max(50, parseFloat(i.value) || m.w);
        else if (k === 'kind') m.kind = i.value;
        else m[k] = i.value;
        ch();
      })
  );
  box.querySelectorAll('[data-kp]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        if (b.dataset.kp === 'split') m.parts = kitModToParts(e, it);
        else delete m.parts;
        ch();
      })
  );
  box.querySelectorAll('[data-mv]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        const row = KM[m.kind].row;
        const same = e.mods.filter(x => x.run === m.run && KM[x.kind].row === row);
        const i = same.indexOf(m),
          j = i + +b.dataset.mv;
        if (j < 0 || j >= same.length) return;
        const ia = e.mods.indexOf(same[i]),
          ib = e.mods.indexOf(same[j]);
        [e.mods[ia], e.mods[ib]] = [e.mods[ib], e.mods[ia]];
        ch();
      })
  );
  box.querySelectorAll('[data-del]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        e.mods.splice(e.mods.indexOf(m), 1);
        KD.sel = null;
        ch();
      })
  );
  kdDraw();
}
/** 2D elevation of the current wall with clickable modules. */
function drawKitchenElevation() {
  const e = kdE();
  const cv = $('#kdCv');
  if (!e || !cv) return;
  const r0 = cv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(1, r0.width * dpr);
  cv.height = Math.max(1, r0.height * dpr);
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#f4f2ee';
  g.fillRect(0, 0, r0.width, r0.height);
  const c = e.cfg,
    L = kitLayout(e),
    R = L.runs[KD.run];
  if (!R) return;
  const H = Math.max(c.wallZ + c.wallH, S.ceil || 2700);
  const k = Math.min((r0.width - 60) / R.L, (r0.height - 60) / H);
  const ox = 30,
    oy = r0.height - 30;
  const X = x => ox + x * k,
    Y = z => oy - z * k;
  KD.hits = [];
  g.strokeStyle = '#9aa1a9';
  g.lineWidth = 1;
  g.strokeRect(X(0), Y(H), R.L * k, H * k);
  g.fillStyle = '#e9e6df';
  g.fillRect(X(0), Y(S.ceil || 2700), R.L * k, 2);
  const zt = c.legs + c.baseH;
  for (const it of L.items.filter(it => it.r === R)) {
    const m = it.m,
      kk = m.kind;
    if (kk === 'gap' || kk === 'wgap') {
      g.setLineDash([4, 3]);
      g.strokeStyle = '#9aa1a9';
      g.strokeRect(
        X(it.s0),
        Y(it.row === 'low' ? zt : c.wallZ + c.wallH),
        (it.s1 - it.s0) * k,
        (it.row === 'low' ? zt : c.wallH) * k
      );
      g.setLineDash([]);
      KD.hits.push({
        id: m.id,
        x0: X(it.s0),
        x1: X(it.s1),
        y0: Y(it.row === 'low' ? zt : c.wallZ + c.wallH),
        y1: Y(it.row === 'low' ? 0 : c.wallZ)
      });
      continue;
    }
    const own = m.parts;
    const ht = kk === 'w_hood' ? kitHoodT(e, m) : '';
    const top = own
        ? Math.max(...own.map(p => p.z + p.h), it.row === 'low' ? 100 : c.wallZ + 100)
        : it.row === 'low'
          ? it.tall
            ? c.wallZ + c.wallH
            : kmFS(kk) || zt
          : c.wallZ + c.wallH,
      bot = own
        ? Math.min(...own.map(p => p.z), it.row === 'low' ? 0 : c.wallZ)
        : it.row === 'low'
          ? 0
          : kk === 'w_hood' && /dome|incl|ceil/.test(ht)
            ? kitHoodZ(e)
            : c.wallZ;
    if (own) {
      for (const p of own.slice().sort((a, b) => a.y + a.d - (b.y + b.d))) {
        g.fillStyle = partCol(p, c);
        g.globalAlpha = p.mat === 'glass' ? 0.5 : 1;
        g.fillRect(X(it.s0 + p.x), Y(p.z + p.h), p.w * k, p.h * k);
        g.globalAlpha = 1;
        g.strokeStyle = '#8a8378';
        g.lineWidth = 0.6;
        g.strokeRect(X(it.s0 + p.x), Y(p.z + p.h), p.w * k, p.h * k);
      }
    } else {
      g.fillStyle = kmFS(kk) ? '#d9dde1' : ht === 'ceil' ? 'rgba(0,0,0,0)' : c.ccol;
      g.fillRect(X(it.s0), Y(top), (it.s1 - it.s0) * k, (top - bot) * k);
    }
    if (kmFS(kk)) {
      g.fillStyle = '#3d4248';
      g.font = '10px "IBM Plex Sans", sans-serif';
      g.textAlign = 'center';
      g.fillText(KM[kk].n.replace('Холодильник ', ''), X((it.s0 + it.s1) / 2), Y(top / 2));
    }
    if (kk === 'w_hood' && /dome|incl|ceil/.test(ht)) {
      g.fillStyle = '#c7ccd2';
      const hz = ht === 'ceil' ? (S.ceil || 2700) - 30 : kitHoodZ(e);
      g.fillRect(X(it.s0), Y(hz + (ht === 'ceil' ? 30 : 380)), (it.s1 - it.s0) * k, (ht === 'ceil' ? 30 : 380) * k);
    }
    for (const f of kitFrontsOf(e, it)) {
      g.fillStyle = f.tech ? '#2b2f35' : f.kind === 'glass' ? '#4a5560' : f.kind === 'blind' ? '#cfc8bb' : c.fcol;
      g.fillRect(X(it.s0 + f.x0), Y(f.z1), (f.x1 - f.x0) * k, (f.z1 - f.z0) * k);
      g.strokeStyle = '#8a8378';
      g.lineWidth = 0.8;
      g.strokeRect(X(it.s0 + f.x0), Y(f.z1), (f.x1 - f.x0) * k, (f.z1 - f.z0) * k);
    }
    if (it.row === 'low' && !it.tall && !kmFS(kk) && !own) {
      g.fillStyle = '#8a8f96';
      g.fillRect(X(it.s0), Y(c.legs), (it.s1 - it.s0) * k, c.legs * k);
    }
    const sel = KD.sel === m.id;
    g.strokeStyle = sel ? '#e08a2e' : '#5d646c';
    g.lineWidth = sel ? 2.5 : 1;
    g.strokeRect(X(it.s0), Y(top), (it.s1 - it.s0) * k, (top - bot) * k);
    g.fillStyle = '#3d4248';
    g.font = '11px "IBM Plex Mono", monospace';
    g.textAlign = 'center';
    g.fillText(String(m.w), X((it.s0 + it.s1) / 2), Y(bot) + (it.row === 'low' ? 14 : -4));
    KD.hits.push({ id: m.id, x0: X(it.s0), x1: X(it.s1), y0: Y(top), y1: Y(bot) });
  }
  // worktop line
  g.fillStyle = c.topCol;
  for (const sg of kitTopSegs(e, L, R)) g.fillRect(X(sg.s0), Y(zt + c.top), (sg.s1 - sg.s0) * k, c.top * k);
  // end panels
  g.fillStyle = c.endCol || c.fcol;
  g.strokeStyle = '#5d646c';
  g.lineWidth = 1;
  for (const x of [R.endA ? -R.ET : null, R.endB ? Math.max(R.lowEnd || 0, R.upEnd || 0) : null]) {
    if (x == null) continue;
    g.fillRect(X(x), Y(zt), R.ET * k, zt * k);
    g.strokeRect(X(x), Y(zt), R.ET * k, zt * k);
    if (L.items.some(it => it.r === R && it.row === 'up')) {
      g.fillRect(X(x), Y(c.wallZ + c.wallH), R.ET * k, c.wallH * k);
      g.strokeRect(X(x), Y(c.wallZ + c.wallH), R.ET * k, c.wallH * k);
    }
  }
  if (R.corner) {
    g.fillStyle = '#cfc8bb';
    g.fillRect(X(0), Y(zt + c.top), c.depth * k, (zt + c.top) * k);
    g.fillStyle = '#3d4248';
    g.fillText('угол', X(c.depth / 2), Y(zt / 2));
  }
  g.fillStyle = '#3d4248';
  g.textAlign = 'left';
  g.font = '11px "IBM Plex Sans", sans-serif';
  g.fillText(`Стена ${R.i + 1} — развёртка, вид на фасады`, 10, 16);
}

/** Redraws the view area of the kitchen dialog in the current mode (3D, or the 2D elevation as fallback). */
function kdDraw() {
  const c3 = $('#kd3'),
    c2 = $('#kdCv'),
    hint = $('#kd3hint');
  if (!c3 || !c2) return;
  if (K3.mode === '3d' && !drawKitchen3D(c3, kdE())) K3.mode = '2d';
  const is3 = K3.mode === '3d';
  c3.hidden = !is3;
  c2.style.visibility = is3 ? 'hidden' : 'visible';
  if (hint) hint.hidden = !is3;
  const tl = $('#kd3tools');
  if (tl) tl.hidden = !is3;
  k3Btns();
  if (!is3) drawKitchenElevation();
}

/* ---------- tools ---------- */
defineTools({
  kitchen: {
    command: { t: 'КУХНЯ', m: mkKitchen, a: ['kitchen', 'кухня'] },
    title: 'Кухня (конструктор модулей) · КУХНЯ',
    icon: '<path d="M2.5 9h15v8.5h-15z"/><path d="M2.5 9V7.5h15V9"/><path d="M7.5 9v8.5M12.5 9v8.5"/><path d="M4 2.5h12v3H4z"/><circle cx="15" cy="8.2" r=".6"/>',
    help: 'Кухня: точки вдоль стен (прямая / Г / П), Enter — откроется конструктор модулей.'
  }
});
