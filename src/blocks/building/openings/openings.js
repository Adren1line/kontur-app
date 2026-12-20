/**
 * blocks/building/openings/openings.js
 *
 * Door openings without a door (проёмы): rectangular, arches (semicircular, segmental, elliptic, pointed), sloped or
 * trapezoid tops and free polygons, with rounded corners. The wall is cut by the bounding box (like doors/windows)
 * and the part of the box outside the outline is filled back (openingFills), so every function that works with
 * rectangular openings keeps working; areas, perimeters and the specification use the real outline.
 */
import { S, ensureLayer, pickable, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { C, TFONT, ctx } from '../../../core/env.js';
import {
  P,
  add,
  clamp,
  dist,
  dot,
  filletPoly,
  fmt,
  fmtNum,
  inPoly,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  segPt,
  sub,
  triPolyXY
} from '../../../core/geom.js';
import { addEnt } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { XT } from '../../../core/xt.js';
import { defineTools, kw } from '../../commands/index.js';
import { hiddenDoorFor } from '../../furniture/index.js';
import { log, xGroups } from '../../uikit/index.js';
import { drawEnt, pathPoly, seg, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { floorLo } from '../slabs/z-limit.js';
import { isKnauf } from '../walls/wall-types.js';
import { opInfo, wallInfo } from '../walls/walls.js';
import {
  OPENING_BUSY_MSG,
  OPENING_OFF_MSG,
  openingOff,
  openingOffGroup,
  openingRehost,
  openingSlot
} from './opening-place.js';
import { winOpRects } from './windows.js';

const OPSHAPE = {
  rect: 'Прямоугольный',
  arch: 'Арка полуциркульная',
  segment: 'Арка лучковая (сегментная)',
  ellipse: 'Арка эллиптическая',
  gothic: 'Арка стрельчатая',
  slope: 'Скошенный верх',
  trap: 'Трапеция (сужение кверху)',
  poly: 'Произвольный контур'
};
const OPREVEAL = {
  plaster: 'Откосы: штукатурка + арочный уголок',
  gkl: 'Откосы: ГКЛ (гнутый на арке)',
  tile: 'Откосы: плитка',
  none: 'Без отделки откосов'
};
export function opDefaults() {
  return {
    w: 900,
    h: 2100,
    sill: 0,
    shape: 'rect',
    rise: 300,
    r: 0,
    rb: 0,
    hL: 2100,
    hR: 1800,
    wt: 600,
    poly: '0,0; 900,0; 900,1900; 600,2100; 0,2100',
    reveal: 'plaster',
    casing: false,
    casingW: 70
  };
}
const opShapeName = o => OPSHAPE[o.shape] || OPSHAPE.rect;

/**
 * Outline of the opening in wall-local coordinates: x along the wall from −w/2 to +w/2 (centre at o.t),
 * z from the floor. Counter-clockwise, starting at the bottom left. Bounding box: w × h above sill.
 */
export function opOutline(o, segs = 10) {
  const w = +o.w,
    h = +o.h,
    s = +o.sill || 0,
    x0 = -w / 2,
    x1 = w / 2,
    top = s + h;
  const f = clamp(+o.rise || 0, 1, h - 1);
  let pts;
  const arcTop = (cx, cz, R, aFrom, aTo) => {
    const k = Math.max(4, Math.ceil((Math.abs(aTo - aFrom) / Math.PI) * segs * 2));
    return Array.from({ length: k + 1 }, (_, i) => {
      const a = aFrom + ((aTo - aFrom) * i) / k;
      return [cx + R * Math.cos(a), cz + R * Math.sin(a)];
    });
  };
  switch (o.shape) {
    case 'arch': {
      const R = w / 2,
        zs = Math.max(s + 1, top - R);
      pts = [[x0, s], [x1, s], ...arcTop(0, zs, R, 0, Math.PI)];
      break;
    }
    case 'segment': {
      const ff = Math.min(f, w / 2),
        R = (ff * ff + (w * w) / 4) / (2 * ff),
        zc = top - R,
        a = Math.asin(clamp(w / 2 / R, -1, 1));
      pts = [[x0, s], [x1, s], ...arcTop(0, zc, R, Math.PI / 2 - a, Math.PI / 2 + a)];
      pts[2][1] = Math.max(pts[2][1], s + 1);
      pts[pts.length - 1][1] = Math.max(pts[pts.length - 1][1], s + 1);
      break;
    }
    case 'ellipse': {
      const zs = Math.max(s + 1, top - f),
        k = segs * 2;
      pts = [
        [x0, s],
        [x1, s]
      ];
      for (let i = 0; i <= k; i++) {
        const a = (Math.PI * i) / k;
        pts.push([(w / 2) * Math.cos(a), zs + f * Math.sin(a)]);
      }
      break;
    }
    case 'gothic': {
      const ff = Math.max(f, w / 2 + 1),
        c = (ff * ff - (w * w) / 4) / w,
        R = w / 2 + c,
        zs = Math.max(s + 1, top - ff);
      const aR = Math.atan2(ff, c); // arc of the right half: centre (−c, zs), from angle 0 to aR
      const right = arcTop(-c, zs, R, 0, aR),
        left = arcTop(c, zs, R, Math.PI - aR, Math.PI);
      pts = [[x0, s], [x1, s], ...right, ...left.slice(1)];
      break;
    }
    case 'slope':
      pts = [
        [x0, s],
        [x1, s],
        [x1, s + clamp(+o.hR || h, 10, h)],
        [x0, s + clamp(+o.hL || h, 10, h)]
      ];
      break;
    case 'trap': {
      const wt = clamp(+o.wt || w, 10, w);
      pts = [
        [x0, s],
        [x1, s],
        [wt / 2, top],
        [-wt / 2, top]
      ];
      break;
    }
    case 'poly': {
      const q = parsePolyStr(o.poly);
      if (q.length >= 3) {
        const xs = q.map(p => p[0]),
          zs = q.map(p => p[1]);
        const mx = Math.min(...xs),
          Mx = Math.max(...xs),
          mz = Math.min(...zs),
          Mz = Math.max(...zs);
        const sx = w / Math.max(1, Mx - mx),
          sz = h / Math.max(1, Mz - mz);
        pts = q.map(([x, z]) => [x0 + (x - mx) * sx, s + (z - mz) * sz]);
        if (polyArea(pts.map(([x, z]) => P(x, z))) < 0) pts.reverse();
        break;
      }
    }
    // falls through to a rectangle for an invalid polygon
    default:
      pts = [
        [x0, s],
        [x1, s],
        [x1, top],
        [x0, top]
      ];
  }
  // rounded corners: upper corners get r, corners on the bottom line get rb (only above the floor)
  if ((+o.r || 0) > 0 || ((+o.rb || 0) > 0 && s > 0)) {
    const P2 = pts.map(([x, z]) => P(x, z));
    const R = filletPoly(
      P2,
      i => {
        const onBottom = Math.abs(pts[i][1] - s) < 0.5;
        if (onBottom) return s > 0 ? +o.rb || 0 : 0;
        // vertices that are already part of an arc are not rounded again
        const a = pts[(i - 1 + pts.length) % pts.length],
          b = pts[(i + 1) % pts.length];
        const da = Math.hypot(a[0] - pts[i][0], a[1] - pts[i][1]),
          db = Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]);
        return Math.min(da, db) < Math.min(w, h) / (segs * 1.5) ? 0 : +o.r || 0;
      },
      Math.max(4, segs / 2)
    );
    pts = R.map(p => [p.x, p.y]);
  }
  return pts;
}
function parsePolyStr(s) {
  return String(s || '')
    .split(/[;\n]/)
    .map(t => t.split(/[, ]+/).filter(Boolean).map(Number))
    .filter(a => a.length >= 2 && a.every(isFinite))
    .map(a => [a[0], a[1]]);
}
const isRectOutline = o =>
  (o.shape || 'rect') === 'rect' && !((+o.r || 0) > 0) && !((+o.rb || 0) > 0 && (+o.sill || 0) > 0);
