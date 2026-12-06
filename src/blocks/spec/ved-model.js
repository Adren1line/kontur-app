/**
 * blocks/spec/ved-model
 *
 * «Ведомость» — the named, configured, LIVE table of the project (S.x.ved). The content is never stored: it is computed from the model by a
 * source of the registry (`vedSource`), the document keeps only the settings (columns, filter, grouping, sorting, totals, style, split).
 *
 *  • Registry: `vedSource(id, { cat, name, hint, cols, rows(ctx), filters, defaults, gost })` — a new table is a new record, not a change of the window.
 *    A column: { key, title, kind 't'|'n'|'i', dec, w (relative width), al 'l'|'c'|'r', agg 'sum', def (on by default) }.
 *    `rows(ctx)` returns plain objects keyed by the columns; the attributes `lv` (этаж), `room`, `sec`, `sys`, `grp`, `layer` serve the filter,
 *    `ids` — the elements of the row. ctx: { ents, q(type), lvOf(e), roomAt(p) } — it is filled inside `specAllLevels` (all levels).
 *  • Object: { id, name, src, cols [{key, title?, w?, al?, dec?}] (the ENABLED columns in order), filter {lv, room, sec, sys, grp, layer, q},
 *    group {by, sub}, sort {by, dir}, totals, num (positions), style {ts, fs, rh, head, grid, title}, split {rep} }.
 *  • `vedCompute(v)` — lines of the table (cached by the document version and the settings); `vedPartLayout` — a part of it on a sheet
 *    (wrapping by the height of the item, the header repeats, «Продолжение ведомости …»); `vedMatrix`, `vedCsv`, `vedXlsx` — export.
 * Writers (`vedAdd`, `vedPatch`, `vedDup`, `vedDel`, `vedReset`) only change S.x.ved; the caller does pushUndo / changed.
 */
import { S, documentState } from '../../core/document.js';
import { query } from '../../core/query.js';
import { csvWrite, xlsxWrite } from './spec-xlsx.js';

/** Categories of the sources, in the order of the tree. */
export const VED_CATS = [
  ['arch', 'Архитектура'],
  ['fin', 'Отделка и материалы'],
  ['frame', 'Каркасы и ГКЛ'],
  ['el', 'Электрика'],
  ['low', 'Слаботочка и сеть'],
  ['water', 'Водоснабжение'],
  ['sewer', 'Канализация'],
  ['heat', 'Отопление'],
  ['vent', 'Вентиляция и кондиционирование'],
  ['furn', 'Мебель и кухни'],
  ['equip', 'Оборудование и сантехприборы'],
  ['sum', 'Сводные']
];
/** Row attributes the filter can use: key → title. */
export const VED_FILTERS = {
  lv: 'Этаж',
  room: 'Помещение',
  sec: 'Раздел',
  sys: 'Система',
  grp: 'Группа',
  layer: 'Слой'
};

/** The passes over the levels, set by spec.js (a lower block does not import the building): { all(fn) — fn over all levels, rooms() — the floor zones [{ n, lv, pts }] of the entities in S.ents (the building block) }. */
const vedHostFns = {
  all: fn => fn(),
  lv: () => (S.x.lv && S.x.lv.list && S.x.lv.list.length ? S.x.lv : { list: [{ id: 1, n: 'Этаж 1' }], cur: 1 }),
  rooms: () => []
};
/** Sets the passes over the levels (called by spec.js). */
export function vedHost(h) {
  Object.assign(vedHostFns, h);
}
const VSRC = new Map();
/**
 * Registers a source of ведомости (see the header). A source of the same id is replaced.
 * @param {string} id
 * @param {{cat:string,name:string,hint?:string,cols:object[],rows:(ctx:object)=>object[],filters?:string[],defaults?:object,gost?:string}} def
 */
export function vedSource(id, def) {
  VSRC.set(id, { filters: [], defaults: {}, ...def, id });
  VROWS.clear();
  VCC.clear();
}
/** All sources in the order of the categories, then of the registration. */
export function vedSources() {
  const o = VED_CATS.map(c => c[0]);
  return [...VSRC.values()].sort((a, b) => o.indexOf(a.cat) - o.indexOf(b.cat));
}
/** A source by id or undefined. */
export const vedSourceById = id => VSRC.get(id);

