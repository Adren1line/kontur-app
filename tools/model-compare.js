#!/usr/bin/env node
/**
 * Снимки модели с заданных сторон для сравнения с чертежом/фото владельца (правило «0. Главное правило формы», навык solidcraft).
 * usage: node tools/model-compare.js <model.obj> <папка> <имя=dx,dy,dz,ux,uy,uz> ... [--size=900] [--bg=ffffff]
 * --light=x,y,z — направление основного света (по умолчанию 1,-2,3; для вида снизу — с минусом по z).
 * направление взгляда d — откуда смотрим (в осях файла), u — «вверх» кадра. Снимки <папка>/<имя>.png; склейка с чертежом — tools/model-compare.py.
 */
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const [file, out, ...views] = args;
const SIZE = +opt.size || 900;
const THREE_DIR = process.env.THREE_DIR || '/tmp/three', PW = process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright';
fs.mkdirSync(out, { recursive: true });
const dir = path.dirname(path.resolve(file));
const mtl = fs.readdirSync(dir).find(f => f.endsWith('.mtl')) || '';
const html = `<html><body style="margin:0"><script src="file://${THREE_DIR}/build/three.min.js"></script>
<script src="file://${THREE_DIR}/examples/js/loaders/OBJLoader.js"></script><script src="file://${THREE_DIR}/examples/js/loaders/MTLLoader.js"></script><script>
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(${SIZE},${SIZE});r.setClearColor(0x${opt.bg || 'ffffff'});document.body.appendChild(r.domElement);
const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.55));const l=new THREE.DirectionalLight(0xffffff,0.7);l.position.set(${opt.light || '1,-2,3'});sc.add(l);const l2=new THREE.DirectionalLight(0xffffff,0.3);l2.position.set(-2,1,1);sc.add(l2);
const go=m=>{const L=new THREE.OBJLoader();if(m)L.setMaterials(m);L.load(${JSON.stringify('file://' + path.resolve(file))},o=>{o.traverse(c=>{if(c.material)(Array.isArray(c.material)?c.material:[c.material]).forEach(x=>x.side=THREE.DoubleSide)});sc.add(o);window.obj=o;window.ready=1})};
const mtl=${JSON.stringify(mtl)};
if(mtl){const M=new THREE.MTLLoader();M.setPath(${JSON.stringify('file://' + dir + '/')});M.load(mtl,m=>{m.preload();go(m)},undefined,()=>go())}else go();
window.shot=(d,u)=>{const b=new THREE.Box3().setFromObject(obj),c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()).length()*0.55;
const cam=new THREE.OrthographicCamera(-s,s,s,-s,-1e6,1e6);cam.up.set(...u);cam.position.copy(c).add(new THREE.Vector3(...d).multiplyScalar(s*4));cam.lookAt(c);r.render(sc,cam);return r.domElement.toDataURL()};
</script></body></html>`;
const page = path.join(out, '_cmp.html');
fs.writeFileSync(page, html);
const { chromium } = require(PW);
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: SIZE, height: SIZE } });
  await p.goto('file://' + path.resolve(page));
  await p.waitForFunction('window.ready', null, { timeout: 120000 });
  for (const v of views) {
    const [n, vec] = v.split('='), q = vec.split(',').map(Number);
    const d = await p.evaluate(([a, u]) => window.shot(a, u), [q.slice(0, 3), q.slice(3)]);
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
  }
  await b.close();
  fs.unlinkSync(page);
})();
