/**
 * view2d/model-lines.js
 *
 * Models drawn on the plan as a drawing, not as an outline: the visible edges of the 3D geometry seen from above
 * (creases, open edges and the silhouette), with hidden lines removed by a depth raster. The same lines are the
 * "3D snaps" of the plan: corners, middles and edges of what you see in 3D — an air conditioner, a radiator, a
 * catalogue model — so they can be measured and drawn to.
 *
 * Lines of a catalogue model are made once per model in its own frame and reused by every copy; lines of other
 * elements are made from their 3D (the same triangles as the 3D export) when a snap asks near them, and kept until
 * their 3D changes.
 */
import { uiHooks } from '../../core/document.js';
import { ASSETS } from '../catalog/index.js';
import { faceNormals, key3, sceneState, vertGroups } from '../view3d/index.js';
import { entTris } from '../views/index.js';
import { dirty } from './render.js';

const ML_CREASE = Math.cos((30 * Math.PI) / 180);
/** Above this the model is drawn by its outline (the lines would take too long and draw too dense). */
const ML_MAXTRI = 400000;

/**
 * Visible lines of a triangle soup seen from above: Float32Array [x1, y1, x2, y2, …] in the soup's own x/y.
 * cells — resolution of the depth raster along the longer side.
 */
export function topLines(pos, cells = 640) {
  const nT = (pos.length / 9) | 0;
  if (!nT) return new Float32Array(0);
  const fn = faceNormals(pos);
  const { gid } = vertGroups(pos);
  // candidate edges in 3D: creases, open edges, silhouette from above (faces turned up / down)
  const cand = [];
  const first = new Map();
  const push = (va, vb) =>
    cand.push(pos[va * 3], pos[va * 3 + 1], pos[va * 3 + 2], pos[vb * 3], pos[vb * 3 + 1], pos[vb * 3 + 2]);
  for (let t = 0; t < nT; t++)
    for (let k = 0; k < 3; k++) {
      const va = t * 3 + k,
        vb = t * 3 + ((k + 1) % 3);
      let a = gid[va],
        b = gid[vb];
      if (a === b) continue;
      if (a > b) [a, b] = [b, a];
      const key = a * 67108864 + b;
      const f = first.get(key);
      if (f === undefined) first.set(key, t * 4 + k);
      else if (f >= 0) {
        const u = f >> 2;
        const d = fn[u * 3] * fn[t * 3] + fn[u * 3 + 1] * fn[t * 3 + 1] + fn[u * 3 + 2] * fn[t * 3 + 2];
        // outline from above: a face turned up or down meets a side face (either winding — models come both ways)
        const sil = Math.abs(fn[u * 3 + 2]) > 0.25 !== Math.abs(fn[t * 3 + 2]) > 0.25;
        if (d <= ML_CREASE || sil) push(va, vb);
        first.set(key, -1);
      }
    }
  for (const f of first.values())
    if (f >= 0) {
      const t = f >> 2,
        k = f & 3;
      push(t * 3 + k, t * 3 + ((k + 1) % 3));
    }
  // depth raster from above: the highest surface in every cell
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i],
      y = pos[i + 1];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const cs = Math.max(0.5, Math.max(x1 - x0, y1 - y0) / cells);
  const nx = Math.max(1, Math.ceil((x1 - x0) / cs) + 1),
    ny = Math.max(1, Math.ceil((y1 - y0) / cs) + 1);
  const Z = new Float32Array(nx * ny).fill(-Infinity);
  const put = (i, j, z) => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return;
    const o = j * nx + i;
    if (z > Z[o]) Z[o] = z;
  };
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    const ax = (pos[o] - x0) / cs,
      ay = (pos[o + 1] - y0) / cs,
      az = pos[o + 2],
      bx = (pos[o + 3] - x0) / cs,
      by = (pos[o + 4] - y0) / cs,
      bz = pos[o + 5],
      cx = (pos[o + 6] - x0) / cs,
      cy = (pos[o + 7] - y0) / cs,
      cz = pos[o + 8];
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    // the vertices always mark their cells (thin or vertical triangles have no cell centre inside)
    put(Math.round(ax), Math.round(ay), az);
    put(Math.round(bx), Math.round(by), bz);
    put(Math.round(cx), Math.round(cy), cz);
    if (Math.abs(den) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))),
      j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      j1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, cy)));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const l1 = ((by - cy) * (i - cx) + (cx - bx) * (j - cy)) / den,
          l2 = ((cy - ay) * (i - cx) + (ax - cx) * (j - cy)) / den,
          l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        put(i, j, l1 * az + l2 * bz + l3 * cz);
      }
  }
  // what of every edge is not under a higher surface
  const zAt = (x, y) => {
    const i = Math.round((x - x0) / cs),
      j = Math.round((y - y0) / cs);
    let m = -Infinity;
    // the lowest of the cell and its neighbours: an edge on the border of a higher face stays visible
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const ii = i + di,
          jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return -Infinity;
        const z = Z[jj * nx + ii];
        if (di === 0 && dj === 0) m = z;
        else if (z < m) m = z;
      }
    return m;
  };
  const tol = 2 * cs + 1;
  const out = [];
  for (let k = 0; k < cand.length; k += 6) {
    const ax = cand[k],
      ay = cand[k + 1],
      az = cand[k + 2],
      bx = cand[k + 3],
      by = cand[k + 4],
      bz = cand[k + 5];
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 0.5) continue; // vertical edge: a point from above
    const n = Math.max(2, Math.ceil(L / (cs * 0.7)) + 1);
    let run = -1;
    for (let s = 0; s <= n; s++) {
      const f = s / n;
      const vis = s < n && az + (bz - az) * f >= zAt(ax + (bx - ax) * f, ay + (by - ay) * f) - tol;
      if (vis && run < 0) run = s;
      else if (!vis && run >= 0) {
        const f0 = run / n,
          f1 = Math.min(1, s / n);
        if ((f1 - f0) * L > 0.5)
          out.push(ax + (bx - ax) * f0, ay + (by - ay) * f0, ax + (bx - ax) * f1, ay + (by - ay) * f1);
        run = -1;
      }
    }
  }
  // the same line seen twice (the top and the bottom edge of a vertical face, touching parts): kept once
  const seen = new Set(),
    res = [];
  const q = v => Math.round(v * 2);
  for (let i = 0; i < out.length; i += 4) {
    let a = q(out[i]) + ',' + q(out[i + 1]),
      b = q(out[i + 2]) + ',' + q(out[i + 3]);
    const k = a < b ? a + ' ' + b : b + ' ' + a;
    if (seen.has(k)) continue;
    seen.add(k);
    res.push(out[i], out[i + 1], out[i + 2], out[i + 3]);
  }
  return new Float32Array(res);
}

