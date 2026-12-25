/**
 * view2d/render.js
 *
 * 2D renderer of the plan: entities, pens (lineweights), grid, cursor.
 */
import {
  OSN,
  S,
  dimStyle,
  docView,
  documentState,
  hasLeader,
  hideState,
  in2d,
  layerOf,
  modes,
  ovDraw,
  ovState,
  overlayVis,
  scrDimmed,
  uiHooks,
  view,
  visible,
  wsView
} from '../../core/document.js';
import { flatCat, instHull, samplePts, textW } from '../../core/entity-geometry.js';
import { C, D2R, TAU, TFONT, cin, ctx } from '../../core/env.js';
import { ensureFont, fontCss, fontKeepsLook, fontWeight } from '../../core/fonts.js';
import {
  P,
  add,
  ang,
  clamp,
  cross,
  dist,
  dot,
  fmt,
  fmtNum,
  mid,
  mul,
  nAng,
  nrm,
  polar,
  polyCentroid,
  sub
} from '../../core/geom.js';
import { afterChange } from '../../core/history.js';
import { flexRoundR, roundPath } from '../../core/mesh.js';
import { OV_DIM } from '../../core/overlays.js';
import { query } from '../../core/query.js';
import { NV, XT } from '../../core/xt.js';
import { inkC, themeState } from '../../ui/theme.js';
import {
  SHEETS,
  SILL_M,
  arcBendPoly,
  arcPt,
  arcStep,
  computeType,
  cornerArcs,
  doorModel,
  drawAluPlan,
  drawLvOverlay,
  drawLvUnderlay,
  drawStudsPlan,
  hingeAtHigh,
  isKnauf,
  joinsAll,
  leafRot,
  mortarFill,
  opInfo,
  stripChords,
  typeOf,
  wallInfo,
  winModel
} from '../building/index.js';
import { wallTaper } from '../building/walls/wall-taper.js';
import { ASSETS, hex2rgb } from '../catalog/index.js';
import { commandsState, getBase, wantsPoint } from '../commands/index.js';
import { drawDyn, dynOn, dynPt, gripEdge, gripVertex } from '../drafting/index.js';
import {
  MOD2K,
  drawBlkPosts,
  drawWireEng,
  jbPorts,
  jbSeries,
  keyLabel,
  panelDims,
  postMods,
  wireColor,
  wireTopo
} from '../electrical/index.js';
import { panelEntryMarks } from '../electrical/panel-entries.js';
import { drawZonesPlan } from '../finishes/index.js';
import { ductHoleMarks } from '../hvac/index.js';
import {
  DEVK,
  devF,
  devR,
  devS,
  drawInstPorts,
  ductCalc,
  ductW,
  groupOf,
  secTxt,
  sizeWH,
  sysOf,
  wireLen
} from '../routing/index.js';
import { log } from '../uikit/index.js';
import { isNetEnt, netShown, xHatch, xRenderOverlay } from '../view3d/index.js';
import { nodeState } from '../views/index.js';
import { assetLines, assetPath } from './model-lines.js';
import { gripList, pickingState } from './picking.js';
import { snappingState } from './snapping.js';
import { DPR, H, W, dirToScr, gridStep, rotBegin, rotEnd, toFrame, viewAng, w2s, zoomExtents } from './viewport.js';

/* 2D rendering */
let needs = true;
export const dirty = () => {
  needs = true;
};
export function hexA(h, a) {
  const [r, g, b] = hex2rgb(h);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
}
export function blend(h, bg, t) {
  const a = hex2rgb(h),
    b = hex2rgb(bg);
  return `rgb(${Math.round((a[0] * t + b[0] * (1 - t)) * 255)},${Math.round((a[1] * t + b[1] * (1 - t)) * 255)},${Math.round((a[2] * t + b[2] * (1 - t)) * 255)})`;
}
export function pathPoly(pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const s = w2s(p);
    i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
  });
  if (close) ctx.closePath();
}
export function strokePrims(pr) {
  ctx.beginPath();
  for (const q of pr) {
    if (q.t === 's') {
      const a = w2s(q.a),
        b = w2s(q.b);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    } else {
      const c = w2s(q.c),
        r = q.r * view.k;
      if (q.t === 'c') {
        ctx.moveTo(c.x + r, c.y);
        ctx.arc(c.x, c.y, r, 0, TAU);
      } else {
        const s = w2s(polar(q.c, q.a0, q.r));
        ctx.moveTo(s.x, s.y);
        ctx.arc(c.x, c.y, r, -q.a0, -q.a1, true);
      }
    }
  }
  ctx.stroke();
}
export const seg = (a, b) => strokePrims([{ t: 's', a, b }]);
/**
 * Screen box {x0,y0,x1,y1} (px) of a caption drawn with fillText at the screen point s: the measured width of the text in the
 * font (CSS string, its size in px), the text aligned as textAlign (center | left | right) and the baseline base (alphabetic | middle).
 * The blocks that draw a caption call it with the same font, align and baseline, so the box and the drawn text are one truth.
 * @param {string} t the text
 * @param {{x:number,y:number}} s the point on the screen
 * @param {string} font CSS font, e.g. '10px "IBM Plex Mono", monospace'
 * @param {string} [align='center']
 * @param {string} [base='alphabetic']
 * @returns {{x0:number,y0:number,x1:number,y1:number}}
 */
export function captionBox(t, s, font, align = 'center', base = 'alphabetic') {
  ctx.save();
  ctx.font = font;
  const w = ctx.measureText(t).width;
  ctx.restore();
  const size = +(font.match(/([\d.]+)px/) || [])[1] || 10;
  const x0 = align === 'center' ? s.x - w / 2 : align === 'right' ? s.x - w : s.x;
  const mid = base === 'middle';
  return { x0, x1: x0 + w, y0: s.y - (mid ? 0.5 : 0.8) * size, y1: s.y + (mid ? 0.5 : 0.22) * size };
}
/**
 * Screen box of a caption drawn after `translate(s)` + `rotate(rot)` (the text of a wire, a pipe, a curtain rod, a moulding): the
 * bounding box of the turned box of the text. `dy` — the shift of the text across its line (the draw: `fillText(t, 0, dy)`).
 * @param {string} t the text
 * @param {{x:number,y:number}} s the point on the screen
 * @param {string} font CSS font, e.g. '11px "IBM Plex Mono", monospace'
 * @param {number} rot the angle of ctx.rotate, rad
 * @param {string} [align='center']
 * @param {string} [base='alphabetic'] 'alphabetic' | 'middle' | 'bottom'
 * @param {number} [dy=0]
 * @returns {{x0:number,y0:number,x1:number,y1:number}}
 */
export function captionBoxRot(t, s, font, rot, align = 'center', base = 'alphabetic', dy = 0) {
  const b = captionBox(t, { x: 0, y: dy }, font, align, base);
  if (base === 'bottom') {
    const size = +(font.match(/([\d.]+)px/) || [])[1] || 10;
    b.y0 = dy - size;
    b.y1 = dy + 0.1 * size;
  }
  const c = Math.cos(rot),
    n = Math.sin(rot);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of [
    [b.x0, b.y0],
    [b.x1, b.y0],
    [b.x1, b.y1],
    [b.x0, b.y1]
  ]) {
    const X = s.x + x * c - y * n,
      Y = s.y + x * n + y * c;
    x0 = Math.min(x0, X);
    x1 = Math.max(x1, X);
    y0 = Math.min(y0, Y);
    y1 = Math.max(y1, Y);
  }
  return { x0, y0, x1, y1 };
}
/**
 * Screen box of the label drawn by drawTextW (the same arguments): the notes, sections and dimensions keep their text through it.
 * Too small a text (under 4 px) is drawn as a bar: its box is the bar.
 * @param {{x:number,y:number}} p world point
 * @param {string} s the text
 * @param {number} h height of the text, mm
 * @param {number} rot angle, rad
 * @param {string} [align]
 * @param {object} [f] font as in drawTextW
 * @returns {{x0:number,y0:number,x1:number,y1:number}}
 */
