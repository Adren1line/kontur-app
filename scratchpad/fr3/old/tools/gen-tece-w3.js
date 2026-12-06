// Generator of model.json for the TECE pack part 2 (w3): heating collectors 712540…712550 / 340152…340162 / 8730006-7, ball valves 133000xx, the air vent
// 13300051, the shower drains TECEdrainline / TECEdrainprofile / TECEdrainpoint S with their bases, siphons and supports, from the table below and from the
// OBJ of every folder models/src/plumbing/<type>/tece-<article>/. Usage: node tools/gen-tece-w3.js [--pack <dir with the articles>] [--check] [--list].
// --pack copies NAME.txt / model.obj.gz / model.mtl of every article of the table from the pack; without it only model.json is (re)written.
// The numbers (axes of the bars, the ends of the threads, the outlets of the siphons) were measured on the geometry of the files: the units of the pack are
// millimetres (the sizes in the names agree), Z up. Every record keeps the tops of the drain units at z = 0 (origin) and the siphons on z = 0 at the bottom.
'use strict';
const fs = require('fs'),
  path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = path.join(ROOT, 'models', 'src', 'plumbing');
const r2 = x => Math.round(x * 100) / 100;
const word = n => (n === 1 ? 'контур' : n >= 2 && n <= 4 ? 'контура' : 'контуров');

/** Common head of a model.json. */
function head(art, type, series, name, extra) {
  return {
    id: 'tece-' + art,
    section: 'plumbing',
    type,
    brand: 'TECE',
    series,
    art,
    name,
    default: false,
    source: 'official TECE model (SketchUp), mm, Z up (tools/gen-tece-w3.js)',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    ...extra
  };
}
/** The material tags of a model: every material of the mtl gets the name of the article. */
function mats(dir, art, name) {
  const f = path.join(dir, 'model.mtl');
  const out = {};
  if (!fs.existsSync(f)) return out;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/^newmtl\s+(\S+)/gm)) out[m[1]] = { tag: `TECE ${art}: ${name}` };
  return out;
}

const TABLE = [];
/** Adds one article: build(dir) returns the model.json. */
const add = (type, art, build) => TABLE.push({ type, art: String(art), build });

/* ---------- heating collectors (pairs of bars) ---------- */
// 712xxx: the lower bar axis y = 0, z = 35.2; the upper y = 20.4, z = 235.2; the outlets go down at x = 50k, their ends at z = 0 / 200.
// 340xxx: the lower bar y = 0, z = 36.2; the upper y = 28, z = 248.2; the ends of the outlets at z = 0 / 212; the right end cap at 84.4 mm after the last outlet.
const COMB = {
  712: { zL: 35.2, yU: 20.4, zU: 235.2, zOutU: 200, xL: -60, tail: 50.2, name: n => `Коллектор ${n} ${word(n)} 1″×¾″ EK для систем отопления, квадратный` },
  340: {
    zL: 36.2,
    yU: 28,
    zU: 248.2,
    zOutU: 212,
    xL: -48.6,
    tail: 84.4,
    name: n => `Коллектор ${n} ${word(n)} 1″×¾″ для систем отопления с термостатическими клапанами в сборе`
  }
};
for (let n = 2; n <= 12; n++)
  for (const [fam, base] of [
    [712, 712540],
    [340, 340152]
  ]) {
    const art = base + n - 2,
      F = COMB[fam];
    add('mfcomb', art, dir => {
      const ports = [];
      const bar = (pre, sys, y, z, zOut, who) => {
        ports.push({ id: pre + 'S', s: sys, d: 25, p: [F.xL, y, z], dir: [-1, 0, 0], n: `${who}: ввод 1″ (накидная гайка)` });
        ports.push({ id: pre + 'F', s: sys, d: 25, p: [r2(50 * (n - 1) + F.tail), y, z], dir: [1, 0, 0], n: `${who}: торец 1″ (заглушка)` });
        for (let k = 0; k < n; k++)
          ports.push({ id: pre + k, s: sys, d: 20, p: [50 * k, y, zOut], dir: [0, 0, -1], n: `${who}: выход ${k + 1}, ¾″ EK` });
      };
      bar('s', 'ot', F.yU, F.zU, F.zOutU, 'Подача');
      bar('r', 'otr', 0, F.zL, 0, 'Обратка');
      const name = F.name(n);
      return {
        ...head(String(art), 'mfcomb', 'TECE ' + (fam === 712 ? 'коллекторы отопления' : 'коллекторы с клапанами'), name, {
          default: n === 6 && fam === 712,
          axes: ['x', '-y', 'z'],
          origin: [0, 0, F.zL],
          materials: mats(dir, art, name),
          parts: [],
          meta: {
            comb: 'pair',
            fam: fam === 712 ? 'square' : 'valves',
            n,
            pitch: 50,
            thrIn: '1″',
            thrOut: '3/4″',
            closed: ['sF', 'rF'],
            sys: { s: 'ot', r: 'otr' },
            w: r2(50 * (n - 1) + F.tail - F.xL),
            gap: F.zU - F.zL
          },
          ports
        })
      };
    });
  }
