/**
 * blocks/electrical/routing
 *
 * Engineering routes of wires: routing grid, A*, lanes, chases, drops, issues and specification.
 */
import { S, documentState, view, visible } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { C, D2R, TAU, TFONT, ctx } from '../../core/env.js';
import {
  P,
  add,
  ang,
  clamp,
  dist,
  dot,
  fmt,
  fmtNum,
  inPoly,
  mid,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  segPt,
  sub
} from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query, queryFirst } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import {
  LV,
  byId,
  colPoly,
  computeType,
  coreOf,
  isKnauf,
  isRC,
  lvCur,
  scrMinAll,
  sholePoly,
  slabUnder,
  typeOf,
  wallInfo
} from '../building/index.js';
import { hex2rgb } from '../catalog/index.js';
import { sewObstacles } from '../plumbing/index.js';
import { DEVK, METHODS, devF } from '../routing/index.js';
import { log } from '../uikit/index.js';
import { hexA, pathPoly, w2s } from '../view2d/index.js';
import { lazyPart, meshGroup } from '../view3d/index.js';
import { boxBareEnd, boxChase3D, boxConduitEnd, boxEndKey, boxEndsLen, boxHalf, boxLayout } from './backboxes.js';
import { wireHopPass, wireHopSpec, wireStackPass } from './cable-hops.js';
import { WKN, cableOD, gofraFor, wireColor, wireKind } from './cables.js';
import {
  clipAxisOff,
  clipModel,
  clipRowOffsets,
  clipSize,
  clipSpec,
  clipStations,
  clipUp,
  clipsOn
} from './conduit-clips.js';
import { devZEff } from './dev-height.js';
import { jbAll, jbAtPoint, jbEntryPt, jbFrame, jbIssues, jbOfDev, jbPorts, jbSpec } from './junction-boxes.js';
import { panelDims, panelLayout } from './panel.js';
import {
  GOF_COL,
  ceilBackbox,
  combHolder,
  conduit,
  conduitRibs,
  dowelClamp,
  drawJunctionBox,
  splitPath,
  trimEnd
} from './wire-parts.js';
import { wireClass, wireGroupIssues } from './wiring.js';

/* ---------- routing grid (orthogonal A*) ---------- */
const RG = { v: -1, g: {} };
const WPEN = w => {
  const c = coreOf(w).cls;
  if (isKnauf(w)) return 8;
  if (c === 'conc' || w.bearing) return 45;
  if (c === 'brick') return 16;
  return 12;
};
function routeGrid(method) {
  const sg = rtInputSig();
  if (RG.v !== sg) {
    RG.v = sg;
    RG.g = {};
  }
  if (RG.g[method]) return RG.g[method];
  const ws = query('wall');
  const ps = query(['wall', 'dev', 'wire', 'col', 'beam', 'ceil']).flatMap(samplePts);
  if (!ps.length) return null;
  const xs = ps.map(p => p.x),
    ys = ps.map(p => p.y);
  const x0 = Math.min(...xs) - 1200,
    y0 = Math.min(...ys) - 1200,
    x1 = Math.max(...xs) + 1200,
    y1 = Math.max(...ys) + 1200;
  const cs = Math.max(100, Math.ceil(Math.max(x1 - x0, y1 - y0) / 320 / 50) * 50);
  const nx = Math.ceil((x1 - x0) / cs),
    ny = Math.ceil((y1 - y0) / cs),
    N = nx * ny;
  const wall = new Int32Array(N).fill(-1),
    pen = new Float32Array(N),
    obs = new Uint8Array(N),
    ceilV = new Float32Array(N).fill(-1),
    beamZ = new Float32Array(N).fill(Infinity),
    soft = new Float32Array(N);
  let air = null;
  const fill = (poly, fn) => {
    const bx = poly.map(p => p.x),
      by = poly.map(p => p.y);
    const i0 = Math.max(0, Math.floor((Math.min(...bx) - x0) / cs)),
      i1 = Math.min(nx - 1, Math.floor((Math.max(...bx) - x0) / cs)),
      j0 = Math.max(0, Math.floor((Math.min(...by) - y0) / cs)),
      j1 = Math.min(ny - 1, Math.floor((Math.max(...by) - y0) / cs));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = P(x0 + (i + 0.5) * cs, y0 + (j + 0.5) * cs);
        if (inPoly(c, poly)) fn(j * nx + i);
      }
  };
  for (const w of ws) {
    const pw = WPEN(w);
    fill(wallInfo(w).poly, k => {
      wall[k] = w.id;
      pen[k] = pw;
    }); // thin walls narrower than a cell: sample along axis
    const L = dist(w.a, w.b);
    for (let t = 0; t <= L; t += cs / 2) {
      const p = add(w.a, mul(nrm(sub(w.b, w.a)), t));
      const i = Math.floor((p.x - x0) / cs),
        j = Math.floor((p.y - y0) / cs);
      if (i >= 0 && j >= 0 && i < nx && j < ny) {
        const k = j * nx + i;
        if (wall[k] < 0) {
          wall[k] = w.id;
          pen[k] = pw;
        }
      }
    }
  }
  for (const c of query('col')) fill(colPoly(c), k => (obs[k] = 1));
  // outside the building (no slab, no floor zone, no wall under the cell) a cable has nothing to lie in: such cells
  // cost a lot — a route goes along the facade only when a device stands outside
  const foot = query(['slab', 'floorz'], e => e.pts && e.pts.length > 2);
  let out = null;
  if (foot.length) {
    out = new Uint8Array(N).fill(1);
    for (const f of foot) fill(f.pts, k => (out[k] = 0));
    for (let k = 0; k < N; k++) if (wall[k] >= 0) out[k] = 0;
  }
  // in the floor a cable keeps away from wet zones and from under fixed things (bath, tray, WC, kitchen, wardrobes)
  if (method === 'floor')
    for (const o of sewObstacles()) {
      if (o.cls === 'wall') continue;
      const wet = o.e && o.e.type === 'fix' && ['bath', 'shower', 'wcfloor', 'wcinst'].includes(o.e.kind);
      fill(o.poly, k => (soft[k] = Math.max(soft[k], wet ? 14 : 5)));
    }
  if (method === 'ceil') {
    // a junction box on the slab: routes go round it to their entries, not through it
    for (const b of S.ents.filter(e => e.type === 'dev' && e.kind === 'jboxc' && visible(e))) {
      const r = 95;
      fill(
        [P(b.p.x - r, b.p.y - r), P(b.p.x + r, b.p.y - r), P(b.p.x + r, b.p.y + r), P(b.p.x - r, b.p.y + r)],
        k => (soft[k] = Math.max(soft[k], 30))
      );
    }
    for (const b of query('beam')) {
      const zb = (b.zt || S.ceil) - (b.h || 0);
      if (zb < S.ceil - 20) fill(XT.beam.poly(b), k => (beamZ[k] = Math.min(beamZ[k], zb)));
    }
    for (const c of query('ceil', e => e.kind !== 'slab'))
      fill(c.pts, k => (ceilV[k] = Math.max(ceilV[k], S.ceil - (c.z || S.ceil))));
    air = ceilAir(N, fill);
  }
  const near = new Uint8Array(N);
  if (method !== 'wall')
    for (let k = 0; k < N; k++) {
      if (wall[k] >= 0) continue;
      const i = k % nx,
        j = (k / nx) | 0;
      let fd = 0;
      for (let d = 1; d <= 3 && !fd; d++)
        for (const [di, dj] of [
          [d, 0],
          [-d, 0],
          [0, d],
          [0, -d]
        ]) {
          const I = i + di,
            J = j + dj;
          if (I >= 0 && J >= 0 && I < nx && J < ny && wall[J * nx + I] >= 0) {
            fd = d;
            break;
          }
        }
      near[k] = fd;
    }
  const G = {
    method,
    x0,
    y0,
    cs,
    nx,
    ny,
    wall,
    pen,
    obs,
    ceilV,
    near,
    beamZ,
    soft,
    out,
    air,
    cell: p => {
      const i = clamp(Math.floor((p.x - x0) / cs), 0, nx - 1),
        j = clamp(Math.floor((p.y - y0) / cs), 0, ny - 1);
      return j * nx + i;
    },
    ctr: k => P(x0 + ((k % nx) + 0.5) * cs, y0 + (((k / nx) | 0) + 0.5) * cs)
  };
  RG.g[method] = G;
  return G;
}
function gridCost(G, a, b, use, oth) {
  if (G.obs[b]) return Infinity;
  const wb = G.wall[b];
  let k = 1;
  if (G.beamZ[b] < Infinity) k += 0.5;
  if (G.method === 'wall') {
    if (wb < 0) k = 8;
    else if (use && use[b]) k = 0.6;
  } else {
    if (wb >= 0) {
      k = 4;
      if (G.wall[a] !== wb) k += G.pen[b];
    } else {
      if (use && use[b]) k = 0.55;
      else if (G.near[b]) k = G.near[b] === 2 ? 0.72 : 0.85;
      if (G.method === 'ceil' && G.ceilV[b] < 0) k += 5;
      if (G.soft) k += G.soft[b];
      if (oth)
        for (const o of oth)
          if (o[b]) {
            k += 6;
            break;
          }
    }
  }
  // outside the building: nothing to lie in
  if (G.out && G.out[b]) k += 60;
  // under the ceiling with no slab above (a second light, a stair well): the cable would hang in the air
  if (G.air && G.air[b]) k += 80;
  return k;
}
function astarGrid(G, start, goal, use, oth) {
  if (start === goal) return [start];
  const N = G.nx * G.ny;
  const gS = new Float64Array(N * 4).fill(Infinity),
    pr = new Int32Array(N * 4).fill(-1);
  const hp = [];
  const push = (f, s) => {
    hp.push([f, s]);
    let i = hp.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hp[p][0] <= hp[i][0]) break;
      const t = hp[p];
      hp[p] = hp[i];
      hp[i] = t;
      i = p;
    }
  };
  const pop = () => {
    const top = hp[0],
      last = hp.pop();
    if (hp.length) {
      hp[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        if (l < hp.length && hp[l][0] < hp[m][0]) m = l;
        if (r < hp.length && hp[r][0] < hp[m][0]) m = r;
        if (m === i) break;
        const t = hp[m];
        hp[m] = hp[i];
        hp[i] = t;
        i = m;
      }
    }
    return top;
  };
  const gx = goal % G.nx,
    gy = (goal / G.nx) | 0;
  const h = c => (Math.abs((c % G.nx) - gx) + Math.abs(((c / G.nx) | 0) - gy)) * 0.55;
  const DX = [1, 0, -1, 0],
    DY = [0, 1, 0, -1];
  for (let d = 0; d < 4; d++) {
    gS[start * 4 + d] = 0;
    push(h(start), start * 4 + d);
  }
  let it = 0;
  while (hp.length && it++ < 500000) {
    const [f, st] = pop();
    const c = st >> 2,
      d = st & 3;
    const gc = gS[st];
    if (f > gc + h(c) + 1e-6) continue;
    if (c === goal) {
      const path = [];
      let s = st;
      while (s >= 0) {
        path.push(s >> 2);
        s = pr[s];
      }
      return path.reverse();
    }
    const cx = c % G.nx,
      cy = (c / G.nx) | 0;
    for (let nd = 0; nd < 4; nd++) {
      const X = cx + DX[nd],
        Y = cy + DY[nd];
      if (X < 0 || Y < 0 || X >= G.nx || Y >= G.ny) continue;
      const n = Y * G.nx + X;
      const k = gridCost(G, c, n, use, oth);
      if (!isFinite(k)) continue;
      const ng = gc + k + (nd !== d ? 2.5 : 0);
      const ns = n * 4 + nd;
      if (ng < gS[ns]) {
        gS[ns] = ng;
        pr[ns] = st;
        push(ng + h(n), ns);
      }
    }
  }
  return null;
}

