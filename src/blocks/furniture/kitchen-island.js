/**
 * blocks/furniture/kitchen-island
 *
 * Kitchen islands and bar counters (type 'kisland'):
 *   islands — rectangular, with a seating overhang, two-level (work + raised bar), island-table, T-shaped, L-shaped,
 *   with a half-round end, «waterfall», mobile on legs / castors; peninsula against a wall;
 *   bar counters — on the wall on brackets, window-sill counter, on pipe legs, on one column, on cabinets (a partition),
 *   corner (L), arc (radius), bar peninsula from the wall on one support; any of them with a bar rail to the ceiling.
 * Cabinets of the working side (and of the back side) are the kitchen modules (blocks/furniture/kitchen, built through a
 * virtual kitchen run), so fronts, sink, hob, dishwasher, handles and colours are the same as in the kitchen nearby.
 * Checks: aisles, knee space by the seating height, overhang supports, water / drain and power outlets from the floor
 * under the island (mep/floor-outlets.js), hood over an island hob, stone slab seams.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { C, D2R, TAU, ctx } from '../../core/env.js';
import { P, add, dist, fmt, inPoly, mul, nrm, plural, polyArea, segPt, sub } from '../../core/geom.js';
import { addEnt, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { slabCut, slabXY } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { byId, wallInfo } from '../building/index.js';
import { spanTop } from '../building/slabs/z-limit.js';
import { defineTools, kw, placeOnWall } from '../commands/index.js';
import { LP, devF } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { captionBox, drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { kitFurnUnits, openFurnDraw } from './furniture-drawings.js';
import {
  KM,
  kitBuild,
  kitDefaults,
  kitDraw,
  kitHardware,
  kitHooks,
  kitLayout,
  kitModelsReady,
  kitTopHoles,
  kitXF,
  openKitchen
} from './kitchen.js';

/** kinds: g — group (island / bar), cab — has cabinets, wall — placed against a wall */
const ISK = {
  island: {
    n: 'Остров прямоугольный',
    g: 'i',
    cab: true,
    L: 2400,
    D: 600,
    back: 'doors',
    backD: 350,
    seat: 'none',
    ov: 0,
    H: 900,
    equip: 'sink'
  },
  island_seat: {
    n: 'Остров со свесом под стулья',
    g: 'i',
    cab: true,
    L: 2400,
    D: 600,
    back: 'none',
    backD: 0,
    seat: 'back',
    ov: 350,
    H: 900,
    equip: 'hob'
  },
  island_2lvl: {
    n: 'Остров двухуровневый (рабочая + барная ступень)',
    g: 'i',
    cab: true,
    L: 2400,
    D: 600,
    back: 'none',
    backD: 150,
    seat: 'back',
    raised: true,
    barH: 1100,
    barOv: 300,
    H: 900,
    equip: 'sink'
  },
  island_table: {
    n: 'Остров-стол (переходит в обеденный стол)',
    g: 'i',
    cab: true,
    L: 1800,
    D: 600,
    back: 'doors',
    backD: 300,
    seat: 'table',
    table: true,
    tL: 1400,
    tW: 900,
    tH: 750,
    H: 900,
    equip: 'hob'
  },
  island_T: {
    n: 'Остров Т-образный (стойка поперёк торца)',
    g: 'i',
    cab: true,
    L: 2000,
    D: 600,
    back: 'doors',
    backD: 300,
    seat: 'T',
    tee: true,
    tL: 1800,
    tD: 500,
    tH: 900,
    H: 900,
    equip: 'sink'
  },
  island_L: {
    n: 'Остров Г-образный',
    g: 'i',
    cab: true,
    L: 2400,
    D: 600,
    back: 'none',
    backD: 0,
    seat: 'back',
    ov: 300,
    wing: true,
    wL: 1200,
    wD: 600,
    H: 900,
    equip: 'both'
  },
  island_round: {
    n: 'Остров с полукруглым барным торцом',
    g: 'i',
    cab: true,
    L: 2200,
    D: 600,
    back: 'doors',
    backD: 350,
    seat: 'round',
    roundEnd: true,
    H: 900,
    equip: 'sink'
  },
  island_wf: {
    n: 'Остров «водопад» (столешница до пола)',
    g: 'i',
    cab: true,
    L: 2600,
    D: 600,
    back: 'none',
    backD: 0,
    seat: 'back',
    ov: 350,
    wf: true,
    H: 900,
    equip: 'hob'
  },
  island_mobile: {
    n: 'Остров мобильный на ножках / колёсах',
    g: 'i',
    cab: true,
    L: 1200,
    D: 600,
    back: 'open',
    backD: 0,
    seat: 'none',
    mobile: true,
    H: 900,
    equip: 'none'
  },
  peninsula: {
    n: 'Полуостров (примыкает торцом к стене)',
    g: 'i',
    cab: true,
    wallEnd: true,
    L: 2000,
    D: 600,
    back: 'none',
    backD: 0,
    seat: 'back',
    ov: 350,
    H: 900,
    equip: 'none'
  },
  free: {
    n: 'Остров из модулей (своя сборка)',
    g: 'i',
    cab: true,
    free: true,
    L: 2400,
    D: 600,
    back: 'none',
    backD: 600,
    seat: 'back',
    ov: 0,
    H: 900,
    equip: 'sink'
  },
  bar_wall: {
    n: 'Барная стойка у стены (на кронштейнах)',
    g: 'b',
    wall: true,
    L: 1500,
    D: 350,
    H: 1050,
    support: 'brackets',
    seat: 'front'
  },
  bar_window: {
    n: 'Стойка-подоконник у окна',
    g: 'b',
    wall: true,
    L: 1600,
    D: 400,
    H: 950,
    support: 'brackets',
    seat: 'front'
  },
  bar_legs: {
    n: 'Барная стойка на опорах (трубы Ø50)',
    g: 'b',
    L: 1600,
    D: 450,
    H: 1100,
    support: 'pipes',
    seat: 'both'
  },
  bar_column: {
    n: 'Барная стойка на одной колонне',
    g: 'b',
    L: 1200,
    D: 600,
    H: 1100,
    support: 'column',
    seat: 'both'
  },
  bar_cab: {
    n: 'Барная стойка на тумбах (перегородка)',
    g: 'b',
    cab: true,
    L: 1800,
    D: 400,
    H: 1100,
    ov: 300,
    seat: 'back',
    back: 'none',
    backD: 0,
    equip: 'none'
  },
  bar_corner: {
    n: 'Барная стойка угловая (Г)',
    g: 'b',
    L: 1800,
    D: 450,
    L2: 1200,
    H: 1100,
    support: 'pipes',
    seat: 'out'
  },
  bar_arc: {
    n: 'Барная стойка дуговая (радиусная)',
    g: 'b',
    R: 1600,
    A: 75,
    D: 450,
    H: 1100,
    support: 'pipes',
    seat: 'out'
  },
  bar_pen: {
    n: 'Барная стойка от стены на одной опоре',
    g: 'b',
    wallEnd: true,
    L: 1500,
    D: 450,
    H: 1100,
    support: 'pipe1',
    seat: 'both'
  }
};
const TOPMAT = {
  quartz: { n: 'Кварцевый агломерат', th: 20, slab: [3200, 1600], col: '#e7e4dd', maxOv: 300 },
  ceramic: { n: 'Керамика (спечённый камень)', th: 12, slab: [3200, 1600], col: '#d8d6d0', maxOv: 250 },
  acryl: { n: 'Акриловый камень', th: 12, slab: [3660, 760], col: '#efede8', maxOv: 250 },
  ldsp: { n: 'ЛДСП / HPL', th: 38, slab: [4100, 600], col: '#8b6a4c', maxOv: 250 },
  wood: { n: 'Массив дерева', th: 40, slab: [4000, 900], col: '#a37a52', maxOv: 300 },
  steel: { n: 'Нержавеющая сталь', th: 30, slab: [3000, 1000], col: '#b9bec4', maxOv: 250 }
};
const SUP = {
  brackets: 'скрытые кронштейны',
  pipes: 'опоры-трубы Ø50',
  pipe1: 'одна опора-труба Ø50 + крепление к стене',
  column: 'колонна Ø100 с фланцем',
  legs: 'ножки 60×60',
  panel: 'боковые панели'
};
const HOODS = {
  island: 'островная вытяжка (с потолка)',
  ceil: 'встроенная в потолок',
  vent: 'встроенная в варочную панель',
  down: 'выдвижная в столешнице (downdraft)',
  none: 'нет'
};
/** Ends of a free island: what closes each end of the cabinets. */
const ENDK = {
  none: 'ничего (торец корпуса)',
  panel: 'боковина 18 мм (цвет фасадов)',
  wf: '«водопад» из материала столешницы',
  shelf: 'открытые полки на торце',
  seat: 'свес под стулья на опорах'
};
const BACKS = { doors: 'шкафы с дверцами', drawers: 'ящики', open: 'открытые полки', none: 'нет (гладкая стенка)' };
/** seating height → recommended knee overhang (mm) and seat height */
function knee(h) {
  if (h <= 800) return { min: 300, rec: 400, seat: 460, n: 'стол' };
  if (h <= 980) return { min: 250, rec: 300, seat: 650, n: 'кухонная стойка' };
  return { min: 200, rec: 250, seat: 780, n: 'барная стойка' };
}