// universal collectors 8730006 (2) / 8730007 (3): one bar, the inlet 1″ at +X of the file, the outlets ¾″ down at x = −40k; turned so that the inlet is on the left
for (const [art, n] of [
  [8730006, 2],
  [8730007, 3]
])
  add('mfcomb', art, dir => {
    const ports = [
      { id: 'S', s: '', d: 25, p: [29, 0, 0], dir: [1, 0, 0], n: 'Ввод 1″ (внутренняя резьба)' },
      { id: 'F', s: '', d: 25, p: [-40 * (n - 1) - 29, 0, 0], dir: [-1, 0, 0], n: 'Торец 1″ (заглушка)' }
    ];
    for (let k = 0; k < n; k++) ports.push({ id: 'o' + k, s: '', d: 20, p: [-40 * k, 0, -35], dir: [0, 0, -1], n: `Выход ${k + 1}, ¾″ (наружная резьба)` });
    const name = `Коллектор универсальный TECE ${n} ${word(n)}`;
    return head(String(art), 'mfcomb', 'TECE универсальные коллекторы', name, {
      default: false,
      axes: ['-x', '-y', 'z'],
      materials: mats(dir, art, name),
      parts: [],
      meta: { comb: 'single', n, pitch: 40, thrIn: '1″', thrOut: '3/4″', closed: ['F'], w: 98 + 40 * (n - 2), valve: 'screw' },
      ports
    });
  });

/* ---------- ball valves and the air vent ---------- */
// the axis of the flow is X of the file, the body from x = 0 to x1 (the handle stands up); ends: f — a female thread, m — a male one
const BALL = [
  [13300007, '1/2', 'ff', 53.0, 1],
  [13300008, '3/4', 'ff', 60.0, 1],
  [13300009, '1', 'ff', 74.3, 1],
  [13300011, '1/2', 'fm', 63.5, 2],
  [13300012, '3/4', 'fm', 71.7, 2],
  [13300013, '1', 'fm', 83.3, 2],
  [13300021, '1/2', 'mf', 74.8, 3],
  [13300022, '3/4', 'mf', 83.6, 3],
  [13300023, '1', 'mf', 96.6, 3]
];
const FR = { '1/2': '½″', '3/4': '¾″', 1: '1″' };
for (const [art, t, ends, x1, kind] of BALL)
  add('mfball', art, dir => {
    const thr = t === '1' ? '1″' : t + '″';
    const side = c => (c === 'f' ? 'внутр.' : 'наруж.');
    const kn = { 1: 'резьба внутр./внутр.', 2: 'резьба внутр./наруж.', 3: 'с отводом (муфта), резьба наруж./внутр.' }[kind];
    const name = `Кран шаровый ${kind === 3 ? 'с отводом, ' : ''}полнопроходной, ${kn}, хром, ручка-бабочка красная, ${FR[t]}`;
    return head(String(art), 'mfball', 'TECE краны шаровые', name, {
      default: false,
      axes: ['x', 'y', 'z'],
      materials: mats(dir, art, name),
      parts: [],
      meta: { ball: kind, thr, ends, len: x1, handleZ: 38.6 },
      ports: [
        { id: 'a', s: '', d: { '1/2': 16, '3/4': 20, 1: 25 }[t], p: [0, 0, 0], dir: [-1, 0, 0], n: `Вход, ${FR[t]} ${side(ends[0])} резьба` },
        { id: 'b', s: '', d: { '1/2': 16, '3/4': 20, 1: 25 }[t], p: [x1, 0, 0], dir: [1, 0, 0], n: `Выход, ${FR[t]} ${side(ends[1])} резьба` }
      ]
    });
  });
