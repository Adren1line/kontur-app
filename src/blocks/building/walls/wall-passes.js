/**
 * blocks/building/walls/wall-passes
 *
 * Holes that engineering routes make in the walls they pass (a duct, a pipe). The element reports its passes itself through
 * XT[type].wallPass(e) — the point of the axis on the centre surface of the wall, the direction of the axis and the size of the
 * hole (like XT[type].slabHole for the slabs, slabs/slab-pass.js). The wall cuts a straight channel along the axis of the pass
 * through its whole build-up with the shaped cuts of the mesh builder (mb.cuts of core/mesh.js, an oblique prism): a pass at an
 * angle in the plan or sloped by height leaves an ellipse / a parallelogram on the faces. The finish of the wall is cut by the
 * same solids. The geometry of a pass (the outline on a face, the plan symbol, the filling ring) is here too, so that the plan,
 * the 3D and the fillings of the owners of the routes agree with the hole.
 */
import { S, documentState } from '../../../core/document.js';
import { P, segSeg } from '../../../core/geom.js';
import { XT } from '../../../core/xt.js';
import { arcLocal, arcOf } from './wall-arc.js';
import { wallFacesAt, wallTaper } from './wall-taper.js';
import { prismL, wallInfo } from './walls.js';

/** The least cosine between the axis of a pass and the normal of the wall: a pass flatter than that is cut as if at this angle. */
const PASS_COS_MIN = 0.2;
/** A channel runs this far past the faces of the wall, mm (plus what a skew outline needs). */
const PASS_OVER = 5;
/** Sides of the outline of a round pass (the hole, its filling). */
const PASS_SEG = 32;

/** Sides of a round blind hole (the niche of a backbox behind its frame). */
const NICHE_SEG = 16;

/** Dot product of two 3D vectors. */
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The 3D vector `v` scaled to unit length (a zero vector stays as it is). */
const unit3 = v => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * Where the 3D segment A–B crosses the centre surface of wall `w` within its height: the axis a–b of a straight wall, the arc of a
 * curved one (not the chord).
 * @param {object} w wall
 * @param {number[]} A [x, y, z] of the start, mm (z from the floor of the level)
 * @param {number[]} B [x, y, z] of the end
 * @returns {{p:{x:number,y:number}, z:number, t:number, n:number[]}|null} the point, its height, the share of A–B and the unit normal
 *   of the wall there ([nx, ny, 0]); null — no crossing
 */
export function wallAxisHit(w, A, B) {
  if (!w || !w.a || !w.b) return null;
  const a = P(A[0], A[1]),
    b = P(B[0], B[1]);
  const lh = Math.hypot(b.x - a.x, b.y - a.y);
  if (lh < 1e-6) return null;
  const arc = arcOf(w);
  let p = null,
    n = null;
  if (arc) {
    // the segment against the circle of the axis; the hit must lie within the sweep of the arc
    const dx = b.x - a.x,
      dy = b.y - a.y,
      fx = a.x - arc.C.x,
      fy = a.y - arc.C.y;
    const qa = dx * dx + dy * dy,
      qb = 2 * (fx * dx + fy * dy),
      qc = fx * fx + fy * fy - arc.R * arc.R;
    const D = qb * qb - 4 * qa * qc;
    if (D < 0) return null;
    for (const sg of [-1, 1]) {
      const t = (-qb + sg * Math.sqrt(D)) / (2 * qa);
      if (t < -1e-9 || t > 1 + 1e-9) continue;
      const q = P(a.x + dx * t, a.y + dy * t);
      const lx = arcLocal(arc, q)[0];
      if (lx < -1e-6 || lx > arc.L + 1e-6) continue;
      p = q;
      n = [(q.x - arc.C.x) / arc.R, (q.y - arc.C.y) / arc.R, 0];
      break;
    }
    if (!p) return null;
  } else {
    p = segSeg(a, b, w.a, w.b);
    if (!p) return null;
    const wn = wallInfo(w).n;
    n = [wn.x, wn.y, 0];
  }
  const t = Math.hypot(p.x - a.x, p.y - a.y) / lh;
  return { p, z: A[2] + (B[2] - A[2]) * t, t, n };
}

/**
 * The geometry of one pass: the frame of its channel and the wall there.
 * @param {{wall:object, p:number[], d:number[], r?:number, w?:number, h?:number, id?:number}} raw a pass as XT[type].wallPass gives it:
 *   the wall, the point [x, y, z] of the axis on the centre surface of the wall, the direction of the axis, the radius of a round
 *   hole or the width × height of a rectangular one, mm; `depth` — a blind hole: its depth from the face the axis goes in by; `row` —
 *   a row of round blind holes with the bridges between them cut (passRow)
 * @returns {object|null} { wall, id, p, d, n, th, cs, fu, fv, round, r, hw, hh, pts } — d, n, fu, fv are unit vectors: the axis,
 *   the normal of the wall at the pass, the horizontal across the axis and the «up» of the section; cs = |d·n| (not less than
 *   PASS_COS_MIN); pts — the outline of the hole in (fu, fv); null — a pass that cannot be cut (no wall, a vertical axis)
 */
