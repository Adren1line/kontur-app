#!/usr/bin/env node
/**
 * Снимки модели с затенением, как в программе (fh1): нормали — как у smoothNormals (view3d/scene.js): вершины группируются по позиции
 * (сетка 0,1 мм), грани в вершине усредняются при угле < ~57° (dot > 0,55). tools/model-compare.js красит грани плоско и скруглений не показывает.
 * usage: node dh_shot.js <model.obj> <папка> <имя=dx,dy,dz,ux,uy,uz> ... [--size=900] [--bg=ffffff] [--flat=часть,часть] [--zoom=1]
 * Цвета — из model.mtl рядом (Kd по usemtl). Снимки <папка>/<имя>.png.
 */
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const [file, out, ...views] = args;
const SIZE = +opt.size || 900;
const THREE_DIR = process.env.THREE_DIR || '/tmp/three', PW = process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright';
fs.mkdirSync(out, { recursive: true });
const dir = path.dirname(path.resolve(file));
const col = {};
const mtlf = path.join(dir, 'model.mtl');
if (fs.existsSync(mtlf)) {
  let cur = null;
  for (const l of fs.readFileSync(mtlf, 'utf8').split('\n')) {
    const t = l.trim().split(/\s+/);
    if (t[0] === 'newmtl') cur = t[1];
    if (t[0] === 'Kd' && cur) col[cur] = t.slice(1, 4).map(Number);
  }
}
const V = [], groups = {};
let g = 'default';
for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
  const t = l.trim().split(/\s+/);
  if (t[0] === 'v') V.push([+t[1], +t[2], +t[3]]);
  else if (t[0] === 'usemtl' || (t[0] === 'o' && !Object.keys(col).length)) g = t[1];
  else if (t[0] === 'f') {
    const ix = t.slice(1).map(s => parseInt(s) - 1);
    for (let k = 1; k + 1 < ix.length; k++) (groups[g] = groups[g] || []).push(ix[0], ix[k], ix[k + 1]);
  }
}
const flat = new Set((opt.flat || '').split(',').filter(Boolean));
/** smoothNormals из view3d/scene.js: позиции pos (треугольники подряд) → нормали вершин. */
function smoothNormals(pos, minDot = 0.55) {
  const nT = pos.length / 9, fn = new Float32Array(nT * 3), map = new Map(), out = new Float32Array(pos.length);
  for (let t = 0; t < nT; t++) {
    const o = t * 9, ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
  }
  const key = v => Math.round(pos[v * 3] * 10) + ',' + Math.round(pos[v * 3 + 1] * 10) + ',' + Math.round(pos[v * 3 + 2] * 10);
  for (let v = 0; v < nT * 3; v++) { const k = key(v); if (!map.has(k)) map.set(k, []); map.get(k).push(v); }
  for (let v = 0; v < nT * 3; v++) {
    const t = (v / 3) | 0, f0 = fn[t * 3], f1 = fn[t * 3 + 1], f2 = fn[t * 3 + 2];
    let sx = 0, sy = 0, sz = 0;
    for (const m of map.get(key(v))) {
      const u = (m / 3) | 0;
      let g0 = fn[u * 3], g1 = fn[u * 3 + 1], g2 = fn[u * 3 + 2], d = f0 * g0 + f1 * g1 + f2 * g2;
      if (d < 0) { g0 = -g0; g1 = -g1; g2 = -g2; d = -d; }
      if (d > minDot) { sx += g0; sy += g1; sz += g2; }
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    out[v * 3] = sx / l; out[v * 3 + 1] = sy / l; out[v * 3 + 2] = sz / l;
  }
  return out;
}
const meshes = [];
// как в программе: одна сетка на цвет (части одного цвета сглаживаются вместе)
const byCol = {};
for (const [name, I] of Object.entries(groups)) {
  const c = (col[name] || [0.62, 0.64, 0.67]).join();
  const k = c + (flat.has(name) ? '|flat' : '');
  (byCol[k] = byCol[k] || { c: c.split(',').map(Number), flat: flat.has(name), pos: [] });
  for (const i of I) byCol[k].pos.push(V[i][0], V[i][1], V[i][2]);
}
for (const m of Object.values(byCol)) {
  const pos = new Float32Array(m.pos);
  meshes.push({ c: m.c, pos: Array.from(pos), nrm: m.flat ? null : Array.from(smoothNormals(pos)) });
}
const html = `<html><body style="margin:0"><script src="file://${THREE_DIR}/build/three.min.js"></script><script>
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setPixelRatio(2);r.setSize(${SIZE},${SIZE});r.setClearColor(0x${opt.bg || 'ffffff'});document.body.appendChild(r.domElement);
const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.55));const l=new THREE.DirectionalLight(0xffffff,0.7);sc.add(l);const l2=new THREE.DirectionalLight(0xffffff,0.3);sc.add(l2);
const grp=new THREE.Group();sc.add(grp);
window.load=ms=>{for(const m of ms){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(m.pos),3));
if(m.nrm)g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(m.nrm),3));else g.computeVertexNormals();
grp.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:new THREE.Color(m.c[0],m.c[1],m.c[2]),side:THREE.DoubleSide})))}};
window.shot=(d,u,zoom)=>{const b=new THREE.Box3().setFromObject(grp),c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()).length()*0.55/zoom;
const cam=new THREE.OrthographicCamera(-s,s,s,-s,-1e6,1e6);cam.up.set(...u);const D=new THREE.Vector3(...d).normalize();cam.position.copy(c).add(D.clone().multiplyScalar(s*4));cam.lookAt(c);cam.updateMatrixWorld();
// свет привязан к камере: сверху-слева от взгляда, как подсветка вида в программе
const R=new THREE.Vector3().crossVectors(new THREE.Vector3(...u),D).normalize(),U=new THREE.Vector3().crossVectors(D,R);
l.position.copy(D.clone().multiplyScalar(2).add(U.clone().multiplyScalar(1.6)).add(R.clone().multiplyScalar(-1.2)));l2.position.copy(D.clone().add(R.clone().multiplyScalar(2)).add(U.clone().multiplyScalar(-0.6)));
r.render(sc,cam);return r.domElement.toDataURL()};
</script></body></html>`;
const page = path.join(out, '_shot.html');
fs.writeFileSync(page, html);
const { chromium } = require(PW);
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: SIZE, height: SIZE } });
  await p.goto('file://' + path.resolve(page));
  await p.evaluate(ms => window.load(ms), meshes);
  for (const v of views) {
    const [n, vec] = v.split('='), q = vec.split(',').map(Number);
    const d = await p.evaluate(([a, u, z]) => window.shot(a, u, z), [q.slice(0, 3), q.slice(3, 6), +(q[6] || opt.zoom || 1)]);
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
  }
  await b.close();
  fs.unlinkSync(page);
})();
