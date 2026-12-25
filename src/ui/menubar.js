/**
 * ui/menubar.js
 *
 * Menu bar and small dialogs.
 */
import { joinWallsCmd, openLevels, secondLight } from '../blocks/building/index.js';
import { openConverter } from '../blocks/catalog/index.js';
import { CMDS, eraseSel, mkFix, startCmd } from '../blocks/commands/index.js';
import { autoWirePanel, optimizeWiring, rerouteAll } from '../blocks/electrical/index.js';
import {
  exportLibrary,
  exportProject,
  ifcSmallToggle,
  openCadExport,
  pickFile,
  pickLibrary,
  saveIFC,
  saveKontur,
  wallsFromSelection
} from '../blocks/io/index.js';
import { PLUMB_CATS, leakZones, leakZonesSet, openSanLib, plumbShow, plumbShowSet } from '../blocks/plumbing/index.js';
import { openPrices, specSave } from '../blocks/spec/index.js';
import { esc, escNum, fitPop, hexOk, log, openWindow } from '../blocks/uikit/index.js';
import { cur, dirty, selChanged, zoomExtents } from '../blocks/view2d/index.js';
import { V3, sceneState, setNV, setView, sync3D } from '../blocks/view3d/index.js';
import { openVed, openViews } from '../blocks/views/index.js';
import { S, documentState, modes, phaseMode, pickable, uiHooks } from '../core/document.js';
import { $, APP_VER, cin } from '../core/env.js';
import { redo, save, undo } from '../core/history.js';
import { selAdd, selClear } from '../core/model-api.js';
import { NV } from '../core/xt.js';
import { openCatalog } from './catalog.js';
import { clipCopy, clipHas, clipPaste, clipSelN, dupSel, selectSimilar } from './context-menu.js';
import { toggleMode } from './keyboard.js';
import { openMEP } from './mep-dialog.js';
import { openProfiles } from './profiles-dialog.js';
import { wheelModeMenu } from './responsive.js';
import { popMs, revealCircle, stopReveal } from './reveal.js';
import { renderWS } from './side-panel.js';
import { openSkins } from './skins-panel.js';
import { CANV_LIGHT, ICONS, THEMES, UI_DEF, applyUI, saveUI, themeState } from './theme.js';
import { hideMenus } from './toolbar.js';
import { openVault } from './vault-ui.js';
import { openWT } from './wall-types-dialog.js';
import { TLBL, TT, WS } from './workspaces.js';

