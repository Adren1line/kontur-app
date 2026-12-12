/**
 * blocks/view3d/section-caps
 *
 * Section caps for clipped 3D (WebGL): where a clipping plane cuts a solid, the cut is closed with a fill instead of an empty shell.
 * Classic stencil capping per plane: back faces of the solids increment, front faces decrement, the plane quad is drawn where the
 * count is not zero (clipped by the other planes of the cube). Solids are grouped by fill colour, not by object, so a pass costs two
 * draws of the group plus the quad; planes and groups that the cut does not touch are skipped. The outline of every cut element is a
 * thin line sliced on the CPU (cached). Fill rule: «black» (plain 3D views) or «mat» (engineering views: by materials of the layers).
 * The rule is pure (capFillRule, capsPlan) and is covered by tests without WebGL; renderCapped needs a renderer with a stencil buffer.
 */
import { documentState } from '../../core/document.js';

/** Fill of the section in plain 3D views. */
const CAP_BLACK = '#111111';
/** Outline colours: light on the black fill, dark on the colour fill. */
const OUT_LIGHT = '#d8d4c8';
const OUT_DARK = '#0d0e10';
/** What the last capped render did (for tests and the bench); null when nothing was capped. */
const capState = { last: null };
const CAP = { mats: new Map(), lines: null, lineKey: '', geoBox: new WeakMap(), solid: new WeakMap() };

/**
 * Fill rule of the cut: 'black' for plain 3D views ('v3' — the main 3D view, 'sbox' — the section-box view), 'mat' (by materials
 * of the layers) for the engineering ones (horizontal / complex section, 3D cube, section). The view's own setting wins.
 */
export function capFillRule(kind, setting) {
  if (setting === 'black' || setting === 'mat') return setting;
  return kind === 'v3' || kind === 'sbox' ? 'black' : 'mat';
}
/** Colour of the cap of a material colour (rgb 0..1): the layer colour, darker. */
function capColor(rgb, mode) {
  if (mode === 'black') return CAP_BLACK;
  const h = v =>
    Math.max(0, Math.min(255, Math.round(v * 255 * 0.62)))
      .toString(16)
      .padStart(2, '0');
  return '#' + h(rgb[0]) + h(rgb[1]) + h(rgb[2]);
}
/** Normal of a THREE.Plane as an array. */
const plN = p => [p.normal.x, p.normal.y, p.normal.z];
/** Signed distances of the nearest and the farthest corner of a box [x0,y0,z0,x1,y1,z1] from a plane (n, d): [min, max]. */
function boxDist(b, n, d) {
  let lo = d,
    hi = d;
  for (let k = 0; k < 3; k++) {
    const a = n[k] * b[k],
      c = n[k] * b[k + 3];
    lo += Math.min(a, c);
    hi += Math.max(a, c);
  }
  return [lo, hi];
}
/**
 * Passes of the capping for items [{ok, fill, box}] (ok — owner key: all items of one owner are one closed solid; box — world box)
 * and planes [{n, d}]: one pass per plane and fill colour, listing the items of the owners that the plane cuts and that are not
 * entirely outside another plane. Pure.
 */
