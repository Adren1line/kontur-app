# Блок spec — Спецификация

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Спецификация (ведомость материалов) всего проекта по всем уровням. Блок — каркас: он собирает, сортирует, считает итоги и цены и печатает вкладку «Спецификация» (renderSpec); таблицы приносят блоки через specSection(id, { order, title, collect(ctx) }).

Блок не знает устройства типов и дисциплин: строки приходят через протокол put(раздел, ключ, {name, u}, row => …) из XT[тип].spec(e, put) и из разделов блоков.

Кнопка «Альбом спецификации (PDF)» в заголовке вкладки вызывает `uiHooks.specAlbum` (реализация — blocks/views/album-ui); строки для альбома отдаёт `specRowsPlain()` (раздел, название, артикул, ед., кол-во, цена, сумма, миниатюра — цены и картинки пусты, пока нет файла цен).

Миниатюры строк (`spec-table.js`, источник — `ui/spec-thumbs.js`, регистрируется через `specThumbProvider({ plans, render, prepare })`): план миниатюры (`row.tplan`, не перечисляемое поле, ключ кэша = модель или вид + параметры + цвет) считается в проходе по всем этажам (`specThumbPlans` из `pricedLevelRows`), картинка рисуется лениво для видимых строк таблицы (96 px) или пакетом `specThumbsBatch(rows, { size: 192, ms, progress, stop })` для альбома PDF (с ходом, пределом по времени и кнопкой «без картинок»); кэш — в памяти, в проект не пишется. Тип элемента сам решает, что рисовать для строки: `XT.<тип>.specThumb(e, row, ctx)` → `true` (сам объект), `false` (ничего), `{ lib }`, `{ sample }`, `undefined` (правила по умолчанию в `ui/spec-thumbs.js`).

Один файл, src/blocks/spec/spec.js, около 150 строк. Блок зависит от ядра, геометрии и модели.

### Расширение: specSection(id, { order, title, collect, priced, sort })

- таблица: `collect(ctx)` возвращает строки, `title` — заголовок, `order` — место (базовые таблицы 10–99, ценовые 10000 и выше идут последними);
- наполнитель: `collect(ctx)` кладёт строки через `ctx.put(раздел, ключ, {name, u}, row => …)` и ничего не возвращает; `title` (необязателен) закрепляет место таблицы среди наполняемых, `order` задаёт порядок запуска;
- только место: `title` и `order` без `collect` — строки приходят от XT[тип].spec.

Наполняемые таблицы без закреплённого места идут после закреплённых, в порядке первой строки. Порядок запуска: разделы с order < 100, затем XT[тип].spec всех элементов, затем остальные по order. `ctx`: `ents` (видимые элементы), `put`, `bucket()`, `rows(корзина)`, `q2`, `memo(ключ, fn)`. Строка с `base: true` присоединяется к таблице с тем же заголовком (плита — «Конструкции», воздуховод — «Вентиляция»).

Разделы блоков: blocks/building/spec-building.js («Конструкции», комплектация дверей и окон, Кнауф, кладка), blocks/finishes/spec-finishes («Отделка стен»), blocks/electrical/spec-electrical («Электрика», соединения, блоки питания, трассы, щит), blocks/hvac/spec-hvac («Вентиляция»), blocks/plumbing/spec-plumbing (коллектор, места таблиц труб и приборов), ui/spec-catalog.js (каталог с ценами), ui/spec-colors.js («Цвета и покрытия»).