function icfg(e) {
  const K = ISK[e.kind] || ISK.island;
  const c = { ...K, topMat: 'quartz', rad: 0, stools: true, rail: false, hood: 'island', endOv: 0, ...(e.cfg || {}) };
  const tm = TOPMAT[c.topMat] || TOPMAT.quartz;
  c.th = +c.th || tm.th;
  c.topCol = c.topCol || tm.col;
  for (const k of [
    'L',
    'D',
    'H',
    'ov',
    'backD',
    'barH',
    'barOv',
    'tL',
    'tW',
    'tH',
    'tD',
    'wL',
    'wD',
    'L2',
    'R',
    'A',
    'rad',
    'endOv'
  ])
    if (c[k] != null) c[k] = +c[k];
  return c;
}
const kitOf = e => (e.kit != null ? byId(e.kit) : null) || S.ents.find(k => k.type === 'kitchen');
function defMods(e, c) {
  const L = c.L;
  const seq =
    c.equip === 'sink'
      ? [
          ['b_drawers', 600],
          ['b_sink', 800],
          ['b_dw', 600],
          ['b_drawers', 600]
        ]
      : c.equip === 'hob'
        ? [
            ['b_drawers', 600],
            ['b_hob', 900],
            ['b_drawers', 600],
            ['b_door', 600]
          ]
        : c.equip === 'both'
          ? [
              ['b_sink', 800],
              ['b_dw', 600],
              ['b_drawers', 400],
              ['b_hob', 900],
              ['b_drawers', 600]
            ]
          : [
              ['b_drawers', 600],
              ['b_door', 600],
              ['b_drawers', 600],
              ['b_door', 600]
            ];
  const out = [];
  let s = 0;
  for (const [k, w] of seq) {
    if (s + w > L + 1) continue;
    out.push({ kind: k, w });
    s += w;
  }
  let rest = Math.floor((L - s) / 50) * 50;
  while (rest >= 300) {
    const w = Math.min(600, rest);
    out.push({ kind: 'b_door', w });
    rest -= w;
  }
  if (rest >= 150) out.push({ kind: 'b_bottle', w: rest >= 200 ? 200 : 150 });
  return out;
}
function islandMods(e) {
  const c = icfg(e);
  return e.mods && e.mods.length ? e.mods : defMods(e, c);
}
/* local frame: x along the length, y across; the working side (cabinet fronts) faces −y */
const W2 = (e, x, y) => LP(e, x, y);
const wv = (e, x, y) => {
  const a = LP(e, 0, 0),
    b = LP(e, x, y);
  return P(b.x - a.x, b.y - a.y);
};
function arcPoly(cx, cy, r, a0, a1, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return out;
}
/** Modules of a free island by side: 0 — the working side, 1 — the back side. */
function freeMods(e) {
  if (!Array.isArray(e.mods))
    e.mods = defMods(e, { L: 2400, equip: 'sink' }).map((m, i) => ({ ...m, id: i + 1, run: 0 }));
  e.mods.forEach((m, i) => {
    if (m.id == null) m.id = i + 1;
    if (m.run == null) m.run = 0;
  });
  return [e.mods.filter(m => m.run === 0), e.mods.filter(m => m.run === 1)];
}
/** Width an end piece adds to the island. */
const endExt = (k, w) => (k === 'panel' ? 18 : k === 'wf' ? 40 : k === 'shelf' || k === 'seat' ? w : 0);
/**
 * A free island: cabinets on the working side and (optionally) on the back side, any ends, any overhangs —
 * assembled from kitchen modules (they can be taken apart into own parts in the constructor).
 */
