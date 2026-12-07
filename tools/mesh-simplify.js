// Mesh simplifier for heavy manufacturer models (docs/MODELS.md, «Тяжёлые модели»): reads an OBJ (groups kept), drops groups that are invisible from outside (screws, drum,
// hoses, inner parts), welds the vertices of every group, removes the tiny faces and decimates the rest by quadric edge collapse (Garland–Heckbert) to the face budget,
// with the borders of the groups and the open edges held by penalty planes, so that the silhouette, the door, the panel and the feet stay. No packages.
// Usage: node tools/mesh-simplify.js <in.obj> <out.obj> [--scale 10] [--faces 40000] [--drop 17-20,25] [--keep 0-16] [--mat name=1,2,3;name2=4-6] [--eps 0.001] [--minarea 0] [--keepmat] [--fix-winding]
//   --scale  multiplier of the coordinates (the file is in cm, the library wants mm: 10);  --drop / --keep  group numbers (the trailing number of the group name) or names;
//   --mat    usemtl names by groups (the default material is "m"; the rest of the groups stay in it);  --faces  target number of triangles of the result.
'use strict';
const fs = require('fs'),
  zlib = require('zlib');

/** Reads an OBJ text: { V: Float64Array xyz, groups: [{ name, no, F: number[] (triangles, 3 vertex indices each) }] }. */
function readObj(text) {
  const V = [],
    groups = [];
  let cur = null;
  const g0 = name => {
    const m = /(\d+)\D*$/.exec(name);
    cur = { name, no: m ? +m[1] : groups.length, F: [], mat: '' };
    groups.push(cur);
  };
  for (const l of text.split('\n')) {
    const c = l.charCodeAt(0);
    if (c === 118 && l.charCodeAt(1) === 32) {
      const a = l.trim().split(/\s+/);
      V.push(+a[1], +a[2], +a[3]);
    } else if (c === 103 || c === 111) g0(l.slice(2).trim());
    else if (l.startsWith('usemtl ')) {
      if (!cur) g0('g0');
      if (!cur.mat) cur.mat = l.slice(7).trim();
    } else if (c === 102 && l.charCodeAt(1) === 32) {
      if (!cur) g0('g0');
      const a = l
        .trim()
        .split(/\s+/)
        .slice(1)
        .map(s => {
          const i = parseInt(s, 10);
          return i > 0 ? i - 1 : V.length / 3 + i;
        });
      for (let k = 1; k + 1 < a.length; k++) cur.F.push(a[0], a[k], a[k + 1]);
    }
  }
  return { V: Float64Array.from(V), groups };
}
/** Parses a list of numbers, ranges and names: "17-20,25,body" → Set of numbers and names. */
function parseSel(s) {
  const out = new Set();
  for (const t of String(s || '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean)) {
    const m = /^(\d+)-(\d+)$/.exec(t);
    if (m) for (let i = +m[1]; i <= +m[2]; i++) out.add(i);
    else out.add(/^\d+$/.test(t) ? +t : t);
  }
  return out;
}
/** True when the group is in the selection by its number or its name. */
const inSel = (sel, g) => sel.has(g.no) || sel.has(g.name);
/** A binary min-heap of [cost, …] records by the first field. */
class Heap {
  constructor() {
    this.a = [];
  }
  get size() {
    return this.a.length;
  }
  push(x) {
    const a = this.a;
    let i = a.length;
    a.push(x);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= x[0]) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = x;
  }
  pop() {
    const a = this.a,
      top = a[0],
      x = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
        if (a[c][0] >= x[0]) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = x;
    }
    return top;
  }
}
/** Adds the plane quadric (n, d) of weight w to Q (10 numbers: the upper triangle of the 4×4 matrix). */
function addPlane(Q, o, nx, ny, nz, d, w) {
  Q[o] += w * nx * nx;
  Q[o + 1] += w * nx * ny;
  Q[o + 2] += w * nx * nz;
  Q[o + 3] += w * nx * d;
  Q[o + 4] += w * ny * ny;
  Q[o + 5] += w * ny * nz;
  Q[o + 6] += w * ny * d;
  Q[o + 7] += w * nz * nz;
  Q[o + 8] += w * nz * d;
  Q[o + 9] += w * d * d;
}
/**
 * Welds the vertices of every group (the group number is part of the key, so the groups keep their borders), drops the degenerate faces and the faces smaller than
 * minArea; returns { P: Float64Array, F: Int32Array, G: Int32Array (group index per face) }.
 */
