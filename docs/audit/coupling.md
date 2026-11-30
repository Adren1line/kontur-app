# Аудит связности «Контур» (Этап 0)

Сгенерировано `node tools/audit.js` (2.2 с). Источник блоков: docs/audit/inventory.json (273 модулей). Статический анализ acorn + eslint-scope, 273 модулей. Данные: `docs/audit/audit.json`.

## Сводка (базовые метрики для критериев приёмки)

| Метрика | Значение |
|---|---|
| Модулей / блоков | 273 / 24 |
| Объявлений import (всего / между разными блоками) | 2589 / 2030 |
| 1a. Импорты из более высокого слоя (объявлений / имён) | 217 / 371 |
| 1b. Импорты между дисциплинами слоя 3 вне исключений (объявлений / имён) | 179 / 304 |
| 1c. Циклы между блоками (сильносвязные компоненты / блоков в них / взаимных пар) | 1 / 24 / 64 |
| 2. Обращений к S (всего / записей) | 1339 / 262 |
| 2. Ключей S (всего / с записью из >1 блока — нарушения) | 13 / 12 |
| 3. Проверок X.type с литералом (всего / атрибутировано владельцу) | 1317 / 1053 |
| 3. из них switch(X.type) (количество switch) | 3 |
| 3. Проверки типа вне блока-владельца (все виды / только switch и ===, !==, ==) | 571 / 487 |
| 3. Модулей с проверками чужих типов | 92 |
| 3. Встроенных типов из таблицы ТЗ без записи в XT | 0 из 58 |
| 4. Записи в window/globalThis (всего / различных имён) | 1 / 1 |
| 4. Свободные идентификаторы (не объявлены, не импортированы, не браузерные) | 0 |
| 4. Идентификаторы, объявленные в другом модуле, но не импортированные | 0 |
| 5. Вызовы changed() / pushUndo() | 264 / 318 |

### Топ-10 нарушений по видам

**1a. Импорт из более высокого слоя** (по числу импортируемых имён)

| # | Место | Блоки (слой) | Откуда импорт | Имена |
|---|---|---|---|---|
| 1 | `src/blocks/commands/element-commands.js:45` | commands(2) → plumbing(3) | src/mep/plumbing/pipes.js | PD, PLIB, PMAT, PSYS, SEW_MIN … (+7) |
| 2 | `src/blocks/view3d/cutaway.js:12` | view3d(2) → building(3) | src/elements/walls.js | byId, clipX, clipY, nicheBands, nicheHoles … (+6) |
| 3 | `src/blocks/view3d/build.js:19` | view3d(2) → building(3) | src/elements/window-parts.js | winBar, winDrip, winFixedBead, winFrameRing, winHandle … (+3) |
| 4 | `src/blocks/io/cad-export.js:15` | io(2) → furniture(3) | src/interior/furniture-drawings.js | FD_KERF, FD_SHEET, FD_TRIM, edgeInfo, fdBlobSave … (+2) |
| 5 | `src/blocks/view3d/build.js:13` | view3d(2) → building(3) | src/elements/door-hw.js | closerSet, doorInner3, doorSeal3, handleSet, hingeSet … (+2) |
| 6 | `src/blocks/commands/commands.js:35` | commands(2) → electrical(3) | src/mep/electrical/wiring.js | isLight, isSwitch, keyConnected, nearestSwitch, switchKeys … (+1) |
| 7 | `src/blocks/commands/element-commands.js:36` | commands(2) → building(3) | src/elements/steel-profiles.js | BRICK_COL, GLULAM_BEAM, GLULAM_COL, STEEL, sizesOf … (+1) |
| 8 | `src/blocks/commands/commands.js:25` | commands(2) → building(3) | src/elements/wall-arc.js | arcOf, arcPt, sagittaOfR, sagittaThrough, wArcTan |
| 9 | `src/blocks/commands/commands.js:29` | commands(2) → building(3) | src/elements/walls.js | WLOC, byId, lineX, locOffT, wallInfo |
| 10 | `src/core/history.js:10` | kernel(0) → model(1) | src/core/document.js | ANN_TYPES, S, docView, documentState, uiHooks |

**1b. Импорт между дисциплинами слоя 3**

| # | Место | Блоки | Откуда импорт | Имена |
|---|---|---|---|---|
| 1 | `src/views/pie3d.js:16` | views → building | src/elements/walls.js | clipX, clipY, gklFrame3D, joinsAll, nicheBands … (+6) |
| 2 | `src/elements/ceilings.js:23` | building → finishes | src/elements/ceiling-edges.js | CEIL_CORN, CEIL_CORN_IN, ceilBoards, ceilBoardsMesh, ceilCornerCfg … (+4) |
| 3 | `src/elements/door-drawings.js:14` | building → furniture | src/interior/furniture-drawings.js | dimS, fdFrame, fdScale, niceK, svgL … (+2) |
| 4 | `src/elements/floors.js:41` | building → finishes | src/elements/floor-cover.js | COVER_MAT, coverCfg, coverChecks, coverMesh, coverPanel … (+2) |
| 5 | `src/mep/plumbing/baths.js:15` | plumbing → finishes | src/elements/tiles.js | TILEF, isTileK, tileCfg, tileGlue, tileGrout … (+1) |
| 6 | `src/views/pie3d.js:15` | views → building | src/elements/wall-types.js | KN, MATS, SHEETS, computeType, isFramedType … (+1) |
| 7 | `src/mep/electrical/routing.js:38` | electrical → building | src/elements/wall-types.js | computeType, coreOf, isKnauf, isRC, typeOf |
| 8 | `src/mep/heating/heating.js:31` | heating → building | src/elements/walls.js | byId, hosted, lineX, opInfo, wallInfo |
| 9 | `src/sheets/sheet-render.js:19` | views → hvac | src/mep/hvac/air-units.js | ductLen3, ductPath3, hvDim, hvZ, ventLabel |
| 10 | `src/elements/ceilings.js:17` | building → electrical | src/mep/electrical/ceiling-lights.js | addCeilLightParts, addCeilSpotHoles, ceilLightsKey, drawCeilLightsOverlay |

**1c. Циклы между блоками** (взаимные пары A↔B по суммарному числу имён; все блоки лежат в одной сильносвязной компоненте)

| # | Пара | A→B / B→A (имён) | Пример A→B | Пример B→A |
|---|---|---|---|---|
| 1 | building ↔ model | 116 / 1 | `src/elements/build-catalog.js:15` | `src/core/entity-geometry.js:9` |
| 2 | building ↔ shell | 12 / 82 | `src/elements/levels.js:14` | `src/app/boot.js:97` |
| 3 | building ↔ view3d | 33 / 54 | `src/elements/ceilings.js:10` | `src/blocks/view3d/build.js:12` |
| 4 | building ↔ view2d | 59 / 22 | `src/elements/ceilings.js:9` | `src/blocks/view2d/render.js:42` |
| 5 | commands ↔ shell | 14 / 62 | `src/blocks/commands/commands.js:47` | `src/app/boot.js:41` |
| 6 | building ↔ finishes | 31 / 41 | `src/elements/ceilings.js:23` | `src/elements/ceiling-edges.js:15` |
| 7 | building ↔ commands | 22 / 47 | `src/elements/curtain-walls.js:16` | `src/blocks/commands/commands.js:17` |
| 8 | shell ↔ view2d | 60 / 5 | `src/app/boot.js:56` | `src/blocks/view2d/picking.js:12` |
| 9 | drafting ↔ view2d | 48 / 6 | `src/drafting/annot-xt.js:12` | `src/blocks/view2d/picking.js:11` |
| 10 | building ↔ electrical | 6 / 45 | `src/elements/ceilings.js:17` | `src/mep/electrical/auto-wiring.js:11` |