add('mfair', 13300051, dir => {
  const name = 'Автоматический воздухоотводный клапан ½″';
  return head('13300051', 'mfair', 'TECE воздухоотводчики', name, {
    default: true,
    materials: mats(dir, '13300051', name),
    parts: [],
    meta: { thr: '1/2″', handleZ: 57.4 },
    ports: [{ id: 'a', s: '', d: 16, p: [0, 0, 0], dir: [0, 0, -1], n: 'Присоединение ½″ (наружная резьба)' }]
  });
});

/* ---------- drains ---------- */
// The seats of the supports (ports leg1…legN: the point of the contact of the clip of the leg with the body, dir — where the sole of the leg faces, the axis of the rod is vertical).
// dl: the file has two U-shaped cradles of the body (20 mm wide across the channel, the underside at z = 0.5 of the file = 66.5 under the top) at x = ±(L/2 − 150) (measured on all
// five channels: 700 → 200 … 1500 → 600); the clip of the leg is 20 mm wide, so the legs stand under the cradles; across the channel y = ±39 is taken from the scheme (REF 2026-12-01: two
// legs at every end under the edge of the body), the sole looks outward along the channel.
const dlLegPorts = L =>
  [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ].map(([sx, sy], i) => ({
    id: 'leg' + (i + 1),
    s: '',
    d: 8,
    p: [sx * (L / 2 - 150), sy * 39, 0.5],
    dir: [sx, 0, 0],
    n: `Посадка опоры ${i + 1}: стремя корпуса (x по модели, y по схеме)`
  }));
// dp: two flat ears of the file (x = ±290…390, 100 mm long, 51 wide, the underside z = 41.5): one leg in the middle of the left ear, two on the right one (the scheme: 3 legs), by the scheme
const DP_LEG_PORTS = [
  [-340, -1, 'на левом ухе'],
  [315, -1, 'на правом ухе, ближе к центру'],
  [365, 1, 'на правом ухе, у торца']
].map(([x, sx, w], i) => ({
  id: 'leg' + (i + 1),
  s: '',
  d: 8,
  p: [x, 0, 41.5],
  dir: [sx, 0, 0],
  n: `Посадка опоры ${i + 1}: ${w} (по схеме)`
}));
// pt: the flange of the siphon (the square ±125.3, 20.2 thick, the top = h): the clips grip its edges in the middle of every side (radius 132), the soles look to the centre
const ptLegPorts = (h, z0) =>
  [
    [132, 0, -1, 0],
    [0, 132, 0, -1],
    [-132, 0, 1, 0],
    [0, -132, 0, 1]
  ].map(([x, y, dx, dy], i) => ({
    id: 'leg' + (i + 1),
    s: '',
    d: 8,
    p: [x, y, Math.round((h - 20.2 + z0) * 10) / 10],
    dir: [dx, dy, 0],
    n: `Посадка опоры ${i + 1}: край фланца сифона (по схеме)`
  }));
