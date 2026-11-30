import { applyDoorMode, defDoorCfg } from '../blocks/building/openings/doors.js';
import { defWinCfg } from '../blocks/building/openings/windows.js';
import { floorLayer, floorLayersOf } from '../blocks/building/slabs/floors.js';
import { LV, levelsState, lvCur } from '../blocks/building/slabs/levels.js';
import { stairDefaults } from '../blocks/building/stairs/stairs.js';
import { computeType } from '../blocks/building/walls/wall-types.js';
import { ASSETS } from '../blocks/catalog/assets.js';
import { placeOnWall } from '../blocks/commands/commands.js';
import { defBlk } from '../blocks/electrical/device-series.js';
import { DEF_MODS } from '../blocks/electrical/devices.js';
import { ceilAt } from '../blocks/electrical/lights.js';
import { curtainAtWindow } from '../blocks/finishes/curtains.js';
import { moldingAt } from '../blocks/finishes/moldings.js';
import { cbDefaults } from '../blocks/furniture/cabinets.js';
import { cwCreate } from '../blocks/furniture/casework.js';
import { kitAutofill, kitDefaults } from '../blocks/furniture/kitchen.js';
import { radDefaults, radFit } from '../blocks/heating/heating.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { DEVK, FAMS } from '../blocks/routing/engineering-data.js';
import { addSheet, proj } from '../blocks/views/sheet-model.js';
import { addStarterSet } from '../blocks/views/sheet-ui.js';
import { S, documentState, ensureLayer } from '../core/document.js';
import { P } from '../core/geom.js';
import { entsSet } from '../core/model-api.js';
import { XT } from '../core/xt.js';

/**
 * samples/house.js
 *
 * Demo house 14 × 10 m on two levels with a double-height living room («второй свет»):
 *  Этаж 1 — прихожая, прачечная (колонна стиральная + сушильная, вторая машина, хозяйственная раковина, бойлер,
 *           электрический полотенцесушитель для сушки, стеллаж), гостевой санузел с проточным водонагревателем,
 *           кухня-столовая с островом, лестница, гостиная высотой в два этажа с высокими окнами, шторами на
 *           штангах и молдингами.
 *  Этаж 2 — галерея над гостиной с ограждением, коридор, две спальни (карниз в нише потолка, рамки молдингов,
 *           шкаф), кабинет-гардеробная, ванная с водяным полотенцесушителем.
 */















