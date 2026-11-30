import { SCALES } from '../drafting/text.js';
import { log } from '../uikit/messages.js';
import { dirty } from '../view2d/render.js';
import { panFrom, winAngSet } from '../view2d/viewport.js';
import { polyBox, shCur, turnP, vpAng, vpN, vpPC, vpPoly } from './sheet-model.js';
import { SHT, camFor, camGeo, imgOf, imgWin } from './sheet-render.js';
import { v3 } from './soft3d.js';
import { uiHooks, view } from '../../core/document.js';
import { afterRestore, changed, pushUndo } from '../../core/history.js';

/**
 * blocks/views/sheet-win
 *
 * Windows of sheet viewports «as in AutoCAD»: the content of a viewport (a plan, a camera view, an inserted drawing) has
 * a centre, a scale and an angle that are stored with the viewport (plan: src.cx / src.cy / scale / rot; camera: src.tgt
 * / scale or src.dist / src.dir / rot; drawing: vw {z, cx, cy} / rot). The window is entered by a double click: the wheel
 * zooms about the cursor, the middle button pans, a camera is orbited by the left button; the paper stays where it was.
 * The same mapping serves the frame edits (the content does not move on the paper), the lock of a view and a window of
 * a complex shape (contour: it.poly). The whole stay in a window is one undo step; the data is written when it ends.
 */









/** Standard scales of a window (1:N) in the list of the view panel. */
export const VP_SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 200, 500];
const N_MIN = 0.2,
  N_MAX = 5000;
/** Session of the active window: snap — the undo step is taken, dirty — the data changed, base — the camera base. */
const WIN = { snap: false, dirty: false, base: null, hintT: 0 };
/** Rounds to 0.01. */
const r2 = v => Math.round(v * 100) / 100;
/** Rounds to 0.001. */
const r3 = v => Math.round(v * 1000) / 1000;
/** Rounds to 1e-6. */
const r6 = v => Math.round(v * 1e6) / 1e6;

/** The viewport whose window is active (entered by a double click), or null. */
export function winCur() {
  const sh = SHT.on && SHT.win != null ? shCur() : null;
  return (sh && sh.items.find(i => i.id === SHT.win)) || null;
}
/** Kind of the window of a viewport: 'plan', 'cam' (camera view), 'img' (inserted drawing), null — not a view. */
export function winKind(it) {
  if (!it) return null;
  if (it.t === 'img') return 'img';
  if (it.t === 'vp') return it.src.k === 'cam' ? 'cam' : it.src.k === 'plan' ? 'plan' : null;
  return null;
}
/** The camera base of the active window (null for a plan or a drawing). */
export const winBase = () => WIN.base;
/** Says that the content of a locked view cannot be changed (not more often than once in two seconds). */
function lockHint() {
  const t = Date.now();
  if (t - WIN.hintT < 2000) return;
  WIN.hintT = t;
  log('Вид закреплён замком: сдвиг, масштаб и поворот содержимого отключены (ручки рамки работают)', true);
}

/** Links that sheet-ui sets (the module of the sheet UI imports this one): levelBox(lv) — the box of the building elements of a level. */
export const winLink = { levelBox: null };

/* ---------- content of a window: centre, scale, angle ---------- */
/** Focal length (paper mm) of a perspective camera viewport. */
const camFl = it => it.h / 2 / Math.tan(((+it.src.fov || 45) * Math.PI) / 360);
/** Scale of a camera viewport: 1:N for the ortho camera, model mm per paper mm at the target for the perspective one. */
const camN = it => (it.src.persp ? (+it.src.dist || 8000) / camFl(it) : vpN(it));
/** The camera base of a camera viewport (fitted when it is not yet): target and the screen axes, to shift by (x, y). */
function camBase(it) {
  const cam = camFor(it, camGeo(it));
  return { tgt: cam.tgt.slice(), r: cam.r.slice(), u: cam.u.slice() };
}
/**
 * Where the content of the viewport is: { cm — the content point at the window centre (plan: model mm; camera: the shift
 * in the screen plane from the base target; drawing: mm of the drawing, y up), N — content mm per paper mm, a — angle }.
 * base — the camera base when it is known (a camera moves relative to it). null: the content is not available (a drawing
 * whose source is lost).
 */
