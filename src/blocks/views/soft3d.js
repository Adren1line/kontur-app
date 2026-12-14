/**
 * blocks/views/soft3d
 *
 * Software renderer of the model for sheet viewports (sections, elevations, 3D views): the geometry is collected as
 * raw meshes from the element builders (view3d/build.js in raw mode — no THREE needed), feature edges are found by
 * the dihedral angle, then triangles are projected (orthographic or perspective), clipped by section planes, sorted
 * back to front and painted with their feature edges — a hidden-line drawing («Линии»), flat colours with contours
 * or a toned look. Cut lines of section planes are drawn bold. The same projection serves the 3D dimensions and the
 * snap points (vertices and midpoints of the feature edges).
 */
import { S, uiHooks, visible } from '../../core/document.js';
import { MB } from '../../core/mesh.js';
import { slabXY } from '../../core/solids.js';
import { LV } from '../building/index.js';
import { hex2rgb } from '../catalog/index.js';
import { build3, key3, sceneState } from '../view3d/index.js';
import { effVer, withLv } from './sheet-model.js';

/* ---------- geometry collection ---------- */
const NO3D = new Set([
  'dim',
  'text',
  'note',
  'line',
  'pline',
  'arc',
  'circle',
  'hatch',
  'point',
  'xline',
  'sect',
  'node',
  'view3',
  'room'
]);
function eulerM(r) {
  const cx = Math.cos(r.x || 0),
    sx = Math.sin(r.x || 0),
    cy = Math.cos(r.y || 0),
    sy = Math.sin(r.y || 0),
    cz = Math.cos(r.z || 0),
    sz = Math.sin(r.z || 0);
  // XYZ order (THREE default): R = Rx · Ry · Rz
  return [
    cy * cz,
    -cy * sz,
    sy,
    cx * sz + sx * sy * cz,
    cx * cz - sx * sy * sz,
    -sx * cy,
    sx * sz - cx * sy * cz,
    sx * cz + cx * sy * sz,
    cx * cy
  ];
}
function xfOf(g, parent) {
  const R = eulerM(g.rotation || {}),
    s = g.scale || { x: 1, y: 1, z: 1 },
    t = g.position || { x: 0, y: 0, z: 0 };
  const own = v => {
    const x = v[0] * (s.x ?? 1),
      y = v[1] * (s.y ?? 1),
      z = v[2] * (s.z ?? 1);
    return [
      R[0] * x + R[1] * y + R[2] * z + (t.x || 0),
      R[3] * x + R[4] * y + R[5] * z + (t.y || 0),
      R[6] * x + R[7] * y + R[8] * z + (t.z || 0)
    ];
  };
  return parent ? v => parent(own(v)) : own;
}
/** Flattens what a builder returned (raw groups, arrays of raw meshes, THREE objects) into [{pos, color, op}] in world coords. */
function flatten(g, out, parent, dz) {
  if (!g) return;
  if (Array.isArray(g)) {
    for (const m of g) if (m && m.pos) out.push({ m, xf: parent, dz });
    return;
  }
  if (g.visible === false) return;
  if (g.isRaw) {
    const xf = xfOf(g, parent);
    for (const m of g.raw || []) out.push({ m, xf, dz });
    for (const c of g.children) flatten(c, out, xf, dz);
    return;
  }
  if (g.isObject3D && typeof THREE !== 'undefined') {
    g.updateMatrixWorld(true);
    g.traverse(o => {
      // raw groups carried by a THREE object (ceiling boards): placed by its world matrix
      if (o.userData && o.userData.rawKids && o.visible) {
        const e = o.matrixWorld.elements;
        const at = v => [
          e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12],
          e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13],
          e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14]
        ];
        for (const c of o.userData.rawKids) flatten(c, out, parent ? v => parent(at(v)) : at, dz);
      }
      if (!o.isMesh || !o.geometry || !o.visible) return;
      const a = o.geometry.attributes && o.geometry.attributes.position;
      if (!a) return;
      const idx = o.geometry.index;
      const n = idx ? idx.count : a.count;
      const pos = new Float32Array(n * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const k = idx ? idx.getX(i) : i;
        v.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld);
        pos[i * 3] = v.x;
        pos[i * 3 + 1] = v.y;
        pos[i * 3 + 2] = v.z;
      }
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      const c = mat && mat.color ? mat.color.clone().convertLinearToSRGB() : { r: 0.85, g: 0.85, b: 0.85 };
      // the finish of a textured material (view3d/surface.js: userData.surf = 'kind|finish|…') — the highlight of a gloss on the sheet
      const fin = mat && mat.userData && mat.userData.surf ? String(mat.userData.surf).split('|')[1] : '';
      out.push({
        m: { pos, color: [c.r, c.g, c.b], op: mat && mat.transparent ? mat.opacity : 1, surf: fin ? { fin } : null },
        xf: parent,
        dz
      });
    });
  }
}
function slabRaw(e) {
  const mb = MB();
  const z = e.z || 0;
  slabXY(
    mb,
    e.pts.map(p => [p.x, p.y]),
    z - e.th,
    z,
    '#b9b4ab'
  );
  return mb.meshes();
}
function entMeshes(e, out, dz) {
  if (NO3D.has(e.type)) return;
  let g = null;
  sceneState.raw = true;
  // a raw group (meshGroup in this mode) that a builder adds to a THREE group is carried in userData.rawKids instead of being refused by THREE
  const O3 = typeof THREE !== 'undefined' && THREE.Object3D ? THREE.Object3D.prototype : null;
  const add0 = O3 && O3.add;
  if (add0)
    O3.add = function (...o) {
      const rest = [];
      for (const c of o) {
        if (c && c.isRaw) (this.userData.rawKids || (this.userData.rawKids = [])).push(c);
        else rest.push(c);
      }
      return rest.length ? add0.apply(this, rest) : this;
    };
  try {
    g = build3(e);
  } catch (err) {
    g = null;
    if (e.type === 'slab' && e.pts && e.pts.length > 2) g = slabRaw(e);
  } finally {
    sceneState.raw = false;
    if (add0) O3.add = add0;
  }
  flatten(g, out, null, dz);
}
/** World triangles of one element: [{pos: Float32Array (xyz × 3 per triangle), color: [r,g,b] 0…1}] — the 3D export. */
export function entTris(e, dz = 0) {
  const parts = [];
  entMeshes(e, parts, dz);
  return parts.map(({ m, xf, dz: z }) => {
    const p = m.pos,
      out = new Float32Array(p.length);
    for (let i = 0; i + 2 < p.length; i += 3) {
      let v = [p[i], p[i + 1], p[i + 2]];
      if (xf) v = xf(v);
      out[i] = v[0];
      out[i + 1] = v[1];
      out[i + 2] = v[2] + (z || 0);
    }
    // tag and hw: the part of the element (the sheets of a door mark its hardware by them)
    return { pos: out, color: colRGB(m.color), op: m.op == null ? 1 : m.op, tag: m.tag || '', hw: !!m.hw };
  });
}
const colRGB = c => (Array.isArray(c) ? c : typeof c === 'string' ? hex2rgb(c) : [0.85, 0.85, 0.85]);

const GEO = new Map();
/**
 * Geometry of the model for a viewport: o.ids — only these elements (+ hosted openings), o.lv — level (null = current),
 * o.allLv — every level with its elevation, o.layOn(e) — visibility filter. Cached by the document version.
 */
