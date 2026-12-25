# Блок uikit — Помощники интерфейса

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Мелкие помощники, на которых записи типов (слои 3a и 3b) строят панели свойств, не обращаясь к оболочке `shell`: экранирование HTML и проверка цвета (uikit/dom.js), журнал команд `log` (uikit/messages.js), строки и группы форм `cR`, `cGrp`, `cS`, `cN`, `cB`, `cC`, `xRows`, `xGroups`, привязка форм к путям элемента `xBindForm`, `getPath`, `setPathX`, `metaOf`, списки выбора `sysOpts`, `grpOpts`, состояние раскрытых групп `openGroups` (uikit/forms.js), общий каркас внутренних окон `openWindow` (uikit/window.js).

Блок не содержит логики приложения и не знает о конкретных типах. Панели типов лежат у блоков-хозяев рядом с записью типа; вызов диалогов оболочки из них идёт через `uiHooks` (openProfiles, openFurnDraw).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/uikit/index.js` (32 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (0 из 32) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `esc` | `src/blocks/uikit/dom.js` | shell (25), views (15), building (13), electrical (12), plumbing (12), furniture (11), finishes (9), hvac (8), drafting (5), io (3), mep (2), network (2), agent (1), assembly (1), checks (1), heating (1), routing (1), spec (1), view3d (1) |
| `escNum` | `src/blocks/uikit/dom.js` | views (8), shell (7), building (3), furniture (3), mep (2), plumbing (2), agent (1), drafting (1), electrical (1), hvac (1), spec (1) |
| `hexOk` | `src/blocks/uikit/dom.js` | plumbing (3), building (2), finishes (2), shell (2), views (1) |
| `scrollMode` | `src/blocks/uikit/dom.js` | shell (2), finishes (1) |
| `cB` | `src/blocks/uikit/forms.js` | building (1) |
| `cC` | `src/blocks/uikit/forms.js` | building (1) |
| `cGrp` | `src/blocks/uikit/forms.js` | electrical (3), building (2), routing (1), shell (1) |
| `cN` | `src/blocks/uikit/forms.js` | building (1) |
| `cR` | `src/blocks/uikit/forms.js` | building (8), electrical (7), furniture (5), hvac (5), plumbing (4), network (3), finishes (2), shell (2), heating (1), routing (1), views (1) |
| `cS` | `src/blocks/uikit/forms.js` | building (1) |
| `getPath` | `src/blocks/uikit/forms.js` | plumbing (1), shell (1) |
| `grpOpts` | `src/blocks/uikit/forms.js` | electrical (3) |
| `initFormGuard` | `src/blocks/uikit/forms.js` | shell (1) |
| `metaOf` | `src/blocks/uikit/forms.js` | commands (1), shell (1) |
| `openGroups` | `src/blocks/uikit/forms.js` | building (3), shell (2) |
| `setPathX` | `src/blocks/uikit/forms.js` | building (1), plumbing (1) |
| `sysOpts` | `src/blocks/uikit/forms.js` | electrical (1), hvac (1) |
| `writeFormField` | `src/blocks/uikit/forms.js` | shell (1) |
| `xBindForm` | `src/blocks/uikit/forms.js` | shell (2) |
| `xGroups` | `src/blocks/uikit/forms.js` | building (13), furniture (5), hvac (5), electrical (4), finishes (4), network (3), drafting (2), plumbing (2), assembly (1), heating (1), views (1) |
| `xRows` | `src/blocks/uikit/forms.js` | electrical (6), hvac (5), building (2), furniture (2), finishes (1), heating (1), routing (1), shell (1) |
| `zHold` | `src/blocks/uikit/forms.js` | building (1), shell (1) |
| `log` | `src/blocks/uikit/messages.js` | building (25), shell (25), views (10), drafting (9), electrical (8), finishes (7), io (7), plumbing (7), furniture (5), hvac (5), mep (5), network (3), view3d (3), commands (2), spec (2), catalog (1), checks (1), heating (1), view2d (1) |
| `fitPop` | `src/blocks/uikit/popfit.js` | shell (2), plumbing (1) |
| `placeNear` | `src/blocks/uikit/popfit.js` | shell (2) |
| `loaderDone` | `src/blocks/uikit/progress.js` | shell (1) |
| `progressStart` | `src/blocks/uikit/progress.js` | views (2), io (1), shell (1), view3d (1) |
| `progressState` | `src/blocks/uikit/progress.js` | shell (1) |
| `progressYield` | `src/blocks/uikit/progress.js` | views (2) |
| `withProgress` | `src/blocks/uikit/progress.js` | views (2), shell (1) |
| `openWindow` | `src/blocks/uikit/window.js` | shell (14), views (7), io (5), finishes (4), furniture (4), building (3), drafting (2), catalog (1), hvac (1), plumbing (1), spec (1) |
| `paperCss` | `src/blocks/uikit/window.js` | building (1), finishes (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 1 / 4 | ок |
| kernel | 0 | 4 / 5 | ок |
| model | 1 | 1 / 4 | ок |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| cycle | обратные рёбра циклов | — | 4 / 6 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/uikit/dom.js` | 26 | Generic DOM and text helpers for property forms: HTML escaping, colour check |
| `src/blocks/uikit/forms.js` | 225 | Building blocks of property panels: rows and groups, forms bound to paths in an element, option lists |
| `src/blocks/uikit/index.js` | 26 | Публичный API блока uikit; генерируется tools/imports.js — не править вручную |
| `src/blocks/uikit/messages.js` | 19 | Messages to the user: the command-line log (last three lines) |
| `src/blocks/uikit/popfit.js` | 67 | One way to put a floating list (drop-down, menu, panel) on the screen so that it never leaves the window: it opens under the anchor or above it (where there is… |
| `src/blocks/uikit/progress.js` | 177 | The one indicator of heavy operations (import, the 3D rebuild, sets of drawings and albums, export) and the end of the start-up screen: the mark of the program… |
| `src/blocks/uikit/window.js` | 198 | The common frame of inner windows (docs/UI-LAYOUT.md, «Внутренние окна»): `openWindow` builds the backdrop, the frame, the header (title, subtitle, up to three… |

Итого: 7 модулей, 738 строк.
<!-- auto:end -->

## Инварианты

- Новые внутренние окна строятся через `openWindow` (uikit/window.js), а не вручную через `createElement('div')` + `className='modal'`: шапка, закрытие, размеры, слои и телефон — в одном месте.
- Размер окна — один из четырёх классов `s` (520), `m` (680), `l` (1060), `xl` (1400 × 900); ширины в inline-стилях не пишутся.
- В шапке не больше трёх кнопок действий, остальные уходят в меню «⋮»; кнопки — только `btn`, `btn pri`, `btn danger`; вкладки — одни (`.wtabs`).
- Закрытие одно: Esc, кнопка × и подложка скрывают корневой элемент (`hidden`); `onClose` срабатывает при любом скрытии; фокус возвращается в командную строку.
- Цвета окон — только переменные тем (`--win-bg`, `--win-head`, `--win-shadow`, `--ok`, `--warn`, `--scene` и общие); слои — `--z-win`, `--z-win2`, `--z-pop`. Значения переменных заданы для каждой темы в `FRAME` (ui/theme.js).
- Идентификатор окна уникален во всей программе: повтор `id` у двух окон ломает выборку `$('#…')` (так «Этажи» показывали каркас «Раскладки»).
- Чертежи внутри окон (бумага, схемы) цветов тем не получают.
- Индикатор долгих операций один — `#busy` (uikit/progress.js); операции открывают его через `progressStart` / `withProgress` (или обёртку `busy` блока io), отдельные окна «Подождите…» не строятся. Знак в нём — копия SVG экрана загрузки `#kload`.
- Код `window.js` в сборке стоит после стартового кода (`app/boot.js`): `openWindow` нельзя вызывать при старте из `init…()`, окно строится при первом открытии (так сделаны «Каталог», «Проектные виды», «Свои модели изделий»); построенное окно не пересобирается, а показывается снятием `hidden`.
- Стили окон по группам лежат в `src/styles/zz-windows-*.css` (каталог и виды — `zz-windows-catalog.css`, отделка и стены — `zz-windows-finishes.css`, инженерия — `zz-windows-engineering.css`), а не в строках JS; три панели — `left` / `body` / `right`, на телефоне панели друг под другом.

## Типовые задачи → куда смотреть

- добавить окно → `openWindow({id, title, size, body, footer, actions})` из uikit/window.js; образцы — «Экспорт в DWG / DXF» (src/blocks/io/cad-export.js, `openCadExport`) и «Этажи» (src/blocks/building/slabs/levels.js, `openLevels`)
- простое окно с готовой HTML-строкой → `miniDlg(id, заголовок, html, ширина)` в src/ui/menubar.js (обёртка над `openWindow`)
- стили окон групп «Каталог и виды» → src/styles/zz-windows-catalog.css, «Отделка и стены» → src/styles/zz-windows-finishes.css, «Инженерия» → src/styles/zz-windows-engineering.css (второй ряд вкладок внутри вкладки — `.wtabs.sub`, образец — вкладка «Щит»); страница для печати (схема раскладки, чертёж стекла) берёт правила из css через `paperCss(re)` в uikit/window.js, а не из строки JS; плавающая панель — `openWindow({float:true})` (образец — кисть отделки, src/blocks/finishes/finishing.js, `showFinPop`); перевод окон — docs/WINDOWS.md
- внешний вид рамки, размеры, телефон, планшет → src/styles/zz-window.css; цвета тем → `FRAME` в src/ui/theme.js
- свойства панелей типов (строки и группы форм) → src/blocks/uikit/forms.js
- индикатор хода долгой операции → `withProgress(название, async job => …, {cancel, passive})` / `progressStart` из uikit/progress.js (окно `#busy`, появляется после 300 мс; доля — `job.step(0…1, подпись)`, между шагами `await progressYield()`); своё окно прогресса не строить. Экран загрузки `#kload` (index.html) снимает `loaderDone()` оттуда же

## Тесты

`npm test -- uikit` — тестов в блоке по tests/blocks.json: 1 (187: каркас окна в браузере).
