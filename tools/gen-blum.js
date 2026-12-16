// Blum furniture hardware library: models/src/furniture/<type>/blum-<art>/ (types: hinge, plate, cap, runner, drawer, damper, hanger,
// tipon (TIP-ON for doors, TIP-ON BLUMOTION sets), servo (SERVO-DRIVE: drive, power supply, profiles, holders, cables)).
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
  // fm3 (2026-12-07): BLUMOTION for doors, TIP-ON for doors, TIP-ON BLUMOTION for drawers, SERVO-DRIVE (docs/MODELS.md, card «Фурнитура Blum»)
  if (/^956[.A]1[25]01$/.test(base)) return { type: 'plate', series: 'Адаптеры TIP-ON' };
  if (/^956A1\d{3}$/.test(base)) return { type: 'tipon', series: 'TIP-ON для дверей' };
  if (/^97[013]\.?[A0-9]/.test(base) && !/^971A9700/.test(base)) return { type: 'damper', series: 'BLUMOTION для дверей' };
  if (/^971A9700/.test(base)) return { type: 'damper', series: 'BLUMOTION' };
  if (/^(T60|TIP-ON\+BM\+|W_R\+T60)/.test(base)) return { type: 'tipon', series: 'TIP-ON BLUMOTION' };
  if (/^(Z10|SD\+Z10|993\.0531|cad\d+_)/.test(base)) return { type: 'servo', series: 'SERVO-DRIVE' };
  if (/^70T7553/.test(base)) return { skip: 'скоба-фиксатор неопознанного назначения (артикул 70T7553 в выписке каталога не найден); размеры и форма не соответствуют заглушкам' };
  return null;
}
/** Folder id of a file of the later packs: «TIP-ON+BM+T60L7140» → «t60l7140», «W_R+T60L7570.B» → «wr-t60l7570-b», «SD+Z10K0009» → «z10k0009». */
function idOf(base) {
  if (/^cad\d+_/.test(base)) return /^cad(\d+)_/.exec(base)[1];
  return slug(base.replace(/^TIP-ON\+BM\+/, '').replace(/^SD\+/, '').replace(/^W_R\+/, 'wr-'));
}
/** The TIP-ON BLUMOTION sets and pairs are exported turned about the Y axis (the plate of the unit is slanted ≈ 30°): their frame is baked at import. */
const TIPBM_ROT = /^(TIP-ON\+BM\+|W_R\+)/;
/**
 * Frame of a TIP-ON BLUMOTION set: the unit is a flat plate with a runner along Y. Axes: X' = the dominant normal of the faces (area weighted,
 * sign: the bulk of the vertices lies at −X'), Z' = the dominant normal ⟂ X' (up, the sign keeps Z ≈ +Z of the file), Y' = Z' × X'; then the
 * model is moved so that max X' = 0 (the plate rests on the side panel, the interior is −X'), min Y' = 0 (the front end), min Z' = 0.
 * The matrix and the shift go to `meta.bake` (tools/gen-blum.js writes them there from the file, not from a table).
 * @param {string} txt OBJ text
 * @returns {string} OBJ text with the vertices turned and moved (the `# bake` comment line carries the matrix)
 */
