/**
 * blocks/catalog/model-lib
 *
 * Library of manufacturer models (OBJ from SketchUp, baked by tools/models.js into dist/models/<id>.kmb and, for hosts that limit the number
 * of files or serve only text types, into the packs dist/models/<pack>.pak.txt): the records of the database (model-db.js: section › type
 * › brand › model › article, the file, and the place of the model in its pack: pk, o, n), the lazy loader and the placement of a model into
 * a mesh builder. A model is shipped with the program and is not editable; a project keeps only its id. The geometry is loaded on first use:
 * libModel starts the load of the file of the model and answers null until it is ready, then the bus event 'libmodel' is emitted and 3D
 * rebuilds the items of that model. When the host refuses the file, the page switches once to the packs (one download per pack, kept in
 * memory, the model is cut out by its offset). A failed load (offline build, file://, a cut connection) leaves the factory graphics; it
 * is asked again by a later call after a pause, a broken model is not asked again.
 */
import { bus } from '../../core/bus.js';
import { profileSource } from '../../core/profile.js';
import { LIBMODELS, LIBPACKS } from './model-db.js';

/**
 * base — folder of the files relative to the page; fetcher(id, file) → Promise<ArrayBuffer> (tests: one model file, bypasses the packs and
 * the mode); packFetcher(name) → Promise<ArrayBuffer> (tests: the bytes of the pack after the base64 decoding); ver grows with every ready
 * model; mode — 'files' (a file <id>.kmb per model, the way of an ordinary host) or 'packs' (the packs <pack>.pak.txt, one download per pack:
 * a host that refuses the files and serves only text types, the artifact page): the page starts in 'files', switches once and for the whole
 * session when the host refuses a file, and can be put into 'packs' beforehand with the address parameter ?models=packs; retryMs, tries —
 * a model file or a pack that failed to load (a cut connection) is asked again by the next call of libModel after retryMs, at most tries times.
 */