**2. Ключи S с записью из нескольких блоков**

| # | Ключ | Блоки-писатели | Примеры (файл:строка) |
|---|---|---|---|
| 1 | S.x | agent(2), kernel(2), views(13), io(2), view3d(3), drafting(6), building(3), finishes(1), furniture(1), electrical(3), heating(2), plumbing(3), samples(2), shell(2) | `src/agent/flow.js:65` `src/app/migrate.js:26` `src/ar/ar-notes.js:35` `src/blocks/io/kontur-format.js:125` |
| 2 | S.sel | commands(2), io(2), spec(1), view2d(2), view3d(5), drafting(5), building(8), finishes(1), electrical(1), hvac(1), samples(1), views(9), shell(24) | `src/blocks/commands/commands.js:392` `src/blocks/io/cad-export.js:75` `src/blocks/spec/spec.js:153` `src/blocks/view2d/picking.js:161` |
| 3 | S.ents | agent(2), views(4), commands(1), io(1), drafting(10), building(14), finishes(2), furniture(4), electrical(5), hvac(2), plumbing(4), samples(6), shell(2) | `src/agent/flow.js:315` `src/ar/ar.js:101` `src/blocks/commands/commands.js:268` `src/blocks/io/import.js:187` |
| 4 | S.nextId | agent(1), views(1), commands(1), io(1), drafting(7), building(7), finishes(1), furniture(1), electrical(1), hvac(1), plumbing(2), samples(2), shell(1) | `src/agent/ops.js:125` `src/ar/ar.js:103` `src/blocks/commands/commands.js:249` `src/blocks/io/import.js:188` |
| 5 | S.vent | agent(3), commands(2), hvac(7), samples(1), shell(9) | `src/agent/ops.js:40` `src/blocks/commands/commands.js:776` `src/mep/hvac/air-calc.js:963` `src/samples/sample.js:43` |
| 6 | S.elec | commands(2), routing(2), samples(4), shell(8) | `src/blocks/commands/commands.js:767` `src/blocks/routing/engineering-data.js:183` `src/samples/sample.js:42` `src/ui/mep-dialog.js:128` |
| 7 | S.wtypes | building(2), samples(1), shell(6) | `src/elements/wall-types.js:271` `src/samples/sample.js:41` `src/ui/wall-types-dialog.js:232` |
| 8 | S.profiles | finishes(2), samples(1), shell(3) | `src/interior/moldings.js:110` `src/samples/sample.js:46` `src/ui/profiles-dialog.js:346` |
| 9 | S.curWt | building(3), samples(1), shell(1) | `src/elements/wall-current.js:21` `src/samples/sample.js:45` `src/ui/wall-types-dialog.js:280` |
| 10 | S.ceil | agent(1), samples(2), shell(1) | `src/agent/ops.js:250` `src/samples/sample.js:44` `src/ui/mep-dialog.js:250` |

**3. Проверки типа вне владельца** (топ-10 модулей; полный топ-30 ниже)

| # | Модуль:строка | Блок | Проверок | Чужие типы |
|---|---|---|---|---|
| 1 | `src/views/views.js:39` | views | 45 | node×11, sect×4, wall×4, ceil×4, gbody×3 … (+15) |
| 2 | `src/ui/object-dialog.js:39` | shell | 34 | wall×5, ceil×4, gbody×4, door×3, window×3 … (+8) |
| 3 | `src/blocks/io/ifc-write.js:82` | io | 33 | door×5, window×3, floorz×2, opening×2, wall×2 … (+19) |
| 4 | `src/blocks/view2d/render.js:179` | view2d | 22 | window×3, wire×3, duct×3, wall×3, dev×2 … (+6) |
| 5 | `src/blocks/commands/commands.js:238` | commands | 21 | door×6, window×6, dev×2, wall×2, fix×1 … (+4) |
| 6 | `src/sheets/sheet-ui.js:481` | views | 20 | sect×3, kitchen×2, casework×2, fix×2, molding×2 … (+9) |
| 7 | `src/mep/electrical/routing.js:74` | electrical | 19 | wall×4, beam×3, ceil×3, slab×3, col×2 … (+3) |
| 8 | `src/drafting/modify-commands.js:53` | drafting | 16 | door×7, window×7, wall×2 |
| 9 | `src/mep/hvac/hvac-clash.js:83` | hvac | 16 | pipe×5, dev×4, col×1, beam×1, door×1 … (+4) |
| 10 | `src/ui/properties.js:83` | shell | 16 | wall×4, duct×4, door×3, window×2, slab×1 … (+2) |

**4. Записи в window/globalThis**

| # | Место | Имя |
|---|---|---|
| 1 | `src/app/boot.js:506` | window.__kontur |

**4. Свободные идентификаторы**

_нет_

**5. Модули с наибольшим числом changed()/pushUndo()**

| # | Модуль | Блок | changed() | pushUndo() |
|---|---|---|---|---|
| 1 | `src/sheets/sheet-ui.js` | views | 20 | 22 |
| 2 | `src/ui/wall-types-dialog.js` | shell | 11 | 23 |
| 3 | `src/ui/mep-dialog.js` | shell | 13 | 13 |
| 4 | `src/mep/plumbing/manifold-3d.js` | plumbing | 10 | 15 |
| 5 | `src/mep/plumbing/manifold.js` | plumbing | 2 | 21 |
| 6 | `src/ui/solid-editor.js` | shell | 11 | 10 |
| 7 | `src/drafting/modify.js` | drafting | 10 | 10 |
| 8 | `src/drafting/stages.js` | drafting | 10 | 10 |
| 9 | `src/mep/electrical/panel.js` | electrical | 3 | 16 |
| 10 | `src/ui/profiles-dialog.js` | shell | 9 | 9 |

## 1. Граф импортов между блоками

Слои: 0 kernel, geometry; 1 model; 2 commands, view2d, view3d, routing, spec, checks, io, catalog; 3 drafting, building, finishes, furniture, electrical, plumbing, heating, hvac, views; 4 shell, agent, samples. Разрешённые исключения слоя 3: finishes→building, furniture→building (views→сервисы разрешено автоматически, т.к. сервисы — слой 2).

Блоки и число модулей: geometry (L0): 4; kernel (L0): 3; model (L1): 5; catalog (L2): 5; checks (L2): 2; commands (L2): 4; io (L2): 20; routing (L2): 4; spec (L2): 2; view2d (L2): 6; view3d (L2): 7; building (L3): 47; drafting (L3): 17; electrical (L3): 25; finishes (L3): 12; furniture (L3): 15; heating (L3): 1; hvac (L3): 16; plumbing (L3): 21; views (L3): 15; agent (L4): 5; samples (L4): 4; shell (L4): 29; uikit (L?): 4.

### Матрица блок × блок (число импортируемых имён; строка — кто импортирует, столбец — откуда)

