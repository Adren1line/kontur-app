/**
 * samples/studio.js
 *
 * Demo project (samples/studio.js keeps its file name): a two-level apartment 12 × 7,2 m (≈ 86 м² на этаж).
 *  Этаж 1 — прихожая со шкафом-купе, гостевой санузел с душем, большая кухня-гостиная с алюминиевым витражом
 *           и дверью на террасу, открытая лестница на второй этаж.
 *  Этаж 2 — холл-галерея над лестницей с ограждением, санузел с ванной над гостевым, две спальни: в главной —
 *           гардеробная и балконный блок (дверь в окне), во второй — распашной шкаф; коридор.
 */
import {
  LV,
  applyDoorMode,
  computeType,
  defDoorCfg,
  defWinCfg,
  floorLayer,
  floorLayersOf,
  levelsState,
  lvCur,
  stairDefaults,
  wallInfo,
  winAluCfg,
  winDoorToggle
} from '../blocks/building/index.js';
import { ASSETS } from '../blocks/catalog/index.js';
import { placeOnWall } from '../blocks/commands/index.js';
import {
  DEF_MODS,
  TMK,
  autoKeyWire,
  autoWirePanel,
  ceilAt,
  defBlk,
  spotHits,
  switchKeys
} from '../blocks/electrical/index.js';
import { MRPRE } from '../blocks/finishes/index.js';
import { cbDefaults, cwCreate, kitAutofill, kitDefaults } from '../blocks/furniture/index.js';
import { radDefaults, radFit } from '../blocks/heating/index.js';
import { acPorts } from '../blocks/hvac/index.js';
import { rsDemo } from '../blocks/plumbing/asm-riser.js';
import { FIXK, riserNodeDef } from '../blocks/plumbing/index.js';
import { DEVK, FAMS } from '../blocks/routing/index.js';
import { addImg, addSheet, addStarterSet, proj } from '../blocks/views/index.js';
import { S, documentState, ensureLayer } from '../core/document.js';
import { P, dist, dot, sub } from '../core/geom.js';
import { entsSet } from '../core/model-api.js';
import { XT } from '../core/xt.js';

/* построение одного уровня — стены, проёмы, полы, потолки, приборы — повторяет приёмы прежней студии:
   инструменты и проверки работают на этих данных так же, как на модели пользователя */
