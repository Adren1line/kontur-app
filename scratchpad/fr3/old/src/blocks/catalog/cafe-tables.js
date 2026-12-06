/**
 * blocks/catalog/cafe-tables
 *
 * Recipes of the café tables (round, square, rectangular, communal), bar and high tables, coffee and side tables and the other
 * café items (bar counter, pastry display, barista station, coat rack, planter, menu board, parasol). The record format is the
 * one of cafe-seating.js: the surface of a table is tagged «Столешница» and ends exactly at the declared height `top`.
 */
import { TAU } from '../../core/env.js';
import { CF, cfDisc, cfFil, cfLathe, cfLeg, cfRing, cfRod, cfSheet, cfSlab, cfTube } from './cafe-parts.js';

/**
 * Round table on one support. o: D — top diameter, H — height, base — 'cross' (cast-iron cross with four arms), 'disc' (round
 * weighted base) or 'trumpet'; top / metal — colours; th — top thickness.
 */
function cfTableRound(mb, o) {
  const { D, H, base, top, metal } = o;
  const th = o.th || 25;
  mb.tag('Столешница');
  cfDisc(mb, 0, 0, H - th, H, D / 2, top, 0, o.edge ?? 4, { k: 14 });
  mb.tag('Опора');
  cfDisc(mb, 0, 0, H - th - 10, H - th, 85, metal, 0, 0);
  const stem = [
    [0, 30],
    [30, 30],
    [26, 90],
    [24, H * 0.3],
    [34, H * 0.34],
    [26, H * 0.38],
    [23, H - th - 40],
    [32, H - th - 24],
    [0, H - th - 24]
  ];
  if (base === 'cross') {
    cfLathe(mb, [[0, 20], [54, 20], [46, 52], [30, 84], ...stem.slice(2)], metal, { seg: 28 });
    const R = D / 2 - 40;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      cfRod(mb, [0, 0, 72], [R * Math.cos(a), R * Math.sin(a), 22], 24, 13, metal, 12);
      cfDisc(mb, R * Math.cos(a), R * Math.sin(a), 0, 14, 22, CF.black, 0, 3, { k: 6 });
    }
  } else if (base === 'trumpet') {
    cfLathe(
      mb,
      [[0, 0], [D * 0.3, 0], [D * 0.3, 8], [D * 0.26, 22], [90, 60], [46, 160], [34, 300], ...stem.slice(5)],
      metal,
      { seg: 40 }
    );
  } else {
    const r = Math.min(D * 0.34, 240);
    cfLathe(mb, [[0, 0], [r, 0], [r, 10], [r - 12, 24], [70, 38], ...stem.slice(1)], metal, { seg: 40 });
  }
}

/** Square table: o.type — 'pedestal' (one column on a square plate), 'cross' (cast-iron cross) or 'legs' (four tapered legs and an apron). */
function cfTableSquare(mb, o) {
  const { S, H, top, metal } = o;
  const th = o.th || 28;
  mb.tag('Столешница');
  cfSlab(mb, -S / 2, -S / 2, S / 2, S / 2, cfFil(H - th, H, 0, 4), top, { cr: o.cr ?? 10 });
  mb.tag('Опора');
  if (o.type === 'legs') {
    const e = S / 2 - 48;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) cfLeg(mb, sx * e, sy * e, 0, H - th, 50, 50, 34, 34, metal, { r: 6 });
    const a = S / 2 - 48;
    mb.rbox(-a, -a - 14, H - th - 70, a, -a + 14, H - th, 3, metal);
    mb.rbox(-a, a - 14, H - th - 70, a, a + 14, H - th, 3, metal);
    mb.rbox(-a - 14, -a, H - th - 70, -a + 14, a, H - th, 3, metal);
    mb.rbox(a - 14, -a, H - th - 70, a + 14, a, H - th, 3, metal);
    return;
  }
  cfDisc(mb, 0, 0, H - th - 10, H - th, 80, metal, 0, 0);
  cfLathe(
    mb,
    [
      [0, 20],
      [34, 20],
      [28, 80],
      [24, H * 0.5],
      [26, H - th - 30],
      [0, H - th - 10]
    ],
    metal,
    { seg: 24 }
  );
  if (o.type === 'cross') {
    const R = S / 2 - 30;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      cfRod(mb, [0, 0, 70], [R * Math.cos(a), R * Math.sin(a), 22], 22, 13, metal, 12);
      cfDisc(mb, R * Math.cos(a), R * Math.sin(a), 0, 14, 20, CF.black, 0, 3, { k: 6 });
    }
  } else {
    const b = Math.min(S * 0.34, 210);
    cfSlab(mb, -b, -b, b, b, cfFil(0, 20, 0, 5), metal, { cr: 14 });
  }
}

