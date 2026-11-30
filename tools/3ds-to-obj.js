// One-off converter of a 3DS model to OBJ + MTL (docs/MODELS.md, «Источники»): reads the file with TDSLoader of three.js r128 in Node (no browser),
// applies the world matrices of the objects and writes one group per mesh and material (usemtl + the diffuse colour in the MTL); the units stay those of the file.
// Usage: node tools/3ds-to-obj.js <in.3ds> <out.obj> [--three /tmp/three]   (writes <out>.mtl beside, the OBJ refers to it by name)
'use strict';
const fs = require('fs'),
  path = require('path');

/** Loads the 3DS file with TDSLoader (three r128 from the folder `three`): returns the THREE.Group of the scene. */
function load3ds(file, three) {
  global.THREE = require(path.join(three, 'build', 'three.min.js'));
  require(path.join(three, 'examples', 'js', 'loaders', 'TDSLoader.js'));
  const buf = fs.readFileSync(file);
  const g = new THREE.TDSLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  g.updateMatrixWorld(true);
  return g;
}
/** Writes the OBJ and MTL texts of a loaded scene: { obj, mtl, stat }. */
function toObj(g, mtlName) {
  const out = ['# converted from 3DS by tools/3ds-to-obj.js', 'mtllib ' + mtlName],
    mats = new Map();
  let base = 1,
    faces = 0;
  const v = new THREE.Vector3();
  g.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry,
      pos = geo.attributes.position;
    const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    const groups = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      out.push(`v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}`);
    }
    groups.forEach((gr, k) => {
      const m = ms[gr.materialIndex] || ms[0];
      const name = (m.name || 'mat').replace(/\W+/g, '_');
      if (!mats.has(name)) mats.set(name, m.color ? m.color.clone() : new THREE.Color(0.8, 0.8, 0.8));
      out.push(`g ${(o.name || 'obj').replace(/\W+/g, '_')}_${k}`, 'usemtl ' + name);
      for (let t = gr.start; t + 2 < gr.start + gr.count; t += 3) {
        out.push(`f ${idx[t] + base} ${idx[t + 1] + base} ${idx[t + 2] + base}`);
        faces++;
      }
    });
    base += pos.count;
  });
  const mtl = [...mats]
    .map(([n, c]) => `newmtl ${n}\nKd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}\nd 1\n`)
    .join('\n');
  return { obj: out.join('\n') + '\n', mtl, stat: { vertices: base - 1, faces, materials: mats.size } };
}
if (require.main === module) {
  const a = process.argv.slice(2);
  const three = a.includes('--three') ? a[a.indexOf('--three') + 1] : '/tmp/three';
  const [inp, outp] = a.filter(x => !x.startsWith('--') && x !== three);
  if (!inp || !outp) {
    console.error('usage: node tools/3ds-to-obj.js <in.3ds> <out.obj> [--three /tmp/three]');
    process.exit(1);
  }
  const mtlFile = outp.replace(/\.obj$/i, '') + '.mtl';
  const r = toObj(load3ds(inp, three), path.basename(mtlFile));
  fs.writeFileSync(outp, r.obj);
  fs.writeFileSync(mtlFile, r.mtl);
  console.log('3ds-to-obj:', JSON.stringify(r.stat));
}
module.exports = { load3ds, toObj };
