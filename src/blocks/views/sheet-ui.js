/**
 * blocks/views/sheet-ui
 *
 * Раздел «Проект»: sheet mode in the main canvas. The paper is shown instead of the model (the plan view becomes the
 * paper view, mm); viewports are placed, moved and resized with the mouse; a double click on a plan viewport enters
 * it (model space: the model is edited and dimensioned through the viewport with the usual snaps and commands, the
 * annotations belong to that viewport); in camera viewports 3D dimensions are placed in their own planes with snaps
 * to vertices and midpoints. Drafting entities drawn on the paper itself belong to the sheet. The side panel lists
 * the sheets, adds viewports, drawings and tables and edits the selected item; the template dialog sets the format,
 * title block and its fields; sheets are printed / saved as PDF (through printing), PNG or an HTML set.
 */
import { S, clipState, docView, lswCtx, stageById, textStyle, uiHooks, view, visible } from '../../core/document.js';
import { mapEnt, samplePts } from '../../core/entity-geometry.js';
import { $, ctx, swapCtx } from '../../core/env.js';
import { fmt } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, entsSet, newId, selAssign, selClear, selSet } from '../../core/model-api.js';
import { query, queryAny } from '../../core/query.js';
import { LSW_GROUPS, lswRender } from '../../ui/layer-switch.js';
import { paperColors } from '../../ui/theme.js';
import { curWS, setWS } from '../../ui/workspaces.js';
import { LV, archInView, archSheetDims, byId, isArched, switchLevel } from '../building/index.js';
import { commandsState, defineTools, endCmd, kw, startCmd, wantsPoint } from '../commands/index.js';
import { SCALES } from '../drafting/index.js';
import { mlFacing, mlSheetDims } from '../finishes/index.js';
import { fdBlobSave, furnModel, furnSheets } from '../furniture/index.js';
import { specRowsPriced, vedById, vedMinH, vedNatWidth, vedPartLayout, vedTotalH } from '../spec/index.js';
import { esc, log, openWindow, progressYield, withProgress } from '../uikit/index.js';
import {
  H,
  W,
  dirty,
  drawModel,
  findSnapAt,
  installCadShim,
  pickEnt,
  renderHooks,
  s2w,
  selChanged,
  snapHooks,
  swapWH,
  w2s,
  winAngSet
} from '../view2d/index.js';
import { albumNames } from './album-model.js';
import { albumAskNew, openAlbumEditor, openAlbumExport } from './album-ui.js';
import { picPanBy, picReady, picZoomAt } from './pic-store.js';
import {
  SH_CAM,
  SH_FMT,
  SH_STAGE,
  SH_STAMP,
  SH_STYLE,
  VP_PRESET,
  VP_PRESET_N,
  addSheet,
  applyVpLayers,
  effVer,
  itemById,
  m2p,
  newItemId,
  p2m,
  proj,
  shById,
  shCur,
  shIndex,
  shInner,
  shSize,
  turnP,
  vedItems,
  vedSizesOf,
  vpAng,
  vpHas,
  vpModelView,
  vpN,
  vpOvlHTML,
  vpOvlSet,
  vpPoly,
  vpSnapshot,
  withLv
} from './sheet-model.js';
import {
  picHandleSize,
  picKeepAspect,
  picKeepRatio,
  picPanelBind,
  picPanelHTML,
  picSheetAction,
  picSheetHTML,
  picUi
} from './sheet-pic.js';
import {
  SHT,
  camContentSize,
  camFor,
  camGeo,
  camSnaps,
  camToPaper,
  dim3Geo,
  drawSheet,
  imgSvg,
  imgsReady,
  vpTitle
} from './sheet-render.js';
import { mkVpClipFor, winPanelBind, winPanelHTML, winUi } from './sheet-win-ui.js';
import {
  boxFromPoly,
  keepEnd,
  keepStart,
  polyHandles,
  winBase,
  winClose,
  winCommit,
  winCur,
  winDown,
  winDrag,
  winFit,
  winInfo,
  winKind,
  winLink,
  winOpen,
  winPaper
} from './sheet-win.js';
import { v3 } from './soft3d.js';
import { customStamp, openStampEditor } from './stamp-editor.js';
import { vedSymSvg } from './ved-symbol.js';
import { openVed } from './ved-ui.js';
import { viewsList, vwOf } from './views.js';

const MS = { keepLayers: null, keepAs: null, keepLv: null, keepSel: null };
winUi.panel = () => renderPanel();
winLink.levelBox = lv => levelBox(lv);

/* ---------- mode ---------- */
let restoreColors = null;
function sheetMode(on) {
  if (on === SHT.on) return;
  if (on) {
    SHT.modelSel = [...S.sel];
    SHT.mview = { ...view };
    restoreColors = paperColors();
    SHT.on = true;
    // the stage switch of the drawing does nothing on paper: each view has its own stage
    if ($('#cvBtns')) $('#cvBtns').hidden = true;
    let sh = shCur();
    if (!sh) sh = addSheet('Общие данные');
    proj().cur = sh.id;
    docView.vp = 'P' + sh.id;
    selClear();
    fitSheet();
  } else {
    if (SHT.win != null) exitMS();
    if (commandsState.cmd) endCmd();
    SHT.paste = false;
    SHT.on = false;
    if ($('#cvBtns')) $('#cvBtns').hidden = false;
    SHT.sel = null;
    docView.vp = null;
    if (restoreColors) restoreColors();
    restoreColors = null;
    if (SHT.mview) Object.assign(view, SHT.mview);
    selClear();
  }
  selChanged();
  dirty();
}
function fitSheet() {
  const sh = shCur();
  if (!sh || !W) return;
  const [w, h] = shSize(sh);
  view.x = w / 2;
  view.y = h / 2;
  view.k = Math.min((W - 40) / w, (H - 40) / h);
  dirty();
}
export function goSheet(id) {
  if (SHT.win != null) exitMS();
  proj().cur = id;
  docView.vp = 'P' + id;
  SHT.sel = null;
  selClear();
  fitSheet();
  renderPanel();
}
/**
 * Enters the window of a viewport (a double click): a plan — its model space (the model is edited and dimensioned through
 * the viewport); a camera view or an inserted drawing — its window. Inside, the wheel zooms about the cursor, the middle
 * button pans, the paper stays (blocks/views/sheet-win).
 */
export function enterMS(it) {
  const kind = winKind(it);
  if (!kind) return;
  if (SHT.win != null) exitMS();
  if (commandsState.cmd) endCmd();
  if (kind !== 'plan' && !winInfo(it)) return log('Источник чертежа не найден', true);
  SHT.pv = { ...view };
  if (kind === 'plan') {
    MS.keepLayers = applyVpLayers(it);
    MS.keepAs = S.x.ascale;
    S.x.ascale = vpAnn(it);
    const L = LV();
    MS.keepLv = L.cur;
    if (it.src.lv != null && it.src.lv !== L.cur) switchLevel(it.src.lv, true);
    SHT.ms = it.id;
    docView.stageOv = it.src.stage ?? null;
    docView.phaseOv = it.src.phase || null;
    docView.ms = true;
  }
  docView.vp = it.id;
  winOpen(it);
  SHT.sel = it.id;
  selClear();
  log(
    kind === 'plan'
      ? `Вид «${vpTitle(it)}» активен: правки модели, размеры и выноски — как на плане (масштаб 1:${vpN(it)}). Колесо — масштаб, СКМ — сдвиг. Двойной щелчок вне вида или Esc — на лист.`
      : `Вид «${vpTitle(it)}» активен: колесо — масштаб, СКМ — сдвиг${kind === 'cam' ? ', левая кнопка — поворот камеры' : ', левая кнопка — сдвиг'}. Двойной щелчок вне вида или Esc — на лист.`
  );
  selChanged();
  renderPanel();
  dirty();
}
/** Leaves the active window (the paper view is where it was; the new place of the content is kept in the viewport). */
export function exitMS() {
  const sh = shCur();
  if (commandsState.cmd) endCmd();
  const pv = winClose();
  if (pv) Object.assign(view, pv);
  if (SHT.ms != null) {
    if (MS.keepLayers) MS.keepLayers();
    MS.keepLayers = null;
    S.x.ascale = MS.keepAs;
    if (MS.keepLv != null && MS.keepLv !== LV().cur) switchLevel(MS.keepLv, true);
    SHT.ms = null;
    lswRender();
    docView.ms = false;
    docView.stageOv = undefined;
    docView.phaseOv = null;
  }
  docView.vp = sh ? 'P' + sh.id : null;
  selClear();
  selChanged();
  winCommit();
  renderPanel();
  dirty();
}

