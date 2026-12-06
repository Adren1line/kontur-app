// Blum furniture hardware library: models/src/furniture/<type>/blum-<art>/ (types: hinge, plate, cap, runner, drawer, damper, hanger).
// The article is the file name of the owner's catalogue («Blum OBJ»); everything else is measured on the geometry of the model
// (axes of the file are kept, mm). Nothing is guessed: what is not known from the name, the geometry or a cited source stays
// «уточнить» / absent (note). Facts from outside the files carry their source in `src`.
// Usage:
//   node tools/gen-blum.js --import <папка «Blum OBJ»>   copy the sources (model.obj.gz, model.mtl) once; TandemBox (6 boxes) and
//                                                         the hanger pair are split into separate items
//   node tools/gen-blum.js --import-add <папка>          add a later pack (new folders only, series.json merged, nothing replaced)
//   node tools/gen-blum.js [--check]                      write model.json of every folder (--check: only compare)
// Frames (docs/MODELS.md, card «Фурнитура Blum»):
//   hinge CLIP / plate: one common frame — X = 0 is the plane of the side panel (the panel lies at X >= 0, the interior is −X),
//     Y = 0 is the centre of the plate along the depth (Y grows from the door into the carcass), Z is up; the cup centre is
//     (cupX, *, 0), the inner face of the door is the plane Y = doorY;
//   runner: the front end at the smallest coordinate of the long axis; drawer: X across, Y = 0 the front, Y grows to the rear, Z up.
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'furniture');
const SRC_CAT = 'https://publications.blum.com/2024/catalogue/ru/';

/** Reads a (possibly gzipped) OBJ: { V, F: [{ m, ix }] , text lines for splitting }. */
function readObj(file) {
  const t = file.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(file)).toString('utf8') : fs.readFileSync(file, 'utf8');
  const V = [],
    F = [];
  let m = '';
  for (const l of t.split(/\r?\n/)) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('usemtl')) m = l.split(/\s+/)[1];
    else if (l.startsWith('f ')) {
      const ix = l
        .split(/\s+/)
        .slice(1)
        .map(s => {
          const i = parseInt(s, 10);
          return i < 0 ? V.length + i : i - 1;
        });
      F.push({ m, ix });
    }
  }
  return { V, F };
}
/** Bounding box of vertices: { lo, hi }. */
function bbox(P) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const p of P) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k])));
  return { lo, hi };
}
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;
/** Planes normal to an axis: [{ v, s (normal sign), area }] by area descending. */
function planes(o, ax) {
  const d = new Map();
  for (const f of o.F)
    for (let k = 1; k + 1 < f.ix.length; k++) {
      const a = o.V[f.ix[0]],
        b = o.V[f.ix[k]],
        c = o.V[f.ix[k + 1]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const L = Math.hypot(...n);
      if (L < 1e-9 || Math.abs(n[ax]) / L < 0.999) continue;
      const key = r1(a[ax]) + '|' + Math.sign(n[ax]);
      d.set(key, (d.get(key) || 0) + L / 2);
    }
  return [...d].map(([k, area]) => ({ v: +k.split('|')[0], s: +k.split('|')[1], area })).sort((a, b) => b.area - a.area);
}
/** Connected components (vertices welded by 0.05 mm): [{ fi: face indices, lo, hi }]. */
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
    if (!g.has(r)) g.set(r, []);
    g.get(r).push(i);
  });
  return [...g.values()].map(fi => {
    const P = [];
    for (const i of fi) for (const j of o.F[i].ix) P.push(o.V[j]);
    return { fi, ...bbox(P) };
  });
}
/** Writes a sub-model made of the faces `fi` of `o` as OBJ text (vertices renumbered). */
function objText(o, fi, mtl) {
  const map = new Map(),
    out = ['mtllib model.mtl'];
  const vs = [];
  for (const i of fi) for (const j of o.F[i].ix) if (!map.has(j)) (map.set(j, vs.length + 1), vs.push(o.V[j]));
  for (const v of vs) out.push('v ' + v.join(' '));
  let m = '';
  for (const i of fi) {
    if (o.F[i].m !== m) out.push('usemtl ' + (m = o.F[i].m));
    out.push('f ' + o.F[i].ix.map(j => map.get(j)).join(' '));
  }
  return out.join('\n') + '\n';
}
/** Slug of an article for ids and folders: «71M2750.TL» → «71m2750-tl». */
const slug = a => a.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The catalogue: source path (inside «Blum OBJ») → { type, series }. Split files are listed apart (SPLIT). */
function classify(rel) {
  const base = path.basename(rel, '.obj'),
    dir = path.dirname(rel);
  if (/^(173|174|175|177)[HLE]/.test(base) && dir === '.') return { type: 'plate', series: 'Ответные планки' };
  if (dir === 'CLIP') return /^70\.\d/.test(base) ? { type: 'cap', series: 'CLIP' } : { type: 'hinge', series: 'CLIP' };
  if (/^(38C3508|38N3508BBP|70\.7503)/.test(base)) return { type: 'cap', series: dir === 'Compact' ? 'COMPACT' : 'COMPACT BLUMOTION' };
  if (base.startsWith('971A')) return { type: 'damper', series: 'BLUMOTION' };
  if (dir === 'COMPACT CLIP') return { type: 'hinge', series: 'COMPACT CLIP' };
  if (dir === 'COMPACT BLUMOTION') return { type: 'hinge', series: 'COMPACT BLUMOTION' };
  if (dir === 'Compact') return { type: 'hinge', series: 'COMPACT' };
  if (/^769R|^Tandem\+563|760H2700M/.test(base)) return { type: 'runner', series: '' };
  return null;
}
/**
 * Classification of the files of the later packs (`--import-add`): { type, series } or { skip: reason } for a file that is not
 * connected. Plates of the «Mounting Plates» pack, CLIP top BLUMOTION hinges (71B / 73B / 79B), shims 171A (angled underlays of the
 * plate), caps 70.xxxx / 90M. TIP-ON (956A) and the unnamed clips 70T are not connected: the program has no type for them.
 */