/* ---------- wall side info for drops / chases / boxes ---------- */
function hostWallOf(d) {
  if (d.host != null) {
    const h = byId(d.host);
    if (h && h.type === 'wall') return h;
  }
  let best = null,
    bd = Infinity;
  for (const w of query('wall')) {
    const q = segPt(w.a, w.b, d.p);
    const dd = Math.abs(dist(q, d.p) - w.th / 2);
    if (dd < 60 && dd < bd) {
      bd = dd;
      best = w;
    }
  }
  return best;
}
function sideInfo(w, p) {
  const wi = wallInfo(w);
  const sd = dot(sub(p, w.a), wi.n) >= 0 ? 1 : -1;
  const ct = computeType(typeOf(w));
  let y = w.th / 2;
  const L = ct.layers.map(l => {
    const r = { ...l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const side = sd > 0 ? L : L.slice().reverse();
  let fin = 0;
  for (const l of side) {
    if (l.cls === 'plas') fin += l.th;
    else break;
  }
  let sheets = 0;
  for (const l of side) {
    if (l.cls === 'gkl') sheets += l.th;
    else break;
  }
  const core = side.find(l => l.cls !== 'plas' && l.cls !== 'gkl') || side[0];
  const k = isKnauf(w);
  const cav = side.find(l => l.frame);
  return {
    w,
    sd,
    fin,
    sheets,
    core,
    knauf: k,
    cav: cav ? cav.th : 0,
    mat: k ? 'gkl' : core.cls,
    matN: k ? 'ГКЛ (в каркасе)' : core.m
  };
}
const CHASE_N = { aer: 'газобетон', brick: 'кирпич', block: 'блоки', conc: 'монолит ЖБ', pgp: 'ПГП' };
function chaseFor(si, gofD, cab) {
  // returns {mode, depth, width, lvl, msg}
  if (si.knauf) return { mode: 'cavity', depth: 0, width: 0 };
  const od = cableOD(cab);
  const need = gofD + 5;
  if (si.mat === 'conc') {
    const cover = S.elec.cover ?? 25;
    const req = Math.max(0, need - si.fin);
    if (req <= cover) return { mode: 'gofra', depth: req, width: gofD + 10 };
    const req2 = Math.max(0, od + 5 - si.fin);
    if (req2 <= cover)
      return {
        mode: 'nogofra',
        depth: req2,
        width: od + 10,
        lvl: 'warn',
        msg: `Монолит: штроба под гофру Ø${gofD} (${fmt(req)} мм) глубже защитного слоя ${cover} мм — кабель уложен без гофры, штроба ${fmt(req2)} мм.`
      };
    return {
      mode: 'nogofra',
      depth: req2,
      width: od + 10,
      lvl: 'bad',
      msg: `Монолит: штроба ${fmt(req2)} мм даже без гофры глубже защитного слоя арматуры ${cover} мм. Варианты: трасса по полу/потолку, кабель-канал, облицовка ГКЛ.`
    };
  }
  const req = Math.max(0, need - si.fin);
  const r = { mode: 'gofra', depth: req, width: gofD + 10 };
  if (si.core && req > si.core.th / 3)
    Object.assign(r, {
      lvl: 'warn',
      msg: `Штроба ${fmt(req)} мм больше 1/3 толщины стены (${fmt(si.core.th)} мм, ${si.core.m}).`
    });
  return r;
}

/**
 * Cells under a void of the level above (the slab of the next level is missing there or opened by a large hole —
 * a second light, a stair well): a ceiling route has nothing to be fixed to. Only when there is a level above; the top
 * level has its roof. fill(poly, fn) marks the cells of a polygon.
 */
function ceilAir(N, fill) {
  const L = LV();
  if (!L.list || L.list.length < 2) return null;
  const cur = lvCur();
  const up = L.list.filter(l => l.z > cur.z).sort((a, b) => a.z - b.z)[0];
  if (!up) return null;
  const E = up.id === L.cur ? S.ents : L.ents[up.id] || [];
  const slabs = query('slab', e => e.pts && e.pts.length > 2, E);
  if (!slabs.length) return null;
  const air = new Uint8Array(N).fill(1);
  for (const sl of slabs) fill(sl.pts, k => (air[k] = 0));
  // large openings only (> 0.5 m²): a pipe penetration is no void
  for (const h of query('shole', null, E)) {
    const q = sholePoly(h);
    if (Math.abs(polyArea(q)) > 5e5) fill(q, k => (air[k] = 1));
  }
  return air;
}
/* ---------- engineering route of a wire ---------- */
export const RTE = { v: -1, m: new Map() };
/** Default axis height of a route by its method (mm); `under` is the underside of the slab over it (`slabUnder`). */
function routeZDef(method, gof, under) {
  if (method === 'wall') return Math.min(S.ceil, under) + METHODS.wall.dz;
  // with holders the base of a holder lies on the slab: the axis is H + Ø/2 from it (conduit-clips.js)
  if (method === 'floor') {
    if (clipsOn() && clipSize(gof)) return Math.min(-12, -(S.x.screed > 0 ? S.x.screed : 60) + clipAxisOff(gof));
    return -Math.max(12, (S.x.screed || 0) / 2);
  }
  return Math.min(S.ceil, under) - clipAxisOff(gof);
}
/**
 * The heights of the axis of a cable route (the «Отметка трассы» field): `def` — by the method and the room (behind the ceiling: the slab
 * underside minus the holder), `hi` — the highest allowed (under the slab: a route behind the ceiling lies between the slab and the
 * ceiling), `lo` — the lowest, `own` — the height typed by hand (`e.z` with `e.zu`) or null. In a screed (method floor) the height is
 * fixed by the screed: `fixed`, `own` is null.
 * @param {object} e cable route
 * @param {object[]} [ents] the elements of the level of the route when it is not the open one
 * @returns {{def:number,hi:number,lo:number,own:number|null,fixed:boolean}}
 */
export function wireZRange(e, ents) {
  const method = e.method || 'ceil',
    gof = gofraFor(e.cable),
    under = slabUnder(e.pts, ents);
  const def = routeZDef(method, gof, under),
    fixed = method === 'floor';
  const hi = fixed ? def : under - clipAxisOff(gof),
    lo = fixed ? def : gof / 2 + 2;
  return { def, hi, lo, own: !fixed && e.zu && e.z > 0 ? e.z : null, fixed };
}
/** The axis height a route is drawn at: the typed one held between `lo` and `hi`, else the default. Shown by the field «Отметка трассы». */
export function routeZ(e, ents) {
  const r = wireZRange(e, ents);
  return r.own != null ? Math.min(r.hi, Math.max(r.lo, r.own)) : r.def;
}
const KORD = { sw: 1, swp: 1, swx: 1, dim: 1, light: 1, sock: 2, sockIP: 2, sockPow: 3, feed: 3, rj45: 4, tv: 4 };
function rasterPath(G, pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / (G.cs / 3)));
    for (let k = 0; k <= n; k++) {
      const c = G.cell(add(a, mul(sub(b, a), k / n)));
      if (out[out.length - 1] !== c) out.push(c);
    }
  }
  return out;
}
/** The part of the cache key of a route for its height: empty while the height is the default and the slab is the room's. */
function rtZSig(e) {
  const r = wireZRange(e);
  return r.own != null || r.hi < S.ceil - clipAxisOff(gofraFor(e.cable)) - 0.5 ? [r.own, Math.round(r.hi)] : [];
}
function rtSig(e) {
  const ends = [e.from, e.to].map(id => {
    const d = id != null ? byId(id) : null;
    return d
      ? [Math.round(d.p.x), Math.round(d.p.y), devZEff(d), Math.round((d.rot || 0) * 1000), d.host ?? null, d.kind]
      : null;
  });
  return JSON.stringify([
    e.method,
    e.cable,
    e.manual ? e.pts : [e.pts[0], e.pts[e.pts.length - 1]],
    ends,
    S.ceil,
    S.x.screed || 0,
    S.elec.cover ?? 25,
    clipsOn(),
    ...rtZSig(e)
  ]);
}
function rtPack(R) {
  const r1 = v => Math.round(v * 10) / 10;
  return {
    sig: R.sig,
    method: R.method,
    gof: R.gof,
    od: R.od,
    zR: R.zR,
    pts3: R.pts3.map(p => p.map(r1)),
    drops: R.drops.map(d => ({
      p: d.p,
      pin: d.pin,
      f: d.f,
      z0: d.z0,
      z1: d.z1,
      si: d.si ? { mat: d.si.mat, fin: d.si.fin } : null,
      ch: d.ch || null,
      dId: d.d ? d.d.id : null
    })),
    cross: R.cross.map(c => ({ w: c.w, p: c.p, mat: c.mat, bearing: c.bearing })),
    issues: R.issues,
    horiz: R.horiz,
    vert: R.vert,
    len: R.len,
    chase: R.chase,
    clips: R.clips,
    nogofra: R.nogofra,
    dips: R.dips || [],
    bundle: R.bundle || 1,
    cls: R.cls,
    ok: R.ok,
    c1: R.c1 ?? R.horiz,
    cn: R.cn || 0,
    cmax: R.cmax || 0,
    manual: !!R.manual
  };
}
function rtUnpack(o) {
  const R = JSON.parse(JSON.stringify(o));
  R.drops.forEach(d => {
    d.d = d.dId != null ? byId(d.dId) : null;
  });
  R.frozen = true;
  return R;
}
export function rerouteAll() {
  pushUndo();
  for (const w of S.ents) if (w.type === 'wire') delete w.rt;
  RTE.v = -1;
  RTE.sig = null;
  changed();
  log('Трассы проводов пересчитаны заново по текущей архитектуре');
}
/* Everything the cable routes depend on, as one string: walls, columns, beams, ceilings, slabs, devices, fixtures,
   furniture (floor obstacles), pipes (hops), the wires themselves, the other levels' slabs and openings, the ceiling
   height, the screed and the electrical settings. An edit of anything else (annotations, ducts and air equipment,
   light / air calculations, curtains…) keeps the routes, the grids and the stack / hop passes as they are — the
   checks after such an edit no longer re-route the whole house. Computed once per document version. */
