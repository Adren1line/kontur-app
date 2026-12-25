/**
 * core/profile
 *
 * Parametric linear parts from manufacturer models («профиль-сечение»): only the cross-section is taken from the model
 * (an outline with grooves and holes + the end cap), the generator extrudes it to any length; fittings (the connecting
 * angle) are placed into the joints as ordinary model parts. Also the specification rows of such a profile: metres, stock
 * bars of the model length with a cutting plan, fittings. The library of models (blocks/catalog/model-lib.js) registers
 * itself here with profileSource(), so the building and plumbing blocks use profiles without importing the catalog.
 * Units: mm; the axes of a section are the axes of the model (axis: 'z' — the bar runs along Z, the section lies in X–Y).
 */
import { meshState } from './mesh.js';

/** Source of the models (set by catalog/model-lib.js): info(id) — record of the database, model(id) — decoded model or null, put — places parts, def(brand, type) — id of the default model. */
const SRC = {
  info: () => null,
  model: () => null,
  ready: () => false,
  put: () => {},
  def: () => null,
  list: () => []
};
/** Registers the source of the models (called by the library of models when it loads). */
export function profileSource(o) {
  Object.assign(SRC, o);
}
/** Id of the default profile model of a brand (e.g. 'tece-9000000') or null. */
export function profileId(brand = 'TECE') {
  return SRC.def('profile', brand);
}
/** Id of the default connecting angle model of a brand (e.g. 'tece-9010002') or null. */
export function angleId(brand = 'TECE') {
  return SRC.def('bracket', brand);
}
/**
 * Record of the first model of a section and type whose `meta` matches: every key of `match` equals the value in the meta, or (when the
 * meta value is an array) contains it. Models of one family are chosen by data this way (e.g. the track profile by `{ kind: 'track', mount,
 * systems: kind }`), the generator holds no ids. null when there is none.
 */
export function profileFind(section, type, match) {
  const eq = (v, w) => (Array.isArray(v) ? v.includes(w) : v === w);
  return SRC.list(section, type).find(r => Object.entries(match).every(([k, w]) => r.meta && eq(r.meta[k], w))) || null;
}
/** Database record of a profile or fitting model (article, name, section size, inertia …) or null. */
export function profileInfo(id) {
  return (id && SRC.info(id)) || null;
}
/** Starts the load of the geometry of a model (once) and tells whether it is ready: the generator that waits for a model asks with this. */
export function profileLoad(id) {
  return !!id && !!SRC.model(id);
}
/** True when the geometry of the model is loaded (for the cache keys of the 3D items; no load is started). */
export function profileReady(id) {
  return !!id && SRC.ready(id);
}
/**
 * Properties of the section of a profile model for the strength checks: { w, h, t, I, W, Ib, Wb, kg } — size across and
 * along v, an equivalent wall (area / perimeter-free estimate is not used: the real area gives the mass), inertia about the
 * two axes (mm⁴), section moduli (mm³), mass per metre (kg). null when the model has no section.
 */
export function profileProps(id) {
  const p = (profileInfo(id) || {}).profile;
  if (!p) return null;
  return {
    h: p.h,
    b: p.w,
    t: 1,
    I: p.Iu,
    W: p.Iu / (p.h / 2),
    Ib: p.Iv,
    Wb: p.Iv / (p.w / 2),
    kg: p.A * 7.85e-3
  };
}
/**
 * Extrudes the section of a profile model along a line: map(s, x, y) gives the 3D point of the section point (x, y) at the distance s;
 * the bar runs from s0 to s1; both ends are closed with the cap of the model. Returns false while the model is not loaded
 * (the caller draws the procedural stand-in and the load is started) — true when the profile is built.
 * opt.tag — name of the part instead of the one in the model (the parts list, e.g. «Стойки ПС 75/50»); opt.widen — mm added to the
 * width of the section across (x): the two halves of the section move apart by half of it each, the shape of the edges (flanges,
 * grooves) stays — the same profile family at another web width (ПС 50 → 75 / 100, ПН 50/40 → 75/40). opt.col — colour instead of the
 * one of the model (a white track); opt.open0 / opt.open1 — no cap at the start / end of the bar (a joint with the next bar: the
 * channel goes on). map may shift the ends along the run by the section coordinate (a mitre joint): it is called with s0 and s1 only.
 * opt.flat — flat faces: a light section (the profiles of a plasterboard frame, 12–40 points) whose bends are single edges: smoothing would spread the shade of a bend over the whole web.
 * opt.far — level of detail (lod2): the bar is near-only ('n') and from afar it is a plain box around its section (a stand-in 'f', the
 * same tag and colour); the bars of one object are switched together by the distance to it (view3d/scene.js lodApply).
 */