function classifyAdd(base) {
  if (/^(173|174|175|177)[HLE]/.test(base)) return { type: 'plate', series: 'Ответные планки' };
  if (/^171A5/.test(base)) return { type: 'plate', series: 'Угловые подкладки' };
  if (/^7[0-9]B\d|^79B\d/.test(base)) return { type: 'hinge', series: 'CLIP top BLUMOTION' };
  if (/^70\.\d/.test(base) || /^90M2/.test(base)) return { type: 'cap', series: 'CLIP' };
  if (/^956A1/.test(base)) return { skip: 'TIP-ON (толкатель / адаптерная пластина): в программе нет типа изделия TIP-ON, 3D не рисуется — в спецификации только строка' };
  if (/^70T7553/.test(base)) return { skip: 'скоба-фиксатор неопознанного назначения (артикул 70T7553 в выписке каталога не найден); размеры и форма не соответствуют заглушкам' };
  return null;
}
/**
 * Adds a later pack to the library without touching what is there: new folders only, `series.json` is merged. A file whose folder
 * already exists is reported and not replaced. Not connected files are printed with the reason.
 */
function importAdd(dir) {
  const sp = path.join(OUT, 'series.json');
  const S = JSON.parse(fs.readFileSync(sp, 'utf8'));
  for (const rel of listPack(dir)) {
    const base = path.basename(rel, '.obj');
    const cl = classifyAdd(base);
    if (!cl) {
      console.log('не классифицирован:', rel);
      continue;
    }
    if (cl.skip) {
      console.log('не подключено', base + ':', cl.skip);
      continue;
    }
    if (fs.existsSync(path.join(OUT, cl.type, 'blum-' + slug(base)))) {
      console.log('уже есть', base, '(' + cl.type + ') — не заменено');
      continue;
    }
    const txt = fs.readFileSync(path.join(dir, rel), 'utf8').replace(/^mtllib .*$/m, 'mtllib model.mtl');
    put(cl.type, base, txt, fs.readFileSync(path.join(dir, rel.replace(/\.obj$/, '.mtl')), 'utf8'), base);
    S[base] = cl.series;
  }
  fs.writeFileSync(sp, JSON.stringify(S, null, 1) + '\n');
}
/** Files taken out of the library, with the reason (they go into the report, not into the program). */
const SKIPPED = {
  'петли blum': 'сборка из 6 разных петель в одном файле (без разбиения по изделиям не используется)',
  'BISAGRA+BLUM+110º детализация с винтами': 'разнесённая сборка петли с винтами (не изделие)',
  'Направляющие Blum, телескоп, также добавлены два вида карго': 'сборка 8 изделий на 3 м (телескопические направляющие и карго); разбиение не выполнено'
};
const SPLIT_BOX = 'TandemBox Antaro M BLUM.obj',
  HANGER = 'Навес Blum 48N 0510.obj';

/** Source files of the pack: relative paths of *.obj. */
function listPack(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(d, f.name), path.join(rel, f.name));
      else if (f.name.endsWith('.obj')) out.push(path.join(rel, f.name));
    }
  };
  walk(dir, '');
  return out.sort();
}
function put(type, art, objTxt, mtlTxt, name) {
  const d = path.join(OUT, type, 'blum-' + slug(art));
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'model.obj.gz'), zlib.gzipSync(objTxt, { level: 9 }));
  fs.writeFileSync(path.join(d, 'model.mtl'), mtlTxt);
  fs.writeFileSync(path.join(d, 'NAME.txt'), name + '\n');
}
/** Copies the pack into models/src/furniture (once). */
function importPack(dir) {
  const seen = new Map(),
    series = {};
  for (const rel of listPack(dir)) {
    const base = path.basename(rel, '.obj');
    const mtlP = path.join(dir, rel.replace(/\.obj$/, '.mtl'));
    const mtl = fs.readFileSync(mtlP, 'utf8');
    const txt = fs.readFileSync(path.join(dir, rel), 'utf8').replace(/^mtllib .*$/m, 'mtllib model.mtl');
    if (rel === SPLIT_BOX) {
      const o = readObj(path.join(dir, rel)),
        C = components(o).sort((a, b) => a.lo[2] - b.lo[2]);
      // six boxes stacked along Z every 120 mm: the group of a box = components whose lower z is within its step
      for (let k = 0; k < 6; k++) {
        const fi = C.filter(c => c.lo[2] >= k * 120 - 1 && c.lo[2] < (k + 1) * 120 - 1).flatMap(c => c.fi);
        const P = [];
        for (const i of fi) for (const j of o.F[i].ix) P.push(o.V[j]);
        const b = bbox(P);
        const nl = Math.round(b.hi[1] - 0);
        // shift the box to z = 0
        const sh = { V: o.V.map(v => [v[0], v[1], v[2] - k * 120]), F: o.F };
        put('drawer', 'TandemBox-Antaro-M-NL' + [270, 300, 350, 400, 450, 500][k], objText(sh, fi), mtl, 'TandemBox Antaro M BLUM, длина по геометрии ' + nl);
      }
      continue;
    }
    if (rel === HANGER) {
      const o = readObj(path.join(dir, rel)),
        C = components(o).sort((a, b) => a.lo[0] - b.lo[0]);
      put('hanger', '48N0510-L', objText(o, C[0].fi), mtl, 'Навес Blum 48N 0510, левая половина пары (X 0…31)');
      put('hanger', '48N0510-R', objText(o, C[1].fi), mtl, 'Навес Blum 48N 0510, правая половина пары (X 269…300)');
      continue;
    }
    if (SKIPPED[base]) continue;
    const cl = classify(rel);
    if (!cl) {
      console.log('не классифицирован:', rel);
      continue;
    }
    const art = base.startsWith('Tandem+563') ? 'Tandem563-Right-21in' : /760H2700M/.test(base) ? '760H2700M' : base;
    if (seen.has(cl.type + art)) {
      console.log(`повтор ${art}: ${seen.get(cl.type + art)} и ${rel} — взят первый`);
      continue;
    }
    seen.set(cl.type + art, rel);
    series[base] = cl.series;
    put(cl.type, art, txt, mtl, base);
  }
  fs.writeFileSync(path.join(OUT, 'series.json'), JSON.stringify(series, null, 1) + '\n');
}

