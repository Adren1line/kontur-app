// Models of the wire lugs of the panel (electrical/lug): three models built in SolidCraft (models/src/electrical/lug/build_lugs.py) from the tables below —
//   kyk-ring          the insulated ring lug KYK (18 codes of the table of the owner): the flat part, the crimp tube, the collar;
//   kyk-fork          the insulated fork lug of the same sizes (the owner 2026-12-06: «размеры у них одинаковые»);
//   din46228-ferrule  the insulated wire-end ferrule DIN 46228-4 (12 sections): the metal sleeve and the collar.
// One model holds all the sizes of a kind: a size is a part (or two) of the model laid out along X with the step PITCH; the shift of the size is in `meta.items[<code>].o`.
// This script owns the table (the source of the numbers: «База знаний Контур/10 Производители/Наконечники — KYK и втулочные.md»), writes table.json (for build_lugs.py),
// model.json and model.mtl of the three models, packs the OBJ of SolidCraft and checks the sizes of every item against the table (0.1 mm).
// Usage:
//   node tools/gen-lugs.js                    write table.json, model.json, model.mtl of the three models (the OBJ stays as it is)
//   node tools/gen-lugs.js --from-sc          also convert the OBJ of SolidCraft (/home/claude/sc/lg1/<id>.obj, after build_lugs.py) into model.obj.gz (tools/sc-obj.js)
//   node tools/gen-lugs.js --check            only compare (the table with the knowledge base, the files, the sizes of the geometry); exit 1 when out of date
// Frame (mm, axes of Контур): a ring / fork lug — the centre of the ring (the screw) at the origin of the item, the tail and the wire along +Z, the width along X, the sheet along Y
//   (symmetric); a ferrule — the tip of the sleeve at the origin of the item, the wire along +Z.
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const { convert } = require('./sc-obj.js');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'electrical', 'lug');
const KB = path.join(ROOT, 'База знаний Контур', '10 Производители', 'Наконечники — KYK и втулочные.md');
const SC_DIR = '/home/claude/sc/lg1';

