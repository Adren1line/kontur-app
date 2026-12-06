// Generator of the model.json files of the TECE pack, part 2 (water outlet from the wall, TECEprofil modules for a washbasin / a bidet / a WC,
// the mounting kits and fixings, the TECEone WC, the Schell angle valves): copies the source folders (NAME.txt, model.obj.gz, model.mtl) from a
// pack directory into models/src/plumbing/<type>/tece-<art>/ and writes model.json by the table below (docs/MODELS.md, cards «Модуль для раковины / биде»,
// «Монтажный комплект и крепление», «Унитаз TECEone», «Угловой вентиль»). All files of the pack are in millimetres.
// Usage: node tools/tece-w1-gen.js [--src /tmp/claude-0/tece-p2] [--only 9310000,…] [--list] [--check]
'use strict';
const fs = require('fs'),
  path = require('path');

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const SRC = arg('--src', '/tmp/claude-0/tece-p2');
const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const FACE = ['x', '-y', 'z']; // the face plane of the frame is Y = 0, the room is at -Y of the file
const SRCNOTE =
  'official TECE model (SketchUp pack tece-p2), mm, Z up, X along the wall; the face plane of the frame is Y = 0 and the room is at -Y of the file';

/** The base of the WC installation modules: the same legs / studs / inlet / drain parts as 9300000 (docs/MODELS.md, card «Инсталляция»). */
function instBase(o) {
  const dy = o.dy || 0; // shift of the face plane of the file (the TECEbox has it at Y = 173.1)
  const y = v => v + dy;
  const J = {
    section: 'plumbing',
    type: 'inst',
    brand: 'TECE',
    series: o.series,
    default: false,
    source: SRCNOTE + (o.srcExtra || ''),
    units: 'mm',
    axes: FACE,
    ...(dy ? { origin: [0, dy, 0] } : {}),
    skipMats: ['mat1'],
    materials: {
      mat0: { col: '#c9cdd1', tag: 'Опоры и шпильки M12' },
      mat2: { tag: 'Рама TECEprofil' },
      mat3: { tag: 'Бачок Uni (корпус)' },
      mat4: { tag: 'Бачок Uni' },
      mat5: { tag: 'Окно клавиши' },
      mat6: { tag: 'Механизм смыва' },
      mat7: { tag: 'Подвод воды R ½″ (латунь)' },
      mat8: { tag: 'Подвод воды R ½″ (корпус)' },
      mat9: { tag: 'Отвод и смывная труба (PP)' },
      mat10: { tag: 'Торец отвода Ø90' },
      mat11: { tag: 'Гайки M12' }
    },
    parts: [
      ...(o.legs
        ? [
            {
              id: 'foot',
              select: { mat: 'mat0', box: [[-260, -150, -1, 60, -1, 520], [150, 260, -1, 60, -1, 520]] },
              split: { z: 100, upper: 'leg' }
            }
          ]
        : []),
      { id: 'studL', select: { mat: ['mat0', 'mat11'], box: [-110, 0, y(-60), y(110), 300, 335] } },
      { id: 'studR', select: { mat: ['mat0', 'mat11'], box: [0, 110, y(-60), y(110), 300, 335] } },
      { id: 'drainBend', select: { mat: 'mat9', comp: 0 } },
      { id: 'drainStub', select: { mat: 'mat9', comp: 1 } },
      { id: 'inlet', select: { mat: ['mat7', 'mat8'], box: o.inletBox } }
    ],
    ...(o.legs
      ? {
          legs: {
            note: 'Telescopic legs, as of the model 9300000 (the same feet).',
            foot: 'foot',
            leg: 'leg',
            sole: 0,
            frameBot: 62,
            travel: [0, 200],
            tubes: [
              { x: [-248.3, -221.6], y: [1.7, 38.4], r: 2 },
              { x: [221.6, 248.3], y: [1.7, 38.4], r: 2 }
            ]
          }
        }
      : {}),
    ports: [
      { id: 'drain90', s: 'k', d: 90, p: [0, -12, 210], dir: [0, -1, 0], align: true, n: 'выпуск к унитазу Ø90' },
      { id: 'flush45', s: '', d: 45, p: [0, -2, 357], dir: [0, -1, 0], n: 'смыв к унитазу Ø45' },
      { id: 'studL', s: '', d: 12, p: [-90, -50, 316], dir: [0, -1, 0], n: 'шпилька M12 слева' },
      { id: 'studR', s: '', d: 12, p: [90, -50, 316], dir: [0, -1, 0], n: 'шпилька M12 справа' },
      { id: 'inlet', s: 'hvs', d: 20, p: o.inlet, dir: o.inletDir || [-1, 0, 0], mirrorX: !o.inletDir, n: 'подвод воды R ½″' },
      { id: 'sewer110', s: 'k', d: 110, p: [0, 115, -65], dir: [0, 0, -1], n: 'выпуск в стояк Ø110, вниз' }
    ]
  };
  if (dy) {
    // the TECEbox file has its face plane at Y = 173.1 (the file coordinates of the points are the file ones)
    for (const q of J.ports) q.p = [q.p[0], q.p[1] + (q.id === 'sewer110' ? 0 : dy), q.p[2]];
  }
  return J;
}

