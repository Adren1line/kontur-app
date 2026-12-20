/**
 * blocks/electrical/din-modules
 *
 * Modular devices of an apartment panel on a DIN rail (35 mm), by the shape of real ones:
 * - the common body of a module: a rear block 90 mm high, the terminal shoulders with the clamp screws top and bottom
 *   (one pair per pole), the front «neck» 45 mm high with the controls;
 * - the front by kind: breaker levers (joined on a multi-pole one), the test button of an RCD, plug-in cartridges of a
 *   surge arrester, the display and buttons of a meter / relay / timer, the knob of a dimmer, the window of a
 *   contactor, the socket face of a DIN socket, the vents of a power supply;
 * - bus bars N and PE on insulators, terminal blocks, the distribution block; the comb bus over the breakers of a
 *   row and the cable duct between the rows;
 * - designations for the documents (QF, QD, QFD, FV, PI, KM, KV, KT, …) and a front view for the 2D drawing.
 * - the devices that have a manufacturer model (library section «electrical», type «din», `meta.kinds`): the model
 *   replaces the body, the clamps and the front; until it is loaded a plain block of the module size stands in its place.
 * 3D: local panel coordinates — x across, y depth (the front of the modules at yM, the rail at yM + 70), z up.
 * 2D: millimetres, the module's top-left corner at (X, Y), 90 mm high.
 */
import { plural } from '../../core/geom.js';
import { extrude } from '../../core/mesh.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { lugModelsKey } from './wire-lugs.js';

/** Number of poles (for the levers and the screws). */
export function modPoles(k, w) {
  if (/^mcb1n$|^rcbo$/.test(k)) return 2;
  if (k === 'mcb1') return 1;
  if (k === 'dinsock') return 3; // L, N, PE in 2.5 modules
  if (k === 'meter6') return 2; // single-phase meter: the model has two wire windows on top and two at the bottom
  if (k === 'mcb3') return 3;
  if (/mcb4|uzo4|surge4|cont4/.test(k)) return 4;
  if (/^(main2|mcb2|uzo|uzoA|uzoF|surge)$/.test(k)) return 2;
  return Math.max(1, Math.min(4, w));
}
const BODY = '#f2f2ef',
  SHADE = '#e2e3df',
  DMK = '#2b2f35',
  SCREW = '#9aa1a9';

/** Depth from the front plane of a module to the rail (the rear feet of the body stand on the rail), mm. */
const DIN_D = 70;
/** Height of the place of a module (a row), mm: the stub of a device whose model is not loaded fills it up to this. */
const DIN_STUB_H = 81;
/**
 * The seat of a library model on the rail (`meta.rail`, measured on the geometry by tools/din-rail.js): `z` — the axis of the rail in the
 * item frame (the middle of the groove on the rear of the device), `y` — the plane the flange faces of the rail touch (the floor of the
 * groove). The model stands so that this axis is on the axis of the rail and this plane is on the flange faces (y = yM + DIN_D). A bar model
 * (`axis: 'z'`: its groove is across the bar, the file has the rail along z) keeps its bar on the axis of the row (z = 0). A model without
 * `meta.rail` (the conditional Wi-Fi controller, the PEN bar on posts) stands as it is: z = 0, y = 0.
 * @param {{meta?: object}|null} rec library record
 * @returns {{z: number, y: number}} offsets of the item frame (mm)
 */
function railSeat(rec) {
  const r = (rec && rec.meta && rec.meta.rail) || null;
  return r ? { z: r.axis === 'z' ? 0 : r.z || 0, y: r.y || 0 } : { z: 0, y: 0 };
}
/** The library record of the model that draws a module kind (library `electrical` / `din`, `meta.kinds`), or null. */
function dinModelOf(k) {
  return libModelsOf('electrical', 'din').find(m => ((m.meta || {}).kinds || []).includes(k)) || null;
}
/** Kinds of modules that a library model draws (the same list as `meta.kinds` of the records). */
function dinModelKinds() {
  return libModelsOf('electrical', 'din').flatMap(m => (m.meta || {}).kinds || []);
}
/** Which of the models of the panel are loaded: part of the 3D key of the panel (a loaded model rebuilds the panel). */
export function dinModelsKey() {
  return (
    libModelsOf('electrical', 'din')
      .map(m => (libModel(m.id) ? 1 : 0))
      .join('') + lugModelsKey()
  );
}
/**
 * A device with a library model in 3D: the model is stretched across so that its width is exactly the width of the module
 * place (less a seam of 0.2 mm; a model with `meta.fixed` — the conditional Wi-Fi controller with its antenna along the row — keeps its size and stands at the left of its place), stands with the rear feet on the rail (y = yM + DIN_D) and the front towards −y, the axis of the
 * rail at the middle of the height. Until the model is loaded a plain block stands in its place. Returns false for a kind without model.
 */