/**
 * COMPACT BLUMOTION 38C315B3.1 (file from the owner, «self»): the scale of the file is wrong; the cup is a cylinder of 5000 file units
 * across (axis X), the real cup is Ø35 mm → factor 0.007 (the vertices are scaled once on import, the series is recorded).
 */
function importSelf(dir) {
  const K = 0.007;
  const txt = fs
    .readFileSync(path.join(dir, 'model.obj'), 'utf8')
    .split(/\r?\n/)
    .map(l => (l.startsWith('v ') ? 'v ' + l.split(/\s+/).slice(1, 4).map(x => +(+x * K).toFixed(4)).join(' ') : l))
    .join('\n')
    .replace(/^mtllib .*$/m, 'mtllib model.mtl');
  put('hinge', '38C315B3.1', txt, fs.readFileSync(path.join(dir, 'model.mtl'), 'utf8'), '38C315B3.1');
  const sp = path.join(OUT, 'series.json');
  const S = JSON.parse(fs.readFileSync(sp, 'utf8'));
  S['38C315B3.1'] = 'COMPACT BLUMOTION';
  fs.writeFileSync(sp, JSON.stringify(S, null, 1) + '\n');
}
/** Finds every model folder of the library. */
function folders() {
  const out = [];
  if (!fs.existsSync(OUT)) return out;
  for (const t of fs.readdirSync(OUT).filter(t => fs.statSync(path.join(OUT, t)).isDirectory())) for (const f of fs.readdirSync(path.join(OUT, t)).filter(f => f.startsWith('blum-'))) out.push({ type: t, id: f, dir: path.join(OUT, t, f) });
  return out;
}
const mats = o => [...new Set(o.F.map(f => f.m))];

/**
 * Connected parts of the OBJ numbered as the baker numbers them (tools/models.js `components`: welded by 0.05 mm, sorted by the
 * number of welded vertices, then by the lower corner): the index is what `parts[].select.comp` of model.json means.
 * @returns {{ fi: number[], nv: number, lo: number[], hi: number[] }[]}
 */
function bakerComps(o) {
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
    if (!g.has(r)) g.set(r, { fi: [], vs: new Set(), lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    const c = g.get(r);
    c.fi.push(i);
    for (const q of w[i]) c.vs.add(q);
    for (const j of f.ix) for (let k = 0; k < 3; k++) ((c.lo[k] = Math.min(c.lo[k], o.V[j][k])), (c.hi[k] = Math.max(c.hi[k], o.V[j][k])));
  });
  return [...g.values()]
    .map(c => ({ fi: c.fi, nv: c.vs.size, lo: c.lo, hi: c.hi }))
    .sort((a, b) => b.nv - a.nv || a.lo[0] - b.lo[0] || a.lo[1] - b.lo[1] || a.lo[2] - b.lo[2]);
}
/** Seeded generator (mulberry32): the fits below must give the same numbers on every run. */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Least squares circle through the points (x, y): [cx, cy, r] (algebraic fit), or null. */
function circleFit(P) {
  // x² + y² = 2·cx·x + 2·cy·y + c  →  3×3 normal equations
  const A = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ],
    b = [0, 0, 0];
  for (const [x, y] of P) {
    const r = [2 * x, 2 * y, 1],
      t = x * x + y * y;
    for (let i = 0; i < 3; i++) {
      b[i] += r[i] * t;
      for (let j = 0; j < 3; j++) A[i][j] += r[i] * r[j];
    }
  }
  for (let i = 0; i < 3; i++) {
    let m = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
    if (Math.abs(A[m][i]) < 1e-9) return null;
    [A[i], A[m]] = [A[m], A[i]];
    [b[i], b[m]] = [b[m], b[i]];
    for (let k = i + 1; k < 3; k++) {
      const f = A[k][i] / A[i][i];
      for (let j = i; j < 3; j++) A[k][j] -= f * A[i][j];
      b[k] -= f * b[i];
    }
  }
  const s = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let v = b[i];
    for (let j = i + 1; j < 3; j++) v -= A[i][j] * s[j];
    s[i] = v / A[i][i];
  }
  const r2 = s[2] + s[0] * s[0] + s[1] * s[1];
  return r2 > 0 ? [s[0], s[1], Math.sqrt(r2)] : null;
}
/**
 * The round ends of a plate (a hinge link) seen along Z: circles of radius rMin…rMax found among the vertices by RANSAC
 * (3 points → circle, the most points within tol), refitted by least squares; the next circle is looked for outside the
 * points of the previous one and at least `sep` mm away. Returns up to `n` circles [cx, cy, r, inliers].
 */
function endCircles(P, n, rMin, rMax, tol, sep, minM = 8) {
  const rnd = prng(20241205);
  let rest = P.slice();
  const out = [];
  for (let k = 0; k < n; k++) {
    let best = null;
    for (let it = 0; it < 6000 && rest.length >= minM; it++) {
      const q = [0, 0, 0].map(() => rest[Math.floor(rnd() * rest.length)]);
      const c = circleFit(q);
      if (!c || c[2] < rMin || c[2] > rMax || out.some(o => Math.hypot(o[0] - c[0], o[1] - c[1]) < sep)) continue;
      let m = 0;
      for (const p of rest) if (Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - c[2]) < tol) m++;
      if (!best || m > best.m) best = { c, m };
    }
    if (!best || best.m < minM) break;
    const inl = rest.filter(p => Math.abs(Math.hypot(p[0] - best.c[0], p[1] - best.c[1]) - best.c[2]) < tol);
    const f = circleFit(inl) || best.c;
    out.push([f[0], f[1], f[2], inl.length]);
    rest = rest.filter(p => Math.abs(Math.hypot(p[0] - f[0], p[1] - f[1]) - f[2]) > tol);
  }
  return out;
}
/**
 * Splits a CLIP hinge (one material, five connected parts) into the parts of its four-bar linkage and finds the axes of the hinge:
 * `cup` (rides with the door), `arm` (the arm and its insert, stays on the plate), `linkA` and `linkB` (the two links). The pins
 * are the round ends of the links (cylinders along Z, circles fitted to the vertices); the arm ends lie at the smaller X. Adds
 * `J.parts` and `meta.kin` (pins [x, y] in the frame of the card, radii, the z-range of the pin, the link lengths); returns false
 * (the hinge stays one piece) when the file does not have the expected structure.
 */