/* ------------------------------------------------------------------ the rows of a source (cached by the version of the document) */
const VROWS = new Map();
let vedBump = 0;
/** The version of the document without the bumps made by our own passes over the levels. */
/** The version of the document at the start of the running pass over the levels (a key for what the sources share). */
let vedOuter = -1;
/** Version of the pass in progress (shared priced rows), -1 outside a pass. */
export const vedPassVer = () => vedOuter;
/** Document version without own bumps: the cache key. */
const vedVer = () => documentState.docVer - vedBump;
/** Point in a polygon (even–odd). */
function vedInPoly(p, pts) {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i],
      b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}
/** Area of a polygon, m². */
const vedPolyA = pts => {
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
  return Math.abs(s) / 2;
};
/** Context of `rows(ctx)`: the entities of all levels, the level and the room of an element. */
function makeCtx() {
  const L = vedHostFns.lv();
  const lvn = id => (L.list.find(l => l.id === id) || L.list[0] || { n: '' }).n;
  let rooms = null;
  const lvOf = e => lvn(e.__lv != null ? e.__lv : L.cur);
  return {
    ents: S.ents,
    q: (t, k) => query(t, k || null, S.ents),
    lvOf,
    /** Name of the smallest room (floor zone) that holds the point p on the level of the element e (the level is optional). */
    roomAt(p, e) {
      if (!p) return '';
      if (!rooms)
        rooms = vedHostFns
          .rooms()
          .filter(x => x.pts && x.pts.length > 2)
          .map(x => ({ ...x, a: vedPolyA(x.pts) }))
          .sort((a, b) => a.a - b.a);
      const lv = e && e.__lv != null ? e.__lv : L.cur;
      const r = rooms.find(z => z.lv === lv && vedInPoly(p, z.pts));
      return r ? r.n : '';
    }
  };
}
/** Rows of a source for the current document (computed once per version of the document). */
function vedRows(id) {
  const src = VSRC.get(id);
  if (!src) return [];
  const ver = vedVer();
  const hit = VROWS.get(id);
  if (hit && hit.ver === ver) return hit.rows;
  const b0 = documentState.docVer;
  vedOuter = ver;
  let rows = [];
  try {
    rows = vedHostFns.all(() => src.rows(makeCtx())) || [];
  } catch (err) {
    rows = [];
  } finally {
    vedBump += documentState.docVer - b0;
  }
  VROWS.set(id, { ver: vedVer(), rows });
  return rows;
}
/** Distinct values of a row attribute of a source (for the lists of the filter), sorted. */
export function vedOptions(id, attr) {
  const s = new Set();
  for (const r of vedRows(id)) if (r[attr] != null && r[attr] !== '') s.add(String(r[attr]));
  return [...s].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
}

/* ------------------------------------------------------------------ the objects in the document */
/** The list of ведомостей of the project (a project without them gives an empty list and is not changed). */
export const vedList = () => (S.x && S.x.ved && S.x.ved.items) || [];
/** A ведомость by id. */
export const vedById = id => vedList().find(v => v.id === id) || null;
/** The stored list of ведомости (S.x.ved), created on demand. */
const vedStore = () => {
  if (!S.x.ved || !Array.isArray(S.x.ved.items)) S.x.ved = { seq: 0, items: [] };
  return S.x.ved;
};
/** Default settings of a source. */
function vedDefaults(src) {
  const d = src.defaults || {};
  return {
    cols: src.cols.filter(c => c.def !== false).map(c => ({ key: c.key })),
    filter: {},
    group: { by: (d.group && d.group.by) || '', sub: d.group ? d.group.sub !== false : true },
    sort: { by: (d.sort && d.sort.by) || '', dir: (d.sort && d.sort.dir) || 1 },
    totals: d.totals !== false,
    num: d.num !== false,
    style: { ts: 'proj', fs: 2.5, rh: 0, head: true, grid: true, title: true },
    split: { rep: true }
  };
}
/** A ведомость of a source that is not stored (the template: the defaults of the source), id «tpl:<source>»; null for an unknown source. */
export function vedDraft(srcId) {
  const src = VSRC.get(srcId);
  return src ? { id: 'tpl:' + srcId, name: src.name, src: srcId, ...vedDefaults(src) } : null;
}
/** New ведомость from a source (the settings are the defaults of the source). Returns it. */
export function vedAdd(srcId, o = {}) {
  const src = VSRC.get(srcId);
  if (!src) return null;
  const st = vedStore();
  st.seq++;
  const v = { id: 'v' + st.seq, name: o.name || src.name, src: srcId, ...vedDefaults(src) };
  st.items.push(v);
  return v;
}
/** Sets fields of a ведомость (a shallow merge of the given keys; objects `filter`, `group`, `sort`, `style`, `split` are merged one level deep). */
export function vedPatch(id, patch) {
  const v = vedById(id);
  if (!v) return null;
  for (const k of Object.keys(patch)) {
    const x = patch[k];
    if (['filter', 'group', 'sort', 'style', 'split'].includes(k) && x && typeof x === 'object')
      v[k] = { ...(v[k] || {}), ...x };
    else v[k] = x;
  }
  VCC.clear();
  return v;
}
/** A copy of a ведомость with the name «… (копия)». */
export function vedDup(id) {
  const v = vedById(id);
  if (!v) return null;
  const st = vedStore();
  st.seq++;
  const c = JSON.parse(JSON.stringify(v));
  c.id = 'v' + st.seq;
  c.name = v.name + ' (копия)';
  st.items.push(c);
  return c;
}
/** Deletes a ведомость. */
export function vedDel(id) {
  const st = S.x && S.x.ved;
  if (!st) return false;
  const n = st.items.length;
  st.items = st.items.filter(v => v.id !== id);
  VCC.clear();
  return st.items.length < n;
}
/** Returns the settings of a ведомость to the defaults of its source (the name stays). */
export function vedReset(id) {
  const v = vedById(id),
    src = v && VSRC.get(v.src);
  if (!src) return null;
  Object.assign(v, vedDefaults(src));
  VCC.clear();
  return v;
}

