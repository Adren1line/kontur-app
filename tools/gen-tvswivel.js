#!/usr/bin/env node
// model.json of the swivel TV bracket "Soporte TV Pared / TV Bracket" (models/src/furniture/tvfix/soporte-swivel/): the parts of the chain and the
// kinematics (meta.kin) are found in the geometry of the file, nothing is typed in by hand (the pattern of tools/gen-blum.js splitHinge).
//   node tools/gen-tvswivel.js           write model.json
//   node tools/gen-tvswivel.js --check   compare with the file on disk (quick-check)
//
// The file is a pose of a two-arm bracket: a wall bar, two bars at the wall (arm 1: an upper and a lower strap on the pivot of the wall bar), the second link
// (arm 2: a bent strap between the straps, from the elbow to the head), the head with the plate and its knuckle. Vertical axes are the round ends of the links
// (circles by the vertices of the end discs). The plate is not parallel to the wall bar: its normal is found from the four VESA holes (circles r 5 in the plate).
// After the axes ["-y","x","z"] and the origin the wall plane is y = 0, the wall pivot p0 is x = 0, the centre of the VESA holes is z = 0.
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const G = require('./gen-blum.js');
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'models', 'src', 'furniture', 'tvfix', 'soporte-swivel');
const r2 = G.r2;
const SK = (() => {
  // the kinematics is shared with the program: src/blocks/furniture/swivel-kin.js (pure, only `export` is stripped)
  const src = fs.readFileSync(path.join(ROOT, 'src', 'blocks', 'furniture', 'swivel-kin.js'), 'utf8').replace(/^export /gm, '');
  return new Function(src + '\nreturn { swSolve, swMap, swShape, swHits, swPolyHit };')();
})();