export function wallPassGeom(raw) {
  const w = raw && raw.wall;
  if (!w || !w.a || !w.b || !raw.p || !raw.d) return null;
  const d = unit3(raw.d);
  const lh = Math.hypot(d[0], d[1]);
  if (lh < 1e-6) return null;
  let n = raw.n;
  if (!n) {
    const arc = arcOf(w);
    if (arc) n = unit3([raw.p[0] - arc.C.x, raw.p[1] - arc.C.y, 0]);
    else {
      const wn = wallInfo(w).n;
      n = [wn.x, wn.y, 0];
    }
  }
  const dn = dot3(d, n);
  const cs = Math.max(PASS_COS_MIN, Math.abs(dn));
  const fu = [-d[1] / lh, d[0] / lh, 0];
  // fv = d × fu: «up» of the section (vertical for a level axis)
  const fv = [d[1] * fu[2] - d[2] * fu[1], d[2] * fu[0] - d[0] * fu[2], d[0] * fu[1] - d[1] * fu[0]];
  const round = raw.r > 0;
  const row = raw.row ? passRow(raw.row) : null;
  const hw = row ? row.hw : round ? raw.r : raw.w / 2,
    hh = row ? row.hh : round ? raw.r : raw.h / 2;
  if (!(hw > 0) || !(hh > 0)) return null;
  // a wedge wall (wall-taper.js): the channel is as long as the wall is thick at the pass, round the middle between
  // the faces there
  let pp = raw.p.slice(),
    thv = +w.th || 100;
  if (wallTaper(w)) {
    const wi = wallInfo(w);
    const f = wallFacesAt(w, (raw.p[0] - w.a.x) * wi.u.x + (raw.p[1] - w.a.y) * wi.u.y);
    thv = f.ya - f.yb;
    const dw = d[0] * wi.n.x + d[1] * wi.n.y;
    const k = (f.ya + f.yb) / 2 / ((dw < 0 ? -1 : 1) * Math.max(PASS_COS_MIN, Math.abs(dw)));
    pp = [pp[0] + d[0] * k, pp[1] + d[1] * k, pp[2] + d[2] * k];
  }
  return {
    wall: w,
    id: raw.id,
    p: pp,
    d,
    n,
    th: thv,
    cs,
    // the signed d·n the faces are solved with: never flatter than PASS_COS_MIN
    dn: (dn < 0 ? -1 : 1) * cs,
    fu,
    fv,
    round,
    r: round ? raw.r : 0,
    hw,
    hh,
    // a blind hole (the niche of a backbox): so deep from the face the axis enters by; 0 — a channel through the wall
    dep: +raw.depth || 0,
    pts: row ? row.pts : passOutline(round, hw, hh, 0),
    row: row ? { ...row, q: raw.row } : null
  };
}
/**
 * The outline of a pass (or of what goes through it) in the plane across the axis: a circle of PASS_SEG points or a rectangle with
 * its sides split so that both kinds have the same number of points, counter-clockwise from the «right» of the section.
 * @param {boolean} round a round section
 * @param {number} hw half of the width (the radius of a round one), mm
 * @param {number} hh half of the height, mm
 * @param {number} grow the outline moves outwards by this much, mm (negative — inwards)
 * @returns {number[][]} [[u, v]…]
 */
export function passOutline(round, hw, hh, grow = 0) {
  const out = [];
  if (round) {
    // the polygon goes round the circle: the hole is not smaller than its radius
    const r = (hw + grow) / Math.cos(Math.PI / PASS_SEG);
    for (let k = 0; k < PASS_SEG; k++)
      out.push([r * Math.cos((k / PASS_SEG) * 2 * Math.PI), r * Math.sin((k / PASS_SEG) * 2 * Math.PI)]);
    return out;
  }
  const a = hw + grow,
    b = hh + grow;
  return [
    [a, -b],
    [a, b],
    [-a, b],
    [-a, -b]
  ];
}
/**
 * The outline of a row of `n` round holes of the radius `r` standing by `pitch` along u (`vert` — along v), the bridges between them cut
 * by a slot `2a` wide: symmetric about the row, so each half is a chain that runs along it. The convex parts of the same shape are given too.
 * @param {{n:number, pitch:number, r:number, a:number, vert:boolean}} q the row
 * @returns {{pts:number[][], parts:number[][][], hw:number, hh:number}} the outline (the first half along the row, the second back)
 */
function passRow(q) {
  const R = q.r / Math.cos(Math.PI / NICHE_SEG),
    dx = Math.sqrt(R * R - q.a * q.a);
  const flip = p => (q.vert ? p.map(([u, v]) => [-v, u]) : p);
  const half = [],
    parts = [];
  for (let i = 0; i < q.n; i++) {
    const c = (i - (q.n - 1) / 2) * q.pitch;
    const ring = [];
    for (let k = 0; k < NICHE_SEG; k++) {
      const t = (k / NICHE_SEG) * 2 * Math.PI;
      ring.push([c + R * Math.cos(t), R * Math.sin(t)]);
    }
    parts.push(flip(ring));
    if (i) half.push([c - dx, q.a]);
    for (let k = NICHE_SEG / 2; k >= 0; k--) {
      const p = ring[k];
      if ((i && p[0] < c && p[1] <= q.a) || (i < q.n - 1 && p[0] > c && p[1] <= q.a)) continue;
      half.push([p[0], Math.max(0, p[1])]);
    }
    if (i < q.n - 1) {
      half.push([c + dx, q.a]);
      parts.push(
        flip([
          [c + dx - 6, -q.a],
          [c + q.pitch - dx + 6, -q.a],
          [c + q.pitch - dx + 6, q.a],
          [c + dx - 6, q.a]
        ])
      );
    }
  }
  const back = half
    .slice(1, -1)
    .reverse()
    .map(p => [p[0], -p[1]]);
  const l = ((q.n - 1) / 2) * q.pitch + R;
  const pts = flip([...half, ...back].reverse());
  // `end` — the index of a tip of the row: the points before and after it stand opposite each other
  return { pts, end: back.length + half.length - 1, parts, hw: q.vert ? R : l, hh: q.vert ? l : R };
}
/**
 * The point of the channel of pass `c` on a face of the wall: the point (u, v) of the section moved along the axis until it lies in
 * the plane of the face (a curved wall: the tangent plane at the pass).
 * @param {object} c pass geometry (wallPassGeom)
 * @param {number} u across the axis, horizontal, mm
 * @param {number} v across the axis, «up», mm
 * @param {number} side +1 — the face the normal of the wall points to, −1 — the other one
 * @param {number} inset depth from the face into the wall, mm
 * @returns {number[]} [x, y, z], mm
 */
