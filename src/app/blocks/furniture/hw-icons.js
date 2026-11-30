import { esc } from '../uikit/dom.js';

/**
 * blocks/furniture/hw-icons
 *
 * Pictograms of furniture hardware for the kit and assembly sheets: every kind of hardware (confirmat, minifix cam and bolt,
 * dowel, hinge with plate, drawer set, runner, handle, leg, shelf pin, hanger, coupe rail …) is a small line drawing in a
 * 40 × 40 box. The kind is found from the hardware name of the item (hwKind), so the pictograms follow the same rows as the
 * specification and the hardware calculation sheet.
 */


const INK = '#1d1d1d',
  MET = '#dfe4ea',
  MET2 = '#b9c1ca',
  HWI_ACC = '#d0451b',
  BLU = '#2a6fdb';
/** Line in the local box. */
const hl = (x1, y1, x2, y2, w = 0.9, c = INK, d = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${d ? ` stroke-dasharray="${d}"` : ''}/>`;
/** Rectangle in the local box. */
const hr = (x, y, w, h, f = MET, sw = 0.9, rx = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${INK}" stroke-width="${sw}"/>`;
/** Circle in the local box. */
const hc = (x, y, r, f = MET, sw = 0.9, c = INK) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${c}" stroke-width="${sw}"/>`;
/** Polygon or path in the local box. */
const hp = (d, f = MET, sw = 0.9, c = INK) =>
  `<path d="${d}" fill="${f}" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
/** Thread hatch between x0 and x1 on the band y0…y1. */
const hth = (x0, x1, y0, y1, st = 2.2) => {
  let s = '';
  for (let x = x0; x < x1 - 0.5; x += st) s += hl(x, y1, Math.min(x + st * 0.6, x1), y0, 0.6);
  return s;
};
/** Isometric point of a local mini model (x right-front, y back-front, z up). */
const hiso = (x, y, z) => [((x - y) * 0.866).toFixed(2), (-z + (x + y) * 0.5).toFixed(2)];
/** Isometric box as three faces. */
const hbox = (x, y, z, w, d, h, f = '#f4f1ea', sw = 0.7) => {
  const P = (a, b, c) => hiso(x + a, y + b, z + c).join(',');
  return (
    `<path d="M${P(0, 0, h)} L${P(w, 0, h)} L${P(w, d, h)} L${P(0, d, h)}Z" fill="${f}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>` +
    `<path d="M${P(0, d, 0)} L${P(w, d, 0)} L${P(w, d, h)} L${P(0, d, h)}Z" fill="${f}" fill-opacity="0.82" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>` +
    `<path d="M${P(w, 0, 0)} L${P(w, d, 0)} L${P(w, d, h)} L${P(w, 0, h)}Z" fill="${f}" fill-opacity="0.6" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`
  );
};
/** Hexagon (a nut) in the local box. */
const hhex = (x, y, w, h) =>
  hp(
    `M${x} ${y + h / 2} L${x + w * 0.25} ${y} L${x + w * 0.75} ${y} L${x + w} ${y + h / 2} L${x + w * 0.75} ${y + h} L${x + w * 0.25} ${y + h}Z`
  );

