/**
 * view3d/scene.js
 *
 * three.js scene, materials, mesh groups, 3D view state.
 */
import { S, documentState, uiHooks } from '../../core/document.js';
import { $, HAS3 } from '../../core/env.js';
import { P } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { meshState } from '../../core/mesh.js';
import { showCtx } from '../../ui/context-menu.js';
import { pad3, wheelIsPad } from '../../ui/responsive.js';
import { byId } from '../building/index.js';
import { commandsState, wantsPoint, zoom3 } from '../commands/index.js';
import { cur, dirty } from '../view2d/index.js';
import { hit3, key3, pick3, render3Main } from './build.js';
import { cutLabels, topLabels } from './cutaway.js';
import { glRatio, glRegister, glSceneRatio } from './gl-pool.js';
import { clear3pick, gen3Click, gen3Move } from './placing.js';
import { tqWant, tqWatch } from './quality.js';
import { SURF, surfMat } from './surface.js';

/* 3D */
export const V3 = {
  inited: false,
  objs: new Map(),
  geo: new Map(),
  mats: new Map(),
  shadows: true,
  edges: true,
  /** «Рентген» of the furniture: what is not hardware is translucent (applySel3D), the hardware stays solid */
  xray: false,
  /** Hardware (mesh.hw) on show: the «Фурнитура» switch of «Показ ▾»; hardware stays when the shell is hidden or faded. */
  hw: true,
  need: false
};
/** Mutable state of this module that other modules read or change. */
export const sceneState = {
  /** build raw meshes instead of THREE objects (sheets) */
  raw: false,
  viewMode: 'plan'
};
export const is3D = () => sceneState.viewMode === '3d' || sceneState.viewMode === 'split';
export const MATC = {
  wall: '#e8e4dc',
  slab: '#b9b4ab',
  frame: '#e3e0da',
  wood: '#a8835a',
  glass: '#a9d6ef',
  winframe: '#eceff2'
};
export function matFor(rgb, op = 1) {
  const k = rgb.map(v => v.toFixed(3)).join(',') + '|' + op;
  if (V3.mats.has(k)) return V3.mats.get(k);
  const c = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]).convertSRGBToLinear();
  const m = new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: op < 1,
    opacity: op,
    depthWrite: op >= 1,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });
  const s = m.clone();
  s.emissive = new THREE.Color(0x2b5cd6);
  s.emissiveIntensity = 0.55;
  m.userData.selMat = s;
  m.userData.rgb = rgb;
  V3.mats.set(k, m);
  return m;
}
export const edgeMat = () =>
  V3.edgeMat || (V3.edgeMat = new THREE.LineBasicMaterial({ color: 0x22262b, transparent: true, opacity: 0.55 }));
// smooth vertex normals for ceramics: averages faces sharing a position, keeps creases sharper than ~56°
/* Vertices of a triangle soup grouped by position (rounded to 0.1 mm): gid[v] = group of vertex v, n = groups.
   An open-addressing table on integer coordinates — the string keys of the first version took 3.5 s on the test
   house when entering 3D. */