function capsPlan(items, planes) {
  const owners = new Map();
  items.forEach((it, i) => {
    let o = owners.get(it.ok);
    if (!o) owners.set(it.ok, (o = { fill: it.fill, idx: [], box: it.box.slice() }));
    o.idx.push(i);
    for (let k = 0; k < 3; k++) {
      o.box[k] = Math.min(o.box[k], it.box[k]);
      o.box[k + 3] = Math.max(o.box[k + 3], it.box[k + 3]);
    }
  });
  const passes = [];
  planes.forEach((pl, pi) => {
    const by = new Map();
    for (const o of owners.values()) {
      const [lo, hi] = boxDist(o.box, pl.n, pl.d);
      if (!(lo < 0 && hi > 0)) continue;
      if (planes.some((q, qi) => qi !== pi && boxDist(o.box, q.n, q.d)[1] < 0)) continue;
      if (!by.has(o.fill)) by.set(o.fill, { pi, fill: o.fill, idx: [], box: o.box.slice() });
      const g = by.get(o.fill);
      g.idx.push(...o.idx);
      for (let k = 0; k < 3; k++) {
        g.box[k] = Math.min(g.box[k], o.box[k]);
        g.box[k + 3] = Math.max(g.box[k + 3], o.box[k + 3]);
      }
    }
    passes.push(...by.values());
  });
  return passes;
}
/** Local box of a geometry (cached per geometry). */
function localBox(geo) {
  let b = CAP.geoBox.get(geo);
  if (b) return b;
  const a = geo.attributes && geo.attributes.position && geo.attributes.position.array;
  if (!a || !a.length) return null;
  b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 3)
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], a[i + k]);
      b[k + 3] = Math.max(b[k + 3], a[i + k]);
    }
  CAP.geoBox.set(geo, b);
  return b;
}
/** A function mapping a point of the mesh to the world (matrixWorld; without it the positions of the parents are added). */
function worldFn(o) {
  const e = o.matrixWorld && o.matrixWorld.elements;
  if (e)
    return (x, y, z) => [
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14]
    ];
  let ox = 0,
    oy = 0,
    oz = 0;
  for (let p = o; p; p = p.parent) {
    if (!p.position) continue;
    ox += p.position.x || 0;
    oy += p.position.y || 0;
    oz += p.position.z || 0;
  }
  return (x, y, z) => [x + ox, y + oy, z + oz];
}
/** Colour of a mesh material as rgb 0..1 (sRGB). */
function matRgb(m) {
  if (m.userData && m.userData.rgb) return m.userData.rgb;
  const c = m.color;
  if (c && c.r !== undefined) return [Math.pow(c.r, 1 / 2.2), Math.pow(c.g, 1 / 2.2), Math.pow(c.b, 1 / 2.2)];
  return [0.8, 0.78, 0.74];
}
/** The element object (userData.id / eid) that a mesh belongs to, or null. */
function ownerOf(o) {
  for (let p = o; p; p = p.parent) {
    const u = p.userData;
    if (u && (u.id != null || u.eid != null)) return p;
  }
  return null;
}
/**
 * Solid meshes of the scene as capping items: { mesh, ok, fill, box }. Transparent and ghost materials and edge lines are left out.
 * 'black' — one fill; 'mat' — the colour of the layer for layered objects (userData.capLayers), otherwise the dominant colour of the element.
 * skip(owner) — elements that bring their own caps (the cut walls of the cutaway) are left out.
 */
