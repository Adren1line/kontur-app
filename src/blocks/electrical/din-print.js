/**
 * blocks/electrical/din-print
 *
 * The print on the face of a device of the panel (em4): what a real device carries — the rating, the voltage, the breaking capacity in a frame, the sign of the type, the scheme with the numbers
 * of the clamps, the internal article. One list of marks in mm goes to the texture of the 3D (`core/surface` kind «print») and to the drawing of the front (`dinPrintSvg`).
 * The numbers come from the device (its rating, `sch`) and from `mk` of its kind (the data of the sample); what is not known is not printed. No maker, logo or conformity signs.
 *
 * The frame of a model: x along the rail, z up; a mark: x, y down from the top of the print (`meta.print.z`).
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { PRINT_INK, PRINT_NARROW } from '../../core/surface.js';
import { esc } from '../uikit/index.js';
import { dinArt } from './index.js';

/** The symbols of the schemes by the first item of `sch`: what stands between the clamps of a pole — a path in a box 10 × 20 (0, 0 — its top). */
export const SCH = {
  brk: 'M5 0V5M3.5 3.5L6.5 6.5M3.5 6.5L6.5 3.5M1.5 7.5L5 14V20',
  sw: 'M5 0V5M3.4 5H6.6M1.5 7.5L5 14V20',
  chg: 'M5 0V6L2 13V20M8 13V20',
  coil: 'M5 0V6M2 6H8V14H2ZM5 14V20',
  term: 'M5 0V8M5 12V20M5 8A2 2 0 1 0 5 12A2 2 0 1 0 5 8'
};
/** The colour under the print when it is dark (the ink is light there), '' — a light one; at — the place: 's' the strips at the clamps (the body), 'f' the face. */
export function printDark(M, at) {
  const c = ((M.print || {}).col || {})[at] || '';
  return /^#[0-7]/.test(c) ? c : '';
}
/** Width of a text of the print, mm (Arial by eye: 0.56 of the size of a capital × 1.4). */
const tw = (t, h) =>
  [...String(t)].reduce((a, c) => a + (/[ .,/|1Il]/.test(c) ? 0.4 : /[MWМШ]/.test(c) ? 1.15 : 0.78), 0) *
  h *
  PRINT_NARROW;
/** The light print on the dark lever. */
const LIGHT = '#dfe2e4';

