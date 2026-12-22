/**
 * blocks/building/openings/door-hw.js
 *
 * Shaped parts of an interior door in 3D: the leaf by its style (flat, panelled, ribbed, grooved, glazed with beads and
 * a glazing grid, aluminium edges), hinges, handles in three series, lock fittings, lock faceplate and strike, stops and
 * an overhead closer with a working arm. Coordinates of a door: s — along the wall, d — across it, z — up; a leaf
 * builder (lm) turns with the leaf, the frame builder (mb) stays.
 *
 * Detail by distance: screws, keyways, caps and indicators are near-only (mb.lod('n')); far away a door keeps its leaf,
 * frame and the silhouette of the hardware.
 */
import { roundPath } from '../../../core/mesh.js';
import { skinPut } from '../../catalog/index.js';
import { doorBackset, lockMill, sealCalc } from './door-drawings.js';
import { doorHingesPut, doorLockPut } from './door-models.js';
import { ENTRY_GAP, leafFree, leafRot } from './doors.js';

export const LEAF_ST = {
  flat: 'Гладкое',
  panel: 'Филёнчатое',
  ribs: 'Реечное (рифлёное)',
  lines: 'С горизонтальными пазами'
};
export const HANDLE_SER = { round: 'Круг', square: 'Квадрат', slim: 'Минимал (тонкая розетка)' };
export const CLOSER_T = { none: 'Без доводчика', arm: 'Накладной с рычагом', hidden: 'Скрытый (в полотне)' };
export const GLASS_K = {
  matte: 'Матовое (сатин)',
  clear: 'Прозрачное',
  bronze: 'Тонированное бронза',
  graphite: 'Тонированное графит'
};
export const GLASS_GRID = {
  '1x1': 'Без раскладки',
  '1x2': '2 по высоте',
  '1x3': '3 по высоте',
  '1x4': '4 по высоте',
  '2x3': '2 × 3',
  '2x4': '2 × 4'
};
const GLASS_C = {
  clear: ['#bfdbe8', 0.28],
  matte: ['#e6ecee', 0.78],
  bronze: ['#8e6f4e', 0.5],
  graphite: ['#4a5056', 0.55]
};
const DARK = '#1c1d1f',
  RUBBER = '#2a2b2d',
  ALU = '#a9adb0';
const lo = (a, b) => Math.min(a, b),
  hi = (a, b) => Math.max(a, b);