export function vertGroups(pos) {
  const nV = (pos.length / 3) | 0,
    gid = new Int32Array(nV),
    qx = new Int32Array(nV),
    qy = new Int32Array(nV),
    qz = new Int32Array(nV);
  let size = 16;
  while (size < nV * 2) size <<= 1;
  const mask = size - 1,
    tab = new Int32Array(size).fill(-1);
  let n = 0;
  for (let v = 0; v < nV; v++) {
    const x = Math.round(pos[v * 3] * 10),
      y = Math.round(pos[v * 3 + 1] * 10),
      z = Math.round(pos[v * 3 + 2] * 10);
    qx[v] = x;
    qy[v] = y;
    qz[v] = z;
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
    for (;;) {
      const r = tab[h];
      if (r < 0) {
        tab[h] = v;
        gid[v] = n++;
        break;
      }
      if (qx[r] === x && qy[r] === y && qz[r] === z) {
        gid[v] = gid[r];
        break;
      }
      h = (h + 1) & mask;
    }
  }
  return { gid, n };
}
export function faceNormals(pos) {
  const nT = (pos.length / 9) | 0,
    fn = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    const ax = pos[o + 3] - pos[o],
      ay = pos[o + 4] - pos[o + 1],
      az = pos[o + 5] - pos[o + 2],
      bx = pos[o + 6] - pos[o],
      by = pos[o + 7] - pos[o + 1],
      bz = pos[o + 8] - pos[o + 2];
    const x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    const l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x / l;
    fn[t * 3 + 1] = y / l;
    fn[t * 3 + 2] = z / l;
  }
  return fn;
}
/** Smooth normals of a triangle soup: faces meeting at a vertex within ~57° are averaged (either winding). */
export function smoothNormals(pos, minDot = 0.55) {
  const nT = (pos.length / 9) | 0,
    nV = nT * 3,
    fn = faceNormals(pos);
  const { gid, n } = vertGroups(pos);
  // members of each group in ascending order: start[g] .. start[g + 1] in mem
  const start = new Int32Array(n + 1);
  for (let v = 0; v < nV; v++) start[gid[v] + 1]++;
  for (let g = 0; g < n; g++) start[g + 1] += start[g];
  const fill = start.slice(0, n),
    mem = new Int32Array(nV);
  for (let v = 0; v < nV; v++) mem[fill[gid[v]]++] = v;
  const out = new Float32Array(pos.length);
  for (let v = 0; v < nV; v++) {
    const t = (v / 3) | 0,
      f0 = fn[t * 3],
      f1 = fn[t * 3 + 1],
      f2 = fn[t * 3 + 2],
      g = gid[v];
    let sx = 0,
      sy = 0,
      sz = 0;
    for (let k = start[g], k1 = start[g + 1]; k < k1; k++) {
      const u = (mem[k] / 3) | 0;
      let g0 = fn[u * 3],
        g1 = fn[u * 3 + 1],
        g2 = fn[u * 3 + 2];
      let d = f0 * g0 + f1 * g1 + f2 * g2;
      if (d < 0) {
        g0 = -g0;
        g1 = -g1;
        g2 = -g2;
        d = -d;
      }
      if (d > minDot) {
        sx += g0;
        sy += g1;
        sz += g2;
      }
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    out[v * 3] = sx / l;
    out[v * 3 + 1] = sy / l;
    out[v * 3 + 2] = sz / l;
  }
  return out;
}
/**
 * Feature edges of a triangle soup, as THREE.EdgesGeometry draws them (an edge between faces turned by more than
 * `deg`, and every edge with one face), as line-segment positions. Same integer grouping as smoothNormals: the
 * three.js version builds string keys and took 1.9 s on the test house.
 */
export function featureEdges(pos, deg = 28) {
  const nT = (pos.length / 9) | 0,
    fn = faceNormals(pos),
    cosT = Math.cos((deg * Math.PI) / 180);
  const { gid } = vertGroups(pos);
  const first = new Map(),
    out = [];
  const seg = (va, vb) =>
    out.push(pos[va * 3], pos[va * 3 + 1], pos[va * 3 + 2], pos[vb * 3], pos[vb * 3 + 1], pos[vb * 3 + 2]);
  for (let t = 0; t < nT; t++) {
    for (let k = 0; k < 3; k++) {
      const va = t * 3 + k,
        vb = t * 3 + ((k + 1) % 3);
      let a = gid[va],
        b = gid[vb];
      if (a === b) continue; // degenerate
      if (a > b) [a, b] = [b, a];
      const key = a * 67108864 + b;
      const f = first.get(key);
      if (f === undefined) first.set(key, t * 4 + k);
      else if (f >= 0) {
        const u = f >> 2;
        if (fn[u * 3] * fn[t * 3] + fn[u * 3 + 1] * fn[t * 3 + 1] + fn[u * 3 + 2] * fn[t * 3 + 2] <= cosT) seg(va, vb);
        first.set(key, -1);
      }
    }
  }
  for (const f of first.values())
    if (f >= 0) {
      const t = f >> 2,
        k = f & 3;
      seg(t * 3 + k, t * 3 + ((k + 1) % 3));
    }
  return new Float32Array(out);
}
/** A group of raw meshes (no THREE objects): sheets collect the model geometry with it (blocks/views/soft3d). */
const v3stub = d => ({
  x: d,
  y: d,
  z: d,
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  },
  copy(o) {
    return this.set(o.x, o.y, o.z);
  }
});
function rawGroup(meshes) {
  const g = {
    isRaw: true,
    raw: meshes.filter(m => m.lod !== 'm' || meshState.lite), // the middle stage of a detail repeats the near one
    children: [],
    userData: {},
    visible: true,
    position: v3stub(0),
    rotation: v3stub(0),
    scale: v3stub(1),
    add(...o) {
      g.children.push(...o);
      return g;
    },
    remove() {}
  };
  return g;
}
/* ---------- level of detail: small parts are drawn only near the camera, their simple stand-ins only from afar ---------- */
/**
 * A part (a cell of hardware, a group of details) is drawn while its characteristic size on the screen is at least LOD_PX pixels.
 * The size is the size of its details for a cell (the mean longest edge of its triangles) and the diameter of its sphere for a group, kept
 * between LOD_SMIN and LOD_SMAX mm (a lone screw counts as a small fitting, a long run of hinges is not taller than a big bracket): a small fitting (120 mm) is drawn up to ≈4 m with the 45° lens of a window 1440 x 900 (the 3D area is about 770 px high),
 * a bracket of 300 mm up to ≈10 m; a bigger window, a narrower lens and a closer orthographic camera show the parts farther.
 */
const LOD_PX = 27;
const LOD_SMIN = 120;
const LOD_SMAX = 300;
/** The part leaves the near zone only this much farther than it entered (no flicker at the border). */
const LOD_HYST = 1.12;
const lodBox = new WeakMap();
const lodSph = new WeakMap();
/**
 * Scale of the screen for the level of detail: the size in pixels of a length s (mm) at the distance d (mm) is s·k/d with a
 * perspective camera and s·k with an orthographic one. k = half of the height of the 3D window in CSS pixels × the cell of the
 * projection matrix (the angle of view), the pixels of the drawing buffer are kept in step with the density of the screen.
 * @returns {{k:number, thr:number, ortho:boolean}} thr — the threshold LOD_PX in the same units
 */
function lodFrame() {
  const el = V3.r && V3.r.domElement;
  const h = (el && el.clientHeight) || 900;
  const e = V3.cam.projectionMatrix.elements;
  const ratio = typeof V3.r.getPixelRatio === 'function' ? V3.r.getPixelRatio() : 1;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  return { k: (h / 2) * e[5] * ratio, thr: LOD_PX * dpr, ortho: !!V3.cam.isOrthographicCamera };
}
/**
 * The distance from the camera to the sphere of a part (mm, to its surface) up to which the part is drawn: Infinity when an
 * orthographic camera shows it large enough, 0 when it is too small, `hyst` ≥ 1 widens the zone for a part that is already drawn.
 * @param {number} r radius of the sphere of the part (mm)
 * @param {{k:number, thr:number, ortho:boolean}} F lodFrame()
 * @param {number} [hyst]
 * @param {number} [size] characteristic size of the part when it is known (a cell: the size of its details, core/mesh.js `detailSize`);
 *   by default the diameter of the sphere
 */
