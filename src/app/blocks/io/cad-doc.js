/**
 * io/cad-doc.js
 *
 * Neutral CAD document — the exchange model between Контур and DXF/DWG.
 * Units: millimetres. Angles of arcs: degrees, counter-clockwise (as in DXF).
 *
 *   cad = { layers: Map(name → {name, color, lw, lt, off}), ltypes: Map(name → {name, desc, pat}),
 *           blocks: Map(name → {name, base, ents}), ents: [...], ext: {x0,y0,x1,y1}, ltscale }
 *
 * Entities (all carry layer; color — ACI 1…255 or 256 = ByLayer; lw — 1/100 мм or -1 ByLayer; lt — name or ByLayer):
 *   line {a:[x,y,z?], b}         pline {pts:[[x,y]], bul?:[...], closed}   circle {c, r}
 *   arc {c, r, a0, a1}           text {p, h, s, rot, ha, va, wf}           hatch {loops:[[[x,y]…]]} (solid)
 *   point {p}                    face {v:[[x,y,z]×4]} (3DFACE)             insert {name, p, sx, sy, rot}
 */
/* ---------- AutoCAD Color Index ---------- */
/** RGB of the 256 ACI colours (index 0 = ByBlock, 7 = black/white). */
const ACI_RGB = (() => {
  const t = new Array(256).fill(null).map(() => [0, 0, 0]);
  const base = [
    [0, 0, 0],
    [255, 0, 0],
    [255, 255, 0],
    [0, 255, 0],
    [0, 255, 255],
    [0, 0, 255],
    [255, 0, 255],
    [255, 255, 255],
    [128, 128, 128],
    [192, 192, 192]
  ];
  base.forEach((c, i) => (t[i] = c));
  const hsv = (h, s, v) => {
    const f = (n, k = (n + h / 60) % 6) => v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
    return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
  };
  const vals = [1, 0.8, 0.6, 0.5, 0.3];
  for (let i = 10; i < 250; i++) {
    const h = Math.floor((i - 10) / 10) * 15,
      o = (i - 10) % 10;
    t[i] = hsv(h, o % 2 ? 0.5 : 1, vals[o >> 1]);
  }
  [51, 80, 105, 130, 190, 255].forEach((g, k) => (t[250 + k] = [g, g, g]));
  return t;
})();