export function textWBox(p, s, h, rot, align, f) {
  const px = h * view.k,
    a = w2s(p),
    fo = f || dimStyle();
  if (px < 4) {
    const w = Math.max(1, textW(s, h, fo) * view.k);
    const x0 = a.x - (align === 'center' ? w / 2 : 0);
    return { x0, x1: x0 + w, y0: a.y - px, y1: a.y };
  }
  return captionBoxRot(s, a, fontCss(fo, px), -rot, align, 'alphabetic', 0);
}
/** Draws a label in world units; f — font { font, wt, ital } (by default the font of the dimension style: the labels of notes, sections and angular dimensions follow it). */
export function drawTextW(p, s, h, rot, color, align, f) {
  const px = h * view.k,
    a = w2s(p);
  const fo = f || dimStyle();
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(-rot);
  ctx.fillStyle = color;
  if (px < 4) {
    const w = textW(s, h, fo) * view.k;
    ctx.globalAlpha *= 0.45;
    ctx.fillRect(align === 'center' ? -w / 2 : 0, -px, Math.max(1, w), Math.max(1, px * 0.7));
  } else {
    ensureFont(fo.font, fontWeight(fo), !!fo.ital);
    cadKeep.on = fontKeepsLook(fo.font);
    ctx.font = fontCss(fo, px);
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(s, 0, 0);
    cadKeep.on = false;
  }
  ctx.restore();
}
export function drawOpening(o, color, opt = {}) {
  const I = opInfo(o);
  if (!I) return;
  const ghost = color === 'ghost',
    col = ghost ? C.ghost : opt.sel ? C.sel : color;
  ctx.save();
  if (!ghost && o.layer) {
    const Ld = layerOf(o);
    if ((Ld && Ld.dim) || scrDimmed(o)) ctx.globalAlpha = 0.25;
  }
  if (!ghost) {
    ctx.fillStyle = C.canvas;
    // a wedge wall: the faces are inclined — the smoothed edge of the mask must clear the whole stroke of the outline
    const ex = (I.w.__seat ? 3 : 1.5) / view.k;
    const u = I.wi.u;
    pathPoly(
      [
        add(I.rect[0], mul(u, -0.2 / view.k)),
        add(I.rect[1], mul(u, 0.2 / view.k)),
        add(I.rect[2], mul(u, 0.2 / view.k)),
        add(I.rect[3], mul(u, -0.2 / view.k))
      ].map((p, i) => add(p, mul(I.wi.n, i < 2 ? ex : -ex)))
    );
    ctx.fill();
  }
  if (opt.dim) ctx.globalAlpha = 0.4;
  ctx.strokeStyle = col;
  ctx.lineWidth = opt.hover ? 2.2 : 1.1;
  const { wi, s0, s1, h } = I,
    n = wi.n;
  seg(add(s0, mul(n, h)), sub(s0, mul(n, h)));
  seg(add(s1, mul(n, h)), sub(s1, mul(n, h)));
  if (o.type === 'window') drawWinPlan(o, col, ghost, opt);
  else drawDoorPlan(o, col, ghost, opt);
  ctx.restore();
}
export function fillPoly(pts, fill, stroke, lw) {
  pathPoly(pts);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || 1;
    ctx.stroke();
  }
}
function drawDoorPlan(o, col, ghost, opt) {
  const M = doorModel(o);
  if (!M) return;
  const c = M.c;
  const Wp = M.Wp;
  const map = (pts, right) => pts.map(([x, y]) => Wp(right ? M.W - x : x, M.Dm(y)));
  const fc = h => (ghost ? 'rgba(225,232,242,.12)' : hexA(h, 0.85));
  for (const right of [false, true]) {
    if (M.ext) fillPoly(map(M.ext.pts, right), fc(c.ext.color), col, 0.8);
    fillPoly(map(M.frPts, right), fc(c.frame.color), col, 1);
    if (M.casA) fillPoly(map(M.casA.pts, right), fc(c.casing.color), col, 0.8);
    if (M.casB) fillPoly(map(M.casB.pts, right), fc(c.casing.color), col, 0.8);
  }
  for (const l of M.leaves) {
    const r = l.outline.map(([s, d]) => {
      const q = leafRot(l, s, d, 90);
      return Wp(q[0], q[1]);
    });
    fillPoly(r, ghost ? null : hexA(leafColor(o, M), 0.9), col, opt.hover ? 2.2 : 1.3);
    const free = l.dir > 0 ? l.sb : l.sa;
    const a = Wp(free, l.dp),
      bq = leafRot(l, free, l.dp, 90),
      b = Wp(bq[0], bq[1]),
      cp = Wp(l.hs, l.dp);
    ovDraw('swing', () => {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = col;
      const a1 = ang(sub(a, cp)),
        a2 = ang(sub(b, cp)),
        ccw = cross(sub(a, cp), sub(b, cp)) > 0;
      strokePrims([{ t: 'a', c: cp, r: dist(a, cp), a0: ccw ? a1 : a2, a1: ccw ? a2 : a1 }]);
      ctx.restore();
    });
    if (l.act && c.stop.type === 'floor' && !ghost) {
      const sp = stopPos(M, l);
      ctx.beginPath();
      const q = w2s(Wp(sp[0], sp[1]));
      ctx.arc(q.x, q.y, Math.max(2, 20 * view.k), 0, TAU);
      ctx.fillStyle = c.stop.color;
      ctx.fill();
    }
  }
  if (c.mode === 'hidden' && view.k * M.W > 60 && !ghost) {
    const m = w2s(Wp(M.W / 2, M.Dm(-M.T / 2)));
    ctx.save();
    ctx.font = `600 ${clamp(view.k * 120, 9, 12)}px ${TFONT}`;
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha *= 0.8;
    ctx.fillText('скрытая', m.x, m.y);
    ctx.restore();
  }
}
export function stopPos(M, l) {
  return [l.hs + l.dir * (M.th + 30), l.dp + l.w - 70];
}
export function leafColor(o, M) {
  const c = M.c;
  if (!c.leaf.paint) return c.leaf.color;
  const host = M.I.w;
  const faceA = (o.flip ? -1 : 1) > 0;
  const useA = M.mir ? !faceA : faceA;
  const f = useA ? host.fa : host.fb;
  return f && f.k !== 'none' ? f.col : '#f1f0ea';
}
function drawWinPlan(o, col, ghost, opt) {
  if (o.cfg && o.cfg.kind === 'alu') return drawAluPlan(o, col, ghost, opt);
  const M = winModel(o);
  if (!M) return;
  const c = M.c,
    Wp = M.Wp;
  const R = (s0, s1, d0, d1) => [Wp(s0, d0), Wp(s1, d0), Wp(s1, d1), Wp(s0, d1)];
  const sx0 = M.wx0 > 0 ? M.wx0 : -c.sill.side,
    sx1 = M.wx1 < M.W ? M.wx1 : M.W + c.sill.side;
  if (c.sill.on) {
    ctx.save();
    ctx.setLineDash([5, 3]);
    fillPoly(R(sx0, sx1, M.dIn, c.sill.over), ghost ? null : hexA(SILL_M[c.sill.mat][1], 0.35), col, 0.8);
    ctx.restore();
  }
  if (c.drip.on) fillPoly(R(Math.max(0, M.wx0), Math.min(M.W, M.wx1), -M.T - c.drip.over, M.dOut), null, col, 0.7);
  if (c.slopes !== 'none' && !ghost) {
    fillPoly(R(0, 10, M.dIn, 0), hexA('#eef0f2', 0.8), col, 0.6);
    fillPoly(R(M.W - 10, M.W, M.dIn, 0), hexA('#eef0f2', 0.8), col, 0.6);
  }
  const fcol = ghost ? null : hexA(c.colIn, 0.95);
  for (const F of M.frames) {
    fillPoly(R(F.x0, F.x0 + M.fw, M.dOut, M.dIn), fcol, col, 1.1);
    fillPoly(R(F.x1 - M.fw, F.x1, M.dOut, M.dIn), fcol, col, 1.1);
  }
  for (const [a, b] of M.mulls) fillPoly(R(a, b, M.dOut, M.dIn), fcol, col, 1.1);
  const gm = (M.dOut + M.dIn) / 2,
    gt = M.gl.t / 2;
  for (const s of M.secs) {
    if (s.i < 0) continue;
    seg(Wp(s.x0, gm - gt), Wp(s.x1, gm - gt));
    seg(Wp(s.x0, gm + gt), Wp(s.x1, gm + gt));
    if (s.t === 'turn' || s.t === 'tt') {
      const hi = hingeAtHigh(M, s);
      const hs = hi ? s.x1 : s.x0,
        fs = hi ? s.x0 : s.x1;
      const pv = Wp(hs, M.dIn),
        a = Wp(fs, M.dIn),
        w_ = Math.abs(s.x1 - s.x0);
      const b = add(pv, mul(M.nI, w_));
      ovDraw('swing', () => {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 0.7;
        seg(pv, b);
        const a1 = ang(sub(a, pv)),
          a2 = ang(sub(b, pv)),
          ccw = cross(sub(a, pv), sub(b, pv)) > 0;
        strokePrims([{ t: 'a', c: pv, r: w_, a0: ccw ? a1 : a2, a1: ccw ? a2 : a1 }]);
        ctx.restore();
      });
    }
  }
}
function hatch(q, deg, gap, col) {
  const ss = q.map(w2s);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  ss.forEach(p => {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  });
  if (!(x1 - x0 >= 1) || !(y1 - y0 >= 1) || !(gap > 0)) return;
  // the lines of a hatch are counted over the part of the polygon the canvas can show; a huge polygon or a tiny gap is drawn without it
  if (Math.hypot(x1 - x0, y1 - y0) / gap > 6000) return;
  ctx.save();
  ctx.beginPath();
  ss.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  const a = deg * D2R,
    dx = Math.cos(a),
    dy = Math.sin(a),
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    R = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
  const o = w2s(P(0, 0));
  const pd = -dy * (o.x - cx) + dx * (o.y - cy);
  let d0 = pd - Math.ceil((pd + R) / gap) * gap;
  for (let d = d0, nl = 0; d <= R && nl < 6100; d += gap, nl++) {
    const ox = cx - dy * d,
      oy = cy + dx * d;
    ctx.moveTo(ox - dx * R, oy - dy * R);
    ctx.lineTo(ox + dx * R, oy + dy * R);
  }
  ctx.stroke();
  ctx.restore();
}
/**
 * The layers of a wall on the plan (hatches, insulation, boards, finishes, studs, zones) inside its outline.
 * @param {object} w the wall
 * @param {boolean} [ghost] the ghost of the wall command (not in the document): its outline is not cached, no studs and zones
 */
export function drawWallDetail(w, ghost = false) {
  const t = typeOf(w),
    ct = computeType(t),
    wi = wallInfo(w, ghost),
    px = w.th * view.k;
  if (!(px >= 4) || px > 1e5) return;
  const u = wi.u,
    n = wi.n,
    A = sub(w.a, mul(u, wi.e0)),
    B = add(w.b, mul(u, wi.e1)),
    Lx = wi.L + wi.e0 + wi.e1;
  ctx.save();
  pathPoly(wi.poly);
  ctx.clip();
  // a curved wall: layer bands and finishes bent along its arc
  if (wi.arc) {
    const Ar = wi.arc;
    const band = (o1, o2) =>
      arcBendPoly(Ar, [
        [-wi.e0, o2],
        [wi.L + wi.e1, o2],
        [wi.L + wi.e1, o1],
        [-wi.e0, o1]
      ]);
    const line = o => {
      const k = Math.max(2, Math.ceil((wi.L + wi.e0 + wi.e1) / arcStep(Ar)));
      return Array.from({ length: k + 1 }, (_, i) => arcPt(Ar, -wi.e0 + ((wi.L + wi.e0 + wi.e1) * i) / k, o));
    };
    let of = w.th / 2;
    ct.layers.forEach((l, i) => {
      const o1 = of,
        o2 = of - l.th;
      of = o2;
      const q = band(o1, o2);
      if (l.cls === 'gkl') {
        ctx.fillStyle = hexA((SHEETS[l.sheet] || SHEETS['ГКЛ']).col, 0.6);
        pathPoly(q);
        ctx.fill();
      } else if (l.cls === 'brick') hatch(q, 45, 5, 'rgba(196,128,100,.75)');
      else if (l.cls === 'conc') {
        hatch(q, 45, 7, 'rgba(200,205,212,.4)');
        hatch(q, -45, 7, 'rgba(200,205,212,.4)');
      } else if (l.cls === 'aer') hatch(q, 45, 9, 'rgba(225,220,210,.32)');
      else if (l.cls === 'block' || l.cls === 'pgp') hatch(q, 45, 12, 'rgba(210,205,196,.3)');
      else if (l.cls === 'air') {
        ctx.fillStyle = 'rgba(22,25,29,.55)';
        pathPoly(q);
        ctx.fill();
      }
      if (i > 0 && px > 9) {
        ctx.strokeStyle = 'rgba(15,17,20,.6)';
        ctx.lineWidth = 0.8;
        pathPoly(line(o1), false);
        ctx.stroke();
      }
    });
    if (px > 8)
      for (const [f, sg] of [
        [w.fa, 1],
        [w.fb, -1]
      ]) {
        if (!f || f.k === 'none' || (sg < 0 && ct.info.lin)) continue;
        ctx.strokeStyle = f.col;
        ctx.lineWidth = 2.4;
        pathPoly(line(sg * (w.th / 2 - 1.3 / view.k)), false);
        ctx.stroke();
      }
    ctx.restore();
    drawZonesSafe(w);
    return;
  }
  // a wedge wall (building/walls/wall-taper.js): the layers follow their real planes — a nominal place across the wall
  // is moved to where the layer is at that distance along the wall
  const TW = wallTaper(w);
  const yW = (o, x) => (TW ? TW.yn(o, x) : o);
  const pA = o => add(A, mul(n, yW(o, -wi.e0))),
    pB = o => add(B, mul(n, yW(o, wi.L + wi.e1)));
  let off = w.th / 2;
  ct.layers.forEach((l, i) => {
    const o1 = off,
      o2 = off - l.th;
    off = o2;
    const q = [pA(o1), pB(o1), pB(o2), pA(o2)];
    if (l.cls === 'gkl') {
      ctx.fillStyle = hexA((SHEETS[l.sheet] || SHEETS['ГКЛ']).col, 0.6);
      pathPoly(q);
      ctx.fill();
    } else if (l.cls === 'brick') hatch(q, 45, 5, 'rgba(196,128,100,.75)');
    else if (l.cls === 'conc') {
      hatch(q, 45, 7, 'rgba(200,205,212,.4)');
      hatch(q, -45, 7, 'rgba(200,205,212,.4)');
    } else if (l.cls === 'aer') hatch(q, 45, 9, 'rgba(225,220,210,.32)');
    else if (l.cls === 'block' || l.cls === 'pgp') hatch(q, 45, 12, 'rgba(210,205,196,.3)');
    else if (l.cls === 'ins' && l.th * view.k > 5) {
      const st = l.th;
      const pts = [];
      let k = 0;
      const zig = Math.max(st / 2, Lx / 20000);
      for (let s = 0; s <= Lx + st; s += zig, k++)
        pts.push(add(add(A, mul(u, s)), mul(n, yW(k % 2 ? o2 + st * 0.1 : o1 - st * 0.1, s - wi.e0))));
      ctx.strokeStyle = 'rgba(231,213,143,.65)';
      ctx.lineWidth = 0.9;
      pathPoly(pts, false);
      ctx.stroke();
    } else if (l.cls === 'air') {
      ctx.fillStyle = 'rgba(22,25,29,.55)';
      pathPoly(q);
      ctx.fill();
    }
    if (i > 0 && px > 9) {
      ctx.strokeStyle = 'rgba(15,17,20,.6)';
      ctx.lineWidth = 0.8;
      seg(pA(o1), pB(o1));
    }
  });
  if (px > 8)
    for (const [f, sg] of [
      [w.fa, 1],
      [w.fb, -1]
    ]) {
      if (!f || f.k === 'none' || (sg < 0 && ct.info.lin)) continue;
      ctx.strokeStyle = f.col;
      ctx.lineWidth = 2.4;
      const o = sg * (w.th / 2 - 1.3 / view.k);
      seg(pA(o), pB(o));
    }
  // a composite wall «основа + нарост»: the reveals close the build-up at the openings and at the free ends
  // (drawn already where the layers are readable; the studs — only close up)
  const studs = px > 34 || (nodeState.pieForce && px > 12);
  if (!ghost && ct.info && ct.info.sys && (studs || (ct.info.comp && px > 9))) drawStudsPlan(w, !studs);
  ctx.restore();
  if (ghost) return;
  // finishes outside the wall's clip: surface panels stand proud of the wall, and a finish follows the rounded
  // corners, which belong to the neighbour's outline
  drawZonesSafe(w);
}
function drawZonesSafe(w) {
  ctx.save();
  try {
    drawZonesPlan(w);
  } catch (err) {
    console.error(err);
  }
  ctx.restore();
}
/**
 * The caption of a device on the plan (the group number of an electrical device, the system of a ventilation terminal) as one
 * descriptor: text, world point, screen point, font, align, baseline. devTag draws it and XT.dev.labelBox measures it, so the box and
 * the drawn text are one truth (like cwCaptions of the furniture). The point is by the symbol of the kind: a kind with its own symbol
 * and a socket — up to the right; a switch — to the left; a wall light — to the right; a ceiling light — up to the right of it
 * (the other way along the axis); a multi-post block — behind its frame; a ventilation terminal — beyond its size.
 * @param {object} e dev
 * @returns {{t:string,p:{x:number,y:number},s:{x:number,y:number},font:string,align:string,base:string}|null} null — no caption now (small symbol, no group, a kind without a caption)
 */
