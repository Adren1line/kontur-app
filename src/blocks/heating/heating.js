/**
 * blocks/heating/heating
 *
 * Heating: radiators and convectors (steel panel, sectional aluminium / bimetal / cast iron, tubular, vertical
 * design, in-floor convectors with or without fan, low wall convectors, electric convectors) with output at the
 * system temperatures; room heat loss (exterior walls by their layers, windows, doors, floor / ceiling to the outside,
 * ventilation) and the heat balance of each room together with the underfloor heating; underfloor heating zones
 * (water pipe in a snake or a spiral, electric cable, heating mat, infrared film) of any shape, drawn as zones on
 * their own layer and shown in the network view as a heating pipe or as a cable.
 *
 * Project settings: S.x.heat = { ts, tr (radiators), uts, utr (underfloor), tOut, n (air changes), city }.
 */
import { S, ensureLayer, ovDraw, view, visible } from '../../core/document.js';
import { areaPickDist, closedSegs } from '../../core/entity-geometry.js';
import { C, ctx } from '../../core/env.js';
import {
  P,
  add,
  cross,
  dist,
  dot,
  fmtNum,
  inPoly,
  mid,
  mul,
  nrm,
  plural,
  polyArea,
  polyCentroid,
  sub
} from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { xInit } from '../../core/model-api.js';
import { query, queryFirst } from '../../core/query.js';
import { NV, XT } from '../../core/xt.js';
import {
  ALU_SYS,
  WSYS,
  byId,
  computeType,
  floorAt,
  floorZoneAt,
  hosted,
  lineX,
  lvCur,
  opArea,
  opInfo,
  roomAt,
  typeOf,
  wallInfo
} from '../building/index.js';
import { floorLo, spanTop } from '../building/slabs/z-limit.js';
import { defineTools, placeOnWall } from '../commands/index.js';
import { edgeGrips } from '../drafting/index.js';
import { COVER_MAT, coverCfg } from '../finishes/index.js';
import { LP, plen, portHooks, xfLocal } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { drawEnt, hexA, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { convBuild, convPorts, convReady } from './conv-model.js';
import { HOOKS, hkAvailable, hkBuild, hkLayout, hkOptions, hkReady, hkRows, hkScheme, hkTubes } from './rad-hookup.js';

/* ---------- climate and system ---------- */
export const HEAT_CITY = {
  msk: ['Москва', -25],
  spb: ['Санкт-Петербург', -24],
  ekb: ['Екатеринбург', -32],
  nsk: ['Новосибирск', -37],
  kzn: ['Казань', -31],
  krd: ['Краснодар', -16],
  sochi: ['Сочи', -3],
  ala: ['Алматы', -20],
  ast: ['Астана', -31],
  kzo: ['Кызылорда', -22],
  tash: ['Ташкент', -14],
  minsk: ['Минск', -24]
};
export function heatCfg() {
  const x = xInit();
  const h = x.heat || (x.heat = {});
  return {
    city: h.city || 'msk',
    tOut: h.tOut ?? (HEAT_CITY[h.city || 'msk'] || HEAT_CITY.msk)[1],
    ts: +h.ts || 75,
    tr: +h.tr || 65,
    uts: +h.uts || 45,
    utr: +h.utr || 35,
    n: h.n ?? 0.5
  };
}
/** Room temperature by its name (ГОСТ 30494 / СП 60 — допустимые значения для жилых помещений). */
function roomTin(z) {
  if (z.heat && z.heat.tin) return +z.heat.tin;
  const n = (z.name || '').toLowerCase();
  if (/с\/у|сануз|ванн|душ/.test(n)) return 25;
  if (/кухн/.test(n) && !/гостин/.test(n)) return 19;
  if (/коридор|холл|прихож|гардер/.test(n)) return 18;
  return 21;
}

/* ---------- radiators and convectors ---------- */
const RAD_Q = {
  // W per metre at ΔT 50 K (EN 442), steel panel radiators by type and height
  11: { 300: 520, 400: 660, 500: 820, 600: 950, 900: 1300 },
  21: { 300: 780, 400: 980, 500: 1200, 600: 1400, 900: 1900 },
  22: { 300: 980, 400: 1250, 500: 1500, 600: 1750, 900: 2400 },
  33: { 300: 1400, 400: 1800, 500: 2150, 600: 2500, 900: 3400 }
};
const SEC_Q = { alu: { 350: 140, 500: 190 }, bimet: { 350: 135, 500: 180 }, ci: { 300: 110, 500: 150 } }; // W per section at ΔT 70
export const RADK = {
  panel: { n: 'Стальной панельный', net: 'ot' },
  sect: { n: 'Секционный (алюминий / биметалл / чугун)', net: 'ot' },
  tube: { n: 'Трубчатый (Zehnder Charleston и т. п.)', net: 'ot' },
  vert: { n: 'Вертикальный дизайн-радиатор', net: 'ot' },
  conv: { n: 'Внутрипольный конвектор', net: 'ot', floor: true },
  wconv: { n: 'Настенный низкий конвектор', net: 'ot' },
  elconv: { n: 'Электроконвектор', net: 'el' }
};
export function radDefaults(kind = 'panel') {
  return {
    kind,
    type: '22',
    h: kind === 'wconv' ? 300 : kind === 'vert' ? 1800 : 500,
    L: 1000,
    sec: 8,
    axis: 500,
    mat: 'bimet',
    cols: 3,
    w: kind === 'conv' ? 230 : 450,
    d: 90,
    fan: false,
    P: 1000,
    conn: kind === 'panel' ? 'bottom' : 'side',
    hk: kind === 'panel' ? 'bu' : 'vw',
    dp: 16,
    byp: false,
    valve: 'thermo',
    col: '#f1f1ef'
  };
}
/** Geometry and output of a radiator / convector: { W (length along the wall), H, D, z0, Qn, dTn, n, name }. */
function radModel(e) {
  const c = { ...radDefaults(e.kind), ...(e.cfg || {}) };
  const k = e.kind;
  let W = +c.L,
    H = +c.h,
    D = 100,
    Qn = 0,
    dTn = 50,
    n = 1.3,
    name = '';
  if (k === 'panel') {
    const t = RAD_Q[c.type] ? c.type : '22';
    const hh = [300, 400, 500, 600, 900].reduce((a, v) => (Math.abs(v - H) < Math.abs(a - H) ? v : a), 500);
    H = hh;
    D = { 11: 63, 21: 80, 22: 100, 33: 155 }[t];
    Qn = (RAD_Q[t][hh] * W) / 1000;
    name = `Радиатор стальной панельный тип ${t} ${hh}×${W}`;
  } else if (k === 'sect') {
    const m = SEC_Q[c.mat] ? c.mat : 'bimet';
    const ax = m === 'ci' ? (+c.axis >= 400 ? 500 : 300) : +c.axis >= 425 ? 500 : 350;
    const sw = m === 'ci' ? 93 : 80;
    W = Math.max(1, Math.round(+c.sec)) * sw;
    H = ax + 80;
    D = m === 'ci' ? 100 : 85;
    Qn = SEC_Q[m][ax] * Math.max(1, Math.round(+c.sec));
    dTn = 70;
    name = `Радиатор ${m === 'alu' ? 'алюминиевый' : m === 'ci' ? 'чугунный' : 'биметаллический'} ${ax}, ${Math.round(+c.sec)} секц.`;
  } else if (k === 'tube') {
    const cols = Math.max(2, Math.min(6, Math.round(+c.cols)));
    W = Math.max(1, Math.round(+c.sec)) * 46;
    D = 25 + cols * 37;
    Qn = 0.045 * H * Math.pow(cols, 0.85) * Math.round(+c.sec);
    name = `Трубчатый радиатор ${cols}-колонный ${H} мм, ${Math.round(+c.sec)} секц.`;
  } else if (k === 'vert') {
    W = +c.w;
    H = Math.max(1200, H);
    D = c.type === '11' ? 60 : 100;
    Qn = ((W * H) / 1e6) * (c.type === '11' ? 850 : 1400);
    name = `Вертикальный радиатор ${c.type === '11' ? 'однорядный' : 'двухрядный'} ${H}×${W}`;
  } else if (k === 'conv') {
    D = +c.w;
    H = +c.d;
    Qn = ((0.0175 * +c.w * +c.d * W) / 1000) * (c.fan ? 2.4 : 1);
    n = 1.4;
    name = `Внутрипольный конвектор ${c.fan ? 'с вентилятором' : 'естественный'} ${c.w}×${c.d}×${W}`;
  } else if (k === 'wconv') {
    D = 110;
    Qn = (2.4 * H * W) / 1000;
    n = 1.4;
    name = `Настенный конвектор ${H}×${W}`;
  } else {
    W = Math.round(+c.P / 2.3 + 300);
    H = 400;
    D = 90;
    Qn = +c.P;
    n = 0;
    name = `Электроконвектор ${(+c.P / 1000).toFixed(1).replace('.', ',')} кВт`;
  }
  const z0 = k === 'conv' ? -H : e.z != null ? radHold(e, H, +e.z) : k === 'vert' ? 150 : k === 'wconv' ? 80 : 120;
  return { c, W, H, D, Qn, dTn, n, name, z0, el: k === 'elconv' };
}
/**
 * The typed bottom of a heater held inside its place: the top of the heater not above the top of the wall it hangs on (the slab over it), the bottom not under
 * the clean floor. A heater without a place (the catalogue preview) is not held.
 */
function radHold(e, H, z) {
  if (!e.p || !isFinite(z)) return z;
  return Math.min(spanTop(e.p, { host: e.host }) - H, Math.max(floorLo(e.p), z));
}
/** Output at the project temperatures and the room temperature. */
function radQ(e, tin = 20) {
  const M = radModel(e);
  if (M.el) return M.Qn;
  const H = heatCfg();
  const dT = (H.ts + H.tr) / 2 - tin;
  return dT > 0 ? M.Qn * Math.pow(dT / M.dTn, M.n) : 0;
}
function radPoly(e) {
  const M = radModel(e);
  const gap = M.c && e.kind === 'conv' ? 50 : 40;
  const y0 = e.kind === 'conv' ? 120 : gap,
    y1 = y0 + M.D;
  return [LP(e, -M.W / 2, y0), LP(e, M.W / 2, y0), LP(e, M.W / 2, y1), LP(e, -M.W / 2, y1)];
}
function radBuild(e, mb) {
  const M = radModel(e),
    c = M.c,
    k = e.kind;
  const W = M.W,
    H = M.H,
    D = M.D,
    z0 = M.z0;
  const y0 = k === 'conv' ? 120 : 40;
  const col = c.col || '#f1f1ef';
  const B = (x0, ya, za, x1, yb, zb, cl, op) => mb.box(x0, ya, za, x1, yb, zb, cl, op);
  mb.tag(M.name);
  if (k === 'panel') {
    const np = c.type === '33' ? 3 : c.type === '11' ? 1 : 2;
    const pt = 12;
    for (let i = 0; i < np; i++) {
      const ya = y0 + (i * (D - pt)) / Math.max(1, np - 1);
      B(-W / 2, ya, z0, W / 2, ya + pt, z0 + H, col);
      for (let x = -W / 2 + 25; x < W / 2; x += 33)
        B(x - 3, ya - 1.5, z0 + 20, x + 3, ya + pt + 1.5, z0 + H - 20, '#e4e4e0');
    }
    if (np > 1) {
      B(-W / 2, y0 + pt, z0 + H - 8, W / 2, y0 + D - pt, z0 + H, '#dededa');
      B(-W / 2, y0 + pt, z0 + 15, W / 2, y0 + D - pt, z0 + H - 15, '#d4d4d0');
    }
  } else if (k === 'sect') {
    const ns = Math.max(1, Math.round(+c.sec)),
      sw = W / ns;
    for (let i = 0; i < ns; i++) {
      const x0 = -W / 2 + i * sw + 2,
        x1 = x0 + sw - 4;
      mb.rbox(x0, y0, z0, x1, y0 + D, z0 + H, 18, c.mat === 'ci' ? '#d9d6cf' : col, 3);
    }
    B(-W / 2, y0 + D / 2 - 15, z0 + 30, W / 2, y0 + D / 2 + 15, z0 + 60, '#cfcfcb');
    B(-W / 2, y0 + D / 2 - 15, z0 + H - 60, W / 2, y0 + D / 2 + 15, z0 + H - 30, '#cfcfcb');
  } else if (k === 'tube' || k === 'vert') {
    const ns = k === 'tube' ? Math.max(1, Math.round(+c.sec)) : Math.max(3, Math.round(W / 46));
    const cols = k === 'tube' ? Math.max(2, Math.min(6, Math.round(+c.cols))) : c.type === '11' ? 1 : 2;
    mb.smooth(true);
    for (let i = 0; i < ns; i++) {
      const x = -W / 2 + (i + 0.5) * (W / ns);
      for (let q = 0; q < cols; q++) {
        const y = y0 + 12 + (q * (D - 24)) / Math.max(1, cols - 1);
        mb.cyl(x, y, z0 + 30, z0 + H - 30, 12.5, col, 10);
      }
    }
    mb.smooth(false);
    B(-W / 2, y0, z0, W / 2, y0 + D, z0 + 32, col);
    B(-W / 2, y0, z0 + H - 32, W / 2, y0 + D, z0 + H, col);
  } else if (k === 'conv') {
    // trench in the floor: the model of the library (Aquilo FMK) stretched to the size; until it is loaded, a box by the size
    if (!convBuild(mb, M, y0)) B(-W / 2, y0, -H, W / 2, y0 + D, 0, '#3a3f45');
    if (c.fan) {
      // no model of a convector with a fan yet: a dark box of the fan under the exchanger
      mb.tag('Вентилятор конвектора');
      B(-W / 2 + 40, y0 + 25, -H + 3, W / 2 - 260, y0 + D - 25, -H + 13, '#2b2f35');
    }
  } else if (k === 'wconv') {
    B(-W / 2, y0, z0, W / 2, y0 + D, z0 + H, col);
    for (let x = -W / 2 + 20; x < W / 2 - 15; x += 18)
      B(x, y0 + 10, z0 + H - 2, x + 9, y0 + D - 10, z0 + H + 0.5, '#6b6f74');
  } else {
    B(-W / 2, y0, z0, W / 2, y0 + D, z0 + H, '#f4f4f2');
    for (let x = -W / 2 + 30; x < W / 2 - 30; x += 16)
      B(x, y0 + 20, z0 + H - 1, x + 8, y0 + D - 15, z0 + H + 0.5, '#8a8f95');
    B(W / 2 - 70, y0 + D, z0 + H - 90, W / 2 - 20, y0 + D + 6, z0 + H - 40, '#3a3f45');
  }
  if (!M.el && k !== 'conv') {
    // TECE fittings from the model library replace the factory valves once the models are loaded
    const tece = hkBuild(e, M, mb);
    if (!tece) radValves(e, M, mb, y0);
    radBrackets(M, mb, y0);
  }
  if (k === 'panel') {
    // top grille and side covers of a panel radiator
    radPanelCovers(M, mb, y0);
  }
}
/** Factory (procedural) valves of a radiator: used while the models of the fittings are not loaded. */
function radValves(e, M, mb, y0) {
  const c = M.c,
    W = M.W,
    H = M.H,
    D = M.D,
    z0 = M.z0;
  {
    const xv = c.conn === 'bottom' ? W / 2 - 50 : W / 2 + 40;
    const zv = c.conn === 'bottom' ? z0 - 60 : z0 + H - 50;
    const yv = y0 + D / 2,
      CH = '#c9cdd1';
    mb.smooth(true);
    // valve body with a union nut, the thermostatic head with ribs and a scale
    mb.tag('Клапан термостатический');
    mb.cyl(xv, yv, zv, zv + 52, 12, CH, 24);
    mb.cyl(xv, yv, zv + 10, zv + 26, 15, CH, 6);
    mb.tube([xv, yv, zv + 12], [xv, 0, zv + 12], 10, CH, 20);
    if (c.conn !== 'bottom') mb.tube([xv, yv, zv + 12], [W / 2 - 4, yv, zv + 12], 10, CH, 20);
    else mb.tube([xv, yv, zv + 26], [xv, yv, z0 + 4], 10, CH, 20);
    if (c.valve === 'thermo') {
      mb.tag('Термоголовка');
      const prof = [
        [24, zv + 52],
        [26, zv + 60],
        [26, zv + 118],
        [24, zv + 128],
        [16, zv + 134],
        [0.1, zv + 135]
      ];
      for (let i = 0; i + 1 < prof.length; i++)
        mb.cyl(xv, yv, prof[i][1], prof[i + 1][1], prof[i][0], '#f4f8f4', 40, undefined, prof[i + 1][0]);
      mb.lod('n');
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        mb.box(
          xv + Math.cos(a) * 25.5 - 1.5,
          yv + Math.sin(a) * 25.5 - 1.5,
          zv + 70,
          xv + Math.cos(a) * 25.5 + 1.5,
          yv + Math.sin(a) * 25.5 + 1.5,
          zv + 112,
          '#e3e6e9'
        );
      }
      mb.box(xv - 1, yv - 26.6, zv + 120, xv + 1, yv - 25.8, zv + 126, '#c0392b');
      mb.lod('');
    } else {
      mb.tag('Колпачок клапана');
      mb.cyl(xv, yv, zv + 52, zv + 80, 14, CH, 24, undefined, 12);
    }
    mb.tag('Клапан запорный (обратка)');
    const xr = c.conn === 'bottom' ? W / 2 - 100 : -W / 2 - 40;
    mb.cyl(xr, yv, zv, zv + 50, 12, CH, 24);
    mb.cyl(xr, yv, zv + 10, zv + 26, 15, CH, 6);
    mb.cyl(xr, yv, zv + 50, zv + 66, 10, CH, 20, undefined, 8);
    if (c.conn !== 'bottom') mb.tube([xr, yv, zv + 12], [-W / 2 + 4, yv, zv + 12], 10, CH, 20);
    else mb.tube([xr, yv, zv + 26], [xr, yv, z0 + 4], 10, CH, 20);
    mb.lod('n');
    mb.cyl(xr, yv, zv + 66, zv + 68, 5, '#7d848c', 6);
    mb.lod('');
    mb.smooth(false);
  }
}
/** Wall brackets of a radiator. */
function radBrackets(M, mb, y0) {
  const W = M.W,
    H = M.H,
    z0 = M.z0;
  {
    mb.tag('Кронштейны');
    for (const x of W > 1600 ? [-W / 2 + 150, 0, W / 2 - 150] : [-W / 2 + 120, W / 2 - 120]) {
      mb.rbox(x - 22, 0, z0 + H - 110, x + 22, 4, z0 + H - 40, 2, '#a9adb0', 2);
      mb.rbox(x - 6, 0, z0 + H - 80, x + 6, y0 + 2, z0 + H - 64, 2, '#a9adb0', 2);
      mb.rbox(x - 10, y0 - 2, z0 + H - 92, x + 10, y0 + 2, z0 + H - 50, 2, '#a9adb0', 2);
      mb.lod('n');
      for (const zz of [z0 + H - 98, z0 + H - 52]) mb.tube([x, 4, zz], [x, 6, zz], 4, '#7d848c', 12);
      mb.lod('');
    }
  }
}
/** Top grille and side covers of a panel radiator. */
function radPanelCovers(M, mb, y0) {
  const c = M.c,
    W = M.W,
    H = M.H,
    D = M.D,
    z0 = M.z0,
    col = c.col || '#f1f1ef';
  {
    const np = c.type === '33' ? 3 : c.type === '11' ? 1 : 2;
    if (np > 1) {
      mb.tag('Верхняя решётка');
      mb.rbox(-W / 2, y0, z0 + H - 2, W / 2, y0 + D, z0 + H + 1.5, 1, col, 2);
      mb.lod('n');
      for (let x = -W / 2 + 18; x < W / 2 - 14; x += 14)
        mb.box(x, y0 + 8, z0 + H + 1.4, x + 7, y0 + D - 8, z0 + H + 1.8, '#9aa1a9');
      mb.lod('');
      mb.tag('Боковые панели');
      for (const sx of [-1, 1])
        mb.rbox(
          (sx * W) / 2 - (sx > 0 ? 2 : 0),
          y0,
          z0 + 6,
          (sx * W) / 2 + (sx > 0 ? 0 : 2),
          y0 + D,
          z0 + H - 4,
          1,
          col,
          2
        );
    }
  }
}

