/**
 * ui/match-props.js
 *
 * Tool «Копирование свойств» (КОПИРОВАТЬСВОЙСТВА / КС / MA): the properties of one object (the source) are written into other objects of the
 * same kind (the receivers), one click or one box at a time. «Alike» is decided by one function, likeEnt (the hook XT.<type>.like, by default
 * the same type and the same `kind`). What is copied is what the properties panel of the type shows (its simple fields, `fields`, and the path
 * controls of its `panel`), written by the same writers as the panel (fieldSet → XT.<type>.set, writeFormField → onSet), so the holds under the
 * slab, the derived values and the checks work as after typing into the panel. Geometry, place, links and the text of the object are not copied.
 * One application (a click or a box) is one step of the undo.
 */
import { syncWalls } from '../blocks/building/index.js';
import { defineTools, kw, selEnts } from '../blocks/commands/index.js';
import { esc, getPath, log, openWindow, writeFormField } from '../blocks/uikit/index.js';
import { selChanged } from '../blocks/view2d/index.js';
import { S, documentState } from '../core/document.js';
import { $ } from '../core/env.js';
import { changed, pushUndo, undoSame } from '../core/history.js';
import { selSet } from '../core/model-api.js';
import { TN, XT } from '../core/xt.js';
import { fieldGet, fieldSet, fieldsFor } from './properties.js';

/** Groups of properties the tool can copy: [id, caption]. The window of the tool shows those that the source has. */
const MATCH_GROUPS = [
  ['layer', 'Слой'],
  ['type', 'Тип / изделие'],
  ['size', 'Размеры'],
  ['mat', 'Материал и цвет'],
  ['height', 'Высота установки'],
  ['elec', 'Электрика: группа, мощность'],
  ['style', 'Стиль текста / размера']
];
/** The groups switched on (remembered for the session; all by default). */
const matchState = { on: new Set(MATCH_GROUPS.map(g => g[0])) };

/** Keys of simple fields that are place, geometry, links or derived of another field: never copied. */
const SKIP_F = new Set([
  'px',
  'py',
  'rotd',
  'len',
  'arc',
  'arcR',
  't',
  'host',
  'from',
  'to',
  'swk',
  'swkey',
  'loc',
  'ja',
  'jb',
  'dza',
  'dzb',
  'dreset',
  'kn_sys',
  'kn_prof',
  'kn_sa',
  'kn_sb',
  'kn_ins',
  'thk',
  'name',
  'text',
  'num'
]);
/** Paths of the form controls that are place, geometry or links. */
const SKIP_X =
  /^(?:p|a|b|c|pts|from|to|host|id|rot|rotd|px|py|x|y|t|swk|swkey|loc|name|text|num)$|^(?:pts|p|a|b|c|loc)\./;
const HEI_RE =
  /отметк|установк|от пола|подоконник|низ проём|ось штанги|центра экрана|высота оси|высота врезки|верх карниза|уровень/i;
const ELEC_RE = /групп|мощност|фаз|напряж|автомат|кабел|назначени|номинал/i;
const MAT_RE = /материал|цвет|отделк|покрыт|\bral\b|фасад|текстур|окраск|краск|ткань|фактур/i;
const SIZE_RE = /ширин|высот|длин|глубин|толщин|диаметр|размер|сечени|радиус|габарит|расход|шаг|вылет|свес|зазор/i;

/**
 * The name of the kind of an object, as the panel shows it (device kind, fixture kind, «Стена» …).
 * @param {object} e element
 * @returns {string}
 */
function kindName(e) {
  const X = XT[e.type];
  return (X && X.name ? X.name(e) : TN[e.type]) || e.type;
}
/**
 * Are two objects alike — may the properties of a go into b? The one rule of the tool: the same type, then the hook XT.<type>.like(a, b),
 * by default the same `kind` (device kind DEVK, fixture kind FIXK, …). A type that the properties panel does not know is never alike.
 * @param {object} a source
 * @param {object} b receiver
 * @returns {boolean}
 */
function likeEnt(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  const X = XT[a.type];
  if (!X) return false;
  if (X.like) return !!X.like(a, b);
  return (a.kind ?? '') === (b.kind ?? '');
}
/** Text of an HTML piece without tags. */
const plain = h =>
  String(h)
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
/**
 * The group of properties a control belongs to (MATCH_GROUPS): a text or a dimension — the style; a height mark — the height; then by the words
 * of the label: electrics, material, size; the rest is the type / product.
 * @param {object} e element
 * @param {string} k key of the control
 * @param {string} l label of the control
 * @param {string} [hint] caption of the group of the panel the control stands in
 * @param {string} [ty] kind of the control ('color' …)
 * @returns {string} id of the group
 */
