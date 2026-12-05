/**
 * blocks/spec/spec-prices
 *
 * Prices of the specification outside the program code: price files (.xlsx / .csv) loaded into the browser, matching of the
 * specification rows with them (by the article, then by the exact name), the order of priority of several lists, the snapshot of
 * the used prices in the project (S.x.prices), the totals by sections and currencies.
 *
 * The price of a row comes from, in this order: the loaded lists (the first list with the position wins) → the snapshot kept in
 * the project → the program catalogue (the «Цена» property of a catalogue item; the source is «справочник программы»). A row
 * without a price has price = sum = null and is printed empty — never as 0.
 *
 * Price file: first row — headers (case does not matter; «Артикул / art», «Название / name», «Ед.», «Цена / price», «Валюта»,
 * «Поставщик», «Дата»); the price and at least one of the article / the name are required. Price 0 or empty means «no price».
 */
import { S } from '../../core/document.js';
import { changed, pushUndo } from '../../core/history.js';
import { csvParse, xlsxRead, xlsxWrite } from './spec-xlsx.js';

/** Currency of a price without a currency (the program prints money in tenge: core/geom.js fmtMoney). */
const PRICE_CUR = '₸';
/** Largest price file, bytes. */
const FILE_MAX = 25 * 1024 * 1024;

/** Loaded price lists in the order of priority (the first one is asked first): [{id, file, loaded, items, skipped, supplier}]. */
export const priceState = { lists: [], ready: false, error: '', backend: null };

const PRICE_HEAD = {
  art: ['артикул', 'арт', 'art', 'article', 'sku', 'код', 'кодтовара'],
  name: ['название', 'наименование', 'name', 'товар', 'позиция', 'номенклатура'],
  unit: ['ед', 'едизм', 'единица', 'единицаизмерения', 'unit', 'uom'],
  price: ['цена', 'price', 'стоимость', 'ценазаед', 'ценаруб'],
  cur: ['валюта', 'currency', 'cur'],
  supplier: ['поставщик', 'supplier', 'vendor', 'продавец'],
  date: ['дата', 'date', 'датаактуальности', 'датацены']
};
/** Header of a column for comparison: lower case, no spaces, dots and brackets. */
const headKey = s =>
  String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\(.*?\)/g, '')
    .replace(/[\s.,:;_\-/\\]/g, '');

/** Name of a position for matching: lower case, «ё» = «е», one space between words. */
function priceNorm(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
}
/** Article for matching: no spaces, lower case («ABC 123» = «abc123»); '' for an empty or «уточнить» article. */
function priceArt(s) {
  const a = String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, '');
  return a === 'уточнить' || a === '—' || a === '-' ? '' : a;
}

/**
 * A price from a cell: a number, «1 234,50», «1,234.50», «109500 ₸». Returns a number > 0 or null (empty, text, zero, negative).
 * @param {string|number} v
 */
function priceNum(v) {
  if (typeof v === 'number') return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
  let s = String(v == null ? '' : v)
    .replace(/[\s  ]/g, '')
    .replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s) || s.startsWith('-')) return null;
  const c = s.lastIndexOf(','),
    d = s.lastIndexOf('.');
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = /^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Currency sign of a code or a word: KZT / тенге / тг → ₸, RUB / руб → ₽, USD → $, EUR → €; another text stays as it is; '' → ₸. */
function priceCur(s) {
  const t = String(s == null ? '' : s)
    .trim()
    .toLowerCase()
    .replace(/\./g, '');
  if (!t) return PRICE_CUR;
  if (['kzt', 'тенге', 'тг', '₸', 'tenge'].includes(t)) return '₸';
  if (['rub', 'rur', 'руб', 'рубль', 'рублей', '₽', 'р'].includes(t)) return '₽';
  if (['usd', '$', 'доллар', 'долларов'].includes(t)) return '$';
  if (['eur', '€', 'евро'].includes(t)) return '€';
  return String(s).trim().toUpperCase().slice(0, 8);
}

/** A date cell as text: an Excel serial number becomes YYYY-MM-DD. */
const isoDate = v => {
  if (typeof v === 'number' && v > 20000 && v < 80000)
    return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
  return String(v == null ? '' : v).trim();
};

/**
 * Rows of a table (the first row or one of the first ten holds the headers) → the positions of a price list.
 * Returns { items: [{art, name, unit, price, cur, supplier, date, line}], skipped: [{line, why}], error? }; `skipped` — rows with
 * a name or article but without a usable price (they are not positions of the list).
 * @param {Array<Array<string|number>>} rows
 */
