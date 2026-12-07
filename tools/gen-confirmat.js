// Confirmat (a one-piece furniture connecting screw, «евровинт») and its cap for the furniture constructor: models/src/furniture/screw/<id>/ (type `screw`), task fc6.
// Two models are built from the table of sizes below (procedurally; the sources of the numbers are in the comments, what the sources do not say is marked «оценка»):
//   confirmat-7x50 — 7 × 50 mm, flat countersunk head Ø10 with a hexagon socket SW4, smooth neck, coarse thread, blunt end; the socket is a real hexagonal hole in the head;
//   confirmat-cap-12 — the cap over the head (the bill says «Конфирмат 7×50 (+ заглушки)»): a disc Ø12 with a low dome, it lies on the face of the panel.
// Usage:
//   node tools/gen-confirmat.js            write model.obj.gz, model.mtl, model.json of the two models
//   node tools/gen-confirmat.js --check    only compare (and check that every solid is a closed surface); exit 1 when out of date
// Frame (mm): the origin is the axis of the screw in the plane of the face of the panel the head sits in (the top of the head is flush with the face), +Z is the outward
//   normal of that face (the screw goes into the panel at Z < 0, the blunt end is at Z = −L), X / Y across. The cap: the origin is the centre of the disc on the face, +Z outward.
//   Ports: `seat` (axis of the screw, the direction it goes in).
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const G = require('./gen-shelf-ecc.js');
const { lathe, strip, circle, disc } = G;
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'furniture', 'screw');
const TAU = Math.PI * 2;

/** The table of sizes, mm. The source of each number is in the comment. */
const SZ = {
  conf: {
    L: 50, // length from the top of the head — Würth 027612750 (l = 50), Häfele 264.43.160 / 264.43.140
    d: 7, // nominal (thread) diameter and the diameter of the smooth neck — Würth (d = 7, ds = 7), Häfele (7)
    headD: 10, // head Ø — Würth 027612750 (head diameter 10), Häfele 264.43.160 (head 10)
    neck: 10, // the smooth part from the top of the head — Würth (shaft length l1 = 10)
    thread: 40, // thread length — Würth (lg = 40)
    sw: 4, // hexagon socket across flats — Häfele (SW4), Würth (SW4), Hettich
    // below: «оценка по виду», no source states them (the sources give the pilot hole Ø5 and the head Ø10 only)
    headH: 4.0, // head height (a cylindrical rim and a 90° cone down to the neck)
    rim: 2.5, // the cylindrical part of the rim
    sockD: 3.0, // depth of the hexagon socket
    root: 4.6, // core Ø of the thread (a pilot hole of Ø5 takes it)
    pitch: 2.5, // pitch of the coarse thread
    crest: 0.3, // flat of the crest
    tip: 1.9, // radius of the flat end
    tipLen: 1.5 // taper of the end
  },
  cap: { D: 12, h: 1.3, edge: 0.7 } // Ø12 — the lower end of «Ø12–14» of the task; the height is an estimate
};
const MAT = {
  zinc: { tag: 'Конфирмат (сталь, оцинкованный)', col: '#bfc3c8', kd: '0.75 0.76 0.78' },
  cap: { tag: 'Заглушка конфирмата (пластик)', col: '#e8e3da', kd: '0.91 0.89 0.85' }
};