| from \ to | geometry | kernel | model | catalog | checks | commands | io | routing | spec | view2d | view3d | building | drafting | electrical | finishes | furniture | heating | hvac | plumbing | views | agent | samples | shell | uikit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **geometry** | _1_ | 3 |  | **2!** |  |  |  | **1!** |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| **kernel** |  | _1_ | **11!** | **3!** |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| **model** | 27 | 5 | _3_ | **1!** |  |  |  |  |  |  |  | **1!** |  |  |  |  |  |  |  |  |  |  |  |  |
| **catalog** | 3 |  |  | _6_ |  |  | 3 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | **1!** | 1 |
| **checks** | 1 | 2 | 4 |  | __ |  |  |  |  | 1 | 1 |  |  |  |  |  |  |  |  |  |  |  | **1!** | 2 |
| **commands** | 30 | 15 | 12 | 1 |  | _4_ | 1 | 12 |  | 22 | 10 | **47!** | **5!** | **10!** | **4!** |  |  | **5!** | **16!** |  |  |  | **14!** | 3 |
| **io** | 33 | 22 | 25 | 17 |  | 3 | _81_ |  |  | 9 | 2 | **20!** | **2!** |  |  | **11!** |  |  |  | **9!** |  |  | **8!** | 8 |
| **routing** | 12 | 9 | 7 | 1 |  | 2 |  | _3_ |  | 3 | 1 | **3!** |  | **1!** | **1!** |  |  |  | **1!** |  |  |  |  | 4 |
| **spec** | 1 | 1 | 3 |  |  |  |  |  | __ | 1 | 1 | **1!** |  |  |  |  |  |  |  |  |  |  |  | 2 |
| **view2d** | 39 | 12 | 44 | 3 |  | 8 |  | 12 |  | _23_ | 10 | **22!** | **6!** | **10!** | **1!** |  |  | **1!** |  | **2!** |  |  | **5!** | 1 |
| **view3d** | 14 | 17 | 25 | 4 | 3 | 15 |  | 7 | 1 | 13 | _52_ | **54!** | **1!** | **9!** |  |  |  | **6!** |  | **4!** |  |  | **8!** | 4 |
| **building** | 254 | 97 | 116 | 5 | 2 | 22 |  | 11 | 2 | 59 | 33 | _323_ | 4 | 6 | 31 | 9 | 1 | 1 | 15 | 1 |  |  | **12!** | 60 |
| **drafting** | 159 | 62 | 60 |  |  | 25 |  | 1 |  | 48 | 6 | 4 | _56_ |  |  |  |  | 1 | 2 | 2 |  |  | **9!** | 15 |
| **electrical** | 105 | 39 | 69 | 3 | 1 | 8 |  | 44 | 1 | 23 | 14 | 45 | 2 | _142_ |  |  |  |  | 4 | 1 |  |  | **10!** | 35 |
| **finishes** | 71 | 27 | 33 | 1 |  | 8 |  | 3 |  | 13 | 8 | 41 |  | 2 | _54_ |  |  |  | 1 |  |  |  | **2!** | 22 |
| **furniture** | 69 | 40 | 36 |  | 1 | 11 | 6 | 9 |  | 14 | 6 | 17 |  |  | 5 | _113_ |  |  | 3 |  |  |  |  | 26 |
| **heating** | 13 | 5 | 8 |  |  | 2 |  | 3 |  | 4 | 1 | 13 | 1 |  | 2 |  | __ |  |  |  |  |  |  | 5 |
| **hvac** | 75 | 39 | 48 |  | 1 | 14 |  | 57 | 1 | 17 | 8 | 23 |  |  |  |  | 5 | _108_ | 4 | 4 |  |  | **6!** | 23 |
| **plumbing** | 100 | 35 | 42 | 9 | 1 | 19 | 1 | 16 | 1 | 10 | 3 | 35 |  | 3 | 11 |  |  |  | _171_ |  |  |  | **10!** | 26 |
| **views** | 31 | 40 | 54 | 1 |  | 13 |  | 1 | 2 | 36 | 19 | 41 | 3 | 3 | 3 | 5 |  | 7 | 1 | _90_ |  |  | **14!** | 10 |
| **agent** | 7 | 5 | 7 | 3 | 1 | 1 |  | 8 |  |  |  | 9 |  |  |  |  |  | 3 | 2 |  | _24_ |  | 1 | 1 |
| **samples** | 9 |  | 17 | 3 |  | 3 |  | 8 |  |  |  | 34 |  | 17 | 6 | 12 | 6 | 8 | 8 | 11 |  | _3_ |  |  |
| **shell** | 40 | 99 | 77 | 47 | 7 | 62 | 23 | 27 | 5 | 60 | 34 | 82 | 25 | 39 | 7 | 17 | 1 | 18 | 23 | 29 | 15 | 3 | _200_ | 50 |
| **uikit** | 2 | 4 | **2!** |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | _2_ |

Курсив на диагонали — внутри блока; **N!** — импорт из более высокого слоя.

### Нарушения по парам блоков

| Пара | Вид | Импортов | Имён |
|---|---|---|---|
| view3d → building | выше слоем | 18 | 54 |
| commands → building | выше слоем | 27 | 47 |
| electrical → building | дисциплина↔дисциплина | 33 | 45 |
| views → building | дисциплина↔дисциплина | 17 | 41 |
| plumbing → building | дисциплина↔дисциплина | 25 | 35 |
| building → finishes | дисциплина↔дисциплина | 11 | 31 |
| hvac → building | дисциплина↔дисциплина | 16 | 23 |
| view2d → building | выше слоем | 8 | 22 |
| io → building | выше слоем | 10 | 20 |
| commands → plumbing | выше слоем | 4 | 16 |
| building → plumbing | дисциплина↔дисциплина | 8 | 15 |
| views → shell | выше слоем | 11 | 14 |
| commands → shell | выше слоем | 11 | 14 |
| heating → building | дисциплина↔дисциплина | 6 | 13 |
| building → shell | выше слоем | 9 | 12 |
| kernel → model | выше слоем | 5 | 11 |
| io → furniture | выше слоем | 4 | 11 |
| plumbing → finishes | дисциплина↔дисциплина | 3 | 11 |
| commands → electrical | выше слоем | 5 | 10 |
| view2d → electrical | выше слоем | 6 | 10 |
| electrical → shell | выше слоем | 8 | 10 |
| plumbing → shell | выше слоем | 8 | 10 |
| io → views | выше слоем | 5 | 9 |
| view3d → electrical | выше слоем | 8 | 9 |
| drafting → shell | выше слоем | 9 | 9 |
| building → furniture | дисциплина↔дисциплина | 3 | 9 |
| io → shell | выше слоем | 6 | 8 |
| view3d → shell | выше слоем | 6 | 8 |
| views → hvac | дисциплина↔дисциплина | 2 | 7 |
| view2d → drafting | выше слоем | 3 | 6 |
| view3d → hvac | выше слоем | 3 | 6 |
| hvac → shell | выше слоем | 5 | 6 |
| building → electrical | дисциплина↔дисциплина | 3 | 6 |
| commands → drafting | выше слоем | 4 | 5 |
| commands → hvac | выше слоем | 3 | 5 |
| view2d → shell | выше слоем | 4 | 5 |
| furniture → finishes | дисциплина↔дисциплина | 3 | 5 |
| hvac → heating | дисциплина↔дисциплина | 2 | 5 |
| views → furniture | дисциплина↔дисциплина | 2 | 5 |
| commands → finishes | выше слоем | 2 | 4 |
| view3d → views | выше слоем | 1 | 4 |
| drafting → building | дисциплина↔дисциплина | 4 | 4 |
| building → drafting | дисциплина↔дисциплина | 4 | 4 |
| electrical → plumbing | дисциплина↔дисциплина | 4 | 4 |
| hvac → views | дисциплина↔дисциплина | 2 | 4 |
| hvac → plumbing | дисциплина↔дисциплина | 2 | 4 |
| routing → building | выше слоем | 3 | 3 |
| kernel → catalog | выше слоем | 1 | 3 |
| views → drafting | дисциплина↔дисциплина | 3 | 3 |
| furniture → plumbing | дисциплина↔дисциплина | 2 | 3 |
| plumbing → electrical | дисциплина↔дисциплина | 3 | 3 |
| views → electrical | дисциплина↔дисциплина | 3 | 3 |
| views → finishes | дисциплина↔дисциплина | 2 | 3 |
| io → drafting | выше слоем | 2 | 2 |
| view2d → views | выше слоем | 2 | 2 |
| geometry → catalog | выше слоем | 2 | 2 |
| finishes → shell | выше слоем | 2 | 2 |
| drafting → plumbing | дисциплина↔дисциплина | 2 | 2 |
| drafting → views | дисциплина↔дисциплина | 1 | 2 |
| finishes → electrical | дисциплина↔дисциплина | 2 | 2 |
| electrical → drafting | дисциплина↔дисциплина | 2 | 2 |
| heating → finishes | дисциплина↔дисциплина | 1 | 2 |
| catalog → shell | выше слоем | 1 | 1 |
| checks → shell | выше слоем | 1 | 1 |
| routing → electrical | выше слоем | 1 | 1 |
| routing → finishes | выше слоем | 1 | 1 |
| routing → plumbing | выше слоем | 1 | 1 |
| spec → building | выше слоем | 1 | 1 |
| view2d → finishes | выше слоем | 1 | 1 |
| view2d → hvac | выше слоем | 1 | 1 |
| view3d → drafting | выше слоем | 1 | 1 |
| model → catalog | выше слоем | 1 | 1 |
| model → building | выше слоем | 1 | 1 |
| geometry → routing | выше слоем | 1 | 1 |
| drafting → hvac | дисциплина↔дисциплина | 1 | 1 |
| finishes → plumbing | дисциплина↔дисциплина | 1 | 1 |
| building → heating | дисциплина↔дисциплина | 1 | 1 |
| building → hvac | дисциплина↔дисциплина | 1 | 1 |
| building → views | дисциплина↔дисциплина | 1 | 1 |
| electrical → views | дисциплина↔дисциплина | 1 | 1 |
| heating → drafting | дисциплина↔дисциплина | 1 | 1 |
| views → plumbing | дисциплина↔дисциплина | 1 | 1 |

