/**
 * blocks/electrical/comb-n
 *
 * The blue comb bus N and the feed-in terminals of the combs (TASK-ph1, the sample of the owner `use-3pn.jpg`: «Системы 3P+N» — the
 * white comb BS9 3/12 of the phases, the blue BS9 1/12 NA of N over it, the feed-in terminals «Feed-in 25-30 3P» on the phase comb and
 * «Feed-in 25-15 1P» on the comb N). The library has no models of them: they are drawn by the programme (3D and the front drawing) until
 * the owner sends models.
 * Sizes: the pitch of the poles 17.5 mm (BS9 1/12 NA, 2CSL910011R1012 — 12 poles, length 210 mm, RS datasheet); the section 10 mm²
 * (BS9-3/12, Onninen). The sections of the bar N, the pins and the feed-in terminals — ПРОМЕР по use-3pn.jpg (no numbers found in the
 * makers' documents, see «База знаний Контур/10 Производители/Шина-гребёнка N и вводные клеммы Feed-in (ABB BS9, промер).md»).
 * - the comb N lies behind and above the phase comb (over the bodies of the breakers, its top not higher than the housing of a 3P comb),
 *   its pins just behind the housing of the phase comb (y + 3.2 from the axis of the windows) go down into the windows of the poles N; the
 *   phase comb has no tooth there (`comb3D` skip);
 * - a feed-in terminal sits on the comb over the first pole of a phase (the end of the wire that feeds the comb, «Ввод на гребёнку:
 *   клемма»): the wire enters it from above.
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { esc } from '../uikit/index.js';
import { COMB1, combBar, dinTerminals } from './din-modules.js';

/**
 * The sizes of the comb N and of the feed-in terminals, mm. ПРОМЕР по use-3pn.jpg (a picture: ±30 %), the pitch — BS9 1/12 NA.
 * barY × barZ — the section of the bar N, pinY — the offset of its pins behind the axis of the windows, pinW × pinT — the section of a
 * pin, pinDown — how deep a pin goes below the face of the windows; fiX × fiY ×
 * fiZ — the body of a feed-in terminal, fiPin — its pin below the body; bot3 / bot1 — the bottom of the bar N above the face of the windows
 * under a 3P / 1P comb: over the top of the bodies of the breakers (45 mm above the axis of the rail), the top of the bar under 3P is the
 * top of the housing of the phase comb (the bar stays out of the cable duct above the row).
 */
const COMBN = {
  pitch: 17.5,
  poles: 12,
  mm2: 10,
  bot3: 8.2,
  bot1: 4.7,
  fiX: 12,
  fiY: 14,
  fiZ: 12,
  fiPin: 12
};
/** Colours: the bar N (blue, like the sample), the copper of the pins, the body and the screw of a feed-in terminal. */
const CN_COL = { bar: '#1f7fd6', pin: '#c98a4a', fi: '#ecebe6', screw: '#9aa1a9' };
/** Top of the housing of the phase comb above the face of the windows: 3P (EKF PIN, 13.5 + 0.4) / 1P (the model, 4.3). */
const combTop = ph => (ph === 3 ? 13.9 : COMB1.z + COMB1.h);
/** Bottom of the bar N above the face of the windows. */
const barBot = ph => (ph === 3 ? COMBN.bot3 : COMBN.bot1);
/**
 * The axis of the windows under a comb (the place `comb3D` lays the comb on): the depth of the windows of the first device of the run, the highest top of its devices —
 * the comb lies on the tallest one, the teeth are long enough for the others; without the ports of the model — the ordinary breaker (17 mm from the rail, 40.4 mm above its axis).
 * @param {string|string[]} kinds kinds of the devices of the run
 * @param {number} xa start of the run (3D x)
 * @param {number} zr axis of the rail (3D z)
 * @param {number} yM front plane of the row
 * @param {1|3} [ph] phases of the comb
 * @param {number[]} [ws] widths of the devices, modules
 * @returns {{wy: number, wz: number}}
 */
