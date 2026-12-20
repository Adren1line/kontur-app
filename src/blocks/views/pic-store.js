/**
 * blocks/views/pic-store
 *
 * Pictures of the project for the sheets (item `t: 'pic'`): the one store of the document `S.x.pics` and the geometry of a picture in its frame.
 * The store keeps every picture once: key — a hash of the content (`picHash`), value — { image (data:image/png|jpeg|webp;base64), w, h, n (name) };
 * an item of a sheet holds only the reference `src.ref` and its frame (fit mode, zoom, centre, turn). A picture that no item uses is dropped on
 * saving (`picPruneDoc`) or by «Очистить неиспользуемые» (`picPurge`). Only raster data URLs go into the document (core/doc-sanitize: safeImg).
 * Beside it the store of the binary files `S.x.files` (a PDF of the help, `fileAdd` / `fileGet`; the same hash, the same pruning; core/doc-sanitize: safePdf).
 * The pictures and files of the help items (`S.x.help`, blocks/views/help-store) count as used; the help of an element that is gone is dropped on saving.
 */
import { safeImg } from '../../core/doc-sanitize.js';
import { S, uiHooks } from '../../core/document.js';
import { fmtNum } from '../../core/geom.js';
import { dirty } from '../view2d/index.js';
import { proj } from './sheet-model.js';

/** Limits of the pictures: file size, side in px, the stored data URL (the document limit of an image is 12 000 000 characters). */
export const PIC_LIMITS = { file: 8 * 1024 * 1024, side: 6000, data: 11500000, svg: 2 * 1024 * 1024 };
/** Limit of a PDF of the help (bytes of the file; the stored data URL is a third bigger and stays under the document limit of 12 000 000 characters). */
export const FILE_LIMIT = 8 * 1024 * 1024;
const REF_RE = /^[A-Za-z0-9_-]{4,48}$/;

/** True for a plain reference of the store (what a sheet item may hold in `src.ref`). */
const picRefOk = r => typeof r === 'string' && REF_RE.test(r);
/** The store of the pictures of the project: { ref: { image, w, h, n } }; created on demand. */
function picsOf() {
  const x = S.x;
  if (!x.pics || typeof x.pics !== 'object' || Array.isArray(x.pics)) x.pics = {};
  return x.pics;
}
/** The record of a picture by its reference or null. */
export function picGet(ref) {
  const p = S.x && S.x.pics;
  return p && picRefOk(ref) && Object.prototype.hasOwnProperty.call(p, ref) ? p[ref] : null;
}
/** The 3D view reads own pictures of tiles through this hook (view3d does not import views). */
uiHooks.picGet = picGet;
/** The content hash of a string (53 bit, 'cyrb53') with its length: the key of a picture in the store. */
function picHash(s) {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 'p' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + '-' + s.length.toString(36);
}
/** The type of an image by its first bytes ('png' | 'jpeg' | 'webp' | 'svg' | null); the file name and the declared type are not trusted. */
export function picSniff(b) {
  if (!b || b.length < 4) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (
    b.length > 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  )
    return 'webp';
  // SVG is text: after an optional BOM and blanks '<svg', '<?xml' or '<!--' / '<!DOCTYPE svg'
  let head = '';
  for (let i = 0; i < Math.min(b.length, 600); i++) head += String.fromCharCode(b[i]);
  head = head.replace(/^ï»¿/, '').replace(/^\s+/, '');
  if (/^(<\?xml|<!--|<!doctype svg|<svg)/i.test(head) && /<svg[\s>]/i.test(head + '<svg ')) return 'svg';
  return null;
}
/** Adds a picture (data URL png / jpeg / webp) to the store: the same content is stored once. Returns the reference or null (not a safe image). */
export function picAdd(image, o = {}) {
  const img = safeImg(image);
  if (!img || img.length > PIC_LIMITS.data) return null;
  const st = picsOf();
  let ref = picHash(img),
    n = 2;
  while (st[ref] && st[ref].image !== img) ref = picHash(img) + '_' + n++;
  if (!st[ref]) {
    const w = Math.round(+o.w),
      h = Math.round(+o.h);
    st[ref] = { image: img, w: w > 0 ? w : 1, h: h > 0 ? h : 1, n: String(o.name || '').slice(0, 120) };
  }
  return ref;
}
/** The store of the binary files of the project (PDF of the help): { ref: { pdf (data:application/pdf;base64), n (name), size (bytes) } }; created on demand. */
function filesOf() {
  const x = S.x;
  if (!x.files || typeof x.files !== 'object' || Array.isArray(x.files)) x.files = {};
  return x.files;
}
/** The record of a file of the store or null. */
export function fileGet(ref) {
  const p = S.x && S.x.files;
  return p && picRefOk(ref) && Object.prototype.hasOwnProperty.call(p, ref) ? p[ref] : null;
}
/**
 * Adds a PDF (data URL application/pdf) to the store of the files: the same content is stored once (the key is the hash of the content, as for the pictures).
 * Returns the reference or null (not a PDF data URL, or over the limit).
 */
