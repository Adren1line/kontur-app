/**
 * io/svg-cad.js
 *
 * SVG drawings (furniture sheets, drilling maps, cutting maps — all drawn in sheet millimetres)
 * → CAD document. The SVG is walked element by element and painted through the recording context
 * (io/cad-record.js), so lines, arcs, texts, dashes and solid fills come out exactly as on the sheet.
 */
import { cadRecorder } from './cad-record.js';

/** Parses an SVG transform attribute → [a,b,c,d,e,f]. */
function svgTf(s) {
  let m = [1, 0, 0, 1, 0, 0];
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
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let r;
  while ((r = re.exec(s || ''))) {
    const v = r[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    switch (r[1]) {
      case 'matrix':
        mul(v);
        break;
      case 'translate':
        mul([1, 0, 0, 1, v[0] || 0, v[1] || 0]);
        break;
      case 'scale':
        mul([v[0], 0, 0, v[1] ?? v[0], 0, 0]);
        break;
      case 'rotate': {
        const t = ((v[0] || 0) * Math.PI) / 180,
          c = Math.cos(t),
          s_ = Math.sin(t);
        const cx = v[1] || 0,
          cy = v[2] || 0;
        mul([1, 0, 0, 1, cx, cy]);
        mul([c, s_, -s_, c, 0, 0]);
        mul([1, 0, 0, 1, -cx, -cy]);
        break;
      }
      case 'skewX':
        mul([1, 0, Math.tan(((v[0] || 0) * Math.PI) / 180), 1, 0, 0]);
        break;
      case 'skewY':
        mul([1, Math.tan(((v[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]);
        break;
    }
  }
  return m;
}
/** Path data → canvas calls on ctx (absolute and relative commands, arcs included). */
function svgPath(ctx, d) {
  const tk = String(d || '').match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
  let i = 0,
    cmd = '',
    x = 0,
    y = 0,
    sx = 0,
    sy = 0,
    qx = null,
    qy = null,
    cx2 = null,
    cy2 = null;
  const num = () => +tk[i++];
  const isNum = () => i < tk.length && !/^[a-zA-Z]$/.test(tk[i]);
  while (i < tk.length) {
    if (/^[a-zA-Z]$/.test(tk[i])) cmd = tk[i++];
    const rel = cmd === cmd.toLowerCase(),
      C = cmd.toUpperCase();
    const ox = rel ? x : 0,
      oy = rel ? y : 0;
    switch (C) {
      case 'M':
        x = ox + num();
        y = oy + num();
        ctx.moveTo(x, y);
        sx = x;
        sy = y;
        cmd = rel ? 'l' : 'L';
        break;
      case 'L':
        x = ox + num();
        y = oy + num();
        ctx.lineTo(x, y);
        break;
      case 'H':
        x = ox + num();
        ctx.lineTo(x, y);
        break;
      case 'V':
        y = (rel ? y : 0) + num();
        ctx.lineTo(x, y);
        break;
      case 'C': {
        const a = ox + num(),
          b = oy + num(),
          c = ox + num(),
          e = oy + num();
        x = ox + num();
        y = oy + num();
        ctx.bezierCurveTo(a, b, c, e, x, y);
        cx2 = c;
        cy2 = e;
        break;
      }
      case 'S': {
        const a = cx2 == null ? x : 2 * x - cx2,
          b = cy2 == null ? y : 2 * y - cy2;
        const c = ox + num(),
          e = oy + num();
        x = ox + num();
        y = oy + num();
        ctx.bezierCurveTo(a, b, c, e, x, y);
        cx2 = c;
        cy2 = e;
        break;
      }
      case 'Q': {
        qx = ox + num();
        qy = oy + num();
        x = ox + num();
        y = oy + num();
        ctx.quadraticCurveTo(qx, qy, x, y);
        break;
      }
      case 'T': {
        qx = qx == null ? x : 2 * x - qx;
        qy = qy == null ? y : 2 * y - qy;
        x = ox + num();
        y = oy + num();
        ctx.quadraticCurveTo(qx, qy, x, y);
        break;
      }
      case 'A': {
        let rx = Math.abs(num()),
          ry = Math.abs(num());
        const phi = (num() * Math.PI) / 180,
          fa = num(),
          fs = num();
        const x2 = ox + num(),
          y2 = oy + num();
        svgArc(ctx, x, y, x2, y2, rx, ry, phi, fa, fs);
        x = x2;
        y = y2;
        break;
      }
      case 'Z':
        ctx.closePath();
        x = sx;
        y = sy;
        break;
      default:
        i++;
    }
    if (C !== 'C' && C !== 'S') cx2 = cy2 = null;
    if (C !== 'Q' && C !== 'T') qx = qy = null;
    if (C === 'Z' && isNum()) cmd = 'L';
  }
}
/** SVG endpoint arc → centre parameterisation → ctx.arc / ctx.ellipse. */
function svgArc(ctx, x1, y1, x2, y2, rx, ry, phi, fa, fs) {
  if (!rx || !ry) return ctx.lineTo(x2, y2);
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2;
  const x1p = c * dx + s * dy,
    y1p = -s * dx + c * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let k = Math.sqrt(Math.max(0, num / den));
  if (fa === fs) k = -k;
  const cxp = (k * rx * y1p) / ry,
    cyp = (-k * ry * x1p) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2,
    cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI;
  else if (fs && dt < 0) dt += 2 * Math.PI;
  if (Math.abs(rx - ry) < 1e-9 * Math.max(rx, ry)) ctx.arc(cx, cy, rx, t1 + phi, t1 + phi + dt, !fs);
  else ctx.ellipse(cx, cy, rx, ry, phi, t1, t1 + dt, !fs);
}
/** Minimal XML parser (well-formed SVG): nodes with nodeName, nodeType, getAttribute, childNodes, textContent. */
export function xmlParse(src) {
  const ent = t =>
    t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
      e[0] === '#'
        ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1))
        : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]
    );
  const mkEl = (name, attrs) => ({
    nodeType: 1,
    nodeName: name,
    attrs,
    childNodes: [],
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    },
    get textContent() {
      return this.childNodes.map(c => (c.nodeType === 3 ? c.text : c.textContent)).join('');
    }
  });
  const top = mkEl('#document', {});
  const stack = [top];
  const re =
    /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    const cur = stack[stack.length - 1];
    if (m[1] != null) cur.childNodes.push({ nodeType: 3, text: m[1] });
    else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      const attrs = {};
      const ar = /([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a;
      while ((a = ar.exec(m[4] || ''))) attrs[a[1]] = ent(a[3] ?? a[4] ?? '');
      const el = mkEl(m[3], attrs);
      cur.childNodes.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] != null && m[6].trim()) cur.childNodes.push({ nodeType: 3, text: ent(m[6]) });
  }
  return top.childNodes.find(n => n.nodeType === 1) || null;
}
/** Presentation attribute or style property. */
function svgAttr(el, name, inh) {
  const st = el.getAttribute('style');
  if (st) {
    const m = st.match(new RegExp('(?:^|;)\\s*' + name + '\\s*:\\s*([^;]+)'));
    if (m) return m[1].trim();
  }
  const a = el.getAttribute(name);
  return a != null ? a : inh ? inh[name] : null;
}
const SVG_INH = [
  'stroke',
  'fill',
  'stroke-width',
  'stroke-dasharray',
  'font-size',
  'font-family',
  'text-anchor',
  'fill-opacity',
  'stroke-opacity',
  'opacity',
  'dominant-baseline'
];