// the channels TECEdrainline: top of the flange z = 67 (the origin), the outlet collar under the middle, the seat of the siphon at z = 50 of the file
for (const [art, L] of [
  [600700, 700],
  [600800, 800],
  [600900, 900],
  [601200, 1200],
  [601500, 1500]
])
  add('drch', art, dir => {
    const name = `Душевой канал TECEdrainline ${L}`;
    return head(String(art), 'drch', 'TECEdrainline', name, {
      default: L === 900,
      origin: [0, 0, 67],
      materials: mats(dir, art, name),
      parts: [],
      meta: { line: 'dl', L, w: 150, vis: 65, seat: -17, nLegs: 4 },
      ports: dlLegPorts(L)
    });
  });
for (const [art, L] of [
  [600772, 700],
  [600872, 800],
  [600972, 900],
  [601072, 1000],
  [601272, 1200],
  [601572, 1500]
])
  add('drbase', art, dir => {
    const name = `Основа для плитки TECEdrainline под плитку (plate II) ${L}`;
    return head(String(art), 'drbase', 'TECEdrainline', name, {
      default: L === 900,
      origin: [0, 0, 67],
      materials: mats(dir, art, name),
      parts: [],
      meta: { line: 'dl', L, w: 65 },
      ports: []
    });
  });
// profiles TECEdrainprofile: 55 × 50 mm, the top at z = 50 (the origin)
for (const [art, L, fin] of [
  [670800, 800, 'satin'],
  [670810, 800, 'gloss'],
  [670900, 900, 'satin'],
  [670910, 900, 'gloss'],
  [671000, 1000, 'satin'],
  [671010, 1000, 'gloss'],
  [671200, 1200, 'satin'],
  [671210, 1200, 'gloss']
])
  add('drprof', art, dir => {
    const name = `Профиль для душа TECEdrainprofile ${L}, ${fin === 'satin' ? 'сатин' : 'глянец'}`;
    return head(String(art), 'drprof', 'TECEdrainprofile', name, {
      default: L === 900 && fin === 'satin',
      origin: [0, 0, 50],
      materials: mats(dir, art, name),
      parts: [],
      meta: { line: 'dp', L, fin, w: 55.4, vis: 55.4, seat: -50, nLegs: 3 },
      ports: DP_LEG_PORTS
    });
  });