export function devTagSpec(e) {
  const d = DEVK[e.kind];
  if (!d) return null;
  const r = devR();
  if (r * view.k < 9) return null;
  const t = d.f === 'vterm' ? e.sys : e.group != null ? String(e.group) : '';
  if (!t) return null;
  const f = devF(e),
    sd = devS(e);
  const L = (u, v) => add(add(e.p, mul(sd, u)), mul(f, v));
  let p = null;
  if (d.draw) p = L(1.15 * r, 0.6 * r);
  else if (
    e.blk &&
    (d.f === 'socket' || d.f === 'switch') &&
    (postMods(e).length > 1 || (MOD2K[postMods(e)[0]] || e.kind) !== e.kind)
  )
    p = L(((postMods(e).length * 1.55) / 2 + 0.45) * r, 0.6 * r);
  else if (d.f === 'socket') p = L(1.15 * r, 0.6 * r);
  else if (d.f === 'switch') p = L(-1.0 * r, 0.6 * r);
  else if (d.f === 'light') p = e.kind === 'lwall' ? L(1.0 * r, 0.75 * r) : L(0.95 * r, -0.75 * r);
  else if (d.f === 'vterm') {
    const sz = sizeWH(e.size);
    p = L(Math.max(sz.w / 2, 0.5 * r) + 0.5 * r, Math.max(sz.h / 2, 0.5 * r) + 0.2 * r);
  }
  if (!p) return null;
  return {
    t,
    p,
    s: w2s(p),
    font: `600 ${clamp(r * view.k * 0.38, 9, 12)}px ${TFONT}`,
    align: 'center',
    base: 'middle'
  };
}
/** Draws the caption of a device by its descriptor (devTagSpec), in the overlay of the cables. */
export function devTag(e, col) {
  const T = devTagSpec(e);
  if (!T) return;
  ovDraw('cable', () => {
    ctx.save();
    ctx.fillStyle = col;
    ctx.font = T.font;
    ctx.textAlign = T.align;
    ctx.textBaseline = T.base;
    ctx.fillText(T.t, T.s.x, T.s.y);
    ctx.restore();
  });
}
export function drawDev(e, color, o = {}) {
  const d = DEVK[e.kind];
  if (!d) return;
  const ghost = color === 'ghost';
  const col = ghost
    ? C.ghost
    : o.sel
      ? C.sel
      : d.f === 'vterm'
        ? sysOf(e.sys).col
        : e.group != null
          ? groupOf(e.group).col
          : color;
  const r = devR(),
    f = devF(e),
    s = devS(e),
    p = e.p,
    k = e.kind;
  const L = (u, v) => add(add(p, mul(s, u)), mul(f, v));
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = o.hover ? 2.3 : 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.dim) ctx.globalAlpha = 0.4;
  const arcW = (c, rad, a0, a1, nn = 18) =>
    Array.from({ length: nn + 1 }, (_, i) => {
      const t = a0 + ((a1 - a0) * i) / nn;
      return add(add(c, mul(s, Math.cos(t) * rad)), mul(f, Math.sin(t) * rad));
    });
  const circ = (c, rad, fill) => {
    pathPoly(arcW(c, rad, 0, TAU, 24));
    fill ? ctx.fill() : ctx.stroke();
  };
  const poly = (pts, fill) => {
    pathPoly(pts, true);
    fill ? ctx.fill() : ctx.stroke();
  };
  const stem = (c, a, len, tick) => {
    const dir = add(mul(s, Math.cos(a)), mul(f, Math.sin(a)));
    const a0 = add(c, mul(dir, 0.34 * r)),
      b = add(c, mul(dir, len));
    seg(a0, b);
    if (tick) {
      const tn = add(mul(s, Math.cos(a - (Math.PI / 2) * tick)), mul(f, Math.sin(a - (Math.PI / 2) * tick)));
      seg(b, add(b, mul(tn, 0.32 * r)));
    }
  };
  if (d.draw) {
    // kinds with their own plan symbol (DEVK[kind].draw)
    d.draw(e, { p, s, f, r, col, L });
    devTag(e, col);
    ctx.restore();
    return;
  }
  if (
    e.blk &&
    (d.f === 'socket' || d.f === 'switch') &&
    (postMods(e).length > 1 || (MOD2K[postMods(e)[0]] || k) !== k)
  ) {
    drawBlkPosts(e, { p, s, f, r, col, o });
    ctx.restore();
    return;
  }
  if (d.f === 'socket') {
    const semi = arcW(p, 0.72 * r, 0, Math.PI);
    pathPoly(semi, false);
    if (k === 'sockIP') {
      ctx.closePath();
      ctx.fill();
    } else ctx.stroke();
    seg(L(-0.72 * r, 0), L(0.72 * r, 0));
    const st = k === 'sock2' ? [-0.3, 0.3] : k === 'sock32' ? [-0.42, 0, 0.42] : [0];
    for (const u of st) seg(L(u * r, 0.72 * r), L(u * r, 1.45 * r));
    if (!d.weak && k !== 'sockUSB') seg(L(-0.5 * r, 1.45 * r), L(0.5 * r, 1.45 * r));
    if (k === 'sockUSB')
      poly([L(-0.24 * r, 1.45 * r), L(0.24 * r, 1.45 * r), L(0.24 * r, 1.85 * r), L(-0.24 * r, 1.85 * r)]);
    if (k === 'tv') circ(L(0, 1.7 * r), 0.24 * r);
    if (k === 'rj45') poly([L(-0.28 * r, 1.45 * r), L(0.28 * r, 1.45 * r), L(0, 1.95 * r)]);
    devTag(e, col);
  } else if (d.f === 'switch') {
    const c = L(0, 0.85 * r);
    circ(c, 0.3 * r, true);
    if (k === 'sw1') stem(c, Math.PI / 4, 1.05 * r, 1);
    if (k === 'sw2') {
      stem(c, Math.PI / 4, 1.05 * r, 1);
      stem(c, (Math.PI * 3) / 4, 1.05 * r, -1);
    }
    if (k === 'swp') {
      stem(c, Math.PI / 4, 1.05 * r, 1);
      stem(c, (-Math.PI * 3) / 4, 0.85 * r, 1);
    }
    if (k === 'dim') {
      stem(c, Math.PI / 4, 1.05 * r, 1);
      seg(L(-0.55 * r, 0.4 * r), L(0.55 * r, 1.3 * r));
    }
    seg(p, L(0, 0.55 * r));
    devTag(e, col);
  } else if (d.f === 'light') {
    if (k === 'lwall') {
      const c = L(0, 0.75 * r);
      circ(c, 0.45 * r);
      seg(L(-0.32 * r, 0.43 * r), L(0.32 * r, 1.07 * r));
      seg(L(0.32 * r, 0.43 * r), L(-0.32 * r, 1.07 * r));
      seg(p, L(0, 0.3 * r));
      devTag(e, col);
    } else {
      circ(p, 0.65 * r);
      if (k === 'lspot') {
        seg(L(-0.46 * r, -0.46 * r), L(0.46 * r, 0.46 * r));
        seg(L(0.46 * r, -0.46 * r), L(-0.46 * r, 0.46 * r));
      }
      if (k === 'lpend') {
        circ(p, 0.22 * r, true);
        seg(L(-0.65 * r, 0), L(0.65 * r, 0));
      }
      if (k === 'lsurf') {
        circ(p, 0.42 * r);
      }
      if (k === 'lspotS') {
        circ(p, 0.3 * r, true);
      }
      if (k === 'lspotG') {
        poly([L(-0.45 * r, -0.45 * r), L(0.45 * r, -0.45 * r), L(0.45 * r, 0.45 * r), L(-0.45 * r, 0.45 * r)]);
      }
      if (k === 'lspotH') {
        circ(p, 0.25 * r);
      }
      if (k === 'lchand') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          seg(L(Math.cos(a) * 0.65 * r, Math.sin(a) * 0.65 * r), L(Math.cos(a) * 1.05 * r, Math.sin(a) * 1.05 * r));
        }
        circ(p, 0.2 * r, true);
      }
      if (k === 'lring') {
        circ(p, 1.05 * r);
        circ(p, 0.8 * r);
      }
      if (k === 'lpendL') {
        // the point is the feed at one end; the body runs to the other side
        const ms = e.lc && e.lc.side === 'R' ? -1 : 1;
        poly([
          L(-ms * 0.3 * r, -0.25 * r),
          L(ms * 2.4 * r, -0.25 * r),
          L(ms * 2.4 * r, 0.25 * r),
          L(-ms * 0.3 * r, 0.25 * r)
        ]);
        circ(p, 0.16 * r, true);
      }
      if (d.planX) d.planX(e, { ctx, L, circ, poly });
      devTag(e, col);
    }
  } else if (d.f === 'eq') {
    if (k === 'jbox' || k === 'jboxc') {
      // the box at its real size and its entries (they are the snap points of the cables)
      const ser = jbSeries(e);
      const A = ser.a / 2,
        Bd = k === 'jbox' ? ser.h : ser.b / 2;
      ctx.save();
      ctx.lineWidth = 1.2;
      if (k === 'jboxc' && ser.round) circ(p, A);
      else if (k === 'jboxc') poly([L(-A, -Bd), L(A, -Bd), L(A, Bd), L(-A, Bd)]);
      else poly([L(-A, 0), L(A, 0), L(A, -Bd), L(-A, -Bd)]);
      const pr = Math.max(3 / view.k, 6);
      const used = new Set(
        query('wire', w => w.from === e.id || w.to === e.id)
          .flatMap(w => [w.from === e.id ? w.fromPort : null, w.to === e.id ? w.toPort : null])
          .filter(x => x != null)
      );
      for (const q of jbPorts(e)) {
        if (!q.out) continue;
        circ(P(q.p.x, q.p.y), pr, used.has(q.k));
      }
      ctx.restore();
      if (k === 'jbox') {
        circ(L(0, 0.45 * r), 0.3 * r, true);
        seg(p, L(0, 0.15 * r));
      } else circ(p, Math.min(0.16 * r, A * 0.4), true);
    } else if (k === 'panel' && panelDims().W * view.k > 3.6 * r) {
      const Dm = panelDims();
      const hw = Dm.W / 2;
      const q = Dm.fl
        ? [L(-hw, 0), L(hw, 0), L(hw, Dm.frame.t - Dm.D), L(-hw, Dm.frame.t - Dm.D)]
        : [L(-hw, 0), L(hw, 0), L(hw, Dm.D), L(-hw, Dm.D)];
      if (Dm.fl) ctx.setLineDash([6, 3]);
      poly(q);
      ctx.setLineDash([]);
      if (Dm.fl) {
        const fw = Dm.frame.W / 2;
        poly([L(-fw, 0), L(fw, 0), L(fw, Dm.frame.t), L(-fw, Dm.frame.t)]);
      }
      ctx.globalAlpha *= 0.35;
      poly(q, true);
      ctx.globalAlpha /= 0.35;
      // the entries of the enclosure: the ones that are taken are filled
      if (view.k * Dm.W > 90) {
        ctx.save();
        ctx.lineWidth = 0.8;
        for (const q of panelEntryMarks(e)) circ(P(q.p.x, q.p.y), Math.max(2 / view.k, q.r), q.used);
        ctx.restore();
      }
      if (view.k * Dm.W > 60) {
        const m = w2s(L(0, Dm.fl ? -(Dm.D / 2) : Dm.D / 2));
        ctx.font = `600 ${clamp(view.k * 60, 9, 12)}px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col;
        ctx.fillText(`ЩК ${Dm.box} мод. ${Dm.W}×${Dm.H}`, m.x, m.y - (Dm.fl ? 0 : 0));
      }
    } else {
      const q = [L(-1.8 * r, 0), L(1.8 * r, 0), L(1.8 * r, 0.9 * r), L(-1.8 * r, 0.9 * r)];
      poly(q);
      ctx.globalAlpha *= 0.5;
      poly([q[0], q[1], q[2]], true);
      ctx.globalAlpha /= 0.5;
      if (r * view.k > 8) {
        const m = w2s(L(0, 0.45 * r));
        ctx.font = `600 ${clamp(r * view.k * 0.36, 9, 12)}px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = C.canvas;
        ctx.fillText('ЩК', m.x, m.y);
      }
    }
  } else if (d.f === 'vterm') {
    const sz = sizeWH(e.size);
    const W2 = Math.max(sz.w / 2, 0.5 * r),
      H2 = Math.max(sz.h / 2, 0.5 * r);
    if (k === 'vdiff' || k === 'vfan') {
      circ(p, W2);
      circ(p, W2 * 0.55);
      for (const a of [0.785, 2.356, 3.927, 5.498])
        seg(
          add(add(p, mul(s, Math.cos(a) * W2 * 0.55)), mul(f, Math.sin(a) * W2 * 0.55)),
          add(add(p, mul(s, Math.cos(a) * W2)), mul(f, Math.sin(a) * W2))
        );
      if (k === 'vfan') poly([L(-0.3 * W2, -0.3 * W2), L(0.35 * W2, 0), L(-0.3 * W2, 0.3 * W2)], true);
    } else if (k === 'vgrille' || k === 'vunit') {
      const q = [L(-W2, -H2), L(W2, -H2), L(W2, H2), L(-W2, H2)];
      poly(q);
      if (k === 'vgrille') for (const t of [-0.5, 0, 0.5]) seg(L(-W2 * 0.85, t * H2), L(W2 * 0.85, t * H2));
      else {
        seg(q[0], q[2]);
        seg(q[1], q[3]);
      }
    } else {
      const q = [L(-W2, 0), L(W2, 0), L(W2, 0.6 * r), L(-W2, 0.6 * r)];
      poly(q);
      if (k === 'vwall') for (const t of [-0.5, 0, 0.5]) seg(L(t * W2, 0.1 * r), L(t * W2, 0.5 * r));
      else {
        seg(L(0, 0.6 * r), L(0, 1.4 * r));
        poly([L(-0.2 * r, 1.15 * r), L(0.2 * r, 1.15 * r), L(0, 1.45 * r)], true);
      }
    }
    devTag(e, col);
  }
  if (false) {
    const q = w2s(L(0, -0.55 * r));
    ctx.font = `600 ${clamp(r * view.k * 0.36, 9, 12)}px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText('×' + e.blk.posts, q.x, q.y);
  }
  ctx.restore();
}
/**
 * The caption of a cable on the plan (the plain view: group, key, cable, length) on its longest segment: text, screen point, angle,
 * font, shift across the line; null when the segment is too short on the screen. The draw and the hook labelBox (electrical) take it from here.
 * @param {object} e wire
 * @returns {{t:string,s:{x:number,y:number},an:number,font:string,dy:number}|null}
 */
export function wireCaption(e) {
  if (!(e.pts && e.pts.length > 1)) return null;
  let bi = 0,
    bl = 0;
  for (let i = 0; i < e.pts.length - 1; i++) {
    const l = dist(e.pts[i], e.pts[i + 1]);
    if (l > bl) {
      bl = l;
      bi = i;
    }
  }
  if (!(bl * view.k > 110)) return null;
  const a = e.pts[bi],
    b = e.pts[bi + 1];
  let an = -ang(sub(b, a));
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  const L = wireLen(e);
  return {
    t: `${wireTopo().jumpers.has(e.id) ? 'перемычка · ' : ''}гр.${e.group}${e.sw ? ' · кл.' + keyLabel(e.sw) : ''} · ${String(e.cable).replace('ВВГнг(А)-LS ', '')} · ${fmtNum(L.total / 1000, 1)} м`,
    s: w2s(mid(a, b)),
    an,
    font: '11px "IBM Plex Mono", monospace',
    dy: -3 - (e.lane || 0) * Math.max(25, 4.5 / view.k) * view.k
  };
}
const WDASH = { ceil: [10, 5], wall: [], floor: [3, 4] };
export function drawWire(e, color, o = {}) {
  const ghost = color === 'ghost',
    col = ghost ? C.ghost : o.sel ? C.sel : wireColor(e);
  if (!ghost && NV.on && S.elec.eng !== false && e.id != null) {
    let ok = false;
    try {
      ok = drawWireEng(e, o);
    } catch (err) {
      console.error(err);
    }
    if (ok) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      pathPoly(e.pts, false);
      ctx.stroke();
      ctx.restore();
      return;
    }
  }
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = o.hover ? 2.6 : 1.5;
  ctx.lineJoin = 'round';
  ctx.setLineDash(WDASH[e.method] || []);
  if (o.dim) ctx.globalAlpha = 0.4;
  const LP_ = e.lane ? offsetLine(e.pts, e.lane * Math.max(25, 4.5 / view.k)) : e.pts;
  pathPoly(LP_, false);
  ctx.stroke();
  ctx.setLineDash([]);
  const T = ghost ? null : wireCaption(e);
  if (T)
    ovDraw('cable', () => {
      ctx.translate(T.s.x, T.s.y);
      ctx.rotate(T.an);
      ctx.font = T.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = col;
      ctx.fillText(T.t, 0, T.dy);
    });
  ctx.restore();
}
export function offsetLine(pts, d) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      c = pts[i + 1];
    let n1 = a ? nrm(sub(b, a)) : null,
      n2 = c ? nrm(sub(c, b)) : null;
    n1 = n1 && P(-n1.y, n1.x);
    n2 = n2 && P(-n2.y, n2.x);
    if (!n1) out.push(add(b, mul(n2, d)));
    else if (!n2) out.push(add(b, mul(n1, d)));
    else {
      const m = nrm(add(n1, n2));
      const k = dot(m, n1);
      out.push(add(b, mul(m, d / Math.max(0.3, k))));
    }
  }
  return out;
}
/**
 * A lower duct is drawn with a break where a higher one crosses it: the band of the upper duct (its width plus a
 * gap on each side) is clipped out of the lower one.
 */
function ductBreakClip(e) {
  const z = ductTop(e);
  const bands = [];
  for (const o of S.ents) {
    if (o === e || o.type !== 'duct' || !o.pts || o.pts.length < 2 || !visible(o)) continue;
    if (ductTop(o) <= z + 1) continue;
    const g = ductW(o) / 2 + (o.ins || 0) + 40;
    for (let j = 1; j < o.pts.length; j++)
      for (let i = 1; i < e.pts.length; i++) {
        const x = segSegX(e.pts[i - 1], e.pts[i], o.pts[j - 1], o.pts[j]);
        if (!x) continue;
        const u = nrm(sub(o.pts[j], o.pts[j - 1])),
          n = P(-u.y, u.x),
          k = ductW(e) + 200;
        bands.push([
          add(add(x, mul(n, g)), mul(u, -k)),
          add(add(x, mul(n, g)), mul(u, k)),
          add(sub(x, mul(n, g)), mul(u, k)),
          add(sub(x, mul(n, g)), mul(u, -k))
        ]);
      }
  }
  if (!bands.length) return;
  ctx.beginPath();
  ctx.rect(-1e5, -1e5, 2e5, 2e5);
  for (const b of bands) {
    const q = b.map(w2s);
    ctx.moveTo(q[0].x, q[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
    ctx.closePath();
  }
  ctx.clip('evenodd');
}
/** The top of a duct along its run (the highest point of its section). */
const ductTop = e =>
  e.pts.some(p => p.z != null) ? Math.max(...e.pts.map(p => (p.z != null ? +p.z : +e.z || 0))) : +e.z || 0;
function segSegX(a, b, c, d) {
  const r = sub(b, a),
    s = sub(d, c);
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den,
    u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  if (t <= 0.02 || t >= 0.98 || u <= 0.02 || u >= 0.98) return null;
  return add(a, mul(r, t));
}
/**
 * Holes in the walls a duct passes (drilled / cut in a block wall, a framed opening in a framed one): the strip of the channel
 * between the faces of the wall with a cross — a parallelogram along the real axis of the duct, so a pass at an angle is drawn at
 * its angle (hvac/duct-penetrations.js ductHoleMarks, the same geometry the 3D hole is cut by); its size beside it when there
 * is room. A framed wall: also the outline of the framed opening, which follows the wall.
 */
function drawDuctHoles(e, col) {
  let ms;
  try {
    ms = ductHoleMarks(e);
  } catch (err) {
    return;
  }
  for (const m of ms) {
    const q = m.poly;
    ctx.save();
    ctx.strokeStyle = m.kind === 'frame' ? '#9aa3ad' : '#e0a040';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    pathPoly(q);
    ctx.stroke();
    if (m.box) {
      pathPoly(m.box);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const d of m.cross) seg(d[0], d[1]);
    if (m.wide * view.k > 40) {
      const s = w2s(add(m.at, mul(m.n, 10 / view.k)));
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(m.label, s.x, s.y);
    }
    ctx.restore();
  }
  void col;
}
/** The route of a flexible duct on the plan: the 3D path rounded like in the model (flexBuild), projected on the plan. */
function flexPlanPts(e) {
  const q = e.pts.map(p => [p.x, p.y, p.z != null ? +p.z : +e.z || 0]);
  const out = [];
  for (const [x, y] of roundPath(q, flexRoundR(e)).pts) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(x - l.x, y - l.y) > 0.5) out.push(P(x, y));
  }
  return out.length > 1 ? out : e.pts;
}
/** Colour of a duct by the ratio of its velocity to the recommended one (null without a calculation). */
function ductVelColor(c) {
  if (!c || !c.vmax) return null;
  return c.ratio <= 0.9 ? '#3fae6a' : c.ratio <= 1.1 ? '#e0a82e' : '#ef5f5f';
}
export function drawDuct(e, color, o = {}) {
  const ghost = color === 'ghost',
    sy = sysOf(e.sys),
    // optional colour by the velocity against the recommended one: green ≤ 90 %, amber ≤ 110 %, red above
    vc = !ghost && !o.sel && S.vent && S.vent.velColor ? ductVelColor(ductCalc(e)) : null,
    col = ghost ? C.ghost : o.sel ? C.sel : vc || sy.col;
  if (e.pts.length < 2) return;
  const hw = ductW(e) / 2 + (e.ins || 0);
  // a flexible duct is drawn along the same rounded route as in the 3D model (its radius, the plan projection)
  const pp = e.flex ? flexPlanPts(e) : e.pts;
  const l = offsetLine(pp, hw),
    r = offsetLine(pp, -hw);
  ctx.save();
  if (o.dim) ctx.globalAlpha = 0.4;
  if (!ghost) ductBreakClip(e);
  pathPoly(l.concat(r.slice().reverse()));
  ctx.fillStyle = ghost ? 'rgba(225,232,242,.08)' : hexA(vc || sy.col, 0.3);
  ctx.fill();
  // transitions at the ends (a spigot of another Ø): a short cone
  for (const t of o.trans || []) {
    const pl = Math.hypot(t.u[0], t.u[1]);
    if (pl < 0.3) continue;
    const u = P(t.u[0] / pl, t.u[1] / pl),
      n = P(-u.y, u.x),
      a = P(t.p[0], t.p[1]),
      b = add(a, mul(u, t.len * pl)),
      r2 = (t.w2 != null ? t.w2 : t.d2) / 2;
    pathPoly([add(a, mul(n, r2)), add(b, mul(n, hw)), sub(b, mul(n, hw)), sub(a, mul(n, r2))]);
    ctx.fillStyle = hexA(sy.col, 0.55);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // vertical steps: a circle with a cross where the duct goes up or down
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1],
      b = e.pts[i];
    if (a.z == null || b.z == null || Math.abs(a.z - b.z) < 30 || dist(a, b) > 5) continue;
    const s = w2s(a),
      rr = Math.max(3, hw * view.k);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rr, 0, TAU);
    ctx.moveTo(s.x - rr * 0.7, s.y - rr * 0.7);
    ctx.lineTo(s.x + rr * 0.7, s.y + rr * 0.7);
    ctx.moveTo(s.x - rr * 0.7, s.y + rr * 0.7);
    ctx.lineTo(s.x + rr * 0.7, s.y - rr * 0.7);
    ctx.stroke();
  }
  if (e.flex) {
    // the coils of a flexible duct: short strokes across it every 40 mm
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 1; i < pp.length; i++) {
      const a = pp[i - 1],
        b = pp[i],
        L = dist(a, b);
      if (L < 1) continue;
      const u = nrm(sub(b, a)),
        n = P(-u.y, u.x);
      // coils: every 40 mm, but never closer than 5 px on the screen
      const cs = Math.max(40, 5 / view.k, L / 20000);
      for (let t = cs / 2; t < L; t += cs) {
        const c = add(a, mul(u, t));
        const s0 = w2s(add(c, mul(n, hw))),
          s1 = w2s(sub(c, mul(n, hw)));
        ctx.moveTo(s0.x, s0.y);
        ctx.lineTo(s1.x, s1.y);
      }
    }
    ctx.stroke();
  }
  ctx.strokeStyle = col;
  ctx.lineWidth = o.hover ? 2.2 : 1.2;
  pathPoly(l, false);
  ctx.stroke();
  pathPoly(r, false);
  ctx.stroke();
  seg(l[0], r[0]);
  seg(l[l.length - 1], r[r.length - 1]);
  ctx.setLineDash([12, 4, 2, 4]);
  ctx.lineWidth = 0.8;
  pathPoly(pp, false);
  ctx.stroke();
  ctx.setLineDash([]);
  if (!ghost) drawDuctHoles(e, col);
  let bi = 0,
    bl = 0;
  for (let i = 0; i < e.pts.length - 1; i++) {
    const q = dist(e.pts[i], e.pts[i + 1]);
    if (q > bl) {
      bl = q;
      bi = i;
    }
  }
  // a leader on the duct already carries this text: drawing it along the duct as well only crowds the sheet
  if (!ghost && bl * view.k > 90 && !hasLeader(e)) {
    const a = e.pts[bi],
      b = e.pts[bi + 1],
      u = nrm(sub(b, a)),
      m = mid(a, b);
    const ah = Math.min(hw * 0.8, 140);
    const tipP = add(m, mul(u, ah)),
      bk = sub(m, mul(u, ah * 0.2)),
      nn = P(-u.y, u.x);
    pathPoly([tipP, add(bk, mul(nn, ah * 0.5)), sub(bk, mul(nn, ah * 0.5))]);
    ctx.fillStyle = col;
    ctx.fill();
    ovDraw('duct', () => {
      const cd = ductCalc(e),
        v = cd ? cd.v : 0,
        bad = cd ? cd.ratio > 1.1 : v > (S.vent.vmax || 4);
      const sm = w2s(add(m, mul(P(-u.y, u.x), hw + 16 / view.k)));
      let an = -ang(u);
      if (an > Math.PI / 2) an -= Math.PI;
      if (an < -Math.PI / 2) an += Math.PI;
      ctx.translate(sm.x, sm.y);
      ctx.rotate(an);
      ctx.font = `11px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = bad ? '#ef5f5f' : col;
      ctx.fillText(
        e.flex
          ? `${secTxt(e)} гибк.`
          : `${e.sys} · ${secTxt(e)} · ${fmt(Math.round(cd ? cd.flow : 0))} м³/ч · ${fmtNum(v, 1)} м/с`,
        0,
        0
      );
    });
  }
  ctx.restore();
}
/** Plan drawing of a catalog object (inst): its hull, the model lines from above, the name, the ports. */
function drawInst(e, color, o, ghost) {
  const h = instHull(e);
  const a = ASSETS.get(e.asset);
  // a drawing of the model from above (its visible edges); the outline while the lines are being made
  const ml = a && !flatCat(e.layer) ? assetLines(a) : null;
  pathPoly(h);
  if (!ghost && !o.sel) ctx.fillStyle = hexA(color, flatCat(e.layer) ? 0.05 : ml ? 0.06 : 0.13);
  else ctx.fillStyle = 'rgba(225,232,242,0.1)';
  ctx.fill();
  if (ml && ml.seg.length) {
    drawModelLines(e, ml, o.hover ? 1.6 : 0.9);
  } else {
    ctx.lineWidth = o.hover ? 2.2 : 1.1;
    ctx.stroke();
  }
  if (a && a.source !== 'ifc' && !ghost) {
    const g = polyCentroid(h);
    const bb = a.bbox;
    const sz = Math.min(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]) * view.k;
    if (sz > 46) {
      const fs = clamp(sz / 9, 9, 12);
      ctx.globalAlpha *= 0.75;
      ctx.font = `${fs}px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const s = w2s(g);
      const nm = (e.name || a.name).split(/[«,]/)[0].trim();
      ctx.fillText(nm, s.x, s.y);
    }
  }
  if (!ghost) drawInstPorts(e);
}
let ctxDepth = 0;
let ctxTracked = null;
/** Counts ctx.save()/restore() so that a frame can be put back in order after an element threw in the middle of its drawing. */
function trackCtx() {
  if (ctxTracked === ctx) return;
  ctxTracked = ctx;
  try {
    const sv = ctx.save,
      rs = ctx.restore;
    ctx.save = function () {
      ctxDepth++;
      return sv.apply(this, arguments);
    };
    ctx.restore = function () {
      if (ctxDepth > 0) ctxDepth--;
      return rs.apply(this, arguments);
    };
  } catch (_) {}
}
const drawWarned = new Set();
/** Runs the drawing of one element; an exception skips the element (the canvas state is put back) and is reported once per element. */
function safeDraw(e, fn) {
  trackCtx();
  const d = ctxDepth;
  try {
    fn();
  } catch (err) {
    while (ctxDepth > d) ctx.restore();
    const k = (e && e.type) + '#' + (e && e.id);
    if (!drawWarned.has(k)) {
      drawWarned.add(k);
      console.warn('draw skipped', k, err);
      if (uiHooks.log)
        uiHooks.log(`Элемент «${e && e.type}» №${e && e.id} не нарисован: ${(err && err.message) || err}`, true);
    }
  }
}
/** Draws an element on the plan; an element that cannot be drawn is skipped, the frame goes on. */
export function drawEnt(e, color, o = {}) {
  safeDraw(e, () => drawEnt0(e, color, o));
}
/** Draws one element on the plan (the body of drawEnt, without the protection of the frame). */
function drawEnt0(e, color, o = {}) {
  ctx.save();
  const ghost = color === 'ghost',
    col = ghost ? C.ghost : color;
  const pen0 = CAD.pen,
    ent0 = CAD.ent;
  let ovDim = false;
  if (!ghost) CAD.ent = e;
  if (CAD.world) CAD.pen = CAD_PEN[e.type] ?? 0.25;
  try {
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = o.hover ? 2.4 : 1.3;
    if (o.sel && !o.hl) ctx.setLineDash([7, 4]);
    if (o.dim) ctx.globalAlpha = 0.4;
    if (!ghost) {
      const Ld = layerOf(e);
      if (Ld && Ld.dim) ctx.globalAlpha *= 0.22;
      if (scrDimmed(e)) ctx.globalAlpha *= 0.22;
      // an element that is a calculation overlay (XT.<type>.ovl) shown «тускло» here: paler by the one rule of core/overlays.js
      const ovd = XT[e.type] && XT[e.type].ovl;
      if (ovd && overlayVis(ovd) === 'dim') {
        ctx.globalAlpha *= OV_DIM.alpha;
        ovDim = true;
      }
    }
    // demolition / mounting plans: the elements of that phase drawn simplified in its colour, the rest faded
    const phx = !ghost && uiHooks.phaseDraw ? uiHooks.phaseDraw(e, o) : null;
    if (phx === 'dim') ctx.globalAlpha *= 0.3;
    if (phx !== 'done') {
      const X = XT[e.type];
      if (ovDim) ovState.dim++;
      try {
        if (e.type === 'inst') drawInst(e, color, o, ghost);
        else if (X && X.draw) X.draw(e, color, o, ghost, col);
      } finally {
        if (ovDim) ovState.dim--;
      }
    }
  } finally {
    CAD.pen = pen0;
    CAD.ent = ent0;
  }
  ctx.restore();
}
export function ghostSeg(a, b) {
  ctx.save();
  ctx.strokeStyle = C.ghost;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  const s = w2s(a),
    t = w2s(b);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(t.x, t.y);
  ctx.stroke();
  ctx.restore();
}
/** The grid runs along the axes of the screen: its nodes are the world turned by the screen angle about the origin. */
function drawGrid() {
  const st = gridStep(),
    maj = st * 10,
    fc = toFrame(P(view.x, view.y)),
    a = P(fc.x - W / 2 / view.k, fc.y - H / 2 / view.k),
    b = P(fc.x + W / 2 / view.k, fc.y + H / 2 / view.k),
    scrX = x => (x - fc.x) * view.k + W / 2,
    scrY = y => H / 2 - (y - fc.y) * view.k;
  const lines = (step, alpha) => {
    // a non-finite view or a step that does not move x (huge coordinates) would never end; a window is never more than a few thousand lines
    if (alpha <= 0.004 || !(step > 0) || !Number.isFinite(a.x + a.y + b.x + b.y)) return;
    if ((b.x - a.x) / step > 4000 || (b.y - a.y) / step > 4000) return;
    ctx.strokeStyle = `rgba(${C.grid},${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(a.x / step) * step, n = 0; x <= b.x && n < 4100; x += step, n++) {
      const sx = Math.round(scrX(x)) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, H);
    }
    for (let y = Math.ceil(a.y / step) * step, n = 0; y <= b.y && n < 4100; y += step, n++) {
      const sy = Math.round(scrY(y)) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
    }
    ctx.stroke();
  };
  lines(st, Math.min(1, (st * view.k - 8) / 30) * 0.07);
  lines(maj, 0.13);
  const o = P(scrX(0), scrY(0));
  ctx.lineWidth = 1;
  if (viewAng()) {
    // the axes of the world through the origin turn with the model (the grid itself stays along the screen)
    const O = w2s(P(0, 0)),
      L = Math.hypot(W, H);
    const axis = (col, d) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(O.x - d.x * L, O.y - d.y * L);
      ctx.lineTo(O.x + d.x * L, O.y + d.y * L);
      ctx.stroke();
    };
    axis('rgba(224,108,108,0.28)', dirToScr(P(1, 0)));
    axis('rgba(108,201,138,0.28)', dirToScr(P(0, 1)));
    return;
  }
  ctx.strokeStyle = 'rgba(224,108,108,0.28)';
  ctx.beginPath();
  ctx.moveTo(0, Math.round(o.y) + 0.5);
  ctx.lineTo(W, Math.round(o.y) + 0.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(108,201,138,0.28)';
  ctx.beginPath();
  ctx.moveTo(Math.round(o.x) + 0.5, 0);
  ctx.lineTo(Math.round(o.x) + 0.5, H);
  ctx.stroke();
}
function drawUCS() {
  const x = 22,
    y = H - 40;
  ctx.save();
  if (viewAng()) {
    // the icon shows the axes of the world: it turns with the model
    ctx.translate(x, y);
    ctx.rotate(-viewAng());
    ctx.translate(-x, -y);
  }
  ctx.lineWidth = 1.5;
  ctx.font = `600 10px ${TFONT}`;
  ctx.strokeStyle = C.ucsX;
  ctx.fillStyle = C.ucsX;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 34, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 38, y);
  ctx.lineTo(x + 31, y - 3.5);
  ctx.lineTo(x + 31, y + 3.5);
  ctx.fill();
  ctx.fillText('X', x + 42, y + 4);
  ctx.strokeStyle = C.ucsY;
  ctx.fillStyle = C.ucsY;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 38);
  ctx.lineTo(x - 3.5, y - 31);
  ctx.lineTo(x + 3.5, y - 31);
  ctx.fill();
  ctx.fillText('Y', x - 3, y - 43);
  ctx.strokeStyle = '#aab2bc';
  ctx.strokeRect(x - 3, y - 3, 6, 6);
  ctx.restore();
}
/** Lines of a catalogue model (its frame) on the plan: one Path2D on screen, segment by segment for exports. */
function drawModelLines(e, ml, lw) {
  const fast =
    typeof Path2D === 'function' &&
    typeof CanvasRenderingContext2D !== 'undefined' &&
    ctx instanceof CanvasRenderingContext2D;
  const r = e.rot || 0;
  if (fast) {
    const s = w2s(e.p);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(view.k, -view.k);
    ctx.rotate(r);
    ctx.lineWidth = lw / view.k;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(assetPath(ml));
    ctx.restore();
    return;
  }
  const co = Math.cos(r),
    si = Math.sin(r),
    q = ml.seg;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < q.length; i += 4) {
    const a = w2s(P(e.p.x + q[i] * co - q[i + 1] * si, e.p.y + q[i] * si + q[i + 1] * co)),
      b = w2s(P(e.p.x + q[i + 2] * co - q[i + 3] * si, e.p.y + q[i + 2] * si + q[i + 3] * co));
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
}
function glyph(k, x, y, r) {
  ctx.beginPath();
  switch (k) {
    case 'end':
      ctx.rect(x - r, y - r, 2 * r, 2 * r);
      break;
    case 'mid':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      break;
    case 'cen':
      ctx.arc(x, y, r, 0, TAU);
      break;
    case 'gcen':
      ctx.arc(x, y, r, 0, TAU);
      ctx.moveTo(x - r * 0.6, y);
      ctx.lineTo(x + r * 0.6, y);
      ctx.moveTo(x, y - r * 0.6);
      ctx.lineTo(x, y + r * 0.6);
      break;
    case 'quad':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      break;
    case 'int':
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      break;
    case 'perp':
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x - r, y - r);
      ctx.moveTo(x - r, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + r);
      break;
    case 'tan':
      ctx.arc(x, y + r * 0.15, r * 0.75, 0, TAU);
      ctx.moveTo(x - r, y - r * 0.6);
      ctx.lineTo(x + r, y - r * 0.6);
      break;
    case 'near':
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.lineTo(x + r, y + r);
      ctx.closePath();
      break;
    case 'port':
      ctx.arc(x, y, r * 0.5, 0, TAU);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y - r * 0.5);
      ctx.moveTo(x, y + r * 0.5);
      ctx.lineTo(x, y + r);
      ctx.moveTo(x - r, y);
      ctx.lineTo(x - r * 0.5, y);
      ctx.moveTo(x + r * 0.5, y);
      ctx.lineTo(x + r, y);
      break;
    case 'ins':
      ctx.rect(x - r, y - r, 2 * r, 2 * r);
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      break;
    case 'ext':
      ctx.moveTo(x - r, y);
      ctx.lineTo(x - r * 0.5, y);
      ctx.moveTo(x - r * 0.15, y);
      ctx.lineTo(x + r * 0.15, y);
      ctx.moveTo(x + r * 0.5, y);
      ctx.lineTo(x + r, y);
      break;
    case 'par':
      ctx.moveTo(x - r, y + r * 0.5);
      ctx.lineTo(x, y - r);
      ctx.moveTo(x, y + r);
      ctx.lineTo(x + r, y - r * 0.5);
      break;
  }
  ctx.stroke();
}
export function infLine(o, d, ray) {
  const s = w2s(o);
  const sd = dirToScr(d);
  ctx.beginPath();
  ctx.moveTo(ray ? s.x : s.x - sd.x * 6000, ray ? s.y : s.y - sd.y * 6000);
  ctx.lineTo(s.x + sd.x * 6000, s.y + sd.y * 6000);
  ctx.stroke();
}
function tip(lines, sx, sy) {
  lines = lines.filter(Boolean);
  if (!lines.length) return;
  ctx.save();
  ctx.font = `12px "IBM Plex Mono", monospace`;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 14,
    h = lines.length * 17 + 8;
  let x = sx + 18,
    y = sy + 20;
  if (x + w > W - 4) x = sx - 18 - w;
  if (y + h > H - 4) y = sy - 20 - h;
  ctx.fillStyle = C.tipBg;
  ctx.strokeStyle = C.tipBd;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = C.tipFg;
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x + 7, y + 6 + i * 17));
  ctx.restore();
}
export let cur = { sx: -100, sy: -100, in: false, r: { p: P(0, 0) } };
/* CAD display of the drawing: pens (lineweights by ГОСТ 2.303), LWT on/off,
   butt caps / mitre joins, no glow and no tinted fills, slanted drawing font (ГОСТ 2.304 тип Б ≈ 75°) */
