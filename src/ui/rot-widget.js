/**
 * ui/rot-widget.js
 *
 * Corner widget of the screen rotation: a compact plaque in the bottom-right corner of the plan field (and of the active
 * viewport window of a sheet) with the compass arrow (click — reset to 0°), the angle (click — type a number), the
 * buttons «⟲ 90°», «⟳ 90°» and «по линии». It only calls the helpers of ui/screen-rotate.js, so the command ПОВОРОТЭКРАНА
 * and the widget share one path. Hidden in 3D, in the specification and on a sheet outside an active window.
 */
import { viewAng } from '../blocks/view2d/index.js';
import { sceneState } from '../blocks/view3d/index.js';
import { winRotGet } from '../blocks/views/index.js';
import { docView } from '../core/document.js';
import { $ } from '../core/env.js';
import { fmt } from '../core/geom.js';
import { settledRect } from './reveal.js';
import { curAngle, degOf, setScreenAngle, startRotLine } from './screen-rotate.js';

/** Wraps SVG path markup into a 20×20 stroke icon (returns the markup string). */
const rwSvg = (b, c = '') =>
  `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${c}>${b}</svg>`;
const RW_ICON = {
  ccw: rwSvg('<path d="M5 8a6 6 0 1 1-.6 5.2"/><path d="M5 3.5V8h4.5"/>'),
  cw: rwSvg('<path d="M15 8a6 6 0 1 0 .6 5.2"/><path d="M15 3.5V8h-4.5"/>'),
  line: rwSvg(
    '<path d="M3 15L17 5"/><path d="M3 15h8"/><path d="M8.5 15a5.5 5.5 0 0 0-1.4-3.6" stroke-dasharray="1.5 2"/>'
  ),
  needle:
    '<svg viewBox="0 0 32 32" width="26" height="26"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><g class="rw-n"><path d="M16 5l4.2 11H11.8z" fill="var(--danger,#e06c6c)"/><path d="M16 27l-4.2-11h8.4z" fill="currentColor" fill-opacity=".45"/></g></svg>'
};
let rwRoot,
  rwNeedle,
  rwVal,
  rwKey = '',
  /** The lift over the bottom dock now, px (CSS `--rwUp`: a part of the transform, it moves with the shift from the right panel). */
  rwUp = 0;

