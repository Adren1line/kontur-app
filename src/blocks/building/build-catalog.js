/**
 * blocks/building/build-catalog.js
 *
 * Catalogue for custom wall and lining types («Конструктор»): sheet boards, frame profiles, insulation, and the
 * project library of the user's own materials / boards / profiles / insulation (S.x.lib).
 *
 * A custom wall type is { kind: 'custom', name, layers: [...] }, layers from side A to side B:
 *   { k: 'board', b: boardId }                                  — one layer of sheathing
 *   { k: 'frame', p: profileId, step, fix, bstep, ins, insTh }  — frame (studs or furring) with insulation inside
 *   { k: 'ins', i: insId, th }                                  — insulation board / mat outside a frame
 *   { k: 'mat', m: materialName, th }                           — masonry, concrete, plaster, glue…
 *   { k: 'air', th, n }                                         — air gap / installation zone
 * Masses: boards kg/m², profiles kg/m, insulation and materials kg/m³. Values are typical catalogue data.
 */
import { S } from '../../core/document.js';
import { xInit } from '../../core/model-api.js';
import { SND_PLATE, SND_WALLS } from './sound-systems.js';
import { MATS, SHEETS } from './walls/wall-types.js';

/** Sheet boards: th mm, kg/m², sheet w × l mm, fire / moisture flags; screw — screw length for this board. */
const BOARDS = {
  gkl125: { n: 'ГКЛ 12,5', th: 12.5, kgm2: 8.5, w: 1200, l: 2500, col: '#d6d3cc', sheet: 'ГКЛ' },
  gkl95: { n: 'ГКЛ 9,5', th: 9.5, kgm2: 7, w: 1200, l: 2500, col: '#d6d3cc', sheet: 'ГКЛ' },
  gklv125: { n: 'ГКЛВ 12,5 (H2)', th: 12.5, kgm2: 9, w: 1200, l: 2500, col: '#b9d4b2', sheet: 'ГКЛВ', wet: true },
  gklo125: { n: 'ГКЛО 12,5 (DF)', th: 12.5, kgm2: 9.5, w: 1200, l: 2500, col: '#e2bcb7', sheet: 'ГКЛО', fire: true },
  gklvo125: {
    n: 'ГКЛВО 12,5 (DFH2)',
    th: 12.5,
    kgm2: 10,
    w: 1200,
    l: 2500,
    col: '#c8c0d8',
    sheet: 'ГКЛВО',
    fire: true,
    wet: true
  },
  gkl15: { n: 'ГКЛ 15', th: 15, kgm2: 11, w: 1200, l: 2500, col: '#d6d3cc', sheet: 'ГКЛ' },
  saph: {
    n: 'Кнауф Сапфир 12,5 (DFH2IR)',
    th: 12.5,
    kgm2: 12,
    w: 1200,
    l: 2500,
    col: '#b8c6dc',
    fire: true,
    wet: true
  },
  fireb: { n: 'Кнауф Файерборд 12,5 (GM-F)', th: 12.5, kgm2: 10.5, w: 1200, l: 2500, col: '#e8b8a8', fire: true },
  arch65: { n: 'ГКЛ арочный 6,5', th: 6.5, kgm2: 5.5, w: 1200, l: 2500, col: '#dedbd4' },
  gvl10: { n: 'ГВЛ 10', th: 10, kgm2: 12, w: 1200, l: 2500, col: '#e9e4da', fire: true },
  gvl125: { n: 'ГВЛ 12,5', th: 12.5, kgm2: 15, w: 1200, l: 2500, col: '#e9e4da', fire: true },
  gvlv125: { n: 'ГВЛВ 12,5', th: 12.5, kgm2: 15.5, w: 1200, l: 2500, col: '#dbe5d6', fire: true, wet: true },
  aqua: { n: 'Аквапанель Indoor 12,5', th: 12.5, kgm2: 15, w: 900, l: 1200, col: '#d5d6d2', wet: true, fire: true },
  csp12: { n: 'ЦСП 12', th: 12, kgm2: 16, w: 1250, l: 3200, col: '#c9c7c0', wet: true },
  csp16: { n: 'ЦСП 16', th: 16, kgm2: 21, w: 1250, l: 3200, col: '#c9c7c0', wet: true },
  sml10: {
    n: 'СМЛ (стекломагниевый лист) 10',
    th: 10,
    kgm2: 10,
    w: 1220,
    l: 2440,
    col: '#e3e1da',
    wet: true,
    fire: true
  },
  osb12: { n: 'ОСБ-3 12', th: 12, kgm2: 7.5, w: 1250, l: 2500, col: '#d2b07a' },
  osb15: { n: 'ОСБ-3 15', th: 15, kgm2: 9.5, w: 1250, l: 2500, col: '#d2b07a' },
  ply15: { n: 'Фанера ФСФ 15', th: 15, kgm2: 9.8, w: 1525, l: 1525, col: '#d8b98a' },
  ply18: { n: 'Фанера ФСФ 18', th: 18, kgm2: 11.7, w: 1525, l: 1525, col: '#d8b98a' },
  mdf16: { n: 'МДФ 16', th: 16, kgm2: 12, w: 1830, l: 2800, col: '#cfc6b8' },
  xps20: { n: 'Плита XPS под плитку 20 (армированная)', th: 20, kgm2: 3.5, w: 600, l: 1250, col: '#a9cbe0', wet: true },
  vag14: { n: 'Вагонка / рейка 14', th: 14, kgm2: 7, w: 96, l: 3000, col: '#c99a5b' }
};
/**
 * Frame profiles: depth (frame thickness), flange, kg/m; kind: stud (vertical studs + tracks), furring (ПП 60/27 on
 * brackets / clips), wood (timber studs). maxH — max height at step 600 with one board layer per side (single frame).
 */