/** Rectangular table 1200×700 (top 750) on two T-shaped steel supports. */
function cfTableTwoSupports(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -600, -350, 600, 350, cfFil(722, 750, 0, 5), CF.oak, { cr: 14 });
  mb.tag('Опоры');
  for (const s of [-1, 1]) {
    const x = s * 470;
    mb.rbox(x - 22, -285, 0, x + 22, 285, 40, 8, CF.black);
    mb.rbox(x - 30, -30, 40, x + 30, 30, 700, 6, CF.black);
    mb.rbox(x - 25, -255, 700, x + 25, 255, 722, 4, CF.black);
  }
}

/** Rectangular table 1200×700 (top 750) on four tapered wooden legs with an apron. */
function cfTableFourLegs(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -600, -350, 600, 350, cfFil(722, 750, 0, 5), CF.walnut, { cr: 16 });
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfLeg(mb, sx * 540, sy * 290, 0, 722, 56, 56, 40, 40, CF.oak, { r: 8 });
  mb.tag('Царга');
  mb.rbox(-540, -318, 640, 540, -300, 722, 4, CF.oak);
  mb.rbox(-540, 300, 640, 540, 318, 722, 4, CF.oak);
  mb.rbox(-558, -290, 640, -540, 290, 722, 4, CF.oak);
  mb.rbox(540, -290, 640, 558, 290, 722, 4, CF.oak);
}

/** Long communal table 2400×800 (top 750): a thick plank top on two trestle ends with a long stretcher. */
function cfTableCommunal(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -1200, -400, 1200, 400, cfFil(705, 750, 2, 6), CF.oak, { cr: 12 });
  mb.tag('Опоры');
  for (const s of [-1, 1]) {
    const x = s * 1020;
    for (const y of [-300, 300]) cfLeg(mb, x, y, 0, 705, 90, 80, 80, 74, CF.dark, { r: 8 });
    mb.rbox(x - 40, -380, 640, x + 40, 380, 705, 6, CF.dark);
    mb.rbox(x - 32, -300, 200, x + 32, 300, 262, 6, CF.dark);
  }
  mb.rbox(-1020, -30, 205, 1020, 30, 258, 6, CF.dark);
}

/** Bar table Ø700, top 1100: a steel column on a round base with a footrest ring. */
function cfTableBarRound(mb) {
  mb.tag('Столешница');
  cfDisc(mb, 0, 0, 1068, 1100, 350, CF.black, 0, 4, { k: 14 });
  mb.tag('Опора');
  cfLathe(
    mb,
    [
      [0, 0],
      [230, 0],
      [230, 12],
      [215, 26],
      [70, 40],
      [36, 70],
      [30, 400],
      [36, 1030],
      [90, 1050],
      [90, 1068],
      [0, 1068]
    ],
    CF.graphite,
    { seg: 40 }
  );
  mb.tag('Подножка');
  cfRing(mb, 0, 0, 280, 190, 9, CF.brass, { n: 40 });
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.5;
    cfTube(
      mb,
      [
        [28 * Math.cos(a), 28 * Math.sin(a), 280],
        [190 * Math.cos(a), 190 * Math.sin(a), 280]
      ],
      7,
      CF.brass
    );
  }
}

