/**
 * docs/spec.js
 *
 * Specification (bill of quantities) of the whole project, across levels; the Specification tab.
 *
 * The module is a framework: it assembles, sorts, totals and prints; the tables are contributed by the blocks with
 * specSection(id, { order, title, collect(ctx), priced, sort }). A section is one of
 *  • a table: `collect(ctx)` returns the rows, `title` is the heading, `order` the position (base tables 10–99, the priced
 *    tables 10000 and up come last);
 *  • a filler: `collect(ctx)` puts rows through ctx.put(title, key, {name, u}, row => …) and returns nothing; `title` (optional)
 *    fixes the position of that table among the filled ones, `order` is the order in which the fillers run;
 *  • a position only: `title` + `order` without `collect` — the rows come from XT[type].spec(e, put) of the element types.
 * Tables that are filled through put() and have no position come after the positioned ones, in the order of their first row.
 * Run order: the sections with order < 100 (the base tables), then XT[type].spec of the elements, then the rest by order.
 * ctx: ents (visible elements), put(sectionOrBucket, key, init, f), bucket(), rows(bucket), q2(v), memo(key, fn).
 * A row {name, u, q, ids, base?, A?}: ids are the elements to select on the plan; base: true joins the row to the base table of
 * the same title (a slab — «Конструкции», a duct — «Вентиляция»); A adds the area to the name.
 */
import { S, uiHooks, visible } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { selSet } from '../../core/model-api.js';
import { XT } from '../../core/xt.js';
import { specAllLevels } from '../building/index.js';
import { log } from '../uikit/index.js';
import { selChanged } from '../view2d/index.js';
import { setView } from '../view3d/index.js';
import { priceApply, priceLoad, priceState } from './spec-prices.js';
import {
  hasThumb,
  initSpecTable,
  specTableAfter,
  specTableHtml,
  specThumb,
  specThumbLevels,
  specThumbPlans
} from './spec-table.js';
import { vedHost } from './ved-model.js';

vedHost({ all: specAllLevels });

/** Order from which the rows put by the element types (XT[type].spec) are collected. */
const XT_ORDER = 100;
/** Position of a filled table whose title no section has fixed. */
const FREE_ORDER = 5000;
const SECTIONS = [];

/**
 * Registers a section of the specification (see the header). The same id replaces the earlier section.
 * @param {string} id
 * @param {{order:number, title?:string, collect?:(ctx:object)=>(object[]|void), priced?:boolean, sort?:(a:object,b:object)=>number}} o
 */
export function specSection(id, o) {
  const i = SECTIONS.findIndex(s => s.id === id);
  if (i >= 0) SECTIONS.splice(i, 1);
  SECTIONS.push({ id, ...o });
  SECTIONS.sort((a, b) => a.order - b.order);
}

const q2 = v => Math.round(v * 100) / 100;

/**
 * Runs the sections over the visible elements and assembles the tables:
 * { T: base tables [title, rows] with the base rows joined in and the filled tables after them, xs: the filled tables as they were put,
 * priced: [{s, rows}] }. onlyFilled skips the sections that return their rows (the base and the priced tables).
 */
function gather(onlyFilled) {
  const filled = new Map(); // title -> rows put by the sections and by the element types
  const put = (m, k, init, f) => {
    if (typeof m === 'string') {
      if (!filled.has(m)) filled.set(m, new Map());
      m = filled.get(m);
    }
    if (!m.has(k)) m.set(k, { ...init, q: 0, ids: [] });
    const r = m.get(k);
    f(r);
    return r;
  };
  const memo = new Map();
  const ctx = {
    ents: S.ents.filter(e => visible(e)),
    put,
    bucket: () => new Map(),
    rows: m => [...m.values()],
    q2,
    memo: (k, fn) => {
      if (!memo.has(k)) memo.set(k, fn());
      return memo.get(k);
    }
  };
  const tables = [],
    pricedTables = [],
    pos = new Map();
  const xtPass = () => {
    for (const e of ctx.ents) {
      const X = XT[e.type];
      if (X && X.spec) X.spec(e, put);
    }
  };
  let xtDone = false;
  for (const s of SECTIONS) {
    if (onlyFilled && (s.order < XT_ORDER || s.priced)) continue;
    if (!xtDone && s.order >= XT_ORDER) {
      xtPass();
      xtDone = true;
    }
    const res = s.collect && s.collect(ctx);
    if (Array.isArray(res)) (s.priced ? pricedTables : tables).push({ s, rows: s.sort ? res.sort(s.sort) : res });
    else if (s.title) pos.set(s.title, s.order);
  }
  if (!xtDone) xtPass();
  const T = tables.map(t => [t.s.title, t.rows]);
  const at = t => (pos.has(t) ? pos.get(t) : FREE_ORDER);
  // rows of the types that belong to the tables above (a slab — «Конструкции», a duct — «Вентиляция») carry base: true:
  // they join those tables (ducts with the surface area in the name, before the fittings); the rest are separate tables
  const xs = [...filled.entries()].map(([t, m]) => [t, [...m.values()]]).sort((a, b) => at(a[0]) - at(b[0]));
  for (const [t, r] of xs) {
    const own = T.find(x => x[0] === t),
      base = r.filter(x => x.base),
      rest = r.filter(x => !x.base);
    if (own && base.length) {
      const named = [
        ...base.filter(x => x.A != null).map(x => ({ ...x, name: `${x.name} · ${q2(x.A)} м²` })),
        ...base.filter(x => x.A == null)
      ];
      own[1] = t === 'Вентиляция' ? [...named, ...own[1]] : [...own[1], ...named];
    }
    if (rest.length) T.push([t, rest]);
  }
  return { T, xs, priced: pricedTables };
}

