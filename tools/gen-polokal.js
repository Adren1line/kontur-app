// Generator of model.json for the Poloplast POLO-KAL NG sewer fittings (models/src/plumbing/sfit/poloplast-<article>/): the table below holds the kind
// of every fitting, its diameters, the ports (tip, outward direction, socket / spigot) and the depths; every number was measured on the geometry of the
// OBJ (mm, Z up, axes kept) and --check proves it again (the tip of every port must be the extreme of the vertices on its axis), so nothing is typed blindly.
// Usage: node tools/gen-polokal.js [--check] [--list].  Writes models/src/plumbing/sfit/poloplast-<art>/model.json (docs/MODELS.md, «Фитинги POLO-KAL NG»).
// Depths: the socket depth is the distance from the tip of the socket to the plane where the bore reaches the pipe diameter (the pipe stops there; «по модели»,
// the long socket 02334 — E from the technical manual p. 33); the spigot seat is where the socket of the pipe stops on the spigot (collar of the plug / shoulder of
// the long socket, «по модели»; on a plain spigot of a tee / elbow / reducer the pipe is pushed to the bottom of its socket: PSTOP). Sizes of the fittings are not given
// in the documentation of Poloplast (База знаний Контур/10 Производители/Poloplast).
// The second batch (couplings PKD, tees / crosses PKEA, reducers PKR / PKRK, elbows PKB, pipes PKEM, clips POLO-CLIP, ASV, plate, noise insulator) is written by the
// builders at the end of the table; the numbers of the rows (tips, vertex, reach) were measured on the files by the same rule (--check proves them again).
'use strict';
const fs = require('fs'),
  path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = path.join(ROOT, 'models', 'src', 'plumbing', 'sfit');
const r2 = x => Math.round(x * 100) / 100;
/** Colour of the series in 3D: RAL 7035 light grey (Poloplast technical manual p. 19); the MTL of the files has a blue-grey placeholder. */
const BODY = '#d3d6d6';
const SEAL = '#1d1e20';

/** Socket depth by DN (the pipe stops where the bore reaches its diameter) and the seat of the spigot in the socket of a pipe (collar of the plug), mm, «по модели». */
const SOCK = { 40: 43.9, 50: 48.9, 90: 58.2, 110: 66 };
/** Depth of the socket of the pipe PKEM to its bottom by DN (the spigot of a fitting is pushed that far into it) and the length of that socket, mm: measured on 02010…02077. */
const PSTOP = { 40: 41.7, 50: 47.5, 90: 59.4, 110: 67 };
const PEXT = { 40: 47.7, 50: 52, 90: 67.4, 110: 78 };
const SEAT = { 40: 32.5, 50: 37, 90: 47, 110: 51.7 };
const UP = [0, 0, 1],
  DOWN = [0, 0, -1];

/** A port: id, DN, kind (sock / spig), tip, outward direction, depth (stop of the pipe: from the tip inward). */
const pt = (id, d, kind, p, dir, stop, n) => ({ id, d, kind, p, dir, stop, n });
const spig = (id, d, p, dir, seat) =>
  pt(id, d, 'spig', p, dir, seat, `Ø${d}, гладкий конец: в раструб трубы на ${seat} мм`);
const sock = (id, d, p, dir, depth) =>
  pt(id, d, 'sock', p, dir, depth, `Ø${d}, раструб: труба упирается на ${depth} мм`);

