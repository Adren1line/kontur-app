// Table of the TECE pack part 2 for tools/tece-w1-gen.js: modules for a washbasin / a bidet, mounting kits and plate, fixings, the TECEone WC, Schell angle valves.
// The points are in the axes of the FILE (mm, after the units, before «axes» and «origin»).
'use strict';
const SRC =
  'official TECE model (SketchUp pack tece-p2), mm, Z up, X along the wall; the face plane of the frame is Y = 0 and the room is at -Y of the file';
const FACE = ['x', '-y', 'z'];
const mats = (tag, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['mat' + i, { tag }]));

exports.table = () => ({
  // ---- TECEprofil module for a washbasin / a bidet: the frame with the studs, the plate and the siphon (the kit 9020033 is inside)
  9310000: () => ({
    section: 'plumbing',
    type: 'wmod',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Застенный модуль TECEprofil для раковины, высота 1120 мм',
    default: true,
    source: SRC + '; the kit part (plate, siphon) is the kit 9020033 in place (its Z is +462 mm of the kit file)',
    units: 'mm',
    axes: FACE,
    skipMats: ['mat1'],
    materials: { ...mats('Модуль TECEprofil для раковины', 7), mat2: { tag: 'Рама TECEprofil' }, mat4: { col: '#2a2d31', tag: 'Сифон (PP)' } },
    parts: [
      { id: 'kit', select: { mat: ['mat0', 'mat4'], box: [-260, 260, -110, 135, 380, 670] } },
      { id: 'studs', select: { mat: ['mat0'], box: [-140, 140, -110, 0, 840, 880] } }
    ],
    meta: { purpose: 'basin', H: 1120, W: 500, kit: '9020033', kitDz: 462, wz: 550 },
    ports: [{ id: 'drain', s: 'k', d: 50, p: [0, 100, 390.7], dir: [0, 0, -1], n: 'выпуск сифона Ø50, вниз' }]
  }),
  9330000: () => ({
    section: 'plumbing',
    type: 'wmod',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Застенный модуль TECEprofil для биде, высота 1120 мм',
    default: false,
    source: SRC,
    units: 'mm',
    axes: FACE,
    skipMats: ['mat1'],
    materials: { ...mats('Модуль TECEprofil для биде', 7), mat2: { tag: 'Рама TECEprofil' }, mat5: { col: '#2a2d31', tag: 'Сифон (PP)' } },
    parts: [],
    meta: { purpose: 'bidet', H: 1120, W: 500, wz: 350 },
    ports: [{ id: 'drain', s: 'k', d: 50, p: [0, 100, -59.3], dir: [0, 0, -1], n: 'выпуск сифона Ø50, вниз' }]
  }),
  // ---- mounting kits and the plate for fittings (the kits are used in the module 9310000 instead of its own kit parts)
  9020033: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Монтажный комплект TECEprofil для раковины',
    default: true,
    source: SRC + '; stands in the module at +462 mm in Z',
    units: 'mm',
    axes: FACE,
    materials: mats('Монтажный комплект для раковины', 4),
    parts: [],
    meta: { kind: 'basinKit', dz: 462, siphon: false },
    ports: [{ id: 'drain', s: 'k', d: 50, p: [0, 100, -71.3], dir: [0, 0, -1], n: 'выпуск сифона Ø50, вниз' }]
  }),
  9020034: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Монтажный комплект TECEprofil со встроенным сифоном для раковины',
    default: false,
    source: SRC + '; stands in the module at +462 mm in Z; the siphon is built into the plate (the outlet goes down at x = 0)',
    units: 'mm',
    axes: FACE,
    materials: mats('Монтажный комплект со встроенным сифоном', 6),
    parts: [],
    meta: { kind: 'basinKit', dz: 462, siphon: true },
    ports: [{ id: 'drain', s: 'k', d: 40, p: [0, 44, -47.2], dir: [0, 0, -1], n: 'выпуск встроенного сифона Ø40, вниз' }]
  }),
  9020041: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Монтажная пластина для фитингов для установки в модуль',
    default: false,
    source: SRC + '; the plate lies in front of the face plane (Y -76.5…-3 of the file), Z 0 is the middle of the plate',
    units: 'mm',
    axes: FACE,
    materials: mats('Монтажная пластина для фитингов', 6),
    parts: [],
    meta: { kind: 'fitPlate', pitch: [-75, 75] },
    ports: []
  }),
  // ---- fixings
  9030011: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Крепление двойное',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; a double clamp (two sockets along X)',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Крепление двойное', 1),
    parts: [],
    meta: { kind: 'clamp', len: 138 },
    ports: []
  }),
  9030013: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Крепление двойное удлинённое',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; a double clamp, long (two sockets along X)',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Крепление двойное удлинённое', 1),
    parts: [],
    meta: { kind: 'clamp', len: 220 },
    ports: []
  }),
  9040001: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Установочный элемент с резьбой М10',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; the threaded insert M10 (the axis is Y)',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Установочный элемент с резьбой М10', 1),
    parts: [],
    meta: { kind: 'insertM10' },
    ports: []
  }),
  9041029: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Кронштейн для унитаза с уменьшенной высотой',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; two brackets 230 mm apart (X -15…245)',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Кронштейн для унитаза', 1),
    parts: [],
    meta: { kind: 'wcBracket', pitch: 230 },
    ports: []
  }),
  9380013: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Телескопическое крепление TECEprofil для ниш',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; telescopic fixing for a niche, 680 mm wide',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Телескопическое крепление для ниш', 2),
    parts: [],
    meta: { kind: 'nicheFix', w: 680 },
    ports: []
  }),
  9380014: () => ({
    section: 'plumbing',
    type: 'wkit',
    brand: 'TECE',
    series: 'TECEprofil',
    name: 'Крепление модуля TECEprofil',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; two feet 398 mm apart with the studs',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Крепление модуля TECEprofil', 3),
    parts: [],
    meta: { kind: 'moduleFix', pitch: 398 },
    ports: []
  }),
  // ---- TECEone
  9700200: () => ({
    section: 'plumbing',
    type: 'wcone',
    brand: 'TECE',
    series: 'TECEone',
    name: 'Унитаз TECEone с гигиеническим душем',
    default: true,
    source: SRC + '; Y 0 is the back of the bowl (the wall side), the studs M12 are at Z 20',
    units: 'mm',
    axes: FACE,
    materials: mats('Унитаз TECEone', 4),
    parts: [],
    meta: { kind: 'bowl', bowlL: 538, bowlW: 397, studZ: 20, rimZ: 50, seat: '9700600', kit: '9880046' },
    ports: [
      { id: 'studL', s: '', d: 12, p: [-96, -135, 20], dir: [0, 0, 1], n: 'шпилька M12 слева' },
      { id: 'studR', s: '', d: 12, p: [96, -135, 20], dir: [0, 0, 1], n: 'шпилька M12 справа' }
    ]
  }),
  9700600: () => ({
    section: 'plumbing',
    type: 'wcone',
    brand: 'TECE',
    series: 'TECEone',
    name: 'TECEone — сиденье для унитаза с крышкой 0°/45°/90°',
    default: false,
    source: SRC + '; the file holds three lid positions in a row (X 0 / 500 / 1000): the third (lid down, 0°) is kept, the origin is moved to it',
    units: 'mm',
    axes: FACE,
    origin: [1000, 0, 0],
    materials: mats('Сиденье TECEone с крышкой', 2),
    parts: [
      { id: 'other', drop: true, select: { box: [-300, 700, -600, 100, -5, 500] } }
    ],
    meta: { kind: 'seat', dz: 50 },
    ports: []
  }),
  9880046: () => ({
    section: 'plumbing',
    type: 'wcone',
    brand: 'TECE',
    series: 'TECEone',
    name: 'TECEone монтажный комплект для установки в застенные модули TECEprofil',
    default: false,
    source: 'official TECE model (SketchUp pack tece-p2), mm, Z up; two plates that carry the bowl on the studs',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats('Монтажный комплект TECEone', 2),
    parts: [],
    meta: { kind: 'bowlKit' },
    ports: []
  }),
  // ---- Schell angle valves: Z is the axis of the inlet (the flange is at Z 0), the outlet goes to +X
  '052170699': () => valve('Угловой вентиль Schell Comfort ½″×½″', '1/2', '1/2', 48.9, 27),
  '049070699': () => valve('Угловой вентиль Schell Comfort ½″×⅜″', '1/2', '3/8', 48.9, 34.5),
  '033000699': () => valve('Угловой вентиль Schell Comfort ½″×¾″ для стиральных и посудомоечных машин', '1/2', '3/4', 40, 27)
});

/** A Schell valve record: the inlet port at the flange (Z 0, direction -Z, into the wall), the outlet at the end of the side branch. */
function valve(name, thrIn, thrOut, zo, xo) {
  return {
    section: 'plumbing',
    type: 'angv',
    brand: 'Schell',
    series: 'Comfort',
    name,
    default: false,
    source: 'official Schell model (SketchUp pack tece-p2), mm, Z up; the flange at Z 0, the side branch to +X',
    units: 'mm',
    axes: ['x', 'y', 'z'],
    materials: mats(name, 1),
    parts: [],
    meta: { fit: 'angv', in: thrIn, out: thrOut },
    ports: [
      { id: 'in', s: '', d: 15, p: [0, 0, 0], dir: [0, 0, -1], thr: thrIn, n: 'вход (от стены / водорозетки)' },
      { id: 'out', s: '', d: 15, p: [xo, 0, zo], dir: [1, 0, 0], thr: thrOut, n: 'выход (к прибору)' }
    ]
  };
}
