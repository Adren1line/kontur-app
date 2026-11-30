import { specAllLevels } from '../building/slabs/levels.js';
import { esc } from '../uikit/dom.js';
import { log } from '../uikit/messages.js';
import { selChanged } from '../view2d/picking.js';
import { setView } from '../view3d/build.js';
import { S, visible } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { fmtMoney } from '../../core/geom.js';
import { selSet } from '../../core/model-api.js';
import { XT } from '../../core/xt.js';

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

/* specification */
function renderSpecLevel() {
  const { T, priced: pricedTables } = gather(false);
  const tbl = (title, rs, priced) => {
    let total = 0;
    if (priced)
      rs.forEach(r => {
        if (r.price != null) total += r.price * r.q;
      });
    return rs.length
      ? `<h3>${esc(title)}</h3><div class="tblwrap"><table class="sp"><thead><tr><th>Наименование</th>${priced ? '<th>Артикул</th>' : ''}<th style="text-align:right">Кол-во</th><th>Ед.</th>${priced ? '<th style="text-align:right">Цена</th><th style="text-align:right">Сумма</th>' : ''}</tr></thead><tbody>${rs.map(r => `<tr data-ids="${esc((r.ids || []).join(','))}"><td>${esc(r.name)}</td>${priced ? `<td data-l="Артикул">${esc(r.art)}</td>` : ''}<td class="n">${['шт', 'уп', 'л', 'компл'].includes(r.u) ? Math.round(r.q) : q2(r.q).toFixed(2)}</td><td>${esc(r.u)}</td>${priced ? `<td class="n" data-l="Цена">${r.price != null ? fmtMoney(r.price) : '—'}</td><td class="n" data-l="Сумма">${r.price != null ? fmtMoney(r.price * r.q) : '—'}</td>` : ''}</tr>`).join('')}${priced ? `<tr class="tot"><td colspan="5">Итого по позициям с ценой</td><td class="n">${fmtMoney(total)}</td></tr>` : ''}</tbody></table></div>`
      : '';
  };
  $('#spec').innerHTML =
    `<h2>Спецификация проекта</h2><p class="sub">Собирается из модели автоматически. Площади стен — за вычетом проёмов; материалы Кнауф — по нормам расхода на 1 м²; кабель — с опусками к устройствам и запасом на подключение; воздуховоды — с опусками к решёткам. Щелчок по строке выделяет элементы на плане.</p>` +
      T.map(([t, r]) => tbl(t, r, false)).join('') +
      pricedTables.map(t => tbl(t.s.title, t.rows, true)).join('') || '<p>В проекте пока нет элементов.</p>';
}

/** Specification tab: all levels of the project. */
export function renderSpec() {
  return specAllLevels(() => renderSpecLevel());
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initSpec() {
  $('#spec').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-ids]');
    if (!tr || !tr.dataset.ids) return;
    selSet(tr.dataset.ids.split(',').map(Number));
    selChanged();
    setView('plan');
    log('Элементы строки выделены на плане');
  });
}