/* ------------------------------------------------------------------ the table */
const VPOS = { key: '#', title: 'Поз.', kind: 'i', w: 7, al: 'c' };
/** Resolved columns of a ведомость: the enabled columns of the source in the order of the settings with the overrides (title, width, align, decimals). */
function vedCols(v, src) {
  const by = new Map(src.cols.map(c => [c.key, c]));
  const out = [];
  for (const o of v.cols || []) {
    const c = by.get(o.key);
    if (!c) continue;
    out.push({
      ...c,
      title: o.title != null && o.title !== '' ? o.title : c.title,
      w: +o.w > 0 ? +o.w : c.w || 20,
      fixed: +o.w > 0,
      al: o.al || c.al || (c.kind === 'n' || c.kind === 'i' ? 'r' : 'l'),
      dec: o.dec != null && o.dec !== '' ? +o.dec : c.dec
    });
  }
  return out;
}
/**
 * The descriptor of the symbol of an element for the legend column (kind `sym`): a copy of the element without the place and the links, drawn by the code of the
 * plan at the origin (views/ved-symbol → view2d/symbol-ops). Data only: the row keeps no picture.
 */
export function vedSymEnt(e) {
  const skip = new Set(['id', 'p', 'rot', 'host', 'ht', 'hs', 'z', 'pts', 'from', 'to', 'layer', 'name']);
  const c = {};
  for (const [k, v] of Object.entries(e || {}))
    if (
      !skip.has(k) &&
      !k.startsWith('_') &&
      v != null &&
      (typeof v !== 'object' || ['lc', 'blk', 'size', 'eo', 'cfg'].includes(k))
    )
      c[k] = v;
  return { k: 'ent', e: c };
}
/** The descriptor of the symbol of a line (a sample of the colour and of the dashes of a cable, a pipe or a duct). */
export const vedSymLine = (col, dash, mm) => ({
  k: 'line',
  col: String(col || '#888'),
  dash: dash || null,
  mm: mm || 0.6
});
/** Contributors of the legend (a block adds the symbols of what it draws): { sec (the key of the section), name (its title), fn(ctx) → rows { name, sym, lv } }. */
const VLEG = [];
/**
 * Registers what a block adds to the legend of the project («Условные обозначения»): fn(ctx) returns the rows { name, sym, lv } — a symbol and its name,
 * one row for a kind (and a level). The sources `legend-el` (electrical sections) and `legend-all` (all) collect them.
 */