export function fileAdd(pdf, o = {}) {
  if (typeof pdf !== 'string' || pdf.length > PIC_LIMITS.data || !PDF_RE.test(pdf)) return null;
  const st = filesOf();
  let ref = picHash(pdf),
    n = 2;
  while (st[ref] && st[ref].pdf !== pdf) ref = picHash(pdf) + '_' + n++;
  if (!st[ref])
    st[ref] = {
      pdf,
      n: String(o.name || '').slice(0, 120),
      size: Math.max(0, Math.round(+o.size || Math.round(((pdf.length - 28) * 3) / 4)))
    };
  return ref;
}
/** A PDF as the store keeps it (the same rule as core/doc-sanitize: safePdf). */
const PDF_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]*$/;
/** The references of the pictures and files that the items of the help use: { pics: Set, files: Set }. */
function helpRefs(x = S.x) {
  const out = { pics: new Set(), files: new Set() };
  for (const it of (x && x.help && x.help.items) || []) {
    if (it.pic) out.pics.add(it.pic);
    if (it.file) out.files.add(it.file);
  }
  return out;
}
/** The references that the sheets use (all sheets, all items with `src.ref`) and the help. */
function picRefs(x = S.x, ents = S.ents) {
  const out = new Set(helpRefs(x).pics);
  const P_ = x && x.proj;
  if (P_ && Array.isArray(P_.sheets))
    for (const sh of P_.sheets)
      for (const it of sh.items || []) if (it && it.t === 'pic' && it.src && it.src.ref) out.add(it.src.ref);
  // own pictures of tile faces (tile zones of walls: zone.tile.pics, coverings of floors: cover.pics) are used too
  for (const e of ents || []) {
    for (const z of e.zones || []) for (const r of (z.tile && z.tile.pics) || []) out.add(r);
    for (const r of (e.cover && e.cover.pics) || []) out.add(r);
  }
  return out;
}
/** Pictures of the store that no item uses: [ref]. */
function picUnused(x = S.x, ents = S.ents) {
  const used = picRefs(x, ents);
  return Object.keys((x && x.pics) || {}).filter(r => !used.has(r));
}
/** Removes the unused pictures from the document x (a copy for a file, or the live document); returns the number removed. */
function picPruneDoc(x, ents) {
  if (!x) return 0;
  let n = 0;
  // the help of the elements that are gone (any level) goes with them; the pictures and files nobody shows go after it
  if (x.help && Array.isArray(x.help.items)) {
    const ids = new Set((ents || []).map(e => e.id));
    for (const l of Object.values((x.lv && x.lv.ents) || {})) for (const e of l || []) ids.add(e.id);
    const keep = x.help.items.filter(it => it.ent == null || ids.has(it.ent));
    n += x.help.items.length - keep.length;
    if (keep.length) x.help.items = keep;
    else delete x.help;
  }
  if (x.files) {
    const used = helpRefs(x).files;
    for (const r of Object.keys(x.files))
      if (!used.has(r)) {
        delete x.files[r];
        n++;
      }
    if (!Object.keys(x.files).length) delete x.files;
  }
  if (x.pics) {
    const gone = picUnused(x, ents);
    for (const r of gone) delete x.pics[r];
    if (!Object.keys(x.pics).length) delete x.pics;
    n += gone.length;
  }
  return n;
}
/** The save of a project (io/save-contents) drops the unused pictures from its copy of the document through this hook. */
uiHooks.docPrune = picPruneDoc;
/** «Очистить неиспользуемые»: drops the unused pictures from the live project (not an undo step by itself: the caller pushes it). Returns the number. */
export function picPurge() {
  return picPruneDoc(S.x, S.ents);
}
/** Size of the store in bytes of the data (about 3/4 of the base64 text): { n, bytes, unused, unusedBytes }. */
export function picStats() {
  const st = (S.x && S.x.pics) || {};
  const un = new Set(picUnused());
  let bytes = 0,
    ub = 0;
  for (const f of Object.values((S.x && S.x.files) || {})) bytes += f.size || 0;
  for (const [r, p] of Object.entries(st)) {
    const b = Math.round((p.image.length * 3) / 4);
    bytes += b;
    if (un.has(r)) ub += b;
  }
  return {
    n: Object.keys(st).length + Object.keys((S.x && S.x.files) || {}).length,
    bytes,
    unused: un.size,
    unusedBytes: ub
  };
}