### Циклы между блоками

- Сильносвязная компонента из 24 блоков: agent, building, catalog, checks, commands, drafting, electrical, finishes, furniture, geometry, heating, hvac, io, kernel, model, plumbing, routing, samples, shell, spec, uikit, view2d, view3d, views

Взаимные пары (A→B и B→A одновременно):

| Пара | A→B (имён/импортов) | B→A (имён/импортов) |
|---|---|---|
| building ↔ model | 116/66 | 1/1 |
| building ↔ shell | 12/9 | 82/30 |
| building ↔ view3d | 33/20 | 54/18 |
| building ↔ view2d | 59/22 | 22/8 |
| commands ↔ shell | 14/11 | 62/20 |
| building ↔ finishes | 31/11 | 41/23 |
| building ↔ commands | 22/14 | 47/27 |
| shell ↔ view2d | 60/17 | 5/4 |
| drafting ↔ view2d | 48/15 | 6/3 |
| building ↔ electrical | 6/3 | 45/33 |
| building ↔ plumbing | 15/8 | 35/25 |
| electrical ↔ shell | 10/8 | 39/23 |
| catalog ↔ shell | 1/1 | 47/10 |
| electrical ↔ routing | 44/17 | 1/1 |
| shell ↔ views | 29/8 | 14/11 |
| building ↔ views | 1/1 | 41/17 |
| shell ↔ view3d | 34/9 | 8/6 |
| view2d ↔ views | 2/2 | 36/8 |
| commands ↔ plumbing | 16/4 | 19/9 |
| drafting ↔ shell | 9/9 | 25/16 |
| electrical ↔ view2d | 23/10 | 10/6 |
| plumbing ↔ shell | 10/8 | 23/18 |
| io ↔ shell | 8/6 | 23/5 |
| commands ↔ view2d | 22/2 | 8/3 |
| commands ↔ drafting | 5/4 | 25/10 |
| building ↔ furniture | 9/3 | 17/12 |
| commands ↔ view3d | 10/2 | 15/4 |
| building ↔ hvac | 1/1 | 23/16 |
| hvac ↔ shell | 6/5 | 18/8 |
| view2d ↔ view3d | 10/3 | 13/4 |
| view3d ↔ views | 4/1 | 19/5 |
| electrical ↔ view3d | 14/11 | 9/8 |
| catalog ↔ io | 3/1 | 17/6 |
| commands ↔ hvac | 5/3 | 14/6 |
| commands ↔ electrical | 10/5 | 8/5 |
| hvac ↔ view2d | 17/6 | 1/1 |
| furniture ↔ io | 6/1 | 11/4 |
| plumbing ↔ routing | 16/8 | 1/1 |
| kernel ↔ model | 11/5 | 5/3 |
| agent ↔ shell | 1/1 | 15/7 |
| routing ↔ view2d | 3/2 | 12/1 |
| commands ↔ routing | 12/1 | 2/1 |
| building ↔ routing | 11/7 | 3/3 |
| building ↔ heating | 1/1 | 13/6 |
| finishes ↔ view2d | 13/6 | 1/1 |
| hvac ↔ view3d | 8/7 | 6/3 |
| geometry ↔ routing | 1/1 | 12/4 |
| commands ↔ finishes | 4/2 | 8/5 |
| finishes ↔ plumbing | 1/1 | 11/3 |
| hvac ↔ views | 4/2 | 7/2 |
| finishes ↔ shell | 2/2 | 7/6 |
| checks ↔ shell | 1/1 | 7/4 |
| routing ↔ view3d | 1/1 | 7/2 |
| building ↔ drafting | 4/4 | 4/4 |
| drafting ↔ view3d | 6/2 | 1/1 |
| electrical ↔ plumbing | 4/4 | 3/3 |
| catalog ↔ geometry | 3/2 | 2/2 |
| drafting ↔ views | 2/1 | 3/3 |
| checks ↔ view3d | 1/1 | 3/1 |
| commands ↔ io | 1/1 | 3/2 |
| electrical ↔ views | 1/1 | 3/3 |
| finishes ↔ routing | 3/3 | 1/1 |
| building ↔ spec | 2/2 | 1/1 |
| spec ↔ view3d | 1/1 | 1/1 |

Полный список импортов-нарушений с файл:строка — в `audit.json` → `violations`.

## 2. Состояние документа S

Учтены все обращения `S.…` в модулях, где `S` импортирован из core/document.js (1339 обращений). Запись = цель присваивания, ++/--, delete, деструктурирующее присваивание, мутирующий вызов (push, pop, splice, shift, unshift, sort, reverse, fill, copyWithin, add, delete, clear, set) на цепочке `S.key…`, первый аргумент `Object.assign`. Ключ — первый уровень (`S.vent.systems` → `vent`); 2-й уровень — в `audit.json`.