function lodReach(r, F, hyst = 1, size) {
  const s = Math.min(LOD_SMAX, Math.max(LOD_SMIN, size || 2 * r));
  if (F.ortho) return (s * F.k * hyst) / F.thr >= 1 ? Infinity : 0;
  return ((s * F.k) / F.thr) * hyst;
}
V3.lodReach = lodReach;
V3.lodFrame = lodFrame;
/** False for a near-only / far-only part hidden at the current distance (edges toggles keep it hidden). */
export function lodOk(o) {
  if (o.userData && o.userData.animHide) return false; // hidden by the opening animation (open-anim-3d: the links of the closed state)
  const L = o.userData && o.userData.lod;
  if (!L || !o.parent) return true;
  if (o.userData.lodQ) return o.userData.lodAt === undefined ? L === 'n' : o.userData.lodAt === L;
  if (L === 'n' && V3.xray && o.userData.hw) return true;
  if (o.userData.lodC)
    return o.userData.lodNear === undefined ? true : L === 'n' ? o.userData.lodNear : !o.userData.lodNear;
  if (o.parent.userData.lodNear == null) return true;
  return (L === 'n') === !!o.parent.userData.lodNear;
}
/** Distance (mm, to the sphere of the cell) up to which a stage of a three-stage detail is drawn: s — its size (mm) without the bounds of lodReach, `on` — it is drawn already (LOD_HYST). */
function spotReach(s, F, on) {
  if (F.ortho) return s > 0 && (s * F.k * (on ? LOD_HYST : 1)) / F.thr >= 1 ? Infinity : -Infinity;
  return s > 0 ? ((s * F.k) / F.thr) * (on ? LOD_HYST : 1) : -Infinity;
}
/** World sphere {p, r} of the cell of a three-stage detail (userData.lodQ), cached as lodSphere. */
function spotSphere(m) {
  let c = lodSph.get(m);
  if (c) return c;
  const q = m.userData.lodQ;
  m.updateWorldMatrix(true, false);
  c = { p: new THREE.Vector3(q.p[0], q.p[1], q.p[2]).applyMatrix4(m.matrixWorld), r: q.r };
  lodSph.set(m, c);
  return c;
}
/** World sphere {p, r} of a mesh cell of a group (cached; the objects are rebuilt when they move). */
function lodSphere(m) {
  let c = lodSph.get(m);
  if (c) return c;
  const geo = m.geometry;
  if (!geo || !geo.attributes.position) return null;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  m.updateWorldMatrix(true, false);
  const bs = geo.boundingSphere;
  c = { p: bs.center.clone().applyMatrix4(m.matrixWorld), r: bs.radius * m.matrixWorld.getMaxScaleOnAxis() };
  lodSph.set(m, c);
  return c;
}
/**
 * Shows the near or the far parts of every object by their size on the screen (LOD_PX, see above). A group of meshes is near as a
 * whole; the cells of hardware and model details (userData.lodC, see core/mesh.js `meshes()`) are near each by its own sphere,
 * so that a long kitchen or a whole villa draws the screws and fittings only around the camera. extra — the group of the
 * engineering view (vwExtra), whose objects are handled the same way. Entering the near zone is at the threshold, leaving it —
 * at LOD_HYST times the threshold.
 */
export function lodApply(extra) {
  if (!V3.inited || !V3.objs) return;
  const cp = V3.cam.position;
  const F = lodFrame();
  lazyEnd = performance.now() + LAZY_BUDGET;
  lazyLeft = false;
  const roots = [...V3.objs.values()].map(o => o.obj);
  // the detailed replacements of the engineering view (walls by layers, frames, wires) are objects too
  if (extra && extra.children) roots.push(...extra.children);
  for (const g of roots) {
    if (!g || !g.userData) continue;
    let groups = g.userData.hasLod ? [g] : null;
    if (!groups && g.children)
      for (const ch of g.children) if (ch.userData && ch.userData.hasLod) (groups = groups || []).push(ch);
    if (!groups) continue;
    for (const gg of groups) {
      if (gg.userData.hasLazy) lazyApply(gg, cp);
      let c = lodBox.get(gg);
      if (!c) {
        const b = new THREE.Box3().setFromObject(gg);
        if (b.isEmpty()) continue;
        c = { p: b.getCenter(new THREE.Vector3()), r: b.getSize(new THREE.Vector3()).length() / 2 };
        lodBox.set(gg, c);
      }
      const d = cp.distanceTo(c.p) - c.r;
      const near = d < lodReach(c.r, F, gg.userData.lodNear ? LOD_HYST : 1);
      const flip = gg.userData.lodNear !== near;
      gg.userData.lodNear = near;
      for (const m of gg.children) {
        const L = m.userData.lod;
        if (!L) continue;
        const sq = m.userData.lodQ;
        if (sq) {
          // a cell of a detail with three stages (core/mesh.js `spot`): near, the middle silhouette, nothing
          const w = spotSphere(m),
            u = m.userData,
            ds = cp.distanceTo(w.p) - w.r;
          const at =
            ds < spotReach(sq.a, F, u.lodAt === 'n')
              ? 'n'
              : ds < spotReach(sq.b, F, u.lodAt === 'n' || u.lodAt === 'm')
                ? 'm'
                : 'f';
          if (u.lodAt === at) continue;
          u.lodAt = at;
          m.visible = u.animHide ? false : at === L && (!u.edge || V3.edges);
          continue;
        }
        let nr = near;
        if (m.userData.lodC) {
          const q = lodSphere(m);
          if (q) {
            nr = cp.distanceTo(q.p) - q.r < lodReach(q.r, F, m.userData.lodNear ? LOD_HYST : 1, m.userData.lodS);
            if (m.userData.lodNear === nr) continue;
            m.userData.lodNear = nr;
          }
        } else if (!flip) continue;
        // the x-ray keeps the small hardware parts at any distance
        const show = L === 'n' ? nr || (V3.xray && !!m.userData.hw) : !nr;
        m.visible = m.userData.animHide ? false : m.userData.edge ? show && V3.edges : show;
      }
    }
  }
  lazyExtra = extra;
  lazyMore();
}
/** Lazy near-only parts (ribs of a long conduit): built the first time the camera comes close to their piece. */
const LAZY_NEAR = 3000;
/** The time one lodApply may spend on building the lazy parts that came near, ms; the rest are built by the next calls (lazyMore). */
const LAZY_BUDGET = 40;
let lazyEnd = 0,
  lazyLeft = false,
  lazyT = 0,
  lazyExtra = null;
