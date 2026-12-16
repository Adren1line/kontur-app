// tools/glb-to-obj.js — a GLB built in memory (one triangle, node with translation and a mirroring scale, one material with
// KHR_materials_pbrSpecularGlossiness.diffuseFactor) becomes OBJ with the world coordinates, flipped winding under the mirror and the MTL colour.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const root = path.join(process.cwd(), '..', '..');
    const T = require(path.join(root, 'tools', 'glb-to-obj.js'));
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      idx = new Uint16Array([0, 1, 2, 0]);
    const bin = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(idx.buffer)]);
    const json = {
      asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
      nodes: [{ name: 'part', mesh: 0, translation: [10, 0, 0], scale: [-1, 1, 1] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
      materials: [{ name: 'Nickel Plated', extensions: { KHR_materials_pbrSpecularGlossiness: { diffuseFactor: [0.5, 0.25, 1, 1] } } }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 6 }], buffers: [{ byteLength: 44 }],
    };
    const js = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, ' '));
    const hdr = Buffer.alloc(12), cj = Buffer.alloc(8), cb = Buffer.alloc(8);
    hdr.write('glTF', 0, 'ascii'); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
    cj.writeUInt32LE(js.length, 0); cj.writeUInt32LE(0x4e4f534a, 4); cb.writeUInt32LE(bin.length, 0); cb.writeUInt32LE(0x004e4942, 4);
    const { json: g, bin: b } = T.parseGlb(Buffer.concat([hdr, cj, js, cb, bin]));
    const r = T.toObj(g, b, 'model.mtl');
    const L = r.obj.split('\n');
    ok(L.includes('v 10 0 0') && L.includes('v 9 0 0') && L.includes('v 10 1 0'), 'world coordinates: ' + L.filter(s => s[0] === 'v'));
    ok(L.includes('f 1 3 2'), 'mirrored node flips the winding');
    ok(L.includes('usemtl Nickel_Plated') && r.mtl.includes('Kd 0.5 0.25 1'), 'material colour');
    ok(r.stat.faces === 1 && r.stat.vertices === 3, 'stat');
    let bad = false;
    try { T.parseGlb(Buffer.from('nope')); } catch (e) { bad = true; }
    ok(bad, 'not a GLB is refused');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
  }
})();