export function combWin(kinds, xa, zr, yM, ph = 1, ws = []) {
  let wy = null,
    wz = -Infinity;
  [].concat(kinds || []).forEach((k, i) => {
    const win = dinTerminals(k, xa, (ws[i] || 1) * 17.5, zr, yM),
      t = win && win[0] && win[0].t;
    if (!t) return;
    if (wy == null) wy = t.y;
    wz = Math.max(wz, t.z);
  });
  return wy == null ? { wy: yM + 70 - 17, wz: zr + 40.4 } : { wy, wz };
}
/**
 * The box of the bar N over a run a…b (3D; for the clash check of the wires, `panelBoxes`).
 * @returns {{lo: number[], hi: number[]}}
 */
export function combNBox(a, b, wy, wz, ph) {
  const z = wz + barBot(ph),
    y = wy + COMB1.pin + nShift(ph);
  return { lo: [a + 1, y - COMB1.front, z], hi: [b - 1, y + COMB1.back, z + COMB1.h] };
}
/** The housing of the comb N over a 3P comb stands behind its housing (15.5 mm wide, 2 mm behind the axis of the windows). */
const nShift = ph => (ph === 3 ? 1.1 : 0);
/** The top of the combs of a run above the face of the windows (the ducts between the rows stand clear of it). */
export const combsTop = (ph, n) => Math.max(ph === 3 ? combTop(3) : COMB1.z + COMB1.h, n ? barBot(ph) + COMB1.h : 0);
/**
 * The blue comb N over a run a…b: the bar above the phase comb and a pin down into every pole N (xs — the x of the poles, 3D).
 * @param {object} mb mesh builder
 * @returns {number} the number of the pins
 */
export function combN3D(mb, a, b, xs, wy, wz, ph) {
  const z = wz + barBot(ph);
  combBar(mb, a, b, xs, wy + COMB1.pin, z, {
    tag: 'Шина-гребёнка N (синяя)',
    col: CN_COL.bar,
    down: barBot(ph) - COMB1.z,
    shift: nShift(ph)
  });
  return xs.length;
}
/**
 * The body of a feed-in terminal over the pole x (3D), in front of the axis of the windows: on the phase comb — on its housing, on the comb N —
 * above its bar (the pin reaches back to the bar).
 * @returns {{lo: number[], hi: number[]}}
 */
export function feedInBox(x, wy, wz, ph, onN) {
  const C = COMBN;
  const zb = onN ? combNBox(x - 10, x + 10, wy, wz, ph).hi[2] + 1 : wz + combTop(ph) + 1;
  // the body in front of the axis of the windows (over the housing of the phase comb): behind it the lanes of the cable duct run
  const y0 = wy - C.fiY;
  return { lo: [x - C.fiX / 2, y0, zb], hi: [x + C.fiX / 2, y0 + C.fiY, zb + C.fiZ] };
}
/**
 * A feed-in terminal over the pole x (3D): on the phase comb (in front of the bar N) or on the bar N (`onN`); the body with the screw on
 * top, the pin down into the window beside the tooth.
 * @param {object} mb mesh builder
 * @param {boolean} onN the terminal of the comb N
 */
export function feedIn3D(mb, x, wy, wz, ph, onN) {
  const C = COMBN;
  const B = feedInBox(x, wy, wz, ph, onN),
    zb = B.lo[2],
    y0 = B.lo[1];
  mb.tag(onN ? 'Клемма вводная Feed-in 1P (N)' : 'Клемма вводная Feed-in');
  mb.box(x - C.fiX / 2, y0, zb, x + C.fiX / 2, y0 + C.fiY, zb + C.fiZ, CN_COL.fi);
  mb.cyl(x, y0 + 3.5, zb + C.fiZ, zb + C.fiZ + 1, 2.6, CN_COL.screw, 12);
  const yp = onN ? wy + COMB1.pin : y0 + C.fiY / 2;
  if (onN) mb.box(x - 1.5, y0 + C.fiY - 3, zb - 1.5, x + 1.5, yp + 1.5, zb, CN_COL.pin);
  mb.box(x - 1.5, yp - 1.5, zb - C.fiPin, x + 1.5, yp + 1.5, zb, CN_COL.pin);
}
/**
 * The comb N on the front drawing: a blue strip of `h` mm with its top at y, the teeth down to the clamps of the poles N.
 * @param {number} a start of the run (x of the drawing)
 * @param {number} b end of the run
 * @param {number[]} xs x of the poles N (the drawing)
 * @param {number} y top of the strip
 * @param {number} yt the lower end of the teeth
 * @returns {string} SVG
 */