/** Ring lugs KYK, table of the owner (2026-12-06): code, type, section range mm², A (hole), B (ring), D (collar), L (length), l (collar length), colour. */
const RINGS = [
  ['590010', 'KYK-301', '0,5–1,5', 3.2, 5.5, 4.3, 16, 9.9, 'красный'],
  ['590011', 'KYK-351', '0,5–1,5', 3.7, 6.6, 4.3, 18.7, 9.9, 'красный'],
  ['590012', 'KYK-401', '0,5–1,5', 4.3, 6, 4.3, 20, 9.9, 'красный'],
  ['590013', 'KYK-501', '0,5–1,5', 5.3, 8, 4.3, 20.5, 9.9, 'красный'],
  ['590014', 'KYK-601', '0,5–1,5', 6.4, 11, 4.3, 25.5, 9.9, 'красный'],
  ['590015', 'KYK-801', '0,5–1,5', 8.4, 12, 4.3, 27, 9.9, 'красный'],
  ['590020', 'KYK-302', '1,5–2,5', 3.2, 5.5, 4.8, 18, 9.9, 'синий'],
  ['590021', 'KYK-402', '1,5–2,5', 4.3, 8, 4.8, 20.5, 9.9, 'синий'],
  ['590022', 'KYK-502', '1,5–2,5', 5.3, 9.5, 4.8, 22, 9.9, 'синий'],
  ['590023', 'KYK-602', '1,5–2,5', 6.4, 10.5, 4.8, 26, 9.9, 'синий'],
  ['590024', 'KYK-802', '1,5–2,5', 8.4, 12, 4.8, 27.5, 9.9, 'синий'],
  ['590025', 'KYK-1002', '1,5–2,5', 10, 14.5, 4.8, 32, 9.9, 'синий'],
  ['590030', 'KYK-406', '2,5–6', 4.3, 9.5, 6.6, 26.5, 13.5, 'жёлтый'],
  ['590031', 'KYK-506', '2,5–6', 5.3, 9.5, 6.6, 27, 13.5, 'жёлтый'],
  ['590032', 'KYK-606', '2,5–6', 6.4, 11, 6.6, 29, 13.5, 'жёлтый'],
  ['590033', 'KYK-806', '2,5–6', 8.4, 14, 6.6, 34, 13.5, 'жёлтый'],
  ['590034', 'KYK-1006', '2,5–6', 10.5, 15, 6.6, 35.5, 13.5, 'жёлтый'],
  ['590035', 'KYK-1206', '2,5–6', 13, 19, 6.6, 38.1, 13.5, 'жёлтый']
].map(r => ({ code: r[0], type: r[1], s: r[2], A: r[3], B: r[4], D: r[5], L: r[6], l: r[7], col: r[8] }));
/** Ferrules DIN 46228-4: section mm², collar colour, l1 (total), l2 (sleeve), d1 (inner Ø of the sleeve), d2 (outer Ø of the collar), s1 (wall of the sleeve), mm. */
const FERRULES = [
  [0.5, 'белый', 14, 8, 1, 2.6, 0.15],
  [0.75, 'серый', 14, 8, 1.2, 2.8, 0.15],
  [1, 'красный', 14, 8, 1.4, 3, 0.15],
  [1.5, 'чёрный', 14, 8, 1.7, 3.5, 0.15],
  [2.5, 'синий', 14, 8, 2.2, 4.2, 0.15],
  [4, 'серый', 17, 10, 2.8, 4.8, 0.2],
  [6, 'жёлтый', 20, 12, 3.5, 6.3, 0.2],
  [10, 'красный', 22, 12, 4.5, 7.6, 0.2],
  [16, 'синий', 24, 12, 5.8, 8.8, 0.2],
  [25, 'жёлтый', 30, 16, 7.3, 11.2, 0.2],
  [35, 'красный', 30, 16, 8.3, 12.7, 0.2],
  [50, 'синий', 36, 20, 10.3, 15, 0.3]
].map(r => ({ mm2: r[0], col: r[1], l1: r[2], l2: r[3], d1: r[4], d2: r[5], s1: r[6] }));
/** Colours: the collar by the name of the colour (as wire-lugs.js), the metal of the tube and the sleeve, the plate of a ring / fork lug. */
const HEX = { красный: '#d43a2f', синий: '#2f5fcf', жёлтый: '#e8c424', белый: '#f0f0ec', серый: '#8f9498', чёрный: '#26282b' };
const METAL = '#b9bec4',
  PLATE = '#c9ccd0';
/** Assumptions of the picture (not in the tables; also in wire-lugs.js and build_lugs.py): the thickness of the sheet, the length of the prongs of a fork lug (cut at −0.25 B). */
const RING_T = 0.8,
  FORK_CUT = 0.25;
/** Tolerance of the check of the geometry against the table, mm. */
const TOL = 0.1;
const SRC =
  'модель построена в SolidCraft (models/src/electrical/lug/build_lugs.py, source.sc рядом, STEP — model.step) параметрически по таблицам базы знаний «10 Производители/Наконечники — KYK и втулочные.md»: ' +
  'кольцевые KYK — таблица владельца 2026-12-06 (A, B, D, L, l, цвет); втулочные DIN 46228-4 — Phoenix Contact, Helukabel M91912; допущения программы (в таблицах их нет): толщина листа 0,8 мм, ' +
  'шейка — кубическая кривая от окружности B к гильзе (rb = D/2 − 0,7), манжета KYK — конус на первых 15 % длины l, манжета DIN — конус на первых 55 % l1 − l2, рога вилочного обрезаны на 0,25 B';

const num = x => String(x).replace('.', ',');
/** The three models: id → description of the build. */
const KINDS = {
  'kyk-ring': { kind: 'ring', name: 'Наконечник кольцевой изолированный KYK (все коды таблицы)', series: 'KYK — кольцевые изолированные' },
  'kyk-fork': { kind: 'fork', name: 'Наконечник вилочный изолированный (размеры KYK, все коды таблицы)', series: 'KYK — вилочные изолированные' },
  'din46228-ferrule': { kind: 'ferrule', name: 'Наконечник втулочный изолированный DIN 46228-4 (все сечения)', series: 'DIN 46228-4 — втулочные изолированные' }
};

