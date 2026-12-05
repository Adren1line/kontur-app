// Generator of model.json for the parts of the owner's archive that are items of the catalogue of the collector constructor (docs/MODELS.md, «Детали каталога
// конструктора»): the collector blocks of 2–12 outlets, the combs with valves, the hydraulic collector, the filters, the pumps, the tanks, the meters, the valves,
// the reducer / gauges, the threaded fittings. Types of the records: mfcol, mfvlv, mffil, mfrdc, mfmtr, mfpmp, mftnk, mffit, mfbrk (section plumbing).
// Usage: node tools/gen-mfx.js [--pack <inbox-models dir>] [--check] [--list] [--measure <inbox-models dir>].
//   --measure  reads the OBJ of every entry of the table and writes tools/mfx-measured.json (the ends of the threads, the axes, the outlets: found by the geometry with
//              tools/mfx-measure.js; the radius of the mouth of a bore is the outer radius of the thread G within a millimetre);
//   --pack     copies model.obj (gzipped), model.mtl and NAME.txt from the archive (sel/<name>/ or sp/<name>~NN/); without it only model.json is (re)written;
//   --check    only verifies that the files are up to date.
// The brand is told only when it is in the name of the folder of the archive (Neptun, Valtec, Гейзер), otherwise «—» (the label «Универсальные»); no articles are made up.
// Frame of a record: an in-line part has its flow along +x (a — the low end of the axis of the file, b — the high one), the top of the part at +z; a collector has the axis
// of the bars along x, its outlets down (−z), the wall behind (−y after the mirror ["x","-y","z"], as the TECE collectors).
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const MEAS = path.join(__dirname, 'mfx-measured.json');
const SPN = 'Сантехника_набор_всякого_фитинги_и_тд__';
const TOP = 'Труби_опалення_качественные_фитинги_и_тд__';
const FR = { '1/2″': '½″', '3/4″': '¾″', '1″': '1″', '1 1/4″': '1¼″', '1 1/2″': '1½″', '2″': '2″' };
const PD = { '1/2″': 16, '3/4″': 20, '1″': 25, '1 1/4″': 32, '1 1/2″': 40, '2″': 50 };
const r2 = x => Math.round(x * 100) / 100;
const word = n => (n === 1 ? 'выход' : n >= 2 && n <= 4 ? 'выхода' : 'выходов');
const GEN = { M: 'нар.', F: 'вн.' };

/** The table: { id, type, src ('sel/<folder>' or 'sp/<folder>~NN'), rec (recipe), name, label, card, var, brand, ... }. */
const TABLE = [];
const add = e => TABLE.push({ brand: '—', art: '—', series: '', ...e });
/** The source folder of a part cut from the archive by its number on the sheets (sp/<name>~NN, the sheet number = NN + offset). */
const SP = (name, nn) => `sp/${name}~${String(nn).padStart(2, '0')}`;

/* ---------- collector blocks (supply bar with flow meters over the return bar with servo drives) ---------- */
const BLOCKS = [
  [2, 'sel/' + SPN + '030', true],
  [3, SP(SPN + '012', 3), true],
  [4, SP(SPN + '012', 2), true],
  [5, 'sel/' + SPN + '015', true],
  [6, 'sel/' + SPN + '017', true],
  [7, 'sel/' + SPN + '016', true],
  [8, 'sel/' + SPN + '018', true],
  [9, 'sel/' + SPN + '023', true],
  [10, 'sel/' + SPN + '026', true],
  [11, 'sel/' + SPN + '024', true],
  [12, 'sel/' + SPN + '027', true],
  [5, 'sel/' + SPN + '036', false],
  [8, 'sel/' + SPN + '041', false]
];
for (const [n, src, fm] of BLOCKS)
  add({
    id: `mfcol-blk-${String(n).padStart(2, '0')}${fm ? '' : 'p'}`,
    type: 'mfcol',
    src,
    rec: 'block',
    n,
    fm,
    series: 'Коллекторные блоки',
    name: `Коллектор блочный ${n} ${word(n)} 1″×¾″ EK, ${fm ? 'расходомеры на подаче, сервоприводы на обратке' : 'подача без расходомеров, сервоприводы на обратке'}`,
    label: `Коллектор ${n} вых.${fm ? '' : ' без расходомеров'}`,
    card: fm ? 'Коллектор блочный с расходомерами' : 'Коллектор блочный без расходомеров',
    var: `${n} вых.`
  });

/* ---------- combs with valves (sheet 87–90, 101, 108: СН 006 ~04…07, ~18, ~25) ---------- */
for (const [nn, n, big] of [
  [4, 4, true],
  [6, 3, true],
  [18, 2, true],
  [5, 4, false],
  [7, 3, false],
  [25, 2, false]
])
  add({
    id: `mfcol-comb-${big ? '1' : '34'}-${n}`,
    type: 'mfcol',
    src: SP(SPN + '006', nn),
    rec: 'comb',
    series: 'Гребёнки с вентилями',
    name: `Гребёнка с вентилями ${n} ${word(n)} ${big ? '1″×¾″' : '¾″×½″'}, латунь`,
    label: `Гребёнка ${n} вых. ${big ? '1″×¾″' : '¾″×½″'}`,
    card: `Гребёнка с вентилями ${big ? '1″×¾″' : '¾″×½″'}`,
    var: `${n} вых.`
  });

/* ---------- hydraulic collector (sheet 221: СН 012 ~01), ports by the rings of the file (measured, see docs/MODELS.md) ---------- */
add({
  id: 'mfcol-hydro-3',
  type: 'mfcol',
  src: SP(SPN + '012', 1),
  rec: 'manual',
  my: true,
  series: 'Гидравлические коллекторы',
  name: 'Коллектор гидравлический на 3 контура, 1″ (чёрный, сталь), две гребёнки: подача и обратка',
  label: 'Гидравлический коллектор 3 контура',
  card: 'Коллектор гидравлический',
  var: '3 контура'
});

/* ---------- filters ---------- */
const FLASK = (id, src, name, label, extra) =>
  add({
    id: 'mffil-' + id,
    type: 'mffil',
    src,
    rec: 'inline',
    kind: 'flask',
    axes: [0, 1],
    series: 'Фильтры-колбы',
    name,
    label,
    card: 'Фильтр-колба',
    ...extra
  });
FLASK('flask-blue-12', SP(TOP + '013', 1), 'Фильтр-колба для воды ½″, синяя (Ø131×313)', 'Колба синяя ½″', {
  var: 'синяя ½″'
});
FLASK('flask-black-12', SP(TOP + '013', 2), 'Фильтр-колба для воды ½″, чёрная (Ø131×313)', 'Колба чёрная ½″', {
  var: 'чёрная ½″'
});
FLASK('flask-blue-34', 'sel/' + TOP + '018', 'Фильтр-колба для воды ¾″, синяя (Ø133×319)', 'Колба синяя ¾″', {
  var: 'синяя ¾″'
});
FLASK(
  'flask-big-1',
  'sel/' + SPN + '035',
  'Фильтр-колба большая 1″, синяя, с настенным кронштейном (184×196×679)',
  'Колба большая 1″',
  { var: 'большая 1″', my: true }
);
FLASK('flask-white-12', 'sel/' + TOP + '023', 'Фильтр-колба белая ½″ (200×200×582)', 'Колба белая ½″', {
  var: 'белая ½″',
  axes: [1]
});
FLASK('geyser-bb20', 'sel/Фильтр_Гейзер_BB20', 'Фильтр магистральный Гейзер BB20, 1″ (184×187×611)', 'Гейзер BB20 1″', {
  brand: 'Гейзер',
  series: 'Гейзер',
  card: 'Фильтр магистральный',
  var: 'Гейзер BB20',
  // колба 20″ (508 мм), присоединение 1″, до 7 бар — карточка корпуса Гейзер 20ВВ; полная высота модели с головкой 611 мм
  websrc: 'https://www.21vek.by/sanitary_filter_accessories/2320_gejzer_9040299.html',
  axes: [0]
});

/* ---------- tanks (the port is the opening of the connection nipple: measured) ---------- */
const TANK = (id, src, name, label, extra) =>
  add({
    id: 'mftnk-' + id,
    type: 'mftnk',
    src,
    rec: 'stand',
    kind: 'tank',
    ax: 2,
    // mo1: the volume is by the size of the body (the table VOL below, an assumption, not a datasheet); the purpose is by the colour: red — heating, blue / grey — water supply (an assumption of the owner)
    series: 'Расширительные баки и гидроаккумуляторы',
    name,
    label,
    card: 'Бак расширительный',
    ...extra
  });
