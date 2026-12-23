/**
 * blocks/furniture/casework
 *
 * Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems,
 * bookcases): the zone is picked along the finished walls like the kitchen, then the product is configured in a
 * constructor (blocks/furniture/casework-ui): sections, interior zones (shelves, rods, drawers, pull-outs, lift…),
 * fronts (LDSP, painted MDF flat / milled / shaker / classic panel, veneer, MDF frame with glass, aluminium frame
 * with glass, frameless glass, mirror), handles, opening (hinged doors, sliding doors, open), and every gap that
 * matters on site: plinth / legs / floor gap of the fronts, ceiling gap with a filler strip or an antresol,
 * wall gaps with fillers, gap behind the carcass, front gaps.
 *
 * Run-local coordinates: x along the wall from the run start, y from the wall face into the room, z up from the
 * floor. Every carcass part carries its box, so the 3D model, the drawings and the cutting list are the same data.
 */
import { S, ensureLayer, view, visible } from '../../core/document.js';
import { C, ctx } from '../../core/env.js';
import { P, add, dist, fmtNum, inPoly, mul, nrm, segPt, sub } from '../../core/geom.js';
import { addEnt, changed } from '../../core/history.js';
import { MB, roundPath } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { wallInfo } from '../building/index.js';
import { spanTop } from '../building/slabs/z-limit.js';
import { defineTools } from '../commands/index.js';
import { cR, esc, escNum, log, xGroups } from '../uikit/index.js';
import { captionBox, pathPoly, w2s } from '../view2d/index.js';
import {
  meshGroup,
  oa3Action,
  oa3Attach,
  oa3Btns,
  oaInnerShare,
  oaRotZ,
  oaShift,
  oaStep,
  oaTravel
} from '../view3d/index.js';
import {
  AV_MDF_KG,
  avArms,
  avBill,
  avChecks,
  avChosen,
  avFrontKg,
  avFrontLocal,
  avHalves,
  avMech,
  avMechTop,
  avRec
} from './aventos.js';
import { BLUM_DR, BLUM_NL, hingesFor } from './cabinets.js';
import { openCasework } from './casework-ui.js';
import { dr3Box, dr3Cut, dr3FrontBores, dr3HandleSpots, dr3Screws } from './drill-3d.js';
import { drBores, drRows, drillUnit } from './drilling.js';
import { openFurnDraw } from './furniture-drawings.js';
import {
  HW_BOX_UP,
  HW_FRONT_GAP,
  HW_RUN_UP,
  HW_SPACER_ADD,
  hwBoxFits,
  hwBoxFrontNote,
  hwCupPockets,
  hwDoorDamperRows,
  hwDoorMotion,
  hwDrawerExtra,
  hwDrawerLabel,
  hwDrawerModel,
  hwDrawerOpen,
  hwDrawerOpenRows,
  hwFeetPut,
  hwHingeBlocks,
  hwHingeEnvelope,
  hwHingePick,
  hwHingePlace,
  hwHingeStripAt,
  hwHingeZs,
  hwLegNote,
  hwLegsPut,
  hwPutDamper,
  hwPutDrawer,
  hwPutHinges,
  hwPutLift,
  hwPutLiftArms,
  hwPutRunners,
  hwPutServoBase,
  hwPutServoDrive,
  hwPutTipBm,
  hwPutTipOn,
  hwReady,
  hwRodPut,
  hwRunnerModel,
  hwServoWatts,
  hwTipBmPick,
  hwTipOnAdapterRow,
  hwTipOnOn,
  hwTipOnPose,
  hwTipPos
} from './hw-models.js';
import { kitNormal } from './kitchen.js';
import { partCol, partsToCut } from './parts-editor.js';
import { sfFix, sfPut, sfRows, sfThickNote } from './shelf-ecc.js';

/* ---------- catalogues ---------- */
export var CW_PR = {
  wardrobe: 'Шкаф распашной',
  coupe: 'Шкаф-купе',
  niche: 'Встроенный шкаф-купе в нишу',
  hall: 'Прихожая',
  walkin: 'Гардеробная система (без дверей)',
  library: 'Стеллаж / библиотека',
  rack: 'Стеллаж открытый (без задней стенки, на опорах или к стене)',
  tumba: 'Тумба / комод (выдвижные ящики)',
  wallcab: 'Навесной шкаф',
  box: 'Глухой короб (зашить трубы, стояк, закрыть нишу)',
  shelf: 'Навесная полка (открытая, на скрытом крепеже)',
  nichecab: 'Мебель в нишу (встроенная: шкаф над инсталляцией, в нишу стены)'
};
/** Front types: thickness, sheet material for the cutting list (or an order item), mass kg/m². */
export var CW_FT = {
  ldsp: { n: 'ЛДСП 16, кромка ПВХ 2 мм', t: 16, mat: 'ldsp', kg: 11.5 },
  mdf: { n: 'МДФ 19 крашеный (эмаль), гладкий', t: 19, mat: 'front', kg: AV_MDF_KG, mdf: true },
  mill: { n: 'МДФ 19 крашеный, фрезеровка', t: 19, mat: 'front', kg: 14.4, mdf: true, mill: true },
  shaker: { n: 'МДФ 22 филёнчатый (шейкер)', t: 22, mat: 'front', kg: 15.8, mdf: true, frame: 70 },
  classic: {
    n: 'МДФ 22, фигурная филёнка (классика)',
    t: 22,
    mat: 'front',
    kg: 16.2,
    mdf: true,
    frame: 80,
    raised: true
  },
  veneer: { n: 'МДФ 19 шпонированный (дуб, орех)', t: 19, mat: 'front', kg: 14.4 },
  fglass: { n: 'Рамка МДФ 22 со стеклом 4 мм', t: 22, mat: 'front', kg: 13, mdf: true, frame: 60, glass: true },
  alu: {
    n: 'Алюминиевая рамка 20 мм со стеклом 4 мм',
    t: 20,
    mat: 'Рамка алюм. 20 мм + стекло 4 мм',
    kg: 11,
    alu: 20,
    glass: true
  },
  aluw: {
    n: 'Алюминиевая рамка 45 мм со стеклом 4 мм',
    t: 20,
    mat: 'Рамка алюм. 45 мм + стекло 4 мм',
    kg: 11.5,
    alu: 45,
    glass: true
  },
  glass: {
    n: 'Стекло закалённое 6 мм без рамы',
    t: 6,
    mat: 'Стекло закалённое 6 мм, обработка кромки',
    kg: 15,
    glass: true,
    bare: true
  },
  mirror: { n: 'Зеркало 4 мм на основе ЛДСП 10', t: 14, mat: 'Зеркало 4 мм + ЛДСП 10', kg: 17, mirror: true },
  none: { n: 'Без фасада (открытая секция)', t: 0, none: true }
};
export var CW_MILL = {
  frame: 'рамка по периметру',
  frame2: 'двойная рамка',
  h: 'горизонтальные пазы',
  v: 'вертикальные пазы',
  fluted: 'рейка (флютинг)',
  grid: 'решётка'
};
export var CW_GLASS = {
  clear: { n: 'прозрачное', c: '#d4e6ea', op: 0.28 },
  satin: { n: 'матовое (сатин)', c: '#e6edee', op: 0.72 },
  bronze: { n: 'бронза', c: '#9b7a58', op: 0.55 },
  graphite: { n: 'графит', c: '#4a5056', op: 0.62 },
  fluted: { n: 'рифлёное', c: '#d8e6e8', op: 0.6 },
  lacobel: { n: 'крашеное (лакобель)', c: null, op: 1 }
};
/** Handles: projection from the front (mm) matters for the opening next to a wall. */
export var CW_HD = {
  push: { n: 'Без ручек — TIP-ON (открывание нажатием)', pr: 0 },
  bar: { n: 'Ручка-скоба', pr: 32, sizes: [96, 128, 160, 192, 256, 320] },
  long: { n: 'Длинная ручка-рейлинг', pr: 35, sizes: [448, 640, 800, 1000, 1200] },
  knob: { n: 'Ручка-кнопка', pr: 28 },
  edge: { n: 'Торцевая профиль-ручка (на кромку)', pr: 14 },
  gola: { n: 'Вертикальный профиль Gola (скрытая ручка)', pr: 0 },
  milled: { n: 'Фрезерованная ручка в фасаде (только МДФ)', pr: 0, mdf: true },
  leather: { n: 'Кожаная петля', pr: 24 }
};
export var CW_HCOL = {
  black: ['чёрный матовый (RAL 9011)', '#1c1c1c'],
  chrome: ['хром', '#c9cdd1'],
  brass: ['латунь', '#c2a35a'],
  steel: ['нерж. сталь, сатин', '#a9adb0']
};
export var CW_HINGE = {
  110: 'Blum CLIP top 110°',
  155: 'Blum CLIP top 155° (нулевой выступ — ящики без проставок)',
  95: 'Blum CLIP top 95° (для толстых фасадов и рамок)'
};
export var CW_SL = {
  bottom: { n: 'Опорная (ролики снизу), алюминиевый профиль', allow: 40 },
  top: { n: 'Подвесная (ролики сверху), алюминиевый профиль', allow: 60 }
};
export var CW_SLF = {
  ft: 'фасадный материал (как у фасадов)',
  mirror: 'зеркало',
  combo: 'фасад + зеркальная вставка в середине',
  alt: 'чередование: крайние — фасад, средние — зеркало'
};
export var CW_ZK = {
  shelves: { n: 'Полки переставные', cnt: true, def: 3 },
  rod: { n: 'Штанга для одежды', min: 850 },
  rodx: { n: 'Штанга выдвижная (торцевая)', min: 800 },
  lift: { n: 'Пантограф (лифт для одежды)', min: 950 },
  drawers: { n: 'Ящики внутренние', cnt: true, def: 3 },
  trousers: { n: 'Брючница выдвижная', min: 600 },
  shoes: { n: 'Полки для обуви наклонные', cnt: true, def: 3 },
  baskets: { n: 'Корзины сетчатые выдвижные', cnt: true, def: 3 },
  open: { n: 'Свободная зона (чемоданы, пылесос)' }
};
/** Interior presets of a section, zones from the bottom up (h 0 — takes the rest). */
export var CW_SP = {
  long: {
    n: 'Длинная одежда',
    z: [
      { k: 'rod', h: 1650 },
      { k: 'shelves', n: 1, h: 0 }
    ]
  },
  short2: {
    n: 'Короткая одежда в 2 яруса',
    z: [
      { k: 'rod', h: 950 },
      { k: 'rod', h: 880 },
      { k: 'shelves', n: 1, h: 0 }
    ]
  },
  shelves: { n: 'Полки', z: [{ k: 'shelves', n: 5, h: 0 }] },
  drawers: {
    n: 'Ящики + полки',
    z: [
      { k: 'drawers', n: 3, h: 560 },
      { k: 'shelves', n: 3, h: 0 }
    ]
  },
  shoes: {
    n: 'Обувь + штанга',
    z: [
      { k: 'shoes', n: 3, h: 520 },
      { k: 'rod', h: 1080 },
      { k: 'shelves', n: 1, h: 0 }
    ]
  },
  trousers: {
    n: 'Брючница + полки',
    z: [
      { k: 'trousers', h: 720 },
      { k: 'shelves', n: 3, h: 0 }
    ]
  },
  baskets: {
    n: 'Корзины + штанга',
    z: [
      { k: 'baskets', n: 3, h: 640 },
      { k: 'rod', h: 1000 },
      { k: 'shelves', n: 1, h: 0 }
    ]
  },
  lift: {
    n: 'Полки + пантограф',
    z: [
      { k: 'shelves', n: 2, h: 760 },
      { k: 'lift', h: 0 }
    ]
  },
  open: { n: 'Открытая ниша', z: [{ k: 'open', h: 0 }] },
  chest: { n: 'Ящики на всю высоту (комод)', z: [{ k: 'open', h: 0 }] }
};
const CW_KG = { ldsp: 11.5, hdf: 2.6 };

export function cwDefaults() {
  return {
    product: 'wardrobe',
    H: 2400, // set height of the product; 0 — up to the ceiling minus the ceiling gap (only on request)
    D: 600, // full depth: carcass + fronts (or + the sliding door zone)
    gTop: 40,
    hv: 1, // height model of v39.11 (set height, nothing added over it)
    topFill: 'none', // none | strip | ant — nothing is added over the product unless chosen
    antH: 450,
    antOpen: 'hinge', // hinge | lift
    lift: '', // AVENTOS of the flap by hand: '' (no choice: the old row), 'none', or a kind of aventos.js (hk, hks, hkxs, hki, hf, hs, hl)
    liftArt: '', // article of the power mechanism (aventos.js AV_KINDS[lift].mechs)
    liftArm: '', // article of the lever (kinds with a choice of levers)
    liftHg: 0, // weight of one handle of the flap, kg (0 — not known: LF without the handle; aventos.js avLF)
    gL: 5,
    gR: 5,
    fillL: 50,
    fillR: 50,
    cornerFill: 60,
    gB: 15,
    base: 'plinth', // plinth | legs | floor | hang
    plH: 80,
    plR: 40,
    hangZ: 300,
    frontFloor: false,
    fgFloor: 10,
    fg: 3,
    fgE: 1.5,
    build: 'single', // single | modules | built
    t: 16,
    col: '#efece6',
    back: 'hdf',
    open: 'hinge', // hinge | slide | none
    hingeAng: 110,
    sl: { sys: 'bottom', n: 0, ov: 30, fill: 'alt', split: 0, pcol: '#c9cdd1' },
    ft: 'mill',
    mill: 'frame',
    glass: 'satin',
    fcol: '#e9e4da',
    handle: 'long',
    hSize: 640,
    hCol: 'black',
    hZ: 1050,
    drawer: 'legrabox',
    drH: 200,
    showOpen: false
  };
}
const cwFT = (c, s) => CW_FT[(s && s.ft) || c.ft] || CW_FT.ldsp;

/* ---------- runs and layout ---------- */
function cwRuns(e) {
  return e.runs.map((r, i) => {
    const u = nrm(sub(r.b, r.a)),
      L = dist(r.a, r.b);
    const n = r.n ? P(r.n.x, r.n.y) : P(-u.y, u.x);
    const prev = i > 0 ? e.runs[i - 1] : null;
    const corner = !!(prev && dist(prev.b, r.a) < 50);
    return { i, a: r.a, b: r.b, u, n, L, corner, wa: !corner && r.wa !== false, wb: r.wb !== false };
  });
}
export function cwXF(r) {
  return (x, y, z) => {
    const q = add(add(r.a, mul(r.u, x)), mul(r.n, y));
    return [q.x, q.y, z];
  };
}
/**
 * Full geometry of the product: runs with carcass extents, sections with interior zones, fronts.
 * G.fronts: door | drawer | flap | coupe; G.items: rods, lifts, pull-outs (3D and hardware).
 */
export function cwGeom(e) {
  const c = e.cfg;
  const t = +c.t || 16;
  const ceil = S.ceil || 2700;
  const slide = c.open === 'slide',
    noFront = c.open === 'none';
  const FT = cwFT(c);
  const ft = slide || noFront ? 0 : FT.t;
  const rail = slide ? 100 : 0;
  // shelves and furniture in a niche can be shallow (a niche in a partition is 75–200 mm deep)
  const Dc = Math.max(c.product === 'shelf' || c.product === 'nichecab' ? 80 : 250, c.D - ft - rail);
  const yB = +c.gB || 0,
    yF = yB + Dc;
  const zb = c.base === 'floor' ? 0 : c.base === 'hang' ? +c.hangZ : +c.plH;
  const zt = Math.min(ceil, c.H > 0 ? +c.H : ceil - (+c.gTop || 0));
  const zIn0 = zb + t,
    zIn1 = zt - t;
  const ant = c.topFill === 'ant' ? Math.max(200, +c.antH || 450) : 0;
  const zA = ant ? zIn1 - ant - t : zIn1;
  const fg = +c.fg,
    fgE = +c.fgE;
  const G = {
    c,
    t,
    ceil,
    slide,
    noFront,
    ft,
    rail,
    Dc,
    yB,
    yF,
    zb,
    zt,
    zIn0,
    zIn1,
    zA,
    ant,
    runs: [],
    secs: [],
    fronts: [],
    items: [],
    over: []
  };
  const R = cwRuns(e);
  let gi = 0;
  for (const r of R) {
    const prev = r.corner ? G.runs[r.i - 1] : null;
    const start = prev ? yB + c.D + 2 : 0;
    const xs0 = start + (r.wa ? +c.gL : 0),
      xs1 = r.L - (r.wb ? +c.gR : 0);
    const fillL = slide ? 0 : prev ? +c.cornerFill : r.wa ? +c.fillL : 0,
      fillR = slide ? 0 : r.wb ? +c.fillR : 0;
    const x0 = xs0 + fillL,
      x1 = xs1 - fillR;
    const RR = { ...r, start, xs0, xs1, x0, x1, fillL, fillR, secs: [], doors: [] };
    G.runs.push(RR);
    const secs = e.secs.filter(s => s.run === r.i);
    const fixed = secs.reduce((a, s) => a + (+s.w > 0 ? +s.w : 0), 0);
    const nA = secs.filter(s => !(+s.w > 0)).length;
    const wA = nA ? (x1 - x0 - fixed) / nA : 0;
    if (fixed + (nA ? nA * 250 : 0) > x1 - x0 + 1) G.over.push({ r: RR, d: fixed + nA * 250 - (x1 - x0) });
    let b = x0;
    secs.forEach((s, i) => {
      const w = +s.w > 0 ? +s.w : wA;
      const first = i === 0,
        last = i === secs.length - 1;
      const mod = c.build === 'modules';
      const S_ = {
        sec: s,
        R: RR,
        i,
        gi: ++gi,
        first,
        last,
        b0: b,
        b1: b + w,
        w,
        ix0: b + (mod || first ? t : t / 2),
        ix1: b + w - (mod || last ? t : t / 2)
      };
      b += w;
      cwZones(G, S_);
      RR.secs.push(S_);
      G.secs.push(S_);
    });
    RR.used = b;
    if (slide) cwCoupe(G, RR);
  }
  if (!slide && !noFront) for (const S_ of G.secs) cwHingedFronts(G, S_);
  for (const S_ of G.secs) cwItems(G, S_);
  return G;
}
/** Thicknesses of the LDSP of the program, mm: the spacer takes the nearest one that is not smaller than the need. */
const CW_SPACER_ROW = [16, 18, 22, 25, 32];
/**
 * Thickness of a spacer for the need `need` (mm): the nearest of CW_SPACER_ROW that is not smaller; above 32 mm — the smallest pack of two sheets of the row
 * (2 × 18 = 36 …), above the pack — whole panel thicknesses t.
 */