/* ---------- catalogue models: lines in the model's own frame, once per model ---------- */
const ML_ASSET = new Map(); // asset id → { n: triangles, seg, path }
let mlQueue = null;
/** Time (ms) one frame may spend on making lines of catalogue models at once; the rest of the models wait for their own task. */
const ML_FRAME_MS = 30;
let mlSpent = 0,
  mlReset = false;
function soupOf(a) {
  let n = 0;
  for (const m of a.meshes) n += m.pos.length;
  const pos = new Float32Array(n);
  let o = 0;
  for (const m of a.meshes) {
    pos.set(m.pos, o);
    o += m.pos.length;
  }
  return pos;
}
/** Lines of a catalogue model (its frame), or null while they are being made / for a too heavy model. */
export function assetLines(a) {
  if (!a || !a.meshes || !a.meshes.length || a.tris > ML_MAXTRI) return null;
  const c = ML_ASSET.get(a.id);
  if (c && c.n === a.tris) return c;
  // a light model at once while the frame's budget lasts; a heavy one (or the rest of a crowd of models, e.g. after an IFC import)
  // after the frame, one per task (the plan keeps its outline meanwhile)
  if (mlQueue === 'sync') return mlMake(a);
  if (a.tris <= 30000 && mlSpent < ML_FRAME_MS) {
    const t0 = performance.now();
    const r = mlMake(a);
    mlSpent += performance.now() - t0;
    if (!mlReset) {
      mlReset = true;
      setTimeout(() => {
        mlSpent = 0;
        mlReset = false;
      }, 0);
    }
    return r;
  }
  if (!mlQueue) mlQueue = new Set();
  if (!mlQueue.has(a.id)) {
    mlQueue.add(a.id);
    setTimeout(() => {
      if (mlQueue instanceof Set) {
        mlQueue.delete(a.id);
        if (!mlQueue.size) mlQueue = null;
      }
      const b = ASSETS.get(a.id);
      if (b) {
        mlMake(b);
        dirty();
      }
    }, 0);
  }
  return null;
}
function mlMake(a) {
  let seg;
  try {
    seg = topLines(soupOf(a));
  } catch (err) {
    console.error(err);
    seg = new Float32Array(0);
  }
  const c = { n: a.tris, seg, path: null };
  ML_ASSET.set(a.id, c);
  return c;
}
/** Makes every line now (tests, exports). */
function modelLinesSync(on) {
  mlQueue = on ? 'sync' : null;
}
/** Path2D of the lines in the model's frame (drawing: translate / rotate / scale the context to the element). */
export function assetPath(c) {
  if (!c.path && typeof Path2D === 'function') {
    const p = new Path2D();
    const s = c.seg;
    for (let i = 0; i < s.length; i += 4) {
      p.moveTo(s[i], s[i + 1]);
      p.lineTo(s[i + 2], s[i + 3]);
    }
    c.path = p;
  }
  return c.path;
}

