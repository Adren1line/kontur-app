/**
 * blocks/views/ved-ui
 *
 * The window «Ведомости» (command ВЕДОМОСТИ): on the left the tree of the categories with the search (the ready tables of the project and the templates
 * of the sources), in the middle the live preview, on the right the settings by sections: «Столбцы» (on / off, order by dragging, title, width, align,
 * decimals), «Отбор», «Группировка и итоги», «Сортировка», «Вид». Actions: из шаблона, дублировать, переименовать, удалить, сбросить, «На лист…», CSV / XLSX.
 * The data and the rules are blocks/spec/ved-model; the placement on a sheet is sheet-ui (vedToSheet).
 */
import { plural } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { defineTools } from '../commands/index.js';
import {
  VED_CATS,
  VED_FILTERS,
  vedAdd,
  vedById,
  vedCompute,
  vedDel,
  vedDraft,
  vedDup,
  vedList,
  vedOptions,
  vedPatch,
  vedReset,
  vedSave,
  vedSourceById,
  vedSources
} from '../spec/index.js';
import { esc, log, openWindow } from '../uikit/index.js';
import { proj } from './sheet-model.js';
import { vedSheetOpen, vedToSheet } from './sheet-ui.js';
import { vedSymSvg } from './ved-symbol.js';

/** State of the window (not saved): the selected ведомость or template, the search, the open section of the settings. */
const VU = { sel: null, q: '', tab: 'cols', win: null, drag: null };
const VU_TABS = [
  ['cols', 'Столбцы'],
  ['filter', 'Отбор'],
  ['group', 'Группы'],
  ['sort', 'Сортировка'],
  ['style', 'Вид']
];
/** Is the id the one of a template (not stored). */
const vuIsTpl = id => String(id || '').startsWith('tpl:');
/** The selected ведомость: a stored one or the draft of a template (null when nothing is selected). */
const vuCur = () => (!VU.sel ? null : vuIsTpl(VU.sel) ? vedDraft(VU.sel.slice(4)) : vedById(VU.sel));
/** The source of a ведомость. */
const vuSrcOf = v => (v ? vedSourceById(v.src) : null);
/** HTML of a list: attr — attributes, opts — [[value, title]], val — chosen. */
const vuSel = (attr, opts, val, extra = '') =>
  '<select ' +
  attr +
  ' ' +
  extra +
  '>' +
  opts
    .map(
      ([k, n]) =>
        `<option value="${esc(String(k))}"${String(k) === String(val ?? '') ? ' selected' : ''}>${esc(n)}</option>`
    )
    .join('') +
  '</select>';

/** HTML of the tree: categories with their ведомостями and templates; the search filters by the name and the hint. */
function vuTreeHtml() {
  const q = VU.q.trim().toLowerCase();
  const hit = (...t) =>
    !q ||
    t.some(x =>
      String(x || '')
        .toLowerCase()
        .includes(q)
    );
  let h = `<div class="vt-q"><input type="search" id="vtQ" placeholder="Поиск ведомости…" aria-label="Поиск ведомости" value="${esc(VU.q)}"></div><div class="vt-list" role="tree">`;
  let any = false;
  for (const [cid, cn] of VED_CATS) {
    const items = vedList().filter(v => (vedSourceById(v.src) || {}).cat === cid && hit(v.name, cn));
    const srcs = vedSources().filter(s => s.cat === cid && hit(s.name, s.hint, cn));
    if (!items.length && !srcs.length) continue;
    any = true;
    h += `<div class="vt-cat" role="treeitem" aria-expanded="true"><span>${esc(cn)}</span><span class="cnt" title="ведомостей проекта / шаблонов">${items.length} / ${srcs.length}</span></div>`;
    for (const v of items)
      h += `<button type="button" class="vt-it${VU.sel === v.id ? ' on' : ''}" data-vsel="${esc(v.id)}" title="Ведомость проекта">${esc(v.name)}</button>`;
    for (const s of srcs)
      h += `<button type="button" class="vt-src${VU.sel === 'tpl:' + s.id ? ' on' : ''}" data-vsel="tpl:${esc(s.id)}" title="${esc(s.hint || '')}">${esc(s.name)} <i>шаблон</i></button>`;
  }
  if (!any) h += '<p class="hint">Ничего не найдено.</p>';
  return h + '</div>';
}

