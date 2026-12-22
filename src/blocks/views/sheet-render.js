/**
 * blocks/views/sheet-render
 *
 * Drawing of a sheet into the current 2D context, paper coordinates through the plan view (sheet mode): the paper,
 * frame and title block, plan viewports (the model plan drawn through the viewport mapping, its own layers, level,
 * annotation scale and annotations), camera viewports (software 3D, cached), 3D dimensions, inserted drawings
 * (SVG → image) and specification tables, viewport titles. Inactive viewports are cached as images; the active one
 * and exports are drawn directly.
 */
import { S, docView, phaseMode, stageById, textStyle, view, visible } from '../../core/document.js';
import { ctx, swapCtx } from '../../core/env.js';
import { plural } from '../../core/geom.js';
import { NV, XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { panelSvgMM } from '../electrical/index.js';
import { furnModel, furnSheets } from '../furniture/index.js';
import { acDim, acZ, ductLen3, ductPath3, hvDim, hvZ, ventLabel } from '../hvac/index.js';
import { mfSvg } from '../plumbing/index.js';
import { specRowsPriced, vedById, vedPartLayout } from '../spec/index.js';
import { DPR, dirty, drawModel, installCadShim, rotBegin, rotEnd, swapWH, w2s, winAngSet } from '../view2d/index.js';
import { capFillRule } from '../view3d/index.js';
import { ALB_FONT, albMix, albPad, albumData, albumGeo, albumNo } from './album-model.js';
import { mfIsoDrawing } from './mf-iso.js';
import { nodeState } from './node.js';
import { picLayout, picOf } from './pic-store.js';
import { elecSchemeSvg } from './schemes.js';
import {
  SH_CAM,
  applyVpLayers,
  effVer,
  lvName,
  proj,
  shIndex,
  shInner,
  shSize,
  turnP,
  vedSizesOf,
  vpAng,
  vpModelView,
  vpN,
  vpPoly,
  withLv
} from './sheet-model.js';
import { camExtents, camFit, camOf, geoVer, soft3dGeo, soft3dPaint, soft3dSnaps, v3 } from './soft3d.js';
import { customStamp, stampText } from './stamp-editor.js';
import { vedSymFit } from './ved-symbol.js';

/**
 * Sheet runtime state (not saved): on, the paper view, the active viewport (model space of a plan: ms; any window
 * entered by a double click: win), the selected item.
 */
export const SHT = {
  on: false,
  pv: { x: 210, y: 148, k: 2 },
  ms: null,
  win: null,
  sel: null,
  drag: null,
  bump: 0,
  imgs: new Map(),
  ras: new Map()
};
/* ---------- paper helpers (mm → screen) ---------- */
const sp = (x, y) => w2s({ x, y });
const px = mm => mm * view.k;
function L(x0, y0, x1, y1, w = 0.25) {
  const a = sp(x0, y0),
    b = sp(x1, y1);
  ctx.lineWidth = Math.max(0.6, px(w));
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}
function R(x0, y0, x1, y1, w = 0.25) {
  L(x0, y0, x1, y0, w);
  L(x1, y0, x1, y1, w);
  L(x1, y1, x0, y1, w);
  L(x0, y1, x0, y0, w);
}
/**
 * The CSS font of a sheet text: one weight (bold wins over the weight of the text style), the style, the size in px and the family of the text style
 * (the same family for every text of a table: the header and the rows).
 * @param {{b?:boolean,i?:boolean,w?:string|number,ff?:string}} o
 * @param {number} sz size, px
 */
function sheetFontCss(o, sz) {
  return `${o.i ? 'italic ' : ''}${o.b ? 'bold ' : o.w ? o.w + ' ' : ''}${sz.toFixed(2)}px ${o.ff || '"Arial Narrow", "Roboto Condensed", Arial, sans-serif'}`;
}
function T(x, y, s, h = 2.5, al = 'left', o = {}) {
  const p = sp(x, y);
  const sz = px(h);
  if (sz < 2.2) return;
  ctx.save();
  ctx.fillStyle = o.col || '#111';
  ctx.font = sheetFontCss(o, sz);
  if (o.ls && 'letterSpacing' in ctx) ctx.letterSpacing = px(o.ls).toFixed(2) + 'px';
  ctx.textAlign = al;
  ctx.textBaseline = 'alphabetic';
  if (o.rot) {
    ctx.translate(p.x, p.y);
    ctx.rotate(o.rot);
    ctx.fillText(String(s), 0, 0);
  } else if (o.mw) {
    const m = ctx.measureText(String(s)).width;
    const k = Math.min(1, px(o.mw) / Math.max(1, m));
    ctx.translate(p.x, p.y);
    ctx.scale(k, 1);
    ctx.fillText(String(s), 0, 0);
  } else ctx.fillText(String(s), p.x, p.y);
  ctx.restore();
}

/* ---------- frame and title block ---------- */
function drawFrame(sh, idx, tot) {
  const T_ = proj().tpl,
    F = T_.fields || {};
  const [W, H] = shSize(sh);
  const st = sh.stamp || T_.stamp;
  ctx.save();
  ctx.strokeStyle = '#111';
  if (sh.frame === false) {
    ctx.restore();
    return;
  }
  if (st === 'album') {
    drawAlbumFrame(sh);
    ctx.restore();
    return;
  }
  const [x0, y0, x1, y1] = shInner(sh);
  R(x0, y0, x1, y1, 0.7);
  if (T_.addCols && st !== 'none' && st !== 'studio') {
    // additional columns on the left margin (Взам. инв. №, Подп. и дата, Инв. № подл.)
    const cols = [
      ['Инв. № подл.', 25],
      ['Подп. и дата', 35],
      ['Взам. инв. №', 25]
    ];
    let yy = y0;
    for (const [n, h] of cols) {
      R(x0 - 12, yy, x0 - 7, yy + h, 0.5);
      R(x0 - 7, yy, x0, yy + h, 0.5);
      T(x0 - 8.6, yy + h / 2, n, 2, 'center', { rot: -Math.PI / 2 });
      yy += h;
    }
  }
  const first = idx === 0;
  if (st === 'gost3' || (st === 'gost3s' && first)) gost3(x1 - 185, y0, F, sh, idx, tot);
  else if (st === 'gost3s') gost3short(x1 - 185, y0, F, sh, idx);
  else if (st === 'studio') studio(x1 - 180, y0, F, sh, idx, tot);
  else if (st === 'custom') {
    const cs = customStamp();
    drawCustomStamp(cs, x1 - cs.w, y0, sh, idx, tot);
  }
  ctx.restore();
}
/** The pictures of the album design (logo) as images: a picture is used when it is loaded, the sheet is redrawn when it arrives. */
const albPics = new Map();
/** The loaded image of a picture of the design, or null while it loads (the sheet is redrawn when it arrives). */
function albumPic(src) {
  if (!src) return null;
  let i = albPics.get(src);
  if (!i) {
    if (albPics.size > 6) albPics.clear();
    i = new Image();
    i.onload = () => dirty();
    i.src = src;
    albPics.set(src, i);
  }
  return i.complete && i.naturalWidth ? i : null;
}
/** Resolves when the logo of the album design is loaded (or after 3 s): the export draws the sheets only after it. */
export function albumPicWait() {
  const src = albumData().logo.image;
  return new Promise(res => {
    if (!src || albumPic(src)) return res();
    const i = albPics.get(src);
    i.addEventListener('load', () => res());
    i.addEventListener('error', () => res());
    setTimeout(res, 3000);
  });
}
/** Draws the frame of the «Альбом» template: the top band (album type and object, studio or logo), the row of the stamp labels, the bottom band with the values and «Лист / Листов» inside the album. */
function drawAlbumFrame(sh) {
  const a = albumData(),
    [W, H] = shSize(sh),
    g = albumGeo(W, H);
  const { no, tot } = albumNo(sh, proj().sheets);
  const u = g.k / 210,
    ff = ALB_FONT[a.font][1],
    c = a.textCol;
  const fillR = (x0, y0, x1, y1, col) => {
    const p = sp(x0, y1),
      q = sp(x1, y0);
    ctx.fillStyle = col;
    ctx.fillRect(p.x, p.y, q.x - p.x, q.y - p.y);
  };
  fillR(0, H - g.top, W, H, a.bandCol);
  fillR(0, 0, W, g.bot, a.bandCol);
  const o = (col, extra = {}) => ({ col, ff, ...extra });
  let x0 = g.m;
  const logo = a.logoPos !== 'title' ? albumPic(a.logo.image) : null;
  const lh = g.top * 0.55;
  if (logo && a.logoPos === 'head') {
    const k = Math.min((lh * 2.2) / logo.naturalWidth, lh / logo.naturalHeight);
    const w = logo.naturalWidth * k,
      h = logo.naturalHeight * k,
      p = sp(g.m, H - (g.top - h) / 2);
    ctx.drawImage(logo, p.x, p.y, px(w), px(h));
    x0 = g.m + lh * 2.2 + 3 * u;
  }
  T(x0, H - g.top / 2 + 0.6 * u, a.head1.toUpperCase(), 2.6 * u, 'left', o(c, { ls: 0.45 * u }));
  T(x0, H - g.top / 2 - 3.2 * u, a.object.toUpperCase(), 2.6 * u, 'left', o(c, { ls: 0.45 * u }));
  if (logo && a.logoPos === 'center') {
    const k = Math.min((lh * 3) / logo.naturalWidth, lh / logo.naturalHeight);
    const w = logo.naturalWidth * k,
      h = logo.naturalHeight * k,
      p = sp(W / 2 - w / 2, H - (g.top - h) / 2);
    ctx.drawImage(logo, p.x, p.y, px(w), px(h));
  } else T(W / 2, H - g.top / 2 - 1 * u, a.studio.toUpperCase(), 2.8 * u, 'center', o(c, { ls: 0.5 * u }));
  const nx = W * (W > H ? 0.3 : 0.34),
    ly = g.bot + g.row * 0.3,
    vy = g.bot / 2 - 1.4 * u;
  T(g.m, ly, 'Разработал:', 3.4 * u, 'left', o('#1d1d1d'));
  T(nx, ly, 'Наименование:', 3.4 * u, 'left', o('#1d1d1d'));
  T(W - g.m - 14 * u, ly, 'Лист:', 3.4 * u, 'right', o('#1d1d1d'));
  T(W - g.m, ly, albPad(no), 3.4 * u, 'right', o('#1d1d1d'));
  T(g.m + 2 * u, vy, a.dev, 4.4 * u, 'left', o(c, { mw: nx - g.m - 6 }));
  T(nx, vy, sh.name || '', 4.4 * u, 'left', o(c, { mw: W - nx - 50 * u }));
  T(W - g.m - 14 * u, vy, 'Листов:', 3.4 * u, 'right', o(albMix(a.bandCol, '#ffffff', 0.65)));
  T(W - g.m, vy, albPad(tot), 3.4 * u, 'right', o(c));
}
/** User-made title block (blocks/views/stamp-editor). */
function drawCustomStamp(cs, x, y, sh, idx, tot) {
  const cx = { name: sh.name || '', no: idx + 1, tot, scale: scalesOf(sh) };
  for (const c of cs.cells) {
    if (+c.lw) R(x + c.x, y + c.y, x + c.x + c.w, y + c.y + c.h, +c.lw);
    const lines = stampText(c.t, cx).split('\n');
    const tx = c.al === 'l' ? x + c.x + 1.2 : c.al === 'r' ? x + c.x + c.w - 1.2 : x + c.x + c.w / 2;
    const al = c.al === 'l' ? 'left' : c.al === 'r' ? 'right' : 'center';
    lines.forEach((ln, j) => {
      const ty = y + c.y + c.h / 2 - (j - (lines.length - 1) / 2) * c.sz * 1.15 - c.sz * 0.35;
      if (ln) T(tx, ty, ln, +c.sz || 2.5, al, { b: !!c.b, mw: c.w - 1.5 });
    });
  }
}
function gost3(x, y, F, sh, idx, tot) {
  R(x, y, x + 185, y + 55, 0.7);
  // left block: 11 rows × 5 mm, columns 10/10/10/10/15/10
  const cw = [10, 10, 10, 10, 15, 10];
  const cx = [x];
  for (const w of cw) cx.push(cx[cx.length - 1] + w);
  for (let i = 1; i < 11; i++) L(x, y + i * 5, x + 65, y + i * 5, i === 7 || i === 8 ? 0.7 : 0.25);
  for (let i = 1; i < cw.length; i++) L(cx[i], y + 30, cx[i], y + 55, 0.7);
  L(cx[2], y, cx[2], y + 30, 0.7);
  L(cx[4], y, cx[4], y + 30, 0.7);
  L(cx[5], y, cx[5], y + 30, 0.7);
  L(x + 65, y, x + 65, y + 55, 0.7);
  ['Изм.', 'Кол.уч', 'Лист', '№док.', 'Подп.', 'Дата'].forEach((n, i) =>
    T(cx[i] + cw[i] / 2, y + 36.3, n, 2.1, 'center', { mw: cw[i] - 1 })
  );
  const roles = [
    ['Разраб.', F.dev],
    ['Пров.', F.chk],
    ['', ''],
    ['Н. контр.', F.nk],
    ['ГИП', F.gip],
    ['', '']
  ];
  roles.forEach(([n, v], i) => {
    const yy = y + 30 - (i + 1) * 5 + 1.4;
    T(x + 1, yy, n, 2.1, 'left', { mw: 19 });
    T(cx[2] + 1, yy, v || '', 2.1, 'left', { mw: 19 });
    if (v) T(cx[5] + 1, yy, F.date || '', 1.9, 'left', { mw: 9 });
  });
  // right block
  L(x + 65, y + 40, x + 185, y + 40, 0.7);
  L(x + 65, y + 25, x + 185, y + 25, 0.7);
  L(x + 135, y, x + 135, y + 25, 0.7);
  L(x + 135, y + 20, x + 185, y + 20, 0.25);
  L(x + 135, y + 10, x + 185, y + 10, 0.7);
  L(x + 150, y + 10, x + 150, y + 25, 0.7);
  L(x + 165, y + 10, x + 165, y + 25, 0.7);
  T(x + 125, y + 46.5, F.code || '', 5, 'center', { mw: 115 });
  T(x + 125, y + 34, F.object || '', 3.5, 'center', { mw: 115 });
  if (F.address) T(x + 125, y + 28.6, F.address, 2.5, 'center', { mw: 115 });
  T(x + 100, y + 14, sh.name || '', 3.5, 'center', { mw: 66 });
  const sc = scalesOf(sh);
  if (sc) T(x + 100, y + 6, sc, 2.5, 'center', { mw: 66 });
  T(x + 142.5, y + 21.3, 'Стадия', 2.1, 'center');
  T(x + 157.5, y + 21.3, 'Лист', 2.1, 'center');
  T(x + 175, y + 21.3, 'Листов', 2.1, 'center');
  T(x + 142.5, y + 13.2, F.stage || '', 3.5, 'center');
  T(x + 157.5, y + 13.2, String(idx + 1), 3.5, 'center');
  T(x + 175, y + 13.2, idx === 0 ? String(tot) : '', 3.5, 'center');
  T(x + 160, y + 3.6, F.org || '', 3, 'center', { mw: 48 });
}
function gost3short(x, y, F, sh, idx) {
  R(x, y, x + 185, y + 15, 0.7);
  const cw = [10, 10, 10, 10, 15, 10];
  let xx = x;
  for (const w of cw) {
    xx += w;
    L(xx, y, xx, y + 15, 0.7);
  }
  L(x, y + 5, x + 65, y + 5, 0.25);
  L(x, y + 10, x + 65, y + 10, 0.25);
  ['Изм.', 'Кол.уч', 'Лист', '№док.', 'Подп.', 'Дата'].reduce((a, n, i) => {
    T(a + cw[i] / 2, y + 1.4, n, 2, 'center', { mw: cw[i] - 1 });
    return a + cw[i];
  }, x);
  L(x + 175, y, x + 175, y + 15, 0.7);
  L(x + 175, y + 8, x + 185, y + 8, 0.25);
  T(x + 180, y + 9.8, 'Лист', 2.1, 'center');
  T(x + 180, y + 2.4, String(idx + 1), 3.5, 'center');
  T(x + 120, y + 9, F.code || '', 4.5, 'center', { mw: 105 });
  T(x + 120, y + 3, sh.name || '', 2.5, 'center', { mw: 105 });
}
function studio(x, y, F, sh, idx, tot) {
  R(x, y, x + 180, y + 20, 0.5);
  L(x + 50, y, x + 50, y + 20, 0.25);
  L(x + 125, y, x + 125, y + 20, 0.25);
  L(x + 150, y, x + 150, y + 20, 0.25);
  T(x + 25, y + 12, F.org || 'Студия', 3.5, 'center', { b: true, mw: 46 });
  T(x + 25, y + 5, F.dev ? 'Автор: ' + F.dev : '', 2.2, 'center', { mw: 46 });
  T(x + 87.5, y + 13, F.object || '', 3, 'center', { mw: 71 });
  T(x + 87.5, y + 5.5, sh.name || '', 3.5, 'center', { b: true, mw: 71 });
  T(x + 137.5, y + 13, 'Масштаб', 2, 'center');
  T(x + 137.5, y + 5.5, scalesOf(sh) || '—', 2.8, 'center', { mw: 23 });
  T(x + 165, y + 13, `${F.stage || ''} · ${F.date || ''}`, 2, 'center', { mw: 28 });
  T(x + 165, y + 5, `Лист ${idx + 1} из ${tot}`, 3, 'center', { mw: 28 });
}
function scalesOf(sh) {
  const s = [...new Set(sh.items.filter(i => i.t === 'vp' && !(i.src.k === 'cam' && i.src.persp)).map(i => vpN(i)))];
  return s.length ? s.map(n => '1:' + n).join(', ') : '';
}

/* ---------- viewport titles ---------- */
export function vpTitle(it) {
  if (it.title) return it.title;
  if (it.t === 'vp' && it.src.k === 'plan')
    return `План ${lvName(it.src.lv) ? '«' + lvName(it.src.lv) + '»' : ''}`.trim();
  if (it.t === 'vp' && it.src.k === 'cam') return it.src.ids ? '3D-вид' : (SH_CAM[it.src.view] || ['Вид'])[0];
  return '';
}
function drawTitle(it) {
  // the caption of a picture: under the frame
  if (it.t === 'pic' && it.caption) T(it.x + it.w / 2, it.y - 4, it.caption, 3, 'center', { mw: it.w });
  if (!proj().tpl.vpTitles || it.showTitle === false) return;
  const t = vpTitle(it);
  if (!t) return;
  const y = it.y + it.h + 2.2;
  ctx.strokeStyle = '#111';
  T(it.x + it.w / 2, y + 1.6, t, 3.5, 'center', { mw: it.w * 0.8 });
  const sc = it.t === 'vp' && !(it.src.k === 'cam' && it.src.persp) ? 'М 1:' + vpN(it) : '';
  const tw = Math.min(it.w * 0.8, t.length * 2.1);
  L(it.x + it.w / 2 - tw / 2, y + 0.6, it.x + it.w / 2 + tw / 2, y + 0.6, 0.5);
  if (sc) T(it.x + it.w / 2 + tw / 2 + 2, y + 1.6, sc, 2.5, 'left');
}

/* ---------- viewports ---------- */
/** Path of a closed contour of paper points (mm) in the current context. */
function polyPath(pts) {
  ctx.beginPath();
  pts.forEach((q, i) => {
    const p = sp(q.x, q.y);
    if (i) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
  });
  ctx.closePath();
}
function screenRect(it) {
  const a = sp(it.x, it.y + it.h),
    b = sp(it.x + it.w, it.y);
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}
function layKey(it) {
  return (
    JSON.stringify(it.layers || null) +
    JSON.stringify(it.layNames || null) +
    JSON.stringify(it.ovl || null) +
    JSON.stringify((S.x && S.x.ovl) || null) +
    (it.src && it.src.stage != null ? JSON.stringify(stageById(it.src.stage)) : '') +
    '|' +
    S.layers.map(l => (l.on ? 1 : 0) + (l.dim ? 2 : 0)).join('')
  );
}
/** Draws a plan viewport directly into the current context (clip to its rectangle). */
function drawPlanVp(it, o = {}) {
  const r = screenRect(it);
  const keepV = { ...view },
    keepVp = docView.vp,
    keepAs = S.x.ascale;
  const mv = vpModelView(it, keepV);
  ctx.save();
  ctx.beginPath();
  if (it.src.clipR) {
    // node: a circle of the node radius around its centre
    const N = vpN(it);
    ctx.arc(r.x + r.w / 2, r.y + r.h / 2, (it.src.clipR / N) * keepV.k, 0, Math.PI * 2);
  } else ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const restoreL = o.active ? null : applyVpLayers(it);
  const pie0 = nodeState.pieForce;
  if (it.src.pie) nodeState.pieForce = true;
  const stOv = docView.stageOv;
  docView.stageOv = it.src.stage ?? null;
  const phOv = docView.phaseOv;
  docView.phaseOv = it.src.phase || null;
  const winA = winAngSet(vpAng(it));
  let rg = false;
  try {
    Object.assign(view, mv);
    docView.vp = it.id;
    S.x.ascale = +it.ascale || vpN(it);
    const nv0 = NV.on;
    if (it.src.nv) NV.on = true;
    // a turned window: the model is drawn in the canvas turned about the window centre (view2d/viewport.js)
    rg = rotBegin();
    try {
      withLv(it.src.lv, () => drawModel({ plain: !o.active, noLv: true, planZ: +it.src.planZ || 0 }));
    } finally {
      NV.on = nv0;
    }
  } finally {
    rotEnd(rg);
    winAngSet(winA);
    if (restoreL) restoreL();
    nodeState.pieForce = pie0;
    docView.stageOv = stOv;
    docView.phaseOv = phOv;
    S.x.ascale = keepAs;
    docView.vp = keepVp;
    if (!o.keepView) Object.assign(view, keepV);
    ctx.restore();
  }
}
/** While the paper is being zoomed the cached images are only scaled; they are redrawn after a pause. */
const zoomBusy = () => Date.now() - (SHT.zoomT || 0) < 350;
const RAS_MAX = 7e6;
/** Plan viewport cached as an image (null — too big at this zoom: draw directly). */
function planRaster(it) {
  const key = JSON.stringify([
    effVer(),
    it.x,
    it.y,
    it.w,
    it.h,
    it.scale,
    it.ascale,
    it.rot || 0,
    it.src,
    layKey(it),
    S.sel.size,
    NV.on
  ]);
  let c = SHT.ras.get(it.id);
  const pxmm = view.k * DPR;
  if (c && c.key === key && (zoomBusy() || Math.abs(c.pxmm / pxmm - 1) < 0.15)) return c;
  if (it.w * it.h * pxmm * pxmm > RAS_MAX) return zoomBusy() && c && c.key === key ? c : null;
  const wpx = Math.max(1, Math.ceil(it.w * view.k)),
    hpx = Math.max(1, Math.ceil(it.h * view.k));
  const cv2 = (c && c.cv) || document.createElement('canvas');
  const dpr = DPR;
  cv2.width = Math.ceil(wpx * dpr);
  cv2.height = Math.ceil(hpx * dpr);
  const c2 = cv2.getContext('2d');
  if (!c || !c.shim) installCadShim(c2);
  const old = swapCtx(c2),
    oldWH = swapWH(wpx, hpx, dpr),
    keepV = { ...view };
  try {
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2.clearRect(0, 0, wpx, hpx);
    // paper view such that the viewport fills the canvas
    Object.assign(view, { x: it.x + it.w / 2, y: it.y + it.h / 2, k: view.k });
    drawPlanVp(it, {});
  } catch (err) {
    console.error('sheet plan viewport', err);
  } finally {
    Object.assign(view, keepV);
    swapWH(...oldWH);
    swapCtx(old);
  }
  c = { cv: cv2, key, shim: true, pxmm };
  SHT.ras.set(it.id, c);
  return c;
}

/** Fill of the section caps of a camera viewport ('black' | 'mat'): its own setting, else the rule of the source view kind. */
export function camFill(it) {
  const s = it.src;
  if (s.fill === 'black' || s.fill === 'mat') return s.fill;
  const src = s.from != null ? byId(s.from) : null;
  const kind =
    src && src.type === 'view3' ? { sb: 'sbox', h: 'hsect', c: 'csect', box: 'vbox' }[src.kind] || 'sect' : 'sect';
  return capFillRule(kind, '');
}
/* camera viewports */
export function camClip(it) {
  const s = it.src;
  const out = [];
  const src = s.from != null ? byId(s.from) : null;
  if (src && src.type === 'sect') {
    const d = XT.sect.dir(src);
    const n = [d.x, d.y, 0];
    out.push({ n, d: -(n[0] * src.a.x + n[1] * src.a.y), cut: true, cap: true });
    const depth = +s.depth || (src.vw && +src.vw.depth) || +src.depth || 4000;
    out.push({ n: [-d.x, -d.y, 0], d: n[0] * src.a.x + n[1] * src.a.y + depth });
  }
  if (src && src.type === 'view3' && src.kind === 'c') {
    if (src.orient === 'h')
      out.push({ n: [0, 0, -1], d: Math.max(+src.z1 || 1200, +src.z2 || 0), cut: true, cap: true });
    else if (src.pts && src.pts.length > 1) {
      // the first leg of the line as the cutting plane (the unfolded view is drawn in «Проектных видах»)
      const [a, b] = src.pts;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const sd = src.flip ? -1 : 1;
      const n = [(-(b.y - a.y) / l) * sd, ((b.x - a.x) / l) * sd, 0];
      const depth = +s.depth || (src.vw && +src.vw.depth) || 4000;
      out.push({ n, d: -(n[0] * a.x + n[1] * a.y), cut: true, cap: true });
      out.push({ n: [-n[0], -n[1], 0], d: n[0] * a.x + n[1] * a.y + depth });
    }
  } else if (src && src.type === 'view3') {
    const x0 = Math.min(src.a.x, src.b.x),
      x1 = Math.max(src.a.x, src.b.x),
      y0 = Math.min(src.a.y, src.b.y),
      y1 = Math.max(src.a.y, src.b.y);
    const sb = src.kind === 'sb';
    out.push(
      { n: [1, 0, 0], d: -x0, cap: sb },
      { n: [-1, 0, 0], d: x1, cap: sb },
      { n: [0, 1, 0], d: -y0, cap: sb },
      { n: [0, -1, 0], d: y1, cap: sb }
    );
    if (src.kind === 'h') out.push({ n: [0, 0, -1], d: +src.z || 1200, cut: true, cap: true });
    if (src.kind === 'box' || sb)
      out.push(
        { n: [0, 0, -1], d: +src.z1 || 2700, cut: true, cap: true },
        { n: [0, 0, 1], d: -(+src.z0 || 0), cap: sb }
      );
  }
  if (s.cutZ) out.push({ n: [0, 0, -1], d: +s.cutZ, cut: true, cap: true });
  return out;
}
export function camGeo(it) {
  const s = it.src;
  const restore = applyVpLayers(it);
  const ph0 = docView.phaseOv,
    st0 = docView.stageOv;
  docView.phaseOv = s.phase || null;
  docView.stageOv = s.stage ?? null;
  try {
    return soft3dGeo({
      ids: s.ids || null,
      lv: s.lv ?? null,
      allLv: s.allLv !== false && !s.ids,
      lkey: layKey(it) + '|' + phaseMode()
    });
  } finally {
    docView.phaseOv = ph0;
    docView.stageOv = st0;
    restore();
  }
}
/** What to fit the camera to: the box of a view3 region (not the whole model), else the geometry. */
function fitGeo(it, G) {
  const src = it.src.from != null ? byId(it.src.from) : null;
  if (src && src.type === 'view3' && src.a && src.b) {
    const bx = src.kind === 'box' || src.kind === 'sb';
    const z0 = bx ? +src.z0 || 0 : 0;
    const z1 = bx ? +src.z1 || S.ceil : src.kind === 'h' ? +src.z || 1200 : S.ceil;
    return {
      box: [
        Math.min(src.a.x, src.b.x),
        Math.min(src.a.y, src.b.y),
        z0,
        Math.max(src.a.x, src.b.x),
        Math.max(src.a.y, src.b.y),
        z1
      ]
    };
  }
  return G;
}
/**
 * What an orthographic view cut by planes (a section) really shows: { tgt, ex, ey } of the cut geometry, to fit the camera to it
 * and not to the whole model. null — no cut, a perspective view, or a cube (it is fitted to its own box).
 */
function fitExtents(it, G, dir) {
  if (it.src.persp) return null;
  const src = it.src.from != null ? byId(it.src.from) : null;
  if (src && src.type === 'view3' && src.a && src.b) return null;
  const clip = camClip(it);
  return clip.length ? camExtents({ dir }, G, clip, vpAng(it)) : null;
}
/** The camera of a camera viewport (fitted to the geometry G first when it is not yet or «fit» is asked). */
export function camFor(it, G) {
  const s = it.src;
  const dir = s.dir || (SH_CAM[s.view] || SH_CAM.iso)[1];
  if (!s.tgt || s.fit) {
    const f = camFit({ dir, persp: s.persp }, fitGeo(it, G), it.w, it.h, undefined, vpAng(it));
    const ext = fitExtents(it, G, dir);
    if (ext) {
      const need = Math.max((2 * ext.ex) / (it.w * 0.92), (2 * ext.ey) / (it.h * 0.92));
      f.tgt = ext.tgt;
      f.N = [1, 2, 5, 10, 20, 25, 50, 75, 100, 200].find(n => n >= need) || Math.ceil(need);
    }
    s.tgt = f.tgt.map(v => Math.round(v));
    if (s.fit || !it.scale) it.scale = f.N;
    s.dist = Math.round(f.dist);
    s.fit = false;
  }
  return camOf({
    dir,
    tgt: s.tgt,
    N: vpN(it),
    persp: !!s.persp,
    fov: s.fov || 45,
    dist: s.dist || 8000,
    vh: it.h,
    near: s.near,
    far: s.far,
    vc: s.vc
  });
}
/** Model size (mm) the camera viewport must show: the width and height of the fitted geometry in the view plane (null for a perspective one). */
export function camContentSize(it) {
  const s = it.src;
  if (s.persp) return null;
  const dir = s.dir || (SH_CAM[s.view] || SH_CAM.iso)[1];
  const G = camGeo(it);
  const ext = fitExtents(it, G, dir);
  if (ext) return { w: 2 * ext.ex, h: 2 * ext.ey };
  const g = fitGeo(it, G);
  const ex = camFit({ dir }, g, 1, 1e12, [1], vpAng(it)).N;
  const ey = camFit({ dir }, g, 1e12, 1, [1], vpAng(it)).N;
  // camFit keeps 8 % of margin: N = 2·extent / (0.92·size)
  return { w: ex * 0.92, h: ey * 0.92 };
}
export const camRasterX = it => camRaster(it);
function camRaster(it) {
  // the first fit changes the camera of the viewport: do it before the cache key
  if (it.src.fit || !it.src.tgt) camFor(it, camGeo(it));
  const key = JSON.stringify([geoVer(), it.w, it.h, it.scale, it.rot || 0, it.src, layKey(it)]);
  let c = SHT.ras.get(it.id);
  // a turned window needs the picture of the box that covers the turned rectangle
  const [bw, bh] = turnedBox(it);
  // resolution: the screen one, limited so that a zoomed-in 3D view does not redraw millions of pixels
  const pxmm = Math.min(view.k * DPR, Math.sqrt(RAS_MAX / Math.max(1, bw * bh)));
  if (c && c.key === key && (zoomBusy() || Math.abs(c.pxmm / pxmm - 1) < 0.2)) return c;
  const wpx = Math.ceil(bw * pxmm),
    hpx = Math.ceil(bh * pxmm);
  if (wpx < 1 || hpx < 1) return null;
  const cv2 = (c && c.cv) || document.createElement('canvas');
  cv2.width = wpx;
  cv2.height = hpx;
  const c2 = cv2.getContext('2d');
  c2.clearRect(0, 0, wpx, hpx);
  let info = null;
  try {
    const G = camGeo(it);
    const cam = camFor(it, G);
    info = soft3dPaint(c2, G, cam, {
      k: pxmm,
      w: bw,
      h: bh,
      clip: camClip(it),
      fill: camFill(it),
      style: it.src.style || 'lines'
    });
  } catch (err) {
    console.error('sheet 3D viewport', err);
  }
  c = { cv: cv2, key, info, pxmm };
  SHT.ras.set(it.id, c);
  return c;
}
/** Size [w, h] (mm) of the box that covers the window of a viewport turned by its angle. */
function turnedBox(it) {
  const a = vpAng(it),
    ca = Math.abs(Math.cos(a)),
    sa = Math.abs(Math.sin(a));
  return [it.w * ca + it.h * sa, it.w * sa + it.h * ca];
}
/** Projects a world point of a camera viewport to paper coords (the window angle of the viewport is applied). */
export function camToPaper(it, cam, v) {
  const q = cam.project(v);
  if (!q) return null;
  const d = turnP(vpAng(it), { x: q[0], y: q[1] });
  return { x: it.x + it.w / 2 + d.x, y: it.y + it.h / 2 + d.y, z: q[2] };
}
const AX3 = { xy: [0, 0, 1], xz: [0, 1, 0], yz: [1, 0, 0] };
/** Geometry of a 3D dimension: points of the dimension line and the value. */
export function dim3Geo(d) {
  const N = AX3[d.pl] || AX3.xy;
  const D = v3.sub(d.b, d.a);
  let dir;
  if (d.m === 'x') dir = [1, 0, 0];
  else if (d.m === 'y') dir = [0, 1, 0];
  else if (d.m === 'z') dir = [0, 0, 1];
  else {
    const k = v3.dot(D, N);
    dir = v3.nrm([D[0] - N[0] * k, D[1] - N[1] * k, D[2] - N[2] * k]);
  }
  const val = v3.dot(D, dir);
  let o = v3.cross(N, dir);
  if (Math.hypot(...o) < 1e-6) o = v3.cross([0, 0, 1], dir);
  o = v3.nrm(o);
  const off = +d.off || 0;
  const P1 = [d.a[0] + o[0] * off, d.a[1] + o[1] * off, d.a[2] + o[2] * off];
  const P2 = [P1[0] + dir[0] * val, P1[1] + dir[1] * val, P1[2] + dir[2] * val];
  return { P1, P2, val: Math.abs(val), o, dir, N };
}
function drawDims3(it, cam) {
  if (!it.dims3 || !it.dims3.length) return;
  ctx.save();
  ctx.strokeStyle = '#111';
  ctx.fillStyle = '#111';
  for (const d of it.dims3) {
    const g = dim3Geo(d);
    const A = camToPaper(it, cam, d.a),
      B = camToPaper(it, cam, d.b),
      P1 = camToPaper(it, cam, g.P1),
      P2 = camToPaper(it, cam, g.P2);
    if (!A || !B || !P1 || !P2) continue;
    // extension lines with 2 mm overshoot
    const ext = (p, q) => {
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      L(
        p.x + ((q.x - p.x) / l) * 1,
        p.y + ((q.y - p.y) / l) * 1,
        q.x + ((q.x - p.x) / l) * 2,
        q.y + ((q.y - p.y) / l) * 2,
        0.18
      );
    };
    ext(A, P1);
    ext(B, P2);
    const l = Math.hypot(P2.x - P1.x, P2.y - P1.y) || 1;
    const ux = (P2.x - P1.x) / l,
      uy = (P2.y - P1.y) / l;
    L(P1.x - ux * 2, P1.y - uy * 2, P2.x + ux * 2, P2.y + uy * 2, 0.25);
    // ticks 45°
    for (const p of [P1, P2]) {
      const tx = (ux - uy) * 1.2,
        ty = (uy + ux) * 1.2;
      L(p.x - tx, p.y - ty, p.x + tx, p.y + ty, 0.5);
    }
    let ang = Math.atan2(uy, ux);
    if (ang > Math.PI / 2) ang -= Math.PI;
    if (ang < -Math.PI / 2) ang += Math.PI;
    const m = { x: (P1.x + P2.x) / 2 - Math.sin(ang) * 0.8, y: (P1.y + P2.y) / 2 + Math.cos(ang) * 0.8 };
    T(m.x, m.y, d.txt || String(Math.round(g.val)), d.h || 2.5, 'center', { rot: -ang });
  }
  ctx.restore();
}
/**
 * Leaders of the ventilation elements on a 3D / axonometric viewport (it.src.tags): from a point of the element to a
 * shelf with the text taken from the model; shelves go to free places so that they do not overlap.
 */
function vent3Anchor(e) {
  if (e.type === 'duct') {
    const q = ductPath3(e);
    let bi = 1,
      bl = -1;
    for (let i = 1; i < q.length; i++) {
      const l = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]);
      if (l > bl) {
        bl = l;
        bi = i;
      }
    }
    const a = q[bi - 1] || q[0],
      b = q[bi] || q[0];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  }
  if (e.type === 'hvu') return [e.p.x, e.p.y, hvZ(e) + hvDim(e)[2] / (e.kind === 'sil' ? 2 : 1)];
  if (e.type === 'ac') return [e.p.x, e.p.y, acZ(e) + acDim(e)[2]];
  return null;
}
function drawVentTags(it, cam) {
  if (!it.src.tags) return;
  const ids = it.src.ids ? new Set(it.src.ids) : null;
  const els = S.ents.filter(
    e =>
      (!ids || ids.has(e.id)) &&
      visible(e) &&
      ((e.type === 'duct' && !e.flex && ductLen3(e) > 900) ||
        e.type === 'hvu' ||
        (e.type === 'ac' && e.kind === 'duct'))
  );
  const h = 2.5, // ГОСТ 2.304: the smallest text of a drawing
    boxes = [];
  ctx.save();
  ctx.strokeStyle = '#222';
  for (const e of els) {
    const P3 = vent3Anchor(e);
    const A = P3 && camToPaper(it, cam, P3);
    if (!A || A.x < it.x || A.x > it.x + it.w || A.y < it.y || A.y > it.y + it.h) continue;
    const lines = (ventLabel(e, true) || '').split('\n').filter(Boolean);
    if (!lines.length) continue;
    const w = Math.max(...lines.map(l => l.length)) * h * 0.52 + 1.5,
      H = lines.length * h * 1.3 + 0.8;
    let pick = null;
    for (const R of [8, 13, 19, 26])
      for (const [dx, dy] of [
        [1, -1],
        [-1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        if (pick) break;
        const x0 = A.x + dx * R + (dx < 0 ? -w : 0),
          y1 = A.y + dy * R;
        const b = { x0, y0: y1 - H, x1: x0 + w, y1 };
        if (b.x0 < it.x || b.x1 > it.x + it.w || b.y0 < it.y || b.y1 > it.y + it.h) continue;
        if (!boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) pick = { b, dx };
      }
    if (!pick) continue;
    boxes.push(pick.b);
    const sx = pick.dx > 0 ? pick.b.x0 : pick.b.x1;
    L(A.x, A.y, sx, pick.b.y1, 0.18);
    L(pick.b.x0, pick.b.y1, pick.b.x1, pick.b.y1, 0.18);
    const c = sp(A.x, A.y);
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1, px(0.5)), 0, Math.PI * 2);
    ctx.fill();
    lines.forEach((l, i) => T(pick.b.x0 + 0.6, pick.b.y1 - 0.5 - (lines.length - 1 - i) * h * 1.3, l, h));
  }
  ctx.restore();
}
function drawCamVp(it, direct) {
  const r = screenRect(it);
  if (ctx.__cadRecorder) {
    // DWG / DXF: a 3D view is a raster picture — only its frame and a note go into the drawing
    ctx.save();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#000';
    ctx.font = `${3 * view.k}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('3D-вид: см. PDF / PNG листа', r.x + r.w / 2, r.y + r.h / 2);
    ctx.restore();
    return;
  }
  const a = vpAng(it);
  if (direct) {
    const G = camGeo(it);
    const cam = camFor(it, G);
    const [bw, bh] = turnedBox(it);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    if (a) ctx.rotate(-a);
    ctx.translate((-bw * view.k) / 2, (-bh * view.k) / 2);
    soft3dPaint(ctx, G, cam, {
      k: view.k,
      w: bw,
      h: bh,
      clip: camClip(it),
      fill: camFill(it),
      style: it.src.style || 'lines'
    });
    ctx.restore();
    drawDims3(it, cam);
    drawVentTags(it, cam);
    return;
  }
  const c = camRaster(it);
  if (c && !a) ctx.drawImage(c.cv, r.x, r.y, r.w, r.h);
  else if (c) {
    const [bw, bh] = turnedBox(it);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(-a);
    ctx.drawImage(c.cv, (-bw * view.k) / 2, (-bh * view.k) / 2, bw * view.k, bh * view.k);
    ctx.restore();
  }
  try {
    const G = camGeo(it);
    const cam = camFor(it, G);
    drawDims3(it, cam);
    drawVentTags(it, cam);
  } catch (err) {}
}
/** Snap points of a camera viewport in paper coords: [{p, w (world), k}]. */
export function camSnaps(it) {
  const G = camGeo(it);
  const cam = camFor(it, G);
  return {
    cam,
    pts: soft3dSnaps(G, cam, camClip(it)).map(([x, y, z, w, k]) => {
      const d = turnP(vpAng(it), { x, y });
      return { p: { x: it.x + it.w / 2 + d.x, y: it.y + it.h / 2 + d.y }, z, w, k };
    })
  };
}

/* ---------- inserted drawings ---------- */
export function imgSvg(it) {
  const s = it.src;
  try {
    if (s.k === 'furn') {
      const M = furnModel(s.kind, s.id);
      if (!M) return null;
      const pages = furnSheets(M, null);
      const p = pages[Math.min(pages.length - 1, s.page || 0)];
      return p ? { svg: p.svg(), w: 420, h: 297 } : null;
    }
    if (s.k === 'panel') {
      let sv = panelSvgMM(null);
      const vb = (sv.match(/viewBox="([^"]+)"/) || [])[1];
      if (!vb) return null;
      const [, , w, h] = vb.split(/\s+/).map(Number);
      sv = sv.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `);
      return { svg: sv, w, h };
    }
    if (s.k === 'mf') {
      const e = byId(s.id);
      if (!e) return null;
      let sv = mfSvg(e);
      const w = +(sv.match(/width="([\d.]+)"/) || [])[1] || 400,
        h = +(sv.match(/height="([\d.]+)"/) || [])[1] || 300;
      sv = sv.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      return { svg: sv, w, h };
    }
    if (s.k === 'mfiso') {
      const e = byId(s.id);
      return e ? mfIsoDrawing(e, s.mode) : null;
    }
    if (s.k === 'scheme') return elecSchemeSvg();
  } catch (err) {
    console.error('sheet drawing', err);
  }
  return null;
}
/** The picture of an inserted drawing (cached by its source and the document version): { w, h, img, ok, ... } or null. */
export function imgOf(it) {
  const key = JSON.stringify([it.src, effVer()]);
  let c = SHT.imgs.get(it.id);
  if (c && (c.key === key || (c.loading && Date.now() - c.t < 3000))) return c;
  const d = imgSvg(it);
  if (!d || typeof Image === 'undefined') return null;
  const im = new Image();
  c = { key, img: im, ok: false, loading: true, t: Date.now(), w: d.w, h: d.h, svg: d.svg };
  c.wait = new Promise(res => {
    im.onload = () => {
      c.ok = true;
      c.loading = false;
      dirty();
      res();
    };
    im.onerror = () => {
      c.loading = false;
      res();
    };
  });
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d.svg);
  SHT.imgs.set(it.id, c);
  return c;
}
/**
 * Waits until the inserted drawings of all sheets (the panel, the diagrams, the furniture drawings: `imgOf`) are loaded — the print,
 * PDF, PNG and the set HTML would show «Загрузка…» instead of a drawing whose picture is not ready yet (the picture is remade
 * after every change of the document). At most 6 s.
 * @returns {Promise<void>}
 */
