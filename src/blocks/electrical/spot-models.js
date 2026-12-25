/**
 * blocks/electrical/spot-models
 *
 * Spots as models of the library (models/src/electrical/spot, built by tools/sc-spots.py): the recessed one with its two spring clamps, the surface
 * cylinder, the housing of the hidden one for a stretch ceiling. The sizes of the element (diameter, cut-out, height) move the zones of the model, the
 * clamps are never distorted; a clamp lies on the top of the sheet of the ceiling the spot stands in and keeps clear of the profiles (the spot is turned).
 * The plaster light (lspotG) is not here: it is made by the owner and stays as it is.
 */
import { documentState } from '../../core/document.js';
import { inPoly } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { surfDesc } from '../../core/surface.js';
import { ceilLayout, ceilTh } from '../building/index.js';
import { libModel, libModelInfo, libModelPut, libModelReady } from '../catalog/index.js';

/** Model of the library for a kind of spot. */
export const SPOT_MODELS = { lspot: 'spot-recessed-85', lspotS: 'spot-surface-80', lspotH: 'spot-hidden-105' };
/** Half-width of the ceiling profile ПП 60/27 and its height, mm. */
const PP_HALF = 30,
  PP_H = 27;
/** The top of the platform a recessed spot stands on in a stretch ceiling, above the film (ceiling-lights.js ceilExtras), mm. */
const PLATFORM_TOP = 13;
/** Thickness of the film of a stretch ceiling in the 3D (building/slabs/ceilings.js buildCeil3), mm: the housing of the hidden spot stands on it. */
const FILM = 2.2;
/** Clearance of a clamp and of the driver to a profile on the plan, mm. */
const CLEAR = 2;
/** Size (mm) that holds the near and the middle stage of a spot (core/mesh.js `spot`): the model up to ≈5 m, the silhouette up to ≈35 m. */
const STAGE = { a: 150, b: 1100 };
const LIT = surfDesc('lit'),
  METAL = surfDesc('metal');

/** Data of the model of a spot (`meta` of its record: sizes, zones, clamps), or null for another kind. */
function spotMeta(kind) {
  const r = SPOT_MODELS[kind] && libModelInfo(SPOT_MODELS[kind]);
  return (r && r.meta) || null;
}
/** Part of the 3D cache key of a spot: is the model loaded, and how the spot sits in its ceiling. */
export function spotKey(e, lc) {
  const id = SPOT_MODELS[e.kind];
  if (!id) return 0;
  libModel(id); // the load starts
  const s = spotSeat(e, lc);
  return [libModelReady(id) ? 1 : 0, s.th, Math.round(s.turn * 1e3), s.top, s.ck ? s.ck.kind : 0];
}
/** The ceiling a point is under (the lowest one). */
function ceilAtPoint(p) {
  let best = null;
  for (const c of query('ceil')) if (c.pts && inPoly(p, c.pts) && (!best || c.z < best.z)) best = c;
  return best;
}
/** Angle (rad, down from the horizontal) of a clamp whose bend lies on the top of a sheet th mm thick; the free angle without a sheet. */
function clampAngle(cl, th) {
  if (th == null) return (cl.free * Math.PI) / 180;
  const k = cl.z - th - cl.rc,
    R = Math.hypot(cl.L, cl.cz);
  return Math.atan2(cl.cz, cl.L) + Math.asin(Math.max(-1, Math.min(1, k / R)));
}
const LAY = { v: -1, m: new Map() };
/** The profiles of a plasterboard ceiling as rectangles in the axes of its layout (cached until the document changes). */
function ceilBars(c) {
  if (LAY.v !== documentState.docVer) {
    LAY.v = documentState.docVer;
    LAY.m.clear();
  }
  let r = LAY.m.get(c.id);
  if (!r) {
    const L = ceilLayout(c);
    const o = L.R.to({ x: 0, y: 0 }),
      u = L.R.to({ x: 1, y: 0 });
    r = { R: L.R, rot: Math.atan2(u.y - o.y, u.x - o.x), bear: L.bear, base: L.base, lint: L.lint || [] };
    LAY.m.set(c.id, r);
  }
  return r;
}
/** Do a rectangle turned by the angle (centre c, half-sizes h along its axes u, v) and an axis-aligned box [x0, y0, x1, y1] overlap? (separating axes) */
function rectHitsBox(c, ux, uy, hu, hv, b) {
  const bx = (b[0] + b[2]) / 2,
    by = (b[1] + b[3]) / 2,
    ex = (b[2] - b[0]) / 2,
    ey = (b[3] - b[1]) / 2;
  const dx = c.x - bx,
    dy = c.y - by;
  const vx = -uy,
    vy = ux;
  if (Math.abs(dx) > ex + Math.abs(ux) * hu + Math.abs(vx) * hv) return false;
  if (Math.abs(dy) > ey + Math.abs(uy) * hu + Math.abs(vy) * hv) return false;
  if (Math.abs(dx * ux + dy * uy) > hu + ex * Math.abs(ux) + ey * Math.abs(uy)) return false;
  if (Math.abs(dx * vx + dy * vy) > hv + ex * Math.abs(vx) + ey * Math.abs(vy)) return false;
  return true;
}
/**
 * The profiles of a plasterboard ceiling a recessed spot cuts with its hole: [{ kind: 'base' | 'bear', a, b }] in the axes of the layout
 * (the framing of the hole is made there: ceiling-lights.js).
 */