function cwSpacerT(need, t) {
  const one = CW_SPACER_ROW.find(x => x >= need);
  if (one) return one;
  let best = Infinity;
  for (const a of CW_SPACER_ROW) for (const b of CW_SPACER_ROW) if (a + b >= need && a + b < best) best = a + b;
  return best < Infinity ? best : Math.ceil(need / t) * t;
}
/**
 * Spacers (false strips) next to inner drawers / pull-outs: behind hinged doors for the hinge arms (none with 155° zero-protrusion
 * hinges), behind sliding doors to clear the door joints. { L, R } — thickness on each side, mm.
 * Behind a hinged door (fd9): the thickness is the reach of the closed hinge with its plate inside the carcass (hwHingeEnvelope: from the models of the
 * hinge and the plate) plus HW_SPACER_ADD, taken from CW_SPACER_ROW (cwSpacerT); `reachL` / `reachR` — those reaches, `back` — how far the hinge reaches behind the
 * door (the fronts of the inner drawers stand HW_FRONT_GAP before it, cwItems). Without the data of the model the old rule: t (2t at 95°), `back` 0.
 */
function cwSpacers(G, S_) {
  const c = G.c,
    t = G.t;
  const sp = { L: 0, R: 0, why: '', back: 0, reachL: 0, reachR: 0 };
  if (G.slide) {
    for (const [a, b] of cwCoupeJoints(S_.R)) {
      if (!(S_.ix0 < b && S_.ix1 > a)) continue;
      if ((a + b) / 2 < (S_.ix0 + S_.ix1) / 2) sp.L = Math.max(sp.L, b - S_.ix0);
      else sp.R = Math.max(sp.R, S_.ix1 - a);
    }
    sp.L = sp.L ? Math.ceil(sp.L / t) * t : 0;
    sp.R = sp.R ? Math.ceil(sp.R / t) * t : 0;
    sp.why = 'coupe';
    return sp;
  }
  if (G.noFront || cwFT(c, S_.sec).none || +c.hingeAng === 155) return sp;
  const th = +c.hingeAng === 95 ? 2 * t : t;
  const doors = G.fronts.filter(f => f.sec === S_ && f.kind === 'door' && !f.ant);
  for (const d of doors) {
    const env = hwHingeEnvelope(cwHingePick(d));
    sp[d.hinge] = env ? cwSpacerT(env.reachIn + HW_SPACER_ADD, t) : th;
    if (env) {
      sp['reach' + d.hinge] = env.reachIn;
      sp.back = Math.max(sp.back, env.back);
    }
  }
  sp.why = 'hinge';
  return sp;
}
/** Rods, lifts, pull-outs and inner drawers of a section (3D, hardware, parts). */
function cwItems(G, S_) {
  const t = G.t;
  const pull = S_.zones.some(z => ['drawers', 'baskets', 'trousers'].includes(z.k));
  S_.sp = pull ? cwSpacers(G, S_) : { L: 0, R: 0, why: '' };
  const ax0 = S_.ix0 + S_.sp.L,
    ax1 = S_.ix1 - S_.sp.R;
  // the outer face of the fronts of the inner drawers (from the back of the carcass): 4 mm before the edge of the panels, behind hinges — HW_FRONT_GAP behind the
  // closed hinge with its plate (the door sits on the edge), whole mm down
  const yf = S_.sp.why === 'hinge' && S_.sp.back ? Math.floor(G.Dc - S_.sp.back - HW_FRONT_GAP) : G.Dc - 4;
  S_.yf = yf;
  const NL = BLUM_NL(yf - 6);
  for (const z of S_.zones) {
    const k = z.k;
    if (k === 'rod') G.items.push({ kind: 'rod', S_, x0: S_.ix0, x1: S_.ix1, z: z.z1 - 60, z0: z.z0, z1: z.z1 });
    if (k === 'rodx') G.items.push({ kind: 'rodx', S_, x0: (S_.ix0 + S_.ix1) / 2, z: z.z1 - 40, z0: z.z0, z1: z.z1 });
    if (k === 'lift') G.items.push({ kind: 'lift', S_, x0: S_.ix0, x1: S_.ix1, z: z.z1 - 110, z0: z.z0, z1: z.z1 });
    if (k === 'trousers') G.items.push({ kind: 'trousers', S_, x0: ax0, x1: ax1, z0: z.z0, z1: z.z1, NL, yf });
    if (k === 'baskets')
      for (let j = 0; j < Math.max(1, z.n); j++) {
        const hh = z.h / Math.max(1, z.n);
        G.items.push({
          kind: 'basket',
          S_,
          x0: ax0,
          x1: ax1,
          z0: z.z0 + j * hh + 10,
          z1: z.z0 + j * hh + Math.min(hh - 20, 220),
          NL,
          yf
        });
      }
    if (k === 'drawers' && z.n) {
      const hh = z.h / z.n;
      for (let j = 0; j < z.n; j++) {
        const fz0 = z.z0 + j * hh + 2;
        G.items.push({
          kind: 'idrawer',
          S_,
          z: z,
          x0: ax0,
          x1: ax1,
          z0: fz0,
          z1: fz0 + hh - 6,
          NL,
          yf,
          // the box height: under the front (the top of the box ≥ HW_BOX_GAP below the top of the front, the front is hh − 6 tall; the box stands HW_BOX_UP − 16 higher than its bottom board)
          bh: Math.min(186, Math.max(70, hh - 50), hh - 25)
        });
      }
    }
  }
  void t;
}
/** Interior zones of a section from the bottom up, separated by fixed shelves. */
function cwZones(G, S_) {
  const c = G.c,
    s = S_.sec,
    t = G.t;
  const all = !!s.xdrAll && !G.slide && !G.noFront && !cwFT(c, s).none;
  const xdr = G.slide || G.noFront || cwFT(c, s).none ? 0 : all ? Math.max(1, s.xdr | 0 || 3) : Math.max(0, s.xdr | 0);
  // a chest of drawers: the drawers share the whole height, there is no door and no interior above them
  const drH = all ? (G.zA - G.zIn0 - (xdr - 1) * t) / xdr : +s.xdrH || +c.drH || 200;
  S_.xdr = xdr;
  S_.xdrAll = all;
  S_.zDr = xdr ? (all ? G.zA - t : G.zIn0 + xdr * drH) : null; // fixed shelf above the external drawers
  const z0 = xdr ? S_.zDr + t : G.zIn0,
    z1 = G.zA;
  const Z = all ? [] : (s.zones && s.zones.length ? s.zones : [{ k: 'shelves', n: 3, h: 0 }]).slice();
  const fixedH = Z.reduce((a, z) => a + (+z.h > 0 ? +z.h : 0), 0);
  const nA = Z.filter(z => !(+z.h > 0)).length;
  const room = z1 - z0 - (Z.length - 1) * t;
  const hA = nA ? (room - fixedH) / nA : 0;
  let z = z0;
  S_.zones = Z.map((q, i) => {
    const h = +q.h > 0 ? +q.h : hA;
    const o = { q, i, k: q.k, n: Math.max(0, q.n | 0), z0: z, z1: z + h, h };
    z += h + t;
    return o;
  });
  S_.zOver = nA ? hA < 150 : Math.abs(room - fixedH) > 1 ? room - fixedH : 0;
  S_.zTop = z1;
}
export function cwLeaves(S_) {
  const s = S_.sec;
  return s.leaves === 1 || s.leaves === 2 ? s.leaves : S_.w > 650 ? 2 : 1;
}
function cwHingedFronts(G, S_) {
  const c = G.c,
    s = S_.sec,
    t = G.t,
    fg = +c.fg,
    fgE = +c.fgE;
  const FT = cwFT(c, s);
  if (FT.none) return;
  const R = S_.R;
  const x0 = S_.b0 + (S_.first ? fgE : fg / 2),
    x1 = S_.b1 - (S_.last ? fgE : fg / 2);
  const zBot = c.frontFloor && c.base !== 'hang' ? +c.fgFloor : G.zb + fgE;
  const zTop = G.zt - fgE;
  const mainTop = G.ant ? G.zA + t / 2 - fg / 2 : zTop;
  let mainBot = zBot;
  const base = { sec: S_, R, ft: FT, s };
  if (S_.xdr) {
    const top = S_.xdrAll ? mainTop : S_.zDr + t / 2 - fg / 2;
    const h = (top - zBot - (S_.xdr - 1) * fg) / S_.xdr;
    for (let i = 0; i < S_.xdr; i++) {
      const z0 = zBot + i * (h + fg);
      G.fronts.push({
        ...base,
        kind: 'drawer',
        x0,
        x1,
        z0,
        z1: z0 + h,
        ix0: S_.ix0,
        ix1: S_.ix1,
        NL: BLUM_NL(G.Dc - 10)
      });
    }
    mainBot = top + fg;
    if (S_.xdrAll) return;
  }
  // a blind panel (a box over pipes, a closed niche): fixed to the carcass, no hinges, no handle
  if (c.open === 'fixed' || s.fixed) {
    G.fronts.push({ ...base, kind: 'fixed', x0, x1, z0: mainBot, z1: zTop });
    return;
  }
  const n = cwLeaves(S_);
  const hingeAuto = S_.first ? 'L' : S_.last ? 'R' : S_.gi % 2 ? 'L' : 'R';
  if (n === 2) {
    const xm = (x0 + x1) / 2;
    G.fronts.push({ ...base, kind: 'door', x0, x1: xm - fg / 2, z0: mainBot, z1: mainTop, hinge: 'L' });
    G.fronts.push({ ...base, kind: 'door', x0: xm + fg / 2, x1, z0: mainBot, z1: mainTop, hinge: 'R' });
  } else G.fronts.push({ ...base, kind: 'door', x0, x1, z0: mainBot, z1: mainTop, hinge: s.hinge || hingeAuto });
  if (G.ant) {
    const z0 = G.zA + t / 2 + fg / 2;
    if (c.antOpen === 'lift') G.fronts.push({ ...base, kind: 'flap', x0, x1, z0, z1: zTop, ant: true });
    else if (n === 2) {
      const xm = (x0 + x1) / 2;
      G.fronts.push({ ...base, kind: 'door', x0, x1: xm - fg / 2, z0, z1: zTop, hinge: 'L', ant: true });
      G.fronts.push({ ...base, kind: 'door', x0: xm + fg / 2, x1, z0, z1: zTop, hinge: 'R', ant: true });
    } else G.fronts.push({ ...base, kind: 'door', x0, x1, z0, z1: zTop, hinge: s.hinge || hingeAuto, ant: true });
  }
}
/** Sliding doors of a run: equal doors overlapping by the profile width, alternating tracks. */
function cwCoupe(G, R) {
  const c = G.c,
    sl = c.sl || {};
  const W = R.xs1 - R.xs0;
  const n = Math.max(2, sl.n | 0 || Math.max(2, Math.ceil(W / 900)));
  const ov = +sl.ov || 30;
  const dw = (W + (n - 1) * ov) / n;
  const built = c.build === 'built';
  const z0 = built ? 0 : G.zb + G.t,
    z1 = built ? G.zt : G.zt - G.t;
  const allow = (CW_SL[sl.sys] || CW_SL.bottom).allow;
  const dz0 = z0 + (sl.sys === 'top' ? 15 : 12);
  const H = z1 - z0 - allow;
  R.coupe = { n, ov, dw, z0, z1, H, W };
  for (let k = 0; k < n; k++) {
    const x0 = R.xs0 + k * (dw - ov);
    const track = n === 3 ? (k === 1 ? 1 : 0) : k % 2;
    const fill =
      sl.fill === 'mirror'
        ? 'mirror'
        : sl.fill === 'alt'
          ? k === 0 || k === n - 1
            ? 'ft'
            : 'mirror'
          : sl.fill === 'combo'
            ? 'combo'
            : 'ft';
    const f = { kind: 'coupe', R, x0, x1: x0 + dw, z0: dz0, z1: dz0 + H, track, k, fill, ft: cwFT(c) };
    R.doors.push(f);
    G.fronts.push(f);
  }
}
/** Joint zones of the sliding doors in run-local x (doors overlap there; a drawer behind it hits the profile). */
function cwCoupeJoints(R) {
  const out = [];
  for (let k = 1; k < R.doors.length; k++) out.push([R.doors[k].x0 - 25, R.doors[k - 1].x1 + 25]);
  return out;
}

/* ---------- parts (деталировка): per section a unit, plus fillers of each run ---------- */
const cwRound = v => Math.round(v);
/**
 * Units for the drawings: { name, c: {w,h,d}, parts, no, sec } — boxes local to the section cell:
 * x from the cell start, y from the carcass back, z from the floor.
 */