export function vedLegend(sec, name, fn) {
  VLEG.push({ sec, name, fn });
}
/** Rows of the legend of the sections (all when `secs` is empty). */
export function vedLegendRows(ctx, secs) {
  const out = [];
  for (const L of VLEG)
    if (!secs || secs.includes(L.sec))
      for (const r of L.fn(ctx)) if (r && r.sym) out.push({ ...r, sec: L.name, ids: r.ids || [] });
  return out;
}
/** The descriptor of a colour sample (a finish). */
export const vedSymSwatch = col => ({ k: 'swatch', col: String(col || '#bbb') });
/** The descriptor of a mark (a letter or a short text). */
export const vedSymMark = text => ({ k: 'mark', text: String(text || '') });
/** A number from a cell text (NaN when none). */
const vedNum = x =>
  typeof x === 'number' && isFinite(x) ? x : x === '' || x == null ? null : isFinite(+x) ? +x : null;
/** A value of a cell as text: numbers with the decimal comma and the given decimals; text as is. */
function vedFmt(val, c) {
  if (c.kind === 'sym') return '';
  if (val == null || val === '') return '';
  if (c.kind === 'n' || c.kind === 'i') {
    const x = vedNum(val);
    if (x == null) return String(val);
    const d = c.kind === 'i' && c.dec == null ? 0 : c.dec != null ? c.dec : 2;
    const k = Math.pow(10, d);
    return String(Math.round(x * k) / k).replace('.', ',');
  }
  return String(val);
}
const VCC = new Map();
/** Compare two cell values: numbers by value, text by locale. */
const vedCmp = (a, b) => {
  const x = vedNum(a),
    y = vedNum(b);
  if (x != null && y != null && typeof a !== 'string') return x - y;
  return String(a ?? '').localeCompare(String(b ?? ''), 'ru', { numeric: true });
};
/**
 * The lines of a ведомость: { src, cols (with the positions column first when `num`), lines: [{t:'r'|'g'|'s'|'T', cells:[text], raw, ids, text?}], n (rows), total (rows of the source), err }.
 * 'g' — header of a group (text), 'r' — a row, 's' — subtotal of a group, 'T' — the total. Cached by the version of the document and the settings.
 */
export function vedCompute(v) {
  const src = v && VSRC.get(v.src);
  if (!src) return { src: null, cols: [], lines: [], n: 0, total: 0, err: 'Источник ведомости не найден' };
  const key = vedVer() + '|' + JSON.stringify({ ...v, name: 0, id: 0 });
  const hit = VCC.get(v.id);
  if (hit && hit.key === key) return hit.res;
  let all = vedRows(src.id);
  if (src.unique) {
    const seen = new Set();
    all = all.filter(r => {
      const k = src.unique.map(c => String(r[c] ?? '')).join('|');
      return seen.has(k) ? false : (seen.add(k), true);
    });
  }
  const F = v.filter || {};
  const q = (F.q || '').trim().toLowerCase();
  let rows = all.filter(r => {
    for (const a of Object.keys(VED_FILTERS)) if (F[a] && String(r[a] ?? '') !== String(F[a])) return false;
    if (
      q &&
      !src.cols.some(
        c =>
          c.kind !== 'sym' &&
          String(r[c.key] ?? '')
            .toLowerCase()
            .includes(q)
      )
    )
      return false;
    return true;
  });
  const cols = vedCols(v, src);
  const sk = v.sort && v.sort.by && src.cols.some(c => c.key === v.sort.by) ? v.sort : null;
  const gk = v.group && v.group.by && src.cols.some(c => c.key === v.group.by) ? v.group.by : '';
  const ord = rows.map((r, i) => [r, i]);
  ord.sort((a, b) => {
    if (gk) {
      const g = vedCmp(a[0][gk], b[0][gk]);
      if (g) return g;
    }
    if (sk) {
      const s = vedCmp(a[0][sk.by], b[0][sk.by]) * (sk.dir < 0 ? -1 : 1);
      if (s) return s;
    }
    return a[1] - b[1];
  });
  rows = ord.map(x => x[0]);
  const withNum = v.num !== false;
  const outCols = withNum ? [{ ...VPOS }, ...cols] : cols;
  const off = withNum ? 1 : 0;
  const sums = cs => cs.map(c => (c.agg === 'sum' ? 0 : null));
  const addTo = (acc, r) =>
    cols.forEach((c, i) => c.agg === 'sum' && acc[i] != null && (acc[i] += vedNum(r[c.key]) || 0));
  const sumCells = (acc, label) => {
    const cells = outCols.map(() => '');
    cols.forEach((c, i) => {
      if (acc[i] != null) cells[i + off] = vedFmt(acc[i], c);
    });
    const li = cols.findIndex(c => c.kind === 't' || !c.kind);
    cells[li >= 0 ? li + off : 0] = label;
    return cells;
  };
  const lines = [];
  let pos = 0,
    gacc = null,
    gval,
    gn = 0;
  const tacc = sums(cols);
  const closeGroup = () => {
    if (gacc && v.group && v.group.sub !== false && cols.some(c => c.agg === 'sum'))
      lines.push({ t: 's', cells: sumCells(gacc, 'Итого: ' + (gval === '' || gval == null ? '—' : gval)), n: gn });
    gacc = null;
  };
  for (const r of rows) {
    if (gk && (gacc === null || vedCmp(r[gk], gval) !== 0 || String(r[gk]) !== String(gval))) {
      closeGroup();
      gval = r[gk];
      gn = 0;
      gacc = sums(cols);
      const c = src.cols.find(x => x.key === gk);
      lines.push({ t: 'g', text: `${c.title}: ${gval === '' || gval == null ? '—' : vedFmt(gval, c)}` });
    }
    pos++;
    gn++;
    if (gacc) addTo(gacc, r);
    addTo(tacc, r);
    const cells = cols.map(c => vedFmt(r[c.key], c));
    if (withNum) cells.unshift(String(pos));
    const sy = cols.map(c => (c.kind === 'sym' && r[c.key] ? r[c.key] : null));
    if (withNum) sy.unshift(null);
    lines.push({ t: 'r', cells, raw: cols.map(c => r[c.key]), ids: r.ids || [], sy: sy.some(Boolean) ? sy : null });
  }
  closeGroup();
  if (v.totals !== false && rows.length && cols.some(c => c.agg === 'sum'))
    lines.push({ t: 'T', cells: sumCells(tacc, 'Итого') });
  const res = { src, cols: outCols, lines, n: rows.length, total: all.length, err: '' };
  VCC.set(v.id, { key, res });
  return res;
}