const RT_IGNORE = new Set(
  'dim adim rdim text note sect node view3 xline point hatch ellipse spline circle arc line pline lcalc acalc duct hvu ac acl rhatch curtain molding mirror tv arpt cam load reinf'.split(
    ' '
  )
);
const RTI = { v: -1, s: '' };
function rtInputSig() {
  if (RTI.v === documentState.docVer) return RTI.s;
  const parts = [S.ceil, S.x.screed || 0, JSON.stringify(S.elec)];
  for (const e of S.ents)
    if (!RT_IGNORE.has(e.type)) parts.push(JSON.stringify(e, (k, v) => (k === 'rt' ? undefined : v)));
  const L = S.x && S.x.lv;
  if (L && L.list && L.ents)
    for (const l of L.list)
      if (l.id !== L.cur)
        for (const e of query(['slab', 'shole'], null, L.ents[l.id] || [])) parts.push(l.id + ':' + JSON.stringify(e));
  RTI.v = documentState.docVer;
  RTI.s = parts.join('\n');
  return RTI.s;
}
function routeAllWires() {
  const dv = documentState.docVer;
  if (RTE.done && (RTE.v === dv || RTE.sv === dv)) return;
  if (RTE.done) {
    RTE.sv = dv;
    if (rtInputSig() === RTE.sig) return;
  }
  RTE.v = dv;
  RTE.sv = dv;
  RTE.sig = null; // taken after the passes: they write their results into the wires
  RTE.m = new Map();
  RTE.use = {};
  RTE.edges = {};
  RTE.done = false;
  const all = S.ents.filter(e => e.type === 'wire' && e.pts.length >= 2);
  const ws = [];
  for (const e of all) {
    const sg = rtSig(e);
    if (e.rt && e.rt.sig === sg) {
      try {
        const R = rtUnpack(e.rt);
        RTE.m.set(e.id, R);
        const G = routeGrid(R.method);
        if (G && !R.manual) {
          const uk = R.method + '|' + (R.cls || 'power');
          const u =
            RTE.use[uk] && RTE.use[uk].length === G.nx * G.ny
              ? RTE.use[uk]
              : (RTE.use[uk] = new Uint16Array(G.nx * G.ny));
          const hp = R.pts3.filter(p => Math.abs(p[2] - R.zR) < 1).map(p => P(p[0], p[1]));
          for (const k of rasterPath(G, hp)) if (G.wall[k] < 0) u[k]++;
        }
        continue;
      } catch (err) {
        console.error(err);
      }
    }
    ws.push(e);
  }
  const mh = e => {
    const a = e.pts[0],
      b = e.pts[e.pts.length - 1];
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  };
  ws.sort((a, b) => mh(b) - mh(a) || a.id - b.id);
  for (const e of ws) {
    try {
      RTE.m.set(e.id, computeRoute(e));
    } catch (err) {
      console.error(err);
    }
  }
  try {
    assignLanes(ws);
  } catch (err) {
    console.error(err);
  }
  for (const e of ws) {
    const R = RTE.m.get(e.id);
    if (R) {
      R.sig = rtSig(e);
      try {
        e.rt = rtPack(R);
      } catch (err) {
        console.error(err);
      }
    }
  }
  RTE.done = true;
}
export function wireRoute(e) {
  routeAll();
  let r = RTE.m.get(e.id);
  if (!r) {
    r = computeRoute(e);
    RTE.m.set(e.id, r);
  }
  return r;
}
function filletPath(pts, rad) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1],
      b = pts[i],
      c = pts[i + 1];
    const l1 = dist(a, b),
      l2 = dist(b, c);
    const r = Math.min(rad[i] || 0, l1 / 2, l2 / 2);
    if (r < 2 || Math.abs(dot(nrm(sub(b, a)), nrm(sub(c, b)))) > 0.99) {
      out.push(b);
      continue;
    }
    const p1 = add(b, mul(nrm(sub(a, b)), r)),
      p2 = add(b, mul(nrm(sub(c, b)), r));
    for (let k = 0; k <= 6; k++) {
      const t = k / 6,
        u = 1 - t;
      out.push(P(u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, u * u * p1.y + 2 * u * t * b.y + t * t * p2.y));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function assembleRoute(R, P2, rad) {
  const A = R._A,
    B = R._B,
    zR = R.zR,
    method = R.method;
  const P3 = [];
  const pushP = (p, z) => P3.push([p.x, p.y, z]);
  if (A.pin) {
    pushP(A.pin, A.z);
    pushP(A.pin, zR);
    if (method !== 'wall') pushP(A.p, zR);
  } else if (A.ceil) {
    pushP(A.p, A.z);
  }
  {
    const fp = filletPath(P2, rad || P2.map(() => R.rb));
    if (method === 'floor') for (const p of fp) pushP(p, zR);
    else for (const q of zProfile(fp, R)) P3.push(q);
  }
  if (B.pin) {
    if (method !== 'wall') pushP(B.p, zR);
    pushP(B.pin, zR);
    pushP(B.pin, B.z);
  } else if (B.ceil) pushP(B.p, B.z);
  return P3;
}
function segPolyT(a, b, poly) {
  let t0 = 0,
    t1 = 1;
  const d = sub(b, a);
  const c = polyCentroid(poly);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    const e = sub(q, p);
    let n = P(-e.y, e.x);
    if (dot(sub(c, p), n) < 0) n = mul(n, -1);
    const num = dot(sub(a, p), n),
      den = dot(d, n);
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}
// vertical profile: plan route first, then Z — the gofra hugs the slab, goes straight down the beam face, along its soffit and back up
function zProfile(pts, R) {
  R.dips = [];
  const zR = R.zR,
    g = R.gof;
  const beams = query('beam')
    .map(b => ({ poly: XT.beam.poly(b), zb: (b.zt || S.ceil) - (b.h || 0) }))
    .filter(b => b.zb < zR + g / 2 + 2);
  if (!beams.length || pts.length < 2) return pts.map(p => [p.x, p.y, zR]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const Lt = cum[cum.length - 1];
  let iv = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      L = cum[i] - cum[i - 1];
    if (L < 1e-6) continue;
    for (const bm of beams) {
      const r = segPolyT(a, b, bm.poly);
      if (r && r[1] - r[0] > 1e-9)
        iv.push({ s0: cum[i - 1] + r[0] * L, s1: cum[i - 1] + r[1] * L, z: bm.zb - g / 2 - 2, zb: bm.zb });
    }
  }
  if (!iv.length) return pts.map(p => [p.x, p.y, zR]);
  iv.sort((x, y) => x.s0 - y.s0);
  const c = g / 2 + 2;
  const M = [];
  for (const v of iv) {
    const last = M[M.length - 1];
    if (last && v.s0 - last.s1 < 4 * g + 2 * c) {
      last.s1 = Math.max(last.s1, v.s1);
      last.z = Math.min(last.z, v.z);
      last.zb = Math.min(last.zb, v.zb);
    } else M.push({ ...v });
  }
  const at = sv => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < sv) i++;
    const a = pts[i - 1],
      b = pts[i],
      L = cum[i] - cum[i - 1] || 1;
    return add(a, mul(sub(b, a), clamp((sv - cum[i - 1]) / L, 0, 1)));
  };
  const blocks = [];
  const N_ = 4;
  for (const v of M) {
    const sA = Math.max(0, v.s0 - c),
      sB = Math.min(Lt, v.s1 + c),
      dz = zR - v.z;
    const r = Math.max(2, Math.min(1.5 * g, dz / 2.2, (sB - sA) / 2.2));
    const seq = [];
    const arc = (cs, cz, a0, a1) => {
      for (let k = 0; k <= N_; k++) {
        const t = (a0 + ((a1 - a0) * k) / N_) * D2R;
        seq.push([cs + r * Math.cos(t), cz + r * Math.sin(t)]);
      }
    };
    if (sA > r) arc(sA - r, zR - r, 90, 0);
    else seq.push([sA, zR]);
    arc(sA + r, v.z + r, 180, 270);
    for (let i = 0; i < cum.length; i++) if (cum[i] > sA + r && cum[i] < sB - r) seq.push([cum[i], v.z]);
    arc(sB - r, v.z + r, 270, 360);
    if (sB < Lt - r) arc(sB + r, zR - r, 180, 90);
    else seq.push([sB, zR]);
    blocks.push({ k: sA - r, lo: sA - r, hi: sB + r, seq });
    const p = at((v.s0 + v.s1) / 2);
    R.dips.push({ p, z: v.z, zb: v.zb });
  }
  for (let i = 0; i < cum.length; i++) {
    if (blocks.some(b => cum[i] >= b.lo && cum[i] <= b.hi)) continue;
    blocks.push({ k: cum[i], seq: [[cum[i], zR]] });
  }
  blocks.sort((a, b) => a.k - b.k);
  const out = [];
  for (const b of blocks)
    for (const [sv, z] of b.seq) {
      const p = at(clamp(sv, 0, Lt));
      out.push([p.x, p.y, z]);
    }
  return out;
}
export function measureRoute(R) {
  R.horiz = 0;
  R.vert = 0;
  const P3 = R.pts3;
  for (let i = 1; i < P3.length; i++) {
    const a = P3[i - 1],
      b = P3[i];
    R.horiz += Math.hypot(b[0] - a[0], b[1] - a[1]);
    R.vert += Math.abs(b[2] - a[2]);
  }
  R.len = R.horiz + R.vert;
}
function assignLanes(ws) {
  const byM = {};
  for (const e of ws) {
    const R = RTE.m.get(e.id);
    if (!R || !R.path || !R.G) continue;
    (byM[R.method] = byM[R.method] || []).push([e, R]);
  }
  for (const [m, list] of Object.entries(byM)) {
    const G = list[0][1].G;
    const edge = new Map(),
      eDir = new Map();
    const kk = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
    for (const [e, R] of list)
      for (let i = 1; i < R.path.length; i++) {
        const a = R.path[i - 1],
          b = R.path[i];
        if (m !== 'wall' && (G.wall[a] >= 0 || G.wall[b] >= 0)) continue;
        const k = kk(a, b);
        if (!edge.has(k)) edge.set(k, []);
        const L = edge.get(k);
        if (!L.includes(e)) L.push(e);
        // the direction in which this wire goes along the edge (the row keeps its sides at the turns)
        if (!eDir.has(k + '#' + e.id)) {
          const ca = G.ctr(a),
            cb = G.ctr(b);
          eDir.set(k + '#' + e.id, [Math.sign(cb.x - ca.x), Math.sign(cb.y - ca.y)]);
        }
      }
    const ord = e => (KORD[wireKind(e)] || 5) * 1e6 + e.id;
    for (const L of edge.values()) L.sort((a, b) => ord(a) - ord(b));
    RTE.edges[m] = { G, edge };
    const warned = new Set();
    for (const [k, L] of edge) {
      const cl = new Set(L.map(wireClass));
      if (cl.has('light') && cl.has('power'))
        for (const e of L) {
          if (warned.has(e.id)) continue;
          warned.add(e.id);
          const R = RTE.m.get(e.id);
          const c = G.ctr(+k.split('_')[0]);
          if (R)
            R.issues.push({
              lvl: 'warn',
              msg: 'Линия освещения и розеточная линия идут одним пакетом — разнесите (освещение по потолку, розетки по полу/стене).',
              p: c
            });
        }
    }
    for (const [e, R] of list) {
      R.c1 = 0;
      R.cn = 0;
      R.cmax = 0;
      for (let i = 1; i < (R.path || []).length; i++) {
        const a = R.path[i - 1],
          b = R.path[i];
        if (m !== 'wall' && (G.wall[a] >= 0 || G.wall[b] >= 0)) continue;
        const L = edge.get(kk(a, b));
        const n = L ? L.length : 1;
        if (n <= 1) R.c1 += G.cs;
        else {
          R.cn += G.cs / n;
          R.cmax = Math.max(R.cmax, n);
        }
      }
    }
    for (const [e, R] of list) {
      const ci = R.cidx,
        P2 = R.P2;
      if (!ci || P2.length < 2) continue;
      const offs = [];
      for (let j = 0; j < P2.length - 1; j++) {
        const i0 = ci[j],
          i1 = ci[j + 1];
        let o = 0,
          n = 1,
          half = 0,
          same = false;
        if (i1 > i0) {
          const mI = Math.floor((i0 + i1) / 2);
          const ek = kk(R.path[mI], R.path[Math.min(mI + 1, R.path.length - 1)]);
          const L = edge.get(ek);
          if (L && L.length > 1) {
            // all the conduits of the row go the same way: the lanes are counted from the left of the travel, so the row keeps
            // its order at a turn (the inner stays inner); with opposite flows — as before, in the axes of the plan
            const me = eDir.get(ek + '#' + e.id);
            same =
              !!me &&
              L.every(w => {
                const d = eDir.get(ek + '#' + w.id);
                return d && d[0] === me[0] && d[1] === me[1];
              });
            n = L.length;
            // the conduits of a row lie so that their holders touch dovetail to dovetail: the pitch is the width B
            const rows = clipsOn() ? clipRowOffsets(L.map(x => gofraFor(x.cable))) : null;
            if (rows) {
              o = rows[L.indexOf(e)];
              half = Math.max(...rows.map(Math.abs));
            } else {
              const pitch = Math.max(...L.map(x => gofraFor(x.cable))) + 4;
              o = (L.indexOf(e) - (n - 1) / 2) * pitch;
              half = ((n - 1) / 2) * pitch;
            }
          }
        }
        const dx = P2[j + 1].x - P2[j].x,
          dy = P2[j + 1].y - P2[j].y;
        const hz = Math.abs(dx) >= Math.abs(dy);
        offs.push({ o: same ? o * (hz ? Math.sign(dx) : -Math.sign(dy)) : o, half, h: hz, n });
      }
      const Q = P2.map(p => P(p.x, p.y));
      for (let j = 0; j < Q.length; j++) {
        const a = offs[j - 1],
          b = offs[j];
        const use_ = a && b && a.h === b.h ? [b] : [a, b];
        for (const sg of use_) {
          if (!sg) continue;
          if (sg.h) Q[j] = P(Q[j].x, Q[j].y + sg.o);
          else Q[j] = P(Q[j].x + sg.o, Q[j].y);
        }
      }
      const rad = Q.map((q, j) => {
        if (j === 0 || j === Q.length - 1) return 0;
        const a = P2[j - 1],
          b = P2[j],
          c = P2[j + 1];
        const inn = nrm(sub(nrm(sub(c, b)), nrm(sub(b, a))));
        const disp = sub(q, b);
        const half = Math.max(offs[j - 1].half, offs[j].half);
        return Math.max(R.gof * 1.5, R.rb + half - dot(disp, inn) / Math.SQRT2);
      });
      R.bundle = Math.max(...offs.map(x => x.n));
      R.P2o = Q;
      R.pts3 = assembleRoute(R, Q, rad);
      measureRoute(R);
    }
  }
}
/** Radius of a bend of a conduit by its outer diameter, mm. */
export const wireBendR = gof => Math.max(60, 4 * gof);
function computeRoute(e) {
  const method = e.method || 'ceil';
  const gof = gofraFor(e.cable),
    od = cableOD(e.cable);
  const zR = routeZ(e);
  const zr = wireZRange(e);
  const G = routeGrid(method);
  const R = {
    method,
    gof,
    od,
    zR,
    pts3: [],
    drops: [],
    cross: [],
    issues: [],
    horiz: 0,
    vert: 0,
    chase: {},
    clips: 0,
    nogofra: 0,
    ok: false,
    boxes: []
  };
  // how far the axis lies below the nominal one (the room height minus the holder): the grid measures the gap over the ceiling from there
  R.zLow = method === 'ceil' ? Math.max(0, S.ceil - clipAxisOff(gof) - zR) : 0;
  if (zr.own != null && zr.own > zr.hi + 0.5)
    R.issues.push({
      lvl: 'warn',
      msg: `Отметка трассы ${fmt(zr.own)} мм выше низа плиты: трасса принята на ${fmt(Math.round(zR))} мм (под плитой).`,
      p: e.pts[0]
    });
  if (!G || e.pts.length < 2) return R;
  const end = i => {
    const id = i ? e.to : e.from;
    const d = id != null ? byId(id) : null;
    const p = i ? e.pts[e.pts.length - 1] : e.pts[0];
    if (d && d.type === 'dev') {
      const D = DEVK[d.kind] || {};
      // a box: the cable comes to its entry (the one it was drawn to, else the one facing its route)
      const port = d.kind === 'jbox' || d.kind === 'jboxc' ? (i ? e.toPort : e.fromPort) : null;
      const PT = port != null ? jbPorts(d)[port] : null;
      if (d.kind === 'jboxc') {
        // the route comes to a point straight out of the entry, the last piece goes into it
        if (PT) {
          const q = P(PT.p.x, PT.p.y),
            o = PT.out || P(0, 0);
          return { d, p: q, pr: P(q.x + o.x * 80, q.y + o.y * 80), z: Math.min(PT.z, zR), ceil: true };
        }
        return { d, p: d.p, pr: d.p, z: zR, ceil: true };
      }
      // a riser to another floor: the route ends on its own axis (the vertical is the riser's, level-risers.js)
      if (d.kind === 'crise') return { d, p: d.p, pr: d.p, z: zR, ceil: true };
      if (D.mount === 'ceil') return { d, p: d.p, pr: d.p, z: devZEff(d), ceil: true };
      const w = hostWallOf(d);
      const f = devF(d);
      let zD = d.z || 0;
      if (d.kind === 'panel') {
        const H = panelDims().H;
        zD = method === 'floor' ? zD - H / 2 : zD + H / 2;
      }
      if (!w) return { d, p: d.p, pr: add(d.p, mul(f, 80)), z: zD };
      const si = sideInfo(w, d.p);
      const ch = chaseFor(si, gof, e.cable);
      const dep = si.knauf ? si.sheets + Math.min(25, si.cav / 2) : si.fin + ch.depth / 2;
      if (PT)
        return {
          d,
          w,
          si,
          ch,
          p: d.p,
          pin: P(PT.p.x, PT.p.y),
          pr: method === 'wall' ? sub(d.p, mul(f, w.th / 2)) : add(d.p, mul(f, 90)),
          z: PT.z,
          f
        };
      return {
        d,
        w,
        si,
        ch,
        p: d.p,
        pin: sub(d.p, mul(f, dep)),
        pr: method === 'wall' ? sub(d.p, mul(f, w.th / 2)) : add(d.p, mul(f, 90)),
        z: zD,
        f
      };
    }
    return { p, pr: p, z: zR };
  };
  const A = end(0),
    B = end(1);
  const sc = G.cell(A.pr),
    gc = G.cell(B.pr);
  G.gof = gof;
  const cls = wireClass(e);
  R.cls = cls;
  const uk = method + '|' + cls;
  const use =
    RTE.use[uk] && RTE.use[uk].length === G.nx * G.ny ? RTE.use[uk] : (RTE.use[uk] = new Uint16Array(G.nx * G.ny));
  const oth = Object.entries(RTE.use)
    .filter(([k, v]) => k.startsWith(method + '|') && k !== uk && v.length === G.nx * G.ny)
    .map(x => x[1]);
  const manual = !!e.manual;
  const path = manual ? rasterPath(G, [A.pr, ...e.pts.slice(1, -1), B.pr]) : astarGrid(G, sc, gc, use, oth);
  if (path) for (const k of path) if (G.wall[k] < 0 || method === 'wall') use[k]++;
  if (!path) {
    R.issues.push({
      lvl: 'bad',
      msg: 'Не удалось проложить трассу: путь перекрыт колоннами/ригелями или стенами. Смените способ прокладки или задайте трассу вручную.',
      p: A.p
    });
    return R;
  }
  if (manual) {
    R._A = A;
    R._B = B;
    R.P2 = [A.pr, ...e.pts.slice(1, -1), B.pr];
    R.path = path;
    R.cidx = null;
    R.G = G;
    R.rb = wireBendR(gof);
    R.pts3 = assembleRoute(R, R.P2);
    measureRoute(R);
    R.manual = true;
  } else {
    // corners
    const cpts = [],
      cidx = [];
    for (let i = 0; i < path.length; i++) {
      if (i === 0 || i === path.length - 1) {
        cpts.push(path[i]);
        cidx.push(i);
        continue;
      }
      const a = path[i - 1],
        b = path[i],
        c = path[i + 1];
      if (b - a !== c - b) {
        cpts.push(b);
        cidx.push(i);
      }
    }
    if (cidx.length === 1) cidx.push(0);
    let P2 = cpts.map(k => G.ctr(k));
    P2[0] = A.pr;
    if (P2.length > 1) {
      const o = G.ctr(cpts[1]),
        pv = G.ctr(cpts[0]);
      if (Math.abs(o.y - pv.y) < 1) P2[1] = P(P2[1].x, A.pr.y);
      else P2[1] = P(A.pr.x, P2[1].y);
    }
    const n = P2.length - 1;
    if (n > 0) {
      P2[n] = B.pr;
      if (n > 1) {
        const o = G.ctr(cpts[n - 1]),
          pv = G.ctr(cpts[n]);
        if (Math.abs(o.y - pv.y) < 1) P2[n - 1] = P(P2[n - 1].x, B.pr.y);
        else P2[n - 1] = P(B.pr.x, P2[n - 1].y);
      }
    } else P2.push(B.pr);
    R._A = A;
    R._B = B;
    R.P2 = P2;
    R.path = path;
    R.cidx = cidx;
    R.G = G;
    R.rb = wireBendR(gof);
    R.pts3 = assembleRoute(R, P2);
    measureRoute(R);
  }
  for (const dp of R.dips || []) {
    const c = queryFirst('ceil', x => x.kind !== 'slab' && inPoly(dp.p, x.pts));
    if (c && dp.z - gof / 2 < (c.z || S.ceil) + 5)
      R.issues.push({
        lvl: 'warn',
        msg: `Под ригелем (низ +${fmt(dp.zb)}) трасса опускается ниже потолка (+${fmt(c.z)}): нужен короб/обшивка ригеля, иначе гофра будет видна.`,
        p: dp.p
      });
  }
  // drops, chases, boxes
  for (const X of [A, B]) {
    if (!X.pin) continue;
    const dz = Math.abs(zR - X.z);
    R.drops.push({
      p: X.p,
      pin: X.pin,
      f: X.f,
      z0: Math.min(zR, X.z),
      z1: Math.max(zR, X.z),
      si: X.si,
      ch: X.ch,
      d: X.d,
      st: X === A
    });
    if (X.ch && X.ch.mode !== 'cavity') {
      const k = CHASE_N[X.si.mat] || X.si.mat;
      R.chase[k] = (R.chase[k] || 0) + dz;
      if (X.ch.mode === 'nogofra') R.nogofra += dz;
    }
    if (X.ch && X.ch.lvl) R.issues.push({ lvl: X.ch.lvl, msg: X.ch.msg, p: X.p });
  }
  // penetrations and per-cell checks
  let inW = -1,
    entry = null,
    noCeil = null,
    thin = null;
  for (let i = 0; i < path.length; i++) {
    const k = path[i],
      w = G.wall[k];
    if (method !== 'wall') {
      if (w >= 0 && inW < 0) {
        inW = w;
        entry = G.ctr(k);
      } else if (w < 0 && inW >= 0) {
        const ww = byId(inW);
        if (ww) {
          R.cross.push({
            w: inW,
            p: entry,
            mat: isKnauf(ww) ? 'ГКЛ' : coreOf(ww).m || '',
            bearing: !!ww.bearing || isRC(ww)
          });
        }
        inW = -1;
      } else if (w >= 0 && inW >= 0 && w !== inW) {
        inW = w;
      }
    }
    if (method === 'wall' && w >= 0) {
      const ww = byId(w);
      if (ww && !isKnauf(ww)) {
        const c = coreOf(ww).cls;
        const k_ = CHASE_N[c] || c;
        R.chase[k_] = (R.chase[k_] || 0) + G.cs;
        if (c === 'conc') {
          const si = sideInfo(ww, G.ctr(k));
          const ch = chaseFor(si, gof, e.cable);
          if (ch.lvl === 'bad') thin = thin || { msg: ch.msg, p: G.ctr(k) };
        }
      }
    }
    if (method === 'ceil' && w < 0) {
      const gap = G.ceilV[k] - R.zLow;
      if (G.ceilV[k] < 0) noCeil = noCeil || G.ctr(k);
      else if (gap < gof + 10)
        thin = thin || {
          msg:
            gap < clipAxisOff(gof)
              ? `Отметка трассы ниже потолка на ${fmt(Math.round(clipAxisOff(gof) - gap))} мм: кабель окажется открыт.`
              : `Зазор над потолком ${fmt(gap)} мм меньше гофры Ø${gof} + крепёж.`,
          p: G.ctr(k)
        };
    }
  }
  R.noCeil = noCeil || null;
  if (noCeil)
    R.issues.push({
      lvl: 'bad',
      msg: 'Трасса «по потолку» проходит там, где нет подвесного или натяжного потолка: кабель окажется открыт, а штробить плиту перекрытия нельзя. Добавьте потолок или выберите «Пол» / «Стена».',
      p: noCeil
    });
  if (thin) R.issues.push({ lvl: 'bad', msg: thin.msg, p: thin.p });
  if (method === 'floor') {
    const sc_ = typeof scrMinAll === 'function' ? scrMinAll() : S.x.screed || 0;
    if (sc_ < gof + 15)
      R.issues.push({
        lvl: 'bad',
        msg: sc_
          ? `Стяжка ${fmt(sc_)} мм — гофра Ø${gof} не помещается (нужно ≥ ${gof + 15} мм).`
          : 'Не задана стяжка пола (Инженерия → «Стяжка пола») — проложить по полу нельзя.',
        p: A.p
      });
  }
  for (const c of R.cross)
    if (c.bearing)
      R.issues.push({
        lvl: 'warn',
        msg: `Проход через несущую / монолитную стену (${c.mat}) — отверстие согласовать с конструктором.`,
        p: c.p
      });
  R.clips = Math.ceil(Object.values(R.chase).reduce((a, b) => a + b, 0) / 500);
  R.ok = !R.issues.some(i => i.lvl === 'bad');
  return R;
}

