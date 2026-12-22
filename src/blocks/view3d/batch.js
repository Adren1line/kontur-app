/**
 * view3d/batch.js
 *
 * Static merge of small meshes for the main 3D view (lod2): many small objects of the same material in one area are drawn as ONE
 * mesh, so that a villa costs hundreds of draw calls and not thousands. The scene itself is never changed: the merged copies live
 * in their own group and the originals are only put on a layer that the camera does not draw, for the time of ONE frame of
 * `render3Main` (`batchBegin` … the function it returns). Everything else (the selection and the hover glow, the x-ray, the
 * categories and layers, the cutaway, the section, the facade animation, the picking by a ray, the other views that draw the same
 * scene) sees the usual scene.
 *
 * Which meshes are merged: opaque meshes and edge lines without own texture, up to MAXTRI triangles, that are visible, have their own
 * base material (no glow, no x-ray, no ghost) and belong to no animation group, no near / far pair (`lod`) and no lazy geometry. They are
 * gathered by the cell of CELL mm of the plan (a chunk) and by the material (+ the shadow flags). A chunk is used in a frame only
 * while everything it was built from is as it was (visibility and transform of every mesh and of every group above it, the material,
 * the object being in the scene); the first difference puts the chunk — only it — back to the single meshes, and it is built again
 * when the scene has been quiet for REBUILD_MS. The build runs from a timer between frames, not in a frame.
 */
import { meshState } from '../../core/mesh.js';
import { V3, req3 } from './scene.js';

/** Side of a chunk on the plan (mm). */
const CELL = 6000;
/** Largest mesh (triangles; edge lines — segments) that is merged: a big one costs more in its triangles than in its call. */
const MAXTRI = 4000;
/** Memory of all the merged copies together, bytes (positions and normals; edge lines — positions): the copies are extra. */
const BUDGET = 120e6;
/** How long the scene has to stay quiet before the chunks are built again. */
/** Edge lines closer than this (mm) to a translucent mesh are not merged (draw order with the glass). */
const GLASS_NEAR = 250;
const REBUILD_MS = 700;
const B = {
  chunks: new Map(),
  seen: new Set(),
  group: null,
  timer: 0,
  quiet: 0,
  plain: false,
  busy: false,
  tris: 0,
  bytes: 0,
  applied: null
};
/** Position, scale and rotation of a node as numbers (what a chunk is built from). */
const tupOf = o => {
  const p = o.position,
    s = o.scale,
    q = o.quaternion;
  return [p.x, p.y, p.z, s.x, s.y, s.z, q.x, q.y, q.z, q.w];
};
/** Is the node still as `tupOf` saw it. */
function sameTup(o, t) {
  const p = o.position,
    s = o.scale,
    q = o.quaternion;
  return (
    p.x === t[0] &&
    p.y === t[1] &&
    p.z === t[2] &&
    s.x === t[3] &&
    s.y === t[4] &&
    s.z === t[5] &&
    q.x === t[6] &&
    q.y === t[7] &&
    q.z === t[8] &&
    q.w === t[9]
  );
}
/** The nodes from a mesh up to the object of the element (the mesh, its groups, the object), or null when it is not under one. */
function chainOf(m, objs) {
  const ch = [];
  for (let p = m; p; p = p.parent) {
    ch.push(p);
    if (objs.has(p)) return ch;
  }
  return null;
}
/** Does the mesh qualify for merging (see the header)? */
function mergeable(m) {
  const u = m.userData;
  if (u.lod || u.grp || u.lz || u.fx) return false;
  const g = m.geometry,
    mat = m.material;
  if (!g || !g.attributes || !g.attributes.position || g.attributes.uv || Array.isArray(mat) || !mat) return false;
  // the edge lines have one thin translucent material: their order does not matter; a translucent mesh (glass) is sorted by itself
  if ((mat.transparent && !m.isLineSegments) || mat.map || (mat.userData && mat.userData.hover)) return false;
  const n = g.index ? g.index.count : g.attributes.position.count;
  if (m.isMesh) {
    if (m.isSkinnedMesh || !g.attributes.normal || (u.base && u.base !== mat) || n > MAXTRI * 3) return false;
    return true;
  }
  return m.isLineSegments && !!u.edge && n <= MAXTRI * 3;
}
/** Visible with every parent. */
function visibleUp(m) {
  for (let p = m; p; p = p.parent) if (!p.visible) return false;
  return true;
}
/** Why a chunk is not as it was built ('' — it is): 'obj' an object left the scene, 'node' a node is hidden or moved, 'mat' a material or a parent changed. `live` — the objects of the elements now in the scene. */
function why(ck, live) {
  for (const o of ck.objs) if (!live.has(o) || !o.parent) return 'obj';
  for (const [n, t] of ck.nodes) if (!n.visible || !sameTup(n, t)) return 'node';
  for (const it of ck.items) if (it.m.material !== it.mat || it.m.parent !== it.par) return 'mat';
  return '';
}
/** Is a chunk still as it was built? */
const valid = (ck, live) => !why(ck, live);
/** Own numbers of the materials (the identity of the object, not its `uuid`: two materials may get the same uuid from a weak `Math.random`). */
const MAT_ID = new WeakMap();
let matSeq = 0;
/**
 * The key of a material in the merge: a number given to the very object. The `uuid` is not used: with a seeded or weak
 * `Math.random` (the visual tests) two different materials can share it, and then pieces of one colour were merged under the
 * material of another — the colour of some ducts changed from run to run.
 * @param {object} mat a three.js material
 * @returns {string} key, unique per material object
 */