/** Bar table 1200×600, top 1100: four round steel legs, footrest rails on both long sides. */
function cfTableBarRect(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -600, -300, 600, 300, cfFil(1068, 1100, 0, 5), CF.walnut, { cr: 18 });
  mb.tag('Опора');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 540, sy * 240, 1068], [sx * 548, sy * 248, 0], 24, 22, CF.black, 16);
  mb.tag('Подножка');
  for (const sy of [-1, 1])
    cfTube(
      mb,
      [
        [-544, sy * 244, 260],
        [544, sy * 244, 260]
      ],
      12,
      CF.brass
    );
  for (const sx of [-1, 1])
    cfTube(
      mb,
      [
        [sx * 544, -244, 260],
        [sx * 544, 244, 260]
      ],
      8,
      CF.black
    );
}

/** Window shelf-table 1800×400 (top 1050): a plank on wall brackets with two tubular front legs and a footrest. */
function cfTableWindow(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -900, -200, 900, 200, cfFil(1010, 1050, 0, 4), CF.oak, { cr: 8 });
  mb.tag('Кронштейны');
  for (const x of [-780, 0, 780]) {
    mb.rbox(x - 15, 160, 1000, x + 15, 200, 1010, 2, CF.black);
    mb.rbox(x - 15, 195, 760, x + 15, 205, 1010, 2, CF.black);
    cfTube(
      mb,
      [
        [x, 200, 800],
        [x, -150, 1010]
      ],
      9,
      CF.black,
      { bend: 0 }
    );
  }
  mb.tag('Ножки');
  for (const s of [-1, 1]) cfRod(mb, [s * 850, -160, 1010], [s * 850, -160, 0], 22, 22, CF.black, 16);
  mb.tag('Подножка');
  cfTube(
    mb,
    [
      [-850, -160, 250],
      [850, -160, 250]
    ],
    12,
    CF.brass
  );
}

/** Low round coffee table Ø700 (top 400) on three splayed legs. */
function cfCoffeeRound(mb) {
  mb.tag('Столешница');
  cfDisc(mb, 0, 0, 372, 400, 350, CF.walnut, 0, 5, { k: 14 });
  mb.tag('Ножки');
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.3;
    cfRod(mb, [150 * Math.cos(a), 150 * Math.sin(a), 372], [250 * Math.cos(a), 250 * Math.sin(a), 0], 20, 12, CF.brass);
  }
}

/** Rectangular coffee table 1000×550 (top 400): a wooden top, a lower shelf, a black square-tube frame. */
function cfCoffeeRect(mb) {
  mb.tag('Столешница');
  cfSlab(mb, -500, -275, 500, 275, cfFil(372, 400, 0, 4), CF.oak, { cr: 12 });
  mb.tag('Каркас');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfLeg(mb, sx * 462, sy * 237, 0, 372, 30, 30, 30, 30, CF.black, { r: 3 });
  for (const sy of [-1, 1]) mb.rbox(-462, sy * 237 - 12, 346, 462, sy * 237 + 12, 372, 2, CF.black);
  for (const sx of [-1, 1]) mb.rbox(sx * 462 - 12, -237, 346, sx * 462 + 12, 237, 372, 2, CF.black);
  mb.tag('Нижняя полка');
  cfSlab(mb, -462, -237, 462, 237, cfFil(120, 140, 0, 2), CF.ash, { cr: 8 });
}

/** C-shaped side table (top 600): a bent steel tube slides under a sofa, the round top hangs over it. */
function cfSideC(mb) {
  mb.tag('Каркас');
  cfTube(
    mb,
    [
      [-170, -220, 14],
      [-170, 160, 14],
      [-170, 160, 570]
    ],
    13,
    CF.black,
    { bend: 60 }
  );
  cfTube(
    mb,
    [
      [170, -220, 14],
      [170, 160, 14],
      [170, 160, 570]
    ],
    13,
    CF.black,
    { bend: 60 }
  );
  cfTube(
    mb,
    [
      [-170, -220, 14],
      [170, -220, 14]
    ],
    13,
    CF.black
  );
  cfTube(
    mb,
    [
      [-170, 160, 570],
      [170, 160, 570]
    ],
    10,
    CF.black
  );
  mb.tag('Столешница');
  cfDisc(mb, 0, 0, 572, 600, 215, CF.white, 0, 4, { k: 12 });
}

