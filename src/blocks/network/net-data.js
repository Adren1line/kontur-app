/**
 * blocks/network/net-data
 *
 * Reference data of the network block: kinds of equipment (modem / ONT, router, access point, mesh node, repeater, switch, low-voltage panel), typical models with their radio
 * parameters, bands, wall and floor attenuation per material, the signal classes of the coverage map. No state, no registrations: other files of the block read from here.
 */
/** Wi-Fi standards: id → name. */
export const NET_STD = {
  n: 'Wi-Fi 4 (n)',
  ac: 'Wi-Fi 5 (ac)',
  ax: 'Wi-Fi 6 (ax)',
  axe: 'Wi-Fi 6E',
  be: 'Wi-Fi 7 (be)'
};
/** Bands: id → { f: centre frequency MHz, N: ITU-R P.1238 distance power-loss coefficient (residential), k: wall attenuation relative to 5 GHz, n: name }. */
export const BANDS = {
  2.4: { f: 2437, N: 28, k: 0.67, n: '2,4 ГГц' },
  5: { f: 5500, N: 30, k: 1, n: '5 ГГц' },
  6: { f: 6000, N: 30, k: 1.15, n: '6 ГГц' }
};
/** Kinds of equipment. mounts: allowed ways to mount; z: default height (mm) by mount; snap: a click near a wall puts the device on the wall. */
export const NET_KINDS = {
  ont: {
    n: 'Модем / ONT (ввод провайдера)',
    ab: 'ONT',
    mounts: ['wall', 'desk'],
    mount: 'wall',
    z: { wall: 1500, desk: 1000 },
    snap: true
  },
  router: {
    n: 'Wi-Fi роутер',
    ab: 'Роутер',
    mounts: ['desk', 'wall'],
    mount: 'desk',
    z: { desk: 1100, wall: 1900 },
    snap: false
  },
  ap: {
    n: 'Точка доступа Wi-Fi',
    ab: 'AP',
    mounts: ['ceil', 'wall'],
    mount: 'ceil',
    z: { ceil: 0, wall: 2300 },
    snap: false
  },
  mesh: {
    n: 'Mesh-модуль',
    ab: 'Mesh',
    mounts: ['desk', 'wall', 'outlet'],
    mount: 'desk',
    z: { desk: 1100, wall: 1900, outlet: 300 },
    snap: false
  },
  repeater: {
    n: 'Репитер Wi-Fi (в розетку)',
    ab: 'Репитер',
    mounts: ['outlet', 'desk'],
    mount: 'outlet',
    z: { outlet: 300, desk: 1000 },
    snap: true
  },
  switch: {
    n: 'Коммутатор',
    ab: 'Комм.',
    mounts: ['wall', 'desk'],
    mount: 'wall',
    z: { wall: 1500, desk: 1000 },
    snap: true
  },
  lvpanel: { n: 'Слаботочный щит', ab: 'ЩС', mounts: ['wall'], mount: 'wall', z: { wall: 1500 }, snap: true },
  cam: {
    n: 'Камера видеонаблюдения',
    ab: 'Камера',
    mounts: ['wall', 'ceil'],
    mount: 'wall',
    z: { wall: 2500, ceil: 0 },
    snap: true
  },
  nvr: {
    n: 'Видеорегистратор',
    ab: 'NVR',
    mounts: ['desk', 'wall'],
    mount: 'desk',
    z: { desk: 1000, wall: 1500 },
    snap: false
  }
};
/** Names of the mounts. */
export const NET_MOUNT = { wall: 'на стене', ceil: 'на потолке', desk: 'на полке / столе', outlet: 'в розетку' };
/**
 * Typical models. k kind, std, b supported bands, tx transmitter power dBm, g antenna gain dBi, poe: powered by PoE, poeOut / poeW: PoE ports and budget
 * of a switch, ant: external antennas (3D), w × h × d: body, mm (d is the depth from the mounting surface).
 */
