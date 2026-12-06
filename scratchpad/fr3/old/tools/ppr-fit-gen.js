// Generator of model.json for the PPR (polypropylene) pipe fittings (models/src/plumbing/fit/ppr-*): the socket fittings of the
// owner's pack are not a manufacturer series (no brand, no article): they draw the elbows, tees, couplings and reducers of PPR pipes
// (plumbing/pipe-fit.js). The ports, the point where the axes meet and the pipe stops are found in the geometry of every model
// (the rings of the sockets on the end planes, the ledge inside the bore), nothing is typed by hand except the list below.
// Usage: node tools/ppr-fit-gen.js [--check] [--list]            model.json from the model.obj.gz of every ppr-* folder
//        node tools/ppr-fit-gen.js --import <inbox sp dir>        copies the sources of the list below (once, from the pack)
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'models/src/plumbing/fit');
const r2 = x => Math.round(x * 100) / 100;
/** Standard outer diameters of PPR pipes, mm. */
const STD = [16, 20, 25, 32, 40, 50, 63];
const nom = bore => STD.reduce((b, s) => (Math.abs(s - bore) < Math.abs(b - bore) ? s : b), STD[0]);
const AX = { x: 0, y: 1, z: 2 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, t) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => add([0, 0, 0], a, 1 / (len(a) || 1));

/**
 * The models of the pack. n — the number on the sheet of the pack (sp/all.json: index + 1), kind — the kind of the fitting
 * (meta.fit), name — the name of the card, ports — the end planes of the sockets in the axes of the file (face '+x' …; the
 * second pipe port of a tee is its branch), brass — the materials that keep their own colour (the thread parts), thr — the thread.
 */
const LIST = [
  { n: 48, id: 'ppr-elbow-20', kind: 'pelbow', name: 'Уголок PPR 90° Ø20', ports: ['z-', 'y+'] },
  { n: 261, id: 'ppr-elbow-25', kind: 'pelbow', name: 'Уголок PPR 90° Ø25', ports: ['y+', 'z+'] },
  { n: 51, id: 'ppr-elbow45-20', kind: 'pelbow45', name: 'Уголок PPR 45° Ø20', ports: ['z-'] },
  { n: 264, id: 'ppr-elbow45-25', kind: 'pelbow45', name: 'Уголок PPR 45° Ø25', ports: ['y+'] },
  { n: 49, id: 'ppr-tee-20', kind: 'ptee', name: 'Тройник PPR Ø20', ports: ['z-', 'y+', 'z+'] },
  { n: 322, id: 'ppr-tee-25', kind: 'ptee', name: 'Тройник PPR Ø25', ports: ['x-', 'z+', 'x+'] },
  { n: 153, id: 'ppr-tee-25x20', kind: 'ptee', name: 'Тройник PPR Ø25×Ø20 (переходной)', ports: ['x-', 'z+', 'x+'] },
  { n: 154, id: 'ppr-tee-32x20', kind: 'ptee', name: 'Тройник PPR Ø32×Ø20 (переходной)', ports: ['x-', 'z+', 'x+'] },
  { n: 145, id: 'ppr-tee-32x25', kind: 'ptee', name: 'Тройник PPR Ø32×Ø25 (переходной)', ports: ['x-', 'z+', 'x+'] },
  { n: 314, id: 'ppr-coupling-20', kind: 'pcoupling', name: 'Муфта PPR Ø20', ports: ['z-', 'z+'] },
  { n: 313, id: 'ppr-coupling-25', kind: 'pcoupling', name: 'Муфта PPR Ø25', ports: ['z-', 'z+'] },
  { n: 311, id: 'ppr-coupling-32', kind: 'pcoupling', name: 'Муфта PPR Ø32', ports: ['z-', 'z+'] },
  { n: 309, id: 'ppr-coupling-40', kind: 'pcoupling', name: 'Муфта PPR Ø40', ports: ['z-', 'z+'] },
  { n: 307, id: 'ppr-coupling-50', kind: 'pcoupling', name: 'Муфта PPR Ø50', ports: ['z-', 'z+'] },
  { n: 202, id: 'ppr-reducer-25x20', kind: 'preducer', name: 'Муфта PPR переходная Ø25×Ø20', ports: ['x+', 'x-'] },
  { n: 183, id: 'ppr-reducer-32x25', kind: 'preducer', name: 'Муфта PPR переходная Ø32×Ø25', ports: ['x+', 'x-'] },
  { n: 182, id: 'ppr-reducer-32x20', kind: 'preducer', name: 'Муфта PPR переходная Ø32×Ø20', ports: ['x+', 'x-'] },
  { n: 168, id: 'ppr-reducer-40x32', kind: 'preducer', name: 'Муфта PPR переходная Ø40×Ø32', ports: ['x+', 'x-'] },
  { n: 166, id: 'ppr-reducer-40x20', kind: 'preducer', name: 'Муфта PPR переходная Ø40×Ø20', ports: ['x+', 'x-'] },
  {
    n: 255,
    id: 'ppr-elbowf-20',
    kind: 'pelbowf',
    name: 'Уголок PPR Ø20 с внутренней резьбой ½″',
    ports: ['z-', 'y-'],
    brass: ['mat45', 'mat55'],
    thr: '1/2'
  },
  {
    n: 263,
    id: 'ppr-elbowf-25',
    kind: 'pelbowf',
    name: 'Уголок PPR Ø25 с внутренней резьбой ½″',
    ports: ['z-', 'x-'],
    brass: ['mat45', 'mat55'],
    thr: '1/2'
  },
  {
    n: 304,
    id: 'ppr-walle-20',
    kind: 'pwalle',
    name: 'Водорозетка PPR Ø20 с внутренней резьбой ½″',
    ports: ['y-', 'z+'],
    brass: ['mat53', 'mat58'],
    thr: '1/2'
  }
];

