/**
 * blocks/views/sheet-pic
 *
 * The item «Изображение» of a sheet (`t: 'pic'`, not the drawing `img` of the program): a loaded picture or a render of the 3D view in a frame with
 * a title and a caption. Sources: a file (PNG / JPEG / WebP by the content, SVG is rasterized through <img> so that no script runs), drag and drop of a
 * file onto the sheet, paste from the clipboard (event `paste`), a render of a 3D view (`pic3dAdd`, camera kept in `src.cam`, «Обновить рендер»).
 * The data of the pictures live in the store of the project (pic-store.js); the item keeps the reference and the frame (fit, zoom, centre, turn).
 */
import { uiHooks } from '../../core/document.js';
import { fmt, fmtNum } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { esc, log, progressStart } from '../uikit/index.js';
import { V3 } from '../view3d/index.js';
import { camList, camName, camSheetCfg } from './camera.js';
import {
  PIC_LIMITS,
  picAdd,
  picBox,
  picGet,
  picLayout,
  picPurge,
  picSizeText,
  picSniff,
  picStats
} from './pic-store.js';
import { SH_CAM, newItemId, shCur, shInner } from './sheet-model.js';
import { SHT, camClip, camFill, camFor, camGeo } from './sheet-render.js';
import { soft3dPaint } from './soft3d.js';

/** Hooks that sheet-ui registers: panel() redraws the side panel, at(clientX, clientY) gives the paper point (or null), camItem(o) makes a camera viewport item. */
export const picUi = { panel() {}, at: () => null, camItem: () => null, camSources: () => [], dirty() {} };

/** Size of the handles of an item on the paper (px): bigger under a finger. */
export function picHandleSize() {
  let coarse = false;
  try {
    coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  } catch (e) {
    coarse = false;
  }
  return coarse ? { hit: 18, draw: 14 } : { hit: 7, draw: 8 };
}

/* ---------- the item ---------- */
/**
 * A new picture item on the sheet sh for the reference ref of the store. The frame has the aspect of the picture unless o.w / o.h are given; the
 * place is o.x / o.y or the first free one. Returns the item.
 */
export function addPicItem(sh, ref, o = {}) {
  const d = picGet(ref);
  if (!d) return null;
  const rot = o.rot || 0;
  const ar = rot % 180 ? d.h / d.w : d.w / d.h;
  const box = o.w && o.h ? { w: o.w, h: o.h } : picBox(shInner(sh), ar);
  const [x0, y0, x1, y1] = shInner(sh);
  const pos =
    o.x != null
      ? o
      : {
          x: x0 + Math.max(0, (x1 - x0 - box.w) / 2) + (sh.items.length % 4) * 6,
          y: y1 - box.h - 12 - (sh.items.length % 4) * 6
        };
  const it = {
    id: newItemId(),
    t: 'pic',
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w: box.w,
    h: box.h,
    src: { k: 'pic', ref },
    fit: 'fit',
    rot,
    frame: true,
    title: o.title || '',
    caption: o.caption || '',
    showTitle: o.showTitle
  };
  if (o.cam) it.src.cam = o.cam;
  sh.items.push(it);
  return it;
}
/** Keeps the aspect of a picture frame being resized by the handle k from the state o = { x, y, w, h } to (w, h): returns { x, y, w, h }. */
export function picKeepRatio(o, k, w, h) {
  const corner = k.length === 2;
  let s;
  if (corner) {
    const a = w / o.w,
      b = h / o.h;
    s = Math.abs(a - 1) >= Math.abs(b - 1) ? a : b;
  } else s = k === 'e' || k === 'w' ? w / o.w : h / o.h;
  const nw = Math.round(o.w * s),
    nh = Math.round(o.h * s);
  let x = o.x,
    y = o.y;
  if (k.includes('w')) x = o.x + o.w - nw;
  else if (!k.includes('e')) x = o.x + Math.round((o.w - nw) / 2);
  if (k.includes('s')) y = o.y + o.h - nh;
  else if (!k.includes('n')) y = o.y + Math.round((o.h - nh) / 2);
  return { x, y, w: nw, h: nh };
}
/** After the width or the height of the frame was typed: the other side follows unless the item is «Свободно». p — 'w' or 'h', o — the size before. */
export function picKeepAspect(it, p, o) {
  if (it.free || !(o.w > 0 && o.h > 0) || !(it.w > 0) || !(it.h > 0)) return;
  if (p === 'w') it.h = Math.max(1, Math.round((it.w * o.h) / o.w));
  else if (p === 'h') it.w = Math.max(1, Math.round((it.h * o.w) / o.h));
}