/**
 * Version of the 3D content: it changes only when something drawn in 3D changes (key3 of the entities, the same key
 * the 3D window rebuilds by). Moving a viewport on a sheet, paper annotations, view settings do not touch it.
 */
const GV = { doc: -1, fp: '', ver: 0 };
export function geoVer() {
  const d = effVer();
  if (d === GV.doc) return GV.ver;
  GV.doc = d;
  let fp = '';
  try {
    const parts = [];
    const L = LV();
    for (const e of S.ents) {
      const k = key3(e);
      if (k) parts.push(k);
    }
    for (const l of L.list)
      if (l.id !== L.cur) {
        const es = (L.ents && L.ents[l.id]) || [];
        parts.push('L' + l.id + ':' + es.length + ':' + (l.z || 0));
        for (const e of es) parts.push(JSON.stringify(e));
      }
    parts.push(S.ceil, L.cur);
    fp = parts.join('\n');
  } catch (err) {
    fp = 'v' + d;
  }
  if (fp !== GV.fp) {
    GV.fp = fp;
    GV.ver++;
  }
  return GV.ver;
}
export function soft3dGeo(o = {}) {
  // o.parts: ready raw meshes [{ m: { pos, color, op } }] (the output graphic of a collector node), cached by o.pkey instead of the scene
  const key = o.parts
    ? 'parts|' + o.pkey
    : JSON.stringify([geoVer(), o.ids || null, o.lv ?? null, !!o.allLv, o.lkey || '']);
  const hit = GEO.get(key);
  if (hit) return hit;
  const parts = o.parts ? o.parts.slice() : [];
  const take = (lvId, dz) => {
    withLv(lvId, () => {
      const ids = o.ids ? new Set(o.ids) : null;
      for (const e of S.ents) {
        if (ids && !ids.has(e.id) && !(e.host != null && ids.has(e.host))) continue;
        if (!ids && !(o.layOn ? o.layOn(e) : visible(e))) continue;
        const n0 = parts.length;
        entMeshes(e, parts, dz);
        // demolition / mounting display: the element in its phase colour, the rest pale and see-through
        const pc = uiHooks.phaseCol3 ? uiHooks.phaseCol3(e) : null;
        if (pc)
          for (let i = n0; i < parts.length; i++)
            parts[i] = { ...parts[i], m: { ...parts[i].m, color: pc.c, op: pc.op } };
      }
    });
  };
  const L = LV();
  if (!o.parts && o.allLv && !o.ids) for (const l of L.list) take(l.id, l.z || 0);
  else if (!o.parts) {
    const l = L.list.find(x => x.id === (o.lv ?? L.cur));
    take(o.lv ?? L.cur, o.lv != null && l ? (l.z || 0) - ((L.list.find(x => x.id === L.cur) || {}).z || 0) : 0);
  }
  // triangles into typed arrays
  let nt = 0;
  for (const p of parts) nt += Math.floor(p.m.pos.length / 9);
  const TP = new Float32Array(nt * 9),
    TC = new Float32Array(nt * 3),
    TO = new Float32Array(nt),
    TF = new Uint8Array(nt),
    TM = new Uint32Array(nt),
    /** finish of the surface of a triangle: 0 matt, 1 semi-matt, 2 gloss */
    TG = new Uint8Array(nt);
  let partNo = 0;
  let t = 0;
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity;
  // vertices welded to 1 mm and edges, both in open-addressing hash tables (typed arrays: no strings, little GC)
  const nv = nt * 3;
  let hcap = 1;
  while (hcap < nv * 2) hcap <<= 1;
  const hmask = hcap - 1;
  const HV = new Int32Array(hcap).fill(-1);
  const VX = new Int32Array(nv),
    VY = new Int32Array(nv),
    VZ = new Int32Array(nv);
  let nvid = 0;
  const vidOf = (x, y, z) => {
    const kx = Math.round(x),
      ky = Math.round(y),
      kz = Math.round(z);
    let hs = (Math.imul(kx, 73856093) ^ Math.imul(ky, 19349663) ^ Math.imul(kz, 83492791)) & hmask;
    for (;;) {
      const id = HV[hs];
      if (id < 0) {
        HV[hs] = nvid;
        VX[nvid] = kx;
        VY[nvid] = ky;
        VZ[nvid] = kz;
        return nvid++;
      }
      if (VX[id] === kx && VY[id] === ky && VZ[id] === kz) return id;
      hs = (hs + 1) & hmask;
    }
  };
  const HE = new Int32Array(hcap).fill(-1);
  const EA = new Int32Array(nv),
    EB = new Int32Array(nv),
    E1 = new Int32Array(nv),
    E2 = new Int32Array(nv),
    EN = new Uint8Array(nv);
  const EX = new Map(); // edges of more than two triangles: edge → [t*3+k, …]
  let ne = 0;
  const addEdge = (a, b, tk) => {
    if (a > b) {
      const q = a;
      a = b;
      b = q;
    }
    let hs = (Math.imul(a, 2654435761) ^ Math.imul(b, 40503)) & hmask;
    for (;;) {
      const e = HE[hs];
      if (e < 0) {
        HE[hs] = ne;
        EA[ne] = a;
        EB[ne] = b;
        E1[ne] = tk;
        E2[ne] = -1;
        EN[ne] = 1;
        ne++;
        return;
      }
      if (EA[e] === a && EB[e] === b) {
        if (EN[e] === 1) E2[e] = tk;
        else {
          if (!EX.has(e)) EX.set(e, [E1[e], E2[e]]);
          EX.get(e).push(tk);
        }
        if (EN[e] < 255) EN[e]++;
        return;
      }
      hs = (hs + 1) & hmask;
    }
  };
  const N3 = new Float32Array(nt * 3);
  const PR = [];
  const vv = [0, 0, 0];
  const ids = [0, 0, 0];
  for (const { m, xf, dz } of parts) {
    const c = colRGB(m.color);
    const pos = m.pos;
    const op = m.op == null ? 1 : m.op;
    const base = t;
    const dzz = dz || 0;
    const fg = m.surf && m.surf.fin === 'gloss' ? 2 : m.surf && m.surf.fin === 'semi' ? 1 : 0;
    partNo++;
    for (let i = 0; i + 8 < pos.length; i += 9) {
      const o9 = t * 9;
      for (let k = 0; k < 3; k++) {
        let x = pos[i + k * 3],
          y = pos[i + k * 3 + 1],
          z = pos[i + k * 3 + 2];
        if (xf) {
          vv[0] = x;
          vv[1] = y;
          vv[2] = z;
          const q = xf(vv.slice());
          x = q[0];
          y = q[1];
          z = q[2];
        }
        z += dzz;
        TP[o9 + k * 3] = x;
        TP[o9 + k * 3 + 1] = y;
        TP[o9 + k * 3 + 2] = z;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (z < z0) z0 = z;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
        if (z > z1) z1 = z;
        ids[k] = vidOf(x, y, z);
      }
      TC[t * 3] = c[0];
      TC[t * 3 + 1] = c[1];
      TC[t * 3 + 2] = c[2];
      TO[t] = op;
      TG[t] = fg;
      TM[t] = partNo;
      const ux = TP[o9 + 3] - TP[o9],
        uy = TP[o9 + 4] - TP[o9 + 1],
        uz = TP[o9 + 5] - TP[o9 + 2],
        wx = TP[o9 + 6] - TP[o9],
        wy = TP[o9 + 7] - TP[o9 + 1],
        wz = TP[o9 + 8] - TP[o9 + 2];
      const nx = uy * wz - uz * wy,
        ny = uz * wx - ux * wz,
        nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      N3[t * 3] = nx / l;
      N3[t * 3 + 1] = ny / l;
      N3[t * 3 + 2] = nz / l;
      for (let k = 0; k < 3; k++) {
        const a = ids[k],
          b = ids[(k + 1) % 3];
        if (a !== b) addEdge(a, b, t * 3 + k);
      }
      t++;
    }
    // part range and box: whole parts are culled or kept without clipping in the painter
    if (t > base) {
      let a0 = Infinity,
        b0 = Infinity,
        c0 = Infinity,
        a1 = -Infinity,
        b1 = -Infinity,
        c1 = -Infinity;
      for (let i = base * 9; i < t * 9; i += 3) {
        const x = TP[i],
          y = TP[i + 1],
          z = TP[i + 2];
        if (x < a0) a0 = x;
        if (x > a1) a1 = x;
        if (y < b0) b0 = y;
        if (y > b1) b1 = y;
        if (z < c0) c0 = z;
        if (z > c1) c1 = z;
      }
      PR.push(base, t, a0, b0, c0, a1, b1, c1);
    }
  }
  // feature edges: borders and creases > 28°
  const COS = Math.cos((28 * Math.PI) / 180);
  const smooth = [];
  const snaps = [];
  const sk = new Set();
  const addSnap = (x, y, z, k) => {
    const q = Math.round(x) + '|' + Math.round(y) + '|' + Math.round(z);
    if (sk.has(q)) return;
    sk.add(q);
    snaps.push([x, y, z, k]);
  };
  const dotN = (ta, tb) => N3[ta * 3] * N3[tb * 3] + N3[ta * 3 + 1] * N3[tb * 3 + 1] + N3[ta * 3 + 2] * N3[tb * 3 + 2];
  for (let e = 0; e < ne; e++) {
    const cnt = EN[e];
    let feat = false;
    if (cnt === 1) feat = true;
    else if (cnt === 2) feat = Math.abs(dotN((E1[e] / 3) | 0, (E2[e] / 3) | 0)) < COS;
    else {
      const L_ = EX.get(e);
      const t0 = (L_[0] / 3) | 0;
      for (let i = 1; i < L_.length && !feat; i++) if (Math.abs(dotN(t0, (L_[i] / 3) | 0)) < COS) feat = true;
    }
    if (!feat) {
      // smooth edge between two triangles: a silhouette when one faces the viewer and the other does not
      if (cnt === 2) smooth.push((E1[e] / 3) | 0, E1[e] % 3, (E2[e] / 3) | 0, E2[e] % 3);
      continue;
    }
    const tks = cnt === 1 ? [E1[e]] : cnt === 2 ? [E1[e], E2[e]] : EX.get(e);
    for (const tk of tks) TF[(tk / 3) | 0] |= 1 << (tk % 3);
    if (snaps.length < 60000) {
      const t0 = (E1[e] / 3) | 0,
        k = E1[e] % 3;
      const ia = t0 * 9 + k * 3,
        ib = t0 * 9 + ((k + 1) % 3) * 3;
      addSnap(TP[ia], TP[ia + 1], TP[ia + 2], 'end');
      addSnap(TP[ib], TP[ib + 1], TP[ib + 2], 'end');
      addSnap((TP[ia] + TP[ib]) / 2, (TP[ia + 1] + TP[ib + 1]) / 2, (TP[ia + 2] + TP[ib + 2]) / 2, 'mid');
    }
  }
  const G = {
    n: t,
    TP,
    TC,
    TO,
    TG,
    TF,
    TM,
    N3,
    SE: Uint32Array.from(smooth),
    PR: Float64Array.from(PR),
    box: nt ? [x0, y0, z0, x1, y1, z1] : [-3000, -3000, 0, 3000, 3000, 2700],
    snaps
  };
  if (GEO.size > 8) GEO.clear();
  GEO.set(key, G);
  return G;
}