export function imgsReady() {
  const w = [];
  for (const sh of proj().sheets)
    for (const it of sh.items || [])
      if (it.t === 'img') {
        const c = imgOf(it);
        if (c && !c.ok && c.loading && c.wait) w.push(c.wait);
      }
  if (!w.length) return Promise.resolve();
  return Promise.race([Promise.all(w), new Promise(res => setTimeout(res, 6000))]);
}
/**
 * Where an inserted drawing sits in its window: z — paper mm per drawing mm, (cx, cy) — the drawing point (mm, y down)
 * at the window centre. Without its own «vw» the drawing is fitted into the window (turned by the window angle).
 */
export function imgWin(it, c) {
  const v = it.vw;
  if (v && v.z > 0 && Number.isFinite(+v.cx) && Number.isFinite(+v.cy)) return { z: +v.z, cx: +v.cx, cy: +v.cy };
  const a = vpAng(it),
    ca = Math.abs(Math.cos(a)),
    sa = Math.abs(Math.sin(a));
  return { z: Math.min(it.w / (c.w * ca + c.h * sa), it.h / (c.w * sa + c.h * ca)), cx: c.w / 2, cy: c.h / 2 };
}
function drawImgItem(it) {
  const r = screenRect(it);
  const c = imgOf(it);
  if (!c) {
    T(it.x + it.w / 2, it.y + it.h / 2, 'Источник чертежа не найден', 3, 'center', { col: '#a33' });
    return;
  }
  if (!c.ok && !(ctx.__cadRecorder && c.svg)) {
    T(it.x + it.w / 2, it.y + it.h / 2, 'Загрузка…', 3, 'center', { col: '#777' });
    return;
  }
  // fit preserving the aspect, or the window of the drawing (zoom, pan, turn)
  const W_ = imgWin(it, c),
    kp = W_.z * view.k,
    a = vpAng(it);
  const w = c.w * kp,
    h = c.h * kp;
  const x0 = r.x + r.w / 2 - W_.cx * kp,
    y0 = r.y + r.h / 2 - W_.cy * kp;
  if (ctx.__cadRecorder && c.svg) return ctx.drawSvg(c.svg, x0, y0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  if (a) ctx.rotate(-a);
  ctx.drawImage(c.img, -W_.cx * kp, -W_.cy * kp, w, h);
  ctx.restore();
}

/** The item «Изображение»: the picture of the store in its frame (fit / fill / crop, turn); the DXF gets only the frame and the title (the picture is a raster). */
function drawPicItem(it) {
  const r = screenRect(it);
  const o = picOf(it);
  if (ctx.__cadRecorder) {
    R(it.x, it.y, it.x + it.w, it.y + it.h, 0.25);
    return;
  }
  if (!o) {
    T(it.x + it.w / 2, it.y + it.h / 2, 'Изображение не найдено', 3, 'center', { col: '#a33' });
    return;
  }
  if (!o.im) {
    T(it.x + it.w / 2, it.y + it.h / 2, 'Загрузка…', 3, 'center', { col: '#777' });
    return;
  }
  const L_ = picLayout(it, o.d.w, o.d.h),
    kp = L_.s * view.k;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(r.x + r.w / 2 - (L_.u - 0.5) * L_.rw * kp, r.y + r.h / 2 - (L_.v - 0.5) * L_.rh * kp);
  if (L_.rot) ctx.rotate((L_.rot * Math.PI) / 2);
  ctx.drawImage(o.im, (-o.d.w * kp) / 2, (-o.d.h * kp) / 2, o.d.w * kp, o.d.h * kp);
  ctx.restore();
}

/* ---------- specification table ---------- */
function specRows(it) {
  let data = [];
  try {
    const m = new Map();
    for (const r of specRowsPriced({ thumbs: false })) (m.get(r.sec) || m.set(r.sec, []).get(r.sec)).push(r);
    data = [...m];
  } catch (err) {
    data = [];
  }
  const rows = [];
  for (const [sec, list] of data) {
    if (it.src.sec && it.src.sec !== sec) continue;
    rows.push({ sec });
    for (const r of list) rows.push({ n: r.name, u: r.u, q: r.q });
  }
  return rows;
}
/**
 * A part of a ведомость on a sheet (item `spec` with src.vid): the title («Продолжение ведомости …» on the next parts), the header that repeats, the lines
 * with the groups, subtotals and the total. The text is the project text style (font, weight, italic). Coordinates: it.x, it.y (the bottom), paper mm, y up.
 */
/**
 * The symbol of a legend column (views/ved-symbol) centred at (cx, cy) of a sheet, fitted into w × h mm: paths on the canvas (DXF gets them as
 * primitives), the texts as sheet texts.
 */
function drawSymBox(sym, cx, cy, w, h) {
  const F = vedSymFit(sym, Math.max(0.5, w), Math.max(0.5, h));
  if (!F) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const o of F.ops) {
    if (o.t === 'p') {
      ctx.beginPath();
      o.pts.forEach(([x, y], i) => {
        const p = sp(cx + x, cy - y);
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      });
      if (o.closed) ctx.closePath();
      if (o.k === 'f') {
        ctx.fillStyle = o.col;
        ctx.fill();
      } else {
        ctx.strokeStyle = o.col;
        ctx.lineWidth = Math.max(0.6, px(o.lw));
        ctx.setLineDash(o.dash ? o.dash.map(d => Math.max(1, px(d))) : []);
        ctx.stroke();
      }
    } else T(cx + o.x, cy - o.y, o.text, o.size, o.al === 'center' ? 'center' : 'left', { col: o.col });
  }
  ctx.restore();
}
/** Draws a ведомость item of a sheet: the table with the symbols (shared with DXF export). */
function drawVed(it) {
  const v = vedById(it.src.vid);
  const top = it.y + it.h;
  if (!v) {
    T(it.x + 2, top - 5, 'Ведомость удалена из проекта', 3, 'left', { col: '#a33' });
    R(it.x, it.y, it.x + it.w, top, 0.25);
    return;
  }
  const part = it.src.part || 0;
  const sizes = vedSizesOf(v.id);
  sizes[part] = [it.w, it.h];
  const Ly = vedPartLayout(v, sizes, part);
  const ts = textStyle();
  const o = (v.style || {}).ts === 'own' ? {} : { ff: ts.font, w: ts.wt, i: ts.ital };
  const Y = r => top - r;
  const fs = Ly.fs,
    lh = fs * 1.2;
  ctx.strokeStyle = '#111';
  if (Ly.titleH)
    T(it.x + 1, Y(Ly.titleH - 1.6), Ly.title, Math.max(3, fs * 1.4), 'left', { ...o, b: true, mw: it.w - 2 });
  const t0 = Ly.titleH;
  // a cell: its lines (wrapped by words), centred vertically in the row of height h
  const cell = (c, ry, h, rows, b) => {
    if (!rows || !rows.length) return;
    const x = it.x + c.x;
    const y0 = ry + (h - rows.length * lh) / 2;
    rows.forEach((txt, j) => {
      if (!txt) return;
      const base = Y(y0 + (j + 1) * lh - lh * 0.22);
      if (c.al === 'r') T(x + c.w - 0.8, base, txt, fs, 'right', { ...o, b, mw: c.w - 1.2 });
      else if (c.al === 'c') T(x + c.w / 2, base, txt, fs, 'center', { ...o, b, mw: c.w - 1 });
      else T(x + 0.8, base, txt, fs, 'left', { ...o, b, mw: c.w - 1.2 });
    });
  };
  const lastLn = Ly.lines[Ly.lines.length - 1];
  const bodyEnd = lastLn ? lastLn.y + lastLn.h : t0 + Ly.headH;
  if (Ly.headH) {
    Ly.cols.forEach(c => cell({ ...c, al: 'c' }, t0, Ly.headH, c.hl, true));
    L(it.x, Y(t0), it.x + it.w, Y(t0), 0.5);
    L(it.x, Y(t0 + Ly.headH), it.x + it.w, Y(t0 + Ly.headH), 0.5);
  }
  for (const ln of Ly.lines) {
    if (ln.t === 'g')
      T(it.x + 0.8, Y(ln.y + (ln.h + lh) / 2 - lh * 0.22), ln.text, fs, 'left', { ...o, b: true, mw: it.w - 2 });
    else
      ln.cells.forEach((tx, i) => {
        cell(Ly.cols[i], ln.y, ln.h, ln.wr ? ln.wr[i] : [tx], ln.t !== 'r');
        if (ln.sy && ln.sy[i])
          drawSymBox(
            ln.sy[i],
            it.x + Ly.cols[i].x + Ly.cols[i].w / 2,
            Y(ln.y + ln.h / 2),
            Ly.cols[i].w - 1.2,
            ln.h - 1.2
          );
      });
    if (Ly.grid || ln.t === 'T') L(it.x, Y(ln.y + ln.h), it.x + it.w, Y(ln.y + ln.h), ln.t === 'T' ? 0.5 : 0.18);
  }
  if (Ly.grid)
    for (let i = 1; i < Ly.cols.length; i++) L(it.x + Ly.cols[i].x, Y(t0), it.x + Ly.cols[i].x, Y(bodyEnd), 0.18);
  R(it.x, Y(t0), it.x + it.w, Y(bodyEnd), 0.5);
  if (Ly.err) T(it.x + 1, it.y + 1.5, Ly.err, 2, 'left', { col: '#a33' });
  else if (Ly.empty)
    T(it.x + 1, it.y + 1.5, 'Часть пуста: удалите её или уменьшите таблицу', 2, 'left', { col: '#a33' });
  else if (Ly.rest > 0 && sizes.length - 1 === part)
    T(
      it.x + 1,
      it.y + 1.5,
      `… ещё ${Ly.rest} ${plural(Ly.rest, 'строка', 'строки', 'строк')}: «Продолжить…» в свойствах таблицы`,
      2,
      'left',
      {
        col: '#a33'
      }
    );
}
function drawSpec(it) {
  if (it.src && it.src.vid) return drawVed(it);
  const rows = specRows(it);
  const h = it.src.rh || 6;
  const cols = [8, it.w - 8 - 14 - 18, 14, 18];
  let y = it.y + it.h;
  ctx.strokeStyle = '#111';
  const head = ['Поз.', 'Наименование', 'Ед.', 'Кол.'];
  let x = it.x;
  R(it.x, y - 10, it.x + it.w, y, 0.5);
  head.forEach((t, i) => {
    T(x + cols[i] / 2, y - 6.2, t, 2.5, 'center', { mw: cols[i] - 1 });
    x += cols[i];
    if (i < 3) L(x, y - 10, x, it.y, 0.5);
  });
  y -= 10;
  let pos = 1;
  for (const r of rows) {
    if (y - h < it.y) {
      T(
        it.x + it.w / 2,
        it.y + 1.5,
        `… ещё ${rows.length} ${plural(rows.length, 'строка', 'строки', 'строк')} — увеличьте таблицу или выберите раздел`,
        2,
        'center',
        { col: '#a33' }
      );
      break;
    }
    L(it.x, y - h, it.x + it.w, y - h, 0.18);
    if (r.sec) T(it.x + cols[0] + 2, y - h + 1.8, r.sec, 2.5, 'left', { b: true, mw: cols[1] - 3 });
    else {
      T(it.x + cols[0] / 2, y - h + 1.8, String(pos++), 2.2, 'center');
      T(it.x + cols[0] + 1.5, y - h + 1.8, r.n, 2.2, 'left', { mw: cols[1] - 3 });
      T(it.x + cols[0] + cols[1] + cols[2] / 2, y - h + 1.8, r.u || '', 2.2, 'center', { mw: cols[2] - 1 });
      T(it.x + it.w - 1.5, y - h + 1.8, String(Math.round((+r.q || 0) * 100) / 100).replace('.', ','), 2.2, 'right', {
        mw: cols[3] - 2
      });
    }
    y -= h;
  }
  R(it.x, it.y, it.x + it.w, it.y + it.h, 0.5);
}

