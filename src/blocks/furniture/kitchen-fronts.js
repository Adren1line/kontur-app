/**
 * blocks/furniture/kitchen-fronts
 *
 * Shaped kitchen fronts and handles: front styles (flat with rounded edges, shaker, slim shaker, ribbed), handles
 * (bar on posts, edge profile, knob), the Gola channel, built-in appliance fronts (oven with a glazed door and knobs,
 * microwave, coffee machine) and freestanding fridge doors. Built in module coordinates (x along the module from its
 * start, y from the wall, z up) by a sub-builder, then merged into the kitchen mesh — runs at any angle work.
 */
import { MB } from '../../core/mesh.js';

export const KFS = {
  flat: 'Гладкие (скруглённая кромка)',
  shaker: 'Рамочные (шейкер)',
  slim: 'Тонкая рамка (slim shaker)',
  ribs: 'Реечные (рифлёные)'
};
export const KHC = [
  ['#1c1c1c', 'Чёрный — RAL 9011'],
  ['#a9adb0', 'Сталь сатин'],
  ['#c2a35a', 'Латунь'],
  ['#8a6a43', 'Бронза'],
  ['#4a4c4f', 'Графит']
];
const KDARK = '#1c1d1f';
/** A sub-builder in module coordinates; flush() merges it into the kitchen mesh. */
export function kitSub(mb, xf, s0) {
  const F = MB((x, y, z) => xf(s0 + x, y, z));
  return {
    F,
    flush() {
      for (const m of F.meshes()) {
        mb.tag(m.tag);
        mb.lod(m.lod);
        mb.smooth(!!m.smooth);
        mb.hw(!!m.hw);
        mb.grp(m.grp);
        mb.raw(m.color, m.op, m.pos);
      }
      mb.hw(false);
      mb.grp('');
      mb.lod('');
      mb.smooth(false);
      mb.tag('');
    }
  };
}
function shadeHex(hex, k) {
  const n = parseInt(String(hex).slice(1, 7), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}
/** One front panel between x0..x1, z0..z1, its back at y, thickness ft, in a style. */
export function kitFrontPanel(F, f, y, ft, col, style) {
  const { x0, x1, z0, z1 } = f;
  const W = x1 - x0,
    H = z1 - z0;
  const st = W < 160 || H < 120 ? 'flat' : style || 'flat';
  if (st === 'shaker' || st === 'slim') {
    const fr = st === 'slim' ? Math.min(26, W / 6) : Math.min(70, W / 5, H / 4),
      rec = 6;
    F.rbox(x0, y, z0, x0 + fr, y + ft, z1, 1.5, col, 2);
    F.rbox(x1 - fr, y, z0, x1, y + ft, z1, 1.5, col, 2);
    F.rbox(x0 + fr - 1, y, z1 - fr, x1 - fr + 1, y + ft, z1, 1.5, col, 2);
    F.rbox(x0 + fr - 1, y, z0, x1 - fr + 1, y + ft, z0 + fr, 1.5, col, 2);
    F.box(x0 + fr, y, z0 + fr, x1 - fr, y + ft - rec, z1 - fr, shadeHex(col, 0.96));
    F.lod('n');
    // the inner bevel of the frame
    F.box(x0 + fr, y + ft - rec, z0 + fr, x0 + fr + 2, y + ft - 1, z1 - fr, shadeHex(col, 0.9));
    F.box(x1 - fr - 2, y + ft - rec, z0 + fr, x1 - fr, y + ft - 1, z1 - fr, shadeHex(col, 0.9));
    F.lod('');
  } else if (st === 'ribs') {
    const fr = 30,
      dep = 5;
    F.rbox(x0, y, z0, x1, y + ft - dep, z1, 1.5, shadeHex(col, 0.9), 2);
    F.rbox(x0, y, z0, x0 + fr, y + ft, z1, 1.5, col, 2);
    F.rbox(x1 - fr, y, z0, x1, y + ft, z1, 1.5, col, 2);
    const w = W - 2 * fr,
      n = Math.max(1, Math.floor((w + 6) / 26)),
      rw = (w - (n - 1) * 6) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + fr + i * (rw + 6);
      F.rbox(x, y + ft - dep - 1, z0, x + rw, y + ft, z1, 2, col, 2);
    }
  } else F.rbox(x0, y, z0, x1, y + ft, z1, 1.6, col, 2);
}
/**
 * Handle on a front (y — its face). kind: bar (posts + bar), edge (aluminium profile on the edge), knob.
 * up — the front of a wall unit (handle at the bottom). `opts.spots` — the centres [x, z] of the handle holes of the drilling (dr3HandleSpots): the handle stands on their axes
 * (a knob on the one, a bar with a post on each of two), without them in the places of the old default.
 */