TANK(
  'red-18',
  'sel/' + SPN + '025',
  'Бак расширительный красный Ø280×402, соединение ¾″ нар. на фланце сверху',
  'Бак красный Ø280×402',
  { side: 'hi', var: 'красный · 18 л · отопление', meta: { use: 'heat' } }
);
TANK(
  'white-18',
  'sel/' + SPN + '022',
  'Бак расширительный белый Ø280×402, соединение ¾″ нар. на фланце сверху',
  'Бак белый Ø280×402',
  { side: 'hi', var: 'белый · 18 л', meta: { use: 'unknown' } }
);
TANK(
  'red-24',
  'sel/' + SPN + '028',
  'Бак расширительный красный Ø280×503, соединение ¾″ нар. на фланце сверху',
  'Бак красный Ø280×503',
  { side: 'hi', var: 'красный · 24 л · отопление', meta: { use: 'heat' } }
);
TANK(
  'red-35',
  'sel/' + SPN + '029',
  'Бак расширительный красный Ø365×452, соединение ¾″ нар. на фланце сверху',
  'Бак красный Ø365×452',
  { side: 'hi', var: 'красный · 35 л · отопление', meta: { use: 'heat' } }
);
TANK('red-8', 'sel/' + TOP + '014', 'Бак расширительный красный Ø204×297, штуцер снизу', 'Бак красный Ø204×297', {
  side: 'lo',
  thr: ['1/2″'],
  var: 'красный · 8 л · отопление',
  meta: { thrBy: 'наружный диаметр штуцера 19 мм', use: 'heat' }
});
TANK('grey-8', 'sel/' + TOP + '024', 'Бак расширительный серый Ø241×318, штуцер сверху', 'Бак серый Ø241×318', {
  side: 'hi',
  thr: ['1/2″'],
  var: 'серый · 8 л · водоснабжение',
  meta: { thrBy: 'наружный диаметр штуцера 19 мм', use: 'water' }
});

/* ---------- pumps (the flow is along the axis of the file with the two largest rings) ---------- */
const PUMP = (id, src, name, label, extra) =>
  add({
    id: 'mfpmp-' + id,
    type: 'mfpmp',
    src,
    rec: 'inline',
    kind: 'pump',
    axes: [0],
    series: 'Насосы',
    name,
    label,
    card: 'Насос циркуляционный',
    ...extra
  });
PUMP('green-34', 'sel/' + TOP + '002', 'Насос циркуляционный ¾″ нар., тёмный с красными колпаками, дисплей сверху', 'Насос тёмный ¾″', {
  var: 'тёмный ¾″',
  // mo1: the file holds two pumps: this one (the ports are measured on it) and the green one (mfpmp-green-union); the other is cut off
  crop: { scene: 'sel/' + TOP + '002', box: [615, 875, 223, 343, -50, 140], note: 'первый насос файла 002 (с дисплеем); второй — mfpmp-green-union' }
});
PUMP('blue-1', 'sel/' + TOP + '015', 'Насос циркуляционный 1″, сине-жёлтый', 'Насос сине-жёлтый 1″', {
  var: 'сине-жёлтый',
  my: true
});
PUMP(
  'red-union',
  'sel/' + TOP + '016',
  'Насос циркуляционный с накидными гайками, красный',
  'Насос красный с гайками',
  { var: 'красный с гайками' }
);
PUMP('red-34', 'sel/' + TOP + '020', 'Насос циркуляционный ¾″, красный (226×138×217)', 'Насос красный ¾″', {
  var: 'красный ¾″'
});
PUMP(
  'red-vert',
  'sel/' + TOP + '025',
  'Насос циркуляционный фланцевый, красный, вертикальный двигатель',
  'Насос фланцевый красный',
  { var: 'фланцевый красный' }
);

/* ---------- valves ---------- */
/** The length from thread to thread of a measured two-port part, mm. */
const mm = m => Math.round(m.hi.pos - m.lo.pos);
const VAL = (id, src, kind, name, label, card, extra) =>
  add({
    id: 'mfvlv-' + id,
    type: 'mfvlv',
    src,
    rec: 'inline',
    kind,
    axes: [0],
    series: 'Краны и вентили',
    name,
    label,
    card,
    ...extra
  });
const LEV = 'Кран шаровой с рычагом';
const BUT = 'Кран шаровой с «бабочкой»';
const GG = m => `${GEN[m.lo.g]}/${GEN[m.hi.g]}`;
// the thread and the gender of the ends are read from the rings of the file, the length is from thread to thread (the lever / handle is not counted)
VAL(
  'lever-34-nf',
  SP(SPN + '006', 8),
  'ball',
  m => `Кран шаровой ¾″ ${GG(m)} с рычагом, длина ${mm(m)} мм`,
  m => `Кран ¾″ с рычагом ${GG(m)}`,
  LEV,
  { var: m => `¾″ ${GG(m)}` }
);
VAL(
  'lever-34-ff',
  SP(SPN + '006', 11),
  'ball',
  m => `Кран шаровой ¾″ вн./вн. с рычагом, длина ${mm(m)} мм`,
  'Кран ¾″ с рычагом вн./вн.',
  LEV,
  { var: '¾″ вн./вн.', thr: ['3/4″', '3/4″'], g: ['F', 'F'] }
);
VAL(
  'lever-12-nf',
  SP(SPN + '006', 12),
  'ball',
  m => `Кран шаровой ½″ нар./вн. с рычагом, длина ${mm(m)} мм`,
  'Кран ½″ с рычагом нар./вн.',
  LEV,
  { var: '½″ нар./вн.' }
);
VAL(
  'lever-12-ff',
  SP(SPN + '006', 15),
  'ball',
  m => `Кран шаровой ½″ вн./вн. с рычагом, длина ${mm(m)} мм`,
  'Кран ½″ с рычагом вн./вн.',
  LEV,
  { var: '½″ вн./вн.' }
);
for (const [nn, t, tt] of [
  [24, '1″', '1'],
  [38, '1″', '1s'],
  [30, '3/4″', '34'],
  [43, '3/4″', '34s'],
  [34, '1/2″', '12'],
  [46, '1/2″', '12s']
])
  VAL(
    'butterfly-' + tt,
    SP(SPN + '006', nn),
    'ball',
    m => `Кран шаровой ${FR[t]} вн./нар. с «бабочкой», длина ${mm(m)} мм`,
    m => `Кран ${FR[t]} «бабочка» ${mm(m)} мм`,
    BUT,
    {
      var: m => `${FR[t]} · ${mm(m)} мм`,
      thr: [t, t],
      g: ['F', 'M']
    }
  );
for (const [nn, id, col, nm2] of [
  [9, 'el-green', 'зелёный', ''],
  [10, 'el-blue', 'синий', '']
])
  VAL(
    id,
    SP(SPN + '006', nn),
    'evalve',
    m => `Кран шаровой ${FR[m.lo.thr]} с электроприводом (${col} привод), длина ${mm(m)} мм`,
    m => `Кран ${FR[m.lo.thr]} с электроприводом (${col})`,
    'Электрокран защиты от протечек',
    // mo1: an electric ball valve is the executive part of the protection against leaks: the card is in its category, next to Neptun, with the valve of the chain as a variant
    { var: m => `${FR[m.lo.thr]} ${col} привод`, meta: { cat: 'Защита от протечек' } }
  );
VAL(
  'rad-straight',
  SP(SPN + '006', 16),
  'rad',
  m => `Вентиль радиаторный прямой ¾″ с термостатической головкой, длина ${mm(m)} мм`,
  'Вентиль радиатора прямой ¾″',
  'Вентиль радиаторный с термоголовкой',
  { var: 'прямой ¾″' }
);
add({
  id: 'mfvlv-rad-angle',
  type: 'mfvlv',
  src: SP(SPN + '006', 13),
  rec: 'two',
  kind: 'rad',
  pp: [
    [2, 'lo'],
    [0, 'hi']
  ],
  pn: ['Вход снизу', 'Выход сбоку'],
  series: 'Краны и вентили',
  name: 'Вентиль радиаторный угловой ¾″ с термостатической головкой',
  label: 'Вентиль радиатора угловой ¾″',
  card: 'Вентиль радиаторный с термоголовкой',
  var: 'угловой ¾″'
});

/* ---------- reducer, meters, mixing valve, Valtec ---------- */
add({
  id: 'mfrdc-reducer-34',
  type: 'mfrdc',
  src: SP(SPN + '006', 21),
  rec: 'inline',
  axes: [0],
  kind: 'reducer',
  series: 'Редукторы давления',
  name: m => `Редуктор давления ¾″ вн./вн., длина ${mm(m)} мм`,
  label: 'Редуктор давления ¾″',
  card: 'Редуктор давления',
  var: '¾″ вн./вн.',
  thr: ['3/4″', '3/4″'],
  g: ['F', 'F']
});
add({
  id: 'mfpmp-mix-1',
  type: 'mfpmp',
  src: SP(SPN + '006', 29),
  rec: 'two',
  kind: 'mix',
  pp: [
    [0, 'lo'],
    [0, 'hi'],
    [2, 'lo']
  ],
  pn: ['Порт A', 'Порт B', 'Порт C'],
  series: 'Смесительные узлы',
  name: 'Клапан смесительный термостатический 1″, три порта (нар. резьба), ручка настройки сверху',
  label: 'Смесительный клапан термостатический 1″',
  card: 'Клапан смесительный термостатический',
  var: '1″'
});
add({
  id: 'mfmtr-meter-red',
  type: 'mfmtr',
  src: SP(TOP + '012', 1),
  rec: 'inline',
  axes: [0],
  kind: 'meter',
  series: 'Счётчики воды',
  name: m => `Счётчик воды крыльчатый, красный корпус, патрубки Ø${Math.round(2 * m.lo.rout)} мм, длина ${mm(m)} мм`,
  label: 'Счётчик красный',
  card: 'Счётчик воды',
  var: 'крыльчатый, красный'
});
add({
  id: 'mffil-valtec-389-04',
  type: 'mffil',
  src: 'sel/Valtec_VT.389.N.04_фильтр',
  rec: 'valtec',
  my: true,
  brand: 'Valtec',
  art: 'VT.389.N.04',
  series: 'Valtec',
  name: 'Фильтр механической очистки промывной Valtec VT.389.N.04, ½″, с манометром и дренажным краном',
  label: 'Valtec VT.389.N.04 ½″',
  card: 'Фильтр промывной с манометром',
  var: 'Valtec VT.389.N.04 ½″',
  websrc: 'https://valtec.ru/document/technical/VT.389-0916.pdf'
});

