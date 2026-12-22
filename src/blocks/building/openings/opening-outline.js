/**
 * blocks/building/openings/opening-outline.js
 *
 * The outline of an opening in a wall — one function for the empty opening («Проём») and for a window or a curtain wall with an arched top (the same
 * keys of the element: `shape`, `rise`) — and the plain geometry built on it: the limits of the sizes of an arch, its radii, the inset of a convex
 * outline (frame, sash, glass), the parts of the bounding box outside the outline (the corners over an arch), the clipping by a rectangle and the
 * glazing bars («раскладка»). Pure functions without the document and the drawing; coordinates — (x along the wall, z up), mm.
 */
import { P, clamp, filletPoly, polyArea } from '../../../core/geom.js';

/** Shapes of an opening. */
export const OPSHAPE = {
  rect: 'Прямоугольный',
  arch: 'Арка полуциркульная',
  segment: 'Арка лучковая (сегментная)',
  three: 'Арка трёхцентровая (коробовая)',
  ellipse: 'Арка эллиптическая',
  gothic: 'Арка стрельчатая',
  slope: 'Скошенный верх',
  trap: 'Трапеция (сужение кверху)',
  poly: 'Произвольный контур'
};
/** Tops of a window: the straight one and the arches of the opening. */
export const WIN_TOP = {
  rect: 'Прямой',
  arch: 'Полуциркульный',
  segment: 'Лучковый',
  three: 'Трёхцентровый',
  ellipse: 'Эллиптический',
  gothic: 'Стрельчатый'
};
const ARCH_SHAPES = ['arch', 'segment', 'three', 'ellipse', 'gothic'];
/** True for an opening or a window with an arched top. */
export const isArched = o => !!o && ARCH_SHAPES.includes(o.shape);
/** The arches whose rise is typed (a semicircular one takes half of the width). */
export const hasRise = o => isArched(o) && o.shape !== 'arch';

/**
 * Radii of a three-centred arch with the half-span a and the rise b (the classical construction: the perpendicular through the middle of the
 * remainder of the chord): r — the side arcs, R — the middle one.
 */
function threeRadii(a, b) {
  const c = Math.hypot(a, b);
  const r = (((c - (a - b)) / 2) * c) / a;
  return { r, R: (a * a + b * b - 2 * a * r) / (2 * (b - r)) };
}
/** Points of a three-centred arch from the right springing point to the left one, the springing line at z = 0. */
function threeArc(a, b, segs) {
  const n = segs * 2;
  if (b > a - 1)
    return Array.from({ length: n + 1 }, (_, i) => [a * Math.cos((Math.PI * i) / n), b * Math.sin((Math.PI * i) / n)]);
  const { r, R } = threeRadii(a, b);
  const t = Math.atan2(R - b, a - r); // the arcs meet on the line through both centres
  const k1 = Math.max(3, Math.round(segs * 0.6)),
    k2 = Math.max(2, Math.round(segs * 0.6));
  const right = [];
  for (let i = 0; i <= k1; i++) right.push([a - r + r * Math.cos((t * i) / k1), r * Math.sin((t * i) / k1)]);
  for (let i = 1; i <= k2; i++) {
    const q = t + ((Math.PI / 2 - t) * i) / k2;
    right.push([R * Math.cos(q), b - R + R * Math.sin(q)]);
  }
  right[right.length - 1][0] = 0;
  const left = right
    .slice(0, -1)
    .reverse()
    .map(([x, z]) => [-x, z]);
  return [...right, ...left];
}

/**
 * Outline of the opening in wall-local coordinates: x along the wall from −w/2 to +w/2 (centre at o.t),
 * z from the floor. Counter-clockwise, starting at the bottom left. Bounding box: w × h above sill.
 */