/* ---------- the whole sheet ---------- */
/**
 * Draws the sheet into the current context with the current view as the paper view.
 * o.direct — viewports drawn directly (export); o.active — id of the viewport in model space; o.ui — selection marks;
 * o.noVed — the ведомости are not drawn (the print document puts them over the picture as text: vedItemHtml).
 */
export function drawSheet(sh, o = {}) {
  // the paper is drawn without the angle of an active window (a window turns only its own content)
  const winA = winAngSet(null);
  try {
    drawSheet0(sh, o);
  } finally {
    winAngSet(winA);
  }
}
/** The sheet drawing itself (drawSheet wraps it so that the paper is drawn without the angle of an active window). */
function drawSheet0(sh, o) {
  const [W, H] = shSize(sh);
  const idx = shIndex(sh),
    tot = proj().sheets.length;
  // the paper with a shadow
  const a = sp(0, H),
    b = sp(W, 0);
  ctx.save();
  if (!o.direct) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(a.x + 4, a.y + 4, b.x - a.x, b.y - a.y);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.restore();
  for (const it of sh.items) {
    // the ведомости of the print document are text over the picture of the sheet (o.noVed)
    if (o.noVed && it.t === 'spec' && it.src && it.src.vid) continue;
    // a window of a complex shape: everything of the viewport is cut by its contour (screen, print, PDF)
    const poly = vpPoly(it);
    ctx.save();
    try {
      if (poly) {
        polyPath(poly);
        ctx.clip();
      }
      if (it.t === 'vp' && it.src.k === 'plan') {
        if (o.direct || it.id === o.active) drawPlanVp(it, { active: it.id === o.active });
        else {
          const c = planRaster(it);
          const r = screenRect(it);
          if (c) ctx.drawImage(c.cv, r.x, r.y, r.w, r.h);
          else drawPlanVp(it, {});
        }
      } else if (it.t === 'vp' && it.src.k === 'cam') drawCamVp(it, o.direct);
      else if (it.t === 'img') drawImgItem(it);
      else if (it.t === 'pic') drawPicItem(it);
      else if (it.t === 'spec') drawSpec(it);
    } catch (err) {
      console.error('sheet item', it, err);
    }
    ctx.restore();
    try {
      if (it.frame) {
        ctx.strokeStyle = '#111';
        if (poly) {
          polyPath(poly);
          ctx.lineWidth = Math.max(0.6, px(0.25));
          ctx.stroke();
        } else R(it.x, it.y, it.x + it.w, it.y + it.h, 0.25);
      }
      drawTitle(it);
    } catch (err) {
      console.error('sheet item', it, err);
    }
  }
  drawFrame(sh, idx, tot);
}