function matchGroupOf(e, k, l, hint, ty) {
  const X = XT[e.type];
  if (X && (X.anno || X.matchStyle)) return 'style';
  if (k === 'z' || HEI_RE.test(l)) return 'height';
  if (ELEC_RE.test(l) || /^(group|pw|ded|cable|phase)$/.test(k)) return 'elec';
  if (ty === 'color' || MAT_RE.test(l) || /^(mat|col|color|ral)$/.test(k)) return 'mat';
  if (SIZE_RE.test(l) || /^(w|h|hh|d|th|r|flow|size|sec|secStd|pvcsz)$/.test(k)) return 'size';
  if (MAT_RE.test(hint || '') && !/тип|вид/i.test(l)) return 'mat';
  return 'type';
}
/**
 * Controls of the panel of an element that write a path or a simple field: reads the HTML of XT.<type>.panel (data-x, data-f).
 * @param {object} e element
 * @returns {{via:string,k:string,l:string,kind:string,hint:string}[]}
 */
function panelControls(e) {
  const X = XT[e.type];
  let html = '';
  try {
    html = X && X.panel ? String(X.panel(e) || '') : '';
  } catch (err) {}
  const dts = [...html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>/g)].map(m => [m.index, plain(m[1])]);
  const sums = [...html.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/g)].map(m => [
    m.index,
    plain(m[1].split('<span')[0])
  ]);
  const before = (list, i) => {
    let r = '';
    for (const [j, t] of list) if (j < i) r = t;
    return r;
  };
  const out = [];
  for (const m of html.matchAll(/<(input|select)\b([^>]*)>/g)) {
    const a = m[2];
    const d = /\bdata-(f|x)="([^"]+)"/.exec(a);
    if (!d) continue;
    const ty = (/\btype="([^"]+)"/.exec(a) || [])[1] || '';
    const kind =
      m[1] === 'select'
        ? 'sel'
        : ty === 'checkbox'
          ? 'bool'
          : ty === 'color'
            ? 'color'
            : ty === 'number' || /data-xt="n"/.test(a)
              ? 'num'
              : 'txt';
    if (ty === 'search') continue;
    out.push({ via: d[1], k: d[2], l: before(dts, m.index), kind, hint: before(sums, m.index) });
  }
  return out;
}
/**
 * What of an element the tool can copy: its layer, the simple fields and the path controls of its panel, and the extras of its type
 * (XT.<type>.matchExtra); each with its group and the value read now. Read-only rows, place and links are left out.
 * @param {object} e element
 * @returns {{id:string,via:string,k:string,l:string,g:string,kind:string,val:*,put?:(dst:object)=>void}[]}
 */
function matchItems(e) {
  const X = XT[e.type];
  if (!X) return [];
  const skip = new Set(X.matchSkip || []);
  const items = [];
  const seen = new Set();
  const add = it => {
    const id = it.via + ':' + it.k;
    if (seen.has(id)) return;
    seen.add(id);
    items.push({ id, ...it });
  };
  items.push({ id: 'layer', via: 'layer', k: 'layer', l: 'Слой', g: 'layer', kind: 'sel', val: e.layer });
  const ok = k => !skip.has(k) && !SKIP_F.has(k);
  for (const f of fieldsFor(e) || []) {
    if (!f.k || f.ro != null || !ok(f.k)) continue;
    const kind = f.sel ? 'sel' : f.bool ? 'bool' : f.txt ? 'txt' : 'num';
    let v;
    try {
      v = fieldGet(e, f.k);
    } catch (err) {
      continue;
    }
    add({ via: 'f', k: f.k, l: f.l, g: matchGroupOf(e, f.k, f.l, '', kind), kind, val: v });
  }
  for (const c of panelControls(e)) {
    const k = c.k;
    if (skip.has(k)) continue;
    if (c.via === 'f' ? SKIP_F.has(k) : SKIP_X.test(k)) continue;
    let v;
    try {
      v = c.via === 'f' ? fieldGet(e, k) : getPath(e, k);
    } catch (err) {
      continue;
    }
    add({ via: c.via, k, l: c.l || k, g: matchGroupOf(e, k, c.l, c.hint, c.kind), kind: c.kind, val: v });
  }
  for (const x of X.matchExtra ? X.matchExtra(e) : [])
    add({ via: 'put', kind: 'put', val: undefined, g: 'type', ...x });
  return items;
}
/** The ids of the groups the source has (the window shows these). */
function matchGroupsOf(e) {
  const have = new Set(matchItems(e).map(i => i.g));
  return MATCH_GROUPS.filter(g => have.has(g[0])).map(g => g[0]);
}
/**
 * Writes one item of the source into the receiver by the writer of the panel. Returns true when the item was written.
 * @param {object} t receiver
 * @param {object} it item of the source (matchItems)
 * @param {object} src source
 * @returns {boolean}
 */
