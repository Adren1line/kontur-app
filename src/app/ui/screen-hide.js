import { selEnts } from '../blocks/commands/commands.js';
import { defineTools } from '../blocks/commands/tools.js';
import { log } from '../blocks/uikit/messages.js';
import { selChanged } from '../blocks/view2d/picking.js';
import { renderHooks } from '../blocks/view2d/render.js';
import { zoomToEnts } from '../blocks/view2d/viewport.js';
import { camTo } from '../blocks/view3d/build.js';
import { V3, is3D, sceneState } from '../blocks/view3d/scene.js';
import { S, hideAdd, hideCounts, hideDimOthers, hideReset, hideState, uiHooks } from '../core/document.js';
import { $ } from '../core/env.js';
import { afterChange } from '../core/history.js';
import { selSet } from '../core/model-api.js';

/**
 * ui/screen-hide.js
 *
 * On-screen visibility of single objects: «Скрыть выделенное», «Скрыть остальное», «Скрыть всё», «Вернуть всё» and
 * «Показать выделенное» (zoom to the selection) as commands, buttons of the «Сцена» tile and the context menu, plus the
 * plaque «Скрыто: N · Приглушено: M» over the field. The state itself is core/document.js (hideState): it is not in the
 * document S, not in the history, and sheets, prints and exports do not see it. Hidden objects are neither drawn nor
 * picked; the faded ones are drawn like a dimmed layer (plan: transparent, 3D: x-ray) and are not picked either.
 */









