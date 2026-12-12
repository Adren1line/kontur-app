/**
 * blocks/finishes/wall-panels-db
 *
 * Каталог систем стеновых панелей (вид отделки `wpanel` в зонах отделки стен) — данные, без геометрии. Система = вид панели
 * (МДФ, ПВХ, реечные, 3D-гипс, бамбуковые) + способ монтажа (клей, обрешётка, кляймеры, скрытый профиль, саморезы) +
 * размеры панели, обрешётка, крепёж на норму, доборные профили. Числа — только из документации производителя
 * (поле `src`); чего в источнике нет — `null` («уточнить»): расчёт такое число не выдумывает, проверка «Стеновые панели»
 * предупреждает, спецификация даёт строку «уточнить». Источники и дата — «База знаний Контур/10 Производители/Стеновые панели — системы.md».
 */
/** Виды панелей. */
export const WP_KINDS = {
  mdf: 'МДФ',
  pvc: 'ПВХ',
  rail: 'Реечные',
  gyps3d: '3D-гипс',
  bamboo: 'Бамбуковые'
};

/**
 * Способы монтажа: `bat` — нужна обрешётка (панель стоит на рейках, отступ от стены = обрешётка + панель),
 * `n` — название.
 */
export const WP_MOUNTS = {
  glue: { n: 'на клей', bat: false },
  battens: { n: 'на обрешётку', bat: true },
  clips: { n: 'кляймерами по обрешётке', bat: true },
  hidden: { n: 'на скрытый профиль', bat: true },
  screws: { n: 'саморезами по обрешётке', bat: true }
};

/** Доборные профили (ключ профиля → название типа для спецификации). */
export const WP_PROF = {
  start: 'стартовый',
  finish: 'финишный',
  inner: 'угол внутренний',
  outer: 'угол внешний',
  joint: 'стыковой',
  end: 'торцевая планка',
  floor: 'по полу'
};

/**
 * @typedef {Object} WpProfile
 * @property {string} n название профиля
 * @property {number|null} len длина хлыста, мм (null — уточнить)
 */
/**
 * @typedef {Object} WpFast
 * @property {string} n название крепежа
 * @property {string} u единица спецификации (шт, туба, кг)
 * @property {'m2'|'panel'|'batten'} per норма: на м² площади панелей, на панель, на рейку (шаг `step`, мм)
 * @property {number} [q] количество на единицу нормы
 * @property {number} [step] шаг крепежа вдоль рейки, мм (per: 'batten')
 */
/**
 * @typedef {Object} WpSys
 * @property {string} id
 * @property {string} n название системы
 * @property {string} kind ключ WP_KINDS
 * @property {string|null} mount ключ WP_MOUNTS (null — способ в источнике не назван)
 * @property {string} maker производитель / поставщик по источнику
 * @property {string} src источник чисел
 * @property {number|null} w ширина панели, мм
 * @property {number|null} l длина панели, мм
 * @property {number|null} th толщина панели, мм
 * @property {{joint:number|null,floor:number|null,ceil:number|null,side:number|null}} gap зазоры: между панелями, до пола, до потолка, до торцевой планки
 * @property {number|null} bt толщина обрешётки / профиля, мм (0 — без обрешётки)
 * @property {number|null} bstep шаг обрешётки, мм
 * @property {number|null} bw ширина рейки, мм
 * @property {number|null} waste запас на подрезку, %
 * @property {WpFast[]} fast крепёж по норме системы
 * @property {Object<string, WpProfile>} prof доборные профили по ключам WP_PROF
 * @property {string} [note]
 */

const NO_GAP = { joint: null, floor: null, ceil: null, side: null };

