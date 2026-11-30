import { svgT } from './furniture-drawings.js';

/**
 * blocks/furniture/asm-details
 *
 * Enlarged details of the fastening for the assembly steps («Узел А»): the confirmat and the minifix joint in section, the back
 * panel with nails, a shelf pin, a drawer runner, a hinge with its three adjustments, a handle, a leg and wall fixing, a
 * coupe track, a cap. Each detail is drawn in a 100 × 80 design box and scaled to the place on the sheet.
 */


const ADK = '#1d1d1d';
/** Hatched pattern of a section (once per sheet, repeated definitions are the same). */
const ASMD_HATCH = `<defs><pattern id="asmHatch" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2.2" stroke="#7a6a52" stroke-width="0.35"/></pattern></defs>`;
/** Rectangle of the detail drawing. */
const adR = (x, y, w, h, f = '#fff', sw = 0.45) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="${ADK}" stroke-width="${sw}"/>`;
/** Hatched rectangle — a section of a panel. */
const adSec = (x, y, w, h) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f1e6cf" stroke="${ADK}" stroke-width="0.5"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#asmHatch)"/>`;
/** Line of the detail drawing. */
const adLn = (x1, y1, x2, y2, w = 0.4, c = ADK, d = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ''}/>`;
/** Circle of the detail drawing. */
const adCi = (x, y, rr, f = '#fff', sw = 0.45) =>
  `<circle cx="${x}" cy="${y}" r="${rr}" fill="${f}" stroke="${ADK}" stroke-width="${sw}"/>`;
/** Text of the detail drawing (a little larger than the sheet default). */
const adTx = (x, y, t, sz = 3.2, a = 'start', e = '') => svgT(x, y, t, sz * 1.15, a, e);
/** Arrow from (x1, y1) to (x2, y2) in the accent colour. */
const adArr = (x1, y1, x2, y2, c = '#d0451b') => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (d, o) => `${(x2 - Math.cos(a + o) * d).toFixed(2)},${(y2 - Math.sin(a + o) * d).toFixed(2)}`;
  return adLn(x1, y1, x2, y2, 0.6, c) + `<polygon points="${x2},${y2} ${p(3.4, 0.4)} ${p(3.4, -0.4)}" fill="${c}"/>`;
};
/** Simple dimension line with a value above it. */
const adDm = (x1, y1, x2, y2, t) =>
  adLn(x1, y1, x2, y2, 0.3) + adTx((x1 + x2) / 2, (y1 + y2) / 2 - 1.2, t, 2.8, 'middle');

/** Drawers of the details by key: a function returns SVG in the 100 × 80 box; c = { t: panel thickness, hSize, handle }. */
const ASMD = {
  conf: c => {
    const t = c.t || 16;
    const s = 1.1;
    return (
      adSec(10, 10, t * s, 60) +
      adSec(10 + t * s, 38, 62, t * s) +
      adCi(10 + (t * s) / 2, 38, 0, '#fff') +
      // confirmat from the outer face of the side into the end of the shelf
      adR(4, 38 + (t * s) / 2 - 3.6, 4, 7.2, '#b9c1ca') +
      adR(8, 38 + (t * s) / 2 - 3.3, 10 + t * s + 24, 6.6, '#dfe4ea') +
      adLn(10, 38 + (t * s) / 2 - 5, 10 + t * s + 30, 38 + (t * s) / 2 - 5, 0.3, ADK, '1.6 1') +
      adDm(10, 70, 10 + t * s, 70, 'Ø7 насквозь').replace('Ø7 насквозь', '') +
      adTx(10, 76, `${t} мм`, 2.8) +
      adTx(60, 24, 'Конфирмат 7×50', 3.4, 'start', 'font-weight="600"') +
      adTx(60, 29, 'в пласти — Ø7 насквозь', 2.8) +
      adTx(60, 33.5, 'в торце — Ø5, глубина 37', 2.8) +
      adArr(58, 26, 36, 38 + (t * s) / 2 - 6) +
      adTx(60, 64, 'Расстояние от края и', 2.8) +
      adTx(60, 68, 'шаг — по карте присадки', 2.8)
    );
  },
  minifix: c => {
    const t = c.t || 16;
    return (
      adSec(8, 8, t, 64) +
      adSec(8 + t, 36, 70, t) +
      // bolt in the face of the side, into the edge hole of the shelf
      adR(8 + t - 11, 36 + t / 2 - 2.5, 11, 5, '#b9c1ca') +
      adR(8 + t, 36 + t / 2 - 4, 22, 8, '#dfe4ea') +
      adCi(8 + t + 24, 36 + t / 2, 4.4) +
      // cam in the face of the shelf
      adCi(8 + t + 24, 36 + t / 2, 7.5, 'none', 0.6) +
      adLn(8 + t + 24 - 5, 36 + t / 2, 8 + t + 24 + 5, 36 + t / 2, 1.2) +
      adArr(8 + t + 24 + 8, 36 + t / 2 - 8, 8 + t + 24 + 12, 36 + t / 2 + 2) +
      // dowel
      adR(8 + t, 36 + t + 1 - 1, 0.1, 0.1) +
      adTx(48, 14, 'Эксцентрик 15 + шток', 3.4, 'start', 'font-weight="600"') +
      adTx(48, 19, 'шток — Ø5 в пласть, Ø8 в торец', 2.8) +
      adTx(48, 23.5, 'эксцентрик — Ø15, гл. 13, 24 мм', 2.8) +
      adTx(48, 28, 'от пласти; затянуть на пол-оборота', 2.8) +
      adTx(40, 68, 'Шкант 8×30 — рядом, 32 мм от эксцентрика', 2.8)
    );
  },
  back: () => {
    let s = adR(8, 10, 84, 56, '#f4efe6', 0.6) + adR(12, 14, 76, 48, '#fff', 0.3);
    for (let x = 14; x <= 86; x += 9) s += adCi(x, 15.5, 0.8, ADK, 0.2) + adCi(x, 60.5, 0.8, ADK, 0.2);
    for (let y = 22; y <= 56; y += 9) s += adCi(13.5, y, 0.8, ADK, 0.2) + adCi(86.5, y, 0.8, ADK, 0.2);
    return (
      s +
      adDm(14, 70, 23, 70, '150') +
      adTx(30, 36, 'ХДФ 3 мм', 3.6, 'start', 'font-weight="600"') +
      adTx(30, 41, 'гвозди / саморезы, шаг 150 мм', 2.8) +
      adTx(30, 45.5, 'по всему периметру', 2.8)
    );
  },
  pins: () => {
    let s = adSec(10, 6, 14, 68);
    for (let y = 12; y < 72; y += 8) s += adCi(17, y, 0.9, '#fff', 0.25);
    s += adR(24, 34, 7, 3.6, '#dfe4ea') + adR(31, 30, 3, 7.5, '#b9c1ca') + adSec(24, 24, 60, 6);
    return (
      s +
      adDm(30, 12, 30, 20, '32').replace(/y="[^"]*"/, m => m) +
      adTx(40, 50, 'Полкодержатель Ø5', 3.4, 'start', 'font-weight="600"') +
      adTx(40, 55, 'отверстия по системе 32 мм,', 2.8) +
      adTx(40, 59.5, '37 мм от переднего края', 2.8) +
      adArr(40, 48, 31, 38)
    );
  },
  runner: () =>
    adSec(10, 8, 12, 64) +
    adR(22, 36, 3, 10, '#dfe4ea') +
    adR(25, 38, 4, 6, '#b9c1ca') +
    adSec(29, 12, 5, 56) +
    adR(34, 56, 40, 4, '#e9eef2') +
    adTx(40, 14, 'Направляющая ящика', 3.4, 'start', 'font-weight="600"') +
    adTx(40, 19, 'Ø5, 37 / 261 / 485 мм от', 2.8) +
    adTx(40, 23.5, 'переднего края; евровинт 6,3×16', 2.8) +
    adTx(40, 28, 'Ящик: нажать до щелчка', 2.8) +
    adArr(62, 44, 36, 58),
  hinge: c =>
    // plan section: the door at the front (bottom), the side panel with the mounting plate on its inner face, the cup in the door and the arm between
    adSec(10, 54, 80, 8) +
    adSec(10, 18, 8, 36) +
    adR(30, 54, 22, 5.5, '#dfe4ea') +
    adR(18, 30, 3, 14, '#e08a1e') +
    adR(21, 34, 21, 4, '#b9c1ca') +
    adR(38, 38, 6, 16, '#b9c1ca') +
    adR(12.5, 32, 5.5, 1.6, '#b9c1ca') +
    adR(12.5, 40.4, 5.5, 1.6, '#b9c1ca') +
    adTx(10, 9, 'Петля CLIP top + ответная планка', 3.4, 'start', 'font-weight="600"') +
    adTx(10, 14, 'число петель — по высоте фасада · 3 регулировки', 2.8) +
    adTx(52, 26, 'Планка: 2 евровинта 6,3×16,', 2.8) +
    adTx(52, 30.5, 'Ø5, 37 мм от переднего края,', 2.8) +
    adTx(52, 35, 'шаг 32 мм', 2.8) +
    adArr(51, 28, 22.5, 36) +
    adTx(56, 49, 'Чашка Ø35, гл. 13,', 2.8) +
    adTx(56, 53, '22,5 мм от кромки', 2.8) +
    adTx(10, 70, 'глубина · высота · сдвиг — винтами петли', 2.8),
  adjust: () => ASMD.hinge({}) + adTx(8, 74, 'зазор между фасадами 2–3 мм; проверить закрывание', 2.8),
  handle: c => {
    const m = c.hSize || 128;
    return (
      adR(14, 8, 40, 60, '#fff', 0.5) +
      adCi(26, 22, 1.6, '#fff', 0.4) +
      adCi(26, 54, 1.6, '#fff', 0.4) +
      adR(23, 18, 6, 40, 'none', 0.01) +
      adLn(26, 20, 26, 56, 0.2, ADK, '2 1') +
      adLn(14, 30, 54, 30, 0.01) +
      adDm(66, 22, 66, 54, `${m}`) +
      adLn(54, 22, 66, 22, 0.2) +
      adLn(54, 54, 66, 54, 0.2) +
      adTx(60, 10, 'Ручка', 3.4, 'start', 'font-weight="600"') +
      adTx(60, 14.5, `м/о ${m} мм`, 2.8) +
      adTx(60, 62, 'Винт М4×25', 2.8) +
      adTx(60, 66.5, 'через Ø5 в фасаде', 2.8) +
      adTx(14, 74, 'от края фасада 40 мм', 2.8)
    );
  },
  wall: () =>
    adSec(8, 8, 8, 64) +
    adSec(16, 8, 0.01, 0.01) +
    adR(20, 20, 50, 46, '#fff', 0.5) +
    adR(16, 30, 4, 12, '#dfe4ea', 0.3) +
    // angle
    `<path d="M20 22 L20 14 L32 14 L32 17 L24 17 L24 22Z" fill="#b9c1ca" stroke="${ADK}" stroke-width="0.4"/>` +
    adR(8, 14.2, 12, 2.4, '#e8d7b0', 0.3) +
    adCi(28, 15.5, 0.9, ADK, 0.1) +
    // leg
    adR(34, 66, 20, 3, '#444', 0.3) +
    adR(43, 60, 3, 6, '#dfe4ea', 0.3) +
    adArr(58, 62, 58, 70) +
    adTx(20, 76, 'Опора: выставить по уровню', 2.8) +
    adTx(36, 12, 'Уголок + дюбель', 3.2, 'start', 'font-weight="600"') +
    adTx(36, 16.5, 'к стене сверху корпуса', 2.8) +
    adTx(18, 4, 'стена', 2.8),
  coupe: () =>
    adR(10, 6, 80, 5, '#b9c1ca', 0.5) +
    adR(18, 11, 8, 5, '#dfe4ea', 0.4) +
    adR(42, 11, 8, 5, '#dfe4ea', 0.4) +
    adCi(22, 20, 3.8, '#444', 0.4) +
    adCi(46, 20, 3.8, '#444', 0.4) +
    adSec(16, 24, 12, 38) +
    adSec(40, 24, 12, 38) +
    adR(10, 66, 80, 5, '#b9c1ca', 0.5) +
    adTx(58, 26, 'Двери-купе в профиле', 3.2, 'start', 'font-weight="600"') +
    adTx(58, 31, 'сверху — несущая направляющая', 2.8) +
    adTx(58, 35.5, 'снизу — фиксирующая', 2.8) +
    adTx(58, 40, 'ролики регулируются винтом', 2.8),
  drawerbox: () =>
    adSec(14, 8, 6, 52) +
    adR(8, 54, 18, 5, '#b8c7d6', 0.5) +
    adSec(20, 44, 44, 7) +
    adR(64, 20, 5, 36, '#b8c7d6', 0.45) +
    adArr(40, 22, 40, 40) +
    adTx(10, 72, 'Дно — в паз боковины Blum,', 2.8) +
    adTx(10, 76.5, 'задняя стенка — в замки; щелчок', 2.8) +
    adTx(30, 14, 'Ящик Blum', 3.4, 'start', 'font-weight="600"') +
    adTx(30, 19, 'нажать дно сверху до щелчка', 2.8),
  worktop: () =>
    adSec(8, 44, 6, 26) +
    adSec(60, 44, 6, 26) +
    adSec(8, 38, 58, 6) +
    adSec(2, 28, 76, 10) +
    adLn(40, 38, 40, 48, 0.8) +
    adTx(8, 12, 'Столешница', 3.6, 'start', 'font-weight="600"') +
    adTx(8, 17, 'на царги и боковины, свес 20–30 мм;', 2.8) +
    adTx(8, 21.5, 'саморезы 4×25 снизу через царги', 2.8) +
    adTx(8, 26, 'стык и торцы — герметик', 2.8) +
    adArr(84, 6, 84, 26),
  legs: () =>
    adSec(8, 20, 70, 6) +
    adSec(8, 26, 4, 22) +
    adSec(74, 26, 4, 22) +
    adR(14, 28, 14, 3, '#b8c7d6', 0.4) +
    adR(19, 31, 4, 24, '#dfe4ea', 0.4) +
    adR(10, 55, 22, 4, '#444', 0.4) +
    adArr(40, 40, 40, 58) +
    adTx(8, 10, 'Опора 100–150 мм', 3.6, 'start', 'font-weight="600"') +
    adTx(8, 15, 'по уровню; по 4 на модуль, от 900 мм — 6', 2.8) +
    adTx(8, 70, 'Проверить горизонталь уровнем в двух направлениях', 2.8),
  plinth: () =>
    adSec(8, 20, 70, 6) +
    adR(20, 28, 14, 3, '#b8c7d6', 0.4) +
    adR(25, 31, 4, 24, '#dfe4ea', 0.4) +
    adR(16, 55, 22, 4, '#444', 0.4) +
    adSec(46, 28, 3, 31) +
    adR(40, 36, 8, 12, '#c9d3dd', 0.4) +
    adArr(60, 44, 49, 44) +
    adTx(8, 10, 'Цоколь на клипсах', 3.6, 'start', 'font-weight="600"') +
    adTx(8, 15, 'клипса защёлкивается на опору', 2.8) +
    adTx(8, 70, 'зазор цоколя от пола 2–3 мм', 2.8),
  equip: () =>
    adSec(8, 36, 84, 8) +
    adR(30, 36, 40, 8, '#fff', 0.01) +
    adR(26, 30, 48, 6, '#dfe4ea', 0.45) +
    adR(32, 36, 36, 28, '#eef2f5', 0.5) +
    adTx(8, 12, 'Врезная техника', 3.6, 'start', 'font-weight="600"') +
    adTx(8, 17, 'вырез по шаблону изготовителя,', 2.8) +
    adTx(8, 21.5, 'торцы выреза — герметик', 2.8) +
    adArr(50, 22, 50, 32),
  caps: () =>
    adR(10, 36, 50, 14, '#f1e6cf', 0.5) +
    adCi(26, 43, 5, '#b9c1ca', 0.4) +
    adCi(26, 43, 2.6, '#fff', 0.3) +
    adCi(58, 20, 5.4, '#efe6d2', 0.5) +
    adArr(54, 24, 32, 38) +
    adTx(10, 20, 'Заглушки', 3.4, 'start', 'font-weight="600"') +
    adTx(10, 25, 'надавить до фиксации заподлицо', 2.8)
};
/**
 * Detail of the fastening for the key at (x, y, w, h) of the sheet: a frame, the title «Узел …» and the drawing scaled to the box.
 * c = { t, hSize, hingeN }; returns '' for an unknown key.
 */
export function asmDetail(key, x, y, w, h, c = {}, label = 'А') {
  const f = ASMD[key];
  if (!f) return '';
  const k = Math.min(w / 100, (h - 8) / 80);
  const dx = x + (w - 100 * k) / 2,
    dy = y + 8;
  return (
    ASMD_HATCH +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#000" stroke-width="0.35" rx="1"/>` +
    svgT(x + 3, y + 5.2, `Узел ${label}`, 3.8, 'start', 'font-weight="600"') +
    `<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${k.toFixed(4)})">${f(c)}</g>`
  );
}
/** Whether a detail exists for the key. */
const asmHasDetail = key => !!ASMD[key];