add('drhair', 674002, dir => {
  const name = 'Решётка для волос TECEdrainprofile, комплект 2 шт';
  return head('674002', 'drhair', 'TECEdrainprofile', name, {
    default: true,
    origin: [0, 0, 16],
    materials: mats(dir, '674002', name),
    parts: [],
    meta: { line: 'dp', kit: 2, at: -4 },
    ports: []
  });
});
// the siphons: origin at the bottom of the body (z = 0), the outlet port (the end of the spigot) measured on the geometry, seat — the height at which the unit above stands
add('drsif', 650000, dir => {
  const name = 'Сифон TECEdrainline низкий 0,7 л, DN50';
  return head('650000', 'drsif', 'TECEdrainline', name, {
    default: false,
    materials: mats(dir, '650000', name),
    parts: [],
    meta: { line: 'dl', low: true, h: 74.9, seat: 74.9, dn: 50, legs: '660003' },
    ports: [{ id: 'out', s: 'k', d: 50, p: [0, -122, 32.2], dir: [0, -1, 0], n: 'Выпуск сифона DN50' }]
  });
});
add('drsif', 650001, dir => {
  const name = 'Сифон TECEdrainline стандартный 0,8 л, DN50';
  return head('650001', 'drsif', 'TECEdrainline', name, {
    default: true,
    materials: mats(dir, '650001', name),
    parts: [],
    meta: { line: 'dl', low: false, h: 99.3, seat: 99.3, dn: 50, legs: '660003' },
    ports: [{ id: 'out', s: 'k', d: 50, p: [0, -122, 56.6], dir: [0, -1, 0], n: 'Выпуск сифона DN50' }]
  });
});
// 673001 / 673002: the file holds three variants side by side, the first one (x < 350) is taken
const ONLY1 = [{ id: 'other', tag: 'другие исполнения', drop: true, select: { box: [350, 1e4, -1e4, 1e4, -1e4, 1e4] } }];
add('drsif', 673001, dir => {
  const name = 'Сифон TECEdrainprofile низкий DN40, боковой слив';
  return head('673001', 'drsif', 'TECEdrainprofile', name, {
    default: false,
    origin: [0, 0, -2.1],
    materials: mats(dir, '673001', name),
    parts: ONLY1,
    meta: { line: 'dp', low: true, h: 67, seat: 17, dn: 40, legs: '674000' },
    ports: [{ id: 'out', s: 'k', d: 40, p: [241.8, 0, 17.85], dir: [1, 0, 0], n: 'Выпуск сифона DN40 (боковой)' }]
  });
});
add('drsif', 673002, dir => {
  const name = 'Сифон TECEdrainprofile стандартный DN50, боковой слив';
  return head('673002', 'drsif', 'TECEdrainprofile', name, {
    default: true,
    materials: mats(dir, '673002', name),
    parts: ONLY1,
    meta: { line: 'dp', low: false, h: 94.9, seat: 44.9, dn: 50, legs: '674000' },
    ports: [{ id: 'out', s: 'k', d: 50, p: [241.8, 0, 32.05], dir: [1, 0, 0], n: 'Выпуск сифона DN50 (боковой)' }]
  });
});
add('drsif', 3601400, dir => {
  const name = 'Сифон TECEdrainpoint S низкий горизонтальный DN50';
  return head('3601400', 'drsif', 'TECEdrainpoint S', name, {
    default: false,
    origin: [0, 0, -8.3],
    materials: mats(dir, '3601400', name),
    parts: [],
    meta: { line: 'pt', low: true, h: 74.1, seat: 8.3, dn: 50, legs: '3690007' },
    ports: [
      { id: 'out', s: 'k', d: 50, p: [-166, 0, 25], dir: [-1, 0, 0], n: 'Выпуск сифона DN50 (горизонтальный)' },
      ...ptLegPorts(74.1, -8.3)
    ]
  });
});
add('drsif', 3601500, dir => {
  const name = 'Сифон TECEdrainpoint S горизонтальный DN50';
  return head('3601500', 'drsif', 'TECEdrainpoint S', name, {
    default: true,
    materials: mats(dir, '3601500', name),
    parts: [],
    meta: { line: 'pt', low: false, h: 97.8, seat: 32, dn: 50, legs: '3690007' },
    ports: [
      { id: 'out', s: 'k', d: 50, p: [-166, 0, 34], dir: [-1, 0, 0], n: 'Выпуск сифона DN50 (горизонтальный)' },
      ...ptLegPorts(97.8, 0)
    ]
  });
});
// supports. The file holds a layout of the kit (4 legs, 3 for 674000): the FIRST leg is taken (the box around its rod, the rest is dropped) and cut into parts:
//   sole (the black plate on the slab) and nut (the red adjusting nut) stay at the slab; rod (the threaded rod between the nut and the clip) is stretched by the program
//   to the needed length; clip / fix / top (the clamp on the body, the hex nut under the ear, the upper end of the rod) ride with the seat of the body.
// origin = the rod axis at the bottom of the sole, so the leg of the model stands at x = y = 0, z = 0 (the sole faces +x: "forward"). meta.leg: rod = [z0, z1] the stretched
// range, seat = the height of the contact with the body in the model (dl: the max travel of the document − the depth of the cradle of the channel = inside the clip of
// the file; pt: the underside of the siphon flange rests on the platform of the clip; dp: the ear rests on the hex nut), stick = how far the upper end of the rod may stick
// out above the seat (dp: the drawing of the owner, 2026-12-01), r — the radius of the rod, sole — the outline of the sole [x0, x1, y0, y1, thickness].
const LEGBOX = [-30, 36, -25, 25];
const legBox = (z0, z1) => [...LEGBOX, z0, z1];
const STEEL = '#bfc3c8';
const NEVER = { mat: 'none' }; // a part that is only filled by the split of another one (it keeps the colour)
/** The parts of a dl leg: the rod mat2 up to zr, the clip (mat0 + the washer mat2) above it. */
const dlParts = zr => [
  { id: 'nut', select: { mat: 'mat1', box: legBox(-1, 40) } },
  { id: 'rod', select: { mat: 'mat2', box: legBox(-1, zr + 1) } },
  { id: 'sole', select: { mat: 'mat0', box: legBox(-1, 14) } },
  { id: 'clip', select: { box: legBox(zr - 1, zr + 40) } },
  { id: 'drop', drop: true, select: {} }
];
const LEGS = {
  // dl: rod mat2 z 17–67 (112 for 660004), the clip above it, the seat = the max travel − the depth of the cradle 66.5
  660003: { z0: 0, rod: [17, 67], seat: 72.5, parts: dlParts(67) },
  660004: { z0: 0, rod: [17, 112], seat: 117.5, parts: dlParts(112) },
  // dp: no clip, the rod goes through the ear: nut (red) + stub up to the hex nut (50–56.6), the upper rod above; the ear rests on the hex nut
  674000: {
    z0: -1.67,
    rod: [17.17, 49.97],
    seat: 56.57,
    stick: 5,
    parts: [
      { id: 'sole', select: { mat: 'mat0', box: legBox(-3, 13) } },
      { id: 'nut', select: { mat: 'mat1', box: legBox(-3, 49) }, split: { z: 15.5, upper: 'rod' } },
      { id: 'fix', select: { mat: 'mat2', box: legBox(47, 56) } },
      { id: 'top', select: { mat: 'mat1', box: legBox(54, 130) }, col: STEEL },
      { id: 'rod', select: NEVER, col: STEEL },
      { id: 'drop', drop: true, select: {} }
    ]
  },
  // pt: nut + stub, the clip (the platform z ≈ 90, the flange rests on it), the upper rod
  3690007: {
    z0: -1.67,
    rod: [17.17, 49.97],
    seat: 91.67,
    parts: [
      { id: 'sole', select: { mat: 'mat0', box: legBox(-3, 13) } },
      { id: 'nut', select: { mat: 'mat1', box: legBox(-3, 49) }, split: { z: 15.5, upper: 'rod' } },
      { id: 'clip', select: { mat: 'mat0', box: legBox(47, 95) } },
      { id: 'top', select: { mat: 'mat1', box: legBox(92, 130) }, col: STEEL },
      { id: 'rod', select: NEVER, col: STEEL },
      { id: 'drop', drop: true, select: {} }
    ]
  }
};
for (const [art, line, low, mn, mx, name] of [
  [660003, 'dl', null, 92, 139, 'Комплект опор TECEdrainline, 4 шт, 92–139 мм (сифоны 650000 / 650001)'],
  [660004, 'dl', null, 137, 184, 'Комплект опор TECEdrainline, 4 шт, 137–184 мм (только сифон Max 650002)'],
  [674000, 'dp', null, 95, 194, 'Опора TECEdrainprofile, комплект 3 шт, 95–194 мм (низкий сифон 65–164 мм)'],
  [3690007, 'pt', null, 64, 165, 'Опора для сифона TECEdrainpoint S, комплект 4 шт, 64–165 мм']
])
  add('drleg', art, dir => {
    const LG = LEGS[art];
    return head(String(art), 'drleg', line === 'dl' ? 'TECEdrainline' : line === 'dp' ? 'TECEdrainprofile' : 'TECEdrainpoint S', name, {
      default: false,
      origin: [-17, 0, LG.z0],
      materials: mats(dir, art, name),
      parts: LG.parts,
      meta: {
        line,
        low,
        min: mn,
        max: mx,
        kit: art === 674000 ? 3 : 4,
        // ONE leg of the kit, in the axes of the model: the rod axis x = y = 0, the bottom of the sole z = 0
        leg: { rod: LG.rod, seat: LG.seat, ...(LG.stick ? { stick: LG.stick } : {}), r: 4 }
      },
      ports: [{ id: 'seat', s: '', d: 8, p: [-17, 0, LG.seat + LG.z0], dir: [0, 0, 1], n: 'Посадка на корпус: ось стержня и контакт опоры с корпусом (подошва вперёд — +X)' }]
    });
  });