export function winInfo(it, base) {
  const a = vpAng(it);
  if (it.t === 'img') {
    const c = imgOf(it);
    if (!c) return null;
    const w = imgWin(it, c);
    return { cm: { x: w.cx, y: -w.cy }, N: 1 / w.z, a };
  }
  if (it.src.k === 'cam') {
    // the shift of the target from the base along the screen axes of the camera
    const t = it.src.tgt;
    const d = base && t ? v3.sub(t, base.tgt) : null;
    return { cm: d ? { x: v3.dot(d, base.r), y: v3.dot(d, base.u) } : { x: 0, y: 0 }, N: camN(it), a, base };
  }
  return { cm: { x: +it.src.cx || 0, y: +it.src.cy || 0 }, N: vpN(it), a };
}
/** Writes the centre cm and the scale N of the content into the viewport (info.base — the camera base). */
function winApply(it, cm, N, base) {
  N = Math.min(N_MAX, Math.max(N_MIN, N));
  if (it.t === 'img') {
    it.vw = { z: r6(1 / N), cx: r3(cm.x), cy: r3(-cm.y) };
    return;
  }
  if (it.src.k === 'cam') {
    const b = base || camBase(it),
      s = it.src;
    s.tgt = [0, 1, 2].map(i => Math.round((b.tgt[i] + b.r[i] * cm.x + b.u[i] * cm.y) * 10) / 10);
    s.fit = false;
    if (s.persp) s.dist = Math.round(N * camFl(it));
    else it.scale = r3(N);
    return;
  }
  it.src.cx = r2(cm.x);
  it.src.cy = r2(cm.y);
  it.scale = r3(N);
}
/** The model (content) view {x, y, k} that shows the window on the paper view pv: the content point under the view centre. */
function winView(it, pv, info = winInfo(it)) {
  const c = vpPC(it),
    d = turnP(-info.a, { x: pv.x - c.x, y: pv.y - c.y });
  return { x: info.cm.x + d.x * info.N, y: info.cm.y + d.y * info.N, k: pv.k / info.N };
}
/** The paper view that shows the content view mv through the window (the inverse of winView). */
export function winPaper(it, mv, info = winInfo(it)) {
  const c = vpPC(it),
    d = turnP(info.a, { x: (mv.x - info.cm.x) / info.N, y: (mv.y - info.cm.y) / info.N });
  return { x: c.x + d.x, y: c.y + d.y, k: mv.k * info.N };
}

/* ---------- the stay in a window ---------- */
/** Takes the one undo step of the stay (before the first change) and marks the data as changed. */
function winTouch() {
  if (!WIN.snap) {
    pushUndo();
    WIN.snap = true;
  }
  WIN.dirty = true;
}
/** Puts the content view of the active window right for the fixed paper view (after a change of the window data). */
function winSyncView(it) {
  const info = winInfo(it, WIN.base);
  if (info) Object.assign(view, winView(it, SHT.pv, info));
}
/** Opens the window of a viewport: the paper view stays as in SHT.pv, `view` becomes the content view. */
export function winOpen(it) {
  WIN.snap = false;
  WIN.dirty = false;
  WIN.base = winKind(it) === 'cam' ? camBase(it) : null;
  SHT.win = it.id;
  winAngSet(vpAng(it));
  winSyncView(it);
}
/** Closes the active window; returns the paper view to go back to (the paper is where it was). */
export function winClose() {
  const it = winCur(),
    info = it && winInfo(it, WIN.base);
  const pv = info ? winPaper(it, view, info) : null;
  winAngSet(null);
  SHT.win = null;
  WIN.base = null;
  WIN.snap = false;
  return pv;
}
/** Commits the changes of the window that was closed: one change of the document (one undo step was taken before). */
export function winCommit() {
  if (!WIN.dirty) return;
  WIN.dirty = false;
  changed();
}
// undo / redo replace the document: the next change of the window needs a new undo step
afterRestore(() => {
  WIN.snap = false;
  WIN.dirty = false;
});
/**
 * The view was zoomed or panned by the wheel, the middle button or a gesture (view2d calls it): the window takes the new
 * centre and scale, the paper stays. A locked view restores its content.
 */