function bakeFrame(txt) {
  const L = txt.split('\n'),
    V = [],
    vi = [];
  L.forEach((l, i) => {
    if (l.startsWith('v ')) (V.push(l.split(/\s+/).slice(1, 4).map(Number)), vi.push(i));
  });
  const o = { V, F: [] };
  let m = '';
  for (const l of L) {
    if (l.startsWith('usemtl')) m = l.split(/\s+/)[1];
    else if (l.startsWith('f ')) o.F.push({ m, ix: l.split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1) });
  }
  const nrm = [];
  for (const f of o.F)
    for (let k = 1; k + 1 < f.ix.length; k++) {
      const a = V[f.ix[0]], b = V[f.ix[k]], c = V[f.ix[k + 1]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const A = Math.hypot(...n);
      if (A > 1e-9) nrm.push({ n: n.map(x => x / A), A: A / 2 });
    }
  const dom = pick => {
    const bins = new Map();
    for (const q of nrm) {
      if (!pick(q.n)) continue;
      let n = q.n;
      if (n[0] < 0 || (n[0] === 0 && n[1] < 0)) n = n.map(x => -x);
      const key = n.map(x => Math.round(x * 25)).join();
      const b = bins.get(key) || { s: [0, 0, 0], A: 0 };
      for (let k = 0; k < 3; k++) b.s[k] += n[k] * q.A;
      b.A += q.A;
      bins.set(key, b);
    }
    const best = [...bins.values()].sort((a, b) => b.A - a.A)[0];
    const l = Math.hypot(...best.s);
    return best.s.map(x => x / l);
  };
  const a = dom(() => true);
  let c = dom(n => Math.abs(n[0] * a[0] + n[1] * a[1] + n[2] * a[2]) < 0.2);
  const d = c[0] * a[0] + c[1] * a[1] + c[2] * a[2];
  c = c.map((x, k) => x - d * a[k]);
  const lc = Math.hypot(...c);
  c = c.map(x => x / lc);
  let b = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]];
  let ax = a, az = c;
  if (b[1] < 0) ((ax = ax.map(x => -x)), (b = b.map(x => -x)));
  if (az[2] < 0) ((az = az.map(x => -x)), (b = b.map(x => -x)));
  // mass side: the bulk of the vertices lies at −X'
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const mean = V.reduce((s, v) => s + dot(v, ax), 0) / V.length;
  const mx = Math.max(...V.map(v => dot(v, ax)));
  if (mx - mean > mean - Math.min(...V.map(v => dot(v, ax)))) {
    // the plate (the thin side) is at the larger X' already
  } else {
    ax = ax.map(x => -x);
    b = b.map(x => -x); // keeps the turn proper (rotation by 180° about Z')
  }
  const R = [ax, b, az];
  const P = V.map(v => R.map(r => dot(r, v)));
  const lo = [Math.min(...P.map(p => p[1])), Math.min(...P.map(p => p[2]))];
  const sh = [-Math.max(...P.map(p => p[0])), -lo[0], -lo[1]];
  vi.forEach((i, k) => (L[i] = 'v ' + P[k].map((x, j) => Math.round((x + sh[j]) * 1000) / 1000).join(' ')));
  L.unshift('# bake ' + JSON.stringify({ R: R.map(r => r.map(x => Math.round(x * 1e5) / 1e5)), shift: sh.map(x => Math.round(x * 1000) / 1000) }));
  return L.join('\n');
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
    if (fs.existsSync(path.join(OUT, cl.type, 'blum-' + idOf(base)))) {
      console.log('уже есть', base, '(' + cl.type + ') — не заменено');
      continue;
    }
    let txt = fs.readFileSync(path.join(dir, rel), 'utf8').replace(/^mtllib .*$/m, 'mtllib model.mtl');
    if (TIPBM_ROT.test(base)) txt = bakeFrame(txt);
    put(cl.type, idOf(base), txt, fs.readFileSync(path.join(dir, rel.replace(/\.obj$/, '.mtl')), 'utf8'), base);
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
  const d = path.join(OUT, type, 'blum-' + (/^[a-z0-9-]+$/.test(art) ? art : slug(art)));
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
  for (const t of fs.readdirSync(OUT).filter(t => fs.statSync(path.join(OUT, t)).isDirectory())) for (const f of fs.readdirSync(path.join(OUT, t)).filter(f => f.startsWith('blum-') && !fs.existsSync(path.join(OUT, t, f, 'source.txt')))) out.push({ type: t, id: f, dir: path.join(OUT, t, f) });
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


/** Catalogue pages of the owner's catalogue (Blum 2024–2025, ru) for the fm3 pack: sources of `meta.src`. */
const SRC_FM3 = {
  bm973: SRC_CAT + '180/ (BLUMOTION 973A на плечо петли: 973A0500.01 / 0600 / 0700, цинк 973A6000 для петли 170°)',
  bm971: SRC_CAT + '182/ (BLUMOTION 971A в крестообразном держателе для накладных петель: 971A0500 — 37/32, 971A0700 — 9.5/32, высота 25 мм)',
  bm970: SRC_CAT + '188/ (держатели BLUMOTION 970.: 970.5701 крестообразный 9.5/32 цинк, 970.6701 двойной 9.5/32 цинк; BLUMOTION 970A1002 врезной со стороны петли, 970.1002 — со стороны ручки)',
  tip: SRC_CAT + '192/ (TIP-ON 956. короткий и 956A длинный с магнитом / с амортизатором; путь выталкивания 17 / 38 мм, смещение фиксирующей пластины 3 мм)',
  tipAcc: SRC_CAT + '193/ (принадлежности TIP-ON: держатели 956.1201 / 956A1201, 956A1501)',
  tipbm: SRC_CAT + '504/ (TIP-ON BLUMOTION для MOVENTO: наборы T60L7140 / 7540 / 7570, синхронизация T60.000D / T60.300D)',
  servo: SRC_CAT + '468/ (SERVO-DRIVE для MOVENTO / TANDEM: несущий профиль, держатели, привод Z10A3000.04, кабели)',
  servoPs: SRC_CAT + '385/ (блок питания Z10NE04.., держатель блока питания Z10NG000 / Z10NG120, кабель Z10K0009, кабель синхронизации Z10K008S / 120S)'
};
/**
 * Records of the later pack fm3 (BLUMOTION for doors, TIP-ON, TIP-ON BLUMOTION, SERVO-DRIVE): { name, kind, series, … }. Everything is by the file
 * name and the geometry; what the catalogue does not say stays in `note` («уточнить»). The key is the file name without the extension.
 */
