/**
 * blocks/views/help-store
 *
 * The help of an element or a position of the specification (task 13): the materials the owner attaches — a link (YouTube, the site of the maker, any
 * address), a reference drawing, an instruction of mounting (PDF / pictures / a text), a note. The list is `S.x.help.items`; the files go into the stores of
 * the project once by the hash of the content (pictures — `S.x.pics`, PDF — `S.x.files`, blocks/views/pic-store). An item belongs either to one element
 * (`ent`: the id) or to a position of the specification (`pos`: the key `helpPosKey`, the same for every element of that model / article / name), so that
 * the instruction of a mixer is loaded once. The records of the model library may bring their own materials (`meta.docs`), shown beside the manual ones.
 * Addresses are http / https only (core/doc-sanitize: safeUrl); nothing of a file runs — a picture is shown as a picture, a PDF in the viewer of the browser.
 */
import { safeUrl } from '../../core/doc-sanitize.js';
import { S } from '../../core/document.js';
import { FILE_LIMIT, fileAdd, picAdd, picSniff } from './pic-store.js';
import { addSheet, shCur } from './sheet-model.js';
import { addPicItem, picFromFile } from './sheet-pic.js';

/** The kinds of the materials: key → the name shown. */
export const HELP_KINDS = {
  link: 'Ссылка',
  drawing: 'Эталонный чертёж',
  manual: 'Инструкция по монтажу',
  note: 'Заметка'
};
/** The list of the items of the project (the live array; empty when none). */
export const helpItems = () => (S.x && S.x.help && Array.isArray(S.x.help.items) ? S.x.help.items : []);
/** The address of a link as the program opens it (http / https), or '' when it is not one. */
export const helpUrlOk = safeUrl;
/** The site of a video by the address: 'youtube' | 'vimeo' | 'rutube' | '' (the video gets its own mark; it is opened in a new tab, never embedded). */
export function helpVideo(url) {
  const u = safeUrl(url);
  if (!u) return '';
  const h = new URL(u).hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com' || h.endsWith('.youtube.com'))
    return 'youtube';
  if (h === 'vimeo.com' || h.endsWith('.vimeo.com')) return 'vimeo';
  if (h === 'rutube.ru') return 'rutube';
  return '';
}
/** A name for comparison: lower case, «ё» = «е», one space. */
const hNorm = s =>
  String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * The key of a position of the specification: the same for every element that makes that position. The model of the library when the row knows it
 * (`m:<id>`), otherwise the article (`a:<article>`, as the prices read it), otherwise the name before « · » (`n:<name>`).
 * @param {{lib?:string, art?:string, name?:string}} row
 */
export function helpPosKey(row) {
  if (!row) return '';
  if (row.lib) return 'm:' + String(row.lib);
  const art = String(row.art || '')
    .replace(/\s+/g, '')
    .toLowerCase();
  if (art && art !== 'уточнить' && art !== '—' && art !== '-') return 'a:' + art;
  const n = hNorm(String(row.name || '').split(' · ')[0]);
  return n ? 'n:' + n : '';
}
/** A new plain id of an item (no two alike in the project). */
function helpId() {
  const used = new Set(helpItems().map(i => i.id));
  let n = helpItems().length + 1;
  while (used.has('h' + n)) n++;
  return 'h' + n;
}
/**
 * Adds an item to the help of the project. `o`: kind (link | drawing | manual | note), title, url, pic (reference in S.x.pics), file (reference in S.x.files),
 * text, name (file name), and where: `ent` (an element id) or `pos` (a key of helpPosKey). Returns { ok, item } or { ok: false, msg }.
 * The caller makes the undo step and the redraw.
 */