/* ---------- camera ---------- */
export const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nrm: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
};
/**
 * Camera of a viewport: dir — view direction, tgt — point in the centre, N — scale 1:N (ortho), persp — perspective
 * with fov (deg); returns basis and project(v) → [x, y (paper mm from the viewport centre, y up), depth].
 */
export function camOf(c) {
  const f0 = v3.nrm(c.dir || [1, 1, -0.82]);
  // vertical correction of a perspective camera (lens shift): the axis is horizontal, the picture is moved so that the target stays in the centre
  const vc = !!(c.persp && c.vc && Math.abs(f0[2]) < 0.99);
  const f = vc ? v3.nrm([f0[0], f0[1], 0]) : f0;
  const upw = Math.abs(f[2]) > 0.99 ? [0, 1, 0] : c.up || [0, 0, 1];
  const r = v3.nrm(v3.cross(f, upw));
  const u = v3.cross(r, f);
  const tgt = c.tgt || [0, 0, 0];
  const N = +c.N || 50;
  if (c.persp) {
    const dist = +c.dist || 8000;
    const eye = [tgt[0] - f0[0] * dist, tgt[1] - f0[1] * dist, tgt[2] - f0[2] * dist];
    const fl = (c.vh || 100) / 2 / Math.tan(((+c.fov || 45) * Math.PI) / 360);
    const ys = vc ? (-fl * f0[2]) / Math.hypot(f0[0], f0[1]) : 0;
    const near = +c.near || 50,
      far = +c.far || 0;
    return {
      f,
      r,
      u,
      tgt,
      eye,
      persp: true,
      project(v) {
        const d = v3.sub(v, eye);
        const z = v3.dot(d, f);
        if (z < near || (far && z > far)) return null;
        return [(v3.dot(d, r) / z) * fl, (v3.dot(d, u) / z) * fl + ys, z];
      }
    };
  }
  return {
    f,
    r,
    u,
    tgt,
    N,
    project(v) {
      const d = v3.sub(v, tgt);
      return [v3.dot(d, r) / N, v3.dot(d, u) / N, v3.dot(d, f)];
    },
    /** paper offset (mm) + depth → world point on the plane through tgt facing the camera */
    unproject(px, py, depth = 0) {
      return [
        tgt[0] + r[0] * px * N + u[0] * py * N + f[0] * depth,
        tgt[1] + r[1] * px * N + u[1] * py * N + f[1] * depth,
        tgt[2] + r[2] * px * N + u[2] * py * N + f[2] * depth
      ];
    }
  };
}
/** Fits the camera to the geometry: centre and, if wanted, the largest standard scale that fits w×h mm (rot — the window is turned by this angle, rad). */
export function camFit(c, G, w, h, scales, rot = 0) {
  const b = G.box;
  const ctr = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
  const cam = camOf({ ...c, tgt: ctr, N: 1 });
  let ex = 0,
    ey = 0;
  for (const x of [b[0], b[3]])
    for (const y of [b[1], b[4]])
      for (const z of [b[2], b[5]]) {
        const d = v3.sub([x, y, z], ctr);
        const dr = v3.dot(d, cam.r),
          du = v3.dot(d, cam.u);
        ex = Math.max(ex, Math.abs(dr * Math.cos(rot) - du * Math.sin(rot)));
        ey = Math.max(ey, Math.abs(dr * Math.sin(rot) + du * Math.cos(rot)));
      }
  const need = Math.max((2 * ex) / (w * 0.92), (2 * ey) / (h * 0.92));
  const N = (scales || [1, 2, 5, 10, 20, 25, 50, 75, 100, 200]).find(s => s >= need) || Math.ceil(need);
  return { tgt: ctr, N, dist: Math.max(2 * ex, 2 * ey) * 1.6 + 1500 };
}

