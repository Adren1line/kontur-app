// Import of the Poloplast POLO-KAL NG models of the customer (ImageToStl, OBJ + MTL, mm, Z up) into models/src/plumbing/sfit/poloplast-<article>/:
// NAME.txt (the name of the upload without its number), model.obj.gz (the line mtllib → model.mtl), model.mtl. The geometry is kept as it came, including the eccentric
// reducers PKR / PKRK (the small end is offset by meta.ecc along +Z of the model, the flat side of the reducer is +Z): the program puts the reducer so that the flat side is the
// bottom of the pipes (plumbing/sewer-fit.js). Only the old option --concentric (the small end moved onto the axis of the big one, a note in NAME.txt) is left for experiments.
// docs/MODELS.md, «Фитинги POLO-KAL NG».
// Usage: node tools/pk-import.js <inbox> [--concentric]    (the inbox holds the folders «<upload number>_<article> <name>/» with the .obj and .mtl)
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const BASE = path.join(ROOT, 'models', 'src', 'plumbing', 'sfit');
/** Reducers whose small end is moved onto the axis: article → the x that separates the big part from the small one (for the one-piece models) or 'comp' (separate bodies). */
const REDUCERS = { '02284': 86, '02282': 56, '02292': 'comp', '02290': 'comp' };

/** Connected components of the faces of one material (vertices welded by position): vertex index → component number. */
function components(V, F) {
  const key = i => V[i].map(c => Math.round(c * 1e3)).join(',');
  const par = new Map();
  const find = a => {
    while (par.get(a) !== a) {
      par.set(a, par.get(par.get(a)));
      a = par.get(a);
    }
    return a;
  };
  const add = a => {
    if (!par.has(a)) par.set(a, a);
    return a;
  };
  for (const f of F) {
    const r = find(add(key(f[0])));
    for (const i of f) par.set(find(add(key(i))), r);
  }
  return i => find(key(i));
}
/** Moves the small part of an eccentric reducer onto the axis of the big one; returns { text, ecc }. */
function concentric(text, art) {
  const V = [],
    F = [],
    M = [];
  let mat = '';
  const lines = text.split('\n');
  lines.forEach(l => {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('usemtl')) mat = l.split(/\s+/)[1];
    else if (l.startsWith('f ')) {
      F.push(
        l
          .trim()
          .split(/\s+/)
          .slice(1)
          .map(t => parseInt(t, 10) - 1)
      );
      M.push(mat);
    }
  });
  // the offset: the centre of the sealing ring (mat1) of the small socket
  const ring = new Set();
  F.forEach((f, i) => M[i] === 'mat1' && f.forEach(k => ring.add(k)));
  const zs = [...ring].map(i => V[i][2]);
  const ecc = Math.round(((Math.min(...zs) + Math.max(...zs)) / 2) * 10) / 10;
  const small = new Set(ring);
  if (REDUCERS[art] === 'comp') {
    const F0 = F.filter((f, i) => M[i] === 'mat0');
    const comp = components(V, F0);
    const minx = new Map();
    for (const f of F0)
      for (const i of f) minx.set(comp(i), Math.min(minx.has(comp(i)) ? minx.get(comp(i)) : 1e9, V[i][0]));
    for (const f of F0) for (const i of f) if (minx.get(comp(i)) > 25) small.add(i);
  } else V.forEach((v, i) => v[0] >= REDUCERS[art] && small.add(i));
  let k = 0;
  const out = lines.map(l => {
    if (!l.startsWith('v ')) return l;
    const i = k++;
    if (!small.has(i)) return l;
    const a = l.split(/\s+/);
    return `v ${a[1]} ${a[2]} ${(+a[3] - ecc).toFixed(8)}`;
  });
  return { text: out.join('\n'), ecc };
}
function main() {
  const inbox = process.argv[2];
  if (!inbox) return console.log('Usage: node tools/pk-import.js <inbox> [--concentric]');
  const conc = process.argv.includes('--concentric');
  let n = 0;
  for (const d of fs.readdirSync(inbox).sort()) {
    const m = /^\d+_(\d{5}) (.+)$/.exec(d);
    if (!m) continue;
    const dir = path.join(inbox, d);
    const obj = fs.readdirSync(dir).find(f => f.endsWith('.obj')),
      mtl = fs.readdirSync(dir).find(f => f.endsWith('.mtl'));
    if (!obj || !mtl) continue;
    const out = path.join(BASE, 'poloplast-' + m[1]);
    fs.mkdirSync(out, { recursive: true });
    let text = fs.readFileSync(path.join(dir, obj), 'utf8').replace(/^mtllib .*$/m, 'mtllib model.mtl');
    let name = `${m[1]} ${m[2]}`;
    if (REDUCERS[m[1]] && conc) {
      const r = concentric(text, m[1]);
      text = r.text;
      name += `\nправка: малый конец перенесён на ось большого (эксцентриситет ${r.ecc} мм убран)`;
    }
    fs.writeFileSync(path.join(out, 'model.obj.gz'), zlib.gzipSync(Buffer.from(text), { level: 9 }));
    fs.writeFileSync(path.join(out, 'model.mtl'), fs.readFileSync(path.join(dir, mtl)));
    fs.writeFileSync(path.join(out, 'NAME.txt'), name);
    n++;
  }
  console.log(`pk-import: ${n} models → ${path.relative(ROOT, BASE)}`);
}
if (require.main === module) main();
module.exports = { concentric };
