/**
 * blocks/building/walls/frame-parts.js
 *
 * Knauf frame parts from manufacturer models: the sections of the profiles ПС / ПН / ПП / ПНП (models/src/building/profile, the
 * generator extrudes the section to any length, core/profile.js) and the U-shaped direct hanger (models/src/building/hanger).
 * Every function returns false while the model is not loaded (the load starts) — the caller then draws its simple stand-in.
 * Units: mm.
 */
import { modelTris, profileExtrude, profileInfo, profileReady, trisPut } from '../../../core/profile.js';
import { ROD_EYE_H } from './profile-stock.js';

/**
 * Ids of the models of the frame (SolidCraft, tools/sc-profiles.py; the sections from the drawings of the owner, models/src/building/profile/gp-*):
 * per kind the marks by the nominal width of the web, mm → id; the model of the nearest mark is taken and the web is widened to the cavity (`widen`).
 */
const FRAME_MODELS = {
  ps: 'gp-ps-50x50',
  pn: 'gp-pn-50x40',
  pp: 'gp-pp-60x27',
  pnp: 'gp-pn-28x27',
  hanger: 'gp-hanger-u',
  crab: 'gp-crab-pp',
  clamp: 'gp-clamp-hanger',
  rod: 'gp-rod-eye',
  cross2: 'gp-cross-2l',
  fast: 'gp-fasteners'
};
/** Models of the stud ПС and the track ПН by the nominal web, mm (ПС 65 / ПН 65: the web is the mark, the drawing has no section of it). */
const PS_BY_W = { 50: 'gp-ps-50x50', 65: 'gp-ps-65x50', 75: 'gp-ps-75x50', 100: 'gp-ps-100x50' };
const PN_BY_W = { 50: 'gp-pn-50x40', 65: 'gp-pn-65x40', 75: 'gp-pn-75x40', 100: 'gp-pn-100x40' };
/** Distance between the legs of the hanger model (the base 60 − 2 × 1 mm) and its leg height, mm. */
const HANGER_W = 58;
export const HANGER_H = 120;
/** Side of the cell (mm) of the small parts of a frame and the sizes (mm) of their near and middle zones (core/mesh.js `spot`): near up to ≈4 m from the cell, the silhouettes up to ≈14 m. */
const FP_CELL = 1500;
const FP_ZONE = { a: 110, b: 400 };
/** The cell of the detail that detPut builds now. */
let cellNow = null;
/**
 * Builds a fastening or a connector of the frame (a hanger, a clamp, a crab, a rod) in three stages: `near` draws the model, `mid` — its silhouette (the part `mid`),
 * from afar there is nothing. p — its place; the parts of one cell of FP_CELL mm go into common meshes, so a ceiling costs a few draw calls. The stages are switched
 * by the cell (view3d/scene.js lodApply). near() returns false while the models are not loaded: nothing is drawn, the caller draws its stand-in.
 */
