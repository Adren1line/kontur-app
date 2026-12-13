/**
 * blocks/spec/spec-table
 *
 * The table of the «Спецификация» view and what hangs on it: columns miniature · name · article · quantity · unit · price · sum,
 * foldable sections with totals, the bar (prices window, template, Excel, CSV, search), the window of the price lists, the files.
 * Rows come from spec.js (specRowsPriced); the prices — from spec-prices.js. No price → the price and the sum cells are empty.
 */
import { S, uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { esc, escNum, log, openWindow } from '../uikit/index.js';
import {
  priceAddFile,
  priceMove,
  priceRemove,
  priceReport,
  priceSnapshotSave,
  priceState,
  priceTemplate,
  specTotals
} from './spec-prices.js';
import { csvWrite, xlsxWrite } from './spec-xlsx.js';
import { vedCompute, vedCsv, vedXlsx } from './ved-model.js';

/** Rounds to hundredths. */
const rnd2 = v => Math.round(v * 100) / 100;
/** Units that are counted in pieces: the quantity is printed as an integer. */
const PIECE = ['шт', 'уп', 'л', 'компл'];
/** Hooks of the host: rows() → priced rows (all levels), rerender() redraws the view. Set by initSpecTable. */
const host = { rows: () => [], rerender: () => {} };
/** Titles of the sections folded by the person (kept between redraws). */
const folded = new Set();
/** Rows of the last drawing (the miniatures are filled lazily by the index of a row). */
let tblShown = [];

/** Money with the currency: «389 000 ₸», «12,50 $» (no kopecks for a whole sum). */
function fmtPrice(n, cur) {
  return (
    n.toLocaleString('ru-RU', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) +
    ' ' +
    cur
  );
}
/** Quantity as the table prints it. */
const fmtQ = r => (PIECE.includes(r.u) ? String(Math.round(r.q)) : rnd2(r.q).toFixed(2));
/** «1 позиция», «2 позиции», «5 позиций». */
function plPos(n) {
  const a = n % 100,
    b = n % 10;
  return `${n} ${a >= 11 && a <= 14 ? 'позиций' : b === 1 ? 'позиция' : b >= 2 && b <= 4 ? 'позиции' : 'позиций'}`;
}
/** Sums by currency as text: «1 000 ₸ · 5 $». */
const sumsText = sums =>
  Object.entries(sums)
    .map(([c, v]) => fmtPrice(v, c))
    .join(' · ');

/* ------------------------------------------------------------------ miniatures */

/**
 * The source of the miniatures, registered by the interface (ui/spec-thumbs.js):
 * `plans(rows)` → a plan for every row (or null: nothing to draw) — { key (cache key: model, view, parameters, colour), kind, … }, called inside the pass over all levels;
 * `render(plan, size)` → a data URL of a square PNG, null (nothing can be drawn), undefined (not ready now: the model is loading);
 * `prepare(plans)` → a promise that is kept when the geometry the plans need is loaded.
 * @typedef {{plans:(rows:object[])=>Array<object|null>, render:(plan:object,size:number)=>(string|null|undefined), prepare:(plans:object[])=>Promise<any>}} ThumbSource
 */
/** @type {ThumbSource|null} */
let thumbSource = null;
/** Runs a function inside the pass over all levels (set by spec.js): the elements of the other levels are found by id only there. */
let thumbLevels = fn => fn();
/** Registers the source of the miniatures of the rows (ui/spec-thumbs.js). */
export function specThumbProvider(src) {
  thumbSource = src && typeof src === 'object' ? src : null;
}
/** Sets the runner of a function over all levels of the project (specAllLevels), used while a miniature of an object of another level is drawn. */
export function specThumbLevels(fn) {
  thumbLevels = typeof fn === 'function' ? fn : f => f();
}
/** Edge of a miniature in the table, pixels, and of a miniature for the printed album. */
export const THUMB_TABLE = 96,
  THUMB_PRINT = 192;
const THUMBS = new Map();
/** True for a PNG / JPEG / WebP data URL (anything else from a file is not shown). */
const thumbOk = t => typeof t === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t);
/** Does the row have anything to draw a miniature from. */
export const hasThumb = r => !!(r.thumb || r.tplan);
/**
 * Puts the plans of the miniatures into the rows (the field `tplan`, not enumerable: it never reaches a file). Called inside the pass over all levels.
 * @param {object[]} rows
 */
