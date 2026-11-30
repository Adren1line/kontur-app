import { byId } from '../../building/walls/walls.js';
import { esc } from '../../uikit/dom.js';
import { applySel3D } from '../../view3d/build.js';
import { flowFxState } from '../../view3d/flow-fx.js';
import { hoverFxSet } from '../../view3d/hover-fx.js';
import { S, uiHooks } from '../../../core/document.js';
import { fmt } from '../../../core/geom.js';
import { selClear, selSet } from '../../../core/model-api.js';

/**
 * blocks/views/ar/ar-focus
 *
 * Объект «под перекрестием» в AR: луч из центра камеры по сцене модели находит элемент, он подсвечивается (hover-fx блока view3d),
 * внизу экрана плашка с названием, слоем и ключевыми данными, кнопка «Выбрать» (или касание экрана) выделяет объект. У выделенной
 * трубы или провода включается подсветка всего пути и анимация течения (flow-fx блока view3d) — в плашке сводка пути.
 *
 * Модуль не хранит состояние сеанса: объект AR и функция выбора лучом (`pick(x, y)` → { e, p }) передаёт ar.js.
 */







/** Key data of an element for the plaque (nameOf — its display name): { title, sub, lines: [html strings] } (by the fields it has, not by its type). */
function arFocusInfo(e, nameOf) {
  const lines = [];
  const P = uiHooks.flowPathOf ? uiHooks.flowPathOf(e) : null;
  if (P) lines.push(...P.notes.map(esc));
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
  return {
    title: nameOf(e) || e.type,
    sub: `Слой: ${e.layer || '—'}${e.phase ? ' · ' + (e.phase === 'demo' ? 'демонтаж' : 'монтаж') : ''}`,
    lines,
    flow: !!P
  };
}
/** The plaque at the bottom of the AR screen: the object under the crosshair (or the selected one) and the buttons. */
function plaque(AR, e, sel, nameOf) {
  let p = AR.el.querySelector('.arhover');
  if (!e) {
    if (p) p.hidden = true;
    AR.plaqueKey = '';
    if (uiHooks.arLayout) uiHooks.arLayout();
    return;
  }
  const I = arFocusInfo(e, nameOf);
  const key = e.id + '|' + sel + '|' + I.lines.join('~') + '|' + flowFxState.anim;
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
  p.innerHTML = `<div class="arh-t"><b>${esc(I.title)}</b>${sel ? '<span class="pill" style="background:#0a84ff;color:#fff">Выбрано</span>' : ''}</div>
<div class="muted">${esc(I.sub)}</div>${I.lines.map(l => `<div class="arh-l">${l}</div>`).join('')}
<div class="row">${
    sel
      ? `<button class="arbtn" data-ar="unpick">Снять</button>${I.flow ? `<button class="arbtn ${flowFxState.anim ? 'on' : ''}" data-ar="flow">Течение</button>` : ''}<button class="arbtn" data-ar="noteat">Заметка</button><button class="arbtn" data-ar="detail">Подробнее</button>`
      : `<button class="arbtn on" data-ar="pick">Выбрать</button>`
  }</div>`;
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