/* ---------- room heat loss ---------- */
const LAMBDA = {
  aer: 0.14,
  brick: 0.7,
  pgp: 0.35,
  block: 0.45,
  conc: 1.7,
  plas: 0.6,
  ins: 0.04,
  gkl: 0.21,
  wood: 0.15
};
/** Thermal transmittance of a wall type, W/(m²·K), by its layers. */
export function wallU(w) {
  const ct = computeType(typeOf(w));
  let R = 0.13 + 0.04;
  for (const l of ct.layers) {
    if (l.cls === 'air') R += 0.15;
    else
      R +=
        l.th /
        1000 /
        (LAMBDA[l.cls] || (/дерев|брус/i.test(l.m || '') ? 0.15 : /вата|утепл|ППС/i.test(l.m || '') ? 0.04 : 0.6));
  }
  return { U: 1 / R, R };
}
export function winU(o) {
  const c = o.cfg || {};
  if (c.kind === 'alu') {
    const sy = ALU_SYS[(c.alu || {}).sys] || {};
    return sy.cold ? 5.0 : 1.6;
  }
  const sy = WSYS.find(s => s.id === c.sys) || { ch: 5 };
  const g = String(c.glass || '');
  return (sy.ch >= 6 ? 1.0 : sy.ch >= 5 ? 1.2 : 1.4) * (/i|И/.test(g) ? 0.85 : 1) * (/^4-1[0-6]-4$/.test(g) ? 1.25 : 1);
}
/**
 * Heat loss of a room (floor zone): exterior walls (no room on the other side), windows and doors in them,
 * floor / ceiling to the outside, ventilation. Returns { Q, parts: [[name, W]], tin, A, V, sources, balance }.
 */
