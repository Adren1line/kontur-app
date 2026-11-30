/**
 * blocks/views/ar/ar-focus
 *
 * Объект «под перекрестием» в AR: луч из центра камеры по сцене модели находит элемент, он подсвечивается (hover-fx блока view3d),
 * внизу экрана плашка с названием, слоем и ключевыми данными, кнопка «Выбрать» (или касание экрана) выделяет объект. У выделенной
 * трубы или провода включается подсветка всего пути и анимация течения (flow-fx блока view3d) — в плашке сводка пути.
 *
 * Модуль не хранит состояние сеанса: объект AR и функция выбора лучом (`pick(x, y)` → { e, p }) передаёт ar.js.
 */
import { S, uiHooks } from '../../../core/document.js';
import { fmt } from '../../../core/geom.js';
import { selClear, selSet } from '../../../core/model-api.js';
import { byId } from '../../building/index.js';
import { esc, hexOk } from '../../uikit/index.js';
import { applySel3D, flowFxFaultsOf, flowFxState, hoverFxSet } from '../../view3d/index.js';

/** Icons of the card (own, static markup): a drop for water, a bolt for cable, a warning triangle. */
const IC = {
  water:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2c3.4 4.1 5.6 7 5.6 10.1a5.6 5.6 0 0 1-11.2 0C6.4 10.2 8.6 7.3 12 3.2z"/></svg>',
  power:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.2 2.8 5.5 13.4h5.6l-1.2 7.8 8.2-11h-5.7z"/></svg>',
  obj: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  warn: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 3 1.8 20.5h20.4zM11 10h2v5h-2zM11 16.5h2v2h-2z"/></svg>'
};
/** Rows of the card per viewing mode: «Обзор» — the main two, «Работа системы» — four, «Инженерный» — all the data of the piece. */
const ROWS_BY_MODE = { view: 2, run: 4, eng: 99 };
/**
 * Key data of an element for the card: { title, sub, lines: [html strings] (the summary of the path), rows: [[name, value, 'bad'?]]
 * (the data of the piece from the program's calculations: `uiHooks.flowInfoOf`), faults: [text] (the remarks of the checks of the
 * project), kind, col, flow } (by the fields it has, not by its type).
 */