/** A list of marks with the origin of the model (z up). */
class Marks {
  constructor(z1) {
    this.z1 = z1;
    this.L = [];
  }
  text(x, z, h, t, o = {}) {
    this.L.push([
      't',
      +x.toFixed(2),
      +(this.z1 - z).toFixed(2),
      h,
      String(t),
      o.b ? 1 : 0,
      o.a || 0,
      o.c || this.ink || 0
    ]);
    return tw(t, h);
  }
  line(w, ...p) {
    this.L.push([this.ink ? 'L' : 'l', w, ...p.map((v, i) => +(i % 2 ? this.z1 - v : v).toFixed(2))]);
  }
  frame(w, x, z, a, b) {
    this.L.push(['r', w, +x.toFixed(2), +(this.z1 - z).toFixed(2), a, b]);
  }
  field(x, z, a, b, c) {
    this.L.push(['f', +x.toFixed(2), +(this.z1 - z).toFixed(2), a, b, c]);
  }
  /** A text in a frame (the breaking capacity, the class of limitation); returns the width of the frame. */
  boxed(x, z, h, t) {
    const w = +(tw(t, h) + h * 0.7).toFixed(2);
    this.frame(0.14, x, z + h * 1.35, w, +(h * 1.7).toFixed(2));
    this.text(x + w / 2, z, h, t, { a: 0.5 });
    return w;
  }
  /** The sign of the type of the residual current: AC — a sine, A — a sine and a pulse line. */
  rcType(x, z, t) {
    this.frame(0.14, x, z + 1.9, 3.4, 2.2);
    const s = [];
    for (let i = 0; i <= 12; i++)
      s.push(x + 0.5 + i * 0.2, z + (t === 'A' ? 1.15 : 0.8) + 0.55 * Math.sin((i / 12) * 2 * Math.PI));
    this.line(0.16, ...s);
    if (t === 'A')
      this.line(
        0.16,
        x + 0.5,
        z + 0.1,
        x + 1.1,
        z + 0.1,
        x + 1.4,
        z + 0.45,
        x + 1.7,
        z + 0.1,
        x + 2.3,
        z + 0.1,
        x + 2.6,
        z + 0.45,
        x + 2.9,
        z + 0.1
      );
  }
  /**
   * The scheme: a contact per pole (a breaker — the cross of the releases), the dashed link, the core of the residual current with its coil.
   * @param {number} x left pole, z top, p the pitch of the poles, h the height
   */
  scheme(x, z, p, h, top, bot, brk, rc) {
    const n = Math.max(top.length, bot.length),
      k = h / 20,
      w = 0.17;
    for (let i = 0; i < n; i++) {
      const a = x + i * p,
        N = top[i] === 'N';
      this.line(w, a, z, a, z - 5 * k);
      if (brk && !N) {
        this.line(w, a - 1.3 * k, z - 3 * k, a + 1.3 * k, z - 5.6 * k);
        this.line(w, a + 1.3 * k, z - 3 * k, a - 1.3 * k, z - 5.6 * k);
      }
      this.line(w, a - 1.2 * k, z - 6.6 * k, a + 1.2 * k, z - 6.6 * k);
      this.line(w, a, z - 5 * k, a, z - 6.6 * k);
      this.line(w, a - 3 * k, z - 7.6 * k, a, z - 12 * k, a, z - 20 * k);
      this.text(a + 0.45, z - 1.1, 1.15, top[i] || '');
      this.text(a + 0.45, z - h, 1.15, bot[i] || '');
    }
    const x1 = x + (n - 1) * p;
    if (n > 1 || rc)
      for (let a = x - 1.5 * k; a < (rc ? x1 + 3.2 * k : x1 - 1.5 * k); a += 1.1)
        this.line(0.12, a, z - 9.8 * k, Math.min(a + 0.6, rc ? x1 + 3.2 * k : x1 - 1.5 * k), z - 9.8 * k);
    if (!rc) return;
    const y = z - 15 * k,
      r = 1.4 * k;
    const O = [];
    for (let a = 0; a <= 360; a += 30)
      O.push(
        (a > 90 && a < 270 ? x - 1.1 * k : x1 + 1.1 * k) + r * Math.cos((a * Math.PI) / 180),
        y + r * Math.sin((a * Math.PI) / 180)
      );
    this.line(w, ...O);
    this.frame(w, x1 + 3.2 * k, z - 7.4 * k, +(4.4 * k).toFixed(2), +(5 * k).toFixed(2));
    this.text(x1 + 5.4 * k, z - 10.9 * k, +(1.9 * k).toFixed(2), 'IΔ', { a: 0.5 });
    this.line(w, x1 + 1.1 * k + r, y, x1 + 5.4 * k, y, x1 + 5.4 * k, z - 12.4 * k);
  }
}
/** The positions on the drum of the lever at the places of the model: O·OFF is seen over the lever that is down, I·ON — under the lever that is up; both are in the picture, the model shows its state. */
const drumMarks = (M, P) => {
  for (const [x0, z0, , x1, z1, , c] of P.q)
    if (c === 'on' || c === 'off') {
      const h = +Math.min(1.05, (z1 - z0) * 0.6).toFixed(2);
      // the field goes past the edge of its place: no light edge of the paper in the smaller copies of the picture
      M.field(x0 - 0.6, z1 + 0.3, +(x1 - x0 + 1.2).toFixed(2), +(z1 - z0 + 0.6).toFixed(2), '#4b5158');
      M.text((x0 + x1) / 2, (z0 + z1) / 2 - h / 2, h, c === 'on' ? 'I·ON' : 'O·OFF', { a: 0.5, b: 1, c: LIGHT });
    }
};
/** A residual current in mA for the print, from the record value (A or mA). */
const mA = r => (String(r || '').split('/')[1] || '').replace(/[^\d]/g, '');