const BM = {
  '973A0600': { kind: 'damper', form: 'arm', name: 'BLUMOTION 973A на плечо петли (0600)', src: 'bm973', place: 'arm' },
  '973A0700': { kind: 'damper', form: 'arm', name: 'BLUMOTION 973A на плечо петли (0700)', src: 'bm973', place: 'arm' },
  '973A6000': { kind: 'damper', form: 'arm170', name: 'BLUMOTION 973A6000 на плечо петли 170°', src: 'bm973', place: null, note: 'для петли 170° (каталог, стр. 88 / 180); в программе нет петли 170°, в 3D не ставится' },
  '971A0500': { kind: 'damper-holder', form: 'holder', name: 'BLUMOTION 971A в крестообразном держателе 37/32 (0500)', src: 'bm971', place: 'holder' },
  '971A0700': { kind: 'damper-holder', form: 'holder', name: 'BLUMOTION 971A в крестообразном держателе 9.5/32 (0700)', src: 'bm971', place: 'holder' },
  '970.5701': { kind: 'holder', form: 'holder', name: 'Держатель BLUMOTION 970. крестообразный 9.5/32 (цинк)', src: 'bm970', place: null, note: 'держатель под врезной BLUMOTION 970.1002 (каталог, стр. 188–189); присадка и положение врезного демпфера в выписке не определены, в 3D не ставится' },
  '970.6701': { kind: 'holder', form: 'holder', name: 'Держатель BLUMOTION 970. двойной крестообразный 9.5/32 (цинк)', src: 'bm970', place: null, note: 'держатель под два BLUMOTION 970.1002 (стр. 188–189), «для распашных дверей»; в 3D не ставится' },
  '970.1002': { kind: 'damper-bored', form: 'bored', name: 'BLUMOTION 970.1002 врезной (со стороны ручки)', src: 'bm970', place: null, note: 'врезной демпфер со стороны ручки (стр. 186–187: от петли не дальше 600 мм); размеры сверления в выписке не определены, в 3D не ставится' },
  '970A1002': { kind: 'damper-bored', form: 'bored', name: 'BLUMOTION 970A1002 врезной (со стороны петли)', src: 'bm970', place: null, note: 'врезной демпфер со стороны петли (стр. 184–185: расстояние BA зависит от подъёма планки — ячейки таблицы не восстановлены); в 3D не ставится' },
  '956A1004': { kind: 'tipon-unit', form: 'long-magnet', name: 'Толкатель TIP-ON 956A длинный, с магнитом', src: 'tip', place: 'unit' },
  '956A1006': { kind: 'tipon-unit', form: 'long-bumper', name: 'Толкатель TIP-ON 956A длинный, с амортизатором', src: 'tip', place: 'unit' },
  '956.1201': { kind: 'tipon-adapter', form: 'inline-short', name: 'Адаптер TIP-ON 956.1201 (короткий толкатель 956.1004, в линию)', src: 'tipAcc', place: null, note: 'держатель короткого толкателя; модели короткого толкателя 956.1004 нет, в 3D не ставится' },
  '956A1201': { kind: 'tipon-adapter', form: 'inline-long', name: 'Адаптер TIP-ON 956A1201 (длинный толкатель, в линию)', src: 'tipAcc', place: 'adapter' },
  '956A1501': { kind: 'tipon-adapter', form: 'wing', name: 'Адаптер TIP-ON 956A1501 (крестообразный)', src: 'tipAcc', place: 'adapter', note: 'в выписке каталога 956A1501 назван «фиксирующая пластина FA», по форме модели и по магазинам — крестообразный адаптер длинного толкателя; расхождение не снято' },
  'T60.000D': { kind: 'tipon-sync-adapter', form: 'sync-adapter', name: 'Адаптер синхронизации TIP-ON BLUMOTION T60.000D (симметричный)', src: 'tipbm', place: null, note: 'по каталогу (стр. 504): «2 × T60.000D», внутренняя ширина корпуса LW ≥ 314 мм' },
  'T60.300D.22': { kind: 'tipon-sync-rod', form: 'sync-rod', name: 'Вал синхронизации TIP-ON BLUMOTION T60.300D (квадратный, под резку)', src: 'tipbm', place: null, note: 'T60.300D — «для резки по месту», длина LW − 241 мм (стр. 504); модель .22 — отрезок 64 мм, суффикс .22 не расшифрован' },
  'T60L1118W': { kind: 'tipon-sync-rod', form: 'sync-rod', name: 'Вал синхронизации TIP-ON BLUMOTION T60L1118W (1118 мм)', src: 'tipbm', place: null, note: 'длина 1118 мм по модели; назначение — по форме (квадратный вал 6 × 6), в выписке артикула нет' },
  'TIP-ON+BM+T60L7140': { kind: 'tipon-set', form: 'set', name: 'Набор TIP-ON BLUMOTION T60L7140', src: 'tipbm', place: 'set', nl: [270, 320], load: [10, 20], run: 'S1' },
  'TIP-ON+BM+T60L7540': { kind: 'tipon-set', form: 'set', name: 'Набор TIP-ON BLUMOTION T60L7540', src: 'tipbm', place: 'set', nl: [350, 600], load: [15, 40], run: 'L3', note: 'только с профилем корпуса 40 кг (каталог, стр. 504)' },
  'TIP-ON+BM+T60L7570': { kind: 'tipon-set', form: 'set', name: 'Набор TIP-ON BLUMOTION T60L7570', src: 'tipbm', place: 'set', nl: [450, 750], load: [35, 70], run: 'L5', note: 'только с направляющими 60 | 70 кг (стр. 504)' },
  'W_R+T60L7570.B': { kind: 'tipon-pair', form: 'pair', name: 'Пара TIP-ON BLUMOTION T60L7570 с валом синхронизации (вариант B)', src: 'tipbm', place: null, note: 'имя файла W_R+T60L7570.B; смысл суффикса B / D / F и «W_R» в каталоге не найден; по геометрии — левый и правый блоки и вал между ними (ширина по модели)' },
  'W_R+T60L7570.D': { kind: 'tipon-pair', form: 'pair', name: 'Пара TIP-ON BLUMOTION T60L7570 с валом синхронизации (вариант D)', src: 'tipbm', place: null, note: 'см. вариант B' },
  'W_R+T60L7570.F': { kind: 'tipon-pair', form: 'pair', name: 'Пара TIP-ON BLUMOTION T60L7570 с валом синхронизации (вариант F)', src: 'tipbm', place: null, note: 'см. вариант B' },
  'Z10A3000.04': { kind: 'servo-drive', name: 'Привод SERVO-DRIVE Z10A3000.04', src: 'servo', place: 'drive', note: 'каталог (стр. 468): привод, пластмасса TGR, с предустановленным удлинителем рычага' },
  'Z10D01E0.01': { kind: 'servo-holder', name: 'Держатель SERVO-DRIVE Z10D01E0.01 (верх / низ, горизонтальная рейка)', src: 'servo', place: 'holder', note: 'каталог (стр. 468): держатель 3a, верх / низ, горизонтальная рейка, пластмасса TGR' },
  'Z10D01EA.01': { kind: 'servo-holder', name: 'Держатель SERVO-DRIVE Z10D01EA.01 (низ / зад, вертикальная рейка)', src: 'servo', place: null, note: 'каталог (стр. 468): держатель 3b, низ / зад, вертикальная рейка, пластмасса TGR' },
  'Z10D6252': { kind: 'servo-bracket', name: 'Верхний уголок-держатель SERVO-DRIVE Z10D6252 с адаптером привода', src: 'servo', place: null, note: 'каталог (стр. 384, 478): сталь TGR, с предустановленным адаптером привода' },
  'Z10D5800.US': { kind: 'servo-bracket', name: 'Комплект креплений SERVO-DRIVE Z10D5800.US', src: 'servo', place: null, note: 'в выписке каталога артикул не найден; по форме — две боковые пластины и планка (крепление привода); суффикс .US — исполнение для США; назначение уточнить' },
  'Z10T1170A': { kind: 'servo-profile', name: 'Несущий профиль SERVO-DRIVE Z10T1170A (1170 мм, без кабеля)', src: 'servo', place: 'profile', len: 1170, note: 'каталог (стр. 468): алюминий, 1170 мм, без кабеля' },
  'Z10T720AB': { kind: 'servo-profile', name: 'Несущий профиль SERVO-DRIVE Z10T720AB', src: 'servo', place: null, note: 'в каталоге 2024–2025 профили 650 / 700 / 710 / 750 / 800 (…AA, с кабелем); Z10T720AB в выписке не найден, длина по модели 770 мм — уточнить' },
  'Z10T1143B': { kind: 'servo-rail', name: 'Горизонтальный несущий профиль SERVO-DRIVE Z10T1143B (1143 мм)', src: 'servo', place: null, len: 1143, note: 'каталог (стр. 478): горизонтальный профиль 1143 мм, алюминий, «под раскрой», для корпусов шириной 275–1200 мм' },
  'Z10K008S': { kind: 'servo-cable', name: 'Кабель синхронизации SERVO-DRIVE Z10K008S (80 мм)', src: 'servoPs', place: null, cableMm: 80, note: 'каталог (стр. 464): кабель синхронизации 80 мм (нужен при двух и более приводах); модель вместе с разъёмами 96 мм' },
  'Z10K120S': { kind: 'servo-cable', name: 'Кабель синхронизации SERVO-DRIVE Z10K120S (1200 мм)', src: 'servoPs', place: null, cableMm: 1200, note: 'каталог (стр. 464): кабель синхронизации 1200 мм; модель вместе с разъёмами 1216 мм' },
  'Z10NE04UG': { kind: 'servo-psu', name: 'Блок питания SERVO-DRIVE Z10NE04UG (США / Канада)', src: 'servoPs', place: 'psu', note: 'исполнение с вилкой США (каталог, стр. 464–468: Z10NE04UG — US/CA); для России каталог называет Z10NE04EF (BG/ET/LT/LV/RO/RU/UK), моделей нет' },
  'Z10NG120': { kind: 'servo-psu-holder', name: 'Держатель блока питания SERVO-DRIVE Z10NG120 (к стене)', src: 'servoPs', place: 'psuHolder', note: 'каталог (стр. 464, 468): держатель блока питания «к стене», WGR (Z10NG000 — «к полу», модели нет)' },
  'SD+Z10K0009': { kind: 'servo-cable-holder', name: 'Держатель кабеля SERVO-DRIVE Z10K0009', src: 'servoPs', place: null, note: 'каталог (стр. 464): держатель кабеля SERVO-DRIVE, WS' },
  'SD+Z10K0008': { kind: 'servo-part', name: 'Деталь SERVO-DRIVE Z10K0008', src: 'servoPs', place: null, note: 'в выписке каталога артикул не найден (есть Z10K008S — кабель и Z10K0009 — держатель кабеля); по форме — колпачок / гнездо 14,9 × 10 × 12 мм; назначение уточнить' },
  'SD+Z10V1000.01': { kind: 'servo-node', name: 'Соединительный узел SERVO-DRIVE Z10V1000.01', src: 'servo', place: null, note: 'каталог (стр. 468): соединительный узел Z10V100E.01 (в имени файла «0» вместо «E» — вероятно тот же узел), SZ; уточнить' },
  '993.0531': { kind: 'servo-bumper', name: 'Буфер-упор Blum 993.0531', src: 'servo', place: null, note: 'каталог (стр. 468 / 470): упоры 993.0530 (Ø 5,0) и 993.0830.01 (Ø 8,0); 993.0531 в выписке не найден; по форме — упор с головкой Ø 7,25 мм; назначение уточнить' }
};
const BM_CAD = {
  brackproco: ['servo-bracket', 'Кронштейн SERVO-DRIVE (brackproco)', 'профильный кронштейн 25,5 × 20 × 85 мм'],
  fixbracket: ['servo-bracket', 'Крепёжный кронштейн SERVO-DRIVE (fixbracket)', 'фиксирующий кронштейн 173 × 16 × 57 мм'],
  bumper: ['servo-bumper', 'Буфер SERVO-DRIVE (bumper)', 'пластина-буфер с двумя отверстиями 4 × 31 × 42 мм'],
  attachbrck: ['servo-bracket', 'Монтажный уголок SERVO-DRIVE (attachbrck)', 'монтажный уголок 161 × 110 × 166 мм']
};
/**
 * Fills the record of a file of the fm3 pack (BM): kind, name, `meta` from the geometry (frames, tips, backX), the source, the note.
 * @returns {boolean} true when the file belongs to the pack (the caller returns J)
 */