/** Pictogram drawers by kind: a function returns SVG in the local box −20…20. */
const HWI_DRAW = {
  conf: () =>
    hp('M-19 -6 L-15 -6 L-15 6 L-19 6Z', MET2) +
    hl(-18, 0, -16, 0, 0.8) +
    hr(-15, -3.6, 31, 7.2) +
    hth(-12, 15, -3.6, 3.6) +
    hp('M16 -3.6 L20 0 L16 3.6Z') +
    hl(-15, -6, -15, 6, 0.9),
  confcap: () =>
    hc(0, 0, 11, '#efe6d2', 1) + hc(0, 0, 7.5, '#fff', 0.7) + hl(-5, -5, 5, 5, 0.6) + hl(5, -5, -5, 5, 0.6),
  cam: () =>
    hc(0, 0, 14, MET, 1.1) +
    hc(0, 0, 10, MET2, 0.8) +
    hl(-9, 0, 9, 0, 1.6) +
    hp('M9 -3 L14 0 L9 3Z', HWI_ACC, 0.6, HWI_ACC) +
    hc(0, 0, 1.6, INK, 0.5),
  bolt: () =>
    hr(-19, -3, 17, 6) +
    hth(-18, -3, -3, 3) +
    hr(-2, -4, 6, 8, MET2) +
    hr(4, -2.4, 9, 4.8) +
    hc(15, 0, 4.4) +
    hc(15, 0, 1.6, '#fff', 0.6),
  camcap: () => hc(0, 0, 13, '#efe6d2', 1) + hc(0, 0, 9, '#fff', 0.7) + hl(-5, 0, 5, 0, 0.8) + hl(0, -5, 0, 5, 0.8),
  dowel: () => {
    let s = hp('M-17 -4 L-15 -5.4 L15 -5.4 L17 -4 L17 4 L15 5.4 L-15 5.4 L-17 4Z', '#e8d7b0');
    for (let x = -12; x <= 12; x += 3.4) s += hl(x, -5, x, 5, 0.6);
    return s;
  },
  eurovint: () =>
    hp('M-18 -7 L-12 -7 L-12 -4 L-9 -3 L-9 3 L-12 4 L-12 7 L-18 7Z', MET2) +
    hl(-16, -3, -16, 3, 0.8) +
    hr(-9, -2.8, 24, 5.6) +
    hth(-7, 14, -2.8, 2.8, 2) +
    hp('M15 -2.8 L19 0 L15 2.8Z'),
  screw: () =>
    hp('M-19 -5 Q-19 -7 -16 -7 L-14 -7 Q-12 -7 -12 -5 L-12 5 Q-12 7 -14 7 L-16 7 Q-19 7 -19 5Z', MET2) +
    hl(-18, -3, -18, 3, 0.8) +
    hr(-12, -2.6, 28, 5.2) +
    hth(-10, 16, -2.6, 2.6, 1.8) +
    hp('M16 -2.6 L19 0 L16 2.6Z'),
  hinge: () =>
    hc(-8, 0, 12, MET2, 1) +
    hc(-8, 0, 8.4, MET, 0.7) +
    hc(-8, -9, 1.2, INK, 0.5) +
    hc(-8, 9, 1.2, INK, 0.5) +
    hp('M2 -4 L12 -4 L12 4 L2 4Z', MET, 0.9) +
    hr(10, -9, 8, 18, MET2) +
    hc(14, -5, 1.1, '#fff', 0.6) +
    hc(14, 5, 1.1, '#fff', 0.6) +
    hc(-2, 0, 1.3, '#fff', 0.6),
  tipon: () =>
    hr(-15, -7, 20, 14, MET2, 1, 1.5) +
    hr(5, -3, 11, 6, MET) +
    hc(-8, 0, 3.2, '#fff') +
    hl(-8, -8, -8, -13, 0.8) +
    hp('M-11 -12 L-8 -16 L-5 -12Z', HWI_ACC, 0.5, HWI_ACC),
  straight: () => {
    let s = hr(-3, -18, 6, 36, MET, 1, 1);
    for (const y of [-14, 0, 14]) s += hr(3, y - 3, 7, 6, MET2) + hc(7, y, 1, '#fff', 0.5);
    return s + hl(-8, -16, -8, 16, 0.7, HWI_ACC, '2 1.5');
  },
  drawer: () => {
    const P = (a, b, c) => hiso(a, b, c).join(',');
    return (
      hbox(-16, -12, -7, 2, 24, 14, MET2, 0.7) +
      hbox(14, -12, -7, 2, 24, 14, MET2, 0.7) +
      hbox(-14, -12, -7, 28, 2, 14, '#f4f1ea', 0.7) +
      `<path d="M${P(-14, -12, -7)} L${P(14, -12, -7)} L${P(14, 12, -7)} L${P(-14, 12, -7)}Z" fill="#f4f1ea" stroke="${INK}" stroke-width="0.7"/>` +
      hl(...hiso(-18, -6, -9), ...hiso(-18, 10, -9), 0.8, HWI_ACC)
    );
  },
  fridgeslide: () =>
    hr(-19, -4, 26, 4, MET2) +
    hr(-12, 0, 26, 4, MET) +
    [-14, -4, 6].map(x => hc(x, 2, 0.9, INK, 0.4)).join('') +
    hp('M14 12 L19 12 L19 9 L24 13 L19 17 L19 14 L14 14Z', HWI_ACC, 0.4, HWI_ACC),
  rod: () =>
    hr(-15, -4, 30, 8, '#eef0f3', 1, 4) +
    hr(-19, -8, 5, 16, MET2) +
    hr(14, -8, 5, 16, MET2) +
    hc(-16.5, -4.6, 0.8, '#fff', 0.5) +
    hc(-16.5, 4.6, 0.8, '#fff', 0.5) +
    hc(16.5, -4.6, 0.8, '#fff', 0.5) +
    hc(16.5, 4.6, 0.8, '#fff', 0.5),
  shelfpin: () =>
    hr(-17, -2.5, 14, 5) +
    hth(-16, -4, -2.5, 2.5, 2) +
    hr(-3, -7, 3.4, 14, MET2) +
    hp('M0.4 -7 L14 -7 L14 -3.6 L0.4 -3.6Z', MET2),
  nail: () =>
    hr(-17, -4, 3, 8, MET2) +
    hr(-14, -1, 28, 2, MET, 0.8) +
    hp('M14 -1 L19 0 L14 1Z') +
    hr(-17, 8, 3, 8, MET2) +
    hr(-14, 10.5, 28, 3, MET, 0.8) +
    hth(-12, 14, 10.5, 13.5, 1.8),
  leg: () =>
    hr(-10, 14, 20, 4, '#444', 0.9, 1) +
    hr(-2, -6, 4, 21, MET) +
    hth(-1, 1, -6, 14, 2) +
    hhex(-5, 1, 10, 5) +
    hr(-10, -11, 20, 5, MET2, 0.9, 1) +
    hc(-6.5, -8.5, 1, '#fff', 0.5) +
    hc(6.5, -8.5, 1, '#fff', 0.5) +
    hl(14, -4, 14, 12, 0.7, HWI_ACC) +
    hp('M12 -2 L14 -6 L16 -2Z', HWI_ACC, 0.4, HWI_ACC) +
    hp('M12 10 L14 14 L16 10Z', HWI_ACC, 0.4, HWI_ACC),
  clip: () =>
    hp('M-14 -8 L14 -8 L14 -3 L-8 -3 L-8 3 L14 3 L14 8 L-14 8Z', MET2, 1) +
    hp('M14 -8 L18 -5 L14 -3Z', MET) +
    hp('M14 3 L18 5 L14 8Z', MET),
  hanger: () =>
    hr(-19, 7, 38, 5, MET2) +
    [-14, 0, 14].map(x => hr(x - 1, 8, 2, 3, '#fff', 0.5)).join('') +
    hp('M-8 7 L-8 -9 L2 -9 L2 -4 L-3 -4 L-3 7Z', MET, 1) +
    hc(-5.5, -12, 2.2, MET2) +
    hc(-5.5, 0, 1.4, '#fff', 0.6) +
    hp('M6 7 L6 -3 L16 -3 L16 7Z', MET2, 0.9) +
    hc(11, 2, 1.4, '#fff', 0.6),
  hidrod: () =>
    hr(-6, -17, 12, 6, MET2) +
    hr(-2, -11, 4, 14) +
    hr(-2, 3, 4, 14, '#e8d7b0') +
    hr(-17, 3, 34, 3, '#f4f1ea', 0.8) +
    hl(-14, 12, 14, 12, 0.5, HWI_ACC, '2 1.5'),
  angle: () =>
    hp('M-14 -14 L-6 -14 L-6 6 L14 6 L14 14 L-14 14Z', MET2, 1) +
    hc(-10, -8, 1.5, '#fff', 0.6) +
    hc(-10, 0, 1.5, '#fff', 0.6) +
    hc(0, 10, 1.5, '#fff', 0.6) +
    hc(8, 10, 1.5, '#fff', 0.6),
  wallfix: () =>
    hp('M-17 -14 L-10 -14 L-10 4 L6 4 L6 11 L-17 11Z', MET2, 1) +
    hc(-13.5, -8, 1.3, '#fff', 0.5) +
    hc(0, 7.5, 1.3, '#fff', 0.5) +
    hr(8, -8, 11, 6, '#e8d7b0') +
    hth(10, 18, -8, -2, 2) +
    hl(8, -5, 2, -5, 0.8, HWI_ACC, '1.5 1.2') +
    hl(2, -5, -9, 2, 0.8, HWI_ACC, '1.5 1.2'),
  handle: () =>
    hr(-17, -9, 34, 4, MET, 1, 2) +
    hr(-13, -5, 3, 9, MET2) +
    hr(10, -5, 3, 9, MET2) +
    hl(-17, 12, 17, 12, 0.6) +
    hl(-17, 10.5, -17, 13.5, 0.6) +
    hl(17, 10.5, 17, 13.5, 0.6) +
    `<text x="0" y="17" font-size="4.2" text-anchor="middle" fill="${INK}">м/о</text>`,
  knob: () =>
    hc(0, -3, 8, MET, 1) + hc(0, -3, 4, MET2, 0.7) + hr(-2.4, 5, 4.8, 8, MET2) + hr(-8, 13, 16, 2.5, MET, 0.8),
  edge: () => hp('M-16 -10 L16 -10 L16 -4 L-8 -4 L-8 8 L-16 8Z', MET, 1) + hl(-14, 12, 14, 12, 0.6, HWI_ACC, '2 1.5'),
  gola: () =>
    hp('M-16 -12 L-4 -12 L-4 -6 L-10 -6 L-10 4 L8 4 L8 12 L-16 12Z', MET, 1) + hp('M8 -12 L16 -12 L16 -9 L8 -9Z', MET2),
  lift: () =>
    hl(-18, -14, -18, 14, 1.4) +
    hl(-18, 14, 12, 14, 1.4) +
    hp('M-18 -6 L-4 -12 L12 -4 L12 8 L-2 4 L-18 8Z', 'none', 1) +
    hc(-4, -12, 1.6, '#fff') +
    hc(12, -4, 1.6, '#fff') +
    hr(-2, -2, 18, 3, MET2, 0.8, 1.5) +
    hl(-18, 8, -2, 4, 1),
  pantograph: () =>
    hl(-18, -14, 18, -14, 1.4) +
    hl(-14, -14, -2, 8, 1.1) +
    hl(2, -14, 14, 8, 1.1) +
    hl(-2, 8, 14, 8, 1.1) +
    hl(-14, -14, 2, -6, 0.9) +
    [
      [-14, -14],
      [2, -14],
      [-2, 8],
      [14, 8]
    ]
      .map(([x, y]) => hc(x, y, 1.4, '#fff', 0.6))
      .join('') +
    hr(-8, 8, 22, 2.5, MET2) +
    hp('M18 -4 L18 4 L22 0Z', HWI_ACC, 0.4, HWI_ACC),
  trousers: () =>
    hr(-17, -14, 34, 28, '#fff', 1) +
    [-9, -3, 3, 9].map(y => hl(-14, y, 14, y, 1.5, '#8b929a')).join('') +
    hr(-17, -14, 3, 28, MET2) +
    hp('M18 -4 L18 4 L22 0Z', HWI_ACC, 0.4, HWI_ACC),
  basket: () => {
    let s = hp('M-17 -12 L17 -12 L13 12 L-13 12Z', '#fff', 1);
    for (let x = -12; x <= 12; x += 6) s += hl(x * 0.9, -12, x * 0.7, 12, 0.6, '#555');
    for (const y of [-6, 0, 6]) s += hl(-16 + (y + 12) * 0.1, y, 16 - (y + 12) * 0.1, y, 0.6, '#555');
    return s;
  },
  bottle: () =>
    hr(-17, 10, 34, 4, MET2) +
    [-9, 0, 9].map(x => hr(x - 3.2, -6, 6.4, 16, '#d6efe0', 0.8) + hr(x - 1.4, -15, 2.8, 9, '#d6efe0', 0.8)).join(''),
  lemans: () =>
    hp('M-17 -14 L17 -14 L17 14 L-17 14Z', 'none', 1) +
    hp('M-6 -9 Q-14 -9 -14 -3 Q-14 3 -6 3 L2 3 L2 -9Z', MET2, 0.9) +
    hp('M2 -2 Q12 -2 12 5 Q12 11 4 11 L-6 11 L-6 -2Z', MET, 0.9) +
    hc(-2, 0, 1.3, INK, 0.4),
  tray: () => hp('M-18 -6 L18 -6 L14 10 L-14 10Z', MET, 1) + hr(-20, -9, 40, 3, MET2, 0.9, 1) + hl(-10, 2, 10, 2, 0.6),
  sink: () =>
    hr(-19, -12, 38, 24, MET, 1, 3) +
    hr(-15, -8, 20, 16, '#fff', 0.9, 2) +
    hc(11, -4, 1.4, '#fff', 0.6) +
    hc(11, 4, 1.4, '#fff', 0.6) +
    hl(10, -9, 10, -12, 1.2) +
    hl(-4, 0, 4, 0, 0.6) +
    hc(-5, 0, 1.2, INK, 0.4),
  hood: () =>
    hr(-5, -16, 10, 12, MET2) + hp('M-18 6 L-8 -4 L8 -4 L18 6 L18 10 L-18 10Z', MET, 1) + hl(-14, 8, 14, 8, 0.6),
  clamp: () =>
    hp('M-12 -12 L12 -12 L12 -7 L-7 -7 L-7 7 L12 7 L12 12 L-12 12Z', MET2, 1) +
    hr(-4, -2, 20, 4, MET, 0.8) +
    hth(0, 16, -2, 2, 2) +
    hhex(10, -12, 8, 5),
  tie: () => hr(-19, -4, 5, 8, MET2) + hr(-14, -2, 26, 4) + hth(-12, 11, -2, 2, 2) + hhex(10, -4.5, 8, 9),
  seal: () =>
    hp('M-16 -8 L-6 -8 L-6 -2 L6 -2 L6 -8 L16 -8 L16 6 Q16 10 12 10 L-12 10 Q-16 10 -16 6Z', '#cfd6c8', 1) +
    hl(-10, 3, 10, 3, 0.6),
  brush: () => {
    let s = hr(-17, -9, 34, 5, MET2);
    for (let x = -15; x <= 15; x += 2.5) s += hl(x, -4, x, 8, 0.8, '#555');
    return s;
  },
  track: () =>
    hp(
      'M-17 -12 L17 -12 L17 12 L13 12 L13 -8 L7 -8 L7 12 L3 12 L3 -8 L-3 -8 L-3 12 L-7 12 L-7 -8 L-13 -8 L-13 12 L-17 12Z',
      MET2,
      1
    ) + hl(-18, 15, 18, 15, 0.6),
  roller: () =>
    hr(-8, -17, 16, 5, MET2) +
    hl(-3, -12, -3, -4, 1.4) +
    hl(3, -12, 3, -4, 1.4) +
    hc(0, 3, 9, '#444', 1) +
    hc(0, 3, 5.2, MET) +
    hc(0, 3, 1.6, INK, 0.5),
  cprof: () =>
    hp('M-8 -16 L2 -16 L2 -12 L-2 -12 L-2 12 L2 12 L2 16 L-8 16Z', MET, 1) +
    hr(3, -14, 4, 28, '#e8f0f4', 0.7) +
    hl(10, -14, 10, 14, 0.6, HWI_ACC, '2 1.5'),
  hprof: () =>
    hp('M-17 -8 L17 -8 L17 8 L-17 8Z', 'none', 0) +
    hp('M-17 -8 L17 -8 L17 -4 L-13 -4 L-13 4 L17 4 L17 8 L-17 8Z', MET, 1) +
    hr(-9, -2, 22, 4, '#e8f0f4', 0.6),
  stopper: () => hr(-12, -6, 24, 12, MET2, 1, 3) + hc(0, 0, 3, '#fff') + hl(-18, 10, 18, 10, 0.6),
  film: () =>
    hp('M-16 -12 L14 -12 L14 6 L-16 6Z', '#e9f1f5', 1) +
    hp('M-16 6 Q-16 14 -9 14 Q-3 14 -3 8 Q-3 4 -7 4', 'none', 0.9) +
    hl(-10, -6, 8, -6, 0.5, '#8aa') +
    hl(-10, -2, 8, -2, 0.5, '#8aa'),
  misc: () =>
    hr(-14, -10, 28, 20, MET, 1, 2) + hc(0, 0, 6, '#fff', 0.9) + hl(-14, -4, 14, -4, 0.5) + hl(-14, 4, 14, 4, 0.5)
};
/**
 * Kinds of hardware: label, group on the kit sheet and the pattern of the hardware name. Order matters: the first match wins.
 */