/**
 * Walks a parsed SVG and paints it with canvas calls on ctx (a recorder or a real canvas).
 * hooks: { el(el, style) — before each element, pen(strokeWidth) — before each stroke }.
 */
export function svgPaint(ctx0, root, hooks = {}) {
  // path box in the local coordinates of the element — the area a pattern fill has to cover
  let bb = null;
  const grow = (x, y) => {
    if (!bb) bb = [x, y, x, y];
    else {
      if (x < bb[0]) bb[0] = x;
      if (y < bb[1]) bb[1] = y;
      if (x > bb[2]) bb[2] = x;
      if (y > bb[3]) bb[3] = y;
    }
  };
  const PTS = {
    moveTo: a => [[a[0], a[1]]],
    lineTo: a => [[a[0], a[1]]],
    bezierCurveTo: a => [
      [a[0], a[1]],
      [a[2], a[3]],
      [a[4], a[5]]
    ],
    quadraticCurveTo: a => [
      [a[0], a[1]],
      [a[2], a[3]]
    ],
    rect: a => [
      [a[0], a[1]],
      [a[0] + a[2], a[1] + a[3]]
    ],
    arc: a => [
      [a[0] - a[2], a[1] - a[2]],
      [a[0] + a[2], a[1] + a[2]]
    ],
    ellipse: a => [
      [a[0] - a[2], a[1] - a[3]],
      [a[0] + a[2], a[1] + a[3]]
    ]
  };
  const ctx = new Proxy(ctx0, {
    get(t, k) {
      const v = t[k];
      if (typeof v !== 'function') return v;
      return (...a) => {
        if (k === 'beginPath') bb = null;
        else if (PTS[k]) for (const p of PTS[k](a)) grow(p[0], p[1]);
        return v.apply(t, a);
      };
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    }
  });
  // patterns of the document by id (a fill="url(#id)" is drawn as the pattern lines clipped to the shape)
  const pats = new Map();
  (function seek(n) {
    if (n.nodeType !== 1) return;
    if (n.nodeName.toLowerCase() === 'pattern' && n.getAttribute('id')) pats.set(n.getAttribute('id'), n);
    for (const c of n.childNodes) seek(c);
  })(root);
  const walk = (el, inh) => {
    if (el.nodeType !== 1) return;
    const tag = el.nodeName.toLowerCase();
    if (
      tag === 'defs' ||
      tag === 'clippath' ||
      tag === 'mask' ||
      tag === 'style' ||
      tag === 'title' ||
      tag === 'metadata'
    )
      return;
    if (svgAttr(el, 'display') === 'none' || svgAttr(el, 'visibility') === 'hidden') return;
    const S = {};
    for (const k of SVG_INH) S[k] = svgAttr(el, k, inh);
    ctx.save();
    const tf = el.getAttribute('transform');
    if (tf) ctx.transform(...svgTf(tf));
    const op = parseFloat(S.opacity ?? 1);
    if (Number.isFinite(op) && el.getAttribute('opacity') != null) ctx.globalAlpha *= op;
    if (hooks.el) hooks.el(el, S);
    const f = a => parseFloat(el.getAttribute(a)) || 0;
    const hatchFill = (pat, box, S0) => {
      const w = parseFloat(pat.getAttribute('width')) || 0,
        h = parseFloat(pat.getAttribute('height')) || 0;
      if (!(w > 0 && h > 0)) return;
      const M = svgTf(
        (pat.getAttribute('patternTransform') || '') +
          ' translate(' +
          (parseFloat(pat.getAttribute('x')) || 0) +
          ',' +
          (parseFloat(pat.getAttribute('y')) || 0) +
          ')'
      );
      const det = M[0] * M[3] - M[1] * M[2];
      if (Math.abs(det) < 1e-12) return;
      let u0 = Infinity,
        u1 = -Infinity,
        v0 = Infinity,
        v1 = -Infinity;
      for (const [x, y] of [
        [box[0], box[1]],
        [box[2], box[1]],
        [box[2], box[3]],
        [box[0], box[3]]
      ]) {
        const px = x - M[4],
          py = y - M[5];
        const u = (M[3] * px - M[2] * py) / det,
          v = (-M[1] * px + M[0] * py) / det;
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
      const i0 = Math.floor(u0 / w),
        i1 = Math.ceil(u1 / w),
        j0 = Math.floor(v0 / h),
        j1 = Math.ceil(v1 / h);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 40000) return;
      const keep = bb;
      ctx.save();
      ctx.clip();
      ctx.transform(...M);
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          ctx.save();
          ctx.translate(i * w, j * h);
          for (const c of pat.childNodes) walk(c, { fill: 'none' });
          ctx.restore();
        }
      ctx.restore();
      bb = keep;
    };
    const paint = () => {
      const fill = S.fill == null ? '#000' : S.fill;
      const um = /^url\(\s*['"]?#([^)'"\s]+)/.exec(fill || '');
      if (fill && fill !== 'none' && !/^url/.test(fill)) {
        ctx.save();
        ctx.fillStyle = fill;
        ctx.globalAlpha *= parseFloat(S['fill-opacity'] ?? 1);
        ctx.fill();
        ctx.restore();
      }
      const stroke = S.stroke;
      if (stroke && stroke !== 'none' && !/^url/.test(stroke)) {
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.globalAlpha *= parseFloat(S['stroke-opacity'] ?? 1);
        const sw = parseFloat(S['stroke-width'] ?? 1) || 0.25;
        if (hooks.pen) hooks.pen(sw);
        ctx.lineWidth = sw;
        const da = S['stroke-dasharray'];
        ctx.setLineDash(
          da && da !== 'none'
            ? da
                .split(/[\s,]+/)
                .map(Number)
                .filter(v => v >= 0)
            : []
        );
        ctx.stroke();
        ctx.restore();
      }
      // the pattern after the outline: its lines clip against the path that is still current
      if (um && pats.has(um[1]) && bb) hatchFill(pats.get(um[1]), bb.slice());
    };
    switch (tag) {
      case 'svg':
      case 'g':
      case 'a':
        for (const c of el.childNodes) walk(c, S);
        break;
      case 'line':
        ctx.beginPath();
        ctx.moveTo(f('x1'), f('y1'));
        ctx.lineTo(f('x2'), f('y2'));
        S.fill = 'none';
        paint();
        break;
      case 'rect':
        ctx.beginPath();
        ctx.rect(f('x'), f('y'), f('width'), f('height'));
        paint();
        break;
      case 'circle':
        ctx.beginPath();
        ctx.moveTo(f('cx') + f('r'), f('cy'));
        ctx.arc(f('cx'), f('cy'), f('r'), 0, Math.PI * 2);
        paint();
        break;
      case 'ellipse':
        ctx.beginPath();
        ctx.ellipse(f('cx'), f('cy'), f('rx'), f('ry'), 0, 0, Math.PI * 2);
        ctx.closePath();
        paint();
        break;
      case 'polyline':
      case 'polygon': {
        const v = (el.getAttribute('points') || '')
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        ctx.beginPath();
        for (let k = 0; k + 1 < v.length; k += 2) k ? ctx.lineTo(v[k], v[k + 1]) : ctx.moveTo(v[k], v[k + 1]);
        if (tag === 'polygon') ctx.closePath();
        paint();
        break;
      }
      case 'path':
        ctx.beginPath();
        svgPath(ctx, el.getAttribute('d'));
        paint();
        break;
      case 'text': {
        const fs = parseFloat(S['font-size'] ?? 3.5) || 3.5;
        ctx.font = `${fs}px Arial`;
        ctx.textAlign = { middle: 'center', end: 'right' }[S['text-anchor']] || 'left';
        ctx.textBaseline =
          { middle: 'middle', central: 'middle', hanging: 'top', 'text-before-edge': 'top' }[S['dominant-baseline']] ||
          'alphabetic';
        const fill = S.fill == null ? '#000' : S.fill;
        ctx.fillStyle = fill === 'none' ? '#000' : fill;
        const tsp = [...el.childNodes].filter(n => n.nodeType === 1 && n.nodeName.toLowerCase() === 'tspan');
        if (tsp.length)
          for (const t of tsp) {
            const tx = t.getAttribute('x') != null ? parseFloat(t.getAttribute('x')) : f('x');
            const ty =
              t.getAttribute('y') != null
                ? parseFloat(t.getAttribute('y'))
                : f('y') + (parseFloat(t.getAttribute('dy')) || 0);
            ctx.fillText(t.textContent, tx, ty);
          }
        else ctx.fillText(el.textContent, f('x'), f('y'));
        break;
      }
    }
    ctx.restore();
  };
  walk(root, {});
}
/** viewBox of a parsed SVG: [x, y, w, h]. */
export function svgViewBox(root) {
  const vb = (root.getAttribute('viewBox') || '')
    .split(/[\s,]+/)
    .map(Number)
    .filter(Number.isFinite);
  if (vb.length === 4) return vb;
  return [0, 0, parseFloat(root.getAttribute('width')) || 420, parseFloat(root.getAttribute('height')) || 297];
}
/**
 * Paints one SVG document into a CAD document (sheet millimetres, y up).
 * opt: { dx, dy — offset of the sheet in the drawing; layer(el, style) → layer name }
 */
export function svgToCad(cad, svgText, opt = {}) {
  const root = xmlParse(String(svgText));
  if (!root || root.nodeName.toLowerCase() !== 'svg') throw new Error('Не SVG');
  const [x0, y0, , Hh] = svgViewBox(root);
  const dx = opt.dx || 0,
    dy = opt.dy || 0;
  let curEl = null,
    curSt = null,
    pen = 0.25;
  const ctx = cadRecorder(cad, {
    toWorld: (x, y) => [x - x0 + dx, Hh - (y - y0) + dy],
    layer: () => (opt.layer ? opt.layer(curEl, curSt) : curEl && curEl.nodeName === 'text' ? 'Текст' : 'Чертёж'),
    pen: () => pen,
    bg: '#ffffff'
  });
  svgPaint(ctx, root, {
    el: (el, st) => {
      curEl = el;
      curSt = st;
    },
    pen: w => (pen = w)
  });
  return cad;
}