/** HTML of the preview: the table of the lines (at most 1000 are drawn) with the header, groups and totals. */
function vuPreviewHtml(v) {
  if (!v) return '<p class="hint vm-empty">Выберите ведомость или шаблон слева.</p>';
  const R = vedCompute(v);
  const src = vuSrcOf(v);
  const N = 1000;
  let h = `<div class="vm-bar"><button type="button" class="btn vm-treebtn" data-va="tree" aria-label="Категории">Категории</button>`;
  h += vuIsTpl(v.id)
    ? `<b class="vm-name">${esc(v.name)}</b><span class="hint">шаблон — любая правка настроек создаёт ведомость проекта</span>`
    : `<input type="text" id="vmName" class="vm-name" value="${esc(v.name)}" aria-label="Название ведомости">`;
  h += `<span class="hint vm-cnt">строк: ${Number(R.n)} из ${Number(R.total)}</span></div>`;
  if (src && (src.hint || src.gost))
    h += `<p class="hint vm-hint">${esc(src.hint || '')}${src.gost ? ' · ' + esc(src.gost) : ''}</p>`;
  if (R.err) return h + `<p class="hint">${esc(R.err)}</p>`;
  if (!R.lines.length)
    return h + '<p class="hint vm-empty">В проекте нет данных для этой ведомости (или отбор не оставил строк).</p>';
  const vuAl = c => (c.al === 'r' ? ' class="n"' : c.al === 'c' ? ' style="text-align:center"' : '');
  h += `<div class="vm-prev"><table class="vedtab"><thead><tr>${R.cols.map(c => `<th${vuAl(c)}>${esc(c.title)}</th>`).join('')}</tr></thead><tbody>`;
  for (const l of R.lines.slice(0, N)) {
    if (l.t === 'g') h += `<tr class="g"><td colspan="${R.cols.length}">${esc(l.text)}</td></tr>`;
    else
      h += `<tr class="${esc(l.t)}">${l.cells.map((t, i) => `<td${vuAl(R.cols[i])}>${l.sy && l.sy[i] ? vedSymSvg(l.sy[i], 7, 5.5) : esc(t)}</td>`).join('')}</tr>`;
  }
  h += '</tbody></table>';
  if (R.lines.length > N)
    h += `<p class="hint">Показано ${Number(N)} из ${Number(R.lines.length)} ${plural(R.lines.length, 'строки', 'строк', 'строк')}; в лист и в файл попадают все.</p>`;
  return h + '</div>';
}