/* ---------- drawing hook ---------- */
function paperView() {
  const it = winCur();
  const info = it && winInfo(it, winBase());
  return info ? winPaper(it, view, info) : { ...view };
}
/* ---------- tabs under the canvas: Модель | sheets ---------- */
let tabsKey = '';
function renderTabs() {
  const el = $('#tabs');
  if (!el) return;
  const P_ = S.x && S.x.proj ? S.x.proj : { sheets: [] };
  const cur = SHT.on ? (shCur() || {}).id : null;
  const key = JSON.stringify([cur, P_.sheets.map(s => [s.id, s.name])]);
  if (key === tabsKey) return;
  tabsKey = key;
  el.innerHTML =
    `<button class="${cur == null ? 'on' : ''}" data-tab="m">Модель</button>` +
    P_.sheets
      .map(
        (s, i) =>
          `<button class="${s.id === cur ? 'on' : ''}" data-tab="${esc(s.id)}" title="${esc(s.name)}">${i + 1}. ${esc(sheetShort(s.name))}</button>`
      )
      .join('') +
    `<button data-tab="new" title="Новый лист">+</button>`;
  el.querySelectorAll('[data-tab]').forEach(
    b =>
      (b.onclick = () => {
        const t = b.dataset.tab;
        if (t === 'm') {
          if (SHT.on) setWS(SHT.prevWS && SHT.prevWS !== 'proj' ? SHT.prevWS : 'arch');
          return;
        }
        if (!SHT.on) {
          SHT.prevWS = curWS;
          setWS('proj');
        }
        if (t === 'new') {
          pushUndo();
          addSheet();
          changed();
          goSheet(proj().cur);
        } else goSheet(+t);
        renderTabs();
      })
  );
}
renderHooks.sheet = {
  on: () => {
    renderTabs();
    return SHT.on;
  },
  draw() {
    const sh = shCur();
    ctx.save();
    ctx.fillStyle = '#80868d';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (!sh) return { wp: wantsPoint() };
    const keepV = { ...view },
      pv = paperView();
    if (SHT.kPrev !== pv.k) {
      // zooming: keep the cached images, redraw them once the wheel stops
      if (SHT.kPrev != null) {
        SHT.zoomT = Date.now();
        clearTimeout(SHT.zoomTimer);
        SHT.zoomTimer = setTimeout(dirty, 400);
      }
      SHT.kPrev = pv.k;
    }
    Object.assign(view, pv);
    // the paper is drawn without the angle of the active window; the window itself turns its content
    const winA = winAngSet(null);
    try {
      drawSheet(sh, { active: SHT.ms });
      // paper annotations of the sheet
      const keepVp = docView.vp;
      docView.vp = 'P' + sh.id;
      try {
        drawModel({ plain: SHT.win != null, noLv: true });
      } finally {
        docView.vp = keepVp;
      }
      if (SHT.win != null) {
        const it = itemById(sh, SHT.win);
        if (it) {
          // dim the paper outside the active viewport
          ctx.save();
          ctx.fillStyle = 'rgba(60,66,74,0.28)';
          ctx.beginPath();
          ctx.rect(0, 0, W, H);
          winPath(it);
          ctx.fill('evenodd');
          ctx.strokeStyle = '#2f7de1';
          ctx.lineWidth = 2;
          winPath(it);
          ctx.stroke();
          ctx.restore();
        }
      }
    } finally {
      winAngSet(winA);
      Object.assign(view, keepV);
    }
    return { wp: wantsPoint() };
  },
  ui() {
    const sh = shCur();
    if (!sh || SHT.win != null) return;
    sheetClipGhost();
    for (const q of sh.items) if (q.vlock) lockMark(w2s({ x: q.x + q.w, y: q.y + q.h }));
    const it = itemById(sh, SHT.sel);
    if (!it) return;
    ctx.save();
    ctx.strokeStyle = '#2f7de1';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.2;
    winPath(it);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2f7de1';
    for (const [hx, hy, k] of handles(it)) {
      const s = w2s({ x: hx, y: hy });
      if (k[0] === 'm') {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else
        ctx.fillRect(
          s.x - picHandleSize().draw / 2,
          s.y - picHandleSize().draw / 2,
          picHandleSize().draw,
          picHandleSize().draw
        );
    }
    ctx.restore();
    if (uiHooks.sheetCube && !it.vlock) uiHooks.sheetCube.draw(ctx, it, w2s, vpDirOf);
  }
};
/** The path of the window of a viewport (its contour or rectangle) in screen px, for strokes and for dimming the rest. */
function winPath(it) {
  const P_ = vpPoly(it);
  ctx.beginPath();
  if (P_) {
    P_.forEach((q, i) => {
      const s = w2s(q);
      if (i) ctx.lineTo(s.x, s.y);
      else ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  } else {
    const a = w2s({ x: it.x, y: it.y + it.h }),
      b = w2s({ x: it.x + it.w, y: it.y });
    ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
}
/** The lock icon of a locked view at its corner s (screen px; it is not printed). */
function lockMark(s) {
  ctx.save();
  ctx.translate(s.x - 18, s.y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-2, -2, 16, 18);
  ctx.fillStyle = '#2f7de1';
  ctx.strokeStyle = '#2f7de1';
  ctx.lineWidth = 1.6;
  ctx.fillRect(1, 7, 10, 7);
  ctx.beginPath();
  ctx.arc(6, 7, 3.4, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}
/** View direction of a camera viewport. */
const vpDirOf = it => it.src.dir || (SH_CAM[it.src.view] || SH_CAM.iso)[1];
/** Handles of a viewport on the paper: the corners and sides of the frame, or the vertices of a contour: [x, y, key]. */
function handles(it) {
  if (vpPoly(it)) return polyHandles(it);
  const { x, y, w, h } = it;
  return [
    [x, y, 'sw'],
    [x + w / 2, y, 's'],
    [x + w, y, 'se'],
    [x + w, y + h / 2, 'e'],
    [x + w, y + h, 'ne'],
    [x + w / 2, y + h, 'n'],
    [x, y + h, 'nw'],
    [x, y + h / 2, 'w']
  ];
}
function itemAt(p) {
  const sh = shCur();
  if (!sh) return null;
  for (let i = sh.items.length - 1; i >= 0; i--) {
    const it = sh.items[i];
    if (vpHas(it, p)) return it;
  }
  return null;
}

/* ---------- pointer / keyboard hooks ---------- */
/**
 * The wheel / the pinch of a touchpad over the selected picture of a sheet: the zoom of its frame about the cursor (×1–8, `picZoomAt`) instead of the zoom of
 * the sheet. f — the factor of the step. Returns true when the picture took it. One undo step for a series of turns.
 */
let picWheelT = 0;
uiHooks.sheetZoom = (sx, sy, f) => {
  if (!SHT.on || SHT.win != null || SHT.drag || wantsPoint() || SHT.sel == null) return false;
  const sh = shCur();
  const it = sh && itemById(sh, SHT.sel);
  if (!it || it.t !== 'pic' || it.lock || !vpHas(it, s2w(sx, sy))) return false;
  const p = s2w(sx, sy);
  // the limit (×1 or ×8) is reached: the wheel is taken, nothing changes and no undo step is made
  if (!picZoomAt({ ...it }, p, f)) return true;
  if (Date.now() - picWheelT > 700) pushUndo();
  picZoomAt(it, p, f);
  picWheelT = Date.now();
  changed();
  renderPanel();
  dirty();
  return true;
};

/**
 * The context menu of a ведомость on a sheet: «Настроить…», «Дополнить части», «Продолжить на этом листе колонкой», «Продолжить на новом листе».
 * Returns true when the menu is shown (the click was on such a table), so that the common menu is not.
 */
uiHooks.sheetCtx = (sx, sy, cx, cy) => {
  if (!SHT.on || SHT.win != null || wantsPoint()) return false;
  const sh = shCur();
  const it = sh && itemAt(s2w(sx, sy));
  if (!it || it.t !== 'spec' || !it.src || !it.src.vid) {
    // the common menu follows: it offers «Копировать / Вырезать / Вставить» for the item under the pointer
    if (sh && !pickEnt(sx, sy) && SHT.sel !== (it ? it.id : null)) {
      SHT.sel = it ? it.id : null;
      renderPanel();
      dirty();
    }
    return false;
  }
  SHT.sel = it.id;
  renderPanel();
  dirty();
  document.querySelectorAll('.vt-ctx').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'vt-pick vt-ctx';
  m.style.left = Math.min(cx, innerWidth - 270) + 'px';
  m.style.top = Math.min(cy, innerHeight - 190) + 'px';
  m.innerHTML =
    '<button type="button" data-vc="open">Настроить…</button><button type="button" data-vc="sync">Дополнить части</button><button type="button" data-vc="col">Продолжить на этом листе колонкой</button><button type="button" data-vc="new">Продолжить на новом листе</button><button type="button" data-vc="copy">Копировать · Ctrl+C</button><button type="button" data-vc="cut">Вырезать · Ctrl+X</button><button type="button" data-vc="paste"' +
    (sheetClipHas() ? '' : ' disabled') +
    '>Вставить · Ctrl+V</button>';
  const off = () => {
    m.remove();
    document.removeEventListener('pointerdown', away, true);
  };
  const away = ev => {
    if (!m.contains(ev.target)) off();
  };
  m.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    off();
    const a = b.dataset.vc;
    if (a === 'open') return openVed({ select: it.src.vid });
    if (a === 'copy' || a === 'cut' || a === 'paste') return sheetClip(a, a === 'paste' ? s2w(sx, sy) : undefined);
    pushUndo();
    if (a === 'sync') {
      const n = vedSheetSync(it.src.vid);
      log(n ? `Частей добавлено: ${n}` : 'Все строки помещаются');
    } else {
      const n = vedContinue(it.src.vid, a);
      log(
        n ? 'Часть добавлена' : a === 'col' ? 'На этом листе справа нет места под колонку' : 'Все строки помещаются',
        !n
      );
    }
    changed();
    renderPanel();
    dirty();
  };
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  return true;
};
uiHooks.sheetDown = (sx, sy, ev) => {
  if (!SHT.on) return false;
  // inside an active window of a camera or a drawing the left button orbits / pans its content
  if (SHT.win != null) return winDown(sx, sy);
  if (SHT.paste) {
    // the pasting of the clipboard: the click is the point of the top left corner of the pasted set
    if (wantsPoint()) SHT.paste = false;
    else {
      const q = s2w(sx, sy);
      sheetClipPlace({ x: Math.round(q.x), y: Math.round(q.y) });
      return true;
    }
  }
  if (wantsPoint()) return false;
  const sh = shCur();
  if (!sh) return false;
  const p = s2w(sx, sy);
  if (pickEnt(sx, sy)) return false;
  const sel = itemById(sh, SHT.sel);
  if (sel && !sel.vlock && uiHooks.sheetCube && uiHooks.sheetCube.click(sel, w2s, vpDirOf, sx, sy, pushUndo))
    return true;
  if (sel && !sel.lock)
    for (const [hx, hy, k] of handles(sel)) {
      const s = w2s({ x: hx, y: hy });
      if (Math.hypot(s.x - sx, s.y - sy) < picHandleSize().hit) {
        SHT.drag = {
          mode: vpPoly(sel) ? 'vtx' : 'size',
          k,
          it: sel,
          p0: p,
          o: { x: sel.x, y: sel.y, w: sel.w, h: sel.h, poly: vpPoly(sel) && sel.poly.map(q => ({ ...q })) },
          keep: keepStart(sel),
          moved: false
        };
        return true;
      }
    }
  const it = itemAt(p);
  if (!it) {
    if (SHT.sel != null) {
      SHT.sel = null;
      renderPanel();
      dirty();
    }
    return false;
  }
  SHT.sel = it.id;
  if (!it.lock)
    SHT.drag = {
      mode:
        ev && ev.altKey && !it.vlock && it.t === 'vp' && it.src.k === 'plan'
          ? 'pan'
          : ev && ev.altKey && it.t === 'pic' && (it.fit === 'fill' || it.fit === 'crop')
            ? 'picpan'
            : 'move',
      it,
      p0: p,
      o: {
        x: it.x,
        y: it.y,
        w: it.w,
        h: it.h,
        cx: it.src && it.src.cx,
        cy: it.src && it.src.cy,
        cu: it.cu,
        cv: it.cv,
        poly: vpPoly(it) && it.poly.map(q => ({ ...q }))
      },
      moved: false
    };
  renderPanel();
  dirty();
  return true;
};
uiHooks.sheetMove = (sx, sy) => {
  const d = SHT.drag;
  if (SHT.on && SHT.paste) {
    SHT.mx = sx;
    SHT.my = sy;
    dirty();
    return true;
  }
  if (SHT.on && !d && SHT.win == null && uiHooks.sheetCube) {
    const sel = itemById(shCur(), SHT.sel);
    if (sel && !sel.vlock) uiHooks.sheetCube.hover(sel, w2s, vpDirOf, sx, sy);
  }
  if (!SHT.on || !d) return false;
  if (winDrag(d, sx, sy)) return true;
  const p = s2w(sx, sy);
  const dx = p.x - d.p0.x,
    dy = p.y - d.p0.y;
  if (!d.moved && Math.hypot(dx, dy) * view.k < 3) return true;
  if (!d.moved) {
    pushUndo();
    d.moved = true;
  }
  const it = d.it,
    o = d.o;
  const r1 = v => Math.round(v);
  if (d.mode === 'move') {
    it.x = r1(o.x + dx);
    it.y = r1(o.y + dy);
    if (o.poly) it.poly = o.poly.map(q => ({ x: q.x + it.x - o.x, y: q.y + it.y - o.y }));
  } else if (d.mode === 'picpan') {
    picPanBy(it, { cu: o.cu, cv: o.cv }, dx, dy);
  } else if (d.mode === 'pan') {
    // the content follows the pointer (the window may be turned)
    const N = vpN(it),
      m = turnP(-vpAng(it), { x: dx * N, y: dy * N });
    it.src.cx = Math.round(o.cx - m.x);
    it.src.cy = Math.round(o.cy - m.y);
  } else if (d.mode === 'vtx') {
    // a vertex of the contour moves (a mid-edge point first becomes a vertex); the content stays on the paper
    let i = +d.k.slice(1);
    if (d.k[0] === 'm') {
      const q = o.poly[(i + 1) % o.poly.length];
      it.poly = o.poly.map(v => ({ ...v }));
      it.poly.splice(i + 1, 0, { x: (o.poly[i].x + q.x) / 2, y: (o.poly[i].y + q.y) / 2 });
      i++;
      d.k = 'v' + i;
      o.poly = it.poly.map(v => ({ ...v }));
    }
    it.poly[i] = { x: Math.round(o.poly[i].x + dx), y: Math.round(o.poly[i].y + dy) };
    boxFromPoly(it);
    keepEnd(it, d.keep);
  } else {
    let { x, y, w, h } = o;
    if (d.k.includes('w')) {
      x = r1(o.x + dx);
      w = o.w - (x - o.x);
    }
    if (d.k.includes('e')) w = r1(o.w + dx);
    if (d.k.includes('s')) {
      y = r1(o.y + dy);
      h = o.h - (y - o.y);
    }
    if (d.k.includes('n')) h = r1(o.h + dy);
    if (it.t === 'pic' && !it.free) ({ x, y, w, h } = picKeepRatio(o, d.k, w, h));
    if (w >= 10 && h >= 10) {
      Object.assign(it, { x, y, w, h });
      // the content stays where it is on the paper: only the frame moves over it
      keepEnd(it, d.keep);
    }
  }
  dirty();
  return true;
};
uiHooks.sheetUp = () => {
  const d = SHT.drag;
  SHT.drag = null;
  // the orbit / pan inside a window is committed when the window is left
  if (d && d.moved && d.mode !== 'orbit' && d.mode !== 'wpan') {
    changed();
    renderPanel();
  }
  return !!d;
};
uiHooks.sheetDbl = (sx, sy) => {
  if (!SHT.on) return false;
  const sh = shCur();
  if (!sh) return false;
  const pv = paperView();
  const p = { x: (sx - W / 2) / pv.k + pv.x, y: (H / 2 - sy) / pv.k + pv.y };
  if (SHT.win != null) {
    const it = itemById(sh, SHT.win);
    if (it && !vpHas(it, p)) {
      exitMS();
      return true;
    }
    return SHT.ms == null;
  }
  const it = itemAt(p);
  if (!it) return false;
  if (winKind(it)) enterMS(it);
  else if (it.t === 'spec' && it.src && it.src.vid) openVed({ select: it.src.vid });
  return true;
};
uiHooks.sheetEsc = () => {
  if (!SHT.on) return false;
  if (SHT.paste) {
    SHT.paste = false;
    log('Вставка отменена');
    dirty();
    return true;
  }
  if (SHT.win != null && !commandsState.cmd && !S.sel.size) {
    exitMS();
    return true;
  }
  if (SHT.sel != null && !commandsState.cmd && !S.sel.size) {
    SHT.sel = null;
    renderPanel();
    dirty();
    return true;
  }
  return false;
};
uiHooks.sheetDel = () => {
  if (!SHT.on || SHT.win != null || S.sel.size) return false;
  const sh = shCur();
  const it = itemById(sh, SHT.sel);
  if (!it) return false;
  pushUndo();
  sh.items = sh.items.filter(x => x !== it);
  SHT.sel = null;
  changed();
  renderPanel();
  return true;
};

/* ---------- clipboard of the sheet: Ctrl+C / X / V / D on the paper, between the sheets ---------- */
/**
 * The clipboard of the sheets (in the memory of the session): { items, ents, att, base, n } — copies of the selected item of the sheet
 * (a viewport, a ведомость with all its settings, a picture …), of the selected paper annotations (texts, lines, dimensions …) and of the
 * annotations drawn over the copied viewports (att, they keep their link to the viewport); base is the top left corner of the set on the paper.
 */
let SCLIP = null;
/** The box [x0, y0, x1, y1] of an item of the sheet on the paper (mm). */
const itemBox = i =>
  Number.isFinite(i.w) && Number.isFinite(i.h)
    ? [i.x, i.y, i.x + i.w, i.y + i.h]
    : [Math.min(i.x, i.x2 ?? i.x), Math.min(i.y, i.y2 ?? i.y), Math.max(i.x, i.x2 ?? i.x), Math.max(i.y, i.y2 ?? i.y)];
/** A deep copy of plain data. */
const clone = o => JSON.parse(JSON.stringify(o));
/** Selected paper annotations of the current sheet (S.sel ∩ 'P<id>'). */
const paperSel = sh => S.ents.filter(e => S.sel.has(e.id) && e.vp === 'P' + sh.id);
/** True when the sheets have something in the clipboard. */
const sheetClipHas = () => !!SCLIP;
/** The number of selected things on the paper of the current sheet (the item and the annotations); 0 outside the paper of a sheet. */
uiHooks.sheetSel = () => {
  if (!SHT.on || SHT.win != null) return 0;
  const sh = shCur();
  return sh ? (itemById(sh, SHT.sel) ? 1 : 0) + paperSel(sh).length : 0;
};
uiHooks.sheetClipHas = sheetClipHas;
/** The bounding box [x0, y0, x1, y1] of the clipboard set on the paper. */
function sclipBox(c) {
  const xs = [],
    ys = [];
  for (const i of c.items) {
    const b = itemBox(i);
    xs.push(b[0], b[2]);
    ys.push(b[1], b[3]);
  }
  for (const e of c.ents)
    for (const q of samplePts(e)) {
      xs.push(q.x);
      ys.push(q.y);
    }
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
}
/**
 * Ctrl+C / Ctrl+X on the paper of a sheet: copies (cuts) the selected item and the selected annotations into the clipboard of the sheets.
 * A cut is one step of the undo. Returns false when the sheet paper is not on (the model clipboard works then).
 */
function sheetClipCopy(cut) {
  if (!SHT.on || SHT.win != null) return false;
  const sh = shCur();
  if (!sh) return false;
  const it = itemById(sh, SHT.sel);
  const es = paperSel(sh);
  if (!it && !es.length) {
    log('Ничего не выбрано', true);
    return true;
  }
  if (cut && it && it.lock) {
    log('Элемент закреплён — сначала снимите «Закрепить»', true);
    return true;
  }
  const items = it ? [clone(it)] : [];
  const att = it ? S.ents.filter(e => e.vp === it.id).map(clone) : [];
  const c = { items, ents: es.map(clone), att, base: { x: 0, y: 0 }, n: items.length + es.length };
  const b = sclipBox(c);
  if (!b) return true;
  c.base = { x: b[0], y: b[3] };
  SCLIP = c;
  clipState.kind = 'sheet';
  if (cut) {
    pushUndo();
    const gone = new Set([...es.map(e => e.id), ...att.map(e => e.id)]);
    if (it) sh.items = sh.items.filter(x => x !== it);
    entsSet(S.ents.filter(e => !gone.has(e.id)));
    SHT.sel = null;
    selClear();
    changed();
    selChanged();
    renderPanel();
    dirty();
    log(`Вырезано с листа: ${c.n} · Ctrl+V на этом или другом листе — вставить`);
  } else log(`Скопировано с листа: ${c.n} · Ctrl+V — вставить (на этом или другом листе)`);
  return true;
}
/**
 * Puts the clipboard of the sheets on the current sheet so that the top left corner of the set is at `at` (paper mm). New ids; the settings of a
 * ведомость (source, part, columns, filter) stay in its item; the annotations of a viewport follow the new viewport; a ведомость that no longer
 * exists is not pasted. One step of the undo. Returns the number of pasted things.
 */
function sheetClipPlace(at) {
  SHT.paste = false;
  const sh = shCur();
  if (!SCLIP || !sh) return 0;
  const c = SCLIP;
  const d = { x: at.x - c.base.x, y: at.y - c.base.y };
  pushUndo();
  const idMap = new Map();
  const made = [];
  let skip = 0;
  for (const src of c.items) {
    if (src.t === 'spec' && src.src && src.src.vid && !vedById(src.src.vid)) {
      skip++;
      continue;
    }
    const n = clone(src);
    n.id = newItemId();
    n.x += d.x;
    n.y += d.y;
    if (Number.isFinite(n.x2)) n.x2 += d.x;
    if (Number.isFinite(n.y2)) n.y2 += d.y;
    if (Array.isArray(n.poly)) n.poly = n.poly.map(q => ({ ...q, x: q.x + d.x, y: q.y + d.y }));
    idMap.set(src.id, n.id);
    sh.items.push(n);
    made.push(n);
  }
  const ents = [];
  for (const e of c.ents) {
    const n = mapEnt(e, q => ({ x: q.x + d.x, y: q.y + d.y }), 0);
    n.id = newId();
    n.vp = 'P' + sh.id;
    ents.push(n);
  }
  for (const e of c.att) {
    if (!idMap.has(e.vp)) continue;
    const n = clone(e);
    n.id = newId();
    n.vp = idMap.get(e.vp);
    ents.push(n);
  }
  entsPush(...ents);
  for (const n of made) SHT.ras.delete(n.id);
  const paper = ents.filter(e => e.vp === 'P' + sh.id);
  SHT.sel = made.length ? made[made.length - 1].id : null;
  if (paper.length && !made.length) selSet(paper.map(e => e.id));
  else selClear();
  changed();
  selChanged();
  renderPanel();
  dirty();
  const k = made.length + ents.length;
  log(
    skip ? `Вставлено: ${k} · ведомость удалена из проекта, её не вставили` : `Вставлено на лист «${sh.name}»: ${k}`,
    !k
  );
  return k;
}
/** Ctrl+V on the sheet: waits for the click that sets the top left corner of the set (Esc — cancel). */
function sheetClipPaste(here) {
  if (!SCLIP || clipState.kind !== 'sheet') {
    log(
      clipState.kind === 'model' ? 'В лист нельзя вставить объекты модели: скопируйте элемент листа' : 'Буфер пуст',
      true
    );
    return true;
  }
  if (here) {
    sheetClipPlace({ x: Math.round(here.x), y: Math.round(here.y) });
    return true;
  }
  SHT.paste = true;
  log('Вставка: щёлкните точку — левый верхний угол набора · Esc — отмена');
  dirty();
  return true;
}
/** The preview of the pasting: the dashed frames of the items and the box of the annotations at the pointer. */
function sheetClipGhost() {
  if (!SHT.paste || !SCLIP || SHT.mx == null) return;
  const q = s2w(SHT.mx, SHT.my);
  const d = { x: Math.round(q.x) - SCLIP.base.x, y: Math.round(q.y) - SCLIP.base.y };
  const boxes = SCLIP.items.map(itemBox);
  const eb = sclipBox({ items: [], ents: SCLIP.ents });
  if (eb) boxes.push(eb);
  ctx.save();
  ctx.strokeStyle = '#2f7de1';
  ctx.fillStyle = 'rgba(47,125,225,0.10)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.4;
  for (const b of boxes) {
    const a = w2s({ x: b[0] + d.x, y: b[1] + d.y }),
      z = w2s({ x: b[2] + d.x, y: b[3] + d.y });
    ctx.fillRect(Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(z.x - a.x), Math.abs(z.y - a.y));
    ctx.strokeRect(Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(z.x - a.x), Math.abs(z.y - a.y));
  }
  ctx.restore();
}
/**
 * The entrance of the common clipboard commands (ui/context-menu.js, keyboard, menus) for the sheets: op 'copy' | 'cut' | 'paste' | 'dup'.
 * `here` — the paper point of «Вставить здесь» (without it the paste waits for a click). Returns true when the command was handled here: on the
 * paper of a sheet always; in the model only the pasting of a sheet clipboard (it is refused with a message: the spaces are not mixed).
 */
function sheetClip(op, here) {
  const paper = SHT.on && SHT.win == null;
  if (op === 'paste') {
    if (paper) return sheetClipPaste(here);
    if (clipState.kind === 'sheet') {
      log('Элементы листа нельзя вставить в модель — откройте лист и вставьте там', true);
      return true;
    }
    return false;
  }
  if (!paper) return false;
  if (op === 'dup') {
    if (!sheetClipCopy(false) || !SCLIP) return true;
    sheetClipPlace({ x: SCLIP.base.x + 8, y: SCLIP.base.y - 8 });
    return true;
  }
  return sheetClipCopy(op === 'cut');
}
uiHooks.sheetClip = sheetClip;
picUi.panel = () => renderPanel();
picUi.dirty = () => dirty();
picUi.camSources = () => camSources();
picUi.camItem = o => addCamVp({ items: [] }, o);
picUi.at = (cx, cy) => {
  const c = $('#cv');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const q = s2w(cx - r.left, cy - r.top);
  return { x: Math.round(q.x), y: Math.round(q.y) };
};

/* ---------- adding items ---------- */
function freeSpot(sh, w, h) {
  const [x0, y0, x1, y1] = shInner(sh);
  const step = 10;
  const overl = (x, y) =>
    sh.items.some(i => x < i.x + i.w + 8 && x + w + 8 > i.x && y < i.y + i.h + 12 && y + h + 12 > i.y);
  for (let y = y1 - h - 12; y >= y0 + 60; y -= step)
    for (let x = x0 + 10; x + w <= x1 - 5; x += step) if (!overl(x, y)) return { x, y };
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, taken: true };
}
/** Box { x0, y0, x1, y1 } of the building elements of a level (a default box when it has none). */
function levelBox(lv) {
  let b = null;
  withLv(lv, () => {
    for (const e of S.ents) {
      if (e.vp != null) continue;
      if (!['wall', 'slab', 'floorz', 'col', 'kitchen', 'casework', 'kisland', 'fix', 'stair'].includes(e.type))
        continue;
      for (const p of samplePts(e) || []) {
        if (!p || !Number.isFinite(p.x)) continue;
        if (!b) b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        b.x0 = Math.min(b.x0, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.x1 = Math.max(b.x1, p.x);
        b.y1 = Math.max(b.y1, p.y);
      }
    }
  });
  return b || { x0: -3000, y0: -3000, x1: 3000, y1: 3000 };
}
export function addPlanVp(sh, o = {}) {
  const lv = o.lv ?? LV().cur;
  const b = levelBox(lv);
  const [x0, y0, x1, y1] = shInner(sh);
  const aw = (x1 - x0) * 0.8,
    ah = (y1 - y0 - 60) * 0.85;
  const mw = b.x1 - b.x0 + 1600,
    mh = b.y1 - b.y0 + 1600;
  let N = o.scale || SCALES.find(s => s >= 10 && mw / s <= aw && mh / s <= ah) || 100;
  const sizeAt = n => [
    Math.min(Math.round(mw / n), Math.round(x1 - x0 - 10)),
    Math.min(Math.round(mh / n), Math.round(y1 - y0 - 70))
  ];
  let [w, h] = sizeAt(N);
  let pos = o.x != null ? o : freeSpot(sh, w, h);
  const crowded = o.x == null && pos.taken && !o.w;
  const it = {
    id: newItemId(),
    t: 'vp',
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w: o.w || w,
    h: o.h || h,
    scale: N,
    title: o.title || '',
    src: { k: 'plan', lv, cx: Math.round((b.x0 + b.x1) / 2), cy: Math.round((b.y0 + b.y1) / 2) },
    layers: o.preset ? { ...VP_PRESET[o.preset] } : o.layers || null,
    preset: o.preset || ''
  };
  if (['el', 'water', 'heat', 'vent'].includes(o.preset)) it.src.nv = true;
  if (o.snap) vpSnapshot(it);
  sh.items.push(it);
  // no room for it: all plans of the sheet get one common scale and stand side by side
  if (crowded) arrangePlans(sh);
  return it;
}
/** Plans of a sheet (not locked) in a row or a column at the largest common standard scale that fits. */
function arrangePlans(sh) {
  const vps = sh.items.filter(
    i => i.t === 'vp' && i.src.k === 'plan' && !i.lock && !i.vlock && !i.poly && !i.src.clipR
  );
  if (!vps.length) return false;
  const [x0, y0, x1, y1] = shInner(sh);
  const W_ = x1 - x0 - 20,
    H_ = y1 - y0 - 70;
  const others = sh.items.filter(i => !vps.includes(i));
  // model size of each plan (what it shows now, at its scale)
  const ms = vps.map(i => [i.w * vpN(i), i.h * vpN(i)]);
  const gap = 12;
  for (const n of SCALES.filter(s => s >= 20)) {
    const sz = ms.map(([w, h]) => [Math.round(w / n), Math.round(h / n)]);
    const row =
      sz.reduce((a, [w]) => a + w, 0) + gap * (sz.length - 1) <= W_ && Math.max(...sz.map(q => q[1])) + 10 <= H_;
    const col =
      sz.reduce((a, [, h]) => a + h + 10, 0) + gap * (sz.length - 1) <= H_ && Math.max(...sz.map(q => q[0])) <= W_;
    if (!row && !col) continue;
    let x = x0 + 10,
      y = y1 - 12;
    vps.forEach((it, k) => {
      const [w, h] = sz[k];
      it.scale = n;
      it.w = w;
      it.h = h;
      if (row) {
        it.x = Math.round(x);
        it.y = Math.round(y1 - 12 - h);
        x += w + gap;
      } else {
        it.x = Math.round(x0 + 10);
        it.y = Math.round(y - h);
        y -= h + gap + 10;
      }
    });
    // anything else that now overlaps goes to free room
    for (const o of others)
      if (vps.some(i => o.x < i.x + i.w && o.x + o.w > i.x && o.y < i.y + i.h && o.y + o.h > i.y)) {
        sh.items = sh.items.filter(q => q !== o);
        const p = freeSpot(sh, o.w, o.h);
        o.x = Math.round(p.x);
        o.y = Math.round(p.y);
        sh.items.push(o);
      }
    return true;
  }
  return false;
}
/**
 * Sizes the frame of a camera viewport by its content: the smallest standard scale (not below `minN`) at which the whole view
 * fits the sheet, and the frame of exactly that size, placed in free room. A perspective view keeps its frame.
 */
function fitCamFrame(sh, it, minN) {
  const c = camContentSize(it);
  if (!c || !(c.w > 0) || !(c.h > 0)) return;
  const [x0, y0, x1, y1] = shInner(sh);
  const aw = x1 - x0 - 20,
    ah = y1 - y0 - 70;
  const N =
    SCALES.find(n => n >= minN && (c.w * 1.06) / n <= aw && (c.h * 1.06) / n <= ah) ||
    Math.ceil(Math.max((c.w * 1.06) / aw, (c.h * 1.06) / ah));
  it.w = Math.max(40, Math.ceil((c.w * 1.06) / N));
  it.h = Math.max(30, Math.ceil((c.h * 1.06) / N));
  it.src.fit = true;
  it.src.tgt = null;
  camFor(it, camGeo(it));
  it.scale = N;
  it.src.fit = false;
  sh.items = sh.items.filter(i => i !== it);
  const pos = freeSpot(sh, it.w, it.h);
  it.x = Math.round(pos.x);
  it.y = Math.round(pos.y);
  sh.items.push(it);
}
export function addCamVp(sh, o = {}) {
  const w = o.w || 160,
    h = o.h || 110;
  const pos = o.x != null ? o : freeSpot(sh, w, h);
  const it = {
    id: newItemId(),
    t: 'vp',
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w,
    h,
    scale: o.scale || 0,
    title: o.title || '',
    src: {
      k: 'cam',
      view: o.view || 'iso',
      dir: o.dir || null,
      from: o.from ?? null,
      ids: o.ids || null,
      style: o.style || 'lines',
      persp: !!o.persp,
      fit: true,
      allLv: o.allLv,
      cutZ: o.cutZ || 0
    },
    layers: o.preset ? { ...VP_PRESET[o.preset] } : null,
    dims3: []
  };
  const src = o.from != null ? byId(o.from) : null;
  if (src && src.type === 'sect') {
    const d = { x: -(src.b.y - src.a.y), y: src.b.x - src.a.x };
    const l = Math.hypot(d.x, d.y) || 1;
    const sd = src.flip ? -1 : 1;
    it.src.dir = [(d.x / l) * sd, (d.y / l) * sd, 0];
    it.src.allLv = false;
    it.title = it.title || (src.kind === 'elev' ? 'Развёртка ' : 'Разрез ') + (src.name || '');
  }
  if (src && src.type === 'view3' && src.kind === 'c' && src.orient !== 'h' && src.pts && src.pts.length > 1) {
    const [a, b] = src.pts;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const sd = src.flip ? -1 : 1;
    it.src.dir = [(-(b.y - a.y) / l) * sd, ((b.x - a.x) / l) * sd, 0];
    it.src.allLv = false;
    it.title = it.title || src.name || '';
  } else if (src && src.type === 'view3') {
    it.src.view = src.kind === 'box' || src.kind === 'sb' ? 'iso' : 'top';
    if (src.kind === 'sb' && src.vw && src.vw.dir) it.src.dir = src.vw.dir.slice();
    it.src.allLv = false;
    it.title = it.title || src.name || '';
  }
  sh.items.push(it);
  return it;
}
/** «На лист» from the views dialog: onto the current sheet (a new one if there are none), then show it. */
uiHooks.viewToSheet = id => {
  pushUndo();
  const P_ = proj();
  let sh = shCur() || addSheet();
  let it = addViewVp(sh, id);
  if (!it) return;
  // no free room on the current sheet: the view gets a sheet of its own
  const over = sh.items.some(
    i => i !== it && it.x < i.x + i.w && it.x + it.w > i.x && it.y < i.y + i.h && it.y + it.h > i.y
  );
  if (over) {
    sh.items = sh.items.filter(i => i !== it);
    sh = addSheet(vpTitle(it) || it.title);
    it = addViewVp(sh, id);
  }
  changed();
  setWS('proj');
  goSheet(sh.id);
  SHT.sel = it.id;
  renderPanel();
  log(`Вид «${vpTitle(it)}» поставлен на лист «${sh.name}» (${shIndex(sh) + 1} из ${P_.sheets.length})`);
};
/**
 * Any project view (менеджер «Проектные виды») onto the sheet: the plan with its scale and layers, a node in a round
 * frame with the wall layers, sections / elevations / engineering views / 3D section boxes as camera viewports.
 */
export function addViewVp(sh, id, o = {}) {
  const v = viewsList().find(x => String(x.id) === String(id));
  if (!v) return null;
  const cfg = vwOf(v);
  const layNames = cfg.layers && Object.values(cfg.layers).includes(false) ? { ...cfg.layers } : null;
  let it;
  if (v.type === 'plan')
    it = addPlanVp(sh, { scale: cfg.scale || undefined, title: o.title || 'План этажа', snap: true, ...o });
  else if (v.type === 'stage') {
    if (uiHooks.stageCapture) uiHooks.stageCapture();
    it = addPlanVp(sh, { scale: v.st.scale || undefined, title: o.title || v.st.n, snap: true, ...o });
    it.src.stage = v.st.id;
  } else if (v.type === 'node') {
    const e = v.e;
    const N = cfg.scale || 10;
    const sz = Math.max(20, Math.round((2.3 * e.r) / N));
    const pos = o.x != null ? o : freeSpot(sh, sz, sz);
    it = addPlanVp(sh, { scale: N, x: pos.x, y: pos.y, w: sz, h: sz, title: o.title || v.name });
    Object.assign(it.src, { cx: Math.round(e.c.x), cy: Math.round(e.c.y), clipR: e.r, pie: true, node: e.id });
  } else {
    const style = cfg.style || (v.type === 'v3sb' ? 'revit' : 'lines');
    it = addCamVp(sh, { from: v.e.id, scale: cfg.scale || 0, title: o.title || v.name, style, ...o });
    if (o.w) {
      if (cfg.scale) {
        it.src.fit = false;
        it.scale = cfg.scale;
      }
    } else fitCamFrame(sh, it, cfg.scale || 0);
    if (v.type === 'sect' || v.type === 'elev' || v.type === 'v3c') it.src.depth = cfg.depth;
  }
  if (v.type !== 'stage') {
    if (cfg.stage != null && stageById(cfg.stage)) it.src.stage = cfg.stage;
    if (cfg.phase) it.src.phase = cfg.phase;
  }
  it.layNames = v.type === 'stage' ? null : layNames;
  // the calculation overlays set in the view (core/overlays.js); none — «как в модели»
  it.ovl = v.type === 'plan' || v.type === 'stage' ? { ...(it.ovl || {}), ...(cfg.ovl || {}) } : null;
  it.view = String(v.id);
  return it;
}
export function addImg(sh, src, o = {}) {
  const d = imgSvg({ src });
  const [x0, y0, x1, y1] = shInner(sh);
  let w = o.w,
    h = o.h;
  if (!w) {
    const k = Math.min(
      (x1 - x0 - 20) / (d ? d.w : 200),
      (y1 - y0 - 80) / (d ? d.h : 150),
      src.k === 'scheme' ? 1 : 0.9
    );
    w = Math.round((d ? d.w : 200) * k);
    h = Math.round((d ? d.h : 150) * k);
  }
  const pos = o.x != null ? o : freeSpot(sh, w, h);
  const it = {
    id: newItemId(),
    t: 'img',
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w,
    h,
    src,
    title: o.title || '',
    showTitle: o.showTitle
  };
  sh.items.push(it);
  return it;
}
/** A new sheet «Коллекторный узел — изометрия» (A3, landscape) with the output graphic of the collector node id: mode 'asm' (assembly) or 'exp' (with the parts taken out). The scheme stays a separate sheet. Returns the sheet. */
export function addMfIsoSheet(id, mode) {
  const sh = addSheet(mode === 'exp' ? 'Коллекторный узел — изометрия с выносом' : 'Коллекторный узел — изометрия', {
    fmt: 'A3',
    orient: 'land'
  });
  const [x0, y0] = shInner(sh);
  const it = addImg(
    sh,
    { k: 'mfiso', id, mode: mode === 'exp' ? 'exp' : 'asm' },
    { x: x0 + 2, y: 24, w: 375, h: 255, showTitle: false }
  );
  it.frame = false;
  return sh;
}
/** «На лист» of a collector node: one undo step (the node must be of version 2: the caller migrates it); goes to the new sheet. Returns the sheet or null. */
export function mfIsoToSheet(id, mode) {
  const e = byId(id);
  if (!e) return null;
  pushUndo();
  const sh = addMfIsoSheet(id, mode);
  changed();
  setWS('proj');
  goSheet(sh.id);
  renderPanel();
  log(
    `Коллекторный узел на листе «${sh.name}» (${shIndex(sh) + 1} из ${proj().sheets.length}); схема остаётся отдельным листом`
  );
  return sh;
}
export function addSpec(sh, o = {}) {
  const [x0, y0, x1, y1] = shInner(sh);
  const w = 185,
    h = Math.min(250, y1 - y0 - 70);
  const pos = o.x != null ? o : { x: x1 - w - 2, y: y0 + 60 };
  const it = {
    id: newItemId(),
    t: 'spec',
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w,
    h,
    src: { sec: o.sec || '', rh: 6 },
    title: o.title || 'Спецификация'
  };
  sh.items.push(it);
  return it;
}
/** The place the stamp of a sheet takes: [x, y, x2, y2] (paper mm, y up), null when there is none. */
function vedStampRect(sh) {
  const [x0, y0, x1] = shInner(sh);
  const st = sh.stamp || proj().tpl.stamp;
  const idx = proj().sheets.indexOf(sh);
  if (sh.frame === false) return null;
  if (st === 'gost3' || (st === 'gost3s' && idx === 0)) return [x1 - 185, y0, x1, y0 + 55];
  if (st === 'gost3s') return [x1 - 185, y0, x1, y0 + 15];
  if (st === 'studio') return [x1 - 180, y0, x1, y0 + 20];
  if (st === 'custom') {
    const cs = customStamp();
    return [x1 - cs.w, y0, x1, y0 + (cs.h || 55)];
  }
  return null;
}
/** The boxes on a sheet that a table must not cover: the stamp and every object of the sheet (except `skip`), as [x, y, x2, y2]. */
function vedObstacles(sh, skip) {
  const out = [];
  const st = vedStampRect(sh);
  if (st) out.push(st);
  for (const i of sh.items) {
    if (i === skip) continue;
    if (Number.isFinite(i.w) && Number.isFinite(i.h) && Number.isFinite(i.x) && Number.isFinite(i.y))
      out.push([i.x, i.y, i.x + i.w, i.y + i.h]);
    else if (Number.isFinite(i.x2) && Number.isFinite(i.y2) && Number.isFinite(i.x) && Number.isFinite(i.y))
      out.push([Math.min(i.x, i.x2), Math.min(i.y, i.y2), Math.max(i.x, i.x2), Math.max(i.y, i.y2)]);
  }
  return out;
}
/**
 * A free place for a column of the width w on a sheet: the frame minus the stamp and the margins minus the boxes of all the objects (never over one).
 * The columns go from the left: the leftmost place whose height is enough for the whole table (`need`) or for 60 % of the best one; not less than `minH`.
 * o: { minH, need, minX }. Returns { x, y (the bottom), h (the free height) } or null.
 */
function vedFreeSlot(sh, w, o = {}) {
  const G = 2;
  const [x0, y0, x1, y1] = shInner(sh);
  const obs = vedObstacles(sh);
  const minX = o.minX != null ? o.minX : x0 + G;
  const xs = new Set([x0 + G, ...obs.map(b => b[2] + G), x1 - G - w]);
  const cand = [];
  for (const x of [...xs].sort((a, b) => a - b)) {
    if (x < minX - 0.01 || x + w > x1 - G + 0.01) continue;
    // free intervals of y in [x, x + w]
    const bl = obs
      .filter(b => b[0] < x + w + G && b[2] > x - G && b[3] > y0 && b[1] < y1)
      .map(b => [b[1] - G, b[3] + G])
      .sort((a, b) => a[0] - b[0]);
    let best = null,
      cur = y0 + G;
    for (const [a, b2] of [...bl, [y1 - G + G, Infinity]]) {
      const top = Math.min(a, y1 - G);
      if (top - cur > (best ? best.h : 0)) best = { y: cur, h: top - cur };
      cur = Math.max(cur, b2);
    }
    if (best && best.h >= (o.minH || 30)) cand.push({ x, ...best });
  }
  if (!cand.length) return null;
  const maxH = Math.max(...cand.map(c => c.h));
  const thr = Math.min(o.need || Infinity, 0.6 * maxH);
  return cand.find(c => c.h >= thr - 0.01) || cand[0];
}
/**
 * A part of a ведомость on a sheet: a table item (`t: 'spec'`, src.vid, src.part). The width is the natural width of the columns (not wider than the
 * frame), the height the free height of the place (less when the rest of the table is shorter). Without o.x / o.y the place is found by vedFreeSlot,
 * never over another object; returns null when there is no place (`force`: the top left corner of the field, over other objects). o: { part, minX, x, y, w, h, force }. The caller does pushUndo / changed.
 */
export function addVedItem(sh, vid, o = {}) {
  const v = vedById(vid);
  const [x0, , x1] = shInner(sh);
  const w = Math.round(o.w || Math.min(x1 - x0 - 4, vedNatWidth(v)));
  const minH = vedMinH(v, w);
  let x = o.x,
    y = o.y,
    h = o.h;
  if (x == null || y == null) {
    const f = vedFreeSlot(sh, w, { minH, need: vedTotalH(v, w), minX: o.minX });
    if (f) {
      x = f.x;
      h = f.h;
      y = f.y;
    } else if (o.force) {
      // no free place: the top left corner of the work field (over other objects is allowed; the owner moves it)
      const [, a0, , a1] = shInner(sh);
      x = x0 + 2;
      h = Math.max(30, Math.min(vedTotalH(v, w), a1 - a0 - 4));
      y = a1 - 2 - h;
    } else return null;
  }
  const it = {
    id: newItemId(),
    t: 'spec',
    x: Math.floor(x),
    y: Math.floor(y),
    w,
    h: Math.floor(h),
    src: { vid, part: o.part || 0 },
    title: v ? v.name : 'Ведомость',
    showTitle: false
  };
  sh.items.push(it);
  if (o.h == null) {
    // the last part is not taller than its lines; the table is at the top of the place
    const sizes = vedSizesOf(vid);
    sizes[it.src.part] = [it.w, it.h];
    const Ly = vedPartLayout(v, sizes, it.src.part);
    if (Ly.rest === 0) {
      const last = Ly.lines[Ly.lines.length - 1];
      const nh = Math.max(Math.ceil(minH), Math.ceil((last ? last.y + last.h : Ly.titleH + Ly.headH) + 1));
      if (nh < it.h) {
        it.y += it.h - nh;
        it.h = nh;
      }
    }
  }
  return it;
}
/**
 * Adds the parts of a ведомость that its lines need: the next column goes to the right of the previous one in the free place of the same sheet
 * (the columns fill the sheet from the left), then the next sheet (a new one when there is none). Never over another object.
 * Returns the number of parts added. The caller does pushUndo / changed.
 */
export function vedSheetSync(vid) {
  const v = vedById(vid);
  if (!v) return 0;
  let added = 0;
  const P_ = proj();
  const cur = P_.cur;
  for (let g = 0; g < 80; g++) {
    const items = vedItems(vid);
    if (!items.length) break;
    const last = items[items.length - 1];
    if (vedPartLayout(v, vedSizesOf(vid), last.part).rest <= 0) break;
    const w = items[0].it.w;
    if (addVedItem(last.sh, vid, { part: last.part + 1, w, minX: last.it.x + last.it.w + 0.5 })) {
      added++;
      continue;
    }
    // the next sheet: a column from the left (a sheet of the previous part's format)
    const i = P_.sheets.indexOf(last.sh);
    let sh = P_.sheets[i + 1];
    if (sh && vedItems(vid).some(o => o.sh === sh)) sh = null;
    if (!sh || !vedFreeSlot(sh, w, { minH: vedMinH(v, w) }))
      sh = addSheet(`${v.name} (продолжение)`, { fmt: last.sh.fmt, orient: last.sh.orient });
    if (!addVedItem(sh, vid, { part: last.part + 1, w })) break;
    added++;
  }
  P_.cur = cur;
  return added;
}
/**
 * One more part of a ведомость after the last one: mode 'col' — a column to the right of the last part on its sheet (the free place; null when
 * there is none), 'new' — on a new sheet from the left. Returns the item or null. The caller does pushUndo / changed.
 */
function vedContinue(vid, mode) {
  const v = vedById(vid);
  const items = vedItems(vid);
  if (!v || !items.length) return null;
  const last = items[items.length - 1];
  if (vedPartLayout(v, vedSizesOf(vid), last.part).rest <= 0) return null;
  const w = items[0].it.w;
  if (mode === 'col') return addVedItem(last.sh, vid, { part: last.part + 1, w, minX: last.it.x + last.it.w + 0.5 });
  const sh = addSheet(`${v.name} (продолжение)`, { fmt: last.sh.fmt, orient: last.sh.orient });
  return addVedItem(sh, vid, { part: last.part + 1, w, force: true });
}
/** True when a sheet is open for editing now (the sheets workspace with a current sheet). */
export function vedSheetOpen() {
  return curWS === 'proj' && !!shCur();
}
/**
 * «На лист» of a ведомость: puts the first part on the sheet and nothing else is checked: target — a sheet id, 'new' (a new sheet) or none (the
 * current sheet; a new one when there is no sheet). The place is the free one when there is one, else the top left corner of the field (over other
 * objects is allowed). No sheets are created for the rest of the lines: when the table does not fit the first part stays and «Продолжить…»
 * (vedContinue, «Дополнить части») adds the next ones. A ведомость that is already on a sheet is not placed twice. One undo step; goes to the sheet.
 * Returns the item.
 */
export function vedToSheet(vid, target) {
  const v = vedById(vid);
  if (!v) return null;
  pushUndo();
  const placed = vedItems(vid);
  let sh = placed.length ? placed[0].sh : null;
  let it = placed.length ? placed[0].it : null;
  if (!it) {
    sh = target === 'new' ? null : (target && shById(target)) || shCur();
    if (!sh) sh = addSheet(v.name, shCur() ? { fmt: shCur().fmt, orient: shCur().orient } : undefined);
    it = addVedItem(sh, vid, { part: 0, force: true });
  }
  changed();
  setWS('proj');
  goSheet(sh.id);
  SHT.sel = it.id;
  renderPanel();
  dirty();
  const L0 = vedPartLayout(v, vedSizesOf(vid), 0);
  log(
    `Ведомость «${v.name}» ${placed.length ? 'уже на листе' : 'на листе'} «${sh.name}»` +
      (L0.rest > 0 && !placed.length ? `; строк не поместилось: ${L0.rest} — «Продолжить…» в свойствах таблицы` : '')
  );
  return it;
}
/** Furniture / kitchen drawing set: one sheet per page (the pages carry their own frame). */
function addFurnSet(kind, id) {
  const M = furnModel(kind, id);
  if (!M) return 0;
  const pages = furnSheets(M, null);
  pages.forEach((pg, i) => {
    const sh = addSheet(`${M.title} — ${pg.n}`, { fmt: 'A3', orient: 'land', frame: false, stamp: 'none' });
    sh.items.push({
      id: newItemId(),
      t: 'img',
      x: 0,
      y: 0,
      w: 420,
      h: 297,
      src: { k: 'furn', kind, id, page: i },
      showTitle: false
    });
  });
  return pages.length;
}
/** A starter set: general plan, furniture, electrics, plumbing, heating, 3D. */
export function addStarterSet() {
  const mk = (name, preset) => {
    const sh = addSheet(name);
    addPlanVp(sh, { preset, title: name });
    return sh;
  };
  mk('План расстановки мебели', 'furn');
  mk('План отделки и полов', 'fin');
  mk('План электрики', 'el');
  mk('План сантехники', 'water');
  mk('План отопления и тёплого пола', 'heat');
  const s3 = addSheet('Аксонометрия');
  addCamVp(s3, { view: 'iso', w: 250, h: 170, style: 'revit', title: 'Общий вид' });
}
/** Puts the dimensions of the arched windows and openings seen by a 3D viewport into it (the old ones are replaced); returns their number. */
export function vpArchDims(it) {
  const f = vpDirOf(it),
    l = Math.hypot(...f) || 1,
    fn = f.map(v => v / l);
  it.dims3 = (it.dims3 || []).filter(d => !d.ow);
  let n = 0;
  // an elevation / a section shows its own depth: the walls behind it get no dimensions
  const s = it.src.from != null ? byId(it.src.from) : null,
    cut = s && s.a && s.b ? { a: s.a, b: s.b, depth: +it.src.depth || +(s.vw || {}).depth || 4000 } : null;
  for (const e of query(['window', 'opening']))
    if (visible(e) && (!cut || archInView(e, fn, cut))) {
      const ds = archSheetDims(e, fn);
      it.dims3.push(...ds);
      n += ds.length;
    }
  return n;
}

/* ---------- 3D dimension command ---------- */
const AXP = { xy: [0, 0, 1], xz: [0, 1, 0], yz: [1, 0, 0] };
/* ---------- 3D dimension helpers (shared by РАЗМЕР3D and dimensions drawn on paper over a 3D view) ---------- */
function dim3Plane(cam, D) {
  let best = 'xy',
    bs = -1;
  for (const [k, N] of Object.entries(AXP)) {
    const dl = Math.hypot(...D) || 1;
    if (Math.abs(v3.dot(D, N)) / dl > 0.98) continue;
    const s_ = Math.abs(v3.dot(N, cam.f));
    if (s_ > bs) {
      bs = s_;
      best = k;
    }
  }
  return best;
}
function dim3Off(it, cam, d, p) {
  const g = dim3Geo({ ...d, off: 0 });
  const N = g.N;
  const px_ = p.x - (it.x + it.w / 2),
    py_ = p.y - (it.y + it.h / 2);
  if (cam.unproject && Math.abs(v3.dot(N, cam.f)) > 0.08) {
    const O = cam.unproject(px_, py_, -1e5);
    const t = v3.dot(N, v3.sub(d.a, O)) / v3.dot(N, cam.f);
    const X = [O[0] + cam.f[0] * t, O[1] + cam.f[1] * t, O[2] + cam.f[2] * t];
    return Math.round(v3.dot(v3.sub(X, d.a), g.o));
  }
  const A = camToPaper(it, cam, d.a),
    Q = camToPaper(it, cam, [d.a[0] + g.o[0] * 1000, d.a[1] + g.o[1] * 1000, d.a[2] + g.o[2] * 1000]);
  const ox = Q.x - A.x,
    oy = Q.y - A.y,
    l2 = ox * ox + oy * oy || 1;
  return Math.round((((p.x - A.x) * ox + (p.y - A.y) * oy) / l2) * 1000);
}
/** A 3D dimension from two model points; the measuring mode follows the axis when the points are aligned. */
function dim3Make(it, cam, a, b, m, loc) {
  const D = v3.sub(b, a);
  if (m === 'al') {
    const ax = [Math.abs(D[0]), Math.abs(D[1]), Math.abs(D[2])];
    const mx = Math.max(...ax),
      l = Math.hypot(...D);
    if (mx / l > 0.999) m = ['x', 'y', 'z'][ax.indexOf(mx)];
  }
  const pl = dim3Plane(cam, m === 'al' ? D : m === 'x' ? [1, 0, 0] : m === 'y' ? [0, 1, 0] : [0, 0, 1]);
  const d = { a, b, pl, m, off: 0 };
  if (loc) d.off = dim3Off(it, cam, d, loc);
  return d;
}

/* ---------- snapping on paper: the model through the viewports ---------- */
const SNAPW = [];
function camSnapsCached(it) {
  const key = JSON.stringify([effVer(), it.src, it.scale, it.w, it.h, it.x, it.y]);
  let c = SHT.snapC && SHT.snapC.get(it.id);
  if (!c || c.key !== key) {
    if (!SHT.snapC) SHT.snapC = new Map();
    c = { key, S: camSnaps(it) };
    SHT.snapC.set(it.id, c);
  }
  return c.S;
}
snapHooks.extra = (w, base, only) => {
  if (!SHT.on || SHT.win != null) return null;
  const sh = shCur();
  if (!sh) return null;
  const pv = { ...view };
  for (let i = sh.items.length - 1; i >= 0; i--) {
    const it = sh.items[i];
    if (it.t !== 'vp' || !vpHas(it, w)) continue;
    if (it.src.k === 'plan') {
      const restore = applyVpLayers(it),
        keepVp = docView.vp,
        keepAs = S.x.ascale;
      let r = null;
      try {
        Object.assign(view, vpModelView(it, pv));
        docView.vp = it.id;
        S.x.ascale = vpAnn(it);
        r = withLv(it.src.lv, () => findSnapAt(p2m(it, w), base && vpHas(it, base) ? p2m(it, base) : null, only));
      } finally {
        Object.assign(view, pv);
        docView.vp = keepVp;
        S.x.ascale = keepAs;
        restore();
      }
      if (r) return { p: m2p(it, r.p), k: r.k, vp: it.id };
    } else if (it.src.k === 'cam') {
      const S3 = camSnapsCached(it);
      const tol = 10 / view.k;
      let best = null,
        bd = tol;
      for (const q of S3.pts) {
        const d = Math.hypot(q.p.x - w.x, q.p.y - w.y);
        if (d < bd - 1e-6 || (best && Math.abs(d - bd) < 1e-6 && q.z < best.z)) {
          bd = d;
          best = q;
        }
      }
      if (best) {
        SNAPW.push({ p: { x: best.p.x, y: best.p.y }, w: best.w, vp: it.id });
        if (SNAPW.length > 200) SNAPW.splice(0, 100);
        return { p: { x: best.p.x, y: best.p.y }, k: best.k === 'mid' ? 'mid' : 'end', vp: it.id };
      }
    }
    return null;
  }
  return null;
};
/** Dimensions drawn on paper over a viewport belong to it: plan — in model coordinates, 3D — as a 3D dimension. */
uiHooks.annAdd = e => {
  if (!SHT.on || SHT.win != null || e.type !== 'dim' || typeof e.vp !== 'string' || !e.a || !e.b) return true;
  const sh = shCur();
  if (!sh) return true;
  const it = [...sh.items].reverse().find(i => i.t === 'vp' && vpHas(i, e.a) && vpHas(i, e.b));
  if (!it) return true;
  if (it.src.k === 'plan') {
    e.a = p2m(it, e.a);
    e.b = p2m(it, e.b);
    if (e.loc) e.loc = p2m(it, e.loc);
    e.vp = it.id;
    SHT.ras.delete(it.id);
    return true;
  }
  const near = p => SNAPW.filter(s => s.vp === it.id && Math.hypot(s.p.x - p.x, s.p.y - p.y) < 1e-6).pop();
  const wa = near(e.a),
    wb = near(e.b);
  if (!wa || !wb) {
    log(
      'Размер над 3D-видом: обе точки должны быть привязаны к вершинам или серединам рёбер модели — оставлен как размер листа',
      true
    );
    return true;
  }
  const S3 = camSnapsCached(it);
  it.dims3 = it.dims3 || [];
  it.dims3.push(dim3Make(it, S3.cam, wa.w, wb.w, 'al', e.loc));
  SHT.ras.delete(it.id);
  changed();
  log(`Размер ${Math.round(dim3Geo(it.dims3[it.dims3.length - 1]).val)} мм — в 3D-виде «${vpTitle(it)}»`);
  return false;
};
/** annotation scale of a viewport (its own or the viewport scale) */
const vpAnn = it => +it.ascale || vpN(it);

export function mkDim3() {
  const sh = shCur();
  let it = itemById(sh, SHT.sel);
  if (it && !(it.t === 'vp' && it.src.k === 'cam')) it = null;
  let S3 = null,
    a = null,
    b = null,
    last = null,
    m = 'al',
    pl = null;
  const snapsOf = () => {
    if (!S3 && it) S3 = camSnaps(it);
    return S3;
  };
  const pick = (p, tolMm) => {
    const Sx = snapsOf();
    if (!Sx) return null;
    let best = null,
      bd = tolMm;
    for (const q of Sx.pts) {
      const d = Math.hypot(q.p.x - p.x, q.p.y - p.y);
      if (d < bd - 1e-6 || (best && Math.abs(d - bd) < 1e-6 && q.z < best.z)) {
        bd = d;
        best = q;
      }
    }
    return best;
  };
  const planeFor = D => dim3Plane(S3.cam, D);
  const offFor = p => dim3Off(it, S3.cam, { a, b, pl, m }, p);
  return {
    name: 'dim3',
    noSnapUI: true,
    base: () => null,
    prompt: () =>
      !it
        ? 'Размер 3D: щёлкните по точке внутри 3D-вида на листе:'
        : !a
          ? 'Размер 3D: первая точка (вершины и середины рёбер модели) [X/Y/Z/Выровненный]:'
          : !b
            ? `Вторая точка${m !== 'al' ? ' (по оси ' + m.toUpperCase() + ')' : ''}:`
            : `Положение размерной линии (плоскость ${pl.toUpperCase()}) [Плоскость]:`,
    resolve(sx, sy, w) {
      if (!it) {
        const p = w;
        const cand = shCur().items.find(
          i => i.t === 'vp' && i.src.k === 'cam' && p.x >= i.x && p.x <= i.x + i.w && p.y >= i.y && p.y <= i.y + i.h
        );
        if (!cand) return { p: w };
        it = cand;
        S3 = null;
      }
      if (a && b) return (last = { p: w });
      const q = pick(w, 9 / view.k);
      last = q ? { p: q.p, snap: { k: q.k === 'mid' ? 'mid' : 'end', p: q.p }, w3: q.w } : { p: w };
      return last;
    },
    onInput(s) {
      if (kw(s, 'x', 'х')) m = 'x';
      else if (kw(s, 'y', 'у')) m = 'y';
      else if (kw(s, 'z')) m = 'z';
      else if (kw(s, 'в', 'выровненный', 'a')) m = 'al';
      else if (kw(s, 'п', 'плоскость', 'p') && pl) {
        const ks = Object.keys(AXP);
        pl = ks[(ks.indexOf(pl) + 1) % ks.length];
      } else return false;
      return true;
    },
    onPoint(p) {
      if (!it) return;
      if (!a || !b) {
        if (!last || !last.w3) {
          log('Укажите точку модели (вершину или середину ребра) — рядом с ней появится маркер', true);
          return;
        }
        if (!a) a = last.w3;
        else {
          b = last.w3;
          if (v3.dot(v3.sub(b, a), v3.sub(b, a)) < 1) {
            b = null;
            return;
          }
          const D = v3.sub(b, a);
          if (m === 'al') {
            const ax = [Math.abs(D[0]), Math.abs(D[1]), Math.abs(D[2])];
            const mx = Math.max(...ax),
              l = Math.hypot(...D);
            if (mx / l > 0.999) m = ['x', 'y', 'z'][ax.indexOf(mx)];
          }
          pl = planeFor(m === 'al' ? D : m === 'x' ? [1, 0, 0] : m === 'y' ? [0, 1, 0] : [0, 0, 1]);
        }
        return;
      }
      pushUndo();
      it.dims3 = it.dims3 || [];
      it.dims3.push({ a, b, pl, m, off: offFor(p) });
      changed();
      log(`Размер ${Math.round(dim3Geo(it.dims3[it.dims3.length - 1]).val)} мм в плоскости ${pl.toUpperCase()}`);
      a = b = null;
      m = 'al';
      return;
    },
    onEnter() {
      return 'end';
    },
    preview(c) {
      if (!it || !S3) return;
      ctx.save();
      ctx.strokeStyle = '#2f7de1';
      ctx.lineWidth = 1;
      if (a && !b) {
        const A = camToPaper(it, S3.cam, a);
        const s1 = w2s(A),
          s2 = w2s(c);
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
      }
      if (a && b) {
        const g = dim3Geo({ a, b, pl, m, off: offFor(c) });
        const P1 = w2s(camToPaper(it, S3.cam, g.P1)),
          P2 = w2s(camToPaper(it, S3.cam, g.P2)),
          A = w2s(camToPaper(it, S3.cam, a)),
          B = w2s(camToPaper(it, S3.cam, b));
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(P1.x, P1.y);
        ctx.lineTo(P2.x, P2.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
        ctx.fillStyle = '#2f7de1';
        ctx.font = '12px sans-serif';
        ctx.fillText(String(Math.round(g.val)), (P1.x + P2.x) / 2 + 4, (P1.y + P2.y) / 2 - 4);
      }
      ctx.restore();
    }
  };
}

/* ---------- paper viewport placement command ---------- */
function mkVpRect(kind) {
  let a = null;
  return {
    name: 'shvp',
    noSnap: true,
    base: () => a,
    prompt: () => (a ? 'Второй угол вида:' : `${kind === 'cam' ? '3D-вид' : 'План этажа'} на лист: первый угол:`),
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      const sh = shCur();
      pushUndo();
      const r = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
      if (r.w < 10 || r.h < 10) return 'end';
      const it =
        kind === 'cam'
          ? addCamVp(sh, { ...r, view: SHT.newCam || 'iso' })
          : addPlanVp(sh, { ...r, preset: SHT.newPreset || '', snap: true });
      if (kind !== 'cam') {
        // fit the scale to the rectangle
        const b = levelBox(it.src.lv);
        it.scale = SCALES.find(s => s >= 10 && (b.x1 - b.x0 + 800) / s <= r.w && (b.y1 - b.y0 + 800) / s <= r.h) || 200;
      }
      SHT.sel = it.id;
      changed();
      renderPanel();
      return 'end';
    },
    preview(c) {
      if (!a) return;
      const s1 = w2s(a),
        s2 = w2s(c);
      ctx.save();
      ctx.strokeStyle = '#2f7de1';
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(Math.min(s1.x, s2.x), Math.min(s1.y, s2.y), Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
      ctx.restore();
    }
  };
}
defineTools({
  shvp: {
    command: {
      t: 'ВИДЛИСТ',
      m: () => (SHT.on ? mkVpRect('plan') : (log('Откройте раздел «Проект»', true), null)),
      a: ['видлист', 'mview', 'видовой']
    },
    title: 'План на лист (рамкой) · ВИДЛИСТ',
    icon: '<rect x="3" y="4" width="14" height="12"/><rect x="6" y="7" width="8" height="6"/>',
    help: 'Видовой экран плана: два угла на листе; масштаб подбирается, меняется в свойствах. Двойной щелчок по виду — работа в модели через него.'
  },
  sh3d: {
    command: {
      t: 'ВИД3DЛИСТ',
      m: () => (SHT.on ? mkVpRect('cam') : (log('Откройте раздел «Проект»', true), null)),
      a: ['вид3d', '3dлист']
    },
    title: '3D-вид / разрез на лист · ВИД3DЛИСТ',
    icon: '<rect x="3" y="4" width="14" height="12"/><path d="M7 13l3-2 3 2v-4l-3-2-3 2z"/>',
    help: 'Видовой экран 3D: два угла; направление, стиль (линии/цвет), разрез, перспектива — в свойствах.'
  },
  dim3: {
    command: {
      t: 'РАЗМЕР3D',
      m: () => (SHT.on ? mkDim3() : (log('Размеры 3D ставятся на листе в 3D-виде', true), null)),
      a: ['размер3d', 'dim3d', '3dразмер']
    },
    title: 'Размер в 3D-виде · РАЗМЕР3D',
    icon: '<path d="M3 15l7-4 7 4M3 15V9M17 15V9"/><path d="M3 9l7-4 7 4"/>',
    help: 'Размер в 3D-виде листа: точки — вершины и середины рёбер; размер ложится в плоскость XY / XZ / YZ, обращённую к зрителю ([Плоскость] — сменить); [X]/[Y]/[Z] — проекция на ось.'
  }
});

/* ---------- export ---------- */
/** Renders a sheet to a canvas, px per mm. */
export function sheetCanvas(sh, pxmm = 8, opt = {}) {
  const [Wm, Hm] = shSize(sh);
  const k = 4;
  const dpr = pxmm / k;
  const cv2 = document.createElement('canvas');
  cv2.width = Math.round(Wm * pxmm);
  cv2.height = Math.round(Hm * pxmm);
  const c2 = cv2.getContext('2d');
  installCadShim(c2);
  const rc = SHT.on ? null : paperColors();
  const old = swapCtx(c2),
    oldWH = swapWH(Wm * k, Hm * k, dpr),
    keepV = { ...view },
    keepVp = docView.vp,
    keepMs = SHT.ms,
    keepSel = new Set(S.sel),
    winA = winAngSet(null);
  selClear();
  try {
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(view, { x: Wm / 2, y: Hm / 2, k });
    drawSheet(sh, { direct: true, noVed: !!opt.noVed });
    docView.vp = 'P' + sh.id;
    drawModel({ plain: true, noLv: true });
  } finally {
    winAngSet(winA);
    docView.vp = keepVp;
    SHT.ms = keepMs;
    selAssign(keepSel);
    Object.assign(view, keepV);
    swapWH(...oldWH);
    swapCtx(old);
    if (rc) rc();
  }
  return cv2;
}
function sheetFileName(sh, ext) {
  const T = proj().tpl.fields;
  return `${(T.code || T.object || 'Проект').replace(/[\\/:*?"<>|]+/g, ' ')} — ${proj().sheets.indexOf(sh) + 1} ${sh.name.replace(/[\\/:*?"<>|]+/g, ' ')}.${ext}`;
}
async function sheetPNG(sh) {
  await Promise.all([picReady(), imgsReady()]);
  const c = sheetCanvas(sh, 8);
  c.toBlob(b => b && fdBlobSave(sheetFileName(sh, 'png'), b), 'image/png');
}
/**
 * HTML of the ведомости of a sheet as text over the picture of the sheet (the print document: the text is real text, not a picture). Positions are paper mm
 * from the top-left corner of the page; the font is the project text style.
 */
export function vedSheetHtml(sh) {
  const [, H] = shSize(sh);
  const ts = textStyle();
  let out = '';
  for (const it of sh.items) {
    if (it.t !== 'spec' || !it.src || !it.src.vid) continue;
    const v = vedById(it.src.vid);
    if (!v) continue;
    const part = it.src.part || 0;
    const sizes = vedSizesOf(v.id);
    sizes[part] = [it.w, it.h];
    const Ly = vedPartLayout(v, sizes, part);
    const own = (v.style || {}).ts === 'own';
    const ff = own ? '"Arial Narrow",Arial,sans-serif' : ts.font;
    const bd = Ly.grid ? '0.18mm solid #111' : 'none';
    const vedTd = (c, tx, b, cls, sy, h) =>
      `<td class="${esc(cls || '')}" style="width:${c.w.toFixed(2)}mm;text-align:${c.al === 'r' ? 'right' : c.al === 'c' ? 'center' : 'left'};${b ? 'font-weight:bold;' : ''}${Ly.grid ? '' : 'border:none;'}">${sy ? vedSymSvg(sy, c.w - 1.2, Math.max(2, Number(h) - 1.2)) : tx.map(x => esc(x)).join('<br>')}</td>`;
    let t = `<div class="vedt" style="position:absolute;left:${Number(it.x)}mm;top:${H - it.y - it.h}mm;width:${Number(it.w)}mm;height:${Number(it.h)}mm;overflow:hidden;font:${esc(own ? '' : ts.wt + ' ')}${own || !ts.ital ? '' : 'italic '}${Number(Ly.fs)}mm/${Number(Ly.rh)}mm ${esc(ff)};color:#111">`;
    if (Ly.titleH)
      t += `<div style="height:${Number(Ly.titleH)}mm;font-weight:bold;font-size:${Number(Math.max(3, Ly.fs * 1.4))}mm;line-height:${Number(Ly.titleH - 1)}mm;white-space:nowrap;overflow:hidden">${esc(Ly.title)}</div>`;
    t += `<table style="border-collapse:collapse;table-layout:fixed;width:${Number(it.w)}mm;border:0.5mm solid #111;font:inherit"><colgroup>${Ly.cols.map(c => `<col style="width:${c.w.toFixed(2)}mm">`).join('')}</colgroup>`;
    if (Ly.headH)
      t += `<thead><tr style="height:${Number(Ly.headH)}mm">${Ly.cols.map(c => vedTd({ ...c, al: 'c' }, c.hl, true, 'h')).join('')}</tr></thead>`;
    t += '<tbody>';
    for (const ln of Ly.lines) {
      if (ln.t === 'g')
        t += `<tr style="height:${Number(ln.h)}mm"><td colspan="${Ly.cols.length}" style="font-weight:bold;text-align:left">${esc(ln.text)}</td></tr>`;
      else
        t += `<tr style="height:${Number(ln.h)}mm">${ln.cells.map((tx, i) => vedTd(Ly.cols[i], ln.wr ? ln.wr[i] : [tx], ln.t !== 'r', '', ln.sy && ln.sy[i], ln.h)).join('')}</tr>`;
    }
    t += `</tbody></table></div>`;
    out += t;
  }
  return out;
}
/** HTML of all sheets for printing and the set file: the picture of the sheet and the ведомости as text over it. */
export function setHTML(pxmm = 8) {
  return setDocHTML(proj().sheets.map(sh => setPage(sh, pxmm)));
}
/**
 * One page of the set: the picture of the sheet (px per mm) and what the document needs to place it; `cv` — the canvas of the
 * sheet already drawn (setHTMLSteps draws it and encodes it in two steps with a frame between them).
 */
function setPage(sh, pxmm, cv = sheetCanvas(sh, pxmm, { noVed: true })) {
  const [w, h] = shSize(sh);
  return { w, h, src: cv.toDataURL('image/png'), n: sh.name, sh };
}
/** The document of the set from its pages (setPage): one @page per sheet size, the ведомости as text over the pictures. */
function setDocHTML(pages) {
  const named = [...new Set(pages.map(p => `${p.w}x${p.h}`))];
  const css = named
    .map(n => `@page p${n.replace('x', '_')}{size:${n.split('x')[0]}mm ${n.split('x')[1]}mm;margin:0}`)
    .join('');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(proj().tpl.fields.object || 'Проект')} — листы</title><style>${css}body{margin:0;background:#888}.pg{position:relative;margin:0 auto 8mm;background:#fff;page-break-after:always;overflow:hidden}.pg img{display:block;width:100%;height:100%}.vedt td{border:0.18mm solid #111;padding:0 0.8mm;line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:clip;box-sizing:border-box}.vedt td.h{border-bottom:0.5mm solid #111}@media print{body{background:#fff}.pg{margin:0}}${named.map(n => `.p${n.replace('x', '_')}{page:p${n.replace('x', '_')};width:${n.split('x')[0]}mm;height:${n.split('x')[1]}mm}`).join('')}</style></head><body>${pages.map(p => `<div class="pg p${esc(p.w)}_${esc(p.h)}" data-sheet="${esc(p.n)}"><img src="${esc(p.src)}" alt="${esc(p.n)}">${vedSheetHtml(p.sh)}</div>`).join('\n')}</body></html>`;
}
/**
 * The same document as setHTML, sheet by sheet under the indicator of heavy operations: `job.step` gets the share of the
 * sheets drawn, the page breathes between the sheets (progressYield); `stop()` true — the set is abandoned (null).
 */
async function setHTMLSteps(pxmm, job, stop) {
  const list = proj().sheets.slice(),
    pages = [];
  for (let i = 0; i < list.length; i++) {
    if (stop && stop()) return null;
    if (job) job.step(i / list.length, `Лист ${i + 1} из ${list.length}: ${list[i].name || ''}`);
    await progressYield();
    // drawing the sheet and encoding its PNG are two long pieces of work: a frame between them keeps the indicator alive
    const cv = sheetCanvas(list[i], pxmm, { noVed: true });
    await progressYield();
    pages.push(setPage(list[i], pxmm, cv));
  }
  if (job) job.step(1, 'Собираю документ…');
  await progressYield();
  return setDocHTML(pages);
}
function sheetsPrint() {
  if (!proj().sheets.length) return log('Нет листов', true);
  log('Готовлю листы к печати…');
  let stop = false;
  return withProgress(
    'Комплект листов',
    async job => {
      await Promise.all([picReady(), imgsReady()]);
      const html = await setHTMLSteps(6, job, () => stop);
      if (html == null) return log('Печать листов отменена');
      let f = $('#shPrintFrame');
      if (f) f.remove();
      f = document.createElement('iframe');
      f.id = 'shPrintFrame';
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
      document.body.appendChild(f);
      f.contentDocument.open();
      f.contentDocument.write(html);
      f.contentDocument.close();
      setTimeout(() => {
        try {
          f.contentWindow.focus();
          f.contentWindow.print();
        } catch (e) {
          log('Печать недоступна в этом окне — сохраните комплект HTML', true);
        }
      }, 400);
    },
    { cancel: () => (stop = true) }
  );
}
export async function sheetsHTML() {
  let stop = false;
  return withProgress(
    'Комплект листов',
    async job => {
      await Promise.all([picReady(), imgsReady()]);
      const html = await setHTMLSteps(8, job, () => stop);
      if (html == null) return log('Комплект листов отменён');
      fdBlobSave(
        `${(proj().tpl.fields.object || 'Проект').replace(/[\\/:*?"<>|]+/g, ' ')} — листы.html`,
        new Blob([html], { type: 'text/html' })
      );
    },
    { cancel: () => (stop = true) }
  );
}

/* ---------- side panel ---------- */
const selS = (attr, opts, v, extra = '') =>
  `<select ${attr} ${extra}>${opts.map(([k, n]) => `<option value="${esc(String(k))}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
const fl = (l, h) => `<label class="fl">${esc(l)}${h}</label>`;
function drawingSources() {
  const out = [['scheme', 'Однолинейная схема щита']];
  if (S.x.panel && S.x.panel.mods && S.x.panel.mods.length) out.push(['panel', 'Сборка щита (DIN, в масштабе)']);
  for (const e of S.ents) {
    if (e.type === 'fix' && e.kind === 'manifold') {
      out.push(['mf:' + e.id, `Схема коллектора №${e.id}`]);
      out.push(['mfiso:asm:' + e.id, `Коллекторный узел №${e.id}: изометрия`]);
      out.push(['mfiso:exp:' + e.id, `Коллекторный узел №${e.id}: изометрия с выносом`]);
    }
    if (e.type === 'kitchen') out.push(['furn:kitchen:' + e.id, `Кухня №${e.id}: чертежи`]);
    if (e.type === 'casework') out.push(['furn:casework:' + e.id, `Корпусная мебель №${e.id}: чертежи`]);
    if (e.type === 'cab') out.push(['furn:cab:' + e.id, `Шкаф №${e.id}: чертежи`]);
  }
  return out;
}
function camSources() {
  const out = Object.entries(SH_CAM).map(([k, [n]]) => ['v:' + k, n]);
  for (const v of viewsList())
    if (v.e && (v.e.type === 'sect' || v.e.type === 'view3')) out.push(['e:' + v.e.id, v.name]);
  return out;
}
function itemPanel(sh, it) {
  const ip = (p, t = 'n', extra = '') => {
    const v = p.split('.').reduce((a, k) => (a == null ? a : a[k]), it);
    if (t === 'b') return `<input type="checkbox" data-ip="${esc(p)}" data-ipt="b" ${v ? 'checked' : ''} ${extra}>`;
    if (t === 't') return `<input type="text" data-ip="${p}" data-ipt="t" value="${esc(v ?? '')}" ${extra}>`;
    return `<input type="number" data-ip="${p}" data-ipt="n" value="${v == null ? '' : fmt(+v)}" style="width:70px" ${extra}>`;
  };
  let h = `<div class="sech">${it.t === 'vp' ? (it.src.k === 'plan' ? 'План на листе' : '3D-вид / разрез') : it.t === 'img' ? 'Чертёж' : it.t === 'pic' ? 'Изображение' : 'Таблица'}<span class="cnt">#${esc(it.id)}</span></div>`;
  h += fl('Заголовок', ip('title', 't', `placeholder="${esc(vpTitle(it))}"`));
  const sized = vpPoly(it) ? 'disabled title="Окно сложной формы: правьте вершины ручками на листе"' : '';
  h += `<div class="shrow2">X ${ip('x')} Y ${ip('y')}</div><div class="shrow2">Ш ${ip('w', 'n', sized)} В ${ip('h', 'n', sized)}</div>`;
  h += `<label class="fl fx">${ip('showTitle', 'b')} показывать заголовок</label><label class="fl fx">${ip('frame', 'b')} рамка вокруг</label><label class="fl fx">${ip('lock', 'b')} закрепить</label>`;
  h += winPanelHTML(it);
  if (it.t === 'pic') h += picPanelHTML(it);
  if (it.t === 'vp') {
    if (it.src.k === 'plan')
      h += fl('Масштаб аннотаций (размеры, тексты), пусто — как у вида', ip('ascale', 'n', `placeholder="${vpN(it)}"`));
    // the stage of this view: its layers, its own annotations, hidden elements and phase display
    const stl = (S.x.stages && S.x.stages.list) || [];
    h += fl(
      'Стадия вида',
      selS(
        'data-istg="1"',
        [
          ['', 'Без стадии (вся модель)'],
          ...stl.map(st => [String(st.id), st.n]),
          ...(stl.some(st => st.phase === 'demo') ? [] : [['new:demo', '+ План демонтажа']]),
          ...(stl.some(st => st.phase === 'new') ? [] : [['new:new', '+ План монтажа']])
        ],
        it.src.stage != null ? String(it.src.stage) : ''
      )
    );
    h += fl(
      'Фазы',
      selS(
        'data-ip="src.phase" data-ipt="t"',
        [
          ['', it.src.stage != null ? 'Как в стадии' : 'Как в модели'],
          ['model', 'Модель (без демонтажа)'],
          ['demo', 'Демонтаж: сносимое красным'],
          ['new', 'Монтаж: новое зелёным'],
          ['all', 'Всё вместе']
        ],
        it.src.phase || ''
      )
    );
    h += fl('Слои вида', selS('data-ipp="1"', Object.entries(VP_PRESET_N), it.preset || ''));
    h += `<div class="shlayh"><b>Видимость по разделам: ${esc(sh.name)} / ${esc(vpTitle(it))}</b></div><div class="btnrow"><button class="btn ${it.layers && Object.keys(it.layers).length ? '' : 'on'}" data-ilm="1">Как в модели</button></div>`;
    h += `<div class="shlay">${LSW_GROUPS.map(([g, n]) => {
      const st = (it.layers || {})[g] || '';
      return `<div><span>${esc(n)}</span><span class="lsws">${['on', 'dim', 'off']
        .map(
          s =>
            `<button class="${st === s ? 'on' : ''}" data-ilg="${g}" data-ils="${s}">${s === 'on' ? 'вкл' : s === 'dim' ? 'тускло' : 'выкл'}</button>`
        )
        .join('')}</span></div>`;
    }).join('')}</div>`;
    // the calculation overlays of this viewport (light calculation, Wi-Fi, captions, marks): its own «видно / тускло / нет»
    if (it.src.k === 'plan') h += vpOvlHTML(it, esc, `${sh.name} / ${vpTitle(it)}`);
  }
  if (it.t === 'vp' && it.src.k === 'plan') {
    h += fl('Высота плана, мм (0 — всё; выше не показывается)', ip('src.planZ'));
    h += fl(
      'Этаж',
      selS(
        'data-ip="src.lv" data-ipt="n"',
        LV().list.map(l => [l.id, l.n]),
        it.src.lv
      )
    );
    h += `<div class="shrow2">Центр модели X ${ip('src.cx')} Y ${ip('src.cy')}</div>`;
    h += `<p class="hint">Двойной щелчок по виду — войти (размеры, правки модели, колесо — масштаб, СКМ — сдвиг), вне вида или Esc — выйти. Alt + перетаскивание — сдвинуть модель в рамке.</p>`;
  }
  if (it.t === 'vp' && it.src.k === 'cam') {
    const curSrc = it.src.from != null ? 'e:' + it.src.from : 'v:' + (it.src.view || 'iso');
    h += fl('Вид', selS('data-icam="1"', camSources(), curSrc));
    h += fl('Стиль', selS('data-ip="src.style" data-ipt="t"', Object.entries(SH_STYLE), it.src.style || 'lines'));
    h += `<label class="fl fx">${ip('src.persp', 'b')} перспектива</label>${it.src.persp ? fl('Угол обзора, °', ip('src.fov')) : ''}`;
    h += `<label class="fl fx">${ip('src.allLv', 'b', it.src.allLv === false ? '' : 'checked')} все этажи</label>`;
    h += fl('Горизонтальный разрез на высоте, мм (0 — нет)', ip('src.cutZ'));
    if (it.src.ids) h += `<p class="hint">Только объекты: ${it.src.ids.length} шт.</p>`;
    h += `<div class="btnrow"><button class="btn pri" data-ia="dim3">Размер 3D</button>${queryAny('molding') ? `<button class="btn" data-ia="mldim" title="Цепочки отступов молдингов на стенах, обращённых к виду, и размеры из редактора раскладки">${(it.dims3 || []).some(d => d.ml) ? 'Обновить размеры молдингов' : 'Размеры молдингов'}</button>` : ''}${queryAny('window', isArched) || queryAny('opening', isArched) ? `<button class="btn" data-ia="owdim" title="Арочные окна, витражи и проёмы стен, обращённых к виду: ширина, высота, высота до пяты, радиус">${(it.dims3 || []).some(d => d.ow) ? 'Обновить размеры арочных окон' : 'Размеры арочных окон'}</button>` : ''}</div>`;
    if ((it.dims3 || []).length)
      h += `<div class="shdims">${it.dims3.map((d, i) => `<div>${d.txt ? esc(d.txt) : Math.round(dim3Geo(d).val) + ' мм'} · ${esc(d.pl.toUpperCase())}${esc(d.m !== 'al' ? ' · ось ' + d.m.toUpperCase() : '')}<button class="x" data-idel="${i}" aria-label="Удалить размер">×</button></div>`).join('')}</div>`;
  }
  if (it.t === 'img') {
    const cur =
      it.src.k === 'furn'
        ? `furn:${it.src.kind}:${it.src.id}`
        : it.src.k === 'mf'
          ? 'mf:' + it.src.id
          : it.src.k === 'mfiso'
            ? `mfiso:${it.src.mode}:${it.src.id}`
            : it.src.k;
    h += fl('Источник', selS('data-isrc="1"', drawingSources(), cur));
    if (it.src.k === 'furn') {
      const M = furnModel(it.src.kind, it.src.id);
      const pages = M ? furnSheets(M, null) : [];
      h += fl(
        'Лист комплекта',
        selS(
          'data-ip="src.page" data-ipt="n"',
          pages.map((p, i) => [i, `${i + 1}. ${p.n}`]),
          it.src.page || 0
        )
      );
    }
  }
  if (it.t === 'spec' && it.src && it.src.vid) {
    const v = vedById(it.src.vid);
    const all = vedItems(it.src.vid);
    h += `<p class="hint">Ведомость «${esc(v ? v.name : 'удалена')}», часть ${Number(it.src.part || 0) + 1} из ${all.length}. Содержимое считается из модели и обновляется само; состав столбцов, отбор и группировка — в окне «Ведомости».</p>`;
    h += `<div class="btnrow"><button class="btn pri" data-ia="vedOpen">Настроить…</button><button class="btn" data-ia="vedSync" title="Добавить все части, которых не хватает (при необходимости — новые листы)">Дополнить части</button></div><div class="btnrow"><button class="btn" data-ia="vedCol" title="Следующая часть — колонкой справа на этом листе">Продолжить на этом листе колонкой</button><button class="btn" data-ia="vedNew" title="Следующая часть — на новом листе">Продолжить на новом листе</button></div>`;
  } else if (it.t === 'spec') {
    let secs = [];
    try {
      secs = (specSections() || []).map(s => [s, s]);
    } catch (err) {}
    h += fl('Раздел', selS('data-ip="src.sec" data-ipt="t"', [['', 'Все разделы'], ...secs], it.src.sec || ''));
    h += fl('Высота строки, мм', ip('src.rh'));
  }
  h += `<div class="btnrow"><button class="btn" data-ia="dup">Копия</button><button class="btn" data-ia="del">Удалить</button></div>`;
  return h;
}
function specSections() {
  return [...new Set(specRowsPriced({ thumbs: false }).map(r => r.sec))];
}
function sheetPanel() {
  const P_ = proj(),
    sh = shCur();
  let h = `<div class="sech">Листы проекта<span class="cnt">${P_.sheets.length}</span></div>`;
  h += `<div class="btnrow" style="margin-top:0"><button class="btn pri" data-sa="add">+ Лист</button><button class="btn" data-sa="tpl">Шаблон…</button><button class="btn" data-sa="dimst">Стиль размеров…</button><button class="btn" data-sa="print">Печать / PDF</button><button class="btn" data-sa="png">PNG листа</button><button class="btn" data-sa="html">Комплект HTML</button><button class="btn" data-sa="albumEd" title="Титул, полосы, штамп, логотип, цвета — для основной надписи «Альбом»">Оформление альбома…</button><button class="btn" data-sa="albumOut" title="Один альбом (блок): титул, содержание, листы">Альбом (PDF)…</button>${P_.sheets.length <= 1 ? '<button class="btn" data-sa="starter">Типовой комплект</button>' : ''}</div>`;
  h += `<div class="shlist">${P_.sheets
    .map(
      (s, i) =>
        `<div class="shrow ${sh && s.id === sh.id ? 'cur' : ''}" data-sh="${esc(s.id)}"><b>${i + 1}</b><span>${esc(s.name)}</span><button class="x" data-shup="${esc(s.id)}" title="Выше" aria-label="Выше">↑</button><button class="x" data-shdel="${esc(s.id)}" title="Удалить лист" aria-label="Удалить лист">×</button></div>`
    )
    .join('')}</div>`;
  if (!sh) return h;
  if (SHT.win != null) {
    const it = itemById(sh, SHT.win);
    const plan = SHT.ms != null,
      cam = it && it.t === 'vp' && it.src.k === 'cam',
      N = it ? winInfo(it) : null;
    const how = plan
      ? 'Размеры (РАЗМЕР), тексты, выноски и линии принадлежат этому виду; привязки — как на плане.'
      : `Колесо — масштаб в точке курсора, СКМ — сдвиг, левая кнопка — ${cam ? 'поворот камеры' : 'сдвиг'}.`;
    h += `<div class="sech">Работа в виде</div><p class="hint">${esc(it ? vpTitle(it) : '')}${N && !(cam && it.src.persp) ? ' · М 1:' + fmt(Math.round(N.N * 1000) / 1000) : ''}. ${how} Поворот содержимого — ПОВОРОТЭКРАНА; «Показать выделенное» вписывает выделенное в окно.</p><div class="btnrow"><button class="btn pri" data-sa="exitms">Вернуться на лист</button>${plan ? '<button class="btn" data-sa="dim">Размер</button><button class="btn" data-sa="note">Выноска</button>' : ''}</div>`;
    return h;
  }
  h += `<div class="sech">Лист</div>`;
  h += fl('Название', `<input type="text" data-shp="name" value="${esc(sh.name)}">`);
  h += `<div class="shrow2">${selS('data-shp="fmt"', [['', 'Формат шаблона'], ...Object.keys(SH_FMT).map(k => [k, k])], sh.fmt || '')}${selS(
    'data-shp="orient"',
    [
      ['', 'Ориентация шаблона'],
      ['land', 'Альбомная'],
      ['port', 'Книжная']
    ],
    sh.orient || ''
  )}</div>`;
  h += fl('Штамп', selS('data-shp="stamp"', [['', 'Как в шаблоне'], ...Object.entries(SH_STAMP)], sh.stamp || ''));
  h += fl(
    'Альбом (блок)',
    selS(
      'data-shp="album"',
      [['', 'Без альбома'], ...albumNames().map(n => [n, n]), ['__new', 'Новый альбом…']],
      sh.album || ''
    )
  );
  h += `<div class="sech">Добавить на лист</div>`;
  h += `<div class="shadd">${selS(
    'id="shLv" aria-label="Этаж"',
    LV().list.map(l => [l.id, l.n]),
    LV().cur
  )}${selS('id="shPre" aria-label="Слои"', Object.entries(VP_PRESET_N), SHT.newPreset || '')}<button class="btn" data-sa="vpPlan">+ План</button></div>`;
  h += `<div class="shadd">${selS(
    'id="shView" aria-label="Проектный вид"',
    viewsList().map(v => [v.id, v.name]),
    SHT.newView || 'plan'
  )}<button class="btn pri" data-sa="vpView" title="Вид из «Проектных видов» со своим масштабом, слоями и глубиной">+ Проектный вид</button></div>`;
  h += `<div class="shadd"><button class="btn" data-sa="phDemo" title="План со сносимыми конструкциями: красный пунктир, остальное бледно">+ План демонтажа</button><button class="btn" data-sa="phMount" title="План монтажа: новое зелёным, остальное бледно">+ План монтажа</button></div>`;
  h += `<div class="shadd">${selS('id="shCam" aria-label="Вид"', camSources(), 'v:iso')}<button class="btn" data-sa="vpCam">+ Вид / разрез</button></div>`;
  h += `<div class="shadd"><button class="btn" data-sa="vpSel" ${SHT.modelSel && SHT.modelSel.length ? '' : 'disabled title="Выделите объекты в модели до перехода в «Проект»"'}>+ 3D выделенных объектов${SHT.modelSel && SHT.modelSel.length ? ' (' + SHT.modelSel.length + ')' : ''}</button></div>`;
  h += `<div class="shadd">${selS('id="shDr" aria-label="Чертёж"', drawingSources(), 'scheme')}<button class="btn" data-sa="img">+ Чертёж</button><button class="btn" data-sa="furnSet" title="Каждый лист комплекта мебели — отдельный лист проекта">Комплект на листы</button></div>`;
  h += `<div class="shadd"><button class="btn" data-sa="spec">+ Спецификация</button><button class="btn pri" data-sa="ved" title="Окно «Ведомости»: настраиваемые таблицы проекта (помещения, проёмы, кабельный журнал, трубы …) и размещение на листе">+ Ведомость…</button><button class="btn" data-sa="tool:shvp">План рамкой</button><button class="btn" data-sa="tool:sh3d">3D рамкой</button></div>`;
  h += picSheetHTML();
  const it = itemById(sh, SHT.sel);
  if (it) h += itemPanel(sh, it);
  else
    h += `<p class="hint">Щелчок по виду — выбрать (перетаскивание, ручки размера), двойной щелчок по плану — работа в модели через вид, по 3D — размеры. Тексты, линии и размеры прямо на листе — инструментами черчения.</p>`;
  return h;
}
function bindPanel(el) {
  const sh = shCur();
  const P_ = proj();
  el.querySelectorAll('[data-sh]').forEach(
    r => (r.onclick = ev => !ev.target.closest('button') && goSheet(+r.dataset.sh))
  );
  el.querySelectorAll('[data-shup]').forEach(
    b =>
      (b.onclick = () => {
        const i = P_.sheets.findIndex(s => s.id === +b.dataset.shup);
        if (i > 0) {
          pushUndo();
          [P_.sheets[i - 1], P_.sheets[i]] = [P_.sheets[i], P_.sheets[i - 1]];
          changed();
          renderPanel();
        }
      })
  );
  el.querySelectorAll('[data-shdel]').forEach(
    b =>
      (b.onclick = () => {
        const s = P_.sheets.find(x => x.id === +b.dataset.shdel);
        if (!s || !confirm(`Удалить лист «${s.name}»?`)) return;
        pushUndo();
        P_.sheets = P_.sheets.filter(x => x !== s);
        entsSet(S.ents.filter(e => e.vp !== 'P' + s.id && !s.items.some(i => i.id === e.vp)));
        if (P_.cur === s.id) P_.cur = P_.sheets[0] ? P_.sheets[0].id : null;
        changed();
        if (shCur()) goSheet(shCur().id);
        renderPanel();
        dirty();
      })
  );
  el.querySelectorAll('[data-shp]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const k = i.dataset.shp;
        if (k === 'album' && i.value === '__new') i.value = albumAskNew();
        if (i.value === '' && k !== 'name') delete sh[k];
        else sh[k] = i.value;
        changed();
        if (k !== 'name') fitSheet();
        renderPanel();
      })
  );
  el.querySelectorAll('[data-sa]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.sa;
        if (a.startsWith('tool:')) return startCmd(a.slice(5), a === 'tool:shvp' ? mkVpRect('plan') : mkVpRect('cam'));
        if (a === 'tpl') return openTpl();
        if (a === 'dimst') return uiHooks.dimStyle && uiHooks.dimStyle();
        if (a === 'print') return sheetsPrint();
        if (a === 'png') return sh && sheetPNG(sh);
        if (a === 'html') return sheetsHTML();
        if (a === 'ved') return openVed({});
        if (picSheetAction(a, el)) return;
        if (a === 'albumEd') return openAlbumEditor();
        if (a === 'albumOut') return openAlbumExport(sheetCanvas);
        if (a === 'exitms') return exitMS();
        if (a === 'dim') return startCmd('dim');
        if (a === 'note') return startCmd('note');
        pushUndo();
        let it = null;
        if (a === 'add') {
          addSheet();
          changed();
          goSheet(P_.cur);
          return;
        }
        if (a === 'starter') {
          addStarterSet();
          changed();
          goSheet(P_.sheets[1] ? P_.sheets[1].id : P_.cur);
          return;
        }
        if (a === 'vpPlan') {
          SHT.newPreset = $('#shPre').value;
          it = addPlanVp(sh, { lv: +$('#shLv').value, preset: SHT.newPreset, snap: true });
        }
        if ((a === 'phDemo' || a === 'phMount') && uiHooks.phaseStage) {
          const st = uiHooks.phaseStage(a === 'phDemo' ? 'demo' : 'new');
          it = addViewVp(sh, 'st' + st.id);
          // no room left on this sheet: the plan gets a sheet of its own
          if (
            sh.items.some(
              i => i !== it && it.x < i.x + i.w && it.x + it.w > i.x && it.y < i.y + i.h && it.y + it.h > i.y
            )
          ) {
            sh.items = sh.items.filter(i => i !== it);
            const ns = addSheet(st.n);
            it = addViewVp(ns, 'st' + st.id);
            changed();
            goSheet(ns.id);
            SHT.sel = it.id;
            renderPanel();
            return;
          }
        }
        if (a === 'vpView') {
          SHT.newView = $('#shView').value;
          it = addViewVp(sh, SHT.newView);
        }
        if (a === 'vpCam') {
          const v = $('#shCam').value;
          it = v.startsWith('e:') ? addCamVp(sh, { from: +v.slice(2) }) : addCamVp(sh, { view: v.slice(2) });
        }
        if (a === 'vpSel')
          it = addCamVp(sh, { view: 'iso', ids: SHT.modelSel.slice(), style: 'color', title: '3D-вид' });
        if (a === 'img' || a === 'furnSet') {
          const v = $('#shDr').value.split(':');
          if (a === 'furnSet' && v[0] === 'furn') {
            const n = addFurnSet(v[1], +v[2]);
            changed();
            log(`Добавлено листов: ${n}`);
            renderPanel();
            return;
          }
          const src =
            v[0] === 'furn'
              ? { k: 'furn', kind: v[1], id: +v[2], page: 0 }
              : v[0] === 'mf'
                ? { k: 'mf', id: +v[1] }
                : v[0] === 'mfiso'
                  ? { k: 'mfiso', mode: v[1], id: +v[2] }
                  : { k: v[0] };
          it = addImg(sh, src);
        }
        if (a === 'spec') it = addSpec(sh);
        if (it) SHT.sel = it.id;
        changed();
        renderPanel();
        dirty();
      })
  );
  const it = sh && itemById(sh, SHT.sel);
  if (!it) return;
  const after = () => {
    SHT.ras.delete(it.id);
    SHT.imgs.delete(it.id);
    changed();
    renderPanel();
    dirty();
  };
  el.querySelectorAll('[data-ip]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const p = i.dataset.ip,
          t = i.dataset.ipt;
        let v = t === 'b' ? i.checked : t === 'n' ? parseFloat(String(i.value).replace(',', '.')) : i.value;
        if (t === 'n' && !Number.isFinite(v)) v = null;
        const ks = p.split('.');
        let o = it;
        // the size of the frame is edited: the content stays where it is on the paper
        const keep = p === 'w' || p === 'h' ? keepStart(it) : null,
          x0 = it.x,
          y0 = it.y,
          sz0 = { w: it.w, h: it.h };
        for (let j = 0; j < ks.length - 1; j++) o = o[ks[j]] = o[ks[j]] || {};
        o[ks[ks.length - 1]] = v;
        if (keep) keepEnd(it, keep);
        if (it.t === 'pic' && (p === 'w' || p === 'h')) picKeepAspect(it, p, sz0);
        if ((p === 'x' || p === 'y') && vpPoly(it))
          it.poly = it.poly.map(q => ({ x: q.x + it.x - x0, y: q.y + it.y - y0 }));
        if (p === 'src.persp' || p === 'src.allLv' || p === 'src.cutZ') it.src.fit = true;
        after();
      })
  );
  if (it.t === 'pic') picPanelBind(el, it, after);
  winPanelBind(el, it, { after, enter: enterMS, clip: v => startCmd('shclip', mkVpClipFor(v)) });
  el.querySelectorAll('[data-istg]').forEach(
    sel =>
      (sel.onchange = () => {
        pushUndo();
        const v = sel.value;
        if (!v) delete it.src.stage;
        else if (v.startsWith('new:') && uiHooks.phaseStage) it.src.stage = uiHooks.phaseStage(v.slice(4)).id;
        else it.src.stage = +v;
        const st = stageById(it.src.stage);
        if (st && !it.title) it.title = st.n;
        after();
      })
  );
  el.querySelectorAll('[data-ipp]').forEach(
    s =>
      (s.onchange = () => {
        pushUndo();
        it.preset = s.value;
        it.layers = s.value ? { ...VP_PRESET[s.value] } : null;
        if (it.src.k === 'plan') it.src.nv = ['el', 'water', 'heat', 'vent'].includes(s.value);
        after();
      })
  );
  el.querySelectorAll('[data-ilm]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        it.layers = null;
        it.preset = '';
        after();
      })
  );
  el.querySelectorAll('[data-ilg]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        it.layers = it.layers || {};
        it.layers[b.dataset.ilg] = b.dataset.ils;
        it.preset = '';
        after();
      })
  );
  el.querySelectorAll('[data-iov]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        vpOvlSet(it, b.dataset.iov, b.dataset.iovs);
        after();
      })
  );
  el.querySelectorAll('[data-iova]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        vpOvlSet(it, null, b.dataset.iova);
        after();
      })
  );
  el.querySelectorAll('[data-icam]').forEach(
    s =>
      (s.onchange = () => {
        pushUndo();
        const v = s.value;
        if (v.startsWith('e:')) {
          const n = addCamVp({ items: [] }, { from: +v.slice(2) });
          Object.assign(it.src, n.src);
          if (!it.title) it.title = n.title;
        } else {
          it.src.from = null;
          it.src.view = v.slice(2);
          it.src.dir = null;
        }
        it.src.fit = true;
        it.dims3 = [];
        after();
      })
  );
  el.querySelectorAll('[data-isrc]').forEach(
    s =>
      (s.onchange = () => {
        pushUndo();
        const v = s.value.split(':');
        it.src =
          v[0] === 'furn'
            ? { k: 'furn', kind: v[1], id: +v[2], page: 0 }
            : v[0] === 'mf'
              ? { k: 'mf', id: +v[1] }
              : v[0] === 'mfiso'
                ? { k: 'mfiso', mode: v[1], id: +v[2] }
                : { k: v[0] };
        after();
      })
  );
  el.querySelectorAll('[data-idel]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        it.dims3.splice(+b.dataset.idel, 1);
        after();
      })
  );
  el.querySelectorAll('[data-ia]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.ia;
        if (a === 'dim3') return startCmd('dim3', mkDim3());
        if (a === 'fit' && it.vlock) return winFit(it);
        if (a === 'vedOpen') return openVed({ select: it.src.vid });
        pushUndo();
        if (a === 'vedCol' || a === 'vedNew') {
          const n = vedContinue(it.src.vid, a === 'vedCol' ? 'col' : 'new');
          log(
            n
              ? 'Часть добавлена'
              : a === 'vedCol'
                ? 'На этом листе справа нет места под колонку'
                : 'Все строки помещаются',
            !n
          );
        }
        if (a === 'vedSync') {
          const n = vedSheetSync(it.src.vid);
          log(n ? `Частей добавлено: ${n}` : 'Все строки помещаются');
        }
        if (a === 'mldim') {
          const f = vpDirOf(it);
          const fl = Math.hypot(...f) || 1;
          const fn = f.map(v => v / fl);
          it.dims3 = (it.dims3 || []).filter(d => !d.ml);
          let n = 0;
          for (const m of query('molding'))
            if (visible(m) && mlFacing(m, fn)) {
              const ds = mlSheetDims(m);
              it.dims3.push(...ds);
              n += ds.length;
            }
          log(n ? `Размеры молдингов: ${n} на виде` : 'Нет молдингов на стенах, обращённых к этому виду', !n);
        }
        if (a === 'owdim') {
          const n = vpArchDims(it);
          log(n ? `Размеры арочных окон: ${n} на виде` : 'Нет арочных окон на стенах, обращённых к этому виду', !n);
        }
        if (a === 'fit') winFit(it);
        if (a === 'del') {
          sh.items = sh.items.filter(x => x !== it);
          entsSet(S.ents.filter(e => e.vp !== it.id));
          SHT.sel = null;
        }
        if (a === 'dup') {
          const n = JSON.parse(JSON.stringify(it));
          n.id = newItemId();
          n.x += 10;
          n.y -= 10;
          if (n.poly) n.poly = n.poly.map(q => ({ x: q.x + 10, y: q.y - 10 }));
          sh.items.push(n);
          SHT.sel = n.id;
        }
        after();
      })
  );
}
/**
 * The popup «Слои ▾» on a sheet edits the selected or entered plan viewport only (ui/layer-switch lswCtx); on the model — the model.
 */
