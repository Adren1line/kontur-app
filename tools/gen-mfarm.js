// Generator of model.json for the armature of the collector node that replaces the procedural graphics of FIXK.manifold (type mfarm of the model library):
// the leak-protection electric ball valve and the controller / sensor Neptun, and the parts of the inlet chain cut from the owner's archive of threaded
// fittings (water meter, circulation pump, strainer with a gauge, Y-strainer, check valve, pressure gauge, air vent, safety valve).
// Usage: node tools/gen-mfarm.js [--pack <inbox-models dir>] [--check] [--list]. --pack copies model.obj (gzipped), model.mtl and NAME.txt of every entry from the
// archive (sel/<name>/ or sp/<name>~NN/); without it only model.json is (re)written; --check only verifies that the files are up to date.
// The numbers below were measured on the geometry of the files (millimetres, Z up): the ends of the thread along the flow axis, the axis of the bore (the centre
// of the ring of the smallest radius at the mouth) and the radius of the bore. The thread is told by the bore: the radius of the mouth is the outer radius of the
// thread G (1/2″ 21 mm, 3/4″ 26.4, 1″ 33.2 by the standard) within a millimetre: 10.5–11 → 1/2″, 13–13.5 → 3/4″, 15.5 → 1″.
// Frame of a record: an in-line part has its flow along +x, port «a» at the origin (on the axis of the bore) and port «b» at x = len, the top of the part at +z;
// a one-port part (pressure gauge, air vent, safety valve) has its port «a» at the origin, pointing −z, the part stands along +z, the face of the gauge to +y.
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const BASE = path.join(ROOT, 'models', 'src', 'plumbing', 'mfarm');
const SP = 'Сантехника_набор_всякого_фитинги_и_тд__006~';
const DPIPE = { '1/2″': 16, '3/4″': 20, '1″': 25 };
const FR = { '1/2″': '½″', '3/4″': '¾″', '1″': '1″' };
const TABLE = [];

/**
 * An in-line part along the file axis x (the thread ends x0 → x1, the axis at y = cy, z = cz). flip: the flow goes from x1 to x0 in the file (the part is turned
 * about z, so that its flow is +x in the record).
 */
function inline(o) {
  const { x0, x1, cy, cz, flip } = o;
  const len = Math.round((x1 - x0) * 100) / 100;
  const ina = flip ? [x1, cy, cz] : [x0, cy, cz],
    out = flip ? [x0, cy, cz] : [x1, cy, cz];
  const sg = flip ? -1 : 1;
  return {
    axes: flip ? ['-x', '-y', 'z'] : ['x', 'y', 'z'],
    origin: ina,
    meta: { kind: o.kind, thr: o.thr, len, ...(o.meta || {}) },
    ports: [
      { id: 'a', s: '', d: DPIPE[o.thr], p: ina, dir: [-sg, 0, 0], n: o.in || `Вход, ${FR[o.thr]}` },
      { id: 'b', s: '', d: DPIPE[o.thr], p: out, dir: [sg, 0, 0], n: o.out || `Выход, ${FR[o.thr]}` }
    ]
  };
}
/** A one-port part standing on its thread: the stem along +z, the thread end at z0, the axis through (cx, cy); flip: the face to +y instead of −y of the file. */
function stand(o) {
  const org = [o.cx, o.cy, o.z0];
  return {
    axes: o.flip ? ['-x', '-y', 'z'] : ['x', 'y', 'z'],
    origin: org,
    meta: { kind: o.kind, ...(o.meta || {}) },
    ports: [{ id: 'a', s: '', d: o.d, p: org, dir: [0, 0, -1], n: o.in }, ...(o.extra || [])]
  };
}
const add = (id, src, e) => TABLE.push({ id, src, ...e });

