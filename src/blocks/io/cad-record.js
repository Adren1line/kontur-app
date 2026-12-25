/**
 * io/cad-record.js
 *
 * A stand-in for CanvasRenderingContext2D that records vector geometry into a CAD document.
 * The plan renderer and the sheet renderer draw through the shared `ctx` (core/env.js); swapping
 * this recorder in (swapCtx) turns whatever they draw into lines, arcs, polylines, texts and
 * solid hatches — in world (or paper) millimetres, on the layer of the element being drawn.
 *
 *   rec = cadRecorder(cad, { toWorld:(x,y)→[X,Y], layer:()→name, pen:()→mm|null, bg:'#fff', measure })
 */
import { aciOf, cadAdd, cadLayer, cadLtype, cssColor, lwOf } from './cad-doc.js';
import { svgPaint, svgViewBox, xmlParse } from './svg-cad.js';

/* ---------- 2×3 affine matrices [a,b,c,d,e,f] (canvas order) ---------- */
const mMul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5]
];
const mApply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/* ---------- clipping (even-odd over any set of polygons) ---------- */
/** Inside a set of loops of [x, y] points by the even-odd rule. */
export function insideEO(polys, x, y) {
  let c = false;
  for (const P of polys)
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i],
        [xj, yj] = P[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  return c;
}
/** Parts of segment a→b inside the clip region: list of [t0, t1]. */
function recClipSeg(polys, a, b) {
  const ts = [0, 1];
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  for (const P of polys)
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const p = P[j],
        q = P[i];
      const ex = q[0] - p[0],
        ey = q[1] - p[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den,
        u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
  ts.sort((x, y) => x - y);
  const out = [];
  for (let k = 0; k + 1 < ts.length; k++) {
    const t0 = ts[k],
      t1 = ts[k + 1];
    if (t1 - t0 < 1e-9) continue;
    const tm = (t0 + t1) / 2;
    if (insideEO(polys, a[0] + dx * tm, a[1] + dy * tm)) {
      const L = out[out.length - 1];
      if (L && Math.abs(L[1] - t0) < 1e-9) L[1] = t1;
      else out.push([t0, t1]);
    }
  }
  return out;
}
/** Polyline (points) clipped by every region of the stack → list of polylines. */
function clipPolyline(stack, pts) {
  let pieces = [pts];
  let cut = false;
  for (const polys of stack) {
    const nx = [];
    for (const pl of pieces) {
      let cur = null;
      for (let i = 0; i + 1 < pl.length; i++) {
        const a = pl[i],
          b = pl[i + 1];
        const parts = recClipSeg(polys, a, b);
        if (parts.length !== 1 || parts[0][0] > 1e-9 || parts[0][1] < 1 - 1e-9) cut = true;
        for (const [t0, t1] of parts) {
          const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0],
            p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
          if (cur && t0 < 1e-9 && Math.hypot(cur[cur.length - 1][0] - p0[0], cur[cur.length - 1][1] - p0[1]) < 1e-6)
            cur.push(p1);
          else {
            if (cur) nx.push(cur);
            cur = [p0, p1];
          }
          if (t1 < 1 - 1e-9) {
            nx.push(cur);
            cur = null;
          }
        }
        if (!parts.length && cur) {
          nx.push(cur);
          cur = null;
        }
      }
      if (cur) nx.push(cur);
    }
    pieces = nx;
  }
  pieces = pieces.filter(p => p.length > 1);
  pieces.cut = cut;
  return pieces;
}
/** Sutherland–Hodgman of a polygon by one clip polygon (exact for convex clips). */
function clipPolygon(poly, clip) {
  let out = poly;
  const area = clip.reduce((s, p, i) => {
    const q = clip[(i + 1) % clip.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const sg = area >= 0 ? 1 : -1;
  for (let i = 0; i < clip.length && out.length; i++) {
    const A = clip[i],
      B = clip[(i + 1) % clip.length];
    const inside = p => sg * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) >= -1e-9;
    const inp = out;
    out = [];
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k],
        Q = inp[(k + 1) % inp.length];
      const pi = inside(P),
        qi = inside(Q);
      if (pi) out.push(P);
      if (pi !== qi) {
        const dx = Q[0] - P[0],
          dy = Q[1] - P[1],
          ex = B[0] - A[0],
          ey = B[1] - A[1];
        const den = dx * ey - dy * ex;
        if (Math.abs(den) > 1e-12) {
          const t = ((A[0] - P[0]) * ey - (A[1] - P[1]) * ex) / den;
          out.push([P[0] + dx * t, P[1] + dy * t]);
        }
      }
    }
  }
  return out;
}