export function profileExtrude(mb, id, map, s0, s1, opt = {}) {
  const m = id && SRC.model(id);
  const pr = m && m.profile;
  if (!pr) return false;
  const ch = (m.parts[pr.part] || [])[0];
  if (!ch) return false;
  const ui = 'xyz'.indexOf(pr.axis);
  const iu = (ui + 1) % 3,
    iv = (ui + 2) % 3;
  const O = map(0, 0, 0),
    eu = map(0, 1, 0).map((x, k) => x - O[k]),
    ev = map(0, 0, 1).map((x, k) => x - O[k]),
    es = map(1, 0, 0).map((x, k) => x - O[k]);
  const trip =
    (eu[1] * ev[2] - eu[2] * ev[1]) * es[0] +
    (eu[2] * ev[0] - eu[0] * ev[2]) * es[1] +
    (eu[0] * ev[1] - eu[1] * ev[0]) * es[2];
  const flip = trip < 0 !== s1 < s0; // a mirrored map or a reversed run turns the faces inside out
  const col = opt.col || ch.col;
  const T = (a, b, c) => (flip ? mb.tri3(col, a, c, b, ch.op) : mb.tri3(col, a, b, c, ch.op));
  const wd = (+opt.widen || 0) / 2;
  const uv = i => {
    const a = ch.v[i * 3 + iu];
    return [wd && a ? a + (a > 0 ? wd : -wd) : a, ch.v[i * 3 + iv]];
  };
  const lod0 = opt.far && mb.lod ? mb.lod() : null,
    // a phone (meshState.lite) builds no near-only part: the section itself (12–40 points) is drawn at any distance, without the far box
    split = !!(opt.far && mb.lod && !lod0 && !meshState.lite);
  if (split) mb.lod('n');
  mb.smooth(!opt.flat);
  mb.tag(opt.tag || ch.tag);
  for (const L of pr.loops)
    for (let k = 0; k < L.length; k++) {
      const a = uv(L[k]),
        b = uv(L[(k + 1) % L.length]);
      const A0 = map(s0, a[0], a[1]),
        B0 = map(s0, b[0], b[1]),
        A1 = map(s1, a[0], a[1]),
        B1 = map(s1, b[0], b[1]);
      T(A0, B0, B1);
      T(A0, B1, A1);
    }
  // the caps (the end «заглушки»): the triangles of the model, the near end faces against the run
  const sgn = (() => {
    const [p, q, r] = [0, 1, 2].map(k => uv(ch.i[k]));
    return (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]) > 0 ? 1 : -1;
  })();
  for (let t = 0; t < ch.i.length; t += 3) {
    const p = [0, 1, 2].map(k => uv(ch.i[t + k]));
    const n0 = p.map(q => map(s0, q[0], q[1])),
      n1 = p.map(q => map(s1, q[0], q[1]));
    if (sgn > 0) {
      if (!opt.open0) T(n0[0], n0[2], n0[1]);
      if (!opt.open1) T(n1[0], n1[1], n1[2]);
    } else {
      if (!opt.open0) T(n0[0], n0[1], n0[2]);
      if (!opt.open1) T(n1[0], n1[2], n1[1]);
    }
  }
  mb.smooth(false);
  if (split) {
    // the stand-in for the far view: the box of the section along the whole run (the faces turn with the same flip as the bar)
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const L of pr.loops)
      for (const i of L) {
        const q = uv(i);
        u0 = Math.min(u0, q[0]);
        u1 = Math.max(u1, q[0]);
        v0 = Math.min(v0, q[1]);
        v1 = Math.max(v1, q[1]);
      }
    const Q = (s, u, v) => map(s, u, v);
    const quad = (a, b, c, d) => {
      T(a, b, c);
      T(a, c, d);
    };
    mb.lod('f');
    // right-handed frame (s, u, v): u × v = s, v × s = u, s × u = v
    quad(Q(s1, u0, v0), Q(s1, u1, v0), Q(s1, u1, v1), Q(s1, u0, v1));
    quad(Q(s0, u0, v1), Q(s0, u1, v1), Q(s0, u1, v0), Q(s0, u0, v0));
    quad(Q(s0, u1, v0), Q(s0, u1, v1), Q(s1, u1, v1), Q(s1, u1, v0));
    quad(Q(s1, u0, v0), Q(s1, u0, v1), Q(s0, u0, v1), Q(s0, u0, v0));
    quad(Q(s0, u0, v1), Q(s1, u0, v1), Q(s1, u1, v1), Q(s0, u1, v1));
    quad(Q(s1, u0, v0), Q(s0, u0, v0), Q(s0, u1, v0), Q(s1, u1, v0));
    mb.lod('');
  }
  mb.tag('');
  return true;
}
/**
 * Seat of the connecting angle in the model's own axes, from the ports of the model: { c: [x, y, z] } — the point where the face
 * of the profile A (port faceA, plane z = const, dir into the profile) meets the face of the profile B (port faceB, plane
 * y = const); x of the anchor is the middle of the width. null when the model has no faceA / faceB. The lugs (ports lugA1/2,
 * lugB1/2) go 4.5 mm behind these faces, into the corner grooves of the profile; the body stays on the free side.
 */