function splitHinge(o, J, meta) {
  const mt = mats(o);
  if (mt.length !== 1) return false;
  const C = bakerComps(o).map((c, i) => ({ ...c, i, d: c.hi.map((h, k) => h - c.lo[k]) }));
  if (C.length !== 5) return false;
  const cup = C.filter(c => c.d[2] > 50);
  const rest = C.filter(c => c.d[2] <= 50).sort((a, b) => b.d[2] - a.d[2]);
  if (cup.length !== 1) return false;
  const [arm, inner, l1, l2] = rest;
  if (!(arm.d[1] > 60 && inner.d[1] > 30 && inner.d[1] < arm.d[1] && l1.d[1] < 30 && l2.d[1] < 30 && Math.abs(l1.d[2] - l2.d[2]) < 0.2)) return false;
  const links = [l1, l2].sort((a, b) => a.lo[1] - b.lo[1]); // A: the one that goes lower (to the door)
  const pins = [];
  const zr = [];
  links.forEach((l, k) => {
    const P = new Map();
    for (const i of l.fi) for (const j of o.F[i].ix) P.set(o.V[j][0].toFixed(3) + ',' + o.V[j][1].toFixed(3), [o.V[j][0], o.V[j][1]]);
    const cs = endCircles([...P.values()], 2, 2.2, 4.2, 0.08, 8);
    if (cs.length !== 2) throw new Error(J.id + ': link ' + 'AB'[k] + ': ' + cs.length + ' round ends instead of 2');
    cs.sort((a, b) => a[0] - b[0]); // the arm end has the smaller X
    const nm = 'AB'[k];
    pins.push({ id: 'arm' + nm, link: nm, on: 'arm', p: [r2(cs[0][0]), r2(cs[0][1])], r: r2(cs[0][2]) });
    pins.push({ id: 'cup' + nm, link: nm, on: 'cup', p: [r2(cs[1][0]), r2(cs[1][1])], r: r2(cs[1][2]) });
    zr.push([l.lo[2], l.hi[2]]);
  });
  const z = [r2(Math.min(...zr.map(v => v[0]))), r2(Math.max(...zr.map(v => v[1])))];
  for (const p of pins) p.z = z;
  const len = n => {
    const a = pins.find(p => p.id === 'arm' + n),
      c = pins.find(p => p.id === 'cup' + n);
    return r2(Math.hypot(a.p[0] - c.p[0], a.p[1] - c.p[1]));
  };
  const mat = mt[0],
    tag = J.materials[mat].tag;
  J.parts = [
    { id: 'cup', tag, select: { mat, comp: [cup[0].i] } },
    { id: 'arm', tag, select: { mat, comp: [arm.i, inner.i] } },
    { id: 'linkA', tag, select: { mat, comp: [links[0].i] } },
    { id: 'linkB', tag, select: { mat, comp: [links[1].i] } }
  ];
  meta.kin = {
    type: '4bar',
    axis: 'z',
    pins,
    len: { A: len('A'), B: len('B') },
    door: ['cup'],
    panel: ['arm'],
    links: { A: 'linkA', B: 'linkB' },
    note: 'оси — цилиндры по Z (круглые концы звеньев, окружности по вершинам); чашка на двух осях cupA / cupB, плечо на armA / armB; длины звеньев — расстояние между осями закрытого положения; предел угла — meta.angle'
  };
  return true;
}

/**
 * Splits a CLIP top BLUMOTION hinge (several materials, the BLUMOTION damper and the springs inside) into the parts of the four-bar
 * linkage, like splitHinge does for CLIP 71M, and finds the axes. Connected parts are numbered per material as the baker does. Roles:
 * the cup is the one tall part (Z > 50 mm); the arm is the long part (Y > 60 mm) and the insert beside it (Y 30…arm); the two
 * links are the thin parts (Z 6…16 mm, centred on Z = 0, X and Y < 30 mm, two round ends r 2.2…4.2 mm found by circles, the arm end
 * at the smaller X). Every other small part goes to the part it sits in: inside the Y-range of the cup (the damper, its pistons and
 * springs sit in the cup and ride with the door) → `cup`, the rest (screws, discs on the arm) → `arm`. Adds J.parts and meta.kin and
 * returns null, or returns the reason why the hinge stays one piece.
 * @returns {string|null}
 */