/* ---------- threaded fittings (sheets 100–220: СН 006 ~17…~137; the thread and the gender of an end are read from its ring, the extensions are told by the width of the body) ---------- */
const FIT = (id, nn, e) =>
  add({ id: 'mffit-' + id, type: 'mffit', src: SP(SPN + '006', nn), kind: 'fit', series: 'Резьбовые фитинги', ...e });
const EXT = [
  // [thread, body width, [sheet part ~NN, gender of the ends] …] — the length is measured from thread to thread
  [
    '1/2″',
    [
      [22, 'FM'],
      [33, 'FM'],
      [41, 'FM'],
      [54, 'FM'],
      [66, 'FM'],
      [89, 'FM'],
      [108, 'FM'],
      [117, 'FM'],
      [127, 'FM'],
      [132, 'FM'],
      [131, 'FM'],
      [42, 'MM'],
      [53, 'MM'],
      [65, 'MM']
    ]
  ],
  [
    '3/4″',
    [
      [20, 'FM'],
      [32, 'FM'],
      [39, 'FM'],
      [51, 'FM'],
      [63, 'FM'],
      [81, 'FM'],
      [98, 'FM'],
      [116, 'FM'],
      [123, 'FM'],
      [124, 'FM']
    ]
  ],
  [
    '1″',
    [
      [19, 'FM'],
      [31, 'FM'],
      [37, 'FM'],
      [49, 'FM'],
      [61, 'FM'],
      [74, 'FM'],
      [97, 'FM'],
      [107, 'FM'],
      [110, 'FM'],
      [109, 'FM']
    ]
  ]
];
for (const [t, list] of EXT)
  for (const [nn, gg] of list) {
    const gl = gg === 'FM' ? 'вн./нар.' : 'нар./нар.';
    // mn1: a bushing with a male thread at both ends is a nipple (the long one: a nipple-extension), with a female and a male thread — an extension
    const nip = gg === 'MM';
    FIT(`ext-${t.replace(/\D/g, '')}-${String(nn).padStart(3, '0')}`, nn, {
      rec: 'inline',
      axes: [2],
      kind: nip ? 'nipple' : 'ext',
      thr: [t, t],
      g: gg.split(''),
      name: m => (nip ? `Ниппель удлинённый ${FR[t]} нар./нар., длина ${mm(m)} мм` : `Удлинитель резьбовой ${FR[t]} ${gl}, длина ${mm(m)} мм`),
      label: m => (nip ? `Ниппель ${FR[t]} нар./нар. ${mm(m)} мм` : `Удлинитель ${FR[t]} ${gl} ${mm(m)} мм`),
      card: nip ? 'Ниппель резьбовой' : 'Удлинитель резьбовой',
      var: m => `${FR[t]} ${nip ? 'нар./нар.' : gl} · ${mm(m)} мм`
    });
  }
for (const [id, nn, t, tn] of [
  ['tee-34-34-12', 70, ['3/4″', '3/4″', '1/2″'], '¾″×¾″×½″'],
  ['tee-1-1-12', 71, ['1″', '1″', '1/2″'], '1″×1″×½″'],
  ['tee-1-1-34', 62, ['1″', '1″', '3/4″'], '1″×1″×¾″'],
  ['tee-34', 76, ['3/4″', '3/4″', '3/4″'], '¾″'],
  ['tee-12', 94, ['1/2″', '1/2″', '1/2″'], '½″']
])
  FIT(id, nn, {
    rec: 'two',
    pp: [
      [0, 'lo'],
      [0, 'hi'],
      [2, 'hi']
    ],
    pn: ['Порт A (проход)', 'Порт B (проход)', 'Порт C (ответвление)'],
    thr: t,
    g: ['F', 'F', 'F'],
    name: `Тройник резьбовой ${tn} вн., латунь`,
    label: `Тройник ${tn}`,
    card: 'Тройник резьбовой',
    var: tn,
    kind: 'tee'
  });
for (const [id, nn, t, tn] of [
  ['cross-12', 93, '1/2″', '½″'],
  ['cross-34', 75, '3/4″', '¾″'],
  ['cross-1', 57, '1″', '1″']
])
  FIT(id, nn, {
    rec: 'two',
    pp: [
      [0, 'lo'],
      [0, 'hi'],
      [2, 'lo'],
      [2, 'hi']
    ],
    pn: ['Порт A', 'Порт B', 'Порт C', 'Порт D'],
    thr: [t, t, t, t],
    g: ['F', 'F', 'F', 'F'],
    name: `Крестовина резьбовая ${tn} вн., четыре выхода`,
    label: `Крестовина ${tn}`,
    card: 'Крестовина резьбовая',
    var: tn,
    kind: 'cross'
  });
for (const [nn, tn, ti] of [
  [64, '1″', '1'],
  [88, '¾″', '34'],
  [96, '½″', '12']
])
  FIT('union-' + ti, nn, {
    rec: 'inline',
    axes: [2],
    kind: 'union',
    name: m => `Американка (разъёмное соединение) ${tn} нар./вн., длина ${mm(m)} мм`,
    label: `Американка ${tn}`,
    card: 'Американка',
    var: tn
  });
for (const [nn, tag] of [
  [99, 'Переход ½″ вн. × 1″ вн.'],
  [100, 'Переход ¾″ вн. × 1″ вн.'],
  [119, 'Переход ½″ вн. × ¾″ вн.'],
  [101, 'Переход ¾″ нар. × 1″ вн.'],
  [106, 'Переход ½″ нар. × 1″ вн.'],
  [118, 'Переход ½″ нар. × ¾″ вн.']
])
  FIT('adapter-' + nn, nn, {
    rec: 'inline',
    axes: [0],
    kind: 'adapter',
    name: m => `${tag}, длина ${mm(m)} мм`,
    label: tag,
    card: 'Переход резьбовой',
    var: tag.replace('Переход ', '')
  });

/* ---------- mn1: the bushings and the fittings of the archive that were not entered (sheets 164–219: СН 006 ~72…~136); the thread and the gender of every end are
   told by the ring of the opening (tools/mfx-measure.js) and checked by the picture: an end with a male thread is a hollow spigot, an end with a female one is a bore ---------- */
// [part ~NN, axis, [thread a, thread b], [gender a, gender b], kind, name, label, card, var]
const MN1_FIT = [
  [134, 2, ['1/2″', '1/2″'], ['M', 'M'], 'nipple', 'Ниппель (бочонок) ½″ нар./нар., латунь', 'Ниппель ½″', 'Ниппель резьбовой', '½″ нар./нар.'],
  [126, 2, ['3/4″', '3/4″'], ['M', 'M'], 'nipple', 'Ниппель (бочонок) ¾″ нар./нар., латунь', 'Ниппель ¾″', 'Ниппель резьбовой', '¾″ нар./нар.'],
  [115, 2, ['1″', '1″'], ['M', 'M'], 'nipple', 'Ниппель (бочонок) 1″ нар./нар., латунь', 'Ниппель 1″', 'Ниппель резьбовой', '1″ нар./нар.'],
  [82, 1, ['1/2″', '1/2″'], ['M', 'M'], 'nipple', 'Ниппель-бочонок ½″ нар./нар., длинный, латунь', 'Бочонок ½″ длинный', 'Ниппель резьбовой', '½″ нар./нар. · бочонок 52 мм'],
  [95, 0, ['1/2″', '1/2″'], ['F', 'F'], 'coupling', 'Муфта резьбовая ½″ вн./вн., шестигранная', 'Муфта ½″', 'Муфта резьбовая', '½″ вн./вн.'],
  [90, 0, ['3/4″', '3/4″'], ['F', 'F'], 'coupling', 'Муфта резьбовая ¾″ вн./вн., латунь, шестигранная', 'Муфта ¾″', 'Муфта резьбовая', '¾″ вн./вн.'],
  [72, 0, ['1″', '1″'], ['F', 'F'], 'coupling', 'Муфта резьбовая 1″ вн./вн., латунь, шестигранная', 'Муфта 1″', 'Муфта резьбовая', '1″ вн./вн.'],
  [113, 2, ['1/2″', '1/2″'], ['M', 'F'], 'ext', 'Удлинитель резьбовой ½″ нар./вн., никель', 'Удлинитель ½″ нар./вн.', 'Удлинитель резьбовой', '½″ нар./вн. · 39 мм, никель'],
  [92, 2, ['3/4″', '3/4″'], ['M', 'F'], 'ext', 'Удлинитель резьбовой ¾″ нар./вн., никель', 'Удлинитель ¾″ нар./вн.', 'Удлинитель резьбовой', '¾″ нар./вн. · 47 мм, никель'],
  [73, 0, ['1″', '3/4″'], ['M', 'M'], 'adapter', 'Переход 1″ нар. × ¾″ нар.', 'Переход 1″ нар. × ¾″ нар.', 'Переход резьбовой', '1″ нар. × ¾″ нар.'],
  [102, 0, ['1″', '3/4″'], ['M', 'M'], 'adapter', 'Переход 1″ нар. × ¾″ нар., удлинённый', 'Переход 1″ нар. × ¾″ нар. длинный', 'Переход резьбовой', '1″ нар. × ¾″ нар. длинный'],
  [120, 2, ['1″', '3/4″'], ['M', 'M'], 'adapter', 'Переход 1″ нар. × ¾″ нар., втулка', 'Переход 1″ нар. × ¾″ нар. втулка', 'Переход резьбовой', '1″ нар. × ¾″ нар. втулка'],
  [105, 2, ['1 1/4″', '1″'], ['M', 'M'], 'adapter', 'Переход 1¼″ нар. × 1″ нар.', 'Переход 1¼″ нар. × 1″ нар.', 'Переход резьбовой', '1¼″ нар. × 1″ нар.'],
  [121, 0, ['3/4″', '1/2″'], ['M', 'M'], 'adapter', 'Переход ¾″ нар. × ½″ нар.', 'Переход ¾″ нар. × ½″ нар.', 'Переход резьбовой', '¾″ нар. × ½″ нар.'],
  [129, 2, ['3/4″', '1/2″'], ['M', 'M'], 'adapter', 'Переход ¾″ нар. × ½″ нар., втулка', 'Переход ¾″ нар. × ½″ нар. втулка', 'Переход резьбовой', '¾″ нар. × ½″ нар. втулка'],
  [91, 2, ['3/4″', '1″'], ['M', 'F'], 'adapter', 'Переход ¾″ нар. × 1″ вн.', 'Переход ¾″ нар. × 1″ вн.', 'Переход резьбовой', '¾″ нар. × 1″ вн.'],
  [111, 2, ['1/2″', '3/4″'], ['M', 'F'], 'adapter', 'Переход ½″ нар. × ¾″ вн., удлинённый', 'Переход ½″ нар. × ¾″ вн. длинный', 'Переход резьбовой', '½″ нар. × ¾″ вн. длинный']
];
for (const [nn, ax, thr, g, kind, name, label, card, vr] of MN1_FIT)
  FIT(`${kind}-${thr[0].replace(/\D/g, '')}-${nn}`, nn, {
    rec: 'inline',
    axes: [ax],
    kind,
    thr,
    g,
    name: m => `${name}, длина ${mm(m)} мм`,
    label,
    card,
    var: vr
  });