/** Arc from a bulge segment flattened (end point excluded). */
function bulgePts(a, b, bu, out) {
  const th = 4 * Math.atan(bu),
    ch = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (ch < 1e-9) return;
  const r = ch / (2 * Math.sin(th / 2));
  const mx = (a[0] + b[0]) / 2,
    my = (a[1] + b[1]) / 2,
    ux = (b[0] - a[0]) / ch,
    uy = (b[1] - a[1]) / ch;
  const d = r * Math.cos(th / 2);
  const cx = mx - uy * d,
    cy = my + ux * d;
  const a0 = Math.atan2(a[1] - cy, a[0] - cx),
    N = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 24))),
    R = Math.abs(r);
  for (let k = 1; k < N; k++) {
    const t = a0 + (th * k) / N;
    out.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]);
  }
}
/** Subpath (points + bulges) → plain points. */
function flatSub(sp) {
  const out = [];
  const n = sp.pts.length;
  for (let i = 0; i < n; i++) {
    out.push(sp.pts[i]);
    const b = sp.bul[i];
    if (b && (i + 1 < n || sp.closed)) bulgePts(sp.pts[i], sp.pts[(i + 1) % n], b, out);
  }
  if (sp.closed && n > 1) out.push(sp.pts[0]);
  return out;
}

const lum = c => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
const cdist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