/** Set of two coffee tables of different heights (400 and 320 tops): a bigger and a smaller round table, partly nested. */
function cfCoffeeNest(mb) {
  mb.tag('Столешница');
  cfDisc(mb, -140, 60, 372, 400, 280, CF.walnut, 0, 4, { k: 12 });
  cfDisc(mb, 230, -90, 292, 320, 200, CF.cream, 0, 4, { k: 12 });
  mb.tag('Ножки');
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 1;
    cfRod(
      mb,
      [-140 + 120 * Math.cos(a), 60 + 120 * Math.sin(a), 372],
      [-140 + 190 * Math.cos(a), 60 + 190 * Math.sin(a), 0],
      14,
      10,
      CF.black
    );
    cfRod(
      mb,
      [230 + 90 * Math.cos(a), -90 + 90 * Math.sin(a), 292],
      [230 + 140 * Math.cos(a), -90 + 140 * Math.sin(a), 0],
      12,
      9,
      CF.black
    );
  }
}

/** Bar counter module 1200×650 (top 1100): fluted front, a deep top with overhang, a brass footrest, shelves on the staff side. */
function cfBarCounter(mb) {
  mb.tag('Основание');
  mb.rbox(-590, -190, 0, 590, 290, 90, 4, CF.black);
  mb.tag('Корпус');
  mb.rbox(-590, -190, 90, 590, 290, 1060, 4, CF.dark);
  mb.tag('Рейки фасада');
  for (let i = 0; i < 28; i++) {
    const x = -580 + i * 41.5;
    mb.box(x, -235, 100, x + 30, -185, 1060, CF.oak);
  }
  mb.tag('Столешница');
  cfSlab(mb, -600, -330, 600, 320, cfFil(1060, 1100, 0, 5), CF.marble, { cr: 14 });
  mb.tag('Подножка');
  cfTube(
    mb,
    [
      [-560, -285, 160],
      [560, -285, 160]
    ],
    21,
    CF.brass
  );
  for (const s of [-1, 1]) mb.rbox(s * 540 - 12, -285, 90, s * 540 + 12, -230, 180, 3, CF.brass);
  mb.tag('Полки');
  for (const z of [420, 760]) mb.rbox(-560, 150, z, 560, 300, z + 20, 3, CF.oak);
}

/** Pastry display 1200×650 (top of the base 900, case up to 1250): a base cabinet, a glass case on a frame with two shelves and pastries. */
function cfPastryDisplay(mb) {
  mb.tag('Основание');
  mb.rbox(-590, -300, 0, 590, 310, 80, 4, CF.black);
  mb.rbox(-590, -300, 80, 590, 310, 880, 4, CF.white);
  for (let i = 0; i < 6; i++) mb.rbox(-560 + i * 190, -306, 120, -400 + i * 190, -296, 840, 2, CF.cream);
  mb.tag('Столешница');
  cfSlab(mb, -600, -310, 600, 320, cfFil(880, 900, 0, 4), CF.oak, { cr: 10 });
  mb.tag('Каркас витрины');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      mb.rbox(sx * 570 - 12, sy * 260 - 12, 900, sx * 570 + 12, sy * 260 + 12, 1230, 3, CF.black);
  mb.rbox(-582, -272, 1226, 582, 272, 1250, 4, CF.black);
  mb.tag('Стекло');
  mb.box(-570, -272, 905, 570, -268, 1226, CF.glass, 0.28);
  mb.box(-570, 268, 905, 570, 272, 1226, CF.glass, 0.28);
  for (const s of [-1, 1]) mb.box(s * 570 - 2, -270, 905, s * 570 + 2, 270, 1226, CF.glass, 0.28);
  mb.tag('Полки витрины');
  mb.box(-566, -266, 1060, 566, 266, 1066, CF.glass, 0.4);
  mb.tag('Выпечка');
  for (let i = 0; i < 7; i++) {
    const x = -480 + i * 160;
    cfLathe(
      mb,
      [
        [0, 902],
        [52, 902],
        [58, 925],
        [50, 950],
        [0, 956]
      ],
      i % 2 ? CF.beech : CF.terra,
      { seg: 16, cx: x, cy: -90 }
    );
    cfLathe(
      mb,
      [
        [0, 1066],
        [44, 1066],
        [48, 1086],
        [40, 1104],
        [0, 1108]
      ],
      i % 2 ? CF.rose : CF.mustard,
      { seg: 16, cx: x, cy: 60 }
    );
    mb.rbox(x - 50, 140, 902, x + 50, 220, 940, 20, CF.beech);
  }
}