export function opOutline(o, segs = o.type === 'window' ? 16 : 10) {
  if (o.type === 'window') {
    // a window keeps to the limits of an arch whatever is written in it; lower than a semicircle — a segmental top
    if (isRectOutline(o)) o = { ...o, shape: 'rect', r: 0, rb: 0 };
    else if (o.shape === 'arch' && +o.h < o.w / 2) o = { ...o, shape: 'segment', rise: +o.h - 1 };
    else o = { ...o, rise: Math.min(archHold(o).rise, +o.h - 1) };
  }
  const w = +o.w,
    h = +o.h,
    s = +o.sill || 0,
    x0 = -w / 2,
    x1 = w / 2,
    top = s + h;
  const f = clamp(+o.rise || 0, 1, h - 1);
  let pts;
  const arcTop = (cx, cz, R, aFrom, aTo) => {
    // an even number of parts: the crown of the arch is a vertex
    const k = 2 * Math.max(2, Math.ceil((Math.abs(aTo - aFrom) / Math.PI) * segs));
    return Array.from({ length: k + 1 }, (_, i) => {
      const a = aFrom + ((aTo - aFrom) * i) / k;
      return [cx + R * Math.cos(a), cz + R * Math.sin(a)];
    });
  };
  switch (o.shape) {
    case 'arch': {
      const R = w / 2,
        zs = Math.max(s + 1, top - R);
      pts = [[x0, s], [x1, s], ...arcTop(0, zs, R, 0, Math.PI)];
      break;
    }
    case 'segment': {
      const ff = Math.min(f, w / 2),
        R = (ff * ff + (w * w) / 4) / (2 * ff),
        zc = top - R,
        a = Math.asin(clamp(w / 2 / R, -1, 1));
      pts = [[x0, s], [x1, s], ...arcTop(0, zc, R, Math.PI / 2 - a, Math.PI / 2 + a)];
      pts[2][1] = Math.max(pts[2][1], s + 1);
      pts[pts.length - 1][1] = Math.max(pts[pts.length - 1][1], s + 1);
      break;
    }
    case 'three': {
      const zs = Math.max(s + 1, top - f);
      pts = [[x0, s], [x1, s], ...threeArc(w / 2, f, segs).map(([x, z]) => [x, zs + z])];
      break;
    }
    case 'ellipse': {
      const zs = Math.max(s + 1, top - f),
        k = segs * 2;
      pts = [
        [x0, s],
        [x1, s]
      ];
      for (let i = 0; i <= k; i++) {
        const a = (Math.PI * i) / k;
        pts.push([(w / 2) * Math.cos(a), zs + f * Math.sin(a)]);
      }
      break;
    }
    case 'gothic': {
      const ff = Math.max(f, w / 2 + 1),
        c = (ff * ff - (w * w) / 4) / w,
        R = w / 2 + c,
        zs = Math.max(s + 1, top - ff);
      const aR = Math.atan2(ff, c); // arc of the right half: centre (−c, zs), from angle 0 to aR
      const right = arcTop(-c, zs, R, 0, aR),
        left = arcTop(c, zs, R, Math.PI - aR, Math.PI);
      pts = [[x0, s], [x1, s], ...right, ...left.slice(1)];
      break;
    }
    case 'slope':
      pts = [
        [x0, s],
        [x1, s],
        [x1, s + clamp(+o.hR || h, 10, h)],
        [x0, s + clamp(+o.hL || h, 10, h)]
      ];
      break;
    case 'trap': {
      const wt = clamp(+o.wt || w, 10, w);
      pts = [
        [x0, s],
        [x1, s],
        [wt / 2, top],
        [-wt / 2, top]
      ];
      break;
    }
    case 'poly': {
      const q = parsePolyStr(o.poly);
      if (q.length >= 3) {
        const xs = q.map(p => p[0]),
          zs = q.map(p => p[1]);
        const mx = Math.min(...xs),
          Mx = Math.max(...xs),
          mz = Math.min(...zs),
          Mz = Math.max(...zs);
        const sx = w / Math.max(1, Mx - mx),
          sz = h / Math.max(1, Mz - mz);
        pts = q.map(([x, z]) => [x0 + (x - mx) * sx, s + (z - mz) * sz]);
        if (polyArea(pts.map(([x, z]) => P(x, z))) < 0) pts.reverse();
        break;
      }
    }
    // falls through to a rectangle for an invalid polygon
    default:
      pts = [
        [x0, s],
        [x1, s],
        [x1, top],
        [x0, top]
      ];
  }
  // rounded corners: upper corners get r, corners on the bottom line get rb (only above the floor)
  if ((+o.r || 0) > 0 || ((+o.rb || 0) > 0 && s > 0)) {
    const P2 = pts.map(([x, z]) => P(x, z));
    const R = filletPoly(
      P2,
      i => {
        const onBottom = Math.abs(pts[i][1] - s) < 0.5;
        if (onBottom) return s > 0 ? +o.rb || 0 : 0;
        // vertices that are already part of an arc are not rounded again
        const a = pts[(i - 1 + pts.length) % pts.length],
          b = pts[(i + 1) % pts.length];
        const da = Math.hypot(a[0] - pts[i][0], a[1] - pts[i][1]),
          db = Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]);
        return Math.min(da, db) < Math.min(w, h) / (segs * 1.5) ? 0 : +o.r || 0;
      },
      Math.max(4, segs / 2)
    );
    pts = R.map(p => [p.x, p.y]);
  }
  return pts;
}
/** Points [x, z] of a typed outline «x,z; x,z …». */
function parsePolyStr(s) {
  return String(s || '')
    .split(/[;\n]/)
    .map(t => t.split(/[, ]+/).filter(Boolean).map(Number))
    .filter(a => a.length >= 2 && a.every(isFinite))
    .map(a => [a[0], a[1]]);
}
/** True for an opening without an arch, a slope or rounded corners: its outline is its bounding box. */
export const isRectOutline = o =>
  o.type === 'window'
    ? !isArched(o) || !!(o.cfg && o.cfg.door && o.cfg.door.on && o.cfg.kind !== 'alu')
    : (o.shape || 'rect') === 'rect' && !((+o.r || 0) > 0) && !((+o.rb || 0) > 0 && (+o.sill || 0) > 0);