export function heatLoss(z) {
  const H = heatCfg(),
    tin = roomTin(z),
    dT = tin - H.tOut;
  const A = Math.abs(polyArea(z.pts)) / 1e6;
  const hR = (S.ceil || 2700) / 1000;
  const V = A * hR;
  const parts = [];
  const zones = query('floorz', e => e !== z && e.pts && e.pts.length > 2);
  let Qw = 0,
    Qo = 0,
    Aw = 0;
  for (const w of query('wall')) {
    if (!visible(w)) continue;
    const wi = wallInfo(w);
    // overlap of the wall face with the zone edges
    let L = 0,
      side = 0;
    for (let i = 0; i < z.pts.length; i++) {
      const a = z.pts[i],
        b = z.pts[(i + 1) % z.pts.length];
      const u = nrm(sub(b, a));
      if (Math.abs(cross(u, wi.u)) > 0.05) continue;
      const m = mid(a, b);
      const dn = dot(sub(m, w.a), wi.n);
      if (Math.abs(Math.abs(dn) - w.th / 2) > 60) continue;
      const t0 = dot(sub(a, w.a), wi.u),
        t1 = dot(sub(b, w.a), wi.u);
      const o = Math.min(Math.max(t0, t1), wi.L) - Math.max(Math.min(t0, t1), 0);
      if (o > 1) {
        L += o;
        side = Math.sign(dn);
      }
    }
    if (L < 100) continue;
    // exterior: no room on the other side of the wall
    const c = add(add(w.a, mul(wi.u, wi.L / 2)), mul(wi.n, -side * (w.th / 2 + 300)));
    if (zones.some(q => inPoly(c, q.pts))) continue;
    let Aop = 0;
    for (const o of hosted(w.id)) {
      const I = opInfo(o);
      if (!I) continue;
      const along = dot(sub(I.c, w.a), wi.u);
      const inside = z.pts.some((p, i) => {
        const q = z.pts[(i + 1) % z.pts.length];
        const t0 = dot(sub(p, w.a), wi.u),
          t1 = dot(sub(q, w.a), wi.u);
        return (
          along >= Math.min(t0, t1) - 10 &&
          along <= Math.max(t0, t1) + 10 &&
          Math.abs(Math.abs(dot(sub(mid(p, q), w.a), wi.n)) - w.th / 2) < 60
        );
      });
      if (!inside) continue;
      const Ao = opArea(o);
      Aop += Ao;
      const U = o.type === 'window' ? winU(o) : o.type === 'door' ? (o.cfg && o.cfg.mode === 'entry' ? 1.5 : 2.0) : 2.0;
      Qo += Ao * U * dT;
      Aw += Ao;
      parts.push([
        `${o.type === 'window' ? (o.cfg && o.cfg.kind === 'alu' ? 'Витраж' : 'Окно') : 'Дверь'} ${Math.round(o.w)}×${Math.round(o.h)}, U ${winU(o).toFixed(2).replace('.', ',')}`,
        Math.round(Ao * U * dT)
      ]);
    }
    const Awall = Math.max(0, (L / 1000) * hR - Aop);
    const { U } = wallU(w);
    const q = Awall * U * dT;
    Qw += q;
    parts.push([
      `Наружная стена ${Awall.toFixed(1).replace('.', ',')} м², U ${U.toFixed(2).replace('.', ',')}`,
      Math.round(q)
    ]);
  }
  const ht = z.heat || {};
  const fU = { ground: 0.3, unheated: 0.4 * 0.6, outside: 0.25 }[ht.floor] || 0,
    cU = { roof: 0.22, attic: 0.3 * 0.9 }[ht.ceil] || 0;
  if (fU) parts.push(['Пол к грунту / неотапливаемому', Math.round(A * fU * dT)]);
  if (cU) parts.push(['Потолок к кровле / чердаку', Math.round(A * cU * dT)]);
  // ventilation: air changes, kitchens and bathrooms not less than the exhaust norms (СП 54 / СП 60)
  const nm = (z.name || '').toLowerCase();
  const Lmin = /кухн/.test(nm) ? 60 : /с\/у|сануз|ванн/.test(nm) ? 25 : 0;
  const L_ = Math.max(V * (+ht.n || H.n), Lmin);
  const Qv = 0.34 * L_ * dT;
  parts.push([`Вентиляция ${Math.round(L_)} м³/ч`, Math.round(Qv)]);
  const corner = parts.filter(p => /Наружная стена/.test(p[0])).length > 1 ? 0.05 : 0;
  const Q = (Qw + Qo) * (1 + 0.1 + corner) + A * (fU + cU) * dT + Qv;
  if (corner) parts.push(['Добавка на угловое помещение 5 %', Math.round((Qw + Qo) * corner)]);
  parts.push(['Добавка на ориентацию / ветер 10 %', Math.round((Qw + Qo) * 0.1)]);
  // sources in the room: radiators, convectors, underfloor heating
  let rads = 0,
    ufh = 0;
  const srcs = [];
  for (const e of S.ents) {
    if (!visible(e)) continue;
    if (e.type === 'rad') {
      const p = e.kind === 'conv' ? LP(e, 0, 200) : LP(e, 0, 150);
      if (!inPoly(p, z.pts)) continue;
      const q = radQ(e, tin);
      rads += q;
      srcs.push([radModel(e).name, Math.round(q)]);
    }
    if (e.type === 'fix' && e.kind === 'towel' && e.p && inPoly(LP(e, 0, 120), z.pts)) {
      // towel rail: water on the hot-water circulation (≈ 65/55 °C) or electric
      const c = e.cfg || {};
      const Ar = ((+c.w || 500) * (+c.h || 800)) / 1e6;
      const q = c.kind === 'water' ? Ar * 900 * Math.pow(Math.max(0, 60 - tin) / 50, 1.3) : Ar * 800;
      rads += q;
      srcs.push([`Полотенцесушитель ${c.kind === 'water' ? 'водяной' : 'электрический'} ${c.w}×${c.h}`, Math.round(q)]);
    }
    if (e.type === 'ufh') {
      const a = polyOverlapArea(e.pts, z.pts) / 1e6;
      if (a < 0.05) continue;
      const q = ufhQ(e, z) * a * ufhActive(e);
      ufh += q;
      srcs.push([`Тёплый пол ${ufhK(e).n.toLowerCase()} ${a.toFixed(1).replace('.', ',')} м²`, Math.round(q)]);
    }
  }
  return {
    Q: Math.round(Q),
    parts,
    tin,
    dT,
    A,
    V,
    Aw,
    rads: Math.round(rads),
    ufh: Math.round(ufh),
    srcs,
    balance: Math.round(rads + ufh - Q)
  };
}
/** Overlap area of two polygons by sampling on a grid (mm²) — rooms and heating zones are simple shapes. */
function polyOverlapArea(a, b) {
  let x0 = 1e18,
    y0 = 1e18,
    x1 = -1e18,
    y1 = -1e18;
  for (const p of a) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const n = 40,
    sx = (x1 - x0) / n,
    sy = (y1 - y0) / n;
  let k = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p = P(x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy);
      if (inPoly(p, a) && inPoly(p, b)) k++;
    }
  return k * sx * sy;
}
export function heatPanel(z) {
  const L = heatLoss(z);
  const H = heatCfg();
  const ok = L.balance >= -0.05 * L.Q;
  return [
    'Тепло: потери и источники',
    `${L.Q} Вт · ${L.A ? Math.round(L.Q / L.A) : 0} Вт/м²`,
    xRows(z, [
      ['Температура в помещении, °C', 'heat.tin', 'n'],
      [
        'Пол граничит с',
        'heat.floor',
        's',
        [
          ['', 'отапливаемым помещением'],
          ['ground', 'грунтом (пол по грунту)'],
          ['unheated', 'неотапливаемым подвалом'],
          ['outside', 'улицей (над проездом)']
        ]
      ],
      [
        'Потолок граничит с',
        'heat.ceil',
        's',
        [
          ['', 'отапливаемым помещением'],
          ['roof', 'кровлей'],
          ['attic', 'холодным чердаком']
        ]
      ],
      ['Воздухообмен, 1/ч', 'heat.n', 'n', '0.1']
    ]) +
      cR('Расчётная t наружного воздуха', `${H.tOut} °C`) +
      L.parts.map(([n, q]) => cR(esc(n), q + ' Вт')).join('') +
      cR('<b>Теплопотери</b>', `<b>${L.Q} Вт</b>`) +
      (L.srcs.length ? L.srcs.map(([n, q]) => cR(esc(n), q + ' Вт')).join('') : cR('Отопительные приборы', 'нет')) +
      `<dt></dt><dd class="${ok ? '' : 'warn'}">${ok ? `Баланс +${L.balance} Вт — тепла хватает` : `Не хватает ${-L.balance} Вт — добавьте радиатор / конвектор или тёплый пол`} (радиаторы ${H.ts}/${H.tr} °C, тёплый пол ${H.uts}/${H.utr} °C)</dd>`
  ];
}