// drainpoint S: the body with the mounting element, the top at z = 0 (the origin); the tile base 3660016 is a flat insert over the 100 × 100 body
for (const [art, size, cover, top, name] of [
  [3660001, 100, 'grate', 100.6, 'Базовая решётка TECEdrainpoint S 100×100 с монтажным элементом, пластик'],
  [3660003, 150, 'grate', 100.5, 'Базовая решётка TECEdrainpoint S 150×150 с монтажным элементом, пластик'],
  [3660011, 150, 'tile', 125.1, 'Основа для плитки TECEdrainpoint S 150×150 с рамкой, с монтажным элементом']
])
  add('drpt', art, dir =>
    head(String(art), 'drpt', 'TECEdrainpoint S', name, {
      default: art === 3660003,
      origin: [0, 0, top],
      materials: mats(dir, art, name),
      parts: [],
      meta: { line: 'pt', size, cover, seat: -top, w: size === 100 ? 110.6 : cover === 'tile' ? 150 : 146.8 },
      ports: []
    })
  );
add('drptb', 3660016, dir => {
  const name = 'Основа для плитки TECEdrainpoint S 100×100 без рамки';
  return head('3660016', 'drptb', 'TECEdrainpoint S', name, {
    default: true,
    origin: [0, 0, 2.5],
    materials: mats(dir, '3660016', name),
    parts: [],
    meta: { line: 'pt', size: 100, w: 140 },
    ports: []
  });
});