/** Parses a CSS colour (#rgb, #rrggbb, rgb(), rgba()) → {r,g,b,a} or null. */
export function cssColor(s) {
  if (typeof s !== 'string') return null;
  s = s.trim();
  let m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) {
    const h = m[1];
    return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
  }
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (m) {
    let a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4];
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}
/** Nearest ACI (1…255) to an RGB colour; black and white both map to 7 (it flips with the background). */
export function aciOf(c) {
  if (typeof c === 'string') c = cssColor(c);
  if (!c) return 7;
  const { r, g, b } = c;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  if (mx < 40 || mn > 235) return 7;
  let best = 7,
    bd = Infinity;
  for (let i = 1; i < 256; i++) {
    if (i === 7) continue;
    const [R, G, B] = ACI_RGB[i];
    const d = 2 * (R - r) ** 2 + 4 * (G - g) ** 2 + 3 * (B - b) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}
/** '#rrggbb' of an ACI colour (7 → black, as on paper). */
export function aciHex(i) {
  const c = ACI_RGB[i] || ACI_RGB[7];
  if (i === 7) return '#000000';
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

/* ---------- lineweights ---------- */
const LW_ENUM = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
/** Pen in mm → nearest standard lineweight in 1/100 mm. */
export function lwOf(mm) {
  if (!(mm > 0)) return -3;
  const v = mm * 100;
  let best = 25,
    bd = Infinity;
  for (const w of LW_ENUM) {
    const d = Math.abs(w - v);
    if (d < bd) {
      bd = d;
      best = w;
    }
  }
  return best;
}

/* ---------- names ---------- */
/** Symbol-table name allowed by AutoCAD (no <>/\":;?*|=` and no leading/trailing spaces). */
function cadName(s, def = '0') {
  s = String(s ?? '')
    .replace(/[<>/\\":;?*|=`,]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (s || def).slice(0, 250);
}

/* ---------- document ---------- */
export function cadNew(o = {}) {
  const cad = {
    layers: new Map(),
    ltypes: new Map(),
    blocks: new Map(),
    ents: [],
    ext: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
    ltscale: o.ltscale || 1,
    title: o.title || 'Контур'
  };
  cadLayer(cad, '0', { color: 7 });
  return cad;
}
/** Adds (or returns) a layer. color — ACI or CSS colour. */
export function cadLayer(cad, name, o = {}) {
  name = cadName(name);
  let L = cad.layers.get(name.toUpperCase());
  if (!L) {
    const color = typeof o.color === 'number' ? o.color : o.color ? aciOf(o.color) : 7;
    L = { name, color: Math.min(255, Math.max(1, color | 0)), lw: o.lw ?? -3, lt: o.lt || 'Continuous', off: !!o.off };
    cad.layers.set(name.toUpperCase(), L);
  }
  return L;
}
/** Linetype from a dash pattern in mm ([dash, gap, dash, gap…]) → its name (shared by equal patterns). */
export function cadLtype(cad, pat, desc) {
  if (!pat || pat.length < 2) return 'ByLayer';
  const q = pat.map(v => Math.max(0.01, Math.round(Math.abs(v) * 100) / 100));
  if (q.length % 2) q.push(...q);
  const key = q.join(',');
  for (const t of cad.ltypes.values()) if (t.key === key) return t.name;
  const name = `KONTUR_${cad.ltypes.size + 1}`;
  const s = q.map((v, i) => (i % 2 ? ' ' : '_'.repeat(Math.max(1, Math.min(6, Math.round(v / 2)))))).join('');
  cad.ltypes.set(name.toUpperCase(), {
    name,
    key,
    desc: desc || s.slice(0, 40),
    pat: q.map((v, i) => (i % 2 ? -v : v))
  });
  return name;
}
const extAdd = (cad, x, y) => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const E = cad.ext;
  if (x < E.x0) E.x0 = x;
  if (y < E.y0) E.y0 = y;
  if (x > E.x1) E.x1 = x;
  if (y > E.y1) E.y1 = y;
};
/** Points of an entity (for extents and bounding boxes). */
export function cadEntPts(e) {
  switch (e.t) {
    case 'line':
      return [e.a, e.b];
    case 'pline':
      return e.pts;
    case 'circle':
    case 'arc':
      return [
        [e.c[0] - e.r, e.c[1] - e.r],
        [e.c[0] + e.r, e.c[1] + e.r]
      ];
    case 'text':
    case 'point':
    case 'insert':
      return [e.p];
    case 'hatch':
      return e.loops.flat();
    case 'face':
      return e.v;
  }
  return [];
}
/** True when every point is a finite number within ±1e12 (file units), a circle/arc has a positive finite radius and a text a finite height. */
const finiteEnt = e => {
  if ((e.t === 'circle' || e.t === 'arc') && !(Number.isFinite(e.r) && e.r > 0 && e.r < 1e12)) return false;
  if (e.t === 'text' && !(Number.isFinite(e.h) && e.h >= 0 && e.h < 1e12)) return false;
  return cadEntPts(e).every(p => p && Math.abs(p[0]) < 1e12 && Math.abs(p[1]) < 1e12);
};
/** Adds an entity to model space (or to a block: cadAdd(cad, e, blockName)). Non-finite geometry is dropped. */
export function cadAdd(cad, e, block) {
  if (!finiteEnt(e)) return null;
  e.layer = e.layer ? cadLayer(cad, e.layer).name : '0';
  if (block) {
    cad.blocks.get(block).ents.push(e);
    return e;
  }
  cad.ents.push(e);
  for (const p of cadEntPts(e)) extAdd(cad, p[0], p[1]);
  if (e.t === 'text') extAdd(cad, e.p[0] + e.h * (e.s || '').length * 0.7, e.p[1] + e.h);
  return e;
}
function cadBlock(cad, name, base = [0, 0]) {
  name = cadName(name, 'B');
  if (!cad.blocks.has(name)) cad.blocks.set(name, { name, base, ents: [] });
  return name;
}
/** Moves every model-space entity by (dx, dy). */
export function cadShift(cad, dx, dy) {
  const mv = p => {
    p[0] += dx;
    p[1] += dy;
  };
  for (const e of cad.ents) {
    switch (e.t) {
      case 'line':
        mv(e.a);
        mv(e.b);
        break;
      case 'pline':
        e.pts.forEach(mv);
        break;
      case 'circle':
      case 'arc':
        mv(e.c);
        break;
      case 'text':
      case 'point':
      case 'insert':
        mv(e.p);
        if (e.p2) mv(e.p2);
        break;
      case 'hatch':
        e.loops.forEach(l => l.forEach(mv));
        break;
      case 'face':
        e.v.forEach(mv);
        break;
    }
  }
  const E = cad.ext;
  if (E.x0 <= E.x1) Object.assign(E, { x0: E.x0 + dx, x1: E.x1 + dx, y0: E.y0 + dy, y1: E.y1 + dy });
}
/** Copies all entities, layers, linetypes and blocks of `src` into `dst`, shifted by (dx, dy). */
export function cadMerge(dst, src, dx = 0, dy = 0) {
  for (const L of src.layers.values()) cadLayer(dst, L.name, L);
  for (const [k, t] of src.ltypes) if (!dst.ltypes.has(k)) dst.ltypes.set(k, t);
  for (const [k, b] of src.blocks) if (!dst.blocks.has(k)) dst.blocks.set(k, b);
  if (dx || dy) cadShift(src, dx, dy);
  for (const e of src.ents) cadAdd(dst, e);
}

/* ---------- text encoding ---------- */
/** ASCII-only text for DXF/DWG: non-ASCII characters as \U+XXXX (read by every AutoCAD version). */
export function cadAscii(s) {
  let o = '';
  for (const ch of String(s ?? '')) {
    const c = ch.codePointAt(0);
    if (c < 32) continue;
    if (c < 128) o += ch;
    else if (c <= 0xffff) o += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o;
}
/** Decodes \U+XXXX and \M+NXXXX escapes, %%c/%%d/%%p and the MTEXT formatting codes to plain text. */
export function cadUnescape(s, mtext) {
  s = String(s ?? '')
    .replace(/\\U\+([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/%%[cC]/g, 'Ø')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/%%%/g, '%');
  if (mtext)
    s = s
      .replace(/\\P/g, '\n')
      .replace(/\\~/g, ' ')
      .replace(/\\[ACcFfHhQqTtWw][^;]*;/g, '')
      .replace(/\\[LlOoKk]/g, '')
      .replace(/\\S([^^;]*)\^([^;]*);/g, '$1/$2')
      .replace(/\\\\/g, '\\')
      .replace(/[{}]/g, '');
  return s;
}

/** Windows-1251 bytes (for 8-bit DWG strings); characters outside the code page come out as \U+XXXX. */
export function cp1251(s) {
  const out = [];
  for (const ch of String(s ?? '')) {
    const c = ch.codePointAt(0);
    if (c < 128) out.push(c);
    else if (c >= 0x410 && c <= 0x44f) out.push(c - 0x410 + 0xc0);
    else if (c === 0x401) out.push(0xa8);
    else if (c === 0x451) out.push(0xb8);
    else if (CP1251_X[c]) out.push(CP1251_X[c]);
    else for (const b of '\\U+' + c.toString(16).toUpperCase().padStart(4, '0')) out.push(b.charCodeAt(0));
  }
  return out;
}
const CP1251_X = {
  0x2116: 0xb9,
  0xb0: 0xb0,
  0xb1: 0xb1,
  0xb5: 0xb5,
  0xa7: 0xa7,
  0xab: 0xab,
  0xbb: 0xbb,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2026: 0x85,
  0x201c: 0x93,
  0x201d: 0x94,
  0x201e: 0x84,
  0x2018: 0x91,
  0x2019: 0x92,
  0xa0: 0xa0,
  0x2022: 0x95,
  0x20ac: 0x88,
  0x404: 0xaa,
  0x454: 0xba,
  0x406: 0xb2,
  0x456: 0xb3,
  0x407: 0xaf,
  0x457: 0xbf,
  0x490: 0xa5,
  0x491: 0xb4,
  0xb7: 0xb7,
  0xa9: 0xa9,
  0xae: 0xae,
  0x2122: 0x99,
  0xa6: 0xa6,
  0xa4: 0xa4,
  0xac: 0xac,
  0xad: 0xad,
  0xb6: 0xb6,
  0x2030: 0x89,
  0x2039: 0x8b,
  0x203a: 0x9b,
  0x2020: 0x86,
  0x2021: 0x87,
  0x201a: 0x82
};
/** Decodes Windows-1251 bytes. */
export function un1251(bytes) {
  const rev = {};
  for (const [k, v] of Object.entries(CP1251_X)) rev[v] = +k;
  let s = '';
  for (const b of bytes) {
    if (b < 128) s += String.fromCharCode(b);
    else if (b >= 0xc0) s += String.fromCharCode(b - 0xc0 + 0x410);
    else if (b === 0xa8) s += 'Ё';
    else if (b === 0xb8) s += 'ё';
    else if (rev[b]) s += String.fromCharCode(rev[b]);
    else s += '?';
  }
  return s.replace(/\0+$/, '');
}

/** Ø/°/± in AutoCAD notation for TEXT. */
export const cadSym = s =>
  String(s ?? '')
    .replace(/Ø|⌀/g, '%%c')
    .replace(/°/g, '%%d')
    .replace(/±/g, '%%p');