/** After a lodApply that left lazy parts unbuilt (the budget ran out): the next portion after a frame. */
function lazyMore() {
  if (!lazyLeft || lazyT) return;
  lazyT = setTimeout(() => {
    lazyT = 0;
    lodApply(lazyExtra);
    req3();
  }, 16);
}
function lazyApply(gg, cp) {
  for (const m of gg.children) {
    const z = m.userData.lz;
    if (!z) continue;
    const near = Math.hypot(cp.x - z.c[0], cp.y - z.c[1], cp.z - z.c[2]) - z.r < LAZY_NEAR;
    // a zoom into a kitchen or a bathroom brings hundreds of lazy parts near at once: they are built portion by portion, a frame between
    if (near && !z.done && performance.now() > lazyEnd) {
      lazyLeft = true;
      m.visible = false;
      continue;
    }
    if (near && !z.done) {
      z.done = true;
      try {
        const pos = z.gen();
        if (pos && pos.length) {
          m.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          m.geometry.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos), 3));
          m.geometry.computeBoundingSphere();
        }
      } catch (err) {
        console.error(err);
      }
    }
    m.visible = near;
  }
}
/**
 * Adds a lazy part to a group from meshGroup: gen() returns the positions (smooth shading), c / r — the centre and the
 * radius of the piece. Nothing in the test / export mode (no camera there).
 */
export function lazyPart(g, gen, c, r, rgb, tag) {
  if (sceneState.raw || !g || typeof g.add !== 'function' || !THREE.Mesh) return;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), matFor(rgb, 1));
  mesh.userData.lz = { gen, c, r };
  mesh.userData.part = tag;
  mesh.userData.base = mesh.material;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  g.add(mesh);
  g.userData.hasLod = true;
  g.userData.hasLazy = true;
}
/**
 * Adds the result of meshGroup to a THREE group. The software 3D (sceneState.raw) gets plain raw groups, which a THREE
 * group cannot hold: they are carried in userData.rawKids and picked up by soft3d.
 */
export function groupAddMesh(g, child) {
  if (child && child.isRaw) (g.userData.rawKids || (g.userData.rawKids = [])).push(child);
  else g.add(child);
}
/** Geometries of equal content on a phone: key → [geometry], with a use count in geometry.userData.refs. */
const DEDUP = new Map();
const DEDUP_MAX = 12000;
/**
 * A geometry for the positions of a mesh, shared with the earlier meshes of the same content (a phone: the sockets,
 * spots and fittings of one kind are built many times in local coordinates). The content is compared in full.
 * @param {{pos:Float32Array, smooth?:boolean, crease?:number}} m raw mesh
 * @returns {object} THREE.BufferGeometry (use count raised; give it back with geoRelease)
 */
function dedupGeometry(m) {
  const n = m.pos.length;
  const u = new Uint32Array(m.pos.buffer, m.pos.byteOffset, n);
  let h = 2166136261;
  for (let i = 0; i < n; i++) h = Math.imul(h ^ u[i], 16777619);
  const key = n + '|' + (m.smooth ? 1 : 0) + '|' + (m.crease || m.seam || 0) + '|' + h;
  const list = DEDUP.get(key) || [];
  for (const g of list) {
    const a = g.userData.src;
    let same = a.length === n;
    for (let i = 0; same && i < n; i++) if (a[i] !== u[i]) same = false;
    if (same) {
      g.userData.refs++;
      return g;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  if (m.smooth) geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(m.pos, m.crease || m.seam), 3));
  else geo.computeVertexNormals();
  geo.userData.dk = key;
  geo.userData.refs = 1;
  geo.userData.src = u;
  list.push(geo);
  DEDUP.set(key, list);
  return geo;
}
/**
 * Gives a geometry back: a shared one is freed when the last mesh using it goes, a plain one at once.
 * @param {object} geo THREE.BufferGeometry
 */
export function geoRelease(geo) {
  const ud = geo.userData;
  if (ud && ud.kk) {
    if (--ud.refs > 0) return;
    if (KEYED.get(ud.kk) === geo) KEYED.delete(ud.kk);
  } else if (ud && ud.dk) {
    if (--ud.refs > 0) return;
    const list = DEDUP.get(ud.dk);
    if (list) {
      list.splice(list.indexOf(geo), 1);
      if (!list.length) DEDUP.delete(ud.dk);
    }
  }
  geo.dispose();
}
/**
 * Number of distinct shared geometries and the uses saved by sharing (for the diagnostics and the tests).
 * @returns {{shared:number, uses:number}}
 */
export function dedupStats() {
  let shared = 0,
    uses = 0;
  for (const l of DEDUP.values())
    for (const g of l) {
      shared++;
      uses += g.userData.refs;
    }
  return { shared, uses };
}
/**
 * The translucent material of the «Рентген» view for a mesh of colour rgb (0..1): a cold tint of its colour at 0.18, no depth write.
 * @param {number[]} rgb
 */