/** Table of the knowledge base (the ring lugs): rows [code, A, B, D, L, l, colour] as numbers; the check of the table above against the file of the owner's data. */
function kbRings() {
  const rows = [];
  for (const ln of fs.readFileSync(KB, 'utf8').split('\n')) {
    const c = ln
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map(x => x.trim());
    if (c.length === 9 && /^59\d{4}$/.test(c[0])) rows.push([c[0], c[1], ...c.slice(3, 8).map(x => +x.replace(',', '.')), c[8]]);
  }
  return rows;
}
/** The ferrule table of the knowledge base: the paragraph «Размеры, мм» (l1 / l2, d1, d2 by the sections) and the colours. */
function kbFerrules() {
  const t = fs.readFileSync(KB, 'utf8');
  const cols = {};
  const cm = /Цвет манжеты по сечению[^:]*:\s*([^\n]*)/.exec(t);
  for (const m of cm[1].matchAll(/([\d,]+) ([а-яё]+)/g)) cols[m[1].replace(',', '.')] = m[2];
  const out = [];
  const sm = /прочитаны так[^:]*:\s*([^\n]*?)\. Стенка/.exec(t);
  for (const m of sm[1].matchAll(/([\d,]+) — (\d+)\/(\d+), (?:d1 )?([\d,]+), (?:d2 )?([\d,]+)/g))
    out.push([+m[1].replace(',', '.'), cols[m[1].replace(',', '.')], +m[2], +m[3], +m[4].replace(',', '.'), +m[5].replace(',', '.')]);
  return out;
}
/** Comparison of the tables of the script with the knowledge base: list of the differences. */
function checkTables() {
  const bad = [];
  const kr = kbRings();
  if (kr.length !== RINGS.length) bad.push(`KYK: ${kr.length} rows in the knowledge base, ${RINGS.length} in the script`);
  RINGS.forEach((r, i) => {
    const k = kr[i];
    if (!k || JSON.stringify([r.code, r.type, r.A, r.B, r.D, r.L, r.l, r.col]) !== JSON.stringify(k)) bad.push(`KYK ${r.code}: the row differs from the knowledge base`);
  });
  const kf = kbFerrules();
  if (kf.length !== FERRULES.length) bad.push(`ferrules: ${kf.length} rows in the knowledge base, ${FERRULES.length} in the script`);
  FERRULES.forEach((f, i) => {
    const k = kf[i];
    if (!k || JSON.stringify([f.mm2, f.col, f.l1, f.l2, f.d1, f.d2]) !== JSON.stringify(k)) bad.push(`ferrule ${f.mm2}: the row differs from the knowledge base`);
  });
  return bad;
}
/** table.json for build_lugs.py. */
function tableJson() {
  return (
    JSON.stringify(
      { source: 'tools/gen-lugs.js (the table of the script; the knowledge base: Наконечники — KYK и втулочные)', rings: RINGS, ferrules: FERRULES, hex: HEX, metal: METAL, plate: PLATE, ringT: RING_T, forkCut: FORK_CUT },
      null,
      1
    ) + '\n'
  );
}
/** Items of a model from items.json of build_lugs.py: [{ key, o, parts: [{ id, mats: [body…], tag, col }] }] with the table row. */
function itemsOf(id, items) {
  const K = KINDS[id];
  return items.items.map(it => {
    if (K.kind === 'ferrule') {
      const f = FERRULES.find(x => x.mm2 === it.mm2);
      const n = `Наконечник втулочный ${num(f.mm2)} мм²`;
      return {
        key: String(f.mm2),
        o: it.o,
        row: f,
        parts: [
          { id: it.id, mats: [it.id + '_sleeve', it.id + '_collar'], tags: [n, `${n} (манжета ${f.col})`], cols: [METAL, HEX[f.col]] }
        ]
      };
    }
    const r = RINGS.find(x => x.code === it.code);
    const nm = K.kind === 'fork' ? 'вилочный' : 'кольцевой';
    const t = `Наконечник ${nm} ${r.type}`;
    return {
      key: r.code,
      o: it.o,
      row: r,
      parts: [
        { id: it.id + 'p', mats: [it.id + '_plate'], tags: [t + ': лапка'], cols: [PLATE] },
        { id: it.id + 'c', mats: [it.id + '_tube', it.id + '_collar'], tags: [t + ': гильза', `${t}: манжета ${r.col}`], cols: [METAL, HEX[r.col]] }
      ]
    };
  });
}
/** model.json of one model. */
function modelJson(id, items) {
  const K = KINDS[id];
  const its = itemsOf(id, items);
  const J = {
    id,
    section: 'electrical',
    type: 'lug',
    brand: 'уточнить',
    series: K.series,
    art: 'уточнить',
    name: K.name,
    source: SRC,
    units: 'mm',
    axes: ['x', 'y', 'z'],
    origin: [0, 0, 0],
    materials: {},
    parts: [],
    meta: { kind: K.kind, pitch: K.kind === 'ferrule' ? 25 : 30, items: {}, ringT: RING_T },
    ports: []
  };
  if (K.kind === 'fork') J.meta.forkCut = FORK_CUT;
  for (const it of its) {
    for (const p of it.parts) {
      J.parts.push({ id: p.id, select: { mat: p.mats } }); // the tag of a chunk is the tag of its material
      p.mats.forEach((m, i) => (J.materials[m] = { tag: p.tags[i], col: p.cols[i] }));
    }
    const r = it.row;
    J.meta.items[it.key] =
      K.kind === 'ferrule'
        ? { o: it.o, parts: it.parts.map(p => p.id), mm2: r.mm2, col: r.col, l1: r.l1, l2: r.l2, d1: r.d1, d2: r.d2, s1: r.s1 }
        : { o: it.o, parts: it.parts.map(p => p.id), type: r.type, s: r.s, A: r.A, B: r.B, D: r.D, L: r.L, l: r.l, col: r.col };
  }
  J.meta.note =
    K.kind === 'ferrule'
      ? 'Все сечения в одном файле, смещение сечения — meta.items[сечение].o (шаг 25 мм по X); начало сечения — торец гильзы, провод вдоль +Z. Допущения (в таблице нет): манжета — конус на первых 55 % длины l1 − l2, дальше цилиндр; полость манжеты — по наружному радиусу гильзы.'
      : 'Все коды таблицы в одном файле, смещение кода — meta.items[код].o (шаг 30 мм по X); начало кода — центр кольца (винт), хвост и провод вдоль +Z, ширина по X, лист по Y симметрично. Допущения (в таблице нет): толщина листа 0,8 мм; шейка — кубическая кривая от окружности B к гильзе (rb = D/2 − 0,7); манжета — конус на первых 15 % длины l.' +
        (K.kind === 'fork' ? ' Размеры вилочного — как у кольцевого того же кода (слово владельца 2026-12-06); длина рогов в таблице не дана (рога обрезаны на 0,25 B, MISSING-lug.md).' : '');
  return J;
}
/** model.mtl of one model (Kd by the colours of the materials). */
function mtlOf(J) {
  const kd = hex =>
    [1, 3, 5]
      .map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))
      .join(' ');
  return Object.entries(J.materials)
    .map(([m, v]) => `newmtl ${m}\nKd ${kd(v.col)}\nKa 0 0 0\nd 1\n`)
    .join('\n');
}
/** Bounding boxes of the bodies of an OBJ text: body name → [x0, x1, y0, y1, z0, z1]. */
function bodyBoxes(txt) {
  const V = [],
    B = {};
  let cur = null;
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('o ')) cur = l.slice(2).trim();
    else if (l.startsWith('f ') && cur) {
      const b = (B[cur] = B[cur] || [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]);
      for (const t of l.split(/\s+/).slice(1)) {
        const p = V[parseInt(t, 10) - 1];
        for (let k = 0; k < 3; k++) (b[2 * k] = Math.min(b[2 * k], p[k])), (b[2 * k + 1] = Math.max(b[2 * k + 1], p[k]));
      }
    }
  }
  return B;
}
/** Check of the geometry of a model against the table: the sizes of every item within TOL; list of the differences. */
function checkSizes(id, items, objText) {
  const K = KINDS[id],
    bad = [],
    B = bodyBoxes(objText);
  const near = (a, b, what) => Math.abs(a - b) > TOL && bad.push(`${id} ${what}: ${a.toFixed(3)} against ${b}`);
  for (const it of items.items) {
    const o = it.o;
    const box = n => B[it.id + n];
    if (K.kind === 'ferrule') {
      const f = FERRULES.find(x => x.mm2 === it.mm2),
        s = box('_sleeve'),
        c = box('_collar');
      if (!s || !c) {
        bad.push(`${id} ${it.mm2}: no bodies`);
        continue;
      }
      near(s[5] - s[4], f.l2, `${f.mm2} l2`);
      near(c[5] - o[2], f.l1, `${f.mm2} l1`);
      near(c[1] - c[0], f.d2, `${f.mm2} d2`);
      near(s[1] - s[0], f.d1 + 2 * f.s1, `${f.mm2} sleeve Ø`);
    } else {
      const r = RINGS.find(x => x.code === it.code),
        p = box('_plate'),
        c = box('_collar');
      if (!p || !c) {
        bad.push(`${id} ${r.code}: no bodies`);
        continue;
      }
      near(c[1] - c[0], r.D, `${r.type} D`);
      near(c[5] - c[4], r.l, `${r.type} l`);
      near(c[5] - o[2] + r.B / 2, r.L, `${r.type} L`); // from the far end of the ring (centre − B/2) to the end of the collar
      if (K.kind === 'ring') {
        near(p[1] - p[0], r.B, `${r.type} B`);
        near(o[2] - p[4], r.B / 2, `${r.type} far end of the ring`);
      }
    }
  }
  return bad;
}
function main() {
  const chk = process.argv.includes('--check'),
    sc = process.argv.includes('--from-sc');
  let stale = 0;
  const say = m => (console.log(m), stale++);
  for (const m of checkTables()) say(m);
  const write = (p, data) => {
    if (chk) {
      if (!fs.existsSync(p) || fs.readFileSync(p).toString() !== data.toString()) say('устарел: ' + path.relative(ROOT, p));
    } else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, data);
    }
  };
  write(path.join(OUT, 'table.json'), tableJson());
  for (const id of Object.keys(KINDS)) {
    const dir = path.join(OUT, id);
    const ip = path.join(dir, 'items.json');
    if (!fs.existsSync(ip)) {
      say(`${id}: no items.json (run build_lugs.py)`);
      continue;
    }
    const items = JSON.parse(fs.readFileSync(ip, 'utf8'));
    const J = modelJson(id, items);
    if (sc) {
      const colors = {};
      for (const [m, v] of Object.entries(J.materials)) colors[m] = v.col;
      const r = convert(fs.readFileSync(path.join(SC_DIR, id + '.obj'), 'utf8'), colors);
      fs.writeFileSync(path.join(dir, 'model.obj.gz'), zlib.gzipSync(r.obj, { level: 9, mtime: 0 }));
    }
    const gz = path.join(dir, 'model.obj.gz');
    if (!fs.existsSync(gz)) {
      say(`${id}: no model.obj.gz (run --from-sc)`);
      continue;
    }
    const txt = zlib.gunzipSync(fs.readFileSync(gz)).toString();
    for (const m of checkSizes(id, items, txt)) say(m);
    write(path.join(dir, 'model.json'), JSON.stringify(J, null, 2) + '\n');
    write(path.join(dir, 'model.mtl'), mtlOf(J));
  }
  if (chk) {
    if (stale) process.exit(1);
    console.log('gen-lugs: 3 модели актуальны, размеры сходятся с таблицей до ' + TOL + ' мм');
  } else if (stale) process.exit(1);
  else console.log('gen-lugs: готово');
}
if (require.main === module) main();
module.exports = { RINGS, FERRULES, HEX, METAL, PLATE, RING_T, FORK_CUT, KINDS, checkTables };
