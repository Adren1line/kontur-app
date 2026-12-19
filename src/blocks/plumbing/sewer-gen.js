/**
 * blocks/plumbing/sewer-gen
 *
 * Sewer generator: lays the drain pipes from the fixtures of the level to the sewer riser.
 * - The route is searched on a 50 mm grid (A*) around walls, baths, shower trays, floor WCs, washers, risers and
 *   furniture; it keeps to the walls and never crosses a bath or another floor-standing fixture.
 * - Turns are made of 45° steps with an insert long enough for two bends; a 90° turn in one bend is allowed only
 *   where nothing else fits (a large extra cost), branches join the main line with 45° tees in the flow direction.
 * - The biggest outlets (WC Ø110) are laid first, the others join that line or the riser.
 * - Heights: each line falls with the slope toward the riser; at a fixture whose outlet is higher the pipe drops
 *   vertically first; the riser tee is lowered when a low fixture (bath, tray) needs it.
 * Generated pipes carry gen: 'sewer' — running the command again replaces them.
 */
import { S } from '../../core/document.js';
import { instHull } from '../../core/entity-geometry.js';
import { P, dist, dot, inPoly, segPt, segSeg, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, entsSplice, newId } from '../../core/model-api.js';
import { XT } from '../../core/xt.js';
import { asmAutoBlock } from '../assembly/index.js';
import { distToPoly, lvCur, wallInfo } from '../building/index.js';
import { defineTools, selEnts } from '../commands/index.js';
import { devF } from '../routing/index.js';
import { log } from '../uikit/index.js';
import { FIXK, fixHull } from './fixtures.js';
import { PSYS, SEW_MIN, pipeZ, portsOf } from './pipes.js';
import { rkSer } from './riser-sewer.js';

const SG_CELL = 50;
const SG_DIRS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1]
];
// fixtures standing on the floor: a drain pipe at floor level cannot pass under / through them
const SG_FLOOR = new Set(['bath', 'shower', 'wcfloor', 'riserK', 'riserW', 'manifold', 'wcinst']);
// wall-hung / cabinet fixtures: a floor pipe may pass under them, but it is avoided
const SG_UNDER = new Set(['sink', 'ksink', 'boiler', 'towel']);
// standing off the wall: pipes run behind them, but not under them in the open
const SG_BEHIND = new Set(['washer', 'drycab']);
// furniture types: passing behind / under a cabinet is possible but avoided
const SG_SOFT = new Set(['casework', 'cab', 'kitchen', 'inst', 'island']);

/** Obstacles of the level as polygons: {poly, cls: 'wall' | 'hard' | 'soft', e}. */
export function sewObstacles() {
  const out = [];
  for (const e of S.ents) {
    try {
      if (e.type === 'wall') {
        const I = wallInfo(e);
        if (I && I.poly && I.poly.length > 2) out.push({ poly: I.poly, cls: 'wall', e });
      } else if (e.type === 'fix' && SG_FLOOR.has(e.kind)) {
        // a walk-in shower (channel / point drain in the screed) is only avoided, a tray is an obstacle
        const soft = e.kind === 'shower' && e.cfg && e.cfg.base !== 'tray';
        const h = fixHull(e);
        if (h.length > 2) out.push({ poly: h, cls: soft ? 'soft' : 'hard', e });
      } else if (e.type === 'fix' && SG_UNDER.has(e.kind)) {
        const h = fixHull(e);
        if (h.length > 2) out.push({ poly: h, cls: 'soft', e });
      } else if (e.type === 'fix' && SG_BEHIND.has(e.kind)) {
        // a washer stands ~100 mm off the wall: the gap behind it is free, the rest is an obstacle
        const h = fixHull(e);
        if (h.length > 2) out.push({ poly: h, cls: 'hard', e, back: { p: e.p, f: devF(e), gap: 130 } });
      } else if (e.type === 'col' && XT.col && XT.col.sample) {
        const h = XT.col.sample(e);
        if (h && h.length > 2) out.push({ poly: h, cls: 'hard', e });
      } else if (e.type === 'inst') {
        // furniture from the catalogue (beds, sofas, wardrobes): passing under is avoided
        const h = instHull(e);
        if (h && h.length > 2) out.push({ poly: h.map(p => (p.x != null ? p : P(p[0], p[1]))), cls: 'soft', e });
      } else if (SG_SOFT.has(e.type) && XT[e.type] && XT[e.type].sample) {
        const h = XT[e.type].sample(e);
        if (h && h.length > 2) out.push({ poly: h, cls: 'soft', e });
      }
    } catch (err) {}
  }
  return out;
}
function bboxOf(pts) {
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
  return { x0, y0, x1, y1 };
}
/**
 * The grid of one search: cost class of each cell (0 free, 1 soft, 2 wall, 3 blocked, 4 pipe) and «along a wall».
 * The origin is put on the start point, so the route leaves the outlet exactly along a grid line.
 */