export function cwUnits(e, G = cwGeom(e)) {
  const c = e.cfg,
    t = G.t;
  const units = [];
  const sideZ0 = c.base === 'plinth' ? 0 : G.zb;
  for (const S_ of G.secs) {
    const s = S_.sec,
      w = S_.w,
      R = S_.R;
    const parts = [];
    const add_ = (name, L, W, box, edge, mat, qty = 1, grp = 'Корпус', th, hinge) =>
      parts.push({
        name,
        L: cwRound(L),
        W: cwRound(W),
        t: th || (mat === 'hdf' ? 3 : t),
        mat: mat || 'ldsp',
        edge: edge || '',
        box,
        qty,
        grp,
        hinge
      });
    const mod = c.build === 'modules',
      built = c.build === 'built';
    const outerD = G.slide ? G.Dc + G.rail : G.Dc;
    const lx = S_.ix0 - S_.b0,
      rx = S_.ix1 - S_.b0;
    // verticals
    if (mod || S_.first) {
      const atWall = built && S_.first && R.wa && !R.corner;
      add_(
        atWall ? 'Стойка у стены (крепление уголками)' : 'Боковина',
        G.zt - sideZ0,
        outerD,
        [0, 0, sideZ0, t, outerD, G.zt],
        'Д1 2 мм'
      );
    }
    if (mod || S_.last) {
      const atWall = built && S_.last && R.wb;
      add_(
        atWall ? 'Стойка у стены (крепление уголками)' : 'Боковина',
        G.zt - sideZ0,
        outerD,
        [w - t, 0, sideZ0, w, outerD, G.zt],
        'Д1 2 мм'
      );
    } else add_('Перегородка', G.zt - sideZ0, G.Dc, [w - t / 2, 0, sideZ0, w + t / 2, G.Dc, G.zt], 'Д1 2 мм');
    // horizontals between the verticals
    const hD = G.slide ? outerD : G.Dc;
    add_(built ? 'Крыша (под потолок)' : 'Крыша', rx - lx, hD, [lx, 0, G.zt - t, rx, hD, G.zt], 'Д1 2 мм');
    add_('Дно', rx - lx, hD, [lx, 0, G.zb, rx, hD, G.zb + t], 'Д1 2 мм');
    if (c.back !== 'none' && !built)
      add_('Задняя стенка ХДФ 3 мм', G.zt - G.zb - 4, w - 4, [2, -3, G.zb + 2, w - 2, 0, G.zt - 2], '', 'hdf');
    if (c.base === 'plinth' || c.base === 'legs') {
      const yp = G.Dc - (+c.plR || 0);
      add_(
        c.base === 'legs' ? 'Цоколь декоративный (на клипсах к опорам)' : 'Цоколь',
        rx - lx,
        G.zb,
        [lx, yp - t, 0, rx, yp, G.zb],
        'Д1 0,4 мм'
      );
      if (c.base === 'plinth') add_('Цоколь задний (царга)', rx - lx, G.zb, [lx, 40, 0, rx, 40 + t, G.zb], '');
    }
    const shD = G.Dc - (G.ft || G.slide ? 20 : 10);
    const fixedShelf = z => add_('Полка стационарная', rx - lx, G.Dc - 2, [lx, 0, z, rx, G.Dc - 2, z + t], 'Д1 2 мм');
    if (G.ant) fixedShelf(G.zA);
    if (S_.zDr != null) fixedShelf(S_.zDr);
    S_.zones.forEach((z, i) => {
      if (i > 0) fixedShelf(z.z0 - t);
    });
    // spacers beside inner drawers and pull-outs (hinge arms or sliding door joints)
    const sp = S_.sp || { L: 0, R: 0 };
    const zPull = S_.zones.filter(z => ['drawers', 'baskets', 'trousers'].includes(z.k));
    for (const z of zPull) {
      const nm =
        sp.why === 'coupe'
          ? 'Проставка под профиль двери-купе'
          : 'Проставка под петли (фальш-планка, внутренние ящики)';
      // behind a hinged door the strip ends at the fronts of the drawers (before the hinge and its plate), beside sliding doors it runs the whole depth
      const dp = sp.why === 'hinge' && S_.yf ? Math.min(S_.yf, G.Dc - 2) : G.Dc - 2;
      if (sp.L) add_(nm, z.h, dp, [lx, 0, z.z0, lx + sp.L, dp, z.z1], 'Д1 2 мм', 'ldsp', 1, 'Корпус', sp.L);
      if (sp.R) add_(nm, z.h, dp, [rx - sp.R, 0, z.z0, rx, dp, z.z1], 'Д1 2 мм', 'ldsp', 1, 'Корпус', sp.R);
    }
    for (const z of S_.zones) {
      const k = z.k;
      if (k === 'shelves' || k === 'shoes') {
        const n = z.n;
        for (let j = 1; j <= n; j++) {
          const zz = z.z0 + ((z.h + t) * j) / (n + 1) - t;
          if (k === 'shoes')
            add_(
              'Полка обувная наклонная (с бортиком)',
              rx - lx - 2,
              shD - 60,
              [lx + 1, 40, zz, rx - 1, shD - 20, zz + t],
              'Д1 2 мм'
            );
          else add_('Полка', rx - lx - 2, shD, [lx + 1, 0, zz, rx - 1, shD, zz + t], 'Д1 2 мм');
        }
      }
    }
    for (const it of G.items.filter(i => i.S_ === S_ && i.kind === 'idrawer')) {
      const LW = it.x1 - it.x0,
        x0 = it.x0 - S_.b0,
        x1 = it.x1 - S_.b0,
        NL = it.NL;
      add_(
        'Фронт внутреннего ящика ЛДСП 16',
        LW - 4,
        it.z1 - it.z0,
        [x0 + 2, it.yf - t, it.z0, x1 - 2, it.yf, it.z1],
        'по периметру 1 мм',
        'ldsp',
        1,
        'Ящики'
      );
      add_(
        'Дно ящика ЛДСП 16 (по формуле Blum, уточнить)',
        NL - 10,
        LW - (c.drawer === 'legrabox' ? 35 : c.drawer === 'tandembox' ? 75 : 42),
        [x0 + 18, it.yf - t - NL + 10, it.z0 + HW_BOX_UP, x1 - 18, it.yf - t, it.z0 + HW_BOX_UP + 16],
        '',
        'ldsp',
        1,
        'Ящики'
      );
      add_(
        'Задняя стенка ящика ЛДСП 16',
        LW - (c.drawer === 'legrabox' ? 38 : 87),
        it.bh - 30,
        [
          x0 + 22,
          it.yf - t - NL + 10,
          it.z0 + HW_BOX_UP + 16,
          x1 - 22,
          it.yf - t - NL + 26,
          it.z0 + HW_BOX_UP + it.bh - 14
        ],
        '',
        'ldsp',
        1,
        'Ящики'
      );
    }
    // external drawers: boxes behind their fronts
    for (const f of G.fronts.filter(f => f.sec === S_ && f.kind === 'drawer')) {
      const NL = BLUM_NL(G.Dc - 10);
      const LW = rx - lx;
      const bh = Math.min(186, Math.max(70, f.z1 - f.z0 - 60), f.z1 - f.z0 - 19);
      add_(
        'Дно ящика ЛДСП 16 (по формуле Blum, уточнить)',
        NL - 10,
        LW - (c.drawer === 'legrabox' ? 35 : c.drawer === 'tandembox' ? 75 : 42),
        [lx + 18, G.Dc - NL, f.z0 + HW_BOX_UP, rx - 18, G.Dc - 10, f.z0 + HW_BOX_UP + 16],
        '',
        'ldsp',
        1,
        'Ящики'
      );
      add_(
        'Задняя стенка ящика ЛДСП 16',
        LW - (c.drawer === 'legrabox' ? 38 : 87),
        bh - 30,
        [lx + 22, G.Dc - NL, f.z0 + HW_BOX_UP + 16, rx - 22, G.Dc - NL + 16, f.z0 + 16 + bh],
        '',
        'ldsp',
        1,
        'Ящики'
      );
    }
    // fronts of this section
    for (const f of G.fronts.filter(f => f.sec === S_)) {
      const FT = f.ft;
      // the flap of HF top is two fronts on the middle hinges (aventos.js avHalves): two panels of the cut list
      const hv = f.kind === 'flap' ? avHalves(c.lift, f.z0, f.z1, +c.fg) : [{ id: 'front', z0: f.z0, z1: f.z1 }];
      const nm0 =
        f.kind === 'drawer'
          ? 'Фасад ящика'
          : f.kind === 'fixed'
            ? 'Панель глухая (не открывается)'
            : f.kind === 'flap'
              ? 'Фасад антресоли подъёмный'
              : f.ant
                ? 'Фасад антресоли распашной'
                : 'Фасад распашной';
      const mat = FT.mat;
      for (const h of hv) {
        const nm = h.id === 'upper' ? nm0 + ' верхний (HF)' : h.id === 'lower' ? nm0 + ' нижний (HF)' : nm0;
        add_(
          `${nm} — ${FT.n}`,
          h.z1 - h.z0,
          f.x1 - f.x0,
          [f.x0 - S_.b0, G.Dc, h.z0, f.x1 - S_.b0, G.Dc + FT.t, h.z1],
          mat === 'ldsp' ? 'по периметру 2 мм' : mat === 'front' ? 'по периметру (покраска / шпон)' : '',
          mat,
          1,
          'Фасады',
          FT.t,
          f.hinge
        );
        parts[parts.length - 1].kgm2 = FT.kg;
      }
    }
    // a section taken apart: its own parts instead of the generated carcass (the fronts stay generated)
    if (Array.isArray(s.parts)) {
      const keep = parts.filter(p => p.grp === 'Фасады');
      parts.length = 0;
      parts.push(...keep, ...partsToCut(s.parts, 0, () => 'Свои детали', true));
    }
    units.push({
      name: `С${S_.gi} · секция ${Math.round(w)} мм${s.parts ? ' · свои детали' : ''}${s.zones && s.zones.length ? ' · ' + s.zones.map(z => (CW_ZK[z.k] || {}).n || z.k).join(' / ') : ''}`,
      c: { w: Math.round(w), h: Math.round(G.zt), d: Math.round(G.Dc + (G.ft || G.rail)) },
      parts,
      no: S_.gi,
      sec: s.id,
      S_,
      // boxes that are not parts but stand beside the plates of the hinges (the flanges of the rods), local to the section cell: drillUnit moves the hinges off them
      blocks: G.items
        .filter(i => i.kind === 'rod' && i.S_ === S_)
        .map(i => [i.x0 - S_.b0, G.Dc / 2 - 25.4, i.z - 25.4, i.x1 - S_.b0, G.Dc / 2 + 25.4, i.z + 25.4])
    });
  }
  // fillers, the top strip and the sliding doors — a unit per run
  for (const R of G.runs) {
    const parts = [];
    const FT = cwFT(c);
    const fMat = FT.mat === 'ldsp' || FT.mat === 'front' ? FT.mat : 'ldsp';
    const fT = FT.mat === 'front' ? FT.t : t;
    const zF0 = c.frontFloor ? +c.fgFloor : G.zb,
      zF1 = G.zt;
    const addF = (x0, w, nm) => {
      if (w < 5) return;
      parts.push({
        name: nm,
        L: cwRound(zF1 - zF0),
        W: cwRound(w),
        t: fT,
        mat: fMat,
        edge: 'Д1 2 мм',
        box: [x0 - R.xs0, G.Dc, zF0, x0 - R.xs0 + w, G.Dc + fT, zF1],
        qty: 1,
        grp: 'Доборы'
      });
      parts.push({
        name: 'Планка крепления добора ЛДСП 16',
        L: cwRound(zF1 - zF0),
        W: 60,
        t,
        mat: 'ldsp',
        edge: '',
        box: [x0 - R.xs0 + (w > 30 ? 4 : 0), G.Dc - 60, zF0, x0 - R.xs0 + (w > 30 ? 4 : 0) + t, G.Dc, zF1],
        qty: 1,
        grp: 'Доборы'
      });
    };
    addF(R.xs0, R.fillL, R.corner ? 'Добор угловой (между шкафами)' : 'Добор у стены (подгонка по месту)');
    addF(R.x1, R.fillR, 'Добор у стены (подгонка по месту)');
    const sH = G.ceil - G.zt;
    if (c.topFill !== 'none' && sH >= 8) {
      const Lr = R.xs1 - R.xs0;
      const n = Math.ceil(Lr / 2750);
      const yS = G.slide ? G.Dc + G.rail : G.Dc + G.ft;
      for (let i = 0; i < n; i++)
        parts.push({
          name: 'Фальшпланка до потолка (подгонка по месту)',
          L: cwRound(Lr / n),
          W: cwRound(sH),
          t: fT,
          mat: fMat,
          edge: 'Д1 2 мм',
          box: [(i * Lr) / n, yS - fT, G.zt, ((i + 1) * Lr) / n, yS, G.ceil],
          qty: 1,
          grp: 'Доборы'
        });
    }
    if (R.coupe)
      for (const f of R.doors) {
        const nm =
          f.fill === 'mirror'
            ? 'Дверь-купе: зеркало 4 мм в профиле'
            : f.fill === 'combo'
              ? `Дверь-купе: ${FT.n} + зеркальная вставка`
              : `Дверь-купе: ${FT.n} в профиле`;
        parts.push({
          name: nm,
          L: cwRound(f.z1 - f.z0),
          W: cwRound(f.x1 - f.x0),
          t: 10,
          mat: 'Система купе (заказ по размерам)',
          edge: '',
          box: [f.x0 - R.xs0, G.Dc + 15 + f.track * 40, f.z0, f.x1 - R.xs0, G.Dc + 35 + f.track * 40, f.z1],
          qty: 1,
          grp: 'Фасады'
        });
      }
    if (parts.length)
      units.push({
        name: `Доборы и двери, стена ${R.i + 1}`,
        c: { w: Math.round(R.xs1 - R.xs0), h: Math.round(G.ceil), d: Math.round(c.D) },
        parts,
        no: 'Д' + (R.i + 1),
        extra: true,
        R
      });
  }
  return units;
}
/* ---------- hardware, mass ---------- */
function cwHingeName(c, FT) {
  const a = +c.hingeAng || 110;
  const push = c.handle === 'push';
  if (FT.bare)
    return `Петля Blum CLIP top для стеклянных дверей (без сверления, с накладкой)${push ? ', без пружины' : ''}`;
  if (FT.alu) return `Петля Blum CLIP top для алюминиевых рамок 95°${push ? ', без пружины' : ''}`;
  return `${CW_HINGE[a] || CW_HINGE[110]} ${push ? 'без пружины (под TIP-ON)' : 'BLUMOTION'} + ответная планка`;
}
/** Overhang of a door edge at its hinge side over the inner face of the panel, mm (negative: the door stands inside the opening). */
function cwOverlay(f) {
  const S_ = f.sec;
  return f.hinge === 'L' ? S_.ix0 - f.x0 : f.x1 - S_.ix1;
}
/** Hinge and plate model of a hinged door (by the overlay), or null. */
function cwHingePick(f) {
  return f.hinge === 'L' || f.hinge === 'R' ? hwHingePick(cwOverlay(f)) : null;
}
/**
 * Heights beside the hinge plates of a door that are taken (hwHingeBlocks): the parts of the section behind the door (shelves, bottom, top, drawer boxes)
 * and its rods, in the frame of the run. `U` — the units of cwUnits. `side` — the panel to look at ('L' / 'R'), by default the hinge side
 * (the TIP-ON pusher sits on the opposite panel).
 */
function cwHingeBlocks(f, G, U, side) {
  const S_ = f.sec,
    u = (U || []).find(q => !q.extra && q.S_ === S_);
  if (!u) return [];
  const ox = S_.b0,
    oy = G.yB;
  const parts = u.parts.map(p => ({
    name: p.name,
    grp: p.grp,
    box: p.box && [ox + p.box[0], oy + p.box[1], p.box[2], ox + p.box[3], oy + p.box[4], p.box[5]]
  }));
  const yr = G.yB + G.Dc / 2;
  const rods = G.items
    .filter(i => i.kind === 'rod' && i.S_ === S_)
    .map(i => [i.x0, yr - 25.4, i.z - 25.4, i.x1, yr + 25.4, i.z + 25.4]);
  const sd = side || f.hinge;
  return hwHingeBlocks(parts, rods, sd, sd === 'L' ? S_.ix0 : S_.ix1, G.yF, f.z0);
}
/**
 * The TIP-ON pusher of a door (cfg.tip, handle «push»), or null: on the side panel or the partition opposite to the hinges (cfg.tipPos '' / 'side') at the
 * heights of the hinge rule, moved off the shelves and off the hinges of the next doors on the same partition (they stand on its other face, but at one
 * height the two units look as one clash: a rule of the owner, not a number of Blum), or under the top / on the bottom (cfg.tipPos 'top' / 'bottom') at the free
 * corner of the door, 70 / 100 mm from its edge (as the end hinges, hwHingePlace).
 * @returns {{ts:string,txi:number,px:number,spots:{z:number,hz:object|null}[]}|null} ts — the panel ('L' / 'R'), txi — its inner face, px — x of the pusher
 *   (the lever of the push is |px − hinge axis|), spots — places: z of the axis (side) or hz (horizontal: hwPutTipOn)
 */
function cwTipOn(c, f, G, U) {
  if (!(f.kind === 'door' && hwTipOnOn(c) && (f.hinge === 'L' || f.hinge === 'R'))) return null;
  const ts = f.hinge === 'L' ? 'R' : 'L',
    txi = ts === 'L' ? f.sec.ix0 : f.sec.ix1,
    H = f.z1 - f.z0,
    pos = hwTipPos(c);
  if (pos !== 'side') {
    // the faces of the section the unit stands on: the underside of the top, the top of the bottom (parts of the unit)
    const u = (U || []).find(q => !q.extra && q.S_ === f.sec),
      pn = u && u.parts.find(p => (pos === 'top' ? /^Крыша/ : /^Дно/).test(p.name || ''));
    if (pn && pn.box) {
      const e0 = f.x1 - f.x0 < 400 ? 70 : 100;
      return {
        ts,
        txi,
        px: f.hinge === 'L' ? f.x1 - e0 : f.x0 + e0,
        spots: [
          {
            z: 0,
            hz: {
              zi: pos === 'top' ? pn.box[2] : pn.box[5],
              dir: pos === 'top' ? -1 : 1,
              x: f.hinge === 'L' ? f.x1 - e0 : f.x0 + e0
            }
          }
        ]
      };
    }
  }
  const blocks = cwHingeBlocks(f, G, U, ts);
  for (const g of G.fronts) {
    if (
      g === f ||
      g.kind !== 'door' ||
      !g.sec ||
      !g.ft ||
      g.ft.bare ||
      g.ft.alu ||
      (g.hinge !== 'L' && g.hinge !== 'R')
    )
      continue;
    const gx = g.hinge === 'L' ? g.sec.ix0 : g.sec.ix1;
    if (Math.abs(gx - txi) > 40) continue;
    for (const zz of hwHingeZs(g.z1 - g.z0, cwHinges(g), cwHingeBlocks(g, G, U)))
      blocks.push(hwHingeStripAt(g.z0 + zz - f.z0));
  }
  return { ts, txi, px: txi, spots: hwHingeZs(H, H > 1800 ? 2 : 1, blocks).map(zz => ({ z: f.z0 + zz, hz: null })) };
}
/** Hinges per door: by height (Blum chart) and by mass (≈ 6 kg per hinge pair, then +1 per 4 kg). */
function cwHinges(f) {
  return hingesFor(f.z1 - f.z0, f.x1 - f.x0, f.ft ? f.ft.kg : 11.5);
}
function cwFrontKg(f) {
  return (((f.x1 - f.x0) * (f.z1 - f.z0)) / 1e6) * (f.ft ? f.ft.kg : 11.5);
}
/**
 * The drilling of a casework item: one carcass along each run (the sections of a run share partitions, so they are drilled together), the same for the drawings, the 3D and the bill.
 * The holes are written to the parts of `U` (`p.holes`); returns the summed counts of drillUnit and the drilled copies of the parts per run (their boxes shifted to the run).
 * @param {object} e casework element
 * @param {object[]} U units of cwUnits
 * @returns {{ N: object, join: string, groups: Array<{ R: object, W: object[] }> }} `W` — copies of the parts with `box`, `holes` and `_src` (the part of `U`)
 */
export function cwDrill(e, U) {
  const c = e.cfg,
    join = c.join === 'minifix' ? 'minifix' : 'conf';
  const byR = new Map();
  for (const u of U) {
    const R = u.extra ? u.R : u.S_.R,
      dx = u.extra ? R.xs0 : u.S_.b0;
    if (!byR.has(R)) byR.set(R, []);
    for (const p of u.parts) if (p.box) byR.get(R).push({ p, dx });
  }
  const N = {},
    groups = [];
  for (const [R, L] of byR) {
    const W = L.map(({ p, dx }) => ({
      ...p,
      box: [p.box[0] + dx, p.box[1], p.box[2], p.box[3] + dx, p.box[4], p.box[5]],
      _src: p
    }));
    const n = drillUnit({ parts: W }, { join, shelfFix: c.shelfFix, handle: c.handle, hSize: c.hSize });
    for (const [k, v] of Object.entries(n)) N[k] = (N[k] || 0) + v;
    for (const w of W) w._src.holes = w.holes || [];
    groups.push({ R, W });
  }
  return { N, join, groups };
}
/**
 * Motion of the flap front of a casework item by the kind of its lift (cfg.lift, aventos.js avMove; no lift — as HK): the function of the progress → the
 * point map in the frame of the section. The front goes out (y grows) and up, never into the cabinet.
 * @param {object} c config
 * @param {object} f front (kind 'flap')
 * @param {object} G geometry (cwGeom)
 * @param {number} y0 y of the inner face of the front
 * @param {string} [id] part of the front: 'upper' / 'lower' — the halves of HF (avHalves), any other kind has the one front
 */
function cwFlapLocal(c, f, G, y0, id = 'upper') {
  return avFrontLocal(c.lift, cwFlapDims(c, f, G), y0 + f.ft.t, f.z1, id);
}
/**
 * Sizes of the motion of the flap front of a casework item for the kinematics of the lift (aventos.js AvMoveDims): the height of the flap, the thickness of the front, the
 * gap of the halves of HF, the top of the cabinet and the underside of the top panel over the top edge of the front, the lever chosen.
 * @param {object} c config
 * @param {object} f front (kind 'flap')
 * @param {object} G geometry (cwGeom)
 */