/** Vertices and the materials of faces of an OBJ (gz allowed). */
function readObj(file) {
  const txt = file.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(file)).toString('utf8') : fs.readFileSync(file, 'utf8');
  const V = [],
    mats = {};
  let m = '';
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('usemtl')) m = l.split(/\s+/)[1].trim();
    else if (l.startsWith('f ')) mats[m] = (mats[m] || 0) + 1;
  }
  return { V, mats };
}
/** An end plane of the model: { p (centre of the ring), dir (outward), ro, ri (the bore at the mouth) }. */
function face(V, f) {
  const i = AX[f[0]],
    s = f[1] === '+' ? 1 : -1,
    o = [0, 1, 2].filter(k => k !== i);
  const ext = s > 0 ? Math.max(...V.map(v => v[i])) : Math.min(...V.map(v => v[i]));
  const ring = V.filter(v => Math.abs(v[i] - ext) < 0.3);
  const c = o.map(k => (Math.min(...ring.map(v => v[k])) + Math.max(...ring.map(v => v[k]))) / 2);
  const p = [0, 0, 0];
  p[i] = ext;
  p[o[0]] = c[0];
  p[o[1]] = c[1];
  const rad = ring.map(v => Math.hypot(v[o[0]] - c[0], v[o[1]] - c[1]));
  const ro = Math.max(...rad);
  // the bore at the mouth: the innermost ring that has at least half of the vertices of a circle (a noisy single vertex does not count)
  const cl = {};
  for (const r of rad) if (r > 0.6 * ro) cl[Math.round(r * 2) / 2] = (cl[Math.round(r * 2) / 2] || 0) + 1;
  const ring0 = Object.keys(cl)
    .map(Number)
    .filter(r => cl[r] >= 36)
    .sort((a, b) => a - b)[0];
  const ri = ring0 !== undefined ? Math.min(...rad.filter(r => Math.abs(r - ring0) <= 0.25)) : Math.min(...rad.filter(r => r > 0.6 * ro));
  const dir = [0, 0, 0];
  dir[i] = s;
  return { p, dir, ro, ri };
}
/**
 * Depth of the stop ledge of a socket: from the mouth inward the bore keeps its radius, then the wall turns to the axis (the first vertices that are nearer to
 * the axis than the bore less 1 mm). Only the vertices inside the arm count (not farther than lim from the mouth).
 */
