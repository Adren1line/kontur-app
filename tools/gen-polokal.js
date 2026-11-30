// Generator of model.json for the Poloplast POLO-KAL NG sewer fittings (models/src/plumbing/sfit/poloplast-<article>/): the table below holds the kind
// of every fitting, its diameters, the ports (tip, outward direction, socket / spigot) and the depths; every number was measured on the geometry of the
// OBJ (mm, Z up, axes kept) and --check proves it again (the tip of every port must be the extreme of the vertices on its axis), so nothing is typed blindly.
// Usage: node tools/gen-polokal.js [--check] [--list].  Writes models/src/plumbing/sfit/poloplast-<art>/model.json (docs/MODELS.md, «Фитинги POLO-KAL NG»).
// Depths: the socket depth is the distance from the tip of the socket to the plane where the bore reaches the pipe diameter (the pipe stops there; «по модели»,
// the long socket 02334 — E from the technical manual p. 33); the spigot seat is where the socket of the pipe stops on the spigot (collar of the plug / shoulder of
// the long socket, «по модели»). Sizes of the fittings are not given in the documentation of Poloplast (База знаний Контур/10 Производители/Poloplast).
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
const SOCK = { 50: 48.9, 90: 58.2, 110: 66 };
const SEAT = { 40: 32.5, 50: 37, 90: 47, 110: 51.7 };
const UP = [0, 0, 1],
  DOWN = [0, 0, -1];

/** A port: id, DN, kind (sock / spig), tip, outward direction, depth (stop of the pipe: from the tip inward). */
const pt = (id, d, kind, p, dir, stop, n) => ({ id, d, kind, p, dir, stop, n });
const spig = (id, d, p, dir, seat) => pt(id, d, 'spig', p, dir, seat, `Ø${d}, гладкий конец: в раструб трубы на ${seat} мм`);
const sock = (id, d, p, dir, depth) => pt(id, d, 'sock', p, dir, depth, `Ø${d}, раструб: труба упирается на ${depth} мм`);

/** The table: art → { fit, name, ports, c (the point of the model that stands at the vertex of the pipes), cBy (the same by the port that gets the pipe) }. */
const TABLE = [
  { art: '02321', fit: 'cap', name: 'Заглушка DN40 PKM', ports: [spig('a', 40, [0, 0, 0], DOWN, SEAT[40])], c: [0, 0, SEAT[40]] },
  { art: '02322', fit: 'cap', name: 'Заглушка DN50 PKM', ports: [spig('a', 50, [0, 0, 0], DOWN, SEAT[50])], c: [0, 0, SEAT[50]] },
  { art: '02327', fit: 'cap', name: 'Заглушка DN90 PKM', ports: [spig('a', 90, [0, 0, 0], DOWN, SEAT[90])], c: [0, 0, SEAT[90]] },
  { art: '02324', fit: 'cap', name: 'Заглушка DN110 PKM', ports: [spig('a', 110, [0, 0, 0], DOWN, SEAT[110])], c: [0, 0, SEAT[110]] },
  {
    art: '02357',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN40×½″',
    ports: [spig('a', 40, [0, 0, 0], DOWN, 31.5), pt('thr', 15, 'thr', [0, 0, 50.9], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')],
    c: [0, 0, 31.5]
  },
  {
    art: '02358',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN50×½″',
    ports: [spig('a', 50, [0, 0, 0], DOWN, 32.5), pt('thr', 15, 'thr', [0, 0, 51.9], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')],
    c: [0, 0, 32.5]
  },
  {
    art: '02387',
    fit: 'cond',
    thr: '1/2″',
    name: 'Конденсатосборник DN110×½″',
    ports: [spig('a', 110, [0, 0, 0], DOWN, 55), pt('thr', 15, 'thr', [0, 0, 74.6], UP, 0, 'резьба ½″ (ниппель): подвод конденсата')],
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
    ports: [spig('a', 110, [0, 0, 0], DOWN, 80), pt('b', 110, 'sock', [0, 0, 243], UP, 110, 'Ø110, длинный раструб: труба входит на E = 110 мм (техруководство, стр. 33)')],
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

/** Vertices of an OBJ in mm. */
function readVerts(dir) {
  const V = [];
  const f = path.join(dir, 'model.obj');
  const txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : require('zlib').gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
  for (const l of txt.split('\n'))
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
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
    if (Math.abs(mx) > 0.4) err.push(`${t.art} ${p.id}: the extreme of the geometry is ${r2(mx)} mm from the tip of the table`);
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
    materials[m] = { tag, col: black && t.fit !== 'cap' ? SEAL : kd[0] > 0.8 && t.fit !== 'cap' ? '#e9ebeb' : BODY };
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
    materials,
    parts: [],
    meta: {
      fit: t.fit,
      dn,
      ...(t.thr ? { thr: t.thr } : {}),
      ...(t.hand ? { hand: t.hand } : {}),
      c: t.c,
      ...(t.cBy ? { cBy: t.cBy } : {}),
      pipe: t.ports.filter(p => p.kind !== 'thr').map(p => ({ id: p.id, d: p.d, kind: p.kind, stop: p.stop })),
      src: fs.readFileSync(path.join(dir, 'NAME.txt'), 'utf8').split(/\r?\n/)[0].trim()
    },
    ports: t.ports.map(p => ({ id: p.id, s: 'k', d: p.d, p: p.p, dir: p.dir, n: p.n, ...(p.kind === 'thr' ? { thr: t.thr } : {}) }))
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
