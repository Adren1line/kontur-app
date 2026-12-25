/**
 * blocks/building/slabs/ceilings.js
 *
 * Ceilings: slab finish, Knauf frame ceilings (profile layout), stretch ceilings.
 */
import { documentState, ovDraw, overlayVis, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { TFONT, ctx } from '../../../core/env.js';
import {
  P,
  add,
  ang,
  dist,
  fmt,
  fmtNum,
  inPoly,
  mid,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  rotP,
  segPt,
  sub
} from '../../../core/geom.js';
import { MB } from '../../../core/mesh.js';
import { profileInfo } from '../../../core/profile.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { hex2rgb } from '../../catalog/index.js';
import { addCeilLightParts, addCeilSpotHoles, ceilLightsKey, drawCeilLightsOverlay } from '../../electrical/index.js';
import {
  CEIL_CORN,
  CEIL_CORN_IN,
  ceilBoards,
  ceilBoardsMesh,
  ceilCornerCfg,
  ceilCorners,
  ceilGroup,
  ceilJointLen,
  ceilShadowGaps
} from '../../finishes/index.js';
import { DEVK } from '../../routing/index.js';
import { cR, xGroups } from '../../uikit/index.js';
import { captionBox, hexA, pathPoly, w2s } from '../../view2d/index.js';
import { V3, edgeMat, groupAddMesh, matFor, meshGroup } from '../../view3d/index.js';
import { BRK } from '../build-catalog.js';
import { SND_CEIL, SND_HANG, SND_PLATE, SND_PP, sndCeilInfo } from '../sound-systems.js';
import {
  HANGER_H,
  ceilProfPut,
  ceilTrackPut,
  clampPut,
  crabPut,
  cross2Put,
  hangerPut,
  rodPut,
  trackNailPut
} from '../walls/frame-parts.js';
import { SH_T, SH_W } from '../walls/gkl-sheets.js';
import { ROD_LOW_Z, barPlan, directReach, hangerFor, profMass } from '../walls/profile-stock.js';
import { SHEETS } from '../walls/wall-types.js';
import { prismL } from '../walls/walls.js';
import { SPOT_WAYS, spotFrames, spotLines } from './ceil-spots.js';
import { cuttersIn, zoneMinusCutters } from './plan-cutters.js';
import { slabUnder } from './second-light.js';

/* ---------- ceilings: slab finish, Knauf frame ceilings, stretch ---------- */
/**
 * Notes of the acoustic ceiling (ТН-ПОТОЛОК) for the checks: the ceiling space that must hold the plate and the profile, the hanger
 * step of the document, the layers of the tested system. [level, text] pairs; empty without `ac`.
 * @param {object} e ceiling
 * @returns {Array<[string,string]>}
 */
export function ceilSoundNotes(e) {
  const sc = e.kind === 'gkl' && e.ac ? SND_CEIL[e.ac] : null;
  if (!sc) return [];
  const out = [];
  const need = sc.plate + SND_PP;
  if ((+e.gap || 0) < need)
    out.push([
      'bad',
      `Акустический потолок: пространство до плиты ${Math.round(+e.gap || 0)} мм, а плита ${sc.plate} мм + профиль ${SND_PP} мм — нужно не менее ${need} мм (без подвеса). Опустите потолок (потеря высоты)`
    ]);
  if (e.stepH && (e.stepH < SND_HANG[0] || e.stepH > SND_HANG[1]))
    out.push([
      'warn',
      `Шаг подвесов ${e.stepH} мм вне диапазона документа ${SND_HANG[0]}–${SND_HANG[1]} мм (по весу облицовки)`
    ]);
  const ci = sndCeilInfo(e);
  if (ci && !ci.ok) out.push(['info', `${sc.n}: ${ci.text}`]);
  return out;
}
export const CEILK = { gkl: 'Каркасный из ГКЛ (Кнауф)', stretch: 'Натяжной', slab: 'По плите перекрытия' };
const CEIL_SYS = {
  П112: 'П 112 · двухуровневый каркас ПП 60/27',
  П113: 'П 113 · одноуровневый каркас ПП 60/27 (соединитель «краб»)'
};
const STR_PROF = {
  wall: 'Стеновой багет',
  ceil: 'Потолочный багет',
  shadow: 'Теневой профиль (зазор 5–10 мм)',
  float: 'Парящий профиль с LED',
  hidden: 'Бесщелевой (скрытый) профиль'
};
const STR_MAT = { pvc: 'ПВХ-плёнка', fab: 'Тканевое полотно' };
const STR_FIN = { mat: 'матовое', sat: 'сатиновое', gl: 'глянцевое' };
/** Thickness of the plasterboard of a ceiling, mm: the sheet (12,5 or 9,5 by the property `sht`) × the layers. */
export const ceilTh = e => (+e.sht === 9.5 ? 9.5 : SH_T) * (e.layers || 1);
/** Outline of the ceiling with rounded corners: rOut for convex corners, rIn for inner (concave) ones. */
function ceilPts(e) {
  return ceilCut(e).pts;
}
/** The outline after shadow gaps along the walls and the worked corners (round / chamfer / notch). */
function ceilBase(e) {
  if (!e.pts || e.pts.length < 3) return e.pts;
  return ceilCorners(ceilShadowGaps(e, e.pts), ceilCornerCfg(e)).pts;
}
export const ceilOutline = e => ceilPts(e);
/** The ceiling outline without columns and shafts at its edges, and the ones inside as holes (cached). */
const CEILC = new Map();
/* The cut outline (columns and shafts at the edges taken off, the ones inside as holes) costs a raster trace — 30–40 ms
   for the ceilings of the test house. It depends only on the ceiling's own outline and on the cutters that touch it,
   so it is kept until one of them changes; any other edit of the project costs one cheap check per ceiling. */
function ceilCut(e) {
  const k0 = documentState.docVer + '|' + JSON.stringify(e.pts) + [e.rOut, e.rIn, e.cOut, e.cIn, e.shadowGap].join(',');
  const hit = CEILC.get(e.id);
  if (hit && hit.k0 === k0) return hit.v;
  let v, k;
  try {
    if (!e.pts || e.pts.length < 3) {
      k = 'none' + JSON.stringify(e.pts);
      v = hit && hit.k === k ? hit.v : { pts: e.pts, holes: [] };
    } else {
      const base = ceilBase(e);
      const cuts = cuttersIn(base, 'ceil');
      k = JSON.stringify(base) + '|' + JSON.stringify(cuts.map(c => c.poly));
      v = hit && hit.k === k ? hit.v : cuts.length ? zoneMinusCutters(base, 'ceil') : { pts: base, holes: [] };
    }
  } catch (err) {
    k = null;
    v = { pts: ceilBase(e), holes: [] };
  }
  if (CEILC.size > 200) CEILC.clear();
  CEILC.set(e.id, { k0, k, v });
  return v;
}
/** Curved part of the ceiling perimeter, m (bent profiles / flexible baguette): arcs of rounded and notched corners. */
function ceilCurvedLen(e) {
  if (!e.pts || e.pts.length < 3) return 0;
  return ceilCorners(ceilShadowGaps(e, e.pts), ceilCornerCfg(e)).curved;
}
/* The frame of a cut-out (a curtain niche): the edges of the cut outline that run along a cutter with XT[type].cutFrame. */
const CEILF = new Map();
/** Frame edges of a ceiling (uncached): the cut outline's edges that lie on the boundary of a framed cutter. */
function frameEdgesOf(e) {
  if (!e.pts || e.pts.length < 3) return [];
  const cuts = cuttersIn(ceilBase(e), 'ceil')
    .map(c => {
      const X = XT[c.e.type];
      const f = X && X.cutFrame ? X.cutFrame(c.e, 'ceil') : null;
      return f ? { c, f } : null;
    })
    .filter(Boolean);
  if (!cuts.length) return [];
  const cut = ceilCut(e);
  const out = [];
  for (const [li, loop] of [cut.pts, ...cut.holes].entries())
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length];
      const L = dist(a, b);
      if (L < 10) continue;
      const u = mul(sub(b, a), 1 / L);
      for (const { c, f } of cuts) {
        const q = c.q,
          cx = q.reduce((t, p) => t + p[0], 0) / q.length,
          cy = q.reduce((t, p) => t + p[1], 0) / q.length;
        let hit = null;
        for (let j = 0; j < q.length && !hit; j++) {
          const p0 = q[j],
            p1 = q[(j + 1) % q.length];
          const lq = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          if (lq < 10) continue;
          const v = { x: (p1[0] - p0[0]) / lq, y: (p1[1] - p0[1]) / lq };
          if (Math.abs(u.x * v.y - u.y * v.x) > 0.02) continue;
          const dA = Math.abs((a.x - p0[0]) * v.y - (a.y - p0[1]) * v.x),
            dB = Math.abs((b.x - p0[0]) * v.y - (b.y - p0[1]) * v.x);
          if (dA > 12 || dB > 12) continue;
          const t0 = (a.x - p0[0]) * v.x + (a.y - p0[1]) * v.y,
            t1 = (b.x - p0[0]) * v.x + (b.y - p0[1]) * v.y;
          if (Math.min(lq, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) < L * 0.6) continue;
          // the normal pointing away from the cut-out is the one into the ceiling
          let n = P(-v.y, v.x);
          if (n.x * ((a.x + b.x) / 2 - cx) + n.y * ((a.y + b.y) / 2 - cy) < 0) n = P(v.y, -v.x);
          hit = { a, b, len: L, depth: +f.depth || 0, kind: f.kind || '', cu: c.e.id, inw: n, hole: li > 0 };
        }
        if (hit) {
          out.push(hit);
          break;
        }
      }
    }
  return out;
}
/**
 * Edges of a ceiling that run along a cut-out with its own frame (a curtain niche): [{a, b, len, depth, kind, cu (id of
 * the cutter), inw (unit normal into the ceiling), hole (the edge of a hole)}]; cached by the document version.
 */