function freeIsland(e, M, top, legsAt, edge) {
  const c = M.c;
  const [F, Bk] = freeMods(e);
  const sum = a => a.reduce((s, m) => s + +m.w, 0);
  const Lf = sum(F),
    Lb = sum(Bk);
  const L = Math.max(600, Lf, Lb);
  c.L = L;
  const D = c.D,
    th = c.th,
    H = c.H;
  const bD = Bk.length ? c.backD || 600 : 18;
  const endL = c.endL || 'none',
    endR = c.endR || 'none';
  const eW = +c.endW || 400;
  const x0 = -L / 2 - endExt(endL, eW),
    x1 = L / 2 + endExt(endR, eW);
  const ov = c.ov || 0;
  const y1 = bD + ov;
  top(
    [
      [x0, -D],
      [x1, -D],
      [x1, y1],
      [x0, y1]
    ],
    H - th
  );
  // the runs: the working side faces −y, the back side +y
  M.runs.push({ a: [-L / 2, 0], b: [L / 2, 0], n: [0, -1], depth: D, mods: F, front: true });
  if (Bk.length) M.runs.push({ a: [L / 2, 0], b: [-L / 2, 0], n: [0, 1], depth: bD, mods: Bk, back: true });
  else
    M.panels.push({
      poly: [
        [-L / 2, 0],
        [L / 2, 0],
        [L / 2, 18],
        [-L / 2, 18]
      ],
      z0: 0,
      z1: H - th,
      tag: 'Задняя панель острова (фасадная, 18 мм)',
      col: 'front'
    });
  if (ov >= 150) edge([x0, y1], [x1, y1], H, [0, 1]);
  // the ends
  M.endShelves = [];
  for (const [side, k] of [
    [-1, endL],
    [1, endR]
  ]) {
    const xa = side < 0 ? -L / 2 : L / 2;
    if (k === 'panel' || k === 'wf') {
      const t = k === 'panel' ? 18 : 40;
      const xx = side < 0 ? xa - t : xa;
      M.panels.push({
        poly: [
          [xx, -D],
          [xx + t, -D],
          [xx + t, k === 'wf' ? y1 : bD],
          [xx, k === 'wf' ? y1 : bD]
        ],
        z0: 0,
        z1: H - th,
        tag: k === 'panel' ? 'Боковина острова 18 мм' : 'Боковина «водопад» из материала столешницы',
        col: k === 'panel' ? 'front' : undefined
      });
    } else if (k === 'shelf') {
      const xa2 = side < 0 ? xa - eW : xa;
      M.endShelves.push({ x0: xa2, x1: xa2 + eW, y0: -D, y1: bD, outer: side < 0 ? xa2 : xa2 + eW - 18 });
    } else if (k === 'seat') {
      const xo = side < 0 ? xa - eW : xa + eW;
      legsAt(
        [
          [xo - side * 80, -D + 80],
          [xo - side * 80, y1 - 80]
        ],
        H - th
      );
      edge([xo, -D], [xo, y1], H, [side, 0]);
    }
  }
  // equipment on the top (sinks, hobs) for the hood and the checks
  let s = -L / 2;
  for (const m of F) {
    if (m.kind === 'b_sink' || m.kind === 'b_hob' || m.kind === 'b_dw')
      M.equip.push({ k: m.kind, x: s + m.w / 2, y: -D / 2 });
    s += +m.w;
  }
  s = L / 2;
  for (const m of Bk) {
    if (m.kind === 'b_sink' || m.kind === 'b_hob') M.equip.push({ k: m.kind, x: s - m.w / 2, y: bD / 2 });
    s -= +m.w;
  }
  return seatsAlong(M, c);
}
/** Stools along the seating edges. */
function seatsAlong(M, c) {
  if (c.stools)
    for (const ed of M.edges) {
      const Ls = Math.hypot(ed.b[0] - ed.a[0], ed.b[1] - ed.a[1]);
      const n = Math.floor(Ls / 600);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        M.seats.push({
          x: ed.a[0] + (ed.b[0] - ed.a[0]) * t + ed.out[0] * 120,
          y: ed.a[1] + (ed.b[1] - ed.a[1]) * t + ed.out[1] * 120,
          h: ed.h,
          ang: Math.atan2(ed.out[1], ed.out[0])
        });
      }
    }
  return M;
}
/** The free island as a kitchen for the kitchen constructor (the same modules and parameters, edited in place). */
function islandKit(e) {
  if (!e || e.type !== 'kisland') return null;
  if (e.kind !== 'free') return null;
  const M = islandModel(e),
    c = M.c;
  const K = kitOf(e);
  const kc = e.kcfg || (e.kcfg = { ...kitDefaults(), ...(K ? K.cfg : {}) });
  Object.assign(kc, {
    depth: c.D,
    top: c.th,
    baseH: c.H - (kc.legs || 100) - c.th,
    noTop: true,
    apron: 'none',
    ends: 'none',
    topCol: c.topCol
  });
  const L = c.L,
    bD = c.backD || 600;
  const runs = [
    { a: W2(e, -L / 2, 0), b: W2(e, L / 2, 0), n: nrm(wv(e, 0, -1)), depth: c.D },
    { a: W2(e, L / 2, 0), b: W2(e, -L / 2, 0), n: nrm(wv(e, 0, 1)), depth: bD }
  ];
  freeMods(e);
  return { type: 'kitchen', id: e.id, island: e.id, runs, mods: e.mods, cfg: kc };
}
kitHooks.islandKit = islandKit;
/** Geometry of the island in local coords: tops (polygons at heights), cabinet runs, panels, supports, seats. */
function islandModel(e) {
  const c = icfg(e);
  const M = { c, tops: [], runs: [], panels: [], legs: [], seats: [], edges: [], brackets: [], equip: [] };
  const { L, D, H, th } = c;
  const bD =
    c.cab && c.back !== 'none' && c.back !== 'open' ? c.backD || 0 : c.cab && c.back === 'open' ? c.backD || 0 : 0;
  const ov = c.ov || 0;
  const top = (poly, z, t = th, tag = 'Столешница') => M.tops.push({ poly, z, th: t, tag });
  const legsAt = (pts, z1, r = 25, kind = 'pipe') => pts.forEach(([x, y]) => M.legs.push({ x, y, z1, r, kind }));
  const edge = (a, b, h, out) => M.edges.push({ a, b, h, out });
  if (c.free) return freeIsland(e, M, top, legsAt, edge);
  if (c.g === 'i' || e.kind === 'bar_cab') {
    const cabH = H;
    const x0 = -L / 2 - (c.wf ? 40 : c.endOv || 0),
      x1 = L / 2 + (c.wf ? 40 : c.endOv || 0);
    const yb = bD + (c.seat === 'back' && !c.raised && !c.wing ? ov : 0);
    if (c.wing) {
      const wD = c.wD,
        wL = c.wL;
      top(
        [
          [x0, -D],
          [L / 2 + wD, -D],
          [L / 2 + wD, bD + wL],
          [L / 2, bD + wL],
          [L / 2, yb + ov],
          [x0, yb + ov]
        ],
        cabH - th
      );
      edge([x0, yb + ov], [L / 2, yb + ov], cabH, [0, 1]);
      M.runs.push({ a: [L / 2, bD + wL], b: [L / 2, -D + 0], n: [1, 0], depth: wD, mods: null, wing: true });
    } else if (c.roundEnd) {
      const w = D + yb,
        cy = (yb - D) / 2;
      const poly = [
        [x0, -D],
        [L / 2, -D],
        ...arcPoly(L / 2, cy, w / 2, -Math.PI / 2, Math.PI / 2, 20).slice(1, -1),
        [L / 2, yb],
        [x0, yb]
      ];
      top(poly, cabH - th);
      const R = w / 2;
      for (const a of [-55, 0, 55]) {
        const t = a * D2R;
        M.seats.push({ x: L / 2 + Math.cos(t) * (R + 120), y: cy + Math.sin(t) * (R + 120), h: cabH, ang: t });
      }
    } else
      top(
        [
          [x0, -D],
          [x1, -D],
          [x1, yb],
          [x0, yb]
        ],
        cabH - th
      );
    if (c.seat === 'back' && !c.raised && !c.wing) edge([x0, yb], [x1, yb], cabH, [0, 1]);
    if (c.raised) {
      const bh = c.barH,
        bo = c.barOv;
      M.panels.push({
        poly: [
          [x0, bD - 40],
          [x1, bD - 40],
          [x1, bD],
          [x0, bD]
        ],
        z0: cabH,
        z1: bh - th,
        tag: 'Экран барной ступени'
      });
      top(
        [
          [x0, bD - 120],
          [x1, bD - 120],
          [x1, bD + bo],
          [x0, bD + bo]
        ],
        bh - th,
        th,
        'Барная столешница'
      );
      edge([x0, bD + bo], [x1, bD + bo], bh, [0, 1]);
    }
    if (c.wf)
      for (const x of [x0, x1 - 40])
        M.panels.push({
          poly: [
            [x, -D],
            [x + 40, -D],
            [x + 40, yb],
            [x, yb]
          ],
          z0: 0,
          z1: cabH - th,
          tag: 'Боковина «водопад» из материала столешницы'
        });
    if (c.table) {
      const ym = (bD - D) / 2;
      const tx0 = L / 2,
        tx1 = L / 2 + c.tL;
      top(
        [
          [tx0, ym - c.tW / 2],
          [tx1, ym - c.tW / 2],
          [tx1, ym + c.tW / 2],
          [tx0, ym + c.tW / 2]
        ],
        c.tH - th,
        th,
        'Столешница-стол'
      );
      legsAt(
        [
          [tx1 - 80, ym - c.tW / 2 + 80],
          [tx1 - 80, ym + c.tW / 2 - 80]
        ],
        c.tH - th,
        30,
        'leg'
      );
      edge([tx0 + 100, ym - c.tW / 2], [tx1, ym - c.tW / 2], c.tH, [0, -1]);
      edge([tx0 + 100, ym + c.tW / 2], [tx1, ym + c.tW / 2], c.tH, [0, 1]);
      edge([tx1, ym - c.tW / 2], [tx1, ym + c.tW / 2], c.tH, [1, 0]);
    }
    if (c.tee) {
      const ym = (bD - D) / 2;
      const tx0 = L / 2,
        tx1 = L / 2 + c.tD;
      top(
        [
          [tx0, ym - c.tL / 2],
          [tx1, ym - c.tL / 2],
          [tx1, ym + c.tL / 2],
          [tx0, ym + c.tL / 2]
        ],
        c.tH - th,
        th,
        'Стойка поперечная'
      );
      legsAt(
        [
          [tx1 - 80, ym - c.tL / 2 + 80],
          [tx1 - 80, ym + c.tL / 2 - 80]
        ],
        c.tH - th
      );
      edge([tx1, ym - c.tL / 2], [tx1, ym + c.tL / 2], c.tH, [1, 0]);
    }
    if (c.cab) {
      M.runs.unshift({ a: [-L / 2, 0], b: [L / 2, 0], n: [0, -1], depth: D, mods: islandMods(e), front: true });
      if (bD > 0 && c.back !== 'none' && c.back !== 'open')
        M.runs.push({
          a: [L / 2, 0],
          b: [-L / 2, 0],
          n: [0, 1],
          depth: bD,
          mods: Array.from({ length: Math.max(1, Math.round(L / 600)) }, () => ({
            kind: c.back === 'drawers' ? 'b_drawers' : 'b_door',
            w: Math.floor(L / Math.max(1, Math.round(L / 600)))
          })),
          back: true
        });
      if (c.back === 'open') M.open = { y0: 0, y1: Math.max(300, bD || 300) };
    }
    if (c.mobile)
      legsAt(
        [
          [-L / 2 + 40, -D + 40],
          [L / 2 - 40, -D + 40],
          [-L / 2 + 40, (bD || 0) - 40],
          [L / 2 - 40, (bD || 0) - 40]
        ],
        150,
        30,
        'castor'
      );
    const mods = islandMods(e);
    let s = -L / 2;
    for (const m of mods) {
      if (m.kind === 'b_sink' || m.kind === 'b_hob' || m.kind === 'b_dw')
        M.equip.push({ k: m.kind, x: s + m.w / 2, y: -D / 2 });
      s += +m.w;
    }
  } else if (e.kind === 'bar_wall' || e.kind === 'bar_window') {
    top(
      [
        [-L / 2, 0],
        [L / 2, 0],
        [L / 2, D],
        [-L / 2, D]
      ],
      H - th
    );
    edge([-L / 2, D], [L / 2, D], H, [0, 1]);
    const n = Math.max(2, Math.ceil(L / 700) + 1);
    for (let i = 0; i < n; i++)
      M.brackets.push({ x: -L / 2 + 120 + ((L - 240) * i) / (n - 1), y0: 0, y1: D - 60, z: H - th });
  } else if (e.kind === 'bar_legs' || e.kind === 'bar_column' || e.kind === 'bar_pen') {
    const poly = [
      [-L / 2, -D / 2],
      [L / 2, -D / 2],
      [L / 2, D / 2],
      [-L / 2, D / 2]
    ];
    top(poly, H - th);
    if (e.kind === 'bar_legs')
      legsAt(
        [
          [-L / 2 + 150, 0],
          [L / 2 - 150, 0]
        ],
        H - th
      );
    else if (e.kind === 'bar_pen') {
      legsAt([[L / 2 - 150, 0]], H - th);
      M.brackets.push({ x: -L / 2 + 30, y0: -D / 2 + 60, y1: D / 2 - 60, z: H - th, wallEnd: true });
    } else legsAt([[0, 0]], H - th, 50, 'column');
    edge([-L / 2 + (e.kind === 'bar_pen' ? 300 : 0), -D / 2], [L / 2, -D / 2], H, [0, -1]);
    edge([-L / 2 + (e.kind === 'bar_pen' ? 300 : 0), D / 2], [L / 2, D / 2], H, [0, 1]);
  } else if (e.kind === 'bar_corner') {
    const L2 = c.L2;
    top(
      [
        [-L / 2, -D / 2],
        [L / 2, -D / 2],
        [L / 2, D / 2 + L2],
        [L / 2 - D, D / 2 + L2],
        [L / 2 - D, D / 2],
        [-L / 2, D / 2]
      ],
      H - th
    );
    legsAt(
      [
        [-L / 2 + 150, 0],
        [L / 2 - D / 2, D / 2 + L2 - 150],
        [L / 2 - D / 2, 0]
      ],
      H - th
    );
    edge([-L / 2, -D / 2], [L / 2, -D / 2], H, [0, -1]);
    edge([L / 2, -D / 2], [L / 2, D / 2 + L2], H, [1, 0]);
  } else if (e.kind === 'bar_arc') {
    const R = c.R,
      A = (c.A || 75) * D2R,
      a0 = -Math.PI / 2 - A / 2,
      a1 = -Math.PI / 2 + A / 2;
    const outer = arcPoly(0, R, R + D / 2, a0, a1, 28),
      inner = arcPoly(0, R, R - D / 2, a1, a0, 28);
    top([...outer, ...inner], H - th);
    for (const t of [a0 + 0.08, (a0 + a1) / 2, a1 - 0.08]) legsAt([[Math.cos(t) * R, R + Math.sin(t) * R]], H - th);
    const n = Math.max(2, Math.floor(((R + D / 2) * A) / 600));
    for (let i = 0; i < n; i++) {
      const t = a0 + ((i + 0.5) / n) * (a1 - a0);
      M.seats.push({ x: Math.cos(t) * (R + D / 2 + 120), y: R + Math.sin(t) * (R + D / 2 + 120), h: H, ang: t });
    }
  }
  // seats along the seating edges
  if (c.stools)
    for (const ed of M.edges) {
      const Ls = Math.hypot(ed.b[0] - ed.a[0], ed.b[1] - ed.a[1]);
      const n = Math.floor(Ls / 600);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        M.seats.push({
          x: ed.a[0] + (ed.b[0] - ed.a[0]) * t + ed.out[0] * 120,
          y: ed.a[1] + (ed.b[1] - ed.a[1]) * t + ed.out[1] * 120,
          h: ed.h,
          ang: Math.atan2(ed.out[1], ed.out[0])
        });
      }
    }
  if (!c.stools) M.seats.length = 0;
  return M;
}
/** Overhang of a seating edge: distance from the edge to the nearest supporting body. */
function seatOverhangs(e, M) {
  const c = M.c;
  const r = [];
  for (const ed of M.edges) {
    let ovh;
    if (c.raised && ed.h === c.barH) ovh = c.barOv;
    else if (c.table && ed.h === c.tH) ovh = 350;
    else if (c.tee && ed.h === c.tH) ovh = c.tD - 120;
    else if (ISK[e.kind].g === 'b' && !c.cab) ovh = ISK[e.kind].wall ? c.D - 60 : c.D / 2;
    else ovh = c.ov || 0;
    r.push({ ed, ovh });
  }
  return r;
}
/** Footprint of the island in world coords (tops, cabinet bodies). */
function islandFoot(e) {
  const M = islandModel(e);
  return M.tops.map(t => t.poly.map(([x, y]) => W2(e, x, y)));
}
function rayHit(o, n, a, b) {
  const ex = b.x - a.x,
    ey = b.y - a.y;
  const den = n.x * ey - n.y * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - o.x) * ey - (a.y - o.y) * ex) / den,
    s = ((a.x - o.x) * n.y - (a.y - o.y) * n.x) / den;
  return t > 0 && s >= 0 && s <= 1 ? t : null;
}
function islandChecks(e) {
  const out = [];
  const M = islandModel(e),
    c = M.c;
  const foot = islandFoot(e);
  // aisles
  const obst = [];
  for (const w of query('wall')) {
    const pl = wallInfo(w).poly;
    for (let i = 0; i < pl.length; i++) obst.push({ a: pl[i], b: pl[(i + 1) % pl.length], n: 'стена' });
  }
  for (const k of S.ents)
    if (k.type === 'kitchen')
      for (const r of k.runs) {
        const u = nrm(sub(r.b, r.a)),
          n = r.n || P(-u.y, u.x);
        obst.push({ a: add(r.a, mul(n, k.cfg.depth)), b: add(r.b, mul(n, k.cfg.depth)), n: 'кухня' });
      }
  for (const o of S.ents)
    if (o.type === 'kisland' && o.id !== e.id)
      for (const pl of islandFoot(o))
        for (let i = 0; i < pl.length; i++) obst.push({ a: pl[i], b: pl[(i + 1) % pl.length], n: 'остров' });
  // aisles: rays from the free edges of the footprint along their outward normals
  let best = null;
  for (const pl of foot) {
    const ar = polyArea(pl);
    for (let i = 0; i < pl.length; i++) {
      const a = pl[i],
        b = pl[(i + 1) % pl.length];
      const L = dist(a, b);
      if (L < 150) continue;
      const u = nrm(sub(b, a));
      const n = ar > 0 ? P(u.y, -u.x) : P(-u.y, u.x);
      let edgeMin = Infinity,
        hit = null;
      for (const t of [0.15, 0.5, 0.85]) {
        const o = add(a, mul(sub(b, a), t));
        for (const ob of obst) {
          const h = rayHit(o, n, ob.a, ob.b);
          if (h != null && h < edgeMin) {
            edgeMin = h;
            hit = ob;
          }
        }
      }
      // an edge attached to a wall / kitchen is not an aisle
      if (edgeMin > 30 && edgeMin < Infinity && (!best || edgeMin < best.d)) best = { d: edgeMin, o: hit };
    }
  }
  if (best && best.d < 3000) {
    if (best.d < 900)
      out.push(['bad', `Проход ${fmt(Math.round(best.d))} мм до ближайшего (${best.o.n}) — меньше 900 мм.`]);
    else if (best.d < 1000)
      out.push([
        'warn',
        `Проход ${fmt(Math.round(best.d))} мм (${best.o.n}) — рекомендуется 1000–1200 мм, с ПММ напротив — 1200.`
      ]);
    else out.push(['info', `Минимальный проход ${fmt(Math.round(best.d))} мм (${best.o.n}).`]);
  }
  // knee space
  for (const { ed, ovh } of seatOverhangs(e, M)) {
    const K = knee(ed.h);
    if (ovh < K.min)
      out.push(['bad', `Свес ${fmt(ovh)} мм для высоты ${fmt(ed.h)} (${K.n}) — коленям мало, нужно ≥ ${K.rec} мм.`]);
    else if (ovh < K.rec) out.push(['warn', `Свес ${fmt(ovh)} мм для ${K.n} — рекомендуется ${K.rec} мм.`]);
  }
  const tm = TOPMAT[c.topMat] || TOPMAT.quartz;
  const maxOv = Math.max(0, ...seatOverhangs(e, M).map(x => x.ovh));
  if (c.g === 'i' && maxOv > tm.maxOv && !c.table && !c.tee)
    out.push([
      'warn',
      `Свес ${fmt(maxOv)} мм больше ${tm.maxOv} мм для «${tm.n}» — нужны скрытые кронштейны (стальная полоса) или опоры.`
    ]);
  // slab seams
  for (const t of M.tops) {
    const xs = t.poly.map(p => p[0]),
      ys = t.poly.map(p => p[1]);
    const a = Math.max(...xs) - Math.min(...xs),
      b = Math.max(...ys) - Math.min(...ys);
    const [SL, SW] = tm.slab;
    if (Math.max(a, b) > SL || Math.min(a, b) > SW)
      out.push(['info', `${t.tag} ${fmt(Math.round(a))}×${fmt(Math.round(b))} больше слэба ${SL}×${SW} — будет стык.`]);
  }
  // engineering under the island
  const inFoot = p => foot.some(pl => inPoly(p, pl));
  const hasSink = M.equip.some(q => q.k === 'b_sink'),
    hasHob = M.equip.some(q => q.k === 'b_hob'),
    hasDW = M.equip.some(q => q.k === 'b_dw');
  if (hasSink || hasDW) {
    const wet =
      queryAny('fix', f => f.kind === 'floorout' && inFoot(f.p)) || queryAny('pipe', p => p.pts.some(q => inFoot(q)));
    if (!wet)
      out.push([
        'bad',
        'Мойка/ПММ в острове: нет выводов воды и канализации из пола под островом (Выводы воды и канализации из пола).'
      ]);
    else out.push(['info', 'Канализация от острова идёт в стяжке — уклон ≥ 3 % до стояка, проверьте высоту пола.']);
  }
  if (c.cab && c.g === 'i') {
    const pw = queryAny('dev', d => inFoot(d.p));
    if (!pw)
      out.push([
        'bad',
        'Нет электровывода под островом: розетки острова, ПММ, варочная — вывод кабеля или лючок из пола.'
      ]);
  }
  if (hasHob) {
    if (c.hood === 'none')
      out.push(['warn', 'Варочная в острове без вытяжки — нужна островная вытяжка или downdraft.']);
    const h = M.equip.find(q => q.k === 'b_hob');
    if (h && Math.abs(h.x) > c.L / 2 - 300 - 300)
      out.push(['warn', 'Варочная ближе 300 мм к торцу острова — опасно для проходящих.']);
    if (M.edges.some(ed => ed.h === c.H && ed.out[1] > 0) && !c.raised && c.ov < 400)
      out.push([
        'warn',
        'Сидящие за свесом напротив варочной: брызги и жар — сделайте барную ступень или свес ≥ 400 мм.'
      ]);
  }
  if (e.kind === 'bar_window')
    out.push([
      'info',
      'Стойка-подоконник: верх не выше подоконника, от радиатора под окном — зазор 100 мм для конвекции.'
    ]);
  if (ISK[e.kind].wallEnd || ISK[e.kind].wall) {
    const p0 = ISK[e.kind].wall ? LP(e, 0, -5) : LP(e, -c.L / 2 - 5, 0);
    const near = queryAny('wall', w => inPoly(p0, wallInfo(w).poly)) || S.ents.some(k => k.type === 'kitchen');
    if (!near) out.push(['warn', 'Примыкание: торец/край не упирается в стену — проверьте установку.']);
  }
  out.push([
    'info',
    `Мест: ${M.seats.length}${M.seats.length ? ` (высота сиденья ≈ ${knee(M.seats[0].h).seat} мм)` : ''}.`
  ]);
  return out;
}