function weld(mesh, groups, eps, minArea) {
  const P = [],
    F = [],
    G = [],
    id = new Map();
  groups.forEach((g, gi) => {
    const loc = new Map();
    const vi = i => {
      let r = loc.get(i);
      if (r === undefined) {
        const x = mesh.V[i * 3],
          y = mesh.V[i * 3 + 1],
          z = mesh.V[i * 3 + 2];
        const key = Math.round(x / eps) + ',' + Math.round(y / eps) + ',' + Math.round(z / eps) + ',' + gi;
        r = id.get(key);
        if (r === undefined) {
          r = P.length / 3;
          id.set(key, r);
          P.push(x, y, z);
        }
        loc.set(i, r);
      }
      return r;
    };
    for (let t = 0; t < g.F.length; t += 3) {
      const a = vi(g.F[t]),
        b = vi(g.F[t + 1]),
        c = vi(g.F[t + 2]);
      if (a === b || b === c || a === c) continue;
      const ux = P[b * 3] - P[a * 3],
        uy = P[b * 3 + 1] - P[a * 3 + 1],
        uz = P[b * 3 + 2] - P[a * 3 + 2],
        vx = P[c * 3] - P[a * 3],
        vy = P[c * 3 + 1] - P[a * 3 + 1],
        vz = P[c * 3 + 2] - P[a * 3 + 2];
      const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      if (ar <= minArea) continue;
      F.push(a, b, c);
      G.push(gi);
    }
  });
  return { P: Float64Array.from(P), F: Int32Array.from(F), G: Int32Array.from(G) };
}
/**
 * Quadric edge-collapse decimation of a welded mesh to `target` faces: returns the new { P, F, G } (compact). The open edges and the borders of groups get penalty
 * planes (weight `bw`), a collapse that flips a neighbour face (normal turn over ~80°) or pinches the surface is refused.
 */