function angleSeat(m) {
  const fa = ((m && m.ports) || []).find(q => q.id === 'faceA'),
    fb = ((m && m.ports) || []).find(q => q.id === 'faceB');
  return fa && fb ? { c: [fa.p[0], fb.p[1], fa.p[2]] } : null;
}
/**
 * Puts the connecting angle into a joint: P — the point where the face of the profile A meets the face of the profile B,
 * ey — the unit vector along A towards B, ez — the unit vector along B on the side where the web of the angle is (the angle
 * lies on the face of A that faces ez). The anchor is the meeting of the two face ports (faceA, faceB) of the model: the body
 * of the angle stays outside both profiles, its lugs go through the faces into the corner grooves of A and B. Returns false
 * while the model is not loaded.
 */
export function profileAngle(mb, id, P, ey, ez) {
  const m = id && SRC.model(id);
  const c = angleSeat(m);
  if (!c) return false;
  const ex = [ey[1] * ez[2] - ey[2] * ez[1], ey[2] * ez[0] - ey[0] * ez[2], ey[0] * ez[1] - ey[1] * ez[0]];
  SRC.put(mb, m, Object.keys(m.parts), (x, y, z) =>
    [0, 1, 2].map(k => P[k] + (x - c.c[0]) * ex[k] + (y - c.c[1]) * ey[k] + (z - c.c[2]) * ez[k])
  );
  return true;
}
/**
 * Puts a whole model (all its parts) of the library into a mesh builder: map(x, y, z) places a point of the model (axes of the model
 * after its origin), flip reverses the winding (a mirroring map). For a fitting that is drawn by the building blocks (the direct
 * hanger of a frame). Returns false while the model is not loaded (the load starts).
 */
function modelPlace(mb, id, map, flip = false) {
  const m = id && SRC.model(id);
  if (!m) return false;
  SRC.put(mb, m, Object.keys(m.parts), map, flip);
  return true;
}
/** Decoded triangles of the models taken apart by parts, kept with the model: model → { part: [chunk] }. */
const TRIS = new WeakMap();
/**
 * The triangles of a part of a model for a fitting that is repeated many times (a connector, a hanger, a screw of a frame): { col, tag, t } — t is a list of
 * triangles [[x, y, z] × 3] in the axes of the model, one for all the copies (do not change it). null while the model is not loaded (the load starts) or has no such part.
 */
