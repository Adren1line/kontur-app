// First look at a manufacturer model (OBJ): units, axes, materials, connected parts, suspicious extras (a wall or a floor
// that came with the file) and preview pictures — so that a model of a known type is added by filling its model.json only.
// Usage: node tools/model-inspect.js <model.obj> [--units mm|cm|m|in] [--png <dir>]   (docs/MODELS.md, step 2)
'use strict';
const fs = require('fs');
const path = require('path');

/** Reads an OBJ: vertices, faces with their material and object name. */
function readObj(file) {
  const V = [],
    F = [];
  let mat = '',
    obj = '';
  const txt = file.endsWith('.gz')
    ? require('zlib').gunzipSync(fs.readFileSync(file)).toString('utf8')
    : fs.readFileSync(file, 'utf8');
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('usemtl')) mat = l.split(/\s+/)[1] || '';
    else if (l.startsWith('o ') || l.startsWith('g ')) obj = l.slice(2).trim();
    else if (l.startsWith('f ')) {
      const ix = l
        .split(/\s+/)
        .slice(1)
        .filter(Boolean)
        .map(t => {
          const i = parseInt(t, 10);
          return i > 0 ? i - 1 : V.length + i;
        });
      F.push({ ix, mat, obj });
    }
  }
  return { V, F };
}
/** Guesses the units from the overall size: a product of 0.05–3 is in metres, of 5–300 in cm, else mm; returns the scale to mm. */
function guessUnits(ext) {
  const m = Math.max(...ext);
  if (m < 3) return { units: 'm', k: 1000 };
  if (m < 30) return { units: 'cm (проверить)', k: 10 };
  return { units: 'mm', k: 1 };
}
/** Bounding box of a set of points: [x0,x1,y0,y1,z0,z1]. */
function bbox(P) {
  const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const p of P)
    for (let k = 0; k < 3; k++) {
      if (p[k] < b[2 * k]) b[2 * k] = p[k];
      if (p[k] > b[2 * k + 1]) b[2 * k + 1] = p[k];
    }
  return b;
}
/** Connected components (by shared positions) of the faces of one material, the biggest first. */
function comps(V, faces) {
  const par = new Map();
  const key = i => V[i].map(c => Math.round(c * 1e4)).join(',');
  const f = a => {
    while (par.has(a) && par.get(a) !== a) a = par.get(a);
    if (!par.has(a)) par.set(a, a);
    return a;
  };
  for (const fc of faces) {
    const r = f(key(fc.ix[0]));
    for (const i of fc.ix) par.set(f(key(i)), r);
  }
  const G = new Map();
  for (const fc of faces) {
    const r = f(key(fc.ix[0]));
    if (!G.has(r)) G.set(r, { faces: 0, pts: [] });
    const g = G.get(r);
    g.faces++;
    for (const i of fc.ix) g.pts.push(V[i]);
  }
  return [...G.values()].sort((a, b) => b.faces - a.faces);
}
/** A part that looks like an environment piece: a thin flat plate much larger than the rest of the model. */
function looksExtra(b, all) {
  const d = [b[1] - b[0], b[3] - b[2], b[5] - b[4]].sort((a, c) => a - c);
  const big = Math.max(all[1] - all[0], all[3] - all[2], all[5] - all[4]);
  return d[0] <= 0.12 * d[1] && d[1] >= 0.9 * big && d[2] >= 0.9 * big;
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  if (!file) return console.log('Usage: node tools/model-inspect.js <model.obj> [--png <dir>]');
  const { V, F } = readObj(file);
  const raw = bbox(V);
  const ui = args.indexOf('--units');
  const UK = { mm: 1, cm: 10, m: 1000, in: 25.4 };
  const U =
    ui >= 0 && UK[args[ui + 1]]
      ? { units: args[ui + 1], k: UK[args[ui + 1]] }
      : guessUnits([raw[1] - raw[0], raw[3] - raw[2], raw[5] - raw[4]]);
  for (const p of V) for (let k = 0; k < 3; k++) p[k] *= U.k;
  const all = bbox(V);
  const r = n => Math.round(n * 10) / 10;
  const bs = b => `X ${r(b[0])}…${r(b[1])}  Y ${r(b[2])}…${r(b[3])}  Z ${r(b[4])}…${r(b[5])}`;
  console.log(
    `файл: ${file}\nвершин ${V.length}, граней ${F.length}, единицы: ${U.units} (сверьте габарит с размером из названия; дюймы — --units in)`
  );
  console.log(`габарит, мм: ${bs(all)}  (${r(all[1] - all[0])} × ${r(all[3] - all[2])} × ${r(all[5] - all[4])})`);
  const names = new Set(F.map(f => f.obj));
  console.log(
    `объектов: ${names.size}${names.size > 50 ? ' (имена потеряны конвертером — части выбирать по материалу и связности)' : ''}`
  );
  const byMat = new Map();
  for (const f of F) {
    if (!byMat.has(f.mat)) byMat.set(f.mat, []);
    byMat.get(f.mat).push(f);
  }
  const extras = [];
  for (const [m, fs_] of byMat) {
    const cs = comps(V, fs_);
    console.log(`\n${m}: граней ${fs_.length}, связных частей ${cs.length}`);
    cs.slice(0, 10).forEach((c, i) => {
      const b = bbox(c.pts);
      const ex = looksExtra(b, all);
      if (ex) extras.push(`${m} comp ${i}: ${bs(b)}`);
      console.log(`  comp ${i}: граней ${c.faces}  ${bs(b)}${ex ? '   ← похоже на стену/пол из файла (drop)' : ''}`);
    });
    if (cs.length > 10) console.log(`  … ещё ${cs.length - 10}`);
  }
  console.log(
    extras.length ? `\nЛишнее (кандидаты на "drop"):\n  ${extras.join('\n  ')}` : '\nЛишних плит не найдено.'
  );
  const pi = args.indexOf('--png');
  if (pi >= 0) shots(file, args[pi + 1] || '.', U.k);
}

