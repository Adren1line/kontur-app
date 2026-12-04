/**
 * blocks/plumbing/mixers
 *
 * GROHE mixers, shower systems and hygienic showers.
 */
import { S } from '../../core/document.js';
import { TAU, cin } from '../../core/env.js';
import { ringAt, sanCap, sanLoft, sanPipe, seRing } from '../../core/loft.js';
import { libModel, libModelInfo, libModelPut, libModelReady, skinPut } from '../catalog/index.js';
import { commandsState, endCmd } from '../commands/index.js';
import { esc, hexOk } from '../uikit/index.js';
import { CHR, FIXK } from './fixtures.js';
import { mixLibPut, mixLibReady } from './mixers-models.js';
import { SANDEF, SANF, SANLIB0, SAN_CATS, sanAll, sanInfoHTML, sanM, wallFinishAt } from './sanitary-lib.js';

/* GROHE mixers, shower systems and hygienic showers
   Only real catalogue items: every selectable variant is an existing
   article with its price (KZT, shop.grohe.kz unless noted).
   Local axes: x along the wall, y out of the wall (0 = finished face), z from finished floor. */
const SRC_KZ = 'shop.grohe.kz',
  SRC_RU = '≈ по цене в РФ, сверить в KZ';
export const MIX_NOTE =
  'Высоты и вылеты — по карточкам моделей (Essence: S/M/L по 24171/24173/24174, XL — 32901001). Высота установки, отступы и подводка — монтажные значения, задаются здесь.';
export const SHS_NOTE =
  'Состав наборов — строго по производителю. Высота стойки и расположение выводов — монтажные значения: сверяйте с инструкцией модели.';
