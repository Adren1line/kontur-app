/**
 * ui/context-menu.js
 *
 * Context menu and clipboard (copy/paste/duplicate/select similar).
 */
import { WALL_PRESETS, WLOC, byId, presetLabel } from '../blocks/building/index.js';
import { CMDS, commandsState, endCmd, eraseSel, lastCmd, selEnts, wantsPoint } from '../blocks/commands/index.js';
import { canRemoveVertex, edgeIsArc, gripEdge, gripVertex, hasArcEdges } from '../blocks/drafting/index.js';
import { mepmCanOpen, mepmCtxItems } from '../blocks/mep/index.js';
import { snapPipes } from '../blocks/plumbing/index.js';
import { esc, log } from '../blocks/uikit/index.js';
import { dirty, renderState, selChanged } from '../blocks/view2d/index.js';
import { S, clipState, documentState, hideState, pickable, uiHooks } from '../core/document.js';
import { mapEnt, samplePts } from '../core/entity-geometry.js';
import { $, cin, cv } from '../core/env.js';
import { P, add, sub } from '../core/geom.js';
import { changed, pushUndo } from '../core/history.js';
import { entsPush, newId, selSet } from '../core/model-api.js';
import { query } from '../core/query.js';
import { XT } from '../core/xt.js';
import { groupName } from './browser-panel.js';
import { promptText, refreshPrompt, submit } from './command-line.js';
import { placePop } from './toolbar.js';

/* ---------- context menu (right mouse button), clipboard ---------- */
let CLIPB = null;
const isHostedT = e => e.type === 'door' || e.type === 'window' || (XT[e.type] && XT[e.type].hosted);
/** True when the program clipboard has something: the model's or the sheets'. */
export const clipHas = () =>
  clipState.kind === 'sheet' ? !!(uiHooks.sheetClipHas && uiHooks.sheetClipHas()) : !!CLIPB;