export const CAD = { world: false, pen: null, ui: 0, ent: null };
const cadOn = () => typeof themeState.UI === 'undefined' || themeState.UI.cad !== false;
const lwtOn = () => typeof themeState.UI === 'undefined' || themeState.UI.lwt !== false;
// paper lineweight, мм → screen px (model space, like AutoCAD LWDISPLAY: constant on screen)
function lwPx(mm) {
  if (!lwtOn()) return 1;
  return mm <= 0.25 ? 1 : mm <= 0.35 ? 1.5 : mm <= 0.5 ? 2 : mm <= 0.7 ? 3 : 4;
}
// pens per entity type, мм: S = 0.7 for cut walls; S/2…S/3 for projections, dimensions, text
const CAD_PEN = {
  line: 0.25,
  pline: 0.25,
  arc: 0.25,
  circle: 0.25,
  dim: 0.18,
  text: 0.18,
  note: 0.18,
  slab: 0.35,
  inst: 0.25,
  fix: 0.35,
  dev: 0.35,
  wire: 0.35,
  ledline: 0.5,
  pipe: 0.5,
  asm: 0.5,
  duct: 0.5,
  trim: 0.25,
  gbody: 0.5,
  solid: 0.5,
  reinf: 0.5,
  load: 0.25,
  col: 0.7,
  beam: 0.35,
  ceil: 0.18,
  room: 0.18,
  sect: 0.5,
  elev: 0.5,
  node: 0.35,
  hsect: 0.5,
  csect: 0.5,
  vbox: 0.25,
  sbox: 0.25
};
/** While a text of a chosen font (built-in or Windows by name) is drawn, the CAD display keeps its font and slant: the owner's choice shows on the plan. The fonts of old projects (IBM Plex Sans) keep the CAD look. */
export const cadKeep = { on: false };
const CAD_FONT = '"Roboto Condensed","Arial Narrow","PT Sans Narrow",sans-serif';
const CAD_SLANT = Math.tan((15 * Math.PI) / 180);
/** Mutable state of this module that other modules read or change. */
/** Sheet mode registers here (blocks/views/sheet-ui): on() — sheet shown; draw() — paper and viewports; ui() — handles. */
export const renderHooks = { sheet: null };
export const renderState = {
  hoverEnt: null,
  hoverGrip: null,
  /** the finger while it aims a point above itself (touch) */
  touchFinger: null
};
/**
 * The model on the plan (no grid, no UI overlays): walls, openings, elements, networks, level overlays.
 * o.plain — no selection / hover look (sheets); o.only(e) — extra filter; o.noLv — without other levels.
 */
