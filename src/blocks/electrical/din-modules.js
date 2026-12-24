/**
 * blocks/electrical/din-modules
 *
 * Modular devices of a panel on a DIN rail (35 mm), drawn by the models of the library (section «electrical», type «din»): which model a kind
 * takes — the record of the kind (`din-kinds.js`, `m`), the shapes — tools/sc-din.py (by the drawings of the sample, no maker, no logo).
 * - three stages of a device: `near` (the clamps, the lever, the screen), `mid` (a silhouette, up to 40 triangles), `far` (a block); the stages of a panel change together
 *   (`mb.spot`, one cell per panel); the rating is printed on the face by a texture (`core/surface.js`, the kind «label»), not by a shape;
 * - the comb bus over the breakers of a row, the rails and the cable duct between the rows (the terminals N and PE — panel-strips.js);
 * - a front view for the 2D drawing.
 * Until a model is loaded a plain block of the size of the device stands in its place.
 * 3D: local panel coordinates — x across, y depth (the flange faces of the rail at yM + 70), z up.
 * 2D: millimetres, the module's top-left corner at (X, Y), 90 mm high.
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { surfDesc } from '../../core/surface.js';
import { libModel, libModelInfo, libModelPut, libModelsOf } from '../catalog/index.js';
import { esc } from '../uikit/index.js';
import { dinArt, dinKind, dinRole } from './din-kinds.js';
import { SCH, dinFaceSvg, dinPrint, printDark } from './din-print.js';
import { stripArt, stripModels } from './panel-strips.js';
import { lugModelsKey } from './wire-lugs.js';

/** Number of clamps along the row (the levers, the screws, the terminals of the wiring): of the record of the kind, else one per module, up to four. */
export function modPoles(k, w) {
  const q = dinKind(k);
  return (q && q.poles) || Math.max(1, Math.min(4, Math.round(w)));
}
const BODY = '#f1f1ec';

/** Depth from the front plane of the row (yM) to the flange faces of the rail, mm. */
const DIN_D = 70;
/**
 * The seat of a library model on the rail (`meta.rail`): `z` — the axis of the rail in the item frame, `y` — the plane the flange faces of the rail touch.
 * The model stands so that this axis is on the axis of the rail and this plane is on the flange faces (y = yM + DIN_D). A model without `meta.rail` stands as it is: z = 0, y = 0.
 * @param {{meta?: object}|null} rec library record
 * @returns {{z: number, y: number}} offsets of the item frame (mm)
 */
function railSeat(rec) {
  const r = (rec && rec.meta && rec.meta.rail) || null;
  return r ? { z: r.z || 0, y: r.y || 0 } : { z: 0, y: 0 };
}
/**
 * The library record of the model of a kind: the id in the record of the kind (one, or by the width), or null. The combs — by `meta.kinds`.
 * @param {string} k kind
 * @param {number} [w] width, modules
 */
export function dinModelOf(k, w) {
  const q = dinKind(k);
  if (q && q.m) {
    const id = typeof q.m === 'string' ? q.m : q.m[w] || q.m[q.w];
    return libModelInfo(id) || null;
  }
  return libModelsOf('electrical', 'din').find(m => ((m.meta || {}).kinds || []).includes(k)) || null;
}
/**
 * How far a device reaches above and below the axis of the rail, mm: of its model, else the ordinary 45.
 * @param {string} k kind
 * @param {number} w width, modules
 * @returns {{up: number, down: number}}
 */
export function dinReach(k, w) {
  const r = dinModelOf(k, w),
    z = r && r.meta.z;
  return z ? { up: z[1], down: -z[0] } : { up: 45, down: 45 };
}
/**
 * Which of the models of the panel are loaded: part of the 3D key of the panel (a loaded model rebuilds the panel). Only the models of the devices of the panel are asked for;
 * the combs and the lugs — with the cover taken off, when they are drawn.
 * @param {{k: string, w: number}[]} its devices of the panel with their widths
 * @param {object[]} mods the list of devices (the strips of the terminals N / PE, `stripModels`)
 * @param {boolean} inside the inside is drawn (the combs, the wires)
 */
export function dinModelsKey(its, mods, inside) {
  const ids = new Set([
    'em-rail-35',
    ...stripModels(mods),
    ...its.filter(it => !dinRole(it.k, 'bus')).map(it => (dinModelOf(it.k, it.w) || { id: '' }).id)
  ]);
  if (inside) for (const k of ['comb', 'comb3']) ids.add((dinModelOf(k) || { id: '' }).id);
  return [...ids].map(id => (id && libModel(id) ? 1 : 0)).join('') + (inside ? lugModelsKey() : '');
}
/** The far edge of the stages of a panel: its near stage is drawn up to about 3.6 m, the middle one up to about 8 m (`mb.spot`, the size that holds a stage). */
const DIN_CELL = { a: 110, b: 240 };
/**
 * The cell of the stages of a panel for `mb.spot`: all its devices change the stage together.
 * @param {number[]} p centre of the panel
 * @param {number} r radius, mm
 */