/** The table: art → { fit, name, ports, c (the point of the model that stands at the vertex of the pipes), cBy (the same by the port that gets the pipe) }. */
const TABLE = [
  {
    art: '02321',
    fit: 'cap',
    name: 'Заглушка DN40 PKM',
    ports: [spig('a', 40, [0, 0, 0], DOWN, SEAT[40])],
    c: [0, 0, SEAT[40]]
  },
  {
    art: '02322',
    fit: 'cap',
    name: 'Заглушка DN50 PKM',
    ports: [spig('a', 50, [0, 0, 0], DOWN, SEAT[50])],
    c: [0, 0, SEAT[50]]
  },
  {
    art: '02327',
    fit: 'cap',
    name: 'Заглушка DN90 PKM',
    ports: [spig('a', 90, [0, 0, 0], DOWN, SEAT[90])],
    c: [0, 0, SEAT[90]]
  },
  {
    art: '02324',
    fit: 'cap',
    name: 'Заглушка DN110 PKM',
    ports: [spig('a', 110, [0, 0, 0], DOWN, SEAT[110])],
    c: [0, 0, SEAT[110]]
  },
  {
    art: '02357',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN40×½″',
    ports: [
      spig('a', 40, [0, 0, 0], DOWN, 31.5),
      pt('thr', 15, 'thr', [0, 0, 50.9], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')
    ],
    c: [0, 0, 31.5]
  },
  {
    art: '02358',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN50×½″',
    ports: [
      spig('a', 50, [0, 0, 0], DOWN, 32.5),
      pt('thr', 15, 'thr', [0, 0, 51.9], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')
    ],
    c: [0, 0, 32.5]
  },
  {
    art: '02387',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN110×½″',
    ports: [
      spig('a', 110, [0, 0, 0], DOWN, 55),
      pt('thr', 15, 'thr', [0, 0, 74.6], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')
    ],
    c: [0, 0, 55]
  },
  ...[
    ['02347', 90, 237.2],
    ['02344', 110, 277.5],
    ['02342', 50, 168.4]
  ].map(([art, d, top]) => ({
    art,
    fit: 'rev',
    name: `Ревизия DN${d} PKRE`,
    ports: [spig('a', d, [0, 0, 0], DOWN, SEAT[d]), sock('b', d, [0, 0, top], UP, SOCK[d])],
    // the free end of the line is the open end of the fitting: the spigot (pipe in the socket b) or the socket (pipe on the spigot a)
    c: [0, 0, 0],
    cBy: { a: [0, 0, top], b: [0, 0, 0] }
  })),
  {
    art: '02334',
    fit: 'comp',
    name: 'Компенсационный патрубок DN110 PKL (по каталогу — длинный раструб DN110)',
    // the pipe stops in the long socket by E = 110 (manual p. 33), the socket of the other pipe stops at the shoulder of the spigot (z 80)
    ports: [
      spig('a', 110, [0, 0, 0], DOWN, 80),
      pt(
        'b',
        110,
        'sock',
        [0, 0, 243],
        UP,
        110,
        'Ø110, длинный раструб: труба входит на E = 110 мм (техруководство, стр. 33)'
      )
    ],
    c: [0, 0, 106.5]
  },
  {
    art: '02828',
    fit: 'tee45p',
    name: 'Тройник 90×90×45° с параллельными входами PKPA',
    ports: [
      spig('a', 90, [0, 0, 0], DOWN, SEAT[90]),
      sock('b', 90, [1.7, 0, 263.2], UP, SOCK[90]),
      sock('c', 90, [116.8, 0, 282.85], UP, SOCK[90])
    ],
    c: [0, 0, 126]
  },
  ...[
    ['02826', 1],
    ['02827', -1]
  ].map(([art, h]) => ({
    art,
    fit: 'cross',
    hand: h,
    name: h > 0 ? 'Угловая крестовина 90×90×50 87,5°×90° PKEDA' : 'Угловая крестовина 90×50×90 87,5°×90° PKEDA',
    ports: [
      spig('a', 90, [0, 0, 0], DOWN, SEAT[90]),
      sock('t', 90, [0, 0, 231.2], UP, SOCK[90]),
      sock('x', 90, [118.61, 0, 118.69], [0.99905, 0, 0.04362], SOCK[90]),
      sock('y', 50, [0, h * 110.4, 116], [0, h, 0], SOCK[50])
    ],
    c: [0, 0, 114.75]
  }))
];

/* ---------- the second batch ---------- */
const D2R = Math.PI / 180;
/** Number with a decimal comma for the names: 87.5 → «87,5». */
const num = a => String(a).replace('.', ',');
/** Unit direction of a branch at the angle a from the run (the run goes up, the branch leans toward its socket end). */
const bdir = a => [r2(Math.sin(a * D2R) * 1e5) / 1e5, 0, r2(Math.cos(a * D2R) * 1e5) / 1e5];
/** The spigot seat of a plain spigot at the reach z of the vertex: the pipe is pushed to the bottom of its socket, but not into the body of the fitting. */
const seat = (d, z) => r2(Math.min(PSTOP[d], z));

/** Couplings (double socket PKD, no stop in the file: the pipes stop at the standard depth of the socket, the gap is left in the middle): [art, DN, length]. */
for (const [art, d, L] of [
  ['02307', 90, 126.94],
  ['02304', 110, 144.94],
  ['02302', 50, 103.94],
  ['02301', 40, 95.94]
])
  TABLE.push({
    art,
    fit: 'coupling',
    name: `Муфта двухраструбная DN${d} PKD`,
    ports: [sock('a', d, [0, 0, 0], DOWN, SOCK[d]), sock('b', d, [0, 0, L], UP, SOCK[d])],
    c: [0, 0, r2(L / 2)]
  });
/** Tees PKEA: [art, DN of the run, DN of the branch, angle, z of the tip of the run socket, z of the vertex (axes of the run and the branch meet), reach of the branch from the vertex]. */
for (const [art, dr, db, a, H, zc, lb] of [
  ['02206', 40, 40, 45, 159.27, 57, 102.27],
  ['02207', 40, 40, 67.5, 145.27, 62, 83.27],
  ['02208', 40, 40, 87.5, 142.27, 69, 73.27],
  ['02212', 50, 40, 45, 167.37, 56, 109.27],
  ['02213', 50, 40, 67.5, 153.37, 65, 88.27],
  ['02214', 50, 40, 87.5, 150.37, 73, 78.27],
  ['02215', 50, 50, 45, 181.37, 63, 118.37],
  ['02216', 50, 50, 67.5, 164.37, 70, 94.37],
  ['02217', 50, 50, 87.5, 160.37, 78, 82.37],
  ['02210', 90, 50, 45, 205.17, 58, 144.37],
  ['02211', 90, 90, 45, 259.17, 83, 176.17],
  ['02248', 90, 90, 87.5, 252.17, 127.01, 130.18],
  ['02224', 110, 50, 45, 225.47, 54, 161.37],
  ['02225', 110, 50, 67.5, 208.47, 79, 130.37],
  ['02226', 110, 50, 87.5, 204.47, 98, 113.37],
  ['02230', 110, 110, 45, 331.47, 115, 216.47],
  ['02231', 110, 110, 67.5, 275.47, 110, 164.47],
  ['02232', 110, 110, 87.5, 291.47, 139.5, 150.96]
]) {
  const u = bdir(a);
  TABLE.push({
    art,
    fit: 'tee',
    ang: a,
    name: `Тройник ${dr}×${db}×${num(a)}° PKEA`,
    ports: [
      spig('a', dr, [0, 0, 0], DOWN, seat(dr, zc)),
      sock('t', dr, [0, 0, H], UP, SOCK[dr]),
      sock('b', db, [r2(u[0] * lb), 0, r2(zc + u[2] * lb)], u, SOCK[db])
    ],
    c: [0, 0, zc]
  });
}
/** Tee with parallel inlets 110×110×45° (02294, like 02828): the lone spigot a, the socket b on the axis and the socket c beside it. */
TABLE.push({
  art: '02294',
  fit: 'tee45p',
  name: 'Тройник 110×110×45° с параллельными входами PKPA',
  ports: [
    spig('a', 110, [0, 0, 0], DOWN, PSTOP[110]),
    sock('b', 110, [0, 0, 312.47], UP, SOCK[110]),
    sock('c', 110, [141.05, 0, 332.52], UP, SOCK[110])
  ],
  c: [0, 0, 156.7]
});
/** Crosses: 02275 / 02267 (110, PKEA 87,5°×90° / ×180°) and the corner cross 02291 (110×110×50, PKEDA). span — the angle between the branches in the plan. */
{
  const u = bdir(87.5);
  TABLE.push(
    {
      art: '02275',
      fit: 'cross',
      hand: -1,
      span: 90,
      name: 'Крестовина 110×110×110 87,5°×90° PKEA',
      ports: [
        spig('a', 110, [0, 0, 0], DOWN, PSTOP[110]),
        sock('t', 110, [0, 0, 270.47], UP, SOCK[110]),
        sock('x', 110, [140.33, 0, 136.13], u, SOCK[110]),
        sock('y', 110, [0, -151.32, 136.61], [0, -u[0], u[2]], SOCK[110])
      ],
      c: [0, 0, 130]
    },
    {
      art: '02267',
      fit: 'cross',
      hand: 1,
      span: 180,
      name: 'Крестовина 110×110×110 87,5°×180° PKEA',
      ports: [
        spig('a', 110, [0, 0, 0], DOWN, PSTOP[110]),
        sock('t', 110, [0, 0, 267.47], UP, SOCK[110]),
        sock('x', 110, [168.31, 0, 133.35], u, SOCK[110]),
        sock('y', 110, [-168.31, 0, 133.35], [-u[0], 0, u[2]], SOCK[110])
      ],
      c: [0, 0, 126]
    },
    {
      art: '02291',
      fit: 'cross',
      hand: 1,
      span: 90,
      name: 'Угловая крестовина 110×110×50 87,5°×90° PKEDA',
      ports: [
        spig('a', 110, [0, 0, 0], DOWN, PSTOP[110]),
        sock('t', 110, [0, 0, 269.47], UP, SOCK[110]),
        sock('x', 110, [139.34, 0, 131.09], u, SOCK[110]),
        sock('y', 50, [0, 120.4, 120], [0, 1, 0], SOCK[50])
      ],
      c: [0, 0, 122.5]
    }
  );
}
/**
 * Reducers PKR (long) and PKRK (short) are eccentric, as the maker made them: the spigot a of the big DN at x = 0 on the axis of the model, the socket b of the small DN at x = xb
 * with its axis parallel to the axis of a and offset by meta.ecc along meta.eccDir ([0, 0, 1]: +Z of the model; the flat side of the reducer is +Z, there the outer lines of the
 * two ends are nearly one). c — the vertex of the pipes: on the axis of a, in the middle, but not nearer to a than the pipe pushed onto the spigot:
 * [art, DN of the spigot, DN of the socket, xb, short, offset of the axis of b].
 */
for (const [art, db, ds, xb, short, ecc] of [
  ['02284', 110, 50, 158.5, false, 30],
  ['02282', 50, 40, 110, false, 5],
  ['02292', 90, 50, 85.4, true, 17.8],
  ['02290', 110, 90, 94.8, true, 7.3]
])
  TABLE.push({
    art,
    fit: 'reducer',
    short,
    ecc,
    name: `Переходной патрубок DN${db}×DN${ds}${short ? ' короткий PKRK' : ' PKR'}`,
    ports: [spig('a', db, [0, 0, 0], [-1, 0, 0], PSTOP[db]), sock('b', ds, [xb, 0, ecc], [1, 0, 0], SOCK[ds])],
    c: [r2(Math.max(xb / 2, PSTOP[db])), 0, 0]
  });
/** Elbows PKB: [art, DN, angle, z of the vertex on the axis of the spigot, reach of the socket from the vertex]. */
for (const [art, d, a, zc, lb] of [
  ['02110', 40, 15, 53.76, 51.03],
  ['02111', 40, 30, 59.63, 53.89],
  ['02112', 40, 45, 65.7, 56.97],
  ['02113', 40, 67.5, 76.03, 62.3],
  ['02114', 40, 87.5, 88.1, 68.37],
  ['02120', 50, 15, 59.55, 55.92],
  ['02121', 50, 30, 67.23, 59.6],
  ['02122', 50, 45, 74.18, 63.55],
  ['02123', 50, 67.5, 88.04, 70.41],
  ['02124', 50, 87.5, 103.85, 78.21],
  ['02170', 90, 15, 79.19, 69.35],
  ['02171', 90, 30, 84.59, 75.76],
  ['02172', 90, 45, 104.47, 82.63],
  ['02173', 90, 67.5, 123.4, 94.57],
  ['02174', 90, 87.5, 153.99, 108.16],
  ['02140', 110, 15, 87.5, 79.97],
  ['02141', 110, 30, 103.27, 87.74],
  ['02142', 110, 45, 139.61, 96.08],
  ['02143', 110, 67.5, 149.09, 110.55],
  ['02144', 110, 87.5, 182.57, 127.03]
]) {
  const u = bdir(a);
  TABLE.push({
    art,
    fit: 'elbow',
    ang: a,
    name: `Отвод DN${d} ${num(a)}° PKB`,
    ports: [
      spig('a', d, [0, 0, 0], DOWN, seat(d, zc)),
      sock('b', d, [r2(u[0] * lb), 0, r2(zc + u[2] * lb)], u, SOCK[d])
    ],
    c: [0, 0, zc]
  });
}
/**
 * Pipes with a socket PKEM: the model keeps only the socket (the part is clipped at the plane where the body of the pipe ends, origin — the same plane), the body of the
 * pipe is drawn by the program along the path: [DN, lengths]. Article by DN and length (Sortimentsliste 03-2024, p. 11–12).
 */
const PIPES = {
  40: {
    150: '02010',
    250: '02011',
    500: '02012',
    750: '02019',
    1000: '02013',
    1500: '02014',
    2000: '02015',
    3000: '02016'
  },
  50: {
    150: '02020',
    250: '02021',
    500: '02022',
    750: '02029',
    1000: '02023',
    1500: '02024',
    2000: '02025',
    3000: '02026'
  },
  90: {
    150: '02070',
    250: '02071',
    500: '02072',
    750: '02079',
    1000: '02073',
    1500: '02074',
    2000: '02075',
    3000: '02076',
    4000: '02077'
  },
  110: {
    150: '02040',
    250: '02041',
    500: '02042',
    750: '02049',
    1000: '02043',
    1500: '02044',
    2000: '02045',
    3000: '02046',
    4000: '02047'
  }
};
for (const d of Object.keys(PIPES).map(Number))
  for (const [len, art] of Object.entries(PIPES[d]).map(([l, a]) => [+l, a]))
    TABLE.push({
      art,
      fit: 'pipe',
      len,
      ext: PEXT[d],
      name: `Труба DN${d} × ${len} с раструбом PKEM`,
      origin: [0, 0, len],
      parts: [{ id: 'body', tag: `Труба DN${d} PKEM: раструб`, select: {}, clipZ: len - 0.3 }],
      ports: [sock('b', d, [0, 0, len + PEXT[d]], UP, PSTOP[d])],
      c: [0, 0, 0]
    });
/**
 * Clips POLO-CLIP (two rings in a file: the DN of the first ring at x = 0, of the second at x = dx; the ring axis is z, the nut block is at −y) and the sound-absorbing
 * clip HS: the part of every ring is selected by the box of x; rings: DN → { x, r (bore), w (width along z) }.
 */
const CLIP4050 = { 50: { x: 0, r: 25 }, 40: { x: 100, r: 20 } };
const CLIP90110 = { 110: { x: 0, r: 55 }, 90: { x: 150, r: 45 } };
for (const [art, rings, thr, name, w] of [
  ['01811', CLIP4050, 'M8', 'Крепёжный хомут POLO-CLIP DN40_50×M8', 25],
  ['01810', CLIP4050, 'M10', 'Крепёжный хомут POLO-CLIP DN40_50×M10', 25],
  ['01812', CLIP90110, 'M8', 'Крепёжный хомут POLO-CLIP DN90_110×M8', 25],
  ['01815', CLIP90110, 'M10', 'Крепёжный хомут POLO-CLIP DN90_110×M10', 25],
  ['01854', CLIP90110, 'HS', 'Крепёжный шумопоглощающий хомут POLO-CLIP HS DN90_110 PKEHP', 50]
]) {
  const xs = Object.values(rings).map(q => q.x);
  const lo = Math.min(...xs),
    hi = Math.max(...xs);
  TABLE.push({
    art,
    fit: 'clip',
    thr,
    name,
    ports: [],
    c: [0, 0, 0],
    meta: {
      rings: Object.fromEntries(Object.entries(rings).map(([d, q]) => [d, { c: [q.x, 0, w / 2], r: q.r, w }])),
      up: [0, -1, 0]
    },
    parts: Object.entries(rings).map(([d, q]) => ({
      id: 'd' + d,
      tag: `${name}, DN${d}`,
      select: { box: [q.x === lo ? q.x - 90 : (lo + hi) / 2, q.x === lo ? (lo + hi) / 2 : q.x + 90, -120, 120, -1, 60] }
    })),
    mcol: art === '01854' ? { mat0: '#4b4e52' } : { mat0: '#2b2d30', mat1: '#b4b9be' }
  });
}
/** Connecting clamps ASV (the ring axis is z, the screw at +x): [art, DN, bore, width]. */
for (const [art, d, ri, w] of [
  ['01751', 40, 28.04, 24],
  ['01752', 50, 34.94, 28],
  ['01754', 90, 52.87, 32],
  ['01755', 110, 63.44, 37]
])
  TABLE.push({
    art,
    fit: 'asv',
    name: `Соединительный хомут DN${d} ASV`,
    ports: [],
    c: [0, 0, w / 2],
    meta: { d, ri, w },
    mcol: { mat0: '#c9ccce', mat1: '#26282a' }
  });
/** The support plate RBT with two M10 holes (80 × 25 × 11.2, the bottom face at z = 0) and the noise insulator for it (the anchor goes to −z). */
TABLE.push(
  {
    art: '01920',
    fit: 'plate',
    name: 'Опорная пластина RBT с двумя отверстиями М10 RBLP',
    ports: [],
    c: [0, 0, 0],
    meta: { l: 80, w: 25, h: 11.2, thr: 'M10' },
    mcol: { mat0: '#a8adb2' }
  },
  {
    art: '01915',
    fit: 'iso',
    name: 'Шумоизолирующий элемент для опорной пластины',
    ports: [],
    c: [0, 0, 0],
    meta: { l: 29, w: 29, up: 6, down: 39 }
  }
);

/** Vertices of an OBJ in mm. */
function readVerts(dir) {
  const V = [];
  const f = path.join(dir, 'model.obj');
  const txt = fs.existsSync(f)
    ? fs.readFileSync(f, 'utf8')
    : require('zlib')
        .gunzipSync(fs.readFileSync(f + '.gz'))
        .toString('utf8');
  for (const l of txt.split('\n')) if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
  return V;
}
/** Materials of the MTL: name → Kd. */
function readMtl(file) {
  const out = {};
  let cur = null;
  for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'newmtl') cur = out[a[1]] = [1, 1, 1];
    else if (a[0] === 'Kd' && cur) out[Object.keys(out).pop()] = a.slice(1).map(Number);
  }
  return out;
}
/** Checks the tip of every port of the table against the geometry: the extreme of the vertices on the axis of the port (within 0.4 mm). */
function checkGeometry(t, V) {
  const err = [];
  for (const p of t.ports) {
    if (p.kind === 'thr') continue;
    const R = p.d / 2 + 9;
    let mx = -1e9;
    for (const q of V) {
      const d = [q[0] - p.p[0], q[1] - p.p[1], q[2] - p.p[2]];
      const a = d[0] * p.dir[0] + d[1] * p.dir[1] + d[2] * p.dir[2];
      const r = Math.hypot(d[0] - a * p.dir[0], d[1] - a * p.dir[1], d[2] - a * p.dir[2]);
      if (r < R && a > -30 && a < 30) mx = Math.max(mx, a);
    }
    if (Math.abs(mx) > 0.4)
      err.push(`${t.art} ${p.id}: the extreme of the geometry is ${r2(mx)} mm from the tip of the table`);
  }
  return err;
}
/** The model.json of one article. */
function build(t, dir) {
  const mtl = readMtl(path.join(dir, 'model.mtl'));
  const tag = `Poloplast POLO-KAL NG ${t.art}: ${t.name}`;
  const materials = {};
  for (const [m, kd] of Object.entries(mtl)) {
    const black = kd.every(x => x === 0);
    // the plug and the bodies: RAL 7035; the sealing rings (black in the file) stay black, only the plug has the body in the black material
    materials[m] = {
      tag,
      col:
        (t.mcol && t.mcol[m]) || (black && t.fit !== 'cap' ? SEAL : kd[0] > 0.8 && t.fit !== 'cap' ? '#e9ebeb' : BODY)
    };
  }
  const dn = {};
  for (const p of t.ports) dn[p.id] = p.d;
  return {
    id: 'poloplast-' + t.art,
    section: 'plumbing',
    type: 'sfit',
    brand: 'Poloplast',
    series: 'POLO-KAL NG',
    art: t.art,
    name: t.name,
    default: false,
    source:
      'Poloplast POLO-KAL NG, model of the customer (ImageToStl, mm, Z up); ports and depths measured on the geometry by tools/gen-polokal.js; colour RAL 7035 by the manual',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    ...(t.origin ? { origin: t.origin } : {}),
    materials,
    parts: t.parts || [],
    meta: {
      fit: t.fit,
      dn,
      ...(t.thr && t.fit !== 'clip' ? { thr: t.thr } : {}),
      ...(t.hand ? { hand: t.hand } : {}),
      ...(t.ang ? { ang: t.ang } : {}),
      ...(t.span ? { span: t.span } : {}),
      ...(t.short !== undefined ? { short: t.short } : {}),
      ...(t.ecc ? { ecc: t.ecc, eccDir: [0, 0, 1] } : {}),
      ...(t.len ? { len: t.len, ext: t.ext } : {}),
      ...(t.thr && t.fit === 'clip' ? { thr: t.thr } : {}),
      ...(t.meta || {}),
      c: t.c,
      ...(t.cBy ? { cBy: t.cBy } : {}),
      pipe: t.ports.filter(p => p.kind !== 'thr').map(p => ({ id: p.id, d: p.d, kind: p.kind, stop: p.stop })),
      src: fs.readFileSync(path.join(dir, 'NAME.txt'), 'utf8').split(/\r?\n/)[0].trim()
    },
    ports: t.ports.map(p => ({
      id: p.id,
      s: 'k',
      d: p.d,
      p: p.p,
      dir: p.dir,
      n: p.n,
      ...(p.kind === 'thr' ? { thr: t.thr } : {})
    }))
  };
}
function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  if (args.includes('--list')) return TABLE.forEach(t => console.log(t.art, t.fit.padEnd(7), t.name));
  let changed = 0,
    bad = [];
  for (const t of TABLE) {
    const dir = path.join(BASE, 'poloplast-' + t.art);
    if (!fs.existsSync(path.join(dir, 'model.obj.gz')) && !fs.existsSync(path.join(dir, 'model.obj'))) {
      console.error('missing', dir);
      changed++;
      continue;
    }
    bad.push(...checkGeometry(t, readVerts(dir)));
    const txt = JSON.stringify(build(t, dir), null, 2) + '\n';
    const f = path.join(dir, 'model.json');
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (cur !== txt) {
      changed++;
      if (!check) fs.writeFileSync(f, txt);
    }
  }
  if (bad.length) {
    console.error(bad.join('\n'));
    process.exit(1);
  }
  if (check && changed) {
    console.error('model.json of POLO-KAL NG is out of date: run node tools/gen-polokal.js');
    process.exit(1);
  }
  console.log(check ? 'polokal: up to date' : `polokal: ${TABLE.length} articles, ${changed} written`);
}
if (require.main === module) main();
module.exports = { TABLE, SOCK, SEAT };
