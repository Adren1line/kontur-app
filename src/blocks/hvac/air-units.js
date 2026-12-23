/**
 * blocks/hvac/air-units
 *
 * Ventilation equipment and its connection (type 'hvu'):
 *   - ahu  — heat-recovery air handling unit: body, four spigots (outdoor air, exhaust, supply, extract) with
 *            coloured flow arrows, the automation box; hung under the slab or standing on the floor;
 *   - sil  — round duct silencer (CSR …): a cylinder thicker than the duct, in the colour of its system;
 *   - plen — grille adapter (static pressure box) with round spigots on top or on the side and a slot grille under it.
 * Every unit exposes its spigots (world point, direction, Ø, system): the duct command snaps to them, «Подводки»
 * runs one flexible duct from the nearest main duct of the system to each spigot of a plenum, a silencer or a
 * ducted air conditioner with chambers. Flexible ducts are ordinary ducts with flex: true and a 3D path (per-point z).
 * The same module labels the systems (leaders with text taken from the model) and makes the album sheet with the
 * axonometric scheme and the 3D view with the walls.
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState, ensureLayer, hasLeader, ovDraw, view, visible } from '../../core/document.js';
import { C, TAU, ctx } from '../../core/env.js';
import { P, add, dist, dot, fmt, mul, nrm, plural, segPt, sub } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query, queryAny, queryFirst } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { getProf } from '../building/index.js';
import { heldZ, spanTop } from '../building/slabs/z-limit.js';
import { libModelInfo } from '../catalog/index.js';
import { defineTools, kw, mkDuct, placeOnWall } from '../commands/index.js';
import { DEVK, FAMS, LP, devF, devS, ductW, secTxt, sysOf, xfLocal } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { hexA, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup, sweepProfile } from '../view3d/index.js';
import { addCamVp, addPlanVp, addSheet, shInner } from '../views/index.js';
import { AHU_EXEC, ahuGeom, ahuPlan, ahuPut, ahuReady, ahuRods } from './ahu-models.js';
import { avSlabU, hvHooksAv } from './air-calc.js';
import { ahuDetail, ahuMarks } from './clim-detail.js';
import { climChecks, climCtlRows, climCtlSummary, climDrawPorts, climSpec, climSync } from './clim-ports.js';
import {
  DB_SIDES,
  dbBuild,
  dbChecks,
  dbDefaults,
  dbDim,
  dbFlow,
  dbLabel,
  dbSec,
  dbSpecName,
  dbSpigotFlows,
  dbSpigotsL
} from './dist-box.js';
import { NV_FIT_D, nvRedL, nvSheetRound, nvTeeL } from './duct-catalog.js';
import { ductTransition3 } from './duct-fittings.js';
import {
  RF_KIND,
  isRF,
  rfBuild,
  rfDefaults,
  rfDim,
  rfFlange,
  rfInOff,
  rfLabel,
  rfMark,
  rfPoly,
  rfRows,
  rfSpec,
  rfSpigotsL
} from './rect-fittings.js';

/* ---------- catalogue ---------- */
/**
 * Air handling units with heat recovery: body L × W × H (mm), spigot Ø, nominal / max flow m³/h, pressure Pa at the nominal flow.
 * `mdl` — the library model of the machine: the exact spigots, rods, cable entries and the hatch come from it (hvac/ahu-models);
 * qmax / pa / kg that the maker does not give are left out. `oldRoles` — before v59.260 the supply of this machine stood opposite the outdoor air.
 */
const AHU_CAT = {
  'komf-r700f': {
    n: 'Komfovent Domekt R 700 F (ОТД-R-700-F)',
    L: 1240,
    W: 850,
    H: 420,
    d: 250,
    q: 535,
    qmax: 764,
    pa: 100,
    kg: 93,
    mdl: 'komfovent-r700f',
    oldRoles: true,
    mount: 'ceil'
  },
  'komf-r400f': {
    n: 'Komfovent Domekt R 400 F',
    L: 1170,
    W: 700,
    H: 310,
    d: 200,
    q: 295,
    qmax: 421,
    pa: 100,
    kg: 65,
    mdl: 'komfovent-r400f',
    oldRoles: true,
    mount: 'ceil'
  },
  'komf-r700v': {
    n: 'Komfovent Domekt R 700 V',
    L: 1070,
    W: 637,
    H: 950,
    d: 250,
    q: 517,
    qmax: 738,
    pa: 100,
    mount: 'floor'
  },
  'komf-r450v': {
    n: 'Komfovent Domekt R 450 V',
    L: 680,
    W: 585,
    H: 655,
    d: 160,
    q: 347,
    qmax: 496,
    pa: 100,
    mount: 'floor'
  },
  'brz-900re': { n: 'Breezart 900 Lux RE', L: 950, W: 887, H: 460, d: 200, q: 550, qmax: 700, pa: 150, mount: 'ceil' },
  // the body 1230 is measured on the drawing (holes 1267, 18.5 from the ends); the booklet of the maker gives 1195×787×369; the curve is read off the chart (± 5 Pa)
  'brz-500rp': {
    n: 'Breezart 500 Lux RP',
    L: 1230,
    W: 787,
    H: 370,
    d: 160,
    q: 400,
    qmax: 500,
    pa: 115,
    kg: 90,
    curve: [
      [90, 512],
      [150, 462],
      [210, 390],
      [270, 305],
      [330, 215],
      [390, 128],
      [450, 47]
    ],
    mdl: 'breezart-500-lux-rp-sb',
    mount: 'ceil'
  },
  // Midea HRV-D (C): the drawing DWG 1:1; the maximum flow, the pressure and the weight of D200–D400 are not given by the maker
  'midea-hrv-d200': {
    n: 'Midea HRV-D200(C)',
    L: 1007,
    W: 641,
    H: 272,
    d: 150,
    q: 200,
    mdl: 'midea-hrv-d200',
    mount: 'ceil'
  },
  'midea-hrv-d300': {
    n: 'Midea HRV-D300(C)',
    L: 1007,
    W: 756,
    H: 272,
    d: 150,
    q: 300,
    mdl: 'midea-hrv-d300',
    mount: 'ceil'
  },
  'midea-hrv-d400': {
    n: 'Midea HRV-D400(C)',
    L: 1081,
    W: 1046,
    H: 272,
    d: 200,
    q: 400,
    mdl: 'midea-hrv-d400',
    mount: 'ceil'
  },
  'midea-hrv-d500': {
    n: 'Midea HRV-D500(C)',
    L: 1138,
    W: 949,
    H: 390,
    d: 250,
    q: 500,
    qmax: 650,
    pa: 65,
    kg: 62,
    mdl: 'midea-hrv-d500',
    mount: 'ceil'
  },
  'midea-hrv-d800': {
    n: 'Midea HRV-D800(C)',
    L: 1138,
    W: 1129,
    H: 390,
    d: 250,
    q: 800,
    qmax: 1100,
    pa: 100,
    kg: 77,
    mdl: 'midea-hrv-d800',
    mount: 'ceil'
  },
  'midea-hrv-d1000': {
    n: 'Midea HRV-D1000(C)',
    L: 1138,
    W: 1375,
    H: 390,
    d: 250,
    q: 1000,
    qmax: 1400,
    pa: 110,
    kg: 85,
    mdl: 'midea-hrv-d1000',
    mount: 'ceil'
  },
  // Gree FHBQGL-D: the service manual GC201908-I (the maximum flow is not given)
  'gree-fhbqgl-d1_5': {
    n: 'Gree FHBQGL-D1.5DA-T',
    L: 1160,
    W: 700,
    H: 220,
    d: 150,
    q: 150,
    pa: 100,
    kg: 50,
    mdl: 'gree-fhbqgl-d1_5',
    mount: 'ceil'
  },
  'gree-fhbqgl-d2_5': {
    n: 'Gree FHBQGL-D2.5DA-T',
    L: 1160,
    W: 700,
    H: 220,
    d: 150,
    q: 250,
    pa: 100,
    kg: 50,
    mdl: 'gree-fhbqgl-d2_5',
    mount: 'ceil'
  },
  'gree-fhbqgl-d3_5': {
    n: 'Gree FHBQGL-D3.5DA-T',
    L: 1200,
    W: 785,
    H: 240,
    d: 150,
    q: 350,
    pa: 100,
    kg: 60,
    mdl: 'gree-fhbqgl-d3_5',
    mount: 'ceil'
  },
  'gree-fhbqgl-d5': {
    n: 'Gree FHBQGL-D5DA-T',
    L: 1385,
    W: 785,
    H: 240,
    d: 185,
    q: 500,
    pa: 100,
    kg: 71.5,
    mdl: 'gree-fhbqgl-d5',
    mount: 'ceil'
  },
  // typical units with flanged rectangular spigots (sizes are typical of the class, not a passport)
  'typ-rec1000': {
    n: 'Рекуператор канальный, прямоугольные фланцы 500×250 (типовой), 1000 м³/ч',
    L: 1500,
    W: 900,
    H: 450,
    d: 250,
    sec: '500×250',
    q: 1000,
    qmax: 1250,
    pa: 150,
    mount: 'ceil'
  },
  'typ-rec2000': {
    n: 'Рекуператор канальный, прямоугольные фланцы 700×400 (типовой), 2000 м³/ч',
    L: 1900,
    W: 1100,
    H: 600,
    d: 315,
    sec: '700×400',
    q: 2000,
    qmax: 2400,
    pa: 200,
    mount: 'ceil'
  }
};
/** Silencers: the round CSR series — connection Ø, length, outer Ø. */
const SIL_D = [100, 125, 160, 200, 250, 315];
const SIL_L = [600, 900, 1200];
/** Diameters of the fittings. */
const FIT_D = NV_FIT_D;
const silOuter = d => d + (d <= 125 ? 100 : 100);
const HV_KIND = {
  ahu: 'Приточно-вытяжная установка',
  sil: 'Шумоглушитель',
  red: 'Переход диаметров',
  tee: 'Тройник',
  plen: 'Адаптер решётки',
  dbox: 'Распределительный короб',
  ...RF_KIND
};

/* ---------- geometry ---------- */
const ahuOf = e => AHU_CAT[e.model] || AHU_CAT['komf-r700f'];
/** The exact geometry of the unit from its library model (hvac/ahu-models), or null: no model of the machine, or the unit stands vertically. */
export function ahuGeo(e) {
  if (e.kind !== 'ahu') return null;
  const a = ahuOf(e);
  return a.mdl && !ahuVert(e) ? ahuGeom(a, e) : null;
}
/** Characteristic of an air handling unit from its model: { q, pa, qmax, curve, setQ } — nominal flow and pressure, max flow, catalogue curve if any, the set flow. */
export function hvMachine(e) {
  const a = ahuOf(e);
  return { q: a.q, pa: a.pa, qmax: a.qmax, curve: a.curve, setQ: +e.flow || a.q };
}
/** A unit set vertically (on a wall or on the floor): by its own setting, else as the model is made. */
const ahuVert = e =>
  e.vert != null && e.vert !== '' ? e.vert === true || e.vert === 1 || e.vert === '1' : ahuOf(e).mount === 'floor';
/** The height of the unit's reference: ahu and plen — the bottom of the body, sil — its axis. */
export function hvZ(e) {
  const ceil = S.ceil || 2700;
  if (e.z != null && isFinite(+e.z)) return heldZ(e, 'z', +e.z);
  // everything hangs under the slab: above the suspended ceiling when there is room, never inside the slab
  const slab = avSlabU();
  const [, , H] = hvDim(e);
  if (e.kind === 'ahu')
    return ahuVert(e) ? (ahuOf(e).mount === 'floor' ? 0 : 400) : Math.round(Math.min(ceil + 40, slab - H - 20));
  if (plenGr(e)) return ceil;
  if (e.kind === 'plen') return e.mount === 'wall' ? ceil - 350 : Math.round(Math.min(ceil, slab - H - 90));
  // a distribution box: the bottom, above the suspended ceiling, under the slab
  if (e.kind === 'dbox') return Math.round(Math.min(ceil + 60, slab - H - 30));
  return Math.round(Math.min(ceil + 150, slab - H / 2 - 30));
}
/**
 * The profile of the slot exhaust under a grille adapter (property `gr` — id of a library profile, Fergipps ВП23), or null: { p, W, H (above the sheet), sw } —
 * the body of the adapter is the profile itself, the duct joins its side.
 */
const plenGr = e => {
  if (e.kind !== 'plen' || !e.gr || e.mount === 'wall') return null;
  const p = getProf(e.gr, 'trim');
  if (!p || p.id !== e.gr) return null;
  return { p, W: 51.7, H: Math.round(-p.bb[2] * 10) / 10, sw: 23.7 };
};
/** Body size in the local frame: [length along x, depth along y, height]. */
/** The name of a silencer: round CSR Ø/L or rectangular W×H/L. */
const silName = e => {
  const s = hvSec(e, 'io', 'Ø' + (+e.d || 160));
  return s.shape === 'rect'
    ? `Шумоглушитель прямоугольный ${s.w}×${s.h}/${+e.L || 900}`
    : `Шумоглушитель CSR ${+e.d || 160}/${+e.L || 900}`;
};
/** A reducer: the length of the cone by the difference of the diameters; a tee: the branch plus the collars. */
const redLen = e => nvRedL(+e.d || 200, +e.d2 || 160, !!e.one).L;
const teeLen = e => nvTeeL(+e.d2 || 160, e.pants ? pantsA(e) : +e.ang);
/** A reducer with one straight generatrix: the outlet axis is shifted by half the difference of the diameters, mm. */
const redShift = e => (e.one ? ((+e.d || 200) - (+e.d2 || 160)) / 2 : 0);
/** Angle α of a «штаны» branch from the run axis, degrees: 30 (default, as the scheme) or 45 (НЕВАТОМ стр. 42: L min 30° = 2·D1 + 100, 45° = 1,5·D1 + 100; the branches are symmetric about the axis). */
const pantsA = e => (+e.pa === 45 ? 45 : 30);
export function hvDim(e) {
  if (e.kind === 'dbox') return dbDim(e);
  if (isRF(e.kind)) return rfDim(e);
  if (e.kind === 'ahu') {
    const a = ahuOf(e);
    // standing: the long side is vertical, the spigots are on top
    return ahuVert(e) ? [a.W, a.H, a.L] : [a.L, a.W, a.H];
  }
  if (e.kind === 'sil') {
    const rs = hvSec(e, 'io', 'Ø' + (+e.d || 160));
    if (rs.shape === 'rect') return [+e.L || 900, rs.w + 100, rs.h + 100];
    const D = silOuter(+e.d || 160);
    return [+e.L || 900, D, D];
  }
  if (e.kind === 'red') {
    const D = Math.max(+e.d || 200, +e.d2 || 160);
    return [redLen(e), D, D];
  }
  if (e.kind === 'tee') {
    const D = +e.d || 200;
    return [teeLen(e), D, D];
  }
  const g = plenGr(e);
  if (g) return [+e.L || 1000, g.W, g.H];
  return [+e.L || 1000, +e.W || 150, +e.H || 250];
}
/** The section of a spigot kind of a unit from its own setting (e.sp[key].sec) or the default text: { shape, d | w, h, txt }. */
function hvSec(e, key, def) {
  return dbSec((e.sp && e.sp[key] && e.sp[key].sec) || def);
}
/** The key of the section setting of a spigot: the role of an air handling unit, io of a silencer, conn of a plenum. */
function hvSpKey(e, q) {
  return e.kind === 'ahu' ? q.role : e.kind === 'sil' ? 'io' : e.kind === 'plen' ? 'conn' : null;
}
/** The section a spigot has by the model / the round Ø of the unit, as text: «Ø250» or the catalogue's «500×250». */
function hvSecDef(e, key) {
  // the flat duct at the side of a slot exhaust: its height on the drawing 10.1 is about 56 mm
  if (plenGr(e)) return '110×55';
  return e.kind === 'ahu' ? ahuOf(e).sec || 'Ø' + ahuOf(e).d : 'Ø' + (+e.d || (e.kind === 'sil' ? 160 : 125));
}
/**
 * Spigots in the local frame: { x, y, z, dir:[dx,dy,dz], d, role, sys, n }; a rectangular one also shape: 'rect', w, hh.
 * The form and the size come from the unit's own setting (e.sp), else from the catalogue model. Roles: sup / eta /
 * oda / eha for an air handling unit, in / out for a silencer, conn for a plenum.
 */
