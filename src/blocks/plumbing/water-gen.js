/**
 * blocks/plumbing/water-gen
 *
 * Water supply generator: radial lines from the outlets of a water manifold to the cold / hot water connections of the
 * fixtures (one line per fixture connection, as a manifold system is laid).
 * - Each line goes down from the outlet to the floor, runs in the floor and rises to the connection.
 * - The route is searched on a 50 mm grid (A*, straights and 90° turns, a turn costs extra): walls are crossed only
 *   where needed and at right angles, floor-standing fixtures, baths, trays, installations are not crossed, furniture
 *   and wall-hung fixtures are avoided, the runs keep to the walls.
 * - A framed wall (plasterboard) is crossed between the studs that must stay — under a joint of the sheets, at an opening, at an
 *   adjoining wall (building stayStuds); an ordinary stud gives way itself. The rise to a connection stays right under it.
 * - Lines laid before are not crossed or overlapped; running next to them is cheaper — lines go side by side in
 *   corridors (and get modular clips), which is tidy and shorter in total than separate detours.
 * - Pipe: PE-Xc (PEX) Ø16 (Ø20 for outlets marked 20) — bent at the turns, no fittings in the floor.
 * Generated pipes carry gen: 'water' — running the command again replaces them.
 */
import { S, visible } from '../../core/document.js';
import { P, dist, dot, fmtNum, inPoly, segPt, segSeg, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, entsSplice, newId } from '../../core/model-api.js';
import { asmAutoBlock } from '../assembly/index.js';
import { FRAME_GAP, distToPoly, stayStuds, wallInfo } from '../building/index.js';
import { defineTools, selEnts } from '../commands/index.js';
import { log } from '../uikit/index.js';
import { FIXK } from './fixtures.js';
import { mfAutoWater, mfOutFix } from './manifold.js';
import { PSYS, portsOf } from './pipes.js';
import { sewObstacles } from './sewer-gen.js';

const WG_CELL = 50,
  WG_Z = 40;