/** The number of things Ctrl+C can take now: the selected elements of the model, or of the paper of a sheet (the item and its annotations). */
export const clipSelN = () => S.sel.size + (!S.sel.size && uiHooks.sheetSel ? uiHooks.sheetSel() : 0);
/** Copies (cut: cuts) the selection into the program clipboard: on the paper of a sheet the sheet's items, in the model the elements. */
export function clipCopy(cut) {
  if (uiHooks.sheetClip && uiHooks.sheetClip(cut ? 'cut' : 'copy')) return;
  const es = selEnts();
  if (!es.length) {
    log('Ничего не выбрано', true);
    return;
  }
  const ids = new Set(es.map(e => e.id));
  const list = S.ents.filter(e => ids.has(e.id) || (isHostedT(e) && ids.has(e.host)));
  const ps = list.flatMap(samplePts);
  if (!ps.length) return;
  const xs = ps.map(p => p.x),
    ys = ps.map(p => p.y);
  CLIPB = {
    ents: JSON.parse(JSON.stringify(list)),
    base: P((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2)
  };
  clipState.kind = 'model';
  if (cut) {
    eraseSel();
    log(`Вырезано в буфер: ${list.length}`);
  } else log(`Скопировано в буфер: ${list.length} · Ctrl+V — вставить в точку курсора`);
}
/** Pastes the program clipboard; `at` — the point of the pasting; `here` — the point is set by a menu (on a sheet: paste at once, without waiting for a click). */
export function clipPaste(at, here) {
  if (uiHooks.sheetClip && uiHooks.sheetClip('paste', here && at ? at : null)) return;
  if (!CLIPB) {
    log('Буфер пуст', true);
    return;
  }
  const d = sub(at || add(CLIPB.base, P(500, -500)), CLIPB.base);
  pushUndo();
  const src = JSON.parse(JSON.stringify(CLIPB.ents));
  const srcIds = new Set(src.map(e => e.id));
  const idMap = new Map();
  const made = [];
  for (const e of src) {
    let n;
    if (isHostedT(e)) {
      if (srcIds.has(e.host)) n = JSON.parse(JSON.stringify(e));
      else if (byId(e.host)) n = JSON.parse(JSON.stringify(e));
      else continue;
    } else n = mapEnt(e, q => add(q, d), 0);
    idMap.set(e.id, S.nextId);
    n.id = newId();
    made.push(n);
  }
  for (const n of made) {
    if (isHostedT(n) && idMap.has(n.host)) n.host = idMap.get(n.host);
    if (n.type === 'wire' || n.type === 'duct') {
      n.from = idMap.has(n.from) ? idMap.get(n.from) : null;
      n.to = idMap.has(n.to) ? idMap.get(n.to) : null;
    }
    if (n.type === 'node' && n.num) {
    }
    entsPush(n);
  }
  selSet(made.map(n => n.id));
  const sn = snapPipes(made);
  changed();
  selChanged();
  log(`Вставлено: ${made.length}` + (sn ? ' · трубы встали в ряд модульных клипс рядом с соседними' : ''));
}
export function dupSel() {
  if (uiHooks.sheetClip && uiHooks.sheetClip('dup')) return;
  if (!S.sel.size) return;
  clipCopy(false);
  clipPaste(add(CLIPB.base, P(500, -500)));
}
export function selectSimilar() {
  const es = selEnts();
  if (!es.length) return;
  const key = e =>
    e.type +
    '|' +
    (e.type === 'wall'
      ? e.wt
      : e.type === 'dev'
        ? e.kind
        : e.type === 'inst'
          ? e.asset
          : e.type === 'pipe'
            ? e.sys
            : '') +
    '|' +
    (e.type === 'wall' || e.type === 'inst' ? '' : e.layer);
  const ks = new Set(es.map(key));
  selSet(S.ents.filter(e => pickable(e) && ks.has(key(e))).map(e => e.id));
  selChanged();
  log(`Выбрано подобных: ${S.sel.size}`);
}
function cmdOptions() {
  const t = promptText();
  const m = [...t.matchAll(/\[([^\]]+)\]/g)].pop();
  if (!m) return [];
  return m[1]
    .split('/')
    .map(s => s.trim())
    .filter(Boolean);
}
export function sendInput(s) {
  cin.value = s;
  submit();
  cin.focus({ preventScroll: true });
}
export function showCtx(x, y, at) {
  // the right button ends a command that asks for it (КОПИРОВАТЬСВОЙСТВА) instead of opening the menu
  if (commandsState.cmd && commandsState.cmd.rightEnds) {
    endCmd();
    log('Готово');
    refreshPrompt();
    dirty();
    return;
  }
  const m = $('#ctxmenu');
  const it = [];
  // the MEP mode has its own menu over the 3D window: the part under the cursor (lock, turns, the end a pipe keeps)
  const mi = mepmCtxItems(x, y);
  if (mi) {
    m.innerHTML = mi
      .map(o =>
        o.a
          ? `<button data-x="mep:${esc(o.a)}"><span>${esc(o.n)}</span>${o.k ? `<kbd>${esc(o.k)}</kbd>` : ''}</button>`
          : o.h
            ? `<div class="mh">${esc(o.h)}</div>`
            : '<hr>'
      )
      .join('');
    placePop(m, x, y);
    return;
  }
  const B = (a, label, key, dis) =>
    it.push(
      `<button data-x="${a}" ${dis ? 'disabled' : ''}><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`
    );
  const H = t => it.push(`<div class="mh">${t}</div>`),
    HR = () => it.push('<hr>');
  CTX.at = at;
  if (commandsState.cmd && !commandsState.cmd.grip) {
    H(cmdTitle());
    B('enter', 'Ввод', 'Enter');
    B('esc', 'Отмена', 'Esc');
    if (commandsState.cmd.name === 'wall') {
      const c = commandsState.cmd;
      B('wflip', (c.flipNow && c.flipNow() ? '● ' : '') + 'Перевернуть следующую стену', 'Пробел');
      HR();
      H('Линия привязки');
      for (const [k, n] of Object.entries(WLOC)) B('loc:' + k, (c.locNow && c.locNow() === k ? '● ' : '○ ') + n, '');
      HR();
      // the three presets first, then the whole list (nothing cut: the current type is always there)
      H('Стена');
      for (const p of WALL_PRESETS) B('wpre:' + p.k, esc(presetLabel(p.k)), '');
      H('Тип стены');
      for (const t of S.wtypes) B('wt:' + t.id, (t.id === S.curWt ? '● ' : '○ ') + esc(t.name), '');
      B('opt:Тип', 'Все типы стен, создать свой…', '');
    }
    const op = cmdOptions().filter(o => !(commandsState.cmd.name === 'wall' && /^(привязка|тип)$/i.test(o)));
    if (op.length) {
      HR();
      H('Параметры');
      op.forEach(o => B('opt:' + o, o, ''));
    }
    if (wantsPoint()) {
      HR();
      B('snap', 'Объектная привязка для точки…', 'Shift+ПКМ');
    }
  } else {
    // a grip under the cursor: vertex operations
    CTX.grip = renderState.hoverGrip;
    const gv = gripVertex(CTX.grip),
      ge = !gv && gripEdge(CTX.grip);
    if (gv) {
      H(`Вершина ${gv.i + 1} из ${gv.e.pts.length}`);
      B('vmove', 'Переместить вершину', '');
      B('vdel', 'Удалить вершину', 'Del', !canRemoveVertex(gv.e));
      B('vadd', 'Добавить вершину рядом', '');
      HR();
    } else if (ge) {
      H('Отрезок');
      B('vsegm', 'Переместить отрезок (привязка по середине)', '');
      B('vadde', 'Добавить вершину здесь', 'Ctrl+щелчок');
      // an outline with arc segments (a polyline, a slab opening of a free shape): bend the edge or make it straight
      if (hasArcEdges(ge.e)) {
        const arc = edgeIsArc(ge.e, ge.i);
        B('varc', arc ? 'Изменить дугу (точка на дуге)' : 'Дуга: выгнуть отрезок', '');
        if (arc) B('vline', 'Выпрямить (отрезок вместо дуги)', '');
      }
      HR();
    }
    const n = S.sel.size;
    const sn = !n && uiHooks.sheetSel ? uiHooks.sheetSel() : 0;
    if (sn) {
      H('Элемент листа');
      B('copyc', 'Копировать', 'Ctrl+C');
      B('cut', 'Вырезать', 'Ctrl+X');
      B('paste', 'Вставить здесь', 'Ctrl+V', !clipHas());
      B('dup', 'Дублировать рядом', 'Ctrl+D');
      HR();
    } else if (n) {
      H(n === 1 ? esc(groupName(selEnts()[0])) : `Выбрано: ${n}`);
      B('copyc', 'Копировать', 'Ctrl+C');
      B('cut', 'Вырезать', 'Ctrl+X');
      B('paste', 'Вставить здесь', 'Ctrl+V', !clipHas());
      B('dup', 'Дублировать рядом', 'Ctrl+D');
      HR();
      B('move', 'Переместить…', '');
      B('copy', 'Копировать с базовой точкой…', '');
      if (n === 1) B('matchprop', 'Копировать свойства…', 'КС');
      B('rotate', 'Повернуть…', '');
      B('array', 'Массив…', '');
      if (query('wall', null, selEnts()).length) B('wflipsel', 'Перевернуть стену (наружу ↔ внутрь)', 'Пробел');
      HR();
      B('scr:zoomsel', 'Показать выделенное', '');
      B('scr:hidesel', 'Скрыть выделенное', '');
      B('scr:hideoth', 'Скрыть всё, кроме выделенного', '');
      if (n === 1 && mepmCanOpen(selEnts()[0]))
        B('mepopen', mepmCanOpen(selEnts()[0]) === 'asm' ? 'Открыть в MEP' : 'Собрать отсюда (MEP)', 'МЕП');
      B('similar', 'Выбрать подобные', '');
      if (n === 1) B('props', 'Параметры объекта…', '');
      B('del', 'Удалить', 'Del');
      B('desel', 'Снять выделение', 'Esc');
      HR();
    } else {
      B('paste', 'Вставить здесь', 'Ctrl+V', !clipHas());
      B('all', 'Выбрать всё', 'Ctrl+A');
      HR();
    }
    B('undo', 'Отменить', 'Ctrl+Z', !documentState.undoS.length);
    B('redo', 'Вернуть', 'Ctrl+Y', !documentState.redoS.length);
    B('zoom', 'Показать всё', '');
    if (hideState.hid.size || hideState.dim.size) B('scr:hideoff', 'Вернуть всё скрытое', '');
    if (lastCmd && CMDS[lastCmd]) {
      // a command may describe what the repeat draws («Повторить: стена (Наружная 400, Чистовая: наружная)»)
      const d = CMDS[lastCmd].d ? CMDS[lastCmd].d() : '';
      B('repeat', 'Повторить: ' + CMDS[lastCmd].t.toLowerCase() + (d ? ` (${esc(d)})` : ''), 'Enter');
    }
  }
  m.innerHTML = it.join('');
  placePop(m, x, y);
}
export const CTX = { at: null, grip: null };
function cmdTitle() {
  const n = commandsState.cmd && commandsState.cmd.name;
  const c = n && CMDS[n];
  return esc(c ? c.t : (n || 'Команда').toUpperCase());
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initContextMenu() {
  cv.addEventListener('auxclick', e => {
    if (e.button === 1) e.preventDefault();
  });
}