export function specThumbPlans(rows) {
  if (!thumbSource) return;
  let ps = [];
  try {
    ps = thumbSource.plans(rows) || [];
  } catch (e) {
    ps = [];
  }
  rows.forEach((r, i) => {
    if (ps[i] && ps[i].key)
      Object.defineProperty(r, 'tplan', { value: ps[i], enumerable: false, writable: true, configurable: true });
  });
}
/** The cache key of a miniature of the size: the plan (model or view + parameters + colour) and the edge. */
const specThumbKey = (r, size = THUMB_TABLE) => (r.tplan ? r.tplan.key + '@' + size : '');
/**
 * The miniature of a row (cached by the plan key and the size, in memory only): a data URL, null (nothing to draw), undefined (the model is still loading: ask again
 * after `specThumbPrepare`). Renders on the first call.
 */
export function specThumb(r, size = THUMB_TABLE) {
  if (r.thumb) return thumbOk(r.thumb) ? r.thumb : null;
  const p = r.tplan;
  if (!p || !thumbSource) return null;
  const k = p.key + '@' + size;
  if (THUMBS.has(k)) return THUMBS.get(k);
  let u = null;
  try {
    u = thumbSource.render(p, size);
  } catch (e) {
    u = null;
  }
  if (u === undefined) return undefined;
  u = thumbOk(u) ? u : null;
  THUMBS.set(k, u);
  return u;
}
/** Forgets the drawn miniatures (the tests; a changed library). */
export function specThumbsForget() {
  THUMBS.clear();
}
/** Loads the geometry the rows need for their miniatures (library models); resolves when it is done. */
function specThumbPrepare(rows) {
  const ps = rows.map(r => r.tplan).filter(Boolean);
  return thumbSource && thumbSource.prepare && ps.length
    ? Promise.resolve(thumbSource.prepare(ps)).catch(() => null)
    : Promise.resolve();
}
/**
 * Draws the miniatures of many rows for the printed album or the file: the geometry first (with the progress), then the pictures in slices that leave the page alive
 * (the table is not frozen). The same picture is drawn once. Stops by `opt.stop()` (the button «без картинок») or after `opt.ms` milliseconds (what is drawn stays).
 * Puts the pictures into `row.thumb`; resolves with { n (rows with a picture), total (rows with a plan), drawn (pictures made now), ms, stopped }.
 * @param {object[]} rows rows of specRowsPriced({ thumbs: false })
 * @param {{size?:number, ms?:number, progress?:(done:number,total:number,phase:string)=>void, stop?:()=>boolean}} [opt]
 */