/** Preview pictures (front, back, side, top, two isometric views) through playwright and three.js r128. */
function shots(file, out, k) {
  const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
  const PW = process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright';
  fs.mkdirSync(out, { recursive: true });
  const dir = path.dirname(path.resolve(file));
  if (file.endsWith('.gz')) {
    // the browser loader reads plain OBJ: unpack a copy next to the pictures
    const plain = path.join(out, 'model.obj');
    fs.writeFileSync(plain, require('zlib').gunzipSync(fs.readFileSync(file)));
    file = plain;
  }
  const html = `<html><body style="margin:0;background:#fff"><script src="file://${THREE_DIR}/build/three.min.js"></script>
<script src="file://${THREE_DIR}/examples/js/loaders/OBJLoader.js"></script><script src="file://${THREE_DIR}/examples/js/loaders/MTLLoader.js"></script><script>
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(700,700);r.setClearColor(0xffffff);document.body.appendChild(r.domElement);
const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.6));const l=new THREE.DirectionalLight(0xffffff,0.6);l.position.set(1,-2,3);sc.add(l);
const go=m=>{const L=new THREE.OBJLoader();if(m)L.setMaterials(m);L.load(${JSON.stringify('file://' + path.resolve(file))},o=>{o.traverse(c=>{if(c.material)(Array.isArray(c.material)?c.material:[c.material]).forEach(x=>x.side=THREE.DoubleSide)});sc.add(o);window.obj=o;window.ready=1})};
const mtl=${JSON.stringify(fs.readdirSync(dir).find(f => f.endsWith('.mtl')) || '')};
if(mtl){const M=new THREE.MTLLoader();M.setPath(${JSON.stringify('file://' + dir + '/')});M.load(mtl,m=>{m.preload();go(m)},undefined,()=>go())}else go();
window.shot=(d,u)=>{const b=new THREE.Box3().setFromObject(obj),c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()).length()*0.6;
const cam=new THREE.OrthographicCamera(-s,s,s,-s,-1e6,1e6);cam.up.set(...u);cam.position.copy(c).add(new THREE.Vector3(...d).multiplyScalar(s*4));cam.lookAt(c);r.render(sc,cam);return r.domElement.toDataURL()};
</script></body></html>`;
  const page = path.join(out, 'inspect.html');
  fs.writeFileSync(page, html);
  const { chromium } = require(PW);
  (async () => {
    const b = await chromium.launch({
      args: ['--allow-file-access-from-files', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
    });
    const p = await b.newPage({ viewport: { width: 700, height: 700 } });
    await p.goto('file://' + path.resolve(page));
    await p.waitForFunction('window.ready', null, { timeout: 120000 });
    const V = {
      'z-up-front': [
        [0, -1, 0],
        [0, 0, 1]
      ],
      'z-up-side': [
        [1, 0, 0],
        [0, 0, 1]
      ],
      'z-up-iso': [
        [1, -1.4, 0.9],
        [0, 0, 1]
      ],
      'y-up-front': [
        [0, 0, 1],
        [0, 1, 0]
      ],
      'y-up-back': [
        [0, 0, -1],
        [0, 1, 0]
      ],
      'y-up-iso': [
        [0.8, 0.9, 1],
        [0, 1, 0]
      ]
    };
    for (const n in V) {
      const d = await p.evaluate(([a, u]) => window.shot(a, u), V[n]);
      fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
    }
    await b.close();
    console.log(
      `снимки: ${out}/{z-up,y-up}-*.png (смотрите тот набор, где изделие стоит правильно — это и есть «вверх» модели)`
    );
  })();
}

main();
