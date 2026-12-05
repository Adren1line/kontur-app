// ClosetMaid clothes rod and its end flanges for the furniture generator: models/src/furniture/{profile,holder}/closetmaid-rod*/.
// Source: the owner's file «ClosetMaid - MasterSuite Standard 8x8 Walk-In - Drawer Tower.obj» (a whole walk-in closet, METRES, Z up). Only a rod
// is taken from it: a connected part ≈ 759 mm long, a tube with a flange disc at each end; everything else (panels, drawers, pulls) is not taken.
// The rod is cut by geometry into two pieces: the tube (the section is extruded by profileExtrude on any length) and the flange (an ordinary model,
// the seat is the plane of its back face against the side panel and the axis of the rod through its centre).
// Usage:
//   node tools/gen-closet.js --import <file.obj>   writes the sources (model.obj.gz, model.mtl, NAME.txt) of the two models
//   node tools/gen-closet.js [--check]             writes model.json of both (--check: only compares)
// Frames (mm):
//   profile: the bar runs along Z (axis z), the section (a circle) lies in X–Y with the centre at (0, 0); the stub is 100 mm long;
//   holder: origin = the centre of the back face of the flange (the face against the panel), +X goes along the rod into the interior,
//     Y across the rod, Z up (the rod axis passes through the origin).
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'furniture');
const IDP = 'closetmaid-rod',
  IDH = 'closetmaid-rod-holder';
const r2 = x => Math.round(x * 100) / 100;