function passFacePt(c, u, v, side, inset = 0) {
  const off = [c.fu[0] * u + c.fv[0] * v, c.fu[1] * u + c.fv[1] * v, c.fu[2] * u + c.fv[2] * v];
  const t = (side * Math.max(0, c.th / 2 - inset) - dot3(off, c.n)) / c.dn;
  return [c.p[0] + off[0] + c.d[0] * t, c.p[1] + off[1] + c.d[1] * t, c.p[2] + off[2] + c.d[2] * t];
}
/**
 * The plan symbol of a pass: the strip of the channel between the faces of the wall — a parallelogram whose long sides follow the
 * axis and whose ends lie on the faces (a rectangle for a pass square to the wall).
 * @param {object} c pass geometry (wallPassGeom)
 * @returns {Array<{x:number,y:number}>} four points
 */
export function passPlanPoly(c) {
  return [
    [-c.hw, -1],
    [c.hw, -1],
    [c.hw, 1],
    [-c.hw, 1]
  ].map(([u, s]) => {
    const q = passFacePt(c, u, 0, s);
    return P(q[0], q[1]);
  });
}
/**
 * The box of the channel of a pass inside the wall in the frame of the wall at the pass: along the wall (x from the pass point) and
 * by height (world z).
 * @param {object} c pass geometry (wallPassGeom)
 * @returns {{x0:number,x1:number,z0:number,z1:number,t:number[]}} t — the unit vector along the wall there
 */
export function passSpan(c) {
  const t = [-c.n[1], c.n[0], 0];
  let x0 = 1e18,
    x1 = -1e18,
    z0 = 1e18,
    z1 = -1e18;
  for (const q of c.pts)
    for (const s of [-1, 1]) {
      const g = passFacePt(c, q[0], q[1], s);
      const x = (g[0] - c.p[0]) * t[0] + (g[1] - c.p[1]) * t[1];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, g[2]);
      z1 = Math.max(z1, g[2]);
    }
  return { x0, x1, z0, z1, t };
}
/**
 * The filling of a pass inside the wall (mounting foam, a seal): the ring between the hole and what goes through it. Its ends lie
 * in the faces of the wall (`inset` mm deep), so at any angle nothing sticks out of the wall and nothing is sunk into it.
 * @param {object} mb mesh builder in world coordinates
 * @param {object} c pass geometry (wallPassGeom)
 * @param {number[][]} inner the outline of what goes through, in (fu, fv): as many points as c.pts (passOutline)
 * @param {string} col colour
 * @param {number} inset depth of the ends from the faces, mm
 */
export function passRing(mb, c, inner, col, inset = 0) {
  const O = c.pts,
    N = O.length;
  if (!inner || inner.length !== N) return;
  const ring = (pts, s) => pts.map(q => passFacePt(c, q[0], q[1], s, inset));
  const Oa = ring(O, -1),
    Ob = ring(O, 1),
    Ia = ring(inner, -1),
    Ib = ring(inner, 1);
  // a quad wound so that its normal points along `out`
  const quad = (a, b, d, e, out) => {
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      y = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const nr = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    if (dot3(nr, out) < 0) {
      mb.tri3(col, a, e, d);
      mb.tri3(col, a, d, b);
    } else {
      mb.tri3(col, a, b, d);
      mb.tri3(col, a, d, e);
    }
  };
  for (let k = 0; k < N; k++) {
    const j = (k + 1) % N;
    const mu = (O[k][0] + O[j][0]) / 2,
      mv = (O[k][1] + O[j][1]) / 2;
    // away from the axis at this side of the outline
    const rad = [c.fu[0] * mu + c.fv[0] * mv, c.fu[1] * mu + c.fv[1] * mv, c.fu[2] * mu + c.fv[2] * mv];
    quad(Oa[k], Oa[j], Ob[j], Ob[k], rad);
    quad(Ia[k], Ia[j], Ib[j], Ib[k], [-rad[0], -rad[1], -rad[2]]);
    quad(Oa[k], Oa[j], Ia[j], Ia[k], [-c.n[0], -c.n[1], 0]);
    quad(Ob[k], Ob[j], Ib[j], Ib[k], c.n);
  }
}

