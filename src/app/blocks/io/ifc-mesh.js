/**
 * blocks/io/ifc-mesh
 *
 * Mesh helpers of the IFC export: the deduplicated point list of a triangle soup (0.1 mm, or a coarser grid of the «without small details» mode), the removal
 * of the small loose pieces of a product (clips, screws, plugs) and the prism of a plan polygon. Pure functions on Float32Array soups
 * (xyz × 3 per triangle); no document access.
 */
/**
 * Triangles of a mesh part → deduplicated points and 1-based index triples. The points are written relative to the origin `og` and rounded to the grid
 * `g` (0.1 mm by default; a coarser grid merges the vertices of fine tessellation and drops the triangles that collapse or repeat).
 */
export function ifcMeshIndex(pos, og = [0, 0, 0], g = 0.1) {
  const map = new Map(),
    pts = [],
    tri = [],
    seen = g > 0.1 ? new Set() : null;
  const id = i => {
    const ix = Math.round((pos[i] - og[0]) / g),
      iy = Math.round((pos[i + 1] - og[1]) / g),
      iz = Math.round((pos[i + 2] - og[2]) / g);
    const k = ix + ',' + iy + ',' + iz;
    let n = map.get(k);
    if (!n) {
      pts.push([Math.round(ix * g * 10) / 10, Math.round(iy * g * 10) / 10, Math.round(iz * g * 10) / 10]);
      n = pts.length;
      map.set(k, n);
    }
    return n;
  };
  for (let i = 0; i + 8 < pos.length; i += 9) {
    const a = id(i),
      b = id(i + 3),
      c = id(i + 6);
    if (a === b || b === c || a === c) continue;
    if (seen) {
      const t = [a, b, c].sort((x, y) => x - y).join();
      if (seen.has(t)) continue;
      seen.add(t);
    }
    tri.push([a, b, c]);
  }
  return { pts, tri };
}

/** The bounding box of mesh parts: [x0, y0, z0, x1, y1, z1], or null when they are empty. */
export function ifcBounds(parts) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const m of parts)
    for (let i = 0; i + 2 < m.pos.length; i += 3)
      for (let d = 0; d < 3; d++) {
        const v = m.pos[i + d];
        if (v < b[d]) b[d] = v;
        if (v > b[d + 3]) b[d + 3] = v;
      }
  return Number.isFinite(b[0]) ? b : null;
}

/**
 * Drops the loose pieces of a product that are small beside it (clips, screws, plugs, handles' fasteners): the triangles are grouped into pieces by the shared
 * vertices (0.1 mm); a piece whose longest side is under `min(40, 3 % of the product)` mm goes when the product itself is over 150 mm. Small products stay whole.
 * Returns the parts (the same objects when nothing goes) and the number of the dropped pieces.
 */
export function ifcDropSmall(parts, bounds) {
  const b = bounds || ifcBounds(parts);
  if (!b) return { parts, dropped: 0 };
  const D = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  if (D < 150) return { parts, dropped: 0 };
  const thr = Math.min(40, Math.max(3, D * 0.03));
  let dropped = 0;
  const out = [];
  for (const m of parts) {
    const pos = m.pos,
      nT = Math.floor(pos.length / 9);
    const vid = new Map(),
      par = [];
    const find = a => {
      while (par[a] !== a) {
        par[a] = par[par[a]];
        a = par[a];
      }
      return a;
    };
    const tv = new Int32Array(nT * 3);
    for (let t = 0; t < nT; t++)
      for (let q = 0; q < 3; q++) {
        const i = t * 9 + q * 3;
        const k = Math.round(pos[i] * 10) + ',' + Math.round(pos[i + 1] * 10) + ',' + Math.round(pos[i + 2] * 10);
        let n = vid.get(k);
        if (n === undefined) {
          n = par.length;
          par.push(n);
          vid.set(k, n);
        }
        tv[t * 3 + q] = n;
      }
    for (let t = 0; t < nT; t++) {
      const a = find(tv[t * 3]),
        c = find(tv[t * 3 + 1]);
      if (a !== c) par[a] = c;
      const d = find(tv[t * 3 + 2]),
        e = find(tv[t * 3 + 1]);
      if (d !== e) par[d] = e;
    }
    const box = new Map();
    for (let t = 0; t < nT; t++) {
      const r = find(tv[t * 3]);
      let o = box.get(r);
      if (!o) {
        o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        box.set(r, o);
      }
      for (let q = 0; q < 3; q++)
        for (let d = 0; d < 3; d++) {
          const v = pos[t * 9 + q * 3 + d];
          if (v < o[d]) o[d] = v;
          if (v > o[d + 3]) o[d + 3] = v;
        }
    }
    const small = new Set();
    for (const [r, o] of box) if (Math.max(o[3] - o[0], o[4] - o[1], o[5] - o[2]) < thr) small.add(r);
    if (!small.size) {
      out.push(m);
      continue;
    }
    dropped += small.size;
    const keep = [];
    for (let t = 0; t < nT; t++) if (!small.has(find(tv[t * 3]))) keep.push(t);
    const np = new Float32Array(keep.length * 9);
    keep.forEach((t, j) => np.set(pos.subarray(t * 9, t * 9 + 9), j * 9));
    if (np.length) out.push({ ...m, pos: np });
  }
  return { parts: out, dropped };
}

/** The grid (mm) the vertices of a product of the longest side D are rounded to in the «without small details» mode: finer for small products, 10 mm at most. */
export const ifcGrid = D => Math.min(10, Math.max(1, Math.round((D / 100) * 10) / 10));

/** Closed prism over a plan polygon (ear clipping), from z0 to z1: a Float32Array soup of triangles. */
export function prismTris(pts, z0, z1) {
  const P_ = pts.map(p => [p.x, p.y]);
  let area = 0;
  for (let i = 0; i < P_.length; i++) {
    const a = P_[i],
      b = P_[(i + 1) % P_.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const idx = P_.map((_, i) => i);
  if (area < 0) idx.reverse();
  const tris = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length],
        ib = idx[i],
        ic = idx[(i + 1) % idx.length];
      const a = P_[ia],
        b = P_[ib],
        c = P_[ic];
      if (cross(a, b, c) <= 1e-9) continue;
      if (idx.some(k => k !== ia && k !== ib && k !== ic && inside(P_[k], a, b, c))) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push(idx.slice());
  const out = [];
  const V = (k, z) => [P_[k][0], P_[k][1], z];
  for (const [a, b, c] of tris) out.push(V(a, z0), V(c, z0), V(b, z0), V(a, z1), V(b, z1), V(c, z1));
  for (let i = 0; i < P_.length; i++) {
    const j = (i + 1) % P_.length;
    out.push(V(i, z0), V(j, z0), V(j, z1), V(i, z0), V(j, z1), V(i, z1));
  }
  return new Float32Array(out.flat());
}

