/**
 * blocks/electrical/din-kinds
 *
 * The devices of the panel as data: one record — one kind (a new device is a new record here and its model in the library, no code).
 * Names carry no maker, series or article of the sample (the rule of the owner of 2026-12-24); the internal article is built by `dinArt`.
 *
 * A record: k — the key kept in the projects; n — the name; g — the group of the choice (`DIN_GROUPS`); art — the part of the article ЭМ-<art>-…, p — the poles
 * in it, sfx — its tail; w — the width in modules (a step of 0.5), wv — the widths to choose from; r — the rating of a new device, rv — the list to choose from, rw — { width: rating };
 * poles — the clamps along the row (absent — one per module, up to four); des — the letters of the designation (GOST 2.710); m — the id of the model, or
 * { width: id }; look — the face on the drawing (din-modules.js moduleSvg), short — the text of its plate, scr — the text on the screen; col — the colour in the list;
 * lab — the text printed on the face instead of the poles (3D); lev — the colour of the lever on the drawing (absent — almost black, as of a breaker); sch — the scheme: [symbol (`dinSchemeSvg`), clamps on top, clamps at the bottom]; hid — not offered (old projects only).
 * mk — the data of the sample printed on the face (din-print.js): ue — the voltage, V; icn — the breaking capacity, A, cls — the class of limitation; hz; rc — the type of the residual current;
 * role — what the wiring takes it for: 'main' the input device, 'head' the input chain, 'sur' a surge arrester (parallel to the chain), 'rcd' an RCD of the groups,
 * 'brk' a breaker of a group (a comb joins such ones), 'nl' its last pole is N, 'ph3' the first three poles are L1, L2, L3, 'bus' the terminals N / PE (panel-strips.js), 'blank' a free place.
 */
/** Groups of the choice of a device: [key, name]. */
export const DIN_GROUPS = [
  ['prot', 'Защита'],
  ['auto', 'Коммутация и автоматика'],
  ['meter', 'Учёт'],
  ['smart', 'Умный дом'],
  ['power', 'Питание и связь'],
  ['bus', 'Шины и клеммы']
];
const C_ = ['C6', 'C10', 'C16', 'C20', 'C25', 'C32', 'C40', 'C50', 'C63'];
const RCD_ = ['25 А / 30 мА', '40 А / 30 мА', '63 А / 30 мА'];
/** The lever of a disconnector and of a changeover switch: grey — not to take it for a breaker (the same colour as in tools/sc-din.py, SWL). */
const SWL_ = '#666a70';
const SW_ = ['40 А', '63 А'];

/** A module of the smart home on a wired bus: the key, the name, the article, its poles and tail, the width, the clamps on top and at the bottom. */
const bus_ = (k, n, art, p, sfx, w, m, top, bot = 'V+ GND A B') => ({
  k,
  n,
  g: 'smart',
  art,
  p,
  sfx,
  w,
  r: '',
  poles: 2,
  des: 'A',
  m,
  look: 'screen',
  short: art,
  col: '#2d5fa8',
  sch: ['box', top, bot]
});
/** A device of the automation: the key, the name, the group, the article, its poles, the width, the rating, the designation, the model, the scheme. */
const auto_ = (k, n, g, art, p, w, r, des, m, look, sch, o = {}) => ({
  k,
  n,
  g,
  art,
  p,
  w,
  r,
  des,
  m,
  look,
  short: art,
  sch,
  ...o
});