/* ------------------------------------------------------------------ a part of the table on a sheet */
/** Smallest text height on a sheet, mm (a smaller one is not given). */
const VED_MIN_FS = 1.8;
/** Padding of a cell, mm. */
const VED_PAD = 0.8;
/** Estimated width of a character, mm, at the text height fs (digits are wider). */
const vedCw = (fs, num) => fs * (num ? 0.56 : 0.5);
/** Splits a text into lines of at most cap characters, by words (a longer word is cut). */
function vedWrap(text, cap) {
  const s = String(text ?? '');
  if (s.length <= cap) return [s];
  const out = [];
  let cur = '';
  for (let w of s.split(/\s+/)) {
    while (w.length > cap) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
      out.push(w.slice(0, cap));
      w = w.slice(cap);
    }
    if (!w) continue;
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= cap) cur += ' ' + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}
/** The style of a ведомость on a sheet with the defaults: text height (not less than VED_MIN_FS), line height (1.7 of the text when not set). */
function vedStyleOf(v) {
  const st = { fs: 2.5, rh: 0, head: true, grid: true, title: true, ...(v.style || {}) };
  const fs = Math.max(VED_MIN_FS, +st.fs || 2.5);
  const rh = +st.rh > 0 ? Math.max(fs * 1.2, +st.rh) : Math.round(fs * 1.7 * 100) / 100;
  return { ...st, fs, rh };
}
/**
 * Natural widths of the columns, mm, at the text height fs: by the content (the longest word of a column and of its header at least; a long text
 * wraps to 3 lines at most within 60 mm); a width set by the owner (`fixed`) is kept (weight × 0.9 mm).
 */