| Ключ S | Чтений | Записей | Пишут (блок: модулей/обращений) | Читают (блоки) | Нарушение |
|---|---|---|---|---|---|
| S.ents | 470 | 57 | agent: 2/2; views: 2/4; commands: 1/1; io: 1/1; drafting: 5/10; building: 6/14; finishes: 1/2; furniture: 1/4; electrical: 4/5; hvac: 2/2; plumbing: 2/4; samples: 3/6; shell: 2/2 | agent 9, kernel 1, views 18, checks 1, commands 12, io 13, routing 3, spec 1, view2d 12, view3d 6, drafting 19, finishes 16, building 88, furniture 25, electrical 95, heating 5, hvac 59, plumbing 39, samples 20, shell 28 | да (13 блока) |
| S.x | 179 | 45 | agent: 1/2; kernel: 1/2; views: 5/13; io: 1/2; view3d: 2/3; drafting: 3/6; building: 2/3; finishes: 1/1; furniture: 1/1; electrical: 2/3; heating: 1/2; plumbing: 2/3; samples: 2/2; shell: 1/2 | agent 3, kernel 2, views 29, io 19, view2d 2, view3d 21, drafting 22, building 22, finishes 2, furniture 2, electrical 33, heating 2, hvac 3, plumbing 12, shell 5 | да (14 блока) |
| S.ceil | 133 | 4 | agent: 1/1; samples: 2/2; shell: 1/1 | agent 5, commands 11, io 1, routing 2, view2d 1, view3d 4, building 8, finishes 19, furniture 20, electrical 17, heating 1, hvac 28, plumbing 4, views 10, shell 2 | да (3 блока) |
| S.sel | 64 | 62 | commands: 2/2; io: 1/2; spec: 1/1; view2d: 1/2; view3d: 1/5; drafting: 4/5; building: 4/8; finishes: 1/1; electrical: 1/1; hvac: 1/1; samples: 1/1; views: 2/9; shell: 11/24 | commands 9, io 2, view2d 3, view3d 3, drafting 13, building 3, electrical 3, views 7, shell 21 | да (13 блока) |
| S.vent | 69 | 22 | agent: 1/3; commands: 1/2; hvac: 3/7; samples: 1/1; shell: 2/9 | agent 8, commands 8, routing 1, uikit 1, view2d 1, hvac 36, shell 14 | да (5 блока) |
| S.elec | 47 | 16 | commands: 1/2; routing: 1/2; samples: 2/4; shell: 3/8 | commands 2, routing 3, uikit 1, view2d 1, view3d 1, electrical 24, hvac 1, plumbing 1, views 1, shell 12 | да (4 блока) |
| S.wtypes | 46 | 9 | building: 1/2; samples: 1/1; shell: 1/6 | agent 5, commands 3, io 2, view3d 2, building 11, samples 11, shell 12 | да (3 блока) |
| S.layers | 32 | 4 | io: 1/1; samples: 1/1; shell: 2/2 | shell 13, kernel 1, io 2, drafting 7, samples 1, views 8 | да (3 блока) |
| S.nextId | 1 | 27 | agent: 1/1; views: 1/1; commands: 1/1; io: 1/1; drafting: 4/7; building: 6/7; finishes: 1/1; furniture: 1/1; electrical: 1/1; hvac: 1/1; plumbing: 2/2; samples: 1/2; shell: 1/1 | shell 1 | да (13 блока) |
| S.curWt | 17 | 5 | building: 2/3; samples: 1/1; shell: 1/1 | commands 1, view3d 1, building 5, shell 10 | да (3 блока) |
| S.profiles | 13 | 6 | finishes: 1/2; samples: 1/1; shell: 1/3 | building 3, finishes 3, shell 7 | да (3 блока) |
| S.cur | 5 | 5 | samples: 1/1; shell: 2/4 | drafting 2, shell 3 | да (2 блока) |
| S.* | 1 | 0 | — | shell 1 |  |

### Ключи, в которые пишут несколько блоков

**S.x**
- agent: agent/flow (2)
- kernel: app/migrate (2)
- views: ar/ar-notes (2), ar/ar (1), sheets/sheet-render (2), sheets/sheet-ui (7), views/views (1)
- io: blocks/io/kontur-format (2)
- view3d: blocks/view3d/build (1), blocks/view3d/cutaway (2)
- drafting: drafting/annotations (1), drafting/phases (1), drafting/stages (4)
- building: elements/build-catalog (2), elements/wall-niches (1)
- finishes: elements/finishing (1)
- furniture: interior/room-fill (1)
- electrical: mep/electrical/led-lines (1), mep/electrical/photometry (2)
- heating: mep/heating/heating (2)
- plumbing: mep/plumbing/pipe-network (2), mep/plumbing/sanitary-lib (1)
- samples: samples/sample (1), samples/villa (1)
- shell: ui/side-panel (2)

**S.sel**
- commands: blocks/commands/commands (1), blocks/commands/element-commands (1)
- io: blocks/io/cad-export (2)
- spec: blocks/spec/spec (1)
- view2d: blocks/view2d/picking (2)
- view3d: blocks/view3d/build (5)
- drafting: drafting/modify (1), drafting/path-objects (1), drafting/polyline (1), drafting/stages (2)
- building: elements/gkl-bodies (1), elements/levels (3), elements/reinforcement (1), elements/zone-tools (3)
- finishes: elements/trims (1)
- electrical: mep/electrical/photometry (1)
- hvac: mep/hvac/air-room (1)
- samples: samples/sample (1)
- views: sheets/sheet-ui (7), views/views (2)
- shell: ui/browser-panel (2), ui/context-menu (2), ui/keyboard (2), ui/layers-panel (2), ui/menubar (2), ui/mep-dialog (1), ui/pointer (9), ui/responsive (1), ui/side-panel (1), ui/toolbar (1), ui/workspaces (1)

**S.ents**
- agent: agent/flow (1), agent/ops (1)
- views: ar/ar (2), sheets/sheet-ui (2)
- commands: blocks/commands/commands (1)
- io: blocks/io/import (1)
- drafting: drafting/modify-commands (1), drafting/modify (4), drafting/path-objects (1), drafting/polyline (2), drafting/stages (2)
- building: elements/gkl-bodies (1), elements/levels (6), elements/reinforcement (1), elements/second-light (3), elements/wall-niches (1), elements/zone-tools (2)
- finishes: elements/trims (2)
- furniture: interior/room-fill (4)
- electrical: mep/electrical/auto-wiring (2), mep/electrical/led-lines (1), mep/electrical/photometry (1), mep/electrical/wiring (1)
- hvac: mep/hvac/air-calc (1), mep/hvac/air-room (1)
- plumbing: mep/plumbing/sewer-gen (2), mep/plumbing/water-gen (2)
- samples: samples/house (2), samples/sample (2), samples/studio (2)
- shell: ui/context-menu (1), ui/toolbar (1)

**S.nextId**
- agent: agent/ops (1)
- views: ar/ar (1)
- commands: blocks/commands/commands (1)
- io: blocks/io/import (1)
- drafting: drafting/modify-commands (2), drafting/modify (3), drafting/polyline (1), drafting/stages (1)
- building: elements/gkl-bodies (1), elements/levels (2), elements/reinforcement (1), elements/second-light (1), elements/wall-niches (1), elements/zone-tools (1)
- finishes: elements/trims (1)
- furniture: interior/room-fill (1)
- electrical: mep/electrical/led-lines (1)
- hvac: mep/hvac/air-calc (1)
- plumbing: mep/plumbing/sewer-gen (1), mep/plumbing/water-gen (1)
- samples: samples/sample (2)
- shell: ui/context-menu (1)

**S.vent**
- agent: agent/ops (3)
- commands: blocks/commands/commands (2)
- hvac: mep/hvac/air-calc (1), mep/hvac/air-conditioners (1), mep/hvac/air-panel (5)
- samples: samples/sample (1)
- shell: ui/mep-dialog (8), ui/toolbar (1)

**S.elec**
- commands: blocks/commands/commands (2)
- routing: blocks/routing/engineering-data (2)
- samples: samples/sample (1), samples/villa (3)
- shell: ui/mep-dialog (2), ui/side-panel (5), ui/toolbar (1)

**S.wtypes**
- building: elements/wall-types (2)
- samples: samples/sample (1)
- shell: ui/wall-types-dialog (6)