function sewGrid(obs, start, ends, r, keep, clearAt) {
  const all = [start, ...ends];
  const b = bboxOf(all);
  const m = 1500;
  const ox = start.x - Math.ceil((start.x - (b.x0 - m)) / SG_CELL) * SG_CELL,
    oy = start.y - Math.ceil((start.y - (b.y0 - m)) / SG_CELL) * SG_CELL;
  const nx = Math.ceil((b.x1 + m - ox) / SG_CELL) + 1,
    ny = Math.ceil((b.y1 + m - oy) / SG_CELL) + 1;
  const N = nx * ny;
  const cls = new Uint8Array(N),
    near = new Uint8Array(N);
  const cx = i => ox + i * SG_CELL,
    cy = j => oy + j * SG_CELL;
  for (const o of obs) {
    const bb = bboxOf(o.poly);
    const pad = r + 260;
    const i0 = Math.max(0, Math.floor((bb.x0 - pad - ox) / SG_CELL)),
      i1 = Math.min(nx - 1, Math.ceil((bb.x1 + pad - ox) / SG_CELL)),
      j0 = Math.max(0, Math.floor((bb.y0 - pad - oy) / SG_CELL)),
      j1 = Math.min(ny - 1, Math.ceil((bb.y1 + pad - oy) / SG_CELL));
    const c = o.cls === 'wall' ? 2 : o.cls === 'hard' ? 3 : 1;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const p = P(cx(i), cy(j));
        if (o.back && dot(sub(p, o.back.p), o.back.f) < o.back.gap) continue;
        const ins = inPoly(p, o.poly);
        const d = ins ? 0 : distToPoly(p, o.poly);
        const k = j * nx + i;
        if (ins || d < r + 10) {
          if (c > cls[k] && cls[k] !== 4) cls[k] = c;
        } else if (d < r + 250 && o.cls === 'wall') near[k] = 1;
      }
  }
  // pipes laid before: not run along them (only join them)
  for (const s of keep) {
    const L = dist(s.a, s.b);
    const n = Math.max(1, Math.ceil(L / (SG_CELL / 2)));
    for (let t = 0; t <= n; t++) {
      const x = s.a.x + ((s.b.x - s.a.x) * t) / n,
        y = s.a.y + ((s.b.y - s.a.y) * t) / n;
      const i = Math.round((x - ox) / SG_CELL),
        j = Math.round((y - oy) / SG_CELL);
      if (i >= 0 && j >= 0 && i < nx && j < ny && cls[j * nx + i] < 3) cls[j * nx + i] = 4;
    }
  }
  // the outlets themselves stand in a wall / inside their fixture: free around the start and the ends
  const clear = (p, R) => {
    const i0 = Math.max(0, Math.floor((p.x - R - ox) / SG_CELL)),
      i1 = Math.min(nx - 1, Math.ceil((p.x + R - ox) / SG_CELL));
    const j0 = Math.max(0, Math.floor((p.y - R - oy) / SG_CELL)),
      j1 = Math.min(ny - 1, Math.ceil((p.y + R - oy) / SG_CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) if (Math.hypot(cx(i) - p.x, cy(j) - p.y) <= R) cls[j * nx + i] = 0;
  };
  clear(start, Math.max(160, r * 2 + 60));
  for (const p of clearAt) clear(p, Math.max(160, r * 2 + 60));
  return { ox, oy, nx, ny, cls, near, cx, cy };
}
/** Binary heap of [f, state]. */
function heapPush(H, f, s) {
  H.push([f, s]);
  let i = H.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (H[p][0] <= H[i][0]) break;
    [H[p], H[i]] = [H[i], H[p]];
    i = p;
  }
}
function heapPop(H) {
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
}
/**
 * A* from start to any goal cell. goals: Map cell → {dir (flow direction index of the line joined, -1 any), g}.
 * kMin: straight cells needed between turns (room for the bends and an insert).
 */