function splitHingeMat(o, J, meta) {
  const C = [];
  for (const m of mats(o)) {
    const sub = { V: o.V, F: o.F.filter(f => f.m === m) };
    bakerComps(sub).forEach((c, i) => {
      const P = new Map();
      for (const k of c.fi) for (const j of sub.F[k].ix) P.set(o.V[j][0].toFixed(3) + ',' + o.V[j][1].toFixed(3), [o.V[j][0], o.V[j][1]]);
      C.push({ ...c, m, i, d: c.hi.map((h, k) => h - c.lo[k]), zc: (c.hi[2] + c.lo[2]) / 2, xy: [...P.values()] });
    });
  }
  const cups = C.filter(c => c.d[2] > 50);
  if (cups.length !== 1) return 'чашка не выделяется: частей выше 50 мм ' + cups.length + ' (нужна одна)';
  const cup = cups[0];
  const rest = C.filter(c => c !== cup);
  const arms = rest.filter(c => c.d[1] > 60 && Math.abs(c.zc) < 1 && c.d[2] <= 50).sort((a, b) => b.nv - a.nv);
  if (arms.length < 1) return 'плечо не выделяется: нет связной части длиннее 60 мм по Y';
  const arm = arms[0];
  const ins = rest.filter(c => c !== arm && c.d[1] > 30 && c.d[1] < arm.d[1] && c.d[0] < 20 && Math.abs(c.zc) < 1).sort((a, b) => b.nv - a.nv)[0];
  const cand = rest.filter(c => c !== arm && c !== ins && Math.abs(c.zc) < 1 && c.d[2] >= 6 && c.d[2] <= 16 && c.d[0] >= 5 && c.d[1] >= 5 && c.d[0] <= 30 && c.d[1] <= 30);
  const links = [];
  for (const c of cand) {
    let cs = endCircles(c.xy, 2, 2.2, 4.2, 0.08, 8);
    // coarse links (40 vertices, ends of 5…8 points): looser tolerance and fewer points, the fit stays a least-squares circle
    if (cs.length !== 2) cs = endCircles(c.xy, 2, 2.2, 4.2, 0.2, 8, 5);
    if (cs.length !== 2) cs = endCircles(c.xy, 2, 2.2, 4.2, 0.3, 8, 4);
    if (cs.length === 2) links.push({ c, cs });
  }
  if (!ins) return 'вставка плеча не найдена';
  if (links.length !== 2) return 'звеньев с двумя круглыми концами найдено ' + links.length + ' (нужно два): структура файла отличается от петель CLIP 71M';
  links.sort((a, b) => a.c.lo[1] - b.c.lo[1]);
  const pins = [],
    zr = [];
  links.forEach(({ c, cs }, k) => {
    cs.sort((a, b) => a[0] - b[0]);
    const nm = 'AB'[k];
    pins.push({ id: 'arm' + nm, link: nm, on: 'arm', p: [r2(cs[0][0]), r2(cs[0][1])], r: r2(cs[0][2]) });
    pins.push({ id: 'cup' + nm, link: nm, on: 'cup', p: [r2(cs[1][0]), r2(cs[1][1])], r: r2(cs[1][2]) });
    zr.push([c.lo[2], c.hi[2]]);
  });
  const z = [r2(Math.min(...zr.map(v => v[0]))), r2(Math.max(...zr.map(v => v[1])))];
  for (const p of pins) p.z = z;
  // who rides with whom: the pins of the arm lie on the arm, the cup pins on the cup; the other small parts by place
  const role = new Map([[cup, 'cup'], [arm, 'arm'], [ins, 'arm'], [links[0].c, 'linkA'], [links[1].c, 'linkB']]);
  const damper = [];
  for (const c of rest) {
    if (role.has(c)) continue;
    const inCup = c.lo[1] >= cup.lo[1] - 1 && c.hi[1] <= cup.hi[1] + 2;
    role.set(c, inCup ? 'cup' : 'arm');
    if (inCup) damper.push(c.m + '#' + c.i);
  }
  const sel = id => {
    const by = {};
    for (const [c, r] of role) if (r === id) (by[c.m] = by[c.m] || []).push(c.i);
    return Object.entries(by).map(([m, comp]) => ({ id, tag: J.materials[m].tag, select: { mat: m, comp: comp.sort((a, b) => a - b) } }));
  };
  J.parts = ['cup', 'arm', 'linkA', 'linkB'].flatMap(sel);
  const len = n => {
    const a = pins.find(p => p.id === 'arm' + n),
      c = pins.find(p => p.id === 'cup' + n);
    return r2(Math.hypot(a.p[0] - c.p[0], a.p[1] - c.p[1]));
  };
  meta.kin = {
    type: '4bar',
    axis: 'z',
    pins,
    len: { A: len('A'), B: len('B') },
    door: ['cup'],
    panel: ['arm'],
    links: { A: 'linkA', B: 'linkB' },
    note: 'оси — цилиндры по Z (круглые концы звеньев, окружности по вершинам); чашка на двух осях cupA / cupB, плечо на armA / armB; длины звеньев — расстояние между осями закрытого положения; предел угла по звеньям не определяется (четырёхзвенник по этим размерам проходит до 180°, упоров в модели нет) — угол в meta.angle из каталога; BLUMOTION (демпфер и его детали внутри чашки) едет с дверью — часть cup: ' + (damper.length ? damper.join(', ') : 'нет') + '; винты и диски на плече — часть arm'
  };
  return null;
}

const HINGE_COL = '#cfd3d8',
  RUN_COL = '#b9bec4';

/** Plate suffix → lift, mm: only what the catalogue of Blum states (p.152 / 154: …00 → 0, …30 → 3). */
const plateLift = art => (/00$/.test(art) ? 0 : /30[EI]?$/.test(art) ? 3 : null);

/**
 * Angled shim (171A5xxx, an underlay of a mounting plate, catalogue p. 156): the flat face is the plane X = 0 (normal −X), the other
 * face is tilted about Z by an angle measured on the normals (±5°); the thickness range is measured on the tilted face. The numbers of
 * the catalogue (0.8 / 3 / 6 mm) are only noted, they do not follow from the file. Which face lies on the panel is not known.
 * @returns {object} model.json record
 */
