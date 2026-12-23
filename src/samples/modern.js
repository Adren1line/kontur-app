/**
 * samples/modern.js
 *
 * Demo project «Дом со вторым светом»: a two-storey house 15,6 × 10,8 m by the axes (≈ 250 m² of rooms).
 *  Этаж 1 (0,000; 3,3 m) — кухня-столовая-гостиная во всю южную сторону, гостиная в два этажа с витражом 4,8 × 6,2,
 *           консольная лестница вдоль несущей монолитной стены, холл, техпомещение (ввод, щит, бойлер, коллекторы,
 *           приточно-вытяжная установка), гостевой санузел, кладовая, кабинет под плоской кровлей.
 *  Этаж 2 (+3,300; 3,0 m) — мастер-спальня с гардеробной и ванной, две детские, детский санузел, постирочная,
 *           холл-галерея со стеклянным ограждением над гостиной.
 * The wet rooms of level 2 stand over the tech room and the guest bathroom: the risers go straight through.
 * Every discipline is filled in the way a user would do it, with the same functions as the villa (samples/villa.js).
 */
import {
  LV,
  applyDoorMode,
  ceilSet,
  computeType,
  defDoorCfg,
  defWinCfg,
  floorLayer,
  floorLayersOf,
  levelsState,
  lvCur,
  screedSet,
  stairDefaults,
  wallInfo,
  winAluCfg
} from '../blocks/building/index.js';
import { ASSETS } from '../blocks/catalog/index.js';
import { placeOnWall } from '../blocks/commands/index.js';
import {
  DEF_MODS,
  ceilAt,
  defBlk,
  elecCurSet,
  elecGroupsSet,
  elecSockMethodSet,
  lcalcDefaults,
  optimizeWiring,
  switchKeys
} from '../blocks/electrical/index.js';
import { MRPRE, curtainAtWindow } from '../blocks/finishes/index.js';
import { cbDefaults, cwCreate, kitAutofill, kitDefaults } from '../blocks/furniture/index.js';
import { radDefaults, radFit } from '../blocks/heating/index.js';
import {
  acPorts,
  acalcDefaults,
  flexConnect,
  hvSpigots,
  insertSilencer,
  ventAlbum,
  ventLinkAuto
} from '../blocks/hvac/index.js';
import { rsDemo } from '../blocks/plumbing/asm-riser.js';
import { FIXK, mfDefault, riserNodeDef, sewerGenerate, waterGenerate } from '../blocks/plumbing/index.js';
import { DEVK, FAMS } from '../blocks/routing/index.js';
import { addImg, addPlanVp, addSheet, addSpec, addStarterSet, addViewVp, proj } from '../blocks/views/index.js';
import { S, documentState, ensureLayer } from '../core/document.js';
import { P, dot, sub } from '../core/geom.js';
import { entsSet } from '../core/model-api.js';
import { query } from '../core/query.js';

