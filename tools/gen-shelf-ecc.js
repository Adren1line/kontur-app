// Eccentric shelf supports for the furniture constructor: models/src/furniture/shelfsup/<id>/ (type `shelfsup`), task fe5.
// Four models are built from the table of sizes below (procedurally; the sizes are from the owner's drawings of 2026-12-07,
// what the drawings do not say is marked «оценка по виду» — it is read off the picture, not a catalogue number):
//   view A — a plastic housing with the eccentric (Ø20 × 12,5, a D-shaped rim 22 × 20 × 1) and a short pin 20 mm (thread 11, Ø6,3);
//   view B — an eccentric Ø15 × 12 (zinc, cross + arrow, a side slot that grips the head) and a long rod 44 mm (body 30, thread Ø6,1 × 11).
// Usage:
//   node tools/gen-shelf-ecc.js            write model.obj.gz, model.mtl, model.json of the four models
//   node tools/gen-shelf-ecc.js --check    only compare (and check that every solid is a closed surface); exit 1 when out of date
// Frames (mm). Shelf models (`housing`, `cam`): the origin is the centre of the hole in the face of the shelf (the plane the rim lies on),
//   +Z is the outward normal of that face (the body is at Z < 0), +X goes from the edge of the shelf to the interior (the edge is at X = −edge,
//   the pin comes from −X), Y across. Pin models (`pin`, `rod`): the origin is on the axis in the plane of the side panel, +X goes OUT of the
//   panel to the cam (the thread is at X < 0, in the panel), Y / Z across. Ports: `seat` (hole axis / panel face), `pin` (axis of the pin in the shelf).
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'furniture', 'shelfsup');
const TAU = Math.PI * 2;

/** The table of sizes, mm. Source of each number — in the comment. */
const SZ = {
  A: {
    // drawing 1 (housing) + 6 (drilling), owner
    D: 20, // outer diameter of the housing (ribs)
    H: 12.5, // depth of the body under the rim
    rim: 1, // thickness of the rim
    rimLen: 20, // rim along the pin
    rimW: 22, // rim across
    axisOuter: 8, // axis of the pin from the OUTER face of the rim → 7 from the face of the shelf
    edge: 9.5, // axis of the hole from the edge of the shelf (+0.5)
    thick: [16], // shelf thickness of the drawing
    core: [6.4, 9.0], // inner / outer radius of the wall (оценка по виду)
    rib: [9.0, 10.0, 1.0, 2.0], // ribs: r0, r1, height, pitch (оценка по виду: 5 slabs)
    win: 4.0, // half width of the window for the pin (оценка по виду: 8 of 19)
    camR: 6.0, // eccentric Ø12 (the «Ø12» of drawing 6)
    camSlot: 3.6 // half height of the groove that grips the head (оценка по виду)
  },
  pinA: {
    // drawing 7, owner: length 20, thread 11, Ø6,3
    L: 20, thread: 11, major: 6.3, root: 4.9, pitch: 2.2, collarR: 3.55, collarT: 2.2, neckR: 1.6, headR: 2.95, headFrom: 17.2
  },
  B: {
    // drawing 2 (rod 44, eccentric Ø15 × 12) + 3 (drilling), owner
    D: 15, H: 12, axis: 7.5, edge: 34, thick: [12, 16], channel: [7, 8], pinHole: 5, pinDepth: [10, 12], camSlot: 3.6, cavR: 4.2
  },
  rod: {
    L: 44, body: 30, thread: 11, bodyD: 7.5, major: 6.1, root: 4.7, pitch: 2.6, neckD: 4.4, headD: 7, headT: 3, collarD: 8, collarT: 1
  }
};