/* ---------- arched top ---------- */
/** The smallest rise of an arch, mm (a flatter one is a straight top). */
const RISE_MIN = 20;
/**
 * The sizes of an arched top inside their limits: the rise of a segmental, three-centred and elliptic arch — up to half of the width, of a pointed one —
 * more than half of the width; the height — not less than the rise. Nothing is written into o.
 * @param {object} o opening or window: w, h, shape, rise
 * @returns {{h:number, rise:number, notes:string[]}} the sizes to take and what was changed (Russian text for the log)
 */
export function archHold(o) {
  const w = +o.w || 0,
    notes = [];
  let h = +o.h || 0,
    rise = Math.round(+o.rise || 0);
  if (!isArched(o)) return { h, rise, notes };
  const half = w / 2;
  if (o.shape === 'arch') rise = half;
  else if (o.shape === 'gothic') {
    const lo = Math.ceil(half + 1);
    if (rise < lo) {
      notes.push(`Стрельчатая арка: стрела больше половины ширины — принято ${lo} мм`);
      rise = lo;
    }
    if (rise > h) {
      const v = Math.max(lo, Math.floor(h));
      notes.push(`Стрела арки не больше высоты — принято ${v} мм`);
      rise = v;
    }
  } else {
    const hi = Math.floor(Math.min(half, h));
    if (rise > hi) {
      notes.push(
        hi < Math.floor(half)
          ? `Стрела арки не больше высоты — принято ${hi} мм`
          : `Стрела арки не больше половины ширины — принято ${hi} мм`
      );
      rise = hi;
    } else if (rise < RISE_MIN) {
      notes.push(`Стрела арки не меньше ${RISE_MIN} мм`);
      rise = RISE_MIN;
    }
  }
  if (h < rise) {
    h = Math.ceil(rise);
    notes.push(`Высота до верха арки не меньше её стрелы — принято ${h} мм`);
  }
  return { h, rise, notes };
}
/**
 * The arch of an opening or a window: the rise and the height of the straight part as drawn, the radii, the length of the curve.
 * @returns {{shape:string, rise:number, straight:number, R:number[], len:number, rTxt:string}|null} null — a straight top; len — of the curve
 *   only, mm; rTxt — «R1250», «R2100 / R480», for an ellipse — its half-axes
 */