function cwFlapDims(c, f, G) {
  const H = f.z1 - f.z0;
  return {
    H,
    T: f.ft.t || 19,
    g: +c.fg,
    zc: G.zt - f.z1,
    zu: G.zt - G.t - f.z1,
    KH: cwLiftDims(G, f).KH,
    arm: c.liftArm || ''
  };
}
/**
 * The levers of the lift of a flap on both side panels of its section for the progress u (aventos.js avArms → hw-models.js hwPutLiftArms; approximation, MISSING-av4).
 * @param {object} mb builder of the frame of the section
 * @param {object} c config
 * @param {object} f front (kind 'flap')
 * @param {object} G geometry
 * @param {number} y0 y of the inner face of the front
 * @param {number} u progress 0…1
 */
function cwLiftArms(mb, c, f, G, y0, u) {
  const arms = avArms(c.lift, u, cwFlapDims(c, f, G));
  if (!arms.length) return;
  // av6: the lever of HK top is the part of the model of the mechanism (rec), the rest — bars
  const rec = avRec(avMech(c));
  for (const sd of ['L', 'R'])
    hwPutLiftArms(mb, arms, sd, sd === 'L' ? f.sec.ix0 : f.sec.ix1, y0 + (f.ft.t || 19), f.z1, rec);
}
/** Bill of the hardware of a casework item: the fasteners and the supports are counted from the drilling (cwDrill), the rest from the geometry. */
export function cwHardware(e, G = cwGeom(e), U = cwUnits(e, G)) {
  const c = e.cfg;
  const D = cwDrill(e, U);
  const H = new Map();
  const add_ = (n, q, u = 'шт') => {
    if (!q) return;
    H.set(n, { n, q: Math.round(((H.has(n) ? H.get(n).q : 0) + q) * 100) / 100, u });
  };
  const doors = G.fronts.filter(f => f.kind === 'door');
  for (const f of doors) {
    add_(cwHingeName(c, f.ft), cwHinges(f));
    for (const [n, q] of hwDoorDamperRows(c, cwHinges(f))) add_(n, q);
    if (c.handle === 'push') {
      add_(
        f.z1 - f.z0 > 1500 ? 'Толкатель Blum TIP-ON для высоких дверей (длинный)' : 'Толкатель Blum TIP-ON',
        f.z1 - f.z0 > 1800 ? 2 : 1
      );
      if (hwTipOnOn(c)) add_(hwTipOnAdapterRow(f.z1 - f.z0 > 1500), f.z1 - f.z0 > 1800 ? 2 : 1);
    }
    if (f.z1 - f.z0 > 1900 && !f.ft.glass && !f.ft.mirror) add_('Выпрямитель фасада Häfele (дверь выше 1900 мм)', 1);
    if (f.ft.glass && !f.ft.bare)
      add_('Уплотнитель / штапик для стекла в рамке, м', Math.round((2 * (f.x1 - f.x0 + f.z1 - f.z0)) / 100) / 10, 'м');
  }
  for (const f of G.fronts.filter(f => f.kind === 'flap')) {
    if (avChosen(c)) for (const [n, q, u] of avBill(c, cwLiftDims(G, f)) || []) add_(n, q, u);
    else
      add_(f.z1 - f.z0 > 450 ? 'Blum AVENTOS HF (складной подъёмник)' : 'Blum AVENTOS HK top (подъёмник антресоли)', 1);
  }
  const dr = BLUM_DR[c.drawer] || BLUM_DR.legrabox;
  const drw = G.fronts.filter(f => f.kind === 'drawer');
  for (const f of drw) add_(`${dr}, NL ${f.NL || BLUM_NL(G.Dc - 10)} мм, ${hwDrawerLabel(c)} — комплект`, 1);
  for (const [n, q] of hwDrawerOpenRows(
    c,
    drw.map(f => ({ NL: f.NL || BLUM_NL(G.Dc - 10), sec: f.sec }))
  ))
    add_(n, q);
  for (const it of G.items) {
    if (it.kind === 'idrawer') add_(`${dr}, NL ${it.NL} мм, BLUMOTION — внутренний ящик, комплект`, 1);
    if (it.kind === 'rod') add_(`Штанга Häfele овальная 30×15, L=${Math.round(it.x1 - it.x0)} + 2 держателя`, 1);
    if (it.kind === 'rodx')
      add_('Штанга выдвижная торцевая Häfele (на глубину ' + (G.Dc >= 500 ? 450 : 350) + ' мм)', 1);
    if (it.kind === 'lift')
      add_(
        `Пантограф (лифт для одежды) Häfele, ширина ${Math.round(it.x1 - it.x0) > 830 ? '830–1150' : '600–830'} мм`,
        1
      );
    if (it.kind === 'trousers')
      add_(`Брючница выдвижная Häfele, ширина ${Math.round(it.x1 - it.x0)} мм, NL ${BLUM_NL(G.Dc - 10)}`, 1);
    if (it.kind === 'basket') add_(`Корзина сетчатая выдвижная ${Math.round(it.x1 - it.x0)} мм + направляющие`, 1);
  }
  // the supports under the loose shelves: the pin holes of the drilling (the shoe shelves have holders of their own: a pair per two holes)
  const pins = D.N.pin - D.N.pinShoe;
  if (sfFix(c) && sfRows(c.shelfFix, pins ? 1 : 0, pins).length)
    for (const [n, q] of sfRows(c.shelfFix, 1, pins)) add_(n, q);
  else add_('Полкодержатель Häfele Ø5', pins);
  add_('Полкодержатель наклонный для обувной полки (пара)', D.N.pinShoe / 2);
  // the connectors, the screws of the plates and the runners, the screws of the handles: the holes of the drilling
  for (const [n, q, u] of drRows([], D.N, D.join)) add_(n, q, u);
  if (c.build === 'modules') add_('Стяжка межсекционная', Math.max(0, G.secs.length - G.runs.length) * 4);
  if (c.back !== 'none' && c.build !== 'built')
    add_(
      'Гвозди / саморезы для ХДФ',
      G.secs.reduce((a, S_) => a + Math.ceil(((S_.w + G.zt) * 2) / 150), 0)
    );
  if (c.base === 'legs')
    add_(
      'Опора регулируемая Häfele 100–150 мм + клипса цоколя',
      G.secs.reduce((a, S_) => a + (S_.w > 900 ? 6 : 4), 0)
    );
  if (c.base === 'plinth') add_('Регулятор (подпятник) для цоколя', G.secs.length * 4);
  if (c.base === 'hang' && c.product === 'shelf')
    add_('Крепёж полки скрытый (стержни Ø12 / кронштейн-невидимка), пара', G.secs.length);
  else if (c.base === 'hang') add_('Навес для шкафа Häfele + монтажная шина (пара)', G.secs.length);
  add_('Крепление корпуса к стене (уголок / анкер)', G.secs.length * 2);
  add_(
    'Уголок крепления добора / фальшпланки',
    U.filter(u => u.extra).reduce(
      (a, u) => a + u.parts.filter(p => p.grp === 'Доборы' && !/Планка/.test(p.name)).length * 3,
      0
    )
  );
  const fixedN = G.fronts.filter(f => f.kind === 'fixed').length;
  if (fixedN) {
    add_('Крепление глухой панели к корпусу: уголок мебельный 20×20 с саморезами', fixedN * 4);
  }
  if (c.base === 'hang' && c.product !== 'shelf')
    add_('Навес мебельный регулируемый (пара) с монтажной шиной', Math.max(1, G.secs.length));
  if (c.back === 'none' && c.base !== 'hang')
    add_('Крепление к стене от опрокидывания (уголок + дюбель)', Math.max(2, Math.ceil(G.secs.length / 2) * 2));
  const nh = doors.length + G.fronts.filter(f => f.kind === 'drawer' || f.kind === 'flap').length;
  const HD = CW_HD[c.handle] || CW_HD.bar;
  const hc = (CW_HCOL[c.hCol] || CW_HCOL.black)[0];
  if (c.handle === 'bar' || c.handle === 'long') add_(`${HD.n} ${c.hSize} мм (м/о), ${hc}`, nh);
  if (c.handle === 'knob' || c.handle === 'leather') add_(`${HD.n}, ${hc}`, nh);
  if (c.handle === 'edge')
    add_(
      `${HD.n}, ${hc}, м`,
      Math.round(
        G.fronts
          .filter(f => f.kind !== 'coupe')
          .reduce((a, f) => a + (f.kind === 'door' ? f.z1 - f.z0 : f.x1 - f.x0), 0) / 100
      ) / 10,
      'м'
    );
  if (c.handle === 'gola')
    add_(
      'Профиль Gola вертикальный (C-образный), м',
      Math.round(G.secs.reduce((a, S_) => a + (G.zt - G.zb) * (cwLeaves(S_) === 2 ? 1 : 1), 0) / 100) / 10,
      'м'
    );
  for (const R of G.runs)
    if (R.coupe) {
      const K = R.coupe,
        sl = c.sl || {};
      add_(
        `Направляющая верхняя ${CW_SL[sl.sys] ? (sl.sys === 'top' ? '(несущая)' : '') : ''} системы купе, м`,
        Math.round(K.W / 100) / 10,
        'м'
      );
      add_('Направляющая нижняя системы купе, м', Math.round(K.W / 100) / 10, 'м');
      add_(
        sl.sys === 'top'
          ? 'Комплект роликов подвесной системы (на дверь)'
          : 'Комплект роликов опорной системы: нижние + верхние направляющие ролики (на дверь)',
        K.n
      );
      add_('Профиль-ручка вертикальный купе, м', Math.round((K.n * 2 * K.H) / 100) / 10, 'м');
      add_('Профиль горизонтальный купе (верх + низ), м', Math.round((K.n * 2 * K.dw) / 100) / 10, 'м');
      if (sl.split)
        add_('Профиль-разделитель (перемычка) купе, м', Math.round((K.n * sl.split * K.dw) / 100) / 10, 'м');
      add_('Стопор двери купе', K.n);
      add_('Щёточный уплотнитель (шлегель), м', Math.round((K.n * 2 * K.H) / 100) / 10, 'м');
      add_(
        'Плёнка безопасности для зеркала / стекла, м²',
        Math.round(
          R.doors
            .filter(f => f.fill !== 'ft')
            .reduce((a, f) => a + ((f.x1 - f.x0) * (f.z1 - f.z0) * (f.fill === 'combo' ? 0.5 : 1)) / 1e6, 0) * 100
        ) / 100,
        'м²'
      );
    }
  return [...H.values()];
}
/** Mass of the product, kg (carcass, fronts, doors), from areas × kg/m². */
export function cwMass(e, U = cwUnits(e)) {
  let m = 0;
  for (const u of U)
    for (const p of u.parts) {
      const A = (p.L * p.W * p.qty) / 1e6;
      const ft = Object.values(CW_FT).find(f => f.mat === p.mat && f.t === p.t);
      m +=
        A *
        (p.mat === 'hdf'
          ? CW_KG.hdf
          : p.mat === 'ldsp'
            ? (p.t / 16) * CW_KG.ldsp
            : ft
              ? ft.kg
              : /зеркало/i.test(p.mat + p.name)
                ? 12
                : 13);
    }
  return Math.round(m);
}

/* ---------- checks: gaps, opening, ergonomics, mounting ---------- */
/**
 * Sizes of a flap for the choice of the AVENTOS lift (aventos.js): the height of the cabinet of the flap KH (the antresol box: from the underside of its bottom shelf to the top),
 * the width of the front, the inner width LW of the section, the weight of the front (kg, program data), the weight of one handle (cfg.liftHg, kg) and TIP-ON (no handle).
 * @returns {{KH:number,KB:number,LW:number,FG:number|null,HG:number,push:boolean}}
 */
export function cwLiftDims(G, f) {
  const KH = f.ant ? G.zt - G.zA + G.t / 2 : f.z1 - f.z0 + (+G.c.fg || 0);
  return {
    KH,
    KB: f.x1 - f.x0,
    LW: f.sec ? f.sec.ix1 - f.sec.ix0 : f.x1 - f.x0,
    FG: avFrontKg(f),
    HG: +G.c.liftHg || 0,
    push: G.c.handle === 'push'
  };
}
export function cwChecks(e, G = cwGeom(e)) {
  const c = e.cfg,
    out = [];
  let U_ = null;
  const units = () => U_ || (U_ = cwUnits(e, G));
  const W = (l, m) => out.push([l, m]);
  for (const o of G.over)
    W('bad', `Стена ${o.r.i + 1}: секции не помещаются на ${Math.round(o.d)} мм — уменьшите ширины или число секций.`);
  for (const R of G.runs) {
    const gap = R.x1 - R.used;
    if (gap > 5 && !G.over.some(o => o.r === R))
      W(
        'warn',
        `Стена ${R.i + 1}: остаётся ${Math.round(gap)} мм без секций — сделайте одну секцию «авто» или добавьте добор.`
      );
    if (R.wa && +c.gL < 3)
      W(
        'warn',
        `Стена ${R.i + 1}: монтажный зазор слева ${c.gL} мм — стены и углы не идеальны, нужно ≥ 3–5 мм и добор.`
      );
    if (R.wb && +c.gR < 3) W('warn', `Стена ${R.i + 1}: монтажный зазор справа ${c.gR} мм — нужно ≥ 3–5 мм и добор.`);
  }
  for (const S_ of G.secs) {
    const s = S_.sec,
      iw = S_.ix1 - S_.ix0;
    if (S_.w < 250) W('bad', `С${S_.gi}: ширина ${Math.round(S_.w)} мм — слишком узко.`);
    if (S_.zOver && S_.zOver !== 0)
      W('bad', `С${S_.gi}: зоны наполнения не помещаются по высоте — уменьшите высоты зон.`);
    if (iw > (c.t >= 18 ? 900 : 800) && S_.zones.some(z => z.k === 'shelves' || z.k === 'shoes'))
      W(
        'warn',
        `С${S_.gi}: полка ЛДСП ${c.t} мм пролётом ${Math.round(iw)} мм будет прогибаться — до ${c.t >= 18 ? 900 : 800} мм, иначе перегородка или ЛДСП 25.`
      );
    for (const z of S_.zones) {
      const K = CW_ZK[z.k] || {};
      if (K.min && z.h < K.min)
        W('warn', `С${S_.gi}: «${K.n}» в зоне высотой ${Math.round(z.h)} мм — нужно не меньше ${K.min} мм.`);
      if (z.k === 'rod' && G.Dc < 530)
        W(
          'warn',
          `С${S_.gi}: штанга вдоль при глубине корпуса ${Math.round(G.Dc)} мм — плечики не помещаются (нужно ≥ 530), поставьте выдвижную торцевую штангу.`
        );
      if (z.k === 'rod' && z.z1 > 2000)
        W(
          'info',
          `С${S_.gi}: штанга на высоте ${Math.round(z.z1 - 60)} мм — без пантографа не достать (удобно ≤ 1900).`
        );
      if (z.k === 'lift' && z.z1 < 1700)
        W('warn', `С${S_.gi}: пантограф ставят в верхнюю зону (верх зоны выше 1700 мм).`);
      if (z.k === 'lift' && (iw < 600 || iw > 1150))
        W('bad', `С${S_.gi}: пантограф выпускается на ширину 600–1150 мм, у секции ${Math.round(iw)}.`);
      if (z.k === 'drawers' && z.z1 > 1300) W('warn', `С${S_.gi}: ящики выше 1300 мм неудобны — опустите зону.`);
      if (z.k === 'drawers' && z.n) {
        const tb = hwBoxFrontNote(c.drawer, z.h / z.n);
        if (tb) W('warn', `С${S_.gi}: ${tb}.`);
        else if (c.drawer !== 'tandembox' && z.h / z.n < 120)
          W('warn', `С${S_.gi}: ящик высотой ${Math.round(z.h / z.n)} мм — минимум 120.`);
      }
    }
    if (S_.sp && (S_.sp.L || S_.sp.R) && Math.max(S_.sp.L, S_.sp.R) <= 3 * c.t) {
      const reach = Math.max(S_.sp.reachL || 0, S_.sp.reachR || 0);
      W(
        'info',
        `С${S_.gi}: выдвижные элементы ${S_.sp.why === 'coupe' ? 'за стыком дверей-купе' : 'за распашной дверью'} — добавлены ${S_.sp.why === 'hinge' ? 'фальш-планки' : 'проставки'} ${[S_.sp.L, S_.sp.R].filter(Boolean).join(' / ')} мм${S_.sp.why === 'hinge' ? (reach ? ` (вылет петли с планкой ${String(reach).replace('.', ',')} мм + ${HW_SPACER_ADD} мм), фасады ящиков отодвинуты на ${HW_FRONT_GAP} мм от петель: ${Math.round(G.Dc - S_.yf)} мм вглубь от кромки корпуса` : ' под петли') : ''}${S_.sp.why === 'hinge' ? '; петли 155° с нулевым выступом — без фальш-планок' : ''}.`
      );
    }
    if (S_.sp && Math.max(S_.sp.L, S_.sp.R) > 3 * c.t)
      W(
        'bad',
        `С${S_.gi}: стык дверей-купе приходится на середину секции с ящиками — проставка ${Math.max(S_.sp.L, S_.sp.R)} мм; сдвиньте перегородки под стыки дверей.`
      );
  }
  for (const f of G.fronts) {
    const w = f.x1 - f.x0,
      h = f.z1 - f.z0;
    if (f.kind === 'door') {
      const S_ = f.sec;
      if (w > 600)
        W('warn', `С${S_.gi}: створка ${Math.round(w)} мм шире 600 — петли перегружены, разделите на 2 створки.`);
      if (w < 250) W('warn', `С${S_.gi}: створка ${Math.round(w)} мм — слишком узкая.`);
      if (h > 2400 && !f.ft.glass)
        W(
          'warn',
          `С${S_.gi}: дверь ${Math.round(h)} мм — высокие фасады ведёт, нужен выпрямитель или деление по высоте.`
        );
      if (f.ft.bare && h > 1800)
        W(
          'warn',
          `С${S_.gi}: стекло без рамы высотой ${Math.round(h)} мм — 3+ петли и стекло 8 мм, лучше алюминиевая рамка.`
        );
      if (f.kind === 'door' && !f.ft.bare && !f.ft.alu && (f.hinge === 'L' || f.hinge === 'R')) {
        // a hinge plate that has no free place beside the shelves: the hinge stays on the usual place (the shelves of the user are not moved)
        const pl = hwHingePlace(h, cwHinges(f), cwHingeBlocks(f, G, units()));
        for (const q of pl.clash)
          W(
            'warn',
            `С${S_.gi}: Петля попадает на полку «${q.block.name}» (высота ${Math.round(f.z0 + q.z)} мм от пола) — рядом нет свободного места для планки, сдвиньте полку или разделите дверь.`
          );
      }
      const kg = cwFrontKg(f);
      if (kg > 22)
        W(
          'warn',
          `С${S_.gi}: фасад ${fmtNum(kg, 1)} кг — проверьте нагрузку на петли по таблице Blum (${cwHinges(f)} шт).`
        );
      // opening next to a wall: the hinge side needs room for the door thickness (and for inner drawers > 90°)
      const R = f.R;
      const atL = S_.first && f.hinge === 'L' && f.x0 - R.start < 200,
        atR = S_.last && f.hinge === 'R' && R.L - f.x1 < 200;
      if (atL || atR) {
        const wall = atL ? R.wa || R.corner : R.wb;
        if (wall) {
          const room = atL ? R.fillL + (R.corner ? 0 : +c.gL) : R.fillR + +c.gR;
          const need =
            f.ft.t +
            5 +
            (S_.zones.some(z => z.k === 'drawers' || z.k === 'baskets' || z.k === 'trousers') ? 30 : 0) +
            (R.corner && atL ? (CW_HD[c.handle] || {}).pr || 0 : 0);
          if (room < need)
            W(
              'bad',
              `С${S_.gi}: дверь на петлях у ${R.corner && atL ? 'соседнего шкафа' : 'стены'} — между петлёй и стеной ${Math.round(room)} мм, нужно ≥ ${need} (добор), иначе дверь не откроется${need > f.ft.t + 5 ? ' настолько, чтобы выдвинуть ящики' : ' на 90°'}.`
            );
        }
      }
    }
    if (f.kind === 'drawer') {
      const tb = hwBoxFrontNote(c.drawer, h, f.NL || 450);
      if (tb) W('warn', `С${f.sec.gi}: ${tb}.`);
      else if (c.drawer !== 'tandembox' && h < 120)
        W('warn', `С${f.sec.gi}: фасад ящика ${Math.round(h)} мм — минимум 120.`);
    }
    if (f.kind === 'coupe') {
      if (w > 1200)
        W('warn', `Стена ${f.R.i + 1}: дверь-купе ${Math.round(w)} мм — шире 1200 тяжело катится, добавьте дверь.`);
      if (w < 500) W('warn', `Стена ${f.R.i + 1}: дверь-купе ${Math.round(w)} мм — уже 500 профиль неустойчив.`);
      if (h > 2750) W('bad', `Стена ${f.R.i + 1}: дверь-купе ${Math.round(h)} мм — выше 2750 профиль не выпускается.`);
    }
  }
  if (G.slide && c.D < 550)
    W('warn', `Глубина ${c.D} мм у шкафа-купе — корпус остаётся ${Math.round(G.Dc)} мм, штанга не встанет вдоль.`);
  if (c.frontFloor && +c.fgFloor < 8)
    W('warn', `Зазор фасадов до пола ${c.fgFloor} мм — пол неровный и регулировка опор, нужно ≥ 8–10 мм.`);
  if (+c.fg < 2) W('warn', `Зазор между фасадами ${c.fg} мм — меньше 2 мм фасады трутся.`);
  if (G.zt > G.ceil) W('bad', 'Высота шкафа больше высоты потолка.');
  const diag = Math.hypot(G.zt - (c.base === 'plinth' ? 0 : G.zb), G.Dc + (G.slide ? G.rail : 0));
  if (c.build !== 'built' && diag > G.ceil - 10)
    W(
      'bad',
      `Корпус не поднять после сборки лёжа: диагональ боковины ${Math.round(diag)} мм ≥ высоты помещения ${G.ceil} мм — увеличьте зазор до потолка до ${cwLiftGap(c)} мм (закроет фальшпланка), сделайте антресоль отдельным модулем или собирайте стоя.`
    );
  if (c.handle === 'milled' && !cwFT(c).mdf) W('warn', 'Фрезерованная ручка делается только в фасадах МДФ.');
  const long = cwUnits(e, G)
    .flatMap(u => u.parts)
    .find(p => (p.mat === 'ldsp' || p.mat === 'front' || p.mat === 'hdf') && Math.max(p.L, p.W) > 2750);
  if (long) W('bad', `Деталь «${long.name}» ${Math.max(long.L, long.W)} мм длиннее листа (2750 мм) — разделите.`);
  // the plinth on adjustable legs: the height is inside the travel of the leg of the library (the low leg is to come)
  if (c.base === 'legs' && G.zb > 3) {
    const nt = hwLegNote(G.zb);
    if (nt) W('info', nt);
  }
  // eccentric shelf supports: the thickness of the shelf is one the support is made for
  if (sfFix(c)) {
    const nt = sfThickNote(c.shelfFix, G.t);
    if (nt && units().some(u => u.parts.some(p => p.name === 'Полка'))) W('warn', nt);
  }
  // door swings into a wall of the room (narrow corridors)
  for (const f of G.fronts.filter(f => f.kind === 'door')) {
    const R = f.R,
      w = f.x1 - f.x0;
    const xh = f.hinge === 'L' ? f.x0 : f.x1;
    const tip = cwXF(R)(xh, G.yF + f.ft.t + w * 0.98, 900);
    if (queryAny('wall', o => inPoly(P(tip[0], tip[1]), wallInfo(o).poly))) {
      W(
        'bad',
        `С${f.sec.gi}: распашная дверь ${Math.round(w)} мм упирается в стену напротив — проход узкий, нужны купе или узкие створки.`
      );
      break;
    }
  }
  // the AVENTOS chosen by hand against the catalogue (a mismatch is a warning, not a ban)
  if (avChosen(c))
    for (const f of G.fronts.filter(f => f.kind === 'flap'))
      for (const q of avChecks(c, { ...cwLiftDims(G, f), where: `С${f.sec.gi}` })) W(q.lvl, q.text);
  // the same message for both leaves of a section once
  const seen = new Set();
  return out.filter(([l, m]) => !seen.has(m) && seen.add(m));
}

