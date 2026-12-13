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
import { fmt } from '../../core/geom.js';
import {
  NV_BEND_RECT,
  NV_JOG_END,
  NV_TAP,
  NV_TAP_RECT,
  NV_TEE_RECT,
  nvBendRectR,
  nvCapRectH,
  nvFlange,
  nvJogL,
  nvPerim,
  nvRectRedL,
  nvRrp,
  nvSheetRect,
  nvSheetRound,
  nvTapIsRound,
  nvTapRound
} from './duct-catalog.js';
import { ductTransition3, rectDuctBody, rectJoinName } from './duct-fittings.js';
import { busJoint3 } from './vent-shafts.js';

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
/** Dimension of the elbow section in the plane of the turn (НЕВАТОМ «фасонная сторона» A), mm. */
const bendA = e => (e.plane === 'v' ? num(e.hh, 200) : num(e.w, 400));
/** Form of a rectangular elbow: '' — with shelves (a mitred corner), 'rad' — with a radius, 'rrp' — even flow with the vanes. */
const bendForm = e => (e.kind === 'rbend' && (e.form === 'rad' || e.form === 'rrp') ? e.form : '');
/** Inner radius R of an elbow, mm (0 with shelves): not under the catalogue minimum (120 for 90°, 290 for 45°); РРП — 150 / 300 by A. */
const bendR = e =>
  bendForm(e) === 'rrp'
    ? nvRrp(bendA(e)).R
    : bendForm(e) === 'rad'
      ? Math.max(nvBendRectR(e.ang), num(e.r, nvBendRectR(e.ang)))
      : 0; // with shelves the inner corner is sharp (НЕВАТОМ стр. 22), the outer wall is the arc of radius A
/** Shelf H1 / H2 of an elbow, mm: with shelves — not under 50 (a stored part without H keeps the old 100, new parts get 50 from rfDefaults); with a radius — not under 30; РРП — none. */
const bendH = (e, v) => {
  const f = bendForm(e);
  if (f === 'rrp') return 0;
  return f === 'rad'
    ? Math.max(NV_BEND_RECT.legMin, num(v, NV_BEND_RECT.legMin))
    : Math.max(NV_BEND_RECT.shelfMin, num(v, 100));
};
/** Turn angle of an elbow, radians. */
const bendTh = e => ((+e.ang === 45 ? 45 : 90) * Math.PI) / 180;
/**
 * Legs of a rectangular elbow, mm: from the corner (the intersection of the axes) to the inlet and to the outlet end of the
 * body. With shelves — half of A + the shelf; with a radius — the tangent R_axis·tg(θ/2) + the shelf, R_axis = R + A/2.
 */
const bendLegs = e => {
  const A = bendA(e),
    k = (bendR(e) + A / 2) * Math.tan(bendTh(e) / 2);
  return [Math.round(k + bendH(e, e.h1)), Math.round(k + bendH(e, e.h2))];
};
/** Axis path of an elbow in the local frame: the points of the body from the inlet end to the outlet end (arc by chords for a radius). */
function bendPath(e) {
  const [li, lo] = bendLegs(e),
    o = outVec(e);
  const A0 = [-li, 0, 0],
    B0 = [o[0] * lo, o[1] * lo, o[2] * lo];
  const th = bendTh(e),
    Ra = bendR(e) + bendA(e) / 2,
    k = Ra * Math.tan(th / 2),
    n = Math.max(3, Math.ceil(th / ((7.5 * Math.PI) / 180)));
  const nv = [0, o[1], o[2]].map(x => x); // the side the elbow turns to (perpendicular to the inlet axis)
  const nl = Math.hypot(...nv) || 1;
  const pts = [A0, [-k, 0, 0]];
  for (let j = 1; j < n; j++) {
    const f = (th * j) / n;
    pts.push([-k + Ra * Math.sin(f), (nv[1] / nl) * Ra * (1 - Math.cos(f)), (nv[2] / nl) * Ra * (1 - Math.cos(f))]);
  }
  pts.push([o[0] * k, o[1] * k, o[2] * k], B0);
  return pts;
}
/** Dimension of a jog in the plane of the offset (НЕВАТОМ «фасонная сторона» A): height for a vertical jog, width for a horizontal one. */
const jogA = e => (e.plane === 'v' ? num(e.hh, 200) : num(e.w, 400));
/** Whether the tee part is a tap (a wall tap of НЕВАТОМ: straight, «Сапог», collar), not a tee in the run. */
const isTap = e => e.kind === 'rtee' && !!NV_TAP[e.tap];
/** Section of a tap: round (01–03 of the round taps) or the rectangular part section; H, A1 of a tap, mm. */
function tapSec(e) {
  return nvTapIsRound(e.tap)
    ? { shape: 'round', d: num(e.d2, 160) }
    : { shape: 'rect', w: num(e.w, 400), hh: num(e.hh, 200) };
}
/** Tap height H (stub length from the main's wall), mm: from the round table or the rect minimum / entered value. */
const tapH = e =>
  nvTapIsRound(e.tap)
    ? nvTapRound(num(e.d2, 160)).H
    : Math.max(e.tap === 'bootr' ? NV_TAP_RECT.rBoot + NV_TAP_RECT.straight : 0, num(e.th, NV_TAP_RECT.h));
