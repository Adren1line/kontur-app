/**
 * blocks/views/album-model
 *
 * Album design (оформление альбома) as data: the brand of the title page, the bands and the stamp of the «Альбом» sheet template (studio, object, album
 * type line, developer, programs, revision, date, band and text colours, font, logo, title background) kept in S.x.proj.album; the geometry of the bands;
 * the albums by blocks (a sheet has the field «album», the numbering «Лист / Листов» runs inside an album); the templates of the design kept in the
 * browser (localStorage) and exchanged as a .json file; the rows of the specification album (thin layer over the specification rows, prices may be empty),
 * the split of the table over the pages of an A4 sheet. No markup here (album-render.js), no drawing (sheet-render.js), no windows (album-ui.js).
 */
import { S } from '../../core/document.js';
import { THUMB_PRINT, specRowsPriced, specThumbsBatch } from '../spec/index.js';

/** Fonts of the album: key → [name, CSS stack]. Only the fonts that are in the program or in the system (nothing is loaded from outside). */
export const ALB_FONT = {
  sans: ['Гротеск (Montserrat)', "Montserrat, 'Segoe UI', 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif"],
  narrow: ['Узкий (как на листах)', "'Arial Narrow', 'Roboto Condensed', Arial, 'DejaVu Sans Condensed', sans-serif"],
  serif: ['С засечками', "Georgia, 'Times New Roman', 'DejaVu Serif', serif"],
  mono: ['Моноширинный', "'DejaVu Sans Mono', Consolas, 'Courier New', monospace"]
};
/** Place of the logo: head — the top band on the left, center — the top band in the middle, title — the title page above the lines. */
export const ALB_LOGO_POS = { head: 'Шапка слева', center: 'Шапка по центру', title: 'Только титул' };
/** Fit of the title background: cover fills the field between the bands, contain fits the whole picture. */
export const ALB_FIT = { cover: 'Заполнить', contain: 'Вписать' };
/** Albums (blocks) offered by default; own ones are added to S.x.proj.albums. */
const ALB_BLOCKS = [
  'Архитектура и конструктив',
  'Дизайн',
  'Электрика',
  'Сантехника',
  'Отопление',
  'Вентиляция',
  'Кондиционирование'
];
/** Sheet formats of an album: only A4 and A3, both orientations. */
export const ALB_FMT = { A4: [210, 297], A3: [297, 420] };
/** The fields of the design that go into a template (the object, the title, the revision and the date belong to the project). */
const ALB_TPL_KEYS = ['studio', 'head1', 'dev', 'soft', 'bandCol', 'textCol', 'font', 'logo', 'logoPos', 'bg', 'bgFit'];
const ALB_TPL_STORE = 'kontur.albumTpl';
const ALB_IMG_MAX = 6000000;
const ALB_IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]*$/;
const ALB_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** A colour as #rrggbb (also from #rgb); anything else gives the fallback. */
function albCol(v, fb) {
  const s = String(v == null ? '' : v).trim();
  if (!ALB_HEX_RE.test(s)) return fb;
  return s.length === 4 ? '#' + [...s.slice(1)].map(c => c + c).join('') : s.toLowerCase();
}
/** A picture as a data URL of png / jpeg / webp within the size limit, otherwise an empty string. */
function albImg(v) {
  return typeof v === 'string' && v.length <= ALB_IMG_MAX && ALB_IMG_RE.test(v) ? v : '';
}
/** A text field: a string without control characters, cut to n characters. */
const albTxtC = (v, n = 200) =>
  (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
/** Default design of an album (the object is taken from the project title). */
function albDef() {
  return {
    v: 1,
    studio: '',
    object: (S.x && S.x.title) || '',
    head1: 'Альбом чертежей',
    title: '',
    dev: '',
    soft: 'Контур',
    rev: '1.0',
    dateMode: 'auto',
    date: '',
    bandCol: '#7a6239',
    textCol: '#ffffff',
    font: 'sans',
    logo: { image: '' },
    logoPos: 'head',
    bg: { image: '' },
    bgFit: 'cover'
  };
}
/** The design brought to the valid form: missing and wrong fields get the defaults, text is cut, colours / pictures checked. */
function albNorm(a) {
  const d = albDef(),
    s = a && typeof a === 'object' ? a : {};
  const img = k => albImg(s[k] && typeof s[k] === 'object' ? s[k].image : '');
  return {
    v: 1,
    studio: albTxtC(s.studio ?? d.studio, 120),
    object: albTxtC(s.object ?? d.object, 120),
    head1: albTxtC(s.head1 ?? d.head1, 120),
    title: albTxtC(s.title ?? d.title, 160),
    dev: albTxtC(s.dev ?? d.dev, 120),
    soft: albTxtC(s.soft ?? d.soft, 200),
    rev: albTxtC(s.rev ?? d.rev, 30),
    dateMode: s.dateMode === 'manual' ? 'manual' : 'auto',
    date: albTxtC(s.date ?? d.date, 30),
    bandCol: albCol(s.bandCol, d.bandCol),
    textCol: albCol(s.textCol, d.textCol),
    font: ALB_FONT[s.font] ? s.font : d.font,
    logo: { image: img('logo') },
    logoPos: ALB_LOGO_POS[s.logoPos] ? s.logoPos : d.logoPos,
    bg: { image: img('bg') },
    bgFit: ALB_FIT[s.bgFit] ? s.bgFit : d.bgFit
  };
}
/** The design of the project for reading: stored one (without writing anything into the project) or the default. */
export function albumData() {
  const p = S.x && S.x.proj;
  return albNorm(p && p.album);
}
/** The design of the project for editing: created in the project on the first call. */
export function album() {
  const p = S.x.proj || (S.x.proj = { tpl: null, sheets: [], cur: null, nid: 1 });
  p.album = albNorm(p.album);
  return p.album;
}
/** Changes fields of the design (a patch of the fields), keeps the result valid; returns the design. */
export function albumSet(patch) {
  const a = album();
  const n = albNorm({ ...a, ...patch });
  for (const k of Object.keys(n)) a[k] = n[k];
  return a;
}
/** The text of the date line: today (auto) as DD/MM/YYYY or the typed one. */
export function albDate(a, now = new Date()) {
  if (a.dateMode === 'manual') return a.date;
  const p = n => String(n).padStart(2, '0');
  return `${p(now.getDate())}/${p(now.getMonth() + 1)}/${now.getFullYear()}`;
}
/** Two-digit number of a sheet («07»). */
export const albPad = n => String(n).padStart(2, '0');
/** The mix of two #rrggbb colours (t of the second). */
export function albMix(c1, c2, t) {
  const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = h(albCol(c1, '#000000')),
    b = h(albCol(c2, '#000000'));
  return (
    '#' +
    a
      .map((v, i) =>
        Math.round(v + (b[i] - v) * t)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}

/**
 * Geometry of an album sheet, mm: the top band (top), the bottom band (bot), the row of the stamp labels above it (row), the margin (m), the paper
 * box of the drawable area inside (inner, y up from the lower-left corner, as sheet-model).
 */
export function albumGeo(W, H) {
  const k = Math.min(W, H);
  const top = Math.round(k * 0.07),
    bot = Math.round(k * 0.06),
    row = Math.round(k * 0.035),
    m = Math.round(k * 0.04);
  return { W, H, k, top, bot, row, m, inner: [m, bot + row + m / 2, W - m, H - top - m / 2] };
}

/* ---------- albums by blocks ---------- */
/** The album (block) of a sheet; an empty string — the sheet belongs to no album. */
const albumOf = sh => (sh && typeof sh.album === 'string' ? sh.album : '');
/** The names of the albums: the default blocks, the own ones of the project, then the names the sheets use. */
export function albumNames(sheets = (S.x.proj && S.x.proj.sheets) || []) {
  const own = (S.x.proj && Array.isArray(S.x.proj.albums) ? S.x.proj.albums : []).filter(
    n => typeof n === 'string' && n
  );
  const out = [...ALB_BLOCKS];
  for (const n of [...own, ...sheets.map(albumOf)]) if (n && !out.includes(n)) out.push(n);
  return out;
}
/** Adds an own album (block) to the project; returns its name. */
export function albumAdd(name) {
  const n = albTxtC(name, 80).trim();
  if (!n) return '';
  const p = S.x.proj;
  if (!Array.isArray(p.albums)) p.albums = [];
  if (!ALB_BLOCKS.includes(n) && !p.albums.includes(n)) p.albums.push(n);
  return n;
}
/** The sheets of an album in the order of the project ('' — the sheets without an album). */
export function albumSheets(name, sheets = (S.x.proj && S.x.proj.sheets) || []) {
  return sheets.filter(s => albumOf(s) === name);
}
/** The place of a sheet in its album: { no (from 1), tot }; the numbering runs inside the album. */
export function albumNo(sh, sheets = (S.x.proj && S.x.proj.sheets) || []) {
  const g = albumSheets(albumOf(sh), sheets);
  return { no: Math.max(0, g.indexOf(sh)) + 1, tot: g.length };
}
/** The contents of an album: [{ no, name }] for the sheets of the album. */
export function albumToc(name, sheets) {
  return albumSheets(name, sheets).map((s, i) => ({ no: i + 1, name: s.name || `Лист ${i + 1}` }));
}

/* ---------- templates of the design (browser storage, file) ---------- */
/** The fields of a design that belong to a template. */
const albTplPick = a => {
  const n = albNorm(a),
    o = {};
  for (const k of ALB_TPL_KEYS) o[k] = n[k];
  return o;
};
/** The saved templates of the design: { name: design fields }. Storage that is unavailable or damaged gives an empty set. */
export function albTplAll() {
  try {
    const t = JSON.parse(localStorage.getItem(ALB_TPL_STORE) || '{}');
    const out = {};
    if (t && typeof t === 'object' && !Array.isArray(t))
      for (const k of Object.keys(t).slice(0, 50)) out[albTxtC(k, 60)] = albTplPick(t[k]);
    return out;
  } catch (e) {
    return {};
  }
}
/** Writes the set of templates into the browser storage; false when it refuses. */
function albTplWrite(t) {
  try {
    localStorage.setItem(ALB_TPL_STORE, JSON.stringify(t));
    return true;
  } catch (e) {
    return false;
  }
}
/** Saves the design of the project as a template under the name; false when the storage refuses. */
export function albTplSave(name, a = albumData()) {
  const n = albTxtC(name, 60).trim();
  if (!n) return false;
  const t = albTplAll();
  t[n] = albTplPick(a);
  return albTplWrite(t);
}
/** Deletes a template. */
export function albTplDel(name) {
  const t = albTplAll();
  delete t[name];
  return albTplWrite(t);
}
/** Applies a template to the project design (the object, title, revision and date stay); false when there is no such template. */
export function albTplApply(name) {
  const t = albTplAll()[name];
  if (!t) return false;
  albumSet(t);
  return true;
}
/** The templates as the text of a .json file (all of them, or the one named). */
export function albTplExport(name) {
  const all = albTplAll();
  const t = name ? (all[name] ? { [name]: all[name] } : {}) : all;
  return JSON.stringify({ kontur: 'album-templates', v: 1, templates: t }, null, 1);
}
/** Reads the text of a .json file with templates into the browser storage; returns the number of templates taken (0 — not a file of templates). */
export function albTplImport(text) {
  let j;
  try {
    j = JSON.parse(String(text));
  } catch (e) {
    return 0;
  }
  if (!j || j.kontur !== 'album-templates' || !j.templates || typeof j.templates !== 'object') return 0;
  const t = albTplAll();
  let n = 0;
  for (const k of Object.keys(j.templates).slice(0, 50)) {
    const nm = albTxtC(k, 60).trim();
    if (!nm || !j.templates[k] || typeof j.templates[k] !== 'object') continue;
    t[nm] = albTplPick(j.templates[k]);
    n++;
  }
  return n && albTplWrite(t) ? n : 0;
}

/* ---------- specification album: rows, totals, pages ---------- */
/** A row of the specification album with every field of the common form (empty price and sum stay null). */
function albNormRow(r) {
  const num = v => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
  const price = num(r.price);
  const q = num(r.q) || 0;
  const sum = num(r.sum) != null ? num(r.sum) : price != null ? price * q : null;
  return {
    sec: String(r.sec || ''),
    name: String(r.name || ''),
    art: r.art == null ? '' : String(r.art),
    unit: String(r.unit || r.u || ''),
    q,
    price,
    sum: price == null && num(r.sum) == null ? null : sum,
    cur: String(r.cur || ''),
    src: String(r.src || ''),
    thumb: albImg(r.thumb),
    ids: Array.isArray(r.ids) ? r.ids : []
  };
}
/**
 * The rows of the specification for the album: [{ sec, name, art, unit, q, price|null, sum|null, cur, src, thumb|null, ids }] — the priced rows of
 * blocks/spec (specRowsPriced: the prices of the price files, of the snapshot in the project and of the catalogue; the pictures of the positions).
 */
export function albumSpecRows() {
  return (specRowsPriced() || []).map(albNormRow);
}
/**
 * The rows of the specification for the album with the big miniatures (192 px, taken from the models: spec-table.specThumbsBatch): the pictures are made in slices
 * with the progress and may be stopped (`opt.stop`, `opt.ms`); what was not drawn stays empty. Resolves with { rows (as albumSpecRows), info (the result of the batch) }.
 * @param {{progress?:Function, stop?:()=>boolean, ms?:number, thumbs?:boolean}} [opt] thumbs: false — no pictures at all
 */
export async function albumSpecRowsThumbs(opt = {}) {
  const rows = specRowsPriced({ thumbs: false }) || [];
  const info =
    opt.thumbs === false
      ? { n: 0, total: 0, drawn: 0, ms: 0, stopped: false }
      : await specThumbsBatch(rows, { size: THUMB_PRINT, ...opt });
  return { rows: rows.map(albNormRow), info };
}
/** Totals by currency: [{ cur, sum, n }] over the rows that have a price; rows without a price are not summed. */
function albumTotals(rows) {
  const m = new Map();
  for (const r of rows) {
    if (r.sum == null) continue;
    const o = m.get(r.cur) || { cur: r.cur, sum: 0, n: 0 };
    o.sum += r.sum;
    o.n++;
    m.set(r.cur, o);
  }
  return [...m.values()];
}
/** A number for the table: spaces between thousands, a decimal comma, at most two decimals. */
const albNum = n => (+n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }).replace(/ /g, ' ');
/** The quantity of a row: whole for pieces, two decimals for the rest (as in the specification tab). */
export const albQty = r =>
  ['шт', 'уп', 'л', 'компл'].includes(r.unit)
    ? String(Math.round(r.q))
    : (Math.round(r.q * 100) / 100).toFixed(2).replace('.', ',');
/** The price / sum cell: empty when there is no price (never «0»). */
export const albMoney = (v, cur) => (v == null ? '' : albNum(v) + (cur ? ' ' + cur : ''));

/** Default heights of the table of the specification album, mm (a row with a picture, a row without, the table head, the section title, a total line). */
const ALB_TBL = { rowImg: 14, row: 7.5, head: 8, sec: 10, tot: 7 };
/**
 * Splits the rows into the pages of the table: every section starts on a new page, a long section runs over the next pages with the table head repeated,
 * the total of the section stays with at least one row, the grand total follows the last section (on a page of its own when it does not fit).
 * h — the height of the field of the table on a page (mm). Returns { pages: [{ sec, cont, items }], secs: [{ name, page, n, totals }], grand, thumbs }.
 * An item is { t: 'head' } | { t: 'sec', name, cont } | { t: 'row', r } | { t: 'sub', totals, n } | { t: 'grand', totals, n, free }.
 */
export function albumPaginate(rows, h, o = {}) {
  const T = { ...ALB_TBL, ...o };
  const thumbs = rows.some(r => r.thumb);
  const rh = thumbs ? T.rowImg : T.row;
  const order = [],
    by = new Map();
  for (const r of rows) {
    if (!by.has(r.sec)) {
      by.set(r.sec, []);
      order.push(r.sec);
    }
    by.get(r.sec).push(r);
  }
  const pages = [],
    secs = [];
  const subH = totals => T.tot * Math.max(1, totals.length);
  for (const name of order) {
    const list = by.get(name);
    const totals = albumTotals(list);
    const sub = { t: 'sub', totals, n: list.length };
    const secNo = secs.length;
    secs.push({ name, page: pages.length + 1, n: list.length, totals });
    let i = 0,
      cont = false;
    while (i < list.length) {
      const items = [{ t: 'sec', name, cont }, { t: 'head' }];
      let used = T.sec + T.head;
      const start = i;
      while (i < list.length && used + rh <= h) {
        items.push({ t: 'row', r: list[i++] });
        used += rh;
      }
      if (i === start && i < list.length) items.push({ t: 'row', r: list[i++] }); // a page too small for one row: still one
      if (i >= list.length) {
        // the total of the section stays with the last row: when it does not fit, the last row goes to the next page with it
        if (used + subH(totals) > h && items.filter(x => x.t === 'row').length > 1) {
          items.pop();
          i--;
        } else items.push(sub);
      }
      pages.push({ sec: name, secNo, cont, items });
      cont = true;
    }
  }
  const grandTotals = albumTotals(rows);
  const free = rows.filter(r => r.sum == null).length;
  const grand = { t: 'grand', totals: grandTotals, n: rows.length, free };
  if (pages.length) {
    const last = pages[pages.length - 1];
    const used = last.items.reduce(
      (s, x) =>
        s + (x.t === 'row' ? rh : x.t === 'head' ? T.head : x.t === 'sec' ? T.sec : x.t === 'sub' ? subH(x.totals) : 0),
      0
    );
    const gh = subH(grandTotals) + T.tot + (free ? T.tot : 0);
    if (used + gh <= h) last.items.push(grand);
    else pages.push({ sec: 'Итого', secNo: -1, cont: false, items: [grand] });
  }
  return { pages, secs, grand, thumbs };
}