export function spotCutHits(c, d, cut) {
  if (c.kind !== 'gkl') return [];
  const r = ceilBars(c);
  const q = r.R.to(d.p);
  const R = cut / 2 + 5;
  const out = [];
  for (const [a, b] of r.base) {
    if (Math.abs(q.y - a.y) < R + PP_HALF && q.x > Math.min(a.x, b.x) - R && q.x < Math.max(a.x, b.x) + R)
      out.push({ kind: 'base', a, b });
  }
  for (const [a, b] of r.bear) {
    if (Math.abs(q.x - a.x) < R + PP_HALF && q.y > Math.min(a.y, b.y) - R && q.y < Math.max(a.y, b.y) + R)
      out.push({ kind: 'bear', a, b });
  }
  // the lintels of a neighbouring spot
  for (const [a, b] of r.lint)
    if (
      q.x > Math.min(a.x, b.x) - R - (a.x === b.x ? PP_HALF : 0) &&
      q.x < Math.max(a.x, b.x) + R + (a.x === b.x ? PP_HALF : 0) &&
      q.y > Math.min(a.y, b.y) - R - (a.y === b.y ? PP_HALF : 0) &&
      q.y < Math.max(a.y, b.y) + R + (a.y === b.y ? PP_HALF : 0)
    )
      out.push({ kind: 'lint', a, b });
  return out;
}
/** Half-side of the framing of a hole that cuts a profile: the lintels ПП 60/27 lie on both sides of the hole, mm from its centre. */
const frameHalf = cut => cut / 2 + 40;
/**
 * What lies on the sheet round a spot, as boxes [x0, y0, x1, y1] in the axes of the layout: the profiles of the level of the sheet (the upper level of
 * П112 is above the clamps), without the pieces cut out by the framing of the hole, and the lintels of the framing.
 */