export async function specThumbsBatch(rows, opt = {}) {
  const size = opt.size || THUMB_PRINT,
    limit = opt.ms || 90000,
    t0 = Date.now();
  const list = rows.filter(r => !r.thumb && r.tplan);
  const uniq = new Map();
  for (const r of list) if (!uniq.has(r.tplan.key)) uniq.set(r.tplan.key, r);
  const total = uniq.size;
  const prog = (d, ph) => opt.progress && opt.progress(d, total, ph);
  const over = () => (opt.stop && opt.stop()) || Date.now() - t0 > limit;
  prog(0, 'load');
  await Promise.race([
    specThumbPrepare([...uniq.values()]),
    new Promise(r => setTimeout(r, Math.max(1000, limit / 2)))
  ]);
  let done = 0,
    drawn = 0,
    stopped = false;
  const todo = [...uniq.values()];
  while (todo.length) {
    if (over()) {
      stopped = true;
      break;
    }
    const t1 = Date.now();
    thumbLevels(() => {
      while (todo.length && Date.now() - t1 < 40) {
        const r = todo.shift();
        const had = THUMBS.has(specThumbKey(r, size));
        const u = specThumb(r, size);
        if (u && !had) drawn++;
        done++;
      }
    });
    prog(done, 'draw');
    await new Promise(r => setTimeout(r, 0));
  }
  let n = 0;
  for (const r of list) {
    const u = THUMBS.get(specThumbKey(r, size));
    if (u) {
      r.thumb = u;
      n++;
    }
  }
  return { n, total, drawn, ms: Date.now() - t0, stopped };
}
/** Draws the miniatures of the visible rows one after another (a few per frame): nothing is rendered for rows outside the screen. */
function fillThumbs(root) {
  const els = [...root.querySelectorAll('.spimg[data-ri]')];
  if (!els.length) return;
  const queue = [];
  const wait = [];
  let busy = false;
  const pump = () => {
    busy = true;
    const t0 = Date.now();
    thumbLevels(() => {
      while (queue.length && Date.now() - t0 < 24) {
        const el = queue.shift(),
          r = tblShown[+el.dataset.ri];
        const u = r && specThumb(r);
        if (u) el.innerHTML = `<img src="${esc(u)}" alt="" width="40" height="40">`;
        else if (u === undefined) wait.push(el);
      }
    });
    if (queue.length) setTimeout(pump, 0);
    else {
      busy = false;
      // the models of the library were not loaded: ask for them once and draw again
      if (wait.length) {
        const els2 = wait.splice(0);
        specThumbPrepare(els2.map(el => tblShown[+el.dataset.ri]).filter(Boolean)).then(() => {
          for (const el of els2) if (el.isConnected) add2(el);
        });
      }
    }
  };
  const add2 = el => {
    const r = tblShown[+el.dataset.ri];
    if (r && specThumb(r) === undefined) return;
    queue.push(el);
    if (!busy) setTimeout(pump, 0);
  };
  const add = el => {
    queue.push(el);
    if (!busy) setTimeout(pump, 0);
  };
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(
      es =>
        es.forEach(x => {
          if (x.isIntersecting) {
            io.unobserve(x.target);
            add(x.target);
          }
        }),
      { root: null, rootMargin: '200px' }
    );
    els.forEach(el => io.observe(el));
  } else els.slice(0, 60).forEach(add);
}

/* ------------------------------------------------------------------ table */

/** HTML of one section (title, table, totals). `rows` are the priced rows of the section, `i0` the index of the first one in `tblShown`. */
function sectionHtml(sec, rows, i0, legacyPriced) {
  const T = specTotals(rows).all;
  const body = rows
    .map((r, k) => {
      const i = i0 + k;
      return `<tr data-ids="${esc((r.ids || []).join(','))}" data-ri="${escNum(i)}"><td class="spth" data-l="">${hasThumb(r) ? `<span class="spimg" data-ri="${escNum(i)}"></span>` : ''}</td><td data-l="Наименование">${esc(r.name)}${uiHooks.helpBadge ? uiHooks.helpBadge(r, i) : ''}</td><td data-l="Артикул">${esc(r.art)}</td><td class="n" data-l="Кол-во">${esc(fmtQ(r))}</td><td data-l="Ед.">${esc(r.u)}</td><td class="n" data-l="Цена"${r.price != null ? ` title="Источник цены: ${esc(r.src)}"` : ''}>${r.price != null ? esc(fmtPrice(r.price, r.cur)) : ''}</td><td class="n" data-l="Сумма">${r.sum != null ? esc(fmtPrice(r.sum, r.cur)) : ''}</td></tr>`;
    })
    .join('');
  let tot = '';
  if (T.priced) {
    const cs = Object.entries(T.sums);
    tot = cs
      .map(
        ([c, v], k) =>
          `<tr class="tot"><td colspan="6">${k ? '' : `Итого по разделу${T.unpriced ? ` · без цены: ${esc(plPos(T.unpriced))}` : ''}`}</td><td class="n">${esc(fmtPrice(v, c))}</td></tr>`
      )
      .join('');
  }
  const f = folded.has(sec);
  return (
    `<div class="spsec${f ? ' fold' : ''}" data-sec="${esc(sec)}" role="button" tabindex="0" aria-expanded="${!f}"><h3>${esc(sec)}</h3></div><div class="tblwrap"${f ? ' hidden' : ''}><table class="sp"${legacyPriced ? ' data-priced="1"' : ''}><thead><tr><th class="spth"></th><th>Наименование</th><th>Артикул</th><th style="text-align:right">Кол-во</th><th>Ед.</th><th style="text-align:right">Цена</th><th style="text-align:right">Сумма</th></tr></thead><tbody>` +
    body +
    tot +
    '</tbody></table></div>'
  );
}

