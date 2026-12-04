/**
 * blocks/plumbing/sanitary-lib
 *
 * Sanitary model library: GROHE/TECE installations, WC pans, catalogue editor.
 */
import { migrate } from '../../app/migrate.js';
import { bus } from '../../core/bus.js';
import { S } from '../../core/document.js';
import { $, D2R } from '../../core/env.js';
import { add, dist, dot, fmt, mul, segPt, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import {
  ringAt,
  ringScale,
  sanCap,
  sanLoft,
  sanPipe,
  sanRingSolid,
  sanShade,
  sanStrip,
  seRing
} from '../../core/loft.js';
import { angleId, profileAngle, profileExtrude, profileId, profileInfo, profileSpecRows } from '../../core/profile.js';
import { query } from '../../core/query.js';
import { updateProps } from '../../ui/properties.js';
import { byId, computeType, floorAt, isFramedType, rectSub, typeOf, wallInfo } from '../building/index.js';
import { libModel, libModelInfo, libModelPut } from '../catalog/index.js';
import { selEnts } from '../commands/index.js';
import { faceFinishAt } from '../finishes/index.js';
import { saveFile } from '../io/index.js';
import { esc, getPath, hexOk, log, openWindow, setPathX } from '../uikit/index.js';
import { sync3D } from '../view3d/index.js';
import { CER, CHR, FIXK } from './fixtures.js';
import { MIX_NOTE, SHS_NOTE } from './mixers.js';
import { PSYS } from './pipes.js';
import { dualButton, gofra } from './plumb-parts.js';

/* sanitary model library: GROHE / TECE installations, Roca WC pans
   Frame follows the pan: drain/flush axes and studs come from the pan
   model and the chosen rim height; inlet side and bend direction come
   from what the installation model allows. */
const SAN_NOTE =
  'Габариты — по данным производителей. Монтажные отметки (оси выпуска и смыва, шпильки, клавиша) — типовые по EN 33 и чертежам; сверяйте с паспортом конкретной модели.';
const SAN_SIDES = { left: 'слева', right: 'справа', back: 'сзади (из стены)', top: 'сверху' };
export const SAN_CATS = { inst: 'Инсталляции', wcw: 'Унитазы подвесные', wcf: 'Унитазы напольные (компакт)' };
export const SANLIB0 = [
  {
    id: 'grohe-38340001',
    cat: 'inst',
    look: 'grohe',
    brand: 'GROHE',
    series: 'Rapid SL',
    art: '38340001',
    name: 'GROHE Rapid SL для WC, 1,13 м',
    model: 'grohe-rapid-sl-113',
    H: 1130,
    W: 500,
    D: 140,
    legs: 200,
    frameCol: '#1f3f8a',
    bendCol: '#2a2d31',
    cistCol: '#eef0f2',
    cist: { w: 380, d: 95, top: 1080, bot: 560, kind: 'GD 2, 6–9 л' },
    flush: '6 / 3 л (заводская), 4,5 л — адаптер 42333000',
    drainZ: 230.5,
    flushZ: 366,
    boltZ: 326.3,
    bendY: 108.3,
    bolts: [180, 230],
    inlet: {
      sides: ['left', 'right', 'back'],
      z: 1040,
      valve: 'угловой вентиль ½″ встроен, быстроразъёмное подключение шланга'
    },
    plate: {
      w: 156,
      h: 197,
      z: 1000,
      style: 'grohe',
      model: 'grohe-plaque-wc-2',
      name: 'GROHE Skate Cosmopolitan 38732000'
    },
    plateIncl: false,
    feats: [
      'Пневматический клапан: двойной смыв, старт-стоп или одинарный',
      'Отвод PVC Ø90 поворотный на 90°, выход Ø100/110',
      'Подвод воды слева, справа или сзади — вентиль встроен в бачок',
      'Шумоизоляция по DIN 4109 (гр. I), бачок изолирован от конденсата',
      'Стойки регулируются 0–200 мм, настенные кронштейны в комплекте',
      'Шпильки M12 с шагом 180/230 мм',
      'Маленькие клавиши — только с ревизионной шахтой 40 911 000'
    ]
  },
  {
    id: 'grohe-rapid-sl-082',
    cat: 'inst',
    look: 'grohe',
    brand: 'GROHE',
    series: 'Rapid SL',
    art: '',
    name: 'GROHE Rapid SL для WC, 0,82 м (под окно)',
    H: 820,
    W: 500,
    D: 140,
    legs: 200,
    frameCol: '#1f3f8a',
    bendCol: '#2a2d31',
    cistCol: '#eef0f2',
    cist: { w: 460, d: 95, top: 790, bot: 540, kind: 'GD 2, 6–9 л (низкий)' },
    flush: '6 / 3 л',
    drainZ: 220,
    flushZ: 320,
    bolts: [180, 230],
    inlet: { sides: ['left', 'right', 'back'], z: 760, valve: 'угловой вентиль ½″ встроен' },
    plate: {
      w: 156,
      h: 197,
      z: 690,
      style: 'grohe',
      model: 'grohe-plaque-wc-2',
      name: 'GROHE Skate Cosmopolitan 38732000'
    },
    plateIncl: false,
    feats: [
      'Пониженная рама — под окном, под скатом, у низкой перегородки',
      'Тот же клапан, отвод и подключения, что у версии 1,13 м',
      'Артикул уточните у поставщика (у серии несколько вариантов 0,82 м)'
    ]
  },
  {
    id: 'tece-9300000',
    cat: 'inst',
    look: 'tece',
    brand: 'TECE',
    series: 'TECEprofil',
    art: '9300000',
    name: 'TECEprofil модуль для WC с бачком Uni, 1120 мм',
    model: 'tece-9300000',
    H: 1120,
    W: 500,
    D: 144,
    legs: 200,
    frameCol: '#8d949c',
    bendCol: '#2a2d31',
    cistCol: '#e7ecf2',
    cist: { w: 466, d: 136, top: 1063, bot: 689, kind: 'Uni-бачок 10 л' },
    flush: '6 л (переключается на 4,5 / 7,5 / 9 л), частичный 3 л',
    drainZ: 210,
    flushZ: 357,
    boltZ: 316,
    bendY: 114,
    bolts: [180, 230],
    inlet: { sides: ['left', 'right'], z: 1020, valve: 'наружная резьба R ½″ сбоку, под быстроразъёмные адаптеры' },
    plate: { w: 220, h: 150, z: 1000, style: 'tece', name: 'TECEloop / TECEnow 220×150' },
    plateIncl: false,
    feats: [
      'Модель производителя TECE (3D): рама, бачок Uni, подвод воды, отвод, шпильки M12',
      'Ножки регулируются 0–200 мм: стоят на верху стяжки (без стяжки — на плите), рама поднимается отдельно',
      'Выпуск Ø90 к унитазу; в стояк Ø110 — вниз или отводом влево / вправо',
      'Подвод воды R ½″ слева или справа',
      'Шпильки M12 с шагом 180 или 230 мм'
    ]
  },
  {
    id: 'tece-9300001',
    cat: 'inst',
    look: 'tece',
    brand: 'TECE',
    series: 'TECEprofil',
    art: '9300001',
    name: 'TECEprofil модуль для WC с бачком Uni, 820 мм (под окно)',
    model: 'tece-9300001',
    H: 820,
    W: 500,
    D: 144,
    legs: 200,
    frameCol: '#8d949c',
    bendCol: '#2a2d31',
    cistCol: '#e7ecf2',
    cist: { w: 466, d: 136, top: 770, bot: 440, kind: 'Uni-бачок, низкий' },
    flush: '6 л (переключается на 4,5 / 7,5 / 9 л), частичный 3 л',
    drainZ: 210,
    flushZ: 357,
    boltZ: 316,
    bendY: 114,
    bolts: [180, 230],
    inlet: { sides: ['left', 'right'], z: 768, valve: 'наружная резьба R ½″ сбоку, под быстроразъёмные адаптеры' },
    plate: { w: 220, h: 150, z: 700, style: 'tece', name: 'TECEloop / TECEnow 220×150' },
    plateIncl: false,
    feats: [
      'Модель производителя TECE (3D): рама высотой 820 мм, бачок Uni, подвод воды, отвод, шпильки M12',
      'Пониженная рама — под окном, под скатом, у низкой перегородки',
      'Ножки регулируются 0–200 мм',
      'Подвод воды R ½″ слева или справа'
    ]
  },
  {
    id: 'tece-9300079',
    cat: 'inst',
    look: 'tece',
    brand: 'TECE',
    series: 'TECEprofil',
    art: '9300079',
    name: 'TECEprofil модуль для унитазов-биде (универсальное подключение), 1120 мм',
    model: 'tece-9300079',
    H: 1120,
    W: 500,
    D: 144,
    legs: 200,
    frameCol: '#8d949c',
    bendCol: '#2a2d31',
    cistCol: '#e7ecf2',
    cist: { w: 466, d: 136, top: 1063, bot: 931, kind: 'бачок скрытого монтажа, универсальное подключение' },
    flush: '6 л (переключается на 4,5 / 7,5 / 9 л), частичный 3 л',
    drainZ: 210,
    flushZ: 357,
    boltZ: 316,
    bendY: 114,
    bolts: [180, 230],
    inlet: { sides: ['left', 'right'], z: 1020, valve: 'наружная резьба R ½″ сбоку' },
    plate: { w: 220, h: 150, z: 1000, style: 'tece', name: 'TECEloop / TECEnow 220×150' },
    plateIncl: false,
    feats: [
      'Модель производителя TECE (3D): рама, бачок, универсальное подключение для унитазов-биде',
      'Подвод воды R ½″ слева или справа',
      'Ножки регулируются 0–200 мм'
    ]
  },
  {
    id: 'tece-9300040',
    cat: 'inst',
    look: 'tece',
    brand: 'TECE',
    series: 'TECEbox',
    art: '9300040',
    name: 'TECEbox модуль для WC с бачком, глубина 8 см, высота 1200 мм',
    model: 'tece-9300040',
    H: 1200,
    W: 645,
    D: 102,
    legs: 0,
    frameCol: '#8d949c',
    bendCol: '#2a2d31',
    cistCol: '#e7ecf2',
    cist: { w: 466, d: 136, top: 1100, bot: 630, kind: 'бачок TECEbox' },
    flush: '6 л (переключается на 4,5 / 7,5 / 9 л), частичный 3 л',
    drainZ: 210,
    flushZ: 357,
    boltZ: 316,
    bendY: 114,
    bolts: [180, 230],
    inlet: { sides: ['top'], z: 1113, valve: 'подвод сверху, наружная резьба R ½″' },
    plate: { w: 220, h: 150, z: 1010, style: 'tece', name: 'TECEloop / TECEnow 220×150' },
    plateIncl: false,
    feats: [
      'Модель производителя TECE (3D): короб глубиной 8 см для встраивания в стену',
      'Подвод воды сверху',
      'Шпильки M12'
    ]
  },
  {
    id: 'roca-meridian-w',
    cat: 'wcw',
    brand: 'Roca',
    series: 'Meridian',
    art: 'A346247000',
    name: 'Roca Meridian подвесной (округлый)',
    L: 560,
    W: 360,
    bodyH: 355,
    shape: 'round',
    n: 2.2,
    outDz: -180,
    flushDz: -80,
    boltDz: -100,
    bolt: 180,
    outD: 90,
    inD: 55,
    feats: [
      'Округлая чаша, вылет 560 мм',
      'Выпуск под патрубок Ø90 (переход на Ø110), смыв Ø55',
      'Есть безободковая версия A34H240000'
    ]
  },
  {
    id: 'roca-gap-w',
    cat: 'wcw',
    brand: 'Roca',
    series: 'The Gap',
    art: 'A346477000',
    name: 'Roca The Gap подвесной (квадратный)',
    L: 540,
    W: 350,
    bodyH: 350,
    shape: 'square',
    n: 4,
    outDz: -180,
    flushDz: -80,
    boltDz: -100,
    bolt: 180,
    outD: 90,
    inD: 55,
    feats: ['Квадратная форма, компактный вылет 540 мм', 'Смыв 4,5 / 3 л', 'Есть безободковая версия A34647L000']
  },
  {
    id: 'roca-meridian-cc',
    cat: 'wcf',
    brand: 'Roca',
    series: 'Meridian',
    art: 'A34224L000',
    name: 'Roca Meridian компакт пристенный Rimless (округлый)',
    L: 600,
    W: 370,
    H: 790,
    rim: 400,
    shape: 'round',
    n: 2.2,
    tank: { w: 360, d: 170 },
    outlet: 'dual',
    hOutZ: 180,
    vOutY: 180,
    inZ: 150,
    feats: [
      'Безободковый (Rimless), пристенный — корпус закрыт до стены',
      'Универсальный выпуск: горизонтальный или в пол, отвод в комплекте',
      'Масса 28 кг, крепёж к полу в комплекте'
    ]
  },
  {
    id: 'roca-gap-cc',
    cat: 'wcf',
    brand: 'Roca',
    series: 'The Gap',
    art: 'A342737000',
    name: 'Roca The Gap компакт пристенный Rimless (квадратный)',
    L: 600,
    W: 365,
    H: 790,
    rim: 400,
    shape: 'square',
    n: 4,
    tank: { w: 355, d: 165 },
    outlet: 'dual',
    hOutZ: 180,
    vOutY: 180,
    inZ: 150,
    feats: [
      'Квадратная форма, безободковый, пристенный',
      'Универсальный выпуск: горизонтальный или в пол',
      'Версия без выреза под отсечной кран'
    ]
  }
];
/** Default model of each catalogue category; tece — the default installation of the TECE brand (the model of the library). */
export const SANDEF = { inst: 'grohe-38340001', wcw: 'roca-meridian-w', wcf: 'roca-meridian-cc', tece: 'tece-9300000' };
const SANLS = 'kontur.sanlib';
function sanUser() {
  if (!S.x.sanlib) S.x.sanlib = [];
  return S.x.sanlib;
}
function sanLS() {
  try {
    return JSON.parse(localStorage.getItem(SANLS) || '[]') || [];
  } catch (e) {
    return [];
  }
}
function sanWriteLS(list) {
  try {
    localStorage.setItem(SANLS, JSON.stringify(list));
  } catch (e) {}
}
export function sanAll(cat) {
  const m = new Map();
  for (const x of SANLIB0) m.set(x.id, x);
  for (const x of sanLS()) m.set(x.id, { ...x, user: true });
  for (const x of sanUser()) m.set(x.id, { ...x, user: true });
  return [...m.values()].filter(x => !cat || x.cat === cat);
}
function sanFill(m) {
  if (!m) return m;
  const t = SANLIB0.find(x => x.cat === m.cat);
  if (!t) return m;
  const o = { ...JSON.parse(JSON.stringify(t)), ...m };
  for (const k of ['cist', 'inlet', 'plate', 'tank']) if (t[k]) o[k] = { ...t[k], ...(m[k] || {}) };
  // what belongs to the file of one maker's model is not inherited from the template: a record without its own model is drawn by the generator
  for (const k of ['model', 'boltZ', 'bendY']) if (!(k in m)) delete o[k];
  if (o.plate && !(m.plate && m.plate.model)) delete o.plate.model;
  if (!Array.isArray(o.bolts))
    o.bolts = String(o.bolts || '180')
      .split(/[,; ]+/)
      .map(Number)
      .filter(x => x > 0);
  if (!Array.isArray(o.feats))
    o.feats = String(o.feats || '')
      .split('\n')
      .filter(Boolean);
  if (o.inlet && !Array.isArray(o.inlet.sides))
    o.inlet.sides = String(o.inlet.sides)
      .split(/[,; ]+/)
      .filter(s => SAN_SIDES[s]);
  if (o.inlet && !o.inlet.sides.length) o.inlet.sides = ['left'];
  return o;
}
/**
 * The installation records that left the catalog (TECE modules that the program drew itself, without a file of the maker) and the loaded record that stands in for each (the same purpose and height 1120 mm).
 * Older projects keep the old id in the element; it is replaced when the project is opened (see the step below) and by sanM.
 */
export const SAN_RETIRED = { 'tece-9300302': 'tece-9300000', 'tece-9400400': 'tece-9300000' };
export function sanM(id, cat) {
  if (cat === 'inst' && SAN_RETIRED[id]) id = SAN_RETIRED[id];
  const l = sanAll(cat);
  return sanFill(l.find(x => x.id === id) || l.find(x => x.id === SANDEF[cat]) || l[0]);
}
// a project with a retired TECE installation: the element gets the loaded record (cfg.inst) and remembers the old id (cfg.migFrom — the remark of the check «fix-migrated»)
migrate.step(() => {
  for (const e of S.ents)
    if (e.type === 'fix' && e.kind === 'wcinst' && e.cfg && SAN_RETIRED[e.cfg.inst]) {
      e.cfg.migFrom = e.cfg.inst;
      e.cfg.inst = SAN_RETIRED[e.cfg.inst];
    }
}, 56);
function sanStore(m) {
  const u = sanUser();
  const i = u.findIndex(x => x.id === m.id);
  const c = { ...m };
  delete c.user;
  if (i >= 0) u[i] = c;
  else u.push(c);
  const ls = sanLS().filter(x => x.id !== m.id);
  ls.push(c);
  sanWriteLS(ls);
}
function sanDelete(id) {
  const u = sanUser();
  const i = u.findIndex(x => x.id === id);
  if (i >= 0) u.splice(i, 1);
  sanWriteLS(sanLS().filter(x => x.id !== id));
}
const SAN_SEAT = '#fbfbfb',
  SAN_WATER = '#bfe0ee';

/* opening of the bowl and seat/lid for both wall-hung and floor pans; yb — back line, yEnd — front */
function sanBowlTop(mb, O, P, yHinge, yEnd, rim, n, lid, openDeg) {
  const N = O.length,
    W = P.W;
  const iCy = (yHinge + 35 + yEnd - 32) / 2,
    iB = (yEnd - 32 - yHinge - 35) / 2;
  const I = seRing(0, iCy, W / 2 - 32, iB, n, 3, rim, N);
  mb.tag(mb.__t);
  sanStrip(mb, ringAt(O, rim), I, CER);
  // cavity down to the trap, then water
  const cyT = yHinge + (yEnd - yHinge) * 0.42;
  const cav = [
    I,
    ringScale(I, 0, iCy, 0.9, 0.9, rim - 45).map(p => [p[0], p[1] - (iCy - cyT) * 0.1, p[2]]),
    ringScale(I, 0, iCy, 0.66, 0.7, rim - 110).map(p => [p[0], p[1] - (iCy - cyT) * 0.45, p[2]]),
    ringScale(I, 0, iCy, 0.42, 0.5, rim - 165).map(p => [p[0], p[1] - (iCy - cyT) * 0.8, p[2]])
  ];
  sanLoft(mb, cav, '#eceef1', false, false);
  mb.tag('Вода в чаше');
  sanCap(mb, cav[cav.length - 1], SAN_WATER, 0.9);
  // seat
  const zs = rim + 2,
    sCy = (yHinge + yEnd + 6) / 2,
    sb = (yEnd + 6 - yHinge) / 2;
  const so = seRing(0, sCy, W / 2 + 2, sb, n, 4, 0, N),
    si = seRing(0, (yHinge + 55 + yEnd - 40) / 2, W / 2 - 45, (yEnd - 40 - yHinge - 55) / 2, n, 3, 0, N);
  mb.tag('Сиденье soft-close');
  sanRingSolid(mb, so, si, zs, 18, SAN_SEAT);
  mb.tag('Крышка');
  const L1 = seRing(0, sCy, W / 2, sb - 2, n, 4, 0, N);
  const zl = zs + 20,
    yh = yHinge,
    zh = zs + 30,
    a = lid === 'open' ? (openDeg || 92) * D2R : 0;
  const rot = p => {
    if (!a) return p;
    const dy = p[1] - yh,
      dz = p[2] - zh;
    return [p[0], yh + dy * Math.cos(a) - dz * Math.sin(a), zh + dy * Math.sin(a) + dz * Math.cos(a)];
  };
  sanLoft(mb, [ringAt(L1, zl).map(rot), ringAt(L1, zl + 16).map(rot)], SAN_SEAT, true, true);
  mb.tag('Петли сиденья');
  for (const s of [-1, 1]) mb.box(s * 70 - 16, yh - 14, zs, s * 70 + 16, yh + 14, zs + 26, CHR);
}

/* ---- wall-hung pan ---- */
function buildWallPan(mb, P, y0, rim, lid) {
  const N = 48,
    L = P.L,
    W = P.W,
    n = P.n || (P.shape === 'square' ? 4 : 2.2);
  const base = seRing(0, y0 + L / 2, W / 2, L / 2, n, 8, 0, N);
  const R = (t, a, b) => base.map(([x, y]) => [x * a, y0 + (y - y0) * b, rim - t]);
  const prof =
    P.shape === 'square'
      ? [
          [0, 1, 1],
          [14, 1, 1],
          [110, 0.99, 0.99],
          [210, 0.95, 0.95],
          [290, 0.87, 0.88],
          [P.bodyH, 0.78, 0.8]
        ]
      : [
          [0, 1, 1],
          [14, 1, 1],
          [90, 0.98, 0.985],
          [180, 0.92, 0.94],
          [260, 0.8, 0.85],
          [320, 0.64, 0.72],
          [P.bodyH, 0.52, 0.62]
        ];
  mb.smooth(true);
  mb.tag('Унитаз подвесной');
  mb.__t = 'Унитаз подвесной';
  sanLoft(
    mb,
    prof.map(([t, a, b]) => R(t, a, b)),
    CER,
    false,
    true
  );
  sanBowlTop(mb, R(0, 1, 1), P, y0 + 40, y0 + L, rim, n, lid);
  mb.smooth(false);
  mb.tag('Крепёж унитаза (колпачки)');
  const zb = rim + P.boltDz,
    hw = (W / 2) * 0.9;
  for (const s of [-1, 1]) mb.tube([s * (hw - 10), y0 + 70, zb], [s * (hw + 6), y0 + 70, zb], 13, CHR, 12);
}

/* ---- installation frame (local: y from wall face, z from finished floor) ---- */
export function instOf(e) {
  return sanM((e.cfg || {}).inst, 'inst');
}
export function panOf(e) {
  const c = e.cfg || {};
  const id = c.pan !== undefined ? c.pan : c.bowl === false ? '' : SANDEF.wcw;
  return id ? sanM(id, 'wcw') : null;
}
// finish build-up on a wall face, мм (tile = плитка ~8–9 + клей ~3–4). Future panels/claddings pass their own f.th.
const FIN_TH = { paint: 1, wallpaper: 1, tile: 12, plaster: 5, none: 0 };
export function finTh(f) {
  if (!f) return 0;
  if (isFinite(+f.th) && f.th !== '') return +f.th;
  return FIN_TH[f.k] ?? 0;
}
// thickness of the layers between a face of a framed wall and its cavity
function faceSheetsTh(w, side) {
  const t = typeOf(w),
    ct = computeType(t);
  let y = w.th / 2;
  const sec = ct.layers.map(l => {
    const r = { ...l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const cav = sec.filter(l => l.frame);
  if (!cav.length) return null;
  return side > 0 ? w.th / 2 - cav[0].y1 : cav[cav.length - 1].y0 + w.th / 2;
}
/** Are there boards between the frame and the face of the wall on this side? (no — a lining against a base wall) */
function backBoards(w, side) {
  const ct = computeType(typeOf(w));
  const L = ct.layers;
  const fi = L.findIndex(l => l.frame),
    li = L.length - 1 - [...L].reverse().findIndex(l => l.frame);
  if (fi < 0) return true;
  return (side > 0 ? L.slice(0, fi) : L.slice(li + 1)).some(l => l.cls === 'gkl');
}
function instHost(e) {
  const h = e.host != null ? byId(e.host) : null;
  return h && h.type === 'wall' ? h : null;
}
/** Thickness (mm) of the finish of the host wall in front of a wall item at the height zz (tiles, panels, paint: the finished surface over the structural face); 0 without a host. */
export function wallFinishAt(e, zz) {
  const host = instHost(e);
  if (!host) return 0;
  const wi = wallInfo(host),
    side = dot(sub(e.p, host.a), wi.n) >= 0 ? 1 : -1;
  return faceFinishAt(host, side, dot(sub(e.p, host.a), wi.u), zz).th;
}
/**
 * The finish zone (a drawn layer of the wall: tile, panels, paint) that stands in front of a wall item e at the height zz and the shift dx along the wall (mm, from the item); null when the face is
 * bare there or the finish is only the thickness of the face (fa / fb) without a drawn layer, and without a host.
 */
export function wallFinishZoneAt(e, zz, dx = 0) {
  const host = instHost(e);
  if (!host) return null;
  const wi = wallInfo(host),
    side = dot(sub(e.p, host.a), wi.n) >= 0 ? 1 : -1;
  return faceFinishAt(host, side, dot(sub(e.p, host.a), wi.u) + dx, zz).zone;
}
/**
 * The colour of the finished face of the host wall in front of a wall item e (the finish of its side: the paint, the plaster; '' without a host or a finish colour).
 */
export function wallFaceCol(e) {
  const host = instHost(e);
  if (!host) return '';
  const wi = wallInfo(host),
    f = dot(sub(e.p, host.a), wi.n) >= 0 ? host.fa : host.fb;
  return f && f.k !== 'none' && hexOk(f.col) ? f.col : '';
}
export function instGeo(e) {
  const M = instOf(e),
    P = panOf(e),
    c = e.cfg || {};
  const host = instHost(e);
  let side = 1;
  if (host) {
    const wi = wallInfo(host);
    side = dot(sub(e.p, host.a), wi.n) >= 0 ? 1 : -1;
  }
  const isK = !!(host && isFramedType(typeOf(host)));
  // 'auto' (the default of a new installation): inside the frame of a framed wall, otherwise a box against a solid wall, with no remark
  const want = c.mount || 'wall';
  const mode = (want === 'in' || want === 'auto') && isK ? 'in' : 'wall';
  const wantIn = want === 'in';
  const ft =
    c.finTh !== '' && c.finTh != null && isFinite(+c.finTh)
      ? +c.finTh
      : host
        ? faceFinishAt(host, side, dot(sub(e.p, host.a), wallInfo(host).u), M.plate.z).th
        : 0;
  let fb,
    yF,
    y0,
    faceTh = 0,
    clad = 0,
    cavity = 0;
  if (mode === 'in') {
    faceTh = faceSheetsTh(host, side) || 25;
    // a lining («нарост») has no boards on the back: the cavity goes through the gap up to the base wall
    cavity = host.th - faceTh - (backBoards(host, -side) ? faceSheetsTh(host, -side) || 25 : 0);
    yF = -faceTh;
    fb = yF - M.D;
    y0 = ft;
  } else {
    clad = +c.clad >= 0 ? +c.clad : 25;
    fb = 10;
    yF = fb + M.D;
    y0 = yF + clad + ft;
  }
  const rim = +c.seat || 400;
  const drainZ = P ? rim + P.outDz : M.drainZ + rim - 400;
  // a library model fixes the heights of its flush pipe and studs relative to its drain; the pan follows the model
  const flushZ = M.model ? drainZ + M.flushZ - M.drainZ : P ? rim + P.flushDz : M.flushZ + rim - 400,
    boltZ = M.model ? drainZ + M.boltZ - M.drainZ : P ? rim + P.boltDz : M.drainZ + 80 + rim - 400,
    bolt = P ? P.bolt : M.bolts[0];
  const inS = M.inlet.sides.includes(c.inSide) ? c.inSide : M.inlet.sides[0];
  const yc = yF - M.cist.d / 2 - 5;
  const sx = inS === 'right' ? 1 : -1;
  const vx = sx * (M.cist.w / 2 - 45);
  const g = {
    M,
    P,
    c,
    host,
    side: inS,
    wside: side,
    mode,
    wantIn,
    isK,
    ft,
    faceTh,
    clad,
    cavity,
    fb,
    yF,
    y0,
    rim,
    drainZ,
    flushZ,
    boltZ,
    bolt,
    yc,
    yB: M.bendY ? yF - M.bendY : fb + 45,
    vx,
    dd: c.drainDir || 'left',
    toFinish: y0 - yF
  };
  g.model = M.model || '';
  g.plate = M.plate;
  // what the feet stand on: the top of the screed at the place of the item (the top of the slab when the floor has no screed)
  g.base = 0;
  g.baseKind = 'плиты';
  try {
    const F = floorAt(e.p);
    g.base = F.base - (e.z || 0);
    g.baseKind = F.base > F.slabTop + 0.5 ? 'стяжки' : 'плиты';
  } catch (err) {
    /* no floor data: the feet stand on the floor level of the item */
  }
  g.legs = M.model ? (libModelInfo(M.model) || {}).legs || null : null;
  g.travel = g.legs ? g.legs.travel : [0, M.legs];
  if (M.model) {
    // the library model is placed by its drain axis: everything of the module moves with it; its feet stand on the base
    g.dz = drainZ - M.drainZ;
    g.plate = { ...M.plate, z: M.plate.z + g.dz };
  }
  if (g.legs) {
    // legLen: the bottom of the frame above the base; legGap: how far the frame has gone up from the feet relative to the model
    g.legLen = g.legs.frameBot + g.dz - g.base;
    g.legGap = g.dz - (g.base - g.legs.sole);
  }
  g.sup = instSupport(e, g);
  g.reinf = (c.reinf || 'auto') === 'on' || ((c.reinf || 'auto') === 'auto' && g.sup.need);
  g.tece = c.pipe === 'tece';
  g.ps = g.tece ? teceSize() : +c.pipe || 50;
  g.join = c.join || 'screw';
  return g;
}
// what carries the frame: a solid wall (brackets/anchors) or nothing / only GKL
function instSupport(e, g) {
  const h = g.host;
  if (!h) return { need: true, kind: 'none', txt: 'не опирается на стену — стоит свободно' };
  const t = typeOf(h);
  if (g.mode === 'wall') {
    if (!isFramedType(t))
      return { need: false, kind: 'solid', txt: `крепится кронштейнами к стене «${t ? t.name : 'стена'}»` };
    return { need: true, kind: 'gkl', txt: 'стоит у каркасной перегородки — опора только на ГКЛ/профиль' };
  }
  const wi = wallInfo(h);
  const back = add(e.p, mul(wi.n, -g.wside * (h.th + 40)));
  for (const w2 of query('wall')) {
    if (w2.id === h.id) continue;
    const t2 = typeOf(w2);
    if (isFramedType(t2)) continue;
    if (dist(segPt(w2.a, w2.b, back), back) <= w2.th / 2 + 150)
      return { need: false, kind: 'solid', txt: `кронштейны к стене «${t2 ? t2.name : 'стена'}» за перегородкой` };
  }
  return { need: true, kind: 'gkl', txt: 'внутри каркасной перегородки — опора только на ГКЛ/профиль' };
}
/** Side of the TECEprofil section, mm (from the model of the profile; 33 until the record is known). */
function teceSize() {
  return ((profileInfo(profileId()) || {}).profile || {}).w || 33;
}
/** Lengths (mm) of the TECEprofil pieces of the installation reinforcement: two posts floor–ceiling and the rail between them. */
function instReinfPieces(g) {
  const d = instReinfDims(g);
  return [d.top - 12, d.top - 12, d.cross - 2 * d.s];
}
function instReinfDims(g) {
  const s = g.ps,
    top = S.ceil || 2700;
  const px = g.M.W / 2 + 30 + s / 2;
  const py = g.yF - 25;
  return { s, t: s >= 60 ? 3 : 2, top, px, py, zb: g.M.H + s / 2 + 5, cross: 2 * px + s };
}
/** Connection point of a library model by id, in the frame of the item (the model is placed by its drain axis). */
function instModelPort(g, id) {
  const q = ((libModelInfo(g.model) || {}).ports || []).find(p => p.id === id);
  return q ? { x: q.p[0], y: g.yF + q.p[1], z: q.p[2] + g.dz } : null;
}
/** The least length of the leg of the drain bend of an installation frame left after the cut, mm: the ring of the socket must grip it and a short piece must pass inside (rule of the owner, 2026-12-01: about 40 mm). */
const INST_LEG_MIN = 40;
/**
 * The end of the drain bend of an installation frame in the plane behind the frame (y = g.yB): the bend turns about the axis of the outlet
 * to any angle and its leg is cut on site (rule of the owner, 2026-12-01). Returns { x, z, dir, A, L, full, cut }: the point of the end,
 * the unit vector of the flow, the angle from «down» (deg, + to the right), the length of the leg, the uncut length and whether it is cut
 * (a cut leg is a plain end — the socket of the next pipe goes onto it).
 */
function instDrainEnd(g) {
  const full = g.M.W / 2 + 60,
    dz = g.drainZ;
  if (g.dd === 'down') return { x: 0, z: 40, dir: [0, 0, -1], A: 0, L: dz - 40, full: dz - 40, cut: false };
  if (g.dd !== 'angle') {
    const s2 = g.dd === 'left' ? -1 : 1;
    return { x: s2 * full, z: dz, dir: [s2, 0, 0], A: 90 * s2, L: full, full, cut: false };
  }
  const A = Math.max(-90, Math.min(90, +g.c.drainA || 0)),
    sn = Math.sin((A * Math.PI) / 180),
    cs = Math.cos((A * Math.PI) / 180);
  // the end does not go below 40 mm of the floor of the frame
  const room = cs > 1e-6 ? (dz - 40) / cs : Infinity;
  const L = Math.max(INST_LEG_MIN, Math.min(+g.c.drainL > 0 ? +g.c.drainL : full, full, room));
  return { x: sn * L, z: dz - cs * L, dir: [sn, 0, -cs], A, L, full, cut: L < full - 0.5 };
}
/** The bend of the drain turned to an angle: the tube from the outlet to the end of the (cut) leg and, on an uncut leg, the adapter Ø90/110. */
function instDrainDraw(mb, g, y1, bc) {
  const d = instDrainEnd(g),
    dz = g.drainZ,
    yB = g.yB;
  mb.tag('Отвод канализации Ø90');
  sanPipe(
    mb,
    [
      [0, y1, dz],
      [0, yB, dz],
      [d.x, yB, d.z]
    ],
    45,
    bc,
    70,
    16
  );
  if (!d.cut) {
    mb.tag('Переходник Ø90/110');
    mb.tube([d.x - d.dir[0] * 90, yB, d.z - d.dir[2] * 90], [d.x, yB, d.z], 55, bc, 16);
  }
}
function instPorts(e) {
  const g = instGeo(e),
    M = g.M;
  const de = instDrainEnd(g);
  const mk = g.model ? instModelPort(g, 'sewer110') : null,
    mw = g.model ? instModelPort(g, 'inlet') : null;
  const kp = g.dd === 'down' ? mk || { x: 0, y: g.yB, z: 40 } : { x: de.x, y: g.yB, z: de.z };
  const wp =
    mw && (g.side === 'left' || g.side === 'right')
      ? { ...mw, x: (g.side === 'right' ? 1 : -1) * Math.abs(mw.x) }
      : g.side === 'back'
        ? { x: g.vx, y: g.fb, z: M.inlet.z }
        : g.side === 'top'
          ? { x: g.vx, y: g.yc, z: M.H + 80 }
          : { x: (g.side === 'right' ? 1 : -1) * (M.W / 2 + 50), y: g.yc, z: M.inlet.z };
  return [
    {
      s: 'k',
      d: 110,
      ...kp,
      dir: de.dir,
      ...(de.cut ? { spig: true } : {}),
      n:
        g.dd === 'angle'
          ? `выпуск DN90, отвод под ${fmt(Math.abs(de.A))}° ${de.A < 0 ? 'влево' : de.A > 0 ? 'вправо' : 'вниз'}, ${de.cut ? `подрезан до ${fmt(de.L)} мм (гладкий конец)` : 'не подрезан'}`
          : `выпуск DN90 → 90/110, ${g.dd === 'down' ? 'вниз в пол' : g.dd === 'left' ? 'влево' : 'вправо'}`
    },
    {
      s: 'hvs',
      d: 20,
      ...wp,
      thr: '1/2',
      dir: { left: [-1, 0, 0], right: [1, 0, 0], back: [0, -1, 0], top: [0, 0, 1] }[g.side] || [-1, 0, 0],
      n: `подвод ½″ ${SAN_SIDES[g.side]}`
    }
  ];
}
/** The default colour of the flush plate (cfg.btnCol): the model of a plate keeps its own colours until the owner picks another one. */
const PLATE_COL0 = '#c7ccd2';
/**
 * The flush plate: the model of the maker (pl.model, back at y0, centred on the axis and on the height pl.z) when it is loaded, else
 * the generator's plate of the style pl.style (the user's records and the time while the file loads).
 */
function buildPlate(mb, pl, y0, col) {
  const mdl = pl.model ? libModel(pl.model) : null;
  if (mdl) {
    const tint = hexOk(col) && String(col).toLowerCase() !== PLATE_COL0 ? col : undefined;
    libModelPut(mb, mdl, ['body'], (x, y, z) => [x, y0 + y, pl.z + z], false, tint, true);
    return;
  }
  const c = hexOk(col) ? col : PLATE_COL0,
    w = pl.w,
    h = pl.h,
    z = pl.z,
    dk = sanShade(c, 0.8);
  mb.tag('Клавиша смыва');
  mb.box(-w / 2, y0, z - h / 2, w / 2, y0 + 6, z + h / 2, c);
  if (pl.style === 'grohe') {
    const zm = z + h * 0.12;
    mb.box(-w / 2 + 14, y0 + 6, z - h / 2 + 14, w / 2 - 14, y0 + 9, zm - 4, dk);
    mb.box(-w / 2 + 14, y0 + 6, zm + 4, w / 2 - 14, y0 + 9, z + h / 2 - 14, dk);
  } else if (pl.style === 'tece') {
    mb.box(-w / 2 + 16, y0 + 6, z - h / 2 + 16, -w * 0.1, y0 + 9, z + h / 2 - 16, dk);
    mb.box(-w * 0.1 + 8, y0 + 6, z - h / 2 + 16, w / 2 - 16, y0 + 9, z + h / 2 - 16, dk);
  } else {
    const r = Math.min(h, w / 2) * 0.3;
    for (const [x, k] of [
      [-w * 0.2, 0.8],
      [w * 0.2, 1]
    ]) {
      const rr = r * k;
      const ring = seRing(x, 0, rr, rr, 2, 2, 0, 24).map(p => [p[0], y0 + 9, z + p[1]]);
      sanCap(mb, ring, dk);
      sanStrip(
        mb,
        ring.map(p => [p[0], y0 + 6, p[2]]),
        ring,
        dk
      );
    }
  }
}
/** 3D of the installation: the library model at every distance once it is loaded; the factory graphics only while the file loads (and when it cannot be loaded). */
function buildInst(mb, e) {
  const g = instGeo(e);
  const mdl = g.model ? libModel(g.model) : null;
  if (mdl) buildInstModel(mb, g, mdl);
  else buildInstFactory(mb, g);
  buildInstTail(mb, g);
}
/** The revision shaft around the flush plate. */
function buildInstShaft(mb, g) {
  const { yF, y0 } = g,
    pl = g.plate;
  mb.tag('Ревизионная шахта');
  mb.box(-pl.w / 2 - 20, yF - 4, pl.z - pl.h / 2 - 20, -pl.w / 2 - 8, y0 - 2, pl.z + pl.h / 2 + 20, '#cfd3d8');
  mb.box(pl.w / 2 + 8, yF - 4, pl.z - pl.h / 2 - 20, pl.w / 2 + 20, y0 - 2, pl.z + pl.h / 2 + 20, '#cfd3d8');
  mb.box(-pl.w / 2 - 8, yF - 4, pl.z + pl.h / 2 + 8, pl.w / 2 + 8, y0 - 2, pl.z + pl.h / 2 + 20, '#cfd3d8');
  mb.box(-pl.w / 2 - 8, yF - 4, pl.z - pl.h / 2 - 20, pl.w / 2 + 8, y0 - 2, pl.z - pl.h / 2 - 8, '#cfd3d8');
}
/** Box between x0..x1 of one side (s = ±1, x0 < x1 are absolute distances from the axis). */
function instSideBox(mb, s, x0, x1, y0, y1, z0, z1, col) {
  mb.box(s > 0 ? x0 : -x1, y0, z0, s > 0 ? x1 : -x0, y1, z1, col);
}
/** Ring of a rounded rectangle (x0..x1, y0..y1, corner radius r) at height z, counter-clockwise. */
function instRectRing(x0, x1, y0, y1, r, z) {
  const out = [],
    n = r > 0 ? 4 : 1;
  for (const [cx, cy, a0] of [
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, Math.PI / 2],
    [x0 + r, y0 + r, Math.PI],
    [x1 - r, y0 + r, (3 * Math.PI) / 2]
  ])
    for (let i = 0; i <= n; i++) {
      const t = a0 + ((r > 0 ? i / n : i) * Math.PI) / 2;
      out.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]);
      if (r <= 0) break;
    }
  return out;
}
/**
 * Telescopic legs of a library installation (the «legs» of its model.json): the feet of the model stand on the base (the top of the
 * screed, without a screed the top of the slab), the upper parts of the legs ride with the frame, and when the frame has gone up from
 * the feet farther than the tube of the foot enters it (overlap), the generator fills the gap with a tube of the section of the model's tube.
 */
function buildInstLegs(mb, g, mdl, at) {
  const L = g.legs,
    yF = g.yF;
  libModelPut(mb, mdl, [L.leg], at(0, g.dz));
  libModelPut(mb, mdl, [L.foot], at(0, g.base - L.sole));
  if (g.legGap <= L.overlap + 0.5) return;
  const z0 = L.footTop + g.base - L.sole,
    z1 = L.footTop + g.dz,
    col = ((mdl.parts[L.leg] || mdl.parts[L.foot] || [])[0] || {}).col || '#c9cdd1';
  mb.tag('Ножки: добор трубки');
  mb.smooth(true);
  for (const t of L.tubes)
    sanLoft(
      mb,
      [
        instRectRing(t.x[0], t.x[1], yF + t.y[0], yF + t.y[1], t.r, z0),
        instRectRing(t.x[0], t.x[1], yF + t.y[0], yF + t.y[1], t.r, z1)
      ],
      col,
      false,
      false
    );
  mb.smooth(false);
  mb.tag('');
}
/**
 * A library model in place of the factory frame / tank / inlet / bend: the model is shifted so that its drain Ø90 comes to the
 * drain axis of the pan and its face plane to the face plane of the frame; the feet stand on the base while the frame goes up
 * with the pan (buildInstLegs), the studs follow the pan step, the inlet is mirrored for «справа», the bend and the
 * Ø110 stub of the model are used only for the drain «вниз» (left / right — the generator's horizontal bend).
 */
function buildInstModel(mb, g, mdl) {
  const { M, P, yF, y0 } = g,
    dz = g.dz,
    W = M.W;
  const stR = libModelInfo(g.model).ports.find(p => p.id === 'studR');
  const sh = g.bolt / 2 - stR.p[0];
  const at =
    (ox = 0, oz = dz) =>
    (x, y, z) => [x + ox, yF + y, z + oz];
  libModelPut(mb, mdl, ['body'], at());
  buildInstLegs(mb, g, mdl, at);
  libModelPut(mb, mdl, ['studL'], at(-sh));
  libModelPut(mb, mdl, ['studR'], at(sh));
  if (g.dd === 'down') libModelPut(mb, mdl, ['drainBend', 'drainStub'], at());
  if (g.side === 'right') libModelPut(mb, mdl, ['inlet'], (x, y, z) => [-x, yF + y, z + dz], true);
  else libModelPut(mb, mdl, ['inlet'], at());
  buildInstShaft(mb, g);
  const studCol = ((mdl.parts.studL || [])[0] || {}).col || '#c9cdd1';
  const ORG = '#e4572e',
    WH = '#f2f3f5',
    bc = M.bendCol,
    drainZ = g.drainZ;
  if (g.dd !== 'down') instDrainDraw(mb, g, yF + 12, bc);
  const yEnd = y0 + (P ? 70 : 40),
    tip = yF + 50;
  mb.tag('Шпильки M12');
  for (const s of [-1, 1]) {
    if (yEnd > tip) mb.tube([(s * g.bolt) / 2, tip - 1, g.boltZ], [(s * g.bolt) / 2, yEnd, g.boltZ], 6, studCol, 8);
    if (!P) {
      mb.tag('Защитные колпачки');
      mb.tube([(s * g.bolt) / 2, y0 + 8, g.boltZ], [(s * g.bolt) / 2, y0 + 40, g.boltZ], 9, ORG, 10);
      mb.tag('Шпильки M12');
    }
  }
  if (P) {
    mb.tag('Смывная труба Ø45');
    mb.tube([0, yF + 2, g.flushZ], [0, y0 + 10, g.flushZ], 22, WH, 12);
    mb.tag('Соединительный патрубок Ø90');
    mb.tube([0, yF + 5, drainZ], [0, y0 + 40, drainZ], 46, WH, 16);
  } else {
    mb.tag('Защитные колпачки');
    mb.tube([0, yF + 5, g.flushZ], [0, yF + 40, g.flushZ], 27, ORG, 12);
    mb.tube([0, yF + 5, drainZ], [0, yF + 45, drainZ], 50, ORG, 16);
  }
}
/** The finishing of the installation common to every graphics: the flush plate, the pan, the reinforcement and the box. */
function buildInstTail(mb, g) {
  buildPlate(mb, g.plate, g.y0, g.c.btnCol);
  if (g.P) buildWallPan(mb, g.P, g.y0, g.rim, g.c.lid);
  if (g.reinf) buildInstReinf(mb, g);
  if (g.mode === 'wall' && g.clad > 0 && g.c.box !== false) buildInstBox(mb, g);
}
/** The factory (procedural) graphics of the frame, tank, inlet and bend. */
function buildInstFactory(mb, g) {
  const M = g.M,
    c = g.c,
    { fb, yF, y0 } = g;
  const W = M.W,
    H = M.H,
    fc = M.frameCol || '#1f3f8a',
    ux = W / 2 - 22,
    STEEL = '#9aa3ad',
    ORG = '#e4572e',
    WH = '#f2f3f5';
  mb.tag('Рама инсталляции');
  for (const s of [-1, 1]) {
    mb.box(s * ux - 20, yF - 40, 120, s * ux + 20, yF, H, fc);
    // the feet stand on the base (the top of the screed), the frame keeps its own height; TECE: no stand-in feet, the feet are of the model (parts foot / leg), while it loads there are none
    if (M.look !== 'tece') {
      mb.tag('Регулируемые ножки');
      if (150 - g.base > 2) mb.box(s * ux - 13, yF - 33, g.base, s * ux + 13, yF - 7, 150, STEEL);
      mb.box(s * ux - 45, fb, g.base, s * ux + 45, yF, g.base + 6, fc);
      if (110 - g.base > 8) mb.box(s * ux - 20, fb, g.base + 6, s * ux + 20, fb + 30, 110, fc);
    }
    mb.tag('Настенный кронштейн');
    mb.box(s * ux - 14, fb, H - 150, s * ux + 14, yF - 40, H - 120, STEEL);
    mb.tag('Рама инсталляции');
  }
  mb.box(-ux, yF - 40, H - 40, ux, yF, H, fc);
  mb.box(-ux, yF - 40, 120, ux, yF, 150, fc);
  if (M.look === 'tece') {
    for (const s of [-1, 1]) mb.obox([s * ux, yF - 20, 150], [s * (ux - 120), yF - 20, g.boltZ - 30], 22, 30, fc);
    mb.box(-ux, yF - 40, M.cist.bot - 40, ux, yF, M.cist.bot - 10, fc);
  }
  mb.tag('Планка шпилек');
  mb.box(-ux, yF - 38, g.boltZ - 22, ux, yF - 8, g.boltZ + 22, fc);
  mb.tag('Шпильки M12');
  for (const s of [-1, 1]) {
    mb.tube([(s * g.bolt) / 2, yF - 30, g.boltZ], [(s * g.bolt) / 2, y0 + (g.P ? 70 : 40), g.boltZ], 6, '#b9bec4', 8);
    if (!g.P) {
      mb.tag('Защитные колпачки');
      mb.tube([(s * g.bolt) / 2, y0 + 8, g.boltZ], [(s * g.bolt) / 2, y0 + 40, g.boltZ], 9, ORG, 10);
      mb.tag('Шпильки M12');
    }
  }
  const C = M.cist,
    yc = g.yc;
  mb.tag('Бачок скрытого монтажа');
  const rr = (z, a, b) => seRing(0, yc, a, b, 8, 8, z, 28);
  sanLoft(
    mb,
    [
      rr(C.top, C.w / 2, C.d / 2),
      rr(C.top - (C.top - C.bot) * 0.55, C.w / 2, C.d / 2),
      rr(C.bot + 90, C.w * 0.22, C.d * 0.42),
      rr(C.bot, C.w * 0.12, C.d * 0.3)
    ],
    M.cistCol || '#eef0f2',
    true,
    true
  );
  buildInstShaft(mb, g);
  mb.tag('Подвод воды ½″');
  const vz = M.inlet.z,
    BR = '#c9a640';
  mb.box(g.vx - 14, yc - 14, vz - 14, g.vx + 14, yc + 14, vz + 14, BR);
  mb.cyl(g.vx, yc, vz + 14, vz + 40, 7, '#d64545', 10);
  if (g.side === 'back') mb.tube([g.vx, yc, vz], [g.vx, g.fb, vz], 10, BR, 10);
  else if (g.side === 'top') mb.tube([g.vx, yc, vz], [g.vx, yc, H + 80], 10, BR, 10);
  else mb.tube([g.vx, yc, vz], [(g.side === 'right' ? 1 : -1) * (W / 2 + 50), yc, vz], 10, BR, 10);
  mb.tag('Смывная труба Ø45');
  sanPipe(
    mb,
    [
      [0, yc, C.bot],
      [0, yc, g.flushZ],
      [0, g.P ? y0 + 10 : yF + 5, g.flushZ]
    ],
    22,
    WH,
    60,
    12
  );
  if (!g.P) {
    mb.tag('Защитные колпачки');
    mb.tube([0, yF + 5, g.flushZ], [0, yF + 40, g.flushZ], 27, ORG, 12);
  }
  const bc = M.bendCol || '#2a2d31',
    dz = g.drainZ,
    yB = g.yB;
  mb.tag('Отвод канализации Ø90');
  if (g.dd === 'down') {
    sanPipe(
      mb,
      [
        [0, yF + 5, dz],
        [0, yB, dz],
        [0, yB, 40]
      ],
      45,
      bc,
      70,
      16
    );
    mb.tag('Переходник Ø90/110');
    mb.tube([0, yB, 120], [0, yB, 40], 55, bc, 16);
  } else {
    instDrainDraw(mb, g, yF + 5, bc);
  }
  mb.tag('Рама инсталляции');
  mb.box(-70, yF - 40, dz - 75, 70, yF, dz - 50, fc);
  if (g.P) {
    mb.tag('Соединительный патрубок Ø90');
    mb.tube([0, yF + 5, dz], [0, y0 + 40, dz], 46, WH, 16);
  } else {
    mb.tag('Защитные колпачки');
    mb.tube([0, yF + 5, dz], [0, yF + 45, dz], 50, ORG, 16);
  }
}
function buildInstReinf(mb, g) {
  const d = instReinfDims(g),
    s = d.s,
    PC = g.tece ? '#b9c0c7' : '#4f5862',
    W = g.M.W;
  // TECEprofil: the section of the model, posts floor–ceiling and a rail between them, joined by the angles 9010002
  const pid = profileId();
  const done =
    g.tece &&
    [-1, 1].every(k => profileExtrude(mb, pid, (t, x, y) => [k * d.px + x, d.py + y, 6 + t], 0, d.top - 12)) &&
    profileExtrude(mb, pid, (t, x, y) => [-d.px + s / 2 + t, d.py + x, d.zb + y], 0, 2 * d.px - s);
  if (done) {
    for (const k of [-1, 1])
      for (const q of [1, -1])
        profileAngle(mb, angleId(), [k * (d.px - s / 2), d.py, d.zb + (q * s) / 2], [k, 0, 0], [0, 0, q]);
  } else {
    mb.tag(g.tece ? `Усиление: профиль TECEprofil ${s}×${s}` : `Усиление: труба профильная ${s}×${s}×${d.t}`);
    for (const k of [-1, 1]) mb.box(k * d.px - s / 2, d.py - s / 2, 6, k * d.px + s / 2, d.py + s / 2, d.top - 6, PC);
    mb.box(-d.px - s / 2, d.py - s / 2, d.zb - s / 2, d.px + s / 2, d.py + s / 2, d.zb + s / 2, PC);
  }
  mb.tag('Пластины опорные с анкерами (пол / потолок)');
  for (const k of [-1, 1])
    for (const z of [0, d.top - 6]) {
      mb.box(k * d.px - 60, d.py - 60, z, k * d.px + 60, d.py + 60, z + 6, '#3c434b');
      for (const a of [-40, 40])
        mb.cyl(k * d.px + a, d.py + (a > 0 ? 40 : -40), z + (z ? -4 : 6), z + (z ? 0 : 10), 7, '#c9a640', 8);
    }
  if (g.join === 'weld' && !g.tece) {
    mb.tag('Сварные узлы');
    for (const k of [-1, 1]) {
      for (const z of [300, g.M.H - 150])
        mb.box(
          k * (W / 2 - 2) - 4 + (k > 0 ? 0 : 0),
          d.py - s / 2 - 2,
          z - 15,
          k * (d.px - s / 2) + (k > 0 ? 4 : -4),
          d.py + s / 2 + 2,
          z + 15,
          '#2f353b'
        );
      mb.box(
        k * d.px - s / 2 - 3,
        d.py - s / 2 - 3,
        d.zb - s / 2 - 3,
        k * d.px + s / 2 + 3,
        d.py + s / 2 + 3,
        d.zb + s / 2 + 3,
        '#2f353b'
      );
    }
  } else {
    mb.tag('Винты стяжные М8');
    for (const k of [-1, 1])
      for (const z of [300, g.M.H - 150]) {
        mb.tube([k * (W / 2 - 30), d.py, z], [k * (d.px + s / 2 + 12), d.py, z], 5, '#c4c8cc', 8);
        mb.cyl(k * (d.px + s / 2 + 12), d.py, z - 8, z + 8, 9, '#9aa1a9', 6);
      }
    for (const x of [-W / 2 + 60, W / 2 - 60]) {
      mb.tube([x, d.py, g.M.H - 30], [x, d.py, d.zb + s / 2 + 12], 5, '#c4c8cc', 8);
    }
  }
}
function buildInstBox(mb, g) {
  const W = g.M.W,
    cl = g.clad,
    H = +g.c.boxH || g.M.H + 20,
    x0 = -W / 2 - cl - 20,
    x1 = W / 2 + cl + 20,
    yA = g.yF,
    yB = g.yF + cl;
  const pl = g.plate;
  const holes = [
    { x0: -pl.w / 2 - 10, x1: pl.w / 2 + 10, z0: pl.z - pl.h / 2 - 10, z1: pl.z + pl.h / 2 + 10 },
    ...(g.P
      ? [
          { x0: -60, x1: 60, z0: g.drainZ - 60, z1: g.drainZ + 60 },
          { x0: -35, x1: 35, z0: g.flushZ - 35, z1: g.flushZ + 35 },
          ...[-1, 1].map(k => ({
            x0: (k * g.bolt) / 2 - 12,
            x1: (k * g.bolt) / 2 + 12,
            z0: g.boltZ - 12,
            z1: g.boltZ + 12
          }))
        ]
      : [])
  ];
  mb.tag('Короб из ГКЛ (облицовка инсталляции)');
  for (const r of rectSub({ x0, x1, z0: 0, z1: H }, holes)) mb.box(r.x0, yA, r.z0, r.x1, yB, r.z1, '#d9dcd2');
  mb.box(x0, 0, H, x1, yB, H + cl, '#d9dcd2');
  if (g.ft > 0) {
    mb.tag('Чистовая отделка короба');
    for (const r of rectSub({ x0, x1, z0: 0, z1: H }, holes)) mb.box(r.x0, yB, r.z0, r.x1, yB + g.ft, r.z1, '#cfd3d0');
  }
}
function instPlan(e) {
  const g = instGeo(e),
    M = g.M,
    P = g.P;
  const r = [
    {
      poly: [
        [-M.W / 2, g.fb],
        [M.W / 2, g.fb],
        [M.W / 2, g.yF],
        [-M.W / 2, g.yF]
      ],
      dash: true
    },
    ...(g.reinf
      ? (d =>
          [-1, 1].map(k => ({
            poly: [
              [k * d.px - d.s / 2, d.py - d.s / 2],
              [k * d.px + d.s / 2, d.py - d.s / 2],
              [k * d.px + d.s / 2, d.py + d.s / 2],
              [k * d.px - d.s / 2, d.py + d.s / 2]
            ]
          })))(instReinfDims(g))
      : []),
    ...(g.mode === 'wall' && g.clad > 0 && g.c.box !== false
      ? [
          {
            poly: [
              [-M.W / 2 - g.clad - 20, g.yF],
              [M.W / 2 + g.clad + 20, g.yF],
              [M.W / 2 + g.clad + 20, g.yF + g.clad],
              [-M.W / 2 - g.clad - 20, g.yF + g.clad]
            ]
          }
        ]
      : []),
    {
      poly: [
        [-M.plate.w / 2, g.y0],
        [M.plate.w / 2, g.y0],
        [M.plate.w / 2, g.y0 + 8],
        [-M.plate.w / 2, g.y0 + 8]
      ]
    }
  ];
  if (P) {
    const n = P.n || (P.shape === 'square' ? 4 : 2.2);
    const o = seRing(0, g.y0 + P.L / 2, P.W / 2, P.L / 2, n, 8, 0, 32);
    r.push({ poly: o.map(p => [p[0], p[1]]) });
    const i = seRing(0, (g.y0 + 75 + g.y0 + P.L - 32) / 2, P.W / 2 - 32, (P.L - 107) / 2, n, 3, 0, 24);
    r.push({ poly: i.map(p => [p[0], p[1]]) });
  }
  return r;
}
function instPanel(e) {
  const g = instGeo(e),
    M = g.M,
    P = g.P;
  const warn =
    P && !M.bolts.includes(P.bolt) ? ` · ⚠ шаг шпилек ${P.bolt} не поддерживается рамой (${M.bolts.join('/')})` : '';
  const flushGap = g.P && M.model ? g.P.flushDz - g.P.outDz - (M.flushZ - M.drainZ) : 0;
  const mdlWarn =
    Math.abs(flushGap) > 5
      ? ` · ⚠ смыв унитаза на ${fmt(g.P.flushDz - g.P.outDz)} мм выше выпуска, у модуля — на ${fmt(M.flushZ - M.drainZ)} мм`
      : '';
  const lowRim = g.rim < 360 || g.rim > 500 ? ' · ⚠ высота чаши вне обычной регулировки (360–500 мм)' : '';
  return [
    ['Модель инсталляции', 'cfg.inst', 's', sanAll('inst').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])],
    ...(g.legs
      ? [
          [
            'Ножки инсталляции',
            esc(
              `нужно ${fmt(g.legLen)} мм, ход ${g.travel[0]}–${g.travel[1]} мм; стоят на верху ${g.baseKind}` +
                (g.legLen < g.travel[0] || g.legLen > g.travel[1]
                  ? ' — ⚠ вне хода: измените высоту чаши или пирог пола'
                  : '')
            ),
            'r'
          ]
        ]
      : []),
    ['Подвод воды', 'cfg.inSide', 's', M.inlet.sides.map(s => [s, SAN_SIDES[s]])],
    [
      'Выпуск',
      'cfg.drainDir',
      's',
      [
        ['left', 'влево (отвод повёрнут)'],
        ['right', 'вправо (отвод повёрнут)'],
        ['down', 'вниз, в пол'],
        ['angle', 'под углом (отвод повёрнут и подрезан)']
      ]
    ],
    ...(g.dd === 'angle'
      ? [
          ['Угол отвода от вертикали, ° (− влево, + вправо)', 'cfg.drainA', 'n'],
          ['Длина отвода после подрезки, мм (0 — не резать)', 'cfg.drainL', 'n'],
          [
            '',
            esc(
              (d =>
                `конец отвода на ${fmt(d.z)} мм от пола рамы, ${fmt(Math.abs(d.x))} мм ${d.x < 0 ? 'влево' : 'вправо'} от оси; ` +
                (d.cut ? 'гладкий конец входит в раструб следующей детали' : 'на конце переходник Ø90/110'))(
                instDrainEnd(g)
              )
            ),
            'r'
          ]
        ]
      : []),
    [
      'Монтаж рамы',
      'cfg.mount',
      's',
      [
        ['auto', 'по стене (в каркасной — внутри, в массивной — короб)'],
        ['in', 'внутри стены (в каркасе перегородки)'],
        ['wall', 'к стене (короб из ГКЛ)']
      ]
    ],
    ...(g.mode === 'wall'
      ? [
          ['Обшивка короба, мм', 'cfg.clad', 'n'],
          ['Высота короба (0 — авто)', 'cfg.boxH', 'n']
        ]
      : []),
    ['Чистовой слой, мм (пусто — авто)', 'cfg.finTh', 't'],
    [
      'Чистовой уровень',
      esc(
        `клавиша и чаша — по чистовой поверхности: от рамы ${fmt(g.toFinish)} мм = ${g.mode === 'in' ? 'обшивка ' + fmt(g.faceTh) : 'короб ' + fmt(g.clad)} + отделка ${fmt(g.ft)}`
      ),
      'r'
    ],
    ...(g.wantIn && g.mode !== 'in'
      ? [
          [
            '',
            `<b style="color:#f0b45e">${esc('⚠ «Внутри стены» возможно только в каркасной стене — сейчас рама считается «к стене»')}</b>`,
            'r'
          ]
        ]
      : []),
    ...(g.mode === 'in' && g.cavity < M.D
      ? [
          [
            '',
            `<b style="color:#ef5f5f">${esc(`⚠ Рама ${M.D} мм не помещается в полость ${fmt(g.cavity)} мм — нужна перегородка толщиной ≥ ${fmt(M.D + g.faceTh + (faceSheetsTh(g.host, -g.wside) || 25))} мм`)}</b>`,
            'r'
          ]
        ]
      : []),
    ['Опора', esc(g.sup.txt) + (g.sup.need ? ` <b style="color:#f0b45e">${esc('→ требуется усиление')}</b>` : ''), 'r'],
    [
      'Усиление',
      'cfg.reinf',
      's',
      [
        ['auto', 'авто (по расчёту)'],
        ['on', 'всегда'],
        ['off', 'нет']
      ]
    ],
    ...(g.reinf
      ? [
          [
            'Труба профильная',
            'cfg.pipe',
            's',
            [
              [50, '50×50×2'],
              [60, '60×60×3'],
              ['tece', `TECEprofil ${teceSize()}×${teceSize()} (система TECE, без сварки)`]
            ]
          ],
          ...(g.tece
            ? []
            : [
                [
                  'Соединение',
                  'cfg.join',
                  's',
                  [
                    ['screw', 'стяжные винты М8'],
                    ['weld', 'сварка']
                  ]
                ]
              ]),
          [
            'Состав усиления',
            esc(
              g.tece
                ? `2 стойки TECEprofil ${g.ps}×${g.ps} пол–потолок (${fmt(instReinfDims(g).top)} мм) + ригель над рамой ${fmt(instReinfDims(g).cross)} мм на соединителях TECE`
                : `2 стойки ${g.ps}×${g.ps} пол–потолок (${fmt(instReinfDims(g).top)} мм) + перемычка над рамой ${fmt(instReinfDims(g).cross)} мм, ${g.join === 'weld' ? 'сварка' : 'стяжные винты'}`
            ),
            'r'
          ]
        ]
      : []),
    ...(g.sup.need && !g.reinf
      ? [
          [
            '',
            `<b style="color:#ef5f5f">${esc('⚠ Усиление отключено, а опоры нет: рама не воспримет нагрузку от подвесного унитаза')}</b>`,
            'r'
          ]
        ]
      : []),
    [
      'Подвесной унитаз',
      'cfg.pan',
      's',
      [['', '— без унитаза —'], ...sanAll('wcw').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])]
    ],
    ['Верх чаши от чистого пола', 'cfg.seat', 'n'],
    [
      'Крышка',
      'cfg.lid',
      's',
      [
        ['closed', 'закрыта'],
        ['open', 'открыта']
      ]
    ],
    ['Цвет клавиши', 'cfg.btnCol', 'c'],
    [
      'Отметки',
      esc(`выпуск +${fmt(g.drainZ)} · смыв +${fmt(g.flushZ)} · шпильки ${g.bolt} мм на +${fmt(g.boltZ)}`) +
        `<b style="color:var(--warn,#f0b45e)">${esc(warn + lowRim + mdlWarn)}</b>`,
      'r'
    ],
    ['', '<button class="btn" data-sanlib="inst">Каталог моделей…</button>', 'r']
  ];
}
export function sanInfoHTML(rows, feats, note) {
  return `<dd class="sl-info" style="grid-column:1/-1;text-align:left;white-space:normal">${rows.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join('')}${feats.length ? `<ul>${feats.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}<small style="opacity:.65">${esc(note)}</small></dd>`;
}
function instInfo(e) {
  const g = instGeo(e),
    M = g.M,
    P = g.P;
  return [
    'Характеристики модели',
    M.brand + ' ' + M.series,
    sanInfoHTML(
      [
        ['Инсталляция', `${M.name}${M.art ? ' · арт. ' + M.art : ''}`],
        ['Рама', `${M.W}×${M.H}, глубина ${M.D}, ножки 0–${M.legs} мм`],
        [
          'Клавиша',
          `${M.plate.name}, ${M.plate.w}×${M.plate.h}, центр +${M.plate.z}${M.plateIncl ? ' (в комплекте)' : ''}`
        ],
        ['Бачок', `${M.cist.kind} · ${M.flush}`],
        ['Вода', M.inlet.valve],
        ...(P ? [['Унитаз', `${P.name} · ${P.art} · ${P.W}×${P.L}`]] : [])
      ],
      [...M.feats, ...(P ? P.feats : [])],
      SAN_NOTE
    )
  ];
}
function instSpec(e) {
  const g = instGeo(e),
    M = g.M,
    P = g.P;
  const r = [['si:' + M.id, `Инсталляция ${M.brand} ${M.series}${M.art ? ' ' + M.art : ''}, H ${M.H} мм`]];
  if (!M.plateIncl) r.push(['sp:' + M.plate.name, `Клавиша смыва ${M.plate.name}`]);
  if (P)
    r.push(
      ['sw:' + P.id, `Унитаз подвесной ${P.brand} ${P.series}${P.art ? ' ' + P.art : ''}`],
      ['ss:' + P.series, `Сиденье с крышкой soft-close (${P.brand} ${P.series})`],
      ['sn', 'Звукоизоляционная прокладка под подвесной унитаз']
    );
  if (g.reinf && g.tece) {
    r.push(
      ...profileSpecRows(instReinfPieces(g), 4),
      ['tece-f', 'Опорная пластина TECEprofil с анкером к полу / потолку', 4],
      ['ran', 'Анкер М10 для креплений', 8]
    );
  } else if (g.reinf) {
    const d = instReinfDims(g);
    r.push(
      [
        'rp' + d.s,
        `Труба профильная ${d.s}×${d.s}×${d.t} — усиление инсталляции`,
        Math.round((2 * (d.top - 12) + d.cross) / 100) / 10,
        'м'
      ],
      ['rpl', 'Пластина опорная 120×120×6 (пол / потолок)', 4],
      ['ran', 'Анкер М10 для крепления пластин', 8]
    );
    if (g.join === 'weld')
      r.push(
        ['rwd', 'Сварной узел (стойка — рама — перемычка)', 6],
        ['rgr', 'Грунт-эмаль по металлу для сварных швов', 1, 'компл']
      );
    else r.push(['rsc', 'Винт стяжной М8 с гайкой и шайбами', 6]);
  }
  if (g.mode === 'wall' && g.clad > 0 && g.c.box !== false) {
    const H = +g.c.boxH || M.H + 20;
    r.push([
      'rbox',
      'Короб из ГКЛ для инсталляции (лист + профиль)',
      Math.round(((M.W + 2 * g.clad + 40) * H + (M.W + 2 * g.clad + 40) * g.clad) / 1e4) / 100,
      'м²'
    ]);
  }
  return r;
}

/* ---- floor close-coupled WC ---- */
export function floorOf(e) {
  return sanM((e.cfg || {}).model, 'wcf');
}
function floorGeo(e) {
  const P = floorOf(e),
    c = e.cfg || {};
  const ok = P.outlet === 'dual' ? (c.outKind === 'v' ? 'v' : 'h') : P.outlet;
  const side = c.inSide === 'right' ? 'right' : 'left';
  return { P, c, ok, side, vx: (side === 'right' ? 1 : -1) * (P.W / 2 - 70), yb: 10 };
}
function floorPorts(e) {
  const g = floorGeo(e),
    P = g.P;
  return [
    g.ok === 'v'
      ? { s: 'k', d: 110, x: 0, y: P.vOutY, z: 0, n: 'выпуск в пол Ø110' }
      : { s: 'k', d: 110, x: 0, y: 0, z: P.hOutZ, n: 'выпуск горизонтальный Ø110' },
    { s: 'hvs', d: 20, x: g.vx, y: 0, z: P.inZ, n: `кран угловой ½″ ${SAN_SIDES[g.side]}` }
  ];
}
function buildFloorWC(mb, e) {
  const g = floorGeo(e),
    P = g.P,
    c = g.c,
    N = 48,
    L = P.L,
    W = P.W,
    n = P.n || (P.shape === 'square' ? 4 : 2.2),
    rim = P.rim,
    yb = g.yb;
  const base = seRing(0, yb + L / 2, W / 2, L / 2, n, 10, 0, N);
  const R = (z, a, b) => base.map(([x, y]) => [x * a, yb + (y - yb) * b, z]);
  const prof =
    P.shape === 'square'
      ? [
          [0, 0.8, 0.95],
          [150, 0.8, 0.94],
          [280, 0.9, 0.97],
          [rim - 14, 1, 1],
          [rim, 1, 1]
        ]
      : [
          [0, 0.6, 0.9],
          [100, 0.58, 0.86],
          [200, 0.7, 0.9],
          [300, 0.88, 0.96],
          [rim - 14, 1, 1],
          [rim, 1, 1]
        ];
  mb.smooth(true);
  mb.tag('Унитаз');
  mb.__t = 'Унитаз';
  sanLoft(
    mb,
    prof.map(([z, a, b]) => R(z, a, b)),
    CER,
    true,
    false
  );
  const td = P.tank.d,
    tw = P.tank.w,
    tcy = yb + td / 2,
    tn = P.shape === 'square' ? 10 : 5;
  sanBowlTop(mb, R(rim, 1, 1), P, yb + td + 12, yb + L, rim, n, c.lid, 86);
  mb.tag('Бачок');
  const tr = (z, d) => seRing(0, tcy, tw / 2 + d, td / 2 + d, tn, 12, z, 40);
  sanLoft(mb, [tr(rim - 5, 0), tr(P.H - 25, 0)], CER, false, false);
  mb.tag('Крышка бачка');
  sanLoft(mb, [tr(P.H - 25, 4), tr(P.H, 4)], CER, true, true);
  mb.smooth(false);
  dualButton(mb, 0, tcy, P.H, CHR);
  if (g.ok === 'v') {
    mb.tag('Выпуск в пол Ø110');
    mb.tube([0, P.vOutY, 60], [0, P.vOutY, -20], 55, '#f2f3f5', 16);
  } else {
    mb.tag('Гофра унитаза Ø110');
    gofra(
      mb,
      [
        [0, 150, P.hOutZ],
        [0, 70, P.hOutZ],
        [0, 0, P.hOutZ]
      ],
      55,
      '#f2f3f5',
      30
    );
  }
  mb.tag('Кран угловой ½″');
  mb.box(g.vx - 14, 0, P.inZ - 14, g.vx + 14, 40, P.inZ + 14, CHR);
  mb.tag('Подводка гибкая ½″');
  const tx = Math.sign(g.vx) * (tw / 2 - 40);
  sanPipe(
    mb,
    [
      [g.vx, 40, P.inZ],
      [g.vx, 40, rim - 40],
      [tx, tcy, rim - 40],
      [tx, tcy, rim - 6]
    ],
    7,
    '#c4c8cc',
    40,
    8
  );
}
function floorPlan(e) {
  const g = floorGeo(e),
    P = g.P,
    n = P.n || (P.shape === 'square' ? 4 : 2.2);
  const o = seRing(0, g.yb + P.L / 2, P.W / 2, P.L / 2, n, 10, 0, 32);
  const t = P.tank;
  return [
    { poly: o.map(p => [p[0], p[1]]) },
    {
      poly: [
        [-t.w / 2, g.yb],
        [t.w / 2, g.yb],
        [t.w / 2, g.yb + t.d],
        [-t.w / 2, g.yb + t.d]
      ]
    },
    {
      poly: seRing(0, (g.yb + t.d + 45 + g.yb + P.L - 32) / 2, P.W / 2 - 32, (P.L - t.d - 77) / 2, n, 3, 0, 24).map(
        p => [p[0], p[1]]
      )
    }
  ];
}
function floorPanel(e) {
  const g = floorGeo(e),
    P = g.P;
  return [
    ['Модель', 'cfg.model', 's', sanAll('wcf').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])],
    ...(P.outlet === 'dual'
      ? [
          [
            'Выпуск',
            'cfg.outKind',
            's',
            [
              ['h', 'горизонтальный (в стену)'],
              ['v', 'вертикальный (в пол)']
            ]
          ]
        ]
      : [['Выпуск', P.outlet === 'v' ? 'в пол' : 'горизонтальный', 'r']]),
    [
      'Подвод воды',
      'cfg.inSide',
      's',
      [
        ['left', 'слева'],
        ['right', 'справа']
      ]
    ],
    [
      'Крышка',
      'cfg.lid',
      's',
      [
        ['closed', 'закрыта'],
        ['open', 'открыта']
      ]
    ],
    [
      'Отметки',
      esc(g.ok === 'v' ? `выпуск в пол, ось ${P.vOutY} мм от стены` : `выпуск горизонтальный, ось +${P.hOutZ}`) +
        esc(` · кран +${P.inZ} · ${P.W}×${P.L}×${P.H}`),
      'r'
    ],
    ['', '<button class="btn" data-sanlib="wcf">Каталог моделей…</button>', 'r']
  ];
}
function floorInfo(e) {
  const P = floorGeo(e).P;
  return [
    'Характеристики модели',
    P.brand + ' ' + P.series,
    sanInfoHTML(
      [
        ['Модель', `${P.name}${P.art ? ' · арт. ' + P.art : ''}`],
        ['Бачок', `${P.tank.w}×${P.tank.d} мм`]
      ],
      P.feats,
      SAN_NOTE
    )
  ];
}
function floorSpec(e) {
  const g = floorGeo(e),
    P = g.P;
  return [
    ['sf:' + P.id, `Унитаз-компакт ${P.brand} ${P.series}${P.art ? ' ' + P.art : ''}`],
    ['ss:' + P.series, `Сиденье с крышкой soft-close (${P.brand} ${P.series})`],
    [
      g.ok === 'v' ? 'sfv' : 'sfh',
      g.ok === 'v' ? 'Манжета / отвод для выпуска в пол Ø110' : 'Отвод / манжета для унитаза Ø110'
    ],
    ['sfk', 'Кран угловой ½″'],
    ['sfp', 'Подводка гибкая ½″, 30–50 см']
  ];
}

Object.assign(FIXK.wcinst, {
  n: 'Инсталляция + унитаз подвесной',
  cfg: () => ({
    mount: 'auto',
    reinf: 'auto',
    pipe: 50,
    join: 'screw',
    finTh: '',
    inst: SANDEF.inst,
    pan: SANDEF.wcw,
    seat: 400,
    clad: 25,
    inSide: '',
    drainDir: 'left',
    lid: 'closed',
    btnCol: '#c7ccd2'
  }),
  ports: instPorts,
  plan: instPlan,
  build: buildInst,
  panel: instPanel,
  info: instInfo,
  spec: instSpec
});
Object.assign(FIXK.wcfloor, {
  n: 'Унитаз напольный (компакт)',
  cfg: () => ({ model: SANDEF.wcf, outKind: 'h', inSide: 'left', lid: 'closed' }),
  ports: floorPorts,
  plan: floorPlan,
  build: buildFloorWC,
  panel: floorPanel,
  info: floorInfo,
  spec: floorSpec
});

/* ---- catalogue / editor of models ---- */
export const SANF = {
  inst: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Артикул', 'art', 't'],
    ['Название', 'name', 't'],
    [
      'Вид рамы',
      'look',
      's',
      [
        ['grohe', 'рамная (как GROHE)'],
        ['tece', 'модуль с раскосами (как TECE)']
      ]
    ],
    ['Высота рамы', 'H', 'n'],
    ['Ширина', 'W', 'n'],
    ['Глубина рамы', 'D', 'n'],
    ['Регулировка ножек до', 'legs', 'n'],
    ['Ось выпуска при чаше 400', 'drainZ', 'n'],
    ['Ось смыва при чаше 400', 'flushZ', 'n'],
    ['Шаг шпилек (через запятую)', 'bolts', 'list'],
    ['Подвод воды: варианты', 'inlet.sides', 'sides'],
    ['Подвод воды: высота', 'inlet.z', 'n'],
    ['Вентиль / подключение', 'inlet.valve', 't'],
    ['Бачок', 'cist.kind', 't'],
    ['Объёмы смыва', 'flush', 't'],
    ['Бачок: ширина', 'cist.w', 'n'],
    ['Бачок: верх', 'cist.top', 'n'],
    ['Бачок: низ', 'cist.bot', 'n'],
    ['Клавиша', 'plate.name', 't'],
    ['Клавиша: ширина', 'plate.w', 'n'],
    ['Клавиша: высота', 'plate.h', 'n'],
    ['Клавиша: центр от ч.п.', 'plate.z', 'n'],
    [
      'Вид клавиши',
      'plate.style',
      's',
      [
        ['grohe', 'две клавиши друг над другом'],
        ['tece', 'две клавиши рядом'],
        ['round', 'круглые кнопки']
      ]
    ],
    ['Клавиша в комплекте', 'plateIncl', 'b'],
    ['Цвет рамы', 'frameCol', 'c'],
    ['Цвет бачка', 'cistCol', 'c'],
    ['Цвет отвода', 'bendCol', 'c'],
    ['Особенности (по строке)', 'feats', 'lines']
  ],
  wcw: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Артикул', 'art', 't'],
    ['Название', 'name', 't'],
    ['Вылет', 'L', 'n'],
    ['Ширина', 'W', 'n'],
    ['Высота корпуса', 'bodyH', 'n'],
    [
      'Форма',
      'shape',
      's',
      [
        ['round', 'округлая'],
        ['square', 'квадратная']
      ]
    ],
    ['Скругление (2 — овал, 4+ — квадрат)', 'n', 'n'],
    ['Ось выпуска от верха чаши', 'outDz', 'n'],
    ['Ось смыва от верха чаши', 'flushDz', 'n'],
    ['Шпильки от верха чаши', 'boltDz', 'n'],
    ['Шаг шпилек', 'bolt', 'n'],
    ['Выпуск Ø', 'outD', 'n'],
    ['Смыв Ø', 'inD', 'n'],
    ['Особенности (по строке)', 'feats', 'lines']
  ],
  wcf: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Артикул', 'art', 't'],
    ['Название', 'name', 't'],
    ['Глубина', 'L', 'n'],
    ['Ширина', 'W', 'n'],
    ['Высота (верх бачка)', 'H', 'n'],
    ['Верх чаши', 'rim', 'n'],
    [
      'Форма',
      'shape',
      's',
      [
        ['round', 'округлая'],
        ['square', 'квадратная']
      ]
    ],
    ['Скругление (2 — овал, 4+ — квадрат)', 'n', 'n'],
    ['Бачок: ширина', 'tank.w', 'n'],
    ['Бачок: глубина', 'tank.d', 'n'],
    [
      'Выпуск',
      'outlet',
      's',
      [
        ['dual', 'универсальный'],
        ['h', 'горизонтальный'],
        ['v', 'в пол']
      ]
    ],
    ['Ось горизонтального выпуска', 'hOutZ', 'n'],
    ['Выпуск в пол: ось от стены', 'vOutY', 'n'],
    ['Высота углового крана', 'inZ', 'n'],
    ['Особенности (по строке)', 'feats', 'lines']
  ]
};
let SANSEL = null;
function sanSideSVG(m) {
  const W = 280,
    H = 230,
    pad = 24;
  let sc,
    body = '';
  const T = (y, z) => [pad + y * sc, H - pad - z * sc];
  const rect = (y0, z0, y1, z1, st) => {
    const [a, b] = T(y0, z1),
      [c, d] = T(y1, z0);
    return `<rect x="${a.toFixed(1)}" y="${b.toFixed(1)}" width="${(c - a).toFixed(1)}" height="${(d - b).toFixed(1)}" ${st}/>`;
  };
  const axis = (z, lab, col, y1) => {
    const [a, b] = T(0, z),
      [c] = T(y1, z);
    return `<line x1="${a}" y1="${b}" x2="${c}" y2="${b}" style="stroke:${col}" stroke-dasharray="4 3"/><text x="${a + 4}" y="${b - 3}" style="fill:${col};stroke:var(--panel2)" font-size="10" paint-order="stroke" stroke-width="3">${lab}</text>`;
  };
  if (m.cat === 'inst') {
    sc = (H - 2 * pad) / Math.max(m.H, 1200);
    const yF = 10 + m.D,
      y0 = yF + 25;
    const pan = sanM(SANDEF.wcw, 'wcw');
    const rim = 400;
    body +=
      rect(10, 0, yF, m.H, 'style="fill:none;stroke:var(--muted)"') +
      rect(yF - m.cist.d - 5, m.cist.bot, yF - 5, m.cist.top, 'style="fill:var(--panel);stroke:var(--muted)"') +
      rect(y0, m.plate.z - m.plate.h / 2, y0 + 8, m.plate.z + m.plate.h / 2, 'style="fill:var(--line)"');
    body += rect(y0, rim - pan.bodyH, y0 + pan.L, rim, 'style="fill:none;stroke:var(--fg)" stroke-dasharray="2 2"');
    body +=
      axis(m.drainZ, 'выпуск +' + m.drainZ, 'var(--warn)', y0 + pan.L) +
      axis(m.flushZ, 'смыв +' + m.flushZ, 'var(--accent)', y0 + pan.L) +
      axis(m.plate.z, 'клавиша +' + m.plate.z, 'var(--muted)', y0 + 40) +
      axis(m.inlet.z, 'вода +' + m.inlet.z, PSYS.hvs.col, yF + 60);
  } else if (m.cat === 'wcw') {
    sc = (H - 2 * pad) / 520;
    const rim = 400;
    body +=
      rect(0, 0, 6, 520, 'style="fill:var(--muted)"') +
      rect(30, rim - m.bodyH, 30 + m.L, rim, 'style="fill:var(--panel);stroke:var(--muted)" rx="40"') +
      axis(rim + m.outDz, 'выпуск +' + (rim + m.outDz), 'var(--warn)', 30 + m.L) +
      axis(rim + m.flushDz, 'смыв +' + (rim + m.flushDz), 'var(--accent)', 30 + m.L) +
      axis(rim + m.boltDz, 'шпильки +' + (rim + m.boltDz), 'var(--muted)', 30 + m.L);
  } else if (m.cat === 'mix') {
    const zs = m.sizes || [];
    const mxH = Math.max(400, ...zs.map(z => z.H || 0));
    sc = (H - 2 * pad) / (mxH + 60);
    body += rect(0, 0, 300 / sc, 8, 'style="fill:var(--muted)"');
    zs.forEach((z, i) => {
      const x = 20 + i * 70;
      body += z.H
        ? rect(x, 0, x + 16, z.H, 'style="fill:var(--line)"') +
          rect(x, z.spH, x + 16 + z.reach * 0.4, z.spH + 10, 'style="fill:var(--line)"') +
          `<text x="${pad + x * sc}" y="${H - 6}" style="fill:var(--muted)" font-size="10">${esc(z.k)} ${esc(z.spH)}</text>`
        : `<text x="${pad + x * sc}" y="${H / 2}" style="fill:var(--muted)" font-size="11">настенный, вылет ${esc(z.reach)}</text>`;
    });
  } else if (m.cat === 'shs' || m.cat === 'hyg') {
    const vs = m.variants || [];
    body +=
      `<text x="10" y="20" style="fill:var(--fg)" font-size="11">${m.cat === 'shs' ? (m.mount === 'concealed' ? 'Встраиваемые наборы' : 'Накладная система') : 'Наборы'}: ${vs.length}</text>` +
      vs
        .slice(0, 9)
        .map(
          (v, i) =>
            `<text x="10" y="${42 + i * 20}" style="fill:var(--muted)" font-size="10">${esc(v.k)} · ${esc(String(v.n).slice(0, 34))}</text>`
        )
        .join('');
  } else {
    sc = (H - 2 * pad) / Math.max(m.H, 800);
    body +=
      rect(0, 0, 6, m.H, 'style="fill:var(--muted)"') +
      rect(10, 0, 10 + m.L, m.rim, 'style="fill:var(--panel);stroke:var(--muted)" rx="30"') +
      rect(10, m.rim, 10 + m.tank.d, m.H, 'style="fill:var(--panel);stroke:var(--muted)" rx="10"') +
      (m.outlet !== 'v' ? axis(m.hOutZ, 'гориз. выпуск +' + m.hOutZ, 'var(--warn)', 10 + m.L) : '');
    if (m.outlet !== 'h') {
      const [a, b] = T(10 + m.vOutY, 0);
      body += `<line x1="${a}" y1="${b}" x2="${a}" y2="${b - 40}" style="stroke:var(--warn)" stroke-dasharray="4 3"/><text x="${a + 3}" y="${b - 30}" style="fill:var(--warn)" font-size="10">в пол ${esc(m.vOutY)}</text>`;
    }
    body += axis(m.inZ, 'кран +' + m.inZ, PSYS.hvs.col, 140);
  }
  return `<svg class="sl-svg" viewBox="0 0 ${W} ${H}" width="100%">${body}</svg>`;
}
export function openSanLib(cat) {
  cat = SAN_CATS[cat] ? cat : (SANSEL && SANSEL.cat) || 'inst';
  const all = sanAll();
  const cur_ = SANSEL && all.find(x => x.id === SANSEL.id);
  SANSEL = cur_ && cur_.cat === cat ? cur_ : all.find(x => x.cat === cat) || all[0];
  const m = sanFill(SANSEL),
    ro = !m.user;
  const sel = selEnts().find(
    x => x.type === 'fix' && ['wcinst', 'wcfloor', 'mixer', 'sink', 'shsys', 'hyg'].includes(x.kind)
  );
  const canApply =
    sel &&
    (
      { inst: ['wcinst'], wcw: ['wcinst'], wcf: ['wcfloor'], mix: ['mixer', 'sink'], shs: ['shsys'], hyg: ['hyg'] }[
        m.cat
      ] || []
    ).includes(sel.kind);
  const list = Object.entries(SAN_CATS)
    .map(
      ([k, t]) =>
        `<div class="sl-h">${t}</div>` +
        sanAll(k)
          .map(
            x =>
              `<button class="sl-it ${x.id === m.id ? 'on' : ''}" data-sl="${esc(x.id)}"><b>${esc(x.brand)}</b> ${esc(x.series)} <span>${esc(x.art || (x.H ? 'H ' + x.H : ''))}</span>${x.user ? '<i>своя</i>' : ''}</button>`
          )
          .join('')
    )
    .join('');
  const val = (p, k) => {
    const v = getPath(m, p);
    if (k === 'list') return (v || []).join(', ');
    if (k === 'lines') return (v || []).join('\n');
    return v;
  };
  const fld = ([l, p, k, o]) => {
    const v = val(p, k),
      dis = ro ? 'disabled' : '';
    if (k === 's')
      return `<label>${l}<select data-sf="${p}" ${dis}>${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
    if (k === 'b')
      return `<label class="chk"><input type="checkbox" data-sf="${p}" data-sk="b" ${v ? 'checked' : ''} ${dis}> ${l}</label>`;
    if (k === 'c')
      return `<label>${l}<input type="color" data-sf="${p}" value="${hexOk(v) ? v : '#ffffff'}" ${dis}></label>`;
    if (k === 'sides')
      return `<label>${l}<span class="sl-sides">${Object.entries(SAN_SIDES)
        .map(
          ([s, n]) =>
            `<label class="chk"><input type="checkbox" data-side="${s}" ${(v || []).includes(s) ? 'checked' : ''} ${dis}> ${n}</label>`
        )
        .join('')}</span></label>`;
    if (k === 'lines')
      return `<label class="span2">${l}<textarea data-sf="${p}" data-sk="lines" rows="4" ${dis}>${esc(v)}</textarea></label>`;
    if (k === 'json')
      return `<label class="span2">${l}<textarea data-sf="${p}" data-sk="json" rows="6" class="sl-json" ${dis}>${esc(JSON.stringify(v, null, 1))}</textarea></label>`;
    return `<label>${l}<input ${k === 'n' ? 'type="number" step="any"' : 'type="text"'} data-sf="${p}" data-sk="${k}" value="${esc(v ?? '')}" ${dis}></label>`;
  };
  const mainHtml = `<div class="sl-main">
    <div class="sl-top"><div><h4>${esc(m.name)}</h4><small>${ro ? 'Модель из встроенной библиотеки — чтобы изменить, создайте копию.' : 'Своя модель: хранится в проекте и в этом браузере.'}</small></div>${sanSideSVG(m)}</div>
    <div class="win-form sl-form">${SANF[m.cat].map(fld).join('')}</div><p class="sl-note">${esc(m.cat === 'mix' ? MIX_NOTE : m.cat === 'shs' || m.cat === 'hyg' ? SHS_NOTE : SAN_NOTE)}</p></div>`;
  // six actions: the first three in the header, the rest in the «⋮» menu (the handlers are bound below by data-sla)
  const acts = [
    { n: ro ? 'Создать копию для правки' : 'Дублировать', k: 'dup' },
    canApply && { n: 'Применить к выбранному', k: 'apply', pri: true },
    { n: 'Ставить по умолчанию', k: 'def' },
    !ro && { n: 'Удалить', k: 'del' },
    { n: 'Экспорт своих…', k: 'exp' },
    { n: 'Импорт…', k: 'imp' }
  ]
    .filter(Boolean)
    .map(x => ({ n: x.n, pri: x.pri, data: { sla: x.k }, a: () => sanAct(x.k) }));
  const win = openWindow({
    id: 'sandlg',
    title: 'Каталог моделей сантехники',
    size: 'l',
    cls: 'sanwin',
    actions: acts,
    left: `<div class="sl-list">${list}</div>`,
    body: mainHtml
  });
  const B = win.el;
  B.querySelectorAll('[data-sl]').forEach(
    b =>
      (b.onclick = () => {
        SANSEL = sanAll().find(x => x.id === b.dataset.sl);
        openSanLib(SANSEL.cat);
      })
  );
  const upd = () => {
    sanStore(m);
    SANSEL = m;
    changed();
    clearTimeout(openSanLib.t);
    openSanLib.t = setTimeout(() => openSanLib(m.cat), 0);
  };
  B.querySelectorAll('[data-sf]').forEach(
    inp =>
      (inp.onchange = () => {
        const p = inp.dataset.sf,
          k = inp.dataset.sk;
        let v = k === 'b' ? inp.checked : inp.value;
        if (k === 'n') {
          v = parseFloat(String(v).replace(',', '.'));
          if (!isFinite(v)) return;
        }
        if (k === 'json') {
          try {
            v = JSON.parse(v);
          } catch (err) {
            log('Ошибка JSON: ' + err.message, true);
            return;
          }
        }
        if (k === 'list')
          v = String(v)
            .split(/[,; ]+/)
            .map(Number)
            .filter(x => x > 0);
        if (k === 'lines')
          v = String(v)
            .split('\n')
            .map(s => s.trim())
            .filter(Boolean);
        setPathX(m, p, v);
        upd();
      })
  );
  B.querySelectorAll('[data-side]').forEach(
    inp =>
      (inp.onchange = () => {
        const s = [...B.querySelectorAll('[data-side]')].filter(x => x.checked).map(x => x.dataset.side);
        if (!s.length) {
          inp.checked = true;
          return;
        }
        m.inlet.sides = s;
        upd();
      })
  );
  /** Runs one action of the window (copy, delete, default, apply, export, import) for the chosen model. */
  function sanAct(a) {
    if (a === 'dup') {
      const c = JSON.parse(JSON.stringify(m));
      delete c.user;
      c.id = 'u-' + m.cat + '-' + Date.now().toString(36);
      c.name = m.name + ' (копия)';
      sanStore(c);
      SANSEL = c;
      log('Создана своя модель: ' + c.name);
      openSanLib(c.cat);
    } else if (a === 'del') {
      sanDelete(m.id);
      SANSEL = null;
      changed();
      log('Модель удалена');
      openSanLib(m.cat);
    } else if (a === 'def') {
      SANDEF[m.cat] = m.id;
      log(`По умолчанию для новых объектов: ${m.name}`);
    } else if (a === 'apply' && canApply) {
      pushUndo();
      if (m.cat === 'inst') sel.cfg.inst = m.id;
      else if (m.cat === 'wcw') sel.cfg.pan = m.id;
      else if (sel.kind === 'sink') sel.cfg.mixModel = m.id;
      else {
        sel.cfg.model = m.id;
        if ('v' in sel.cfg) sel.cfg.v = '';
        if ('size' in sel.cfg) sel.cfg.size = '';
      }
      changed();
      updateProps();
      log(`Применено: ${m.name}`);
    } else if (a === 'exp') {
      const u = sanAll()
        .filter(x => x.user)
        .map(x => {
          const c = { ...x };
          delete c.user;
          return c;
        });
      if (!u.length) {
        log('Своих моделей пока нет — создайте копию встроенной', true);
        return;
      }
      saveFile('kontur-sanlib.json', { kontur: 'sanlib', v: 1, models: u });
    } else if (a === 'imp') {
      let f = $('#sanIn');
      if (!f) {
        f = document.createElement('input');
        f.type = 'file';
        f.id = 'sanIn';
        f.accept = '.json';
        f.hidden = true;
        document.body.appendChild(f);
        f.onchange = async () => {
          const fl = f.files[0];
          f.value = '';
          if (!fl) return;
          try {
            const j = JSON.parse(await fl.text());
            const ms = (j.models || (Array.isArray(j) ? j : [])).filter(x => x && SAN_CATS[x.cat] && x.id);
            ms.forEach(x => sanStore(x));
            changed();
            log(`Импортировано моделей: ${ms.length}`);
            openSanLib();
          } catch (err) {
            log('Не удалось прочитать файл библиотеки: ' + err.message, true);
          }
        };
      }
      f.click();
    }
  }
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initSanitaryLib() {
  // a library model came from the network: only the items of that model are rebuilt (their 3D key includes the flag)
  bus.on('libmodel', () => sync3D());
  try {
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('[data-sanlib]');
      if (b) {
        ev.preventDefault();
        openSanLib(b.dataset.sanlib);
      }
    });
  } catch (e) {}
}