const libState = {
  base: 'models/',
  fetcher: null,
  packFetcher: null,
  ver: 0,
  err: {},
  mode: typeof location !== 'undefined' && /[?&]models=packs\b/.test(location.search || '') ? 'packs' : 'files',
  retryMs: 3000,
  tries: typeof location !== 'undefined' && location.protocol === 'file:' ? 1 : 5
};
const libCache = new Map();
const libWait = new Map();
/** The inflated packs (the raw KMB1 files one after another): name → Uint8Array. A pack is loaded once and kept. */
const packCache = new Map();
const packWait = new Map();
/** Failed packs: name → { k: number of failures, t: time of the last one }. */
const packFail = new Map();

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
/** Promise of the bytes of a pack (Uint8Array, inflated, the length checked); one download per pack, a failed one is not kept. */
function packLoad(name) {
  if (packCache.has(name)) return Promise.resolve(packCache.get(name));
  if (packWait.has(name)) return packWait.get(name);
  const want = LIBPACKS[name];
  const get = libState.packFetcher
    ? Promise.resolve(libState.packFetcher(name))
    : typeof fetch === 'function'
      ? libFetchTxt(libState.base + name + '.pak.txt')
      : Promise.reject(new Error('no fetch'));
  const p = get
    .then(libInflate)
    .then(ab => {
      const u8 = new Uint8Array(ab);
      if (!want || u8.length !== want.n) throw new Error('pack ' + name + ' is damaged (' + u8.length + ' bytes)');
      packCache.set(name, u8);
      packFail.delete(name);
      return u8;
    })
    .finally(() => packWait.delete(name));
  packWait.set(name, p);
  return p;
}
/** Downloads the file of a model: <file> next to the page. An answer that is not a model (an HTTP error, a page of the host) is a refusal: err.refused. */
function fileLoad(info) {
  if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
  return fetch(libState.base + info.file)
    .then(r => {
      if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { refused: true });
      return r.arrayBuffer();
    })
    .then(libInflate)
    .then(ab => {
      const h = new Uint8Array(ab, 0, Math.min(4, ab.byteLength));
      if (String.fromCharCode(...h) !== 'KMB1') throw Object.assign(new Error('not a KMB1 file'), { refused: true });
      return ab;
    });
}
/** The bytes of the model out of its pack. */
const packSlice = info => packLoad(info.pk).then(u8 => u8.slice(info.o, info.o + info.n).buffer);
/** Starts the load of a model (once); resolves with the decoded model or null. */
function libModelLoad(id) {
  if (libCache.has(id)) return Promise.resolve(libCache.get(id));
  if (libWait.has(id)) return libWait.get(id);
  const info = libModelInfo(id);
  if (!info || libState.err[id]) return Promise.resolve(null);
  // what the load goes through: a fetcher of the tests (one file), the pack, the file (a refusal of the host switches to the packs)
  const key = libState.mode === 'packs' ? info.pk : id;
  if (!libState.fetcher) {
    const f = packFail.get(key);
    // a file or a pack that failed is asked again later, not on every rebuild of the 3D
    if (f && (f.k >= libState.tries || Date.now() - f.t < libState.retryMs)) return Promise.resolve(null);
  }
  let via = key; // what failed, if something failed
  const get = libState.fetcher
    ? Promise.resolve(libState.fetcher(id, info.file)).then(libInflate)
    : libState.mode === 'packs'
      ? packSlice(info)
      : fileLoad(info).catch(err => {
          if (!(err && err.refused)) throw err; // a cut connection: the file is asked again later
          libState.mode = 'packs'; // the host refuses the files: the packs from now on, for the whole session
          via = info.pk;
          return packSlice(info);
        });
  const p = get
    .then(ab => {
      const m = kmbDecode(ab);
      libCache.set(id, m);
      libState.ver++;
      bus.emit('libmodel', { id });
      return m;
    })
    .catch(err => {
      const msg = String((err && err.message) || err);
      if (!libState.fetcher && !(libState.mode === 'packs' ? packCache.has(info.pk) : false)) {
        // the file or the pack did not come (offline, cut connection): the factory graphics stays, the next call after retryMs tries again
        const f = packFail.get(via) || { k: 0, t: 0 };
        packFail.set(via, { k: f.k + 1, t: Date.now() });
      } else libState.err[id] = msg; // the model itself is broken: no more attempts
      console.warn('Model library: "' + id + '" is not loaded, the factory graphics stays (' + msg + ')');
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
/** The longest side (mm) of a model that is drawn as a small detail (near-only, cell by cell: core/mesh.js `det`). */
const LIB_SMALL = 130;
/**
 * Puts the parts ids of a model into the mesh builder; map(x, y, z) → [x, y, z] places a point, flip reverses the winding (mirror),
 * col (#rrggbb, optional) replaces the colour of every chunk, flat (optional) keeps the faces flat instead of smoothing the normals
 * (a plate with big flat faces: smoothing would smear the shade over the long triangles).
 * opt.ownLod — the caller has set the level of detail (mb.lod) itself: a small model does not become near-only here; opt.seams — the smoothing keeps the
 * edges between faces turned apart by more than this threshold (the cosine, mb.seams); opt.op — the opacity instead of the one of the model; opt.tag — the tag
 * instead of the ones of the model.
 */
export function libModelPut(mb, m, ids, map, flip, col, flat, opt = {}) {
  // a small model (a fitting, an end piece, a clip, a screw: every side up to LIB_SMALL) is a detail drawn only near the camera
  const bb = m.bbox,
    small = !opt.ownLod && !!bb && Math.max(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) <= LIB_SMALL,
    det0 = small && mb.det ? mb.det() : false;
  if (small && mb.det) mb.det(true);
  mb.smooth(!flat);
  if (opt.seams) mb.seams(opt.seams);
  for (const id of ids)
    for (const c of m.parts[id] || []) {
      const op = opt.op ?? c.op;
      mb.tag(opt.tag || c.tag);
      const P = k => map(c.v[k * 3], c.v[k * 3 + 1], c.v[k * 3 + 2]);
      const pts = new Array(c.v.length / 3);
      for (let k = 0; k < pts.length; k++) pts[k] = P(k);
      for (let t = 0; t < c.i.length; t += 3) {
        const a = pts[c.i[t]],
          b = pts[c.i[t + 1]],
          d = pts[c.i[t + 2]];
        if (flip) mb.tri3(col || c.col, a, d, b, op);
        else mb.tri3(col || c.col, a, b, d, op);
      }
    }
  if (opt.seams) mb.seams(0);
  mb.smooth(false);
  mb.tag('');
  if (small && mb.det) mb.det(det0);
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