/**
 * HTML of the whole view: the bar, the sections of the priced rows, the grand total. Rows of one section follow one another.
 * Remembers the rows for the lazy miniatures.
 * @param {Array<object>} rows rows with prices (specRowsPriced)
 */
export function specTableHtml(rows) {
  tblShown = rows;
  if (!rows.length) return '<h2>Спецификация проекта</h2><p>В проекте пока нет элементов.</p>';
  const T = specTotals(rows);
  const priced = T.all.priced > 0;
  const snap = S.x && S.x.prices && S.x.prices.items ? Object.keys(S.x.prices.items).length : 0;
  let h = `<h2>Спецификация проекта</h2><p class="sub">Собирается из модели автоматически. Площади стен — за вычетом проёмов; материалы Кнауф — по нормам расхода на 1 м²; кабель — с опусками к устройствам и запасом на подключение; воздуховоды — с опусками к решёткам. Щелчок по строке выделяет элементы на плане. Цены берутся из файла цен («Цены…»); где цены нет, цена и сумма не показываются.</p>`;
  h += `<div class="spbar"><button class="btn pri" data-spa="prices">Цены…</button><button class="btn" data-spa="template">Скачать шаблон цен</button><button class="btn" data-spa="xlsx">Excel</button><button class="btn" id="specAlbumBtn" title="Альбом спецификации: A4 вертикально, титул, содержание, таблицы с ценами — печать / PDF">Альбом (PDF)</button><button class="btn" data-spa="csv">CSV</button><input type="search" id="spFind" class="spfind" placeholder="Найти позицию" aria-label="Найти позицию"><span class="spsum">${
    priced
      ? `Итого: <b>${esc(sumsText(T.all.sums))}</b>${T.all.unpriced ? ` · без цены: ${plPos(T.all.unpriced)} из ${T.all.n}` : ''}`
      : `Цены не заданы: ${plPos(T.all.n)} без цены${priceState.lists.length ? '' : ' — загрузите файл цен'}`
  }${snap ? ` · в проекте сохранено цен: ${escNum(snap)}` : ''}</span></div>`;
  // a table is a run of rows with the same `tbl`; two tables may carry the same title (the base rows and the filled ones)
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].tbl === rows[i].tbl) j++;
    h += sectionHtml(rows[i].sec, rows.slice(i, j), i, !!rows[i].legacyPriced);
    i = j;
  }
  if (priced) {
    h += `<div class="sptot">Общий итог${T.all.unpriced ? ` (без цены: ${plPos(T.all.unpriced)})` : ''}: <b>${esc(sumsText(T.all.sums))}</b></div>`;
  }
  return h;
}

/** After the view is put into the page: the miniatures are drawn lazily. */
export function specTableAfter(root) {
  fillThumbs(root);
}

/* ------------------------------------------------------------------ files */

/** Today as YYYY-MM-DD (the date in the names of the files). */
const today = () => new Date().toISOString().slice(0, 10);
/** Hands the bytes to the browser as a file to save. Returns true on success. */
function downloadBytes(name, bytes, mime) {
  try {
    const u = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    log(`Сохранено: ${name}`);
    return true;
  } catch (e) {
    log('Сохранение файлов недоступно в этом окне', true);
    return false;
  }
}
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * The specification as a sheet of .xlsx: header, sections with their positions (numbers are numbers) and totals by currency,
 * the grand total at the end. `rows` — priced rows.
 * @param {Array<object>} rows
 */