const PROFS = {
  ps50: { n: 'ПС 50/50 + ПН 50/40 (0,6)', kind: 'stud', depth: 50, fl: 50, kgm: 0.67, track: 'ПН 50/40', maxH: 3000 },
  ps65: { n: 'ПС 65/50 + ПН 65/40 (0,6)', kind: 'stud', depth: 65, fl: 50, kgm: 0.74, track: 'ПН 65/40', maxH: 4000 },
  ps75: { n: 'ПС 75/50 + ПН 75/40 (0,6)', kind: 'stud', depth: 75, fl: 50, kgm: 0.8, track: 'ПН 75/40', maxH: 4500 },
  ps100: {
    n: 'ПС 100/50 + ПН 100/40 (0,6)',
    kind: 'stud',
    depth: 100,
    fl: 50,
    kgm: 0.94,
    track: 'ПН 100/40',
    maxH: 5000
  },
  ps125: {
    n: 'ПС 125/50 + ПН 125/40 (0,8)',
    kind: 'stud',
    depth: 125,
    fl: 50,
    kgm: 1.35,
    track: 'ПН 125/40',
    maxH: 6000
  },
  ps150: {
    n: 'ПС 150/50 + ПН 150/40 (0,8)',
    kind: 'stud',
    depth: 150,
    fl: 50,
    kgm: 1.5,
    track: 'ПН 150/40',
    maxH: 6500
  },
  ua75: { n: 'ПУ 75/40 (2 мм, усиленный)', kind: 'stud', depth: 75, fl: 40, kgm: 2.6, track: 'ПН 75/40', maxH: 6000 },
  ua100: {
    n: 'ПУ 100/40 (2 мм, усиленный)',
    kind: 'stud',
    depth: 100,
    fl: 40,
    kgm: 3.0,
    track: 'ПН 100/40',
    maxH: 7000
  },
  pp27: {
    n: 'ПП 60/27 + ПН 28/27 на прямых подвесах',
    kind: 'furring',
    depth: 27,
    fl: 60,
    kgm: 0.6,
    track: 'ПН 28/27',
    maxH: 99999
  },
  pp27c: {
    n: 'ПП 60/27 на виброподвесах (акустика)',
    kind: 'furring',
    depth: 27,
    fl: 60,
    kgm: 0.6,
    track: 'ПН 28/27',
    maxH: 99999,
    vib: true
  },
  wood45: { n: 'Брус 45×45 (обрешётка)', kind: 'wood', depth: 45, fl: 45, kgm: 1.0, track: 'брус 45×45', maxH: 99999 },
  wood50x100: {
    n: 'Брус 50×100 (каркас)',
    kind: 'wood',
    depth: 100,
    fl: 50,
    kgm: 2.5,
    track: 'брус 50×100',
    maxH: 3600
  },
  wood50x150: {
    n: 'Брус 50×150 (каркас)',
    kind: 'wood',
    depth: 150,
    fl: 50,
    kgm: 3.75,
    track: 'брус 50×150',
    maxH: 4500
  }
};
/** Brackets connecting a frame to the base wall (rigidity of linings and «наросты»). maxGap — max gap, mm. */
export const BRK = {
  none: { n: 'Нет (каркас стоит свободно)' },
  direct: { n: 'Подвес прямой П-образный', maxGap: 120, kg: 0.06, dowel: 2, screw: 4 },
  director: { n: 'Кронштейн-директор (Г-образный, регулируемый)', maxGap: 200, kg: 0.12, dowel: 2, screw: 2 },
  long: { n: 'Кронштейн удлинённый / из ПН (большой зазор)', maxGap: 400, kg: 0.25, dowel: 2, screw: 4 },
  vibro: { n: 'Виброподвес (акустический)', maxGap: 120, kg: 0.1, dowel: 1, screw: 2 }
};
/** Insulation: density kg/m³. */
const INSUL = {
  none: { n: 'Без утеплителя', rho: 0, col: null },
  mw37: { n: 'Минвата акустическая 37 кг/м³', rho: 37, col: '#e7d58f' },
  rw45: { n: 'Каменная вата 45 кг/м³ (Акустик Баттс)', rho: 45, col: '#d9c06a' },
  rw100: { n: 'Каменная вата 100 кг/м³ (огнезащита)', rho: 100, col: '#c9b060' },
  glass: { n: 'Стекловата 15 кг/м³', rho: 15, col: '#efe08f' },
  eps: { n: 'Пенополистирол ППС 25', rho: 25, col: '#f1f3f5' },
  xps: { n: 'XPS 35 кг/м³', rho: 35, col: '#a9cbe0' },
  cork: { n: 'Пробка 200 кг/м³', rho: 200, col: '#a77b4f' },
  // ТехноНИКОЛЬ (nav.tn.ru): ТЕХНОАКУСТИК 40 кг/м³, плита 1200×600; плотность ТЕХНОАКУСТИК ПРОФ в источнике не найдена (rho 0, MISSING-sn1.md)
  tnak: { n: 'ТЕХНОАКУСТИК (каменная вата, ТехноНИКОЛЬ)', rho: 40, col: '#d9c06a', pl: SND_PLATE },
  tnakp: { n: 'ТЕХНОАКУСТИК ПРОФ (каменная вата, ТехноНИКОЛЬ)', rho: 0, col: '#cdb05a', pl: SND_PLATE }
};
/** Density of the standard materials, kg/m³ (for the mass of a wall). */
const MAT_RHO = {
  'Газобетон D500': 600,
  'Кирпич керамический': 1800,
  'Кирпич силикатный': 1900,
  'ПГП Кнауф': 1250,
  'Керамзитобетонный блок': 1100,
  Железобетон: 2500,
  'Штукатурка гипсовая': 950,
  'Штукатурка цементная': 1800,
  Шпаклёвка: 1200,
  'Минеральная вата': 40,
  'Воздушный зазор': 0,
  'Кладка (обобщённо)': 1600,
  'Клей гипсовый (Перлфикс)': 900,
  'Клей плиточный': 1500
};
/** Classes for user materials. */
export const MAT_CLS = {
  block: 'Кладка / блок',
  brick: 'Кирпич',
  aer: 'Газобетон',
  conc: 'Бетон',
  pgp: 'ПГП',
  plas: 'Штукатурка / шпаклёвка',
  ins: 'Утеплитель',
  glue: 'Клей / раствор'
};

