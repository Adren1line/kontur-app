/**
 * blocks/views/sheet-pic
 *
 * The item «Изображение» of a sheet (`t: 'pic'`, not the drawing `img` of the program): a loaded picture or a render of the 3D view in a frame with
 * a title and a caption. Sources: a file (PNG / JPEG / WebP by the content, SVG is rasterized through <img> so that no script runs), drag and drop of a
 * file onto the sheet, paste from the clipboard (event `paste`), a render of a 3D view (`pic3dAdd`, camera kept in `src.cam`, «Обновить рендер»).
 * The data of the pictures live in the store of the project (pic-store.js); the item keeps the reference and the frame (fit, zoom, centre, turn).
 */
import { fmt } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { esc, log } from '../uikit/index.js';
import { V3 } from '../view3d/index.js';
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
const picB64 = bytes => {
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
/**
 * Renders the camera cfg to a picture: the frame has the aspect of the viewport, the long side is `longMm` of the paper at 300 dpi (≤ 2400 px and
 * ≤ 4 million px). Returns { image (JPEG data URL), w, h, cfg } with the camera as fitted (so that a later update repeats it) or null.
 */
function pic3dRender(cfg, longMm) {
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
  const lon = Math.max(it.w, it.h);
  let k = (((longMm || lon) / 25.4) * 300) / lon;
  k = Math.min(k, 2400 / lon, Math.sqrt(4e6 / (it.w * it.h)));
  const wpx = Math.max(16, Math.round(it.w * k)),
    hpx = Math.max(16, Math.round(it.h * k));
  const cv = document.createElement('canvas');
  cv.width = wpx;
  cv.height = hpx;
  const c2 = cv.getContext('2d');
  c2.fillStyle = '#fff';
  c2.fillRect(0, 0, wpx, hpx);
  try {
    const G = camGeo(it);
    const cam = camFor(it, G);
    soft3dPaint(c2, G, cam, { k, w: it.w, h: it.h, clip: camClip(it), fill: camFill(it), style: it.src.style });
  } catch (err) {
    console.error('render 3D', err);
    return null;
  }
  const image = cv.toDataURL('image/jpeg', 0.92);
  return { image, w: wpx, h: hpx, cfg: { ...cfg, src: it.src, scale: it.scale, style: it.src.style } };
}
/** «+ Рендер 3D»: snaps the 3D view `kind` (see pic3dCam) onto the current sheet as a picture. Returns the item or null. */
export function pic3dAdd(kind, style) {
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
  const r = pic3dRender(cfg, box.w);
  const ref = r && picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
  if (!ref) {
    log('Не удалось снять рендер', true);
    return null;
  }
  pushUndo();
  const it = addPicItem(sh, ref, { w: box.w, h: box.h, cam: r.cfg, title: '3D-вид' });
  SHT.sel = it.id;
  changed();
  picUi.panel();
  picUi.dirty();
  log('Рендер 3D добавлен на лист');
  return it;
}
/** «Обновить рендер»: draws the picture again with the camera kept in the item, by the current model, at the resolution of the frame. */
export function pic3dUpdate(it) {
  const cam = it && it.src && it.src.cam;
  if (!cam) return false;
  const r = pic3dRender(cam, Math.max(it.w, it.h));
  const ref = r && picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
  if (!ref) {
    log('Не удалось обновить рендер', true);
    return false;
  }
  pushUndo();
  it.src = { k: 'pic', ref, cam: r.cfg };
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
      h += `<label class="fl">Масштаб картинки ×${(+it.cz || 1).toFixed(2)}<input type="range" min="1" max="8" step="0.05" value="${+it.cz || 1}" data-ip="cz" data-ipt="n"></label>`;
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
  if (d)
    h += `<p class="hint">Файл ${d.n ? esc(d.n) + ', ' : ''}${fmt(d.w)}×${fmt(d.h)} px, ${esc(picSizeText(Math.round((d.image.length * 3) / 4)))}; на 300 dpi при таком размере кадра — ${Math.round((Math.max(it.w, it.h) / 25.4) * 300)} px по длинной стороне.</p>`;
  return h;
}
/** The pictures of the panel of the sheet: «Изображение» block (buttons, the source of a render, the store). */
export function picSheetHTML() {
  const st = picStats();
  const src = pic3dSources();
  let h = `<div class="shadd"><button class="btn pri" data-sa="picAdd" title="PNG, JPEG, WebP, SVG до 8 МБ; можно перетащить файл на лист или вставить из буфера (Ctrl+V)">+ Изображение…</button>`;
  h += `<select id="shPic3" aria-label="Источник рендера">${src.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select><button class="btn" data-sa="pic3d" title="Снимок 3D-вида картинкой (в разрешении кадра при 300 dpi)">+ Рендер 3D</button></div>`;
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
      if (a === 'shot') {
        const cfg = pic3dCam('cur');
        const r = cfg && pic3dRender(cfg, Math.max(it.w, it.h));
        const ref = r && picAdd(r.image, { w: r.w, h: r.h, name: '3D' });
        if (!ref) return log('Откройте 3D-окно: снимать нечего', true);
        pushUndo();
        it.src = { k: 'pic', ref, cam: r.cfg };
        return after();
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
