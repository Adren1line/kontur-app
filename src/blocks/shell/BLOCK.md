# Блок shell — Оболочка приложения

Слой: 4. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, spec, checks, io, catalog, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac, views.

## Назначение

Оболочка приложения: запуск (app/boot.js — подключает все init-функции модулей в порядке загрузки и восстанавливает автосохранение), меню и панели (menubar.js, side-panel.js, properties.js, layers-panel.js, command-line.js, context-menu.js).

Диалоги объектов, типов стен, профилей и инженерных разделов (object-dialog.js, wall-types-dialog.js, profiles-dialog.js, mep-dialog.js); редактор тел (solid-editor.js); палитра RAL и NCS (palette.js).

Каркас окна (layout.js, styles/zzz-layout.css; схема и таблица зон — docs/UI-LAYOUT.md и KONTUR.md, раздел 2): бургер вместо строки меню, две строки шапки (проверки, каталог, уровень, стадия, режимы, текущий слой), плашка рабочего раздела, панель над полем, правая панель с кнопкой «‹», нижняя панель «Сцена» со свёртыванием, строка режимов с переключателем вида. Старые кнопки остались с прежними id и обработчиками, переехало только место.

Адаптация к телефону и планшету (responsive.js: три формы — телефон до 768, планшет до 1280, ПК), короткие подписи (short-labels.js), быстрый переключатель слоёв (layer-switch.js). Блок не содержит геометрии: он стоит поверх всех предметных блоков.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (123 из 167) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `groupName` | `src/ui/browser-panel.js` | views (3), building (1), drafting (1) |
| `catalogItems` | `src/ui/catalog.js` | io (1) |
| `makeThumb` | `src/ui/catalog.js` | io (1) |
| `openCatalog` | `src/ui/catalog.js` | io (3), catalog (1), commands (1) |
| `refreshPrompt` | `src/ui/command-line.js` | building (1), commands (1), finishes (1), view2d (1) |
| `showCtx` | `src/ui/context-menu.js` | view3d (1) |
| `LSW_GROUPS` | `src/ui/layer-switch.js` | views (3), drafting (1) |
| `lswRender` | `src/ui/layer-switch.js` | views (1) |
| `renderLayers` | `src/ui/layers-panel.js` | drafting (1) |
| `run` | `src/ui/menubar.js` | plumbing (1), view3d (1) |
| `groupStats` | `src/ui/mep-dialog.js` | electrical (1), views (1) |
| `openMEP` | `src/ui/mep-dialog.js` | commands (1), plumbing (1) |
| `renderMEP` | `src/ui/mep-dialog.js` | electrical (1), plumbing (1) |
| `labelsApart` | `src/ui/object-dialog.js` | views (1) |
| `odAxis` | `src/ui/object-dialog.js` | views (1) |
| `openObj` | `src/ui/object-dialog.js` | electrical (1), hvac (1) |
| `updateCursor` | `src/ui/pointer.js` | view2d (1) |
| `openProfiles` | `src/ui/profiles-dialog.js` | commands (1) |
| `devDialogPanel` | `src/ui/properties.js` | electrical (1) |
| `updateProps` | `src/ui/properties.js` | building (1), commands (1), electrical (1), plumbing (1), view2d (1), view3d (1) |
| `pad3` | `src/ui/responsive.js` | view3d (1) |
| `wheelIsPad` | `src/ui/responsive.js` | view3d (1) |
| `renderIssues` | `src/ui/side-panel.js` | checks (1) |
| `renderWS` | `src/ui/side-panel.js` | drafting (1), view3d (1) |
| `selectAndShow` | `src/ui/side-panel.js` | hvac (2), agent (1), building (1), electrical (1), plumbing (1), views (1) |
| `openSolidEditor` | `src/ui/solid-editor.js` | commands (1) |
| `CANV_LIGHT` | `src/ui/theme.js` | finishes (1) |
| `inkC` | `src/ui/theme.js` | io (1), view2d (1) |
| `paperColors` | `src/ui/theme.js` | io (1), views (1) |
| `saveUI` | `src/ui/theme.js` | building (1), view3d (1) |
| `themeState` | `src/ui/theme.js` | building (2), drafting (1), electrical (1), view2d (1), view3d (1) |
| `GRP` | `src/ui/tool-groups.js` | commands (1) |
| `noteRun` | `src/ui/tool-groups.js` | commands (1) |
| `hideMenus` | `src/ui/toolbar.js` | building (2), electrical (1), hvac (1), plumbing (1) |
| `placePop` | `src/ui/toolbar.js` | building (2), electrical (1), hvac (1), plumbing (1) |
| `syncTools` | `src/ui/toolbar.js` | commands (1) |
| `TOOL_SVG` | `src/ui/toolbar.js` | commands (1) |
| `vaultAsk` | `src/ui/vault-ui.js` | io (1) |
| `openWT` | `src/ui/wall-types-dialog.js` | building (1), commands (1) |
| `CMDHELP` | `src/ui/workspaces.js` | commands (1) |
| `curWS` | `src/ui/workspaces.js` | views (1) |
| `FLY` | `src/ui/workspaces.js` | commands (1) |
| `setWS` | `src/ui/workspaces.js` | electrical (1), hvac (1), views (1) |
| `TT` | `src/ui/workspaces.js` | drafting (2), commands (1) |