function winSync() {
  const it = winCur();
  if (!it || !SHT.pv) return false;
  const old = winInfo(it, WIN.base);
  if (!old) return false;
  if (it.vlock) {
    winSyncView(it);
    lockHint();
    return true;
  }
  const mv = { x: view.x, y: view.y, k: view.k },
    c = vpPC(it),
    N = Math.min(N_MAX, Math.max(N_MIN, SHT.pv.k / mv.k)),
    d = turnP(-old.a, { x: SHT.pv.x - c.x, y: SHT.pv.y - c.y });
  winTouch();
  winApply(it, { x: mv.x - d.x * N, y: mv.y - d.y * N }, N, WIN.base);
  winSyncView(it);
  dirty();
  return true;
}
/** Scale 1:N of the content of the window (about the window centre); false for a locked view. */
export function winScaleSet(it, N) {
  if (it.vlock) return false;
  const info = winInfo(it, SHT.win === it.id ? WIN.base : undefined);
  if (!info || !(N > 0)) return false;
  winApply(it, info.cm, N, info.base);
  if (SHT.win === it.id) winSyncView(it);
  return true;
}
/**
 * Fits the content into the window: a plan — the level (a standard scale) or the points pts (a free scale); a camera —
 * the model; a drawing — the whole drawing. Returns false for a locked view.
 */
export function winFit(it, pts = null) {
  if (it.vlock) {
    lockHint();
    return false;
  }
  const kind = winKind(it);
  if (kind === 'plan') {
    const a = vpAng(it),
      b = winLink.levelBox(it.src.lv);
    const src = pts || [
      { x: b.x0, y: b.y0 },
      { x: b.x1, y: b.y0 },
      { x: b.x1, y: b.y1 },
      { x: b.x0, y: b.y1 }
    ];
    const q = polyBox(src.map(p => turnP(a, p))),
      sx = q[2] - q[0],
      sy = q[3] - q[1];
    const ctr = turnP(-a, { x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2 });
    const N = pts
      ? Math.max(Math.max(sx, 1000) / (it.w * 0.9), Math.max(sy, 1000) / (it.h * 0.9))
      : SCALES.find(s => s >= 10 && (sx + 800) / s <= it.w && (sy + 800) / s <= it.h) || 200;
    winApply(it, ctr, N);
  } else if (kind === 'cam') {
    if (pts) return true;
    it.src.fit = true;
    const cam = camFor(it, camGeo(it));
    if (SHT.win === it.id) WIN.base = { tgt: cam.tgt.slice(), r: cam.r.slice(), u: cam.u.slice() };
  } else if (kind === 'img') {
    if (pts) return true;
    delete it.vw;
  }
  if (SHT.win === it.id) winSyncView(it);
  return true;
}
/** Sets the angle (rad) of the content of a viewport: 0 removes it. */
export function winRotApply(it, a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  if (Math.abs(a) < 1e-9) delete it.rot;
  else it.rot = r6(a);
}
/** The angle (rad) of the active window (ПОВОРОТЭКРАНА inside a window reads it), null when no window is active. */
export function winRotGet() {
  const it = winCur();
  return it ? vpAng(it) : null;
}
/** ПОВОРОТЭКРАНА inside an active window: turns its content by a (rad); false when no window is active. */
export function winRotSet(a) {
  const it = winCur();
  if (!it) return false;
  if (it.vlock) {
    lockHint();
    return true;
  }
  winTouch();
  winRotApply(it, a);
  winAngSet(vpAng(it));
  winSyncView(it);
  dirty();
  return true;
}
/** «Показать всё» / «Показать выделенное» inside an active window (view2d calls it): true when the window took it. */
function winFitHook(pts) {
  const it = winCur();
  if (!it) return false;
  if (it.vlock) {
    lockHint();
    return true;
  }
  winTouch();
  winFit(it, pts);
  dirty();
  return true;
}
uiHooks.vpView = winSync;
uiHooks.vpFit = winFitHook;
uiHooks.vpActive = () => !!winCur();