/** Insulation of the generated lines, mm a side. */
export const WG_INS = { hvs: 4, gvs: 9 };
/** The cost of a cell of a framed wall where the line would come on a stud that must stay (an ordinary cell of a wall — 30). */
const WG_STUD = 300;
/** What a cell costs more where the line would lie on another one, along it. */
const WG_ON = 200;
/** What a turn costs more when it is too near to another one or to an end of the line. */
const WG_TIGHT = 3000;
/** The outer diameter of the line from the outlet o. */
const wgDia = o => (o.d >= 20 ? 20 : 16);
const DIR4 = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1]
];
/** Fixture connections (cold / hot) not yet reached by a pipe. */
function waterPoints(fixes) {
  // generated lines that stay (a run for chosen fixtures) count as connections too
  const own = new Set(fixes.map(f => f.id));
  const pipes = S.ents.filter(e => e.type === 'pipe' && (e.gen !== 'water' || (e.fid != null && !own.has(e.fid))));
  const used = q =>
    pipes.some(
      e =>
        (e.sys === q.s || PSYS[e.sys]?.g === PSYS[q.s]?.g) &&
        [e.pts[0], e.pts[e.pts.length - 1]].some(p => dist(p, q.p) < 60)
    );
  const out = [];
  for (const f of fixes) {
    if (f.type !== 'fix' || !visible(f) || f.kind === 'manifold' || !FIXK[f.kind] || FIXK[f.kind].src) continue;
    for (const q of portsOf(f)) if ((q.s === 'hvs' || q.s === 'gvs') && !used(q)) out.push({ q, fix: f });
  }
  return out;
}
/** Outlets of the water manifolds: {p, z, sys, d, mf, k} — free ones. */
function manifoldOutlets() {
  const out = [];
  for (const m of S.ents) {
    if (m.type !== 'fix' || m.kind !== 'manifold' || !visible(m)) continue;
    if (m.cfg && m.cfg.type && m.cfg.type !== 'water') continue;
    for (const q of portsOf(m)) {
      if (q.s !== 'hvs' && q.s !== 'gvs') continue;
      if (/ввод/i.test(q.n || '')) continue;
      const k = +((q.n || '').match(/вых\.\s*(\d+)/) || [])[1] || 0;
      out.push({ p: q.p, z: q.z, sys: q.s, d: q.d || 16, mf: m, k });
    }
  }
  return out;
}
/** Cells outside the building: a coarse raster of the walls (200 mm), flooded from its border. */
function wgOutside(obs) {
  const walls = obs.filter(o => o.cls === 'wall');
  if (walls.length < 3) return null;
  const C = 200;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const o of walls)
    for (const p of o.poly) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  const ox = x0 - 2 * C,
    oy = y0 - 2 * C,
    nx = Math.ceil((x1 - ox) / C) + 3,
    ny = Math.ceil((y1 - oy) / C) + 3;
  if (nx * ny > 4e6) return null;
  const W = new Uint8Array(nx * ny),
    out = new Uint8Array(nx * ny);
  for (const o of walls) {
    let bx0 = Infinity,
      by0 = Infinity,
      bx1 = -Infinity,
      by1 = -Infinity;
    for (const p of o.poly) {
      bx0 = Math.min(bx0, p.x);
      by0 = Math.min(by0, p.y);
      bx1 = Math.max(bx1, p.x);
      by1 = Math.max(by1, p.y);
    }
    for (let j = Math.floor((by0 - oy) / C) - 1; j <= Math.ceil((by1 - oy) / C) + 1; j++)
      for (let i = Math.floor((bx0 - ox) / C) - 1; i <= Math.ceil((bx1 - ox) / C) + 1; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const p = P(ox + (i + 0.5) * C, oy + (j + 0.5) * C);
        if (inPoly(p, o.poly) || distToPoly(p, o.poly) < C * 0.75) W[j * nx + i] = 1;
      }
  }
  const st = [];
  for (let i = 0; i < nx; i++) st.push(i, (ny - 1) * nx + i);
  for (let j = 0; j < ny; j++) st.push(j * nx, j * nx + nx - 1);
  while (st.length) {
    const k = st.pop();
    if (out[k] || W[k]) continue;
    out[k] = 1;
    const i = k % nx,
      j = (k / nx) | 0;
    if (i > 0) st.push(k - 1);
    if (i < nx - 1) st.push(k + 1);
    if (j > 0) st.push(k - nx);
    if (j < ny - 1) st.push(k + nx);
  }
  return { ox, oy, nx, ny, C, out };
}
/**
 * The places along the framed walls a line may not cross at: the studs that must stay with the line and its clearance round them.
 * @param {object[]} obs obstacles (sewObstacles)
 * @returns {Map<number, {u:object, a:object, b:object, xs:number[][]}>} id of the wall → its axis and the stretches [x0, x1] of the studs at the height of the lines
 */
function wgStuds(obs) {
  const out = new Map();
  for (const o of obs) {
    if (o.cls !== 'wall') continue;
    const z = WG_Z - (+o.e.z || 0);
    const xs = stayStuds(o.e)
      .filter(s => s.z0 < z && s.z1 > z)
      .map(s => [s.x0, s.x1]);
    if (xs.length) out.set(o.e.id, { u: wallInfo(o.e).u, a: o.e.a, b: o.e.b, xs });
  }
  return out;
}
/** Does the run a–b with its half width cross a framed wall on a stud that must stay (studs — wgStuds). */
function wgOnStud(studs, a, b, half) {
  for (const s of studs.values()) {
    const X = segSeg(a, b, s.a, s.b);
    if (!X) continue;
    const x = dot(sub(X, s.a), s.u);
    if (s.xs.some(q => x > q[0] - half && x < q[1] + half)) return true;
  }
  return false;
}
/**
 * The grid of one search.
 * @param {object[]} obs obstacles
 * @param {object[]} pts the ends of the line: its first and last runs go exactly through them
 * @param {{a:object,b:object}[]} keep the runs laid before
 * @param {object|null} OUT the cells outside the building (wgOutside)
 * @param {Map} studs the studs that must stay (wgStuds)
 * @param {number} half half the line with its insulation and the clearance to a stud, mm
 */