## Зависимости

Слой: 4. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, spec, checks, io, catalog, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac, views, assembly, mep. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 18 / 61 | ок |
| kernel | 0 | 32 / 72 | ок |
| model | 1 | 32 / 229 | ок |
| assembly | 2 | 1 / 34 | ок |
| catalog | 2 | 12 / 64 | ок |
| checks | 2 | 4 / 8 | ок |
| commands | 2 | 24 / 76 | ок |
| io | 2 | 6 / 27 | ок |
| routing | 2 | 5 / 31 | ок |
| spec | 2 | 8 / 23 | ок |
| uikit | 2 | 33 / 96 | ок |
| view2d | 2 | 24 / 79 | ок |
| view3d | 2 | 13 / 67 | ок |
| building | 3a | 16 / 125 | ок |
| drafting | 3a | 11 / 38 | ок |
| electrical | 3b | 7 / 58 | ок |
| finishes | 3b | 3 / 19 | ок |
| furniture | 3b | 1 / 21 | ок |
| heating | 3b | 1 / 2 | ок |
| hvac | 3b | 3 / 31 | ок |
| mep | 3b | 3 / 68 | ок |
| plumbing | 3b | 8 / 58 | ок |
| views | 3b | 9 / 120 | ок |
| agent | 4 | 3 / 15 | мимо depends |
| samples | 5 | 2 / 3 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 5 / 18 | 45 / 96 |
| layer | импорт из более высокого слоя | 2 / 3 | 44 / 95 |
| type | проверка чужого типа | 34 / 69 | — |
| cycle | обратные рёбра циклов | 5 / 18 | 44 / 95 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/app/boot.js` | 1350 | Start-up: wires all UI modules to the page (init* functions in load order), restores the autosaved project, exposes the debug handle |
| `src/ui/browser-panel.js` | 79 | Project browser panel |
| `src/ui/catalog.js` | 388 | Catalogue dialog: items, thumbnails, prices, insertion |
| `src/ui/command-line.js` | 327 | Command line: log, prompt, input parsing, history |
| `src/ui/compact.js` | 73 | Compact mode of the interface: one button («Компактно» in the first row, then the small round button in the corner), the key F4 and the command КОМПАКТ hide ev… |
| `src/ui/context-menu.js` | 286 | Context menu and clipboard (copy/paste/duplicate/select similar) |
| `src/ui/dialog-grid.js` | 121 | The grid of the rows «label — field» in the inner windows (docs/UI-LAYOUT.md, «Сетка диалогов») |
| `src/ui/forms.js` | 118 | Generic property forms bound to paths in an element; notes and attached data |
| `src/ui/help-ui.js` | 888 | The help of an element or a position (task 13): the section «Справка» in the properties of an element, the mark in a row of the specification, the viewer windo… |
| `src/ui/hover-pill.js` | 103 | One shared highlight pill per group of buttons (docs/UI-LAYOUT.md, «Движение и материал»): an absolutely positioned element that is inside the group, under its… |
| `src/ui/hscroll.js` | 245 | Scrolling of strips that do not fit: the sheet tabs and the common tools of the bottom dock, the tool strip of a phone, the tool column of the desk |
| `src/ui/keyboard.js` | 260 | Keyboard shortcuts and mode toggles |
| `src/ui/layer-switch.js` | 311 | Quick layer switcher over the plan and the 3D view: layers grouped by discipline, each group on / dimmed / off, view presets (planning, finishing and floors, f… |
| `src/ui/layers-panel.js` | 120 | Layers panel |
| `src/ui/layout.js` | 731 | Frame of the application window (docs/UI-LAYOUT.md): the burger and the header chips (checks, catalogue, level, stage, modes, current layer), drop-downs that o… |
| `src/ui/match-props.js` | 443 | Tool «Копирование свойств» (КОПИРОВАТЬСВОЙСТВА / КС / MA): the properties of one object (the source) are written into other objects of the same kind (the recei… |
| `src/ui/menubar.js` | 779 | Menu bar and small dialogs |
| `src/ui/mep-dialog.js` | 431 | Engineering dialog (groups, panel, collector) |
| `src/ui/motion.js` | 140 | Small movements of the frame (docs/UI-LAYOUT.md, «Движение и материал»): the caption plaque beside a button of the tool column (it replaces the system `title`… |
| `src/ui/object-dialog.js` | 617 | Object settings dialog: form + 3D / exploded preview |
| `src/ui/palette.js` | 319 | The base palette of the project: 120 RAL Classic colours with the nearest NCS and 8 metal finishes (128 in all) |
| `src/ui/pointer.js` | 569 | Pointer input on the plan: pan, zoom, pinch, selection, grips |
| `src/ui/profiles-dialog.js` | 600 | Profiles dialog |
| `src/ui/properties.js` | 833 | Properties panel of the selection |
| `src/ui/recovery-ui.js` | 145 | Questions about the saved project: what to do after a start that did not finish (a hang while drawing the first frame), what to do when the same project is ope… |
| `src/ui/responsive.js` | 474 | Phones, tablets and laptops with a touchpad |
| `src/ui/reveal.js` | 477 | The circular reveal of the side menus: a panel opens as a circle that grows from the button that called it (`clip-path: circle(R at x y)`) and closes by the re… |
| `src/ui/rot-widget.js` | 165 | Corner widget of the screen rotation: a compact plaque in the bottom-right corner of the plan field (and of the active viewport window of a sheet) with the com… |
| `src/ui/screen-hide.js` | 140 | On-screen visibility of single objects: «Скрыть выделенное», «Скрыть остальное», «Скрыть всё», «Вернуть всё» and «Показать выделенное» (zoom to the selection)… |
| `src/ui/screen-rotate.js` | 128 | Screen rotation of the 2D plan: the command ПОВОРОТЭКРАНА (angle by number, [Линия] — a wall or a line becomes horizontal, [+90], [−90], [Сброс]), the item of… |
| `src/ui/short-labels.js` | 282 | Short labels for the interface |
| `src/ui/side-panel.js` | 538 | Side panel: tools of the workspace, help, issues |
| `src/ui/skins-panel.js` | 376 | «Свои модели изделий»: the list of factory parts whose graphics can be replaced by a catalogue model (slots of core/skins.js), the assignment of a model to a p… |
| `src/ui/solid-editor.js` | 1937 | Editor of solid bodies («Тело»), modelled on SketchUp: - draw on any face (or on the floor / a wall around the body): rectangle, line (polygon), circle; - Push… |
| `src/ui/spec-catalog.js` | 38 | Specification section «Мебель и оборудование из каталога»: the catalog instances (type inst) with article and price; docs/spec.js sorts the rows by layer and t… |
| `src/ui/spec-colors.js` | 61 | Specification section «Цвета и покрытия (RAL Classic / NCS)»: the colours of the elements (RAL Classic and NCS for paint colours, the name for metals), summed… |
| `src/ui/spec-thumbs.js` | 400 | Miniatures of the specification rows, rendered from models (owner 2026-12-05: «миниатюры снимаются с моделей») |
| `src/ui/text-styles-dialog.js` | 264 | The window «Стили текста и размеров» (Настройки → Текст и размеры; also from the sheet menu and the panel of the dimension): the default style of new texts (S.… |
| `src/ui/theme.js` | 308 | UI settings and themes |
| `src/ui/tool-groups.js` | 225 | Split-button tool groups and repeat of the last tool |
| `src/ui/toolbar.js` | 365 | Toolbar: icons, buttons, snap popup |
| `src/ui/vault-ui.js` | 237 | The windows of the vault (core/vault.js): the password question at start, the password of an encrypted file, «Защита паролем» — set, change or remove the proje… |
| `src/ui/wall-types-dialog.js` | 983 | Wall types dialog |
| `src/ui/workspaces.js` | 540 | Workspaces (which tools are shown), tooltips, help texts, flyouts |

Итого: 44 модулей, 18214 строк.
<!-- auto:end -->

## Инварианты

- boot.js только вызывает init<Модуль>() в порядке загрузки. Всё, что касается страницы (обработчики DOM, начальная отрисовка), лежит в init-функциях (ARCHITECTURE, раздел 1, правило 2).
- Форм-фактор устройства пишется в <html data-form data-touch> (ui/responsive.js, заголовок).
- На сенсорном экране поле ввода команд не берёт фокус: клавиатура не появляется при каждом касании (ui/responsive.js, заголовок).
- Палитра — 120 цветов RAL Classic и 8 металлических отделок. Любое поле цвета выбирает из неё; «Другой цвет…» открывает свободный выбор (ui/palette.js, заголовок).
- Короткие подписи только на экране: полные тексты остаются в коде и в подсказках. Имена объектов в свойствах и спецификации не сокращаются (ui/short-labels.js, заголовок).
- Окно собирается из трёх размеров: <html data-form="phone|tablet|desk"> задаёт responsive.js по ширине (на сенсорном экране ещё по ширине экрана); раскладка — только в styles/zzz-layout.css, он грузится последним. Цвета шапки, плашек и панели — переменные --bar1, --bar2, --chip, --chip2, --dock, --col, --sidebg; значения для каждой темы лежат в FRAME (ui/theme.js).
- layout.js ничего не считает: чипы вызывают те же функции, что и старые кнопки (setWS, setLayerOn, toggleLayerLock, curSet, setView). Id старых элементов не меняются: на них держатся код и тесты (тест 177).
- Выпадающие списки «Проверки» и «Слои» — те же секции #secIss и #secLayers правой панели, показанные под чипом (uiHooks.openDropdown); на телефоне это нижний лист.
- Затухшие слои в быстром переключателе видны, но бледные: на плане прозрачные, в 3D — рентген (ui/layer-switch.js, заголовок).

## Типовые задачи → куда смотреть

- порядок старта и подключение модулей → src/app/boot.js
- меню, диалоги, панель свойств → src/ui/menubar.js, src/ui/object-dialog.js, src/ui/properties.js
- окно «Инженерные системы» (вкладки Электрика / Вентиляция / Щит / Коллектор / Общие; `openMEP`, `renderMEP`) → src/ui/mep-dialog.js (окно `#mepdlg` строится при первом открытии)
- телефон, планшет, тачпад → src/ui/responsive.js
- кнопки «Скрыть выделенное», «Скрыть остальное», «Скрыть всё», «Вернуть всё», «Показать выделенное», плашка «Скрыто: N» → src/ui/screen-hide.js (команды СКРЫТЬ, СКРЫТЬОСТАЛЬНОЕ, СКРЫТЬВСЁ, ВЕРНУТЬВСЁ, ПОКАЗАТЬВЫДЕЛЕННОЕ); место в «Сцене» — src/ui/side-panel.js, пункты меню — menubar.js, context-menu.js
- поворот экрана плана: команда ПОВОРОТЭКРАНА ([Линия], [+90], [−90], [Сброс], число), кнопка «Экран °» в «Сцене» (side-panel.js), пункт меню «Вид» → src/ui/screen-rotate.js; сам поворот — view2d/viewport.js
- каркас окна: бургер, чипы шапки, выпадающие списки, нижняя панель → src/ui/layout.js (раскладка и цвета — src/styles/zzz-layout.css, FRAME в src/ui/theme.js)
- палитра цветов RAL и NCS → src/ui/palette.js
- редактор тела (SketchUp-подобный) → src/ui/solid-editor.js
- рабочие пространства и группы инструментов → src/ui/workspaces.js, src/ui/tool-groups.js

## Тесты

`npm test -- shell` — тестов в блоке по tests/blocks.json: 4.