/* ---------- triangles ---------- */
const pt = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nSeg = (a0, a1, n = 40) => Math.max(3, Math.ceil((n * Math.abs(a1 - a0)) / TAU));
/** Surface of revolution of the chain [[r, z]…] about Z from angle a0 to a1 (triangles, orientation not fixed). */
function lathe(chain, a0 = 0, a1 = TAU, n = 40, extra = []) {
  const T = [],
    m = nSeg(a0, a1, n);
  let AN = [];
  for (let k = 0; k <= m; k++) AN.push(a0 + ((a1 - a0) * k) / m);
  if (a1 - a0 >= TAU - 1e-9)
    AN = [...new Set([...AN.slice(0, m).map(a => +a.toFixed(9)), ...extra.map(e => +((((e % TAU) + TAU) % TAU).toFixed(9)))])]
      .sort((u, v) => u - v)
      .concat([TAU]);
  for (let k = 0; k + 1 < AN.length; k++) {
    const t0 = AN[k],
      t1 = AN[k + 1];
    for (let i = 0; i + 1 < chain.length; i++) {
      const [r0, z0] = chain[i],
        [r1, z1] = chain[i + 1];
      const p00 = pt(r0, z0, t0),
        p01 = pt(r0, z0, t1),
        p10 = pt(r1, z1, t0),
        p11 = pt(r1, z1, t1);
      if (r0 > 1e-9 || r1 > 1e-9) {
        if (r0 > 1e-9) T.push([p00, p01, r1 > 1e-9 ? p11 : p10]);
        if (r1 > 1e-9) T.push([p00, r0 > 1e-9 ? p11 : p01, p10]);
      }
    }
  }
  return T;
}
/** Annular sector solid r0..r1, z0..z1, angles a0..a1 (full circle when a1 − a0 = 2π); a0 = 0 radius gives a disc. */
function sector(r0, r1, z0, z1, a0 = 0, a1 = TAU, n = 40) {
  const T = lathe(
    [
      [r0, z0],
      [r1, z0],
      [r1, z1],
      [r0, z1],
      [r0, z0]
    ],
    a0,
    a1,
    n
  );
  if (a1 - a0 < TAU - 1e-9)
    for (const a of [a0, a1]) {
      const A = pt(r0, z0, a),
        B = pt(r1, z0, a),
        C = pt(r1, z1, a),
        D = pt(r0, z1, a);
      if (r0 > 1e-9) T.push([A, B, C], [A, C, D]);
      else T.push([B, C, D].map(p => p), [A, B, C].slice(0, 0).length ? [A, B, C] : [B, C, D]);
    }
  return T;
}
/** Ear clipping of a simple polygon [[x, y]…] (counter-clockwise): triangles as index triples. */
function earClip(P) {
  const idx = P.map((_, i) => i),
    out = [];
  const area = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  const inTri = (p, a, b, c) => {
    const s = (u, v) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]);
    return s(P[a], P[b]) > -1e-9 && s(P[b], P[c]) > -1e-9 && s(P[c], P[a]) > -1e-9;
  };
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length],
        b = idx[i],
        c = idx[(i + 1) % idx.length];
      if (area(a, b, c) <= 1e-9) continue;
      if (idx.some(j => j !== a && j !== b && j !== c && inTri(P[j], a, b, c))) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) throw new Error('earClip: the polygon is not simple');
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}
/** Prism over the polygon [[x, y]…] (counter-clockwise) from z0 to z1. */
function prism(P, z0, z1) {
  const T = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    T.push([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]], [[a[0], a[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]);
  }
  for (const [i, j, k] of earClip(P)) {
    T.push([[P[i][0], P[i][1], z1], [P[j][0], P[j][1], z1], [P[k][0], P[k][1], z1]]);
    T.push([[P[i][0], P[i][1], z0], [P[k][0], P[k][1], z0], [P[j][0], P[j][1], z0]]);
  }
  return T;
}
/** The cross-shaped outline (counter-clockwise), arms of length L and half width w. */
const plus = (L, w) => [
  [L, -w], [L, w], [w, w], [w, L], [-w, L], [-w, w], [-L, w], [-L, -w], [-w, -w], [-w, -L], [w, -L], [w, -w]
];
/** Strip between two star-shaped closed loops of 3D points about the Z axis (merged by angle). */
function strip(A, B) {
  const ang = p => Math.atan2(p[1], p[0]);
  const prep = L => {
    const s = L.map(p => ({ p, a: ang(p) })).sort((u, v) => u.a - v.a);
    return { P: s.map(o => o.p), a: [...s.map(o => o.a), s[0].a + TAU] };
  };
  const a = prep(A),
    b = prep(B),
    T = [];
  let i = 0,
    j = 0;
  const na = a.P.length,
    nb = b.P.length;
  while (i < na || j < nb) {
    const nA = i < na ? a.a[i + 1] : Infinity,
      nB = j < nb ? b.a[j + 1] : Infinity;
    if (nA <= nB) (T.push([a.P[i % na], b.P[j % nb], a.P[(i + 1) % na]]), i++);
    else (T.push([a.P[i % na], b.P[j % nb], b.P[(j + 1) % nb]]), j++);
  }
  return T;
}
/** Circle of radius r at height z with the vertices at the angles of `extra` among n evenly spread ones. */
function circle(r, z, n, extra = []) {
  const set = new Set();
  for (let k = 0; k < n; k++) set.add(+(((k * TAU) / n) % TAU).toFixed(9));
  for (const e of extra) set.add(+((((e % TAU) + TAU) % TAU).toFixed(9)));
  return [...set].sort((u, v) => u - v).map(a => pt(r, z, a));
}
/** Flat disc of radius R at z, optionally with a cross-shaped pocket { L, w, d } going to z + d (d signed). */
function disc(R, z, n = 40, cr = null, extra = []) {
  const T = [];
  if (!cr) {
    const C = circle(R, z, n, extra);
    for (let i = 0; i < C.length; i++) T.push([[0, 0, z], C[i], C[(i + 1) % C.length]]);
    return T;
  }
  const X = plus(cr.L, cr.w),
    A = X.map(p => [p[0], p[1], z]);
  const C = circle(R, z, n, A.map(p => Math.atan2(p[1], p[0])));
  T.push(...strip(C, A));
  const F = X.map(p => [p[0], p[1], z + cr.d]);
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length;
    T.push([A[i], F[i], F[j]], [A[i], F[j], A[j]]);
    T.push([[0, 0, z + cr.d], F[i], F[j]]);
  }
  return T;
}
/** Solid cylinder / disc of radius R from z0 to z1 with an optional cross pocket in the top face. */
function cyl(R, z0, z1, cr = null, n = 40) {
  const ex = cr ? plus(cr.L, cr.w).map(p => Math.atan2(p[1], p[0])) : [];
  return [
    ...lathe([[R, z0], [R, z1]], 0, TAU, n, ex),
    ...disc(R, z1, n, cr ? { ...cr, d: -Math.abs(cr.d) } : null),
    ...disc(R, z0, n, null, ex)
  ];
}
/** Helical ridge of a thread: a triangular section swept along the helix about Z from z0 for `len` mm; the ends taper to nothing. */
function thread(rRoot, rOut, pitch, z0, len) {
  const turns = (len - pitch * 0.9) / pitch,
    m = Math.round(turns * 28),
    b = pitch * 0.72;
  const S = [];
  for (let k = 0; k <= m; k++) {
    const u = k / m,
      th = turns * TAU * u,
      zc = z0 + pitch * 0.45 + turns * pitch * u,
      t = Math.min(1, u * turns * 2, (1 - u) * turns * 2),
      h = (rOut - rRoot) * (t * t * (3 - 2 * t));
    S.push([pt(rRoot - 0.12, zc - b / 2, th), pt(rRoot + h, zc, th), pt(rRoot - 0.12, zc + b / 2, th)]);
  }
  const T = [];
  for (let k = 0; k < m; k++)
    for (let e = 0; e < 3; e++) {
      const a = S[k][e],
        c = S[k][(e + 1) % 3],
        a2 = S[k + 1][e],
        c2 = S[k + 1][(e + 1) % 3];
      T.push([a, c, c2], [a, c2, a2]);
    }
  T.push([S[0][0], S[0][2], S[0][1]], [S[m][0], S[m][1], S[m][2]]);
  return T;
}