const MEMO = { ver: -1, all: [], by: new Map() };
/** All passes of the open level (pass geometries), collected once per document version from the types with XT[type].wallPass. */
function allPasses() {
  if (MEMO.ver === documentState.docVer) return MEMO.all;
  const all = [];
  for (const e of S.ents) {
    const X = XT[e.type];
    if (!X || !X.wallPass) continue;
    let list = null;
    try {
      list = X.wallPass(e);
    } catch (err) {
      list = null;
    }
    for (const raw of list || []) {
      const c = wallPassGeom({ ...raw, id: e.id });
      if (c && !inOpening(c)) all.push(c);
    }
  }
  MEMO.ver = documentState.docVer;
  MEMO.all = all;
  MEMO.by = new Map();
  return all;
}
/** Is the pass inside a door, a window or an opening of its wall: nothing to cut there. */
function inOpening(c) {
  const w = c.wall;
  if (arcOf(w)) return false;
  const wi = wallInfo(w);
  const x = (c.p[0] - w.a.x) * wi.u.x + (c.p[1] - w.a.y) * wi.u.y,
    z = c.p[2] - (+w.z || 0);
  return (wi.ops || []).some(
    op => x > op.s0 && x < op.s1 && z > (+op.o.sill || 0) && z < (+op.o.sill || 0) + (+op.o.h || 0)
  );
}
/** Half of the length of the channel of pass `c` along its axis: from the centre surface past a face of the wall, mm. */
const passReach = c => (c.th / 2 + Math.hypot(c.hw, c.hh) * Math.sqrt(Math.max(0, 1 - c.cs * c.cs))) / c.cs + PASS_OVER;
/**
 * The passes that cut wall `w`: its own ones and those of the walls joined to it whose channel reaches into its body (a route
 * through a corner goes through both walls along one straight channel).
 * @param {object} w wall
 * @returns {object[]} pass geometries (wallPassGeom)
 */
export function wallPasses(w) {
  const all = allPasses();
  if (!all.length) return all;
  let r = MEMO.by.get(w.id);
  if (r) return r;
  r = [];
  let box = null;
  for (const c of all) {
    if (c.wall === w || c.wall.id === w.id) {
      r.push(c);
      continue;
    }
    // a pass of another wall: only when the ends of its channel come within the box of this wall
    if (!box) {
      const poly = wallInfo(w).poly;
      box = [
        Math.min(...poly.map(q => q.x)),
        Math.min(...poly.map(q => q.y)),
        Math.max(...poly.map(q => q.x)),
        Math.max(...poly.map(q => q.y))
      ];
    }
    const L = passReach(c),
      m = Math.max(c.hw, c.hh);
    const xa = c.p[0] - c.d[0] * L,
      xb = c.p[0] + c.d[0] * L,
      ya = c.p[1] - c.d[1] * L,
      yb = c.p[1] + c.d[1] * L;
    if (
      Math.max(xa, xb) + m < box[0] ||
      Math.min(xa, xb) - m > box[2] ||
      Math.max(ya, yb) + m < box[1] ||
      Math.min(ya, yb) - m > box[3]
    )
      continue;
    r.push(c);
  }
  MEMO.by.set(w.id, r);
  return r;
}
/**
 * The key of the passes of wall `w` for the cache of its 3D model (XT.wall.k3): the model is rebuilt when a route that passes the
 * wall moves, turns or changes its size.
 * @param {object} w wall
 * @returns {number|Array} 0 — no passes
 */
export function wallPassSig(w) {
  const ps = wallPasses(w);
  if (!ps.length) return 0;
  const r = v => Math.round(v * 10) / 10,
    r3 = v => Math.round(v * 1000) / 1000;
  return ps.map(c => [
    r(c.p[0]),
    r(c.p[1]),
    r(c.p[2]),
    r3(c.d[0]),
    r3(c.d[1]),
    r3(c.d[2]),
    c.round ? r(c.r) : [r(c.hw), r(c.hh)],
    ...(c.dep ? [c.dep, c.row ? c.row.q.n : 0, c.row ? c.row.q.r : 0] : [])
  ]);
}
/**
 * The channels of the passes of wall `w` as shaped cuts for mb.cuts (core/mesh.js, with `{ whole: true }`): an oblique prism along
 * the axis of every pass, longer than the wall is thick.
 * @param {object} w wall
 * @param {boolean} [world] true — in world coordinates (a curved wall, a finish built along its face); else in the frame of the
 *   wall: x along the axis from w.a, y across, z from the bottom of the wall
 * @param {number} [over] the channels are this much longer past the faces, mm: the thickness of what stands on the faces (the
 *   finish — its owner knows it)
 * @returns {object[]} cuts for mb.cuts ([] — nothing to cut)
 */
export function wallPassCuts(w, world, over = 0) {
  const ps = wallPasses(w);
  if (!ps.length) return ps;
  const wi = wallInfo(w),
    z0 = +w.z || 0;
  const pt = world
    ? q => q
    : q => [
        (q[0] - w.a.x) * wi.u.x + (q[1] - w.a.y) * wi.u.y,
        (q[0] - w.a.x) * wi.n.x + (q[1] - w.a.y) * wi.n.y,
        q[2] - z0
      ];
  const vec = world ? v => v : v => [v[0] * wi.u.x + v[1] * wi.u.y, v[0] * wi.n.x + v[1] * wi.n.y, v[2]];
  const out = ps.map(c => {
    // a blind hole is far shorter than the reach of a channel: only the face it goes in by matters
    const L = c.dep ? c.th / 2 / c.cs + PASS_OVER + over / c.cs : passReach(c) + (c.dep ? 0 : over / c.cs);
    const t1 = c.dep ? (c.dep - c.th / 2) / c.cs : L;
    return {
      poly: c.pts,
      fr: { o: pt(c.p), u: vec(c.fu), v: vec(c.fv), n: vec(c.d) },
      t0: -L,
      t1,
      ...(c.row ? { row: c.row, parts: c.row.parts } : {})
    };
  });
  // the boxes of the finish and of the sheets get their holes the same way as the body of the wall
  out.direct = (mb, lo, hi, col) =>
    passPrism(
      mb,
      [
        [lo[0], lo[1]],
        [hi[0], lo[1]],
        [hi[0], hi[1]],
        [lo[0], hi[1]]
      ],
      lo[2],
      hi[2],
      col,
      out
    );
  return out;
}