/** What is printed on a circuit breaker. */
function brkPrint(M, m, q, w) {
  const mk = q.mk || {},
    [top, bot] = q.sch.slice(1).map(s => s.split(' ')),
    n = top.length,
    p = w / n;
  for (let i = 0; i < n; i++) {
    M.text(p * i + 1.6, 26.2, 1.7, top[i]);
    M.text(p * i + 1.6, -27.4, 1.7, bot[i]);
  }
  const r = String(m.r || '').trim();
  M.text(1.7, 15.6, 3, r, { b: 1 });
  M.line(0.14, 1.7, 13.9, n > 1 ? 15.6 : 9.4, 13.9);
  if (mk.ue) M.text(1.7, 11.2, 1.55, mk.ue + ' V~');
  if (mk.icn) {
    const a = M.boxed(1.8, 7.9, 1.35, mk.icn);
    if (mk.cls) M.boxed(1.8 + a, 7.9, 1.35, mk.cls);
  }
  if (n === 1) M.scheme(13.1, 18.4, 5, 13.6, top, bot, true);
  else M.scheme(p + (n > 2 ? 3.6 : 4.6), 18.4, n > 2 ? 4.3 : 6.2, 14, top, bot, true);
  M.text(1.7, 0.2, 1, dinArt(m));
  // the strip under the lever: between the handle and the edge of the neck
  M.text(1.7, -20.1, 1.45, r, { b: 1 });
  if (mk.icn) {
    const a = M.boxed(w - 7.2, -19.9, 0.95, mk.icn);
    if (mk.cls) M.boxed(w - 7.2 + a, -19.9, 0.95, mk.cls);
  }
}
/** The marks of a residual current device common to both kinds: the current, the voltage, the type. */
function rcLines(M, x, z, m, mk) {
  M.text(x, z, 1.55, `IΔn ${mA(m.r)} mA`);
  if (mk.ue) M.text(x, z - 2.7, 1.55, mk.ue + ' V~' + (mk.hz ? `  ${mk.hz} Hz` : ''));
  if (mk.rc) {
    M.rcType(x + 0.1, z - 6.3, mk.rc);
    M.text(x + 4.2, z - 6, 1.35, mk.rc);
  }
}
const TEST_TXT = 'Проверять регулярно';
/** What is printed on a residual current circuit breaker. */
function rcdPrint(M, m, q, w) {
  const mk = q.mk || {},
    [top, bot] = q.sch.slice(1).map(s => s.split(' ')),
    n = top.length,
    p = w / n;
  top.forEach((t, i) => M.text(p * i + 0.8, 25.6, 1.7, t));
  M.text(10.95, 13.6, 2.9, 'T', { a: 0.5 });
  M.text(11, 8.3, 0.95, TEST_TXT, { a: 0.5 });
  M.text(
    22,
    16.1,
    3,
    String(m.r || '')
      .split('/')[0]
      .replace('А', 'A')
      .trim(),
    { b: 1 }
  );
  M.line(0.14, 22, 14.4, w - 1.8, 14.4);
  rcLines(M, 22, 11.7, m, mk);
  M.scheme(n > 2 ? 26 : 24, 3, n > 2 ? 6 : 4.4, 15.4, top, bot, false, true);
  M.text(22, -15.8, 1, dinArt(m));
  // the cover of the lower clamps: the sign of the voltage, the arrow, the numbers of the clamps
  const c = w / 2;
  M.line(0.4, c - 10.6, -35.6, c - 7, -29.4, c - 3.4, -35.6, c - 10.6, -35.6);
  M.line(0.35, c - 6.6, -31.2, c - 7.5, -33, c - 6.5, -33, c - 7.3, -34.9);
  M.line(0.5, c + 7, -35.6, c + 7, -30);
  M.line(0.5, c + 5, -32, c + 7, -29.8, c + 9, -32);
  bot.forEach((t, i) => M.text(p * i + (i ? p - 3.6 : 3), -30.4, 1.6, t));
}
/** What is printed on a breaker with the residual current protection of two modules. */
function rcboPrint(M, m, q, w) {
  const mk = q.mk || {},
    [top, bot] = q.sch.slice(1).map(s => s.split(' '));
  M.text(4, 25.6, 1.7, top[0]);
  M.text(12.5, 25.6, 1.7, top[1]);
  M.text(20.2, -23.9, 1.5, bot[0]);
  M.text(33.2, -23.9, 1.5, bot[1]);
  const r = String(m.r || '')
    .split('/')[0]
    .trim();
  for (const z of [14.4, 2.2]) M.line(0.1, 0.5, z, 35.5, z);
  M.text(1.8, 16.2, 3, r, { b: 1 });
  rcLines(M, 1.8, 11.9, m, mk);
  M.scheme(20.6, 12, 4.4, 9.3, top, bot, true, true);
  M.text(26.6, 17.05, 1.9, 'T', { a: 0.5 });
  M.text(26.6, 12.9, 0.95, TEST_TXT, { a: 0.5 });
  M.text(1.8, 0.2, 1, dinArt(m));
  M.text(1.8, -19.4, 1.6, r, { b: 1 });
  M.text(10, -19.4, 1.5, mA(m.r) + ' mA', { b: 1 });
}
/** The paths of the symbols of a scheme (`SCH`, a box 10 × 20) as lines for the print: M, L, H, V; an arc — by its chord points. */
function symbol(M, d, x, z, k, w = 0.17) {
  let p = [],
    X = 0,
    Y = 0;
  const flush = () => {
    if (p.length > 3) M.line(w, ...p.map((v, i) => (i % 2 ? z - v * k : x + v * k)));
    p = [];
  };
  for (const [, c, a] of d.matchAll(/([MLHVAZ])([^MLHVAZ]*)/g)) {
    const n = (a.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'M') {
      flush();
      [X, Y] = n;
      p = [X, Y];
      n.splice(0, 2);
    }
    if (c === 'H') p.push((X = n[0]), Y);
    else if (c === 'V') p.push(X, (Y = n[0]));
    else if (c === 'Z') p.push(p[0], p[1]);
    else if (c === 'A') {
      // a semicircle or a wide arc: over its middle point
      const [r, , , , sw, x2, y2] = n,
        mx = (X + x2) / 2,
        my = (Y + y2) / 2,
        l = Math.hypot(x2 - X, y2 - Y) || 1,
        s = sw ? 1 : -1;
      for (const t of [0.15, 0.5, 0.85]) {
        const h = r * Math.sin(Math.PI * t) * s;
        p.push(mx + (x2 - X) * (t - 0.5) + ((y2 - Y) / l) * h, my + (y2 - Y) * (t - 0.5) - ((x2 - X) / l) * h);
      }
      p.push((X = x2), (Y = y2));
    } else for (let i = 0; i + 1 < n.length; i += 2) p.push((X = n[i]), (Y = n[i + 1]));
  }
  flush();
}
/** The numbers of the clamps along a strip at the clamps: the tokens of `sch` over the width, at their size or smaller. */
function clampRow(M, str, w, q, strip) {
  const T = str.split(' ').filter(Boolean);
  if (!T.length || !strip) return;
  const p = (w - 1.4) / T.length,
    h = Math.min(1.5, strip[1] - strip[0] - 0.7, ...T.map(t => (p * 0.92) / tw(t, 1)));
  if (h < 0.55) return;
  T.forEach((t, i) => M.text(0.7 + p * (i + 0.5), (strip[0] + strip[1]) / 2 - h * 0.5, +h.toFixed(2), t, { a: 0.5 }));
}
/**
 * What is printed on any other device: on its face — the rating (or the short name of the kind), what it is, the scheme and the internal article, as much as the free place of the face takes;
 * the marks of the clamps — on the strips at them.
 */