Ведомости (`ved-model.js`, `ved-sources.js`): именованные настроенные живые таблицы проекта (`S.x.ved`) — в документе только настройки, строки всегда считаются из модели. Реестр источников `vedSource(id, { cat, name, cols, rows(ctx), filters, defaults })` по категориям `VED_CATS`; источники из разделов спецификации — `ved-sources.js`, источники из элементов — `ved-<блок>.js` блоков-владельцев данных (building, finishes, electrical, network, plumbing, hvac, heating). `vedCompute(v)` — строки с группами, подытогами и итогом (кэш по версии документа и настройкам, свои проходы по этажам версию не сдвигают), `vedPartLayout` — часть таблицы в окне листа (перенос по высоте, повтор шапки), `vedCsv` / `vedXlsx` / `vedSave` — файл. Окно и размещение на листе — в блоке views (`ved-ui.js`, `sheet-ui.js`).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.prices` | — | — |
| `S.x.ved` | — | — |

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/spec/index.js` (45 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (18 из 63) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `initSpec` | `src/blocks/spec/spec.js` | shell (1) |
| `renderSpec` | `src/blocks/spec/spec.js` | shell (2), view3d (1) |
| `specRowsPriced` | `src/blocks/spec/spec.js` | views (3), shell (1) |
| `specSection` | `src/blocks/spec/spec.js` | shell (2), building (1), electrical (1), finishes (1), hvac (1), network (1), plumbing (1) |
| `specTotals` | `src/blocks/spec/spec-prices.js` | — |
| `openPrices` | `src/blocks/spec/spec-table.js` | shell (1) |
| `specSave` | `src/blocks/spec/spec-table.js` | shell (1) |
| `specThumb` | `src/blocks/spec/spec-table.js` | shell (1) |
| `specThumbProvider` | `src/blocks/spec/spec-table.js` | shell (1) |
| `specThumbsBatch` | `src/blocks/spec/spec-table.js` | shell (1), views (1) |
| `specThumbsForget` | `src/blocks/spec/spec-table.js` | shell (1) |
| `THUMB_PRINT` | `src/blocks/spec/spec-table.js` | views (1) |
| `vedSave` | `src/blocks/spec/spec-table.js` | views (1) |
| `VED_CATS` | `src/blocks/spec/ved-model.js` | views (1) |
| `VED_FILTERS` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedAdd` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedById` | `src/blocks/spec/ved-model.js` | views (3), shell (1) |
| `vedCols` | `src/blocks/spec/ved-model.js` | — |
| `vedCompute` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedCsv` | `src/blocks/spec/ved-model.js` | shell (1) |
| `vedDel` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedDraft` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedDup` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedFmt` | `src/blocks/spec/ved-model.js` | — |
| `vedHost` | `src/blocks/spec/ved-model.js` | building (1) |
| `vedLegend` | `src/blocks/spec/ved-model.js` | electrical (1), heating (1), hvac (1), plumbing (1) |
| `vedList` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedMatrix` | `src/blocks/spec/ved-model.js` | — |
| `vedMinH` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedNatWidth` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedOptions` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedPartLayout` | `src/blocks/spec/ved-model.js` | views (2), shell (1) |
| `vedPatch` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedReset` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedRows` | `src/blocks/spec/ved-model.js` | — |
| `vedSource` | `src/blocks/spec/ved-model.js` | building (1), electrical (1), finishes (1), heating (1), hvac (1), network (1), plumbing (1) |
| `vedSourceById` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedSources` | `src/blocks/spec/ved-model.js` | shell (1), views (1) |
| `vedSymEnt` | `src/blocks/spec/ved-model.js` | electrical (1), heating (1), network (1), plumbing (1) |
| `vedSymLine` | `src/blocks/spec/ved-model.js` | electrical (1), hvac (1), plumbing (1) |
| `vedSymMark` | `src/blocks/spec/ved-model.js` | building (1) |
| `vedSymSwatch` | `src/blocks/spec/ved-model.js` | finishes (1) |
| `vedTotalH` | `src/blocks/spec/ved-model.js` | views (1) |
| `vedVer` | `src/blocks/spec/ved-model.js` | — |
| `vedXlsx` | `src/blocks/spec/ved-model.js` | shell (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | — | объявлено, не используется |
| kernel | 0 | 2 / 2 | ок |
| model | 1 | 4 / 12 | ок |
| uikit | 2 | 2 / 5 | ок |
| view2d | 2 | 1 / 1 | мимо depends |
| view3d | 2 | 1 / 1 | мимо depends |
| building | 3a | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 3 / 3 | 1 / 1 |
| layer | импорт из более высокого слоя | 1 / 1 | — |
| cycle | обратные рёбра циклов | 1 / 1 | 1 / 1 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/spec/index.js` | 47 | Публичный API блока spec; генерируется tools/imports.js — не править вручную |
| `src/blocks/spec/spec-prices.js` | 486 | Prices of the specification outside the program code: price files (.xlsx / .csv) loaded into the browser, matching of the specification rows with them (by the… |
| `src/blocks/spec/spec-table.js` | 594 | The table of the «Спецификация» view and what hangs on it: columns miniature · name · article · quantity · unit · price · sum, foldable sections with totals, t… |
| `src/blocks/spec/spec-xlsx.js` | 401 | Tables as files without outside packages: ZIP (stored on writing, stored or deflated on reading), the minimal .xlsx (one sheet, numbers as numbers, column widt… |
| `src/blocks/spec/spec.js` | 211 | Specification (bill of quantities) of the whole project, across levels; the Specification tab |
| `src/blocks/spec/ved-model.js` | 686 | «Ведомость» — the named, configured, LIVE table of the project (S.x.ved) |
| `src/blocks/spec/ved-sources.js` | 132 | Sources of ведомостей made of the rows of the specification (the tables of all blocks): a source is a filter of the sections by title |

Итого: 7 модулей, 2557 строк.
<!-- auto:end -->

## Инварианты

- Сборка идёт по всем уровням (specAllLevels); xSpec() — таблицы, наполненные через put (ARCHITECTURE, раздел 6).
- Каждый тип добавляет строки только через put(раздел, ключ, {name, u}, row => …). В строку записываются id элементов, которые в неё вошли (ARCHITECTURE, раздел 6).
- Эталон спецификации демо-проектов (tools/golden.js) не меняется при переносе; это условие приёмки этапа 1 (docs/REFACTOR-PLAN.md).
- spec.js не содержит `e.type === '…'` для дисциплинарных типов; разделы дисциплин регистрируют их блоки (этап 4.2, docs/REFACTOR-PLAN.md). Порядок разделов и строк внутри них не менялся: проверка — побайтовое сравнение HTML вкладки (демо-проекты, все уровни).

## Типовые задачи → куда смотреть

- сборка и вывод вкладки → src/blocks/spec/spec.js (specSection, gather, renderSpec)
- раздел дисциплины → файл spec-\*.js рядом с кодом блока (список выше)
- строки конкретного типа → функция spec(e, put) в модуле типа (контракт XT, src/core/xt.js)
- сверка спецификации с эталоном → tools/golden.js (вне блока)

## Тесты

`npm test -- spec` — тестов в блоке по tests/blocks.json: 1.