function matKey(mat) {
  let k = MAT_ID.get(mat);
  if (!k) MAT_ID.set(mat, (k = ++matSeq));
  return 'M' + k;
}
/** Merges the candidates of a chunk into meshes (world coordinates, normals carried over from each piece). */
function mergeChunk(cands) {
  const by = new Map();
  for (const c of cands) {
    const m = c.m,
      k = matKey(m.material) + (m.isMesh ? 'm' + (m.castShadow ? 1 : 0) + (m.receiveShadow ? 1 : 0) : 'l');
    let a = by.get(k);
    if (!a)
      by.set(k, (a = { mat: m.material, line: !m.isMesh, cast: m.castShadow, recv: m.receiveShadow, list: [], n: 0 }));
    const g = m.geometry;
    a.list.push(c);
    a.n += g.index ? g.index.count : g.attributes.position.count;
  }
  const out = [];
  const nm = new THREE.Matrix3();
  for (const a of by.values()) {
    const pos = new Float32Array(a.n * 3),
      nor = a.line ? null : new Float32Array(a.n * 3);
    let o = 0;
    for (const c of a.list) {
      const m = c.m,
        g = m.geometry,
        e = c.mw,
        P = g.attributes.position.array,
        N = nor ? g.attributes.normal.array : null,
        ix = g.index ? g.index.array : null,
        cnt = ix ? ix.length : g.attributes.position.count,
        flip = !a.line && c.det < 0;
      nm.getNormalMatrix(c.mwM);
      const ne = nm.elements;
      for (let i = 0; i < cnt; i++) {
        // a mirrored piece turns its triangles over: the order of the second and the third corner changes
        const j = flip ? (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i) : i;
        const v = (ix ? ix[j] : j) * 3,
          x = P[v],
          y = P[v + 1],
          z = P[v + 2],
          d = (o + i) * 3;
        pos[d] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (N) {
          const nx = N[v],
            ny = N[v + 1],
            nz = N[v + 2];
          let X = ne[0] * nx + ne[3] * ny + ne[6] * nz,
            Y = ne[1] * nx + ne[4] * ny + ne[7] * nz,
            Z = ne[2] * nx + ne[5] * ny + ne[8] * nz;
          const L = Math.hypot(X, Y, Z) || 1;
          nor[d] = X / L;
          nor[d + 1] = Y / L;
          nor[d + 2] = Z / L;
        }
      }
      o += cnt;
    }
    // the geometry is kept around its own centre and the node stands there: three.js sorts the translucent objects (the edge lines) by the node position, so a merged chunk must not sit at the origin of the world
    let cx = 0,
      cy = 0,
      cz = 0;
    if (a.line) {
      const n3 = pos.length / 3;
      for (let i = 0; i < pos.length; i += 3) ((cx += pos[i]), (cy += pos[i + 1]), (cz += pos[i + 2]));
      ((cx /= n3), (cy /= n3), (cz /= n3));
      for (let i = 0; i < pos.length; i += 3) ((pos[i] -= cx), (pos[i + 1] -= cy), (pos[i + 2] -= cz));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (nor) geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const mesh = a.line ? new THREE.LineSegments(geo, a.mat) : new THREE.Mesh(geo, a.mat);
    mesh.castShadow = a.cast;
    mesh.receiveShadow = a.recv;
    mesh.position.set(cx, cy, cz);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.userData.batch = true;
    mesh.raycast = () => {};
    out.push({ mesh, tris: a.line ? 0 : a.n / 3, bytes: a.n * (a.line ? 12 : 24) });
  }
  return out;
}
/** Frees the merged copies of a chunk. */
function dropChunk(ck) {
  for (const b of ck.meshes) {
    if (b.parent) b.parent.remove(b);
    b.geometry.dispose();
    B.tris -= b.userData.tris || 0;
    B.bytes -= b.userData.bytes || 0;
  }
  ck.meshes = [];
}
/** Gathers the candidates of the whole scene by chunk (a Map chunk key → [candidate]). */
function collect(objs) {
  const res = new Map(),
    glassBoxes = [];
  for (const root of objs) {
    if (!root.visible) continue;
    root.updateMatrixWorld(true);
    root.traverse(m => {
      if (!(m.isMesh || m.isLineSegments) || !m.visible) return;
      const glass = m.isMesh && m.material && !Array.isArray(m.material) && m.material.transparent;
      if (!glass && !mergeable(m)) return;
      if (!visibleUp(m)) return;
      const g = m.geometry;
      if (!g || !g.attributes || !g.attributes.position) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const e = m.matrixWorld.elements,
        c = g.boundingSphere.center;
      const cx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12],
        cy = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13];
      const k = Math.floor(cx / CELL) + ',' + Math.floor(cy / CELL);
      if (glass) return void glassBoxes.push(new THREE.Box3().setFromObject(m).expandByScalar(GLASS_NEAR));
      const ch = chainOf(m, objs);
      if (!ch) return;
      let a = res.get(k);
      if (!a) res.set(k, (a = []));
      a.push({
        m,
        ch,
        mw: e.slice ? e.slice() : Array.from(e),
        mwM: m.matrixWorld.clone(),
        det: m.matrixWorld.determinant()
      });
    });
  }
  // the translucent edge lines and the glass (balustrades, curtains, glazing) are sorted together by three.js: the lines near a glass mesh stay single, in the order of the scene
  if (glassBoxes.length) {
    const v = new THREE.Vector3();
    for (const [k, a] of [...res]) {
      const rest = a.filter(c => {
        if (!c.m.isLineSegments) return true;
        v.copy(c.m.geometry.boundingSphere.center).applyMatrix4(c.mwM);
        return !glassBoxes.some(b => b.containsPoint(v));
      });
      if (rest.length === a.length) continue;
      if (rest.length) res.set(k, rest);
      else res.delete(k);
    }
  }
  return res;
}
/** Builds (or rebuilds) the chunks that differ from the scene; one pass from a timer. */
function buildPass() {
  B.timer = 0;
  // nothing is merged while a front or a door moves (open-anim-3d): the frames of the motion stay short
  if (V3.oaBusy) return void (B.timer = setTimeout(buildPass, REBUILD_MS));
  if (!B.plain || B.busy || V3.batch === false || !V3.inited) return;
  const objs = new Set([...V3.objs.values()].map(o => o.obj));
  const live = objs;
  const cands = collect(objs);
  if (!B.group) {
    B.group = new THREE.Group();
    B.group.visible = false;
    B.group.userData.batchGroup = true;
    V3.scene.add(B.group);
  }
  for (const [k, ck] of [...B.chunks]) if (!cands.has(k)) (dropChunk(ck), B.chunks.delete(k));
  let budget = BUDGET - B.bytes;
  for (const [k, list] of cands) {
    const old = B.chunks.get(k);
    if (
      old &&
      old.meshes.length &&
      old.items.length === list.length &&
      valid(old, live) &&
      list.every(c => old.mset.has(c.m))
    )
      continue;
    if (old) dropChunk(old);
    const tri = list.reduce(
      (s, c) =>
        s +
        (c.m.geometry.index ? c.m.geometry.index.count : c.m.geometry.attributes.position.count) *
          (c.m.isMesh ? 24 : 12),
      0
    );
    if (list.length < 3 || tri > budget) {
      B.chunks.delete(k);
      continue;
    }
    const ck = { items: [], nodes: new Map(), objs: new Set(), mset: new Set(), meshes: [] };
    for (const c of list) {
      const m = c.m;
      ck.items.push({ m, mat: m.material, par: m.parent });
      ck.mset.add(m);
      ck.objs.add(c.ch[c.ch.length - 1]);
      for (const n of c.ch) if (!ck.nodes.has(n)) ck.nodes.set(n, tupOf(n));
    }
    for (const r of mergeChunk(list)) {
      r.mesh.visible = false;
      r.mesh.userData.tris = r.tris;
      r.mesh.userData.bytes = r.bytes;
      B.tris += r.tris;
      B.bytes += r.bytes;
      B.group.add(r.mesh);
      ck.meshes.push(r.mesh);
    }
    budget -= tri;
    B.chunks.set(k, ck);
  }
  B.seen = objs;
  V3.batchStats = batchStats();
  req3();
}
/** Numbers of the merge for the tests and the diagnostics. */
function batchStats() {
  let items = 0,
    meshes = 0,
    tris = 0;
  for (const ck of B.chunks.values()) {
    items += ck.items.length;
    meshes += ck.meshes.length;
  }
  tris = B.tris;
  return { chunks: B.chunks.size, items, meshes, tris, mb: Math.round(B.bytes / 1e5) / 10, applied: B.applied };
}
/** For the diagnostics: [chunk key, items, reason it is not used ('' — used)] of every chunk. */
function batchCheck() {
  const live = new Set([...V3.objs.values()].map(o => o.obj));
  return [...B.chunks].map(([k, ck]) => [k, ck.items.length, why(ck, live)]);
}
/** Forgets everything built (the merged copies are freed). */
function batchClear() {
  for (const ck of B.chunks.values()) dropChunk(ck);
  B.chunks.clear();
  B.seen = new Set();
  if (B.timer) clearTimeout(B.timer);
  B.timer = 0;
}
/**
 * Starts the merged drawing for one frame: the chunks that are still as they were built are shown, their single meshes are put on a
 * layer the camera does not see. Call it just before the frame is drawn and call the returned function right after (a `finally`).
 * @param {{plain:boolean, busy:boolean}} st plain — nothing in the scene is changed for the view (no x-ray, section, cutaway,
 *   categories); busy — the 3D is still being built
 * @returns {function(): void} puts everything back
 */