function decimate(M, target, bw = 40) {
  const P = Float64Array.from(M.P),
    F = Int32Array.from(M.F),
    G = M.G;
  const nv = P.length / 3,
    nf = F.length / 3;
  const alive = new Uint8Array(nf).fill(1),
    vAlive = new Uint8Array(nv).fill(1),
    ver = new Uint32Array(nv);
  const Q = new Float64Array(nv * 10);
  const vf = Array.from({ length: nv }, () => []);
  let live = nf;
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) vf[F[f * 3 + k]].push(f);
  const cross = (f, pos) => {
    const a = F[f * 3] * 3,
      b = F[f * 3 + 1] * 3,
      c = F[f * 3 + 2] * 3;
    const ux = pos(b, 0) - pos(a, 0),
      uy = pos(b, 1) - pos(a, 1),
      uz = pos(b, 2) - pos(a, 2),
      vx = pos(c, 0) - pos(a, 0),
      vy = pos(c, 1) - pos(a, 1),
      vz = pos(c, 2) - pos(a, 2);
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  // face quadrics, area weighted
  for (let f = 0; f < nf; f++) {
    const n = cross(f, (i, k) => P[i + k]),
      L = Math.hypot(...n);
    if (L < 1e-12) continue;
    const nx = n[0] / L,
      ny = n[1] / L,
      nz = n[2] / L,
      a = F[f * 3] * 3,
      d = -(nx * P[a] + ny * P[a + 1] + nz * P[a + 2]);
    for (let k = 0; k < 3; k++) addPlane(Q, F[f * 3 + k] * 10, nx, ny, nz, d, L / 2);
  }
  // open edges (one face) and non-manifold edges: penalty planes through the edge, perpendicular to the face
  const ek = (a, b) => (a < b ? a * nv + b : b * nv + a);
  const ecount = new Map(),
    bnd = new Uint8Array(nv);
  for (let f = 0; f < nf; f++)
    for (let k = 0; k < 3; k++) {
      const key = ek(F[f * 3 + k], F[f * 3 + ((k + 1) % 3)]);
      ecount.set(key, (ecount.get(key) || 0) + 1);
    }
  for (let f = 0; f < nf; f++) {
    const n = cross(f, (i, k) => P[i + k]),
      L = Math.hypot(...n);
    if (L < 1e-12) continue;
    for (let k = 0; k < 3; k++) {
      const a = F[f * 3 + k],
        b = F[f * 3 + ((k + 1) % 3)];
      if (ecount.get(ek(a, b)) === 2) continue;
      bnd[a] = bnd[b] = 1;
      const ex = P[b * 3] - P[a * 3],
        ey = P[b * 3 + 1] - P[a * 3 + 1],
        ez = P[b * 3 + 2] - P[a * 3 + 2],
        el = Math.hypot(ex, ey, ez);
      if (el < 1e-12) continue;
      // plane normal = edge × face normal
      let px = ey * n[2] - ez * n[1],
        py = ez * n[0] - ex * n[2],
        pz = ex * n[1] - ey * n[0];
      const pl = Math.hypot(px, py, pz);
      if (pl < 1e-12) continue;
      px /= pl;
      py /= pl;
      pz /= pl;
      const d = -(px * P[a * 3] + py * P[a * 3 + 1] + pz * P[a * 3 + 2]);
      addPlane(Q, a * 10, px, py, pz, d, bw * el);
      addPlane(Q, b * 10, px, py, pz, d, bw * el);
    }
  }
  /** The error of the point (x, y, z) for the sum of the quadrics of a and b. */
  const err = (a, b, x, y, z) => {
    let s = 0;
    const q = i => Q[a * 10 + i] + Q[b * 10 + i];
    s += q(0) * x * x + q(4) * y * y + q(7) * z * z;
    s += 2 * (q(1) * x * y + q(2) * x * z + q(5) * y * z);
    s += 2 * (q(3) * x + q(6) * y + q(8) * z) + q(9);
    return s;
  };
  /** The best place of the collapsed edge a–b: the optimum of the sum of the quadrics when it is stable, else the best of the ends and the middle. */
  const place = (a, b) => {
    const q = i => Q[a * 10 + i] + Q[b * 10 + i];
    const m = [q(0), q(1), q(2), q(1), q(4), q(5), q(2), q(5), q(7)];
    const det =
      m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const c = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]];
    const mid = [(c[0] + c[3]) / 2, (c[1] + c[4]) / 2, (c[2] + c[5]) / 2];
    const cand = [[c[0], c[1], c[2]], [c[3], c[4], c[5]], mid];
    const edge = Math.hypot(c[0] - c[3], c[1] - c[4], c[2] - c[5]);
    if (Math.abs(det) > 1e-9 * (Math.abs(m[0]) + Math.abs(m[4]) + Math.abs(m[7]) + 1e-30) ** 3) {
      const r = [-q(3), -q(6), -q(8)];
      const x =
        (r[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (r[1] * m[8] - m[5] * r[2]) + m[2] * (r[1] * m[7] - m[4] * r[2])) /
        det;
      const y =
        (m[0] * (r[1] * m[8] - m[5] * r[2]) - r[0] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * r[2] - r[1] * m[6])) /
        det;
      const z =
        (m[0] * (m[4] * r[2] - r[1] * m[7]) - m[1] * (m[3] * r[2] - r[1] * m[6]) + r[0] * (m[3] * m[7] - m[4] * m[6])) /
        det;
      // an optimum too far from the edge is unstable: keep it within one edge length of the middle
      if (Math.hypot(x - mid[0], y - mid[1], z - mid[2]) < edge) cand.unshift([x, y, z]);
    }
    let best = cand[0],
      be = Infinity;
    for (const p of cand) {
      const e = err(a, b, p[0], p[1], p[2]);
      if (e < be - 1e-15) {
        be = e;
        best = p;
      }
    }
    return { p: best, e: Math.max(0, be) };
  };
  const heap = new Heap();
  const pushEdge = (a, b) => {
    const r = place(a, b);
    heap.push([r.e, a, b, ver[a], ver[b], r.p]);
  };
  const nbrs = v => {
    const s = new Set();
    for (const f of vf[v]) for (let k = 0; k < 3; k++) if (F[f * 3 + k] !== v) s.add(F[f * 3 + k]);
    return s;
  };
  for (let f = 0; f < nf; f++)
    for (let k = 0; k < 3; k++) {
      const a = F[f * 3 + k],
        b = F[f * 3 + ((k + 1) % 3)];
      if (a < b || !ecount.has(ek(a, b))) pushEdge(a, b);
      else if (!(ecount.get(ek(a, b)) > 1)) pushEdge(a, b);
    }
  /** True when collapsing a–b into p keeps the neighbour faces facing the same way and the surface a manifold. */
  const legal = (a, b, p) => {
    const both = [];
    for (const f of vf[a]) if (vf[b].includes(f)) both.push(f);
    if (!both.length) return false;
    const na = nbrs(a),
      nb = nbrs(b);
    let common = 0;
    for (const x of na) if (nb.has(x)) common++;
    if (common !== both.length) return false; // the link condition: only the corners of the faces of the edge are shared
    if (bnd[a] && bnd[b] && ecount.get(ek(a, b)) === 2) return false; // an inner edge between two border vertices would pinch the border
    for (const [v, fs] of [
      [a, vf[a]],
      [b, vf[b]]
    ])
      for (const f of fs) {
        if (both.includes(f)) continue;
        const n0 = cross(f, (i, k) => P[i + k]);
        const n1 = cross(f, (i, k) => (i / 3 === v ? p[k] : P[i + k]));
        const l0 = Math.hypot(...n0),
          l1 = Math.hypot(...n1);
        if (l1 < 1e-9 * (l0 + 1e-12) || l1 < 1e-12) return false;
        if ((n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) / (l0 * l1) < 0.2) return false;
      }
    return true;
  };
  while (live > target && heap.size) {
    const [, a, b, va, vb, p] = heap.pop();
    if (!vAlive[a] || !vAlive[b] || ver[a] !== va || ver[b] !== vb) continue;
    if (!legal(a, b, p)) continue;
    // collapse b into a at p
    for (const f of vf[a].slice())
      if (vf[b].includes(f)) {
        alive[f] = 0;
        live--;
        for (let k = 0; k < 3; k++) {
          const v = F[f * 3 + k];
          if (v !== a && v !== b) vf[v] = vf[v].filter(x => x !== f);
        }
      }
    vf[a] = vf[a].filter(f => alive[f]);
    for (const f of vf[b]) {
      if (!alive[f]) continue;
      for (let k = 0; k < 3; k++) if (F[f * 3 + k] === b) F[f * 3 + k] = a;
      vf[a].push(f);
    }
    vf[b] = [];
    vAlive[b] = 0;
    P[a * 3] = p[0];
    P[a * 3 + 1] = p[1];
    P[a * 3 + 2] = p[2];
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    bnd[a] = bnd[a] | bnd[b];
    ver[a]++;
    for (const n of nbrs(a)) {
      ver[n]++;
      pushEdge(a, n);
    }
    // the edges of the neighbours changed their versions: queue them again
    for (const n of nbrs(a)) for (const m of nbrs(n)) if (m !== a && n < m) pushEdge(n, m);
  }
  // compact
  const map = new Int32Array(nv).fill(-1),
    OP = [],
    OF = [],
    OG = [];
  for (let f = 0; f < nf; f++) {
    if (!alive[f]) continue;
    for (let k = 0; k < 3; k++) {
      const v = F[f * 3 + k];
      if (map[v] < 0) {
        map[v] = OP.length / 3;
        OP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      }
      OF.push(map[v]);
    }
    OG.push(G[f]);
  }
  return { P: Float64Array.from(OP), F: Int32Array.from(OF), G: Int32Array.from(OG) };
}
/**
 * Makes the winding of the triangles consistent and outward (`--fix-winding`). Decimation and welding leave the faces of a shell in a random order, and the program
 * takes the normal of a face from its winding (flat shading), so a flipped face is lit as a back face — it shows as a black spot.
 * Steps: the vertices are welded by `eps` for the connectivity only; the faces are joined over the edges shared by exactly two faces and every such patch is flipped
 * as a whole to agree with its seed (BFS); every patch is then turned outward by the sign of the flux of its face normals through the patch about its centre
 * (volume sign of a closed shell; for a nearly closed one it holds too). Returns { flipped, patches } and changes `M.F` in place.
 * @param {{P: Float64Array, F: Int32Array}} M mesh (P xyz, F triangles)
 * @param {number} [eps] welding step for the connectivity, in the units of the mesh
 * @returns {{flipped: number, patches: number}}
 */