function specXlsx(rows) {
  const H = ['Наименование', 'Артикул', 'Кол-во', 'Ед.', 'Цена', 'Валюта', 'Сумма', 'Источник цены'].map(v => ({
    v,
    s: 'h'
  }));
  const out = [H];
  const T = specTotals(rows);
  const tot = (label, t, bold) => {
    const cs = Object.entries(t.sums);
    const note = t.unpriced ? `без цены: ${plPos(t.unpriced)}` : '';
    if (!cs.length) {
      if (note) out.push([{ v: label, s: 'b' }, null, null, null, null, null, null, note]);
      return;
    }
    cs.forEach(([c, v], k) =>
      out.push([{ v: label, s: 'b' }, null, null, null, null, c, { v, s: bold ? 'bm' : 'm' }, k ? '' : note])
    );
  };
  for (const t of T.secs) {
    out.push([{ v: t.sec, s: 'b' }]);
    for (const r of rows.filter(x => x.sec === t.sec))
      out.push([
        r.name,
        r.art || null,
        { v: PIECE.includes(r.u) ? Math.round(r.q) : rnd2(r.q), s: 'q' },
        r.u,
        r.price != null ? { v: r.price, s: 'm' } : null,
        r.price != null ? r.cur : null,
        r.sum != null ? { v: r.sum, s: 'm' } : null,
        r.price != null ? r.src : null
      ]);
    tot('Итого по разделу', t, false);
  }
  tot('ВСЕГО', T.all, true);
  return xlsxWrite({ name: 'Спецификация', cols: [64, 16, 10, 8, 14, 9, 16, 24], freeze: true, rows: out });
}
/** The specification as the text of .csv: one line per position with the section, the totals by currency at the end. */
function specCsv(rows) {
  const out = [['Раздел', 'Наименование', 'Артикул', 'Кол-во', 'Ед.', 'Цена', 'Валюта', 'Сумма', 'Источник цены']];
  for (const r of rows)
    out.push([
      r.sec,
      r.name,
      r.art || '',
      PIECE.includes(r.u) ? Math.round(r.q) : rnd2(r.q),
      r.u,
      r.price != null ? r.price : '',
      r.price != null ? r.cur : '',
      r.sum != null ? r.sum : '',
      r.price != null ? r.src : ''
    ]);
  const T = specTotals(rows).all;
  for (const [c, v] of Object.entries(T.sums))
    out.push(['ИТОГО', '', '', '', '', '', c, v, T.unpriced ? `без цены: ${plPos(T.unpriced)}` : '']);
  return csvWrite(out);
}

