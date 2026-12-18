/**
 * blocks/drafting/dynamic-input
 *
 * Dynamic input (length/angle next to the cursor) and edge grips of polylines/rectangles/slabs.
 */
import { uiHooks } from '../../core/document.js';
import { D2R, ctx } from '../../core/env.js';
import { P, add, ang, dist, dot, fmt, len, mid, mul, nAng, nrm, sub } from '../../core/geom.js';
import { themeState } from '../../ui/theme.js';
import { commandsState, getBase, wantsPoint } from '../commands/index.js';
import { cur, viewAng, w2s } from '../view2d/index.js';
import { arcMid, bulgeArc } from './polyline.js';

/* AutoCAD-style drafting: dynamic input (length / angle on the rubber band),
   new draw tools (polygon, ellipse, spline, xline, ray, point, hatch, revcloud, divide, measure),
   modify tools (mirror, scale, stretch, lengthen, match properties),
   dimensions (aligned, angular, radius, diameter, continue, baseline), inquiry (distance, area, id),
   edge grips on polylines / rectangles / polygons / slabs */
export const DYN = { len: null };
export const dynOn = () => typeof themeState.UI === 'undefined' || themeState.UI.dyn !== false;
const KMOD = { ctrl: false, shift: false };
// the point the command receives: a locked length (Tab) is applied along the cursor direction
export function dynPt(p) {
  const b = getBase();
  if (DYN.len != null && b) {
    const d = sub(p, b);
    const L = len(d);
    return add(b, mul(L > 1e-9 ? mul(d, 1 / L) : P(1, 0), DYN.len));
  }
  return p;
}
function dynBox(x, y, txt, on, lock) {
  ctx.save();
  ctx.font = `12px "IBM Plex Mono", monospace`;
  const w = ctx.measureText(txt).width + (lock ? 22 : 12),
    h = 19;
  ctx.fillStyle = on ? 'rgba(30,64,120,0.95)' : 'rgba(32,38,46,0.94)';
  ctx.strokeStyle = on ? '#8db6ff' : '#5c6672';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(Math.round(x - w / 2) + 0.5, Math.round(y - h / 2) + 0.5, Math.round(w), h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#eef2f7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, Math.round(x - w / 2) + 6, y + 0.5);
  if (lock) {
    const lx = Math.round(x + w / 2) - 12,
      ly = y;
    ctx.strokeStyle = '#f0b45e';
    ctx.strokeRect(lx - 3.5, ly - 1.5, 7, 5);
    ctx.beginPath();
    ctx.arc(lx, ly - 1.5, 2.4, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}
// AutoCAD-like dynamic input drawn at the cursor: aligned dimension + angle arc, or X/Y before the first point
export function drawDyn() {
  if (!dynOn() || !cur.in || !wantsPoint() || (commandsState.cmd && commandsState.cmd.noDyn)) return;
  const b = getBase(),
    p = dynPt(cur.r.p),
    s = w2s(p);
  ctx.save();
  ctx.lineWidth = 1;
  if (!b) {
    dynBox(s.x + 70, s.y + 34, `X ${fmt(p.x)}`, false);
    dynBox(s.x + 70, s.y + 56, `Y ${fmt(p.y)}`, false);
    ctx.restore();
    return;
  }
  const sb = w2s(b),
    v = sub(p, b),
    L = len(v);
  if (L < 1e-6) {
    ctx.restore();
    return;
  }
  const dx = s.x - sb.x,
    dy = s.y - sb.y,
    Ls = Math.hypot(dx, dy);
  if (Ls < 12) {
    ctx.restore();
    return;
  }
  const ux = dx / Ls,
    uy = dy / Ls;
  let nx = -uy,
    ny = ux;
  if (ny > 0 || (Math.abs(ny) < 1e-6 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const off = 26;
  const a1 = { x: sb.x + nx * off, y: sb.y + ny * off },
    a2 = { x: s.x + nx * off, y: s.y + ny * off };
  ctx.strokeStyle = 'rgba(200,210,224,0.75)';
  ctx.beginPath();
  ctx.moveTo(sb.x + nx * 4, sb.y + ny * 4);
  ctx.lineTo(sb.x + nx * (off + 4), sb.y + ny * (off + 4));
  ctx.moveTo(s.x + nx * 4, s.y + ny * 4);
  ctx.lineTo(s.x + nx * (off + 4), s.y + ny * (off + 4));
  ctx.moveTo(a1.x, a1.y);
  ctx.lineTo(a2.x, a2.y);
  ctx.stroke();
  for (const q of [a1, a2]) {
    ctx.beginPath();
    ctx.moveTo(q.x - 3, q.y + 3);
    ctx.lineTo(q.x + 3, q.y - 3);
    ctx.stroke();
  }
  dynBox((a1.x + a2.x) / 2, (a1.y + a2.y) / 2, fmt(L), !DYN.len, DYN.len != null);
  const A = nAng(ang(v) + viewAng()),
    R = Math.min(48, Ls * 0.6);
  ctx.strokeStyle = 'rgba(200,210,224,0.6)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(sb.x, sb.y);
  ctx.lineTo(sb.x + R + 14, sb.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(sb.x, sb.y, R, 0, -A, true);
  ctx.stroke();
  const am = -A / 2;
  dynBox(sb.x + Math.cos(am) * (R + 30), sb.y + Math.sin(am) * (R + 30), `${fmt(A / D2R)}°`, DYN.len != null, false);
  ctx.restore();
}

/* ---------------- edge grips: drag a whole side of a polyline / rectangle / polygon / slab ---------------- */
/**
 * Grips at the middles of the segments of an outline (of an arc segment — at the middle of the arc): a drag moves the
 * whole side along its normal (Ctrl — freely). The outline is closed for a slab or with `e.closed`.
 * @param {{pts:{x:number,y:number}[], b?:number[], closed?:boolean, type?:string}} e element (or its stand-in with `closed`)
 * @param {function(function):function} set wrapper of a grip change (see the hook `grips`)
 * @returns {{p:{x:number,y:number}, edge:boolean, seg:number, apply:function}[]}
 */
export function edgeGrips(e, set) {
  const pts = e.pts,
    n = pts.length,
    closed = e.type === 'slab' || e.closed;
  const m = closed && n > 2 ? n : n - 1;
  const out = [];
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % n,
      a = pts[i],
      b = pts[j];
    if (dist(a, b) < 1e-6) continue;
    const bu = (e.b && e.b[i]) || 0;
    const M = Math.abs(bu) > 1e-9 ? arcMid(bulgeArc(a, b, bu)) : mid(a, b);
    out.push({
      p: M,
      edge: true,
      seg: i,
      apply: set((nn, p, o) => {
        const A = o.pts[i],
          B = o.pts[j];
        const u = nrm(sub(B, A)),
          nr = P(-u.y, u.x);
        const d = sub(p, M);
        const dd = KMOD.ctrl ? d : mul(nr, dot(d, nr));
        nn.pts[i] = add(A, dd);
        nn.pts[j] = add(B, dd);
      })
    });
  }
  return out;
}

/** The edge grips for the types of the blocks below that keep an outline in their own data (a slab opening of a free shape): `uiHooks.edgeGrips(e, set)`. */
uiHooks.edgeGrips = edgeGrips;

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initDynamicInput() {
  try {
    const km = e => {
      KMOD.ctrl = !!(e.ctrlKey || e.metaKey);
      KMOD.shift = !!e.shiftKey;
    };
    window.addEventListener('keydown', km, true);
    window.addEventListener('keyup', km, true);
    window.addEventListener('pointermove', km, true);
    window.addEventListener('pointerdown', km, true);
  } catch (err) {}
}
