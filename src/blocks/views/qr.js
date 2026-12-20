/**
 * blocks/views/qr
 *
 * QR code of the help page of an element (task 13): the encoder of the standard ISO/IEC 18004 (byte mode, UTF-8, error correction L / M / Q / H,
 * versions 1–10, the mask is chosen by the penalty of the standard) and the design of the picture: size, colours, rounded modules, frame, caption,
 * a logo in the centre (the level of correction is raised), SVG / PNG output, a sheet of stickers. No network, no library: the tables below are
 * the tables of the standard (blocks and correction codewords per block for each version and level; checked against the capacities of the
 * standard in tests/regression/1230-qr-code.test.js and by an independent decoder when it is installed).
 * The picture is plain SVG text built from the matrix; colours pass `safeCol`, the logo is a data:image png / jpeg / webp (`safeImg`), the caption is escaped.
 */
import { safeCol, safeImg } from '../../core/doc-sanitize.js';
import { fmtNum } from '../../core/geom.js';

/** Error correction levels in the order of the tables. */
const QR_LEVELS = ['L', 'M', 'Q', 'H'];
/** Two format bits of a level (the standard: L 01, M 00, Q 11, H 10). */
const QR_FMT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
/** Correction codewords per block, by level (rows L M Q H) and version (index = version, 1–10). */
const QR_ECW = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28]
];
/** Number of blocks, by level and version. */
const QR_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8]
];
/** The highest version of this encoder. */
const QR_MAX_VERSION = 10;

/** Number of modules of a version that carry data and correction codewords (without the function patterns). */
function qrRawModules(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const na = Math.floor(v / 7) + 2;
    r -= (25 * na - 10) * na - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}
/** Data codewords of a version at a level. */
function qrDataWords(v, ec) {
  const l = QR_LEVELS.indexOf(ec);
  return Math.floor(qrRawModules(v) / 8) - QR_ECW[l][v] * QR_BLOCKS[l][v];
}
/** Centres of the alignment patterns of a version (ascending). */
function qrAlignPos(v) {
  if (v === 1) return [];
  const na = Math.floor(v / 7) + 2;
  const step = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
  const r = [6];
  for (let p = v * 4 + 17 - 7; r.length < na; p -= step) r.splice(1, 0, p);
  return r;
}
/** Multiplication in GF(256) with the polynomial 0x11D. */
function qrMul(a, b) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z & 255;
}
/** The generator polynomial of the degree d (without the leading 1). */
function qrGen(d) {
  const r = new Array(d).fill(0);
  r[d - 1] = 1;
  let root = 1;
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) {
      r[j] = qrMul(r[j], root);
      if (j + 1 < d) r[j] ^= r[j + 1];
    }
    root = qrMul(root, 2);
  }
  return r;
}
/** The Reed–Solomon correction codewords of a block of data. */
function qrRs(data, gen) {
  const r = new Array(gen.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    for (let i = 0; i < gen.length; i++) r[i] ^= qrMul(gen[i], f);
  }
  return r;
}
/** UTF-8 bytes of a string. */
function qrBytes(s) {
  return Array.from(new TextEncoder().encode(s));
}
/** Bit i of a number. */
const qrBit = (x, i) => ((x >>> i) & 1) !== 0;

/**
 * The capacity in bytes of the byte mode: how long a text fits into the version at the level.
 * @param {number} v version 1–10
 * @param {string} ec 'L' | 'M' | 'Q' | 'H'
 */
function qrCapacity(v, ec) {
  const cc = v < 10 ? 8 : 16;
  return Math.floor((qrDataWords(v, ec) * 8 - 4 - cc) / 8);
}
/**
 * Encodes a text into a QR matrix (byte mode, UTF-8). The version is the smallest that fits (from `minV`, up to `maxV`), the level is `ec`
 * (raised to the highest that still fits the same version when `boost` is set).
 * @param {string} text
 * @param {{ec?:'L'|'M'|'Q'|'H', minV?:number, maxV?:number, boost?:boolean, mask?:number}} [o] mask — a fixed mask 0–7 (tests); by default the best by penalty
 * @returns {{ok:true, version:number, size:number, ec:string, mask:number, bytes:number, mods:Uint8Array[], get:(x:number,y:number)=>boolean, fn:(x:number,y:number)=>boolean}|{ok:false, msg:string, max:number}}
 */