/* ---------- painter ---------- */
function clipPoly(P, n, d) {
  // keep n·v + d ≥ 0
  const out = [];
  const cut = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    const da = n[0] * a[0] + n[1] * a[1] + n[2] * a[2] + d,
      db = n[0] * b[0] + n[1] * b[1] + n[2] * b[2] + d;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      out.push(q);
      cut.push(q);
    }
  }
  return { out, cut };
}
const S3L = v3.nrm([-0.4, -0.6, 0.9]);
/** Fill colour of triangle t in a style: [r, g, b, alpha 0…1]. */
function triRGBA(G, t, style) {
  const op = G.TO[t];
  const N3 = G.N3;
  const lam = Math.abs(N3[t * 3] * S3L[0] + N3[t * 3 + 1] * S3L[1] + N3[t * 3 + 2] * S3L[2]);
  if (style === 'lines' || style === 'hidden') {
    if (op < 0.95) return [200, 225, 240, 0.35];
    const v = Math.round(255 * (style === 'hidden' ? 1 : 0.93 + 0.07 * lam));
    return [v, v, v, 1];
  }
  const sh = style === 'revit' ? 0.62 + 0.38 * lam : style === 'shade' ? 0.55 + 0.45 * lam : 0.78 + 0.22 * lam;
  // a glossy / semi-matt surface: a highlight (the colour goes toward white where the normal looks at the light)
  const gl = G.TG ? G.TG[t] : 0;
  const hi = gl ? (gl === 2 ? 0.34 : 0.12) * Math.pow(lam, 6) : 0;
  const ch = k => {
    const v = G.TC[t * 3 + k] * 255 * sh;
    return Math.round(v + (255 - v) * hi);
  };
  return [ch(0), ch(1), ch(2), op < 0.95 ? Math.max(style === 'revit' ? 0.3 : 0.25, op) : 1];
}
/**
 * Z-buffer rasteriser of the collected triangles (ss — supersampling): faces with a depth test, then feature edges,
 * silhouettes and clipped edges as lines tested against the depth (a tolerance of ~2 px of the surface slope),
 * glass last with blending. Returns RGBA pixels (transparent background), w × h.
 */
function zbufRender(G, D, W_, H_, ss, style, fast, k, N) {
  const w = Math.max(1, Math.ceil(W_ * ss)),
    h = Math.max(1, Math.ceil(H_ * ss));
  const col = new Uint32Array(w * h);
  const zb = new Float32Array(w * h).fill(Infinity);
  const glass = [];
  const pack = c => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const tri = (x0, y0, z0, x1, y1, z1, x2, y2, z2, c, blend) => {
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0 || !(area === area)) return;
    let mnx = Math.max(0, Math.floor(Math.min(x0, x1, x2))),
      mxx = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))),
      mny = Math.max(0, Math.floor(Math.min(y0, y1, y2))),
      mxy = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
    if (mnx > mxx || mny > mxy) return;
    const ia = 1 / area;
    const a0 = (y1 - y2) * ia,
      a1 = (y2 - y0) * ia;
    const E = -1e-7;
    let cr = 0,
      cg = 0,
      cb = 0,
      al = 0;
    if (blend) {
      cr = c[0];
      cg = c[1];
      cb = c[2];
      al = c[3];
    }
    const cp = blend ? 0 : c;
    for (let y = mny; y <= mxy; y++) {
      const py = y + 0.5;
      let px = mnx + 0.5;
      let w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * ia,
        w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * ia;
      let row = y * w + mnx;
      for (let x = mnx; x <= mxx; x++, row++, w0 += a0, w1 += a1) {
        const w2 = 1 - w0 - w1;
        if (w0 < E || w1 < E || w2 < E) continue;
        const z = w0 * z0 + w1 * z1 + w2 * z2;
        if (z >= zb[row]) continue;
        if (!blend) {
          zb[row] = z;
          col[row] = cp;
        } else {
          const o = col[row];
          const or = o & 255,
            og = (o >>> 8) & 255,
            ob = (o >>> 16) & 255,
            oa = o >>> 24;
          const r = oa ? or + (cr - or) * al : cr,
            g = oa ? og + (cg - og) * al : cg,
            b = oa ? ob + (cb - ob) * al : cb;
          const a = Math.min(255, oa + 255 * al * (1 - oa / 255));
          col[row] = ((a << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
        }
      }
    }
  };
  const { n, IT, IS, IV, IF, POLY, POLYZ, SEGS } = D;
  const cache = new Map();
  for (let i = 0; i < n; i++) {
    const t = IT[i];
    let c = cache.get(t);
    if (c === undefined) {
      const q = triRGBA(G, t, style);
      c = q[3] < 0.99 ? q : pack(q);
      cache.set(t, c);
    }
    if (typeof c !== 'number') {
      glass.push(i);
      continue;
    }
    const poly = POLY.get(i);
    if (poly) {
      const pz = POLYZ.get(i);
      for (let v = 1; v + 1 < pz.length; v++)
        tri(
          poly[0] * ss,
          poly[1] * ss,
          pz[0],
          poly[v * 2] * ss,
          poly[v * 2 + 1] * ss,
          pz[v],
          poly[v * 2 + 2] * ss,
          poly[v * 2 + 3] * ss,
          pz[v + 1],
          c,
          false
        );
    } else {
      const j = i * 6,
        m = i * 3;
      tri(
        IS[j] * ss,
        IS[j + 1] * ss,
        IV[m],
        IS[j + 2] * ss,
        IS[j + 3] * ss,
        IV[m + 1],
        IS[j + 4] * ss,
        IS[j + 5] * ss,
        IV[m + 2],
        c,
        false
      );
    }
  }
  // edges: lines tested against the depth buffer
  if (style !== 'shade') {
    const ink = style === 'color' ? pack([48, 52, 58]) : pack([21, 23, 26]);
    const rad = Math.max(0.5, Math.min(2.2, k * 0.13 * ss * 0.5));
    const tol = (N / (k * ss)) * 2.5 + 1.5;
    const r0 = Math.ceil(rad - 0.5);
    const line = (xa, ya, za, xb, yb, zb_) => {
      const dx = xb - xa,
        dy = yb - ya;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      const dz = zb_ - za;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = xa + dx * u,
          y = ya + dy * u,
          z = za + dz * u;
        const cx = Math.floor(x),
          cy = Math.floor(y);
        for (let oy = -r0; oy <= r0; oy++) {
          const yy = cy + oy;
          if (yy < 0 || yy >= h) continue;
          for (let ox = -r0; ox <= r0; ox++) {
            const xx = cx + ox;
            if (xx < 0 || xx >= w) continue;
            if (r0 && (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 > rad * rad + 0.25) continue;
            const id = yy * w + xx;
            if (z <= zb[id] + tol) col[id] = ink;
          }
        }
      }
    };
    for (let i = 0; i < n; i++) {
      const fe = IF[i];
      if (fe) {
        const j = i * 6,
          m = i * 3;
        for (let e = 0; e < 3; e++)
          if (fe & (1 << e)) {
            const e1 = (e + 1) % 3;
            line(
              IS[j + e * 2] * ss,
              IS[j + e * 2 + 1] * ss,
              IV[m + e],
              IS[j + e1 * 2] * ss,
              IS[j + e1 * 2 + 1] * ss,
              IV[m + e1]
            );
          }
      }
      const sg = SEGS.get(i);
      if (sg)
        for (let q = 0; q < sg.length; q += 6)
          line(sg[q] * ss, sg[q + 1] * ss, sg[q + 2], sg[q + 3] * ss, sg[q + 4] * ss, sg[q + 5]);
    }
  }
  // glass: far to near, blended, no depth write
  if (glass.length) {
    glass.sort((a, b) => D.IZ[b] - D.IZ[a]);
    for (const i of glass) {
      const c = cache.get(IT[i]);
      const poly = POLY.get(i);
      if (poly) {
        const pz = POLYZ.get(i);
        for (let v = 1; v + 1 < pz.length; v++)
          tri(
            poly[0] * ss,
            poly[1] * ss,
            pz[0],
            poly[v * 2] * ss,
            poly[v * 2 + 1] * ss,
            pz[v],
            poly[v * 2 + 2] * ss,
            poly[v * 2 + 3] * ss,
            pz[v + 1],
            c,
            true
          );
      } else {
        const j = i * 6,
          m = i * 3;
        tri(
          IS[j] * ss,
          IS[j + 1] * ss,
          IV[m],
          IS[j + 2] * ss,
          IS[j + 3] * ss,
          IV[m + 1],
          IS[j + 4] * ss,
          IS[j + 5] * ss,
          IV[m + 2],
          c,
          true
        );
      }
    }
  }
  return { col, w, h };
}
/** Planes of clip that cut the box b (8 numbers from PR at i): null — the box is outside one of them. */
function partPlanes(PR, i, clip) {
  const act = [];
  for (const pl of clip) {
    const n = pl.n;
    // extreme corners of the box along the plane normal
    const mx =
      n[0] * (n[0] >= 0 ? PR[i + 5] : PR[i + 2]) +
      n[1] * (n[1] >= 0 ? PR[i + 6] : PR[i + 3]) +
      n[2] * (n[2] >= 0 ? PR[i + 7] : PR[i + 4]) +
      pl.d;
    if (mx < 0) return null;
    const mn =
      n[0] * (n[0] >= 0 ? PR[i + 2] : PR[i + 5]) +
      n[1] * (n[1] >= 0 ? PR[i + 3] : PR[i + 6]) +
      n[2] * (n[2] >= 0 ? PR[i + 4] : PR[i + 7]) +
      pl.d;
    if (mn < 0) act.push(pl);
  }
  return act;
}
/**
 * Extents of what the camera will show: the geometry cut by the clip planes (section, cube), projected on the view plane
 * of an orthographic camera of direction c.dir and turned by rot (rad). Returns { tgt, ex, ey } — the centre of the shown
 * content (world) and its half sizes (mm); null when nothing is left (the caller falls back to the box of G).
 */