export function modelTris(id, part) {
  const m = id && SRC.model(id);
  const list = m && m.parts[part];
  if (!list || !list.length) return null;
  let c = TRIS.get(m);
  if (!c) TRIS.set(m, (c = {}));
  if (!c[part]) {
    const t = [];
    for (const ch of list) {
      const p = i => [ch.v[i * 3], ch.v[i * 3 + 1], ch.v[i * 3 + 2]];
      for (let i = 0; i < ch.i.length; i += 3) t.push([p(ch.i[i]), p(ch.i[i + 1]), p(ch.i[i + 2])]);
    }
    c[part] = { col: list[0].col, tag: list[0].tag, t };
  }
  return c[part];
}
/**
 * Puts a list of model triangles (modelTris) into a mesh builder in the frame { o, x, y, z } (the origin and the three axes, mm; the lengths of the axes scale):
 * the winding is turned over by a mirrored frame. tag — name of the part instead of the one of the model.
 */
export function trisPut(mb, q, { o, x, y, z }, tag) {
  const P = p => [0, 1, 2].map(k => o[k] + x[k] * p[0] + y[k] * p[1] + z[k] * p[2]);
  const det =
    x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
  mb.tag(tag || q.tag);
  mb.smooth(true);
  for (const [a, b, c] of q.t) det < 0 ? mb.tri3(q.col, P(a), P(c), P(b)) : mb.tri3(q.col, P(a), P(b), P(c));
  mb.smooth(false);
}
/** Cutting plan: the pieces (mm) go into stock bars of the given length (first fit decreasing, 3 mm per cut); pieces longer than a bar are split. Returns [[lengths of a bar]]. */
function profileBars(pieces, stock = 4500) {
  const KERF = 3;
  const P = [];
  for (const L of pieces) {
    let r = L;
    while (r > stock) (P.push(stock), (r -= stock));
    if (r > 0.5) P.push(r);
  }
  P.sort((a, b) => b - a);
  const bars = [];
  for (const p of P) {
    const b = bars.find(x => x.left >= p + KERF);
    if (b) (b.cut.push(p), (b.left -= p + KERF));
    else bars.push({ cut: [p], left: stock - p - KERF });
  }
  return bars.map(b => b.cut);
}
/**
 * Specification rows of the profile parts of one element: [[key, name, q, unit, extra]] — metres of the profile, the stock bars
 * (the quantity is counted over all the pieces of the table, see profileRowPut) and the connecting angles (pieces).
 * lens — lengths of the pieces (mm), angles — number of the connecting angles.
 */
export function profileSpecRows(lens, angles) {
  const p = profileInfo(profileId()),
    a = profileInfo(angleId());
  const stock = ((p || {}).profile || {}).len || 4500;
  const nm = p ? `${p.art} ${p.name}` : 'TECEprofil';
  const sec = p && p.profile ? `${p.profile.w}×${p.profile.h}` : '33×33';
  const m = lens.reduce((s, x) => s + x, 0) / 1000;
  const rows = [];
  if (lens.length) {
    rows.push(['tece-p', `${nm} — профиль ${sec} оцинкованный, м`, m, 'м']);
    rows.push(['tece-w', `${nm} — хлыст ${stock / 1000} м (с раскроем), шт`, 0, 'шт', { pcs: lens, stock }]);
  }
  if (angles > 0) rows.push(['tece-c', a ? `${a.art} ${a.name}` : 'Соединительный уголок TECEprofil', angles, 'шт']);
  return rows;
}
/**
 * Puts one row of profileSpecRows (or an ordinary [key, name, q, unit] row) through put(section, key, {name, u}, f); the rows with
 * pieces accumulate them, and their quantity is the number of stock bars of the cutting plan over all the pieces.
 */
export function profileRowPut(put, section, [k, n, q, u, x], id) {
  put(section, k, { name: n, u: u || 'шт' }, r => {
    if (x && x.pcs) {
      r.pcs = (r.pcs || []).concat(x.pcs);
      r.q = profileBars(r.pcs, x.stock).length;
    } else r.q += q ?? 1;
    // x.lib — the id of the library model of the row: the specification draws its miniature from the geometry of that model
    if (x && x.lib) r.lib = x.lib;
    r.ids.push(id);
  });
}
