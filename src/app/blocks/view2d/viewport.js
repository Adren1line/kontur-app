import { dirty } from './render.js';
import { S, docView, uiHooks, view, visible } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { ctx, cv } from '../../core/env.js';
import { P, clamp } from '../../core/geom.js';
import { afterRestore, restoreState } from '../../core/history.js';
import { vrotSet } from '../../core/model-api.js';

/**
 * view2d/viewport.js
 *
 * Plan viewport: world ↔ screen, zoom, resize.
 */








/* view 2D */
export let W = 0,
  H = 0,
  DPR = 1;
/**
 * Screen rotation state: ctx — the rotation is already in the canvas transform (rotBegin), so w2s / s2w work in the
 * unrotated screen; off — off-screen rendering (sheets, exports), where the screen angle does not apply; win — the
 * angle of a sheet viewport (window) that is drawn or active: it replaces the screen angle (null — none).
 */
const rotState = { ctx: false, off: false, win: null };
/**
 * Temporarily replaces the logical canvas size (off-screen rendering of sheets and exports, which are not rotated);
 * returns the previous values, the last one is the previous «rotation off» flag: swapWH(...old) restores.
 */
export function swapWH(w, h, dpr, off = true) {
  const o = [W, H, DPR, rotState.off];
  W = w;
  H = h;
  DPR = dpr;
  rotState.off = off;
  return o;
}
/** Sets the angle (rad) of a sheet viewport that replaces the screen angle (null — none); returns the previous one. */
export function winAngSet(a) {
  const o = rotState.win;
  rotState.win = a == null ? null : a;
  return o;
}
/** The screen angle in effect (rad): the model turned counter-clockwise on the screen (a sheet window: its own angle); 0 on sheets and off-screen. */
export function viewAng() {
  if (rotState.win != null) return rotState.win;
  const a = view.a;
  return !a || rotState.off || docView.vp != null ? 0 : a;
}
let rotCacheA = NaN,
  rotCacheC = 1,
  rotCacheS = 0;
/** [cos, sin] of the angle a (cached: w2s is called for every point). */
function rotCS(a) {
  if (a !== rotCacheA) {
    rotCacheA = a;
    rotCacheC = Math.cos(a);
    rotCacheS = Math.sin(a);
  }
  return [rotCacheC, rotCacheS];
}
/** World point → screen px (rotated by the screen angle unless the rotation is in the canvas transform). */
export function w2s(p) {
  const dx = (p.x - view.x) * view.k,
    dy = (p.y - view.y) * view.k,
    a = rotState.ctx ? 0 : viewAng();
  if (!a) return P(dx + W / 2, H / 2 - dy);
  const [c, s] = rotCS(a);
  return P(W / 2 + dx * c - dy * s, H / 2 - (dx * s + dy * c));
}
/** Screen px → world point (inverse of w2s). */
export function s2w(x, y) {
  const u = (x - W / 2) / view.k,
    v = (H / 2 - y) / view.k,
    a = rotState.ctx ? 0 : viewAng();
  if (!a) return P(u + view.x, v + view.y);
  const [c, s] = rotCS(a);
  return P(u * c + v * s + view.x, -u * s + v * c + view.y);
}
/** A world vector or point seen in the axes of the screen (y up): rotated by the screen angle about the origin. */
export function toFrame(p) {
  const a = viewAng();
  if (!a) return P(p.x, p.y);
  const [c, s] = rotCS(a);
  return P(p.x * c - p.y * s, p.x * s + p.y * c);
}
/** Inverse of toFrame: a vector given along the screen axes → world. */
export function fromFrame(p) {
  const a = viewAng();
  if (!a) return P(p.x, p.y);
  const [c, s] = rotCS(a);
  return P(p.x * c + p.y * s, -p.x * s + p.y * c);
}
/** Unit screen-px direction (y down) of a world direction (the rotation in the canvas transform counts as applied). */
export function dirToScr(d) {
  const a = rotState.ctx ? 0 : viewAng();
  let x = d.x,
    y = d.y;
  if (a) {
    const [c, s] = rotCS(a);
    x = d.x * c - d.y * s;
    y = d.x * s + d.y * c;
  }
  const L = Math.hypot(x, y) || 1;
  return P(x / L, -y / L);
}
/** Turns the canvas by the screen angle about the screen centre (model drawing); true when it did (pass to rotEnd). */
export function rotBegin() {
  const a = viewAng();
  if (!a || rotState.ctx) return false;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-a);
  ctx.translate(-W / 2, -H / 2);
  rotState.ctx = true;
  return true;
}
/** Ends the rotated drawing started by rotBegin. */
export function rotEnd(on) {
  if (!on) return;
  rotState.ctx = false;
  ctx.restore();
}
/** Moves the plan with the pointer: the view as it was at (vx, vy), the pointer shifted by (dsx, dsy) px. */
export function panFrom(vx, vy, dsx, dsy) {
  const d = scrVecToWorld(dsx, dsy);
  view.x = vx - d.x;
  view.y = vy - d.y;
  if (uiHooks.vpView) uiHooks.vpView();
}
/** Moves the plan by a shift of (dsx, dsy) px along the screen. */
export function panBy(dsx, dsy) {
  const d = scrVecToWorld(dsx, dsy);
  view.x -= d.x;
  view.y -= d.y;
  if (uiHooks.vpView) uiHooks.vpView();
}
/** World vector of a screen shift (dx, dy px, y down). */
function scrVecToWorld(dx, dy) {
  const a = viewAng(),
    u = dx / view.k,
    v = -dy / view.k;
  if (!a) return P(u, v);
  const [c, s] = rotCS(a);
  return P(u * c + v * s, -u * s + v * c);
}
let rotLv = null;
/** Id of the level whose plan is open. */
function rotLevelId() {
  const l = S.x && S.x.lv;
  return l && l.cur != null ? l.cur : 1;
}
/** Sets the screen angle (rad) of the open plan and stores it with the level (a view state: no undo step). */
export function viewRotSet(a) {
  view.a = a || 0;
  rotLv = rotLevelId();
  if (S.x) vrotSet(rotLv, view.a);
  dirty();
}
/** Takes the screen angle of the open level from the document (level switch, project open); 0 when none is stored. */
export function viewRotSync() {
  rotLv = rotLevelId();
  view.a = (S.x && S.x.vrot && S.x.vrot[rotLv]) || 0;
  dirty();
}
// undo / redo replace S.x: the live angle is a view and is kept, written back; another level or a project opened is read
afterRestore(() => {
  if (restoreState.keepView && rotLv !== null && rotLv === rotLevelId()) {
    if (S.x && ((S.x.vrot && S.x.vrot[rotLv]) || 0) !== (view.a || 0)) vrotSet(rotLv, view.a || 0);
  } else viewRotSync();
});
export function resize() {
  const r = cv.getBoundingClientRect();
  W = r.width;
  H = r.height;
  DPR = window.devicePixelRatio || 1;
  cv.width = Math.max(1, Math.round(W * DPR));
  cv.height = Math.max(1, Math.round(H * DPR));
  dirty();
}
/** Finite points of the elements (a broken element — empty body, NaN coordinates — must not break the view). */
function finitePts(ents) {
  const pts = [];
  for (const e of ents) {
    let ps = [];
    try {
      ps = samplePts(e) || [];
    } catch (err) {
      console.warn('samplePts', e.type, e.id, err);
    }
    for (const p of ps) if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) pts.push(p);
  }
  return pts;
}
/**
 * Centres and scales the plan on the points: the box of the points with a margin, inside the area that the panels
 * floating over the field (uiHooks.fitInsets, ui/layout.js) leave free; minSpan (mm) keeps a tiny object from being
 * enlarged to the whole screen.
 */