function fixWinding(M, eps = 0.001) {
  const nf = M.F.length / 3,
    P = M.P;
  const ids = new Map(),
    W = new Int32Array(P.length / 3);
  for (let i = 0; i < W.length; i++) {
    const k = [0, 1, 2].map(j => Math.round(P[i * 3 + j] / eps)).join(',');
    if (!ids.has(k)) ids.set(k, ids.size);
    W[i] = ids.get(k);
  }
  const T = f => [W[M.F[f * 3]], W[M.F[f * 3 + 1]], W[M.F[f * 3 + 2]]];
  const edges = new Map();
  for (let f = 0; f < nf; f++) {
    const t = T(f);
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3];
      if (a === b) continue;
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push([f, a < b ? 1 : -1]); // direction of the edge in the face relative to a < b
    }
  }
  const nb = Array.from({ length: nf }, () => []);
  for (const l of edges.values())
    if (l.length === 2) {
      const [[f, d1], [g, d2]] = l;
      nb[f].push([g, d1 === d2]); // the same direction in both faces → the winding disagrees → g must flip against f
      nb[g].push([f, d1 === d2]);
    }
  const flip = new Int8Array(nf).fill(-1),
    patch = new Int32Array(nf).fill(-1);
  let np = 0;
  for (let s = 0; s < nf; s++) {
    if (patch[s] >= 0) continue;
    patch[s] = np;
    flip[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const f = q[h];
      for (const [g, dis] of nb[f])
        if (patch[g] < 0) {
          patch[g] = np;
          flip[g] = flip[f] ^ (dis ? 1 : 0);
          q.push(g);
        }
    }
    np++;
  }
  // the outward side of every patch: the flux about the patch centre
  const cx = new Float64Array(np * 3),
    cn = new Float64Array(np);
  for (let f = 0; f < nf; f++)
    for (let j = 0; j < 3; j++) {
      cn[patch[f]]++;
      for (let k = 0; k < 3; k++) cx[patch[f] * 3 + k] += P[M.F[f * 3 + j] * 3 + k];
    }
  const flux = new Float64Array(np);
  for (let f = 0; f < nf; f++) {
    const p = patch[f],
      a = M.F[f * 3],
      b = M.F[f * 3 + 1],
      c = M.F[f * 3 + 2];
    const u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]),
      v = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let d = 0;
    for (let k = 0; k < 3; k++) d += n[k] * ((P[a * 3 + k] + P[b * 3 + k] + P[c * 3 + k]) / 3 - cx[p * 3 + k] / cn[p]);
    flux[p] += flip[f] ? -d : d;
  }
  let flipped = 0;
  for (let f = 0; f < nf; f++) {
    if (flip[f] !== (flux[patch[f]] < 0 ? 1 : 0)) {
      const t = M.F[f * 3 + 1];
      M.F[f * 3 + 1] = M.F[f * 3 + 2];
      M.F[f * 3 + 2] = t;
      flipped++;
    }
  }
  return { flipped, patches: np };
}
/** Writes the OBJ text: groups in the order of `groups`, usemtl by `matOf(group)`, coordinates multiplied by `scale`. */
function writeObj(M, groups, matOf, scale, mtlName) {
  const out = ['# simplified by tools/mesh-simplify.js'];
  if (mtlName) out.push('mtllib ' + mtlName);
  const P = M.P;
  for (let i = 0; i < P.length; i += 3)
    out.push(`v ${+(P[i] * scale).toFixed(4)} ${+(P[i + 1] * scale).toFixed(4)} ${+(P[i + 2] * scale).toFixed(4)}`);
  groups.forEach((g, gi) => {
    const rows = [];
    for (let f = 0; f < M.G.length; f++)
      if (M.G[f] === gi) rows.push(`f ${M.F[f * 3] + 1} ${M.F[f * 3 + 1] + 1} ${M.F[f * 3 + 2] + 1}`);
    if (rows.length) out.push('g ' + g.name, 'usemtl ' + matOf(g), ...rows);
  });
  return out.join('\n') + '\n';
}
/**
 * Simplifies an OBJ text: { obj, stat }. opts: scale (default 1), faces (target), drop / keep (selection strings), mat ("name=1,2;name2=3-4"), eps, minArea (in output units²),
 * mtl (the MTL file name for the mtllib line).
 */