/**
 * The caption of a cable in the engineering view (kind, corrugation, cable, length) on the longest segment of its plan route: text, screen
 * point, angle, font, shift across the line; null when the segment is short or the cables run in a bundle on a small scale.
 * @param {object} e wire
 * @param {object} [R] the route (wireRoute)
 * @param {{x:number,y:number}[]} [pts] the plan points of the route
 * @returns {{t:string,s:{x:number,y:number},an:number,font:string,dy:number}|null}
 */
export function wireEngCaption(e, R = wireRoute(e), pts) {
  if (!pts) {
    pts = [];
    for (const p of R.pts3) {
      const q = P(p[0], p[1]);
      if (!pts.length || dist(q, pts[pts.length - 1]) > 0.5) pts.push(q);
    }
  }
  let bi = 0,
    bl = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = dist(pts[i], pts[i + 1]);
    if (l > bl) {
      bl = l;
      bi = i;
    }
  }
  if (!(bl * view.k > 140 && ((R.bundle || 1) < 2 || view.k > 0.9))) return null;
  const a = pts[bi],
    b = pts[bi + 1];
  let an = -ang(sub(b, a));
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  return {
    t: `${WKN[wireKind(e)]} · гофра Ø${R.gof} · ${String(e.cable).replace('ВВГнг(А)-LS ', '')} · ${fmtNum(R.len / 1000, 1)} м`,
    s: w2s(mid(a, b)),
    an,
    font: '11px "IBM Plex Mono", monospace',
    dy: -Math.max(3, (R.gof * view.k) / 2 + 2)
  };
}
/* ---------- drawing (plan, network view) ---------- */
export function drawWireEng(e, o) {
  const R = wireRoute(e);
  const col = o.sel ? C.sel : wireColor(e);
  if (!R.pts3.length) return false;
  const pts = [];
  for (const p of R.pts3) {
    const q = P(p[0], p[1]);
    if (!pts.length || dist(q, pts[pts.length - 1]) > 0.5) pts.push(q);
  }
  ctx.save();
  if (o.dim) ctx.globalAlpha = 0.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = hexA(col, 0.35);
  ctx.lineWidth = Math.max(2.2, R.gof * view.k);
  pathPoly(pts, false);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = o.hover ? 2.4 : 1.4;
  ctx.setLineDash(R.method === 'floor' ? [8, 4] : R.method === 'wall' ? [2, 3] : []);
  pathPoly(pts, false);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const d of R.drops) {
    if (d.ch && d.ch.mode !== 'cavity' && d.f) {
      const s_ = P(d.f.y, -d.f.x); /*along wall*/
      const hw = d.ch.width / 2;
      const q = [
        add(d.p, mul(s_, -hw)),
        add(d.p, mul(s_, hw)),
        add(sub(d.p, mul(d.f, d.si.fin + d.ch.depth)), mul(s_, hw)),
        add(sub(d.p, mul(d.f, d.si.fin + d.ch.depth)), mul(s_, -hw))
      ];
      pathPoly(q);
      ctx.fillStyle = d.ch.lvl === 'bad' ? 'rgba(239,95,95,.55)' : 'rgba(240,180,76,.45)';
      ctx.fill();
    }
    const s = w2s(d.pin);
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(2.5, (R.gof / 2) * view.k), 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
    const BL = d.d && d.f && view.k > 0.25 ? boxLayout(d.d) : null;
    if (BL) {
      // the boxes seen from above: the niche of every post in the wall
      const s_ = P(-d.f.y, d.f.x),
        hw = boxHalf(BL).x;
      ctx.strokeStyle = hexA('#5b8def', 0.9);
      ctx.setLineDash([3, 2]);
      ctx.lineWidth = 1;
      for (const x of new Set(BL.posts.map(p => p.x))) {
        const c = add(d.p, mul(s_, x)),
          bk = sub(c, mul(d.f, BL.rec.meta.dep));
        pathPoly([add(c, mul(s_, -hw)), add(c, mul(s_, hw)), add(bk, mul(s_, hw)), add(bk, mul(s_, -hw))]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }
  for (const c of R.cross) {
    const s = w2s(c.p);
    const r = Math.max(5, R.gof * view.k * 0.8);
    ctx.strokeStyle = c.bearing ? '#ef5f5f' : '#d9dde3';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, TAU);
    ctx.moveTo(s.x - r * 0.7, s.y - r * 0.7);
    ctx.lineTo(s.x + r * 0.7, s.y + r * 0.7);
    ctx.stroke();
  }
  for (const dp of R.dips || []) {
    const s = w2s(dp.p);
    ctx.fillStyle = col;
    ctx.font = `600 11px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⌄', s.x, s.y + 1);
    if (view.k > 0.35) {
      ctx.font = `10px ${TFONT}`;
      ctx.fillText(`под ригелем · +${fmt(Math.round(dp.z))}`, s.x, s.y + 13);
    }
  }
  for (const it of R.issues) {
    const s = w2s(it.p);
    ctx.fillStyle = it.lvl === 'bad' ? '#ef5f5f' : '#e9ab45';
    ctx.beginPath();
    ctx.arc(s.x, s.y - 14, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#16191d';
    ctx.font = `700 10px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', s.x, s.y - 14);
  }
  const T = wireEngCaption(e, R, pts);
  if (T) {
    ctx.translate(T.s.x, T.s.y);
    ctx.rotate(T.an);
    ctx.font = T.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = col;
    ctx.fillText(T.t, 0, T.dy);
  }
  ctx.restore();
  return true;
}
/* ---------- 3D (network view) ---------- */
/** Key of the 3D mesh of a wire: changes when its route changes. */
export function wireRouteKey(e) {
  const R = wireRoute(e);
  if (!R || !R.pts3.length) return 'none';
  const a = R.pts3[0],
    b = R.pts3[R.pts3.length - 1];
  return [
    R.pts3.length,
    Math.round(R.len || 0),
    a.map(Math.round).join(','),
    b.map(Math.round).join(','),
    R.drops.length,
    boxEndKey(e)
  ].join('|');
}
/** Kinds of ceiling luminaires hung on a canopy: they get a ceiling backbox (spots and tracks do not). */
function ceilBoxLight(d) {
  return (
    !!d &&
    d.type === 'dev' &&
    DEVK[d.kind] &&
    DEVK[d.kind].f === 'light' &&
    DEVK[d.kind].mount === 'ceil' &&
    !/^lspot|track/i.test(d.kind)
  );
}
/** Horizontal straight pieces of all routes on the route level, by method (for the clips of conduit packs). */
const HSEG = { v: -1, m: {} };
function hSegs(method) {
  if (HSEG.v !== documentState.docVer) {
    HSEG.v = documentState.docVer;
    HSEG.m = {};
  }
  if (HSEG.m[method]) return HSEG.m[method];
  const out = [];
  for (const w of S.ents) {
    if (w.type !== 'wire' || !visible(w)) continue;
    const R = wireRoute(w);
    if (!R || R.method !== method || !R.pts3.length) continue;
    for (let i = 1; i < R.pts3.length; i++) {
      const a = R.pts3[i - 1],
        b = R.pts3[i];
      if (Math.abs(a[2] - R.zR) > 1 || Math.abs(b[2] - R.zR) > 1) continue;
      const hz = Math.abs(a[1] - b[1]) < 0.5,
        vt = Math.abs(a[0] - b[0]) < 0.5;
      if (!hz && !vt) continue;
      const t0 = hz ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]),
        t1 = hz ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
      if (t1 - t0 < 1) continue;
      out.push({ e: w, hz, t0, t1, c: hz ? a[1] : a[0], z: a[2], gof: R.gof });
    }
  }
  return (HSEG.m[method] = out);
}
/** Conduit holders of one wire: the snap-in holders (conduit-clips.js), or with the setting off the former dowel clamp on a single conduit and one comb holder across a pack. */
function drawConduitClips(mb, e, R) {
  if (R.method !== 'ceil' && R.method !== 'floor') return;
  if (clipsOn()) {
    // the snap-in holders: one at every station of this wire (a bend of a hop has none)
    for (const st of clipStations(R)) clipModel(mb, st.p, st.u, R.gof, clipUp(R.method));
    return;
  }
  const step = R.method === 'ceil' ? 400 : 600,
    up = R.method === 'ceil' ? 1 : -1;
  const all = hSegs(R.method);
  for (const sg of all) {
    if (sg.e !== e) continue;
    const a = sg.t0 + 120,
      b = sg.t1 - 120;
    for (let t = Math.ceil(a / step) * step; t <= b; t += step) {
      // conduits lying across at this station, side by side with this one
      const near = all.filter(
        o =>
          o.hz === sg.hz && Math.abs(o.z - sg.z) < 2 && Math.abs(o.c - sg.c) < 400 && t >= o.t0 + 60 && t <= o.t1 - 60
      );
      const offs = [...new Map(near.map(o => [o.e.id, o])).values()].sort((p, q) => p.c - q.c || p.e.id - q.e.id);
      const gm = Math.max(...offs.map(o => o.gof));
      let k = offs.findIndex(o => o.e === e),
        i0 = k,
        i1 = k;
      while (i0 > 0 && offs[i0].c - offs[i0 - 1].c <= gm + 12) i0--;
      while (i1 < offs.length - 1 && offs[i1 + 1].c - offs[i1].c <= gm + 12) i1++;
      const c = sg.hz ? [t, sg.c, sg.z] : [sg.c, t, sg.z],
        u = sg.hz ? [1, 0] : [0, 1],
        nn = [-u[1], u[0]];
      if (i1 === i0) dowelClamp(mb, c, u, R.gof / 2, up);
      else if (k === i0) {
        const lanes = offs.slice(i0, i1 + 1).map(o => (o.c - sg.c) * (sg.hz ? nn[1] : nn[0]));
        combHolder(mb, c, u, lanes, gm / 2, up);
      }
    }
  }
}
/**
 * The drawn axes of a cable route in the engineering view: the route without repeated points, the ends stopped at the boxes (wall box,
 * ceiling box, junction box entry), cut where a junction box stands on the way. Used by the 3D model (`wireEng3D`) and by the flow effect
 * (`wireAxis3`); `mb` takes the boxes drawn on the way (a throw-away builder when only the axes are wanted).
 * @param {object} e the cable route
 * @param {object} mb mesh builder for the boxes at the ends
 * @returns {{R: object, paths: number[][][]}|null} the route and its pieces, or null for a route without 3D points
 */