/** Saves a ведомость as a file: kind 'xlsx' or 'csv' (the name of the file is the name of the ведомость). Returns true when the file was handed over. */
export function vedSave(v, kind) {
  const R = vedCompute(v);
  if (!R.lines.length) {
    log('В ведомости нет строк', true);
    return false;
  }
  const base = String(v.name || 'ведомость').replace(/[\\/:*?"<>|]+/g, ' ');
  if (kind === 'csv')
    return downloadBytes(`${base}_${today()}.csv`, new TextEncoder().encode(vedCsv(v)), 'text/csv;charset=utf-8');
  return downloadBytes(`${base}_${today()}.xlsx`, vedXlsx(v), XLSX_MIME);
}
/** Saves the specification of the whole project as a file: kind 'xlsx' (Excel) or 'csv'. Returns true when the file was handed over. */
export function specSave(kind) {
  const rows = host.rows();
  if (!rows.length) {
    log('В проекте пока нет позиций', true);
    return false;
  }
  if (kind === 'csv')
    return downloadBytes(
      `спецификация_${today()}.csv`,
      new TextEncoder().encode(specCsv(rows)),
      'text/csv;charset=utf-8'
    );
  return downloadBytes(`спецификация_${today()}.xlsx`, specXlsx(rows), XLSX_MIME);
}

/* ------------------------------------------------------------------ window of the prices */

let pwin = null,
  pnote = '';
/** The date part of an ISO time. */
const fmtDate = s => (s ? String(s).slice(0, 10) : '');

/** HTML of the window of the price files: the bar, the lists in the order of priority, the unmatched positions. */
function pricesHtml() {
  const rows = host.rows();
  const R = priceReport(rows);
  const T = specTotals(rows).all;
  const L = priceState.lists;
  const snap = S.x && S.x.prices && S.x.prices.items ? Object.keys(S.x.prices.items).length : 0;
  let h = `<p class="hint">Файл цен — <b>.xlsx</b> или <b>.csv</b> (UTF-8, разделитель «;» или «,»), в первой строке заголовки: <b>Артикул</b>, <b>Название</b>, <b>Ед.</b>, <b>Цена</b>, <b>Валюта</b>, <b>Поставщик</b>, <b>Дата</b>. Обязательны «Цена» и «Артикул» или «Название». Позиция ищется по артикулу, иначе по точному названию. Без валюты цена считается в ₸. Прайс хранится в этом браузере, в проект не записывается (кнопка «Сохранить цены в проект» кладёт цены использованных позиций).</p>`;
  h += `<div class="spbar"><button class="btn pri" data-pa="load">Загрузить файл…</button><button class="btn" data-pa="template">Скачать шаблон цен</button><button class="btn" data-pa="save"${T.priced ? '' : ' disabled'}>Сохранить цены в проект</button>${snap ? `<button class="btn" data-pa="unsave">Убрать цены из проекта (${escNum(snap)})</button>` : ''}</div>`;
  if (pnote) h += `<p class="spnote" role="status">${esc(pnote)}</p>`;
  if (priceState.error) h += `<p class="spnote warn" role="alert">${esc(priceState.error)}</p>`;
  if (!L.length) h += '<p>Файлы цен не загружены.</p>';
  else {
    h += `<p class="hint">Порядок — приоритет: позиция берётся из первого файла, где она есть. Затем — цены, сохранённые в проекте, затем — справочник программы.</p><table class="sp spprices"><thead><tr><th>№</th><th>Файл</th><th style="text-align:right">Позиций</th><th>Поставщик</th><th>Загружен</th><th></th></tr></thead><tbody>`;
    h += L.map(
      (l, i) =>
        `<tr data-id="${esc(l.id)}"><td>${escNum(i + 1)}</td><td>${esc(l.file)}</td><td class="n">${l.items.length}${l.skipped && l.skipped.length ? ` <span class="hint" title="Строки без цены в файле не учитываются">(пропущено ${l.skipped.length})</span>` : ''}</td><td>${esc(l.supplier)}</td><td>${esc(fmtDate(l.loaded))}</td><td class="r"><button class="btn" data-pa="up" aria-label="Выше"${i ? '' : ' disabled'}>↑</button> <button class="btn" data-pa="down" aria-label="Ниже"${i < L.length - 1 ? '' : ' disabled'}>↓</button> <button class="btn danger" data-pa="del" aria-label="Удалить файл">Удалить</button></td></tr>`
    ).join('');
    h += '</tbody></table>';
  }
  h += `<p class="spnote">В спецификации ${esc(plPos(T.n))}: с ценой — ${escNum(T.priced)}, без цены — ${escNum(T.unpriced)}.</p>`;
  const un = R.file.filter(f => f.items.length);
  if (un.length)
    h += `<details><summary>Строки файлов, которых нет в спецификации (${escNum(un.reduce((n, f) => n + f.items.length, 0))})</summary>${un
      .map(
        f =>
          `<p class="hint">${esc(f.list.file)}</p><ul class="spl">${f.items
            .slice(0, 100)
            .map(it => `<li>${esc(it.art ? it.art + ' · ' : '')}${esc(it.name)}</li>`)
            .join('')}${f.items.length > 100 ? `<li>… ещё ${f.items.length - 100}</li>` : ''}</ul>`
      )
      .join('')}</details>`;
  if (R.unpriced.length)
    h += `<details><summary>Позиции спецификации без цены (${R.unpriced.length})</summary><ul class="spl">${R.unpriced
      .slice(0, 200)
      .map(r => `<li>${esc(r.art ? r.art + ' · ' : '')}${esc(r.name)} <span class="hint">${esc(r.sec)}</span></li>`)
      .join('')}${R.unpriced.length > 200 ? `<li>… ещё ${R.unpriced.length - 200}</li>` : ''}</ul></details>`;
  return h;
}
/** Redraws the window of the prices when it is open. */
function refreshWin() {
  if (pwin && !pwin.el.hidden) pwin.setBody(pricesHtml());
}
/** Opens the window of the price lists: load, order, delete, unmatched positions, the snapshot in the project. */
export function openPrices() {
  pnote = '';
  if (!pwin) {
    pwin = openWindow({
      id: 'spPrices',
      title: 'Цены спецификации',
      sub: 'файлы цен · приоритет · несопоставленные позиции',
      size: 'l',
      body: ''
    });
    pwin.body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-pa]');
      if (!b) return;
      const id = (b.closest('tr[data-id]') || { dataset: {} }).dataset.id;
      priceAction(b.dataset.pa, id);
    });
  }
  pwin.el.hidden = false;
  pwin.setBody(pricesHtml());
}
/** Action of a button of the window of the prices: load, template, save in the project, move, delete. */
async function priceAction(a, id) {
  if (a === 'load') return $('#spPriceIn').click();
  if (a === 'template') return downloadTemplate();
  if (a === 'save') {
    const n = priceSnapshotSave(host.rows());
    pnote = n ? `В проект сохранены цены ${plPos(n)}` : 'Нет цен из файлов для сохранения';
    log(pnote);
  } else if (a === 'unsave') {
    priceSnapshotSave([]);
    pnote = 'Цены убраны из проекта';
  } else if (a === 'up') await priceMove(id, -1);
  else if (a === 'down') await priceMove(id, 1);
  else if (a === 'del') await priceRemove(id);
  else return;
  host.rerender();
  refreshWin();
}
/** Saves the template of a price file for the positions of the specification. */
function downloadTemplate() {
  const rows = host.rows();
  if (!rows.length) return log('В проекте пока нет позиций для шаблона', true);
  downloadBytes(`шаблон-цен_${today()}.xlsx`, priceTemplate(rows), XLSX_MIME);
}
/** Reads the chosen price file(s). */
async function onPriceFile(files) {
  for (const f of files) {
    try {
      const l = await priceAddFile(f.name, new Uint8Array(await f.arrayBuffer()));
      pnote = `Загружен файл «${f.name}»: ${plPos(l.items.length)} с ценой${l.skipped.length ? `, пропущено строк без цены: ${l.skipped.length}` : ''}`;
      log(pnote);
    } catch (e) {
      pnote = `Файл «${f.name}» не загружен: ${e && e.message ? e.message : e}`;
      log(pnote, true);
    }
  }
  host.rerender();
  openPrices();
}

