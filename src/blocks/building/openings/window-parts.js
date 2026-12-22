/**
 * blocks/building/openings/window-parts.js
 *
 * Shaped parts of a PVC window, in the local frame of the window model (s — along the wall, d — across it, + into
 * the room, z — up; see buildWin3 in view3d/build.js):
 * - frame and sash rings from sections with mitred corners: chamfered faces, the sash standing proud of the frame with
 *   a rounded edge, a sloped glazing bead, black gaskets;
 * - mullions and transoms with chamfered faces;
 * - window handle: a rounded rosette with a cap, the neck, a bent tapering lever;
 * - hinge covers on the hinge side (bottom hinge, top scissors);
 * - PVC window sill with a rounded nose and end caps, stone / wood sill with a chamfer;
 * - steel drip: the sloped plate under the frame, the front bend with a kick, plastic end caps.
 * Sizes in mm.
 */
import { extrude, mitreRing } from '../../../core/mesh.js';
import { skinPut } from '../../catalog/index.js';
import { insetRun } from './opening-outline.js';

const ID = (x, d, z) => [x, d, z];
/**
 * A closed frame from a section with mitred corners (points [w, d]: w inwards, d — depth): the rectangle x0..x1 × z0..z1, or along the convex outline
 * `poly` (counter-clockwise, an arched frame, sash or bead). skip(a, b) leaves out a side of the outline.
 */
export function profileRing(mb, x0, x1, z0, z1, sec, col, poly, skip) {
  if (!poly) return mitreRing(mb, ID, x0, x1, z0, z1, sec, col);
  const runs = new Map();
  const at = w => runs.get(w) || runs.set(w, insetRun(poly, w)).get(w);
  const n = poly.length;
  for (let k = 0; k < sec.length; k++) {
    const [wa, da] = sec[k],
      [wb, db] = sec[(k + 1) % sec.length];
    const A = at(wa),
      B = at(wb);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (skip && skip(poly[i], poly[j])) continue;
      const A0 = [A[i][0], da, A[i][1]],
        A1 = [A[j][0], da, A[j][1]],
        B0 = [B[i][0], db, B[i][1]],
        B1 = [B[j][0], db, B[j][1]];
      const far = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 1e-3;
      if (far(A0, B0) && far(B0, B1)) mb.tri3(col, A0, B0, B1);
      if (far(A0, A1) && far(B1, A1)) mb.tri3(col, A0, B1, A1);
    }
  }
}
const GASKET = '#2a2d31';

/** The frame ring: two halves of depth (outside / inside colour), chamfers on both faces, the gasket at the rebate. */
export function winFrameRing(mb, x0, x1, z0, z1, fw, dOut, dIn, colOut, colIn, poly) {
  const half = (dOut + dIn) / 2;
  profileRing(
    mb,
    x0,
    x1,
    z0,
    z1,
    [
      [0, dOut + 3],
      [3, dOut],
      [fw - 3, dOut],
      [fw, dOut + 3],
      [fw, half],
      [0, half]
    ],
    colOut,
    poly
  );
  profileRing(
    mb,
    x0,
    x1,
    z0,
    z1,
    [
      [0, half],
      [fw, half],
      [fw, dIn - 3],
      [fw - 3, dIn],
      [3, dIn],
      [0, dIn - 3]
    ],
    colIn,
    poly
  );
  mb.lod('n');
  profileRing(
    mb,
    x0,
    x1,
    z0,
    z1,
    [
      [fw - 1, dIn - 3],
      [fw + 1.5, dIn - 3],
      [fw + 1.5, dIn - 7],
      [fw - 1, dIn - 7]
    ],
    GASKET,
    poly
  );
  mb.lod('');
}
/**
 * The sash ring: proud of the frame towards the room, a rounded edge, the sloped glazing bead on the room side and
 * gaskets on both sides of the glass. gl — the glass thickness.
 */
