/**
 * blocks/building/slabs/floors.js
 *
 * Floor build-up zones (slab → screed → levelling → covering), slopes, room contour detection.
 */
import { S, documentState, ensureLayer, ovDraw, overlayVis, uiHooks, view, visible } from '../../../core/document.js';
import { areaPickDist, closedSegs } from '../../../core/entity-geometry.js';
import { C, D2R, TFONT, ctx } from '../../../core/env.js';
import {
  P,
  add,
  ang,
  cross,
  dist,
  dot,
  fmt,
  fmtNum,
  inPoly,
  len,
  mid,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  segPt,
  sub,
  triPolyXY
} from '../../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { defineTools } from '../../commands/index.js';
import { closedBoundaryAt, edgeGrips } from '../../drafting/index.js';
import { COVER_MAT, coverCfg, coverChecks, coverMesh, coverPanel, coverSpec, drawCover } from '../../finishes/index.js';
import { heatPanel } from '../../heating/index.js';
import { avRoomPanel } from '../../hvac/index.js';
import { drainH, drainName, drainY } from '../../plumbing/index.js';
import { LP, plen } from '../../routing/index.js';
import { cR, esc, log, xGroups } from '../../uikit/index.js';
import { captionBox, drawEnt, hexA, pathPoly, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { SND_PLATE, SND_SCREED_MIN, SND_SRC, sndFloorRow } from '../sound-systems.js';
import { WALL_FLOOR_REACH } from '../walls/wall-floor-cut.js';
import { lineX, wallInfo } from '../walls/walls.js';
import { fpChecks, fpDeps, fpDraw, fpMeshes, fpOpen, fpPanelRows, fpSpec, mkFloorParts } from './floor-parts-ui.js';
import { fpFlat, fpInner, fpMap, fpOn, fpZoneAt, fpZones } from './floor-parts.js';
import { lvCur, lvMark } from './levels.js';
import { clipZone, coverCuttersIn, cutPolys, cuttersIn, zoneMinusCutters } from './plan-cutters.js';

/* floor build-up (пирог пола): плита → стяжка → наливной пол → покрытие, отметки, выравнивание, уклоны к трапам.
   Level datum ±0.000 = чистый пол; верх плиты этажа = lvCur().top (например −80). */
var FLK = {
  tflor: {
    n: 'Плита ТЕХНОФЛОР СТАНДАРТ (каменная вата, ТехноНИКОЛЬ)',
    col: '#e0c75a',
    th: 30,
    u: 'м²',
    plate: 'tflor',
    pl: true
  },
  tflorp: {
    n: 'Плита ТЕХНОФЛОР ПРОФ (каменная вата, ТехноНИКОЛЬ)',
    col: '#d6b648',
    th: 30,
    u: 'м²',
    plate: 'tflorp',
    pl: true
  },
  insul: { n: 'Звукоизоляция / ЭППС', col: '#e8d36a', th: 30, u: 'м²' },
  hydro: { n: 'Гидроизоляция обмазочная (2 слоя + лента)', col: '#4a6fa5', th: 2, u: 'м²', hydro: true },
  screed: {
    n: 'Стяжка ЦПС М150, армированная сеткой',
    col: '#c9c4b8',
    th: 50,
    u: 'м³',
    screed: true,
    min: 30,
    rho: 2000
  },
  semidry: { n: 'Полусухая стяжка (фибра)', col: '#cfc6b4', th: 50, u: 'м³', screed: true, min: 40, rho: 1900 },
  self: { n: 'Наливной пол (самонивелир)', col: '#dcd6ca', th: 5, u: 'кг', kgmm: 1.6, min: 3, max: 30 },
  glue: { n: 'Плиточный клей', col: '#bfbab0', th: 5, u: 'кг', kgmm: 1.3, cov: true },
  tile: { n: 'Керамогранит / плитка', col: '#e9e6df', th: 10, u: 'м²', fin: true, waste: 1.1, cov: true },
  underlay: { n: 'Подложка', col: '#7aa7c9', th: 2, u: 'м²', cov: true },
  lam: { n: 'Ламинат', col: '#c49a6c', th: 8, u: 'м²', fin: true, waste: 1.07, cov: true },
  eng: { n: 'Инженерная доска', col: '#a8835a', th: 15, u: 'м²', fin: true, waste: 1.07, cov: true },
  parquet: { n: 'Паркетная доска', col: '#b88a5a', th: 14, u: 'м²', fin: true, waste: 1.07, cov: true },
  pglue: { n: 'Клей для паркета / кварцвинила', col: '#9a8f7d', th: 1, u: 'кг', kgmm: 1.2, cov: true },
  vinyl: { n: 'Кварцвинил (SPC/LVT)', col: '#b8a58a', th: 4, u: 'м²', fin: true, waste: 1.07, cov: true },
  carpet: { n: 'Ковролин', col: '#8c7d6b', th: 8, u: 'м²', fin: true, waste: 1.1, cov: true },
  ufh: { n: 'Тёплый водяной пол: мат с бобышками', col: '#5b6b7a', th: 30, u: 'м²' },
  ply: { n: 'Фанера ФСФ (квадраты 750×750, клей + дюбели)', col: '#d8b98a', th: 15, u: 'м²' },
  ufhel: { n: 'Тёплый пол электрический: кабель / мат в клею', col: '#8a5b7a', th: 3, u: 'м²' }
};
var FLPRE = {
  tile: ['Плитка на стяжке', ['screed', 'glue', 'tile']],
  wet: ['Мокрая зона: плитка + гидроизоляция', ['hydro', 'screed', 'hydro', 'glue', 'tile']],
  lam: ['Ламинат на стяжке', ['screed', 'self', 'underlay', 'lam']],
  eng: ['Инженерная доска на клей', ['screed', 'self', 'pglue', 'eng']],
  vinyl: ['Кварцвинил на клей', ['screed', 'self', 'pglue', 'vinyl']],
  float: ['Плавающая стяжка (звукоизоляция)', ['insul', 'screed', 'self', 'underlay', 'lam']],
  tnpol: ['ТН-ПОЛ Акустик Проф: плита ТЕХНОФЛОР + стяжка', ['tflor', 'screed', 'self', 'underlay', 'lam']],
  ufh: ['Тёплый водяной пол + плитка', ['insul', 'ufh', 'screed', 'glue', 'tile']]
};
/** A floor layer with its default thickness. */
export function floorLayer(k) {
  return { k, th: (FLK[k] || {}).th || 10 };
}
export function floorLayersOf(k) {
  return (FLPRE[k] || FLPRE.tile)[1].map(x => ({ k: x, th: (FLK[x] || {}).th || 10 }));
}
const FL_SLOPE = { auto: 'к трапам (авто)', dir: 'в одну сторону', none: 'без уклона' };
function rayHitPoly(c, d, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x,
      ey = b.y - a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a.x - c.x) * ey - (a.y - c.y) * ex) / den,
      u = ((a.x - c.x) * d.y - (a.y - c.y) * d.x) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
  }
  return best;
}
/* drains inside a floor zone: [{kind:'pt',c}|{kind:'ln',a,b}] */
function zoneDrains(z) {
  const out = [];
  for (const e of query('fix')) {
    if (!e.p) continue;
    if (e.kind === 'fdrain') {
      const c = e.cfg;
      if (!inPoly(e.p, z.pts)) continue;
      if (c.model === 'sq' || c.model === 'tdpt') out.push({ kind: 'pt', c: e.p, e });
      else {
        const y = drainY(e);
        out.push({ kind: 'ln', a: LP(e, -c.L / 2, y), b: LP(e, c.L / 2, y), e });
      }
    } else if (e.kind === 'shower' && e.cfg.base !== 'tray') {
      const c = e.cfg;
      if (c.base === 'channel') {
        const a = LP(e, -c.w / 2 + 80, 80),
          b = LP(e, c.w / 2 - 80, 80);
        if (inPoly(mid(a, b), z.pts)) out.push({ kind: 'ln', a, b, e });
      } else {
        const q = LP(e, c.drainX, c.drainY);
        if (inPoly(q, z.pts)) out.push({ kind: 'pt', c: q, e });
      }
    }
  }
  return out;
}
let FSC = new Map();
/** Mutable state of this module that other modules read or change. */
export const floorsState = {
  FSV: -1
};
export function zoneSurf(z) {
  if (floorsState.FSV !== documentState.docVer) {
    FSC = new Map();
    floorsState.FSV = documentState.docVer;
  }
  if (FSC.has(z.id)) return FSC.get(z.id);
  const ffl = +z.ffl || 0,
    i = Math.max(0, +((z.slope || {}).i ?? 1.5)) / 100,
    mode = (z.slope || {}).mode || 'auto';
  const poly = z.pts;
  let R = { f: () => ffl, mode: 'none', drop: 0, drains: [] };
  const dr = mode === 'auto' ? zoneDrains(z) : [];
  if (mode === 'auto' && dr.length && i > 0) {
    const pts_ = dr.filter(d => d.kind === 'pt'),
      lns = dr.filter(d => d.kind === 'ln');
    if (lns.length) {
      const L = lns[0];
      const u = nrm(sub(L.b, L.a)),
        nn = P(-u.y, u.x);
      const dl = p => Math.abs(dot(sub(p, L.a), nn));
      const Dm = Math.max(...poly.map(dl));
      R = { f: (x, y) => ffl - i * (Dm - dl(P(x, y))), mode: 'line', drop: i * Dm, drains: dr, line: L };
    } else {
      const envs = pts_.map(d => {
        const c = d.c;
        const Dm = Math.max(...poly.map(v => dist(v, c)));
        const drop = i * Dm;
        return {
          c,
          drop,
          f: (x, y) => {
            const dx = x - c.x,
              dy = y - c.y,
              l = Math.hypot(dx, dy);
            if (l < 1e-6) return ffl - drop;
            const R_ = rayHitPoly(c, P(dx / l, dy / l), poly);
            return ffl - drop * Math.max(0, 1 - l / (isFinite(R_) ? R_ : l));
          }
        };
      });
      R = {
        f: (x, y) => Math.min(...envs.map(v => v.f(x, y))),
        mode: 'env',
        drop: Math.max(...envs.map(v => v.drop)),
        drains: dr,
        envs
      };
    }
  } else if (mode === 'dir' && i > 0) {
    const u = P(Math.cos((z.slope.ang || 0) * D2R), Math.sin((z.slope.ang || 0) * D2R));
    const m0 = Math.min(...poly.map(v => dot(v, u)));
    const Dm = Math.max(...poly.map(v => dot(v, u))) - m0;
    R = { f: (x, y) => ffl - i * (dot(P(x, y), u) - m0), mode: 'dir', drop: i * Dm, drains: [], u };
  }
  FSC.set(z.id, R);
  return R;
}
function zoneStack(z) {
  const L = z.layers || [];
  const si = L.findIndex(l => (FLK[l.k] || {}).screed);
  const top = lvCur().top;
  const S_ = zoneSurf(z);
  const ffl = +z.ffl || 0;
  const others = L.reduce((a, l, i) => (i === si ? a : a + (+l.th || 0)), 0);
  const above = L.reduce((a, l, i) => (i > si && si >= 0 ? a + (+l.th || 0) : a), 0),
    below = L.reduce((a, l, i) => (si >= 0 && i < si ? a + (+l.th || 0) : a), 0);
  const scrMax = si >= 0 ? ffl - top - others : 0,
    scrMin = si >= 0 ? scrMax - S_.drop : 0;
  return { si, others, above, below, scrMax, scrMin, total: ffl - top, top, ffl, surf: S_ };
}
// z-functions per layer: returns [{k,th,bot(x,y),top(x,y)}]
function zoneLayerFns(z) {
  const St = zoneStack(z),
    L = z.layers || [],
    f = St.surf.f;
  const out = [];
  if (St.si < 0) {
    let acc = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const a = acc,
        b = acc + (+L[i].th || 0);
      out.unshift({ ...L[i], top: (x, y) => f(x, y) - a, bot: (x, y) => f(x, y) - b });
      acc = b;
    }
    return out;
  }
  for (let i = 0; i < L.length; i++) {
    const th = +L[i].th || 0;
    if (i > St.si) {
      const above = L.slice(i + 1).reduce((a, l) => a + (+l.th || 0), 0);
      out.push({ ...L[i], top: (x, y) => f(x, y) - above, bot: (x, y) => f(x, y) - above - th });
    } else if (i < St.si) {
      const b = St.top + L.slice(0, i).reduce((a, l) => a + (+l.th || 0), 0);
      out.push({ ...L[i], top: () => b + th, bot: () => b });
    } else out.push({ ...L[i], top: (x, y) => f(x, y) - St.above, bot: () => St.top + St.below, screed: true });
  }
  return out;
}
export function floorZoneAt(p) {
  let best = null,
    ba = Infinity;
  for (const e of S.ents)
    if (e.type === 'floorz' && e.pts && e.pts.length > 2 && inPoly(p, e.pts)) {
      const a = Math.abs(polyArea(e.pts));
      if (a < ba) {
        ba = a;
        best = e;
      }
    }
  return best;
}
/**
 * The floor build-up at a point: { zone, ffl (finished floor), slabTop, above (layers over the screed), scr (screed thickness),
 * base } where base is the top of the screed when the build-up has one (the finished floor minus the layers over it, follows
 * the slope), otherwise the top of the slab: what the feet of equipment stand on.
 */
