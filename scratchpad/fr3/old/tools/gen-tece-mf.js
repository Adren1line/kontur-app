// Generator of model.json for the TECE collector family (p4): cabinets 77352001…04, connection groups 77381002 / 77381009, the loop
// splitter 77220035 and the euro-cone ends 713020 / 713316 / 713320 / 713516, from NAME.txt and the OBJ of each folder
// models/src/plumbing/<mfcab|mfgrp|mfspl|mfend>/tece-<article>/. Usage: node tools/gen-tece-mf.js [--check]  (--check: files are up to date).
// The family is described by one table (FAMILY below); a new size or article of a known type is a new line of the table (or just a new folder
// whose NAME.txt matches the table pattern) — no code of the program changes (docs/MODELS.md, the card «Шкаф / группа / концовки коллектора»).
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const BASE = path.join(ROOT, 'models', 'src', 'plumbing');
const IN = 25.4; // the whole pack is in inches

/** Restores the symbols that the converter replaced with «_» in NAME.txt (× ″ / ,): «77381002  3_4_x1__ Группа…» → «3/4″×1″ Группа…». */
function nameFix(s) {
  return s
    .replace(/^\d+\s+/, '')
    .replace(/(\d+)_(\d+)_x(\d+)__\s*/, '$1/$2″×$3″ ')
    .replace(/(\d+)_x(\d+)__\s*/, '$1″×$2″ ')
    .replace(/(\d+)x(\d+)_(\d+)_\s*EK/, '$1×$2/$3″ EK')
    .replace(/(\d+)_(\d+)_EK/, '$1/$2″ EK')
    .replace(/(\d+)_(\d+)_(\d+)/, '$1×$2×$3')
    .replace(/_\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}
/** Bounding box of an OBJ (gzipped or plain) in mm: [x0, y0, z0, x1, y1, z1]. */
function bbox(dir) {
  const f = path.join(dir, 'model.obj');
  const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const l of t.split('\n'))
    if (l.startsWith('v ')) {
      const a = l.trim().split(/\s+/);
      for (let k = 0; k < 3; k++) {
        const v = +a[k + 1] * IN;
        lo[k] = Math.min(lo[k], v);
        hi[k] = Math.max(hi[k], v);
      }
    }
  return [...lo, ...hi];
}
const r2 = x => Math.round(x * 100) / 100;