Object.assign(SAN_CATS, { mix: 'Смесители для раковины', shs: 'Душевые системы', hyg: 'Гигиенические души' });
SANLIB0.push(
  // ---------- basin mixers ----------
  {
    id: 'grohe-essence-deck',
    cat: 'mix',
    brand: 'GROHE',
    series: 'Essence',
    mount: 'deck',
    ctrl: '1',
    style: 'round',
    name: 'GROHE Essence однорычажный на раковину',
    sizes: [
      { k: 'S', art: '23589001', price: 109500, src: SRC_KZ, H: 174, spH: 102, reach: 116, n: 'S-size, донный клапан' },
      {
        k: 'M',
        art: '23798001',
        price: 127000,
        src: SRC_KZ,
        H: 193,
        spH: 160,
        reach: 114,
        n: 'M-size, нажимной донный клапан'
      },
      {
        k: 'L',
        art: '23799001',
        price: 143400,
        src: SRC_KZ,
        H: 244,
        spH: 211,
        reach: 127,
        n: 'L-size, нажимной донный клапан'
      },
      {
        k: 'XL',
        art: '32901001',
        price: 194200,
        src: SRC_KZ,
        H: 364,
        spH: 322,
        reach: 179,
        n: 'XL-size, для накладной раковины'
      }
    ],
    def: 'M',
    feats: [
      'Керамический картридж 28 мм (SilkMove), расход 5,7 л/мин',
      'Высота подбирается по размеру S/M/L/XL — только существующие модели',
      'XL — для накладной (отдельностоящей) раковины',
      'Подключение гибкими шлангами 3/8″ к угловым вентилям'
    ]
  },
  {
    id: 'grohe-eurosmart-cosmo-3h',
    cat: 'mix',
    brand: 'GROHE',
    series: 'Eurosmart Cosmopolitan',
    mount: 'deck3',
    ctrl: '2',
    style: 'round',
    name: 'GROHE Eurosmart Cosmopolitan двухвентильный на 3 отверстия',
    sizes: [
      {
        k: '—',
        art: '20187000',
        price: 160000,
        src: SRC_RU,
        H: 107,
        spH: 80,
        reach: 89,
        n: 'на 3 отверстия, с донным клапаном'
      }
    ],
    def: '—',
    feats: [
      'Два рычага — отдельно горячая и холодная вода',
      'Монтаж на 3 отверстия (излив по центру, вентили по бокам)',
      'Цена в Казахстане не найдена — оценка по рознице РФ'
    ]
  },
  {
    id: 'grohe-eurocube-wall',
    cat: 'mix',
    brand: 'GROHE',
    series: 'Eurocube',
    mount: 'wall',
    ctrl: '1',
    style: 'cube',
    name: 'GROHE Eurocube настенный (скрытый монтаж)',
    sizes: [
      { k: '—', art: '19895000', price: 182400, src: SRC_KZ, reach: 171, cc: 110, n: 'внешняя часть, 2 отверстия' }
    ],
    def: '—',
    body: { art: '23200000', price: 166300, n: 'Скрытая часть смесителя, универсальная (23200000)' },
    feats: [
      'Вылет излива 171 мм, межосевое 110 мм',
      'Нужна скрытая часть 23200000 (166 300 ₸) — закладывается до отделки',
      'Расход 5,7 л/мин'
    ]
  },
  // ---------- exposed shower systems ----------
  {
    id: 'grohe-tempesta-250',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Tempesta System 250',
    mount: 'exposed',
    name: 'GROHE Tempesta System 250 (накладная)',
    riser: 1000,
    arm: 390,
    hose: 1750,
    head: { d: 250, n: 'Tempesta 250 (Rain)' },
    hand: { d: 110, n: 'Tempesta 110 (Rain, Jet)' },
    variants: [
      { k: '26670001', n: 'с термостатом, круглая', ctrl: 'thermo', shape: 'round', price: 208800 },
      { k: '26673001', n: 'с однорычажным смесителем, круглая', ctrl: 'lever', shape: 'round', price: 200000 },
      { k: '26689001', n: 'Cube, с термостатом', ctrl: 'thermo', shape: 'cube', price: 231900 },
      { k: '26692001', n: 'Cube, с однорычажным смесителем', ctrl: 'lever', shape: 'cube', price: 200000 },
      {
        k: '26691001',
        n: 'Cube, с термостатом для ванны (с изливом)',
        ctrl: 'thermo',
        bath: true,
        shape: 'cube',
        price: 318100
      }
    ],
    feats: [
      'Кронштейн 390 мм, поворотный',
      'Термостат: картридж TurboStat, SafeStop 38 °C, Aquadimmer',
      'Шланг Rotaflex TwistStop 1750 мм',
      'Расход 8,5 л/мин (3 бар) — для термостата'
    ]
  },
  {
    id: 'grohe-euphoria-260',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Euphoria System 260',
    mount: 'exposed',
    name: 'GROHE Euphoria System 260 (накладная)',
    riser: 1000,
    arm: 450,
    hose: 1750,
    head: { d: 260, n: 'Euphoria 260 (Rain, SmartRain, Jet)' },
    hand: { d: 110, n: 'Euphoria 110 Massage' },
    variants: [
      { k: '27296003', n: 'с термостатом', ctrl: 'thermo', shape: 'round', price: 318600 },
      { k: '27473002', n: 'с однорычажным смесителем', ctrl: 'lever', shape: 'round', price: 321100 },
      { k: '27421002', n: 'с переключателем, без смесителя', ctrl: 'div', shape: 'round', price: 230300 },
      {
        k: '27475002',
        n: 'с термостатом для ванны (с изливом)',
        ctrl: 'thermo',
        bath: true,
        shape: 'round',
        price: 402000
      }
    ],
    feats: [
      'Кронштейн 450 мм, шаровой шарнир ±15°',
      'Верхний душ 7,5 л/мин, ручной 11 л/мин (3 бар)',
      'Шланг Silverflex 1750 мм',
      'Термостат TurboStat, SafeStop 38 °C, SafeStop Plus 43 °C',
      'Вариант с переключателем ставится к отдельному смесителю'
    ]
  },
  {
    id: 'grohe-tempesta-cosmo-210',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Tempesta Cosmopolitan System 210',
    mount: 'exposed',
    name: 'GROHE Tempesta Cosmopolitan System 210 (накладная)',
    riser: 1000,
    arm: 390,
    hose: 1750,
    head: { d: 210, n: 'Tempesta 210 (Rain)' },
    hand: { d: 100, n: 'Tempesta Cosmopolitan 100 (Rain, Jet)' },
    variants: [{ k: '27922001', n: 'с термостатом', ctrl: 'thermo', shape: 'round', price: 216400 }],
    feats: [
      'Кронштейн 390 мм, поворотный, шарнир ±15°',
      'Термостат TurboStat с Aquadimmer',
      'Шланг Rotaflex TwistStop 1750 мм'
    ]
  },
  {
    id: 'grohe-vitalio-joy-260',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Vitalio Joy System 260',
    mount: 'exposed',
    name: 'GROHE Vitalio Joy System 260 (накладная)',
    riser: 1000,
    arm: 450,
    hose: 1750,
    head: { d: 260, n: 'Vitalio Joy 260 (Rain, SmartRain, Jet)' },
    hand: { d: 110, n: 'Vitalio Joy 110 Massage' },
    variants: [{ k: '27298003', n: 'с термостатом', ctrl: 'thermo', shape: 'round', price: 347000 }],
    feats: [
      'Кронштейн 450 мм, шарнир ±15°',
      'Ограничитель расхода 9,5 л/мин',
      'Шланг VitalioFlex Silver 1750 мм, TwistStop'
    ]
  },
  {
    id: 'grohe-euphoria-smartcontrol-310',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Euphoria SmartControl System 310 Duo',
    mount: 'exposed',
    name: 'GROHE Euphoria SmartControl 310 Duo (накладная)',
    riser: 1000,
    arm: 450,
    hose: 1750,
    head: { d: 310, n: 'Rainshower SmartActive 310 (PureRain, ActiveRain)' },
    hand: { d: 110, n: 'Euphoria 110 Massage' },
    variants: [
      { k: '26507000', n: 'круглая', ctrl: 'smart', shape: 'round', price: 602200 },
      { k: '26508000', n: 'Cube', ctrl: 'smart', shape: 'cube', price: 669000 }
    ],
    feats: [
      'Кнопки SmartControl: нажать — вкл/выкл, повернуть — напор',
      'Полочка EasyReach на термостате',
      'Верхний душ до 20 л/мин (3 бар)',
      'Кронштейн 450 мм, шланг Silverflex 1750 мм'
    ]
  },
  // ---------- concealed shower sets (Rapido SmartBox) ----------
  {
    id: 'grohe-smartbox-sets',
    cat: 'shs',
    brand: 'GROHE',
    series: 'Наборы с Rapido SmartBox',
    mount: 'concealed',
    name: 'GROHE встраиваемые душевые наборы (Rapido SmartBox 35604)',
    variants: [
      {
        k: '25290000',
        n: 'BauEdge: однорычажный + Tempesta 250',
        ctrl: 'lever',
        shape: 'round',
        price: 315600,
        arm: 380,
        head: { d: 250, n: 'Tempesta 250 (26668)' },
        hand: { d: 110, n: 'Tempesta 110 (27597)' },
        hose: 1500,
        comp: [
          'Смеситель скрытого монтажа BauEdge с переключателем на 2 выхода (24162)',
          'Rapido SmartBox ½″ (35604)',
          'Верхний душ Tempesta 250 с кронштейном 380 мм (26668)',
          'Ручной душ Tempesta 110 (27597)',
          'Подключение шланга с держателем (28679)',
          'Шланг Rotaflex 1500 мм (28409)'
        ]
      },
      {
        k: '25289000',
        n: 'Eurocube: однорычажный + Tempesta 250 Cube',
        ctrl: 'lever',
        shape: 'cube',
        price: 364700,
        arm: 380,
        head: { d: 250, n: 'Tempesta 250 Cube (26687)' },
        hand: { d: 0, stick: true, n: 'Euphoria Cube Stick (27698)' },
        hose: 1500,
        comp: [
          'Смеситель скрытого монтажа Eurocube с переключателем на 2 выхода (24062)',
          'Rapido SmartBox ½″ (35604)',
          'Верхний душ Tempesta 250 Cube с кронштейном 380 мм (26687)',
          'Ручной душ Euphoria Cube Stick (27698)',
          'Подключение шланга с держателем (26370)',
          'Шланг Rotaflex 1500 мм (28409)'
        ]
      },
      {
        k: '34872000',
        n: 'Grohtherm термостат + Tempesta 250',
        ctrl: 'thermo',
        shape: 'round',
        price: 497000,
        arm: 380,
        head: { d: 250, n: 'Tempesta 250 (26668)' },
        hand: { d: 110, n: 'Tempesta 110 (27597)' },
        hose: 1500,
        comp: [
          'Термостат скрытого монтажа Grohtherm на 2 выхода, Aquadimmer (24076)',
          'Rapido SmartBox ½″ (35604)',
          'Верхний душ Tempesta 250 с кронштейном 380 мм (26668)',
          'Ручной душ Tempesta 110 (27597)',
          'Подключение шланга с держателем (28679)',
          'Шланг Rotaflex 1500 мм (28409)'
        ]
      },
      {
        k: '25287000',
        n: 'Essence: однорычажный + Rainshower Mono 310',
        ctrl: 'lever',
        shape: 'round',
        price: 508800,
        arm: 422,
        head: { d: 310, n: 'Rainshower Mono 310' },
        hand: { d: 130, n: 'Rainshower SmartActive 130' },
        hose: 1500,
        comp: [
          'Смеситель скрытого монтажа Essence с переключателем на 2 выхода (24167)',
          'Rapido SmartBox ½″ (35604)',
          'Верхний душ Rainshower Mono 310 с кронштейном 422 мм',
          'Ручной душ Rainshower SmartActive 130',
          'Подключение шланга с держателем (26658)',
          'Шланг Silverflex 1500 мм'
        ]
      },
      {
        k: '34869000',
        n: 'Grohtherm термостат + Rainshower Mono 310',
        ctrl: 'thermo',
        shape: 'round',
        price: 613200,
        arm: 422,
        head: { d: 310, n: 'Rainshower Mono 310 (26557)' },
        hand: { d: 0, stick: true, n: 'Euphoria Cosmopolitan Stick (27367)' },
        hose: 1500,
        comp: [
          'Термостат скрытого монтажа Grohtherm на 2 выхода, Aquadimmer (24076)',
          'Rapido SmartBox ½″ (35604)',
          'Верхний душ Rainshower Mono 310 (26557) с кронштейном 422 мм (26146)',
          'Ручной душ Euphoria Cosmopolitan Stick (27367)',
          'Подключение шланга с держателем (26658)',
          'Шланг Silverflex 1500 мм (28364)'
        ]
      },
      {
        k: 'smartcontrol-3',
        art: 'уточнить',
        n: 'Grohtherm SmartControl, 3 кнопки, квадратная накладка + Rapido SmartBox',
        ctrl: 'smart',
        shape: 'cube',
        out3: true,
        model: 'grohe-smartcontrol-3',
        price: 0,
        arm: 380,
        head: { d: 250, n: 'Tempesta 250 Cube (26687)' },
        hand: { d: 0, stick: true, n: 'Euphoria Cube Stick (27698)' },
        hose: 1500,
        comp: [
          'Термостат скрытого монтажа Grohtherm SmartControl на 3 выхода, квадратная накладка (3 кнопки)',
          'Rapido SmartBox ½″ (35600): три выхода ½″, два подвода ½″ снизу, глубина в стене ≈100 мм',
          'Верхний душ Tempesta 250 Cube с кронштейном 380 мм (26687)',
          'Ручной душ Euphoria Cube Stick (27698)',
          'Подключение шланга с держателем (26370)',
          'Шланг Rotaflex 1500 мм (28409)',
          '3-й выход ½″ (излив / форсунки) — свободен, закрыт заглушкой'
        ]
      }
    ],
    feats: [
      'Скрытая часть Rapido SmartBox ½″ — закладывается в стену до отделки',
      'Переключение верхний / ручной душ — на смесителе (термостате)',
      'В наборах — регулятор расхода 9,5 л/мин'
    ]
  },
  // ---------- hygienic showers ----------
  {
    id: 'grohe-hyg-sets',
    cat: 'hyg',
    brand: 'GROHE',
    series: 'Гигиенические души',
    name: 'GROHE гигиенические души и наборы',
    variants: [
      {
        k: '26358000',
        n: 'Tempesta-F Trigger Spray 30 + нажимной запорный вентиль, шланг 1000',
        type: 'valve',
        price: 76100,
        src: SRC_KZ,
        hose: 1000,
        head: 'tempesta',
        model: 'daniel-oasis-douche'
      },
      {
        k: '26840000',
        n: 'Rainshower Aqua + угловой вентиль, шланг 1000',
        type: 'valve',
        price: 124700,
        src: SRC_KZ,
        hose: 1000,
        head: 'aqua',
        model: 'daniel-oasis-douche'
      },
      {
        k: '26841000',
        n: 'Rainshower Aqua + угловой вентиль, шланг 1250',
        type: 'valve',
        price: 126800,
        src: SRC_KZ,
        hose: 1250,
        head: 'aqua',
        model: 'daniel-oasis-douche'
      },
      {
        k: '26332000',
        n: 'Sena Trigger Spray 35 + запорный вентиль',
        type: 'valve',
        price: 125400,
        src: SRC_KZ,
        hose: 1250,
        head: 'sena',
        model: 'daniel-oasis-douche'
      },
      {
        k: '231242433',
        n: 'Eurosmart S: смеситель для раковины + гигиенический душ с настенным держателем (чёрный матовый)',
        type: 'combo',
        price: 104700,
        src: SRC_KZ,
        hose: 1250,
        head: 'tempesta',
        color: '#2b2d30'
      },
      {
        k: '124898',
        n: 'BauEdge: смеситель скрытого монтажа + гигиенический душ, шланг 1250',
        type: 'concealed',
        price: 110000,
        src: SRC_RU,
        hose: 1250,
        head: 'tempesta',
        model: 'grohe-bauedge-28343-28628'
      }
    ],
    feats: [
      'Вентильные наборы: подключение к ХВС (или к смешанной воде от термостата)',
      'Комбинированный набор Eurosmart — от смесителя раковины',
      'BauEdge — скрытый однорычажный смеситель, ГВС + ХВС'
    ]
  }
);
Object.assign(SANDEF, { mix: 'grohe-essence-deck', shs: 'grohe-euphoria-260', hyg: 'grohe-hyg-sets' });

