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
import { extrude } from '../../core/mesh.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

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
  return libModelsOf('electrical', 'din')
    .map(m => (libModel(m.id) ? 1 : 0))
    .join('');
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
  libModelPut(mb, m, ['body'], (x, y, z) => [x0 + 0.1 + x * kx, yM + DIN_D + y, zr + z]);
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
  for (const p of P) {
    const at = (out[p.pole] = out[p.pole] || {});
    at[p.id[0]] = {
      x: x0 + 0.1 + p.p[0] * kx,
      y: yM + DIN_D + p.p[1],
      z: zr + p.p[2],
      dz: p.dir[2] < 0 ? -1 : 1,
      depth: p.depth,
      sx: p.size[0] * kx,
      sy: p.size[1]
    };
  }
  return out;
}

/** A module in 3D: the body, the screws, the front by kind. hc — the colour of the lever / the accent. */
export function module3D(mb, k, x0, w, zr, yM, hc, name) {
  const x1 = x0 + w,
    xm = (x0 + x1) / 2;
  const poles = modPoles(k, Math.round(w / 17.5));
  const pw = w / poles;
  mb.smooth(true);
  if (k === 'nbus' || k === 'pebus') {
    // a bus bar on two insulators: brass bar in a coloured cover, screws along it
    const col = k === 'nbus' ? '#2f6fd6' : '#b9c22e';
    mb.tag(k === 'nbus' ? 'Шина N' : 'Шина PE');
    for (const x of [x0 + 6, x1 - 6]) mb.rbox(x - 5, yM + 30, zr - 8, x + 5, yM + 70, zr + 8, 2, DMK, 2);
    mb.rbox(x0, yM + 22, zr - 6, x1, yM + 32, zr + 6, 2, col, 2);
    mb.lod('n');
    for (let x = x0 + 5; x < x1 - 2; x += 7) {
      mb.sweep(
        [
          [x, yM + 22, zr],
          [x, yM + 20, zr]
        ],
        2.4,
        SCREW,
        10
      );
      mb.obox([x - 1.6, yM + 19.8, zr], [x + 1.6, yM + 19.8, zr], 0.5, 0.6, DMK);
    }
    mb.lod('');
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
  } else if (k === 'cross') {
    mb.tag('Кросс-модуль: шины L1 L2 L3 N');
    ['#7a4a24', '#1e1f22', '#8c9095', '#2f6fd6'].forEach((c, i) =>
      mb.rbox(x0 + 2, yM - 1, zr + 14 - i * 9, x1 - 2, yM + 0.5, zr + 18 - i * 9, 1, c, 1)
    );
  } else if (k === 'blank') {
    mb.tag('Заглушка');
  }
  mb.smooth(false);
}
/** A comb bus over a run of breakers of a row: the insulated bar and a tooth at every pole. */
export function comb3D(mb, xa, xb, zr, yM) {
  mb.tag('Шина-гребёнка');
  mb.smooth(true);
  mb.rbox(xa + 1, yM + 13.5, zr + 37, xb - 1, yM + 19, zr + 43, 1.5, '#e8b84a', 2);
  mb.lod('n');
  for (let x = xa + 8.75; x < xb; x += 17.5)
    mb.rbox(x - 2.5, yM + 12.6, zr + 30, x + 2.5, yM + 14, zr + 38, 0.8, '#c9a04a', 1);
  mb.lod('');
  mb.smooth(false);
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
/** Front view of a module for the drawing (mm): body, shoulders, screws, the front by kind, the rating, the code. */
export function moduleSvg(m, k, X, Y, w, hc, on, des) {
  const poles = modPoles(k, Math.round(w / 17.5)),
    pw = w / poles,
    xm = X + w / 2;
  if (k === 'nbus' || k === 'pebus') {
    const col = k === 'nbus' ? '#2f6fd6' : '#b9c22e';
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