function seatObstacles(c, d, cut, clampTop) {
  const r = ceilBars(c),
    q = r.R.to(d.p),
    hits = spotCutHits(c, d, cut),
    s = frameHalf(cut);
  const out = [];
  const isHit = (k, a) => hits.some(h => h.kind === k && h.a === a);
  for (const [a, b] of r.bear) {
    const y0 = Math.min(a.y, b.y),
      y1 = Math.max(a.y, b.y);
    if (isHit('bear', a)) {
      // the profile is cut between the lintels
      if (y0 < q.y - s) out.push([a.x - PP_HALF, y0, a.x + PP_HALF, q.y - s]);
      if (y1 > q.y + s) out.push([a.x - PP_HALF, q.y + s, a.x + PP_HALF, y1]);
    } else out.push([a.x - PP_HALF, y0, a.x + PP_HALF, y1]);
  }
  // the base profiles of П112 lie on the bearing ones, 27 mm above the sheet: a clamp below that passes under them
  if (!(c.sys === 'П112' && clampTop < PP_H))
    for (const [a, b] of r.base) {
      const x0 = Math.min(a.x, b.x),
        x1 = Math.max(a.x, b.x);
      if (isHit('base', a)) {
        if (x0 < q.x - s) out.push([x0, a.y - PP_HALF, q.x - s, a.y + PP_HALF]);
        if (x1 > q.x + s) out.push([q.x + s, a.y - PP_HALF, x1, a.y + PP_HALF]);
      } else out.push([x0, a.y - PP_HALF, x1, a.y + PP_HALF]);
    }
  for (const [a, b] of r.lint) {
    const w = a.x === b.x ? PP_HALF : 0,
      h = PP_HALF - w;
    out.push([Math.min(a.x, b.x) - w, Math.min(a.y, b.y) - h, Math.max(a.x, b.x) + w, Math.max(a.y, b.y) + h]);
  }
  if (hits.length)
    for (const sg of [-1, 1]) out.push([q.x - s, q.y + sg * s - PP_HALF, q.x + s, q.y + sg * s + PP_HALF]);
  return { q, rot: r.rot, boxes: out };
}
/**
 * How a spot sits in its ceiling. { ck — the ceiling, th — the thickness the clamps lie on (null: no ceiling, the clamps hang free), top — the slab above
 * the face of the ceiling (the brackets of the hidden spot reach it), a — the angle of the clamps, reach — how far a clamp goes from the axis on the plan,
 * turn — the turn of the spot (rad, added to its own) that lays the clamps and the driver clear of the profiles, clash — no turn frees the clamps,
 * arms — the footprints of the clamps for the plan [[p0, p1]] in the axes of the spot before its own turn }. Nothing in the document is changed.
 */
export function spotSeat(d, lc) {
  const M = spotMeta(d.kind),
    ck = ceilAtPoint(d.p);
  const out = {
    ck,
    th: null,
    top: ck ? ck.gap || 100 : null,
    a: 0,
    reach: 0,
    turn: 0,
    clash: false,
    driverOn: false,
    arms: []
  };
  if (!M || !M.clamp) return out;
  const cl = M.clamp,
    cut = +(lc.cut || M.cut),
    dc = (cut - M.cut) / 2;
  out.th = !ck ? null : ck.kind === 'gkl' ? ceilTh(ck) : ck.kind === 'stretch' ? PLATFORM_TOP : null;
  out.a = clampAngle(cl, out.th);
  const r0 = cut / 2,
    r1 = cl.r + dc + cl.tip * Math.cos(out.a) + 1;
  out.reach = r1;
  const foot = t => cl.dirs.map(([x, y]) => [Math.atan2(y, x) + t, r0, r1]);
  out.arms = foot(0);
  if (ck && ck.kind === 'stretch') {
    // on the platform of a stretch ceiling the clamps lie diagonally, clear of its two hangers
    out.turn = Math.PI / 4;
    out.arms = foot(out.turn);
  }
  if (!ck || ck.kind !== 'gkl') return out;
  // the height of a clamp over the sheet where a profile can stand (beyond the hole): below its axis
  const O = seatObstacles(ck, d, cut, cl.z - out.th - 1);
  const base = (d.rot || 0) + O.rot;
  const hit = (ang, ra, rb, hw, off = 0) => {
    const ux = Math.cos(ang),
      uy = Math.sin(ang),
      m = (ra + rb) / 2;
    const c = { x: O.q.x + ux * m - uy * off, y: O.q.y + uy * m + ux * off };
    return O.boxes.some(b => rectHitsBox(c, ux, uy, (rb - ra) / 2, hw, b));
  };
  const armsFree = t => foot(t).every(([ang, ra, rb]) => !hit(base + ang, ra, rb, cl.w / 2 + CLEAR));
  const dr = M.driver && M.driver.box;
  const drvFree = t => !dr || !hit(base + t + Math.PI / 2, dr[1] + dc, dr[3] + dc, (dr[2] - dr[0]) / 2 + CLEAR, 0);
  const steps = [0];
  for (let k = 1; k <= 12; k++) steps.push(k * 15, -k * 15);
  let best = null,
    arms = null;
  for (const g of steps) {
    const t = (g * Math.PI) / 180;
    if (!armsFree(t)) continue;
    if (arms == null) arms = t;
    if (drvFree(t)) {
      best = t;
      break;
    }
  }
  if (best != null) out.turn = best;
  else if (arms != null) {
    out.turn = arms;
    out.driverOn = true;
  } else out.clash = true;
  out.arms = foot(out.turn);
  return out;
}
/** Radius of the real hole a spot makes in its ceiling (the sheet, the film), mm; 0 — none (a surface spot, the plaster light). */
export function spotHoleR(d, lc) {
  const M = spotMeta(d.kind);
  if (!M) return 0;
  if (M.kind === 'recessed') return +(lc.cut || M.cut) / 2;
  if (M.kind === 'hidden') return M.hole * ((+lc.dia || M.dia) / M.dia);
  return 0;
}
/** Stand-in while the file of the model is loading: the outline of the spot by its sizes. */
function spotStandIn(e, mb, c, z, M, col) {
  mb.tag('Спот');
  const r = (+c.dia || M.dia) / 2;
  if (M.kind === 'recessed') {
    mb.cyl(0, 0, z - M.rimT, z, r, col, 24);
    mb.cyl(0, 0, z, z + M.above, +(c.cut || M.cut) / 2 - 1, '#9aa1a9', 16);
  } else if (M.kind === 'surface') mb.cyl(0, 0, z - (+c.h || M.h), z, r, col, 24);
  else mb.cyl(0, 0, z, z + M.h, (M.size[1] / 2) * (r / (M.dia / 2)), '#eeeeea', 16);
  mb.tag('');
}
/**
 * 3D model of a spot (lspot, lspotS, lspotH) in the axes of the device (the axis of the spot is z, the face of the ceiling is at z): the parts of the
 * library model moved by the zones for the sizes of the element and painted by its options; three stages by the distance. c — the light options
 * (lcOf), pal — { lamp, refl } the colours of the lens and of the reflector. Returns false for another kind.
 */