/* ---------- project library ---------- */
export function lib() {
  xInit();
  S.x.lib = S.x.lib || {};
  const L = S.x.lib;
  L.mats = L.mats || [];
  L.boards = L.boards || [];
  L.profs = L.profs || [];
  L.ins = L.ins || [];
  return L;
}
export const boardsAll = () => ({ ...BOARDS, ...Object.fromEntries(lib().boards.map(b => [b.id, b])) });
export const profsAll = () => ({ ...PROFS, ...Object.fromEntries(lib().profs.map(p => [p.id, p])) });
export const insAll = () => ({ ...INSUL, ...Object.fromEntries(lib().ins.map(i => [i.id, i])) });
export const matRho = m => {
  const u = lib().mats.find(x => x.n === m);
  return u ? +u.rho || 0 : (MAT_RHO[m] ?? 1600);
};
/** User materials and boards become known to the wall machinery (colours, classes, sheet names). */
export function registerLib() {
  const L = lib();
  for (const m of L.mats) MATS[m.n] = { cls: m.cls || 'block', col: m.col || '#c9c3b8' };
  if (!MATS['Клей гипсовый (Перлфикс)']) MATS['Клей гипсовый (Перлфикс)'] = { cls: 'air', col: '#e9e4d6' };
  if (!MATS['Клей плиточный']) MATS['Клей плиточный'] = { cls: 'plas', col: '#c9c6bf' };
  for (const [id, b] of Object.entries(boardsAll())) SHEETS['b:' + id] = { n: b.n, col: b.col || '#d6d3cc' };
}
/** Max height of a frame: catalogue value for step 600 and one board per side, corrected for step and boards. */
export function frameMaxH(p, step, boardsPerSide, frames) {
  if (!p || !(p.maxH < 99999)) return null;
  const k = Math.pow(600 / (step || 600), 0.33) * (1 + 0.12 * Math.max(0, boardsPerSide - 1)) * (frames > 1 ? 1.15 : 1);
  return Math.round((p.maxH * k) / 50) * 50;
}