function modelModule3D(mb, k, x0, w, zr, yM, name) {
  const rec = dinModelOf(k);
  if (!rec) return false;
  const m = libModel(rec.id);
  mb.tag('Модуль: ' + (name || k));
  const fixed = !!rec.meta.fixed;
  if (!m) {
    if (fixed)
      mb.box(
        x0 + 0.1,
        yM + DIN_D - rec.meta.bd,
        zr - rec.meta.bh / 2,
        x0 + 0.1 + rec.meta.bw,
        yM + DIN_D,
        zr + rec.meta.bh / 2,
        BODY
      );
    else mb.box(x0 + 0.1, yM, zr - DIN_STUB_H / 2, x0 + w - 0.1, yM + DIN_D, zr + DIN_STUB_H / 2, BODY);
    return true;
  }
  const kx = fixed ? 1 : (w - 0.2) / rec.meta.w;
  const sd = railSeat(rec);
  libModelPut(mb, m, ['body'], (x, y, z) => [x0 + 0.1 + x * kx, yM + DIN_D + y - sd.y, zr + z - sd.z]);
  return true;
}

/**
 * The wire windows of a module whose library model is loaded, in the coordinates of the panel 3D (x across, y depth, z up):
 * [{ t, b }] per pole, left to right, t — the top window, b — the bottom one, each { x, y, z (on the face of the body), dz (the
 * direction the wire goes into the body: −1 for the top window, +1 for the bottom), depth (of the pit in the model, mm), sx, sy
 * (the window box across x, along y; sx is stretched with the model) }. null while the model is not loaded or has no windows:
 * the programme then keeps the clamp points of its own drawing. The ports are measured on the model (tools/din-terminals.js).
 */
export function dinTerminals(k, x0, w, zr, yM) {
  const rec = dinModelOf(k);
  if (!rec || !libModelReady(rec.id)) return null;
  const P = (rec.ports || []).filter(p => p.s === 'terminal' && p.size);
  if (!P.length) return null;
  const kx = rec.meta.fixed ? 1 : (w - 0.2) / rec.meta.w;
  const out = [];
  const sd = railSeat(rec);
  for (const p of P) {
    const at = (out[p.pole] = out[p.pole] || {});
    at[p.id[0]] = {
      x: x0 + 0.1 + p.p[0] * kx,
      y: yM + DIN_D + p.p[1] - sd.y,
      z: zr + p.p[2] - sd.z,
      dz: p.dir[2] < 0 ? -1 : 1,
      depth: p.depth,
      sx: p.size[0] * kx,
      sy: p.size[1]
    };
  }
  return out;
}

/** Records of the bus bar models of a kind (`nbus` / `pebus`: library `electrical` / `din`, `meta.bus`), by the number of screws. */
function busModels(k) {
  return libModelsOf('electrical', 'din')
    .filter(r => (r.meta || {}).bus && (r.meta.kinds || []).includes(k))
    .sort((a, b) => a.meta.bus.n - b.meta.bus.n || a.id.localeCompare(b.id));
}
const BUS_BRK = /^(mcb1|mcb1n|mcb2|mcb3|mcb4|rcbo)$/;
/**
 * The number of screws a bus bar of the kind has to have in a panel (the wires of the automatic scheme): PE — the input and a line per
 * group breaker; N — the N of every RCD (one when there is no RCD) and a line per single-pole group breaker.
 */
function busNeed(mods, k) {
  const grp = mods.filter(m => BUS_BRK.test(m.k) && (m.g || []).length);
  if (k === 'pebus') return 1 + grp.length;
  const rcd = mods.filter(m => /^uzo/.test(m.k) && m.k !== 'uzoF').length;
  return (rcd || 1) + grp.filter(m => modPoles(m.k, 1) === 1).length;
}
/** The model of a bus bar for the panel: the smallest of the kind with enough screws (the largest when none has), null without models. */
export function busPick(k, mods) {
  const L = busModels(k);
  if (!L.length) return null;
  const cnt = Math.max(1, mods.filter(m => m.k === k).length);
  const need = Math.ceil(busNeed(mods, k) / cnt);
  return L.find(r => r.meta.bus.n >= need) || L[L.length - 1];
}
/** Colour of the insulator of a bus bar by its role (marking: N blue, PE yellow-green); the same colours as in the drawing (`moduleSvg`). */
const BUS_COL = { nbus: '#2f6fd6', pebus: '#b9c22e' };
/**
 * True for a bar model that stands upright across the rail: the groove of its insulator is across the bar (`meta.rail.axis === 'z'`: ШНИ,
 * TDM), so the bar stands perpendicular to the horizontal rail and the rail passes through the groove. A bar without the groove (PEN on
 * posts) lies along the row.
 * @param {{meta?: object}|null} rec library record of a bar
 * @returns {boolean}
 */