function sewSearch(G, start, goals, kMin) {
  const { nx, ny, cls, near } = G;
  const K = kMin + 1;
  const NS = nx * ny * 8 * K;
  if (NS > 6e6) return null;
  const gS = new Float32Array(NS).fill(Infinity);
  const from = new Int32Array(NS).fill(-1);
  const si = Math.round((start.x - G.ox) / SG_CELL),
    sj = Math.round((start.y - G.oy) / SG_CELL);
  if (si < 0 || sj < 0 || si >= nx || sj >= ny) return null;
  const gl = [...goals.values()].map(v => v.cell);
  const hx = c => {
    const i = c % nx,
      j = (c / nx) | 0;
    let b = Infinity;
    for (const g of gl) {
      const di = Math.abs((g % nx) - i),
        dj = Math.abs(((g / nx) | 0) - j);
      b = Math.min(b, (Math.max(di, dj) + 0.414 * Math.min(di, dj)) * SG_CELL);
    }
    return b;
  };
  const H = [];
  const c0 = sj * nx + si;
  for (let d = 0; d < 8; d++) {
    const s = (c0 * 8 + d) * K + kMin;
    gS[s] = 0;
    heapPush(H, hx(c0), s);
  }
  let best = null,
    it = 0;
  while (H.length && it++ < 4e6) {
    const [f, s] = heapPop(H);
    const g = gS[s];
    if (f - hx(Math.floor(s / K / 8)) > g + 1e-3) continue;
    const c = Math.floor(s / K / 8),
      d = Math.floor(s / K) % 8,
      run = s % K;
    if (best && g >= best.g) break;
    const i = c % nx,
      j = (c / nx) | 0;
    for (let t = -2; t <= 2; t++) {
      const nd = (d + t + 8) % 8;
      if (t !== 0 && run < kMin) continue;
      const [dx, dy] = SG_DIRS[nd];
      const ni = i + dx,
        nj = j + dy;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const nc = nj * nx + ni;
      const goal = goals.get(nc);
      const k = cls[nc];
      if (k === 3 && !goal) continue;
      // no cutting a blocked corner diagonally
      if (dx && dy && cls[j * nx + ni] === 3 && cls[nj * nx + i] === 3) continue;
      const step = dx && dy ? SG_CELL * 1.4142 : SG_CELL;
      let mult = near[nc] ? 1 : 2.6;
      if (k === 1) mult = 2.5;
      if (k === 2) mult = 40;
      if (k === 4 && !goal) mult = 25;
      let cost = step * mult + (t === 0 ? 0 : Math.abs(t) === 1 ? 140 : 3200) + (goal && goal.pen ? goal.pen : 0);
      if (goal && goal.dir >= 0) {
        // join a line with a 45° tee in its flow direction; at 90° only if nothing else
        const a = Math.min((nd - goal.dir + 8) % 8, (goal.dir - nd + 8) % 8);
        const down = (nd - goal.dir + 8) % 8 <= 2 || (goal.dir - nd + 8) % 8 <= 2;
        if (a === 0 || a === 4) continue;
        if (a === 1 && down) cost += 0;
        else if (a === 2) cost += 2600;
        else continue;
      }
      const nrun = t === 0 ? Math.min(kMin, run + 1) : 1;
      const ns = (nc * 8 + nd) * K + nrun;
      const ng = g + cost;
      if (ng < gS[ns]) {
        gS[ns] = ng;
        from[ns] = s;
        if (goal) {
          if (!best || ng < best.g) best = { g: ng, s: ns, goal };
        } else heapPush(H, ng + hx(nc), ns);
      }
    }
  }
  if (!best) return null;
  const cells = [];
  for (let s = best.s; s >= 0; s = from[s]) cells.push({ c: Math.floor(s / K / 8), d: Math.floor(s / K) % 8 });
  cells.reverse();
  return { cells, goal: best.goal, g: best.g };
}
/** Grid path → plan vertices (only where the direction changes). */
function sewVerts(G, res, start, end) {
  const pt = c => P(G.cx(c % G.nx), G.cy((c / G.nx) | 0));
  const cs = res.cells;
  const v = [P(start.x, start.y)];
  for (let k = 1; k < cs.length - 1; k++) if (cs[k + 1].d !== cs[k].d) v.push(pt(cs[k].c));
  // the last straight is turned onto the exact end point: move the previous corner along its own line
  if (v.length >= 2) {
    const dl = SG_DIRS[cs[cs.length - 1].d];
    const a = v[v.length - 2],
      b = v[v.length - 1];
    const u = P(b.x - a.x, b.y - a.y);
    const den = u.x * dl[1] - u.y * dl[0];
    if (Math.abs(den) > 1e-6) {
      const tt = ((end.x - a.x) * dl[1] - (end.y - a.y) * dl[0]) / den;
      if (tt > 0.05) v[v.length - 1] = P(a.x + u.x * tt, a.y + u.y * tt);
    }
  } else if (v.length === 1) {
    // one straight from the outlet: make it hit the end exactly by sliding the start corner
  }
  v.push(P(end.x, end.y));
  // drop zero-length pieces
  return v.filter((p, i) => i === 0 || dist(p, v[i - 1]) > 1);
}
const planLen = v => v.reduce((s, p, i) => (i ? s + dist(v[i - 1], p) : 0), 0);
/** Distance along a polyline to its point nearest p. */
function posOn(v, p) {
  let best = { d: Infinity, s: 0 },
    acc = 0;
  for (let i = 0; i + 1 < v.length; i++) {
    const q = segPt(v[i], v[i + 1], p);
    const d = dist(q, p);
    if (d < best.d) best = { d, s: acc + dist(v[i], q), i, q };
    acc += dist(v[i], v[i + 1]);
  }
  return best;
}
/** Outlets of the fixtures to connect: [{q (port), fix}]; ports already met by a sewer pipe end are skipped. */
function sewOutlets(fixes) {
  const ends = [];
  for (const e of S.ents)
    if (e.type === 'pipe' && (PSYS[e.sys] || {}).kind === 'sewer' && !e.gen)
      ends.push(e.pts[0], e.pts[e.pts.length - 1]);
  const out = [];
  for (const f of fixes) {
    if (f.kind === 'riserK' || f.kind === 'riserW' || !FIXK[f.kind]) continue;
    for (const q of portsOf(f)) {
      if (q.s !== 'k') continue;
      if (ends.some(p => dist(p, q.p) < 40)) continue;
      // one outlet per spot: a washbasin on a TECE module drains into the module's bend
      const dup = out.find(o => dist(o.q.p, q.p) < 200 && Math.abs(o.q.z - q.z) < 400);
      if (dup) {
        if (q.d > dup.q.d || (q.d === dup.q.d && f.kind === 'tecemod')) Object.assign(dup, { q, fix: f });
        continue;
      }
      out.push({ q, fix: f });
    }
  }
  return out;
}
/**
 * Lays the sewer of the level. Returns {pipes, warn[], err} — used by the command and by the tests.
 * opts.fixes: fixtures to connect (default: all of the level), opts.riser: the riser fixture.
 */
