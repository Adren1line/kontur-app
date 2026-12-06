/**
 * blocks/plumbing/pipe-bend
 *
 * Bend plan of the PE-Xc (and multilayer) pipes with the turns mode «auto»: every turn is a circular arc of the largest radius that fits, or a 90° elbow
 * where the arc cannot be made. The plan is computed for the whole document once per document version (`bendPlan`), so the neighbours are known:
 *  - the radius is not below Rmin = k·D (the table BEND_K, the pipe property `bendTool`: 'tool' with a guide / 'hand' by hand);
 *  - the tangents R·tan(θ/2) of the two turns at a segment fit into it (the ends at a port / another pipe keep a straight stub);
 *  - the arc keeps away from the walls (BEND_WALL_GAP from the face, or as far as the legs it replaces were) and from the other pipes;
 *  - the turns of the pipes that run side by side and turn together form a group with concentric radii: R(k) = R(inner) + the lateral offset of
 *    the pipe k, the inner ones that fall below Rmin become elbows (the sketch of the owner), the outer ones follow the outer contour;
 *  - a lone pipe takes the largest R that fits (the least pipe: the saving of a turn is R·(2·tan(θ/2) − θ)).
 * The radii of the groups are found by raising the level λ (the radius of the inner pipe) of every connected set of turns until a segment or an obstacle
 * stops it, then those groups are frozen and the others go on (max-min). Consumers: `pipeModules` (pipes.js), `fitTurns` / `fitTurnJob` (pipe-fit.js).
 */
import { S, documentState, visible } from '../../core/document.js';
import { inPoly, segPt } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { wallInfo } from '../building/index.js';
import { GOF_MAT, gofRmin, gofSpec } from './gofra-data.js';
import { fitEligible, fitGof } from './pipe-fit.js';
import { PSYS, pipeZ, pkind, plib, portAt } from './pipes.js';

/**
 * Minimal bend radius in outer diameters D by material: with a bend guide / by hand. Source: the task of the owner (5·D with a guide or by the
 * standard, up to 5–7·D by hand without a tool, 8·D taken as the safe value); the instructions of TECE / REHAU for PE-Xc and the multilayer pipes
 * give 5·D with a bend support. Check the catalogue of the chosen manufacturer. The names of the multilayer PE-Xc / PE-MDXc pipes are for the
 * materials added later (the table is the one place of these numbers).
 */
export const BEND_K = {
  'PE-Xc (PEX) сшитый полиэтилен': { tool: 5, hand: 8 },
  'PE-Xc многослойный (PE-Xc/EVOH)': { tool: 5, hand: 8 },
  'PE-MDXc многослойный': { tool: 5, hand: 8 },
  'Металлопластик PE-Al-PE': { tool: 5, hand: 8 },
  // corrugated stainless pipe: the upper estimate over DN 15–32 (annealed 80/32 = 2,5·D, not annealed 90/32 = 2,8·D); the exact radius of the size is `gofRmin` (gofra-data.js),
  // source: the catalogue of Stahlmann (ГК «ССТ»), see the knowledge base «Гофра нержавеющая — размеры»
  [GOF_MAT]: { tool: 2.5, hand: 2.8 }
};
/** The materials whose new pipes get the turns mode «auto» (PE-Xc and the multilayer PE-Xc); metal-plastic and PPR keep «elbow» by default. */
const BEND_AUTO_DEFAULT = /^PE-(Xc|MDXc)|^Нержавеющая гофра/;
/** Do the new pipes of the material get the turns mode «auto» (PE-Xc, multilayer PE-Xc, corrugated stainless): arcs by default, an elbow only where an arc does not fit. */
const bendAutoDefault = mat => BEND_AUTO_DEFAULT.test(mat || '');
/** Gap from the wall face to the pipe surface that an arc keeps (mm), unless the legs it replaces were nearer. */
const BEND_WALL_GAP = 50;
/** Gap between the surfaces of two pipes that an arc keeps (mm), unless the legs it replaces were nearer. */
const BEND_PIPE_GAP = 3;
/** What an elbow takes of a leg (the stop of the press sleeve and the elbow), mm; the exact stops are checked by `fitTurns`. */
const BND_ELB_STOP = 25;
/** The straight stub kept at a pipe end that sits on a port or on another pipe, mm. */
const BND_END_STUB = 30;
const BND_LAM_HI = 20000;