export function xrayMat(rgb) {
  const t = [0.3, 0.45, 0.62];
  return matFor(
    rgb.map((v, i) => v * 0.35 + t[i] * 0.65),
    0.18
  );
}
/** Geometries shared by a key of the caller (meshGroup opts.key): key → geometry, use count in geometry.userData.refs, freed by geoRelease. */
const KEYED = new Map();
/**
 * The geometry of key k: the one built before while a mesh still uses it (use count raised), else make() (count 1).
 * @param {string} k the key (equal keys must mean equal content)
 * @param {Function} make () => THREE.BufferGeometry
 * @returns {object} THREE.BufferGeometry (give it back with geoRelease)
 */
function keyedGeometry(k, make) {
  let geo = KEYED.get(k);
  if (geo) {
    geo.userData.refs++;
    return geo;
  }
  geo = make();
  geo.userData.kk = k;
  geo.userData.refs = 1;
  KEYED.set(k, geo);
  return geo;
}
/**
 * Number of the geometries shared by key and of their uses (the tests of the incremental 3D of the assemblies).
 * @returns {{geos:number, uses:number}}
 */
function keyedStats() {
  let uses = 0;
  for (const g of KEYED.values()) uses += g.userData.refs;
  return { geos: KEYED.size, uses };
}
/** A raw mesh moved by the column-major 4×4 matrix a (a rotation and a shift: the winding stays). */
function rawMoved(m, a) {
  const p = m.pos,
    q = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    q[i] = a[0] * x + a[4] * y + a[8] * z + a[12];
    q[i + 1] = a[1] * x + a[5] * y + a[9] * z + a[13];
    q[i + 2] = a[2] * x + a[6] * y + a[10] * z + a[14];
  }
  return { ...m, pos: q };
}
/**
 * THREE group of raw meshes (MB().meshes()): one THREE.Mesh per raw mesh, the feature edges with opts.edges.
 * opts.shared — a Map raw mesh → geometry of the caller (kept by it, never freed by disposeObj); opts.key(m, i) — a key of the content of
 * raw mesh i: the geometry is shared with the meshes of the same key still in the scene (built once, freed with the last of them — the
 * parts of an assembly that did not change are not built again); opts.matrix — the column-major 4×4 placement of the group (a rotation and
 * a shift), for meshes built in local axes.
 */
export function meshGroup(meshes, opts = {}) {
  if (sceneState.raw) return rawGroup(opts.matrix ? meshes.map(m => rawMoved(m, opts.matrix)) : meshes);
  const g = new THREE.Group();
  if (opts.matrix) {
    // a group without matrices (a stand-in of the library in a test): the meshes are moved themselves, nothing is shared
    if (!g.matrix || !g.quaternion)
      return meshGroup(
        meshes.map(m => rawMoved(m, opts.matrix)),
        { ...opts, matrix: null, key: null }
      );
    g.matrix.fromArray(opts.matrix);
    g.matrix.decompose(g.position, g.quaternion, g.scale);
  }
  meshes.forEach((m, i) => {
    const kk = opts.key ? opts.key(m, i) : null;
    let geo = opts.shared ? opts.shared.get(m) : null;
    if (!geo && !kk && meshState.lite && !opts.shared && !m.uv && m.pos.length <= DEDUP_MAX) geo = dedupGeometry(m);
    const make = () => {
      const gm = new THREE.BufferGeometry();
      gm.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
      if (m.smooth) gm.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(m.pos, m.crease || m.seam), 3));
      else gm.computeVertexNormals();
      if (m.uv) gm.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
      return gm;
    };
    if (!geo && kk) geo = keyedGeometry(kk, make);
    if (!geo) {
      geo = make();
      if (opts.shared) opts.shared.set(m, geo);
    }
    const mesh = new THREE.Mesh(geo, m.surf ? surfMat(m.color, m.op, m.surf, matFor) : matFor(m.color, m.op));
    mesh.userData.part = m.tag;
    mesh.userData.rgb = m.color;
    if (m.hw) {
      mesh.userData.hw = true;
      g.userData.hasHw = true;
    }
    if (m.grp) mesh.userData.grp = m.grp;
    if (m.runs) mesh.userData.runs = m.runs;
    if (m.lod) {
      mesh.userData.lod = m.lod;
      if (m.lodC) {
        mesh.userData.lodC = true;
        if (m.lodS) mesh.userData.lodS = m.lodS;
        if (m.lodQ) mesh.userData.lodQ = m.lodQ;
      }
      g.userData.hasLod = true;
    }
    mesh.castShadow = m.op >= 1 && !m.lodQ; // hundreds of small connectors and screws cast no shadow: it doubles their triangles and is not seen
    mesh.receiveShadow = true;
    mesh.userData.base = mesh.material;
    if (opts.shared) mesh.userData.shared = true;
    if (m.lod === 'm' && !meshState.lite) mesh.visible = false; // the middle stage appears by lodApply only (a preview, a sample: the near one)
    g.add(mesh);
    if (opts.edges && m.op >= 1 && m.pos.length < 9 * 20000 && !(m.lodQ && m.lodQ.lines === false)) {
      let eg = (opts.shared && opts.shared.get('e' + m.pos.length + '_' + m.pos[0])) || null;
      const makeE = () => {
        const ge = new THREE.BufferGeometry();
        ge.setAttribute('position', new THREE.BufferAttribute(featureEdges(m.pos, 28), 3));
        return ge;
      };
      if (!eg && kk) eg = keyedGeometry(kk + '|e', makeE);
      if (!eg) {
        eg = makeE();
        if (opts.shared) opts.shared.set('e' + m.pos.length + '_' + m.pos[0], eg);
      }
      const l = new THREE.LineSegments(eg, edgeMat());
      l.userData.edge = true;
      l.userData.part = m.tag;
      if (m.grp) l.userData.grp = m.grp;
      if (m.lod) l.userData.lod = m.lod;
      if (m.lodC) {
        l.userData.lodC = true;
        if (m.lodS) l.userData.lodS = m.lodS;
        if (m.lodQ) l.userData.lodQ = m.lodQ;
      }
      if (opts.shared) l.userData.shared = true;
      l.visible = V3.edges && (m.lod !== 'm' || meshState.lite);
      g.add(l);
    }
  });
  return g;
}
/**
 * Sets the pixel ratio of the main view by the size of the built scene: on a phone a big scene (many triangles) is drawn
 * with a lower ratio, which shrinks the canvas buffers. A computer keeps its ratio.
 * @returns {number} triangles counted in the scene
 */