/** The elevation of an element for the plan height filter: its axis / bottom above the floor of its level; null — always shown. */
function planElev(e) {
  const ceil = S.ceil || 2700;
  if (e.type === 'duct' || e.type === 'pipe' || e.type === 'wire' || e.type === 'acl') {
    const zs = (e.pts || []).map(p => (p.z != null ? +p.z : +e.z || 0));
    return zs.length ? Math.min(...zs) : +e.z || 0;
  }
  if (e.type === 'dev') return +e.z || 0;
  if (e.type === 'hvu') return e.z != null ? +e.z : e.kind === 'plen' ? ceil : ceil + 40;
  if (e.type === 'ac') return e.z != null ? +e.z : e.kind === 'split' ? ceil - 500 : ceil;
  return null;
}
export function drawModel(o = {}) {
  // a sheet viewport or an export draws every section; the working plan — the section of the workspace
  if (o.plain) {
    wsView.skip++;
    hideState.skip++;
    try {
      return drawModel0(o);
    } finally {
      wsView.skip--;
      hideState.skip--;
    }
  }
  return drawModel0(o);
}
/* Off-screen culling of the working plan. Only local kinds whose look stays near their points are skipped (devices,
   fixtures, pipes, wires, ducts, openings, furniture, notes); walls, slabs, rooms, ceilings, dimensions and the rest
   are always drawn. The box comes from the element's points plus a margin for symbols and captions; it is kept
   until the document changes, and taken fresh for what is selected, hovered or being edited (a drag moves an
   element without a document change). Sheets and exports draw everything (no `cull`). */