function priceTableParse(rows) {
  let hi = -1,
    col = null;
  for (let i = 0; i < Math.min(rows.length, 10) && hi < 0; i++) {
    const c = {};
    (rows[i] || []).forEach((h, j) => {
      const k = headKey(h);
      for (const f of Object.keys(PRICE_HEAD)) if (c[f] == null && PRICE_HEAD[f].includes(k)) c[f] = j;
    });
    if (c.price != null && (c.art != null || c.name != null)) {
      hi = i;
      col = c;
    }
  }
  if (hi < 0)
    return { items: [], skipped: [], error: 'В первой строке нужны заголовки: «Цена» и «Артикул» или «Название»' };
  const items = [],
    skipped = [];
  const get = (r, f) => (col[f] == null ? '' : r[col[f]] == null ? '' : r[col[f]]);
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const art = String(get(r, 'art')).trim(),
      name = String(get(r, 'name')).trim();
    if (!art && !name) continue;
    const price = priceNum(get(r, 'price'));
    if (price == null) {
      skipped.push({ line: i + 1, why: 'нет цены', art, name });
      continue;
    }
    items.push({
      art,
      name,
      unit: String(get(r, 'unit')).trim(),
      price,
      cur: priceCur(get(r, 'cur')),
      supplier: String(get(r, 'supplier')).trim(),
      date: isoDate(get(r, 'date')),
      line: i + 1
    });
  }
  return { items, skipped };
}

/** Decodes text bytes: UTF-8, and when that fails (an old Excel «CSV») windows-1251. */
function decodeText(u8) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u8);
  } catch (e) {
    return new TextDecoder('windows-1251').decode(u8);
  }
}

/**
 * Reads a price file (.xlsx by the «PK» signature, otherwise text .csv) into the rows of a table.
 * @param {Uint8Array} u8
 */
async function priceFileRows(u8) {
  if (u8.length > FILE_MAX) throw new Error('Файл цен больше 25 МБ');
  if (u8[0] === 0x50 && u8[1] === 0x4b) return xlsxRead(u8);
  return csvParse(decodeText(u8));
}

let idSeq = 0;
/**
 * Makes a price list from the rows of a table: { id, file, loaded (ISO time), items, skipped, supplier }. Throws on a table
 * without the price column or without positions.
 */
function priceListMake(file, rows, now) {
  const r = priceTableParse(rows);
  if (r.error) throw new Error(r.error);
  if (!r.items.length) throw new Error('В файле нет ни одной позиции с ценой');
  const sup = [...new Set(r.items.map(x => x.supplier).filter(Boolean))];
  return {
    id: 'pl' + Date.now().toString(36) + ++idSeq,
    file: String(file || 'прайс'),
    loaded: now || new Date().toISOString(),
    items: r.items,
    skipped: r.skipped,
    supplier: sup.length === 1 ? sup[0] : sup.length ? sup.length + ' поставщ.' : ''
  };
}

/**
 * Loads a price file into the list of prices (a file of the same name replaces the earlier one in its place), saves the lists in the
 * browser. Returns the list. Throws a readable error when the file cannot be used.
 * @param {string} file name of the file
 * @param {Uint8Array} u8
 */
export async function priceAddFile(file, u8) {
  const list = priceListMake(file, await priceFileRows(u8));
  const i = priceState.lists.findIndex(l => l.file === list.file);
  if (i >= 0) priceState.lists.splice(i, 1, list);
  else priceState.lists.push(list);
  priceIndexDrop();
  await priceSave();
  return list;
}
/** Removes a list. */
export async function priceRemove(id) {
  priceState.lists = priceState.lists.filter(l => l.id !== id);
  priceIndexDrop();
  await priceSave();
}
/** Moves a list in the order of priority: d = -1 earlier (asked first), +1 later. */
export async function priceMove(id, d) {
  const L = priceState.lists,
    i = L.findIndex(l => l.id === id),
    j = i + d;
  if (i < 0 || j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]];
  priceIndexDrop();
  await priceSave();
}

/* ---- storage in the browser: IndexedDB, in its absence localStorage (with a check of the size) ---- */
const DB = 'kontur-prices',
  LS = 'kontur.prices';
const LS_MAX = 4.5e6;
/** Opens the IndexedDB of the prices. */
const idbDb = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
/** Runs f(store) in a transaction of the IndexedDB of the prices; resolves with its request result. */
const idbDo = (mode, f) =>
  idbDb().then(
    db =>
      new Promise((res, rej) => {
        const t = db.transaction('kv', mode),
          q = f(t.objectStore('kv'));
        t.oncomplete = () => {
          db.close();
          res(q && q.result);
        };
        t.onerror = t.onabort = () => {
          db.close();
          rej(t.error);
        };
      })
  );
