// Writes model.json of the radiator hook-up fittings of TECE (models/src/heating/radconn/tece-<art>/): the name comes from NAME.txt
// of the folder (the placeholders of the converter «_» are decoded), the units are inches, the materials are tagged by the name, the
// connection ports are measured on the geometry of each model (the table PORTS below, mm, axes of the file: Z up).
// Usage: node tools/gen-tece-radconn.js [--check]   (--check: model.json files are up to date, nothing is written)
// Adding a fitting of this type: put the folder tece-<art> (model.obj[.gz], model.mtl, NAME.txt) next to the others, add its ports to PORTS
// (docs/MODELS.md, card «Арматура подключения радиатора»), run the script and then node tools/models.js.
'use strict';
const fs = require('fs'),
  path = require('path');
const DIR = path.join(__dirname, '..', 'models', 'src', 'heating', 'radconn');

/** Port: id, point, outward direction (from the body through the opening), nominal Ø, label. Male ports lie at the shoulder of the thread, female ones at the face. */
const pt = (id, p, dir, d, n) => ({ id, s: '', d, p, dir, n });
const Z = [0, 0, 1],
  _Z = [0, 0, -1],
  X = [1, 0, 0],
  _X = [-1, 0, 0],
  _Y = [0, -1, 0],
  Y = [0, 1, 0];
/** Ports of every fitting (see the card of the type in docs/MODELS.md for the meaning of the ids). */
const PORTS = {
  // mounting tubes 16/20 × 15 × 300 «end»: PEX stub (tip) horizontal, Cu Ø15 riser up
  714016: [pt('pex', [0, -94, 0], _Y, 16, 'штуцер PEX Ø16'), pt('cu', [0, 0, 285.7], Z, 15, 'Cu Ø15 (в концовку 8740439)')],
  714020: [pt('pex', [0, -94, 0], _Y, 20, 'штуцер PEX Ø20'), pt('cu', [0, 0, 285.7], Z, 15, 'Cu Ø15 (в концовку 8740439)')],
  // «through» tubes: a tee with two PEX stubs along X, Cu Ø15 riser up
  715016: [
    pt('pexA', [-34.8, -22.1, 0], _X, 16, 'штуцер PEX Ø16, слева'),
    pt('pexB', [34.7, -22.1, 0], X, 16, 'штуцер PEX Ø16, справа'),
    pt('cu', [0, 0, 289], Z, 15, 'Cu Ø15 (в концовку 8740439)')
  ],
  715020: [
    pt('pexA', [-37.1, -22, 0], _X, 20, 'штуцер PEX Ø20, слева'),
    pt('pexB', [36.9, -22, 0], X, 20, 'штуцер PEX Ø20, справа'),
    pt('cu', [0, 0, 289], Z, 15, 'Cu Ø15 (в концовку 8740439)')
  ],
  715222: [
    pt('pexA', [-45, -22.1, 0], _X, 25, 'штуцер PEX Ø25, слева'),
    pt('pexB', [44.8, -22.1, 0], X, 25, 'штуцер PEX Ø25, справа'),
    pt('cu', [0, 0, 289], Z, 15, 'Cu Ø15 (в концовку 8740439)')
  ],
  // bypass: two nipples 50 mm apart pointing down (tips), the loop goes along +X, the bracket plate at X = -18
  714901: [pt('pA', [0, 0, 0], _Z, 16, 'ниппель байпаса, подача'), pt('pB', [0, 50, 0], _Z, 16, 'ниппель байпаса, обратка')],
  714905: [pt('pA', [0, 0, 0], _Z, 16, 'ниппель байпаса, подача'), pt('pB', [0, 50, 0], _Z, 16, 'ниппель байпаса, обратка')],
  // «from the wall» assembly: two bare pipe ends 50 mm apart at X = 0, the insulated pair goes along +X to the wall plate at X = 483
  714907: [pt('eA', [0, 0, 0], _X, 16, 'конец трубы Ø16, подача'), pt('eB', [0, 50, 0], _X, 16, 'конец трубы Ø16, обратка')],
  // copper kits: the union nut (¾″) at X = 0, the run along +X, the branch up (Z)
  730010: [
    pt('eA', [0, 0, 0], _X, 20, 'накидная гайка ¾″, линия A'),
    pt('eB', [0, 50, 0], _X, 20, 'накидная гайка ¾″, линия B'),
    pt('hA', [145, 0, 0], X, 15, 'Cu Ø15, прямой конец A'),
    pt('hB', [145, 50, 0], X, 15, 'Cu Ø15, прямой конец B'),
    pt('vA', [20.5, 0, 99.9], Z, 15, 'Cu Ø15, ответвление A'),
    pt('vB', [20.5, 50, 99.9], Z, 15, 'Cu Ø15, ответвление B')
  ],
  // two copper 90° bends 50 mm apart: the short stub along -Y, the long riser up
  730025: [
    pt('stubA', [0.2, -64.7, 0], _Y, 15, 'Cu Ø15, короткий конец A'),
    pt('stubB', [50.2, -64.7, 0], _Y, 15, 'Cu Ø15, короткий конец B'),
    pt('riserA', [0.2, 0.3, 150], Z, 15, 'Cu Ø15, длинный конец A'),
    pt('riserB', [50.2, 0.3, 150], Z, 15, 'Cu Ø15, длинный конец B')
  ],
  // thermostatic head: the seat plane at Z = 0
  8740430: [pt('seat', [0, 0, 0], _Z, 30, 'M30×1,5')],
  // thermostatic valves: in — female ½″ (face), out — male ½″ (shoulder), head — seat of the head
  8740431: [
    pt('in', [0, 0, 0], _Z, 15, 'вход ВР ½″'),
    pt('out', [0, 0, 81], Z, 15, 'выход НР ½″'),
    pt('head', [19.3, 0, 34.2], X, 30, 'посадка термоголовки M30×1,5')
  ],
  8740432: [
    pt('in', [0, 0, 0], _Z, 15, 'вход ВР ½″'),
    pt('out', [44.2, 0, 26.5], X, 15, 'выход НР ½″'),
    pt('head', [0, 0, 42.1], Z, 30, 'посадка термоголовки M30×1,5')
  ],
  // shut-off (lockshield) valves
  8740433: [pt('in', [0, 0, 0], _Z, 15, 'вход ВР ½″'), pt('out', [0, 0, 54.6], Z, 15, 'выход НР ½″')],
  8740434: [pt('in', [0, 0, 0], _Z, 15, 'вход ВР ½″'), pt('out', [36.9, 0, 22.4], X, 15, 'выход НР ½″')],
  // bottom-connection units ¾″ EK: radiator side up (two outlets 50 mm apart, the front with the knobs at -Y), pipe side down / to +Y
  8740435: [
    pt('rA', [-25, 0, 31], Z, 15, 'к радиатору, A'),
    pt('rB', [25, 0, 31], Z, 15, 'к радиатору, B'),
    pt('pA', [-25, 0, -14], _Z, 20, 'к трубе ¾″ EK, A'),
    pt('pB', [25, 0, -14], _Z, 20, 'к трубе ¾″ EK, B')
  ],
  8740436: [
    pt('rA', [-25, 0, 36], Z, 15, 'к радиатору, A'),
    pt('rB', [25, 0, 36], Z, 15, 'к радиатору, B'),
    pt('pA', [-25, 17.5, 0], Y, 20, 'к трубе ¾″ EK, A'),
    pt('pB', [25, 17.5, 0], Y, 20, 'к трубе ¾″ EK, B')
  ],
  // end piece 15 × ¾″ EK: the union nut at Z = 0, the Cu Ø15 entry at the top
  8740439: [pt('eu', [0, 0, 0], _Z, 20, 'накидная гайка ¾″ EK'), pt('pipe', [0, 0, 23.2], Z, 15, 'вход трубы Cu Ø15')],
  // reducing nipple ½″ × ¾″ EK: ½″ male at the top, ¾″ EK male at the bottom
  8740440: [pt('r', [0, 0, 22.7], Z, 15, 'НР ½″'), pt('eu', [0, 0, 10], _Z, 20, 'НР ¾″ EK')]
};