**S.profiles**
- finishes: interior/moldings (2)
- samples: samples/sample (1)
- shell: ui/profiles-dialog (3)

**S.curWt**
- building: elements/wall-current (2), elements/wall-types (1)
- samples: samples/sample (1)
- shell: ui/wall-types-dialog (1)

**S.ceil**
- agent: agent/ops (1)
- samples: samples/sample (1), samples/villa (1)
- shell: ui/mep-dialog (1)

**S.layers**
- io: blocks/io/cad-import (1)
- samples: samples/sample (1)
- shell: ui/layers-panel (1), ui/toolbar (1)

**S.cur**
- samples: samples/sample (1)
- shell: ui/layers-panel (3), ui/toolbar (1)

### Подключи 2-го уровня (S.a.b: чтений/записей), для ключей с несколькими писателями

- S.x: S.x 28/7, S.x.ascale 15/10, S.x.panel 24/0, S.x.lv 15/0, S.x.screed 12/2, S.x.clip 13/1, S.x.stages 9/0, S.x.ies 5/2, S.x.title 6/0, S.x.cut 5/1, S.x.planZ 4/1, S.x.cats3 4/1
- S.sel: S.sel 29/62, S.sel.size 35/0
- S.ents: S.ents 451/57, S.ents.length 10/0, S.ents[] 9/0
- S.nextId: S.nextId 1/27
- S.vent: S.vent.systems 32/4, S.vent 12/4, S.vent.cur 9/3, S.vent.vmax 7/1, S.vent.norm 3/5, S.vent.off 3/3, S.vent.flexMax 2/1, S.vent.colv 1/1
- S.elec: S.elec.groups 17/4, S.elec.cur 5/3, S.elec.eng 5/0, S.elec.sockMethod 3/2, S.elec.reserve 3/1, S.elec.colorBy 3/1, S.elec.cover 3/1, S.elec 2/2, S.elec.defMethod 2/1, S.elec.joints 2/1, S.elec.autoKeyWire 1/0, S.elec.engCheck 1/0
- S.wtypes: S.wtypes 38/9, S.wtypes.0 5/0, S.wtypes.length 3/0
- S.profiles: S.profiles 11/6, S.profiles.0 2/0
- S.curWt: S.curWt 17/5
- S.ceil: S.ceil 133/4
- S.layers: S.layers 31/4, S.layers.length 1/0
- S.cur: S.cur 5/5

## 3. Диспетчеризация по типу вне владельца

Найдено 1317 проверок литерала типа (3 switch(X.type), остальное — сравнения и `['a','b'].includes(X.type)`); владелец определён для 1053. Владелец = блок модуля, регистрирующего `XT.<тип> =`; если записи в XT нет — по таблице ТЗ. «Вне владельца» = блок модуля с проверкой ≠ блок владельца (исключения finishes/furniture→building здесь **не** применяются).

Встроенные типы из таблицы ТЗ **без записи в XT** (0): .

Типы, чей XT-регистратор лежит не в блоке из таблицы ТЗ (владелец взят по XT):

| Тип | Блок по ТЗ | Блок регистрации XT | Где |
|---|---|---|---|
| sect | views | drafting | drafting/annotations:139 |
| node | views | drafting | drafting/annotations:218 |

Типы, зарегистрированные в XT, но отсутствующие в таблице ТЗ (5): reinf→building, load→building, shole→building, wniche→building, ledline→electrical.

### По типам (топ по числу проверок вне владельца)

| Тип | Владелец | Всего | Вне владельца | В своём блоке | Модулей вне | Блоки-нарушители |
|---|---|---|---|---|---|---|
| wall | building | 128 | 87 | 41 | 51 | shell×17, electrical×14, furniture×10, finishes×8, views×7, view3d×6, plumbing×6, view2d×4, hvac×4, commands×3, drafting×3, agent×2, io×2, heating×1 |
| dev | electrical | 100 | 56 | 44 | 28 | hvac×16, samples×9, shell×8, routing×4, view3d×3, building×3, furniture×3, commands×2, view2d×2, views×2, agent×1, model×1, finishes×1, plumbing×1 |
| door | building | 61 | 48 | 13 | 22 | drafting×9, shell×9, finishes×7, commands×6, io×5, view3d×3, view2d×2, hvac×2, agent×1, kernel×1, furniture×1, heating×1, views×1 |
| window | building | 58 | 43 | 15 | 18 | drafting×9, shell×7, commands×6, heating×4, hvac×4, io×3, view2d×3, agent×2, view3d×2, kernel×1, finishes×1, views×1 |
| fix | plumbing | 59 | 35 | 24 | 23 | building×12, commands×3, view3d×3, views×3, shell×3, agent×2, finishes×2, furniture×2, io×1, electrical×1, heating×1, hvac×1, samples×1 |
| ceil | building | 26 | 26 | 0 | 14 | electrical×6, hvac×5, views×5, shell×4, view3d×2, io×1, finishes×1, furniture×1, samples×1 |
| slab | building | 27 | 24 | 3 | 16 | drafting×6, view3d×4, views×4, view2d×3, electrical×3, commands×1, io×1, model×1, shell×1 |
| pipe | plumbing | 33 | 19 | 14 | 12 | building×5, hvac×5, model×2, commands×1, io×1, view2d×1, furniture×1, electrical×1, shell×1, views×1 |
| node | drafting | 18 | 17 | 1 | 6 | views×12, shell×3, commands×1, hvac×1 |
| duct | hvac | 40 | 16 | 24 | 9 | shell×7, view2d×3, views×2, agent×1, commands×1, routing×1, samples×1 |
| sect | drafting | 15 | 14 | 1 | 8 | views×9, shell×2, commands×1, view3d×1, hvac×1 |
| col | building | 24 | 13 | 11 | 10 | electrical×4, views×3, shell×2, io×1, view3d×1, hvac×1, plumbing×1 |
| wire | electrical | 40 | 12 | 28 | 8 | shell×5, view2d×3, commands×1, routing×1, view3d×1, views×1 |
| floorz | building | 16 | 11 | 5 | 10 | io×2, views×2, agent×1, finishes×1, furniture×1, electrical×1, heating×1, hvac×1, plumbing×1 |
| note | drafting | 13 | 11 | 2 | 6 | model×3, hvac×3, shell×2, commands×1, view3d×1, kernel×1 |
| beam | building | 23 | 11 | 12 | 7 | electrical×4, hvac×3, views×2, io×1, shell×1 |
| gbody | building | 13 | 10 | 3 | 5 | shell×4, views×4, io×1, plumbing×1 |
| opening | building | 16 | 8 | 8 | 7 | hvac×3, io×2, agent×1, finishes×1, shell×1 |
| pline | drafting | 36 | 8 | 28 | 6 | commands×2, io×2, view2d×2, model×1, building×1 |
| ufh | heating | 9 | 8 | 1 | 3 | plumbing×7, model×1 |
| text | drafting | 11 | 7 | 4 | 4 | view2d×3, view3d×2, shell×1, hvac×1 |
| dim | drafting | 15 | 7 | 8 | 4 | view2d×3, view3d×2, hvac×1, views×1 |
| reinf | building | 7 | 6 | 1 | 4 | shell×2, views×2, view3d×1, furniture×1 |
| ac | hvac | 27 | 5 | 22 | 4 | views×2, agent×1, view2d×1, model×1 |
| kitchen | furniture | 9 | 5 | 4 | 3 | heating×2, views×2, io×1 |
| casework | furniture | 6 | 5 | 1 | 3 | heating×2, views×2, io×1 |
| rad | heating | 7 | 5 | 2 | 4 | samples×4, io×1 |
| view3 | views | 14 | 5 | 9 | 4 | building×2, kernel×1, drafting×1, hvac×1 |
| trim | finishes | 7 | 4 | 3 | 4 | io×1, model×1, shell×1, views×1 |
| hvu | hvac | 31 | 4 | 27 | 3 | views×2, view2d×1, model×1 |
| molding | finishes | 3 | 3 | 0 | 2 | views×2, io×1 |
| stair | building | 7 | 3 | 4 | 3 | views×2, io×1 |
| rail | building | 3 | 3 | 0 | 3 | io×1, model×1, views×1 |
| cab | furniture | 3 | 3 | 0 | 3 | io×1, plumbing×1, views×1 |
| arc | drafting | 23 | 3 | 20 | 1 | view2d×3 |
| load | building | 6 | 3 | 3 | 2 | shell×2, view3d×1 |
| rhatch | building | 9 | 3 | 6 | 3 | hvac×1, shell×1, views×1 |
| line | drafting | 27 | 2 | 25 | 1 | io×2 |
| kisland | furniture | 5 | 2 | 3 | 2 | io×1, views×1 |
| acl | hvac | 8 | 2 | 6 | 2 | view2d×1, model×1 |
| circle | drafting | 20 | 2 | 18 | 1 | view2d×2 |
| roof | building | 2 | 2 | 0 | 2 | view3d×1, hvac×1 |
| shole | building | 5 | 2 | 3 | 1 | electrical×2 |
| solid | building | 1 | 1 | 0 | 1 | shell×1 |
| tv | furniture | 1 | 1 | 0 | 1 | io×1 |
| mirror | finishes | 1 | 1 | 0 | 1 | io×1 |
| curtain | finishes | 1 | 1 | 0 | 1 | io×1 |
| spline | drafting | 6 | 1 | 5 | 1 | view2d×1 |
| track | electrical | 5 | 1 | 4 | 1 | model×1 |
| wniche | building | 3 | 1 | 2 | 1 | finishes×1 |
| vshaft | hvac | 2 | 1 | 1 | 1 | building×1 |
| arpt | views | 2 | 0 | 2 | 0 |  |
| hatch | drafting | 3 | 0 | 3 | 0 |  |
| ellipse | drafting | 5 | 0 | 5 | 0 |  |
| rdim | drafting | 2 | 0 | 2 | 0 |  |
| adim | drafting | 1 | 0 | 1 | 0 |  |
| glass | building | 1 | 0 | 1 | 0 |  |
| tmod | electrical | 3 | 0 | 3 | 0 |  |
| lcalc | electrical | 1 | 0 | 1 | 0 |  |
| acalc | hvac | 5 | 0 | 5 | 0 |  |