/** Barista station 1800×700 (counter 1100): a front panel counter with an espresso machine, a grinder and cups on top. */
function cfBaristaStation(mb) {
  mb.tag('Основание');
  mb.rbox(-890, -290, 0, 890, 320, 80, 4, CF.black);
  mb.tag('Корпус');
  mb.rbox(-890, -290, 80, 890, 320, 1060, 4, CF.graphite);
  for (let i = 0; i < 5; i++) mb.rbox(-860 + i * 345, -300, 140, -540 + i * 345, -286, 1020, 4, CF.teal);
  mb.tag('Столешница');
  cfSlab(mb, -900, -350, 900, 340, cfFil(1060, 1100, 0, 4), CF.stone, { cr: 10 });
  mb.tag('Кофемашина');
  mb.rbox(-560, -230, 1100, 100, 230, 1420, 24, CF.chrome);
  mb.rbox(-540, -250, 1380, 80, 210, 1440, 10, CF.graphite);
  for (const x of [-420, -260, -100]) {
    mb.rbox(x - 38, -280, 1250, x + 38, -230, 1290, 6, CF.black);
    cfLathe(
      mb,
      [
        [0, 1190],
        [18, 1190],
        [18, 1250],
        [0, 1250]
      ],
      CF.black,
      { seg: 10, cx: x, cy: -260 }
    );
  }
  cfTube(
    mb,
    [
      [60, -210, 1330],
      [60, -300, 1330],
      [60, -300, 1230]
    ],
    6,
    CF.chrome,
    { bend: 20 }
  );
  mb.tag('Кофемолка');
  cfLathe(
    mb,
    [
      [0, 1100],
      [110, 1100],
      [110, 1190],
      [70, 1330],
      [0, 1330]
    ],
    CF.black,
    { seg: 24, cx: 360, cy: 0 }
  );
  cfLathe(
    mb,
    [
      [0, 1330],
      [100, 1370],
      [140, 1520],
      [90, 1560],
      [0, 1560]
    ],
    CF.glass,
    { seg: 24, cx: 360, cy: 0 }
  );
  mb.tag('Посуда');
  for (const x of [-680, 560, 700])
    cfLathe(
      mb,
      [
        [0, 1100],
        [34, 1100],
        [48, 1150],
        [0, 1150]
      ],
      CF.white,
      { seg: 16, cx: x, cy: 40 }
    );
}

/** Floor coat rack 1700: a pole on a weighted round base, two tiers of curved hooks. */
function cfCoatRack(mb) {
  mb.tag('Основание');
  cfLathe(
    mb,
    [
      [0, 0],
      [190, 0],
      [190, 14],
      [150, 30],
      [40, 44],
      [0, 44]
    ],
    CF.black,
    { seg: 40 }
  );
  mb.tag('Стойка');
  cfLathe(
    mb,
    [
      [0, 44],
      [16, 44],
      [14, 1650],
      [20, 1660],
      [20, 1700],
      [0, 1700]
    ],
    CF.black,
    { seg: 20 }
  );
  mb.tag('Крючки');
  for (const [z, n, off] of [
    [1560, 4, 0],
    [1450, 4, Math.PI / 4],
    [1340, 4, 0]
  ])
    for (let i = 0; i < n; i++) {
      const a = off + (i * TAU) / n;
      const c = Math.cos(a),
        s = Math.sin(a);
      cfTube(
        mb,
        [
          [c * 10, s * 10, z],
          [c * 130, s * 130, z + 20],
          [c * 170, s * 170, z + 90],
          [c * 168, s * 168, z + 120]
        ],
        7,
        CF.brass,
        { bend: 40 }
      );
    }
}