/** A colour `k` times darker ('#rrggbb'): the wall of a hole reads as a cut, like the walls of the shaped cuts of core/mesh.js. */
function passShade(col, k = 0.78) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(col));
  if (!m) return col;
  const v = parseInt(m[1], 16);
  const c = i => Math.round(((v >> i) & 255) * k);
  return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
}
/**
 * The triangles of a convex outline with one convex hole inside it (2D): the two outlines are zipped going round the hole — an edge
 * of the hole is joined to the current corner of the outline while it faces that corner, then the outline moves to its next corner.
 * The vertices of the result are only the corners of the outline and the points of the hole (no seams on the face).
 * @param {number[][]} R the outline (a rectangle), counter-clockwise
 * @param {number[][]} H the outline of the hole, convex
 * @returns {number[][][]} triangles [[a, b, c]…], counter-clockwise
 */
function passFaceTris(R, H) {
  let ar = 0;
  for (let i = 0; i < H.length; i++) {
    const a = H[i],
      b = H[(i + 1) % H.length];
    ar += a[0] * b[1] - b[0] * a[1];
  }
  const hole = ar < 0 ? H.slice().reverse() : H;
  const n = hole.length,
    m = R.length;
  // is p strictly to the right of a → b (outside the hole at that edge)
  const right = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < -1e-9;
  // start: a corner of the outline the first edge of the hole faces, taken as late as possible going round (the corner before the
  // one that edge does not face any more), so that the edges before the start that face it are met at the end of the round
  let i0 = -1;
  for (let k = 0; k < m; k++)
    if (right(hole[0], hole[1], R[k]) && !right(hole[0], hole[1], R[(k + 1) % m])) {
      i0 = k;
      break;
    }
  if (i0 < 0)
    i0 = Math.max(
      0,
      R.findIndex(q => right(hole[0], hole[1], q))
    );
  const O = R.map((_, k) => R[(i0 + k) % m]);
  const out = [];
  let i = 0,
    j = 0;
  while (i < m || j < n) {
    const Oi = O[i % m],
      Hj = hole[j % n],
      Hn = hole[(j + 1) % n];
    if (i >= m || (j < n && right(Hj, Hn, Oi))) {
      out.push([Hn, Hj, Oi]);
      j++;
    } else {
      out.push([Oi, O[(i + 1) % m], Hj]);
      i++;
    }
  }
  return out;
}
/**
 * A piece of the body of a wall (a prism of the convex outline `poly` from z0 to z1, as prismL draws it) with the channels of the
 * passes cut through it, built directly: each face a channel goes through gets its hole (an ellipse / a parallelogram for a pass at
 * an angle), the walls of the channel join the two holes. That covers the usual case — a channel that enters by one side face of the
 * piece and leaves by another, whole and clear of the edges. A channel across an edge, an end, the top or the bottom of the piece,
 * or one whose hole overlaps another, is subtracted from the piece drawn so far as a solid (mb.cuts — the caller has set all the
 * channels, they are restored on return). An outline that is not convex is left to the caller.
 * @param {object} mb mesh builder in the frame of the wall
 * @param {number[][]} poly outline of the piece [[x, y]…], counter-clockwise
 * @param {number} z0 bottom, mm
 * @param {number} z1 top, mm
 * @param {string|object} col one colour or the colours of the faces { xn, yp, yn, zn, zp } (as prismL)
 * @param {object[]} cuts the channels in the frame of the wall (wallPassCuts)
 * @returns {boolean} true — the piece is drawn; false — nothing is drawn, the caller draws it (and subtracts the channels)
 */
export function passPrism(mb, poly, z0, z1, col, cuts) {
  const N = poly.length;
  if (N < 3 || z1 - z0 < 1e-6) return true;
  const M = 1; // a hole stays this far from the edges of its face, mm
  // convex and counter-clockwise only
  let area = 0;
  for (let i = 0; i < N; i++) {
    const a = poly[i],
      b = poly[(i + 1) % N],
      c = poly[(i + 2) % N];
    area += a[0] * b[1] - b[0] * a[1];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) return false;
  }
  if (area <= 0) return false;
  const F = poly.map((a, i) => {
    const b = poly[(i + 1) % N],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return L < 1e-6
      ? null
      : { a, b, L, t: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], holes: [] };
  });
  const tubes = [],
    hard = [];
  for (const c of cuts) {
    const one = passTube(c, F, z0, z1, M);
    if (one === 0) continue; // the channel does not touch the piece
    if (!one) hard.push(c);
    else tubes.push(Object.assign(one, { c }));
  }
  // holes one strip cannot hold: the channels in the way are subtracted as solids
  for (let t = stripClash(F, tubes); t; t = stripClash(F, tubes)) {
    tubes.splice(tubes.indexOf(t), 1);
    for (const f of F) if (f) f.holes = f.holes.filter(h => !t.hs.includes(h));
    hard.push(t.c);
  }
  const draw = () => passPrismDraw(mb, poly, z0, z1, col, F, tubes);
  if (!hard.length) {
    if (tubes.length) draw();
    else prismL(mb, poly, z0, z1, col);
    return true;
  }
  mb.cuts(hard, { whole: true });
  mb.solid(tubes.length ? draw : () => prismL(mb, poly, z0, z1, col));
  mb.cuts(cuts, { whole: true });
  return true;
}
/** The margin of the rectangle a row of niches is set into on the face of a wall, mm. */
const ROW_MARGIN = 2;
/** The holes of a face that stand over one another, directly or through a third one: every group takes one strip (faceStrips). */
function holeGroups(holes) {
  const G = [];
  for (const h of holes.slice().sort((p, q) => p.s0 - q.s0)) {
    const g = G[G.length - 1];
    if (g && h.s0 < g.s1 + 1) {
      g.holes.push(h);
      g.s1 = Math.max(g.s1, h.s1);
    } else G.push({ s0: h.s0, s1: h.s1, holes: [h] });
  }
  return G;
}
/**
 * A strip is divided by height only: two holes side by side may come into one group through a third one over or under both of them, and no division parts them
 * (their triangles would lie one over another). The channel to take off the face then: the one without which the group falls apart, else one of the two.
 * @param {Array<object|null>} F faces with their holes
 * @param {object[]} tubes channels (passTube), `hs` — their holes
 * @returns {object|null} a channel; null — every face can be drawn
 */