/* ---- small geometry helpers ---- */
function ringPlane(c, u, v, r, N) {
  const o = [];
  for (let i = 0; i < N; i++) {
    const t = (i / N) * TAU,
      a = Math.cos(t) * r,
      b = Math.sin(t) * r;
    o.push([c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, c[2] + u[2] * a + v[2] * b]);
  }
  return o;
}
function discY(mb, x, y0, y1, z, r, col, N) {
  const A = ringPlane([x, y0, z], [1, 0, 0], [0, 0, 1], r, N || 24),
    B = ringPlane([x, y1, z], [1, 0, 0], [0, 0, 1], r, N || 24);
  sanLoft(mb, [A, B], col, true, true);
}
function discX(mb, x0, x1, y, z, r, col, N) {
  const A = ringPlane([x0, y, z], [0, 1, 0], [0, 0, 1], r, N || 24),
    B = ringPlane([x1, y, z], [0, 1, 0], [0, 0, 1], r, N || 24);
  sanLoft(mb, [A, B], col, true, true);
}
function showerHead(mb, cx, cy, z, d, shape, col) {
  const N = shape === 'cube' ? 32 : 40,
    n = shape === 'cube' ? 10 : 2;
  const top = seRing(cx, cy, d / 2, d / 2, n, n, z, N),
    mid = seRing(cx, cy, d / 2, d / 2, n, n, z - 10, N),
    bot = seRing(cx, cy, d / 2 - 4, d / 2 - 4, n, n, z - 14, N);
  mb.smooth(true);
  sanLoft(mb, [top, mid, bot], col, true, false);
  mb.smooth(false);
  mb.tag('Лейка: форсунки');
  sanCap(mb, ringAt(bot, z - 14.5), '#8a9199');
}
function handShower(mb, base, dir, len, hd, col, stick) {
  // base: grip bottom point, dir: unit vector along grip
  const tip = base.map((v, i) => v + dir[i] * len);
  if (stick) {
    mb.tube(base, tip, 15, col, 18);
    sanCap(mb, ringPlane(tip, [1, 0, 0], cross3([1, 0, 0], dir), 15, 18), '#8a9199');
    return;
  }
  mb.tube(base, tip, 13, col, 16);
  const u = [1, 0, 0],
    w = norm3(cross3(dir, u));
  const hc = tip.map((v, i) => v + (dir[i] * hd) / 2);
  const A = ringPlane(
      hc.map((v, i) => v - w[i] * 8),
      u,
      dir,
      hd / 2,
      28
    ),
    B = ringPlane(
      hc.map((v, i) => v + w[i] * 12),
      u,
      dir,
      hd / 2,
      28
    );
  mb.smooth(true);
  sanLoft(mb, [A, B], col, true, true);
  mb.smooth(false);
}
export const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm3 = a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return a.map(v => v / l);
  };
function hoseLoop(mb, A, B, drop, col) {
  const lo = Math.min(A[2], B[2]) - drop;
  sanPipe(
    mb,
    [A, [A[0], A[1] + 30, lo + 60], [(A[0] + B[0]) / 2, Math.max(A[1], B[1]) + 40, lo], [B[0], B[1] + 30, lo + 60], B],
    6,
    col || '#c4c8cc',
    70,
    8
  );
}
function priceTxt(p) {
  return p ? Math.round(p).toLocaleString('ru-RU') + ' ₸' : '—';
}