/** Builds the demo house with the second light («Дом со вторым светом») with the element factory E(layer, fields). */
export function sampleModern(E) {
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
    'Лестницы и ограждения',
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
      console.error('sample modern: ' + name, err);
      return null;
    }
  };
  /* ---------- axes (plan of the owner, scratchpad nd1): x 1…7, y А…Д ---------- */
  const X = 15600,
    Y = 10800,
    YB = 7200, // the bearing wall (axis В)
    YG = 8400, // guest bathroom, store room (axis Г)
    YM = 5600, // level 2: bedrooms / wardrobe, gallery (axis Б)
    XT = 3000, // tech room (axis 2)
    XS = 4800, // guest bathroom (axis 3)
    XL = 6600, // level 2: laundry / kids room 2 (axis 4)
    XD = 8400, // level 2: kids room 1 / gallery (axis 5)
    XK = 9000, // store room
    XC = 10200; // the edge of the second light (axis 6)
  const wtT = id => computeType(S.wtypes.find(x => x.id === id)).total;
  const he = wtT('wt_gb300i') / 2, // 200: outer walls
    hb = wtT('wt_rc') / 2, // 110: the bearing wall
    tg = wtT('wt_gb100') / 2, // 60: partitions
    tp = wtT('wt_c112w') / 2, // 50: partitions of the wet rooms
    tl = wtT('wt_c623'); // the lining of the bearing wall behind the kitchen
  const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' },
    WARM = { k: 'paint', ral: 'RAL 9001', col: '#ece5d6' },
    SAGE = { k: 'paint', ral: 'RAL 7032', col: '#b8b5a5' },
    GRAPH = { k: 'paint', ral: 'RAL 7037', col: '#8d8f8c' },
    TILE = { k: 'tile', ral: '', col: '#d9dcd8' },
    FACADE = { k: 'none', ral: '', col: '#e6e3dc' };
  const LVs = LV();
  const lv1 = lvCur();
  lv1.n = 'Этаж 1';
  lv1.h = 3300;
  lv1.top = -150; // 150 mm of floor build-up: screed over the floor heating and the drains
  screedSet(150);
  const SU1 = lv1.h + lv1.top - (lv1.slab || 200), // 2950: the underside of the slab over level 1
    H2L = 3000, // walls of level 2: up to the roof
    H2 = lv1.h + H2L, // walls of the double-height living room
    HP = lv1.h + 250; // walls around the office: a parapet over its flat roof
  let SU = SU1, // the structural height of the level being built
    HE = lv1.h; // outer walls: up to the floor of the level above (they cut the slab: no slab edge on the facade)
  ceilSet(SU1);

  /* ---------- helpers ---------- */
  const Wt = (ax, ay, bx, by, wt, fa, fb, hh) =>
    E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: wtT(wt),
      h: hh || SU,
      z: 0,
      wt,
      fa: fa || WHITE,
      fb: fb || FACADE
    });
  const ext = (ax, ay, bx, by, hh, fa) => Wt(ax, ay, bx, by, 'wt_gb300i', fa || WHITE, FACADE, hh || HE);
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
  const PL = a => a.map(([x, y]) => P(x, y));
  const FZ = (pts, pre, o = {}) =>
    E('Полы', {
      type: 'floorz',
      pts,
      pre,
      name: o.name || '',
      ffl: 0,
      wet: pre === 'wet',
      ...(o.ppl ? { ppl: o.ppl } : {}),
      layers: o.layers ? o.layers.map(l => (typeof l === 'string' ? floorLayer(l) : l)) : floorLayersOf(pre),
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
  const closet = (runs, kind) =>
    step('closet ' + kind, () => {
      const cw = cwCreate(runs, kind, o => E('Мебель', o));
      cw.layer = 'Мебель';
      return cw;
    });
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
  const mk = (kind, x, y, cfg) => {
    const pl = placeOnWall(P(x, y), 'wall');
    return E('Сантехника', { type: 'fix', kind, p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg });
  };
  const blocks = () => {
    for (const e of query('dev', d => !d.blk && DEF_MODS[d.kind])) e.blk = defBlk(e.kind);
  };
  const key = (lights, sw, i) => {
    for (const l of lights || []) {
      const k = sw && switchKeys(sw)[i];
      if (!k) continue;
      l.swk = sw.id + '|' + k.id;
      l.group = sw.group;
    }
  };
  const riserHoles = () =>
    step('riser holes', () => {
      for (const f of query('fix', e => e.kind === 'riserW'))
        E('Отверстия и проходки', {
          type: 'shole',
          shape: 'rect',
          d: 200,
          w: 260,
          h: 160,
          rot: f.rot || 0,
          p: P(f.p.x, f.p.y),
          sleeve: true,
          fire: true
        });
    });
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
      conn: o.conn || 'side', // the space over the ceilings is low: the flexible tap leaves sideways
      slots: o.slots || 2,
      sw: o.sw || 25,
      flow: o.flow,
      sys: o.sys,
      z: o.z || 2700
    });

  /* ================= Этаж 1 ================= */
  /* ---------- walls: the outer ones around the living room go up through both levels ---------- */
  const wS1 = ext(0, 0, XC, 0), // south, under the bedrooms
    wS2 = ext(XC, 0, X, 0, H2), // south, the living room
    wE1 = ext(X, 0, X, YB + 90 + he, H2), // east, the living room
    wE2 = ext(X, YB + 90 + he, X, Y, HP), // east, the office
    wN1 = ext(X, Y, XC, Y, HP), // north, the office
    wN2 = ext(XC, Y, 0, Y), // north
    wW = ext(0, Y, 0, 0); // west
  const tN = x => X - x, // position along the north wall of the office (runs east → west)
    tN2 = x => XC - x, // along the north wall west of it
    tW = y => Y - y; // along the west wall (north → south)
  const RC = 'wt_rc';
  // inner walls are drawn from axis to axis (the joins keep their ends there): a position along a wall is the plan coordinate
  // less the axis the wall starts at
  const wB1 = Wt(0, YB, XC, YB, RC, WHITE, WARM), // the bearing wall: hall, tech room | kitchen
    wB2 = Wt(XC, YB, X, YB, RC, WHITE, WARM), // office | living room (the stair hangs on it)
    wBC = Wt(XC, YB, XC, Y, RC, WHITE, WHITE); // hall, store room | office
  // a lining in front of the bearing wall: the sockets and the pipes of the kitchen stay out of the monolith
  const YK = YB - hb - tl; // the face of the lining
  const wLin = Wt(0, YK + tl / 2, 5800, YK + tl / 2, 'wt_c623', WHITE, WARM);
  wLin.gko = -130; // the frame and the sheets go along the lining: the block of sockets over the worktop stands between the studs
  const wT = g100(XT, YB, XT, Y, WHITE, WHITE), // tech room | hall, guest bathroom
    wG1 = wet(XT, YG, XS, YG, TILE, WHITE), // guest bathroom | hall
    wG2 = wet(XS, YG, XS, Y, TILE, WHITE), // guest bathroom | hall
    wK1 = g100(XK, YG, XC, YG, WHITE, WHITE), // store room | hall
    wK2 = g100(XK, YG, XK, Y, WHITE, WHITE); // hall | store room

  /* ---------- doors and windows ---------- */
  const dE = DOOR(wN2, tN2(6300), 1000, { h: 2100, flip: true });
  dE.cfg.mode = 'entry';
  step('entry door', () => applyDoorMode(dE.cfg, 'entry'));
  E('Двери', { type: 'opening', host: wB1.id, t: 6600, w: 1400, h: 2400, sill: 0 }); // hall → dining
  DOOR(wT, 7800 - YB, 800, { hand: true }); // hall → tech room
  DOOR(wG1, 3900 - XT, 700, { kind: 'hidden', flip: true }); // hall → guest bathroom
  DOOR(wK1, 9600 - XK, 700, { flip: true }); // hall → store room
  DOOR(wBC, 7800 - YB, 800, { flip: true, hand: true }); // hall → office
  WIN(wN2, tN2(7700), 1200, 1500, 850); // hall
  WIN(wW, tW(9200), 700, 600, 1600); // tech room
  WIN(wN2, tN2(3900), 600, 600, 1600); // guest bathroom
  WIN(wN1, tN(12900), 2400, 1500, 850); // office
  WIN(wE2, 9000 - (YB + 90 + he), 1500, 1500, 850); // office, east
  WIN(wW, tW(3600), 2400, 1500, 850); // dining table
  WIN(wS1, 2400, 1800, 1500, 850); // kitchen
  // glazing to the terrace with a double door, the glazing of the second light, tall east windows
  const vitT = WIN(wS1, 7500, 4400, 2600, 0, winAluCfg(4400, 2600));
  step('terrace door', () => {
    vitT.cfg.alu.cols = '0, 1800, 0';
    vitT.cfg.alu.rows = '0';
    vitT.cfg.alu.cells = {
      '0,0': { t: 'glass', hg: 'L', open: 'out' },
      '1,0': { t: 'door2', hg: 'L', open: 'out' },
      '2,0': { t: 'glass', hg: 'L', open: 'out' }
    };
  });
  const vitL = WIN(wS2, 12900 - XC, 4800, 6200, 0, winAluCfg(4800, 6200));
  step('second light glazing', () => {
    vitL.cfg.alu.cols = '0, 0, 0, 0';
    vitL.cfg.alu.rows = '2600, 700, 0';
    vitL.cfg.alu.cells = {};
  });
  // the east glazing of the living room, through both levels (one opening: two windows one over another in a wall
  // would be two openings at the same place of the plan)
  const vitE = WIN(wE1, 3200, 2400, 5400, 300, winAluCfg(2400, 5400));
  step('east glazing', () => {
    vitE.cfg.alu.cols = '0, 0';
    vitE.cfg.alu.rows = '2300, 700, 0';
    vitE.cfg.alu.cells = {};
  });

  /* ---------- structure: slab on the ground, terrace, canopy ---------- */
  const OUT = [P(-he, -he), P(X + he, -he), P(X + he, Y + he), P(-he, Y + he)];
  E('Перекрытия', { type: 'slab', pts: OUT.map(p => P(p.x, p.y)), th: 200, z: lv1.top });
  E('Перекрытия', { type: 'slab', pts: R4(XS, -3200, X + he, -he), th: 150, z: -50, name: 'Терраса' });

  /* ---------- the cantilever stair along the bearing wall: 19 risers 174 × 270, 1 m wide ---------- */
  const YS = YB - hb - 500, // the axis of the flight
    XSB = 14260, // the first riser: 1,1 m from the east wall
    XST = XSB - 18 * 270; // 9400: the last riser, the flight ends 0,8 m inside the gallery
  step('stair', () =>
    E('Лестницы и ограждения', {
      type: 'stair',
      kind: 'straight',
      ...stairDefaults(),
      p: P(XSB, YS),
      rot: Math.PI,
      H: lv1.h,
      n: 19,
      g: 270,
      w: 1000,
      mat: 'cant',
      fin: 'wood',
      cantSide: 'outer',
      rails: {
        outer: { on: true, type: 'glass', mount: 'glass_side', H: 900 },
        inner: { on: false, type: 'none', mount: 'wall', H: 900 }
      }
    })
  );

  /* ---------- floors ---------- */
  const SY = YS - 550; // the south edge of the stair opening
  const rooms = {
    living: R4(he, he, X - he, YB - hb),
    tech: R4(he, YB + hb, XT - tg, Y - he),
    wc: R4(XT + tg, YG + tp, XS - tp, Y - he),
    hall: PL([
      [XT + tg, YB + hb],
      [XC - hb, YB + hb],
      [XC - hb, YG - tg],
      [XK - tg, YG - tg],
      [XK - tg, Y - he],
      [XS + tp, Y - he],
      [XS + tp, YG - tp],
      [XT + tg, YG - tp]
    ]),
    store: R4(XK + tg, YG + tg, XC - hb, Y - he),
    office: R4(XC + hb, YB + hb, X - he, Y - he),
    // the part of the living room under the slab of level 2 (the ceiling), without the stair opening
    dining: PL([
      [he, he],
      [XC, he],
      [XC, SY],
      [XST, SY],
      [XST, YB - hb],
      [he, YB - hb]
    ])
  };
  FZ(rooms.living, 'eng', {
    name: 'Кухня-столовая-гостиная',
    ppl: 5,
    cover: { mat: 'eng', pat: 'herring', size: '120x600', col: '#b48a5e', trans: {} }
  });
  FZ(rooms.tech, 'tile', { name: 'Техпомещение' });
  FZ(rooms.wc, 'wet', {
    name: 'Санузел гостевой',
    layers: ['ufh', 'screed', 'hydro', 'glue', 'tile'],
    cover: { mat: 'stone', pat: 'hex', size: '200x200', col: '#e7e4dd', trans: {} }
  });
  FZ(rooms.hall, 'tile', {
    name: 'Холл',
    cover: { mat: 'stone', pat: 'half', size: '600x600', col: '#cfcac0', trans: {} }
  });
  FZ(rooms.store, 'vinyl', { name: 'Кладовая' });
  FZ(rooms.office, 'eng', {
    name: 'Кабинет',
    ppl: 1,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#a98560', trans: {} }
  });
  // the terrace: a deck on the slab
  FZ(R4(XS, -3200, X + he, -he), 'eng', {
    name: 'Терраса',
    layers: [{ k: 'screed', th: 135 }, 'eng'],
    cover: { mat: 'eng', pat: 'deck', size: '140x2000', col: '#9a7b5c', trans: {} }
  });

  /* ---------- ceilings: ducts go over them (two levels in the hall, one over the kitchen and the dining) ---------- */
  CL(rooms.dining, 2700, { fin: 'sat', prof: 'float' });
  CL(rooms.wc, 2400);
  CL(rooms.hall, 2400);
  CL(rooms.store, 2400);
  CL(rooms.office, 2700);
  documentState.docVer++;

  /* ---------- tech room: water entry, boiler, manifolds, the ventilation unit ---------- */
  const risers = () => {
    const rw = FX('riserW', 2450, Y - he, { y: 0, gap: 90 });
    step('water entry nodes', () => {
      rw.cfg.nodes = [
        { ...riserNodeDef('hvs', -45), dir: 'left', z: 700 },
        { ...riserNodeDef('gvs', 45), dir: 'left', z: 850 }
      ];
    });
    // the sewer riser: the riser assembly of POLO-KAL NG (plumbing/asm-riser.js), the axis 90 mm off the wall (the clamp POLO-CLIP DN110)
    step('sewer riser', () => {
      const pk = placeOnWall(P(2750, Y - he), 'wall');
      rsDemo(E, { p: pk.p, rot: pk.rot, y: 90, num: 1, tees: [{ z: 300, dn: 110, ang: 45, dir: 'left' }] });
    });
    riserHoles();
  };
  risers();
  FX('boiler', 600, Y - he, { type: 'round', vol: 200, pw: 3000, z: 1200 });
  step('manifolds', () => {
    mk('manifold', 1500, Y - he, { ...mfDefault('water', 'plumber'), cab: 'cab', dy: 57 });
    mk('manifold', XT - tg, 8900, mfDefault('heat', 'plumber'));
    mk('manifold', XT - tg, 9750, mfDefault('ufh', 'plumber'));
  });

  /* ---------- guest bathroom: WC, sink with a mirror, electric towel warmer, water underfloor heating ---------- */
  FX('wcinst', 4300, Y - he, { mount: 'wall' });
  FX('sink', XT + tg, 9300, { w: 500 });
  FX('towel', XS - tp, 9300, { kind: 'el', shape: 'ladder', w: 500, h: 800, z: 800, pw: 250 });
  mirror(wT, XT, 9300, P(3900, 9300));
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'water',
    lay: 'snake',
    step: 150,
    edge: 80,
    pts: R4(XT + tg + 80, YG + tp + 80, XS - tp - 80, Y - he - 700)
  });

  /* ---------- kitchen along the bearing wall, island; dining; living room under the second light ---------- */
  const kit = E('Кухня', {
    type: 'kitchen',
    runs: [{ a: P(4600, YK), b: P(he, YK), n: P(0, -1) }],
    cfg: { ...kitDefaults(), hoodH: 'norm' },
    mods: []
  });
  step('kitchen', () => kitAutofill(kit));
  E('Кухня', {
    type: 'kisland',
    kind: 'island_seat',
    p: P(2400, 5000),
    rot: 0,
    cfg: { equip: 'hob', L: 2600, ov: 300 },
    mods: null,
    kit: kit.id
  });
  I('dtable', 7500, 2900, 0);
  for (const [x, y, r] of [
    [6900, 2300, 0],
    [7500, 2300, 0],
    [8100, 2300, 0],
    [6900, 3500, Math.PI],
    [7500, 3500, Math.PI],
    [8100, 3500, Math.PI]
  ])
    I('chair', x, y, r);
  I('rug', 12700, 3300, Math.PI / 2);
  I('sofa', 11400, 3300, -Math.PI / 2);
  I('ctable', 12800, 3300, Math.PI / 2);
  I('armchair', 12600, 1300, 0);
  I('armchair', 13800, 1400, -Math.PI / 6);
  I('floorlamp', 11200, 1500, 0);
  I('plant', X - he - 500, 700);
  I('plant', XC + 300, 5300);
  step('tv', () => {
    const pl = placeOnWall(P(X - he, 5250), 'wall');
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
    E('Мебель', { type: 'cab', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: { ...cbDefaults('tvst'), w: 1400 } });
  });
  curtain(7500, he + 100, 'ceil_pl', { ext: 300, open: 0.6, col: '#8b7d6b', rows: 2, z: 2700 });

  /* ---------- hall, store room, office ---------- */
  closet([{ a: P(XK - tg, Y - he - 100), b: P(XK - tg, YG + 200), n: P(-1, 0) }], 'coupe');
  closet([{ a: P(XC - hb, YG + tg + 50), b: P(XC - hb, Y - he), n: P(-1, 0) }], 'wardrobe');
  I('desk', 12900, Y - he - 450, Math.PI);
  I('cf_chair_arms', 12900, 9500, 0);
  I('sideboard', XC + hb + 250, 9600, Math.PI / 2);
  I('cf_sofa_2', 14700, 7900, Math.PI);
  curtain(12900, Y - he - 100, 'wall_rod', { ext: 250, open: 0.5, col: '#a59b8c' });

  /* ---------- heating: convectors in the floor along the glazing, panels under the windows ---------- */
  RAD('conv', 6400, he, { L: 1800, w: 280, d: 110 });
  RAD('conv', 8600, he, { L: 1800, w: 280, d: 110 });
  RAD('conv', 11700, he, { L: 2000, w: 280, d: 110 });
  RAD('conv', 14100, he, { L: 2000, w: 280, d: 110 });
  RAD('panel', 2400, he, { type: '22', h: 500 });
  RAD('panel', he, 3600, { type: '22', h: 500 });
  RAD('conv', X - he, 3200, { L: 2000, w: 280, d: 110 });
  RAD('panel', 7700, Y - he, { type: '22', h: 500 });
  RAD('panel', 12900, Y - he, { type: '22', h: 500 });
  RAD('panel', X - he, 9000, { type: '22', h: 500 });
  documentState.docVer++;
  for (const r of query('rad')) step('rad fit', () => radFit(r));
  documentState.docVer++;

  /* ---------- electrics ---------- */
  elecGroupsSet([
    { n: 1, name: 'Освещение 1 этажа', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#f2d15e' },
    { n: 2, name: 'Освещение 2 этажа', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#e8b84a' },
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
  DV('panel', he, 8350, { group: null, z: 1700 }); // in the tech room, on the outer wall
  const SW = {
    hall: DV('sw2', 5600, Y - he, { group: 1, z: 900 }),
    tech: DV('sw1', XT - tg, 8400, { group: 1, z: 900 }),
    wc: DV('sw1', 4450, YG - tp, { group: 1, z: 900 }),
    store: DV('sw1', 9150, YG - tg, { group: 1, z: 900 }),
    office: DV('sw1', 9950, YG - tg, { group: 1, z: 900 }), // in the hall by the door: the wall of the office is monolithic
    living: DV('sw2', 5600, YK, { group: 1, z: 900 }),
    kitchen: DV('sw1', he, 5900, { group: 1, z: 900 })
  };
  const L = {};
  const spots = (k, list, kind = 'lspot', o = {}) => {
    L[k] = (L[k] || []).concat(list.map(([x, y]) => DV(kind, x, y, { group: 1, ...o })));
  };
  spots('hallA', [
    [3700, 7800],
    [5300, 7800],
    [6900, 7800],
    [8500, 7800]
  ]);
  spots('hallB', [
    [5800, 9500],
    [6900, 9500],
    [8000, 9500]
  ]);
  spots('tech', [[1500, 9300]], 'lsurf');
  spots('wc', [
    [3500, 9000],
    [3500, 10000],
    [4300, 9500]
  ]);
  spots('store', [[9600, 9500]]);
  spots('office', [
    [11700, 8200],
    [12900, 8200],
    [14100, 8200],
    [11700, 9800],
    [12900, 9800],
    [14100, 9800]
  ]);
  spots('kitchen', [
    [1200, 6200],
    [2400, 6200],
    [3600, 6200],
    [1200, 3800],
    [3600, 3800]
  ]);
  spots('dining', [[7500, 2900]], 'lpend', {
    lc: { shape: 'dome', n: 3, drop: 1050, dia: 260, col: '#2b2f35', canopy: 'round', over: 'table' }
  });
  spots('diningS', [
    [5600, 1200],
    [7500, 1200],
    [9400, 1200],
    [5600, 5000],
    [7500, 5000],
    [9400, 5000]
  ]);
  // sockets: general (group 3), kitchen, wet rooms and appliances, low current
  const skTV = DV('sock2', X - he, 4800, { z: 650, group: 3 });
  for (const [x, y, k, z, g] of [
    [he, 7700, 'sockIP', 1000, 5],
    [1100, Y - he, 'sockIP', 1700, 5],
    [XT + tg, 9700, 'sockIP', 1050, 5],
    [XS - tp, 9850, 'sockIP', 1050, 5],
    [1000, YK, 'sock2', 1100, 4],
    [2600, YK, 'sock2', 1100, 4],
    [4200, YK, 'sock2', 1100, 4],
    [600, YK, 'sock32', 150, 6],
    [he, 1500, 'sock2', 300, 3],
    [4200, he, 'sock2', 300, 3],
    [X - he, 5500, 'tv', 650, 7],
    [X - he, 5700, 'rj45', 650, 7],
    [5100, he, 'sock1', 300, 3],
    [XK - tg, 8900, 'sock1', 300, 3],
    [9300, Y - he, 'sock1', 300, 3],
    [11500, Y - he, 'sock2', 300, 3],
    [14300, Y - he, 'sock2', 300, 3],
    [14400, Y - he, 'rj45', 300, 7],
    [X - he, 7900, 'sock2', 300, 3],
    [X - he, 10100, 'sock2', 300, 3]
  ])
    DV(k, x, y, { z, group: g });
  documentState.docVer++;
  blocks();
  key(L.hallA, SW.hall, 0);
  key(L.hallB, SW.hall, 1);
  key(L.tech, SW.tech, 0);
  key(L.wc, SW.wc, 0);
  key(L.store, SW.store, 0);
  key(L.office, SW.office, 0);
  key(L.diningS, SW.living, 0);
  key(L.dining, SW.living, 1);
  key(L.kitchen, SW.kitchen, 0);
  // the whole wiring is laid by the program: panel → switches, switch → lights, sockets on their own lines
  step('wiring 1', () => optimizeWiring());
  // the line of the TV socket goes in the screed: in the walls it would cross the glazing of the second light
  for (const w of query('wire', q => q.from === skTV.id || q.to === skTV.id)) w.method = 'floor';

  /* ---------- water and sewer lines: generated like the user does ---------- */
  documentState.docVer++;
  step('water 1', () => waterGenerate({}));
  step('sewer 1', () => sewerGenerate({}));
  documentState.docVer++;

  /* ---------- ventilation: the unit in the tech room, the mains over the hall ceiling, risers to level 2 ---------- */
  const at = (x, y, z) => {
    const q = P(x, y);
    q.z = z;
    return q;
  };
  const XR = 2800, // the risers to level 2: in the tech room, in a box of the master bathroom above
    AY = 7980; // the unit: its spigots set the axes of the mains
  let SYV = AY + 213, // the supply main
    EYV = AY - 212; // the extract main
  const YRS = SYV + 340, // the supply riser Ø200: north of the supply main
    YRE = EYV - 330; // the extract riser Ø250: between the extract main and the bearing wall
  step('ventilation 1', () => {
    // two levels over the hall ceiling: supply under the slab, extract under it — in plan they cross freely
    const ZS = SU1 - 135,
      ZE = 2540;
    const ahu = E(VL, {
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 660,
      sysS: 'П1',
      sysE: 'В1',
      p: P(1460, AY),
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
    SYV = sup.p[1];
    EYV = eta.p[1];
    // a run that leaves a spigot, steps up or down to its own level and goes on there
    const run = (sys, d, sg, z, pts, flow) => {
      const dx = Math.sign(sg.dir[0]) || 1;
      const e = duct(sys, d, [], z, flow);
      e.pts = [
        at(sg.p[0], sg.p[1], sg.p[2]),
        at(sg.p[0] + dx * 300, sg.p[1], sg.p[2]),
        at(sg.p[0] + dx * 301, sg.p[1], z),
        ...pts.map(([x, y]) => at(x, y, z))
      ];
      return e;
    };
    // outdoor air and exhaust go through the west wall
    for (const [q, sys] of [
      [oda, 'П1'],
      [eha, 'В1']
    ])
      if (q)
        duct(
          sys,
          250,
          [
            [q.p[0], q.p[1]],
            [0, q.p[1]]
          ],
          q.p[2],
          660
        );
    // the mains along the hall: supply on to the office, extract to the store room
    const mS = run('П1', 250, sup, ZS, [[9950, SYV]], 660);
    const mE = run('В1', 250, eta, ZE, [[9700, EYV]], 630);
    documentState.docVer++;
    step('silencers', () => {
      insertSilencer(mS, 3, P(4300, SYV), { L: 600 });
      insertSilencer(mE, 3, P(4300, EYV), { L: 600 });
    });
    documentState.docVer++;
    // the risers to level 2: vertical runs up to the slab, linked through it at the end (ventLinkAuto)
    // (a short tap from the main, then up)
    const rise = (sys, d, y0, y, z) => {
      const e = duct(sys, d, [], z, 300);
      e.pts = [at(XR, y0, z), at(XR, y, z), at(XR, y + 1, SU1 - 40)];
    };
    rise('П1', 200, SYV, YRS, ZS);
    rise('В1', 250, EYV, YRE, ZE);
    // supply to the dining room and the living room; extract over the kitchen
    duct(
      'П1',
      200,
      [
        [7800, SYV],
        [7800, 3000]
      ],
      ZS,
      300
    );
    const kx = duct('В1', 160, [], 2830, 160);
    kx.pts = [at(3400, EYV, ZE), at(3400, 7420, ZE), at(3400, 7419, 2830), at(3400, 5900, 2830)];
    // supply to the office: through the store room
    duct(
      'П1',
      125,
      [
        [9800, SYV],
        [9800, 8750],
        [12300, 8750]
      ],
      ZS,
      60
    );
    // extract of the guest bathroom, the tech room and the store room
    for (const [x, y, d, f] of [
      [3900, 9500, 160, 100],
      [2570, 7400, 100, 30],
      [9500, 9500, 100, 20]
    ]) {
      duct(
        'В1',
        d,
        [
          [x, y],
          [x, EYV]
        ],
        ZE,
        f
      );
      DV('vdiff', x, y, { sys: 'В1', flow: f, size: String(d), layer: VL, ...(x < XT ? { z: 2520 } : {}) });
    }
    const pls = [
      plen(7100, 5300, { sys: 'П1', L: 1200, d: 160, flow: 100, rot: -Math.PI / 2 }),
      plen(8500, 4300, { sys: 'П1', L: 1200, d: 160, flow: 100, rot: Math.PI / 2 }),
      plen(7100, 3300, { sys: 'П1', L: 1200, d: 160, flow: 100, rot: -Math.PI / 2 }),
      plen(12850, 8750, { sys: 'П1', L: 1000, flow: 60, rot: Math.PI / 2 }),
      plen(2700, 6450, { sys: 'В1', L: 1000, flow: 80, rot: -Math.PI / 2 }),
      plen(4100, 6050, { sys: 'В1', L: 1000, flow: 80, rot: Math.PI / 2 })
    ];
    documentState.docVer++;
    for (const q of pls) step('flex', () => flexConnect(q));
    DV('eout', he, 7500, { group: 8, z: 2500 }).feeds = ahu.id;
  });

  /* ---------- air conditioning of the living room: a split on the east wall, over the TV ---------- */
  step('split ac', () => {
    // over the TV, north of the east glazing: the pier south of it is cut off by the glazing of both walls (no way for a
    // cable or a pipe in the wall)
    const pl = placeOnWall(P(X - he, 5250), 'wall');
    const ac = E('Кондиционирование', {
      type: 'ac',
      kind: 'split',
      cap: 7,
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: null,
      drain: 'sewer',
      route: [],
      out: { p: P(X + he + 50, 5250), z: 600, mount: 'basket', rot: 0 },
      name: 'К2'
    });
    const Pt = acPorts(ac);
    const fr = [P(Pt.freon.p.x, Pt.freon.p.y)];
    fr[0].z = Pt.freon.z;
    if (Pt.out) {
      const q = P(Pt.out.p.x, Pt.out.p.y);
      q.z = Pt.out.z;
      fr.push(P(Pt.out.p.x, Pt.freon.p.y), q);
    }
    E('Кондиционирование', { type: 'acl', kind: 'freon', ac: ac.id, pts: fr, z: Pt.freon.z, ins: 9, cable: true });
    const end = P(Pt.drain.p.x, Pt.drain.p.y + 200);
    end.z = 450;
    E('Кондиционирование', {
      type: 'acl',
      kind: 'drain',
      ac: ac.id,
      pts: [P(Pt.drain.p.x, Pt.drain.p.y), P(Pt.drain.p.x, Pt.drain.p.y + 200), end],
      z: Pt.drain.z,
      slope: 0.02,
      mat: 'pvc16',
      dest: 'trap'
    });
  });

  /* ---------- calculations and annotations of level 1 ---------- */
  step('light calc', () => {
    E('Светорасчёт', { type: 'lcalc', pts: rooms.office.map(q => P(q.x, q.y)), ...lcalcDefaults() });
  });
  step('air calc', () => {
    E('Аэрорасчёт', { type: 'acalc', pts: rooms.office.map(q => P(q.x, q.y)), ...acalcDefaults() });
  });
  const dims = (y0 = -3800) => {
    E('Размеры', { type: 'dim', a: P(-he, -he), b: P(X + he, -he), loc: P(X / 2, y0 - 600) });
    E('Размеры', { type: 'dim', a: P(X + he, -he), b: P(X + he, Y + he), loc: P(X + 1600, Y / 2) });
    for (const [a, b] of [
      [0, XT],
      [XT, XS],
      [XS, XC],
      [XC, X]
    ])
      E('Размеры', { type: 'dim', a: P(a, -he), b: P(b, -he), loc: P((a + b) / 2, y0) });
    for (const [a, b] of [
      [0, YB],
      [YB, Y]
    ])
      E('Размеры', { type: 'dim', a: P(-he, a), b: P(-he, b), loc: P(-1000, (a + b) / 2) });
  };
  dims();
  const sect = step('section', () =>
    E('Аннотации', {
      type: 'sect',
      kind: 'sect',
      a: P(12300, -1500),
      b: P(12300, Y + 1500),
      flip: false,
      name: '1',
      vw: { scale: 50, depth: 6000, sheet: '', layers: {} }
    })
  );
  T_(X / 2 - 3600, -5000, 'Этаж 1 — дом 15,6 × 10,8 м в осях, гостиная со вторым светом', 180);
  documentState.docVer++;

  /* ================= Этаж 2 ================= */
  // 3,0 m up to the roof slab; the level height counts the slab over it (350 mm with the roofing) like the levels below
  const lv2 = { id: LVs.nid++, n: 'Этаж 2', z: lv1.z + lv1.h, h: H2L + 350, top: lv1.top, slab: lv1.slab };
  LVs.list.push(lv2);
  LVs.ents[lv1.id] = S.ents;
  entsSet([]);
  LVs.cur = lv2.id;
  SU = HE = H2L;
  documentState.docVer++;
  // outer walls over the west part; the wall over the bearing one closes the second light from the office roof
  const YU = YB + 90; // its inner face is flush with the bearing wall below
  const uG = ext(X - he, YU, XC, YU),
    uE = ext(XC, YU, XC, Y),
    uN = ext(XC, Y, 0, Y),
    uW = ext(0, Y, 0, 0),
    uS = ext(0, 0, XC, 0);
  const uB = Wt(0, YB, XC, YB, RC, WHITE, WHITE); // the bearing wall goes on
  // the slab: the whole house (over the office it carries the flat roof) with the void of the second light
  E('Перекрытия', { type: 'slab', pts: OUT.map(p => P(p.x, p.y)), th: 200, z: lv2.top });
  E('Отверстия и проходки', {
    type: 'shole',
    shape: 'rect',
    p: P((XC + X - he) / 2, (he + YB - hb) / 2),
    w: X - he - XC,
    h: YB - hb - he,
    rot: 0,
    sleeve: false,
    name: 'Второй свет'
  });
  // glass railing of the gallery along the void
  E('Лестницы и ограждения', { type: 'rail', kind: 'glass', h: 1000, z: 0, pts: [P(XC, he), P(XC, YS - 500)] });
  // roofs: over the two-storey part and over the office
  step('roofs', () => {
    E('Кровля', {
      type: 'roof',
      pts: PL([
        [-he, -he],
        [X + he, -he],
        [X + he, YU + he],
        [XC + he, YU + he],
        [XC + he, Y + he],
        [-he, Y + he]
      ]),
      kind: 'flat',
      slope: 0,
      ov: 300,
      th: 350,
      z: H2L,
      col: '#4a4f57',
      gcol: '#e4dfd5'
    });
    E('Кровля', {
      type: 'roof',
      pts: R4(XC + he, YU + he, X - he, Y - he),
      kind: 'flat',
      slope: 0,
      ov: 0,
      th: 200,
      z: lv2.top,
      col: '#5a5f66',
      gcol: '#e4dfd5'
    });
  });

  /* ---------- partitions of level 2 ---------- */
  const uM = g100(0, YM, XD, YM, WHITE, WHITE), // bedrooms | wardrobe, hall
    uMK = g100(XS, 0, XS, YM, SAGE, WARM), // master bedroom | kids room 1
    uKG = g100(XD, 0, XD, YM, WHITE, SAGE), // kids room 1 | gallery
    uWH = g100(XT, YM, XT, YB, WHITE, WHITE), // wardrobe | hall
    // drawn from the outer wall: the studs and the joints of the sheets are counted from there and leave the ducts free
    uBW = wet(XT, Y, XT, YB, TILE, TILE), // master bathroom | kids bathroom
    uKL = wet(XS, Y, XS, YB, TILE, TILE), // kids bathroom | laundry
    uLK = wet(XL, YB, XL, Y, TILE, SAGE); // laundry | kids room 2
  // the box of the ventilation risers in the master bathroom
  const XBX = XR - 180,
    YBX = YRS + 180;
  wet(XBX, YB, XBX, YBX, TILE, WHITE);
  wet(XBX, YBX, XT, YBX, TILE, WHITE);
  DOOR(uM, 4000, 800, { flip: true }); // hall → master bedroom
  DOOR(uM, 7600, 800, { flip: true, hand: true }); // hall → kids room 1
  DOOR(uM, 2500, 700, { kind: 'hidden', hand: true }); // master bedroom → wardrobe
  DOOR(uB, 1500, 700, { kind: 'hidden' }); // wardrobe → master bathroom
  DOOR(uB, 3900, 700, { kind: 'hidden' }); // hall → kids bathroom
  DOOR(uB, 5700, 800, { hand: true }); // hall → laundry
  DOOR(uB, 8300, 800); // hall → kids room 2
  // the panoramic window of the master bedroom (a French balcony: fixed glass up to the rail height, sashes above)
  const vitM = WIN(uS, 2400, 3000, 2400, 100, winAluCfg(3000, 2400));
  step('french balcony', () => {
    vitM.cfg.alu.cols = '0, 0, 0';
    vitM.cfg.alu.rows = '1000, 0';
    vitM.cfg.alu.cells = { '0,1': { t: 'tt', hg: 'L', open: 'in' }, '2,1': { t: 'tt', hg: 'R', open: 'in' } };
  });
  WIN(uW, Y - 2800, 1200, 1500, 850); // master bedroom, west
  WIN(uS, 6600, 1800, 1500, 850); // kids room 1
  WIN(uS, 9300, 1400, 2000, 500); // gallery: the library by the window
  WIN(uW, Y - 9000, 900, 900, 1400); // master bathroom
  WIN(uN, XC - 1500, 900, 900, 1400);
  WIN(uN, XC - 3900, 600, 600, 1600); // kids bathroom
  WIN(uN, XC - 5700, 600, 600, 1600); // laundry
  WIN(uN, XC - 8400, 1800, 1500, 850); // kids room 2
  WIN(uE, 9000 - YU, 1200, 1500, 850);
  // the opening of the stair in the slab: the flight ends 0,8 m inside the gallery
  E('Отверстия и проходки', {
    type: 'shole',
    shape: 'rect',
    p: P((XST + XC) / 2, (SY + YB - hb) / 2),
    w: XC - XST,
    h: YB - hb - SY,
    rot: 0,
    sleeve: false,
    name: 'Проём лестницы'
  });
  E('Лестницы и ограждения', { type: 'rail', kind: 'glass', h: 1000, z: 0, pts: [P(XC, SY), P(XST, SY)] });

  /* ---------- floors and ceilings of level 2 ---------- */
  const rooms2 = {
    master: R4(he, he, XS - tg, YM - tg),
    kids1: R4(XS + tg, he, XD - tg, YM - tg),
    ward: R4(he, YM + tg, XT - tg, YB - hb),
    gallery: PL([
      [XT + tg, YM + tg],
      [XD + tg, YM + tg],
      [XD + tg, he],
      [XC, he],
      [XC, SY],
      [XST, SY],
      [XST, YB - hb],
      [XT + tg, YB - hb]
    ]),
    hall: R4(XT + tg, YM + tg, XC, YB - hb),
    lib: R4(XD + tg, he, XC, YM + tg),
    mbath: R4(he, YB + hb, XT - tp, Y - he),
    kwc: R4(XT + tp, YB + hb, XS - tp, Y - he),
    laundry: R4(XS + tp, YB + hb, XL - tp, Y - he),
    kids2: R4(XL + tp, YB + hb, XC - he, Y - he),
    voidL: R4(XC, he, X - he, YB - hb)
  };
  FZ(rooms2.master, 'eng', {
    name: 'Мастер-спальня',
    ppl: 2,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#a98560', trans: {} }
  });
  FZ(rooms2.kids1, 'eng', {
    name: 'Детская 1',
    ppl: 1,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#c2a37c', trans: {} }
  });
  FZ(rooms2.ward, 'vinyl', {
    name: 'Гардеробная',
    cover: { mat: 'vinyl', pat: 'deck', size: '180x1220', col: '#b39e82', trans: {} }
  });
  FZ(rooms2.gallery, 'eng', { name: 'Холл-галерея' });
  FZ(rooms2.mbath, 'wet', {
    name: 'Ванная',
    layers: ['ufh', 'screed', 'hydro', 'glue', 'tile'],
    cover: { mat: 'stone', pat: 'half', size: '600x1200', col: '#d6d2ca', trans: {} }
  });
  FZ(rooms2.kwc, 'wet', {
    name: 'Санузел детский',
    layers: ['ufh', 'screed', 'hydro', 'glue', 'tile'],
    cover: { mat: 'stone', pat: 'hex', size: '200x200', col: '#e7e4dd', trans: {} }
  });
  FZ(rooms2.laundry, 'wet', { name: 'Постирочная' });
  FZ(rooms2.kids2, 'eng', {
    name: 'Детская 2',
    ppl: 1,
    cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#c2a37c', trans: {} }
  });
  CL(rooms2.master, 2700);
  CL(rooms2.kids1, 2700);
  CL(rooms2.ward, 2450, { kind: 'gkl' });
  CL(rooms2.hall, 2500);
  CL(rooms2.lib, 2700);
  CL(rooms2.mbath, 2500);
  CL(rooms2.kwc, 2500);
  CL(rooms2.laundry, 2500, { kind: 'gkl', sheet: 'ГКЛВ' });
  CL(rooms2.kids2, 2700);
  CL(rooms2.voidL, 2850, { fin: 'sat', prof: 'float' }); // over the second light
  documentState.docVer++;

  /* ---------- master bathroom: bath, WC, sink, water towel warmer, water underfloor heating; the risers ---------- */
  risers();
  step('manifold 2', () => mk('manifold', 1150, Y - he, { ...mfDefault('water', 'plumber'), cab: 'cab', dy: 57 }));
  const bath = FX('bath', he, 9650, { type: 'built', inst: 'podium', w: 1700, d: 750, mixer: 'wall', toe: true });
  FX('wcinst', XT - tp, 9850, { mount: 'wall' });
  FX('sink', XT - tp, 9080, { w: 600 });
  FX('towel', XBX - tp, 7800, { kind: 'water', shape: 'm', w: 500, h: 800, z: 900, con: 'side', col: 'chrome' });
  mirror(uBW, XT, 9080, P(1500, 9080));
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'water',
    lay: 'snake',
    step: 150,
    edge: 80,
    pts: R4(1050, YB + hb + 80, XBX - tp - 80, Y - he - 80)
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

  /* ---------- kids bathroom: shower behind glass, WC, sink with a mirror; laundry ---------- */
  FX('shower', 4250, Y - he, { w: 900, d: 900, base: 'tray', glass: 'none' });
  step('shower glass', () =>
    E('Стекло', {
      type: 'glass',
      pts: [P(3780, Y - he), P(3780, Y - he - 950), P(XS - tp, Y - he - 950)],
      cfg: { use: 'shower', fixB: 'u', fixT: 'u', thr: 'alu' },
      doors: {}
    })
  );
  FX('wcinst', XT + tp, 8900, { mount: 'wall' });
  FX('sink', XS - tp, 8300, { w: 600 });
  FX('towel', XS - tp, 9150, { kind: 'el', shape: 'ladder', w: 500, h: 800, z: 800, pw: 250 });
  mirror(uKL, XS, 8300, P(3900, 8300));
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'water',
    lay: 'snake',
    step: 150,
    edge: 80,
    pts: R4(XT + tp + 80, YB + hb + 80, XS - tp - 80, 9600)
  });
  FX('washer', XS + tp, 8600, { type: 'column', w: 600, d: 650, h: 1750 });
  FX('sink', XS + tp, 7750, { w: 500 });
  FX('towel', 5900, Y - he, { kind: 'el', shape: 'shelf', w: 600, h: 1000, z: 500, pw: 400, col: 'white' });
  step('manifolds 2', () => {
    mk('manifold', XL - tp, 8300, mfDefault('heat', 'plumber'));
    mk('manifold', XL - tp, 9300, mfDefault('ufh', 'plumber'));
  });

  /* ---------- bedrooms, wardrobe, gallery ---------- */
  I('bed', XS - tg - 1100, 2800, Math.PI / 2);
  closet([{ a: P(he, YM - tg - 100), b: P(he, 3700), n: P(1, 0) }], 'wardrobe');
  I('armchair', 900, 900, Math.PI / 4);
  curtain(2400, he + 100, 'stretch', { ext: 300, open: 0.4, col: '#6f7f86', ceil: 2700 });
  closet(
    [
      { a: P(he, YM + tg), b: P(he, YB - hb), n: P(1, 0) },
      { a: P(XT - tg, YM + tg + 900), b: P(XT - tg, YB - hb), n: P(-1, 0) }
    ],
    'walkin'
  );
  I('bed', XD - tg - 1100, 2300, Math.PI / 2);
  I('desk', 5400, he + 450, 0);
  I('cf_chair_soft', 5400, 1300, Math.PI);
  closet([{ a: P(XS + tg, YM - tg - 100), b: P(XS + tg, 3500), n: P(1, 0) }], 'wardrobe');
  curtain(6600, he + 100, 'wall_rod', { ext: 250, open: 0.5, col: '#c9b38a' });
  I('bed', XC - he - 1100, 9500, Math.PI / 2);
  I('desk', 7600, Y - he - 450, Math.PI);
  I('cf_chair_soft', 7600, 9700, 0);
  closet([{ a: P(XL + tp, YB + hb + 1000), b: P(XL + tp, 9600), n: P(1, 0) }], 'wardrobe');
  curtain(8400, Y - he - 100, 'wall_rod', { ext: 250, open: 0.5, col: '#a59b8c' });
  I('sideboard', XD + tg + 250, 2500, Math.PI / 2);
  I('armchair', 9500, 1400, Math.PI / 5);
  I('floorlamp', 9900, 700, 0);
  I('plant', XD + 400, 5200);

  /* ---------- heating of level 2 ---------- */
  RAD('conv', 2400, he, { L: 2400, w: 280, d: 110 });
  RAD('panel', he, 2800, { type: '22', h: 500 });
  RAD('panel', 6600, he, { type: '22', h: 500 });
  RAD('panel', 9300, he, { type: '22', h: 400 });
  RAD('panel', 8400, Y - he, { type: '22', h: 500 });
  RAD('panel', XC - he, 9000, { type: '22', h: 500 });
  documentState.docVer++;
  for (const r of query('rad')) step('rad fit 2', () => radFit(r));
  documentState.docVer++;

  /* ---------- electrics of level 2: its own panel in the hall ---------- */
  DV('panel', 5600, YM + tg, { group: null, z: 1700 });
  const SW2 = {
    master: DV('sw2', 4550, YM - tg, { group: 2, z: 900 }),
    kids1: DV('sw1', 7050, YM - tg, { group: 2, z: 900 }),
    ward: DV('sw1', 2000, YM - tg, { group: 2, z: 900 }),
    mbath: DV('sw1', XT - tg, 6500, { group: 2, z: 900 }),
    kwc: DV('sw1', XT + tg, 6800, { group: 2, z: 900 }),
    laundry: DV('sw1', XS + tp, 7500, { group: 2, z: 900 }),
    kids2: DV('sw1', XL + tp, 7700, { group: 2, z: 900 }),
    hall: DV('sw2', 5000, YM + tg, { group: 2, z: 900 })
  };
  const L2 = {};
  const spots2 = (k, list, kind = 'lspot', o = {}) => {
    L2[k] = (L2[k] || []).concat(list.map(([x, y]) => DV(kind, x, y, { group: 2, ...o })));
  };
  spots2('master', [[2400, 2800]], 'lchand', {
    lc: { arms: 6, drop: 450, dia: 650, col: '#c9a640', shade: '#f2efe6' }
  });
  spots2('masterS', [
    [1200, 4700],
    [3600, 4700]
  ]);
  spots2('kids1', [[6600, 2800]], 'lsurf');
  spots2('kids1', [
    [5600, 1300],
    [7600, 1300],
    [5600, 4400],
    [7600, 4400]
  ]);
  spots2('kids2', [[8300, 9000]], 'lsurf');
  spots2('kids2', [
    [7400, 8000],
    [9200, 8000],
    [7400, 10000],
    [9200, 10000]
  ]);
  spots2('ward', [
    [850, 6050],
    [2350, 6050]
  ]);
  spots2('mbath', [
    [800, 8000],
    [1900, 8000],
    [1900, 9300],
    [1900, 10200]
  ]);
  spots2('kwc', [
    [3900, 7900],
    [3900, 9100],
    [4250, 10150]
  ]);
  spots2('laundry', [[5700, 9000]], 'lsurf');
  spots2('hall', [
    [3900, 6400],
    [5500, 6400],
    [7100, 6400],
    [8700, 6400]
  ]);
  spots2('lib', [
    [9300, 1500],
    [9300, 3300],
    [9300, 5000]
  ]);
  // the chandelier of the second light hangs from the ceiling over the living room
  spots2('voidL', [[12900, 3300]], 'lchand', {
    lc: { arms: 8, drop: 2200, dia: 1100, col: '#2b2f35', shade: '#f2efe6' }
  });
  // sconces by the bed on their own switches
  DV('lwall', XS - tg, 1850, { z: 1300, group: 2, lc: { sw: 'own', shape: 'cone' } });
  DV('lwall', XS - tg, 3750, { z: 1300, group: 2, lc: { sw: 'own', shape: 'cone' } });
  for (const [x, y, k, z, g] of [
    [XS - tg, 1700, 'sockUSB', 600, 3],
    [XS - tg, 3900, 'sockUSB', 600, 3],
    [he, 1500, 'sock2', 300, 3],
    [5200, he, 'sock2', 300, 3],
    [XD - tg, 1200, 'sockUSB', 600, 3],
    [XD - tg, 3400, 'sock2', 300, 3],
    [7700, he, 'rj45', 300, 7],
    [XD + tg, 4200, 'sock2', 300, 3],
    [he, 6100, 'sock1', 300, 3],
    [XT - tp, 9450, 'sockIP', 1050, 5], // between the sink and the WC, clear of the box of the risers
    [5350, Y - he, 'sockIP', 1000, 5],
    [XS - tp, 7800, 'sockIP', 1050, 5],
    [XL - tp, 8800, 'sockIP', 1000, 5],
    [XL - tp, 9900, 'sockIP', 1000, 5],
    [9600, Y - he, 'sock2', 300, 3],
    [7000, Y - he, 'sock2', 600, 3],
    [7200, Y - he, 'rj45', 600, 7],
    [XC - he, 8100, 'sockUSB', 600, 3],
    [XC - he, 10100, 'sock2', 600, 3]
  ])
    DV(k, x, y, { z, group: g });
  documentState.docVer++;
  blocks();
  key(L2.master, SW2.master, 0);
  key(L2.masterS, SW2.master, 1);
  key(L2.kids1, SW2.kids1, 0);
  key(L2.kids2, SW2.kids2, 0);
  key(L2.ward, SW2.ward, 0);
  key(L2.mbath, SW2.mbath, 0);
  key(L2.kwc, SW2.kwc, 0);
  key(L2.laundry, SW2.laundry, 0);
  key(L2.hall, SW2.hall, 0);
  key(L2.lib.concat(L2.voidL), SW2.hall, 1);
  step('wiring 2', () => optimizeWiring());
  documentState.docVer++;
  step('water 2', () => waterGenerate({}));
  step('sewer 2', () => sewerGenerate({}));
  documentState.docVer++;

  /* ---------- ventilation of level 2: from the risers, supply to the rooms, extract from the wet rooms ---------- */
  step('ventilation 2', () => {
    const ZS = H2L - 120,
      ZE = 2640;
    const mS = duct('П1', 200, [], ZS, 270);
    mS.pts = [at(XR, YRS + 1, 60), at(XR, YRS, ZS), at(6300, YRS, ZS), at(6300, 6400, ZS)];
    mS.flow = 300;
    const rE = duct('В1', 250, [], ZE, 310);
    rE.pts = [at(XR, YRE + 1, 60), at(XR, YRE, ZE), at(XR, EYV, ZE)];
    const mE = duct(
      'В1',
      250,
      [
        [450, EYV],
        [6000, EYV]
      ],
      ZE,
      310
    );
    documentState.docVer++;
    step('silencers 2', () => {
      insertSilencer(mS, 2, P(4000, YRS), { L: 600 });
      insertSilencer(mE, 1, P(4800, EYV), { L: 600 });
    });
    documentState.docVer++;
    // along the hall to the bedrooms and the gallery
    duct(
      'П1',
      160,
      [
        [3500, 5000],
        [3500, 6400],
        [9300, 6400],
        [9300, 5300]
      ],
      ZS,
      300
    );
    duct(
      'П1',
      125,
      [
        [7000, 6400],
        [7000, 5200]
      ],
      ZS,
      60
    );
    duct(
      'П1',
      125,
      [
        [8900, 6400],
        [8900, 8500]
      ],
      ZS,
      60
    );
    for (const [x, y, d, f] of [
      [1500, 9000, 160, 100],
      [3900, 9300, 160, 100],
      [5700, 9300, 160, 100],
      [600, 6900, 100, 10] // the wardrobe
    ]) {
      duct(
        'В1',
        d,
        [
          [x, y],
          [x, EYV]
        ],
        ZE,
        f
      );
      DV('vdiff', x, y, { sys: 'В1', flow: f, size: String(d), layer: VL });
    }
    const pls = [
      plen(2800, 5000, { sys: 'П1', L: 1000, d: 160, slots: 3, flow: 120, rot: -Math.PI / 2 }),
      plen(7000, 4700, { sys: 'П1', L: 1000, flow: 60 }),
      plen(8900, 9000, { sys: 'П1', L: 1000, flow: 60, rot: Math.PI }),
      plen(9300, 4800, { sys: 'П1', L: 1000, flow: 60 })
    ];
    documentState.docVer++;
    for (const q of pls) step('flex 2', () => flexConnect(q));
  });

  /* ---------- air conditioning: a ducted unit over the wardrobe for the master bedroom ---------- */
  step('ducted ac', () => {
    const ac = E('Кондиционирование', {
      type: 'ac',
      kind: 'duct',
      model: 'midea-mtiu12',
      cap: 3.52,
      p: P(1900, 6350),
      rot: 0,
      z: 2730, // hangs over the ceiling: the filter and the pump are within reach of the hatch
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
      out: { p: P(-he - 50, 6350), z: 600, mount: 'basket', rot: Math.PI },
      name: 'К1'
    });
    documentState.docVer++;
    plen(1000, 4300, { sys: 'К1п', L: 1000, d: 250, conn: 'top', slots: 3, flow: 300 });
    plen(2150, 4300, { sys: 'К1п', L: 1000, d: 250, conn: 'top', slots: 3, flow: 300 });
    plen(1300, 6950, { sys: 'К1з', L: 800, d: 250, conn: 'top', slots: 3, flow: 300, z: 2450 });
    plen(2400, 6950, { sys: 'К1з', L: 800, d: 250, conn: 'top', slots: 3, flow: 300, z: 2450 });
    documentState.docVer++;
    step('ac rigid', () => flexConnect(ac, null, { rigid: true }));
    DV('eout', he, 6350, { group: 8, z: 2300 }).feeds = ac.id;
    E('Ревизионные люки', {
      type: 'rhatch',
      plane: 'ceil',
      kind: 'plastic',
      name: 'ЛР-2',
      w: 600,
      h: 600,
      z: 2450,
      p: P(1900, 6350),
      rot: 0,
      open: 'push',
      hinge: 'left',
      tileTh: 12
    });
  });
  step('calc 2', () => {
    E('Светорасчёт', { type: 'lcalc', pts: rooms2.kids1.map(q => P(q.x, q.y)), ...lcalcDefaults() });
    E('Аэрорасчёт', { type: 'acalc', pts: rooms2.master.map(q => P(q.x, q.y)), ...acalcDefaults(), show: false });
  });
  dims(-1000);
  T_(X / 2 - 3600, -2400, 'Этаж 2 — спальни, ванные, постирочная, холл-галерея над гостиной', 180);
  blocks();

  /* ---------- back to level 1 ---------- */
  LVs.ents[lv2.id] = S.ents;
  entsSet(LVs.ents[lv1.id]);
  delete LVs.ents[lv1.id];
  LVs.cur = lv1.id;
  SU = SU1;
  blocks();
  levelsState.LVGEN++;
  documentState.docVer++;
  // the risers of the ventilation are linked through the slab; the calculations stay in their layers, switched off
  step('vent links', () => ventLinkAuto());
  for (const n of ['Светорасчёт', 'Аэрорасчёт']) {
    const l = S.layers.find(x => x.name === n);
    if (l) l.on = false;
  }
  documentState.docVer++;
  step('sheets', () => {
    const sh0 = addSheet('Общие данные. Схема щита');
    addStarterSet();
    addImg(sh0, { k: 'scheme' });
    // the plans of level 2, the section through the second light and the stair, the specification
    for (const [n, preset] of [
      ['Этаж 2. План расстановки мебели', 'furn'],
      ['Этаж 2. План отделки и полов', 'fin'],
      ['Этаж 2. План электрики', 'el'],
      ['Этаж 2. План сантехники', 'water'],
      ['Этаж 2. План отопления и тёплого пола', 'heat']
    ])
      addPlanVp(addSheet(n), { lv: lv2.id, preset, title: n });
    if (sect) {
      const it = addViewVp(addSheet('Разрез 1–1'), sect.id, {
        title: 'Разрез 1–1 (второй свет, лестница)',
        w: 340,
        h: 180
      });
      if (it) it.src.allLv = true; // «все этажи»: the section goes through both levels
    }
    addSpec(addSheet('Спецификация'), {});
    ventAlbum();
    proj().cur = proj().sheets[1].id;
  });
  void [wLin, wG2, wK2, wE2, uG, wB2, GRAPH, uMK, uKG, uWH, uLK];
}