/** The default backend: { get() → lists | null, set(lists) } over IndexedDB or localStorage; null when the browser has neither. */
function priceBackendAuto() {
  if (typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.open === 'function')
    return {
      name: 'IndexedDB',
      get: () => idbDo('readonly', s => s.get('lists')).then(v => v || null),
      set: v => idbDo('readwrite', s => s.put(v, 'lists'))
    };
  let ls = null;
  try {
    ls = typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    ls = null;
  }
  if (!ls) return null;
  return {
    name: 'localStorage',
    get: async () => {
      const t = ls.getItem(LS);
      return t ? JSON.parse(t) : null;
    },
    set: async v => {
      const t = JSON.stringify(v);
      if (t.length > LS_MAX) throw new Error('Прайс слишком большой для хранилища браузера (нужен IndexedDB)');
      ls.setItem(LS, t);
    }
  };
}
/** Replaces the backend of the storage (tests): { get(), set(lists) } or null for none. */
function priceStoreUse(b) {
  priceState.backend = b;
}
/** Saves the lists in the browser; on a failure keeps them in memory and puts the reason in priceState.error. */
async function priceSave() {
  priceState.error = '';
  try {
    const b = priceState.backend || (priceState.backend = priceBackendAuto());
    if (b) await b.set(JSON.parse(JSON.stringify(priceState.lists)));
    else priceState.error = 'Браузер не хранит файлы: прайс останется только до закрытия страницы';
  } catch (e) {
    priceState.error = 'Прайс не сохранён в браузере: ' + (e && e.message ? e.message : e);
  }
}
/** Reads the saved lists (once; a broken record is ignored). Returns the lists. */
export async function priceLoad() {
  try {
    const b = priceState.backend || (priceState.backend = priceBackendAuto());
    const v = b ? await b.get() : null;
    if (Array.isArray(v))
      priceState.lists = v
        .filter(l => l && Array.isArray(l.items) && typeof l.file === 'string')
        .map(l => ({ skipped: [], supplier: '', ...l }));
  } catch (e) {
    priceState.error = 'Не удалось прочитать сохранённые цены: ' + (e && e.message ? e.message : e);
  }
  priceState.ready = true;
  priceIndexDrop();
  return priceState.lists;
}

/* ---- matching ---- */
let IDX = new WeakMap();
/** Forgets the indexes of the lists (after the lists or their order changed). */
const priceIndexDrop = () => {
  IDX = new WeakMap();
};
/** Indexes of a list: article → position, name → position (the first of equal ones wins). */
function idxOf(l) {
  let x = IDX.get(l);
  if (!x) {
    x = { art: new Map(), name: new Map() };
    for (const it of l.items) {
      const a = priceArt(it.art),
        n = priceNorm(it.name);
      if (a && !x.art.has(a)) x.art.set(a, it);
      if (n && !x.name.has(n)) x.name.set(n, it);
    }
    IDX.set(l, x);
  }
  return x;
}
/** Article of a specification row: the field `art`, or «арт. …» written in the name; '' when there is none. */
function rowArt(r) {
  if (r.art && priceArt(r.art)) return String(r.art).trim();
  const m = String(r.name || '').match(/арт\.?\s*:?\s*([A-Za-z0-9А-Яа-я][A-Za-z0-9А-Яа-я.\-/]*[A-Za-z0-9А-Яа-я])/);
  return m ? m[1] : '';
}
/** Names of a row for matching: the whole name and without the area added by the specification («… · 12.5 м²»). */
const rowNames = r => {
  const n = priceNorm(r.name);
  const s = n.replace(/ · [\d.,]+ м²$/, '');
  return s === n ? [n] : [n, s];
};
/** Key of a position in the project snapshot: the article or «n:» + the normalised name. */
function priceKey(r) {
  const a = priceArt(rowArt(r));
  return a || 'n:' + rowNames(r).pop();
}
/** The position of the first list (in the order of priority) that has the row: by article, otherwise by name. Returns {item, list} or null. */
function listHit(r) {
  const a = priceArt(rowArt(r)),
    ns = rowNames(r);
  for (const l of priceState.lists) {
    const x = idxOf(l);
    let it = a ? x.art.get(a) : null;
    for (let k = 0; !it && k < ns.length; k++) it = x.name.get(ns[k]);
    if (it) return { item: it, list: l };
  }
  return null;
}
/**
 * Price of a specification row: { price, cur, src } or null. Sources: «<file>» of the list, «снимок в проекте», «справочник программы»
 * (the price the row already carries from the catalogue of the program).
 */
