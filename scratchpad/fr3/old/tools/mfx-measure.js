// Measuring of the owner's archive models by their geometry (used by tools/gen-mfx.js --measure): the rings of vertices on a plane (the mouth of a bore, the end of a
// thread), the ends of a thread along an axis and the kind of an end — a female thread (the radius of the mouth is the outer radius of the thread G) or a male
// thread (the outer radius of the end ring is it). The numbers are in millimetres, the axes are the axes of the file. No packages.
'use strict';
const fs = require('fs'),
  path = require('path');

/** Vertices of an OBJ file (a folder with model.obj or the file itself). */
function readV(p) {
  if (fs.statSync(p).isDirectory()) p = path.join(p, 'model.obj');
  const V = [];
  for (const l of fs.readFileSync(p, 'utf8').split('\n'))
    if (l.charCodeAt(0) === 118 && l.charCodeAt(1) === 32) V.push(l.trim().split(/\s+/).slice(1, 4).map(Number));
  return V;
}
/** Box of the vertices: { mn, mx }. */
function bbox(V) {
  const mn = [1e9, 1e9, 1e9],
    mx = [-1e9, -1e9, -1e9];
  for (const v of V)
    for (let i = 0; i < 3; i++) {
      if (v[i] < mn[i]) mn[i] = v[i];
      if (v[i] > mx[i]) mx[i] = v[i];
    }
  return { mn, mx };
}
/**
 * Rings of vertices on the planes across the axis a (0 x, 1 y, 2 z): the vertices of one coordinate (0.1 mm) are split into groups by proximity (gap), and a group that is
 * round (its box is nearly square) is a ring: { pos, c (the centre in the two other axes, in the order of the axes), rin, rout, n }.
 */
function rings(V, a, opt = {}) {
  const o = [0, 1, 2].filter(i => i !== a),
    gap = opt.gap || 6,
    minN = opt.minN || 12;
  const m = new Map();
  for (const v of V) {
    const k = Math.round(v[a] * 10) / 10;
    (m.get(k) || m.set(k, []).get(k)).push(v);
  }
  const out = [];
  for (const [k, S] of m) {
    if (S.length < minN) continue;
    const par = S.map((_, i) => i);
    const f = i => {
      while (par[i] !== i) {
        par[i] = par[par[i]];
        i = par[i];
      }
      return i;
    };
    const g = new Map();
    S.forEach((v, i) => {
      const key = Math.floor(v[o[0]] / gap) + ',' + Math.floor(v[o[1]] / gap);
      (g.get(key) || g.set(key, []).get(key)).push(i);
    });
    for (const [key, ids] of g) {
      const [x, y] = key.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const n2 = g.get(x + dx + ',' + (y + dy));
          if (n2)
            for (const i of ids)
              for (const j of n2)
                if (i < j && Math.hypot(S[i][o[0]] - S[j][o[0]], S[i][o[1]] - S[j][o[1]]) <= gap) par[f(i)] = f(j);
        }
    }
    const cl = new Map();
    S.forEach((v, i) => {
      const r = f(i);
      (cl.get(r) || cl.set(r, []).get(r)).push(v);
    });
    for (const C of cl.values()) {
      if (C.length < minN) continue;
      const lo = [1e9, 1e9],
        hi = [-1e9, -1e9];
      for (const v of C)
        for (let t = 0; t < 2; t++) {
          lo[t] = Math.min(lo[t], v[o[t]]);
          hi[t] = Math.max(hi[t], v[o[t]]);
        }
      const w = hi[0] - lo[0],
        h = hi[1] - lo[1];
      if (Math.abs(w - h) > 0.12 * Math.max(w, h) + 0.6) continue;
      const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      const r = C.map(v => Math.hypot(v[o[0]] - c[0], v[o[1]] - c[1]));
      out.push({
        pos: k,
        n: C.length,
        c: c.map(x => Math.round(x * 100) / 100),
        rin: Math.round(Math.min(...r) * 100) / 100,
        rout: Math.round(Math.max(...r) * 100) / 100
      });
    }
  }
  return out.sort((x, y) => x.pos - y.pos);
}
/** Outer radii of the thread G, mm (1/2″ 10.5, 3/4″ 13.2, 1″ 15.5–16.6 …) with the tolerance used to tell them. */
const THR = [
  ['1/2″', 10.7],
  ['3/4″', 13.25],
  ['1″', 15.9],
  ['1 1/4″', 21.2],
  ['1 1/2″', 24.3],
  ['2″', 30.2]
];
/** The thread of a radius r within tol mm, or null. */
function thrOf(r, tol = 0.6) {
  let best = null,
    d = 99;
  for (const [n, v] of THR) {
    const e = Math.abs(v - r);
    if (e < d) {
      d = e;
      best = n;
    }
  }
  return d <= tol ? best : null;
}
/**
 * The kind of an end ring: 'F' (female: the mouth radius rin is a thread radius) with its thread, else 'M' (male: the outer radius rout is) with its thread, else
 * { g: '?', r: rin, ro: rout } (a smooth socket or a pipe: Ø by the mouth).
 */
function endKind(e) {
  const f = thrOf(e.rin, 0.6);
  if (f) return { g: 'F', thr: f };
  const m = thrOf(e.rout, 1.0);
  if (m) return { g: 'M', thr: m };
  return { g: '?', thr: null };
}
/**
 * The openings of a part along the axis a: the outermost pair of rings (round, with a bore) that lie on one axis, and their kinds; null when there is none.
 * Rings of the other features (a cable gland, a drain) that are not on the axis of the first ring are left out.
 */
function ends(V, a, opt = {}) {
  const P = rings(V, a, opt).filter(p => p.rin > 4 || (opt.minr && p.rin > opt.minr));
  for (let i = 0; i < P.length; i++)
    for (let j = P.length - 1; j > i; j--) {
      const lo = P[i],
        hi = P[j];
      if (hi.pos - lo.pos >= 8 && Math.hypot(lo.c[0] - hi.c[0], lo.c[1] - hi.c[1]) <= 2.5)
        return { lo: { ...lo, ...endKind(lo) }, hi: { ...hi, ...endKind(hi) }, len: Math.round((hi.pos - lo.pos) * 100) / 100 };
    }
  return null;
}
module.exports = { readV, bbox, rings, thrOf, endKind, ends, THR };