export function archOf(o) {
  if (!isArched(o)) return null;
  const { rise, h } = archHold(o),
    w = +o.w,
    a = w / 2;
  let R;
  if (o.shape === 'arch') R = [a];
  else if (o.shape === 'segment') R = [(rise * rise + a * a) / (2 * rise)];
  else if (o.shape === 'gothic') R = [a + (rise * rise - a * a) / w];
  else if (o.shape === 'three' && rise <= a - 1) {
    const q = threeRadii(a, rise);
    R = [q.R, q.r];
  } else R = o.shape === 'three' ? [a] : [a, rise];
  const pts = opOutline({ ...o, h, rise, r: 0, rb: 0 }, 48).slice(2);
  let len = 0;
  for (let i = 0; i + 1 < pts.length; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  const rTxt =
    o.shape === 'ellipse'
      ? `полуоси ${Math.round(a)} и ${Math.round(rise)}`
      : R.map(v => 'R' + Math.round(v)).join(' / ');
  return { shape: o.shape, rise, straight: Math.max(0, h - rise), R, len, rTxt };
}

/** Length of the curved part of an outline above the springing line zs, mm. */
export function archLenOf(pts, zs) {
  const zb = boxXZ(pts).z0 + 0.5;
  let l = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    if (a[1] < zb && b[1] < zb) continue;
    if (Math.min(a[1], b[1]) >= zs - 1.5 && Math.abs(a[1] - b[1]) + Math.abs(a[0] - b[0]) > 0.01)
      l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
}
/** The top of an arched window in words: «арка полуциркульная R1250», «арка лучковая, стрела 300, R1067». */
export function winTopTxt(o) {
  const A = archOf(o);
  if (!A) return '';
  const n = OPSHAPE[A.shape].toLowerCase().replace(/ \(.*\)/, '');
  return A.shape === 'arch' ? `${n} ${A.rTxt}` : `${n}, стрела ${Math.round(A.rise)}, ${A.rTxt}`;
}

/* ---------- polygons ---------- */
/** Area of a polygon [[x, z], …], mm² (without the sign). */
export const areaXZ = pts => (pts.length < 3 ? 0 : Math.abs(polyArea(pts.map(([x, z]) => P(x, z)))));
/** Perimeter of a closed polygon, mm. */
export const perimXZ = pts =>
  pts.reduce((t, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return t + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0);
/** A rectangle as an outline. */
export const rectXZ = (x0, x1, z0, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1]
];
/** Bounding box of a polygon. */
export function boxXZ(pts) {
  const xs = pts.map(p => p[0]),
    zs = pts.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
/** The part of a polygon where nx·x + nz·z ≥ d (Sutherland–Hodgman; repeated points are dropped). */
export function clipHalfXZ(pts, nx, nz, d) {
  const out = [];
  const put = p => {
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > 1e-3 || Math.abs(q[1] - p[1]) > 1e-3) out.push(p);
  };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const da = nx * a[0] + nz * a[1] - d,
      db = nx * b[0] + nz * b[1] - d;
    if (da >= 0) put(a);
    if (da >= 0 !== db >= 0) {
      const k = da / (da - db);
      put([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  }
  while (
    out.length > 1 &&
    Math.abs(out[0][0] - out[out.length - 1][0]) <= 1e-3 &&
    Math.abs(out[0][1] - out[out.length - 1][1]) <= 1e-3
  )
    out.pop();
  return out.length < 3 ? [] : out;
}
/** The part of a polygon inside a rectangle { x0, x1, z0, z1 } (a missing side does not cut); [] — nothing left. */
export function clipBox(pts, r) {
  let q = pts;
  if (r.x0 != null) q = clipHalfXZ(q, 1, 0, r.x0);
  if (r.x1 != null) q = clipHalfXZ(q, -1, 0, -r.x1);
  if (r.z0 != null) q = clipHalfXZ(q, 0, 1, r.z0);
  if (r.z1 != null) q = clipHalfXZ(q, 0, -1, -r.z1);
  return areaXZ(q) < 1 ? [] : q;
}
/** Inward normals of the edges of a counter-clockwise polygon. */
const inNormals = pts =>
  pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
/** A convex counter-clockwise outline moved inside by d (outside when d < 0); [] — nothing left. */
export function insetXZ(pts, d) {
  if (Math.abs(d) < 1e-6) return pts.map(p => p.slice());
  const B = boxXZ(pts),
    m = Math.abs(d) * 2 + 10;
  let q = [
    [B.x0 - m, B.z0 - m],
    [B.x1 + m, B.z0 - m],
    [B.x1 + m, B.z1 + m],
    [B.x0 - m, B.z1 + m]
  ];
  const N = inNormals(pts);
  pts.forEach((p, i) => {
    if (q.length) q = clipHalfXZ(q, N[i][0], N[i][1], N[i][0] * p[0] + N[i][1] * p[1] + d);
  });
  return areaXZ(q) < 1 ? [] : q;
}
/**
 * The vertices of a convex outline moved inside by d, one for one (a sweep of a section along the outline): the corner of the moved outline takes the
 * points of a curve that ends in it.
 * @returns {number[][]} as many points as in pts
 */
export function insetRun(pts, d) {
  if (Math.abs(d) < 1e-6) return pts.map(p => p.slice());
  const Q = insetXZ(pts, d),
    N = inNormals(pts),
    n = pts.length;
  return pts.map((p, i) => {
    const a = N[(i + n - 1) % n],
      b = N[i],
      k = d / Math.max(0.05, 1 + a[0] * b[0] + a[1] * b[1]);
    const m = [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
    if (!Q.length) return m;
    let near = Q[0],
      nd = Infinity;
    for (const q of Q) {
      const l = Math.hypot(q[0] - m[0], q[1] - m[1]);
      if (l < nd) ((nd = l), (near = q));
    }
    // a point outside the moved outline belongs to a cut-off piece of the curve: it goes to the corner
    const out = pts.some((q, j) => N[j][0] * (m[0] - q[0]) + N[j][1] * (m[1] - q[1]) < d - 0.02);
    return out ? near.slice() : m;
  });
}
/** The vertical side of a convex outline at its left (hi = false) or right (hi = true) end: { x, z0, z1 }. */
export function sideXZ(pts, hi) {
  const B = boxXZ(pts),
    x = hi ? B.x1 : B.x0;
  const zs = pts.filter(p => Math.abs(p[0] - x) < 1).map(p => p[1]);
  return { x, z0: Math.min(...zs), z1: Math.max(...zs) };
}
/** The upper edge of a convex outline over x. */
export function topAtXZ(pts, x) {
  let z = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    if ((x - a[0]) * (x - b[0]) > 1e-6) continue;
    z = Math.max(
      z,
      Math.abs(b[0] - a[0]) < 1e-6 ? Math.max(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
    );
  }
  return z;
}
/** The highest point of an outline (the middle one of several). */
export function apexXZ(pts) {
  const z = Math.max(...pts.map(p => p[1]));
  const xs = pts.filter(p => p[1] > z - 0.01).map(p => p[0]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, z];
}
