import { ceilSet, screedSet } from '../blocks/building/doc-api.js';
import { winAluCfg } from '../blocks/building/openings/curtain-walls.js';
import { applyDoorMode, defDoorCfg } from '../blocks/building/openings/doors.js';
import { defWinCfg } from '../blocks/building/openings/windows.js';
import { floorLayer, floorLayersOf } from '../blocks/building/slabs/floors.js';
import { lvCur } from '../blocks/building/slabs/levels.js';
import { computeType } from '../blocks/building/walls/wall-types.js';
import { wallInfo } from '../blocks/building/walls/walls.js';
import { ASSETS } from '../blocks/catalog/assets.js';
import { placeOnWall } from '../blocks/commands/commands.js';
import { defBlk } from '../blocks/electrical/device-series.js';
import { DEF_MODS } from '../blocks/electrical/devices.js';
import { elecCurSet, elecGroupsSet, elecSockMethodSet } from '../blocks/electrical/elec-api.js';
import { ceilAt } from '../blocks/electrical/lights.js';
import { lcalcDefaults } from '../blocks/electrical/photometry.js';
import { TMK } from '../blocks/electrical/tracks.js';
import { optimizeWiring, switchKeys } from '../blocks/electrical/wiring.js';
import { curtainAtWindow } from '../blocks/finishes/curtains.js';
import { MRPRE } from '../blocks/finishes/mirrors.js';
import { moldingAt } from '../blocks/finishes/moldings.js';
import { cbDefaults } from '../blocks/furniture/cabinets.js';
import { cwCreate } from '../blocks/furniture/casework.js';
import { kitAutofill, kitDefaults } from '../blocks/furniture/kitchen.js';
import { radDefaults, radFit } from '../blocks/heating/heating.js';
import { acPorts } from '../blocks/hvac/ac-lines.js';
import { acalcDefaults } from '../blocks/hvac/air-room.js';
import { flexConnect, hvSpigots, insertInline, insertSilencer, ventAlbum } from '../blocks/hvac/air-units.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { mfDefault } from '../blocks/plumbing/manifold.js';
import { riserNodeDef } from '../blocks/plumbing/risers.js';
import { sewerGenerate } from '../blocks/plumbing/sewer-gen.js';
import { waterGenerate } from '../blocks/plumbing/water-gen.js';
import { DEVK, FAMS } from '../blocks/routing/engineering-data.js';
import { addSheet, proj } from '../blocks/views/sheet-model.js';
import { addImg, addStarterSet } from '../blocks/views/sheet-ui.js';
import { S, documentState, ensureLayer } from '../core/document.js';
import { P, dist, dot, sub } from '../core/geom.js';
import { XT } from '../core/xt.js';

/**
 * samples/villa.js
 *
 * Test project «all the functions»: a one-storey house 12,6 × 11 m inside the walls (≈ 139 m²).
 *  West strip — прихожая, техническое помещение (щит, бойлер, коллекторы, приточно-вытяжная установка, стирка),
 *               гостевой санузел с душем, ванная при главной спальне.
 *  Middle     — кухня-гостиная с островом и витражом на террасу, коридор.
 *  East       — детская, гардеробная с канальным кондиционером.
 *  North      — спальня, спальня 2, кабинет.
 * Every discipline is filled in the way a user would do it: finishes, floors, ceilings, plumbing with generated
 * water and sewer lines, heating, underfloor heating, electrics with switch keys, light and air calculations,
 * ventilation with the unit, silencers, fittings and adapters, air conditioning, furniture, sheets.
 */