export function fitPixelRatio() {
  if (!V3.inited || typeof V3.r.getPixelRatio !== 'function') return 0;
  let tris = 0;
  V3.root.traverse(o => {
    if (o.isMesh && o.visible && o.geometry) {
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3;
    }
  });
  const want = glSceneRatio(tris) || glRatio(2, false);
  if (Math.abs(V3.r.getPixelRatio() - want) > 1e-6) V3.r.setPixelRatio(want);
  return tris;
}
/** Hides the hint of the navigation of the 3D window (#v3msg) once the user acted with the mouse there; a message of the 3D (an error) stays. */
function v3NavHintOff() {
  const m = $('#v3msg');
  if (m && !V3.lost && /вращать/.test(m.textContent)) m.classList.add('seen');
}
export function init3D() {
  if (V3.inited) return true;
  if (!HAS3() || !THREE.OrbitControls) {
    $('#v3msg').textContent = '3D-библиотека не загрузилась. Обновите страницу.';
    return false;
  }
  const host = $('#v3');
  // phones: less memory for the GPU (a lost WebGL context showed a blank 3D), no soft shadows by default
  const phone = document.documentElement && document.documentElement.dataset.form === 'phone';
  let r;
  try {
    r = new THREE.WebGLRenderer({ antialias: !phone, stencil: true, powerPreference: phone ? 'low-power' : 'default' });
  } catch (err) {
    try {
      r = new THREE.WebGLRenderer({ antialias: false });
    } catch (err2) {
      $('#v3msg').textContent =
        '3D недоступно: браузер не дал WebGL. Закройте лишние вкладки или перезапустите браузер.';
      return false;
    }
  }
  r.setPixelRatio(glRatio(2, false));
  if (phone && V3.shadows && !V3.shadowsSet) V3.shadows = false;
  // a phone builds the light 3D: no near-only micro details, the lowest surface quality
  meshState.lite = phone;
  if (phone) meshState.TQK = tqWant();
  r.shadowMap.enabled = V3.shadows;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputEncoding = THREE.sRGBEncoding;
  host.insertBefore(r.domElement, host.firstChild);
  const scene = new THREE.Scene();
  const skin = document.documentElement && document.documentElement.dataset.skin;
  const kalka = skin === 'kalka' || skin === 'mac';
  scene.background = new THREE.Color(skin === 'mac' ? 0xeceef2 : kalka ? 0xdfe4e0 : 0x1b1f25);
  const cam = new THREE.PerspectiveCamera(45, 1, 20, 800000);
  cam.up.set(0, 0, 1);
  cam.position.set(-6000, -8000, 7000);
  const ctl = new THREE.OrbitControls(cam, r.domElement);
  ctl.screenSpacePanning = true;
  ctl.mouseButtons = { LEFT: -1, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  ctl.enableZoom = false;
  ctl.addEventListener('change', req3);
  ctl.addEventListener('change', () => {
    if (typeof tqWatch === 'function') tqWatch();
    lodApply();
  });
  ctl.addEventListener('end', () => camNavDone(0));
  scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x3a4048, 0.62));
  const amb = new THREE.AmbientLight(0xffffff, 0.18);
  scene.add(amb);
  const sun = new THREE.DirectionalLight(0xfff4e6, 0.95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 8;
  scene.add(sun);
  scene.add(sun.target);
  const grid = new THREE.GridHelper(60000, 60, kalka ? 0xaab4ae : 0x39414b, kalka ? 0xc7cfca : 0x262c33);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = -3;
  scene.add(grid);
  const root = new THREE.Group();
  scene.add(root);
  const tc = new THREE.TransformControls(cam, r.domElement);
  tc.setSize(0.9);
  tc.addEventListener('change', req3);
  tc.addEventListener('dragging-changed', e => {
    ctl.enabled = !e.value && !camLocked();
    if (e.value) {
      pushUndo();
    } else {
      changed();
    }
  });
  tc.addEventListener('objectChange', () => {
    const o = tc.object;
    if (!o) return;
    const e = byId(o.userData.id);
    if (!e || e.type !== 'inst') return;
    e.p = P(o.position.x, o.position.y);
    e.z = o.position.z;
    e.rot = o.rotation.z;
    const rec = V3.objs.get(e.id);
    if (rec) rec.key = key3(e);
    documentState.docVer++;
    dirty();
  });
  scene.add(tc);
  Object.assign(V3, { inited: true, r, scene, cam, ctl, sun, root, tc, grid, host });
  if (phone && $('#v3msg')) $('#v3msg').textContent = 'Один палец — вращать · два пальца — сдвиг · касание — выбрать';
  // a phone may drop the WebGL context (memory, app switch): show a message, wait for it back and redraw instead of a blank view
  glRegister(r, 'main', {
    keep: true,
    onLost: () => {
      V3.lost = true;
      const m = $('#v3msg');
      if (m) {
        m.textContent = '3D: видеопамять сброшена браузером — восстанавливаю…';
        m.classList.remove('seen');
      }
    },
    onRestored: () => {
      V3.lost = false;
      const m = $('#v3msg');
      if (m) m.textContent = phone ? 'Один палец — вращать · два пальца — сдвиг · касание — выбрать' : '';
      req3();
    }
  });
  if (uiHooks.v3Init) uiHooks.v3Init();
  // the hint of the navigation (a small line in the corner) goes away after the first action of the mouse in the 3D window; the messages of the 3D
  // itself (no WebGL, the video memory dropped) are shown again by their own code (v3NavHintOff)
  for (const t of ['pointerdown', 'wheel'])
    r.domElement.addEventListener(t, v3NavHintOff, { once: true, passive: true });
  // camera: Ctrl+LMB orbit, Ctrl+RMB (or RMB / MMB) pan; OrbitControls swaps rotate/pan when Ctrl is held, hence the inverted map
  host.addEventListener(
    'pointerdown',
    ev => {
      const M = THREE.MOUSE;
      ctl.mouseButtons =
        ev.ctrlKey || ev.metaKey
          ? { LEFT: M.PAN, MIDDLE: M.ROTATE, RIGHT: M.ROTATE }
          : { LEFT: -1, MIDDLE: M.PAN, RIGHT: M.PAN };
    },
    true
  );
  r.domElement.addEventListener(
    'wheel',
    ev => {
      ev.preventDefault();
      if (camLocked()) return;
      camNavDone(400);
      if (ev.ctrlKey)
        // a touchpad pinch: small deltas — scaled up
        zoom3({ clientX: ev.clientX, clientY: ev.clientY, deltaY: ev.deltaY * 6, deltaMode: 0 });
      else if (wheelIsPad(ev)) pad3(ev);
      else zoom3(ev);
    },
    { passive: false }
  );
  // a pinch on a touch screen: OrbitControls dolly works only while a finger is down (the wheel is ours)
  host.addEventListener(
    'pointerdown',
    ev => {
      ctl.enableZoom = ev.pointerType === 'touch';
    },
    true
  );
  for (const t of ['pointerup', 'pointercancel'])
    host.addEventListener(
      t,
      ev => {
        if (ev.pointerType === 'touch') setTimeout(() => (ctl.enableZoom = false), 0);
      },
      true
    );
  try {
    cutLabels();
    topLabels();
  } catch (err) {}
  new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    fitCamProj();
  }).observe(host);
  let down = null;
  r.domElement.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, b: e.button };
  });
  r.domElement.addEventListener('pointermove', e => {
    // a mode that takes the pointer of the 3D window itself (the MEP mode, blocks/mep)
    if (uiHooks.v3Hover && !(e.buttons & 1) && uiHooks.v3Hover(e)) return;
    if (commandsState.cmd && commandsState.cmd.pick3 && commandsState.cmd.preview3 && !(e.buttons & 1)) {
      try {
        commandsState.cmd.preview3(commandsState.cmd.pick3(e));
      } catch (err) {
        console.error(err);
      }
    } else if (wantsPoint() && !(e.buttons & 1)) {
      try {
        gen3Move(e);
      } catch (err) {
        console.error(err);
      }
    }
  });
  r.domElement.addEventListener('pointerleave', () => {
    if (!(commandsState.cmd && commandsState.cmd.pick3)) clear3pick();
  });
  r.domElement.addEventListener('pointerup', e => {
    if (!down || down.b !== 0 || tc.dragging) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
    if (uiHooks.v3Tap && uiHooks.v3Tap(e)) return;
    if (wantsPoint() && !(commandsState.cmd && commandsState.cmd.pick3)) {
      try {
        gen3Click(e);
      } catch (err) {
        console.error(err);
      }
      return;
    }
    pick3(e);
  });
  r.domElement.addEventListener('contextmenu', e => {
    e.preventDefault();
    showCtx(e.clientX, e.clientY, cur.r ? cur.r.p : null);
  });
  r.domElement.addEventListener('dblclick', e => {
    if (uiHooks.v3Dbl && uiHooks.v3Dbl(e)) return;
    if (camLocked()) return;
    const hit = hit3(e);
    if (hit) {
      ctl.target.copy(hit.point);
      ctl.update();
      camNavDone(0);
      req3();
    }
  });
  return true;
}
/**
 * The projection of the 3D window: the aspect of the window and, in the view from a camera of the project (`V3.camView`), its lens — the field of view of the
 * focal length for the frame, the clip planes, the shift of the vertical correction — and the frame over the picture (`#v3camfr`: the dimmed rest and the safe frames).
 */