function hvSpigotsL(e) {
  if (isRF(e.kind)) return rfSpigotsL(e);
  const raw = hvSpigotsRaw(e);
  if (e.kind === 'dbox') return raw;
  return hvSecMap(e, raw);
}
/** Spigots `raw` with the unit's own sections (e.sp) put on them. */
function hvSecMap(e, raw) {
  return raw.map(q => {
    const key = hvSpKey(e, q);
    if (!key || q.etb) return q;
    const s = hvSec(e, key, hvSecDef(e, key));
    if (s.shape !== 'rect') return s.d === q.d ? q : { ...q, d: s.d };
    let { x, y } = q;
    // the axes of a machine with its model do not move: the rectangular section is an adapter on the round spigot
    if (e.kind === 'ahu' && q.ext == null) {
      // wide flanges keep apart: the spigots spread out to the sides of the body
      if (q.dir[2]) {
        x = Math.sign(x) * Math.max(Math.abs(x), s.w / 2 + 15);
        y = Math.sign(y) * Math.max(Math.abs(y), s.h / 2 + 15);
      } else y = Math.sign(y) * Math.max(Math.abs(y), s.w / 2 + 15);
    }
    return { ...q, x, y, d: s.w, shape: 'rect', w: s.w, hh: s.h };
  });
}
/** The spigots of a unit as the model and the round Ø of the catalogue make them (before the unit's own sections). */
function hvSpigotsRaw(e) {
  if (e.kind === 'dbox') return dbSpigotsL(e);
  const [L, W, H] = hvDim(e);
  const out = [];
  if (e.kind === 'ahu') {
    const a = ahuOf(e),
      d = a.d,
      zc = H / 2;
    const ext = 90,
      g = ahuGeo(e);
    if (g) return g.sp.map(q => ({ ...q, sys: (q.role === 'oda' || q.role === 'sup' ? e.sysS : e.sysE) || null }));
    if (ahuVert(e)) {
      const dy = Math.max(W / 4, d / 2 + 15),
        dx = Math.max(L / 4, d / 2 + 15);
      out.push(
        { x: -dx, y: -dy, z: H + ext, dir: [0, 0, 1], d, role: 'oda', sys: e.sysS || null, n: 'Наружный воздух' },
        { x: -dx, y: dy, z: H + ext, dir: [0, 0, 1], d, role: 'eha', sys: e.sysE || null, n: 'Выброс' },
        { x: dx, y: -dy, z: H + ext, dir: [0, 0, 1], d, role: 'sup', sys: e.sysS || null, n: 'Приток' },
        { x: dx, y: dy, z: H + ext, dir: [0, 0, 1], d, role: 'eta', sys: e.sysE || null, n: 'Вытяжка' }
      );
      return out;
    }
    out.push(
      { x: -L / 2 - ext, y: -W / 4, z: zc, dir: [-1, 0, 0], d, role: 'oda', sys: e.sysS || null, n: 'Наружный воздух' },
      { x: -L / 2 - ext, y: W / 4, z: zc, dir: [-1, 0, 0], d, role: 'eha', sys: e.sysE || null, n: 'Выброс' },
      { x: L / 2 + ext, y: -W / 4, z: zc, dir: [1, 0, 0], d, role: 'sup', sys: e.sysS || null, n: 'Приток' },
      { x: L / 2 + ext, y: W / 4, z: zc, dir: [1, 0, 0], d, role: 'eta', sys: e.sysE || null, n: 'Вытяжка' }
    );
  } else if (e.kind === 'red') {
    out.push(
      { x: -L / 2 - 40, y: 0, z: 0, dir: [-1, 0, 0], d: +e.d || 200, role: 'in', sys: e.sys || null, n: 'Большой Ø' },
      {
        x: L / 2 + 40,
        y: redShift(e),
        z: 0,
        dir: [1, 0, 0],
        d: +e.d2 || 160,
        role: 'out',
        sys: e.sys || null,
        n: 'Малый Ø'
      }
    );
  } else if (e.kind === 'tee') {
    const d = +e.d || 200,
      d2 = +e.d2 || 160;
    const a45 = +e.ang === 45,
      bl = d / 2 + 90;
    const bd = a45 ? [Math.SQRT1_2, Math.SQRT1_2, 0] : [0, 1, 0];
    if (e.pants) {
      // «штаны»: the run splits into two branches D1 symmetric about the axis
      const ca = Math.cos((pantsA(e) * Math.PI) / 180),
        sa = Math.sin((pantsA(e) * Math.PI) / 180),
        k = L / 2 + 40;
      out.push(
        { x: -L / 2 - 40, y: 0, z: 0, dir: [-1, 0, 0], d, role: 'in', sys: e.sys || null, n: 'Вход' },
        { x: k * ca, y: -k * sa, z: 0, dir: [ca, -sa, 0], d: d2, role: 'out', sys: e.sys || null, n: 'Ветвь 1' },
        { x: k * ca, y: k * sa, z: 0, dir: [ca, sa, 0], d: d2, role: 'br', sys: e.sys || null, n: 'Ветвь 2' }
      );
      return out;
    }
    out.push(
      { x: -L / 2 - 40, y: 0, z: 0, dir: [-1, 0, 0], d, role: 'in', sys: e.sys || null, n: 'Вход' },
      { x: L / 2 + 40, y: 0, z: 0, dir: [1, 0, 0], d, role: 'out', sys: e.sys || null, n: 'Проход' },
      {
        x: bd[0] * bl * (a45 ? 1.3 : 1),
        y: bd[1] * bl * (a45 ? 1.3 : 1),
        z: 0,
        dir: bd,
        d: d2,
        role: 'br',
        sys: e.sys || null,
        n: 'Ответвление'
      }
    );
    if (e.cross)
      out.push({ x: 0, y: -bl, z: 0, dir: [0, -1, 0], d: d2, role: 'br', sys: e.sys || null, n: 'Ответвление 2' });
  } else if (e.kind === 'sil') {
    const d = +e.d || 160;
    out.push(
      { x: -L / 2 - 50, y: 0, z: 0, dir: [-1, 0, 0], d, role: 'in', sys: e.sys || null, n: 'Вход' },
      { x: L / 2 + 50, y: 0, z: 0, dir: [1, 0, 0], d, role: 'out', sys: e.sys || null, n: 'Выход' }
    );
  } else {
    const n = Math.max(1, Math.round(+e.n || 2)),
      d = +e.d || 125;
    const gr = plenGr(e);
    const side = gr || e.conn === 'side';
    const wall = e.mount === 'wall';
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (L * (i + 0.5)) / n;
      const q = wall
        ? side
          ? { x, y: -H - 60, z: W / 2, dir: [0, -1, 0] }
          : { x, y: -H / 2, z: W + 60, dir: [0, 0, 1] }
        : side
          ? { x, y: -W / 2 - 60, z: gr ? 66 : H / 2, dir: [0, -1, 0] }
          : { x, y: 0, z: H + 60, dir: [0, 0, 1] };
      out.push({ ...q, d, role: 'conn', sys: e.sys || null, n: `Патрубок ${i + 1}` });
    }
  }
  return out;
}
/** Spigots in the world: { p:[x,y,z] (the end of the spigot), dir, d, role, sys, n, e }. */
export function hvSpigots(e) {
  const s = devS(e),
    f = devF(e),
    z0 = hvZ(e);
  return hvSpigotsL(e).map(q => {
    const w = add(add(e.p, mul(s, q.x)), mul(f, q.y));
    return {
      ...q,
      p: [w.x, w.y, z0 + q.z],
      dir: [s.x * q.dir[0] + f.x * q.dir[1], s.y * q.dir[0] + f.y * q.dir[1], q.dir[2]],
      e
    };
  });
}
hvHooksAv.spigots = e => hvSpigots(e);
/** Plan outline of the body. */
function hvPoly(e) {
  if (isRF(e.kind)) return rfPoly(e).map(([x, y]) => LP(e, x, y));
  const [L, W, H] = hvDim(e);
  // on a wall: the box stands behind the face (in the bulkhead), the grille looks into the room
  if (e.kind === 'plen' && e.mount === 'wall')
    return [
      [-L / 2, -H],
      [L / 2, -H],
      [L / 2, 0],
      [-L / 2, 0]
    ].map(([x, y]) => LP(e, x, y));
  return [
    [-L / 2, -W / 2],
    [L / 2, -W / 2],
    [L / 2, W / 2],
    [-L / 2, W / 2]
  ].map(([x, y]) => LP(e, x, y));
}
/** Free area of the slot grille of a plenum, m², and the air velocity in the slots. */
export function plenSlot(e) {
  const L = hvDim(e)[0],
    gr = plenGr(e);
  const ns = gr ? 1 : Math.max(1, Math.round(+e.slots || 2)),
    sw = gr ? gr.sw : +e.sw || 30;
  const A = (L * sw * ns) / 1e6;
  const q = +e.flow || 0;
  return { L, ns, sw, A, v: A > 0 ? q / 3600 / A : 0 };
}
const n1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
/** The text of a leader (taken from the model each time it is drawn). */
/** Mark of a unit for the drawing: its own name, else the systems it serves, else the kind. */
function hvMark(e) {
  if (e.name) return String(e.name);
  if (e.kind === 'ahu') {
    const s = [e.sysS, e.sysE].filter(Boolean).join('/');
    return s || 'ПВУ';
  }
  return e.sys || '';
}
/**
 * The text of a unit (hook XT.hvu.label). `short` is the drawing form: a mark and the figures that are read off the sheet; the
 * model of the catalogue stays in the properties and in the specification.
 */
export function hvLabel(e, short) {
  if (e.kind === 'dbox') return dbLabel(e, short);
  if (isRF(e.kind)) return rfLabel(e);
  if (e.kind === 'ahu') {
    const a = ahuOf(e);
    const q = `L=${fmt(+e.flow || a.q)} м³/ч`;
    if (short) return `${hvMark(e)}\n${q}`;
    return `${e.name ? e.name + ' · ' : ''}${a.n}\n${q}`;
  }
  if (e.kind === 'sil') return silName(e);
  if (e.kind === 'red') return `Переход Ø${+e.d || 200}/Ø${+e.d2 || 160}${e.one ? ' односторонний' : ''}`;
  if (e.kind === 'tee')
    return e.pants
      ? `Тройник «штаны» Ø${+e.d || 200}/Ø${+e.d2 || 160}/Ø${+e.d2 || 160}`
      : `${e.cross ? 'Крестовина' : 'Тройник'} Ø${+e.d || 200}/Ø${+e.d2 || 160}${+e.ang === 45 ? ' 45°' : ''}`;
  const s = plenSlot(e);
  const [L, W] = hvDim(e);
  const wall = e.mount === 'wall';
  const tail = `L=${e.flowTxt || fmt(+e.flow || 0)} м³/ч\nV=${n1(s.v)} м/с`;
  if (short) return `${e.sys ? e.sys + ' · ' : ''}${wall ? 'Решётка' : 'Адаптер'} ${fmt(L)}×${fmt(W)}\n${tail}`;
  return `${wall ? 'Решётка настенная с адаптером' : 'Адаптер'} ${fmt(L)}×${fmt(W)}, ${Math.round(+e.n || 2)}×Ø${+e.d || 125}\n${fmt(s.L)} мм, ${s.ns} ${plural(s.ns, 'щель', 'щели', 'щелей')} ${s.sw} мм\n${tail}`;
}

/* ---------- 3D ---------- */
export const hvShade = (h, k) => {
  const n = parseInt(String(h).replace('#', ''), 16) || 0;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v =>
    Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))))
  );
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};
/** A flat arrow lying on a plane: tail at a, pointing along u (local x/y), at height z. */
function arrow(mb, x, y, z, ux, uy, len, w, col) {
  const nx = -uy,
    ny = ux;
  const t = [x + ux * len, y + uy * len];
  const b = [x + ux * len * 0.55, y + uy * len * 0.55];
  const q = (p, k) => [p[0] + nx * k, p[1] + ny * k];
  const tri = (a, b_, c) => mb.tri3(col, [a[0], a[1], z], [b_[0], b_[1], z], [c[0], c[1], z]);
  const a0 = q([x, y], -w / 4),
    a1 = q([x, y], w / 4),
    b0 = q(b, -w / 4),
    b1 = q(b, w / 4);
  tri(a0, b0, b1);
  tri(a0, b1, a1);
  tri(q(b, -w / 2), t, q(b, w / 2));
  // the same from below, so that it is seen from any side
  tri(a0, b1, b0);
  tri(a0, a1, b1);
  tri(q(b, -w / 2), q(b, w / 2), t);
}
function spigotTube(mb, q, col, dark) {
  if (q.shape === 'rect') {
    // a rectangular spigot: a short box with the bus-rail flange at its end
    mb.obox([q.x - q.dir[0] * 90, q.y - q.dir[1] * 90, q.z - q.dir[2] * 60], [q.x, q.y, q.z], q.w, q.hh, col);
    rfFlange(mb, [q.x, q.y, q.z], q.dir, q.w, q.hh, dark);
    return;
  }
  const r = q.d / 2;
  const base = [q.x - q.dir[0] * 90, q.y - q.dir[1] * 90, q.z - q.dir[2] * 60];
  mb.smooth(true);
  mb.tube(base, [q.x, q.y, q.z], r, col, 24);
  mb.tube(
    [q.x - q.dir[0] * 34, q.y - q.dir[1] * 34, q.z - q.dir[2] * 34],
    [q.x - q.dir[0] * 22, q.y - q.dir[1] * 22, q.z - q.dir[2] * 22],
    r + 3,
    dark,
    24
  );
  mb.smooth(false);
}
function hvBuild(e, mb) {
  if (e.kind === 'dbox') {
    const c = sysOf(e.sys || '').col;
    dbBuild(mb, e, hvShade(c, 0.5), hvShade(c, -0.25));
    return;
  }
  const [L, W, H] = hvDim(e);
  const SP = hvSpigotsL(e);
  if (isRF(e.kind)) {
    const c = sysOf(e.sys || '').col;
    rfBuild(mb, e, hvShade(c, 0.15), hvShade(c, -0.25));
    return;
  }
  const geo = ahuGeo(e);
  if (geo) {
    ahuPut(mb, geo, e);
    // a section of the user other than the spigot of the machine: the adapter on it
    for (const q of SP)
      if (!q.etb && (q.shape === 'rect' || q.d !== geo.d)) {
        mb.tag('Переходник на патрубке установки');
        spigotTube(mb, q, '#c7ccd2', '#7d848c');
      }
    ahuMarks(e, mb, SP);
    ahuRods(mb, geo, avSlabU() - hvZ(e));
    return;
  }
  if (e.kind === 'ahu') {
    const a = ahuOf(e);
    mb.tag(`${a.n}: корпус`);
    mb.rbox(-L / 2, -W / 2, 0, L / 2, W / 2, H, 12, '#d9dde1');
    mb.tag('Панель обслуживания');
    mb.box(-L / 2 + 40, -W / 2 - 3, 30, L / 2 - 40, -W / 2, H - 30, '#c4c9cf');
    mb.tag('Блок автоматики');
    mb.box(-L / 4, -W / 2 - 70, H / 2 - 90, L / 8, -W / 2 - 3, H / 2 + 90, '#3d4248');
    mb.tag('Патрубки');
    const colOf = q =>
      q.role === 'sup'
        ? sysOf(e.sysS || '').col
        : q.role === 'eta'
          ? sysOf(e.sysE || '').col
          : q.role === 'oda'
            ? sysOf(e.sysS || '').col
            : sysOf(e.sysE || '').col;
    for (const q of SP) spigotTube(mb, q, '#c7ccd2', '#7d848c');
    mb.tag('Стрелки потока');
    for (const q of SP) {
      if (q.dir[2]) {
        // a standing unit: a coloured band on each spigot instead of the arrow on the lid
        mb.tube([q.x, q.y, q.z - 50], [q.x, q.y, q.z - 20], q.d / 2 + 4, colOf(q), 24);
        continue;
      }
      // into the unit for outdoor air and extract, out of it for supply and exhaust
      const inward = q.role === 'oda' || q.role === 'eta';
      const ux = q.dir[0] * (inward ? -1 : 1);
      const x0 = q.x - q.dir[0] * (inward ? 60 : 280);
      arrow(mb, x0, q.y, H + 2, ux, 0, 200, Math.min(160, q.d), colOf(q));
    }
    ahuDetail(e, mb, SP);
    if (a.mount !== 'floor' && !ahuVert(e)) {
      mb.tag('Подвесы');
      for (const [x, y] of [
        [-L / 2 + 40, -W / 2 + 40],
        [L / 2 - 40, -W / 2 + 40],
        [-L / 2 + 40, W / 2 - 40],
        [L / 2 - 40, W / 2 - 40]
      ])
        mb.box(x - 4, y - 4, H, x + 4, y + 4, H + 220, '#9aa1a9');
    }
  } else if (e.kind === 'red' || e.kind === 'tee') {
    const col = hvShade(sysOf(e.sys || '').col, 0.15),
      dark = hvShade(sysOf(e.sys || '').col, -0.25);
    mb.tag(hvLabel(e));
    mb.smooth(true);
    const r1 = (+e.d || 200) / 2,
      r2 = (e.kind === 'red' ? +e.d2 || 160 : +e.d || 200) / 2;
    if (e.kind === 'red')
      mb.sweep(
        [
          [-L / 2 - 40, 0, 0],
          [-L / 2, 0, 0],
          [L / 2, redShift(e), 0],
          [L / 2 + 40, redShift(e), 0]
        ],
        [r1, r1, r2, r2],
        col,
        28
      );
    else if (e.pants) {
      const [qi, ...qs] = SP;
      mb.tube([qi.x, qi.y, 0], [0, 0, 0], r1, col, 28);
      for (const q of qs) mb.tube([0, 0, 0], [q.x, q.y, 0], q.d / 2, col, 24);
    } else {
      mb.tube([-L / 2 - 40, 0, 0], [L / 2 + 40, 0, 0], r1, col, 28);
      for (const q of SP.filter(q => q.role === 'br')) mb.tube([0, 0, 0], [q.x, q.y, 0], q.d / 2, col, 24);
    }
    // rolled beads at the ends
    for (const q of SP)
      mb.tube(
        [q.x - q.dir[0] * 26, q.y - q.dir[1] * 26, 0],
        [q.x - q.dir[0] * 18, q.y - q.dir[1] * 18, 0],
        q.d / 2 + 3,
        dark,
        24
      );
    mb.smooth(false);
  } else if (e.kind === 'sil' && SP[0].shape === 'rect') {
    const col = sysOf(e.sys || '').col;
    mb.tag(silName(e));
    mb.obox([-L / 2, 0, 0], [L / 2, 0, 0], W, H, hvShade(col, 0.15));
    for (const q of SP) spigotTube(mb, q, hvShade(col, 0.15), hvShade(col, -0.25));
  } else if (e.kind === 'sil') {
    const col = sysOf(e.sys || '').col;
    const D = W;
    mb.tag(silName(e));
    mb.smooth(true);
    mb.tube([-L / 2, 0, 0], [L / 2, 0, 0], D / 2, hvShade(col, 0.15), 32);
    for (const x of [-L / 2, L / 2]) mb.tube([x - 8, 0, 0], [x + 8, 0, 0], D / 2 + 3, hvShade(col, -0.25), 32);
    // the cones to the spigots
    mb.sweep(
      [
        [-L / 2 - 50, 0, 0],
        [-L / 2, 0, 0]
      ],
      [(+e.d || 160) / 2, D / 2 - 2],
      hvShade(col, 0.15),
      28
    );
    mb.sweep(
      [
        [L / 2, 0, 0],
        [L / 2 + 50, 0, 0]
      ],
      [D / 2 - 2, (+e.d || 160) / 2],
      hvShade(col, 0.15),
      28
    );
    mb.smooth(false);
  } else {
    const col = sysOf(e.sys || '').col;
    if (e.mount === 'wall') {
      mb.tag(`Адаптер настенной решётки ${L}×${W}`);
      mb.box(-L / 2, -H, 0, L / 2, 0, W, hvShade(col, 0.35));
      mb.tag('Патрубки адаптера');
      for (const q of SP) spigotTube(mb, q, hvShade(col, 0.35), hvShade(col, -0.3));
      const s = plenSlot(e);
      mb.tag(`Решётка щелевая настенная ${s.L} мм, ${s.ns}×${s.sw} мм`);
      const fw = s.ns * s.sw + (s.ns + 1) * 12,
        z0 = W / 2 - fw / 2;
      mb.box(-L / 2 - 15, 0, z0 - 15, L / 2 + 15, 4, z0 + fw + 15, '#f2f3f4');
      for (let i = 0; i < s.ns; i++) {
        const zz = z0 + 12 + i * (s.sw + 12);
        mb.box(-L / 2 + 10, 4, zz, L / 2 - 10, 5, zz + s.sw, '#2b2f35');
      }
      return;
    }
    const gr = plenGr(e);
    if (gr) {
      // the slot exhaust: the section of the library along the slot, the body of the profile is the air chamber
      // sweepProfile gives [x, depth, y] of the plan of the unit
      const sw = { tri3: (c, ...v) => mb.tri3(c, ...v.map(q => [q[0], q[2], q[1]])) };
      const put = (pts, c_) => sweepProfile(sw, pts, c_, [P(-L / 2, 0), P(L / 2, 0)], Y => -Y);
      mb.tag(gr.p.name);
      put(gr.p.pts, gr.p.color);
      for (const q of gr.p.parts) {
        mb.tag(gr.p.name + (q.n ? ' · ' + q.n : ''));
        put(q.pts, q.color || gr.p.color);
      }
      mb.tag(gr.p.name + ' · заглушка');
      for (const x of [-L / 2 - 1.2, L / 2]) mb.box(x, -W / 2, 0, x + 1.2, W / 2, gr.H, gr.p.color);
      mb.tag('Патрубок сбоку (воздуховод)');
      for (const q of SP) spigotTube(mb, q, hvShade(col, 0.35), hvShade(col, -0.3));
      return;
    }
    mb.tag(`Адаптер решётки ${L}×${W}`);
    mb.box(-L / 2, -W / 2, 0, L / 2, W / 2, H, hvShade(col, 0.35));
    mb.tag('Патрубки адаптера');
    for (const q of SP) spigotTube(mb, q, hvShade(col, 0.35), hvShade(col, -0.3));
    const s = plenSlot(e);
    mb.tag(`Решётка щелевая ${s.L} мм, ${s.ns}×${s.sw} мм`);
    const fw = s.ns * s.sw + (s.ns + 1) * 12;
    mb.box(-L / 2 - 15, -fw / 2 - 15, -4, L / 2 + 15, fw / 2 + 15, 0, '#f2f3f4');
    for (let i = 0; i < s.ns; i++) {
      const y0 = -fw / 2 + 12 + i * (s.sw + 12);
      mb.box(-L / 2 + 10, y0, -5, L / 2 - 10, y0 + s.sw, -4, '#2b2f35');
    }
  }
}