lswCtx.vp = () => {
  if (!SHT.on) return null;
  const sh = shCur();
  const id = SHT.ms != null ? SHT.ms : SHT.sel;
  const it = sh && id != null ? sh.items.find(x => x.id === id) : null;
  return it && it.t === 'vp' && it.src.k === 'plan' ? it : null;
};
lswCtx.title = it => `${(shCur() || {}).name || ''} / ${vpTitle(it)}`;
lswCtx.ovSet = (it, id, st) => vpOvlSet(it, id, st);
lswCtx.commit = it => {
  pushUndo();
  // an entered viewport shows its layers on the model's switches: apply them again
  if (SHT.ms === it.id && MS.keepLayers) {
    MS.keepLayers();
    MS.keepLayers = applyVpLayers(it);
  }
  SHT.ras.delete(it.id);
  SHT.imgs.delete(it.id);
  changed();
  renderPanel();
  dirty();
};
function renderPanel() {
  lswRender();
  const el = $('#secWS');
  if (!el || !SHT.on) return;
  el.innerHTML = sheetPanel();
  bindPanel(el);
}
uiHooks.wsPanel = el => {
  el.innerHTML = sheetPanel();
  bindPanel(el);
};

/* ---------- template dialog ---------- */
function openTpl() {
  const T = proj().tpl,
    F = T.fields;
  const inp = (k, n, ph = '') =>
    `<label class="fl">${esc(n)}<input type="text" data-tf="${k}" value="${esc(F[k] || '')}" placeholder="${esc(ph)}"></label>`;
  const win = openWindow({
    id: 'shTplDlg',
    title: 'Шаблон листов',
    size: 'm',
    over: true,
    closeId: 'shTplX',
    onClose: () => {
      renderPanel();
      fitSheet();
    },
    body: `<div class="win-form two">
  <div class="sech span2">Лист</div>
  <label class="fl">Формат${selS(
    'data-tt="fmt"',
    Object.keys(SH_FMT).map(k => [k, `${k} (${SH_FMT[k][1]}×${SH_FMT[k][0]})`]),
    T.fmt
  )}</label>
  <label class="fl">Ориентация${selS(
    'data-tt="orient"',
    [
      ['land', 'Альбомная'],
      ['port', 'Книжная']
    ],
    T.orient
  )}</label>
  <label class="fl span2">Основная надпись${selS('data-tt="stamp"', Object.entries(SH_STAMP), T.stamp)}</label><div class="span2"><button class="btn" id="shStampEd">Редактор своего штампа…</button> <button class="btn" id="shAlbumEd">Оформление альбома…</button></div>
  <label class="radio span2"><input type="checkbox" data-tt="addCols" ${T.addCols ? 'checked' : ''}> Дополнительные графы на поле подшивки</label>
  <label class="radio span2"><input type="checkbox" data-tt="vpTitles" ${T.vpTitles ? 'checked' : ''}> Заголовки видов с масштабом</label>
  <div class="sech span2">Объект</div>
  ${inp('code', 'Обозначение (шифр)', '2026-015-АИ')}${inp('object', 'Наименование объекта')}
  ${inp('address', 'Адрес')}<label class="fl">Стадия${selS(
    'data-tf="stage"',
    SH_STAGE.map(s => [s, s]),
    F.stage
  )}</label>
  ${inp('org', 'Организация / студия')}${inp('date', 'Дата (мм.гг)')}
  <div class="sech span2">Исполнители</div>
  ${inp('dev', 'Разработал')}${inp('chk', 'Проверил')}${inp('nk', 'Н. контроль')}${inp('gip', 'ГИП / автор')}
  </div>`,
    footer: [{ n: 'Готово', id: 'shTplOk', pri: true, a: w => w.close() }]
  });
  const d = win.el;
  d.querySelector('#shStampEd').onclick = () => openStampEditor();
  d.querySelector('#shAlbumEd').onclick = () => openAlbumEditor();
  d.querySelectorAll('[data-tt]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        T[i.dataset.tt] = i.type === 'checkbox' ? i.checked : i.value;
        changed();
        dirty();
      })
  );
  d.querySelectorAll('[data-tf]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        F[i.dataset.tf] = i.value;
        changed();
        dirty();
      })
  );
}

