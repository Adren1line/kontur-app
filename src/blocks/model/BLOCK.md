# Блок model — Модель данных

Слой: 1. Зависит от: kernel, geometry.

## Назначение

Модель данных документа: объект `S` (элементы, слои, выбор, настройки расширений), реестр типов `XT` (контракт типа: геометрия на плане, 3D, свойства, спецификация) и геометрия элементов по протоколу записей (core/entity-geometry.js).

История и сохранение: снимки, отмена и повтор, автосохранение в localStorage, changed() и addEnt() (core/history.js). Миграции старых проектов при открытии (app/migrate.js).

Блок владеет ключами S: ents, layers, cur, sel, nextId, x.lv, x.stages (block.json, owns.doc).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.ents` | building 102, electrical 93, plumbing 69, hvac 50, shell 25, views 23, samples 22, drafting 19, io 14, view3d 13, view2d 11, agent 9, assembly 7, commands 7, finishes 7, furniture 6, heating 4, mep 3, spec 3, routing 2, checks 1, network 1 | — |
| `S.layers` | shell 17, views 9, drafting 7, io 3, samples 2, building 1 | — |
| `S.cur` | shell 5, drafting 2 | — |
| `S.sel` | shell 20, drafting 13, views 11, commands 9, view3d 7, view2d 6, building 5, electrical 3, io 2, mep 2, assembly 1 | — |
| `S.nextId` | shell 1 | — |
| `S.x.lv` | building 10, view3d 8, network 7, mep 5, spec 4, assembly 3, hvac 2, electrical 1, view2d 1 | — |
| `S.x.stages` | views 7, drafting 2 | — |
| `S.x.vrot` | view2d 4 | — |
| `S.x` | views 18, building 8, io 8, mep 6, shell 5, spec 5, view2d 5, drafting 4, plumbing 4, assembly 2, network 2, view3d 2, commands 1, electrical 1, hvac 1, routing 1 | — |
| `S.x.*` | — | — |

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (5 из 132) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `migrate` | `src/app/migrate.js` | plumbing (5), building (4), electrical (4), hvac (2), drafting (1), finishes (1), furniture (1) |
| `xMigrate` | `src/app/migrate.js` | samples (1) |
| `assetSanitize` | `src/core/doc-sanitize.js` | io (2), shell (1) |
| `safeCol` | `src/core/doc-sanitize.js` | shell (9), electrical (3), views (3), furniture (1) |
| `safeImg` | `src/core/doc-sanitize.js` | views (3) |
| `safeUrl` | `src/core/doc-sanitize.js` | views (1) |
| `ANN_TYPES` | `src/core/document.js` | drafting (1) |
| `catColor` | `src/core/document.js` | samples (1), shell (1) |
| `CATS` | `src/core/document.js` | io (1), samples (1), shell (1) |
| `clipState` | `src/core/document.js` | shell (1), views (1) |
| `DIM_ENDS` | `src/core/document.js` | drafting (1), shell (1) |
| `dimOwn` | `src/core/document.js` | drafting (1) |
| `dimStyle` | `src/core/document.js` | shell (2), view2d (1) |
| `docFont` | `src/core/document.js` | drafting (2), shell (1) |
| `documentState` | `src/core/document.js` | plumbing (17), electrical (10), building (8), shell (8), hvac (6), mep (6), finishes (5), samples (5), view3d (5), views (3), agent (2), io (2), view2d (2), checks (1), network (1), routing (1), spec (1) |
| `docView` | `src/core/document.js` | shell (3), views (3), view2d (2), drafting (1), io (1) |
| `elemVis` | `src/core/document.js` | view3d (1) |
| `ensureLayer` | `src/core/document.js` | building (13), hvac (7), furniture (6), electrical (4), finishes (4), samples (4), views (4), drafting (3), io (3), network (3), commands (2), plumbing (2), agent (1), assembly (1), heating (1), mep (1), shell (1) |
| `entSection` | `src/core/document.js` | shell (1) |
| `hasLeader` | `src/core/document.js` | hvac (1), view2d (1) |
| `hideAdd` | `src/core/document.js` | shell (1) |
| `hideCounts` | `src/core/document.js` | shell (1) |
| `hideDimOthers` | `src/core/document.js` | shell (1) |
| `hideReset` | `src/core/document.js` | io (1), samples (1), shell (1) |
| `hideState` | `src/core/document.js` | shell (3), view3d (2), io (1), plumbing (1), view2d (1) |
| `in2d` | `src/core/document.js` | view2d (2), io (1), shell (1) |
| `layerOf` | `src/core/document.js` | io (2), view3d (2), building (1), drafting (1), view2d (1) |
| `layerOn` | `src/core/document.js` | electrical (1), hvac (1), network (1) |
| `lswCtx` | `src/core/document.js` | shell (1), views (1) |
| `modes` | `src/core/document.js` | shell (3), view2d (2), view3d (1), views (1) |
| `newAnnoRot` | `src/core/document.js` | commands (1), drafting (1) |
| `OSN` | `src/core/document.js` | shell (2), view2d (2) |
| `osTypes` | `src/core/document.js` | shell (1), view2d (1), view3d (1) |
| `ovDraw` | `src/core/document.js` | building (3), hvac (3), electrical (1), finishes (1), heating (1), plumbing (1), view2d (1), view3d (1) |
| `overlayVis` | `src/core/document.js` | electrical (3), building (2), plumbing (1), view2d (1) |
| `OVR` | `src/core/document.js` | shell (1) |
| `ovState` | `src/core/document.js` | io (1), view2d (1), views (1) |
| `ovW` | `src/core/document.js` | electrical (1), network (1) |
| `phaseMode` | `src/core/document.js` | drafting (2), shell (2), views (2) |
| `pickable` | `src/core/document.js` | shell (4), building (2), commands (2), drafting (1), view2d (1), view3d (1) |
| `S` | `src/core/document.js` | building (39), electrical (30), plumbing (27), shell (22), views (18), hvac (16), drafting (14), finishes (8), furniture (8), io (8), mep (7), view3d (7), agent (4), network (4), routing (4), samples (4), spec (4), view2d (4), assembly (2), commands (2), checks (1), heating (1), uikit (1) |
| `scrDimmed` | `src/core/document.js` | view2d (1), view3d (1) |
| `scrHidden` | `src/core/document.js` | view3d (2) |
| `stageById` | `src/core/document.js` | views (3), drafting (2) |
| `textStyle` | `src/core/document.js` | shell (2), views (2), drafting (1) |
| `uid` | `src/core/document.js` | shell (2), electrical (1), io (1) |
| `uiHooks` | `src/core/document.js` | shell (18), views (13), building (10), view3d (7), drafting (4), furniture (3), view2d (3), assembly (2), finishes (2), mep (2), spec (2), agent (1), checks (1), electrical (1), io (1), routing (1) |
| `view` | `src/core/document.js` | building (16), views (8), electrical (7), hvac (7), finishes (6), drafting (5), furniture (5), plumbing (4), view2d (4), network (3), routing (3), shell (3), commands (2), io (2), assembly (1), heating (1) |
| `visible` | `src/core/document.js` | electrical (17), plumbing (17), building (9), hvac (7), views (5), drafting (4), network (4), view3d (4), finishes (3), view2d (3), commands (2), io (2), mep (2), routing (2), shell (2), assembly (1), checks (1), furniture (1), heating (1), spec (1) |
| `wsHide` | `src/core/document.js` | io (1), shell (1) |
| `wsView` | `src/core/document.js` | shell (3), view2d (1) |
| `areaPickDist` | `src/core/entity-geometry.js` | building (1), electrical (1), heating (1), hvac (1), network (1) |
| `closedSegs` | `src/core/entity-geometry.js` | building (11), drafting (3), hvac (3), furniture (2), plumbing (2), electrical (1), heating (1), network (1), views (1) |
| `dimEndPrims` | `src/core/entity-geometry.js` | drafting (1), shell (1) |
| `dimGeom` | `src/core/entity-geometry.js` | drafting (3), shell (1) |
| `entDist` | `src/core/entity-geometry.js` | view2d (2), view3d (1) |
| `flatCat` | `src/core/entity-geometry.js` | view2d (1) |
| `gcenOf` | `src/core/entity-geometry.js` | view2d (1) |
| `instHull` | `src/core/entity-geometry.js` | plumbing (1), view2d (1) |
| `interPrims` | `src/core/entity-geometry.js` | drafting (1), view2d (1) |
| `keyPts` | `src/core/entity-geometry.js` | view2d (1), view3d (1) |
| `mapEnt` | `src/core/entity-geometry.js` | drafting (2), commands (1), shell (1), view2d (1), views (1) |
| `mapOffGroup` | `src/core/entity-geometry.js` | drafting (2), commands (1) |
| `measureCtx` | `src/core/entity-geometry.js` | drafting (1) |
| `primDist` | `src/core/entity-geometry.js` | drafting (2), hvac (1) |
| `primNear` | `src/core/entity-geometry.js` | view2d (1) |
| `prims` | `src/core/entity-geometry.js` | drafting (3), view2d (2), hvac (1), shell (1) |
| `samplePts` | `src/core/entity-geometry.js` | drafting (4), shell (3), view2d (3), views (3), checks (1), electrical (1), io (1) |
| `segCrossPoly` | `src/core/entity-geometry.js` | electrical (1), plumbing (1) |
| `snapOnly` | `src/core/entity-geometry.js` | view2d (1) |
| `textW` | `src/core/entity-geometry.js` | view2d (1) |
| `addEnt` | `src/core/history.js` | building (8), drafting (6), hvac (6), furniture (5), finishes (4), commands (2), electrical (2), plumbing (2), views (2), assembly (1), heating (1), shell (1) |
| `afterAdd` | `src/core/history.js` | building (1), checks (1), hvac (1) |
| `afterChange` | `src/core/history.js` | mep (2), shell (2), checks (1), electrical (1), view2d (1), view3d (1) |
| `afterRestore` | `src/core/history.js` | mep (2), building (1), view2d (1), views (1) |
| `changed` | `src/core/history.js` | building (18), shell (16), views (12), plumbing (11), electrical (8), hvac (8), drafting (7), furniture (6), finishes (4), mep (4), io (3), agent (2), assembly (2), commands (2), heating (1), spec (1), uikit (1), view3d (1) |
| `docDefaults` | `src/core/history.js` | building (2), routing (1) |
| `dropBadEnts` | `src/core/history.js` | io (1) |
| `eraseIds` | `src/core/history.js` | agent (1), commands (1), hvac (1) |
| `fileMarkSaved` | `src/core/history.js` | io (2), shell (2) |
| `fileUnsaved` | `src/core/history.js` | io (1), shell (1) |
| `fileUnsavedSince` | `src/core/history.js` | shell (1) |
| `guardChange` | `src/core/history.js` | building (1) |
| `KEY` | `src/core/history.js` | shell (1) |
| `pushUndo` | `src/core/history.js` | building (17), shell (16), views (11), plumbing (10), electrical (9), hvac (8), furniture (7), drafting (6), finishes (4), mep (4), io (3), agent (2), assembly (2), commands (1), heating (1), routing (1), spec (1), uikit (1), view3d (1) |
| `redo` | `src/core/history.js` | shell (4), commands (1), mep (1), plumbing (1) |
| `restore` | `src/core/history.js` | io (1), shell (1) |
| `restoreState` | `src/core/history.js` | view2d (1) |
| `save` | `src/core/history.js` | shell (5), finishes (1), view3d (1), views (1) |
| `saveBoot` | `src/core/history.js` | shell (1) |
| `say` | `src/core/history.js` | electrical (1) |
| `snapshot` | `src/core/history.js` | shell (3), io (1) |
| `tx` | `src/core/history.js` | network (3), drafting (2) |
| `undo` | `src/core/history.js` | shell (6), commands (1), drafting (1), mep (1), plumbing (1) |
| `undoBack` | `src/core/history.js` | mep (2) |
| `undoJoin` | `src/core/history.js` | mep (2), plumbing (1) |
| `undoSame` | `src/core/history.js` | shell (2) |
| `curSet` | `src/core/model-api.js` | shell (2), samples (1) |
| `entsPush` | `src/core/model-api.js` | building (7), drafting (3), views (3), plumbing (2), agent (1), assembly (1), commands (1), electrical (1), furniture (1), io (1), mep (1), samples (1), shell (1) |
| `entsSet` | `src/core/model-api.js` | samples (4), electrical (3), views (3), building (2), agent (1), assembly (1), drafting (1), hvac (1), mep (1) |
| `entsSplice` | `src/core/model-api.js` | drafting (3), plumbing (2), building (1), finishes (1), hvac (1) |
| `layersPush` | `src/core/model-api.js` | io (1), shell (1) |
| `layersSet` | `src/core/model-api.js` | samples (1) |
| `newId` | `src/core/model-api.js` | building (7), drafting (4), views (3), plumbing (2), agent (1), assembly (1), commands (1), electrical (1), finishes (1), furniture (1), hvac (1), io (1), mep (1), samples (1), shell (1) |
| `selAdd` | `src/core/model-api.js` | shell (4), building (1), view2d (1), view3d (1) |
| `selAssign` | `src/core/model-api.js` | views (2), building (1), io (1) |
| `selClear` | `src/core/model-api.js` | shell (5), building (2), views (2), commands (1), drafting (1), samples (1), view3d (1) |
| `selDel` | `src/core/model-api.js` | drafting (3), shell (3), electrical (1), finishes (1), hvac (1), view2d (1), view3d (1) |
| `selSet` | `src/core/model-api.js` | shell (7), views (4), building (3), assembly (1), commands (1), io (1), mep (1), spec (1) |
| `setNextId` | `src/core/model-api.js` | samples (1) |
| `vrotSet` | `src/core/model-api.js` | view2d (1) |
| `xInit` | `src/core/model-api.js` | plumbing (2), agent (1), building (1), heating (1), io (1) |
| `xSet` | `src/core/model-api.js` | samples (1) |
| `OV_DIM` | `src/core/overlays.js` | io (1), view2d (1) |
| `OV_GROUPS` | `src/core/overlays.js` | shell (1), views (1) |
| `OV_LABEL` | `src/core/overlays.js` | views (2), shell (1) |
| `OV_STATES` | `src/core/overlays.js` | views (2), shell (1) |
| `OVERLAYS` | `src/core/overlays.js` | views (2), shell (1) |
| `ovResolve` | `src/core/overlays.js` | shell (1), views (1) |
| `query` | `src/core/query.js` | plumbing (12), building (8), electrical (8), hvac (8), finishes (7), network (6), shell (6), furniture (5), views (5), mep (4), commands (2), io (2), view2d (2), drafting (1), heating (1), routing (1), samples (1), spec (1), view3d (1) |
| `queryAny` | `src/core/query.js` | furniture (5), hvac (5), commands (1), finishes (1), views (1) |
| `queryFirst` | `src/core/query.js` | electrical (2), building (1), finishes (1), heating (1), hvac (1), plumbing (1) |
| `defaultX` | `src/core/xt.js` | samples (1) |
| `NV` | `src/core/xt.js` | electrical (4), shell (4), view2d (2), view3d (2), views (2), heating (1), io (1), mep (1), plumbing (1) |
| `NVN` | `src/core/xt.js` | shell (1) |
| `TN` | `src/core/xt.js` | shell (6), network (3), building (2), electrical (2), assembly (1), plumbing (1), views (1) |
| `XT` | `src/core/xt.js` | building (24), electrical (12), shell (9), finishes (8), drafting (7), furniture (6), hvac (6), views (6), plumbing (4), network (3), samples (3), view3d (3), commands (2), view2d (2), assembly (1), heating (1), io (1), mep (1), routing (1), spec (1), uikit (1) |

## Зависимости

Слой: 1. Объявлено в `depends`: kernel, geometry. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 2 / 23 | ок |
| kernel | 0 | 3 / 8 | ок |
| catalog | 2 | 2 / 4 | мимо depends, выше слоем |
| building | 3a | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 3 / 5 | — |
| layer | импорт из более высокого слоя | 3 / 5 | — |
| type | проверка чужого типа | 17 / 19 | — |
| cycle | обратные рёбра циклов | 3 / 5 | — |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/app/migrate.js` | 54 | Upgrades older project data (fields added in later versions) when a project is loaded |
| `src/core/doc-sanitize.js` | 454 | Checks a project or a catalogue model read from outside (a file, the browser's autosave, a library, the converter) before it becomes the document: the first of… |
| `src/core/doc-schema.js` | 70 | Generated by tools/doc-schema.js — do not edit: the document paths that hold numbers in the demo projects, read by the sanitizer of projects from outside (core… |
| `src/core/document.js` | 484 | The document model S (entities, layers, settings), categories, view state, snap modes and document-wide flags |
| `src/core/entity-geometry.js` | 312 | Geometry protocol of entities: primitives for picking/snapping/trim, key points, distances, sampling, mapping (move/rotate/mirror), dimension geometry |
| `src/core/history.js` | 547 | Persistence and undo: snapshot/restore, autosave to localStorage, undo/redo stacks, changed(), addEnt(), eraseIds() |
| `src/core/model-api.js` | 83 | Writes into the keys of the document S that the block `model` owns, as functions: other blocks call these instead of assigning S.sel / S.ents / S.nextId / S.la… |
| `src/core/overlays.js` | 65 | Registry of the «расчётные наложения» of the plan: what the program draws over the model as a result of a calculation or as service marking, not as an element… |
| `src/core/query.js` | 31 | Query of the model by element type: the one way for a block to ask "which elements of type X are there" instead of filtering by the literal type of someone els… |
| `src/core/xt.js` | 191 | XT — registry of element types (each type provides prims, draw, build3, panel, spec …), Russian type names (TN), network-view flags and the default extension d… |

Итого: 10 модулей, 2291 строк.
<!-- auto:end -->

## Инварианты

- Изменение модели идёт по схеме pushUndo(), затем изменения, затем changed(). addEnt(e) выполняет все три шага сам (ARCHITECTURE, раздел 2).
- changed() вызывает structGuard() из blocks/building/structure/struct-clash.js. Если правка создала пересечение колонны или ригеля с проёмом или шахтой, проект возвращается к снимку pushUndo() (ARCHITECTURE, раздел 2).
- changed() увеличивает documentState.docVer. Кэши маршрутов, раскладок и пересечений сбрасываются по docVer (ARCHITECTURE, раздел 2).
- Элемент — простой JSON-объект { id, type, layer, … }. Геометрия плана в миллиметрах, отметка z отсчитывается от чистого пола уровня (ARCHITECTURE, раздел 2).
- Старые проекты дополняются при открытии: restore() вызывает xMigrate() (app/migrate.js), та выполняет шаги, зарегистрированные через migrate.step(fn, order); каждый блок регистрирует миграцию своих данных из своего модуля, порядок задаёт число order (список в шапке app/migrate.js).
- Точки расширения core/history.js вместо вызовов вверх по слоям: afterChange(fn, order) — реакции на changed() (view2d 10, панели 20, проверки 30, 3D 40), guardChange(fn) — откат правки (structGuard), afterAdd(fn) — после addEnt(), afterRestore(fn) — после restore(), docDefaults.<ключ> — значения по умолчанию частей документа; сообщения в командную строку идут через uiHooks.log.
- Угол экрана плана этажа — `S.x.vrot[<id этажа>]` (рад; пишет `vrotSet`, читает view2d `viewRotSync`): состояние вида, а не модели. `restore(js, keepView)` — второй аргумент `true` у отмены, повтора и отката (тот же проект): живой угол сохраняется; при открытии проекта угол берётся из файла. Нет значения — 0.
- tx(name, fn) (core/history.js): pushUndo(), fn(t) с t.add/patch/remove/touch, changed(), событие bus 'model:ents-changed' { name, ids, types, added, removed }. Вложенный tx входит во внешний (один шаг отмены, одно событие); исключение возвращает документ к снимку и пробрасывается дальше. Просто changed() тоже шлёт это событие, с name и ids равными null.
- hideState (core/document.js) — экранное состояние видимости объектов: не часть S, не в снимках и не в отмене. Ключ — id элемента с типом (id удалённого или чужого проекта не совпадает и игнорируется). Читают in2d (рисование, выбор и привязки плана скрывают скрытое), pickable (приглушённое не выбирается), 3D (applySel3D). hideState.skip > 0 — листы, экспорт и 3D-виды листов показывают всё; открытие и создание проекта вызывают hideReset().
- Цель этапа 2: запись в S только через model.tx(name, fn) (docs/REFACTOR-PLAN.md, 2.2). Сейчас записи разбросаны по модулям (docs/AUDIT.md).

## Типовые задачи → куда смотреть

- миграция старого проекта при открытии → migrate.step(...) в модуле блока-владельца данных; реестр — src/app/migrate.js
- отмена, повтор, автосохранение, changed(), addEnt(), tx(), точки расширения afterChange/guardChange/afterAdd/afterRestore → src/core/history.js
- контракт типа элемента, реестр XT и русские названия типов TN → src/core/xt.js
- геометрия элемента для захвата, привязок и сдвига → src/core/entity-geometry.js
- структура документа S, слои, категории, режимы привязок → src/core/document.js
- угол экрана плана → vrotSet в src/core/model-api.js, живое значение view.a и newAnnoRot в src/core/document.js
- экранное скрытие и приглушение объектов (кнопки «Скрыть…»; не в документе и не в истории) → hideState, scrHidden, scrDimmed, hideAdd, hideDimOthers, hideReset, hideCounts в src/core/document.js
- расчётные наложения плана («видно / тускло / нет»: реестр, состояние модели `S.x.ovl`, помощник `overlayVis` / `ovDraw`) → src/core/overlays.js, src/core/document.js; у видового экрана — `it.ovl` (views/sheet-model.js)

## Тесты

`npm test -- model` — тестов в блоке по tests/blocks.json: 3.