/* ---------- loading a file ---------- */
/** Bytes → base64 text (in chunks, a big file does not overflow the stack). */
export const picB64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
/** Loads an image from a URL (the browser decodes it; a script of an SVG does not run in an image). */
const loadImg = url =>
  new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('Не удалось прочитать изображение'));
    im.src = url;
  });
/**
 * Reads an image file for the store: the type is taken from the content (the name and the declared type are not trusted), the size is limited
 * (8 МБ, 6000 px on a side: a bigger picture is reduced), SVG is drawn as a picture into a PNG (no script runs). Returns
 * { ok, ref, w, h, msg } where msg tells what was changed or why the file was refused.
 */
export async function picFromFile(file) {
  const name = String((file && file.name) || 'изображение').slice(0, 120);
  try {
    if (!file) return { ok: false, msg: 'Нет файла' };
    if (file.size > PIC_LIMITS.file)
      return { ok: false, msg: `Файл «${name}» больше ${PIC_LIMITS.file / 1048576} МБ — уменьшите изображение` };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = picSniff(bytes);
    if (!kind) return { ok: false, msg: `«${name}» — не PNG, JPEG, WebP или SVG` };
    let url,
      rast = false;
    if (kind === 'svg') {
      if (bytes.length > PIC_LIMITS.svg) return { ok: false, msg: `SVG «${name}» слишком большой` };
      url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
      rast = true;
    } else url = URL.createObjectURL(new Blob([bytes], { type: 'image/' + kind }));
    let im;
    try {
      im = await loadImg(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    let w = im.naturalWidth || 0,
      h = im.naturalHeight || 0;
    if (kind === 'svg' && (!w || !h)) {
      w = 1200;
      h = 900;
    }
    if (!w || !h) return { ok: false, msg: `«${name}»: пустое изображение` };
    let msg = '';
    let tw = w,
      th = h;
    if (kind === 'svg') {
      const k = 2400 / Math.max(w, h);
      tw = Math.round(w * k);
      th = Math.round(h * k);
      msg = 'SVG превращён в растровую картинку';
    }
    const big = Math.max(tw, th) / PIC_LIMITS.side;
    if (big > 1) {
      tw = Math.round(tw / big);
      th = Math.round(th / big);
      rast = true;
      msg = `Изображение уменьшено с ${w}×${h} до ${tw}×${th} px`;
    }
    let data;
    if (!rast) data = `data:image/${kind};base64,${picB64(bytes)}`;
    if (rast || data.length > PIC_LIMITS.data) {
      const cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
      const c2 = cv.getContext('2d');
      c2.imageSmoothingQuality = 'high';
      if (kind === 'jpeg') {
        c2.fillStyle = '#fff';
        c2.fillRect(0, 0, tw, th);
      }
      c2.drawImage(im, 0, 0, tw, th);
      data = cv.toDataURL(kind === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92);
      if (data.length > PIC_LIMITS.data) {
        data = cv.toDataURL('image/jpeg', 0.85);
        msg = (msg ? msg + '; ' : '') + 'сохранено как JPEG';
      }
    }
    if (data.length > PIC_LIMITS.data) return { ok: false, msg: `«${name}» слишком тяжёлое после уменьшения` };
    const ref = picAdd(data, { w: tw, h: th, name });
    if (!ref) return { ok: false, msg: `«${name}»: изображение не принято` };
    return { ok: true, ref, w: tw, h: th, msg, name };
  } catch (err) {
    return { ok: false, msg: `«${name}»: ${err && err.message ? err.message : 'ошибка чтения'}` };
  }
}
/** The panels of finishing (tile with an own texture) load a picture file into the store of the project through this hook. */
uiHooks.picFromFile = picFromFile;
/** Files → pictures on the current sheet (one undo step); at — the paper point of the first one (drop), otherwise the free place. Returns the number added. */
export async function picImportFiles(files, at) {
  const sh = shCur();
  if (!sh) {
    log('Сначала откройте лист', true);
    return 0;
  }
  const list = [...files].filter(
    f => f && (/^image\//.test(f.type || '') || /\.(png|jpe?g|webp|svg)$/i.test(f.name || ''))
  );
  if (!list.length) return 0;
  const res = [];
  for (const f of list) res.push(await picFromFile(f));
  const good = res.filter(r => r.ok);
  for (const r of res) if (r.msg) log(r.msg, !r.ok);
  if (!good.length) return 0;
  pushUndo();
  let it = null,
    i = 0;
  for (const r of good) {
    const o = { title: String(r.name || '').replace(/\.[A-Za-z0-9]{2,5}$/, '') };
    if (at) {
      o.x = at.x + i * 8;
      o.y = at.y - 20 - i * 8;
    }
    it = addPicItem(sh, r.ref, o);
    i++;
  }
  if (it) SHT.sel = it.id;
  changed();
  picUi.panel();
  picUi.dirty();
  log(`Добавлено изображений: ${good.length}`);
  return good.length;
}
/** Opens the file chooser (a phone offers the gallery and the camera) and adds the chosen pictures to the current sheet. */
function picPick() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/*';
  inp.multiple = true;
  inp.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0';
  inp.onchange = () => {
    picImportFiles(inp.files || []);
    setTimeout(() => inp.remove(), 0);
  };
  document.body.appendChild(inp);
  inp.click();
}
/** Replaces the picture of an item by a file (the frame stays). */
export function picReplace(it) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/*';
  inp.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0';
  inp.onchange = async () => {
    const r = await picFromFile((inp.files || [])[0]);
    setTimeout(() => inp.remove(), 0);
    if (r.msg) log(r.msg, !r.ok);
    if (!r.ok) return;
    pushUndo();
    it.src = { k: 'pic', ref: r.ref };
    changed();
    picUi.panel();
    picUi.dirty();
  };
  document.body.appendChild(inp);
  inp.click();
}

/* ---------- render of a 3D view ---------- */
/** The sources of a render: [id, name] — the current 3D window, the standard views, the views of the project and the 3D viewports of the current sheet. */
function pic3dSources() {
  const out = [];
  if (V3 && V3.inited) out.push(['cur', 'Текущий 3D-вид (камера окна)']);
  out.push(...picUi.camSources());
  for (const c of camList()) out.push(['c:' + c.e.id, `Камера: ${camName(c.e)}`]);
  const sh = shCur();
  if (sh)
    for (const it of sh.items)
      if (it.t === 'vp' && it.src.k === 'cam')
        out.push(['vp:' + it.id, `Вид на листе: ${it.title || (SH_CAM[it.src.view] || ['3D'])[0]}`]);
  return out;
}
/**
 * The camera of a render as data: { src (the camera viewport source), scale, w, h (the viewport frame in mm: its aspect), layers, style }. kind: 'cur' (the
 * camera of the main 3D window), 'v:<standard view>', 'e:<section or view>', 'vp:<id of a 3D viewport of the sheet>'. null when the source is not there.
 */
function pic3dCam(kind, style) {
  let it = null;
  const sh = shCur();
  // a camera of the project: the data of the camera as they are now (the frame has the format of the camera)
  if (kind.startsWith('c:')) return camSheetCfg(+kind.slice(2), style);
  if (kind === 'cur') {
    if (!(V3 && V3.inited && V3.cam && V3.ctl)) return null;
    const p = V3.cam.position,
      t = V3.ctl.target;
    const d = [t.x - p.x, t.y - p.y, t.z - p.z];
    const dist = Math.hypot(...d) || 1;
    return {
      kind,
      src: {
        k: 'cam',
        view: 'iso',
        dir: d.map(v => v / dist),
        tgt: [t.x, t.y, t.z],
        from: null,
        ids: null,
        style: 'color',
        persp: true,
        fov: V3.cam.fov || 45,
        dist,
        fit: false,
        allLv: true,
        cutZ: 0
      },
      scale: 0,
      w: 160,
      h: 110,
      layers: null,
      style: style || 'color'
    };
  }
  if (kind.startsWith('vp:')) {
    const v = sh && sh.items.find(i => i.id === +kind.slice(3));
    if (!v || v.t !== 'vp' || v.src.k !== 'cam') return null;
    it = JSON.parse(JSON.stringify(v));
    return {
      kind,
      src: it.src,
      scale: it.scale || 0,
      w: it.w,
      h: it.h,
      layers: it.layers || null,
      style: style || it.src.style || 'color'
    };
  }
  it = kind.startsWith('e:') ? picUi.camItem({ from: +kind.slice(2) }) : picUi.camItem({ view: kind.slice(2) });
  if (!it) return null;
  return {
    kind,
    src: it.src,
    scale: it.scale || 0,
    w: it.w,
    h: it.h,
    layers: it.layers || null,
    style: style || 'color'
  };
}
/** Limits of a render by the device: the long side and the area of the frame (px) and the side of a tile (px). A phone keeps the old low limits. `dpi` — the resolution of the print (150 / 200 / 300). */
export const PIC_RENDER = {
  dpi: 300,
  dpis: [150, 200, 300],
  desk: { long: 5000, area: 18e6, tile: 1536 },
  phone: { long: 2400, area: 4e6, tile: 1024 }
};
/** The dpi of a render: `v` when it is one of PIC_RENDER.dpis, else the default 300. */
export function picDpi(v) {
  return PIC_RENDER.dpis.includes(+v) ? +v : 300;
}
/** True on a phone / a small touch screen: the render keeps the low limits there. */
function picPhone() {
  try {
    return (
      typeof matchMedia === 'function' &&
      matchMedia('(pointer: coarse)').matches &&
      Math.min(innerWidth, innerHeight) <= 520
    );
  } catch (_) {
    return false;
  }
}
let gpuMax = 0;
/** The biggest side of a texture / a canvas of the video card (`MAX_TEXTURE_SIZE`, probed once; 0 when unknown). */
export function picGpuMax() {
  if (gpuMax) return gpuMax;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    gpuMax = (gl && gl.getParameter(gl.MAX_TEXTURE_SIZE)) | 0;
    const x = gl && gl.getExtension('WEBGL_lose_context');
    if (x) x.loseContext();
  } catch (_) {
    gpuMax = 0;
  }
  return gpuMax;
}
/**
 * The size of the render of a frame of w × h mm whose long side is `longMm` of the paper at `dpi` (150 / 200 / 300, default 300), within the limits of the device
 * (`phone`; `gpu` — the biggest side of a texture of the video card, 0 = unknown): the long side ≤ 5000 px (and ≤ gpu) and the area ≤ 18 million px
 * (A3 landscape at 300 dpi is 4961 × 3508 px), on a phone ≤ 2400 px and ≤ 4 million px; a tile is not bigger than gpu.
 * Returns { k (px per mm), wpx, hpx, tile (side of a tile, px), capped (true when a limit cut the dpi), dpi }.
 */
export function picRenderPx(w, h, longMm, phone, dpi, gpu) {
  const L = phone ? PIC_RENDER.phone : PIC_RENDER.desk;
  const lon = Math.max(w, h),
    d = picDpi(dpi);
  const want = (((longMm || lon) / 25.4) * d) / lon;
  const g = gpu > 0 ? gpu : Infinity;
  const k = Math.min(want, Math.min(L.long, g) / lon, Math.sqrt(L.area / (w * h)));
  return {
    k,
    wpx: Math.max(16, Math.round(w * k)),
    hpx: Math.max(16, Math.round(h * k)),
    tile: Math.min(L.tile, g),
    capped: k < want * 0.999,
    dpi: d
  };
}
/**
 * The tiles of a frame of wpx × hpx px: rows × columns of rectangles { x, y, w, h } that cover the frame exactly (the sum of the areas is wpx · hpx, no gap,
 * no overlap). The origin of every tile is even, so that the sampling grid of the renderer is the same for all (no seam). One tile when the frame
 * fits in `tile` × `tile`.
 */
export function picTiles(wpx, hpx, tile) {
  const nx = Math.max(1, Math.ceil(wpx / tile)),
    ny = Math.max(1, Math.ceil(hpx / tile));
  const tw = nx === 1 ? wpx : Math.ceil(wpx / nx / 2) * 2,
    th = ny === 1 ? hpx : Math.ceil(hpx / ny / 2) * 2;
  const out = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i * tw,
        y = j * th;
      if (x < wpx && y < hpx) out.push({ x, y, w: Math.min(tw, wpx - x), h: Math.min(th, hpx - y) });
    }
  return out;
}
/** The margin (px, even) that a tile is painted beyond its rectangle: the smoothing of the anti-aliasing reads it, and only the inside goes to the picture. */
const TILE_MARGIN = 4;
/** Rounds up to an even number (the sampling grid of a tile). */
const even = v => Math.ceil(v / 2) * 2;
let picBusy = false;
/** The dpi chosen in the panel for new renders (150 / 200 / 300); an item remembers its own in `it.dpi`. */
export const picDpiPref = { v: 300 };
/**
 * Renders the camera cfg to a picture: the frame has the aspect of the viewport, the long side is `longMm` of the paper at 300 dpi (limits —
 * `picRenderPx`: ≤ 5000 px and 18 million px, on a phone ≤ 2400 px and 4 million px). A big frame is painted by tiles (several shots of the same camera with
 * the shifted part of the view, `soft3dPaint` option `tile`) and joined on a canvas. `opt.progress(done, total)` is called after every tile, `opt.stop()` returning true
 * cancels. Returns { image (JPEG data URL), w, h, cfg } with the camera as fitted (so that a later update repeats it) or null (error or cancelled).
 */
async function pic3dRender(cfg, longMm, opt = {}) {
  const it = {
    id: -1,
    t: 'vp',
    x: 0,
    y: 0,
    w: cfg.w,
    h: cfg.h,
    scale: cfg.scale || 0,
    title: '',
    src: JSON.parse(JSON.stringify(cfg.src)),
    layers: cfg.layers || null,
    dims3: []
  };
  it.src.style = cfg.style || it.src.style || 'color';
  const phone = opt.phone != null ? opt.phone : picPhone();
  const px = picRenderPx(it.w, it.h, longMm, phone, opt.dpi != null ? opt.dpi : cfg.dpi, picGpuMax());
  const { k, wpx, hpx, tile } = px;
  if (px.capped)
    log(
      phone
        ? `Телефон: рендер ограничен ${wpx}×${hpx} px (на компьютере — до ${px.dpi} dpi)`
        : `Рендер ограничен возможностями видеокарты и памяти: ${wpx}×${hpx} px`,
      true
    );
  const cv = document.createElement('canvas');
  cv.width = wpx;
  cv.height = hpx;
  const c2 = cv.getContext('2d');
  c2.fillStyle = '#fff';
  c2.fillRect(0, 0, wpx, hpx);
  try {
    const G = camGeo(it);
    const cam = camFor(it, G);
    const base = { k, w: it.w, h: it.h, clip: camClip(it), fill: camFill(it), style: it.src.style };
    const tiles = wpx <= tile && hpx <= tile ? null : picTiles(wpx, hpx, tile);
    if (!tiles) soft3dPaint(c2, G, cam, base);
    else {
      let n = 0;
      for (const t of tiles) {
        if (opt.progress) opt.progress(n, tiles.length);
        // let the page breathe (the progress window, the Cancel button)
        await new Promise(r => setTimeout(r, 0));
        if (opt.stop && opt.stop()) return null;
        const m = TILE_MARGIN,
          tw = even(t.w + 2 * m),
          th = even(t.h + 2 * m);
        const tc = document.createElement('canvas');
        tc.width = tw;
        tc.height = th;
        const tx = tc.getContext('2d');
        tx.fillStyle = '#fff';
        tx.fillRect(0, 0, tw, th);
        soft3dPaint(tx, G, cam, { ...base, tile: { x: t.x - m, y: t.y - m, w: tw, h: th } });
        c2.drawImage(tc, m, m, t.w, t.h, t.x, t.y, t.w, t.h);
        tc.width = tc.height = 0;
        n++;
      }
      if (opt.progress) opt.progress(n, tiles.length);
    }
  } catch (err) {
    console.error('render 3D', err);
    return null;
  }
  if (opt.stop && opt.stop()) return null;
  let image = '';
  for (const q of [0.92, 0.85, 0.75, 0.6]) {
    image = cv.toDataURL('image/jpeg', q);
    if (image.length <= PIC_LIMITS.data * 0.95) break;
  }
  cv.width = cv.height = 0;
  return {
    image,
    w: wpx,
    h: hpx,
    dpi: px.dpi,
    cfg: { ...cfg, src: it.src, scale: it.scale, style: it.src.style, dpi: px.dpi }
  };
}
/**
 * The render with the user interface: a small window «Рендер 3 / 8…» with the progress and the button «Отмена» (shown when the work is not instant), one render at a
 * time. Returns the result of `pic3dRender` or null (an error, a cancel — the message is in the log).
 */
async function pic3dRenderUi(cfg, longMm, dpi) {
  if (picBusy) {
    log('Рендер уже идёт', true);
    return null;
  }
  picBusy = true;
  let stop = false;
  const job = progressStart('Рендер 3D', { cancel: () => (stop = true), delay: 400 });
  const set = (d, t) => job.step(t ? d / t : null, `Часть ${Math.min(d + 1, t)} из ${t}`);
  try {
    const r = await pic3dRender(cfg, longMm, { progress: set, stop: () => stop, dpi });
    if (!r && stop) log('Рендер отменён');
    return r;
  } finally {
    job.done();
    picBusy = false;
  }
}
/** «+ Рендер 3D»: snaps the 3D view `kind` (see pic3dCam) onto the current sheet as a picture. Returns the item or null. */
export async function pic3dAdd(kind, style) {
  const sh = shCur();
  if (!sh) {
    log('Сначала откройте лист', true);
    return null;
  }
  const cfg = pic3dCam(kind || 'v:iso', style);
  if (!cfg) {
    log('Нет такого 3D-вида: откройте 3D-окно или выберите другой вид', true);
    return null;
  }
  const box = picBox(shInner(sh), cfg.w / cfg.h);
  const r = await pic3dRenderUi(cfg, box.w, picDpiPref.v);
  if (!r) return null;
  const ref = picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
  if (!ref) {
    log('Не удалось снять рендер', true);
    return null;
  }
  pushUndo();
  const it = addPicItem(sh, ref, { w: box.w, h: box.h, cam: r.cfg, title: '3D-вид' });
  it.dpi = r.dpi;
  SHT.sel = it.id;
  changed();
  picUi.panel();
  picUi.dirty();
  log('Рендер 3D добавлен на лист');
  return it;
}
/** «Обновить рендер»: draws the picture again with the camera kept in the item, by the current model, at the resolution of the frame. */
export async function pic3dUpdate(it) {
  let cam = it && it.src && it.src.cam;
  if (!cam) return false;
  // a render from a camera of the project is made again from the camera as it is now (moved, another focal length); a deleted camera keeps the saved one
  if (cam.kind && cam.kind.startsWith('c:')) {
    const now = camSheetCfg(+cam.kind.slice(2), cam.style);
    if (now) cam = now;
    else log('Камеры уже нет в проекте: снимок по сохранённым данным', true);
  }
  const r = await pic3dRenderUi(cam, Math.max(it.w, it.h), it.dpi || cam.dpi || picDpiPref.v);
  if (!r) return false;
  const ref = picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
  if (!ref) {
    log('Не удалось обновить рендер', true);
    return false;
  }
  pushUndo();
  it.src = { k: 'pic', ref, cam: r.cfg };
  it.dpi = r.dpi;
  changed();
  picUi.panel();
  picUi.dirty();
  log('Рендер обновлён');
  return true;
}

/* ---------- the panel ---------- */
const FIT = [
  ['fit', 'Вписать'],
  ['fill', 'Заполнить'],
  ['crop', 'Обрезать']
];
/** HTML of the properties of a picture item (the common rows — title, place, size, frame, lock — are made by sheet-ui). */
export function picPanelHTML(it) {
  const d = picGet(it.src && it.src.ref);
  const L = d ? picLayout(it, d.w, d.h) : null;
  let h = `<label class="fl">Подпись<input type="text" data-ip="caption" data-ipt="t" value="${esc(it.caption || '')}"></label>`;
  h += `<label class="fl fx"><input type="checkbox" data-ip="free" data-ipt="b" ${it.free ? 'checked' : ''}> свободно (размер без сохранения пропорций)</label>`;
  h += `<div class="sech" style="margin-top:6px">Кадр</div><div class="btnrow">${FIT.map(([k, n]) => `<button class="btn ${(L ? L.mode : 'fit') === k ? 'pri' : ''}" data-pic="fit:${esc(k)}">${esc(n)}</button>`).join('')}</div>`;
  if (L && L.mode !== 'fit') {
    if (L.mode === 'crop')
      h += `<label class="fl">Масштаб картинки ×${fmtNum(+it.cz || 1, 2)}<input type="range" min="1" max="8" step="0.05" value="${+it.cz || 1}" data-ip="cz" data-ipt="n"></label>`;
    h += `<label class="fl">Сдвиг по горизонтали<input type="range" min="0" max="1" step="0.01" value="${L.u.toFixed(3)}" data-ip="cu" data-ipt="n"></label>`;
    h += `<label class="fl">Сдвиг по вертикали<input type="range" min="0" max="1" step="0.01" value="${L.v.toFixed(3)}" data-ip="cv" data-ipt="n"></label>`;
    h += `<p class="hint">Alt + перетаскивание по картинке на листе — сдвинуть в кадре.</p>`;
  }
  h += `<div class="btnrow"><button class="btn" data-pic="rot:-90" title="Повернуть на 90° против часовой">⟲ 90°</button><button class="btn" data-pic="rot:90" title="Повернуть на 90° по часовой">⟳ 90°</button><span class="hint">поворот ${picLayout(it, 1, 1).rot * 90}°</span></div>`;
  h += `<div class="btnrow"><button class="btn" data-pic="replace">Заменить файл…</button>`;
  if (it.src && it.src.cam)
    h += `<button class="btn pri" data-pic="update" title="Снять заново с той же камерой по текущей модели">Обновить рендер</button>`;
  else if (V3 && V3.inited)
    h += `<button class="btn" data-pic="shot" title="Заменить картинку снимком 3D-вида">Снять рендер из 3D</button>`;
  h += `</div>`;
  if (it.src && it.src.cam)
    h += `<div class="btnrow"><span class="hint">Разрешение рендера</span>${PIC_RENDER.dpis.map(v => `<button class="btn ${picDpi(it.dpi || it.src.cam.dpi) === v ? 'pri' : ''}" data-pic="dpi:${esc(v)}" title="Печать ${esc(v)} dpi; применится при «Обновить рендер»">${esc(v)} dpi</button>`).join('')}</div>`;
  if (d)
    h += `<p class="hint">Файл ${d.n ? esc(d.n) + ', ' : ''}${fmt(d.w)}×${fmt(d.h)} px, ${esc(picSizeText(Math.round((d.image.length * 3) / 4)))}; на ${esc(picDpi(it.dpi || (it.src && it.src.cam && it.src.cam.dpi)))} dpi при таком размере кадра — ${Math.round((Math.max(it.w, it.h) / 25.4) * picDpi(it.dpi || (it.src && it.src.cam && it.src.cam.dpi)))} px по длинной стороне.</p>`;
  return h;
}
/** The pictures of the panel of the sheet: «Изображение» block (buttons, the source of a render, the store). */
export function picSheetHTML() {
  const st = picStats();
  const src = pic3dSources();
  let h = `<div class="shadd"><button class="btn pri" data-sa="picAdd" title="PNG, JPEG, WebP, SVG до 8 МБ; можно перетащить файл на лист или вставить из буфера (Ctrl+V)">+ Изображение…</button>`;
  h += `<select id="shPic3" aria-label="Источник рендера">${src.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select><button class="btn" data-sa="pic3d" title="Снимок 3D-вида картинкой (в разрешении кадра при выбранных dpi)">+ Рендер 3D</button>${PIC_RENDER.dpis.map(v => `<button class="btn ${picDpiPref.v === v ? 'pri' : ''}" data-sa="picDpi${esc(v)}" title="Разрешение новых рендеров для печати">${esc(v)} dpi</button>`).join('')}</div>`;
  if (st.n)
    h += `<p class="hint">Картинки проекта: ${fmt(st.n)}, ${esc(picSizeText(st.bytes))}${st.unused ? `; не используются: ${fmt(st.unused)} (${esc(picSizeText(st.unusedBytes))}) <button class="btn" data-sa="picPurge">Очистить неиспользуемые</button>` : ''}</p>`;
  return h;
}
/** Binds the buttons of picPanelHTML; after() redraws the item and the panel. */
export function picPanelBind(el, it, after) {
  el.querySelectorAll('[data-pic]').forEach(b => {
    b.onclick = () => {
      const [a, v] = b.dataset.pic.split(':');
      if (a === 'replace') return picReplace(it);
      if (a === 'update') return pic3dUpdate(it);
      if (a === 'dpi') {
        pushUndo();
        it.dpi = picDpi(v);
        return after();
      }
      if (a === 'shot') {
        const cfg = pic3dCam('cur');
        if (!cfg) return log('Откройте 3D-окно: снимать нечего', true);
        return pic3dRenderUi(cfg, Math.max(it.w, it.h), picDpiPref.v).then(r => {
          const ref = r && picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
          if (!ref) return r && log('Не удалось снять рендер', true);
          pushUndo();
          it.src = { k: 'pic', ref, cam: r.cfg };
          it.dpi = r.dpi;
          after();
        });
      }
      pushUndo();
      if (a === 'fit') {
        it.fit = v;
        if (v === 'crop' && !it.cz) it.cz = 1.5;
        if (v === 'fit') {
          delete it.cu;
          delete it.cv;
        }
      }
      if (a === 'rot') {
        const q = (((picLayout(it, 1, 1).rot + (+v === 90 ? 1 : 3)) % 4) + 4) % 4;
        it.rot = q * 90;
        // the frame turns with the picture unless it is free
        if (!it.free) {
          const cx = it.x + it.w / 2,
            cy = it.y + it.h / 2;
          [it.w, it.h] = [it.h, it.w];
          it.x = Math.round(cx - it.w / 2);
          it.y = Math.round(cy - it.h / 2);
        }
      }
      after();
    };
  });
}
/** The panel button «Очистить неиспользуемые» / «+ Рендер 3D» / «+ Изображение…»: returns true when the action `a` of the sheet panel was handled here. */
export function picSheetAction(a, el) {
  if (a === 'picAdd') {
    picPick();
    return true;
  }
  if (a === 'pic3d') {
    const s = el && el.querySelector('#shPic3');
    pic3dAdd(s ? s.value : 'v:iso');
    return true;
  }
  const dm = /^picDpi(\d+)$/.exec(a || '');
  if (dm) {
    picDpiPref.v = picDpi(dm[1]);
    picUi.panel();
    return true;
  }
  if (a === 'picPurge') {
    // the clean-up is not an undo step: the undo steps do not carry the store, an item never loses its picture
    const n = picPurge();
    changed();
    picUi.panel();
    log(n ? `Удалено неиспользуемых изображений: ${n}` : 'Неиспользуемых изображений нет');
    return true;
  }
  return false;
}

/* ---------- paste and drop ---------- */
/** The image files of a clipboard or a drag (items first, then files). */
const imgFiles = dt => {
  if (!dt) return [];
  const out = [];
  if (dt.items && dt.items.length) {
    for (const i of dt.items) if (i.kind === 'file' && /^image\//.test(i.type)) out.push(i.getAsFile());
  }
  if (!out.length && dt.files)
    for (const f of dt.files) if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|svg)$/i.test(f.name)) out.push(f);
  return out.filter(Boolean);
};
/** The browser event `paste` with an image (Ctrl+V on the sheet): the picture goes to the current sheet. Returns true when it was taken. */
export function picOnPaste(ev) {
  if (!SHT.on || !shCur()) return false;
  const t = ev.target;
  if (t && (/^(input|textarea|select)$/i.test(t.tagName || '') || t.isContentEditable)) return false;
  const fs = imgFiles(ev.clipboardData);
  if (!fs.length) return false;
  ev.preventDefault();
  picImportFiles(fs);
  return true;
}
/** The events `dragover` / `drop` of a file over the sheet: the picture is put where it was dropped. Returns true when handled. */
export function picOnDrop(ev) {
  if (!SHT.on || !shCur()) return false;
  const dt = ev.dataTransfer;
  if (!dt || !(dt.types && [...dt.types].includes('Files'))) return false;
  ev.preventDefault();
  if (ev.type === 'dragover') {
    dt.dropEffect = 'copy';
    return true;
  }
  const fs = imgFiles(dt);
  if (fs.length) picImportFiles(fs, picUi.at(ev.clientX, ev.clientY));
  return true;
}
try {
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('paste', ev => picOnPaste(ev));
    document.addEventListener('dragover', ev => picOnDrop(ev));
    document.addEventListener('drop', ev => picOnDrop(ev));
  }
} catch (e) {
  /* no DOM (tests) */
}