/* ---------- flexible ducts ---------- */
/** 3D path of a duct: per-point z (flexible connections) or the duct's axis height. */
export const ductPath3 = e => ductDetour(e, ductPath3raw(e));
/** The path as drawn (no detours). */
export const ductPath3raw = e => e.pts.map(p => [p.x, p.y, p.z != null ? +p.z : +e.z || 0]);
/*
 * Detours under beams: a level leg whose top would cut into a beam (its bottom lower than the top of the duct plus
 * a gap) dips under it — a rigid duct down by 90° elbows before the beam, along under it, up after it, at a distance
 * that leaves room for the elbows; a flexible one sags smoothly: sloping ramps down and up (never shorter than two
 * diameters), no verticals. The plan keeps the drawn route; the 3D, the length, the elbows and the clashes use the
 * path with the detours. Kept per document version.
 */
const DETOUR = new WeakMap();
const DT_GAP = 30;
function ductDetour(e, q) {
  if (!queryAny('beam')) return q;
  const k =
    documentState.docVer +
    '|' +
    JSON.stringify(e.pts) +
    '|' +
    e.z +
    '|' +
    e.w +
    '|' +
    e.hh +
    '|' +
    e.d +
    '|' +
    (e.ins || 0);
  const m = DETOUR.get(e);
  if (m && m.k === k) return m.q;
  const H = (e.shape === 'rect' ? +e.hh : +e.d) + 2 * (+e.ins || 0),
    W = (e.shape === 'rect' ? +e.w : +e.d) + 2 * (+e.ins || 0);
  const beams = query('beam', b => visible(b))
    .map(b => {
      let poly = null;
      try {
        poly = XT.beam.poly(b);
      } catch (err) {
        poly = null;
      }
      return poly && poly.length > 2 ? { poly, zb: (+b.zt || S.ceil) - (+b.h || 0) } : null;
    })
    .filter(Boolean);
  const out = [q[0]];
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1],
      b = q[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const level = Math.abs(b[2] - a[2]) < 1 && L > 1;
    const iv = [];
    if (level)
      for (const B of beams) {
        if (a[2] + H / 2 + DT_GAP <= B.zb) continue; // passes under it anyway
        // the part of the leg over the beam (its footprint widened by half the duct width)
        const t = segPolyInterval(a, b, B.poly, W / 2);
        if (!t) continue;
        const zd = B.zb - H / 2 - DT_GAP;
        const room = (e.flex ? flexRamp(W, a[2] - zd) : H / 2 + 60) / L;
        if (t[0] - room <= 0 || t[1] + room >= 1) continue; // the end of the leg is at the beam: left to the checks
        iv.push(e.flex ? [t[0], t[1], zd, room] : [t[0] - room, t[1] + room, zd, 0]);
      }
    iv.sort((x, y) => x[0] - x[3] - (y[0] - y[3]));
    // overlapping detours merge: one dip under both beams at the lower height
    const mg = [];
    for (const x of iv) {
      const l = mg[mg.length - 1];
      if (l && x[0] - x[3] <= l[1] + l[3]) {
        l[1] = Math.max(l[1], x[1]);
        l[2] = Math.min(l[2], x[2]);
        l[3] = Math.max(l[3], x[3]);
      } else mg.push(x.slice());
    }
    const P3 = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
    for (const [t0, t1, z] of mg) {
      if (!e.flex) {
        out.push(P3(t0, a[2]), P3(t0, z), P3(t1, z), P3(t1, a[2]));
        continue;
      }
      // a flexible duct: the beam interval is the level part, the ramps lie before and after it
      const room = flexRamp(W, a[2] - z) / L;
      if (t0 - room <= 0 || t1 + room >= 1) continue;
      out.push(P3(t0 - room, a[2]), P3(t0, z), P3(t1, z), P3(t1 + room, a[2]));
    }
    out.push(b);
  }
  DETOUR.set(e, { k, q: out });
  return out;
}
/**
 * The horizontal length of the ramp with which a flexible duct goes down (or up) by dz: not shorter than two
 * diameters and not steeper than 45°; with this the bend radius at its ends stays above the diameter.
 */
function flexRamp(W, dz) {
  return Math.max(2 * W, Math.abs(dz));
}
/** The parameter interval [t0, t1] of segment a–b inside a convex polygon grown by r (null if it misses). */
function segPolyInterval(a, b, poly, r) {
  const c = poly.reduce((s, p) => ({ x: s.x + p.x / poly.length, y: s.y + p.y / poly.length }), { x: 0, y: 0 });
  // grow the polygon by r about its centre (beams are rectangles: enough)
  const G = poly.map(p => {
    const dx = p.x - c.x,
      dy = p.y - c.y,
      l = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / l) * r * Math.SQRT2, y: p.y + (dy / l) * r * Math.SQRT2 };
  });
  let t0 = 0,
    t1 = 1;
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  // Cyrus–Beck clipping against the edges (either winding)
  let area = 0;
  for (let i = 0; i < G.length; i++) {
    const p = G[i],
      q = G[(i + 1) % G.length];
    area += p.x * q.y - q.x * p.y;
  }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < G.length; i++) {
    const p = G[i],
      q = G[(i + 1) % G.length];
    const nx = sg * (q.y - p.y),
      ny = -sg * (q.x - p.x); // outward normal
    const num = nx * (a[0] - p.x) + ny * (a[1] - p.y),
      den = nx * dx + ny * dy;
    if (Math.abs(den) < 1e-12) {
      if (num > 0) return null;
      continue;
    }
    const t = -num / den;
    if (den < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return t1 - t0 > 1e-6 ? [t0, t1] : null;
}
export function ductLen3(e) {
  const q = ductPath3(e);
  let L = 0;
  for (let i = 1; i < q.length; i++)
    L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]);
  return L;
}
/** The smallest bend radius the path allows (each corner rounded inside its shorter leg). */
function flexMinR(e) {
  // points on a straight run (a step put by the drawing, a height mark) do not shorten the leg of a bend
  const q0 = ductPath3(e);
  const q = q0.filter((b, i) => {
    if (i === 0 || i === q0.length - 1) return true;
    const a = q0[i - 1],
      c = q0[i + 1];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    if (lu < 1 || lv < 1) return false;
    return (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv < 0.9988;
  });
  let m = Infinity;
  for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1],
      b = q[i],
      c = q[i + 1];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    if (lu < 1 || lv < 1) continue;
    const cs = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv;
    const th = Math.acos(Math.max(-1, Math.min(1, cs)));
    if (th < 0.05) continue;
    const t = Math.tan(th / 2);
    m = Math.min(m, Math.min(lu, lv) / 2 / t);
  }
  return m;
}
/** Rigid duct: rings (round) or flanges (rectangular) at the joints of the 1250 mm sections. */
function ductJoints(e, mb, col, W, Hh) {
  const q = ductPath3(e);
  const dark = hvShade(col, -0.28);
  const SEC = 1250;
  mb.tag(e.shape === 'rect' ? 'Фланцы' : 'Ниппели (стыки секций)');
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1],
      b = q[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (l < SEC * 0.6) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    for (let s = SEC; s < l - 200; s += SEC) {
      const c = [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + u[2] * s];
      const A = [c[0] - u[0] * 8, c[1] - u[1] * 8, c[2] - u[2] * 8],
        B = [c[0] + u[0] * 8, c[1] + u[1] * 8, c[2] + u[2] * 8];
      if (e.shape === 'rect') mb.obox(A, B, W + 16, Hh + 16, dark);
      else mb.tube(A, B, W / 2 + 2.5, dark, 24);
    }
  }
}

/* ---------- plan ---------- */
/** Plan of a machine with its model: the electric box and the door, the lugs with the axes of the rods, the hatch and the service zone (thin dashed lines). */
function ahuDraw(e, geo, c, ghost) {
  ctx.save();
  ctx.lineWidth = 1;
  for (const q of ahuPlan(geo, e)) {
    const serv = q.k === 'hatch' || q.k === 'zone';
    if (serv && ghost) continue;
    ctx.strokeStyle = serv ? '#c98a2b' : c;
    ctx.setLineDash(q.k === 'zone' ? [2, 5] : q.k === 'hatch' ? [7, 4] : []);
    pathPoly(q.pts, !!q.closed);
    if (q.k === 'box' && !ghost) {
      ctx.fillStyle = hexA('#9aa1a9', 0.22);
      ctx.fill();
    }
    ctx.stroke();
  }
  ctx.restore();
}
function hvDraw(e, color, o, ghost) {
  const sc = e.kind === 'ahu' ? '#5d646c' : sysOf(e.sys || '').col;
  const c = ghost ? C.ghost : o.sel ? C.sel : sc;
  ctx.save();
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  ctx.lineWidth = o.hover ? 2.2 : 1.3;
  const poly =
    e.kind === 'red'
      ? (() => {
          const l = hvDim(e)[0] / 2,
            a = (+e.d || 200) / 2,
            b = (+e.d2 || 160) / 2;
          const sh = redShift(e);
          return [LP(e, -l, -a), LP(e, l, sh - b), LP(e, l, sh + b), LP(e, -l, a)];
        })()
      : hvPoly(e);
  pathPoly(poly);
  ctx.fillStyle = ghost ? 'rgba(225,232,242,.08)' : hexA(e.kind === 'ahu' ? '#9aa1a9' : sc, 0.22);
  ctx.fill();
  ctx.stroke();
  const [L, W] = hvDim(e);
  const geo = ahuGeo(e);
  if (geo) ahuDraw(e, geo, c, ghost);
  // spigots and flow arrows
  const dbq = e.kind === 'dbox' ? dbSpigotFlows(e) : null;
  for (const q of hvSpigotsL(e)) {
    const r = (q.shape !== 'rect' && q.do && q.d === (geo || {}).d ? q.do : q.d) / 2,
      back = q.ext || 90;
    const col =
      q.role === 'sup'
        ? sysOf(e.sysS || '').col
        : q.role === 'eta'
          ? sysOf(e.sysE || '').col
          : q.role === 'oda'
            ? sysOf(e.sysS || '').col
            : q.role === 'eha'
              ? sysOf(e.sysE || '').col
              : sc;
    ctx.strokeStyle = ghost ? C.ghost : col;
    if (q.dir[2] === 0) {
      const ax = q.dir[0],
        ay = q.dir[1];
      const nx = -ay,
        ny = ax;
      const b = [q.x - ax * back, q.y - ay * back];
      pathPoly([
        LP(e, b[0] + nx * r, b[1] + ny * r),
        LP(e, q.x + nx * r, q.y + ny * r),
        LP(e, q.x - nx * r, q.y - ny * r),
        LP(e, b[0] - nx * r, b[1] - ny * r)
      ]);
      ctx.stroke();
      if (q.shape === 'rect') {
        // the bus-rail flange across the end of a rectangular spigot
        const f = [q.x - ax * 14, q.y - ay * 14];
        pathPoly([
          LP(e, f[0] + nx * (r + 20), f[1] + ny * (r + 20)),
          LP(e, q.x + nx * (r + 20), q.y + ny * (r + 20)),
          LP(e, q.x - nx * (r + 20), q.y - ny * (r + 20)),
          LP(e, f[0] - nx * (r + 20), f[1] - ny * (r + 20))
        ]);
        ctx.stroke();
      }
    } else if (q.shape === 'rect') {
      pathPoly([
        LP(e, q.x - q.w / 2, q.y - q.hh / 2),
        LP(e, q.x + q.w / 2, q.y - q.hh / 2),
        LP(e, q.x + q.w / 2, q.y + q.hh / 2),
        LP(e, q.x - q.w / 2, q.y + q.hh / 2)
      ]);
      ctx.stroke();
    } else {
      const s = w2s(LP(e, q.x, q.y));
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2, r * view.k), 0, TAU);
      ctx.stroke();
    }
    // a distribution box: the flow at every spigot, an arrow into the inlet and out of the outlets
    if (dbq && !ghost && view.k > 0.05) {
      const qv = q.role === 'in' ? dbq.in : dbq[q.i];
      const hl = Math.hypot(q.dir[0], q.dir[1]);
      const ux = hl > 0.3 ? q.dir[0] / hl : 0,
        uy = hl > 0.3 ? q.dir[1] / hl : -1;
      // inside the box, in front of the spigot: the ducts leaving it keep their own captions clear
      const tp = LP(e, q.x - ux * 125, q.y - uy * 125);
      const s = w2s(tp);
      ovDraw('ductq', () => {
        ctx.save();
        ctx.fillStyle = col;
        ctx.font = '9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${q.role === 'in' ? '→' : ''}${fmt(Math.round(qv || 0))}`, s.x, s.y);
        ctx.restore();
      });
    }
    if (e.kind === 'ahu' && !ghost && !q.dir[2]) {
      const inward = q.role === 'oda' || q.role === 'eta';
      const ux = q.dir[0] * (inward ? -1 : 1);
      const uy = q.dir[1] * (inward ? -1 : 1),
        o0 = inward ? back - 30 : back + 190,
        x0 = q.x - q.dir[0] * o0,
        y0 = q.y - q.dir[1] * o0;
      const a = LP(e, x0, y0),
        t = LP(e, x0 + ux * 200, y0 + uy * 200),
        u = nrm(sub(t, a)),
        n = P(-u.y, u.x),
        hw = Math.min(80, q.d / 2);
      ctx.fillStyle = col;
      pathPoly([t, add(sub(t, mul(u, 90)), mul(n, hw)), sub(sub(t, mul(u, 90)), mul(n, hw))]);
      ctx.fill();
      ctx.beginPath();
      const s0 = w2s(a),
        s1 = w2s(sub(t, mul(u, 90)));
      ctx.lineWidth = Math.max(1.2, hw * 0.5 * view.k);
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.stroke();
      ctx.lineWidth = o.hover ? 2.2 : 1.3;
    }
  }
  if (e.kind === 'plen') {
    // the slots of the grille under it
    const s = plenSlot(e);
    ctx.strokeStyle = ghost ? C.ghost : c;
    ctx.lineWidth = 0.8;
    const fw = s.ns * s.sw + (s.ns + 1) * 12;
    if (e.mount === 'wall') {
      // the grille on the wall face: a thick line with ticks of the air stream
      ctx.lineWidth = 2.4;
      pathPoly([LP(e, -L / 2, 12), LP(e, L / 2, 12)], false);
      ctx.stroke();
      ctx.lineWidth = 0.8;
      for (let x = -L / 2 + 60; x < L / 2; x += 120) {
        pathPoly([LP(e, x, 12), LP(e, x, 90)], false);
        ctx.stroke();
      }
    }
    for (let i = 0; i < (e.mount === 'wall' ? 0 : s.ns); i++) {
      const y0 = -fw / 2 + 12 + i * (s.sw + 12);
      pathPoly([
        LP(e, -L / 2 + 10, y0),
        LP(e, L / 2 - 10, y0),
        LP(e, L / 2 - 10, y0 + s.sw),
        LP(e, -L / 2 + 10, y0 + s.sw)
      ]);
      ctx.stroke();
    }
  }
  if (e.kind === 'sil') {
    ctx.setLineDash([4, 3]);
    pathPoly([LP(e, -L / 2, 0), LP(e, L / 2, 0)], false);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // a leader already says it: the caption under the unit would only double it on the sheet
  if (!ghost && view.k > 0.04 && !hasLeader(e)) {
    const s = w2s(LP(e, 0, W / 2 + 60));
    ctx.fillStyle = c;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const t =
      e.kind === 'ahu'
        ? hvMark(e)
        : isRF(e.kind)
          ? rfMark(e)
          : e.kind === 'sil'
            ? silName(e).replace('Шумоглушитель ', '')
            : e.kind === 'red'
              ? `Ø${+e.d || 200}/Ø${+e.d2 || 160}`
              : e.kind === 'tee'
                ? `${e.pants ? 'Y' : e.cross ? '✚' : 'T'} Ø${+e.d || 200}/Ø${+e.d2 || 160}`
                : e.kind === 'dbox'
                  ? `${e.sys ? e.sys + ' · ' : ''}${fmt(L)}×${fmt(W)}×${fmt(hvDim(e)[2])}`
                  : `${fmt(L)}×${fmt(W)}`;
    ovDraw('duct', () => ctx.fillText(t, s.x, s.y));
  }
  ctx.restore();
}

/* ---------- power ---------- */
/** Electric power of the units, W (fans + heater; approximate — the passport is the source). */
const AHU_W = {
  'komf-r700f': 1200,
  'komf-r400f': 1000,
  'komf-r700v': 1200,
  'komf-r450v': 1000,
  'brz-900re': 2500,
  // the sheet: maximum consumption 4,4 kW
  'brz-500rp': 4400,
  // Midea: the full load current of the manual × 230 V
  'midea-hrv-d200': 150,
  'midea-hrv-d300': 190,
  'midea-hrv-d400': 220,
  'midea-hrv-d500': 280,
  'midea-hrv-d800': 550,
  'midea-hrv-d1000': 670,
  // Gree: the rated power input
  'gree-fhbqgl-d1_5': 50,
  'gree-fhbqgl-d2_5': 105,
  'gree-fhbqgl-d3_5': 150,
  'gree-fhbqgl-d5': 300
};
export const unitPower = e =>
  e.type === 'hvu' ? AHU_W[e.model] || 1000 : Math.round(((+e.cap || 3.5) * 1000) / 3 / 50) * 50;