/* ---------- underfloor heating ---------- */
const UFHK = {
  water: { n: 'Водяной (труба PE-Xa 16×2)', net: 'ot', col: '#e0574f' },
  cable: { n: 'Электрический кабель в стяжке', net: 'el', col: '#c97cf0' },
  mat: { n: 'Нагревательный мат в плиточном клее', net: 'el', col: '#c97cf0' },
  film: { n: 'Инфракрасная плёнка под ламинат / доску', net: 'el', col: '#b08cf0' }
};
const ufhK = e => UFHK[e.kind] || UFHK.water;
function ufhCfg(e) {
  return {
    step: +e.step || (e.kind === 'water' ? 150 : 100),
    edge: e.edge ?? 100,
    lay: e.lay || 'spiral',
    P: +e.P || (e.kind === 'film' ? 150 : 150),
    active: e.active ?? 0.9
  };
}
const ufhActive = e => Math.max(0.3, Math.min(1, +ufhCfg(e).active || 0.9));
/** Covering on top of the heating zone (from the floor zone under its centre). */
function ufhCover(e) {
  const z = floorZoneAt(polyCentroid(e.pts));
  return z ? coverCfg(z).mat : 'stone';
}
/** Specific output, W/m² of the active area: water by the covering and the pipe step (limited by the floor temperature), electric — installed. */
function ufhQ(e, room) {
  const tin = room ? roomTin(room) : 21;
  const c = ufhCfg(e);
  if (e.kind !== 'water') return c.P * 0.95;
  const H = heatCfg();
  const K = { stone: 7, tile: 7, vinyl: 5.5, lam: 5, eng: 4.6, parquet: 4.2, carpet: 3.5 }[ufhCover(e)] || 6;
  const f = { 100: 1.12, 150: 1, 200: 0.88, 250: 0.78, 300: 0.7 }[
    [100, 150, 200, 250, 300].reduce((a, v) => (Math.abs(v - c.step) < Math.abs(a - c.step) ? v : a), 150)
  ];
  const wet = room && /с\/у|сануз|ванн/.test((room.name || '').toLowerCase());
  const qMax = 10.8 * ((wet ? 33 : 29) - tin);
  return Math.max(0, Math.min(K * f * ((H.uts + H.utr) / 2 - tin), qMax));
}
/** Inward offset of a simple polygon (edges moved by d, corners re-intersected). */
function polyInset(pts, d) {
  const n = pts.length;
  const ccw = polyArea(pts) > 0;
  const L = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const u = nrm(sub(b, a));
    const nn = ccw ? P(-u.y, u.x) : P(u.y, -u.x);
    return { p: add(a, mul(nn, d)), u };
  });
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = L[(i + n - 1) % n],
      B = L[i];
    const q = lineX(A.p, A.u, B.p, B.u);
    out.push(q || B.p);
  }
  return Math.abs(polyArea(out)) > 1e4 && polyArea(out) > 0 === ccw ? out : null;
}
/**
 * Pipe / cable path: snake (scanlines along the longest edge, alternating) or spiral (inset rings — supply and return
 * interleaved). Returns { runs: [[P…]], L (mm), loops }.
 */