function fitCamProj() {
  const cam = V3.cam,
    host = V3.host;
  if (!cam || !host) return;
  const w = host.clientWidth,
    h = host.clientHeight;
  if (!w || !h) return;
  cam.aspect = w / h;
  const v = V3.camView;
  const fr = host.querySelector('#v3camfr');
  if (!v) {
    cam.clearViewOffset();
    if (V3.camSave) {
      cam.fov = V3.camSave.fov;
      cam.near = V3.camSave.near;
      cam.far = V3.camSave.far;
      V3.camSave = null;
    }
    cam.updateProjectionMatrix();
    if (fr) fr.hidden = true;
    req3();
    return;
  }
  if (!V3.camSave) V3.camSave = { fov: cam.fov, near: cam.near, far: cam.far };
  const A = v.aspect;
  const tanVF = v.tanVF; // tangent of the half vertical angle of the frame
  let fw, fh;
  if (A >= w / h) {
    fw = w * 0.94;
    fh = fw / A;
  } else {
    fh = h * 0.94;
    fw = fh * A;
  }
  const tanV = tanVF * (h / fh);
  cam.fov = (2 * Math.atan(tanV) * 180) / Math.PI;
  cam.near = v.near;
  cam.far = v.far;
  cam.clearViewOffset();
  // the lens shift of the vertical correction: the axis is horizontal, the picture goes up by `shift` of the half height of the window so that the centre of the frame shows the pitch `vpitch`
  const shift = v.vpitch ? -Math.tan(v.vpitch) / tanV : 0;
  V3.camShift = shift;
  if (shift) cam.setViewOffset(w, h, 0, (shift * h) / 2, w, h);
  else cam.updateProjectionMatrix();
  V3.camFrame = { x: (w - fw) / 2, y: (h - fh) / 2, w: fw, h: fh, tanV };
  if (fr) {
    fr.hidden = false;
    const st = fr.style;
    st.left = V3.camFrame.x + 'px';
    st.top = V3.camFrame.y + 'px';
    st.width = fw + 'px';
    st.height = fh + 'px';
    fr.dataset.label = v.label || '';
    for (const [i, k] of [0.9, 0.8].entries()) {
      const sf = fr.children[i];
      if (!sf) continue;
      sf.style.left = ((1 - k) / 2) * 100 + '%';
      sf.style.top = ((1 - k) / 2) * 100 + '%';
      sf.style.width = k * 100 + '%';
      sf.style.height = k * 100 + '%';
      sf.hidden = !v.safe;
    }
  }
  req3();
}
/**
 * Switches the 3D window to the view from a camera of the project or back (null). `v` = { aspect, tanVF (half vertical angle of the frame, tangent),
 * near, far, vpitch (rad: the pitch of the centre of the frame with the vertical correction, 0 — none), safe (show the safe frames), label }. The orbit, the pan and the zoom keep working; only the lens is the camera's.
 */