/** The cabinets of the island as one kitchen with a run per side (for the drawings): the free island itself, otherwise the virtual kitchens merged. */
function islandKitAll(e) {
  if (e.kind === 'free') return islandKit(e);
  const VK = virtKits(e);
  if (!VK.length) return null;
  const runs = [],
    mods = [];
  VK.forEach((k, i) => {
    runs.push({ ...k.runs[0], depth: k.cfg.depth });
    for (const m of k.mods) mods.push({ ...m, id: i * 100 + m.id, run: i });
  });
  return { type: 'kitchen', id: e.id, island: e.id, runs, mods, cfg: { ...VK[0].cfg } };
}
/* ---------- virtual kitchens for the cabinets ---------- */
function virtKits(e) {
  const M = islandModel(e),
    c = M.c;
  const K = kitOf(e);
  const base = { ...kitDefaults(), ...(K ? K.cfg : {}), ...(e.kind === 'free' && e.kcfg ? e.kcfg : {}) };
  const out = [];
  for (const r of M.runs) {
    if (!r.mods && !r.wing) continue;
    const mods = r.wing
      ? Array.from({ length: Math.max(1, Math.round(c.wL / 600)) }, () => ({
          kind: 'b_door',
          w: Math.floor((c.wL + c.D) / Math.max(1, Math.round(c.wL / 600)))
        }))
      : r.mods;
    const a = W2(e, ...r.a),
      b = W2(e, ...r.b);
    const n = nrm(wv(e, ...r.n));
    const cabH = c.H;
    out.push({
      type: 'kitchen',
      runs: [{ a, b, n }],
      mods: mods.map((m, i) => ({
        ...m,
        id: i + 1,
        run: 0,
        w: +m.w,
        hobT: c.hood === 'vent' && m.kind === 'b_hob' ? 'vent' : m.hobT
      })),
      cfg: {
        ...base,
        depth: r.depth,
        legs: c.mobile ? 150 : base.legs,
        baseH: cabH - (c.mobile ? 150 : base.legs) - c.th,
        top: c.th,
        noTop: true,
        ends: 'none',
        apron: 'none',
        topCol: c.topCol,
        hob: 'ind'
      }
    });
  }
  return out;
}