function capItems(scene, mode, skip) {
  const list = [];
  scene.traverseVisible(o => {
    if (!o.isMesh || !o.geometry || o.userData.edge || o.userData.noCap) return;
    const m = o.userData.base || o.material;
    if (!m || (m.transparent && m.opacity < 0.5)) return;
    const own = ownerOf(o);
    if (!own) return; // only elements are solids (the ground, grids and helpers are not)
    if (skip && skip(own)) return;
    const lb = localBox(o.geometry);
    if (!lb) return;
    const w = worldFn(o);
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const p = w(lb[i & 1 ? 3 : 0], lb[i & 2 ? 4 : 1], lb[i & 4 ? 5 : 2]);
      for (let k = 0; k < 3; k++) {
        box[k] = Math.min(box[k], p[k]);
        box[k + 3] = Math.max(box[k + 3], p[k]);
      }
    }
    list.push({ mesh: o, rgb: matRgb(m), box, own });
  });
  // dominant colour of an element: the biggest box
  const dom = new Map();
  if (mode !== 'black')
    for (const it of list) {
      if (!it.own || it.own.userData.capLayers) continue;
      const v = (it.box[3] - it.box[0]) * (it.box[4] - it.box[1]) * (it.box[5] - it.box[2]);
      const d = dom.get(it.own);
      if (!d || v > d.v) dom.set(it.own, { v, rgb: it.rgb });
    }
  return list.map((it, i) => {
    const layered = !it.own || it.own.userData.capLayers;
    return {
      mesh: it.mesh,
      own: it.own,
      box: it.box,
      ok: mode === 'black' ? (it.own ? 'o' + it.own.id : 'm' + i) : layered ? 'm' + i : 'o' + it.own.id,
      fill: capColor(mode === 'black' || layered ? it.rgb : dom.get(it.own).rgb, mode)
    };
  });
}
/** Outline of the cut: segments of the triangles of the meshes with the plane, clipped by the other planes, as a flat array of points. */
function cutSegments(meshes, pl, others) {
  const out = [];
  const dist = (n, d, p) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] + d;
  for (const mesh of meshes) {
    const g = mesh.geometry,
      a = g.attributes.position.array,
      idx = g.index ? g.index.array : null,
      w = worldFn(mesh);
    const nT = idx ? idx.length / 3 : a.length / 9;
    const P = [0, 0, 0];
    for (let t = 0; t < nT; t++) {
      for (let k = 0; k < 3; k++) {
        const vi = (idx ? idx[t * 3 + k] : t * 3 + k) * 3;
        P[k] = w(a[vi], a[vi + 1], a[vi + 2]);
      }
      const ds = P.map(p => dist(pl.n, pl.d, p));
      if (!((ds[0] < 0 || ds[1] < 0 || ds[2] < 0) && (ds[0] >= 0 || ds[1] >= 0 || ds[2] >= 0))) continue;
      const pts = [];
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3;
        if (ds[k] < 0 !== ds[j] < 0) {
          const s = ds[k] / (ds[k] - ds[j]);
          pts.push([
            P[k][0] + (P[j][0] - P[k][0]) * s,
            P[k][1] + (P[j][1] - P[k][1]) * s,
            P[k][2] + (P[j][2] - P[k][2]) * s
          ]);
        }
      }
      if (pts.length !== 2) continue;
      let [p, q] = pts;
      let ok = true;
      for (const o of others) {
        const dp = dist(o.n, o.d, p),
          dq = dist(o.n, o.d, q);
        if (dp < 0 && dq < 0) {
          ok = false;
          break;
        }
        if (dp < 0 || dq < 0) {
          const s = dp / (dp - dq);
          const m = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
          if (dp < 0) p = m;
          else q = m;
        }
      }
      if (!ok) continue;
      // 0.4 mm toward the kept side so that the line is not buried in the cap
      out.push(
        p[0] + pl.n[0] * 0.4,
        p[1] + pl.n[1] * 0.4,
        p[2] + pl.n[2] * 0.4,
        q[0] + pl.n[0] * 0.4,
        q[1] + pl.n[1] * 0.4,
        q[2] + pl.n[2] * 0.4
      );
    }
  }
  return out;
}
/** A placeholder material of proxy meshes (the stencil pass overrides it). */
function dummyMat() {
  return CAP.dummy || (CAP.dummy = new THREE.MeshBasicMaterial());
}
/**
 * Solidity of a triangle soup made of parts [{ pos, index?, w? }] (w maps a vertex to the world; vertices are welded at 0.1 mm):
 * `open` — edges whose directed uses do not cancel (a hole, a single sheet or a flipped face), `vol` — signed volume in mm³
 * (positive = outward faces wound counter-clockwise). Stencil capping counts a part only when open is 0. Pure.
 */