/* ---------- drags inside a window of a camera or a drawing ---------- */
/** The new view direction of a camera dragged by (dx, dy) px from the direction f0: yaw about the vertical, then pitch. */
function orbitDir(f0, dx, dy) {
  const yaw = -dx * 0.008,
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  let f = [f0[0] * cy - f0[1] * sy, f0[0] * sy + f0[1] * cy, f0[2]];
  const r = v3.nrm(v3.cross(f, [0, 0, 1])),
    th = -dy * 0.006,
    k = v3.cross(r, f);
  const g = v3.nrm([
    f[0] * Math.cos(th) + k[0] * Math.sin(th),
    f[1] * Math.cos(th) + k[1] * Math.sin(th),
    f[2] * Math.cos(th) + k[2] * Math.sin(th)
  ]);
  if (Math.abs(g[2]) < 0.985) f = g;
  return v3.nrm(f).map(r6);
}
/** Left button inside the active window of a camera or a drawing: starts the orbit (camera) or the pan (drawing). */
export function winDown(sx, sy) {
  const it = winCur(),
    kind = winKind(it);
  if (!it || kind === 'plan') return false;
  if (it.vlock) {
    lockHint();
    return true;
  }
  const d = { mode: kind === 'cam' ? 'orbit' : 'wpan', it, s0: { x: sx, y: sy }, v0: { ...view }, moved: false };
  if (kind === 'cam') d.f0 = camFor(it, camGeo(it)).f.slice();
  SHT.drag = d;
  return true;
}
/** A move of such a drag; true when the drag is a window drag. */
export function winDrag(d, sx, sy) {
  if (d.mode !== 'orbit' && d.mode !== 'wpan') return false;
  const dx = sx - d.s0.x,
    dy = sy - d.s0.y;
  if (!d.moved && Math.hypot(dx, dy) < 3) return true;
  d.moved = true;
  const it = d.it;
  if (d.mode === 'wpan') {
    panFrom(d.v0.x, d.v0.y, dx, dy);
    return true;
  }
  winTouch();
  it.src.dir = orbitDir(d.f0, dx, dy);
  it.src.fit = false;
  const cam = camFor(it, camGeo(it));
  WIN.base = { tgt: cam.tgt.slice(), r: cam.r.slice(), u: cam.u.slice() };
  winSyncView(it);
  dirty();
  return true;
}

/* ---------- frame edits keep the content where it is on the paper ---------- */
/** Remembers the content of the viewport before its frame is edited (a camera is fitted first, so that it stays). */
export function keepStart(it) {
  const info = winKind(it) ? winInfo(it, winKind(it) === 'cam' ? camBase(it) : undefined) : null;
  return info ? { c: vpPC(it), info } : null;
}
/** After the frame is edited: the content gets the shift of the window centre, so that it does not move on the paper. */
export function keepEnd(it, st) {
  if (!st) return;
  const c = vpPC(it),
    d = turnP(-st.info.a, { x: c.x - st.c.x, y: c.y - st.c.y }),
    k = st.info.N;
  winApply(it, { x: st.info.cm.x + d.x * k, y: st.info.cm.y + d.y * k }, k, st.info.base);
}
/** Takes the box of the contour as the frame of the viewport. */
export function boxFromPoly(it) {
  const P_ = vpPoly(it);
  if (!P_) return;
  const [x0, y0, x1, y1] = polyBox(P_);
  Object.assign(it, { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });
}
/** Gives the viewport a window of a complex shape (a polygon of paper points, ≥ 3); the content stays where it is. */
export function winContour(it, pts) {
  const st = keepStart(it);
  it.poly = pts.map(p => ({ x: r2(p.x), y: r2(p.y) }));
  boxFromPoly(it);
  keepEnd(it, st);
}
/** Returns the usual rectangular window (the frame stays as the box of the contour was). */
export function winRect(it) {
  delete it.poly;
}
/** Vertices (and the mid-edge points for adding a vertex) of the contour as handles: [x, y, key]. */
export function polyHandles(it) {
  const P_ = vpPoly(it);
  if (!P_) return [];
  const out = P_.map((p, i) => [p.x, p.y, 'v' + i]);
  P_.forEach((p, i) => {
    const q = P_[(i + 1) % P_.length];
    out.push([(p.x + q.x) / 2, (p.y + q.y) / 2, 'm' + i]);
  });
  return out;
}