function writeItem(t, it, src) {
  if (it.via === 'layer') {
    if (it.val) t.layer = it.val;
    return true;
  }
  if (it.via === 'put') {
    it.put(t, src);
    return true;
  }
  const v = it.val;
  if (v === undefined || v === null) return false;
  if (it.via === 'f') {
    if (it.kind === 'bool') fieldSet(t, it.k, !!v);
    else {
      if (v === '' || (it.kind === 'num' && !isFinite(+v))) return false;
      fieldSet(t, it.k, String(v));
    }
    return true;
  }
  let w = v;
  if (it.kind === 'bool') w = !!v;
  else if (it.kind === 'num') {
    w = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    if (!isFinite(w)) return false;
  } else {
    w = String(v);
    if (/^-?\d+(\.\d+)?$/.test(w) && typeof getPath(t, it.k) === 'number') w = +w;
  }
  writeFormField(t, it.k, w);
  return true;
}
/**
 * Copies the properties of the source into the receivers (the objects alike to it) as ONE step of the undo: every property of the chosen
 * groups that the receiver's own panel has, written by the writers of the panel. Nothing changed — no step left.
 * @param {object} src source element
 * @param {object[]} targets receivers (an object not alike to the source is skipped)
 * @param {Set<string>|string[]} [groups] ids of the groups to copy (default: those switched on in matchState)
 * @returns {{changed:number, alike:number, other:number}} receivers that really changed, alike ones, other kinds skipped
 */
function applyMatchProps(src, targets, groups) {
  const on = new Set(groups || matchState.on);
  const items = matchItems(src).filter(i => on.has(i.g));
  const recv = targets.filter(t => t && t !== src && t.id !== src.id);
  const alike = recv.filter(t => likeEnt(src, t));
  const res = { changed: 0, alike: alike.length, other: recv.length - alike.length };
  if (!alike.length || !items.length) return res;
  pushUndo();
  const was = documentState.undoS[documentState.undoS.length - 1];
  for (const t of alike) {
    const before = JSON.stringify(t);
    // a field that the receiver gets only after another one (the height of a text after «Аннотативный») is written on the next pass
    let rest = items.slice();
    for (let pass = 0; pass < 3 && rest.length; pass++) {
      const have = new Set(matchItems(t).map(i => i.id));
      const next = [];
      for (const it of rest) {
        if (it.via !== 'layer' && it.via !== 'put' && !have.has(it.id)) {
          next.push(it);
          continue;
        }
        try {
          writeItem(t, it, src);
        } catch (err) {
          console.error(err);
        }
      }
      if (next.length === rest.length) break;
      rest = next;
    }
    if (JSON.stringify(t) !== before) res.changed++;
  }
  // a refused change leaves no empty step
  if (undoSame(was)) documentState.undoS.pop();
  else {
    try {
      syncWalls();
    } catch (err) {}
    changed();
  }
  return res;
}

/**
 * The command «Копирование свойств»: the source (the selected object, or the first click), then clicks and boxes over the receivers; ends by Esc, Enter
 * or the right button. The receivers are given by the generic picking through `pickEnts` (plan and 3D).
 * @returns {object} the command
 */