function detPut(mb, p, near, mid) {
  const c = v => (Math.floor(v / FP_CELL) + 0.5) * FP_CELL,
    z = Math.round(p[2] / 300) * 300,
    q = [c(p[0]), c(p[1]), z];
  const l0 = mb.lod();
  cellNow = { k: q.join(','), p: q, r: FP_CELL * 0.71, ...FP_ZONE };
  mb.spot(cellNow);
  mb.lod('n');
  const ok = near();
  if (ok) {
    mb.lod('m');
    mid();
  }
  mb.lod(l0);
  mb.spot(null);
  mb.tag('');
  return ok;
}
/** Parts of a model by their names, or null while the model is not loaded. */
function modelParts(id, names) {
  const r = names.map(n => modelTris(id, n));
  return r.every(Boolean) ? r : null;
}
/** Frame of a part: the origin o, the unit axis `up` (z of the model) and x of the model along `ex`. */
function frameOf(o, ex, up) {
  return {
    o,
    x: ex,
    y: [up[1] * ex[2] - up[2] * ex[1], up[2] * ex[0] - up[0] * ex[2], up[0] * ex[1] - up[1] * ex[0]],
    z: up
  };
}
/** Heads of screws and dowels: triangles without the feature lines (the lines of a head of 7 mm only blacken it), in the cell of detPut. */
function headPut(mb, q, f, tag) {
  mb.spot({ ...cellNow, k: cellNow.k + ',h', lines: false });
  trisPut(mb, q, f, tag);
  mb.spot(cellNow);
}
/** Puts the head of a fastener (`ln`, `anchor`, `nail` of gp-fasteners) at the point p, `up` — out of the surface; tag — name of the part. */
function fastPut(mb, kind, p, up, tag) {
  const q = modelTris(FRAME_MODELS.fast, kind);
  if (q) headPut(mb, q, frameOf(p, Math.abs(up[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], up), tag);
}
/** Nearest model of a table by the web width w. */
const nearestMark = (T, w) =>
  T[
    Object.keys(T)
      .map(Number)
      .reduce((a, k) => (Math.abs(k - w) < Math.abs(a - w) ? k : a), 50)
  ];
/** Cache key part of the frame drawings: which of the models are loaded (the drawing changes when one arrives). */
const frameModelsKey = () =>
  [...Object.values(FRAME_MODELS), ...Object.values(PS_BY_W), ...Object.values(PN_BY_W)].map(id => profileReady(id));
/** Web width of the model of a mark (outer, from the drawing): ПС 50 → 50, 65 → 65, 75 → 74, 100 → 99; ПН 51 / 65 / 75 / 100. */
const WEB = {
  'gp-ps-50x50': 50,
  'gp-ps-65x50': 64,
  'gp-ps-75x50': 74,
  'gp-ps-100x50': 99,
  'gp-pn-50x40': 51,
  'gp-pn-65x40': 65,
  'gp-pn-75x40': 75,
  'gp-pn-100x40': 100
};
/** Thickness of the steel, mm (the names of Knauf «…х0,6»; checked by the mass of 1 m of the table). */
const T_ST = 0.6;
/**
 * Stud ПС: web on the plane x (flanges go to dir = ±1), across the cavity y0…y1 (web outer width = the inner width of the track),
 * along z from z0 to z1. tag — name of the part. A stud with a narrower web (nested one) — opt.nest, mm.
 */
export function studPut(mb, x, dir, y0, y1, z0, z1, tag, nest = 0) {
  const yc = (y0 + y1) / 2;
  const id = nearestMark(PS_BY_W, y1 - y0);
  // the web of the stud = the inner width of the track (the cavity − 2 × steel), the nested stud is narrower by `nest`
  return profileExtrude(mb, id, (s, u, v) => [x + dir * v, yc + u, z0 + s], 0, z1 - z0, {
    tag,
    far: true,
    flat: true,
    widen: y1 - y0 - 2 * T_ST - nest - WEB[id]
  });
}
/**
 * Track ПН: web on the plane z (up — flanges upwards from z, otherwise downwards), the cavity y0…y1 across (web outer width = y1 − y0),
 * along x from x0 to x1.
 */
export function trackPut(mb, x0, x1, y0, y1, z, up, tag) {
  if (x1 - x0 < 1) return true;
  const yc = (y0 + y1) / 2;
  const id = nearestMark(PN_BY_W, y1 - y0);
  return profileExtrude(mb, id, (s, u, v) => [x0 + s, yc + u, up ? z + v : z - v], 0, x1 - x0, {
    tag,
    far: true,
    flat: true,
    widen: y1 - y0 - WEB[id]
  });
}
/** Ceiling profile ПП 60/27 along a line: web at z, flanges up, the axis at (x, y) → (x2, y2), tag — name of the part. */
export function ceilProfPut(mb, x, y, x2, y2, z, tag) {
  const L = Math.hypot(x2 - x, y2 - y) || 1,
    ex = (x2 - x) / L,
    ey = (y2 - y) / L;
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [x + ex * s - ey * u, y + ey * s + ex * u, z + v], 0, L, {
    tag,
    far: true,
    flat: true
  });
}
/**
 * Edge track ПНП 28/27 of a ceiling in the frame of the edge (x along the edge, y into the room): the web stands on the wall (y = 0),
 * the flanges 27 mm into the room, the lower flange carries the sheet at z0 (the web is 28 high).
 */