export const NET_MODELS = {
  'ont-gpon': { k: 'ont', n: 'ONT GPON, 1×GE', std: null, b: [], tx: 0, g: 0, w: 150, h: 110, d: 35 },
  'ont-wifi': {
    k: 'ont',
    n: 'ONT GPON, 4×GE + Wi-Fi 5 (2,4/5 ГГц)',
    std: 'ac',
    b: [2.4, 5],
    tx: 17,
    g: 2,
    w: 200,
    h: 140,
    d: 40,
    ant: 2
  },
  'rt-ac1200': {
    k: 'router',
    n: 'Роутер Wi-Fi 5 AC1200 (2,4/5 ГГц, 4 антенны)',
    std: 'ac',
    b: [2.4, 5],
    tx: 18,
    g: 3,
    w: 230,
    h: 32,
    d: 150,
    ant: 4
  },
  'rt-ax3000': {
    k: 'router',
    n: 'Роутер Wi-Fi 6 AX3000 (2,4/5 ГГц, 4 антенны)',
    std: 'ax',
    b: [2.4, 5],
    tx: 20,
    g: 4,
    w: 240,
    h: 34,
    d: 160,
    ant: 4
  },
  'rt-axe5400': {
    k: 'router',
    n: 'Роутер Wi-Fi 6E AXE5400 (2,4/5/6 ГГц, 6 антенн)',
    std: 'axe',
    b: [2.4, 5, 6],
    tx: 20,
    g: 4,
    w: 260,
    h: 38,
    d: 180,
    ant: 6
  },
  'rt-be7200': {
    k: 'router',
    n: 'Роутер Wi-Fi 7 BE7200 (2,4/5/6 ГГц, 6 антенн)',
    std: 'be',
    b: [2.4, 5, 6],
    tx: 21,
    g: 4,
    w: 270,
    h: 40,
    d: 190,
    ant: 6
  },
  'ap-ax1800-c': {
    k: 'ap',
    n: 'Точка доступа потолочная Wi-Fi 6 AX1800, PoE',
    std: 'ax',
    b: [2.4, 5],
    tx: 18,
    g: 4,
    poe: true,
    w: 200,
    h: 35,
    d: 200
  },
  'ap-ax3000-c': {
    k: 'ap',
    n: 'Точка доступа потолочная Wi-Fi 6 AX3000, PoE',
    std: 'ax',
    b: [2.4, 5],
    tx: 20,
    g: 4,
    poe: true,
    w: 210,
    h: 35,
    d: 210
  },
  'ap-be5000-c': {
    k: 'ap',
    n: 'Точка доступа потолочная Wi-Fi 7 BE5000 (2,4/5/6 ГГц), PoE+',
    std: 'be',
    b: [2.4, 5, 6],
    tx: 20,
    g: 4,
    poe: true,
    w: 220,
    h: 38,
    d: 220
  },
  'ap-ac1200-w': {
    k: 'ap',
    n: 'Точка доступа настенная (в подрозетник) Wi-Fi 5 AC1200, PoE',
    std: 'ac',
    b: [2.4, 5],
    tx: 17,
    g: 3,
    poe: true,
    w: 160,
    h: 160,
    d: 30
  },
  'ms-ac1200': {
    k: 'mesh',
    n: 'Mesh-модуль Wi-Fi 5 AC1200 (2,4/5 ГГц)',
    std: 'ac',
    b: [2.4, 5],
    tx: 18,
    g: 3,
    w: 100,
    h: 110,
    d: 100
  },
  'ms-ax1800': {
    k: 'mesh',
    n: 'Mesh-модуль Wi-Fi 6 AX1800 (2,4/5 ГГц)',
    std: 'ax',
    b: [2.4, 5],
    tx: 19,
    g: 3,
    w: 110,
    h: 115,
    d: 110
  },
  'ms-axe5400': {
    k: 'mesh',
    n: 'Mesh-модуль Wi-Fi 6E AXE5400 (2,4/5/6 ГГц)',
    std: 'axe',
    b: [2.4, 5, 6],
    tx: 20,
    g: 4,
    w: 120,
    h: 130,
    d: 120
  },
  'rp-n300': {
    k: 'repeater',
    n: 'Репитер Wi-Fi 4 N300 (2,4 ГГц)',
    std: 'n',
    b: [2.4],
    tx: 17,
    g: 2,
    w: 70,
    h: 90,
    d: 45
  },
  'rp-ac1200': {
    k: 'repeater',
    n: 'Репитер Wi-Fi 5 AC1200 (2,4/5 ГГц)',
    std: 'ac',
    b: [2.4, 5],
    tx: 18,
    g: 3,
    w: 75,
    h: 95,
    d: 50
  },
  'rp-ax1800': {
    k: 'repeater',
    n: 'Репитер Wi-Fi 6 AX1800 (2,4/5 ГГц)',
    std: 'ax',
    b: [2.4, 5],
    tx: 19,
    g: 3,
    w: 80,
    h: 100,
    d: 55
  },
  'sw-5': {
    k: 'switch',
    n: 'Коммутатор 5 портов GE',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    ports: 5,
    poeOut: 0,
    w: 100,
    h: 25,
    d: 70
  },
  'sw-8-poe': {
    k: 'switch',
    n: 'Коммутатор 8 портов GE, 4 порта PoE+ (60 Вт)',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    ports: 8,
    poeOut: 4,
    poeW: 60,
    w: 160,
    h: 28,
    d: 100
  },
  'sw-16-poe': {
    k: 'switch',
    n: 'Коммутатор 16 портов GE, 8 портов PoE+ (120 Вт)',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    ports: 16,
    poeOut: 8,
    poeW: 120,
    w: 280,
    h: 44,
    d: 160
  },
  'lv-12': {
    k: 'lvpanel',
    n: 'Слаботочный щит встраиваемый 300×300 (12 модулей)',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    w: 300,
    h: 300,
    d: 100
  },
  'lv-24': {
    k: 'lvpanel',
    n: 'Слаботочный щит встраиваемый 450×350 (24 модуля)',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    w: 450,
    h: 350,
    d: 110
  },
  'lv-media': {
    k: 'lvpanel',
    n: 'Слаботочный щит 500×400 с розеткой и медиаконвертером',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    w: 500,
    h: 400,
    d: 120
  }
};
/**
 * Video surveillance (R13: a camera and a recorder are devices of the network, kinds `cam` / `nvr` of the type `net`). Numbers are the datasheet figures of the manufacturers
 * (the knowledge base, «Видеонаблюдение — камеры и регистраторы»). Camera: `cam` = { form: dome | bullet | ptz, res: [w, h] px, lenses: [[focal mm, horizontal °, vertical ° or null]],
 * a lens is [focal mm, horizontal °, vertical ° or null, datasheet DORI distances [detect, observe, recognize, identify] m or null]; zoom: the lens is a zoom between the first and the last entry
 * (the datasheet gives the DORI only for one end); ir: IR range m, ip, kbps: the highest bit rate of the stream (null — the datasheet does not give it), dc: W from 12 V, wifi: GHz of the built-in
 * Wi-Fi client or 0, src: the datasheet }; `pw` is the PoE draw (W) of a model with PoE.
 * Recorder: `nvr` = { ch: channels, inMbps: incoming bandwidth, hdd: bays, hddTb: the biggest disk, src }; PoE ports of the recorder are `poeOut` / `poeW`, LAN ports `ports`.
 */