/** The outline of the screw as a chain [[r, z]…] from the blunt end up to the rim of the head (the socket is cut later). */
function chainOf() {
  const c = SZ.conf,
    r = c.d / 2,
    rr = c.root / 2;
  const z0 = -c.L, // the end
    zT = -(c.L - c.thread); // the end of the thread under the neck
  const ch = [
    [c.tip, z0],
    [rr, z0 + c.tipLen]
  ];
  let z = z0 + c.tipLen;
  const n = Math.round((zT - z) / c.pitch),
    pt = (zT - z) / n; // the pitch is fitted so that the thread ends exactly under the neck
  const flank = (pt - c.crest - 0.2) / 2;
  for (let k = 0; k < n; k++) {
    ch.push([rr, z + 0.1], [r, z + 0.1 + flank], [r, z + 0.1 + flank + c.crest], [rr, z + 0.1 + 2 * flank + c.crest]);
    z += pt;
  }
  ch.push([rr, z], [r, z + 0.4]);
  ch.push([r, -c.headH], [c.headD / 2, -c.headH + (c.headD / 2 - r)], [c.headD / 2, -0.3], [c.headD / 2 - 0.3, 0]);
  return ch;
}
/** Hexagon (counter-clockwise) of the socket: across flats `sw`, a vertex at angle 0. */
function hexagon(sw) {
  const R = sw / 2 / Math.cos(Math.PI / 6);
  return [...Array(6)].map((_, k) => [R * Math.cos((k * TAU) / 6), R * Math.sin((k * TAU) / 6)]);
}
/** The screw: outline of revolution, the top face with a hexagonal hole, the walls and the floor of the socket, the flat end. */
function screw() {
  const c = SZ.conf,
    H = hexagon(c.sw),
    ang = H.map(p => Math.atan2(p[1], p[0]));
  const ch = chainOf();
  const top = ch[ch.length - 1];
  const T = [...lathe(ch, 0, TAU, 28, ang), ...disc(c.tip, -c.L, 28, null, ang)];
  const A = H.map(p => [p[0], p[1], 0]),
    F = H.map(p => [p[0], p[1], -c.sockD]);
  T.push(...strip(circle(top[0], top[1], 28, ang), A));
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    T.push([A[i], F[i], F[j]], [A[i], F[j], A[j]]);
    T.push([[0, 0, -c.sockD], F[i], F[j]]);
  }
  return T;
}
/** The cap: a disc on the face with a low dome. */
function cap() {
  const k = SZ.cap,
    R = k.D / 2;
  const ch = [
    [R, 0],
    [R, k.edge],
    [R - 0.4, k.edge + 0.35],
    [R * 0.66, k.h - 0.05],
    [0, k.h]
  ];
  return [...lathe(ch, 0, TAU, 32), ...disc(R, 0, 32)];
}
/** The two models: { id: { sol: [{ mat, part, T }] } }. */
function buildAll() {
  return {
    'confirmat-7x50': { sol: [{ mat: 'zinc', part: 'screw', T: screw() }] },
    'confirmat-cap-12': { sol: [{ mat: 'cap', part: 'cap', T: cap() }] }
  };
}

const SRC =
  'модель построена tools/gen-confirmat.js; размеры — страницы Würth (eshop.wuerth.ee, 027612750: Ø головки 10, d 7, шейка 10, резьба 40, длина 50, SW4), Häfele 264.43.160 / 264.43.140 (SW4, отверстие Ø5), fastenright.com (SW4, отверстие Ø5); процедурная, мм; артикул и производитель не подтверждены; выписка — «База знаний Контур/10 Производители/Häfele/Конфирмат 7×50 — выписка (fc6).md»';