// closed female caps ½″ (a cap with a groove for an O-ring: sheets 218, 219)
for (const [nn, hh, sq] of [
  [135, 20, 'с квадратом под ключ'],
  [136, 15, 'гладкая']
])
  FIT('cap-12-' + nn, nn, {
    rec: 'stand',
    kind: 'cap',
    endLen: true,
    ax: 2,
    side: 'lo',
    pick: 0,
    thr: ['1/2″'],
    g: ['F'],
    name: `Заглушка-колпачок ½″ вн., ${sq}, высота ${hh} мм`,
    label: `Заглушка ½″ вн. (${sq})`,
    card: 'Заглушка резьбовая',
    var: `½″ вн. ${sq}`
  });

/* ---------- mn1: the collectors that the first pass did not find (cut from the scenes of the boiler room, docs/MODELS.md «Нарезка сцен») ---------- */
const SCENE = 'sel/Котельная_модели';
// a black steel box with the openings on three sides (the hydraulic separator / collector of a boiler room)
add({
  id: 'mfcol-sep-6',
  type: 'mfcol',
  src: 'cut/mfcol-sep-6',
  crop: { scene: SCENE, box: [2466, 3300, 1500, 1620, 730, 1070], note: 'чёрный коллектор котельной (сцена Котельная_модели, X 2466…3274 в файле)' },
  rec: 'ports',
  series: 'Гидравлические коллекторы',
  name: 'Коллектор распределительный чёрный (сталь), 6 отводов 1″ сверху, 2 присоединения 1″ снизу, на торце два 1″ вн.',
  label: 'Коллектор чёрный 6 отводов',
  card: 'Коллектор чёрный (котельная)',
  var: '6 + 2 + 2',
  origin: [2573.7, 1575, 989.8],
  meta: { comb: 'pair', thrIn: '1″', thrOut: '1″', n: 6, pitch: 125, w: 808, black: true },
  ports: [
    ...[2573.7, 2698.7, 2823.7, 2948.7, 3073.7, 3198.7].map((x, k) => ({ id: 'o' + k, s: 'ot', d: 25, p: [x, 1575, 989.8], dir: [0, 0, 1], thr: '1″', n: `Отвод ${k + 1} (сверху), 1″ накидная гайка` })),
    ...[3089.7, 3214.7].map((x, k) => ({ id: 'u' + k, s: 'otr', d: 25, p: [x, 1575, 742.3], dir: [0, 0, -1], thr: '1″', n: `Присоединение ${k + 1} (снизу), 1″ накидная гайка` })),
    { id: 'sS', s: 'ot', d: 25, p: [2466.2, 1575, 903], dir: [-1, 0, 0], thr: '1″', n: 'Торец слева, 1″ вн. резьба' },
    { id: 'sC', s: 'otr', d: 25, p: [2466.2, 1575, 829.2], dir: [-1, 0, 0], thr: '1″', n: 'Торец слева (нижний), 1″ вн. резьба' }
  ]
});
// a brass comb: a tube Ø38 with seven outlets Ø16 on the top, a female 1¼″ socket at one end and a female ¾″ cap at the other
add({
  id: 'mfcol-brass-7',
  type: 'mfcol',
  src: 'cut/mfcol-brass-7',
  crop: { scene: SCENE, box: [3800, 4190, 1500, 1580, 170, 270], note: 'латунная гребёнка на 7 отводов (сцена Котельная_модели, X 3807…4187 в файле)' },
  rec: 'ports',
  series: 'Гребёнки латунные',
  name: 'Гребёнка латунная на 7 отводов Ø16 (труба Ø38), вход 1¼″ вн., конец ¾″ вн.',
  label: 'Гребёнка латунная 7 отводов',
  card: 'Гребёнка латунная',
  var: '7 отводов Ø16',
  origin: [3857.7, 1542.4, 260.1],
  meta: { comb: 'single', thrIn: '1 1/4″', thrOut: '1/2″', n: 7, pitch: 50, w: 364 },
  ports: [
    { id: 'S', s: 'ot', d: 32, p: [3823.1, 1542.9, 197.8], dir: [-1, 0, 0], thr: '1 1/4″', n: 'Ввод слева, 1¼″ вн. резьба (гнездо накидной гайки)' },
    { id: 'F', s: 'ot', d: 20, p: [4186.8, 1542.1, 199.1], dir: [1, 0, 0], thr: '3/4″', n: 'Торец справа, ¾″ вн. резьба' },
    ...[3857.7, 3907.7, 3957.7, 4007.7, 4057.7, 4107.7, 4157.7].map((x, k) => ({ id: 'o' + k, s: 'ot', d: 16, p: [x, 1542.4, 260.1], dir: [0, 0, 1], thr: null, n: `Отвод ${k + 1}, труба Ø16 (конец под пайку или обжим)` }))
  ]
});
// a PPR collector with four valves (the white body, the green handwheels)
add({
  id: 'mfcol-ppr-4',
  type: 'mfcol',
  src: 'sel/Котельная_модели_биметал_пп_фитинги__002',
  rec: 'ports',
  series: 'Коллекторы ППР',
  name: 'Коллектор ППР вертикальный на 4 выхода с вентилями (корпус белый, маховики зелёные), выходы ½″ вн.',
  label: 'Коллектор ППР 4 выхода',
  card: 'Коллектор ППР с вентилями',
  var: '4 выхода',
  origin: [6483.3, 5213.2, 962.7],
  meta: { comb: 'single', thrIn: '1″', thrOut: '1/2″', n: 4, pitch: 45, w: 190, vertical: true },
  ports: [
    { id: 'S', s: 'hvs', d: 25, p: [6483.3, 5213.2, 962.7], dir: [0, 0, 1], thr: '1″', n: 'Ввод сверху, 1″ вн. резьба' },
    { id: 'F', s: 'hvs', d: 20, p: [6483.3, 5213.4, 773], dir: [0, 0, -1], thr: '3/4″', n: 'Торец снизу, ¾″ нар. резьба' },
    ...[930.4, 885.4, 840.4, 795.4].map((z, k) => ({ id: 'o' + k, s: 'hvs', d: 16, p: [6488, 5258.1, z], dir: [0, 1, 0], thr: '1/2″', n: `Выход ${k + 1}, ½″ вн. резьба` }))
  ]
});

/* ---------- mj1: the models replace the generated parts of the node (meta.as — the old kind of the part that the model draws; docs/MODELS.md, «Модель вместо генерации») ---------- */
// safety valves (the inlet at the bottom, the outlet at the side; both are ½″ female)
for (const [nn, id, hh] of [
  [35, '118', 'высота 83 мм'],
  [45, '128', 'высота 70 мм']
])
  add({
    id: 'mfrdc-safety-' + id,
    type: 'mfrdc',
    src: SP(SPN + '006', nn),
    rec: 'two',
    kind: 'safety',
    endLen: true,
    pp: [
      [2, 'lo'],
      [0, 'hi']
    ],
    pn: ['Вход (снизу)', 'Выход (сбоку)'],
    thr: ['1/2″', '1/2″'],
    series: 'Клапаны предохранительные',
    name: m => `Клапан предохранительный ½″ ${GEN[m.pp[0].g]}/${GEN[m.pp[1].g]}, красный колпак, ${hh}`,
    label: `Клапан предохранительный ½″ (${hh.replace('высота ', '')})`,
    card: 'Клапан предохранительный',
    var: `½″ · ${hh.replace('высота ', '')}`
  });