/** Workspace switch: sheet mode follows the «Проект» workspace. */
uiHooks.wsSet = id => {
  if (id === 'proj' && !SHT.on) SHT.prevWS = SHT.lastWS;
  SHT.lastWS = id;
  sheetMode(id === 'proj');
  renderTabs();
};

/* the style of dimensions and texts is edited in ui/text-styles-dialog.js (uiHooks.dimStyle) */

/** Short tab label of a sheet: «План расстановки мебели» → «Мебель»; the full name is in the tooltip and the stamp. */
const SHEET_SHORT = [
  [/^общие данные/i, 'Общие'],
  [/мебел/i, 'Мебель'],
  [/отделк|пол(ов|ы)\b/i, 'Отделка'],
  [/демонтаж/i, 'Демонтаж'],
  [/монтаж/i, 'Монтаж'],
  [/электрик|электроснаб|розет/i, 'Электрика'],
  [/освещ|светил/i, 'Свет'],
  [/сантехник|водоснаб|канализ/i, 'Сантехника'],
  [/отоплен|тёпл|тепл/i, 'Отопление'],
  [/вентиляц|кондиц/i, 'Климат'],
  [/аксонометр|3d|изометр/i, '3D'],
  [/спецификац/i, 'Спецификация'],
  [/потолк/i, 'Потолки'],
  [/обмерн|существ/i, 'Обмерный'],
  [/развёртк|развертк/i, 'Развёртки'],
  [/разрез/i, 'Разрезы']
];
// a tail after the dash tells the sheets of one section apart («Вентиляция — аксонометрическая схема»)
const SHEET_TAIL = [
  [/аксонометр|изометр/i, 'аксонометрия'],
  [/\b3d\b/i, '3D'],
  [/^план/i, 'план'],
  [/разрез/i, 'разрезы'],
  [/развёртк|развертк/i, 'развёртки'],
  [/схем/i, 'схема'],
  [/узл/i, 'узлы'],
  [/специф/i, 'спецификация']
];
function shortHead(n) {
  for (const [rx, s] of SHEET_SHORT) if (rx.test(n)) return s;
  const t = n.replace(/^(план|схема|чертёж|чертеж)\s+/i, '');
  const r = t.charAt(0).toUpperCase() + t.slice(1);
  return r.length > 14 ? r.slice(0, 13) + '…' : r;
}
function sheetShort(name) {
  const n = String(name || '');
  // the electrical plan's name is 14 letters: the tab shows «Электрика» (the full name stays in the tab's title)
  if (/^план электрики$/i.test(n)) return 'Электрика';
  if (n.length <= 14) return n;
  const m = n.split(/\s*[—–]\s*|\s+-\s+/);
  if (m.length > 1 && m[1].trim()) {
    const tail = m.slice(1).join(' ').trim();
    const t = (SHEET_TAIL.find(([rx]) => rx.test(tail)) || [])[1] || tail;
    const r = `${shortHead(m[0].trim())} · ${t}`;
    return r.length > 22 ? r.slice(0, 21) + '…' : r;
  }
  return shortHead(n);
}