export function camExtents(c, G, clip, rot = 0) {
  const b = G.box;
  const c0 = camOf({ ...c, tgt: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], N: 1 });
  const cs = Math.cos(rot),
    sn = Math.sin(rot);
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  const add = v => {
    const d0 = v[0] - c0.tgt[0],
      d1 = v[1] - c0.tgt[1],
      d2 = v[2] - c0.tgt[2];
    const dr = d0 * c0.r[0] + d1 * c0.r[1] + d2 * c0.r[2],
      du = d0 * c0.u[0] + d1 * c0.u[1] + d2 * c0.u[2];
    const X = dr * cs - du * sn,
      Y = dr * sn + du * cs;
    if (X < x0) x0 = X;
    if (X > x1) x1 = X;
    if (Y < y0) y0 = Y;
    if (Y > y1) y1 = Y;
  };
  const PR = G.PR;
  const nP = PR ? PR.length / 8 : 1;
  for (let pi = 0; pi < nP; pi++) {
    let t0 = 0,
      t1 = G.n,
      act = clip;
    if (PR) {
      const i = pi * 8;
      act = partPlanes(PR, i, clip);
      if (!act) continue;
      t0 = PR[i];
      t1 = PR[i + 1];
      if (!act.length) {
        // the part lies wholly inside: the corners of its box are enough
        for (let k = 0; k < 8; k++) add([PR[i + (k & 1 ? 5 : 2)], PR[i + (k & 2 ? 6 : 3)], PR[i + (k & 4 ? 7 : 4)]]);
        continue;
      }
    }
    for (let t = t0; t < t1; t++) {
      const i9 = t * 9;
      let P = [
        [G.TP[i9], G.TP[i9 + 1], G.TP[i9 + 2]],
        [G.TP[i9 + 3], G.TP[i9 + 4], G.TP[i9 + 5]],
        [G.TP[i9 + 6], G.TP[i9 + 7], G.TP[i9 + 8]]
      ];
      for (const pl of act) {
        P = clipPoly(P, pl.n, pl.d).out;
        if (P.length < 3) break;
      }
      if (P.length >= 3) for (const v of P) add(v);
    }
  }
  if (!(x1 > x0) && !(y1 > y0)) return null;
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  // back from the turned frame to the camera axes, then to the world
  const dr = cx * cs + cy * sn,
    du = -cx * sn + cy * cs;
  const tgt = [0, 1, 2].map(k => c0.tgt[k] + c0.r[k] * dr + c0.u[k] * du);
  return { tgt, ex: (x1 - x0) / 2, ey: (y1 - y0) / 2 };
}
/** Is the part box on screen (ortho cameras; perspective — always). */
function partOnScreen(PR, i, cam, X, Y, W_, H_) {
  if (cam.persp) return true;
  let mnx = Infinity,
    mny = Infinity,
    mxx = -Infinity,
    mxy = -Infinity;
  for (let c = 0; c < 8; c++) {
    const q = cam.project([PR[i + (c & 1 ? 5 : 2)], PR[i + (c & 2 ? 6 : 3)], PR[i + (c & 4 ? 7 : 4)]]);
    const x = X(q[0]),
      y = Y(q[1]);
    if (x < mnx) mnx = x;
    if (x > mxx) mxx = x;
    if (y < mny) mny = y;
    if (y > mxy) mxy = y;
  }
  return !(mxx < 0 || mny > H_ || mnx > W_ || mxy < 0);
}
/**
 * Paints the geometry to a 2D context: the viewport is w×h mm, k px per mm, the camera cam (camOf), clip — planes
 * [{n, d, cut, cap}] (keep n·v + d ≥ 0); style — lines / hidden / revit / color / shade; fast — a quick frame while
 * the view is being turned (no silhouettes, no section caps, coarser).
 * `o.tile` = { x, y, w, h } (px of the whole frame w·k × h·k) paints only that part of the frame into a context of size w × h (a tile of a big render,
 * the same as `camera.setViewOffset`): the camera and the sampling grid stay those of the whole frame, so the tiles join without a seam when the origin
 * (x, y) is even.
 */