export function sampleDuplex(E) {
  for (const n of [
    'Конструкции',
    'Потолки',
    'Переходные элементы',
    'Водоснабжение',
    'Канализация',
    'Усиления',
    'Аннотации',
    'Освещение',
    'Мебель',
    'Кухня',
    'Полы',
    'Отделка',
    'Ревизионные люки',
    'Кондиционирование',
    'Лестницы и ограждения',
    'Отопление',
    'Тёплый пол'
  ])
    ensureLayer(n);
  const X = 12000,
    Y = 7200;
  const th = computeType(S.wtypes.find(x => x.id === 'wt_gb')).total;
  const h = th / 2;
  const tp = computeType(S.wtypes.find(x => x.id === 'wt_c112w')).total / 2;
  const tg = computeType(S.wtypes.find(x => x.id === 'wt_gb100')).total / 2;
  const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' },
    TILE = { k: 'tile', ral: '', col: '#d9dcd8' };
  const Wt = (ax, ay, bx, by, wt, fa, fb) => {
    const t = S.wtypes.find(x => x.id === wt);
    return E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: computeType(t).total,
      h: 2700,
      z: 0,
      wt,
      fa: fa || WHITE,
      fb: fb || { k: 'none', ral: '', col: '#d3d0c9' }
    });
  };
  const outer = () => ({
    wB: Wt(-h, -h, X + h, -h, 'wt_gb'),
    wR: Wt(X + h, -h, X + h, Y + h, 'wt_gb'),
    wT: Wt(X + h, Y + h, -h, Y + h, 'wt_gb', { k: 'paint', ral: 'RAL 7044', col: '#cac4b0' }),
    wL: Wt(-h, Y + h, -h, -h, 'wt_gb')
  });
  // bathroom block in the north-west corner (same place on both levels: risers go straight through)
  const BX = 2000,
    BY = 4800;
  const bathWalls = () => ({
    b2: Wt(0, BY - tp, BX + tp, BY - tp, 'wt_c112w', WHITE, TILE),
    b1: Wt(BX + tp, BY - tp, BX + tp, Y, 'wt_c112w', TILE, WHITE)
  });
  const tB = x => x + h,
    tT = x => X + h - x,
    tR = y => y + h;
  const slab = () =>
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
      ffl: o.ffl || 0,
      wet: pre === 'wet',
      layers: o.layers ? o.layers.map(floorLayer) : floorLayersOf(pre),
      slope: { mode: pre === 'wet' ? 'auto' : 'none', i: 1.5 },
      ...(o.cover ? { cover: o.cover } : {})
    });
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
  const fitRads = () => {
    documentState.docVer++;
    for (const r of S.ents.filter(e => e.type === 'rad')) radFit(r);
    documentState.docVer++;
  };
  const FX = (kind, x, y, rot, host, cfg) =>
    E('Сантехника', {
      type: 'fix',
      kind,
      p: P(x, y),
      rot,
      host: host ? host.id : null,
      z: 0,
      cfg: Object.assign(FIXK[kind].cfg(), cfg || {})
    });
  const DV = (kind, x, y, o = {}) => {
    const d = DEVK[kind];
    let p = P(x, y),
      rot = o.rot || 0,
      host = null,
      z = d.mount === 'ceil' ? (o.z ?? ceilAt(P(x, y))) : (o.z ?? d.z);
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
      z,
      group: d.f === 'vterm' ? null : (o.group ?? 2),
      sys: null,
      pw: o.pw ?? d.pw ?? 0,
      flow: 0,
      size: '',
      ...(o.lc ? { lc: o.lc } : {}),
      ...(o.fo ? { fo: o.fo } : {})
    });
  };
  const I = (asset, x, y, rot = 0, layer) => {
    const a = ASSETS.get('b_' + asset);
    return a ? E(layer || a.cat || 'Мебель', { type: 'inst', asset: 'b_' + asset, p: P(x, y), rot, z: 0 }) : null;
  };
  const ceilZ = (pts, z, o = {}) =>
    E('Потолки', {
      type: 'ceil',
      kind: o.kind || 'stretch',
      pts,
      z,
      gap: o.gap ?? 50,
      sys: 'П112',
      layers: 1,
      sheet: o.sheet || 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      str: { mat: 'pvc', fin: o.fin || 'mat', prof: o.prof || 'shadow', col: '#f4f4f2' },
      fin: { col: '#f1f0ea' }
    });
  const T_ = (x, y, s, hh = 200) => E('Текст', { type: 'text', p: P(x, y), h: hh, s, rot: 0 });
  const m2 = v => v.toFixed(1).replace('.', ',') + ' м²';
  const riserBox = () => {
    const gb = E('Конструкции', {
      type: 'gbody',
      name: 'Короб стояков',
      pts: [P(BX - 450, BY), P(BX, BY), P(BX, BY + 450), P(BX - 450, BY + 450)],
      z0: 0,
      z1: 2500,
      mount: 'floor',
      ly: 2,
      sheet: 'ГКЛВ',
      step: 400,
      top: false,
      bot: false,
      ops: [],
      against: [0, 1]
    });
    // the sewer riser: the riser assembly of POLO-KAL NG (plumbing/asm-riser.js) in the box, one number on both levels
    rsDemo(E, { p: P(BX, BY + 230), rot: -Math.PI / 2, y: 220, num: 1 });
    const rw = FX('riserW', BX - 220, BY + 390, 0, null, { y: 0, gap: 90 });
    rw.cfg.nodes = [
      { ...riserNodeDef('hvs', -45), dir: 'left', z: 700 },
      { ...riserNodeDef('gvs', 45), dir: 'left', z: 850 }
    ];
    // the sewer riser makes the hole in the slab itself (XT.asm.slabHole): the sleeves of the water risers only
    for (const [x, y, d] of [
      [BX - 265, BY + 390, 50],
      [BX - 175, BY + 390, 50]
    ])
      E('Отверстия и проходки', { type: 'shole', shape: 'round', d, p: P(x, y), sleeve: true, fire: d > 100, rot: 0 });
    return gb;
  };

  /* ================= Этаж 1 ================= */
  const L1 = outer();
  const B1 = bathWalls();
  // entry, guest bathroom door
  const dE = E('Двери', {
    type: 'door',
    host: L1.wB.id,
    t: tB(1000),
    w: 960,
    h: 2050,
    sill: 0,
    flip: false,
    hand: false,
    cfg: defDoorCfg()
  });
  dE.cfg.mode = 'entry';
  try {
    applyDoorMode(dE.cfg, 'entry');
  } catch (err) {}
  E('Двери', {
    type: 'door',
    host: B1.b2.id,
    t: 800,
    w: 766,
    h: 2041,
    sill: 0,
    flip: true,
    hand: false,
    cfg: defDoorCfg('hidden')
  });
  // aluminium glazing to the terrace (stick system, door in the middle), a window over the dining table
  const vit = E('Окна', {
    type: 'window',
    host: L1.wB.id,
    t: tB(7000),
    w: 5000,
    h: 2600,
    sill: 0,
    flip: false,
    hand: false,
    cfg: winAluCfg(5000, 2600)
  });
  vit.cfg.alu.cells['2,1'] = { t: 'top', hg: 'L', open: 'out' };
  vit.cfg.alu.cells['1,1'] = { t: 'top', hg: 'L', open: 'out' };
  E('Окна', { type: 'window', host: L1.wT.id, t: tT(5300), w: 1800, h: 1500, sill: 850, cfg: defWinCfg(1800) });
  E('Окна', { type: 'window', host: L1.wR.id, t: tR(900), w: 1000, h: 1500, sill: 850, cfg: defWinCfg(1000) });
  slab();
  // stair: straight, wooden on stringers, starts at the north (living side) and rises to the south
  const st = E('Лестницы и ограждения', {
    type: 'stair',
    kind: 'straight',
    ...stairDefaults(),
    p: P(2600, 6000),
    rot: -Math.PI / 2,
    mat: 'wood',
    fin: 'wood',
    w: 1000,
    rails: {
      outer: { on: true, type: 'glass', mount: 'glass_side', H: 900 },
      inner: { on: true, type: 'glass', mount: 'glass_side', H: 900 }
    }
  });
  // floors
  FZ([P(0, BY), P(BX, BY), P(BX, Y), P(0, Y)], 'wet', {
    name: 'Санузел 1',
    layers: ['hydro', 'screed', 'hydro', 'glue', 'ufhel', 'tile'],
    cover: { mat: 'stone', pat: 'hex', size: '200x200', col: '#e7e4dd', trans: {} }
  });
  FZ([P(0, 0), P(X, 0), P(X, Y), P(BX + 2 * tp, Y), P(BX + 2 * tp, BY - 2 * tp), P(0, BY - 2 * tp)], 'eng', {
    name: 'Кухня-гостиная, прихожая',
    cover: { mat: 'eng', pat: 'herring', size: '120x600', col: '#b48a5e', trans: {} }
  });
  // heating: in-floor convectors along the glazing, radiators under the windows; electric mat in the bathroom
  RAD('conv', 5650, 0, { L: 1800, w: 280, d: 110 });
  RAD('conv', 8350, 0, { L: 1800, w: 280, d: 110 });
  RAD('panel', 5300, Y, { type: '22', h: 500 });
  RAD('panel', X, 900, { type: '22', h: 500, L: 700 });
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'mat',
    P: 150,
    edge: 50,
    pts: [
      P(0, BY),
      P(BX - 450, BY),
      P(BX - 450, BY + 450),
      P(BX, BY + 450),
      P(BX, Y),
      P(900, Y),
      P(900, 6300),
      P(0, 6300)
    ]
  });
  // guest bathroom: shower, WC on the installation, sink with a mirror, riser box with a hatch
  // the tray stands on a podium 120 mm: its outlet (−40 under the tray) falls to the lowest tee of the riser over the slab with the slope 1/D only
  // from +80 (the auto route: 101 mm short at the floor, then 6 mm short beside the line of the floor outlet of the island — rounded up to 10 mm)
  const tray1 = FX('shower', 450, Y, 0, L1.wT, { w: 900, d: 900, base: 'tray', glass: 'corner' });
  tray1.z = 120;
  E('Конструкции', {
    type: 'gbody',
    name: 'Подиум поддона',
    pts: [P(0, Y - 900), P(900, Y - 900), P(900, Y), P(0, Y)],
    z0: 0,
    z1: 120,
    mount: 'floor',
    ly: 1,
    sheet: 'ГКЛВ',
    step: 400,
    top: true,
    bot: false,
    ops: [],
    against: []
  });
  FX('wcinst', 0, 5700, Math.PI / 2, L1.wL, { mount: 'wall' });
  FX('sink', BX, 6650, -Math.PI / 2, B1.b1, { w: 500 });
  FX('towel', BX, 5600, -Math.PI / 2, B1.b1, { kind: 'el', w: 500, h: 1000, z: 600 });
  const gb1 = riserBox();
  E('Ревизионные люки', {
    type: 'rhatch',
    plane: 'box',
    host: gb1.id,
    face: 3,
    p: P(BX - 450, BY + 225),
    kind: 'tile',
    w: 300,
    h: 600,
    z: 300,
    open: 'push',
    hinge: 'left',
    tileTh: 12,
    name: 'ЛР-1'
  });
  {
    const wi = wallInfo(B1.b1);
    const sd = Math.sign(dot(sub(P(1500, 6650), B1.b1.a), wi.n)) || -1;
    E('Отделка', {
      type: 'mirror',
      host: B1.b1.id,
      side: sd,
      p: P(BX + tp, 6650),
      pre: 'bath',
      th: 5,
      cct: 4000,
      ...MRPRE.bath[1]
    });
  }
  ceilZ([P(0, BY), P(BX, BY), P(BX, Y), P(0, Y)], 2450, { kind: 'gkl', gap: 250, sheet: 'ГКЛВ' });
  ceilZ([P(0, 0), P(2050, 0), P(2050, BY - 2 * tp), P(0, BY - 2 * tp)], 2600, { gap: 100 });
  ceilZ([P(3200, 0), P(X, 0), P(X, Y), P(3200, Y)], 2650, { fin: 'sat', prof: 'float' });
  // hall: built-in sliding wardrobe along the west wall, panel, switches
  {
    const cw = cwCreate([{ a: P(0, 4300), b: P(0, 1300), n: P(1, 0) }], 'coupe', o => E('Мебель', o));
    cw.layer = 'Мебель';
  }
  DV('panel', 0, 700, { group: null, z: 1700 });
  const swH = DV('sw1', 1600, 0, { group: 1, z: 900 });
  const swB = DV('sw1', 1400, BY - 2 * tp, { group: 1, z: 900 });
  const swL = DV('sw1', 3400, 0, { group: 1, z: 900 });
  {
    const gk = S.ents.find(c => c.type === 'ceil' && c.kind === 'gkl');
    for (const [x, y] of [
      [600, 5500],
      [1400, 5500],
      [600, 6600],
      [1400, 6600]
    ]) {
      const d = DV('lspot', x, y, { group: 1 });
      for (const [dx, dy] of [
        [0, 0],
        [120, 0],
        [-120, 0],
        [0, 120],
        [0, -120],
        [200, 200],
        [-200, -200]
      ]) {
        d.p = P(x + dx, y + dy);
        documentState.docVer++;
        if (!spotHits(gk, d).length) break;
      }
    }
  }
  DV('sockIP', BX, 6250, { z: 1050, group: 3 });
  for (const y of [1000, 2600, 4000]) DV('lspot', 1100, y, { group: 1 });
  // kitchen (L) in the north-east corner, island-free; dining by the window
  const kit = E('Кухня', {
    type: 'kitchen',
    runs: [
      { a: P(X, 4200), b: P(X, Y), n: P(-1, 0) },
      { a: P(X, Y), b: P(7300, Y), n: P(0, -1) }
    ],
    cfg: kitDefaults(),
    mods: []
  });
  kitAutofill(kit);
  for (const [x, y, k] of [
    [X, 5000, 'sock2'],
    [X, 6300, 'sock2'],
    [10800, Y, 'sock2'],
    [8600, Y, 'sock1']
  ])
    DV(k, x, y, { z: 1100 });
  DV('sock32', X, 5700, { z: 150 });
  DV('lpend', 5300, 5500, { group: 1, lc: { shape: 'dome', n: 3, drop: 900, dia: 260, col: '#2b2f35' } });
  I('dtable', 5300, 5500, 0);
  I('chair', 4800, 5000, 0);
  I('chair', 5800, 5000, 0);
  I('chair', 4800, 6000, Math.PI);
  I('chair', 5800, 6000, Math.PI);
  // living: sofa facing the TV on the east wall, track on the stretch ceiling
  I('rug', 10200, 2300, 0);
  I('sofa', 8600, 2300, Math.PI / 2);
  I('ctable', 9900, 2300, 0);
  I('armchair', 9800, 4000, Math.PI);
  I('floorlamp', 8300, 3500, 0);
  I('plant', 4000, 700);
  I('plant', 11500, 600);
  {
    const pl = placeOnWall(P(X - 100, 2300), 'wall');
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
    const pc = placeOnWall(P(X - 100, 2300), 'wall');
    E('Мебель', { type: 'cab', p: pc.p, rot: pc.rot, host: pc.host, z: 0, cfg: { ...cbDefaults('tvst'), w: 1800 } });
  }
  DV('sock2', X, 1500, { z: 650 });
  DV('tv', X, 3100, { z: 650, group: 4 });
  DV('rj45', X, 3300, { z: 650, group: 4 });
  DV('sock2', 3200, 300, { z: 300 });
  const tr = E('Освещение', {
    type: 'track',
    kind: 'mag48',
    mount: 'surface',
    col: 'black',
    z: '',
    drop: 400,
    stocks: [3000, 2000],
    pts: [P(7800, 900), P(11000, 900), P(11000, 3600)]
  });
  [
    [600, 'spot'],
    [1400, 'lin'],
    [2200, 'spot'],
    [3000, 'spot'],
    [3500, 'grid'],
    [4400, 'spot'],
    [5400, 'pend']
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
  {
    const pl = placeOnWall(P(3700, Y), 'wall');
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
      out: { p: P(3700, Y + th + 50), z: 2000, mount: 'basket', rot: pl.rot + Math.PI },
      name: 'К1'
    });
    // separate lines: freon to the outdoor unit, condensate drain with 2 % slope to a dry trap in the wall
    const Pt = acPorts(ac);
    const fr = [P(Pt.freon.p.x, Pt.freon.p.y)];
    fr[0].z = Pt.freon.z;
    if (Pt.out) {
      const q = P(Pt.out.p.x, Pt.out.p.y);
      q.z = Pt.out.z;
      fr.push(P(Pt.freon.p.x, Pt.out.p.y), q);
    }
    E('Кондиционирование', { type: 'acl', kind: 'freon', ac: ac.id, pts: fr, z: Pt.freon.z, ins: 9, cable: true });
    const dr = [P(Pt.drain.p.x, Pt.drain.p.y), P(Pt.drain.p.x + 900, Pt.drain.p.y)];
    const end = P(Pt.drain.p.x + 900, Pt.drain.p.y);
    end.z = 450;
    dr.push(end);
    E('Кондиционирование', {
      type: 'acl',
      kind: 'drain',
      ac: ac.id,
      pts: dr,
      z: Pt.drain.z,
      slope: 0.02,
      mat: 'pvc16',
      dest: 'trap'
    });
  }
  // kitchen island with a sink and a dishwasher, seats for four; water, drain and power come out of the floor
  E('Кухня', {
    type: 'kisland',
    kind: 'island_seat',
    p: P(9300, 5100),
    rot: 0,
    cfg: { equip: 'sink', L: 2400, ov: 350 },
    mods: null,
    kit: kit.id
  });
  E('Сантехника', {
    type: 'fix',
    kind: 'floorout',
    p: P(9100, 5450),
    rot: 0,
    // in the plinth of the island 270 mm over the floor: the outlet (−60) falls to the lowest tee of the riser over the slab with the slope 1/D
    // (the auto route: 250 mm short at the floor, then 15 mm short beside the line of the tray — rounded up to 10 mm)
    z: 270,
    cfg: { hvs: true, gvs: true, k: true, dw: 16, dk: 50, h: 200, ins: true }
  });
  DV('flcab', 8400, 5450, { z: 0, group: 3, fo: { use: 'island', cable: 'ВВГнг(А)-LS 3×2,5', len: 1000 } });
  E('Размеры', { type: 'dim', a: P(-h, -h), b: P(X + h, -h), loc: P(X / 2, -900) });
  E('Размеры', { type: 'dim', a: P(X + h, -h), b: P(X + h, Y + h), loc: P(X + 900, Y / 2) });
  const A_b1 = (BX * (Y - BY)) / 1e6;
  const A_l1 = (X * Y) / 1e6 - A_b1 - ((BX + 2 * tp) * 2 * tp + 2 * tp * (Y - BY)) / 1e6;
  T_(6000, 4000, 'Кухня-гостиная');
  T_(6000, 3750, m2(A_l1 - (2.1 * BY) / 1000), 150);
  T_(300, 4200, 'Прихожая', 150);
  T_(300, 6000, 'С/у 1', 150);
  T_(X / 2, -650, `Этаж 1 — ${m2((X * Y) / 1e6)} в чистоте стен, лестница на этаж 2`, 150);
  // blocks on sockets/switches, lights on switch keys
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  const as = (l, sw, i) => {
    if (!l || !sw) return;
    const k = switchKeys(sw)[i];
    if (!k) return;
    l.swk = sw.id + '|' + k.id;
    try {
      autoKeyWire(l, true);
    } catch (err) {
      console.error(err);
    }
  };
  for (const l of S.ents.filter(e => e.type === 'dev' && e.kind === 'lspot')) as(l, l.p.y > BY ? swB : swH, 0);
  as(
    S.ents.find(e => e.type === 'dev' && e.kind === 'lpend'),
    swL,
    0
  );
  void st;
  // the lighting group has its switch lines drawn: the feed from the panel to the switches (and the lights without a key) is added too, so that the line reaches the panel (quiet: no changed(), the walls of the demo are joined later, as before)
  autoWirePanel(new Set([1]), true);

  /* ================= Этаж 2 ================= */
  fitRads();
  const LVs = LV();
  const lv1 = lvCur();
  lv1.n = 'Этаж 1';
  // level 2: a thicker floor build-up (water underfloor heating in the bathroom)
  const lv2 = { id: LVs.nid++, n: 'Этаж 2', z: lv1.z + lv1.h, h: lv1.h, top: -140, slab: lv1.slab };
  LVs.list.push(lv2);
  LVs.ents[lv1.id] = S.ents;
  entsSet([]);
  LVs.cur = lv2.id;
  documentState.docVer++;
  const L2 = outer();
  const B2 = bathWalls();
  slab();
  // partitions: corridor along the south wall, master bedroom with a walk-in closet, second bedroom
  const P1 = 3200,
    P2 = 7600,
    YC = 1300,
    YW = 5000;
  const g100 = (ax, ay, bx, by) =>
    Wt(ax, ay, bx, by, 'wt_gb100', WHITE, { k: 'paint', ral: 'RAL 1013', col: '#e9e1cf' });
  const wC = g100(P1, YC, P2, YC);
  const wP1 = g100(P1, YC, P1, YW);
  const wW = g100(BX + 2 * tp, YW, P1 + tg, YW);
  const wP2 = g100(P2, 0, P2, Y);
  E('Двери', {
    type: 'door',
    host: B2.b2.id,
    t: 800,
    w: 766,
    h: 2041,
    sill: 0,
    flip: true,
    hand: false,
    cfg: defDoorCfg('hidden')
  });
  E('Двери', {
    type: 'door',
    host: wC.id,
    t: 700,
    w: 860,
    h: 2100,
    sill: 0,
    flip: true,
    hand: false,
    cfg: defDoorCfg()
  });
  E('Двери', {
    type: 'door',
    host: wP2.id,
    t: 650,
    w: 860,
    h: 2100,
    sill: 0,
    flip: false,
    hand: true,
    cfg: defDoorCfg()
  });
  void wP1;
  void wW;
  // master bedroom: balcony block (door in the window) on the north wall
  {
    const bw = E('Окна', {
      type: 'window',
      host: L2.wT.id,
      t: tT(5400),
      w: 2100,
      h: 1500,
      sill: 850,
      flip: false,
      hand: false,
      cfg: defWinCfg(2100)
    });
    bw.cfg.preset = 'single';
    bw.cfg.cols = [{ r: 1, t: 'tt', hg: 'R', net: true }];
    winDoorToggle(bw, true);
    bw.cfg.door.side = 'L';
    bw.cfg.door.w = 850;
  }
  E('Окна', { type: 'window', host: L2.wB.id, t: tB(5300), w: 1200, h: 1500, sill: 850, cfg: defWinCfg(1200) });
  E('Окна', { type: 'window', host: L2.wR.id, t: tR(3600), w: 1800, h: 1500, sill: 850, cfg: defWinCfg(1800) });
  E('Окна', { type: 'window', host: L2.wB.id, t: tB(9800), w: 1500, h: 1500, sill: 850, cfg: defWinCfg(1500) });
  E('Окна', { type: 'window', host: L2.wT.id, t: tT(1000), w: 600, h: 600, sill: 1500, cfg: defWinCfg(600) });
  // gallery railing along the stair opening
  E('Лестницы и ограждения', { type: 'rail', kind: 'glass', h: 1000, z: 0, pts: [P(2080, 1300), P(2080, 4900)] });
  // floors
  FZ([P(0, BY), P(BX, BY), P(BX, Y), P(0, Y)], 'wet', {
    name: 'Санузел 2',
    layers: ['insul', 'ufh', 'screed', 'hydro', 'glue', 'tile'],
    cover: { mat: 'stone', pat: 'half', size: '600x1200', col: '#d6d2ca', trans: {} }
  });
  FZ(
    [
      P(P1 + tg, YC + tg),
      P(P2 - tg, YC + tg),
      P(P2 - tg, Y),
      P(BX + 2 * tp, Y),
      P(BX + 2 * tp, YW + tg),
      P(P1 + tg, YW + tg)
    ],
    'eng',
    { name: 'Спальня 1', cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#a98560', trans: {} } }
  );
  const zS2 = FZ([P(P2 + tg, 0), P(X, 0), P(X, Y), P(P2 + tg, Y)], 'eng', {
    name: 'Спальня 2',
    layers: ['screed', 'self', 'pglue', 'parquet'],
    cover: { mat: 'parquet', pat: 'herring', size: '70x490', base: 'ply', plyTh: 15, col: '#b88a5a', trans: {} }
  });
  XT.floorz.onSet(zS2, 'cover.base', 'ply');
  // hall and corridor: the stair opening (x 2100…3100) stays out of the floor and the ceiling
  const HALL = [P(0, 0), P(P2 - tg, 0), P(P2 - tg, YC - tg), P(2100, YC - tg), P(2100, BY - 2 * tp), P(0, BY - 2 * tp)];
  FZ(HALL, 'vinyl', {
    name: 'Холл, коридор',
    cover: { mat: 'vinyl', pat: 'french45', size: '150x750', col: '#b39e82', trans: {} }
  });
  // bathroom 2: bath on the north wall, WC, sink, the same riser box
  const bath2 = FX('bath', 850, Y, 0, L2.wT, {
    type: 'built',
    inst: 'podium',
    w: 1700,
    d: 750,
    mixer: 'wall',
    toe: true,
    endL: false,
    endR: true
  });
  FX('wcinst', 0, 5600, Math.PI / 2, L2.wL, { mount: 'wall' });
  FX('sink', BX, 5900, -Math.PI / 2, B2.b1, { w: 600 });
  const gb2 = riserBox();
  E('Тёплый пол', {
    type: 'ufh',
    kind: 'water',
    lay: 'snake',
    step: 150,
    edge: 80,
    pts: [P(0, BY), P(BX - 450, BY), P(BX - 450, BY + 450), P(BX, BY + 450), P(BX, 6400), P(0, 6400)]
  });
  E('Ревизионные люки', {
    type: 'rhatch',
    plane: 'box',
    host: gb2.id,
    face: 3,
    p: P(BX - 450, BY + 225),
    kind: 'tile',
    w: 300,
    h: 600,
    z: 300,
    open: 'push',
    hinge: 'left',
    tileTh: 12,
    name: 'ЛР-2'
  });
  E('Ревизионные люки', {
    type: 'rhatch',
    plane: 'fix',
    host: bath2.id,
    lx: -1700 / 2 + 260,
    kind: 'tile',
    w: 300,
    h: 300,
    z: 120,
    open: 'push',
    hinge: 'left',
    tileTh: 12,
    name: 'ЛР-3'
  });
  ceilZ(HALL, 2600, { gap: 100 });
  FX('towel', 0, 6500, Math.PI / 2, L2.wL, { kind: 'water', w: 600, h: 1500, z: 300 });
  ceilZ([P(0, BY), P(BX, BY), P(BX, Y), P(0, Y)], 2450, { kind: 'gkl', gap: 250, sheet: 'ГКЛВ' });
  ceilZ(
    [
      P(P1 + tg, YC + tg),
      P(P2 - tg, YC + tg),
      P(P2 - tg, Y),
      P(BX + 2 * tp, Y),
      P(BX + 2 * tp, YW + tg),
      P(P1 + tg, YW + tg)
    ],
    2650,
    { fin: 'sat', prof: 'float' }
  );
  ceilZ([P(P2 + tg, 0), P(X, 0), P(X, Y), P(P2 + tg, Y)], 2650, { fin: 'sat', prof: 'float' });
  // master bedroom: bed against the partition, sconces, walk-in closet (L) beside the bathroom
  I('bed', P2 - tg - 1050, 4100, Math.PI / 2);
  I('sideboard', 4600, YC + tg + 250, 0);
  DV('lwall', P2 - tg, 2950, { z: 1300, group: 1, lc: { sw: 'own', shape: 'cone' } });
  DV('lwall', P2 - tg, 5250, { z: 1300, group: 1, lc: { sw: 'own', shape: 'cone' } });
  DV('sock2', P2 - tg, 2950, { z: 300 });
  DV('sock2', P2 - tg, 5250, { z: 300 });
  DV('sw1', P1 + 700, YC + tg, { group: 1, z: 900 });
  DV('lchand', 5100, 4100, { group: 1, lc: { arms: 6, drop: 450, dia: 650, col: '#c9a640', shade: '#f2efe6' } });
  {
    const ww = cwCreate(
      [
        { a: P(P1 + tg, Y), b: P(BX + 2 * tp, Y), n: P(0, -1) },
        { a: P(BX + 2 * tp, Y), b: P(BX + 2 * tp, YW + tg), n: P(1, 0) }
      ],
      'walkin',
      o => E('Мебель', o)
    );
    ww.layer = 'Мебель';
  }
  // second bedroom: bed on the north wall, hinged wardrobe on the partition
  I('bed', 9800, Y - 1050, Math.PI);
  DV('lwall', 9800 - 1150, Y, { z: 1300, group: 1, lc: { sw: 'own', shape: 'cone' } });
  DV('lwall', 9800 + 1150, Y, { z: 1300, group: 1, lc: { sw: 'own', shape: 'cone' } });
  DV('sock2', 9800 - 1150, Y, { z: 300 });
  DV('sock2', 9800 + 1150, Y, { z: 300 });
  DV('sw1', P2 + tg, 1250, { group: 1, z: 900 });
  DV('lchand', 9800, 3600, { group: 1, lc: { arms: 5, drop: 400, dia: 600, col: '#2b2f35', shade: '#f2efe6' } });
  {
    const wd = cwCreate([{ a: P(P2 + tg, 4500), b: P(P2 + tg, 1500), n: P(1, 0) }], 'wardrobe', o => E('Мебель', o));
    wd.layer = 'Мебель';
  }
  // gallery / corridor lighting
  for (const [x, y] of [
    [1000, 600],
    [1000, 2400],
    [1000, 4000],
    [4400, 650],
    [6400, 650]
  ])
    DV('lspot', x, y, { group: 1 });
  DV('sock2', 600, 0, { z: 300 });
  DV('sw1', 0, 1600, { group: 1, z: 900 });
  documentState.docVer++;
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  {
    const sws = S.ents.filter(e => e.type === 'dev' && e.kind === 'sw1');
    const near = l => sws.reduce((b, q) => (!b || dist(q.p, l.p) < dist(b.p, l.p) ? q : b), null);
    for (const l of S.ents.filter(e => e.type === 'dev' && (e.kind === 'lchand' || e.kind === 'lspot')))
      as(l, near(l), 0);
  }
  const A_s1 = ((P2 - P1 - 2 * tg) * (Y - YC - tg)) / 1e6 + ((P1 - BX - 2 * tp) * (Y - YW - tg)) / 1e6;
  const A_s2 = ((X - P2 - tg) * Y) / 1e6;
  T_(4400, 3000, 'Спальня 1');
  T_(4400, 2750, m2(A_s1), 150);
  T_(8200, 3000, 'Спальня 2');
  T_(8200, 2750, m2(A_s2), 150);
  T_(300, 6000, 'С/у 2', 150);
  T_(2300, 5600, 'Гардероб', 130);
  T_(300, 600, 'Холл', 150);
  T_(X / 2, -650, `Этаж 2 — две спальни, санузел, гардеробная; второй свет над лестницей`, 150);
  // radiators under the windows of level 2 (balcony block: under the window part)
  RAD('panel', 5400 + 425, Y, { type: '22', h: 500, L: 900 });
  RAD('panel', X, 3600, { type: '22', h: 500 });
  RAD('panel', 9800, 0, { type: '22', h: 500 });
  RAD('sect', 5300, 0, { mat: 'bimet', axis: 500, sec: 6 });
  RAD('vert', 1360, BY, { type: '11', h: 1800, w: 350 });
  fitRads();
  // back to level 1
  LVs.ents[lv2.id] = S.ents;
  entsSet(LVs.ents[lv1.id]);
  delete LVs.ents[lv1.id];
  LVs.cur = lv1.id;
  levelsState.LVGEN++;
  documentState.docVer++;
  // project sheets: title sheet, plans by discipline, axonometry
  try {
    const sh0 = addSheet('Общие данные. Схема щита');
    addStarterSet();
    addImg(sh0, { k: 'scheme' });
    proj().cur = proj().sheets[1].id;
  } catch (err) {
    console.error('sample sheets', err);
  }
}