export function sewerGenerate(opts = {}) {
  // the manual variant of the sewer is active (an assembly, blocks/assembly): the auto route is not laid and the assembly is not touched
  if (asmAutoBlock('k')) return { err: asmAutoBlock('k') };
  const fixes = opts.fixes || S.ents.filter(e => e.type === 'fix');
  const risers = S.ents.filter(e => e.type === 'fix' && e.kind === 'riserK');
  const outs = sewOutlets(fixes);
  if (!outs.length) return { err: 'Нет приборов с неподключённым выпуском в канализацию' };
  const c0 = outs.reduce((a, o) => P(a.x + o.q.p.x / outs.length, a.y + o.q.p.y / outs.length), P(0, 0));
  const riser = opts.riser || risers.slice().sort((a, b) => dist(a.p, c0) - dist(b.p, c0))[0];
  if (!riser) return { err: 'На этаже нет стояка канализации — поставьте его (Сантехприбор → Стояк канализации)' };
  const rq = portsOf(riser).filter(q => q.s === 'k');
  if (!rq.length) return { err: 'У стояка нет тройника' };
  // the riser's lowest tee takes the main line
  const tee = rq.slice().sort((a, b) => a.z - b.z)[0];
  const warn = [];
  pushUndo();
  // previous generated pipes of the level are replaced
  for (let i = S.ents.length - 1; i >= 0; i--)
    if (
      S.ents[i].type === 'pipe' &&
      S.ents[i].gen === 'sewer' &&
      (!opts.fixes || opts.fixes.some(f => f.id === S.ents[i].fid))
    )
      entsSplice(i, 1);
  const obs = sewObstacles();
  // biggest outlets first, then the farthest from the riser
  outs.sort((a, b) => b.q.d - a.q.d || dist(b.q.p, tee.p) - dist(a.q.p, tee.p));
  const routes = [];
  const segs = () => routes.flatMap(r => r.v.slice(1).map((p, i) => ({ a: r.v[i], b: p, r })));
  for (const o of outs) {
    const d = Math.max(50, o.q.d >= 75 ? 110 : 50);
    const r = d / 2 + 10;
    // goals: the riser (a second line into it costs a tee of its own — joining a line is preferred) and the
    // lines laid before with a diameter ≥ own
    const toRiser = true;
    const pen = routes.some(x => !x.parent) ? 900 : 0;
    const ss = segs().filter(s => s.r.d >= d);
    // the pipe leaves its own fixture (a bath drain is under the bath) — that hull is not an obstacle for it
    const G0 = sewGrid(
      obs.filter(x => x.e !== o.fix),
      o.q.p,
      [tee.p, ...ss.flatMap(s => [s.a, s.b])],
      r,
      segs(),
      toRiser ? [tee.p] : []
    );
    const goals = new Map();
    const add = (cell, v) => {
      if (!goals.has(cell)) goals.set(cell, { ...v, cell });
    };
    if (toRiser) {
      const i = Math.round((tee.p.x - G0.ox) / SG_CELL),
        j = Math.round((tee.p.y - G0.oy) / SG_CELL);
      // only the nearest cell: the last straight is then moved onto the tee by less than half a cell
      if (i >= 0 && j >= 0 && i < G0.nx && j < G0.ny) add(j * G0.nx + i, { dir: -1, riser: true, pen });
    }
    for (const s of ss) {
      const L = dist(s.a, s.b);
      if (L < 1) continue;
      const ux = (s.b.x - s.a.x) / L,
        uy = (s.b.y - s.a.y) / L;
      let dir = -1;
      for (let k = 0; k < 8; k++) {
        const [dx, dy] = SG_DIRS[k];
        const l = Math.hypot(dx, dy);
        if (Math.abs((dx / l) * ux + (dy / l) * uy - 1) < 0.01) dir = k;
      }
      if (dir < 0) continue;
      // not right at the ends of a line (no room for the tee)
      // cells of this grid along the line (its own grid is aligned to another outlet): the joint point is the
      // projection of the cell onto the line; not right at the ends of a line (no room for the tee)
      const n = Math.floor(L / (SG_CELL / 2));
      for (let t = 0; t <= n; t++) {
        const x = s.a.x + (ux * t * SG_CELL) / 2,
          y = s.a.y + (uy * t * SG_CELL) / 2;
        const i = Math.round((x - G0.ox) / SG_CELL),
          j = Math.round((y - G0.oy) / SG_CELL);
        if (i < 0 || j < 0 || i >= G0.nx || j >= G0.ny) continue;
        const q = segPt(s.a, s.b, P(G0.cx(i), G0.cy(j)));
        if (dist(q, P(G0.cx(i), G0.cy(j))) > SG_CELL * 0.75) continue;
        if (dist(q, s.a) < 150 || dist(q, s.b) < 150) continue;
        add(j * G0.nx + i, { dir, seg: s, p: q });
      }
    }
    if (!goals.size) {
      warn.push({
        lvl: 'bad',
        msg: `${FIXK[o.fix.kind].n}: некуда подключить — нет линии подходящего диаметра`,
        p: o.q.p
      });
      continue;
    }
    const kMin = Math.max(2, Math.ceil((d >= 110 ? 150 : 110) / SG_CELL));
    const res = sewSearch(G0, o.q.p, goals, kMin);
    if (!res) {
      warn.push({
        lvl: 'bad',
        msg: `${FIXK[o.fix.kind].n}: трасса не найдена — путь к стояку закрыт стенами или приборами`,
        p: o.q.p
      });
      continue;
    }
    const end = res.goal.riser ? tee.p : res.goal.p;
    const v = sewVerts(G0, res, o.q.p, end);
    const crossesWall = res.cells.some(x => G0.cls[x.c] === 2);
    if (crossesWall)
      warn.push({
        lvl: 'warn',
        msg: `${FIXK[o.fix.kind].n}: трасса проходит сквозь стену — нужна гильза / штроба`,
        p: o.q.p
      });
    if (res.cells.some(x => G0.cls[x.c] === 1))
      warn.push({
        lvl: 'info',
        msg: `${FIXK[o.fix.kind].n}: труба проходит за мебелью — оставьте зазор за задней стенкой`,
        p: o.q.p
      });
    routes.push({
      o,
      d,
      v,
      L: planLen(v),
      parent: res.goal.riser ? null : res.goal.seg.r,
      joinAt: res.goal.riser ? null : res.goal.p,
      slope: SEW_MIN[d] || 0.02
    });
  }
  if (!routes.length) return { err: warn.length ? warn[0].msg : 'Трасса не найдена', warn };
  // heights: highest possible start of every line (outlet, then the lines joining it)
  const kids = r => routes.filter(x => x.parent === r);
  const zMax = new Map(),
    zBy = new Map();
  const zmax = r => {
    if (zMax.has(r)) return zMax.get(r);
    let z = r.o.q.z,
      by = r;
    for (const b of kids(r)) {
      const s = posOn(r.v, b.joinAt).s;
      const zb = zmax(b) - b.slope * b.L + r.slope * s;
      if (zb < z) [z, by] = [zb, zBy.get(b)];
    }
    zMax.set(r, z);
    zBy.set(r, by);
    return z;
  };
  const sgn = z => (z >= 0 ? '+' : '−') + Math.abs(Math.round(z));
  const lv = lvCur();
  const roots = routes.filter(r => !r.parent);
  const zStart = new Map();
  const place = (r, zEnd) => {
    const zs = zEnd + r.slope * r.L;
    zStart.set(r, zs);
    for (const b of kids(r)) {
      const s = posOn(r.v, b.joinAt).s;
      place(b, zs - r.slope * s);
    }
  };
  // every line into the riser gets a tee at its height: the lowest existing one takes the first line
  if (!riser.cfg.tees) riser.cfg.tees = [{ z: tee.z, dn: 110, ang: 45, dir: 'front' }];
  const T0 = riser.cfg.tees.slice().sort((a, b) => a.z - b.z)[0];
  let teeZ = null;
  roots.forEach((root, k) => {
    const zFloor = (lv.top || 0) + root.d / 2 + 10;
    let z = Math.min(tee.z, zmax(root) - root.slope * root.L);
    if (z < zFloor) {
      warn.push({
        lvl: 'warn',
        msg: `Не хватает высоты на уклон: из-за «${FIXK[zBy.get(root).o.fix.kind].n}» (выпуск на ${sgn(zBy.get(root).o.q.z)}) тройник стояка нужен на ${sgn(z)} — это в плите. Поднимите прибор (ванну, поддон) или сократите трассу.`,
        p: tee.p
      });
      z = zFloor;
    }
    z = Math.round(z);
    if (k === 0) {
      if (Math.abs(T0.z - z) > 1 || (T0.dn || 50) < root.d) {
        T0.z = z;
        T0.dn = Math.max(T0.dn || 50, root.d);
        warn.push({ lvl: 'info', msg: `Тройник стояка на ${sgn(z)} (Ø110×${T0.dn})`, p: tee.p });
      }
      teeZ = z;
    } else {
      riser.cfg.tees.push({ z, dn: root.d, ang: 45, dir: 'front' });
      warn.push({ lvl: 'info', msg: `Добавлен тройник стояка на ${sgn(z)} (Ø110×${root.d})`, p: tee.p });
    }
    place(root, z);
  });
  const pipes = [];
  for (const r of routes) {
    const zs = zStart.get(r);
    if (zs == null) continue;
    const q = r.o.q;
    const pts = [];
    if (q.z > zs + 40) {
      const a = P(r.v[0].x, r.v[0].y);
      a.z = q.z;
      const b = P(r.v[0].x, r.v[0].y);
      b.z = Math.round(zs * 10) / 10;
      pts.push(a, b);
    } else {
      if (q.z < zs - 2)
        warn.push({
          lvl: 'warn',
          msg: `${FIXK[r.o.fix.kind].n}: выпуск ниже, чем нужно для уклона, на ${Math.round(zs - q.z)} мм`,
          p: q.p
        });
      const a = P(r.v[0].x, r.v[0].y);
      a.z = Math.min(q.z, zs);
      pts.push(a);
    }
    for (const p of r.v.slice(1)) pts.push(P(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10));
    const e = {
      type: 'pipe',
      sys: 'k',
      mat: 'ПП серый (внутренняя)',
      d: r.d,
      ...(rkSer(riser) === 'polokal' ? { sser: 'polokal' } : {}), // the pipes are of the series of the riser (a new riser is POLO-KAL NG)
      pts,
      z: pts[0].z,
      slope: r.slope,
      ins: 0,
      gen: 'sewer',
      fid: r.o.fix.id,
      layer: 'Сантехника',
      id: newId()
    };
    entsPush(e);
    pipes.push(e);
  }
  changed();
  return { pipes, warn, riser, teeZ };
}
/**
 * Pipes at floor level crossing a bath / shower tray / floor WC / washer in plan (checked for every sewer pipe).
 */