/* ---------- templates ---------- */
/**
 * Ceiling gap that lets a carcass assembled lying on the floor be raised: the side diagonal must pass under
 * the ceiling (+10 mm). Built-in products are assembled in place, a small mounting gap is enough.
 */
function cwLiftGap(c) {
  const ceil = S.ceil || 2700;
  if (c.build === 'built') return 20;
  const D = c.open === 'slide' ? c.D : c.D - ((CW_FT[c.ft] || CW_FT.ldsp).t || 0);
  const h = Math.sqrt(Math.max(0, (ceil - 10) ** 2 - D * D));
  return Math.max(40, Math.ceil((ceil - h) / 10) * 10);
}
/** Applies a product template: settings and sections with interiors for every run. */
export function cwApply(e, product) {
  const c = e.cfg;
  c.product = product;
  const T = {
    wardrobe: {
      open: 'hinge',
      build: 'single',
      D: 600,
      ft: 'mill',
      handle: 'long',
      hSize: 640,
      base: 'legs'
    },
    coupe: { open: 'slide', build: 'single', D: 640, ft: 'ldsp', base: 'legs' },
    niche: { open: 'slide', build: 'built', D: 620, ft: 'ldsp', base: 'legs', gL: 3, gR: 3 },
    hall: { open: 'hinge', build: 'modules', D: 450, ft: 'shaker', handle: 'knob', base: 'legs' },
    walkin: { open: 'none', build: 'modules', D: 560, base: 'legs' },
    library: { open: 'none', build: 'modules', D: 360, base: 'legs' },
    rack: { open: 'none', build: 'single', D: 350, base: 'legs', plH: 60, back: 'none', H: 2000 },
    tumba: { open: 'hinge', build: 'single', D: 500, base: 'legs', plH: 100, H: 800, ft: 'mdf', handle: 'push' },
    wallcab: { open: 'hinge', build: 'single', D: 320, base: 'hang', hangZ: 1450, H: 2170, ft: 'mdf', handle: 'push' },
    box: { open: 'fixed', build: 'built', D: 250, base: 'floor', ft: 'mdf', H: 0, gL: 3, gR: 3 },
    shelf: { open: 'none', build: 'single', D: 250, base: 'hang', hangZ: 1300, H: 1600, back: 'none', ft: 'ldsp' },
    nichecab: {
      open: 'hinge',
      build: 'built',
      D: 250,
      base: 'hang',
      hangZ: 1150,
      H: 0,
      ft: 'mdf',
      handle: 'push',
      gL: 3,
      gR: 3
    }
  }[product];
  Object.assign(c, { topFill: 'none' }, T || {}); // a template adds nothing over the product
  c.gTop = cwLiftGap(c);
  const pat = {
    wardrobe: ['long', 'drawers', 'short2', 'shelves', 'lift'],
    coupe: ['long', 'drawers', 'short2', 'shelves'],
    niche: ['long', 'drawers', 'short2'],
    hall: ['shoes', 'long', 'shelves'],
    walkin: ['long', 'shelves', 'short2', 'drawers', 'shoes'],
    library: ['shelves'],
    rack: ['shelves'],
    tumba: ['chest'],
    wallcab: ['shelves'],
    box: ['open'],
    shelf: ['shelves'],
    nichecab: ['shelves']
  }[product] || ['shelves'];
  e.secs = [];
  let id = 1,
    pi = 0;
  const G0 = cwGeom({ ...e, secs: e.runs.map((r, i) => ({ run: i, w: 0 })) });
  for (const R of G0.runs) {
    const W = R.x1 - R.x0;
    let n;
    // section widths keep LDSP shelves within ~800 mm span and leaves within 400–600 mm
    if (c.open === 'slide') n = Math.max(2, Math.ceil((R.xs1 - R.xs0) / 900));
    else n = Math.max(1, Math.ceil((W - 2 * c.t) / 800));
    for (let k = 0; k < n; k++) {
      const p = CW_SP[pat[pi++ % pat.length]];
      const sec = { id: id++, run: R.i, w: 0, zones: p.z.map(z => ({ ...z })) };
      if (product === 'hall' && p === CW_SP.shoes) sec.leaves = 1;
      if (p === CW_SP.chest) Object.assign(sec, { xdrAll: true, xdr: 3 });
      if (product === 'wallcab' || product === 'nichecab') sec.zones = [{ k: 'shelves', n: 1, h: 0 }];
      // a hanging shelf: an open box, one board inside only when it is tall
      if (product === 'shelf') sec.zones = [{ k: 'shelves', n: 0, h: 0 }];
      e.secs.push(sec);
    }
  }
  if (c.open === 'slide') {
    // partitions under the door joints: the doors then open whole sections
    for (const R of cwGeom(e).runs) {
      const secs = e.secs.filter(s => s.run === R.i);
      if (secs.length !== R.doors.length) continue;
      let b = R.x0;
      secs.forEach((s, k) => {
        if (k === secs.length - 1) return;
        const j = (R.doors[k + 1].x0 + R.doors[k].x1) / 2;
        s.w = Math.round(j - b);
        b += s.w;
      });
    }
  }
}

/* ---------- 3D ---------- */
function cwShade(hex, k) {
  const v = parseInt(String(hex || '#cccccc').slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * k)));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
/** A front panel at y0 (outer face at y0 + th) with the style of its type. Local frame of the front: (x, z). */
function cwFrontMesh(mb, c, FT, x0, x1, z0, z1, y0, opts = {}) {
  const th = FT.t || 16;
  const col = opts.col || c.fcol;
  const dark = cwShade(col, 0.82);
  const G_ = CW_GLASS[c.glass] || CW_GLASS.satin;
  const gcol = G_.c || col,
    gop = G_.op;
  const w = x1 - x0,
    h = z1 - z0;
  const B = (a, b, cc, d, y1, y2, cl, op) => mb.box(a, y1, cc, b, y2, d, cl, op);
  // rounded edges on the visible panels (glass and mirrors stay sharp)
  const R = (a, b, cc, d, y1, y2, cl, r = 1.5) => {
    if (b - a < 4 || d - cc < 4) return B(a, b, cc, d, y1, y2, cl);
    mb.rbox(
      Math.min(a, b),
      Math.min(y1, y2),
      Math.min(cc, d),
      Math.max(a, b),
      Math.max(y1, y2),
      Math.max(cc, d),
      r,
      cl,
      2
    );
  };
  if (FT.mirror) {
    mb.tag('Фасады: зеркало');
    B(x0, x1, z0, z1, y0, y0 + th - 4, '#d9d4cb');
    B(x0 + 2, x1 - 2, z0 + 2, z1 - 2, y0 + th - 4, y0 + th, '#cdd7dd');
    return;
  }
  if (FT.bare) {
    mb.tag('Фасады: стекло');
    B(x0, x1, z0, z1, y0, y0 + th, gcol, gop);
    return;
  }
  if (FT.alu) {
    const a = FT.alu;
    mb.tag('Фасады: алюминиевая рамка');
    const al = c.sl && c.sl.pcol ? c.sl.pcol : '#c9cdd1';
    B(x0, x0 + a, z0, z1, y0, y0 + th, al);
    B(x1 - a, x1, z0, z1, y0, y0 + th, al);
    B(x0 + a, x1 - a, z0, z0 + a, y0, y0 + th, al);
    B(x0 + a, x1 - a, z1 - a, z1, y0, y0 + th, al);
    mb.tag('Фасады: стекло');
    B(x0 + a, x1 - a, z0 + a, z1 - a, y0 + th / 2 - 2, y0 + th / 2 + 2, gcol, gop);
    return;
  }
  mb.tag('Фасады: ' + FT.n);
  if (FT.frame) {
    const a = Math.min(FT.frame, w / 4, h / 4);
    R(x0, x0 + a, z0, z1, y0, y0 + th, col);
    R(x1 - a, x1, z0, z1, y0, y0 + th, col);
    R(x0 + a - 1, x1 - a + 1, z0, z0 + a, y0, y0 + th, col);
    R(x0 + a - 1, x1 - a + 1, z1 - a, z1, y0, y0 + th, col);
    if (FT.glass) {
      mb.tag('Фасады: стекло');
      B(x0 + a, x1 - a, z0 + a, z1 - a, y0 + th / 2 - 2, y0 + th / 2 + 2, gcol, gop);
      return;
    }
    B(x0 + a, x1 - a, z0 + a, z1 - a, y0, y0 + th - 8, dark);
    if (FT.raised) {
      const b = 22;
      R(x0 + a + b, x1 - a - b, z0 + a + b, z1 - a - b, y0, y0 + th - 3, col, 4);
      mb.lod('n');
      // the raised field rises from the recess with a sloped band
      R(x0 + a + 8, x1 - a - 8, z0 + a + 8, z1 - a - 8, y0, y0 + th - 6, cwShade(col, 0.92), 3);
      mb.lod('');
    }
    return;
  }
  if (FT.mill) {
    const g = 6,
      dp = 4;
    const m = c.mill;
    B(x0, x1, z0, z1, y0, y0 + th - dp, dark);
    const top = (a, b, cc, d) => R(a, b, cc, d, y0 + th - dp - 0.5, y0 + th, col, 1.2);
    if (m === 'frame' || m === 'frame2') {
      const a = Math.min(70, w / 5, h / 5);
      const ring = (k, n) => {
        top(x0 + k, x0 + k + n, z0 + k, z1 - k);
        top(x1 - k - n, x1 - k, z0 + k, z1 - k);
        top(x0 + k + n, x1 - k - n, z0 + k, z0 + k + n);
        top(x0 + k + n, x1 - k - n, z1 - k - n, z1 - k);
      };
      ring(0, a);
      if (m === 'frame2') {
        ring(a + g, 24);
        top(x0 + a + g + 24 + g, x1 - a - g - 24 - g, z0 + a + g + 24 + g, z1 - a - g - 24 - g);
      } else top(x0 + a + g, x1 - a - g, z0 + a + g, z1 - a - g);
      return;
    }
    if (m === 'h' || m === 'grid') {
      const step = 140;
      const n = Math.max(1, Math.round(h / step));
      const zs = [...Array(n + 1)].map((_, i) => z0 + (i * h) / n);
      if (m === 'grid') {
        const nx = Math.max(1, Math.round(w / step));
        for (let i = 0; i < n; i++)
          for (let j = 0; j < nx; j++)
            top(
              x0 + (j * w) / nx + (j ? g / 2 : 0),
              x0 + ((j + 1) * w) / nx - (j < nx - 1 ? g / 2 : 0),
              zs[i] + (i ? g / 2 : 0),
              zs[i + 1] - (i < n - 1 ? g / 2 : 0)
            );
      } else for (let i = 0; i < n; i++) top(x0, x1, zs[i] + (i ? g / 2 : 0), zs[i + 1] - (i < n - 1 ? g / 2 : 0));
      return;
    }
    const step = m === 'fluted' ? 32 : 120,
      gg = m === 'fluted' ? 5 : g;
    const n = Math.max(1, Math.round(w / step));
    for (let i = 0; i < n; i++)
      top(x0 + (i * w) / n + (i ? gg / 2 : 0), x0 + ((i + 1) * w) / n - (i < n - 1 ? gg / 2 : 0), z0, z1);
    return;
  }
  R(x0, x1, z0, z1, y0, y0 + th, FT.mat === 'ldsp' ? c.fcol : col, FT.mat === 'ldsp' ? 1 : 1.8);
}
/**
 * The handle of a front. `spots` — the centres [x, z] of the handle holes of the drilling (dr3HandleSpots): a bar stands on two of them, a knob or a strap on the axes, as the holes are bored;
 * without them in the places of the old default.
 */