export function sampleVilla(E) {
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
    'Стекло',
    'Отопление',
    'Тёплый пол',
    'Кондиционирование',
    'Вентиляция',
    'Ревизионные люки',
    'Отверстия и проходки',
    'Кровля',
    'Светорасчёт',
    'Аэрорасчёт'
  ])
    ensureLayer(n);
  const step = (name, f) => {
    try {
      return f();
    } catch (err) {
      console.error('sample villa: ' + name, err);
      return null;
    }
  };
  const X = 12600,
    Y = 11000;
  const XW = 3000, // the west strip
    XE = 9000, // the east rooms
    YH = 3200, // hall / tech room
    YT = 5400, // tech room / guest bathroom
    YB = 7400, // guest bathroom / master bathroom
    YC0 = 6000, // corridor
    YC1 = 7200,
    YK = 3600, // kids room / wardrobe
    XB1 = 7000, // bedroom 1 / bedroom 2
    XB2 = 10000; // bedroom 2 / office
  const th = computeType(S.wtypes.find(x => x.id === 'wt_gb')).total;
  const h = th / 2;
  const tg = computeType(S.wtypes.find(x => x.id === 'wt_gb100')).total / 2;
  const tp = computeType(S.wtypes.find(x => x.id === 'wt_c112w')).total / 2;
  const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' },
    WARM = { k: 'paint', ral: 'RAL 9001', col: '#ece5d6' },
    SAGE = { k: 'paint', ral: 'RAL 7032', col: '#b8b5a5' },
    TILE = { k: 'tile', ral: '', col: '#d9dcd8' };
  const lv = lvCur();
  lv.n = 'Этаж 1';
  lv.h = 4000; // 3,7 m to the slab: two levels of ducts and the flexible taps over the false ceilings
  // 150 mm of floor build-up: screed over the floor heating and the drains of the wet rooms
  lv.top = -150;
  screedSet(150);
  const SU = lv.h + (lv.top || 0) - (lv.slab || 200); // underside of the slab
  ceilSet(SU); // the structural height: the false ceilings hang under it

  /* ---------- helpers ---------- */
  const Wt = (ax, ay, bx, by, wt, fa, fb) =>
    E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: computeType(S.wtypes.find(x => x.id === wt)).total,
      h: SU,
      z: 0,
      wt,
      fa: fa || WHITE,
      fb: fb || { k: 'none', ral: '', col: '#d3d0c9' }
    });
  const g100 = (ax, ay, bx, by, fa, fb) => Wt(ax, ay, bx, by, 'wt_gb100', fa || WHITE, fb || WHITE);
  const wet = (ax, ay, bx, by, fa, fb) => Wt(ax, ay, bx, by, 'wt_c112w', fa || TILE, fb || TILE);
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
  const WIN = (host, t, w, hh, sill, cfg) =>
    E('Окна', { type: 'window', host: host.id, t, w, h: hh, sill, flip: false, hand: false, cfg: cfg || defWinCfg(w) });
  const R4 = (x0, y0, x1, y1) => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
  const FZ = (pts, pre, o = {}) =>
    E('Полы', {
      type: 'floorz',
      pts,
      pre,
      name: o.name || '',
      ffl: 0,
      wet: pre === 'wet',
      ...(o.ppl ? { ppl: o.ppl } : {}),
      layers: o.layers ? o.layers.map(floorLayer) : floorLayersOf(pre),
      slope: { mode: 'none', i: 1.5 },
      ...(o.cover ? { cover: o.cover } : {})
    });
  const CL = (pts, z, o = {}) =>
    E('Потолки', {
      type: 'ceil',
      kind: o.kind || 'stretch',
      pts,
      z,
      gap: o.gap ?? SU - z,
      sys: 'П112',
      layers: 1,
      sheet: o.sheet || 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      str: { mat: 'pvc', fin: o.fin || 'mat', prof: o.prof || 'shadow', col: '#f4f4f2' },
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
      rot = o.rot || 0,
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
    return E(o.layer || FAMS[d.f].cat, {
      type: 'dev',
      kind,
      p,
      rot,
      host,
      z,
      group: d.f === 'vterm' ? null : (o.group ?? 2),
      sys: o.sys || null,
      pw: o.pw ?? d.pw ?? 0,
      flow: o.flow || 0,
      size: o.size || '',
      ...(o.lc ? { lc: o.lc } : {}),
      ...(o.fo ? { fo: o.fo } : {})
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
  const T_ = (x, y, s, hh = 180) => E('Текст', { type: 'text', p: P(x, y), h: hh, s, rot: 0 });
  const curtain = (x, y, kind, o = {}) => {
    const c = curtainAtWindow(P(x, y), kind, o.ext ?? 200);
    if (c) E('Отделка', { ...c, ...o });
  };
  const m2 = v => v.toFixed(1).replace('.', ',') + ' м²';

  /* ---------- walls ---------- */
  const wB = Wt(-h, -h, X + h, -h, 'wt_gb'),
    wR = Wt(X + h, -h, X + h, Y + h, 'wt_gb'),
    wT = Wt(X + h, Y + h, -h, Y + h, 'wt_gb'),
    wL = Wt(-h, Y + h, -h, -h, 'wt_gb');
  const tB = x => x + h, // position along the south wall
    tT = x => X + h - x, // along the north wall (runs east → west)
    tR = y => y + h, // along the east wall
    tL = y => Y + h - y; // along the west wall (runs north → south)
  const wW1 = g100(XW, 0, XW, YT, WARM, WHITE); // hall, tech room | living
  const wW2 = wet(XW, YT, XW, Y, TILE, WHITE); // bathrooms | corridor, bedroom
  const wHT = g100(0, YH, XW, YH); // hall | tech room
  const wTB = wet(0, YT, XW, YT, WHITE, TILE); // tech room | guest bathroom
  const wBB = wet(0, YB, XW, YB); // guest bathroom | master bathroom
  const wC0 = g100(XW, YC0, X, YC0, WARM, WHITE); // living, wardrobe | corridor
  const wC1 = g100(XW, YC1, X, YC1); // corridor | bedrooms
  const wE = g100(XE, 0, XE, YC0, WARM, SAGE); // living | kids room, wardrobe
  const wKW = g100(XE, YK, X, YK, SAGE, WHITE); // kids room | wardrobe
  const wS1 = g100(XB1, YC1, XB1, Y); // bedroom 1 | bedroom 2
  const wS2 = g100(XB2, YC1, XB2, Y); // bedroom 2 | office

  /* ---------- doors and windows ---------- */
  const dE = DOOR(wB, tB(1500), 960, { h: 2050 });
  dE.cfg.mode = 'entry';
  step('entry door', () => applyDoorMode(dE.cfg, 'entry'));
  DOOR(wW1, 1700, 900, { flip: true }); // hall → living
  DOOR(wHT, 2100, 800, { hand: true }); // hall → tech room
  DOOR(wW2, 6650 - YT, 700, { kind: 'hidden' }); // corridor → guest bathroom
  DOOR(wW2, 9300 - YT, 700, { kind: 'hidden', flip: true }); // bedroom 1 → its bathroom
  E('Двери', { type: 'opening', host: wC0.id, t: 1700, w: 1400, h: 2300, sill: 0 }); // living → corridor
  DOOR(wC0, 10800 - XW, 800, { flip: true }); // corridor → wardrobe
  DOOR(wC1, 5600 - XW, 800); // bedroom 1
  DOOR(wC1, 8400 - XW, 800); // bedroom 2
  DOOR(wC1, 11200 - XW, 800); // office
  DOOR(wE, 1500, 800, { flip: true, hand: true }); // living → kids room
  // glazing to the terrace with a door, windows
  const vit = WIN(wB, tB(6400), 3600, 2400, 0, winAluCfg(3600, 2400));
  step('terrace door', () => {
    vit.cfg.alu.cells['1,1'] = { t: 'top', hg: 'L', open: 'out' };
  });
  WIN(wB, tB(10800), 1500, 1500, 850); // kids room
  WIN(wR, tR(1800), 1200, 1500, 850); // kids room, east
  WIN(wR, tR(9100), 1400, 1500, 850); // office
  WIN(wT, tT(5000), 1800, 1500, 850); // bedroom 1
  WIN(wT, tT(8500), 1500, 1500, 850); // bedroom 2
  WIN(wT, tT(1500), 700, 700, 1500); // master bathroom
  WIN(wL, tL(6400), 600, 600, 1600); // guest bathroom
  WIN(wL, tL(4300), 800, 600, 1600); // tech room
  WIN(wR, tR(4800), 600, 900, 1300); // wardrobe
  // kitchen window over the worktop: the kitchen runs along the south-west of the living room? no — along the
  // partition to the corridor; daylight comes from the terrace glazing

  /* ---------- structure: slab, roof ---------- */
  E('Перекрытия', {
    type: 'slab',
    pts: [P(-h - 100, -h - 100), P(X + h + 100, -h - 100), P(X + h + 100, Y + h + 100), P(-h - 100, Y + h + 100)],
    th: 200,
    z: lv.top
  });
  step('roof', () =>
    E('Кровля', {
      type: 'roof',
      pts: [P(-th, -th), P(X + th, -th), P(X + th, Y + th), P(-th, Y + th)],
      kind: 'gable',
      slope: 25,
      ridge: 'along',
      ov: 500,
      th: 200,
      z: lv.h,
      col: '#4a4f57',
      gcol: '#e4dfd5'
    })
  );

  /* ---------- floors ---------- */
  const rooms = {
    hall: R4(0, 0, XW - tg, YH - tg),
    tech: R4(0, YH + tg, XW - tg, YT - tp),
    wc: R4(0, YT + tp, XW - tp, YB - tp),
    bath: R4(0, YB + tp, XW - tp, Y),
    living: R4(XW + tg, 0, XE - tg, YC0 - tg),
    corr: R4(XW + tp, YC0 + tg, X, YC1 - tg),
    kids: R4(XE + tg, 0, X, YK - tg),
    ward: R4(XE + tg, YK + tg, X, YC0 - tg),
    bed1: R4(XW + tp, YC1 + tg, XB1 - tg, Y),
    bed2: R4(XB1 + tg, YC1 + tg, XB2 - tg, Y),
    office: R4(XB2 + tg, YC1 + tg, X, Y)
  };
  FZ(rooms.hall, 'tile', {
    name: 'Прихожая',
    cover: { mat: 'stone', pat: 'half', size: '600x600', col: '#cfcac0', trans: {} }
  });
  FZ(rooms.tech, 'tile', { name: 'Техническое помещение' });
  FZ(rooms.wc, 'wet', {
    name: 'Санузел гостевой',
    layers: ['screed', 'hydro', 'glue', 'ufhel', 'tile'],
    cover: { mat: 'stone', pat: 'hex', size: '200x200', col: '#e7e4dd', trans: {} }
  });
  FZ(rooms.bath, 'wet', {
    name: 'Ванная',
    layers: ['ufh', 'screed', 'hydro', 'glue', 'tile'],
    cover: { mat: 'stone', pat: 'half', size: '600x1200', col: '#d6d2ca', trans: {} }
  });
  FZ(rooms.living, 'eng', {
    name: 'Кухня-гостиная',
    ppl: 4,
    cover: { mat: 'eng', pat: 'herring', size: '120x600', col: '#b48a5e', trans: {} }
  });
  FZ(rooms.corr, 'eng', { name: 'Коридор' });
  FZ(rooms.kids, 'eng', {
    name: 'Детская',
    ppl: 1,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#c2a37c', trans: {} }
  });
  FZ(rooms.ward, 'vinyl', {
    name: 'Гардеробная',
    cover: { mat: 'vinyl', pat: 'deck', size: '180x1220', col: '#b39e82', trans: {} }
  });
  FZ(rooms.bed1, 'eng', {
    name: 'Спальня',
    ppl: 2,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#a98560', trans: {} }
  });
  const zB2 = FZ(rooms.bed2, 'eng', {
    name: 'Спальня 2',
    ppl: 1,
    layers: ['screed', 'pglue', 'parquet'],
    cover: { mat: 'parquet', pat: 'herring', size: '70x490', base: 'ply', plyTh: 15, col: '#b88a5a', trans: {} }
  });
  step('parquet base', () => XT.floorz.onSet(zB2, 'cover.base', 'ply'));
  FZ(rooms.office, 'eng', { name: 'Кабинет', ppl: 1 });

  /* ---------- ceilings ---------- */
  CL(rooms.hall, 2700);
  CL(rooms.tech, 2500, { kind: 'gkl', sheet: 'ГКЛВ' });
  CL(rooms.wc, 2450);
  CL(rooms.bath, 2450);
  CL(rooms.living, 2700, { fin: 'sat', prof: 'float' });
  CL(rooms.corr, 2600);
  CL(rooms.kids, 2700);
  CL(rooms.ward, 2600, { kind: 'gkl' });
  CL(rooms.bed1, 2700);
  CL(rooms.bed2, 2700);
  CL(rooms.office, 2700);
  documentState.docVer++;

  /* ---------- tech room: water entry, boiler, manifolds, washing ---------- */
  const rw = FX('riserW', 600, YT - tp, { y: 0, gap: 90 });
  step('water entry nodes', () => {
    rw.cfg.nodes = [
      { ...riserNodeDef('hvs', -45), dir: 'right', z: 700 },
      { ...riserNodeDef('gvs', 45), dir: 'right', z: 850 }
    ];
  });
  FX('riserK', 250, YT - tp - 200, { y: 0 });
  step('riser holes', () => {
    for (const f of S.ents.filter(e => e.type === 'fix' && (e.kind === 'riserK' || e.kind === 'riserW')))
      E('Отверстия и проходки', {
        type: 'shole',
        shape: f.kind === 'riserK' ? 'round' : 'rect',
        d: 200,
        w: 260,
        h: 160,
        rot: f.rot || 0,
        p: P(f.p.x, f.p.y),
        sleeve: true,
        fire: true
      });
  });
  FX('boiler', 0, 4750, { type: 'round', vol: 150, pw: 2000, z: 1200 });
  FX('washer', 0, 3650, { type: 'column', w: 600, d: 650, h: 1750 });
  FX('sink', 1300, YH + tg, { w: 500 });
  const mk = (kind, x, y, cfg) => {
    const pl = placeOnWall(P(x, y), 'wall');
    return E('Сантехника', { type: 'fix', kind, p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg });
  };
  step('manifolds', () => {
    mk('manifold', 1500, YT - tp, { ...mfDefault('water', 'plumber'), cab: 'cab' });
    mk('manifold', XW - tg, 3900, mfDefault('heat', 'plumber'));
    mk('manifold', XW - tg, 4800, mfDefault('ufh', 'plumber'));
  });

  /* ---------- guest bathroom: shower behind glass, WC, sink with a mirror, electric towel warmer ---------- */
  FX('shower', 500, YB - tp, { w: 900, d: 900, base: 'tray', glass: 'none' });
  step('shower glass', () =>
    E('Стекло', {
      type: 'glass',
      pts: [P(1000, YB - tp), P(1000, YB - tp - 950), P(0, YB - tp - 950)],
      cfg: { use: 'shower', fixB: 'u', fixT: 'u', thr: 'alu' },
      doors: {}
    })
  );
  FX('wcinst', 0, 5850, { mount: 'wall' });
  const sk1 = FX('sink', XW - tp, 6050, { w: 500 });
  FX('towel', 1900, YT + tp, { kind: 'el', shape: 'ladder', w: 500, h: 800, z: 800, pw: 250 });
  const mirror = (wall, x, y, towards) =>
    step('mirror', () => {
      const wi = wallInfo(wall);
      const sd = Math.sign(dot(sub(towards, wall.a), wi.n)) || -1;
      E('Отделка', {
        type: 'mirror',
        host: wall.id,
        side: sd,
        p: P(x, y),
        pre: 'bath',
        th: 5,
        cct: 4000,
        ...MRPRE.bath[1]
      });
    });
  mirror(wW2, XW, 6050, P(1500, 6050));
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'mat',
    P: 150,
    edge: 50,
    pts: R4(1050, YT + tp + 50, XW - tp - 50, YB - tp - 50)
  });

  /* ---------- master bathroom: bath, WC, double sink, water towel warmer, water underfloor heating ---------- */
  const bath = FX('bath', 1000, Y, { type: 'built', inst: 'podium', w: 1700, d: 750, mixer: 'wall', toe: true });
  FX('wcinst', 0, 8300, { mount: 'wall' });
  FX('sink', XW - tp, 8100, { w: 800 });
  FX('towel', 2200, YB + tp, { kind: 'water', shape: 'm', w: 500, h: 800, z: 900, con: 'side', col: 'chrome' });
  mirror(wW2, XW, 8100, P(1500, 8100));
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'water',
    lay: 'snake',
    step: 150,
    edge: 80,
    pts: R4(80, YB + tp + 80, XW - tp - 80, Y - 850)
  });
  step('bath hatch', () =>
    E('Ревизионные люки', {
      type: 'rhatch',
      plane: 'fix',
      host: bath.id,
      lx: -1700 / 2 + 260,
      kind: 'tile',
      w: 300,
      h: 300,
      z: 120,
      open: 'push',
      hinge: 'left',
      tileTh: 12,
      name: 'ЛР-1'
    })
  );

  /* ---------- kitchen along the corridor partition, island; dining; living ---------- */
  const kit = E('Кухня', {
    type: 'kitchen',
    runs: [
      { a: P(XW + tg, 2600), b: P(XW + tg, YC0 - tg), n: P(1, 0) },
      { a: P(XW + tg, YC0 - tg), b: P(4000, YC0 - tg), n: P(0, -1) }
    ],
    cfg: { ...kitDefaults(), hoodH: 'norm' },
    mods: []
  });
  step('kitchen', () => kitAutofill(kit));
  E('Кухня', {
    type: 'kisland',
    kind: 'island_seat',
    p: P(5400, 4300),
    rot: Math.PI / 2,
    cfg: { equip: 'hob', L: 2200, ov: 300 },
    mods: null,
    kit: kit.id
  });
  I('dtable', 7600, 4600, Math.PI / 2);
  for (const [x, y, r] of [
    [7100, 4100, -Math.PI / 2],
    [7100, 5100, -Math.PI / 2],
    [8100, 4100, Math.PI / 2],
    [8100, 5100, Math.PI / 2]
  ])
    I('chair', x, y, r);
  I('rug', 6600, 1500, 0);
  I('sofa', 6600, 2500, Math.PI);
  I('ctable', 6600, 1450, 0);
  I('armchair', 4600, 1300, Math.PI / 2);
  I('floorlamp', 8300, 2600, 0);
  I('plant', XE - 500, 500);
  step('tv', () => {
    const pl = placeOnWall(P(XE - tg, 2900), 'wall');
    E('Мебель', {
      type: 'tv',
      diag: 65,
      mount: 'wall',
      bracket: 'swivel',
      ext: 250,
      tilt: 5,
      swa: 0,
      zc: 1150,
      p: pl.p,
      rot: pl.rot,
      host: pl.host
    });
    E('Мебель', { type: 'cab', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: { ...cbDefaults('tvst'), w: 1800 } });
  });
  step('molding', () => {
    const m = moldingAt(P(6000, YC0 - tg - 100), 'two');
    if (m) E('Отделка', { ...m, z1: 2500, railZ: 950 });
  });
  curtain(6400, 300, 'ceil_pl', { ext: 300, open: 0.6, col: '#8b7d6b', rows: 2, z: 2700 });

  /* ---------- hall, wardrobe, bedrooms ---------- */
  step('hall coupe', () => {
    const cw = cwCreate([{ a: P(0, 2900), b: P(0, 700), n: P(1, 0) }], 'coupe', o => E('Мебель', o));
    cw.layer = 'Мебель';
  });
  step('walk-in', () => {
    const cw = cwCreate(
      [
        { a: P(X, YK + tg), b: P(X, YC0 - tg), n: P(-1, 0) },
        { a: P(XE + tg + 1000, YK + tg), b: P(X, YK + tg), n: P(0, 1) }
      ],
      'walkin',
      o => E('Мебель', o)
    );
    cw.layer = 'Мебель';
  });
  // the bed: head to the partition with bedroom 2, clear of the door and the way to the bathroom
  I('bed', XB1 - tg - 1100, 9200, Math.PI / 2);
  step('wardrobe bed1', () => {
    const cw = cwCreate([{ a: P(XW + tp + 50, YC1 + tg), b: P(5100, YC1 + tg), n: P(0, 1) }], 'wardrobe', o =>
      E('Мебель', o)
    );
    cw.layer = 'Мебель';
  });
  curtain(5000, Y - 300, 'stretch', { ext: 300, open: 0.4, col: '#6f7f86', ceil: 2700 });
  I('bed', 8500, Y - 1100, Math.PI);
  curtain(8500, Y - 300, 'wall_rod', { ext: 250, open: 0.5, col: '#a59b8c' });
  I('sideboard', 11300, YC1 + tg + 250, 0);
  I('armchair', 11400, 9800, Math.PI);
  I('bed', X - 1100, 800, Math.PI / 2);
  I('plant', XE + 500, 3200);
  curtain(10800, 300, 'wall_rod', { ext: 250, open: 0.5, col: '#c9b38a' });

  /* ---------- heating ---------- */
  RAD('conv', 5500, 0, { L: 1600, w: 280, d: 110 });
  RAD('conv', 7300, 0, { L: 1600, w: 280, d: 110 });
  RAD('panel', 10800, 0, { type: '22', h: 500 });
  RAD('panel', 5000, Y, { type: '22', h: 500 });
  RAD('panel', 8500, Y, { type: '22', h: 500 });
  RAD('panel', X, 9100, { type: '22', h: 500 });
  RAD('panel', 2300, 0, { type: '11', h: 500, L: 600 });
  RAD('vert', XE + tg, 4800, { type: '11', h: 1600, w: 350 });
  documentState.docVer++;
  for (const r of S.ents.filter(e => e.type === 'rad')) step('rad fit', () => radFit(r));
  documentState.docVer++;

  /* ---------- electrics ---------- */
  elecGroupsSet([
    { n: 1, name: 'Освещение', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#f2d15e' },
    { n: 2, name: 'Освещение спален', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#e8b84a' },
    { n: 3, name: 'Розетки комнат', brk: 'C16 + УЗО 30 мА', cable: 'ВВГнг(А)-LS 3×2,5', col: '#c97cf0' },
    { n: 4, name: 'Розетки кухни', brk: 'Дифавтомат C16 30 мА', cable: 'ВВГнг(А)-LS 3×2,5', col: '#f08a6c' },
    {
      n: 5,
      name: 'Влажные зоны, бойлер, стирка',
      brk: 'Дифавтомат C16 10 мА',
      cable: 'ВВГнг(А)-LS 3×2,5',
      col: '#5aa0e0'
    },
    { n: 6, name: 'Варочная панель', brk: 'Дифавтомат C32 30 мА', cable: 'ВВГнг(А)-LS 3×6', col: '#e05a5a' },
    { n: 7, name: 'Слаботочные сети', brk: '—', cable: 'UTP cat.6', col: '#62c7f0' },
    {
      n: 8,
      name: 'Вентиляция и кондиционирование',
      brk: 'Дифавтомат C16 30 мА',
      cable: 'ВВГнг(А)-LS 3×2,5',
      col: '#6fbf73'
    }
  ]);
  elecCurSet(3);
  elecSockMethodSet('wall'); // socket lines in the walls: the screed is taken by the floor heating and the drains
  DV('panel', 900, YH - tg, { group: null, z: 1700 }); // in the hall, by the door to the tech room
  const SW = {
    hall: DV('sw2', XW - tg, 800, { group: 1, z: 900 }),
    tech: DV('sw1', 2700, YH + tg, { group: 1, z: 900 }),
    wc: DV('sw1', XW + tp, 7100, { group: 1, z: 900 }),
    bath: DV('sw1', XW + tp, 8850, { group: 1, z: 900 }),
    living: DV('sw2', XW + tg, 900, { group: 1, z: 900 }),
    corr: DV('sw1', 5600, YC0 + tg, { group: 1, z: 900 }),
    kids: DV('sw1', XE + tg, 900, { group: 2, z: 900 }),
    ward: DV('sw1', 11400, YC0 - tg, { group: 1, z: 900 }),
    bed1: DV('sw1', 6200, YC1 + tg, { group: 2, z: 900 }),
    bed2: DV('sw1', 9000, YC1 + tg, { group: 2, z: 900 }),
    office: DV('sw1', 11800, YC1 + tg, { group: 2, z: 900 })
  };
  const L = {};
  const spots = (key, list, kind = 'lspot', o = {}) => {
    L[key] = (L[key] || []).concat(list.map(([x, y]) => DV(kind, x, y, { group: 1, ...o })));
  };
  spots('hall', [
    [900, 900],
    [2100, 900],
    [900, 2300],
    [2100, 2300]
  ]);
  spots('tech', [[1500, 4300]], 'lsurf');
  spots('wc', [
    [800, 6000],
    [2100, 6000],
    [2100, 6900]
  ]);
  spots('bath', [
    [800, 8200],
    [2100, 8200],
    [800, 9700],
    [2100, 9700]
  ]);
  spots('corr', [
    [4200, 6600],
    [6000, 6600],
    [7800, 6600],
    [9600, 6600],
    [11400, 6600]
  ]);
  spots('ward', [
    [10200, 4800],
    [11600, 4800]
  ]);
  spots('kids', [[10800, 1800]], 'lchand', { lc: { arms: 5, drop: 400, dia: 600, col: '#2b2f35', shade: '#f2efe6' } });
  spots('bed1', [[5000, 9200]], 'lchand', { lc: { arms: 6, drop: 450, dia: 650, col: '#c9a640', shade: '#f2efe6' } });
  spots('bed2', [[8500, 9000]], 'lsurf');
  spots('office', [
    [10900, 8300],
    [11900, 8300],
    [10900, 9500],
    [11900, 9500],
    [10900, 10500],
    [11900, 10500]
  ]);
  spots(
    'living',
    [
      [4200, 3400],
      [4200, 4600],
      [5400, 5300],
      [6600, 5300]
    ],
    'lspot'
  );
  spots('dining', [[7600, 4600]], 'lpend', { lc: { shape: 'dome', n: 3, drop: 900, dia: 260, col: '#2b2f35' } });
  // sconces by the beds on their own switches
  DV('lwall', XB1 - tg, 8250, { z: 1300, group: 2, lc: { sw: 'own', shape: 'cone' } });
  DV('lwall', XB1 - tg, 10150, { z: 1300, group: 2, lc: { sw: 'own', shape: 'cone' } });
  // a magnetic track over the sofa zone
  step('track', () => {
    const tr = E('Освещение', {
      type: 'track',
      kind: 'mag48',
      mount: 'surface',
      col: 'black',
      z: '',
      drop: 400,
      stocks: [3000, 2000],
      pts: [P(4800, 700), P(8300, 700), P(8300, 2600)]
    });
    [
      [500, 'spot'],
      [1300, 'lin'],
      [2300, 'spot'],
      [3100, 'spot'],
      [3900, 'grid'],
      [4800, 'spot']
    ].forEach(([t, k]) =>
      E('Освещение', {
        type: 'tmod',
        track: tr.id,
        host: tr.id,
        t,
        kind: k,
        pw: TMK[k].pw,
        cct: 3000,
        beam: 36,
        tilt: 30,
        drop: 500
      })
    );
  });
  // sockets: general (group 3), wet rooms and appliances, low current
  for (const [x, y, k, z, g] of [
    [600, 0, 'sock2', 300, 3],
    [0, 4200, 'sockIP', 1000, 5],
    [0, 5100, 'sockIP', 1700, 5],
    [XW - tp, 5700, 'sockIP', 1050, 5],
    [XW - tp, 8600, 'sockIP', 1050, 5],
    [XW + tg, 3200, 'sock2', 1100, 4],
    [XW + tg, 4400, 'sock2', 1100, 4],
    [XW + tg, 5200, 'sock32', 150, 6],
    [XE - tg, 2500, 'sock2', 650, 3],
    [XE - tg, 3300, 'tv', 650, 7],
    [XE - tg, 3500, 'rj45', 650, 7],
    [4100, 0, 'sock2', 300, 3],
    [8400, 0, 'sock1', 300, 3],
    [8000, YC0 - tg, 'sock2', 300, 3],
    [6300, YC0 + tg, 'sock1', 300, 3],
    [10000, YC1 - tg, 'sock1', 300, 3],
    [XB1 - tg, 8100, 'sockUSB', 600, 3],
    [XB1 - tg, 10300, 'sockUSB', 600, 3],
    [XW + tp, 10200, 'sock2', 300, 3],
    [7650, Y, 'sock2', 600, 3],
    [9350, Y, 'sock2', 600, 3],
    [XB1 + tg, 8000, 'sock2', 300, 3],
    [X, 8200, 'sock2', 300, 3],
    [X, 10000, 'rj45', 300, 7],
    [XB2 + tg, 9700, 'sock2', 300, 3],
    [X, 300, 'sock2', 600, 3],
    [XE + tg, 2700, 'sock2', 300, 3],
    [9600, YK - tg, 'sock1', 300, 3]
  ])
    DV(k, x, y, { z, group: g });
  documentState.docVer++;
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  const key = (lights, sw, i) => {
    for (const l of lights || []) {
      const k = sw && switchKeys(sw)[i];
      if (!k) continue;
      l.swk = sw.id + '|' + k.id;
      l.group = sw.group;
    }
  };
  key(L.hall.slice(0, 2), SW.hall, 0);
  key(L.hall.slice(2), SW.hall, 1);
  key(L.tech, SW.tech, 0);
  key(L.wc, SW.wc, 0);
  key(L.bath, SW.bath, 0);
  key(L.living, SW.living, 0);
  key(L.dining, SW.living, 1);
  key(L.corr, SW.corr, 0);
  key(L.kids, SW.kids, 0);
  key(L.ward, SW.ward, 0);
  key(L.bed1, SW.bed1, 0);
  key(L.bed2, SW.bed2, 0);
  key(L.office, SW.office, 0);
  // the whole wiring is laid by the program: panel → switches, switch → lights, sockets on their own lines
  step('wiring', () => optimizeWiring());

  /* ---------- water and sewer lines: generated like the user does ---------- */
  documentState.docVer++;
  step('water', () => waterGenerate({}));
  step('sewer', () => sewerGenerate({}));

  /* ---------- ventilation: the unit in the tech room, mains in the corridor, adapters in the rooms ---------- */
  const VL = 'Вентиляция';
  const duct = (sys, d, pts, z, flow) =>
    E(VL, {
      type: 'duct',
      pts: pts.map(([x, y]) => P(x, y)),
      shape: 'round',
      d,
      w: d,
      hh: d,
      z,
      sys,
      flow: flow || 300,
      mat: 'Оцинкованная сталь',
      ins: 0,
      from: null,
      to: null
    });
  const plen = (x, y, o) =>
    E(VL, {
      type: 'hvu',
      kind: 'plen',
      p: P(x, y),
      rot: o.rot || 0,
      L: o.L || 1000,
      W: 150,
      H: 200,
      n: o.n || 1,
      d: o.d || 125,
      conn: o.conn || 'top',
      slots: o.slots || 2,
      sw: o.sw || 25,
      flow: o.flow,
      sys: o.sys,
      z: o.z || 2700
    });
  step('ventilation', () => {
    // two levels over the ceilings: supply right under the slab, extract under it — in plan they cross freely
    const ZS = SU - 130,
      ZE = SU - 440;
    const ahu = E(VL, {
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 540,
      sysS: 'П1',
      sysE: 'В1',
      p: P(1500, 4300),
      rot: 0,
      z: null
    });
    documentState.docVer++;
    const sp = hvSpigots(ahu);
    const by = r => sp.find(q => q.role === r);
    const sup = by('sup'),
      eta = by('eta'),
      oda = by('oda'),
      eha = by('eha');
    const at = (x, y, z) => {
      const q = P(x, y);
      q.z = z;
      return q;
    };
    // a run that leaves a spigot, steps up or down to its own level and goes on there
    const run = (sys, d, s, z, pts, flow) => {
      const dx = Math.sign(s.dir[0]) || 1;
      const e = duct(sys, d, [], z, flow);
      e.pts = [
        at(s.p[0], s.p[1], s.p[2]),
        at(s.p[0] + dx * 300, s.p[1], s.p[2]),
        at(s.p[0] + dx * 301, s.p[1], z),
        ...pts.map(([x, y]) => at(x, y, z))
      ];
      return e;
    };
    // outdoor air and exhaust go through the west wall
    if (oda)
      duct(
        'П1',
        250,
        [
          [oda.p[0], oda.p[1]],
          [-h, oda.p[1]]
        ],
        oda.p[2],
        540
      );
    if (eha)
      duct(
        'В1',
        250,
        [
          [eha.p[0], eha.p[1]],
          [-h, eha.p[1]]
        ],
        eha.p[2],
        540
      );
    // supply: through the living room to the corridor, along it and down the east side to the kids room
    const mS = run(
      'П1',
      250,
      sup,
      ZS,
      [
        [3900, sup.p[1]],
        [3900, 6800],
        [12300, 6800],
        [12300, 1200]
      ],
      540
    );
    // extract: to the corridor and along it to the wardrobe
    const mE = run(
      'В1',
      250,
      eta,
      ZE,
      [
        [3500, eta.p[1]],
        [3500, 6400],
        [9800, 6400]
      ],
      540
    );
    documentState.docVer++;
    // silencers right after the unit
    step('silencers', () => {
      insertSilencer(mS, 4, P(3900, 5800), { L: 600 });
      insertSilencer(mE, 4, P(3500, 5300), { L: 600 });
    });
    documentState.docVer++;
    // after the bedrooms the supply main is thinner: a reducer
    step('reducer', () => {
      const d = S.ents.find(
        e => e.type === 'duct' && e.sys === 'П1' && !e.flex && e.pts.some(q => q.y === 6800 && q.x > 9900)
      );
      if (!d) return;
      const i = d.pts.findIndex(
        (q, k) => k > 0 && d.pts[k - 1].y === 6800 && q.y === 6800 && d.pts[k - 1].x < 9900 && q.x > 9900
      );
      if (i > 0) insertInline('red', d, i, P(9900, 6800), {});
    });
    documentState.docVer++;
    // extract of the wet rooms, the tech room and the wardrobe: thin ducts to the main, diffusers in the ceilings
    duct(
      'В1',
      160,
      [
        [1500, 6400],
        [3500, 6400]
      ],
      ZE,
      200
    );
    duct(
      'В1',
      125,
      [
        [1500, 9000],
        [3250, 9000],
        [3250, 6400]
      ],
      ZE,
      100
    );
    duct(
      'В1',
      100,
      [
        [3000 - 200, 3700],
        [3000 - 200, eta.p[1]]
      ],
      ZE,
      20
    );
    duct(
      'В1',
      100,
      [
        [9800, 5500],
        [9800, 6400]
      ],
      ZE,
      20
    );
    DV('vdiff', 1500, 6400, { sys: 'В1', flow: 100, size: '160', layer: VL });
    DV('vdiff', 1500, 9000, { sys: 'В1', flow: 100, size: '160', layer: VL });
    DV('vdiff', 2800, 3700, { sys: 'В1', flow: 20, size: '100', layer: VL });
    DV('vdiff', 9800, 5500, { sys: 'В1', flow: 20, size: '100', layer: VL });
    // slot adapters: supply in the living room, the bedrooms, the office and the kids room; extract over the kitchen
    const pls = [
      plen(4600, 4500, { sys: 'П1', L: 1200, d: 160, flow: 120, rot: Math.PI / 2 }),
      plen(4600, 5500, { sys: 'П1', L: 1200, d: 160, flow: 120, rot: Math.PI / 2 }),
      plen(5000, 7900, { sys: 'П1', L: 1500, d: 160, slots: 3, flow: 120 }),
      plen(8500, 7900, { sys: 'П1', L: 1000, flow: 60 }),
      plen(11300, 7900, { sys: 'П1', L: 1000, flow: 60 }),
      plen(11900, 1200, { sys: 'П1', L: 1000, flow: 60, rot: Math.PI / 2 }),
      plen(5300, 5600, { sys: 'В1', L: 1000, flow: 100 }),
      plen(6600, 5600, { sys: 'В1', L: 1000, flow: 100 }),
      plen(7900, 5600, { sys: 'В1', L: 1000, flow: 100 })
    ];
    documentState.docVer++;
    for (const p of pls) step('flex', () => flexConnect(p));
    DV('eout', 0, 4050, { group: 8, z: 2500 }).feeds = ahu.id;
  });

  /* ---------- air conditioning: a ducted unit over the wardrobe for the kids room, a split in the living ---------- */
  step('ducted ac', () => {
    const ac = E('Кондиционирование', {
      type: 'ac',
      kind: 'duct',
      model: 'midea-mtiu12',
      cap: 3.52,
      p: P(10800, 4700),
      rot: 0,
      z: 2750, // hangs over the ceilings: the filter and the pump are within reach of the hatch
      cams: true,
      cn: 2,
      cd: 250,
      rn: 2,
      rd: 250,
      sysS: 'К1п',
      sysR: 'К1з',
      flow: 600,
      drain: 'pump',
      route: [],
      out: { p: P(X + th + 50, 4700), z: 600, mount: 'basket', rot: 0 },
      name: 'К1'
    });
    documentState.docVer++;
    // rigid galvanised runs from the chambers of the unit to the slot adapters
    const ps = [
      plen(10100, 2300, { sys: 'К1п', L: 1000, d: 250, slots: 3, flow: 300 }),
      plen(11300, 2300, { sys: 'К1п', L: 1000, d: 250, slots: 3, flow: 300 }),
      plen(10350, 5550, { sys: 'К1з', L: 800, d: 250, slots: 3, flow: 300, z: 2600 }),
      plen(11250, 5550, { sys: 'К1з', L: 800, d: 250, slots: 3, flow: 300, z: 2600 })
    ];
    documentState.docVer++;
    step('ac rigid', () => flexConnect(ac, null, { rigid: true }));
    DV('eout', X, 4700, { group: 8, z: 2500 }).feeds = ac.id;
    // a service hatch in the wardrobe ceiling under the unit
    E('Ревизионные люки', {
      type: 'rhatch',
      plane: 'ceil',
      kind: 'plastic',
      name: 'ЛР-2',
      w: 600,
      h: 600,
      z: 2600,
      p: P(10800, 4700),
      rot: 0,
      open: 'push',
      hinge: 'left',
      tileTh: 12
    });
  });
  step('split ac', () => {
    const pl = placeOnWall(P(XE - tg, 1000), 'wall');
    const ac = E('Кондиционирование', {
      type: 'ac',
      kind: 'split',
      cap: 5,
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: null,
      drain: 'sewer',
      route: [],
      out: { p: P(8300, -th - 50), z: 600, mount: 'basket', rot: -Math.PI / 2 },
      name: 'К2'
    });
    const Pt = acPorts(ac);
    const fr = [P(Pt.freon.p.x, Pt.freon.p.y)];
    fr[0].z = Pt.freon.z;
    if (Pt.out) {
      const q = P(Pt.out.p.x, Pt.out.p.y);
      q.z = Pt.out.z;
      fr.push(P(Pt.freon.p.x, 150), P(Pt.out.p.x, 150), q);
    }
    E('Кондиционирование', { type: 'acl', kind: 'freon', ac: ac.id, pts: fr, z: Pt.freon.z, ins: 9, cable: true });
    const end = P(Pt.drain.p.x, 200);
    end.z = 450;
    E('Кондиционирование', {
      type: 'acl',
      kind: 'drain',
      ac: ac.id,
      pts: [P(Pt.drain.p.x, Pt.drain.p.y), P(Pt.drain.p.x, 200), end],
      z: Pt.drain.z,
      slope: 0.02,
      mat: 'pvc16',
      dest: 'trap'
    });
  });

  /* ---------- calculations: light in the living room and the office, air in the living room and bedroom ---------- */
  step('light calc', () => {
    E('Светорасчёт', { type: 'lcalc', pts: rooms.living.map(p => P(p.x, p.y)), ...lcalcDefaults() });
    E('Светорасчёт', { type: 'lcalc', pts: rooms.office.map(p => P(p.x, p.y)), ...lcalcDefaults() });
  });
  step('air calc', () => {
    E('Аэрорасчёт', { type: 'acalc', pts: rooms.living.map(p => P(p.x, p.y)), ...acalcDefaults() });
    E('Аэрорасчёт', { type: 'acalc', pts: rooms.kids.map(p => P(p.x, p.y)), ...acalcDefaults(), show: false });
  });

  /* ---------- annotations ---------- */
  E('Размеры', { type: 'dim', a: P(-h, -h), b: P(X + h, -h), loc: P(X / 2, -1400) });
  E('Размеры', { type: 'dim', a: P(X + h, -h), b: P(X + h, Y + h), loc: P(X + 1400, Y / 2) });
  E('Размеры', { type: 'dim', a: P(0, 0), b: P(XW - tg, 0), loc: P(XW / 2, -800) });
  E('Размеры', { type: 'dim', a: P(XW + tg, 0), b: P(XE - tg, 0), loc: P(6000, -800) });
  E('Размеры', { type: 'dim', a: P(XE + tg, 0), b: P(X, 0), loc: P(10800, -800) });
  step('section', () =>
    E('Аннотации', {
      type: 'sect',
      kind: 'sect',
      a: P(-1200, 4600),
      b: P(X + 1200, 4600),
      flip: false,
      name: '1',
      vw: { scale: 50, depth: 6000, sheet: '', layers: {} }
    })
  );
  // room names and areas come from the floor zones; the calculations stay in their layers, switched off
  for (const n of ['Светорасчёт', 'Аэрорасчёт']) {
    const l = S.layers.find(x => x.name === n);
    if (l) l.on = false;
  }
  T_(X / 2 - 2500, -1900, `Дом 12,6 × 11 м — ${m2((X * Y) / 1e6)} в стенах`, 180);

  /* ---------- sheets ---------- */
  documentState.docVer++;
  step('sheets', () => {
    const sh0 = addSheet('Общие данные. Схема щита');
    addStarterSet();
    addImg(sh0, { k: 'scheme' });
    ventAlbum();
    proj().cur = proj().sheets[1].id;
  });
  void [wKW, wS1, wS2, wTB, wBB, sk1, dist];
}

