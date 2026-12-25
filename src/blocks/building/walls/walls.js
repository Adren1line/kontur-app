/**
 * blocks/building/walls/walls.js
 *
 * Walls: joins (L/T/X), location line, wall pieces and outlines, GKL frame, openings and niches.
 */
import { migrate } from '../../../app/migrate.js';
import { S, documentState, view } from '../../../core/document.js';
import { TAU, ctx } from '../../../core/env.js';
import { P, add, clamp, dist, dot, fmt, len, mid, mul, segPt, sub, triPolyXY } from '../../../core/geom.js';
import { afterAdd, changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { query } from '../../../core/query.js';
import { surfDesc } from '../../../core/surface.js';
import { XT } from '../../../core/xt.js';
import { panelDims } from '../../electrical/index.js';
import { zoneCalc, zoneRects } from '../../finishes/index.js';
import { hygGeo, instGeo, mixerGeo, shsGeo, vtOf } from '../../plumbing/index.js';
import { devF } from '../../routing/index.js';
import { log } from '../../uikit/index.js';
import { pathPoly } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { BRK, frameMaxH } from '../build-catalog.js';
import { archOf, isArched, isRectOutline, opOutline } from '../openings/opening-outline.js';
import { cornerPieces, opArea, opFrame, prismXZ } from '../openings/openings.js';
import { hatchWallNiches } from '../structure/revision-hatches.js';
import { fitStuds, studHoles } from './frame-bodies.js';
import { HANGER_H, hangerPut, studPut, trackPut } from './frame-parts.js';
import {
  SH_W,
  chooseOff,
  gklSheetsState,
  jointsAtOps,
  pack1D,
  packSheets,
  sheetLen,
  studStock,
  surfPieces
} from './gkl-sheets.js';
import { barPlan } from './profile-stock.js';
import { arcBendPoly, arcLocal, arcOf, wArcTan } from './wall-arc.js';
import { BUILDUP_PASS_MORE, buildupPasses, buildupReveals, buildupSides, drawBuildupPlan } from './wall-buildup.js';
import {
  applyCornerClips,
  cornerArcs,
  plasterBand,
  stripChords,
  wallCornerFrame,
  wallCornerMods
} from './wall-corners.js';
import {
  LEVEL_PLASTER,
  levelZones,
  taperSwapEnds,
  taperXf,
  wallBand,
  wallEndFaces,
  wallFaceLine,
  wallRectLocal,
  wallTaper
} from './wall-taper.js';
import {
  KN,
  SHEETS,
  buildupBrk,
  buildupFree,
  buildupOf,
  buildupStud,
  computeType,
  isFramedType,
  isMasonryCls,
  syncTypeNames,
  typeOf
} from './wall-types.js';

/* BIM element geometry */
let wcache = new Map(),
  wcVer = -1,
  byIdMap = new Map();
function rebuildW() {
  wcache = new Map();
  byIdMap = new Map();
  wcVer = documentState.docVer;
  for (const e of S.ents) {
    byIdMap.set(e.id, e);
    if (e.type === 'door' || e.type === 'window' || e.type === 'opening') {
      const k = 'h' + e.host;
      if (!wcache.has(k)) wcache.set(k, []);
      wcache.get(k).push(e);
    }
  }
}
export const byId = id => {
  if (wcVer !== documentState.docVer) rebuildW();
  const e = byIdMap.get(id);
  if (e || id == null) return e;
  // an element added in the same step, before the document version moved (a chain of automatic wires): find it
  // and rebuild the cache — the cache must not make it invisible
  const f = S.ents.find(x => x.id === id);
  if (f) rebuildW();
  return f;
};
export const hosted = id => {
  if (wcVer !== documentState.docVer) rebuildW();
  return wcache.get('h' + id) || [];
};
/* wall joins (L / T / X / multi), location line, real profiles,
   door-opening reinforcement (timber / steel UA / double stud) */
export const JMODES = {
  auto: 'Авто',
  miter: 'Под углом (на ус)',
  butt: 'Встык — эта стена примыкает',
  through: 'Насквозь — эта стена проходит',
  none: 'Не соединять'
};
/**
 * The location line of a wall — the six of Revit (Location Line), Russian names of Revit. The side А (the first layer,
 * on the left of a → b) is the outer one («наружная»), Б — the inner one; the core («несущий слой») is the masonry /
 * concrete / frame layers without plaster, boards, air and insulation (coreRangeT). Stored in the wall (`e.loc`); the
 * offset of the line from the axis is kept in `e.ro`, and syncWalls keeps the line in place when the build-up changes.
 */
export const WLOC = {
  c: 'Осевая линия стены',
  core: 'Осевая линия несущего слоя',
  fa: 'Чистовая поверхность: наружная',
  fb: 'Чистовая поверхность: внутренняя',
  ka: 'Поверхность несущего слоя: наружная',
  kb: 'Поверхность несущего слоя: внутренняя'
};
/** Short names of the location lines for the narrow places (the bar of the wall command, the prompt). */
export const WLOC_SHORT = {
  c: 'Ось стены',
  core: 'Ось несущего слоя',
  fa: 'Чистовая: наружная',
  fb: 'Чистовая: внутренняя',
  ka: 'Несущий слой: наружная',
  kb: 'Несущий слой: внутренняя'
};
export const RFK = {
  wood: 'Брус в стойке ПС',
  ua: 'Профиль ПУ (металл 2 мм)',
  ps2: 'Двойная стойка ПС (короб)',
  none: 'Без усиления'
};
export const RFLIM = { wood: 25, ua: 50, ps2: 25, none: 15 }; // ориентировочные пределы массы полотна, кг
/**
 * The core (the bearing layer, «основа») of a wall type across its thickness, in the frame of the wall (y from the
 * axis, + to the side А).
 * @param {object} t wall type
 * @param {number} [th] full thickness (default: of the type)
 * @param {boolean} [old] the rule before ws2 (v59.240 and older): the frame of a build-up counted as the core
 *   together with the masonry — only for the migration that keeps the old walls in place
 * @returns {{y0:number,y1:number}}
 */
export function coreRangeT(t, th, old) {
  const ct = computeType(t);
  th = th ?? ct.total;
  let y = th / 2;
  const L = ct.layers.map(l => {
    const r = { l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  // a composite wall (masonry + a build-up on a frame, ws2): the core is the masonry alone — the build-up is an outer
  // layer that moves when the build-up changes (rule of the owner: «основа на месте, смещается нарост ГКЛ»)
  const mas = old ? [] : L.filter(r => !r.l.frame && isMasonryCls(r.l.cls));
  if (mas.length && L.some(r => r.l.frame))
    return { y0: Math.min(...mas.map(r => r.y0)), y1: Math.max(...mas.map(r => r.y1)) };
  // the core: masonry, concrete, frames; insulation outside a frame is not the core (the outer wall: the core face is
  // the face of the aerated concrete under the insulation, as the core of Revit)
  let c = L.filter(r => r.l.frame || !['plas', 'gkl', 'air', 'ins'].includes(r.l.cls));
  if (!c.length) c = L.filter(r => r.l.frame || !['plas', 'gkl', 'air'].includes(r.l.cls));
  if (!c.length) c = L.filter(r => r.l.cls !== 'plas');
  if (!c.length) return { y0: -th / 2, y1: th / 2 };
  return { y0: Math.min(...c.map(r => r.y0)), y1: Math.max(...c.map(r => r.y1)) };
}
export function locOffT(t, loc, th, old) {
  const ct = computeType(t);
  th = th ?? ct.total;
  switch (loc) {
    case 'fa':
      return th / 2;
    case 'fb':
      return -th / 2;
    case 'core': {
      const c = coreRangeT(t, th, old);
      return (c.y0 + c.y1) / 2;
    }
    case 'ka':
      return coreRangeT(t, th, old).y1;
    case 'kb':
      return coreRangeT(t, th, old).y0;
  }
  return 0;
}
/** Direction from the end `end` (0 — a, 1 — b) into the wall: along its axis, the tangent for a curved wall. */
function wEndDir(w, end) {
  const A = arcOf(w);
  if (A) {
    const t = wArcTan(A, end ? A.L : 0);
    return end ? mul(t, -1) : t;
  }
  const B = wBasis(w);
  return end ? mul(B.u, -1) : B.u;
}
function wBasis(w) {
  const d = sub(w.b, w.a),
    L = len(d),
    u = L > 1e-9 ? mul(d, 1 / L) : P(1, 0);
  return { L, u, n: P(-u.y, u.x) };
}
export function lineX(p, d, q, e) {
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / den;
  return add(p, mul(d, t));
}
const JTOL = 2;
let JN = null,
  JNv = -1;
export function joinsAll() {
  if (JN && JNv === documentState.docVer) return JN;
  JNv = documentState.docVer;
  JN = new Map();
  const ws = S.ents.filter(o => o.type === 'wall' && dist(o.a, o.b) > 1);
  for (const w of ws) JN.set(w.id, { ends: [null, null], tees: [] });
  const awayOf = (o, P_) => {
    if (dist(o.a, P_) <= JTOL) return { d: wEndDir(o, 0), end: 0 };
    if (dist(o.b, P_) <= JTOL) return { d: wEndDir(o, 1), end: 1 };
    return null;
  };
  for (const w of ws) {
    const B = wBasis(w);
    for (const end of [0, 1]) {
      const P_ = end ? w.b : w.a;
      const d = wEndDir(w, end);
      const mode = (end ? w.jb : w.ja) || 'auto';
      const parts = [];
      for (const o of ws) {
        if (o === w || o.__lv !== w.__lv) continue;
        const a = awayOf(o, P_);
        if (a) parts.push({ o, d: a.d, end: a.end });
      }
      let host = null;
      if (!parts.length) {
        let bd = Infinity;
        for (const o of ws) {
          if (o === w || o.__lv !== w.__lv || o.arc) continue;
          const Bo = wBasis(o);
          const t = dot(sub(P_, o.a), Bo.u);
          if (t <= JTOL || t >= Bo.L - JTOL) continue;
          const off = Math.abs(dot(sub(P_, o.a), Bo.n));
          if (off <= o.th / 2 + JTOL && off < bd && Math.abs(dot(d, Bo.n)) > 0.2) {
            bd = off;
            host = { o, t };
          }
        }
      }
      JN.get(w.id).ends[end] = { P: P_, d, mode, parts, host };
      if (host && mode !== 'none')
        JN.get(host.o.id).tees.push({ id: w.id, x: host.t, th: w.th, side: Math.sign(dot(d, wBasis(host.o).n)) || 1 });
    }
  }
  // X crossings (both walls continuous) — for frame studs and info
  for (let i = 0; i < ws.length; i++)
    for (let j = i + 1; j < ws.length; j++) {
      const a = ws[i],
        b = ws[j];
      if (a.__lv !== b.__lv || a.arc || b.arc) continue;
      const A = wBasis(a),
        Bb = wBasis(b);
      const q = lineX(a.a, A.u, b.a, Bb.u);
      if (!q) continue;
      const ta = dot(sub(q, a.a), A.u),
        tb = dot(sub(q, b.a), Bb.u);
      if (ta > JTOL + b.th / 2 && ta < A.L - JTOL - b.th / 2 && tb > JTOL + a.th / 2 && tb < Bb.L - JTOL - a.th / 2) {
        JN.get(a.id).tees.push({ id: b.id, x: ta, th: b.th, side: 0, x_: true });
        JN.get(b.id).tees.push({ id: a.id, x: tb, th: a.th, side: 0, x_: true });
      }
    }
  return JN;
}
function endCut(w, end, J) {
  const E = J.ends[end];
  const P_ = E.P,
    d = E.d;
  // the faces at the end: parallel to the axis, or the real planes of a wedge wall (wall-taper.js)
  const { fl, fr, dl, dr } = wallEndFaces(w, end, P_, d);
  const perp = { L: fl, R: fr, mid: [], kind: 'free' };
  if (E.mode === 'none') return perp;
  const lim = Math.max(w.th, 150) * 4;
  const ok = (q, fb) => (q && dist(q, fb) < lim ? q : fb);
  const faceCut = (o, sel, kind) => {
    if (o.arc) return perp;
    const Bo = wBasis(o);
    let f = Bo.n;
    if (dot(f, d) * sel < 0) f = mul(f, -1);
    const F = wallFaceLine(o, dot(f, Bo.n) > 0 ? 1 : -1);
    return { L: ok(lineX(fl, dl, F.q, F.dir), fl), R: ok(lineX(fr, dr, F.q, F.dir), fr), mid: [], kind, o: o.id };
  };
  if (!E.parts.length) return E.host ? faceCut(E.host.o, 1, 'T') : perp;
  // three or more walls in one point: the two main walls (the thickest; a straight pair first) join each other as
  // a corner or run straight through, every other wall stops at the face of a main wall across it — instead of
  // mitring all of them around the point (which cut thin walls and thick ones on odd diagonals)
  const nodeEq =
    E.parts.every(p => Math.abs(p.o.th - w.th) < 1) &&
    ![{ d }, ...E.parts].some((x, i, arr) => arr.some((y, j) => j > i && dot(x.d, y.d) < -0.985));
  // equal walls with no straight pair (a «Y», a star): the even mitre around the point below fits best
  if (E.parts.length >= 2 && !nodeEq) {
    const all = [{ o: w, d, end, me: true }, ...E.parts.map(p => ({ o: p.o, d: p.d, end: p.end, part: p }))];
    let best = null;
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const A = all[i],
          B = all[j];
        const straight = dot(A.d, B.d) < -0.985;
        const sc = (A.o.th + B.o.th) * 10 + (straight ? 5 : 0) - Math.min(A.o.id, B.o.id) * 1e-9;
        if (!best || sc > best.sc) best = { A, B, sc, straight };
      }
    const mine = best.A.me ? best.B : best.B.me ? best.A : null;
    if (mine) {
      if (best.straight) return { ...perp, kind: 'line' };
      // a two-wall joint with the partner only
      const E1 = { ...E, parts: [mine.part] };
      return endCut(w, end, { ends: end ? [J.ends[0], E1] : [E1, J.ends[1]] });
    }
    // a minor wall: against the main wall that crosses its direction most
    let host = null,
      hv = 0.2;
    for (const m of [best.A, best.B]) {
      const v = Math.abs(dot(d, wBasis(m.o).n));
      if (v > hv) {
        hv = v;
        host = m.o;
      }
    }
    return host ? faceCut(host, 1, 'T') : perp;
  }
  if (E.parts.length === 1) {
    const p = E.parts[0],
      o = p.o;
    const om = (p.end ? o.jb : o.ja) || 'auto';
    const c = dot(d, p.d);
    if (c < -0.985 || c > 0.985) return { ...perp, kind: 'line' };
    let m = E.mode;
    // a curved wall joins by a mitre (its faces are not planes to butt against)
    if (w.arc || o.arc) m = 'miter';
    if (m === 'auto') {
      if (om === 'butt') m = 'through';
      else if (om === 'through') m = 'butt';
      else if (om === 'none') return perp;
      else if (om === 'miter') m = 'miter';
      else {
        m = Math.abs(w.th - o.th) < 1 ? 'miter' : w.th < o.th ? 'butt' : 'through';
      }
    }
    if (m === 'butt') return faceCut(o, 1, 'Lb');
    if (m === 'through') return faceCut(o, -1, 'Lt');
  }
  const a0 = Math.atan2(d.y, d.x);
  const all = [{ d, me: true }, ...E.parts.map(p => ({ d: p.d, F: wallEndFaces(p.o, p.end, P_, p.d) }))];
  all.forEach(x => {
    x.a = x.me ? 0 : (((Math.atan2(x.d.y, x.d.x) - a0) % TAU) + TAU) % TAU || TAU;
  });
  all.sort((x, y) => x.a - y.a);
  const i = all.findIndex(x => x.me),
    n = all.length,
    nx = all[(i + 1) % n],
    pv = all[(i - 1 + n) % n];
  return {
    L: ok(lineX(fl, dl, nx.F.fr, nx.F.dr), fl),
    R: ok(lineX(fr, dr, pv.F.fl, pv.F.dl), fr),
    mid: [P_],
    kind: E.parts.length === 1 ? 'Lm' : 'M'
  };
}
function wallPolyLocal(w, B) {
  const rect = wallRectLocal(w, B.L);
  const J = joinsAll().get(w.id);
  if (!J || !J.ends[0]) return { lp: rect, cuts: [null, null] };
  const A = arcOf(w);
  const toL = A
    ? p => arcLocal(A, p)
    : p => {
        const r = sub(p, w.a);
        return [dot(r, B.u), dot(r, B.n)];
      };
  const s = endCut(w, 0, J),
    e = endCut(w, 1, J);
  const SA = toL(s.L),
    SB = toL(s.R),
    EA = toL(e.R),
    EB = toL(e.L);
  if (!(SB[0] < EB[0] - 1 && SA[0] < EA[0] - 1)) return { lp: rect, cuts: [s, e] };
  const lp = [SB, EB, ...e.mid.map(toL), EA, SA, ...s.mid.map(toL)];
  if (A) return { lp, cuts: [s, e] };
  const M = wallCornerMods(w, B, J);
  return { lp: M.clips.length ? applyCornerClips(lp, M.clips) : lp, cuts: [s, e], fills: M.fills, fillsW: M.fillsW };
}
/** Half-plane clip of a polygon of [x, y] points: keeps f(p) ≥ 0. */
export function clipHP(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const fa = f(a),
      fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
export const clipX = (p, x0, x1) =>
  clipHP(
    clipHP(p, q => q[0] - x0),
    q => x1 - q[0]
  );
export const clipY = (p, y0, y1) =>
  clipHP(
    clipHP(p, q => q[1] - y0),
    q => y1 - q[1]
  );
function xRangeAt(lp, y) {
  const c = clipY(lp, y - 0.5, y + 0.5);
  if (c.length < 3) return null;
  const xs = c.map(p => p[0]);
  return [Math.min(...xs), Math.max(...xs)];
}
/** The x range of an outline `lp` (wall-local) on the line y: where the line crosses its edges; null — it does not. */
function xLineAt(lp, y) {
  const xs = [];
  for (let i = 0; i < lp.length; i++) {
    const a = lp[i],
      b = lp[(i + 1) % lp.length];
    if (a[1] === b[1] || (a[1] - y) * (b[1] - y) > 0) continue;
    xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
  }
  return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : null;
}
export function prismL(mb, poly, z0, z1, col, dy = 0) {
  if (poly.length < 3 || z1 - z0 < 1e-6) return;
  const C_ = k => (typeof col === 'string' ? col : col[k]);
  let cx = 0,
    cy = 0;
  poly.forEach(p => {
    cx += p[0];
    cy += p[1];
  });
  cx /= poly.length;
  cy = cy / poly.length + dy;
  // caps: fan from the centroid for convex outlines, ear clipping otherwise (rounded inner corners, notches)
  let convex = true;
  for (let i = 0, sg = 0; i < poly.length && convex; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      c = poly[(i + 2) % poly.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-6) continue;
    if (sg && Math.sign(cr) !== sg) convex = false;
    sg = Math.sign(cr);
  }
  if (!convex) {
    const P2 = poly.map(p => [p[0], p[1] + dy]);
    for (const t of triPolyXY(P2)) {
      const [a, b, c] = t.map(i => P2[i]);
      mb.tri3(C_('zp'), [a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]);
      mb.tri3(C_('zn'), [a[0], a[1], z0], [c[0], c[1], z0], [b[0], b[1], z0]);
    }
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const ay = a[1] + dy,
      by = b[1] + dy;
    if (convex) {
      mb.tri3(C_('zp'), [cx, cy, z1], [a[0], ay, z1], [b[0], by, z1]);
      mb.tri3(C_('zn'), [cx, cy, z0], [b[0], by, z0], [a[0], ay, z0]);
    }
    const dx = b[0] - a[0],
      dd = b[1] - a[1],
      Ln = Math.hypot(dx, dd);
    if (Ln < 1e-6) continue;
    const ny = -dx / Ln;
    const k = ny > 0.6 ? 'yp' : ny < -0.6 ? 'yn' : 'xn';
    mb.tri3(C_(k), [a[0], ay, z0], [b[0], by, z0], [b[0], by, z1]);
    mb.tri3(C_(k), [a[0], ay, z0], [b[0], by, z1], [a[0], ay, z1]);
  }
}
export function wallPieces(wi, H) {
  const out = [];
  let x = -1e7;
  for (const op of wi.ops) {
    if (op.s0 > x) out.push({ x0: x, x1: op.s0, z0: 0, z1: H });
    const sl = op.o.sill || 0,
      top = Math.min(H, sl + op.o.h);
    if (sl > 0) out.push({ x0: op.s0, x1: op.s1, z0: 0, z1: Math.min(H, sl) });
    if (top < H) out.push({ x0: op.s0, x1: op.s1, z0: top, z1: H });
    x = Math.max(x, op.s1);
  }
  out.push({ x0: x, x1: 1e7, z0: 0, z1: H });
  return out;
}
export function wallInfo(w, ghost) {
  if (wcVer !== documentState.docVer) rebuildW();
  if (!ghost && wcache.has(w.id)) return wcache.get(w.id);
  const A = arcOf(w);
  const B = wBasis(w);
  if (A) B.L = A.L;
  const L = B.L,
    u = B.u,
    n = B.n;
  const G_ = ghost || w.id == null || w.id < 0 || !joinsAll().has(w.id);
  const pl = G_ ? { lp: wallRectLocal(w, L), cuts: [null, null] } : wallPolyLocal(w, B);
  const lp = pl.lp;
  const xs = lp.map(p => p[0]);
  const e0 = Math.max(0, -Math.min(...xs)),
    e1 = Math.max(0, Math.max(...xs) - L);
  const poly = A ? arcBendPoly(A, lp) : lp.map(([x, y]) => add(add(w.a, mul(u, x)), mul(n, y)));
  // doors, windows and wall-mounted things are not placed on a curved wall
  const ops = (ghost || A ? [] : hosted(w.id))
    .map(o => {
      const t = clamp(o.t, o.w / 2, Math.max(o.w / 2, L - o.w / 2));
      return { o, s0: Math.max(0, t - o.w / 2), s1: Math.min(L, t + o.w / 2) };
    })
    .sort((x, y) => x.s0 - y.s0);
  const r = { L, u, n, e0, e1, poly, lp, cuts: pl.cuts, ops, fills: pl.fills || [], fillsW: pl.fillsW || [], arc: A };
  if (!ghost) wcache.set(w.id, r);
  return r;
}

/* ---------- flipping a wall (the arrows of Revit, the space bar) ---------- */
/**
 * Flips a wall round its location line, as Revit does: the outer side (А) goes to the other side of the line, the
 * line itself stays. The ends swap (a ↔ b), the offset of the line `ro` changes sign so that syncWalls moves the axis
 * by twice the offset and keeps the joints; the finishes of the sides (fa ↔ fb) and the joints of the ends
 * (ja ↔ jb) swap, the finish zones of the faces keep their places in the room; the elements on the wall (doors,
 * windows, openings, niches, wall devices) are told by the hook XT[type].hostFlip and stay where they are in the room.
 * Does not call syncWalls (flipWalls does, once for all).
 * @param {object} w the wall
 */
function flipWall(w) {
  if (!w || w.type !== 'wall' || !w.a || !w.b) return;
  const A = arcOf(w);
  const L = A ? A.L : dist(w.a, w.b);
  const ro = w.ro ?? locOffT(typeOf(w), w.loc || 'c', w.th);
  [w.a, w.b] = [w.b, w.a];
  if (w.arc) w.arc = -w.arc;
  taperSwapEnds(w);
  // the line was at axis + n·ro; with the normal reversed the same line is at −ro: syncWalls moves the axis to it
  w.ro = -ro;
  [w.fa, w.fb] = [w.fb, w.fa];
  const ja = w.ja,
    jb = w.jb;
  if (jb === undefined) delete w.ja;
  else w.ja = jb;
  if (ja === undefined) delete w.jb;
  else w.jb = ja;
  for (const z of w.zones || []) {
    z.side = -(z.side || 1);
    if (z.x0 != null && z.x1 != null) [z.x0, z.x1] = [Math.round(L - z.x1), Math.round(L - z.x0)];
  }
  for (const o of S.ents) {
    if (o.host !== w.id || o === w) continue;
    const X = XT[o.type];
    if (X && X.hostFlip) X.hostFlip(o, w, L);
  }
}
/**
 * Flips the walls of the list (flipWall each) and puts them on their location lines (syncWalls). No undo step:
 * the caller makes it.
 * @param {object[]} ws walls (other elements are skipped)
 * @returns {number} the number of flipped walls
 */
function flipWalls(ws) {
  let n = 0;
  for (const w of ws || [])
    if (w && w.type === 'wall') {
      flipWall(w);
      n++;
    }
  if (n) syncWalls();
  return n;
}

/**
 * Flips the selected walls round their location lines (flipWalls: Revit — the arrows of a selected wall, the space bar
 * with walls selected), one undo step.
 * @param {object[]} [ws] the walls (default: the selected ones)
 * @returns {number} the number of flipped walls
 */
export function flipSelWalls(ws) {
  ws = ws || query('wall', e => S.sel.has(e.id));
  if (!ws.length) return 0;
  pushUndo();
  const n = flipWalls(ws);
  changed();
  log(n === 1 ? 'Стена перевёрнута: наружная сторона на другой стороне линии привязки' : `Перевёрнуто стен: ${n}`);
  return n;
}
/* ---------- keeping the location line when thickness changes ---------- */
export function syncWalls() {
  syncTypeNames();
  const ws = S.ents.filter(e => e.type === 'wall');
  const moves = new Map();
  for (const e of ws) {
    const t = typeOf(e);
    if (t) e.th = computeType(t).total;
    const off = locOffT(t, e.loc || 'c', e.th);
    if (e.ro == null) {
      e.ro = off;
      continue;
    }
    if (Math.abs(off - e.ro) > 0.01) {
      moves.set(e.id, mul(wBasis(e).n, e.ro - off));
      e.ro = off;
    }
  }
  shiftWalls(moves, ws);
}
/**
 * Moves whole walls, the walls joined to them follow: a corner stays a corner (the crossing of the axes), a wall that ends on a moved one is
 * drawn or cut to its new line. The openings go with their walls (they keep the place along the wall).
 * @param {Map<number, {x:number,y:number}>} moves id of the wall → the vector, mm
 * @param {object[]} [ws] the walls of the level
 */
export function shiftWalls(moves, ws = S.ents.filter(e => e.type === 'wall')) {
  if (!moves.size) return;
  // remember joints before moving
  const ends = [];
  for (const w of ws) for (const k of ['a', 'b']) ends.push({ w, k, p: w[k] });
  const pairs = [],
    tees = [];
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++)
      if (ends[i].w !== ends[j].w && dist(ends[i].p, ends[j].p) <= JTOL) pairs.push([ends[i], ends[j]]);
  for (const E of ends) {
    if (pairs.some(p => p[0] === E || p[1] === E)) continue;
    for (const o of ws) {
      if (o === E.w) continue;
      const Bo = wBasis(o);
      const t = dot(sub(E.p, o.a), Bo.u);
      if (t > JTOL && t < Bo.L - JTOL && Math.abs(dot(sub(E.p, o.a), Bo.n)) <= JTOL) {
        tees.push({ E, o });
        break;
      }
    }
  }
  for (const [id, v] of moves) {
    const e = byId(id) || ws.find(x => x.id === id);
    e.a = add(e.a, v);
    e.b = add(e.b, v);
  }
  for (const [A, Bq] of pairs) {
    if (!moves.has(A.w.id) && !moves.has(Bq.w.id)) continue;
    const ua = wBasis(A.w).u,
      ub = wBasis(Bq.w).u;
    const q = lineX(A.w.a, ua, Bq.w.a, ub);
    if (q && dist(q, A.w[A.k]) < 5000) {
      A.w[A.k] = q;
      Bq.w[Bq.k] = q;
    } else {
      const m = mid(A.w[A.k], Bq.w[Bq.k]);
      A.w[A.k] = m;
      Bq.w[Bq.k] = m;
    }
  }
  for (const { E, o } of tees) {
    if (!moves.has(o.id) && !moves.has(E.w.id)) continue;
    const q = lineX(E.w.a, wBasis(E.w).u, o.a, wBasis(o).u);
    if (q && dist(q, E.w[E.k]) < 5000) E.w[E.k] = q;
  }
}

/* ---------- door reinforcement ---------- */
export function doorMass(d) {
  if (d.mass > 0) return d.mass;
  return Math.round(Math.max(0.5, ((d.w - 80) * (d.h - 40)) / 1e6) * 14);
}
function rfOf(d, t) {
  return (d && d.rf) || (t && t.dr) || 'wood';
}

/* ---------- GKL wall: frame from the joined outline, junction studs, door reinforcement ---------- */
/* ---------- openings & niches really cut the wall build-up ---------- */
// rectangle minus holes → list of rectangles (wall-local x/z)
export function rectSub(r, holes) {
  let out = [r];
  for (const h of holes) {
    const nx = [];
    for (const p of out) {
      if (h.x1 <= p.x0 + 0.5 || h.x0 >= p.x1 - 0.5 || h.z1 <= p.z0 + 0.5 || h.z0 >= p.z1 - 0.5) {
        nx.push(p);
        continue;
      }
      if (h.x0 > p.x0) nx.push({ ...p, x1: h.x0 });
      if (h.x1 < p.x1) nx.push({ ...p, x0: h.x1 });
      const xa = Math.max(p.x0, h.x0),
        xb = Math.min(p.x1, h.x1);
      if (h.z0 > p.z0) nx.push({ ...p, x0: xa, x1: xb, z1: h.z0 });
      if (h.z1 < p.z1) nx.push({ ...p, x0: xa, x1: xb, z0: h.z1 });
    }
    out = nx.filter(q => q.x1 - q.x0 > 1 && q.z1 - q.z0 > 1);
  }
  return out;
}
// embedded objects that need a niche in a wall: flush panel, concealed bodies of mixers / shower sets
function wallOpeningNiches(w) {
  const wi = wallInfo(w),
    out = [];
  for (const z of w.zones || []) {
    const C = zoneCalc(w, z);
    if (C.flush && C.R > 0)
      for (const r of zoneRects(w, z))
        out.push({
          x0: r.x0,
          x1: r.x1,
          z0: r.z0,
          z1: r.z1,
          side: z.side,
          depth: C.R,
          raw: C.R,
          noFrame: true,
          n: 'Ниша под панель вровень',
          id: w.id,
          zone: true
        });
  }
  const on = e => {
    if (e.host != null) return e.host === w.id;
    const q = segPt(w.a, w.b, e.p);
    return dist(q, e.p) <= w.th / 2 + 40;
  };
  const add_ = (e, cx, hw, z0, z1, depth, n, faceSign) => {
    const t = dot(sub(cx, w.a), wi.u),
      sv = dot(sub(e.p, w.a), wi.n);
    const side = Math.abs(sv) > w.th * 0.2 ? Math.sign(sv) : faceSign || 1;
    out.push({ x0: t - hw, x1: t + hw, z0, z1, side, depth: Math.min(depth, w.th), raw: depth, n, id: e.id });
  };
  for (const e of S.ents) {
    // an element with its own niches in the wall (XT.<type>.wallNiches: a recessed profile)
    const XN = XT[e.type] && XT[e.type].wallNiches;
    if (XN) {
      try {
        out.push(...XN(e, w));
      } catch (err) {
        console.error(err);
      }
      continue;
    }
    if (!((e.type === 'dev' && e.kind === 'panel') || e.type === 'fix') || !e.p || !on(e)) continue;
    if (e.type === 'dev' && e.kind === 'panel') {
      let L;
      try {
        L = panelDims(e);
      } catch (err) {
        continue;
      }
      if (!L.fl) continue;
      // the niche by the drawing of the enclosure: the one of masonry or of a frame wall
      const N = L.niche,
        z0 = (e.z || 1700) - N.H / 2;
      add_(e, e.p, N.W / 2, z0, z0 + N.H, N.D, 'Ниша под встраиваемый щит', Math.sign(dot(devF(e), wi.n)) || 1);
    } else if (e.type === 'fix') {
      const fz = e.z || 0,
        fs = Math.sign(dot(devF(e), wi.n)) || 1;
      const c = e.cfg || {};
      if (e.kind === 'shsys') {
        const g = shsGeo(e);
        if (g.conc)
          add_(
            e,
            e.p,
            g.bx.hw,
            fz + g.z + g.bx.lo,
            fz + g.z + g.bx.hi,
            g.bx.depth - g.ft,
            'Ниша под Rapido SmartBox',
            fs
          );
      } else if (e.kind === 'vtrap') {
        const V = vtOf(e);
        if (V.mount === 'in')
          add_(
            e,
            e.p,
            V.niche.hw,
            fz + c.z + V.niche.z0,
            fz + c.z + V.niche.z1,
            V.niche.d,
            'Ниша под встраиваемый сифон Viega',
            fs
          );
        if (V.mount === 'in' && V.niche.skip > 0) {
          // the closing layer is the wall itself (flush with the face): the niche is behind it, the layer has a hole for the sleeve only
          out[out.length - 1].skip = V.niche.skip;
          add_(e, e.p, V.hole, fz + c.z - V.hole, fz + c.z + V.hole, V.niche.skip, 'Отверстие под гильзу', fs);
          out[out.length - 1].noFrame = true;
        }
      } else if (e.kind === 'hyg') {
        const g = hygGeo(e);
        if (g.V.type === 'concealed')
          add_(e, e.p, 70, fz + g.z - 70, fz + g.z + 70, 90, 'Ниша под скрытую часть смесителя', fs);
      } else if (e.kind === 'mixer') {
        const { M } = mixerGeo(e);
        if (M.mount === 'wall')
          add_(e, e.p, 90, fz + c.z - 70, fz + c.z + 70, 90, 'Ниша под скрытую часть смесителя', fs);
      } else if (e.kind === 'sink' && c.mixModel) {
        const { M } = mixerGeo(e, { model: c.mixModel });
        const wz = c.h + (+c.mixZ || 250);
        if (M.mount === 'wall')
          add_(e, e.p, 90, fz + wz - 70, fz + wz + 70, 90, 'Ниша под скрытую часть смесителя', fs);
      } else if (e.kind === 'mixhid')
        add_(
          e,
          e.p,
          90,
          fz + (c.z || 1100) - 110,
          fz + (c.z || 1100) + 110,
          90,
          'Ниша под скрытую часть смесителя',
          fs
        );
      else if (e.kind === 'wcinst') {
        const g = instGeo(e);
        if (g.mode !== 'in') continue;
        const t = dot(sub(e.p, w.a), wi.u),
          M = g.M;
        const hw = M.W / 2 + (g.reinf ? g.ps + 40 : 15);
        out.push({
          x0: t - hw,
          x1: t + hw,
          z0: 0,
          z1: g.reinf ? w.h : fz + M.H,
          side: g.wside,
          depth: Math.min(g.faceTh + M.D, w.th),
          raw: g.faceTh + M.D,
          skip: g.faceTh,
          n: 'Ниша под инсталляцию',
          id: e.id
        });
        const hole = (cx, cz, hx, hz) =>
          out.push({
            x0: t + cx - hx,
            x1: t + cx + hx,
            z0: fz + cz - hz,
            z1: fz + cz + hz,
            side: g.wside,
            depth: g.faceTh,
            raw: g.faceTh,
            noFrame: true,
            n: 'Отверстие в обшивке',
            id: e.id
          });
        hole(0, M.plate.z, M.plate.w / 2 + 10, M.plate.h / 2 + 10);
        if (g.P) {
          hole(0, g.drainZ, 60, 60);
          hole(0, g.flushZ, 35, 35);
          for (const k of [-1, 1]) hole((k * g.bolt) / 2, g.boltZ, 12, 12);
        }
      }
    }
  }
  return out;
}
// holes in a layer band [y0,y1] (wall-local y; side +1 = the +n face)
export function nicheBands(w, nich, y0, y1) {
  const h = w.th / 2,
    cuts = [y0, y1];
  for (const n of nich) {
    const sk = n.skip || 0;
    for (const v of [n.side > 0 ? h - n.depth : -h + sk, n.side > 0 ? h - sk : -h + n.depth])
      if (v > y0 + 0.3 && v < y1 - 0.3) cuts.push(v);
  }
  cuts.sort((a, b) => a - b);
  const out = [];
  for (let k = 0; k + 1 < cuts.length; k++) if (cuts[k + 1] - cuts[k] > 0.2) out.push([cuts[k], cuts[k + 1]]);
  return out;
}
export function nicheHoles(w, nich, y0, y1) {
  const h = w.th / 2;
  return nich.filter(n => {
    const sk = n.skip || 0;
    const a = n.side > 0 ? h - n.depth : -h + sk,
      b = n.side > 0 ? h - sk : -h + n.depth;
    return Math.min(b, y1) - Math.max(a, y0) > 0.5;
  });
}
/** Flange of a stud, mm: two studs nearer than that overlap. */
const STUD_FL = 50;
/** What is known of a stud fitted to a pipe (frame-bodies.js fitStuds): `mv` — its designed place, `add` — it is an added one, `by` — what it gives way to (the words). */
const fitted = c => (c.mv != null ? { mv: c.mv, by: c.by } : c.add ? { add: true, by: c.by } : {});
/**
 * The frame of a framed wall, its sheet layout and its stock: the studs and the tracks (wall-local x along the axis, z from the bottom), the
 * boards of the sides, the brackets, the reinforcement of the openings, the bars. The studs are fitted to the pipes in the wall
 * (frame-bodies.js): `fit` — { moved, added, clash }, `pholes` — the holes of the pipes in the webs. Kept for the document version.
 * @param {object} w wall
 * @returns {object|null} null — not a framed wall
 */
export function gklWall(w) {
  if (!isFramedType(typeOf(w))) return null;
  if (gklSheetsState.gkVer !== documentState.docVer) {
    gklSheetsState.gkCache = new Map();
    gklSheetsState.gkVer = documentState.docVer;
  }
  if (gklSheetsState.gkCache.has(w.id)) return gklSheetsState.gkCache.get(w.id);
  const r = gklLayout(w, +w.gko || 0);
  gklSheetsState.gkCache.set(w.id, r);
  return r;
}
/**
 * The frame of gklWall with the layout (the ordinary studs and the sheets together) moved along the wall; nothing is kept: the search of a
 * shift that suits the pipes (frame-shift.js) tries many. The end studs, the studs at the openings and at the joints of walls stay.
 * @param {object} w framed wall
 * @param {number} shift mm along the axis of the wall (`w.gko` of the wall itself)
 * @returns {object} see gklWall
 */
export function gklLayout(w, shift) {
  const t = typeOf(w);
  const ct = computeType(t),
    wi = wallInfo(w);
  // Knauf system data, or for a custom type: the number of frames
  const s = t.kind === 'custom' ? { fr: ct.info.frames || 1, custom: true } : KN[t.sys];
  const L = wi.L,
    Hh = w.h,
    prof = ct.info.prof,
    step = ct.info.step || 600;
  const fr = s.fr || 1;
  const ops = wi.ops.map(o => ({
    x0: o.s0,
    x1: o.s1,
    z0: o.o.sill || 0,
    z1: Math.min(Hh, (o.o.sill || 0) + o.o.h),
    door: o.o.type === 'door',
    id: o.o.id,
    d: o.o
  }));
  const nich = wallNiches(w);
  const fops = [
    ...ops,
    ...nich.filter(n => !n.noFrame).map(n => ({ x0: n.x0, x1: n.x1, z0: n.z0, z1: n.z1, door: false, niche: true }))
  ];
  let y = w.th / 2;
  const sec = ct.layers.map(l => {
    const r = { ...l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const cav = sec.filter(l => l.frame);
  const gk = sec.filter(l => l.cls === 'gkl');
  let fx0 = 0,
    fx1 = L;
  // a wedge wall (wall-taper.js): the layers are looked up by their real planes
  const TW = wallTaper(w);
  const xrAt = TW
    ? y_ => {
        const c_ = wallBand(w, wi.lp, y_ - 0.5, y_ + 0.5);
        if (c_.length < 3) return null;
        const xs = c_.map(p => p[0]);
        return [Math.min(...xs), Math.max(...xs)];
      }
    : y_ => xRangeAt(wi.lp, y_);
  if (cav.length) {
    const r0 = xrAt(cav[0].y1 - 1),
      r1 = xrAt(cav[cav.length - 1].y0 + 1);
    if (r0 && r1) {
      fx0 = Math.max(r0[0], r1[0]);
      fx1 = Math.min(r0[1], r1[1]);
    }
  }
  const J = joinsAll().get(w.id);
  // rounded outer corners: the straight frame stops at the tangent points, the bent part follows the arc
  const corners = cav.map(c => ({ c, fr: wallCornerFrame(w, { u: wi.u, n: wi.n }, J, (c.y0 + c.y1) / 2) }));
  for (const { fr: cf } of corners)
    for (const k of cf) {
      if (k.end === 0) fx0 = Math.max(fx0, k.xT);
      else fx1 = Math.min(fx1, k.xT);
    }
  // a composite wall «основа + нарост» (wall-buildup.js): the contour of the build-up is closed at the openings and at
  // the free ends by a reveal board `rv` thick — the jamb studs and the lintels step back by it
  const BU = t.kind === 'custom' && ct.info.comp && !wi.arc ? buildupSides(w, sec) : null;
  const rv = BU ? BU.tb : 0;
  // a levelling build-up (ws3): the frame stands only where the build-up is as thick as its boards and its profile;
  // the rest of the wall is plaster of a changing thickness — the frame ends at the border, flush with the plaster
  const lev = BU ? levelZones(w) : [];
  const zCut = [false, false];
  const levSides = new Set(lev.map(z => z.side));
  for (const sd of levSides) {
    // the frame of a side: its part on hangers and its part that works as a partition (ws4) — one frame along the wall
    const fz = lev.filter(z => z.side === sd && z.kind === 'frame');
    if (!fz.length) continue;
    const za = Math.min(...fz.map(z => z.x0)),
      zb = Math.max(...fz.map(z => z.x1));
    if (za > fx0) {
      fx0 = za;
      zCut[0] = true;
    }
    if (zb < fx1) {
      fx1 = zb;
      zCut[1] = true;
    }
  }
  for (const sd of levSides) if (!lev.some(z => z.side === sd && z.kind === 'frame')) fx1 = fx0; // plaster all along: no frame at all
  if (BU && TW)
    for (const bs of BU.sides) {
      const ts = TW.sides.find(q => q.side === bs.side);
      if (ts) bs.lev = ts;
    }
  // the corner of two composite walls (ws3): where two build-ups meet on a mitre, the boards of one wall run through
  // to the face of the corner and the boards of the other butt against them (the wall with the lower id runs
  // through); the end stud of each wall at the corner is its corner stud
  const bcorn = [];
  if (BU && J)
    for (const k of [0, 1]) {
      const E = J.ends[k],
        cut = wi.cuts && wi.cuts[k];
      if (!E || E.mode === 'none' || E.parts.length !== 1 || !cut || cut.kind !== 'Lm') continue;
      const pt = E.parts[0],
        o = pt.o;
      const bo = o.arc ? null : buildupOf(typeOf(o));
      if (!bo) continue;
      const no = wBasis(o).n;
      for (const bs of BU.sides) {
        const convex = dot(mul(wi.n, bs.side), pt.d) < 0;
        const sp = [1, -1].find(q => dot(mul(no, q), E.d) < 0 === convex);
        if (!(sp > 0 ? bo.a : bo.b)) continue;
        bcorn.push({ end: k, side: bs.side, role: w.id < o.id ? 'through' : 'butt', with: o.id, convex });
      }
    }
  const freeEnds = [];
  if (BU)
    for (const k of [0, 1]) {
      if (zCut[k]) continue;
      const E = J && J.ends[k];
      if (E && E.mode !== 'none' && (E.parts.length || E.host)) continue;
      if (k === 0) freeEnds.push({ x: (fx0 += rv), dir: 1 });
      else freeEnds.push({ x: (fx1 -= rv), dir: -1 });
    }
  const pops = BU ? buildupPasses(w, wi) : [];
  const hasFrame = (t.kind === 'custom' ? cav.length > 0 : t.sys !== 'С631') && fx1 - fx0 > 60;
  // a build-up whose gap to the base is larger than BUILDUP_FREE_GAP (ws4, rule of the owner): the frame is not fixed
  // to the base there — it works as a partition (stud and track profiles, held by the floor, the ceiling and the
  // adjoining walls). The parts of the frame where that is so, per side; a ceiling profile (ПП 60/27) cannot stand
  // without hangers — the part is built of the stud profile picked by the height of the wall (`sw`, buildupStud)
  const free = [];
  if (BU && hasFrame)
    for (const bs of BU.sides) {
      const c = bs.c;
      const ya = bs.side > 0 ? c.y0 : c.y1;
      const gapAt = x => (bs.lev ? Math.abs(bs.lev.yBaseN(x) - ya) : bs.gap);
      const rng = bs.lev
        ? lev.filter(z => z.side === bs.side && z.kind === 'frame' && z.free).map(z => [z.x0, z.x1])
        : c.free
          ? [[fx0, fx1]]
          : [];
      for (const [a, b] of rng) {
        const x0 = Math.max(a, fx0),
          x1 = Math.min(b, fx1);
        if (x1 - x0 < 1) continue;
        const g0 = Math.min(gapAt(x0), gapAt(x1)),
          g1 = Math.max(gapAt(x0), gapAt(x1));
        const nb = sec.filter(l => l.cls === 'gkl' && (bs.side > 0 ? l.y0 >= c.y1 - 0.01 : l.y1 <= c.y0 + 0.01)).length;
        const q = c.prof && c.prof.kind === 'furring' ? buildupStud(Hh, c.step || step, nb, bs.depth + g0) : null;
        const d = q ? q.p.depth : bs.depth;
        free.push({
          side: bs.side,
          c,
          x0,
          x1,
          whole: x0 <= fx0 + 1 && x1 >= fx1 - 1,
          gap0: g0,
          gap1: g1,
          // the cavity of the frame of this part: from the back of the boards towards the base
          y0: bs.side > 0 ? bs.yBd - d : bs.yBd,
          y1: bs.side > 0 ? bs.yBd : bs.yBd + d,
          sw: q ? { id: q.id, p: q.p, maxH: q.maxH, ok: q.ok, from: c.prof } : null,
          // the height a free frame of this profile holds (the limit of the framed partitions); null — not known
          maxH: q ? q.maxH : frameMaxH(c.prof, c.step || step, nb, 1),
          studName: q ? q.p.n.split(' + ')[0] : null,
          trackName: q ? q.p.track : null,
          ps: [],
          pn: []
        });
      }
    }
  const swz = free.filter(z => z.sw);
  /** the parts built of another profile (`sw`) that hold the place x along the wall */
  const swAt = x => swz.filter(z => x >= z.x0 - 0.5 && x <= z.x1 + 0.5);
  const cavS = cav;
  const Ls = sheetLen(Hh);
  const sides = [];
  for (const sd of [1, -1]) {
    const ls = gk.filter(l =>
      sd > 0 ? l.y0 >= (cavS[0] ? cavS[0].y1 - 0.01 : 0) : l.y1 <= (cavS.length ? cavS[cavS.length - 1].y0 + 0.01 : 0)
    );
    if (!ls.length) continue;
    const ordered = sd > 0 ? ls.slice().reverse() : ls.slice();
    const layers = ordered.map((l, k) => {
      const r = (xrAt((l.y0 + l.y1) / 2) || [0, L]).slice();
      // a levelling build-up: the sheets stop where the frame does (plaster goes on)
      for (const z of lev)
        if (z.side === sd && z.kind === 'plaster') {
          if (z.x0 < 1) r[0] = Math.max(r[0], z.x1);
          else r[1] = Math.min(r[1], z.x0);
        }
      if (r[1] < r[0]) r[1] = r[0];
      // the corner of two build-ups: the through boards reach the face of the corner, the others stop at their back
      let rect = !!TW;
      for (const bc of bcorn) {
        if (bc.side !== sd) continue;
        const ra = TW ? xrAt(l.y1 - 0.05) : xLineAt(wi.lp, l.y1 - 0.001),
          rb = TW ? xrAt(l.y0 + 0.05) : xLineAt(wi.lp, l.y0 + 0.001);
        if (!ra || !rb) continue;
        const far = bc.role === 'through';
        if (bc.end) r[1] = far ? Math.max(ra[1], rb[1]) : Math.min(ra[1], rb[1]);
        else r[0] = far ? Math.min(ra[0], rb[0]) : Math.max(ra[0], rb[0]);
        rect = true;
      }
      // the sheets on the rounded side stop at the tangent point (the radius is closed by segment strips)
      for (const A of cornerArcs(w, J))
        if (Math.sign(dot(A.no, wi.n)) === sd || A.seg) {
          const xT = dot(sub(A.T1, w.a), wi.u);
          if (A.end === 0) r[0] = Math.max(r[0], xT);
          else r[1] = Math.min(r[1], xT);
        }
      const sx0 = r[0],
        Wd = r[1] - r[0];
      if (Wd < 1)
        return {
          k,
          sheet: l.sheet,
          y0: l.y0,
          y1: l.y1,
          off: 0,
          sx0,
          sx1: r[1],
          badJoints: 0,
          pieces: [],
          count: 0,
          area: 0
        };
      // over an arch the sheet is cut from a whole piece: for the layout the opening ends at the springing line
      const opsA = ops.map(o => (isArched(o.d) ? { ...o, z1: Math.max(o.z0 + 1, o.z1 - archOf(o.d).rise) } : o));
      const ops2 = [...opsA, ...nicheHoles(w, nich, l.y0, l.y1)].map(o => ({ ...o, x0: o.x0 - sx0, x1: o.x1 - sx0 }));
      const base = (sd > 0 ? 0 : SH_W / 2) + (k % 2 ? SH_W / 2 : 0);
      const co = chooseOff(Wd, ops2, base);
      if (shift) {
        // the row goes with the studs: the first sheet is cut by as much more or less
        co.off = (((co.off - shift) % SH_W) + SH_W) % SH_W;
        co.bad = jointsAtOps(Wd, ops2, co.off);
      }
      const pieces = surfPieces(Wd, Hh, ops2, co.off, Ls, k + (sd > 0 ? 0 : 1)).map(p => ({
        ...p,
        x0: p.x0 + sx0,
        x1: p.x1 + sx0
      }));
      return {
        k,
        sheet: l.sheet,
        y0: l.y0,
        y1: l.y1,
        off: co.off,
        sx0,
        sx1: r[1],
        rect,
        badJoints: co.bad,
        pieces,
        count: packSheets(pieces, Ls),
        area: pieces.reduce((a, p) => a + p.w * p.h, 0) / 1e6
      };
    });
    sides.push({ side: sd, layers });
  }
  /** the cavities of the frame at the place x along the wall: [y0, y1] each (a part of a build-up built of another profile has its own) */
  const bandsAt = x =>
    cav.map(c => {
      const z = swz.find(q => q.c === c && x >= q.x0 - 0.5 && x <= q.x1 + 0.5);
      return z ? [z.y0, z.y1] : [c.y0, c.y1];
    });
  // the studs fitted to the pipes (frame-bodies.js): moved, added, and what the program cannot solve itself
  let fit = null,
    pholes = [];
  const studs = [],
    tracks = [],
    bent = [],
    arcs = [],
    brackets = [],
    brkInfo = [];
  let bentL = 0,
    arcL = 0;
  const tees = J ? J.tees : [];
  const PRI = { door: 5, op: 4, join: 3, end: 2, reg: 1 };
  if (hasFrame) {
    const cand = [];
    cand.push({ x: fx0, k: 'end', dir: 1 }, { x: fx1, k: 'end', dir: -1 });
    const first = ((shift % step) + step) % step;
    // the first ordinary stud inside the end one: one more in the wide bay after it, the pitch is not over the design one
    if (first > 0 && first < STUD_FL) cand.push({ x: fx0 + first + step / 2, k: 'reg', dir: 1 });
    let last = fx0;
    for (let x = fx0 + (first >= STUD_FL ? first : first + step); x < fx1 - 50; x += step)
      cand.push({ x: (last = x), k: 'reg', dir: 1 });
    // the same at the far end: a shifted row may leave the last bay over the pitch
    if (shift && fx1 - last > step + 0.5) cand.push({ x: last + step / 2, k: 'reg', dir: 1 });
    for (const o of fops) {
      const r_ = o.niche ? 0 : rv;
      cand.push(
        { x: o.x0 - r_, k: o.door ? 'door' : 'op', dir: -1, o },
        { x: o.x1 + r_, k: o.door ? 'door' : 'op', dir: 1, o }
      );
    }
    for (const tj of tees) {
      const xc = clamp(tj.x - 25, fx0 + 55, fx1 - 105);
      cand.push({ x: xc, k: 'join', dir: 1, tj });
    }
    cand.sort((a, b) => a.x - b.x);
    const xs = [];
    for (const c of cand) {
      const near = xs.find(q => Math.abs(q.x - c.x) < 45);
      if (!near) {
        xs.push(c);
        continue;
      }
      if (PRI[c.k] > PRI[near.k]) {
        Object.assign(near, c);
      }
    }
    // where the profile of the frame changes (hangers ↔ as a partition): each of the two frames ends with its own stud
    for (const z of swz)
      for (const xb of [z.x0, z.x1]) {
        if (xb < fx0 + 60 || xb > fx1 - 60) continue;
        if (xs.some(q => Math.abs(q.x - xb) < 45 && PRI[q.k] > PRI.end)) continue; // a jamb / a joint stands there
        for (let i = xs.length - 1; i >= 0; i--) if (Math.abs(xs[i].x - xb) < 45) xs.splice(i, 1);
        xs.push({ x: xb, k: 'end', dir: -1, zb: true }, { x: xb, k: 'end', dir: 1, zb: true });
      }
    if (!wi.arc && !TW)
      fit = fitStuds(w, xs, {
        step,
        fx0,
        fx1,
        Hh,
        L,
        sec,
        sides,
        bands: bandsAt,
        ops: fops,
        rf: c => rfOf(c.o.d, t),
        trims: BU ? BUILDUP_PASS_MORE : 0
      });
    // a duct or a flush panel wider than the bay: a framed opening, the ordinary studs are cut there as at the passes of a build-up
    if (fit) pops.push(...fit.wide);
    for (const c of xs) {
      const o = fops.find(o => c.x > o.x0 + 20 && c.x < o.x1 - 20);
      const rf = c.k === 'door' ? rfOf(c.o.d, t) : null;
      // a pass of a route (a duct, a pipe) in the way of the stud: the stud is cut, trimmers close the frame (below)
      const xa = Math.min(c.x, c.x + 50 * c.dir),
        xb = Math.max(c.x, c.x + 50 * c.dir);
      const hit = o ? [] : pops.filter(q => xa < q.x1 && xb > q.x0 && (!q.wide || c.k === 'reg'));
      if (hit.length) {
        for (const q of hit) q.cut = true;
        for (const g of rectSub(
          { x0: 0, x1: 2, z0: 0, z1: Hh },
          hit.map(q => ({ x0: -1, x1: 3, z0: q.z0, z1: q.z1 }))
        ))
          if (g.z1 - g.z0 > 50)
            studs.push({ x: Math.round(c.x), z0: g.z0, z1: g.z1, kind: 'short', dir: c.dir, ...fitted(c) });
      } else if (!o)
        studs.push({
          x: Math.round(c.x),
          z0: 0,
          z1: Hh,
          kind: c.k,
          dir: c.dir,
          rf,
          door: c.k === 'door' ? c.o.id : null,
          ...(c.zb ? { zb: true } : {}),
          ...fitted(c)
        });
      else {
        const r_ = o.niche ? 0 : rv;
        if (o.z0 > 50)
          studs.push({ x: Math.round(c.x), z0: 0, z1: o.z0 - r_, kind: 'short', dir: c.dir, ...fitted(c) });
        if (o.z1 < Hh - 50)
          studs.push({ x: Math.round(c.x), z0: o.z1 + r_, z1: Hh, kind: 'short', dir: c.dir, ...fitted(c) });
      }
    }
    let segs = [[fx0, fx1]];
    for (const o of ops.filter(o => o.z0 < 1))
      segs = segs.flatMap(([a, b]) =>
        o.x1 <= a || o.x0 >= b
          ? [[a, b]]
          : [
              [a, o.x0 - rv],
              [o.x1 + rv, b]
            ].filter(([p, q]) => q - p > 1)
      );
    segs.forEach(([a, b]) => tracks.push({ x0: a, x1: b, z: 0, kind: 'bot' }));
    tracks.push({ x0: fx0, x1: fx1, z: Hh, kind: 'top' });
    for (const o of fops) {
      const r_ = o.niche ? 0 : rv;
      if (o.z1 < Hh - 1) tracks.push({ x0: o.x0 - r_, x1: o.x1 + r_, z: o.z1 + r_, kind: 'lint' });
      // the sill track of a build-up opens downwards (the short studs stand in it; its flanges would pierce the reveal)
      if (o.z0 > 1) tracks.push({ x0: o.x0 - r_, x1: o.x1 + r_, z: o.z0 - r_, kind: 'lint', up: !BU });
    }
    // trimmers of the passes that cut a stud: from the whole stud on the left to the one on the right, above and below
    for (const q of pops) {
      if (!q.cut) continue;
      const whole = studs.filter(st => st.z0 <= q.z0 && st.z1 >= q.z1);
      const xl = Math.max(fx0, ...whole.filter(st => st.x <= q.x0).map(st => st.x)),
        xr = Math.min(fx1, ...whole.filter(st => st.x >= q.x1).map(st => st.x));
      if (q.z1 < Hh - 1) tracks.push({ x0: xl, x1: xr, z: q.z1, kind: 'trim', up: true });
      if (q.z0 > 1) tracks.push({ x0: xl, x1: xr, z: q.z0, kind: 'trim', up: false });
    }
    for (const k of new Set(bcorn.map(q => q.end))) {
      const x = k ? fx1 : fx0;
      const st = studs.find(q => q.kind === 'end' && Math.abs(q.x - Math.round(x)) <= 1 && q.z0 === 0);
      if (st) st.corner = true;
    }
    // a levelling build-up: nothing of the frame stands in the part that is plaster
    if (lev.length) {
      for (let i = studs.length - 1; i >= 0; i--) if (studs[i].x < fx0 - 1 || studs[i].x > fx1 + 1) studs.splice(i, 1);
      for (let i = tracks.length - 1; i >= 0; i--) {
        const tr = tracks[i];
        tr.x0 = Math.max(tr.x0, fx0);
        tr.x1 = Math.min(tr.x1, fx1);
        if (tr.x1 - tr.x0 < 1) tracks.splice(i, 1);
      }
    }
    // the tracks of the floor and of the ceiling are cut where the profile of the frame changes
    for (const z of swz)
      for (const xb of [z.x0, z.x1])
        for (const tr of tracks.slice()) {
          if ((tr.kind !== 'bot' && tr.kind !== 'top') || xb < tr.x0 + 1 || xb > tr.x1 - 1) continue;
          tracks.push({ ...tr, x0: xb });
          tr.x1 = xb;
        }
    // brackets / direct hangers from the studs to the base wall (linings, «наросты» with a gap to the wall)
    for (const c of cav) {
      // a composite wall: the brackets go to the face of its own base (masonry), on either side of it
      const bs = BU && BU.sides.find(x => x.c === c);
      // a levelling build-up of a type whose gap is «as a partition»: hangers stand where the gap gets small (brkHang)
      const cbrk = bs && bs.lev ? c.brkHang || c.brk : c.brk;
      if (!cbrk || cbrk === 'none') continue;
      const i = sec.indexOf(c);
      const boardsUp = sec.slice(0, i).some(l => l.cls === 'gkl'),
        boardsDn = sec.slice(i + 1).some(l => l.cls === 'gkl');
      if (!bs && boardsUp && boardsDn) continue; // a partition: nothing to fix to
      const dn = bs ? bs.side > 0 : !boardsDn; // base wall on the −y side
      const ya = dn ? c.y0 : c.y1,
        yb = bs ? bs.yBase : dn ? -w.th / 2 : w.th / 2;
      const gap = Math.abs(yb - ya);
      const K = BRK[cbrk] || BRK.direct;
      let k = 0;
      // a levelling build-up: the bracket of every fixing point is picked by the gap at that point (buildupBrk)
      const lv = bs && bs.lev;
      const byKind = new Map();
      for (const st of studs.slice().sort((a, b) => a.x - b.x)) {
        if (st.z0 > 10 || st.z1 < Hh - 10) continue;
        if (k++ % (c.bn || 1)) continue;
        const bx = st.x + st.dir * 25;
        let kind = cbrk,
          ybx = yb;
        if (lv) {
          ybx = lv.yBaseN(bx);
          const g = Math.abs(ybx - ya);
          if (buildupFree(g)) continue; // the frame works as a partition here: nothing ties it to the base
          if (cbrk !== 'vibro') kind = buildupBrk(g);
          if (kind === 'none') continue; // the profile lies on the base: nothing to hang
          const q = byKind.get(kind) || { n: 0, gap: 0, gmin: Infinity };
          q.gap = Math.max(q.gap, g);
          q.gmin = Math.min(q.gmin, g);
          byKind.set(kind, q);
        }
        for (let z = Math.min(600, (c.bz || 1000) / 2); z < Hh - 150; z += c.bz || 1000) {
          brackets.push({ x: bx, z, ya, yb: ybx, kind, c });
          if (lv) byKind.get(kind).n++;
        }
      }
      if (lv)
        for (const [kind, q] of byKind)
          brkInfo.push({
            kind,
            n: (BRK[kind] || K).n,
            gap: q.gap,
            gapMin: q.gmin,
            count: q.n,
            maxGap: (BRK[kind] || K).maxGap,
            side: dn ? -1 : 1,
            lev: true
          });
      else brkInfo.push({ kind: cbrk, n: K.n, gap, maxGap: K.maxGap, side: dn ? -1 : 1 });
    }
    if (fit && fit.along.length) pholes = studHoles(w.id, fit, studs, bandsAt);
    // shaped openings: bent ПН along the outline + short studs to the lintel / sill track
    for (const o of ops) {
      const F = o.d && opFrame(o.d);
      if (!F) continue;
      const xc = (o.x0 + o.x1) / 2;
      for (const r of F.runs) bent.push({ pts: r.map(([x, z]) => [x + xc, z]), op: o.id });
      for (const c of F.cripples)
        studs.push({
          x: Math.round(xc + c.x - 25),
          z0: Math.round(c.z0),
          z1: Math.round(c.z1),
          kind: 'cripple',
          dir: 1
        });
      bentL += F.L;
    }
    // rounded corners: bent ПН top and bottom along the arc, studs along the arc (pitch ≤ 300 mm)
    const toL = q => [dot(sub(q, w.a), wi.u), dot(sub(q, w.a), wi.n)];
    for (const { c, fr: cf } of corners)
      for (const k of cf) {
        if (!k.own) continue;
        const n = Math.max(2, Math.ceil(k.La / 300));
        const st = [];
        for (let i = 1; i < n; i++) {
          const f = (i / n) * (k.arc.length - 1),
            j = Math.floor(f),
            q = add(k.arc[j], mul(sub(k.arc[Math.min(j + 1, k.arc.length - 1)], k.arc[j]), f - j));
          st.push({ p: toL(q), r: toL(add(w.a, sub(k.C, q))) });
        }
        arcs.push({ c, pts: k.arc.map(toL), C: toL(k.C), studs: st, La: k.La, Rc: k.Rc });
        arcL += 2 * k.La;
      }
  }
  // the reveals of a composite wall: strips of the outer board into the sheet count of their side, a second contour of
  // profiles on the base
  const rev =
    BU && hasFrame
      ? buildupReveals(BU, lev.length ? ops.filter(o => o.x0 >= fx0 - 1 && o.x1 <= fx1 + 1) : ops, freeEnds, Hh)
      : null;
  if (rev)
    for (const sd of sides) {
      const ly = sd.layers[0],
        bs = rev.boards.filter(b => b.side === sd.side);
      if (!ly || !bs.length) continue;
      ly.count = packSheets([...ly.pieces, ...bs], Ls);
      ly.revArea = bs.reduce((a, b) => a + b.w * b.h, 0) / 1e6;
    }
  const ds = studs.filter(x => x.kind === 'door');
  const psPieces = [];
  const uaPieces = [];
  let brusM = 0,
    ps2N = 0;
  for (const st of studs) {
    // the studs of a part built of another profile go to the bars of that part
    const zs = swAt(st.x + st.dir * 25);
    for (const z of zs) z.ps.push(st.z1 - st.z0);
    const n = Math.max(0, fr - zs.length);
    if (st.kind === 'door' && st.rf === 'ua') {
      for (let i = 0; i < n; i++) uaPieces.push(st.z1 - st.z0);
      continue;
    }
    for (let i = 0; i < n; i++) psPieces.push(st.z1 - st.z0);
    if (st.kind === 'door' && st.rf === 'wood') brusM += ((st.z1 - st.z0) * n) / 1000;
    if (st.kind === 'door' && st.rf === 'ps2') {
      for (let i = 0; i < n; i++) psPieces.push(st.z1 - st.z0);
      ps2N += n;
    }
  }
  const doors = [];
  for (const o of ops.filter(o => o.door)) {
    const rf = rfOf(o.d, t);
    const mass = doorMass(o.d);
    const lim = RFLIM[rf];
    doors.push({ id: o.id, rf, mass, lim, ok: mass <= lim, p: add(w.a, mul(wi.u, (o.x0 + o.x1) / 2)) });
  }
  for (const a of arcs) for (let i = 0; i < a.studs.length; i++) psPieces.push(Hh);
  if (rev) for (const st of rev.studs) psPieces.push(st.z1 - st.z0);
  const trSw = t_ => swAt((t_.x0 + t_.x1) / 2);
  const pnLen =
    tracks.reduce(
      (a, t_) => a + (t_.x1 - t_.x0 + (t_.kind === 'lint' ? 300 : 0)) * Math.max(0, fr - trSw(t_).length),
      0
    ) +
    bentL * fr +
    arcL;
  const uaN = uaPieces.length ? pack1D(uaPieces, studStock(Hh)) : 0;
  const uaStuds = uaPieces.length;
  // the bars: studs cut from the standard length that holds the height (a taller wall — spliced), tracks from the length with the fewest metres;
  // the dowels (step 500 mm, + 1 at the end) stand along every floor / ceiling track run, the sealing tape runs along all the tracks
  const trackRuns = tracks.filter(t_ => t_.kind === 'bot' || t_.kind === 'top').map(t_ => t_.x1 - t_.x0);
  const chunk = (B, c) => {
    const o = [];
    for (let q = B; q > 0.5; q -= c) o.push(Math.min(c, q));
    return o;
  };
  const pnPieces = [];
  for (let i = 0; i < fr; i++) {
    for (const t_ of tracks) {
      const zs = trSw(t_),
        l_ = t_.x1 - t_.x0 + (t_.kind === 'lint' ? 300 : 0);
      if (i < zs.length) zs[i].pn.push(l_);
      else pnPieces.push(l_);
    }
    pnPieces.push(...chunk(bentL, 3000));
  }
  for (const z of swz) {
    z.psPlan = barPlan(z.ps, { stock: studStock(Hh) });
    z.pnPlan = barPlan(z.pn);
  }
  pnPieces.push(...chunk(arcL, 3000));
  if (rev) for (const tr of rev.tracks) pnPieces.push(tr.x1 - tr.x0);
  const psPlan = hasFrame ? barPlan(psPieces, { stock: studStock(Hh) }) : barPlan([]);
  const pnPlan = hasFrame ? barPlan(pnPieces) : barPlan([]);
  const r = {
    w,
    t,
    s,
    L,
    Hh,
    prof,
    step,
    studs,
    tracks,
    ops,
    nich,
    sec,
    cav,
    sides,
    Ls,
    fr,
    hasFrame,
    brackets,
    brkInfo,
    // a composite wall «основа + нарост» (wall-buildup.js): its sides, the reveals that close the contour, the passes
    bu: BU,
    // a wedge wall / a levelling build-up (wall-taper.js): the parts «каркас» / «штукатурка» along the wall
    lev,
    // the parts of the frame of a build-up that work as a partition (ws4: the gap to the base is larger than
    // BUILDUP_FREE_GAP): `{ side, c, x0, x1, whole, gap0, gap1, y0, y1, sw, maxH, studName, trackName, psPlan, pnPlan }` —
    // sw: the part is built of the stud profile `sw.p` instead of the ceiling profile of the type (its bars — psPlan /
    // pnPlan, its cavity — y0…y1)
    free,
    // the corners with another composite wall: `{ end, side, role: 'through' | 'butt', with, convex }`
    corners: bcorn,
    rev,
    passes: pops,
    // the studs fitted to the pipes, the holes of the pipes in the webs of the studs (frame-bodies.js)
    fit,
    pholes,
    studName: s.custom && ct.info.profName ? ct.info.profName.split(' + ')[0] : `ПС ${prof}/50`,
    trackName: s.custom && ct.layers.find(l => l.frame) ? ct.layers.find(l => l.frame).prof.track : `ПН ${prof}/40`,
    fx0,
    fx1,
    bent,
    arcs,
    bentL: Math.round(bentL * fr + arcL),
    psCount: psPlan.n,
    psStock: psPlan.stock,
    psPlan,
    pnPlan,
    pnLen,
    pnCount: pnPlan.n,
    pnStock: pnPlan.stock,
    doorStuds: ds.length * fr,
    dowels: hasFrame ? trackRuns.reduce((a, l) => a + Math.ceil(l / 500) + 1, 0) * fr : 0,
    joinN: studs.filter(x => x.kind === 'join').length * fr,
    brusM: Math.round(brusM * 100) / 100,
    brusSec: `${Math.max(40, prof - 4)}×${t.drw || 40}`,
    uaN,
    uaStuds,
    uaAngles: uaStuds * 2,
    uaAnchors: uaStuds * 4,
    ps2N,
    doors,
    tees: tees.map(x => ({ ...x }))
  };
  return r;
}
/**
 * The part of a build-up built of another profile than the type asks for (gklWall `free` with `sw`: the frame works
 * as a partition, the ceiling profile is replaced by a stud one) that holds a place of a cavity.
 * @param {object} G frame of the wall (gklWall)
 * @param {object} c cavity (a layer of `G.cav`)
 * @param {number} x mm along the wall
 * @returns {object|null} the part (its cavity `y0`…`y1`, `studName`, `trackName`); null — the profile of the type
 */
function frameSwAt(G, c, x) {
  for (const z of G.free || []) if (z.sw && z.c === c && x >= z.x0 - 0.5 && x <= z.x1 + 0.5) return z;
  return null;
}
/* realistic thin-wall profiles (wall-local coordinates) */
const PTH = 1.2; // visual metal thickness, мм (реально 0,6 мм)
function profC(mb, x, dir, y0, y1, z0, z1, col, fl = 50, lip = 8, t = PTH) {
  const X = (a, b) => (dir > 0 ? [x + a, x + b] : [x - b, x - a]);
  let [a, b] = X(0, t);
  mb.box(a, y0, z0, b, y1, z1, col);
  [a, b] = X(0, fl);
  mb.box(a, y0, z0, b, y0 + t, z1, col);
  mb.box(a, y1 - t, z0, b, y1, z1, col);
  if (lip) {
    [a, b] = X(fl - t, fl);
    mb.box(a, y0 + t, z0, b, y0 + lip, z1, col);
    mb.box(a, y1 - lip, z0, b, y1 - t, z1, col);
  }
}
function profU(mb, x0, x1, y0, y1, z, up, col, h = 40, t = PTH) {
  if (x1 - x0 < 1) return;
  mb.box(x0, y0, up ? z : z - t, x1, y1, up ? z + t : z, col);
  const a = up ? z : z - h,
    b = up ? z + h : z;
  mb.box(x0, y0, a, x1, y0 + t, b, col);
  mb.box(x0, y1 - t, a, x1, y1, b, col);
}
/** Band along a CCW outline chain (x, z), offset outward by d: polygon for prismXZ. */
function bandXZ(pts, d) {
  const nrmAt = i => {
    const ns = [];
    for (const [a, b] of [
      [pts[i - 1], pts[i]],
      [pts[i], pts[i + 1]]
    ]) {
      if (!a || !b) continue;
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        l = Math.hypot(dx, dz) || 1;
      ns.push([dz / l, -dx / l]);
    }
    const n = [ns.reduce((s, q) => s + q[0], 0), ns.reduce((s, q) => s + q[1], 0)],
      l = Math.hypot(n[0], n[1]) || 1;
    return [n[0] / l, n[1] / l];
  };
  const outer = pts.map((p, i) => {
    const n = nrmAt(i);
    return [p[0] + n[0] * d, p[1] + n[1] * d];
  });
  return [...pts, ...outer.reverse()];
}
/**
 * The frame of a framed wall with its sheets as a 3D group: studs, tracks, brackets, reinforcement of the door
 * openings, the sheets by the layout; for a composite wall «основа + нарост» also the reveals of the build-up.
 * @param {object} w wall
 * @param {number} [exp] exploded view: the sheets move off the frame by this much per layer, mm
 * @param {object[]} [cuts] shaped cuts (wall-passes.js wallPassCuts): the holes of the routes that pass the wall go
 *   through the sheets and the reveal boards
 * @returns {object|null} group, or null (a curved wall, not a framed one)
 */
export function gklFrame3D(w, exp = 0, cuts) {
  // a curved wall: the frame is not modelled (bent studs and runners on site)
  if (arcOf(w)) return null;
  const G = gklWall(w);
  if (!G) return null;
  const F = wallFrame(w),
    mb = MB(taperXf(w, F.xf));
  const dy = G.cav.length ? G.cav : [];
  const steel = '#b9c0c8',
    steel2 = '#a7afb8',
    wood = '#c99a5b',
    ua = '#7f8790';
  for (const st of G.studs)
    for (const c of dy) {
      // a part of a build-up built of another profile (as a partition, ws4): its own cavity and names
      const fz = frameSwAt(G, c, st.x + st.dir * 25);
      const y0 = (fz ? fz.y0 : c.y0) + 0.5,
        y1 = (fz ? fz.y1 : c.y1) - 0.5;
      const studName = fz ? fz.studName : G.studName;
      if (st.kind === 'door' && st.rf === 'ua') {
        mb.tag(`Усиление проёма: профиль ПУ ${G.prof}/40/2`);
        profC(mb, st.x, st.dir, y0, y1, st.z0, st.z1, ua, 40, 0, 2);
        mb.tag('Уголок крепёжный ПУ');
        for (const z of [st.z0, st.z1 - 60]) {
          const [a, b] = st.dir > 0 ? [st.x + 2, st.x + 42] : [st.x - 42, st.x - 2];
          mb.box(a, (y0 + y1) / 2 - 25, z, b, (y0 + y1) / 2 + 25, z + 60, '#5d646c');
        }
        continue;
      }
      const stTag =
        (st.kind === 'join' ? `Стойки примыкания ${studName}` : `Стойки ${studName}`) +
        (st.mv != null ? ` — подвинуты под ${st.by.acc}` : st.add ? ` — добавлены у ${st.by.gen}` : '');
      mb.tag(stTag);
      // the holes of the pipes that go along the wall through the webs (frame-bodies.js)
      const ph = G.pholes.filter(h => h.x === st.x && h.z > st.z0 && h.z < st.z1 && h.y > y0 && h.y < y1);
      if (ph.length)
        mb.cuts(
          ph.map(h => ({ cyl: [h.y, h.z], r: h.r, a: 0, t0: st.x - 4, t1: st.x + 4, n: 24 })),
          { whole: true }
        );
      const put = () =>
        // the section of the stud (model); the box C-section is the stand-in while the model is not loaded
        studPut(mb, st.x, st.dir, y0, y1, st.z0, st.z1, stTag) ||
        profC(mb, st.x, st.dir, y0, y1, st.z0, st.z1, st.kind === 'join' ? '#c6ccd3' : steel);
      if (ph.length) {
        // near the camera the cut section alone: the stand-in box of the far view (profileExtrude `far`) would fill the profile for the cut
        mb.lod('n');
        mb.solid(put);
        mb.cuts();
        mb.lod('f');
        put();
        mb.lod('');
      } else put();
      if (st.kind === 'door' && st.rf === 'wood') {
        mb.tag(`Брус усиления проёма ${G.brusSec}`);
        const bw = G.t.drw || 40;
        const [a, b] = st.dir > 0 ? [st.x + PTH, st.x + PTH + bw] : [st.x - PTH - bw, st.x - PTH];
        mb.box(a, y0 + PTH + 0.5, st.z0 + PTH, b, y1 - PTH - 0.5, st.z1 - PTH, wood);
      }
      if (st.kind === 'door' && st.rf === 'ps2') {
        mb.tag(`Стойки ${studName}`);
        studPut(mb, st.x + st.dir * 48.5, -st.dir, y0, y1, st.z0, st.z1, `Стойки ${studName}`, 2) ||
          profC(mb, st.x + st.dir * 50, -st.dir, y0 + PTH, y1 - PTH, st.z0, st.z1, steel);
      }
    }
  for (const tr of G.tracks)
    for (const c of dy) {
      const fz = frameSwAt(G, c, (tr.x0 + tr.x1) / 2);
      const y0 = (fz ? fz.y0 : c.y0) + 0.5,
        y1 = (fz ? fz.y1 : c.y1) - 0.5;
      const trTag = `Направляющие ${fz ? fz.trackName : G.trackName}`;
      mb.tag(trTag);
      if (tr.kind === 'top')
        trackPut(mb, tr.x0, tr.x1, y0, y1, tr.z, false, trTag) || profU(mb, tr.x0, tr.x1, y0, y1, tr.z, false, steel2);
      else if (tr.kind === 'bot')
        trackPut(mb, tr.x0, tr.x1, y0, y1, tr.z, true, trTag) || profU(mb, tr.x0, tr.x1, y0, y1, tr.z, true, steel2);
      else if (tr.kind === 'trim')
        trackPut(mb, tr.x0, tr.x1, y0, y1, tr.z, tr.up, trTag) || profU(mb, tr.x0, tr.x1, y0, y1, tr.z, tr.up, steel2);
      else
        trackPut(mb, tr.x0 - 150, tr.x1 + 150, y0, y1, tr.z, tr.up !== false, trTag) ||
          profU(mb, tr.x0 - 150, tr.x1 + 150, y0, y1, tr.z, tr.up !== false, steel2);
    }
  // a composite wall: the second contour on the base and the reveal boards that close the build-up at the openings
  if (G.rev) {
    const rsTag = `Стойки ${G.studName} — обрамление откоса на основе`,
      rtTag = `Направляющие ${G.trackName} — обрамление откоса на основе`;
    for (const st of G.rev.studs) {
      mb.tag(rsTag);
      studPut(mb, st.x, st.dir, st.y0 + 0.5, st.y1 - 0.5, st.z0, st.z1, rsTag) ||
        profC(mb, st.x, st.dir, st.y0 + 0.5, st.y1 - 0.5, st.z0, st.z1, steel);
    }
    for (const tr of G.rev.tracks) {
      mb.tag(rtTag);
      trackPut(mb, tr.x0, tr.x1, tr.y0 + 0.5, tr.y1 - 0.5, tr.z, tr.up, rtTag) ||
        profU(mb, tr.x0, tr.x1, tr.y0 + 0.5, tr.y1 - 0.5, tr.z, tr.up, steel2);
    }
    if (cuts && cuts.length) mb.cuts(cuts, { whole: true });
    for (const b of G.rev.boards) {
      mb.tag(`Откос нароста · ${(SHEETS[b.sheet] || SHEETS['ГКЛ']).n}`);
      const off = b.side * exp;
      const bc = (SHEETS[b.sheet] || SHEETS['ГКЛ']).col;
      if (b.pts) prismXZ(mb, bandXZ(b.pts, b.tb), b.y0 + off, b.y1 + off, bc, bc, bc);
      else mb.box(b.x0, b.y0 + off, b.z0, b.x1, b.y1 + off, b.z1, bc);
    }
    mb.cuts();
  }
  // a levelling build-up: the plaster of a changing thickness where the frame does not fit (wall-taper.js levelZones)
  for (const z of G.lev || []) {
    if (z.kind !== 'plaster') continue;
    mb.tag(
      `${LEVEL_PLASTER.n} — выравнивающий слой ${fmt(Math.min(z.t0, z.t1)).replace('.', ',')}…${fmt(Math.max(z.t0, z.t1)).replace('.', ',')} мм`
    );
    const off = z.side * exp;
    const poly =
      z.side > 0
        ? [
            [z.x0, z.yBaseN(z.x0)],
            [z.x1, z.yBaseN(z.x1)],
            [z.x1, z.yN],
            [z.x0, z.yN]
          ]
        : [
            [z.x0, z.yN],
            [z.x1, z.yN],
            [z.x1, z.yBaseN(z.x1)],
            [z.x0, z.yBaseN(z.x0)]
          ];
    for (const p of rectSub({ x0: z.x0, x1: z.x1, z0: 0, z1: G.Hh }, G.ops)) {
      const q = clipX(poly, p.x0, p.x1);
      if (q.length >= 3) prismL(mb, q, p.z0, p.z1, '#d9d4c8', off);
    }
  }
  if (G.brackets.length) {
    for (const b of G.brackets) {
      const K = BRK[b.kind] || BRK.direct;
      mb.tag(K.n);
      const y0 = Math.min(b.ya, b.yb),
        y1 = Math.max(b.ya, b.yb),
        wallY = b.yb,
        sg = Math.sign(b.yb - b.ya) || -1;
      const col = b.kind === 'vibro' ? '#3a3f45' : '#c3c9d0';
      // the direct hanger is the model (U strap, legs on both sides of the stud); the other kinds: plate on the base wall + legs to the stud
      // (one leg for the L-shaped director)
      const gap = y1 - y0;
      const model =
        K === BRK.direct &&
        hangerPut(mb, [b.x, wallY, b.z], [1, 0, 0], [0, 0, 1], [0, -sg, 0], {
          w: 59,
          len: HANGER_H * Math.min(1.3, Math.max(0.3, gap / HANGER_H)),
          fix: 'Анкер кронштейна'
        });
      if (!model) {
        mb.box(b.x - 32, wallY - (sg > 0 ? 2 : 0), b.z - 60, b.x + 32, wallY + (sg < 0 ? 2 : 0), b.z + 60, col);
        mb.box(b.x - 30, y0, b.z - 55, b.x - 28.5, y1, b.z + 55, col);
        if (b.kind !== 'director') mb.box(b.x + 28.5, y0, b.z - 55, b.x + 30, y1, b.z + 55, col);
      }
      if (!model) {
        mb.tag('Анкер кронштейна');
        mb.cyl(b.x, wallY, b.z + 30, b.z + 32, 4, '#5d646c', 8);
      }
    }
  }
  if (G.bent.length) {
    mb.tag(`${G.trackName} гнутый с надрезами (фигурный проём)`);
    for (const b of G.bent)
      for (const c of dy) {
        const y0 = c.y0 + 0.5,
          y1 = c.y1 - 0.5;
        prismXZ(mb, bandXZ(b.pts, PTH), y0, y1, steel2, steel2, steel2);
        const fl = bandXZ(b.pts, 40);
        prismXZ(mb, fl, y0, y0 + PTH, steel2, steel2, steel2);
        prismXZ(mb, fl, y1 - PTH, y1, steel2, steel2, steel2);
      }
  }
  for (const a of G.arcs) {
    const y0 = a.c.y0 + 0.5,
      y1 = a.c.y1 - 0.5,
      hw = (y1 - y0) / 2;
    const rad = q => {
      const v = [a.C[0] - q[0], a.C[1] - q[1]],
        l = Math.hypot(v[0], v[1]) || 1;
      return [v[0] / l, v[1] / l];
    };
    const off = (q, d) => {
      const r = rad(q);
      return [q[0] + r[0] * d, q[1] + r[1] * d];
    };
    const band = (d0, d1) => [
      ...a.pts.map(q => off(q, d0)),
      ...a.pts
        .slice()
        .reverse()
        .map(q => off(q, d1))
    ];
    mb.tag(`${G.trackName} гнутый с надрезами (радиусный угол, R${Math.round(a.Rc)})`);
    for (const [z0, z1, zf0, zf1] of [
      [0, PTH, 0, 40],
      [G.Hh - PTH, G.Hh, G.Hh - 40, G.Hh]
    ]) {
      prismL(mb, band(-hw, hw), z0, z1, steel2);
      prismL(mb, band(-hw, -hw + PTH), zf0, zf1, steel2);
      prismL(mb, band(hw - PTH, hw), zf0, zf1, steel2);
    }
    mb.tag(`Стойки ${G.studName} на радиусе (шаг ≤ 300)`);
    for (const st of a.studs) {
      const r = rad(st.p),
        tg = [-r[1], r[0]];
      const at = (dr, dt) => [st.p[0] + r[0] * dr + tg[0] * dt, st.p[1] + r[1] * dr + tg[1] * dt];
      const rect = (r0, r1, t0, t1) => [at(r0, t0), at(r1, t0), at(r1, t1), at(r0, t1)];
      prismL(mb, rect(-hw, hw, -PTH / 2, PTH / 2), PTH, G.Hh - PTH, steel);
      prismL(mb, rect(-hw, -hw + PTH, 0, 50), PTH, G.Hh - PTH, steel);
      prismL(mb, rect(hw - PTH, hw, 0, 50), PTH, G.Hh - PTH, steel);
    }
  }
  if (G.hasFrame) {
    mb.tag('Лента уплотнительная');
    for (const tr of G.tracks)
      if (tr.kind !== 'lint')
        for (const c of dy)
          mb.box(
            tr.x0,
            c.y0 + 3,
            tr.kind === 'top' ? tr.z : tr.z - 3,
            tr.x1,
            c.y1 - 3,
            tr.kind === 'top' ? tr.z + 3 : tr.z,
            '#3a3f45'
          );
  }
  // rounded outer corners: sheets stop at the tangent points, segment strips + plaster close the radius
  const CA = cornerArcs(w, joinsAll().get(w.id));
  const wi0 = wallInfo(w);
  const toL = q => [dot(sub(q, w.a), wi0.u), dot(sub(q, w.a), wi0.n)];
  const trims = CA.map(A => ({ A, side: Math.sign(dot(A.no, wi0.n)), xT: dot(sub(A.T1, w.a), wi0.u) }));
  for (const sd of G.sides) {
    for (const ly of sd.layers)
      for (const T of trims) {
        // outer side always; the inner side too when the corner is a curved wall segment (R > thickness)
        if (!T.A.own || (T.side !== sd.side && !T.A.seg)) continue;
        const A = T.A,
          h = w.th / 2;
        // radius of a surface at local y: R − (distance from the outer face)
        const rAt = y => A.R - (h - T.side * y);
        const ro = Math.max(rAt(ly.y0), rAt(ly.y1)),
          ri = Math.min(rAt(ly.y0), rAt(ly.y1));
        if (ri < 5) continue;
        const n = stripChords(A, A.R).length - 1;
        const co = stripChords(A, ro, n).map(toL),
          ci = stripChords(A, ri, n).map(toL);
        mb.tag(`Полосы ГКЛ на радиус R${Math.round(ro)} (${n} шт. по ${Math.round((ro * (Math.PI - A.phi)) / n)} мм)`);
        const col = (SHEETS[ly.sheet] || SHEETS['ГКЛ']).col;
        const off = sd.side * exp * (ly.k + 1);
        for (let i = 0; i < n; i++) prismL(mb, [co[i], co[i + 1], ci[i + 1], ci[i]], 3, w.h - 3, col, off);
      }
  }
  for (const T of trims) {
    if (!T.A.own) continue;
    const pb = plasterBand(T.A, T.A.R);
    mb.tag(`Шпаклёвка гипсовая по радиусу (до ${pb.tp} мм, затирка в плавный переход)`);
    prismL(mb, pb.poly.map(toL), 3, w.h - 3, '#f4f1ea', T.side * exp * 4);
  }
  const cut = !!(cuts && cuts.length);
  if (cut) mb.cuts(cuts, { whole: true });
  for (const sd of G.sides)
    for (const ly of sd.layers) {
      mb.tag(`Листы ${sd.side > 0 ? 'А' : 'Б'}${ly.k + 1} · ${(SHEETS[ly.sheet] || { n: ly.sheet }).n}`);
      const col = (SHEETS[ly.sheet] || SHEETS['ГКЛ']).col;
      const off = sd.side * exp * (ly.k + 1);
      // a wedge wall, a corner of two build-ups: the sheets are laid out on the plane of their side (taperXf), from end to end of
      // their run (at a corner — past the mitre, to the face of the corner)
      const lyr = ly.rect
        ? [
            [ly.sx0, ly.y0],
            [ly.sx1, ly.y0],
            [ly.sx1, ly.y1],
            [ly.sx0, ly.y1]
          ]
        : clipY((G.w && wallInfo(G.w).lp) || [], ly.y0, ly.y1);
      const holes = [...G.ops, ...nicheHoles(G.w, G.nich || [], ly.y0, ly.y1)];
      for (const p00 of ly.pieces) {
        // sheets on the rounded side stop at the tangent point of the radius
        const p0 = { ...p00 };
        for (const T of trims)
          if (T.side === sd.side || T.A.seg) {
            if (T.A.end === 0) p0.x0 = Math.max(p0.x0, T.xT);
            else p0.x1 = Math.min(p0.x1, T.xT);
          }
        if (p0.x1 - p0.x0 < 5) continue;
        for (const p of rectSub({ x0: p0.x0, x1: p0.x1, z0: p0.z0, z1: p0.z1 }, holes)) {
          const q = clipX(lyr, p.x0 + 2, p.x1 - 2);
          if (q.length >= 3 && cut) mb.solid(() => prismL(mb, q, p.z0 + 2, p.z1 - 2, col, off));
          else if (q.length >= 3) prismL(mb, q, p.z0 + 2, p.z1 - 2, col, off);
          else mb.box(p.x0 + 3, ly.y0 + off, p.z0 + 3, p.x1 - 3, ly.y1 + off, p.z1 - 3, col);
        }
        // the part of the sheet over an arch, cut along it
        const cell = { x0: p0.x0 + 2, x1: p0.x1 - 2, z0: p0.z0 + 2, z1: p0.z1 - 2 };
        for (const q of cornerPieces(wallInfo(w).ops, [cell])) {
          const put = () => prismXZ(mb, q.poly, ly.y0 + off, ly.y1 + off, col, col, col);
          if (cut) mb.solid(put);
          else put();
        }
      }
    }
  if (cut) mb.cuts();
  return meshGroup(mb.meshes(), { edges: true });
}
/**
 * The sheets of a plasterboard wall on a bare face (no finishing): the outer layer as thin sheets with the texture of its kind (grey / green /
 * red cardboard by the sheet type, a faint printed mark), the joints of the sheet layout covered with fibreglass tape (serpyanka) with putty,
 * the heads of the screws along the studs (pitch from the screw consumption of the specification: 29 per m² of the outer layer). All of it
 * lies 0.5…0.9 mm over the face of the wall body, in the sizes of the layout (gklWall). Not built for a face with a finish.
 * @param {object} w wall
 * @param {number[]} sides sides to cover: 1 (A), -1 (B)
 * @param {object[]} [cuts] shaped cuts in the frame of the wall (wall-passes.js wallPassCuts): the holes of the routes that pass the
 *   wall go through the sheets too
 * @returns {object|null} group of meshes in the world frame, or null (not a framed plasterboard wall, or no layout)
 */
export function gklFaceGroup(w, sides, cuts) {
  if (arcOf(w) || !sides.length) return null;
  const G = gklWall(w);
  if (!G || !G.sides.length) return null;
  const F = wallFrame(w),
    mb = MB(taperXf(w, F.xf));
  if (cuts && cuts.length) mb.cuts(cuts, { whole: true });
  const step = G.step || 600,
    pitch = Math.round((1000 * (1000 / step)) / 29);
  let any = false;
  for (const sd of G.sides) {
    if (!sides.includes(sd.side)) continue;
    const ly = sd.layers[0];
    if (!ly) continue;
    const sh = SHEETS[ly.sheet] || SHEETS['ГКЛ'];
    const col = sh.col,
      face = sd.side > 0 ? ly.y1 : ly.y0,
      o = sd.side;
    const holes = [...G.ops, ...nicheHoles(G.w || w, G.nich || [], ly.y0, ly.y1)];
    const lab = `${ly.sheet} ${String(+(ly.y1 - ly.y0).toFixed(1)).replace('.', ',')}`;
    const yy = (a, b) => [face + o * a, face + o * b].sort((p, q) => p - q);
    const [s0, s1] = yy(0.1, 0.5),
      [t0, t1] = yy(0.5, 0.8),
      [k0, k1] = yy(0.8, 1.0);
    for (const p of ly.pieces) {
      mb.tag(`Лист ${ly.sheet}: ${Math.round(p.x1 - p.x0)}×${Math.round(p.z1 - p.z0)}`);
      mb.surf(surfDesc('gkl', { lab, flip: sd.side > 0 }));
      mb.surfAt(p.x0, 0, p.z0);
      for (const q of rectSub({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 }, holes))
        if (q.x1 - q.x0 > 2 && q.z1 - q.z0 > 2) {
          mb.box(q.x0, s0, q.z0, q.x1, s1, q.z1, col);
          any = true;
        }
      for (const q of cornerPieces(wallInfo(w).ops, [p])) prismXZ(mb, q.poly, s0, s1, col, col, col);
      // joints: tape 100 mm wide along the left and the lower edge of the sheet (inner edges of the layout only)
      mb.tag('Серпянка и шпаклёвка на стыке');
      mb.surf(surfDesc('tape'));
      mb.surfAt(0, 0, 0);
      const strips = [];
      if (p.x0 > ly.sx0 + 1) strips.push({ x0: p.x0 - 50, x1: p.x0 + 50, z0: p.z0, z1: p.z1 });
      if (p.z0 > 1) strips.push({ x0: p.x0, x1: p.x1, z0: p.z0 - 50, z1: p.z0 + 50 });
      for (const st of strips)
        for (const q of rectSub(st, holes))
          if (q.x1 - q.x0 > 1 && q.z1 - q.z0 > 1) mb.box(q.x0, t0, q.z0, q.x1, t1, q.z1, '#f2efe8');
      // heads of the screws along the studs inside the sheet: a strip with a dot per pitch
      mb.tag('Головки шурупов');
      mb.lod('n');
      mb.surf(surfDesc('screws', { sz: [10, pitch] }));
      mb.surfAt(0, 0, p.z0 + pitch / 2);
      for (const st of G.studs) {
        if (st.x < p.x0 + 8 || st.x > p.x1 - 8) continue;
        const z0 = Math.max(p.z0 + 10, st.z0),
          z1 = Math.min(p.z1 - 10, st.z1);
        if (z1 - z0 < pitch / 2) continue;
        for (const q of rectSub({ x0: st.x - 5, x1: st.x + 5, z0, z1 }, holes))
          if (q.z1 - q.z0 > pitch / 2) mb.box(q.x0, k0, q.z0, q.x1, k1, q.z1, '#8a9097');
      }
      mb.lod('');
    }
  }
  mb.surf(null);
  return any ? meshGroup(mb.meshes(), { edges: false }) : null;
}
/* plan: studs as real C-sections, timber / UA at door openings, junction studs */
/**
 * @param {object} w wall
 * @param {boolean} [revealsOnly] only the reveals of a composite wall «основа + нарост» (wall-buildup.js
 *   drawBuildupPlan) — they are drawn as soon as the layers are readable, the studs only close up
 */
export function drawStudsPlan(w, revealsOnly) {
  const G = gklWall(w);
  if (!G) return;
  const wi = wallInfo(w);
  drawBuildupPlan(w, G, wi);
  if (revealsOnly || !G.hasFrame) return;
  const u = wi.u,
    n = wi.n;
  const TW = wallTaper(w);
  const P0 = (t, d) => add(add(w.a, mul(u, t)), mul(n, TW ? TW.fy(d, t) : d));
  ctx.save();
  ctx.lineJoin = 'miter';
  const lw = Math.max(1, Math.min(2.2, 1.2 * view.k));
  // brackets to the base wall (projection: one per stud)
  ctx.strokeStyle = 'rgba(233,171,69,.85)';
  ctx.lineWidth = Math.max(1, lw * 0.8);
  const seen = new Set();
  for (const b of G.brackets) {
    if (seen.has(b.x)) continue;
    seen.add(b.x);
    pathPoly(
      [
        P0(b.x - 28, b.ya),
        P0(b.x - 28, b.yb),
        P0(b.x + 28, b.yb),
        ...(b.kind === 'director' ? [] : [P0(b.x + 28, b.ya)])
      ],
      false
    );
    ctx.stroke();
  }
  // the studs of the frame in every cavity, then the second contour of a build-up on the base (their own place across the wall)
  const planStuds = [
    ...G.studs.flatMap(st => G.cav.map(c => ({ st, c }))),
    ...(G.rev ? G.rev.studs.map(st => ({ st, c: st })) : [])
  ];
  for (const { st, c } of planStuds) {
    if (st.z0 > 10) continue;
    {
      const fz = frameSwAt(G, c, st.x + st.dir * 25);
      const y0 = (fz ? fz.y0 : c.y0) + 0.5,
        y1 = (fz ? fz.y1 : c.y1) - 0.5,
        x = st.x,
        s = st.dir;
      const fl = st.rf === 'ua' ? 40 : 50,
        lip = st.rf === 'ua' ? 0 : 8;
      if (st.rf === 'wood') {
        ctx.fillStyle = 'rgba(201,154,91,.85)';
        pathPoly([
          P0(x + s * 1, y0 + 1),
          P0(x + s * (1 + (G.t.drw || 40)), y0 + 1),
          P0(x + s * (1 + (G.t.drw || 40)), y1 - 1),
          P0(x + s * 1, y1 - 1)
        ]);
        ctx.fill();
      }
      ctx.strokeStyle =
        st.rf === 'ua' ? 'rgba(150,160,172,1)' : st.kind === 'join' ? 'rgba(214,220,228,.95)' : 'rgba(185,192,200,.95)';
      ctx.lineWidth = st.rf === 'ua' ? lw * 1.8 : lw;
      const pts = lip
        ? [
            P0(x + s * fl, y0 + lip),
            P0(x + s * fl, y0),
            P0(x, y0),
            P0(x, y1),
            P0(x + s * fl, y1),
            P0(x + s * fl, y1 - lip)
          ]
        : [P0(x + s * fl, y0), P0(x, y0), P0(x, y1), P0(x + s * fl, y1)];
      pathPoly(pts, false);
      ctx.stroke();
      if (st.rf === 'ps2') {
        const x2 = x + s * 50;
        pathPoly(
          [
            P0(x2 - s * fl, y0 + lip + 1),
            P0(x2 - s * fl, y0 + 1),
            P0(x2, y0 + 1),
            P0(x2, y1 - 1),
            P0(x2 - s * fl, y1 - 1),
            P0(x2 - s * fl, y1 - lip - 1)
          ],
          false
        );
        ctx.stroke();
      }
    }
  }
  for (const a of G.arcs) {
    const hw = (a.c.y1 - a.c.y0) / 2;
    const L2W = q => add(add(w.a, mul(u, q[0])), mul(n, q[1]));
    const off = (q, d) => {
      const v = [a.C[0] - q[0], a.C[1] - q[1]],
        l = Math.hypot(v[0], v[1]) || 1;
      return L2W([q[0] + (v[0] / l) * d, q[1] + (v[1] / l) * d]);
    };
    ctx.strokeStyle = 'rgba(167,175,184,.95)';
    ctx.lineWidth = lw;
    for (const d of [-hw, hw]) {
      pathPoly(
        a.pts.map(q => off(q, d)),
        false
      );
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(185,192,200,.95)';
    for (const st of a.studs) {
      const v = [a.C[0] - st.p[0], a.C[1] - st.p[1]],
        l = Math.hypot(v[0], v[1]) || 1,
        r = [v[0] / l, v[1] / l],
        tg = [-r[1], r[0]];
      const at = (dr, dt) => L2W([st.p[0] + r[0] * dr + tg[0] * dt, st.p[1] + r[1] * dr + tg[1] * dt]);
      pathPoly([at(-hw + 8, 50), at(-hw, 50), at(-hw, 0), at(hw, 0), at(hw, 50), at(hw - 8, 50)], false);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** What opInfo tells of an arched window or opening: `outline` — [[x from the centre, z from the floor], …], counter-clockwise; `area` — of the hole, mm². */
const shapeInfo = o => (isArched(o) && !isRectOutline(o) ? { outline: opOutline(o), area: opArea(o) * 1e6 } : null);
export function opInfo(o) {
  const w = byId(o.host);
  if (!w || w.type !== 'wall') return null;
  const wi = wallInfo(w);
  const t = clamp(o.t, o.w / 2, Math.max(o.w / 2, wi.L - o.w / 2));
  const n = wi.n;
  // a wedge wall (wall-taper.js): the opening sees the wall as it is at its place — the thickness there (the depth
  // of the reveal) and the middle between the faces there; the wall is taken as parallel within the opening
  const TW = wallTaper(w);
  if (TW) {
    const ya = TW.yA(t),
      yb = TW.yB(t);
    const off = mul(n, (ya + yb) / 2),
      hv = (ya - yb) / 2;
    const wv = {
      ...w,
      a: add(w.a, off),
      b: add(w.b, off),
      th: ya - yb,
      __seat: { p: ya - TW.y(TW.sM0, t), n: TW.y(TW.sM1, t) - yb }
    };
    const q0 = add(wv.a, mul(wi.u, t - o.w / 2)),
      q1 = add(wv.a, mul(wi.u, t + o.w / 2));
    // the outline of the opening follows the real faces at both jambs (a trapezium): the plan clears the whole cut
    const fp = (x, y) => add(add(w.a, mul(wi.u, x)), mul(n, y));
    const x0 = t - o.w / 2,
      x1 = t + o.w / 2;
    return {
      w: wv,
      wi,
      t,
      c: add(wv.a, mul(wi.u, t)),
      s0: q0,
      s1: q1,
      h: hv,
      rect: [fp(x0, TW.yA(x0)), fp(x1, TW.yA(x1)), fp(x1, TW.yB(x1)), fp(x0, TW.yB(x0))],
      ...shapeInfo(o)
    };
  }
  const s0 = add(w.a, mul(wi.u, t - o.w / 2)),
    s1 = add(w.a, mul(wi.u, t + o.w / 2)),
    h = w.th / 2;
  return {
    w,
    wi,
    t,
    c: add(w.a, mul(wi.u, t)),
    s0,
    s1,
    h,
    rect: [add(s0, mul(n, h)), add(s1, mul(n, h)), sub(s1, mul(n, h)), sub(s0, mul(n, h))],
    ...shapeInfo(o)
  };
}

/** All niches/openings that cut the wall build-up: door/window openings and niches, plus revision hatches. */
export function wallNiches(w) {
  return [...wallOpeningNiches(w), ...hatchWallNiches(w), ...userNiches(w)];
}
/** Niches drawn by the user (blocks/building/walls/wall-niches.js): cut to their depth, never through (12.5 mm stay). */
function userNiches(w) {
  const out = [];
  for (const e of S.ents) {
    if (e.type !== 'wniche' || e.host !== w.id) continue;
    const z = +e.z || 0;
    out.push({
      x0: e.t - e.w / 2,
      x1: e.t + e.w / 2,
      z0: z,
      z1: z + e.h,
      side: e.side > 0 ? 1 : -1,
      depth: clamp(+e.d || 0, 5, Math.max(5, w.th - 12.5)),
      raw: +e.d || 0,
      n: `Ниша ${Math.round(e.w)}×${Math.round(e.h)}×${Math.round(e.d)}`,
      id: e.id,
      user: true
    });
  }
  return out;
}
export function wallFrame(w) {
  const wi = wallInfo(w);
  const o = w.a,
    u = wi.u,
    n = wi.n,
    z0 = w.z || 0;
  return {
    wi,
    xf: (x, y, z) => [o.x + u.x * x + n.x * y, o.y + u.y * x + n.y * y, z + z0],
    pt: (t, d = 0) => add(add(o, mul(u, t)), mul(n, d))
  };
}

/* the core of a composite wall is its masonry alone (ws2, v59.241): a wall of an older project whose location line was
   counted by the former rule (the frame of the build-up inside the core) keeps its place — only the stored offset of
   the line is rewritten, so syncWalls does not move it */
migrate.step(() => {
  for (const e of S.ents) {
    if (e.type !== 'wall' || e.ro == null || !['core', 'ka', 'kb'].includes(e.loc)) continue;
    const t = typeOf(e);
    if (!t || !computeType(t).info.comp) continue;
    const was = locOffT(t, e.loc, e.th, true),
      now = locOffT(t, e.loc, e.th);
    if (Math.abs(was - now) > 0.01 && Math.abs(e.ro - was) <= 0.01) e.ro = now;
  }
}, 89);
migrate.step(syncWalls, 90);
// a wall made by a tool gets the offset of its location line at once (not later, on the first edit of the panel, outside any undo step)
afterAdd(e => {
  if (e.type === 'wall' && e.ro == null) {
    const t = typeOf(e);
    if (t) e.ro = locOffT(t, e.loc || 'c', e.th);
  }
}, 5);