export const dinCell = (p, r) => ({ k: 'panel', p, r, ...DIN_CELL, lines: false });
/**
 * Draws the stages of a device: `cell` — the cell of the panel (null — the near stage only: the tab «3D»), `mode` — 'mid' leaves out the near one (behind a closed door).
 * @param {object} mb mesh builder
 * @param {{cell?: object|null, mode?: string}} o
 * @param {function(string): void} draw draws a stage: 'near' / 'mid' / 'far'
 */
export function dinStages(mb, o, draw) {
  if (!o.cell) return void draw(o.mode === 'mid' ? 'mid' : 'near');
  mb.spot(o.mode === 'mid' ? { ...o.cell, a: 0 } : o.cell);
  for (const [l, s] of [
    ['n', 'near'],
    ['m', 'mid'],
    ['f', 'far']
  ]) {
    if (s === 'near' && o.mode === 'mid') continue;
    mb.lod(l);
    draw(s);
  }
  mb.lod('');
  mb.spot(null);
}
/** A text printed on a face: a rectangle of 2 triangles with a texture; q = [x0, d, z0, x1, z1] in the frame of the model, at — the place of the device. */
function printed(mb, q, at, txt, col) {
  const [x0, d, z0, x1, z1] = q,
    a = at(x0, -d - 0.12, z0),
    b = at(x1, -d - 0.12, z1);
  mb.surf(surfDesc('label', { lab: txt, sz: [b[0] - a[0], b[2] - a[2]] }));
  mb.surfAt(a[0], a[1], a[2]);
  mb.tri3(col, [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]);
  mb.tri3(col, [a[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]);
  mb.surf(null);
  mb.surfAt(0, 0, 0);
}
/** Up to this measure of `mb.spot` a device stands in its detailed form (about 1.5 m), farther — in the light one (`lite` of the model). */
export const DIN_FINE = 30;
/**
 * The print of a device by the places of its model (`meta.print`): one picture for the whole face (`dinPrint`), the places are cut out of it — [x0, z0, d0, x1, z1, d1, 'y' | 'on' | 'off'], d — the depth at the
 * lower and at the upper edge, 'y' — on the yellow cover, 'on' / 'off' — seen in this position of the lever.
 */
function printedFace(mb, M, at, marks, on) {
  const z = M.print.z,
    o = at(0, 0, z[0]),
    e = at(M.w, 0, z[1]);
  // a dark body: the paper of the picture takes its colour, the ink is light
  const dark = c => printDark(M, c);
  mb.surf(surfDesc('print', { lab: JSON.stringify(marks), sz: [e[0] - o[0], e[2] - o[2]] }));
  mb.surfAt(o[0], 0, o[2]);
  for (const [x0, z0, d0, x1, z1, d1, c] of M.print.q) {
    // the place of the other position of the lever
    if (c === (on ? 'off' : 'on')) continue;
    const a = at(x0, -d0 - 0.06, z0),
      b = at(x1, -d1 - 0.06, z1),
      col = c === 'y' ? '#f0be1c' : dark(c) ? '#ffffff' : (M.print.col || {})[c] || BODY;
    mb.tri3(col, a, [b[0], a[1], a[2]], b);
    mb.tri3(col, a, b, [a[0], b[1], b[2]]);
  }
  mb.surf(null);
  mb.surfAt(0, 0, 0);
}
/**
 * A device by its model: stretched across so that its width is exactly the width of its place (less a seam of 0.2 mm; a model with `meta.fixed` keeps
 * its size and stands at the left of its place), the seat on the rail (y = yM + DIN_D), the axis of the rail — the axis of the row. The rating and the poles are
 * printed on the face (`meta.label`), the text of the screen — on `meta.lcd`. Until the model is loaded a plain block of its size stands in its place.
 */
function modelModule3D(mb, k, x0, w, zr, yM, name, o) {
  const wm = Math.round(w / 8.75) / 2,
    rec = dinModelOf(k, wm);
  if (!rec) return;
  const m = libModel(rec.id),
    M = rec.meta,
    fixed = !!M.fixed,
    sd = railSeat(rec),
    kx = fixed ? 1 : (w - 0.2) / M.w,
    at = (x, y, z) => [x0 + 0.1 + x * kx, yM + DIN_D + y - sd.y, zr + z - sd.z];
  const z = M.z || (m ? [m.bbox[2], m.bbox[5]] : [-(M.bh || 81) / 2, (M.bh || 81) / 2]),
    d = M.bd || (m ? -m.bbox[1] : 60);
  const block = () => {
    const a = at(0, -d, z[0]),
      b = at(M.bw || M.w, 0, z[1]);
    mb.box(a[0], a[1], a[2], b[0], b[1], b[2], BODY);
  };
  const tag = 'Модуль: ' + (name || k),
    q = dinKind(k) || {};
  mb.tag(tag);
  if (!m) return void block();
  const text = () => {
    const mk = dinPrint({ k, r: o.r, wd: o.wd }, q, M);
    if (mk) return void printedFace(mb, M, at, mk, o.on);
    const t = [...String(o.r || '').split('/'), q.lab ?? q.p]
      .map(v => String(v || '').trim())
      .filter(Boolean)
      .join('|');
    if (M.label && t) printed(mb, M.label, at, t, BODY);
    if (M.lcd && q.scr) printed(mb, M.lcd, at, q.scr, '#a3ab8a');
  };
  // the lever is a part of its own: up (on) it is turned round its axis by the angle of the drawing; the flag of the state is a part per position
  const lv = M.lever,
    ca = lv ? Math.cos((lv.a * Math.PI) / 180) : 1,
    sa = lv ? Math.sin((lv.a * Math.PI) / 180) : 0,
    turned = (x, y, z) => {
      const d = -y - lv.d,
        h = z - lv.z;
      return at(x, -(lv.d + d * ca - h * sa), lv.z + d * sa + h * ca);
    };
  const put = s => {
    const p = (id, map) => m.parts[id] && libModelPut(mb, m, [id], map, false, undefined, true, { ownLod: true, tag });
    p(s, at);
    p(s + '-lev', o.on && lv ? turned : at);
    p(s + (o.on ? '-on' : '-off'), at);
  };
  // the detailed form and the light one stand in the place of the near stage of the others: a cell of their own inside it
  if (m.parts.lite && o.cell && o.mode !== 'mid') {
    mb.spot({ ...o.cell, k: o.cell.k + '-fine', a: DIN_FINE, b: o.cell.a });
    for (const [l, s] of [
      ['n', 'near'],
      ['m', 'lite']
    ]) {
      mb.lod(l);
      mb.tag(tag);
      put(s);
      text();
    }
    mb.lod('');
    mb.spot(null);
  }
  dinStages(mb, o, s => {
    mb.tag(tag);
    if (s === 'near' && m.parts.lite && o.cell) return;
    if (!m.parts[s]) return void block();
    put(s);
    if (s !== 'near') return;
    mb.tag(tag);
    text();
  });
}

/**
 * The wire windows of a device by the ports of its library record, in the coordinates of the panel 3D (x across, y depth, z up):
 * [{ t, b }] per pole, left to right, t — the top window, b — the bottom one, each { x, y, z (on the face of the body), dz (the
 * direction the wire goes into the body: −1 for the top window, +1 for the bottom), depth (of the pit in the model, mm), sx, sy
 * (the window box across x, along y; sx is stretched with the model) }. null for a kind without windows. The ports are in the record, so the
 * wires do not wait for the model and the checks see the same ends as the picture.
 */
export function dinTerminals(k, x0, w, zr, yM) {
  const rec = dinModelOf(k, Math.round(w / 8.75) / 2);
  if (!rec) return null;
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

/** The internal article of a device of the panel; of the terminals N / PE — of what they are built of (`stripArt`). */
export const modArt = (m, mods) => (dinRole(m.k, 'bus') ? stripArt(m, mods) : dinArt(m));
/**
 * A device in 3D by its model.
 * @param {object} mb mesh builder
 * @param {string} k kind
 * @param {number} x0 left edge
 * @param {number} w width, mm
 * @param {number} zr axis of the rail
 * @param {number} yM front plane of the row
 * @param {string} name name of the kind (the tag of the meshes)
 * @param {{cell?: object|null, mode?: string, r?: string}} [o] the cell of the stages (`dinCell`), 'mid' — behind a closed door, r — the rating printed on the face
 */
export function module3D(mb, k, x0, w, zr, yM, name, o = {}) {
  modelModule3D(mb, k, x0, w, zr, yM, name, o);
}
/** Library record of the comb bus (library `electrical` / `din`, `meta.kinds` has `comb`) or null. */
function combModelOf() {
  return dinModelOf('comb');
}
/**
 * Phases of the comb bus over a run of breakers: the choice of the row (`S.x.panel.comb[row]`: '1p' / '3p'), else «авто» —
 * 3 when the run has a three-pole breaker (the roles «brk» and «ph3»), 1 otherwise.
 * @param {string[]} ks kinds of the modules of the run
 * @param {string} [choice] the choice of the row: '1p', '3p' or nothing (авто)
 * @returns {1|3}
 */
export function combPhases(ks, choice) {
  if (choice === '1p') return 1;
  if (choice === '3p') return 3;
  return ks.some(k => dinRole(k, 'brk') && dinRole(k, 'ph3')) ? 3 : 1;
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
function comb3pD(mb, xa, n, wy, wz, skip = [], tx = {}) {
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
    const xt = tx[i] ?? xa + 17.5 * (i + 0.5);
    put(id, (x, y, z) => [xt + (x - xc), wy + y, z0 + z]);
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
 * The place of a single-row comb (em4): the pins stand in the rear of the windows of the clamps (`pin` — behind their axis), a wire that feeds the comb goes into the same window in front of the
 * pin (`wire` — before the axis); z — the gap between the housing and the face of the clamps, h — the height of the housing, back / front — its reach behind and before the pins.
 */
export const COMB1 = { pin: 3.4, wire: 2.2, z: 0.2, h: 4.3, back: 12.1, front: 2.4 };
/**
 * A single-row comb PIN (the phase comb 1P and the blue comb N — one model `em-gr-1p`): the housing stretched over the run, a pin in every pole of `xs`, the end caps.
 * @param {object} mb mesh builder
 * @param {number} a start of the run (3D x)
 * @param {number} b end of the run
 * @param {number[]} xs x of the pins
 * @param {number} y the middle of the pins
 * @param {number} z the bottom of the housing
 * @param {{tag: string, col?: string, down?: number, shift?: number}} o col — the colour of the housing; down — the pins longer by so much (a comb that lies on another one); shift — the housing moved to the rear
 */
export function combBar(mb, a, b, xs, y, z, o) {
  const rec = combModelOf(),
    m = rec ? libModel(rec.id) : null,
    sh = o.shift || 0;
  if (!m) {
    mb.tag(o.tag);
    mb.box(a + 1, y - COMB1.front + sh, z, b - 1, y + COMB1.back + sh, z + COMB1.h, o.col || '#f2f2ef');
    return;
  }
  const put = (id, map, col) => libModelPut(mb, m, [id], map, false, col, true, { ownLod: true, tag: o.tag });
  const l = b - a - 2.4;
  put('bar', (px, py, pz) => [a + 1.2 + (px / 17.5) * l, y + py + sh, z + pz], o.col);
  put('cap', (px, py, pz) => [a + 0.1 + px, y + py + sh, z + pz], o.col);
  put('cap', (px, py, pz) => [b - 1.3 + px, y + py + sh, z + pz], o.col);
  for (const x of xs) put('pin', (px, py, pz) => [x + px, y + py, z + pz - (pz < 0 ? o.down || 0 : 0)]);
}
/**
 * A comb bus over a run of breakers of a row, from the library model: the run xa…xb has n = round((xb − xa) / 17.5) poles. ph = 1 —
 * the single-row comb (`combBar`): the housing over the whole run, a pin in every pole (the owner: the bar may be cut or extended).
 * ph = 3 — the three-phase PIN comb (`comb3pD`). The teeth stand over the top terminal windows of the breaker of the run (kind — the
 * kind of its first module: the window gives the depth y and the face z; `place` — found for the whole run, `combWin`); the bar lies on the face. Until the model is loaded a plain bar stands in its place.
 * @param {number} [ph] phases of the comb: 1 (default) or 3 (`combPhases`)
 * @param {number[]} [skip] poles (modules from the start of the run) without a tooth: the poles N under the blue comb N (TASK-ph1)
 * @param {{wy: number, wz: number, tx?: Object<number, number>}|null} [place] the axis of the windows and the face the comb lies on; tx — the x of the teeth that
 *   do not stand in the middle of their module (a device 1P+N has both clamps in one)
 */
export function comb3D(mb, xa, xb, zr, yM, kind, ph = 1, skip = [], place = null) {
  const n = Math.max(2, Math.round((xb - xa) / 17.5));
  const win = !place && kind ? dinTerminals(kind, xa, 17.5, zr, yM) : null,
    wy = place ? place.wy : win && win[0] ? win[0].t.y : yM + DIN_D - 17,
    wz = place ? place.wz : win && win[0] ? win[0].t.z : zr + 40.4;
  if (ph === 3) return void comb3pD(mb, xa, n, wy, wz, skip, (place && place.tx) || {});
  const pin = wy + COMB1.pin;
  combBar(
    mb,
    xa,
    xa + 17.5 * n,
    Array.from({ length: n }, (_, i) =>
      skip.includes(i) ? null : ((place && place.tx && place.tx[i]) ?? xa + 17.5 * (i + 0.5))
    ).filter(x => x != null),
    pin,
    wz + COMB1.z,
    { tag: 'Шина-гребёнка' }
  );
}
/**
 * The DIN rail 35 × 7.5 of a row (the model `em-rail-35`, tools/sc-pe.py): whole periods of 25 mm with a slot, the rest — a plain strip at both ends, the ends of the sheet. Until the model is loaded — a flat strip.
 * @param {object} mb mesh builder
 * @param {number} xa left end
 * @param {number} xb right end
 * @param {number} zr its axis
 * @param {number} yF the plane of the flanges
 * @param {{cell?: object|null, mode?: string}} o stages (`dinStages`)
 */
export function rail3D(mb, xa, xb, zr, yF, o) {
  const m = libModel('em-rail-35'),
    tag = 'DIN-рейка TS35';
  mb.tag(tag);
  if (!m) return void mb.box(xa, yF, zr - 17.5, xb, yF + 1, zr + 17.5, '#aeb4b8');
  const pitch = libModelInfo('em-rail-35').meta.pitch,
    n = Math.max(0, Math.floor((xb - xa - 4) / pitch)),
    e = (xb - xa - n * pitch) / 2;
  const put = (id, map) => libModelPut(mb, m, [id], map, false, undefined, false, { ownLod: true, tag });
  dinStages(mb, o, s => {
    if (s !== 'near') return void put(s, (x, y, z) => [xa + (x / pitch) * (xb - xa), yF + y, zr + z]);
    mb.surf(surfDesc('metal'));
    for (let i = 0; i < n; i++) put('near', (x, y, z) => [xa + e + pitch * i + x, yF + y, zr + z]);
    for (const x0 of [xa, xb - e]) put('plain', (x, y, z) => [x0 + x * e, yF + y, zr + z]);
    for (const x0 of [xa, xb]) put('cap', (x, y, z) => [x0, yF + y, zr + z]);
    mb.surf(null);
  });
}
/** The slotted cable duct (a catalogue table of slotted ducts of this size: pitch 12.5, tooth 7.5, slot 5, the wall without slots 9.1 mm from the bottom); the wall — an estimate. */
const TRUNKING = { pitch: 12.5, tooth: 7.5, base: 9.1, wall: 1.2 };
/** The cable duct between rows (a setting of the panel): the bottom on the plate, the walls of teeth, the lid over them. */
export function duct3D(mb, xa, xb, zc, yB) {
  const D = TRUNKING,
    c = '#c9cdd1',
    y1 = yB - 1;
  mb.tag('Кабель-канал перфорированный');
  mb.box(xa, y1 - D.wall, zc - 14, xb, y1, zc + 14, c);
  for (const s of [-1, 1]) {
    const z = (a, b) => (s < 0 ? [zc - b, zc - a] : [zc + a, zc + b]),
      [z0, z1] = z(14 - D.wall, 14);
    mb.box(xa, y1 - D.base, z0, xb, y1 - D.wall, z1, c);
    mb.lod('n');
    const n = Math.floor((xb - xa) / D.pitch),
      off = (xb - xa - n * D.pitch + D.pitch - D.tooth) / 2;
    for (let i = 0; i < n; i++) {
      const x = xa + off + i * D.pitch;
      mb.box(x, yB - 42, z0, x + D.tooth, y1 - D.base, z1, '#d5d8dc');
    }
    mb.lod('');
    // the edge of the lid over the teeth
    const [e0, e1] = z(14, 14.5);
    mb.box(xa, yB - 44, e0, xb, yB - 38, e1, '#d5d8dc');
  }
  mb.box(xa, yB - 44, zc - 14.5, xb, yB - 42.8, zc + 14.5, '#d5d8dc');
}
/** Colours of the front of the devices on the drawing (2D): the face, the windows of the clamps, the lever, the plate with the short name of the kind (`short` of its record). */
const DIN_LOOK = { face: '#ffffff', side: '#dfe2e6', lever: '#23272b', acc: '#6f7780' };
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
 * (one per pole), the strip with the short name of the kind, the internal article, the rating, the controls by `look` of the record of the kind (the levers joined on a
 * multi-pole device, the test button of an RCD, cartridges, displays…), the designation and the groups.
 * @param {object} m device of the panel
 * @param {string} k kind
 * @param {number} X left edge, mm of the drawing
 * @param {number} Y top edge (the module is 90 mm high)
 * @param {number} w width, mm
 * @param {string} hc the colour of the kind
 * @param {boolean} on selected
 * @param {string} des designation (QF1…)
 * @param {string} [grp] the groups («гр. 1, 2»)
 * @returns {string}
 */
export function moduleSvg(m, k, X, Y, w, hc, on, des, grp = '', up = false) {
  const poles = modPoles(k, Math.round(w / 17.5)),
    pw = w / poles,
    xm = X + w / 2;
  const q = dinKind(k) || {},
    L = q.look || 'box',
    lk = { ...DIN_LOOK, plate: q.short || '', series: dinArt(m) };
  const lever = q.lev || lk.lever || hc;
  if (L === 'blank')
    return (
      `<rect x="${Number(X + 0.4)}" y="${Number(Y + 18)}" width="${Number(w - 0.8)}" height="54" rx="2" fill="#d8dbdf" stroke="${on ? '#3b78e7' : '#8b939d'}" stroke-width="${on ? 2 : 0.6}"/>` +
      `<text x="${Number(xm)}" y="${Number(Y + 47)}" font-size="3" fill="#5d656f" text-anchor="middle">резерв</text>`
    );
  const rcd = L === 'rcd',
    brk = L === 'brk' || rcd;
  // the poles of the face: a narrow device with two poles (rcbo in one module) has one lever and one plate
  const fp = pw < 12 ? 1 : poles,
    fw = w / fp;
  // the body: a soft shadow, the white body with a thin dark outline, the clamp zones top and bottom
  let s =
    `<rect x="${Number(X + 1)}" y="${Number(Y + 1)}" width="${Number(w - 0.6)}" height="90" rx="2.2" fill="#000000" opacity="0.13"/>` +
    `<rect class="dinbody" x="${Number(X + 0.3)}" y="${Number(Y)}" width="${Number(w - 0.6)}" height="90" rx="2.2" fill="${safeCol(lk.face)}" stroke="${on ? '#3b78e7' : '#3f454c'}" stroke-width="${on ? 2 : 0.5}"/>` +
    `<path d="M${Number(X + 0.6)} ${Number(Y + 18)}H${Number(X + w - 0.6)}M${Number(X + 0.6)} ${Number(Y + 72)}H${Number(X + w - 0.6)}" stroke="#aab0b7" stroke-width="0.35"/>`;
  for (let i = 1; i < poles && L !== 'term' && fp > 1; i++)
    s += `<path d="M${Number(X + pw * i)} ${Number(Y + 1)}V${Number(Y + 89)}" stroke="#c3c8ce" stroke-width="0.3"/>`;
  // the clamps: one big screw in a square window per pole (the centres — Y + 9 and Y + 81, where the wires come)
  if (L !== 'term')
    for (let i = 0; i < poles; i++) {
      const xc = X + pw * (i + 0.5),
        sq = Math.min(13, pw < 12 ? pw - 1.4 : pw - 3.2);
      s += screwSvg(xc, Y + 9, sq, lk.side) + screwSvg(xc, Y + 81, sq, lk.side);
    }
  // the face by the model with the print of the device (em4): the same marks as on the 3D
  const M = (dinModelOf(k, Math.round(w / 8.75) / 2) || { meta: {} }).meta,
    own =
      M.print && (brk ? !!(M.lever && M.print.lev) : !!M.print.face)
        ? dinFaceSvg(m, q, M, { X, Y, w, on: up, lever })
        : '';
  if (own) {
    if (des) s += own + fitText(xm, Y + 70.6, des, 2.8, w - 2.6, 'font-weight="700" fill="#1f2328"');
    else s += own;
    if (grp) s += fitText(xm, Y + 73.6, grp, 2.2, w - 2.6, 'fill="#3a4049"');
    return s;
  }
  // the plate with the maker's name (the colour of the brand): on the first pole of a breaker, across the face of the others
  const plW = brk ? fw : w;
  if (lk.plate && L !== 'term') {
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
        `<rect class="dinlever" x="${Number(xc - lw / 2)}" y="${Number(Y + (up ? 41.6 : 47.4))}" width="${Number(lw)}" height="16.2" rx="1" fill="${safeCol(col)}" stroke="#1f2328" stroke-width="0.3"/>` +
        `<rect x="${Number(xc - lw / 2 + 0.5)}" y="${Number(Y + (up ? 42.2 : 52.2))}" width="${Number(lw - 1)}" height="10.8" rx="0.7" fill="#ffffff" opacity="0.14"/>`;
    }
    if (n > 1)
      v += `<rect x="${Number(x0 + sp / 2 - lw / 2)}" y="${Number(Y + (up ? 53.4 : 47.4))}" width="${Number(sp * (n - 1) + lw)}" height="4.4" rx="1" fill="${safeCol(col)}" stroke="#1f2328" stroke-width="0.3"/>`;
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
    const ch = ma ? 'IΔn ' + ma.trim() : poles >= 3 ? '400 V~' : '230 V~';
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
      s += fitText(
        X + fw / 2,
        Y + (up ? 62.6 : 45.2),
        up ? 'I-ON' : 'O-OFF',
        1.7,
        fw - 4,
        'font-weight="700" fill="#3a4049"'
      );
    }
  } else if (L === 'surge') {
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
  } else if (L === 'meter') {
    s += `<rect x="${Number(X + 4)}" y="${Number(Y + 38)}" width="${Number(w - 8)}" height="13" rx="1" fill="#3b4a3f"/><text x="${Number(xm)}" y="${Number(Y + 47)}" font-size="6.5" fill="#c8e0c0" text-anchor="middle" font-family="monospace">00123.7</text><circle cx="${Number(X + 8)}" cy="${Number(Y + 57)}" r="1.6" fill="#e44b3c"/>`;
  } else if (L === 'relay') {
    // the voltage relay: the display «230» and the buttons T + ≡ −
    s += `<rect x="${Number(X + 2.4)}" y="${Number(Y + 29)}" width="${Number(w - 4.8)}" height="13" rx="0.8" fill="#dfe5d8" stroke="#7b838c" stroke-width="0.35"/><text x="${Number(xm)}" y="${Number(Y + 39.4)}" font-size="9" fill="#59606a" text-anchor="middle" font-family="monospace">230</text>`;
    const bl = ['T', '+', '≡', '−'],
      nb = Math.max(2, Math.min(4, Math.floor((w - 3) / 7)));
    for (let i = 0; i < nb; i++) {
      const xc = X + ((i + 0.5) * w) / nb;
      s += `<rect x="${Number(xc - 2.4)}" y="${Number(Y + 46)}" width="4.8" height="4.8" rx="0.6" fill="#f4f5f6" stroke="#59616a" stroke-width="0.35"/><text x="${Number(xc)}" y="${Number(Y + 49.6)}" font-size="3.4" font-weight="700" text-anchor="middle" fill="#2b2f35">${esc(bl[i])}</text>`;
    }
    rY = r ? Y + 58 : null;
  } else if (L === 'screen') {
    const scr = q.col || '#5b7fa0';
    s += `<rect x="${Number(X + 3)}" y="${Number(Y + 38)}" width="${Number(w - 6)}" height="11" rx="1" fill="${safeCol(scr)}"/>`;
    const nb = Math.max(2, Math.min(4, Math.round(w / 9)));
    for (let i = 0; i < nb; i++)
      s += `<circle cx="${Number(X + ((i + 0.5) * w) / nb)}" cy="${Number(Y + 57)}" r="2.3" fill="${'#2b2f35'}"/>`;
  } else if (L === 'cont')
    s += `<rect x="${Number(X + 2.5)}" y="${Number(Y + 37)}" width="${Number(w - 5)}" height="24" rx="2" fill="#a8b6c4"/><rect x="${Number(xm - 3)}" y="${Number(Y + 52)}" width="6" height="7" fill="#2b2f35"/>`;
  else if (L === 'knob')
    s += `<circle cx="${Number(xm)}" cy="${Number(Y + 50)}" r="7.5" fill="#2b2f35"/><line x1="${Number(xm)}" y1="${Number(Y + 43.5)}" x2="${Number(xm)}" y2="${Number(Y + 47.5)}" stroke="#f7f7f5" stroke-width="1"/>`;
  else if (L === 'lever1') s += lev(xm - pw / 2, xm + pw / 2, lever, 1);
  else if (L === 'socket')
    s += `<circle cx="${Number(xm)}" cy="${Number(Y + 50)}" r="12" fill="#f4f5f6" stroke="#59616a" stroke-width="0.6"/><circle cx="${Number(xm - 7.5)}" cy="${Number(Y + 50)}" r="2" fill="#2b2f35"/><circle cx="${Number(xm + 7.5)}" cy="${Number(Y + 50)}" r="2" fill="#2b2f35"/>`;
  else if (L === 'lamp') {
    // the phase lamps: yellow, green, red
    const ls = Math.max(4, Math.min(9, w - 6));
    ['#f2d230', '#3fbf6a', '#e44b3c'].forEach(
      (c, i) =>
        (s += `<rect class="dinlamp" x="${Number(xm - ls / 2)}" y="${Number(Y + 38 + i * 8.4)}" width="${Number(ls)}" height="6.4" rx="0.6" fill="${safeCol(c)}" stroke="#2b2f35" stroke-width="0.3"/>`)
    );
    rY = null;
  } else if (L === 'psu') {
    for (let y = Y + 38; y < Y + 62; y += 4)
      s += `<rect x="${Number(X + 3)}" y="${Number(y)}" width="${Number(w - 6)}" height="1.6" fill="#b9bec4"/>`;
    s += `<circle cx="${Number(X + w - 5)}" cy="${Number(Y + 34)}" r="1.6" fill="#3fbf6a"/>`;
  } else if (L === 'cross')
    ['#7a4a24', '#1e1f22', '#8c9095', '#2f6fd6'].forEach(
      (c, i) =>
        (s += `<rect x="${Number(X + 2)}" y="${Number(Y + 37 + i * 6.8)}" width="${Number(w - 4)}" height="4.6" rx="1" fill="${safeCol(c)}"/>`)
    );
  else if (L === 'term')
    for (let i = 0; i < Math.max(1, Math.round(w / 6)); i++)
      s += `<rect x="${Number(X + 0.6 + i * 5.8)}" y="${Number(Y + 21)}" width="5" height="48" rx="1" fill="${i === 2 || q.p === 'PE' ? '#b9c22e' : '#aeb3b8'}"/>`;
  // the series (other kinds), the rating, the designation and the groups
  if (!brk && lk.series && L !== 'term' && L !== 'relay')
    s += fitText(xm, Y + 28.6, lk.series, 2.3, w - 3.4, 'fill="#3a4049"');
  if (r && rY && L !== 'term') s += fitText(xm, rY, r, w < 20 ? 4.4 : 5.2, w - 3, 'font-weight="700" fill="#1f2328"');
  if (des && L !== 'term') s += fitText(xm, Y + 67.8, des, 3, w - 2.6, 'font-weight="700" fill="#1f2328"');
  if (grp && L !== 'term') s += fitText(xm, Y + 71.2, grp, 2.4, w - 2.6, 'fill="#3a4049"');
  return s;
}
/** The text in the box of a scheme that has no contact of its own. */
const SCH_T = {
  rcd: 'IΔ',
  rcbo: 'IΔ',
  afd: 'AFD',
  volt: 'U<>',
  spd: 'U',
  wh: 'Wh',
  psu: '~/=',
  lamp: '⊗',
  socket: '⏚',
  trafo: 'TV',
  amp: 'I>',
  ct: 'TA',
  bars: '≡',
  box: ''
};
/**
 * The scheme of a kind for its properties: the clamps on top and at the bottom with their marks, the symbol of a pole between them, the box of the release (IΔ, AFD…).
 * @param {string} k kind
 * @returns {string} SVG, '' without a scheme
 */
export function dinSchemeSvg(k) {
  const q = dinKind(k),
    sc = q && q.sch;
  if (!sc) return '';
  const T = sc[1] ? sc[1].split(' ') : [],
    B = sc[2] ? sc[2].split(' ') : [],
    n = Math.max(T.length, B.length, 1),
    W = n * 15,
    sym = SCH[{ rcbo: 'brk', afd: 'brk', rcd: 'sw' }[sc[0]] || sc[0]],
    tx = SCH_T[sc[0]];
  const x = (i, m) => ((i + 0.5) * W) / Math.max(1, m);
  const cl = (L, y, ty) =>
    L.map(
      (t, i) =>
        `<circle cx="${Number(x(i, L.length))}" cy="${Number(y)}" r="1.3" fill="#ffffff" stroke="#2b2f35" stroke-width="0.6"/><text x="${Number(x(i, L.length))}" y="${Number(ty)}" font-size="4.4" text-anchor="middle" fill="#1f2328">${esc(t)}</text>`
    ).join('');
  let s = cl(T, 8, 4.8) + cl(B, 40, 47.6);
  if (sym) {
    const m = Math.min(T.length || 9, B.length || 9);
    for (let i = 0; i < m; i++)
      s += `<path d="${esc(sym)}" transform="translate(${Number(x(i, m) - 5)},14)" fill="none" stroke="#1f2328" stroke-width="0.7"/><path d="M${Number(x(i, m))} 9.3V14M${Number(x(i, m))} 34V38.7" stroke="#1f2328" stroke-width="0.7"/>`;
    if (tx)
      s += `<rect x="${Number(W + 2)}" y="18" width="14" height="12" fill="none" stroke="#1f2328" stroke-width="0.7"/><text x="${Number(W + 9)}" y="26" font-size="5" text-anchor="middle" fill="#1f2328">${esc(tx)}</text><path d="M4 24H${Number(W + 2)}" stroke="#1f2328" stroke-width="0.5" stroke-dasharray="2 1.4"/>`;
  } else {
    s += `<rect x="3" y="14" width="${Number(W - 6)}" height="20" fill="none" stroke="#1f2328" stroke-width="0.7"/><text x="${Number(W / 2)}" y="26.5" font-size="6" text-anchor="middle" fill="#1f2328">${esc(tx || '')}</text>`;
    for (const [L, a, b] of [
      [T, 9.3, 14],
      [B, 34, 38.7]
    ])
      L.forEach(
        (_, i) =>
          (s += `<path d="M${Number(x(i, L.length))} ${Number(a)}V${Number(b)}" stroke="#1f2328" stroke-width="0.7"/>`)
      );
  }
  const vw = W + (sym && tx ? 18 : 0);
  return (
    `<svg class="dinsch" viewBox="0 0 ${Number(vw)} 50" style="max-width:100%;width:${Number(Math.min(260, vw * 2.2))}px" role="img" aria-label="${esc('Схема: ' + q.n)}" font-family="Arial, Helvetica, sans-serif">` +
    s +
    `</svg>`
  );
}