/* ---------- plan ---------- */
/**
 * The caption of an island or a bar on the plan: text, screen point, font, align, baseline (the draw and labelBox use it).
 * @param {object} e the island element
 * @param {object} M its model (islandModel(e))
 */
function islandCaption(e, M) {
  const c = M.c;
  return {
    t: `${ISK[e.kind].g === 'b' ? 'Стойка' : 'Остров'} h=${fmt(c.raised ? c.barH : c.H)}${M.seats.length ? ` · ${M.seats.length} ${plural(M.seats.length, 'место', 'места', 'мест')}` : ''}`,
    s: w2s(
      W2(
        e,
        0,
        M.tops[0] ? (Math.min(...M.tops[0].poly.map(p => p[1])) + Math.max(...M.tops[0].poly.map(p => p[1]))) / 2 : 0
      )
    ),
    font: '10px "IBM Plex Mono", monospace',
    align: 'center',
    base: 'alphabetic'
  };
}
function islandDraw(e, color, o, ghost) {
  const M = islandModel(e),
    c = M.c;
  const col = ghost ? C.ghost : o.sel ? C.sel : color || '#d8c7a8';
  ctx.save();
  for (const k of virtKits(e)) kitDraw(k, col, { ...o, sel: false }, ghost);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = o.hover ? 2 : 1.4;
  for (const t of M.tops) {
    pathPoly(t.poly.map(([x, y]) => W2(e, x, y)));
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (const p of M.panels) {
    pathPoly(p.poly.map(([x, y]) => W2(e, x, y)));
    ctx.stroke();
  }
  for (const l of M.legs) {
    const s = w2s(W2(e, l.x, l.y));
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(2, l.r * view.k), 0, TAU);
    ctx.stroke();
  }
  ctx.setLineDash([4, 4]);
  for (const b of M.brackets) {
    pathPoly([W2(e, b.x, b.y0), W2(e, b.x, b.y1)], false);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (!ghost)
    for (const s_ of M.seats) {
      const s = w2s(W2(e, s_.x, s_.y));
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(3, 190 * view.k), 0, TAU);
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  if (c.rail) {
    const s = w2s(W2(e, railX(e, M), railY(M)));
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(3, 25 * view.k), 0, TAU);
    ctx.fill();
  }
  if (!ghost && view.k > 0.04) {
    const k = islandCaption(e, M);
    ctx.font = k.font;
    ctx.textAlign = k.align;
    ctx.textBaseline = k.base;
    ctx.fillText(k.t, k.s.x, k.s.y);
  }
  ctx.restore();
}
const railX = (e, M) => (M.c.L ? M.c.L / 2 - 120 : 0);
const railY = M => {
  const t = M.tops[M.tops.length - 1];
  if (!t) return 0;
  const ys = t.poly.map(p => p[1]);
  return (Math.min(...ys) + Math.max(...ys)) / 2;
};