/** @type {WpSys[]} */
export const WP_SYS = [
  {
    id: 'bamboo-dr-5',
    n: 'Бамбуковая панель Double Rings 5 мм, 1220×2800',
    kind: 'bamboo',
    mount: 'glue',
    maker: 'Double Rings (ООО «ИмпортСтрой ДВ»)',
    src: 'doublerings.ru/bamboo_panels: «1220×2800 мм», толщина 5 и 8 мм, монтаж на клей, L-профиль по полу (хлыст 3 м), L (угол внутр.), F (угол внешн.), +10 % на подрезку',
    w: 1220,
    l: 2800,
    th: 5,
    gap: { ...NO_GAP },
    bt: 0,
    bstep: null,
    bw: null,
    waste: 10,
    fast: [],
    prof: {
      floor: { n: 'L-профиль по полу (Double Rings)', len: 3000 },
      inner: { n: 'L-профиль, угол внутренний (Double Rings)', len: null },
      outer: { n: 'F-профиль, угол внешний (Double Rings)', len: null }
    },
    note: 'В линейке и другие длины при ширине 1220: 2440, 2600, 3000, 3200, 3600, 4000. Расход клея, зазоры и длина угловых профилей в источнике не названы.'
  },
  {
    id: 'bamboo-dr-8',
    n: 'Бамбуковая панель Double Rings 8 мм, 1220×2800',
    kind: 'bamboo',
    mount: 'glue',
    maker: 'Double Rings (ООО «ИмпортСтрой ДВ»)',
    src: 'doublerings.ru/bamboo_panels: «1220×2800 мм», толщина 5 и 8 мм, монтаж на клей',
    w: 1220,
    l: 2800,
    th: 8,
    gap: { ...NO_GAP },
    bt: 0,
    bstep: null,
    bw: null,
    waste: 10,
    fast: [],
    prof: {
      floor: { n: 'L-профиль по полу (Double Rings)', len: 3000 },
      inner: { n: 'L-профиль, угол внутренний (Double Rings)', len: null },
      outer: { n: 'F-профиль, угол внешний (Double Rings)', len: null }
    },
    note: 'Профиль подбирают под фактическую толщину панели и размер паза (LameliDecor); профили 8 мм могут отличаться от профилей 5 мм — уточнить.'
  },
  {
    id: 'pvc-fineber',
    n: 'Панели ПВХ FINEBER на обрешётку',
    kind: 'pvc',
    mount: 'battens',
    maker: 'FINEBER',
    src: 'fineber.ru/instructions/wall: обрешётка перпендикулярно панелям, шаг на стене 300–400 мм, шаг крепежа по рейке не более 400 мм, зазор 5 мм у торцевого элемента; стартовый, F (финишный), L (торцевой), H (соединительный), угловые внутренний и внешний, верхний плинтус',
    w: null,
    l: null,
    th: null,
    gap: { joint: null, floor: null, ceil: null, side: 5 },
    bt: null,
    bstep: 300,
    bw: null,
    waste: null,
    fast: [{ n: 'Кляммер / скоба / саморез по рейке (FINEBER)', u: 'шт', per: 'batten', step: 400 }],
    prof: {
      start: { n: 'Стартовый профиль (FINEBER)', len: null },
      finish: { n: 'F-профиль финишный (FINEBER)', len: null },
      end: { n: 'L-профиль торцевой (FINEBER)', len: null },
      joint: { n: 'H-профиль соединительный (FINEBER)', len: null },
      inner: { n: 'Угол внутренний (FINEBER)', len: null },
      outer: { n: 'Угол внешний (FINEBER)', len: null }
    },
    note: 'Размеры панели, сечение обрешётки и длины профилей в инструкции не названы. Шаг обрешётки 300–400 мм: взят меньший (запас). Рейка STELLA для ПВХ (30×10, хлыст 3000 мм, 21vek.by) — другая марка, в систему не вписана.'
  },
  {
    id: 'mdf-stella-glue',
    n: 'Панели МДФ STELLA Classic на клей',
    kind: 'mdf',
    mount: 'glue',
    maker: 'STELLA',
    src: 'tm.by/sites/default/files/content/pf/202309/f627998.pdf: на ровную стену «жидкие гвозди» около 1 тубы на м² панелей',
    w: null,
    l: null,
    th: null,
    gap: { ...NO_GAP },
    bt: 0,
    bstep: null,
    bw: null,
    waste: null,
    fast: [{ n: 'Жидкие гвозди (по норме STELLA)', u: 'туба', per: 'm2', q: 1 }],
    prof: {},
    note: 'Размеры панелей и профили в источнике не названы.'
  },
  {
    id: 'mdf-stella-clips',
    n: 'Панели МДФ STELLA Classic кляймерами по обрешётке',
    kind: 'mdf',
    mount: 'clips',
    maker: 'STELLA',
    src: 'tm.by/sites/default/files/content/pf/202309/f627998.pdf: по деревянной обрешётке, кляймеры около 5 на панель (маркировка C-2), крепятся к рейке гвоздями',
    w: null,
    l: null,
    th: null,
    gap: { ...NO_GAP },
    bt: null,
    bstep: null,
    bw: null,
    waste: null,
    fast: [{ n: 'Кляймер C-2 (по норме STELLA)', u: 'шт', per: 'panel', q: 5 }],
    prof: {},
    note: 'Сечение и шаг обрешётки, размеры панелей в источнике не названы.'
  },
  {
    id: 'rail-savash-2800',
    n: 'Реечная панель МДФ САВАШ 2800×116×16',
    kind: 'rail',
    mount: null,
    maker: 'САВАШ',
    src: 'название товара Ozon «Реечная модульная стеновая панель САВАШ … 2800*116*16 мм» (есть и 2070×116×16)',
    w: 116,
    l: 2800,
    th: 16,
    gap: { ...NO_GAP },
    bt: 0,
    bstep: null,
    bw: null,
    waste: null,
    fast: [],
    prof: {},
    note: 'Размеры — по названию товара; способ монтажа, шов между рейками, крепёж и профили не названы (уточнить).'
  },
  {
    id: 'gyps3d-glue',
    n: '3D-гипсовые панели на клей (заготовка)',
    kind: 'gyps3d',
    mount: 'glue',
    maker: 'уточнить',
    src: 'инструкция «Монтаж гипсовых панелей» (djenti.ru, производитель не назван): шов между панелями 1–2 мм, клей Knauf Perlfix — 30 кг на 6 м²',
    w: null,
    l: null,
    th: null,
    gap: { joint: 1, floor: null, ceil: null, side: null },
    bt: 0,
    bstep: null,
    bw: null,
    waste: null,
    fast: [{ n: 'Клей Knauf Perlfix', u: 'кг', per: 'm2', q: 5 }],
    prof: {},
    note: 'Размеры и толщина панелей не названы. Шов взят нижний из диапазона 1–2 мм. 5 кг/м² = 30 кг на 6 м².'
  },
  {
    id: 'mdf-hidden',
    n: 'Панели МДФ на скрытый профиль (заготовка)',
    kind: 'mdf',
    mount: 'hidden',
    maker: 'уточнить',
    src: 'уточнить',
    w: null,
    l: null,
    th: null,
    gap: { ...NO_GAP },
    bt: null,
    bstep: null,
    bw: null,
    waste: null,
    fast: [],
    prof: {},
    note: 'Заготовка: система и её числа не определены.'
  },
  {
    id: 'rail-screws',
    n: 'Реечные панели на саморезы (заготовка)',
    kind: 'rail',
    mount: 'screws',
    maker: 'уточнить',
    src: 'уточнить',
    w: null,
    l: null,
    th: null,
    gap: { ...NO_GAP },
    bt: null,
    bstep: null,
    bw: null,
    waste: null,
    fast: [],
    prof: {},
    note: 'Заготовка: система и её числа не определены.'
  },
  {
    id: 'pvc-clips',
    n: 'Панели ПВХ на кляймеры (заготовка)',
    kind: 'pvc',
    mount: 'clips',
    maker: 'уточнить',
    src: 'уточнить',
    w: null,
    l: null,
    th: null,
    gap: { ...NO_GAP },
    bt: null,
    bstep: null,
    bw: null,
    waste: null,
    fast: [],
    prof: {},
    note: 'Заготовка: система и её числа не определены.'
  }
];

