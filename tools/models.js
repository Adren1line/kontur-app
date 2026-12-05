// Model library builder: models/src/<section>/<type>/<id>/{model.obj,model.mtl,model.json} → dist/models/<id>.kmb
// and the generated database module src/blocks/catalog/model-db.js (records without geometry, they go into the main file).
// Usage: node tools/models.js [--check] [--out <dir>] [--no-db]   (--check: the database module is up to date, no files written)
// KMB1 format: 'KMB1' | u32 headerLen | JSON header (padded to 4) | blob (per chunk: Int16 xyz × nv, Uint16 idx × 3·nt, each padded
// to 4 bytes); the whole file is gzip-compressed when that is smaller (the loader checks the 1f 8b magic).
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'models', 'src');
const DB = path.join(ROOT, 'src', 'blocks', 'catalog', 'model-db.js');
const STEP = 0.05; // mm per Int16 unit: ±1638 mm
const MAX_BYTES = 600 * 1024;

/** Finds model.json files under models/src: [{ dir, json }]. */
function findModels(root) {
  const out = [];
  const walk = d => {
    if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name === 'model.json') out.push({ dir: d, json: JSON.parse(fs.readFileSync(p, 'utf8')) });
    }
  };
  walk(root);
  return out.sort((a, b) => a.json.id.localeCompare(b.json.id));
}
/** Reads model.mtl: name → { col: [r,g,b] 0..1, op }. */
function readMtl(file) {
  const M = {};
  let cur = null;
  for (const l of readText(file).split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'newmtl') cur = M[a[1]] = { col: [0.8, 0.8, 0.8], op: 1 };
    else if (cur && a[0] === 'Kd') cur.col = [+a[1], +a[2], +a[3]];
    else if (cur && a[0] === 'd') cur.op = +a[1];
  }
  return M;
}
/** Millimetres per unit of model.json «units» ('mm' by default; 'cm', 'm'). */
/** Text of a source file; model.obj may be stored gzipped as model.obj.gz (large libraries). */
function readText(file) {
  if (!fs.existsSync(file) && fs.existsSync(file + '.gz'))
    return zlib.gunzipSync(fs.readFileSync(file + '.gz')).toString('utf8');
  return fs.readFileSync(file, 'utf8');
}
function unitScale(u) {
  const k = { mm: 1, cm: 10, m: 1000, in: 25.4 }[u || 'mm'];
  if (!k) throw new Error('unknown units: ' + u);
  return k;
}
/** Reads model.obj: { V: [[x,y,z]], T: [{ m, v: [i,j,k] }] } (polygons are fanned); scale — multiplier of the coordinates to mm. */
function readObj(file, scale = 1) {
  const V = [],
    T = [];
  let m = '';
  for (const l of readText(file).split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'v') V.push([+a[1] * scale, +a[2] * scale, +a[3] * scale]);
    else if (a[0] === 'usemtl') m = a[1];
    else if (a[0] === 'f') {
      const ix = a.slice(1).map(s => {
        const i = parseInt(s.split('/')[0], 10);
        return i < 0 ? V.length + i : i - 1;
      });
      for (let k = 1; k + 1 < ix.length; k++) T.push({ m, v: [ix[0], ix[k], ix[k + 1]] });
    }
  }
  return { V, T };
}
const inBox = (c, b) => c[0] >= b[0] && c[0] <= b[1] && c[1] >= b[2] && c[1] <= b[3] && c[2] >= b[4] && c[2] <= b[5];
/** Connected components of the triangles of one material (welded by 0.05 mm), sorted by vertex count desc: tri index → component. */
function components(obj, mat) {
  const key = v => v.map(x => Math.round(x / STEP)).join();
  const id = new Map(),
    par = [];
  const vid = i => {
    const k = key(obj.V[i]);
    if (!id.has(k)) {
      id.set(k, par.length);
      par.push(par.length);
    }
    return id.get(k);
  };
  const find = x => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  const tw = new Map();
  obj.T.forEach((t, i) => {
    if (t.m !== mat) return;
    const w = t.v.map(vid);
    tw.set(i, w);
    for (const q of w) par[find(q)] = find(w[0]);
  });
  const g = new Map();
  for (const [i, w] of tw) {
    const r = find(w[0]);
    if (!g.has(r)) g.set(r, { tris: [], verts: new Set(), lo: [1e9, 1e9, 1e9] });
    const c = g.get(r);
    c.tris.push(i);
    for (const q of w) c.verts.add(q);
    for (const vi of obj.T[i].v) for (let k = 0; k < 3; k++) c.lo[k] = Math.min(c.lo[k], obj.V[vi][k]);
  }
  const L = [...g.values()].sort(
    (a, b) => b.verts.size - a.verts.size || a.lo[0] - b.lo[0] || a.lo[1] - b.lo[1] || a.lo[2] - b.lo[2]
  );
  const out = new Map();
  L.forEach((c, k) => c.tris.forEach(i => out.set(i, k)));
  return out;
}
/** Clips a polygon to z >= zc (Sutherland–Hodgman); returns the fan triangles. */
function clipZ(p, zc) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    const ia = a[2] >= zc,
      ib = b[2] >= zc;
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (zc - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zc]);
    }
  }
  const r = [];
  for (let k = 1; k + 1 < out.length; k++) r.push([out[0], out[k], out[k + 1]]);
  return r;
}
/** Clips a polygon to z <= zc (the mirror of clipZ); returns the fan triangles. */
function clipZMax(p, zc) {
  return clipZ(
    p.map(v => [v[0], v[1], -v[2]]),
    -zc
  ).map(t => t.map(v => [v[0], v[1], -v[2]]));
}
/**
 * The telescopic legs of an installation (model.json «legs»), converted to the axes of Контур: the foot part stands on the base,
 * the leg part rides with the frame, the sliding tube has the section «tubes» (rectangles of the axis z, rounded by r); the
 * foot is cut at z = split of the foot part, so the tube of the foot enters the frame by overlap = split − frameBot.
 */
