/**
 * ui/pointer.js
 *
 * Pointer input on the plan: pan, zoom, pinch, selection, grips.
 */
import { flipSelWalls, setCurWt } from '../blocks/building/index.js';
import {
  commandsState,
  deliverPoint,
  eraseSel,
  finishIf,
  lastCmd,
  mkGrip,
  selEnts,
  startCmd,
  wantsPoint
} from '../blocks/commands/index.js';
import {
  addVertex,
  arcEdgeGrip,
  gripEdge,
  gripVertex,
  removeVertex,
  straightenEdge
} from '../blocks/drafting/index.js';
import { mepmCtxRun, mepmEnterFor } from '../blocks/mep/index.js';
import {
  acquire,
  cur,
  dirty,
  finishBox,
  flipMarkHit,
  hitGrip,
  panBy,
  panFrom,
  pickEnt,
  pickingState,
  renderState,
  resolvePoint,
  s2w,
  selChanged,
  zoomAt,
  zoomExtents
} from '../blocks/view2d/index.js';
import { S, pickable, uiHooks, view } from '../core/document.js';
import { $, cin, cv } from '../core/env.js';
import { P, dist, fmt, mid } from '../core/geom.js';
import { redo, undo } from '../core/history.js';
import { selAdd, selClear, selDel, selSet } from '../core/model-api.js';
import { refreshPrompt, submit } from './command-line.js';
import { CTX, clipCopy, clipPaste, dupSel, selectSimilar, sendInput, showCtx } from './context-menu.js';
import { escape } from './keyboard.js';
import { openObj } from './object-dialog.js';
import { updateProps } from './properties.js';
import { wheelIsPad } from './responsive.js';
import { hideMenus, showSnapMenu, syncTools } from './toolbar.js';

/* pointer input (plan) */
let panning = null,
  lastMid = 0,
  lastPtr = 'mouse',
  twoTap = null;
const touches = new Map();
/** Pixels the pointer must travel between the press and the release on a grip for the release to put the grip. */
const GRIP_DRAG = 4;
let pinch = null;
const evPos = e => {
  const r = cv.getBoundingClientRect();
  return { sx: e.clientX - r.left, sy: e.clientY - r.top };
};
export function updateCursor(sx, sy) {
  cur.sx = sx;
  cur.sy = sy;
  cur.in = true;
  cur.r = resolvePoint(sx, sy);
  acquire(cur.r, s2w(sx, sy));
  if (!wantsPoint() && !(commandsState.cmd && commandsState.cmd.pan)) {
    renderState.hoverGrip = hitGrip(sx, sy);
    renderState.hoverEnt = renderState.hoverGrip ? null : pickEnt(sx, sy);
    // a command may forbid some objects: the cursor says so
    if (commandsState.cmd && commandsState.cmd.cursorFor)
      cv.style.cursor = commandsState.cmd.cursorFor(renderState.hoverEnt) || '';
  } else {
    renderState.hoverEnt = null;
    renderState.hoverGrip = null;
  }
  const w = wantsPoint() ? cur.r.p : s2w(sx, sy);
  $('#coords').textContent = `X ${fmt(w.x)}  Y ${fmt(w.y)}`;
  dirty();
}
/** The zoom of the wheel / the pinch: over the selected picture of a sheet it is the zoom of its frame (views/sheet-ui), elsewhere — the zoom of the view. */
const zoomPic = (sx, sy, f) => {
  if (!(uiHooks.sheetZoom && uiHooks.sheetZoom(sx, sy, f))) zoomAt(sx, sy, f);
};
const up = e => {
  const { sx, sy } = evPos(e);
  if (e.pointerType === 'touch') {
    const was = touches.size;
    touches.delete(e.pointerId);
    if (pinch && was === 2) twoTap = pinch;
    if (touches.size < 2) pinch = null;
    if (!touches.size && twoTap) {
      const T = twoTap;
      twoTap = null;
      if (T.tap && e.type === 'pointerup' && performance.now() - T.t0 < 350) undo();
      return;
    }
    if (TT_ && TT_.id === e.pointerId && touchUp(e, sx, sy)) return;
  }
  if (panning) {
    panning = null;
    cv.style.cursor = '';
    return;
  }
  if (uiHooks.sheetUp && uiHooks.sheetUp()) return;
  // a grip dragged (button held, moved more than GRIP_DRAG px) is put where the button is released; a click on the grip
  // without moving leaves it picked up: the next click puts it
  const gc = commandsState.cmd;
  if (gc && gc.grip && gc.down) {
    const moved = dist(gc.down, P(sx, sy)) > GRIP_DRAG;
    gc.down = null;
    if (moved && e.type === 'pointerup') {
      updateCursor(sx, sy);
      deliverPoint(cur.r.p);
      updateProps();
      if (cur.in) updateCursor(sx, sy);
    }
    return;
  }
  if (pickingState.box && pickingState.box.down) {
    pickingState.box.down = false;
    if (dist(pickingState.box.s, P(sx, sy)) > 5) finishBox(sx, sy, e.shiftKey);
    else pickingState.box.pending = true;
    dirty();
  }
};