/** Shows what the buttons changed: selection without hidden objects, plan, 3D, plaque. */
function hideRefresh() {
  const keep = [...S.sel].filter(id => {
    const e = S.ents.find(x => x.id === id);
    return !e || hideState.hid.get(id) !== e.type;
  });
  if (keep.length !== S.sel.size) selSet(keep);
  selChanged();
  hideBadge();
}
/** Updates the plaque over the field: counts of hidden and faded objects; hidden when there are none. */
function hideBadge() {
  const b = $('#hideBadge');
  if (!b) return;
  const c = hideCounts();
  const t = [];
  if (c.hidden) t.push('Скрыто: ' + c.hidden);
  if (c.dimmed) t.push('Приглушено: ' + c.dimmed);
  b.textContent = t.join(' · ');
  b.hidden = !t.length;
}
/** «Скрыть выделенное»: the selected objects (and the openings in them) are neither drawn nor picked. */
function hideSelected() {
  const es = selEnts();
  if (!es.length) return log('Сначала выберите объекты', true);
  const n = hideAdd(es);
  hideRefresh();
  log(`Скрыто: ${n}. «Вернуть всё» показывает их снова`);
}
/** «Скрыть всё, кроме выделенного»: the rest is faded and cannot be picked; the selection stays as it is. */
function hideOthers() {
  const es = selEnts();
  if (!es.length) return log('Сначала выберите объекты', true);
  hideDimOthers(es);
  hideRefresh();
  log(`Приглушено: ${hideCounts().dimmed}. «Вернуть всё» снимает приглушение`);
}
/** «Скрыть всё»: every model object of the level is hidden, the field is empty. */
function hideEverything() {
  const n = hideAdd(S.ents.filter(e => e.vp == null));
  hideRefresh();
  log(`Скрыто: ${n}. «Вернуть всё» показывает их снова`);
}
/** «Вернуть всё»: everything hidden or faded by these buttons is shown as it was. */
function hideRestore() {
  const c = hideCounts();
  if (!c.hidden && !c.dimmed && !hideState.hid.size && !hideState.dim.size) return log('Нечего возвращать');
  hideReset();
  hideRefresh();
  log('Всё снова на месте');
}
/** «Показать выделенное»: the plan and the 3D camera are fitted to the selection (on a sheet only inside an active view window: the selection is fitted into it). */
function showSelected() {
  const es = selEnts();
  if (!es.length) return log('Сначала выберите объекты', true);
  // on a sheet only an active window takes it (views/sheet-win fits the selection into the window)
  if (renderHooks.sheet && renderHooks.sheet.on() && !(uiHooks.vpActive && uiHooks.vpActive())) return;
  const mode = sceneState.viewMode;
  if (mode === 'spec') return;
  if (mode !== '3d') zoomToEnts(es);
  if (is3D() && V3.inited) camTo('sel');
}
/** Command that runs fn at once and starts nothing to wait for. */
const instant = (t, a, fn) => ({
  t,
  a,
  m: () => {
    fn();
    return null;
  }
});
defineTools({
  hidesel: {
    command: instant('СКРЫТЬ', ['hide', 'скрыть', 'скрытьвыделенное'], hideSelected),
    title:
      'Скрыть выделенное: объекты не рисуются и не выбираются, только на экране (в листы, печать и экспорт не попадает) · СКРЫТЬ',
    icon: '<rect x="4" y="5" width="12" height="10" stroke-dasharray="2.4 2"/><path d="M3 17L17 3"/>',
    help: 'Скрыть выделенное: выбранные объекты (и проёмы в них) пропадают с плана и из 3D и не выбираются. Слои не меняются, документ тоже; «Вернуть всё» показывает всё снова.'
  },
  hideoth: {
    command: instant('СКРЫТЬОСТАЛЬНОЕ', ['hideothers', 'isolate', 'скрытьостальное', 'скрытьостал'], hideOthers),
    title: 'Скрыть всё, кроме выделенного: остальное тусклое и не выбирается, выделенное как есть · СКРЫТЬОСТАЛЬНОЕ',
    icon: '<rect class="t" x="3" y="3" width="14" height="14" stroke-dasharray="2 2"/><rect x="7" y="7" width="6" height="6"/>',
    help: 'Скрыть всё, кроме выделенного: остальные объекты этажа тусклые (как приглушённый слой) и не выбираются. «Вернуть всё» снимает приглушение.'
  },
  hideall: {
    command: instant('СКРЫТЬВСЁ', ['hideall', 'скрытьвсё', 'скрытьвсе'], hideEverything),
    title: 'Скрыть всё: поле пустое, только на экране · СКРЫТЬВСЁ',
    icon: '<rect x="3" y="3" width="14" height="14" stroke-dasharray="2 2.2"/><path d="M7.5 10h5"/>',
    help: 'Скрыть всё: все объекты этажа пропадают с экрана (документ, листы, спецификация и проверки не меняются). «Вернуть всё» показывает их снова.'
  },
  hideoff: {
    command: instant('ВЕРНУТЬВСЁ', ['unhide', 'showall', 'вернутьвсё', 'вернутьвсе'], hideRestore),
    title: 'Вернуть всё: снять скрытие и приглушение, сделанные кнопками видимости · ВЕРНУТЬВСЁ',
    icon: '<rect x="4" y="4" width="12" height="12"/><path d="M7.5 10.5l2 2 3.5-4.5"/>',
    help: 'Вернуть всё: показывает скрытое и снимает приглушение кнопок «Скрыть…». Слои, документ и история не затрагиваются.'
  },
  zoomsel: {
    command: instant('ПОКАЗАТЬВЫДЕЛЕННОЕ', ['zoomsel', 'zs', 'показатьвыделенное'], showSelected),
    title:
      'Показать выделенное: масштаб и центр по выбранному объекту или группе; в 3D камера нацеливается на него · ПОКАЗАТЬВЫДЕЛЕННОЕ',
    icon: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><circle cx="10" cy="10" r="2.6"/>',
    help: 'Показать выделенное: план вписывает выбранное с отступом (с учётом панелей над полем), 3D нацеливает камеру на него. На листе пока ничего не делает.'
  }
});

/** Plaque «Скрыто: N» over the field; a click returns everything. Called once by app/boot.js. */
export function initScreenHide() {
  const stage = $('#stage');
  if (stage && !$('#hideBadge')) {
    const b = document.createElement('button');
    b.id = 'hideBadge';
    b.hidden = true;
    b.title = 'Вернуть всё: показать скрытое и снять приглушение';
    b.onclick = () => hideRestore();
    stage.appendChild(b);
  }
  afterChange(() => {
    const b = $('#hideBadge');
    if (hideState.hid.size || hideState.dim.size || (b && !b.hidden)) hideBadge();
  }, 60);
}