export function ceilTrackPut(mb, L, z0, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [s, v, z0 + 14 + u], 0, L, { tag, far: true, flat: true });
}
/** Shapes of the hanger cut to a length, kept with the triangles of the model: triangles → Map('length|width' → triangles). */
const LEG_CUTS = new WeakMap();
/** Triangles [a, b, c] cut by the plane z = h: the part below stays. */
function legCut(t, h) {
  const out = [];
  for (const tr of t) {
    const P = [];
    for (let i = 0; i < 3; i++) {
      const a = tr[i],
        b = tr[(i + 1) % 3];
      if (a[2] <= h) P.push(a);
      if (a[2] <= h !== b[2] <= h) {
        const k = (h - a[2]) / (b[2] - a[2]);
        P.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, h]);
      }
    }
    for (let i = 1; i + 1 < P.length; i++) out.push([P[0], P[i], P[i + 1]]);
  }
  return out;
}
/** The hanger bent to the size: w — between the legs (a wider one moves the legs apart, a narrower one squeezes the base), len — the length of the legs (a shorter one is cut off, a longer one stretched). */
function hangerShape(q, w, len) {
  let M = LEG_CUTS.get(q.t);
  if (!M) LEG_CUTS.set(q.t, (M = new Map()));
  const k = Math.round(w * 10) + '|' + Math.round(len * 10);
  if (!M.has(k)) {
    const dx = w >= HANGER_W ? (w - HANGER_W) / 2 : 0,
      kx = w >= HANGER_W ? 1 : w / HANGER_W,
      kz = Math.max(1, len / HANGER_H);
    const t = (len < HANGER_H ? legCut(q.t, len) : q.t).map(tr =>
      tr.map(([x, y, z]) => [x * kx + (Math.abs(x) > 29.9 ? Math.sign(x) * dx : 0), y, z > 2 ? z * kz : z])
    );
    if (M.size > 200) M.clear();
    M.set(k, { ...q, t });
  }
  return M.get(k);
}
/**
 * Direct hanger (U), bent in place: the base lies on the plane of the fixing (the slab, the base wall) with its middle at o, the legs go from it along the unit
 * vector `up`, the base runs along `ex`, the strap is 30 mm wide along `ew`. opt: w — the clear distance between the legs (60.4 for ПП 60/27), len — the length of the legs
 * to the web of the profile (the rest of the 120 mm leg is cut off), fix — name of the dowels through the holes Ø6 at ±23 (none without it), screws — the height of
 * the flange (mm) that takes two self-tapping screws from each leg, into the holes nearest to the middle of the flange (none without it). Returns false while the models are not loaded.
 */
export function hangerPut(mb, o, ex, ew, up, opt) {
  const { w, len, fix, screws } = opt;
  const f = { o, x: ex, y: ew, z: up };
  const at = (x, y, z) => [0, 1, 2].map(k => o[k] + ex[k] * x + ew[k] * y + up[k] * z);
  const q = modelParts(FRAME_MODELS.hanger, ['hanger', 'mid']);
  if (!q || !modelTris(FRAME_MODELS.fast, 'ln')) return false;
  return detPut(
    mb,
    o,
    () => {
      trisPut(mb, hangerShape(q[0], w, len), f);
      if (fix) for (const x of [-23, 23]) fastPut(mb, 'anchor', at(x, 0, 1), up, fix);
      if (screws) {
        const m = (profileInfo(FRAME_MODELS.hanger) || {}).meta || {};
        for (const [y, z0] of [
          [m.holeY, m.holeA],
          [-m.holeY, m.holeB]
        ]) {
          let best = null;
          for (let i = 0; i < 10; i++) {
            const z = z0 + m.pitch * i;
            if (z < len - screws + 3 || z > len - 4) continue;
            if (best == null || Math.abs(z - len + screws / 2) < Math.abs(best - len + screws / 2)) best = z;
          }
          if (best != null)
            for (const s of [-1, 1])
              fastPut(
                mb,
                'ln',
                at(s * (w / 2 + 1), y, best),
                ex.map(v => v * s)
              );
        }
      }
      return true;
    },
    () => trisPut(mb, hangerShape(q[1], w, len), f)
  );
}
/**
 * Lining profile ПП 60/27 standing in a cavity (the wall build-up sample): the web (60 wide along x, centre xc) lies on the plane y0,
 * the flanges go 27 mm to dir = ±1, the profile runs along z from z0 to z1.
 */