/* Neptun (sel/): PROFI ball valves with an electric drive, Base controller with a sensor */
const NEPTUN = {
  'neptun-profi-12': { dir: 'Neptun_PROFI_1_2', thr: '1/2″', x1: 67.5, cz: 17.5 },
  'neptun-profi-34': { dir: 'Neptun_PROFI_3_4', thr: '3/4″', x1: 76, cz: 20.08 }
};
for (const [id, v] of Object.entries(NEPTUN))
  add(id, 'sel/' + v.dir, {
    brand: 'Neptun',
    series: 'Neptun PROFI',
    art: 'уточнить',
    name: `Электрокран Neptun PROFI ${FR[v.thr]} (шаровой кран с электроприводом, защита от протечек)`,
    tag: `Neptun PROFI ${FR[v.thr]}: электрокран`,
    ...inline({
      kind: 'evalve',
      thr: v.thr,
      x0: 0,
      x1: v.x1,
      cy: 33,
      cz: v.cz,
      in: `Вход, ${FR[v.thr]} внутр. резьба`,
      out: `Выход, ${FR[v.thr]} внутр. резьба`
    })
  });
add('neptun-base-ctrl', 'sel/Neptun_Base_с_датчиком', {
  brand: 'Neptun',
  series: 'Neptun Base',
  art: 'уточнить',
  name: 'Модуль управления Neptun Base (защита от протечек, настенный)',
  tag: 'Neptun Base: модуль управления',
  axes: ['x', 'z', 'y'],
  origin: [57.5, 0, 0],
  parts: [{ id: 'sens', drop: true, select: { box: [[-1, 116, 140, 210, -1, 20]] } }],
  meta: { kind: 'ctrl', ck: 'leak', w: 115, h: 108, d: 40 },
  ports: []
});
add('neptun-base-sens', 'sel/Neptun_Base_с_датчиком', {
  brand: 'Neptun',
  series: 'Neptun Base',
  art: 'уточнить',
  name: 'Датчик протечки воды Neptun (проводной, лежит на полу)',
  tag: 'Neptun Base: датчик протечки',
  axes: ['x', 'y', 'z'],
  origin: [22.5, 176, 0],
  parts: [{ id: 'mod', drop: true, select: { box: [[-1, 116, -1, 125, -1, 45]] } }],
  meta: { kind: 'leaksens', w: 45, d: 52, h: 14 },
  ports: []
});

/* the parts of the archive of threaded fittings (sp/…__006~NN) */
const G = (n, thr, name, tag, geo, extra) =>
  add(`arm-${extra.kind}-${thr.replace('/', '').replace('″', '')}`, `sp/${SP}${n}`, {
    brand: '—',
    series: '',
    art: '—',
    name,
    tag,
    ...geo
  });
for (const [n, thr, x0, x1, cy, cz] of [
  ['72', '1″', 450, 504.5, 622.75, 22.75],
  ['90', '3/4″', 350, 399, 621.25, 21.25],
  ['95', '1/2″', 250, 295, 616.75, 16.75]
])
  G(
    n,
    thr,
    `Обратный клапан муфтовый ${FR[thr]}, латунь`,
    `Обратный клапан ${FR[thr]}`,
    inline({
      kind: 'check',
      thr,
      x0,
      x1,
      cy,
      cz,
      in: `Вход, ${FR[thr]} внутр. резьба`,
      out: `Выход, ${FR[thr]} внутр. резьба`
    }),
    { kind: 'check' }
  );
// the Y-strainer leans to its outlet, which is the low-x end of the file: the part is turned so that the flow is +x
for (const [n, thr, x0, x1, cy, cz] of [
  ['27', '1″', 750, 839, 623, 58.71],
  ['36', '3/4″', 650, 722.56, 618, 52.3],
  ['55', '1/2″', 550, 609.86, 614.12, 42.37]
])
  G(
    n,
    thr,
    `Фильтр сетчатый косой муфтовый ${FR[thr]}`,
    `Фильтр косой ${FR[thr]}`,
    inline({
      kind: 'filter',
      thr,
      x0,
      x1,
      cy,
      cz,
      flip: true,
      meta: { hang: true },
      in: `Вход, ${FR[thr]} внутр. резьба`,
      out: `Выход, ${FR[thr]} внутр. резьба`
    }),
    { kind: 'filter' }
  );