function mkMatchProps() {
  let srcId = null;
  let win = null;
  const src = () => (srcId == null ? null : S.ents.find(e => e.id === srcId) || null);
  const closeWin = () => {
    if (win && win.el) win.el.hidden = true;
    win = null;
  };
  /** The small window of the tool: the groups of properties of the source; the choice is remembered for the session. */
  const openSettings = () => {
    const s = src();
    if (!s) return;
    const have = matchGroupsOf(s);
    const body =
      '<div class="mpgroups" style="display:grid;gap:6px">' +
      have
        .map(
          g =>
            `<label style="display:flex;gap:8px;align-items:center;justify-content:flex-start;text-align:left"><input type="checkbox" data-mg="${esc(g)}" ${matchState.on.has(g) ? 'checked' : ''}>${esc(MATCH_GROUPS.find(x => x[0] === g)[1])}</label>`
        )
        .join('') +
      '</div>';
    try {
      win = openWindow({
        id: 'mpmenu',
        title: 'Копирование свойств',
        sub: 'источник: ' + kindName(s),
        float: true,
        closeId: 'mpClose',
        body,
        footer: [{ n: 'Готово', id: 'mpOk', pri: true, a: w => w.close() }]
      });
      win.el.hidden = false;
      win.el.querySelectorAll('input[data-mg]').forEach(i => {
        i.onchange = () => {
          if (i.checked) matchState.on.add(i.dataset.mg);
          else matchState.on.delete(i.dataset.mg);
        };
      });
    } catch (err) {
      win = null;
    }
  };
  const setSource = e => {
    if (!XT[e.type] || !matchItems(e).length) {
      log('Для этого объекта копирование свойств не поддержано: ' + kindName(e), true);
      return false;
    }
    srcId = e.id;
    selSet([e.id]);
    selChanged();
    log('Источник: ' + kindName(e) + ' · слой ' + e.layer);
    openSettings();
    return true;
  };
  const c = {
    name: 'matchprop',
    noDyn: true,
    rightEnds: true,
    base: () => null,
    srcEnt: src,
    prompt: () =>
      !src()
        ? 'Выберите объект-источник:'
        : `Источник: ${kindName(src())}. Щёлкайте объекты-приёмники или обведите рамкой · [Настройки] · Enter — готово:`,
    /** A click or a box of the generic picking: the source first, then the receivers. */
    pickEnts(ents, how) {
      const list = ents.filter(Boolean);
      if (!list.length) return;
      const s = src();
      if (!s) {
        if (list.length > 1) log('Источник — один объект: щёлкните по нему', true);
        else setSource(list[0]);
        return;
      }
      const alike = list.filter(e => e.id !== s.id && likeEnt(s, e));
      const other = list.filter(e => e.id !== s.id && !likeEnt(s, e));
      if (!alike.length) {
        if (other.length) log(`другой вид объекта: ${kindName(other[0])}, источник — ${kindName(s)}`, true);
        return;
      }
      const r = applyMatchProps(s, alike);
      log(
        r.changed
          ? `Свойства скопированы: ${r.changed} из ${r.alike}` +
              (other.length ? ` · пропущено других видов: ${other.length}` : '')
          : 'Свойства уже совпадают или не принимаются приёмником'
      );
    },
    /** The cursor over an object that is not alike to the source: «запрещено». */
    cursorFor(e) {
      const s = src();
      return s && e && e.id !== s.id && !likeEnt(s, e) ? 'not-allowed' : '';
    },
    onInput(s) {
      if (src() && kw(s, 'н', 'настройки', 'options', 'o')) {
        openSettings();
        return true;
      }
      return false;
    },
    onEnter: () => 'end',
    cleanup() {
      closeWin();
      const cv = $('#cv');
      if (cv) cv.style.cursor = '';
    }
  };
  const pre = selEnts();
  if (pre.length === 1) setSource(pre[0]);
  return c;
}

/** Declares the tool: command, palette entry, icon, help (called once by app/boot.js; the tool sits in the common tools of the «Модель» bar). */
export function initMatchProps() {
  defineTools({
    matchprop: {
      command: {
        t: 'КОПИРОВАТЬСВОЙСТВА',
        m: mkMatchProps,
        a: ['кс', 'копсв', 'копироватьсв', 'matchprop', 'ma', 'копироватьсвойства', 'копировать свойства', 'кисть']
      },
      title: 'Копирование свойств · КС / MA',
      icon: '<path d="M16.5 3.5l-6 6M9 8l3 3-1.5 1.5c-.8.8-2 .8-2.800 0l-.2-.2c-.8-.8-.8-2 0-2.800zM8 11.500L3 16.500l.5.5 5-5"/>',
      help: 'Копирование свойств: объект-источник, затем щелчком или рамкой — объекты того же вида. [Настройки] — какие свойства копировать. Esc, Enter или правая кнопка — выход.'
    }
  });
}