/** Decodes the name from NAME.txt: «_» of the converter stands for «/» in fractions of an inch, a comma or the quotes. */
function decodeName(txt) {
  let s = txt.replace(/\r?\n/g, ' ').trim().replace(/^\d+\s+/, '');
  s = s
    .replace(/(\d)_(\d)_/g, '$1/$2″')
    .replace(/(\d)_(\d)/g, '$1,$2')
    .replace(/(^|\s)_([^_]+)_/g, '$1«$2»')
    .replace(/_\s*/g, ', ')
    .replace(/\bEk\b/g, 'EK')
    .replace(/венилем/g, 'вентилем')
    .replace(/ПОД Термостат/g, 'под термостат')
    .replace(/, ([А-ЯЁ])([а-яё])/g, (m, a, b) => ', ' + a.toLowerCase() + b);
  return s.replace(/\s+/g, ' ').replace(/ ,/g, ',');
}
/** The record of one model. */
function record(art, dir) {
  const name = decodeName(fs.readFileSync(path.join(dir, 'NAME.txt'), 'utf8'));
  const mats = [...fs.readFileSync(path.join(dir, 'model.mtl'), 'utf8').matchAll(/^newmtl\s+(\S+)/gm)].map(m => m[1]);
  const tag = `TECE ${art}`;
  return {
    id: 'tece-' + art,
    section: 'heating',
    type: 'radconn',
    brand: 'TECE',
    series: 'Подключение радиаторов',
    art,
    name,
    default: false,
    source: 'official TECE model (SketchUp via ImageToStl), inches, Z up; ports measured on the geometry (tools/gen-tece-radconn.js)',
    units: 'in',
    axes: ['x', 'y', 'z'],
    materials: Object.fromEntries(mats.map(m => [m, { tag }])),
    parts: [],
    ports: PORTS[art]
  };
}
/** Entry point. */
function main() {
  const check = process.argv.includes('--check');
  let bad = 0;
  for (const d of fs.readdirSync(DIR).sort()) {
    const art = d.replace(/^tece-/, '');
    if (!PORTS[art]) throw new Error('no ports described for ' + art);
    const out = JSON.stringify(record(art, path.join(DIR, d)), null, 2) + '\n';
    const f = path.join(DIR, d, 'model.json');
    if (check) {
      if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== out) {
        console.log('stale: ' + f);
        bad++;
      }
    } else fs.writeFileSync(f, out);
  }
  if (check && bad) process.exit(1);
  console.log(check ? 'model.json of radconn: up to date' : 'model.json of radconn: written');
}
if (require.main === module) main();
module.exports = { decodeName, PORTS };