export function pipeFloorHits(e) {
  const out = [];
  if (!e.pts || e.pts.length < 2 || (PSYS[e.sys] || {}).kind !== 'sewer') return out;
  const zs = pipeZ(e);
  for (const o of S.ents) {
    if (o.type !== 'fix' || !SG_FLOOR.has(o.kind) || o.kind === 'riserK' || o.kind === 'riserW') continue;
    const h = fixHull(o);
    if (h.length < 3) continue;
    const top = (o.z || 0) + ((o.cfg && (o.cfg.h || o.cfg.H)) || 400);
    // its own outlet is inside the hull
    const own = portsOf(o).some(q => e.pts.some(p => dist(p, q.p) < 60));
    for (let i = 0; i + 1 < e.pts.length; i++) {
      const a = e.pts[i],
        b = e.pts[i + 1];
      if (Math.min(zs[i], zs[i + 1]) > top) continue;
      let hit = false;
      const m = P((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (inPoly(m, h) && !own) hit = true;
      for (let k = 0; !hit && k < h.length; k++) {
        const c = h[k],
          d = h[(k + 1) % h.length];
        if (segSeg(a, b, c, d) && !own) hit = true;
      }
      if (hit) {
        out.push({
          lvl: 'bad',
          msg: `Труба проходит под / через «${FIXK[o.kind].n}» — так не смонтировать и не обслужить. Обведите трассу.`,
          p: m
        });
        break;
      }
    }
  }
  return out;
}
function sewerGenCmd() {
  const sel = selEnts().filter(e => e.type === 'fix');
  const r = sewerGenerate(sel.length ? { fixes: sel } : {});
  if (r.err) return log(r.err, true);
  const bad = r.warn.filter(w => w.lvl === 'bad').length;
  log(
    `Канализация: проложено труб ${r.pipes.length} к стояку (повороты 2×45°, обход приборов и мебели)` +
      (r.warn.length ? ` · замечаний ${r.warn.length}${bad ? `, из них ошибок ${bad}` : ''} — см. «Проверки»` : '') +
      '. Повторный запуск перекладывает трассу заново.',
    !!bad
  );
  sewerGenCmd.last = r.warn;
  for (const w of r.warn) if (w.lvl !== 'info') log('· ' + w.msg, w.lvl === 'bad');
}
defineTools({
  sewergen: {
    command: {
      t: 'КАНАЛИЗАЦИЯ',
      m: () => {
        sewerGenCmd();
        return null;
      },
      a: ['sewergen', 'канализация', 'развести канализацию', 'автоканализация']
    },
    title:
      'Развести канализацию: трассы от приборов к стояку с уклоном, поворотами 2×45° и в обход ванн, поддонов и мебели · КАНАЛИЗАЦИЯ',
    icon: '<path d="M4 4v6h6l6 6"/><circle cx="16" cy="16" r="1.6"/><path d="M4 4l3 3" class="t"/>'
  }
});