function capSolidInfo(parts) {
  const ids = new Map();
  const vid = (x, y, z) => {
    const k = Math.round(x * 10) + ',' + Math.round(y * 10) + ',' + Math.round(z * 10);
    let v = ids.get(k);
    if (v === undefined) {
      ids.set(k, (v = ids.size));
      xyz.push([x, y, z]);
    }
    return v;
  };
  const xyz = [];
  const E = new Map();
  let vol = 0;
  for (const pt of parts) {
    const a = pt.pos,
      idx = pt.index,
      nT = idx ? idx.length / 3 : a.length / 9;
    for (let t = 0; t < nT; t++) {
      const P = [0, 1, 2].map(k => {
        const i = (idx ? idx[t * 3 + k] : t * 3 + k) * 3;
        return pt.w ? pt.w(a[i], a[i + 1], a[i + 2]) : [a[i], a[i + 1], a[i + 2]];
      });
      const V = P.map(p => vid(p[0], p[1], p[2]));
      if (V[0] === V[1] || V[1] === V[2] || V[0] === V[2]) continue;
      vol +=
        (P[0][0] * (P[1][1] * P[2][2] - P[1][2] * P[2][1]) -
          P[0][1] * (P[1][0] * P[2][2] - P[1][2] * P[2][0]) +
          P[0][2] * (P[1][0] * P[2][1] - P[1][1] * P[2][0])) /
        6;
      for (let k = 0; k < 3; k++) {
        const x = V[k],
          y = V[(k + 1) % 3];
        const key = x < y ? x * 1e7 + y : y * 1e7 + x;
        E.set(key, (E.get(key) || 0) + (x < y ? 1 : -1));
      }
    }
  }
  const bad = [];
  for (const [k, n] of E) if (n !== 0) bad.push([Math.floor(k / 1e7), k % 1e7, n]);
  if (!bad.length || bad.length > 4000) return { open: bad.length, vol };
  // T-junctions: split an unmatched edge at the unmatched vertices lying on it and cancel the pieces
  const vs = [...new Set(bad.flatMap(e => [e[0], e[1]]))];
  const F = new Map();
  const addE = (p, q, n) => {
    const key = p < q ? p * 1e7 + q : q * 1e7 + p;
    F.set(key, (F.get(key) || 0) + (p < q ? n : -n));
  };
  for (const [a, b, n] of bad) {
    const A = xyz[a],
      B = xyz[b];
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
    const on = [];
    for (const v of vs) {
      if (v === a || v === b) continue;
      const t = ((xyz[v][0] - A[0]) * d[0] + (xyz[v][1] - A[1]) * d[1] + (xyz[v][2] - A[2]) * d[2]) / L2;
      if (t <= 0 || t >= 1) continue;
      if (Math.hypot(A[0] + d[0] * t - xyz[v][0], A[1] + d[1] * t - xyz[v][1], A[2] + d[2] * t - xyz[v][2]) < 0.15)
        on.push([t, v]);
    }
    on.sort((x, y) => x[0] - y[0]);
    const chain = [a, ...on.map(x => x[1]), b];
    for (let i = 0; i + 1 < chain.length; i++) addE(chain[i], chain[i + 1], n);
  }
  let open = 0;
  for (const n of F.values()) if (n !== 0) open++;
  return { open, vol };
}
/** Number of open edges of a triangle soup (see capSolidInfo); 0 = a closed, consistently wound solid. Pure. */
function openEdgeCount(parts) {
  return capSolidInfo(parts).open;
}
/** The soup of a mesh for capSolidInfo (positions, index, world transform). */
const partOf = m => {
  const g = m.geometry;
  return { pos: g.attributes.position.array, index: g.index ? g.index.array : null, w: worldFn(m) };
};
/**
 * The meshes of an element that may be counted by the stencil, split by winding (pos — outward, neg — inverted): every mesh that is
 * closed itself counts by its own sign (parts of one element may be wound differently — a stair, a column on a mirrored frame);
 * the open ones count only together, when they close each other (a body cut into several meshes by colour). Open sheets and
 * shells would fill whole areas and are left out. Cached per element.
 */
