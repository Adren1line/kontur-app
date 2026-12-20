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
import { safeCol } from '../../core/doc-sanitize.js';
import { plural } from '../../core/geom.js';
import { extrude } from '../../core/mesh.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { esc } from '../uikit/index.js';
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
/** Kinds of modules whose run gets the three-phase comb (3P) when the row is left on «авто». */
const COMB3_K = /^(mcb3|mcb4)$/;
/**
 * Phases of the comb bus over a run of breakers: the choice of the row (`S.x.panel.comb[row]`: '1p' / '3p'), else «авто» —
 * 3 when the run has a three-pole breaker (mcb3, mcb4), 1 otherwise.
 * @param {string[]} ks kinds of the modules of the run
 * @param {string} [choice] the choice of the row: '1p', '3p' or nothing (авто)
 * @returns {1|3}
 */
export function combPhases(ks, choice) {
  if (choice === '1p') return 1;
  if (choice === '3p') return 3;
  return ks.some(k => COMB3_K.test(k)) ? 3 : 1;
}
/**
 * The 3P comb bus (PIN, a pitch of 17.8 mm) over xa…xb: the record of the library `meta.kinds` ['comb3'] (comb-3p-bus, built in
 * SolidCraft, tools/sc-comb3p.py) — the housing with the three phase plates cut into the head, one period and the tail (parts
 * `head`, `mid`, `tail`, bands of `meta.comb`), and the teeth `tooth1`…`tooth3` of the phases L1, L2, L3: pole i gets the tooth of
 * the phase (i mod 3) + 1. Along the row the housing is squeezed from 17.8 to 17.5 mm per pole, the teeth keep their size; the pins
 * (y = 0 of the model) stand in the windows wy, the open face of the housing at wz + 0.4, the housing in front of the pins (−y, to the
 * face of the breaker: behind the window the body of a breaker is higher). Until the model is loaded — a plain white bar of the size
 * of the housing (15.5 × 13.5 mm).
 * @returns {number} the number of poles
 */
function comb3pD(mb, xa, n, wy, wz, skip = []) {
  const rec = dinModelOf('comb3');
  const m = rec ? libModel(rec.id) : null;
  if (!m) {
    mb.tag('Шина-гребёнка 3P (по габариту)');
    mb.box(xa + 1, wy - 13.5, wz + 0.4, xa + 17.5 * n - 1, wy + 2, wz + 13.9, '#efefeb');
    return n;
  }
  const C = rec.meta.comb;
  const kx = 17.5 / C.pitch;
  const at = (X, i, x1) => xa + 17.5 * i + (X - x1) * kx;
  const put = (id, map) => libModelPut(mb, m, [id], map);
  const z0 = wz + 0.4;
  put('head', (x, y, z) => [at(x, 0, 0), wy + y, z0 + z]);
  // the bands of the period and of the tail begin at a pole boundary of the model (5 · 17.8 and 11 · 17.8 mm)
  const m0 = C.mid[0],
    t0 = C.tail[0];
  for (let i = 1; i < n - 1; i++) put('mid', (x, y, z) => [at(x, i, m0), wy + y, z0 + z]);
  put('tail', (x, y, z) => [at(x, n - 1, t0), wy + y, z0 + z]);
  for (let i = 0; i < n; i++) {
    if (skip.includes(i)) continue;
    const id = 'tooth' + ((i % 3) + 1),
      xc = C.teeth[id];
    put(id, (x, y, z) => [xa + 17.5 * (i + 0.5) + (x - xc), wy + y, z0 + z]);
  }
  return n;
}
/**
 * The 3P comb bus in the list of parts: the pieces (poles of every run) are cut from bars of 1 m (`meta.comb.perBar` poles a bar, by
 * EKF pin-03-63 — 54; first fit, the longest piece first); every piece gets two end caps.
 * @param {number[]} pieces poles of the 3P runs of the panel
 * @returns {{bars: number, caps: number, name: string, cap: string}|null} null without pieces
 */
