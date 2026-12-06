/**
 * blocks/finishes/evroplast
 *
 * Library of cornice, plinth and molding sections of Evroplast (from DXF, tools/evroplast-profiles.js): read-only profiles of the kind «trim»
 * that are not stored in the project — an element keeps only the id `ev_<article>`. Used by the plinth / profile tool, moldings and the
 * «Профили…» window; the data are in evroplast-db.js (generated).
 */
import { profLibAdd } from '../building/index.js';
import { esc } from '../uikit/index.js';
import { EVROPLAST_ORN, EVROPLAST_ROWS } from './evroplast-db.js';

/** Names of the groups of the library in lists: cornices (corner wall–ceiling), plinths (corner wall–floor) and moldings (the plane of the wall: x = 0 — the wall, y — along the wall, up). */
const EVR_GROUP = 'Европласт · Карнизы';
const EVR_GROUP_PL = 'Европласт · Плинтусы';
const EVR_GROUP_ML = 'Европласт · Молдинги';
/** Profiles of the library (objects of the kind «trim» with the fields art, brand, series, h, d, len, mat, flex, url, src). */
export const EVR_PROFILES = EVROPLAST_ROWS.map(([art, name, series, h, d, len, mat, flex, url, src, flat, pl]) => {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  return {
    id: 'ev_' + art,
    kind: 'trim',
    name,
    color: '#f1f0ea',
    pts,
    an: { W: [0, 0] },
    group: pl === 2 ? EVR_GROUP_ML : pl ? EVR_GROUP_PL : EVR_GROUP,
    zone: pl === 2 ? 'wall' : pl ? 'floor' : 'ceil',
    lib: 'evroplast',
    art,
    brand: 'Европласт',
    series,
    h,
    d,
    len,
    mat,
    flex: !!flex,
    url,
    src,
    orn: !!EVROPLAST_ORN[art]
  };
});
profLibAdd(EVR_PROFILES);
/** Library profiles whose article or name contains the text (case-insensitive); an empty text gives all of them. */
export function evrFind(q) {
  const t = String(q || '')
    .trim()
    .toLowerCase();
  return EVR_PROFILES.filter(p => !t || p.art.toLowerCase().includes(t) || p.name.toLowerCase().includes(t));
}
/** The library profile of an article typed by the user («1.50.162», «1.50.130f»), or undefined. */
const evrByArt = s =>
  EVR_PROFILES.find(
    p =>
      p.art.toLowerCase() ===
      String(s || '')
        .trim()
        .toLowerCase()
  );
/** SVG miniature of a section (X from the wall to the right, Y from the ceiling down; the wall and the ceiling are drawn as lines; a molding stands upright, only the wall is drawn); w, h — box in px. */
export function evrThumb(p, w = 56, h = 40) {
  if (p.zone === 'wall') {
    const xs = p.pts.map(q => q[0]),
      ys = p.pts.map(q => q[1]);
    const W = Math.max(...xs, 1),
      H = Math.max(...ys, 1);
    const k = Math.min((w - 6) / W, (h - 6) / H);
    const oy = h - 3 - H * k;
    const d =
      p.pts.map((q, i) => `${i ? 'L' : 'M'}${(3 + q[0] * k).toFixed(1)} ${(oy + (H - q[1]) * k).toFixed(1)}`).join('') +
      'Z';
    return `<svg class="evthumb" width="${Number(w)}" height="${Number(h)}" viewBox="0 0 ${Number(w)} ${Number(h)}" role="img" aria-label="Сечение ${esc(p.art)}"><path d="M3 1V${Number(h) - 1}" fill="none" stroke="#c0392b" stroke-width="1"/><path d="${esc(d)}" fill="#d9d6cc" stroke="#555" stroke-width=".8" stroke-linejoin="round"/></svg>`;
  }
  const xs = p.pts.map(q => q[0]),
    ys = p.pts.map(q => q[1]);
  const W = Math.max(...xs, 1),
    H = Math.max(...ys, 1);
  const k = Math.min((w - 6) / W, (h - 6) / H);
  const ox = 3,
    oy = 3;
  const d =
    p.pts.map((q, i) => `${i ? 'L' : 'M'}${(ox + q[0] * k).toFixed(1)} ${(oy + q[1] * k).toFixed(1)}`).join('') + 'Z';
  return `<svg class="evthumb" width="${Number(w)}" height="${Number(h)}" viewBox="0 0 ${Number(w)} ${Number(h)}" role="img" aria-label="Сечение ${esc(p.art)}"><path d="M${Number(ox)} ${Number(h) - 1}V${Number(oy)}H${Number(w) - 1}" fill="none" stroke="#c0392b" stroke-width="1"/><path d="${esc(d)}" fill="#d9d6cc" stroke="#555" stroke-width=".8" stroke-linejoin="round"/></svg>`;
}
/** HTML of the data of a library profile (article, series, size, length of a bar, material, link) for the properties panel and the window of profiles. */
export function evrInfoHtml(p) {
  const rows = [
    ['Артикул', p.art],
    ['Серия', p.series],
    [p.zone === 'wall' ? 'Ширина по стене × выступ, мм' : 'Высота × вынос, мм', `${p.h} × ${p.d} (${p.src})`],
    ['Длина планки, мм', p.len],
    ['Материал', p.mat],
    ['Гибкий', p.flex ? 'да' : null]
  ].filter(r => r[1] != null && r[1] !== '');
  return (
    '<div class="evinfo">' +
    evrThumb(p, 120, 90) +
    '<table>' +
    rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('') +
    (p.url && /^https?:\/\//.test(p.url)
      ? `<tr><td>Сайт</td><td><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.url)}</a></td></tr>`
      : '') +
    '</table></div>'
  );
}