/* ---------- touch: one finger ----------
   idle: a tap selects (empty — clears), a drag pans, a long press opens the context menu (or, dragged on,
   draws a selection box); a command that wants a point: the finger aims (the point is 64 px above the finger,
   so the finger does not hide it), lifting places the point; a quick tap places it right under the finger;
   a grip under the finger is dragged the same way. */
let TT_ = null;
const TOUCH_AIM = 64;
function touchCancel() {
  if (TT_) clearTimeout(TT_.timer);
  TT_ = null;
  renderState.touchFinger = null;
}
function touchDown(e, sx, sy) {
  touchCancel();
  const T = (TT_ = {
    id: e.pointerId,
    x0: sx,
    y0: sy,
    t0: performance.now(),
    moved: false,
    mode: null,
    vx: view.x,
    vy: view.y
  });
  if (uiHooks.sheetDown && uiHooks.sheetDown(sx, sy, e)) {
    T.mode = 'sheet';
    return;
  }
  if (commandsState.cmd && commandsState.cmd.pan) {
    T.mode = 'pan';
    return;
  }
  if (wantsPoint()) {
    T.mode = 'aim';
    updateCursor(sx, sy);
    return;
  }
  if (!commandsState.cmd) {
    const g = hitGrip(sx, sy, 16);
    if (g) {
      commandsState.cmd = mkGrip(g.e, g.g);
      refreshPrompt();
      syncTools();
      T.mode = 'aim';
      T.grip = true;
      updateCursor(sx, sy);
      return;
    }
  }
  T.timer = setTimeout(() => {
    if (TT_ === T && !T.moved && touches.size === 1) {
      T.mode = 'long';
      try {
        if (navigator.vibrate) navigator.vibrate(12);
      } catch (err) {}
    }
  }, 480);
}
function touchMove(e, sx, sy) {
  const T = TT_;
  if (Math.hypot(sx - T.x0, sy - T.y0) > 9) T.moved = true;
  if (T.mode === 'sheet') {
    if (uiHooks.sheetMove) uiHooks.sheetMove(sx, sy);
    return;
  }
  if (T.mode === 'aim') {
    if (T.moved) {
      // the grip follows the finger; a new point is aimed above it
      const ay = T.grip ? sy : sy - TOUCH_AIM;
      renderState.touchFinger = T.grip ? null : { x: sx, y: sy };
      updateCursor(sx, ay);
    }
    return;
  }
  if (T.mode === 'long') {
    if (T.moved) {
      if (!pickingState.box) pickingState.box = { s: P(T.x0, T.y0), e: P(sx, sy), pending: false, down: true };
      pickingState.box.e = P(sx, sy);
      dirty();
    }
    return;
  }
  if (T.moved || T.mode === 'pan') {
    clearTimeout(T.timer);
    T.mode = 'pan';
    panFrom(T.vx, T.vy, sx - T.x0, sy - T.y0);
    dirty();
  }
}
/** Returns true when the touch is fully handled here. */
function touchUp(e, sx, sy) {
  const T = TT_;
  touchCancel();
  if (!T) return false;
  if (e.type === 'pointercancel') {
    pickingState.box = null;
    return true;
  }
  if (T.mode === 'sheet') return false;
  if (T.mode === 'pan') return true;
  if (T.mode === 'aim') {
    if (!T.moved) updateCursor(sx, sy);
    if (wantsPoint()) {
      deliverPoint(cur.r.p);
      updateProps();
    }
    cur.in = false;
    dirty();
    return true;
  }
  if (T.mode === 'long') {
    if (pickingState.box && T.moved) {
      finishBox(sx, sy, false);
      pickingState.box = null;
    } else {
      const ent = pickEnt(sx, sy);
      if (ent && !S.sel.has(ent.id)) {
        selSet([ent.id]);
        selChanged();
      }
      showCtx(e.clientX, e.clientY, s2w(sx, sy));
    }
    dirty();
    return true;
  }
  // a tap
  if (uiHooks.sheetDown && uiHooks.sheetDown(sx, sy, e)) return false;
  const ent = pickEnt(sx, sy);
  if (ent && commandsState.cmd && commandsState.cmd.pickEnts) {
    finishIf(commandsState.cmd.pickEnts([ent], 'click'));
    return true;
  }
  if (ent) S.sel.has(ent.id) ? selDel(ent.id) : selAdd(ent.id);
  else selClear();
  selChanged();
  dirty();
  return true;
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initPointer() {
  cv.addEventListener('pointerdown', e => {
    const { sx, sy } = evPos(e);
    hideMenus();
    lastPtr = e.pointerType;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: sx, y: sy });
      if (touches.size === 2) {
        // the second finger: pinch / two-finger pan; a short two-finger tap is «undo»
        const [a, b] = [...touches.values()];
        const d = dist(a, b),
          m = mid(a, b);
        pinch = { d, m, d0: d, m0: m, t0: performance.now(), tap: true };
        touchCancel();
        pickingState.box = null;
        return;
      }
      if (touches.size > 2) return;
    }
    cv.setPointerCapture(e.pointerId);
    if (e.button === 1) {
      e.preventDefault();
      const now = performance.now();
      if (now - lastMid < 350) {
        zoomExtents();
        lastMid = 0;
        return;
      }
      lastMid = now;
      panning = { sx, sy, vx: view.x, vy: view.y };
      return;
    }
    if (e.button !== 0) return;
    if (e.pointerType === 'touch') {
      touchDown(e, sx, sy);
      return;
    }
    primaryDown(e, sx, sy);
  });
  cv.addEventListener('pointermove', e => {
    const { sx, sy } = evPos(e);
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: sx, y: sy });
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()],
          d = dist(a, b),
          m = mid(a, b);
        zoomAt(m.x, m.y, d / pinch.d);
        panBy(m.x - pinch.m.x, m.y - pinch.m.y);
        if (pinch.tap && (Math.abs(d - pinch.d0) > 12 || dist(m, pinch.m0) > 12)) pinch.tap = false;
        pinch = { ...pinch, d, m };
        return;
      }
      if (TT_ && TT_.id === e.pointerId) {
        touchMove(e, sx, sy);
        return;
      }
    }
    if (panning) {
      panFrom(panning.vx, panning.vy, sx - panning.sx, sy - panning.sy);
      dirty();
      cur.sx = sx;
      cur.sy = sy;
      return;
    }
    if (uiHooks.sheetMove && uiHooks.sheetMove(sx, sy)) {
      updateCursor(sx, sy);
      return;
    }
    if (pickingState.box) pickingState.box.e = P(sx, sy);
    updateCursor(sx, sy);
  });
  initPointerRest();
}
/** The left button / a tap: a point for the command, a grip, a pick, or the start of a selection box. */
function primaryDown(e, sx, sy) {
  {
    if (uiHooks.sheetDown && uiHooks.sheetDown(sx, sy, e)) return;
    if (commandsState.cmd && commandsState.cmd.pan) {
      panning = { sx, sy, vx: view.x, vy: view.y };
      cv.style.cursor = 'grabbing';
      return;
    }
    cin.focus({ preventScroll: true });
    updateCursor(sx, sy);
    if (pickingState.box && pickingState.box.pending) {
      finishBox(sx, sy, e.shiftKey);
      return;
    }
    if (wantsPoint()) {
      deliverPoint(cur.r.p);
      updateProps();
      if (cur.in) updateCursor(sx, sy);
      return;
    }
    if (!commandsState.cmd) {
      // the flip arrows of a selected wall (Revit): a click flips it round its location line
      const fw = flipMarkHit(sx, sy);
      if (fw) {
        flipSelWalls([fw]);
        updateProps();
        dirty();
        return;
      }
      const g = hitGrip(sx, sy);
      // Ctrl + click on a vertex: remove it
      // Ctrl + click on the middle of a segment: a vertex there
      if (g && (e.ctrlKey || e.metaKey) && !gripVertex(g) && gripEdge(g)) {
        const ge = gripEdge(g);
        addVertex(ge.e, ge.i, g.g.p);
        renderState.hoverGrip = null;
        dirty();
        return;
      }
      if (g && (e.ctrlKey || e.metaKey) && gripVertex(g)) {
        const v = gripVertex(g);
        removeVertex(v.e, v.i);
        renderState.hoverGrip = null;
        dirty();
        return;
      }
      if (g) {
        commandsState.cmd = mkGrip(g.e, g.g);
        // where the button went down: a release after a drag (more than GRIP_DRAG px) puts the grip, see up()
        commandsState.cmd.down = P(sx, sy);
        refreshPrompt();
        syncTools();
        dirty();
        return;
      }
    }
    const ent = pickEnt(sx, sy);
    // a command that takes the clicked objects itself (КОПИРОВАТЬСВОЙСТВА): the click goes to it, the selection stays
    if (ent && commandsState.cmd && commandsState.cmd.pickEnts) {
      finishIf(commandsState.cmd.pickEnts([ent], 'click'));
      return;
    }
    if (ent) {
      e.shiftKey ? selDel(ent.id) : selAdd(ent.id);
      selChanged();
      return;
    }
    pickingState.box = { s: P(sx, sy), e: P(sx, sy), pending: false, down: true };
    dirty();
  }
}
function initPointerRest() {
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => {
    cur.in = false;
    renderState.hoverEnt = null;
    dirty();
  });
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const { sx, sy } = evPos(e);
      const k = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * k,
        dx = e.deltaX * k;
      if (e.ctrlKey)
        zoomPic(sx, sy, Math.exp(-dy * 0.01)); // pinch on a touchpad
      else if (wheelIsPad(e)) {
        // two fingers on a touchpad: move the plan
        panBy(-dx, -dy);
        dirty();
      } else zoomPic(sx, sy, Math.exp(-dy * 0.0015));
      updateCursor(sx, sy);
    },
    { passive: false }
  );
  // Safari on macOS: the pinch comes as gesture events
  let G = null;
  cv.addEventListener('gesturestart', e => {
    e.preventDefault();
    G = { s: 1 };
  });
  cv.addEventListener('gesturechange', e => {
    e.preventDefault();
    if (!G) return;
    const { sx, sy } = evPos(e);
    zoomPic(sx, sy, e.scale / G.s);
    G.s = e.scale;
  });
  cv.addEventListener('gestureend', e => {
    e.preventDefault();
    G = null;
  });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (lastPtr === 'touch') return; // a long press is handled by the touch code
    if (e.shiftKey || e.ctrlKey) {
      if (wantsPoint()) showSnapMenu(e.clientX, e.clientY);
      return;
    }
    if (pickingState.box) {
      pickingState.box = null;
      dirty();
      return;
    }
    const { sx, sy } = evPos(e);
    if (!commandsState.cmd && uiHooks.sheetCtx && uiHooks.sheetCtx(sx, sy, e.clientX, e.clientY)) return;
    if (!commandsState.cmd) {
      const ent = pickEnt(sx, sy);
      if (ent && !S.sel.has(ent.id)) {
        selSet([ent.id]);
        selChanged();
      }
    }
    showCtx(e.clientX, e.clientY, cur.in ? cur.r.p : s2w(sx, sy));
  });
  $('#ctxmenu').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    hideMenus();
    const a = b.dataset.x;
    const at = CTX.at;
    if (a === 'enter') {
      cin.value = '';
      submit();
    } else if (a === 'esc') escape();
    else if (a.startsWith('loc:')) {
      if (commandsState.cmd && commandsState.cmd.setLoc) commandsState.cmd.setLoc(a.slice(4));
      refreshPrompt();
    } else if (a.startsWith('wt:')) {
      setCurWt(a.slice(3));
      refreshPrompt();
      updateProps();
    } else if (a.startsWith('wpre:')) {
      if (commandsState.cmd && commandsState.cmd.usePreset) commandsState.cmd.usePreset(a.slice(5));
      refreshPrompt();
      updateProps();
    } else if (a === 'wflipsel') flipSelWalls();
    else if (a === 'wflip') {
      if (commandsState.cmd && commandsState.cmd.flip) commandsState.cmd.flip();
      refreshPrompt();
    } else if (a.startsWith('opt:')) sendInput(a.slice(4));
    else if (a === 'snap') showSnapMenu(e.clientX, e.clientY);
    else if (['vdel', 'vadd', 'vmove', 'vadde', 'vsegm', 'varc', 'vline'].includes(a)) {
      const it = CTX.grip;
      const v = gripVertex(it),
        ge = gripEdge(it);
      if (a === 'vdel' && v) removeVertex(v.e, v.i);
      else if (a === 'vadd' && v) addVertex(v.e, v.i < v.e.pts.length - 1 ? v.i : v.i - 1);
      else if (a === 'vadde' && ge) addVertex(ge.e, ge.i, it.g.p);
      else if (a === 'vline' && ge) straightenEdge(ge.e, ge.i);
      else if (a === 'varc' && ge) {
        // the edge is bent by the same grip command: the next point lies on the arc
        const g = arcEdgeGrip(ge.e, ge.i);
        if (g) {
          commandsState.cmd = mkGrip(ge.e, g);
          refreshPrompt();
          syncTools();
        }
      } else if (a === 'vsegm' && it) {
        commandsState.cmd = mkGrip(it.e, it.g);
        refreshPrompt();
        syncTools();
      } else if (a === 'vmove' && it) {
        commandsState.cmd = mkGrip(it.e, it.g);
        refreshPrompt();
        syncTools();
      }
    } else if (a === 'copyc') clipCopy(false);
    else if (a === 'cut') clipCopy(true);
    else if (a === 'paste') clipPaste(at, true);
    else if (a === 'dup') dupSel();
    else if (['move', 'copy', 'rotate', 'array', 'matchprop'].includes(a)) startCmd(a);
    else if (a === 'similar') selectSimilar();
    else if (a === 'mepopen') mepmEnterFor(selEnts()[0]);
    else if (a.startsWith('mep:')) mepmCtxRun(a.slice(4));
    else if (a === 'props') {
      const x = selEnts()[0];
      if (x) openObj(x);
    } else if (a === 'del') eraseSel();
    else if (a === 'desel') {
      selClear();
      selChanged();
    } else if (a === 'all') {
      S.ents.forEach(x => pickable(x) && selAdd(x.id));
      selChanged();
    } else if (a === 'undo') undo();
    else if (a === 'redo') redo();
    else if (a === 'zoom') zoomExtents();
    else if (a.startsWith('scr:')) startCmd(a.slice(4));
    else if (a === 'repeat' && lastCmd) startCmd(lastCmd);
    cin.focus({ preventScroll: true });
    dirty();
  });
}