function arFocusInfo(e, nameOf) {
  const lines = [];
  const P = uiHooks.flowPathOf ? uiHooks.flowPathOf(e) : null;
  const FI = P && uiHooks.flowInfoOf ? uiHooks.flowInfoOf(e) : null;
  let rows = FI ? FI.rows : [];
  // the summary of the path (the missing source is said in the red box of the card, not twice)
  if (P) lines.push(...P.notes.filter(n => !(P.noSource && n === P.noSourceText)).map(esc));
  else {
    if (typeof e.d === 'number' && e.sys) lines.push(`Ø${e.d} мм${e.mat ? ' · ' + esc(e.mat) : ''}`);
    if (e.cable) lines.push('Кабель: ' + esc(e.cable));
    if (e.pw > 0) lines.push(`Мощность: ${e.pw} Вт`);
    const dims = [];
    for (const [k, n] of [
      ['w', 'Ш'],
      ['h', 'В'],
      ['d', 'Г'],
      ['th', 'Т']
    ])
      if (typeof e[k] === 'number' && k !== 'd') dims.push(`${n} ${fmt(e[k])}`);
    if (dims.length) lines.push(dims.join(' × ') + ' мм');
  }
  const meta = e.meta || {};
  if (meta.note) lines.push(esc(meta.note));
  const faults = flowFxFaultsOf(e.id).map(i => i.msg);
  if (P && P.noSource && P.noSourceText && !faults.includes(P.noSourceText)) faults.unshift(P.noSourceText);
  return {
    // a pipe or a cable is named by its network (the long name of the piece with Ø and material is in the data tiles)
    title: (P && P.title) || nameOf(e) || e.type,
    sub: `Слой: ${e.layer || '—'}${e.phase ? ' · ' + (e.phase === 'demo' ? 'демонтаж' : 'монтаж') : ''}`,
    lines,
    rows,
    faults,
    kind: P ? (P.kind === 'power' ? 'power' : 'water') : 'obj',
    col: P && hexOk(P.col) ? P.col : '#4a8ef0',
    flow: !!P
  };
}
/** HTML of the card: the icon and the title, the data tiles by the viewing mode, the faults, the summary of the path, the buttons. */
function cardHtml(I, sel) {
  const mode = flowFxState.mode;
  const rows = I.rows.slice(0, ROWS_BY_MODE[mode] || 4);
  const lines = mode === 'view' ? [] : mode === 'run' ? I.lines.slice(0, 3) : I.lines;
  let h =
    '<div class="arh-t"><span class="arh-ic ' + I.kind + '" style="--c:' + esc(I.col) + '">' + IC[I.kind] + '</span>';
  h += '<div class="arh-tt"><b>' + esc(I.title) + '</b><span class="muted">' + esc(I.sub) + '</span></div>';
  h += sel ? '<span class="pill">Выбрано</span>' : '';
  h += '</div>';
  if (rows.length)
    h +=
      '<div class="arh-grid">' +
      rows
        .map(
          r =>
            '<div class="arh-cell' +
            (r[2] === 'bad' ? ' bad' : '') +
            '"><i>' +
            esc(r[0]) +
            '</i><b>' +
            esc(r[1]) +
            '</b></div>'
        )
        .join('') +
      '</div>';
  for (const f of I.faults) h += '<div class="arh-fault">' + IC.warn + '<span>' + esc(f) + '</span></div>';
  h += lines.map(l => '<div class="arh-l">' + l + '</div>').join('');
  h += '<div class="row">';
  if (sel) {
    h += '<button class="arbtn" data-ar="unpick">Снять</button>';
    if (I.flow) h += '<button class="arbtn ' + (flowFxState.anim ? 'on' : '') + '" data-ar="flow">Течение</button>';
    h +=
      '<button class="arbtn" data-ar="noteat">Заметка</button><button class="arbtn" data-ar="detail">Подробнее</button>';
  } else h += '<button class="arbtn on" data-ar="pick">Выбрать</button>';
  return h + '</div>';
}
/** The card at the bottom of the AR screen: the object under the crosshair (or the selected one) and the buttons. */
function plaque(AR, e, sel, nameOf) {
  let p = AR.el.querySelector('.arhover');
  if (!e) {
    if (p) p.hidden = true;
    AR.plaqueKey = '';
    if (uiHooks.arLayout) uiHooks.arLayout();
    return;
  }
  const I = arFocusInfo(e, nameOf);
  const key =
    e.id +
    '|' +
    sel +
    '|' +
    I.lines.join('~') +
    '|' +
    I.rows.join('~') +
    '|' +
    I.faults.join('~') +
    '|' +
    flowFxState.anim +
    '|' +
    flowFxState.mode;
  if (p && AR.plaqueKey === key) {
    if (p.hidden) {
      p.hidden = false;
      if (uiHooks.arLayout) uiHooks.arLayout();
    }
    return;
  }
  AR.plaqueKey = key;
  if (!p) {
    p = document.createElement('div');
    p.className = 'arhover';
    AR.el.appendChild(p);
  }
  p.hidden = false;
  p.innerHTML = cardHtml(I, sel);
  if (uiHooks.arLayout) uiHooks.arLayout();
}
/**
 * One step of the crosshair focus (call it from the frame loop): about six times a second casts a ray from the screen centre,
 * highlights the element it meets and refreshes the plaque. `pick(x, y)` is the ray caster of ar.js, `nameOf(e)` the display name of an element.
 */
export function arFocusTick(AR, now, pick, nameOf) {
  if (!AR.el || now - (AR.focusT || 0) < 160) return;
  AR.focusT = now;
  let h = null;
  if (!AR.calib && !AR.panel) {
    try {
      h = pick(window.innerWidth / 2, window.innerHeight / 2);
    } catch (err) {
      h = null;
    }
  }
  AR.focus = h && h.e ? h : null;
  const c = AR.el.querySelector('.arcross');
  if (c) c.classList.toggle('hit', !!AR.focus);
  hoverFxSet(AR.focus ? AR.focus.e.id : null);
  const sid = S.sel.size === 1 ? [...S.sel][0] : null;
  const se = sid != null ? byId(sid) : null;
  // during the binding the bottom of the screen belongs to the «Отметить» button
  const shown = AR.calib ? null : AR.focus ? AR.focus.e : se;
  plaque(AR, shown, !!shown && !!se && shown.id === se.id, nameOf);
}
/** Selects the element under the crosshair (or clears the selection when there is none); returns it. */
export function arSelectFocus(AR) {
  const e = AR.focus ? AR.focus.e : null;
  if (e) selSet([e.id]);
  else selClear();
  applySel3D();
  AR.focusT = 0;
  return e;
}
