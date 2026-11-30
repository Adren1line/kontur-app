import { ductTransition3, rectDuctBody } from './duct-fittings.js';
import { busJoint3 } from './vent-shafts.js';
import { fmt } from '../../core/geom.js';

/**
 * blocks/hvac/rect-fittings
 *
 * Fittings of rectangular ducts as separate parts (type 'hvu', kinds rred, rrc, rjog, rbend, rtee, rcap, rflg): a
 * rectangular reducer (concentric or one-sided), a rectangle–round reducer, a rectangular jog, a rectangular elbow
 * (90° / 45°, level or vertical), a tee with a round or rectangular branch, a cap and the flange adapter of a machine
 * spigot. The module is pure geometry and data: the size of the part, its spigots in the local frame (the same records
 * as the units have: x, y, z, dir, d, shape, w, hh, role, n), the outline on the plan, the 3D mesh, the label and the
 * specification row, the rows of the properties. air-units.js dispatches to it by the kind; rect-parts.js owns the
 * commands. The run of a part is along the local x, the width of a rectangular section across it (y), the height up (z).
 */




/** The names of the kinds of rectangular fittings. */
export const RF_KIND = {
  rred: 'Переход прямоугольный',
  rrc: 'Переход прямоугольник–круг',
  rjog: 'Утка прямоугольная',
  rbend: 'Отвод прямоугольный',
  rtee: 'Врезка / тройник прямоугольный',
  rcap: 'Заглушка прямоугольная',
  rflg: 'Адаптер-фланец патрубка'
};
/** Whether the kind is one of the rectangular fittings. */
export const isRF = kind => Object.prototype.hasOwnProperty.call(RF_KIND, kind);
/** The part of a spigot beyond the body of the part, mm (the stub the duct joins). */
const EXT = 40;
const SQ = Math.SQRT1_2;
const ECC = [
  ['', 'концентрический'],
  ['bot', 'односторонний (плоский низ)'],
  ['top', 'односторонний (плоский верх)'],
  ['side', 'односторонний (плоская сторона)']
];
/** A positive size in whole millimetres, else the default. */
const num = (v, d) => (+v > 0 ? Math.round(+v) : d);
/** Section of the inlet of a part: { shape: 'rect', w, hh } or { shape: 'round', d }. */
function rfSecA(e) {
  return e.kind === 'rflg'
    ? { shape: 'round', d: num(e.d, 250) }
    : { shape: 'rect', w: num(e.w, 400), hh: num(e.hh, 200) };
}
/** Section of the outlet of a part (the second size of a reducer, the round of a rectangle–round one). */
function rfSecB(e) {
  if (e.kind === 'rred') return { shape: 'rect', w: num(e.w2, 300), hh: num(e.hh2, 150) };
  if (e.kind === 'rrc') return { shape: 'round', d: num(e.d, 250) };
  return { shape: 'rect', w: num(e.w, 400), hh: num(e.hh, 200) };
}
/** Section of the branch of a tee: round Ø or rectangular W × H. */
function rfSecBr(e) {
  return e.br === 'rect'
    ? { shape: 'rect', w: num(e.bw, 300), hh: num(e.bh, 150) }
    : { shape: 'round', d: num(e.d2, 160) };
}
/** Width of a section across the run (Ø of a round one), mm. */
const secW = s => (s.shape === 'rect' ? s.w : s.d);
/** Height of a section (Ø of a round one), mm. */
const secH = s => (s.shape === 'rect' ? s.hh : s.d);
/** Spigot fields of a section: round { d }, rectangular { d: w, shape: 'rect', w, hh }. */
const sf = s => (s.shape === 'rect' ? { d: s.w, shape: 'rect', w: s.w, hh: s.hh } : { d: s.d });
/** The text of a section: «Ø160» or «400×200». */
const st = s => (s.shape === 'rect' ? `${s.w}×${s.hh}` : `Ø${s.d}`);
/** Offset of the outlet axis against the inlet axis of a reducer: { y, z } by the one-sided flat (ecc). */
function rfShift(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  if (e.kind !== 'rred' && e.kind !== 'rrc') return { y: 0, z: 0 };
  if (e.ecc === 'bot') return { y: 0, z: (secH(b) - secH(a)) / 2 };
  if (e.ecc === 'top') return { y: 0, z: (secH(a) - secH(b)) / 2 };
  if (e.ecc === 'side') return { y: (secW(b) - secW(a)) / 2, z: 0 };
  return { y: 0, z: 0 };
}
/** Leg of a rectangular elbow: from the corner to the end of the body, mm. */
const bendLeg = e => Math.round((e.plane === 'v' ? num(e.hh, 200) : num(e.w, 400)) / 2 + 100);
/** Length of the body of the part along the run (the part between the stubs), mm. */
function rfLen(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  switch (e.kind) {
    case 'rred':
      return Math.max(250, Math.round(2 * Math.max(Math.abs(a.w - b.w), Math.abs(a.hh - b.hh))));
    case 'rrc':
      return Math.max(250, Math.round(1.5 * Math.abs(Math.max(a.w, a.hh) - b.d)));
    case 'rflg':
      return 120;
    case 'rjog':
      return Math.max(400, Math.abs(Math.round(+e.off || 200)) + 300);
    case 'rbend':
      return 2 * bendLeg(e);
    case 'rtee':
      return Math.max(300, secW(rfSecBr(e)) + 120);
    default:
      return 100;
  }
}
/** Distance from the point of the part to its inlet spigot (along −x), mm. */
export function rfInOff(e) {
  return (e.kind === 'rbend' ? bendLeg(e) : rfLen(e) / 2) + EXT;
}
/** Body size in the local frame for the units' contract: [length, depth in the plan, height]. */
export function rfDim(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  if (e.kind === 'rbend') {
    const lg = bendLeg(e);
    return [2 * lg, e.plane === 'v' ? a.w : Math.round(2 * lg), a.hh];
  }
  if (e.kind === 'rtee') return [rfLen(e), a.w + 2 * (secW(rfSecBr(e)) + 150), a.hh];
  if (e.kind === 'rjog') return [rfLen(e), a.w + (e.plane === 'v' ? 0 : Math.abs(+e.off || 200)), a.hh];
  return [rfLen(e), Math.max(secW(a), secW(b)), Math.max(secH(a), secH(b))];
}
/** The direction (unit) and the position of the outlet of an elbow / jog in the local frame. */
function outVec(e) {
  const s = +e.sgn < 0 ? -1 : 1,
    c = +e.ang === 45 ? SQ : 0,
    sn = +e.ang === 45 ? SQ : 1;
  return e.plane === 'v' ? [c, 0, s * sn] : [c, s * sn, 0];
}
/** Spigots of a part in the local frame: { x, y, z, dir, d, shape?, w?, hh?, role, sys, n }. */
export function rfSpigotsL(e) {
  const sys = e.sys || null,
    a = rfSecA(e),
    b = rfSecB(e),
    L = rfLen(e);
  const sp = (x, y, z, dir, s, role, n) => ({ x, y, z, dir, ...sf(s), role, sys, n });
  if (e.kind === 'rbend') {
    const lg = bendLeg(e) + EXT,
      o = outVec(e);
    return [sp(-lg, 0, 0, [-1, 0, 0], a, 'in', 'Вход'), sp(o[0] * lg, o[1] * lg, o[2] * lg, o, a, 'out', 'Выход')];
  }
  if (e.kind === 'rcap') return [sp(-L / 2 - EXT, 0, 0, [-1, 0, 0], a, 'in', 'Вход')];
  if (e.kind === 'rtee') {
    const br = rfSecBr(e),
      bl = secW(br) / 2 + 150,
      s = +e.sgn < 0 ? -1 : 1;
    const top = e.side === 'top';
    const dir = top ? [0, 0, s] : +e.ang === 45 ? [SQ, s * SQ, 0] : [0, s, 0];
    const k = top ? a.hh / 2 + bl : (a.w / 2 + bl) * (+e.ang === 45 ? 1.3 : 1);
    return [
      sp(-L / 2 - EXT, 0, 0, [-1, 0, 0], a, 'in', 'Вход'),
      sp(L / 2 + EXT, 0, 0, [1, 0, 0], a, 'out', 'Проход'),
      sp(dir[0] * k, dir[1] * k, dir[2] * k, dir, br, 'br', 'Ответвление')
    ];
  }
  const sh = rfShift(e);
  let oy = sh.y,
    oz = sh.z;
  if (e.kind === 'rjog') {
    const off = Math.round(+e.off || 200);
    if (e.plane === 'v') oz = off;
    else oy = off;
  }
  return [
    sp(-L / 2 - EXT, 0, 0, [-1, 0, 0], a, 'in', e.kind === 'rflg' ? 'Со стороны машины' : 'Вход'),
    sp(L / 2 + EXT, oy, oz, [1, 0, 0], b, 'out', e.kind === 'rflg' ? 'Воздуховод' : 'Выход')
  ];
}
/** A closed outline of a polyline thickened by hw on both sides, the corners mitred: [[x, y], …]. */
function ribbon(c, hw) {
  const nrm = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  const L = [],
    R = [];
  c.forEach((p, i) => {
    const n0 = i > 0 ? nrm(c[i - 1], p) : nrm(p, c[i + 1]),
      n1 = i < c.length - 1 ? nrm(p, c[i + 1]) : n0;
    let m = [n0[0] + n1[0], n0[1] + n1[1]];
    const ml = Math.hypot(m[0], m[1]) || 1;
    m = [m[0] / ml, m[1] / ml];
    const k = hw / Math.max(0.3, m[0] * n0[0] + m[1] * n0[1]);
    L.push([p[0] + m[0] * k, p[1] + m[1] * k]);
    R.push([p[0] - m[0] * k, p[1] - m[1] * k]);
  });
  return [...L, ...R.reverse()];
}
/** Outline of a part on the plan, a closed polygon in the local frame: [[x, y], …]. */
export function rfPoly(e) {
  const a = rfSecA(e),
    b = rfSecB(e),
    L = rfLen(e);
  const hw = a.w ? a.w / 2 : a.d / 2;
  if (e.kind === 'rbend') {
    const lg = bendLeg(e);
    if (e.plane === 'v')
      return [
        [-lg, -hw],
        [a.hh / 2, -hw],
        [a.hh / 2, hw],
        [-lg, hw]
      ];
    return ribbon(
      [
        [-lg, 0],
        [0, 0],
        [outVec(e)[0] * lg, outVec(e)[1] * lg]
      ],
      hw
    );
  }
  if (e.kind === 'rjog') {
    const off = e.plane === 'v' ? 0 : Math.round(+e.off || 200);
    return ribbon(
      [
        [-L / 2, 0],
        [-L / 2 + 150, 0],
        [L / 2 - 150, off],
        [L / 2, off]
      ],
      hw
    );
  }
  if (e.kind === 'rtee') {
    const br = rfSecBr(e),
      bw = secW(br) / 2,
      s = +e.sgn < 0 ? -1 : 1,
      bl = bw + 150;
    if (e.side === 'top')
      return [
        [-L / 2, -hw],
        [L / 2, -hw],
        [L / 2, hw],
        [-L / 2, hw]
      ];
    const y1 = s * (a.w / 2 + bl) * (+e.ang === 45 ? 1.3 : 1),
      y0 = s * hw;
    return s > 0
      ? [
          [-L / 2, -hw],
          [L / 2, -hw],
          [L / 2, hw],
          [bw, hw],
          [bw, y1],
          [-bw, y1],
          [-bw, hw],
          [-L / 2, hw]
        ]
      : [
          [-L / 2, hw],
          [L / 2, hw],
          [L / 2, -hw],
          [bw, y0],
          [bw, y1],
          [-bw, y1],
          [-bw, y0],
          [-L / 2, -hw]
        ];
  }
  const sh = rfShift(e);
  const wa = secW(a) / 2,
    wb = secW(b) / 2;
  return [
    [-L / 2, -wa],
    [L / 2, sh.y - wb],
    [L / 2, sh.y + wb],
    [-L / 2, wa]
  ];
}
/** The label of a part: the name and the sections. */
export function rfLabel(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  switch (e.kind) {
    case 'rred':
      return `Переход ${st(a)}/${st(b)}${e.ecc ? ' одностор.' : ''}`;
    case 'rrc':
      return `Переход ${st(a)}/${st(b)}${e.ecc ? ' одностор.' : ''}`;
    case 'rflg':
      return `Адаптер-фланец ${st(a)}/${st(b)}`;
    case 'rjog':
      return `Утка ${st(a)}, смещение ${Math.abs(Math.round(+e.off || 200))} (${e.plane === 'v' ? 'верт.' : 'гориз.'})`;
    case 'rbend':
      return `Отвод ${+e.ang === 45 ? 45 : 90}° ${st(a)} (${e.plane === 'v' ? 'вертикальный' : 'горизонтальный'})`;
    case 'rtee':
      return `${e.side === 'top' ? 'Врезка' : 'Тройник'} ${st(a)} / ответвление ${st(rfSecBr(e))}${+e.ang === 45 ? ' 45°' : ''}`;
    default:
      return `Заглушка ${st(a)}`;
  }
}
/** The row of the specification: { k (key), name, u }. */
export function rfSpec(e) {
  const nm = rfLabel(e);
  return { k: `hvrf${e.kind}${nm}`, name: `${nm}, оцинкованная сталь, фланцы на шинорейке`, u: 'шт' };
}
/** The short text on the plan under the part. */
export const rfMark = e => rfLabel(e);
/** The ζ-sizing data of a part for the flow calculation: the areas of its sections, m², and the length, m. */
export function rfAreas(e) {
  const A = s => (s.shape === 'rect' ? (s.w * s.hh) / 1e6 : (Math.PI * s.d * s.d) / 4e6);
  return { F1: A(rfSecA(e)), F2: A(rfSecB(e)), len: rfLen(e) / 1000 };
}
/** Defaults of a new part of a kind (o — what the command remembers: sizes). */
export function rfDefaults(kind, o = {}) {
  const w = o.w || 400,
    hh = o.hh || 200;
  switch (kind) {
    case 'rred':
      return {
        w,
        hh,
        w2: o.w2 || Math.round((w * 0.75) / 50) * 50,
        hh2: o.hh2 || Math.round((hh * 0.75) / 50) * 50,
        ecc: ''
      };
    case 'rrc':
      return { w, hh, d: o.d || 250, ecc: '' };
    case 'rflg':
      return { d: o.d || 250, w, hh };
    case 'rjog':
      return { w, hh, off: o.off || 200, plane: 'h' };
    case 'rbend':
      return { w, hh, ang: o.ang || 90, plane: 'h', sgn: 1 };
    case 'rtee':
      return { w, hh, br: 'round', d2: o.d2 || 160, bw: 300, bh: 150, ang: 90, side: 'side', sgn: 1 };
    default:
      return { w, hh };
  }
}
/** Rows of the properties of a part: [[label, key, type, options?]]. */
export function rfRows(e, sysOpts) {
  const pl = [
    ['h', 'горизонтальный (в плане)'],
    ['v', 'вертикальный (вверх / вниз)']
  ];
  const sg =
    e.plane === 'v'
      ? [
          [1, 'вверх'],
          [-1, 'вниз']
        ]
      : [
          [1, 'влево'],
          [-1, 'вправо']
        ];
  const A = [
    ['Ширина, мм', 'w', 'n'],
    ['Высота, мм', 'hh', 'n']
  ];
  const tail = [
    ['Система', 'sys', 's', sysOpts],
    ['Отметка оси, мм', 'z', 'n'],
    ['Поворот, °', 'rotd', 'n']
  ];
  let r;
  if (e.kind === 'rred')
    r = [
      ['Ширина входа, мм', 'w', 'n'],
      ['Высота входа, мм', 'hh', 'n'],
      ['Ширина выхода, мм', 'w2', 'n'],
      ['Высота выхода, мм', 'hh2', 'n'],
      ['Исполнение', 'ecc', 's', ECC]
    ];
  else if (e.kind === 'rrc')
    r = [
      ['Ширина, мм', 'w', 'n'],
      ['Высота, мм', 'hh', 'n'],
      ['Ø круглого, мм', 'd', 'n'],
      ['Исполнение', 'ecc', 's', ECC]
    ];
  else if (e.kind === 'rflg')
    r = [
      ['Ø патрубка машины, мм', 'd', 'n'],
      ['Ширина фланца, мм', 'w', 'n'],
      ['Высота фланца, мм', 'hh', 'n']
    ];
  else if (e.kind === 'rjog')
    r = [...A, ['Смещение, мм (знак — сторона)', 'off', 'n'], ['Плоскость', 'plane', 's', pl]];
  else if (e.kind === 'rbend')
    r = [
      ...A,
      [
        'Угол',
        'ang',
        's',
        [
          [90, '90°'],
          [45, '45°']
        ]
      ],
      ['Плоскость', 'plane', 's', pl],
      ['Поворот', 'sgn', 's', sg]
    ];
  else if (e.kind === 'rtee')
    r = [
      ...A,
      [
        'Ответвление',
        'br',
        's',
        [
          ['round', 'круглое Ø'],
          ['rect', 'прямоугольное Ш×В']
        ]
      ],
      ...(e.br === 'rect'
        ? [
            ['Ширина ответвления, мм', 'bw', 'n'],
            ['Высота ответвления, мм', 'bh', 'n']
          ]
        : [['Ø ответвления, мм', 'd2', 'n']]),
      [
        'Врезка',
        'side',
        's',
        [
          ['side', 'сбоку'],
          ['top', 'сверху / снизу']
        ]
      ],
      [
        'Сторона',
        'sgn',
        's',
        e.side === 'top'
          ? [
              [1, 'сверху'],
              [-1, 'снизу']
            ]
          : [
              [1, 'влево'],
              [-1, 'вправо']
            ]
      ],
      ...(e.side === 'top'
        ? []
        : [
            [
              'Угол ответвления',
              'ang',
              's',
              [
                [90, '90°'],
                [45, '45°']
              ]
            ]
          ])
    ];
  else r = A;
  return [...r, ...tail];
}
/** A flange of a rectangular spigot: the bus rail (busJoint3) at the end of the stub, across the run. */
export function rfFlange(mb, tip, dir, w, hh, col) {
  const u = dir[2] ? [0, 0, Math.sign(dir[2])] : dir,
    sx = Math.abs(dir[2]) > 0.9 ? [1, 0, 0] : [-dir[1], dir[0], 0];
  const l = Math.hypot(sx[0], sx[1], sx[2]) || 1;
  busJoint3(
    mb,
    [tip[0] - u[0] * 14, tip[1] - u[1] * 14, tip[2] - u[2] * 14],
    u,
    [sx[0] / l, sx[1] / l, sx[2] / l],
    w,
    hh,
    {
      col,
      fit: false,
      tag: 'Фланец патрубка (шинорейка)'
    }
  );
}
/** A stub of a spigot from the base to the tip: a box (rectangular) or a tube (round), with its flange or bead. */
function stub(mb, q, base, col, dark) {
  const tip = [q.x, q.y, q.z];
  if (q.shape === 'rect') {
    mb.obox(base, tip, q.w, q.hh, col);
    rfFlange(mb, tip, q.dir, q.w, q.hh, dark);
  } else {
    mb.smooth(true);
    mb.tube(base, tip, q.d / 2, col, 24);
    mb.tube(
      [tip[0] - q.dir[0] * 26, tip[1] - q.dir[1] * 26, tip[2] - q.dir[2] * 26],
      [tip[0] - q.dir[0] * 18, tip[1] - q.dir[1] * 18, tip[2] - q.dir[2] * 18],
      q.d / 2 + 3,
      dark,
      24
    );
    mb.smooth(false);
  }
}
const FR = { s: [0, 1, 0], v: [0, 0, 1] };
/** 3D of a part in its local frame (the axis at z = 0): the body, the stubs, the flanges on the rectangular ends. */
export function rfBuild(mb, e, col, dark) {
  const a = rfSecA(e),
    b = rfSecB(e),
    L = rfLen(e),
    SP = rfSpigotsL(e);
  mb.tag(rfLabel(e));
  if (e.kind === 'rbend' || e.kind === 'rjog') {
    const [i, o] = SP;
    const path =
      e.kind === 'rbend'
        ? [
            [i.x, i.y, i.z],
            [0, 0, 0],
            [o.x, o.y, o.z]
          ]
        : [
            [i.x, i.y, i.z],
            [-L / 2 + 150, 0, 0],
            [L / 2 - 150, o.y, o.z],
            [o.x, o.y, o.z]
          ];
    rectDuctBody(mb, path, a.w, a.hh, col);
    for (const q of SP) rfFlange(mb, [q.x, q.y, q.z], q.dir, q.w, q.hh, dark);
    return;
  }
  if (e.kind === 'rcap') {
    const q = SP[0];
    mb.obox([q.x, 0, 0], [L / 2, 0, 0], a.w, a.hh, col);
    rfFlange(mb, [q.x, q.y, q.z], q.dir, a.w, a.hh, dark);
    mb.tag('Заглушка: пластина');
    mb.obox([L / 2 - 4, 0, 0], [L / 2 + 2, 0, 0], a.w + 10, a.hh + 10, dark);
    return;
  }
  if (e.kind === 'rtee') {
    const [i, o, br] = SP;
    rectDuctBody(
      mb,
      [
        [i.x, 0, 0],
        [o.x, 0, 0]
      ],
      a.w,
      a.hh,
      col
    );
    for (const q of [i, o]) rfFlange(mb, [q.x, 0, 0], q.dir, a.w, a.hh, dark);
    mb.tag('Ответвление');
    const wall = br.dir[2] ? (a.hh / 2) * Math.sign(br.dir[2]) : (a.w / 2) * (br.dir[1] >= 0 ? 1 : -1);
    const from = br.dir[2] ? [0, 0, wall - br.dir[2] * 20] : [0, wall - br.dir[1] * 20 * 1, 0];
    stub(mb, br, from, col, dark);
    return;
  }
  // reducers and the adapter: a loft between the sections, a stub with a flange at each end
  const sh = rfShift(e);
  ductTransition3(mb, [-L / 2, 0, 0], [L / 2, sh.y, sh.z], a, b, col, FR);
  for (const q of SP) {
    const base = [q.x - q.dir[0] * EXT, q.y - q.dir[1] * EXT, q.z - q.dir[2] * EXT];
    stub(mb, q, base, col, dark);
  }
}
/** A short text of the sections of a part for the specification of the spigots: «400×200». */
const rfSecText = st;
/** Label helper for others: number with thin spaces. */
const rfFmt = fmt;