function cwHandleMesh(mb, c, f, y0, kind, spots = []) {
  const HD = c.handle;
  // a lift flap: the handle at its lower edge (Blum AVENTOS, av4), a drawer — at the top
  const lo = kind === 'flap';
  const hc = (CW_HCOL[c.hCol] || CW_HCOL.black)[1];
  const th = f.ft.t || 16;
  const yf = y0 + th;
  const door = kind === 'door';
  const xEdge = door ? (f.hinge === 'L' ? f.x1 - 45 : f.x0 + 45) : (f.x0 + f.x1) / 2;
  mb.tag('Ручки');
  if (HD === 'push') return;
  if (HD === 'gola') {
    if (door) {
      const xa = f.hinge === 'L' ? f.x1 - 2 : f.x0 - 18;
      mb.box(xa, y0 - 26, f.z0, xa + 20, y0 - 1, f.z1, '#2f3338');
    }
    return;
  }
  if (HD === 'milled') {
    if (door) {
      const xa = f.hinge === 'L' ? f.x1 - 26 : f.x0 + 4;
      mb.box(xa, yf - 9, f.z0 + 4, xa + 22, yf + 0.5, f.z1 - 4, cwShade(c.fcol, 0.62));
    } else if (lo) mb.box(f.x0 + 40, yf - 9, f.z0 + 4, f.x1 - 40, yf + 0.5, f.z0 + 26, cwShade(c.fcol, 0.62));
    else mb.box(f.x0 + 40, yf - 9, f.z1 - 26, f.x1 - 40, yf + 0.5, f.z1 - 4, cwShade(c.fcol, 0.62));
    return;
  }
  if (HD === 'edge') {
    // aluminium pull profile on the edge with a dark grip slot
    if (door) {
      const xa = f.hinge === 'L' ? f.x1 - 3 : f.x0 - 11,
        za = f.z0 + (f.z1 - f.z0) * 0.3,
        zb = f.z0 + (f.z1 - f.z0) * 0.7;
      mb.rbox(xa, y0, za, xa + 14, yf + 12, zb, 2, hc, 2);
      mb.lod('n');
      mb.box(
        f.hinge === 'L' ? xa + 2 : xa + 2,
        yf + 2,
        za + 3,
        f.hinge === 'L' ? xa + 12 : xa + 12,
        yf + 11.5,
        zb - 3,
        '#1c1d1f'
      );
      mb.lod('');
    } else {
      const xa = f.x0 + (f.x1 - f.x0) * 0.25,
        xb = f.x1 - (f.x1 - f.x0) * 0.25;
      const ze = lo ? f.z0 - 8 : f.z1;
      mb.rbox(xa, y0, ze - 3, xb, yf + 12, ze + 11, 2, hc, 2);
      mb.lod('n');
      mb.box(xa + 3, yf + 2, ze + 1, xb - 3, yf + 11.5, ze + 9, '#1c1d1f');
      mb.lod('');
    }
    return;
  }
  mb.smooth(true);
  const rosette = (x, z) => {
    mb.lod('n');
    mb.sweep(
      [
        [x, yf, z],
        [x, yf + 2, z]
      ],
      9,
      hc,
      20
    );
    mb.lod('');
  };
  if (HD === 'knob' || HD === 'leather') {
    let zc = door ? Math.min(f.z1 - 80, Math.max(f.z0 + 80, f.ant ? f.z0 + 60 : +c.hZ)) : lo ? f.z0 + 50 : f.z1 - 50;
    if (HD === 'knob') {
      let xK = xEdge;
      if (spots.length) [xK, zc] = spots[0];
      mb.sweep(
        [
          [xK, yf, zc],
          [xK, yf + 3, zc]
        ],
        14,
        hc,
        28
      );
      mb.tube([xK, yf + 3, zc], [xK, yf + 20, zc], 6, hc, 16);
      mb.rbox(xK - 15, yf + 18, zc - 15, xK + 15, yf + 32, zc + 15, 7, hc, 4);
    } else if (spots.length === 2) {
      // a strap loop on the two screw caps of the holes
      const [a, b] = spots,
        at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      const P = roundPath(
        [
          [a[0], yf, a[1]],
          [at(0.2)[0], yf + 22, at(0.2)[1]],
          [at(0.8)[0], yf + 22, at(0.8)[1]],
          [b[0], yf, b[1]]
        ],
        16
      ).pts;
      mb.sweep(P, 6, '#6b4a33', 12);
      for (const [x, z] of spots)
        mb.sweep(
          [
            [x, yf, z],
            [x, yf + 4, z]
          ],
          8,
          hc,
          20
        );
    } else {
      // leather strap loop on two screw caps
      const P = roundPath(
        [
          [xEdge, yf, zc - 45],
          [xEdge, yf + 22, zc - 30],
          [xEdge, yf + 22, zc + 30],
          [xEdge, yf, zc + 45]
        ],
        16
      ).pts;
      mb.sweep(P, 6, '#6b4a33', 12);
      for (const z of [zc - 45, zc + 45])
        mb.sweep(
          [
            [xEdge, yf, z],
            [xEdge, yf + 4, z]
          ],
          8,
          hc,
          20
        );
    }
    mb.smooth(false);
    return;
  }
  const L = +c.hSize || 160;
  const pr = (CW_HD[HD] || CW_HD.bar).pr;
  // a bar on two posts with rosettes; the bar has rounded ends
  if (spots.length === 2) {
    // on the axes of the two handle holes of the drilling
    const [a, b] = spots;
    for (const [x, z] of spots) {
      mb.tube([x, yf, z], [x, yf + pr - 6, z], 4.5, hc, 14);
      rosette(x, z);
    }
    if (Math.abs(a[0] - b[0]) < 1)
      mb.rbox(
        a[0] - 6,
        yf + pr - 12,
        Math.min(a[1], b[1]) - 14,
        a[0] + 6,
        yf + pr,
        Math.max(a[1], b[1]) + 14,
        5,
        hc,
        3
      );
    else
      mb.rbox(
        Math.min(a[0], b[0]) - 14,
        yf + pr - 12,
        a[1] - 6,
        Math.max(a[0], b[0]) + 14,
        yf + pr,
        a[1] + 6,
        5,
        hc,
        3
      );
  } else if (door) {
    const len = Math.min(L, f.z1 - f.z0 - 80);
    const zc = f.ant ? f.z0 + 40 + len / 2 : Math.min(f.z1 - 40 - len / 2, Math.max(f.z0 + 40 + len / 2, +c.hZ));
    for (const z of [zc - len / 2, zc + len / 2]) {
      mb.tube([xEdge, yf, z], [xEdge, yf + pr - 6, z], 4.5, hc, 14);
      rosette(xEdge, z);
    }
    mb.rbox(xEdge - 6, yf + pr - 12, zc - len / 2 - 14, xEdge + 6, yf + pr, zc + len / 2 + 14, 5, hc, 3);
  } else {
    const len = Math.min(L, f.x1 - f.x0 - 80);
    const zc = lo ? f.z0 + 45 : f.z1 - 45;
    for (const x of [xEdge - len / 2, xEdge + len / 2]) {
      mb.tube([x, yf, zc], [x, yf + pr - 6, zc], 4.5, hc, 14);
      rosette(x, zc);
    }
    mb.rbox(xEdge - len / 2 - 14, yf + pr - 12, zc - 6, xEdge + len / 2 + 14, yf + pr, zc + 6, 5, hc, 3);
  }
  mb.smooth(false);
}
/** Meshes of the whole product in world coordinates. */
/**
 * Meshes of the product. With `o.anim` the product is built closed with its moving parts in groups (mesh.grp = 'f' + the index of the
 * front in G.fronts; the links of a hinge are 'f…L') and `o.moves` gets the motions of the groups (blocks/view3d/open-anim);
 * `o.initOpen` tells whether the document shows the doors open (cfg.showOpen). Without it the old static picture (cfg.showOpen).
 * @param {object} e casework element
 * @param {{anim?:boolean, moves?:object[], initOpen?:boolean}} [o]
 */
