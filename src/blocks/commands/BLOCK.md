# Блок commands — Команды

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Движок команд: таблица CMDS (имена в командной строке, фабрики, псевдонимы), запуск и завершение активной команды, ввод точек, базовые команды черчения и BIM (линия, прямоугольник, стена, устройство, провод, воздуховод, проём, плита и др.).

Каталог инструментов defineTools() (commands/tools.js) задаёт иконку, подсказку, справку и выпадающий список инструмента в одном месте.

Команды создания элементов вынесены в commands/element-commands.js. Блок зависит только от ядра, геометрии и модели.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/commands/index.js` (31 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (0 из 31) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `closeFloatWindow` | `src/blocks/commands/commands.js` | shell (1) |
| `cmdContinues` | `src/blocks/commands/commands.js` | shell (1) |
| `CMDS` | `src/blocks/commands/commands.js` | shell (4) |
| `commandsState` | `src/blocks/commands/commands.js` | shell (9), view2d (3), view3d (3), building (2), drafting (2), finishes (1), plumbing (1), views (1) |
| `deliverPoint` | `src/blocks/commands/commands.js` | shell (2), view3d (1) |
| `DEV_OPTS` | `src/blocks/commands/commands.js` | electrical (1) |
| `endCmd` | `src/blocks/commands/commands.js` | shell (3), building (2), drafting (1), finishes (1), plumbing (1), views (1) |
| `eraseSel` | `src/blocks/commands/commands.js` | shell (5) |
| `finishIf` | `src/blocks/commands/commands.js` | shell (2), building (1), view3d (1) |
| `getBase` | `src/blocks/commands/commands.js` | shell (2), view2d (2), drafting (1), view3d (1) |
| `kw` | `src/blocks/commands/commands.js` | building (6), drafting (5), hvac (3), furniture (2), network (2), views (2), electrical (1), finishes (1), shell (1) |
| `lastCmd` | `src/blocks/commands/commands.js` | shell (3) |
| `mkDevice` | `src/blocks/commands/commands.js` | electrical (1), routing (1), view3d (1) |
| `mkDuct` | `src/blocks/commands/commands.js` | hvac (1), shell (1) |
| `mkGrip` | `src/blocks/commands/commands.js` | shell (1) |
| `mkInsert` | `src/blocks/commands/commands.js` | shell (2), io (1) |
| `mkWall` | `src/blocks/commands/commands.js` | io (1), view3d (1) |
| `placeOnWall` | `src/blocks/commands/commands.js` | hvac (4), samples (4), furniture (3), plumbing (2), agent (1), electrical (1), heating (1), mep (1), shell (1) |
| `resolveCmd` | `src/blocks/commands/commands.js` | shell (2) |
| `selEnts` | `src/blocks/commands/commands.js` | shell (8), drafting (5), plumbing (4), view2d (1), view3d (1) |
| `startCmd` | `src/blocks/commands/commands.js` | shell (11), drafting (4), building (2), finishes (2), views (2), electrical (1), hvac (1), io (1), network (1), plumbing (1) |
| `wantsPoint` | `src/blocks/commands/commands.js` | shell (5), view2d (2), view3d (2), drafting (1), views (1) |
| `mkFix` | `src/blocks/commands/element-commands.js` | plumbing (5), shell (1) |
| `mkNote` | `src/blocks/commands/element-commands.js` | shell (1) |
| `mkPipe` | `src/blocks/commands/element-commands.js` | shell (2), plumbing (1) |
| `pipeLen3` | `src/blocks/commands/element-commands.js` | plumbing (2) |
| `prev3` | `src/blocks/commands/element-commands.js` | view3d (1) |
| `ray3` | `src/blocks/commands/element-commands.js` | view3d (1) |
| `wallAt` | `src/blocks/commands/element-commands.js` | views (1) |
| `zoom3` | `src/blocks/commands/element-commands.js` | view3d (1) |
| `defineTools` | `src/blocks/commands/tools.js` | building (13), views (9), hvac (8), shell (8), plumbing (7), drafting (6), furniture (6), finishes (5), electrical (4), network (3), heating (1), mep (1), routing (1), view3d (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 2 / 32 | ок |
| kernel | 0 | 2 / 7 | ок |
| model | 1 | 2 / 30 | ок |
| catalog | 2 | 1 / 1 | мимо depends |
| io | 2 | 1 / 1 | мимо depends |
| routing | 2 | 1 / 12 | мимо depends |
| uikit | 2 | 2 / 3 | ок |
| view2d | 2 | 2 / 23 | мимо depends |
| view3d | 2 | 2 / 10 | мимо depends |
| building | 3a | 2 / 51 | мимо depends, выше слоем |
| drafting | 3a | 1 / 5 | мимо depends, выше слоем |
| electrical | 3b | 1 / 10 | мимо depends, выше слоем |
| finishes | 3b | 2 / 4 | мимо depends, выше слоем |
| hvac | 3b | 1 / 5 | мимо depends, выше слоем |
| plumbing | 3b | 2 / 16 | мимо depends, выше слоем |
| shell | 4 | 3 / 14 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 19 / 152 | 11 / 29 |
| layer | импорт из более высокого слоя | 12 / 105 | — |
| state | запись в чужой ключ S | 2 / 4 | — |
| type | проверка чужого типа | 16 / 29 | — |
| cycle | обратные рёбра циклов | 13 / 106 | 10 / 28 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/commands/commands.js` | 2268 | Command engine: the command table CMDS of the core tools, command start/finish, point input, core commands (line, rect, wall, device, wire, duct, opening, slab… |
| `src/blocks/commands/element-commands.js` | 1590 | Commands that create BIM elements: ceilings, columns, beams, GKL bodies, reinforcement, loads, pipes, fixtures, trims, notes, sections, nodes; 3D picking helpe… |
| `src/blocks/commands/index.js` | 27 | Публичный API блока commands; генерируется tools/imports.js — не править вручную |
| `src/blocks/commands/tools.js` | 34 | Tool catalog API: defineTools() registers command, icon, tooltip, help and flyout of a tool in one place |

Итого: 4 модулей, 3919 строк.
<!-- auto:end -->

## Инварианты

- Команда — объект { name, prompt(), onPoint(p), onValue(v), onInput(s), onEnter(), preview(cur), base() }, его возвращает фабрика mk\*() (ARCHITECTURE, раздел 4).
- Активная команда хранится в commandsState.cmd; запуск и завершение только через startCmd и endCmd (ARCHITECTURE, раздел 4).
- Ввод мышью проходит через привязки (view2d/snapping.js), ввод с клавиатуры — через командную строку (ui/command-line.js) (ARCHITECTURE, раздел 4).
- Инструмент регистрируется через defineTools(): записи в CMDS, TOOL_SVG, TT, CMDHELP и FLY (ARCHITECTURE, раздел 4).
- Чтобы инструмент появился на панели, его id добавляют в рабочее пространство WS в ui/workspaces.js (ARCHITECTURE, раздел 3, «Как добавить новый тип»).

## Типовые задачи → куда смотреть

- новая базовая команда (линия, прямоугольник и др.) → src/blocks/commands/commands.js
- команда создания BIM-элемента (потолок, колонна, труба, светильник) → src/blocks/commands/element-commands.js
- регистрация инструмента, иконка, подсказка, справка → src/blocks/commands/tools.js
- состав рабочих пространств и групп инструментов → src/ui/workspaces.js (WS), src/ui/tool-groups.js (GRP)

## Тесты

`npm test -- commands` — тестов в блоке по tests/blocks.json: 10.