/** Tap width along the main A1, mm (not less than the catalogue minimum). */
const tapA1 = e =>
  Math.max(/boot/.test(e.tap || '') ? NV_TAP_RECT.a1MinBoot : NV_TAP_RECT.a1Min, num(e.a1, NV_TAP_RECT.a1));
/** Tap bend radius R of the boot, mm (not less than the catalogue minimum). */
const tapR = e => Math.max(NV_TAP_RECT.rBoot, num(e.r, NV_TAP_RECT.rBoot));
/** Axis path of a tap's stub from the wall of the main (the origin) to the spigot: straight out, to the side or up / down. */
function tapPath(e) {
  const s_ = +e.sgn < 0 ? -1 : 1,
    H = tapH(e);
  return e.side === 'top'
    ? [
        [0, 0, 0],
        [0, 0, s_ * H]
      ]
    : [
        [0, 0, 0],
        [0, s_ * H, 0]
      ];
}
/** The reach of the foot of a «Сапог» along the main, mm: the radius R (≥ 150) or the bevel L (default — the height H); 0 for the others. */
function tapReach(e) {
  if (e.tap === 'bootr') return tapR(e);
  return e.tap === 'bootb' || e.tap === 'bootc' ? num(e.ls, tapH(e)) : 0;
}
/**
 * The body of a «Сапог» (НЕВАТОМ стр. 20): a stub whose section grows towards the wall — one face is a quarter circle of radius R
 * (bootr) or a slanted plane of reach L (bootb, bootc), the other three are straight; slices along the stub, the near face
 * runs back by `reach` at the foot. The spigot side (t = 1) is the section w × hh.
 */