/** Box between two corner points in any order. */
function bx(m, a0, b0, c0, a1, b1, c1, col, r, k) {
  const x0 = lo(a0, a1),
    x1 = hi(a0, a1),
    y0 = lo(b0, b1),
    y1 = hi(b0, b1),
    z0 = lo(c0, c1),
    z1 = hi(c0, c1);
  if (r) m.rbox(x0, y0, z0, x1, y1, z1, r, col, k || 3);
  else m.box(x0, y0, z0, x1, y1, z1, col);
}
/** Two triangles both ways (no back-face holes): a flat quad in the leaf. */
function quad(m, col, a, b, c, d) {
  m.tri3(col, a, b, c);
  m.tri3(col, a, c, d);
  m.tri3(col, a, c, b);
  m.tri3(col, a, d, c);
}
/** A slightly darker shade (grooves and recesses read as cuts). */
function doorShade(hex, k) {
  const n = parseInt(String(hex).slice(1, 7), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}

/* ---------- leaf ---------- */
export function leafBody(lm, l, M, c, col) {
  const { sa, sb, dlo, dhi } = l,
    z0 = M.zb,
    z1 = M.zt,
    L = c.leaf;
  lm.tag('Полотно');
  // a stepped steel leaf: the lip in the rabbet of the frame, the body between the stops (doors.js leafStep)
  if (l.st) {
    const st = l.st,
      dF = st.d0 === dhi ? dlo : dhi;
    bx(lm, sa, Math.min(st.d0, st.d1), z0, sb, Math.max(st.d0, st.d1), z1, col, 2, 2);
    bx(lm, st.ba, Math.min(dF, st.d1), z0, st.bb, Math.max(dF, st.d1), st.zt, col, 1, 1);
    return;
  }
  if (L.glass && L.glass !== 'none') leafGlass(lm, l, M, c, col);
  else {
    const st = L.style || 'flat';
    if (st === 'panel') leafPanels(lm, l, M, c, col);
    else if (st === 'ribs') {
      const S_ = 44,
        dep = 5,
        core = doorShade(col, 0.9);
      bx(lm, sa, dlo, z0, sa + S_, dhi, z1, col, 2, 2);
      bx(lm, sb - S_, dlo, z0, sb, dhi, z1, col, 2, 2);
      bx(lm, sa + S_ - 1, dlo, z1 - S_, sb - S_ + 1, dhi, z1, col, 2, 2);
      bx(lm, sa + S_ - 1, dlo, z0, sb - S_ + 1, dhi, z0 + S_, col, 2, 2);
      lm.box(sa + S_, dlo + dep, z0 + S_, sb - S_, dhi - dep, z1 - S_, core);
      const w = sb - sa - 2 * S_,
        pitch = 30,
        n = Math.max(1, Math.floor((w + 8) / pitch)),
        rw = (w - (n - 1) * 8) / n;
      for (let i = 0; i < n; i++) {
        const x = sa + S_ + i * (rw + 8);
        bx(lm, x, dlo, z0 + S_, x + rw, dlo + dep + 1, z1 - S_, col, 2, 2);
        bx(lm, x, dhi - dep - 1, z0 + S_, x + rw, dhi, z1 - S_, col, 2, 2);
      }
    } else if (st === 'lines') {
      const n = Math.max(1, Math.min(12, L.lines | 0 || 4)),
        g = 4,
        dep = 3;
      lm.box(sa + 2, dlo + dep, z0 + 2, sb - 2, dhi - dep, z1 - 2, doorShade(col, 0.82));
      let zz = z0;
      for (let k = 1; k <= n + 1; k++) {
        const ze = k <= n ? z0 + ((z1 - z0) * k) / (n + 1) - g / 2 : z1;
        bx(lm, sa, dlo, zz, sb, dhi, ze, col, 1.5, 2);
        zz = ze + g;
      }
    } else bx(lm, sa, dlo, z0, sb, dhi, z1, col, 2, 2);
  }
  // aluminium edges (premium hidden doors): a thin band round the leaf
  if (L.edge === 'alu') {
    lm.tag('Алюминиевая кромка');
    lm.box(sa - 1.2, dlo, z0, sa + 0.3, dhi, z1, ALU);
    lm.box(sb - 0.3, dlo, z0, sb + 1.2, dhi, z1, ALU);
    lm.box(sa - 1.2, dlo, z1 - 0.3, sb + 1.2, dhi, z1 + 1.2, ALU);
    lm.box(sa - 1.2, dlo, z0 - 1.2, sb + 1.2, dhi, z0 + 0.3, ALU);
  }
}
/** Panelled leaf: stiles and rails, recessed fields with a bevel on both faces. */
function leafPanels(lm, l, M, c, col) {
  const { sa, sb, dlo, dhi } = l,
    z0 = M.zb,
    z1 = M.zt;
  const n = Math.max(1, Math.min(5, c.leaf.panels | 0 || 2)),
    S_ = Math.min(110, (sb - sa) * 0.16),
    TR = 110,
    BR = 170,
    MR = 100;
  bx(lm, sa, dlo, z0, sa + S_, dhi, z1, col, 2, 2);
  bx(lm, sb - S_, dlo, z0, sb, dhi, z1, col, 2, 2);
  const hTot = z1 - z0 - TR - BR - (n - 1) * MR,
    ph = hTot / n;
  const rails = [[z1 - TR, z1]];
  const fields = [];
  let zt = z1 - TR;
  for (let i = 0; i < n; i++) {
    const zb = zt - ph;
    fields.push([zb, zt]);
    if (i < n - 1) rails.push([zb - MR, zb]);
    zt = zb - MR;
  }
  rails.push([z0, z0 + BR]);
  for (const [a, b] of rails) bx(lm, sa + S_ - 1, dlo, a, sb - S_ + 1, dhi, b, col, 2, 2);
  const x0 = sa + S_,
    x1 = sb - S_,
    rec = 12,
    rise = 3,
    bev = 32,
    sh = doorShade(col, 0.94);
  for (const [za, zb] of fields) {
    lm.box(x0, dlo + rec, za, x1, dhi - rec, zb, col);
    for (const [fd, sg] of [
      [dlo, -1],
      [dhi, 1]
    ]) {
      const dO = fd - sg * rec,
        dI = fd - sg * rise;
      const O = [
          [x0, dO, za],
          [x1, dO, za],
          [x1, dO, zb],
          [x0, dO, zb]
        ],
        I = [
          [x0 + bev, dI, za + bev],
          [x1 - bev, dI, za + bev],
          [x1 - bev, dI, zb - bev],
          [x0 + bev, dI, zb - bev]
        ];
      for (let k = 0; k < 4; k++) quad(lm, sh, O[k], O[(k + 1) % 4], I[(k + 1) % 4], I[k]);
      quad(lm, col, I[0], I[1], I[2], I[3]);
    }
  }
}
/** Glazed leaf: stiles and rails, glazing beads on both faces, a glazing grid. */
function leafGlass(lm, l, M, c, col) {
  const { sa, sb, dlo, dhi } = l,
    z0 = M.zb,
    z1 = M.zt;
  const full = c.leaf.glass === 'full';
  const st = full ? 75 : 130,
    rt = full ? 75 : 130,
    rb = full ? 140 : 220;
  bx(lm, sa, dlo, z0, sa + st, dhi, z1, col, 2, 2);
  bx(lm, sb - st, dlo, z0, sb, dhi, z1, col, 2, 2);
  bx(lm, sa + st - 1, dlo, z1 - rt, sb - st + 1, dhi, z1, col, 2, 2);
  bx(lm, sa + st - 1, dlo, z0, sb - st + 1, dhi, z0 + rb, col, 2, 2);
  const gx0 = sa + st,
    gx1 = sb - st,
    gz0 = z0 + rb,
    gz1 = z1 - rt,
    gm = (dlo + dhi) / 2;
  const [gc, gop] = GLASS_C[c.leaf.glassK || 'matte'] || GLASS_C.matte;
  lm.tag('Стекло');
  lm.box(gx0, gm - 3, gz0, gx1, gm + 3, gz1, gc, gop);
  lm.tag('Штапик');
  const bw = 12;
  for (const [fd, sg] of [
    [dlo, -1],
    [dhi, 1]
  ]) {
    const a = gm + sg * 3,
      b = fd - sg * 1;
    bx(lm, gx0, a, gz0, gx0 + bw, b, gz1, col, 3, 2);
    bx(lm, gx1 - bw, a, gz0, gx1, b, gz1, col, 3, 2);
    bx(lm, gx0, a, gz1 - bw, gx1, b, gz1, col, 3, 2);
    bx(lm, gx0, a, gz0, gx1, b, gz0 + bw, col, 3, 2);
  }
  const [cols, rows] = String(c.leaf.grid || '1x1')
    .split('x')
    .map(v => Math.max(1, +v || 1));
  if (cols > 1 || rows > 1) {
    lm.tag('Раскладка');
    const mw = 22;
    for (let i = 1; i < cols; i++) {
      const x = gx0 + ((gx1 - gx0) * i) / cols;
      bx(lm, x - mw / 2, dlo + 6, gz0, x + mw / 2, dhi - 6, gz1, col, 2, 2);
    }
    for (let j = 1; j < rows; j++) {
      const z = gz0 + ((gz1 - gz0) * j) / rows;
      bx(lm, gx0, dlo + 6, z - mw / 2, gx1, dhi - 6, z + mw / 2, col, 2, 2);
    }
  }
}

/* ---------- hinges ---------- */
export function hingeSet(mb, lm, l, M, c, hz) {
  const hc = c.hinges.color,
    ht = c.hinges.type,
    dp = l.dp,
    hs = l.hs,
    dir = l.dir,
    { dlo, dhi } = l;
  mb.tag('Петли');
  lm.tag('Петли');
  // the manufacturer model of the chosen hinge (door-models.js): it replaces the parametric graphics below
  if (l.hw && l.hw.hinge) return doorHingesPut(l.hw, mb, lm);
  const knuckle = (m, z0, z1, r) => {
    m.cyl(hs, dp + 4, z0, z1, r, hc, 20);
  };
  const capDown = (m, z, r) => m.cyl(hs, dp + 4, z - 5, z, r * 0.45, hc, 16, undefined, r * 0.92);
  const capUp = (m, z, r) => m.cyl(hs, dp + 4, z, z + 5, r * 0.92, hc, 16, undefined, r * 0.45);
  for (const z of hz) {
    if (ht === 'card') {
      knuckle(mb, z - 55, z - 1, 7);
      knuckle(lm, z + 1, z + 55, 7);
      mb.lod('n');
      lm.lod('n');
      capDown(mb, z - 55, 7);
      capUp(lm, z + 55, 7);
      mb.cyl(hs, dp + 4, z - 1, z + 1, 5.5, '#8f9396', 12);
      // the cards in the rabbet: from the knuckle on the face (dp, +y outwards) INTO the thickness of the leaf
      // and of the frame — seen when the door is open, with their screws
      for (const [m, sg] of [
        [mb, -1],
        [lm, 1]
      ]) {
        const s0 = hs + sg * dir * 0.2,
          s1 = hs + sg * dir * 2.6;
        bx(m, s0, dp - 28, z - 50, s1, dp - 2, z + 50, hc);
        for (const zz of [z - 32, z, z + 32])
          m.tube([s1, dp - 15, zz], [s1 + sg * dir * 0.8, dp - 15, zz], 3.2, '#8f9396', 10);
      }
      mb.lod('');
      lm.lod('');
    } else if (ht === 'butterfly') {
      knuckle(mb, z - 50, z + 50, 6);
      mb.lod('n');
      capDown(mb, z - 50, 6);
      capUp(mb, z + 50, 6);
      mb.lod('');
      const face = dp + 1.5;
      bx(mb, hs, dp, z - 50, hs - dir * 38, face, z + 50, hc, 0.6, 1);
      bx(lm, hs, dp, z - 50, hs + dir * 38, face, z + 50, hc, 0.6, 1);
      mb.lod('n');
      lm.lod('n');
      for (const zz of [z - 34, z, z + 34]) {
        mb.tube([hs - dir * 22, face, zz], [hs - dir * 22, face + 0.9, zz], 3, '#8f9396', 10);
        lm.tube([hs + dir * 22, face, zz], [hs + dir * 22, face + 0.9, zz], 3, '#8f9396', 10);
      }
      mb.lod('');
      lm.lod('');
    } else if (ht === 'barrel') {
      knuckle(mb, z + 4, z + 48, 7);
      knuckle(lm, z - 48, z - 4, 7);
      mb.lod('n');
      lm.lod('n');
      capUp(mb, z + 48, 7);
      capDown(lm, z - 48, 7);
      lm.cyl(hs, dp + 4, z - 4, z + 4, 6.2, '#8f9396', 12);
      // threaded pins into the frame and the leaf edge
      mb.tube([hs, dp + 4, z + 26], [hs - dir * 18, dp - 12, z + 26], 2.6, '#8f9396', 8);
      lm.tube([hs, dp + 4, z - 26], [hs + dir * 18, dp - 12, z - 26], 2.6, '#8f9396', 8);
      mb.lod('');
      lm.lod('');
    } else {
      // concealed 3D hinge: bodies mortised in the leaf edge and the frame, the arms between them
      bx(lm, hs + dir * 3, dlo + 9, z - 62, hs + dir * 26, dhi - 9, z + 62, hc, 1.5, 2);
      bx(mb, hs - dir * 2, dlo + 9, z - 62, hs - dir * 22, dhi - 9, z + 62, hc, 1.5, 2);
      lm.lod('n');
      mb.lod('n');
      bx(lm, hs + dir * 0.5, dlo + 13, z - 40, hs + dir * 4, dhi - 13, z + 40, '#8f9396');
      for (const zz of [z - 50, z + 50]) {
        lm.tube([hs + dir * 2.6, (dlo + dhi) / 2, zz], [hs + dir * 3.4, (dlo + dhi) / 2, zz], 3, '#7d8185', 10);
        mb.tube([hs - dir * 1.6, (dlo + dhi) / 2, zz], [hs - dir * 2.4, (dlo + dhi) / 2, zz], 3, '#7d8185', 10);
      }
      lm.lod('');
      mb.lod('');
    }
  }
}

/* ---------- handles and lock fittings ---------- */
/** Rosette on the face: depth from the face df outwards (sg). */
function rosette(lm, ser, x, df, sg, z, col, small) {
  const r = small ? 23 : 26;
  if (ser === 'square') bx(lm, x - r, df, z - r, x + r, df + sg * 9, z + r, col, 2.5, 3);
  else if (ser === 'slim')
    lm.sweep(
      [
        [x, df, z],
        [x, df + sg * 4.5, z]
      ],
      r - 1,
      col,
      40
    );
  else {
    lm.sweep(
      [
        [x, df, z],
        [x, df + sg * 6, z]
      ],
      r,
      col,
      40
    );
    lm.sweep(
      [
        [x, df + sg * 6, z],
        [x, df + sg * 9.5, z]
      ],
      r - 2.5,
      col,
      40
    );
  }
}
/** Lever from the rosette towards the leaf middle (dir: hinge side direction). */
function lever(lm, ser, x, df, sg, z, dir, col) {
  if (ser === 'square') {
    bx(lm, x - 8, df, z - 8, x + 8, df + sg * 50, z + 8, col, 2, 2);
    bx(lm, x + dir * 8, df + sg * 40, z - 9, x - dir * 132, df + sg * 56, z + 9, col, 4, 3);
  } else if (ser === 'slim') {
    lm.tube([x, df, z], [x, df + sg * 44, z], 7, col, 20);
    bx(lm, x + dir * 7, df + sg * 38, z - 7, x - dir * 124, df + sg * 46, z + 7, col, 3.5, 3);
  } else {
    const P = roundPath(
      [
        [x, df, z],
        [x, df + sg * 50, z],
        [x - dir * 124, df + sg * 50, z]
      ],
      22
    ).pts;
    lm.sweep(P, 8.5, col, 24);
    const e = P[P.length - 1];
    lm.rbox(e[0] - 8.6, e[1] - 8.6, e[2] - 8.6, e[0] + 8.6, e[1] + 8.6, e[2] + 8.6, 8.6, col, 4);
  }
}
/** Cylinder or privacy fitting under the handle (zl). inside: the face of the swing side. */
function lockFit(lm, c, ser, x, df, sg, zl, col, cylM) {
  const t = c.lock.type;
  if (t !== 'cyl' && t !== 'wc') return;
  rosette(lm, ser, x, df, sg, zl, col, true);
  const f = df + sg * (ser === 'slim' ? 4.5 : 9.5);
  if (t === 'cyl' && cylM) return; // the cylinder model (door-models.js) stands through the rosette
  if (t === 'cyl') {
    lm.sweep(
      [
        [x, f, zl],
        [x, f + sg * 2.5, zl]
      ],
      8.6,
      '#b8bcc0',
      24
    );
    lm.lod('n');
    bx(lm, x - 1.3, f + sg * 2.5, zl - 6.5, x + 1.3, f + sg * 2.9, zl + 3, DARK);
    lm.sweep(
      [
        [x, f + sg * 2.5, zl + 1.5],
        [x, f + sg * 2.9, zl + 1.5]
      ],
      2.6,
      DARK,
      12
    );
    lm.lod('');
  } else if (sg > 0) {
    // inside: the thumb-turn
    lm.sweep(
      [
        [x, f, zl],
        [x, f + sg * 6, zl]
      ],
      10,
      col,
      24
    );
    bx(lm, x - 3.5, f + sg * 5, zl - 15, x + 3.5, f + sg * 21, zl + 15, col, 3, 3);
  } else {
    // outside: emergency slot and the free / engaged indicator
    lm.sweep(
      [
        [x, f, zl],
        [x, f + sg * 2, zl]
      ],
      9,
      '#b8bcc0',
      24
    );
    lm.lod('n');
    bx(lm, x - 6, f + sg * 2, zl - 1, x + 6, f + sg * 2.4, zl + 1, DARK);
    bx(lm, x - 4, f + sg * 2, zl + 3, x + 4, f + sg * 2.4, zl + 7, '#c0392b');
    lm.lod('');
  }
}
export function handleSet(lm, mb, l, M, c) {
  const { sa, sb, dlo, dhi, dir } = l;
  const hw = l.hw || {},
    cylM = !!hw.cyl;
  const free = leafFree(l).s,
    hx = hw.hx ?? free - dir * doorBackset(c),
    hz = c.handle.h,
    col = c.handle.color,
    ser = c.handle.series || 'round',
    ty = c.handle.type,
    zl = hz - 85;
  lm.tag('Ручка');
  for (const [df, sg] of [
    [dhi, 1],
    [dlo, -1]
  ]) {
    // the user's own handle model: the lever towards the hinges on both faces
    if (skinPut(lm, 'door.handle.' + ty, (x, y, z) => [hx - dir * x, df - sg * y, hz + z], 'Ручка', col)) continue;
    if (ty === 'rosette') {
      rosette(lm, ser, hx, df, sg, hz, col);
      lever(lm, ser, hx, df + sg * (ser === 'slim' ? 4.5 : 9.5), sg, hz, dir, col);
      lm.tag('Замок');
      lockFit(lm, c, ser, hx, df, sg, zl, col, cylM);
      lm.tag('Ручка');
    } else if (ty === 'norose') {
      // no rosette: the lever rises straight from a thin disc set flush into the leaf
      lm.sweep(
        [
          [hx, df - sg * 4, hz],
          [hx, df + sg * 0.6, hz]
        ],
        25,
        col,
        40
      );
      lever(lm, ser === 'square' ? 'square' : 'slim', hx, df, sg, hz, dir, col);
      lm.tag('Замок');
      lockFit(lm, c, 'slim', hx, df, sg, zl, col, cylM);
      lm.tag('Ручка');
    } else if (ty === 'knob') {
      rosette(lm, ser === 'square' ? 'round' : ser, hx, df, sg, hz, col);
      lm.tube([hx, df, hz], [hx, df + sg * 34, hz], 9, col, 20);
      const cd = df + sg * 56;
      lm.rbox(hx - 28, cd - 22, hz - 28, hx + 28, cd + 22, hz + 28, 22, col, 5);
      lm.tag('Замок');
      lockFit(lm, c, ser === 'square' ? 'round' : ser, hx, df, sg, zl, col, cylM);
      lm.tag('Ручка');
    } else if (ty === 'plate') {
      bx(lm, hx - 25, df, hz - 175, hx + 25, df + sg * 8, hz + 75, col, 3, 3);
      lever(lm, ser, hx, df + sg * 8, sg, hz, dir, col);
      if (c.lock.type === 'cyl' || c.lock.type === 'wc') {
        lm.tag('Замок');
        const f = df + sg * 8;
        if (c.lock.type === 'cyl' && !cylM) {
          lm.sweep(
            [
              [hx, f, zl],
              [hx, f + sg * 2.5, zl]
            ],
            8.6,
            '#b8bcc0',
            24
          );
          lm.lod('n');
          bx(lm, hx - 1.3, f + sg * 2.5, zl - 6.5, hx + 1.3, f + sg * 2.9, zl + 3, DARK);
          lm.lod('');
        } else bx(lm, hx - 3.5, f, zl - 15, hx + 3.5, f + sg * 16, zl + 15, col, 3, 3);
        lm.tag('Ручка');
      }
    } else if (ty === 'pull') {
      if (ser === 'square') {
        for (const zz of [hz - 150, hz + 150]) bx(lm, hx - 9, df, zz - 9, hx + 9, df + sg * 45, zz + 9, col, 2, 2);
        bx(lm, hx - 10, df + sg * 35, hz - 165, hx + 10, df + sg * 55, hz + 165, col, 3, 3);
      } else {
        const P = roundPath(
          [
            [hx, df, hz - 150],
            [hx, df + sg * 48, hz - 150],
            [hx, df + sg * 48, hz + 150],
            [hx, df, hz + 150]
          ],
          32
        ).pts;
        lm.sweep(P, ser === 'slim' ? 8 : 12, col, 24);
      }
    } else if (ty === 'flush') {
      // recessed pull: a dark pocket with a thin metal rim
      bx(lm, hx - 17, df - sg * 0.2, hz - 85, hx + 17, df + sg * 0.3, hz + 85, DARK);
      bx(lm, hx - 19, df, hz - 87, hx - 17, df + sg * 1.2, hz + 87, col);
      bx(lm, hx + 17, df, hz - 87, hx + 19, df + sg * 1.2, hz + 87, col);
      bx(lm, hx - 17, df, hz + 85, hx + 17, df + sg * 1.2, hz + 87, col);
      bx(lm, hx - 17, df, hz - 87, hx + 17, df + sg * 1.2, hz - 85, col);
    }
  }
  // the manufacturer model of the lock with its strike and cylinder (door-models.js) replaces the faceplate and the strike below
  if (hw.lock) return doorLockPut(hw, mb, lm, +c.open || 0);
  // lock faceplate on the leaf edge, strike plate on the frame
  // the lock stands by its body: the middle of the lock is `sp` below the axis of the handle (the drawing of the lock)
  const hp = hz - ((lockMill(c) || {}).sp || 0),
    mid = leafFree(l).mid,
    mag = c.lock.type === 'magnetic' || c.lock.type === 'none';
  lm.tag('Замок');
  bx(lm, free, mid - 10, hp - (mag ? 60 : 120), free + dir * 1.6, mid + 10, hp + (mag ? 60 : 120), '#b8bcc0', 0.8, 1);
  lm.lod('n');
  if (mag)
    lm.sweep(
      [
        [free + dir * 1.6, mid, hp],
        [free + dir * 2.2, mid, hp]
      ],
      7,
      DARK,
      16
    );
  else {
    bx(lm, free + dir * 1.6, mid - 7, hp - 10, free + dir * 4, mid + 7, hp + 10, '#9ea2a6', 1.5, 2);
    if (c.lock.type === 'cyl')
      bx(lm, free + dir * 1.6, mid - 6, zl - 12, free + dir * 3, mid + 6, zl + 12, '#9ea2a6', 1, 1);
  }
  for (const zz of [hp - (mag ? 45 : 105), hp + (mag ? 45 : 105)])
    lm.tube([free + dir * 1.6, mid, zz], [free + dir * 2.2, mid, zz], 2.8, '#8f9396', 10);
  lm.lod('');
  mb.tag('Ответная планка');
  const sx = free + dir * 2.5;
  bx(mb, sx, mid - 12, hp - 45, sx + dir * 2, mid + 12, hp + 45, mag ? '#5a5f64' : '#b8bcc0', 0.8, 1);
  mb.lod('n');
  bx(mb, sx - dir * 0.3, mid - 5, hp - 12, sx + dir * 0.2, mid + 5, hp + 12, DARK);
  mb.lod('');
}

/* ---------- stops ---------- */
export function stopSet(mb, l, M, c, sp) {
  mb.tag('Стопор');
  const col = c.stop.color;
  if (c.stop.type === 'floor' && sp) {
    mb.cyl(sp[0], sp[1], 0, 4, 22, col, 32, undefined, 20);
    mb.cyl(sp[0], sp[1], 4, 30, 14, col, 28);
    mb.cyl(sp[0], sp[1], 30, 41, 15.5, RUBBER, 28);
    mb.lod('n');
    mb.cyl(sp[0], sp[1], 41, 43, 15.5, RUBBER, 28, undefined, 13);
    mb.lod('');
  } else if (c.stop.type === 'wall' && !M.mir) {
    const sxw = l.hs - l.dir * (l.w - 90);
    mb.sweep(
      [
        [sxw, 0, 150],
        [sxw, 6, 150]
      ],
      24,
      col,
      32
    );
    mb.tube([sxw, 6, 150], [sxw, 40, 150], 12, col, 24);
    mb.tube([sxw, 40, 150], [sxw, 50, 150], 13.5, RUBBER, 24);
  } else if (c.stop.type === 'hidden') {
    // concealed stop: the body in the frame head over the leaf; its rail is in the leaf top (doorInner3)
    const s0 = l.hs - l.dir * 80,
      dm = (l.dlo + l.dhi) / 2;
    bx(mb, s0, dm - 11, M.zt + 2, s0 - l.dir * 190, dm + 11, M.zt + 30, DARK);
  }
}

/**
 * Concealed parts of a door: the lock body in its mortise, the rabbet seal in the frame, an automatic drop threshold
 * in the leaf bottom and the rail of a concealed stop in the leaf top. Inside the leaf they show in the transparent
 * and exploded views of the object dialog; in the model they are covered by the leaf.
 */
export function doorInner3(mb, lm, l, M, c) {
  const { sa, sb, dlo, dhi, dir } = l;
  const dm = (dlo + dhi) / 2;
  const free = dir > 0 ? sb : sa;
  if (l.act && c.mode !== 'entry') {
    const L = lockMill(c);
    // the case of a lock model is a part of the model (doorLockPut)
    if (L && !(l.hw && l.hw.lock)) {
      const hz = c.handle.h - (L.sp || 0);
      lm.tag('Замок (корпус)');
      bx(
        lm,
        free,
        dm - L.body[0] / 2,
        hz - L.body[1] / 2,
        free - dir * L.body[2],
        dm + L.body[0] / 2,
        hz + L.body[1] / 2,
        '#8d9196'
      );
      bx(
        lm,
        free,
        dm - L.face[0] / 2,
        hz - L.face[1] / 2,
        free + dir * 0.4,
        dm + L.face[0] / 2,
        hz + L.face[1] / 2,
        ALU
      );
    }
    if (c.stop.type === 'hidden') {
      lm.tag('Стопор (рельс)');
      const s0 = l.hs - dir * 80;
      bx(lm, s0, dm - 9, M.zt - 20, s0 - dir * 260, dm + 9, M.zt - 0.5, ALU);
    }
  }
  const thr = (c.thr && c.thr.type) || 'none';
  if (thr === 'drop') {
    lm.tag('Порог автоматический');
    bx(lm, sa + 10, dm - 7, M.zb + 0.5, sb - 10, dm + 7, M.zb + 29, ALU);
    bx(lm, sa + 12, dm - 6, M.zb - 1.5, sb - 12, dm + 6, M.zb + 0.5, RUBBER);
  }
}
/** The rabbet seal of the frame round the leaves (stays with the frame). */
export function doorSeal3(mb, M, c) {
  if (!sealCalc(null, M).len) return;
  mb.tag('Уплотнитель');
  const sa = Math.min(...M.leaves.map(l => l.sa)),
    sb = Math.max(...M.leaves.map(l => l.sb));
  // a stepped leaf: the contour lies in the rabbet, squeezed between the lip back and the stop face of the frame
  const l0 = M.leaves[0];
  if (l0.st) {
    const a = l0.st.d1,
      b = a + (l0.st.d1 < l0.st.d0 ? -1 : 1) * ENTRY_GAP.seal;
    const y0 = Math.min(a, b) + 0.3,
      y1 = Math.max(a, b) - 0.3;
    bx(mb, sa + 4, y0, M.zb + 2, sa + 12, y1, M.zt - 4, RUBBER);
    bx(mb, sb - 12, y0, M.zb + 2, sb - 4, y1, M.zt - 4, RUBBER);
    bx(mb, sa + 4, y0, M.zt - 12, sb - 4, y1, M.zt - 4, RUBBER);
    return;
  }
  const d0 = Math.min(...M.leaves.map(l => l.dlo));
  bx(mb, sa + 3, d0 - 0.5, M.zb + 2, sa + 11, d0 - 4.5, M.zt - 3, RUBBER);
  bx(mb, sb - 3, d0 - 0.5, M.zb + 2, sb - 11, d0 - 4.5, M.zt - 3, RUBBER);
  bx(mb, sa + 3, d0 - 0.5, M.zt - 11, sb - 3, d0 - 4.5, M.zt - 3, RUBBER);
}

/* ---------- overhead closer with a working arm ---------- */
/** The arm of the overhead closer at the angle a of the leaf, in the plan of the door: P — the spindle, E — the joint, B — the bracket of the frame. */
function closerArm(l, a) {
  const { hs, dir, dhi } = l;
  const P = leafRot(l, hs + dir * 110, dhi + 23, a),
    B = [hs + dir * 430, dhi + 12];
  const L1 = 240,
    L2 = 250,
    dx = B[0] - P[0],
    dy = B[1] - P[1],
    D = Math.max(1e-6, Math.hypot(dx, dy));
  let E;
  if (D >= L1 + L2 - 1) E = [P[0] + (dx / D) * L1, P[1] + (dy / D) * L1];
  else {
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D),
      h = Math.sqrt(Math.max(0, L1 * L1 - a * a)),
      mx = P[0] + (dx / D) * a,
      my = P[1] + (dy / D) * a;
    const E1 = [mx - (dy / D) * h, my + (dx / D) * h],
      E2 = [mx + (dy / D) * h, my - (dx / D) * h];
    E = E1[1] > E2[1] ? E1 : E2;
  }
  return { P, E, B };
}
/** The frame of a bar from A to B of the plan: x — along it (1 = its length: the second bar stretches a little near 110°), y — across, z — up. */
const barAt = (A, B) => {
  const u = [B[0] - A[0], B[1] - A[1]],
    L = Math.hypot(u[0], u[1]) || 1;
  return (x, y, z) => [A[0] + u[0] * x - (u[1] / L) * y, A[1] + u[1] * x + (u[0] / L) * y, z];
};
/**
 * Draws the overhead closer: the body on the leaf, the arm folded at the angle `open`. Returns the moving parts of the arm for the opening
 * animation: [{ grp, at(a) }] (view3d buildDoor3 doorMove) — the two bars and the joint between them.
 */