function busVertical(rec) {
  const r = rec && rec.meta && rec.meta.rail;
  return !!(r && r.axis === 'z');
}
/**
 * Width of the place of a bus bar model, modules of 17.5 mm: the model keeps its size and stands inside its place (less the seam of 0.2 mm).
 * An upright bar takes the width of its insulator along the rail (`meta.bh`), a bar along the row — its length (`meta.w`).
 */
export function busModules(rec) {
  return Math.max(1, Math.ceil(((busVertical(rec) ? rec.meta.bh : rec.meta.w) + 0.2) / 17.5));
}
/**
 * How far an upright bar reaches above and below the axis of the rail, mm: the groove of the insulator is on the axis, the screws run from
 * the top end (screw 1) down. null for a bar along the row.
 * @param {{meta?: object}|null} rec library record of a bar
 * @returns {{up: number, down: number}|null}
 */
export function busReach(rec) {
  return busVertical(rec) ? { up: rec.meta.rail.x, down: rec.meta.w - rec.meta.rail.x } : null;
}
/**
 * The screws of a bus bar model in the coordinates of the panel 3D (x across, y depth from the front plane of the modules, z up from
 * the axis of the rail): [{ x, y (the face the ring lug lies on), z, dx (to the next screw, mm along the bar) }], left to right (an upright bar —
 * from the top down).
 */
export function busScrews(rec, x0, zr, yM) {
  const P = (rec.ports || []).filter(p => p.s === 'screw');
  const sd = railSeat(rec);
  const up = busVertical(rec);
  const xc = x0 + 0.1 + (busModules(rec) * 17.5 - 0.2) / 2;
  return P.map((p, i) => ({
    x: up ? xc + p.p[2] : x0 + 0.1 + p.p[0],
    y: yM + DIN_D + p.p[1] - sd.y,
    z: up ? zr + rec.meta.rail.x - p.p[0] : zr + p.p[2] - sd.z,
    dx: i + 1 < P.length ? Math.abs(P[i + 1].p[0] - p.p[0]) : 0
  }));
}
/**
 * A bus bar N / PE from the library model (the model of `busPick`): at its true size; the rail seat at y = yM + 70. A bar with the groove
 * across it (ШНИ, TDM: `busVertical`) stands upright across the rail: the groove of its insulator on the axis of the rail, the insulator in
 * the middle of its place, the screws from the top end down. A bar along the row (PEN) has the left edge at the left of the place; a model
 * with `meta.posts` (PEN: the file has no insulators) gets two posts under the bar. The insulator (part `ins`, and the posts) is coloured by
 * the role of the bar (`BUS_COL`: N blue, PE yellow-green), the bar and the screws keep the colour of the model. Until the model is loaded
 * a plain block of its size stands in its place.
 */
function busModel3D(mb, k, rec, x0, zr, yM) {
  mb.tag(k === 'nbus' ? 'Шина N' : 'Шина PE');
  if (!rec) {
    mb.box(x0 + 0.1, yM + 25, zr - 6, x0 + 69.9, yM + DIN_D, zr + 6, BODY);
    return;
  }
  const m = libModel(rec.id);
  const M = rec.meta;
  const up = busVertical(rec);
  const xc = x0 + 0.1 + (busModules(rec) * 17.5 - 0.2) / 2;
  if (M.posts)
    for (const px of M.posts)
      mb.box(x0 + 0.1 + px - 3, yM + DIN_D - M.stand, zr - 4, x0 + 0.1 + px + 3, yM + DIN_D, zr + 4, BUS_COL[k]);
  if (!m) {
    if (up)
      mb.box(xc - M.bh / 2, yM + DIN_D - M.bd, zr - M.rail.x, xc + M.bh / 2, yM + DIN_D, zr + M.w - M.rail.x, BODY);
    else mb.box(x0 + 0.1, yM + DIN_D - M.bd, zr - M.bh / 2, x0 + 0.1 + M.w, yM + DIN_D, zr + M.bh / 2, BODY);
  } else {
    const sd = railSeat(rec);
    const map = up
      ? (x, y, z) => [xc + z, yM + DIN_D + y - sd.y, zr + M.rail.x - x]
      : (x, y, z) => [x0 + 0.1 + x, yM + DIN_D + y - sd.y, zr + z - sd.z];
    libModelPut(mb, m, ['body'], map);
    if (m.parts.ins) libModelPut(mb, m, ['ins'], map, false, BUS_COL[k]);
  }
}

/**
 * The tail of the specification name of a module that has a library model with an article of the maker: ', IEK ШНИ-6х9-12-Д-С (12 винтов)'
 * (a bus bar — the model chosen for the panel; the cross module). Empty when there is no model or its article is not known.
 */