export function kitHandleShape(F, f, y, kind, col, opts = {}) {
  const { x0, x1, z0, z1 } = f;
  const tallDoor = f.kind === 'door' && z1 - z0 > 500;
  const xc = (x0 + x1) / 2;
  if (kind === 'edge') {
    // a pull profile along the top edge (bottom edge for wall units)
    const ze = opts.up ? z0 : z1,
      sg = opts.up ? -1 : 1;
    const L = Math.min(x1 - x0 - 40, Math.max(150, (x1 - x0) * 0.8));
    F.rbox(xc - L / 2, y - 2, Math.min(ze, ze - sg * 2), xc + L / 2, y + 16, Math.max(ze, ze + sg * 14), 2, col, 2);
    F.box(
      xc - L / 2 + 2,
      y + 2,
      Math.min(ze + sg * 4, ze + sg * 12),
      xc + L / 2 - 2,
      y + 14,
      Math.max(ze + sg * 4, ze + sg * 12),
      KDARK
    );
    return;
  }
  const sp = opts.spots || [];
  if (kind === 'knob') {
    const kx = sp.length ? sp[0][0] : tallDoor ? (f.hinge === 'L' ? x1 - 50 : x0 + 50) : xc,
      kz = sp.length
        ? sp[0][1]
        : tallDoor
          ? opts.tall
            ? (z0 + z1) / 2
            : opts.up
              ? z0 + 60
              : z1 - 60
          : opts.up
            ? z0 + 50
            : z1 - 50;
    F.sweep(
      [
        [kx, y, kz],
        [kx, y + 3, kz]
      ],
      14,
      col,
      28
    );
    F.tube([kx, y + 3, kz], [kx, y + 22, kz], 6, col, 16);
    F.rbox(kx - 15, y + 20, kz - 15, kx + 15, y + 34, kz + 15, 7, col, 4);
    return;
  }
  // bar handle on two posts
  const post = (px, pz, len) => {
    F.tube([px, y, pz], [px, y + len, pz], 5, col, 16);
    F.lod('n');
    F.sweep(
      [
        [px, y, pz],
        [px, y + 1.5, pz]
      ],
      8,
      col,
      20
    );
    F.lod('');
  };
  if (sp.length === 2) {
    const [a, b] = sp;
    post(a[0], a[1], 30);
    post(b[0], b[1], 30);
    if (Math.abs(a[0] - b[0]) < 1)
      F.rbox(a[0] - 6, y + 28, Math.min(a[1], b[1]) - 16, a[0] + 6, y + 38, Math.max(a[1], b[1]) + 16, 4, col, 3);
    else F.rbox(Math.min(a[0], b[0]) - 16, y + 28, a[1] - 6, Math.max(a[0], b[0]) + 16, y + 38, a[1] + 6, 4, col, 3);
  } else if (tallDoor) {
    const hx = f.hinge === 'L' ? x1 - 40 : x0 + 40,
      zc = opts.tall ? (z0 + z1) / 2 : opts.up ? z0 + 120 : z1 - 140,
      L = Math.min(320, (z1 - z0) * 0.4);
    post(hx, zc - L / 2 + 16, 30);
    post(hx, zc + L / 2 - 16, 30);
    F.rbox(hx - 6, y + 28, zc - L / 2, hx + 6, y + 38, zc + L / 2, 4, col, 3);
  } else {
    const zc = opts.up ? z0 + 40 : z1 - 40,
      L = Math.min(Math.max(128, (x1 - x0) * 0.45), 320);
    post(xc - L / 2 + 16, zc, 30);
    post(xc + L / 2 - 16, zc, 30);
    F.rbox(xc - L / 2, y + 28, zc - 6, xc + L / 2, y + 38, zc + 6, 4, col, 3);
  }
}
/** Gola channel (C-section) along a base module at the top of its fronts. */
export function kitGola(F, w, cd, zt, col = '#3d4248') {
  F.box(0, cd - 26, zt - 62, w, cd - 22, zt - 16, col);
  F.box(0, cd - 26, zt - 62, w, cd + 2, zt - 58, col);
  F.box(0, cd - 2, zt - 20, w, cd + 2, zt - 16, col);
  F.lod('n');
  F.box(0, cd - 4, zt - 58, w, cd - 1, zt - 54, '#8f9396');
  F.lod('');
}
/** Built-in appliance front: oven / steam with a glazed door and knobs, microwave, coffee machine, warming drawer. */
export function kitApplianceShape(F, f, cd, hcol) {
  const { x0, x1, z0, z1 } = f,
    BK = '#16181b',
    GL = '#22262b',
    ST = '#c7ccd2',
    h = z1 - z0;
  F.box(x0, cd - 540, z0, x1, cd, z1, '#2b2f35');
  if (f.kind === 'warm') {
    F.rbox(x0, cd, z0, x1, cd + 22, z1, 2, BK, 2);
    F.rbox(x0 + 20, cd + 21, z0 + 20, x1 - 20, cd + 23, z1 - 20, 1, '#33383e', 2);
    return;
  }
  const panel = f.kind === 'oven' || f.kind === 'steam' ? 80 : 0;
  // the door: a dark frame with a glazed field
  F.rbox(x0, cd, z0, x1, cd + 22, z1 - panel, 2, BK, 2);
  if (f.kind === 'coffee') {
    F.rbox(x0 + 30, cd + 21, z1 - 90, x1 - 30, cd + 23, z1 - 20, 1, '#33383e', 2);
    F.box(x0 + 230, cd + 10, z0 + 60, x1 - 230, cd + 22.5, z0 + h * 0.55, '#0f1012');
    F.lod('n');
    F.cyl((x0 + x1) / 2 - 12, cd + 30, z0 + h * 0.5, z0 + h * 0.55, 6, ST, 16);
    F.cyl((x0 + x1) / 2 + 12, cd + 30, z0 + h * 0.5, z0 + h * 0.55, 6, ST, 16);
    F.lod('');
    return;
  }
  F.box(x0 + 40, cd + 21.5, z0 + 40, x1 - 40, cd + 23, z1 - panel - 40, GL, 0.85);
  if (f.kind === 'mw') {
    F.rbox(x1 - 120, cd + 21, z0 + 30, x1 - 30, cd + 23, z1 - 30, 1, '#33383e', 2);
    F.lod('n');
    F.sweep(
      [
        [x1 - 75, cd + 23, (z0 + z1) / 2],
        [x1 - 75, cd + 30, (z0 + z1) / 2]
      ],
      18,
      ST,
      28
    );
    F.lod('');
    return;
  }
  // control panel with two knobs and a display; a bar handle on posts across the door top
  F.rbox(x0, cd, z1 - panel, x1, cd + 22, z1, 2, '#2b2f35', 2);
  for (const kx of [x0 + 110, x1 - 110]) {
    F.sweep(
      [
        [kx, cd + 22, z1 - panel / 2],
        [kx, cd + 26, z1 - panel / 2]
      ],
      22,
      ST,
      32
    );
    F.sweep(
      [
        [kx, cd + 26, z1 - panel / 2],
        [kx, cd + 44, z1 - panel / 2]
      ],
      18,
      ST,
      32
    );
    F.lod('n');
    F.box(kx - 1.5, cd + 44, z1 - panel / 2 + 6, kx + 1.5, cd + 44.6, z1 - panel / 2 + 16, KDARK);
    F.lod('');
  }
  F.lod('n');
  F.rbox(
    (x0 + x1) / 2 - 70,
    cd + 21.5,
    z1 - panel / 2 - 16,
    (x0 + x1) / 2 + 70,
    cd + 22.6,
    z1 - panel / 2 + 16,
    2,
    '#0a0b0c',
    2
  );
  F.box(
    (x0 + x1) / 2 - 30,
    cd + 22.6,
    z1 - panel / 2 - 6,
    (x0 + x1) / 2 + 30,
    cd + 22.8,
    z1 - panel / 2 + 6,
    '#e6a23c'
  );
  F.lod('');
  const hz = z1 - panel - 35;
  for (const px of [x0 + 70, x1 - 70]) F.tube([px, cd + 22, hz], [px, cd + 55, hz], 6, ST, 16);
  F.rbox(x0 + 55, cd + 50, hz - 8, x1 - 55, cd + 62, hz + 8, 5, hcol || ST, 3);
}