function fitPts(pts, minSpan = 1) {
  // the box is taken in the axes of the (turned) screen
  if (viewAng()) pts = pts.map(toFrame);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const ins = (uiHooks.fitInsets && uiHooks.fitInsets()) || {};
  const iT = ins.top || 0,
    iB = ins.bottom || 0,
    iL = ins.left || 0,
    iR = ins.right || 0;
  view.k = Math.max(
    1e-4,
    Math.min((W - 80 - iL - iR) / Math.max(x1 - x0, minSpan), (H - 80 - iT - iB) / Math.max(y1 - y0, minSpan))
  );
  const c = fromFrame(P((x0 + x1) / 2 - (iL - iR) / 2 / view.k, (y0 + y1) / 2 + (iT - iB) / 2 / view.k));
  view.x = c.x;
  view.y = c.y;
  dirty();
}
/** Fits the plan to all visible elements of the level (empty plan: the origin at a default scale). */
export function zoomExtents() {
  if (uiHooks.vpFit && uiHooks.vpFit(null)) return;
  const pts = finitePts(S.ents.filter(visible));
  if (!pts.length || !W) {
    view.x = 0;
    view.y = 0;
    view.k = 0.1;
    dirty();
    return;
  }
  fitPts(pts);
}
/** Fits the plan to the given elements (a selection, a group) with a margin; false when they have no points. */
export function zoomToEnts(ents) {
  const pts = finitePts(ents);
  if (!pts.length || !W) return false;
  if (uiHooks.vpFit && uiHooks.vpFit(pts)) return true;
  fitPts(pts, 1000);
  return true;
}
export function zoomAt(sx, sy, f) {
  const b = s2w(sx, sy);
  view.k = clamp(view.k * f, 1e-4, 200);
  const a = s2w(sx, sy);
  view.x += b.x - a.x;
  view.y += b.y - a.y;
  if (uiHooks.vpView) uiHooks.vpView();
  dirty();
}
export function gridStep() {
  return Math.max(Math.pow(10, Math.ceil(Math.log10(8 / view.k))), 0.1);
}