function legsOut(J, conv, chunks) {
  const L = J.legs;
  const fp = (J.parts || []).find(p => p.id === L.foot && p.split && p.split.upper === L.leg);
  if (!fp) throw new Error(`${J.id}: legs.foot "${L.foot}" has no split into legs.leg "${L.leg}"`);
  if ((J.axes || ['x', 'y', 'z'])[2] !== 'z') throw new Error(`${J.id}: legs need the z axis of the model to stay up`);
  const tubes = (L.tubes || []).map(t => {
    const A = conv([t.x[0], t.y[0], 0]),
      B = conv([t.x[1], t.y[1], 0]);
    return {
      x: [Math.min(A[0], B[0]), Math.max(A[0], B[0])].map(r1),
      y: [Math.min(A[1], B[1]), Math.max(A[1], B[1])].map(r1),
      r: t.r || 0
    };
  });
  // the section of a tube is checked against the geometry of the upper part of the leg
  for (const t of tubes) {
    const lo = [1e9, 1e9],
      hi = [-1e9, -1e9];
    for (const c of chunks.filter(c => c.part === L.leg))
      for (const v of c.V) {
        const x = v[0] * STEP,
          y = v[1] * STEP;
        if (x < t.x[0] - 6 || x > t.x[1] + 6 || y < t.y[0] - 6 || y > t.y[1] + 6) continue;
        lo[0] = Math.min(lo[0], x);
        hi[0] = Math.max(hi[0], x);
        lo[1] = Math.min(lo[1], y);
        hi[1] = Math.max(hi[1], y);
      }
    if (
      Math.abs(lo[0] - t.x[0]) > 0.6 ||
      Math.abs(hi[0] - t.x[1]) > 0.6 ||
      Math.abs(lo[1] - t.y[0]) > 0.6 ||
      Math.abs(hi[1] - t.y[1]) > 0.6
    )
      throw new Error(`${J.id}: the tube section ${JSON.stringify(t)} does not match the geometry of "${L.leg}"`);
  }
  return {
    travel: L.travel,
    sole: L.sole,
    frameBot: L.frameBot,
    foot: L.foot,
    leg: L.leg,
    footTop: fp.split.z,
    overlap: fp.split.z - L.frameBot,
    tubes
  };
}
/**
 * The buried part of a model (model.json «embed»: { part }): the box of that part in the axes of Контур, from the face plane of the
 * wall (y = 0) into the wall: { part, box: [x0, y0, z0, x1, y1, z1], depth } — the database record carries it, so the niche of the
 * item is known without the geometry.
 */
function embedOut(J, pbox) {
  const b = pbox[J.embed.part];
  if (!b) throw new Error(`${J.id}: embed.part "${J.embed.part}" is not built`);
  return { part: J.embed.part, box: b.map(r1), depth: r1(-b[1]) };
}
/**
 * Section part («profile»): keeps the cap at the near end of the axis as the section and drops the rest of the extrusion
 * (the generator extrudes any length). Writes the cap triangles through emit() and returns the section record: the length,
 * the size, the area and inertia of the section and its boundary loops (indices into the single chunk of the part; outer
 * loops counter-clockwise, holes clockwise in the plane of the section).
 */
