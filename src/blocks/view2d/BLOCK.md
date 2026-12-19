# Блок view2d — Вид в плане

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

План здания: отрисовка всех элементов и аннотаций (view2d/render.js, около 2250 строк), перья и толщины линий по ГОСТ, сетка и курсор.

Перевод координат мир ↔ экран, масштаб и размер окна (viewport.js); выбор, ручки и рамочный выбор (picking.js); объектные привязки и отслеживание (snapping.js).

Линии моделей (model-lines.js): видимые рёбра 3D-модели сверху — по ним на плане можно снимать привязки и рисовать.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/view2d/index.js` (75 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (6 из 81) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `assetLines` | `src/blocks/view2d/model-lines.js` | shell (1) |
| `entLines` | `src/blocks/view2d/model-lines.js` | shell (1) |
| `topLines` | `src/blocks/view2d/model-lines.js` | shell (1) |
| `entCross` | `src/blocks/view2d/picking.js` | drafting (1) |
| `finishBox` | `src/blocks/view2d/picking.js` | shell (1) |
| `hitGrip` | `src/blocks/view2d/picking.js` | shell (1) |
| `pickAt` | `src/blocks/view2d/picking.js` | drafting (4), commands (2), shell (2), building (1), views (1) |
| `pickEnt` | `src/blocks/view2d/picking.js` | shell (1), views (1) |
| `pickingState` | `src/blocks/view2d/picking.js` | shell (2), commands (1) |
| `selChanged` | `src/blocks/view2d/picking.js` | shell (10), commands (1), spec (1), view3d (1), views (1) |
| `blend` | `src/blocks/view2d/render.js` | building (1), plumbing (1) |
| `CAD` | `src/blocks/view2d/render.js` | drafting (1), io (1) |
| `cadKeep` | `src/blocks/view2d/render.js` | drafting (1), electrical (1) |
| `captionBox` | `src/blocks/view2d/render.js` | furniture (4), building (2), electrical (1), plumbing (1) |
| `captionBoxRot` | `src/blocks/view2d/render.js` | finishes (2), assembly (1), electrical (1), plumbing (1) |
| `cur` | `src/blocks/view2d/render.js` | shell (4), view3d (2), commands (1), drafting (1) |
| `devTag` | `src/blocks/view2d/render.js` | electrical (1) |
| `devTagSpec` | `src/blocks/view2d/render.js` | electrical (1) |
| `dirty` | `src/blocks/view2d/render.js` | shell (13), views (11), drafting (3), view3d (3), commands (2), building (1), checks (1), io (1), network (1) |
| `drawDev` | `src/blocks/view2d/render.js` | commands (1), electrical (1) |
| `drawDuct` | `src/blocks/view2d/render.js` | commands (1), hvac (1) |
| `drawEnt` | `src/blocks/view2d/render.js` | building (8), drafting (6), furniture (4), hvac (4), network (3), commands (2), electrical (2), views (2), heating (1), shell (1) |
| `drawModel` | `src/blocks/view2d/render.js` | views (2), io (1), shell (1) |
| `drawOpening` | `src/blocks/view2d/render.js` | building (1), commands (1) |
| `drawTextW` | `src/blocks/view2d/render.js` | drafting (3), views (1) |
| `drawWallDetail` | `src/blocks/view2d/render.js` | commands (1) |
| `drawWire` | `src/blocks/view2d/render.js` | commands (1), electrical (1) |
| `fillPoly` | `src/blocks/view2d/render.js` | building (1) |
| `flipMarkHit` | `src/blocks/view2d/render.js` | shell (1) |
| `ghostSeg` | `src/blocks/view2d/render.js` | drafting (5), commands (2), views (1) |
| `hexA` | `src/blocks/view2d/render.js` | building (9), electrical (3), finishes (2), hvac (2), plumbing (2), shell (2), drafting (1), heating (1), view3d (1) |
| `infLine` | `src/blocks/view2d/render.js` | drafting (1) |
| `initRender` | `src/blocks/view2d/render.js` | shell (1) |
| `installCadShim` | `src/blocks/view2d/render.js` | views (2) |
| `leafColor` | `src/blocks/view2d/render.js` | view3d (1) |
| `loop` | `src/blocks/view2d/render.js` | shell (1) |
| `offsetLine` | `src/blocks/view2d/render.js` | drafting (1), finishes (1), view3d (1), views (1) |
| `pathPoly` | `src/blocks/view2d/render.js` | building (17), electrical (6), hvac (6), drafting (5), finishes (5), furniture (5), plumbing (5), commands (1), heating (1), network (1), routing (1), view3d (1), views (1) |
| `render` | `src/blocks/view2d/render.js` | shell (2), views (1) |
| `renderHooks` | `src/blocks/view2d/render.js` | shell (2), views (1) |
| `renderState` | `src/blocks/view2d/render.js` | shell (3), io (1) |
| `seg` | `src/blocks/view2d/render.js` | building (6), drafting (2), electrical (2), plumbing (2), commands (1), views (1) |
| `stopPos` | `src/blocks/view2d/render.js` | view3d (1) |
| `strokePrims` | `src/blocks/view2d/render.js` | drafting (4), building (1) |
| `textWBox` | `src/blocks/view2d/render.js` | drafting (2) |
| `wireCaption` | `src/blocks/view2d/render.js` | electrical (1) |
| `acqTimer` | `src/blocks/view2d/snapping.js` | commands (1) |
| `acquire` | `src/blocks/view2d/snapping.js` | shell (1) |
| `findSnapAt` | `src/blocks/view2d/snapping.js` | views (1) |
| `resolvePoint` | `src/blocks/view2d/snapping.js` | shell (1) |
| `saveSnapK` | `src/blocks/view2d/snapping.js` | shell (1) |
| `snapCap` | `src/blocks/view2d/snapping.js` | shell (1) |
| `snapHooks` | `src/blocks/view2d/snapping.js` | electrical (2), plumbing (1), shell (1), views (1) |
| `SNAPK_DEF` | `src/blocks/view2d/snapping.js` | shell (1) |
| `snappingState` | `src/blocks/view2d/snapping.js` | commands (1), shell (1) |
| `snapW` | `src/blocks/view2d/snapping.js` | shell (1) |
| `DPR` | `src/blocks/view2d/viewport.js` | views (2) |
| `fromFrame` | `src/blocks/view2d/viewport.js` | shell (1) |
| `H` | `src/blocks/view2d/viewport.js` | views (2), drafting (1) |
| `panBy` | `src/blocks/view2d/viewport.js` | shell (1) |
| `panFrom` | `src/blocks/view2d/viewport.js` | shell (1), views (1) |
| `resize` | `src/blocks/view2d/viewport.js` | shell (1), view3d (1) |
| `rotBegin` | `src/blocks/view2d/viewport.js` | drafting (1), views (1) |
| `rotEnd` | `src/blocks/view2d/viewport.js` | drafting (1), views (1) |
| `s2w` | `src/blocks/view2d/viewport.js` | shell (2), views (2), drafting (1), io (1) |
| `swapWH` | `src/blocks/view2d/viewport.js` | views (2), io (1) |
| `viewAng` | `src/blocks/view2d/viewport.js` | shell (3), drafting (1) |
| `viewRotSet` | `src/blocks/view2d/viewport.js` | shell (1) |
| `viewRotSync` | `src/blocks/view2d/viewport.js` | building (1), shell (1) |
| `W` | `src/blocks/view2d/viewport.js` | views (2), drafting (1) |
| `w2s` | `src/blocks/view2d/viewport.js` | building (17), drafting (8), electrical (7), views (7), hvac (6), finishes (5), furniture (5), plumbing (4), network (3), commands (2), routing (2), assembly (1), heating (1), shell (1), view3d (1) |
| `winAngSet` | `src/blocks/view2d/viewport.js` | views (3) |
| `zoomAt` | `src/blocks/view2d/viewport.js` | shell (1) |
| `zoomExtents` | `src/blocks/view2d/viewport.js` | shell (5), io (3), commands (1) |
| `zoomToEnts` | `src/blocks/view2d/viewport.js` | shell (2), building (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 4 / 41 | ок |
| kernel | 0 | 4 / 16 | ок |
| model | 1 | 5 / 64 | ок |
| catalog | 2 | 2 / 3 | мимо depends |
| commands | 2 | 3 / 8 | мимо depends |
| routing | 2 | 1 / 12 | мимо depends |
| uikit | 2 | 1 / 1 | ок |
| view3d | 2 | 3 / 10 | мимо depends |
| building | 3a | 1 / 22 | мимо depends, выше слоем |
| drafting | 3a | 2 / 6 | мимо depends, выше слоем |
| electrical | 3b | 1 / 10 | мимо depends, выше слоем |
| finishes | 3b | 1 / 1 | мимо depends, выше слоем |
| hvac | 3b | 1 / 1 | мимо depends, выше слоем |
| views | 3b | 2 / 2 | мимо depends, выше слоем |
| shell | 4 | 3 / 5 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 20 / 80 | 13 / 50 |
| layer | импорт из более высокого слоя | 11 / 47 | — |
| type | проверка чужого типа | 19 / 39 | — |
| cycle | обратные рёбра циклов | 18 / 71 | 4 / 13 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/view2d/index.js` | 74 | Публичный API блока view2d; генерируется tools/imports.js — не править вручную |
| `src/blocks/view2d/model-lines.js` | 397 | Models drawn on the plan as a drawing, not as an outline: the visible edges of the 3D geometry seen from above (creases, open edges and the silhouette), with h… |
| `src/blocks/view2d/picking.js` | 198 | Picking and selection on the plan, grips, box selection |
| `src/blocks/view2d/render.js` | 2559 | 2D renderer of the plan: entities, pens (lineweights), grid, cursor |
| `src/blocks/view2d/snapping.js` | 364 | Object snaps and tracking |
| `src/blocks/view2d/viewport.js` | 257 | Plan viewport: world ↔ screen, zoom, resize |