/* ---------- loaded images (runtime, not saved) ---------- */
const IMGS = new Map();
/** The loaded image of a picture of the store, or null while it loads (the sheet is redrawn when it arrives). */
function picImage(ref) {
  const d = picGet(ref);
  if (!d) return null;
  let c = IMGS.get(ref);
  if (c && c.src !== d.image) c = null;
  if (!c) {
    if (typeof Image === 'undefined') return null;
    const im = new Image();
    c = { src: d.image, img: im, ok: false, err: false, wait: null };
    c.wait = new Promise(res => {
      im.onload = () => {
        c.ok = true;
        res(true);
        dirty();
      };
      im.onerror = () => {
        c.err = true;
        res(false);
      };
    });
    im.src = d.image;
    IMGS.set(ref, c);
  }
  return c.ok ? c.img : null;
}
/** Resolves when the pictures of all the sheets are loaded (or after 6 s): the export draws the sheets only after it. */
export function picReady() {
  const w = [];
  for (const r of picRefs()) {
    picImage(r);
    const c = IMGS.get(r);
    if (c && !c.ok && !c.err) w.push(c.wait);
  }
  if (!w.length) return Promise.resolve();
  return Promise.race([Promise.all(w), new Promise(res => setTimeout(res, 6000))]);
}

/* ---------- the picture in its frame ---------- */
/** v limited to [a, b]. */
const pClamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The turn of a picture item as a number of quarter turns (0..3). */
const picRot = it => ((Math.round((+(it && it.rot) || 0) / 90) % 4) + 4) % 4;
/**
 * Where a picture of iw × ih px sits in the frame of the item (mm): the displayed size rw × rh (px, after the turn), s — mm per px, the mode ('fit' |
 * 'fill' | 'crop'), (u, v) — the point of the displayed picture (fractions, y down) that lies at the centre of the frame. 'fit' shows the whole
 * picture; 'fill' covers the frame; 'crop' covers it with the zoom `cz` (1..8); u, v keep the picture over the whole frame.
 */