function bootBody(mb, e, sc, col) {
  const s_ = +e.sgn < 0 ? -1 : 1,
    H = tapH(e),
    reach = tapReach(e),
    N = e.tap === 'bootr' ? 12 : 1;
  const ext = t => {
    if (e.tap !== 'bootr') return reach * (1 - t);
    const u = 1 - t; // 1 at the foot, 0 at the top
    return reach * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
  };
  const ring = k => {
    const t = k / N,
      y = s_ * H * t,
      x0 = -sc.w / 2 - ext(t),
      x1 = sc.w / 2,
      z = sc.hh / 2;
    return [
      [x0, y, -z],
      [x1, y, -z],
      [x1, y, z],
      [x0, y, z]
    ];
  };
  for (let k = 0; k < N; k++) {
    const A = ring(k),
      B = ring(k + 1);
    for (let j = 0; j < 4; j++) {
      const j2 = (j + 1) % 4;
      mb.tri3(col, A[j], A[j2], B[j2]);
      mb.tri3(col, A[j], B[j2], B[j]);
    }
  }
}
/** Diameter of the main duct of a collar tap, mm (the collar goes round it). */
const tapDm = e => num(e.dm, nvTapIsRound(e.tap) ? num(e.d2, 160) : 250);
/** Length of the body of the part along the run (the part between the stubs), mm. */
function rfLen(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  switch (e.kind) {
    case 'rred':
    case 'rrc':
      // НЕВАТОМ стр. 24: L = 300 мм при периметре перехода до 2500 мм, иначе 500
      return nvRectRedL(Math.max(nvPerim(a), nvPerim(b)));
    case 'rflg':
      return 120;
    case 'rjog':
      // НЕВАТОМ стр. 26: L по таблице (A, T) и прямые концы H, H1 ≥ 30
      return nvJogL(jogA(e), Math.abs(Math.round(+e.off || 200))) + 2 * NV_JOG_END;
    case 'rbend':
      return bendLegs(e)[0] + bendLegs(e)[1];
    case 'rtee':
      if (isTap(e)) return tapH(e);
      // НЕВАТОМ стр. 25: L = ширина ответвления + H + H1 (H = H1 = 100 по умолчанию)
      return secW(rfSecBr(e)) + 2 * Math.max(NV_TEE_RECT.hMin, num(e.th, NV_TEE_RECT.h));
    case 'rcap':
      return nvCapRectH(e.join, a.w, a.hh);
    default:
      return 100;
  }
}
/** Distance from the point of the part to its inlet spigot (along −x), mm. */
export function rfInOff(e) {
  return (e.kind === 'rbend' ? bendLegs(e)[0] : rfLen(e) / 2) + EXT;
}
/** Body size in the local frame for the units' contract: [length, depth in the plan, height]. */
export function rfDim(e) {
  const a = rfSecA(e),
    b = rfSecB(e);
  if (e.kind === 'rbend') {
    const [li, lo] = bendLegs(e);
    return [li + lo, e.plane === 'v' ? a.w : li + lo, a.hh];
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
    const [li, lo] = bendLegs(e),
      o = outVec(e);
    return [
      sp(-li - EXT, 0, 0, [-1, 0, 0], a, 'in', 'Вход'),
      sp(o[0] * (lo + EXT), o[1] * (lo + EXT), o[2] * (lo + EXT), o, a, 'out', 'Выход')
    ];
  }
  if (isTap(e)) {
    // a tap stands on the wall of a main: one spigot at the tip of its stub, looking out
    const P = tapPath(e),
      t = P[P.length - 1],
      p = P[P.length - 2];
    const d = Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) || 1;
    return [
      sp(
        t[0],
        t[1],
        t[2],
        [(t[0] - p[0]) / d, (t[1] - p[1]) / d, (t[2] - p[2]) / d],
        tapSec(e),
        'in',
        'Патрубок врезки'
      )
    ];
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
    const lg = bendLegs(e)[0];
    if (e.plane === 'v')
      return [
        [-lg, -hw],
        [a.hh / 2, -hw],
        [a.hh / 2, hw],
        [-lg, hw]
      ];
    return ribbon(
      bendPath(e).map(p => [p[0], p[1]]),
      hw
    );
  }
  if (e.kind === 'rjog') {
    const off = e.plane === 'v' ? 0 : Math.round(+e.off || 200);
    return ribbon(
      [
        [-L / 2, 0],
        [-L / 2 + NV_JOG_END, 0],
        [L / 2 - NV_JOG_END, off],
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
    case 'rbend': {
      const f = bendForm(e),
        pl = e.plane === 'v' ? 'вертикальный' : 'горизонтальный';
      if (f === 'rrp')
        return `Отвод РРП ${+e.ang === 45 ? 45 : 90}° ${st(a)}, R${bendR(e)}, ламелей ${nvRrp(bendA(e)).n} (${pl})`;
      return `Отвод ${+e.ang === 45 ? 45 : 90}° ${st(a)}${f === 'rad' ? ', R' + bendR(e) : ''} (${pl})`;
    }
    case 'rtee':
      if (isTap(e)) {
        const sc = tapSec(e),
          rd = nvTapIsRound(e.tap);
        return `${NV_TAP[e.tap]} ${st(sc)}, H=${tapH(e)}${rd ? '' : ', A1=' + tapA1(e)}`;
      }
      return `${e.side === 'top' ? 'Врезка' : 'Тройник'} ${st(a)} / ответвление ${st(rfSecBr(e))}${+e.ang === 45 ? ' 45°' : ''}`;
    default:
      return `Заглушка ${st(a)}`;
  }
}
/** The row of the specification: { k (key), name, u }. */
export function rfSpec(e) {
  const nm = rfLabel(e);
  const a = rfSecA(e),
    b = rfSecB(e);
  const sc = isTap(e) ? tapSec(e) : a;
  const t =
    sc.shape === 'round' && e.kind !== 'rrc'
      ? nvSheetRound(sc.d, true)
      : nvSheetRect(Math.max(secW(a), secH(a), secW(b), secH(b), sc.shape === 'rect' ? secW(sc) : 0));
  const fl =
    sc.shape === 'rect' || e.kind === 'rrc' ? `, ${rectJoinName({ join: e.join, w: secW(a), hh: secH(a) })}` : '';
  return {
    k: `hvrf${e.kind}${nm}${e.join || ''}`,
    name: `${nm}, оцинкованная сталь, t=${String(t).replace('.', ',')} мм${fl}`,
    u: 'шт'
  };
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
      return {
        w,
        hh,
        ang: o.ang || 90,
        plane: 'h',
        sgn: 1,
        form: '',
        h1: NV_BEND_RECT.shelfMin,
        h2: NV_BEND_RECT.shelfMin
      };
    case 'rtee':
      return { w, hh, br: 'round', d2: o.d2 || 160, bw: 300, bh: 150, ang: 90, side: 'side', sgn: 1, tap: '' };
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
  const tapRow = () => [
    'Вид врезки',
    'tap',
    's',
    [['', 'тройник / врезка (ответвление круглое или прямоугольное)'], ...Object.entries(NV_TAP)]
  ];
  const tail = [
    [
      'Соединение',
      'join',
      's',
      [
        ['', 'шинорейка'],
        ['tdc', 'TDC III'],
        ['weld', 'сварной фланец']
      ]
    ],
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
      ['Поворот', 'sgn', 's', sg],
      [
        'Исполнение',
        'form',
        's',
        [
          ['', 'с полками'],
          ['rad', 'с радиусом'],
          ['rrp', 'РРП (ламели)']
        ]
      ],
      ...(bendForm(e) === 'rrp'
        ? []
        : [
            ['Полка у входа H1, мм', 'h1', 'n'],
            ['Полка у выхода H2, мм', 'h2', 'n']
          ]),
      ...(bendForm(e) === 'rad' ? [['Радиус R, мм (не меньше каталога)', 'r', 'n']] : [])
    ];
  else if (isTap(e))
    r = [
      ...(nvTapIsRound(e.tap) ? [['Ø врезки, мм', 'd2', 'n']] : A),
      tapRow(),
      ['Высота H, мм', 'th', 'n'],
      ...(nvTapIsRound(e.tap) ? [] : [['Отбортовка A1, мм', 'a1', 'n']]),
      ...(e.tap === 'bootr' ? [['Радиус изгиба R, мм (не меньше 150)', 'r', 'n']] : []),
      ...(e.tap === 'bootb' || e.tap === 'bootc' ? [['Вылет скоса L, мм', 'ls', 'n']] : []),
      ...(e.tap === 'col' || e.tap === 'bootc' || e.tap === 'rcol'
        ? [['Ø основного воздуховода D, мм', 'dm', 'n']]
        : []),
      [
        'Врезка',
        'side',
        's',
        [
          ['side', 'сбоку'],
          ['top', 'сверху / снизу']
        ]
      ]
    ];
  else if (e.kind === 'rtee')
    r = [
      tapRow(),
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
      rail: nvFlange(w, hh).h,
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
/**
 * The vanes of an even-flow elbow (РРП, НЕВАТОМ стр. 23): n = nvRrp(A).n thin arcs between the inlet and the outlet, spaced
 * evenly across the section A in the plane of the turn, concentric with the axis arc; their edges stand 6 mm out of the
 * cheeks so that they read from outside. Drawn near the camera only.
 */
function rrpVanes(mb, e, a, col) {
  const n = nvRrp(bendA(e)).n,
    R = bendR(e),
    A = bendA(e),
    th = bendTh(e),
    Ra = R + A / 2,
    k = Ra * Math.tan(th / 2),
    o = outVec(e);
  const nv = [0, o[1], o[2]],
    nl = Math.hypot(...nv) || 1,
    nn = nv.map(x => x / nl);
  const m = Math.max(3, Math.ceil(th / ((7.5 * Math.PI) / 180)));
  mb.lod('n');
  mb.tag(`Ламели РРП (${n})`);
  for (let j = 1; j <= n; j++) {
    const r = R + (A * j) / (n + 1);
    const pts = [];
    for (let q = 0; q <= m; q++) {
      const f = (th * q) / m;
      const along = -k + r * Math.sin(f),
        side = Ra - r * Math.cos(f);
      pts.push([along, nn[1] * side, nn[2] * side]);
    }
    for (let q = 0; q < m; q++)
      e.plane === 'v'
        ? mb.obox(pts[q], pts[q + 1], a.w + 12, 1.5, col)
        : mb.obox(pts[q], pts[q + 1], 1.5, a.hh + 12, col);
  }
  mb.lod('');
}
/**
 * 3D of a wall tap (НЕВАТОМ стр. 20, 32): the base plate with the flange A1 on the wall of the main, the stub (straight, a
 * «Сапог» with a radius or a bevel, round), the collar round the main for the collar kinds, the flange / bead at the tip.
 */
function tapBuild(mb, e, q, col, dark) {
  const P = tapPath(e),
    sc = tapSec(e),
    rd = sc.shape === 'round',
    top = e.side === 'top',
    s_ = +e.sgn < 0 ? -1 : 1,
    reach = top ? 0 : tapReach(e);
  const d0 = P[1];
  const dl = Math.hypot(...d0) || 1,
    u0 = d0.map(x => x / dl);
  const sx = top ? [1, 0, 0] : undefined;
  const base = rd ? nvTapRound(sc.d).base : null;
  const pw = rd ? (e.tap === 'rpl' ? base : base) : sc.w + 2 * tapA1(e),
    ph = rd ? (e.tap === 'rpl' ? base : base) : sc.hh + 2 * tapA1(e);
  mb.tag('Основание врезки (отбортовка)');
  if (rd && e.tap !== 'rpl') {
    mb.smooth(true);
    mb.tube(
      [0, 0, 0],
      u0.map(x => x * 2),
      base / 2,
      dark,
      28
    );
    mb.smooth(false);
  } else if (reach) {
    // the foot of a «Сапог» is wider by the reach, towards −x
    mb.obox([-reach / 2, 0, 0], [-reach / 2, 2 * u0[1], 0], pw + reach, ph, dark, undefined, sx);
  } else
    mb.obox(
      [0, 0, 0],
      u0.map(x => x * 2),
      pw,
      ph,
      dark,
      undefined,
      sx
    );
  mb.tag(rfLabel(e));
  const tip = [q.x, q.y, q.z];
  if (rd) {
    mb.smooth(true);
    mb.sweep(P, sc.d / 2, col, 24);
    mb.tube(
      [tip[0] - q.dir[0] * 26, tip[1] - q.dir[1] * 26, tip[2] - q.dir[2] * 26],
      [tip[0] - q.dir[0] * 18, tip[1] - q.dir[1] * 18, tip[2] - q.dir[2] * 18],
      sc.d / 2 + 3,
      dark,
      24
    );
    mb.smooth(false);
  } else {
    if (/boot/.test(e.tap) && !top) bootBody(mb, e, sc, col);
    else mb.obox(P[0], P[1], sc.w, sc.hh, col, undefined, sx);
    rfFlange(mb, tip, q.dir, sc.w, sc.hh, dark);
  }
  if (e.tap === 'rcol' || e.tap === 'col' || e.tap === 'bootc') {
    const dm = tapDm(e),
      Lc = rd ? nvTapRound(sc.d).collarL : sc.w + 80;
    mb.tag('Воротник врезки');
    mb.smooth(true);
    mb.tube(
      [-Lc / 2, -s_ * (top ? 0 : dm / 2), top ? (-dm / 2) * s_ : 0],
      [Lc / 2, -s_ * (top ? 0 : dm / 2), top ? (-dm / 2) * s_ : 0],
      dm / 2 + 1.5,
      dark,
      32
    );
    mb.smooth(false);
  }
}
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
        ? [[i.x, i.y, i.z], ...bendPath(e), [o.x, o.y, o.z]]
        : [
            [i.x, i.y, i.z],
            [-L / 2 + NV_JOG_END, 0, 0],
            [L / 2 - NV_JOG_END, o.y, o.z],
            [o.x, o.y, o.z]
          ];
    rectDuctBody(mb, path, a.w, a.hh, col);
    for (const q of SP) rfFlange(mb, [q.x, q.y, q.z], q.dir, q.w, q.hh, dark);
    if (bendForm(e) === 'rrp') rrpVanes(mb, e, a, dark);
    return;
  }
  if (isTap(e)) return tapBuild(mb, e, SP[0], col, dark);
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
