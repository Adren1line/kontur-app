/**
 * ui/toolbar.js
 *
 * Toolbar: icons, buttons, snap popup.
 */
import { commandsState, startCmd } from '../blocks/commands/index.js';
import { askUnsaved, exportCatalog, exportProject, pickFile } from '../blocks/io/index.js';
import { fitPop, log } from '../blocks/uikit/index.js';
import {
  SNAPK_DEF,
  dirty,
  saveSnapK,
  snapCap,
  snapW,
  snappingState,
  viewRotSync,
  zoomExtents
} from '../blocks/view2d/index.js';
import { camTo, is3D } from '../blocks/view3d/index.js';
import { OSN, docView, documentState, modes, osTypes, uiHooks } from '../core/document.js';
import { $, cin, cv } from '../core/env.js';
import { clamp, fmtNum } from '../core/geom.js';
import { changed, fileMarkSaved, pushUndo, redo, snapshot, undo } from '../core/history.js';
import { emptyDocument, sample } from '../samples/sample.js';
import { openCatalog } from './catalog.js';
import { applyOverride } from './command-line.js';
import { toggleMode } from './keyboard.js';
import { hideMbmenu, menubarState, renderMbar } from './menubar.js';
import { renderHelp, showTab } from './side-panel.js';
import { saveUI, themeState } from './theme.js';