const PWR_KIND = { out: 'электровывод (кабель в клеммы блока)', sock: 'розетка' };
/** The power point of a unit: the one made for it, else any socket or outlet within 2 m. */
export function powerNear(e) {
  return (
    queryFirst('dev', d => d.feeds === e.id) ||
    queryFirst(
      'dev',
      d => DEVK[d.kind] && DEVK[d.kind].f === 'socket' && !DEVK[d.kind].weak && dist(d.p, e.p) < 2000
    ) ||
    null
  );
}
/** Puts an outlet or a socket for the unit on the nearest wall, at the height of the unit. */
export function addPower(e) {
  const pl = placeOnWall(e.p, 'wall');
  const kind = e.pwr === 'sock' ? 'sock1' : 'eout';
  const z =
    Math.round(
      Math.min((S.ceil || 2700) - 100, Math.max(300, e.type === 'hvu' ? hvZ(e) : (S.ceil || 2700) - 150)) / 10
    ) * 10;
  pushUndo();
  const d = addEnt({
    type: 'dev',
    kind,
    p: pl.p,
    rot: pl.rot,
    z: e.pwr === 'sock' ? Math.min(z, (S.ceil || 2700) - 200) : z,
    group: S.elec.cur || 1,
    pw: unitPower(e),
    host: pl.host,
    feeds: e.id,
    layer: ensureLayer(FAMS.socket.cat),
    meta: { note: 'Питание: ' + (XT[e.type].group ? XT[e.type].group(e) : 'оборудование') }
  });
  changed();
  log(
    `${e.pwr === 'sock' ? 'Розетка' : 'Электровывод'} ${unitPower(e)} Вт поставлен на ближайшую стену — передвиньте при необходимости, группа щита — в свойствах`
  );
  return d;
}
/** The row of the properties: the kind of the power point, its state and the button. */
export function powerRows(e) {
  const d = powerNear(e);
  return (
    cR('Мощность', `≈ ${unitPower(e)} Вт`) +
    cR(
      'Подключение',
      `<select data-x="pwr">${Object.entries(PWR_KIND)
        .map(([k, n]) => `<option value="${k}" ${(e.pwr || 'out') === k ? 'selected' : ''}>${n}</option>`)
        .join('')}</select>`
    ) +
    (d
      ? cR('Точка питания', esc(DEVK[d.kind].n) + (d.group != null ? ` · группа ${d.group}` : ''))
      : `<dt></dt><dd class="warn">Питания рядом нет</dd><dt></dt><dd><button class="btn" data-xa="unitpwr">Поставить ${e.pwr === 'sock' ? 'розетку' : 'электровывод'}</button></dd>`)
  );
}
/* ---------- checks ---------- */
/**
 * The checks of a unit (hook XT.hvu.checks): [['bad'|'warn'|'info', text]] — the flow limit, the systems, the power supply, the
 * plenum slot speed, the free spigots, the box and the climate checks. Read by the panel of the unit and by hvac/checks-hvac.js (directly, not through the hook).
 */
export function hvChecks(e) {
  const out = [];
  if (e.kind === 'ahu') {
    const a = ahuOf(e);
    const q = +e.flow || a.q;
    if (a.qmax && q > a.qmax)
      out.push(['bad', `${a.n}: расход ${fmt(q)} м³/ч больше предельного ${fmt(a.qmax)} м³/ч.`]);
    if (!a.qmax && q > a.q)
      out.push(['warn', `${a.n}: расход ${fmt(q)} м³/ч больше номинального ${fmt(a.q)} м³/ч (предельный не указан).`]);
    const g = ahuGeo(e);
    if (g && g.old)
      out.push([
        'info',
        `${a.n}: приток и вытяжка стоят, как в прежних версиях программы; у производителя (R1 / L1) приток — в одном ряду с выбросом. Выберите исполнение в свойствах.`
      ]);
    if (!e.sysS || !e.sysE) out.push(['warn', 'Установке не назначены системы притока и вытяжки.']);
    if (!powerNear(e))
      out.push([
        'warn',
        `${a.n}: нет питания (≈ ${unitPower(e)} Вт) — поставьте электровывод или розетку (свойства → «Питание»).`
      ]);
  }
  if (e.kind === 'plen') {
    const s = plenSlot(e);
    if (s.v > 3)
      out.push(['warn', `Скорость в щелях ${n1(s.v)} м/с — выше 3 м/с: шумно. Добавьте щель или удлините решётку.`]);
  }
  if (e.kind === 'dbox') out.push(...dbChecks(e));
  if (e.kind === 'ahu') out.push(...climChecks(e));
  const free = hvSpigots(e).filter(q => q.role !== 'oda' && q.role !== 'eha' && !spigotLinked(q));
  if (free.length && e.kind !== 'ahu') out.push(['info', `Свободных патрубков: ${free.length}.`]);
  return out;
}
/** A duct end at the spigot. */
function spigotLinked(q) {
  return S.ents.some(
    d =>
      d.type === 'duct' &&
      d.pts.length &&
      [0, d.pts.length - 1].some(i => {
        const p = d.pts[i],
          z = p.z != null ? +p.z : +d.z || 0;
        return Math.hypot(p.x - q.p[0], p.y - q.p[1]) < 30 && Math.abs(z - q.p[2]) < 150;
      })
  );
}
/** Checks of a flexible duct: the length limit and the bend radius. */
export function flexChecks(e) {
  if (!e.flex) return [];
  const out = [];
  const L = ductLen3(e),
    Lmax = +(S.vent && S.vent.flexMax) || 3000;
  if (L > Lmax)
    out.push([
      'warn',
      `Гибкая подводка ${n1(L / 1000)} м длиннее ${n1(Lmax / 1000)} м — большие потери, замените часть жёстким.`
    ]);
  const r = flexMinR(e),
    d = ductW(e);
  if (r < d * 0.9) out.push(['warn', `Гибкая подводка Ø${d}: изгиб круче радиуса ${fmt(Math.round(d))} мм — пережим.`]);
  return out;
}