const HWI_KINDS = [
  ['confcap', 'Заглушка конфирмата', 'joint', /Заглушка конфирмата/i],
  ['camcap', 'Заглушка эксцентрика', 'joint', /Заглушка эксцентрика/i],
  ['conf', 'Конфирмат (евровинт-стяжка)', 'joint', /Конфирмат/i],
  ['bolt', 'Шток эксцентрика', 'joint', /Шток эксцентрика/i],
  ['cam', 'Эксцентрик (минификс)', 'joint', /Эксцентрик/i],
  ['dowel', 'Шкант', 'joint', /Шкант/i],
  ['tie', 'Стяжка межсекционная', 'joint', /Стяжка/i],
  ['eurovint', 'Евровинт', 'joint', /Евровинт/i],
  ['screw', 'Винт для ручек', 'handle', /Винт М4/i],
  ['tipon', 'Толкатель TIP-ON', 'door', /^Толкатель/i],
  ['straight', 'Выпрямитель фасада', 'door', /Выпрямитель/i],
  ['hinge', 'Петля чашечная с планкой', 'door', /петл|CLIP top|Петля/i],
  ['lift', 'Подъёмник фасада', 'door', /AVENTOS|подъёмник/i],
  ['cprof', 'Профиль-ручка купе', 'coupe', /Профиль-ручка/i],
  ['hprof', 'Профиль горизонтальный купе', 'coupe', /Профиль горизонтальный|разделитель/i],
  ['track', 'Направляющая купе', 'coupe', /Направляющая (верхняя|нижняя)/i],
  ['roller', 'Ролики двери-купе', 'coupe', /роликов/i],
  ['stopper', 'Стопор двери купе', 'coupe', /Стопор/i],
  ['brush', 'Щёточный уплотнитель', 'coupe', /шлегель|Щёточный/i],
  ['film', 'Плёнка безопасности', 'coupe', /Плёнка/i],
  ['seal', 'Уплотнитель / штапик', 'door', /Уплотнитель|штапик/i],
  ['fridgeslide', 'Направляющие фасада холодильника', 'door', /холодильник/i],
  ['drawer', 'Ящик с направляющими (комплект)', 'drawer', /LEGRABOX|TANDEMBOX|MERIVOBOX|ящик/i],
  ['pantograph', 'Лифт для одежды', 'inside', /Пантограф/i],
  ['trousers', 'Брючница выдвижная', 'inside', /Брючница/i],
  ['basket', 'Корзина выдвижная', 'inside', /Корзина/i],
  ['bottle', 'Бутылочница', 'inside', /Бутылочница/i],
  ['lemans', 'Угловая карусель', 'inside', /LeMans|карусел/i],
  ['rod', 'Штанга с держателями', 'inside', /Штанга/i],
  ['shelfpin', 'Полкодержатель', 'inside', /Полкодержатель/i],
  ['hidrod', 'Скрытый крепёж полки', 'wall', /Крепёж полки скрытый/i],
  ['nail', 'Гвозди / саморезы для ХДФ', 'inside', /Гвозд|саморез/i],
  ['clip', 'Клипса цоколя', 'wall', /Клипса/i],
  ['leg', 'Опора регулируемая', 'wall', /Опора|подпятник|Регулятор/i],
  ['hanger', 'Навес с монтажной шиной', 'wall', /Навес/i],
  ['wallfix', 'Крепление к стене', 'wall', /к стене|анкер|дюбел/i],
  ['angle', 'Уголок мебельный', 'wall', /уголок|Уголок/i],
  ['gola', 'Профиль Gola', 'handle', /Gola/i],
  ['edge', 'Профиль-ручка торцевая', 'handle', /Торцевая профиль|профиль-ручка/i],
  ['knob', 'Ручка-кнопка', 'handle', /кнопк|Ручка-кнопка/i],
  ['handle', 'Ручка-скоба', 'handle', /[Рр]учк/i],
  ['tray', 'Поддон под мойку', 'equip', /Поддон/i],
  ['clamp', 'Крепёж подстольной мойки', 'equip', /Крепёж подстольной/i],
  ['sink', 'Мойка', 'equip', /Мойка/i],
  ['hood', 'Вытяжка', 'equip', /Вытяжка/i],
  ['misc', 'Прочая фурнитура', 'misc', /./]
];
/** Names of the groups of hardware on the kit sheet. */
export const HWI_GROUPS = {
  joint: 'Соединение корпуса',
  inside: 'Наполнение и задняя стенка',
  drawer: 'Ящики',
  door: 'Петли, фасады, уплотнители',
  coupe: 'Система купе',
  handle: 'Ручки и профили',
  wall: 'Опоры и крепление к стене',
  equip: 'Техника и встроенное оборудование',
  misc: 'Прочее'
};
/** Kind of hardware by the name of the row of the hardware list: { k, n, g } (the pictogram key, the label, the group). */
export function hwKind(name) {
  const s = String(name || '');
  for (const [k, n, g, re] of HWI_KINDS) if (re.test(s)) return { k, n, g };
  return { k: 'misc', n: 'Прочая фурнитура', g: 'misc' };
}
/** SVG of the pictogram of a kind placed with its centre at (x, y), the box side size mm. Returns '' for an unknown kind. */
export function hwIcon(kind, x, y, size = 16) {
  const f = HWI_DRAW[kind];
  if (!f) return '';
  const k = size / 40;
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})" ${'data-hw="' + esc(kind) + '"'}>${f()}</g>`;
}
/** Whether a pictogram exists for the kind. */
const hwHasIcon = kind => !!HWI_DRAW[kind];