// 90° elbows with female threads (the arm is read from the file)
for (const [nn, t, tn, ti] of [
  [78, '1/2″', '½″', '12'],
  [60, '3/4″', '¾″', '34'],
  [40, '1″', '1″', '1']
])
  add({
    id: 'mffit-elbow-' + ti,
    type: 'mffit',
    src: SP(SPN + '006', nn),
    rec: 'two',
    kind: 'elbow',
    arm: true,
    pp: [
      [0, 'hi'],
      [2, 'hi']
    ],
    pn: ['Порт A', 'Порт B'],
    thr: [t, t],
    g: ['F', 'F'],
    series: 'Резьбовые фитинги',
    name: `Угольник 90° ${tn} вн./вн., латунь`,
    label: `Угольник 90° ${tn}`,
    card: 'Угольник 90° резьбовой',
    var: tn
  });
add({
  id: 'mfvlv-balance-12',
  type: 'mfvlv',
  src: SP(TOP + '001', 8),
  rec: 'inline',
  axes: [0],
  kind: 'balance',
  series: 'Краны и вентили',
  name: m => `Клапан запорно-балансировочный ½″ вн./вн., красный маховик, длина ${mm(m)} мм`,
  label: 'Клапан балансировочный ½″',
  card: 'Клапан балансировочный',
  var: '½″ вн./вн.',
  thr: ['1/2″', '1/2″'],
  g: ['F', 'F'],
  meta: { top: [0, 0, 1] }
});
add({
  id: 'mfpmp-mix3-34',
  type: 'mfpmp',
  src: SP(SPN + '006', 14),
  rec: 'two',
  kind: 'mix3',
  pp: [
    [0, 'lo'],
    [0, 'hi'],
    [2, 'lo']
  ],
  pn: ['Порт A', 'Порт B', 'Порт C (снизу)'],
  thr: ['3/4″', '3/4″', '3/4″'],
  g: ['M', 'M', 'M'],
  series: 'Смесительные узлы',
  name: 'Клапан трёхходовой смесительный ¾″, ручка сверху, накидные гайки на проходе',
  label: 'Клапан трёхходовой ¾″',
  card: 'Клапан трёхходовой смесительный',
  var: '¾″'
});
add({
  id: 'mfvlv-drain-12',
  type: 'mfvlv',
  src: SP(SPN + '006', 50),
  rec: 'stand',
  kind: 'drain',
  ax: 2,
  side: 'lo',
  series: 'Краны и вентили',
  name: 'Кран дренажный ½″ нар., штуцер под шланг, чёрная ручка',
  label: 'Кран дренажный ½″',
  card: 'Кран дренажный',
  var: '½″ нар.'
});
add({
  id: 'mfrdc-thermo-12',
  type: 'mfrdc',
  src: SP(SPN + '006', 28),
  rec: 'stand',
  kind: 'thermo',
  ax: 2,
  side: 'lo',
  pick: 1,
  series: 'Манометры и термометры',
  name: 'Термометр биметаллический Ø100 мм, погружной щуп, штуцер ½″ нар.',
  label: 'Термометр Ø100',
  card: 'Термометр',
  var: 'Ø100 · ½″'
});
add({
  id: 'mfvlv-union-12',
  type: 'mfvlv',
  src: SP(TOP + '001', 4),
  rec: 'inline',
  axes: [2],
  kind: 'ballam',
  thr: ['1/2″', '1/2″'],
  g: ['F', 'M'],
  series: 'Краны и вентили',
  name: m => `Кран шаровой ½″ с американкой, красная ручка, длина ${mm(m)} мм`,
  label: 'Кран с американкой ½″',
  card: 'Кран шаровой с американкой',
  var: '½″'
});
// PPR pipe pieces (the part «Отрезок»): the model is stretched along the pipe
for (const [id, src, col] of [
  ['cold', SP(TOP + '003', 3), 'синяя (холодная вода)'],
  ['hot', SP(TOP + '005', 3), 'красная (горячая вода)']
])
  add({
    id: 'mffit-pipe-' + id,
    type: 'mffit',
    src,
    rec: 'inline',
    axes: [0],
    kind: 'pipe',
    thr: [null, null],
    g: ['?', '?'],
    dia: 20,
    series: 'Трубы PPR',
    name: m => `Отрезок трубы PPR Ø20, ${col}, длина ${mm(m)} мм`,
    label: `Отрезок трубы PPR Ø20 ${id === 'cold' ? 'синий' : 'красный'}`,
    card: 'Отрезок трубы PPR',
    var: id === 'cold' ? 'синий' : 'красный'
  });
// the old kinds that the existing models draw (the choice by the thread of the line: the first record of the thread wins)
/* ---------- mo1: the safety group, the flow meter and the end group of the collector are cut out of the archive (they replace the generated sgroup / flowm / endgrp) ---------- */
// the safety group of the boiler room (the scene Котельная_модели, the fine cut ~15): a brass console with a pressure gauge, an air vent and a safety valve; one connection (the thread at the bottom),
// the pipe stub at the side is not a port (the pipe is cut off)
add({
  id: 'mfpmp-sgroup-1',
  type: 'mfpmp',
  src: 'cut/mfpmp-sgroup-1',
  crop: { scene: 'sel/Котельная_модели', box: [2476, 2529, 1312, 1455, 631, 781], note: 'группа безопасности котельной (сцена Котельная_модели, мелкая нарезка ~15; манометр, воздухоотводчик, предохранительный клапан)' },
  rec: 'ports',
  my: true,
  series: 'Группа безопасности',
  name: 'Группа безопасности котла: консоль с манометром, воздухоотводчиком и предохранительным клапаном, одно присоединение снизу',
  label: 'Группа безопасности',
  card: 'Группа безопасности',
  var: 'манометр + воздухоотводчик + клапан',
  origin: [2502.14, 1405.92, 663.4],
  meta: { kind: 'sgroup', face: [0, 1, 0], note: 'сброс клапана и боковой патрубок — не порты системы' },
  ports: [{ id: 'a', s: '', d: 20, p: [2502.14, 1405.92, 663.4], dir: [0, 0, -1], thr: '3/4″', n: 'Присоединение снизу, ¾″ (по наружному радиусу резьбы 13,5 мм — по форме)' }]
});
// the rotameter of a block collector (the red collar with the clear tube on the supply bar): the vertical part cut off the block of 3 outlets
add({
  id: 'mfrdc-flowm-1',
  type: 'mfrdc',
  src: 'cut/mfrdc-flowm-1',
  crop: { scene: SP(SPN + '012', 3), box: [523.5, 553.5, 1437, 1468, 291, 347], tri: true, mats: ['mat8', 'mat14', 'mat17'], note: 'ротаметр блочного коллектора (красная манжета и прозрачная колба на подающей балке)' },
  rec: 'ports',
  my: true,
  series: 'Расходомеры',
  name: 'Расходомер (ротаметр) коллекторный: красная манжета и колба, вертикальный, Ø28×53',
  label: 'Расходомер (ротаметр)',
  card: 'Расходомер (ротаметр)',
  var: 'Ø28 × 53 мм',
  origin: [538.5, 1452, 292],
  meta: { kind: 'flowm', len: 53.5, flow: 'z', fixed: true },
  ports: [
    { id: 'a', s: '', d: 20, p: [538.5, 1452, 292], dir: [0, 0, -1], n: 'Вход (снизу, в патрубок балки)' },
    { id: 'b', s: '', d: 20, p: [538.5, 1452, 345.5], dir: [0, 0, 1], n: 'Колба сверху' }
  ]
});
// the end group of a block collector: the end of the bar with the air vent on the top and the drain cock below (cut across the bar of the block of 3 outlets)
add({
  id: 'mffit-endgrp-1',
  type: 'mffit',
  src: 'cut/mffit-endgrp-1',
  crop: { scene: SP(SPN + '012', 3), box: [672.5, 728.5, 1431, 1473, 209, 359], tri: true, mats: ['mat4', 'mat8', 'mat9', 'mat22'], note: 'концевая группа балки блочного коллектора: воздухоотводчик сверху, дренажный кран снизу, обрезок балки' },
  rec: 'ports',
  series: 'Концевая группа',
  name: 'Концевая группа коллектора: воздухоотводчик сверху и дренажный кран снизу на конце балки',
  label: 'Концевая группа (воздухоотводчик + дренаж)',
  card: 'Воздухоотводчик и концевая группа',
  var: 'Концевая группа (воздухоотводчик + дренаж)',
  // frame of a one-port part that ends the run: the body from the port along +z, the top of the vent along +y (the face): the file axes y, z, x
  ax3: ['y', 'z', 'x'],
  origin: [663.5, 1452, 272],
  meta: { kind: 'endgrp', len: 62.5 },
  ports: [{ id: 'a', s: '', d: 25, p: [663.5, 1452, 272], dir: [-1, 0, 0], n: 'Присоединение к балке (торец обрезка)' }]
});