Итого: 6 модулей, 3849 строк.
<!-- auto:end -->

## Инварианты

- Перерисовка: dirty() ставит кадр, render() выполняется в requestAnimationFrame (ARCHITECTURE, раздел 5).
- Координаты переводятся только через w2s и s2w (view2d/viewport.js; ARCHITECTURE, раздел 5).
- Поворот экрана: угол `view.a` (рад, модель повёрнута против часовой стрелки) входит в w2s / s2w; модель и `S` не меняются. Эффективный угол — `viewAng()`: 0 на листах (`docView.vp`) и при выводе вне экрана (`swapWH` ставит `rotState.off`). План рисуется в повёрнутом холсте (`rotBegin` / `rotEnd` в `render()`, внутри w2s / s2w не поворачивают — `rotState.ctx`); ручки, курсор, подсказки, компас и HUD рисуются после, ровно. Всё, что считается «по осям экрана» (сетка, шаг, орто, полярные углы, рамка выбора, `@dx,dy`), идёт через `toFrame` / `fromFrame`. Панорама — `panFrom` / `panBy`, не прямой записью `view.x`.
- Окно вида на листе: `winAngSet(a)` ставит угол окна, который заменяет угол экрана в `viewAng()` (план листа рисуется внутри окна повёрнутым вокруг центра рамки, активное окно получает угол и для курсора и привязок); `null` — без замены. `zoomAt`, `panFrom`, `panBy` вызывают `uiHooks.vpView`, `zoomExtents` / `zoomToEnts` — `uiHooks.vpFit` (окно листа берёт масштаб и сдвиг себе, бумага стоит на месте; blocks/views/sheet-win).
- Угол — состояние вида этажа: `S.x.vrot[id]` (пишет `vrotSet`), не входит в отмену; на смене этажа и открытии проекта его читает `viewRotSync`.
- Толщины линий по ГОСТ задаёт слой совместимости CAD (ARCHITECTURE, раздел 5).
- Встроенные типы (стены, двери, окна, линии, полилинии, размеры, устройства, провода, воздуховоды) рисуются через switch по e.type в render.js (ARCHITECTURE, раздел 3).
- Линии каталожной модели строятся один раз в её собственной системе и переиспользуются всеми копиями (view2d/model-lines.js).

