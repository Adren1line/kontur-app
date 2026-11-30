import { TAU } from '../../../core/env.js';

/**
 * blocks/building/structure/steel-profiles.js
 *
 * Catalogue of rolled and welded steel sections for columns and beams, timber and masonry presets,
 * and section geometry. Section coordinates: x across the flanges (width b), y along the depth (height h),
 * centred on the bounding box. Rolled I-beams and channels get root fillets at the web (radius ≈ 1.2 × web); masses
 * are catalogue values.
 */


/** Families. Size rows: rolled I/channel [h, b, tw, tf, kg/m]; tubes are parsed from the size name. */
export const STEEL = {
  ik: {
    n: 'Двутавр колонный (К)',
    std: 'ГОСТ Р 57837-2017',
    kind: 'I',
    sizes: {
      '20К1': [196, 199, 6.5, 10, 41.5],
      '23К1': [227, 240, 7, 10.5, 52.2],
      '25К1': [246, 249, 8, 12, 62.6],
      '26К1': [255, 260, 8, 12, 65.2],
      '30К1': [298, 299, 9, 14, 87],
      '35К1': [342, 348, 10, 15, 109.7],
      '40К1': [394, 398, 11, 18, 147]
    }
  },
  ib: {
    n: 'Двутавр балочный (Б)',
    std: 'ГОСТ Р 57837-2017',
    kind: 'I',
    sizes: {
      '16Б1': [157, 82, 4, 5.9, 12.7],
      '20Б1': [200, 100, 5.6, 8.5, 22.4],
      '25Б1': [248, 124, 5, 8, 25.7],
      '30Б1': [298, 149, 5.5, 8, 32.9],
      '35Б1': [346, 174, 6, 9, 41.4],
      '40Б1': [396, 199, 7, 11, 56.6],
      '45Б1': [443, 199, 8, 12, 66.2],
      '50Б1': [492, 199, 8.8, 12, 73]
    }
  },
  ch: {
    n: 'Швеллер с параллельными гранями (П)',
    std: 'ГОСТ 8240-97',
    kind: 'C',
    sizes: {
      '12П': [120, 52, 4.8, 7.8, 10.4],
      '16П': [160, 64, 5, 8.4, 14.2],
      '20П': [200, 76, 5.2, 9, 18.4],
      '24П': [240, 90, 5.6, 10, 24],
      '27П': [270, 95, 6, 10.5, 27.7],
      '30П': [300, 100, 6.5, 11, 31.8]
    }
  },
  ch2: {
    n: 'Два швеллера коробкой (2[, сварка)',
    std: 'ГОСТ 8240-97',
    kind: 'C2',
    sizes: null // the sizes of «ch»
  },
  sq: {
    n: 'Труба профильная квадратная',
    std: 'ГОСТ 30245-2003',
    kind: 'RHS',
    sizes: [
      '80×80×4',
      '100×100×4',
      '100×100×5',
      '120×120×5',
      '140×140×6',
      '160×160×6',
      '180×180×8',
      '200×200×8',
      '250×250×8',
      '300×300×10'
    ]
  },
  rt: {
    n: 'Труба профильная прямоугольная',
    std: 'ГОСТ 30245-2003',
    kind: 'RHS',
    sizes: [
      '100×60×4',
      '120×80×5',
      '140×100×5',
      '160×80×5',
      '160×120×6',
      '200×100×6',
      '200×120×6',
      '250×150×8',
      '300×200×8'
    ]
  },
  pipe: {
    n: 'Труба круглая электросварная',
    std: 'ГОСТ 10704-91',
    kind: 'CHS',
    sizes: ['89×4', '108×4', '133×5', '159×6', '219×6', '273×8', '325×8']
  }
};
const ST_RHO = 7.85e-3; // kg per mm² per metre
export const sizesOf = fam => {
  const F = STEEL[fam] || STEEL.ik;
  const s = F.sizes || STEEL.ch.sizes;
  return Array.isArray(s) ? s : Object.keys(s);
};
/** Section of a steel profile: { outer, inner (hollow sections), b, h, kgm, perim (painted perimeter, mm), name }. */
export function steelSection(fam, size) {
  const F = STEEL[fam] || STEEL.ik;
  if (!sizesOf(fam).includes(size)) size = sizesOf(fam)[Math.min(2, sizesOf(fam).length - 1)];
  const name = F.kind === 'C2' ? `2[${size}` : F.kind === 'CHS' ? `Ø${size}` : F.kind === 'RHS' ? `□${size}` : size;
  if (F.kind === 'I') {
    const [h, b, tw, tf, kgm] = F.sizes[size];
    const x = b / 2,
      y = h / 2,
      w = tw / 2;
    const outer = [
      [-x, -y],
      [x, -y],
      [x, -y + tf],
      [w, -y + tf],
      [w, y - tf],
      [x, y - tf],
      [x, y],
      [-x, y],
      [-x, y - tf],
      [-w, y - tf],
      [-w, -y + tf],
      [-x, -y + tf]
    ];
    return {
      outer: rootFillets(outer, Math.max(6, tw * 1.3)),
      inner: null,
      b,
      h,
      kgm,
      perim: 4 * b + 2 * h - 2 * tw,
      name,
      size,
      fam
    };
  }
  if (F.kind === 'C' || F.kind === 'C2') {
    const [h, b, tw, tf, kgm] = STEEL.ch.sizes[size];
    const y = h / 2;
    if (F.kind === 'C') {
      const x = b / 2;
      const outer = [
        [-x, -y],
        [x, -y],
        [x, -y + tf],
        [-x + tw, -y + tf],
        [-x + tw, y - tf],
        [x, y - tf],
        [x, y],
        [-x, y]
      ];
      return {
        outer: rootFillets(outer, Math.max(6, tw * 1.3)),
        inner: null,
        b,
        h,
        kgm,
        perim: 2 * h + 4 * b - 2 * tw,
        name,
        size,
        fam
      };
    }
    // two channels toe to toe, welded: closed box 2b × h
    const x = b;
    return {
      outer: rect(x, y),
      inner: rect(x - tw, y - tf),
      b: 2 * b,
      h,
      kgm: 2 * kgm,
      perim: 2 * (2 * b + h),
      name,
      size,
      fam
    };
  }
  const n = String(size).split('×').map(Number);
  if (F.kind === 'RHS') {
    const [b, h, t] = n.length === 3 ? n : [n[0], n[0], n[1]];
    const A = 2 * t * (b + h - 2 * t);
    return {
      outer: rect(b / 2, h / 2),
      inner: rect(b / 2 - t, h / 2 - t),
      b,
      h,
      kgm: +(A * ST_RHO).toFixed(1),
      perim: 2 * (b + h),
      name,
      size,
      fam
    };
  }
  const [D, t] = n;
  const circ = r => Array.from({ length: 32 }, (_, i) => [Math.cos((i / 32) * TAU) * r, Math.sin((i / 32) * TAU) * r]);
  const A = Math.PI * t * (D - t);
  return {
    outer: circ(D / 2),
    inner: circ(D / 2 - t),
    b: D,
    h: D,
    kgm: +(A * ST_RHO).toFixed(1),
    perim: Math.PI * D,
    name,
    size,
    fam,
    round: true
  };
}
/** Rounds the concave corners of a section (the roots of the flanges) with radius r. */
function rootFillets(pts, r) {
  const n = pts.length;
  let A = 0;
  for (let i = 0; i < n; i++) A += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1];
  const sg = Math.sign(A) || 1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n],
      c = pts[i],
      q = pts[(i + 1) % n];
    const u = [c[0] - p[0], c[1] - p[1]],
      v = [q[0] - c[0], q[1] - c[1]];
    const cr = u[0] * v[1] - u[1] * v[0];
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    if (cr * sg >= 0 || lu < 2 * r || lv < 2 * r) {
      out.push(c);
      continue;
    }
    // concave: the arc from the point r back along the incoming edge to r along the outgoing one
    const a = [c[0] - (u[0] / lu) * r, c[1] - (u[1] / lu) * r],
      b = [c[0] + (v[0] / lv) * r, c[1] + (v[1] / lv) * r];
    const o = [a[0] + b[0] - c[0], a[1] + b[1] - c[1]];
    const a0 = Math.atan2(a[1] - o[1], a[0] - o[0]),
      a1 = Math.atan2(b[1] - o[1], b[0] - o[0]);
    let d = a1 - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    for (let k = 0; k <= 5; k++)
      out.push([o[0] + Math.cos(a0 + (d * k) / 5) * r, o[1] + Math.sin(a0 + (d * k) / 5) * r]);
  }
  return out;
}
function rect(x, y) {
  return [
    [-x, -y],
    [x, -y],
    [x, y],
    [-x, y]
  ];
}
/** Fire protection of steel. */
export const STFIRE = {
  none: { n: 'Без огнезащиты' },
  paint: { n: 'Огнезащитная краска (R 45–R 90)' },
  gkl: { n: 'Облицовка ГКЛО 2×12,5 на профиле (R 60–R 120)', off: 40 },
  conc: { n: 'Обетонирование 50 мм по сетке (R 120)', off: 50 }
};
/** Masonry columns: sizes in bricks (250×120×65 + 10 mm joints). */
export const BRICK_COL = ['380×380', '380×510', '510×510', '510×640', '640×640'];
/** Glued laminated timber (ГОСТ 33080-2014 sizes in common use). */
export const GLULAM_COL = ['140×140', '160×160', '185×185', '200×200', '240×240'];
export const GLULAM_BEAM = ['100×200', '140×240', '140×280', '160×320', '185×360', '200×400', '240×480'];