/* ---------- menu bar ---------- */
export const run = n => {
  if (CMDS[n]) startCmd(n);
  else log('Команда недоступна: ' + n, true);
};
const clickId = id => {
  const b = $('#' + id);
  if (b) b.click();
};
/** «Настройки → Черчение»: the toggles of the mode strip (grid, step, ortho, angles, snap, tracking, …) as menu items. */
function drawModeItems() {
  const m = (sel, n, k) => ({
    n,
    k,
    a: () => document.querySelector(`#status ${sel}`).click(),
    c: () => document.querySelector(`#status ${sel}`).classList.contains('on')
  });
  return [
    m('[data-m="grid"]', 'Сетка', 'F7'),
    m('[data-m="snap"]', 'Шаг', 'F9'),
    m('[data-m="ortho"]', 'Орто', 'F8'),
    m('[data-m="polar"]', 'Углы', 'F10'),
    m('[data-m="osnap"]', 'Привязка', 'F3'),
    m('[data-m="otrack"]', 'Слежение', 'F11'),
    m('[data-v="dyn"]', 'Динамический ввод'),
    m('[data-v="lwt"]', 'Веса линий'),
    m('[data-v="cad"]', 'Чертёж (CAD-отображение)')
  ];
}
export const MENUS = [
  {
    n: 'Файл',
    it: [
      { h: 'Проект' },
      { n: 'Новый чертёж', a: () => fileAct('new') },
      { n: 'Открыть проект…', k: '.kontur', a: () => pickFile('.kontur,.txt,.json') },
      { n: 'Пример: дом со вторым светом', a: () => fileAct('sample') },
      { n: 'Пример: квартира, 2 уровня', k: 'двухуровневая', a: () => fileAct('sampleFlat') },
      { n: 'Пример: дом 250 м², два этажа, все разделы', k: 'тестовая модель', a: () => fileAct('sampleModern') },
      '-',
      {
        n: 'Сохранить в браузере',
        k: 'автосохранение',
        a: () => {
          save();
          log('Проект сохранён в браузере');
        }
      },
      { n: 'Сохранить проект…', k: '.kontur', a: () => saveKontur() },
      { n: 'Экспорт проекта в JSON…', k: '.json', a: () => exportProject() },
      { n: 'Защита паролем…', k: 'шифрование', a: () => openVault() },
      { h: 'Библиотека моделей' },
      { n: 'Выгрузить всю библиотеку…', k: 'каталог + конвертор', a: () => exportLibrary() },
      { n: 'Загрузить библиотеку…', k: 'добавить', a: () => pickLibrary(false) },
      { n: 'Заменить библиотеку…', a: () => pickLibrary(true) },
      { h: 'Импорт и экспорт' },
      { n: 'Импорт модели…', k: 'IFC, IFCZIP, GLB, OBJ', a: () => pickFile('.ifc,.ifczip,.glb,.gltf,.obj') },
      { n: 'Импорт чертежа…', k: 'DWG, DXF', a: () => pickFile('.dwg,.dxf') },
      { n: 'Экспорт в DWG / DXF…', k: 'план, листы, 3D', a: () => openCadExport() },
      { n: 'Спецификация в Excel…', k: '.xlsx, с ценами', a: () => specSave('xlsx') },
      { n: 'Спецификация в CSV…', k: '.csv, с ценами', a: () => specSave('csv') },
      { n: 'Цены спецификации…', k: 'файлы цен .xlsx / .csv', a: () => openPrices() },
      { n: 'Ведомости…', k: 'таблицы проекта по категориям, на лист', a: () => openVed({}) },
      { n: 'Экспорт в IFC…', k: 'IFC4, все этажи', a: () => saveIFC() },
      { n: 'Экспорт в IFC (сжатый)…', k: '.ifczip, в 4–5 раз меньше', a: () => saveIFC(true) },
      {
        n: 'IFC: без мелких деталей — вкл./выкл.',
        k: 'клипсы, саморезы, заглушки',
        a: () => ifcSmallToggle()
      },
      {
        n: 'Сечение профиля из DXF…',
        a: () => {
          const d = $('#dxfIn');
          if (d) d.click();
          else log('Импорт DXF недоступен', true);
        }
      },
      { n: 'Печать текущего вида…', k: 'Ctrl+P', a: () => window.print() },
      { h: 'Программа' },
      { n: 'О программе', a: () => openAbout() }
    ]
  },
  {
    n: 'Правка',
    it: [
      { n: 'Отменить', k: 'Ctrl+Z', a: () => undo(), d: () => !documentState.undoS.length },
      { n: 'Вернуть', k: 'Ctrl+Y', a: () => redo(), d: () => !documentState.redoS.length },
      '-',
      { n: 'Вырезать', k: 'Ctrl+X', a: () => clipCopy(true), d: () => !clipSelN() },
      { n: 'Копировать', k: 'Ctrl+C', a: () => clipCopy(false), d: () => !clipSelN() },
      { n: 'Вставить', k: 'Ctrl+V', a: () => clipPaste(cur.in ? cur.r.p : null), d: () => !clipHas() },
      { n: 'Дублировать', k: 'Ctrl+D', a: () => dupSel(), d: () => !clipSelN() },
      { n: 'Удалить', k: 'Del', a: () => eraseSel(), d: () => !S.sel.size },
      '-',
      {
        n: 'Выбрать всё',
        k: 'Ctrl+A',
        a: () => {
          S.ents.forEach(x => pickable(x) && selAdd(x.id));
          selChanged();
        }
      },
      { n: 'Выбрать подобные', a: () => selectSimilar(), d: () => !S.sel.size },
      {
        n: 'Снять выделение',
        k: 'Esc',
        a: () => {
          selClear();
          selChanged();
        }
      }
    ]
  },
  {
    n: 'Вид',
    it: [
      { n: 'План', a: () => setView('plan'), c: () => sceneState.viewMode === 'plan' },
      { n: 'План + 3D', a: () => setView('split'), c: () => sceneState.viewMode === 'split' },
      { n: '3D', a: () => setView('3d'), c: () => sceneState.viewMode === '3d' },
      { n: 'Спецификация', a: () => setView('spec'), c: () => sceneState.viewMode === 'spec' },
      '-',
      { n: 'Показать всё', k: '2×СКМ', a: () => zoomExtents() },
      { n: 'Показать выделенное', a: () => startCmd('zoomsel') },
      { n: 'Повернуть экран', a: () => startCmd('rotscr') },
      { n: 'Скрыть выделенное', a: () => startCmd('hidesel') },
      { n: 'Скрыть всё, кроме выделенного', a: () => startCmd('hideoth') },
      { n: 'Скрыть всё', a: () => startCmd('hideall') },
      { n: 'Вернуть всё', a: () => startCmd('hideoff') },
      '-',
      { n: 'Сетка', k: 'F7', a: () => toggleMode('grid'), c: () => modes.grid },
      { n: 'Вид инженерных сетей', a: () => setNV(!NV.on), c: () => NV.on },
      ...Object.entries(PLUMB_CATS).map(([k, c]) => ({
        n: 'Сантехника: ' + c.n.toLowerCase(),
        a: () => {
          plumbShowSet(k, !plumbShow[k]);
          renderWS();
          if (V3.inited) sync3D();
          dirty();
        },
        c: () => plumbShow[k]
      })),
      {
        n: 'Зоны протечек',
        a: () => {
          leakZonesSet(!leakZones.on);
          renderWS();
          dirty();
        },
        c: () => leakZones.on
      },
      { n: 'Правая панель', a: () => clickId('sideTog'), c: () => !$('#app').classList.contains('sidehide') },
      '-',
      { h: 'Виды и объект' },
      { n: 'Проектные виды…', a: () => openViews() },
      { n: 'Дополненная реальность (AR)', k: 'AR', a: () => run('ar') },
      { n: 'Заметки с объекта…', a: () => uiHooks.openArNotes && uiHooks.openArNotes() },
      { n: 'Проверка датчиков телефона…', a: () => uiHooks.arSensorCheck && uiHooks.arSensorCheck() },
      { h: 'Стадия и режимы' },
      { n: 'Стадия черчения…', a: () => clickId('stageBtn') },
      { n: 'Режимы: сети, светорасчёт, AR…', a: () => clickId('bModes') },
      { h: 'Фазы' },
      {
        n: 'План демонтажа',
        a: () => uiHooks.phaseOpen && uiHooks.phaseOpen('demo'),
        c: () => phaseMode() === 'demo'
      },
      {
        n: 'План монтажа',
        a: () => uiHooks.phaseOpen && uiHooks.phaseOpen('new'),
        c: () => phaseMode() === 'new'
      },
      {
        n: 'Модель без демонтажа',
        a: () => uiHooks.phaseOpen && uiHooks.phaseOpen(null),
        c: () => phaseMode() === 'model'
      }
    ]
  },
  {
    n: 'Вставка',
    /** Built from the workspaces: the same groups and names as the toolbar. */
    get it() {
      return insertMenu();
    }
  },
  {
    n: 'Рисование',
    it: [
      { h: 'Линии и фигуры' },
      { n: 'Отрезок', k: 'L', a: () => run('line') },
      { n: 'Полилиния', k: 'PL', a: () => run('pline') },
      { n: 'Прямоугольник', k: 'REC', a: () => run('rect') },
      { n: 'Многоугольник', k: 'POL', a: () => run('polygon') },
      { n: 'Круг', k: 'C', a: () => run('circle') },
      { n: 'Дуга', k: 'A', a: () => run('arc') },
      { n: 'Эллипс', k: 'EL', a: () => run('ellipse') },
      { n: 'Сплайн', k: 'SPL', a: () => run('spline') },
      { n: 'Прямая', k: 'XL', a: () => run('xline') },
      { n: 'Луч', k: 'RAY', a: () => run('ray') },
      { n: 'Точка', k: 'PO', a: () => run('point') },
      { h: 'Штриховка и разметка' },
      { n: 'Штриховка', k: 'H', a: () => run('hatch') },
      { n: 'Облако изменений', a: () => run('revcloud') },
      { n: 'Поделить', k: 'DIV', a: () => run('divide') },
      { n: 'Разметить', k: 'ME', a: () => run('measure') },
      { h: 'Размеры' },
      { n: 'Размер линейный', k: 'DIM', a: () => run('dim') },
      { n: 'Размер параллельный', k: 'DAL', a: () => run('dimal') },
      { n: 'Размер угловой', k: 'DAN', a: () => run('dimang') },
      { n: 'Радиус', k: 'DRA', a: () => run('dimrad') },
      { n: 'Диаметр', k: 'DDI', a: () => run('dimdia') },
      { n: 'Размерная цепь', k: 'DCO', a: () => run('dimcont') },
      { n: 'Базовые размеры', k: 'DBA', a: () => run('dimbase') }
    ]
  },
  {
    n: 'Изменить',
    it: [
      { h: 'Положение и форма' },
      { n: 'Перенести', k: 'M', a: () => run('move') },
      { n: 'Копировать', k: 'CO', a: () => run('copy') },
      { n: 'Повернуть', k: 'RO', a: () => run('rotate') },
      { n: 'Зеркало', k: 'MI', a: () => run('mirror') },
      { n: 'Масштаб', k: 'SC', a: () => run('scale') },
      { n: 'Растянуть', k: 'S', a: () => run('stretch') },
      { n: 'Увеличить', k: 'LEN', a: () => run('lengthen') },
      { n: 'Подобие', k: 'O', a: () => run('offset') },
      { n: 'Массив', a: () => run('array') },
      { h: 'Обрезка и соединение' },
      { n: 'Обрезать', k: 'TR', a: () => run('trimx') },
      { n: 'Удлинить', k: 'EX', a: () => run('extend') },
      { n: 'Сопряжение', k: 'F', a: () => run('fillet') },
      { n: 'Фаска', k: 'CHA', a: () => run('chamfer') },
      { n: 'Разорвать', k: 'BR', a: () => run('break') },
      { n: 'Соединить', k: 'J', a: () => run('join') },
      { n: 'Расчленить', k: 'X', a: () => run('explode') },
      { n: 'Копировать свойства', k: 'КС', a: () => run('matchprop') },
      { h: 'Стены' },
      { n: 'Стены по линиям', k: 'из DWG', a: () => wallsFromSelection(), d: () => !S.sel.size },
      { n: 'Состыковать стены', k: 'углы и примыкания', a: () => joinWallsCmd() },
      {
        n: 'Второй свет',
        k: 'стены на два этажа',
        a: () => secondLight(S.ents.filter(e => S.sel.has(e.id))),
        d: () => !S.sel.size
      },
      { h: 'Измерения' },
      { n: 'Расстояние', k: 'DI', a: () => run('dist') },
      { n: 'Площадь', k: 'AA', a: () => run('area') },
      { n: 'Координаты точки', k: 'ID', a: () => run('idpt') }
    ]
  },
  {
    n: 'Сервис',
    it: [
      { h: 'Типы и библиотеки' },
      { n: 'Типы стен…', a: () => openWT(S.curWt) },
      { n: 'Сечения профилей…', a: () => openProfiles() },
      { n: 'Каталог моделей…', a: () => openCatalog() },
      { n: 'Каталог моделей сантехники…', a: () => openSanLib() },
      { n: 'Контур Конвертор…', k: 'модели → каталог', a: () => openConverter() },
      { n: 'Свои модели изделий…', k: 'своя графика заводских', a: () => openSkins() },
      { h: 'Инженерные системы' },
      { n: 'Группы и системы…', a: () => openMEP('el') },
      { n: 'Щит…', a: () => openMEP('panel') },
      { n: 'Коллектор…', a: () => openMEP('coll') },
      { n: 'Оптимизировать проводку', a: () => optimizeWiring() },
      { n: 'Дотянуть устройства до щита', a: () => autoWirePanel() },
      { n: 'Перетрассировать все провода', a: () => rerouteAll() },
      { h: 'Проект' },
      { n: 'Проверки проекта', a: () => uiHooks.openDropdown && uiHooks.openDropdown('iss') },
      { n: 'Спецификация', a: () => setView('spec') }
    ]
  },
  {
    n: 'Настройки',
    it: [
      { n: 'Интерфейс…', a: () => openUI() },
      { n: 'Объектная привязка…', k: 'F3', a: () => setTimeout(() => clickId('bOs'), 0) },
      { n: 'Стили текста и размеров…', k: 'шрифты, окончания', a: () => uiHooks.textStyles && uiHooks.textStyles() },
      { n: 'Кнопки команды СТЕНА…', k: 'наружная, внутренняя, перегородка', a: () => openWT(S.curWt) },
      { h: 'Черчение' },
      ...drawModeItems(),
      '-',
      ...wheelModeMenu(),
      { h: 'Оформление' },
      {
        n: 'Студия',
        a: () => {
          themeState.UI.theme = 'mac';
          saveUI();
        },
        c: () => themeState.UI.theme === 'mac'
      },
      {
        n: 'Калька',
        a: () => {
          themeState.UI.theme = 'kalka';
          saveUI();
        },
        c: () => themeState.UI.theme === 'kalka'
      },
      {
        n: 'Тёмная тема',
        a: () => {
          themeState.UI.theme = 'dark';
          saveUI();
        },
        c: () => themeState.UI.theme === 'dark'
      },
      {
        n: 'Графит',
        a: () => {
          themeState.UI.theme = 'graphite';
          saveUI();
        },
        c: () => themeState.UI.theme === 'graphite'
      },
      {
        n: 'Светлая тема',
        a: () => {
          themeState.UI.theme = 'light';
          saveUI();
        },
        c: () => themeState.UI.theme === 'light'
      }
    ]
  },
  {
    n: 'Справка',
    it: [
      { n: 'Горячие клавиши и команды…', a: () => openHelp() },
      { n: 'О программе', a: () => openAbout() }
    ]
  }
];
/** «Вставка»: the workspaces' tools in the same groups and with the same names as the toolbar. */
const INS_SKIP = { draft: 1, views: 1, proj: 1 };
/** Not «things to insert»: operations and calculations (they stay in their menus and the toolbar). */
const INS_NOT = { joinwalls: 1, lcalc: 1, zmerge: 1, ztrans: 1 };
const INS_EXTRA = {
  plumb: [
    ['Смеситель для раковины', 'mixer'],
    ['Вывод воды со стены', 'wout', 'планка, водорозетки, выпуск К1'],
    ['Душевая система', 'shsys'],
    ['Гигиенический душ', 'hyg'],
    ['Коллекторный узел', 'manifold'],
    ['Гидрозатвор', 'vtrap', 'Viega, для техники']
  ]
};
function insertMenu() {
  const out = [];
  for (const w of WS) {
    if (INS_SKIP[w.id]) continue;
    out.push({ h: w.n });
    for (const [, list] of w.g)
      for (const t of list) {
        if (INS_NOT[t]) continue;
        // the menu has room: the fuller name when it is short enough, else the palette label
        const tt = String(TT[t] || '')
          .split('·')[0]
          .split(':')[0]
          .trim();
        const n = (tt && tt.length <= 28 ? tt : TLBL[t]) || (CMDS[t] && CMDS[t].t) || t;
        // a short command to type (≤ 6 letters), not a long command name that reads like a typo
        const al = CMDS[t] ? [CMDS[t].t, ...(CMDS[t].a || [])].filter(x => x && x.length <= 6 && !/\s/.test(x)) : [];
        const k = al.length ? al.sort((a, b) => a.length - b.length)[0].toUpperCase() : '';
        out.push({
          n,
          k: k.toUpperCase() === n.toUpperCase() ? '' : k,
          a: () => (t === 'level' ? openLevels() : t === 'catalog' ? openCatalog() : run(t))
        });
      }
    for (const [n, k, hint] of INS_EXTRA[w.id] || [])
      out.push({
        n,
        k: hint || '',
        a: () => {
          mkFix.k = k;
          run('fix');
        }
      });
  }
  out.push(
    { h: 'Оформление' },
    { n: 'Текст', a: () => run('text') },
    { n: 'Размер', k: 'DIM', a: () => run('dim') },
    { n: 'Выноска', a: () => run('note') }
  );
  return out;
}
function fileAct(f) {
  const b = document.querySelector(`#filemenu [data-f="${f}"]`);
  if (b) b.click();
}
/** Mutable state of this module that other modules read or change. */
export const menubarState = {
  MB_OPEN: -1
};
/** Sets the state of the burger button: «open» while its menu (or the phone drawer) is open; the CSS turns the burger into the logo. */
export function syncBurger() {
  const b = $('#bMenu');
  if (!b) return;
  const de = document.documentElement;
  const open =
    menubarState.MB_OPEN === 0 || !!(de && de.classList && de.classList.contains('mopen') && !de.__drawerClosing);
  b.classList.toggle('open', open);
  b.setAttribute('aria-expanded', open ? 'true' : 'false');
}
export function renderMbar() {
  const m = $('#mbar');
  m.innerHTML =
    MENUS.map(
      (M, i) => `<button data-mi="${escNum(i)}" class="${menubarState.MB_OPEN === i ? 'on' : ''}">${M.n}</button>`
    ).join('') +
    `<button class="mbmore" data-mx="1" title="Остальные пункты меню" aria-label="Меню: ещё" aria-haspopup="menu" hidden>⋮</button><span class="mbsp"></span><span class="hint mbproj">${esc(document.querySelector('#top .file') ? document.querySelector('#top .file').textContent : '')}</span>`;
  mbarFit();
  syncBurger();
}
/** Форма «телефон»: безопасно и вне браузера (тесты без DOM). */
function isPhoneForm() {
  const de = typeof document !== 'undefined' && document.documentElement;
  return !!(de && de.dataset && de.dataset.form === 'phone');
}