export function floorAt(p) {
  const top = lvCur().top;
  const z = p ? floorZoneAt(p) : null;
  if (!z) return { zone: null, ffl: 0, slabTop: top, scr: -top, above: 0, base: top };
  // a zone divided into parts: the part under the point has its own build-up and mark
  const St = zoneStack((fpOn(z) && fpZoneAt(z, p)) || z);
  const ffl = St.surf.f(p.x, p.y);
  return {
    zone: z,
    ffl,
    slabTop: top,
    above: St.above,
    scr: St.si >= 0 ? ffl - St.above - top - St.below : 0,
    base: St.si >= 0 ? ffl - St.above : top
  };
}
export function scrMinAll() {
  let m = null;
  for (const e of S.ents)
    if (e.type === 'floorz') {
      const St = zoneStack(e);
      if (St.si >= 0) m = m == null ? St.scrMin : Math.min(m, St.scrMin);
    }
  return m == null ? S.x.screed || -lvCur().top || 0 : m;
}
function zoneTris(z) {
  const S_ = zoneSurf(z);
  const poly = z.pts;
  if (S_.mode === 'env' && S_.envs.length === 1) {
    const c = S_.envs[0].c;
    let star = true;
    for (const v of poly) {
      const d = sub(v, c),
        l = len(d);
      if (l < 1) continue;
      const R_ = rayHitPoly(c, mul(d, 1 / l), poly);
      if (R_ < l - 1) {
        star = false;
        break;
      }
    }
    if (star) {
      const T = [];
      const n = poly.length;
      const A = polyArea(poly) > 0;
      for (let i = 0; i < n; i++) {
        const a = poly[i],
          b = poly[(i + 1) % n];
        T.push(
          A
            ? [
                [c.x, c.y],
                [a.x, a.y],
                [b.x, b.y]
              ]
            : [
                [c.x, c.y],
                [b.x, b.y],
                [a.x, a.y]
              ]
        );
      }
      return T;
    }
  }
  const P_ = poly.map(p => [p.x, p.y]);
  let T = triPolyXY(P_).map(t => t.map(i => P_[i]));
  if (S_.mode === 'none' || S_.mode === 'dir') return T;
  for (let k = 0; k < 4; k++) {
    const nT = [];
    for (const t of T) {
      const L = Math.max(...[0, 1, 2].map(i => Math.hypot(t[i][0] - t[(i + 1) % 3][0], t[i][1] - t[(i + 1) % 3][1])));
      if (L < 350) {
        nT.push(t);
        continue;
      }
      const m = [0, 1, 2].map(i => [(t[i][0] + t[(i + 1) % 3][0]) / 2, (t[i][1] + t[(i + 1) % 3][1]) / 2]);
      nT.push([t[0], m[0], m[2]], [m[0], t[1], m[1]], [m[2], m[1], t[2]], [m[0], m[1], m[2]]);
    }
    T = nT;
  }
  return T;
}
/** Triangles minus the outlines of what cuts the floor (convectors, columns, shafts, floor boxes, drains). */
function cutTris(T, cuts) {
  if (!cuts.length) return T;
  const out = [];
  for (const q of cutPolys(T, cuts)) for (let k = 1; k + 1 < q.length; k++) out.push([q[0], q[k], q[k + 1]]);
  return out;
}
/** Boundary edges [A, B] (points, the solid on the left) of an upward-facing triangulation, with T-junctions resolved. */
function boundaryRim(T) {
  const bk = p => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50);
  const pt = new Map();
  const net = new Map();
  for (const t of T)
    for (let k = 0; k < 3; k++) {
      const a = t[k],
        b = t[(k + 1) % 3];
      const ka = bk(a),
        kb = bk(b);
      if (ka === kb) continue;
      pt.set(ka, a).set(kb, b);
      const key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      net.set(key, (net.get(key) || 0) + (ka < kb ? 1 : -1));
    }
  const un = [...net].filter(([, n]) => n !== 0);
  const vs = new Set();
  for (const [k] of un) k.split('|').forEach(v => vs.add(v));
  const fin = new Map();
  for (const [k, n] of un) {
    const [ka, kb] = k.split('|');
    const A = pt.get(ka),
      B = pt.get(kb);
    const dx = B[0] - A[0],
      dy = B[1] - A[1],
      L2 = dx * dx + dy * dy || 1;
    const on = [];
    for (const v of vs) {
      if (v === ka || v === kb) continue;
      const q = pt.get(v);
      const t = ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / L2;
      if (t > 0 && t < 1 && Math.hypot(A[0] + dx * t - q[0], A[1] + dy * t - q[1]) < 0.06) on.push([t, v]);
    }
    on.sort((x, y) => x[0] - y[0]);
    const ch = [ka, ...on.map(x => x[1]), kb];
    for (let i = 0; i + 1 < ch.length; i++) {
      const p = ch[i],
        q = ch[i + 1];
      const key = p < q ? p + '|' + q : q + '|' + p;
      fin.set(key, (fin.get(key) || 0) + (p < q ? n : -n));
    }
  }
  const out = [];
  for (const [k, n] of fin) {
    if (n === 0) continue;
    const [ka, kb] = k.split('|');
    const [p, q] = n > 0 ? [pt.get(ka), pt.get(kb)] : [pt.get(kb), pt.get(ka)];
    out.push([P(p[0], p[1]), P(q[0], q[1])]);
  }
  return out;
}
/** Points of an outline edge A→B: the vertices of the triangulation lying on it plus a uniform subdivision (so that the rim has no T-junctions). */
function rimPoints(A, B, V, step) {
  const L = dist(A, B);
  const ts = new Set([0, 1]);
  const k = Math.max(1, Math.ceil(L / step));
  for (let i = 1; i < k; i++) ts.add(i / k);
  for (const v of V) {
    const t = ((v[0] - A.x) * (B.x - A.x) + (v[1] - A.y) * (B.y - A.y)) / (L * L || 1);
    if (t <= 1e-6 || t >= 1 - 1e-6) continue;
    if (Math.hypot(A.x + (B.x - A.x) * t - v[0], A.y + (B.y - A.y) * t - v[1]) < 0.05) ts.add(t);
  }
  return [...ts].sort((x, y) => x - y).map(t => add(A, mul(sub(B, A), t)));
}
/**
 * The plan geometry of the layers of a floor zone that are cut by the same cutters: the triangles of the zone minus the cutters, the rim along
 * the boundary and the outlines of the cut-outs.
 * @param {object} z floor zone
 * @param {object[]} cuts cutters (cuttersIn / coverCuttersIn)
 */