function buildBm(F, J, o, bb, size, base) {
  const cad = /^cad(\d+)_([a-z]+)_/.exec(base);
  const R = cad ? { kind: BM_CAD[cad[2]][0], name: BM_CAD[cad[2]][1], src: 'servo', place: null, note: 'файл «' + base + '» из каталога САПР Blum (номер ' + cad[1] + '): артикул Blum в имени не указан; ' + BM_CAD[cad[2]][2] + '; назначение по имени файла и форме, уточнить' } : BM[base];
  if (!R) return false;
  const meta = J.meta;
  J.art = cad ? 'уточнить' : base.replace(/^TIP-ON\+BM\+/, '').replace(/^SD\+/, '').replace(/^W_R\+/, '');
  J.series = (global.__SERIES && global.__SERIES[base]) || '';
  J.name = R.name;
  J.units = 'mm';
  const col = /^servo-psu$/.test(R.kind) ? '#d9dcdf' : /^damper|holder|tipon-unit|tipon-adapter/.test(R.kind) ? '#c7ccd1' : '#d4d7da';
  for (const m of mats(o)) J.materials[m] = { tag: 'Blum ' + (cad ? base.split('_')[1] : J.art) + ' ' + R.name.replace(/^[^ ]+ /, '').slice(0, 40), col };
  meta.kind = R.kind;
  if (R.form) meta.form = R.form;
  if (R.place) meta.place = R.place;
  meta.src = SRC_FM3[R.src];
  if (R.note) J.note = R.note;
  meta.catalogueArt = cad ? 'нет' : 'есть (имя файла = артикул)';
  const front = r1(bb.lo[1]);
  const backPlane = () => {
    const px = planes(o, 0).filter(p => p.s > 0);
    return px.length ? px[0].v : r1(bb.hi[0]);
  };
  if (R.kind === 'damper' && R.place === 'arm') {
    meta.frame = 'hinge';
    meta.tipY = front;
    meta.mount = 'в системе координат петли CLIP (X = 0 плоскость боковины, Y = 0 середина планки, Z вверх): модель выгружена в той же системе, что и петля (плечо Z ±8,6, демпфер Z ±9,1) и надевается на плечо без сдвига';
  }
  if (R.kind === 'damper-holder' || R.kind === 'holder') {
    meta.frame = 'plate';
    meta.backX = backPlane();
    meta.tipY = front;
    meta.mount = 'X = backX — задняя плоскость на внутренней грани боковины (боковина при X ≥ backX), толкатель демпфера смотрит в −Y (на дверь)';
  }
  if (R.kind === 'tipon-unit') {
    // the body sits in the tube of the inline adapter 956A1201 (axis at X = −7.25 from the panel), the front face of the body is 0.6 mm from the front of the adapter
    meta.frame = 'plate';
    meta.axis = 'y';
    meta.stroke = 38;
    meta.strokeSrc = 'каталог, стр. 192: путь выталкивания 17 мм (накладные двери до 1300 мм, петли без пружины) или 38 мм (от 1300 мм и петли с пружиной); модель — выдвинутый толкатель';
    J.origin = [7.25, 34.8, 0];
    meta.tipY = base === '956A1004' ? -73.4 : r1(bb.lo[1] - 34.8); // the tip of the plunger (the plate of 956A1004 is not counted)
    // the plunger (sleeve with the tip) is a part of its own: the file has it pushed out by the stroke, the program pulls it into the housing when the door is closed
    // (tipIn — the tip pressed in) and pushes it out when the door opens; the housing and the adapter stand still
    meta.tipIn = r1(meta.tipY + meta.stroke);
    meta.plungerNote = 'толкатель (шток с наконечником) — часть plunger: в файле выдвинут на ход (38 мм = длина штока от торца корпуса); закрыто — утоплен (tipIn), открыто — выдвинут (tipY)';
    const plunger = { id: 'plunger', tag: 'Blum ' + base + ' толкатель (шток)', select: { box: [-4, 4, -40, -0.55, -4, 4] } };
    J.parts = [plunger];
    if (base === '956A1004') {
      J.parts = [plunger,
        // `select.box` is [x0, x1, y0, y1, z0, z1] in the axes of the FILE (before origin): the plates are at Y −50 … −49.5 and −65 … −64
        { id: 'plate', tag: 'Blum 956A1004 пластина на саморезы', select: { box: [-9, 9, -50.5, -49, -9.5, 9.5] } },
        { id: 'plateAdh', tag: 'Blum 956A1004 пластина самоклеящаяся', drop: true, select: { box: [-9, 9, -65.5, -63.5, -9.5, 9.5] } }
      ];
      meta.plateY = [-50, -49.5];
      meta.plateNote = 'пластина «на саморезы» 13 × 18 × 0,5 мм (Y −50 … −49,5 файла); вторая (самоклеящаяся 15 × 15) убрана: в комплекте они альтернативны';
    }
  }
  if (R.kind === 'tipon-adapter') {
    meta.frame = 'plate';
    if (base === '956.1201') {
      J.origin = [-2.3, 37.3, 6.95];
      meta.originNote = 'файл выгружен в угловой системе: начало перенесено так, чтобы задняя плоскость лежала на X = 0 (боковина), передний торец на Y = −35,4 как у 956A1201, ось по Z = 0';
    }
    meta.backX = 0;
    meta.holeAxis = 'y';
    meta.holeX = -7.25;
    meta.mount = 'X = 0 — плоскость боковины, интерьер в −X; отверстие корпуса толкателя вдоль Y на X = −7,25; Y = −35,4 — передний торец; с шагом 32 мм по системе 32';
  }
  if (R.kind === 'tipon-set') {
    meta.frame = 'plate';
    meta.nl = R.nl;
    meta.load = R.load;
    meta.runnerUnit = R.run;
    meta.catalogue = 'каталог 2024–2025, стр. 504: NL ' + R.nl.join('–') + ' мм, нагрузка ' + R.load.join('–') + ' кг, блок ' + R.run;
    meta.mount = 'выгружен повёрнутым вокруг Y на ≈ 30° — поворот снят при импорте (meta.bake): X = 0 — плоскость боковины, интерьер в −X, Y = 0 — передний торец блока, Z = 0 — низ';
  }
  if (R.kind === 'tipon-pair') {
    meta.frame = 'plate';
    meta.mount = 'пара блоков с валом синхронизации между ними; поворот снят при импорте (meta.bake)';
  }
  if (TIPBM_ROT.test(base)) {
    const first = zlib.gunzipSync(fs.readFileSync(path.join(F.dir, 'model.obj.gz'))).toString('utf8').split('\n', 1)[0];
    if (first.startsWith('# bake ')) meta.bake = JSON.parse(first.slice(7));
  }
  if (R.kind === 'servo-psu') {
    meta.elec = { w: 72, wSrc: 'Blum d2.blum.com (BEC003, «72 watt power supply»), Würth / Blum spec sheet BZ10NE04UG2: «rated output 72 W», «nominal voltage 100–240 V», 50/60 Hz, «power cord length 2 m»; в каталоге Blum 2024–2025 (стр. 385) напряжение, мощность и ток не указаны', vin: '100–240 В', hz: '50/60', cord: 2.0, cordSrc: 'каталог, стр. 385: «output flex 2 m», сетевой шнур 1,5–1,8 м с вилкой', locatesIn: 'в шкафу (держатель к стене Z10NG120 или к полу Z10NG000), не на DIN-рейке; питание — от розетки' };
  }
  if (R.kind === 'servo-psu-holder') meta.mount = 'держатель блока питания к стене (WGR): монтаж на заднюю стенку / боковину корпуса';
  if (R.kind === 'servo-profile' || R.kind === 'servo-rail') meta.len = R.len;
  if (R.kind === 'servo-cable') meta.cableMm = R.cableMm;
  if (R.kind === 'servo-drive' || R.kind === 'servo-holder' || R.kind === 'servo-profile') {
    meta.frame = 'wall';
    meta.wallY = 14;
    meta.mount = 'Z10-детали выгружены в одной системе: плоскость стены Y = 14 (задняя плоскость профиля и держателей), интерьер корпуса в −Y, X вдоль ширины, Z вверх';
  }
  return true;
}