/* ---------- 3D ---------- */
function islandBuild(e) {
  const M = islandModel(e),
    c = M.c;
  const mb = MB();
  const VK = virtKits(e);
  for (const k of VK) kitBuild(k, mb);
  // sink cut-outs of the cabinets, in world coordinates
  const holes = [];
  for (const k of VK) {
    const KL = kitLayout(k);
    for (const it of KL.items) {
      const hs = kitTopHoles(k, it);
      const xf2 = kitXF(it.r);
      for (const h of hs) holes.push(h.map(([x, y]) => xf2(x, y, 0).slice(0, 2)));
    }
  }
  const xf = (x, y, z) => {
    const q = W2(e, x, y);
    return [q.x, q.y, z];
  };
  const tm = TOPMAT[c.topMat] || TOPMAT.quartz;
  for (const t of M.tops) {
    mb.tag(`${t.tag}: ${tm.n} ${c.th} мм`);
    const poly = t.poly.map(([x, y]) => {
      const q = W2(e, x, y);
      return [q.x, q.y];
    });
    const pp = poly.map(([x, y]) => P(x, y));
    const inside = holes.filter(h => h.every(([x, y]) => inPoly(P(x, y), pp)));
    if (inside.length) slabCut(mb, poly, inside, t.z, t.z + t.th, c.topCol);
    else {
      const area = polyArea(pp);
      slabXY(mb, area < 0 ? poly.slice().reverse() : poly, t.z, t.z + t.th, c.topCol);
    }
  }
  for (const p of M.panels) {
    mb.tag(p.tag);
    const poly = p.poly.map(([x, y]) => {
      const q = W2(e, x, y);
      return [q.x, q.y];
    });
    slabXY(
      mb,
      polyArea(poly.map(([x, y]) => P(x, y))) < 0 ? poly.slice().reverse() : poly,
      p.z0,
      p.z1,
      p.col === 'front' ? (e.kcfg && e.kcfg.fcol) || '#e7e2d8' : p.tag.includes('Экран') ? '#d8d0c2' : c.topCol
    );
  }
  for (const sh of M.endShelves || []) {
    mb.tag('Открытые полки на торце острова');
    const box = (xa, ya, xb, yb, z0, z1, col) => {
      const q = [xf(xa, ya, 0), xf(xb, ya, 0), xf(xb, yb, 0), xf(xa, yb, 0)].map(a => [a[0], a[1]]);
      slabXY(mb, polyArea(q.map(([x, y]) => P(x, y))) < 0 ? q.reverse() : q, z0, z1, col);
    };
    const fc = (e.kcfg && e.kcfg.ccol) || '#e7e2d8';
    for (const z of [100, (c.H - c.th) / 2 - 9, c.H - c.th - 18]) box(sh.x0, sh.y0, sh.x1, sh.y1, z, z + 18, fc);
    box(sh.outer, sh.y0, sh.outer + 18, sh.y1, 0, c.H - c.th, fc);
    box(sh.x0, sh.y0, sh.x1, sh.y0 + 18, 0, 100, '#3d4248');
  }
  if (M.open) {
    mb.tag('Открытые полки (задняя сторона)');
    const L = c.L,
      d = M.open.y1;
    for (const z of [150, 450, c.H - c.th - 18]) {
      const q = [xf(-L / 2, 0, z), xf(L / 2, 0, z), xf(L / 2, d, z), xf(-L / 2, d, z)].map(a => [a[0], a[1]]);
      slabXY(mb, polyArea(q.map(([x, y]) => P(x, y))) < 0 ? q.reverse() : q, z, z + 18, '#e7e2d8');
    }
    for (const x of [-L / 2, L / 2 - 18]) {
      const q = [xf(x, 0, 0), xf(x + 18, 0, 0), xf(x + 18, d, 0), xf(x, d, 0)].map(a => [a[0], a[1]]);
      slabXY(mb, polyArea(q.map(([x, y]) => P(x, y))) < 0 ? q.reverse() : q, 150, c.H - c.th, '#e7e2d8');
    }
  }
  mb.smooth(true);
  for (const l of M.legs) {
    const q = W2(e, l.x, l.y);
    mb.tag(
      l.kind === 'column'
        ? 'Колонна-опора Ø100'
        : l.kind === 'castor'
          ? 'Колёса с тормозом'
          : l.kind === 'leg'
            ? 'Ножки стола'
            : 'Опора-труба Ø50'
    );
    if (l.kind === 'castor') {
      mb.cyl(q.x, q.y, 0, 60, 30, '#3d4248', 16);
      mb.cyl(q.x, q.y, 60, 150, 20, '#9aa1a9', 12);
    } else if (l.kind === 'leg') mb.box(q.x - 30, q.y - 30, 0, q.x + 30, q.y + 30, l.z1, '#3d4248');
    else {
      mb.cyl(q.x, q.y, 0, 8, l.r * 1.8, '#9aa1a9', 24);
      mb.cyl(q.x, q.y, 0, l.z1, l.r, '#b9bec4', 20);
      mb.cyl(q.x, q.y, l.z1 - 6, l.z1, l.r * 1.8, '#9aa1a9', 24);
    }
  }
  mb.smooth(false);
  for (const b of M.brackets) {
    mb.tag(b.wallEnd ? 'Крепление к стене (уголок)' : 'Кронштейн скрытый');
    const quad = [xf(b.x - 15, b.y0, 0), xf(b.x + 15, b.y0, 0), xf(b.x + 15, b.y1, 0), xf(b.x - 15, b.y1, 0)].map(a => [
      a[0],
      a[1]
    ]);
    slabXY(mb, polyArea(quad.map(([x, y]) => P(x, y))) < 0 ? quad.reverse() : quad, b.z - 6, b.z, '#5d646c');
    const quad2 = [
      xf(b.x - 15, b.y0, 0),
      xf(b.x + 15, b.y0, 0),
      xf(b.x + 15, b.y0 + 8, 0),
      xf(b.x - 15, b.y0 + 8, 0)
    ].map(a => [a[0], a[1]]);
    slabXY(mb, polyArea(quad2.map(([x, y]) => P(x, y))) < 0 ? quad2.reverse() : quad2, b.z - 260, b.z, '#5d646c');
  }
  if (c.stools) {
    mb.smooth(true);
    for (const s_ of M.seats) {
      const q = W2(e, s_.x, s_.y),
        h = knee(s_.h).seat;
      mb.tag(h > 700 ? 'Барный стул' : h > 550 ? 'Полубарный стул' : 'Стул');
      mb.cyl(q.x, q.y, 0, 10, 200, '#3d4248', 24);
      mb.cyl(q.x, q.y, 10, h - 40, 22, '#3d4248', 14);
      if (h > 550)
        mb.sweep(
          arcPoly(0, 0, 170, 0, TAU, 24).map(([x, y]) => [q.x + x, q.y + y, h - 330]),
          8,
          '#3d4248',
          8
        );
      mb.cyl(q.x, q.y, h - 40, h, 190, '#6b5a48', 24);
    }
    mb.smooth(false);
  }
  if (c.rail) {
    const x = railX(e, M),
      y = railY(M);
    const q = W2(e, x, y),
      ceil = S.ceil || 2700;
    mb.tag('Барный рейлинг: труба Ø50 до потолка');
    mb.smooth(true);
    mb.cyl(q.x, q.y, 0, ceil, 25, '#c7ccd2', 20);
    mb.tag('Держатель бокалов');
    mb.sweep(
      arcPoly(0, 0, 160, 0, TAU, 24).map(([a, b]) => [q.x + a, q.y + b, ceil - 450]),
      6,
      '#c7ccd2',
      8
    );
    mb.smooth(false);
  }
  const hob = M.equip.find(q => q.k === 'b_hob');
  if (hob && c.hood === 'island') {
    const q = W2(e, hob.x, hob.y),
      ceil = S.ceil || 2700,
      z0 = c.H + 700;
    mb.tag('Островная вытяжка');
    const s = nrm(wv(e, 1, 0)),
      f = nrm(wv(e, 0, 1));
    const corner = (u, v) => [q.x + s.x * u + f.x * v, q.y + s.y * u + f.y * v];
    const quad = [corner(-450, -300), corner(450, -300), corner(450, 300), corner(-450, 300)];
    slabXY(mb, polyArea(quad.map(([x, y]) => P(x, y))) < 0 ? quad.reverse() : quad, z0, z0 + 60, '#c7ccd2');
    const ch = [corner(-160, -130), corner(160, -130), corner(160, 130), corner(-160, 130)];
    slabXY(mb, polyArea(ch.map(([x, y]) => P(x, y))) < 0 ? ch.reverse() : ch, z0 + 60, ceil, '#c7ccd2');
  }
  if (hob && c.hood === 'ceil') {
    const q = W2(e, hob.x, hob.y),
      ceil = S.ceil || 2700;
    mb.tag('Вытяжка встроенная в потолок');
    const s2 = nrm(wv(e, 1, 0)),
      f2 = nrm(wv(e, 0, 1));
    const corner = (u, v) => [q.x + s2.x * u + f2.x * v, q.y + s2.y * u + f2.y * v];
    const quad = [corner(-500, -300), corner(500, -300), corner(500, 300), corner(-500, 300)];
    slabXY(mb, polyArea(quad.map(([x, y]) => P(x, y))) < 0 ? quad.reverse() : quad, ceil - 30, ceil, '#c7ccd2');
  }
  if (hob && c.hood === 'down') {
    const q = W2(e, hob.x, hob.y + 280);
    mb.tag('Вытяжка downdraft в столешнице');
    mb.box(q.x - 400, q.y - 40, c.H - 400, q.x + 400, q.y + 40, c.H + 2, '#2b2f35');
  }
  return meshGroup(mb.meshes(), { edges: true });
}