/** True when the pipe has the turns mode «auto» and can bend: PE-Xc / multilayer, flexible, not a sewer pipe, at least one turn. */
function bendAuto(e) {
  return (
    e.type === 'pipe' &&
    e.turns === 'auto' &&
    !!e.pts &&
    e.pts.length > 2 &&
    !!BEND_K[e.mat] &&
    pkind(e) !== 'sewer' &&
    plib(e).t === 'flex'
  );
}
/** Minimal bend radius of the pipe, mm: k·D by the material and the way of bending. */
export const bendRmin = e =>
  e.mat === GOF_MAT
    ? gofRmin(gofSpec(e.d), e.bendTool === 'tool' ? 'tool' : 'hand')
    : (BEND_K[e.mat] || BEND_K['PE-Xc (PEX) сшитый полиэтилен'])[e.bendTool === 'hand' ? 'hand' : 'tool'] * e.d;

/** Vector a − b (3D arrays). */
const bndSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Dot product of two 3D arrays. */
const bndDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Length of a 3D array. */
const bndLen = a => Math.hypot(a[0], a[1], a[2]);
/** Point a + u·t (3D arrays). */
const bndMad = (a, u, t) => [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t];
/** Unit vector of a 3D array (zero vector stays zero). */
const bndNrm = a => {
  const l = bndLen(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
/** Distance from the point p to the segment a–b in 3D. */
function bndSegDist(p, a, b) {
  const d = bndSub(b, a),
    L2 = bndDot(d, d);
  const t = L2 ? Math.max(0, Math.min(1, bndDot(bndSub(p, a), d) / L2)) : 0;
  return bndLen(bndSub(p, bndMad(a, d, t)));
}
/** Distance from the plan point (x, y) to a polygon (0 inside). */
function bndPolyDist(x, y, poly) {
  const p = { x, y };
  if (inPoly(p, poly)) return 0;
  let m = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const c = segPt(poly[j], poly[i], p);
    m = Math.min(m, Math.hypot(c.x - x, c.y - y));
  }
  return m;
}
/** Points of the arc of a turn of radius R (k + 1 points from the tangent point A to B). */
function bndArcPts(nd, R, k) {
  const A = bndMad(nd.q, nd.u, -R * nd.th);
  const n = bndNrm(bndSub(nd.w, [nd.u[0] * nd.cos, nd.u[1] * nd.cos, nd.u[2] * nd.cos]));
  const C = bndMad(A, n, R);
  const out = [];
  for (let j = 0; j <= k; j++) {
    const f = (nd.t * j) / k;
    out.push([
      C[0] - n[0] * R * Math.cos(f) + nd.u[0] * R * Math.sin(f),
      C[1] - n[1] * R * Math.cos(f) + nd.u[1] * R * Math.sin(f),
      C[2] - n[2] * R * Math.cos(f) + nd.u[2] * R * Math.sin(f)
    ]);
  }
  return out;
}
/** Points of the two legs the arc of radius R replaces (from the corner to the tangent points). */
function bndLegPts(nd, R) {
  const T = R * nd.th,
    out = [];
  for (const f of [0, 0.25, 0.5, 0.75, 1]) out.push(bndMad(nd.q, nd.u, -T * f), bndMad(nd.q, nd.w, T * f));
  return out;
}

/**
 * Does the arc of radius R of the turn nd keep clear of the walls and the pipes near it: not nearer than the gap, or than the legs it replaces.
 * Rof(node) — the current radius of a node (to skip the arc-state neighbours of its group).
 */
function bndArcClear(nd, R, Rof) {
  const arc = bndArcPts(nd, R, 8),
    leg = bndLegPts(nd, R),
    rr = nd.e.d / 2;
  for (const W of nd.cw) {
    let dA = Infinity;
    for (const p of arc) dA = Math.min(dA, bndPolyDist(p[0], p[1], W));
    dA -= rr;
    if (dA >= BEND_WALL_GAP) continue;
    let dL = Infinity;
    for (const p of leg) dL = Math.min(dL, bndPolyDist(p[0], p[1], W));
    if (dA < dL - rr - 0.5) return false;
  }
  for (const o of nd.co) {
    const mates = nd.mates.get(o.e);
    if (
      mates &&
      mates.some(m => (o.k === m.i - 1 || o.k === m.i) && Rof(m) > 0.5 && !(m.elbowOK && Rof(m) < m.rmin - 1e-3))
    )
      continue;
    let dA = Infinity;
    for (const p of arc) dA = Math.min(dA, bndSegDist(p, o.a, o.b));
    dA -= rr + o.r;
    if (dA >= BEND_PIPE_GAP) continue;
    let dL = Infinity;
    for (const p of leg) dL = Math.min(dL, bndSegDist(p, o.a, o.b));
    if (dA < dL - rr - o.r - 0.5) return false;
  }
  return true;
}

/** Straight stub kept at the end idx (0 or last) of a pipe: at a port or at another pipe, else 0. */
function bndEndStub(e, idx, pipes) {
  const p = e.pts[idx];
  if (portAt(p, 30, (PSYS[e.sys] || PSYS.hvs).g)) return BND_END_STUB;
  for (const o of pipes) {
    if (o === e) continue;
    for (let k = 0; k + 1 < o.pts.length; k++) {
      const c = segPt(o.pts[k], o.pts[k + 1], p);
      if (Math.hypot(c.x - p.x, c.y - p.y) < 20) return BND_END_STUB;
    }
  }
  return 0;
}

/**
 * Plan polygons of the visible walls, each with the box `bb` = [x0, y0, x1, y1] (an obstacle of the arcs of the bend plan and of the clips of the bends, see pipe-fit.js).
 * @returns {Array<Array<{x: number, y: number}> & {bb: number[]}>} the polygons (a wall without geometry is skipped)
 */
export function bendWalls() {
  const walls = [];
  for (const w of query('wall')) {
    if (!visible(w) || !w.a || !w.b) continue;
    try {
      const poly = wallInfo(w).poly;
      if (poly && poly.length > 2) {
        let x0 = Infinity,
          y0 = Infinity,
          x1 = -Infinity,
          y1 = -Infinity;
        for (const p of poly)
          ((x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (y0 = Math.min(y0, p.y)), (y1 = Math.max(y1, p.y)));
        poly.bb = [x0, y0, x1, y1];
        walls.push(poly);
      }
    } catch (err) {
      /* a wall without geometry is not an obstacle */
    }
  }
  return walls;
}
/**
 * Distance from the plan point (x, y) to a polygon (0 inside), mm.
 * @param {number} x
 * @param {number} y
 * @param {Array<{x: number, y: number}>} poly
 * @returns {number}
 */
export const bendPolyDist = (x, y, poly) => bndPolyDist(x, y, poly);
/** Builds the plan of the whole document: Map pipe id → Map vertex index → { R, elbow, rmin, th (tan θ/2), t (θ, rad) }. */
function bendSolve() {
  const plan = new Map();
  const pipes = S.ents.filter(e => e.type === 'pipe' && e.pts && e.pts.length > 1 && visible(e));
  const autos = pipes.filter(bendAuto);
  if (!autos.length) return plan;
  // obstacles: the walls (plan polygons) and the segments of the pipes
  const walls = bendWalls();
  const segs = [];
  for (const e of pipes) {
    const zs = pipeZ(e);
    for (let k = 0; k + 1 < e.pts.length; k++) {
      const a = [e.pts[k].x, e.pts[k].y, zs[k]],
        b = [e.pts[k + 1].x, e.pts[k + 1].y, zs[k + 1]];
      segs.push({
        e,
        k,
        a,
        b,
        r: e.d / 2,
        bb: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]
      });
    }
  }
  // the turns of the auto pipes and the segments between them
  const nodes = [],
    SEG = [];
  for (const e of autos) {
    const zs = pipeZ(e),
      n = e.pts.length;
    const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
    const L = [];
    for (let k = 0; k + 1 < n; k++) L.push(bndLen(bndSub(Q[k + 1], Q[k])));
    const rmin = bendRmin(e),
      cap = +e.bendMax > 0 ? +e.bendMax : Infinity,
      elbowFit = fitEligible(e) || fitGof(e);
    const mine = [];
    for (let i = 1; i < n - 1; i++) {
      if (L[i - 1] < 1 || L[i] < 1) continue;
      const u = bndNrm(bndSub(Q[i], Q[i - 1])),
        w = bndNrm(bndSub(Q[i + 1], Q[i]));
      const cos = Math.max(-1, Math.min(1, bndDot(u, w))),
        t = Math.acos(cos);
      if (t < (2 * Math.PI) / 180) continue;
      mine.push({
        e,
        i,
        t,
        cos,
        th: Math.tan(t / 2),
        u,
        w,
        q: Q[i],
        m: bndNrm(bndSub(w, u)),
        rmin,
        cap,
        elbowOK: elbowFit && Math.abs(cos) <= 0.07,
        delta: 0,
        g: -1,
        mates: new Map(),
        cw: [],
        co: []
      });
    }
    if (!mine.length) continue;
    const at = (i, j) => {
      let s = 0;
      for (let k = i; k < j; k++) s += L[k];
      return s;
    };
    SEG.push({ a: null, b: mine[0], avail: at(0, mine[0].i) - bndEndStub(e, 0, pipes) });
    for (let j = 0; j + 1 < mine.length; j++)
      SEG.push({ a: mine[j], b: mine[j + 1], avail: at(mine[j].i, mine[j + 1].i) });
    SEG.push({
      a: mine[mine.length - 1],
      b: null,
      avail: at(mine[mine.length - 1].i, n - 1) - bndEndStub(e, n - 1, pipes)
    });
    nodes.push(...mine);
  }
  // concentric groups: turns of the same angle and legs whose corners lie on one bisector
  const par = nodes.map((_, k) => k);
  const find = k => (par[k] === k ? k : (par[k] = find(par[k])));
  for (let a = 0; a < nodes.length; a++)
    for (let b = a + 1; b < nodes.length; b++) {
      const A = nodes[a],
        B = nodes[b];
      if (A.e === B.e || Math.abs(A.t - B.t) > 0.01 || bndDot(A.m, B.m) < 0.9995) continue;
      const d = bndSub(B.q, A.q);
      if (bndLen(d) > 3000) continue;
      const al = bndDot(d, A.m);
      if (bndLen(bndSub(d, [A.m[0] * al, A.m[1] * al, A.m[2] * al])) > 2) continue;
      const same = bndDot(A.u, B.u) > 0.999 && bndDot(A.w, B.w) > 0.999;
      const rev = bndDot(A.u, B.w) < -0.999 && bndDot(A.w, B.u) < -0.999;
      if (same || rev) par[find(a)] = find(b);
    }
  const groups = new Map();
  nodes.forEach((nd, k) => {
    const r = find(k);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(nd);
  });
  const G = [...groups.values()];
  G.forEach((list, gi) => {
    let s0 = Infinity;
    for (const nd of list) s0 = Math.min(s0, -bndDot(nd.q, nd.m));
    for (const nd of list) {
      nd.g = gi;
      nd.delta = (-bndDot(nd.q, nd.m) - s0) * Math.cos(nd.t / 2);
    }
    for (const nd of list)
      for (const o of list) {
        if (o === nd || o.e === nd.e) continue;
        if (!nd.mates.has(o.e)) nd.mates.set(o.e, []);
        nd.mates.get(o.e).push(o);
      }
  });
  // obstacles near every turn
  for (const nd of nodes) {
    let rho = 200;
    for (const sg of SEG) if (sg.a === nd || sg.b === nd) rho += Math.min(3000, Math.max(0, sg.avail));
    const b0 = [nd.q[0] - rho, nd.q[1] - rho, nd.q[0] + rho, nd.q[1] + rho];
    for (const W of walls)
      if (W.bb[0] <= b0[2] && W.bb[2] >= b0[0] && W.bb[1] <= b0[3] && W.bb[3] >= b0[1]) nd.cw.push(W);
    for (const s of segs) {
      if (s.e === nd.e && (s.k === nd.i - 1 || s.k === nd.i)) continue;
      if (s.bb[0] > b0[2] || s.bb[2] < b0[0] || s.bb[1] > b0[3] || s.bb[3] < b0[1]) continue;
      if (Math.abs((s.a[2] + s.b[2]) / 2 - nd.q[2]) > rho) continue;
      nd.co.push(s);
    }
  }
  // connected sets of groups (coupled by the segments)
  const gp = G.map((_, k) => k);
  const gf = k => (gp[k] === k ? k : (gp[k] = gf(gp[k])));
  for (const sg of SEG) if (sg.a && sg.b) gp[gf(sg.a.g)] = gf(sg.b.g);
  const comps = new Map();
  G.forEach((_, gi) => {
    const r = gf(gi);
    if (!comps.has(r)) comps.set(r, { groups: [], nodes: [], segs: [], maxDelta: 0 });
    comps.get(r).groups.push(gi);
  });
  for (const nd of nodes) {
    const c = comps.get(gf(nd.g));
    c.nodes.push(nd);
    c.maxDelta = Math.max(c.maxDelta, nd.delta);
  }
  for (const sg of SEG) comps.get(gf((sg.a || sg.b).g)).segs.push(sg);
  const lam = new Array(G.length).fill(0);
  for (const c of comps.values()) bendComponent(c, lam);
  // the plan of every pipe
  for (const nd of nodes) {
    const R = Math.min(nd.cap, Math.max(0, lam[nd.g] + nd.delta));
    if (!plan.has(nd.e.id)) plan.set(nd.e.id, new Map());
    plan.get(nd.e.id).set(nd.i, {
      R,
      elbow: nd.elbowOK && R < nd.rmin - 1e-3,
      rmin: nd.rmin,
      th: nd.th,
      t: nd.t
    });
  }
  return plan;
}

/** Violations of the constraints at the levels lam (by group): the set of the groups of the turns / segments that do not hold. */
function bendViol(c, lam) {
  const bad = new Set();
  const Rof = nd => Math.min(nd.cap, Math.max(0, lam[nd.g] + nd.delta));
  const cons = nd => {
    const r = Rof(nd);
    return nd.elbowOK && r < nd.rmin - 1e-3 ? BND_ELB_STOP : r * nd.th;
  };
  for (const sg of c.segs) {
    const used = (sg.a ? cons(sg.a) : 0) + (sg.b ? cons(sg.b) : 0);
    if (used > sg.avail + 1e-4) {
      if (sg.a) bad.add(sg.a.g);
      if (sg.b) bad.add(sg.b.g);
    }
  }
  for (const nd of c.nodes) {
    const r = Rof(nd);
    if (r < 1 || (nd.elbowOK && r < nd.rmin - 1e-3) || bad.has(nd.g)) continue;
    if (!bndArcClear(nd, r, Rof)) bad.add(nd.g);
  }
  return bad;
}
/** Finds the levels of the groups of one connected set: the largest λ for all, freeze the groups that stop there, go on with the rest. */
function bendComponent(c, lam) {
  const free = new Set(c.groups);
  const mk = L => {
    const a = lam.slice();
    for (const g of free) a[g] = L;
    return a;
  };
  const lo0 = -c.maxDelta - 1;
  while (free.size) {
    if (bendViol(c, mk(lo0)).size) {
      for (const g of free) lam[g] = lo0;
      break;
    }
    let lo = lo0,
      hi = BND_LAM_HI;
    if (!bendViol(c, mk(hi)).size) lo = hi;
    else
      for (let it = 0; it < 48; it++) {
        const m = (lo + hi) / 2;
        if (bendViol(c, mk(m)).size) hi = m;
        else lo = m;
      }
    const snap = Math.round((lo + 2e-6) * 1000) / 1000;
    if (snap > lo && !bendViol(c, mk(snap)).size) lo = snap;
    const V = lo >= BND_LAM_HI ? new Set(free) : bendViol(c, mk(lo + 1e-3));
    let any = false;
    for (const g of V)
      if (free.has(g)) {
        lam[g] = lo;
        free.delete(g);
        any = true;
      }
    if (!any)
      for (const g of [...free]) {
        lam[g] = lo;
        free.delete(g);
      }
  }
}

const BND_CACHE = { v: -1, map: new Map() };
/** The bend plan of an auto pipe: Map vertex index → { R, elbow, rmin, th, t }, or null (not an auto pipe, or not in the document). */
export function bendPlan(e) {
  if (!bendAuto(e)) return null;
  if (BND_CACHE.v !== documentState.docVer) {
    BND_CACHE.v = documentState.docVer;
    try {
      BND_CACHE.map = bendSolve();
    } catch (err) {
      console.error('bendSolve', err);
      BND_CACHE.map = new Map();
    }
  }
  return BND_CACHE.map.get(e.id) || null;
}
/** Part of the 3D key of a pipe: the radii and elbows of its «auto» turns (they depend on the neighbours, not only on the pipe). */
export function bendKey(e) {
  const pl = bendPlan(e);
  return pl ? [...pl].map(([i, v]) => [i, Math.round(v.R * 10), v.elbow ? 1 : 0]) : 0;
}