function ledge(V, pt, lim) {
  const back = [-pt.dir[0], -pt.dir[1], -pt.dir[2]];
  let best = Infinity;
  for (const v of V) {
    const q = sub(v, pt.p),
      along = dot(q, back);
    if (along < 1 || along > lim) continue;
    const rad = len(add(q, back, -along));
    if (rad < pt.ri - 1 && along < best) best = along;
  }
  return isFinite(best) ? best : null;
  return best;
}
/** Closest point of two axis lines (the point where the pipe axes of a fitting meet). */
function meet(a, b) {
  const w = sub(a.p, b.p),
    A = dot(a.dir, a.dir),
    B = dot(a.dir, b.dir),
    C = dot(b.dir, b.dir),
    D = dot(a.dir, w),
    E = dot(b.dir, w);
  const den = A * C - B * B;
  const s = (B * E - C * D) / den;
  return add(a.p, a.dir, s);
}
/** Geometry of one entry: ports, c (the point where the axes meet), stops. */
function analyze(L, V) {
  const P = L.ports.map(f => face(V, f));
  let c,
    ps = P;
  if (L.kind === 'pelbow45') {
    // symmetric elbow: arm L from c to the mouth; the other mouth is turned by 45°; L from the extent of the box along the axis of the first port
    const a = P[0],
      i = a.dir.findIndex(x => x !== 0),
      s = a.dir[i],
      o = [0, 1, 2].filter(k => k !== i);
    const ext = -s > 0 ? Math.max(...V.map(v => v[i])) : Math.min(...V.map(v => v[i]));
    const far = Math.abs(ext - a.p[i]);
    const Larm = (far - a.ro * Math.SQRT1_2) / (1 + Math.SQRT1_2);
    // the side where the box leaves the ring of the first port
    let side = null,
      best = 0;
    for (const k of o) {
      const hi = Math.max(...V.map(v => v[k])) - a.p[k],
        lo = a.p[k] - Math.min(...V.map(v => v[k]));
      if (Math.abs(hi - lo) > best) {
        best = Math.abs(hi - lo);
        side = [k, hi > lo ? 1 : -1];
      }
    }
    c = add(a.p, a.dir, -Larm);
    const dB = [0, 0, 0];
    dB[i] = -s * Math.SQRT1_2;
    dB[side[0]] = side[1] * Math.SQRT1_2;
    const pB = add(c, dB, Larm);
    ps = [a, { p: pB, dir: dB, ro: a.ro, ri: a.ri }];
  } else if (L.kind === 'pcoupling' || L.kind === 'preducer') {
    c = add(P[0].p, sub(P[1].p, P[0].p), 0.5);
  } else if (L.kind === 'ptee') {
    c = meet(P[0], P[1]); // a: the run, b: the branch
  } else c = meet(P[0], P[1]);
  // a coupling is symmetric: the second socket is taken from the first (the ring of its end plane may be a rough polygon)
  if (L.kind === 'pcoupling') ps = [ps[0], { ...ps[0], p: ps[1].p, dir: ps[1].dir }];
  const out = ps.map((q, k) => {
    const Lm = len(sub(q.p, c));
    const pipe = !(L.kind === 'pelbowf' || L.kind === 'pwalle') || k === 0;
    // a model without a ledge in the bore (a hollow tee): the pipe stops where it would touch the other pipe — at the radius of the bore from the point c
    const lg = pipe ? ledge(V, q, Lm + 1) : 0;
    const depth = lg === null ? Lm - q.ri : lg;
    return { ...q, Lm, depth, stop: pipe ? Lm - depth : 0, pipe, free: lg === null };
  });
  return { c, ports: out };
}
const ID = ['a', 'b', 'c'];
/** model.json of an entry (the lists of the materials come from the OBJ). */
function buildJson(L, obj) {
  const { V, mats } = obj;
  let A;
  try {
    A = analyze(L, V);
  } catch (e) {
    throw new Error(L.id + ': ' + e.message);
  }
  // the tee: ports in the order of the file list [run, branch, run] → ids a, b, c; the elbow of the 45° turn: a, b
  const ports = A.ports.map((q, k) => ({
    id: ID[k],
    s: '',
    d: q.pipe ? nom(2 * q.ri) : 0,
    p: q.p.map(r2),
    dir: q.dir.map(x => Math.round(x * 10000) / 10000),
    n: q.pipe ? `труба Ø${nom(2 * q.ri)}` : `резьба ${L.thr === '1/2' ? '½″' : L.thr}`,
    ...(q.pipe ? {} : { thr: L.thr })
  }));
  const pp = A.ports.filter(q => q.pipe);
  // a reducer: the small pipe meets the large one at the step (the plane where the bore of the large socket ends)
  if (L.kind === 'preducer') {
    pp[1].stop = -pp[0].stop;
    pp[1].depth = pp[1].Lm - pp[1].stop;
    pp[1].free = false;
  }
  const materials = {};
  for (const m of Object.keys(mats).sort()) {
    const br = (L.brass || []).includes(m);
    materials[m] = br ? { tag: 'Резьбовая вставка, латунь', col: '#c8a24a' } : { tag: 'PPR', ppr: true };
  }
  const meta = {
    fit: L.kind,
    mat: 'ppr',
    d: pp.map(q => nom(2 * q.ri)),
    bore: pp.map(q => r2(2 * q.ri)),
    c: [0, 0, 0],
    pipe: pp.map((q, k) => ({ id: ID[A.ports.indexOf(q)], d: nom(2 * q.ri), bore: r2(2 * q.ri), depth: r2(q.depth), stop: r2(q.stop), ...(q.free ? { free: true } : {}) })),
    ...(L.kind === 'pelbow45' ? { turn: 45 } : L.kind === 'pelbow' || L.kind === 'pelbowf' || L.kind === 'pwalle' ? { turn: 90 } : {}),
    ...(L.thr ? { thr: L.thr } : {})
  };
  return {
    id: L.id,
    section: 'plumbing',
    type: 'fit',
    brand: '—',
    series: '',
    art: '—',
    name: L.name,
    default: false,
    source: `PPR socket fitting of the owner's pack (sheet number ${L.n}), mm, axes of the file kept; no brand, no article; ports, point c and stops are found by tools/ppr-fit-gen.js`,
    units: 'mm',
    axes: ['x', 'y', 'z'],
    origin: A.c.map(r2),
    materials,
    parts: [],
    meta,
    ports
  };
}
/** Copies the sources of the list (obj → obj.gz, mtl without textures, NAME.txt with the origin of the model) from the pack. */
function importPack(sp) {
  const all = JSON.parse(fs.readFileSync(path.join(sp, 'all.json'), 'utf8'));
  for (const L of LIST) {
    const [src, o] = all[L.n - 1];
    const from = path.join(sp, o.id),
      to = path.join(DIR, L.id);
    fs.mkdirSync(to, { recursive: true });
    fs.writeFileSync(path.join(to, 'model.obj.gz'), zlib.gzipSync(fs.readFileSync(path.join(from, 'model.obj')), { level: 9 }));
    const mtl = fs
      .readFileSync(path.join(from, 'model.mtl'), 'utf8')
      .split(/\r?\n/)
      .filter(l => !/^map_/.test(l.trim()))
      .join('\n');
    fs.writeFileSync(path.join(to, 'model.mtl'), mtl);
    fs.writeFileSync(path.join(to, 'NAME.txt'), `${L.name}\nисточник: ${src} / ${o.id}, лист ${L.n}, ${o.size.join('×')} мм\n`);
  }
  console.log(LIST.length + ' models copied');
}
function main() {
  const args = process.argv.slice(2);
  const ii = args.indexOf('--import');
  if (ii >= 0) return importPack(args[ii + 1]);
  let bad = 0;
  for (const L of LIST) {
    const dir = path.join(DIR, L.id);
    const J = buildJson(L, readObj(path.join(dir, 'model.obj.gz')));
    const text = JSON.stringify(J, null, 2) + '\n';
    const f = path.join(dir, 'model.json');
    if (args.includes('--list'))
      console.log(L.id.padEnd(20), L.kind.padEnd(10), JSON.stringify(J.meta.pipe), 'org', J.origin.join(','));
    else if (args.includes('--check')) {
      if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) {
        console.error('outdated: ' + path.relative(ROOT, f));
        bad++;
      }
    } else fs.writeFileSync(f, text);
  }
  if (bad) {
    console.error(bad + ' model.json are not up to date (node tools/ppr-fit-gen.js)');
    process.exit(1);
  }
  if (!args.includes('--list')) console.log(LIST.length + ' model.json ' + (args.includes('--check') ? 'are up to date' : 'written'));
}
if (require.main === module) main();
module.exports = { LIST, buildJson, readObj };