function stripClash(F, tubes) {
  const pair = L => {
    const Z = L.slice().sort((p, q) => p.z0 - q.z0);
    for (let i = 1; i < Z.length; i++) if (Z[i].z0 < Z[i - 1].z1) return [Z[i - 1], Z[i]];
    return null;
  };
  const bad = L => holeGroups(L).some(g => pair(g.holes));
  for (const f of F) {
    if (!f || f.holes.length < 3) continue;
    for (const g of holeGroups(f.holes)) {
      const p = pair(g.holes);
      if (!p) continue;
      const h = g.holes.find(q => !bad(g.holes.filter(x => x !== q))) || p[1];
      return tubes.find(t => t.hs.includes(h));
    }
  }
  return null;
}
/**
 * The strips of a face: from the bottom to the top, side by side; a strip holds one hole or several ones standing one above another (then it
 * is divided by height between them, `cuts`). The sides of a strip carry the heights of the divisions of its neighbours (`l`, `r`), so the
 * triangles of the strips share their vertices. Beside a divided strip at an end of the face stands an empty one.
 * @param {{L:number, holes:object[]}} f face
 * @param {number} z0 bottom of the face
 * @param {number} z1 top of the face
 * @returns {{s0:number, s1:number, z0:number, z1:number, holes:object[], cuts:number[], l:number[], r:number[]}[]}
 */
function faceStrips(f, z0, z1) {
  const G = holeGroups(f.holes);
  const S_ = G.map((g, i) => ({
    s0: i ? (G[i - 1].s1 + g.s0) / 2 : 0,
    s1: i < G.length - 1 ? (g.s1 + G[i + 1].s0) / 2 : f.L,
    z0,
    z1,
    holes: g.holes.sort((p, q) => p.z0 - q.z0),
    in0: g.s0,
    in1: g.s1
  }));
  const plain = (s0, s1) => ({ s0, s1, z0, z1, holes: [] });
  if (!S_.length) return [Object.assign(plain(0, f.L), { cuts: [], l: [], r: [] })];
  const a = S_[0],
    b = S_[S_.length - 1];
  if (b.holes.length > 1) {
    S_.push(plain((b.in1 + f.L) / 2, f.L));
    b.s1 = (b.in1 + f.L) / 2;
  }
  if (a.holes.length > 1) {
    S_.unshift(plain(0, a.in0 / 2));
    a.s0 = a.in0 / 2;
  }
  for (const s of S_) s.cuts = s.holes.slice(1).map((h, i) => (s.holes[i].z1 + h.z0) / 2);
  S_.forEach((s, i) => {
    s.l = i ? S_[i - 1].cuts : [];
    s.r = i < S_.length - 1 ? S_[i + 1].cuts : [];
  });
  return S_;
}
/** Triangles (along the face, height) of the strips of a face with their holes (faceStrips). */
function stripTris(strips) {
  const out = [];
  for (const s of strips) {
    const zs = [s.z0, ...s.cuts, s.z1];
    for (let i = 0; i + 1 < zs.length; i++) {
      const a = zs[i],
        b = zs[i + 1],
        mid = q => q.filter(z => z > a && z < b);
      const R = [[s.s0, a], [s.s1, a], ...mid(s.r).map(z => [s.s1, z]), [s.s1, b], [s.s0, b]].concat(
        mid(s.l)
          .slice()
          .reverse()
          .map(z => [s.s0, z])
      );
      const h = s.holes[i];
      if (!h) {
        const c = [(s.s0 + s.s1) / 2, (a + b) / 2];
        if (R.length === 4) out.push([R[0], R[1], R[2]], [R[0], R[2], R[3]]);
        else R.forEach((p, k) => out.push([c, p, R[(k + 1) % R.length]]));
        continue;
      }
      if (!h.row) {
        out.push(...passFaceTris(R, h.H));
        continue;
      }
      const T = passRowTris(h);
      out.push(...passFaceTris(R, T.box), ...T.tris);
    }
  }
  return out;
}
/**
 * The hole of a row of niches on a face: the rectangle round it (its points stand over the points of the hole) and the triangles between them.
 * @param {{H:number[][], s0:number, s1:number, z0:number, z1:number, vert:boolean}} h hole
 * @returns {{box:number[][], tris:number[][][]}}
 */