export function comb3Spec(pieces) {
  if (!pieces.length) return null;
  const rec = dinModelOf('comb3');
  const C = (rec && rec.meta.comb) || { perBar: 54 };
  const sp = (rec && rec.meta.spec) || {};
  const per = C.perBar || 54;
  const bars = [];
  for (const p of [...pieces].sort((a, b) => b - a)) {
    let left = p;
    while (left > 0) {
      const take = Math.min(left, per);
      const b = bars.findIndex(x => x + take <= per);
      if (b >= 0) bars[b] += take;
      else bars.push(take);
      left -= take;
    }
  }
  return {
    bars: bars.length,
    caps: 2 * pieces.length,
    name: `${sp.name || 'Шина соединительная PIN 3P 63 А, 1 м'}, отрезки ${pieces.join(' + ')} полюс.`,
    cap: sp.cap || 'Заглушка торцевая для шины 3P'
  };
}
/**
 * A comb bus over a run of breakers of a row, from the library model: the run xa…xb has n = round((xb − xa) / 17.5) poles. ph = 1 —
 * the single-phase comb: the model (a comb of 12 poles at a pitch of 18 mm) is cut into the head, one period and the tail (parts
 * `head`, `mid`, `tail`), so that the bar is built as head + periods + tail and a tooth `tooth` stands in every pole (the owner: the
 * bar may be cut or extended); the model is squeezed along the row from 18 to 17.5 mm per pole, the teeth keep their size.
 * ph = 3 — the three-phase PIN comb (`comb3pD`). The teeth stand over the top terminal windows of the breaker of the run (kind — the
 * kind of its first module: the window gives the depth y and the face z; without a loaded model of the breaker — the common values
 * 45.9 and 38.5 mm); the bar lies on the face. Until the model is loaded a plain bar stands in its place.
 * @param {number} [ph] phases of the comb: 1 (default) or 3 (`combPhases`)
 * @param {number[]} [skip] poles (modules from the start of the run) without a tooth: the poles N under the blue comb N (TASK-ph1)
 */