/* ---------- element type ---------- */
XT.hvu = {
  /** A slot exhaust (the profile ВП23) cuts its slot out of the ceiling: between the fins of the profile. */
  cut: (e, where) => {
    const g = where === 'ceil' ? plenGr(e) : null;
    if (!g) return null;
    const L = hvDim(e)[0] / 2,
      s = g.p.seat;
    return [LP(e, -L, -s), LP(e, L, -s), LP(e, L, s), LP(e, -L, s)];
  },
  /** The edges of that slot are held by the profile: no board, no perimeter track. */
  cutFrame: (e, where) => (where === 'ceil' && plenGr(e) ? { depth: 0, kind: 'prof' } : null),
  /** The height of the unit (`z`: the bottom of the body, the axis of a reducer / tee / silencer): the top of the body not above the underside of the slab. */
  zLim: (e, k) => {
    if (k !== 'z') return null;
    const H = hvDim(e)[2];
    return {
      lo: 0,
      hi: spanTop(e.p) - (e.kind === 'red' || e.kind === 'tee' || e.kind === 'sil' ? H / 2 : H),
      why: 'низа плиты',
      whyLo: 'пола'
    };
  },
  /** Miniature of a row: the unit itself for its own row (the breaker, the sensor, the flexible inserts, the hanger are its parts; the grille of a plenum is shown with it). */
  specThumb: (e, row) => /^(Приточно-вытяжная установка|Шумоглушитель|Переход|Адаптер решётки)/.test(row.name || ''),
  net: 'vt',
  layer: 'Вентиляция',
  prims: e => {
    const q = hvPoly(e);
    return q.map((p, i) => ({ t: 's', a: p, b: q[(i + 1) % q.length] }));
  },
  dist: (e, p) => {
    const q = hvPoly(e);
    let inside = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++)
      if (q[i].y > p.y !== q[j].y > p.y && p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x)
        inside = !inside;
    if (inside) return -0.3;
    let m = Infinity;
    for (let i = 0; i < q.length; i++) m = Math.min(m, dist(segPt(q[i], q[(i + 1) % q.length], p), p));
    return m;
  },
  keys: e => [{ p: e.p, k: 'ins' }, ...hvSpigots(e).map(q => ({ p: P(q.p[0], q.p[1]), k: 'end' }))],
  sample: e => hvPoly(e),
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
    }
  ],
  draw(e, ...a) {
    hvDraw(e, ...a);
    if (e.kind === 'ahu') climDrawPorts(e, a[2]);
  },
  portsOf: hvPorts,
  followPorts: hvFollow,
  k3: e => [hvZ(e), sysOf(e.sys || e.sysS || '').col, sysOf(e.sysE || '').col, S.ceil, ahuReady(ahuGeo(e)), avSlabU()],
  build3(e) {
    const mb = MB(xfLocal(e, hvZ(e)));
    hvBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: e.kind !== 'sil' });
  },
  group: e =>
    e.kind === 'ahu'
      ? ahuOf(e).n
      : e.kind === 'sil'
        ? silName(e)
        : isRF(e.kind)
          ? rfLabel(e)
          : e.kind === 'red' || e.kind === 'tee'
            ? hvLabel(e)
            : e.kind === 'dbox'
              ? `Распределительный короб ${dbDim(e).map(fmt).join('×')}`
              : 'Адаптер решётки',
  label: hvLabel,
  checks: hvChecks,
  panel(e) {
    const sysOpts = [['', '—'], ...S.vent.systems.map(s => [s.id, `${s.id} · ${s.name}`])];
    if (e.kind === 'dbox') return dbPanel(e, sysOpts);
    const rows = isRF(e.kind)
      ? rfRows(e, sysOpts)
      : e.kind === 'ahu'
        ? [
            ['Модель', 'model', 's', Object.entries(AHU_CAT).map(([k, v]) => [k, v.n])],
            ['Расход, м³/ч', 'flow', 'n'],
            ...ahuRows(e),
            [
              'Положение',
              'vert',
              's',
              [
                ['', 'как у модели'],
                ['0', 'горизонтально (под потолком)'],
                ['1', 'вертикально (патрубки вверх)']
              ]
            ],
            ['Система притока', 'sysS', 's', sysOpts],
            ['Система вытяжки', 'sysE', 's', sysOpts],
            ['Отметка низа, мм', 'z', 'n'],
            ['Поворот, °', 'rotd', 'n'],
            ['Обозначение', 'name', 't']
          ]
        : e.kind === 'red' || e.kind === 'tee'
          ? [
              [e.kind === 'red' ? 'Больший Ø' : 'Ø магистрали', 'd', 's', FIT_D.map(d => [d, 'Ø' + d])],
              [e.kind === 'red' ? 'Меньший Ø' : 'Ø ответвления', 'd2', 's', FIT_D.map(d => [d, 'Ø' + d])],
              ...(e.kind === 'tee'
                ? [
                    [
                      'Угол ответвления',
                      'ang',
                      's',
                      [
                        [90, '90°'],
                        [45, '45°']
                      ]
                    ],
                    ['Крестовина (два ответвления)', 'cross', 'b'],
                    ['Штаны (две ветви Ø ответвления)', 'pants', 'b'],
                    ...(e.pants
                      ? [
                          [
                            'Угол ветви α от оси',
                            'pa',
                            's',
                            [
                              [30, '30°'],
                              [45, '45°']
                            ]
                          ]
                        ]
                      : [])
                  ]
                : [['Односторонний (одна образующая прямая)', 'one', 'b']]),
              ['Система', 'sys', 's', sysOpts],
              ['Отметка оси, мм', 'z', 'n'],
              ['Поворот, °', 'rotd', 'n']
            ]
          : e.kind === 'sil'
            ? [
                ['Ø подключения', 'd', 's', SIL_D.map(d => [d, 'Ø' + d])],
                ['Длина, мм', 'L', 's', SIL_L.map(l => [l, String(l)])],
                ['Система', 'sys', 's', sysOpts],
                ['Отметка оси, мм', 'z', 'n'],
                ['Поворот, °', 'rotd', 'n']
              ]
            : [
                [
                  'Установка',
                  'mount',
                  's',
                  [
                    ['ceil', 'в потолке (решётка вниз)'],
                    ['wall', 'в стене / коробе (решётка в помещение)']
                  ]
                ],
                ...(e.mount === 'wall'
                  ? []
                  : [
                      [
                        'Решётка',
                        'gr',
                        's',
                        [
                          ['', 'щелевая с адаптером'],
                          ['fg_vp23', 'линейная вытяжка Fergipps ВП23 (щель 23,7 мм, воздуховод сбоку)']
                        ]
                      ]
                    ]),
                ['Длина, мм', 'L', 'n'],
                [e.mount === 'wall' ? 'Высота короба, мм' : 'Ширина, мм', 'W', 'n'],
                [e.mount === 'wall' ? 'Глубина короба, мм' : 'Высота, мм', 'H', 'n'],
                ['Патрубков', 'n', 'n'],
                ['Ø патрубков', 'd', 's', [100, 125, 160, 200].map(d => [d, 'Ø' + d])],
                [
                  'Подвод',
                  'conn',
                  's',
                  [
                    ['top', 'сверху'],
                    ['side', e.mount === 'wall' ? 'сзади' : 'сбоку']
                  ]
                ],
                ['Щелей', 'slots', 'n'],
                ['Ширина щели, мм', 'sw', 's', [20, 25, 30].map(v => [v, String(v)])],
                ['Расход, м³/ч', 'flow', 'n'],
                ['Система', 'sys', 's', sysOpts],
                [e.mount === 'wall' ? 'Отметка низа решётки, мм' : 'Отметка низа (потолок), мм', 'z', 'n'],
                ['Поворот, °', 'rotd', 'n']
              ];
    const sp = hvSpigots(e);
    const chk = hvChecks(e);
    return xGroups(e, [
      [HV_KIND[e.kind], esc(XT.hvu.group(e)), rows],
      ...(hvSecRows(e) ? [['Сечения патрубков', 'круглое Ø / прямоугольное Ш×В', hvSecRows(e)]] : []),
      ...(ahuInfo(e) ? [['По листу производителя', '', ahuInfo(e)]] : []),
      ...(e.kind === 'ahu' ? [['Питание', powerNear(e) ? 'есть' : 'нет', powerRows(e)]] : []),
      ...(e.kind === 'ahu'
        ? [
            [
              'Управление',
              climCtlSummary(e),
              (e.tsens == null && (e.tsens = true),
              xRows(e, [['Канальный датчик Т притока', 'tsens', 'b']]) + climCtlRows(e))
            ]
          ]
        : []),
      [
        'Патрубки',
        `${sp.length}`,
        sp
          .map(q =>
            cR(
              q.n,
              `${q.shape === 'rect' ? `${q.w}×${q.hh}` : 'Ø' + q.d}${q.sys ? ' · ' + esc(q.sys) : ''}${q.sys !== null && !spigotLinked(q) ? ' · свободен' : ''}`
            )
          )
          .join('')
      ],
      ['Выноска', '', `<dt></dt><dd style="text-align:left;white-space:pre-line">${esc(hvLabel(e))}</dd>`],
      ['Проверки', '', chk.map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`).join('') || cR('Нормы', '✓')]
    ]);
  },
  onSet(e, p, v) {
    if (e.kind === 'dbox') dbOnSet(e, p, v);
    hvSecOnSet(e, p, v);
    if (p === 'sgn' || p === 'ang' || p === 'off') e[p] = +v;
    if (p === 'model') {
      const a = AHU_CAT[v];
      if (a) e.flow = a.q;
      delete e.z;
      // the spigots of another model: its own forms and sizes
      delete e.sp;
      delete e.etb;
      ahuExecSet(e);
    }
    if (p === 'exec' && v === '') delete e.exec;
    if (p.startsWith('ctl.')) climSync(e);
    if (p === 'vert') {
      delete e.z;
      if (v === '') delete e.vert;
    }
    if (p === 'mount') {
      delete e.z;
      if (v === 'ceil') delete e.mount;
    }
  },
  action(e, a) {
    if (e.kind === 'dbox' && dbAction(e, a)) return;
    if (a === 'unitpwr') addPower(e);
    if (a === 'hvflex' || a === 'hvrigid') {
      const n = flexConnect(e, null, { rigid: a === 'hvrigid' });
      log(n ? `Подводок: ${n}` : flexConnect.why, !n);
    }
  },
  fields: () => [],
  spec(e, put) {
    const S_ = 'Вентиляция';
    const one = (k, name, u = 'шт', q = 1) =>
      put(S_, k, { name, u }, r => {
        r.q += q;
        r.ids.push(e.id);
      });
    if (e.kind === 'ahu') {
      const a = ahuOf(e);
      one('hvahu' + e.model, `Приточно-вытяжная установка с рекуператором ${a.n}, ${fmt(a.q)} м³/ч`);
      climSpec(e, put);
      if (e.tsens !== false) one('hvtsens', 'Датчик температуры канальный (приточный воздух)');
      const g = ahuGeo(e);
      if (!g) one('hvahdr', 'Сифон дренажный Ø32 для конденсата рекуператора, комплект', 'компл');
      else if (g.drain)
        one('hvahdr' + g.drain.d, `Сифон дренажный Ø${g.drain.d} для конденсата рекуператора, комплект`, 'компл');
      if (a.mount !== 'floor') {
        const b = (g && g.bolt) || 'М8';
        one('hvahang' + (b === 'М8' ? '' : b), `Подвес установки: шпилька ${b} + виброизолятор, комплект`, 'компл');
      }
      for (const q of hvSpigotsL(e)) {
        const t = q.shape === 'rect' ? `${q.w}×${q.hh}` : `Ø${q.d}`;
        one(t === `Ø${a.d}` ? 'hvavib' : 'hvavib' + t, `Вставка гибкая (антивибрационная) ${t}`);
      }
    } else if (isRF(e.kind)) {
      const r = rfSpec(e);
      one(r.k, r.name);
    } else if (e.kind === 'red' || e.kind === 'tee')
      one(
        `hvfit${e.kind}${e.d}-${e.d2}-${e.ang || 90}-${e.cross ? 1 : 0}${e.pants ? 'p' + pantsA(e) : ''}${e.one ? 'o' : ''}`,
        `${hvLabel(e)}, оцинкованная сталь, t=${String(nvSheetRound(Math.max(+e.d || 200, +e.d2 || 160), true)).replace('.', ',')} мм`
      );
    else if (e.kind === 'sil') {
      const rs = hvSec(e, 'io', 'Ø' + (+e.d || 160));
      if (rs.shape === 'rect')
        one(`hvsil${rs.w}x${rs.h}-${e.L}`, `Шумоглушитель прямоугольный ${rs.w}×${rs.h}/${+e.L || 900}`);
      else one(`hvsil${e.d}-${e.L}`, `Шумоглушитель круглый CSR ${+e.d || 160}/${+e.L || 900}`);
    } else if (e.kind === 'dbox') {
      const nm = dbSpecName(e);
      one('hvdb' + nm, nm);
      one('hvdbhang', 'Подвес короба: шпилька М8 + уголок, комплект', 'компл');
      if (e.damp)
        for (const o of e.outs || []) {
          const t = dbSec(o.sec).txt;
          one('hvdbdamp' + t, `Клапан дроссельный ${t} (балансировка выхода короба)`);
        }
    } else if (plenGr(e)) {
      const p = plenGr(e).p,
        L = hvDim(e)[0];
      const row = (k, name, u, f) =>
        put('Вентиляция', k, { name, u }, r => {
          f(r);
          r.ids.push(e.id);
        });
      row('fgv' + p.id, `Fergipps ${p.name}`, 'м', r => (r.q = Math.round((r.q + L / 1000) * 1000) / 1000));
      row('fgvb' + p.id, `Fergipps ${p.name} — хлыстов по ${fmt(p.len)} мм (длину уточнить, запас 8 %)`, 'шт', r => {
        r.L = (r.L || 0) + L;
        r.q = Math.ceil((r.L * 1.08) / p.len);
      });
      one('fgvc' + p.id, `Заглушка торцевая для «${p.name}», пара (уточнить)`, 'компл');
      const sc = hvSec(e, 'conn', hvSecDef(e, 'conn'));
      row(
        'fgvs' + sc.txt,
        `Врезка боковая ${sc.txt} в линейную вытяжку`,
        'шт',
        r => (r.q += Math.max(1, Math.round(+e.n || 2)))
      );
    } else {
      const s = plenSlot(e);
      const [L, W, H] = hvDim(e);
      one(
        `hvpl${L}-${W}-${H}-${e.n}-${e.d}`,
        `Адаптер решётки (камера) ${fmt(L)}×${fmt(W)}×${fmt(H)}, ${Math.round(+e.n || 2)} патр. Ø${+e.d || 125}`
      );
      one(
        `hvsl${e.mount === 'wall' ? 'w' : ''}${s.L}-${s.ns}-${s.sw}`,
        `Решётка щелевая ${e.mount === 'wall' ? 'настенная ' : ''}${fmt(s.L)} мм, ${s.ns} щ. × ${s.sw} мм`
      );
    }
  }
};

/* ---------- an air handling unit with the model of the maker ---------- */
/** The execution (left / right) of a newly chosen machine: the one of its drawing; a machine with a single execution has none. */
function ahuExecSet(e) {
  delete e.exec;
  const g = ahuGeo(e);
  if (g && g.exec) e.exec = g.exec;
}
/** Rows of the properties of a machine with its model: the execution, the additional extract, the service zone on the plan. */
function ahuRows(e) {
  const g = ahuGeo(e);
  if (!g) return [];
  return [
    ...(g.exec
      ? [['Исполнение', 'exec', 's', [...(g.old ? [['', 'как в прежнем проекте']] : []), ...Object.entries(AHU_EXEC)]]]
      : []),
    ...(g.hasEtb ? [['Доп. вытяжка ETB Ø125', 'etb', 'b']] : []),
    ...(g.hatch || g.zone ? [['Скрыть люк и зону обслуживания', 'noserv', 'b']] : [])
  ];
}
/** Figures of the sheet of the maker (what it does not give is said so); '' for a machine without a model. */
function ahuInfo(e) {
  const g = ahuGeo(e),
    a = ahuOf(e);
  if (!g) return '';
  const na = 'не указан производителем',
    h = g.hatch;
  return (
    cR('Корпус Д×Ш×В', `${fmt(g.L)}×${fmt(g.W)}×${fmt(g.H)} мм`) +
    cR('Длина по патрубкам', `${fmt(Math.round(g.sp.find(q => q.dir[0] > 0).x * 2))} мм`) +
    cR('Патрубок', `Ø${g.do}${g.do !== g.d ? ` — под воздуховод Ø${g.d}` : ''}`) +
    cR('Предельный расход', a.qmax ? `${fmt(a.qmax)} м³/ч` : na) +
    cR('Напор при номинале', a.pa ? `${fmt(a.pa)} Па` : na) +
    cR('Масса', a.kg ? `${String(a.kg).replace('.', ',')} кг` : na) +
    cR('Обслуживание', esc(g.side || '')) +
    (h ? cR('Люк в потолке', `${fmt(h[2] - h[0])}×${fmt(h[3] - h[1])} мм`) : '')
  );
}
/** Catalogue sizes of the machines before their models (v59.259): the places where the ducts of an older project end. */
const AHU_OLD = { 'komf-r700f': [1240, 850, 420], 'komf-r400f': [1170, 700, 310], 'brz-500rp': [1195, 787, 369] };
/** Spigots of a unit of an older project as v59.259 placed them, in the world: [{ key, p, dir }]. */
function oldSpigots(e) {
  const [L, W, H] = AHU_OLD[e.model];
  const z0 = e.z != null && isFinite(+e.z) ? hvZ(e) : Math.round(Math.min((S.ceil || 2700) + 40, avSlabU() - H - 20));
  const d = ahuOf(e).d;
  const raw = [
    ['oda', -1, -1],
    ['eha', -1, 1],
    ['sup', 1, -1],
    ['eta', 1, 1]
  ].map(([role, sx, sy]) => ({ x: sx * (L / 2 + 90), y: (sy * W) / 4, z: H / 2, dir: [sx, 0, 0], d, role }));
  return hvSecMap(e, raw).map(q => {
    const w = LP(e, q.x, q.y),
      o = LP(e, 0, 0),
      u = LP(e, q.dir[0], 0);
    return { key: q.role + ':1', p: [w.x, w.y, z0 + q.z], dir: [u.x - o.x, u.y - o.y, 0] };
  });
}
/** A duct end standing at the point p (3D): within 8 mm in the plan and 40 mm in height. */
const endAt = (d, i, p) => {
  const q = d.pts[i];
  return Math.hypot(q.x - p[0], q.y - p[1]) < 8 && Math.abs((q.z != null ? +q.z : +d.z || 0) - p[2]) < 40;
};
/**
 * A rigid duct of an older project whose spigot went aside by a few centimetres: the whole duct is shifted when its far end is
 * free, or the first run with the corner when the next leg is across it — so no jog appears at the spigot. The rest is done by hvFollow.
 */
function oldDuctShift(d, i, old, p) {
  if (d.flex) return;
  const n = d.pts.length;
  const v = [p[0] - old.p[0], p[1] - old.p[1]],
    al = v[0] * old.dir[0] + v[1] * old.dir[1],
    sx = v[0] - al * old.dir[0],
    sy = v[1] - al * old.dir[1],
    dz = p[2] - old.p[2];
  // the level rigid ducts joined end to end with this one, and whether one of their ends stands at some other spigot
  const net = [d];
  let held = false;
  for (const o of net)
    for (const k of [0, o.pts.length - 1]) {
      const q = o.pts[k],
        at = [q.x, q.y, q.z != null ? +q.z : +o.z || 0];
      if (o === d && k === i) continue;
      if (S.ents.some(u => u.type === 'hvu' && hvSpigots(u).some(x => endAt(o, k, x.p)))) held = true;
      for (const t of S.ents)
        if (t.type === 'duct' && t.pts && !net.includes(t) && [0, t.pts.length - 1].some(m => endAt(t, m, at)))
          if (t.flex || t.pts.some(x => x.z != null)) held = true;
          else net.push(t);
    }
  if (!held && net.length === 1) {
    const taps = ductPorts(d);
    for (const q of d.pts) {
      q.x += sx;
      q.y += sy;
      if (q.z != null) q.z += dz;
    }
    d.z = (+d.z || 0) + dz;
    old.p = [old.p[0] + sx, old.p[1] + sy, old.p[2] + dz];
    ductFollow(d, taps);
    return;
  }
  // a chain of level ducts without another machine goes to the new height as a whole
  if (!held && net.every(o => o.pts.every(q => q.z == null))) {
    for (const o of net) {
      const taps = ductPorts(o);
      o.z = (+o.z || 0) + dz;
      ductFollow(o, taps);
    }
    old.p = [old.p[0], old.p[1], old.p[2] + dz];
  }
  const st = i === 0 ? 1 : -1,
    b = d.pts[i + st],
    c = d.pts[i + 2 * st];
  if (n < 3 || !b || !c) return;
  const lc = Math.hypot(c.x - b.x, c.y - b.y);
  if (lc > 60 && Math.abs((c.x - b.x) * old.dir[0] + (c.y - b.y) * old.dir[1]) < 1) {
    for (const q of [d.pts[i], b]) {
      q.x += sx;
      q.y += sy;
    }
    old.p = [old.p[0] + sx, old.p[1] + sy, old.p[2]];
  }
}
/** An older project is opened: the ducts (and the drain pipe) that ended at the former places of the spigots go to the spigots of the drawing. */
function ahuAdopt(e) {
  if (e.type !== 'hvu' || e.kind !== 'ahu' || !AHU_OLD[e.model] || !e.p) return 0;
  const g = ahuGeo(e);
  if (!g) return 0;
  const now = spKeyed(e),
    links = [];
  for (const q of oldSpigots(e)) {
    const t = now.find(x => x.key === q.key);
    if (!t) continue;
    for (const d of S.ents) {
      if (d.type !== 'duct' || !d.pts || d.pts.length < 2) continue;
      for (const i of [0, d.pts.length - 1])
        if (endAt(d, i, q.p) && !endAt(d, i, t.p)) {
          const old = { p: q.p.slice(), dir: q.dir };
          oldDuctShift(d, i, old, t.p);
          links.push({ d, i, key: q.key, old });
        }
    }
  }
  // the first duct may get a point more: the ends are taken again by their side
  for (const l of links) hvFollow(e, [{ ...l, i: l.i === 0 ? 0 : l.d.pts.length - 1 }]);
  if (g.drain) {
    const [L, W] = AHU_OLD[e.model],
      o = LP(e, -L / 2 + 160, -W / 2 + 120),
      n = LP(e, g.drain.x, g.drain.y);
    for (const p of S.ents)
      if (p.pts && p.sys === 'k')
        for (const i of [0, p.pts.length - 1])
          if (p.pts[i] && dist(p.pts[i], o) < 35) {
            const q = Object.assign({}, p.pts[i], { x: n.x, y: n.y });
            if (i === 0) p.pts.unshift(q);
            else p.pts.push(q);
            break;
          }
  }
  return links.length;
}
migrate.step(() => {
  for (const e of S.ents) ahuAdopt(e);
}, 64);

/* ---------- distribution box: properties ---------- */
/** Rows of the form and size of the spigots of a unit (an air handling unit: each role, a silencer, a plenum: one). */
function hvSecRows(e) {
  if (e.kind !== 'ahu' && e.kind !== 'sil' && e.kind !== 'plen') return '';
  const roles =
    e.kind === 'ahu'
      ? [
          ['sup', 'Приток'],
          ['eta', 'Вытяжка'],
          ['oda', 'Наружный воздух'],
          ['eha', 'Выброс']
        ]
      : e.kind === 'sil'
        ? [['io', 'Вход и выход']]
        : [['conn', 'Патрубки']];
  return roles.map(([k, n]) => cR(n, dbSecInputs(`sp.${k}`, hvSec(e, k, hvSecDef(e, k)).txt))).join('');
}
/**
 * After a field of the spigot sections changed (sp.<key>.shape | d | w | h): the section is kept as one text in
 * e.sp[key].sec; a silencer and a plenum keep their round Ø in d (a rectangular one only in sp).
 */
function hvSecOnSet(e, p, v) {
  const m = p.match(/^sp\.(\w+)\.(shape|d|w|h)$/);
  if (!m || !e.sp || !e.sp[m[1]]) return;
  const key = m[1],
    k = m[2],
    o = e.sp[key];
  const q = hvSec(e, key, hvSecDef(e, key));
  delete o[k];
  const n = Math.round(+v);
  let t = q.txt;
  if (k === 'shape' && v === 'round' && q.shape === 'rect') {
    const de = Math.sqrt((4 * q.w * q.h) / Math.PI);
    t = 'Ø' + DB_D.reduce((a, d) => (Math.abs(d - de) < Math.abs(a - de) ? d : a), DB_D[0]);
  } else if (k === 'shape' && v === 'rect' && q.shape === 'round')
    t = `${q.d * 2}×${Math.max(100, Math.round(q.d / 2 / 10) * 10)}`;
  else if (k === 'd' && n > 0) t = 'Ø' + n;
  else if (k === 'w' && n > 0) t = `${n}×${q.h}`;
  else if (k === 'h' && n > 0) t = `${q.w}×${n}`;
  const r = dbSec(t);
  if (r.shape === 'round' && (e.kind === 'sil' || e.kind === 'plen')) {
    e.d = r.d;
    delete e.sp[key];
  } else o.sec = r.txt;
}
const DB_SIDE_OPTS = Object.entries(DB_SIDES).map(([k, v]) => [k, v.n]);
const dbSel = (path, v, opts) =>
  `<select data-x="${path}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
const dbTxt = (path, v, ph, w = 64) =>
  `<input type="text" data-x="${path}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" style="width:${w}px">`;
/** Properties of a distribution box: the box, the inlet, the list of outlets (face, section, offset, flow), the air. */
function dbPanel(e, sysOpts) {
  const F = dbFlow(e);
  const sp = hvSpigots(e);
  const chk = hvChecks(e);
  const vmax = +(S.vent && S.vent.vmax) || 4;
  const vtxt = v => `<span class="${v > vmax ? 'warn' : ''}">${n1(v)} м/с</span>`;
  const linked = i => {
    const q = sp.find(x => (i < 0 ? x.role === 'in' : x.i === i));
    return q && spigotLinked(q);
  };
  const outRows = (e.outs || [])
    .map((o, i) => {
      const r = F.outs[i] || { q: 0, v: 0 };
      return cR(
        `Выход ${i + 1}${linked(i) ? ' ●' : ''}`,
        `${dbSel(`outs.${i}.side`, o.side || 'F', DB_SIDE_OPTS)} ${dbSecInputs(`outs.${i}`, o.sec)} ` +
          `${dbTxt(`outs.${i}.off`, o.off, 'смещ. авто', 70)}` +
          (e.split === 'set' ? ` ${dbTxt(`outs.${i}.q`, o.q, 'м³/ч', 56)}` : '') +
          ` <button class="btn" data-xa="dbdel${i}" title="Удалить выход">✕</button>` +
          `<div style="opacity:.75;font-size:11px">${fmt(Math.round(r.q))} м³/ч · ${vtxt(r.v)}${r.set ? ' · задан' : ''}</div>`
      );
    })
    .join('');
  return xGroups(e, [
    [
      HV_KIND.dbox,
      `${dbDim(e).map(fmt).join('×')}`,
      [
        ['Длина, мм', 'L', 'n'],
        ['Ширина, мм', 'W', 'n'],
        ['Высота, мм', 'H', 'n'],
        ['Система', 'sys', 's', sysOpts],
        ['Отметка низа, мм', 'z', 'n'],
        ['Поворот, °', 'rotd', 'n'],
        ['Обозначение', 'name', 't']
      ]
    ],
    [
      'Вход',
      esc(F.inTxt),
      cR('Грань', dbSel('inlet.side', (e.inlet && e.inlet.side) || 'L', DB_SIDE_OPTS)) +
        cR('Сечение', dbSecInputs('inlet', e.inlet && e.inlet.sec)) +
        cR('Смещение, мм', dbTxt('inlet.off', e.inlet && e.inlet.off, 'по центру / авто', 110)) +
        cR('Расход на входе, м³/ч', `<input type="number" data-x="flow" data-xt="n" value="${fmt(+e.flow || 0)}">`)
    ],
    [
      'Выходы',
      `${(e.outs || []).length}`,
      outRows +
        `<div class="btnrow"><button class="btn" data-xa="dbadd">+ Выход</button>` +
        `<button class="btn" data-xa="dbflow" title="Записать расчётные расходы во входной и выходные воздуховоды, подключённые к коробу">Расходы → воздуховоды</button></div>`
    ],
    [
      'Расчёт потока',
      `${fmt(Math.round(F.Q))} м³/ч`,
      xRows(e, [
        [
          'Распределение',
          'split',
          's',
          [
            ['area', 'по площади выходов (равные скорости)'],
            ['set', 'заданные расходы, остаток — по площади']
          ]
        ],
        ['Дроссель-клапаны на выходах', 'damp', 'b']
      ]) +
        cR('Скорость во входе', vtxt(F.vin)) +
        cR('Скорость в коробе', `${n1(F.vbox)} м/с`) +
        cR('Сечения: вход / сумма выходов', `${fmt(Math.round(F.Ain * 1e4))} / ${fmt(Math.round(F.sumA * 1e4))} см²`) +
        cR('Потери давления (ориентир.)', `≈ ${fmt(Math.round(F.dp))} Па`)
    ],
    ['Выноска', '', `<dt></dt><dd style="text-align:left;white-space:pre-line">${esc(hvLabel(e))}</dd>`],
    ['Проверки', '', chk.map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`).join('') || cR('Нормы', '✓')]
  ]);
}
/** Normalisation after a field of the box changed: sections to their text, an empty offset / flow — automatic. */
/** Standard diameters for a round opening made from a rectangular one (the nearest by area). */
const DB_D = [100, 125, 160, 200, 250, 315, 355, 400];
/**
 * Section of an opening: the form (round Ø / rectangular) and its sizes — Ø, or width × height. Stored as one text
 * («Ø125» / «100×50»); the form and the sizes are only the fields that edit it.
 */
function dbSecInputs(path, sec) {
  const q = dbSec(sec);
  const num = (k, v, t) =>
    `<input type="number" data-x="${path}.${k}" data-xt="n" value="${v}" title="${t}" style="width:54px">`;
  return (
    dbSel(`${path}.shape`, q.shape, [
      ['round', 'круглое Ø'],
      ['rect', 'прямоуг.']
    ]) +
    ' ' +
    (q.shape === 'rect'
      ? `${num('w', q.w, 'Ширина, мм')}×${num('h', q.h, 'Высота, мм')}`
      : `Ø${num('d', q.d, 'Диаметр, мм')}`)
  );
}
function dbOnSet(e, p, v) {
  const m = p.match(/^(inlet|outs\.(\d+))\.(sec|off|q|shape|d|w|h)$/);
  if (!m) return;
  const o = m[2] != null ? e.outs[+m[2]] : e.inlet;
  if (!o) return;
  const k = m[3];
  if (k === 'shape' || k === 'd' || k === 'w' || k === 'h') {
    // the field wrote o[k]: turn it into the section text and drop the helper key
    delete o[k];
    const q = dbSec(o.sec);
    const n = Math.round(+v);
    if (k === 'shape' && v === 'round' && q.shape === 'rect') {
      // the round of about the same area, from the standard row
      const de = Math.sqrt((4 * q.w * q.h) / Math.PI);
      o.sec = 'Ø' + DB_D.reduce((a, d) => (Math.abs(d - de) < Math.abs(a - de) ? d : a), DB_D[0]);
    } else if (k === 'shape' && v === 'rect' && q.shape === 'round')
      o.sec = `${q.d}×${Math.max(50, Math.round(q.d / 20) * 10)}`;
    else if (k === 'd' && n > 0) o.sec = 'Ø' + n;
    else if (k === 'w' && n > 0) o.sec = `${n}×${q.h}`;
    else if (k === 'h' && n > 0) o.sec = `${q.w}×${n}`;
    return;
  }
  if (k === 'sec') o.sec = dbSec(v).txt;
  else {
    const n = parseFloat(String(v).replace(',', '.'));
    if (isFinite(n)) o[m[3]] = n;
    else delete o[m[3]];
  }
}
/** Buttons of the box: add / delete an outlet, write the flows into the connected ducts. */
function dbAction(e, a) {
  if (a === 'dbadd' || /^dbdel\d+$/.test(a)) {
    pushUndo();
    const tok = hvPorts(e);
    if (!e.outs) e.outs = [];
    if (a === 'dbadd') {
      const last = e.outs[e.outs.length - 1];
      e.outs.push({ side: last ? last.side : 'F', sec: last ? last.sec : '100×50' });
    } else e.outs.splice(+a.slice(5), 1);
    hvFollow(e, tok);
    changed();
    return true;
  }
  if (a === 'dbflow') {
    const F = dbFlow(e);
    const fl = { in: F.Q };
    for (const o of F.outs) fl[o.i] = Math.round(o.q);
    const sp = hvSpigots(e);
    let n = 0;
    pushUndo();
    for (const d of S.ents) {
      if (d.type !== 'duct' || !d.pts || d.pts.length < 2) continue;
      for (const i of [0, d.pts.length - 1]) {
        const p = d.pts[i],
          z = p.z != null ? +p.z : +d.z || 0;
        const q = sp.find(q => Math.hypot(p.x - q.p[0], p.y - q.p[1]) < 30 && Math.abs(z - q.p[2]) < 150);
        if (!q) continue;
        d.flow = Math.round(q.role === 'in' ? fl.in : fl[q.i] || 0);
        if (q.sys && !d.sys) d.sys = q.sys;
        n++;
      }
    }
    changed();
    log(n ? `Расходы записаны в воздуховоды: ${n}` : 'К патрубкам короба не подключены воздуховоды', !n);
    return true;
  }
  return false;
}

/* ---------- connections ---------- */
/**
 * The duct ends standing at the spigots of a unit (hook XT.hvu.portsOf / XT.ac.portsOf, the contract of core/xt.js):
 * [{ d: duct, i: point index, key: the key of the spigot, old: { p, dir } — the spigot as it was }]. Taken before the unit
 * changes and handed to hvFollow.
 */
export function hvPorts(e) {
  const sp = spKeyed(e);
  const out = [];
  for (const d of S.ents) {
    if (d.type !== 'duct' || !d.pts || d.pts.length < 2) continue;
    for (const i of [0, d.pts.length - 1]) {
      const p = d.pts[i],
        z = p.z != null ? +p.z : +d.z || 0;
      const q = sp.find(q => Math.hypot(p.x - q.p[0], p.y - q.p[1]) < 8 && Math.abs(z - q.p[2]) < 40);
      if (q) out.push({ d, i, key: q.key, old: { p: q.p, dir: q.dir } });
    }
  }
  return out;
}
/**
 * Spigots with a steady key: the role and the number within the role («sup:2»). A duct follows the spigot with
 * its key, not the n-th of the list: when the count of spigots changes, the others keep their ducts, and a duct
 * whose spigot is gone stays where it was.
 */
function spKeyed(e) {
  const sp = e.type === 'hvu' ? hvSpigots(e) : uiSpigots(e);
  const n = {};
  return sp.map(q => {
    const r = q.role || 'conn';
    n[r] = (n[r] || 0) + 1;
    return { ...q, key: r + ':' + n[r] };
  });
}
/**
 * Brings one end of a duct (point i of its route) to the point T = [x, y, z]; the rest of the route is kept.
 * A rigid duct keeps the directions of its runs: when the end left their line, a turn is added, and a change of height
 * becomes a vertical step. A flexible duct stretches: no new turns and no vertical steps, the height changes along
 * the run; the point where it leaves the spigot (the second one, lying on the old spigot axis within 400 mm) goes
 * with the end by the same length along the new axis, so that the straight part at the clamp stays.
 * opt.old = { p, dir } is the old spigot, opt.dir the new axis of the spigot (the exit point follows only with both).
 */
function moveDuctEnd(d, i, T, opt = {}) {
  const z0 = +d.z || 0;
  for (const p of d.pts) if (p.z == null) p.z = z0;
  const end = d.pts[i],
    j = i === 0 ? 1 : d.pts.length - 2,
    nb = d.pts[j];
  const nz = Math.round(T[2]);
  const moved = Math.hypot(end.x - T[0], end.y - T[1]) > 0.5;
  const ox = end.x,
    oy = end.y;
  end.x = T[0];
  end.y = T[1];
  if (d.flex) {
    const { old, dir } = opt;
    if (old && dir && d.pts.length >= 3) {
      const v = [nb.x - old.p[0], nb.y - old.p[1], nb.z - old.p[2]];
      const s = v[0] * old.dir[0] + v[1] * old.dir[1] + v[2] * old.dir[2];
      const perp = Math.hypot(v[0] - s * old.dir[0], v[1] - s * old.dir[1], v[2] - s * old.dir[2]);
      if (s > 0 && s <= 400 && perp < 15) {
        nb.x = T[0] + dir[0] * s;
        nb.y = T[1] + dir[1] * s;
        nb.z = Math.round(T[2] + dir[2] * s);
      }
    }
    end.z = nz;
  } else {
    // a riser at the end (points standing over the end in the plan) goes along with it
    const st = i === 0 ? 1 : -1;
    let k = i + st;
    while (k > 0 && k < d.pts.length - 1 && Math.hypot(d.pts[k].x - ox, d.pts[k].y - oy) < 5) {
      d.pts[k].x += end.x - ox;
      d.pts[k].y += end.y - oy;
      k += st;
    }
    // the straight exit out of a level spigot (the next point on the old axis within 400 mm) goes with the end when the
    // unit is only moved, so that the exit before the turn keeps its length and direction
    const ex = d.pts[k],
      { old: so, dir: sd } = opt;
    if (
      so &&
      sd &&
      ex &&
      k > 0 &&
      k < d.pts.length - 1 &&
      Math.abs(sd[2]) < 0.5 &&
      so.dir[0] * sd[0] + so.dir[1] * sd[1] > 0.99
    ) {
      const vx = ex.x - so.p[0],
        vy = ex.y - so.p[1],
        s = vx * so.dir[0] + vy * so.dir[1];
      if (s > 0 && s <= 400 && Math.abs(vx * so.dir[1] - vy * so.dir[0]) < 15) {
        ex.x += end.x - ox;
        ex.y += end.y - oy;
        k += st;
      }
    }
    const top = d.pts[k - st],
      nb = d.pts[k];
    const tx = top === end ? ox : top.x - (end.x - ox),
      ty = top === end ? oy : top.y - (end.y - oy);
    // the neighbouring run keeps its direction: when the end left its line, a turn is added
    if (moved && nb && nb !== end) {
      const wasX = Math.abs(ty - nb.y) < 1 && Math.abs(tx - nb.x) > 1,
        wasY = Math.abs(tx - nb.x) < 1 && Math.abs(ty - nb.y) > 1;
      const off = Math.abs(top.x - nb.x) > 1 && Math.abs(top.y - nb.y) > 1;
      if ((wasX || wasY) && off) {
        const c = Object.assign(wasX ? P(top.x, nb.y) : P(nb.x, top.y), { z: nb.z != null ? nb.z : z0 });
        d.pts.splice(st > 0 ? k : k + 1, 0, c);
      }
    }
    if (Math.abs(end.z - nz) > 1) {
      // the neighbour now (a turn may have been added next to the end)
      const nb = d.pts[i === 0 ? 1 : d.pts.length - 2];
      if (Math.abs(nb.z - end.z) < 1 && d.pts.length >= 2 && Math.hypot(nb.x - end.x, nb.y - end.y) > 5) {
        // the run stays level, the end comes to the new height by a vertical step (also when the unit was moved:
        // a rigid duct never slopes)
        const u = { x: nb.x - end.x, y: nb.y - end.y },
          l = Math.hypot(u.x, u.y);
        const step = Object.assign(P(end.x + u.x / l, end.y + u.y / l), { z: end.z });
        d.pts.splice(i === 0 ? 1 : d.pts.length - 1, 0, step);
      }
      end.z = nz;
    }
  }
  if (d.pts.every(p => Math.abs(p.z - d.pts[0].z) < 1)) {
    d.z = d.pts[0].z;
    for (const p of d.pts) delete p.z;
  }
}
/** The fittings that stand in a duct line: their ducts always have the Ø of the fitting. */
const INLINE_KINDS = ['red', 'tee', 'sil', ...Object.keys(RF_KIND)];
/**
 * Hook XT.hvu.followPorts / XT.ac.followPorts. After a unit changed (height, turn, size), the duct ends that stood at its spigots go with them (moveDuctEnd).
 * The section: a flexible duct is put on the spigot, so it takes the Ø of a round spigot. A rigid duct keeps its Ø,
 * except a short stub (one run) and the ducts of an inline fitting (a reducer, a tee, a silencer) — those take it:
 * on a longer run a different Ø of the spigot is a place of a transition (checks, specification, drawing).
 */
export function hvFollow(e, links) {
  const sp = spKeyed(e);
  for (const { d, i, key, old } of links) {
    const q = sp.find(x => x.key === key);
    if (!q) continue;
    // a stub is judged by its route as it was (the move may add a turn or a step to it)
    const takes = d.flex || d.pts.length <= 2 || (e.type === 'hvu' && INLINE_KINDS.includes(e.kind));
    moveDuctEnd(d, i, q.p, { old, dir: q.dir });
    if (d.flex) {
      // a hose is round: a round spigot gives it its Ø, a rectangular one gets the adapter «rectangle → round»
      if (q.shape !== 'rect' && Math.abs((+d.d || 0) - flexD(q)) > 0.5) d.d = d.w = d.hh = flexD(q);
    } else if (takes && (q.shape === 'rect') !== (d.shape === 'rect')) {
      // the form of the spigot changed: the stub takes the new section
      if (q.shape === 'rect') Object.assign(d, { shape: 'rect', d: q.d, w: q.w, hh: q.hh });
      else Object.assign(d, { shape: 'round', d: q.d, w: q.d, hh: q.d });
    } else if (q.shape !== 'rect' && d.shape !== 'rect' && takes && Math.abs((+d.d || 0) - q.d) > 0.5)
      d.d = d.w = d.hh = q.d;
    else if (q.shape === 'rect' && d.shape === 'rect' && q.w && q.hh && (d.w !== q.w || d.hh !== q.hh)) {
      d.w = q.w;
      d.hh = q.hh;
      d.d = q.d;
    }
  }
}
/* ---------- transitions of a rigid duct to a spigot of another Ø ---------- */
const TRANS_LEN = 175;
const TRANS = new WeakMap();
let SPC = { v: -1, l: [] };
/**
 * The places where a rigid round duct ends at a round spigot of another Ø: [{ i (end), d1 (duct), d2 (spigot),
 * p (the end), u (unit vector along the duct, away from the end), len }]. Such a place needs a transition d1/d2:
 * it is drawn as a short cone at the end, counted in the specification and noted by the checks. Per document version.
 */
export function ductTransitions(e) {
  if (!e.pts || e.pts.length < 2) return [];
  const k =
    documentState.docVer + '|' + JSON.stringify(e.pts) + '|' + e.z + '|' + e.shape + e.d + '|' + e.w + '|' + e.hh;
  const m = TRANS.get(e);
  if (m && m.k === k) return m.v;
  if (SPC.v !== documentState.docVer) SPC = { v: documentState.docVer, l: allSpigots() };
  const v = [];
  const s1 = trSec(e);
  for (const i of [0, e.pts.length - 1]) {
    const p = e.pts[i],
      z = p.z != null ? +p.z : +e.z || 0;
    const q = SPC.l.find(
      q =>
        Math.hypot(p.x - q.p[0], p.y - q.p[1]) < 8 &&
        Math.abs(z - q.p[2]) < 40 &&
        // a hose on a rectangular spigot always has the adapter «rectangle → round»
        (e.flex ? q.shape === 'rect' : trDiff(s1, trSec(q)))
    );
    if (!q) continue;
    // towards the first point that is further than a few millimetres (not the 1 mm point of a vertical step)
    const seq = i === 0 ? e.pts.slice(1) : e.pts.slice(0, -1).reverse();
    const w3 = n => [n.x - p.x, n.y - p.y, (n.z != null ? +n.z : +e.z || 0) - z];
    const nb = seq.find(n => Math.hypot(...w3(n)) > 20);
    if (!nb) continue;
    const w = w3(nb),
      l = Math.hypot(...w);
    const s2 = trSec(q);
    const t = {
      i,
      d1: +e.d,
      d2: +q.d,
      s1,
      s2,
      w1: s1.shape === 'rect' ? s1.w : s1.d,
      w2: s2.shape === 'rect' ? s2.w : s2.d,
      p: [p.x, p.y, z],
      flex: !!e.flex,
      u: w.map(c => c / l),
      len: Math.min(TRANS_LEN, l * 0.9),
      loft: ductTransition3
    };
    t.name = trName(t);
    v.push(t);
  }
  TRANS.set(e, { k, v });
  return v;
}
/** Section of a duct or a spigot for the transitions: { shape: 'round', d } or { shape: 'rect', w, hh }. */
function trSec(o) {
  return o.shape === 'rect' ? { shape: 'rect', w: +o.w, hh: +o.hh } : { shape: 'round', d: +o.d };
}
/** Whether two sections differ (a transition is needed between them). */
function trDiff(a, b) {
  if (a.shape !== b.shape) return true;
  return a.shape === 'rect' ? Math.abs(a.w - b.w) > 0.5 || Math.abs(a.hh - b.hh) > 0.5 : Math.abs(a.d - b.d) > 0.5;
}
/** The name of a section: «Ø160» or «400×200». */
export function trLabel(s) {
  return s.shape === 'rect' ? `${s.w}×${s.hh}` : `Ø${s.d}`;
}
/** The name of a transition between two sections: round–round «Ø200/Ø160» (larger first), otherwise «400×200/Ø160». */
export function trName(t) {
  const a = t.s1,
    b = t.s2;
  if (a.shape === 'round' && b.shape === 'round') return `Ø${Math.max(a.d, b.d)}/Ø${Math.min(a.d, b.d)}`;
  const ar = s => (s.shape === 'rect' ? s.w * s.hh : Math.PI * (s.d / 2) ** 2);
  const [x, y] = a.shape !== b.shape ? (a.shape === 'rect' ? [a, b] : [b, a]) : ar(a) >= ar(b) ? [a, b] : [b, a];
  return `${trLabel(x)}/${trLabel(y)}`;
}
/* ---------- taps follow their main ---------- */
/**
 * Hook XT.duct.portsOf. The ends of the taps (ducts with tap: true) lying on the axis of a main duct: [{ d: tap, i: end, seg, u }] with
 * the number of the run of the main and the parameter along it. Taken before the main changes (XT.duct.portsOf).
 */
export function ductPorts(m) {
  if (m.type !== 'duct' || m.flex || m.tap || m.link || !m.pts || m.pts.length < 2) return [];
  const out = [];
  for (const t of S.ents) {
    if (t === m || t.type !== 'duct' || !t.tap || !t.pts || t.pts.length < 2) continue;
    let best = null;
    for (const i of [0, t.pts.length - 1]) {
      const p = t.pts[i],
        z = p.z != null ? +p.z : +t.z || 0;
      for (let k = 1; k < m.pts.length; k++) {
        const a = m.pts[k - 1],
          b = m.pts[k];
        const c = segPt(a, b, p),
          dd = dist(c, p),
          l = dist(a, b);
        const u = l > 1e-6 ? dist(a, c) / l : 0;
        const za = a.z != null ? +a.z : +m.z || 0,
          zb = b.z != null ? +b.z : +m.z || 0;
        if (
          dd < 8 &&
          (Math.abs(z - (za + (zb - za) * u)) < 40 || Math.abs(z - axisZAt(m, c)) < 40) &&
          (!best || dd < best.dd)
        )
          best = { d: t, i, seg: k, u, dd };
      }
    }
    if (best) out.push({ d: t, i: best.i, seg: best.seg, u: best.u });
  }
  return out;
}
/** Hook XT.duct.followPorts. After the main changed: the ends of its taps go to the same run and parameter. */
export function ductFollow(m, links) {
  for (const { d, i, seg, u } of links) {
    const k = Math.min(seg, m.pts.length - 1);
    if (k < 1) continue;
    const a = m.pts[k - 1],
      b = m.pts[k];
    const x = a.x + (b.x - a.x) * u,
      y = a.y + (b.y - a.y) * u;
    moveDuctEnd(d, i, [x, y, axisZAt(m, { x, y })]);
  }
}
/** The height of the drawn axis of a duct (its 3D path with the detours under beams) at the plan point c. */
function axisZAt(d, c) {
  const q = ductPath3(d);
  let best = null;
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1],
      b = q[i],
      lh = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (lh < 1) continue;
    const t = Math.max(0, Math.min(1, ((c.x - a[0]) * (b[0] - a[0]) + (c.y - a[1]) * (b[1] - a[1])) / (lh * lh)));
    const dd = Math.hypot(a[0] + (b[0] - a[0]) * t - c.x, a[1] + (b[1] - a[1]) * t - c.y);
    if (!best || dd < best.dd - 0.5) best = { dd, z: a[2] + (b[2] - a[2]) * t };
  }
  return best ? best.z : q[0][2];
}
/** The nearest point on the rigid ducts of a system (or any, if the system has none near). */
function nearMain(q, sys, maxD = 6000, skip) {
  let best = null;
  for (const d of S.ents) {
    if (d.type !== 'duct' || d.flex || d.tap || d.link || !visible(d) || d.pts.length < 2) continue;
    if (skip && skip.has(d)) continue;
    for (let i = 1; i < d.pts.length; i++) {
      const c = segPt(d.pts[i - 1], d.pts[i], P(q.p[0], q.p[1]));
      const z = axisZAt(d, c);
      const dd = Math.hypot(c.x - q.p[0], c.y - q.p[1]);
      if (dd > maxD) continue;
      // not behind the spigot
      const fw = (c.x - q.p[0]) * q.dir[0] + (c.y - q.p[1]) * q.dir[1] + (z - q.p[2]) * q.dir[2];
      if (fw < -0.35 * Math.hypot(dd, z - q.p[2]) - 1) continue;
      // a main of the spigot's own system wins over any nearer one
      const rank = dd + (sys && d.sys !== sys ? 1e6 : 0);
      if (!best || rank < best.rank) best = { d, c, z, dd, rank };
    }
  }
  return best;
}
/** The straight exit of a rigid duct out of a spigot before it turns, mm: 100–150, half the way ahead within that. */
const rigidExit = ahead => Math.max(100, Math.min(150, ahead * 0.5));
/** The flexible duct path from a spigot to a point on the main: out of the spigot, then to the main's axis. */
function flexPath(q, m, rigid) {
  const T = q.p;
  if (!rigid) {
    // flexible: straight out of the spigot (long enough for a bend of radius ≥ Ø), then one smooth bend to the main
    const ahead = (m.c.x - T[0]) * q.dir[0] + (m.c.y - T[1]) * q.dir[1] + (m.z - T[2]) * q.dir[2];
    const want = (q.shape === 'rect' ? TRANS_LEN : 0) + 2 * flexD(q) + 20;
    // a main close ahead: out up to its level, then one bend (the whole height gives the bend its room)
    const out = ahead > 60 ? Math.min(want, ahead) : want;
    const A = [T[0] + q.dir[0] * out, T[1] + q.dir[1] * out, T[2] + q.dir[2] * out];
    const C = [m.c.x, m.c.y, m.z];
    return Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]) > 5 ? [T, A, C] : [T, C];
  }
  // straight out of the spigot first, but not past the main when it lies ahead
  const ahead = (m.c.x - T[0]) * q.dir[0] + (m.c.y - T[1]) * q.dir[1] + (m.z - T[2]) * q.dir[2];
  const out = rigidExit(ahead > 60 ? ahead : Infinity);
  const A = [T[0] + q.dir[0] * out, T[1] + q.dir[1] * out, T[2] + q.dir[2] * out];
  const pts = [T, A];
  if (Math.abs(q.dir[2]) > 0.5) {
    // a spigot on top: up to the main's height, then across
    const zz = q.dir[2] > 0 ? Math.max(A[2], m.z) : Math.min(A[2], m.z);
    pts.push([A[0], A[1], zz]);
  } else {
    pts.push([A[0], A[1], m.z]);
  }
  pts.push([m.c.x, m.c.y, m.z]);
  // drop repeated points
  const o = [];
  for (const p of pts) {
    const l = o[o.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 5) o.push(p);
  }
  return o;
}
/** Runs one flexible duct to every free spigot of the unit. Returns how many were made. */
/** The Ø of a hose put on a spigot: the spigot's own, for a rectangular one the standard Ø of about the same area. */
function flexD(q) {
  // a spigot of a Ø that no hose has (Gree D5: Ø185) takes the next standard one
  if (q.shape !== 'rect') return q.d === 185 ? 200 : q.d;
  const de = Math.sqrt((4 * q.w * q.hh) / Math.PI);
  return DB_D.reduce((a, d) => (Math.abs(d - de) < Math.abs(a - de) ? d : a), DB_D[0]);
}
/** Free spigots of other equipment a connection may go to (not the street side of an air handling unit). */
function freeSpigots(except, rigid) {
  return allSpigots().filter(q => q.e !== except && q.role !== 'oda' && q.role !== 'eha' && !spigotLinked(q));
}
/** The path between two spigots: out of each along its axis; a rigid run keeps to the axes of the plan. */
function spigotPath(a, b, rigid) {
  const o = q => (rigid ? rigidExit(Infinity) : (q.shape === 'rect' ? TRANS_LEN : 0) + 100 + flexD(q) * 0.4);
  const A1 = [a.p[0] + a.dir[0] * o(a), a.p[1] + a.dir[1] * o(a), a.p[2] + a.dir[2] * o(a)],
    B1 = [b.p[0] + b.dir[0] * o(b), b.p[1] + b.dir[1] * o(b), b.p[2] + b.dir[2] * o(b)];
  const pts = [a.p, A1];
  if (rigid) {
    pts.push([B1[0], A1[1], A1[2]], [B1[0], B1[1], A1[2]]);
  } else if (Math.abs(A1[2] - B1[2]) > 40) pts.push([(A1[0] + B1[0]) / 2, (A1[1] + B1[1]) / 2, Math.max(A1[2], B1[2])]);
  pts.push(B1, b.p);
  const out = [];
  for (const p of pts) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 5) out.push(p);
  }
  return out;
}
/**
 * Connects every free round spigot of the unit: to the nearest main duct or to the nearest free spigot of other
 * equipment (an adapter to a ducted air conditioner, a silencer to an air handling unit…), whichever is closer;
 * the own system is preferred. Returns how many connections were made; flexConnect.why says why none.
 */
export function flexConnect(e, main, opt = {}) {
  const all = (e.type === 'hvu' ? hvSpigots(e) : uiSpigots(e)).filter(q => q.role !== 'oda' && q.role !== 'eha');
  const round = all;
  const sp = round.filter(q => !spigotLinked(q));
  flexConnect.why = !all.length
    ? 'У оборудования нет патрубков: выберите камеру с патрубками в свойствах'
    : !sp.length
      ? 'Все патрубки уже подключены'
      : 'Рядом (до 6 м) нет ни воздуховода, ни свободного патрубка другого оборудования';
  if (!sp.length) return 0;
  const maxD = 6000;
  const others = main ? [] : freeSpigots(e, opt.rigid);
  const used = new Set(),
    made = new Set();
  let n = 0;
  for (const q of sp) {
    let m = null;
    if (main) {
      for (let i = 1; i < main.pts.length; i++) {
        const c = segPt(main.pts[i - 1], main.pts[i], P(q.p[0], q.p[1]));
        const dd = dist(c, P(q.p[0], q.p[1]));
        if (!m || dd < m.dd) m = { d: main, c, z: axisZAt(main, c), dd, rank: dd };
      }
    } else m = nearMain(q, q.sys, maxD, made);
    // a free spigot of other equipment, if nearer
    let t = null;
    for (const o of others) {
      if (used.has(o)) continue;
      const dd = Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1], o.p[2] - q.p[2]);
      if (dd > maxD) continue;
      // not behind either spigot: the run must leave each of them forwards
      const fwd = (a, b) => (b.p[0] - a.p[0]) * a.dir[0] + (b.p[1] - a.p[1]) * a.dir[1] + (b.p[2] - a.p[2]) * a.dir[2];
      if (fwd(q, o) < -0.35 * dd || fwd(o, q) < -0.35 * dd) continue;
      // two grilles are never joined to each other, nor two things of different systems
      const term = x => x.e.type === 'hvu' && x.e.kind === 'plen';
      const mach = x => x.e.type === 'ac' || (x.e.type === 'hvu' && x.e.kind === 'ahu');
      if (term(q) && term(o)) continue;
      // a grille or a part joined to a machine takes its system; anything else must already agree
      if (q.sys && o.sys && q.sys !== o.sys && !(mach(q) || mach(o))) continue;
      if (mach(q) && mach(o) && q.sys && o.sys && q.sys !== o.sys) continue;
      const rank = dd;
      if (!t || rank < t.rank) t = { o, dd, rank };
    }
    if (t && (!m || t.dd < m.dd || t.rank < m.rank)) m = null;
    else t = null;
    if (!m && !t) continue;
    if (!n) pushUndo();
    let path, sys;
    if (t) {
      used.add(t.o);
      path = spigotPath(q, t.o, opt.rigid);
      // the terminal side takes the system of the machine it is fed from
      const src = [q, t.o].find(x => x.e.type === 'ac' || (x.e.type === 'hvu' && x.e.kind === 'ahu')) || t.o;
      sys = src.sys || q.sys || t.o.sys || S.vent.cur;
      // the grille or the part takes the system of the machine it is fed from
      for (const x of [q, t.o]) if (x.e.type === 'hvu' && x.e.kind !== 'ahu' && sys) x.e.sys = sys;
    } else {
      path = flexPath(q, m, opt.rigid);
      sys = q.sys || m.d.sys;
    }
    const pts = path.map(p => {
      const v = P(Math.round(p[0]), Math.round(p[1]));
      v.z = Math.round(p[2]);
      return v;
    });
    const made1 = addEnt({
      type: 'duct',
      ...(opt.rigid ? { rigid: true } : { flex: true }),
      ...(t ? { link: true } : { tap: true }),
      pts,
      // a rigid duct takes the section of the spigot: round Ø or rectangular W × H
      ...(q.shape === 'rect' && opt.rigid
        ? { shape: 'rect', d: q.d, w: q.w, hh: q.hh }
        : { shape: 'round', d: flexD(q), w: flexD(q), hh: flexD(q) }),
      z: pts[0].z,
      sys,
      flow: Math.round((+e.flow || (m && +m.d.flow) || 0) / Math.max(1, sp.length)),
      mat: opt.rigid ? 'Оцинкованная сталь' : 'Гибкий алюминиевый',
      ins: 0,
      from: null,
      to: null,
      layer: ensureLayer('Вентиляция')
    });
    made.add(made1);
    n++;
  }
  if (n) changed();
  return n;
}
flexConnect.why = '';
/** The axis height of a duct: the height of its longest horizontal run. */
export function ductAxisZ(e) {
  const q = ductPath3(e);
  let best = q[0][2],
    bl = -1;
  for (let i = 1; i < q.length; i++) {
    if (Math.abs(q[i][2] - q[i - 1][2]) > 1) continue;
    const l = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    if (l > bl) {
      bl = l;
      best = q[i][2];
    }
  }
  return best;
}
/** Bend angles of a duct with a 3D path (per-point heights), rounded to 15°. */
function ductBends3(e) {
  const q = ductPath3(e),
    out = [];
  for (let i = 1; i < q.length - 1; i++) {
    const u = [q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]],
      v = [q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1], q[i + 1][2] - q[i][2]];
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    if (lu < 1 || lv < 1) continue;
    const cs = Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv));
    const a = Math.round((Math.acos(cs) * 180) / Math.PI / 15) * 15;
    if (a >= 15) out.push(a);
  }
  return out;
}
/** Spigots of other units (ducted air conditioners with chambers) — filled by air-conditioners.js. */
export const hvHooks = { acSpigots: null };
const uiSpigots = e => (e.type === 'ac' && hvHooks.acSpigots ? hvHooks.acSpigots(e) : []);
/** All spigots of the model, for the duct command and the snaps. */
export function allSpigots() {
  const out = [];
  for (const e of S.ents) {
    if (!visible(e)) continue;
    if (e.type === 'hvu') out.push(...hvSpigots(e));
    else if (e.type === 'ac') out.push(...uiSpigots(e));
  }
  return out;
}
export function spigotAt(p, r, skip) {
  // the whole spigot counts (its tube from the body to the end) plus 12 px on the screen — never a fixed distance in
  // mm: zoomed in, a click 100 mm in front of a spigot is far from it
  const tol = r != null ? r : 12 / (view.k || 1);
  let best = null,
    bd = Infinity;
  for (const q of allSpigots()) {
    if (skip && skip(q)) continue;
    const hl = Math.hypot(q.dir[0], q.dir[1]);
    const tip = P(q.p[0], q.p[1]);
    const base = hl > 0.3 ? P(q.p[0] - (q.dir[0] / hl) * 110, q.p[1] - (q.dir[1] / hl) * 110) : tip;
    const rr = (q.shape === 'rect' ? q.w : q.d) / 2;
    const d = Math.max(0, dist(segPt(base, tip, p), p) - rr);
    if (d < tol && d + dist(tip, p) * 0.01 < bd) {
      bd = d + dist(tip, p) * 0.01;
      best = q;
    }
  }
  return best;
}

/* ---------- labels ---------- */
/** The label text of a ventilation element, or null. */
export function ventLabel(t, short) {
  if (!t) return null;
  if (t.type === 'duct') return t.shape === 'rect' ? `${fmt(t.w)}×${fmt(t.hh)}` : `Ø${fmt(t.d)}`;
  if (t.type === 'hvu') return hvLabel(t, short);
  if (t.type === 'ac' && hvHooks.acLabel) return hvHooks.acLabel(t, short);
  return null;
}
/** Anchor of an element's leader on the plan. */
function labelAnchor(t) {
  if (t.type === 'duct') {
    let bi = 0,
      bl = -1;
    for (let i = 1; i < t.pts.length; i++) {
      const l = dist(t.pts[i - 1], t.pts[i]);
      if (l > bl) {
        bl = l;
        bi = i;
      }
    }
    const a = t.pts[bi - 1] || t.pts[0],
      b = t.pts[bi] || t.pts[0];
    return P((a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  return t.p;
}
/**
 * Puts a leader on every ventilation element of the shown systems that has none (rigid ducts longer than 600 mm,
 * units, ducted air conditioners): the text shelf goes to the free side among 8 directions so that the boxes do
 * not overlap each other. Returns the number of leaders added.
 */
export function labelSystems(ids) {
  const els = S.ents.filter(
    t =>
      visible(t) &&
      (ids ? ids.has(t.id) : true) &&
      ((t.type === 'duct' && !t.flex && ductLen3(t) > 600) ||
        t.type === 'hvu' ||
        (t.type === 'ac' && t.kind === 'duct'))
  );
  const have = new Set(query('note', n => n.target != null).map(n => n.target));
  const todo = els.filter(t => !have.has(t.id));
  if (!todo.length) return 0;
  pushUndo();
  const boxes = [];
  for (const n of query('note'))
    if (n.p) boxes.push({ x0: n.p.x - 50, y0: n.p.y - 50, x1: n.p.x + 1600, y1: n.p.y + 600 });
  const hit = b => boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  let n = 0;
  for (const t of todo) {
    const a = labelAnchor(t);
    const txt = ventLabel(t) || '';
    const lines = txt.split('\n');
    const w = Math.max(...lines.map(l => l.length)) * 95 + 200,
      h = lines.length * 230 + 120;
    let pick = null;
    for (const R of [900, 1400, 2000, 2800])
      for (let k = 0; k < 8 && !pick; k++) {
        const an = (k * Math.PI) / 4 + Math.PI / 4;
        const p = P(a.x + Math.cos(an) * R, a.y + Math.sin(an) * R);
        const b = { x0: p.x - 50, y0: p.y - h, x1: p.x + w, y1: p.y + 50 };
        if (!hit(b)) pick = { p, b };
      }
    if (!pick) pick = { p: P(a.x + 900, a.y + 900), b: { x0: a.x + 850, y0: a.y, x1: a.x + 900 + w, y1: a.y + 950 } };
    boxes.push(pick.b);
    addEnt({ type: 'note', target: t.id, a, p: pick.p, text: '', auto: 'vent', layer: ensureLayer('Аннотации') });
    n++;
  }
  changed();
  return n;
}
/** Elements of the ventilation and air conditioning (for the scheme sheet). */
function ventIds() {
  return S.ents
    .filter(
      e =>
        visible(e) &&
        (e.type === 'duct' ||
          e.type === 'hvu' ||
          e.type === 'acl' ||
          e.type === 'ac' ||
          (e.type === 'dev' && e.kind && /^v/.test(e.kind)) ||
          e.type === 'vshaft')
    )
    .map(e => e.id);
}

/* ---------- commands ---------- */
/** The command of an equipment part: «kind» is ahu, sil, red, tee, plen, dbox or one of the rectangular fittings. */
export function mkHvu(kind0) {
  const kind = kind0 || 'ahu';
  let rot = mkHvu['r' + kind] || 0,
    o = mkHvu['o' + kind] || {},
    dk = null;
  const base = p => {
    const e = {
      type: 'hvu',
      kind,
      p,
      rot,
      ...(o.z != null ? { z: o.z } : {}),
      ...(kind === 'ahu' && o.vert != null ? { vert: o.vert } : {}),
      ...(kind === 'ahu'
        ? {
            model: o.model || 'komf-r700f',
            flow: AHU_CAT[o.model || 'komf-r700f'].q,
            ...(((libModelInfo(AHU_CAT[o.model || 'komf-r700f'].mdl) || {}).meta || {}).exec
              ? { exec: libModelInfo(AHU_CAT[o.model || 'komf-r700f'].mdl).meta.exec }
              : {}),
            sysS: S.vent.systems.find(s => /прит/i.test(s.kind))?.id || '',
            sysE: S.vent.systems.find(s => /выт/i.test(s.kind))?.id || ''
          }
        : isRF(kind)
          ? { ...rfDefaults(kind, o), sys: S.vent.cur || S.vent.systems[0].id }
          : kind === 'dbox'
            ? { ...dbDefaults(), ...(o.L ? { L: o.L } : {}), sys: S.vent.cur || S.vent.systems[0].id }
            : kind === 'red' || kind === 'tee'
              ? {
                  d: o.d || 200,
                  d2: o.d2 || 160,
                  ...(kind === 'tee' ? { ang: 90 } : {}),
                  sys: S.vent.cur || S.vent.systems[0].id
                }
              : kind === 'sil'
                ? { d: o.d || 250, L: o.L || 900, sys: S.vent.cur || S.vent.systems[0].id }
                : {
                    L: o.L || 1000,
                    W: 150,
                    H: 250,
                    n: 2,
                    d: 125,
                    conn: 'top',
                    slots: 2,
                    sw: 30,
                    flow: 200,
                    sys: S.vent.cur || S.vent.systems[0].id
                  })
    };
    return e;
  };
  const onDuct = p => {
    // a silencer clicked onto a straight run takes its axis, height, Ø and system
    let best = null;
    onDuct.flexHit = false;
    for (const d of S.ents) {
      if (d.type !== 'duct' || !visible(d) || (d.shape === 'rect') !== isRF(kind)) continue;
      for (let i = 1; i < d.pts.length; i++) {
        const c = segPt(d.pts[i - 1], d.pts[i], p);
        const dd = dist(c, p);
        if (dd >= ductW(d) / 2 + 12 / (view.k || 1)) continue;
        // fittings are not put into a flexible duct: it is noted, nothing is placed
        if (d.flex) onDuct.flexHit = true;
        else if (!best || dd < best.dd) best = { d, i, c, dd };
      }
    }
    return best;
  };
  // an adapter clicked at a wall goes onto it: the grille looks into the room
  const onWall = p => {
    const e = base(p);
    if (kind !== 'plen') return e;
    const pl = placeOnWall(p, 'wall');
    if (pl && pl.host && dist(pl.p, p) < 350)
      return { ...e, p: pl.p, rot: pl.rot, mount: 'wall', conn: 'side', host: pl.host };
    return e;
  };
  return {
    name: 'hvu',
    base: () => null,
    prompt: () =>
      kind === 'red' || kind === 'tee'
        ? `${kind === 'red' ? 'Переход' : 'Тройник'} Ø${o.d || 200}/Ø${o.d2 || 160}: щелчок по воздуховоду — встанет в разрыв (Ø магистрали — от воздуховода), или свободное место [Ø/Второй Ø/Повернуть/Зеркально]:`
        : isRF(kind)
          ? `${HV_KIND[kind]}: щелчок по концу или по прямоугольному воздуховоду — встанет на него (сечение берётся с воздуховода), или свободное место [Ширина/Высота/Смещение/Повернуть/Зеркально]:`
          : kind === 'sil'
            ? `Шумоглушитель CSR ${o.d || 250}/${o.L || 900}: щелчок по воздуховоду — разрежет его и встанет в разрыв [Длина/Ø]:`
            : kind === 'dbox'
              ? 'Распределительный короб: место (вход слева, выходы спереди — грани, сечения и расходы в свойствах) [Повернуть/Длина/Высота]:'
              : `${HV_KIND[kind]}: место${kind === 'plen' ? ' на потолке или у стены (встанет настенной решёткой)' : ''} [Повернуть${kind === 'ahu' ? '/Модель' : '/Длина'}]:`,
    hasValue: () => dk != null,
    onValue(v) {
      if (dk === 'L' && v > 100) o.L = v;
      if (dk === 'z') o.z = v;
      if (dk === 'd' && v > 50) o.d = v;
      if (dk === 'd2' && v > 50) o.d2 = v;
      if (dk === 'w' && v > 50) o.w = v;
      if (dk === 'hh' && v > 50) o.hh = v;
      if (dk === 'off' && v) o.off = v;
      mkHvu['o' + kind] = o;
      dk = null;
    },
    onInput(s) {
      if (kw(s, 'п', 'повернуть', 'r')) {
        rot += Math.PI / 2;
        mkHvu['r' + kind] = rot;
        return true;
      }
      if (kw(s, 'д', 'длина')) return !!(dk = 'L');
      if (kw(s, 'в', 'высота', 'h')) return !!(dk = 'z');
      if (kind === 'ahu' && kw(s, 'верт', 'вертикально')) {
        o.vert = o.vert === '1' ? '0' : '1';
        mkHvu['o' + kind] = o;
        log(o.vert === '1' ? 'Установка вертикально, патрубки вверх' : 'Установка горизонтально');
        return true;
      }
      if (kind !== 'ahu' && kind !== 'plen' && kw(s, 'ø', 'диаметр', 'd')) return !!(dk = 'd');
      if ((kind === 'red' || kind === 'tee') && kw(s, 'в', 'второй', 'd2')) return !!(dk = 'd2');
      if (isRF(kind) && kw(s, 'ш', 'ширина', 'w')) return !!(dk = 'w');
      if (isRF(kind) && kw(s, 'вы', 'высота сечения', 'hh')) return !!(dk = 'hh');
      if (kind === 'rjog' && kw(s, 'см', 'смещение', 'off')) return !!(dk = 'off');
      if (kw(s, 'з', 'зеркально', 'm')) {
        rot += Math.PI;
        mkHvu['r' + kind] = rot;
        return true;
      }
      if (kind === 'ahu' && kw(s, 'м', 'модель')) {
        const ks = Object.keys(AHU_CAT);
        o.model = ks[(ks.indexOf(o.model || 'komf-r700f') + 1) % ks.length];
        mkHvu['o' + kind] = o;
        log('Модель: ' + AHU_CAT[o.model].n);
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (kind === 'sil' || kind === 'red' || kind === 'tee' || isRF(kind)) {
        const at = attachAtEnd(kind, p, o);
        if (at) return 'end';
        const h = onDuct(p);
        if (h) {
          insertInline(kind, h.d, h.i, h.c, o);
          return 'end';
        }
        if (onDuct.flexHit) {
          log('В гибкий воздуховод фитинги не врезаются — поставьте на жёсткий участок', true);
          return;
        }
      }
      addEnt({ ...onWall(p), layer: ensureLayer('Вентиляция') });
      return 'end';
    },
    preview(cur) {
      XT.hvu.draw(onWall(cur), 'ghost', {}, true);
    }
  };
}
/** The free end of a duct near a point: { d, i, u (outward direction in plan), z } or null. */
function ductEndAt(p, tol) {
  // a screen tolerance: the same reach in pixels at any zoom (a fixed 150 mm grabbed a far end when zoomed in)
  const t = tol != null ? tol : 14 / (view.k || 1);
  let best = null;
  for (const d of S.ents) {
    if (d.type !== 'duct' || !visible(d) || !d.pts || d.pts.length < 2) continue;
    for (const i of [0, d.pts.length - 1]) {
      const e = d.pts[i];
      const dd = dist(e, p);
      if (dd > t || (best && dd >= best.dd)) continue;
      // the direction of the last horizontal run towards this end
      const seq = i === 0 ? d.pts.slice(1) : d.pts.slice(0, -1).reverse();
      const nb = seq.find(q => dist(q, e) > 5);
      if (!nb) continue;
      const zs = ductPath3(d);
      best = { d, i, u: nrm(sub(e, nb)), z: zs[i][2], dd };
    }
  }
  return best;
}
/**
 * A fitting clicked at the free end of a duct goes onto it: its inlet on the end, the duct's height, Ø and system,
 * turned along the run (a vertical end is skipped — fittings stand on horizontal runs).
 */
export function attachAtEnd(kind, p, o = {}) {
  const h = ductEndAt(p);
  if (!h || (h.d.shape === 'rect') !== isRF(kind)) return null;
  const nb = h.i === 0 ? h.d.pts[1] : h.d.pts[h.d.pts.length - 2];
  const zs = ductPath3(h.d);
  const zn = zs[h.i === 0 ? 1 : zs.length - 2][2];
  if (dist(nb, h.d.pts[h.i]) < 5 && Math.abs(zn - h.z) > 30) {
    log('Конец воздуховода вертикальный — деталь ставится на горизонтальный участок', true);
    return null;
  }
  const dd = +h.d.d || 160;
  const part = isRF(kind)
    ? rfFit(kind, h.d, o)
    : kind === 'sil'
      ? { d: SIL_SNAP(dd), L: +o.L || 900 }
      : kind === 'red'
        ? { d: dd, d2: +o.d2 && +o.d2 < dd ? +o.d2 : FIT_D.filter(x => x < dd).pop() || Math.max(100, dd - 40) }
        : { d: dd, d2: Math.min(dd, +o.d2 || 160), ang: +o.ang || 90 };
  const L = hvDim({ kind, ...part })[0];
  const off = isRF(kind) ? rfInOff({ kind, ...part }) : L / 2 + (kind === 'sil' ? 50 : 40);
  pushUndo();
  const end = h.d.pts[h.i];
  const u = Object.keys(h).length ? h.u : P(1, 0);
  // the adapter of a machine spigot has the rectangle towards the duct: it is turned end for end
  const flip = kind === 'rflg' ? Math.PI : 0;
  const e = addEnt({
    type: 'hvu',
    kind,
    p: add(end, mul(u, kind === 'rflg' ? L / 2 + 40 : off)),
    rot: Math.atan2(u.y, u.x) + flip,
    ...part,
    sys: h.d.sys,
    z: Math.round(h.z),
    layer: ensureLayer('Вентиляция')
  });
  changed();
  log(`${HV_KIND[kind]} на конце воздуховода: ${hvLabel(e).split('\n')[0]}, ось ${Math.round(h.z)}`);
  return e;
}
/** Cuts a duct at a point and puts a silencer into the gap (axis, height, Ø and system of the duct). */
export const insertSilencer = (d, i, c, o = {}) => insertInline('sil', d, i, c, o);
/**
 * Cuts a round duct at a point and puts an inline part into the gap: a silencer, a reducer (the run after it takes
 * the smaller Ø) or a tee (the branch stays free for a duct drawn by hand). flip — the part turned end for end.
 */
export function insertInline(kind, d, i, c, o = {}) {
  const dd = kind === 'sil' ? SIL_SNAP(d.d || 160) : +d.d || 160;
  const part = isRF(kind)
    ? rfFit(kind, d, o)
    : kind === 'sil'
      ? { d: dd, L: +o.L || 900 }
      : kind === 'red'
        ? { d: dd, d2: +o.d2 && +o.d2 < dd ? +o.d2 : FIT_D.filter(x => x < dd).pop() || Math.max(100, dd - 40) }
        : { d: dd, d2: Math.min(dd, +o.d2 || 160), ang: +o.ang || 90 };
  const L = kind === 'sil' ? part.L : hvDim({ kind, ...part })[0];
  const a = d.pts[i - 1],
    b = d.pts[i];
  const u = nrm(sub(b, a));
  const half = L / 2 + (kind === 'sil' ? 50 : 40);
  if (isRF(kind) && !['rred', 'rrc', 'rtee'].includes(kind)) {
    log('Эту деталь ставят на конец воздуховода (щелчок по концу), а не в разрыв', true);
    return null;
  }
  const p0 = sub(c, mul(u, half)),
    p1 = add(c, mul(u, half));
  // the part must lie on the straight run with both its ends (measured along the run, not as distances — an end
  // past the corner is still «far» from it)
  const Lab = dist(a, b);
  if (dot(sub(p0, a), u) < 50 || dot(sub(p1, a), u) > Lab - 50) {
    log('Слишком близко к повороту или концу — нужен прямой участок длиннее детали', true);
    return null;
  }
  const zs = ductPath3(d);
  const tc = Lab > 1e-6 ? dist(a, c) / Lab : 0;
  const zc = Math.round(zs[i - 1][2] + (zs[i][2] - zs[i - 1][2]) * tc);
  if (Math.abs(zs[i][2] - zs[i - 1][2]) > 30) {
    log('Здесь участок с уклоном — поставьте деталь на горизонтальный участок', true);
    return null;
  }
  pushUndo();
  const keepZ = (p, j) => {
    const q = P(p.x, p.y);
    if (d.pts[j] && d.pts[j].z != null) q.z = d.pts[j].z;
    return q;
  };
  const hasZ = d.pts.some(p => p.z != null);
  const zp = p => (hasZ ? Object.assign(p, { z: zc }) : p);
  const A = d.pts
    .slice(0, i)
    .map(keepZ)
    .concat([zp(P(p0.x, p0.y))]);
  const B = [zp(P(p1.x, p1.y))].concat(d.pts.slice(i).map((p, j) => keepZ(p, i + j)));
  const { id, ...rest } = d;
  d.pts = A;
  d.to = null;
  const tail = addEnt({ ...rest, pts: B, from: null });
  // after a reducer the run goes on in the smaller Ø
  if (kind === 'red') {
    tail.d = tail.w = tail.hh = part.d2;
  }
  // after a rectangular reducer the run takes the second section; after the rectangle–round one it is round
  if (kind === 'rred') Object.assign(tail, { d: part.w2, w: part.w2, hh: part.hh2 });
  if (kind === 'rrc') Object.assign(tail, { shape: 'round', d: part.d, w: part.d, hh: part.d });
  const rot = Math.atan2(u.y, u.x) + (o.flip ? Math.PI : 0);
  const s = addEnt({
    type: 'hvu',
    kind,
    p: c,
    rot,
    ...part,
    sys: d.sys,
    z: zc,
    layer: ensureLayer('Вентиляция')
  });
  changed();
  return s;
}
/** A rectangular part sized for a duct: its section (a rectangular duct's W × H) and what the command remembers. */
function rfFit(kind, d, o) {
  const w = +d.w || 400,
    hh = +d.hh || 200,
    f = rfDefaults(kind, { ...o, w, hh });
  // a reducer goes down by one step of the section
  if (kind === 'rred') {
    f.w2 = +o.w2 && +o.w2 < w ? +o.w2 : Math.max(100, Math.round((w * 0.75) / 50) * 50);
    f.hh2 = +o.hh2 && +o.hh2 < hh ? +o.hh2 : Math.max(100, Math.round((hh * 0.75) / 50) * 50);
  }
  return f;
}
const SIL_SNAP = d => SIL_D.reduce((a, x) => (Math.abs(x - d) < Math.abs(a - d) ? x : a), 160);
/** «Подводки»: a main duct, then a unit (plenum, silencer, ducted air conditioner). */
/** The equipment under a click: its body, its chambers or any of its spigots. */
function unitAt(p) {
  for (const e of S.ents) {
    if (!visible(e)) continue;
    if (e.type === 'hvu' && XT.hvu.dist(e, p) < 12 / (view.k || 1)) return e;
    if (e.type === 'ac' && XT.ac && XT.ac.inside && XT.ac.inside(e, p)) return e;
  }
  const q = spigotAt(p);
  return q ? q.e : null;
}
function mkFlex() {
  let main = null,
    rigid = !!mkFlex.rigid;
  return {
    name: 'flexconn',
    base: () => null,
    prompt: () =>
      !main
        ? `Подводки ${rigid ? 'жёсткие (оцинковка с отводами)' : 'гибкие'}: щелчок по магистрали или сразу по оборудованию [Гибкие/Жёсткие]:`
        : 'Адаптер решётки, шумоглушитель или канальный кондиционер:',
    onInput(s) {
      if (kw(s, 'г', 'гибкие')) return !(rigid = mkFlex.rigid = false);
      if (kw(s, 'ж', 'жёсткие', 'жесткие')) return (rigid = mkFlex.rigid = true);
      return false;
    },
    onPoint(p) {
      if (!main) {
        let best = null;
        for (const d of S.ents)
          if (d.type === 'duct' && !d.flex && visible(d))
            for (let i = 1; i < d.pts.length; i++) {
              const dd = dist(segPt(d.pts[i - 1], d.pts[i], p), p);
              if (dd < ductW(d) / 2 + 12 / (view.k || 1) && (!best || dd < best.dd)) best = { d, dd };
            }
        if (best) {
          main = best.d;
          log(`Магистраль ${main.sys} ${secTxt(main)}`);
          return;
        }
      }
      const u = unitAt(p);
      if (!u) {
        log('Щёлкните по самому оборудованию или его патрубку: установке, глушителю, адаптеру, кондиционеру', true);
        return;
      }
      const n = flexConnect(u, main, { rigid });
      log(n ? `Подводок: ${n}` : flexConnect.why, !n);
      return 'end';
    },
    onEnter() {
      return main ? 'end' : undefined;
    }
  };
}
function mkLabels() {
  const n = labelSystems(null);
  log(n ? `Выносок поставлено: ${n}. Их можно передвинуть за полку.` : 'Все элементы систем уже подписаны');
  return null;
}
/**
 * Album sheets of the ventilation: the plan (systems over the dimmed architecture, with the leaders), the
 * axonometric scheme (systems only, with leaders) and the 3D view with the walls and without the ceilings.
 */
export function ventAlbum() {
  const ids = ventIds();
  if (!ids.length) {
    log('В проекте нет воздуховодов и оборудования вентиляции', true);
    return null;
  }
  labelSystems(null);
  const s1 = addSheet('Вентиляция и кондиционирование — план');
  const vp1 = addPlanVp(s1, { preset: 'vent', title: 'План систем вентиляции и кондиционирования' });
  // the only drawing of the sheet stands in the middle of the field, not in a corner
  const i1 = shInner(s1);
  vp1.x = Math.round(i1[0] + (i1[2] - i1[0] - vp1.w) / 2);
  vp1.y = Math.round(i1[1] + (i1[3] - i1[1] - 40 - vp1.h) / 2);
  const s2 = addSheet('Вентиляция — аксонометрическая схема');
  const [x0, y0, x1, y1] = shInner(s2);
  addCamVp(s2, {
    ids,
    view: 'iso',
    style: 'revit',
    title: 'Аксонометрическая схема систем',
    x: x0 + 5,
    y: y0 + 5,
    w: x1 - x0 - 10,
    h: y1 - y0 - 70
  }).src.tags = true;
  const walls = S.ents
    .filter(
      e => visible(e) && !['ceil', 'roof', 'room', 'note', 'dim', 'text', 'sect', 'node', 'view3'].includes(e.type)
    )
    .map(e => e.id);
  const s3 = addSheet('Вентиляция — 3D со стенами');
  const r = shInner(s3);
  addCamVp(s3, {
    ids: walls,
    view: 'iso',
    style: 'revit',
    title: '3D: системы над помещениями, потолок скрыт',
    x: r[0] + 5,
    y: r[1] + 5,
    w: r[2] - r[0] - 10,
    h: r[3] - r[1] - 70
  }).src.tags = true;
  changed();
  log('Листы: план, аксонометрическая схема и 3D-вид систем — в «Листах».');
  return [s1, s2, s3];
}
defineTools({
  ventsheet: {
    command: {
      t: 'СХЕМАВЕНТИЛЯЦИИ',
      m: () => {
        ventAlbum();
        return null;
      },
      a: ['схемавентиляции', 'аксонометрия', 'аксонометрическая схема', 'схема вентиляции']
    },
    title: 'Листы вентиляции: план, аксонометрия, 3D · СХЕМАВЕНТИЛЯЦИИ',
    icon: '<path d="M3 15l5-3 5 3 4-2.5M8 12V5M13 15V8"/><rect x="2" y="2" width="16" height="16" rx="1"/>',
    help: 'Листы альбома: план систем с выносками, аксонометрическая схема (только системы, с выносками) и 3D-вид со стенами без потолка.'
  },
  ahu: {
    command: { t: 'УСТАНОВКА', m: () => mkHvu('ahu'), a: ['установка', 'пву', 'ahu', 'рекуператор', 'приточка'] },
    title: 'Приточно-вытяжная установка · УСТАНОВКА',
    icon: '<rect x="3" y="6" width="14" height="8" rx="1"/><path d="M1 8h2M1 12h2M17 8h2M17 12h2M7 10h6M11 8l2 2-2 2"/>',
    help: 'Приточно-вытяжная установка с рекуператором: щелчок — место; «Модель» — следующая из каталога, «Повернуть» — на 90°. Четыре патрубка: наружный воздух, выброс, приток, вытяжка; системы — в свойствах.'
  },
  silencer: {
    command: { t: 'ШУМОГЛУШИТЕЛЬ', m: () => mkHvu('sil'), a: ['шумоглушитель', 'глушитель', 'csr', 'silencer'] },
    title: 'Шумоглушитель · ШУМОГЛУШИТЕЛЬ',
    icon: '<path d="M2 10h3M15 10h3"/><rect x="5" y="6" width="10" height="8" rx="4"/>',
    help: 'Шумоглушитель: щелчок по круглому воздуховоду — разрежет его и встанет в разрыв, взяв Ø, отметку и систему. [Длина] 600/900/1200.'
  },
  distbox: {
    command: {
      t: 'РАСПРКОРОБ',
      m: () => mkHvu('dbox'),
      a: ['распределительный', 'распркороб', 'распределитель', 'гребёнка', 'distribution']
    },
    title: 'Распределительный короб (вход и несколько выходов) · РАСПРКОРОБ',
    icon: '<rect x="4" y="6" width="12" height="8"/><path d="M1 10h3M6 14v3M10 14v3M14 14v3"/>',
    help: 'Короб с одним входом и несколькими выходами: щелчок — место. В свойствах — размеры короба, грань и сечение входа (Ø или Ш×В), список выходов (грань, сечение, смещение, расход), распределение расхода по площади или заданное, скорости, потери, проверки. Воздуховоды подключаются к патрубкам привязкой; «Расходы → воздуховоды» записывает расчётные расходы.'
  },
  plenum: {
    command: { t: 'АДАПТЕР', m: () => mkHvu('plen'), a: ['адаптер', 'пленум', 'камерапленум', 'щелевая', 'plenum'] },
    title: 'Адаптер решётки со щелевой решёткой · АДАПТЕР',
    icon: '<rect x="3" y="9" width="14" height="5"/><path d="M6 9V6M14 9V6M5 15.5h10M5 17h10"/>',
    help: 'Адаптер решётки (камера статического давления) с щелевой решёткой: щелчок — место на потолке. Патрубки, щели, расход — в свойствах; «Подвести гибкими» — подводки от магистрали.'
  },
  reducer: {
    command: { t: 'ПЕРЕХОДНИК', m: () => mkHvu('red'), a: ['переходник', 'редуктор', 'reducer'] },
    title: 'Переход диаметров · ПЕРЕХОДНИК',
    icon: '<path d="M2 5v10M2 5l8 2.5V12.5L2 15M10 7.5h8M10 12.5h8"/>',
    help: 'Переход с одного диаметра на другой: щелчок по воздуховоду — встанет в разрыв, участок после него получит меньший Ø; или свободное место. [Ø], [Второй Ø], [Зеркально].'
  },
  ductee: {
    command: { t: 'ТРОЙНИК', m: () => mkHvu('tee'), a: ['тройник', 'разветвитель', 'врезка', 'крестовина', 'tee'] },
    title: 'Тройник · ТРОЙНИК',
    icon: '<path d="M2 7h16M2 12h6M12 12h6M8 12v6M12 12v6"/>',
    help: 'Тройник: щелчок по воздуховоду — встанет в разрыв, ответвление остаётся свободным патрубком для воздуховода. Ø ответвления, угол 90/45°, крестовина — в свойствах. [Зеркально] — ответвление в другую сторону.'
  },
  flexconn: {
    command: {
      t: 'ПОДВОДКА',
      m: () => mkDuct({ flex: true }),
      a: ['подводка', 'подводки', 'гибкие', 'flex', 'гибкий']
    },
    title: 'Гибкая подводка вручную · ПОДВОДКА',
    icon: '<path d="M3 4h14M6 4c0 5 8 3 8 8v4"/><path d="M5 7.5l2 -1M7 10l2-1M10 12l2-1"/>',
    help: 'Гибкая подводка рисуется вручную и ведёт себя как гибкая: щелчок по патрубку (возьмёт его Ø, систему и отметку; у вертикального — прямой выход 200 мм), точки трассы со своими отметками — высота меняется плавным уклоном, без вертикальных ступеней и колен; щелчок по второму патрубку или Enter. Переезд оборудования тянет конец за патрубком, трасса не ломается. [Жёсткий] — тот же путь из оцинковки: прямые участки, колена и вертикальные ступени. Старое: щелчок по магистрали, затем по адаптеру, шумоглушителю или канальному кондиционеру — по одной подводке на каждый свободный патрубок.'
  },
  ventlabel: {
    command: { t: 'ПОДПИСАТЬСИСТЕМУ', m: mkLabels, a: ['подписать', 'подписатьсистему', 'выноски вентиляции'] },
    title: 'Подписать системы · ПОДПИСАТЬСИСТЕМУ',
    icon: '<path d="M3 16l6-6h8"/><circle cx="3" cy="16" r="1.4"/><path d="M11 7h6"/>',
    help: 'Подписать системы: выноски с сечениями воздуховодов, моделями и расходами оборудования, данными решёток. Текст берётся из модели и обновляется сам; выноски не накладываются друг на друга.'
  }
});