function priceLookup(r) {
  const h = listHit(r);
  if (h) return { price: h.item.price, cur: h.item.cur || PRICE_CUR, src: h.list.file };
  const snap = S.x && S.x.prices && S.x.prices.items && S.x.prices.items[priceKey(r)];
  if (snap && snap.price > 0) return { price: snap.price, cur: snap.cur || PRICE_CUR, src: 'снимок в проекте' };
  if (r.price != null && r.price > 0) return { price: r.price, cur: r.cur || PRICE_CUR, src: 'справочник программы' };
  return null;
}

/**
 * Puts the prices into the rows: price, sum (rounded to kopecks), cur, src; null instead of a price when there is none.
 * Returns new rows, the originals stay as they are.
 */
export function priceApply(rows) {
  return rows.map(r => {
    const p = priceLookup(r);
    const q = Number(r.q) || 0;
    return {
      ...r,
      price: p ? p.price : null,
      sum: p ? Math.round(p.price * q * 100) / 100 : null,
      cur: p ? p.cur : '',
      src: p ? p.src : ''
    };
  });
}

/**
 * Totals of the rows with prices. Returns { secs: [{sec, n, priced, unpriced, sums: {currency: sum}}] in the order of the first row of
 * the section, all: {n, priced, unpriced, sums} }. A row without a price is not summed, only counted in `unpriced`.
 * @param {Array<{sec:string,price:number|null,sum:number|null,cur:string}>} rows
 */
export function specTotals(rows) {
  const mk = sec => ({ sec, n: 0, priced: 0, unpriced: 0, sums: {} });
  const all = mk('Всего'),
    by = new Map();
  for (const r of rows) {
    if (!by.has(r.sec)) by.set(r.sec, mk(r.sec));
    for (const t of [by.get(r.sec), all]) {
      t.n++;
      if (r.price != null && r.sum != null) {
        t.priced++;
        const c = r.cur || PRICE_CUR;
        t.sums[c] = Math.round(((t.sums[c] || 0) + r.sum) * 100) / 100;
      } else t.unpriced++;
    }
  }
  delete all.sec;
  return { secs: [...by.values()], all };
}

/**
 * What did not match: { file: [{list, items}] — positions of every loaded list that no row of the specification asks for;
 * unpriced: [row] — rows without a price }.
 * @param {Array<object>} rows rows with prices (priceApply)
 */
export function priceReport(rows) {
  const arts = new Set(),
    names = new Set();
  for (const r of rows) {
    const a = priceArt(rowArt(r));
    if (a) arts.add(a);
    for (const n of rowNames(r)) names.add(n);
  }
  const file = priceState.lists.map(l => ({
    list: l,
    items: l.items.filter(
      it => !((priceArt(it.art) && arts.has(priceArt(it.art))) || (priceNorm(it.name) && names.has(priceNorm(it.name))))
    )
  }));
  return { file, unpriced: rows.filter(r => r.price == null) };
}

/**
 * Writes the snapshot of the prices of the rows that took them from a list into the project (S.x.prices = { at, items: { key: {price, cur, src, name} } }),
 * so that the project opens with the prices on another computer. The earlier snapshot is replaced. Returns the number of positions.
 */
export function priceSnapshotSave(rows) {
  const items = {};
  for (const r of rows)
    if (r.price != null && r.src && r.src !== 'справочник программы')
      items[priceKey(r)] = { price: r.price, cur: r.cur, src: r.src, name: r.name };
  pushUndo();
  if (Object.keys(items).length) S.x.prices = { at: new Date().toISOString(), items };
  else delete S.x.prices;
  changed();
  return Object.keys(items).length;
}

/**
 * The template of a price file for the rows of the specification: .xlsx with the columns Артикул, Название, Ед., Количество
 * (for reference), Цена (empty), Валюта, Поставщик, Дата; one line per position (equal positions of different sections are summed).
 * @param {Array<{name:string,art?:string,u?:string,unit?:string,q:number}>} rows
 */
export function priceTemplate(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = priceKey(r);
    if (!by.has(k)) by.set(k, { art: rowArt(r), name: r.name, unit: r.unit || r.u || '', q: 0 });
    by.get(k).q += Number(r.q) || 0;
  }
  const head = ['Артикул', 'Название', 'Ед.', 'Количество (справочно)', 'Цена', 'Валюта', 'Поставщик', 'Дата'].map(
    v => ({ v, s: 'h' })
  );
  return xlsxWrite({
    name: 'Цены',
    cols: [16, 60, 8, 14, 14, 10, 18, 12],
    freeze: true,
    rows: [
      head,
      ...[...by.values()].map(x => [
        x.art,
        x.name,
        x.unit,
        { v: Math.round(x.q * 100) / 100, s: 'q' },
        null,
        null,
        null,
        null
      ])
    ]
  });
}
