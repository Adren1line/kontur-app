#!/usr/bin/env node
/**
 * tools/fergipps-profiles.js — sections of the profiles Fergipps / Interior Center → src/blocks/finishes/fergipps-db.js.
 *
 * Every section is traced from the drawing of the catalogue page: rectangles (`R`) and polygons in the pixels of the picture and the control
 * points pixel → mm (`X`, `Y`), which are the edges the drawing dimensions, so the written sizes come out exactly and everything between them is
 * scaled. The rectangles are united into closed contours with cavities; a cavity is joined to the outer contour by a cut of zero width, so that a
 * section is one closed contour (what `sweepProfile` takes). The knurling and the screw channels are simplified to straight lines.
 *
 * Usage: node tools/fergipps-profiles.js [--check]   (--check: the db is up to date, nothing is written)
 */
const fs = require('fs'),
  path = require('path');
const OUT = path.join(__dirname, '../src/blocks/finishes/fergipps-db.js');

const r2 = v => Math.round(v * 100) / 100 + 0;
/** Piecewise linear map by control points [[px, mm], …], extended beyond the ends. */
const lin = c => v => {
  if (!c) return v;
  const q = c.slice().sort((a, b) => a[0] - b[0]);
  let i = 0;
  while (i < q.length - 2 && v > q[i + 1][0]) i++;
  const [a, b] = [q[i], q[i + 1]];
  return a[1] + ((v - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
};
/** Union of axis-parallel rectangles [x0, y0, x1, y1] → [{ out: contour, holes: [contour] }] (the biggest first). */
function uniteRects(R) {
  const E = 0.02;
  const ax = k => {
    const v = R.flatMap(r => [r[k], r[k + 2]]).sort((a, b) => a - b);
    return v.filter((x, i) => !i || x - v[i - 1] > E);
  };
  const xs = ax(0),
    ys = ax(1),
    ix = (a, v) => a.findIndex(q => Math.abs(q - v) <= E * 3);
  const nx = xs.length - 1,
    ny = ys.length - 1;
  const g = Array.from({ length: nx }, () => new Array(ny).fill(0));
  for (const r of R)
    for (let i = ix(xs, Math.min(r[0], r[2])); i < ix(xs, Math.max(r[0], r[2])); i++)
      for (let j = ix(ys, Math.min(r[1], r[3])); j < ix(ys, Math.max(r[1], r[3])); j++) g[i][j] = 1;
  const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? g[i][j] : 0);
  // directed edges with the material on the left (CCW outer contours, CW holes)
  const next = new Map(),
    add = (a, b) => (next.has(a + '') ? next.get(a + '').push(b) : next.set(a + '', [b]));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      if (g[i][j]) {
        if (!at(i, j - 1)) add([i, j], [i + 1, j]);
        if (!at(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
        if (!at(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
        if (!at(i - 1, j)) add([i, j + 1], [i, j]);
      }
  const loops = [];
  for (const k of [...next.keys()])
    while (next.get(k).length) {
      const loop = [];
      let p = k.split(',').map(Number);
      for (;;) {
        const o = next.get(p + '');
        if (!o || !o.length) break;
        loop.push(p);
        p = o.shift();
      }
      const n = loop.length;
      loops.push(
        loop
          .filter((q, i) => {
            const a = loop[(i + n - 1) % n],
              b = loop[(i + 1) % n];
            return (q[0] - a[0]) * (b[1] - q[1]) !== (q[1] - a[1]) * (b[0] - q[0]);
          })
          .map(([i, j]) => [xs[i], ys[j]])
      );
    }
  const outs = loops.filter(l => area(l) > 0).map(l => ({ out: l, holes: [] }));
  for (const h of loops.filter(l => area(l) < 0)) outs.find(o => inside(h[0], o.out)).holes.push(h);
  return outs.sort((a, b) => area(b.out) - area(a.out));
}
const area = p => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) / 2;
const inside = ([x, y], p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      c = !c;
  return c;
};
/** One closed contour of an outer contour and its holes: every hole is joined by a horizontal cut to the contour on its left. */
function keyhole({ out, holes }) {
  let c = out.slice();
  for (const h of holes.slice().sort((a, b) => Math.min(...a.map(p => p[0])) - Math.min(...b.map(p => p[0])))) {
    const k = h.reduce((m, p, i) => (p[0] < h[m][0] || (p[0] === h[m][0] && p[1] < h[m][1]) ? i : m), 0),
      [hx, hy] = h[k];
    let best = null;
    for (let i = 0; i < c.length; i++) {
      const a = c[i],
        b = c[(i + 1) % c.length];
      if (Math.min(a[1], b[1]) > hy || Math.max(a[1], b[1]) <= hy || a[1] === b[1]) continue;
      const x = a[0] + ((b[0] - a[0]) * (hy - a[1])) / (b[1] - a[1]);
      if (x < hx && (!best || x > best.x)) best = { x, i };
    }
    const q = [best.x, hy];
    c = [
      ...c.slice(0, best.i + 1),
      q,
      ...h.slice(k),
      ...h.slice(0, k),
      h[k].slice(),
      q.slice(),
      ...c.slice(best.i + 1)
    ];
  }
  return c.filter((p, i) => {
    const o = c[(i + c.length - 1) % c.length];
    return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-6;
  });
}

const BAR_C = '#e9e9e6',
  BLK = '#23262a',
  ALU = '#c3c8ce';
/** Mirrors rectangles / polygons about the axis x = c (in pixels). */
const mr = (c, R) => [...R, ...R.map(([a, b, d, e]) => [2 * c - d, b, 2 * c - a, e])];
const mp = (c, P) => P.map(([x, y]) => [2 * c - x, y]);
const D125 = -12.5; // the underside of the flange lies on the sheet 12.5
/** БП80 (4.3): the body without the flange to the wall is Б01 (11.2, 11.4). */
const BP_X = [
    [624, 0],
    [517.5, 20.49],
    [390.5, 44.63]
  ],
  BP_Y = [
    [336, 1.5 - 68.98],
    [624, D125],
    [697, 1.5]
  ];
const BP_R = fl => [
  [390.5, 336, 397.5, 624],
  [390.5, 617, 517.5, 624],
  [511, 617, 517.5, 697],
  [473, 617, 481, 670],
  [462, 545, 470, 624],
  [462, 545, 517.5, 552.5],
  [509.5, 336, 517.5, 552.5],
  [445, 336, fl ? 624 : 517.5, 343],
  [390.5, 336, 406, 344],
  [390.5, 369, 460, 376],
  [452, 336, 460, 376]
];
const BP_LED = [470, 562, 473, 606],
  BP_DIF = [
    [514.5, 552.5, 517.5, 617],
    [500, 552.5, 517.5, 555],
    [500, 614.5, 517.5, 617]
  ];
const conv = (R, X, Y) => {
  const fx = lin(X),
    fy = lin(Y);
  return R.map(([a, b, c, d]) => [fx(a), fy(b), fx(c), fy(d)]);
};
const shift = (R, dx, dy, flip) =>
  R.map(([a, b, c, d]) => (flip ? [dx - a, b + dy, dx - c, d + dy] : [a + dx, b + dy, c + dx, d + dy]));
const M2_X = [
    [33, -76.4],
    [380, -22.35],
    [667, 22.35],
    [1013.8, 76.4]
  ],
  M2_Y = [
    [477.5, -2.8],
    [496, 0],
    [561, 10.2]
  ];
const M2_R = mr(523.4, [
  [33, 477.5, 164.5, 496],
  [33, 485, 523.4, 496],
  [380, 485, 392, 561],
  [380, 550, 406, 561],
  [465.5, 485, 475.5, 561],
  [449, 550, 523.4, 561]
]);
const B01 = conv(BP_R(false), BP_X, BP_Y).map(([a, b, c, d]) => [a - 20.49, b, c - 20.49, d]), // x = 0 the visible face, 24.14 the back
  B01L = conv([BP_LED], BP_X, BP_Y).map(([a, b, c, d]) => [a - 20.49, b, c - 20.49, d]),
  B01D = conv(BP_DIF, BP_X, BP_Y).map(([a, b, c, d]) => [a - 20.49, b, c - 20.49, d]);
const M2 = dx => shift(conv(M2_R, M2_X, M2_Y), dx, 1.5 - 68.98);
const M2T = 1.5 - 68.98;
/** Micro-L (16.4): the wall above the shelf is `h` high. */
const microL = h => ({
  X: [
    [148, 0],
    [270, 16.2]
  ],
  Y: [
    [239, h],
    [387, 0],
    [430, -5]
  ],
  R: [
    [148, 239, h > 25 ? 158 : 156, 430],
    [148, 379, 270, 387],
    [163, 387, 170, 393],
    [148, 421, 170, 430],
    [163, 415, 170, 430]
  ]
});
/** REVERSE 1.0 (22.3): the shelf at the height `d` above the lower end. */
const reverse = d => {
  const u = 36 - 1.3 - d,
    y = d;
  return [
    [-17.5, 0],
    [-16, 0],
    [-16, y - 1.2],
    [-14.8, y],
    [0, y],
    [0, y + 1.3],
    [-14.8, y + 1.3],
    [-16, y + 2.5],
    [-16, y + 1.3 + u],
    [-17.5, y + 1.3 + u]
  ];
};
const PP = w => {
  const i = w / 2,
    o = i + 1.2,
    g = i + 2;
  return [
    [-o, -11.2],
    [o, -11.2],
    [o, -2.2],
    [g, -2.2],
    [g, -1],
    [o, -1],
    [o, 0],
    [i, 0],
    [i, -10],
    [-i, -10],
    [-i, 0],
    [-o, 0],
    [-o, -1],
    [-g, -1],
    [-g, -2.2],
    [-o, -2.2]
  ];
};
const HP = h => [
  [-14, 0, -12.5, h + 27],
  [-14, h + 10, 0, h + 11.5],
  [-1.5, h + 7, 0, h + 14]
];
const ARCH = [
  [304, 501.5],
  [309, 486],
  [317, 469],
  [334, 443.6],
  [349, 429],
  [370, 414.5],
  [399, 403.5],
  [450, 390.5],
  [501.6, 382.7]
];
const ARCHI = [
  [313.4, 497],
  [327, 469],
  [344, 446],
  [364.7, 428],
  [399, 412.4],
  [450, 398],
  [501.6, 391]
];
const G = {
  sh: 'Fergipps · Теневой потолка',
  pl: 'Fergipps · Плинтусы',
  mc: 'Fergipps · Микроплинтусы',
  sep: 'Fergipps · Разделительные',
  cur: 'Fergipps · Шторы',
  li: 'Fergipps · Свет',
  vt: 'Fergipps · Вентиляция'
};
const BW = [
    ['чёрный', BLK],
    ['белый', '#f4f4f2']
  ],
  PB = [
    ['под покраску', BAR_C],
    ['чёрный', BLK]
  ],
  B1 = [['чёрный', BLK]],
  SB = [
    ['серый', '#8d9298'],
    ['чёрный', BLK]
  ],
  AL = [['алюминий (цвет уточнить)', ALU]];
/**
 * The catalogue. n — number of the goods, src — picture, sz — signed sizes [name, mm], gap — clear gap wall → profile, sheet — thickness of the
 * sheet the flange is made for, bar — bar length, cut — [x0, x1] width of the slot in the ceiling, seat — [x0, x1] of the edge of the sheet
 * (x of the visible fin), dif — diffuser, tbd — what is not from a drawing.
 */
const T = [
  {
    id: 'pp6',
    n: 1,
    name: 'Теневой профиль ПП6, зазор 6 мм',
    g: G.sh,
    kind: 'shadowC',
    src: '1.1',
    bar: 2500,
    cols: PB,
    gap: 6,
    sheet: 12.5,
    seat: 7.2,
    sz: [['зазор', 6]],
    tbd: 'есть только 3D-вид; кроме зазора 6 мм размеры условные (по форме ТП 12)',
    M: [
      [0, -33.5, 1.2, -18.5],
      [0, -19.7, 7.2, -18.5],
      [6, -19.7, 7.2, 1.5],
      [6, -13.7, 27.2, -12.5]
    ]
  },
  {
    id: 'tp20-12',
    n: 2,
    name: 'Теневой профиль под подсветку, зазор 20 мм, под ГКЛ 12,5',
    g: G.sh,
    kind: 'shadowC',
    src: '2.3',
    bar: 2000,
    cols: PB,
    gap: 20,
    sheet: 12.5,
    fin: 21.18,
    rib: [26.88, 28.26, -3.88],
    seat: 28.4,
    X: [
      [565, 47.14],
      [703, 20],
      [804.7, 0]
    ],
    Y: [
      [343.7, 1.5 - 41.17],
      [483, D125],
      [553, 1.5]
    ],
    R: [
      [565, 477, 703, 483],
      [697, 477, 703, 553],
      [661, 477, 668, 526],
      [650, 406, 656, 483],
      [650, 406, 804.7, 412],
      [798.5, 343.7, 804.7, 412]
    ],
    led: [656, 421, 659, 471],
    dif: [
      [698, 412, 701, 477],
      [685, 412, 701, 415],
      [685, 474, 701, 477]
    ],
    sz: [
      ['вынос', 47.14],
      ['высота', 41.17],
      ['зазор', 20]
    ]
  },
  {
    id: 'tp20-95',
    n: 2,
    name: 'Теневой профиль под подсветку, зазор 20 мм, под ГКЛ 9,5',
    g: G.sh,
    kind: 'shadowC',
    src: '2.5',
    bar: 2000,
    cols: PB,
    gap: 20,
    sheet: 9.5,
    seat: 20.9,
    X: [
      [131.5, 0],
      [310, 20],
      [525, 44.2]
    ],
    Y: [
      [281, 2.1 - 38.4],
      [403, 2.1 - 24.8],
      [520, -9.5],
      [624, 2.1]
    ],
    R: [
      [131.5, 281, 141.5, 403],
      [131.5, 392.5, 400, 403],
      [391, 392.5, 400, 520],
      [310, 512, 525, 520],
      [310, 512, 318, 624]
    ],
    led: [386, 420, 391, 500],
    dif: [
      [310, 403, 320, 512],
      [320, 403, 380, 409],
      [320, 506, 380, 512]
    ],
    sz: [
      ['вынос', 44.2],
      ['высота', 38.4],
      ['зазор', 20],
      ['от полки до низа', 24.8]
    ]
  },
  {
    id: 'tp12-12',
    n: 3,
    name: 'Теневой профиль ТП 12, зазор 12 мм, под ГКЛ 12,5',
    g: G.sh,
    kind: 'shadowC',
    src: '3.5',
    bar: 2000,
    barTbd: true,
    cols: BW,
    gap: 12.3,
    sheet: 12.5,
    seat: 13.5,
    X: [
      [388, 33.5],
      [498.5, 12.3],
      [563.1, 0]
    ],
    Y: [
      [432, 1.5 - 35],
      [510.4, 1.5 - 20],
      [542, D125],
      [615, 1.5]
    ],
    R: [
      [388, 535, 498.5, 542],
      [492, 504, 498.5, 615],
      [492, 504, 563.1, 510.4],
      [556.5, 432, 563.1, 510.4],
      [502.5, 498, 508.5, 504],
      [512.5, 498, 518.5, 504],
      [523, 498, 529, 504],
      [533.5, 498, 539.5, 504]
    ],
    led: [509, 510.4, 551, 513.4],
    sz: [
      ['вынос', 33.5],
      ['высота', 35],
      ['от полки до низа', 20],
      ['зазор', 12.3]
    ]
  },
  {
    id: 'tp12-95',
    n: 3,
    name: 'Теневой профиль ТП 12, зазор 12 мм, под ГКЛ 9,5',
    g: G.sh,
    kind: 'shadowC',
    src: '3.6',
    bar: 2000,
    barTbd: true,
    cols: BW,
    gap: 12.3,
    sheet: 9.5,
    seat: 13.4,
    X: [
      [125, 0],
      [217, 12.3],
      [375.5, 33.5]
    ],
    Y: [
      [340.6, 2 - 32.3],
      [452, 2 - 17.4],
      [497, -9.5],
      [583, 2]
    ],
    R: [
      [125, 340.6, 133.5, 452],
      [125, 444, 225, 452],
      [217, 444, 225, 583],
      [217, 489, 375.5, 497]
    ],
    led: [150, 452, 198, 456],
    sz: [
      ['вынос', 33.5],
      ['высота', 32.3],
      ['от полки до низа', 17.4],
      ['зазор', 12.3]
    ]
  },
  {
    id: 'bp80',
    n: 4,
    name: 'Теневой профиль БП80, зазор 20–40 мм',
    g: G.sh,
    kind: 'shadowC',
    src: '4.3',
    bar: 2000,
    barTbd: true,
    cols: AL,
    gap: 20.49,
    gapMax: 40,
    sheet: 12.5,
    fin: 21.73,
    rib: [27.43, 28.95, -3.68],
    seat: 29.1,
    X: BP_X,
    Y: BP_Y,
    R: BP_R(true),
    led: BP_LED,
    dif: BP_DIF,
    acc: ['Уголок крепёжный'],
    sz: [
      ['вынос', 44.63],
      ['высота', 68.98],
      ['корпус', 22.84, 390.5, 511],
      ['полка к стене', 20.49],
      ['ребро', 14]
    ]
  },
  {
    id: 'delta',
    n: 6,
    name: 'Теневой профиль Delta для натяжного потолка',
    g: G.sh,
    kind: 'shadowC',
    src: '6.1',
    bar: 2000,
    cols: B1,
    gap: 15,
    seat: 17.9,
    film: true,
    demper: true,
    tbd: 'на карточке размеров нет; форма по фото, масштаб условный (по толщине стенки 1,3 мм)',
    X: [
      [210, 0],
      [226, 1.3]
    ],
    Y: [
      [770, 0],
      [754, -1.3]
    ],
    P: [
      [210, 175],
      [228, 175],
      [228, 420],
      [272, 480],
      [310, 456],
      [345, 451],
      [390, 464],
      [424, 498],
      [435, 540],
      [430, 575],
      [396, 715],
      [418, 728],
      [430, 746],
      [430, 765],
      [414, 757],
      [396, 752],
      [386, 768],
      [390, 784],
      [410, 792],
      [398, 806],
      [382, 800],
      [363, 868],
      [363, 912],
      [377, 928],
      [366, 945],
      [350, 938],
      [345, 922],
      [345, 865],
      [414, 572],
      [418, 540],
      [410, 508],
      [384, 480],
      [345, 468],
      [316, 473],
      [278, 498],
      [278, 612],
      [292, 622],
      [280, 634],
      [262, 624],
      [262, 492],
      [210, 425]
    ],
    sz: []
  },
  {
    id: 'contour',
    n: 7,
    name: 'Теневой профиль Contour Pro для натяжного потолка',
    g: G.sh,
    kind: 'shadowC',
    src: '7.1',
    bar: 2000,
    cols: BW,
    gap: 24,
    seat: 28,
    film: true,
    demper: true,
    tbd: 'на карточке размеров нет; форма по фото, масштаб условный (по толщине стенки 1,3 мм)',
    X: [
      [1000, 0],
      [983, 1.3]
    ],
    Y: [
      [820, 0],
      [803, -1.3]
    ],
    P: [
      [1000, 117],
      [1000, 340],
      [780, 362],
      [764, 374],
      [764, 548],
      [778, 552],
      [778, 716],
      [760, 710],
      [761, 566],
      [680, 580],
      [650, 596],
      [641, 625],
      [648, 668],
      [698, 892],
      [698, 972],
      [682, 966],
      [682, 896],
      [672, 850],
      [650, 858],
      [634, 846],
      [652, 836],
      [664, 822],
      [656, 806],
      [640, 806],
      [648, 790],
      [660, 790],
      [632, 668],
      [624, 625],
      [636, 584],
      [672, 564],
      [747, 548],
      [747, 366],
      [772, 346],
      [984, 324],
      [984, 117]
    ],
    led: [744, 400, 747, 500],
    sz: []
  },
  {
    id: 'tv50',
    n: 5,
    name: 'Профиль ТВ50 для парящего края / портала с подсветкой',
    g: G.sh,
    kind: 'edge',
    src: '5.8',
    bar: 2000,
    cols: BW,
    sheet: 12.5,
    fin: 1.5,
    rib: [7.17, 8.61, -2.9],
    seat: 8.8,
    slot: true,
    X: [
      [271.5, 72.4],
      [404, 52.4],
      [751, 0]
    ],
    Xr: true,
    Y: [
      [376.4, 1.4 - 53.9],
      [555, 1.4 - 26.9],
      [649, D125],
      [733, 1.4]
    ],
    R: [
      [271.5, 376.4, 414, 386],
      [404, 376.4, 414, 649],
      [404, 642, 751, 649],
      [404, 555, 659, 562],
      [649, 555, 659, 605],
      [649, 595, 751, 605],
      [741, 555, 751, 733],
      [694, 642, 703.5, 707]
    ],
    led: [684, 588, 716, 595],
    dif: [
      [659, 553, 741, 557],
      [659, 553, 663, 578],
      [737, 553, 741, 578]
    ],
    sz: [
      ['вынос', 72.4],
      ['высота', 53.9],
      ['полка', 52.4],
      ['полка крепления', 21.5, 271.5, 414]
    ]
  },
  {
    id: 'ok40',
    n: 8,
    name: 'Скрытый карниз ОК40, щель 6 мм',
    g: G.cur,
    kind: 'curtain',
    src: '8.5',
    bar: 2000,
    cols: BW,
    sheet: 12.5,
    mid: true,
    seat: 21.4,
    rows: [0],
    X: [
      [352, -21.3],
      [486, -3],
      [531, 3],
      [664, 21.3]
    ],
    Y: [
      [660, D125],
      [751, 0]
    ],
    P: [
      [352, 660],
      [664, 660],
      [664, 697],
      [654, 697],
      [654, 669.5],
      [595, 669.5],
      [595, 718],
      [565, 751],
      [531, 751],
      [531, 741.5],
      [561, 741.5],
      [585.5, 714],
      [585.5, 669.5],
      [430.5, 669.5],
      [430.5, 714],
      [455, 741.5],
      [486, 741.5],
      [486, 751],
      [451, 751],
      [421, 718],
      [421, 669.5],
      [362, 669.5],
      [362, 697],
      [352, 697]
    ],
    sz: [
      ['ширина', 42.6],
      ['высота', 12.5],
      ['щель', 6],
      ['толщина', 1.3]
    ]
  },
  {
    id: 'sk60',
    n: 9,
    name: 'Скрытый карниз СК60 двухрядный с подсветкой',
    g: G.cur,
    kind: 'curtain',
    src: '9.4',
    bar: 2000,
    barTbd: true,
    cols: AL,
    sheet: 12.5,
    mid: true,
    seat: 41.96,
    rows: [-13, 13],
    X: [
      [197, -59.045],
      [286.5, -41.96],
      [293.3, -40.66],
      [719.7, 40.66],
      [726.5, 41.96],
      [816, 59.045]
    ],
    Y: [
      [339, 1.5 - 68.98],
      [407, 1.5 - 55.98],
      [627, D125],
      [700.5, 1.5]
    ],
    R: [
      ...mr(506.5, [
        [286.5, 339, 293.3, 700.5],
        [286.5, 339, 506.5, 346],
        [286.5, 401, 422, 407],
        [395, 339, 401, 407],
        [474.5, 339, 481, 407],
        [454, 401, 506.5, 407],
        [197, 620.5, 293.3, 627]
      ]),
      [357, 401, 362.5, 438]
    ],
    led: [310, 407, 345, 410],
    dif: [
      [293.3, 434, 357, 437],
      [293.3, 424, 296, 437],
      [354.3, 424, 357, 437]
    ],
    acc: ['Уголок крепёжный'],
    sz: [
      ['ширина корпуса', 83.92, 286.5, 726.5],
      ['высота', 68.98],
      ['ширина по полкам', 118.09],
      ['просвет', 81.32, 293.3, 719.7],
      ['глубина ниши', 55.98],
      ['полка', 17.08, 197, 286.5],
      ['ребро', 14]
    ],
    note: 'на монтажном чертеже 9.5 просвет 81,52 мм, на чертеже сечения 9.4 — 81,32 мм; принято 81,32'
  },
  {
    id: 'm02-wall',
    n: 11,
    name: 'Модульный карниз М02 + Б01, примыкание к стене (уголок 30×30×1,5)',
    g: G.cur,
    kind: 'curtain',
    src: '11.2',
    bar: 2000,
    barTbd: true,
    cols: AL,
    sheet: 12.5,
    fin: 129.9,
    rib: [135.6, 137.12, -3.68],
    seat: 137.3,
    gap: 128.66,
    rows: [61.4, 91.4],
    rowc: 76.4,
    M: [...M2(76.4), ...shift(B01, 128.66, 0), [0, M2T, 30, M2T + 1.5], [0, M2T - 30, 1.5, M2T + 1.5]],
    ledM: shift(B01L, 128.66, 0)[0],
    difM: shift(B01D, 128.66, 0),
    acc: ['Уголок крепёжный'],
    sz: [
      ['ширина М02', 152.8],
      ['высота М02', 13],
      ['корпус рельсов', 44.7],
      ['глубина рельса', 10.2]
    ]
  },
  {
    id: 'm02-mid',
    n: 11,
    name: 'Модульный карниз М02 + 2×Б01, в поле потолка',
    g: G.cur,
    kind: 'curtain',
    src: '11.4',
    bar: 2000,
    barTbd: true,
    cols: AL,
    sheet: 12.5,
    mid: true,
    fin: 53.5,
    rib: [59.2, 60.72, -3.68],
    seat: 60.9,
    rows: [-15, 15],
    M: [...M2(0), ...shift(B01, 52.26, 0), ...shift(B01, -52.26, 0, true)],
    ledM: shift(B01L, 52.26, 0)[0],
    difM: shift(B01D, 52.26, 0),
    led2: true,
    acc: ['Уголок крепёжный'],
    sz: [
      ['ширина М02', 152.8],
      ['высота М02', 13],
      ['корпус рельсов', 44.7],
      ['глубина рельса', 10.2]
    ]
  },
  {
    id: 'vp23',
    n: 10,
    name: 'Линейная вытяжка ВП23, щель 23,7 мм',
    g: G.vt,
    kind: 'vent',
    src: '10.1',
    bar: 2000,
    barTbd: true,
    cols: B1,
    sheet: 12.5,
    mid: true,
    fin: 13.05,
    rib: [19.05, 20.45, -3.92],
    seat: 20.6,
    X: [
      [442, -25.85],
      [482, -11.85],
      [549, 11.85],
      [589, 25.85]
    ],
    Y: [
      [93, 1.5 - 104],
      [347.5, D125],
      [387.8, 1.5]
    ],
    R: mr(515.5, [
      [442, 93, 446.5, 345],
      [442, 93, 515.5, 98],
      [442, 310, 460, 314],
      [456.5, 310, 460, 345],
      [442, 343.5, 482, 347.5],
      [478.6, 197, 482, 387.8],
      [478.6, 197, 491, 200],
      [478.6, 208, 491, 211],
      [457.5, 345, 461.5, 372]
    ]),
    metal: [
      [
        [478.6, 264],
        [478.6, 269],
        [446.5, 310],
        [446.5, 305]
      ]
    ],
    plate: [486, 203, 544.7, 206],
    sz: [
      ['ширина', 51.7],
      ['высота', 104],
      ['щель', 23.7, 482, 549]
    ]
  },
  {
    id: 'st50',
    n: 12,
    name: 'Световой туннель СТ50, проём 48,6 мм',
    g: G.li,
    kind: 'light',
    src: '12.4',
    bar: 2000,
    barTbd: true,
    cols: AL,
    sheet: 12.5,
    mid: true,
    fin: 25.83,
    rib: [31.5, 33.21, -3.8],
    seat: 33.4,
    X: [
      [229, -56.64],
      [270, -48.75],
      [398, -24.3],
      [653, 24.3],
      [781, 48.75],
      [822, 56.64]
    ],
    Y: [
      [362, 1.5 - 47.8],
      [390.2, 1.5 - 42.4],
      [538.5, D125],
      [612.5, 1.5]
    ],
    R: mr(525.5, [
      [270, 362, 277.5, 538.5],
      [270, 362, 286, 370],
      [323, 362, 525.5, 370],
      [330.5, 362, 338.5, 401],
      [270, 393, 338.5, 401],
      [229, 531, 398, 538.5],
      [390, 511, 398, 612.5],
      [351, 531, 360, 584.5],
      [522, 362, 525.5, 382]
    ]),
    metal: [
      [
        [390, 521],
        ...ARCHI,
        [525.5, 390.2],
        ...mp(525.5, ARCHI).reverse(),
        [661, 521],
        [661, 529],
        [688, 520],
        ...mp(525.5, ARCH),
        [525.5, 382],
        ...ARCH.slice().reverse(),
        [363, 520],
        [390, 529]
      ]
    ],
    ledP: [
      [330, 499],
      [375, 513],
      [374, 516],
      [329, 502]
    ],
    acc: ['Уголок крепёжный'],
    note: 'на монтажном чертеже 12.2 ширина по полкам 120 мм, на чертеже сечения 12.4 — 113,28 мм; принято 113,28. Место ленты на чертеже не показано — принято на наклонных полках',
    sz: [
      ['ширина корпуса', 97.5, 270, 781],
      ['высота', 47.8],
      ['проём', 48.6, 398, 653],
      ['ширина по полкам', 113.28],
      ['глубина', 42.4]
    ]
  },
  {
    id: 'sl35',
    n: 13,
    name: 'Световая линия СЛ-ТР 35',
    g: G.li,
    kind: 'light',
    src: '13.3',
    bar: 2000,
    barTbd: true,
    cols: AL,
    sheet: 12.5,
    mid: true,
    seat: 19.5,
    X: [
      [326, -41.555],
      [448.8, -18.255],
      [641.2, 18.255],
      [764, 41.555]
    ],
    Y: [
      [451, 2.36 - 32.29],
      [520.5, 2.36 - 19.06],
      [542.5, D125],
      [620.5, 2.36]
    ],
    R: mr(545, [
      [442.5, 451, 448.8, 620.5],
      [442.5, 451, 545, 457],
      [442.5, 514, 545, 520.5],
      [326, 535.5, 448.8, 542.5],
      [448.8, 608, 454, 620.5]
    ]),
    led: [518, 520.5, 572, 523.5],
    dif: [
      [454, 612, 636, 616.5],
      [454, 602, 458, 616.5],
      [632, 602, 636, 616.5]
    ],
    acc: ['Уголок крепёжный'],
    note: 'на монтажном чертеже 13.4 ширина по полкам 80 мм, на чертеже сечения 13.3 — 83,11 мм; принято 83,11',
    sz: [
      ['ширина по полкам', 83.11],
      ['высота', 32.29],
      ['просвет', 36.51, 448.8, 641.2],
      ['глубина', 19.06],
      ['ребро', 14.86]
    ]
  },
  ...[70, 80].map(h => ({
    id: 'hp' + h,
    n: 14,
    name: `Плинтус скрытого монтажа со вставкой ${h} мм`,
    g: G.pl,
    kind: 'hplinth',
    src: '14.5',
    bar: 2000,
    barTbd: true,
    cols: SB,
    inset: true,
    M: HP(h),
    cutTop: h + 14,
    ins: { n: `Вставка плинтуса ${h} мм, МДФ или дюрополимер`, r: [-11, 0, 0, h] },
    sz: [['вставка', h]],
    tbd: 'размеров профиля на карточке нет; форма по фото, высота по вставке'
  })),
  {
    id: 'micro',
    n: 15,
    name: 'Микроплинтус 16×5 мм',
    g: G.mc,
    kind: 'plinth',
    src: '15.3',
    bar: 2500,
    cols: AL,
    X: [
      [175, 0],
      [574, 16]
    ],
    Y: [
      [385, 0.8],
      [405, 0],
      [526, -5]
    ],
    R: [
      [175, 385, 574, 405],
      [175, 385, 199, 526],
      [217, 385, 240, 427],
      [175, 511, 240, 526],
      [217, 490, 240, 526]
    ],
    clamps: 7,
    joint: 12,
    sz: [
      ['вынос', 16],
      ['под полкой', 5],
      ['шов у стены', 12]
    ]
  },
  {
    id: 'microl',
    n: 16,
    name: 'Микроплинтус Micro-L 16,2×25,8 мм',
    g: G.mc,
    kind: 'plinth',
    src: '16.4',
    bar: 2450,
    cols: BW,
    ...microL(20.8),
    joint: 13,
    sz: [
      ['вынос', 16.2],
      ['высота', 25.8],
      ['над полом', 20.8],
      ['под полкой', 5]
    ]
  },
  {
    id: 'lmax',
    n: 17,
    name: 'Микроплинтус L MAX 16,2×35,6 мм',
    g: G.mc,
    kind: 'plinth',
    src: '17.2',
    bar: 2450,
    cols: BW,
    ...microL(30.6),
    joint: 13,
    sz: [
      ['вынос', 16.2],
      ['над полом', 30.6],
      ['под полкой', 5]
    ]
  },
  {
    id: 'microled',
    n: 18,
    name: 'Микроплинтус с подсветкой',
    g: G.mc,
    kind: 'plinth',
    src: '18.1',
    bar: 2450,
    cols: B1,
    joint: 12,
    tbd: 'на карточке размеров нет; форма по фото, масштаб условный',
    P: [
      [0, -5],
      [4, -5],
      [4, -4],
      [1, -4],
      [1, 0],
      [13, 0],
      [6.2, 34],
      [5, 34],
      [11.6, 1.2],
      [1, 1.2],
      [1, 11],
      [0, 11]
    ],
    ledR: [2, 1.2, 10, 1.9],
    sz: []
  },
  {
    id: 'pp30',
    n: 19,
    name: 'Плинтус теневой ПП30, шов 15 мм',
    g: G.pl,
    kind: 'hplinth',
    src: '19.3',
    bar: 2000,
    cols: AL,
    inset: true,
    X: [
      [545, -12.7],
      [655, 0]
    ],
    Y: [
      [444.6, 20],
      [488, 15],
      [708, -10]
    ],
    R: [
      [545, 444.6, 556.3, 708],
      [545, 477, 655, 488],
      [643.7, 444.6, 655, 488],
      [591, 459, 609, 488]
    ],
    sz: [
      ['глубина', 12.7],
      ['высота', 30],
      ['шов', 15],
      ['толщина', 1.3]
    ]
  },
  {
    id: 'v2',
    n: 20,
    name: 'Плинтус теневой V2',
    g: G.pl,
    kind: 'hplinth',
    src: '20.1',
    bar: 3000,
    cols: B1,
    inset: true,
    cutTop: 41.3,
    tbd: 'на карточке размеров нет; форма по фото, глубина полки принята под ГКЛ 12,5',
    P: [
      [-13.8, 0],
      [-12.5, 0],
      [-12.5, 40],
      [-2.2, 40],
      [-0.9, 34.5],
      [0.8, 34.5],
      [-1, 41.3],
      [-12.5, 41.3],
      [-12.5, 76],
      [-13.8, 76]
    ],
    sz: []
  },
  {
    id: 'pled',
    n: 21,
    name: 'Плинтус теневой под подсветку, шов 20 мм',
    g: G.pl,
    kind: 'hplinth',
    src: '21.4',
    bar: 2500,
    cols: B1,
    inset: true,
    cutTop: 30.6,
    X: [
      [879, -15],
      [1005, 0]
    ],
    Y: [
      [248, 55],
      [471, 28],
      [540, 20],
      [692, 0]
    ],
    R: [
      [879, 248, 890, 692],
      [879, 458, 1005, 471],
      [995, 450, 1005, 540],
      [995, 529, 1017, 540]
    ],
    led: [915, 471, 970, 475],
    dif: [
      [890, 527, 995, 531],
      [890, 510, 894, 531],
      [991, 510, 995, 531]
    ],
    sz: [
      ['высота', 55],
      ['глубина', 15, 879, 1005],
      ['паз ленты', 8],
      ['шов', 20]
    ]
  },
  ...[15, 20].map(d => ({
    id: 'rev' + d,
    n: 22,
    name: `Плинтус теневой REVERSE 1.0, шов ${d} мм`,
    g: G.pl,
    kind: 'hplinth',
    src: d === 15 ? '22.3' : '22.4',
    bar: 2000,
    barTbd: true,
    cols: AL,
    inset: true,
    P: reverse(d),
    cutTop: d + 1.3,
    sz: [
      ['высота', 36],
      ['полка', 16, -16, 0],
      ['шов', d]
    ],
    note: 'сумма размеров чертежа 15 + 20 = 35 мм, общая высота 36 мм; толщина полки принята 1,3 мм (по чертежу), верхнее плечо — остаток'
  })),
  {
    id: 'rp12',
    n: 23,
    name: 'Разделительный профиль РП-12, шов 12,3 мм, с подсветкой',
    g: G.sep,
    kind: 'joint',
    src: '23.6',
    bar: 3000,
    bars: [2000, 3000],
    cols: AL,
    sheet: 12.5,
    mid: true,
    seat: 7.4,
    X: [
      [411.7, -27.35],
      [491.5, -7.35],
      [496, -6.15],
      [545, 6.15],
      [549.5, 7.35],
      [629.3, 27.35]
    ],
    Y: [
      [518, -20.07],
      [547.5, D125],
      [602, 1.5]
    ],
    R: mr(520.5, [
      [491.5, 518, 496, 602],
      [491.5, 518, 520.5, 523],
      [411.7, 542, 496, 547.5],
      [500, 515, 503, 518],
      [508, 515, 511, 518],
      [516, 515, 519, 518]
    ]),
    led: [508, 523, 533, 526],
    dif: [
      [496, 599, 545, 602],
      [496, 592, 499, 602],
      [542, 592, 545, 602]
    ],
    sz: [
      ['ширина по полкам', 54.7],
      ['корпус', 14.7, 491.5, 549.5],
      ['шов', 12.3, 496, 545]
    ]
  },
  ...[11, 8].map(w => ({
    id: 'p' + w,
    n: 24,
    name: `П-профиль ${w} мм`,
    g: G.sep,
    kind: 'joint',
    src: w === 11 ? '24.2' : '',
    bar: 3000,
    cols: B1,
    sheet: 12.5,
    mid: true,
    seat: w / 2 + 2,
    P: PP(w),
    sz: [
      ['ширина', w + 4],
      ['глубина', 11.2],
      ['шов', w, -w / 2, w / 2],
      ['толщина', 1.2]
    ],
    ...(w === 8 ? { tbd: 'чертежа нет: ширина шва 8 мм, остальное как у П-профиля 11 мм' } : {})
  }))
];

const flat = p => p.flatMap(q => q.map(r2));
/** Builds the record of one section. */
function build(t) {
  const fx = lin(t.X),
    fy = lin(t.Y),
    q = p => p.map(([x, y]) => [fx(x), fy(y)]);
  const conv2 = q;
  const cr = r => [fx(r[0]), fy(r[1]), fx(r[2]), fy(r[3])],
    rp = ([a, b, c, d]) => [
      [a, b],
      [c, b],
      [c, d],
      [a, d]
    ];
  let cav = 0,
    pts,
    outer;
  const more = [];
  if (t.P) outer = pts = q(t.P);
  else {
    const U = uniteRects(t.M || t.R.map(cr));
    cav = U.reduce((s, u) => s + u.holes.length, 0);
    pts = keyhole(U[0]);
    outer = U[0].out;
    more.push(...U.slice(1).map(keyhole));
  }
  for (const m of t.metal || []) {
    more.push(q(m));
    if (t.id === 'vp23') more.push(q(mp(515.5, m)));
  }
  const all = [...pts, ...more.flat()];
  const bb = [0, 1].flatMap(k => [Math.min(...all.map(p => p[k])), Math.max(...all.map(p => p[k]))]).map(r2);
  const led = t.led ? cr(t.led) : t.ledM || t.ledR || null,
    leds = led ? [rp(led)] : t.ledP ? [q(t.ledP), q(mp(525.5, t.ledP))] : [];
  if (t.led2) leds.push(rp(led.map((v, i) => (i % 2 ? v : -v))));
  const dif = t.dif ? t.dif.map(cr) : t.difM || [];
  const difs = dif.length ? uniteRects(dif).map(u => u.out) : [];
  if (t.led2) difs.push(...difs.map(p => p.map(([x, y]) => [-x, y])));
  const o = {
    id: t.id,
    n: t.n,
    name: t.name,
    group: t.g,
    use: t.kind,
    src: t.src,
    bar: t.bar,
    cols: t.cols,
    pts: flat(pts),
    bb,
    cav
  };
  if (more.length) o.metal = more.map(flat);
  if (leds.length) o.led = leds.map(flat);
  if (difs.length) o.dif = difs.map(flat);
  // the joint compound («Унифлот» / «Унишов»): between the fin, the rib and the edge of the sheet, down to the end of the fin, feathered under the sheet
  if (t.sheet && t.seat && bb[3] > 0.5) {
    const T_ = -t.sheet,
      f = t.fin || t.seat,
      q = [
        [f, bb[3]],
        [f, t.fin ? T_ : 0]
      ];
    if (t.rib) q.push([t.rib[0], T_], [t.rib[0], t.rib[2]], [t.rib[1], t.rib[2]], [t.rib[1], T_]);
    if (t.fin) q.push([t.seat, T_], [t.seat, 0]);
    q.push([t.seat + 40, 0]);
    o.putty = [flat(q)];
    if (t.mid) o.putty.push(flat(q.map(([x, y]) => [-x, y])));
  }
  if (t.id === 'ok40') {
    const q = [
      [664, 697],
      [664, 751],
      [565, 751],
      [595, 718],
      [595, 669.5],
      [654, 669.5],
      [654, 697]
    ];
    o.putty = [flat(conv2(q)), flat(conv2(mp(508, q)))];
  }
  if (t.plate) o.plate = flat(rp(cr(t.plate)));
  if (t.ins) o.ins = { n: t.ins.n, pts: flat(rp(t.ins.r)) };
  o.sz = t.sz.map(([a, b]) => [a, b]);
  for (const k of [
    'barTbd',
    'bars',
    'gap',
    'gapMax',
    'sheet',
    'seat',
    'mid',
    'film',
    'demper',
    'inset',
    'cutTop',
    'rows',
    'clamps',
    'joint',
    'acc',
    'tbd',
    'note',
    'slot'
  ])
    if (t[k] !== undefined) o[k] = t[k];
  return o;
}
module.exports = { build, T, lin };
if (require.main === module) {
  const rows = T.map(build);
  const txt = `/**
 * blocks/finishes/fergipps-db
 *
 * Сечения профилей Fergipps / Interior Center (${rows.length}): генерируется tools/fergipps-profiles.js по чертежам карточек каталога
 * (https://interior-center.kz/tenevoy_profil, 2026-12-24) — руками не править. Контур pts — плоский список x0, y0, x1, y1…, мм; X — от стены
 * (или от оси профиля в поле потолка), Y — у потолочных от низа листа вниз, у напольных от чистого пола вверх. Поля — в шапке инструмента.
 */
/** @type {Array<object>} */
export const FERGIPPS_ROWS = JSON.parse(
  ${JSON.stringify(JSON.stringify(rows)).replace(/^"|"$/g, "'").replace(/\\"/g, '"')}
);
`;
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== txt) {
      console.error('fergipps-db.js is out of date: node tools/fergipps-profiles.js');
      process.exit(1);
    }
    console.log('fergipps-db.js: ok');
  } else {
    fs.writeFileSync(OUT, txt);
    for (const r of rows)
      console.log(r.id, JSON.stringify(r.bb), 'pts', r.pts.length / 2, 'cav', r.cav, 'metal', (r.metal || []).length);
  }
}