export function combNSvg(a, b, xs, y, yt) {
  let s = `<g class="pncombn"><rect x="${Number(a + 0.6)}" y="${Number(y)}" width="${Number(b - a - 1.2)}" height="3.4" rx="0.8" fill="${safeCol(CN_COL.bar)}" stroke="#0f4f8a" stroke-width="0.4"/>`;
  for (const x of xs)
    s += `<line x1="${Number(x)}" y1="${Number(y + 3.4)}" x2="${Number(x)}" y2="${Number(yt)}" stroke="#0f4f8a" stroke-width="0.8"/>`;
  return (
    s +
    `<text x="${Number(a + 1.6)}" y="${Number(y + 2.6)}" font-size="2.6" font-weight="700" fill="#ffffff">N</text></g>`
  );
}
/**
 * A feed-in terminal on the front drawing: the body (12 mm wide) with the screw, its bottom at y.
 * @param {number} x the pole
 * @param {number} y bottom of the body (on the comb)
 * @param {string} t the text (L1…L3, N)
 * @returns {string} SVG
 */
export function feedInSvg(x, y, t) {
  const w = COMBN.fiX,
    h = 9;
  return `<g class="pnfeed"><rect x="${Number(x - w / 2)}" y="${Number(y - h)}" width="${Number(w)}" height="${Number(h)}" rx="1.2" fill="${safeCol(CN_COL.fi)}" stroke="#5d656f" stroke-width="0.5"/><circle cx="${Number(x)}" cy="${Number(y - h + 3.2)}" r="2" fill="${safeCol(CN_COL.screw)}" stroke="#4a5058" stroke-width="0.35"/><line x1="${Number(x - 1.3)}" y1="${Number(y - h + 3.2)}" x2="${Number(x + 1.3)}" y2="${Number(y - h + 3.2)}" stroke="#4a5058" stroke-width="0.4"/><text x="${Number(x)}" y="${Number(y - 0.9)}" font-size="2.4" text-anchor="middle" fill="#2b2f35">${esc(t)}</text></g>`;
}
/**
 * The comb N and the feed-in terminals in the list of parts: pieces of 12 poles (BS9 1/12 NA) for the runs; terminals 3P on the 3P combs,
 * 1P on the single-phase combs and on the combs N.
 * @param {number[]} polesN poles of the runs that have the comb N
 * @param {{p3: number, p1: number}} fi the feed-in terminals (0 — the wire goes to the first breaker)
 * @returns {{key: string, name: string, q: number}[]}
 */
export function combNSpec(polesN, fi) {
  const out = [];
  const n = polesN.reduce((s, p) => s + Math.ceil(p / COMBN.poles), 0);
  if (n)
    out.push({
      key: 'combN',
      name: `Шина-гребёнка N (синяя) 1P, ${COMBN.poles} полюсов, шаг 17,5 мм, ${COMBN.mm2} мм², ЭМ-ГР-N, отрезки ${polesN.join(' + ')} полюс.`,
      q: n
    });
  if (fi.p3)
    out.push({
      key: 'feed3',
      name: 'Клемма вводная на шину-гребёнку 3P, до 25 мм²',
      q: fi.p3
    });
  if (fi.p1)
    out.push({
      key: 'feed1',
      name: 'Клемма вводная на шину-гребёнку 1P, до 25 мм²',
      q: fi.p1
    });
  return out;
}