function wgGrid(obs, pts, keep, OUT, studs, half) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const m = 1500;
  const ox = x0 - m,
    oy = y0 - m;
  const nx = Math.ceil((x1 + m - ox) / WG_CELL) + 1,
    ny = Math.ceil((y1 + m - oy) / WG_CELL) + 1;
  const N = nx * ny;
  const cost = new Float32Array(N).fill(1.8),
    block = new Uint8Array(N),
    wall = new Uint8Array(N),
    stud = new Uint8Array(N);
  const cx = i => ox + i * WG_CELL,
    cy = j => oy + j * WG_CELL;
  // the rows and the columns of the ends: the runs there are moved onto the exact points (wgSearch)
  const ex = new Map(pts.map(p => [Math.round((p.x - ox) / WG_CELL), p.x])),
    ey = new Map(pts.map(p => [Math.round((p.y - oy) / WG_CELL), p.y]));
  for (const o of obs) {
    const st = o.cls === 'wall' && studs.get(o.e.id);
    let bx0 = Infinity,
      by0 = Infinity,
      bx1 = -Infinity,
      by1 = -Infinity;
    for (const p of o.poly) {
      bx0 = Math.min(bx0, p.x);
      by0 = Math.min(by0, p.y);
      bx1 = Math.max(bx1, p.x);
      by1 = Math.max(by1, p.y);
    }
    const pad = 260;
    const i0 = Math.max(0, Math.floor((bx0 - pad - ox) / WG_CELL)),
      i1 = Math.min(nx - 1, Math.ceil((bx1 + pad - ox) / WG_CELL)),
      j0 = Math.max(0, Math.floor((by0 - pad - oy) / WG_CELL)),
      j1 = Math.min(ny - 1, Math.ceil((by1 + pad - oy) / WG_CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const p = P(cx(i), cy(j)),
          k = j * nx + i;
        const ins = inPoly(p, o.poly),
          d = ins ? 0 : distToPoly(p, o.poly);
        if (o.cls === 'wall') {
          if (ins || d < 15) {
            wall[k] = 1;
            if (st) {
              const x = dot(sub(P(ex.get(i) ?? p.x, ey.get(j) ?? p.y), st.a), st.u);
              if (st.xs.some(q => x > q[0] - half && x < q[1] + half)) stud[k] = 1;
            }
          } else if (d < 200 && cost[k] > 1) cost[k] = 1; // along a wall
        } else if (ins || d < 20) {
          if (o.cls === 'hard') block[k] = 1;
          else cost[k] = Math.max(cost[k], 6);
        }
      }
  }
  // outside the building: closed (an outdoor detour is never a route). The coarse map seeds it, a fine flood up to
  // the wall faces finishes it.
  if (OUT) {
    const st = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = Math.floor((cx(i) - OUT.ox) / OUT.C),
          b = Math.floor((cy(j) - OUT.oy) / OUT.C);
        if (a < 0 || b < 0 || a >= OUT.nx || b >= OUT.ny || OUT.out[b * OUT.nx + a]) st.push(j * nx + i);
      }
    const out = new Uint8Array(N);
    while (st.length) {
      const k = st.pop();
      if (out[k] || wall[k]) continue;
      out[k] = 1;
      block[k] = 1;
      const i = k % nx;
      if (i > 0) st.push(k - 1);
      if (i < nx - 1) st.push(k + 1);
      if (k >= nx) st.push(k - nx);
      if (k < N - nx) st.push(k + nx);
    }
  }
  // lines laid before: crossing one costs a lot and goes straight across, the cells next to them are a cheap corridor
  const taken = new Uint8Array(N);
  for (const s of keep) {
    const L = dist(s.a, s.b),
      n = Math.max(1, Math.ceil(L / (WG_CELL / 2)));
    for (let t = 0; t <= n; t++) {
      const i = Math.round((s.a.x + ((s.b.x - s.a.x) * t) / n - ox) / WG_CELL),
        j = Math.round((s.a.y + ((s.b.y - s.a.y) * t) / n - oy) / WG_CELL);
      if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1) continue;
      // which way the line goes there: 1 — along x, 2 — along y (both bits — a turn)
      taken[j * nx + i] |= Math.abs(s.b.x - s.a.x) >= Math.abs(s.b.y - s.a.y) ? 1 : 2;
    }
  }
  for (let k = 0; k < N; k++)
    if (taken[k]) cost[k] = 24;
    else if (!block[k] && !wall[k]) {
      const i = k % nx,
        j = (k / nx) | 0;
      if (
        i > 0 &&
        i < nx - 1 &&
        j > 0 &&
        j < ny - 1 &&
        (taken[k - 1] || taken[k + 1] || taken[k - nx] || taken[k + nx])
      )
        cost[k] = Math.min(cost[k], 0.75);
    }
  return { ox, oy, nx, ny, cost, block, wall, stud, taken, cx, cy };
}
function wgClear(G, p, R) {
  const i0 = Math.max(0, Math.floor((p.x - R - G.ox) / WG_CELL)),
    i1 = Math.min(G.nx - 1, Math.ceil((p.x + R - G.ox) / WG_CELL)),
    j0 = Math.max(0, Math.floor((p.y - R - G.oy) / WG_CELL)),
    j1 = Math.min(G.ny - 1, Math.ceil((p.y + R - G.oy) / WG_CELL));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++)
      if (Math.hypot(G.cx(i) - p.x, G.cy(j) - p.y) <= R) {
        const k = j * G.nx + i;
        if (G.block[k] === 1) G.block[k] = 0;
        G.wall[k] = 0;
      }
}
/**
 * The length of a jog that holds the arcs of both its turns of a pipe of the diameter d, mm: 2 × 5·D (BEND_K, pipe-bend.js) and between them the straight
 * stretch of the clip of a bend (pipe-fit.js); a run is up to half a cell shorter after the search.
 */