### 30 худших модулей

| # | Модуль | Блок | Вне владельца | из них includes | Типы | Строки |
|---|---|---|---|---|---|---|
| 1 | `src/views/views.js` | views | 45 | 24 | node×11, sect×4, wall×4, ceil×4, gbody×3, col×2 … (+14) | 39, 46, 65 |
| 2 | `src/ui/object-dialog.js` | shell | 34 | 17 | wall×5, ceil×4, gbody×4, door×3, window×3, fix×3 … (+7) | 39, 39, 39 |
| 3 | `src/blocks/io/ifc-write.js` | io | 33 | 0 | door×5, window×3, floorz×2, opening×2, wall×2, ceil×1 … (+18) | 82, 84, 86 |
| 4 | `src/blocks/view2d/render.js` | view2d | 22 | 0 | window×3, wire×3, duct×3, wall×3, dev×2, slab×2 … (+5) | 179, 672, 860 |
| 5 | `src/blocks/commands/commands.js` | commands | 21 | 0 | door×6, window×6, dev×2, wall×2, fix×1, wire×1 … (+3) | 238, 238, 244 |
| 6 | `src/sheets/sheet-ui.js` | views | 20 | 9 | sect×3, kitchen×2, casework×2, fix×2, molding×2, wall×1 … (+8) | 481, 481, 481 |
| 7 | `src/mep/electrical/routing.js` | electrical | 19 | 4 | wall×4, beam×3, ceil×3, slab×3, col×2, shole×2 … (+2) | 74, 75, 75 |
| 8 | `src/drafting/modify-commands.js` | drafting | 16 | 0 | door×7, window×7, wall×2 | 53, 53, 60 |
| 9 | `src/mep/hvac/hvac-clash.js` | hvac | 16 | 0 | pipe×5, dev×4, col×1, beam×1, door×1, window×1 … (+3) | 83, 115, 116 |
| 10 | `src/ui/properties.js` | shell | 16 | 7 | wall×4, duct×4, door×3, window×2, slab×1, dev×1 … (+1) | 83, 106, 134 |
| 11 | `src/blocks/view2d/snapping.js` | view2d | 15 | 0 | text×3, dim×3, arc×3, pline×2, circle×2, slab×1 … (+1) | 85, 85, 89 |
| 12 | `src/mep/hvac/air-units.js` | hvac | 15 | 8 | dev×3, note×3, beam×2, ceil×1, roof×1, dim×1 … (+4) | 510, 530, 897 |
| 13 | `src/blocks/view3d/cutaway.js` | view3d | 14 | 0 | wall×3, door×3, ceil×2, slab×2, window×2, roof×1 … (+1) | 62, 63, 64 |
| 14 | `src/mep/hvac/air-calc.js` | hvac | 13 | 0 | dev×5, ceil×3, window×2, floorz×1, wall×1, opening×1 | 129, 139, 149 |
| 15 | `src/mep/heating/heating.js` | heating | 12 | 0 | window×4, kitchen×2, casework×2, floorz×1, wall×1, door×1 … (+1) | 399, 404, 447 |
| 16 | `src/agent/summary.js` | agent | 10 | 0 | window×2, wall×1, door×1, opening×1, floorz×1, fix×1 … (+3) | 34, 51, 52 |
| 17 | `src/elements/revision-hatches.js` | building | 10 | 2 | fix×6, pipe×2, view3×2 | 111, 322, 333 |
| 18 | `src/ui/context-menu.js` | shell | 9 | 0 | wall×2, door×1, window×1, wire×1, duct×1, node×1 … (+2) | 24, 24, 70 |
| 19 | `src/blocks/commands/element-commands.js` | commands | 8 | 0 | fix×2, pline×1, slab×1, wall×1, note×1, sect×1 … (+1) | 104, 147, 479 |
| 20 | `src/blocks/view3d/build.js` | view3d | 8 | 0 | dev×3, wall×1, slab×1, fix×1, reinf×1, load×1 | 250, 264, 322 |
| 21 | `src/blocks/view3d/placing.js` | view3d | 8 | 0 | dim×2, text×2, wire×1, note×1, wall×1, slab×1 | 156, 156, 156 |
| 22 | `src/core/entity-geometry.js` | model | 8 | 6 | pipe×1, trim×1, rail×1, track×1, acl×1, ufh×1 … (+2) | 144, 144, 144 |
| 23 | `src/samples/studio.js` | samples | 8 | 0 | dev×6, rad×1, ceil×1 | 136, 373, 554 |
| 24 | `src/ui/mep-dialog.js` | shell | 8 | 0 | dev×3, wire×3, duct×2 | 49, 55, 118 |
| 25 | `src/ui/wall-types-dialog.js` | shell | 8 | 0 | wall×5, door×1, window×1, opening×1 | 31, 77, 256 |
| 26 | `src/core/document.js` | model | 7 | 0 | note×3, dev×1, pipe×1, hvu×1, ac×1 | 221, 222, 223 |
| 27 | `src/mep/plumbing/manifold.js` | plumbing | 7 | 0 | ufh×6, dev×1 | 334, 385, 395 |
| 28 | `src/sheets/sheet-render.js` | views | 7 | 0 | duct×2, hvu×2, ac×2, sect×1 | 371, 569, 584 |
| 29 | `src/blocks/routing/engineering-data.js` | routing | 6 | 0 | dev×4, wire×1, duct×1 | 215, 244, 267 |
| 30 | `src/interior/kitchen-island.js` | furniture | 6 | 0 | wall×3, fix×1, pipe×1, dev×1 | 878, 961, 962 |