/** Convex hull of 2D points (counter-clockwise, monotone chain). */
function hull(P) {
  const p = P.map(a => a.slice(0, 2)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up = [];
  for (const q of p.slice().reverse()) {
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Reads the OBJ of the folder and builds the whole model.json (parts, meta.kin with the pivots, the plate, the shapes and the limits). */
function build() {
  const o = G.readObj(path.join(DIR, 'model.obj.gz'));
  const C = {}; // 'mat0:3' → component
  for (const m of G.mats(o)) {
    const sub = { V: o.V, F: o.F.filter(f => f.m === m) };
    G.bakerComps(sub).forEach((c, i) => {
      const P = [];
      for (const k of c.fi) for (const j of sub.F[k].ix) P.push(o.V[j]);
      C[m + ':' + i] = { m, i, lo: c.lo, hi: c.hi, c: c.lo.map((l, k) => (l + c.hi[k]) / 2), V: P };
    });
  }
  const need = (cond, msg) => {
    if (!cond) throw new Error('soporte-swivel: ' + msg);
  };
  need(G.mats(o).join() === 'mat0,mat1,mat2,mat3,mat4', 'materials');
  const m0 = Object.values(C).filter(c => c.m === 'mat0'),
    m1 = Object.values(C).filter(c => c.m === 'mat1');
  need(m0.length === 14 && m1.length === 14, 'components: ' + m0.length + '/' + m1.length);
  // --- roles of the parts of mat0 (big ones by the size and the place)
  const wall = m0.filter(c => c.hi[2] - c.lo[2] > 250 && c.hi[0] - c.lo[0] < 30);
  need(wall.length === 1, 'wall bar');
  const W = wall[0];
  const head = m0.filter(c => c.c[1] < -1); // behind the line of the head pivot (the plate and its knuckle): y of the file below the pivot
  const plate = head.filter(c => c.hi[0] - c.lo[0] > 150);
  need(plate.length === 1 && head.length === 2, 'head: ' + head.length);
  const knuckle = head.find(c => c !== plate[0]);
  const bars = m0.filter(c => c !== W && c.hi[0] - c.lo[0] > 200 && c.hi[1] - c.lo[1] < 25);
  need(bars.length === 2, 'two straps of the arm 1');
  const a2 = m0.filter(c => c.hi[1] - c.lo[1] > 100 && c.hi[0] - c.lo[0] < 60 && !head.includes(c) && c !== W);
  need(a2.length === 1, 'arm 2');
  const A2 = a2[0];
  const rest0 = m0.filter(c => ![W, ...head, ...bars, A2].includes(c));
  // discs and pin barrels: by the place — at the wall pivot or at the elbow or at the head pivot
  const xw = W.lo[0];
  // --- circles of the pivots (vertices of the round ends)
  const disc = c => {
    const P = c.V.map(v => [v[0], v[1]]);
    return G.circleFit(P);
  };
  const atWall = rest0.filter(c => c.c[0] < xw + 30), // end discs of the straps at the wall pivot
    atElbow = rest0.filter(c => c.c[0] > xw + 200 && c.c[1] > 100),
    atHead = rest0.filter(c => c.c[0] > xw + 200 && c.c[1] < 100);
  need(atWall.length === 4 && atElbow.length === 2 && atHead.length === 2, 'discs: ' + [atWall, atElbow, atHead].map(a => a.length));
  const c0 = disc(atWall[0]),
    c1 = disc(atElbow[0]),
    c2 = disc(atHead[0]);
  need(c0 && c1 && c2 && [c0, c1, c2].every(c => c[2] > 9 && c[2] < 11), 'pivot circles');
  // --- the plate: four VESA holes (circles r 5 on the vertices of the plate) → the normal of the plate and the pivot offsets
  const P2d = new Map();
  for (const v of plate[0].V) P2d.set(v[0].toFixed(2) + ',' + v[2].toFixed(2), [v[0], v[2], v[1]]);
  const pts = [...P2d.values()];
  const cs = G.endCircles(pts.map(p => [p[0], p[1]]), 14, 4.2, 5.8, 0.3, 8, 6).filter(c => c[2] > 4.7 && c[2] < 5.3);
  const ears = cs.filter(c => Math.abs(c[1] - 201.3) < 3 || Math.abs(c[1] - 401.35) < 3).filter(c => c[0] < 1800 || c[0] > 1940);
  need(ears.length === 4, 'four holes of the ears: ' + ears.length);
  const hy = c => Math.min(...pts.filter(p => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - c[2]) < 0.3).map(p => p[2])); // front face of the plate at the hole
  const H = ears.map(c => ({ x: c[0], z: c[1], y: hy(c) })).sort((a, b) => a.x - b.x);
  const Lh = H.slice(0, 2),
    Rh = H.slice(2);
  const mean = (a, k) => a.reduce((s, h) => s + h[k], 0) / a.length;
  // conversion of the file to the frame of the model: x = −Y + Y0, y = X − Xw, z = Z − Zc
  const Y0 = c0[1],
    Zc = (mean(H, 'z') * 1000) / 1000;
  const cv = (X, Y, Z) => [r2(-(Y - Y0)), r2(X - xw), r2(Z - Zc)];
  const O = H.map(h => cv(h.x, h.y, h.z)); // the holes (front face) in the frame of the model
  const dx = mean(Rh.map(h => ({ v: h.x })), 'v') - mean(Lh.map(h => ({ v: h.x })), 'v');
  const dy = mean(Rh.map(h => ({ v: h.y })), 'v') - mean(Lh.map(h => ({ v: h.y })), 'v');
  // the tangent of the plate in the frame of the model: file +X → model +y, file +Y → model −x: the vector (dx, dy) of the file is (−dy, dx)
  const tg = [-dy, dx],
    tl = Math.hypot(tg[0], tg[1]);
  let t = [tg[0] / tl, tg[1] / tl];
  // the normal looks away from the wall bar (to the TV): n = t turned clockwise by 90°
  const n = [t[1], -t[0]];
  need(n[0] > 0.9, 'the screen of the model looks along the wall: ' + n);
  const nu = Math.atan2(n[1], n[0]);
  const t2 = [-n[1], n[0]]; // n turned counter-clockwise: the tangent used by the program
  const p0 = cv(c0[0], c0[1], 0).slice(0, 2),
    p1 = cv(c1[0], c1[1], 0).slice(0, 2),
    p2 = cv(c2[0], c2[1], 0).slice(0, 2);
  const mid = [mean(O.map(a => ({ v: a[0] })), 'v'), mean(O.map(a => ({ v: a[1] })), 'v')]; // centre of the four holes on the front face
  const dN = (mid[0] - p2[0]) * n[0] + (mid[1] - p2[1]) * n[1],
    dT = (mid[0] - p2[0]) * t2[0] + (mid[1] - p2[1]) * t2[1];
  // VESA of the holes: the distances in the plane of the plate (along the tangent and in height)
  const hx = Math.hypot(Rh[0].x - Lh[0].x, Rh[0].y - Lh[0].y),
    hz = Math.abs(H[0].z - H[1].z) > 50 ? Math.abs(H[0].z - H[1].z) : Math.abs(Lh[0].z - Lh[1].z);
  const zr = c => [Math.min(...c.map(a => a.lo[2])) - Zc, Math.max(...c.map(a => a.hi[2])) - Zc];
  const zrange = c => [r2(zr(c)[0]), r2(zr(c)[1])];
  const shape = (cs_, zz) => {
    const P = [];
    for (const c of cs_) for (const v of c.V) P.push(cv(v[0], v[1], v[2]));
    return { poly: hull(P).map(p => [r2(p[0]), r2(p[1])]), z: zz || [zrange(cs_)] };
  };
  // arm 1: the two straps with their discs and the washers of the pins; arm 2: its strap with the discs at the elbow and the barrels at the head
  const m1at = (cond) => m1.filter(cond);
  const parts = [
    { id: 'wall', tag: 'Кронштейн поворотный: настенная планка', select: { mat: 'mat0', comp: [W.i] } },
    { id: 'head', tag: 'Кронштейн поворотный: головка с пластиной VESA', select: { mat: 'mat0', comp: head.map(c => c.i).sort((a, b) => a - b) } },
    { id: 'arm1', tag: 'Кронштейн поворотный: плечо 1', select: { mat: 'mat0', comp: [...bars, ...atWall].map(c => c.i).sort((a, b) => a - b) } },
    { id: 'arm2', tag: 'Кронштейн поворотный: плечо 2', select: { mat: 'mat0', comp: [A2, ...atElbow, ...atHead].map(c => c.i).sort((a, b) => a - b) } }
  ];
  // mat1 (pins, washers, rivets): by the pivot they sit on; the heads of the pins on the outside of the straps go with the arm 1 / the arm 2, the wall pin caps with the wall bar
  const w1 = m1at(c => c.c[0] < xw + 30 && c.hi[0] - c.lo[0] < 15); // caps of the pin of the wall bar (13 mm), the washers on the straps are 20 mm
  const w1ids = w1.map(c => c.i);
  const rest1 = m1.filter(c => !w1ids.includes(c.i));
  const e1 = rest1.filter(c => c.c[0] > xw + 200 && c.c[1] > 100); // elbow: washers (touch the arm 2 strap) and the rivet heads
  const h1 = rest1.filter(c => c.c[0] > xw + 200 && c.c[1] < 100); // head pivot
  const wl = rest1.filter(c => c.c[0] < xw + 30); // washers at the wall pivot: they sit on the straps
  need(e1.length === 4 && h1.length === 4 && wl.length === 4 && w1.length === 2, 'mat1 groups: ' + [w1.length, e1.length, h1.length, wl.length]);
  const rivet = e1.filter(c => c.hi[2] - c.lo[2] > 3.5); // rivet heads at the elbow (4 mm)
  const wash = e1.filter(c => c.hi[2] - c.lo[2] <= 3.5); // washers at the elbow, they ride with the arm 2
  parts.push(
    { id: 'wallPin', tag: 'Кронштейн поворотный: настенная планка', select: { mat: 'mat1', comp: w1ids.sort((a, b) => a - b) } },
    { id: 'arm1Pin', tag: 'Кронштейн поворотный: плечо 1', select: { mat: 'mat1', comp: [...wl, ...rivet].map(c => c.i).sort((a, b) => a - b) } },
    { id: 'arm2Pin', tag: 'Кронштейн поворотный: плечо 2', select: { mat: 'mat1', comp: [...wash, ...h1].map(c => c.i).sort((a, b) => a - b) } },
    // the stickers (mat2…mat4: the printed label, a texture the baker does not carry) are not built
    { id: 'label', drop: true, select: { mat: ['mat2', 'mat3', 'mat4'] } }
  );
  need(rivet.length === 2 && wash.length === 2, 'elbow pins');
  const shapes = {
    wall: shape([W]),
    arm1: shape(bars.concat(atWall), bars.map(c => zrange([c])).sort((a, b) => a[0] - b[0])),
    arm2: shape([A2, ...atElbow, ...atHead]),
    plate: shape(plate),
    knuckle: shape([knuckle])
  };
  const L1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]),
    L2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
  const kin = {
    type: 'swivel2',
    axis: 'z',
    pins: [
      { id: 'p0', on: 'wall', link: 'arm1', p: p0.map(r2), r: r2(c0[2]), z: zrange(bars) },
      { id: 'p1', on: 'arm1', link: 'arm2', p: p1.map(r2), r: r2(c1[2]), z: zrange(bars) },
      { id: 'p2', on: 'arm2', link: 'head', p: p2.map(r2), r: r2(c2[2]), z: zrange([A2, knuckle]) }
    ],
    len: { arm1: r2(L1), arm2: r2(L2) },
    elbow: cross < 0 ? 1 : -1,
    head: {
      nu: r2((nu * 180) / Math.PI) / 1,
      dN: r2(dN),
      dT: r2(dT),
      vesa: [Math.round(hx), Math.round(hz)],
      vesaNote: 'четыре отверстия Ø10 в «ушах» пластины (круги по вершинам): расстояния в плоскости пластины ' + r2(hx) + ' × ' + r2(hz) + ' мм; в центре пластины есть и меньшие группы отверстий, шаг которых по файлу не определён однозначно (114 × 100 и 177 × 178 мм), в записи не используются'
    },
    parts: { wall: ['wall', 'wallPin'], arm1: ['arm1', 'arm1Pin'], arm2: ['arm2', 'arm2Pin'], head: ['head'] },
    shapes,
    note: 'оси — вертикальные цилиндры (круглые концы звеньев, окружности по вершинам); p0 на планке, p1 локоть, p2 головка; длины плеч — расстояния между осями файла; nu — угол нормали пластины (куда смотрит экран) в положении файла, dN и dT — смещение центра отверстий VESA от оси p2 вдоль нормали и вдоль касательной; shapes — выпуклые контуры частей в плане для проверки пересечений; limits — пределы из пересечений контуров (tools/gen-tvswivel.js)'
  };
  kin.head.nu = Math.round(((nu * 180) / Math.PI) * 100) / 100;
  // --- limits from the geometry: the reach (the distance wall pivot → head pivot) and the turn of the head against the arm 2
  const P0 = kin.pins[0].p;
  const free = d => {
    const pose = SK.swSolve(kin, [P0[0], P0[1] + d], Math.PI / 2);
    return pose && SK.swHits(kin, pose).length === 0;
  };
  const dMax = L1 + L2;
  let dMin = dMax;
  for (let d = dMax - 0.01; d > Math.abs(L1 - L2); d -= 0.25) {
    if (!free(d)) break;
    dMin = d;
  }
  // the head turned against the arm 2: only the pair arm2~plate depends on it
  const dm = (dMin + dMax) / 2;
  const relFree = nuA => {
    const pose = SK.swSolve(kin, [P0[0], P0[1] + dm], nuA);
    return pose && !SK.swHits(kin, pose).includes('arm2~plate');
  };
  const pm = SK.swSolve(kin, [P0[0], P0[1] + dm], Math.PI / 2);
  const th2 = Math.atan2(pm.P[2][1] - pm.P[1][1], pm.P[2][0] - pm.P[1][0]);
  const rho0 = Math.PI / 2 - th2;
  let lo = 0,
    hi = 0;
  while (lo > -Math.PI && relFree(th2 + rho0 + lo - 0.5 * (Math.PI / 180))) lo -= 0.5 * (Math.PI / 180);
  while (hi < Math.PI && relFree(th2 + rho0 + hi + 0.5 * (Math.PI / 180))) hi += 0.5 * (Math.PI / 180);
  kin.limits = {
    dMin: r2(dMin),
    dMax: r2(dMax),
    rel: [r2(((rho0 + lo) * 180) / Math.PI), r2(((rho0 + hi) * 180) / Math.PI)],
    note: 'dMin — наименьшее расстояние от оси планки до оси головки, при котором части не пересекаются в плане и по высоте и не выходят за стену (головка смотрит в комнату, ось головки напротив оси планки); dMax — сумма плеч; rel — предел угла пластины к плечу 2 (от нормали пластины к направлению плеча 2), по пересечению пластины и плеча'
  };
  const bb = G.bbox(o.V);
  const J = {
    id: 'soporte-swivel',
    section: 'furniture',
    type: 'tvfix',
    brand: '—',
    series: 'Поворотно-выдвижной',
    art: 'уточнить',
    name: 'Кронштейн для ТВ настенный поворотно-выдвижной «Soporte TV Pared / TV Bracket»',
    default: false,
    source:
      'customer OBJ «Soporte TV Pared  TV Bracket» (ImageToStl OBJ), mm, Z up; the file is one pose of the bracket: the wall bar at X = ' +
      r2(xw) +
      ' (the wall plane), the room towards +X, the screen looks to −Y; brand and article are not in the name of the folder; the stickers (mat2…mat4, texture) are not built',
    units: 'mm',
    axes: ['-y', 'x', 'z'],
    origin: [r2(xw), r2(Y0), r2(Zc)],
    materials: { mat0: { tag: 'Кронштейн поворотный' }, mat1: { tag: 'Кронштейн поворотный' }, mat2: { tag: 'Кронштейн поворотный' }, mat3: { tag: 'Кронштейн поворотный' }, mat4: { tag: 'Кронштейн поворотный' } },
    parts,
    meta: {
      kind: 'tvfix',
      form: 'swivel',
      size: [r2(bb.hi[0] - bb.lo[0]), r2(bb.hi[1] - bb.lo[1]), r2(bb.hi[2] - bb.lo[2])],
      plate: { w: r2(plate[0].hi[0] - plate[0].lo[0]), h: r2(plate[0].hi[2] - plate[0].lo[2]) },
      vesaMax: kin.head.vesa,
      kin
    },
    ports: []
  };
  return J;
}

/** Writes model.json or, with --check, compares it with the file (exit 1 when it is out of date). */
function main() {
  const txt = JSON.stringify(build(), null, 2) + '\n';
  const p = path.join(DIR, 'model.json');
  if (process.argv[2] === '--check') {
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== txt) {
      console.log('устарел: ' + p);
      process.exit(1);
    }
    return console.log('gen-tvswivel: модель актуальна');
  }
  fs.writeFileSync(p, txt);
  console.log('gen-tvswivel: записано ' + p);
}
main();
void zlib;