function capSolidMeshes(own, meshes) {
  const sig = meshes.length + ':' + meshes.reduce((s, m) => s + m.geometry.attributes.position.array.length, 0);
  const c = CAP.solid.get(own);
  if (c && c.sig === sig) return c;
  const pos = new Set(),
    neg = new Set();
  const put = (ms, info) => {
    if (info.open === 0) for (const m of ms) (info.vol < 0 ? neg : pos).add(m);
  };
  const rest = [];
  for (const m of meshes) {
    const info = capSolidInfo([partOf(m)]);
    if (info.open === 0) put([m], info);
    else rest.push(m);
  }
  if (rest.length) put(rest, capSolidInfo(rest.map(partOf)));
  const r = { sig, pos, neg };
  CAP.solid.set(own, r);
  return r;
}
/** Stencil material pair of a plane: back faces increment, front faces decrement the count, nothing is drawn. */
function stencilMats(pi) {
  let m = CAP.mats.get('s' + pi);
  if (m) return m;
  const base = side => {
    const o = new THREE.MeshBasicMaterial({ side });
    o.depthWrite = false;
    o.depthTest = false;
    o.colorWrite = false;
    o.stencilWrite = true;
    o.stencilFunc = THREE.AlwaysStencilFunc;
    return o;
  };
  const mk = (side, op) => {
    const o = base(side);
    o.stencilFail = o.stencilZFail = o.stencilZPass = op;
    return o;
  };
  // back faces +1 / front faces −1 for outward-wound solids; the other pair for inverted ones
  CAP.mats.set(
    's' + pi,
    (m = {
      back: mk(THREE.BackSide, THREE.IncrementWrapStencilOp),
      front: mk(THREE.FrontSide, THREE.DecrementWrapStencilOp),
      backN: mk(THREE.BackSide, THREE.DecrementWrapStencilOp),
      frontN: mk(THREE.FrontSide, THREE.IncrementWrapStencilOp)
    })
  );
  return m;
}
/** Material of the plane quad: drawn where the count is not zero, and clears it. */
function quadMat(fill, srgb) {
  const k = 'q' + fill + srgb;
  let m = CAP.mats.get(k);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  if (m.color.set) m.color.set(fill);
  if (srgb && m.color.convertSRGBToLinear) m.color.convertSRGBToLinear();
  m.stencilWrite = true;
  m.stencilRef = 0;
  m.stencilFunc = THREE.NotEqualStencilFunc;
  m.stencilFail = m.stencilZFail = m.stencilZPass = THREE.ReplaceStencilOp;
  m.polygonOffset = true;
  m.polygonOffsetFactor = 1;
  m.polygonOffsetUnits = 1;
  CAP.mats.set(k, m);
  return m;
}
/** A quad lying in the plane that just covers the projection of the box (a few centimetres of margin): a huge quad would reach behind the camera. */
function planeQuad(pl, box) {
  const c = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2];
  const t = c[0] * pl.n[0] + c[1] * pl.n[1] + c[2] * pl.n[2] + pl.d;
  const o = [c[0] - pl.n[0] * t, c[1] - pl.n[1] * t, c[2] - pl.n[2] * t];
  const a = Math.abs(pl.n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [pl.n[1] * a[2] - pl.n[2] * a[1], pl.n[2] * a[0] - pl.n[0] * a[2], pl.n[0] * a[1] - pl.n[1] * a[0]];
  const ul = Math.hypot(...u) || 1;
  u = u.map(v => v / ul);
  const v = [pl.n[1] * u[2] - pl.n[2] * u[1], pl.n[2] * u[0] - pl.n[0] * u[2], pl.n[0] * u[1] - pl.n[1] * u[0]];
  // extents of the box corners along u and v (centred on o)
  let su = 1,
    sv = 1;
  for (let i = 0; i < 8; i++) {
    const d = [(i & 1 ? box[3] : box[0]) - o[0], (i & 2 ? box[4] : box[1]) - o[1], (i & 4 ? box[5] : box[2]) - o[2]];
    su = Math.max(su, Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]));
    sv = Math.max(sv, Math.abs(d[0] * v[0] + d[1] * v[1] + d[2] * v[2]));
  }
  su += 50;
  sv += 50;
  const P = [];
  for (const [s, r] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ])
    for (let k = 0; k < 3; k++) P.push(o[k] + u[k] * s * su + v[k] * r * sv);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const q = new THREE.Mesh(geo, dummyMat());
  q.frustumCulled = false;
  return q;
}
/**
 * Renders the scene clipped by `planes` (THREE.Plane[], keep the side the normals point to) and closes the cuts with section caps.
 * o.mode — 'black' | 'mat' (capFillRule); o.skip(owner) — elements that are not capped. Returns what was done ({ mode, planes, groups, passes, lines }), also in capState.last.
 */