export function winSashRing(mb, a0, a1, b0, b1, sw, dOut, dIn, gl, colOut, colIn, poly) {
  const half = (dOut + dIn) / 2,
    bw = 18,
    gIn = half + gl / 2,
    gOut = half - gl / 2;
  profileRing(
    mb,
    a0,
    a1,
    b0,
    b1,
    [
      [0, dOut + 8],
      [2, dOut + 6],
      [sw, dOut + 6],
      [sw, half],
      [0, half]
    ],
    colOut,
    poly
  );
  profileRing(
    mb,
    a0,
    a1,
    b0,
    b1,
    [
      [0, half],
      [sw - bw, half],
      [sw - bw, dIn + 6],
      [7, dIn + 6],
      [3, dIn + 5],
      [1, dIn + 3],
      [0, dIn]
    ],
    colIn,
    poly
  );
  // the glazing bead: its face slopes down to the glass
  profileRing(
    mb,
    a0,
    a1,
    b0,
    b1,
    [
      [sw - bw, gIn + 3],
      [sw, gIn + 3],
      [sw, dIn - 4],
      [sw - 5, dIn + 2],
      [sw - bw, dIn + 5]
    ],
    colIn,
    poly
  );
  mb.lod('n');
  for (const d of [gIn + 1.5, gOut - 1.5])
    profileRing(
      mb,
      a0,
      a1,
      b0,
      b1,
      [
        [sw - 1.5, d - 1.5],
        [sw + 2, d - 1.5],
        [sw + 2, d + 1.5],
        [sw - 1.5, d + 1.5]
      ],
      GASKET,
      poly
    );
  mb.lod('');
}
/** The glazing bead of a fixed field (in the frame opening). */
export function winFixedBead(mb, x0, x1, z0, z1, dOut, dIn, gl, colIn, poly) {
  const half = (dOut + dIn) / 2,
    gIn = half + gl / 2;
  profileRing(
    mb,
    x0,
    x1,
    z0,
    z1,
    [
      [0, gIn + 3],
      [18, gIn + 3],
      [18, gIn + 6],
      [5, dIn - 6],
      [0, dIn - 3]
    ],
    colIn,
    poly
  );
  mb.lod('n');
  profileRing(
    mb,
    x0,
    x1,
    z0,
    z1,
    [
      [17, gIn + 0.5],
      [20, gIn + 0.5],
      [20, gIn + 3],
      [17, gIn + 3]
    ],
    GASKET,
    poly
  );
  mb.lod('');
}
/**
 * A mullion (vertical, s0..s1 × z0..z1) or a transom (horizontal) with chamfered faces; topAt(s) — the top of a mullion that ends in an arch.
 */
export function winBar(mb, a0, a1, b0, b1, dOut, dIn, colOut, colIn, vertical, topAt) {
  const half = (dOut + dIn) / 2;
  const w = vertical ? a1 - a0 : b1 - b0;
  const secOut = [
    [0, dOut + 3],
    [3, dOut],
    [w - 3, dOut],
    [w, dOut + 3],
    [w, half],
    [0, half]
  ];
  const secIn = [
    [0, half],
    [w, half],
    [w, dIn - 3],
    [w - 3, dIn],
    [3, dIn],
    [0, dIn - 3]
  ];
  const map = vertical ? (z, x, d) => [a0 + x, d, topAt && z === b1 ? topAt(a0 + x) : z] : (s, x, d) => [s, d, b0 + x];
  extrude(mb, map, secOut, vertical ? b0 : a0, vertical ? b1 : a1, colOut);
  extrude(mb, map, secIn, vertical ? b0 : a0, vertical ? b1 : a1, colIn);
}
/**
 * Window handle on the room face d of a sash at (s, z): a rounded rosette with a cap and the neck, the lever bent
 * off the face and tapering, pointing down (dir −1) or sideways for a top-hung sash (horizontal).
 */