const CAM_MODELS = {
  'cam-hik-2143g2': {
    k: 'cam',
    n: 'Камера купольная 4 Мп Hikvision DS-2CD2143G2-I (2,8 мм), PoE',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    poe: true,
    pw: 6.5,
    w: 111,
    h: 85,
    d: 111,
    cam: {
      form: 'dome',
      res: [2688, 1520],
      lenses: [
        [2.8, 103, 55, [67, 26, 13, 6]],
        [4, 84, 45, [80, 31, 16, 8]]
      ],
      ir: 30,
      ip: 'IP67',
      kbps: 8000,
      dc: 5,
      poeStd: '802.3af, класс 3',
      wifi: 0,
      src: 'Hikvision DS-2CD2143G2-I datasheet 20251021'
    }
  },
  'cam-dh-hfw2441s': {
    k: 'cam',
    n: 'Камера цилиндрическая 4 Мп Dahua IPC-HFW2441S-S (2,8 мм), PoE',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    poe: true,
    pw: 5.1,
    w: 70,
    h: 70,
    d: 166,
    cam: {
      form: 'bullet',
      res: [2688, 1520],
      lenses: [[2.8, 95, 52, [63.6, 25.4, 12.7, 6.4]]],
      ir: 30,
      ip: 'IP67',
      kbps: 6144,
      dc: 4.2,
      poeStd: '802.3af',
      wifi: 0,
      src: 'Dahua DH-IPC-HFW2441S-S-0280B datasheet'
    }
  },
  'cam-hik-2cv2041w': {
    k: 'cam',
    n: 'Камера цилиндрическая 4 Мп Wi-Fi Hikvision DS-2CV2041G2-IDW (2,8 мм), 12 В',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    w: 73,
    h: 89,
    d: 176,
    cam: {
      form: 'bullet',
      res: [2560, 1440],
      lenses: [
        [2.8, 97, 53, [63, 25, 12, 6]],
        [4, 82, 44, [78, 31, 15, 7]]
      ],
      ir: 30,
      ip: 'IP66',
      kbps: 4096,
      dc: 6,
      wifi: 2.4,
      src: 'Hikvision DS-2CV2041G2-IDW datasheet 20250313'
    }
  },
  'cam-hik-2de2a404': {
    k: 'cam',
    n: 'Камера поворотная PTZ 4 Мп Hikvision DS-2DE2A404IWG1-E (4× zoom), PoE',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    poe: true,
    pw: 9.2,
    w: 131,
    h: 104,
    d: 131,
    cam: {
      form: 'ptz',
      res: [2560, 1440],
      lenses: [
        [2.8, 99.4, null, null],
        [12, 32.8, null, [180, 71.4, 36, 18]]
      ],
      zoom: true,
      ir: 20,
      ip: 'IP66',
      kbps: null,
      dc: 0,
      poeStd: '802.3af',
      wifi: 0,
      src: 'Hikvision DS-2DE2A404IWG1-E datasheet 20260606'
    }
  },
  'nvr-hik-7608': {
    k: 'nvr',
    n: 'Видеорегистратор 8 каналов Hikvision DS-7608NXI-K2/8P, 8 портов PoE (80 Вт), 2 HDD',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    ports: 9,
    poeOut: 8,
    poeW: 80,
    w: 384,
    h: 52,
    d: 317,
    nvr: { ch: 8, inMbps: 80, hdd: 2, hddTb: 16, src: 'Hikvision DS-7608NXI-K2/8P VPro datasheet 20260205' }
  },
  'nvr-hik-7616': {
    k: 'nvr',
    n: 'Видеорегистратор 16 каналов Hikvision DS-7616NXI-K2/16P, 16 портов PoE (200 Вт), 2 HDD',
    std: null,
    b: [],
    tx: 0,
    g: 0,
    ports: 17,
    poeOut: 16,
    poeW: 200,
    w: 384,
    h: 52,
    d: 317,
    nvr: { ch: 16, inMbps: 160, hdd: 2, hddTb: 16, src: 'Hikvision DS-7616NXI-K2/16P VPro datasheet 20260205' }
  }
};
Object.assign(NET_MODELS, CAM_MODELS);
/** Cables: id → { n: name, u: row of the specification }. */
export const NET_CABLES = {
  cat6: 'Кабель витая пара U/UTP cat.6, 4×2×0,57, LSZH',
  cat5e: 'Кабель витая пара U/UTP cat.5e, 4×2×0,52, LSZH',
  cat6a: 'Кабель витая пара F/UTP cat.6a, 4×2×0,57, LSZH',
  fiber: 'Оптический кабель абонентский (дроп), 1 волокно'
};
/** Power drawn from the PoE port by an access point, W (the 802.3af / at classes of the models). */
const AP_POE_W = { 'ap-ax1800-c': 12, 'ap-ax3000-c': 15, 'ap-be5000-c': 25, 'ap-ac1200-w': 10 };
for (const [id, w] of Object.entries(AP_POE_W)) if (NET_MODELS[id]) NET_MODELS[id].pw = w;
/** LAN ports of a model: a switch has `ports`, a router 5 (WAN + 4 LAN), an ONT with Wi-Fi 4, a plain ONT 1, an access point 1 (uplink), a wired mesh node 2, a repeater / panel none. */
export function netPorts(e) {
  const m = netModel(e);
  if (m.ports) return m.ports;
  const by = {
    router: 5,
    ont: m.b && m.b.length ? 4 : 1,
    ap: 1,
    mesh: 2,
    repeater: 0,
    lvpanel: 0,
    switch: 5,
    cam: 1,
    nvr: 1
  };
  return m.lan != null ? m.lan : (by[m.k] ?? 0);
}
/** Number of PoE ports of a switch model (0 for any other device). */
export const netPoePorts = e => netModel(e).poeOut || 0;
/** PoE budget of a switch, W (0 when it has no PoE). */
export const netPoeBudget = e => netModel(e).poeW || 0;
/** PoE power a device draws, W: the model's `pw`, 15 W for another PoE model, 0 for a device that is not PoE or is powered from a socket. */
export function netPoeDraw(e) {
  const m = netModel(e);
  return e.pwr === 'poe' && m.poe ? m.pw || 15 : 0;
}
/** Share of the radio time that is left for clients behind a relay: repeater 0,5 (one radio receives and sends); mesh node by Wi-Fi: 0,65 on two bands, 0,95 on three (dedicated backhaul); by cable 1. */
export function netShare(e) {
  if (e.kind === 'repeater') return 0.5;
  if (e.kind === 'mesh' && e.link !== 'cable') return netModel(e).b.length >= 3 ? 0.95 : 0.65;
  return 1;
}
/** Weakest reception (dBm) at which a repeater / a mesh node by Wi-Fi still relays the signal; null for other devices. */
export function netRelayMin(e) {
  return e.kind === 'repeater' ? -70 : e.kind === 'mesh' && e.link !== 'cable' ? -72 : null;
}
/** Real-life throughput (Mbit/s) of a standard on a band at a strong signal (about the TCP rate of two spatial streams). */
const RATE_MAX = {
  n: { 2.4: 100, 5: 200 },
  ac: { 2.4: 130, 5: 450 },
  ax: { 2.4: 220, 5: 800, 6: 1000 },
  axe: { 2.4: 220, 5: 800, 6: 1200 },
  be: { 2.4: 280, 5: 1000, 6: 1800 }
};
/** Share of the maximum rate by the level, dBm → factor: points of a broken line. */
const RATE_BY_LEVEL = [
  [-50, 1],
  [-60, 0.8],
  [-67, 0.55],
  [-72, 0.35],
  [-75, 0.22],
  [-80, 0.1],
  [-85, 0.03],
  [-90, 0]
];
/** Maximum rate (Mbit/s) of a standard on a band, 0 for an unknown one. */
const netMaxRate = (std, band) => (RATE_MAX[std] && RATE_MAX[std][band]) || 0;
/** Estimated throughput (Mbit/s) of a link at a level on a band between devices of the standards given (the slower one limits). */
export function rateAt(v, band, ...stds) {
  const mx = Math.min(...stds.map(s => netMaxRate(s, band)));
  if (!(mx > 0)) return 0;
  let f = 0;
  if (v >= RATE_BY_LEVEL[0][0]) f = 1;
  else
    for (let i = 1; i < RATE_BY_LEVEL.length; i++)
      if (v >= RATE_BY_LEVEL[i][0]) {
        const [a, fa] = RATE_BY_LEVEL[i - 1],
          [b, fb] = RATE_BY_LEVEL[i];
        f = fb + ((fa - fb) * (v - b)) / (a - b);
        break;
      }
  return mx * f;
}
/** Models of one kind: [[id, name]]. */
export const modelsOf = k =>
  Object.entries(NET_MODELS)
    .filter(([, m]) => m.k === k)
    .map(([id, m]) => [id, m.n]);