/* ---- basin mixers ---- */
function mixSize(M, k) {
  return M.sizes.find(s => s.k === k) || M.sizes.find(s => s.k === M.def) || M.sizes[0];
}
function drawDeckMixer(mb, M, Z, x0, y0, dz, col) {
  const c = col || CHR;
  if (M.ctrl === '2') {
    mb.tag('Излив');
    mb.cyl(x0, y0, dz, dz + Z.H - 18, 20, c, 22);
    sanPipe(
      mb,
      [
        [x0, y0, dz + Z.H - 28],
        [x0, y0 + Z.reach, dz + Z.H - 28],
        [x0, y0 + Z.reach, dz + Z.spH]
      ],
      10,
      c,
      22,
      12
    );
    mb.tag('Вентили (ГВС / ХВС)');
    for (const s of [-1, 1]) {
      mb.cyl(x0 + s * 100, y0, dz, dz + 55, 21, c, 20);
      mb.obox([x0 + s * 100, y0, dz + 58], [x0 + s * 100, y0 + 62, dz + 64], 12, 8, c);
      mb.tag('Маркировка');
      mb.cyl(x0 + s * 100, y0, dz + 55, dz + 57, 8, s < 0 ? '#d64545' : '#3b7ddd', 12);
      mb.tag('Вентили (ГВС / ХВС)');
    }
    return;
  }
  const spZ = Math.max(Z.spH + 22, Math.min(Z.spH + 30, Z.H - 30)),
    bodyTop = Math.max(Z.H - 40, spZ + 12);
  mb.tag('Корпус смесителя');
  if (M.style === 'cube') mb.box(x0 - 22, y0 - 22, dz, x0 + 22, y0 + 22, bodyTop, c);
  else {
    mb.smooth(true);
    mb.cyl(x0, y0, dz, dz + 6, 29, c, 28);
    mb.cyl(x0, y0, dz + 6, dz + bodyTop, 24, c, 28);
    mb.smooth(false);
  }
  mb.tag('Излив');
  if (M.style === 'cube') mb.obox([x0, y0, dz + spZ], [x0, y0 + Z.reach + 8, dz + spZ], 26, 16, c);
  else
    sanPipe(
      mb,
      [
        [x0, y0, dz + spZ],
        [x0, y0 + Z.reach, dz + spZ],
        [x0, y0 + Z.reach, dz + Z.spH]
      ],
      11,
      c,
      26,
      14
    );
  mb.tag('Аэратор');
  mb.cyl(x0, y0 + Z.reach, dz + Z.spH - 3, dz + Z.spH + 3, 12, '#8a9199', 14);
  mb.tag('Рычаг');
  mb.obox([x0, y0 + 4, dz + bodyTop + 4], [x0, y0 - 78, dz + Math.min(Z.H, bodyTop + 22)], 14, 8, c);
}
function drawWallMixer(mb, M, Z, x0, z, col) {
  const c = col || CHR,
    cc = Z.cc || 110;
  mb.tag('Скрытая часть смесителя (23200000)');
  mb.box(x0 - 90, -90, z - 70, x0 + 90, -12, z + 70, '#7a828c');
  mb.tag('Накладки');
  for (const s of [-1, 1]) mb.box(x0 + (s * cc) / 2 - 34, 0, z - 34, x0 + (s * cc) / 2 + 34, 8, z + 34, c);
  mb.tag('Рычаг');
  mb.box(x0 - cc / 2 - 12, 8, z - 12, x0 - cc / 2 + 12, 40, z + 12, c);
  mb.obox([x0 - cc / 2, 30, z + 8], [x0 - cc / 2, 30, z + 70], 16, 10, c);
  mb.tag('Излив');
  mb.obox([x0 + cc / 2, 8, z], [x0 + cc / 2, Z.reach, z], 30, 14, c);
  mb.tag('Аэратор');
  mb.box(x0 + cc / 2 - 12, Z.reach - 26, z - 10, x0 + cc / 2 + 12, Z.reach - 6, z - 6, '#8a9199');
}
export function mixerGeo(e, c) {
  c = c || e.cfg || {};
  const M = sanM(c.mixModel || c.model, 'mix');
  const Z = mixSize(M, c.mixSize || c.size);
  return { M, Z };
}
function mixerPortsAt(M, Z, x0, deck, wz) {
  if (M.mount === 'wall')
    return [
      { s: 'gvs', d: 20, x: x0 - 40, y: -50, z: wz - 70, n: 'ГВС ½″ (скрытая часть)' },
      { s: 'hvs', d: 20, x: x0 + 40, y: -50, z: wz - 70, n: 'ХВС ½″ (скрытая часть)' }
    ];
  return [
    { s: 'gvs', d: 16, x: x0 - 80, y: 0, z: deck - 300, n: 'ГВС ½″, угловой вентиль' },
    { s: 'hvs', d: 16, x: x0 + 80, y: 0, z: deck - 300, n: 'ХВС ½″, угловой вентиль' }
  ];
}
function drawMixerFull(mb, M, Z, x0, y0, deck, wz, col) {
  const own = 'mix.' + M.id;
  if (M.mount === 'wall') {
    if (M.lib && libModel(M.lib)) {
      mb.tag('Скрытая часть смесителя');
      mb.box(x0 - 90, -90, wz - 70, x0 + 90, -12, wz + 70, '#7a828c');
      mixLibPut(mb, M, (x, y, z) => [x0 + x, y, wz + z]);
    } else if (!skinPut(mb, own, (x, y, z) => [x0 - x, -y, wz + z], M.n || 'Смеситель', col || CHR))
      drawWallMixer(mb, M, Z, x0, wz, col);
    return;
  }
  if (!(M.lib && mixLibPut(mb, M, (x, y, z) => [x0 + x, y0 + y, deck + z])))
    if (!skinPut(mb, own, (x, y, z) => [x0 - x, y0 - y, deck + z], M.n || 'Смеситель', col || CHR))
      drawDeckMixer(mb, M, Z, x0, y0, deck, col);
  mb.tag('Угловые вентили и подводка');
  for (const s of [-1, 1]) {
    const vx = x0 + s * 80;
    mb.box(vx - 12, 0, deck - 312, vx + 12, 34, deck - 288, CHR);
    mb.cyl(vx, 34, deck - 305, deck - 295, 10, s < 0 ? '#d64545' : '#3b7ddd', 10);
    sanPipe(
      mb,
      [
        [vx, 30, deck - 300],
        [x0 + s * (M.ctrl === '2' ? 100 : 10), y0, deck - 150],
        [x0 + s * (M.ctrl === '2' ? 100 : 10), y0, deck - 5]
      ],
      5,
      '#b9bec4',
      50,
      8
    );
  }
}
function mixRows(M, Z) {
  return [
    ['Модель', `${M.name} · ${Z.n || ''}`],
    ['Артикул', `${Z.art} · ${priceTxt(Z.price)}${Z.src && Z.src !== SRC_KZ ? ' (' + Z.src + ')' : ''}`],
    ...(Z.spH
      ? [['Размеры', `высота ${Z.H} · излив ${Z.spH} над раковиной · вылет ${Z.reach} мм`]]
      : [['Размеры', `вылет ${Z.reach} мм, межосевое ${Z.cc} мм`]]),
    ['Управление', M.ctrl === '2' ? 'двухвентильный (2 рычага)' : 'однорычажный'],
    ...(M.body ? [['Скрытая часть', `${M.body.n} · ${priceTxt(M.body.price)}`]] : [])
  ];
}
function mixSizeOpts(M) {
  return M.sizes.map(s => [
    s.k,
    s.spH ? `${s.k} — излив ${s.spH}, H ${s.H} · ${s.art}` : `${s.art} · вылет ${s.reach}`
  ]);
}
FIXK.mixer = {
  n: 'Смеситель для раковины (модель)',
  cat: 3,
  cfg: () => ({ model: SANDEF.mix, size: '', deck: 850, dy: 90, z: 1050, col: '' }),
  ports: e => {
    const { M, Z } = mixerGeo(e);
    return mixerPortsAt(M, Z, 0, e.cfg.deck, e.cfg.z);
  },
  k3: e => mixLibReady(mixerGeo(e).M.lib ? mixerGeo(e).M : null),
  plan: e => {
    const { M, Z } = mixerGeo(e),
      c = e.cfg;
    if (M.mount === 'wall')
      return [
        {
          poly: [
            [-(Z.cc || 110) / 2 - 34, 0],
            [(Z.cc || 110) / 2 + 34, 0],
            [(Z.cc || 110) / 2 + 34, 8],
            [-(Z.cc || 110) / 2 - 34, 8]
          ]
        },
        {
          poly: [
            [(Z.cc || 110) / 2, 0],
            [(Z.cc || 110) / 2, Z.reach]
          ],
          open: true
        }
      ];
    return [
      { circ: [0, c.dy, 25] },
      {
        poly: [
          [0, c.dy],
          [0, c.dy + Z.reach]
        ],
        open: true
      },
      ...(M.ctrl === '2' ? [{ circ: [-100, c.dy, 21] }, { circ: [100, c.dy, 21] }] : [])
    ];
  },
  build(mb, e) {
    const { M, Z } = mixerGeo(e),
      c = e.cfg;
    drawMixerFull(mb, M, Z, 0, c.dy, c.deck, c.z, hexOk(c.col) ? c.col : null);
  },
  panel: e => {
    const { M, Z } = mixerGeo(e);
    return [
      ['Модель', 'cfg.model', 's', sanAll('mix').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])],
      ...(M.sizes.length > 1 ? [['Размер (высота)', 'cfg.size', 's', mixSizeOpts(M)]] : []),
      ...(M.mount === 'wall'
        ? [['Высота оси излива от пола', 'cfg.z', 'n']]
        : [
            ['Верх раковины / столешницы', 'cfg.deck', 'n'],
            ['Ось смесителя от стены', 'cfg.dy', 'n']
          ]),
      ['Цвет (пусто — хром)', 'cfg.col', 'c'],
      [
        'Отметки',
        esc(
          M.mount === 'wall'
            ? `излив +${e.cfg.z}, скрытая часть в стене`
            : `излив +${e.cfg.deck + Z.spH} от пола (${Z.spH} над раковиной), вентили +${e.cfg.deck - 300}`
        ),
        'r'
      ],
      ['', '<button class="btn" data-sanlib="mix">Каталог моделей…</button>', 'r']
    ];
  },
  info: e => {
    const { M, Z } = mixerGeo(e);
    return ['Характеристики модели', M.series, sanInfoHTML(mixRows(M, Z), M.feats, MIX_NOTE)];
  },
  spec: e => {
    const { M, Z } = mixerGeo(e);
    return [
      // a variant whose article is not known yet (Tecturis) is told apart by its record, not by the article
      Z.art === 'уточнить'
        ? ['mx:' + M.id, `Смеситель для раковины ${M.name}, артикул уточнить`]
        : ['mx:' + Z.art, `Смеситель для раковины ${M.brand} ${M.series} ${Z.k !== '—' ? Z.k + '-size ' : ''}${Z.art}`],
      ...(M.body ? [['mb:' + M.body.art, M.body.n]] : []),
      ...(M.mount !== 'wall' ? [['mav', 'Кран угловой ½″ × 3/8″', 2]] : [])
    ];
  }
};