/* ---------- ornament module of a plinth with a relief (1.53.501): repeated along every straight run, cut by the mitre planes ---------- */
const ORN_CACHE = new Map();
/** The ornament module of a library profile: { period, pos: Float32Array (t, X, Y in mm, three per vertex), idx: Uint16Array } or null; decoded on first use. */
export function evrOrnament(p) {
  if (!p || !p.orn) return null;
  if (!ORN_CACHE.has(p.art)) {
    const o = EVROPLAST_ORN[p.art];
    const bin = s => {
      const t = atob(s),
        u = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
      return u.buffer;
    };
    const v = new Int16Array(bin(o.v));
    const pos = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) pos[i] = v[i] * o.step;
    ORN_CACHE.set(p.art, { period: o.period, pos, idx: new Uint16Array(bin(o.f)) });
  }
  return ORN_CACHE.get(p.art);
}
/** Clips a convex polygon of [x, y, z, u, v…] points by the half-space s(point) ≥ 0 (s — a function of the point), interpolating all the numbers. */
function clipHalf(poly, s) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const sa = s(a),
      sb = s(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push(a.map((v, k) => v + (b[k] - v) * t));
    }
  }
  return out;
}
/**
 * Adds the ornament of a plinth with a relief to the mesh builder: the module is repeated along every straight run of the path (from its start, phase 0),
 * and at each end of the run it is cut by the mitre plane (the bisector of the two runs; a free end — the plane across the run), so that it joins the next
 * run exactly like the swept section. mb — builder taking [plan x, depth, plan y]; sg — side of the room (the section X sign); depth(Y) — height of a section point.
 * Returns the number of triangles added.
 */
export function evrOrnamentAdd(mb, p, path, sg, depth, col) {
  const o = evrOrnament(p);
  if (!o) return 0;
  const n = path.length;
  const closed = n > 2 && Math.hypot(path[0].x - path[n - 1].x, path[0].y - path[n - 1].y) < 1;
  const runs = [];
  for (let i = 0; i + 1 < n; i++) {
    const A = path[i],
      B = path[i + 1],
      L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L > 0.5) runs.push({ A, B, L, d: { x: (B.x - A.x) / L, y: (B.y - A.y) / L } });
  }
  const unit = (x, y, f) => {
    const l = Math.hypot(x, y);
    return l < 1e-6 ? f : { x: x / l, y: y / l };
  };
  let total = 0;
  runs.forEach((r, i) => {
    const prev = i > 0 ? runs[i - 1] : closed ? runs[runs.length - 1] : null,
      next = i + 1 < runs.length ? runs[i + 1] : closed ? runs[0] : null;
    const m0 = prev ? unit(prev.d.x + r.d.x, prev.d.y + r.d.y, r.d) : r.d,
      m1 = next ? unit(r.d.x + next.d.x, r.d.y + next.d.y, r.d) : r.d;
    const u = { x: r.d.y * sg, y: -r.d.x * sg }; // the room side of the section X (as the swept section)
    // plan → mesh point; the order of the vertices is kept when the frame (t, X, Y) keeps its handedness
    const hand = (r.d.x * u.y - r.d.y * u.x) * (depth(1) - depth(0)) >= 0 ? 1 : -1;
    const lead = 150;
    const j0 = Math.floor(-lead / o.period),
      j1 = Math.floor((r.L + lead) / o.period);
    for (let j = j0; j <= j1; j++) {
      const t0 = j * o.period;
      const P = new Array(o.pos.length / 3);
      for (let k = 0; k < P.length; k++) {
        const t = t0 + o.pos[k * 3],
          X = o.pos[k * 3 + 1],
          Y = o.pos[k * 3 + 2];
        P[k] = [r.A.x + r.d.x * t + u.x * X, depth(Y), r.A.y + r.d.y * t + u.y * X];
      }
      const s0 = q => (q[0] - r.A.x) * m0.x + (q[2] - r.A.y) * m0.y,
        s1 = q => -((q[0] - r.B.x) * m1.x + (q[2] - r.B.y) * m1.y);
      for (let k = 0; k < o.idx.length; k += 3) {
        let poly = [P[o.idx[k]], P[o.idx[k + 1]], P[o.idx[k + 2]]];
        const a0 = Math.min(s0(poly[0]), s0(poly[1]), s0(poly[2])),
          a1 = Math.min(s1(poly[0]), s1(poly[1]), s1(poly[2]));
        if (Math.max(s0(poly[0]), s0(poly[1]), s0(poly[2])) < 0 || Math.max(s1(poly[0]), s1(poly[1]), s1(poly[2])) < 0)
          continue;
        if (a0 < 0) poly = clipHalf(poly, s0);
        if (a1 < 0 && poly.length) poly = clipHalf(poly, s1);
        for (let q = 1; q + 1 < poly.length; q++) {
          if (hand < 0) mb.tri3(col, poly[0], poly[q], poly[q + 1]);
          else mb.tri3(col, poly[0], poly[q + 1], poly[q]);
          total++;
        }
      }
    }
  });
  return total;
}