function shim(o, J, meta, bb, art) {
  const X = [],
    ang = [];
  for (const f of o.F) {
    const [a, b, c] = f.ix.slice(0, 3).map(i => o.V[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const L = Math.hypot(...n);
    if (L < 5 || Math.abs(n[0]) / L < 0.99 || Math.abs(n[1]) / L < 0.05 || n[0] < 0) continue;
    ang.push(Math.round((Math.atan2(n[1], n[0]) * 180) / Math.PI * 10) / 10);
    for (const i of f.ix) X.push(o.V[i][0]);
  }
  delete meta.backX;
  meta.kind = 'shim';
  meta.height = r1(bb.hi[0] - bb.lo[0]);
  meta.flatX = r1(bb.lo[0]);
  if (ang.length) meta.wedge = ang.sort((a, b) => a - b)[Math.floor(ang.length / 2)] * -1;
  if (X.length) meta.thick = [r1(Math.min(...X)), r1(Math.max(...X))];
  meta.src = SRC_CAT + '156/ (угловые подкладки: 171A5010 0,8 мм +5°, 171A5040 3 мм +5°, 171A5070 6 мм +5°, 171A5500 6 мм −5°; цинк; на плоскость ответных планок 173H71X0 / 175H71X0 / 175H91X0)';
  delete meta.tipX;
  delete meta.mount;
  J.name = 'Угловая подкладка ' + J.art;
  J.series = 'Угловые подкладки';
  J.note = 'клин ±5° под ответную планку; в каталоге толщина 0,8 / 3 / 6 мм (стр. 156), по файлу высота ' + meta.height + ' мм, толщина тонкого конца ' + (meta.thick ? meta.thick[0] : '?') + ' — числа не сводятся, артикулы по файлу; какая грань прилегает к боковине и как подкладка стыкуется с планкой, по геометрии не определено — в программе не ставится';
  return J;
}

/** Builds model.json of one folder. */
function build(F) {
  const o = readObj(path.join(F.dir, 'model.obj.gz'));
  const name = fs.readFileSync(path.join(F.dir, 'NAME.txt'), 'utf8').trim();
  const bb = bbox(o.V);
  const size = bb.hi.map((h, k) => r1(h - bb.lo[k]));
  const art = F.id.replace(/^blum-/, '');
  const J = {
    id: F.id,
    section: 'furniture',
    type: F.type,
    brand: 'Blum',
    series: '',
    art: '',
    name: '',
    default: false,
    source: 'owner catalogue «Blum OBJ» (ImageToStl OBJ), mm, Z up, axes of the file kept; art = file name',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: {},
    parts: [],
    meta: {},
    ports: []
  };
  const meta = J.meta;
  meta.size = size;
  const art0 = name.replace(/ BLUM$/, '');
  if (F.type === 'hinge' || F.type === 'cap' || F.type === 'damper') {
    J.art = name;
    J.series = (F.series = classifySeries(name)) || '';
  }
  if (F.type === 'hinge') {
    J.name = 'Петля ' + J.series + ', модель из каталога владельца';
    const col = HINGE_COL;
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + J.art + ' петля', col };
    // cup: the bottom of the cup is the smallest Y of the file; the door face is the largest −Y plane within 16 mm above it
    const y0 = bb.lo[1];
    const py = planes(o, 1).filter(p => p.s < 0 && p.v > y0 + 2 && p.v < y0 + 16);
    const cupP = o.V.filter(v => v[1] < y0 + 8);
    const cb = bbox(cupP);
    meta.kind = 'hinge';
    meta.cupAxis = 'y';
    meta.cupX = r1((cb.lo[0] + cb.hi[0]) / 2);
    meta.cupD = r1(cb.hi[0] - cb.lo[0]);
    if (py.length) {
      meta.doorY = py[0].v;
      meta.cupDepth = r1(py[0].v - y0);
    }
    if (J.series === 'CLIP' || J.series === 'CLIP top BLUMOTION') {
      meta.frame = 'plate';
      meta.cupIn = r1(-meta.cupX);
      meta.hole = 'cup flange holes ≈ ±22.5 mm along Z (45 mm), measured on the vertices of the flange';
      if (J.series === 'CLIP') {
        if (!splitHinge(o, J, meta)) J.note = 'шарнир не разделён на части: структура файла не как у петель CLIP (пять связных частей)';
      } else if (/^79B/.test(art0)) {
        // angled cups (wedge cup of the corner hinges): the door plane is not normal to Y, the cup measures above are not the ones of a straight cup
        for (const k of ['cupX', 'cupD', 'doorY', 'cupDepth', 'cupIn']) delete meta[k];
        meta.frame = 'angled';
        J.note = 'угловая петля (клиновая чашка INSERTA, 79B — угловые и для узких профилей по выписке каталога): плоскость двери не перпендикулярна Y, а в записи поворота двери (hwDoorMotion) плоскость двери задана числом doorY; петля цела, без кинематики, в программе не ставится; положение чашки измерено неоднозначно и в запись не вносится';
      } else {
        const why = splitHingeMat(o, J, meta);
        if (why) J.note = 'шарнир не разделён на части: ' + why + (/^71B7/.test(art0) ? ' (широкоугольная петля 125° по выписке каталога: плечо из нескольких звеньев, не четырёхзвенник CLIP 71M)' : '');
        meta.overlay = meta.cupIn < 12 ? 'накладная' : meta.cupIn < 20 ? 'полунакладная' : 'вкладная';
        meta.overlaySrc = 'по положению чашки cupIn (< 12 накладная, 12…20 полунакладная, > 20 вкладная); у петель 71B ряд …5/…6/…7 каталога (стр. 76, 100, 118) даёт то же';
        const fx = { 50: 'screw', 80: 'press', 90: 'inserta' }[(/(\d\d)$/.exec(art0) || [])[1]];
        if (fx) meta.fix = fx;
        meta.fixSrc = 'каталог: …50 на саморезы, …80 под пресс, …90 INSERTA (стр. 76, 78, 118)';
        meta.spring = true;
        meta.blumotion = true;
        const ang = /^(71|73)B3/.test(art0) ? 110 : /^71B9/.test(art0) ? 95 : /^71B7/.test(art0) ? 125 : 0;
        if (ang && meta.kin) {
          meta.angle = ang;
          meta.angleSrc = 'каталог (стр. 76, 78 — 110°; стр. 100, 118 — 95°; стр. 108 — 125° для 71B7550D); по звеньям предел не определяется';
        }
        meta.src = SRC_CAT + '76/';
      }
    } else if (art0 === '38C315B3.1') {
      meta.frame = 'own';
      meta.scale = 0.007;
      meta.scaleNote = 'масштаб файла неверен; цилиндр чаши = 5000 единиц файла ↔ Ø35 мм → 0,007 (вершины пересчитаны при импорте)';
      meta.faceFrame = true;
      meta.overlay = 'накладная (полное наложение), 107°, глубина чаши 7/16″ — blum.com, COMPACT BLUMOTION 38C (передано владельцем)';
      meta.src = 'https://www.blum.com/ (COMPACT BLUMOTION, программа)';
      J.note = 'петля для корпусов с лицевой рамкой (face frame); для безрамочных корпусов мебели программы не применяется, в программе не ставится; суффикс 315B3.1 не расшифрован; габарит после масштаба 40×74×84 мм больше соседних 38C (≈38×42×57) — масштаб по чаше Ø35, проверить';
    } else {
      meta.frame = 'own';
      J.note = 'ориентация и положение относительно планки не проверены: в программе не ставится; назначение (накладная / вкладная) уточнить';
    }
    if (J.series === 'CLIP') {
      const k = /^7[01]M2([567])/.exec(art0);
      if (k) {
        meta.overlay = { 5: 'накладная', 6: 'полунакладная', 7: 'вкладная' }[k[1]];
        meta.overlaySrc = SRC_CAT + '82/ (заголовки «накладная / полунакладная / вкладная» над таблицей; привязка строк — по порядку, подтверждено геометрией: положение чашки cupIn)';
        meta.angle = 100;
        meta.fix = /80$/.test(art0) ? 'press' : 'screw';
        meta.spring = /^71/.test(art0);
        meta.src = SRC_CAT + '82/';
      }
    }
    // mounting plate of the hinge (hwHingePick): the catalogue gives no separate plate for the overlay / half overlay / inset hinge of the
    // 110° series — the planning data of all three applications are «based on factory setting, mounting plate spacing = 0 mm», the
    // crank of the arm (cupIn) makes the difference, not the plate; a 3 mm plate (…30) takes 3 mm off the overlay (docs/MODELS.md, «Фурнитура Blum»)
    if (/^(71M2|71B3|73B3)[567]/.test(art0) && meta.frame === 'plate') {
      meta.plate = '173H7100';
      meta.plateSrc = 'Blum: каталог 2024–2025, стр. «Ответные планки» (' + SRC_CAT + '152/): крестообразная 37/32, 173H7100 — зазор 0 мм, высота 8,5; 173H7130 — 3 мм, 11,5; данные планирования накладной / двойной / вкладной установки — «по заводской настройке, зазор планки = 0 мм» (брошюра CLIP top BLUMOTION, с. 21)';
    }
  }
  if (F.type === 'plate') {
    J.art = name;
    J.series = 'Ответные планки';
    J.name = 'Ответная планка ' + J.art;
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + J.art + ' ответная планка', col: '#c4c8cc' };
    const px = planes(o, 0).filter(p => p.s > 0);
    meta.kind = 'plate';
    if (/^171A/.test(art0)) return shim(o, J, meta, bb, art0);
    meta.backX = px.length ? px[0].v : bb.hi[0];
    meta.tipX = r1(bb.lo[0]);
    meta.height = r1(bb.hi[0] - bb.lo[0]);
    // screw holes on the back plane: vertices of the back plane near Y = 0 inside the plate along Z
    const bp = o.V.filter(v => Math.abs(v[0] - meta.backX) < 0.06 && Math.abs(v[1]) < 8 && Math.abs(v[2]) < bb.hi[2] - 1.5);
    const up = bp.filter(v => v[2] > 0).map(v => v[2]);
    if (up.length > 4 && Math.max(...up) - Math.min(...up) < 7 && Math.min(...up) > 10) {
      meta.holeZ = r1((Math.min(...up) + Math.max(...up)) / 2);
      meta.holeD = r1(Math.max(...up) - Math.min(...up));
      meta.holeSpacing = r1(2 * meta.holeZ);
    }
    const lift = plateLift(art0);
    if (lift !== null) {
      meta.lift = lift;
      meta.liftSrc = SRC_CAT + '152/ (суффикс …00 → 0 мм, …30 → 3 мм)';
    } else J.note = 'подъём по суффиксу не подтверждён источником (…60/…90 — по аналогии 6 / 9 мм); тип крепления по имени не установлен';
    if (/^173H7100$|^173H7130$|^174H71/.test(art0)) meta.src = SRC_CAT + '152/';
    if (/^173L8/.test(art0)) meta.src = SRC_CAT + '154/';
    if (/^173H9130\.1[48]$|^175L6600\.24$/.test(art0))
      J.note = (J.note ? J.note + '; ' : '') + 'составная форма (' + size.join(' × ') + ' мм): наибольшая плоскость, обращённая к +X, лежит на X = ' + meta.backX + ' — это не обязательно прилегающая к боковине грань; backX / tipX не проверены, в программе не ставится';
    meta.mount = 'back plane X = backX lies on the inner face of the side panel (the panel at X >= backX), the interface to the hinge arm is at X = tipX (−X)';
  }
  if (F.type === 'cap') {
    J.art = name;
    J.name = 'Заглушка ' + J.art;
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + J.art + ' заглушка', col: '#c2c6cb' };
    meta.kind = 'cap';
    if (/^70\.1503\.BP$/.test(name)) {
      meta.src = SRC_CAT + '157/ (заглушка на прямое плечо 70.1503, вариант .BP — со штампом Blum)';
      meta.size = size;
    } else if (/^90M2103\.01$/.test(name)) {
      J.note = 'заглушка на плечо по габариту (' + size.join(' × ') + ' мм, планка с круглой бобышкой, как 70.1503) и ряду 90M2503 (заглушка MODUL, стр. 164 каталога); в выписке артикул 90M2103.01 не найден — назначение уточнить';
    } else if (/^70\.1503$|^70\.1663$/.test(name)) meta.src = SRC_CAT + '76/ (заглушки на плечо CLIP top 70.1503, 70.1663)';
    else if (/^70\.(1553|4503)/.test(name)) J.note = 'заглушка CLIP: размер и порядок артикула из каталога владельца, назначение уточнить';
    else J.note = 'заглушка по габариту (≈ 5…6 × 27…28 × 18…21 мм) и соседству; единицы мм по сравнению с 70.xxxx; назначение уточнить';
    if (/\.BP$/.test(name) && !/^70\.1503\.BP$/.test(name)) J.note = (J.note ? J.note + '; ' : '') + 'вариант .BP: смысл суффикса не установлен';
  }
  if (F.type === 'damper') {
    J.art = name;
    J.name = 'Амортизатор BLUMOTION ' + name;
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + name + ' амортизатор', col: '#9aa0a6' };
    meta.kind = 'damper';
    J.note = 'назначение 971A9700 по описанию владельца (амортизатор BLUMOTION); суффикс .22 не расшифрован';
  }
  if (F.type === 'runner') {
    const L = bb.hi.map((h, k) => h - bb.lo[k]);
    const ax = L[0] >= L[1] ? 0 : 1;
    meta.kind = 'runner';
    meta.lenAxis = 'xy'[ax];
    meta.len = r1(L[ax]);
    if (/760h2700m/.test(F.id)) {
      J.art = '760H2700M';
      J.series = 'MOVENTO';
      J.name = 'Направляющая MOVENTO 760H, NL 270';
      meta.nl = 270;
      meta.nlSrc = 'имя файла (270mm. 760H2700M)';
      meta.pair = 'файл содержит правую и левую направляющие рядом по Y';
      meta.src = 'https://www.lincolnsentry.com.au/movento-40kg-760h-2700s-blumotion-s-left-right-270nl/p/7100521 ; https://heimwerkertools.com/en/furniture-fittings/drawer-slides/underfloor-guides/2215/blum-movento-full-extension-760h-with-blumotion-damping-suitable-for-tip-on-extension-system-40-kg';
      meta.load = 40;
    } else if (/tandem563/.test(F.id)) {
      J.art = 'Tandem 563 Right 21in';
      J.series = 'TANDEM';
      J.name = 'Направляющая TANDEM 563, правая, 21 in';
      meta.nlInch = 21;
      meta.nlNote = '21 in = 533,4 мм по имени файла; длина по геометрии больше (включает задний кронштейн)';
    } else {
      J.art = name;
      J.series = 'TANDEM';
      J.name = 'Пара направляющих ' + name;
      J.note = 'серия и назначение по имени не установлены; в файле пара направляющих со стяжкой; ширина между направляющими по геометрии ' + r1(L[0 === ax ? 1 : 0]);
      meta.pair = true;
    }
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + J.art + ' направляющая', col: RUN_COL };
  }
  if (F.type === 'drawer') {
    J.art = 'TandemBox Antaro M';
    J.series = 'TANDEMBOX antaro';
    J.name = 'Ящик TANDEMBOX antaro M, ' + name.replace(/^.*длина по геометрии /, 'длина ') + ' мм';
    J.note = 'артикул комплекта в файле не указан (art — название изделия); длина (NL) — по геометрии, ряд 270…500 совпадает с рядом Blum в программе';
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum TANDEMBOX antaro M', col: '#d4d7da' };
    meta.kind = 'drawer';
    meta.nl = +/nl(\d+)$/.exec(F.id)[1];
    meta.nlSrc = 'ряд 270…500 из файла (шесть ящиков стопкой, NL по длине боковин); длина по геометрии ' + r1(bb.hi[1]) + ' мм вместе с передним кронштейном';
    meta.width = r1(size[0]);
    meta.height = r1(size[2]);
    meta.sideX = [60, 258];
    J.axes = ['x', '-y', 'z'];
    J.origin = [r1((bb.lo[0] + bb.hi[0]) / 2), 0, 0];
  }
  if (F.type === 'hanger') {
    J.art = '48N0510';
    J.series = 'Навес';
    J.name = 'Навес шкафа Blum 48N0510 (' + (F.id.endsWith('-l') ? 'левый' : 'правый') + ' из пары)';
    J.note = 'артикул 48N0510 по имени файла; назначение — навес для навесных шкафов (heimwerkertools.com, карточка 48n051003); цвет по источнику «white» не использован';
    meta.src = 'https://www.heimwerkertools.com/en/cupboard-kitchen-fittings/cupboard-hangers/cupboard-hangers/3093/blum-cabinet-hanger-cabinet-holder-kitchen-wall-cabinets-white-48n051003';
    meta.kind = 'hanger';
    for (const m of mats(o)) J.materials[m] = { tag: 'Blum 48N0510 навес', col: '#d0d3d6' };
  }
  // defaults of the types
  if (F.id === 'blum-71m2580' || F.id === 'blum-173h7100') J.default = true;
  return J;
}
/** Series by the article: only what the folder of the pack says is kept in `series` for hinges (see classify). */
function classifySeries(name) {
  const F = global.__SERIES && global.__SERIES[name];
  return F || '';
}