/* ---- shower systems ---- */
/** The article shown for a set variant: V.art (e.g. «уточнить» while the article is unknown) or its key V.k. */
const vArt = V => V.art || V.k;
/** Length of the stub of the third output of the SmartBox from its side (mm): the connection point lies at its end. */
const SHS_OUT3 = 45;
/**
 * Hidden body (Rapido SmartBox) of a concealed set in the local axes of the item: { hw (half width), lo / hi (z from the axis of the
 * mixer), depth (into the wall from the finished face), model (the manufacturer model or '') }. A variant with a model takes the box
 * from the database record of the model (the buried part, tools/models.js «embed»), the others use the generic 190 × 230 × 100.
 */
function shsBox(V) {
  const em = V.model ? (libModelInfo(V.model) || {}).embed : null;
  if (em) return { hw: em.box[3], lo: em.box[2], hi: em.box[5], depth: em.depth, model: V.model };
  return { hw: 95, lo: -115, hi: 115, depth: 100, model: '' };
}
/** Geometry of a shower system item: model M, variant V, heights, shape and the hidden body bx (concealed sets). */
export function shsGeo(e) {
  const c = e.cfg || {};
  const M = sanM(c.model, 'shs');
  const V = M.variants.find(v => v.k === c.v) || M.variants[0];
  const conc = M.mount === 'concealed';
  const head = V.head || M.head,
    hand = V.hand || M.hand,
    arm = V.arm || M.arm,
    hose = V.hose || M.hose;
  const z = +c.z || (conc ? 1050 : 1000);
  return {
    M,
    V,
    c,
    conc,
    head,
    hand,
    arm,
    hose,
    z,
    zt: z + (+c.riser || M.riser || 1000),
    headZ: +c.headZ || 2150,
    outX: c.outX ?? 260,
    shape: V.shape || 'round',
    bx: shsBox(V),
    ft: conc && V.model ? wallFinishAt(e, (e.z || 0) + z) : 0
  };
}
function buildShsExposed(mb, g) {
  const { V, z, zt, arm, head, hand, shape } = g,
    y = 70,
    cube = shape === 'cube',
    C_ = CHR;
  mb.tag('Эксцентрики и отражатели');
  for (const s of [-1, 1]) {
    mb.tube([s * 75, 0, z], [s * 75, y, z], 10, C_, 12);
    discY(mb, s * 75, 0, 10, z, 26, C_);
  }
  const bar = (x0, x1, r) => {
    if (cube) mb.obox([x0, y, z], [x1, y, z], r * 2, r * 2, C_);
    else discX(mb, x0, x1, y, z, r, C_, 28);
  };
  if (V.ctrl === 'thermo' || V.ctrl === 'smart') {
    const L = V.ctrl === 'smart' ? 210 : 165;
    mb.tag(V.ctrl === 'smart' ? 'Термостат SmartControl' : 'Термостат');
    bar(-L, L, 30);
    mb.tag('Рукоятки');
    discX(mb, -L - 42, -L, y, z, 32, C_);
    discX(mb, L, L + 42, y, z, 32, C_);
    if (V.ctrl === 'smart') {
      mb.tag('Кнопки SmartControl');
      for (const x of [-70, 0]) discY(mb, x, y + 28, y + 40, z, 18, '#d9dde2');
      mb.tag('Полочка EasyReach');
      mb.box(-L - 20, y - 10, z + 32, L + 20, y + 130, z + 42, C_);
    }
  } else if (V.ctrl === 'lever') {
    mb.tag('Однорычажный смеситель');
    bar(-95, 95, 27);
    mb.tag('Рычаг');
    mb.obox([0, y, z + 26], [0, y + 80, z + 40], 14, 8, C_);
  } else {
    mb.tag('Переключатель');
    mb.cyl(0, y, z - 20, z + 30, 20, C_, 20);
    mb.obox([0, y, z + 30], [0, y + 45, z + 38], 12, 8, C_);
  }
  if (V.bath) {
    mb.tag('Излив для ванны');
    sanPipe(
      mb,
      [
        [0, y, z - 28],
        [0, y, z - 70],
        [0, y + 170, z - 70]
      ],
      15,
      C_,
      40,
      14
    );
  }
  mb.tag('Душевая штанга');
  const rz = V.ctrl === 'div' ? z + 30 : z + 30;
  if (cube) mb.obox([0, y, rz], [0, y, zt], 22, 22, C_);
  else mb.tube([0, y, rz], [0, y, zt], 12, C_, 16);
  mb.tag('Настенный кронштейн штанги');
  mb.tube([0, 0, zt - 120], [0, y, zt - 120], 8, C_, 10);
  discY(mb, 0, 0, 8, zt - 120, 24, C_);
  mb.tag('Кронштейн верхнего душа');
  if (cube) mb.obox([0, y, zt], [0, y + arm, zt], 22, 12, C_);
  else
    sanPipe(
      mb,
      [
        [0, y, zt - 30],
        [0, y, zt],
        [0, y + arm, zt]
      ],
      10,
      C_,
      40,
      14
    );
  mb.tag('Верхний душ');
  mb.cyl(0, y + arm, zt - 24, zt, 12, C_, 12);
  showerHead(mb, 0, y + arm, zt - 24, head.d, shape, C_);
  mb.tag('Держатель ручного душа (бегунок)');
  const hz = z + 620;
  mb.box(-22, y - 18, hz - 30, 22, y + 40, hz + 30, C_);
  mb.tag('Ручной душ');
  handShower(mb, [0, y + 40, hz - 40], norm3([0, 0.32, 1]), 190, hand.d || 110, C_, hand.stick || (cube && !hand.d));
  mb.tag('Шланг');
  hoseLoop(mb, [V.ctrl === 'div' ? 0 : 40, y, z - 30], [0, y + 52, hz - 48], 420);
}
function buildShsConcealed(mb, g) {
  const { V, z, headZ, head, hand, shape, outX, bx } = g,
    F = g.ft, // finish of the wall in front of the face (a set with a model stands on the finished surface)
    arm = g.arm + F,
    cube = shape === 'cube',
    C_ = CHR;
  const mdl = bx.model ? libModel(bx.model) : null;
  if (mdl) {
    // the plate, the buttons, the knob and the hidden body of the model: the centre of the plate on the axis of the mixer,
    // the back of the plate on the finished surface (y = F, the finish of the wall at the place)
    libModelPut(mb, mdl, ['box', 'plate', 'screws', 'buttons', 'knob'], (x, y, zz) => [x, y + F, z + zz]);
  } else if (V.ctrl === 'smart') {
    mb.tag('Rapido SmartBox (скрытая часть)');
    mb.box(-bx.hw, F - bx.depth, z + bx.lo, bx.hw, F - 10, z + bx.hi, '#7a828c');
    mb.tag('Термостат SmartControl (накладка)');
    mb.box(-79, F, z - 79, 79, F + 12, z + 79, C_);
    mb.tag('Кнопки SmartControl');
    for (const x of [-45, 0, 45]) mb.box(x - 17, F + 12, z, x + 17, F + 29, z + 30, '#d9dde2');
    mb.tag('Ручка температуры');
    discY(mb, 0, F + 12, F + 43, z - 40, 24, C_);
  } else {
    mb.tag('Rapido SmartBox (скрытая часть)');
    mb.box(-95, -100, z - 115, 95, -12, z + 115, '#7a828c');
  }
  mb.tag('Скрытая подводка ½″');
  mb.tube([0, -55, z + bx.hi], [0, -55, headZ], 9, '#c9a640', 10);
  mb.tube([0, -55, headZ], [0, F - 2, headZ], 9, '#c9a640', 10);
  mb.tube([bx.hw, -55, z], [outX, -55, z], 9, '#c9a640', 10);
  mb.tube([outX, -55, z], [outX, F - 2, z], 9, '#c9a640', 10);
  if (V.out3) {
    // the third output of the body: a short stub with a plug, the connection point of the set (shsPorts)
    mb.tag('3-й выход SmartBox (заглушка)');
    mb.tube([-bx.hw, -55, z], [-bx.hw - SHS_OUT3, -55, z], 9, '#c9a640', 10);
    mb.tube([-bx.hw - SHS_OUT3, -55, z], [-bx.hw - SHS_OUT3 - 8, -55, z], 11, '#9aa1a9', 10);
  }
  if (!mdl && V.ctrl !== 'smart') {
    mb.tag(V.ctrl === 'thermo' ? 'Термостат Grohtherm (накладка)' : 'Смеситель (накладка)');
    if (cube) mb.box(-79, 0, z - 79, 79, 8, z + 79, C_);
    else discY(mb, 0, 0, 8, z, 79, C_, 40);
    if (V.ctrl === 'thermo') {
      mb.tag('Рукоятки термостата');
      discY(mb, 0, 8, 58, z + 20, 30, C_);
      discY(mb, 0, 8, 26, z - 45, 22, C_);
    } else {
      mb.tag('Рычаг');
      if (cube) mb.box(-14, 8, z - 14, 14, 40, z + 14, C_);
      else discY(mb, 0, 8, 40, z, 16, C_);
      mb.obox([0, 34, z + 10], [0, 34, z + 80], 18, 10, C_);
      mb.tag('Переключатель');
      discY(mb, 0, 8, 22, z - 50, 14, C_);
    }
  }
  mb.tag('Кронштейн верхнего душа');
  if (cube) {
    mb.box(-30, F, headZ - 30, 30, F + 8, headZ + 30, C_);
    mb.obox([0, F + 8, headZ], [0, arm, headZ], 22, 12, C_);
  } else {
    discY(mb, 0, F, F + 8, headZ, 32, C_);
    mb.tube([0, F + 8, headZ], [0, arm, headZ], 11, C_, 14);
  }
  mb.tag('Верхний душ');
  mb.cyl(0, arm - 10, headZ - 22, headZ, 12, C_, 12);
  showerHead(mb, 0, arm - 10, headZ - 22, head.d, shape, C_);
  mb.tag('Подключение шланга с держателем');
  if (cube) mb.box(outX - 28, F, z - 40, outX + 28, F + 8, z + 40, C_);
  else discY(mb, outX, F, F + 8, z, 28, C_);
  mb.box(outX - 14, F + 8, z - 22, outX + 14, F + 34, z - 6, C_);
  mb.box(outX - 20, F + 8, z + 6, outX + 20, F + 48, z + 30, C_);
  mb.tag('Ручной душ');
  handShower(mb, [outX, F + 46, z - 10], norm3([0, 0.18, 1]), hand.stick ? 250 : 180, hand.d || 110, C_, hand.stick);
  mb.tag('Шланг');
  hoseLoop(mb, [outX, F + 30, z - 22], [outX, F + 52, z - 18], 520);
}
function shsPorts(e) {
  const g = shsGeo(e);
  if (g.conc) {
    const ps = [
      { s: 'gvs', d: 20, x: -60, y: -55, z: g.z + g.bx.lo, n: 'ГВС ½″ (Rapido SmartBox)' },
      { s: 'hvs', d: 20, x: 60, y: -55, z: g.z + g.bx.lo, n: 'ХВС ½″ (Rapido SmartBox)' }
    ];
    // the third output of the SmartBox (a set on three outputs): an optional point, free is not a defect (check «fix-ports»)
    if (g.V.out3)
      ps.push({
        s: 'hvs',
        d: 20,
        x: -g.bx.hw - SHS_OUT3,
        y: -55,
        z: g.z,
        out: true,
        opt: true,
        n: '3-й выход (излив / форсунки) ½″, смешанная вода'
      });
    return ps;
  }
  if (g.V.ctrl === 'div')
    return [{ s: 'hvs', d: 20, x: 0, y: 0, z: g.z, n: 'вход смешанной воды ½″ (от отдельного смесителя)' }];
  return [
    { s: 'gvs', d: 20, x: -75, y: 0, z: g.z, n: 'ГВС ½″, эксцентрик 150 мм' },
    { s: 'hvs', d: 20, x: 75, y: 0, z: g.z, n: 'ХВС ½″, эксцентрик 150 мм' }
  ];
}
FIXK.shsys = {
  n: 'Душевая система (модель)',
  cat: 3,
  cfg: () => ({ model: SANDEF.shs, v: '', z: 0, headZ: 2150, outX: 260 }),
  ports: shsPorts,
  k3: e => {
    const g = shsGeo(e);
    return [libModelReady(g.bx.model), g.ft];
  },
  plan: e => {
    const g = shsGeo(e);
    const r = g.head.d / 2,
      cy = g.conc ? g.arm - 10 : 70 + g.arm;
    const hd =
      g.shape === 'cube'
        ? {
            poly: [
              [-r, cy - r],
              [r, cy - r],
              [r, cy + r],
              [-r, cy + r]
            ],
            dash: true
          }
        : { circ: [0, cy, r], dash: true };
    return g.conc
      ? [
          {
            poly: [
              [-79, 0],
              [79, 0],
              [79, g.V.ctrl === 'smart' ? 29 : 8],
              [-79, g.V.ctrl === 'smart' ? 29 : 8]
            ]
          },
          {
            poly: [
              [0, 0],
              [0, cy]
            ],
            open: true,
            dash: true
          },
          hd,
          {
            poly: [
              [g.outX - 28, 0],
              [g.outX + 28, 0],
              [g.outX + 28, 50],
              [g.outX - 28, 50]
            ]
          }
        ]
      : [
          {
            poly: [
              [-210, 0],
              [210, 0],
              [210, 110],
              [-210, 110]
            ]
          },
          {
            poly: [
              [0, 70],
              [0, cy]
            ],
            open: true
          },
          hd
        ];
  },
  build(mb, e) {
    const g = shsGeo(e);
    if (g.conc) buildShsConcealed(mb, g);
    else buildShsExposed(mb, g);
  },
  panel: e => {
    const g = shsGeo(e),
      M = g.M,
      top = g.conc ? g.headZ : g.zt;
    const warn = top - 24 > S.ceil - 80 ? ' · ⚠ лейка упирается в потолок' : '';
    return [
      ['Модель', 'cfg.model', 's', sanAll('shs').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])],
      ['Исполнение (набор)', 'cfg.v', 's', M.variants.map(v => [v.k, `${vArt(v)} · ${v.n} · ${priceTxt(v.price)}`])],
      [g.conc ? 'Ось смесителя от пола' : 'Ось смесителя (эксцентриков) от пола', 'cfg.z', 'n'],
      ...(g.conc
        ? [
            ['Кронштейн верхнего душа от пола', 'cfg.headZ', 'n'],
            ['Вывод шланга: смещение по стене', 'cfg.outX', 'n']
          ]
        : []),
      [
        'Отметки',
        esc(
          g.conc
            ? `смеситель +${g.z} · кронштейн +${g.headZ}, вылет ${g.arm} · низ лейки ≈ +${g.headZ - 24}`
            : `смеситель +${g.z} · кронштейн +${g.zt}, вылет ${g.arm} · низ лейки ≈ +${g.zt - 24}`
        ) + `<b style="color:#f0b45e">${esc(warn)}</b>`,
        'r'
      ],
      ['', '<button class="btn" data-sanlib="shs">Каталог моделей…</button>', 'r']
    ];
  },
  info: e => {
    const g = shsGeo(e),
      M = g.M,
      V = g.V;
    const rows = [
      ['Набор', `${M.brand} ${M.series} · ${vArt(V)}`],
      ['Исполнение', `${V.n} · ${priceTxt(V.price)}`],
      ['Верхний душ', `${g.head.n}, Ø${g.head.d}${g.shape === 'cube' ? ' (квадратный)' : ''}`],
      ['Кронштейн', `${g.arm} мм`],
      ['Ручной душ', g.hand.n],
      ['Шланг', `${g.hose} мм`]
    ];
    return ['Состав и характеристики', vArt(V), sanInfoHTML(rows, [...(V.comp || []), ...M.feats], SHS_NOTE)];
  },
  spec: e => {
    const g = shsGeo(e),
      M = g.M,
      V = g.V;
    return [
      [
        'shs:' + V.k,
        `${g.conc ? 'Душевой набор скрытого монтажа' : 'Душевая система'} ${M.brand} ${g.conc ? V.n : M.series + ', ' + V.n} (${vArt(V)})`
      ]
    ];
  }
};