/** The records of the kinds, in the order of the choice. */
export const DIN_KINDS = [
  // --- protection
  {
    k: 'main2',
    n: 'Вводной автомат 2P',
    g: 'prot',
    art: 'АВ',
    p: '2P',
    w: 2,
    r: 'C40',
    rv: C_,
    poles: 2,
    des: 'QF',
    m: 'em-av-2p',
    look: 'brk',
    short: 'АВ',
    col: '#d0443a',
    role: ['main', 'head'],
    sch: ['brk', '1 3', '2 4'],
    mk: { ue: 400, icn: 6000, cls: 3 }
  },
  {
    k: 'mcb1',
    n: 'Автомат 1P',
    g: 'prot',
    art: 'АВ',
    p: '1P',
    w: 1,
    r: 'C16',
    rv: C_,
    poles: 1,
    des: 'QF',
    m: 'em-av-1p',
    look: 'brk',
    short: 'АВ',
    role: ['brk'],
    sch: ['brk', '1', '2'],
    mk: { ue: 230, icn: 6000, cls: 3 }
  },
  {
    k: 'mcb1n',
    n: 'Автомат 1P+N',
    g: 'prot',
    art: 'АВ',
    p: '1P+N',
    w: 1,
    r: 'C16',
    rv: C_.slice(0, 7),
    poles: 2,
    des: 'QF',
    m: 'em-av-1pn',
    look: 'brk',
    short: 'АВ',
    role: ['brk', 'nl'],
    sch: ['brk', '1 N', '2 N']
  },
  {
    k: 'mcb2',
    n: 'Автомат 2P',
    g: 'prot',
    art: 'АВ',
    p: '2P',
    w: 2,
    r: 'C16',
    rv: C_,
    poles: 2,
    des: 'QF',
    m: 'em-av-2p',
    look: 'brk',
    short: 'АВ',
    role: ['brk'],
    sch: ['brk', '1 3', '2 4'],
    mk: { ue: 400, icn: 6000, cls: 3 }
  },
  {
    k: 'mcb3',
    n: 'Автомат 3P',
    g: 'prot',
    art: 'АВ',
    p: '3P',
    w: 3,
    r: 'C25',
    rv: C_,
    poles: 3,
    des: 'QF',
    m: 'em-av-3p',
    look: 'brk',
    short: 'АВ',
    role: ['brk', 'ph3'],
    sch: ['brk', '1 3 5', '2 4 6'],
    mk: { ue: 400, icn: 6000, cls: 3 }
  },
  {
    k: 'mcb4',
    n: 'Автомат 3P+N',
    g: 'prot',
    art: 'АВ',
    p: '3P+N',
    w: 4,
    r: 'C25',
    rv: C_,
    poles: 4,
    des: 'QF',
    m: 'em-av-4p',
    look: 'brk',
    short: 'АВ',
    col: '#d0443a',
    role: ['main', 'head', 'brk', 'ph3'],
    sch: ['brk', '1 3 5 7', '2 4 6 8'],
    mk: { ue: 400, icn: 6000, cls: 3 }
  },
  {
    k: 'uzo',
    n: 'УЗО 2P',
    g: 'prot',
    art: 'УЗО',
    p: '2P',
    w: 2,
    r: '40 А / 30 мА',
    rv: RCD_,
    poles: 2,
    des: 'QD',
    m: 'em-uzo-2p',
    look: 'rcd',
    short: 'УЗО',
    col: '#3a6fd8',
    role: ['rcd'],
    sch: ['rcd', '1 N', '2 N'],
    mk: { ue: 230, hz: 50, rc: 'AC' }
  },
  {
    k: 'uzoA',
    n: 'УЗО 2P, тип A',
    g: 'prot',
    art: 'УЗО',
    p: '2P',
    sfx: 'A',
    w: 2,
    r: '40 А / 30 мА',
    rv: RCD_,
    poles: 2,
    des: 'QD',
    m: 'em-uzo-2p',
    look: 'rcd',
    short: 'УЗО',
    col: '#3a6fd8',
    role: ['rcd'],
    sch: ['rcd', '1 N', '2 N'],
    mk: { ue: 230, hz: 50, rc: 'A' }
  },
  {
    k: 'uzoF',
    n: 'УЗО противопожарное 2P',
    g: 'prot',
    art: 'УЗО',
    p: '2P',
    sfx: 'П',
    w: 2,
    r: '63 А / 100 мА',
    rv: ['40 А / 100 мА', '63 А / 100 мА', '40 А / 300 мА', '63 А / 300 мА'],
    poles: 2,
    des: 'QD',
    m: 'em-uzo-2p',
    look: 'rcd',
    short: 'УЗО',
    col: '#3a6fd8',
    role: ['head'],
    sch: ['rcd', '1 N', '2 N'],
    mk: { ue: 230, hz: 50, rc: 'AC' }
  },
  {
    k: 'uzo4',
    n: 'УЗО 4P',
    g: 'prot',
    art: 'УЗО',
    p: '4P',
    w: 4,
    r: '40 А / 30 мА',
    rv: [...RCD_, '63 А / 100 мА', '63 А / 300 мА'],
    poles: 4,
    des: 'QD',
    m: 'em-uzo-4p',
    look: 'rcd',
    short: 'УЗО',
    col: '#3a6fd8',
    role: ['rcd', 'ph3'],
    sch: ['rcd', '1 3 5 N', '2 4 6 N'],
    mk: { ue: 400, hz: 50, rc: 'AC' }
  },
  {
    k: 'rcbo',
    n: 'Дифавтомат 1P+N',
    g: 'prot',
    art: 'АВДТ',
    p: '1P+N',
    w: 2,
    wv: [1, 2],
    r: 'C16 / 30 мА',
    rv: ['C10 / 30 мА', 'C16 / 10 мА', 'C16 / 30 мА', 'C20 / 30 мА', 'C25 / 30 мА', 'C32 / 30 мА'],
    poles: 2,
    des: 'QFD',
    m: { 1: 'em-avdt-1', 2: 'em-avdt-2' },
    look: 'rcd',
    short: 'АВДТ',
    col: '#3a6fd8',
    role: ['brk', 'nl'],
    sch: ['rcbo', '1 N', '2 N'],
    mk: { ue: 230, hz: 50, rc: 'AC' }
  },
  {
    k: 'afdd',
    n: 'УЗДП с автоматом 1P+N',
    g: 'prot',
    art: 'УЗДП',
    p: '1P+N',
    w: 2,
    r: 'C16',
    rv: ['C6', 'C10', 'C16', 'C20', 'C25'],
    poles: 2,
    des: 'QF',
    m: 'em-uzdp',
    look: 'brk',
    short: 'УЗДП',
    role: ['brk', 'nl'],
    sch: ['afd', '1 N', '2 N']
  },
  {
    k: 'relay',
    n: 'Реле напряжения',
    g: 'prot',
    art: 'РН',
    w: 2,
    r: '63 А',
    rv: ['40 А', '63 А'],
    poles: 2,
    des: 'KV',
    m: 'em-rn',
    look: 'relay',
    short: 'РН',
    col: '#e9ab45',
    role: ['head'],
    sch: ['volt', '1 N', '2 N']
  },
  {
    k: 'vrel',
    n: 'Реле контроля напряжения',
    g: 'prot',
    art: 'РКН',
    w: 2,
    r: '40 А',
    rv: ['40 А', '63 А'],
    poles: 2,
    des: 'KV',
    m: 'em-rn',
    look: 'relay',
    short: 'РН',
    col: '#e9ab45',
    role: ['head'],
    sch: ['volt', '1 N', '2 N']
  },
  {
    k: 'surge',
    n: 'УЗИП, тип 2',
    g: 'prot',
    art: 'УЗИП',
    p: '1P+N',
    w: 2,
    r: '',
    poles: 2,
    des: 'FV',
    m: 'em-uzip-1pn',
    look: 'surge',
    short: 'УЗИП',
    col: '#d84a3a',
    role: ['sur'],
    sch: ['spd', 'L N', 'PE']
  },
  {
    k: 'surge4',
    n: 'УЗИП 3P+N, тип 2',
    g: 'prot',
    art: 'УЗИП',
    p: '3P+N',
    w: 5,
    r: '',
    poles: 4,
    des: 'FV',
    m: 'em-uzip-3pn',
    look: 'surge',
    short: 'УЗИП',
    col: '#d84a3a',
    role: ['sur', 'ph3'],
    sch: ['spd', 'L1 L2 L3 N', 'PE']
  },
  // --- switching and automation
  ...[1, 2, 3, 4].map(p => ({
    k: 'sw' + p,
    n: `Выключатель нагрузки ${p}P`,
    g: 'auto',
    art: 'ВН',
    p: p + 'P',
    w: p,
    r: '63 А',
    rv: SW_,
    poles: p,
    des: 'QS',
    m: `em-vn-${p}p`,
    look: 'brk',
    lev: SWL_,
    short: 'ВН',
    role: p === 2 ? ['main', 'head'] : p === 4 ? ['main', 'head', 'ph3'] : p === 3 ? ['ph3'] : [],
    sch: ['sw', '1 3 5 7'.slice(0, p * 2 - 1), '2 4 6 8'.slice(0, p * 2 - 1)]
  })),
  {
    k: 'cont',
    n: 'Контактор модульный',
    g: 'auto',
    art: 'КМ',
    p: '2P',
    w: 1,
    wv: [1, 2],
    r: '20 А',
    rv: ['20 А', '25 А', '40 А', '63 А'],
    rw: { 1: '20 А', 2: '40 А' },
    des: 'KM',
    m: { 1: 'em-km-1', 2: 'em-km-2' },
    look: 'cont',
    short: 'КМ',
    sch: ['coil', 'A1 1 3', 'A2 2 4']
  },
  {
    k: 'cont4',
    n: 'Контактор модульный 4P',
    g: 'auto',
    art: 'КМ',
    p: '4P',
    w: 3,
    r: '40 А',
    rv: ['40 А', '63 А'],
    poles: 4,
    des: 'KM',
    m: 'em-km-4p',
    look: 'cont',
    short: 'КМ',
    role: ['ph3'],
    sch: ['coil', 'A1 1 3 5 7', 'A2 2 4 6 8']
  },
  {
    k: 'imp',
    n: 'Импульсное реле',
    g: 'auto',
    art: 'РИ',
    w: 1,
    r: '16 А',
    des: 'KK',
    m: 'em-ri',
    look: 'lever1',
    short: 'Реле',
    sch: ['coil', 'A1 1', 'A2 2']
  },
  {
    k: 'irel',
    n: 'Реле промежуточное',
    g: 'auto',
    art: 'РП',
    w: 1,
    r: '10 А',
    rv: ['10 А', '16 А'],
    des: 'KL',
    m: 'em-rp',
    look: 'lever1',
    short: 'Реле',
    sch: ['coil', 'A1 1 5', 'A2 2 4 6']
  },
  {
    k: 'timer',
    n: 'Таймер / астрореле',
    g: 'auto',
    art: 'РВ',
    w: 2.5,
    r: '',
    poles: 2,
    des: 'KT',
    m: 'em-rv',
    look: 'screen',
    short: 'Таймер',
    scr: '12:30',
    sch: ['box', 'L N Ext1', '1 2 3']
  },
  {
    k: 'dim',
    n: 'Диммер, 3 канала',
    g: 'smart',
    art: 'ДМ',
    p: '3',
    w: 3,
    r: '300 Вт',
    poles: 2,
    des: 'A',
    m: 'em-dim',
    look: 'knob',
    short: 'Диммер',
    sch: ['box', 'L N O1 O2 O3', 'V+ GND A B 1…6']
  },
  {
    k: 'ind',
    n: 'Индикатор наличия фазы',
    g: 'auto',
    art: 'ИФ',
    w: 1,
    r: '',
    des: 'HL',
    m: 'em-ind',
    look: 'lamp',
    short: 'ЛС',
    sch: ['lamp', '', 'X1 X2']
  },
  {
    k: 'dinsock',
    n: 'Розетка на DIN-рейку',
    g: 'auto',
    art: 'РЗ',
    w: 2.5,
    r: '16 А',
    poles: 3,
    des: 'XS',
    m: 'em-roz',
    look: 'socket',
    short: 'Розетка',
    sch: ['socket', 'PE', 'L N']
  },
  // --- metering
  {
    k: 'meter',
    n: 'Счётчик электроэнергии на DIN',
    g: 'meter',
    art: 'СЧ',
    p: '1Ф',
    w: 2,
    r: '',
    poles: 2,
    des: 'PI',
    m: 'em-sch-1',
    look: 'meter',
    short: 'Счётчик',
    scr: '00123.7',
    col: '#3a3f45',
    role: ['head'],
    sch: ['wh', 'L N', 'L N']
  },
  {
    k: 'meter6',
    n: 'Счётчик электроэнергии на DIN, 6 модулей',
    g: 'meter',
    art: 'СЧ',
    p: '1Ф',
    sfx: '6М',
    w: 6,
    r: '',
    poles: 2,
    des: 'PI',
    m: 'em-sch-1-6',
    look: 'meter',
    short: 'Счётчик',
    scr: '00123.7',
    col: '#3a3f45',
    role: ['head'],
    sch: ['wh', 'L N', 'L N']
  },
  {
    k: 'meter3',
    n: 'Счётчик трёхфазный на DIN',
    g: 'meter',
    art: 'СЧ',
    p: '3Ф',
    w: 5,
    r: '',
    poles: 4,
    des: 'PI',
    m: 'em-sch-3',
    look: 'meter',
    short: 'Счётчик',
    scr: '00123.7',
    col: '#3a3f45',
    role: ['head', 'ph3'],
    sch: ['wh', 'L1 L2 L3 N', 'L1 L2 L3 N']
  },
  // --- smart home
  {
    k: 'smart',
    n: 'Умное реле Wi-Fi, 1 канал',
    g: 'smart',
    art: 'УР',
    p: '1',
    sfx: 'ВФ',
    w: 1,
    r: '16 А',
    poles: 2,
    des: 'A',
    m: 'em-ur',
    look: 'screen',
    short: 'Контроллер',
    col: '#2d5fa8',
    sch: ['box', 'O I', 'L N SW1 SW2 LAN']
  },
  {
    k: 'gw',
    n: 'Шлюз умного дома',
    g: 'smart',
    art: 'ШЛ',
    w: 2,
    r: '',
    poles: 2,
    des: 'A',
    m: 'em-shl',
    look: 'screen',
    short: 'Шлюз',
    col: '#2d5fa8',
    sch: ['box', 'LAN V+ GND', 'A1 B1 A2 B2']
  },
  {
    k: 'rgb',
    n: 'Контроллер ленты RGBW',
    g: 'smart',
    art: 'ЛД',
    p: '4',
    w: 2,
    r: '',
    poles: 2,
    des: 'A',
    m: 'em-rgb',
    look: 'screen',
    short: 'Контроллер',
    col: '#2d5fa8',
    sch: ['box', '+ 1 2 3 4 −', 'V+ GND A B 1…4']
  },
  // a conditional Wi-Fi controller (owner rule 2026-12-06): a box on its ears with an antenna lying along the row, the place is the box and the antenna
  {
    k: 'wifi',
    lab: 'Wi-Fi',
    n: 'Контроллер умного дома, Wi-Fi',
    g: 'smart',
    art: 'КН',
    p: '6',
    sfx: 'ВФ',
    hid: true, // old projects only (em3): the place of the former conditional Wi-Fi device, its part is played by the kind `ctl`
    w: 6,
    r: '',
    poles: 4,
    m: 'em-kn-6',
    look: 'box',
    short: 'КН',
    sch: ['box', 'V+ GND LAN1 LAN2', 'A1 B1 A2 B2']
  },
  // --- power supply: the kind is chosen by the power (power-supplies.js psuPlan), the key — the width
  ...[
    [1, '24 В 15 Вт'],
    [2, '24 В 30 Вт'],
    [3, '24 В 60 Вт'],
    [4, '24 В 92 Вт'],
    [6, '24 В 150 Вт']
  ].map(([w, r]) => ({
    k: 'psu' + w,
    n: 'Блок питания на DIN',
    g: 'power',
    art: 'БП',
    w,
    r,
    poles: 2,
    des: 'G',
    m: 'em-bp-' + w,
    look: 'psu',
    short: 'БП',
    col: '#8d949c',
    sch: ['psu', '− − + +', 'L N']
  })),

  // --- smart home, automation, metering, power and communication: the second set of the owner's list (2026-12-24)
  auto_('szb', 'Реле 1 канал Zigbee', 'smart', 'УР', '1', 1, '63 А', 'A', 'em-ur-zb', 'screen', ['box', 'N L', 'N L'], {
    sfx: 'ЗБ',
    poles: 2,
    col: '#2d5fa8'
  }),
  bus_(
    'sr2',
    'Реле 2 канала с измерением мощности',
    'УР',
    '2',
    'ИЗ',
    3,
    'em-ur-2',
    '1 2 N1 N2 L1 L2',
    'V+ GND A B K1 K2'
  ),
  bus_(
    'sr4',
    'Реле 4 канала Wi-Fi с измерением',
    'УР',
    '4',
    'ВФ',
    3,
    'em-ur-4',
    'O4 L O3 L O2 L O1 L',
    'LAN N S4 S3 S2 S1'
  ),
  bus_(
    'sr6',
    'Реле 6 каналов на проводной шине',
    'УР',
    '6',
    'ШН',
    3,
    'em-ur-6',
    'K1 K2 K3 C1 N C2 K4 K5 K6',
    'V+ GND A B 0…6'
  ),
  bus_('sr8', 'Реле 8 каналов / 4 шторы, шина KNX', 'УР', '8', 'KNX', 4, 'em-ur-8', '1 2 3 4', '5 6 7 8'),
  bus_(
    'sr11',
    'Реле 11 каналов на проводной шине',
    'УР',
    '11',
    'ШН',
    6,
    'em-ur-11',
    'V+ GND A B K1…K8',
    '1…11 K9 K10 K11'
  ),
  bus_('sr16', 'Реле 16 каналов для контакторов', 'УР', '16', '', 3, 'em-ur-16', '1…8 COM1', '9…16 COM2'),
  bus_('sbl', 'Реле штор и жалюзи, 4 канала', 'ШТ', '4', '', 3, 'em-sht-4', 'NO NC L1 NO NC L2', 'NO NC L3 NO NC L4'),
  bus_('sdm1', 'Диммер 1 канал Wi-Fi', 'ДМ', '1', 'ВФ', 1, 'em-dm-1', 'SW1 SW2 O', 'L N LAN'),
  bus_('dali', 'Шлюз DALI, 3 линии', 'ДАЛИ', '3', '', 3, 'em-dali-3', 'L N DA1 DA2 DA3'),
  { ...bus_('ctl', 'Контроллер умного дома', 'КН', '6', '', 6, 'em-kn-6', 'V+ GND LAN1 LAN2', 'A1 B1 A2 B2'), lab: '' },
  bus_('di8', 'Модуль дискретных входов, 8 каналов', 'ВД', '8', '', 2, 'em-vd-8', '1…6 GND', 'V+ GND A B 7 8'),
  bus_(
    'ai6',
    'Модуль аналоговых входов и датчиков температуры',
    'ВА',
    '6',
    '',
    3,
    'em-va-6',
    'IN1 IN2 IN3 IN4',
    'V+ GND A B IN5 IN6'
  ),
  bus_('ao4', 'Модуль аналоговых выходов 0–10 В', 'ВЫ', '4', '', 2, 'em-vy-4', '1 2 3 4'),
  bus_('leak', 'Защита от протечек', 'ЗП', '2', '', 3, 'em-zp-2', 'F1…F5 P1 P2', 'V+ GND A B K1 K2'),
  auto_(
    'pknx',
    'Блок питания шины KNX',
    'smart',
    'БП',
    'KNX',
    2.5,
    '640 мА',
    'G',
    'em-bp-knx',
    'psu',
    ['psu', 'L N PE', '30 В шина'],
    { poles: 2, col: '#8d949c' }
  ),
  auto_('an3', 'Анализатор сети трёхфазный', 'meter', 'АН', '3Ф', 3, '', 'PI', 'em-an-3f', 'screen', [
    'wh',
    'PE N L3 L2 L1',
    'V+ GND A B CT1 CT2 CT3'
  ]),
  auto_('ct3', 'Трансформатор тока, 3 кольца', 'meter', 'ТТ', '3', 4, '', 'TA', 'em-tt-3', 'box', [
    'ct',
    'L1 L2 L3',
    ''
  ]),
  auto_(
    'prio',
    'Реле приоритетной нагрузки',
    'auto',
    'РП',
    '1Ф',
    2,
    '',
    'KA',
    'em-rpn',
    'screen',
    ['box', '1 3 4', '6 7'],
    {
      poles: 2,
      scr: '4263',
      sfx: 'ПН'
    }
  ),
  auto_('rcur', 'Реле тока', 'auto', 'РТ', '', 1, '20 А', 'KA', 'em-rt', 'box', ['amp', 'A1 Y1 A2', '12 11 14']),
  auto_('rph', 'Реле контроля фаз', 'prot', 'РФ', '3', 2, '', 'KV', 'em-rf', 'relay', ['volt', '1 3 5 7', '2 4 6 8'], {
    poles: 2,
    col: '#e9ab45'
  }),
  auto_(
    'vrel3',
    'Реле напряжения трёхфазное',
    'prot',
    'РН',
    '3Ф',
    7,
    '63 А',
    'KV',
    'em-rn-3f',
    'relay',
    ['volt', 'L1 L2 L3 N', 'L1 L2 L3 N'],
    { poles: 4, col: '#e9ab45', role: ['head', 'ph3'] }
  ),
  auto_('ats', 'Контроллер автоматического ввода резерва', 'auto', 'АВР', 'К', 4.5, '', 'A', 'em-avr-k', 'screen', [
    'box',
    'A1 B1 C1 N A2 B2 C2 N',
    'KM1 KM2'
  ]),
  ...[1, 2, 3, 4].map(p =>
    auto_(
      'chg' + p,
      `Переключатель вводов I–0–II, ${p}P`,
      'auto',
      'ПВ',
      p + 'P',
      p,
      '63 А',
      'QS',
      `em-pv-${p}p`,
      'brk',
      [
        'chg',
        '1 5 9 13'.split(' ').slice(0, p).join(' '),
        '2 4 6 8 10 12 14 16'
          .split(' ')
          .slice(0, 2 * p)
          .join(' ')
      ],
      { poles: p, lev: SWL_ }
    )
  ),
  auto_(
    'sel',
    'Переключатель управления I–0–II',
    'auto',
    'ПУ',
    '3',
    1,
    '20 А',
    'SA',
    { 1: 'em-pu-1', 2: 'em-pu-2' },
    'lever1',
    ['chg', '', '1 2 4'],
    {
      lev: SWL_,
      wv: [1, 2],
      rw: { 1: '20 А', 2: '20 А' }
    }
  ),
  auto_('trip', 'Независимый расцепитель', 'prot', 'РС', 'Н', 1, '', 'YA', 'em-rs', 'lever1', [
    'box',
    '',
    'C1 C2 12 14'
  ]),
  auto_('aux', 'Дополнительный контакт', 'prot', 'ДК', '1', 0.5, '', 'SF', 'em-dk', 'lever1', ['sw', '11', '12 14']),
  auto_('stair', 'Лестничный таймер', 'auto', 'ТЛ', '1', 1, '16 А', 'KT', 'em-tl', 'knob', ['box', '', 'L N 3 4']),
  auto_('dusk', 'Сумеречное реле (фотореле)', 'auto', 'ФР', '1', 1, '', 'KL', 'em-fr', 'knob', [
    'box',
    'L N',
    '1 2 датчик'
  ]),
  auto_(
    'tst',
    'Термостат на рейку',
    'auto',
    'ТС',
    '1',
    2.5,
    '',
    'SK',
    'em-tst',
    'knob',
    ['box', 'L N', '2 4 6 датчик'],
    { poles: 2 }
  ),
  auto_('lvl', 'Реле уровня воды / насоса', 'auto', 'РУ', '1', 1.5, '', 'KL', 'em-ru', 'knob', [
    'box',
    'A1 A2 Min Max C',
    '12 11 14'
  ]),
  auto_('bell', 'Звонок на рейку', 'auto', 'ЗВ', '1', 1, '', 'HA', 'em-zv', 'box', ['box', '', '1 2']),
  auto_(
    'btr',
    'Трансформатор звонка 8 / 12 / 24 В',
    'power',
    'ТЗ',
    '',
    2,
    '',
    'TV',
    { 2: 'em-tz-2', 3: 'em-tz-3', 5: 'em-tz-5' },
    'box',
    ['trafo', '1 7', '4 8'],
    { wv: [2, 3, 5], poles: 2 }
  ),
  auto_(
    'ups',
    'Источник бесперебойного питания 12–24 В',
    'power',
    'ИБП',
    '',
    2,
    '15 Вт·ч',
    'G',
    'em-ibp',
    'psu',
    ['psu', 'V+ GND', 'V+ GND'],
    {
      poles: 2
    }
  ),
  auto_(
    'swt',
    'Коммутатор 5 портов на рейку',
    'power',
    'КТ',
    '5',
    2,
    '',
    'A',
    'em-kt-5',
    'box',
    ['box', 'V+ GND', '5 × RJ45'],
    {
      poles: 2,
      tall: 1
    }
  ),
  auto_(
    'rtr',
    'Роутер LTE / Wi-Fi на рейку',
    'power',
    'РО',
    '1',
    5,
    '',
    'A',
    'em-ro',
    'box',
    ['box', '', 'V+ GND LAN WAN'],
    {
      poles: 2,
      tall: 1
    }
  ),
  auto_('tpe', 'Клемма заземления', 'bus', 'КЛ', 'PE', 0.5, '4 мм²', 'XT', 'em-kl-pe', 'term', ['term', 'PE', 'PE']),
  auto_('t2l', 'Клемма двухъярусная', 'bus', 'КЛ', '2Я', 0.5, '4 мм²', 'XT', 'em-kl-2', 'term', ['term', '1 2', '1 2']),
  auto_(
    'cross1',
    'Кросс-модуль, 1 полюс',
    'bus',
    'КР',
    '1P',
    1.5,
    '125 А',
    'XT',
    'em-kr-1p',
    'cross',
    ['bars', 'L', ''],
    {
      col: '#c8a24a'
    }
  ),
  // --- bars and terminals
  {
    k: 'nbus',
    n: 'Клеммы N',
    g: 'bus',
    art: 'КЛ',
    p: 'N',
    w: 2,
    r: '',
    des: 'XN',
    look: 'bus',
    col: '#2f6fd6',
    role: ['bus']
  },
  {
    k: 'pebus',
    n: 'Клеммы PE',
    g: 'bus',
    art: 'КЛ',
    p: 'PE',
    w: 2,
    r: '',
    des: 'XPE',
    look: 'bus',
    col: '#b9c22e',
    role: ['bus']
  },
  {
    k: 'cross',
    n: 'Кросс-модуль распределительный',
    g: 'bus',
    art: 'КР',
    p: '4P',
    w: 4,
    r: '100 А',
    des: 'XT',
    m: 'em-kr-4p',
    look: 'cross',
    short: 'Кросс',
    col: '#c8a24a',
    sch: ['bars', 'L1 L2 L3 N', '']
  },
  {
    k: 'term',
    n: 'Клеммы на DIN (3 шт)',
    g: 'bus',
    art: 'КЛ',
    w: 1,
    r: '4 мм²',
    des: 'XT',
    m: 'em-kl',
    look: 'term',
    sch: ['term', '1 2 PE', '1 2 PE']
  },
  {
    k: 'blank',
    n: 'Резерв (заглушка)',
    g: 'bus',
    art: 'ЗГ',
    w: 1,
    wv: [0.5, 1],
    r: '',
    m: 'em-zag',
    look: 'blank',
    col: '#c9ced4',
    role: ['blank']
  }
];
/** The record of a kind by its key (a key that is not known has none). */
const KIND_BY = new Map(DIN_KINDS.map(q => [q.k, q]));
/**
 * The record of a kind.
 * @param {string} k
 * @returns {object|undefined}
 */