/** Area of the opening, m² (real outline). Works for doors and windows too (rectangles). */
export function opArea(o) {
  if (o.type !== 'opening' || isRectOutline(o)) return (o.w * o.h) / 1e6;
  return Math.abs(polyArea(opOutline(o).map(([x, z]) => P(x, z)))) / 1e6;
}
/** Perimeter of the opening except the bottom on the floor (= length of reveals), mm; and the curved part of it. */
function opReveal(o) {
  const pts = opOutline(o),
    s = +o.sill || 0;
  let L = 0,
    curved = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    if (s === 0 && Math.abs(a[1] - s) < 0.5 && Math.abs(b[1] - s) < 0.5) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    L += l;
    if (Math.abs(b[0] - a[0]) > 0.5 && Math.abs(b[1] - a[1]) > 0.5 && l < Math.max(o.w, o.h) / 6) curved += l;
  }
  return { L, curved };
}
/**
 * Parts of the bounding box of the opening that are wall again (above an arch, beside rounded corners…):
 * polygons in wall-local (x, z), x measured from the wall start. Used by the 3D wall.
 */
export function openingFills(o, t) {
  if (o.type === 'window') {
    // balcony block: the wall under the window part stays
    const R = winOpRects(o, -o.w / 2, o.w / 2);
    if (R.length < 2) return [];
    const r = R[1],
      z0 = +o.sill || 0;
    return [
      [
        [r.x0 + t, z0],
        [r.x1 + t, z0],
        [r.x1 + t, r.z0],
        [r.x0 + t, r.z0]
      ]
    ];
  }
  if (o.type !== 'opening' || isRectOutline(o)) return [];
  const { upper, lower, s, top } = opChains(o);
  const X0 = -o.w / 2,
    X1 = o.w / 2;
  const out = [];
  const up = [[X1, top], ...upper.map(p => p.slice()), [X0, top]];
  if (Math.abs(polyArea(up.map(([x, z]) => P(x, z)))) > 50) out.push(up);
  if (s > 0) {
    const lo = [[X0, s], ...lower.map(p => p.slice()), [X1, s]];
    if (Math.abs(polyArea(lo.map(([x, z]) => P(x, z)))) > 50) out.push(lo);
  }
  return out.map(poly => poly.map(([x, z]) => [x + t, z]));
}
/** Upper chain (right → left) and lower chain (left → right) of the outline, centred local x, z from the floor. */
function opChains(o) {
  const pts = opOutline(o),
    s = +o.sill || 0,
    top = s + +o.h;
  const n = pts.length;
  // extreme vertices: among the leftmost / rightmost points the top one bounds the upper chain, the bottom one the lower
  const pick = (sx, sz) =>
    pts.reduce((bi, p, i) => {
      const q = pts[bi];
      const dx = (p[0] - q[0]) * sx;
      return dx > 0.5 || (Math.abs(dx) <= 0.5 && (p[1] - q[1]) * sz > 0) ? i : bi;
    }, 0);
  const chain = (from, to) => {
    const r = [];
    for (let i = from; ; i = (i + 1) % n) {
      r.push(pts[i]);
      if (i === to) break;
    }
    return r;
  };
  // CCW outline: from the rightmost vertex to the leftmost one runs the upper chain
  return { upper: chain(pick(1, 1), pick(-1, 1)), lower: chain(pick(-1, -1), pick(1, -1)), s, top };
}
/**
 * Frame of a shaped opening in a framed partition (centred local x, z):
 *  - runs: parts of the outline that are not on the lintel / sill line — bent (notched) ПН, CCW order,
 *    so the outward normal of a segment (dx, dz) is (dz, −dx);
 *  - cripples: short studs between the bent ПН and the lintel (above) or the sill track (below), pitch ≤ 200 mm;
 *  - L: total length of the bent ПН, mm.
 */
