/**
 * blocks/catalog/model-lib
 *
 * Library of manufacturer models (OBJ from SketchUp, baked by tools/models.js into dist/models/<id>.kmb): the records of the
 * database (model-db.js: section › type › brand › model › article), the lazy loader and the placement of a model into a mesh
 * builder. A model is shipped with the program and is not editable; a project keeps only its id. The geometry is loaded on
 * first use (libModel starts the load and answers null until it is ready), then the bus event 'libmodel' is emitted and 3D
 * rebuilds the items of that model. A failed load (no file, offline build, file://) is silent: the factory graphics stays.
 */
import { bus } from '../../core/bus.js';
import { profileSource } from '../../core/profile.js';
import { LIBMODELS } from './model-db.js';

/** base — folder of the files relative to the page; fetcher(id, file) → Promise<ArrayBuffer> (tests); ver grows with every ready model. */
const libState = { base: 'models/', fetcher: null, ver: 0, err: {} };
const libCache = new Map();
const libWait = new Map();

/** The database record of a model (no geometry) or null. */
export function libModelInfo(id) {
  return LIBMODELS.find(m => m.id === id) || null;
}
/** Records of a section and type (e.g. 'plumbing', 'inst'), optionally of one brand. */
export function libModelsOf(section, type, brand) {
  return LIBMODELS.filter(m => m.section === section && m.type === type && (!brand || m.brand === brand));
}
/** The default record of a section and type (the one with def, e.g. the kitchen sink 'ksink' or the kitchen mixer 'kmix'), or null. */
export function libModelDef(section, type) {
  return libModelsOf(section, type).find(m => m.def) || null;
}
/** The default model of a brand within the section and type (the record with def), or null. */
function libModelDefault(section, type, brand) {
  return libModelsOf(section, type, brand).find(m => m.def) || null;
}
/** Decodes an uncompressed KMB1 buffer: { id, bbox, ports, tris, profile?, parts: { id: [{ v: Float32Array, i: Uint16Array, col, op, tag }] } }. */
function kmbDecode(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'KMB1') throw new Error('not a KMB1 file');
  const hl = dv.getUint32(4, true);
  const H = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
  const base = 8 + hl;
  const parts = {};
  for (const p of H.parts) {
    parts[p.id] = p.chunks.map(c => {
      const o = base + c.o;
      const v = new Float32Array(c.nv * 3);
      for (let k = 0; k < v.length; k++) v[k] = dv.getInt16(o + k * 2, true) * H.step;
      const io = o + ((c.nv * 6 + 3) & ~3);
      const i = new Uint16Array(u8.buffer.slice(u8.byteOffset + io, u8.byteOffset + io + c.nt * 6));
      return { v, i, col: c.col, op: c.op, tag: c.tag, mat: c.mat };
    });
  }
  return { id: H.id, bbox: H.bbox, ports: H.ports, tris: H.tris, profile: H.profile, parts };
}
/** Unpacks a downloaded file (gzip or plain KMB1) into an ArrayBuffer; gzip needs DecompressionStream. */
async function libInflate(ab) {
  const u8 = new Uint8Array(ab);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return ab;
  if (typeof DecompressionStream === 'undefined') throw new Error('no DecompressionStream');
  const s = new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).arrayBuffer();
}
/** Fallback for hosts that serve only text types: the same file as base64 (<id>.kmb.txt); resolves with an ArrayBuffer. */
function libFetchTxt(url) {
  return fetch(url)
    .then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    })
    .then(t => {
      const s = atob(t.trim()),
        u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u.buffer;
    });
}
/** Starts the load of a model (once); resolves with the decoded model or null. */
function libModelLoad(id) {
  if (libCache.has(id)) return Promise.resolve(libCache.get(id));
  if (libWait.has(id)) return libWait.get(id);
  const info = libModelInfo(id);
  if (!info || libState.err[id]) return Promise.resolve(null);
  const get = libState.fetcher
    ? libState.fetcher(id, info.file)
    : typeof fetch === 'function'
      ? fetch(libState.base + info.file)
          .then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          })
          .catch(() => libFetchTxt(libState.base + info.file + '.txt'))
      : Promise.reject(new Error('no fetch'));
  const p = Promise.resolve(get)
    .then(libInflate)
    .then(ab => {
      const m = kmbDecode(ab);
      libCache.set(id, m);
      libState.ver++;
      bus.emit('libmodel', { id });
      return m;
    })
    .catch(err => {
      libState.err[id] = String((err && err.message) || err);
      console.warn('Model library: "' + id + '" is not loaded, the factory graphics stays (' + libState.err[id] + ')');
      return null;
    })
    .finally(() => libWait.delete(id));
  libWait.set(id, p);
  return p;
}
/** Promise of the decoded model: starts the load once (a model that is loading or loaded is not asked again); null for an unknown model or a failed load. */
export function libModelWhen(id) {
  return libModelLoad(id);
}
/** The decoded model if it is ready, otherwise null (the load is started on the first call). */
export function libModel(id) {
  const m = libCache.get(id);
  if (m) return m;
  if (id && !libWait.has(id) && !libState.err[id] && libModelInfo(id)) libModelLoad(id);
  return null;
}
/** True when the geometry of the model is loaded (cheap: no load is started). */
export function libModelReady(id) {
  return libCache.has(id);
}
/**
 * Puts the parts ids of a model into the mesh builder; map(x, y, z) → [x, y, z] places a point, flip reverses the winding (mirror),
 * col (#rrggbb, optional) replaces the colour of every chunk, flat (optional) keeps the faces flat instead of smoothing the normals
 * (a plate with big flat faces: smoothing would smear the shade over the long triangles).
 */
export function libModelPut(mb, m, ids, map, flip, col, flat) {
  mb.smooth(!flat);
  for (const id of ids)
    for (const c of m.parts[id] || []) {
      mb.tag(c.tag);
      const P = k => map(c.v[k * 3], c.v[k * 3 + 1], c.v[k * 3 + 2]);
      const pts = new Array(c.v.length / 3);
      for (let k = 0; k < pts.length; k++) pts[k] = P(k);
      for (let t = 0; t < c.i.length; t += 3) {
        const a = pts[c.i[t]],
          b = pts[c.i[t + 1]],
          d = pts[c.i[t + 2]];
        if (flip) mb.tri3(col || c.col, a, d, b, c.op);
        else mb.tri3(col || c.col, a, b, d, c.op);
      }
    }
  mb.smooth(false);
  mb.tag('');
}
/** Test hook: puts a decoded model into the cache without a download. */
function libModelInject(id, m) {
  libCache.set(id, m);
  libState.ver++;
}
/* the profile helpers (core/profile.js) reach the library through this registration, not through an import */
profileSource({
  info: libModelInfo,
  model: libModel,
  ready: libModelReady,
  put: libModelPut,
  def: (type, brand) => (libModelDefault('plumbing', type, brand) || {}).id || null,
  list: libModelsOf
});