/**
 * Wires the bar and the sections of the view (a click on a section title folds it, the search) and the price file input.
 * @param {{rows:()=>object[], rerender:()=>void}} h
 */
export function initSpecTable(h) {
  host.rows = h.rows;
  host.rerender = h.rerender;
  if (!$('#spPriceIn')) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.id = 'spPriceIn';
    inp.hidden = true;
    inp.accept = '.xlsx,.csv,.tsv,.txt';
    inp.multiple = true;
    inp.addEventListener('change', () => {
      const fs = [...inp.files];
      inp.value = '';
      if (fs.length) onPriceFile(fs);
    });
    document.body.appendChild(inp);
  }
  const root = $('#spec');
  const fold = h3 => {
    const sec = h3.dataset.sec,
      on = !folded.has(sec);
    if (on) folded.add(sec);
    else folded.delete(sec);
    h3.classList.toggle('fold', on);
    h3.setAttribute('aria-expanded', String(!on));
    const w = h3.nextElementSibling;
    if (w) w.hidden = on;
  };
  root.addEventListener('click', e => {
    const h3 = e.target.closest('.spsec');
    if (h3) return fold(h3);
    const hb = e.target.closest('[data-sphelp]');
    if (hb) {
      e.stopPropagation();
      const row = tblShown[+hb.dataset.sphelp];
      if (row && uiHooks.helpOpenRow) uiHooks.helpOpenRow(row);
      return;
    }
    const b = e.target.closest('[data-spa]');
    if (!b) return;
    e.stopPropagation();
    const a = b.dataset.spa;
    if (a === 'prices') openPrices();
    else if (a === 'template') downloadTemplate();
    else if (a === 'xlsx' || a === 'csv') specSave(a);
  });
  root.addEventListener('keydown', e => {
    const h3 = e.target.closest && e.target.closest('.spsec');
    if (h3 && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      fold(h3);
    }
  });
  root.addEventListener('input', e => {
    if (!e.target.matches || !e.target.matches('#spFind')) return;
    const q = e.target.value.trim().toLowerCase();
    root.querySelectorAll('table.sp tbody tr[data-ri]').forEach(tr => {
      tr.hidden = !!q && !tr.textContent.toLowerCase().includes(q);
    });
  });
}