/* ---- hygienic showers ---- */
export function hygGeo(e) {
  const c = e.cfg || {};
  const M = sanM(c.model, 'hyg');
  const V = M.variants.find(v => v.k === c.v) || M.variants[0];
  return { M, V, c, z: +c.z || 600, deck: +c.deck || 850, col: hexOk(c.col) ? c.col : V.color || CHR };
}
function hygSpray(mb, base, kind, col) {
  mb.tag('Гигиенический душ');
  const d = norm3([0, 0.25, 1]);
  if (kind === 'aqua') {
    mb.tube(
      base,
      base.map((v, i) => v + d[i] * 150),
      14,
      col,
      18
    );
    const t = base.map((v, i) => v + d[i] * 150);
    mb.obox(
      t,
      t.map((v, i) => v + [0, 55, 10][i]),
      34,
      18,
      col
    );
  } else {
    mb.tube(
      base,
      base.map((v, i) => v + d[i] * 120),
      12,
      col,
      16
    );
    const t = base.map((v, i) => v + d[i] * 120);
    const hd = kind === 'sena' ? 36 : 32;
    discY(mb, t[0], t[1], t[1] + 60, t[2] + 8, hd / 2, col, 20);
    mb.tag('Курок');
    mb.obox(
      base.map((v, i) => v + [0, 14, 40][i]),
      base.map((v, i) => v + [0, 30, 95][i]),
      14,
      6,
      '#9aa1a9'
    );
  }
}
/**
 * The model of the maker of a hygienic shower variant (V.model) put at (x0, z0): its origin is the centre of the wall outlet / of the
 * holder flange on the face of the wall; the colour only when the owner picked one («Цвет», cfg.col). Returns false while the file loads.
 */