function vedNatural(R, fs) {
  if (R.nat && R.nat.fs === fs) return R.nat.w;
  const pad = VED_PAD * 2;
  const w = R.cols.map((c, ci) => {
    const num = c.kind === 'n' || c.kind === 'i';
    if (c.fixed) return Math.max(6, (c.w || 20) * 0.9);
    if (c.kind === 'sym') return Math.max(11, Math.round(fs * 4.6 * 10) / 10);
    const cw = vedCw(fs, num);
    const lens = [];
    let word = 0;
    for (const l of R.lines) {
      if (!l.cells) continue;
      const t = String(l.cells[ci] ?? '');
      lens.push(t.length);
      if (!num) for (const x of t.split(/\s+/)) word = Math.max(word, x.length);
    }
    for (const x of String(c.title || '').split(/\s+/)) word = Math.max(word, Math.ceil(x.length * 1.1));
    lens.sort((a, b) => a - b);
    const mx = lens.length ? lens[lens.length - 1] : 0;
    const p90 = lens.length ? lens[Math.floor(0.9 * (lens.length - 1))] : 0;
    let chars = num ? mx : Math.max(p90, Math.ceil(mx / 3));
    if (!num) chars = Math.min(chars, Math.floor(60 / cw));
    chars = Math.max(chars, word, 3);
    return Math.max(7, Math.round((chars * cw + pad) * 10) / 10);
  });
  R.nat = { fs, w };
  return w;
}
/** Natural width of the table of a ведомость, mm (the sum of the columns): the width of an item of a part. */
export function vedNatWidth(v) {
  const R = vedCompute(v);
  if (!R.cols.length) return 100;
  return Math.ceil(vedNatural(R, vedStyleOf(v).fs).reduce((a, b) => a + b, 0));
}
/** Height of the item that holds all the lines of the ведомость in the width w (the title, the header and the rows), mm. */
export function vedTotalH(v, w) {
  const Ly = vedPartLayout(v, [[w, 1e6]], 0);
  const last = Ly.lines[Ly.lines.length - 1];
  return Math.ceil((last ? last.y + last.h : Ly.titleH + Ly.headH) + 1);
}
/** The least height of an item that is worth a part: the title, the header and 10 rows (or all of them when fewer), mm. */
export function vedMinH(v, w) {
  const Ly = vedPartLayout(v, [[w, 1e6]], 0);
  const L = Ly.lines;
  return Math.ceil(
    L.length ? L[Math.min(9, L.length - 1)].y + L[Math.min(9, L.length - 1)].h + 1 : Ly.titleH + Ly.headH + Ly.rh
  );
}
/**
 * Layout of the part k of a ведомость in an item of w × h mm (relative coordinates, y down): { title, titleH, headH, rh, fs, cols [{x, w, al, title, hl}],
 * lines [{t, y, h, cells, wr (the cell text by lines) | text}], rest (lines after this part), more (the parts that are needed in all), grid, natW }.
 * The columns are the natural widths scaled to w; a long text wraps by words (the row grows), the header wraps too. `sizes` — [w, h] of the items
 * of the parts 0…k: a part holds as many rows as its height allows, a group header never ends a part.
 * @param {object} v
 * @param {Array<[number,number]>} sizes
 * @param {number} k
 */