export function cwMeshes(e, o = {}) {
  const A = o.anim ? o : null;
  if (A) {
    A.moves = A.moves || [];
    A.initOpen = !!e.cfg.showOpen;
  }
  const c = e.cfg,
    G = cwGeom(e),
    U = cwUnits(e, G);
  const out = [];
  const byRun = new Map();
  const fIdx = new Map(G.fronts.map((f, i) => [f, i]));
  /** The group of the drawer front that a box part of the drawer (bottom, back) moves with, '' for the rest. */
  const iIdx = new Map(G.items.map((i, k) => [i, k]));
  const drawerOf = (u, p) => {
    if (!A || u.extra || p.grp !== 'Ящики') return '';
    const z = p.box[2];
    // an inner drawer (behind a hinged door): its front, bottom and back go in the group 'i…' of the item
    const ii = G.items.find(i => i.kind === 'idrawer' && i.S_ === u.S_ && z >= i.z0 - 1 && z <= i.z1);
    if (ii) return 'i' + iIdx.get(ii);
    if (/^Фронт внутреннего/.test(p.name)) return '';
    for (const f of G.fronts)
      if (f.kind === 'drawer' && f.sec === u.S_ && z >= f.z0 - 1 && z <= f.z1) return 'f' + fIdx.get(f);
    return '';
  };
  // TANDEMBOX antaro: the drawer box is the model of Blum (nl → the nearest length); until it is loaded the old graphics stays
  // (the model has one height, M: when a front is too low for it — hwBoxFits — every box of the furniture is the graphics with the height the front allows)
  const dbs = [
    ...G.fronts.filter(f => f.kind === 'drawer').map(f => [f.NL || 450, f.z1 - f.z0]),
    ...G.items.filter(i => i.kind === 'idrawer').map(i => [i.NL, i.z1 - i.z0])
  ];
  const tbox = c.drawer === 'tandembox' && dbs.every(([n, h]) => hwBoxFits(hwDrawerModel(n), h));
  const mbOf = R => {
    if (!byRun.has(R)) byRun.set(R, MB(cwXF(R)));
    return byRun.get(R);
  };
  const bodyCol = p =>
    p.own
      ? partCol({ mat: p.ownMat || p.mat, col: p.col }, { ccol: c.col, fcol: c.fcol })
      : p.mat === 'hdf'
        ? '#d8d0c2'
        : p.grp === 'Ящики'
          ? '#e9e5dd'
          : p.grp === 'Доборы'
            ? c.fcol
            : c.col;
  // the drilling in 3D (drill-3d.js): the holes of the parts are cut into the panels, the confirmats stand in them (the holes of cwDrill: the same as the drawings and the bill)
  const drB = new Map(),
    drF = new Map(),
    drR = new Map();
  for (const { R, W } of cwDrill(e, U).groups) {
    const mR = new Map();
    for (const [w, list] of drBores(W, [0, G.yB, 0])) (drB.set(w._src, list), mR.set(w._src, list), drF.set(w, list));
    drR.set(R, mR);
  }
  for (const u of U) {
    const R = u.extra ? u.R : u.S_.R;
    const mb = mbOf(R);
    const ox = u.extra ? R.xs0 : u.S_.b0,
      oy = G.yB;
    for (const p of u.parts) {
      if (p.grp === 'Фасады') continue;
      // the bottom and the back of a TANDEMBOX drawer come with the model of the box (drawn below)
      if (tbox && /^(Дно ящика|Задняя стенка ящика)/.test(p.name)) continue;
      const b = p.box;
      mb.tag(p.grp === 'Доборы' ? 'Доборы и фальшпланки' : p.name);
      if (p.grp === 'Доборы' && /Фальшпланка|Добор/.test(p.name) && !/Планка крепления/.test(p.name)) {
        const FT = cwFT(c);
        cwFrontMesh(
          mb,
          c,
          FT.mat === 'front' || FT.mat === 'ldsp'
            ? { ...FT, mill: false, frame: 0, raised: false, glass: false, t: p.t }
            : { ...CW_FT.ldsp, t: p.t },
          ox + b[0],
          ox + b[3],
          b[2],
          b[5],
          oy + b[1],
          {}
        );
        continue;
      }
      const dg = drawerOf(u, p);
      if (dg) mb.grp(dg);
      dr3Box(mb, [ox + b[0], oy + b[1], b[2], ox + b[3], oy + b[4], b[5]], bodyCol(p), drB.get(p));
      if (dg) mb.grp('');
    }
    // eccentric supports of the loose shelves (cfg.shelfFix): the models in the underside of the shelf and in the side panels
    if (sfFix(c))
      for (const p of u.parts)
        if (p.name === 'Полка' && p.box)
          sfPut(mb, [ox + p.box[0], oy + p.box[1], p.box[2], ox + p.box[3], oy + p.box[4], p.box[5]], c.shelfFix);
  }
  for (const [R, mR] of drR) dr3Screws(mbOf(R), mR, c.col);
  // the adjustable legs of a carcass on legs: the model under the bottom of every section (4 legs, from 900 mm wide 6 — as in the bill); the front ones behind the plinth
  if (c.base === 'legs' && G.zb > 3)
    for (const S_ of G.secs)
      hwLegsPut(mbOf(S_.R), [S_.b0, G.yB, S_.b0 + S_.w, G.yB + G.Dc], 0, G.zb, {
        yb: (+c.plR || 0) + G.t + 30,
        mid: S_.w > 900
      });
  // the plinth box: the conventional levelling feet inside (4 per section, as the bill row), between the rear rail and the plinth
  if (c.base === 'plinth' && G.zb > 3)
    for (const S_ of G.secs)
      hwFeetPut(
        mbOf(S_.R),
        [S_.b0 + G.t, G.yB + 40 + G.t, S_.b0 + S_.w - G.t, G.yB + G.Dc - (+c.plR || 0) - G.t],
        G.zb
      );
  // interior items
  for (const it of G.items) {
    const R = it.S_.R,
      mb = mbOf(R);
    const y = G.yB;
    mb.hw(['rod', 'rodx', 'lift', 'trousers', 'basket', 'idrawer'].includes(it.kind));
    if (A && it.kind === 'idrawer') mb.grp('i' + iIdx.get(it));
    if (it.kind === 'rod' && !hwRodPut(mb, it.x0, it.x1, y + G.Dc / 2, it.z)) {
      mb.tag('Штанги');
      mb.smooth(true);
      mb.tube([it.x0 + 2, y + G.Dc / 2, it.z], [it.x1 - 2, y + G.Dc / 2, it.z], 12, '#c7ccd2', 16);
      mb.smooth(false);
      mb.box(it.x0, y + G.Dc / 2 - 15, it.z - 15, it.x0 + 6, y + G.Dc / 2 + 15, it.z + 25, '#aab0b6');
      mb.box(it.x1 - 6, y + G.Dc / 2 - 15, it.z - 15, it.x1, y + G.Dc / 2 + 15, it.z + 25, '#aab0b6');
    }
    if (it.kind === 'rodx') {
      mb.tag('Штанги');
      mb.box(it.x0 - 12, y + 40, it.z - 30, it.x0 + 12, y + G.Dc - 40, it.z, '#aab0b6');
      mb.smooth(true);
      mb.tube([it.x0, y + 60, it.z - 40], [it.x0, y + G.Dc - 60, it.z - 40], 8, '#c7ccd2', 12);
      mb.smooth(false);
    }
    if (it.kind === 'lift') {
      mb.tag('Пантограф');
      mb.smooth(true);
      mb.tube([it.x0 + 30, y + G.Dc * 0.55, it.z], [it.x1 - 30, y + G.Dc * 0.55, it.z], 11, '#c7ccd2', 16);
      mb.tube([it.x0 + 4, y + 40, it.z + 70], [it.x0 + 30, y + G.Dc * 0.55, it.z], 7, '#9ea4aa', 10);
      mb.tube([it.x1 - 4, y + 40, it.z + 70], [it.x1 - 30, y + G.Dc * 0.55, it.z], 7, '#9ea4aa', 10);
      mb.smooth(false);
    }
    if (it.kind === 'trousers') {
      mb.tag('Брючница');
      const z1 = Math.min(it.z1 - 20, it.z0 + 560);
      mb.box(it.x0 + 4, y + 30, it.z0 + 10, it.x1 - 4, y + 50, z1, '#9ea4aa');
      mb.box(it.x0 + 4, y + it.yf - 66, it.z0 + 10, it.x1 - 4, y + it.yf - 46, z1, '#9ea4aa');
      mb.smooth(true);
      for (let i = 0; i < 9; i++) {
        const xx = it.x0 + 30 + ((it.x1 - it.x0 - 60) * i) / 8;
        mb.tube([xx, y + 45, z1 - 10], [xx, y + G.Dc - 60, z1 - 10], 5, '#c7ccd2', 8);
      }
      mb.smooth(false);
    }
    if (it.kind === 'basket') {
      mb.tag('Корзины');
      const x0 = it.x0 + 12,
        x1 = it.x1 - 12,
        y0 = y + 30,
        y1 = y + it.yf - 36;
      mb.box(x0, y0, it.z0, x1, y1, it.z0 + 4, '#b9bec4');
      mb.box(x0, y0, it.z0, x1, y0 + 4, it.z1, '#b9bec4');
      mb.box(x0, y1 - 4, it.z0, x1, y1, it.z1, '#b9bec4');
      mb.box(x0, y0, it.z0, x0 + 4, y1, it.z1, '#b9bec4');
      mb.box(x1 - 4, y0, it.z0, x1, y1, it.z1, '#b9bec4');
    }
    if (it.kind === 'idrawer') {
      mb.tag('Ящики внутренние');
      mb.box(it.x0 + 2, y + it.yf - G.t, it.z0, it.x1 - 2, y + it.yf, it.z1, '#ece8e0');
      const rec = tbox ? hwDrawerModel(it.NL) : null;
      if (rec) hwPutDrawer(mb, rec, (it.x0 + it.x1) / 2, it.x1 - it.x0 - 8, y + it.yf - G.t, it.z0 + HW_BOX_UP);
      else {
        mb.box(
          it.x0 + 4,
          y + it.yf - it.NL,
          it.z0 + HW_BOX_UP,
          it.x0 + 18,
          y + it.yf - G.t,
          it.z0 + it.bh + 16,
          '#c3c7cc'
        );
        mb.box(
          it.x1 - 18,
          y + it.yf - it.NL,
          it.z0 + HW_BOX_UP,
          it.x1 - 4,
          y + it.yf - G.t,
          it.z0 + it.bh + 16,
          '#c3c7cc'
        );
      }
      const rn = hwRunnerModel();
      if (rn)
        hwPutRunners(mb, mb, mb, rn, {
          xa: it.x0,
          xb: it.x1,
          y0: y + it.yf - G.t,
          z0: it.z0 + HW_RUN_UP,
          nl: it.NL || 450,
          grps: { cab: '', mid: A ? 'i' + iIdx.get(it) + 'M' : '', drw: A ? 'i' + iIdx.get(it) : '' },
          keep: { C: A ? 'i' + iIdx.get(it) : '', M: A ? 'i' + iIdx.get(it) : '', D: A ? 'i' + iIdx.get(it) : '' }
        });
      if (A) {
        // the motion of an inner drawer: it comes out after the door is open (the last half of the progress, so that «Открыть / Закрыть» opens the doors
        // first and on closing the drawers go in first), by 0.9·NL; a tap on its front pulls it out alone
        const tr = oaTravel(it.NL || 450);
        A.moves.push({
          gid: 'i' + iIdx.get(it),
          kind: 'drawer',
          inner: true,
          base: cwXF(R),
          local: u => oaShift(0, tr * oaInnerShare(u), 0),
          sub: [{ grp: 'i' + iIdx.get(it) + 'M', local: u => oaShift(0, tr * 0.5 * oaInnerShare(u), 0) }]
        });
      }
    }
    if (A) mb.grp('');
    mb.hw(false);
  }
  // fronts (optionally open)
  // the angle of the opened doors: 95° for the hinges of 110° and 155°, otherwise 90°; cfg.openAng (degrees, no field in the dialog) sets another one
  const ang = (c.openAng >= 0 ? +c.openAng : (+c.hingeAng || 110) > 100 ? 95 : 90) * (Math.PI / 180);
  const servoDone = new Set();
  const open = !A && c.showOpen;
  for (const f of G.fronts) {
    const R = f.R;
    const base = cwXF(R);
    const gid = 'f' + fIdx.get(f);
    if (f.kind === 'coupe') {
      const mb = mbOf(R);
      const slides = !!A && f.k === 0;
      if (slides) mb.grp(gid);
      const y0 = G.yF + 15 + f.track * 40;
      const sl = c.sl || {},
        pc = sl.pcol || '#c9cdd1';
      let dx = 0;
      const dxFull = Math.min(R.coupe.dw * 0.8, (R.doors[1] ? R.doors[1].x1 - R.doors[1].x0 : 600) - 60);
      if (open && f.k === 0) dx = dxFull;
      if (slides) A.moves.push({ gid, kind: 'coupe', base, local: u => oaShift(dxFull * u, 0, 0) });
      const a = f.x0 + dx,
        b = f.x1 + dx;
      mb.tag('Двери-купе: профиль');
      mb.box(a, y0, f.z0, a + 22, y0 + 20, f.z1, pc);
      mb.box(b - 22, y0, f.z0, b, y0 + 20, f.z1, pc);
      mb.box(a + 22, y0 + 2, f.z0, b - 22, y0 + 18, f.z0 + 40, pc);
      mb.box(a + 22, y0 + 2, f.z1 - 30, b - 22, y0 + 18, f.z1, pc);
      const pz0 = f.z0 + 40,
        pz1 = f.z1 - 30;
      const split = Math.max(0, sl.split | 0);
      const fill = (z0, z1, kind) => {
        if (kind === 'mirror') cwFrontMesh(mb, c, CW_FT.mirror, a + 22, b - 22, z0, z1, y0 + 4, {});
        else {
          const FT = f.ft.none ? CW_FT.ldsp : f.ft;
          cwFrontMesh(mb, c, { ...FT, t: 10, alu: 0 }, a + 22, b - 22, z0, z1, y0 + 5, {});
        }
      };
      if (f.fill === 'combo') {
        const h = pz1 - pz0;
        fill(pz0, pz0 + h * 0.3 - 4, 'ft');
        mb.tag('Двери-купе: профиль');
        mb.box(a + 22, y0 + 3, pz0 + h * 0.3 - 4, b - 22, y0 + 17, pz0 + h * 0.3 + 4, pc);
        fill(pz0 + h * 0.3 + 4, pz1 - h * 0.3 - 4, 'mirror');
        mb.tag('Двери-купе: профиль');
        mb.box(a + 22, y0 + 3, pz1 - h * 0.3 - 4, b - 22, y0 + 17, pz1 - h * 0.3 + 4, pc);
        fill(pz1 - h * 0.3 + 4, pz1, 'ft');
      } else if (split) {
        const h = (pz1 - pz0) / (split + 1);
        for (let i = 0; i <= split; i++) {
          fill(pz0 + i * h + (i ? 4 : 0), pz0 + (i + 1) * h - (i < split ? 4 : 0), f.fill);
          if (i < split) {
            mb.tag('Двери-купе: профиль');
            mb.box(a + 22, y0 + 3, pz0 + (i + 1) * h - 4, b - 22, y0 + 17, pz0 + (i + 1) * h + 4, pc);
          }
        }
      } else fill(pz0, pz1, f.fill);
      if (slides) mb.grp('');
      continue;
    }
    let xf = base;
    const y0 = G.yF;
    // the flap of HF top: two fronts (aventos.js avHalves), the lower one is a group of its own (gid + 'B') with its part of the motion
    const halves = f.kind === 'flap' ? avHalves(c.lift, f.z0, f.z1, +c.fg) : null;
    const lower = halves && halves.length > 1 ? halves[1] : null;
    let xfLo = base;
    // the hinges of a door with a model: the door moves as the cup of the hinge does, the cups sit in round pockets of the door
    const hp = f.kind === 'door' && !f.ft.bare && !f.ft.alu ? cwHingePick(f) : null;
    const hxi = f.hinge === 'L' ? f.sec.ix0 : f.sec.ix1;
    const hzs = hp ? hwHingeZs(f.z1 - f.z0, cwHinges(f), cwHingeBlocks(f, G, U)) : null;
    const opened = open ? ang : 0;
    const tip = cwTipOn(c, f, G, U);
    if (A && (f.kind === 'door' || f.kind === 'flap' || f.kind === 'drawer')) {
      // animation: the product is built closed, the group of the front moves (open-anim.js); the links of a hinge are rebuilt by the angle
      const mv = { gid, kind: f.kind, base };
      if (f.kind === 'door') {
        const mot = hp ? hwDoorMotion(hp, f.hinge, hxi, y0, ang) : null;
        // TIP-ON: the plunger pushes the door out first (hwTipOnPose), the door turns on afterwards; the plunger is in the group of the links
        const tp = tip ? hwTipOnPose(Math.abs(tip.px - hxi), ang, f.z1 - f.z0) : null;
        const pose = u => (tp ? tp(u) : { a: ang * u, e: 0 });
        const sg = f.hinge === 'L' ? 1 : -1;
        if (mot) mv.local = u => hwDoorMotion(hp, f.hinge, hxi, y0, pose(u).a);
        else mv.local = u => oaRotZ(f.hinge === 'L' ? f.x0 : f.x1, y0 + f.ft.t, pose(u).a * sg);
        if (mot) mv.ang = ang;
        if (mot || tp) {
          mv.links = {
            grp: gid + 'L',
            step: u => {
              const q = pose(u);
              return oaStep(ang, q.a / ang) * 1000 + Math.round(q.e * 12);
            },
            build: u => {
              const lb = MB(base),
                q = pose(u);
              lb.grp(gid + 'L');
              if (mot) hwPutHinges(lb, lb, hp, f.hinge, hxi, y0, f.z0, hzs, q.a, 'links');
              if (tp) for (const sp of tip.spots) hwPutTipOn(lb, lb, tip.ts, tip.txi, y0, sp.z, q.e, 'plunger', sp.hz);
              return lb.meshes();
            }
          };
        }
      } else if (f.kind === 'drawer') {
        const tr = oaTravel(f.NL || 450);
        mv.local = u => oaShift(0, tr * u, 0);
        // the middle rail of the runner goes half the way (the group gid + 'M', open-anim.js oaSubs)
        mv.sub = [{ grp: gid + 'M', local: u => oaShift(0, tr * 0.5 * u, 0) }];
      } else {
        mv.local = cwFlapLocal(c, f, G, y0);
        if (lower) mv.sub = [{ grp: gid + 'B', local: cwFlapLocal(c, f, G, y0, 'lower') }];
        // the levers of the lift change their shape with the progress: rebuilt by steps (open-anim-3d), the closed ones are in the static build
        if (avArms(c.lift, 0, cwFlapDims(c, f, G)).length)
          mv.links = {
            grp: gid + 'L',
            step: u => Math.round(u * 60),
            build: u => {
              const lb = MB(base);
              lb.grp(gid + 'L');
              cwLiftArms(lb, c, f, G, y0, u);
              return lb.meshes();
            }
          };
      }
      A.moves.push(mv);
    } else if (open && (f.kind === 'door' || f.kind === 'flap' || f.kind === 'drawer')) {
      if (f.kind === 'door') {
        const mot = hp ? hwDoorMotion(hp, f.hinge, hxi, y0, ang) : null;
        if (mot) {
          xf = (x, y, z) => {
            const q = mot(x, y, z);
            return base(q[0], q[1], q[2]);
          };
        } else {
          const s = f.hinge === 'L' ? 1 : -1;
          const px = f.hinge === 'L' ? f.x0 : f.x1,
            py = y0 + f.ft.t;
          const ca = Math.cos(ang * s),
            sa = Math.sin(ang * s);
          xf = (x, y, z) => base(px + (x - px) * ca - (y - py) * sa, py + (x - px) * sa + (y - py) * ca, z);
        }
      } else if (f.kind === 'drawer') {
        const d = (f.NL || 450) * 0.7;
        xf = (x, y, z) => base(x, y + d, z);
      } else {
        // the open flap (no animation): the end pose of the motion of the lift (aventos.js), up and out
        const pose = id => {
          const fl = cwFlapLocal(c, f, G, y0, id)(1);
          return (x, y, z) => {
            const q = fl(x, y, z);
            return base(q[0], q[1], q[2]);
          };
        };
        xf = pose('upper');
        if (lower) xfLo = pose('lower');
      }
    }
    const mb = MB(xf);
    if (A && f.kind !== 'fixed') mb.grp(gid);
    if (hp) mb.pockets(hwCupPockets(hp, f.hinge, hxi, y0, f.z0, hzs));
    // the holes of the handle and the INSERTA holes of the drilling (the cups are the pockets above); the handle stands on the axes of the handle holes
    const fb = f.kind === 'fixed' ? [] : dr3FrontBores(drF, f);
    // HF: the upper front in mb, the lower one in its own builder; the handle on the half that has it (the holes of the drilling, else the place of cwHandleMesh)
    const mbLo = lower ? MB(xfLo) : null;
    if (mbLo && A) mbLo.grp(gid + 'B');
    dr3Cut(mb, fb);
    cwFrontMesh(mb, c, f.ft, f.x0, f.x1, lower ? halves[0].z0 : f.z0, f.z1, y0, {});
    dr3Cut(mb, null);
    if (mbLo) cwFrontMesh(mbLo, c, f.ft, f.x0, f.x1, lower.z0, lower.z1, y0, {});
    mb.pockets(null);
    if (f.kind !== 'fixed') {
      const spots = dr3HandleSpots(fb),
        zh = spots.length ? spots[0][1] : f.kind === 'flap' ? f.z0 + 45 : f.z1 - 45,
        mh = mbLo && zh < lower.z1 ? mbLo : mb;
      mh.hw(true);
      cwHandleMesh(mh, c, f, y0, f.kind === 'door' ? 'door' : f.kind === 'flap' ? 'flap' : 'drawer', spots);
      mh.hw(false);
    }
    if (mbLo) out.push(...mbLo.meshes());
    if (hp) hwPutHinges(mb, mbOf(R), hp, f.hinge, hxi, y0, f.z0, hzs, opened, A ? 'rest' : 'all');
    if (A) {
      const mv = A.moves.find(q => q.gid === gid);
      if (mv && mv.links) out.push(...mv.links.build(0));
    }
    if (hp && c.dmp) hwPutDamper(mbOf(R), c.dmp, hp, f.hinge, hxi, y0, f.z0, hzs, cwHingeBlocks(f, G, U));
    if (f.kind === 'flap' && avChosen(c)) {
      // the power mechanisms of the chosen AVENTOS on both side panels of the section: the front end at the front edge of the panel, the top under the top panel by the
      // instruction of Blum (aventos.js AV_MOUNT → avMechTop; HK-S, HK-XS, HKi — no number: the model under the top panel)
      const rec = avRec(avMech(c));
      const mt = avMechTop(c.lift, cwFlapDims(c, f, G));
      if (rec)
        for (const sd of ['L', 'R'])
          hwPutLift(mbOf(R), rec, sd, sd === 'L' ? f.sec.ix0 : f.sec.ix1, y0, mt === null ? G.zt - G.t : f.z1 + mt);
      // the levers (the animation builds them in the group of the links, above)
      if (!A) cwLiftArms(mbOf(R), c, f, G, y0, open ? 1 : 0);
    }
    if (tip) {
      // TIP-ON (tools/gen-blum.js, 956A1004 + adapter 956A1201): the housing and the adapter on the panel, the catch plate rides with the door, the
      // plunger is pressed in when closed; in the animation it is built apart (the group of the links), in the static picture it is out when the door is open
      for (const sp of tip.spots)
        hwPutTipOn(mbOf(R), mb, tip.ts, tip.txi, y0, sp.z, open ? 1 : 0, A ? 'rest' : 'all', sp.hz);
    }
    if (f.kind === 'drawer' && hwDrawerExtra(c) === 'tipbm') {
      // TIP-ON BLUMOTION set of the drawer on both panels of the section: the rear end at the back wall, the bottom at the drawer box bottom
      const rec = hwTipBmPick(f.NL || 450);
      if (rec)
        for (const sd of ['L', 'R'])
          hwPutTipBm(mbOf(R), rec, sd, sd === 'L' ? f.ix0 : f.ix1, G.yB + 12, f.z0 + HW_BOX_UP);
    }
    if (f.kind === 'drawer' && hwDrawerExtra(c) === 'servo') {
      // SERVO-DRIVE: drive on the carrier profile at the back wall behind the drawer; the power supply on its wall holder above the drawers of the section
      const xc = (f.ix0 + f.ix1) / 2;
      hwPutServoDrive(mbOf(R), xc, G.yB + 12, f.z0 + HW_BOX_UP + 20);
      if (!servoDone.has(f.sec)) {
        servoDone.add(f.sec);
        const ds = G.fronts.filter(q => q.kind === 'drawer' && q.sec === f.sec);
        const zLo = Math.min(...ds.map(q => q.z0)) + HW_BOX_UP,
          zHi = Math.max(...ds.map(q => q.z1));
        // the profile covers the drawers (cut from 1170), the power supply stands beside it on the back wall, at the top of the drawers
        hwPutServoBase(
          mbOf(R),
          xc,
          G.yB + 12,
          zLo,
          Math.min(1170, zHi - zLo),
          Math.max(zLo, zHi - 330),
          Math.min(200, Math.max(0, (f.ix1 - f.ix0) / 2 - 90))
        );
      }
    }
    if (f.kind === 'drawer') {
      // the Blum runners from the model on both panels: the rail stays, the middle rail goes half the way, the carriage with the drawer
      const rn = hwRunnerModel();
      if (rn)
        hwPutRunners(mbOf(R), mbOf(R), mb, rn, {
          xa: f.ix0,
          xb: f.ix1,
          y0,
          z0: f.z0 + HW_RUN_UP,
          nl: f.NL || 450,
          dyMid: open && !A ? (f.NL || 450) * 0.35 : 0,
          grps: { cab: '', mid: A ? gid + 'M' : '', drw: A ? gid : '' },
          keep: { C: '', M: '', D: A ? gid : '' }
        });
    }
    const dbox = f.kind === 'drawer' && tbox ? hwDrawerModel(f.NL || 450) : null;
    if (dbox) hwPutDrawer(mb, dbox, (f.ix0 + f.ix1) / 2, f.ix1 - f.ix0 - 8, y0, f.z0 + HW_BOX_UP);
    else if (f.kind === 'drawer' && (open || A)) {
      mb.tag('Ящики');
      mb.hw(true);
      const zt = f.z0 + 16 + Math.min(186, Math.max(70, f.z1 - f.z0 - 60), f.z1 - f.z0 - 19); // the top of the box: the same as the back wall of the parts
      mb.box(f.ix0 + 4, y0 - (f.NL || 450), f.z0 + HW_BOX_UP, f.ix0 + 18, y0, zt, '#c3c7cc');
      mb.box(f.ix1 - 18, y0 - (f.NL || 450), f.z0 + HW_BOX_UP, f.ix1 - 4, y0, zt, '#c3c7cc');
      mb.hw(false);
    }
    out.push(...mb.meshes());
  }
  for (const mb of byRun.values()) out.push(...mb.meshes());
  return out;
}