/** True when the widget belongs to the current view: a plan (alone or beside 3D), or an active viewport window of a sheet. */
function rwWanted() {
  if (winRotGet() != null) return true;
  if (docView.vp != null || docView.ms) return false;
  return sceneState.viewMode === 'plan' || sceneState.viewMode === 'split';
}
/** What the widget gives way to, from the bottom up: the bottom panel, the command line over it and the row of actions of the selected object (tablet). */
const rwBelow = () => [$('#dock'), $('#cmdline'), $('#selBar')].filter(e => e && !e.hidden && e.offsetHeight);
/** Moves the widget above the bottom panel and the row of actions when they would share the corner (a narrow field or an open right panel). */
function rwAvoidDock() {
  let up = 0;
  if (document.documentElement.dataset.form !== 'phone') {
    // the places at the end of the movement: the right panel may be opening and the bottom panel unfolding at this moment
    const r = settledRect(rwRoot),
      foot = r.bottom + rwUp,
      h = r.bottom - r.top;
    for (const el of rwBelow()) {
      const d = settledRect(el);
      if (r.left < d.right && r.right > d.left && foot - up > d.top - 1 && foot - up - h < d.bottom)
        up = Math.round(foot - d.top + 8);
    }
  }
  if (up === rwUp) return;
  rwUp = up;
  if (up) rwRoot.style.setProperty('--rwUp', up + 'px');
  else rwRoot.style.removeProperty('--rwUp');
}
/** Redraws the widget from the current angle and view; cheap, runs on a timer and after clicks. */
function rwUpdate() {
  const show = rwWanted();
  rwRoot.hidden = !show;
  if (!show) return;
  const inWin = winRotGet() != null;
  const d = degOf(curAngle());
  const key = [
    d,
    inWin,
    viewAng(),
    window.innerWidth,
    window.innerHeight,
    rwBelow().map(e => e.offsetHeight),
    $('#app').className
  ].join('|');
  if (key === rwKey) return;
  rwKey = key;
  rwNeedle.style.transform = `rotate(${-d}deg)`;
  if (!rwVal.querySelector('input')) rwVal.textContent = `${fmt(d)}°`;
  rwRoot.classList.toggle('inwin', inWin);
  rwAvoidDock();
}
/** Turns the screen to an absolute angle (degrees) and refreshes. */
function rwApply(deg) {
  setScreenAngle(deg);
  rwKey = '';
  rwUpdate();
}
/** Replaces the angle text by an input; Enter applies, Esc or leaving cancels. */
function rwEditValue() {
  if (rwVal.querySelector('input')) return;
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.inputMode = 'decimal';
  inp.value = String(degOf(curAngle()));
  inp.setAttribute('aria-label', 'Угол экрана, °');
  rwVal.textContent = '';
  rwVal.appendChild(inp);
  inp.focus();
  inp.select();
  let done = false;
  const end = ok => {
    if (done) return;
    done = true;
    const v = parseFloat(inp.value.replace(',', '.').replace('−', '-'));
    inp.remove();
    rwKey = '';
    if (ok && isFinite(v)) rwApply(v);
    else rwUpdate();
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') end(true);
    else if (e.key === 'Escape') end(false);
  });
  inp.addEventListener('blur', () => end(false));
}
/** Builds the widget once and starts its refresh. */
export function initRotWidget() {
  const app = $('#app');
  if (!app || $('#rotw')) return;
  rwRoot = document.createElement('div');
  rwRoot.id = 'rotw';
  rwRoot.hidden = true;
  rwRoot.setAttribute('role', 'group');
  rwRoot.setAttribute('aria-label', 'Поворот экрана');
  const btn = (id, html, title) =>
    `<button type="button" id="${id}" title="${title}" aria-label="${title}">${html}</button>`;
  rwRoot.innerHTML =
    btn('rotCcw', RW_ICON.ccw + '<i>90°</i>', 'Повернуть экран на 90° против часовой стрелки') +
    btn(
      'rotCompass',
      RW_ICON.needle,
      'Компас: стрелка показывает, куда смотрит «север» плана. Щелчок — сбросить поворот экрана на 0°'
    ) +
    `<span id="rotVal" class="rw-val" role="button" tabindex="0" title="Угол экрана, °. Щелчок — ввести угол (против часовой стрелки)"></span>` +
    btn('rotCw', RW_ICON.cw + '<i>90°</i>', 'Повернуть экран на 90° по часовой стрелке') +
    btn('rotLine', RW_ICON.line, 'Повернуть экран по линии: щёлкните по стене или линии — она станет горизонтальной');
  app.appendChild(rwRoot);
  rwNeedle = rwRoot.querySelector('.rw-n');
  rwVal = rwRoot.querySelector('#rotVal');
  rwRoot.querySelector('#rotCcw').onclick = () => rwApply(degOf(curAngle()) + 90);
  rwRoot.querySelector('#rotCw').onclick = () => rwApply(degOf(curAngle()) - 90);
  rwRoot.querySelector('#rotCompass').onclick = () => rwApply(0);
  rwRoot.querySelector('#rotLine').onclick = () => startRotLine();
  rwVal.onclick = rwEditValue;
  rwVal.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      rwEditValue();
    }
  };
  window.addEventListener('resize', () => ((rwKey = ''), rwUpdate()));
  // the panels beside it: the widget starts with them, not at the next turn of the timer
  if (typeof MutationObserver !== 'undefined')
    for (const e of [app, $('#dock')])
      if (e) new MutationObserver(rwUpdate).observe(e, { attributes: true, attributeFilter: ['class'] });
  const timer = setInterval(rwUpdate, 150);
  if (timer && timer.unref) timer.unref();
  rwUpdate();
}