function boxPrint(M, m, q, w, P) {
  const [sym, top = '', bot = ''] = q.sch || [];
  // the paper under a place takes the dark colour of the body, the ink is light there
  const paper = (at, a) => {
    const d = a && printDark({ print: P }, at);
    M.ink = d ? LIGHT : 0;
    if (d) M.field(a[0] - 0.5, a[3] + 0.5, a[2] - a[0] + 1, a[3] - a[1] + 1, d);
  };
  for (const [str, a] of [
    [top, P.t],
    [bot, P.b]
  ]) {
    paper('s', a && [0, a[0], w, a[1]]);
    clampRow(M, str, w, q, a);
  }
  paper('f', P.f);
  if (!P.f) return;
  const [x0, z0, x1, z1] = P.f,
    W = x1 - x0 - 1,
    H = z1 - z0,
    x = x0 + 0.5,
    fit = (t, h, max) => Math.min(h, (max * 0.92) / tw(t, 1));
  const [r, r2 = ''] = String(m.r || '')
      .split('/')
      .map(t => t.trim()),
    big = r || q.lab || q.short || '',
    art = dinArt(m),
    d = SCH[sym],
    // the scheme at the right of the face when it is wide enough, else under the text
    side = d && W > 15 && H > 11,
    low = d && !side && H > 17;
  const wt = side ? W - 8.4 : W;
  let z = z1 - 0.6;
  if (big) {
    const h = fit(big, Math.min(2.9, H * 0.22), wt);
    M.text(x, (z -= h), +h.toFixed(2), big, { b: 1 });
    z -= 1;
    if (H > 9) M.line(0.14, x, z, x + wt, z);
    z -= 0.9;
  }
  const lines = [q.n, r2 ? 'IΔn ' + mA(m.r) + ' mA' : '', ...(q.mk && q.mk.ue ? [q.mk.ue + ' V~'] : [])].filter(
    Boolean
  );
  for (const t of lines) {
    const h = fit(t, 1.5, wt);
    if (z - h < z0 + 2.2 || h < 0.6) continue;
    M.text(x, (z -= h), +h.toFixed(2), t);
    z -= 1;
  }
  if (side) symbol(M, d, x1 - 8.2, z1 - 1, Math.min(0.62, (H - 3) / 20));
  else if (low) symbol(M, d, x, z - 0.4, Math.min(0.55, (z - z0 - 3) / 20));
  const ha = fit(art, 1, W);
  if (ha > 0.5) M.text(x, z0 + 0.5, +ha.toFixed(2), art);
}
const PRINTS = { brk: brkPrint, rcd: rcdPrint, rcbo: rcboPrint };
/**
 * The marks of the print of a device in the frame of its model.
 * @param {{k: string, r?: string}} m the device
 * @param {object} q its kind (`dinKind`)
 * @param {{w: number, print?: {z: number[]}}} M meta of the model
 * @returns {Array[]|null} null — the model has no places for the print
 */