function simplifyObj(text, opts = {}) {
  const src = readObj(text);
  const scale = opts.scale || 1;
  const drop = parseSel(opts.drop),
    keep = opts.keep ? parseSel(opts.keep) : null;
  const groups = src.groups.filter(g => g.F.length && !inSel(drop, g) && (!keep || inSel(keep, g)));
  const facesIn = src.groups.reduce((s, g) => s + g.F.length / 3, 0);
  for (let i = 0; i < src.V.length; i++) src.V[i] *= scale;
  const eps = (opts.eps || 0.001) * scale;
  const W = weld(src, groups, eps, (opts.minArea || 0) / 1);
  const D = opts.faces && W.F.length / 3 > opts.faces ? decimate(W, opts.faces, opts.bw) : W;
  const wind = opts.fixWinding ? fixWinding(D, eps) : null;
  const mats = [];
  for (const part of String(opts.mat || '')
    .split(';')
    .filter(Boolean)) {
    const [n, l] = part.split('=');
    mats.push([n.trim(), parseSel(l)]);
  }
  const matOf = g => (mats.find(([, s]) => inSel(s, g)) || [opts.keepMat && g.mat ? g.mat : 'm'])[0];
  return {
    obj: writeObj(D, groups, matOf, 1, opts.mtl),
    stat: {
      groupsIn: src.groups.length,
      groupsKept: groups.length,
      facesIn,
      facesWelded: W.F.length / 3,
      facesOut: D.F.length / 3,
      vertices: D.P.length / 3,
      winding: wind
    },
    groups: groups.map(g => ({ name: g.name, no: g.no, mat: matOf(g) }))
  };
}
/** Reads a text file (.gz is unpacked). */
function readText(f) {
  const b = fs.readFileSync(f);
  return (f.endsWith('.gz') ? zlib.gunzipSync(b) : b).toString('utf8');
}
if (require.main === module) {
  const a = process.argv.slice(2);
  const opt = k => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  const files = a.filter(
    (x, i) => !x.startsWith('--') && !(i > 0 && a[i - 1].startsWith('--') && a[i - 1] !== '--keepmat')
  );
  if (files.length < 2) {
    console.error(
      'usage: node tools/mesh-simplify.js <in.obj> <out.obj> [--scale 10] [--faces N] [--drop …] [--keep …] [--mat n=1,2;m=3] [--eps 0.001] [--minarea 0] [--keepmat] [--fix-winding]'
    );
    process.exit(1);
  }
  const r = simplifyObj(readText(files[0]), {
    scale: +opt('--scale') || 1,
    faces: +opt('--faces') || 0,
    drop: opt('--drop'),
    keep: opt('--keep'),
    mat: opt('--mat'),
    keepMat: a.includes('--keepmat'),
    fixWinding: a.includes('--fix-winding'),
    eps: +opt('--eps') || 0.001,
    minArea: +opt('--minarea') || 0
  });
  const out = files[1];
  fs.writeFileSync(out, out.endsWith('.gz') ? zlib.gzipSync(r.obj, { level: 9 }) : r.obj);
  console.log('mesh-simplify:', JSON.stringify(r.stat));
}
module.exports = { readObj, parseSel, weld, decimate, fixWinding, simplifyObj };