/* ---------- snaps: world lines of an element ---------- */
/** Kinds whose 3D is offered for snapping (walls, slabs, wires, pipes, ducts and drafting have their own points). */
export const M3_T = new Set([
  'inst',
  'fix',
  'duct',
  'vshaft',
  'ac',
  'acl',
  'hvu',
  'rad',
  'dev',
  'cab',
  'kitchen',
  'kisland',
  'casework',
  'tv',
  'mirror',
  'track',
  'tmod',
  'curtain',
  'glass',
  'col',
  'beam',
  'stair',
  'rail',
  'molding',
  'gbody'
]);
const ML_ENT = new WeakMap(); // element → { k, seg }
/** World lines of an element seen from above (Float64Array [x1, y1, x2, y2 …]) or null. */
export function entLines(e) {
  if (!M3_T.has(e.type)) return null;
  if (e.type === 'inst') {
    const c = assetLines(ASSETS.get(e.asset));
    if (!c) return null;
    const m = ML_ENT.get(e);
    const k = c.n + '|' + e.p.x + '|' + e.p.y + '|' + (e.rot || 0) + '|' + e.asset;
    if (m && m.k === k) return m.seg;
    const r = e.rot || 0,
      co = Math.cos(r),
      si = Math.sin(r),
      s = c.seg,
      w = new Float64Array(s.length);
    for (let i = 0; i < s.length; i += 2) {
      w[i] = e.p.x + s[i] * co - s[i + 1] * si;
      w[i + 1] = e.p.y + s[i] * si + s[i + 1] * co;
    }
    ML_ENT.set(e, { k, seg: w });
    return w;
  }
  let k;
  try {
    k = key3(e);
  } catch (err) {
    k = null;
  }
  if (k == null) return null;
  // the same key the 3D window rebuilds by: the lines change exactly when the element's 3D does
  const m = ML_ENT.get(e);
  if (m && m.k === k) return m.seg;
  let seg = null;
  if (!sceneState.raw)
    try {
      let parts = entTris(e);
      // see-through parts (service zones, glass) neither hide nor draw — unless the element is only glass
      const solid = parts.filter(p => p.op >= 0.5);
      if (solid.length) parts = solid;
      let n = 0;
      for (const p of parts) n += p.pos.length;
      if (n && n / 9 <= ML_MAXTRI) {
        const pos = new Float32Array(n);
        let o = 0;
        for (const p of parts) {
          pos.set(p.pos, o);
          o += p.pos.length;
        }
        seg = Float64Array.from(topLines(pos, 400));
      }
    } catch (err) {
      seg = null;
    }
  ML_ENT.set(e, { k, seg });
  return seg;
}

/* ---------- an element in an axonometric view (the isometry of a door on its sheet) ---------- */
/**
 * Visible lines of an element seen along a direction (an isometry, a dimetry): the triangles of its 3D (the same as the
 * export, `entTris`) are turned so that the eye looks down the axis E and drawn by `topLines` — creases, open edges and
 * the silhouette with the hidden lines removed by a depth raster. The parts keep their tags, so a sheet can put its
 * balloons on the hardware.
 * @param {any} e the element (built closed or open as its data says)
 * @param {{R:number[], U:number[], E:number[], cells?:number}} o R — the right of the picture, U — its up, E — towards
 *   the eye (unit vectors in the world, z up); cells — the resolution of the depth raster along the longer side
 * @returns {{seg:Float64Array, parts:{tag:string, hw:boolean, x:number, y:number, x0:number, y0:number, x1:number, y1:number}[]}|null}
 *   seg — segments [x1, y1, x2, y2, …] in the picture plane, world mm, y up; parts — the centre and the box of every tag
 */
function axoLines(e, o) {
  let parts;
  try {
    parts = entTris(e).filter(p => p.op >= 0.5);
  } catch (err) {
    return null;
  }
  let n = 0;
  for (const p of parts) n += p.pos.length;
  if (!n || n / 9 > ML_MAXTRI) return null;
  const [R, U, E] = [o.R, o.U, o.E];
  const pos = new Float32Array(n);
  const tags = new Map();
  let k = 0;
  for (const p of parts) {
    const q = p.pos;
    let T = tags.get(p.tag);
    if (!T) tags.set(p.tag, (T = { tag: p.tag, hw: p.hw, sx: 0, sy: 0, n: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }));
    for (let i = 0; i + 2 < q.length; i += 3) {
      const x = q[i] * R[0] + q[i + 1] * R[1] + q[i + 2] * R[2],
        y = q[i] * U[0] + q[i + 1] * U[1] + q[i + 2] * U[2];
      pos[k++] = x;
      pos[k++] = y;
      pos[k++] = q[i] * E[0] + q[i + 1] * E[1] + q[i + 2] * E[2];
      T.sx += x;
      T.sy += y;
      T.n++;
      if (x < T.x0) T.x0 = x;
      if (x > T.x1) T.x1 = x;
      if (y < T.y0) T.y0 = y;
      if (y > T.y1) T.y1 = y;
    }
  }
  const seg = Float64Array.from(topLines(pos, o.cells || 1500));
  const out = [...tags.values()]
    .filter(T => T.n)
    .map(T => ({ tag: T.tag, hw: T.hw, x: T.sx / T.n, y: T.sy / T.n, x0: T.x0, y0: T.y0, x1: T.x1, y1: T.y1 }));
  return { seg, parts: out };
}
/* the sheets of the lower blocks (a door in building) take the lines through the hook, not through an import of view2d */
uiHooks.axoLines = axoLines;