const TABLE = {
  // ---- WC modules (type inst, the card of 9300000)
  9300001: () => ({
    ...instBase({
      series: 'TECEprofil',
      legs: true,
      inlet: [-235, 80, 768],
      inletBox: [-240, -200, 0, 110, 740, 800]
    }),
    id: 'tece-9300001',
    art: '9300001',
    name: 'Застенный модуль TECEprofil со смывным бачком Uni, высота 820 мм',
    meta: { purpose: 'wc', H: 820 }
  }),
  9300079: () => ({
    ...instBase({
      series: 'TECEprofil',
      legs: true,
      inlet: [-235, 80, 1020],
      inletBox: [-240, -200, 0, 110, 990, 1050]
    }),
    id: 'tece-9300079',
    art: '9300079',
    name: 'Застенный модуль с универсальным подключением для унитазов-биде',
    meta: { purpose: 'wc', H: 1120, bidetWc: true }
  }),
  9300040: () => ({
    ...instBase({
      series: 'TECEbox',
      legs: false,
      dy: 173.1,
      inlet: [-115, 218.7, 1113],
      inletDir: [0, 0, 1],
      inletBox: [-150, -80, 150, 260, 1070, 1120],
      srcExtra: '; the TECEbox is a box 80 mm deep, its face plane is Y = 173.1 of the file (the origin is moved there)'
    }),
    id: 'tece-9300040',
    art: '9300040',
    name: 'Застенный модуль TECEbox со смывным бачком, глубина 8 см, высота 1200 мм',
    meta: { purpose: 'wc', H: 1200, box: true, depth: 102 }
  })
};

/** Writes (or checks) model.json of one article; returns the path. */
function write(art, J, check) {
  const dir = path.join(ROOT, 'models', 'src', 'plumbing', J.type, 'tece-' + art);
  const file = path.join(dir, 'model.json');
  const txt = JSON.stringify(J, null, 2) + '\n';
  if (check) return fs.existsSync(file) && fs.readFileSync(file, 'utf8') === txt ? null : file;
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['NAME.txt', 'model.obj.gz', 'model.mtl']) {
    const s = path.join(SRC, art, f);
    if (fs.existsSync(s) && !fs.existsSync(path.join(dir, f))) fs.copyFileSync(s, path.join(dir, f));
  }
  fs.writeFileSync(file, txt);
  return file;
}
const MORE = require('./tece-w1-table.js');
Object.assign(TABLE, MORE.table(instBase));
if (process.argv.includes('--list')) {
  for (const a of Object.keys(TABLE)) console.log(a, TABLE[a]().type, TABLE[a]().name);
} else {
  const bad = [];
  for (const a of Object.keys(TABLE)) {
    if (ONLY.length && !ONLY.includes(a)) continue;
    const J = TABLE[a]();
    J.id = 'tece-' + a;
    J.art = a;
    const r = write(a, J, process.argv.includes('--check'));
    if (process.argv.includes('--check') && r) bad.push(r);
  }
  if (bad.length) {
    console.error('model.json is out of date:\n' + bad.join('\n'));
    process.exit(1);
  }
}