export function dinPrint(m, q, M) {
  if (!M.print || !q.sch) return null;
  const own = !M.print.t && !M.print.b && !M.print.f,
    f = own ? PRINTS[q.sch[0]] : boxPrint;
  if (!f) return null;
  const P = new Marks(M.print.z[1]);
  P.L.push(['s', M.w, M.print.z[1] - M.print.z[0]]);
  drumMarks(P, M.print);
  f(P, m, q, M.w, M.print);
  return P.L;
}
/**
 * The print on the drawing of the front.
 * @param {Array[]} L marks (`dinPrint`)
 * @param {function(number): number} X x of the model → the drawing
 * @param {function(number): number} Y y of the print → the drawing
 * @returns {string} SVG
 */
function dinPrintSvg(L, X, Y) {
  let s = '';
  const c = v => +v.toFixed(2);
  for (const m of L) {
    if (m[0] === 't')
      s += `<text transform="translate(${Number(c(X(m[1])))} ${Number(c(Y(m[2])))}) scale(${Number(PRINT_NARROW)} 1)" font-size="${Number(c(m[3] * 1.4))}" font-weight="${m[5] ? 700 : 500}" text-anchor="${m[6] === 0.5 ? 'middle' : m[6] ? 'end' : 'start'}" fill="${safeCol(m[7] ? LIGHT : PRINT_INK)}">${esc(m[4])}</text>`;
    else if (m[0] === 'l' || m[0] === 'L') {
      const p = [];
      for (let i = 2; i < m.length; i += 2) p.push(c(X(m[i])) + ',' + c(Y(m[i + 1])));
      s += `<polyline points="${esc(p.join(' '))}" fill="none" stroke="${safeCol(m[0] === 'L' ? LIGHT : PRINT_INK)}" stroke-width="${Number(m[1])}"/>`;
    } else if (m[0] === 'r')
      s += `<rect x="${Number(c(X(m[2])))}" y="${Number(c(Y(m[3])))}" width="${Number(c(X(m[2] + m[4]) - X(m[2])))}" height="${Number(m[5])}" fill="none" stroke="${safeCol(PRINT_INK)}" stroke-width="${Number(m[1])}"/>`;
  }
  return s;
}
/**
 * The face of a device on the drawing of the front by its model and its print — the same marks as on the 3D: the neck, the screens, the keys and the lights at their places, the lever in its position.
 * @param {object} m the device
 * @param {object} q its kind
 * @param {object} M meta of its model
 * @param {{X: number, Y: number, w: number, on: boolean, lever: string}} o X, Y — the corner of the device on the drawing (90 mm high, the axis of the rail — in the middle), w — its width, on — the
 *   lever is up, lever — its colour
 * @returns {string} SVG, '' — the model has no print
 */