export function sampleHouse(E) {
  for (const n of [
    'Конструкции',
    'Потолки',
    'Переходные элементы',
    'Водоснабжение',
    'Канализация',
    'Аннотации',
    'Освещение',
    'Мебель',
    'Кухня',
    'Полы',
    'Отделка',
    'Лестницы и ограждения',
    'Отопление',
    'Отверстия и проходки'
  ])
    ensureLayer(n);
  const X = 14000,
    Y = 10000,
    XL = 8000; // the living room with the second light: x 8000…14000
  const th = computeType(S.wtypes.find(x => x.id === 'wt_gb')).total;
  const h = th / 2;
  const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' },
    WARM = { k: 'paint', ral: 'RAL 9001', col: '#ece5d6' },
    TILE = { k: 'tile', ral: '', col: '#d9dcd8' };
  const H2 = 5700; // walls of the double-height room: up to the top of level 2
  const Wt = (ax, ay, bx, by, wt, o = {}) => {
    const t = S.wtypes.find(x => x.id === wt);
    return E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: computeType(t).total,
      h: o.h || 2700,
      z: 0,
      wt,
      fa: o.fa || WHITE,
      fb: o.fb || { k: 'none', ral: '', col: '#d3d0c9' }
    });
  };
  const g100 = (ax, ay, bx, by, o) => Wt(ax, ay, bx, by, 'wt_gb100', { fa: WHITE, fb: WHITE, ...o });
  const wet = (ax, ay, bx, by, o) => Wt(ax, ay, bx, by, 'wt_c112w', { fa: WHITE, fb: TILE, ...o });
  const slab = hole =>
    E('Перекрытия', {
      type: 'slab',
      pts: [P(-h - 100, -h - 100), P(X + h + 100, -h - 100), P(X + h + 100, Y + h + 100), P(-h - 100, Y + h + 100)],
      th: 200,
      z: lvCur().top
    });
  const FZ = (pts, pre, o = {}) =>
    E('Полы', {
      type: 'floorz',
      pts,
      pre,
      name: o.name || '',
      ffl: 0,
      wet: pre === 'wet',
      layers: o.layers ? o.layers.map(floorLayer) : floorLayersOf(pre),
      slope: { mode: 'none', i: 1.5 },
      ...(o.cover ? { cover: o.cover } : {})
    });
  const ceil = (pts, z, o = {}) =>
    E('Потолки', {
      type: 'ceil',
      kind: o.kind || 'stretch',
      pts,
      z,
      gap: o.gap ?? 60,
      sys: 'П112',
      layers: 1,
      sheet: o.sheet || 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
      fin: { col: '#f1f0ea' }
    });
  const FX = (kind, x, y, cfg) => {
    const pl = placeOnWall(P(x, y), 'wall');
    return E('Сантехника', {
      type: 'fix',
      kind,
      p: pl.host ? pl.p : P(x, y),
      rot: pl.host ? pl.rot : 0,
      host: pl.host || null,
      z: 0,
      cfg: Object.assign(FIXK[kind].cfg(), cfg || {})
    });
  };
  const DV = (kind, x, y, o = {}) => {
    const d = DEVK[kind];
    let p = P(x, y),
      rot = 0,
      host = null;
    const z = d.mount === 'ceil' ? (o.z ?? ceilAt(P(x, y))) : (o.z ?? d.z);
    if (d.mount === 'wall') {
      const pl = placeOnWall(p, 'wall');
      if (pl.host) {
        p = pl.p;
        rot = pl.rot;
        host = pl.host;
      }
    }
    return E(FAMS[d.f].cat, {
      type: 'dev',
      kind,
      p,
      rot,
      host,
      ht: undefined,
      z,
      group: o.group ?? 2,
      sys: null,
      pw: o.pw ?? d.pw ?? 0,
      flow: 0,
      size: ''
    });
  };
  const RAD = (kind, x, y, cfg = {}) => {
    const pl = placeOnWall(P(x, y), 'wall');
    return E('Отопление', {
      type: 'rad',
      kind,
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: null,
      cfg: { ...radDefaults(kind), ...cfg }
    });
  };
  const I = (asset, x, y, rot = 0) => {
    const a = ASSETS.get('b_' + asset);
    return a ? E(a.cat || 'Мебель', { type: 'inst', asset: 'b_' + asset, p: P(x, y), rot, z: 0 }) : null;
  };
  const DOOR = (host, t, w, o = {}) =>
    E('Двери', {
      type: 'door',
      host: host.id,
      t,
      w,
      h: o.h || 2100,
      sill: 0,
      flip: !!o.flip,
      hand: !!o.hand,
      cfg: defDoorCfg(o.kind)
    });
  const WIN = (host, t, w, hh, sill) =>
    E('Окна', { type: 'window', host: host.id, t, w, h: hh, sill, cfg: defWinCfg(w) });
  const T_ = (x, y, s, hh = 180) => E('Текст', { type: 'text', p: P(x, y), h: hh, s, rot: 0 });
  const curtain = (x, y, kind, o = {}) => {
    const c = curtainAtWindow(P(x, y), kind, o.ext ?? 200);
    if (c) E('Отделка', { ...c, ...o });
  };
  const molding = (x, y, mode, o = {}) => {
    const m = moldingAt(P(x, y), mode);
    if (m) E('Отделка', { ...m, ...o });
  };

  /* ================= Этаж 1 ================= */
  const lv1 = lvCur();
  lv1.n = 'Этаж 1';
  lv1.h = 3000;
  // outer walls: the part around the living room goes up through both levels
  const wB1 = Wt(-h, -h, XL, -h, 'wt_gb'),
    wB2 = Wt(XL, -h, X + h, -h, 'wt_gb', { h: H2 }),
    wR = Wt(X + h, -h, X + h, Y + h, 'wt_gb', { h: H2 }),
    wT2 = Wt(X + h, Y + h, XL, Y + h, 'wt_gb', { h: H2, fa: WARM }),
    wT1 = Wt(XL, Y + h, -h, Y + h, 'wt_gb'),
    wL = Wt(-h, Y + h, -h, -h, 'wt_gb');
  // west zone: hall, laundry, guest bathroom
  const wHL = g100(0, 3200, 3600, 3200);
  const wE1 = g100(3600, 3200, 3600, 6400);
  const wLW = wet(0, 6400, 3600, 6400, { fa: TILE, fb: TILE });
  const wWC = wet(3600, 6400, 3600, Y, { fa: TILE, fb: WHITE });
  // doors and windows
  const dE = DOOR(wB1, h + 1600, 960, { kind: undefined });
  dE.cfg.mode = 'entry';
  try {
    applyDoorMode(dE.cfg, 'entry');
  } catch (err) {}
  DOOR(wHL, 2800, 800, { flip: true });
  DOOR(wWC, 800, 700, { kind: 'hidden', flip: true });
  WIN(wL, h + (Y - 4800), 1200, 1200, 1000); // laundry window (wL runs north→south)
  WIN(wT1, XL - 1800, 600, 600, 1500); // bathroom
  WIN(wT1, XL - 6300, 1800, 1200, 1050); // kitchen, above the worktop
  WIN(wB1, h + 6000, 1800, 1500, 850); // dining
  // the second light: tall windows to the south and the east
  WIN(wB2, 1500, 1600, 4800, 400);
  WIN(wB2, 4300, 1600, 4800, 400);
  WIN(wR, h + 5000, 3000, 5000, 300);
  slab();
  // stair from the hall up to the north
  E('Лестницы и ограждения', {
    type: 'stair',
    kind: 'straight',
    ...stairDefaults(),
    p: P(4150, 600),
    rot: Math.PI / 2,
    mat: 'wood',
    fin: 'wood',
    w: 1000,
    rails: {
      outer: { on: true, type: 'bal', mount: 'top', H: 900 },
      inner: { on: false, type: 'none', mount: 'wall', H: 900 }
    }
  });
  // floors and ceilings
  FZ([P(0, 0), P(3600, 0), P(3600, 3200), P(0, 3200)], 'tile', { name: 'Прихожая' });
  FZ([P(0, 3200), P(3600, 3200), P(3600, 6400), P(0, 6400)], 'wet', { name: 'Прачечная' });
  FZ([P(0, 6400), P(3600, 6400), P(3600, Y), P(0, Y)], 'wet', { name: 'Санузел гостевой' });
  FZ([P(3600, 0), P(X, 0), P(X, Y), P(3600, Y)], 'eng', {
    name: 'Кухня-столовая, гостиная',
    cover: { mat: 'eng', pat: 'herring', size: '120x600', col: '#b48a5e', trans: {} }
  });
  ceil([P(0, 0), P(3600, 0), P(3600, 3200), P(0, 3200)], 2650);
  ceil([P(0, 3200), P(3600, 3200), P(3600, 6400), P(0, 6400)], 2550, { kind: 'gkl', gap: 150, sheet: 'ГКЛВ' });
  ceil([P(0, 6400), P(3600, 6400), P(3600, Y), P(0, Y)], 2500, { kind: 'gkl', gap: 200, sheet: 'ГКЛВ' });
  ceil([P(4700, 0), P(XL, 0), P(XL, Y), P(4700, Y)], 2650);
  // laundry: a washer-dryer column and a second machine, utility sink, storage heater, drying towel warmer
  FX('washer', 0, 3800, { type: 'column', w: 600, d: 650, h: 1750 });
  FX('washer', 0, 4550, { type: 'front' });
  FX('sink', 0, 5600, { w: 600 });
  FX('boiler', 3500, 4200, { type: 'round', vol: 100, pw: 2000, z: 1350 });
  FX('towel', 3500, 5500, { kind: 'el', shape: 'shelf', w: 600, h: 1000, z: 500, pw: 400, col: 'white' });
  // guest bathroom: WC, sink with an instantaneous heater under it, shower
  FX('wcinst', 0, 7200, { mount: 'wall' });
  FX('sink', 0, 8600, { w: 500 });
  FX('wheater', 0, 9300, { type: 'one', pw: 6500, z: 1300 });
  FX('towel', 3500, 8800, { kind: 'el', shape: 'ladder', w: 450, h: 800, z: 800, pw: 250 });
  // kitchen along the north wall, the island, the dining table
  const kit = E('Кухня', {
    type: 'kitchen',
    runs: [{ a: P(XL, Y), b: P(4750, Y), n: P(0, -1) }],
    cfg: kitDefaults(),
    mods: []
  });
  kitAutofill(kit);
  E('Кухня', {
    type: 'kisland',
    kind: 'island_seat',
    p: P(6300, 6900),
    rot: 0,
    cfg: { equip: 'hob', L: 2200, ov: 300 },
    mods: null,
    kit: kit.id
  });
  I('dtable', 6300, 2200, 0);
  for (const [x, y, r] of [
    [5800, 1700, 0],
    [6800, 1700, 0],
    [5800, 2700, Math.PI],
    [6800, 2700, Math.PI]
  ])
    I('chair', x, y, r);
  // living room under the second light: sofa, TV stand with the TV, wall lights, moldings, curtains
  I('rug', 11000, 5000, 0);
  I('sofa', 10200, 5000, Math.PI / 2);
  I('ctable', 11300, 5000, 0);
  I('armchair', 11400, 7200, Math.PI);
  I('floorlamp', 9600, 6600, 0);
  I('plant', 13500, 9500);
  {
    const pc = placeOnWall(P(X - 100, 5000), 'wall');
    E('Мебель', { type: 'cab', p: pc.p, rot: pc.rot, host: pc.host, z: 0, cfg: { ...cbDefaults('tvst'), w: 2000 } });
  }
  molding(11000, Y - 100, 'two', { s0: 0, s1: 6000, z1: 2800, railZ: 950 });
  curtain(9500, 300, 'wall_rod', { ext: 250, open: 0.65, col: '#8b7d6b' });
  curtain(12300, 300, 'wall_rod', { ext: 250, open: 0.65, col: '#8b7d6b' });
  curtain(X - 300, 5000, 'wall_rod', { ext: 300, open: 0.7, col: '#8b7d6b' });
  // electrics: panel in the hall, switches, sockets, lights
  DV('panel', 0, 1200, { group: null, z: 1700 });
  DV('sw1', 3600, 2700, { group: 1, z: 900 });
  DV('sw1', 3300, 3300, { group: 1, z: 900 });
  DV('sw2', 4900, 0, { group: 1, z: 900 });
  for (const [x, y] of [
    [1200, 1600],
    [2400, 1600],
    [1800, 4800],
    [1800, 8200],
    [5800, 4000],
    [7000, 4000],
    [5800, 8200],
    [7000, 8200]
  ])
    DV('lspot', x, y, { group: 1 });
  for (const [x, y] of [
    [9500, Y],
    [12500, Y],
    [X, 2000],
    [X, 8000]
  ])
    DV('lwall', x, y, { group: 1, z: 2200 });
  for (const [x, y, k, z] of [
    [0, 4200, 'sockIP', 1000],
    [0, 4900, 'sockIP', 1000],
    [3500, 3900, 'sockIP', 1700],
    [3500, 5900, 'sockIP', 600],
    [0, 8100, 'sockIP', 1050],
    [5300, Y, 'sock2', 1100],
    [6900, Y, 'sock2', 1100],
    [X, 4200, 'sock2', 300],
    [X, 5800, 'tv', 650],
    [XL + 2000, 0, 'sock1', 300],
    [XL, 300, 'sock2', 300]
  ])
    DV(k, x, y, { z, group: 3 });
  RAD('panel', 2000, 0, { type: '22', h: 500, L: 800 });
  RAD('panel', h + 6000, 0, { type: '22', h: 500 });
  RAD('conv', XL + 1500, 0, { L: 1500, w: 280, d: 110 });
  RAD('conv', XL + 4300, 0, { L: 1500, w: 280, d: 110 });
  T_(400, 2000, 'Прихожая', 150);
  T_(400, 5000, 'Прачечная', 150);
  T_(400, 9000, 'С/у', 150);
  T_(5200, 5200, 'Кухня-столовая');
  T_(9000, 3000, 'Гостиная — второй свет');
  T_(X / 2, -700, 'Этаж 1 — дом 14 × 10 м, гостиная высотой в два этажа', 150);

  /* ================= Этаж 2 ================= */
  for (const r of S.ents.filter(e => e.type === 'rad')) radFit(r);
  const LVs = LV();
  const lv2 = { id: LVs.nid++, n: 'Этаж 2', z: lv1.z + lv1.h, h: 3000, top: lv1.top, slab: lv1.slab };
  LVs.list.push(lv2);
  LVs.ents[lv1.id] = S.ents;
  entsSet([]);
  LVs.cur = lv2.id;
  documentState.docVer++;
  // outer walls only over the west part: over the living room the walls of level 1 go on
  const uB = Wt(-h, -h, XL, -h, 'wt_gb'),
    uT = Wt(XL, Y + h, -h, Y + h, 'wt_gb'),
    uL = Wt(-h, Y + h, -h, -h, 'wt_gb');
  slab();
  // the void of the second light: the slab is open over the living room
  E('Отверстия и проходки', {
    type: 'shole',
    shape: 'rect',
    p: P((XL + X) / 2, Y / 2),
    w: X - XL,
    h: Y,
    rot: 0,
    sleeve: false,
    name: 'Второй свет'
  });
  // gallery along the void with a glass railing
  E('Лестницы и ограждения', { type: 'rail', kind: 'glass', h: 1000, z: 0, pts: [P(XL, -50), P(XL, Y + 50)] });
  const GX = 7000; // bedrooms end here, the gallery is 1 m wide
  const wG = g100(GX, 0, GX, Y);
  const wC = g100(4800, 0, 4800, Y);
  const wBd = g100(4800, 4400, GX, 4400);
  const wBa = wet(0, 5600, 3600, 5600, { fa: WHITE, fb: TILE });
  const wBa2 = wet(3600, 5600, 3600, Y, { fa: TILE, fb: WHITE });
  const wOf = g100(3600, 0, 3600, 5600);
  DOOR(wC, 6400, 800);
  DOOR(wC, 2000, 800, { flip: true });
  DOOR(wOf, 4000, 800);
  DOOR(wBa2, 600, 700, { kind: 'hidden', flip: true });
  DOOR(wG, 7600, 900, { kind: 'hidden' });
  WIN(uT, XL - 2000, 900, 900, 1400); // bathroom
  WIN(uT, XL + h - 5900, 1500, 1500, 850); // master bedroom
  WIN(uB, h + 5900, 1400, 1500, 850); // bedroom 2
  WIN(uB, h + 1800, 1400, 1500, 850); // office
  // floors and ceilings
  FZ([P(0, 5600), P(3600, 5600), P(3600, Y), P(0, Y)], 'wet', { name: 'Ванная' });
  FZ([P(0, 0), P(3600, 0), P(3600, 5600), P(0, 5600)], 'eng', { name: 'Кабинет-гардеробная' });
  FZ([P(3600, 0), P(4800, 0), P(4800, Y), P(3600, Y)], 'eng', { name: 'Коридор' });
  FZ([P(4800, 4400), P(GX, 4400), P(GX, Y), P(4800, Y)], 'eng', {
    name: 'Спальня 1',
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#a98560', trans: {} }
  });
  FZ([P(4800, 0), P(GX, 0), P(GX, 4400), P(4800, 4400)], 'eng', { name: 'Спальня 2' });
  FZ([P(GX, 0), P(XL, 0), P(XL, Y), P(GX, Y)], 'eng', { name: 'Галерея' });
  ceil([P(0, 5600), P(3600, 5600), P(3600, Y), P(0, Y)], 2500, { kind: 'gkl', gap: 200, sheet: 'ГКЛВ' });
  ceil([P(0, 0), P(3600, 0), P(3600, 5600), P(0, 5600)], 2650);
  ceil([P(4800, 4400), P(GX, 4400), P(GX, Y), P(4800, Y)], 2600, { kind: 'gkl', gap: 160 });
  ceil([P(4800, 0), P(GX, 0), P(GX, 4400), P(4800, 4400)], 2650);
  // bathroom: bath, WC, sink, water towel warmer on the hot water loop
  FX('bath', 1800, Y, { w: 1700, d: 750, type: 'acryl', mixer: 'wall', screen: true });
  FX('wcinst', 0, 6600, { mount: 'wall' });
  FX('sink', 3500, 7600, { w: 600 });
  FX('towel', 3500, 8900, { kind: 'water', shape: 'm', w: 500, h: 800, z: 900, con: 'side', col: 'chrome' });
  // master bedroom: curtains in a ceiling niche, moldings, a wardrobe; bedroom 2: ceiling rail
  curtain(5900, Y - 300, 'niche', { ext: 300, open: 0.4, col: '#6f7f86', ceil: 2600 });
  curtain(5900, 300, 'ceil_pl', { ext: 250, open: 0.5, col: '#a59b8c', rows: 2, z: 2650 });
  molding(4900, 7000, 'frames', {
    corner: 'inset',
    R: 80,
    z0: 900,
    z1: 2300,
    n: 4,
    s0: 4600,
    s1: 9800,
    margin: 100,
    prof: 'ml_20'
  });
  const tg = computeType(S.wtypes.find(x => x.id === 'wt_gb100')).total / 2;
  const cw = cwCreate([{ a: P(GX - tg, 4500), b: P(GX - tg, 6300), n: P(-1, 0) }], 'wardrobe', o => E('Мебель', o));
  cw.layer = 'Мебель';
  I('bed', 5900, 8400, Math.PI);
  // lights, switches, sockets
  DV('sw1', 4900, 7000, { group: 1, z: 900 });
  DV('sw1', 4900, 2600, { group: 1, z: 900 });
  for (const [x, y] of [
    [1800, 7800],
    [1200, 2800],
    [2400, 2800],
    [4200, 2000],
    [4200, 8000],
    [5900, 7200],
    [5900, 2200]
  ])
    DV('lspot', x, y, { group: 1 });
  for (const [x, y, k, z] of [
    [3500, 8300, 'sockIP', 1050],
    [5000, Y, 'sock2', 300],
    [6800, Y, 'sock2', 300],
    [4900, 1200, 'sock1', 300],
    [0, 3000, 'sock2', 300]
  ])
    DV(k, x, y, { z, group: 3 });
  RAD('panel', h + 5900, Y, { type: '22', h: 500 });
  RAD('panel', h + 5900, 0, { type: '22', h: 500 });
  RAD('panel', h + 1800, 0, { type: '22', h: 500 });
  for (const r of S.ents.filter(e => e.type === 'rad')) radFit(r);
  T_(400, 8000, 'Ванная', 150);
  T_(400, 2500, 'Кабинет', 150);
  T_(5000, 8000, 'Спальня 1', 150);
  T_(5000, 2000, 'Спальня 2', 150);
  T_(7100, 5000, 'Галерея', 130);
  T_(X / 2, -700, 'Этаж 2 — спальни, ванная, кабинет, галерея над гостиной', 150);
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  void [wBd, wBa, wE1, wLW];
  // back to level 1
  LVs.ents[lv2.id] = S.ents;
  entsSet(LVs.ents[lv1.id]);
  delete LVs.ents[lv1.id];
  LVs.cur = lv1.id;
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  levelsState.LVGEN++;
  documentState.docVer++;
  void [XT, wB2, wR, wT2];
  try {
    const sh0 = addSheet('Общие данные');
    void sh0;
    addStarterSet();
    proj().cur = proj().sheets[1].id;
  } catch (err) {
    console.error('sample sheets', err);
  }
}