export function soft3dPaint(c2d, G, cam, o) {
  const k = o.k,
    w = o.w,
    h = o.h;
  // the whole frame (FW × FH px) and the part that is painted (W_ × H_ px at ox, oy)
  const FW = w * k,
    FH = h * k;
  const ox = o.tile ? o.tile.x : 0,
    oy = o.tile ? o.tile.y : 0;
  const W_ = o.tile ? o.tile.w : FW,
    H_ = o.tile ? o.tile.h : FH;
  const X = x => FW * 0.5 - ox + x * k,
    Y = y => FH * 0.5 - oy - y * k;
  const fast = !!o.fast;
  const cuts = [];
  const clip = o.clip || [];
  const TP = G.TP;
  // camera terms inlined (project() allocates)
  const r_ = cam.r,
    u_ = cam.u,
    f_ = cam.f,
    tg = cam.tgt,
    N = cam.N || 1;
  const persp = !!cam.persp;
  // silhouettes of smooth surfaces (sofas, lamps, round legs): the edge between a front and a back triangle
  let SIL = null;
  if (!fast && o.style !== 'shade' && G.SE && G.SE.length) {
    SIL = new Uint8Array(G.n);
    const front = t => {
      const n0 = G.N3[t * 3],
        n1 = G.N3[t * 3 + 1],
        n2 = G.N3[t * 3 + 2];
      if (persp) {
        const e = cam.eye;
        return n0 * (TP[t * 9] - e[0]) + n1 * (TP[t * 9 + 1] - e[1]) + n2 * (TP[t * 9 + 2] - e[2]) < 0;
      }
      return n0 * f_[0] + n1 * f_[1] + n2 * f_[2] < 0;
    };
    const SE = G.SE;
    for (let i = 0; i < SE.length; i += 4) {
      if (front(SE[i]) === front(SE[i + 2])) continue;
      // meshes may be wound either way: mark the edge on both, the painter keeps the nearer one on top
      SIL[SE[i]] |= 1 << SE[i + 1];
      SIL[SE[i + 2]] |= 1 << SE[i + 3];
    }
  }
  // items: triangle index, depth, screen polygon (6 numbers; clipped polygons go to POLY)
  let cap = 1024;
  let IT = new Int32Array(cap),
    IZ = new Float32Array(cap),
    IS = new Float32Array(cap * 6),
    IV = new Float32Array(cap * 3),
    IF = new Uint8Array(cap);
  const POLY = new Map(),
    POLYZ = new Map(),
    SEGS = new Map();
  let n = 0;
  const grow = () => {
    cap *= 2;
    const a = new Int32Array(cap),
      b = new Float32Array(cap),
      c = new Float32Array(cap * 6),
      d = new Uint8Array(cap),
      e = new Float32Array(cap * 3);
    a.set(IT);
    b.set(IZ);
    c.set(IS);
    d.set(IF);
    e.set(IV);
    IT = a;
    IZ = b;
    IS = c;
    IF = d;
    IV = e;
  };
  const minPx = fast ? 0.9 : 0.35;
  const sx = new Float64Array(3),
    sy = new Float64Array(3),
    sz = new Float64Array(3);
  const PR = G.PR;
  const nP = PR ? PR.length / 8 : 1;
  for (let pi = 0; pi < nP; pi++) {
    let t0 = 0,
      t1 = G.n,
      act = clip;
    if (PR) {
      const i = pi * 8;
      act = partPlanes(PR, i, clip);
      if (!act) continue;
      if (!partOnScreen(PR, i, cam, X, Y, W_, H_)) continue;
      t0 = PR[i];
      t1 = PR[i + 1];
    }
    for (let t = t0; t < t1; t++) {
      const o9 = t * 9;
      const fe = G.TF[t] | (SIL ? SIL[t] : 0);
      if (!act.length) {
        // the common case: no clipping, project in place
        let dz = 0,
          bad = false;
        for (let v = 0; v < 3; v++) {
          const dx = TP[o9 + v * 3] - tg[0],
            dy = TP[o9 + v * 3 + 1] - tg[1],
            dzz = TP[o9 + v * 3 + 2] - tg[2];
          if (persp) {
            const q = cam.project([TP[o9 + v * 3], TP[o9 + v * 3 + 1], TP[o9 + v * 3 + 2]]);
            if (!q) {
              bad = true;
              break;
            }
            sx[v] = X(q[0]);
            sy[v] = Y(q[1]);
            sz[v] = q[2];
            dz += q[2];
          } else {
            sx[v] = FW * 0.5 - ox + ((dx * r_[0] + dy * r_[1] + dzz * r_[2]) / N) * k;
            sy[v] = FH * 0.5 - oy - ((dx * u_[0] + dy * u_[1] + dzz * u_[2]) / N) * k;
            sz[v] = dx * f_[0] + dy * f_[1] + dzz * f_[2];
            dz += sz[v];
          }
        }
        if (bad) continue;
        const mnx = Math.min(sx[0], sx[1], sx[2]),
          mxx = Math.max(sx[0], sx[1], sx[2]),
          mny = Math.min(sy[0], sy[1], sy[2]),
          mxy = Math.max(sy[0], sy[1], sy[2]);
        if (mxx < 0 || mny > H_ || mnx > W_ || mxy < 0) continue;
        if (mxx - mnx < minPx && mxy - mny < minPx && (!fe || fast)) continue;
        if (n >= cap) grow();
        IT[n] = t;
        IZ[n] = dz / 3;
        IF[n] = fe;
        const j = n * 6;
        IS[j] = sx[0];
        IS[j + 1] = sy[0];
        IS[j + 2] = sx[1];
        IS[j + 3] = sy[1];
        IS[j + 4] = sx[2];
        IS[j + 5] = sy[2];
        IV[n * 3] = sz[0];
        IV[n * 3 + 1] = sz[1];
        IV[n * 3 + 2] = sz[2];
        n++;
        continue;
      }
      // clipped against the planes that cut this part
      let P = [
        [TP[o9], TP[o9 + 1], TP[o9 + 2]],
        [TP[o9 + 3], TP[o9 + 4], TP[o9 + 5]],
        [TP[o9 + 6], TP[o9 + 7], TP[o9 + 8]]
      ];
      const P0 = P;
      let clipped = false;
      for (const pl of act) {
        const d0 = pl.n[0] * P[0][0] + pl.n[1] * P[0][1] + pl.n[2] * P[0][2] + pl.d;
        let allOut = d0 < 0,
          anyOut = d0 < 0;
        for (let v = 1; v < P.length; v++) {
          const d = pl.n[0] * P[v][0] + pl.n[1] * P[v][1] + pl.n[2] * P[v][2] + pl.d;
          if (d < 0) anyOut = true;
          else allOut = false;
        }
        if (allOut) {
          P = null;
          break;
        }
        if (anyOut) {
          const r = clipPoly(P, pl.n, pl.d);
          P = r.out;
          clipped = true;
          if (pl.cut && r.cut.length === 2) cuts.push(r.cut);
          if (P.length < 3) {
            P = null;
            break;
          }
        }
      }
      if (!P) continue;
      const S2 = [],
        Z2 = [];
      let dsum = 0,
        bad = false;
      for (const v of P) {
        const q = cam.project(v);
        if (!q) {
          bad = true;
          break;
        }
        S2.push(X(q[0]), Y(q[1]));
        Z2.push(q[2]);
        dsum += q[2];
      }
      if (bad) continue;
      let mnx = Infinity,
        mny = Infinity,
        mxx = -Infinity,
        mxy = -Infinity;
      for (let i = 0; i < S2.length; i += 2) {
        mnx = Math.min(mnx, S2[i]);
        mxx = Math.max(mxx, S2[i]);
        mny = Math.min(mny, S2[i + 1]);
        mxy = Math.max(mxy, S2[i + 1]);
      }
      if (mxx < 0 || mny > H_ || mnx > W_ || mxy < 0) continue;
      if (mxx - mnx < minPx && mxy - mny < minPx && (!fe || fast)) continue;
      if (n >= cap) grow();
      IT[n] = t;
      IZ[n] = dsum / P.length;
      if (clipped) {
        IF[n] = 0;
        POLY.set(n, S2);
        POLYZ.set(n, Z2);
        if (fe) {
          // feature edges of a clipped triangle: the parts that stay inside every plane
          const segs = [];
          for (let e = 0; e < 3; e++)
            if (fe & (1 << e)) {
              const q = s3ClipSeg(P0[e], P0[(e + 1) % 3], act);
              if (!q) continue;
              const A = cam.project(q[0]),
                B = cam.project(q[1]);
              if (A && B) segs.push(X(A[0]), Y(A[1]), A[2], X(B[0]), Y(B[1]), B[2]);
            }
          if (segs.length) SEGS.set(n, segs);
        }
      } else {
        IF[n] = fe;
        const j = n * 6;
        for (let i = 0; i < 6; i++) IS[j + i] = S2[i];
        for (let i = 0; i < 3; i++) IV[n * 3 + i] = Z2[i];
      }
      n++;
    }
  }
  const zb = !o.vector && typeof ImageData !== 'undefined' && typeof document !== 'undefined';
  if (zb) {
    const ss = fast ? 1 : FW * FH > 4e6 ? 1.5 : 2;
    const R = zbufRender(G, { n, IT, IS, IV, IF, IZ, POLY, POLYZ, SEGS }, W_, H_, ss, o.style, fast, k, cam.N || 1);
    const cv = document.createElement('canvas');
    cv.width = R.w;
    cv.height = R.h;
    const cx = cv.getContext('2d');
    cx.putImageData(new ImageData(new Uint8ClampedArray(R.col.buffer), R.w, R.h), 0, 0);
    c2d.save();
    c2d.imageSmoothingEnabled = true;
    try {
      c2d.imageSmoothingQuality = 'high';
    } catch (_) {}
    c2d.drawImage(cv, 0, 0, W_, H_);
    c2d.restore();
  } else paintItems();
  function paintItems() {
    // far to near
    const ord = new Uint32Array(n);
    for (let i = 0; i < n; i++) ord[i] = i;
    ord.sort((a, b) => IZ[b] - IZ[a]);
    const lw = Math.max(0.6, k * 0.13);
    const ink = o.style === 'lines' || o.style === 'hidden' || o.style === 'revit' ? '#15171a' : 'rgba(30,33,37,0.75)';
    const noEdges = o.style === 'shade';
    c2d.lineJoin = 'round';
    // fills of neighbouring triangles with the same colour go in one path; the path is flushed before edges are drawn
    const fills = new Map();
    let curFill = '',
      open = false;
    const flush = () => {
      if (!open) return;
      c2d.fillStyle = curFill;
      c2d.fill();
      if (!fast) {
        // a hair-line in the fill colour hides the anti-aliasing seams between triangles
        c2d.strokeStyle = curFill;
        c2d.lineWidth = 0.6;
        c2d.stroke();
      }
      open = false;
    };
    for (let oi = 0; oi < n; oi++) {
      const ii = ord[oi];
      const t = IT[ii];
      const q = triRGBA(G, t, o.style);
      const cr = q[0],
        cg = q[1],
        cb = q[2],
        ca = Math.round(q[3] * 100);
      const key = ((cr * 256 + cg) * 256 + cb) * 128 + ca;
      let fill = fills.get(key);
      if (!fill) fills.set(key, (fill = `rgba(${cr},${cg},${cb},${ca / 100})`));
      if (fill !== curFill || ca < 100) {
        flush();
        curFill = fill;
      }
      if (!open) {
        c2d.beginPath();
        open = true;
      }
      const poly = POLY.get(ii);
      if (poly) {
        c2d.moveTo(poly[0], poly[1]);
        for (let i = 2; i < poly.length; i += 2) c2d.lineTo(poly[i], poly[i + 1]);
      } else {
        const j = ii * 6;
        c2d.moveTo(IS[j], IS[j + 1]);
        c2d.lineTo(IS[j + 2], IS[j + 3]);
        c2d.lineTo(IS[j + 4], IS[j + 5]);
      }
      c2d.closePath();
      const fe = IF[ii];
      const segs = SEGS.get(ii);
      if (noEdges || (!fe && !segs)) continue;
      flush();
      c2d.strokeStyle = ink;
      c2d.lineWidth = lw;
      c2d.beginPath();
      if (segs)
        for (let i = 0; i < segs.length; i += 6) {
          c2d.moveTo(segs[i], segs[i + 1]);
          c2d.lineTo(segs[i + 3], segs[i + 4]);
        }
      if (fe) {
        const j = ii * 6;
        for (let e = 0; e < 3; e++)
          if (fe & (1 << e)) {
            const e1 = (e + 1) % 3;
            c2d.moveTo(IS[j + e * 2], IS[j + e * 2 + 1]);
            c2d.lineTo(IS[j + e1 * 2], IS[j + e1 * 2 + 1]);
          }
      }
      c2d.stroke();
    }
    flush();
  }
  // section caps (Revit-like poché) on the cut planes facing the viewer
  const nCaps = !fast && clip.some(pl => pl.cap) ? drawCaps(c2d, G, cam, clip, X, Y, o, k) : 0;
  if (cuts.length) {
    c2d.strokeStyle = '#111';
    c2d.lineWidth = Math.max(1.4, k * 0.45);
    c2d.lineCap = 'round';
    c2d.beginPath();
    for (const [a, b] of cuts) {
      const p = cam.project(a),
        q = cam.project(b);
      if (!p || !q) continue;
      c2d.moveTo(X(p[0]), Y(p[1]));
      c2d.lineTo(X(q[0]), Y(q[1]));
    }
    c2d.stroke();
  }
  return { tris: n, cuts: cuts.length, caps: nCaps, zbuf: zb };
}
/** Part of the segment a–b inside all planes (n·v + d ≥ 0), or null. */
function s3ClipSeg(a, b, clip) {
  let t0 = 0,
    t1 = 1;
  for (const pl of clip) {
    const da = pl.n[0] * a[0] + pl.n[1] * a[1] + pl.n[2] * a[2] + pl.d,
      db = pl.n[0] * b[0] + pl.n[1] * b[1] + pl.n[2] * b[2] + pl.d;
    if (da < 0 && db < 0) return null;
    if (da < 0) t0 = Math.max(t0, da / (da - db));
    else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  if (t1 - t0 < 1e-9) return null;
  const L = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return [L(t0), L(t1)];
}
/** Tolerance (mm) of a vertex against a cut plane when the section caps are built. */
const CAP_EPS = 0.02;
/** Fills the cut surfaces: segments per plane and part are chained into loops and filled (even–odd). */
function drawCaps(c2d, G, cam, clip, X, Y, o, k) {
  let drawn = 0;
  const qk = v => `${Math.round(v[0] * 2)}|${Math.round(v[1] * 2)}|${Math.round(v[2] * 2)}`;
  for (let ci = 0; ci < clip.length; ci++) {
    const pl = clip[ci];
    if (!pl.cap) continue;
    // only planes the viewer looks through into the kept region
    if (pl.n[0] * cam.f[0] + pl.n[1] * cam.f[1] + pl.n[2] * cam.f[2] <= 1e-6) continue;
    const others = clip.filter((_, j) => j !== ci);
    // cut segments of every triangle with the plane, grouped by part
    const groups = new Map();
    const PR = G.PR;
    const nP = PR ? PR.length / 8 : 1;
    for (let pi = 0; pi < nP; pi++) {
      let t0 = 0,
        t1 = G.n;
      if (PR) {
        const i = pi * 8;
        // only parts crossing this plane and not outside the others
        const a2 = partPlanes(PR, i, [pl]);
        if (!a2 || !a2.length) continue;
        if (!partPlanes(PR, i, others)) continue;
        t0 = PR[i];
        t1 = PR[i + 1];
      }
      for (let t = t0; t < t1; t++) {
        const i9 = t * 9;
        const P = [
          [G.TP[i9], G.TP[i9 + 1], G.TP[i9 + 2]],
          [G.TP[i9 + 3], G.TP[i9 + 4], G.TP[i9 + 5]],
          [G.TP[i9 + 6], G.TP[i9 + 7], G.TP[i9 + 8]]
        ];
        const ds = P.map(v => pl.n[0] * v[0] + pl.n[1] * v[1] + pl.n[2] * v[2] + pl.d);
        // a face lying in the cut plane (a wall face on a face of the cube) gives no section: rounding noise of ±EPS must not make segments of it
        if (ds.every(x => x >= -CAP_EPS) || ds.every(x => x < CAP_EPS)) continue;
        // quick reject: the triangle entirely outside another plane
        if (others.some(q => P.every(v => q.n[0] * v[0] + q.n[1] * v[1] + q.n[2] * v[2] + q.d < 0))) continue;
        const r = clipPoly(P, pl.n, pl.d);
        if (r.cut.length !== 2) continue;
        const m = G.TM[t];
        if (!groups.has(m)) groups.set(m, { segs: [], t });
        groups.get(m).segs.push(r.cut);
      }
    }
    for (const g of groups.values()) {
      const adj = new Map();
      const pts = new Map();
      // merge the ends of neighbouring segments within 0.6 mm (float noise of the cuts)
      const grid = new Map();
      const keyOf = v => {
        const gx = Math.round(v[0]),
          gy = Math.round(v[1]),
          gz = Math.round(v[2]);
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++)
            for (let l = -1; l <= 1; l++) {
              const c = grid.get(`${gx + i}|${gy + j}|${gz + l}`);
              if (c)
                for (const kk of c) {
                  const p = pts.get(kk);
                  if (Math.abs(p[0] - v[0]) < 0.6 && Math.abs(p[1] - v[1]) < 0.6 && Math.abs(p[2] - v[2]) < 0.6)
                    return kk;
                }
            }
        const kk = qk(v);
        const gk = `${gx}|${gy}|${gz}`;
        if (!grid.has(gk)) grid.set(gk, []);
        grid.get(gk).push(kk);
        pts.set(kk, v);
        return kk;
      };
      for (const [a, b] of g.segs) {
        const ka = keyOf(a),
          kb = keyOf(b);
        if (ka === kb) continue;
        if (!adj.has(ka)) adj.set(ka, []);
        if (!adj.has(kb)) adj.set(kb, []);
        adj.get(ka).push(kb);
        adj.get(kb).push(ka);
      }
      const used = new Set();
      const ekey = (a, b) => (a < b ? a + '>' + b : b + '>' + a);
      const walk = (start, nb) => {
        const loop = [pts.get(start)];
        let prev = start,
          cur = nb;
        used.add(ekey(start, nb));
        let guard = 0;
        while (cur !== start && guard++ < 100000) {
          loop.push(pts.get(cur));
          const nx = (adj.get(cur) || []).find(x => x !== prev && !used.has(ekey(cur, x)));
          if (!nx) break;
          used.add(ekey(cur, nx));
          prev = cur;
          cur = nx;
        }
        return { loop, closed: cur === start };
      };
      const raw = [],
        open = [];
      // open chains first (meshes with gaps or T-junctions), from their free ends
      for (const [kk, nb] of adj) if (nb.length === 1 && !used.has(ekey(kk, nb[0]))) open.push(walk(kk, nb[0]).loop);
      for (const [kk, nbs] of adj)
        for (const nb of nbs) {
          if (used.has(ekey(kk, nb))) continue;
          const w = walk(kk, nb);
          (w.closed ? raw : open).push(w.loop);
        }
      if (open.length) {
        // join the open pieces end to end by the nearest ends and close the outline
        const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        const res = open.shift().slice();
        while (open.length) {
          const end = res[res.length - 1];
          let bi = 0,
            rev = false,
            bd = Infinity;
          open.forEach((c, i) => {
            const a1 = d2(end, c[0]),
              a2 = d2(end, c[c.length - 1]);
            if (a1 < bd) [bd, bi, rev] = [a1, i, false];
            if (a2 < bd) [bd, bi, rev] = [a2, i, true];
          });
          const c = open.splice(bi, 1)[0];
          res.push(...(rev ? c.slice().reverse() : c));
        }
        if (res.length >= 3) raw.push(res);
      }
      const loops = [];
      for (const loop of raw) {
        if (loop.length < 3) continue;
        // the section outline limited by the other faces of the box
        let poly = loop;
        for (const q of others) {
          poly = clipPoly(poly, q.n, q.d).out;
          if (poly.length < 3) break;
        }
        if (poly.length >= 3) loops.push(poly);
      }
      if (!loops.length) continue;
      const t = g.t;
      const dk = o.style === 'hidden' || o.style === 'lines' ? 0.3 : 0.42;
      const black = o.fill === 'black';
      const cr = black ? 17 : Math.round(G.TC[t * 3] * 255 * dk),
        cg = black ? 17 : Math.round(G.TC[t * 3 + 1] * 255 * dk),
        cb = black ? 17 : Math.round(G.TC[t * 3 + 2] * 255 * dk);
      c2d.beginPath();
      for (const lp of loops) {
        let first = true;
        for (const v of lp) {
          const q = cam.project(v);
          if (!q) continue;
          if (first) c2d.moveTo(X(q[0]), Y(q[1]));
          else c2d.lineTo(X(q[0]), Y(q[1]));
          first = false;
        }
        c2d.closePath();
      }
      c2d.fillStyle = `rgb(${cr},${cg},${cb})`;
      c2d.fill('evenodd');
      c2d.strokeStyle = black ? '#d8d4c8' : '#0d0e10';
      c2d.lineWidth = Math.max(1.1, k * 0.35);
      c2d.stroke();
      drawn += loops.length;
    }
  }
  return drawn;
}
/** Snap points of the geometry in viewport paper coords (from the centre): [x, y, depth, world, kind]. */
export function soft3dSnaps(G, cam, clip) {
  const out = [];
  for (const s of G.snaps) {
    if (clip && clip.some(pl => pl.n[0] * s[0] + pl.n[1] * s[1] + pl.n[2] * s[2] + pl.d < -0.5)) continue;
    const q = cam.project(s);
    if (q) out.push([q[0], q[1], q[2], [s[0], s[1], s[2]], s[3]]);
  }
  return out;
}