function renderCapped(r, scene, cam, planes, o = {}) {
  const mode = o.mode === 'mat' ? 'mat' : 'black';
  const ac = r.autoClear,
    sh = r.shadowMap ? r.shadowMap.autoUpdate : null,
    lc = r.localClippingEnabled;
  r.localClippingEnabled = true;
  r.clippingPlanes = planes;
  r.render(scene, cam);
  const info = { mode, planes: planes.length, groups: [], passes: 0, lines: 0 };
  capState.last = info;
  try {
    scene.updateMatrixWorld && scene.updateMatrixWorld(true);
    const items = capItems(scene, mode, o.skip);
    const pls = planes.map(p => ({ n: plN(p), d: p.constant }));
    const passes = capsPlan(items, pls);
    if (!passes.length) return info;
    r.autoClear = false;
    if (r.shadowMap) r.shadowMap.autoUpdate = false;
    const srgb = r.outputEncoding === THREE.sRGBEncoding;
    const lineSegs = [];
    for (const ps of passes) {
      const pl = pls[ps.pi];
      const others = pls.filter((_, j) => j !== ps.pi);
      const sc = new THREE.Scene();
      sc.autoUpdate = false;
      const byOwn = new Map();
      for (const i of ps.idx) {
        const it = items[i];
        if (!byOwn.has(it.own)) byOwn.set(it.own, []);
        byOwn.get(it.own).push(it.mesh);
      }
      const sn = new THREE.Scene();
      sn.autoUpdate = false;
      const posSet = new Set(),
        negSet = new Set();
      for (const [own, ms] of byOwn) {
        const r2 = capSolidMeshes(own, ms);
        r2.pos.forEach(m => posSet.add(m));
        r2.neg.forEach(m => negSet.add(m));
      }
      for (const i of ps.idx) {
        const src = items[i].mesh;
        const tgt = posSet.has(src) ? sc : negSet.has(src) ? sn : null;
        if (!tgt) continue;
        const p = new THREE.Mesh(src.geometry, dummyMat());
        p.frustumCulled = false;
        if (src.matrixWorld && p.matrix) {
          p.matrixAutoUpdate = false;
          p.matrix.copy(src.matrixWorld);
          p.matrixWorld.copy(src.matrixWorld);
        }
        tgt.add(p);
      }
      const sm = stencilMats(ps.pi);
      for (const k of ['back', 'front', 'backN', 'frontN']) sm[k].clippingPlanes = [planes[ps.pi]];
      r.clippingPlanes = [];
      sc.overrideMaterial = sm.back;
      r.render(sc, cam);
      sc.overrideMaterial = sm.front;
      r.render(sc, cam);
      if (sn.children.length) {
        sn.overrideMaterial = sm.backN;
        r.render(sn, cam);
        sn.overrideMaterial = sm.frontN;
        r.render(sn, cam);
      }
      const qs = new THREE.Scene();
      const q = planeQuad(pl, ps.box);
      q.material = quadMat(ps.fill, srgb);
      q.material.clippingPlanes = others.length ? planes.filter((_, j) => j !== ps.pi) : null;
      qs.add(q);
      r.render(qs, cam);
      if (r.clearStencil) r.clearStencil();
      q.geometry.dispose && q.geometry.dispose();
      if (!info.groups.includes(ps.fill)) info.groups.push(ps.fill);
      info.passes++;
      for (const i of ps.idx) {
        const b = items[i].box;
        const [lo, hi] = boxDist(b, pl.n, pl.d);
        if (lo < 0 && hi > 0) (lineSegs[ps.pi] = lineSegs[ps.pi] || []).push(items[i].mesh);
      }
    }
    // outlines of the cut elements, cached by version, planes and the set of meshes
    const key = [
      documentState.docVer,
      mode,
      planes.map(p => [...plN(p), p.constant].map(v => v.toFixed(2)).join(',')).join(';'),
      lineSegs.map(a => (a ? a.length + ':' + a.reduce((s, m) => s + m.id, 0) : 0)).join('|')
    ].join('#');
    if (CAP.lineKey !== key) {
      if (CAP.lines) CAP.lines.geometry.dispose && CAP.lines.geometry.dispose();
      const pos = [];
      lineSegs.forEach((ms, pi) => {
        if (ms)
          pos.push(
            ...cutSegments(
              ms,
              pls[pi],
              pls.filter((_, j) => j !== pi)
            )
          );
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      const l = new THREE.LineSegments(
        g,
        new THREE.LineBasicMaterial({ color: mode === 'black' ? OUT_LIGHT : OUT_DARK })
      );
      l.frustumCulled = false;
      CAP.lines = l;
      CAP.lineKey = key;
    }
    info.lines = CAP.lines.geometry.attributes.position.count / 2;
    if (info.lines) {
      const ls = new THREE.Scene();
      ls.add(CAP.lines);
      r.clippingPlanes = [];
      r.render(ls, cam);
      ls.remove(CAP.lines);
    }
  } finally {
    r.autoClear = ac;
    if (r.shadowMap && sh !== null) r.shadowMap.autoUpdate = sh;
    r.clippingPlanes = planes;
    r.localClippingEnabled = lc;
  }
  return info;
}
/** Renders the scene; when the renderer has clipping planes, the cuts are capped (see renderCapped), otherwise a plain render. */
export function renderScene(r, scene, cam, o = {}) {
  const pl = r.clippingPlanes;
  if (!pl || !pl.length) {
    capState.last = null;
    r.render(scene, cam);
    return null;
  }
  // what lies wholly on the clipped side is not drawn at all (the picture is the same: every fragment of it would be clipped)
  const back = cullOutside(scene, pl);
  try {
    const info = renderCapped(r, scene, cam, pl, o);
    if (info) info.culled = back.n;
    return info;
  } finally {
    back.restore();
  }
}
/** Boxes of the element objects, cached by their transform: obj → { k, box }. */
const CULL = { boxes: new WeakMap(), last: { n: 0, total: 0, off: false } };
/** Counters of the last culling pass: how many element objects were hidden of how many; `off` = true turns the culling off (for the tests and the bench). */
export const cull3Stat = CULL.last;
/** World box of an object (padded: parts that swing out of it — a door leaf, a drawer — stay inside), cached until its transform or child count changes. */
function cullBox(o) {
  const q = o.position,
    rt = o.rotation,
    sc = o.scale;
  let k =
    o.children.length +
    '|' +
    q.x +
    ',' +
    q.y +
    ',' +
    q.z +
    '|' +
    rt.x +
    ',' +
    rt.y +
    ',' +
    rt.z +
    '|' +
    sc.x +
    ',' +
    sc.y +
    ',' +
    sc.z;
  for (let p = o.parent; p; p = p.parent)
    if (p.position) k += '|' + p.position.x + ',' + p.position.y + ',' + p.position.z;
  const c = CULL.boxes.get(o);
  if (c && c.k === k) return c.box;
  const b = new THREE.Box3().setFromObject(o);
  let box = null;
  if (!b.isEmpty()) {
    const pad = b.min.distanceTo(b.max) * 0.1 + 500;
    box = [b.min.x - pad, b.min.y - pad, b.min.z - pad, b.max.x + pad, b.max.y + pad, b.max.z + pad];
  }
  CULL.boxes.set(o, { k, box });
  return box;
}
/**
 * Hides the element objects (children of the scene's top groups: the model root, the extra groups of the views) whose box lies wholly on the
 * clipped side of a plane (THREE.Plane[], the side the normals point to is kept). Not for objects with an opening animation.
 * @returns {{n:number, restore:Function}} how many objects were hidden and the function that shows them again
 */
function cullOutside(scene, planes) {
  const hid = [];
  let total = 0;
  if (CULL.last.off) return { n: 0, restore: () => {} };
  try {
    const out = box => {
      for (const p of planes) {
        const n = p.normal;
        const m =
          n.x * (n.x > 0 ? box[3] : box[0]) +
          n.y * (n.y > 0 ? box[4] : box[1]) +
          n.z * (n.z > 0 ? box[5] : box[2]) +
          p.constant;
        if (m < 0) return true;
      }
      return false;
    };
    for (const g of scene.children) {
      if (!g.visible || !g.isGroup || !g.children.length) continue;
      for (const o of g.children) {
        if (!o.visible || !o.isGroup || o.userData.oa != null) continue;
        total++;
        const box = cullBox(o);
        if (box && out(box)) {
          o.visible = false;
          hid.push(o);
        }
      }
    }
  } catch (err) {
    console.warn('3D: culling skipped: ' + (err && err.message));
  }
  CULL.last.n = hid.length;
  CULL.last.total = total;
  return { n: hid.length, restore: () => hid.forEach(o => (o.visible = true)) };
}