function qrEncode(text, o = {}) {
  const ec0 = QR_LEVELS.includes(o.ec) ? o.ec : 'M';
  const bytes = qrBytes(String(text == null ? '' : text));
  const maxV = Math.min(QR_MAX_VERSION, o.maxV || QR_MAX_VERSION);
  let v = Math.max(1, o.minV || 1);
  while (v <= maxV && qrCapacity(v, ec0) < bytes.length) v++;
  if (v > maxV)
    return {
      ok: false,
      max: qrCapacity(maxV, ec0),
      msg: `Адрес слишком длинный для QR: ${bytes.length} байт, предел ${qrCapacity(maxV, ec0)} при уровне ${ec0}`
    };
  let ec = ec0;
  if (o.boost)
    for (const l of ['Q', 'H'])
      if (QR_LEVELS.indexOf(l) > QR_LEVELS.indexOf(ec) && qrCapacity(v, l) >= bytes.length) ec = l;
  const li = QR_LEVELS.indexOf(ec);
  // the bit stream: mode 0100, count, bytes, terminator, padding
  const bits = [];
  const put = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const cap = qrDataWords(v, ec) * 8;
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  for (let p = 0xec; data.length < cap / 8; p ^= 0xec ^ 0x11) data.push(p);
  // blocks, correction, interleaving
  const nb = QR_BLOCKS[li][v],
    ew = QR_ECW[li][v],
    raw = Math.floor(qrRawModules(v) / 8);
  const short = nb - (raw % nb),
    sl = Math.floor(raw / nb) - ew;
  const gen = qrGen(ew);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + sl + (i < short ? 0 : 1));
    k += dat.length;
    const e = qrRs(dat, gen);
    if (i < short) dat.push(0);
    blocks.push(dat.concat(e));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i++)
    blocks.forEach((b, j) => {
      if (i !== sl || j >= short) all.push(b[i]);
    });
  // the matrix
  const size = v * 4 + 17;
  const mods = Array.from({ length: size }, () => new Uint8Array(size));
  const fn = Array.from({ length: size }, () => new Uint8Array(size));
  const setFn = (x, y, d) => {
    mods[y][x] = d ? 1 : 0;
    fn[y][x] = 1;
  };
  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)),
          x = cx + dx,
          y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
      }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  const ap = qrAlignPos(v);
  for (let i = 0; i < ap.length; i++)
    for (let j = 0; j < ap.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) setFn(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  const drawFormat = mask => {
    const d = (QR_FMT_BITS[ec] << 3) | mask;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(8, i, qrBit(b, i));
    setFn(8, 7, qrBit(b, 6));
    setFn(8, 8, qrBit(b, 7));
    setFn(7, 8, qrBit(b, 8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, qrBit(b, i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, qrBit(b, i));
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, qrBit(b, i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3),
        c = Math.floor(i / 3);
      setFn(a, c, qrBit(b, i));
      setFn(c, a, qrBit(b, i));
    }
  }
  // the codewords go in two-column strips from the lower right corner
  for (let i = 0, right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j,
          up = ((right + 1) & 2) === 0,
          y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && i < all.length * 8) {
          mods[y][x] = qrBit(all[i >>> 3], 7 - (i & 7)) ? 1 : 0;
          i++;
        }
      }
  }
  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    x => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  ];
  const applyMask = m => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mods[y][x] ^= 1;
  };
  let best = Number.isInteger(o.mask) ? o.mask : 0,
    bestPen = Infinity;
  if (!Number.isInteger(o.mask))
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = qrPenalty(mods, size);
      if (p < bestPen) {
        bestPen = p;
        best = m;
      }
      applyMask(m);
    }
  applyMask(best);
  drawFormat(best);
  return {
    ok: true,
    version: v,
    size,
    ec,
    mask: best,
    bytes: bytes.length,
    mods,
    get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mods[y][x] === 1,
    fn: (x, y) => x >= 0 && y >= 0 && x < size && y < size && fn[y][x] === 1
  };
}
/** The penalty of the standard for a matrix (runs, 2×2 blocks, finder-like patterns, balance): the lower the better. */
function qrPenalty(m, n) {
  let p = 0;
  const line = get => {
    let run = 1;
    for (let i = 1; i < n; i++) {
      if (get(i) === get(i - 1)) {
        run++;
        if (run === 5) p += 3;
        else if (run > 5) p++;
      } else run = 1;
    }
    // 1:1:3:1:1 with four light modules on a side
    for (let i = 0; i + 11 <= n; i++) {
      const s = [];
      for (let k = 0; k < 11; k++) s.push(get(i + k) ? 1 : 0);
      const a = '10111010000',
        b = '00001011101',
        t = s.join('');
      if (t === a || t === b) p += 40;
    }
  };
  let dark = 0;
  for (let y = 0; y < n; y++) {
    line(i => m[y][i] === 1);
    line(i => m[i][y] === 1);
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1])
        p += 3;
    }
  }
  const tot = n * n;
  p += (Math.ceil(Math.abs(dark * 20 - tot * 10) / tot) - 1) * 10;
  return p;
}
/** The matrix as rows of '0' / '1' (for tests and for comparing with the reference vectors). */
const qrRows = q => q.mods.map(r => Array.from(r).join(''));