/** The files of the pack: [{ file, json }] for every article whose folder exists (the folder holds NAME.txt, model.obj.gz and model.mtl). */
function build() {
  const out = [];
  for (const t of TABLE) {
    const dir = path.join(BASE, t.type, 'tece-' + t.art);
    if (fs.existsSync(dir)) out.push({ file: path.join(dir, 'model.json'), json: t.build(dir), art: t.art, type: t.type });
  }
  return out;
}
/** Writes (or checks) the files; returns the number of changed ones. */
function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--pack');
  const pack = pi >= 0 ? args[pi + 1] : null;
  const check = args.includes('--check');
  if (args.includes('--list')) return TABLE.forEach(t => console.log(t.type, t.art));
  let changed = 0;
  for (const t of TABLE) {
    const dir = path.join(BASE, t.type, 'tece-' + t.art);
    if (pack && !check) {
      fs.mkdirSync(dir, { recursive: true });
      for (const f of ['NAME.txt', 'model.obj.gz', 'model.mtl'])
        if (!fs.existsSync(path.join(dir, f)) && fs.existsSync(path.join(pack, t.art, f)))
          fs.copyFileSync(path.join(pack, t.art, f), path.join(dir, f));
    }
    if (!fs.existsSync(dir)) {
      if (check) console.error('missing', dir);
      changed++;
      continue;
    }
    const txt = JSON.stringify(t.build(dir), null, 2) + '\n';
    const f = path.join(dir, 'model.json');
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (cur !== txt) {
      changed++;
      if (!check) fs.writeFileSync(f, txt);
    }
  }
  if (check && changed) {
    console.error('model.json of the w3 pack is out of date: run node tools/gen-tece-w3.js');
    process.exit(1);
  }
  console.log(check ? 'w3 pack: up to date' : `w3 pack: ${TABLE.length} articles, ${changed} written`);
}
if (require.main === module) main();
module.exports = { build, TABLE };