export function ceilFrameEdges(e) {
  const hit = CEILF.get(e.id);
  if (hit && hit.v0 === documentState.docVer && hit.k0 === e.pts) return hit.v;
  let v = [];
  try {
    v = frameEdgesOf(e);
  } catch (err) {
    v = [];
  }
  if (CEILF.size > 200) CEILF.clear();
  CEILF.set(e.id, { v0: documentState.docVer, k0: e.pts, v });
  return v;
}
/** Transition lines (ПЕРЕХОД) of a ceiling with the parts that run through a cut-out with a frame taken off: [{a, b, kind}]. */
function ceilJoins(e) {
  const js = e.joins || [];
  if (!js.length) return [];
  const cuts = cuttersIn(ceilBase(e), 'ceil').filter(c => XT[c.e.type] && XT[c.e.type].cutFrame);
  if (!cuts.length) return js;
  const out = [];
  for (const j of js) {
    let iv = [[0, 1]];
    for (const c of cuts) {
      // the part of the segment inside the convex CCW polygon: Cyrus–Beck
      let t0 = 0,
        t1 = 1,
        miss = false;
      const d = sub(j.b, j.a);
      for (let k = 0; k < c.q.length && !miss; k++) {
        const p = c.q[k],
          r = c.q[(k + 1) % c.q.length];
        const nx = -(r[1] - p[1]),
          ny = r[0] - p[0];
        const num = (j.a.x - p[0]) * nx + (j.a.y - p[1]) * ny,
          den = d.x * nx + d.y * ny;
        if (Math.abs(den) < 1e-9) {
          if (num < 0) miss = true;
        } else if (den > 0) t0 = Math.max(t0, -num / den);
        else t1 = Math.min(t1, -num / den);
      }
      if (miss || t0 >= t1) continue;
      const nx = [];
      for (const [a, b] of iv) {
        if (t0 > a) nx.push([a, Math.min(b, t0)]);
        if (t1 < b) nx.push([Math.max(a, t1), b]);
      }
      iv = nx.filter(([a, b]) => b > a);
    }
    for (const [a, b] of iv) out.push({ ...j, a: add(j.a, mul(sub(j.b, j.a), a)), b: add(j.a, mul(sub(j.b, j.a), b)) });
  }
  return out;
}
function ceilRot(e) {
  const a = ang(sub(e.pts[1], e.pts[0]));
  const c = polyCentroid(e.pts);
  return { a, c, to: p => rotP(p, c, -a), back: p => rotP(p, c, a) };
}
/** Intervals [x0, x1] of the line at y inside the loops (even–odd: the outline and its holes). */
function polyHits(loops, y) {
  const xs = [];
  for (const poly of loops)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
  xs.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}
const swapXY = p => P(p.y, p.x);
/** A hanger is moved off a connector by this much at most, mm (the owner, 2026-12-24). */
const HANG_MOVE = 100;
/** The clear distance (mm) between the middles of a hanger and of a connector of the frame of the ceiling e, along the base profile: half of both by the models of the parts and 1 mm. */
function hangClear(e) {
  const half = (id, k, d) => {
    const b = (profileInfo(id) || {}).bbox;
    return b ? Math.max(-b[k], b[k + 3]) : d;
  };
  const conn = e.sys === 'П112' ? half('gp-cross-2l', 0, 29) : half('gp-crab-pp', 0, 74);
  return conn + (ceilHanger(e).kind === 'clamp' ? half('gp-clamp-hanger', 0, 19.4) : half('gp-hanger-u', 1, 15)) + 1;
}
/**
 * Moves the hangers of one base profile off the connectors. xs — their places by the step (rising), cross — the connectors, need — the clear distance to a connector (hangClear),
 * step — the largest distance between neighbours, lo … hi — the bounds of a moved hanger. A hanger goes by HANG_MOVE at most to the nearest free place; the neighbours follow it only
 * as far as the step asks, by the same limit; the first one goes no farther from the wall. Of all such places the smallest sum of the shifts is taken. A hanger that has no free
 * place stays where it was with `clash` (the check ceil-hangers says it). The number of the hangers does not change. Returns [{ x, clash }].
 */
function hangShift(xs, cross, need, step, lo, hi) {
  const busy = x => cross.some(c => Math.abs(c - x) < need - 1e-6);
  if (!xs.some(busy)) return xs.map(x => ({ x, clash: false }));
  const E = 1e-6,
    n = xs.length;
  // the places worth trying: the place by the step, the free edges next to the connectors, and the places that keep the step to such a place of a neighbour
  const C = xs.map(x => new Set([x, ...cross.flatMap(c => [c - need, c + need])]));
  const fit = (i, x) => x === xs[i] || (Math.abs(x - xs[i]) <= HANG_MOVE + E && x >= lo && x <= hi && (i || x < xs[0]));
  for (let i = 0; i < n; i++) C[i] = new Set([...C[i]].filter(x => fit(i, x)));
  for (let i = 1; i < n; i++) for (const x of C[i - 1]) if (fit(i, x + step)) C[i].add(x + step);
  for (let i = n - 2; i >= 0; i--) for (const x of C[i + 1]) if (fit(i, x - step)) C[i].add(x - step);
  // the best chain: the fewest hangers left on connectors, then the smallest sum of the shifts
  let best = [];
  for (let i = 0; i < n; i++) {
    const now = [];
    for (const x of C[i]) {
      const clash = busy(x);
      if (clash && x !== xs[i]) continue;
      const cost = (clash ? 1e7 : 0) + Math.abs(x - xs[i]);
      let q = i ? null : { cost, way: [{ x, clash }] };
      for (const p of best) {
        const d = x - p.way[i - 1].x;
        if (d > step + E || d < 1) continue;
        if (!q || p.cost + cost < q.cost - E) q = { cost: p.cost + cost, way: [...p.way, { x, clash }] };
      }
      if (q) now.push(q);
    }
    best = now;
  }
  return best.reduce((a, b) => (b.cost < a.cost - E ? b : a)).way;
}
/** Remark of the check about the hangers of a frame ceiling left on connectors ('' — there are none): no free place within HANG_MOVE at the step of the hangers. */
export function ceilHangNote(e) {
  if (e.kind !== 'gkl') return '';
  const r = ceilLayout(e),
    n = r.hang.filter(h => h.clash).length;
  return n
    ? `Потолок ${e.sys}: ${n} из ${r.hang.length} подвесов попадают на ${e.sys === 'П112' ? 'двухуровневый соединитель' : 'краб'} — сдвинуть их до ${HANG_MOVE} мм с шагом не больше ${e.stepH || 900} мм нельзя. Измените шаг подвесов или несущих профилей.`
    : '';
}
/**
 * Layout of a ceiling: area, perimeter, sheet cells, profiles and hangers. Holes (cut-outs inside) are taken off the
 * area and the sheets and no profile runs through them; a cut-out with a frame (a curtain niche) gets its own edge
 * track with hangers, the main layout stops at it: no stub shorter than 150 mm, no profile within 80 mm of the track.
 * The hangers stand by the step stepH from the wall and are moved off the connectors (hangShift: h.dx — the shift, h.clash — no free place); every reader of the places takes them from here.
 */