/* ------------------------------------------------------------------ design */

/** The defaults of the design of a QR picture (what the settings window shows first). */
export const QR_DESIGN = {
  px: 512,
  fg: '#000000',
  bg: '#ffffff',
  round: 0,
  quiet: 4,
  frame: false,
  frameCol: '#000000',
  frameW: 1,
  label: 'none',
  text: '',
  logo: '',
  logoSize: 0.18,
  ec: 'M',
  fmt: 'svg'
};
/** A number for markup, rounded to thousandths. */
const qrNum = v => +Number(v).toFixed(3);
/** Marks a string that is ready markup (built of numbers, checked colours and escaped text above): for the HTML lint. */
const qrRaw = s => s;
/** XML-safe text. */
const qrEsc = s =>
  String(s == null ? '' : s).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
/** The design with its fields brought to the allowed ranges (the same for the screen, the file and the check). */
export function qrDesignNorm(d = {}) {
  const num = (v, a, b, f) => (Number.isFinite(+v) && v !== '' && v != null ? Math.min(b, Math.max(a, +v)) : f);
  const o = { ...QR_DESIGN, ...d };
  o.px = Math.round(num(o.px, 128, 4096, QR_DESIGN.px));
  o.fg = safeCol(o.fg, '#000000');
  o.bg = safeCol(o.bg, '#ffffff');
  o.round = num(o.round, 0, 0.5, 0);
  o.quiet = Math.round(num(o.quiet, 0, 10, 4));
  o.frame = !!o.frame;
  o.frameCol = safeCol(o.frameCol, '#000000');
  o.frameW = num(o.frameW, 0.5, 8, 2);
  o.label = o.label === 'name' || o.label === 'custom' ? o.label : 'none';
  o.text = String(o.text || '').slice(0, 120);
  o.logo = safeImg(o.logo) || '';
  o.logoSize = num(o.logoSize, 0.08, 0.3, 0.18);
  o.ec = QR_LEVELS.includes(o.ec) ? o.ec : 'M';
  o.fmt = o.fmt === 'png' ? 'png' : 'svg';
  return o;
}
/** Relative luminance of #rgb / #rrggbb (the standard of web contrast); 1 for what is not read. */
function qrLum(c) {
  let h = String(c || '').replace('#', '');
  if (h.length === 3) h = h.replace(/./g, '$&$&');
  if (!/^[0-9a-fA-F]{6}/.test(h)) return 1;
  const f = i => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4);
}
/** Contrast ratio of two colours (1–21). */
function qrContrast(a, b) {
  const x = qrLum(a),
    y = qrLum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/**
 * What in the design may make the code unreadable: warnings (texts) — a quiet zone under 4 modules, low contrast (under 3 : 1 — scanners need
 * the dark modules against a light ground), light modules on a dark ground (inverted code: some scanners do not read it), strong rounding,
 * a big logo. Not an error: the code is still drawn.
 * @param {object} d design (qrDesignNorm)
 * @returns {string[]}
 */
function qrWarnings(d) {
  d = qrDesignNorm(d);
  const w = [];
  if (d.quiet < 4)
    w.push(
      `Тихая зона ${d.quiet} мод. — стандарт требует не меньше 4: код может не читаться вплотную к тексту и рамкам`
    );
  const c = qrContrast(d.fg, d.bg);
  if (c < 3)
    w.push(
      `Низкий контраст модулей и фона (${fmtNum(c, 1)} : 1, нужно не меньше 3 : 1) — выберите темнее модули или светлее фон`
    );
  else if (qrLum(d.fg) > qrLum(d.bg))
    w.push('Светлые модули на тёмном фоне (инверсия): часть сканеров такой код не читает');
  if (d.round > 0.4) w.push('Модули скруглены почти до кругов — читаемость ниже, проверьте телефоном');
  if (d.logo && d.logoSize > 0.22) w.push('Логотип занимает больше пятой части стороны — код может не читаться');
  return w;
}
/**
 * The QR picture of a text with the design: { ok, svg, w, h (px), version, ec, warnings } or { ok: false, msg }. With a logo the level of correction is raised
 * to Q (H when the logo is wide) and the modules under the logo are not drawn.
 * @param {string} text what the code holds
 * @param {object} [design] see QR_DESIGN
 * @param {{caption?:string}} [o] caption — the name of the item for the label mode «name»
 */
export function qrPicture(text, design = {}, o = {}) {
  const d = qrDesignNorm(design);
  let ec = d.ec;
  if (d.logo) ec = d.logoSize > 0.16 ? 'H' : QR_LEVELS.indexOf(ec) < 2 ? 'Q' : ec;
  const q = qrEncode(text, { ec });
  if (!q.ok) return q;
  const n = q.size,
    qz = d.quiet,
    full = n + qz * 2;
  const cap = d.label === 'name' ? String(o.caption || '') : d.label === 'custom' ? d.text : '';
  const fw = d.frame ? d.frameW : 0;
  // units: modules; the caption strip under the code
  const capH = cap ? 3 : 0;
  const padF = d.frame ? 1 : 0;
  const W = full + (fw + padF) * 2,
    H = full + capH + (fw + padF) * 2;
  const k = d.px / W;
  const ox = fw + padF,
    oy = fw + padF;
  const r = Math.min(0.5, d.round);
  // the logo plate in modules (a square in the centre), whole modules, odd side
  let lg = 0,
    l0 = 0;
  if (d.logo) {
    lg = Math.max(3, Math.round(n * d.logoSize));
    if ((n - lg) % 2) lg++;
    l0 = (n - lg) / 2;
  }
  let path = '';

  const mod = (x, y) => {
    if (!q.get(x, y)) return;
    if (d.logo && x >= l0 - 0 && x < l0 + lg && y >= l0 && y < l0 + lg) return;
    const px = ox + qz + x,
      py = oy + qz + y;
    if (r <= 0) path += `M${qrNum(px)} ${qrNum(py)}h1v1h-1z`;
    else {
      const a = r,
        s = 1 - 2 * r;
      path += `M${qrNum(px + a)} ${qrNum(py)}h${qrNum(s)}a${qrNum(a)} ${qrNum(a)} 0 0 1 ${qrNum(a)} ${qrNum(a)}v${qrNum(s)}a${qrNum(a)} ${qrNum(a)} 0 0 1 ${qrNum(-a)} ${qrNum(a)}h${qrNum(-s)}a${qrNum(a)} ${qrNum(a)} 0 0 1 ${qrNum(-a)} ${qrNum(-a)}v${qrNum(-s)}a${qrNum(a)} ${qrNum(a)} 0 0 1 ${qrNum(a)} ${qrNum(-a)}z`;
    }
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mod(x, y);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.round(d.px)}" height="${Math.round(qrNum(H * k))}" viewBox="0 0 ${qrNum(W)} ${qrNum(H)}" shape-rendering="${r > 0 ? 'geometricPrecision' : 'crispEdges'}">`;
  s += `<rect width="${qrNum(W)}" height="${qrNum(H)}" fill="${safeCol(d.bg)}"/>`;
  if (d.frame)
    s += `<rect x="${qrNum(fw / 2)}" y="${qrNum(fw / 2)}" width="${qrNum(W - fw)}" height="${qrNum(H - fw)}" rx="${qrNum(Math.min(2, fw * 1.2))}" fill="none" stroke="${safeCol(d.frameCol)}" stroke-width="${qrNum(fw)}"/>`;
  s += `<path d="${qrRaw(path)}" fill="${safeCol(d.fg)}"/>`;
  if (d.logo) {
    const lx = ox + qz + l0,
      ly = oy + qz + l0;
    s += `<rect x="${qrNum(lx)}" y="${qrNum(ly)}" width="${Number(lg)}" height="${Number(lg)}" fill="${safeCol(d.bg)}"/><image x="${qrNum(lx + 0.4)}" y="${qrNum(ly + 0.4)}" width="${qrNum(lg - 0.8)}" height="${qrNum(lg - 0.8)}" href="${safeImg(d.logo)}" xlink:href="${safeImg(d.logo)}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  if (cap) {
    const fs = Math.min(1.9, (full * 1.55) / Math.max(8, cap.length));
    s += `<text x="${qrNum(W / 2)}" y="${qrNum(oy + full + 1.9)}" font-family="Arial, Helvetica, sans-serif" font-size="${qrNum(fs)}" text-anchor="middle" fill="${safeCol(d.fg)}">${qrRaw(qrEsc(cap))}</text>`;
  }
  s += '</svg>';
  return {
    ok: true,
    svg: s,
    w: d.px,
    h: Math.round(H * k),
    version: q.version,
    ec: q.ec,
    size: n,
    warnings: qrWarnings(d),
    matrix: q
  };
}
/**
 * PNG of an SVG picture through the canvas of the browser: resolves with a data URL image/png, or null when the browser cannot draw it.
 * @param {string} svg the markup of qrPicture
 * @param {number} w pixel width
 * @param {number} h pixel height
 */
export function qrPngUrl(svg, w, h) {
  return new Promise(res => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') return res(null);
    let url;
    try {
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    } catch (e) {
      return res(null);
    }
    const im = new Image();
    im.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const c = cv.getContext('2d');
        c.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        res(cv.toDataURL('image/png'));
      } catch (e) {
        res(null);
      }
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      res(null);
    };
    im.src = url;
  });
}
/**
 * A sheet of stickers A4 (210 × 297 mm) as SVG: a grid of QR codes with captions. The cell is `cell` mm, the margins `m` mm.
 * @param {{text:string, caption?:string}[]} items what each sticker holds (text — the address) and its caption
 * @param {object} [design] the design of the pictures (qrDesignNorm); the frame and the caption are taken from it
 * @param {{cell?:number, m?:number}} [o]
 * @returns {{ok:true, svg:string, pages:string[], per:number, cols:number, rows:number}|{ok:false, msg:string}}
 */
export function qrStickers(items, design = {}, o = {}) {
  const cell = Math.min(100, Math.max(20, o.cell || 40)),
    m = o.m != null ? o.m : 10;
  const cols = Math.max(1, Math.floor((210 - 2 * m) / cell)),
    rows = Math.max(1, Math.floor((297 - 2 * m) / (cell + 6)));
  const per = cols * rows;
  const pages = [];
  for (let p = 0; p * per < items.length; p++) {
    let g = '';
    items.slice(p * per, (p + 1) * per).forEach((it, i) => {
      const pic = qrPicture(it.text, { ...design, label: 'none', px: 512 });
      if (!pic.ok) return;
      const x = m + (i % cols) * cell,
        y = m + Math.floor(i / cols) * (cell + 6);
      const inner = pic.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(pic.svg);
      const vw = +vb[1],
        vh = +vb[2];
      const sc = (cell - 2) / vw;
      g += `<g transform="translate(${+(x + 1).toFixed(2)} ${+y.toFixed(2)}) scale(${+sc.toFixed(5)})">${qrRaw(inner)}</g>`;
      const cn = Math.max(8, Math.floor(cell / 1.7)),
        cp = it.caption ? String(it.caption) : '',
        cap = cp.length > cn ? cp.slice(0, cn - 1) + '…' : cp;
      if (cap)
        g += `<text x="${+(x + cell / 2).toFixed(2)}" y="${+(y + vh * sc + 3.6).toFixed(2)}" font-family="Arial, Helvetica, sans-serif" font-size="2.8" text-anchor="middle" fill="#000">${qrRaw(qrEsc(cap))}</text>`;
    });
    pages.push(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/>${qrRaw(g)}</svg>`
    );
  }
  if (!pages.length) return { ok: false, msg: 'Нет позиций для наклеек' };
  return { ok: true, svg: pages[0], pages, per, cols, rows };
}