export function dinFaceSvg(m, q, M, o) {
  const L = dinPrint(m, q, M);
  if (!L) return '';
  const P = M.print,
    kx = o.w / M.w,
    x = v => +(o.X + v * kx).toFixed(2),
    yz = z => +(o.Y + 45 - z).toFixed(2),
    box = (x0, z0, x1, z1, fill, [cls, rx, st, sw]) =>
      `<rect class="${esc(cls)}" fill="${safeCol(fill)}" x="${Number(x(x0))}" y="${Number(yz(z1))}" width="${Number(+((x1 - x0) * kx).toFixed(2))}" height="${Number(+(z1 - z0).toFixed(2))}" rx="${Number(rx)}" stroke="${safeCol(st)}" stroke-width="${Number(sw)}"/>`;
  let s = box(0.4, -22.5, M.w - 0.4, 22.5, printDark(M, 's') || '#f7f7f4', ['dinpart', 0.8, '#aab0b7', 0.35]);
  const F = P.face || {};
  for (const a of F.plate || []) s += box(...a, '#ffffff', ['dinpart', 0.8, '#c3c8ce', 0.25]);
  for (const [x0, z0, x1, z1, c] of F.scr || []) s += box(x0, z0, x1, z1, c, ['dinpart', 0.4, '#3a3f46', 0.5]);
  for (const [a, z, r] of [...(F.keys || []), ...(F.dials || [])])
    s += `<circle cx="${Number(x(a))}" cy="${Number(yz(z))}" r="${Number(r)}" fill="#d6d7d2" stroke="#59616a" stroke-width="0.35"/>`;
  for (const [a, z, c] of F.leds || [])
    s += `<circle cx="${Number(x(a))}" cy="${Number(yz(z))}" r="0.95" fill="${safeCol(c)}" stroke="#2b2f35" stroke-width="0.2"/>`;
  // the drums with the position and the lever over them
  const D = P.q.filter(a => a[6] === (o.on ? 'on' : 'off'));
  if (M.lever && P.lev) {
    // the handle down (off) / up (on); a changeover switch — in the middle (0) / up (I)
    const c = M.lever.z,
      mid = Math.abs(c) < 1,
      [g0, g1] = mid ? [c - 3, c + 3] : [c - 9.5, c - 3.6],
      [a, b] = !o.on ? [g0, g1] : mid ? [c + 3, c + 8] : [2 * c - g1, 2 * c - g0];
    if (!D.length) s += box(P.lev[0], c - 7, P.lev[1], c + 7, '#dfe2e6', ['dinpart', 0.5, '#8b939d', 0.3]);
    for (const d of D) s += box(d[0], c - 5.6, d[3], c + 5.6, '#4b5158', ['dindrum', 0.5, '#8b939d', 0.5]);
    s += box(P.lev[0], a, P.lev[1], b, o.lever, ['dinlever', 1.4, '#1f2328', 0.3]);
  }
  // the texts of the other position and of the clamps under the device (the designation stands there) are left out
  const z1 = P.z[1],
    other = P.q.filter(a => a[6] === (o.on ? 'off' : 'on')),
    inside = (t, a) => t[0] === 't' && z1 - t[2] > a[1] - 0.6 && z1 - t[2] < a[4] && t[1] > a[0] && t[1] < a[3];
  const vis = L.filter(
    t =>
      !other.some(a => inside(t, a)) &&
      !(t[0] === 't' ? z1 - t[2] < (P.b ? P.b[1] : -30) : t[0] !== 'f' && z1 - t[3] < -28)
  );
  s += dinPrintSvg(
    vis,
    v => o.X + v * kx,
    y => o.Y + 45 - (z1 - y)
  );
  return s;
}