const CULL_T = new Set([
  'door',
  'window',
  'opening',
  'fix',
  'inst',
  'dev',
  'wire',
  'pipe',
  'duct',
  'hvu',
  'ac',
  'acl',
  'rad',
  'tv',
  'cab',
  'kitchen',
  'kisland',
  'casework',
  'curtain',
  'molding',
  'mirror',
  'glass',
  'track',
  'tmod',
  'note',
  'shole'
]);
const boxMemo = new WeakMap();
function entBox(e, fresh) {
  const m = boxMemo.get(e);
  if (!fresh && m && m.v === documentState.docVer) return m.b;
  let b = null;
  try {
    const ps = samplePts(e) || [];
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const p of ps)
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      }
    if (x0 <= x1) b = [x0, y0, x1, y1];
  } catch (err) {
    b = null;
  }
  boxMemo.set(e, { v: documentState.docVer, b });
  return b;
}
/** Cull statistics of the last frame (for the bench). */
const cullStat = { drawn: 0, skipped: 0 };
function cullScreen(vis, gripEnt) {
  // the screen rectangle in the axes of the screen (a turned screen: element boxes are turned into them)
  const turned = !!viewAng(),
    fc = toFrame(P(view.x, view.y));
  const mg = Math.max(1500, 200 / view.k);
  const X0 = fc.x - W / 2 / view.k - mg,
    Y0 = fc.y - H / 2 / view.k - mg,
    X1 = fc.x + W / 2 / view.k + mg,
    Y1 = fc.y + H / 2 / view.k + mg;
  const live = commandsState.cmd && commandsState.cmd.ent;
  const out = [];
  let skipped = 0;
  for (const e of vis) {
    if (!CULL_T.has(e.type)) {
      out.push(e);
      continue;
    }
    const fresh = S.sel.has(e.id) || e === renderState.hoverEnt || e === gripEnt || e === live;
    let b = entBox(e, fresh);
    if (b && turned) {
      const q = [P(b[0], b[1]), P(b[2], b[1]), P(b[2], b[3]), P(b[0], b[3])].map(toFrame);
      b = [
        Math.min(...q.map(p => p.x)),
        Math.min(...q.map(p => p.y)),
        Math.max(...q.map(p => p.x)),
        Math.max(...q.map(p => p.y))
      ];
    }
    if (!b || (b[2] >= X0 && b[0] <= X1 && b[3] >= Y0 && b[1] <= Y1)) out.push(e);
    else skipped++;
  }
  cullStat.drawn = out.length;
  cullStat.skipped = skipped;
  return out;
}
function drawModel0(o) {
  CAD.world = true;
  CAD.pen = null;
  if (!o.noLv)
    try {
      drawLvUnderlay();
    } catch (err) {}
  const gripEnt = commandsState.cmd && commandsState.cmd.grip ? commandsState.cmd.ent : null,
    wp = wantsPoint();
  const opt = e => {
    const L = layerOf(e);
    if (o.plain) return { sel: false, hover: false, dim: false };
    return { sel: S.sel.has(e.id), hover: renderState.hoverEnt === e && !wp, dim: L.lock || e === gripEnt };
  };
  // the height of the plan: what lies above it is not drawn (0 — no limit)
  const pz = +(o.planZ ?? (S.x && S.x.planZ)) || 0;
  let vis = S.ents.filter(e => visible(e) && in2d(e) && (!o.only || o.only(e)) && !(pz > 0 && planElev(e) > pz));
  if (o.cull) vis = cullScreen(vis, gripEnt);
  for (const e of vis)
    if (e.type === 'slab') {
      const L = layerOf(e);
      ctx.save();
      pathPoly(e.pts);
      ctx.fillStyle = hexA(L.color, 0.06);
      ctx.fill();
      ctx.restore();
      drawEnt(e, L.color, opt(e));
    }
  for (const e of vis) if (e.type === 'inst' && flatCat(e.layer)) drawEnt(e, layerOf(e).color, opt(e));
  // demolition / mounting plans: walls of the shown phase are drawn simplified on top, the rest faded
  const phW = uiHooks.phaseWalls ? uiHooks.phaseWalls(query('wall', null, vis)) : null;
  const walls = query('wall', e => !(phW && phW.own.has(e)), vis);
  if (walls.length) {
    ctx.save();
    ctx.lineJoin = 'miter';
    CAD.pen = 0.7;
    for (const w of walls) {
      CAD.ent = w;
      const L = layerOf(w);
      ctx.strokeStyle = inkC(L.color);
      ctx.lineWidth = 2;
      ctx.globalAlpha = (L.lock ? 0.4 : 1) * (L.dim || scrDimmed(w) ? 0.25 : 1);
      pathPoly(wallInfo(w).poly);
      ctx.stroke();
    }
    CAD.pen = null;
    for (const w of walls) {
      CAD.ent = w;
      const L = layerOf(w);
      ctx.fillStyle = cadOn() ? C.canvas : blend(L.color, C.canvas, 0.26);
      ctx.globalAlpha = 1;
      pathPoly(wallInfo(w).poly);
      ctx.fill();
      // rounded corners: curved wall segments and inner fillets belong to the wall too
      for (const f of wallInfo(w).fillsW || []) {
        pathPoly(f);
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = hexA('#d9dde3', 0.16);
        ctx.lineWidth = 1;
        const b = f.map(w2s);
        const x0 = Math.min(...b.map(p => p.x)),
          x1 = Math.max(...b.map(p => p.x)),
          y0 = Math.min(...b.map(p => p.y)),
          y1 = Math.max(...b.map(p => p.y));
        for (let x = x0 - (y1 - y0); x < x1; x += 7) {
          ctx.beginPath();
          ctx.moveTo(x, y1);
          ctx.lineTo(x + (y1 - y0), y0);
          ctx.stroke();
        }
        ctx.restore();
        if (!f.seg) {
          ctx.strokeStyle = inkC(L.color);
          ctx.lineWidth = 2;
          pathPoly(f);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    for (const w of walls) {
      CAD.ent = w;
      safeDraw(w, () => drawWallDetail(w));
    }
    CAD.ent = null;
    xHatch(walls);
    if (view.k > 0.12)
      for (const w of walls)
        if (w.rnd) {
          CAD.ent = w;
          drawCornerDetail(w);
        }
    if (cadOn()) {
      ctx.save();
      ctx.lineJoin = 'miter';
      CAD.pen = 0.7;
      for (const w of walls) {
        CAD.ent = w;
        const L = layerOf(w);
        ctx.strokeStyle = inkC(L.color);
        ctx.lineWidth = 2;
        ctx.globalAlpha = (L.lock ? 0.4 : 1) * (L.dim || scrDimmed(w) ? 0.25 : 1);
        pathPoly(wallInfo(w).poly);
        ctx.stroke();
      }
      CAD.pen = null;
      ctx.restore();
    }
    // curved wall segments: hide the joints with the straight parts, draw both faces with the wall pen
    ctx.save();
    for (const w of walls)
      for (const f of wallInfo(w).fillsW || []) {
        if (!f.seg) continue;
        CAD.ent = w;
        const L = layerOf(w);
        ctx.strokeStyle = cadOn() ? C.canvas : blend(L.color, C.canvas, 0.26);
        ctx.lineWidth = 3.2;
        for (const [a, b] of [
          [f[0], f[f.length - 1]],
          [f[f.seg - 1], f[f.seg]]
        ]) {
          const u = nrm(sub(b, a)),
            e = 1.5 / view.k;
          pathPoly([add(a, mul(u, e)), sub(b, mul(u, e))], false);
          ctx.stroke();
        }
        CAD.pen = 0.7;
        ctx.strokeStyle = inkC(L.color);
        ctx.lineWidth = 2;
        pathPoly(f.slice(0, f.seg), false);
        ctx.stroke();
        pathPoly(f.slice(f.seg), false);
        ctx.stroke();
        CAD.pen = null;
      }
    ctx.restore();
    for (const w of walls) {
      CAD.ent = w;
      const i = computeType(typeOf(w)).info;
      if (i.maxH && w.h > i.maxH) {
        ctx.save();
        ctx.strokeStyle = '#ef5f5f';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        pathPoly(wallInfo(w).poly);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (phW && phW.fade) {
      ctx.save();
      ctx.fillStyle = C.canvas;
      ctx.globalAlpha = 0.62;
      for (const w of walls) {
        CAD.ent = w;
        pathPoly(wallInfo(w).poly);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const e of query(['door', 'window'], null, vis)) {
      CAD.ent = e;
      drawOpening(e, inkC(layerOf(e).color), opt(e));
    }
    CAD.ent = null;
    if (phW) for (const w of phW.own) drawEnt(w, inkC(layerOf(w).color), opt(w));
    for (const w of walls) {
      CAD.ent = w;
      const o = opt(w);
      if (o.sel || o.hover || (o.dim && w === gripEnt)) {
        ctx.save();
        ctx.strokeStyle = o.sel ? C.sel : layerOf(w).color;
        ctx.lineWidth = o.hover ? 2.4 : 1.6;
        if (o.sel) ctx.setLineDash([7, 4]);
        pathPoly(wallInfo(w).poly);
        ctx.stroke();
        ctx.restore();
      }
      if (o.sel && w.loc && w.loc !== 'c') {
        const n_ = wallInfo(w).n,
          off = w.ro || 0;
        ctx.save();
        ctx.strokeStyle = '#f0b44c';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([12, 4, 2, 4]);
        seg(add(w.a, mul(n_, off)), add(w.b, mul(n_, off)));
        ctx.restore();
      }
      if (o.sel && S.sel.size === 1 && !commandsState.cmd) drawFlipMark(w);
    }
  }
  for (const e of vis) {
    if (
      e.type === 'slab' ||
      e.type === 'wall' ||
      e.type === 'door' ||
      e.type === 'window' ||
      e.type === 'dev' ||
      e.type === 'wire' ||
      e.type === 'duct' ||
      (e.type === 'inst' && flatCat(e.layer)) ||
      isNetEnt(e)
    )
      continue;
    drawEnt(e, inkC(layerOf(e).color), opt(e));
  }
  if (NV.on && !o.plain) {
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = 'rgba(22,25,29,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  const NET_T = ['ufh', 'fix', 'reinf', 'pipe', 'duct', 'acl', 'rad', 'wire', 'dev', 'load'];
  // other network elements (ventilation units, shafts…): under the ducts and pipes, over the architecture
  for (const e of vis)
    if (!NET_T.includes(e.type) && e.type !== 'inst' && isNetEnt(e) && netShown(e))
      drawEnt(e, inkC(layerOf(e).color), opt(e));
  for (const t of NET_T)
    for (const e of vis) if (e.type === t && netShown(e)) drawEnt(e, inkC(layerOf(e).color), opt(e));
  if (!o.noLv)
    try {
      drawLvOverlay();
    } catch (err) {}
  CAD.world = false;
  CAD.pen = null;
  CAD.ent = null;
  return { wp, gripEnt };
}
/**
 * Where the flip arrows of a selected wall stand (Revit): beside the middle of its outer face (side А), on the outside.
 * @param {object} w the wall
 * @returns {{p:{x:number,y:number},n:{x:number,y:number}}} the world point and the outward normal there
 */
function flipMarkOf(w) {
  const wi = wallInfo(w);
  const d = w.th / 2 + 22 / view.k;
  if (wi.arc) {
    const L = wi.arc.L / 2;
    const p0 = arcPt(wi.arc, L, 0),
      p1 = arcPt(wi.arc, L, d);
    const v = sub(p1, p0),
      l = Math.hypot(v.x, v.y) || 1;
    return { p: p1, n: mul(v, 1 / l) };
  }
  return { p: add(mid(w.a, w.b), mul(wi.n, d)), n: wi.n };
}
/** The flip arrows of a selected wall: two arrowheads across the wall at its outer side (a click flips it, pointer.js). */
function drawFlipMark(w) {
  const { p, n } = flipMarkOf(w);
  const s = w2s(p),
    s2 = w2s(add(p, n));
  const ux = s2.x - s.x,
    uy = s2.y - s.y,
    ul = Math.hypot(ux, uy) || 1;
  const nx = ux / ul,
    ny = uy / ul;
  ctx.save();
  ctx.fillStyle = C.sel;
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 1;
  for (const k of [1, -1]) {
    const bx = s.x + nx * k * 3,
      by = s.y + ny * k * 3;
    ctx.beginPath();
    ctx.moveTo(bx + nx * k * 8, by + ny * k * 8);
    ctx.lineTo(bx - ny * 6, by + nx * 6);
    ctx.lineTo(bx + ny * 6, by - nx * 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
/**
 * The selected wall whose flip arrows are under the screen point (the only selected element, no command), or null.
 * @param {number} sx screen x
 * @param {number} sy screen y
 * @returns {object|null} the wall
 */
export function flipMarkHit(sx, sy) {
  if (S.sel.size !== 1 || commandsState.cmd) return null;
  const w = query('wall', e => S.sel.has(e.id))[0];
  if (!w || !w.a || !w.b) return null;
  const s = w2s(flipMarkOf(w).p);
  return Math.hypot(s.x - sx, s.y - sy) <= 12 ? w : null;
}
/** The highlight of the hovered element (drawn in the turned canvas together with the model). */
function drawHover(wp) {
  CAD.world = true;
  if (
    renderState.hoverEnt &&
    !wp &&
    visible(renderState.hoverEnt) &&
    netShown(renderState.hoverEnt) &&
    !S.sel.has(renderState.hoverEnt.id)
  ) {
    const cs = C.sel;
    C.sel = '#9cc6ff';
    ctx.save();
    ctx.shadowColor = 'rgba(110,170,255,.95)';
    ctx.shadowBlur = 14;
    try {
      drawEnt(renderState.hoverEnt, C.sel, { sel: true, hover: true, hl: true });
    } catch (err) {}
    ctx.restore();
    C.sel = cs;
  }
}
export function render() {
  if (!W || !H) return;
  // a non-finite or non-positive view (NaN from a broken element) would leave the plan empty: recover
  if (!Number.isFinite(view.x) || !Number.isFinite(view.y) || !(view.k > 0) || !Number.isFinite(view.k)) {
    console.warn('plan view reset', { ...view });
    view.x = 0;
    view.y = 0;
    view.k = 0.1;
    zoomExtents();
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = C.canvas;
  ctx.fillRect(0, 0, W, H);
  try {
    const sheet = renderHooks.sheet && renderHooks.sheet.on();
    if (!sheet && modes.grid) drawGrid();
    // the model is drawn in the turned canvas (the screen angle); handles, cursor and captions below stay upright
    const rg = sheet ? false : rotBegin();
    let wp;
    try {
      ({ wp } = sheet ? renderHooks.sheet.draw() : drawModel({ cull: true }));
      drawHover(wp);
    } finally {
      rotEnd(rg);
    }
    CAD.world = false;
    CAD.pen = null;
    if (sheet) renderHooks.sheet.ui();
    // on a sheet the marks (checks, wire nodes) are in model coordinates: only a plan window in model space has them
    if (!sheet || docView.ms) xRenderOverlay();
    if (!sheet && uiHooks.planOverlay) uiHooks.planOverlay();
    if (commandsState.cmd && commandsState.cmd.preview && !commandsState.cmd.selecting && cur.in) {
      const rp = sheet ? false : rotBegin();
      try {
        commandsState.cmd.preview(dynPt(cur.r.p));
      } finally {
        rotEnd(rp);
      }
    }
    for (const it of gripList()) {
      const s = w2s(it.g.p),
        hv = renderState.hoverGrip && renderState.hoverGrip.g === it.g;
      ctx.fillStyle = hv ? C.gripHover : C.gripCold;
      ctx.strokeStyle = '#0b0d10';
      ctx.lineWidth = 1;
      if (it.g.edge) {
        ctx.fillRect(Math.round(s.x) - 5, Math.round(s.y) - 2, 11, 5);
        ctx.strokeRect(Math.round(s.x) - 5.5, Math.round(s.y) - 2.5, 11, 5);
        continue;
      }
      ctx.fillRect(Math.round(s.x) - 4, Math.round(s.y) - 4, 9, 9);
      ctx.strokeRect(Math.round(s.x) - 4.5, Math.round(s.y) - 4.5, 10, 10);
    }
    // a hint at a hovered vertex: what can be done with it
    const hgv = !commandsState.cmd && renderState.hoverGrip && gripVertex(renderState.hoverGrip),
      hge = !commandsState.cmd && !hgv && renderState.hoverGrip && gripEdge(renderState.hoverGrip);
    if (hgv || hge) {
      const s = w2s(renderState.hoverGrip.g.p);
      const t = hgv
        ? 'тяните — переместить · Del / Ctrl+щелчок — удалить вершину · ПКМ — меню'
        : XT[hge.e.type] && XT[hge.e.type].arcEdges && XT[hge.e.type].arcEdges(hge.e)
          ? 'тяните — переместить отрезок · Ctrl+щелчок — добавить вершину · ПКМ — меню: дуга / отрезок'
          : 'тяните — переместить отрезок (привязка по середине) · Ctrl+щелчок — добавить вершину · ПКМ — меню';
      ctx.save();
      ctx.font = '11px ' + TFONT;
      const w = ctx.measureText(t).width + 12;
      ctx.fillStyle = 'rgba(20,23,28,.86)';
      ctx.fillRect(Math.round(s.x) + 10, Math.round(s.y) + 10, w, 20);
      ctx.fillStyle = '#e9edf2';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, Math.round(s.x) + 16, Math.round(s.y) + 20);
      ctx.restore();
    }
    if (commandsState.cmd && commandsState.cmd.grip) {
      const s = w2s(commandsState.cmd.base());
      ctx.fillStyle = C.gripHot;
      ctx.fillRect(Math.round(s.x) - 4, Math.round(s.y) - 4, 9, 9);
    }
    ctx.save();
    ctx.strokeStyle = C.snap;
    ctx.lineWidth = 1.3;
    for (const t of snappingState.tracked) {
      const s = w2s(t.p);
      ctx.beginPath();
      ctx.moveTo(s.x - 5, s.y);
      ctx.lineTo(s.x + 5, s.y);
      ctx.moveTo(s.x, s.y - 5);
      ctx.lineTo(s.x, s.y + 5);
      ctx.stroke();
    }
    if (snappingState.parDir && wp) {
      const m = w2s(mid(snappingState.parDir.a, snappingState.parDir.b));
      glyph('par', m.x, m.y, 6);
    }
    if (commandsState.tmp && commandsState.tmp.k === 'from' && commandsState.tmp.base) {
      const s = w2s(commandsState.tmp.base);
      ctx.strokeStyle = C.track;
      glyph('ins', s.x, s.y, 5);
    }
    if (commandsState.tmp && commandsState.tmp.k === 'm2p' && commandsState.tmp.pts.length) {
      const s = w2s(commandsState.tmp.pts[0]);
      ctx.strokeStyle = C.track;
      glyph('end', s.x, s.y, 4);
    }
    ctx.restore();
    const r = cur.r,
      lines = [];
    if (cur.in && wp) {
      const base = getBase();
      ctx.save();
      ctx.strokeStyle = C.track;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      if (r.track) {
        for (const c of r.track.lines) infLine(c.l.o, c.l.d, c.l.ray);
        if (r.track.x) lines.push('Пересечение линий отслеживания');
        else {
          const A = r.track.lines[0],
            deg = fmt(nAng(ang(A.l.d) + viewAng()) / D2R);
          lines.push(
            A.l.kind === 'polar'
              ? `Полярная: ${fmt(A.s)} < ${deg}°`
              : A.l.kind === 'ext'
                ? `Продолжение: ${fmt(A.s)}`
                : `Отслеживание: ${fmt(Math.abs(A.s))} < ${deg}°`
          );
        }
      }
      if (r.par && base) {
        infLine(base, snappingState.parDir.dir, false);
        lines.push(`Параллельно: ${fmt(r.par.d)}`);
      }
      ctx.restore();
      if (r.snap) {
        const p = w2s(r.snap.p);
        ctx.save();
        ctx.strokeStyle = C.snap;
        ctx.lineWidth = 2;
        glyph(r.snap.k, p.x, p.y, 7);
        ctx.restore();
        lines.unshift(OSN[r.snap.k] + (r.snap.m3 ? ' · 3D' : ''));
      }
      if (base && !dynOn() && !(r.track && r.track.lines[0].l.kind === 'polar')) {
        const d = dist(base, r.p);
        if (d > 0) lines.push(`Длина ${fmt(d)}  ∠ ${fmt(nAng(ang(sub(r.p, base)) + viewAng()) / D2R)}°`);
      }
    }
    if (cur.in && cin.value) lines.push('› ' + cin.value);
    if (pickingState.box) {
      const s = pickingState.box.s,
        e = pickingState.box.e,
        win = e.x > s.x;
      ctx.save();
      ctx.fillStyle = win ? C.winF : C.crF;
      ctx.strokeStyle = win ? C.winS : C.crS;
      ctx.lineWidth = 1;
      if (!win) ctx.setLineDash([5, 4]);
      const x = Math.min(s.x, e.x),
        y = Math.min(s.y, e.y),
        w = Math.abs(e.x - s.x),
        h = Math.abs(e.y - s.y);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
      ctx.restore();
    }
    if (cur.in && !(commandsState.cmd && commandsState.cmd.pan)) {
      const p = wp ? w2s(r.p) : P(cur.sx, cur.sy),
        x = Math.round(p.x) + 0.5,
        y = Math.round(p.y) + 0.5,
        A = Math.max(12, (typeof themeState.UI !== 'undefined' ? themeState.UI.cross : 60) * (wp ? 1 : 0.77));
      ctx.save();
      ctx.strokeStyle = C.cross;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (wp) {
        ctx.moveTo(x - A, y);
        ctx.lineTo(x + A, y);
        ctx.moveTo(x, y - A);
        ctx.lineTo(x, y + A);
      } else {
        ctx.moveTo(x - A, y);
        ctx.lineTo(x - 5, y);
        ctx.moveTo(x + 5, y);
        ctx.lineTo(x + A, y);
        ctx.moveTo(x, y - A);
        ctx.lineTo(x, y - 5);
        ctx.moveTo(x, y + 5);
        ctx.lineTo(x, y + A);
        ctx.rect(x - 5, y - 5, 10, 10);
      }
      ctx.stroke();
      if (renderState.touchFinger) {
        const f = renderState.touchFinger;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(f.x, f.y, 18, 0, Math.PI * 2);
        ctx.globalAlpha = 0.5;
        ctx.stroke();
      }
      ctx.restore();
      tip(lines, p.x, p.y);
    }
    drawDyn();
    drawUCS();
  } catch (err) {
    reportRenderError(err);
    ctx.restore && ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
}
export function loop() {
  if (needs) {
    needs = false;
    render();
  }
  requestAnimationFrame(loop);
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initRender() {
  installCadShim(ctx);
}
/** CAD display (pens, narrow slanted font, no translucent fills) on a 2D context; also used for off-screen sheets. */
export function installCadShim(c) {
  try {
    const P2 = Object.getPrototypeOf(c);
    const d = n => {
      let p = P2;
      while (p) {
        const x = Object.getOwnPropertyDescriptor(p, n);
        if (x) return x;
        p = Object.getPrototypeOf(p);
      }
      return null;
    };
    const LW = d('lineWidth'),
      CAP = d('lineCap'),
      JOIN = d('lineJoin'),
      SB = d('shadowBlur'),
      FONT = d('font'),
      FS = d('fillStyle');
    if (!LW || !LW.set) return;
    const fillText = P2.fillText,
      fill = P2.fill,
      strokeText = P2.strokeText;
    const live = () => CAD.world && !CAD.ui && cadOn() && !cadKeep.on;
    Object.defineProperty(c, 'lineWidth', {
      configurable: true,
      get() {
        return LW.get.call(this);
      },
      set(v) {
        if (live()) {
          const pen = CAD.pen;
          if (v < 1) v = 1;
          else if (pen != null) {
            const b = lwPx(pen);
            v = v >= 2.3 ? b + 1 : b;
          } else v = v >= 2.3 ? (lwtOn() ? 2 : 1.5) : 1;
        }
        LW.set.call(this, v);
      }
    });
    if (CAP)
      Object.defineProperty(c, 'lineCap', {
        configurable: true,
        get() {
          return CAP.get.call(this);
        },
        set(v) {
          CAP.set.call(this, live() ? 'butt' : v);
        }
      });
    if (JOIN)
      Object.defineProperty(c, 'lineJoin', {
        configurable: true,
        get() {
          return JOIN.get.call(this);
        },
        set(v) {
          JOIN.set.call(this, live() ? 'miter' : v);
        }
      });
    if (SB)
      Object.defineProperty(c, 'shadowBlur', {
        configurable: true,
        get() {
          return SB.get.call(this);
        },
        set(v) {
          SB.set.call(this, live() ? 0 : v);
        }
      });
    if (FONT)
      Object.defineProperty(c, 'font', {
        configurable: true,
        get() {
          return FONT.get.call(this);
        },
        set(v) {
          if (live() && typeof v === 'string') {
            const m = v.match(/^(.*?)(\d+(?:\.\d+)?px)\s+(.+)$/);
            if (m) v = `${m[1].replace(/\b(500|600|700|800|bold)\b/g, '400')}${m[2]} ${CAD_FONT}`;
          }
          FONT.set.call(this, v);
        }
      });
    c.fillText = function (t, x, y, mw) {
      if (!live()) return mw == null ? fillText.call(this, t, x, y) : fillText.call(this, t, x, y, mw);
      this.save();
      this.translate(x, y);
      this.transform(1, 0, -CAD_SLANT, 1, 0, 0);
      mw == null ? fillText.call(this, t, 0, 0) : fillText.call(this, t, 0, 0, mw);
      this.restore();
    };
    c.strokeText = function (t, x, y, mw) {
      if (!live()) return mw == null ? strokeText.call(this, t, x, y) : strokeText.call(this, t, x, y, mw);
      this.save();
      this.translate(x, y);
      this.transform(1, 0, -CAD_SLANT, 1, 0, 0);
      mw == null ? strokeText.call(this, t, 0, 0) : strokeText.call(this, t, 0, 0, mw);
      this.restore();
    };
    // tinted translucent fills (web look) are dropped; solid fills, hatches and masks stay
    c.fill = function (...a) {
      if (live()) {
        const f = FS.get.call(this);
        if (typeof f === 'string') {
          const m = f.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
          const al = (m ? +m[1] : 1) * this.globalAlpha;
          if (al < 0.3) return;
        }
      }
      return fill.apply(this, a);
    };
  } catch (err) {
    console.warn('CAD display shim', err);
  }
}

/** Plan detail of rounded outer corners: GKL segment strips (framed) or the sawn corner with mortar (solid walls). */
function drawCornerDetail(w) {
  const kn = isKnauf(w);
  const ct = computeType(typeOf(w));
  ctx.save();
  ctx.lineWidth = 0.8;
  for (const A of cornerArcs(w, joinsAll().get(w.id))) {
    if (!A.own) continue;
    if (kn) {
      const ch = stripChords(A, A.R - 1);
      const ci = stripChords(A, A.R - 13.5, ch.length - 1);
      ctx.strokeStyle = 'rgba(214,220,228,.8)';
      for (let i = 0; i < ch.length; i++) {
        pathPoly([ch[i], ci[i]], false);
        ctx.stroke();
      }
      pathPoly(ch, false);
      ctx.stroke();
    } else if (!A.seg) {
      let fin = 0;
      for (const l of Math.sign(dot(A.no, wallInfo(w).n)) > 0 ? ct.layers : ct.layers.slice().reverse()) {
        if (l.cls !== 'plas') break;
        fin += l.th;
      }
      const mf = mortarFill(A, A.R - fin);
      pathPoly(mf.poly);
      ctx.fillStyle = 'rgba(185,178,166,.45)';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(214,220,228,.85)';
      pathPoly([mf.arc[0], mf.M, mf.arc[mf.arc.length - 1]], false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

let renderErrT = 0;
/** A failure while drawing the plan is reported once in a while instead of silently leaving the plan half-empty. */
function reportRenderError(err) {
  console.error('plan render', err);
  const t = Date.now();
  if (t - renderErrT > 10000) {
    renderErrT = t;
    try {
      log(
        'Ошибка отрисовки плана: ' +
          (err && err.message ? err.message : err) +
          ' — сообщите разработчику (подробности в консоли)',
        true
      );
    } catch (_) {}
  }
}

afterChange(() => dirty(), 10);