/* ---------- solids: welding, closedness, orientation ---------- */
/** Welds the triangles of ONE solid, makes the orientation consistent and outward; returns { T, open } (open — edges not shared by exactly two triangles). */
function solid(tris) {
  const key = p => p.map(x => Math.round(x * 2000)).join(','); // 0,0005 mm
  const ids = new Map(),
    V = [];
  const id = p => {
    const k = key(p);
    if (!ids.has(k)) (ids.set(k, V.length), V.push(p));
    return ids.get(k);
  };
  let F = tris.map(t => t.map(id)).filter(f => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
  F = F.filter(f => {
    const n = cross(sub(V[f[1]], V[f[0]]), sub(V[f[2]], V[f[0]]));
    return Math.hypot(...n) > 1e-8;
  });
  const E = new Map();
  F.forEach((f, i) =>
    [0, 1, 2].forEach(k => {
      const a = f[k],
        b = f[(k + 1) % 3],
        key2 = a < b ? a + '_' + b : b + '_' + a;
      if (!E.has(key2)) E.set(key2, []);
      E.get(key2).push(i);
    })
  );
  let open = 0;
  for (const l of E.values()) if (l.length !== 2) open++;
  const flip = new Array(F.length).fill(null);
  const dirOf = (i, a, b) => {
    const f = F[i];
    for (let k = 0; k < 3; k++) if (f[k] === a && f[(k + 1) % 3] === b) return 1;
    return -1;
  };
  for (let s = 0; s < F.length; s++) {
    if (flip[s] !== null) continue;
    flip[s] = false;
    const st = [s];
    while (st.length) {
      const i = st.pop(),
        f = F[i];
      for (let k = 0; k < 3; k++) {
        const a = f[k],
          b = f[(k + 1) % 3],
          l = E.get(a < b ? a + '_' + b : b + '_' + a);
        if (l.length !== 2) continue;
        const j = l[0] === i ? l[1] : l[0];
        if (flip[j] !== null) continue;
        // the neighbour must run the shared edge the other way round (after flips)
        const di = flip[i] ? -dirOf(i, a, b) : dirOf(i, a, b),
          dj = dirOf(j, a, b);
        flip[j] = di === dj; // same direction → flip
        st.push(j);
      }
    }
  }
  let vol = 0;
  const G = F.map((f, i) => (flip[i] ? [f[0], f[2], f[1]] : f));
  for (const f of G) {
    const [a, b, c] = f.map(i => V[i]);
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  const H = vol < 0 ? G.map(f => [f[0], f[2], f[1]]) : G;
  return { T: H.map(f => f.map(i => V[i])), open };
}

/* ---------- the parts ---------- */
/** The cam (eccentric) about Z: a disc with a groove on the side (toward −X) that grips the head of the pin, a cross and an arrow on the top face. */
function cam(R, z0, z1, axisZ, slotH, cavR, cross) {
  const sl = Math.asin(Math.min(0.95, slotH / R)) * 1.0; // half angle of the opening on the rim
  const a0 = Math.PI + sl,
    a1 = Math.PI - sl + TAU;
  const S = [];
  S.push(cyl(R, axisZ + slotH, z1, cross)); // above the groove: whole disc, cross pocket
  S.push(sector(cavR, R, axisZ - slotH, axisZ + slotH, a0, a1)); // wall of the groove chamber, open to −X
  S.push(cyl(R, z0, axisZ - slotH)); // under the groove
  // arrow on the top face, points to the opening (−X)
  const ar = [[-R + 0.4, 0], [-R + 2.6, 1.5], [-R + 2.6, -1.5]];
  S.push(prism([ar[0], ar[2], ar[1]], z1, z1 + 0.35));
  return S;
}
/** Plastic housing of view A about Z: the face of the shelf is Z = 0, the body goes to Z = −H, the rim is at Z = 0…rim. */
function housing(a) {
  const [rc0, rc1] = a.core,
    [rb0, rb1, rbh, rbp] = a.rib;
  const tw = Math.asin(a.win / rc1);
  const w0 = Math.PI + tw,
    w1 = Math.PI - tw + TAU; // the part of the wall that is not the window
  const S = [];
  S.push(sector(rc0, rc1, -a.H, 0, w0, w1)); // the wall
  S.push(sector(rc0, rc1, -a.H, -a.H + 1.5, Math.PI - tw, Math.PI + tw)); // strip under the window
  S.push(sector(rc0, rc1, -3, 0, Math.PI - tw, Math.PI + tw)); // bridge over the window (the top is the rim)
  S.push(cyl(rc0, -a.H, -a.H + 0.7)); // floor
  for (let z = -a.H + 0.9; z + rbh < -0.4; z += rbp) S.push(sector(rb0, rb1, z, z + rbh, w0, w1)); // ribs (slabs)
  // rim: D with a slot to the pin (the same slot is the window), the hole of the eccentric
  const rr = a.rimW / 2,
    x0 = -a.edge,
    xc = x0 + a.rimLen - rr; // centre of the round side
  const hole = 6.3,
    sw = a.win,
    xs = -Math.sqrt(hole * hole - sw * sw);
  const P = [[x0, -sw], [x0, -rr], [xc, -rr]];
  for (let k = 1; k < 24; k++) {
    const t = -Math.PI / 2 + (Math.PI * k) / 24;
    P.push([xc + rr * Math.cos(t), rr * Math.sin(t)]);
  }
  P.push([xc, rr], [x0, rr], [x0, sw], [xs, sw]);
  const a1b = Math.atan2(sw, xs); // angle of the slot corner at the hole (upper)
  const n = 28;
  for (let k = 1; k < n; k++) {
    const t = a1b - ((a1b - (-a1b + 0)) * 0) - (k * (TAU - 2 * (Math.PI - a1b))) / n; // clockwise round the hole to the lower corner
    P.push([hole * Math.cos(t), hole * Math.sin(t)]);
  }
  P.push([xs, -sw]);
  S.push(prism(P, 0, a.rim));
  return S;
}

/* ---------- the models ---------- */
const MAT = {
  plastic: { tag: 'Корпус полкодержателя (пластик)', col: '#8b9095', kd: '0.55 0.57 0.58' },
  zinc: { tag: 'Эксцентрик / метиз (цинк)', col: '#bfc3c8', kd: '0.75 0.76 0.78' }
};
/** Permutation of the local frame of a pin (axis = local Z, origin at local z = zFace) to the frame of the model (axis = X). */
const toAxisX = zFace => p => [p[2] - zFace, p[0], p[1]];

/** Builds the four models: { id → { solids: [{ mat, part, T }], json } }. */
function buildAll() {
  const A = SZ.A,
    P = SZ.pinA,
    B = SZ.B,
    R = SZ.rod;
  const M = {};
  // A: housing + cam
  {
    const sol = [];
    for (const T of housing(A)) sol.push({ mat: 'plastic', part: 'housing', T });
    for (const T of cam(A.camR, -A.H + 0.8, -0.2, -(A.axisOuter - A.rim), A.camSlot, 3.4, { L: 4.2, w: 0.9, d: 1.2 }))
      sol.push({ mat: 'zinc', part: 'cam', T });
    M['shelfecc-a-housing'] = { sol, kind: 'housing' };
  }
  // A: pin
  {
    const sol = [],
      f = toAxisX(P.thread);
    const chain = [
      [P.root / 2, 0], [P.root / 2, P.thread], [P.collarR, P.thread], [P.collarR, P.thread + P.collarT],
      [P.neckR, P.thread + P.collarT], [P.neckR, P.headFrom], [P.headR, P.headFrom + 1.4], [P.headR, P.L - 0.4], [P.headR - 0.4, P.L]
    ];
    const body = [
      ...lathe(chain, 0, TAU, 40, plus(1.9, 0.5).map(p => Math.atan2(p[1], p[0]))),
      ...disc(P.root / 2, 0, 40, { L: 1.9, w: 0.5, d: 1.2 }),
      ...disc(P.headR - 0.4, P.L, 40, null, plus(1.9, 0.5).map(p => Math.atan2(p[1], p[0])))
    ];
    sol.push({ mat: 'zinc', part: 'pin', T: body.map(t => t.map(f)) });
    sol.push({ mat: 'zinc', part: 'pin', T: thread(P.root / 2, P.major / 2, P.pitch, 0, P.thread).map(t => t.map(f)) });
    M['shelfecc-a-pin'] = { sol, kind: 'pin' };
  }
  // B: cam Ø15 × 12
  {
    const sol = [];
    for (const T of cam(B.D / 2, -B.H, 0, -B.axis, B.camSlot, B.cavR, { L: 5, w: 1.1, d: 1.5 })) sol.push({ mat: 'zinc', part: 'cam', T });
    M['shelfecc-b-cam'] = { sol, kind: 'cam' };
  }
  // B: rod 44
  {
    const sol = [],
      f = toAxisX(R.thread);
    const z1 = R.thread + R.collarT,
      zb = R.thread + R.body - 8,
      zh = R.thread + R.body;
    const chain = [
      [R.root / 2, 0], [R.root / 2, R.thread], [R.collarD / 2, R.thread], [R.collarD / 2, z1], [R.bodyD / 2, z1], [R.bodyD / 2, zb],
      [R.neckD / 2, zb + 0.4], [R.neckD / 2, zh], [R.headD / 2 - 0.3, zh], [R.headD / 2, zh + 0.3], [R.headD / 2, zh + R.headT - 0.3], [R.headD / 2 - 0.4, zh + R.headT]
    ];
    const body = [...lathe(chain), ...disc(R.root / 2, 0), ...disc(R.headD / 2 - 0.4, zh + R.headT)];
    sol.push({ mat: 'zinc', part: 'rod', T: body.map(t => t.map(f)) });
    sol.push({ mat: 'zinc', part: 'rod', T: thread(R.root / 2, R.major / 2, R.pitch, 0, R.thread).map(t => t.map(f)) });
    M['shelfecc-b-rod'] = { sol, kind: 'rod' };
  }
  return M;
}

/** OBJ text of a model (one `usemtl` run per material) and the problems found: [{ solid, open }]. */
function writeObj(m) {
  const ids = new Map(),
    V = [];
  const byMat = {};
  const bad = [];
  m.sol.forEach((s, i) => {
    const r = solid(s.T);
    if (r.open) bad.push({ solid: i, part: s.part, open: r.open });
    (byMat[s.mat] = byMat[s.mat] || []).push(...r.T);
  });
  const id = p => {
    const k = p.map(x => Math.round(x * 2000)).join(',');
    if (!ids.has(k)) (ids.set(k, V.length), V.push(p));
    return ids.get(k);
  };
  const lines = ['mtllib model.mtl'];
  const faces = [];
  for (const mat of Object.keys(byMat)) {
    faces.push('usemtl ' + mat);
    for (const t of byMat[mat]) faces.push('f ' + t.map(p => id(p) + 1).join(' '));
  }
  for (const v of V) lines.push('v ' + v.map(x => (Math.round(x * 1000) / 1000).toString()).join(' '));
  return { obj: [...lines, ...faces].join('\n') + '\n', bad, V };
}

const r2 = x => Math.round(x * 100) / 100;
/** model.json of a model from the table of sizes. */
function jsonOf(id, m) {
  const A = SZ.A,
    P = SZ.pinA,
    B = SZ.B,
    R = SZ.rod;
  const J = {
    id,
    section: 'furniture',
    type: 'shelfsup',
    brand: 'уточнить',
    art: 'уточнить',
    default: id === 'shelfecc-a-housing',
    source:
      'модель построена tools/gen-shelf-ecc.js по чертежам владельца (2026-12-07) и страницам Hettich (VB 35 M / VB 36 M, Rastex 15); процедурная, мм; артикул и производитель не подтверждены (на фото вида А — маркировка Hettich); выписка — «База знаний Контур/10 Производители/Hettich/Эксцентриковые полкодержатели — выписка (fe5).md»',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: {},
    parts: [],
    meta: {},
    ports: []
  };
  const mats = [...new Set(m.sol.map(s => s.mat))];
  for (const k of mats) J.materials[k] = { tag: MAT[k].tag, col: MAT[k].col };
  const partTag = { housing: 'Полкодержатель эксцентриковый — корпус (пластик)', cam: 'Эксцентрик полкодержателя', pin: 'Штифт-винт полкодержателя', rod: 'Шток стяжки' };
  for (const part of [...new Set(m.sol.map(s => s.part))]) {
    const mat = m.sol.find(s => s.part === part).mat;
    J.parts.push({ id: part, tag: partTag[part], col: MAT[mat].col, select: { mat } });
  }
  if (id === 'shelfecc-a-housing') {
    J.series = 'Полкодержатель эксцентриковый, вид А: эксцентрик в пластиковом корпусе';
    J.name = 'Полкодержатель эксцентриковый в пластиковом корпусе Ø20';
    J.meta = {
      kind: 'housing',
      view: 'A',
      pair: 'shelfecc-a-pin',
      thick: A.thick,
      drill: { D: A.D, depth: A.H, edge: A.edge, edgeTol: 0.5, axisOuter: A.axisOuter, axis: r2(A.axisOuter - A.rim), pinD: 5, pinDepth: P.thread },
      size: { D: A.D, H: A.H, rim: A.rim, rimLen: A.rimLen, rimW: A.rimW, camD: A.camR * 2 },
      src: 'чертежи владельца 1 (корпус), 6 (присадка); Hettich VB 36 M / VB 35 M: сверление Ø20 и Ø10 (https://shop.hettich.com/ca_EN/pdf/product-data-sheet/9129881)',
      note:
        'Размеры — чертёж владельца: Ø20, посадка 12,5, бортик 1, D-выступ 22 × 20, отверстие Ø20 × 12,5 в полке 16 мм, центр в 9,5 (+0,5) от кромки, ось штифта 8 мм от внешней плоскости бортика (7 мм от пласти полки). Рёбра-ламели, окно и эксцентрик Ø12 с крестом — по виду (оценка по виду, размерами чертежа не заданы). Отверстие под штифт в боковине: Ø5 — допущение (как у Rastex 15 со штифтом 20 мм, Hettich Infosheet), глубина — не менее длины резьбы 11; «Ø12» на чертеже 6 — не расшифровано (уточнить).'
    };
    J.ports = [
      { id: 'seat', s: '', d: A.D, p: [0, 0, 0], dir: [0, 0, 1], n: 'ось отверстия Ø20 в пласти полки; Z — наружу из пласти, тело корпуса при Z < 0' },
      { id: 'pin', s: '', d: 5, p: [-A.edge, 0, -r2(A.axisOuter - A.rim)], dir: [-1, 0, 0], n: 'ось штифта в боковине: к кромке полки (−X)' }
    ];
  } else if (id === 'shelfecc-a-pin') {
    J.series = 'Полкодержатель эксцентриковый, вид А: эксцентрик в пластиковом корпусе';
    J.name = 'Штифт-винт 20 мм (полкодержатель эксцентриковый вида А)';
    J.meta = {
      kind: 'pin',
      view: 'A',
      pair: 'shelfecc-a-housing',
      size: { L: P.L, thread: P.thread, major: P.major },
      src: 'чертёж владельца 7',
      note: 'Длина 20, резьба 11, Ø6,3, крест на торце резьбы — чертёж владельца 7; остальное (Ø буртика, шейки, головки, шаг) — оценка по виду. Начало — плоскость боковины на оси, +X — из боковины к эксцентрику; резьба в боковине (X < 0), буртик на плоскости, шейка и головка-грибок выступают на 9 мм.'
    };
    J.ports = [{ id: 'seat', s: '', d: P.major, p: [0, 0, 0], dir: [-1, 0, 0], n: 'ось штифта в плоскости боковины, ввинчивается в −X' }];
  } else if (id === 'shelfecc-b-cam') {
    J.series = 'Стяжка эксцентриковая, вид Б: эксцентрик Ø15 и шток 44';
    J.name = 'Эксцентрик Ø15 × 12 (стяжка эксцентриковая)';
    J.meta = {
      kind: 'cam',
      view: 'B',
      pair: 'shelfecc-b-rod',
      thick: B.thick,
      drill: { D: B.D, depth: B.H, edge: B.edge, axis: B.axis, channelD: B.channel, pinD: B.pinHole, pinDepth: B.pinDepth },
      size: { D: B.D, H: B.H },
      src: 'чертежи владельца 2, 3; Häfele Minifix 15: размер сверления 34 мм (https://epicentrk.ua/ua/shop/styazhka-minfix-s-boltom-hafele.html); Hettich Rastex 15',
      note: 'Эксцентрик Ø15 × 12, расстояние от кромки до оси эксцентрика 34, ось штока 7,5 от пласти (чертёж 2), канал под шток Ø7 / Ø8 (чертежи 2 / 3), отверстие в боковине Ø5, глубина 10 / 12. Для плиты 12 мм ось «посередине» — на чертеже 2 она 7,5 от пласти, не 6; для 16 мм в задании было 8 — принято 7,5 по чертежу (уточнить). Паз-захват, крест и стрелка — по виду.'
    };
    J.ports = [
      { id: 'seat', s: '', d: B.D, p: [0, 0, 0], dir: [0, 0, 1], n: 'ось отверстия Ø15 в пласти; Z — наружу, эксцентрик при Z < 0' },
      { id: 'pin', s: '', d: B.pinHole, p: [0, 0, -B.axis], dir: [-1, 0, 0], n: 'ось штока: через паз эксцентрика к кромке (−X), 34 мм до боковины' }
    ];
  } else {
    J.series = 'Стяжка эксцентриковая, вид Б: эксцентрик Ø15 и шток 44';
    J.name = 'Шток 44 мм (стяжка эксцентриковая)';
    J.meta = {
      kind: 'rod',
      view: 'B',
      pair: 'shelfecc-b-cam',
      size: { L: R.L, body: R.body, thread: R.thread, bodyD: R.bodyD, major: R.major, neckD: R.neckD },
      src: 'чертёж владельца 2',
      note: 'Длина 44, тело и шейка 30 (тело Ø7,5 — 22 мм, шейка — 8 мм), резьба Ø6,1 × 11, головка-грибок 3 мм — чертёж владельца 2; Ø шейки 4,4, Ø головки 7, буртик Ø8 — оценка по виду. Начало — плоскость боковины на оси, +X — из боковины; резьба в боковине (X < 0).'
    };
    J.ports = [{ id: 'seat', s: '', d: R.major, p: [0, 0, 0], dir: [-1, 0, 0], n: 'ось штока в плоскости боковины, ввинчивается в −X' }];
  }
  return J;
}
/** MTL text of a model. */
const mtlOf = m => [...new Set(m.sol.map(s => s.mat))].map(k => `newmtl ${k}\nKd ${MAT[k].kd}\n`).join('\n');

function main() {
  const chk = process.argv.includes('--check');
  const M = buildAll();
  let stale = 0,
    open = 0;
  for (const [id, m] of Object.entries(M)) {
    const dir = path.join(OUT, id);
    const o = writeObj(m);
    for (const b of o.bad) (console.log(`${id}: тело ${b.solid} (${b.part}) не замкнуто: ${b.open} рёбер`), open++);
    const files = {
      'model.obj.gz': zlib.gzipSync(o.obj, { level: 9, mtime: 0 }),
      'model.mtl': mtlOf(m),
      'model.json': JSON.stringify(jsonOf(id, m), null, 2) + '\n'
    };
    for (const [f, data] of Object.entries(files)) {
      const p = path.join(dir, f);
      if (chk) {
        let same = fs.existsSync(p);
        if (same) {
          const cur = fs.readFileSync(p);
          same = f.endsWith('.gz') ? zlib.gunzipSync(cur).toString() === o.obj : cur.toString() === data;
        }
        if (!same) (console.log('устарел: ' + p), stale++);
      } else {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(p, data);
      }
    }
    if (!chk) console.log(`${id}: ${o.V.length} вершин, ${(files['model.obj.gz'].length / 1024).toFixed(1)} КБ`);
  }
  if (open) process.exit(1);
  if (chk) {
    if (stale) process.exit(1);
    console.log('gen-shelf-ecc: 4 модели актуальны');
  }
}
if (require.main === module) main();
module.exports = { SZ, buildAll, writeObj, solid, cyl, disc, lathe, strip, plus, circle };
