// Cuts the file of the owner «Конвекторы Aquilo FMK 18» (12 in-floor convectors in a row, all 1000 mm long) into models/src/heating/conv/aquilo-fmk-<W>x<H>/:
// one folder per convector (model.obj.gz, model.mtl, NAME.txt, model.json). Everything is measured on the geometry: the width and the height,
// the openings of the end wall, the stubs, the free span of the trough that may be stretched (`cut`), the module of the grille (one slat is kept,
// the generator repeats it with the measured pitch). Nothing from the archive is executed: the file is read as data.
// Usage: node tools/gen-aquilo-fmk.js [--src <file.obj>] [--check]   (--check: the folders are up to date; needs the source file)
// Parts of the model: `body` (trough, flange rim, end wall with the openings, stubs; material mat0) and `bar` (one slat of the grille; mat1).
// docs/MODELS.md, card «Внутрипольный конвектор Aquilo FMK».
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const DEF_SRC = '/home/claude/inbox-models/pack-0a1e/Конвекторы Aquilo FMK 18/Конвекторы Aquilo FMK 18.obj';
const OUT = path.join(__dirname, '..', 'models', 'src', 'heating', 'conv');

/** Reads an OBJ: { V: [[x, y, z]], F: [[vertex index]] } (one material in the file). */
function readObj(file) {
  const V = [],
    F = [];
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('f ')) F.push(l.split(/\s+/).slice(1).filter(Boolean).map(t => parseInt(t, 10) - 1));
  }
  return { V, F };
}
/** Connected pieces of the faces (welded by 0.001 mm): [{ faces, b: [x0, x1, y0, y1, z0, z1] }]. */
function pieces({ V, F }) {
  const par = V.map((_, i) => i);
  const fd = a => {
    while (par[a] !== a) a = par[a] = par[par[a]];
    return a;
  };
  const km = new Map();
  V.forEach((v, i) => {
    const k = v.map(c => Math.round(c * 1e3)).join();
    if (km.has(k)) par[fd(i)] = fd(km.get(k));
    else km.set(k, i);
  });
  for (const f of F) for (let i = 1; i < f.length; i++) par[fd(f[i])] = fd(f[0]);
  const g = new Map();
  for (const f of F) {
    const r = fd(f[0]);
    if (!g.has(r)) g.set(r, { faces: [], b: [1e9, -1e9, 1e9, -1e9, 1e9, -1e9] });
    const c = g.get(r);
    c.faces.push(f);
    for (const i of f) for (let k = 0; k < 3; k++) (c.b[2 * k] = Math.min(c.b[2 * k], V[i][k])), (c.b[2 * k + 1] = Math.max(c.b[2 * k + 1], V[i][k]));
  }
  return [...g.values()];
}
/** Openings of the end wall (x > 990): rays along x over the grid 1 mm, the unlit cells are clustered; returns [{ y, z, d }] (y from the edge of the flange). */
function endHoles(V, faces, y0, W, H) {
  const T = [];
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) T.push([f[0], f[i], f[i + 1]].map(i => V[i]));
  const near = T.filter(p => p.some(q => q[0] > 985));
  const lit = (p, y, z) => {
    const [ay, az] = [p[0][1], p[0][2]],
      [by, bz] = [p[1][1], p[1][2]],
      [cy, cz] = [p[2][1], p[2][2]];
    const d = (bz - cz) * (ay - cy) + (cy - by) * (az - cz);
    if (Math.abs(d) < 1e-9) return false;
    const l1 = ((bz - cz) * (y - cy) + (cy - by) * (z - cz)) / d,
      l2 = ((cz - az) * (y - cy) + (ay - cy) * (z - cz)) / d,
      l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) return false;
    return l1 * p[0][0] + l2 * p[1][0] + l3 * p[2][0] > 990;
  };
  const cells = [];
  for (let y = 22; y < W - 22; y++)
    for (let z = 2; z < H - 22; z++) if (!near.some(p => lit(p, y0 + y + 0.013, z + 0.013))) cells.push([y, z]);
  const cl = [];
  for (const c of cells) {
    const k = cl.find(k => k.some(d => Math.abs(d[0] - c[0]) <= 1.5 && Math.abs(d[1] - c[1]) <= 1.5));
    if (k) k.push(c);
    else cl.push([c]);
  }
  return cl
    .map(k => {
      const ys = k.map(c => c[0]),
        zs = k.map(c => c[1]);
      return {
        y: (Math.min(...ys) + Math.max(...ys)) / 2 + 0.5,
        z: (Math.min(...zs) + Math.max(...zs)) / 2 + 0.5,
        d: Math.max(Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs)) + 1
      };
    })
    .filter(h => h.d >= 20)
    .sort((a, b) => a.y - b.y);
}
/** Splits the file into convectors: [{ W, H, len, body: faces, bar: faces, holes, meta }], with the y of the vertices counted from the edge of the flange. */
function cut(src) {
  const O = readObj(src);
  const P = pieces(O);
  const big = P.filter(p => p.faces.length >= 600).sort((a, b) => a.b[2] - b.b[2]);
  const rest = P.filter(p => p.faces.length < 600);
  return big.map(g => {
    const [, x1, y0, y1, , z1] = g.b;
    const W = Math.round(y1 - y0),
      H = Math.round(z1);
    const mine = rest.filter(p => p.b[2] >= y0 - 0.5 && p.b[3] <= y1 + 0.5);
    // slats of the grille: boxes of 12 faces in the top 20 mm; the rest of the small pieces — the heat exchanger (a box of 12 faces) and two stubs
    const isBar = p => p.faces.length === 12 && p.b[4] >= H - 25;
    const bars = mine.filter(isBar).sort((a, b) => a.b[0] - b.b[0]);
    const stubs = mine.filter(p => p.faces.length > 12);
    const exch = mine.filter(p => p.faces.length === 12 && !isBar(p));
    if (bars.length < 3 || stubs.length !== 2 || exch.length !== 1)
      throw new Error(`convector ${W}x${H}: ${bars.length} slats, ${stubs.length} stubs, ${exch.length} exchangers`);
    const pitch = bars[1].b[0] - bars[0].b[0];
    for (let i = 1; i < bars.length; i++)
      if (Math.abs(bars[i].b[0] - bars[i - 1].b[0] - pitch) > 0.01) throw new Error(`convector ${W}x${H}: the pitch of the slats is not constant (${i}: ${bars[i].b[0]} / ${bars[i - 1].b[0]})`);
    const xs = [...new Set([...g.faces, ...stubs.flatMap(s => s.faces), ...exch[0].faces].flat().map(i => Math.round(O.V[i][0] * 100) / 100))].sort((a, b) => a - b);
    let gap = [0, 0];
    for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap[1] - gap[0]) gap = [xs[i - 1], xs[i]];
    const holes = endHoles(O.V, g.faces, y0, W, H);
    if (holes.length !== 2) throw new Error(`convector ${W}x${H}: ${holes.length} openings in the end wall`);
    const sb = stubs[0].b;
    const r = v => Math.round(v * 2) / 2;
    const meta = {
      w: W,
      h: H,
      len: Math.round(x1),
      cut: Math.round((gap[0] + gap[1]) / 2),
      free: gap.map(Math.round),
      holes: holes.map(h => ({ y: r(h.y), z: r(h.z), d: Math.round(h.d) })),
      yr: [r(holes[0].y - holes[0].d / 2 - 5), r(holes[1].y + holes[1].d / 2 + 5)],
      zr: r(Math.min(...holes.map(h => h.z - h.d / 2)) - 5),
      exch: { x: [Math.round(exch[0].b[0]), Math.round(exch[0].b[1])], y: [r(exch[0].b[2] - y0), r(exch[0].b[3] - y0)], z: [r(exch[0].b[4]), r(exch[0].b[5])] },
      stub: { x: [Math.round(sb[0]), Math.round(sb[1])], d: Math.round(sb[3] - sb[2]), z: r((sb[4] + sb[5]) / 2) },
      bar: {
        x0: r(bars[0].b[0]),
        w: Math.round((bars[0].b[1] - bars[0].b[0]) * 100) / 100,
        pitch: Math.round(pitch * 100) / 100,
        n: bars.length,
        rm: Math.round(x1 - bars[bars.length - 1].b[1]),
        y0: Math.round((bars[0].b[2] - y0) * 10) / 10,
        y1: Math.round((bars[0].b[3] - y0) * 10) / 10,
        z0: Math.round(bars[0].b[4]),
        z1: Math.round(bars[0].b[5])
      },
      thread: 'G½″ внутренняя (каталог Purmo Aquilo, 09.2017)'
    };
    return { W, H, y0, V: O.V, body: [...g.faces, ...stubs.flatMap(s => s.faces), ...exch[0].faces], bar: bars[0].faces, meta };
  });
}
/** Text of a model.obj of one convector: the body in mat0, the first slat in mat1, y counted from the edge of the flange. */
function objText(c) {
  const map = new Map(),
    vs = [];
  const idx = i => {
    if (!map.has(i)) {
      map.set(i, vs.length + 1);
      const v = c.V[i];
      vs.push(`v ${r3(v[0])} ${r3(v[1] - c.y0)} ${r3(v[2])}`);
    }
    return map.get(i);
  };
  const out = ['mtllib model.mtl', 'o convector', 'usemtl mat0'];
  const fb = c.body.map(f => 'f ' + f.map(idx).join(' '));
  const fr = c.bar.map(f => 'f ' + f.map(idx).join(' '));
  return [out[0], out[1], ...vs, out[2], ...fb, 'usemtl mat1', ...fr].join('\n') + '\n';
}
const r3 = x => String(Math.round(x * 1000) / 1000);
/** model.json of one convector. */
function jsonOf(c) {
  const m = c.meta;
  const id = `aquilo-fmk-${m.w}x${m.h}`;
  return {
    id,
    section: 'heating',
    type: 'conv',
    brand: 'Aquilo',
    series: 'FMK',
    art: 'уточнить',
    name: `Внутрипольный конвектор Aquilo FMK ${m.w / 10}, ширина ${m.w}, высота ${m.h}, длина ${m.len} мм`,
    default: false,
    source: 'файл владельца «Конвекторы Aquilo FMK 18» (OBJ из ImageToStl, мм, Z вверх); размеры и отверстия сняты с геометрии (tools/gen-aquilo-fmk.js), ряд размеров и подключение — каталог Purmo Aquilo 09.2017',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: { mat0: { tag: 'Конвектор Aquilo FMK' }, mat1: { tag: 'Решётка конвектора' } },
    parts: [{ id: 'bar', tag: 'Решётка конвектора', select: { mat: 'mat1' } }],
    ports: [],
    meta: m
  };
}
function main() {
  const args = process.argv.slice(2);
  const src = args.includes('--src') ? args[args.indexOf('--src') + 1] : DEF_SRC;
  if (!fs.existsSync(src)) {
    console.error('нет файла-источника: ' + src);
    process.exit(args.includes('--check') ? 0 : 1);
  }
  const mtlSrc = src.replace(/\.obj$/, '.mtl');
  const mtl = fs.readFileSync(mtlSrc, 'utf8').replace(/\r/g, '');
  const want = [];
  for (const c of cut(src)) {
    const J = jsonOf(c);
    want.push({ id: J.id, dir: path.join(OUT, J.id), json: JSON.stringify(J, null, 2) + '\n', obj: objText(c), mtl, name: J.name + '\n' });
  }
  let bad = 0;
  for (const w of want) {
    const f = n => path.join(w.dir, n);
    if (args.includes('--check')) {
      const same =
        fs.existsSync(f('model.json')) &&
        fs.readFileSync(f('model.json'), 'utf8') === w.json &&
        fs.existsSync(f('model.obj.gz')) &&
        zlib.gunzipSync(fs.readFileSync(f('model.obj.gz'))).toString('utf8') === w.obj;
      if (!same) (bad++, console.error(w.id + ': устарел'));
      continue;
    }
    fs.mkdirSync(w.dir, { recursive: true });
    fs.writeFileSync(f('model.json'), w.json);
    fs.writeFileSync(f('model.obj.gz'), zlib.gzipSync(Buffer.from(w.obj), { level: 9 }));
    fs.writeFileSync(f('model.mtl'), w.mtl);
    fs.writeFileSync(f('NAME.txt'), w.name);
    console.log(w.id, JSON.stringify(JSON.parse(w.json).meta.holes), 'cut', JSON.parse(w.json).meta.cut);
  }
  if (bad) process.exit(1);
}
main();