export function vedPartLayout(v, sizes, k) {
  const R = vedCompute(v);
  const st = vedStyleOf(v);
  const { fs, rh } = st;
  const lh = fs * 1.2,
    pad = rh - lh;
  const rep = !v.split || v.split.rep !== false;
  const titleH = st.title !== false ? Math.round(fs * 2.6 * 10) / 10 : 0;
  const nat = vedNatural(R, fs);
  const natSum = nat.reduce((a, b) => a + b, 0) || 1;
  const sizeAt = i => sizes[Math.min(i, sizes.length - 1)] || [150, 100];
  const L = R.lines;
  const colsFor = w => {
    let x = 0;
    return R.cols.map((c, i) => {
      const cw = (w * nat[i]) / natSum;
      const o = {
        x,
        w: cw,
        al: c.kind === 'sym' ? 'c' : c.al || 'l',
        title: c.title,
        kind: c.kind,
        num: c.kind === 'n' || c.kind === 'i'
      };
      o.cap = Math.max(1, Math.floor((cw - VED_PAD * 2) / vedCw(fs, false)));
      o.hl = vedWrap(c.title, Math.max(1, Math.floor((cw - VED_PAD * 2) / (fs * 0.55))));
      x += cw;
      return o;
    });
  };
  const headOf = cols => (st.head === false ? 0 : Math.max(rh, Math.max(...cols.map(c => c.hl.length), 1) * lh + pad));
  const rowOf = (ln, cols) => {
    if (ln.t === 'g') return { h: rh, wr: null };
    const wr = ln.cells.map((t, i) =>
      cols[i].num || cols[i].kind === 'sym' ? [String(t ?? '')] : vedWrap(t, cols[i].cap).slice(0, 6)
    );
    const nl = Math.max(1, ...wr.map(a => a.length));
    // a row with a symbol is as tall as the symbol needs
    return { h: Math.max(nl === 1 ? rh : nl * lh + pad, ln.sy ? Math.round(fs * 2.4 * 100) / 100 : 0), wr };
  };
  // the rows of every part up to k (every part has its own width and height)
  let from = 0,
    end = 0,
    cols = null,
    hh = 0,
    rows = [];
  const flow = i => {
    const [w, h] = sizeAt(i);
    cols = colsFor(w);
    hh = i === 0 || rep ? headOf(cols) : 0;
    let y = titleH + hh;
    rows = [];
    let e = from;
    while (e < L.length) {
      const r = rowOf(L[e], cols);
      if (e > from && y + r.h > h - 0.5) break;
      rows.push({ ...r, y });
      y += r.h;
      e++;
    }
    while (e < L.length && e > from + 1 && L[e - 1].t === 'g') {
      e--;
      rows.pop();
    }
    end = e;
  };
  for (let i = 0; i <= k; i++) {
    flow(i);
    if (i < k) from = Math.min(end, L.length);
  }
  const lines = [];
  for (let i = from; i < end; i++)
    lines.push({ ...L[i], y: rows[i - from].y, h: rows[i - from].h, wr: rows[i - from].wr });
  // the parts that are needed in all (the last known size repeats)
  const keep = { from, end, cols, hh, rows };
  let parts = 1;
  from = 0;
  for (let i = 0; i < 200; i++) {
    flow(i);
    parts = i + 1;
    if (end >= L.length) break;
    from = end;
  }
  ({ from, end, cols, hh, rows } = keep);
  return {
    title: k === 0 ? v.name : `Продолжение ведомости «${v.name}»`,
    titleH,
    headH: hh,
    rh,
    cols,
    lines,
    rest: Math.max(0, L.length - end),
    more: parts,
    grid: st.grid !== false,
    fs,
    natW: Math.ceil(natSum),
    err: R.err,
    empty: from >= L.length && k > 0
  };
}

/* ------------------------------------------------------------------ export */
/** The table as a matrix of text (header, lines): what the CSV carries. */
function vedMatrix(v) {
  const R = vedCompute(v);
  const keep = R.cols.map(c => c.kind !== 'sym');
  const out = [R.cols.filter((c, i) => keep[i]).map(c => c.title)];
  for (const l of R.lines) {
    if (l.t === 'g')
      out.push([
        l.text,
        ...R.cols
          .filter((c, i) => keep[i])
          .slice(1)
          .map(() => '')
      ]);
    else out.push(l.cells.filter((c, i) => keep[i]));
  }
  return out;
}
/** The text of a CSV file (`;` delimiter, BOM) of a ведомость. */
export const vedCsv = v => csvWrite(vedMatrix(v));
/** The bytes of an .xlsx file of a ведомость: the numbers are numbers, the totals are bold. */
export function vedXlsx(v) {
  const R = vedCompute(v);
  const rows = [R.cols.map(c => ({ v: c.title, s: 'h' }))];
  for (const l of R.lines) {
    if (l.t === 'g') rows.push([{ v: l.text, s: 'b' }]);
    else
      rows.push(
        l.cells.map((t, i) => {
          const c = R.cols[i];
          const raw = l.t === 'r' ? l.raw[i - (R.cols[0].key === '#' ? 1 : 0)] : null;
          const x =
            l.t === 'r'
              ? vedNum(raw)
              : (c.kind === 'n' || c.kind === 'i') && t !== ''
                ? vedNum(t.replace(',', '.'))
                : null;
          if (x != null && (c.kind === 'n' || c.kind === 'i') && typeof raw !== 'string')
            return { v: x, s: l.t === 'r' ? 'q' : 'b' };
          return l.t === 'r' ? (t === '' ? null : t) : t === '' ? null : { v: t, s: 'b' };
        })
      );
  }
  const name = String(v.name || 'Ведомость')
    .replace(/[\\/?*[\]:]/g, ' ')
    .slice(0, 31);
  const keep = R.cols.map(c => c.kind !== 'sym');
  const rows2 = rows.map(r => (r.length === 1 ? r : r.filter((c, i) => keep[i])));
  return xlsxWrite({
    name,
    cols: R.cols.filter((c, i) => keep[i]).map(c => Math.max(6, Math.round((c.w || 20) * 0.9))),
    freeze: true,
    rows: rows2
  });
}