/* UI: tools, status, menus */
export const TOOL_SVG = {
  line: '<path d="M4 16L16 4"/><rect x="2.5" y="14.5" width="3" height="3"/><rect x="14.5" y="2.5" width="3" height="3"/>',
  pline: '<path d="M3 16l4-9 5 6 5-10"/>',
  rect: '<rect x="3" y="5" width="14" height="10"/>',
  circle: '<circle cx="10" cy="10" r="6.5"/><path d="M10 10h6.5"/>',
  arc: '<path d="M3.5 15A7.5 7.5 0 0 1 16.5 9"/>',
  text: '<path d="M5 5h10M10 5v11M8 16h4"/>',
  dim: '<path d="M3 7v9M17 7v9M3 11h14"/><path d="M1.8 12.2l2.4-2.4M15.8 12.2l2.4-2.4"/>',
  move: '<path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"/>',
  copy: '<rect x="3" y="3" width="10" height="10"/><path d="M7 17h10V7"/>',
  rotate: '<path d="M15.5 6.5A6.5 6.5 0 1 0 16.5 11"/><path d="M15.8 2.8v4h-4"/>',
  erase: '<path d="M8 17h9M3.5 12.5l7-7 5 5-6.5 6.5H8z"/><path d="M7 9l5 5"/>',
  wall: '<path d="M2 6.5h16M2 13.5h16"/><path d="M4 13.5l3-7M8 13.5l3-7M12 13.5l3-7M16 13.5l2-4.6"/>',
  door: '<path d="M2 16h3M15 16h3M5 16V4"/><path d="M5 4a12 12 0 0 1 10 12" stroke-dasharray="2 2.2"/>',
  window:
    '<path d="M1.5 6.5h4.5M14 6.5h4.5M1.5 13.5h4.5M14 13.5h4.5M6 6.5v7M14 6.5v7"/><path class="t" d="M6 9.3h8M6 10.7h8"/>',
  slab: '<path d="M2 11l8-5 8 5-8 5z"/><path d="M2 11v2.4l8 5 8-5V11"/>',
  ceilslab: '<path d="M2 6l8-4 8 4-8 4z"/><path d="M2 6v2.2l8 4 8-4V6"/><path d="M6 15h8M10 12.5v5" class="t"/>',
  socket: '<path d="M4.5 13.5a5.5 5.5 0 0 1 11 0"/><path d="M2.5 13.5h15M10 8V3.5M7 3.5h6"/>',
  switch: '<circle cx="8" cy="12.5" r="2.2"/><path d="M9.6 10.9l5-5M14.6 5.9l2 2"/><path d="M2.5 17h15"/>',
  light: '<circle cx="10" cy="10" r="6"/><path d="M5.8 5.8l8.4 8.4M14.2 5.8l-8.4 8.4"/>',
  eq: '<rect x="3.5" y="3" width="13" height="14"/><path d="M3.5 17L16.5 3"/>',
  wire: '<path d="M3 16c4 0 3-11 7-11s3 11 7 11"/><circle cx="3" cy="16" r="1.4"/><circle cx="17" cy="16" r="1.4"/>',
  duct: '<path d="M2 6h10a5 5 0 0 1 5 5v7"/><path d="M2 11.5h9a.5.5 0 0 1 .5.5v6"/>',
  vterm:
    '<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="2.8"/><path d="M5.4 5.4l2.6 2.6M14.6 5.4L12 8M5.4 14.6L8 12M14.6 14.6L12 12"/>',
  catalog:
    '<rect x="3" y="3" width="6" height="6"/><rect x="11" y="3" width="6" height="6"/><rect x="3" y="11" width="6" height="6"/><path d="M14 11v6M11 14h6"/>',
  pan: '<path d="M7 10V5a1.3 1.3 0 0 1 2.6 0v4M9.6 9V3.8a1.3 1.3 0 0 1 2.6 0V9M12.2 9V5a1.3 1.3 0 0 1 2.6 0v6.5c0 3.2-2 5.5-5 5.5-2.2 0-3.5-1-4.6-2.8L3.3 10.6a1.3 1.3 0 0 1 2.1-1.4L7 11"/>',
  zoomext: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><rect x="7" y="7" width="6" height="6"/>'
};
export const TOOLS = [
  ['line', 'Отрезок · L'],
  ['pline', 'Полилиния · PL'],
  ['rect', 'Прямоугольник · REC'],
  ['circle', 'Круг · C'],
  ['arc', 'Дуга по 3 точкам · A'],
  ['text', 'Текст · T'],
  ['dim', 'Линейный размер · DIM'],
  'BIM',
  ['wall', 'Стена · СТЕНА / WA'],
  ['door', 'Дверь · ДВЕРЬ / DR'],
  ['window', 'Окно · ОКНО / WIN'],
  ['slab', 'Перекрытие · ПЕРЕКР / SL'],
  ['ceilslab', 'Плита потолка над этажом · ПЛИТАПОТОЛКА'],
  ['catalog', 'Вставить из каталога · I'],
  'ИНЖ',
  ['socket', 'Розетка · РОЗ'],
  ['switch', 'Выключатель · ВЫКЛ'],
  ['light', 'Светильник · СВЕТ'],
  ['eq', 'Щит, распаячная коробка · ЩИТ'],
  ['wire', 'Кабельная трасса · ПРОВОД'],
  ['duct', 'Воздуховод · ВОЗД'],
  ['vterm', 'Диффузор, решётка, клапан · ВЕНТ'],
  null,
  ['move', 'Перенести · M'],
  ['copy', 'Копировать · CO'],
  ['rotate', 'Повернуть · RO'],
  ['erase', 'Стереть · E'],
  null,
  ['pan', 'Панорама · P'],
  ['zoomext', 'Показать всё · Z']
];
export const tb = $('#tools');
export function syncTools() {
  document
    .querySelectorAll('.tool')
    .forEach(b =>
      b.classList.toggle(
        'on',
        !!commandsState.cmd &&
          (commandsState.cmd.name === b.dataset.c ||
            commandsState.cmd.name === 'dev_' + b.dataset.c ||
            (commandsState.cmd.name === 'insert' && b.dataset.c === 'catalog'))
      )
    );
  cv.classList.toggle('pan', !!(commandsState.cmd && commandsState.cmd.pan));
  renderHelp();
}
export function syncModes() {
  document.querySelectorAll('.mode').forEach(b => {
    if (b.id === 'bAllSec') return;
    const on = b.dataset.v ? themeState.UI[b.dataset.v] !== false : !!modes[b.dataset.m];
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
const GLY = {
  end: '<rect x="3" y="3" width="10" height="10"/>',
  mid: '<path d="M8 2.5l6 10H2z"/>',
  cen: '<circle cx="8" cy="8" r="5.5"/>',
  gcen: '<circle cx="8" cy="8" r="5.5"/><path d="M5 8h6M8 5v6"/>',
  quad: '<path d="M8 2l6 6-6 6-6-6z"/>',
  int: '<path d="M3 3l10 10M13 3L3 13"/>',
  ext: '<path d="M1.5 8h3M6.5 8h3M11.5 8h3"/>',
  perp: '<path d="M2.5 13.5h11M2.5 13.5V2.5M2.5 8H8v5.5"/>',
  tan: '<circle cx="8" cy="9" r="4.5"/><path d="M2 3.5h12"/>',
  par: '<path d="M3 12l5-9M8 13l5-9"/>',
  near: '<path d="M3 3h10L3 13h10z"/>',
  ins: '<rect x="3" y="3" width="10" height="10"/><path d="M3 8h10"/>',
  port: '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/>',
  m3: '<path d="M2.5 5.5L8 2.5l5.5 3v6L8 14.5l-5.5-3z"/><path d="M2.5 5.5L8 8.5l5.5-3M8 8.5v6"/>'
};
const pop = $('#ospop');
function renderOsPop() {
  pop.innerHTML =
    '<h4>Объектная привязка · сила захвата</h4>' +
    Object.keys(OSN)
      .map(
        k =>
          `<label><input type="checkbox" id="os_${k}" data-k="${k}" ${osTypes[k] ? 'checked' : ''}><svg class="gl" viewBox="0 0 16 16">${GLY[k]}</svg>${OSN[k]}</label><input type="range" min="0" max="100" step="5" data-sk="${k}" value="${snappingState.SNAPK[k] ?? 50}" title="Сила: радиус захвата ${Math.round(snapCap(k))} пикс, приоритет ${fmtNum(snapW(k), 2)}">`
      )
      .join('') +
    `<div class="osfoot"><label style="gap:6px">Усилие отрыва <input type="range" min="0" max="12" step="1" id="osRel" value="${snappingState.SNAPREL}"><span id="osRelV">${snappingState.SNAPREL} пикс</span></label><button class="btn" id="osReset">По умолчанию</button><span class="hint">Больше сила — точка ловится издалека и выигрывает у соседних. Отрыв — на сколько пикселей нужно увести курсор дальше радиуса захвата, чтобы отпустить точку.</span></div>`;
}
export function hideMenus() {
  if (typeof menubarState.MB_OPEN !== 'undefined' && menubarState.MB_OPEN >= 0) {
    menubarState.MB_OPEN = -1;
    hideMbmenu();
    try {
      renderMbar();
    } catch (_) {}
  }
  const cm = $('#ctxmenu');
  if (cm) cm.hidden = true;
  const fm = $('#flymenu');
  if (fm) fm.hidden = true;
  pop.hidden = true;
  $('#snapmenu').hidden = true;
  $('#filemenu').hidden = true;
  const wm = $('#wsmenu');
  if (wm) wm.hidden = true;
  const pm = $('#pipemenu');
  if (pm) pm.hidden = true;
  if (uiHooks.closeDropdowns) uiHooks.closeDropdowns();
}
/** Shows a floating list at the point (x, y), moved and limited so that it stays inside the window (uikit/popfit.js). */
export function placePop(el, x, y) {
  fitPop(el, { x, y });
}
export function showSnapMenu(x, y) {
  const m = $('#snapmenu');
  m.innerHTML =
    '<div class="mh">Привязка для одной точки</div><button data-o="from">От… (смещение)</button><button data-o="m2p">Середина между 2 точками</button><hr>' +
    Object.keys(OSN)
      .map(k => `<button data-o="${k}"><svg class="gl" viewBox="0 0 16 16">${GLY[k]}</svg>${OSN[k]}</button>`)
      .join('') +
    '<hr><button data-o="none">Без привязки</button>';
  placePop(m, x, y);
}

/** «Новый чертёж»: the empty document (emptyDocument, as at a start without the example) in one undo step; leaves a sheet for the model plan. */
async function newProject() {
  if (!(await askUnsaved())) return log('Новый чертёж отменён');
  // out of a sheet first: its tab belongs to the project that goes away
  if (docView.vp != null || docView.ms) {
    const m = document.querySelector('#tabs [data-tab="m"]');
    if (m) m.click();
  }
  pushUndo();
  emptyDocument();
  docView.stageOv = undefined;
  changed();
  viewRotSync();
  zoomExtents();
  fileMarkSaved();
  log('Новый чертёж. Ctrl+Z вернёт прежний.');
}
/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initToolbar() {
  for (const t of TOOLS) {
    if (!t) {
      const s = document.createElement('div');
      s.className = 'tsep';
      tb.appendChild(s);
      continue;
    }
    if (typeof t === 'string') {
      const s = document.createElement('div');
      s.className = 'tsep';
      tb.appendChild(s);
      const l = document.createElement('div');
      l.className = 'tlabel';
      l.textContent = t;
      tb.appendChild(l);
      continue;
    }
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.c = t[0];
    b.title = t[1];
    b.setAttribute('aria-label', String(t[1]).split('·')[0].trim());
    b.innerHTML = `<svg viewBox="0 0 20 20">${TOOL_SVG[t[0]]}</svg>`;
    b.onclick = () => {
      startCmd(t[0]);
      cin.focus({ preventScroll: true });
    };
    tb.appendChild(b);
  }
  document.querySelectorAll('.mode:not(#bAllSec)').forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.v) {
          const k = b.dataset.v;
          themeState.UI[k] = themeState.UI[k] === false;
          saveUI();
          syncModes();
          log(
            `<${k === 'lwt' ? 'Веса линий' : k === 'dyn' ? 'Динамический ввод' : 'CAD-отображение'} ${themeState.UI[k] !== false ? 'вкл' : 'откл'}>`
          );
        } else toggleMode(b.dataset.m);
        cin.focus({ preventScroll: true });
      })
  );
  $('#polarInc').onchange = e => {
    documentState.polarInc = parseFloat(e.target.value);
    if (!modes.polar) toggleMode('polar');
    cin.focus({ preventScroll: true });
  };
  renderOsPop();
  pop.addEventListener('change', e => {
    const k = e.target.dataset.k;
    if (k) {
      osTypes[k] = e.target.checked;
      dirty();
    }
  });
  pop.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.sk) {
      snappingState.SNAPK[t.dataset.sk] = +t.value;
      t.title = `Сила: радиус захвата ${Math.round(snapCap(t.dataset.sk))} пикс, приоритет ${fmtNum(snapW(t.dataset.sk), 2)}`;
      saveSnapK();
    }
    if (t.id === 'osRel') {
      snappingState.SNAPREL = +t.value;
      $('#osRelV').textContent = snappingState.SNAPREL + ' пикс';
      saveSnapK();
    }
  });
  pop.addEventListener('click', e => {
    if (e.target.id === 'osReset') {
      snappingState.SNAPK = { ...SNAPK_DEF };
      snappingState.SNAPREL = 3;
      saveSnapK();
      renderOsPop();
    }
  });
  $('#bOs').onclick = e => {
    e.stopPropagation();
    const was = !pop.hidden;
    hideMenus();
    if (!was) {
      pop.hidden = false;
      // the button may be behind the «⋮» of the mode strip (layout.js smodesFit): the list opens over that button then
      let r = $('#bOs').getBoundingClientRect();
      if (!r.width && $('#smMore')) r = $('#smMore').getBoundingClientRect();
      pop.style.left = clamp(r.left - 160, 8, window.innerWidth - 560) + 'px';
    }
  };
  $('#snapmenu').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    hideMenus();
    applyOverride(b.dataset.o);
    cin.focus({ preventScroll: true });
  });
  $('#bFile').onclick = e => {
    e.stopPropagation();
    const m = $('#filemenu');
    const was = !m.hidden;
    hideMenus();
    if (!was) {
      const r = $('#bFile').getBoundingClientRect();
      placePop(m, r.right - 250, r.bottom + 6);
    }
  };
  $('#filemenu').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    hideMenus();
    const f = b.dataset.f;
    if (f === 'import' || f === 'open') pickFile(f === 'open' ? '.json' : '.ifc,.ifczip,.glb,.gltf,.obj');
    if (f === 'expProj') exportProject();
    if (f === 'expCat') exportCatalog();
    // 'sampleVilla' is not in the menu any more: the villa stays as the object of the regression tests
    if (f === 'sample' || f === 'sampleFlat' || f === 'sampleModern' || f === 'sampleVilla') {
      if (!(await askUnsaved())) return log('Загрузка примера отменена');
      const u = snapshot();
      sample(f === 'sampleModern' ? 'modern' : f === 'sampleVilla' ? 'villa' : f === 'sampleFlat' ? 'flat' : 'house');
      documentState.undoS = [u];
      changed();
      fileMarkSaved();
      zoomExtents();
      log(
        f === 'sampleModern'
          ? 'Загружен пример: двухэтажный дом 250 м² со вторым светом — все разделы, от отделки до вентиляции и листов'
          : f === 'sampleVilla'
            ? 'Загружен пример: одноэтажный дом 139 м² — все разделы, от отделки до вентиляции и листов'
            : f === 'sampleFlat'
              ? 'Загружен пример: двухуровневая квартира с кухней, санузлами и инженерией'
              : 'Загружен пример: дом 14 × 10 м со вторым светом, прачечной, кухней и спальнями'
      );
      if (is3D()) setTimeout(() => camTo('iso'), 60);
    }
    if (f === 'new') newProject();
    cin.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', e => {
    if (
      !e.target.closest('.pop') &&
      !e.target.closest('#mbar') &&
      !e.target.closest('#bOs') &&
      !e.target.closest('#bFile') &&
      !e.target.closest('#bMenu') &&
      !e.target.closest('#wsBtn') &&
      !e.target.closest('.tool[data-c=pipe]') &&
      !e.target.closest('.tool.fly')
    )
      hideMenus();
  });
  $('#bUndo').onclick = () => {
    undo();
    cin.focus({ preventScroll: true });
  };
  $('#bRedo').onclick = () => {
    redo();
    cin.focus({ preventScroll: true });
  };
  $('#bPanel').onclick = () => $('#side').classList.toggle('open');
  $('#bCat').onclick = () => openCatalog();
  document.querySelectorAll('.stabs button').forEach(b => (b.onclick = () => showTab(b.dataset.t)));
}