## Типовые задачи → куда смотреть

- что и как рисуется на плане, перья, сетка → src/blocks/view2d/render.js
- поворот экрана: углы, w2s / s2w, вписывание, панорама → src/blocks/view2d/viewport.js; команда ПОВОРОТЭКРАНА → src/ui/screen-rotate.js, угловой виджет поворота (компас, ⟲/⟳ 90°, по линии) → src/ui/rot-widget.js
- колесо, панорама и «Показать выделенное» внутри окна вида на листе → `uiHooks.vpView` / `vpFit` в viewport.js (zoomAt, panFrom, panBy, zoomExtents, zoomToEnts), реализация — src/blocks/views/sheet-win
- что-то на плане должно идти «по осям экрана» (орто, полярные углы, сетка, рамка) → toFrame / fromFrame из viewport.js (snapping.js, picking.js — образцы)
- надпись, которая должна стоять ровно на повёрнутом экране → `newAnnoRot()` (core/document.js) в поле `rot`
- перевод координат, масштаб, размер окна → src/blocks/view2d/viewport.js
- объектные привязки и отслеживание → src/blocks/view2d/snapping.js
- выбор на плане, ручки, рамка выбора → src/blocks/view2d/picking.js
- «Показать всё» и «Показать выделенное» (вписать точки с учётом плавающих панелей) → src/blocks/view2d/viewport.js (zoomExtents, zoomToEnts)
- скрытое и приглушённое кнопками «Скрыть…» не рисуется / рисуется тускло (in2d, scrDimmed в drawEnt, стены и проёмы в drawModel); `drawModel({plain})` их не применяет → src/blocks/view2d/render.js, состояние — hideState в src/core/document.js
- видимые линии моделей и 3D-привязки на плане → src/blocks/view2d/model-lines.js

## Тесты

`npm test -- view2d` — тестов в блоке по tests/blocks.json: 8.