/** Planter with a plant: a tapered concrete pot and a fiddle-leaf style plant (the leaves are curved sheets on thin stems). */
function cfPlanter(mb) {
  mb.tag('Кашпо');
  cfLathe(
    mb,
    [
      [0, 0],
      [150, 0],
      [190, 10],
      [220, 440],
      [212, 450],
      [190, 450],
      [190, 400],
      [0, 400]
    ],
    CF.stone,
    { seg: 40 }
  );
  mb.tag('Грунт');
  cfDisc(mb, 0, 0, 380, 400, 192, CF.soil, 0, 0, { k: 10 });
  mb.tag('Растение');
  const leaf = (x0, y0, z0, yaw, pitch, len, wid, col) => {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    cfSheet(
      mb,
      (u, v) => {
        const l = v * len,
          wv = (u - 0.5) * wid * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)), 0.7);
        const sag = (0.25 * l * l) / len;
        const lx = l * cp,
          lz = l * sp - sag;
        const lw = wv;
        return [x0 + lx * cy - lw * sy, y0 + lx * sy + lw * cy, z0 + lz + 0.12 * Math.abs(wv) * (1 - v)];
      },
      4,
      8,
      3,
      col,
      { edges: false }
    );
  };
  cfTube(
    mb,
    [
      [0, 0, 400],
      [10, 0, 800],
      [-10, 0, 1150]
    ],
    11,
    CF.walnut
  );
  cfTube(
    mb,
    [
      [0, 0, 410],
      [-90, 40, 650]
    ],
    7,
    CF.walnut
  );
  let k = 0;
  for (const [z, n, len, pitch] of [
    [640, 5, 290, 0.35],
    [840, 6, 300, 0.5],
    [1020, 6, 280, 0.7],
    [1150, 5, 240, 1.0]
  ])
    for (let i = 0; i < n; i++, k++)
      leaf(0, 0, z, (i / n) * TAU + k * 0.7, pitch, len, 170, k % 2 ? CF.plant : CF.plant2);
}

/** Menu board (A-frame «штендер») 600×500×1000: two hinged boards, a chalkboard panel with lines of a menu. */
function cfMenuBoard(mb) {
  mb.tag('Рама');
  mb.obox([0, -230, 0], [0, -22, 1000], 600, 30, CF.oak);
  mb.obox([0, 230, 0], [0, 22, 990], 560, 30, CF.oak);
  mb.rbox(-310, -60, 960, 310, 60, 1000, 8, CF.walnut);
  mb.tag('Доска для мела');
  mb.obox([0, -216, 130], [0, -64, 880], 500, 8, CF.black);
  mb.obox([0, -216, 130], [0, -200, 195], 500, 12, CF.walnut);
  mb.tag('Меню');
  for (let i = 0; i < 7; i++) {
    const z = 800 - i * 90,
      y = -216 + ((z - 130) / 750) * 152 - 6;
    const w = i === 0 ? 330 : 280 - (i % 3) * 40;
    mb.obox([-w / 2, y, z], [w / 2, y, z], 7, 4, CF.chalk);
  }
}

/** Parasol 2000×2000: a weighted square base, a pole and an eight-sector canopy in two colours with ribs and a valance. */
function cfParasol(mb) {
  mb.tag('Основание');
  cfSlab(mb, -300, -300, 300, 300, cfFil(0, 70, 0, 8), CF.stone, { cr: 20 });
  mb.tag('Стойка');
  cfLathe(
    mb,
    [
      [0, 70],
      [34, 70],
      [26, 140],
      [22, 2330],
      [0, 2330]
    ],
    CF.graphite,
    { seg: 20 }
  );
  mb.tag('Купол');
  const top = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    top.push([1000 * t, 2400 - 230 * Math.pow(t, 1.6)]);
  }
  const under = top.map(([r, z]) => [r * 0.985, z - 8]);
  for (let s = 0; s < 8; s++)
    cfLathe(mb, [...under, [985, 2110], [1000, 2110], ...top.slice().reverse()], s % 2 ? CF.cream : CF.terra, {
      seg: 6,
      a0: (s * TAU) / 8,
      a1: ((s + 1) * TAU) / 8
    });
  mb.tag('Спицы');
  for (let s = 0; s < 8; s++) {
    const a = (s * TAU) / 8;
    cfTube(
      mb,
      [
        [0, 0, 2300],
        [Math.cos(a) * 980, Math.sin(a) * 980, 2160]
      ],
      6,
      CF.graphite,
      { bend: 0, seg: 8 }
    );
  }
}