export function modelSpecTail(k, mods) {
  const rec = k === 'nbus' || k === 'pebus' ? busPick(k, mods) : k === 'cross' ? dinModelOf(k) : null;
  if (!rec || !rec.art || rec.art === 'уточнить') return '';
  const brand = rec.brand && rec.brand !== 'уточнить' ? rec.brand + ' ' : '';
  return `, ${brand}${rec.art}${rec.meta.bus ? ` (${rec.meta.bus.n} ${plural(rec.meta.bus.n, 'винт', 'винта', 'винтов')})` : ''}`;
}
/** A module in 3D: the body, the screws, the front by kind. hc — the colour of the lever / the accent; rec — the library record of a bus bar (busPick). */
export function module3D(mb, k, x0, w, zr, yM, hc, name, rec) {
  const x1 = x0 + w,
    xm = (x0 + x1) / 2;
  const poles = modPoles(k, Math.round(w / 17.5));
  const pw = w / poles;
  mb.smooth(true);
  if (k === 'nbus' || k === 'pebus') {
    busModel3D(mb, k, rec, x0, zr, yM);
    mb.smooth(false);
    return;
  }
  if (modelModule3D(mb, k, x0, w, zr, yM, name)) return;
  mb.tag('Модуль: ' + (name || k));
  // body: the side profile of a modular device (rear block, the terminal shoulders, the sloped front neck)
  // extruded across its width; the joints between modules stay as thin seams
  const map = (s_, d, z) => [s_, yM + d, zr + z];
  if (k === 'term') {
    const tp = [
      [45, -30],
      [45, 30],
      [12, 30],
      [9, 27],
      [9, -27],
      [12, -30]
    ];
    for (let i = 0; i < 3; i++)
      extrude(mb, map, tp, x0 + 0.4 + i * 5.8, x0 + 5.4 + i * 5.8, i === 2 ? '#b9c22e' : '#aeb3b8');
    mb.lod('n');
    for (let i = 0; i < 3; i++)
      for (const zz of [zr + 20, zr - 20])
        mb.sweep(
          [
            [x0 + 2.9 + i * 5.8, yM + 8.9, zz],
            [x0 + 2.9 + i * 5.8, yM + 9.8, zz]
          ],
          2,
          SCREW,
          10
        );
    mb.lod('');
    mb.smooth(false);
    return;
  }
  const prof = [
    [70, -45],
    [70, 45],
    [27, 45],
    [25, 43.5],
    [24.5, 37],
    [14, 37],
    [12.5, 35.5],
    [12, 26],
    [3, 23],
    [0, 21],
    [0, -21],
    [3, -23],
    [12, -26],
    [12.5, -35.5],
    [14, -37],
    [24.5, -37],
    [25, -43.5],
    [27, -45]
  ];
  extrude(mb, map, prof, x0 + 0.35, x1 - 0.35, BODY);
  mb.lod('n');
  // the clamps of every pole: the screw in its well on the shoulder, the hole for the wire on top / bottom
  for (let i = 0; i < poles; i++) {
    const xc = x0 + pw * (i + 0.5);
    for (const sg of [1, -1]) {
      const zz = zr + sg * 30.5;
      mb.sweep(
        [
          [xc, yM + 11.9, zz],
          [xc, yM + 12.8, zz]
        ],
        [3.7, 3.1],
        '#c9cdd1',
        14
      );
      mb.sweep(
        [
          [xc, yM + 12.8, zz],
          [xc, yM + 13.6, zz]
        ],
        2.8,
        SCREW,
        14
      );
      mb.obox([xc - 2.1, yM + 12.75, zz], [xc + 2.1, yM + 12.75, zz], 0.55, 0.5, DMK);
      mb.obox([xc, yM + 12.75, zz - 2.1], [xc, yM + 12.75, zz + 2.1], 0.55, 0.5, DMK);
      mb.box(
        xc - 3.6,
        yM + 15.5,
        zr + sg * 37 - (sg > 0 ? 0.3 : -0.1),
        xc + 3.6,
        yM + 22.5,
        zr + sg * 37 + (sg > 0 ? 0.1 : 0.3),
        '#3a3f45'
      );
    }
    // the seam between the poles of a multi-pole device
    if (i > 0) mb.box(x0 + pw * i - 0.25, yM - 0.05, zr - 21, x0 + pw * i + 0.25, yM + 0.2, zr + 21, '#c3c7cb');
  }
  // the label window with the printed rating and the brand line
  if (k !== 'blank') {
    mb.rbox(x0 + 2, yM - 0.35, zr + 12.5, x1 - 2, yM + 0.4, zr + 19.5, 1, '#e9eae6', 1);
    mb.box(
      xm - Math.min(5, w / 2 - 3),
      yM - 0.45,
      zr + 15.4,
      xm + Math.min(5, w / 2 - 3),
      yM - 0.35,
      zr + 17.2,
      '#33373d'
    );
    mb.box(x0 + 2.5, yM - 0.25, zr - 21, x1 - 2.5, yM - 0.15, zr - 20.2, '#8b939d');
  }
  mb.lod('');
  const lever = (xc, wl, col) => {
    mb.rbox(xc - wl / 2 - 1.2, yM - 0.6, zr - 11, xc + wl / 2 + 1.2, yM + 1, zr + 10, 1, '#d5d7d3', 1);
    mb.rbox(xc - wl / 2, yM - 9, zr + 1, xc + wl / 2, yM + 1, zr + 9, 1.5, col, 2);
  };
  if (k === 'mcb3') {
    // levers of all poles joined into one handle (the other breakers and the RCBO are drawn by their models)
    const wl = Math.max(5, Math.min(10, w - 4));
    if (poles > 1 && w > 20) {
      mb.rbox(x0 + 3, yM - 0.6, zr - 11, x1 - 3, yM + 1, zr + 10, 1, '#d5d7d3', 1);
      mb.rbox(x0 + 4, yM - 9, zr + 1, x1 - 4, yM + 1, zr + 9, 1.5, hc, 2);
    } else lever(xm, wl, hc);
    mb.lod('n');
    mb.rbox(x0 + 2, yM - 0.5, zr - 20, x0 + 7, yM + 0.5, zr - 15, 1, '#e44b3c', 1); // on/off indicator
    mb.lod('');
  } else if (k === 'uzo4') {
    // the 2-pole RCDs (uzo, uzoA, uzoF) are drawn by their model; this is the 4-pole one
    if (w > 20) {
      mb.rbox(x0 + 3, yM - 0.6, zr - 11, x1 - 3, yM + 1, zr + 10, 1, '#d5d7d3', 1);
      mb.rbox(x0 + 4, yM - 9, zr + 1, x1 - 4, yM + 1, zr + 9, 1.5, hc, 2);
    } else lever(xm, 8, hc);
    mb.tag('Кнопка «Тест»');
    mb.sweep(
      [
        [x1 - 6, yM, zr - 17],
        [x1 - 6, yM - 3, zr - 17]
      ],
      3.2,
      '#f2d15e',
      12
    );
  } else if (/^surge/.test(k)) {
    mb.tag('Сменные вставки УЗИП');
    for (let i = 0; i < poles; i++) {
      const a = x0 + pw * i + 0.8,
        b = x0 + pw * (i + 1) - 0.8;
      mb.rbox(a, yM - 6, zr - 21, b, yM + 2, zr + 21, 1.5, '#d84a3a', 2);
      mb.lod('n');
      mb.rbox((a + b) / 2 - 3, yM - 6.4, zr + 10, (a + b) / 2 + 3, yM - 5.8, zr + 15, 0.8, '#3fbf6a', 1);
      mb.lod('');
    }
  } else if (/^meter/.test(k)) {
    mb.tag('Дисплей счётчика');
    mb.rbox(x0 + 4, yM - 0.8, zr - 2, x1 - 4, yM + 0.4, zr + 12, 1, '#3b4a3f', 1);
    mb.lod('n');
    mb.rbox(x0 + 6, yM - 1, zr, x1 - 6, yM - 0.6, zr + 10, 0.5, '#a9c3a0', 1);
    for (let i = 0; i < 3; i++)
      mb.sweep(
        [
          [x0 + 8 + i * 8, yM, zr - 12],
          [x0 + 8 + i * 8, yM - 1.6, zr - 12]
        ],
        2.4,
        DMK,
        10
      );
    mb.sweep(
      [
        [x1 - 8, yM, zr - 12],
        [x1 - 8, yM - 1, zr - 12]
      ],
      1.4,
      '#e44b3c',
      8
    );
    mb.lod('');
  } else if (k === 'relay' || k === 'vrel' || k === 'timer' || k === 'smart' || k === 'gw' || k === 'rgb') {
    mb.tag('Дисплей и кнопки');
    const scr = k === 'smart' || k === 'gw' ? '#2d5fa8' : k === 'timer' ? '#5b7fa0' : '#2b2f35';
    mb.rbox(x0 + 3, yM - 0.8, zr - 1, x1 - 3, yM + 0.4, zr + 11, 1, scr, 1);
    mb.lod('n');
    if (k === 'relay' || k === 'vrel') mb.rbox(x0 + 5, yM - 1, zr + 2, x1 - 5, yM - 0.6, zr + 8, 0.5, '#e44b3c', 1);
    const nb = Math.max(2, Math.min(4, Math.round(w / 9)));
    for (let i = 0; i < nb; i++) {
      const xc = x0 + ((i + 0.5) * w) / nb;
      mb.sweep(
        [
          [xc, yM, zr - 13],
          [xc, yM - 2, zr - 13]
        ],
        2.4,
        k === 'rgb' ? '#3fbf6a' : DMK,
        10
      );
    }
    mb.lod('');
  } else if (k === 'cont' || k === 'cont4') {
    mb.tag('Окно контактора');
    mb.rbox(x0 + 2.5, yM - 1, zr - 15, x1 - 2.5, yM + 0.4, zr + 11, 1.5, '#a8b6c4', 1, 0.75);
    mb.lod('n');
    mb.rbox(xm - 3, yM - 3, zr - 12, xm + 3, yM, zr - 4, 1, DMK, 1);
    mb.lod('');
  } else if (k === 'dim') {
    mb.tag('Ручка диммера');
    mb.sweep(
      [
        [xm, yM, zr + 2],
        [xm, yM - 6, zr + 2],
        [xm, yM - 7, zr + 2]
      ],
      [8, 7.5, 6.5],
      DMK,
      20
    );
  } else if (k === 'dinsock') {
    mb.tag('Розетка на DIN');
    mb.sweep(
      [
        [xm, yM - 0.5, zr],
        [xm, yM + 6, zr]
      ],
      16,
      '#dfe1dd',
      24
    );
    mb.lod('n');
    for (const s of [-1, 1])
      mb.sweep(
        [
          [xm + s * 9.5, yM + 5.9, zr],
          [xm + s * 9.5, yM + 8, zr]
        ],
        2.4,
        DMK,
        10
      );
    mb.lod('');
  } else if (/^psu/.test(k)) {
    mb.tag('Блок питания: решётка, светодиод');
    mb.lod('n');
    for (let z = zr - 14; z <= zr + 8; z += 4) mb.rbox(x0 + 3, yM - 0.4, z, x1 - 3, yM + 0.3, z + 2, 0.6, '#b9bec4', 1);
    mb.sweep(
      [
        [x1 - 5, yM, zr + 16],
        [x1 - 5, yM - 1, zr + 16]
      ],
      1.4,
      '#3fbf6a',
      8
    );
    mb.lod('');
  } else if (k === 'blank') {
    mb.tag('Заглушка');
  }
  mb.smooth(false);
}
/** Library record of the comb bus (library `electrical` / `din`, `meta.kinds` has `comb`) or null. */
function combModelOf() {
  return dinModelOf('comb');
}
/**
 * A comb bus over a run of breakers of a row, from the library model: the run xa…xb has n = round((xb − xa) / 17.5) poles; the model
 * (a comb of 12 poles at a pitch of 18 mm) is cut into the head, one period and the tail (parts `head`, `mid`, `tail`), so that the bar is
 * built as head + periods + tail and a tooth `tooth` stands in every pole (the owner: the bar may be cut or extended). The model is
 * squeezed along the row from 18 to 17.5 mm per pole; the teeth keep their size. The teeth stand over the top terminal windows of
 * the breaker of the run (kind — the kind of its first module: the window gives the depth y and the face z; without a loaded model of
 * the breaker — the common values 45.9 and 38.5 mm); the bar lies on the face. Until the model is loaded a plain bar stands in its place.
 */