/** Ready-made stacks for the constructor (templates). */
export const CTPL = {
  part1: {
    n: 'Перегородка: 1 слой с каждой стороны',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'ps75', step: 600, ins: 'mw37' },
      { k: 'board', b: 'gkl125' }
    ]
  },
  part2: {
    n: 'Перегородка: 2 слоя с каждой стороны',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'ps75', step: 600, ins: 'mw37' },
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'gkl125' }
    ]
  },
  wet: {
    n: 'Мокрая зона: аквапанель + ГКЛВ',
    layers: [
      { k: 'board', b: 'aqua' },
      { k: 'board', b: 'gklv125' },
      { k: 'frame', p: 'ps75', step: 400, ins: 'rw45' },
      { k: 'board', b: 'gklv125' },
      { k: 'board', b: 'gklv125' }
    ]
  },
  double: {
    n: 'Двойной каркас (звукоизоляция)',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'ps50', step: 600, ins: 'rw45' },
      { k: 'air', th: 10, n: 'Зазор между каркасами' },
      { k: 'frame', p: 'ps50', step: 600, ins: 'rw45' },
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'gkl125' }
    ]
  },
  linPP: {
    n: 'Облицовка на ПП 60/27 по газобетону',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'pp27', step: 600, bstep: 800, ins: 'none' },
      { k: 'air', th: 20, n: 'Зазор до стены' },
      { k: 'mat', m: 'Газобетон D500', th: 200 },
      { k: 'mat', m: 'Штукатурка гипсовая', th: 10 }
    ]
  },
  linFree: {
    n: 'Облицовка свободностоящая на ПС 50 (инсталляции)',
    layers: [
      { k: 'board', b: 'gklv125' },
      { k: 'board', b: 'gklv125' },
      { k: 'frame', p: 'ps50', step: 600, ins: 'none' },
      { k: 'air', th: 100, n: 'Зона коммуникаций' },
      { k: 'mat', m: 'Кирпич керамический', th: 120 },
      { k: 'mat', m: 'Штукатурка гипсовая', th: 15 }
    ]
  },
  buildout: {
    n: 'Нарост к наружной стене: ГКЛВ на ПС 50 с зазором, кронштейны-директоры',
    layers: [
      { k: 'board', b: 'gklv125' },
      { k: 'board', b: 'gklv125' },
      { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'director', bz: 1000, bn: 1 },
      { k: 'air', th: 100, n: 'Зазор до стены (коммуникации)' }
    ]
  },
  // the example of the owner (ws2): aerated concrete 200 + a plasterboard build-up of 200 mm on a frame, 400 in all
  gb200bu200: {
    n: 'Стена 400: газобетон 200 + нарост ГКЛ 200 на каркасе ПС 50',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'director', bz: 1000, bn: 1 },
      { k: 'air', th: 137.5, n: 'Зазор до основы' },
      { k: 'mat', m: 'Газобетон D500', th: 200 }
    ]
  },
  linGlue: {
    n: 'Облицовка ГКЛ на клей по кирпичу',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'mat', m: 'Клей гипсовый (Перлфикс)', th: 10 },
      { k: 'mat', m: 'Кирпич керамический', th: 250 },
      { k: 'mat', m: 'Штукатурка цементная', th: 20 }
    ]
  },
  acoustic: {
    n: 'Акустическая облицовка на виброподвесах',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'gkl125' },
      { k: 'frame', p: 'pp27c', step: 600, bstep: 600, ins: 'rw45', insTh: 50 },
      { k: 'air', th: 30, n: 'Зазор с минватой' },
      { k: 'mat', m: 'Железобетон', th: 200 }
    ]
  },
  wood: {
    n: 'Деревянный каркас + ОСБ + ГКЛ',
    layers: [
      { k: 'board', b: 'gkl125' },
      { k: 'board', b: 'osb12' },
      { k: 'frame', p: 'wood50x100', step: 600, ins: 'rw45' },
      { k: 'board', b: 'osb12' },
      { k: 'board', b: 'gkl125' }
    ]
  },
  block: {
    n: 'Кладка + штукатурка',
    layers: [
      { k: 'mat', m: 'Штукатурка гипсовая', th: 10 },
      { k: 'mat', m: 'Газобетон D500', th: 150 },
      { k: 'mat', m: 'Штукатурка гипсовая', th: 10 }
    ]
  }
};
/* Soundproofing wall systems of the manufacturer: templates of the constructor made from the data (sound-systems.js) */
for (const [id, v] of Object.entries(SND_WALLS)) CTPL[id] = { n: v.n, ac: id, layers: v.layers };