function wireEngPaths(e, mb) {
  const R = wireRoute(e);
  if (!R.pts3.length) return null;
  // the path without repeated points; the ends stop at the walls of the boxes
  let pts = R.pts3.filter(
    (p, i) => !i || Math.hypot(p[0] - R.pts3[i - 1][0], p[1] - R.pts3[i - 1][1], p[2] - R.pts3[i - 1][2]) > 0.5
  );
  // a box at an end (a box device or a joint on the route): the conduit comes into its entry
  const boxAt = (B, x) => {
    const F = jbFrame(B);
    const c3 = F.at(0, 0, -F.H / 2);
    return { F, c3, rr: Math.hypot(F.A, F.B) + 6, ep: jbEntryPt(B, x) };
  };
  const drawn = new Set();
  const own = B => {
    if (!B.ent && B.owner === e.id && !drawn.has(B)) {
      drawn.add(B);
      drawJunctionBox(mb, B);
    }
  };
  const mine = (B, st) => {
    const xs = B.inc.filter(x => x.w === e);
    if (xs.length <= 1) return xs[0];
    const node = B.key;
    return xs.find(x => (st ? x.e.a === node && x.e.part <= 0 : x.e.b === node)) || xs[0];
  };
  for (const st of [true, false]) {
    if (pts.length < 2) break;
    const id = st ? e.from : e.to;
    const d = id != null ? byId(id) : null;
    const q = st ? pts[0] : pts[pts.length - 1],
      q2 = st ? pts[1] : pts[pts.length - 2];
    const D = d && d.type === 'dev' ? DEVK[d.kind] || {} : null;
    const B = d ? (d.kind === 'jbox' || d.kind === 'jboxc' ? jbOfDev(d) : null) : jbAtPoint(P(q[0], q[1]));
    const x = B && mine(B, st);
    if (B && x) {
      own(B);
      const { c3, rr, ep } = boxAt(B, x);
      if (ep) {
        const L = pts.slice();
        if (st) L.reverse();
        while (
          L.length > 1 &&
          Math.hypot(L[L.length - 1][0] - c3[0], L[L.length - 1][1] - c3[1], L[L.length - 1][2] - c3[2]) < rr
        )
          L.pop();
        L.push(ep);
        pts = st ? L.reverse() : L;
      }
    } else if (D && D.box && D.mount !== 'ceil') {
      // the boxes are drawn by the device itself; the conduit comes into one of their knock-outs
      pts = boxConduitEnd(pts, d, e, st);
    } else if (ceilBoxLight(d)) {
      ceilBackbox(mb, d.p, d.z || S.ceil);
      pts = trimEnd(pts, st, 45);
    }
  }
  // boxes on the way (a branch cut into this cable): the cable is cut, both pieces come into the box
  let paths = [pts];
  for (const B of jbAll()) {
    if (B.ent) continue;
    const xs = B.inc.filter(x => x.w === e && x.e.part >= 0);
    const xIn = xs.find(x => x.e.b === B.key),
      xOut = xs.find(x => x.e.a === B.key);
    if (!xIn || !xOut) continue;
    own(B);
    const { c3, rr } = boxAt(B, xIn);
    const pIn = jbEntryPt(B, xIn),
      pOut = jbEntryPt(B, xOut);
    const next = [];
    for (const L of paths) {
      // the point of the path nearest to the box (on its pieces, not only at the corners)
      const cum = [0];
      for (let i = 1; i < L.length; i++)
        cum.push(cum[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2]));
      let best = Infinity,
        sb = 0;
      for (let i = 1; i < L.length; i++) {
        const A = L[i - 1],
          Bp = L[i];
        const dx = Bp[0] - A[0],
          dy = Bp[1] - A[1],
          l2 = dx * dx + dy * dy;
        const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((c3[0] - A[0]) * dx + (c3[1] - A[1]) * dy) / l2)) : 0;
        const dd = Math.hypot(A[0] + dx * t - c3[0], A[1] + dy * t - c3[1]);
        if (dd < best) {
          best = dd;
          sb = cum[i - 1] + t * (cum[i] - cum[i - 1]);
        }
      }
      if (best > Math.max(600, rr * 2)) {
        next.push(L);
        continue;
      }
      const at = sv => {
        let i = 1;
        while (i < L.length - 1 && cum[i] < sv) i++;
        const t = cum[i] > cum[i - 1] ? (sv - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
        return { i, p: [0, 1, 2].map(c => L[i - 1][c] + (L[i][c] - L[i - 1][c]) * Math.max(0, Math.min(1, t))) };
      };
      const s0 = sb - rr,
        s1 = sb + rr;
      if (s0 > 1) {
        const A0 = at(s0);
        const a = L.slice(0, A0.i).concat([A0.p]);
        if (pIn) a.push(pIn);
        next.push(a);
      }
      if (s1 < cum[cum.length - 1] - 1) {
        const B0 = at(s1);
        const b = [B0.p].concat(L.slice(B0.i));
        if (pOut) b.unshift(pOut);
        next.push(b);
      }
    }
    paths = next;
  }
  return { R, paths };
}
/**
 * The axes (pieces of 3D polylines, mm) the cable route is drawn along in the engineering view, or null when the route has no 3D points
 * (the plain view draws another line: see `wirePlain3` of view3d). The flow effect follows these lines.
 */