export function opFrame(o, step = 200) {
  if (o.type !== 'opening' || isRectOutline(o)) return null;
  const { upper, lower, s, top } = opChains(o);
  const runsOf = (ch, zFlat) => {
    const runs = [];
    let cur = null;
    for (let i = 0; i + 1 < ch.length; i++) {
      const a = ch[i],
        b = ch[i + 1];
      const flat = Math.abs(a[1] - zFlat) < 1 && Math.abs(b[1] - zFlat) < 1;
      const vert = Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[0]) > o.w / 2 - 1;
      if (flat || vert) {
        cur = null;
        continue;
      }
      if (!cur) runs.push((cur = [a]));
      cur.push(b);
    }
    return runs.filter(r => r.length > 1);
  };
  const zAt = (ch, x, hi) => {
    let z = null;
    for (let i = 0; i + 1 < ch.length; i++) {
      const [ax, az] = ch[i],
        [bx, bz] = ch[i + 1];
      if ((x - ax) * (x - bx) > 0 || Math.abs(bx - ax) < 1e-6) continue;
      const v = az + ((x - ax) / (bx - ax)) * (bz - az);
      z = z == null ? v : hi ? Math.max(z, v) : Math.min(z, v);
    }
    return z;
  };
  const runs = [...runsOf(upper, top), ...(s > 0 ? runsOf(lower, s) : [])];
  const cripples = [];
  const k = Math.max(1, Math.ceil(o.w / step));
  for (let i = 1; i < k; i++) {
    const x = -o.w / 2 + (o.w * i) / k;
    const zu = zAt(upper, x, false);
    if (zu != null && top - zu >= 60) cripples.push({ x, z0: zu, z1: top, up: true });
    if (s > 0) {
      const zl = zAt(lower, x, true);
      if (zl != null && zl - s >= 60) cripples.push({ x, z0: s, z1: zl, up: false });
    }
  }
  let L = 0;
  for (const r of runs)
    for (let i = 0; i + 1 < r.length; i++) L += Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]);
  return { runs, cripples, L };
}
/** Extrudes a polygon given in wall-local (x, z) across the wall thickness y0…y1 (for the 3D wall). */
export function prismXZ(mb, poly, y0, y1, colFace0, colFace1, colSide) {
  if (poly.length < 3) return;
  for (const t of triPolyXY(poly)) {
    const [a, b, c] = t.map(i => poly[i]);
    mb.tri3(colFace0, [a[0], y0, a[1]], [c[0], y0, c[1]], [b[0], y0, b[1]]);
    mb.tri3(colFace1, [a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]]);
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    mb.tri3(colSide, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]]);
    mb.tri3(colSide, [a[0], y0, a[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]);
  }
}