export function comb3D(mb, xa, xb, zr, yM, kind) {
  const rec = combModelOf();
  const n = Math.max(2, Math.round((xb - xa) / 17.5));
  const win = kind ? dinTerminals(kind, xa, 17.5, zr, yM) : null;
  const wy = win && win[0] ? win[0].t.y : yM + DIN_D - 24.1,
    wz = win && win[0] ? win[0].t.z : zr + 38.5;
  const m = rec ? libModel(rec.id) : null;
  if (!m) {
    mb.tag('Шина-гребёнка (по габариту)');
    mb.box(xa + 1, wy - 7.1, wz, xb - 1, wy + 7.1, wz + 4.3, '#f2f2ef');
    return;
  }
  const kx = 17.5 / 18;
  const at = (X, i, x1) => xa + 17.5 * i + (X - x1) * kx;
  const put = (id, map) => libModelPut(mb, m, [id], map);
  put('head', (x, y, z) => [at(x, 0, 0), wy + y, wz + 0.4 + z]);
  for (let i = 1; i < n - 1; i++) put('mid', (x, y, z) => [at(x, i, 90), wy + y, wz + 0.4 + z]);
  put('tail', (x, y, z) => [at(x, n - 1, 198), wy + y, wz + 0.4 + z]);
  for (let i = 0; i < n; i++) put('tooth', (x, y, z) => [xa + 17.5 * (i + 0.5) + (x - 207), wy + y, wz + 0.4 + z]);
}
/** The cable duct between rows: the channel with fingers (on the back plate). */
export function duct3D(mb, xa, xb, zc, yB) {
  mb.tag('Кабель-канал перфорированный');
  mb.box(xa, yB - 42, zc - 14, xb, yB - 1, zc - 12.8, '#c9cdd1');
  mb.box(xa, yB - 42, zc + 12.8, xb, yB - 1, zc + 14, '#c9cdd1');
  mb.box(xa, yB - 2, zc - 14, xb, yB - 1, zc + 14, '#c9cdd1');
  mb.lod('n');
  for (let x = xa + 4; x < xb - 4; x += 8) {
    mb.box(x, yB - 42, zc - 14, x + 4.5, yB - 2, zc - 12, '#d5d8dc');
    mb.box(x, yB - 42, zc + 12, x + 4.5, yB - 2, zc + 14, '#d5d8dc');
  }
  mb.box(xa, yB - 44, zc - 14.5, xb, yB - 42, zc + 14.5, '#d5d8dc');
  mb.lod('');
}
const esc_ = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/**
 * Front view of a module for the drawing (mm): body, shoulders, screws, the front by kind, the rating, the code. rec — the library record
 * of a bus bar (`busPick`): an upright bar (`busVertical`) is drawn standing across the rail, with the screws of the model.
 */