export function wireAxis3(e) {
  const T = wireEngPaths(e, MB());
  return T ? T.paths.map(L => L.map(p => [p[0], p[1], p[2]])) : null;
}
export function wireEng3D(e) {
  const mb = MB();
  const T = wireEngPaths(e, mb);
  if (!T) return null;
  const { R, paths } = T;
  mb.tag(`Гофра ПВХ Ø${R.gof}`);
  // the conduit takes the wire's colour (purpose and load), as on the plan
  const gcol = wireColor(e) || GOF_COL;
  // the conduit stops before a box it does not fit into: the cable goes in alone
  const cut = paths.slice(),
    bare = [];
  for (const st of [true, false]) {
    const len = boxBareEnd(e, st);
    if (!len) continue;
    const k = st ? 0 : cut.length - 1;
    const [a, rest] = splitPath(st ? cut[k] : cut[k].slice().reverse(), len);
    bare.push(a);
    cut[k] = st ? rest : rest.reverse();
  }
  const pieces = cut.flatMap(L => conduit(mb, L, R.gof, gcol));
  if (bare.length) {
    mb.tag(`Кабель без гофры Ø${fmtNum(R.od, 1)}`);
    for (const L of bare) mb.sweep(L, R.od / 2, gcol, 12);
  }
  drawConduitClips(mb, e, R);
  for (const d of R.drops) {
    if (d.ch && d.ch.mode !== 'cavity' && d.f) {
      mb.tag(`Штроба (${CHASE_N[d.si.mat] || d.si.mat})`);
      const col = d.ch.lvl === 'bad' ? '#c0392b' : '#6d5f4b';
      if (d.d && boxChase3D(mb, d.st ? paths[0] : paths[paths.length - 1], d.d, e, d.st, R.zR, d.ch.width, col))
        continue;
      const g = add(d.p, mul(d.f, 1.5));
      mb.obox([g.x, g.y, d.z0], [g.x, g.y, d.z1], d.ch.width, 1.5, col);
    }
  }
  const g = meshGroup(mb.meshes(), { edges: false });
  const rgb = hex2rgb(gcol);
  for (const pc of pieces) lazyPart(g, () => conduitRibs(pc, R.gof, gcol), pc.c, pc.r, rgb, `Гофра ПВХ Ø${R.gof}`);
  return g;
}
/* ---------- issues, spec, auto-routing to the panel ---------- */
export function wireRouteIssues(add_) {
  if (S.elec.engCheck === false) return;
  for (const e of S.ents) {
    if (e.type !== 'wire' || !visible(e)) continue;
    const R = wireRoute(e);
    for (const it of R.issues) add_(e, it.lvl, it.msg, it.p);
  }
  jbIssues(add_);
  wireGroupIssues(add_);
  const pd = S.ents.find(e => e.type === 'dev' && e.kind === 'panel');
  if (pd) {
    const L = panelLayout();
    const ov = L.rowsL.map((R, i) => (R.over ? i + 1 : 0)).filter(Boolean);
    if (ov.length)
      add_(
        pd,
        'bad',
        `Щит: ряд ${ov.join(', ')} перегружен — аппараты не помещаются на DIN-рейку. Увеличьте корпус или перенесите аппараты.`,
        pd.p
      );
  }
}
function elecRouteSpec(put) {
  const ws = S.ents.filter(e => e.type === 'wire' && visible(e));
  if (!ws.length) return;
  const S_ = 'Электромонтаж: трассы (по инженерной трассировке)';
  for (const e of ws) {
    const R = wireRoute(e);
    if (!R.pts3.length) continue;
    // the cable itself is counted once, in the table «Электрика» (by this route, with the drops and the reserve)
    const Q = boxEndsLen(e),
      gl = (R.len - R.nogofra + Q.loop - Q.bare) / 1000;
    if (gl > 0)
      put(S_, 'gf' + R.gof, { name: `Труба гофрированная ПВХ Ø${R.gof} с протяжкой`, u: 'м' }, r => {
        r.q = Math.round((r.q + gl * 1.05) * 10) / 10;
        r.ids.push(e.id);
      });
    if (R.clips)
      put(S_, 'clw', { name: 'Фиксация гофры в штробе (алебастр/клипсы), шаг 500', u: 'шт' }, r => {
        r.q += R.clips;
        r.ids.push(e.id);
      });
    for (const [k, v] of Object.entries(R.chase))
      put(S_, 'ch' + k, { name: `Штроба в стене: ${k}`, u: 'м' }, r => {
        r.q = Math.round((r.q + v / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
    for (const c of R.cross)
      put(S_, 'pn' + c.mat, { name: `Проход через стену (${c.mat}): отверстие + гильза`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
  }
  // ceiling backboxes of the luminaires on canopies; junction boxes at the joints of the routes
  const lb = new Set();
  for (const e of ws) for (const id of [e.from, e.to]) if (id != null && ceilBoxLight(byId(id))) lb.add(id);
  if (lb.size)
    put(S_, 'cbx', { name: 'Подрозетник потолочный под светильник (крепление и ввод)', u: 'шт' }, r => {
      r.q = lb.size;
      r.ids.push(...lb);
    });
  routeAll();
  if (clipsOn())
    clipSpec(
      put,
      ws.map(e => [e, wireRoute(e)]).filter(([, R]) => R && R.pts3 && R.pts3.length),
      S_
    );
  else
    for (const m of ['ceil', 'floor']) {
      let one = 0,
        many = 0,
        mx = 0;
      for (const e of ws) {
        const R = wireRoute(e);
        if (!R || R.method !== m) continue;
        one += R.c1 ?? R.horiz ?? 0;
        many += R.cn || 0;
        mx = Math.max(mx, R.cmax || 0);
      }
      const step = m === 'ceil' ? 400 : 600;
      const where = m === 'ceil' ? 'по плите перекрытия' : 'по плите под стяжку';
      if (one)
        put(S_, 'c1' + m, { name: `Клипса/дюбель-хомут для одиночной гофры ${where}, шаг ${step}`, u: 'шт' }, r => {
          r.q = Math.ceil(one / step) + 1;
        });
      if (many)
        put(
          S_,
          'cn' + m,
          { name: `Держатель пакета гофр (гребёнка / монтажная лента до ${mx} труб) ${where}, шаг ${step}`, u: 'шт' },
          r => {
            r.q = Math.ceil(many / step) + 1;
          }
        );
    }
}

/** Routes all wires (A* on the routing grid), then lets crossing cables hop over each other and over pipes. */
export function routeAll() {
  routeAllWires();
  if (RTE.done && RTE.hopV !== RTE.v) {
    RTE.hopV = RTE.v;
    try {
      wireStackPass();
      wireHopPass();
    } catch (err) {
      console.error(err);
    }
    RTE.sig = rtInputSig(true);
  }
}

/** Specification rows of the wire routes: corrugation, chases, boxes, clips, hops. */
export function elecEngSpec(put) {
  elecRouteSpec(put);
  wireHopSpec(put);
  jbSpec(put);
}