function main() {
  const a = process.argv.slice(2);
  if (a[0] === '--import') return importPack(a[1]);
  if (a[0] === '--import-self') return importSelf(a[1]);
  if (a[0] === '--import-add') return importAdd(a[1]);
  // series of the hinges / caps come from the pack paths: stored in a table next to the sources
  global.__SERIES = JSON.parse(fs.readFileSync(path.join(OUT, 'series.json'), 'utf8'));
  let bad = 0,
    n = 0;
  for (const F of folders()) {
    if (!fs.existsSync(path.join(F.dir, 'model.obj.gz'))) continue;
    const J = build(F);
    const txt = JSON.stringify(J, null, 2) + '\n';
    const p = path.join(F.dir, 'model.json');
    n++;
    if (a[0] === '--check') {
      if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== txt) (console.log('устарел: ' + p), bad++);
    } else fs.writeFileSync(p, txt);
  }
  if (a[0] === '--check') {
    if (bad) process.exit(1);
    console.log('gen-blum: ' + n + ' моделей актуальны');
  } else console.log('gen-blum: записано ' + n);
}
if (require.main === module) main();
else module.exports = { readObj, bbox, bakerComps, circleFit, endCircles, mats, r1, r2 }; // the helpers are used by tools/gen-tvswivel.js