function passRowTris(h) {
  // the row runs along a: the height for an upright one
  const ia = h.vert ? 1 : 0,
    ib = 1 - ia,
    a0 = h.vert ? h.z0 : h.s0,
    a1 = h.vert ? h.z1 : h.s1,
    b0 = h.vert ? h.s0 : h.z0,
    b1 = h.vert ? h.s1 : h.z1;
  const mk = (a, b) => (h.vert ? [b, a] : [a, b]);
  const n = h.H.length;
  let i0 = 0,
    i1 = 0;
  h.H.forEach((p, i) => {
    if (p[ia] < h.H[i0][ia]) i0 = i;
    if (p[ia] > h.H[i1][ia]) i1 = i;
  });
  const walk = (i, j, st) => {
    const r = [h.H[i]];
    while (i !== j) r.push(h.H[(i = (i + st + n) % n)]);
    return r;
  };
  let lo = walk(i0, i1, 1),
    hi = walk(i0, i1, -1);
  const side = c => c.reduce((t, p) => t + p[ib], 0) / c.length;
  if (side(lo) > side(hi)) [lo, hi] = [hi, lo];
  const tris = [];
  const put = (p, q, r) => {
    const k = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (Math.abs(k) > 1e-9) tris.push(k > 0 ? [p, q, r] : [p, r, q]);
  };
  const edge = (c, b) => {
    const E = c.map(p => mk(p[ia], b));
    for (let i = 0; i + 1 < c.length; i++) {
      put(c[i], c[i + 1], E[i + 1]);
      put(c[i], E[i + 1], E[i]);
    }
    return E;
  };
  const El = edge(lo, b0),
    Eh = edge(hi, b1);
  for (const [a, c, p, q] of [
    [a0, lo[0], El[0], Eh[0]],
    [a1, lo[lo.length - 1], El[El.length - 1], Eh[Eh.length - 1]]
  ]) {
    const u = mk(a, b0),
      v = mk(a, b1);
    put(u, c, v);
    put(u, p, c);
    put(v, c, q);
  }
  const box = [mk(a0, b0), ...El, mk(a1, b0), mk(a1, b1), ...Eh.reverse(), mk(a0, b1)];
  return { box: h.vert ? box.reverse() : box, tris };
}
/** Does the box of a channel stand clear of the box of a piece of a wall (beside it, over it, under it). */
function passClear(c, F, z0, z1) {
  const fr = c.fr,
    lo = [1e18, 1e18, 1e18],
    hi = [-1e18, -1e18, -1e18];
  for (const q of c.poly)
    for (const t of [c.t0, c.t1])
      for (let k = 0; k < 3; k++) {
        const v = fr.o[k] + fr.u[k] * q[0] + fr.v[k] * q[1] + fr.n[k] * t;
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
  if (hi[2] <= z0 || lo[2] >= z1) return true;
  const P_ = F.filter(Boolean);
  return [0, 1].some(k => hi[k] <= Math.min(...P_.map(f => f.a[k])) || lo[k] >= Math.max(...P_.map(f => f.a[k])));
}
/**
 * One channel against a piece of a wall (passPrism): the two rings of its outline on the side faces it enters and leaves by.
 * @param {object} c channel (a cut of wallPassCuts)
 * @param {Array<object|null>} F side faces of the piece { a, b, L, t, n, holes }; the holes of the channel are added to its two faces
 * @param {number} z0 bottom of the piece
 * @param {number} z1 top of the piece
 * @param {number} M a hole stays this far from the edges of its face, mm
 * @returns {object|number|null} { In, Out, o, d } — the rings; 0 — the channel does not touch the piece; null — it cannot be cut
 *   directly (across an edge, ends inside, overlaps another hole)
 */
function passTube(c, F, z0, z1, M) {
  const N = F.length;
  {
    if (passClear(c, F, z0, z1)) return 0;
    const fr = c.fr,
      d = fr.n;
    let fin = -1,
      fout = -1,
      miss = 0,
      floor = false;
    const In = [],
      Out = [];
    for (const q of c.poly) {
      const V = [
        fr.o[0] + fr.u[0] * q[0] + fr.v[0] * q[1],
        fr.o[1] + fr.u[1] * q[0] + fr.v[1] * q[1],
        fr.o[2] + fr.u[2] * q[0] + fr.v[2] * q[1]
      ];
      let tin = -1e18,
        tout = 1e18,
        ki = -1,
        ko = -1;
      for (let i = 0; i < N; i++) {
        const f = F[i];
        if (!f) continue;
        const den = d[0] * f.n[0] + d[1] * f.n[1],
          num = (f.a[0] - V[0]) * f.n[0] + (f.a[1] - V[1]) * f.n[1];
        if (Math.abs(den) < 1e-9) {
          if (num < 0) tin = 1e18; // outside this face all the way
          continue;
        }
        const t = num / den;
        if (den < 0) {
          if (t > tin) {
            tin = t;
            ki = i;
          }
        } else if (t < tout) {
          tout = t;
          ko = i;
        }
      }
      if (tin >= tout || tout < c.t0 || tin > c.t1) {
        // this line of the channel misses the piece
        miss++;
        continue;
      }
      // the channel ends inside the piece: a blind hole of a row has a floor there, any other one is left to the solids
      const blind = c.row && tin >= c.t0 && tout > c.t1;
      if (!blind && (tin < c.t0 || tout > c.t1)) return null;
      if (blind) {
        if (fin >= 0 && (!floor || fin !== ki)) return null;
        floor = true;
        fin = ki;
        fout = -2;
        In.push([V[0] + d[0] * tin, V[1] + d[1] * tin, V[2] + d[2] * tin]);
        Out.push([V[0] + d[0] * c.t1, V[1] + d[1] * c.t1, V[2] + d[2] * c.t1]);
        continue;
      }
      if (floor) return null;
      if (fin < 0) {
        fin = ki;
        fout = ko;
      } else if (fin !== ki || fout !== ko) return null;
      In.push([V[0] + d[0] * tin, V[1] + d[1] * tin, V[2] + d[2] * tin]);
      Out.push([V[0] + d[0] * tout, V[1] + d[1] * tout, V[2] + d[2] * tout]);
    }
    if (miss === c.poly.length) return 0;
    if (miss || fin < 0 || (fout < 0 && !floor)) return null;
    // the holes on the faces: along the face (s) and by height, clear of the edges
    const onFace = (f, ring) => {
      // each point of the hole keeps its 3D point: the face and the wall of the channel share their vertices exactly
      const H = ring.map(g => {
        const q = [(g[0] - f.a[0]) * f.t[0] + (g[1] - f.a[1]) * f.t[1], g[2]];
        q.p3 = g;
        return q;
      });
      const s = H.map(g => g[0]),
        z = H.map(g => g[1]);
      // the hole of a row is set into a rectangle with a margin (passRowTris)
      const G = c.row ? ROW_MARGIN : 0;
      const h = {
        H,
        s0: Math.min(...s) - G,
        s1: Math.max(...s) + G,
        z0: Math.min(...z) - G,
        z1: Math.max(...z) + G,
        row: !!c.row,
        vert: !!(c.row && c.row.q.vert)
      };
      if (h.s0 < M || h.s1 > f.L - M || h.z0 < z0 + M || h.z1 > z1 - M) return null;
      if (f.holes.some(o => h.s0 < o.s1 + M && h.s1 > o.s0 - M && h.z0 < o.z1 + M && h.z1 > o.z0 - M)) return null;
      return h;
    };
    const hi = onFace(F[fin], In),
      ho = hi && (floor ? hi : onFace(F[fout], Out));
    if (!hi || !ho) return null;
    F[fin].holes.push(hi);
    if (!floor) F[fout].holes.push(ho);
    return { In, Out, hs: [hi, ho], o: fr.o, d, floor, row: !!c.row, end: c.row ? c.row.end : 0 };
  }
}
/** Draws a piece of a wall with the holes of its channels (the faces `F` with their holes, the rings `tubes`): see passPrism. */
function passPrismDraw(mb, poly, z0, z1, col, F, tubes) {
  const N = poly.length;
  const C_ = k => (typeof col === 'string' ? col : col[k]);
  // a face with several holes is drawn in strips, one hole in each; the ends of the seams between the strips are vertices of the
  // caps too, so the surface stays closed
  for (const f of F) {
    if (!f) continue;
    f.strips = faceStrips(f, z0, z1);
    f.seams = f.strips.slice(1).map(q => q.s0);
    f.at = g =>
      g.p3 || (g[0] === f.L ? [f.b[0], f.b[1], g[1]] : [f.a[0] + f.t[0] * g[0], f.a[1] + f.t[1] * g[0], g[1]]);
  }
  // the caps: a fan from the centroid, as prismL
  const cx = poly.reduce((t, q) => t + q[0], 0) / N,
    cy = poly.reduce((t, q) => t + q[1], 0) / N;
  for (const f of F) {
    if (!f) continue;
    const ss = [0, ...f.seams, f.L];
    for (let k = 0; k + 1 < ss.length; k++) {
      mb.tri3(C_('zp'), [cx, cy, z1], f.at([ss[k], z1]), f.at([ss[k + 1], z1]));
      mb.tri3(C_('zn'), [cx, cy, z0], f.at([ss[k + 1], z0]), f.at([ss[k], z0]));
    }
  }
  for (const f of F) {
    if (!f) continue;
    const k = f.n[1] > 0.6 ? 'yp' : f.n[1] < -0.6 ? 'yn' : 'xn';
    const at = f.at;
    if (!f.holes.length) {
      mb.tri3(C_(k), at([0, z0]), at([f.L, z0]), at([f.L, z1]));
      mb.tri3(C_(k), at([0, z0]), at([f.L, z1]), at([0, z1]));
      continue;
    }
    for (const t of stripTris(f.strips)) mb.tri3(C_(k), at(t[0]), at(t[1]), at(t[2]));
  }
  // the walls of the channels, facing into the hole
  const cw = passShade(C_('zp'));
  for (const t of tubes) {
    const n = t.In.length;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const a = t.In[k],
        b = t.In[j],
        c = t.Out[j],
        e = t.Out[k];
      const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        y = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
      const nr = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      // towards the axis of the channel
      const mid = [(a[0] + c[0]) / 2 - t.o[0], (a[1] + c[1]) / 2 - t.o[1], (a[2] + c[2]) / 2 - t.o[2]];
      const al = dot3(mid, t.d);
      let rad = [mid[0] - t.d[0] * al, mid[1] - t.d[1] * al, mid[2] - t.d[2] * al];
      // a row is not star-shaped round its axis: its outline runs one way, so all its walls take the side of the first one
      if (t.row) {
        t.sg = t.sg || Math.sign(dot3(nr, rad)) || 1;
        rad = [nr[0] * t.sg, nr[1] * t.sg, nr[2] * t.sg];
      }
      if (dot3(nr, rad) > 0) {
        mb.tri3(cw, a, e, c);
        mb.tri3(cw, a, c, b);
      } else {
        mb.tri3(cw, a, b, c);
        mb.tri3(cw, a, c, e);
      }
    }
    // the floor of a blind hole looks back along the axis: the two halves of the outline of a row face each other point by point
    if (t.floor) {
      const h = n / 2,
        O = t.Out;
      const put = (a, b, c) => {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const nr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (dot3(nr, nr) < 1e-9) return;
        dot3(nr, t.d) > 0 ? mb.tri3(cw, a, c, b) : mb.tri3(cw, a, b, c);
      };
      const e = t.end;
      for (let k = 0; k < h; k++) {
        const a = O[(e + k) % n],
          b = O[(e + k + 1) % n],
          c = O[(e + n - k - 1) % n],
          g = O[(e + n - k) % n];
        put(a, b, c);
        put(a, c, g);
      }
    }
  }
}