/** HTML of the settings of the chosen section. */
function vuSettingsHtml(v) {
  if (!v) return '';
  const src = vuSrcOf(v);
  if (!src) return '<p class="hint">Источник не найден.</p>';
  let h = `<div class="wtabs sub vs-tabs" role="tablist">${VU_TABS.map(([k, n]) => `<button type="button" role="tab" class="${VU.tab === k ? 'on' : ''}" aria-selected="${VU.tab === k}" data-vtab="${esc(k)}">${esc(n)}</button>`).join('')}</div><div class="vs-body">`;
  const textCols = src.cols.filter(c => c.kind !== 'sym').map(c => [c.key, c.title]);
  if (VU.tab === 'cols') {
    h +=
      '<p class="hint">Отметьте нужные столбцы, порядок меняется перетаскиванием (или ↑ ↓).</p><ul class="vcols" id="vCols">';
    (v.cols || []).forEach((o, i) => {
      const c = src.cols.find(x => x.key === o.key);
      if (!c) return;
      const num = c.kind === 'n' || c.kind === 'i';
      const AL = [
        ['', 'авто'],
        ['l', 'влево'],
        ['c', 'центр'],
        ['r', 'вправо']
      ];
      const DEC = [
        ['', 'знаков: авто'],
        [0, '0 знаков'],
        [1, '1 знак'],
        [2, '2 знака'],
        [3, '3 знака']
      ];
      const ttl = o.title != null && o.title !== '' ? o.title : c.title;
      const wv = +o.w > 0 ? +o.w : c.w || 20;
      h += `<li draggable="true" data-vk="${esc(c.key)}"><div class="vr1"><span class="vh" title="Перетащить">⠿</span><input type="checkbox" checked data-vs="on" aria-label="Столбец ${esc(c.title)}"><input type="text" data-vs="title" value="${esc(ttl)}" aria-label="Заголовок"><button type="button" class="btn vup" data-vs="up" aria-label="Выше"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn vdn" data-vs="down" aria-label="Ниже"${i < v.cols.length - 1 ? '' : ' disabled'}>↓</button></div>`;
      h += `<div class="vr2"><span>ширина</span><input type="number" min="3" max="200" data-vs="w" value="${Number(wv)}" title="Ширина (доля)" aria-label="Ширина">${vuSel('data-vs="al" aria-label="Выравнивание"', AL, o.al || '')}${num ? vuSel('data-vs="dec" aria-label="Знаков"', DEC, o.dec ?? '') : ''}</div></li>`;
    });
    h += '</ul><div class="vcols-off">';
    for (const c of src.cols.filter(c => !(v.cols || []).some(o => o.key === c.key)))
      h += `<label class="vc-off"><input type="checkbox" data-voff="${esc(c.key)}"> ${esc(c.title)}</label>`;
    h += '</div>';
  } else if (VU.tab === 'filter') {
    const F = v.filter || {};
    if (!src.filters.length) h += '<p class="hint">У этого источника нет полей отбора.</p>';
    for (const a of src.filters)
      h += `<label>${esc(VED_FILTERS[a])}${vuSel(`data-vf="${esc(a)}"`, [['', 'Все'], ...vedOptions(src.id, a).map(x => [x, x])], F[a] || '')}</label>`;
    h += `<label>Текст в строке<input type="text" data-vf="q" value="${esc(F.q || '')}" placeholder="часть слова"></label>`;
  } else if (VU.tab === 'group') {
    const G = v.group || {};
    h += `<label>Группировать по${vuSel('data-vg="by"', [['', 'без группировки'], ...textCols], G.by || '')}</label>`;
    h += `<label class="fx"><input type="checkbox" data-vg="sub"${G.sub !== false ? ' checked' : ''}> подытоги по группам</label>`;
    h += `<label class="fx"><input type="checkbox" data-vg="totals"${v.totals !== false ? ' checked' : ''}> общий итог</label>`;
    h += `<label class="fx"><input type="checkbox" data-vg="num"${v.num !== false ? ' checked' : ''}> нумерация позиций</label>`;
    h += '<p class="hint">Итоги считаются по числовым столбцам с суммированием (площадь, длина, количество).</p>';
  } else if (VU.tab === 'sort') {
    const Sx = v.sort || {};
    h += `<label>Сортировать по${vuSel('data-vo="by"', [['', 'порядок источника'], ...textCols], Sx.by || '')}</label>`;
    h += `<label>Направление${vuSel(
      'data-vo="dir"',
      [
        [1, 'по возрастанию'],
        [-1, 'по убыванию']
      ],
      Sx.dir || 1
    )}</label>`;
    h += '<p class="hint">Внутри группы строки сортируются так же.</p>';
  } else {
    const st = { fs: 2.5, rh: 0, head: true, grid: true, title: true, ts: 'proj', ...(v.style || {}) };
    h += `<label>Шрифт${vuSel(
      'data-vy="ts"',
      [
        ['proj', 'стиль текста проекта'],
        ['own', 'Arial Narrow']
      ],
      st.ts
    )}</label>`;
    h += `<label>Высота текста, мм<input type="number" step="0.1" min="1.8" max="7" data-vy="fs" value="${Number(st.fs)}"></label>`;
    h += `<label>Высота строки, мм<input type="number" step="0.5" min="0" max="20" data-vy="rh" placeholder="авто" value="${st.rh > 0 ? Number(st.rh) : ''}"></label>`;
    h += `<label class="fx"><input type="checkbox" data-vy="head"${st.head !== false ? ' checked' : ''}> шапка таблицы</label>`;
    h += `<label class="fx"><input type="checkbox" data-vy="grid"${st.grid !== false ? ' checked' : ''}> сетка</label>`;
    h += `<label class="fx"><input type="checkbox" data-vy="title"${st.title !== false ? ' checked' : ''}> заголовок над таблицей</label>`;
    h += `<label class="fx"><input type="checkbox" data-vp="rep"${!v.split || v.split.rep !== false ? ' checked' : ''}> повторять шапку на следующих частях</label>`;
    h +=
      '<p class="hint">На листе таблица переносится по высоте окна: продолжение — отдельная часть («Продолжение ведомости …»).</p>';
  }
  return h + '</div>';
}