export function winHandle(mb, s, d, z, col, horizontal) {
  if (
    skinPut(
      mb,
      'win.handle',
      horizontal ? (x, y, zz) => [s - zz, d - y, z + x] : (x, y, zz) => [s + x, d - y, z + zz],
      'Ручка оконная',
      col
    )
  )
    return;
  mb.tag('Ручка оконная');
  mb.smooth(true);
  if (horizontal) {
    mb.rbox(s - 38, d, z - 15, s + 38, d + 11, z + 15, 6, col, 3);
    mb.sweep(
      [
        [s, d + 11, z],
        [s, d + 22, z]
      ],
      9,
      col,
      18
    );
    mb.sweep(
      [
        [s, d + 20, z],
        [s - 14, d + 25, z],
        [s - 95, d + 27, z],
        [s - 104, d + 26, z]
      ],
      [8.5, 7.8, 6.6, 6],
      col,
      14
    );
  } else {
    mb.rbox(s - 15, d, z - 38, s + 15, d + 11, z + 38, 6, col, 3);
    mb.sweep(
      [
        [s, d + 11, z],
        [s, d + 22, z]
      ],
      9,
      col,
      18
    );
    mb.sweep(
      [
        [s, d + 20, z],
        [s, d + 25, z - 14],
        [s, d + 27, z - 95],
        [s, d + 26, z - 104]
      ],
      [8.5, 7.8, 6.6, 6],
      col,
      14
    );
  }
  mb.lod('n');
  // the cap of the rosette (turned off to show the screws) and its seam
  if (horizontal) mb.rbox(s + 18, d + 10.5, z - 11, s + 34, d + 12, z + 11, 3, col, 2);
  else mb.rbox(s - 11, d + 10.5, z + 18, s + 11, d + 12, z + 34, 3, col, 2);
  mb.lod('');
  mb.smooth(false);
}
/** Hinge covers on the room face of a sash: bottom hinge and top scissors at the hinge edge hx. */
export function winHinges(mb, hx, d, zb, zt, col, tilt) {
  mb.tag('Петли (накладки)');
  mb.smooth(true);
  mb.rbox(hx - 9, d - 2, zb + 8, hx + 9, d + 14, zb + 78, 5, col, 3);
  mb.rbox(hx - 8, d - 2, zt - 56, hx + 8, d + 10, zt - 8, 4, col, 3);
  if (tilt) mb.rbox(hx - 8, d + 6, zt - 18, hx + 8, d + 11, zt - 8, 3, col, 2);
  mb.smooth(false);
}
/**
 * Window sill under the frame: s0..s1 along the wall, from d0 (under the frame) to the nose at d1, top at z.
 * PVC — a rounded nose and end caps; stone / wood — a chamfered top edge.
 */
export function winSill(mb, s0, s1, d0, d1, z, th, col, mat) {
  mb.tag('Подоконник');
  const map = (s, d, zz) => [s, d, zz];
  let sec;
  if (mat === 'pvc') {
    const r = th / 2,
      arc = [];
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI / 2 - (k / 8) * Math.PI;
      arc.push([d1 - r + Math.cos(a) * r, z - r + Math.sin(a) * r]);
    }
    // the polygon: top back → bottom back → the nose from the bottom up to the top
    sec = [[d0, z], [d0, z - th], ...arc.slice().reverse()];
  } else {
    const c = Math.min(6, th / 4);
    sec = [
      [d0, z],
      [d0, z - th],
      [d1, z - th],
      [d1, z - c],
      [d1 - c, z]
    ];
  }
  extrude(mb, map, sec, s0, s1, col);
  if (mat === 'pvc') {
    // the end caps: the same section a little larger
    mb.tag('Заглушки подоконника');
    const cz = z - th / 2;
    const grow = sec.map(([d, zz]) => [d > d0 + 1 ? d + 1.5 : d, cz + (zz - cz) * 1.12]);
    extrude(mb, map, grow, s0 - 3, s0, col === '#f4f5f3' ? '#eceeed' : col);
    extrude(mb, map, grow, s1, s1 + 3, col === '#f4f5f3' ? '#eceeed' : col);
  }
}
/**
 * Steel drip outside: the plate goes under the frame at d0, slopes out to the face of the wall plus the overhang
 * (d1, outwards is −d), bends down 22 mm with a small kick; plastic end caps.
 */
export function winDrip(mb, s0, s1, d0, d1, z, col) {
  mb.tag('Отлив');
  const fall = Math.max(4, Math.abs(d0 - d1) * 0.08);
  const t = 1.2;
  const P = [
    [d0, z],
    [d1, z - fall],
    [d1, z - fall - 22],
    [d1 - 5, z - fall - 26]
  ];
  // each bend of the sheet — a thin strip along the wall
  const fixed = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const [ad, az] = P[i],
      [bd, bz] = P[i + 1];
    fixed.push([ad, az, bd, bz]);
  }
  for (const [ad, az, bd, bz] of fixed) {
    const L = Math.hypot(bd - ad, bz - az) || 1;
    const nd = -(bz - az) / L,
      nz = (bd - ad) / L;
    extrude(
      mb,
      (s, d, zz) => [s, d, zz],
      [
        [ad, az],
        [bd, bz],
        [bd - nd * t, bz - nz * t],
        [ad - nd * t, az - nz * t]
      ],
      s0,
      s1,
      col
    );
  }
  mb.lod('n');
  mb.tag('Заглушки отлива');
  for (const s of [s0 - 2, s1])
    mb.box(s, Math.min(d0, d1) - 6, z - fall - 26, s + 2, Math.max(d0, d1), z + 6, '#d9dcdf');
  mb.lod('');
}