export function picLayout(it, iw, ih) {
  const rot = picRot(it);
  const rw = rot % 2 ? ih : iw,
    rh = rot % 2 ? iw : ih;
  const mode = it.fit === 'fill' || it.fit === 'crop' ? it.fit : 'fit';
  const kf = Math.min(it.w / rw, it.h / rh),
    kc = Math.max(it.w / rw, it.h / rh);
  const s = mode === 'fit' ? kf : mode === 'fill' ? kc : kc * pClamp(+it.cz || 1, 1, 8);
  let u = 0.5,
    v = 0.5;
  if (mode !== 'fit') {
    const hu = it.w / 2 / (rw * s),
      hv = it.h / 2 / (rh * s);
    u = hu >= 0.5 ? 0.5 : pClamp(Number.isFinite(+it.cu) ? +it.cu : 0.5, hu, 1 - hu);
    v = hv >= 0.5 ? 0.5 : pClamp(Number.isFinite(+it.cv) ? +it.cv : 0.5, hv, 1 - hv);
  }
  return { rot, rw, rh, s, mode, u, v };
}
/** Shifts the picture in its frame by (dx, dy) mm of the paper (y up) from the state o = { cu, cv }; only in 'fill' and 'crop'. */
export function picPanBy(it, o, dx, dy) {
  const d = picGet(it.src && it.src.ref);
  if (!d || (it.fit !== 'fill' && it.fit !== 'crop')) return false;
  const L0 = picLayout({ ...it, cu: o.cu, cv: o.cv }, d.w, d.h);
  it.cu = Math.round(pClamp(o.cu - dx / (L0.rw * L0.s), 0, 1) * 1000) / 1000;
  it.cv = Math.round(pClamp(o.cv + dy / (L0.rh * L0.s), 0, 1) * 1000) / 1000;
  return true;
}
/**
 * Zooms the picture of an item by the factor f about the paper point p = { x, y } (mm, y up) — the wheel / the pinch over the picture: the point of the
 * picture under the cursor stays under it. The zoom is the `cz` of the mode 'crop' (×1–8, ×1 is «Заполнить»); a picture shown whole ('fit') or filled
 * turns into 'crop' on the first zoom in. Returns true when the frame changed.
 */
export function picZoomAt(it, p, f) {
  const d = picGet(it.src && it.src.ref);
  if (!d || !(f > 0) || !(f !== 1)) return false;
  const L0 = picLayout(it, d.w, d.h);
  const cz0 = L0.mode === 'crop' ? pClamp(+it.cz || 1, 1, 8) : 1;
  const cz1 = Math.round(pClamp(cz0 * f, 1, 8) * 1000) / 1000;
  if (L0.mode === 'crop' ? cz1 === cz0 : L0.mode === 'fill' ? cz1 === 1 : f < 1) return false;
  // the point of the picture (fractions, y down) under the cursor, before and after
  const cx = it.x + it.w / 2,
    cy = it.y + it.h / 2;
  const U = L0.u + (p.x - cx) / (L0.rw * L0.s),
    V = L0.v - (p.y - cy) / (L0.rh * L0.s);
  it.fit = 'crop';
  it.cz = cz1;
  const L1 = picLayout({ ...it, cu: 0.5, cv: 0.5 }, d.w, d.h);
  it.cu = Math.round(pClamp(U - (p.x - cx) / (L1.rw * L1.s), 0, 1) * 1000) / 1000;
  it.cv = Math.round(pClamp(V + (p.y - cy) / (L1.rh * L1.s), 0, 1) * 1000) / 1000;
  return true;
}
/** The frame of a new picture of the aspect ar = w / h on the sheet: the largest that fits 60 % of the drawable area (mm, rounded). */
export function picBox(inner, ar) {
  const [x0, y0, x1, y1] = inner;
  const mw = (x1 - x0) * 0.6,
    mh = (y1 - y0) * 0.6;
  const a = ar > 0 ? ar : 1.5;
  let w = Math.min(mw, mh * a);
  w = Math.max(20, Math.round(w));
  return { w, h: Math.max(20, Math.round(w / a)) };
}
/** The picture of an item: { d (the record of the store), im (the loaded image or null while it loads) } or null when the store has no such picture. */
export const picOf = it => {
  const d = picGet(it && it.src && it.src.ref);
  return d ? { d, im: picImage(it.src.ref) } : null;
};
/** The size of the store in a readable form (МБ / КБ). */
export const picSizeText = b =>
  b >= 1048576 ? fmtNum(b / 1048576, 1) + ' МБ' : Math.max(1, Math.round(b / 1024)) + ' КБ';
/** Reads the store through the sheets of the project: how many items use the picture. */
function picUses(ref) {
  let n = 0;
  for (const sh of proj().sheets) for (const it of sh.items) if (it.t === 'pic' && it.src && it.src.ref === ref) n++;
  return n;
}