function hygModelPut(mb, g, x0, z0) {
  const mdl = g.V.model ? libModel(g.V.model) : null;
  if (!mdl) return false;
  libModelPut(mb, mdl, ['body'], (x, y, z) => [x0 + x, y, z0 + z], false, hexOk(g.c.col) ? g.c.col : undefined);
  return true;
}
function buildHyg(mb, e) {
  const g = hygGeo(e),
    V = g.V,
    col = g.col,
    z = g.z;
  // the model replaces the whole spray set of a valve variant (wall outlet, holder, spray, hose)
  if (V.type === 'valve' && hygModelPut(mb, g, 0, z)) return;
  if (V.type === 'valve') {
    mb.tag(V.head === 'aqua' ? 'Угловой вентиль' : 'Запорный вентиль');
    discY(mb, 0, 0, 8, z, 26, col);
    mb.box(-16, 8, z - 16, 16, 44, z + 16, col);
    discX(mb, 16, 40, 26, z, 12, col);
    mb.tag('Держатель');
    mb.box(-22, 0, z + 70, 22, 46, z + 120, col);
    hygSpray(mb, [0, 40, z + 80], V.head, col);
    mb.tag('Шланг');
    hoseLoop(mb, [0, 30, z - 16], [0, 46, z + 72], Math.min(V.hose * 0.35, 380));
  } else if (V.type === 'combo') {
    const Z = { H: 160, spH: 95, reach: 105 };
    drawDeckMixer(mb, { ctrl: '1', style: 'round' }, Z, 0, 90, g.deck, col);
    mb.tag('Угловые вентили и подводка');
    for (const s of [-1, 1]) mb.box(s * 80 - 12, 0, g.deck - 312, s * 80 + 12, 34, g.deck - 288, CHR);
    mb.tag('Настенный держатель');
    const hx = 330;
    mb.box(hx - 22, 0, z - 25, hx + 22, 46, z + 25, col);
    hygSpray(mb, [hx, 40, z - 15], V.head, col);
    mb.tag('Шланг');
    hoseLoop(mb, [30, 90, g.deck - 40], [hx, 46, z - 23], 150);
  } else {
    mb.tag('Скрытая часть смесителя');
    mb.box(-70, -90, z - 70, 70, -12, z + 70, '#7a828c');
    mb.tag('Смеситель (накладка)');
    discY(mb, 0, 0, 8, z, 62, col, 36);
    discY(mb, 0, 8, 36, z, 14, col);
    mb.obox([0, 30, z + 8], [0, 30, z + 70], 16, 9, col);
    const hx = 170;
    // the model brings the holder with the hose outlet, the spray and the hose; the mixer part above stays the generator's
    if (hygModelPut(mb, g, hx, z)) return;
    mb.tag('Держатель с выводом шланга');
    mb.box(hx - 22, 0, z - 25, hx + 22, 46, z + 25, col);
    hygSpray(mb, [hx, 40, z - 15], V.head, col);
    mb.tag('Шланг');
    hoseLoop(mb, [0, 10, z - 62], [hx, 46, z - 23], 380);
  }
}
function hygPorts(e) {
  const g = hygGeo(e),
    V = g.V;
  if (V.type === 'valve')
    return [{ s: 'hvs', d: 16, x: 0, y: 0, z: g.z, n: 'ХВС ½″ (или смешанная вода от термостата)' }];
  if (V.type === 'combo')
    return [
      { s: 'gvs', d: 16, x: -80, y: 0, z: g.deck - 300, n: 'ГВС, угловой вентиль' },
      { s: 'hvs', d: 16, x: 80, y: 0, z: g.deck - 300, n: 'ХВС, угловой вентиль' }
    ];
  return [
    { s: 'gvs', d: 20, x: -40, y: -50, z: g.z - 70, n: 'ГВС ½″ (скрытая часть)' },
    { s: 'hvs', d: 20, x: 40, y: -50, z: g.z - 70, n: 'ХВС ½″ (скрытая часть)' }
  ];
}
FIXK.hyg = {
  n: 'Гигиенический душ (модель)',
  cat: 3,
  cfg: () => ({ model: SANDEF.hyg, v: '', z: 600, deck: 850, col: '' }),
  ports: hygPorts,
  k3: e => [libModelReady(hygGeo(e).V.model)],
  plan: e => {
    const V = hygGeo(e).V;
    return V.type === 'combo'
      ? [
          { circ: [0, 90, 25] },
          {
            poly: [
              [308, 0],
              [352, 0],
              [352, 46],
              [308, 46]
            ]
          }
        ]
      : V.type === 'concealed'
        ? [
            {
              poly: [
                [-62, 0],
                [62, 0],
                [62, 8],
                [-62, 8]
              ]
            },
            {
              poly: [
                [148, 0],
                [192, 0],
                [192, 46],
                [148, 46]
              ]
            }
          ]
        : [
            {
              poly: [
                [-26, 0],
                [26, 0],
                [26, 46],
                [-26, 46]
              ]
            }
          ];
  },
  build: buildHyg,
  panel: e => {
    const g = hygGeo(e),
      M = g.M;
    return [
      ['Модель', 'cfg.model', 's', sanAll('hyg').map(m => [m.id, m.name + (m.user ? ' · своя' : '')])],
      [
        'Набор',
        'cfg.v',
        's',
        M.variants.map(v => [
          v.k,
          `${v.k} · ${v.type === 'valve' ? 'накладной (вентиль)' : v.type === 'combo' ? 'со смесителем раковины' : 'встраиваемый'} · ${priceTxt(v.price)}`
        ])
      ],
      [g.V.type === 'combo' ? 'Держатель душа от пола' : 'Высота установки от пола', 'cfg.z', 'n'],
      ...(g.V.type === 'combo' ? [['Верх раковины', 'cfg.deck', 'n']] : []),
      ['Цвет (пусто — по модели)', 'cfg.col', 'c'],
      ['', '<button class="btn" data-sanlib="hyg">Каталог моделей…</button>', 'r']
    ];
  },
  info: e => {
    const g = hygGeo(e),
      V = g.V;
    return [
      'Состав и характеристики',
      V.k,
      sanInfoHTML(
        [
          ['Набор', V.n],
          ['Артикул', `${V.k} · ${priceTxt(V.price)}${V.src && V.src !== SRC_KZ ? ' (' + V.src + ')' : ''}`],
          [
            'Монтаж',
            V.type === 'valve'
              ? 'накладной, на запорном вентиле'
              : V.type === 'combo'
                ? 'смеситель на раковине + держатель на стене'
                : 'скрытый смеситель в стене'
          ],
          ['Шланг', `${V.hose} мм`]
        ],
        [
          ...g.M.feats,
          ...(V.type === 'combo' ? ['Размеры смесителя Eurosmart S показаны условно (S-size)'] : []),
          ...(V.type === 'concealed'
            ? ['Состав по описанию продавца: смеситель, гигиенический душ, шланг 1250, держатель, монтажный набор']
            : [])
        ],
        SHS_NOTE
      )
    ];
  },
  spec: e => {
    const g = hygGeo(e),
      V = g.V;
    return [['hyg:' + V.k, `Гигиенический душ GROHE: ${V.n} (${V.k})`]];
  }
};