function ufhPath(e) {
  const c = ufhCfg(e);
  const base = polyInset(e.pts, c.edge) || e.pts;
  const runs = [];
  if (e.kind === 'mat' || e.kind === 'film') {
    // mats / film: strips 500 / 800 mm wide laid along the longest edge
    const sw = e.kind === 'mat' ? 500 : 800;
    return { runs: ufhSnake(base, sw).map(r => r), L: (Math.abs(polyArea(base)) / 1e6) * 1000, strips: true, base };
  }
  if (c.lay === 'spiral' && e.kind === 'water') {
    let ring = base,
      k = 0;
    while (ring && k < 200) {
      runs.push([...ring, ring[0]]);
      ring = polyInset(ring, c.step);
      k++;
    }
  } else runs.push(...ufhSnake(base, c.step));
  let L = 0;
  for (const r of runs) for (let i = 1; i < r.length; i++) L += dist(r[i - 1], r[i]);
  const maxLoop = e.kind === 'water' ? 90000 : Infinity;
  return { runs, L, loops: e.kind === 'water' ? Math.max(1, Math.ceil((L + 2 * 6000) / maxLoop)) : 1, base };
}
function ufhSnake(poly, step) {
  // direction of the longest edge
  let ang = 0,
    best = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    if (dist(a, b) > best) {
      best = dist(a, b);
      ang = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }
  const ca = Math.cos(ang),
    sa = Math.sin(ang);
  const toF = p => [p.x * ca + p.y * sa, -p.x * sa + p.y * ca];
  const toW = (x, y) => P(x * ca - y * sa, x * sa + y * ca);
  const F = poly.map(toF);
  const y0 = Math.min(...F.map(q => q[1])),
    y1 = Math.max(...F.map(q => q[1]));
  const chains = [];
  for (let y = y0 + step / 2; y < y1; y += step) {
    const xs = [];
    for (let i = 0; i < F.length; i++) {
      const a = F[i],
        b = F[(i + 1) % F.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y))
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const iv = [xs[k], xs[k + 1]];
      if (iv[1] - iv[0] < step) continue;
      let ch = chains.find(c => c.y === y - step && c.iv[0] < iv[1] && c.iv[1] > iv[0] && !c.taken);
      if (ch) ch.taken = true;
      const nc = ch ? { pts: ch.pts, y, iv, dir: -ch.dir } : { pts: [], y, iv, dir: 1 };
      const [xa, xb] = nc.dir > 0 ? iv : [iv[1], iv[0]];
      nc.pts.push(toW(xa, y), toW(xb, y));
      chains.push(nc);
    }
    for (const c of chains) if (c.y < y) c.taken = true;
  }
  return [...new Set(chains.map(c => c.pts))].filter(r => r.length > 1);
}
function ufhDraw(e, col, o, ghost) {
  const K = ufhK(e);
  ctx.save();
  pathPoly(e.pts);
  ctx.fillStyle = hexA(K.col, ghost ? 0.04 : 0.07);
  ctx.fill();
  ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : K.col;
  ctx.lineWidth = o.hover ? 2 : 1.2;
  ctx.setLineDash([8, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (!ghost && (NV.on || o.sel || o.hover)) {
    const R = ufhPath(e);
    ctx.lineWidth = Math.max(1, Math.min(3, 16 * view.k));
    R.runs.forEach((r, i) => {
      ctx.strokeStyle = e.kind === 'water' ? (i % 2 ? '#5b8def' : '#e0574f') : K.col;
      if (R.strips) {
        ctx.globalAlpha = 0.5;
      }
      ctx.beginPath();
      r.forEach((p, k) => {
        const s = w2s(p);
        k ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }
  if (!ghost && view.k > 0.03) {
    const s = w2s(polyCentroid(e.pts));
    ovDraw('ufh', () => {
      ctx.fillStyle = K.col;
      ctx.font = '10.5px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      const c = ufhCfg(e);
      ctx.fillText(
        `Тёплый пол: ${K.n.split(' (')[0].toLowerCase()}${e.kind === 'water' ? `, шаг ${c.step}` : `, ${c.P} Вт/м²`}`,
        s.x,
        s.y
      );
    });
  }
  ctx.restore();
}
function ufhBuild(e, mb) {
  const R = ufhPath(e);
  const K = ufhK(e);
  const z = floorAt(polyCentroid(e.pts));
  const zz = e.kind === 'water' ? z.slabTop + 30 + 20 : z.ffl - 15;
  mb.tag(K.n);
  mb.smooth(true);
  R.runs.forEach((r, i) => {
    const col = e.kind === 'water' ? (i % 2 ? '#5b8def' : '#e0574f') : K.col;
    for (let k = 1; k < r.length; k++)
      if (R.strips)
        mb.obox([r[k - 1].x, r[k - 1].y, zz], [r[k].x, r[k].y, zz], e.kind === 'mat' ? 480 : 780, 3, col, 0.6);
      else mb.tube([r[k - 1].x, r[k - 1].y, zz], [r[k].x, r[k].y, zz], e.kind === 'water' ? 8 : 3.5, col, 6);
  });
  mb.smooth(false);
}
XT.ufh = {
  layer: 'Тёплый пол',
  net: e => ufhK(e).net,
  prims: e => closedSegs(e.pts),
  dist: (e, p) => areaPickDist(e.pts, p),
  inside: (e, p) => inPoly(p, e.pts),
  keys: e => [...e.pts.map(p => ({ p, k: 'end' })), ...closedSegs(e.pts).map(s => ({ p: mid(s.a, s.b), k: 'mid' }))],
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) =>
    e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })).concat(edgeGrips ? edgeGrips(e, set) : []),
  draw(e, color, o, ghost) {
    ufhDraw(e, color, o, ghost);
  },
  k3: e => [floorAt(polyCentroid(e.pts)).ffl, lvCur().top],
  build3(e) {
    const mb = MB();
    ufhBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Тёплый пол · ${ufhK(e).n}`,
  panel(e) {
    const c = ufhCfg(e),
      R = ufhPath(e);
    const A = Math.abs(polyArea(e.pts)) / 1e6;
    const room = floorZoneAt(polyCentroid(e.pts));
    const q = ufhQ(e, room);
    return xGroups(e, [
      [
        'Тёплый пол',
        `${fmtNum(A, 2)} м² · ${Math.round(q)} Вт/м²`,
        [
          ['Тип', 'kind', 's', Object.entries(UFHK).map(([k, v]) => [k, v.n])],
          ...(e.kind === 'water'
            ? [
                [
                  'Укладка',
                  'lay',
                  's',
                  [
                    ['spiral', 'улитка (бифилярная)'],
                    ['snake', 'змейка']
                  ]
                ],
                ['Шаг трубы, мм', 'step', 's', [100, 150, 200, 250, 300].map(v => [v, v])]
              ]
            : e.kind === 'cable'
              ? [
                  ['Шаг кабеля, мм', 'step', 's', [80, 100, 120, 150].map(v => [v, v])],
                  ['Мощность, Вт/м²', 'P', 'n']
                ]
              : [['Мощность, Вт/м²', 'P', 'n']]),
          ['Отступ от стен, мм', 'edge', 'n'],
          ['Доля активной площади (без мебели)', 'active', 'n', '0.05']
        ]
      ],
      [
        'Расчёт',
        '',
        cR('Площадь зоны', fmtNum(A, 2) + ' м²') +
          cR(
            e.kind === 'water' ? 'Длина трубы' : e.kind === 'cable' ? 'Длина кабеля' : 'Площадь мата / плёнки',
            e.kind === 'water' || e.kind === 'cable' ? fmtNum(R.L / 1000, 1) + ' м' : fmtNum(A, 2) + ' м²'
          ) +
          (e.kind === 'water'
            ? cR('Петель (до 90 м)', String(R.loops))
            : cR('Установленная мощность', Math.round(ufhCfg(e).P * A) + ' Вт')) +
          cR('Покрытие сверху', COVER_MAT[ufhCover(e)] ? COVER_MAT[ufhCover(e)].n : '—') +
          cR('Теплоотдача', `${Math.round(q)} Вт/м² · ${Math.round(q * A * ufhActive(e))} Вт`) +
          ufhChecks(e)
            .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
            .join('')
      ]
    ]);
  },
  fields: () => [],
  spec(e, put) {
    const R = ufhPath(e),
      A = Math.abs(polyArea(e.pts)) / 1e6,
      per = plen([...e.pts, e.pts[0]]) / 1000;
    const S_ = 'Отопление: тёплый пол';
    const P_ = (k, name, q, u) => {
      if (!q) return;
      put(S_, k, { name, u }, r => {
        r.q = Math.round((r.q + q) * 100) / 100;
        r.ids.push(e.id);
      });
    };
    if (e.kind === 'water') {
      P_(
        'pipe',
        'Труба PE-Xa 16×2 с антидиффузионным слоем (+ подводки к коллектору)',
        R.L / 1000 + R.loops * 2 * 6,
        'м'
      );
      P_('eps', 'Теплоизоляция ЭППС 30 мм / мат с бобышками', A * 1.05, 'м²');
      P_('damp', 'Демпферная лента по периметру', per, 'м');
      P_('clip', 'Скобы-гарпуны / фиксаторы трубы (2 на м)', Math.ceil((R.L / 1000) * 2), 'шт');
      P_('loops', 'Выходы коллектора с расходомером (петли)', R.loops, 'шт');
      P_('sleeve', 'Гильза защитная в деформационных швах и на выходе из стяжки', R.loops * 2, 'шт');
    } else if (e.kind === 'cable') {
      P_('cab', `Нагревательный кабель (двужильный), ${Math.round(ufhCfg(e).P * A)} Вт`, R.L / 1000, 'м');
      P_('tape', 'Монтажная лента для кабеля', Math.ceil(A * 1.5), 'м');
    } else P_(e.kind, `${ufhK(e).n}, ${ufhCfg(e).P} Вт/м²`, A, 'м²');
    if (e.kind !== 'water') {
      P_('thermo', 'Терморегулятор с датчиком температуры пола', 1, 'шт');
      P_('gofr', 'Гофротрубка для датчика пола', 1.5, 'м');
    }
  }
};
function ufhChecks(e) {
  const out = [];
  const z = floorZoneAt(polyCentroid(e.pts));
  const mat = ufhCover(e);
  const c = ufhCfg(e);
  if (!z) out.push(['warn', 'Тёплый пол вне зоны пола — не определить покрытие и пирог.']);
  if (e.kind === 'water' && z) {
    const L = z.layers || [];
    const scr = L.find(l => /screed|semidry/.test(l.k));
    if (!L.some(l => l.k === 'ufh' || l.k === 'insul'))
      out.push(['warn', 'Водяной тёплый пол: в пироге пола нет утеплителя / мата с бобышками под трубой.']);
    if (!scr) out.push(['bad', 'Водяной тёплый пол: нужна стяжка ≥ 45 мм над трубой (в пироге её нет).']);
  }
  if ((mat === 'parquet' || mat === 'eng') && e.kind !== 'water' && c.P > 150)
    out.push(['warn', `Под деревом мощность ${c.P} Вт/м² велика — не более 120–150 Вт/м², пол не выше 27 °C.`]);
  if (mat === 'parquet')
    out.push([
      'info',
      'Массивный паркет на тёплом полу: только стабильные породы (дуб, ясень), шлифованная фанера и клей для тёплого пола.'
    ]);
  if (e.kind === 'film' && !['lam', 'eng', 'vinyl', 'carpet'].includes(mat))
    out.push(['warn', 'ИК-плёнку кладут под ламинат / доску / линолеум, не под плитку на клей.']);
  if ((e.kind === 'mat' || e.kind === 'cable') && ['lam', 'eng', 'parquet'].includes(mat) && e.kind === 'mat')
    out.push(['info', 'Мат в плиточном клее рассчитан на плитку; под доской — кабель в стяжке или плёнка.']);
  const R = ufhPath(e);
  if (e.kind === 'water' && R.loops > 1)
    out.push([
      'info',
      `Длина трубы ${(R.L / 1000).toFixed(0)} м — разбить на ${R.loops} ${plural(R.loops, 'петлю', 'петли', 'петель')} по ≤ 90 м (одинаковой длины).`
    ]);
  // stationary furniture over the heating
  for (const f of S.ents)
    if (
      (f.type === 'kitchen' || f.type === 'casework' || (f.type === 'inst' && /bed|sofa/.test(f.asset || ''))) &&
      visible(f)
    ) {
      const pts = f.type === 'inst' ? [f.p] : XT[f.type] && XT[f.type].sample ? XT[f.type].sample(f) : [];
      if (pts.some(p => inPoly(p, e.pts))) {
        out.push([
          'warn',
          `Под стационарной мебелью (${f.type === 'kitchen' ? 'кухня' : f.type === 'casework' ? 'шкаф' : 'кровать / диван'}) тёплый пол не укладывают — вырежьте эту часть из зоны.`
        ]);
        break;
      }
    }
  return out;
}
function mkUfh() {
  const pts = [];
  let kind = mkUfh.k || 'water';
  return {
    name: 'ufh',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      pts.length
        ? 'Контур тёплого пола: следующая точка или Enter'
        : `Тёплый пол (${UFHK[kind].n}): щёлкните в помещении или первая точка контура [Вода/Кабель/Мат/Плёнка]:`,
    onInput(s) {
      const k = { вода: 'water', водяной: 'water', кабель: 'cable', мат: 'mat', пленка: 'film', плёнка: 'film' }[
        s.trim().toLowerCase()
      ];
      if (k) {
        kind = mkUfh.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!pts.length) {
        const r = roomAt(p);
        if (r && r.poly) {
          addEnt({ type: 'ufh', kind, pts: r.poly, layer: ensureLayer('Тёплый пол') });
          return 'end';
        }
      }
      pts.push(p);
    },
    onEnter() {
      if (pts.length > 2) addEnt({ type: 'ufh', kind, pts: pts.slice(), layer: ensureLayer('Тёплый пол') });
      return 'end';
    },
    preview(cur) {
      if (pts.length) drawEnt({ type: 'ufh', kind, pts: [...pts, cur] }, 'ghost');
    }
  };
}

/* ---------- radiator element ---------- */
/** Whether the radiator takes the TECE hook-up fittings (every device with pipes: not floor convectors, not electric ones). */
function hasHook(e) {
  const M = radModel(e);
  return !M.el && e.kind !== 'conv' && hkAvailable(e, M);
}
/** Rows of the radiator panel for the hook-up: scheme, pipe Ø of the mounting tubes, bypass. */
function hookRows(M) {
  const c = M.c,
    h = hkScheme(c);
  return [
    ['Схема подключения (TECE)', 'cfg.hk', 's', hkOptions(h.conn)],
    ...(hkTubes(c) ? [['Ø подводки, мм', 'cfg.dp', 's', [16, 20, 25].map(v => [v, v])]] : []),
    ...(HOOKS[h.k].arm === 'unit' ? [['Байпас (TECE 714901 / 714905)', 'cfg.byp', 'b']] : [])
  ];
}
/**
 * Connection points of the factory valves (no TECE hook-up for this device: sectional, tubular, vertical, low convector without the
 * models, an in-floor convector): local [x, y, z], direction and side, the same places where radValves draws the valve tails.
 */
function radFactoryT(e, M) {
  const c = M.c,
    W = M.W,
    H = M.H,
    z0 = M.z0;
  if (e.kind === 'conv') {
    // in-floor convector: the ends of the exchanger stubs of the model (on the axes of the openings of the end wall), out through the end
    const mp = convPorts(M, 120);
    if (mp) return mp;
    const y = 120 + M.D / 2;
    return [
      { p: [W / 2 - 60, y, z0 + 20], dir: [0, 0, -1], line: 0, n: 'Т1 подача (конвектор)' },
      { p: [W / 2 - 110, y, z0 + 20], dir: [0, 0, -1], line: 1, n: 'Т2 обратка (конвектор)' }
    ];
  }
  const xv = c.conn === 'bottom' ? W / 2 - 50 : W / 2 + 40,
    xr = c.conn === 'bottom' ? W / 2 - 100 : -W / 2 - 40,
    z = (c.conn === 'bottom' ? z0 - 60 : z0 + H - 50) + 12;
  return [
    { p: [xv, 0, z], dir: [0, -1, 0], line: 0, n: 'Т1 подача (клапан)' },
    { p: [xr, 0, z], dir: [0, -1, 0], line: 1, n: 'Т2 обратка (клапан)' }
  ];
}
/** Connection points T1 / T2 of the radiator in the plan format of the pipe command: [{ k, n, s, d, p, z, dir, inst, port }]. */
function radPorts(e) {
  const M = radModel(e);
  if (M.el) return [];
  const T = hasHook(e) ? hkLayout(e, M).T : radFactoryT(e, M);
  return T.map(t => {
    const w = LP(e, t.p[0], t.p[1]),
      d = LP(e, t.p[0] + t.dir[0], t.p[1] + t.dir[1]);
    return {
      k: t.line ? 'wret' : 'wsup',
      n: t.n,
      s: t.line ? 'otr' : 'ot',
      d: M.c.dp || 16,
      p: P(w.x, w.y),
      z: t.p[2],
      dir: [d.x - w.x, d.y - w.y, t.dir[2]],
      req: false,
      inst: e,
      port: true
    };
  });
}
/** Plan marks of the connection points T1 (red) and T2 (blue) of a radiator. */
function radDrawPorts(e) {
  for (const q of radPorts(e)) {
    const s = w2s(q.p);
    ctx.fillStyle = q.s === 'ot' ? '#d0453a' : '#3a6fd0';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, NV.on ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
portHooks.ext.push(() => S.ents.filter(e => e.type === 'rad' && visible(e)).flatMap(radPorts));
XT.rad = {
  /** The bottom (`z`) and the height (`cfg.h`) of a heater: the top not above the top of the wall, the bottom not under the clean floor (an in-floor convector is in the floor: no limit). */
  zLim: (e, k) => {
    if (e.kind === 'conv' || !e.p) return null;
    const top = spanTop(e.p, { host: e.host });
    if (k === 'z') return { lo: floorLo(e.p), hi: top - radModel(e).H, why: 'верха стены', whyLo: 'чистого пола' };
    if (k === 'cfg.h') return { hi: top - radModel(e).z0, why: 'верха стены' };
    return null;
  },
  /** Miniature of a row: the heater itself for its own row (the TECE valves, the brackets, the air vent are its parts). */
  specThumb: (e, row) => /^(Радиатор|Вертикальный радиатор|Внутрипольный конвектор|Конвектор)/.test(row.name || ''),
  layer: 'Отопление',
  name: e => 'Радиатор: ' + (RADK[e.kind] || RADK.panel).n.toLowerCase(),
  // an in-floor convector sits in a trough: it cuts the screed and the covering
  cut: (e, where) => (where === 'floor' && e.kind === 'conv' ? radPoly(e) : null),
  hosted: true,
  net: e => (RADK[e.kind] || RADK.panel).net,
  prims: e => closedSegs(radPoly(e)),
  dist: (e, p) => (inPoly(p, radPoly(e)) ? -0.3 : null),
  inside: (e, p) => inPoly(p, radPoly(e)),
  keys: e => [{ p: e.p, k: 'ins' }, ...radPorts(e).map(q => ({ p: q.p, k: 'end', z: q.z, dir: q.dir }))],
  sample: e => radPoly(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        const pl = placeOnWall(p, 'wall');
        if (pl.host && dist(pl.p, p) < 400) {
          n.p = pl.p;
          n.rot = pl.rot;
          n.host = pl.host;
        } else n.p = p;
      })
    }
  ],
  draw(e, color, o, ghost) {
    const M = radModel(e);
    const q = radPoly(e);
    ctx.save();
    ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : color;
    ctx.lineWidth = o.hover ? 1.8 : 1.1;
    pathPoly(q);
    if (!ghost) {
      ctx.fillStyle = hexA(M.el ? '#c97cf0' : '#d36ac9', 0.12);
      ctx.fill();
    }
    ctx.stroke();
    // section / grille marks
    ctx.lineWidth = 0.6;
    const n = Math.min(40, Math.max(3, Math.round(M.W / 80)));
    for (let i = 1; i < n; i++) {
      const x = -M.W / 2 + (i * M.W) / n;
      const a = LP(e, x, e.kind === 'conv' ? 120 : 40),
        b = LP(e, x, (e.kind === 'conv' ? 120 : 40) + M.D);
      pathPoly([a, b], false);
      ctx.stroke();
    }
    if (!ghost && view.k > 0.05)
      ovDraw('radq', () => {
        const s = w2s(LP(e, 0, (e.kind === 'conv' ? 120 : 40) + M.D + 140));
        ctx.fillStyle = ctx.strokeStyle;
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        const room = floorZoneAt(LP(e, 0, 300));
        ctx.fillText(`${Math.round(radQ(e, room ? roomTin(room) : 20))} Вт`, s.x, s.y);
      });
    if (!ghost && (NV.on || o.sel || o.hover || view.k > 0.12)) radDrawPorts(e);
    ctx.restore();
  },
  k3: e => [
    JSON.stringify(heatCfg()),
    hasHook(e) ? hkReady(e, radModel(e)) : '',
    e.kind === 'conv' ? convReady(radModel(e)) : '',
    radModel(e).z0
  ],
  build3(e) {
    const mb = MB(xfLocal(e));
    radBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => radModel(e).name,
  panel(e) {
    const M = radModel(e);
    if (!e.cfg) e.cfg = radDefaults(e.kind);
    const room = floorZoneAt(LP(e, 0, 300));
    const L = room ? heatLoss(room) : null;
    const q = radQ(e, room ? roomTin(room) : 20);
    const k = e.kind;
    const rows = [
      ['Тип прибора', 'kind', 's', Object.entries(RADK).map(([a, b]) => [a, b.n])],
      ...(k === 'panel'
        ? [
            [
              'Тип панели',
              'cfg.type',
              's',
              [
                ['11', '11'],
                ['21', '21'],
                ['22', '22'],
                ['33', '33']
              ]
            ],
            ['Высота, мм', 'cfg.h', 's', [300, 400, 500, 600, 900].map(v => [v, v])],
            [
              'Длина, мм',
              'cfg.L',
              's',
              [400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1400, 1600, 1800, 2000, 2300, 2600, 3000].map(v => [
                v,
                v
              ])
            ]
          ]
        : k === 'sect'
          ? [
              [
                'Материал',
                'cfg.mat',
                's',
                [
                  ['bimet', 'биметалл'],
                  ['alu', 'алюминий'],
                  ['ci', 'чугун']
                ]
              ],
              [
                'Межосевое, мм',
                'cfg.axis',
                's',
                [
                  [350, '350 (300 у чугуна)'],
                  [500, '500']
                ]
              ],
              ['Секций', 'cfg.sec', 'n', '1']
            ]
          : k === 'tube'
            ? [
                ['Колонн', 'cfg.cols', 's', [2, 3, 4, 5, 6].map(v => [v, v])],
                ['Высота, мм', 'cfg.h', 'n'],
                ['Секций', 'cfg.sec', 'n', '1']
              ]
            : k === 'vert'
              ? [
                  [
                    'Рядов',
                    'cfg.type',
                    's',
                    [
                      ['11', 'один'],
                      ['22', 'два']
                    ]
                  ],
                  ['Высота, мм', 'cfg.h', 's', [1200, 1500, 1800, 2000, 2200].map(v => [v, v])],
                  ['Ширина, мм', 'cfg.w', 's', [300, 350, 400, 450, 500, 600].map(v => [v, v])]
                ]
              : k === 'conv'
                ? [
                    ['Ширина, мм', 'cfg.w', 's', [180, 230, 280, 330, 380].map(v => [v, v])],
                    ['Глубина, мм', 'cfg.d', 's', [75, 90, 110, 125, 150].map(v => [v, v])],
                    ['Длина, мм', 'cfg.L', 'n'],
                    ['С вентилятором (12 В)', 'cfg.fan', 'b']
                  ]
                : k === 'wconv'
                  ? [
                      ['Высота, мм', 'cfg.h', 's', [200, 250, 300, 400].map(v => [v, v])],
                      ['Длина, мм', 'cfg.L', 'n']
                    ]
                  : [['Мощность, Вт', 'cfg.P', 's', [500, 750, 1000, 1500, 2000, 2500].map(v => [v, v])]]),
      ...(M.el || k === 'conv'
        ? []
        : [
            [
              'Подключение',
              'cfg.conn',
              's',
              [
                ['side', 'боковое'],
                ['bottom', 'нижнее'],
                ['diag', 'диагональное']
              ]
            ],
            [
              'Регулирование',
              'cfg.valve',
              's',
              [
                ['thermo', 'термоголовка'],
                ['manual', 'ручной клапан'],
                ['none', 'без']
              ]
            ],
            ...hookRows(M),
            ['Низ прибора от пола, мм', 'z', 'n'],
            ['Цвет', 'cfg.col', 'c', '#f1f1ef']
          ])
    ];
    return xGroups(e, [
      [radModel(e).name, `${Math.round(q)} Вт`, rows],
      [
        'Теплоотдача',
        '',
        cR('Номинальная', `${Math.round(M.Qn)} Вт при ΔT ${M.el ? '—' : M.dTn}`) +
          cR(
            'При температурах системы',
            `${Math.round(q)} Вт (${heatCfg().ts}/${heatCfg().tr}/${room ? roomTin(room) : 20} °C)`
          ) +
          (L
            ? cR('Помещение', `${esc(room.name || 'без имени')}: потери ${L.Q} Вт, источники ${L.rads + L.ufh} Вт`)
            : cR('Помещение', 'не найдено (нет зоны пола)')) +
          (L
            ? `<dt></dt><dd><button class="btn" data-xa="radfit">Подобрать по теплопотерям помещения</button></dd>`
            : '') +
          radChecks(e)
            .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
            .join('')
      ],
      [
        'Система отопления (проект)',
        '',
        cR(
          'Город / t наружная',
          `<select data-heat="city">${Object.entries(HEAT_CITY)
            .map(
              ([c, v]) =>
                `<option value="${c}" ${c === heatCfg().city ? 'selected' : ''}>${esc(v[0])} · ${esc(v[1])} °C</option>`
            )
            .join('')}</select>`
        ) +
          cR(
            'Подача / обратка радиаторов, °C',
            `<span class="pgpair"><input type="number" data-heat="ts" value="${heatCfg().ts}"> / <input type="number" data-heat="tr" value="${heatCfg().tr}"></span>`
          ) +
          cR(
            'Тёплый пол, °C',
            `<span class="pgpair"><input type="number" data-heat="uts" value="${heatCfg().uts}"> / <input type="number" data-heat="utr" value="${heatCfg().utr}"></span>`
          )
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'cfg.conn' && e.cfg) e.cfg.hk = hkScheme(e.cfg).k;
    if (p === 'kind') {
      const L = e.cfg && e.cfg.L;
      e.cfg = radDefaults(v);
      if (L && v !== 'conv') e.cfg.L = L;
    }
  },
  action(e, a) {
    if (a !== 'radfit') return;
    pushUndo();
    radFit(e);
    changed();
  },
  fields: () => [],
  spec(e, put) {
    const M = radModel(e),
      S_ = 'Отопление: приборы';
    const P_ = (k, name, q, u = 'шт') =>
      put(S_, k, { name, u }, r => {
        r.q += q;
        r.ids.push(e.id);
      });
    P_('r' + M.name, `${M.name}, ${Math.round(M.Qn)} Вт (ΔT ${M.el ? '—' : M.dTn})`, 1);
    if (!M.el && e.kind !== 'conv') {
      if (hasHook(e)) for (const r of hkRows(e, M)) P_('tece' + r.art, r.name, r.q);
      else {
        P_(
          'rv' + e.cfg.valve,
          e.cfg.valve === 'thermo' ? 'Клапан термостатический + термоголовка' : 'Клапан радиаторный ручной',
          1
        );
        P_('rl', 'Клапан запорно-настроечный на обратке', 1);
      }
      P_('rb', 'Кронштейны настенные (комплект)', 1);
      P_('rm', 'Воздухоотводчик (кран Маевского) + заглушка', 1);
    }
    if (e.kind === 'conv') {
      P_('cv', 'Подключение конвектора: термоклапан с сервоприводом + гибкая подводка', 1);
      if (e.cfg && e.cfg.fan) P_('cvt', 'Трансформатор 230/12 В и регулятор скорости вентилятора', 1);
    }
    if (M.el) P_('elt', 'Термостат электроконвектора / розетка 16 А', 1);
  }
};
/** Sizes the device to cover the heat loss of its room minus the other sources (devices in the room share it). */
export function radFit(e) {
  const room = floorZoneAt(LP(e, 0, 300));
  if (!room) return false;
  const L = heatLoss(room);
  const devs = S.ents.filter(
    r => r.type === 'rad' && visible(r) && inPoly(r.kind === 'conv' ? LP(r, 0, 200) : LP(r, 0, 150), room.pts)
  );
  const towels = L.rads - devs.reduce((a, r) => a + radQ(r, L.tin), 0);
  const share = Math.max(200, (L.Q - L.ufh - Math.max(0, towels)) / Math.max(1, devs.length));
  const c = (e.cfg = { ...radDefaults(e.kind), ...(e.cfg || {}) });
  const q1 = radQ({ ...e, cfg: { ...c, L: 1000, sec: 1 } }, L.tin);
  if (e.kind === 'sect' || e.kind === 'tube') c.sec = Math.max(3, Math.ceil(share / q1));
  else if (e.kind === 'vert')
    c.w = [300, 350, 400, 450, 500, 600].find(w => radQ({ ...e, cfg: { ...c, w } }, L.tin) >= share) || 600;
  else if (e.kind === 'elconv') c.P = [500, 750, 1000, 1500, 2000, 2500].find(P => P >= share) || 2500;
  else c.L = Math.min(3000, Math.max(400, Math.ceil(share / (q1 / 1000) / 100) * 100));
  return true;
}
function radChecks(e) {
  const out = [];
  const M = radModel(e);
  // under a window: radiator 50–75 % of the window width, centred
  if (e.host != null && e.kind !== 'conv') {
    const w = byId(e.host);
    if (w) {
      const wi = wallInfo(w);
      const t = dot(sub(e.p, w.a), wi.u);
      const win = queryFirst('window', o => Math.abs(o.t - t) < o.w / 2, hosted(w.id));
      if (win) {
        if (M.W < win.w * 0.5)
          out.push([
            'info',
            `Радиатор ${M.W} мм под окном ${win.w} мм — для защиты от холодного стекла лучше 50–75 % ширины окна.`
          ]);
        if (M.z0 + M.H > (win.sill || 0) - 50 && !(win.cfg && win.cfg.door && win.cfg.door.on))
          out.push([
            'warn',
            `Верх прибора ${Math.round(M.z0 + M.H)} мм выше подоконника ${win.sill} мм − 50 — тепло не проходит, уменьшите высоту.`
          ]);
        if (win.sill === 0 || (win.cfg && win.cfg.kind === 'alu'))
          out.push(['info', 'Окно в пол / витраж: лучше внутрипольный конвектор у стекла.']);
      }
    }
  }
  if (e.kind !== 'conv' && M.z0 < 60)
    out.push(['warn', `Низ прибора ${M.z0} мм — нужно ≥ 80–120 мм от пола для конвекции и уборки.`]);
  if (e.kind === 'conv') {
    const z = floorAt(e.p);
    const avail = z.ffl - z.slabTop;
    if (avail < M.H + 5)
      out.push([
        'bad',
        `Конвектор глубиной ${M.H} мм не помещается в пол: от плиты до чистого пола ${Math.round(avail)} мм.`
      ]);
  }
  return out;
}
function mkRad() {
  let kind = mkRad.k || 'panel';
  return {
    name: 'rad',
    prompt: () =>
      `Отопительный прибор (${RADK[kind].n}): место у стены — под окном встанет по центру [Панельный/Секционный/Трубчатый/Вертикальный/Конвектор/Настенный/Электро]:`,
    onInput(s) {
      const m = {
        панельный: 'panel',
        секционный: 'sect',
        трубчатый: 'tube',
        вертикальный: 'vert',
        конвектор: 'conv',
        настенный: 'wconv',
        электро: 'elconv'
      };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        kind = mkRad.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      const pl = placeOnWall(p, 'wall');
      if (!pl.host) {
        log('Укажите точку у стены', true);
        return;
      }
      const w = byId(pl.host),
        wi = wallInfo(w);
      let q = pl.p;
      const cfg = radDefaults(kind);
      const t = dot(sub(pl.p, w.a), wi.u);
      const win = queryFirst('window', o => Math.abs(o.t - t) < o.w / 2 + 200, hosted(w.id));
      if (win) {
        q = add(add(w.a, mul(wi.u, win.t)), sub(pl.p, add(w.a, mul(wi.u, t))));
        const ww = win.w * 0.7;
        cfg.L = Math.max(400, Math.round(ww / 100) * 100);
        cfg.sec = Math.max(4, Math.round(ww / 80));
        if (win.sill === 0 || (win.cfg && win.cfg.kind === 'alu')) {
          kind = 'conv';
          Object.assign(cfg, radDefaults('conv'), { L: Math.round((win.w - 300) / 100) * 100 });
        } else if (win.sill) cfg.h = [300, 400, 500, 600].filter(v => v + 120 + 50 <= win.sill).pop() || 300;
      }
      addEnt({ type: 'rad', kind, p: q, rot: pl.rot, host: pl.host, z: null, cfg, layer: ensureLayer('Отопление') });
    },
    onEnter: () => 'end'
  };
}
defineTools({
  rad: {
    command: { t: 'РАДИАТОР', m: mkRad, a: ['rad', 'радиатор', 'конвектор', 'батарея'] },
    title: 'Радиатор / конвектор · РАДИАТОР',
    icon: '<path d="M3 5h14v9H3z"/><path d="M6 5v9M9 5v9M12 5v9M15 5v9" opacity=".7"/><path d="M5 16v2M15 16v2"/>',
    help: 'Отопительный прибор: щелчок у стены (под окном — по центру и 70 % ширины окна; у окна в пол — внутрипольный конвектор). В свойствах — тип, размеры, секции и подбор по теплопотерям.'
  },
  ufh: {
    command: { t: 'ТЁПЛЫЙПОЛ', m: mkUfh, a: ['ufh', 'теплыйпол', 'тёплыйпол', 'тп'] },
    title: 'Тёплый пол (водяной / электрический) · ТП',
    icon: '<path d="M3 4h14v12H3z" opacity=".5"/><path d="M5 6h10v2H5v2h10v2H5v2h10"/>',
    help: 'Тёплый пол: щелчок в помещении — зона по стенам, или точки контура любой формы. Тип: [Вода / Кабель / Мат / Плёнка]. В «Сетях» видна труба или кабель.'
  }
});
/** Project heating settings edited from the radiator panel (data-heat inputs). Called once by app/boot.js. */
export function initHeating() {
  document.addEventListener('change', heatInput);
}
function heatInput(ev) {
  const t = ev.target;
  if (!t || !t.dataset || !t.dataset.heat) return;
  pushUndo();
  const h = (S.x.heat = S.x.heat || {});
  const k = t.dataset.heat;
  if (k === 'city') {
    h.city = t.value;
    h.tOut = (HEAT_CITY[t.value] || HEAT_CITY.msk)[1];
  } else h[k] = parseFloat(t.value) || h[k];
  changed();
}