export function batchBegin(st) {
  B.plain = !!st.plain;
  B.busy = !!st.busy;
  const off = V3.batch === false || !B.plain || !V3.inited || meshState.lite;
  const active = [];
  if (!off && B.chunks.size) {
    const live = new Set([...V3.objs.values()].map(o => o.obj));
    let stale = false;
    for (const o of live) if (!B.seen.has(o)) stale = true;
    for (const ck of B.chunks.values()) {
      if (valid(ck, live)) active.push(ck);
      else stale = true;
    }
    if (stale) B.quiet = performance.now();
    if (stale && !B.timer) B.timer = setTimeout(buildPass, REBUILD_MS);
  } else if (!off && !B.timer && V3.objs.size) {
    B.quiet = performance.now();
    B.timer = setTimeout(buildPass, REBUILD_MS);
  }
  if (off && B.chunks.size && B.group) B.group.visible = false;
  if (!active.length) {
    B.applied = 0;
    return () => {};
  }
  let n = 0;
  for (const ck of active) {
    for (const it of ck.items) it.m.layers.mask = 2;
    for (const b of ck.meshes) b.visible = true;
    n += ck.items.length;
  }
  B.group.visible = true;
  B.applied = n;
  return () => {
    for (const ck of active) {
      for (const it of ck.items) it.m.layers.mask = 1;
      for (const b of ck.meshes) b.visible = false;
    }
    B.group.visible = false;
  };
}
/** The meshes of the object of an element are again as they were built (a door closed by the animation): the next frame asks for a build of its chunk. */
export function batchTouch(obj) {
  B.seen.delete(obj);
}
/** The single meshes that are drawn by the merged copies now (a Set), for the tests. */
function batchItems() {
  const r = new Set();
  for (const ck of B.chunks.values()) for (const it of ck.items) r.add(it.m);
  return r;
}
V3.batchInfo = batchStats;
V3.batchCheck = batchCheck;
V3.batchItems = batchItems;