/** Reads an OBJ in metres into mm: { V, F: [{ ix }] }. */
function readObj(txt, k = 1000) {
  const V = [],
    F = [];
  for (const l of txt.split(/\r?\n/)) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(x => +x * k));
    else if (l.startsWith('f ')) F.push({ ix: l.split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1) });
  }
  return { V, F };
}
/** Connected parts (vertices welded by 0.05 mm): [{ fi, lo, hi }]. */
function components(o) {
  const key = v => v.map(x => Math.round(x / 0.05)).join();
  const wid = new Map(),
    par = [];
  const id = i => {
    const k = key(o.V[i]);
    if (!wid.has(k)) (wid.set(k, par.length), par.push(par.length));
    return wid.get(k);
  };
  const find = x => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  const w = o.F.map(f => f.ix.map(id));
  for (const q of w) for (const a of q) par[find(a)] = find(q[0]);
  const g = new Map();
  o.F.forEach((f, i) => {
    const r = find(w[i][0]);
    if (!g.has(r)) g.set(r, { fi: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    const c = g.get(r);
    c.fi.push(i);
    for (const j of f.ix) for (let k = 0; k < 3; k++) ((c.lo[k] = Math.min(c.lo[k], o.V[j][k])), (c.hi[k] = Math.max(c.hi[k], o.V[j][k])));
  });
  return [...g.values()];
}
/**
 * The rod of the file: the first connected part that is a round bar along Y 600…900 mm long, ≤ 52 mm across, with a flange wider than the tube at both ends
 * (found by shape, not by index). Returns { o, fi, y0, y1, cx, cz, rTube, rFlange, tFlange } (y0 / y1 — the outer faces of the flanges).
 */
function findRod(o) {
  for (const c of components(o)) {
    const d = c.hi.map((h, k) => h - c.lo[k]);
    if (!(d[1] > 600 && d[1] < 900 && d[0] < 52 && d[2] < 52 && Math.abs(d[0] - d[2]) < 0.2)) continue;
    const P = [...new Set(c.fi.flatMap(i => o.F[i].ix))].map(i => o.V[i]);
    const cx = (c.lo[0] + c.hi[0]) / 2,
      cz = (c.lo[2] + c.hi[2]) / 2;
    const rr = p => Math.hypot(p[0] - cx, p[2] - cz);
    const rs = [...new Set(P.map(p => r2(rr(p))))].sort((a, b) => a - b);
    if (rs.length !== 2) continue; // tube + flange only
    const ys = [...new Set(P.map(p => r2(p[1])))].sort((a, b) => a - b);
    if (ys.length !== 4) continue;
    return { o, fi: c.fi, y0: ys[0], y1: ys[3], yi0: ys[1], yi1: ys[2], cx, cz, rTube: rs[0], rFlange: rs[1], tFlange: r2(ys[1] - ys[0]) };
  }
  throw new Error('штанга не найдена в файле');
}
/** OBJ text of a model: V — vertices, T — triangles (indices from 0). */
const objText = (V, T) => ['mtllib model.mtl', 'usemtl rod', ...V.map(v => 'v ' + v.map(x => +x.toFixed(4)).join(' ')), ...T.map(t => 'f ' + t.map(i => i + 1).join(' '))].join('\n') + '\n';
const MTL = 'newmtl rod\nKd 0.78 0.8 0.82\n';
function put(dir, obj, name) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'model.obj.gz'), zlib.gzipSync(obj, { level: 9 }));
  fs.writeFileSync(path.join(dir, 'model.mtl'), MTL);
  fs.writeFileSync(path.join(dir, 'NAME.txt'), name + '\n');
}
/** Writes the sources of both models from the file. */
function importFile(file) {
  const R = findRod(readObj(fs.readFileSync(file, 'utf8')));
  const { o } = R;
  const verts = [...new Set(R.fi.flatMap(i => o.F[i].ix))].map(i => o.V[i]);
  // --- the tube: the ring of the tube at the inner face of the flange (sorted by angle), a stub of 100 mm along Z, caps at both ends
  const ring = verts
    .filter(p => Math.abs(p[1] - R.yi0) < 0.06 && Math.abs(Math.hypot(p[0] - R.cx, p[2] - R.cz) - R.rTube) < 0.05)
    .map(p => [p[0] - R.cx, -(p[2] - R.cz)])
    .map(([x, y]) => ({ x, y, a: Math.atan2(y, x) }))
    .sort((a, b) => a.a - b.a);
  const n = ring.length;
  const V = [...ring.map(p => [p.x, p.y, 0]), ...ring.map(p => [p.x, p.y, 100])];
  const T = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    T.push([i, j, n + j], [i, n + j, n + i]); // sides, outward
    if (i > 0 && i < n - 1) (T.push([0, j, i]), T.push([n, n + i, n + j])); // caps: the near one looks to −Z, the far one to +Z
  }
  put(path.join(OUT, 'profile', IDP), objText(V, T), 'Штанга для одежды (труба) из модели ClosetMaid MasterSuite');
  // --- the flange at the start of the rod: faces whose vertices all lie at y ≤ the inner face of the flange; the frame of the holder
  const keep = R.fi.filter(i => o.F[i].ix.every(j => o.V[j][1] <= R.yi0 + 0.06));
  const map = new Map(),
    HV = [],
    HT = [];
  for (const i of keep) {
    const t = o.F[i].ix.map(j => {
      if (!map.has(j)) {
        const p = o.V[j];
        map.set(j, HV.length);
        HV.push([p[1] - R.y0, -(p[0] - R.cx), p[2] - R.cz]); // X into the interior, Y across, Z up (rotation about Z by −90°: the winding is kept)
      }
      return map.get(j);
    });
    for (let k = 1; k + 1 < t.length; k++) HT.push([t[0], t[k], t[k + 1]]);
  }
  put(path.join(OUT, 'holder', IDH), objText(HV, HT), 'Фланец (накладка) штанги для одежды из модели ClosetMaid MasterSuite');
  console.log('штанга: труба Ø' + r2(2 * R.rTube) + ', фланец Ø' + r2(2 * R.rFlange) + ' × ' + R.tFlange + ', длина ' + r2(R.y1 - R.y0) + ' мм; кольцо трубы ' + n + ' точек; фланец ' + HT.length + ' треугольников');
}
/** model.json of one folder. */
function build(kind) {
  const dir = path.join(OUT, kind === 'rod' ? 'profile' : 'holder', kind === 'rod' ? IDP : IDH);
  const txt = zlib.gunzipSync(fs.readFileSync(path.join(dir, 'model.obj.gz'))).toString('utf8');
  const o = readObj(txt, 1);
  const P = o.V;
  const lo = [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))),
    hi = [0, 1, 2].map(k => Math.max(...P.map(p => p[k])));
  const J = {
    id: kind === 'rod' ? IDP : IDH,
    section: 'furniture',
    type: kind === 'rod' ? 'profile' : 'holder',
    brand: 'ClosetMaid',
    series: 'MasterSuite',
    art: 'уточнить',
    name: kind === 'rod' ? 'Штанга для одежды ClosetMaid (круглая труба, сечение из модели)' : 'Накладка (фланец) штанги для одежды ClosetMaid',
    default: true,
    source: 'owner file «ClosetMaid - MasterSuite Standard 8x8 Walk-In - Drawer Tower.obj» (a whole closet, metres → mm); only the rod is cut out by shape (tools/gen-closet.js); the article is not in the file',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: { rod: { tag: 'Штанги', col: '#c7ccd2' } },
    parts: [],
    meta: {},
    ports: []
  };
  if (kind === 'rod') {
    const rr = Math.max(...P.map(p => Math.hypot(p[0], p[1])));
    J.parts = [{ id: 'section', col: '#c7ccd2', tag: 'Штанги', select: { mat: ['rod'] }, profile: { axis: 'z' } }];
    J.meta = { kind: 'rod', diameter: r2(2 * rr), note: 'круглая сплошная труба Ø' + r2(2 * rr) + ' мм (по модели); строка спецификации называет штангу овальной 30×15 (Häfele) — название не меняется, расхождение записано' };
  } else {
    const rf = Math.max(...P.map(p => Math.hypot(p[1], p[2])));
    J.parts = [{ id: 'body', col: '#c7ccd2', tag: 'Штанги', select: { mat: 'rod' } }];
    J.meta = { kind: 'rodholder', diameter: r2(2 * rf), thickness: r2(hi[0] - lo[0]), seat: 'X = 0 — плоскость к боковине (задняя грань фланца), +X — в сторону шкафа; ось штанги — через начало координат, Z вверх' };
    J.ports = [{ id: 'seat', s: '', d: r2(2 * rf), p: [0, 0, 0], dir: [1, 0, 0], n: 'посадка: плоскость фланца у боковины, ось штанги по +X' }];
  }
  return { dir, J };
}
function main() {
  const a = process.argv.slice(2);
  if (a[0] === '--import') return importFile(a[1]);
  let bad = 0;
  for (const k of ['rod', 'holder']) {
    const { dir, J } = build(k);
    const txt = JSON.stringify(J, null, 2) + '\n',
      p = path.join(dir, 'model.json');
    if (a[0] === '--check') {
      if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== txt) (console.log('устарел: ' + p), bad++);
    } else fs.writeFileSync(p, txt);
  }
  if (a[0] === '--check') {
    if (bad) process.exit(1);
    console.log('gen-closet: 2 модели актуальны');
  } else console.log('gen-closet: записано 2');
}
main();