// mo1: the second pump of the file Труби_опалення…002 (green motor, black terminal box, union nuts), 120 mm beside the first one (it is cut off by the box in the file)
add({
  id: 'mfpmp-green-union',
  type: 'mfpmp',
  src: 'cut/mfpmp-green-union',
  crop: { scene: 'sel/' + TOP + '002', box: [640, 850, 110, 225, -50, 140], note: 'второй насос файла 002 (зелёный, чёрная клеммная коробка), правее и дальше от первого' },
  rec: 'ports',
  kind: 'pump',
  series: 'Насосы',
  name: 'Насос циркуляционный с накидными гайками, зелёный, чёрная клеммная коробка',
  label: 'Насос зелёный с коробкой',
  card: 'Насос циркуляционный',
  var: 'зелёный с клеммной коробкой',
  origin: [651.4, 168.8, 27.59],
  meta: { kind: 'pump', flow: 'x', len: 186 },
  ports: [
    { id: 'a', s: '', d: 30, p: [651.4, 168.8, 27.59], dir: [-1, 0, 0], n: 'Вход, Ø30 (накидная гайка, по форме)' },
    { id: 'b', s: '', d: 30, p: [837.4, 168.8, 27.59], dir: [1, 0, 0], n: 'Выход, Ø30 (накидная гайка, по форме)' }
  ]
});

const AS = {
  'mfpmp-sgroup-1': 'sgroup',
  'mfrdc-flowm-1': 'flowm',
  'mffit-endgrp-1': 'endgrp',
  'mfvlv-lever-12-nf': 'ball',
  'mfvlv-lever-34-nf': 'ball',
  'mfvlv-butterfly-12s': 'ballbf',
  'mfvlv-butterfly-34s': 'ballbf',
  'mfvlv-butterfly-1s': 'ballbf',
  'mfvlv-butterfly-12': 'flag',
  'mfvlv-butterfly-34': 'flag',
  'mfvlv-butterfly-1': 'flag',
  'mfvlv-rad-straight': 'tvalve',
  'mfrdc-reducer-34': 'reducer',
  'mfpmp-mix-1': 'tmix',
  'mffit-union-12': 'american',
  'mffit-union-34': 'american',
  'mffit-union-1': 'american',
  'mffit-tee-12': 'tee',
  'mffit-tee-34': 'tee',
  'mfvlv-balance-12': 'balance',
  'mfpmp-mix3-34': 'mix3',
  'mfvlv-drain-12': 'drain',
  'mfrdc-thermo-12': 'thermo',
  'mfvlv-union-12': 'ballam',
  'mffit-pipe-cold': 'pipe',
  'mfrdc-safety-118': 'safety',
  'mffit-elbow-12': 'elbow',
  'mffit-elbow-34': 'elbow',
  'mffit-elbow-1': 'elbow',
  // mn1: the bushings and the fittings that draw the generated nipple, coupling, reducer and plug
  'mffit-nipple-12-134': 'nipple',
  'mffit-nipple-34-126': 'nipple',
  'mffit-nipple-1-115': 'nipple',
  'mffit-coupling-12-95': 'coupling',
  'mffit-coupling-34-90': 'coupling',
  'mffit-coupling-1-72': 'coupling',
  'mffit-adapter-99': 'reduce',
  'mffit-adapter-100': 'reduce',
  'mffit-adapter-119': 'reduce',
  'mffit-adapter-114-105': 'reduce',
  'mffit-cap-12-135': 'cap'
};
const VOL = {
  'mftnk-red-8': 8,
  'mftnk-grey-8': 8,
  'mftnk-red-18': 18,
  'mftnk-white-18': 18,
  'mftnk-red-24': 24,
  'mftnk-red-35': 35
};
for (const e of TABLE) {
  if (AS[e.id]) e.meta = { ...(e.meta || {}), as: AS[e.id], ...(AS[e.id] === 'reduce' || AS[e.id] === 'cap' ? { fixed: true } : {}) };
  if (VOL[e.id]) e.meta = { ...(e.meta || {}), vol: VOL[e.id] };
}

/* ---------- measuring (--measure) ---------- */
function measureEntry(e, inbox) {
  const M = require('./mfx-measure.js');
  if (e.rec === 'ports') return {};
  const V = M.readV(path.join(inbox, e.src));
  const bb = M.bbox(V);
  const out = { bb: [bb.mn.map(r2), bb.mx.map(r2)] };
  const near = (x, y, t) => Math.abs(x - y) <= t;
  if (e.rec === 'block') {
    // bar ends: the rings of the 1″ mouth (r 15.5 / 19) across x; the outlets: the rings of the euro-cone end (r 8.5 / 13.7) across z
    const px = M.rings(V, 0).filter(p => p.n >= 100 && near(p.rin, 15.5, 0.3) && near(p.rout, 19, 0.3));
    const pz = M.rings(V, 2).filter(p => p.n >= 100 && near(p.rin, 8.5, 0.3) && near(p.rout, 13.67, 0.3));
    const bars = [...new Set(px.map(p => p.c.join(',')))]
      .map(k => k.split(',').map(Number))
      .sort((a, b) => a[1] - b[1]);
    if (bars.length !== 2) throw new Error(e.id + ': bars found ' + bars.length);
    out.x0 = Math.min(...px.map(p => p.pos));
    out.x1 = Math.max(...px.map(p => p.pos));
    out.bars = bars.map(([y, z]) => {
      const zo = Math.min(...pz.filter(p => Math.abs(p.c[1] - y) < 3 && p.pos < z).map(p => p.pos));
      const xs = pz
        .filter(p => p.pos === zo && Math.abs(p.c[1] - y) < 3)
        .map(p => p.c[0])
        .sort((a, b) => a - b);
      return { y, z, zo, xs };
    });
    if (out.bars[0].xs.length !== e.n || out.bars[1].xs.length !== e.n)
      throw new Error(e.id + ': outlets ' + out.bars.map(b => b.xs.length));
  }
  if (e.rec === 'inline') {
    // the openings along the axis of the flow: given (e.ax) or the axis of the longest pair of rings among e.axes
    let best = null;
    for (const a of e.axes || [0, 1, 2]) {
      const en = M.ends(V, a);
      if (en && (!best || en.len > best.en.len)) best = { a, en };
    }
    if (!best) throw new Error(e.id + ': no pair of openings');
    out.ax = best.a;
    out.lo = best.en.lo;
    out.hi = best.en.hi;
  }
  if (e.rec === 'manual' || e.rec === 'valtec') return out;
  if (e.rec === 'two') {
    // openings on different axes (an angle valve, a three-way valve): the ring at the low or the high end of every given axis
    out.pp = e.pp.map(([a, side]) => {
      const R = M.rings(V, a).filter(r => r.rin > (e.minr || 4));
      const r = side === 'hi' ? R[R.length - 1] : R[0];
      if (!r) throw new Error(e.id + ': no ring on ' + a);
      return { ax: a, side, ...r, ...M.endKind(r) };
    });
  }
  if (e.rec === 'stand') {
    // a one-port part: the ring of the opening at the low or the high end of the axis e.ax
    const R = M.rings(V, e.ax).filter(r => r.rin > (e.minr || 2.5));
    const r = e.pick != null ? R[e.pick] : e.side === 'hi' ? R[R.length - 1] : R[0];
    if (!r) throw new Error(e.id + ': no ring');
    out.ax = e.ax;
    out.ring = { ...r, ...M.endKind(r) };
  }
  if (e.rec === 'comb') {
    // the bar along x (the openings at its ends), the outlets along y at the low plane (the valves on top)
    const en = M.ends(V, 0);
    const R = M.rings(V, 1).filter(r => r.rin > 2.5);
    const y0 = R[0].pos;
    const outs = R.filter(r => r.pos <= y0 + 0.8).sort((a, b) => a.c[0] - b.c[0]);
    out.lo = en.lo;
    out.hi = en.hi;
    out.outs = outs.map(r => ({ x: r.c[0], z: r.c[1], y: r.pos, ...M.endKind(r), rin: r.rin, rout: r.rout }));
  }
  return out;
}

/* ---------- builders ---------- */
/** model.json fragments of a collector block: the lower bar is the return, the upper (nearer to the wall, with the flow meters) is the supply. */
function buildBlock(e, m) {
  const [low, up] = m.bars;
  const ports = [];
  const bar = (pre, sys, b, who) => {
    ports.push({
      id: pre + 'S',
      s: sys,
      d: 25,
      p: [m.x0, b.y, b.z],
      dir: [-1, 0, 0],
      n: `${who}: ввод 1″ (внутр. резьба)`
    });
    ports.push({
      id: pre + 'F',
      s: sys,
      d: 25,
      p: [m.x1, b.y, b.z],
      dir: [1, 0, 0],
      n: `${who}: торец 1″ (воздухоотводчик и спуск рядом)`
    });
    b.xs.forEach((x, k) =>
      ports.push({
        id: pre + k,
        s: sys,
        d: 20,
        p: [x, b.y, b.zo],
        dir: [0, 0, -1],
        n: `${who}: выход ${k + 1}, ¾″ евроконус`
      })
    );
  };
  bar('s', 'ot', up, 'Подача');
  bar('r', 'otr', low, 'Обратка');
  const pitch = r2((low.xs[low.xs.length - 1] - low.xs[0]) / Math.max(1, e.n - 1));
  return {
    axes: ['x', '-y', 'z'],
    origin: [low.xs[0], low.y, low.zo],
    meta: {
      comb: 'pair',
      n: e.n,
      pitch,
      thrIn: '1″',
      thrOut: '3/4″',
      closed: ['sF', 'rF'],
      w: r2(m.x1 - m.x0),
      gap: r2(up.z - low.z),
      flowm: e.fm
    },
    ports
  };
}