export function ceilLayout(e) {
  const R = ceilRot(e),
    cutv = ceilCut(e),
    poly = cutv.pts.map(R.to),
    holes = cutv.holes.map(h => h.map(R.to)),
    loops = [poly, ...holes];
  const xs = poly.map(p => p.x),
    ys = poly.map(p => p.y);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const A = (Math.abs(polyArea(ceilPts(e))) - cutv.holes.reduce((t, h) => t + Math.abs(polyArea(h)), 0)) / 1e6,
    Pm =
      [cutv.pts, ...cutv.holes].reduce((t, l) => t + closedSegs(l).reduce((a, s) => a + dist(s.a, s.b), 0), 0) / 1000;
  // the edges held by a profile of the library (a fin on the sheet, fixed to the wall or by angles): no perimeter track there
  const profE = [cutv.pts, ...cutv.holes].flatMap(l =>
    closedSegs(l)
      .map(s => {
        const h =
          e.kind === 'gkl' &&
          ((XT.trim && XT.trim.ceilEdge && XT.trim.ceilEdge(s.a, s.b)) ||
            ceilFrameEdges(e).find(f => f.kind === 'prof' && dist(f.a, s.a) + dist(f.b, s.b) < 1));
        return h ? { ra: R.to(s.a), rb: R.to(s.b), len: dist(s.a, s.b), back: h.back || 0 } : null;
      })
      .filter(Boolean)
  );
  const frame = ceilFrameEdges(e)
    .filter(f => f.kind !== 'prof')
    .map(f => ({ ...f, ra: R.to(f.a), rb: R.to(f.b) }));
  const r = {
    A,
    Pm,
    R,
    poly,
    holes,
    profE,
    profL: profE.reduce((t, f) => t + f.len, 0) / 1000,
    frame,
    frameL: frame.reduce((t, f) => t + f.len, 0) / 1000,
    hangTrack: 0,
    bb: { x0, x1, y0, y1 },
    cells: [],
    sheets: 0,
    bear: [],
    base: [],
    hang: []
  };
  if (e.kind !== 'gkl') return r;
  const Ls = 2500;
  let full = 0,
    part = 0;
  for (let cx = x0, ci = 0; cx < x1; cx += SH_W, ci++) {
    const st = ci % 2 ? Ls / 2 : 0;
    for (let cy = y0 - st; cy < y1; cy += Ls) {
      const c0 = Math.max(cy, y0),
        c1 = Math.min(cy + Ls, y1);
      if (c1 - c0 < 1) continue;
      let inn = 0,
        N = 0;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) {
          N++;
          {
            const pt = P(cx + (SH_W * (i + 0.5)) / 6, c0 + ((c1 - c0) * (j + 0.5)) / 6);
            if (inPoly(pt, poly) && !holes.some(h => inPoly(pt, h))) inn++;
          }
        }
      const f = ((inn / N) * (c1 - c0)) / Ls;
      if (f < 0.01) continue;
      r.cells.push({ x0: cx, x1: Math.min(cx + SH_W, x1), y0: c0, y1: c1, f });
      if (f > 0.97) full++;
      else part += f;
    }
  }
  r.sheets = (full + Math.ceil(part * 1.15)) * (e.layers || 1);
  r.sheetsRaw = (full + part * 1.15) * (e.layers || 1);
  // bearing profiles (along y), base profiles (along x) — clipped to the contour
  const sC = e.stepC || 500,
    sB = e.stepB || 1000,
    sH = e.stepH || 900;
  // a bar stops 30 mm short of the edge, behind the body of a profile that goes over the sheet (ТВ50)
  const inset = q => {
    const f = profE.find(f => f.back && dist(segPt(f.ra, f.rb, q), q) < 2);
    return f ? Math.max(30, f.back + 3) : 30;
  };
  const pswap = loops.map(l => l.map(swapXY));
  // a profile that runs along the edge track of a niche (within 80 mm) or is a stub next to it is carried by the track
  const nearTrack = (a, b) => {
    const len = dist(a, b);
    if (frame.length && len < 150) return true;
    return frame.some(f => {
      const d = sub(f.rb, f.ra);
      if (Math.abs(a.x - b.x) < 1 ? Math.abs(d.x) > 0.02 * f.len : Math.abs(d.y) > 0.02 * f.len) return false;
      const vert = Math.abs(a.x - b.x) < 1;
      const off = vert ? Math.abs(a.x - f.ra.x) : Math.abs(a.y - f.ra.y);
      const [p0, p1] = vert
        ? [Math.min(f.ra.y, f.rb.y), Math.max(f.ra.y, f.rb.y)]
        : [Math.min(f.ra.x, f.rb.x), Math.max(f.ra.x, f.rb.x)];
      const [s0, s1] = vert ? [Math.min(a.y, b.y), Math.max(a.y, b.y)] : [Math.min(a.x, b.x), Math.max(a.x, b.x)];
      return off < 80 && Math.min(p1, s1) - Math.max(p0, s0) > 0;
    });
  };
  // the recessed spots: the lines of the profiles go round them (`spf: 'grid'`) or the profiles are cut and framed below ('frame')
  const spots = e.spf && XT.dev.ceilHoles ? XT.dev.ceilHoles(e).map(q => ({ ...R.to(q.p), r: q.r })) : [],
    lines = (a, b, st, k) => spotLines(a, b, st, e.spf === 'grid' ? spots.map(q => ({ x: q[k], r: q.r })) : []);
  for (const x of lines(x0, x1, sC, 'x'))
    for (const [a, b] of polyHits(pswap, x))
      if (!nearTrack(P(x, a + 30), P(x, b - 30))) r.bear.push([P(x, a + inset(P(x, a))), P(x, b - inset(P(x, b)))]);
  // a hanger may not stand on a connector: the clear distance between their middles along the base profile
  const need = hangClear(e);
  for (const y of lines(y0, y1, sB, 'y'))
    for (const [a, b] of polyHits(loops, y)) {
      if (nearTrack(P(a + 30, y), P(b - 30, y))) continue;
      r.base.push([P(a + inset(P(a, y)), y), P(b - inset(P(b, y)), y)]);
      const [c, d] = r.base[r.base.length - 1],
        xs = [];
      for (let x = a + 150; x < b; x += sH) xs.push(x);
      const bars = r.bear.filter(([p, q]) => y > Math.min(p.y, q.y) - 0.5 && y < Math.max(p.y, q.y) + 0.5);
      hangShift(
        xs,
        bars.map(q => q[0].x).filter(x => x > c.x - 0.5 && x < d.x + 0.5),
        need,
        sH,
        a + 50,
        b - 50
      ).forEach((h, i) => {
        const q = P(h.x, y);
        if (h.x !== xs[i]) q.dx = h.x - xs[i];
        if (h.clash) q.clash = true;
        r.hang.push(q);
      });
    }
  // hangers along the edge track of a niche: every 600 mm at most, from end to end
  for (const f of frame) {
    const k = Math.max(1, Math.ceil(f.len / 600));
    for (let i = 0; i <= k; i++) {
      const t = 40 + ((f.len - 80) * i) / k;
      const q = add(f.ra, mul(nrm(sub(f.rb, f.ra)), t));
      q.d = nrm(sub(f.rb, f.ra)); // the direction of the track the hanger sits on
      r.hang.push(q);
      r.hangTrack++;
    }
  }
  r.lint = [];
  r.lcross = [];
  if (e.spf === 'frame') {
    const edge = (h, v) => h.find(([a, b]) => v >= a && v <= b) || [v, v];
    for (const q of spots) {
      const h = edge(polyHits(loops, q.y), q.x),
        v = edge(polyHits(pswap, q.x), q.y);
      q.edge = { x0: h[0] + 30, x1: h[1] - 30, y0: v[0] + 30, y1: v[1] - 30 };
    }
    spotFrames(r, spots, e.sys === 'П113', need);
  }
  r.lintL = r.lint.reduce((s, [a, b]) => s + dist(a, b), 0) / 1000;
  r.bearL = r.bear.reduce((s, [a, b]) => s + dist(a, b), 0) / 1000;
  r.baseL = r.base.reduce((s, [a, b]) => s + dist(a, b), 0) / 1000;
  // the connectors stand where a bearing profile (along y) crosses a base one (along x): the real crossings of the layout
  r.cross = [];
  for (const [a, b] of r.bear)
    for (const [c, d] of r.base) {
      const x = a.x,
        y = c.y;
      if (
        x >= Math.min(c.x, d.x) - 0.5 &&
        x <= Math.max(c.x, d.x) + 0.5 &&
        y >= Math.min(a.y, b.y) - 0.5 &&
        y <= Math.max(a.y, b.y) + 0.5
      )
        r.cross.push(P(x, y));
    }
  r.conn = r.cross.length;
  return r;
}
function drawCeilPlan(e, color, o, ghost, col) {
  pathPoly(ceilPts(e));
  ctx.globalAlpha *= 0.9;
  ctx.setLineDash(e.kind === 'stretch' ? [2, 4] : [12, 5]);
  ctx.lineWidth = o.hover ? 2.2 : 1.2;
  ctx.stroke();
  for (const h of ceilCut(e).holes) {
    pathPoly(h);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (!ghost)
    for (const j of ceilJoins(e)) {
      ctx.save();
      ctx.strokeStyle = j.kind === 'none' ? 'rgba(150,150,150,.8)' : '#c9932e';
      ctx.lineWidth = 1.8;
      pathPoly([j.a, j.b], false);
      ctx.stroke();
      ctx.restore();
    }
  if (!ghost && (o.sel || o.hover)) {
    ctx.save();
    pathPoly(ceilPts(e));
    ctx.clip();
    ctx.strokeStyle = hexA(col, 0.13);
    ctx.lineWidth = 1;
    const g = w2s(polyCentroid(e.pts));
    const R = 4000;
    const st = e.kind === 'stretch' ? 16 : e.kind === 'gkl' ? 10 : 22;
    for (let i = -R; i < R; i += st) {
      ctx.beginPath();
      ctx.moveTo(g.x + i, g.y - R);
      ctx.lineTo(g.x + i + R * 0.4, g.y + R);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!ghost)
    ovDraw('ceil', () => {
      const T = ceilCaption(e);
      if (T) {
        ctx.font = T.font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col;
        for (const r of T.lines) ctx.fillText(r.t, r.s.x, r.s.y);
      }
    });
}
/**
 * The two caption lines of a ceiling on the plan («Натяжной · матовое», «низ +2700»): text and screen point of each, the font; null when
 * the ceiling is small on the screen. The draw and the hook labelBox take it from here.
 * @param {object} e ceil
 * @returns {{font:string,lines:{t:string,s:{x:number,y:number}}[]}|null}
 */
function ceilCaption(e) {
  if (!(Math.sqrt(Math.abs(polyArea(e.pts))) * view.k > 70)) return null;
  const s = w2s(P(Math.min(...e.pts.map(p => p.x)), Math.max(...e.pts.map(p => p.y))));
  s.x += 40;
  s.y += 22;
  const t =
    e.kind === 'gkl'
      ? `${e.sys} · ${e.layers}×${e.sheet}`
      : e.kind === 'stretch'
        ? `Натяжной · ${STR_FIN[e.str.fin] || ''}`
        : 'Потолок по плите';
  return {
    font: `11px ${TFONT}`,
    lines: [
      { t, s: { x: s.x, y: s.y - 7 } },
      { t: `низ +${fmt(e.z)}`, s: { x: s.x, y: s.y + 7 } }
    ]
  };
}
function buildCeil3(e) {
  if (e.pts.length < 3) return null;
  const th = e.kind === 'gkl' ? ceilTh(e) : e.kind === 'stretch' ? 2 : 3;
  const col =
    e.kind === 'gkl'
      ? (e.fin && e.fin.col) || '#f1f0ea'
      : e.kind === 'stretch'
        ? e.str.col
        : (e.fin && e.fin.col) || '#f1f0ea';
  const sh = new THREE.Shape(ceilPts(e).map(p => new THREE.Vector2(p.x, p.y)));
  for (const h of ceilCut(e).holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y))));
  // the round holes of the spots drawn by a model (the hook ceilHoles of XT.dev, electrical/ceiling-lights.js): the reflector and the lens are seen in the depth
  for (const h of XT.dev && XT.dev.ceilHoles ? XT.dev.ceilHoles(e) : []) {
    const N = 48,
      ring = [];
    for (let i = 0; i < N; i++) {
      const a = (-i / N) * 2 * Math.PI;
      ring.push(new THREE.Vector2(h.p.x + Math.cos(a) * h.r, h.p.y + Math.sin(a) * h.r));
    }
    sh.holes.push(new THREE.Path(ring));
  }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false });
  const m = new THREE.Mesh(geo, matFor(hex2rgb(col)));
  m.userData.base = m.material;
  m.userData.part = CEILK[e.kind];
  m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edgeMat());
  l.userData.edge = true;
  l.visible = V3.edges;
  g.add(l);
  g.position.z = e.z;
  // boards: free edges up to the slab, steps to the neighbouring ceilings (in world z: lowered by e.z)
  const bmb = MB((x, y, zz) => [x, y, zz - e.z]);
  bmb.tag(e.kind === 'gkl' ? 'Короб / перепад ГКЛ' : 'Перепад потолка');
  ceilBoardsMesh(e, bmb, col, e.kind === 'gkl' ? ceilTh(e) : 12.5);
  const bm = bmb.meshes();
  if (bm.length) groupAddMesh(g, meshGroup(bm, { edges: true }));
  return g;
}
/** Polygon (array points) clipped by an axis-aligned rectangle (Sutherland–Hodgman, the window is convex). */
function clipRect(poly, x0, y0, x1, y1) {
  let out = poly;
  for (const [k, v, keepGreater] of [
    [0, x0, true],
    [0, x1, false],
    [1, y0, true],
    [1, y1, false]
  ]) {
    const inp = out;
    out = [];
    const ins = p => (keepGreater ? p[k] >= v : p[k] <= v);
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i],
        b = inp[(i + 1) % inp.length];
      if (ins(a)) out.push(a);
      if (ins(a) !== ins(b)) {
        const t = (v - a[k]) / (b[k] - a[k]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    if (out.length < 3) return [];
  }
  return out;
}
/**
 * The hanger of a frame ceiling by the gap: { gap (mm, from the web of the main profile to the slab), reach, kind: 'direct' | 'clamp', rod }. The direct hanger stands while its length
 * is enough for the gap (`reach` from the geometry of its model, profile-stock.js directReach; BRK.direct.maxGap while the models' records are missing), then the clamp hanger on a rod;
 * the flag `hkAlways` of the ceiling («Всегда подвес с зажимом на тяге») puts the clamp hanger everywhere. Hangers along the edge track of a niche (they carry `d`) stay direct.
 */
function ceilHanger(e) {
  const th = ceilTh(e) + (e.sys === 'П112' ? 27 : 0);
  const gap = Math.max(1, (e.gap || 100) - th);
  const reach =
    directReach((profileInfo('gp-hanger-u') || {}).meta, (profileInfo('gp-pp-60x27') || {}).meta) || BRK.direct.maxGap;
  return { gap, reach, ...hangerFor(!!e.hkAlways, gap, reach) };
}
function buildCeilParts3(e) {
  const r = ceilLayout(e);
  const R = r.R;
  const xf = (x, y, z) => {
    const q = R.back(P(x, y));
    return [q.x, q.y, z];
  };
  const mb = MB(xf);
  const z = e.z;
  if (e.kind === 'gkl') {
    const th = ceilTh(e);
    mb.tag('Листы ГКЛ');
    const scol = (SHEETS[e.sheet] || SHEETS['ГКЛ']).col;
    for (const c of r.cells) {
      if (c.f > 0.97) {
        mb.box(c.x0 + 4, c.y0 + 4, z, c.x1 - 4, c.y1 - 4, z + th, scol);
        continue;
      }
      // edge sheet: cut along the contour (rounded corners, slanted walls)
      const q = clipRect(
        r.poly.map(p => [p.x, p.y]),
        c.x0 + 4,
        c.y0 + 4,
        c.x1 - 4,
        c.y1 - 4
      );
      if (q.length >= 3) prismL(mb, q, z, z + th, scol);
    }
    // the profiles and the hangers are the sections / the models of frame-parts.js; the boxes are the stand-in until they load
    mb.tag('ПП 60/27 несущий');
    for (const [a, b] of r.bear)
      ceilProfPut(mb, a.x, a.y, a.x, b.y, z + th, 'ПП 60/27 несущий') ||
        mb.box(a.x - 30, a.y, z + th, a.x + 30, b.y, z + th + 27, '#b9c0c8');
    mb.tag('ПП 60/27 основной');
    const zb = e.sys === 'П112' ? z + th + 27 : z + th;
    for (const [a, b] of r.base)
      ceilProfPut(mb, a.x, a.y, b.x, a.y, zb, 'ПП 60/27 основной') ||
        mb.box(a.x, a.y - 30, zb, b.x, a.y + 30, zb + 27, '#a7afb8');
    // the framing of the holes of the spots: the lintels stand at the level of the profiles they hold
    if (r.lint.length) mb.tag('Обрамление спота: перемычка ПП 60/27');
    for (const [a, b] of r.lint)
      ceilProfPut(mb, a.x, a.y, b.x, b.y, z + th, 'Обрамление спота: перемычка ПП 60/27') ||
        mb.box(
          Math.min(a.x, b.x) - (a.x === b.x ? 30 : 0),
          Math.min(a.y, b.y) - (a.y === b.y ? 30 : 0),
          z + th,
          Math.max(a.x, b.x) + (a.x === b.x ? 30 : 0),
          Math.max(a.y, b.y) + (a.y === b.y ? 30 : 0),
          z + th + 27,
          '#b9c0c8'
        );
    mb.tag('Подвесы');
    const ztop = z + (e.gap || 100);
    const HG = ceilHanger(e);
    for (const h of r.hang) {
      const d = h.d || P(1, 0);
      if (!h.d && HG.kind === 'clamp') {
        // the clamp hanger on the main profile (the model by the scheme of the table): the rod from the slab through the hole of the clamp
        mb.tag('Подвес с зажимом для ПП 60/27');
        const okc = clampPut(mb, h.x, h.y, zb, d.x, d.y);
        mb.tag('Тяга подвеса с ушком');
        if (!(okc && rodPut(mb, h.x, h.y, ztop, zb))) {
          mb.tube([h.x, h.y, zb + ROD_LOW_Z], [h.x, h.y, ztop], 2, '#9aa1a9', 8);
          if (!okc) mb.box(h.x - 15, h.y - 15, zb, h.x + 15, h.y + 15, zb + 27, '#6f7883');
        }
        continue;
      }
      // U hanger: the base on the slab, the legs down along the flanges of the profile; a rod when the gap is longer than the legs
      const len = Math.max(1, ztop - zb);
      const put = hangerPut(mb, [h.x, h.y, ztop], [-d.y, d.x, 0], [d.x, d.y, 0], [0, 0, -1], {
        w: h.d ? 30 : 60.4,
        len: Math.min(len, HANGER_H),
        fix: 'Анкер-клин / дюбель 6×40',
        screws: h.d ? 0 : 27
      });
      if (put) {
        if (len > HANGER_H + 27) {
          mb.tag('Тяга подвеса');
          mb.tube([h.x, h.y, zb + 27], [h.x, h.y, ztop - HANGER_H], 2, '#9aa1a9', 8);
        }
      } else {
        mb.tag('Подвесы');
        mb.box(h.x - 15, h.y - 15, zb + 27, h.x + 15, h.y + 15, ztop, '#6f7883');
      }
    }
    if (e.sys === 'П113') {
      // one-level frame: the crab on every crossing of a bearing and a base profile (the plate on the flange edges, the lugs down the flanges)
      mb.tag('Соединитель одноуровневый «краб»');
      for (const q of r.cross) crabPut(mb, q.x, q.y, zb + 27, { screws: e.jk !== 'punch' });
    } else for (const q of r.cross) cross2Put(mb, q.x, q.y, zb, 1, 0);
    if (r.lcross.length) mb.tag('Соединитель одноуровневый «краб»');
    for (const q of r.lcross) crabPut(mb, q.x, q.y, z + th + 27, { screws: e.jk !== 'punch' });
    mb.tag('ПН 28/27 по периметру');
    for (const pts of [r.poly, ...r.holes])
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length];
        if (r.profE.some(f => dist(f.ra, a) + dist(f.rb, b) < 1)) continue;
        const u = nrm(sub(b, a)),
          n = P(-u.y, u.x),
          L = dist(a, b);
        const xf2 = (x, y, zz) => {
          const q = R.back(add(add(a, mul(u, x)), mul(n, y)));
          return [q.x, q.y, zz];
        };
        const m2 = MB(xf2);
        m2.tag('ПН 28/27 по периметру');
        ceilTrackPut(m2, L, z + th, 'ПН 28/27 по периметру') || m2.box(0, 0, z + th, L, 28, z + th + 27, '#8f98a2');
        m2.meshes().forEach(m => {
          // the stand-in / detail of the level of detail goes with the copy (core/mesh.js: lod, det)
          mb.tag(m.tag);
          mb.lod(m.lod || '');
          mb.det(!!m.det);
          mb.raw(m.color, m.op, m.pos);
          mb.det(false);
          mb.lod('');
        });
        // the dowels of the track by the same rule as in the specification: every 500 mm and one more; an edge of a niche hangs on hangers, not on a wall
        if (r.frame.some(f => dist(f.ra, a) + dist(f.rb, b) < 1)) continue;
        for (let i = 0, k = Math.ceil(L / 500); i <= k && L > 120; i++) {
          const q = add(add(a, mul(u, 40 + ((L - 80) * i) / k)), mul(n, 0.6));
          trackNailPut(mb, [q.x, q.y, z + th + 14], [n.x, n.y, 0], 'Дюбель-гвоздь 6×40');
        }
      }
    mb.tag('Короб / перепад ГКЛ');
    const xfW = MB();
    ceilBoardsMesh(e, xfW, scol, ceilTh(e));
    for (const m of xfW.meshes()) {
      // boards are built in world plan coordinates: back into the rotated frame of this builder
      const pos = m.pos,
        out = new Float32Array(pos.length);
      for (let i = 0; i + 2 < pos.length; i += 3) {
        const q = R.to(P(pos[i], pos[i + 1]));
        out[i] = q.x;
        out[i + 1] = q.y;
        out[i + 2] = pos[i + 2];
      }
      mb.raw(m.color, m.op, out);
    }
  } else {
    mb.tag(e.kind === 'stretch' ? 'Полотно' : 'Окраска по плите');
    const sh = r.poly;
    const hl = r.holes || [];
    const all = sh.concat(...hl);
    const tris = THREE.ShapeUtils.triangulateShape(
      sh.map(p => new THREE.Vector2(p.x, p.y)),
      hl.map(h => h.map(p => new THREE.Vector2(p.x, p.y)))
    );
    for (const t of tris)
      mb.tri3(
        e.kind === 'stretch' ? e.str.col : '#f1f0ea',
        [all[t[0]].x, all[t[0]].y, z],
        [all[t[1]].x, all[t[1]].y, z],
        [all[t[2]].x, all[t[2]].y, z]
      );
    if (e.kind === 'stretch') {
      mb.tag(STR_PROF[e.str.prof] || 'Багет');
      for (let i = 0; i < sh.length; i++) {
        const a = sh[i],
          b = sh[(i + 1) % sh.length];
        const u = nrm(sub(b, a)),
          n = P(-u.y, u.x),
          L = dist(a, b);
        const xf2 = (x, y, zz) => {
          const q = R.back(add(add(a, mul(u, x)), mul(n, y)));
          return [q.x, q.y, zz];
        };
        const m2 = MB(xf2);
        m2.box(0, 0, z - 2, L, 25, z + 30, '#8f98a2');
        m2.meshes().forEach(m => mb.raw(m.color, m.op, m.pos));
      }
    }
  }
  return meshGroup(mb.meshes(), { edges: true });
}
/** Boards of a ceiling: area m², running length m, studs m (ПП 60/27 every 600 mm); the boards of curtain niches apart (nA, nL, nst). */
function ceilBoardQ(e) {
  let A = 0,
    L = 0,
    st = 0,
    nA = 0,
    nL = 0,
    nst = 0;
  for (const b of ceilBoards(e)) {
    const h = b.z1 - b.z0;
    const a_ = (b.len * h) / 1e6,
      l_ = b.len / 1000,
      s_ = ((Math.ceil(b.len / 600) + 1) * h) / 1000;
    if (b.kind === 'niche') {
      nA += a_;
      nL += l_;
      nst += s_;
    } else {
      A += a_;
      L += l_;
      st += s_;
    }
  }
  return { A, L, st, nA, nL, nst };
}
XT.ceil = {
  layer: 'Потолки',
  /** the screen boxes of the two caption lines of the ceiling (none when the overlay «ceil» is off) */
  labelBox: e => {
    const T = e.pts && e.pts.length > 2 && overlayVis('ceil') !== 'off' ? ceilCaption(e) : null;
    return T ? T.lines.map(r => captionBox(r.t, r.s, T.font, 'left', 'middle')) : null;
  },
  /** Miniature of the row «Полотно натяжное»: a plate of the colour of the film. */
  specThumb: (e, row) =>
    /^Полотно натяжное/.test(row.name || '') && e.str && e.str.col
      ? { sample: { k: 'swatch', col: e.str.col, tile: false } }
      : undefined,
  prims: e => closedSegs(ceilPts(e)),
  dist: e => null,
  keys: e => [...e.pts.map(p => ({ p, k: 'end' })), ...closedSegs(e.pts).map(s => ({ p: mid(s.a, s.b), k: 'mid' }))],
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost, col) {
    drawCeilPlan(e, color, o, ghost, col);
    if (!ghost) ovDraw('ceilgrid', () => drawCeilLightsOverlay(e, o));
  },
  k3: e => [
    ceilCut(e).pts,
    ceilCut(e).holes,
    ceilLightsKey(e),
    ceilBoards(e).map(b => [b.a, b.b, b.z0, b.z1]),
    e.sep,
    e.cOut,
    e.cIn
  ],
  build3(e) {
    const g = buildCeil3(e);
    if (g) addCeilSpotHoles(e, g);
    return g;
  },
  parts3(e) {
    const g = buildCeilParts3(e);
    addCeilLightParts(e, g);
    return g;
  },
  /**
   * «Низ потолка, отметка» and «Высота пространства до плиты» are one thing seen from two sides: the slab over the ceiling stays where it is
   * (`slabUnder`), the ceiling hangs from it. Typing one of them moves the other, so that the top of the ceiling space (z + gap) stays under the slab
   * and never goes through it.
   */
  onSet(e, p) {
    if (p !== 'z' && p !== 'gap') return;
    const under = slabUnder(e.pts);
    if (p === 'z') {
      e.z = Math.max(0, Math.min(under, Math.round(+e.z || 0)));
      e.gap = Math.round(under - e.z);
    } else {
      e.gap = Math.max(0, Math.min(under, Math.round(+e.gap || 0)));
      e.z = Math.round(under - e.gap);
    }
  },
  group: e =>
    e.kind === 'gkl'
      ? `Потолок ${e.sys}, ${e.layers}×${e.sheet}`
      : e.kind === 'stretch'
        ? `Потолок натяжной, ${STR_MAT[e.str.mat]}`
        : 'Потолок по плите',
  panel(e) {
    const r = ceilLayout(e);
    const bq = ceilBoardQ(e),
      grp = ceilGroup(e);
    const info = `<dl class="props">${cR('Площадь', fmtNum(r.A, 2) + ' м²')}${cR('Периметр', fmtNum(r.Pm, 2) + ' м')}${bq.A > 0.005 ? cR('Короба и перепады', `${fmtNum(bq.A, 2)} м² · ${fmtNum(bq.L, 2)} м`) : ''}${r.frame.length ? cR('Ниша карниза', `кромка ${fmtNum(r.frameL, 2)} м · бортик ${fmtNum(bq.nA, 2)} м²${e.kind === 'gkl' ? ` · подвесов ${r.hangTrack} шт` : ''}`) : ''}${grp.length > 1 ? cR('Единый каркас', `с ${grp.length - 1} потол. (общий раскрой, без ПН на стыке)`) : ''}${e.kind === 'gkl' ? cR('Листов (раскрой)', r.sheets + ' шт') + cR('Подвесов', r.hang.length + ' шт') + cR('ПП 60/27', fmtNum(r.bearL + r.baseL + r.lintL, 1) + ' м') : ''}${e.kind === 'stretch' ? cR('Закладных под светильники', stretchLights(e) + ' шт') : ''}</dl>`;
    const G = [
      [
        'Общее',
        CEILK[e.kind],
        [
          ['Тип', 'kind', 's', Object.entries(CEILK)],
          ['Низ потолка, отметка', 'z', 'n'],
          ['Высота пространства до плиты', 'gap', 'n'],
          ['Наружные углы', 'cOut', 's', Object.entries(CEIL_CORN)],
          ['Наружные углы: R / катет, мм', 'rOut', 'n'],
          ['Внутренние углы', 'cIn', 's', Object.entries(CEIL_CORN_IN)],
          ['Внутренние углы: R / катет, мм', 'rIn', 'n'],
          ['Теневой зазор у стен (с теневым профилем), мм', 'shadowGap', 'n'],
          ...(e.kind === 'gkl'
            ? [['Отдельная конструкция (свой каркас, не объединять с соседними ГКЛ-потолками)', 'sep', 'b']]
            : [])
        ]
      ]
    ];
    if (e.kind === 'gkl')
      G.push([
        'Каркас и обшивка',
        e.sys,
        [
          ['Система', 'sys', 's', Object.entries(CEIL_SYS)],
          [
            'Слоёв ГКЛ',
            'layers',
            's',
            [
              [1, '1'],
              [2, '2']
            ]
          ],
          [
            'Толщина листа, мм',
            'sht',
            's',
            [
              ['', '12,5'],
              [9.5, '9,5']
            ]
          ],
          [
            'Лист',
            'sheet',
            's',
            Object.keys(SHEETS)
              .filter(k => !k.startsWith('b:'))
              .map(k => [k, SHEETS[k].n])
          ],
          ['Шаг несущих ПП', 'stepC', 'n'],
          ['Шаг основных ПП', 'stepB', 'n'],
          ['Шаг подвесов', 'stepH', 'n'],
          ['Спот на профиле', 'spf', 's', SPOT_WAYS],
          [
            'Крепление соединителей',
            'jk',
            's',
            [
              ['screw', 'саморезы (по 1 в каждый загиб краба)'],
              ['punch', 'просекатель (саморезы не считаются, инструмент в спецификацию не входит)']
            ]
          ],
          ['Всегда подвес с зажимом на тяге (прямые не ставить)', 'hkAlways', 'b'],
          [
            'Крепление соединителей',
            'jk',
            's',
            [
              ['screw', 'саморезы (по 1 в каждый загиб краба)'],
              ['punch', 'просекатель (саморезы не считаются, инструмент в спецификацию не входит)']
            ]
          ],
          [
            'Вид подвеса',
            'hk',
            's',
            [
              ['auto', `авто: прямой до отступа ${BRK.direct.maxGap} мм, дальше — с зажимом на тяге`],
              ['direct', 'прямой'],
              ['clamp', 'с зажимом на тяге (ПП 60×27)']
            ]
          ],
          [
            'Звукоизоляция (ТехноНИКОЛЬ)',
            'ac',
            's',
            [['', 'нет'], ...Object.entries(SND_CEIL).map(([k, v]) => [k, v.n])]
          ],
          ...(e.ac
            ? [
                [
                  'Подвесы акустического потолка',
                  'achg',
                  's',
                  [
                    ['direct', 'прямые'],
                    ['vibro', 'виброподвесы']
                  ]
                ],
                ['По документу', (sndCeilInfo(e) || {}).text || '', 'r']
              ]
            : []),
          ['Цвет окраски', 'fin.col', 'c']
        ]
      ]);
    if (e.kind === 'stretch')
      G.push([
        'Полотно и профиль',
        STR_MAT[e.str.mat],
        [
          ['Полотно', 'str.mat', 's', Object.entries(STR_MAT)],
          ['Фактура', 'str.fin', 's', Object.entries(STR_FIN)],
          ['Цвет', 'str.col', 'c'],
          ['Профиль', 'str.prof', 's', Object.entries(STR_PROF)]
        ]
      ]);
    if (e.kind === 'slab') G.push(['Отделка', '', [['Цвет', 'fin.col', 'c']]]);
    return (
      xGroups(e, G) +
      `<div class="hd">Расчёт</div><div class="pgfull">${info}</div><dl class="props"><dt></dt><dd class="hint">Шаги профилей и подвесов — ориентировочные, уточняются по техлисту Кнауф П11 под конкретную нагрузку.</dd></dl>`
    );
  },
  spec(e, put) {
    const r = ceilLayout(e);
    const S_ = 'Потолки';
    const curved = ceilCurvedLen(e);
    if (curved > 0)
      put(
        S_,
        'carc' + e.kind,
        {
          name:
            e.kind === 'gkl'
              ? 'Профиль ПН 28/27 с надрезами — гнутый по радиусу (скруглённые углы)'
              : e.kind === 'stretch'
                ? 'Профиль натяжного потолка гибкий (на радиусах)'
                : 'Скругление углов: гибкий профиль / арочный уголок',
          u: 'м'
        },
        x => {
          x.q += Math.round(curved * 1.1 * 10) / 10;
          x.ids.push(e.id);
        }
      );
    if (e.kind === 'gkl') {
      put(
        S_,
        'c' + e.sys + e.layers + e.sheet + (e.sht || ''),
        { name: `Потолок ${e.sys}, ${e.layers}×${SHEETS[e.sheet].n}${+e.sht === 9.5 ? ' 9,5 мм' : ''}`, u: 'м²' },
        x => {
          x.q += r.A;
          x.ids.push(e.id);
        }
      );
      // a joint frame: the sheets of the group are cut together (counted once, by its first ceiling),
      // no perimeter track along the joints; boards (free edges, steps) — their own sheets, tracks and studs
      const grp = ceilGroup(e),
        bq = ceilBoardQ(e);
      const sheetRaw = c => {
        const rc = c === e ? r : ceilLayout(c);
        const q_ = ceilBoardQ(c);
        return (rc.sheetsRaw || 0) + ((q_.A + q_.nA) * (c.layers || 1) * 1.1) / (1.2 * 2.5);
      };
      if (grp[0] === e)
        put(
          S_,
          'cs' + e.sheet + (e.sht || ''),
          { name: `Лист ${SHEETS[e.sheet].n} 1200×2500×${+e.sht === 9.5 ? '9,5' : '12,5'} (по раскрою)`, u: 'шт' },
          x => {
            x.q += Math.ceil(grp.reduce((a, c) => a + sheetRaw(c), 0));
            for (const c of grp) x.ids.push(c.id);
          }
        );
      // bars of standard lengths from the real pieces of the layout (profile-stock.js): «шт × длина», the metres are for reference, the mass by the table
      const chunk = (B, c) => {
        const o = [];
        for (let q = B; q > 0.5; q -= c) o.push(Math.min(c, q));
        return o;
      };
      const ppPlan = barPlan(
        [...r.bear, ...r.base, ...r.lint].map(([a, b]) => dist(a, b)).concat(chunk(bq.st * 1000, 3000))
      );
      const ref = pl => String(pl.metres.toFixed(1)).replace('.', ',');
      if (ppPlan.n) {
        put(
          S_,
          'cpp' + ppPlan.stock,
          { name: `Профиль ПП 60/27, L=${ppPlan.stock} (справочно ${ref(ppPlan)} п. м)`, u: 'шт' },
          x => {
            x.q += ppPlan.n;
            x.ids.push(e.id);
          }
        );
        if (ppPlan.spl)
          put(
            S_,
            'cppspl',
            {
              name: 'Соединитель профилей ПП 60/27 — наращивание длиннее 4500 мм (длина нахлёста — уточнить)',
              u: 'шт'
            },
            x => {
              x.q += ppPlan.spl;
              x.ids.push(e.id);
            }
          );
        put(
          S_,
          'cppm',
          {
            name: `Масса профиля ПП 60/27, кг (по таблице: ${profMass('ПП 60/27')} кг/м × длина хлыстов)`.replace(
              '.',
              ','
            ),
            u: 'кг'
          },
          x => {
            x.q = Math.round((x.q + profMass('ПП 60/27') * ppPlan.metres) * 100) / 100;
            x.ids.push(e.id);
          }
        );
      }
      // the perimeter track without the niche edges (they have their own lines below): the edges of the contour, scaled by the joints cut out
      const pnTot = Math.max(0, r.Pm - ceilJointLen(e) - r.frameL - r.profL) + 2 * bq.L;
      const edges = [r.poly, ...r.holes].flatMap(pts => pts.map((a, i) => dist(a, pts[(i + 1) % pts.length])));
      const kE = r.Pm > 0 ? Math.max(0, Math.max(0, r.Pm - ceilJointLen(e) - r.frameL - r.profL)) / r.Pm : 0;
      const pnPieces = edges.map(l => l * kE).concat(chunk(2 * bq.L, 3000));
      const pnPlan = barPlan(pnPieces);
      if (pnPlan.n) {
        put(
          S_,
          'cpn' + pnPlan.stock,
          { name: `Профиль ПН 28/27, L=${pnPlan.stock} (справочно ${ref(pnPlan)} п. м)`, u: 'шт' },
          x => {
            x.q += pnPlan.n;
            x.ids.push(e.id);
          }
        );
        put(
          S_,
          'cpnm',
          {
            name: `Масса профиля ПН 28/27, кг (по таблице: ${profMass('ПН 28/27')} кг/м × длина хлыстов)`.replace(
              '.',
              ','
            ),
            u: 'кг'
          },
          x => {
            x.q = Math.round((x.q + profMass('ПН 28/27') * pnPlan.metres) * 100) / 100;
            x.ids.push(e.id);
          }
        );
      }
      if (pnPieces.some(l => l > 0.5))
        put(S_, 'cpnd', { name: 'Дюбель-гвоздь для ПН 28/27 (шаг 500, как у направляющих стен)', u: 'шт' }, x => {
          x.q += pnPieces.reduce((t, l) => t + (l > 0.5 ? Math.ceil(l / 500) + 1 : 0), 0);
          x.ids.push(e.id);
        });
      if (r.frame.length) {
        put(S_, 'cnf', { name: 'Профиль ПН 28/27, L=3000 — обрамление ниши карниза (кромка)', u: 'шт' }, x => {
          x.q += Math.ceil((r.frameL / 3) * 1.05);
          x.ids.push(e.id);
        });
        put(S_, 'cnu', { name: 'Уголок перфорированный алюминиевый 25×25, L=3000 — кромка ниши', u: 'шт' }, x => {
          x.q += Math.ceil((r.frameL / 3) * 1.05);
          x.ids.push(e.id);
        });
        if (bq.nA > 0.005) {
          put(S_, 'cnb' + e.sheet, { name: `Бортик ниши карниза, ${SHEETS[e.sheet].n}`, u: 'м²' }, x => {
            x.q += Math.round(bq.nA * 100) / 100;
            x.ids.push(e.id);
          });
          put(S_, 'cns', { name: 'Профиль ПП 60/27, L=3000 — стойки бортика ниши (шаг 600)', u: 'шт' }, x => {
            x.q += Math.ceil((bq.nst / 3) * 1.05);
            x.ids.push(e.id);
          });
        }
      }
      if (bq.A > 0.005)
        put(S_, 'cbx' + e.sheet, { name: `Короба и перепады потолка, ${SHEETS[e.sheet].n}`, u: 'м²' }, x => {
          x.q += Math.round(bq.A * 100) / 100;
          x.ids.push(e.id);
        });
      const sc = e.ac ? SND_CEIL[e.ac] : null;
      // hangers: the direct ones (to the slab with dowels, to the profile with screws LN — the numbers of BRK), or the clamp ones on a rod (the dowel through the eye of the rod,
      // the clamp needs no screws); the rod is ordered by length (series of the table 250–1000)
      const HG = ceilHanger(e);
      const nTrack = r.hang.filter(h => h.d).length,
        nMain = r.hang.length - nTrack;
      const nClamp = HG.kind === 'clamp' && !(sc && e.achg === 'vibro') ? nMain : 0;
      const nDirect = r.hang.length - nClamp;
      if (nDirect)
        put(
          S_,
          sc && e.achg === 'vibro' ? 'chgv' : 'chg',
          { name: sc && e.achg === 'vibro' ? 'Виброподвес (акустический)' : 'Подвес прямой / с тягой', u: 'шт' },
          x => {
            x.q += nDirect;
            x.ids.push(e.id);
          }
        );
      if (nClamp) {
        put(S_, 'chc', { name: 'Подвес с зажимом для ПП 60×27 (ТУ 25.11.23-003-19209435-2017)', u: 'шт' }, x => {
          x.q += nClamp;
          x.ids.push(e.id);
        });
        put(
          S_,
          'chr' + HG.rod.len + (HG.rod.cut > 0.5 ? 'c' + Math.round(HG.rod.cut) : ''),
          {
            name: `Тяга подвеса с зажимом Ø4, L=${HG.rod.len}${HG.rod.over ? ` (нужно ${Math.round(HG.rod.need)} — больше 1000, уточнить)` : HG.rod.cut > 0.5 ? ` — укоротить до ${Math.round(HG.rod.need)}` : ''}`,
            u: 'шт'
          },
          x => {
            x.q += nClamp;
            x.ids.push(e.id);
          }
        );
        put(S_, 'chra', { name: 'Анкер-клин / дюбель 6×40 — тяга к плите через ушко', u: 'шт' }, x => {
          x.q += nClamp;
          x.ids.push(e.id);
        });
      }
      // the dowels and screws of the direct hangers (the catalogue numbers); the clamp hangers have the dowel of the rod above
      const KH = sc && e.achg === 'vibro' ? BRK.vibro : BRK.direct;
      if (nDirect) {
        put(S_, 'chgd', { name: 'Анкер-клин / дюбель 6×40 для подвесов', u: 'шт' }, x => {
          x.q += nDirect * KH.dowel;
          x.ids.push(e.id);
        });
        put(S_, 'chgs', { name: 'Шуруп LN 9 (подвес — профиль)', u: 'шт' }, x => {
          x.q += nDirect * KH.screw;
          x.ids.push(e.id);
        });
      }
      if (sc) {
        // ТН-ПОТОЛОК Акустик Каркас: plates 1200×600 over the whole area, vibration tape on the perimeter track, joints sealed
        put(
          S_,
          'cakp' + sc.plate,
          { name: `ТЕХНОАКУСТИК ${sc.plate} мм, плита ${SND_PLATE.w}×${SND_PLATE.l} мм`, u: 'шт' },
          x => {
            x.q += Math.ceil(r.A / ((SND_PLATE.w * SND_PLATE.l) / 1e6));
            x.ids.push(e.id);
          }
        );
        put(S_, 'cakt', { name: 'Лента виброизоляционная на направляющий профиль', u: 'м' }, x => {
          x.q += Math.round(r.Pm * 10) / 10;
          x.ids.push(e.id);
        });
        put(
          S_,
          'caks',
          { name: 'Герметик ТЕХНОНИКОЛЬ универсальный нейтральный силиконовый белый — шов по периметру', u: 'м' },
          x => {
            x.q += Math.round(r.Pm * 10) / 10;
            x.ids.push(e.id);
          }
        );
      }
      put(
        S_,
        'ccn' + e.sys,
        { name: e.sys === 'П113' ? 'Соединитель одноуровневый «краб»' : 'Соединитель двухуровневый', u: 'шт' },
        x => {
          x.q += r.conn + (e.sys === 'П113' ? r.lcross.length : 0);
          x.ids.push(e.id);
        }
      );
      if (e.sys !== 'П113' && r.lcross.length)
        put(S_, 'ccnП113', { name: 'Соединитель одноуровневый «краб»', u: 'шт' }, x => {
          x.q += r.lcross.length;
          x.ids.push(e.id);
        });
      // the crab is screwed with one self-tapping metal screw into every lug (the owner's rule 2026-12-13; the number of lugs is the model's `meta.lugs`);
      // a punch tool (`jk: 'punch'`) makes the joint without screws: no row, no tool in the specification
      const crabLugs = ((profileInfo('gp-crab-pp') || {}).meta || {}).lugs;
      const crabs = (e.sys === 'П113' ? r.conn : 0) + r.lcross.length;
      if (crabs && e.jk !== 'punch' && crabLugs)
        put(S_, 'cscr', { name: 'Шуруп LN 9 — саморез по металлу (клоп) — краб, по 1 в каждый загиб', u: 'шт' }, x => {
          x.q += crabs * crabLugs;
          x.ids.push(e.id);
        });
      put(S_, 'ctn', { name: 'Шуруп TN 25 (≈23 шт/м² на слой, ориентир.)', u: 'шт' }, x => {
        x.q += Math.ceil(r.A * 23 * (e.layers || 1));
        x.ids.push(e.id);
      });
    } else if (e.kind === 'stretch') {
      put(
        S_,
        's' + e.str.mat + e.str.fin,
        { name: `Полотно натяжное, ${STR_MAT[e.str.mat].toLowerCase()}, ${STR_FIN[e.str.fin]}`, u: 'м²' },
        x => {
          x.q += r.A;
          x.ids.push(e.id);
        }
      );
      // the hidden-rail profile (ПК-14) of a niche in the stretch ceiling is the edge profile there: not counted twice
      const pk = r.frame.filter(f => f.kind === 'stretch').reduce((t, f) => t + f.len, 0) / 1000;
      put(S_, 'sp' + e.str.prof, { name: `Профиль: ${STR_PROF[e.str.prof].toLowerCase()}`, u: 'м' }, x => {
        x.q += Math.max(0, r.Pm - pk);
        x.ids.push(e.id);
      });
      if (e.str.prof === 'wall' || e.str.prof === 'ceil')
        put(S_, 'sv', { name: 'Вставка маскировочная', u: 'м' }, x => {
          x.q += Math.max(0, r.Pm - pk);
          x.ids.push(e.id);
        });
      put(S_, 'sc', { name: 'Обработка углов', u: 'шт' }, x => {
        x.q += e.pts.length;
        x.ids.push(e.id);
      });
      const nl = stretchLights(e);
      if (nl)
        put(S_, 'sl', { name: 'Закладная платформа под светильник', u: 'шт' }, x => {
          x.q += nl;
          x.ids.push(e.id);
        });
    } else
      put(S_, 'pl', { name: 'Окраска потолка по плите (подготовка + 2 слоя)', u: 'м²' }, x => {
        x.q += r.A;
        x.ids.push(e.id);
      });
  }
};
function stretchLights(e) {
  return query(
    'dev',
    d => DEVK[d.kind] && DEVK[d.kind].f === 'light' && DEVK[d.kind].mount === 'ceil' && inPoly(d.p, e.pts)
  ).length;
}