/* ---- sink: optional catalogue mixer instead of the generic one ---- */
FIXK.sink.mixHook = (mb, e) => {
  const c = e.cfg;
  const { M, Z } = mixerGeo(e, { model: c.mixModel, size: c.mixSize });
  if (!M) return false;
  drawMixerFull(mb, M, Z, 0, c.type === 'top' ? 40 : 52, c.h, c.h + (+c.mixZ || 250), null);
  return true;
};
const _sinkPorts = FIXK.sink.ports,
  _sinkPanel = FIXK.sink.panel,
  _sinkSpec = FIXK.sink.spec;
Object.assign(FIXK.sink, {
  ports: e => {
    const c = e.cfg;
    if (!c.mixModel) return _sinkPorts(e);
    const { M, Z } = mixerGeo(e, { model: c.mixModel, size: c.mixSize });
    return [...mixerPortsAt(M, Z, 0, c.h, c.h + (+c.mixZ || 250)), ..._sinkPorts(e).filter(q => q.s === 'k')];
  },
  panel: e => {
    const c = e.cfg;
    const base = _sinkPanel(e).filter(r => !(c.mixModel && r[1] === 'cfg.mixer'));
    const rows = [
      ['Смеситель из каталога', 'cfg.mixModel', 's', [['', '— условный —'], ...sanAll('mix').map(m => [m.id, m.name])]]
    ];
    if (c.mixModel) {
      const { M } = mixerGeo(e, { model: c.mixModel });
      if (M.sizes.length > 1) rows.push(['Размер смесителя (высота)', 'cfg.mixSize', 's', mixSizeOpts(M)]);
      if (M.mount === 'wall') rows.push(['Излив над раковиной, мм', 'cfg.mixZ', 'n']);
    }
    return [...base, ...rows];
  },
  info: e => {
    const c = e.cfg;
    if (!c.mixModel) return null;
    const { M, Z } = mixerGeo(e, { model: c.mixModel, size: c.mixSize });
    return ['Смеситель', M.series, sanInfoHTML(mixRows(M, Z), M.feats, MIX_NOTE)];
  },
  spec: e => {
    const c = e.cfg;
    const r = _sinkSpec(e);
    if (!c.mixModel) return r;
    const { M, Z } = mixerGeo(e, { model: c.mixModel, size: c.mixSize });
    return [
      ...r.filter(x => !/^mx/.test(x[0])),
      // a variant whose article is not known yet (Tecturis) is told apart by its record, not by the article
      Z.art === 'уточнить'
        ? ['mx:' + M.id, `Смеситель для раковины ${M.name}, артикул уточнить`]
        : ['mx:' + Z.art, `Смеситель для раковины ${M.brand} ${M.series} ${Z.k !== '—' ? Z.k + '-size ' : ''}${Z.art}`],
      ...(M.body ? [['mb:' + M.body.art, M.body.n]] : [])
    ];
  }
});

/* ---- catalogue editor fields for the new categories ---- */
Object.assign(SANF, {
  mix: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Название', 'name', 't'],
    [
      'Монтаж',
      'mount',
      's',
      [
        ['deck', 'на раковину, 1 отверстие'],
        ['deck3', 'на 3 отверстия'],
        ['wall', 'настенный, скрытый']
      ]
    ],
    [
      'Управление',
      'ctrl',
      's',
      [
        ['1', 'однорычажный'],
        ['2', 'двухвентильный']
      ]
    ],
    [
      'Форма',
      'style',
      's',
      [
        ['round', 'круглая'],
        ['cube', 'квадратная']
      ]
    ],
    ['Размер по умолчанию', 'def', 't'],
    ['Размеры: k, art, price, H, spH, reach (JSON)', 'sizes', 'json'],
    ['Особенности (по строке)', 'feats', 'lines']
  ],
  shs: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Название', 'name', 't'],
    [
      'Монтаж',
      'mount',
      's',
      [
        ['exposed', 'накладная'],
        ['concealed', 'встраиваемая']
      ]
    ],
    ['Высота стойки (ось смесителя → кронштейн)', 'riser', 'n'],
    ['Кронштейн', 'arm', 'n'],
    ['Шланг', 'hose', 'n'],
    ['Верхний душ (JSON)', 'head', 'json'],
    ['Ручной душ (JSON)', 'hand', 'json'],
    ['Исполнения (JSON): k, n, ctrl, shape, price, comp', 'variants', 'json'],
    ['Особенности (по строке)', 'feats', 'lines']
  ],
  hyg: [
    ['Производитель', 'brand', 't'],
    ['Серия', 'series', 't'],
    ['Название', 'name', 't'],
    ['Наборы (JSON): k, n, type valve/combo/concealed, price, hose, head', 'variants', 'json'],
    ['Особенности (по строке)', 'feats', 'lines']
  ]
});

function ensurePopX(el) {
  if (!el || el.hidden || el.classList.contains('menu') || el.querySelector(':scope > .popx')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'popx';
  b.title = 'Закрыть';
  b.setAttribute('aria-label', 'Закрыть');
  b.textContent = '×';
  b.onclick = ev => {
    ev.stopPropagation();
    el.hidden = true;
    if (['finpop', 'pipemenu', 'arraymenu'].includes(el.id) && commandsState.cmd) endCmd();
    try {
      cin.focus({ preventScroll: true });
    } catch (e) {}
  };
  el.prepend(b);
}
export function fixModelKey(e) {
  const c = e.cfg || {};
  const cat = { mixer: 'mix', shsys: 'shs', hyg: 'hyg' }[e.kind];
  try {
    if (cat) return JSON.stringify(sanM(c.model, cat));
    if (e.kind === 'sink' && c.mixModel) return JSON.stringify(sanM(c.mixModel, 'mix'));
  } catch (err) {}
  return 0;
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initMixers() {
  try {
    if (typeof MutationObserver !== 'undefined') {
      const po = new MutationObserver(() => document.querySelectorAll('.pop,#v3cats').forEach(ensurePopX));
      po.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    const st = document.createElement('style');
    st.textContent =
      '.pop:not(.menu),#v3cats{padding-top:22px!important}.popx{position:absolute;top:2px;right:4px;width:22px;height:20px;border:0;border-radius:4px;background:transparent;color:var(--muted,#9aa3ad);font-size:16px;line-height:18px;cursor:pointer;z-index:2}.popx:hover{background:rgba(255,255,255,.08);color:var(--text,#fff)}#v3cats{position:relative}';
    document.head.appendChild(st);
  } catch (e) {}
}
