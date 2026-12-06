/**
 * view2d/symbol-ops.js
 *
 * The conditional graphic symbol of an element as drawing primitives, drawn by the very code that draws the element on the plan (drawEnt): the plan
 * renderer is run once with a recording stand-in for the 2D context (swapCtx) and a fixed view, the paths it strokes and fills and the texts it
 * writes are returned. The legend column of a ведомость («Обозн.») draws them in the window (SVG), on the sheet (canvas, so that DXF gets the
 * primitives too) and in the print (SVG).
 *
 *   symbolOps({ k: 'ent', e })            — an element (a device, a fixture, a radiator …): e is a copy with p at the origin
 *   symbolOps({ k: 'line', col, dash, lw }) — a sample of a line (a cable, a pipe, a duct)
 *   symbolOps({ k: 'swatch', col })        — a colour sample (a finish)
 *   symbolOps({ k: 'mark', text })         — a mark (an opening)
 */
import { view } from '../../core/document.js';
import { swapCtx } from '../../core/env.js';
import { drawEnt, swapWH } from './index.js';

/** Maximum of the cached symbols. */
const SYM_MAX = 200;
const SYM_CACHE = new Map();
/** A canvas context that only records what is drawn: paths (strokes, fills) and texts, with the transform applied. */
function recCtx(out) {
  let m = [1, 0, 0, 1, 0, 0];
  const st = { strokeStyle: '#111', fillStyle: '#111', lineWidth: 1, dash: [] };
  const stack = [];
  let path = [];
  let cur = null;
  const tp = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const mul = n => {
    m = [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5]
    ];
  };
  const add = (x, y) => {
    if (!cur) path.push((cur = { pts: [], closed: false }));
    cur.pts.push(tp(x, y));
  };
  const flush = k => {
    for (const sp of path)
      if (sp.pts.length > 1 || k === 'f')
        out.push({
          t: 'p',
          k,
          pts: sp.pts,
          closed: sp.closed,
          col: k === 's' ? st.strokeStyle : st.fillStyle,
          lw: st.lineWidth * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])),
          dash: st.dash.length ? [...st.dash] : null
        });
  };
  const arc = (x, y, r, a0, a1, ccw) => {
    let d = a1 - a0;
    if (ccw && d > 0) d -= Math.PI * 2;
    if (!ccw && d < 0) d += Math.PI * 2;
    if (Math.abs(d) > Math.PI * 2) d = Math.sign(d) * Math.PI * 2;
    const n = Math.max(6, Math.ceil(Math.abs(d) / (Math.PI / 16)));
    for (let i = 0; i <= n; i++) add(x + Math.cos(a0 + (d * i) / n) * r, y + Math.sin(a0 + (d * i) / n) * r);
  };
  const api = {
    save: () => stack.push([m, { ...st, dash: st.dash }]),
    restore: () => {
      const s = stack.pop();
      if (s) {
        m = s[0];
        Object.assign(st, s[1]);
      }
    },
    beginPath: () => {
      path = [];
      cur = null;
    },
    moveTo: (x, y) => {
      cur = { pts: [tp(x, y)], closed: false };
      path.push(cur);
    },
    lineTo: (x, y) => add(x, y),
    closePath: () => {
      if (cur) cur.closed = true;
    },
    arc,
    ellipse: (x, y, rx, ry, rot, a0, a1, ccw) => {
      mul([Math.cos(rot), Math.sin(rot), -Math.sin(rot), Math.cos(rot), x, y]);
      mul([rx, 0, 0, ry, 0, 0]);
      arc(0, 0, 1, a0, a1, ccw);
      mul([1 / rx, 0, 0, 1 / ry, 0, 0]);
      mul([Math.cos(-rot), Math.sin(-rot), -Math.sin(-rot), Math.cos(-rot), 0, 0]);
      mul([1, 0, 0, 1, -x, -y]);
    },
    rect: (x, y, w, h) => {
      cur = null;
      add(x, y);
      add(x + w, y);
      add(x + w, y + h);
      add(x, y + h);
      cur.closed = true;
    },
    quadraticCurveTo: (cx, cy, x, y) => add(x, y),
    bezierCurveTo: (a, b, c, d, x, y) => add(x, y),
    stroke: () => flush('s'),
    fill: () => flush('f'),
    strokeRect: (x, y, w, h) => {
      api.beginPath();
      api.rect(x, y, w, h);
      flush('s');
    },
    fillRect: (x, y, w, h) => {
      api.beginPath();
      api.rect(x, y, w, h);
      flush('f');
    },
    clearRect: () => {},
    clip: () => {},
    translate: (x, y) => mul([1, 0, 0, 1, x, y]),
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: a => mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    setTransform: (a, b, c, d, e, f) => {
      m = Array.isArray(a) ? a : [a, b, c, d, e, f];
    },
    transform: (a, b, c, d, e, f) => mul([a, b, c, d, e, f]),
    resetTransform: () => {
      m = [1, 0, 0, 1, 0, 0];
    },
    setLineDash: d => {
      st.dash = (d || []).map(Number);
    },
    getLineDash: () => st.dash,
    measureText: t => ({ width: String(t).length * 6.2 }),
    fillText: (t, x, y) => {
      const sz = parseFloat(String(api.font).match(/([\d.]+)px/)?.[1] || 10);
      const p = tp(x, y);
      out.push({
        t: 't',
        text: String(t),
        x: p[0],
        y: p[1],
        size: sz * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])),
        col: st.fillStyle,
        al: api.textAlign || 'left'
      });
    },
    strokeText: () => {},
    drawImage: () => {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getTransform: () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }),
    canvas: { width: 400, height: 400 },
    font: '10px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over'
  };
  for (const k of ['strokeStyle', 'fillStyle', 'lineWidth'])
    Object.defineProperty(api, k, { get: () => st[k], set: v => (st[k] = v) });
  return api;
}
/** Colour of a primitive as a CSS colour (a dark one for the near-white inks of the dark screen theme). */
function inkOf(c) {
  const s = String(c || '#111');
  const m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255,
      g = (n >> 8) & 255,
      b = n & 255;
    return r > 215 && g > 215 && b > 215 ? '#111' : s;
  }
  const rg = s.match(/^rgba?\(([^)]*)\)/);
  if (rg) {
    const [r, g, b] = rg[1].split(',').map(Number);
    return r > 215 && g > 215 && b > 215 ? '#111' : `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  return /^[a-z]+$/i.test(s) ? s : '#111';
}
/**
 * The primitives of a symbol: { ops, w, h } — the paths { t: 'p', k: 's' | 'f', pts [[x, y]…] (y down), closed, col, lw, dash } and texts
 * { t: 't', text, x, y, size, col, al }, centred on the origin; w, h — the size of the box of the symbol (px of the recording, 1 px = 1 mm of the
 * plan). null when the descriptor draws nothing. The result is cached by the descriptor.
 * @param {object} sym descriptor (see the file header)
 */
export function symbolOps(sym) {
  if (!sym) return null;
  const key = JSON.stringify(sym);
  if (SYM_CACHE.has(key)) return SYM_CACHE.get(key);
  let res = null;
  try {
    res = symbolBuild(sym);
  } catch (err) {
    console.error(err);
  }
  if (SYM_CACHE.size > SYM_MAX) SYM_CACHE.clear();
  SYM_CACHE.set(key, res);
  return res;
}
/** Records the drawing of a descriptor and centres it. */
function symbolBuild(sym) {
  let ops = [];
  if (sym.k === 'line') {
    ops.push({
      t: 'p',
      k: 's',
      pts: [
        [-40, 0],
        [40, 0]
      ],
      closed: false,
      col: inkOf(sym.col),
      lw: sym.lw || 4,
      dash: sym.dash && sym.dash.length ? sym.dash : null
    });
  } else if (sym.k === 'swatch') {
    ops.push({
      t: 'p',
      k: 'f',
      pts: [
        [-30, -20],
        [30, -20],
        [30, 20],
        [-30, 20]
      ],
      closed: true,
      col: inkOf(sym.col),
      lw: 1,
      dash: null
    });
    ops.push({
      t: 'p',
      k: 's',
      pts: [
        [-30, -20],
        [30, -20],
        [30, 20],
        [-30, 20]
      ],
      closed: true,
      col: '#111',
      lw: 1.5,
      dash: null
    });
  } else if (sym.k === 'mark') {
    ops.push({ t: 't', text: String(sym.text || ''), x: 0, y: 12, size: 34, col: '#111', al: 'center' });
  } else if (sym.k === 'ent' && sym.e) {
    const rec = [];
    const keep = { ...view },
      oldWH = swapWH(400, 400, 1);
    Object.assign(view, { x: 0, y: 0, k: 1, a: 0 });
    const old = swapCtx(recCtx(rec));
    try {
      const e = JSON.parse(JSON.stringify(sym.e));
      e.p = { x: 0, y: 0 };
      e.rot = 0;
      drawEnt(e, '#111', {});
    } finally {
      swapCtx(old);
      swapWH(...oldWH);
      Object.assign(view, keep);
    }
    ops = rec;
  } else return null;
  if (!ops.length) return null;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const o of ops) {
    if (o.t === 'p')
      for (const [x, y] of o.pts)
        ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)));
    else
      ((x0 = Math.min(x0, o.x - o.size * 0.3 * o.text.length)),
        (x1 = Math.max(x1, o.x + o.size * 0.3 * o.text.length)),
        (y0 = Math.min(y0, o.y - o.size)),
        (y1 = Math.max(y1, o.y)));
  }
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const out = ops.map(o =>
    o.t === 'p'
      ? { ...o, col: inkOf(o.col), pts: o.pts.map(([x, y]) => [x - cx, y - cy]) }
      : { ...o, col: inkOf(o.col), x: o.x - cx, y: o.y - cy }
  );
  return { ops: out, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