export const dinKind = k => KIND_BY.get(k);
/** Adds or replaces records of kinds (the tests; a set of devices loaded as data). */
function dinKindAdd(...recs) {
  for (const q of recs) {
    const i = DIN_KINDS.findIndex(x => x.k === q.k);
    if (i < 0) DIN_KINDS.push(q);
    else DIN_KINDS[i] = q;
    KIND_BY.set(q.k, q);
  }
}
/**
 * Has the kind the role in the wiring of the panel (`role` of its record).
 * @param {string} k kind
 * @param {string} role
 * @returns {boolean}
 */
export const dinRole = (k, role) => ((KIND_BY.get(k) || {}).role || []).includes(role);
/**
 * The internal article of a device: ЭМ-<kind>-<poles>-<rating>[-<tail>] — ЭМ-АВ-1P-C16, ЭМ-УЗО-2P-40/30-A, ЭМ-АВДТ-1P+N-C16/30; built from the properties, never entered.
 * The width is named when the kind has several and this one is not the usual one: ЭМ-АВДТ-1P+N-C16/30-1М.
 * @param {{k:string, r?:string, wd?:number}} m device of the panel
 * @returns {string}
 */
export function dinArt(m) {
  const q = KIND_BY.get(m.k);
  if (!q) return '';
  const r = (String(m.r || '').match(/[A-ZА-Я]?\d+(?:[.,]\d+)?/g) || []).join('/'),
    wd =
      q.wv && q.wv.includes(+m.wd) && +m.wd !== q.w && !(q.rw && q.rw[+m.wd] !== q.rw[q.w])
        ? String(+m.wd).replace('.', ',') + 'М'
        : '';
  return ['ЭМ', q.art, q.p, r, q.sfx, wd].filter(Boolean).join('-');
}