export function liningProfPut(mb, xc, y0, dir, z0, z1, tag) {
  return profileExtrude(mb, FRAME_MODELS.pp, (s, u, v) => [xc + u, y0 + dir * v, z0 + s], 0, z1 - z0, {
    tag,
    far: true,
    flat: true
  });
}
/** Lining track ПНП 28/27 on the floor: the web (28 wide across, centre yc) on the plane z, the flanges 27 mm up, along x from x0 to x1. */
export function liningTrackPut(mb, x0, x1, yc, z, tag) {
  return profileExtrude(mb, FRAME_MODELS.pnp, (s, u, v) => [x0 + s, yc + u, z + v], 0, x1 - x0, {
    tag,
    far: true,
    flat: true
  });
}
/**
 * One-level connector «краб» (the drawing of ООО «Металлист») as it stands on the crossing of two ПП: the middle of the plate over the point (x, y), its underside on the
 * plane z (the flange edges of the profiles), the ears bent down along the flanges with one screw LN in each (opt.screws === false — punched, without screws).
 * Returns false while the model is not loaded.
 */
export function crabPut(mb, x, y, z, opt = {}) {
  const q = modelParts(FRAME_MODELS.crab, ['crab', 'screws', 'mid']);
  if (!q) return false;
  const f = { o: [x, y, z], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  return detPut(
    mb,
    f.o,
    () => (trisPut(mb, q[0], f), opt.screws !== false && headPut(mb, q[1], f), true),
    () => trisPut(mb, q[2], f)
  );
}
/** Two-level connector of the frame П112 on the crossing of two ПП at (x, y): the plane of the joint of the profiles is z, the upper profile runs along the unit vector (dx, dy), the hooks hold the lower one. False while the model is not loaded. */
export function cross2Put(mb, x, y, z, dx, dy) {
  const q = modelParts(FRAME_MODELS.cross2, ['cross', 'mid']);
  if (!q) return false;
  const f = { o: [x, y, z], x: [dx, dy, 0], y: [-dy, dx, 0], z: [0, 0, 1] };
  return detPut(
    mb,
    f.o,
    () => (trisPut(mb, q[0], f), true),
    () => trisPut(mb, q[1], f)
  );
}
/** Lift of the clamp over the web of the profile, mm: the slots of its head (20.6…23) hold the edge of the lip of ПП 60/27 (23.6) from below. */
const CLAMP_UP = 3;
/** The lower end of the rod in the clamp over the bottom of its head, mm: 4 mm under the hole of the lower wing (44, by the scheme of the table). */
const ROD_LOW = 40;
/**
 * Hanger with a clamp for ПП 60×27 (the schemes of the table) on a rod: (x, y) — the axis of the rod, z — the web of the profile, (dx, dy) — the unit vector along the profile (the
 * plate stands across it). Returns false while the model is not loaded.
 */
export function clampPut(mb, x, y, z, dx, dy) {
  const q = modelParts(FRAME_MODELS.clamp, ['plate', 'spring', 'mid']);
  if (!q) return false;
  const f = { o: [x, y, z + CLAMP_UP], x: [dx, dy, 0], y: [-dy, dx, 0], z: [0, 0, 1] };
  return detPut(
    mb,
    f.o,
    () => (trisPut(mb, q[0], f), trisPut(mb, q[1], f), true),
    () => trisPut(mb, q[2], f)
  );
}
/**
 * Rod Ø4 with an eye from the slab (the top of the eye at zTop) down through the wings of the clamp that stands on the web zWeb: the model gives the eye and a 50 mm stub, the
 * rest is a tube. Returns false while the model is not loaded (the caller draws a plain tube).
 */
export function rodPut(mb, x, y, zTop, zWeb) {
  const H = 50 + ROD_EYE_H, // the model: the stub 50 + the drop-shaped eye
    q = modelParts(FRAME_MODELS.rod, ['eye', 'mid']),
    zLow = zWeb + CLAMP_UP + ROD_LOW;
  if (!q) return false;
  const f = { o: [x, y, zTop - H], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const bar = n => zTop - H > zLow + 0.5 && mb.tube([x, y, zLow], [x, y, zTop - H], 2, '#9aa1a9', n);
  return detPut(
    mb,
    [x, y, zWeb],
    () => (trisPut(mb, q[0], f), mb.smooth(true), bar(6), mb.smooth(false), true),
    () => (trisPut(mb, q[1], f), bar(3))
  );
}
/** Dowel-nail of the edge track of a ceiling at the point p of the web, `n` — the unit vector from the wall into the room, tag — name of the part. */
export function trackNailPut(mb, p, n, tag) {
  if (!modelTris(FRAME_MODELS.fast, 'nail')) return false;
  return detPut(
    mb,
    p,
    () => (fastPut(mb, 'nail', p, n, tag), true),
    () => {}
  );
}