### Литералы без владельца (не entity-типы или не в таблице; не учтены)

`inst`×36, `free`×24, `none`×21, `checkbox`×13, `hidden`×10, `stage`×9, `combo`×8, `flush`×7, `slide`×7, `v3sb`×7, `11`×6, `water`×6, `plan`×6, `elev`×6, `mixer`×5, `v3h`×5, `top`×4, `horiz`×4, `valve`×4, `v3c`×4, `v3box`×4, `floor`×3, `pull`×3, `cyl`×3, `concealed`×3, `column`×3, `flat`×3, `33`×2, `POLYLINE2D`×2, `arm`×2, `open`×2, `acryl`×2, `steel`×2, `deviceorientation`×1, `LINE`×1, `CIRCLE`×1, `ARC`×1, `ELLIPSE`×1, `LWPOLYLINE`×1, `POLYLINE3D`×1

## 4. Глобальные имена и window

### Записи в window/globalThis

| Имя | Место | Способ |
|---|---|---|
| window.__kontur | `src/app/boot.js:506` | присваивание |

### Свободные идентификаторы

Имя, на которое нет декларации в модуле или импорта и которого нет в списке BROWSER из tools/imports.js (+ небольшой список стандартных DOM/JS-глобалов, добавленный в audit.js).

_нет_

## 5. changed() / pushUndo()

Определены в: changed — `src/core/history.js`, pushUndo — `src/core/history.js`. Не-вызовные ссылки (передача как callback): changed 12, pushUndo 4.

| Блок | changed() | pushUndo() | Итого |
|---|---|---|---|
| shell | 71 | 80 | 151 |
| views | 29 | 34 | 63 |
| plumbing | 21 | 41 | 62 |
| drafting | 30 | 29 | 59 |
| building | 30 | 26 | 56 |
| furniture | 12 | 34 | 46 |
| hvac | 20 | 19 | 39 |
| electrical | 14 | 24 | 38 |
| finishes | 13 | 10 | 23 |
| agent | 5 | 5 | 10 |
| commands | 6 | 4 | 10 |
| io | 5 | 5 | 10 |
| kernel | 4 | 2 | 6 |
| heating | 2 | 2 | 4 |
| uikit | 1 | 1 | 2 |
| view3d | 1 | 1 | 2 |
| routing | 0 | 1 | 1 |
| **всего** | 264 | 318 | 582 |

Топ-30 модулей:

| Модуль | Блок | changed() | pushUndo() |
|---|---|---|---|
| `src/sheets/sheet-ui.js` | views | 20 | 22 |
| `src/ui/wall-types-dialog.js` | shell | 11 | 23 |
| `src/ui/mep-dialog.js` | shell | 13 | 13 |
| `src/mep/plumbing/manifold-3d.js` | plumbing | 10 | 15 |
| `src/mep/plumbing/manifold.js` | plumbing | 2 | 21 |
| `src/ui/solid-editor.js` | shell | 11 | 10 |
| `src/drafting/modify.js` | drafting | 10 | 10 |
| `src/drafting/stages.js` | drafting | 10 | 10 |
| `src/mep/electrical/panel.js` | electrical | 3 | 16 |
| `src/ui/profiles-dialog.js` | shell | 9 | 9 |
| `src/interior/casework-ui.js` | furniture | 5 | 12 |
| `src/elements/opening-panels.js` | building | 9 | 7 |
| `src/mep/hvac/air-units.js` | hvac | 8 | 7 |
| `src/ui/forms.js` | shell | 6 | 6 |
| `src/ui/properties.js` | shell | 6 | 6 |
| `src/interior/kitchen.js` | furniture | 3 | 8 |
| `src/ui/layers-panel.js` | shell | 6 | 5 |
| `src/drafting/modify-commands.js` | drafting | 5 | 5 |
| `src/ui/side-panel.js` | shell | 5 | 5 |
| `src/blocks/commands/commands.js` | commands | 5 | 4 |
| `src/elements/finishing.js` | finishes | 6 | 3 |
| `src/elements/gkl-bodies.js` | building | 4 | 4 |
| `src/agent/ops.js` | agent | 3 | 3 |
| `src/ar/ar-notes.js` | views | 3 | 3 |
| `src/core/history.js` | kernel | 4 | 2 |
| `src/elements/layout-view.js` | finishes | 3 | 3 |
| `src/elements/levels.js` | building | 3 | 3 |
| `src/elements/stairs.js` | building | 3 | 3 |
| `src/elements/trims.js` | finishes | 3 | 3 |
| `src/mep/electrical/photometry.js` | electrical | 3 | 3 |

## Ограничения и возможные ложные срабатывания (метрики эвристические)

- Граф импортов берётся из объявлений import; tools/imports.js генерирует их из фактического использования, поэтому «импорт» = реальное использование имени, но не различает вызов во время загрузки и из обработчика.
- Блок модуля берётся из docs/audit/inventory.json, если он есть (иначе по правилам из ТЗ); модули вне правил попадают в `unmapped`. Слой блока задан таблицей LAYER в audit.js; блоки, которых в ней нет, из проверки слоёв исключаются. Расположение модулей в блоках (например app/migrate.js в kernel) определяет и число «восходящих» импортов — часть из них артефакт предложенной карты.
- S: учитываются только прямые цепочки `S.key…`. Пропускаются алиасы (`const ents = S.ents; ents.push(…)`), передача `S.key` в функции, которые её мутируют, и изменения самих элементов (`S.ents.find(…).x = 1`, `e.x = …`) — они не считаются записью в S. Деструктурирование `const {a} = S` считается чтением. Вызов `S` целиком (JSON.stringify(S)) записан в ключ `*`. Мутирующий вызов определяется по имени метода (set/add/delete/clear/sort… — возможны ложные записи для `.set()` на не-коллекциях).
- Проверки типа: ищется любое `X.type` (в том числе события DOM, токены, узлы AST и т. п.), но учитываются только литералы с известным владельцем; `ev.type==="line"` на неэлементе даст ложное срабатывание, если литерал совпадёт с именем типа. Не ловятся `const {type} = e`, `switch(t)` после `const t = e.type`, сравнения через переменные/константы, `typeOf(e) === …`, `e.type.startsWith(…)`. Массивы `.includes(X.type)` считаются отдельно (колонка includes); в «строгую» метрику не входят.
- Владелец типа — блок XT-регистратора; для типов, зарегистрированных не там, где по ТЗ, это может отличаться от целевой архитектуры (см. список расхождений). Исключения «finishes/furniture→building» в подсчёте типов не применяются, поэтому часть «нарушений» формально допустима. Регистрации `XT.x.sub =` (вложенные) и динамические `XT[t] =` игнорируются.
- Свободные идентификаторы: из through-ссылок escope; зависит от списка BROWSER (дополнен стандартными глобалами). Чтение `window.x` считается только при явном `window.`/`globalThis.`.
- changed()/pushUndo(): считаются только прямые вызовы по имени; вызовы через алиас, `window.changed()` и методы не учитываются.