/** Per-layer attenuation at 5 GHz, dB = c + k × thickness (mm), by the class of a wall layer (computeType). */
export const LAYER_LOSS = {
  conc: { c: 4, k: 0.08 },
  brick: { c: 3, k: 0.03 },
  aer: { c: 2, k: 0.035 },
  block: { c: 3, k: 0.04 },
  pgp: { c: 1, k: 0.035 },
  plas: { c: 0, k: 0.03 },
  ins: { c: 0, k: 0.005 },
  air: { c: 0, k: 0 },
  gkl: { c: 0.8, k: 0.016 },
  wood: { c: 1.5, k: 0.03 }
};
/** Extra attenuation of a metal frame layer (studs, tracks), dB at 5 GHz. */
export const FRAME_LOSS = 1.5;
/** A wall is never counted heavier than this, dB at 5 GHz. */
export const WALL_MAX = 30;
/** Attenuation of a floor slab, dB at 5 GHz: c + k × thickness. */
export const SLAB_LOSS = { c: 4, k: 0.08 };
/** Other obstacles between the floors (walls of the other floor are not modelled), dB at 5 GHz. */
export const FLOOR_CLUTTER = 5;
/** Signal classes of the map, from the best: min RSSI (dBm), name, range, colour. */
export const COVER = [
  { min: -55, n: 'Отлично', d: '≥ −55', col: [46, 184, 92] },
  { min: -67, n: 'Хорошо (видео, звонки)', d: '−55…−67', col: [140, 200, 60] },
  { min: -75, n: 'Удовлетворительно', d: '−67…−75', col: [240, 200, 50] },
  { min: -85, n: 'Слабо', d: '−75…−85', col: [240, 130, 40] },
  { min: -Infinity, n: 'Нет связи', d: '< −85', col: [210, 50, 50] }
];
/** Classes of the «speed» map, from the best: min Mbit/s, name, range, colour (the colours of COVER). */
export const SPEED = [
  { min: 300, n: 'Очень быстро (4K, игры)', d: '≥ 300 Мбит/с', col: COVER[0].col },
  { min: 100, n: 'Быстро (видео, звонки)', d: '100…300', col: COVER[1].col },
  { min: 30, n: 'Нормально (сёрфинг)', d: '30…100', col: COVER[2].col },
  { min: 5, n: 'Медленно', d: '5…30', col: COVER[3].col },
  { min: -Infinity, n: 'Почти нет', d: '< 5', col: COVER[4].col }
];
/** Index of the speed class of a rate in Mbit/s (0 — the best). */
export function speedClass(r) {
  let i = 0;
  while (i < SPEED.length - 1 && r < SPEED[i].min) i++;
  return i;
}
/** The level from which the signal is «good» (video, calls), dBm. */
export const GOOD = -67;
/** Colours of access points in the «best access point» mode. */
export const AP_COLS = [
  [66, 133, 244],
  [219, 68, 55],
  [244, 180, 0],
  [15, 157, 88],
  [171, 71, 188],
  [0, 172, 193],
  [255, 112, 67],
  [124, 179, 66]
];