const wgJog = d => 10 * d + 60;
/**
 * Removes the short jog at the start of a route (a leg shorter than 120 mm between the port and the first turn, followed by a leg across it and a third one
 * along the first): the second leg is moved onto the line of the port, so the pipe has no two turns closer than an elbow needs (PE-Xc turns, pipe-bend.js).
 * Where that line comes on a stud that must stay or on another line, the jog is made longer instead, so that its turns fit.
 * @param {object[]} v the points of the route
 * @param {(a:object,b:object)=>boolean} onStud would a run cross a framed wall on a stud that must stay
 * @param {(v:object[])=>number} near how much the route gets in the way of the other lines (the price of a place)
 * @param {number} jog the least length of a jog with two arcs, mm (wgJog)
 */
function wgDejog(v, onStud, near, jog) {
  if (v.length < 4) return v;
  const [a, b, c, d] = v;
  const t1 = sub(b, a),
    t2 = sub(c, b),
    t3 = sub(d, c);
  const l1 = Math.hypot(t1.x, t1.y);
  if (l1 < 1 || l1 >= jog || Math.abs(dot(t1, t2)) > 1e-6) return v;
  const l3 = Math.hypot(t3.x, t3.y);
  if (l3 < 1 || Math.abs(t1.x * t3.y - t1.y * t3.x) > 1e-6) return v;
  const u = P(t1.x / l1, t1.y / l1),
    sg = Math.sign(dot(t1, t3));
  /** The route with the second leg k mm from the port along the first one. */
  const at = k => [
    a,
    ...(k ? [P(a.x + u.x * k, a.y + u.y * k)] : []),
    P(c.x + u.x * (k - l1), c.y + u.y * (k - l1)),
    ...v.slice(3)
  ];
  // the third leg would become too short (or turn back)
  const long = k => l3 + sg * (l1 - k) >= 60;
  const straight = !onStud(a, at(0)[1]),
    was = near(v);
  if (straight && (l1 >= 120 || !long(0))) return v;
  if (straight && near(at(0)) <= was) return at(0);
  for (let k = jog - 60; k <= 3 * jog; k += 10)
    for (const q of [k, -k]) {
      const n = at(q);
      if (long(q) && !onStud(n[1], n[2]) && near(n) <= was) return n;
    }
  return straight ? at(0) : v;
}
/** How much the route v gets in the way of the lines laid beside it: a crossing — 1, a run closer than the step of the grid along another one — 10. */
function wgNear(v, others) {
  let n = 0;
  for (let i = 0; i + 1 < v.length; i++)
    for (const o of others)
      for (let j = 0; j + 1 < o.length; j++) {
        const [a, b, c, d] = [v[i], v[i + 1], o[j], o[j + 1]];
        if (segSeg(a, b, c, d)) n++;
        else if (
          Math.min(...[a, b].map(p => dist(segPt(c, d, p), p)), ...[c, d].map(p => dist(segPt(a, b, p), p))) <
          WG_CELL - 5
        )
          n += 10;
      }
  return n;
}
/** A* with 4 directions and a turn cost (jog — nearer to another turn or to an end a turn is dear, wgJog); wall cells cost a lot and only straight through. */
function wgSearch(G, a, b, jog) {
  const { nx, ny, cost, block, wall, stud } = G;
  const si = Math.round((a.x - G.ox) / WG_CELL),
    sj = Math.round((a.y - G.oy) / WG_CELL),
    gi = Math.round((b.x - G.ox) / WG_CELL),
    gj = Math.round((b.y - G.oy) / WG_CELL);
  const NS = nx * ny * 4;
  const g = new Float32Array(NS).fill(Infinity),
    from = new Int32Array(NS).fill(-1);
  const H = [];
  const push = (f, s) => {
    H.push([f, s]);
    let i = H.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (H[p][0] <= H[i][0]) break;
      [H[p], H[i]] = [H[i], H[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = H[0],
      last = H.pop();
    if (H.length) {
      H[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        if (l < H.length && H[l][0] < H[m][0]) m = l;
        if (r < H.length && H[r][0] < H[m][0]) m = r;
        if (m === i) break;
        [H[m], H[i]] = [H[i], H[m]];
        i = m;
      }
    }
    return top;
  };
  /** Is a turn in the state s (the cell i, j) nearer than the jog to the turn before it or to an end of the line: the arcs of both do not fit. */
  const N = Math.ceil(jog / WG_CELL);
  const tight = (s, i, j) => {
    if (Math.abs(i - gi) + Math.abs(j - gj) < N) return true;
    for (let k = 0; k < N; k++) {
      const q = from[s];
      if (q < 0 || (q & 3) !== (s & 3)) return true;
      s = q;
    }
    return false;
  };
  const h = (i, j) => (Math.abs(i - gi) + Math.abs(j - gj)) * WG_CELL * 0.75;
  const c0 = sj * nx + si;
  for (let d = 0; d < 4; d++) {
    g[c0 * 4 + d] = 0;
    push(h(si, sj), c0 * 4 + d);
  }
  let best = -1,
    it = 0;
  while (H.length && it++ < 3e6) {
    const [f, s] = pop();
    const c = s >> 2,
      d = s & 3;
    const i = c % nx,
      j = (c / nx) | 0;
    if (f - h(i, j) > g[s] + 1e-3) continue;
    if (i === gi && j === gj) {
      best = s;
      break;
    }
    for (let nd = 0; nd < 4; nd++) {
      if ((nd + 2) % 4 === d) continue;
      // a wall is crossed straight: no turning inside it
      if (nd !== d && (wall[c] || G.taken[c])) continue;
      const ni = i + DIR4[nd][0],
        nj = j + DIR4[nd][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const nc = nj * nx + ni;
      if (block[nc] && !(ni === gi && nj === gj)) continue;
      // along a line laid before, on it — not a crossing: dearer than a long way round
      const on = G.taken[nc] & (nd % 2 ? 2 : 1);
      const step =
        WG_CELL * ((stud[nc] ? WG_STUD : wall[nc] ? 30 : cost[nc]) + (on ? WG_ON : 0)) +
        (nd !== d ? 260 + (tight(s, i, j) ? WG_TIGHT : 0) : 0);
      const ns = nc * 4 + nd,
        ng = g[s] + step;
      if (ng < g[ns]) {
        g[ns] = ng;
        from[ns] = s;
        push(ng + h(ni, nj), ns);
      }
    }
  }
  if (best < 0) return null;
  const cells = [];
  for (let s = best; s >= 0; s = from[s]) cells.push(s);
  cells.reverse();
  const pt = s => P(G.cx((s >> 2) % nx), G.cy(((s >> 2) / nx) | 0));
  const v = [P(a.x, a.y)];
  for (let k = 1; k < cells.length - 1; k++) if ((cells[k + 1] & 3) !== (cells[k] & 3)) v.push(pt(cells[k]));
  v.push(P(b.x, b.y));
  // the end pieces are moved onto the exact points: the line of the first / last run passes through the point,
  // the run next to it keeps its direction
  const snap = (k, q) => {
    const o = k === 1 ? v[0] : v[v.length - 1];
    if (Math.abs(v[k].x - o.x) >= Math.abs(v[k].y - o.y)) v[k] = P(v[k].x, q.y);
    else v[k] = P(q.x, v[k].y);
  };
  if (v.length >= 4) {
    snap(1, v[0]);
    snap(v.length - 2, v[v.length - 1]);
  } else if (v.length === 3) {
    // one turn: the corner takes x from one end and y from the other
    const hz = Math.abs(v[1].x - v[0].x) >= Math.abs(v[1].y - v[0].y);
    v[1] = hz ? P(v[2].x, v[0].y) : P(v[0].x, v[2].y);
  } else if (Math.abs(a.x - b.x) > 1 && Math.abs(a.y - b.y) > 1) {
    // a straight run between slightly offset points: a jog in the middle
    const hz = Math.abs(a.x - b.x) >= Math.abs(a.y - b.y),
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    v.splice(1, 0, ...(hz ? [P(mx, a.y), P(mx, b.y)] : [P(a.x, my), P(b.x, my)]));
  }
  return v.filter((p, k) => k === 0 || dist(p, v[k - 1]) > 1);
}
export function waterGenerate(opts = {}) {
  // the manual variant of the water supply is active (an assembly, blocks/assembly): the auto route is not laid
  if (asmAutoBlock('water')) return { err: asmAutoBlock('water') };
  const fixes = opts.fixes || S.ents.filter(e => e.type === 'fix');
  pushUndo();
  // a run for chosen fixtures replaces only their own lines; the lines of the others stay and keep their outlets
  const scope = opts.fixes ? new Set(opts.fixes.map(f => f.id)) : null;
  for (let i = S.ents.length - 1; i >= 0; i--)
    if (S.ents[i].type === 'pipe' && S.ents[i].gen === 'water' && (!scope || scope.has(S.ents[i].fid)))
      entsSplice(i, 1);
  let outs = manifoldOutlets();
  if (scope) {
    const kept = S.ents.filter(e => e.type === 'pipe' && e.gen === 'water');
    outs = outs.filter(o => !kept.some(e => [e.pts[0], e.pts[e.pts.length - 1]].some(q => dist(q, o.p) < 60)));
  }
  const pts = waterPoints(fixes);
  // a single water manifold without enough outlets is re-laid radially: one outlet per fixture connection
  const mfs = [...new Set(outs.map(o => o.mf))];
  const need = s => pts.filter(w => w.q.s === s).length,
    have = s => outs.filter(o => o.sys === s).length;
  if (mfs.length === 1 && (need('hvs') > have('hvs') || need('gvs') > have('gvs'))) {
    mfAutoWater(mfs[0]);
    outs = manifoldOutlets();
  }
  if (!outs.length)
    return {
      err: 'Нет коллектора водоснабжения — поставьте его (Сантехприбор → Коллекторный узел, тип «Водоснабжение»)'
    };
  if (!pts.length) return { err: 'Нет приборов с неподключёнными точками ХВС / ГВС' };
  const obs = sewObstacles().filter(o => visible(o.e));
  const OUT = wgOutside(obs),
    studs = wgStuds(obs);
  const free = { hvs: outs.filter(o => o.sys === 'hvs'), gvs: outs.filter(o => o.sys === 'gvs') };
  const lines = [],
    warn = [];
  // the farthest points first: the long lines lay the corridors, the near ones join them
  const mfc = outs[0].p;
  pts.sort((a, b) => dist(b.q.p, mfc) - dist(a.q.p, mfc));
  for (const w of pts) {
    const list = free[w.q.s];
    if (!list.length) {
      warn.push(`${FIXK[w.fix.kind].n}: на коллекторе нет свободного выхода ${PSYS[w.q.s].n}`);
      continue;
    }
    // an outlet assigned to this fixture, else the nearest free one
    const named = list.find(o => mfOutFix(o.mf, o.sys, o.k) === w.fix.id);
    const o = named || list.slice().sort((a, b) => dist(a.p, w.q.p) - dist(b.p, w.q.p))[0];
    list.splice(list.indexOf(o), 1);
    const keep = lines.flatMap(l => l.v.slice(1).map((p, i) => ({ a: l.v[i], b: p })));
    const G = wgGrid(
      obs.filter(x => x.e !== w.fix && x.e !== o.mf),
      [o.p, w.q.p],
      keep,
      OUT,
      studs,
      wgDia(o) / 2 + WG_INS[o.sys] + FRAME_GAP.keep
    );
    wgClear(G, o.p, 120);
    wgClear(G, w.q.p, 120);
    const v = wgSearch(G, o.p, w.q.p, wgJog(wgDia(o)));
    if (!v) {
      warn.push(`${FIXK[w.fix.kind].n}: трасса не найдена — проверьте, не закрыт ли прибор со всех сторон`);
      continue;
    }
    lines.push({ v, o, w });
  }
  const pipes = [];
  for (const L of lines) {
    const d = wgDia(L.o);
    const onStud = (a, b) => wgOnStud(studs, a, b, d / 2 + WG_INS[L.o.sys] + FRAME_GAP.keep);
    const others = lines.filter(q => q !== L).map(q => q.v),
      near = v => wgNear(v, others);
    L.v = wgDejog(wgDejog(L.v.slice(), onStud, near, wgJog(d)).reverse(), onStud, near, wgJog(d)).reverse();
    const a0 = P(L.v[0].x, L.v[0].y),
      a1 = P(L.v[0].x, L.v[0].y),
      b1 = P(L.v[L.v.length - 1].x, L.v[L.v.length - 1].y),
      b0 = P(b1.x, b1.y);
    a0.z = L.o.z;
    a1.z = WG_Z;
    const mid = L.v.slice(1, -1).map(p => {
      // whole millimetres, but the runs from the ends stay on the lines of their ports: a leg out of square does not lie in the clip of its bend
      const on = k => [a0, b0].map(e => e[k]).find(v => Math.abs(v - p[k]) < 0.5) ?? Math.round(p[k]);
      const q = P(on('x'), on('y'));
      q.z = WG_Z;
      return q;
    });
    b1.z = WG_Z;
    b0.z = L.w.q.z;
    const e = {
      type: 'pipe',
      sys: L.o.sys,
      mat: 'PE-Xc (PEX) сшитый полиэтилен',
      d,
      pts: [a0, a1, ...mid, b1, b0],
      z: a0.z,
      slope: 0,
      ins: WG_INS[L.o.sys],
      gen: 'water',
      turns: 'auto',
      wl: 'in', // the riser to the wall port goes inside the wall (chase / frame cavity)
      fid: L.w.fix.id,
      layer: 'Водоснабжение',
      id: newId()
    };
    entsPush(e);
    pipes.push(e);
  }
  changed();
  return { pipes, warn };
}
function waterGenCmd() {
  const sel = selEnts().filter(e => e.type === 'fix' && e.kind !== 'manifold');
  const r = waterGenerate(sel.length ? { fixes: sel } : {});
  if (r.err) return log(r.err, true);
  const len = r.pipes.reduce((s, e) => s + e.pts.reduce((a, p, i) => (i ? a + dist(e.pts[i - 1], p) : 0), 0), 0);
  log(
    `Водоснабжение: от коллектора проложено линий ${r.pipes.length}, по плану ${fmtNum(len / 1000, 1)} м (PEX в полу, линии рядом — в общих коридорах, обход стен, приборов и мебели).` +
      (r.warn.length ? ` Замечаний: ${r.warn.length}.` : '') +
      ' Повторный запуск перекладывает трассы заново.'
  );
  for (const w of r.warn) log('· ' + w, true);
}
defineTools({
  watergen: {
    command: {
      t: 'ВОДОСНАБЖЕНИЕ',
      m: () => {
        waterGenCmd();
        return null;
      },
      a: ['watergen', 'водоснабжение', 'развести воду', 'развести водоснабжение']
    },
    title:
      'Развести водоснабжение: линии ХВС и ГВС от коллектора к каждому прибору в полу, в обход стен, приборов и мебели, рядом идущие — в общих коридорах · ВОДОСНАБЖЕНИЕ',
    icon: '<path d="M4 6h5v12"/><path d="M4 10h9v8"/><path d="M4 14h13v4" class="t"/>'
  }
});