function profileOut(pid, pr, st, emit, chunks) {
  const ai = 'xyz'.indexOf((pr.def.profile.axis || 'z').replace('-', ''));
  const ui = (ai + 1) % 3,
    vi = (ai + 2) % 3;
  let lo = 1e9,
    hi = -1e9;
  for (const t of pr.T) for (const p of t.P) ((lo = Math.min(lo, p[ai])), (hi = Math.max(hi, p[ai])));
  const caps = pr.T.filter(t => t.P.every(p => Math.abs(p[ai] - lo) < 0.01));
  st.profileSide = (st.profileSide || 0) + pr.T.length - caps.length;
  if (!caps.length)
    throw new Error(`${pid}: no cap triangles in the plane of the section (axis ${pr.def.profile.axis})`);
  for (const t of caps) emit(pid, t.m, [t.P], true);
  const cs = [...chunks.values()].filter(c => c.part === pid && c.I.length);
  if (cs.length !== 1) throw new Error(`${pid}: the section must be of one material (chunks: ${cs.length})`);
  const ch = cs[0];
  const U = ch.V.map(v => [v[ui] * STEP, v[vi] * STEP]);
  // boundary: directed edges whose opposite is absent
  const E = new Set(),
    B = [];
  for (let t = 0; t < ch.I.length; t += 3)
    for (let k = 0; k < 3; k++) E.add(ch.I[t + k] + '>' + ch.I[t + ((k + 1) % 3)]);
  for (const e of E) {
    const [a, b] = e.split('>').map(Number);
    if (!E.has(b + '>' + a)) B.push([a, b]);
  }
  const out = new Map();
  for (const [a, b] of B) (out.get(a) || out.set(a, []).get(a)).push(b);
  const loops = [];
  for (const [a0, b0] of B) {
    if (!out.get(a0).includes(b0)) continue;
    const L = [a0];
    let cur = a0,
      nx = b0;
    for (;;) {
      out.get(cur).splice(out.get(cur).indexOf(nx), 1);
      if (nx === a0) break;
      L.push(nx);
      cur = nx;
      nx = (out.get(cur) || [])[0];
      if (nx === undefined) throw new Error(`${pid}: the boundary of the section is not closed`);
    }
    loops.push(L);
  }
  const area = L =>
    L.reduce((s, i, k) => s + (U[i][0] * U[L[(k + 1) % L.length]][1] - U[L[(k + 1) % L.length]][0] * U[i][1]), 0) / 2;
  const inside = (pt, L) => {
    let c = false;
    for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
      const a = U[L[i]],
        b = U[L[j]];
      if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const fixed = loops.map((L, i) => {
    const depth = loops.filter((M, j) => j !== i && inside(U[L[0]], M)).length;
    const a = area(L);
    return (depth % 2 === 0) === a > 0 ? L : [...L].reverse();
  });
  // area and inertia about the centroid (triangles of the cap)
  let A = 0,
    Su = 0,
    Sv = 0,
    Suu = 0,
    Svv = 0;
  for (let t = 0; t < ch.I.length; t += 3) {
    const [p, q, r] = [ch.I[t], ch.I[t + 1], ch.I[t + 2]].map(i => U[i]);
    const a = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
    A += a;
    Su += (a * (p[0] + q[0] + r[0])) / 3;
    Sv += (a * (p[1] + q[1] + r[1])) / 3;
    Suu += (a / 6) * (p[0] ** 2 + q[0] ** 2 + r[0] ** 2 + p[0] * q[0] + q[0] * r[0] + p[0] * r[0]);
    Svv += (a / 6) * (p[1] ** 2 + q[1] ** 2 + r[1] ** 2 + p[1] * q[1] + q[1] * r[1] + p[1] * r[1]);
  }
  const cu = Su / A,
    cv = Sv / A;
  const us = U.map(p => p[0]),
    vs = U.map(p => p[1]);
  return {
    part: pid,
    axis: 'xyz'[ai],
    len: r1(hi - lo),
    w: r1(Math.max(...us) - Math.min(...us)),
    h: r1(Math.max(...vs) - Math.min(...vs)),
    cu: r1(cu),
    cv: r1(cv),
    A: r1(A),
    Iu: r1(Svv - A * cv * cv), // about the u axis through the centroid, mm⁴ (∫ v² dA)
    Iv: r1(Suu - A * cu * cu), // about the v axis through the centroid, mm⁴ (∫ u² dA)
    loops: fixed
  };
}
/** Builds one model: returns { kmb: Buffer (raw), header, rec } (rec — the database record without geometry). */
function buildModel(dir, J) {
  const obj = readObj(path.join(dir, 'model.obj'), unitScale(J.units)),
    mtl = readMtl(path.join(dir, 'model.mtl'));
  const ax = J.axes || ['x', 'y', 'z'];
  const axf = ax.map(s => ({ i: 'xyz'.indexOf(s.replace('-', '')), s: s[0] === '-' ? -1 : 1 }));
  const det = axf.reduce((d, a) => d * a.s, 1) * perm(axf.map(a => a.i));
  // origin: the point of the file (mm, axes of the file, after the units) that becomes (0, 0, 0) of Контур; directions ignore it
  const org = J.origin || [0, 0, 0];
  const conv = p => axf.map(a => (p[a.i] - org[a.i]) * a.s);
  const convDir = p => axf.map(a => p[a.i] * a.s);
  const parts = J.parts || [];
  const comp = {};
  for (const p of parts)
    if (p.select && p.select.comp !== undefined && !comp[p.select.mat])
      comp[p.select.mat] = components(obj, p.select.mat);
  const skip = new Set(J.skipMats || []);
  const st = { trisIn: obj.T.length, skipped: 0, degenerate: 0, duplicate: 0, clipped: 0, dropped: 0 };
  const chunks = new Map(); // part|mat → { pos: Map(vertex key → idx), V: [], I: [], seen: Set }
  const prof = {}; // part id → { def, T: [{ m, P }] } — triangles of the section parts (already in the axes of Контур)
  const q = v => v.map(x => Math.round(x / STEP));
  /** Adds triangles of a part and material to its chunk (quantised, welded, without degenerate and duplicate ones). */
  function emit(pid, mat, tris, conved) {
    if (!tris.length) return;
    const k = pid + '|' + mat;
    if (!chunks.has(k)) chunks.set(k, { part: pid, mat, id: new Map(), V: [], I: [], seen: new Set() });
    const ch = chunks.get(k);
    for (const tr of tris) {
      const Q = tr.map(p => q(conved ? p : conv(p)));
      if (det < 0) Q.reverse();
      const ix = Q.map(v => {
        const kk = v.join();
        if (!ch.id.has(kk)) {
          ch.id.set(kk, ch.V.length);
          ch.V.push(v);
        }
        return ch.id.get(kk);
      });
      if (ix[0] === ix[1] || ix[1] === ix[2] || ix[0] === ix[2]) {
        st.degenerate++;
        continue;
      }
      const [a, b, d] = Q.map(v => v.map(x => x * STEP));
      const cr = [
        (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]),
        (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]),
        (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
      ];
      if (Math.hypot(...cr) < 1e-4) {
        st.degenerate++;
        continue;
      }
      const sk = [...ix].sort((x, y) => x - y).join();
      if (ch.seen.has(sk)) {
        st.duplicate++;
        continue;
      }
      ch.seen.add(sk);
      ch.I.push(...ix);
    }
  }
  obj.T.forEach((t, ti) => {
    if (skip.has(t.m)) return void st.skipped++;
    const P = t.v.map(i => obj.V[i]);
    const c = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3);
    let part = 'body',
      pdef = null;
    for (const p of parts) {
      const s = p.select || {};
      const ms = [].concat(s.mat || []);
      if (ms.length && !ms.includes(t.m)) continue;
      if (s.comp !== undefined && ![].concat(s.comp).includes(comp[s.mat].get(ti))) continue;
      if (s.box) {
        const bs = Array.isArray(s.box[0]) ? s.box : [s.box];
        if (!bs.some(b => inBox(c, b))) continue;
      }
      part = p.id;
      pdef = p;
      break;
    }
    if (pdef && pdef.drop) return void st.dropped++; // a part marked drop is not built (e.g. a piece of the wall in the model)
    if (pdef && pdef.profile) {
      // a section part: only the cross-section is taken from the model (the cap in the plane perpendicular to the axis)
      (prof[pdef.id] = prof[pdef.id] || { def: pdef, T: [] }).T.push({ m: t.m, P: P.map(conv) });
      return;
    }
    // pieces: [part id, triangles]; clipZ keeps the part above a plane, split cuts it into the lower part and the upper one
    let pieces = [[part, [P]]];
    if (pdef && pdef.split) {
      st.clipped++;
      pieces = [
        [part, clipZMax(P, pdef.split.z)],
        [pdef.split.upper, clipZ(P, pdef.split.z)]
      ];
    } else if (pdef && pdef.clipZ !== undefined) {
      if (P.every(p => p[2] >= pdef.clipZ)) pieces = [[part, [P]]];
      else if (P.every(p => p[2] <= pdef.clipZ)) pieces = [];
      else {
        pieces = [[part, clipZ(P, pdef.clipZ)]];
        st.clipped++;
      }
    }
    for (const [pid, tris] of pieces) emit(pid, t.m, tris, false);
  });
  // section parts: the cap at the near end of the axis becomes the section (triangles + boundary loops), the rest is dropped
  const profOut = {};
  for (const [pid, pr] of Object.entries(prof)) profOut[pid] = profileOut(pid, pr, st, emit, chunks);
  // write the blob
  const order = parts
    .flatMap(p => [p.id, p.split ? p.split.upper : null])
    .filter(Boolean)
    .concat('body');
  const list = [...chunks.values()]
    .filter(c => c.I.length)
    .sort(
      (a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.mat.localeCompare(b.mat, 'en', { numeric: true })
    );
  const bufs = [];
  let off = 0;
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  const hp = {},
    pbox = {}; // bounding box of every part (mm, axes of Контур)
  for (const c of list) {
    if (c.V.length > 65535) throw new Error(`${J.id}: chunk ${c.part}|${c.mat} has more than 65535 vertices`);
    const mt = mtl[c.mat] || { col: [0.8, 0.8, 0.8], op: 1 };
    const mo = (J.materials || {})[c.mat] || {};
    const pd = parts.find(p => p.id === c.part) || {};
    const col = pd.col || mo.col ? hex(pd.col || mo.col) : mt.col.map(x => Math.round(x * 1000) / 1000);
    const vb = Buffer.alloc(pad4(c.V.length * 6)),
      ib = Buffer.alloc(pad4(c.I.length * 2));
    c.V.forEach((v, i) => {
      for (let k = 0; k < 3; k++) {
        vb.writeInt16LE(v[k], i * 6 + k * 2);
        lo[k] = Math.min(lo[k], v[k] * STEP);
        hi[k] = Math.max(hi[k], v[k] * STEP);
        const b = (pbox[c.part] = pbox[c.part] || [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
        b[k] = Math.min(b[k], v[k] * STEP);
        b[k + 3] = Math.max(b[k + 3], v[k] * STEP);
      }
    });
    c.I.forEach((x, i) => ib.writeUInt16LE(x, i * 2));
    const rec = {
      mat: c.mat,
      col,
      op: mt.op,
      tag: pd.tag || mo.tag || c.mat,
      nv: c.V.length,
      nt: c.I.length / 3,
      o: off
    };
    off += vb.length + ib.length;
    bufs.push(vb, ib);
    (hp[c.part] = hp[c.part] || []).push(rec);
  }
  const ports = (J.ports || []).map(p => ({ ...p, p: conv(p.p).map(r1), dir: convDir(p.dir || [0, 0, 0]) }));
  const legs = J.legs ? legsOut(J, conv, list) : undefined;
  const tris = list.reduce((s, c) => s + c.I.length / 3, 0);
  const profile = Object.values(profOut)[0]; // the section of a profile model (one per model)
  if (profile) hi['xyz'.indexOf(profile.axis)] = lo['xyz'.indexOf(profile.axis)] + profile.len; // the model is the whole length
  const bbox = [...lo.map(r1), ...hi.map(r1)];
  const header = {
    id: J.id,
    step: STEP,
    bbox,
    tris,
    stat: st,
    ports,
    legs,
    profile,
    parts: Object.keys(hp).map(id => ({ id, box: pbox[id].map(r1), chunks: hp[id] }))
  };
  let hj = Buffer.from(JSON.stringify(header), 'utf8');
  hj = Buffer.concat([hj, Buffer.alloc(pad4(hj.length) - hj.length, 0x20)]);
  const hd = Buffer.alloc(8);
  hd.write('KMB1', 0, 'latin1');
  hd.writeUInt32LE(hj.length, 4);
  const kmb = Buffer.concat([hd, hj, ...bufs]);
  const rec = {
    id: J.id,
    section: J.section,
    type: J.type,
    brand: J.brand,
    series: J.series || '',
    art: J.art || '',
    name: J.name,
    def: !!J.default,
    file: J.id + '.kmb',
    bbox,
    tris,
    parts: header.parts.map(p => p.id),
    legs,
    profile: profile ? { ...profile, loops: undefined } : undefined,
    embed: J.embed ? embedOut(J, pbox) : undefined,
    meta: J.meta, // free data of the type card (model.json «meta»): the generator of the item reads it, the baker only passes it on
    ports: ports.map(p => ({
      id: p.id,
      s: p.s,
      d: p.d,
      p: p.p,
      dir: p.dir,
      align: !!p.align,
      mirrorX: !!p.mirrorX,
      n: p.n,
      // the wire window of a DIN device (tools/din-terminals.js): box across x / along y, depth of the pit, pole index
      ...(p.size ? { size: p.size, depth: p.depth, pole: p.pole } : {})
    }))
  };
  return { kmb, header, rec };
}
const pad4 = n => (n + 3) & ~3;
const r1 = x => Math.round(x * 100) / 100;
const hex = h => [1, 3, 5].map(i => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 1000) / 1000);
/** Sign of a permutation of 0..2. */
function perm(p) {
  let s = 1;
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (p[i] > p[j]) s = -s;
  return s;
}
/** Source of the generated database module. */
function dbSource(recs) {
  return `/**
 * blocks/catalog/model-db
 *
 * Database of the manufacturer models (records without geometry: section › type › brand › model › article); generated by
 * tools/models.js from models/src (model.json of each model) — do not edit by hand. The geometry lives in the separate files
 * dist/models/<id>.kmb (blocks/catalog/model-lib.js loads them on first use).
 */
/** @type {Array<{id:string,section:string,type:string,brand:string,series:string,art:string,name:string,def:boolean,file:string,bbox:number[],tris:number,parts:string[],legs?:object,profile?:object,embed?:{part:string,box:number[],depth:number},meta?:object,ports:object[]}>} */
export const LIBMODELS = ${JSON.stringify(recs, null, 2)};
`;
}
/** Entry point: builds every model; returns { models: [{ id, file: Buffer, raw: number }], db }. */
function buildAll(root = SRC) {
  const out = [],
    recs = [];
  for (const { dir, json } of findModels(root)) {
    const m = buildModel(dir, json);
    const gz = zlib.gzipSync(m.kmb, { level: 9 });
    const file = gz.length < m.kmb.length ? gz : m.kmb;
    if (file.length > MAX_BYTES) throw new Error(`${json.id}: ${file.length} bytes > ${MAX_BYTES}`);
    out.push({ id: json.id, file, raw: m.kmb.length, rawBuf: m.kmb, header: m.header });
    recs.push(m.rec);
  }
  return { models: out, db: dbSource(recs) };
}
async function main() {
  const args = process.argv.slice(2);
  const { models, db } = buildAll();
  let dbText = db;
  try {
    const prettier = require('prettier');
    const cfg = (await prettier.resolveConfig(DB)) || {};
    dbText = await prettier.format(db, { ...cfg, filepath: DB });
  } catch (e) {
    /* prettier is optional: --check then compares unformatted text */
  }
  if (args.includes('--check')) {
    const cur = fs.existsSync(DB) ? fs.readFileSync(DB, 'utf8') : '';
    if (cur !== dbText) {
      console.error('src/blocks/catalog/model-db.js is out of date: run node tools/models.js');
      process.exit(1);
    }
    console.log('models: database is up to date,', models.length, 'model(s)');
    return;
  }
  const oi = args.indexOf('--out');
  const outDir = oi >= 0 ? args[oi + 1] : path.join(ROOT, 'dist', 'models');
  fs.mkdirSync(outDir, { recursive: true });
  for (const m of models) {
    fs.writeFileSync(path.join(outDir, m.id + '.kmb'), m.file);
    // base64 copy for hosts that serve only text types (artifact pages)
    fs.writeFileSync(path.join(outDir, m.id + '.kmb.txt'), Buffer.from(m.file).toString('base64'));
    console.log(
      `dist/models/${m.id}.kmb`,
      Math.round(m.file.length / 1024),
      'KB (raw',
      Math.round(m.raw / 1024),
      'KB,',
      m.header.tris,
      'tris)'
    );
  }
  if (!args.includes('--no-db') && fs.readFileSync(DB, 'utf8') !== dbText) fs.writeFileSync(DB, dbText);
}
if (require.main === module) main().catch(e => (console.error(e), process.exit(1)));
module.exports = { buildAll, buildModel, findModels, dbSource };