/** The point on the axis a at the position pos with the centre c (the two other axes in their order). */
const P3 = (a, pos, c) => {
  const o = [0, 1, 2].filter(i => i !== a),
    p = [0, 0, 0];
  p[a] = pos;
  p[o[0]] = c[0];
  p[o[1]] = c[1];
  return p;
};
const dirOf = (a, sg) => [0, 1, 2].map(i => (i === a ? sg : 0));
/** The thread and the gender of an opening ring: the entry of the table overrides (e.thr = [a, b], e.g. ['3/4″', '3/4″']; e.g = ['F', 'M']). */
function kindOf(e, k, ring) {
  const thr = e.thr ? e.thr[k] : ring.thr;
  const g = e.g ? e.g[k] : ring.g;
  return { thr: thr || null, g };
}
const portName = (who, thr, g, d) =>
  thr ? `${who}, ${FR[thr]}${g === 'M' ? ' нар.' : g === 'F' ? ' вн.' : ''} резьба` : d ? `${who}, Ø${d}` : who;
/** Two-port in-line part: a at the low end of the axis, b at the high one, the origin at a, the flow along the axis of the file. */
function buildInline(e, m) {
  const A = kindOf(e, 0, m.lo),
    B = kindOf(e, 1, m.hi);
  const a = P3(m.ax, m.lo.pos, m.lo.c),
    b = P3(m.ax, m.hi.pos, m.hi.c);
  const dia = (k, r) => (k.thr ? PD[k.thr] : e.dia || Math.round(2 * r.rin));
  const tp = {};
  if (A.thr) tp.a = A.thr;
  if (B.thr) tp.b = B.thr;
  return {
    axes: ['x', 'y', 'z'],
    origin: a,
    meta: { kind: e.kind, len: r2(m.hi.pos - m.lo.pos), flow: 'xyz'[m.ax], tp, ...(e.meta || {}) },
    ports: [
      {
        id: 'a',
        s: '',
        d: dia(A, m.lo),
        p: a,
        dir: dirOf(m.ax, -1),
        n: portName(e.pa || 'Вход', A.thr, A.g, dia(A, m.lo))
      },
      {
        id: 'b',
        s: '',
        d: dia(B, m.hi),
        p: b,
        dir: dirOf(m.ax, 1),
        n: portName(e.pb || 'Выход', B.thr, B.g, dia(B, m.hi))
      }
    ]
  };
}
/** Part with openings on different axes (the order of e.pp gives a, b, c): every port looks out along its axis; the origin is at the first port. */
function buildTwo(e, m) {
  const ports = [],
    tp = {};
  m.pp.forEach((r, k) => {
    const id = 'abc'[k],
      kd = kindOf(e, k, r);
    if (kd.thr) tp[id] = kd.thr;
    const d = kd.thr ? PD[kd.thr] : Math.round(2 * r.rin);
    ports.push({
      id,
      s: '',
      d,
      p: P3(r.ax, r.pos, r.c),
      dir: dirOf(r.ax, r.side === 'hi' ? 1 : -1),
      n: portName((e.pn || ['Вход', 'Выход', 'Порт C'])[k], kd.thr, kd.g, d)
    });
  });
  // the length a → b when both ports look out along one axis; the arm of the corner (the distance of the ports from the crossing of the axes) of an elbow / tee
  const len =
    ports.length > 1 &&
    ports[0].dir[0] === -ports[1].dir[0] &&
    ports[0].dir[1] === -ports[1].dir[1] &&
    ports[0].dir[2] === -ports[1].dir[2]
      ? r2(Math.hypot(...ports[1].p.map((v, i) => v - ports[0].p[i])))
      : undefined;
  // two ports on different axes: the arm of the corner (a → the crossing of the axes); the length of a part that ends the run: from the inlet to the far end of the body
  const arm =
    ports.length === 2 && !len
      ? r2(Math.abs([0, 1, 2].reduce((t, i) => t + (ports[1].p[i] - ports[0].p[i]) * ports[0].dir[i], 0)))
      : undefined;
  const endLen = e.endLen ? r2(m.bb[1][m.pp[0].ax] - m.pp[0].pos) : undefined;
  return {
    axes: ['x', 'y', 'z'],
    origin: ports[0].p,
    meta: {
      kind: e.kind,
      ...(len ? { len } : {}),
      ...(e.endLen ? { len: endLen } : {}),
      ...(e.arm ? { arm } : {}),
      tp,
      ...(e.meta || {})
    },
    ports
  };
}
/** One-port part standing on its opening: the port at the ring, looking out along the axis (low end −, high end +). */
function buildStand(e, m) {
  const k = kindOf(e, 0, m.ring);
  const p = P3(m.ax, m.ring.pos, m.ring.c);
  const tp = k.thr ? { a: k.thr } : {};
  return {
    axes: ['x', 'y', 'z'],
    origin: p,
    meta: {
      kind: e.kind,
      ...(e.endLen ? { len: r2(m.bb[1][m.ax] - m.ring.pos) } : {}),
      tp,
      ...(e.meta || {})
    },
    ports: [
      {
        id: 'a',
        s: '',
        d: k.thr ? PD[k.thr] : Math.round(2 * m.ring.rin),
        p,
        dir: dirOf(m.ax, e.side === 'hi' ? 1 : -1),
        n: portName(e.pa || 'Присоединение', k.thr, k.g, Math.round(2 * m.ring.rin))
      }
    ]
  };
}
/** A comb: the bar along x (S at the low end, F at the high one), the outlets (o0…) along −y of the file, mirrored to the room (axes x, −y, z). */
function buildComb(e, m) {
  const A = kindOf(e, 0, m.lo),
    B = kindOf(e, 1, m.hi);
  const o0 = m.outs[0];
  const tp = { S: A.thr, F: B.thr };
  const ports = [
    { id: 'S', s: '', d: PD[A.thr], p: P3(0, m.lo.pos, m.lo.c), dir: [-1, 0, 0], n: portName('Ввод', A.thr, A.g) },
    { id: 'F', s: '', d: PD[B.thr], p: P3(0, m.hi.pos, m.hi.c), dir: [1, 0, 0], n: portName('Торец', B.thr, B.g) }
  ];
  m.outs.forEach((o, k) => {
    tp['o' + k] = o.thr;
    ports.push({
      id: 'o' + k,
      s: '',
      d: PD[o.thr],
      p: [o.x, o.y, o.z],
      dir: [0, -1, 0],
      n: portName(`Выход ${k + 1}`, o.thr, o.g)
    });
  });
  const pitch = r2((m.outs[m.outs.length - 1].x - o0.x) / Math.max(1, m.outs.length - 1));
  return {
    axes: ['x', '-y', 'z'],
    origin: [m.lo.pos, m.lo.c[0], m.lo.c[1]],
    meta: { n: m.outs.length, pitch, tp, valves: true, ...(e.meta || {}) },
    ports
  };
}

/** The strainer Valtec VT.389.N.04: the openings along x at the axis y = 20, z = 0 (the left face has no round ring in the file: its place is the mirror of the right one). */
function buildValtec(e) {
  const tp = { a: '1/2″', b: '1/2″' };
  return {
    axes: ['x', 'y', 'z'],
    origin: [-0.9, 20, 0],
    meta: { kind: 'flush', len: 54.9, tp, hang: true, ...(e.meta || {}) },
    ports: [
      { id: 'a', s: '', d: 16, p: [-0.9, 20, 0], dir: [-1, 0, 0], n: 'Вход, ½″ вн. резьба' },
      { id: 'b', s: '', d: 16, p: [54, 20, 0], dir: [1, 0, 0], n: 'Выход, ½″ вн. резьба' }
    ]
  };
}
/** A part whose ports are written in the table (measured by hand on the rings of the file, see docs/MODELS.md): the origin and the ports are as in the entry. */
function buildPorts(e) {
  const tp = {};
  const ports = e.ports.map(q => {
    if (q.thr) tp[q.id] = q.thr;
    return { id: q.id, s: q.s, d: q.d, p: q.p, dir: q.dir, n: q.n };
  });
  return { axes: ['x', 'y', 'z'], origin: e.origin, meta: { ...(e.meta || {}), tp }, ports };
}
/** The hydraulic collector: the two bars (the upper — supply) with the openings of the separator on the left, the ends on the right and 3 + 3 outlets down; the numbers are measured by the rings of the file. */
function buildHydro() {
  const Y = 1290,
    zs = { u: 230, d: 70 },
    ze = { u: 212.5, d: 87.5 };
  const ports = [];
  const side = (pre, sys, who, u) => {
    ports.push({
      id: pre + 'S',
      s: sys,
      d: 25,
      p: [250, Y, u ? zs.u : zs.d],
      dir: [-1, 0, 0],
      n: `${who}: присоединение сепаратора слева, 1″ вн. резьба`
    });
    ports.push({
      id: pre + 'F',
      s: sys,
      d: 25,
      p: [1225, Y, u ? ze.u : ze.d],
      dir: [1, 0, 0],
      n: `${who}: торец справа, 1″ нар. резьба`
    });
    (u ? [565, 815, 1065] : [440, 690, 940]).forEach((x, k) =>
      ports.push({
        id: pre + k,
        s: sys,
        d: 25,
        p: [x, Y, 18],
        dir: [0, 0, -1],
        n: `${who}: выход ${k + 1}, 1″ нар. резьба`
      })
    );
  };
  side('s', 'ot', 'Подача (верхняя гребёнка)', true);
  side('r', 'otr', 'Обратка (нижняя гребёнка)', false);
  return {
    axes: ['x', 'y', 'z'],
    origin: [440, Y, 18],
    meta: { comb: 'pair', n: 3, pitch: 250, thrIn: '1″', thrOut: '1″', closed: ['sF', 'rF'], hydro: true },
    ports
  };
}