/* ---------- element type ---------- */
const OPCOL = '#c9b48a';
XT.opening = {
  zLim: (e, k) => openingZLim(e, k),
  layer: 'Стены',
  hosted: true,
  /** The wall was flipped (flipWall): the opening keeps its place in the room. */
  hostFlip: (e, w, L) => {
    if (e.t != null) e.t = L - e.t;
  },
  prims: e => {
    const I = opInfo(e);
    return I ? closedSegs(I.rect) : [];
  },
  dist: (e, p) => {
    const I = opInfo(e);
    return I && inPoly(p, I.rect) ? -0.5 : null;
  },
  keys: e => {
    const I = opInfo(e);
    return I
      ? [
          { p: I.c, k: 'mid' },
          { p: I.s0, k: 'end' },
          { p: I.s1, k: 'end' }
        ]
      : [];
  },
  sample: e => {
    const I = opInfo(e);
    return I ? I.rect : [];
  },
  map: (n, e, f) => openingRehost(n, e, f),
  /** Why a copy of the opening cannot stand: '' = it can (hook mapOff of the contract). */
  mapOff: (n, except) => (n._off ? OPENING_OFF_MSG : openingOff(n, except) ? OPENING_BUSY_MSG : ''),
  /** The same for a whole group of pairs [original, copy]: judged by the final places of all of them (openingOffGroup). */
  mapOffGroup: (pairs, leaving) => openingOffGroup(pairs, leaving),
  grips: (e, set) => {
    const I = opInfo(e);
    if (!I) return [];
    const along = p => dot(sub(p, I.w.a), I.wi.u);
    return [
      { p: I.c, apply: set((n, p) => (n.t = along(p))) },
      {
        p: I.s0,
        apply: set((n, p) => {
          const x = along(p),
            r = I.t + e.w / 2;
          n.w = Math.max(200, r - x);
          n.t = r - n.w / 2;
        })
      },
      {
        p: I.s1,
        apply: set((n, p) => {
          const x = along(p),
            l = I.t - e.w / 2;
          n.w = Math.max(200, x - l);
          n.t = l + n.w / 2;
        })
      }
    ];
  },
  draw(e, color, o, ghost) {
    const I = opInfo(e);
    if (!I) return;
    const col = ghost ? C.ghost : o.sel ? C.sel : color;
    const cut = 1000; // plan cut height
    const s = +e.sill || 0,
      top = s + +e.h;
    const open = s < cut && top > cut;
    ctx.save();
    if (open && !ghost) {
      ctx.fillStyle = C.canvas;
      pathPoly(I.rect);
      ctx.fill();
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = o.hover ? 2 : 1.2;
    if (open) {
      seg(I.rect[0], I.rect[3]);
      seg(I.rect[1], I.rect[2]);
    }
    // overhead outline (arch etc.): dashed
    ctx.setLineDash([5, 3]);
    ctx.lineWidth = 0.9;
    pathPoly([I.rect[0], I.rect[1]], false);
    ctx.stroke();
    pathPoly([I.rect[3], I.rect[2]], false);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!ghost && view.k > 0.05) {
      const p = w2s(add(I.c, mul(I.wi.n, I.h + 140)));
      ctx.fillStyle = col;
      ctx.font = `10px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${e.shape === 'rect' ? 'Проём' : opShapeName(e)} ${fmt(e.w)}×${fmt(e.h)}`, p.x, p.y);
    }
    ctx.restore();
  },
  k3: e => {
    const I = opInfo(e);
    return I ? [e, I.w.th, I.w.a, I.w.b, I.w.z || 0, I.wi.L] : null;
  },
  build3(e) {
    const I = opInfo(e);
    if (!I || !e.casing) return null;
    // casings (наличники) on both faces following the outline
    const w = I.w,
      wi = I.wi,
      z0 = w.z || 0;
    const cw = +e.casingW || 70,
      ct = 12;
    const mb = MB((x, y, z) => {
      const q = add(add(w.a, mul(wi.u, x)), mul(wi.n, y));
      return [q.x, q.y, z + z0];
    });
    const pts = opOutline(e).map(([x, z]) => [x + I.t, z]);
    mb.tag('Наличник по контуру проёма');
    const C2 = pts.map(p => P(p[0], p[1]));
    const centre = polyCentroid(C2);
    for (const side of [-1, 1]) {
      const y0 = side * (w.th / 2),
        y1 = side * (w.th / 2 + ct);
      for (let i = 0; i < pts.length; i++) {
        const a = C2[i],
          b = C2[(i + 1) % pts.length];
        if ((+e.sill || 0) === 0 && Math.abs(a.y) < 0.5 && Math.abs(b.y) < 0.5) continue;
        const d = nrm(sub(b, a));
        let nn = P(-d.y, d.x);
        if (dot(nn, sub(centre, a)) > 0) nn = mul(nn, -1);
        const A = add(a, mul(nn, cw)),
          B = add(b, mul(nn, cw));
        prismXZ(
          mb,
          [
            [a.x, a.y],
            [b.x, b.y],
            [B.x, B.y],
            [A.x, A.y]
          ],
          Math.min(y0, y1),
          Math.max(y0, y1),
          '#f2efe8',
          '#f2efe8',
          '#e4e0d8'
        );
      }
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `${opShapeName(e)} ${fmt(e.w)}×${fmt(e.h)}`,
  panel(e) {
    const R = opReveal(e);
    const rows = [
      ['Форма', 'shape', 's', Object.entries(OPSHAPE)],
      ['Ширина, мм', 'w', 'n'],
      ['Высота (до верха), мм', 'h', 'n'],
      ['Низ от пола, мм', 'sill', 'n']
    ];
    if (['segment', 'ellipse', 'gothic'].includes(e.shape)) rows.push(['Стрела арки, мм', 'rise', 'n']);
    if (e.shape === 'slope') rows.push(['Высота слева, мм', 'hL', 'n'], ['Высота справа, мм', 'hR', 'n']);
    if (e.shape === 'trap') rows.push(['Ширина вверху, мм', 'wt', 'n']);
    if (e.shape === 'poly') rows.push(['Контур x,z; x,z … (мм)', 'poly', 't']);
    rows.push(['Скругление верхних углов R, мм', 'r', 'n']);
    if ((+e.sill || 0) > 0) rows.push(['Скругление нижних углов R, мм', 'rb', 'n']);
    rows.push(['Отделка откосов', 'reveal', 's', Object.entries(OPREVEAL)], ['Наличник по контуру', 'casing', 'b']);
    if (e.casing) rows.push(['Ширина наличника, мм', 'casingW', 'n']);
    rows.push(
      ['Площадь проёма', `${fmtNum(opArea(e), 2)} м²`, 'r'],
      [
        'Откосы (периметр)',
        `${fmtNum(R.L / 1000, 2)} м${R.curved ? `, из них криволинейно ${fmtNum(R.curved / 1000, 2)} м` : ''}`,
        'r'
      ]
    );
    return (
      xGroups(e, [['Проём', opShapeName(e), rows]]) +
      `<div class="btnrow"><button class="btn" data-xa="hdoorA" title="Мебельные откосы под петли + полотно вровень с отделкой стороны А">Скрытая мебельная дверь (сторона А)</button><button class="btn" data-xa="hdoorB">… (сторона Б)</button></div>`
    );
  },
  action(e, a) {
    if (a !== 'hdoorA' && a !== 'hdoorB') return;
    const r = hiddenDoorFor(e, a === 'hdoorA' ? 1 : -1);
    if (r.err) return log(r.err, true);
    addEnt({ ...r.e, layer: ensureLayer('Мебель') });
    log(
      `Скрытая дверь ${fmt(e.w)}×${fmt(e.h)}: мебельные откосы 22 мм, полотно ${r.zone ? 'вровень с панелью стены' : '22 мм вровень с отделкой'}, петли для толстых дверей. Детали и фурнитура — в свойствах изделия.`
    );
  },
  onSet(e, p) {
    if (p === 'shape' && e.shape === 'arch') e.h = Math.max(e.h, e.w / 2 + 200);
    if (p === 'shape' && e.shape === 'slope') e.h = Math.max(+e.hL || 0, +e.hR || 0) || e.h;
    if (p === 'hL' || p === 'hR') e.h = Math.max(+e.hL || 0, +e.hR || 0);
  },
  fields: () => [],
  spec(e, put) {
    const I = opInfo(e);
    const S_ = 'Проёмы';
    put(S_, 'op' + e.shape + e.w + 'x' + e.h, { name: `${opShapeName(e)} ${fmt(e.w)}×${fmt(e.h)} мм`, u: 'шт' }, r => {
      r.q++;
      r.ids.push(e.id);
    });
    const R = opReveal(e);
    const th = I ? I.w.th : 0;
    const gklWallHost = I && isKnauf(I.w);
    // an opening made by a script or an old project has no reveal finish set: nothing to count
    if (e.reveal && OPREVEAL[e.reveal] && e.reveal !== 'none')
      put(S_, 'rev' + e.reveal, { name: OPREVEAL[e.reveal].replace('Откосы: ', 'Отделка откосов: '), u: 'м²' }, r => {
        r.q += Math.round(((R.L * th) / 1e6) * 100) / 100;
        r.ids.push(e.id);
      });
    if (R.curved > 0) {
      if (e.reveal === 'plaster')
        put(S_, 'arcCorner', { name: 'Уголок арочный перфорированный (пластик)', u: 'м' }, r => {
          r.q += Math.round((R.curved * 2) / 100) / 10;
          r.ids.push(e.id);
        });
      if (!gklWallHost && e.reveal === 'gkl')
        put(S_, 'arcProf', { name: 'Профиль ПН 28/27 (50/40) с надрезами — гнутый по арке', u: 'м' }, r => {
          r.q += Math.round((R.curved * 2) / 100) / 10;
          r.ids.push(e.id);
        });
      if (e.reveal === 'gkl')
        put(S_, 'arcGkl', { name: 'ГКЛ арочный 6,5 мм (гнутьё мокрым способом) на откос арки', u: 'м²' }, r => {
          r.q += Math.round(((R.curved * th) / 1e6) * 100) / 100;
          r.ids.push(e.id);
        });
    }
    if (e.casing)
      put(
        S_,
        'cas' + (R.curved > 0 ? 'a' : 'r'),
        { name: R.curved > 0 ? 'Наличник гибкий (арочный)' : 'Наличник', u: 'м' },
        r => {
          r.q += Math.round((R.L * 2) / 100) / 10;
          r.ids.push(e.id);
        }
      );
  }
};

/** What the top of an opening keeps free under the top of the wall, mm (the check «Проём выше стены» and the limit of the typed height are the same). */
const OP_TOP_GAP = 50;
/**
 * The limit of the typed height `h` / the bottom `sill` of an opening (`XT.<type>.zLim` of an opening, a window, a door): the top (bottom + height) not
 * above the top of the wall (`w.h`, already held by the slab over it) less `OP_TOP_GAP`, the bottom not under the clean floor (a door: its threshold as it is).
 * @param {object} e opening, window or door
 * @param {string} k field key ('h' or 'sill')
 * @returns {{lo:number,hi:number,why:string,whyLo:string}|null} the range of the value, null for another field
 */
export function openingZLim(e, k) {
  if (k !== 'h' && k !== 'sill') return null;
  const I = opInfo(e);
  if (!I) return null;
  const top = (+I.w.h || 2700) - OP_TOP_GAP;
  const lo0 = e.type === 'door' ? 0 : Math.max(0, floorLo(I.c) - (+I.w.z || 0));
  if (k === 'sill') return { lo: lo0, hi: Math.max(lo0, top - (+e.h || 0)), why: 'верха стены', whyLo: 'чистого пола' };
  return { hi: Math.max(0, top - (+e.sill || 0)), why: 'верха стены' };
}
/** Checks of openings: fits into the wall, arch rise vs. width, reveals on GKL. */
export function openingChecks(e) {
  const out = [];
  const I = opInfo(e);
  if (!I) return [['bad', 'Проём не привязан к стене.']];
  const H = I.w.h || 2700;
  if ((+e.sill || 0) + +e.h > H - OP_TOP_GAP)
    out.push(['bad', `Проём выше стены: верх ${fmt((+e.sill || 0) + +e.h)} при высоте стены ${fmt(H)} мм.`]);
  if (e.shape === 'arch' && e.h < e.w / 2 + 100)
    out.push(['warn', 'Полуциркульная арка: высота меньше половины ширины — пяты арки почти у пола.']);
  if (e.shape === 'gothic' && (+e.rise || 0) <= e.w / 2)
    out.push(['info', 'Стрельчатая арка требует стрелы больше половины ширины — построена лучковая.']);
  if (isKnauf(I.w) && e.shape !== 'rect')
    out.push([
      'info',
      'Фигурный проём в перегородке Кнауф: каркас по контуру — гнутый ПН с надрезами и короткие стойки ПС до перемычки (строится автоматически), стойки у проёма усилить.'
    ]);
  return out;
}

/* ---------- command ---------- */
function mkPortal() {
  const d = { ...opDefaults(), ...(mkPortal.last || {}) };
  let ask = null;
  const find = p => {
    let best = null,
      bd = Infinity;
    for (const e of S.ents) {
      if (e.type !== 'wall' || !pickable(e)) continue;
      const q = segPt(e.a, e.b, p),
        dd = dist(q, p);
      if (dd < Math.max(e.th / 2 + 10 / view.k, 16 / view.k) && dd < bd) {
        bd = dd;
        best = e;
      }
    }
    if (!best) return null;
    const wi = wallInfo(best);
    if (wi.L < d.w)
      return { err: `Стена короче проёма (${Math.round(wi.L)} мм < ширина ${Math.round(d.w)} мм)`, wall: best.id };
    const t = openingSlot(best, clamp(dot(sub(p, best.a), wi.u), d.w / 2, wi.L - d.w / 2), d);
    if (t == null) return { err: 'На стене нет свободного места: проём не помещается рядом с другими', wall: best.id };
    return { host: best, t };
  };
  return {
    name: 'portal',
    noSnap: true,
    prompt: () =>
      ask
        ? `${ask === 'w' ? 'Ширина' : 'Высота'} <${ask === 'w' ? d.w : d.h}>:`
        : `Проём ${opShapeName(d)} ${d.w}×${d.h}: место на стене [Ширина/Высота/Арка/Прямоугольный]:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (v > 0) d[ask] = v;
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'ш', 'ширина', 'w')) return ((ask = 'w'), true);
      if (kw(s, 'в', 'высота', 'h')) return ((ask = 'h'), true);
      if (kw(s, 'а', 'арка', 'arch')) return ((d.shape = 'arch'), true);
      if (kw(s, 'п', 'прямоугольный', 'rect')) return ((d.shape = 'rect'), true);
      return false;
    },
    onPoint(p) {
      const f = find(p);
      if (!f || f.err) {
        log(f ? f.err : 'Укажите стену, достаточную по длине для проёма', true);
        return;
      }
      mkPortal.last = { w: d.w, h: d.h, shape: d.shape };
      addEnt({ type: 'opening', host: f.host.id, t: f.t, ...d, layer: f.host.layer });
      return 'end';
    },
    preview(cur) {
      const f = find(cur);
      if (!f || f.err) return;
      drawEnt({ type: 'opening', host: f.host.id, t: f.t, ...d, id: -1 }, 'ghost');
    }
  };
}
defineTools({
  portal: {
    command: { t: 'ПРОЁМ', m: mkPortal, a: ['portal', 'проём', 'проем', 'арка'] },
    title: 'Проём (прямоугольный, арка, фигурный) · ПРОЁМ',
    icon: '<path d="M3 18V8a7 7 0 0 1 14 0v10"/><path d="M6 18V9a4 4 0 0 1 8 0v9"/>',
    help: 'Проём: щёлкните на стене. Форма (арки, скошенный верх, трапеция, произвольный контур) и скругление углов — в свойствах.'
  }
});