function floorLayerGeom(z, cuts) {
  // every triangle faces up (the layer is a closed solid: top, bottom and a rim, all wound outward)
  const T = cutTris(zoneTris(z), cuts).map(t =>
    (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) >= 0 ? t : [t[0], t[2], t[1]]
  );
  const V = T.flat();
  const poly = z.pts;
  const ccw = polyArea(poly) > 0;
  // flat and uniformly sloped floors: the rim follows the boundary edges of the triangulation exactly (cut-outs may overlap or touch the edge)
  const sm = zoneSurf(z).mode;
  let rim = null;
  if (sm === 'none' || sm === 'dir') {
    rim = boundaryRim(T);
  }
  // outlines whose solid is on the left: the zone counter-clockwise, the cut-outs clockwise
  const loops = [ccw ? poly : poly.slice().reverse()];
  const seen = new Set();
  const cutQ = cuts
    .map(c => c.q.map(p => P(...p)))
    .filter(q => {
      const k = q.map(p => Math.round(p.x) + ',' + Math.round(p.y)).join(';');
      return seen.has(k) ? false : seen.add(k);
    });
  const loopQ = [null, ...cutQ];
  for (const q of cutQ) loops.push(polyArea(q) > 0 ? q.slice().reverse() : q);
  return { T, V, rim, loops, cutQ, loopQ };
}
function floorBuild(z, mb) {
  // the layers under the finish are cut by the bodies only (walls, and what has no finish property); the finish with its glue by the finish cutters too
  const cuts = cuttersIn(z.pts, 'floor', z.__lv);
  const coverCuts = coverCuttersIn(z.pts, z.__lv);
  const G0 = floorLayerGeom(z, cuts);
  const G1 = coverCuts.length === cuts.length ? G0 : floorLayerGeom(z, coverCuts);
  const Ls = zoneLayerFns(z);
  const poly = z.pts;
  const finL = Ls.slice()
    .reverse()
    .find(l => (FLK[l.k] || {}).fin);
  let covered = '';
  if (finL)
    try {
      covered = coverMesh(z, mb, (x, y) => finL.top(x, y));
    } catch (err) {
      console.error(err);
    }
  for (const l of Ls) {
    const K = FLK[l.k] || { n: l.k, col: '#ccc' };
    if ((+l.th || 0) < 0.5 && !l.screed) continue;
    const { T, V, rim, loops, cutQ, loopQ } = K.cov ? G1 : G0;
    mb.tag(`${K.n}${l.screed ? '' : ' ' + l.th + ' мм'}`);
    const col = covered && l === finL ? covered : K.col;
    const topF = covered && l === finL ? (x, y) => l.top(x, y) - 3 : l.top;
    for (const t of T) {
      const a = t[0],
        b = t[1],
        c = t[2];
      mb.tri3(col, [a[0], a[1], topF(a[0], a[1])], [b[0], b[1], topF(b[0], b[1])], [c[0], c[1], topF(c[0], c[1])]);
      mb.tri3(col, [a[0], a[1], l.bot(a[0], a[1])], [c[0], c[1], l.bot(c[0], c[1])], [b[0], b[1], l.bot(b[0], b[1])]);
    }
    if (rim)
      for (const [p0, p1] of rim) {
        const v = [
          [p0.x, p0.y, l.bot(p0.x, p0.y)],
          [p1.x, p1.y, l.bot(p1.x, p1.y)],
          [p1.x, p1.y, topF(p1.x, p1.y)],
          [p0.x, p0.y, topF(p0.x, p0.y)]
        ];
        mb.tri3(col, v[0], v[1], v[2]);
        mb.tri3(col, v[0], v[2], v[3]);
      }
    else
      for (const [li, lp] of loops.entries())
        for (let i = 0; i < lp.length; i++) {
          const A = lp[i],
            B = lp[(i + 1) % lp.length];
          const pts = rimPoints(A, B, V, 300);
          for (let q = 0; q + 1 < pts.length; q++) {
            const p0 = pts[q],
              p1 = pts[q + 1];
            const m = mid(p0, p1);
            // a cut-out touching the zone edge removes that part of the outer rim; the rim of the cut-out is only inside the zone
            if (
              li === 0
                ? cutQ.some(q => inPoly(m, q))
                : !inPoly(m, poly) || cutQ.some(q => q !== loopQ[li] && inPoly(m, q))
            )
              continue;
            const v = [
              [p0.x, p0.y, l.bot(p0.x, p0.y)],
              [p1.x, p1.y, l.bot(p1.x, p1.y)],
              [p1.x, p1.y, topF(p1.x, p1.y)],
              [p0.x, p0.y, topF(p0.x, p0.y)]
            ];
            mb.tri3(col, v[0], v[1], v[2]);
            mb.tri3(col, v[0], v[2], v[3]);
          }
        }
  }
}
/**
 * The soundproofing floor «ТН-ПОЛ Акустик Проф» of a zone (a ТЕХНОФЛОР plate under the screed): the row of the document's table
 * (ΔLnw, total), the screed thickness and the lowest mark of the finished floor that keeps the minimum screed of the document;
 * null for a floor without such a plate.
 * @param {object} z floor zone
 * @returns {{plate:number, scr:number, row:object|null, minFfl:number, lift:number}|null}
 */
function floorSound(z) {
  const L = z.layers || [],
    St = zoneStack(z);
  const pi = L.findIndex(l => (FLK[l.k] || {}).pl);
  if (pi < 0 || St.si < 0 || pi > St.si) return null;
  const scr = (St.scrMin + St.scrMax) / 2;
  const row = sndFloorRow({ pl: L[pi].k, plate: +L[pi].th, scr });
  const minFfl = St.top + St.others + SND_SCREED_MIN;
  return { plate: +L[pi].th, scr, row, minFfl, lift: Math.max(0, minFfl - St.ffl) };
}
/**
 * The checks of a floor zone; a zone divided into parts gives the checks of each part (with its number) and those of the joints.
 * @param {object} z floor zone
 * @returns {[string,string][]} [level, text]
 */
export function floorChecks(z) {
  const Z = fpZones(z);
  if (!Z) return floorChecks0(z);
  const out = [];
  for (const q of Z) for (const [l, m] of floorChecks0(q)) out.push([l, `Участок ${q.__part}: ${m}`]);
  return out.concat(fpChecks(z));
}
/** Area (mm²) of the outline of a floor zone in the walls above which the outline is stale (the button «Обновить по стенам» shows). */
const FL_WALL_TOL = 2e4;
/**
 * How much of the outline of a floor zone lies in the bodies of the walls that cross its edge (the openings down to the floor are not bodies; an island inside the outline is not an intrusion), mm².
 * The floor itself is cut at the walls anyway (XT.wall.cut); this tells that the outline is stale (a wall drawn or moved after the zone, a zone drawn by hand over a wall).
 * @param {object} z floor zone
 * @returns {number}
 */
function floorWallIntrusion(z) {
  if (!z.pts || z.pts.length < 3) return 0;
  // a body of walls that lies wholly inside the outline (an island) is not an intrusion: the floor goes on round and inside it
  const r = zoneMinusCutters(z.pts, 'floor', z.__lv, c => c.e.type === 'wall');
  return r.pts === z.pts ? 0 : Math.max(0, Math.abs(polyArea(z.pts)) - Math.abs(polyArea(r.pts)));
}
/** Bounding box [x0, y0, x1, y1] of an outline. */
const floorZoneBox = pts => [
  Math.min(...pts.map(p => p.x)),
  Math.min(...pts.map(p => p.y)),
  Math.max(...pts.map(p => p.x)),
  Math.max(...pts.map(p => p.y))
];
/** The types of the bodies that stand on the floor: what the layers of the floor never lie in (walls, columns, boxes, solids). */
const FL_BODY = { wall: 1, col: 1, gbody: 1, solid: 1 };
/**
 * The area of a floor zone without the bodies that stand on the floor, mm²: what the layers of the build-up really cover. `cover` — the area of the
 * top finishing layer (the covering, its glue and underlay): the bodies without the property «Чистовой пол под элементом» are taken out of it too.
 * @param {object} z floor zone (or a part of it)
 * @param {boolean} [cover]
 * @returns {number}
 */