export function spotMesh(e, mb, c, z, pal) {
  const M = spotMeta(e.kind);
  if (!M) return false;
  const m = libModel(SPOT_MODELS[e.kind]);
  const body = c.col || '#f4f8f4';
  if (!m) {
    spotStandIn(e, mb, c, z, M, body);
    return true;
  }
  const seat = spotSeat(e, c);
  const ct = Math.cos(seat.turn),
    st = Math.sin(seat.turn);
  const fin = (x, y, zz) => [x * ct - y * st, x * st + y * ct, z + zz];
  /** Zone map of a body of revolution: the middle is scaled, the wall is moved by dIn, the outer edge (beyond rim) by dOut. */
  const radial = (r0, rim, dIn, dOut) => (x, y, zz) => {
    const r = Math.hypot(x, y);
    if (r < 1e-6) return [x, y, zz];
    const k = r < r0 ? (r0 + dIn) / r0 : (r + (r > rim ? dOut : dIn)) / r;
    return [x * k, y * k, zz];
  };
  let maps, cols, flat;
  if (M.kind === 'recessed') {
    const dc = (+(c.cut || M.cut) - M.cut) / 2,
      dd = Math.max(dc - 2, (+(c.dia || M.dia) - M.dia) / 2);
    const rad = radial(M.zone.r0, M.zone.rim, dc, dd);
    const cl = M.clamp,
      ca = Math.cos(seat.a),
      sa = Math.sin(seat.a);
    const arm = i => {
      const [ux, uy] = cl.dirs[i];
      return (x, y, zz) => {
        // in the plane of the clamp: s — from the axis of the clamp outwards, t — up; turned down by the angle, then moved with the wall
        const s = x * ux + y * uy - cl.r,
          v = -x * uy + y * ux,
          t = zz - cl.z;
        const s2 = s * ca + t * sa + cl.r + dc,
          t2 = -s * sa + t * ca;
        return [s2 * ux - v * uy, s2 * uy + v * ux, cl.z + t2];
      };
    };
    const shift = i => (x, y, zz) => [x + cl.dirs[i][0] * dc, y + cl.dirs[i][1] * dc, zz];
    // the driver lies on the sheet (in the model — on a sheet of M.driver.th), the end of the lead goes down with it
    const dz = (seat.th == null ? M.driver.th : seat.th) - M.driver.th;
    const lead = (x, y, zz) => [x, y + dc, zz + (y > M.driver.drop ? dz : 0)];
    maps = {
      arm1: arm(0),
      arm2: arm(1),
      m_arm1: arm(0),
      m_arm2: arm(1),
      brk1: shift(0),
      brk2: shift(1),
      wire: lead,
      driver: lead,
      m_driver: lead,
      '': rad
    };
    cols = {
      rim: body,
      body,
      m_rim: body,
      m_body: body,
      f_rim: body,
      refl: pal.refl,
      ring: pal.refl,
      m_refl: pal.refl,
      lens: pal.lamp,
      m_lens: pal.lamp,
      f_lens: pal.lamp
    };
    flat = /^(fins|arm|m_arm|m_driver)/;
  } else if (M.kind === 'surface') {
    const rad = radial(M.zone.r0, 1e9, (+(c.dia || M.dia) - M.dia) / 2, 0),
      dh = (+c.h || M.h) - M.h;
    maps = {
      '': (x, y, zz) => {
        const p = rad(x, y, zz);
        if (zz < M.zone.z) p[2] -= dh;
        return p;
      }
    };
    cols = {
      case: body,
      plate: body,
      m_case: body,
      f_case: body,
      refl: pal.refl,
      ring: pal.refl,
      m_refl: pal.refl,
      lens: pal.lamp,
      m_lens: pal.lamp,
      f_lens: pal.lamp
    };
    flat = /^$/;
  } else {
    const k = (+c.dia || M.dia) / M.dia,
      B = M.bracket,
      up = Math.max(0, (seat.top == null ? B.top : seat.top) - B.top);
    const brk = i => (x, y, zz) => [
      x + B.dirs[i][0] * B.r * (k - 1),
      y + B.dirs[i][1] * B.r * (k - 1),
      zz + (zz > B.split ? Math.max(FILM, up) : FILM)
    ];
    // the housing stands on the film (2 mm in the 3D), the ring of the support is flush with its face from below
    const sup = (x, y, zz) => [x * k, y * k, zz - 0.3];
    maps = {
      brk1: brk(0),
      brk2: brk(1),
      support: sup,
      lens: sup,
      m_support: sup,
      m_lens: sup,
      f_support: sup,
      f_lens: sup,
      '': (x, y, zz) => [x * k, y * k, zz + FILM]
    };
    cols = { lens: pal.lamp, m_lens: pal.lamp, f_lens: pal.lamp };
    flat = /^(brk|flange|m_pot|f_pot)/;
  }
  const l0 = mb.lod();
  const cell = { p: [0, 0, z], r: 120 };
  const put = ids =>
    ids.forEach(id => {
      const f = maps[id] || maps[''];
      // the lens shines in its own colour, the steel of the clamps and of the brackets has an even sheen
      mb.surf(/lens$/.test(id) ? LIT : /^(brk|arm|m_arm)/.test(id) ? METAL : null);
      libModelPut(mb, m, [id], (x, y, zz) => fin(...f(x, y, zz)), false, cols[id], flat.test(id), { ownLod: true });
      mb.surf(null);
    });
  const ids = Object.keys(m.parts);
  mb.spot({ ...cell, k: 'spot', ...STAGE });
  mb.lod('n');
  put(ids.filter(i => !/^[mf]_/.test(i)));
  mb.lod('m');
  put(ids.filter(i => /^m_/.test(i)));
  // the far stage: the middle stage of a second cell that begins where the first one ends
  mb.spot({ ...cell, k: 'spot-far', a: STAGE.b, b: 1e9 });
  put(ids.filter(i => /^f_/.test(i)));
  mb.spot(null);
  mb.lod(l0);
  return true;
}