/** Система по id (или null). */
function wpById(id) {
  return WP_SYS.find(s => s.id === id) || null;
}

/** Система зоны отделки `wpanel` (по `z.sys`; без неё — первая в каталоге); для других видов — null. */
export function wpSys(z) {
  if (!z || z.k !== 'wpanel') return null;
  const S = wpById(z.sys) || WP_SYS[0];
  // числа, которых нет в источнике системы, владелец вводит в зоне: обрешётка (`bt`), шаг (`bstep`), рейка (`bw`)
  const o = {};
  for (const k of ['bt', 'bstep', 'bw']) if (+z[k] > 0 && !(S[k] > 0)) o[k] = +z[k];
  return Object.keys(o).length ? { ...S, ...o } : S;
}

/**
 * Размеры раскладки по системе зоны: при `orient` 'v' (по умолчанию) панель стоит вертикально — вдоль стены её ширина,
 * по высоте длина; при 'h' — наоборот. Неизвестное (null) в результат не попадает — раскладка берёт умолчание вида.
 * @returns {{pw?:number, ph?:number, pg?:number}}
 */
export function wpDims(z) {
  const S = wpSys(z);
  if (!S) return {};
  const h = z.orient === 'h';
  const o = {};
  const a = h ? S.l : S.w,
    b = h ? S.w : S.l;
  if (a > 0) o.pw = a;
  if (b > 0) o.ph = b;
  if (S.gap && S.gap.joint != null) o.pg = S.gap.joint;
  return o;
}

/** Нужна ли системе обрешётка (по способу монтажа). */
export function wpNeedsBatten(S) {
  return !!(S && S.mount && WP_MOUNTS[S.mount] && WP_MOUNTS[S.mount].bat);
}

/** Толщина обрешётки системы, мм (0 — без обрешётки или не названа). */
export function wpBatt(S) {
  return wpNeedsBatten(S) && S.bt > 0 ? +S.bt : 0;
}

/** Что в системе «уточнить» (список подписей) — для проверки и подсказки в панели зоны. */
export function wpUnknown(S) {
  const u = [];
  if (!(S.w > 0) || !(S.l > 0)) u.push('размеры панели');
  if (!(S.th > 0)) u.push('толщина панели');
  if (!S.mount) u.push('способ монтажа');
  if (wpNeedsBatten(S)) {
    if (!(S.bt > 0)) u.push('сечение обрешётки');
    if (!(S.bstep > 0)) u.push('шаг обрешётки');
  }
  return u;
}