function floorNetArea(z, cover) {
  const A = Math.abs(polyArea(z.pts));
  // what has no finish under it (a bath, a tray, a column, a box, an island) is a cutter of the finish (where 'cover'): all of them are bodies
  const cs = cuttersIn(z.pts, 'floor', z.__lv)
    .filter(c => FL_BODY[c.e.type])
    .concat(cover ? cuttersIn(z.pts, 'cover', z.__lv) : []);
  if (!cs.length) return A;
  const area = q => {
    let a = 0;
    for (let i = 0; i < q.length; i++) a += q[i][0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * q[i][1];
    return Math.abs(a / 2);
  };
  return cutPolys([z.pts.map(p => [p.x, p.y])], cs).reduce((s, q) => s + area(q), 0);
}
/** Signature of the walls (and the openings in them) of the level: a change of any wall changes it. */
function wallsSig() {
  let h = 7;
  const mix = v => {
    h = (Math.imul(h, 31) + Math.round((+v || 0) * 10)) | 0;
  };
  for (const e of S.ents) {
    if (e.type === 'wall') {
      mix(e.id);
      for (const v of [e.a.x, e.a.y, e.b.x, e.b.y, e.th, e.z, e.h, e.arc]) mix(v);
    } else if (e.type === 'door' || e.type === 'opening' || e.type === 'window')
      for (const v of [e.id, e.host, e.t, e.w, e.sill]) mix(v);
  }
  return h;
}
const wallSigs = new Map();
/**
 * After an edit (the hook afterEdit, once per finished action, in the undo step of the edit): when the walls of the level changed, the zones made
 * by «Заполнение» whose outline nobody edited find their room again — a wall drawn, moved or deleted is followed by the floor. A zone drawn by hand
 * keeps its outline (its floor is the outline minus the walls anyway).
 */
export function floorsFollowWalls() {
  const lv = lvCur(),
    key = String(lv && (lv.id != null ? lv.id : lv.n));
  const sig = wallsSig(),
    prev = wallSigs.get(key);
  wallSigs.set(key, sig);
  if (prev === undefined || prev === sig) return;
  const zs = S.ents.filter(e => e.type === 'floorz' && e.src && e.src.sig === floorSig(e.pts));
  if (!zs.length) return;
  documentState.docVer++;
  for (const z of zs) {
    try {
      floorFitToWalls(z, true);
    } catch (err) {
      console.error(err);
    }
  }
}
/**
 * The origin of a zone found from a room: { p: the point in the room, op: the mode of the openings, sig: signature of the outline } — what «Обновить по стенам» needs.
 * @param {{x:number,y:number}} p
 * @param {string} [op] mode of the openings (ZONE_OP), 'wall' when omitted
 * @param {{x:number,y:number}[]} poly the outline the zone got
 */
export function floorSrcOf(p, op, poly) {
  return { p: { x: p.x, y: p.y }, op: op || 'wall', sig: floorSig(poly) };
}
/** Short signature of an outline: an edit of its vertices changes it (tells an outline found from the room from one edited by hand). */
function floorSig(pts) {
  let h = pts.length;
  for (const p of pts) h = (Math.imul(h, 31) + Math.round(p.x) * 7 + Math.round(p.y)) | 0;
  return h;
}
/**
 * Brings the outline of a floor zone to the faces of the walls: a zone made by «Заполнение» that has not been edited by hand finds its room again
 * from the point it was made at (the openings by the mode it was made with); any other zone is trimmed by the bodies of the walls. The parts
 * (cuts, settings) of the zone stay.
 * @param {object} z floor zone
 * @returns {boolean} true when the outline changed
 */
function floorFitToWalls(z, auto) {
  let pts = null;
  if (z.src && z.src.sig === floorSig(z.pts)) {
    // the room the zone was made from, or the room at the middle of the zone now: the one that shares most with the zone
    const op = z.src.op;
    const roomAtP = p =>
      op && op !== 'wall' && uiHooks.zoneOutlineAt ? uiHooks.zoneOutlineAt(p, op, true) : roomFloorPolyAt(p);
    const box = floorZoneBox(z.pts);
    const share = q => {
      let n = 0;
      const st = Math.max(50, Math.sqrt(((box[2] - box[0]) * (box[3] - box[1])) / 4000));
      for (let y = box[1] + st / 2; y < box[3]; y += st)
        for (let x = box[0] + st / 2; x < box[2]; x += st) if (inPoly({ x, y }, z.pts) && inPoly({ x, y }, q)) n++;
      return n * st * st;
    };
    let bestA = 0;
    for (const c of [z.src.p, fpInner(z.pts)]) {
      if (bestA >= 0.9 * Math.abs(polyArea(z.pts))) break;
      let q = null;
      try {
        q = roomAtP(c);
      } catch (err) {}
      if (!q || q.length < 3) continue;
      const a = share(q);
      if (a > bestA) {
        bestA = a;
        pts = q;
      }
    }
    if (pts && bestA < 0.3 * Math.abs(polyArea(z.pts))) pts = null;
  }
  if (!pts) {
    const r = zoneMinusCutters(z.pts, 'floor', z.__lv, c => c.e.type === 'wall');
    if (r.pts !== z.pts && r.pts.length > 2) pts = r.pts;
  }
  if (!pts || floorSig(pts) === floorSig(z.pts)) return false;
  z.pts = pts.map(p => ({ x: p.x, y: p.y }));
  if (z.src) {
    z.src.sig = floorSig(z.pts);
    if (!inPoly(z.src.p, z.pts)) z.src.p = fpInner(z.pts);
  }
  return true;
}
/** The checks of one floor zone (the whole zone or a part of it as a virtual zone). */
function floorChecks0(z) {
  const St = zoneStack(z),
    out = [];
  const L = z.layers || [];
  const snd = floorSound(z);
  if (snd) {
    if (snd.row)
      out.push([
        'info',
        `ТН-ПОЛ Акустик Проф: ΔLnw ${snd.row.dLnw} дБ, пирог ${snd.row.total} мм (${SND_SRC}, стр. 21)`
      ]);
    else
      out.push([
        'info',
        `ТН-ПОЛ: для плиты ${snd.plate} мм и стяжки ${Math.round(snd.scr)} мм строки в таблице документа нет — ΔLnw не указывается`
      ]);
    if (snd.lift > 0)
      out.push([
        'bad',
        `Стяжка ${Math.round(snd.scr)} мм тоньше ${SND_SCREED_MIN} мм (минимум по документу для ЦПС на плите). Поднимите отметку чистого пола не ниже ${Math.round(snd.minFfl)} мм (на ${Math.round(snd.lift)} мм)`
      ]);
  }
  const sl = L[St.si];
  const K = sl ? FLK[sl.k] : null;
  if (K) {
    if (St.scrMin < K.min)
      out.push([
        'bad',
        `Стяжка у трапа/в нижней точке ${Math.round(St.scrMin)} мм — меньше минимума ${K.min} мм для «${K.n}». Поднимите чистый пол или уменьшите уклон.`
      ]);
    if (St.scrMax > 100)
      out.push([
        'info',
        `Стяжка до ${Math.round(St.scrMax)} мм — тяжело для перекрытия; подумайте о керамзите/полусухой.`
      ]);
  } else if (Math.abs(St.total - L.reduce((a, l) => a + (+l.th || 0), 0)) > 2)
    out.push([
      'warn',
      `Сумма слоёв ${L.reduce((a, l) => a + (+l.th || 0), 0)} мм не равна высоте пирога ${Math.round(St.total)} мм — добавьте стяжку для выравнивания.`
    ]);
  for (const l of L) {
    const k = FLK[l.k];
    if (k && k.min && !k.screed && l.th < k.min) out.push(['warn', `${k.n}: ${l.th} мм — меньше ${k.min} мм`]);
    if (k && k.max && l.th > k.max) out.push(['warn', `${k.n}: ${l.th} мм — больше ${k.max} мм`]);
  }
  const wet = zoneDrains(z).length > 0 || z.wet;
  if (wet && !L.some(l => (FLK[l.k] || {}).hydro))
    out.push(['bad', 'Мокрая зона без гидроизоляции — добавьте слой «Гидроизоляция» (с заведением на стены 200 мм).']);
  for (const d of St.surf.drains) {
    if (d.e && d.e.kind === 'fdrain') {
      const H = drainH(d.e);
      const zg = St.surf.f(d.e.p.x, d.e.p.y);
      const avail = zg - St.top;
      if (avail < H)
        out.push([
          'bad',
          `Трап ${drainName(d.e)}: монтажная высота ${H} мм, а от плиты до решётки ${Math.round(avail)} мм. Поднимите пол на ${Math.ceil(H - avail)} мм или возьмите низкий трап.`
        ]);
    }
  }
  for (const c of coverChecks(z)) out.push(c);
  if (St.surf.mode !== 'none')
    out.push([
      'info',
      `Уклон ${(z.slope || {}).i ?? 1.5} %: перепад ${Math.round(St.surf.drop)} мм, решётка трапа на ${lvMark(+z.ffl - St.surf.drop)}`
    ]);
  return out;
}
/**
 * The caption of a room on the plan (name: finish; the pie and the levels): two lines, each with its font and screen point, placed
 * at the centroid of the room. The draw and labelBox use it (one truth for the caption box).
 * @param {object} e floorz
 * @returns {{lines:{t:string,font:string,s:{x:number,y:number}}[]}}
 */
function roomLbl(e) {
  const fin = (e.layers || [])
    .slice()
    .reverse()
    .find(l => (FLK[l.k] || {}).fin);
  const St = zoneStack(e),
    S_ = St.surf;
  const s = w2s(polyCentroid(e.pts));
  return {
    lines: [
      {
        t: `${e.name || 'Пол'}: ${fin ? FLK[fin.k].n.split(' /')[0] : '—'}`,
        font: `10.5px ${TFONT}`,
        s: { x: s.x, y: s.y - 8 }
      },
      {
        t: `${lvMark(+e.ffl || 0)} · пирог ${Math.round(St.total)}${St.si >= 0 ? ` · стяжка ${Math.round(St.scrMin)}${S_.drop > 0.5 ? '–' + Math.round(St.scrMax) : ''}` : ''}`,
        font: '10px "IBM Plex Mono", monospace',
        s: { x: s.x, y: s.y + 6 }
      }
    ]
  };
}
XT.floorz = {
  layer: 'Полы',
  /** Miniature of the row of a covering (tile, parquet, stone …): a plate of the colour of the covering. */
  specThumb: (e, row) =>
    /^(Керамогранит|Плитка|Паркет|Ламинат|Инженерная|Доска|Камень)/.test(row.name || '') &&
    !/упаковок|выброс/.test(row.name || '') &&
    e.cover &&
    e.cover.col
      ? { sample: { k: 'swatch', col: e.cover.col, tile: /^(Керамогранит|Плитка|Камень)/.test(row.name) } }
      : undefined,
  lazyDefaults: true, // the covering defaults feed the colour spec: written by the panel, not on open
  prims: e => [...closedSegs(e.pts), ...floorCutPrims(e)],
  dist: (e, p) => areaPickDist(e.pts, p),
  inside: (e, p) => inPoly(p, e.pts),
  keys: e => [
    ...e.pts.map(p => ({ p, k: 'end' })),
    ...closedSegs(e.pts).map(s => ({ p: mid(s.a, s.b), k: 'mid' })),
    ...floorCutKeys(e)
  ],
  sample: e => e.pts,
  /** The bulges of the dividing lines change their sign in a mirror. */
  mirror: (n, e) => {
    if (e.parts && n.parts) for (const c of n.parts.cuts || []) if (c.b) c.b = c.b.map(x => -(x || 0));
  },
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
    if (e.parts) n.parts = fpMap(e.parts, f);
    if (e.slope && e.slope.ang != null && f) {
      const a = f(P(0, 0)),
        b = f(P(Math.cos(e.slope.ang * D2R), Math.sin(e.slope.ang * D2R)));
      n.slope = { ...e.slope, ang: ang(sub(b, a)) / D2R };
    }
  },
  grips: (e, set) =>
    e.pts
      .map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) }))
      .concat(edgeGrips ? edgeGrips(e, set) : [])
      .concat(
        ((e.parts && e.parts.cuts) || []).flatMap((c, ci) =>
          c.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.parts.cuts[ci].pts[i] = p)) }))
        )
      ),
  /** screen boxes of the room caption (name / pie, two lines) — drawn only for a room big enough on the screen and with the overlay on; none otherwise */
  labelBox: e => {
    if (e.pts.length < 3 || !(Math.sqrt(Math.abs(polyArea(e.pts))) * view.k > 70) || overlayVis('roomlbl') === 'off')
      return [];
    return roomLbl(e).lines.map(r => captionBox(r.t, r.s, r.font, 'center', 'middle'));
  },
  draw(e, color, o, ghost, col) {
    const fin = (e.layers || [])
      .slice()
      .reverse()
      .find(l => (FLK[l.k] || {}).fin);
    const fc = fin ? FLK[fin.k].col : '#c9c4b8';
    if (!ghost) {
      // the fill and the covering stop at columns, convectors, floor boxes, drains
      // a zone divided into parts: each part is drawn as a zone of its own (its covering and layout)
      for (const z of fpZones(e) || [e]) {
        const cuts = coverCuttersIn(z.pts, e.__lv);
        const zf = (z.layers || [])
          .slice()
          .reverse()
          .find(l => (FLK[l.k] || {}).fin);
        ctx.save();
        if (cuts.length) clipZone(z.pts, cuts);
        pathPoly(z.pts);
        ctx.fillStyle = hexA(zf ? FLK[zf.k].col : fc, 0.08);
        ctx.fill();
        try {
          drawCover(z, ghost);
        } catch (err) {
          console.error(err);
        }
        ctx.restore();
      }
    }
    ctx.save();
    ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : hexA(col.startsWith('#') ? col : '#9aa1a9', 0.8);
    ctx.lineWidth = o.hover ? 1.8 : 0.8;
    ctx.setLineDash([10, 3, 2, 3]);
    pathPoly(e.pts);
    ctx.stroke();
    ctx.restore();
    if (ghost || e.pts.length < 3) return;
    fpDraw(e, col);
    // transitions drawn by hand (ПЕРЕХОД): a thick joint line
    for (const j of e.joins || []) {
      ctx.save();
      ctx.strokeStyle = j.kind === 'none' ? 'rgba(150,150,150,.8)' : '#c9932e';
      ctx.lineWidth = 2.4;
      ctx.setLineDash(j.kind === 'none' ? [4, 3] : []);
      pathPoly([j.a, j.b], false);
      ctx.stroke();
      ctx.restore();
    }
    const St = zoneStack(e),
      S_ = St.surf;
    const c = polyCentroid(e.pts);
    const big = Math.sqrt(Math.abs(polyArea(e.pts))) * view.k;
    if (big > 70)
      ovDraw('roomlbl', () => {
        const L = roomLbl(e);
        ctx.save();
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const r of L.lines) {
          ctx.font = r.font;
          ctx.fillText(r.t, r.s.x, r.s.y);
        }
        ctx.restore();
      });
    // slope arrows (ГОСТ: стрелка и i=…)
    if (S_.mode !== 'none' && big > 50)
      ovDraw('floor', () => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        const arrow = (a, b) => {
          const A = w2s(a),
            B = w2s(b);
          ctx.beginPath();
          ctx.moveTo(A.x, A.y);
          ctx.lineTo(B.x, B.y);
          ctx.stroke();
          const an = Math.atan2(B.y - A.y, B.x - A.x);
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.lineTo(B.x - 8 * Math.cos(an - 0.4), B.y - 8 * Math.sin(an - 0.4));
          ctx.lineTo(B.x - 8 * Math.cos(an + 0.4), B.y - 8 * Math.sin(an + 0.4));
          ctx.closePath();
          ctx.fill();
        };
        const lab = `i=${String(((e.slope || {}).i ?? 1.5) / 100).replace('.', ',')}`;
        if (S_.mode === 'env')
          for (const v of S_.envs) {
            for (const q of e.pts) {
              const a = add(q, mul(sub(v.c, q), 0.25)),
                b = add(q, mul(sub(v.c, q), 0.62));
              arrow(a, b);
            }
            const s = w2s(v.c);
            ctx.font = '10px "IBM Plex Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`${lab}  ${lvMark(+e.ffl - v.drop)}`, s.x + 10, s.y - 10);
          }
        else if (S_.mode === 'line') {
          const L = S_.line;
          const m = mid(L.a, L.b);
          const u = nrm(sub(L.b, L.a));
          let nn = P(-u.y, u.x);
          const far = e.pts.reduce(
            (a, v) => (Math.abs(dot(sub(v, m), nn)) > Math.abs(dot(sub(a, m), nn)) ? v : a),
            e.pts[0]
          );
          if (dot(sub(far, m), nn) < 0) nn = mul(nn, -1);
          const d = Math.abs(dot(sub(far, m), nn));
          arrow(add(m, mul(nn, d * 0.75)), add(m, mul(nn, d * 0.2)));
          const s = w2s(add(m, mul(nn, d * 0.5)));
          ctx.font = '10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(lab, s.x + 8, s.y);
        } else if (S_.mode === 'dir') {
          const u = S_.u;
          const r = Math.sqrt(Math.abs(polyArea(e.pts))) * 0.3;
          arrow(sub(c, mul(u, r)), add(c, mul(u, r)));
          const s = w2s(add(c, mul(P(-u.y, u.x), r * 0.3)));
          ctx.font = '10px "IBM Plex Mono", monospace';
          ctx.fillText(lab, s.x, s.y);
        }
        ctx.restore();
      });
  },
  // the cutters (walls, columns, boxes, a bath … and their property «Чистовой пол под элементом») are in the key: the floor is the zone minus them
  k3: e => [
    lvCur().top,
    zoneDrains(e).map(d => (d.kind === 'pt' ? [d.c.x, d.c.y] : [d.a.x, d.a.y, d.b.x, d.b.y])),
    coverCuttersIn(e.pts, e.__lv).map(c => c.q.map(p => [Math.round(p[0]), Math.round(p[1])]))
  ],
  build3(e) {
    if (e.pts.length < 3) return null;
    const mb = MB();
    const Z = fpZones(e);
    if (Z) {
      for (const z of Z) floorBuild(z, mb);
      fpMeshes(e, mb);
    } else floorBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Пол ${e.name || ''} · ${FLPRE[e.pre] ? FLPRE[e.pre][0] : 'свой пирог'}`,
  panel(e) {
    const St = zoneStack(e);
    const L = e.layers || [];
    const A = Math.abs(polyArea(e.pts)) / 1e6;
    const rows = L.map(
      (l, i) =>
        `<div class="colrow colrow-floor"><b>${L.length - i}</b><select data-x="layers.${i}.k">${Object.entries(FLK)
          .map(([k, v]) => `<option value="${k}" ${k === l.k ? 'selected' : ''}>${esc(v.n)}</option>`)
          .join(
            ''
          )}</select>${(FLK[l.k] || {}).screed ? `<span class="hint" title="Толщина стяжки считается сама — выравнивание до отметки чистого пола">${Math.round(St.scrMin)}${St.surf.drop > 0.5 ? '–' + Math.round(St.scrMax) : ''}</span>` : `<input type="number" data-x="layers.${i}.th" data-xt="n" value="${fmt(l.th)}" aria-label="Толщина">`}<button class="btn" data-xa="lup" data-i="${i}" aria-label="Выше">↑</button><button class="btn" data-xa="ldn" data-i="${i}" aria-label="Ниже">↓</button><button class="btn" data-xa="ldel" data-i="${i}" aria-label="Удалить">×</button></div>`
    )
      .reverse()
      .join('');
    return xGroups(e, [
      [
        'Пол',
        `${lvMark(+e.ffl || 0)} · ${fmtNum(A, 2)} м²`,
        [
          ['Название', 'name', 't'],
          ['Отметка чистого пола, мм', 'ffl', 'n'],
          ['Верх плиты (этаж)', `${fmt(St.top)} мм`, 'r'],
          ['Высота пирога', `${Math.round(St.total)} мм`, 'r'],
          ['Мокрая зона', 'wet', 'b'],
          ['Шаблон', 'pre', 's', [['', '— свой —'], ...Object.entries(FLPRE).map(([k, v]) => [k, v[0]])]]
        ]
      ],
      [
        'Слои (сверху вниз)',
        `${L.length}`,
        `<div class="pgfull">${rows}<div class="btnrow"><button class="btn" data-xa="ladd">+ Слой</button></div><p class="hint">Стяжка выравнивает: её толщина = отметка чистого пола − верх плиты − остальные слои (с учётом уклона).</p></div>`
      ],
      ...coverPanel(e),
      ['Участки пола (конструктор)', fpOn(e) ? `${(fpZones(e) || []).length}` : '', fpPanelRows(e)],
      heatPanel(e),
      avRoomPanel(e),
      [
        'Уклон',
        FL_SLOPE[(e.slope || {}).mode || 'auto'],
        [
          ['Режим', 'slope.mode', 's', Object.entries(FL_SLOPE)],
          ['Уклон, %', 'slope.i', 'n', '0.1'],
          ...((e.slope || {}).mode === 'dir' ? [['Направление стока, °', 'slope.ang', 'n']] : []),
          ['Трапов в зоне', String(St.surf.drains.length), 'r']
        ]
      ],
      [
        'Проверки',
        '',
        (floorChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')) +
          (floorWallIntrusion(e) > FL_WALL_TOL
            ? '<dt></dt><dd><button class="btn" data-xa="wallfit">Обновить по стенам</button></dd>'
            : '')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'pre' && v) e.layers = floorLayersOf(v);
    if (p === 'cover.mat' && COVER_MAT[v]) {
      // the finishing layer follows the covering; format and pattern take the material defaults
      const M = COVER_MAT[v];
      e.cover.size = M.def;
      e.cover.pat = M.pat;
      e.cover.joint = M.joint;
      e.cover.gap = M.gap;
      e.cover.col = M.col;
      delete e.cover.col2;
      const L = e.layers || (e.layers = []);
      const fi = L.map(l => !!(FLK[l.k] || {}).fin).lastIndexOf(true);
      if (fi >= 0) L[fi] = { k: M.fl, th: M.th };
      if (e.cover.base === 'ply' && v !== 'parquet' && v !== 'eng') e.cover.base = 'none';
    }
    if (p === 'cover.base' || p === 'cover.plyTh') {
      const L = e.layers || (e.layers = []);
      const pi = L.findIndex(l => l.k === 'ply');
      if (e.cover.base === 'ply') {
        const th = +e.cover.plyTh || 15;
        if (pi >= 0) L[pi].th = th;
        else {
          const fi = L.map(l => !!(FLK[l.k] || {}).fin).lastIndexOf(true);
          const gi = L.findIndex(l => l.k === 'pglue');
          L.splice(gi >= 0 && gi < fi ? gi : Math.max(0, fi), 0, { k: 'ply', th });
        }
      } else if (pi >= 0) L.splice(pi, 1);
    }
    if (p === 'slope.mode' && v === 'dir' && e.slope.ang == null) e.slope.ang = 0;
  },
  action(e, a, el, b) {
    if (a === 'fpopen') return fpOpen(e);
    if (a === 'wallfit') {
      pushUndo();
      floorFitToWalls(e);
      changed();
      return;
    }
    const i = +b.dataset.i;
    const L = e.layers || (e.layers = []);
    pushUndo();
    if (a === 'ladd') L.push({ k: 'self', th: 5 });
    if (a === 'ldel') L.splice(i, 1);
    if (a === 'lup' && i < L.length - 1) [L[i], L[i + 1]] = [L[i + 1], L[i]];
    if (a === 'ldn' && i > 0) [L[i], L[i - 1]] = [L[i - 1], L[i]];
    e.pre = '';
    changed();
  },
  fields: e => [],
  spec(e, put) {
    // a zone divided into parts: the parts are specified as zones of their own (a row of the whole zone is its parts' ids), then the joints
    const Z = fpZones(e);
    if (Z) {
      const put2 = (sec, k, d, f) =>
        put(sec, k, d, r => {
          f(r);
          const u = [...new Set(r.ids.map(i => (String(i).includes('~') ? e.id : i)))];
          r.ids.length = 0;
          r.ids.push(...u);
        });
      for (const z of Z) XT.floorz.spec(z, put2);
      fpSpec(e, put);
      return;
    }
    coverSpec(e, put);
    const A = floorNetArea(e) / 1e6;
    // the finishing layer (the covering, its glue, the underlay) is not laid where the property «Чистовой пол под элементом» is off
    const Ac = floorNetArea(e, true) / 1e6;
    const St = zoneStack(e);
    const per = plen([...e.pts, e.pts[0]]) / 1000;
    const S_ = 'Полы';
    const wet = zoneDrains(e).length > 0 || e.wet;
    // with the covering laid out, the covering itself, its glue and its plywood are counted by the layout
    // («Полы: покрытия и раскладка»): the layers list would count them a second time
    const cvOn = coverCfg(e).on;
    for (const l of e.layers || []) {
      const K = FLK[l.k];
      if (!K) continue;
      if (cvOn && (K.fin || l.k === 'glue' || l.k === 'pglue' || l.k === 'ply')) continue;
      if (K.screed) {
        const V = (A * (St.scrMin + St.scrMax)) / 2 / 1000;
        put(S_, 'fl' + l.k, { name: `${K.n}, средняя ${Math.round((St.scrMin + St.scrMax) / 2)} мм`, u: 'м³' }, r => {
          r.q = Math.round((r.q + V) * 100) / 100;
          r.ids.push(e.id);
        });
        put(S_, 'flmesh', { name: 'Сетка кладочная 50×50×3 для стяжки', u: 'м²' }, r => {
          r.q = Math.round((r.q + A * 1.1) * 10) / 10;
          r.ids.push(e.id);
        });
        put(S_, 'fldamp', { name: 'Лента демпферная по периметру', u: 'м' }, r => {
          r.q = Math.round((r.q + per) * 10) / 10;
          r.ids.push(e.id);
        });
        continue;
      }
      if (K.kgmm) {
        const Ak = K.cov ? Ac : A;
        put(S_, 'fl' + l.k, { name: `${K.n} (${l.th} мм)`, u: 'кг' }, r => {
          r.q = Math.round(r.q + Ak * l.th * K.kgmm);
          r.ids.push(e.id);
        });
        continue;
      }
      if (K.pl) {
        // plate 1200×600 (0,72 m²): расход 1,02 м²/м² и пароизоляция 1,15 м²/м² — технический лист ПОЛ-09-KZ (07.2017)
        const n = Math.ceil((A * 1.02) / ((SND_PLATE.w * SND_PLATE.l) / 1e6));
        put(
          S_,
          'flpl' + l.k + l.th,
          { name: `${K.n} ${l.th} мм, плита ${SND_PLATE.w}×${SND_PLATE.l} мм`, u: 'шт' },
          r => {
            r.q += n;
            r.ids.push(e.id);
          }
        );
        put(S_, 'flvap', { name: 'Плёнка пароизоляционная под стяжку (расход 1,15 м²/м²)', u: 'м²' }, r => {
          r.q = Math.round((r.q + A * 1.15) * 100) / 100;
          r.ids.push(e.id);
        });
      }
      const q = K.hydro ? A + per * 0.2 : (K.cov ? Ac : A) * (K.waste || 1);
      put(
        S_,
        'fl' + l.k + (K.fin ? '' : l.th),
        {
          name: `${K.n}${K.fin ? '' : ' ' + l.th + ' мм'}${K.hydro ? ' (с заведением на стены 200 мм)' : K.waste ? ' (с запасом ' + Math.round((K.waste - 1) * 100) + '%)' : ''}`,
          u: 'м²'
        },
        r => {
          r.q = Math.round((r.q + q) * 100) / 100;
          r.ids.push(e.id);
        }
      );
    }
  }
};
/** Snap points of the dividing lines of a zone: the vertices and the middles of the sides. */
function floorCutKeys(e) {
  const out = [];
  for (const c of (e.parts && e.parts.cuts) || []) {
    for (const p of c.pts) out.push({ p, k: 'end' });
    const f = fpFlat(c);
    for (let i = 0; i + 1 < f.pts.length; i++) out.push({ p: mid(f.pts[i], f.pts[i + 1]), k: 'mid' });
  }
  return out;
}
/** Snap and trim primitives of the dividing lines (arcs by the flattened line). */
function floorCutPrims(e) {
  const out = [];
  for (const c of (e.parts && e.parts.cuts) || []) {
    const f = fpFlat(c);
    for (let i = 0; i + 1 < f.pts.length; i++) out.push({ t: 's', a: f.pts[i], b: f.pts[i + 1] });
    if (f.closed) out.push({ t: 's', a: f.pts[f.pts.length - 1], b: f.pts[0] });
  }
  return out;
}
/**
 * Sets the covering of a part of a zone by the material (the finishing layer, the format, the pattern, the joint, the gap and the colour
 * follow the material, as the choice of the covering of the zone does); '' — as the zone, 'self' — a self-levelling floor without a covering.
 * @param {object} e floor zone
 * @param {object} s settings of the part (`parts.sets[i]`)
 * @param {string} mat key of COVER_MAT, 'self' or ''
 */
export function fpSetMat(e, s, mat) {
  delete s.self;
  if (!mat) {
    delete s.cover;
    delete s.layers;
    return;
  }
  const L = (s.layers || e.layers || []).map(l => ({ ...l }));
  const fi = L.map(l => !!(FLK[l.k] || {}).fin).lastIndexOf(true);
  if (mat === 'self') {
    s.cover = { on: false };
    s.self = true;
    const out = L.filter(l => l.k !== 'glue' && l.k !== 'pglue' && l.k !== 'ply' && !(FLK[l.k] || {}).fin);
    out.push({ k: 'self', th: FLK.self.th });
    s.layers = out;
    return;
  }
  const M = COVER_MAT[mat];
  if (!M) return;
  s.cover = { on: true, mat, size: M.def, pat: M.pat, joint: M.joint, gap: M.gap, col: M.col };
  if (fi >= 0) L[fi] = { k: M.fl, th: M.th };
  else L.push({ k: M.fl, th: M.th });
  s.layers = L;
}
fpDeps({
  coverCfg,
  COVER_MAT,
  FLK,
  setMat: fpSetMat,
  zoneAt: p => query('floorz', z => z.pts && z.pts.length > 2 && inPoly(p, z.pts))[0]
});
function mkFloorZ() {
  const pts = [];
  let pre = mkFloorZ.pre || 'tile';
  // fill: a click inside a room takes its outline; contour: every click is a point of the outline
  const mode = () => mkFloorZ.mode || 'fill';
  const setMode = m => {
    mkFloorZ.mode = m;
    log(
      m === 'contour'
        ? 'Пол: контур по точкам — щёлкайте углы, Enter — замкнуть'
        : 'Пол: заполнение — щелчок внутри помещения'
    );
  };
  return {
    name: 'floorz',
    bar: () => [
      {
        n: 'Заполнение',
        on: mode() === 'fill' && !pts.length,
        a: () => setMode('fill'),
        t: 'Щелчок внутри помещения — пол по его контуру'
      },
      {
        n: 'Контур',
        on: mode() === 'contour' || pts.length > 0,
        a: () => setMode('contour'),
        t: 'Пол по точкам: углы контура, Enter — замкнуть'
      }
    ],
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      pts.length
        ? `Контур пола: следующая точка или Enter — замкнуть`
        : mode() === 'contour'
          ? `Пол (${FLPRE[pre][0]}) контуром: первая точка [Заполнение/Плитка/Мокрая/Ламинат/Доска/Винил/Плавающая/Тёплый]:`
          : `Пол (${FLPRE[pre][0]}, проёмы: ${(uiHooks.zoneOps || {})[mkFloorZ.op || 'wall'] || 'по грани стены'}): щёлкните внутри помещения [Контур/Плитка/Мокрая/Ламинат/Доска/Винил/Плавающая/Тёплый/Проёмы]:`,
    onInput(s) {
      if (/^(контур|к|contour)$/i.test(s.trim())) {
        setMode('contour');
        return true;
      }
      if (/^(заполнение|з|fill)$/i.test(s.trim())) {
        setMode('fill');
        return true;
      }
      if (/^(проёмы|проемы|пр|op)$/i.test(s.trim())) {
        const ks = Object.keys(uiHooks.zoneOps || { wall: 1 });
        mkFloorZ.op = ks[(ks.indexOf(mkFloorZ.op || 'wall') + 1) % ks.length];
        return true;
      }
      const m = {
        плитка: 'tile',
        мокрая: 'wet',
        ламинат: 'lam',
        доска: 'eng',
        винил: 'vinyl',
        плавающая: 'float',
        теплый: 'ufh',
        тёплый: 'ufh'
      };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        pre = mkFloorZ.pre = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!pts.length && mode() === 'fill') {
        let poly =
          mkFloorZ.op && mkFloorZ.op !== 'wall' && uiHooks.zoneOutlineAt
            ? uiHooks.zoneOutlineAt(p, mkFloorZ.op, true)
            : roomFloorPolyAt(p);
        if (!poly) {
          try {
            poly = closedBoundaryAt(p);
          } catch (err) {}
        }
        if (poly) {
          addFloorZ(poly, pre, p, mkFloorZ.op);
          return 'end';
        }
        log('Здесь нет замкнутого помещения — рисую контур по точкам (или выберите «Контур»)');
      }
      pts.push(p);
    },
    onEnter() {
      if (pts.length > 2) addFloorZ(pts.slice(), pre);
      return 'end';
    },
    preview(cur) {
      if (pts.length) drawEnt({ type: 'floorz', pts: [...pts, cur], layers: [] }, 'ghost');
    }
  };
}
/**
 * Adds a floor zone with the outline `poly`.
 * @param {{x:number,y:number}[]} poly outline
 * @param {string} pre template of the build-up (FLPRE)
 * @param {{x:number,y:number}} [p] the point inside the room the outline was found from: kept as `src`, so that «Обновить по стенам» finds the room again
 * @param {string} [op] how the openings were taken (ZONE_OP), 'wall' when omitted
 */
export function addFloorZ(poly, pre, p, op) {
  const wet = pre === 'wet';
  const e = addEnt({
    type: 'floorz',
    pts: poly,
    ...(p ? { src: floorSrcOf(p, op, poly) } : {}),
    pre,
    name: '',
    ffl: wet ? -10 : 0,
    wet,
    layers: floorLayersOf(pre),
    slope: { mode: 'auto', i: 1.5 },
    layer: ensureLayer('Полы')
  });
  log(`Пол: ${fmtNum(Math.abs(polyArea(poly) / 1e6), 2)} м², ${FLPRE[pre][0]}`);
  return e;
}
/* room contour from wall faces: flood fill on a 20 мм grid, contour, simplify, snap edges to wall faces */
export function roomAt(p) {
  const poly = roomPolyAt(p);
  return poly ? { poly } : null;
}
/**
 * The outline of the room at p from the faces of the walls (the raster flood fill on a 20 mm grid, snapped to the faces).
 * @param {{x:number,y:number}} p a point inside the room
 * @param {{holes?:{x:number,y:number}[][], floor?:boolean}} [opt] `holes` — an array that receives the outlines of the islands (rooms and bodies of walls inside the room); `floor` — only the walls that stand on the floor close the room (a wall hanging over it, WALL_FLOOR_REACH, does not)
 * @returns {{x:number,y:number}[]|null}
 */
export function roomPolyAt(p, opt) {
  // walls within 40 m around the point: a room is never larger, and a far-away part of the model does not
  // blow up the grid
  const R_ = 40000;
  const walls = S.ents.filter(
    e =>
      e.type === 'wall' &&
      !(opt && opt.floor && (+e.z || 0) > WALL_FLOOR_REACH) &&
      Math.min(e.a.x, e.b.x) < p.x + R_ &&
      Math.max(e.a.x, e.b.x) > p.x - R_ &&
      Math.min(e.a.y, e.b.y) < p.y + R_ &&
      Math.max(e.a.y, e.b.y) > p.y - R_
  );
  if (!walls.length) return null;
  const polys = walls.map(w => wallInfo(w).poly);
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const q of polys)
    for (const v of q) {
      x0 = Math.min(x0, v.x);
      y0 = Math.min(y0, v.y);
      x1 = Math.max(x1, v.x);
      y1 = Math.max(y1, v.y);
    }
  if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return null;
  const st = 20;
  const nx = Math.ceil((x1 - x0) / st) + 3,
    ny = Math.ceil((y1 - y0) / st) + 3;
  if (nx * ny > 4e6) return null;
  const ox = x0 - st,
    oy = y0 - st;
  const G = new Uint8Array(nx * ny);
  for (const q of polys) {
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (const v of q) {
      a = Math.min(a, v.x);
      b = Math.min(b, v.y);
      c = Math.max(c, v.x);
      d = Math.max(d, v.y);
    }
    for (let j = Math.max(0, Math.floor((b - oy) / st) - 1); j <= Math.min(ny - 1, Math.ceil((d - oy) / st) + 1); j++)
      for (
        let i = Math.max(0, Math.floor((a - ox) / st) - 1);
        i <= Math.min(nx - 1, Math.ceil((c - ox) / st) + 1);
        i++
      ) {
        const cp = P(ox + (i + 0.5) * st, oy + (j + 0.5) * st);
        if (inPoly(cp, q) || distToPoly(cp, q) < st * 0.75) G[j * nx + i] = 1;
      }
  }
  const si = Math.floor((p.x - ox) / st),
    sj = Math.floor((p.y - oy) / st);
  if (G[sj * nx + si]) return null;
  const F = new Uint8Array(nx * ny);
  const stack = [sj * nx + si];
  F[sj * nx + si] = 1;
  let cnt = 0;
  while (stack.length) {
    const k = stack.pop();
    cnt++;
    const i = k % nx,
      j = (k / nx) | 0;
    if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) return null;
    for (const q of [k - 1, k + 1, k - nx, k + nx])
      if (!F[q] && !G[q]) {
        F[q] = 1;
        stack.push(q);
      }
  }
  return rasterLoop(F, nx, ny, ox, oy, st, polys, opt && opt.holes);
}
/**
 * The outline of the room at p for a floor: like roomPolyAt, but only the walls that stand on the floor close the room (a wall hanging over it does not).
 * A room or a body of walls standing free inside the room (an island) does not make a hole in the outline: the floor goes on inside it, the bodies of
 * its walls are cut out of the floor by XT.wall.cut, and the finish under the island is chosen by its walls (`finUnder`, XT.wall.floorFin).
 * @param {{x:number,y:number}} p a point inside the room
 * @returns {{x:number,y:number}[]|null}
 */
export function roomFloorPolyAt(p) {
  return roomPolyAt(p, { floor: true });
}
/**
 * The largest boundary loop of the filled cells F, simplified and snapped to the wall faces.
 * @param {{x:number,y:number}[][]} [holesOut] when given, receives the other loops that run against the largest one (the islands), snapped the same way
 */
function rasterLoop(F, nx, ny, ox, oy, st, polys, holesOut) {
  // boundary edges of the filled region → loops
  const E = new Map();
  const key = (i, j) => i + ',' + j;
  const addE = (a, b) => E.set(key(...a), b);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!F[j * nx + i]) continue;
      if (!F[j * nx + i - nx]) addE([i, j], [i + 1, j]);
      if (!F[j * nx + i + 1]) addE([i + 1, j], [i + 1, j + 1]);
      if (!F[j * nx + i + nx]) addE([i + 1, j + 1], [i, j + 1]);
      if (!F[j * nx + i - 1]) addE([i, j + 1], [i, j]);
    }
  let bestL = null;
  const loops = [];
  const used = new Set();
  for (const k0 of E.keys()) {
    if (used.has(k0)) continue;
    const loop = [];
    let k = k0;
    let g = 0;
    while (!used.has(k) && g++ < 1e6) {
      used.add(k);
      const [i, j] = k.split(',').map(Number);
      loop.push(P(ox + i * st, oy + j * st));
      const nx_ = E.get(k);
      if (!nx_) break;
      k = key(...nx_);
    }
    loops.push(loop);
    if (!bestL || Math.abs(polyArea(loop)) > Math.abs(polyArea(bestL))) bestL = loop;
  }
  if (!bestL || bestL.length < 4) return null;
  const faces = [];
  for (const q of polys) for (let i = 0; i < q.length; i++) faces.push([q[i], q[(i + 1) % q.length]]);
  if (holesOut) {
    // islands: loops of the other winding with some area (a single stray cell is not an island)
    const sg = Math.sign(polyArea(bestL));
    for (const L of loops) {
      if (L === bestL || L.length < 4 || Math.sign(polyArea(L)) === sg || Math.abs(polyArea(L)) < 4e4) continue;
      const h = snapRasterLoop(L, st, faces, polys);
      if (h) holesOut.push(h);
    }
  }
  return snapRasterLoop(bestL, st, faces, polys);
}
/** A boundary loop of raster cells simplified, each edge moved onto the nearest parallel wall face and the corners rebuilt; null when nothing is left. */
function snapRasterLoop(bestL, st, faces, polys) {
  let poly = dpSimplify(bestL, st * 0.9);
  // snap each edge onto the nearest parallel wall face, then rebuild corners
  const lines = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const u = nrm(sub(b, a));
    const m = mid(a, b);
    let best = null,
      bd = st * 1.6;
    for (const [f0, f1] of faces) {
      const fu = nrm(sub(f1, f0));
      if (Math.abs(cross(u, fu)) > 0.05) continue;
      const dd = Math.abs(cross(fu, sub(m, f0)));
      if (dd < bd) {
        bd = dd;
        best = { p: f0, u: fu };
      }
    }
    return best || { p: a, u };
  });
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const A = lines[(i + lines.length - 1) % lines.length],
      B = lines[i];
    const q = lineX(A.p, A.u, B.p, B.u);
    out.push(q && dist(q, poly[i]) < st * 4 ? q : poly[i]);
  }
  // a corner of two snapped lines of faceted (arc) or oblique walls may fall into a wall body: back to its face
  for (let i = 0; i < out.length; i++) {
    for (const q of polys) {
      if (!inPoly(out[i], q) || distToPoly(out[i], q) < 0.5) continue;
      let bp = null,
        bd = Infinity;
      for (let k = 0; k < q.length; k++) {
        const c = segPt(q[k], q[(k + 1) % q.length], out[i]);
        const d = dist(c, out[i]);
        if (d < bd) {
          bd = d;
          bp = c;
        }
      }
      if (bp) out[i] = bp;
    }
  }
  const clean = out.filter((q, i) => dist(q, out[(i + 1) % out.length]) > 1);
  return clean.length > 2 ? clean : null;
}
/**
 * Footprint of the building on this level: the outline along the outer faces of the walls (everything the outside
 * cannot reach). Used for the slab of a new level.
 */
export function wallsFootprint() {
  const walls = S.ents.filter(e => e.type === 'wall' && visible(e));
  if (walls.length < 3) return null;
  const polys = walls.map(w => wallInfo(w).poly);
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const q of polys)
    for (const v of q) {
      x0 = Math.min(x0, v.x);
      y0 = Math.min(y0, v.y);
      x1 = Math.max(x1, v.x);
      y1 = Math.max(y1, v.y);
    }
  const st = 20;
  const nx = Math.ceil((x1 - x0) / st) + 5,
    ny = Math.ceil((y1 - y0) / st) + 5;
  if (nx * ny > 6e6) return null;
  const ox = x0 - 2 * st,
    oy = y0 - 2 * st;
  const G = new Uint8Array(nx * ny);
  for (const q of polys) {
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (const v of q) {
      a = Math.min(a, v.x);
      b = Math.min(b, v.y);
      c = Math.max(c, v.x);
      d = Math.max(d, v.y);
    }
    for (let j = Math.max(0, Math.floor((b - oy) / st) - 1); j <= Math.min(ny - 1, Math.ceil((d - oy) / st) + 1); j++)
      for (
        let i = Math.max(0, Math.floor((a - ox) / st) - 1);
        i <= Math.min(nx - 1, Math.ceil((c - ox) / st) + 1);
        i++
      ) {
        const cp = P(ox + (i + 0.5) * st, oy + (j + 0.5) * st);
        if (inPoly(cp, q) || distToPoly(cp, q) < st * 0.75) G[j * nx + i] = 1;
      }
  }
  // flood the outside from the border; the rest is the building
  const O = new Uint8Array(nx * ny);
  const stack = [0];
  O[0] = 1;
  while (stack.length) {
    const k = stack.pop();
    const i = k % nx,
      j = (k / nx) | 0;
    for (const [q, ok] of [
      [k - 1, i > 0],
      [k + 1, i < nx - 1],
      [k - nx, j > 0],
      [k + nx, j < ny - 1]
    ])
      if (ok && !O[q] && !G[q]) {
        O[q] = 1;
        stack.push(q);
      }
  }
  const F = new Uint8Array(nx * ny);
  for (let k = 0; k < nx * ny; k++) F[k] = O[k] ? 0 : 1;
  // the border cells are outside (the loop extraction looks at the neighbours)
  return rasterLoop(F, nx, ny, ox, oy, st, polys);
}
export function distToPoly(p, q) {
  let m = Infinity;
  for (let i = 0; i < q.length; i++) m = Math.min(m, dist(segPt(q[i], q[(i + 1) % q.length], p), p));
  return m;
}
function dpSimplify(pts, tol) {
  const n = pts.length;
  let far = 0;
  for (let i = 1; i < n; i++) if (dist(pts[i], pts[0]) > dist(pts[far], pts[0])) far = i;
  const rec = arr => {
    if (arr.length < 3) return arr;
    let md = 0,
      mi = -1;
    for (let i = 1; i < arr.length - 1; i++) {
      const d = dist(segPt(arr[0], arr[arr.length - 1], arr[i]), arr[i]);
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    if (md > tol) return [...rec(arr.slice(0, mi + 1)).slice(0, -1), ...rec(arr.slice(mi))];
    return [arr[0], arr[arr.length - 1]];
  };
  const A = rec(pts.slice(0, far + 1)),
    B = rec([...pts.slice(far), pts[0]]);
  const out = [...A.slice(0, -1), ...B.slice(0, -1)];
  return out.filter((p, i) => {
    const a = out[(i + out.length - 1) % out.length],
      b = out[(i + 1) % out.length];
    return Math.abs(cross(nrm(sub(p, a)), nrm(sub(b, p)))) > 0.02;
  });
}

/* ---------- tools ---------- */
defineTools({
  floorz: {
    command: { t: 'ПОЛ', m: mkFloorZ, a: ['floor', 'пол', 'стяжка', 'fl'] },
    title: 'Пол: пирог, стяжка, наливной, уклоны · ПОЛ',
    icon: '<path d="M2 12l8-4 8 4-8 4z"/><path d="M2 12v2.5l8 4 8-4V12"/><path d="M6 10l1.5 3M10 8.3l1.5 3" opacity=".6"/>',
    help: 'Пол: щёлкните внутри помещения — контур найдётся по стенам. Пирог из шаблона (плитка, мокрая зона, ламинат, доска, тёплый пол), стяжка выравнивает до отметки чистого пола, уклон строится к трапам.'
  },
  floorparts: {
    command: { t: 'ПОЛКОНСТР', m: mkFloorParts, a: ['floorparts', 'полконстр', 'конструкторпола', 'flrc'] },
    title: 'Конструктор пола: участки, покрытия, стыки и профили · ПОЛКОНСТР',
    icon: '<path d="M2 12l8-4 8 4-8 4z"/><path d="M5 13.5l8-4" stroke-dasharray="2 2"/><path d="M2 12v2.5l8 4 8-4V12" opacity=".6"/>',
    help: 'Конструктор пола: окно с контуром зоны пола. Линии раздела и замкнутые контуры чертятся командой ПЛИНИЯ (дуги, привязки) и делят зону на участки; у участка своё покрытие, раскладка, направление, начало и отметка верха; на линии — стык: порог, профиль, шов, герметик.'
  }
});