export function setCamView(v) {
  if (!V3.inited) return false;
  V3.camView = v || null;
  // a locked camera: the orbit and the pan of the window are off (the wheel and the double click check camLocked)
  if (V3.ctl) V3.ctl.enabled = !camLocked();
  const host = V3.host;
  let fr = host.querySelector('#v3camfr');
  if (v && !fr) {
    fr = document.createElement('div');
    fr.id = 'v3camfr';
    fr.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 2; i++) fr.appendChild(document.createElement('i'));
    host.appendChild(fr);
  }
  fitCamProj();
  return true;
}
/** Is the 3D window in the view from a camera that is locked («Зафиксировать камеру»): the gestures do not move the view. */
export function camLocked() {
  return !!(V3.camView && V3.camView.lock);
}
let camNavT = 0;
/**
 * The end of a gesture that moved the 3D window: in the view from a camera that is not locked, `V3.camView.onNav` (views/camera.js) writes the place of the
 * window into the camera of the project — at once (`ms` 0: the end of an orbit or a pan) or after `ms` of quiet (the wheel turns in many steps).
 * @param {number} ms delay, ms
 */
function camNavDone(ms) {
  const v = V3.camView;
  if (!v || v.lock || typeof v.onNav !== 'function') return;
  clearTimeout(camNavT);
  const run = () => {
    if (V3.camView === v || (V3.camView && V3.camView.onNav === v.onNav)) v.onNav();
  };
  if (ms) camNavT = setTimeout(run, ms);
  else run();
}
/**
 * A picture of the view from a camera exactly `w` × `h` px (PNG data URL): the drawing buffer is set to that size for one frame, the lens is the frame of the
 * camera without the margin of the window (the field of view of the frame, the lens shift of the vertical correction, the clip planes and the section plane),
 * then the window gets its size back. Null outside the view from a camera or when the size is over the limit of the video card.
 * @param {number} w width, px
 * @param {number} h height, px
 * @returns {string|null}
 */
export function camShot(w, h) {
  const v = V3.camView;
  if (!V3.inited || !v || V3.lost) return null;
  const r = V3.r,
    cam = V3.cam;
  const gl = r.getContext();
  const mx = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0]);
  if (!(w >= 1 && h >= 1) || w > mx || h > mx) return null;
  const size = new THREE.Vector2();
  r.getSize(size);
  const pr = r.getPixelRatio();
  let url = null;
  try {
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = (2 * Math.atan(v.tanVF) * 180) / Math.PI;
    cam.near = v.near;
    cam.far = v.far;
    cam.clearViewOffset();
    const shift = v.vpitch ? -Math.tan(v.vpitch) / v.tanVF : 0;
    if (shift) cam.setViewOffset(w, h, 0, (shift * h) / 2, w, h);
    else cam.updateProjectionMatrix();
    lodApply();
    render3Main();
    url = r.domElement.toDataURL('image/png');
  } catch (err) {
    console.error(err);
    url = null;
  } finally {
    r.setPixelRatio(pr);
    r.setSize(size.x, size.y, false);
    fitCamProj();
    lodApply();
    req3();
  }
  return url;
}
SURF.redraw = () => req3();
export function req3() {
  if (V3.need) return;
  V3.need = true;
  requestAnimationFrame(() => {
    V3.need = false;
    if (V3.inited && is3D() && !V3.lost) {
      try {
        if (uiHooks.flowFxScale) uiHooks.flowFxScale();
        render3Main();
      } catch (err) {
        console.error(err);
      }
    }
  });
}
export function cats3() {
  const c = Object.assign({}, (S.x && S.x.cats3) || {});
  const e = S.x && S.x.clip != null ? byId(S.x.clip) : null;
  if (e && e.vw && e.vw.cats) Object.assign(c, e.vw.cats);
  for (const k of Object.keys(c)) if (!c[k] || c[k] === 'on') delete c[k];
  return c;
}