/** Redraws the three panes (the scroll of the lists stays). */
function vuRefresh() {
  const w = VU.win;
  if (!w || w.el.hidden) return;
  const v = vuCur();
  const keep = [w.left, w.body, w.right].map(e => (e ? e.scrollTop : 0));
  const hadSearch = document.activeElement && document.activeElement.id === 'vtQ';
  w.left.innerHTML = vuTreeHtml();
  w.body.innerHTML = vuPreviewHtml(v);
  w.right.innerHTML = vuSettingsHtml(v);
  [w.left, w.body, w.right].forEach((e, i) => e && (e.scrollTop = keep[i]));
  if (hadSearch) {
    const q = w.left.querySelector('#vtQ');
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
  w.setTitle('Ведомости', v ? v.name : '');
}
/** Makes a stored ведомость of the selected template (the first edit of a template). Returns it. */
function vuMaterialize() {
  const v = vuCur();
  if (!v || !vuIsTpl(v.id)) return v;
  pushUndo();
  const n = vedAdd(v.src);
  VU.sel = n.id;
  changed();
  return n;
}
/** One undo step: the change of the settings of the selected ведомость (a template becomes a ведомость first). */
function vuEdit(fn) {
  const v = vuMaterialize();
  if (!v) return;
  pushUndo();
  fn(v);
  changed();
  vuRefresh();
}
/** Moves the column key before the column `before` (null — to the end). */
function vuMoveCol(key, before) {
  vuEdit(v => {
    const a = (v.cols || []).slice();
    const i = a.findIndex(o => o.key === key);
    if (i < 0) return;
    const [o] = a.splice(i, 1);
    const j = before == null ? a.length : a.findIndex(x => x.key === before);
    a.splice(j < 0 ? a.length : j, 0, o);
    vedPatch(v.id, { cols: a });
  });
}
/** A change of a field of the settings (columns, filter, group, sort, style): one undo step through vuEdit. */
function vuOnChange(ev) {
  const t = ev.target;
  const row = t.closest('li[data-vk]');
  if (t.dataset.voff) {
    const key = t.dataset.voff;
    return vuEdit(v => vedPatch(v.id, { cols: [...(v.cols || []), { key }] }));
  }
  if (row && t.dataset.vs) {
    const key = row.dataset.vk;
    const k = t.dataset.vs;
    if (k === 'up' || k === 'down') {
      const a = (vuCur().cols || []).map(o => o.key);
      const i = a.indexOf(key);
      return vuMoveCol(key, k === 'up' ? a[i - 1] : a[i + 2] == null ? null : a[i + 2]);
    }
    return vuEdit(v => {
      let cols = (v.cols || []).map(o => ({ ...o }));
      const o = cols.find(x => x.key === key);
      if (!o) return;
      if (k === 'on') cols = cols.filter(x => x.key !== key);
      else if (k === 'title') o.title = t.value.trim();
      else if (k === 'w') o.w = +t.value > 0 ? +t.value : undefined;
      else if (k === 'al') o.al = t.value || undefined;
      else if (k === 'dec') o.dec = t.value === '' ? undefined : +t.value;
      vedPatch(v.id, { cols });
    });
  }
  if (t.dataset.vf) return vuEdit(v => vedPatch(v.id, { filter: { [t.dataset.vf]: t.value } }));
  if (t.dataset.vg) {
    const k = t.dataset.vg;
    return vuEdit(v =>
      k === 'by'
        ? vedPatch(v.id, { group: { by: t.value } })
        : k === 'sub'
          ? vedPatch(v.id, { group: { sub: t.checked } })
          : vedPatch(v.id, { [k]: t.checked })
    );
  }
  if (t.dataset.vo)
    return vuEdit(v => vedPatch(v.id, { sort: { [t.dataset.vo]: t.dataset.vo === 'dir' ? +t.value : t.value } }));
  if (t.dataset.vy) {
    const k = t.dataset.vy;
    return vuEdit(v =>
      vedPatch(v.id, { style: { [k]: t.type === 'checkbox' ? t.checked : k === 'ts' ? t.value : +t.value } })
    );
  }
  if (t.dataset.vp) return vuEdit(v => vedPatch(v.id, { split: { [t.dataset.vp]: t.checked } }));
  if (t.id === 'vmName') {
    const n = t.value.trim();
    if (n) vuEdit(v => vedPatch(v.id, { name: n }));
  }
}
/** Clicks of the window: choice in the tree, section of the settings, the button «Категории», ↑ ↓ of a column. */
function vuOnClick(ev) {
  const t = ev.target;
  const b = t.closest('[data-vsel]');
  if (b) {
    VU.sel = b.dataset.vsel;
    VU.win.el.classList.remove('vt-open');
    return vuRefresh();
  }
  const pk = t.closest('[data-vpick]');
  if (pk) {
    const box = pk.closest('#vtPick');
    const vid = box && box.dataset.vid;
    if (box) box.remove();
    if (vid && pk.dataset.vpick !== 'x') vedToSheet(vid, pk.dataset.vpick);
    return;
  }
  const tb = t.closest('[data-vtab]');
  if (tb) {
    VU.tab = tb.dataset.vtab;
    return vuRefresh();
  }
  const a = t.closest('[data-va]');
  if (a && a.dataset.va === 'tree') VU.win.el.classList.toggle('vt-open');
  const s = t.closest('button[data-vs]');
  if (s && (s.dataset.vs === 'up' || s.dataset.vs === 'down')) vuOnChange({ target: s });
}
/** Dragging of a column in the list of the columns (HTML drag and drop). */
function vuOnDrag(ev) {
  const li = ev.target.closest && ev.target.closest('li[data-vk]');
  if (!li) return;
  if (ev.type === 'dragstart') {
    VU.drag = li.dataset.vk;
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', VU.drag);
    }
  } else if (ev.type === 'dragover' && VU.drag) ev.preventDefault();
  else if (ev.type === 'drop' && VU.drag) {
    ev.preventDefault();
    const from = VU.drag;
    VU.drag = null;
    if (from !== li.dataset.vk) vuMoveCol(from, li.dataset.vk);
  }
}
/**
 * «На лист…»: when a sheet is open the ведомость goes to it at once (no check of the place); when the model is open the list of the sheets
 * and «Новый лист» is offered.
 */