/* ---------- plan ---------- */
function cwFoot(e, G = cwGeom(e)) {
  return G.runs.map(R => {
    const xf = cwXF(R);
    const y1 = G.yB + e.cfg.D;
    return [xf(R.xs0, 0, 0), xf(R.xs1, 0, 0), xf(R.xs1, y1, 0), xf(R.xs0, y1, 0)].map(q => P(q[0], q[1]));
  });
}
function cwDraw(e, col, o, ghost) {
  const c = e.cfg,
    G = cwGeom(e);
  ctx.save();
  ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : col;
  ctx.lineWidth = o.hover ? 1.8 : 1.1;
  for (const R of G.runs) {
    const xf = cwXF(R);
    const Q = (x, y) => {
      const q = xf(x, y, 0);
      return P(q[0], q[1]);
    };
    const yF = G.yF;
    const yC = G.slide ? G.yF + G.rail : G.yF;
    pathPoly([Q(R.x0, G.yB), Q(R.x1, G.yB), Q(R.x1, yC), Q(R.x0, yC)]);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    for (const S_ of R.secs)
      if (!S_.last) {
        pathPoly([Q(S_.b1, G.yB), Q(S_.b1, yF)], false);
        ctx.stroke();
      }
    // fillers
    if (R.fillL > 2) {
      pathPoly([Q(R.xs0, yF - 60), Q(R.x0, yF - 60), Q(R.x0, yF + 18), Q(R.xs0, yF + 18)]);
      ctx.stroke();
    }
    if (R.fillR > 2) {
      pathPoly([Q(R.x1, yF - 60), Q(R.xs1, yF - 60), Q(R.xs1, yF + 18), Q(R.x1, yF + 18)]);
      ctx.stroke();
    }
    if (G.slide) {
      ctx.setLineDash([5, 3]);
      for (const k of [0, 1]) {
        pathPoly([Q(R.xs0, yF + 25 + k * 40), Q(R.xs1, yF + 25 + k * 40)], false);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const f of R.doors) {
        const y0 = yF + 15 + f.track * 40;
        pathPoly([Q(f.x0, y0), Q(f.x1, y0), Q(f.x1, y0 + 20), Q(f.x0, y0 + 20)]);
        ctx.stroke();
      }
    }
  }
  // hinged fronts with swings (like door symbols)
  for (const f of G.fronts) {
    if (f.kind === 'coupe' || f.ant) continue;
    const xf = cwXF(f.R);
    const Q = (x, y) => {
      const q = xf(x, y, 0);
      return P(q[0], q[1]);
    };
    const y0 = G.yF,
      th = f.ft.t;
    pathPoly([Q(f.x0, y0), Q(f.x1, y0), Q(f.x1, y0 + th), Q(f.x0, y0 + th)]);
    ctx.stroke();
    if (f.kind !== 'door' || ghost) continue;
    const w = f.x1 - f.x0,
      px = f.hinge === 'L' ? f.x0 : f.x1,
      s = f.hinge === 'L' ? 1 : -1;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.7;
    pathPoly([Q(px, y0 + th), Q(px, y0 + th + w)], false);
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * (Math.PI / 2);
      const q = w2s(Q(px + s * w * Math.cos(a), y0 + th + w * Math.sin(a)));
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.restore();
  }
  if (view.k > 0.05 && !ghost) {
    ctx.fillStyle = ctx.strokeStyle;
    for (const c of cwCaptions(e, G)) {
      ctx.font = c.font;
      ctx.textAlign = c.align;
      ctx.textBaseline = c.base;
      ctx.fillText(c.t, c.s.x, c.s.y);
    }
  }
  ctx.restore();
}
/** Font of the captions «С<секция> · <ширина>» on the plan. */
const CW_CAP_FONT = '9.5px "IBM Plex Mono", monospace';
/**
 * The captions of the sections on the plan: text, screen point, font, align, baseline. cwDraw draws them and labelBox measures
 * them with the same descriptors (one truth for the caption box).
 * @param {object} e casework
 * @param {object} [G=cwGeom(e)]
 * @returns {{t:string,s:{x:number,y:number},font:string,align:string,base:string}[]}
 */
function cwCaptions(e, G = cwGeom(e)) {
  return G.secs.map(S_ => {
    const q = cwXF(S_.R)((S_.b0 + S_.b1) / 2, G.yB + G.Dc * 0.5, 0);
    return {
      t: `С${S_.gi} · ${Math.round(S_.w)}`,
      s: w2s(P(q[0], q[1])),
      font: CW_CAP_FONT,
      align: 'center',
      base: 'alphabetic'
    };
  });
}

/* ---------- element ---------- */
function cwPanelForm(e) {
  const G = cwGeom(e),
    U = cwUnits(e, G),
    hw = cwHardware(e, G, U);
  const c = e.cfg;
  const FT = cwFT(c);
  return xGroups(e, [
    [
      'Высоты',
      c.H > 0 ? `${Math.round(G.zt)} мм` : `до потолка · ${Math.round(G.zt)} мм`,
      [
        ['Высота изделия, мм (0 — до потолка)', 'cfg.H', 'n', '10'],
        [
          'Над шкафом',
          'cfg.topFill',
          's',
          [
            ['none', 'ничего (открыто)'],
            ['strip', 'фальшпланка до потолка'],
            ['ant', 'антресоль']
          ]
        ],
        ...(c.H > 0 ? [] : [['Зазор до потолка, мм', 'cfg.gTop', 'n', '1']]),
        ['Глубина, мм', 'cfg.D', 'n', '10']
      ]
    ],
    [
      CW_PR[c.product] || 'Корпусная мебель',
      `${G.secs.length} секц. · ${Math.round(G.zt)} мм`,
      `<dt></dt><dd><button class="btn pri" data-xa="cwopen">Открыть конструктор мебели</button></dd>` +
        cR('Открывание', c.open === 'slide' ? 'двери-купе' : c.open === 'none' ? 'без дверей' : 'распашные') +
        cR('Фасады', esc(FT.n)) +
        cR('Глубина / высота', `${escNum(c.D)} / ${Math.round(G.zt)} мм`) +
        cR(
          'Зазор до потолка',
          `${Math.round(G.ceil - G.zt)} мм${c.topFill === 'strip' ? ' (фальшпланка)' : c.topFill === 'ant' ? ' + антресоль' : ''}`
        ) +
        cR('Масса изделия', '≈ ' + cwMass(e, U) + ' кг') +
        G.runs
          .map(R =>
            cR(
              `Стена ${R.i + 1}`,
              `${Math.round(R.L)} мм · секций ${R.secs.length}${R.coupe ? ` · дверей ${R.coupe.n}×${Math.round(R.coupe.dw)}` : ''}`
            )
          )
          .join('')
    ],
    ['Фурнитура', `${hw.length} поз.`, hw.map(h => cR(esc(h.n), h.q + ' ' + h.u)).join('')],
    [
      'Проверки',
      '',
      cwChecks(e, G)
        .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
        .join('') || cR('Зазоры, открывание, монтаж', '✓')
    ]
  ]);
}
XT.casework = {
  elecLoad: e =>
    hwDrawerOpen(e.cfg) === 'servo' && cwGeom(e).fronts.some(f => f.kind === 'drawer')
      ? { W: hwServoWatts(), V: 230, name: 'SERVO-DRIVE (блок питания Blum)' }
      : null,
  /** The height of the product (`cfg.H`, 0 — to the ceiling): the top not above the underside of the finished ceiling. */
  zLim: (e, k) =>
    e.p && k === 'cfg.H'
      ? { hi: Math.max(0, spanTop(e.p, { fin: true, host: e.host }) - (+e.z || 0)), why: 'чистового потолка' }
      : null,
  /** Miniature of a row: the piece of furniture for the row of its name «Шкаф … №…» (the sheets, the edge, the fittings are its parts). */
  specThumb: (e, row) => /^(Шкаф|Стеллаж|Тумба|Комод|Гардероб|Пенал|Стол|Полка)[^,]*№/.test(row.name || ''),
  layer: 'Мебель',
  prims: e => {
    const r = [];
    for (const F of cwFoot(e)) for (let i = 0; i < 4; i++) r.push({ t: 's', a: F[i], b: F[(i + 1) % 4] });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (const F of cwFoot(e)) {
      if (inPoly(p, F)) return 0;
      for (let i = 0; i < 4; i++) m = Math.min(m, dist(segPt(F[i], F[(i + 1) % 4], p), p));
    }
    return m;
  },
  keys: e =>
    e.runs.flatMap(r => [
      { p: r.a, k: 'end' },
      { p: r.b, k: 'end' }
    ]),
  sample: e => cwFoot(e).flat(),
  /** For a pipe laid by a sketch: the carcass from its bottom (from the floor with a plinth box) to its top; the place under legs is free. */
  routeBodies: e => {
    const G = cwGeom(e),
      z = +e.z || 0;
    return cwFoot(e).map(F => ({
      poly: F.map(p => [p.x, p.y]),
      z0: z + (e.cfg.base === 'plinth' ? 0 : G.zb),
      z1: z + G.zt,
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
  grips: () => [],
  draw(e, color, o, ghost, col) {
    cwDraw(e, ghost ? C.ghost : col, o, ghost);
  },
  k3: () => [S.ceil, hwReady()],
  build3(e) {
    const A = { anim: true };
    return oa3Attach(e, meshGroup(cwMeshes(e, A), { edges: true }), A.moves, A.initOpen);
  },
  group: e => `${CW_PR[e.cfg.product] || 'Корпусная мебель'} · ${e.secs.length} секц.`,
  /** screen boxes of the section captions «С<n> · <ширина>» (the lighting callouts keep off them); none when the plan does not draw them */
  labelBox: e => (view.k > 0.05 ? cwCaptions(e).map(c => captionBox(c.t, c.s, c.font, c.align, c.base)) : []),
  /** lighting lines (blocks/electrical/led-lines): under the bottom of hanging furniture and shelves, at the front */
  ledSegs(e, mode) {
    const G = cwGeom(e);
    const z = (+e.z || 0) + G.zb - 3;
    const out = [];
    for (const R of G.runs) {
      const xf = cwXF(R);
      const y = G.yF - 25;
      if (mode === 'sides') {
        out.push([xf(R.x0 + 12, y, z + 3 + G.t), xf(R.x0 + 12, y, (+e.z || 0) + G.zt - G.t)]);
        out.push([xf(R.x1 - 12, y, z + 3 + G.t), xf(R.x1 - 12, y, (+e.z || 0) + G.zt - G.t)]);
      } else out.push([xf(R.x0 + 10, y, z), xf(R.x1 - 10, y, z)]);
    }
    return out;
  },
  panel(e) {
    return (
      cwPanelForm(e) +
      `<div class="btnrow">${oa3Btns()}</div><div class="btnrow"><button class="btn" data-xa="cwdraw">Чертежи: деталировка, раскрой, сборка</button></div>`
    );
  },
  action(e, a) {
    if (oa3Action(e, a)) return;
    if (a === 'cwopen') openCasework(e.id);
    if (a === 'cwdraw') openFurnDraw('casework', e.id);
  },
  fields: () => [],
  /** Drawing model for blocks/furniture/furniture-drawings. */
  furn(e) {
    const G = cwGeom(e),
      U = cwUnits(e, G);
    return {
      units: U,
      title: `${CW_PR[e.cfg.product] || 'Корпусная мебель'}: ${G.secs.length} секц., В ${Math.round(G.zt)} мм, ≈ ${cwMass(e, U)} кг`,
      hw: cwHardware(e, G, U).map(h => [h.n, h.q, h.u])
    };
  },
  spec(e, put) {
    const c = e.cfg,
      G = cwGeom(e),
      U = cwUnits(e, G);
    const S_ = 'Корпусная мебель';
    put(
      S_,
      'cw' + e.id,
      {
        name: `${CW_PR[c.product] || 'Корпусная мебель'} №${e.id}: ${G.secs.length} секц., Г ${c.D}, В ${Math.round(G.zt)} мм, ≈ ${cwMass(e, U)} кг`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    const area = new Map();
    for (const u of U)
      for (const p of u.parts) {
        const k =
          p.mat === 'ldsp'
            ? `ЛДСП ${p.t} мм (${c.col})`
            : p.mat === 'hdf'
              ? 'ХДФ 3 мм'
              : p.mat === 'front'
                ? `МДФ ${p.t} мм фасадный`
                : p.mat;
        area.set(k, (area.get(k) || 0) + (p.L * p.W * p.qty) / 1e6);
      }
    for (const [k, a] of area)
      put(S_, 'cwm' + k, { name: k + ', м² (без отходов)', u: 'м²' }, r => {
        r.q = Math.round((r.q + a) * 100) / 100;
        r.ids.push(e.id);
      });
    for (const h of cwHardware(e, G, U))
      put('Фурнитура корпусной мебели', h.n, { name: h.n, u: h.u }, r => {
        r.q = Math.round((r.q + h.q) * 100) / 100;
        r.ids.push(e.id);
      });
  }
};

/* ---------- command: points along the walls, or one click in a niche ---------- */
function cwRaySeg(o, d, a, b) {
  const e = sub(b, a);
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const w = sub(a, o);
  const t = (w.x * e.y - w.y * e.x) / den,
    s = (w.x * d.y - w.y * d.x) / den;
  return t > 0 && s >= 0 && s <= 1 ? t : null;
}
function cwRay(o, d) {
  let best = Infinity;
  for (const w of query('wall')) {
    if (!visible(w)) continue;
    const Pl = wallInfo(w).poly;
    for (let i = 0; i < Pl.length; i++) {
      const t = cwRaySeg(o, d, Pl[i], Pl[(i + 1) % Pl.length]);
      if (t != null && t < best) best = t;
    }
  }
  return best;
}
/** A niche around point p: the nearest wall face behind, the side walls left and right. */
export function cwNiche(p) {
  let best = null;
  for (const w of query('wall')) {
    if (!visible(w)) continue;
    const Pl = wallInfo(w).poly;
    for (let i = 0; i < Pl.length; i++) {
      const a = Pl[i],
        b = Pl[(i + 1) % Pl.length];
      if (dist(a, b) < 300) continue;
      const q = segPt(a, b, p),
        d = dist(q, p);
      if (!best || d < best.d) best = { d, a, b, q };
    }
  }
  if (!best || best.d > 3000) return null;
  const u = nrm(sub(best.b, best.a));
  let n = nrm(sub(p, best.q));
  if (!(Math.hypot(n.x, n.y) > 0.5)) n = P(-u.y, u.x);
  // keep the run direction so that the room is on the left (normal = +90°)
  const uu = n.x * -u.y + n.y * u.x > 0 ? u : mul(u, -1);
  const o = add(best.q, mul(n, 150));
  const tl = cwRay(o, mul(uu, -1)),
    tr = cwRay(o, uu);
  if (!isFinite(tl) || !isFinite(tr) || tl + tr > 12000) return null;
  const a = add(best.q, mul(uu, -tl)),
    b = add(best.q, mul(uu, tr));
  return { a, b, n };
}
function cwWallAt(q) {
  return queryAny('wall', w => visible(w) && inPoly(q, wallInfo(w).poly));
}
/** Creates the product along the runs, detects walls at the run ends, fills it with a template. */
export function cwCreate(runs, product = 'wardrobe', put = addEnt) {
  const R = runs.map(r => {
    const u = nrm(sub(r.b, r.a));
    const n = r.n || P(-u.y, u.x);
    const probe = (p, s) => cwWallAt(add(add(p, mul(u, s * 40)), mul(n, 250)));
    return { a: r.a, b: r.b, n, wa: probe(r.a, -1), wb: probe(r.b, 1) };
  });
  const e = put({ type: 'casework', runs: R, cfg: cwDefaults(), secs: [], layer: ensureLayer('Мебель') });
  cwApply(e, product);
  return e;
}
function mkCasework() {
  const pts = [];
  let ask = false;
  // the height of the product: 0 — up to the ceiling (minus the gap), or a set height (remembered)
  const H = () => (mkCasework.H == null ? 2400 : mkCasework.H);
  const setH = v => {
    mkCasework.H = Math.max(0, Math.round(v) || 0);
    log('Высота шкафа: ' + (mkCasework.H ? mkCasework.H + ' мм' : 'до потолка'));
  };
  return {
    name: 'casework',
    bar: () => [
      { n: 'До потолка', on: !H(), a: () => setH(0), t: 'Высота по потолку помещения с зазором' },
      ...[2100, 2400, 2600].map(v => ({ n: String(v), on: H() === v, a: () => setH(v), t: `Высота ${v} мм` })),
      {
        n: H() && ![2100, 2400, 2600].includes(H()) ? `${H()} ✎` : 'Своя…',
        on: !!H() && ![2100, 2400, 2600].includes(H()),
        a: () => (ask = true),
        t: 'Ввести высоту, мм'
      }
    ],
    base: () => (ask ? null : pts[pts.length - 1] || null),
    hasValue: () => ask,
    onValue(v) {
      if (v >= 0) setH(v);
      ask = false;
    },
    onInput(s) {
      if (/^(высота|в|h)$/i.test(s.trim())) {
        ask = true;
        return true;
      }
      if (/^(до потолка|потолок|п)$/i.test(s.trim())) {
        setH(0);
        return true;
      }
      return false;
    },
    prompt: () =>
      ask
        ? `Высота шкафа, мм (0 — до потолка) <${H() || 0}>:`
        : `Корпусная мебель, высота ${H() ? H() + ' мм' : 'до потолка'}: точки вдоль стен по чистовой поверхности${pts.length ? ' — следующая точка или Enter' : ' — начало; или одна точка внутри ниши и Enter (ниша по стенам)'} [Высота/До потолка]:`,
    onPoint(p) {
      if (ask) return;
      pts.push(p);
    },
    onEnter() {
      if (ask) {
        ask = false;
        return;
      }
      let runs = [];
      if (pts.length === 1) {
        const N = cwNiche(pts[0]);
        if (!N) {
          log('Ниша не найдена: укажите точки вдоль стен', true);
          return 'end';
        }
        runs = [N];
      } else if (pts.length >= 2)
        for (let i = 1; i < pts.length; i++) runs.push({ a: pts[i - 1], b: pts[i], n: kitNormal(pts[i - 1], pts[i]) });
      else return 'end';
      const e = cwCreate(runs, runs.length === 1 && pts.length === 1 ? 'niche' : 'wardrobe');
      e.cfg.H = H();
      changed();
      setTimeout(() => openCasework(e.id), 50);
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
defineTools({
  casework: {
    command: { t: 'МЕБЕЛЬ', m: mkCasework, a: ['casework', 'мебель', 'шкафкупе', 'гардероб'] },
    title: 'Корпусная мебель по стенам (генератор) · МЕБЕЛЬ',
    icon: '<path d="M3 2.5h14v15H3z"/><path d="M10 2.5v15M3 14.5h14"/><path d="M8 7v3M12 7v3"/>',
    help: 'Корпусная мебель: точки вдоль стен (прямая / Г / П) и Enter, или одна точка в нише и Enter — откроется конструктор: секции, наполнение, фасады, ручки, зазоры.'
  }
});