export function moduleSvg(m, k, X, Y, w, hc, on, des, rec) {
  const poles = modPoles(k, Math.round(w / 17.5)),
    pw = w / poles,
    xm = X + w / 2;
  if (k === 'nbus' || k === 'pebus') {
    const col = BUS_COL[k];
    if (busVertical(rec)) {
      const rc = busReach(rec),
        st = on ? '#5b8def' : '#5d656f';
      // (strings, not a template: every number is the model's, the colours are constants)
      let v =
        '<rect x="' +
        Number(xm - rec.meta.bh / 2) +
        '" y="' +
        Number(Y + 45 - rc.up) +
        '" width="' +
        Number(rec.meta.bh) +
        '" height="' +
        Number(rec.meta.w) +
        '" rx="2" fill="' +
        col +
        '" stroke="' +
        st +
        '" stroke-width="' +
        (on ? 2 : 0.6) +
        '"/>';
      for (const q of busScrews(rec, X, 0, 0))
        v +=
          '<circle cx="' +
          Number(q.x) +
          '" cy="' +
          Number(Y + 45 - q.z) +
          '" r="2.3" fill="#c9ced3" stroke="#5d656f" stroke-width="0.4"/>';
      return (
        v +
        `<text x="${Number(xm)}" y="${Number(Y + 45 - rc.up - 3)}" font-size="7" fill="#2b2f35" text-anchor="middle">${k === 'nbus' ? 'N' : 'PE'}</text>`
      );
    }
    let s = `<rect x="${X + 1}" y="${Y + 36}" width="${w - 2}" height="18" rx="3" fill="${col}" stroke="${on ? '#5b8def' : '#5d656f'}" stroke-width="${on ? 2 : 0.6}"/>`;
    for (let x = X + 5; x < X + w - 2; x += 7)
      s += `<circle cx="${x}" cy="${Y + 45}" r="2.3" fill="#c9ced3" stroke="#5d656f" stroke-width="0.4"/>`;
    return (
      s +
      `<text x="${xm}" y="${Y + 30}" font-size="7" fill="#2b2f35" text-anchor="middle">${k === 'nbus' ? 'N' : 'PE'}</text>`
    );
  }
  let s = `<rect x="${X + 0.4}" y="${Y}" width="${w - 0.8}" height="90" rx="2.5" fill="${k === 'blank' ? '#d8dbdf' : '#f7f7f5'}" stroke="${on ? '#3b78e7' : '#8b939d'}" stroke-width="${on ? 2 : 0.7}"/>`;
  s += `<line x1="${X + 0.6}" y1="${Y + 22.5}" x2="${X + w - 0.6}" y2="${Y + 22.5}" stroke="#c3c8ce" stroke-width="0.6"/><line x1="${X + 0.6}" y1="${Y + 67.5}" x2="${X + w - 0.6}" y2="${Y + 67.5}" stroke="#c3c8ce" stroke-width="0.6"/>`;
  if (k !== 'blank')
    for (let i = 0; i < poles; i++) {
      const xc = X + pw * (i + 0.5);
      for (const yy of [Y + 10, Y + 80])
        s += `<circle cx="${xc}" cy="${yy}" r="3.2" fill="#dfe2e5" stroke="#8b939d" stroke-width="0.5"/><line x1="${xc - 2}" y1="${yy}" x2="${xc + 2}" y2="${yy}" stroke="#5d656f" stroke-width="0.7"/>`;
    }
  const lev = (x0, x1) =>
    `<rect x="${x0}" y="${Y + 34}" width="${x1 - x0}" height="21" rx="2" fill="#dadcd8"/><rect x="${x0 + 1}" y="${Y + 34}" width="${x1 - x0 - 2}" height="9" rx="1.5" fill="${hc}"/>`;
  if (/^(mcb|main2)/.test(k) || k === 'rcbo' || /^uzo/.test(k)) {
    s += poles > 1 && w > 20 ? lev(X + 3, X + w - 3) : lev(xm - 5, xm + 5);
    if (/^uzo/.test(k) || k === 'rcbo')
      s += `<circle cx="${X + w - 6}" cy="${Y + 61}" r="2.8" fill="#f2d15e" stroke="#8b939d" stroke-width="0.4"/><text x="${X + w - 6}" y="${Y + 62.3}" font-size="3.4" text-anchor="middle" fill="#2b2f35">T</text>`;
  } else if (/^surge/.test(k)) {
    for (let i = 0; i < poles; i++)
      s += `<rect x="${X + pw * i + 1}" y="${Y + 24}" width="${pw - 2}" height="42" rx="2" fill="#d84a3a"/><rect x="${X + pw * (i + 0.5) - 3}" y="${Y + 29}" width="6" height="4" fill="#3fbf6a"/>`;
  } else if (/^meter/.test(k)) {
    s += `<rect x="${X + 4}" y="${Y + 34}" width="${w - 8}" height="14" rx="1" fill="#3b4a3f"/><text x="${xm}" y="${Y + 44}" font-size="7" fill="#c8e0c0" text-anchor="middle" font-family="monospace">00123.7</text>`;
  } else if (/relay|vrel|timer|smart|gw|rgb/.test(k)) {
    const scr = k === 'smart' || k === 'gw' ? '#2d5fa8' : k === 'timer' ? '#5b7fa0' : '#2b2f35';
    s += `<rect x="${X + 3}" y="${Y + 34}" width="${w - 6}" height="12" rx="1" fill="${scr}"/>`;
    if (k === 'relay' || k === 'vrel')
      s += `<text x="${xm}" y="${Y + 43}" font-size="7" fill="#ff6b5b" text-anchor="middle" font-family="monospace">230</text>`;
    const nb = Math.max(2, Math.min(4, Math.round(w / 9)));
    for (let i = 0; i < nb; i++)
      s += `<circle cx="${X + ((i + 0.5) * w) / nb}" cy="${Y + 58}" r="2.4" fill="${k === 'rgb' ? '#3fbf6a' : '#2b2f35'}"/>`;
  } else if (/cont/.test(k))
    s += `<rect x="${X + 2.5}" y="${Y + 30}" width="${w - 5}" height="26" rx="2" fill="#a8b6c4"/><rect x="${xm - 3}" y="${Y + 48}" width="6" height="7" fill="#2b2f35"/>`;
  else if (k === 'dim')
    s += `<circle cx="${xm}" cy="${Y + 43}" r="8" fill="#2b2f35"/><line x1="${xm}" y1="${Y + 36}" x2="${xm}" y2="${Y + 40}" stroke="#f7f7f5" stroke-width="1"/>`;
  else if (k === 'imp' || k === 'irel') s += lev(xm - 3.5, xm + 3.5);
  else if (k === 'dinsock')
    s += `<circle cx="${xm}" cy="${Y + 45}" r="15" fill="#e4e6e2" stroke="#8b939d" stroke-width="0.6"/><circle cx="${xm - 9.5}" cy="${Y + 45}" r="2.2" fill="#2b2f35"/><circle cx="${xm + 9.5}" cy="${Y + 45}" r="2.2" fill="#2b2f35"/>`;
  else if (k === 'ind')
    ['#3fbf6a', '#f2d15e', '#e44b3c'].forEach(
      (c, i) => (s += `<circle cx="${xm}" cy="${Y + 35 + i * 9}" r="2.6" fill="${c}"/>`)
    );
  else if (/^psu/.test(k)) {
    for (let y = Y + 30; y < Y + 56; y += 4)
      s += `<rect x="${X + 3}" y="${y}" width="${w - 6}" height="1.6" fill="#b9bec4"/>`;
    s += `<circle cx="${X + w - 5}" cy="${Y + 26}" r="1.6" fill="#3fbf6a"/>`;
  } else if (k === 'cross')
    ['#7a4a24', '#1e1f22', '#8c9095', '#2f6fd6'].forEach(
      (c, i) => (s += `<rect x="${X + 2}" y="${Y + 28 + i * 9}" width="${w - 4}" height="5" rx="1" fill="${c}"/>`)
    );
  else if (k === 'term')
    for (let i = 0; i < 3; i++)
      s += `<rect x="${X + 0.6 + i * 5.8}" y="${Y + 4}" width="5" height="82" rx="1" fill="${i === 2 ? '#b9c22e' : '#aeb3b8'}"/>`;
  // the rating on the label window and the designation above the module
  const r = String(m.r || '').split(' ')[0];
  if (r && k !== 'term')
    s += `<text x="${xm}" y="${Y + 30.5}" font-size="${w < 20 ? 6 : 7}" font-weight="600" fill="#1f2328" text-anchor="middle">${esc_(r)}</text>`;
  if (des)
    s += `<text x="${xm}" y="${Y - 3}" font-size="7" font-weight="600" fill="#1f2328" text-anchor="middle">${esc_(des)}</text>`;
  return s;
}