function vuPick(vid) {
  const el = VU.win && VU.win.el;
  const sheets = proj().sheets;
  if (!el || vedSheetOpen() || !sheets.length) return vedToSheet(vid, vedSheetOpen() ? undefined : 'new');
  const old = el.querySelector('#vtPick');
  if (old) old.remove();
  const d = document.createElement('div');
  d.id = 'vtPick';
  d.className = 'vt-pick';
  d.dataset.vid = vid;
  d.innerHTML =
    '<b>На какой лист положить ведомость</b>' +
    sheets.map(sh => `<button type="button" data-vpick="${esc(sh.id)}">${esc(sh.name)}</button>`).join('') +
    '<button type="button" data-vpick="new" class="pri">Новый лист</button>' +
    '<button type="button" data-vpick="x" class="ghost">Отмена</button>';
  el.appendChild(d);
}
/** An action of the header / menu of the window. */
function vuAct(k) {
  let v = vuCur();
  if (!v) return log('Выберите ведомость или шаблон', true);
  if (k === 'sheet') {
    v = vuMaterialize();
    vuRefresh();
    return vuPick(v.id);
  }
  if (k === 'xlsx' || k === 'csv') return vedSave(v, k);
  if (k === 'make') {
    if (vuIsTpl(v.id)) {
      vuMaterialize();
      vuRefresh();
    }
    return;
  }
  if (vuIsTpl(v.id)) return log('Это шаблон: сначала создайте из него ведомость', true);
  if (k === 'dup') {
    pushUndo();
    VU.sel = vedDup(v.id).id;
    changed();
  } else if (k === 'del') {
    if (!window.confirm(`Удалить ведомость «${v.name}»? Её таблицы на листах покажут «Ведомость удалена».`)) return;
    pushUndo();
    vedDel(v.id);
    VU.sel = 'tpl:' + v.src;
    changed();
  } else if (k === 'reset') {
    pushUndo();
    vedReset(v.id);
    changed();
  } else if (k === 'rename') {
    const n = window.prompt('Название ведомости', v.name);
    if (n && n.trim()) {
      pushUndo();
      vedPatch(v.id, { name: n.trim() });
      changed();
    }
  }
  vuRefresh();
}
/**
 * Opens the window «Ведомости». o.select — id of a ведомость to select, o.src — id of a source (its template).
 * Returns the handle of the window.
 */
