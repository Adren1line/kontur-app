#!/usr/bin/env node
// Снимки модели дверной фурнитуры (fl1): затенение как в программе (сварка по позициям, сглаживание с порогом 57°), светлый фон.
// usage: node dh_render.js <model.obj> <папка> имя=dx,dy,dz,ux,uy,uz ... [--size=800] [--only=часть,часть] [--prefix=p] [--flat=часть]
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const [file, out, ...views] = args;
const SIZE = +opt.size || 800;
const THREE_DIR = process.env.THREE_DIR || '/tmp/three', PW = '/opt/node-tools/node_modules/playwright';
fs.mkdirSync(out, { recursive: true });
const dir = path.dirname(path.resolve(file));
const kd = {};
const mtlf = path.join(dir, 'model.mtl');
if (fs.existsSync(mtlf)) { let c = null; for (const l of fs.readFileSync(mtlf, 'utf8').split('\n')) { const t = l.trim().split(/\s+/); if (t[0] === 'newmtl') c = t[1]; if (t[0] === 'Kd' && c) kd[c] = t.slice(1, 4).map(Number); } }
const only = opt.only ? opt.only.split(',') : null;
const V = [], groups = {}; let cur = 'body';
for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
  const t = l.trim().split(/\s+/);
  if (t[0] === 'v') V.push(t.slice(1, 4).map(Number));
  else if (t[0] === 'usemtl') cur = t[1];
  else if (t[0] === 'o' && !fs.existsSync(mtlf)) cur = t[1];
  else if (t[0] === 'f') { const ids = t.slice(1).map(s => parseInt(s) - 1); for (let k = 1; k < ids.length - 1; k++) (groups[cur] = groups[cur] || []).push([ids[0], ids[k], ids[k + 1]]); }
}
const data = Object.entries(groups).filter(([n]) => !only || only.includes(n)).map(([n, T]) => ({ n, col: kd[n] || [0.62, 0.64, 0.67], pos: T.flatMap(t => t.flatMap(i => V[i])) }));
const html = `<html><body style="margin:0"><script src="file://${THREE_DIR}/build/three.min.js"></script><script>
const D=${JSON.stringify(data)};
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(${SIZE},${SIZE});r.setClearColor(0xffffff);document.body.appendChild(r.domElement);
const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.5));
const l=new THREE.DirectionalLight(0xffffff,0.62);sc.add(l);const l2=new THREE.DirectionalLight(0xffffff,0.28);sc.add(l2);
const grp=new THREE.Group();sc.add(grp);const COS=Math.cos(57*Math.PI/180);
for(const g of D){const p=g.pos,n=p.length/9;const fn=[],key=[];const map=new Map();
 for(let i=0;i<n;i++){const a=new THREE.Vector3(p[9*i],p[9*i+1],p[9*i+2]),b=new THREE.Vector3(p[9*i+3],p[9*i+4],p[9*i+5]),c=new THREE.Vector3(p[9*i+6],p[9*i+7],p[9*i+8]);
  const nn=b.clone().sub(a).cross(c.clone().sub(a));fn.push(nn);
  for(let k=0;k<3;k++){const kk=[0,1,2].map(q=>Math.round(p[9*i+3*k+q]*1e3)).join(',');key.push(kk);if(!map.has(kk))map.set(kk,[]);map.get(kk).push(i);}}
 const nor=new Float32Array(p.length);
 for(let i=0;i<n;i++){const f=fn[i].clone().normalize();for(let k=0;k<3;k++){const s=new THREE.Vector3();for(const j of map.get(key[3*i+k])){const fj=fn[j].clone().normalize();if(fj.dot(f)>=COS||${JSON.stringify(opt.flat || '')}===g.n&&j===i)s.add(fn[j]);}
   if(${JSON.stringify(opt.flat || '')}===g.n)s.copy(f);s.normalize();nor[9*i+3*k]=s.x;nor[9*i+3*k+1]=s.y;nor[9*i+3*k+2]=s.z;}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(p),3));geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));
 grp.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:new THREE.Color(g.col[0],g.col[1],g.col[2]),metalness:0.25,roughness:0.55,side:THREE.DoubleSide})));}
window.shot=(d,u)=>{const b=new THREE.Box3().setFromObject(grp),c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()).length()*0.55;
const cam=new THREE.OrthographicCamera(-s,s,s,-s,-1e6,1e6);cam.up.set(...u);const dv=new THREE.Vector3(...d).normalize();cam.position.copy(c).add(dv.clone().multiplyScalar(s*4));cam.lookAt(c);cam.updateMatrixWorld();
const right=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,1);
l.position.copy(dv.clone().multiplyScalar(2).add(up.clone().multiplyScalar(1.6)).add(right.clone().multiplyScalar(-1.2)));l2.position.copy(dv.clone().add(right.clone().multiplyScalar(2)).add(up.clone().multiplyScalar(-0.6)));
r.render(sc,cam);return r.domElement.toDataURL()};window.ready=1;
</script></body></html>`;
const page = path.join(out, '_r.html');
fs.writeFileSync(page, html);
const { chromium } = require(PW);
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: SIZE, height: SIZE } });
  await p.goto('file://' + path.resolve(page));
  await p.waitForFunction('window.ready===1');
  for (const v of views) { const [n, s] = v.split('='); const a = s.split(',').map(Number);
    const url = await p.evaluate(([d, u]) => window.shot(d, u), [a.slice(0, 3), a.slice(3, 6)]);
    fs.writeFileSync(path.join(out, (opt.prefix || '') + n + '.png'), Buffer.from(url.split(',')[1], 'base64')); }
  await b.close(); fs.unlinkSync(page);
})();