export function helpAdd(o) {
  if (!o || !HELP_KINDS[o.kind]) return { ok: false, msg: 'Неизвестный вид материала' };
  const it = {
    id: helpId(),
    kind: o.kind,
    title: String(o.title || '')
      .trim()
      .slice(0, 200)
  };
  if (o.url) {
    const u = safeUrl(o.url);
    if (!u)
      return { ok: false, msg: 'Адрес должен начинаться с http:// или https:// (другие виды ссылок не принимаются)' };
    it.url = u;
  }
  if (o.pic) it.pic = String(o.pic);
  if (o.file) it.file = String(o.file);
  if (o.name) it.name = String(o.name).slice(0, 120);
  if (o.text && String(o.text).trim()) it.text = String(o.text).slice(0, 8000);
  if (!(it.url || it.pic || it.file || it.text))
    return {
      ok: false,
      msg: o.kind === 'link' ? 'Введите адрес ссылки' : o.kind === 'note' ? 'Введите текст заметки' : 'Выберите файл'
    };
  if (Number.isInteger(o.ent)) it.ent = o.ent;
  else if (typeof o.pos === 'string' && o.pos) it.pos = o.pos.slice(0, 300);
  else return { ok: false, msg: 'Не указано, к чему относится материал' };
  if (!it.title)
    it.title = it.url ? it.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) : it.name || HELP_KINDS[it.kind];
  if (!S.x.help || typeof S.x.help !== 'object') S.x.help = { items: [] };
  if (!Array.isArray(S.x.help.items)) S.x.help.items = [];
  S.x.help.items.push(it);
  return { ok: true, item: it };
}
/** Removes an item by its id (the files it used stay until the project is saved: the unused ones are dropped then). Returns true when it was there. */
export function helpDel(id) {
  const a = helpItems();
  const i = a.findIndex(x => x.id === id);
  if (i < 0) return false;
  a.splice(i, 1);
  if (!a.length) delete S.x.help;
  return true;
}
/** Changes the scope of an item: to the element `ent` («к этому элементу») or to the position `pos` («ко всем таким»). */
function helpScope(id, o) {
  const it = helpItems().find(x => x.id === id);
  if (!it) return false;
  if (Number.isInteger(o.ent)) {
    it.ent = o.ent;
    delete it.pos;
  } else if (o.pos) {
    it.pos = String(o.pos).slice(0, 300);
    delete it.ent;
  } else return false;
  return true;
}
/** The materials the record of the model library brings (`meta.docs`: [{ kind, title, url | file }]) — only what is well formed. */
function helpLibDocs(docs) {
  const out = [];
  (Array.isArray(docs) ? docs : []).forEach((d, i) => {
    if (!d || typeof d !== 'object' || !HELP_KINDS[d.kind]) return;
    const o = {
      id: 'lib' + i,
      kind: d.kind,
      title: String(d.title || '').slice(0, 200) || HELP_KINDS[d.kind],
      lib: true
    };
    if (d.url) {
      const u = safeUrl(d.url);
      if (!u) return;
      o.url = u;
    } else if (
      typeof d.file === 'string' &&
      /^[\w\-./а-яА-ЯёЁ ]{1,200}\.(pdf|png|jpe?g|webp|svg)$/i.test(d.file) &&
      !/(^|\/)\.\.?(\/|$)|^\//.test(d.file)
    )
      o.libFile = d.file;
    else return;
    out.push(o);
  });
  return out;
}
/**
 * The materials of an element: its own (`ent`), those of its position (`pos`), and those of the library (`docs`). Each carries `from`: 'ent' | 'pos' | 'lib'.
 * @param {{ent?:number, pos?:string, docs?:object[]}} t
 */
export function helpFor(t) {
  const out = [];
  for (const it of helpItems()) {
    if (Number.isInteger(t.ent) && it.ent === t.ent) out.push({ ...it, from: 'ent' });
  }
  for (const it of helpItems()) if (t.pos && it.pos === t.pos) out.push({ ...it, from: 'pos' });
  for (const it of helpLibDocs(t.docs)) out.push({ ...it, from: 'lib' });
  return out;
}
/** The number of the materials of an element, a position and the library together. */
const helpCount = t => helpFor(t).length;
/** Is it a PDF by its first bytes (`%PDF-`); the name and the declared type are not trusted. */
const helpIsPdf = b =>
  !!b && b.length > 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;
/** Bytes → base64 text, in chunks (a big file does not overflow the stack). */
function helpB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/**
 * Reads a file for the help by its content: a PDF goes to the store of the files, a picture (PNG / JPEG / WebP, SVG is drawn into a PNG) to the store of the pictures.
 * Returns { ok, kind: 'file' | 'pic', ref, name, msg } — msg tells what was changed or why the file was refused (size, type).
 * @param {File|Blob} file
 */
export async function helpReadFile(file) {
  const name = String((file && file.name) || 'файл').slice(0, 120);
  if (!file) return { ok: false, msg: 'Нет файла' };
  if (file.size > FILE_LIMIT)
    return { ok: false, msg: `Файл «${name}» больше ${FILE_LIMIT / 1048576} МБ — уменьшите его или дайте ссылку` };
  const head = new Uint8Array(await file.slice(0, 700).arrayBuffer());
  if (helpIsPdf(head)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ref = fileAdd('data:application/pdf;base64,' + helpB64(bytes), { name, size: bytes.length });
    return ref ? { ok: true, kind: 'file', ref, name, msg: '' } : { ok: false, msg: `PDF «${name}» слишком тяжёлый` };
  }
  if (!picSniff(head)) return { ok: false, msg: `«${name}» — не PDF, PNG, JPEG, WebP или SVG` };
  const r = await picFromFile(file);
  return r.ok ? { ok: true, kind: 'pic', ref: r.ref, name, msg: r.msg || '' } : { ok: false, msg: r.msg };
}
/**
 * «На лист»: puts the PNG of a QR code (a data URL) on the current sheet as the item «Изображение» (the existing item `pic`, no frame); a project
 * without a sheet gets one. Returns the item or null (the picture was not accepted). The caller makes the undo step.
 * @param {string} png data:image/png
 * @param {{w:number, h:number, title?:string, name?:string}} o size in px, caption of the item
 */
export function helpQrToSheet(png, o) {
  const ref = picAdd(png, { w: o.w, h: o.h, name: o.name || 'QR' });
  if (!ref) return null;
  const sh = shCur() || addSheet();
  const ar = o.w / o.h;
  const it = addPicItem(sh, ref, { w: 50, h: Math.max(20, Math.round(50 / ar)), title: o.title || '' });
  if (it) {
    it.frame = false;
    it.showTitle = false;
  }
  return it;
}