XT.kisland = {
  /** The height of the worktop / the bar step / the table (`cfg.H`, `cfg.barH`, `cfg.tH`): not above the underside of the finished ceiling. */
  zLim: (e, k) =>
    e.p && (k === 'cfg.H' || k === 'cfg.barH' || k === 'cfg.tH')
      ? { hi: spanTop(e.p, { fin: true }), why: 'чистового потолка' }
      : null,
  layer: 'Кухня',
  prims: e => {
    const r = [];
    for (const pl of islandFoot(e))
      for (let i = 0; i < pl.length; i++) r.push({ t: 's', a: pl[i], b: pl[(i + 1) % pl.length] });
    return r;
  },
  dist: (e, p) => {
    const F = islandFoot(e);
    if (F.some(pl => inPoly(p, pl))) return -0.2;
    let m = Infinity;
    for (const pl of F)
      for (let i = 0; i < pl.length; i++) m = Math.min(m, dist(segPt(pl[i], pl[(i + 1) % pl.length], p), p));
    return m;
  },
  inside: (e, p) => islandFoot(e).some(pl => inPoly(p, pl)),
  surf: e => {
    const M = islandModel(e);
    return M.tops.map(t => ({ poly: t.poly.map(([x, y]) => W2(e, x, y)), top: (e.z || 0) + t.z + t.th }));
  },
  keys: e => [
    { p: e.p, k: 'ins' },
    ...islandFoot(e).flatMap(pl => pl.filter((_, i) => pl.length < 12 || i % 4 === 0).map(p => ({ p, k: 'end' })))
  ],
  sample: e => islandFoot(e).flat(),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        n.p = p;
      })
    },
    {
      p: LP(e, icfg(e).L ? icfg(e).L / 2 : 0, 0),
      apply: set((n, p) => {
        const c = icfg(n);
        if (!c.L) return;
        const a = LP(n, -c.L / 2, 0);
        const s = P(Math.cos(n.rot || 0), Math.sin(n.rot || 0));
        const L = Math.max(600, Math.round(((p.x - a.x) * s.x + (p.y - a.y) * s.y) / 50) * 50);
        n.cfg = { ...(n.cfg || {}), L };
        n.p = add(a, mul(s, L / 2));
        if (n.mods && n.mods.length) n.mods = null;
      })
    }
  ],
  draw: islandDraw,
  /** screen box of the caption «Остров h=…» / «Стойка h=…» (the lighting callouts keep off it); none when the plan does not draw it */
  labelBox: e => {
    if (!(view.k > 0.04)) return null;
    const k = islandCaption(e, islandModel(e));
    return captionBox(k.t, k.s, k.font, k.align, k.base);
  },
  k3: e => [icfg(e), islandMods(e), S.ceil, (kitOf(e) || {}).cfg, ...kitModelsReady()],
  build3: islandBuild,
  group: e => (ISK[e.kind] ? ISK[e.kind].n : 'Остров'),
  panel(e) {
    const c = icfg(e);
    const K = ISK[e.kind] || ISK.island;
    const M = islandModel(e);
    const g = (p, l, k, o) => [l, 'cfg.' + p, k, o];
    if (K.free) {
      const [F, Bk] = freeMods(e);
      const rowsF = [
        ['Вид', 'kind', 's', Object.entries(ISK).map(([k, v]) => [k, (v.g === 'b' ? 'Стойка: ' : 'Остров: ') + v.n])],
        g('D', 'Глубина шкафов рабочей стороны, мм', 'n'),
        g('backD', 'Глубина шкафов задней стороны, мм', 'n'),
        g('H', 'Высота столешницы, мм', 'n'),
        g('ov', 'Свес сзади (под колени), мм', 'n'),
        g('endL', 'Левый торец', 's', Object.entries(ENDK)),
        g('endR', 'Правый торец', 's', Object.entries(ENDK)),
        g('endW', 'Ширина полок / свеса на торце, мм', 'n'),
        g(
          'topMat',
          'Материал столешницы',
          's',
          Object.entries(TOPMAT).map(([k, v]) => [k, v.n])
        ),
        g('th', 'Толщина столешницы, мм', 'n'),
        g('topCol', 'Цвет столешницы', 'c'),
        ...(M.equip.some(q => q.k === 'b_hob') ? [g('hood', 'Вытяжка', 's', Object.entries(HOODS))] : []),
        g('stools', 'Стулья (показывать и считать)', 'b'),
        ['Поворот, °', 'rotd', 'n']
      ];
      const list = (a, side) =>
        a.length
          ? a.map(m => `${esc((KM[m.kind] || {}).n || m.kind)} ${m.w}${m.parts ? ' · свои детали' : ''}`).join('<br>')
          : `<span class="hint">${side ? 'нет — сзади гладкая панель' : 'нет модулей'}</span>`;
      return xGroups(e, [
        [
          'Остров из модулей',
          `${fmt(c.L)} × ${fmt(c.D + (Bk.length ? c.backD || 600 : 18) + (c.ov || 0))} мм`,
          xRows(e, rowsF)
        ],
        [
          'Модули',
          `${F.length} + ${Bk.length}`,
          cR('Рабочая сторона', list(F, 0)) +
            cR('Задняя сторона', list(Bk, 1)) +
            `<dt></dt><dd><button class="btn pri" data-ixa="kd">Конструктор острова…</button> <button class="btn" data-ixa="dw" title="Деталировка, раскрой, комплект и инструкция по сборке">Чертежи и сборка…</button></dd><dt></dt><dd class="hint">В конструкторе — модули обеих сторон из каталога кухни (техника, мойки, свои модули из деталей); торцы, свесы и столешница — здесь.</dd>`
        ],
        [
          'Проверки',
          '',
          islandChecks(e)
            .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
            .join('')
        ]
      ]);
    }
    const rows = [
      ['Вид', 'kind', 's', Object.entries(ISK).map(([k, v]) => [k, (v.g === 'b' ? 'Стойка: ' : 'Остров: ') + v.n])],
      ...(K.R ? [g('R', 'Радиус по оси, мм', 'n'), g('A', 'Угол дуги, °', 'n')] : [g('L', 'Длина, мм', 'n')]),
      g('D', K.cab ? 'Глубина шкафов рабочей стороны, мм' : 'Глубина столешницы, мм', 'n'),
      g('H', 'Высота столешницы, мм', 'n'),
      ...(K.cab
        ? [
            g('equip', 'Техника в острове', 's', [
              ['sink', 'мойка + ПММ'],
              ['hob', 'варочная'],
              ['both', 'мойка + ПММ + варочная'],
              ['none', 'только хранение']
            ])
          ]
        : []),
      ...(K.cab && e.kind !== 'bar_cab' && e.kind !== 'peninsula'
        ? [g('back', 'Задняя сторона', 's', Object.entries(BACKS)), g('backD', 'Глубина задних шкафов, мм', 'n')]
        : []),
      ...(K.ov != null || K.seat === 'back' ? [g('ov', 'Свес под колени, мм', 'n')] : []),
      ...(K.cab && e.kind !== 'bar_cab' ? [g('raised', 'Барная ступень', 'b')] : []),
      ...(c.raised ? [g('barH', 'Высота барной ступени, мм', 'n'), g('barOv', 'Свес барной ступени, мм', 'n')] : []),
      ...(K.table
        ? [g('tL', 'Длина стола, мм', 'n'), g('tW', 'Ширина стола, мм', 'n'), g('tH', 'Высота стола, мм', 'n')]
        : []),
      ...(K.tee
        ? [
            g('tL', 'Длина поперечной стойки, мм', 'n'),
            g('tD', 'Глубина поперечной стойки, мм', 'n'),
            g('tH', 'Высота поперечной стойки, мм', 'n')
          ]
        : []),
      ...(K.wing ? [g('wL', 'Длина крыла, мм', 'n'), g('wD', 'Глубина крыла, мм', 'n')] : []),
      ...(K.L2 ? [g('L2', 'Длина второго плеча, мм', 'n')] : []),
      ...(K.support ? [g('support', 'Опоры', 's', Object.entries(SUP))] : []),
      g(
        'topMat',
        'Материал столешницы',
        's',
        Object.entries(TOPMAT).map(([k, v]) => [k, v.n])
      ),
      g('th', 'Толщина столешницы, мм', 'n'),
      g('topCol', 'Цвет столешницы', 'c'),
      ...(K.cab && c.g === 'i'
        ? [g('wf', '«Водопад»: боковины из столешницы', 'b'), g('endOv', 'Свес торцов, мм', 'n')]
        : []),
      ...(M.equip.some(q => q.k === 'b_hob') ? [g('hood', 'Вытяжка', 's', Object.entries(HOODS))] : []),
      g('stools', 'Стулья (показывать и считать)', 'b'),
      g('rail', 'Барный рейлинг до потолка', 'b'),
      ['Поворот, °', 'rotd', 'n']
    ];
    const mods = islandMods(e);
    const modOpts = Object.entries(KM)
      .filter(([, v]) => v.row === 'low' && !v.tall && v.n)
      .map(([k, v]) => [k, v.n]);
    const mh = K.cab
      ? mods
          .map(
            (m, i) =>
              `<dt>${i + 1}</dt><dd style="display:flex;gap:4px"><select data-imk="${i}" aria-label="Модуль ${i + 1}">${modOpts.map(([k, n]) => `<option value="${k}" ${k === m.kind ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><input type="number" data-imw="${i}" value="${esc(m.w)}" style="width:70px" aria-label="Ширина модуля ${i + 1}"><button class="btn" data-ixa="del:${i}" aria-label="Удалить модуль">×</button></dd>`
          )
          .join('') +
        cR('Сумма', `${fmt(mods.reduce((a, m) => a + +m.w, 0))} из ${fmt(c.L)} мм`) +
        `<dt></dt><dd><button class="btn" data-ixa="add">+ Модуль</button> <button class="btn" data-ixa="auto">Заполнить автоматически</button> <button class="btn" data-ixa="dw" title="Деталировка, раскрой, комплект и инструкция по сборке">Чертежи и сборка…</button></dd><dt></dt><dd><button class="btn" data-ixa="free" title="Остров станет свободной сборкой: модули обеих сторон, торцы и свесы — по-своему, в конструкторе">Собрать по-своему (из модулей)…</button></dd>`
      : '';
    return xGroups(e, [
      [K.g === 'b' ? 'Барная стойка' : 'Остров', K.n, xRows(e, rows)],
      ...(K.cab ? [['Модули рабочей стороны', `${mods.length}`, mh]] : []),
      [
        'Проверки',
        '',
        islandChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'kind') {
      e.cfg = {};
      e.mods = null;
    }
    if (p === 'cfg.L' || p === 'cfg.equip') e.mods = null;
    if (p === 'cfg.topMat') {
      delete e.cfg.th;
      delete e.cfg.topCol;
    }
  },
  bind(root, e, after) {
    const mods = () => (e.mods && e.mods.length ? e.mods : (e.mods = islandMods(e).map(m => ({ ...m }))));
    root.querySelectorAll('[data-imk]').forEach(
      s =>
        (s.onchange = () => {
          pushUndo();
          mods()[+s.dataset.imk].kind = s.value;
          after();
        })
    );
    root.querySelectorAll('[data-imw]').forEach(
      s =>
        (s.onchange = () => {
          pushUndo();
          mods()[+s.dataset.imw].w = +s.value || 600;
          after();
        })
    );
    root.querySelectorAll('[data-ixa]').forEach(
      b =>
        (b.onclick = () => {
          pushUndo();
          const a = b.dataset.ixa;
          if (a === 'kd') {
            openKitchen(e.id);
            return;
          }
          if (a === 'dw') {
            openFurnDraw('kitchen', e.id);
            return;
          }
          if (a === 'free') {
            const c0 = icfg(e);
            const M0 = islandModel(e);
            const F0 = (M0.runs.find(r => r.front) || {}).mods || islandMods(e);
            const B0 = (M0.runs.find(r => r.back) || {}).mods || [];
            e.mods = [...F0.map(m => ({ ...m, run: 0 })), ...B0.map(m => ({ ...m, run: 1 }))].map((m, i) => ({
              ...m,
              id: i + 1
            }));
            e.cfg = {
              D: c0.D,
              backD: c0.backD || 600,
              H: c0.H,
              ov: c0.ov || 0,
              topMat: c0.topMat,
              hood: c0.hood,
              endL: c0.wf ? 'wf' : 'panel',
              endR: c0.wf ? 'wf' : 'panel'
            };
            e.kind = 'free';
            after();
            setTimeout(() => openKitchen(e.id), 0);
            return;
          }
          if (a === 'add') mods().push({ kind: 'b_door', w: 600 });
          else if (a === 'auto') e.mods = null;
          else if (a.startsWith('del:')) mods().splice(+a.slice(4), 1);
          after();
        })
    );
  },
  fields: e => [],
  /** Drawing model for blocks/furniture/furniture-drawings: the modules of both sides as kitchen modules; without cabinets — `plan`, the geometry of the tops, panels and supports. */
  furn(e) {
    const K = islandKitAll(e);
    if (!K)
      return {
        units: [],
        title: `${(ISK[e.kind] || ISK.island).n} без шкафов`,
        hw: [],
        kit: null,
        plan: islandModel(e)
      };
    return {
      units: kitFurnUnits(K),
      title: `${(ISK[e.kind] || ISK.island).n}: ${K.mods.length} ${plural(K.mods.length, 'модуль', 'модуля', 'модулей')}`,
      hw: kitHardware(K).map(h => [h.n, h.q, h.u]),
      kit: K
    };
  },
  spec(e, put) {
    const M = islandModel(e),
      c = M.c;
    const S_ = 'Кухня: острова и стойки';
    const add_ = (k, o, q) =>
      put(S_, k, o, r => {
        r.q = Math.round((r.q + q) * 100) / 100;
        r.ids.push(e.id);
      });
    const tm = TOPMAT[c.topMat] || TOPMAT.quartz;
    let A = 0,
      per = 0;
    for (const t of M.tops) {
      A += Math.abs(polyArea(t.poly.map(([x, y]) => P(x, y)))) / 1e6;
      for (let i = 0; i < t.poly.length; i++) {
        const a = t.poly[i],
          b = t.poly[(i + 1) % t.poly.length];
        per += Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
      }
    }
    add_(
      'ist' + c.topMat + c.th,
      { name: `Столешница острова/стойки: ${tm.n} ${c.th} мм, м²`, u: 'м²' },
      Math.round(A * 100) / 100
    );
    add_('ise' + c.topMat, { name: `Обработка кромки столешницы (${tm.n}), м`, u: 'м' }, Math.round(per * 10) / 10);
    const cut = M.equip.filter(q => q.k === 'b_sink' || q.k === 'b_hob').length;
    if (cut) add_('iscut', { name: 'Вырез в столешнице под мойку / варочную', u: 'шт' }, cut);
    for (const p of M.panels) {
      const xs = p.poly.map(q => q[0]),
        ys = p.poly.map(q => q[1]);
      const a =
        ((Math.max(...xs) - Math.min(...xs)) * (p.z1 - p.z0) + (Math.max(...ys) - Math.min(...ys)) * (p.z1 - p.z0)) /
        1e6;
      add_('isp' + p.tag, { name: `${p.tag}, м²`, u: 'м²' }, Math.round(a * 100) / 100);
    }
    for (const r of M.runs) {
      if (!r.mods) continue;
      for (const m of r.mods)
        add_('ism' + m.kind + m.w, { name: `Модуль острова: ${(KM[m.kind] || {}).n || m.kind} ${m.w} мм`, u: 'шт' }, 1);
    }
    const legs = M.legs.filter(l => l.kind === 'pipe');
    if (legs.length) add_('isleg', { name: 'Опора барная труба Ø50 с фланцами, L до 1100', u: 'шт' }, legs.length);
    if (M.legs.some(l => l.kind === 'column'))
      add_('iscol', { name: 'Колонна-опора Ø100 с фланцем и плитой', u: 'шт' }, 1);
    if (M.legs.some(l => l.kind === 'leg'))
      add_('isleg2', { name: 'Ножка стола 60×60 (металл)', u: 'шт' }, M.legs.filter(l => l.kind === 'leg').length);
    if (M.legs.some(l => l.kind === 'castor'))
      add_('iscast', { name: 'Колесо мебельное с тормозом', u: 'шт' }, M.legs.filter(l => l.kind === 'castor').length);
    if (M.brackets.length) add_('isbr', { name: 'Кронштейн скрытый для столешницы', u: 'шт' }, M.brackets.length);
    const maxOv = Math.max(0, ...seatOverhangs(e, M).map(x => x.ovh));
    if (c.g === 'i' && maxOv > tm.maxOv)
      add_('isbr2', { name: 'Кронштейн-полоса под свес столешницы', u: 'шт' }, Math.max(2, Math.ceil(c.L / 600)));
    if (c.stools && M.seats.length)
      add_(
        'isst' + knee(M.seats[0].h).seat,
        {
          name: `Стул ${knee(M.seats[0].h).seat > 700 ? 'барный' : knee(M.seats[0].h).seat > 550 ? 'полубарный' : 'обеденный'} (сиденье ${knee(M.seats[0].h).seat} мм)`,
          u: 'шт'
        },
        M.seats.length
      );
    if (c.rail) add_('israil', { name: 'Барный рейлинг: труба Ø50 до потолка + держатель бокалов', u: 'компл' }, 1);
    const hob = M.equip.some(q => q.k === 'b_hob');
    if (hob && c.hood !== 'none')
      add_(
        'ishood' + c.hood,
        { name: c.hood === 'down' ? 'Вытяжка в столешницу (downdraft)' : 'Вытяжка островная', u: 'шт' },
        1
      );
  }
};

/* ---------- command: ОСТРОВ / СТОЙКА ---------- */
function nearestDir(p) {
  let best = null,
    bd = 4000;
  for (const k of S.ents)
    if (k.type === 'kitchen')
      for (const r of k.runs) {
        const d = dist(segPt(r.a, r.b, p), p);
        if (d < bd) {
          bd = d;
          best = { u: nrm(sub(r.b, r.a)), k, q: segPt(r.a, r.b, p) };
        }
      }
  if (best) return best;
  for (const w of query('wall')) {
    const d = dist(segPt(w.a, w.b, p), p);
    if (d < bd) {
      bd = d;
      best = { u: nrm(sub(w.b, w.a)) };
    }
  }
  return best;
}
function mkIsland(group) {
  const kinds = Object.keys(ISK).filter(k => !group || ISK[k].g === group);
  let kind = mkIsland.k && kinds.includes(mkIsland.k) ? mkIsland.k : kinds[0];
  let ins = null;
  const make = (p, rot) => {
    const K = ISK[kind];
    const n = { type: 'kisland', kind, p, rot, cfg: {}, mods: null };
    if (K.wall || K.wallEnd) {
      const pl = placeOnWall(p, 'wall');
      if (pl.host) {
        if (K.wall) {
          n.p = pl.p;
          n.rot = pl.rot;
        } else {
          const f = devF({ rot: pl.rot });
          n.rot = pl.rot - Math.PI / 2;
          n.p = add(pl.p, mul(f, (K.L || 1500) / 2));
        }
      }
    }
    const d = nearestDir(n.p);
    if (d && d.k) {
      n.kit = d.k.id;
      // the working side (local −y) faces the kitchen
      if (!K.wall && !K.wallEnd) {
        const toK = dist(LP(n, 0, -1000), d.q),
          away = dist(LP(n, 0, 1000), d.q);
        if (toK > away) n.rot += Math.PI;
      }
    }
    return n;
  };
  const keyOf = k => ISK[k].n.split(' ')[0] + (ISK[k].n.split(' ')[1] || '');
  return {
    name: 'kisland',
    base: () => (ins ? ins.p : null),
    prompt: () =>
      ins
        ? `${ISK[kind].n}: направление длины (Enter — вдоль ближайшей кухни/стены):`
        : `${ISK[kind].n} — центр${ISK[kind].wall || ISK[kind].wallEnd ? ' (у стены)' : ''} [${kinds.map((k, i) => i + 1).join('/')} — вид; ${kinds.map((k, i) => `${i + 1} ${ISK[k].n.split(' (')[0]}`).join(', ')}]:`,
    hasValue: () => !ins,
    onValue(v) {
      const k = kinds[Math.round(v) - 1];
      if (k) {
        kind = mkIsland.k = k;
        log(ISK[k].n);
      }
    },
    onInput(s) {
      const k = kinds.find(k => kw(s, k) || kw(s, keyOf(k)));
      if (k) {
        kind = mkIsland.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      const K = ISK[kind];
      if (!ins) {
        const d = nearestDir(p);
        ins = make(p, d ? Math.atan2(d.u.y, d.u.x) : 0);
        if (K.wall || K.wallEnd) {
          addEnt({ ...ins, layer: ensureLayer('Кухня') });
          return 'end';
        }
        return;
      }
      if (dist(p, ins.p) > 50) ins.rot = Math.atan2(p.y - ins.p.y, p.x - ins.p.x);
      addEnt({ ...ins, layer: ensureLayer('Кухня') });
      return 'end';
    },
    onEnter() {
      if (ins) addEnt({ ...ins, layer: ensureLayer('Кухня') });
      return 'end';
    },
    preview(cur) {
      if (!ins) {
        const d = nearestDir(cur);
        drawEnt(make(cur, d ? Math.atan2(d.u.y, d.u.x) : 0), 'ghost');
      } else
        drawEnt(
          { ...ins, rot: dist(cur, ins.p) > 50 ? Math.atan2(cur.y - ins.p.y, cur.x - ins.p.x) : ins.rot },
          'ghost'
        );
    }
  };
}
defineTools({
  island: {
    command: { t: 'ОСТРОВ', m: () => mkIsland('i'), a: ['остров', 'island', 'полуостров'] },
    title: 'Кухонный остров · ОСТРОВ',
    icon: '<rect x="3" y="7" width="14" height="6" rx="1"/><path d="M5 13v3M15 13v3M3 10h14"/>',
    help: 'Остров: вид — цифра из списка в строке команды, затем центр и направление. Модули рабочей стороны — кухонные; проверки проходов, выводов из пола и вытяжки.'
  },
  barcounter: {
    command: { t: 'СТОЙКА', m: () => mkIsland('b'), a: ['стойка', 'барная', 'бар', 'bar'] },
    title: 'Барная стойка · СТОЙКА',
    icon: '<path d="M3 7h14M5 7v10M15 7v10M8 17h4"/>',
    help: 'Барная стойка: у стены на кронштейнах, подоконник, на опорах, на колонне, на тумбах, угловая, дуговая, от стены на одной опоре; рейлинг до потолка — в свойствах.'
  }
});