export function closerSet(mb, lm, l, M, c, open) {
  const t = c.closer && c.closer.type;
  if (t !== 'arm' || !l.act) return [];
  const { hs, dir, dhi } = l,
    zt = M.zt,
    col = c.closer.color || '#a9adb0';
  lm.tag('Доводчик');
  const s0 = hs + dir * 70,
    s1 = hs + dir * 300;
  bx(lm, s0, dhi, zt - 78, s1, dhi + 46, zt - 22, col, 6, 3);
  lm.lod('n');
  bx(lm, s0 - dir * 3, dhi + 2, zt - 76, s0, dhi + 44, zt - 24, '#8f9396', 3, 2);
  bx(lm, s1, dhi + 2, zt - 76, s1 + dir * 3, dhi + 44, zt - 24, '#8f9396', 3, 2);
  lm.lod('');
  // spindle on the body, the bracket on the frame head; the arm folds as the leaf turns
  const zA = zt - 6,
    gid = l.gid || '';
  lm.cyl(hs + dir * 110, dhi + 23, zt - 22, zA, 7, '#8f9396', 16);
  const { P, E, B } = closerArm(l, open);
  const grp = k => gid && mb.grp(k && gid + k);
  mb.tag('Доводчик');
  bx(mb, B[0] - 22, dhi + 2, zt + 4, B[0] + 22, dhi + 26, zt + 40, col, 3, 2);
  grp('c1');
  mb.obox([P[0], P[1], zA + 6], [E[0], E[1], zA + 6], 20, 10, col);
  grp('c2');
  mb.obox([E[0], E[1], zA + 15], [B[0], B[1], zA + 15], 15, 8, col);
  grp('c0');
  mb.cyl(E[0], E[1], zA + 1, zA + 20, 9, '#8f9396', 16);
  grp('');
  mb.cyl(B[0], B[1], zA + 10, zt + 4, 7, '#8f9396', 16);
  const part = (k, f) => ({ grp: gid + k, at: a => f(closerArm(l, a)) });
  return [
    part('c1', q => barAt(q.P, q.E)),
    part('c2', q => barAt(q.E, q.B)),
    part('c0', q => (x, y, z) => [q.E[0] + x, q.E[1] + y, z])
  ];
}
