import { TFONT } from '../../core/env.js';

/**
 * blocks/views/viewcube
 *
 * Видовой домик: простой дом с двускатной крышей, подписи стен, кольцо компаса (С/Ю/З/В) и кнопка «Домой».
 * Дом вписан в куб, поэтому щелчок по стене, крыше, ребру или углу ставит вид с этой стороны (26 направлений), по букве компаса — вид
 * с этой стороны света с прежним наклоном, «Домой» — изометрия ЮЗ. Рисуется на 2D-канвасе по базису камеры
 * {r, u, f} (f — направление взгляда), поэтому подходит и для soft3d-видов, и как наложение на 3D.
 */


const vcDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcNrm = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Camera basis from a view direction (same rule as soft3d camOf). */
function vcBasis(dir) {
  const f = vcNrm(dir);
  const up = Math.abs(f[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1];
  const r = vcNrm([f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
}
/* The view house: walls from z −1 to the eaves (VH_E), a gable roof with the ridge along X up to z 1. It fits the
   cube [−1, 1]³, so the 26 directions of a view cube stay: a click is turned into a zone vector (−1 / 0 / +1 on each
   axis) and the view looks from that side. The door is on the front (south) wall. */
const VH_E = 0.12;
const VH_N = a => vcNrm(a);
const VH_FACES = [
  {
    t: 'СНИЗУ',
    n: [0, 0, -1],
    pts: [
      [-1, -1, -1],
      [-1, 1, -1],
      [1, 1, -1],
      [1, -1, -1]
    ],
    a: [1, 0, 0],
    b: [0, -1, 0],
    c: [0, 0, -1]
  },
  {
    t: 'СПЕРЕДИ',
    n: [0, -1, 0],
    pts: [
      [-1, -1, -1],
      [1, -1, -1],
      [1, -1, VH_E],
      [-1, -1, VH_E]
    ],
    a: [1, 0, 0],
    b: [0, 0, 1],
    c: [0, -1, -0.8]
  },
  {
    t: 'СЗАДИ',
    n: [0, 1, 0],
    pts: [
      [1, 1, -1],
      [-1, 1, -1],
      [-1, 1, VH_E],
      [1, 1, VH_E]
    ],
    a: [-1, 0, 0],
    b: [0, 0, 1],
    c: [0, 1, -0.8]
  },
  {
    t: 'СЛЕВА',
    n: [-1, 0, 0],
    pts: [
      [-1, 1, -1],
      [-1, -1, -1],
      [-1, -1, VH_E],
      [-1, 0, 1],
      [-1, 1, VH_E]
    ],
    a: [0, -1, 0],
    b: [0, 0, 1],
    c: [-1, 0, -0.8]
  },
  {
    t: 'СПРАВА',
    n: [1, 0, 0],
    pts: [
      [1, -1, -1],
      [1, 1, -1],
      [1, 1, VH_E],
      [1, 0, 1],
      [1, -1, VH_E]
    ],
    a: [0, 1, 0],
    b: [0, 0, 1],
    c: [1, 0, -0.8]
  },
  {
    t: 'СВЕРХУ',
    roof: true,
    n: VH_N([0, -(1 - VH_E), 1]),
    pts: [
      [-1, -1, VH_E],
      [1, -1, VH_E],
      [1, 0, 1],
      [-1, 0, 1]
    ]
  },
  {
    t: 'СВЕРХУ',
    roof: true,
    n: VH_N([0, 1 - VH_E, 1]),
    pts: [
      [1, 1, VH_E],
      [-1, 1, VH_E],
      [-1, 0, 1],
      [1, 0, 1]
    ]
  }
];
/** Openings drawn on the walls: [face label, x0, z0, x1, z1] in the face axes (a — along, z — up). */
const VH_OPEN = [
  ['СПЕРЕДИ', 0.5, -1, 0.82, -0.3, 'door'],
  ['СПЕРЕДИ', -0.8, -0.55, -0.4, -0.18],
  ['СЗАДИ', -0.6, -0.55, -0.2, -0.18],
  ['СЗАДИ', 0.2, -0.55, 0.6, -0.18],
  ['СЛЕВА', -0.25, -0.55, 0.25, -0.18],
  ['СПРАВА', -0.25, -0.55, 0.25, -0.18]
];
const VC_EDGE = 0.62;
/** Layout of the widget: centre of the house, the scale in px, home button. Everything stays inside the square. */
function vcLayout(x, y, size) {
  return {
    cx: x + size / 2,
    cy: y + size / 2 + size * 0.02,
    s: size * 0.245,
    home: { x: x + size * 0.09, y: y + size * 0.09, r: size * 0.065 }
  };
}
const vcP = (L, B, v) => [L.cx + vcDot(v, B.r) * L.s, L.cy - vcDot(v, B.u) * L.s];
const vhCtr = F => {
  const c = [0, 0, 0];
  for (const p of F.pts) for (let i = 0; i < 3; i++) c[i] += p[i] / F.pts.length;
  return c;
};
/** Faces turned to the viewer, far first. */
const vhVisible = B =>
  VH_FACES.filter(F => vcDot(F.n, B.f) < -1e-3).sort((a, b) => vcDot(vhCtr(b), B.f) - vcDot(vhCtr(a), B.f));
/** A 3D point of the house surface for a zone vector (to mark an edge or a corner under the mouse). */
function vhZonePoint(Z) {
  const [x, y, z] = Z;
  if (z > 0) {
    if (y) return [x, y, VH_E];
    return [x, 0, 1];
  }
  if (z < 0) return [x, y, -1];
  return [x, y, -0.45];
}
function vhPoly(c2d, q) {
  c2d.beginPath();
  q.forEach((p, i) => (i ? c2d.lineTo(p[0], p[1]) : c2d.moveTo(p[0], p[1])));
  c2d.closePath();
}

/**
 * Draws the view house at (x, y) in a size×size px square for the view direction dir; hover — what is under the
 * mouse (from vcPick) to highlight.
 */
export function vcDraw(c2d, x, y, size, dir, hover) {
  const B = vcBasis(dir);
  const L = vcLayout(x, y, size);
  c2d.save();
  // compass ring on the ground
  const R0 = 1.42;
  const ring = [];
  for (let k = 0; k <= 48; k++) {
    const t = (k / 48) * Math.PI * 2;
    ring.push(vcP(L, B, [Math.cos(t) * R0, Math.sin(t) * R0, -1]));
  }
  c2d.beginPath();
  ring.forEach((p, i) => (i ? c2d.lineTo(p[0], p[1]) : c2d.moveTo(p[0], p[1])));
  c2d.strokeStyle = 'rgba(120,128,138,0.4)';
  c2d.lineWidth = size * 0.045;
  c2d.stroke();
  c2d.font = `700 ${Math.round(size * 0.08)}px ${TFONT}`;
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  const comp = [
    ['С', [0, R0, -1]],
    ['Ю', [0, -R0, -1]],
    ['З', [-R0, 0, -1]],
    ['В', [R0, 0, -1]]
  ];
  // letters behind the house first
  const drawLetter = ([t, v]) => {
    const p = vcP(L, B, v);
    const hot = hover && hover.compass === t;
    c2d.beginPath();
    c2d.arc(p[0], p[1], size * 0.055, 0, Math.PI * 2);
    c2d.fillStyle = hot ? '#cfe3fb' : 'rgba(255,255,255,0.94)';
    c2d.fill();
    c2d.strokeStyle = 'rgba(80,86,94,0.35)';
    c2d.lineWidth = 1;
    c2d.stroke();
    c2d.fillStyle = hot ? '#1f6fd1' : '#3b4048';
    c2d.fillText(t, p[0], p[1] + 0.5);
  };
  const behind = c => vcDot(c[1], B.f) > 0;
  comp.filter(behind).forEach(drawLetter);
  // the house
  const sun = vcNrm([0.35, -0.55, -0.75]);
  for (const F of vhVisible(B)) {
    const q = F.pts.map(v => vcP(L, B, v));
    const lit = 0.8 + 0.2 * Math.max(0, -vcDot(F.n, sun));
    const base = F.roof ? [178, 92, 70] : F.t === 'СНИЗУ' ? [205, 208, 212] : [244, 241, 234];
    const col = base.map(v => Math.round(v * lit));
    vhPoly(c2d, q);
    c2d.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    c2d.fill();
    // windows and the door
    if (!F.roof)
      for (const [t, a0, z0, a1, z1, k] of VH_OPEN) {
        if (t !== F.t) continue;
        const P_ = (i, z) => vcP(L, B, [F.n[0] + F.a[0] * i, F.n[1] + F.a[1] * i, z]);
        vhPoly(c2d, [P_(a0, z0), P_(a1, z0), P_(a1, z1), P_(a0, z1)]);
        c2d.fillStyle = k === 'door' ? '#8a6a4f' : '#9ec3e6';
        c2d.fill();
      }
    // the face under the mouse
    if (hover && hover.z && hover.face === F.t && hover.z.filter(Boolean).length === 1) {
      vhPoly(c2d, q);
      c2d.fillStyle = 'rgba(90,160,235,0.45)';
      c2d.fill();
    }
    vhPoly(c2d, q);
    c2d.strokeStyle = '#5f666f';
    c2d.lineWidth = Math.max(1, size * 0.01);
    c2d.lineJoin = 'round';
    c2d.stroke();
    // the label in the plane of a wall (or of the floor)
    if (F.a) {
      const o = vcP(L, B, F.c),
        ax = vcP(L, B, [F.c[0] + F.a[0], F.c[1] + F.a[1], F.c[2] + F.a[2]]),
        by = vcP(L, B, [F.c[0] + F.b[0], F.c[1] + F.b[1], F.c[2] + F.b[2]]);
      let ex = [ax[0] - o[0], ax[1] - o[1]];
      const ey = [o[0] - by[0], o[1] - by[1]];
      const det = ex[0] * ey[1] - ex[1] * ey[0];
      if (det < 0) ex = [-ex[0], -ex[1]]; // seen from behind (the floor from below): keep the text readable
      if (Math.abs(det) > L.s * L.s * 0.25) {
        c2d.save();
        c2d.transform(ex[0] / L.s, ex[1] / L.s, ey[0] / L.s, ey[1] / L.s, o[0], o[1]);
        c2d.font = `700 ${Math.round(L.s * 0.22)}px ${TFONT}`;
        c2d.fillStyle = 'rgba(46,51,58,0.85)';
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        const w = c2d.measureText(F.t).width;
        const k = Math.min(1, (L.s * 1.15) / w);
        c2d.scale(k, k);
        c2d.fillText(F.t, F.t === 'СПЕРЕДИ' ? -L.s * 0.25 : 0, 0);
        c2d.restore();
      }
    }
  }
  // the top: the ridge line, a hint when it is seen from above
  if (hover && hover.z && hover.z.filter(Boolean).length === 1 && hover.z[2] > 0) {
    for (const F of vhVisible(B).filter(F => F.roof)) {
      vhPoly(
        c2d,
        F.pts.map(v => vcP(L, B, v))
      );
      c2d.fillStyle = 'rgba(90,160,235,0.45)';
      c2d.fill();
    }
  }
  // an edge or a corner under the mouse: a dot on the house
  if (hover && hover.z && hover.z.filter(Boolean).length > 1) {
    const p = vcP(L, B, vhZonePoint(hover.z));
    c2d.beginPath();
    c2d.arc(p[0], p[1], size * 0.045, 0, Math.PI * 2);
    c2d.fillStyle = 'rgba(31,111,209,0.85)';
    c2d.fill();
    c2d.strokeStyle = '#fff';
    c2d.lineWidth = 1.5;
    c2d.stroke();
  }
  comp.filter(c => !behind(c)).forEach(drawLetter);
  // home button
  const h = L.home;
  c2d.beginPath();
  c2d.moveTo(h.x - h.r, h.y);
  c2d.lineTo(h.x, h.y - h.r);
  c2d.lineTo(h.x + h.r, h.y);
  c2d.moveTo(h.x - h.r * 0.7, h.y - h.r * 0.25);
  c2d.lineTo(h.x - h.r * 0.7, h.y + h.r * 0.8);
  c2d.lineTo(h.x + h.r * 0.7, h.y + h.r * 0.8);
  c2d.lineTo(h.x + h.r * 0.7, h.y - h.r * 0.25);
  c2d.strokeStyle = hover && hover.home ? '#1f6fd1' : '#59606a';
  c2d.lineWidth = Math.max(1.2, size * 0.015);
  c2d.stroke();
  c2d.restore();
}

/** Point in a convex polygon (2D). */
function vcInPoly(q, px, py) {
  let sg = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i],
      b = q[(i + 1) % q.length];
    const c = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    if (Math.abs(c) < 1e-9) continue;
    const s = Math.sign(c);
    if (sg && s !== sg) return false;
    sg = s;
  }
  return true;
}
const vcZ1 = v => (v < -VC_EDGE ? -1 : v > VC_EDGE ? 1 : 0);
/**
 * What is under (px, py): {face, z, dir} — a side / edge / corner of the house (z — the zone vector) and the new
 * view direction; {compass, dir}; {home, dir}; or null.
 */
export function vcPick(x, y, size, dir, px, py) {
  if (px < x || py < y || px > x + size || py > y + size) return null;
  const B = vcBasis(dir);
  const L = vcLayout(x, y, size);
  if (Math.hypot(px - L.home.x, py - L.home.y) < L.home.r * 1.5) return { home: true, dir: [1, 1, -0.82] };
  const R0 = 1.42;
  for (const [t, v, hd] of [
    ['С', [0, R0, -1], [0, -1]],
    ['Ю', [0, -R0, -1], [0, 1]],
    ['З', [-R0, 0, -1], [1, 0]],
    ['В', [R0, 0, -1], [-1, 0]]
  ]) {
    const p = vcP(L, B, v);
    if (vcDot(v, B.f) <= 0 && Math.hypot(px - p[0], py - p[1]) < size * 0.07) {
      // look from that side, keep the tilt
      const fz = Math.abs(B.f[2]) > 0.99 ? -0.6 : B.f[2];
      const hl = Math.sqrt(Math.max(0, 1 - fz * fz));
      return { compass: t, dir: [hd[0] * hl, hd[1] * hl, fz] };
    }
  }
  // the nearest face under the point
  const vis = vhVisible(B).reverse();
  for (const F of vis) {
    const q = F.pts.map(v => vcP(L, B, v));
    if (!vcInPoly(q, px, py)) continue;
    // the 3D point: screen offset along r, u, then along f to the face plane
    const sx = (px - L.cx) / L.s,
      sy = (L.cy - py) / L.s;
    const Q = [0, 1, 2].map(i => B.r[i] * sx + B.u[i] * sy);
    const d0 = vcDot(F.n, F.pts[0]);
    const tt = (d0 - vcDot(F.n, Q)) / vcDot(F.n, B.f);
    const P3 = [0, 1, 2].map(i => Q[i] + B.f[i] * tt);
    let Z;
    if (F.roof) Z = [vcZ1(P3[0]), P3[1] < -VC_EDGE ? -1 : P3[1] > VC_EDGE ? 1 : 0, 1];
    else {
      const zz = P3[2] > VH_E - 0.32 ? 1 : P3[2] < -0.68 ? -1 : 0;
      Z = [vcZ1(P3[0]), vcZ1(P3[1]), zz];
      // the axis of the face itself is ±1
      for (let i = 0; i < 3; i++) if (Math.abs(F.n[i]) > 0.9) Z[i] = Math.sign(F.n[i]);
    }
    return { face: F.t, z: Z, dir: vcNrm([-Z[0], -Z[1], -Z[2]]) };
  }
  return null;
}
/** Smooth turn from one direction to another (≈ Revit animation); calls step(dir) and then done(). */
export function vcTween(from, to, step, done) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const T = 260;
  const a = vcNrm(from),
    b = vcNrm(to);
  if (vcDot(a, b) > 0.9999 || typeof requestAnimationFrame === 'undefined') {
    step(b);
    if (done) done();
    return;
  }
  const tick = () => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const k = Math.min(1, (now - t0) / T);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    let d = vcNrm([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]);
    if (!isFinite(d[0])) d = b;
    step(k >= 1 ? b : d);
    if (k < 1) requestAnimationFrame(tick);
    else if (done) done();
  };
  requestAnimationFrame(tick);
}
/** Orbit by a mouse drag: dx, dy in px → new direction (azimuth around Z, tilt limited away from the poles). */
export function vcOrbit(dir, dx, dy) {
  const f = vcNrm(dir);
  let az = Math.atan2(f[1], f[0]);
  let el = Math.asin(Math.max(-1, Math.min(1, f[2])));
  az -= dx * 0.01;
  el = Math.max(-1.55, Math.min(1.55, el + dy * 0.01));
  return [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
}