/** Index of the signal class of a level (0 — the best). */
export function coverClass(v) {
  let i = 0;
  while (i < COVER.length - 1 && v < COVER[i].min) i++;
  return i;
}
/** Model record of a device (a missing model falls back to the first of its kind). */
export function netModel(e) {
  const m = NET_MODELS[e.model];
  if (m) return m;
  return Object.values(NET_MODELS).find(x => x.k === e.kind) || NET_MODELS['rt-ax3000'];
}
/** Bands a device radiates: model support AND the switches of the element: ['2.4', 5, 6]. */
export function netBands(e) {
  const m = netModel(e);
  return m.b.filter(b => (b === 2.4 ? e.b24 : b === 5 ? e.b5 : e.b6) !== false).map(b => String(b));
}
/** EIRP of a device, dBm: transmitter power + antenna gain (the element's own values, else the model's). */
export function netEirp(e) {
  const m = netModel(e);
  return (e.tx != null && e.tx !== '' ? +e.tx : m.tx) + (e.gain != null && e.gain !== '' ? +e.gain : m.g);
}
/** Free-space-like distance (m) where a band falls to `level` dBm for this device, walls not counted (ITU-R P.1238). */
export function netReach(e, band, level = GOOD) {
  const B = BANDS[band];
  return Math.pow(10, (netEirp(e) - level - (20 * Math.log10(B.f) - 28)) / B.N);
}
/** Path loss, dB, ITU-R P.1238 indoor model: 20·log10(f MHz) + N·log10(d m) − 28 (d is never less than 1 m). */
export function pathLoss(band, dm) {
  const B = BANDS[band];
  return 20 * Math.log10(B.f) + B.N * Math.log10(Math.max(1, dm)) - 28;
}
