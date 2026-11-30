import { PEND_MATS, pendDrop, pendLampColor, pendLayout } from './pendants.js';
import { TAU } from '../../core/env.js';
import { clamp } from '../../core/geom.js';
import { sanLoft, sanShade, sanStrip, seRing } from '../../core/loft.js';
import { MB } from '../../core/mesh.js';

/**
 * blocks/electrical/pendants-3d
 *
 * 3D models of pendant lights and chandeliers of the new model (see pendants.js): the shades (domes, cones, glass globes, an Edison
 * lamp, rattan, fabric, paper, industrial, a plate, a drop, a tube spot), the suspensions (wire, braided cord, chain, rod, steel
 * cables, rope, swag over a hook, leather straps), the canopies (round, square, bar, shared), rings, linear bodies, «спутник» and
 * «паук» chandeliers. Small details (chain links, braid, filaments, ribs) are near-only (mb.lod('n')), the chain from afar is a plain wire.
 */






/** Is the value set (not null and not an empty string)? */
const pend3Has = v => v != null && v !== '';
/** Solid of revolution about the vertical axis through (cx, cy): prof = [[radius, z], …]. */
function pendLathe(mb, prof, cx, cy, col, N = 40, op, cap0, cap1) {
  sanLoft(
    mb,
    prof.map(([r, zz]) => seRing(cx, cy, Math.max(0.05, r), Math.max(0.05, r), 2, 2, zz, N)),
    col,
    cap0,
    cap1,
    op
  );
}
/** A sphere (or an ellipsoid with the vertical semi-axis rz) as a lathe. */
function sphere(mb, cx, cy, cz, R, col, N = 32, op, rz = R) {
  const P = [];
  for (let i = 0; i <= 14; i++) {
    const t = -Math.PI / 2 + (i / 14) * Math.PI;
    P.push([R * Math.cos(t), cz + rz * Math.sin(t)]);
  }
  pendLathe(mb, P, cx, cy, col, N, op);
}
/** Builds in a rotated and shifted frame: returns { sub, flush } — draw into sub with z up, then flush() copies it into mb. */
function oriented(mb, o, d) {
  // frame: z' = d (the axis), x', y' perpendicular
  const up = Math.abs(d[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1];
  let u = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]];
  const ul = Math.hypot(...u) || 1;
  u = u.map(v => v / ul);
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const sub = mbFrame(mb, o, u, v, d);
  return sub;
}
/** A sub-builder whose points are mapped to the frame (u, v, d) at o; flush() is not needed: it writes into mb's meshes at once. */
function mbFrame(mb, o, u, v, d) {
  const tmp = MB((x, y, z) => [
    o[0] + u[0] * x + v[0] * y + d[0] * z,
    o[1] + u[1] * x + v[1] * y + d[1] * z,
    o[2] + u[2] * x + v[2] * y + d[2] * z
  ]);
  return {
    mb: tmp,
    flush() {
      for (const m of tmp.meshes()) {
        mb.tag(m.tag);
        mb.lod(m.lod);
        mb.smooth(!!m.smooth);
        mb.raw(m.color, m.op, m.pos);
      }
      mb.lod('');
    }
  };
}
/** Vector difference a − b. */
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Unit vector of a. */
const nrm3 = a => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Offsets of the suspension points round the top of a unit: n = 1…4, radius a. */
function anchorsOf(n, a) {
  if (n === 2)
    return [
      [0, -a],
      [0, a]
    ];
  if (n === 3)
    return [0, 1, 2].map(i => [Math.cos((i * TAU) / 3 + Math.PI / 2) * a, Math.sin((i * TAU) / 3 + Math.PI / 2) * a]);
  if (n === 4)
    return [
      [a, a],
      [-a, a],
      [-a, -a],
      [a, -a]
    ];
  return [[0, 0]];
}
/** A suspension from A (under the canopy) to B (the top of the body): wire, braided cord, chain, rod, steel cable, rope, strap. */
export function pendSuspension(mb, type, A, B, o) {
  const len = Math.hypot(...sub3(B, A));
  if (len < 3) return;
  const d = nrm3(sub3(B, A)),
    u = nrm3(Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [-d[1], d[0], 0]),
    v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const at = (t, a = 0, b = 0) => [
    A[0] + d[0] * t + u[0] * a + v[0] * b,
    A[1] + d[1] * t + u[1] * a + v[1] * b,
    A[2] + d[2] * t + u[2] * a + v[2] * b
  ];
  const sc = pend3Has(o.scol) ? o.scol : null;
  const helix = (r, rr, pitch, col, k0 = 0) => {
    const pts = [],
      N = Math.min(120, Math.ceil(len / pitch) * 5);
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * len,
        a = (t / pitch) * TAU + k0;
      pts.push(at(t, Math.cos(a) * r, Math.sin(a) * r));
    }
    mb.sweep(pts, rr, col, 4);
  };
  if (type === 'textile') {
    const col = sc || '#1d1f22';
    mb.tag('Подвес (провод в текстильной оплётке)');
    mb.tube(A, B, 3, col, 8);
    mb.lod('n');
    helix(3, 0.8, 14, sanShade(col, 1.45));
    mb.lod('');
  } else if (type === 'chain') {
    mb.tag('Подвес (цепь)');
    const col = o.col || '#9aa1a9';
    mb.lod('f');
    mb.tube(A, B, 3.2, col, 6);
    mb.lod('n');
    const p = Math.max(16, len / (o.maxLinks || 60)),
      N = Math.max(1, Math.floor(len / p)),
      ll = p * 1.35,
      w = 9,
      rw = w / 2 - 1.5,
      h2 = (ll - w) / 2;
    for (let i = 0; i < N; i++) {
      const tc = (i + 0.5) * (len / N),
        wd = i % 2 ? v : u,
        P = [];
      for (let s = 0; s < 2; s++)
        for (let j = 0; j <= 6; j++) {
          const th = s * Math.PI + (j / 6) * Math.PI,
            cc = s ? tc - h2 : tc + h2;
          P.push(at(cc + rw * Math.sin(th), wd === u ? rw * Math.cos(th) : 0, wd === v ? rw * Math.cos(th) : 0));
        }
      P.push(P[0]);
      mb.sweep(P, 1.5, col, 5);
    }
    mb.lod('');
    mb.lod('n');
    mb.tube(at(0, 7, 0), at(len, 7, 0), 1.6, '#1d1f22', 5);
    mb.lod('');
  } else if (type === 'rod') {
    const col = sc || o.col || '#c9cdd1';
    mb.tag('Подвес (жёсткая штанга)');
    mb.tube(A, B, 5.5, col, 14);
    mb.tag('Муфты штанги');
    mb.tube(A, at(18), 8.5, col, 14);
    mb.tube(at(len - 18), B, 8.5, col, 14);
    for (let t = 450; t < len - 60; t += 450) mb.tube(at(t - 7), at(t + 7), 7.5, col, 12);
  } else if (type === 'cable') {
    mb.tag('Подвес (стальной трос)');
    mb.tube(A, B, 0.95, '#aeb4bb', 6);
    mb.lod('n');
    mb.tube(A, at(16), 3.6, '#c7ccd2', 10);
    mb.tube(at(len - 16), B, 3.6, '#c7ccd2', 10);
    mb.lod('');
    if (o.cord) {
      mb.lod('n');
      mb.tube(at(0, 7, 0), at(len, 7, 0), 2, '#1d1f22', 6);
      mb.lod('');
    }
  } else if (type === 'rope') {
    const col = sc || '#b08d57';
    mb.tag('Подвес (канат)');
    mb.tube(A, B, 6.4, col, 10);
    mb.lod('n');
    helix(6.4, 1.8, 22, sanShade(col, 0.78));
    helix(6.4, 1.8, 22, sanShade(col, 0.78), Math.PI);
    mb.lod('');
    mb.tag('Узел каната');
    sphere(mb, B[0] - d[0] * 2, B[1] - d[1] * 2, B[2] - d[2] * 2, 11, col, 14);
  } else if (type === 'leather') {
    const col = sc || '#6b4325';
    mb.tag('Подвес (кожаный ремень)');
    mb.obox(A, B, 14, 2.6, col, undefined, u);
    mb.tag('Пряжка ремня');
    mb.rbox(
      A[0] - 9 + d[0] * 20,
      A[1] - 9 + d[1] * 20,
      A[2] + d[2] * 20 - 7,
      A[0] + 9 + d[0] * 20,
      A[1] + 9 + d[1] * 20,
      A[2] + d[2] * 20 + 7,
      2,
      '#b8923e',
      2
    );
    mb.lod('n');
    mb.tube(at(18, 0, 1.6), at(len - 6, 0, 1.6), 0.5, sanShade(col, 1.5), 4);
    mb.lod('');
  } else {
    const col = sc || '#1d1f22';
    mb.tag('Подвес (провод)');
    mb.tube(A, B, 1.3, col, 6);
  }
}
/** A canopy at the ceiling z: round / square / bar (x0…x1 along x) / plate (shared); returns the z of its underside. */
function canopy(mb, type, cx, cy, z, col, o = {}) {
  mb.tag('Потолочная чаша');
  if (type === 'square') {
    const r = o.r || 62;
    mb.rbox(cx - r, cy - r, z - 24, cx + r, cy + r, z, 4, col, 3);
    return z - 24;
  }
  if (type === 'bar') {
    mb.rbox(o.x0, cy - 24, z - 22, o.x1, cy + 24, z, 6, col, 3);
    return z - 22;
  }
  if (type === 'plate') {
    mb.rbox(o.x0, cy - (o.hw || 60), z - 28, o.x1, cy + (o.hw || 60), z, 12, col, 4);
    return z - 28;
  }
  const r = o.r || 55,
    t = o.t || 26;
  pendLathe(
    mb,
    [
      [0.1, z - t],
      [r - 4, z - t],
      [r, z - t + 4],
      [r, z]
    ],
    cx,
    cy,
    col,
    40
  );
  return z - t;
}
/** The colour of the shade: its own, the material or the colour of the armature. */
function shadeColor(c, def) {
  return pend3Has(c.pcol) ? c.pcol : PEND_MATS[c.pmat] || def;
}
/** One shade or lamp of the given form: the top of its body at zt, the radius R; returns nothing. */
function pendShade(mb, form, x, y, zt, R, c, lamp) {
  const col = c.col || '#1c1c1c',
    metal = shadeColor(c, col),
    glow = lamp;
  mb.tag('Плафон');
  const bulb = (zz, r) => {
    mb.tag('Лампа');
    sphere(mb, x, y, zz, r, glow, 20);
  };
  switch (form) {
    case 'cone':
      pendLathe(
        mb,
        [
          [0.12 * R, zt],
          [0.5 * R, zt - 0.45 * R],
          [R, zt - R]
        ],
        x,
        y,
        metal,
        40
      );
      bulb(zt - 0.62 * R, Math.min(28, R * 0.2));
      break;
    case 'cylinder':
      sanLoft(
        mb,
        [seRing(x, y, R * 0.6, R * 0.6, 2, 2, zt, 36), seRing(x, y, R * 0.6, R * 0.6, 2, 2, zt - R * 1.4, 36)],
        metal,
        true,
        false
      );
      bulb(zt - R * 0.7, Math.min(28, R * 0.2));
      break;
    case 'sphere':
    case 'globeClear':
    case 'globeSmoke':
    case 'paper': {
      const clear = form === 'globeClear',
        smoke = form === 'globeSmoke',
        paper = form === 'paper',
        base = pend3Has(c.pcol) ? c.pcol : smoke ? '#6d625a' : clear ? '#dbe9ee' : paper ? '#f3efe4' : '#f6f3ea',
        op = smoke ? 0.5 : clear ? 0.26 : undefined,
        P = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          a = -Math.PI / 2 + Math.PI * (1 - t),
          rip = paper ? 1 + 0.03 * Math.cos(t * Math.PI * 14) : 1;
        P.push([Math.max(0.05, R * Math.cos(a) * rip), zt - R + R * Math.sin(a)]);
      }
      P[0][0] = 14;
      pendLathe(mb, P, x, y, base, 40, op);
      mb.tag('Патрон');
      mb.cyl(x, y, zt - 6, zt + 8, 13, col, 16);
      if (clear || smoke) {
        mb.tag('Лампа');
        pendLathe(
          mb,
          [
            [10, zt - R * 0.45],
            [R * 0.3, zt - R * 0.75],
            [R * 0.34, zt - R * 1.0],
            [R * 0.2, zt - R * 1.25],
            [3, zt - R * 1.32]
          ],
          x,
          y,
          '#f3ead0',
          20,
          0.4
        );
        sphere(mb, x, y, zt - R * 1.0, R * 0.12, glow, 14);
        mb.lod('n');
        const f = [];
        for (let i = 0; i <= 8; i++) f.push([x + (i % 2 ? 6 : -6), y, zt - R * (0.75 + i * 0.04)]);
        mb.sweep(f, 0.5, '#ffcf6a', 4);
        mb.lod('');
      } else bulb(zt - R, R * 0.35);
      break;
    }
    case 'bell': {
      const H = R * 1.15,
        P = [[14, zt]];
      for (let i = 1; i <= 14; i++) {
        const t = i / 14;
        P.push([R * (0.16 + 0.84 * Math.pow(t, 2.4)), zt - H * t]);
      }
      P.push([R * 1.03, zt - H - 3]);
      pendLathe(mb, P, x, y, metal, 40);
      bulb(zt - H * 0.7, Math.min(30, R * 0.2));
      break;
    }
    case 'edison': {
      mb.tag('Патрон');
      mb.cyl(x, y, zt - 62, zt, 17, col, 20);
      mb.cyl(x, y, zt - 66, zt - 58, 20, col, 20);
      const H = R * 3.3,
        z0 = zt - 62,
        P = [
          [13, z0],
          [R * 0.55, z0 - H * 0.2],
          [R, z0 - H * 0.5],
          [R * 0.9, z0 - H * 0.78],
          [R * 0.4, z0 - H * 0.97],
          [1, z0 - H]
        ];
      mb.tag('Лампа Эдисона (колба)');
      pendLathe(mb, P, x, y, '#e6edf0', 28, 0.3);
      mb.tag('Нить лампы');
      sphere(mb, x, y, z0 - H * 0.52, R * 0.22, glow, 14);
      mb.lod('n');
      const f = [];
      for (let i = 0; i <= 10; i++) f.push([x + (i % 2 ? 5 : -5), y, z0 - H * (0.25 + i * 0.045)]);
      mb.sweep(f, 0.6, '#ffb84a', 4);
      mb.tube([x - 5, y, z0 - 6], [x - 5, y, z0 - H * 0.25], 0.5, '#9aa1a9', 4);
      mb.tube([x + 5, y, z0 - 6], [x + 5, y, z0 - H * 0.7], 0.5, '#9aa1a9', 4);
      mb.lod('');
      break;
    }
    case 'rattan': {
      const H = R * 1.45,
        P = [[0.12 * R, zt]];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        P.push([R * Math.sin(Math.PI * (0.15 + 0.62 * t)), zt - H * t]);
      }
      const col2 = pend3Has(c.pcol) ? c.pcol : '#b88b55';
      mb.tag('Абажур (ротанг)');
      pendLathe(mb, P, x, y, col2, 40);
      mb.lod('n');
      for (let i = 2; i < P.length - 1; i += 2)
        pendLathe(
          mb,
          [
            [P[i][0] + 1.5, P[i][1] + 3],
            [P[i][0] + 1.5, P[i][1] - 3]
          ],
          x,
          y,
          sanShade(col2, 0.7),
          40
        );
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * TAU,
          pts = P.slice(1).map(p => [x + Math.cos(a) * (p[0] + 1.2), y + Math.sin(a) * (p[0] + 1.2), p[1]]);
        mb.sweep(pts, 1.2, sanShade(col2, 0.85), 4);
      }
      mb.lod('');
      bulb(zt - H * 0.45, Math.min(30, R * 0.2));
      break;
    }
    case 'fabCyl':
    case 'fabCone': {
      const H = form === 'fabCyl' ? R * 1.2 : R * 1.1,
        r0 = form === 'fabCyl' ? R : R * 0.55,
        fc = pend3Has(c.pcol) ? c.pcol : '#efe6d2';
      mb.tag('Абажур (ткань)');
      sanLoft(mb, [seRing(x, y, r0, r0, 2, 2, zt, 44), seRing(x, y, R, R, 2, 2, zt - H, 44)], fc, false, false, 0.92);
      mb.tag('Каркас абажура');
      pendLathe(
        mb,
        [
          [r0, zt + 0.5],
          [r0 - 1.5, zt + 0.5]
        ],
        x,
        y,
        col,
        44
      );
      mb.lod('n');
      for (const [rr, zz] of [
        [r0, zt],
        [R, zt - H]
      ]) {
        const pts = [];
        for (let i = 0; i <= 44; i++)
          pts.push([x + Math.cos((i / 44) * TAU) * rr, y + Math.sin((i / 44) * TAU) * rr, zz]);
        mb.sweep(pts, 1.2, col, 4);
      }
      mb.lod('');
      bulb(zt - H * 0.5, Math.min(30, R * 0.2));
      break;
    }
    case 'industrial': {
      mb.tag('Плафон индустриальный');
      pendLathe(
        mb,
        [
          [16, zt],
          [0.3 * R, zt - 0.1 * R],
          [0.75 * R, zt - 0.28 * R],
          [R, zt - 0.5 * R],
          [R * 1.02, zt - 0.53 * R]
        ],
        x,
        y,
        metal,
        40
      );
      mb.tag('Решётка (защитная клетка)');
      const zr = zt - 0.5 * R,
        zb = zt - 1.2 * R,
        rb = 0.55 * R;
      mb.lod('n');
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * TAU;
        mb.tube(
          [x + Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94, zr],
          [x + Math.cos(a) * rb, y + Math.sin(a) * rb, zb + 14],
          1.7,
          '#2a2d31',
          4
        );
      }
      for (const [rr, zz] of [
        [0.8 * R, zt - 0.8 * R],
        [rb, zb + 14]
      ]) {
        const pts = [];
        for (let i = 0; i <= 40; i++)
          pts.push([x + Math.cos((i / 40) * TAU) * rr, y + Math.sin((i / 40) * TAU) * rr, zz]);
        mb.sweep(pts, 1.5, '#2a2d31', 4);
      }
      mb.lod('f');
      pendLathe(
        mb,
        [
          [R * 0.94, zr],
          [rb, zb + 14]
        ],
        x,
        y,
        '#2a2d31',
        12,
        0.35
      );
      mb.lod('');
      mb.tag('Лампа');
      sphere(mb, x, y, zt - 0.85 * R, Math.min(34, R * 0.22), glow, 20);
      break;
    }
    case 'plate': {
      const H = R * 0.22 + 36;
      mb.tag('Патрон');
      mb.cyl(x, y, zt - 36, zt, 30, col, 24);
      mb.tag('Плафон-тарелка');
      pendLathe(
        mb,
        [
          [30, zt - 36],
          [R * 0.5, zt - 36 - R * 0.05],
          [R, zt - 36 - R * 0.14],
          [R - 4, zt - H]
        ],
        x,
        y,
        metal,
        48
      );
      mb.tag('Рассеиватель');
      mb.cyl(x, y, zt - H - 0.6, zt - H, R - 12, glow, 48);
      break;
    }
    case 'drop': {
      const H = R * 2.6,
        P = [];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26,
          r =
            t < 0.72
              ? Math.pow(Math.sin(((t / 0.72) * Math.PI) / 2), 1.5)
              : Math.pow(Math.cos((((t - 0.72) / 0.28) * Math.PI) / 2), 0.75);
        P.push([Math.max(0.5, R * r), zt - H * t]);
      }
      mb.tag('Плафон (стеклянная капля)');
      pendLathe(mb, P, x, y, pend3Has(c.pcol) ? c.pcol : '#dfe8ea', 40, 0.34);
      mb.tag('Патрон');
      mb.cyl(x, y, zt - 4, zt + 8, 12, col, 16);
      bulb(zt - H * 0.68, Math.min(30, R * 0.3));
      break;
    }
    case 'tube': {
      const rt = R * 0.32,
        H = R * 1.7;
      mb.tag('Труба-спот');
      mb.cyl(x, y, zt - H, zt, rt, metal, 32);
      mb.cyl(x, y, zt - 8, zt + 4, rt + 4, col, 32);
      mb.tag('Линза спота');
      mb.cyl(x, y, zt - H - 0.6, zt - H + 1, rt - 6, glow, 28);
      mb.tag('Кольцо спота');
      pendLathe(
        mb,
        [
          [rt + 2, zt - H],
          [rt + 2, zt - H + 10],
          [rt - 3, zt - H + 10],
          [rt - 3, zt - H]
        ],
        x,
        y,
        sanShade(metal, 0.7),
        32
      );
      break;
    }
    default: {
      // dome
      sanLoft(
        mb,
        [
          seRing(x, y, 18, 18, 2, 2, zt, 36),
          seRing(x, y, R * 0.45, R * 0.45, 2, 2, zt - R * 0.25, 36),
          seRing(x, y, R * 0.85, R * 0.85, 2, 2, zt - R * 0.55, 36),
          seRing(x, y, R, R, 2, 2, zt - R * 0.7, 36)
        ],
        metal,
        true,
        false
      );
      bulb(zt - R * 0.4, Math.min(28, R * 0.2));
    }
  }
}
/** Power cord beside a suspension (for chains and cables) is drawn by suspension(); this draws the top cross of a unit with several suspensions. */
function spiderTop(mb, x, y, z, a, col) {
  mb.tag('Рамка подвесов плафона');
  const pts = [];
  for (let i = 0; i <= 32; i++) pts.push([x + Math.cos((i / 32) * TAU) * a, y + Math.sin((i / 32) * TAU) * a, z]);
  mb.sweep(pts, 2, col, 5);
  mb.tube([x, y, z], [x, y, z - 22], 4, col, 8);
}
/** Number of suspensions: set (1–4) or the default of the kind and the suspension. */
function nsOf(c, def) {
  const n = Math.round(+c.nsus);
  if (n >= 1 && n <= 4) return n;
  return c.susp === 'leather' ? 2 : def;
}
/** Draws a swag: a cord from the canopy over the ceiling to a hook at (hx, 0) and the hook itself; returns the z under the hook. */
function swagHook(mb, hx, zc, col, cx) {
  const pts = [];
  const sag = Math.min(70, hx * 0.14);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push([cx + 26 + (hx - cx - 26) * t, 0, zc - 22 + 14 * t - sag * 4 * t * (1 - t)]);
  }
  mb.tag('Подвес (шнур swag)');
  mb.sweep(pts, 1.6, col, 6);
  mb.tag('Крюк');
  mb.cyl(hx, 0, zc - 14, zc, 6, '#7d848c', 10);
  const eye = [];
  for (let i = 0; i <= 14; i++)
    eye.push([hx + Math.cos((i / 14) * TAU) * 8, 0, zc - 22 + Math.sin((i / 14) * TAU) * 8 - 8]);
  mb.sweep(eye, 1.5, '#7d848c', 5);
  return zc - 30;
}
/** The model of a light of the new model (pendants of any form, rings, linear bodies, «спутник» and «паук» chandeliers) at height z. */
export function pendMesh(e, mb, z) {
  const L = pendLayout(e),
    c = L.c,
    k = e.kind,
    drop = pendDrop(e, z),
    zt = z - drop,
    col = c.col || '#1c1c1c',
    susp = pend3Has(c.susp) ? c.susp : 'wire',
    lampCol = pendLampColor(c),
    scol = c.scol,
    cord = susp === 'cable' || susp === 'chain';
  const so = { scol, col: undefined, cord, maxLinks: clamp(Math.floor(160 / Math.max(1, L.units.length)), 12, 60) };
  const hook = c.susp === 'swag' ? +c.swag || 600 : 0;
  const cty = pend3Has(c.canopy) ? c.canopy : '';
  const link = (A, B, type = susp) => pendSuspension(mb, type === 'swag' ? 'wire' : type, A, B, so);
  mb.smooth(true);
  if (k === 'lpend') {
    const U = L.units,
      many = U.length > 1;
    const ns = nsOf(c, 1),
      kind = cty || (L.arr === 'bar' ? 'bar' : many ? 'plate' : 'round');
    const xs = U.map(u => u.x),
      R = L.R,
      a = clamp(R * 0.5, 30, 150);
    const x0 = Math.min(...xs) - 70 - (hook ? 0 : 0),
      x1 = Math.max(...xs) + 70;
    let under;
    if (hook) under = swagHook(mb, hook, z, scol || '#1d1f22', 0);
    if (hook) canopy(mb, 'round', 0, 0, z, col, { r: 50 });
    if (!hook) {
      if (many && (kind === 'bar' || kind === 'plate' || kind === 'shared')) {
        const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
        if (L.arr === 'cluster') under = canopy(mb, 'round', mx, 0, z, col, { r: L.rc + 70, t: 30 });
        else under = canopy(mb, kind === 'bar' ? 'bar' : 'plate', 0, 0, z, col, { x0, x1, hw: Math.max(60, R * 0.5) });
      } else if (many) {
        under = z - 26;
        for (const u of U) canopy(mb, kind === 'square' ? 'square' : 'round', u.x, u.y, z, col, { r: 46 });
      } else under = canopy(mb, kind === 'square' ? 'square' : 'round', U[0].x, 0, z, col, {});
    }
    for (const u of U) {
      const top = zt - u.dz;
      pendShade(mb, u.form, u.x, u.y, top, u.R, c, lampCol);
      if (ns > 1 || susp === 'leather') {
        const an = anchorsOf(ns, a);
        spiderTop(mb, u.x, u.y, top + 22, a, col);
        for (const [ax, ay] of an)
          link([hook ? hook + ax : u.x + ax, hook ? ay : u.y + ay, under], [u.x + ax, u.y + ay, top + 22]);
      } else link([hook ? hook : u.x, hook ? 0 : u.y, under], [u.x, u.y, top]);
    }
  } else if (k === 'lring') {
    const ns = nsOf(c, 3),
      sw = hook,
      h = +c.h || 50,
      w = (+c.sec || 40) / 2,
      kind = cty === 'shared' ? 'shared' : cty === 'square' ? 'square' : 'round',
      rr = Math.min(4, w / 3);
    let under = z - 26;
    if (sw) {
      swagHook(mb, sw, z, scol || '#1d1f22', 0);
      canopy(mb, 'round', 0, 0, z, col, { r: 50 });
    }
    if (kind === 'shared' && !sw) under = canopy(mb, 'round', 0, 0, z, col, { r: 80 });
    L.units.forEach((u, j) => {
      const Rj = u.R,
        top = zt - u.dz,
        bot = top - h,
        ring = (rad, zz) => seRing(sw, 0, rad, rad, 2, 2, zz, 96);
      mb.tag('Кольцо');
      sanLoft(
        mb,
        [
          ring(Rj + w - rr, bot),
          ring(Rj + w, bot + rr),
          ring(Rj + w, top - rr),
          ring(Rj + w - rr, top),
          ring(Rj - w + rr, top),
          ring(Rj - w, top - rr),
          ring(Rj - w, bot + rr),
          ring(Rj - w + rr, bot),
          ring(Rj + w - rr, bot)
        ],
        col,
        false,
        false
      );
      mb.tag('Рассеиватель (опал)');
      const lit = c.lit || 'down';
      if (lit === 'down' || lit === 'updown')
        sanStrip(mb, ring(Rj + w - 5, bot - 0.6), ring(Rj - w + 5, bot - 0.6), lampCol);
      if (lit === 'updown') sanStrip(mb, ring(Rj + w - 5, top + 0.6), ring(Rj - w + 5, top + 0.6), lampCol);
      if (lit === 'in') sanStrip(mb, ring(Rj - w - 0.6, bot + 6), ring(Rj - w - 0.6, top - 6), lampCol);
      if (lit === 'out') sanStrip(mb, ring(Rj + w + 0.6, bot + 6), ring(Rj + w + 0.6, top - 6), lampCol);
      const pts =
        ns === 1
          ? [[0, 0]]
          : Array.from({ length: ns }, (_, i) => [
              Math.cos((i / ns) * TAU + TAU / 12) * Rj,
              Math.sin((i / ns) * TAU + TAU / 12) * Rj
            ]);
      if (ns === 1) {
        const hz = Math.min(under - 40, top + Math.max(120, Rj * 0.5));
        link([sw, 0, under], [sw, 0, hz]);
        for (let i = 0; i < 3; i++)
          mb.tube(
            [sw, 0, hz],
            [sw + Math.cos((i / 3) * TAU) * Rj, Math.sin((i / 3) * TAU) * Rj, top],
            0.9,
            '#aeb4bb',
            5
          );
      } else
        for (const [x, y] of pts) {
          if (kind === 'shared') link([sw + x * 0.12, y * 0.12, under], [sw + x, y, top], susp);
          else {
            const u2 = canopy(mb, kind === 'square' ? 'square' : 'round', sw + x, y, z, col, { r: 20, t: 14 });
            link([sw + x, y, u2], [sw + x, y, top]);
          }
        }
    });
    mb.tag('Кабель питания');
    mb.tube([sw + 14, 0, zt], [sw + 14, 0, z - 14], 2.2, '#2b2f35', 8);
  } else if (k === 'lpendL') {
    const Lx = (+c.L || 1200) / 2,
      ms = c.side === 'R' ? -1 : 1,
      off = ms * (Lx - 90) + hook,
      zb = zt - 70,
      ns = nsOf(c, 2),
      xs =
        ns === 1
          ? [0]
          : ns === 2
            ? [-1, 1].map(s => s * (Lx - 90))
            : ns === 3
              ? [-(Lx - 90), 0, Lx - 90]
              : [-(Lx - 90), -(Lx - 90) / 3, (Lx - 90) / 3, Lx - 90],
      kind = cty === 'bar' || cty === 'shared' ? 'bar' : cty === 'square' ? 'square' : 'round';
    let under = z - 12;
    if (hook) {
      swagHook(mb, hook, z, scol || '#1d1f22', 0);
      canopy(mb, 'round', 0, 0, z, col, { r: 50 });
    }
    if (kind === 'bar') under = canopy(mb, 'bar', 0, 0, z, col, { x0: off - Lx + 40, x1: off + Lx - 40 });
    for (const x of xs) {
      if (kind !== 'bar') under = canopy(mb, kind, off + x, 0, z, col, { r: 32, t: 12 });
      if (ns === 1) {
        const hz = Math.min(under - 40, zt + 220);
        link([off, 0, under], [off, 0, hz]);
        for (const s of [-1, 1]) mb.tube([off, 0, hz], [off + s * (Lx - 90), 0, zt], 0.9, '#aeb4bb', 5);
      } else link([off + x, 0, under], [off + x, 0, zt + 4]);
    }
    mb.lod('n');
    mb.tag('Кабель питания');
    mb.tube([off - ms * (Lx - 90) + 14, 0, zt], [off - ms * (Lx - 90) + 14, 0, z - 12], 2.2, '#2b2f35', 8);
    mb.lod('');
    mb.tag('Корпус линейного светильника');
    mb.rbox(off - Lx + 3, -30, zb, off + Lx - 3, 30, zt, 4, col, 3);
    mb.tag('Торцевые заглушки');
    mb.rbox(off - Lx, -30.5, zb - 0.5, off - Lx + 4, 30.5, zt + 0.5, 2, '#2f3236', 2);
    mb.rbox(off + Lx - 4, -30.5, zb - 0.5, off + Lx, 30.5, zt + 0.5, 2, '#2f3236', 2);
    mb.tag('Рассеиватель (опал)');
    mb.box(off - Lx + 6, -24, zb - 0.5, off + Lx - 6, 24, zb + 6, '#1f2124');
    mb.rbox(off - Lx + 8, -21, zb + 1, off + Lx - 8, 21, zb + 8, 6, lampCol, 3);
  } else if (L.form === 'sputnik') {
    const R = L.R,
      hubZ = zt,
      pr = L.units[0] ? L.units[0].R : 50;
    const under = hook
      ? swagHook(mb, hook, z, scol || '#1d1f22', 0)
      : canopy(
          mb,
          cty === 'shared' ? 'plate' : cty === 'square' ? 'square' : 'round',
          0,
          0,
          z,
          col,
          cty === 'shared' ? { x0: -120, x1: 120, hw: 110 } : {}
        );
    if (hook) canopy(mb, 'round', 0, 0, z, col, { r: 50 });
    link([hook, 0, under], [hook, 0, hubZ + 18]);
    mb.tag('Центральный узел');
    sphere(mb, hook, 0, hubZ, 20, col, 24);
    const tint = pend3Has(c.pcol) ? c.pcol : null;
    for (const a of L.arms) {
      const A = [hook + a.d[0] * 14, a.d[1] * 14, hubZ + a.d[2] * 14],
        B = [hook + a.e[0], a.e[1], hubZ + a.e[2]];
      mb.tag('Рожки');
      mb.tube(A, B, 3.5, col, 10);
      const fr = oriented(mb, B, a.d);
      const m = fr.mb;
      m.smooth(true);
      m.tag('Патрон');
      m.cyl(0, 0, 0, 30, 15, col, 18);
      m.tag('Лампа');
      const R2 = pr * 0.62;
      pendLathe(
        m,
        [
          [11, 30],
          [R2 * 0.55, 30 + R2 * 0.5],
          [R2, 30 + R2 * 1.2],
          [R2 * 0.75, 30 + R2 * 2.1],
          [1, 30 + R2 * 2.5]
        ],
        0,
        0,
        tint || '#e6edf0',
        24,
        0.32
      );
      sphere(m, 0, 0, 30 + R2 * 1.3, R2 * 0.3, lampCol, 14);
      fr.flush();
    }
    void R;
  } else if (L.form === 'spider') {
    const U = L.units,
      kind = cty === 'square' ? 'square' : cty === 'round' ? 'round' : 'plate',
      cr = Math.max(60, L.R * 0.22);
    const under =
      kind === 'plate'
        ? canopy(mb, 'round', 0, 0, z, col, { r: cr + 40, t: 30 })
        : canopy(mb, kind, 0, 0, z, col, { r: cr });
    const ns = nsOf(c, 1);
    for (const u of U) {
      const top = zt - u.dz,
        a = Math.atan2(u.y, u.x),
        sx = Math.cos(a) * cr * 0.55,
        sy = Math.sin(a) * cr * 0.55;
      pendShade(mb, u.form, u.x, u.y, top, u.R, c, lampCol);
      if (ns > 1) {
        const an = anchorsOf(ns, clamp(u.R * 0.5, 30, 80));
        spiderTop(mb, u.x, u.y, top + 22, clamp(u.R * 0.5, 30, 80), col);
        for (const [ax, ay] of an) link([sx, sy, under], [u.x + ax, u.y + ay, top + 22]);
      } else link([sx, sy, under], [u.x, u.y, top]);
    }
  }
  mb.lod('');
}