/** Recipes of the café tables and the other items. */
export function cafeTables() {
  const t = (id, name, sub, w, d, h, top, mat, ifc, tags, build) => ({
    id,
    name,
    sub,
    w,
    d,
    h,
    top,
    mat,
    ifc,
    tags,
    build
  });
  return [
    t(
      'table_r600',
      'Стол круглый Ø600 на чугунной крестовине',
      'Столы',
      600,
      600,
      750,
      750,
      'Чугун, массив ореха',
      'TABLE',
      ['стол', 'круглый', '600', 'крестовина', 'бистро'],
      mb => cfTableRound(mb, { D: 600, H: 750, base: 'cross', top: CF.walnut, metal: CF.iron })
    ),
    t(
      'table_r700',
      'Стол круглый Ø700 на круглом основании',
      'Столы',
      700,
      700,
      750,
      750,
      'Сталь, дуб',
      'TABLE',
      ['стол', 'круглый', '700', 'основание'],
      mb => cfTableRound(mb, { D: 700, H: 750, base: 'disc', top: CF.oak, metal: CF.black })
    ),
    t(
      'table_r800',
      'Стол круглый Ø800 на чугунной крестовине, мрамор',
      'Столы',
      800,
      800,
      750,
      750,
      'Чугун, камень',
      'TABLE',
      ['стол', 'круглый', '800', 'мрамор', 'крестовина'],
      mb => cfTableRound(mb, { D: 800, H: 750, base: 'cross', top: CF.marble, metal: CF.iron, th: 28, edge: 6 })
    ),
    t(
      'table_s600',
      'Стол квадратный 600 на одной опоре',
      'Столы',
      600,
      600,
      750,
      750,
      'Сталь, шпон',
      'TABLE',
      ['стол', 'квадратный', '600'],
      mb => cfTableSquare(mb, { S: 600, H: 750, type: 'pedestal', top: CF.ash, metal: CF.black })
    ),
    t(
      'table_s700',
      'Стол квадратный 700 на крестовине',
      'Столы',
      700,
      700,
      750,
      750,
      'Чугун, ламинат',
      'TABLE',
      ['стол', 'квадратный', '700', 'крестовина'],
      mb => cfTableSquare(mb, { S: 700, H: 750, type: 'cross', top: CF.white, metal: CF.iron })
    ),
    t(
      'table_s800',
      'Стол квадратный 800 на четырёх ножках',
      'Столы',
      800,
      800,
      750,
      750,
      'Дуб',
      'TABLE',
      ['стол', 'квадратный', '800', 'ножки'],
      mb => cfTableSquare(mb, { S: 800, H: 750, type: 'legs', top: CF.oak, metal: CF.walnut, th: 30 })
    ),
    t(
      'table_2sup',
      'Стол прямоугольный 1200×700 на двух опорах',
      'Столы',
      1200,
      700,
      750,
      750,
      'Сталь, дуб',
      'TABLE',
      ['стол', 'прямоугольный', '1200', 'две опоры'],
      cfTableTwoSupports
    ),
    t(
      'table_4leg',
      'Стол прямоугольный 1200×700 на четырёх ножках',
      'Столы',
      1200,
      700,
      750,
      750,
      'Дуб, орех',
      'TABLE',
      ['стол', 'прямоугольный', '1200', 'четыре ножки'],
      cfTableFourLegs
    ),
    t(
      'table_comm',
      'Стол общий длинный 2400',
      'Столы',
      2400,
      800,
      750,
      750,
      'Массив дуба',
      'TABLE',
      ['стол', 'общий', 'длинный', '2400'],
      cfTableCommunal
    ),
    t(
      'bar_round',
      'Стол барный высокий круглый Ø700',
      'Барные и высокие столы',
      700,
      700,
      1100,
      1100,
      'Сталь, ламинат',
      'TABLE',
      ['стол', 'барный', 'высокий', 'круглый'],
      cfTableBarRound
    ),
    t(
      'bar_rect',
      'Стол барный высокий прямоугольный 1200×600',
      'Барные и высокие столы',
      1200,
      600,
      1100,
      1100,
      'Сталь, орех',
      'TABLE',
      ['стол', 'барный', 'высокий', 'прямоугольный'],
      cfTableBarRect
    ),
    t(
      'table_window',
      'Стол у окна-полка 1800×400',
      'Барные и высокие столы',
      1800,
      405,
      1050,
      1050,
      'Дуб, сталь',
      'TABLE',
      ['стол', 'у окна', 'полка', 'барная'],
      cfTableWindow
    ),
    t(
      'coffee_round',
      'Столик кофейный низкий круглый Ø700',
      'Кофейные и приставные столики',
      700,
      700,
      400,
      400,
      'Орех, латунь',
      'TABLE',
      ['столик', 'кофейный', 'низкий', 'круглый'],
      cfCoffeeRound
    ),
    t(
      'coffee_rect',
      'Столик кофейный прямоугольный 1000×550',
      'Кофейные и приставные столики',
      1000,
      550,
      400,
      400,
      'Дуб, сталь',
      'TABLE',
      ['столик', 'кофейный', 'прямоугольный'],
      cfCoffeeRect
    ),
    t(
      'side_c',
      'Столик приставной C-образный',
      'Кофейные и приставные столики',
      430,
      448,
      599,
      600,
      'Сталь, ламинат',
      'TABLE',
      ['столик', 'приставной', 'C-образный'],
      cfSideC
    ),
    t(
      'coffee_nest',
      'Набор столиков кофейных из двух, разновысоких',
      'Кофейные и приставные столики',
      850,
      630,
      400,
      400,
      'Орех, сталь',
      'TABLE',
      ['столики', 'набор', 'разновысокие'],
      cfCoffeeNest
    ),
    t(
      'bar_counter',
      'Барная стойка, модуль 1200',
      'Прочее',
      1200,
      650,
      1100,
      1100,
      'Дуб, камень, латунь',
      'USERDEFINED',
      ['барная стойка', 'модуль'],
      cfBarCounter
    ),
    t(
      'pastry',
      'Витрина для выпечки 1200',
      'Прочее',
      1200,
      630,
      1250,
      900,
      'Стекло, МДФ',
      'USERDEFINED',
      ['витрина', 'выпечка', 'кондитерская'],
      cfPastryDisplay
    ),
    t(
      'barista',
      'Стойка бариста с кофемашиной 1800',
      'Прочее',
      1800,
      690,
      1560,
      1100,
      'Камень, МДФ, сталь',
      'USERDEFINED',
      ['стойка', 'бариста', 'кофемашина'],
      cfBaristaStation
    ),
    t(
      'coat_rack',
      'Вешалка напольная',
      'Прочее',
      380,
      380,
      1700,
      0,
      'Сталь, латунь',
      'USERDEFINED',
      ['вешалка', 'напольная'],
      cfCoatRack
    ),
    t(
      'planter',
      'Кашпо с растением',
      'Прочее',
      519,
      503,
      1293,
      0,
      'Бетон, растение',
      'USERDEFINED',
      ['кашпо', 'растение', 'декор'],
      cfPlanter
    ),
    t(
      'menu_board',
      'Меню-штендер',
      'Прочее',
      620,
      489,
      1006,
      0,
      'Дерево, грифель',
      'USERDEFINED',
      ['штендер', 'меню', 'доска'],
      cfMenuBoard
    ),
    t(
      'parasol',
      'Зонт уличный Ø2000',
      'Прочее',
      2000,
      2000,
      2400,
      0,
      'Сталь, ткань, бетон',
      'USERDEFINED',
      ['зонт', 'уличный', 'терраса'],
      cfParasol
    )
  ];
}