/** Creates the recording context. */
export function cadRecorder(cad, opt) {
  const toW = opt.toWorld;
  const bg = cssColor(opt.bg || '#ffffff');
  // world mapping as an affine matrix (from three points)
  const o0 = toW(0, 0),
    ox = toW(1, 0),
    oy = toW(0, 1);
  const WM = [ox[0] - o0[0], ox[1] - o0[1], oy[0] - o0[0], oy[1] - o0[1], o0[0], o0[1]];
  const mcv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const mctx = mcv ? mcv.getContext('2d') : null;
  let st = {
    m: [1, 0, 0, 1, 0, 0],
    strokeStyle: '#000000',
    fillStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    dash: [],
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    clips: []
  };
  const stack = [];
  let path = [],
    sp = null;
  const W = () => mMul(WM, st.m);
  const wp = (x, y) => mApply(W(), x, y);
  const scaleOf = M => Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
  const isSim = M =>
    Math.abs(M[0] * M[2] + M[1] * M[3]) < 1e-6 * (M[0] ** 2 + M[1] ** 2 + 1e-30) &&
    Math.abs(Math.hypot(M[0], M[1]) - Math.hypot(M[2], M[3])) < 1e-6 * Math.hypot(M[0], M[1]);
  const newSub = p => {
    sp = { pts: [p], bul: [0], closed: false, arc: null };
    path.push(sp);
  };
  const lineToW = p => {
    if (!sp) return newSub(p);
    const L = sp.pts[sp.pts.length - 1];
    if (Math.hypot(L[0] - p[0], L[1] - p[1]) < 1e-9) return;
    sp.pts.push(p);
    sp.bul.push(0);
    sp.arc = null;
  };
  const styleOf = (s, a) => {
    const c = typeof s === 'string' ? cssColor(s) : null;
    return { c, a: (c ? c.a : 1) * st.globalAlpha * (a ?? 1) };
  };
  const props = (c, extra) => {
    const layer = opt.layer ? opt.layer() : '0';
    const L = cadLayer(cad, layer, extra && extra.layerColor ? { color: extra.layerColor } : {});
    const e = { layer: L.name };
    if (c) {
      const aci = aciOf(c);
      if (aci !== L.color) e.color = aci;
    }
    return e;
  };
  const penLw = () => {
    if (R.penMm != null) return lwOf(R.penMm);
    const p = opt.pen ? opt.pen() : null;
    if (p != null) return lwOf(p);
    return lwOf(st.lineWidth >= 2.3 ? 0.5 : 0.25);
  };
  const clipStack = () => st.clips;
  const emitPolyline = (pts, bul, closed, base) => {
    if (pts.length < 2) return;
    if (pts.length === 2 && !closed && !(bul && bul[0])) cadAdd(cad, { t: 'line', a: pts[0], b: pts[1], ...base });
    else cadAdd(cad, { t: 'pline', pts, bul: bul && bul.some(Boolean) ? bul : null, closed, ...base });
  };
  const doStroke = () => {
    const { c, a } = styleOf(st.strokeStyle);
    if (a < 0.04) return;
    if (c && bg && cdist(c, bg) < 24) return; // eraser strokes drawn in the paper colour
    const M = W();
    const base = { ...props(c), lw: penLw() };
    if (st.dash && st.dash.length && st.dash.some(v => v > 0)) {
      const k = scaleOf(M);
      base.lt = cadLtype(
        cad,
        st.dash.map(v => v * k)
      );
    }
    for (const s of path) {
      if (s.pts.length < 2 && !s.arc) continue;
      if (st.clips.length) {
        const flat = flatSub(s);
        const pieces = clipPolyline(clipStack(), flat);
        if (pieces.cut) {
          for (const pc of pieces) emitPolyline(pc, null, false, base);
          continue;
        }
      }
      if (s.arc) {
        const A = s.arc;
        if (A.full) cadAdd(cad, { t: 'circle', c: A.c, r: A.r, ...base });
        else cadAdd(cad, { t: 'arc', c: A.c, r: A.r, a0: A.a0, a1: A.a1, ...base });
        continue;
      }
      emitPolyline(
        s.pts.slice(),
        s.bul.slice(0, s.closed ? s.pts.length : s.pts.length - 1).concat(s.closed ? [] : [0]),
        s.closed,
        base
      );
    }
  };
  const doFill = () => {
    const { c, a } = styleOf(st.fillStyle);
    if (!c || a < 0.6) return;
    if (bg && cdist(c, bg) < 60) return;
    if (lum(c) > 0.62) return;
    const loops = [];
    for (const s of path) {
      let f = flatSub(s);
      if (f.length > 1 && Math.hypot(f[0][0] - f[f.length - 1][0], f[0][1] - f[f.length - 1][1]) < 1e-9) f.pop();
      if (f.length < 3) continue;
      for (const polys of st.clips) for (const cp of polys) f = clipPolygon(f, cp);
      if (f.length >= 3) loops.push(f);
    }
    if (loops.length) cadAdd(cad, { t: 'hatch', loops, ...props(c) });
  };
  const fontPx = () => {
    const m = String(st.font).match(/(\d+(?:\.\d+)?)px/);
    return m ? +m[1] : 10;
  };
  /** Family name of the canvas font (the first of the list): it goes into the file as the font of the text. */
  const fontFamily = () => {
    const m = String(st.font).match(/px\s+(?:"([^"]+)"|'([^']+)'|([^,"']+))/);
    return m ? (m[1] || m[2] || m[3] || '').trim() : '';
  };
  const doText = (s, x, y, maxW, fillS) => {
    s = String(s ?? '');
    if (!s.trim()) return;
    const { c, a } = styleOf(fillS);
    if (a < 0.08) return;
    if (c && bg && cdist(c, bg) < 24) return;
    const M = W();
    const p = mApply(M, x, y);
    for (const polys of st.clips) if (!insideEO(polys, p[0], p[1])) return;
    const ux = M[0],
      uy = M[1];
    const k = Math.hypot(ux, uy);
    const px = fontPx();
    const em = px * k;
    let rot = (Math.atan2(uy, ux) * 180) / Math.PI;
    // canvas y runs down, world y up: a mirrored matrix keeps the text upright
    if (M[0] * M[3] - M[1] * M[2] > 0) rot = -rot;
    const ha = { center: 1, right: 2, end: 2 }[st.textAlign] || 0;
    const va = { middle: 2, top: 3, hanging: 3, bottom: 1, ideographic: 1 }[st.textBaseline] || 0;
    let wf = 1;
    if (maxW != null && mctx) {
      mctx.font = st.font;
      const tw = mctx.measureText(s).width;
      if (tw > maxW && tw > 0) wf = Math.max(0.3, maxW / tw);
    }
    const font = fontFamily();
    cadAdd(cad, {
      t: 'text',
      p,
      s,
      h: em * 0.7,
      rot: Math.abs(rot) < 1e-6 ? 0 : rot,
      ha,
      va,
      wf,
      ...(font ? { font } : {}),
      ...props(c)
    });
  };
  const arcW = (x, y, r, a0, a1, ccw) => {
    const TAU = Math.PI * 2;
    let sw;
    if (!ccw) {
      sw = a1 - a0;
      if (sw >= TAU - 1e-9) sw = TAU;
      else sw = ((sw % TAU) + TAU) % TAU;
    } else {
      sw = a0 - a1;
      if (sw >= TAU - 1e-9) sw = TAU;
      else sw = ((sw % TAU) + TAU) % TAU;
      sw = -sw;
    }
    const M = W();
    const ps = mApply(M, x + r * Math.cos(a0), y + r * Math.sin(a0));
    const pe = mApply(M, x + r * Math.cos(a0 + sw), y + r * Math.sin(a0 + sw));
    const was = sp && sp.pts.length;
    if (sp) lineToW(ps);
    else newSub(ps);
    if (Math.abs(sw) < 1e-9) return;
    if (!isSim(M)) {
      const N = Math.max(4, Math.ceil(Math.abs(sw) / (Math.PI / 24)));
      for (let k = 1; k <= N; k++) {
        const t = a0 + (sw * k) / N;
        lineToW(mApply(M, x + r * Math.cos(t), y + r * Math.sin(t)));
      }
      return;
    }
    const det = M[0] * M[3] - M[1] * M[2];
    const swW = det < 0 ? -sw : sw;
    const cW = mApply(M, x, y),
      rW = r * scaleOf(M);
    const full = Math.abs(sw) >= TAU - 1e-9;
    if (full) {
      const mid = mApply(M, x + r * Math.cos(a0 + sw / 2), y + r * Math.sin(a0 + sw / 2));
      const b = Math.tan(swW / 2 / 4);
      sp.bul[sp.bul.length - 1] = b;
      sp.pts.push(mid);
      sp.bul.push(b);
      sp.pts.push(pe);
      sp.bul.push(0);
    } else {
      sp.bul[sp.bul.length - 1] = Math.tan(swW / 4);
      sp.pts.push(pe);
      sp.bul.push(0);
    }
    // a subpath that is nothing but this arc is written as ARC / CIRCLE
    if (!was || sp.pts.length === (full ? 3 : 2)) {
      const s0 = (Math.atan2(ps[1] - cW[1], ps[0] - cW[0]) * 180) / Math.PI,
        e0 = (Math.atan2(pe[1] - cW[1], pe[0] - cW[0]) * 180) / Math.PI;
      sp.arc = full
        ? { full: true, c: cW, r: rW }
        : swW > 0
          ? { c: cW, r: rW, a0: s0, a1: e0 }
          : { c: cW, r: rW, a0: e0, a1: s0 };
    } else sp.arc = null;
  };
  const R = {
    canvas: { width: 4096, height: 4096, style: {} },
    __cadRecorder: true,
    save() {
      stack.push({ ...st, m: st.m.slice(), dash: st.dash.slice(), clips: st.clips.slice() });
    },
    restore() {
      if (stack.length) st = stack.pop();
    },
    setTransform(a, b, c, d, e, f) {
      if (typeof a === 'object' && a) st.m = [a.a, a.b, a.c, a.d, a.e, a.f];
      else st.m = [a, b, c, d, e, f].map(v => +v || 0);
    },
    resetTransform() {
      st.m = [1, 0, 0, 1, 0, 0];
    },
    getTransform() {
      const [a, b, c, d, e, f] = st.m;
      return { a, b, c, d, e, f, is2D: true, isIdentity: a === 1 && b === 0 && c === 0 && d === 1 && !e && !f };
    },
    transform(a, b, c, d, e, f) {
      st.m = mMul(st.m, [a, b, c, d, e, f]);
    },
    translate(x, y) {
      st.m = mMul(st.m, [1, 0, 0, 1, x, y]);
    },
    scale(x, y) {
      st.m = mMul(st.m, [x, 0, 0, y ?? x, 0, 0]);
    },
    rotate(t) {
      const c = Math.cos(t),
        s = Math.sin(t);
      st.m = mMul(st.m, [c, s, -s, c, 0, 0]);
    },
    beginPath() {
      path = [];
      sp = null;
    },
    moveTo(x, y) {
      newSub(wp(x, y));
    },
    lineTo(x, y) {
      lineToW(wp(x, y));
    },
    closePath() {
      if (!sp) return;
      if (sp.pts.length > 2) {
        const f = sp.pts[0],
          l = sp.pts[sp.pts.length - 1];
        if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-9 && !sp.bul[sp.bul.length - 2]) {
          sp.pts.pop();
          sp.bul.pop();
        }
      }
      if (sp.arc && !sp.arc.full) sp.arc = null;
      if (!sp.arc) sp.closed = true;
      const st0 = sp.pts[0];
      newSub(st0);
    },
    rect(x, y, w, h) {
      newSub(wp(x, y));
      lineToW(wp(x + w, y));
      lineToW(wp(x + w, y + h));
      lineToW(wp(x, y + h));
      sp.closed = true;
      newSub(wp(x, y));
    },
    roundRect(x, y, w, h) {
      R.rect(x, y, w, h);
    },
    arc(x, y, r, a0, a1, ccw) {
      if (!(r >= 0)) return;
      arcW(x, y, r, a0, a1, !!ccw);
    },
    arcTo(x1, y1) {
      lineToW(wp(x1, y1));
    },
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
      const TAU = Math.PI * 2;
      let sw = ccw ? -(((a0 - a1) % TAU) + TAU) % TAU : (((a1 - a0) % TAU) + TAU) % TAU;
      if (Math.abs(a1 - a0) >= TAU - 1e-9) sw = ccw ? -TAU : TAU;
      const N = Math.max(8, Math.ceil(Math.abs(sw) / (Math.PI / 24)));
      const c = Math.cos(rot),
        s = Math.sin(rot);
      for (let k = 0; k <= N; k++) {
        const t = a0 + (sw * k) / N;
        const ex = rx * Math.cos(t),
          ey = ry * Math.sin(t);
        const p = wp(x + ex * c - ey * s, y + ex * s + ey * c);
        if (k === 0 && !sp) newSub(p);
        else lineToW(p);
      }
    },
    bezierCurveTo(x1, y1, x2, y2, x, y) {
      if (!sp) return;
      const M = W();
      const inv = invert(M);
      const p0 = mApply(inv, ...sp.pts[sp.pts.length - 1]);
      for (let k = 1; k <= 12; k++) {
        const t = k / 12,
          u = 1 - t;
        lineToW(
          wp(
            u * u * u * p0[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
            u * u * u * p0[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y
          )
        );
      }
    },
    quadraticCurveTo(x1, y1, x, y) {
      if (!sp) return;
      const inv = invert(W());
      const p0 = mApply(inv, ...sp.pts[sp.pts.length - 1]);
      for (let k = 1; k <= 10; k++) {
        const t = k / 10,
          u = 1 - t;
        lineToW(wp(u * u * p0[0] + 2 * u * t * x1 + t * t * x, u * u * p0[1] + 2 * u * t * y1 + t * t * y));
      }
    },
    stroke(p2) {
      if (p2 && p2.__path) {
        const keep = path;
        path = p2.__path;
        doStroke();
        path = keep;
      } else doStroke();
    },
    fill(a) {
      if (a && a.__path) {
        const keep = path;
        path = a.__path;
        doFill();
        path = keep;
      } else doFill();
    },
    clip() {
      const polys = path
        .map(s => {
          const f = flatSub(s);
          if (f.length > 1 && Math.hypot(f[0][0] - f[f.length - 1][0], f[0][1] - f[f.length - 1][1]) < 1e-9) f.pop();
          return f;
        })
        .filter(f => f.length >= 3);
      if (polys.length) st.clips = st.clips.concat([polys]);
    },
    fillRect(x, y, w, h) {
      const keep = path,
        ks = sp;
      path = [];
      R.rect(x, y, w, h);
      doFill();
      path = keep;
      sp = ks;
    },
    strokeRect(x, y, w, h) {
      const keep = path,
        ks = sp;
      path = [];
      R.rect(x, y, w, h);
      doStroke();
      path = keep;
      sp = ks;
    },
    clearRect() {},
    fillText(s, x, y, mw) {
      doText(s, x, y, mw, st.fillStyle);
    },
    strokeText(s, x, y, mw) {
      doText(s, x, y, mw, st.strokeStyle);
    },
    measureText(s) {
      if (!mctx)
        return {
          width: String(s).length * fontPx() * 0.55,
          actualBoundingBoxAscent: fontPx() * 0.7,
          actualBoundingBoxDescent: fontPx() * 0.2
        };
      mctx.font = st.font;
      return mctx.measureText(s);
    },
    setLineDash(d) {
      st.dash = Array.isArray(d) ? d.slice() : [];
    },
    getLineDash() {
      return st.dash.slice();
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    createConicGradient() {
      return { addColorStop() {} };
    },
    createPattern() {
      return null;
    },
    drawImage() {},
    /** An SVG drawing (sheet item) painted as vectors into the box x, y, w, h of the current space. */
    drawSvg(svgText, x, y, w, h) {
      const root = xmlParse(String(svgText));
      if (!root) return;
      const [vx, vy, vw, vh] = svgViewBox(root);
      R.save();
      R.translate(x, y);
      R.scale(w / (vw || 1), h / (vh || 1));
      R.translate(-vx, -vy);
      try {
        svgPaint(R, root, { pen: sw => (R.penMm = sw * scaleOf(W())) });
      } finally {
        R.penMm = null;
        R.restore();
      }
    },
    putImageData() {},
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(0, (w | 0) * (h | 0) * 4)) };
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(0, (w | 0) * (h | 0) * 4)) };
    },
    isPointInPath() {
      return false;
    },
    isPointInStroke() {
      return false;
    }
  };
  // plain style properties
  for (const k of ['strokeStyle', 'fillStyle', 'lineWidth', 'globalAlpha', 'font', 'textAlign', 'textBaseline'])
    Object.defineProperty(R, k, {
      get: () => st[k],
      set: v => {
        if (k === 'globalAlpha' || k === 'lineWidth') {
          v = +v;
          if (!Number.isFinite(v)) return;
        }
        st[k] = v;
      }
    });
  for (const k of [
    'lineCap',
    'lineJoin',
    'miterLimit',
    'lineDashOffset',
    'shadowBlur',
    'shadowColor',
    'shadowOffsetX',
    'shadowOffsetY',
    'globalCompositeOperation',
    'imageSmoothingEnabled',
    'imageSmoothingQuality',
    'filter',
    'direction',
    'letterSpacing',
    'fontKerning'
  ]) {
    let v;
    Object.defineProperty(R, k, { get: () => v, set: x => (v = x) });
  }
  return R;
}
function invert(m) {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-30;
  const a = m[3] / det,
    b = -m[1] / det,
    c = -m[2] / det,
    d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