/**
 * The reach of a hinge over its swing (fd9): the vertices of the parts (cup — rides with the door, arm — stays, the two links turn about the pins of the arm) are moved
 * by the same four-bar as the program (hw-models.js hwKinT / hwHingePose) for every degree from 0 to min(meta.angle, 95). Returns { reachIn, back, swing }: the largest
 * −X and the largest Y − doorY of any vertex over the swing (without kinematics — of the closed pose).
 */
function hingeSwing(o, J, meta, bb) {
  const closed = { reachIn: -bb.lo[0], back: bb.hi[1] - meta.doorY, swing: 0 };
  const kin = meta.kin;
  if (!kin || !J.parts || !J.parts.length) return closed;
  const pin = id => kin.pins.find(p => p.id === id).p;
  const A = pin('armA'),
    B = pin('armB'),
    Ca = pin('cupA'),
    Cb = pin('cupB');
  const la = Math.hypot(A[0] - Ca[0], A[1] - Ca[1]),
    lb = Math.hypot(B[0] - Cb[0], B[1] - Cb[1]);
  const solve = (phi, sg) => {
    const c = Math.cos(phi),
      s = Math.sin(phi);
    const rot = p => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
    const ra = rot(Ca),
      rb = rot(Cb);
    const P1 = [A[0] - ra[0], A[1] - ra[1]],
      P2 = [B[0] - rb[0], B[1] - rb[1]];
    const dx = P2[0] - P1[0],
      dy = P2[1] - P1[1],
      d = Math.hypot(dx, dy);
    if (d > la + lb || d < Math.abs(la - lb) || d < 1e-9) return null;
    const a = (la * la - lb * lb + d * d) / (2 * d),
      h = Math.sqrt(Math.max(0, la * la - a * a));
    return [P1[0] + (a * dx) / d - (sg * h * dy) / d, P1[1] + (a * dy) / d + (sg * h * dx) / d];
  };
  const n = t => (t ? Math.hypot(t[0], t[1]) : 1e9);
  const sg = n(solve(0, 1)) <= n(solve(0, -1)) ? 1 : -1;
  // vertices of every part (the same selection as the baker: connected parts per material)
  const pv = {};
  const byMat = {};
  for (const pt of J.parts) {
    const m = pt.select.mat;
    if (!byMat[m]) byMat[m] = bakerComps({ V: o.V, F: o.F.filter(f => f.m === m) });
    const sub = o.F.filter(f => f.m === m);
    for (const ci of pt.select.comp) {
      const c = byMat[m][ci];
      (pv[pt.id] = pv[pt.id] || []);
      for (const k of c.fi) for (const j of sub[k].ix) pv[pt.id].push(o.V[j]);
    }
  }
  if (!pv.cup || !pv.arm || !pv.linkA || !pv.linkB) return closed;
  const top = Math.min(meta.angle || 110, 95);
  const out = { reachIn: -Infinity, back: -Infinity, swing: top };
  const take = v => {
    out.reachIn = Math.max(out.reachIn, -v[0]);
    out.back = Math.max(out.back, v[1] - meta.doorY);
  };
  for (let deg = 0; deg <= top; deg++) {
    const phi = (deg * Math.PI) / 180,
      t = solve(phi, sg);
    if (!t) return closed;
    const c = Math.cos(phi),
      s = Math.sin(phi);
    for (const v of pv.arm) take(v);
    for (const v of pv.cup) take([c * v[0] - s * v[1] + t[0], s * v[0] + c * v[1] + t[1]]);
    for (const [nm, Ap, Cp] of [['linkA', A, Ca], ['linkB', B, Cb]]) {
      const X = c * Cp[0] - s * Cp[1] + t[0],
        Y = s * Cp[0] + c * Cp[1] + t[1];
      const th = Math.atan2(Y - Ap[1], X - Ap[0]) - Math.atan2(Cp[1] - Ap[1], Cp[0] - Ap[0]);
      const ct = Math.cos(th),
        st = Math.sin(th);
      for (const v of pv[nm]) take([Ap[0] + ct * (v[0] - Ap[0]) - st * (v[1] - Ap[1]), Ap[1] + st * (v[0] - Ap[0]) + ct * (v[1] - Ap[1])]);
    }
  }
  return out;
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
  {
    const base0 = name;
    if (buildBm(F, J, o, bb, size, base0)) return J;
  }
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
    // fd9: how far the hinge with its plate reaches into the carcass from the inner face of the panel (reachIn, −X of the frame) and behind the inner face of the
    // door (back, Y of the frame from doorY) over the whole swing 0 … min(meta.angle, 95°) (the links swing deeper than the closed pose: hingeSwing); reachClosed —
    // the closed pose. Measured on the vertices of the file; hwHingeEnvelope (furniture/hw-models.js) adds the plate
    if (meta.frame === 'plate' && meta.doorY !== undefined) {
      const sw = hingeSwing(o, J, meta, bb);
      meta.env = { reachIn: r1(sw.reachIn), back: r1(sw.back), reachClosed: r1(-bb.lo[0]), swing: sw.swing };
      meta.envSrc = 'по вершинам файла петли: закрытое положение и поворот четырёхзвенника до ' + sw.swing + '° (шаг 1°); планка — в hwHingeEnvelope по meta.height и meta.size';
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
      // fh6: the runner is three moving parts (the file has them as separate bodies, numbered as the baker does, per material):
      // cab — the rail on the side panel (mat0, body 0: 387 mm, the plate at X ≈ 82); mid — the middle rail (mat0, body 3: 444 faces, Y 93…532);
      // drw — the carriage with the front locking device and the rear hook (the rest). The file is the closed pose, the front at Y = 0,
      // the panel plane X = backX; axes: the interior goes to −Y as in the drawer models (the front at Y = 0, the back at −545)
      const tag = k => 'Blum Tandem 563 направляющая, ' + k;
      J.parts = [
        { id: 'cab', tag: tag('корпусная часть'), select: { mat: 'mat0', comp: [0] } },
        { id: 'mid', tag: tag('средняя часть'), select: { mat: 'mat0', comp: [3] } },
        { id: 'drw', tag: tag('кареточная часть'), select: {} }
      ];
      J.axes = ['x', '-y', 'z'];
      meta.backX = r1(bb.hi[0]);
      meta.roles = { cab: 'неподвижная, на боковине', mid: 'средняя, ход 1/2', drw: 'кареточная, едет с ящиком, ход полный' };
      meta.rolesNote = 'роли по геометрии: связные тела файла (корпусная шина 0…387 мм, средняя 93…532, каретка 64…545 с передним фиксатором и задним крючком); каталог Blum не проверялся — условно';
      // fr1: the heights of the runner for the drawer box: the box stands on the carriage (the outer underside of the box = the top of the carriage `top.drw`);
      // the carriage is every body that is neither the rail nor the middle rail, without the rear hook (the bodies that begin behind y = 520: they go into the back wall of the box);
      // the rail on the panel is the plate against the panel (z 0 … top.cab), the screws of the rail are in the middle of that plate (`holeZ`: the model has no holes, a convention)
      const comps = bakerComps(readObj(path.join(F.dir, 'model.obj.gz')));
      const carr = comps.filter((c, i) => i !== 0 && i !== 3 && c.lo[1] < 520);
      meta.top = { cab: r1(comps[0].hi[2]), mid: r1(comps[3].hi[2]), drw: r1(Math.max(...carr.map(c => c.hi[2]))) };
      meta.holeZ = r1(comps[0].hi[2] / 2);
      meta.topNote = 'fr1: верх каретки (drw, без заднего крючка) — опора дна ящика: низ корпуса ящика снаружи стоит на этой высоте над низом шины; винты шины — по середине пластины у боковины (отверстий в модели нет)';
      meta.nlModel = 533.4;
      meta.stretch = [100, 500];
      meta.stretchNote = 'условность: между 100 и 500 мм длины шины растягиваются / сжимаются до нужной NL, передний фиксатор и задний крючок не меняются';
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