/** The menu bar never runs under its neighbours: the items that do not fit hide behind the «⋮» button (mbarMore lists them). */
function mbarFit() {
  const m = $('#mbar');
  if (!m || !m.querySelector) return;
  const more = m.querySelector('.mbmore');
  const items = [...m.querySelectorAll('[data-mi]')];
  items.forEach(b => (b.hidden = false));
  if (more) more.hidden = true;
  if (!more || isPhoneForm() || !m.clientWidth || typeof getComputedStyle !== 'function') return;
  const cs = getComputedStyle(m);
  const room = () => m.clientWidth - parseFloat(cs.paddingRight || 0) - 1;
  const used = () => {
    const last = [...m.querySelectorAll('[data-mi]:not([hidden]), .mbmore:not([hidden])')].pop();
    return last ? last.offsetLeft + last.offsetWidth - m.offsetLeft - parseFloat(cs.paddingLeft || 0) : 0;
  };
  if (used() <= room()) return;
  more.hidden = false;
  for (let i = items.length - 1; i > 0 && used() > room(); i--) items[i].hidden = true;
}
/** The menus hidden by mbarFit, as a list under the «⋮» button; a press opens that menu under the same button. */
function mbarMore(btn) {
  const r = btn.getBoundingClientRect();
  const hid = [...$('#mbar').querySelectorAll('[data-mi][hidden]')].map(b => +b.dataset.mi);
  const p = $('#mbmenu');
  p.innerHTML = hid.map(i => `<button data-mo="${i}"><span>${esc(MENUS[i].n)}</span><kbd>▸</kbd></button>`).join('');
  p.dataset.more = '1';
  // the list of the hidden menus counts as an open menu (Esc, a press elsewhere and the hover over the bar treat it so)
  menubarState.MB_OPEN = 99;
  p.hidden = false;
  p.style.left = Math.round(r.left) + 'px';
  p.style.top = Math.round(r.bottom + 2) + 'px';
  if (!isPhoneForm()) fitPop(p, { anchor: r, gap: 2, align: 'right' });
  p.onclick = ev => {
    const b = ev.target.closest('[data-mo]');
    if (!b) return;
    ev.stopPropagation();
    delete p.dataset.more;
    openMenu(+b.dataset.mo, { getBoundingClientRect: () => r });
  };
}
/** Opens the drop-down of a menu bar item under its button, or under another anchor (the burger opens «Файл»). */
export function openMenu(i, anchor) {
  const M = MENUS[i];
  if (!M) return;
  menubarState.MB_OPEN = i;
  renderMbar();
  const b = anchor || $(`#mbar [data-mi="${i}"]`);
  const r = b.getBoundingClientRect();
  const p = $('#mbmenu');
  p.onclick = null;
  delete p.dataset.more;
  p.innerHTML = M.it
    .map((x, j) =>
      x === '-'
        ? '<hr>'
        : x.h
          ? `${j ? '<hr>' : ''}<div class="mh">${esc(x.h)}</div>`
          : `<button data-mj="${j}" ${x.d && x.d() ? 'disabled' : ''}><span>${x.c ? (x.c() ? '✓ ' : '<i style="display:inline-block;width:1em"></i>') : ''}${esc(x.n)}</span>${x.k ? `<kbd>${esc(x.k)}</kbd>` : ''}</button>`
    )
    .join('');
  const busy = !!p.__rv;
  if (busy) stopReveal(p); // the list goes on from the circle it has reached
  const was = !p.hidden && !busy;
  p.hidden = false;
  p.style.left = Math.round(r.left) + 'px';
  p.style.top = Math.round(r.bottom + 2) + 'px';
  // the phone shows the list as a drawer (CSS); elsewhere it opens under the button inside the window
  if (!isPhoneForm()) fitPop(p, { anchor: r, gap: 2 });
  // a closed list grows as a circle from the button that opened it; a list that is open just changes its content
  p.__rvAnchor = r;
  // the burger's menu is the side menu (340 ms); the lists of the menu bar open a little faster, like every drop-down list
  p.__rvMs = anchor && anchor.id === 'bMenu' ? 0 : popMs();
  if (!was) revealCircle(p, r, true, null, p.__rvMs);
}
/** Hides the list of the menu bar: it shrinks into the circle it grew from (ui/reveal.js); with no motion it hides at once. */
export function hideMbmenu() {
  const p = $('#mbmenu');
  if (!p || p.hidden) return;
  revealCircle(
    p,
    p.__rvAnchor,
    false,
    () => {
      // opened again while it was shrinking: the new menu stays
      if (menubarState.MB_OPEN < 0) p.hidden = true;
    },
    p.__rvMs
  );
}
function closeMenu() {
  menubarState.MB_OPEN = -1;
  hideMbmenu();
  renderMbar();
}
/* ---------- dialogs ---------- */
/** A simple window with an HTML body, on the common frame (openWindow); w is an old width in px, mapped to a size class. Returns the window element. */
function miniDlg(id, title, html, w) {
  return openWindow({ id, title, body: html, size: w || 620, cls: 'mini' }).el;
}
function openUI() {
  const sel = (id, opts, v) =>
    `<select id="${id}">${opts.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const th = THEMES[themeState.UI.theme] || THEMES.dark;
  const col = (id, v, def, label) =>
    `<label>${label}<span class="colrow"><input type="color" data-nopal id="${id}" value="${hexOk(v) ? v : def}"><button class="btn" data-rst="${id}">авто</button></span></label>`;
  const win = openWindow({
    id: 'uidlg',
    title: 'Настройки интерфейса',
    size: 'm',
    footer: [
      {
        n: 'Сбросить всё',
        id: 'uiReset',
        danger: true,
        a: () => {
          themeState.UI = { ...UI_DEF };
          saveUI();
          openUI();
        }
      }
    ],
    body: `<div class="win-form two">
    <label>Тема панелей${sel(
      'uiTheme',
      Object.entries(THEMES).map(([k, t]) => [k, t.n]),
      themeState.UI.theme
    )}</label>
    <label>Размер иконок инструментов${sel(
      'uiIcon',
      Object.entries(ICONS).map(([k, t]) => [k, `${t.n} · ${t.t} пикс`]),
      themeState.UI.icon
    )}</label>
    <label>Панель инструментов${sel(
      'uiTlab',
      [
        ['labels', 'значки с подписями'],
        ['icons', 'только значки (компактно)']
      ],
      themeState.UI.tlab || 'labels'
    )}</label>
    ${col('uiCanvas', themeState.UI.canvas, th.canvas, 'Фон чертежа')}${col('uiGrid', themeState.UI.grid, CANV_LIGHT ? '#465060' : '#96a5b9', 'Цвет сетки')}
    ${col('uiAccent', themeState.UI.accent, '#e9ab45', 'Акцентный цвет')}${col('uiSel', themeState.UI.sel, '#5b8def', 'Цвет выделения')}
    <label>Размер шрифта интерфейса${sel(
      'uiFont',
      [11, 12, 13, 14, 15, 16].map(v => [v, v + ' пикс']),
      themeState.UI.font
    )}</label>
    <label class="chk"><input type="checkbox" id="uiFileRemind" ${themeState.UI.fileRemind !== 0 ? 'checked' : ''}> Напоминать о сохранении в файл (если проект не сохранён больше 10 минут)</label>
    <label>Перекрестие курсора${sel(
      'uiCross',
      [
        [20, 'короткое'],
        [60, 'стандартное'],
        [160, 'длинное'],
        [5000, 'во весь экран']
      ],
      themeState.UI.cross
    )}</label></div>
    <div class="win-form"><div class="sech">Фон чертежа — быстрый выбор</div><div class="btnrow">${[
      ['#16191d', 'Тёмный'],
      ['#1c2633', 'Синий ночной'],
      ['#2a2d31', 'Серый'],
      ['#fbfbf9', 'Белый'],
      ['#f4efe2', 'Калька']
    ]
      .map(
        ([c, n]) =>
          `<button class="btn" data-cv="${c}"><i style="display:inline-block;width:12px;height:12px;border-radius:2px;background:${c};border:1px solid var(--line);margin-right:6px;vertical-align:-1px"></i>${n}</button>`
      )
      .join('')}</div>
    <p class="hint">На светлом фоне светлые цвета слоёв автоматически затемняются, чтобы линии оставались видны. Настройки хранятся в этом браузере.</p></div>`
  });
  const d = win.el;
  const q = x => d.querySelector(x);
  const set = (k, v) => {
    themeState.UI[k] = v;
    saveUI();
  };
  q('#uiTheme').onchange = e => {
    set('theme', e.target.value);
    openUI();
  };
  q('#uiIcon').onchange = e => set('icon', e.target.value);
  q('#uiTlab').onchange = e => {
    set('tlab', e.target.value);
    applyUI();
    window.dispatchEvent(new Event('resize'));
  };
  q('#uiFont').onchange = e => set('font', +e.target.value);
  q('#uiCross').onchange = e => set('cross', +e.target.value);
  q('#uiFileRemind').onchange = e => set('fileRemind', e.target.checked ? 1 : 0);
  for (const [id, k] of [
    ['uiCanvas', 'canvas'],
    ['uiGrid', 'grid'],
    ['uiAccent', 'accent'],
    ['uiSel', 'sel']
  ])
    q('#' + id).oninput = e => set(k, e.target.value);
  d.querySelectorAll('[data-rst]').forEach(
    b =>
      (b.onclick = () => {
        const k = { uiCanvas: 'canvas', uiGrid: 'grid', uiAccent: 'accent', uiSel: 'sel' }[b.dataset.rst];
        set(k, '');
        openUI();
      })
  );
  d.querySelectorAll('[data-cv]').forEach(
    b =>
      (b.onclick = () => {
        set('canvas', b.dataset.cv);
        openUI();
      })
  );
}
/** The window «Горячие клавиши и команды» (a table of the commands and their aliases). */
export function openHelp() {
  const keys = [
    ['Ctrl+Z / Ctrl+Y', 'Отменить / вернуть'],
    ['Ctrl+C / X / V / D', 'Копировать / вырезать / вставить / дублировать'],
    ['Ctrl+A', 'Выбрать всё'],
    ['Del', 'Удалить выбранное'],
    ['Esc', 'Отмена команды / снять выделение'],
    ['Enter, Пробел', 'Ввод / повтор последней команды'],
    ['ПКМ', 'Контекстное меню'],
    ['Shift+ПКМ', 'Привязка для одной точки'],
    ['СКМ (зажать)', 'Панорама; двойной щелчок — показать всё'],
    ['Колесо', 'Масштаб'],
    ['F3 / F7 / F8 / F9 / F10 / F11', 'Привязка / сетка / орто / шаг / полярное / отслеживание']
  ];
  const cmds = Object.entries(CMDS).map(([k, c]) => [c.t, (c.a || []).join(', ')]);
  miniDlg(
    'helpdlg',
    'Горячие клавиши и команды',
    `<div class="sech">Клавиши</div><dl class="props">${keys.map(([a, b]) => `<dt><kbd>${a}</kbd></dt><dd style="text-align:left">${b}</dd>`).join('')}</dl><div class="sech" style="margin-top:10px">Команды (вводятся в командной строке)</div><div class="tblwrap" style="max-height:360px;overflow:auto"><table class="mtbl"><thead><tr><th>Команда</th><th>Псевдонимы</th></tr></thead><tbody>${cmds.map(([a, b]) => `<tr><td>${esc(a)}</td><td style="font-family:var(--f-mono)">${esc(b)}</td></tr>`).join('')}</tbody></table></div>`,
    720
  );
}
function openAbout() {
  miniDlg(
    'aboutdlg',
    'О программе',
    `<p><b>Контур</b>, версия ${APP_VER} — проектирование интерьера: черчение, BIM-стены и узлы, ГКЛ, инженерия (электрика, вода, канализация, вентиляция), виды и разрезы.</p><p class="hint">Проект хранится в этом браузере и сохраняется в файл через «Файл → Сохранить проект в файл». Нормативные значения в программе ориентировочные — сверяйте с актуальными техлистами и нормами.</p>
<p class="hint"><b>Где хранятся данные.</b> Проект, прикреплённые файлы, свои модели каталога и ключ агента лежат только в этом браузере, на этом устройстве (хранилище страницы). На сервер программа их не отправляет; в сеть уходят только запросы к модели агента (Anthropic) — когда вы сами запускаете агента, — и модуль чтения DWG с cdn.jsdelivr.net — только после вашего согласия при импорте DWG.</p>
<p class="hint"><b>Что даёт пароль</b> («Файл → Защита паролем»). Без пароля данные зашифрованы ключом этого браузера: вне браузера их не прочитать, но они доступны любой странице, открытой с того же адреса сайта, и любому, кто откроет программу в этом браузере. С паролем проект, файлы, модели и ключ агента шифруются паролем, программа спрашивает его при запуске, файлы «.kontur» сохраняются зашифрованными; «Заблокировать» убирает ключ из памяти. Пароль нигде не хранится — забытый пароль не восстановить.</p>
<p class="hint"><b>Запуск файлом с диска.</b> Файл «kontur-offline.html» работает без сети: библиотеки 3D встроены. Открытый с диска (file://), он хранит данные отдельно от опубликованной страницы; шифрование браузера в таком окне может быть недоступно — тогда программа говорит об этом в «Защите паролем», а ключ агента не сохраняется.</p>`,
    520
  );
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initMenubar() {
  applyUI();
  {
    const br = document.querySelector('.brand');
    if (br) br.title = 'Контур, версия ' + APP_VER;
  }
  renderMbar();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => mbarFit()).observe($('#mbar'));
  $('#mbar').addEventListener('click', e => {
    const mx = e.target.closest('[data-mx]');
    if (mx) {
      e.stopPropagation();
      const was = menubarState.MB_OPEN === 99 && !$('#mbmenu').hidden;
      hideMenus();
      if (!was) mbarMore(mx);
      return;
    }
    const b = e.target.closest('[data-mi]');
    if (!b) return;
    e.stopPropagation();
    const i = +b.dataset.mi;
    if (menubarState.MB_OPEN === i) {
      closeMenu();
      return;
    }
    hideMenus();
    openMenu(i);
  });
  $('#mbar').addEventListener('pointerover', e => {
    const b = e.target.closest('[data-mi]');
    if (!b || menubarState.MB_OPEN < 0) return;
    const i = +b.dataset.mi;
    if (i !== menubarState.MB_OPEN) openMenu(i);
  });
  $('#mbmenu').addEventListener('click', e => {
    const b = e.target.closest('[data-mj]');
    if (!b) return;
    const M = MENUS[menubarState.MB_OPEN];
    const it = M && M.it[+b.dataset.mj];
    closeMenu();
    if (it && it.a) {
      try {
        it.a();
      } catch (err) {
        console.error(err);
        log('Ошибка: ' + err.message, true);
      }
    }
    cin.focus({ preventScroll: true });
    dirty();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menubarState.MB_OPEN >= 0) {
      closeMenu();
    }
  });
}