/** The tables filled through put() (rows of the element types, panel, collector, colours …): [title, rows], in the display order. */
function xSpec() {
  return gather(true).xs;
}

/**
 * Flat rows of the tables of the current level set, in the display order: { sec (title), tbl (table number), name, art, u, unit, q, ids,
 * price / cur (the price the row carries from the catalogue of the program, or null), asset, lib, legacyPriced }.
 */
function levelRows() {
  const { T, priced: pricedTables } = gather(false);
  const out = [];
  let n = 0;
  const add = (sec, rs, legacy) => {
    n++;
    for (const r of rs)
      out.push({
        ...r,
        sec,
        tbl: n,
        name: r.name,
        art: r.art ? String(r.art) : '',
        u: r.u,
        unit: r.u,
        q: Number(r.q) || 0,
        ids: r.ids || [],
        price: r.price != null ? r.price : null,
        legacyPriced: !!legacy
      });
  };
  for (const [t, rs] of T) if (rs.length) add(t, rs, false);
  for (const t of pricedTables) if (t.rows.length) add(t.s.title, t.rows, true);
  return out;
}

/**
 * Rows of the specification of the whole project (all levels) with prices:
 * `[{ sec (section), name, art, unit, u, q, price (number or null), sum (number or null), cur, src (source of the price), thumb (data URL or null), ids }]`.
 * A row without a price has price = sum = null, cur = src = ''. `opt.thumbs === false` leaves thumb null without drawing (the view draws them lazily).
 * @param {{thumbs?:boolean}} [opt]
 */
export function specRowsPriced(opt) {
  return specAllLevels(() => pricedLevelRows(opt));
}
/** Rows of the current level set with prices (and the miniatures unless opt.thumbs === false). */
export function pricedLevelRows(opt) {
  const rows = priceApply(levelRows());
  const th = !opt || opt.thumbs !== false;
  specThumbPlans(rows);
  for (const r of rows) r.thumb = th && hasThumb(r) ? specThumb(r) || null : null;
  return rows;
}

/** Specification tab: all levels of the project. */
export function renderSpec() {
  return specAllLevels(() => {
    const rows = pricedLevelRows({ thumbs: false });
    $('#spec').innerHTML = specTableHtml(rows);
    specTableAfter($('#spec'));
  });
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initSpec() {
  specThumbLevels(specAllLevels);
  $('#spec').addEventListener('click', e => {
    if (e.target.closest('#specAlbumBtn')) return uiHooks.specAlbum ? uiHooks.specAlbum() : undefined;
    if (e.target.closest('[data-sphelp]')) return;
    const tr = e.target.closest('tr[data-ids]');
    if (!tr || !tr.dataset.ids) return;
    selSet(tr.dataset.ids.split(',').map(Number));
    selChanged();
    setView('plan');
    log('Элементы строки выделены на плане');
  });
  initSpecTable({ rows: () => specRowsPriced({ thumbs: false }), rerender: () => renderSpec() });
  // the saved price lists are read once; the view is redrawn when they are ready
  priceLoad().then(() => {
    if (priceState.lists.length && $('#stage') && $('#stage').classList.contains('v-spec')) renderSpec();
  });
}