export function comb3D(mb, xa, xb, zr, yM, kind, ph = 1, skip = []) {
  const n = Math.max(2, Math.round((xb - xa) / 17.5));
  const win = kind ? dinTerminals(kind, xa, 17.5, zr, yM) : null;
  // the 3P comb over a breaker drawn by the programme (no model): the window of the drawing — y 15.5…22.5 from the front, the shoulder
  // face 37 mm above the axis of the rail (module3D)
  if (ph === 3)
    return void comb3pD(mb, xa, n, win && win[0] ? win[0].t.y : yM + 19, win && win[0] ? win[0].t.z : zr + 37, skip);
  const wy = win && win[0] ? win[0].t.y : yM + DIN_D - 24.1,
    wz = win && win[0] ? win[0].t.z : zr + 38.5;
  const rec = combModelOf();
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
  for (let i = 0; i < n; i++)
    if (!skip.includes(i)) put('tooth', (x, y, z) => [xa + 17.5 * (i + 0.5) + (x - 207), wy + y, wz + 0.4 + z]);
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
/**
 * Colours of the front of the devices of a maker on the drawing (2D): the face (the body), the sides (the windows of the clamps), the
 * lever, the accent (the plate with the name). The colours are the ones of the materials of the maker's models in the library
 * (model.mtl, Kd: the face 1 1 1, the body 0.82, the lever 0.137, the accent 1 0.506 0.075 — Merlin Gerin Multi 9). A device without
 * a model — the plain look (`DIN_LOOK0`): a white body, a blue lever, a grey plate with the short name of the kind (`DIN_PLATE`).
 */
const DIN_LOOK = {
  'Merlin Gerin': { face: '#ffffff', side: '#d1d1d1', lever: '#232323', acc: '#ff8113' }
};
const DIN_LOOK0 = { face: '#ffffff', side: '#dfe2e6', lever: '#2a62c9', acc: '#6f7780' };
/** The short name on the plate of a device without a maker (the plain look), by the kind: [pattern, name]. */
const DIN_PLATE = [
  [/^rcbo$/, 'АВДТ'],
  [/^uzo/, 'УЗО'],
  [/^(mcb|main2)/, 'АВ'],
  [/^(relay|vrel)$/, 'РН'],
  [/^surge/, 'УЗИП'],
  [/^meter/, 'Счётчик'],
  [/^cont/, 'КМ'],
  [/^(imp|irel)$/, 'Реле'],
  [/^timer$/, 'Таймер'],
  [/^dinsock$/, 'Розетка'],
  [/^ind$/, 'ЛС'],
  [/^psu/, 'БП'],
  [/^dim$/, 'Диммер'],
  [/^(smart|gw|rgb)$/, 'Контроллер'],
  [/^cross$/, 'Кросс']
];
/**
 * The maker of a module kind for the drawing: the library record that draws the kind (`dinModelOf`) — brand, series and its colours;
 * `plate` — the text of the plate (the brand, or the short name of the kind for the plain look).
 * @param {string} k kind of the module
 * @returns {{brand: string, series: string, plate: string, face: string, side: string, lever: string, acc: string}}
 */
function dinLook(k) {
  const rec = dinModelOf(k);
  const lk = (rec && DIN_LOOK[rec.brand]) || DIN_LOOK0;
  const brand = (rec && rec.brand) || '';
  const pl = DIN_PLATE.find(([re]) => re.test(k));
  return { brand, series: (rec && rec.series) || '', plate: brand || (pl ? pl[1] : ''), ...lk };
}
/**
 * A clamp of the front view, like on the device: the square window of the clamp and the big screw head with a cross slot (Pozidriv)
 * in it; (x, y) — the centre of the screw, s — the side of the window, mm; win — the colour of the window.
 */
function screwSvg(x, y, s, win = '#dfe2e6') {
  const r = s * 0.4,
    a = r * 0.66,
    b = r * 0.42;
  const X = Number(x),
    Y = Number(y);
  return (
    `<rect class="dinclamp" x="${+(X - s / 2).toFixed(2)}" y="${+(Y - s / 2).toFixed(2)}" width="${+s.toFixed(2)}" height="${+s.toFixed(2)}" rx="0.8" fill="${safeCol(win)}" stroke="#7b838c" stroke-width="0.35"/>` +
    `<circle cx="${Number(X)}" cy="${Number(Y)}" r="${+r.toFixed(2)}" fill="#f4f5f6" stroke="#59616a" stroke-width="0.45"/><circle cx="${Number(X)}" cy="${Number(Y)}" r="${+(r * 0.74).toFixed(2)}" fill="#cfd4d9" stroke="#9aa1a9" stroke-width="0.3"/>` +
    `<path d="M${+(X - a).toFixed(2)} ${Number(Y)}H${+(X + a).toFixed(2)}M${Number(X)} ${+(Y - a).toFixed(2)}V${+(Y + a).toFixed(2)}M${+(X - b).toFixed(2)} ${+(Y - b).toFixed(2)}L${+(X + b).toFixed(2)} ${+(Y + b).toFixed(2)}M${+(X - b).toFixed(2)} ${+(Y + b).toFixed(2)}L${+(X + b).toFixed(2)} ${+(Y - b).toFixed(2)}" stroke="#3f454c" stroke-width="0.5"/>`
  );
}
/** A text that keeps inside the width wd (squeezed by `textLength` when the estimate is wider); anchor — 'middle' (x — the centre) or 'start' (x — the left end). */
function fitText(x, y, txt, fs, wd, attrs, anchor = 'middle') {
  const est = String(txt).length * fs * 0.56;
  const fit = est > wd ? ' textLength="' + Number(wd.toFixed(2)) + '" lengthAdjust="spacingAndGlyphs"' : '';
  return (
    '<text x="' +
    Number(x) +
    '" y="' +
    Number(y) +
    '" font-size="' +
    Number(fs) +
    '" text-anchor="' +
    (anchor === 'start' ? 'start' : 'middle') +
    '"' +
    fit +
    ' ' +
    attrs +
    '>' +
    esc(txt) +
    '</text>'
  );
}
/**
 * Front view of a module for the drawing (mm), like the front of the real device: the clamp zones top and bottom with the cross screws
 * (one per pole), the strip with the maker's name (`dinLook`), the series, the rating, the controls by kind (the levers joined on a
 * multi-pole device, the test button of an RCD, cartridges, displays…), the designation and the groups. rec — the library record of
 * a bus bar (`busPick`): an upright bar (`busVertical`) is drawn standing across the rail, with the screws of the model.
 * @param {object} m device of the panel
 * @param {string} k kind
 * @param {number} X left edge, mm of the drawing
 * @param {number} Y top edge (the module is 90 mm high)
 * @param {number} w width, mm
 * @param {string} hc the colour of the kind (the lever of a device without a model)
 * @param {boolean} on selected
 * @param {string} des designation (QF1…)
 * @param {object|null} rec library record of a bus bar
 * @param {string} [grp] the groups («гр. 1, 2»)
 * @returns {string}
 */
export function moduleSvg(m, k, X, Y, w, hc, on, des, rec, grp = '') {
  const poles = modPoles(k, Math.round(w / 17.5)),
    pw = w / poles,
    xm = X + w / 2;
  if (k === 'nbus' || k === 'pebus') {
    const col = BUS_COL[k],
      dk = k === 'nbus' ? '#17468f' : '#7c8418';
    const st = on ? '#3b78e7' : dk,
      sw = on ? 2 : 0.6;
    const scr = (x, y) =>
      `<circle cx="${Number(+x.toFixed(2))}" cy="${Number(+y.toFixed(2))}" r="2.2" fill="#e9c869" stroke="#7a5c14" stroke-width="0.4"/><line x1="${+(x - 1.3).toFixed(2)}" y1="${Number(+y.toFixed(2))}" x2="${+(x + 1.3).toFixed(2)}" y2="${Number(+y.toFixed(2))}" stroke="#7a5c14" stroke-width="0.5"/>`;
    if (busVertical(rec)) {
      const rc = busReach(rec);
      const x0 = Number(xm - rec.meta.bh / 2),
        y0 = Number(Y + 45 - rc.up),
        bw = Number(rec.meta.bh),
        bl = Number(rec.meta.w);
      // (numbers of the model, colours — constants)
      let v =
        `<rect x="${Number(x0)}" y="${Number(y0)}" width="${Number(bw)}" height="${Number(bl)}" rx="2" fill="${safeCol(col)}" stroke="${safeCol(st)}" stroke-width="${Number(sw)}"/>` +
        `<rect x="${Number(xm - 2.6)}" y="${Number(y0 + 2)}" width="5.2" height="${Number(bl - 4)}" rx="1" fill="#d4a93a" stroke="#7a5c14" stroke-width="0.3"/>`;
      for (const q of busScrews(rec, X, 0, 0)) v += scr(q.x, Y + 45 - q.z);
      return (
        v +
        `<text x="${Number(xm)}" y="${Number(y0 - 2)}" font-size="5" font-weight="700" fill="${safeCol(dk)}" text-anchor="middle">${k === 'nbus' ? 'N' : 'PE'}</text>`
      );
    }
    let s = `<rect x="${Number(X + 1)}" y="${Number(Y + 36)}" width="${Number(w - 2)}" height="18" rx="3" fill="${safeCol(col)}" stroke="${safeCol(st)}" stroke-width="${Number(sw)}"/><rect x="${Number(X + 2.5)}" y="${Number(Y + 42.4)}" width="${Number(w - 5)}" height="5.2" rx="1" fill="#d4a93a" stroke="#7a5c14" stroke-width="0.3"/>`;
    for (let x = X + 5; x < X + w - 2; x += 7) s += scr(x, Y + 45);
    return (
      s +
      `<text x="${Number(xm)}" y="${Number(Y + 33)}" font-size="5" font-weight="700" fill="${safeCol(dk)}" text-anchor="middle">${k === 'nbus' ? 'N' : 'PE'}</text>`
    );
  }
  const lk = dinLook(k);
  const lever = lk.lever || hc;
  if (k === 'blank')
    return (
      `<rect x="${Number(X + 0.4)}" y="${Number(Y + 18)}" width="${Number(w - 0.8)}" height="54" rx="2" fill="#d8dbdf" stroke="${on ? '#3b78e7' : '#8b939d'}" stroke-width="${on ? 2 : 0.6}"/>` +
      `<text x="${Number(xm)}" y="${Number(Y + 47)}" font-size="3" fill="#5d656f" text-anchor="middle">резерв</text>`
    );
  const brk = /^(mcb|main2)/.test(k) || k === 'rcbo' || /^uzo/.test(k);
  const rcd = /^uzo/.test(k) || k === 'rcbo';
  // the poles of the face: a narrow device with two poles (rcbo in one module) has one lever and one plate
  const fp = pw < 12 ? 1 : poles,
    fw = w / fp;
  // the body: a soft shadow, the white body with a thin dark outline, the clamp zones top and bottom
  let s =
    `<rect x="${Number(X + 1)}" y="${Number(Y + 1)}" width="${Number(w - 0.6)}" height="90" rx="2.2" fill="#000000" opacity="0.13"/>` +
    `<rect class="dinbody" x="${Number(X + 0.3)}" y="${Number(Y)}" width="${Number(w - 0.6)}" height="90" rx="2.2" fill="${safeCol(lk.face)}" stroke="${on ? '#3b78e7' : '#3f454c'}" stroke-width="${on ? 2 : 0.5}"/>` +
    `<path d="M${Number(X + 0.6)} ${Number(Y + 18)}H${Number(X + w - 0.6)}M${Number(X + 0.6)} ${Number(Y + 72)}H${Number(X + w - 0.6)}" stroke="#aab0b7" stroke-width="0.35"/>`;
  for (let i = 1; i < poles && k !== 'term' && fp > 1; i++)
    s += `<path d="M${Number(X + pw * i)} ${Number(Y + 1)}V${Number(Y + 89)}" stroke="#c3c8ce" stroke-width="0.3"/>`;
  // the clamps: one big screw in a square window per pole (the centres — Y + 9 and Y + 81, where the wires come)
  if (k !== 'term')
    for (let i = 0; i < poles; i++) {
      const xc = X + pw * (i + 0.5),
        sq = Math.min(13, pw < 12 ? pw - 1.4 : pw - 3.2);
      s += screwSvg(xc, Y + 9, sq, lk.side) + screwSvg(xc, Y + 81, sq, lk.side);
    }
  // the plate with the maker's name (the colour of the brand): on the first pole of a breaker, across the face of the others
  const plW = brk ? fw : w;
  if (lk.plate && k !== 'term') {
    s += `<rect class="dinplate" x="${Number(X + 1.1)}" y="${Number(Y + 19.2)}" width="${Number(plW - 2.2)}" height="5.4" rx="0.5" fill="${safeCol(lk.acc)}"/>`;
    if (plW < w - 1)
      s += `<rect x="${Number(X + plW)}" y="${Number(Y + 19.2)}" width="${Number(w - plW - 1.1)}" height="1.1" fill="${safeCol(lk.acc)}"/>`;
    s += fitText(X + 2, Y + 23.2, lk.plate, 3.1, plW - 4, 'font-weight="700" fill="#ffffff"', 'start');
  }
  // the lever: big, on the whole width of the pole, the colour of the brand; the poles of one device joined by the common bar
  const lev = (x0, x1, col, n0) => {
    let v = '';
    const n = n0 || Math.max(1, Math.round((x1 - x0) / pw));
    const sp = (x1 - x0) / n,
      lw = Math.max(4, Math.min(14, sp - 4.2));
    for (let i = 0; i < n; i++) {
      const xc = x0 + sp * (i + 0.5);
      v +=
        `<rect x="${Number(xc - lw / 2 - 0.8)}" y="${Number(Y + 41)}" width="${Number(lw + 1.6)}" height="23.4" rx="1" fill="#cfd4d9" stroke="#7b838c" stroke-width="0.35"/>` +
        `<rect class="dinlever" x="${Number(xc - lw / 2)}" y="${Number(Y + 47.4)}" width="${Number(lw)}" height="16.2" rx="1" fill="${safeCol(col)}" stroke="#1f2328" stroke-width="0.3"/>` +
        `<rect x="${Number(xc - lw / 2 + 0.5)}" y="${Number(Y + 52.2)}" width="${Number(lw - 1)}" height="10.8" rx="0.7" fill="#ffffff" opacity="0.14"/>`;
    }
    if (n > 1)
      v += `<rect x="${Number(x0 + sp / 2 - lw / 2)}" y="${Number(Y + 47.4)}" width="${Number(sp * (n - 1) + lw)}" height="4.4" rx="1" fill="${safeCol(col)}" stroke="#1f2328" stroke-width="0.3"/>`;
    return v;
  };
  const r = String(m.r || '').split(' ')[0];
  // the rating: the generic place (the middle of the face); a kind with its own place sets rY (null — no rating)
  let rY = Y + 34.6;
  if (brk) {
    rY = null;
    s += lev(X, X + w, lever, fp);
    // the series, the rating and the characteristic line on the first pole (left), the indicator window of every pole over the lever
    const tw = fw - 3.6;
    if (lk.series) s += fitText(X + 2, Y + 28.6, lk.series, 2.3, tw, 'fill="#3a4049"', 'start');
    if (r) s += fitText(X + 2, Y + 34, r, 4.6, Math.min(tw, fw - 8), 'font-weight="700" fill="#1f2328"', 'start');
    const ma = rcd ? String(m.r || '').split('/')[1] : '';
    const ch = ma ? 'IΔn ' + ma.trim() : poles >= 3 && !/^(mcb1n|rcbo)$/.test(k) ? '400 V~' : '230 V~';
    s += fitText(X + 2, Y + 38.4, ch, 1.9, fw - (rcd && fp === 1 ? 9.6 : 3.6), 'fill="#3a4049"', 'start');
    for (let i = 0; i < fp; i++)
      s += `<rect class="dinind" x="${Number(X + fw * (i + 1) - 5.2)}" y="${Number(Y + 31.4)}" width="3.4" height="2.4" rx="0.4" fill="#3fbf6a" stroke="#2b2f35" stroke-width="0.25"/>`;
    if (rcd) {
      // the test button «T» (orange) and «Test regularly»: on the last pole; on a one-place device — at the right of the characteristic line
      const one = fp === 1,
        tx = one ? X + w - 6.6 : X + w - fw / 2 - 2.6,
        ty = one ? Y + 35 : Y + 26.4;
      s += `<rect class="dintest" x="${Number(tx)}" y="${Number(ty)}" width="5.2" height="5.2" rx="0.6" fill="#f28c1e" stroke="#8a4b08" stroke-width="0.3"/><text x="${Number(tx + 2.6)}" y="${Number(ty + 4)}" font-size="3.6" font-weight="700" text-anchor="middle" fill="#ffffff">T</text>`;
      if (!one) s += fitText(X + w - fw + 1.6, Y + 38.4, 'Test regularly', 1.6, fw - 3.2, 'fill="#3a4049"', 'start');
      s += fitText(X + fw / 2, Y + 45.2, 'O-OFF', 1.7, fw - 4, 'font-weight="700" fill="#3a4049"');
    }
  } else if (/^surge/.test(k)) {
    // a cartridge per pole with the lamp of its phase (L1 yellow, L2 green, L3 red, N — the last pole of 2P / 4P — blue)
    const ph = ['#f2d230', '#3fbf6a', '#e44b3c'];
    const hasN = poles === 2 || poles === 4;
    for (let i = 0; i < poles; i++) {
      const c = hasN && i === poles - 1 ? '#2f6fd6' : ph[i % 3],
        ls = Math.max(3, Math.min(9, pw - 6));
      s +=
        `<rect x="${Number(X + pw * i + 1.6)}" y="${Number(Y + 28)}" width="${Number(pw - 3.2)}" height="36" rx="1.2" fill="#f4f5f6" stroke="#7b838c" stroke-width="0.35"/>` +
        `<rect class="dinlamp" x="${Number(X + pw * (i + 0.5) - ls / 2)}" y="${Number(Y + 42)}" width="${Number(ls)}" height="${Number(ls * 1.1)}" rx="0.6" fill="${safeCol(c)}" stroke="#2b2f35" stroke-width="0.3"/>`;
    }
    rY = r ? Y + 34 : null;
  } else if (/^meter/.test(k)) {
    s += `<rect x="${Number(X + 4)}" y="${Number(Y + 38)}" width="${Number(w - 8)}" height="13" rx="1" fill="#3b4a3f"/><text x="${Number(xm)}" y="${Number(Y + 47)}" font-size="6.5" fill="#c8e0c0" text-anchor="middle" font-family="monospace">00123.7</text><circle cx="${Number(X + 8)}" cy="${Number(Y + 57)}" r="1.6" fill="#e44b3c"/>`;
  } else if (k === 'relay' || k === 'vrel') {
    // the voltage relay: the display «230» and the buttons T + ≡ −
    s += `<rect x="${Number(X + 2.4)}" y="${Number(Y + 29)}" width="${Number(w - 4.8)}" height="13" rx="0.8" fill="#dfe5d8" stroke="#7b838c" stroke-width="0.35"/><text x="${Number(xm)}" y="${Number(Y + 39.4)}" font-size="9" fill="#59606a" text-anchor="middle" font-family="monospace">230</text>`;
    const bl = ['T', '+', '≡', '−'],
      nb = Math.max(2, Math.min(4, Math.floor((w - 3) / 7)));
    for (let i = 0; i < nb; i++) {
      const xc = X + ((i + 0.5) * w) / nb;
      s += `<rect x="${Number(xc - 2.4)}" y="${Number(Y + 46)}" width="4.8" height="4.8" rx="0.6" fill="#f4f5f6" stroke="#59616a" stroke-width="0.35"/><text x="${Number(xc)}" y="${Number(Y + 49.6)}" font-size="3.4" font-weight="700" text-anchor="middle" fill="#2b2f35">${esc(bl[i])}</text>`;
    }
    rY = r ? Y + 58 : null;
  } else if (/timer|smart|gw|rgb/.test(k)) {
    const scr = k === 'smart' || k === 'gw' ? '#2d5fa8' : k === 'timer' ? '#5b7fa0' : '#2b2f35';
    s += `<rect x="${Number(X + 3)}" y="${Number(Y + 38)}" width="${Number(w - 6)}" height="11" rx="1" fill="${safeCol(scr)}"/>`;
    const nb = Math.max(2, Math.min(4, Math.round(w / 9)));
    for (let i = 0; i < nb; i++)
      s += `<circle cx="${Number(X + ((i + 0.5) * w) / nb)}" cy="${Number(Y + 57)}" r="2.3" fill="${k === 'rgb' ? '#3fbf6a' : '#2b2f35'}"/>`;
  } else if (/cont/.test(k))
    s += `<rect x="${Number(X + 2.5)}" y="${Number(Y + 37)}" width="${Number(w - 5)}" height="24" rx="2" fill="#a8b6c4"/><rect x="${Number(xm - 3)}" y="${Number(Y + 52)}" width="6" height="7" fill="#2b2f35"/>`;
  else if (k === 'dim')
    s += `<circle cx="${Number(xm)}" cy="${Number(Y + 50)}" r="7.5" fill="#2b2f35"/><line x1="${Number(xm)}" y1="${Number(Y + 43.5)}" x2="${Number(xm)}" y2="${Number(Y + 47.5)}" stroke="#f7f7f5" stroke-width="1"/>`;
  else if (k === 'imp' || k === 'irel') s += lev(xm - pw / 2, xm + pw / 2, lever, 1);
  else if (k === 'dinsock')
    s += `<circle cx="${Number(xm)}" cy="${Number(Y + 50)}" r="12" fill="#f4f5f6" stroke="#59616a" stroke-width="0.6"/><circle cx="${Number(xm - 7.5)}" cy="${Number(Y + 50)}" r="2" fill="#2b2f35"/><circle cx="${Number(xm + 7.5)}" cy="${Number(Y + 50)}" r="2" fill="#2b2f35"/>`;
  else if (k === 'ind') {
    // the phase lamps: yellow, green, red
    const ls = Math.max(4, Math.min(9, w - 6));
    ['#f2d230', '#3fbf6a', '#e44b3c'].forEach(
      (c, i) =>
        (s += `<rect class="dinlamp" x="${Number(xm - ls / 2)}" y="${Number(Y + 38 + i * 8.4)}" width="${Number(ls)}" height="6.4" rx="0.6" fill="${safeCol(c)}" stroke="#2b2f35" stroke-width="0.3"/>`)
    );
    rY = null;
  } else if (/^psu/.test(k)) {
    for (let y = Y + 38; y < Y + 62; y += 4)
      s += `<rect x="${Number(X + 3)}" y="${Number(y)}" width="${Number(w - 6)}" height="1.6" fill="#b9bec4"/>`;
    s += `<circle cx="${Number(X + w - 5)}" cy="${Number(Y + 34)}" r="1.6" fill="#3fbf6a"/>`;
  } else if (k === 'cross')
    ['#7a4a24', '#1e1f22', '#8c9095', '#2f6fd6'].forEach(
      (c, i) =>
        (s += `<rect x="${Number(X + 2)}" y="${Number(Y + 37 + i * 6.8)}" width="${Number(w - 4)}" height="4.6" rx="1" fill="${safeCol(c)}"/>`)
    );
  else if (k === 'term')
    for (let i = 0; i < 3; i++)
      s += `<rect x="${Number(X + 0.6 + i * 5.8)}" y="${Number(Y + 4)}" width="5" height="82" rx="1" fill="${i === 2 ? '#b9c22e' : '#aeb3b8'}"/>`;
  // the series (other kinds), the rating, the designation and the groups
  if (!brk && lk.series && k !== 'term' && !/^(relay|vrel)$/.test(k))
    s += fitText(xm, Y + 28.6, lk.series, 2.3, w - 3.4, 'fill="#3a4049"');
  if (r && rY && k !== 'term') s += fitText(xm, rY, r, w < 20 ? 4.4 : 5.2, w - 3, 'font-weight="700" fill="#1f2328"');
  if (des && k !== 'term') s += fitText(xm, Y + 67.8, des, 3, w - 2.6, 'font-weight="700" fill="#1f2328"');
  if (grp && k !== 'term') s += fitText(xm, Y + 71.2, grp, 2.4, w - 2.6, 'fill="#3a4049"');
  return s;
}