/** The family: type → how to describe one folder. Each builder returns the model.json object (without the common fields). */
const FAMILY = {
  // wall cabinet (outer): file Z up, the door at −Y, the wall at +Y. origin = the middle of the back at the floor of the cabinet →
  // Контур: x along the wall (0 = the middle of the cabinet), y from the wall into the room, z up from the bottom of the cabinet.
  mfcab(art, nm, dir) {
    const m = nm.match(/(\d+)×(\d+)×(\d+)/);
    if (!m) throw new Error(art + ': no size 125×W×H in NAME.txt');
    const b = bbox(dir);
    return {
      series: 'TECEfloor',
      default: +m[2] === 500,
      source: 'official TECE model (SketchUp), inches, Z up, the door at −Y, the wall at +Y',
      units: 'in',
      axes: ['x', '-y', 'z'],
      origin: [r2((b[0] + b[3]) / 2), r2(b[4]), 0],
      materials: {
        mat0: { tag: 'Крепёж и замок шкафа' },
        mat1: { tag: 'Шкаф коллекторный TECEfloor' },
        mat2: { tag: 'Дверца шкафа' }
      },
      // the door and the front rim (the file y −5…6.5, 11 mm from the front plane) is the part «door»: the program draws the cabinet with the door taken off
      // (the node inside stays visible) and returns it with the option «door closed»
      parts: [{ id: 'door', tag: 'Дверца шкафа', select: { box: [-1e4, 1e4, -5, 6.5, -1, 1e4] } }],
      meta: { w: +m[2], h: +m[3], d: +m[1], outer: true },
      ports: []
    };
  },
  // connection group: two angle ball valves (the supply one — red handle, the return one — blue) in one file; the nut (the inlet from the pipe,
  // down) stands on z = 0, the arm (the outlet to the collector, external thread 1″) goes along +X at the height of arm.z; the supply valve is
  // shifted by 149.7 mm along Y in the file. Ports in the axes of the file (mm): in — the axis of the nut at its bottom, out — the end of the thread.
  mfgrp(art, nm, dir) {
    const big = /1″×1″/.test(nm);
    const V = big
      ? { nut: 1, armZ: 40, ret: 110.5, sup: 46.6, d: 25 }
      : { nut: 0.75, armZ: 34.25, ret: 99.5, sup: 47.3, d: 20 };
    const Y = 149.7;
    return {
      series: 'TECEfloor',
      default: !big,
      source: 'official TECE model (SketchUp), inches, Z up; two valves in one file: the return one at y = 0 (blue), the supply one at y = 149.7 (red)',
      units: 'in',
      axes: ['x', 'y', 'z'],
      materials: big
        ? {
            mat0: { tag: 'Рукоятка обратки (синяя)' },
            mat1: { tag: 'Корпус крана' },
            mat2: { tag: 'Гайка и резьба' },
            mat3: { tag: 'Рукоятка подачи (красная)' }
          }
        : {
            mat0: { tag: 'Гайка и резьба' },
            mat1: { tag: 'Рукоятка обратки (синяя)' },
            mat2: { tag: 'Корпус крана' },
            mat3: { tag: 'Рукоятка подачи (красная)' }
          },
      parts: [
        { id: 'ret', tag: 'Кран угловой, обратка', select: { box: [-1000, 1000, -1000, 75, -1000, 1000] } },
        { id: 'sup', tag: 'Кран угловой, подача', select: { box: [-1000, 1000, 75, 1000, -1000, 1000] } }
      ],
      meta: { nut: V.nut === 1 ? '1″' : '3/4″', thread: '1″', armZ: V.armZ, pitch: Y, sup: 'sup', ret: 'ret' },
      ports: [
        { id: 'retIn', s: '', d: V.d, p: [0, 0, 0], dir: [0, 0, -1], n: 'вход обратки (гайка)' },
        { id: 'retOut', s: '', d: 25, p: [V.ret, 0, V.armZ], dir: [1, 0, 0], n: 'выход обратки (наружная резьба 1″)' },
        { id: 'supIn', s: '', d: V.d, p: [0, Y, 0], dir: [0, 0, -1], n: 'вход подачи (гайка)' },
        { id: 'supOut', s: '', d: 25, p: [V.sup, Y, V.armZ], dir: [1, 0, 0], n: 'выход подачи (наружная резьба 1″)' }
      ]
    };
  },
  // splitter of loops: the union nut (¾″ EK) at the top, two external threads ¾″ at the bottom, 38.8 mm apart along X. The model is turned
  // so that +z′ goes from the collector to the pipes: origin = the mouth of the nut.
  mfspl() {
    return {
      series: 'TECEfloor',
      default: true,
      source: 'official TECE model (SketchUp), inches, Z up; nut at the top (z = 56.74), threads at the bottom (z = 0..5.4) at x = ±19.4',
      units: 'in',
      axes: ['x', '-y', '-z'],
      origin: [0, 0, 56.74],
      materials: {
        mat0: { tag: 'Разветвитель: гайка и резьба' },
        mat1: { tag: 'Разветвитель: корпус' },
        mat2: { tag: 'Разветвитель: прокладка' }
      },
      meta: { branches: 2, pitch: 38.8, thread: '3/4″ EK' },
      ports: [
        { id: 'in', s: '', d: 20, p: [0, 0, 56.74], dir: [0, 0, 1], n: 'вход ¾″ EK (гайка)' },
        { id: 'outA', s: '', d: 20, p: [-19.4, 0, 0], dir: [0, 0, -1], n: 'выход 1, наружная резьба ¾″' },
        { id: 'outB', s: '', d: 20, p: [19.4, 0, 0], dir: [0, 0, -1], n: 'выход 2, наружная резьба ¾″' }
      ]
    };
  },
  // euro-cone end: the union nut ¾″ EK (opens to +z in the file, z = 19.9) and the pipe side (z = −1.7). Turned so that +z′ goes from the
  // collector to the pipe: origin = the mouth of the nut.
  mfend(art, nm) {
    const m = nm.match(/(\d+)×3\/4″ EK для (.*)$/);
    if (!m) throw new Error(art + ': no «ØxЗ/4″ EK для …» in NAME.txt');
    const ml = /многослойн/.test(m[2]);
    return {
      series: 'TECEfloor',
      default: art === '713516',
      source: 'official TECE model (SketchUp), inches, Z up; the nut mouth at z = 19.9, the pipe at z = −1.7',
      units: 'in',
      axes: ['x', '-y', '-z'],
      origin: [0, 0, 19.9],
      materials: {
        mat0: { tag: 'Концовка: уплотнение' },
        mat1: { tag: 'Концовка: накидная гайка' },
        mat2: { tag: 'Концовка: корпус' },
        mat3: { tag: 'Концовка: зажимное кольцо', col: '#f4a93b' }
      },
      // mo1: the end 20 × ¾″ EK (713020) draws the generated «Переходник / евроконус» of the chain of a node (meta.as; the length from the nut mouth to the pipe side, 19,9 + 1,7 mm)
      meta: { d: +m[1], pipe: ml ? 'ml' : 'x', thread: '3/4″ EK', pipeName: m[2], ...(art === '713020' ? { as: 'adapter', len: 21.6, thr: '3/4″', fixed: true } : {}) },
      ports: [
        { id: 'in', s: '', d: 20, p: [0, 0, 19.9], dir: [0, 0, 1], n: 'гайка ¾″ EK (к коллектору)' },
        { id: 'pipe', s: '', d: +m[1], p: [0, 0, -1.7], dir: [0, 0, -1], n: `труба Ø${m[1]}` }
      ]
    };
  }
};