export function openVed(o = {}) {
  if (o.select && vedById(o.select)) VU.sel = o.select;
  else if (o.src && vedSourceById(o.src)) VU.sel = 'tpl:' + o.src;
  else if (!vuCur()) VU.sel = vedList()[0] ? vedList()[0].id : 'tpl:' + ((vedSources()[0] || {}).id || '');
  const w = openWindow({
    id: 'vedWin',
    title: 'Ведомости',
    sub: '',
    size: 'xl',
    cls: 'vedwin',
    left: vuTreeHtml(),
    body: '',
    right: '',
    actions: [
      { n: 'На лист…', pri: true, title: 'Положить ведомость на лист с переносом по высоте', a: () => vuAct('sheet') },
      { n: 'XLSX', title: 'Сохранить в Excel', a: () => vuAct('xlsx') },
      { n: 'CSV', title: 'Сохранить в CSV', a: () => vuAct('csv') },
      { n: 'Создать из шаблона', a: () => vuAct('make') },
      { n: 'Дублировать', a: () => vuAct('dup') },
      { n: 'Переименовать…', a: () => vuAct('rename') },
      { n: 'Сбросить к шаблону', a: () => vuAct('reset') },
      { n: 'Удалить', danger: true, a: () => vuAct('del') }
    ]
  });
  if (VU.win !== w || !w.el.dataset.vedBound) {
    VU.win = w;
    w.el.dataset.vedBound = '1';
    w.el.addEventListener('click', vuOnClick);
    w.el.addEventListener('change', vuOnChange);
    w.el.addEventListener('input', ev => {
      if (ev.target.id === 'vtQ') {
        VU.q = ev.target.value;
        vuRefresh();
      }
    });
    for (const t of ['dragstart', 'dragover', 'drop']) w.el.addEventListener(t, vuOnDrag);
  }
  VU.win = w;
  w.el.hidden = false;
  vuRefresh();
  return w;
}
/** State of the window for the tests: { sel, tab, q }. */
export const vedUiState = VU;

defineTools({
  ved: {
    command: {
      t: 'ВЕДОМОСТИ',
      m: () => {
        openVed({});
        return null;
      },
      a: ['ведомости', 'ведомость', 'ved', 'таблицы']
    },
    title: 'Ведомости: настраиваемые таблицы проекта · ВЕДОМОСТИ',
    icon: '<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M3 8h14M3 12h14M8 3v14"/>',
    help: 'Окно «Ведомости»: экспликация помещений, проёмы, кабельный журнал, трубы и другие таблицы по категориям; столбцы, отбор, группировка, сортировка; кнопка «На лист…» кладёт таблицу на лист с переносом.'
  }
});