const r2 = x => Math.round(x * 100) / 100;
/** model.json of a model from the table of sizes. */
function jsonOf(id, m) {
  const c = SZ.conf,
    k = SZ.cap;
  const J = {
    id,
    section: 'furniture',
    type: 'screw',
    brand: 'уточнить',
    art: 'уточнить',
    default: id === 'confirmat-7x50',
    source: SRC,
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: {},
    parts: [],
    meta: {},
    ports: []
  };
  for (const mt of [...new Set(m.sol.map(s => s.mat))]) J.materials[mt] = { tag: MAT[mt].tag, col: MAT[mt].col };
  for (const s of m.sol) J.parts.push({ id: s.part, tag: MAT[s.mat].tag, col: MAT[s.mat].col, select: { mat: s.mat } });
  if (id === 'confirmat-7x50') {
    J.series = 'Конфирмат (евровинт) 7×50';
    J.name = 'Конфирмат 7×50, потайная головка, SW4';
    J.meta = {
      kind: 'confirmat',
      pair: 'confirmat-cap-12',
      size: { L: c.L, d: c.d, headD: c.headD, headH: c.headH, neck: c.neck, thread: c.thread, sw: c.sw, socketDepth: c.sockD, root: c.root, pitch: c.pitch },
      // the hole: the bore in the face of the panel the head sits in (a countersink for the head, the neck Ø7 through) and in the end of the other panel (Ø5, the depth)
      drill: { face: { d: c.d, head: c.headD, rim: c.rim, headH: c.headH }, edge: { d: 5, extra: 2 } },
      // what must fit in a bore: the head in the countersink, the neck in Ø7, the root of the thread in Ø5 (the crest of the thread cuts its way in)
      fit: { head: [c.headD, c.headH], neck: [c.d, c.neck], root: [c.root, c.L - c.neck] },
      src: 'Würth 027612750 (eshop.wuerth.ee), Häfele 264.43.160, fastenright.com (confirmat SW4, отверстие Ø5)',
      note: 'Длина 50, d 7, Ø головки 10, шейка 10, резьба 40, SW4 — страницы Würth и Häfele; высота головки 4 (бортик 2,5 + конус 90°), глубина гнезда 3, Ø сердечника 4,6, шаг 2,5, площадка 0,3 и конец Ø3,8 — оценка по виду (источники их не дают). Резьба — кольцами (профиль вращения). Цилиндрическая головка Ø13 (Häfele 264.43.140) не моделируется. Начало — ось на плоскости пласти, головка заподлицо, +Z наружу, винт идёт в −Z.'
    };
    J.ports = [{ id: 'seat', s: '', d: c.d, p: [0, 0, 0], dir: [0, 0, -1], n: 'ось винта в плоскости пласти; винт идёт в −Z' }];
  } else {
    J.series = 'Конфирмат (евровинт) 7×50';
    J.name = 'Заглушка конфирмата Ø12';
    J.meta = {
      kind: 'cap',
      pair: 'confirmat-7x50',
      size: { D: k.D, h: k.h },
      src: 'задание fc6: колпачок Ø12–14',
      note: 'Ø12 — нижний предел «Ø12–14» из задания, высота и купол — оценка; лежит на пласти над головкой, цвет берётся у плиты. Начало — центр на плоскости пласти, +Z наружу.'
    };
    J.ports = [{ id: 'seat', s: '', d: k.D, p: [0, 0, 0], dir: [0, 0, -1], n: 'центр колпачка на пласти' }];
  }
  return J;
}
/** MTL text of a model. */
const mtlOf = m => [...new Set(m.sol.map(s => s.mat))].map(k => `newmtl ${k}\nKd ${MAT[k].kd}\n`).join('\n');

function main() {
  const chk = process.argv.includes('--check');
  const M = buildAll();
  let stale = 0,
    open = 0;
  for (const [id, m] of Object.entries(M)) {
    const dir = path.join(OUT, id);
    const o = G.writeObj(m);
    for (const b of o.bad) (console.log(`${id}: тело ${b.solid} (${b.part}) не замкнуто: ${b.open} рёбер`), open++);
    const files = {
      'model.obj.gz': zlib.gzipSync(o.obj, { level: 9, mtime: 0 }),
      'model.mtl': mtlOf(m),
      'model.json': JSON.stringify(jsonOf(id, m), null, 2) + '\n'
    };
    for (const [f, data] of Object.entries(files)) {
      const p = path.join(dir, f);
      if (chk) {
        let same = fs.existsSync(p);
        if (same) {
          const cur = fs.readFileSync(p);
          same = f.endsWith('.gz') ? zlib.gunzipSync(cur).toString() === o.obj : cur.toString() === data;
        }
        if (!same) (console.log('устарел: ' + p), stale++);
      } else {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(p, data);
      }
    }
    if (!chk) console.log(`${id}: ${o.V.length} вершин, ${(files['model.obj.gz'].length / 1024).toFixed(1)} КБ`);
  }
  if (open) process.exit(1);
  if (chk) {
    if (stale) process.exit(1);
    console.log('gen-confirmat: 2 модели актуальны');
  }
}
if (require.main === module) main();
module.exports = { SZ, buildAll, chainOf, hexagon };