/** Builds model.json objects of every folder of the family: [{ file, json }]. */
function build() {
  const out = [];
  for (const type of Object.keys(FAMILY)) {
    const tdir = path.join(BASE, type);
    if (!fs.existsSync(tdir)) continue;
    for (const id of fs.readdirSync(tdir).sort()) {
      const dir = path.join(tdir, id);
      const nf = path.join(dir, 'NAME.txt');
      if (!fs.existsSync(nf)) continue;
      const raw = fs.readFileSync(nf, 'utf8').trim();
      const art = id.replace(/^tece-/, '');
      const nm = nameFix(raw);
      const f = FAMILY[type](art, nm, dir);
      const json = {
        id,
        section: 'plumbing',
        type,
        brand: 'TECE',
        series: f.series,
        art,
        name: nm,
        default: f.default,
        source: f.source,
        units: f.units,
        axes: f.axes,
        ...(f.origin ? { origin: f.origin } : {}),
        materials: f.materials,
        ...(f.parts ? { parts: f.parts } : {}),
        ...(f.meta ? { meta: f.meta } : {}),
        ports: f.ports
      };
      out.push({ file: path.join(dir, 'model.json'), json });
    }
  }
  return out;
}
if (require.main === module) {
  const chk = process.argv.includes('--check');
  let bad = 0;
  for (const { file, json } of build()) {
    const text = JSON.stringify(json, null, 2) + '\n';
    if (chk) {
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
        console.error('out of date: ' + path.relative(ROOT, file));
        bad++;
      }
    } else {
      fs.writeFileSync(file, text);
      console.log(path.relative(ROOT, file), '—', json.name);
    }
  }
  if (bad) process.exit(1);
}
module.exports = { build, nameFix };
