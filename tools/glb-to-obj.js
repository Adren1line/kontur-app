// Converter of a binary glTF (.glb, e.g. downloaded from 3D Warehouse) to OBJ + MTL for the model intake (docs/MODELS.md, «Источники»).
// No dependencies: parses the GLB container, walks the scene nodes with their matrices (matrix or TRS), writes one group per node mesh
// and material (usemtl + the diffuse colour from pbrMetallicRoughness.baseColorFactor or KHR_materials_pbrSpecularGlossiness.diffuseFactor).
// Units and axes stay those of glTF: metres, Y up (in model.json: "units": "m", axes by the model). Triangles only (mode 4); textures are not exported.
// Usage: node tools/glb-to-obj.js <in.glb> <out.obj>   (writes <out>.mtl beside; prints a JSON line: vertices, faces, groups, bbox)
'use strict';
const fs = require('fs'),
  path = require('path');

const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Splits a GLB buffer into { json, bin } (glTF 2.0 container: header, JSON chunk, BIN chunk). */
function parseGlb(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a GLB file');
  let off = 12,
    json = null,
    bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off),
      type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  if (!json) throw new Error('GLB without JSON chunk');
  return { json, bin };
}

/** Reads an accessor into a flat array of numbers (handles byteStride and normalized-free integer/float components). */
function readAccessor(g, bin, i) {
  const a = g.accessors[i],
    bv = g.bufferViews[a.bufferView];
  const [T, size] = COMP[a.componentType],
    n = NCOMP[a.type];
  const stride = bv.byteStride || size * n,
    base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Array(a.count * n);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const rd = { 5120: o => dv.getInt8(o), 5121: o => dv.getUint8(o), 5122: o => dv.getInt16(o, true), 5123: o => dv.getUint16(o, true), 5125: o => dv.getUint32(o, true), 5126: o => dv.getFloat32(o, true) }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = rd(base + k * stride + c * size);
  void T;
  return out;
}

/** 4×4 column-major matrix product a·b. */
function mul(a, b) {
  const r = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
  return r;
}
/** Local matrix of a glTF node: its `matrix`, or translation · rotation (quaternion) · scale. */
function nodeMatrix(nd) {
  if (nd.matrix) return nd.matrix.slice();
  const [tx, ty, tz] = nd.translation || [0, 0, 0],
    [x, y, z, w] = nd.rotation || [0, 0, 0, 1],
    [sx, sy, sz] = nd.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

/** Converts parsed glTF to { obj, mtl, stat } texts; `mtlName` is the file name the OBJ refers to. */
function toObj(g, bin, mtlName) {
  const out = ['# converted from GLB by tools/glb-to-obj.js (units: metres, Y up)', 'mtllib ' + mtlName],
    mats = new Map();
  let base = 1,
    faces = 0,
    groups = 0;
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  const matName = i => {
    if (i == null) return 'default';
    const m = g.materials[i];
    const nm = ((m.name || 'mat' + i) + '').replace(/[^\w.-]+/g, '_');
    if (!mats.has(nm)) {
      const sg = m.extensions && m.extensions.KHR_materials_pbrSpecularGlossiness;
      const c = (m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor) || (sg && sg.diffuseFactor) || [0.8, 0.8, 0.8, 1];
      mats.set(nm, c);
    }
    return nm;
  };
  const walk = (ni, parent) => {
    const nd = g.nodes[ni],
      M = mul(parent, nodeMatrix(nd));
    if (nd.mesh != null) {
      const mesh = g.meshes[nd.mesh];
      mesh.primitives.forEach((p, pi) => {
        if ((p.mode == null ? 4 : p.mode) !== 4 || p.attributes.POSITION == null) return;
        const pos = readAccessor(g, bin, p.attributes.POSITION),
          nv = pos.length / 3;
        const idx = p.indices != null ? readAccessor(g, bin, p.indices) : Array.from({ length: nv }, (_, i) => i);
        out.push('g ' + ((nd.name || mesh.name || 'node' + ni) + '_' + pi).replace(/\s+/g, '_'), 'usemtl ' + matName(p.material));
        groups++;
        for (let k = 0; k < nv; k++) {
          const x = pos[k * 3],
            y = pos[k * 3 + 1],
            z = pos[k * 3 + 2];
          const v = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
          for (let c = 0; c < 3; c++) (lo[c] = Math.min(lo[c], v[c])), (hi[c] = Math.max(hi[c], v[c]));
          out.push('v ' + v.map(t => +t.toFixed(6)).join(' '));
        }
        // a mirroring matrix (negative determinant) flips the winding
        const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
        for (let k = 0; k + 2 < idx.length; k += 3) {
          const [a, b, c] = det < 0 ? [idx[k], idx[k + 2], idx[k + 1]] : [idx[k], idx[k + 1], idx[k + 2]];
          out.push('f ' + (a + base) + ' ' + (b + base) + ' ' + (c + base));
          faces++;
        }
        base += nv;
      });
    }
    (nd.children || []).forEach(c => walk(c, M));
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const sc = g.scenes ? g.scenes[g.scene || 0] : { nodes: g.nodes.map((_, i) => i) };
  sc.nodes.forEach(n => walk(n, I));
  const mtl = ['# tools/glb-to-obj.js'];
  if (!mats.size) mats.set('default', [0.8, 0.8, 0.8, 1]);
  for (const [nm, c] of mats) mtl.push('newmtl ' + nm, 'Kd ' + c.slice(0, 3).map(t => +t.toFixed(4)).join(' '), 'd ' + +(c[3] == null ? 1 : c[3]).toFixed(4), '');
  return { obj: out.join('\n') + '\n', mtl: mtl.join('\n'), stat: { vertices: base - 1, faces, groups, materials: mats.size, bbox: [lo, hi].map(v => v.map(t => +t.toFixed(5))) } };
}

if (require.main === module) {
  const [inp, outp] = process.argv.slice(2);
  if (!inp || !outp) {
    console.error('usage: node tools/glb-to-obj.js <in.glb> <out.obj>');
    process.exit(2);
  }
  const { json, bin } = parseGlb(fs.readFileSync(inp));
  const mtlName = path.basename(outp).replace(/\.obj$/i, '') + '.mtl';
  const r = toObj(json, bin, mtlName);
  fs.writeFileSync(outp, r.obj);
  fs.writeFileSync(path.join(path.dirname(outp), mtlName), r.mtl);
  console.log(JSON.stringify(r.stat));
}
module.exports = { parseGlb, toObj };