/* ---------- output ---------- */
function mats(dir, tag) {
  const f = path.join(dir, 'model.mtl');
  const out = {};
  if (fs.existsSync(f)) for (const x of fs.readFileSync(f, 'utf8').matchAll(/^newmtl\s+(\S+)/gm)) out[x[1]] = { tag };
  return out;
}
/** mo1: the size of a pump for the property «Типоразмер»: the thread (or the bore of the union) and the length from port to port, both are read from the model. */
function pumpSize(e, b) {
  if (e.type !== 'mfpmp' || e.kind !== 'pump') return {};
  const q = b.ports[0],
    L = b.meta.len != null ? b.meta.len : Math.round(Math.hypot(...q.p.map((v, i) => v - b.ports[1].p[i])));
  const tp = (b.meta.tp && b.meta.tp.a) || null;
  return { sz: `${tp ? FR[tp] || tp : 'Ø' + q.d} · ${L} мм` };
}
function json(e, dir, m) {
  const nm = x => (typeof x === 'function' ? x(m) : x);
  const b = {
    block: buildBlock,
    inline: buildInline,
    stand: buildStand,
    comb: buildComb,
    manual: buildHydro,
    ports: buildPorts,
    two: buildTwo,
    valtec: buildValtec
  }[e.rec](e, m);
  return {
    id: e.id,
    section: 'plumbing',
    type: e.type,
    brand: e.brand,
    series: e.series,
    art: e.art,
    name: nm(e.name),
    default: false,
    source: `owner's archive: ${(e.crop ? e.crop.scene : e.src).replace(/^(sel|sp)\//, '')}${e.crop ? ' (cut out of the scene)' : ''}, mm, Z up (tools/gen-mfx.js)`,
    units: 'mm',
    // mo1: my — the model stands with its wall side to the room in the file: the y axis is mirrored (the brackets / the back of the gauge / the motor go to the wall, −y)
    axes: e.ax3 || (e.my ? b.axes.map(a => (a === 'y' ? '-y' : a)) : b.axes),
    origin: b.origin,
    materials: mats(dir, nm(e.name)),
    parts: e.parts || [],
    meta: { label: nm(e.label), card: e.card, var: nm(e.var), ...(e.websrc ? { src: e.websrc } : {}), ...b.meta, ...pumpSize(e, b) },
    ports: b.ports
  };
}

/** The faces of an OBJ whose centre is inside the box [x0, x1, y0, y1, z0, z1] (a product cut out of a scene of the archive): { obj, mtl } text. */
function cropObj(dir, box, opt = {}) {
  const txt = fs.readFileSync(path.join(dir, 'model.obj'), 'utf8');
  const V = [],
    F = [];
  let mat = '';
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('usemtl')) mat = l.trim();
    else if (l.startsWith('f ')) F.push({ mat, ix: l.split(/\s+/).slice(1).map(t => parseInt(t, 10) - 1) });
  }
  // the shells of the mesh (vertices closer than 0.02 mm are one vertex): a shell is kept when its whole box is inside the box (a pipe that crosses the box is not)
  const key = new Map(),
    W = V.map((v, i) => {
      const k = v.map(x => Math.round(x / 0.02)).join(',');
      if (!key.has(k)) key.set(k, i);
      return key.get(k);
    });
  const par = V.map((_, i) => i);
  const find = i => {
    while (par[i] !== i) i = par[i] = par[par[i]];
    return i;
  };
  for (const f of F) for (let j = 1; j < f.ix.length; j++) par[find(W[f.ix[j]])] = find(W[f.ix[0]]);
  const bb = new Map();
  for (const f of F)
    for (const i of f.ix) {
      const r = find(W[i]),
        b = bb.get(r) || bb.set(r, [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]).get(r);
      for (let k = 0; k < 3; k++) {
        b[2 * k] = Math.min(b[2 * k], V[i][k]);
        b[2 * k + 1] = Math.max(b[2 * k + 1], V[i][k]);
      }
    }
  const inside = b => b.every((v, k) => (k % 2 ? v <= box[k] + 0.5 : v >= box[k] - 0.5));
  // opt.tri: the faces whose centre is in the box (a long bar is cut across), opt.mats: only the faces of these materials (mo1: the end group of a block collector)
  const cin = f => {
    const c = [0, 1, 2].map(k => f.ix.reduce((a, i) => a + V[i][k], 0) / f.ix.length);
    return c.every((v, k) => v >= box[2 * k] && v <= box[2 * k + 1]);
  };
  const keep = opt.tri
    ? F.filter(f => cin(f) && (!opt.mats || opt.mats.includes(f.mat.replace(/^usemtl\s+/, ''))))
    : F.filter(f => inside(bb.get(find(W[f.ix[0]]))) && (!opt.mats || opt.mats.includes(f.mat.replace(/^usemtl\s+/, ''))));
  const used = [...new Set(keep.flatMap(f => f.ix))].sort((a, b) => a - b),
    map = new Map(used.map((o, n) => [o, n + 1]));
  const out = ['mtllib model.mtl'];
  for (const i of used) out.push('v ' + V[i].map(v => v.toFixed(3)).join(' '));
  let cm = '';
  for (const f of keep) {
    if (f.mat !== cm) out.push((cm = f.mat));
    out.push('f ' + f.ix.map(i => map.get(i)).join(' '));
  }
  const names = new Set(keep.map(f => f.mat.replace(/^usemtl\s+/, '')));
  const mtl = fs
    .readFileSync(path.join(dir, 'model.mtl'), 'utf8')
    .split(/^(?=newmtl )/m)
    .filter(b => !b.startsWith('newmtl ') || names.has(b.split(/\s+/)[1]))
    .join('');
  return { obj: out.join('\n') + '\n', mtl };
}

const args = process.argv.slice(2);
const val = f => (args.indexOf(f) >= 0 ? args[args.indexOf(f) + 1] : null);
const check = args.includes('--check');
const pack = val('--pack');
const measure = val('--measure');
if (args.includes('--list')) {
  for (const t of TABLE) console.log(t.id, t.src);
  process.exit(0);
}
if (measure) {
  const M = {};
  for (const e of TABLE) M[e.id] = measureEntry(e, measure);
  fs.writeFileSync(MEAS, JSON.stringify(M, null, 1) + '\n');
  console.log('mfx: измерено ' + TABLE.length);
  process.exit(0);
}
const MS = JSON.parse(fs.readFileSync(MEAS, 'utf8'));
let bad = 0;
for (const e of TABLE) {
  const dir = path.join(ROOT, 'models', 'src', 'plumbing', e.type, e.id);
  if (pack && !check) {
    fs.mkdirSync(dir, { recursive: true });
    if (e.crop) {
      // a product cut out of a scene: the faces inside the box (tools/gen-mfx.js, e.crop), the scene is in the archive
      const c = cropObj(path.join(pack, e.crop.scene), e.crop.box, e.crop);
      fs.writeFileSync(path.join(dir, 'model.obj.gz'), zlib.gzipSync(Buffer.from(c.obj), { level: 9 }));
      fs.writeFileSync(path.join(dir, 'model.mtl'), c.mtl.replace(/^map_Kd.*\r?\n/gm, ''));
      fs.writeFileSync(path.join(dir, 'NAME.txt'), `${e.crop.scene.replace(/^sel\//, '')}: ${e.crop.note}; рамка в файле сцены (мм): ${e.crop.box.join(', ')}\n`);
    } else {
      const from = path.join(pack, e.src);
      fs.writeFileSync(
        path.join(dir, 'model.obj.gz'),
        zlib.gzipSync(fs.readFileSync(path.join(from, 'model.obj')), { level: 9 })
      );
      fs.writeFileSync(
        path.join(dir, 'model.mtl'),
        fs.readFileSync(path.join(from, 'model.mtl'), 'utf8').replace(/^map_Kd.*\r?\n/gm, '')
      );
      fs.copyFileSync(path.join(from, 'NAME.txt'), path.join(dir, 'NAME.txt'));
    }
  }
  const txt = JSON.stringify(json(e, dir, MS[e.id]), null, 2) + '\n';
  const f = path.join(dir, 'model.json');
  if (check) {
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) {
      console.log('устарел: ' + e.id);
      bad++;
    }
  } else {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(f, txt);
  }
}
if (check) {
  if (bad) process.exit(1);
  console.log('mfx: model.json актуальны (' + TABLE.length + ')');
} else console.log('mfx: записано ' + TABLE.length);