G(
  '01',
  '1/2″',
  'Счётчик воды крыльчатый ½″ со штуцерами',
  'Счётчик воды ½″',
  inline({
    kind: 'meter',
    thr: '1/2″',
    x0: 1150,
    x1: 1412,
    cy: 1023,
    cz: 36.5,
    meta: { fixed: true },
    in: 'Вход, штуцер ½″',
    out: 'Выход, штуцер ½″'
  }),
  { kind: 'meter' }
);
G(
  '03',
  '1″',
  'Насос циркуляционный с накидными гайками 1″',
  'Насос циркуляционный 1″',
  inline({
    kind: 'pump',
    thr: '1″',
    x0: 500,
    x1: 720,
    cy: 1153.99,
    cz: 33.64,
    in: 'Всасывание, накидная гайка 1″',
    out: 'Нагнетание, накидная гайка 1″'
  }),
  { kind: 'pump' }
);
G(
  '02',
  '3/4″',
  'Фильтр механической очистки с манометром и сливным краном ¾″',
  'Фильтр с манометром ¾″',
  inline({
    kind: 'flush',
    thr: '3/4″',
    x0: 250,
    x1: 316,
    cy: 1125,
    cz: 159,
    meta: { hang: true },
    in: 'Вход, ¾″ внутр. резьба',
    out: 'Выход, ¾″ внутр. резьба'
  }),
  { kind: 'flush' }
);
G(
  '48',
  '',
  'Манометр радиальный',
  'Манометр',
  stand({ kind: 'gauge', cx: 375.5, cy: 816, z0: 0.5, flip: true, d: 8, in: 'Присоединение, штуцер снизу' }),
  { kind: 'gauge' }
);
G(
  '52',
  '1/2″',
  'Воздухоотводчик автоматический ½″',
  'Воздухоотводчик ½″',
  stand({
    kind: 'air',
    cx: 545,
    cy: 820,
    z0: 5,
    d: 16,
    meta: { thr: '1/2″' },
    in: 'Присоединение ½″ (наружная резьба)'
  }),
  { kind: 'air' }
);
G(
  '35',
  '1/2″',
  'Клапан предохранительный ½″ (красный колпак)',
  'Клапан предохранительный ½″',
  stand({
    kind: 'safety',
    cx: 616,
    cy: 816,
    z0: 1.5,
    d: 16,
    meta: { thr: '1/2″', out: 'x' },
    in: 'Вход, ½″ (снизу)',
    extra: [{ id: 'o', s: '', d: 16, p: [647, 816, 31.77], dir: [1, 0, 0], n: 'Сброс, ½″ внутр. резьба' }]
  }),
  { kind: 'safety' }
);
// the ids of the sizes: the gauge and the air vent have one size each
const FIX_ID = { 'arm-gauge-': 'arm-gauge', 'arm-air-12': 'arm-air-12' };
for (const t of TABLE) if (FIX_ID[t.id]) t.id = FIX_ID[t.id];

/** The material tags: every material of the mtl gets the tag of the model. */
function mats(dir, tag) {
  const f = path.join(dir, 'model.mtl');
  const out = {};
  if (fs.existsSync(f)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/^newmtl\s+(\S+)/gm)) out[m[1]] = { tag };
  return out;
}
/** model.json of an entry. */
function json(t, dir) {
  return {
    id: t.id,
    section: 'plumbing',
    type: 'mfarm',
    brand: t.brand,
    series: t.series,
    art: t.art,
    name: t.name,
    default: true,
    source: `owner's archive: ${t.src.replace(/^(sel|sp)\//, '')}, mm, Z up (tools/gen-mfarm.js)`,
    units: 'mm',
    axes: t.axes,
    origin: t.origin,
    materials: mats(dir, t.tag),
    parts: t.parts || [],
    meta: t.meta,
    ports: t.ports
  };
}

const args = process.argv.slice(2);
const check = args.includes('--check');
const pi = args.indexOf('--pack');
const pack = pi >= 0 ? args[pi + 1] : null;
if (args.includes('--list')) {
  for (const t of TABLE) console.log(t.id, t.src);
  process.exit(0);
}
let bad = 0;
for (const t of TABLE) {
  const dir = path.join(BASE, t.id);
  if (pack && !check) {
    const from = path.join(pack, t.src);
    fs.mkdirSync(dir, { recursive: true });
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
  const txt = JSON.stringify(json(t, dir), null, 2) + '\n';
  const f = path.join(dir, 'model.json');
  if (check) {
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) {
      console.log('устарел: ' + t.id);
      bad++;
    }
  } else fs.writeFileSync(f, txt);
}
if (check) {
  if (bad) process.exit(1);
  console.log('mfarm: model.json актуальны (' + TABLE.length + ')');
} else console.log('mfarm: записано ' + TABLE.length);
