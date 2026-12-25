# Блок building — Строительные конструкции

Слой: 3a. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing.

## Назначение

Строительные конструкции: стены и их типы (walls.js, wall-types.js, build-catalog.js, wall-corners.js, wall-arc.js, wall-autojoin.js, wall-tie.js, wall-niches.js), проёмы и отверстия (openings.js), двери и окна с конфигураторами и чертежами (doors.js, door-hw.js, windows.js, window-parts.js, door-drawings.js), витражи и стекло (curtain-walls.js, glass\*.js).

Перекрытия и полы: зоны, уклоны, контуры помещений (floors.js, zone-tools.js), потолки (ceilings.js), отверстия в плитах (slab-openings.js, plan-cutters.js); лестницы (stairs.js), ограждения (railings.js), колонны и балки (structure.js, steel-profiles.js), армирование и нагрузки (reinforcement.js), крыша (roof.js), уровни и второй свет (levels.js, second-light.js), тела (solid-body.js).

Один из крупнейших блоков: 45 файлов, 22 895 строк. Разбит на подблоки-папки (таблица «Подблоки» ниже) — этап 5 блочной архитектуры (docs/REFACTOR-PLAN.md).

## Подблоки

Файлы блока лежат в папках-подблоках; корень папки содержит общие файлы каталога, проверок и спецификации. Строки — по таблице машинного раздела ниже (`Итого` там же).

| Подблок (папка)      | Назначение                                                                                                                                             | Файлов | Строк |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ----- |
| `walls/`             | Стены: типы и их материалы, соединения (L/T/X, скругления), ниши, арки, связь со штукатуркой и перекрытиями, профили, листы ГКЛ, зоны полов и потолков | 12     | 4130  |
| `openings/`          | Проёмы: двери и окна (конфигураторы, фурнитура, чертежи), витражи и алюминиевые системы, стекло, панели проёмов                                        | 13     | 7784  |
| `slabs/`             | Перекрытия: плиты, полы и потолки, отверстия в плитах, ограждения, крыша, уровни, «второй свет»                                                        | 9      | 3901  |
| `stairs/`            | Лестницы                                                                                                                                               | 1      | 1935  |
| `structure/`         | Конструкции: колонны и балки, стальные профили, армирование, тела и ГКЛ-тела, ревизионные люки, проверка пересечений с конструкциями                   | 7      | 4179  |
| корень (`building/`) | Каталог конструкций, проверки блока, спецификация                                                                                                      | 3      | 966   |

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.wtypes` | samples 12, shell 10, agent 5, commands 5, io 2, view3d 2, network 1 | — |
| `S.curWt` | shell 11, commands 6, view3d 1 | — |
| `S.ceil` | hvac 30, finishes 24, electrical 21, furniture 20, commands 11, views 10, plumbing 6, agent 5, network 5, view3d 3, routing 2, shell 2, heating 1, io 1, mep 1, view2d 1 | — |
| `S.x.screed` | electrical 8, shell 2, io 1, plumbing 1 | — |
| `S.x.wniche` | — | — |
| `S.x.wbtn` | commands 2, shell 2 | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `wall` | shell 19, electrical 15, plumbing 15, finishes 10, furniture 10, views 9, hvac 6, view2d 5, view3d 5, network 4, commands 3, drafting 3, agent 2, io 2, heating 1, mep 1 |
| `door` | drafting 9, shell 8, finishes 7, commands 6, io 5, view3d 3, hvac 2, view2d 2, agent 1, furniture 1, heating 1, model 1, network 1, views 1 |
| `window` | drafting 9, commands 6, shell 6, heating 4, hvac 4, io 3, view2d 3, views 3, agent 2, view3d 2, finishes 1, model 1, network 1 |
| `opening` | hvac 3, io 2, views 2, agent 1, finishes 1, network 1 |
| `glass` | — |
| `slab` | drafting 6, view3d 4, views 4, electrical 3, view2d 3, commands 1, io 1, model 1, plumbing 1, shell 1 |
| `ceil` | electrical 6, finishes 5, hvac 5, views 5, shell 4, view3d 2, furniture 1, io 1, samples 1 |
| `floorz` | io 2, network 2, views 2, agent 1, electrical 1, finishes 1, furniture 1, heating 1, hvac 1, plumbing 1 |
| `shole` | electrical 2 |
| `stair` | views 2, io 1 |
| `rail` | io 1, model 1, views 1 |
| `roof` | hvac 1, view3d 1 |
| `col` | electrical 3, views 3, shell 2, hvac 1, io 1, plumbing 1 |
| `beam` | electrical 4, hvac 3, views 2, io 1, plumbing 1, shell 1 |
| `solid` | shell 1 |
| `gbody` | shell 4, views 4, io 1, plumbing 1 |
| `rhatch` | hvac 1, shell 1, views 1 |
| `reinf` | shell 2, views 2, furniture 1, view3d 1 |
| `load` | shell 2, view3d 1 |
| `wniche` | finishes 1 |

## Публичный API

Точка входа блока — `src/blocks/building/index.js` (283 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (218 из 501) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `boardsAll` | `src/blocks/building/build-catalog.js` | shell (1) |
| `BRK` | `src/blocks/building/build-catalog.js` | shell (1) |
| `CTPL` | `src/blocks/building/build-catalog.js` | shell (1) |
| `insAll` | `src/blocks/building/build-catalog.js` | shell (1) |
| `lib` | `src/blocks/building/build-catalog.js` | shell (1) |
| `MAT_CLS` | `src/blocks/building/build-catalog.js` | shell (1) |
| `profsAll` | `src/blocks/building/build-catalog.js` | shell (1) |
| `registerLib` | `src/blocks/building/build-catalog.js` | shell (1) |
| `ceilSet` | `src/blocks/building/doc-api.js` | samples (3), agent (1), shell (1) |
| `curWtSet` | `src/blocks/building/doc-api.js` | samples (1), shell (1) |
| `screedSet` | `src/blocks/building/doc-api.js` | samples (2), shell (1) |
| `wallBtnSet` | `src/blocks/building/doc-api.js` | shell (1) |
| `wtypesPush` | `src/blocks/building/doc-api.js` | shell (1) |
| `wtypesSet` | `src/blocks/building/doc-api.js` | samples (1), shell (1) |
| `ALU_SYS` | `src/blocks/building/openings/curtain-walls.js` | heating (1) |
| `drawAluPlan` | `src/blocks/building/openings/curtain-walls.js` | view2d (1) |
| `winAluCfg` | `src/blocks/building/openings/curtain-walls.js` | samples (3), commands (1) |
| `doorDrawModel` | `src/blocks/building/openings/door-drawings.js` | furniture (1) |
| `doorSheets` | `src/blocks/building/openings/door-drawings.js` | furniture (1) |
| `closerSet` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `doorInner3` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `doorSeal3` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `handleSet` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `hingeSet` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `leafBody` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `stopSet` | `src/blocks/building/openings/door-hw.js` | view3d (1) |
| `applyDoorMode` | `src/blocks/building/openings/doors.js` | samples (4) |
| `defDoorCfg` | `src/blocks/building/openings/doors.js` | samples (4), agent (1), commands (1), io (1) |
| `doorModel` | `src/blocks/building/openings/doors.js` | view2d (1), view3d (1) |
| `entryFrame` | `src/blocks/building/openings/doors.js` | view3d (1) |
| `entryLeaf` | `src/blocks/building/openings/doors.js` | view3d (1) |
| `leafRot` | `src/blocks/building/openings/doors.js` | view2d (1), view3d (1) |
| `setTimeout0` | `src/blocks/building/openings/doors.js` | electrical (1) |
| `GL_HANDLE` | `src/blocks/building/openings/glass-hw.js` | shell (1) |
| `glassSheets` | `src/blocks/building/openings/glass-view.js` | furniture (1) |
| `archInView` | `src/blocks/building/openings/opening-dims.js` | views (1) |
| `archSheetDims` | `src/blocks/building/openings/opening-dims.js` | views (1) |
| `apexXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `archOf` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `areaXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (2) |
| `boxXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `clipBox` | `src/blocks/building/openings/opening-outline.js` | finishes (2) |
| `insetXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `isArched` | `src/blocks/building/openings/opening-outline.js` | finishes (1), hvac (1), shell (1), views (1) |
| `isRectOutline` | `src/blocks/building/openings/opening-outline.js` | finishes (2) |
| `opOutline` | `src/blocks/building/openings/opening-outline.js` | finishes (2), shell (1) |
| `sideXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `topAtXZ` | `src/blocks/building/openings/opening-outline.js` | finishes (1) |
| `bindCfg` | `src/blocks/building/openings/opening-panels.js` | shell (1) |
| `cornerPieces` | `src/blocks/building/openings/openings.js` | finishes (1) |
| `opArea` | `src/blocks/building/openings/openings.js` | heating (1), hvac (1), shell (1) |
| `opDefaults` | `src/blocks/building/openings/openings.js` | agent (1) |
| `openingFills` | `src/blocks/building/openings/openings.js` | views (1) |
| `prismXZ` | `src/blocks/building/openings/openings.js` | finishes (2), views (1) |
| `defWinCfg` | `src/blocks/building/openings/windows.js` | samples (4), agent (1), commands (1), io (1), shell (1) |
| `hingeAtHigh` | `src/blocks/building/openings/windows.js` | view2d (1) |
| `SILL_M` | `src/blocks/building/openings/windows.js` | view2d (1) |
| `winDoorToggle` | `src/blocks/building/openings/windows.js` | samples (1) |
| `winModel` | `src/blocks/building/openings/windows.js` | view2d (1) |
| `winOpRects` | `src/blocks/building/openings/windows.js` | finishes (1) |
| `WSYS` | `src/blocks/building/openings/windows.js` | heating (1) |
| `ceilFrameEdges` | `src/blocks/building/slabs/ceilings.js` | finishes (2) |
| `CEILK` | `src/blocks/building/slabs/ceilings.js` | commands (1) |
| `ceilLayout` | `src/blocks/building/slabs/ceilings.js` | electrical (1) |
| `ceilOutline` | `src/blocks/building/slabs/ceilings.js` | finishes (2), hvac (1) |
| `ceilTh` | `src/blocks/building/slabs/ceilings.js` | electrical (1), finishes (1) |
| `fpInner` | `src/blocks/building/slabs/floor-parts.js` | — |
| `fpJointNames` | `src/blocks/building/slabs/floor-parts.js` | finishes (1) |
| `fpRegions` | `src/blocks/building/slabs/floor-parts.js` | shell (1) |
| `fpInfo` | `src/blocks/building/slabs/floor-parts-ui.js` | shell (1) |
| `fpOpen` | `src/blocks/building/slabs/floor-parts-ui.js` | shell (1) |
| `fpState` | `src/blocks/building/slabs/floor-parts-ui.js` | shell (1) |
| `addFloorZ` | `src/blocks/building/slabs/floors.js` | shell (1) |
| `distToPoly` | `src/blocks/building/slabs/floors.js` | plumbing (3), model (1) |
| `floorAt` | `src/blocks/building/slabs/floors.js` | plumbing (5), heating (1), routing (1), shell (1) |
| `floorChecks` | `src/blocks/building/slabs/floors.js` | plumbing (1) |
| `floorLayer` | `src/blocks/building/slabs/floors.js` | samples (4) |
| `floorLayersOf` | `src/blocks/building/slabs/floors.js` | samples (4), agent (1), furniture (1) |
| `floorSrcOf` | `src/blocks/building/slabs/floors.js` | agent (1), furniture (1) |
| `floorsState` | `src/blocks/building/slabs/floors.js` | shell (1) |
| `floorZoneAt` | `src/blocks/building/slabs/floors.js` | heating (1), plumbing (1) |
| `fpSetMat` | `src/blocks/building/slabs/floors.js` | shell (1) |
| `roomAt` | `src/blocks/building/slabs/floors.js` | electrical (2), mep (2), drafting (1), furniture (1), heating (1), hvac (1), network (1) |
| `roomFloorPolyAt` | `src/blocks/building/slabs/floors.js` | agent (1), furniture (1) |
| `roomPolyAt` | `src/blocks/building/slabs/floors.js` | commands (2), plumbing (1), shell (1), views (1) |
| `scrMinAll` | `src/blocks/building/slabs/floors.js` | electrical (2), plumbing (1) |
| `wallsFootprint` | `src/blocks/building/slabs/floors.js` | commands (1), network (1), plumbing (1) |
| `zoneSurf` | `src/blocks/building/slabs/floors.js` | finishes (1) |
| `lvEntsOf` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `lvErase` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `lvFind` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1), shell (1) |
| `lvLocalZ` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `lvNeighbour` | `src/blocks/building/slabs/level-links.js` | electrical (1), hvac (1), mep (1), plumbing (1) |
| `lvPush` | `src/blocks/building/slabs/level-links.js` | hvac (1), shell (1) |
| `RL_TOL` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `rlinkAdd` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `rlinkAt` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkAxial` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkDel` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `rlinkEnd` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkGet` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkLevels` | `src/blocks/building/slabs/level-links.js` | hvac (1), plumbing (1) |
| `rlinkList` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1), shell (1) |
| `rlinkPierce` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkPlan` | `src/blocks/building/slabs/level-links.js` | hvac (1) |
| `rlinkProvider` | `src/blocks/building/slabs/level-links.js` | hvac (1), mep (1) |
| `addLevel` | `src/blocks/building/slabs/levels.js` | shell (1) |
| `drawLvOverlay` | `src/blocks/building/slabs/levels.js` | view2d (1) |
| `drawLvUnderlay` | `src/blocks/building/slabs/levels.js` | view2d (1) |
| `initLevels` | `src/blocks/building/slabs/levels.js` | shell (1) |
| `levelsState` | `src/blocks/building/slabs/levels.js` | samples (3), io (1) |
| `LV` | `src/blocks/building/slabs/levels.js` | views (6), io (3), samples (3), electrical (2), hvac (2), mep (2), shell (1) |
| `lvById` | `src/blocks/building/slabs/levels.js` | — |
| `lvCur` | `src/blocks/building/slabs/levels.js` | plumbing (8), hvac (6), mep (5), samples (4), electrical (3), commands (2), io (2), shell (2), views (2), heating (1), view3d (1) |
| `lvEntById` | `src/blocks/building/slabs/levels.js` | view3d (1) |
| `lvMark` | `src/blocks/building/slabs/levels.js` | plumbing (1) |
| `lvShow3D` | `src/blocks/building/slabs/levels.js` | mep (1) |
| `openLevels` | `src/blocks/building/slabs/levels.js` | shell (2) |
| `specAllLevels` | `src/blocks/building/slabs/levels.js` | spec (1) |
| `switchLevel` | `src/blocks/building/slabs/levels.js` | views (4), shell (1) |
| `sync3DLevels` | `src/blocks/building/slabs/levels.js` | view3d (1) |
| `withLevel` | `src/blocks/building/slabs/levels.js` | electrical (1), io (1) |
| `withLevelView` | `src/blocks/building/slabs/levels.js` | views (1) |
| `WLV` | `src/blocks/building/slabs/levels.js` | — |
| `WLVKEEP` | `src/blocks/building/slabs/levels.js` | — |
| `coverCuttersIn` | `src/blocks/building/slabs/plan-cutters.js` | finishes (1) |
| `cutHull` | `src/blocks/building/slabs/plan-cutters.js` | finishes (1) |
| `CUTK` | `src/blocks/building/slabs/plan-cutters.js` | plumbing (3), routing (1) |
| `cutPolys` | `src/blocks/building/slabs/plan-cutters.js` | finishes (1) |
| `floorFinOf` | `src/blocks/building/slabs/plan-cutters.js` | shell (1) |
| `offsetPolyline` | `src/blocks/building/slabs/railings.js` | electrical (2) |
| `slabHoles` | `src/blocks/building/slabs/railings.js` | view3d (1) |
| `slabOutline` | `src/blocks/building/slabs/railings.js` | commands (1), view3d (1) |
| `ceilSlabTop` | `src/blocks/building/slabs/second-light.js` | commands (2) |
| `lvArr` | `src/blocks/building/slabs/second-light.js` | — |
| `secondLight` | `src/blocks/building/slabs/second-light.js` | shell (2) |
| `slabCsgMeshes` | `src/blocks/building/slabs/second-light.js` | view3d (1) |
| `slabPierce` | `src/blocks/building/slabs/second-light.js` | view3d (1) |
| `slabUnder` | `src/blocks/building/slabs/second-light.js` | electrical (2), plumbing (2), hvac (1) |
| `sholeCen` | `src/blocks/building/slabs/slab-openings.js` | — |
| `sholeNear` | `src/blocks/building/slabs/slab-openings.js` | — |
| `sholePoly` | `src/blocks/building/slabs/slab-openings.js` | electrical (1) |
| `slabHoleAt` | `src/blocks/building/slabs/slab-openings.js` | commands (1) |
| `wallSnd` | `src/blocks/building/sound-checks.js` | plumbing (1) |
| `SND_SRC` | `src/blocks/building/sound-systems.js` | shell (2) |
| `wallSpecArea` | `src/blocks/building/spec-building.js` | finishes (1) |
| `stairDefaults` | `src/blocks/building/stairs/stairs.js` | samples (3) |
| `DYNK` | `src/blocks/building/structure/reinforcement.js` | commands (1) |
| `loadCheck` | `src/blocks/building/structure/reinforcement.js` | commands (1) |
| `PANEL_M` | `src/blocks/building/structure/reinforcement.js` | commands (1) |
| `addRH` | `src/blocks/building/structure/revision-hatches.js` | plumbing (1) |
| `hatchAxis` | `src/blocks/building/structure/revision-hatches.js` | shell (1) |
| `hatchesNear` | `src/blocks/building/structure/revision-hatches.js` | plumbing (1) |
| `hatchFrame` | `src/blocks/building/structure/revision-hatches.js` | finishes (1) |
| `hatchViewExtra` | `src/blocks/building/structure/revision-hatches.js` | views (1) |
| `addFeature` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `face2D` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `faceLayout` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `newSolid` | `src/blocks/building/structure/solid-body.js` | commands (1), shell (1) |
| `SFIN` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `SINS` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `SMAT` | `src/blocks/building/structure/solid-body.js` | commands (1), shell (1) |
| `solidCalc` | `src/blocks/building/structure/solid-body.js` | shell (2) |
| `solidEval` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `solidFaces` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `solidTouch` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `SPTS` | `src/blocks/building/structure/solid-body.js` | shell (1) |
| `BRICK_COL` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `GLULAM_BEAM` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `GLULAM_COL` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `sizesOf` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `STEEL` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `steelSection` | `src/blocks/building/structure/steel-profiles.js` | commands (1) |
| `clashOfNew` | `src/blocks/building/structure/struct-clash.js` | commands (1) |
| `colPoly` | `src/blocks/building/structure/structure.js` | electrical (1) |
| `placeOnCol` | `src/blocks/building/structure/structure.js` | commands (1) |
| `structBox` | `src/blocks/building/structure/structure.js` | commands (1), hvac (1) |
| `vedRoomRows` | `src/blocks/building/ved-building.js` | finishes (1) |
| `frameClashText` | `src/blocks/building/walls/frame-acts.js` | plumbing (1) |
| `frameIssues` | `src/blocks/building/walls/frame-acts.js` | electrical (1), hvac (1), plumbing (1) |
| `planWay` | `src/blocks/building/walls/frame-acts.js` | plumbing (1) |
| `FRAME_GAP` | `src/blocks/building/walls/frame-bodies.js` | plumbing (2) |
| `frameClash` | `src/blocks/building/walls/frame-bodies.js` | electrical (1), hvac (1), plumbing (1) |
| `stayStuds` | `src/blocks/building/walls/frame-bodies.js` | plumbing (2), electrical (1) |
| `HANGER_H` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `hangerPut` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `liningProfPut` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `liningTrackPut` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `studPut` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `trackPut` | `src/blocks/building/walls/frame-parts.js` | views (1) |
| `slideSide` | `src/blocks/building/walls/frame-slide.js` | electrical (1) |
| `packSheets` | `src/blocks/building/walls/gkl-sheets.js` | shell (1) |
| `defaultProfiles` | `src/blocks/building/walls/profiles.js` | finishes (1), samples (1) |
| `getProf` | `src/blocks/building/walls/profiles.js` | finishes (4), commands (1), furniture (1), hvac (1) |
| `PK` | `src/blocks/building/walls/profiles.js` | finishes (1), shell (1) |
| `profLibAdd` | `src/blocks/building/walls/profiles.js` | finishes (2) |
| `profLibFind` | `src/blocks/building/walls/profiles.js` | finishes (1) |
| `profLibGet` | `src/blocks/building/walls/profiles.js` | shell (1) |
| `profOpts` | `src/blocks/building/walls/profiles.js` | finishes (2) |
| `profReady` | `src/blocks/building/walls/profiles.js` | shell (1) |
| `arcBendPoly` | `src/blocks/building/walls/wall-arc.js` | view2d (1) |
| `arcLocal` | `src/blocks/building/walls/wall-arc.js` | commands (1), electrical (1) |
| `arcOf` | `src/blocks/building/walls/wall-arc.js` | commands (1), electrical (1), finishes (1), shell (1) |
| `arcPrism` | `src/blocks/building/walls/wall-arc.js` | view3d (1), views (1) |
| `arcPt` | `src/blocks/building/walls/wall-arc.js` | commands (1), electrical (1), finishes (1), view2d (1) |
| `arcStep` | `src/blocks/building/walls/wall-arc.js` | view2d (1) |
| `sagittaOfR` | `src/blocks/building/walls/wall-arc.js` | commands (1), shell (1) |
| `sagittaThrough` | `src/blocks/building/walls/wall-arc.js` | commands (1) |
| `wArcTan` | `src/blocks/building/walls/wall-arc.js` | commands (1) |
| `autoJoinEnd` | `src/blocks/building/walls/wall-autojoin.js` | commands (1) |
| `joinWallsCmd` | `src/blocks/building/walls/wall-autojoin.js` | shell (1) |
| `arcR` | `src/blocks/building/walls/wall-corners.js` | views (1) |
| `cornerArcs` | `src/blocks/building/walls/wall-corners.js` | view2d (1), views (1) |
| `mortarFill` | `src/blocks/building/walls/wall-corners.js` | view2d (1), views (1) |
| `stripChords` | `src/blocks/building/walls/wall-corners.js` | view2d (1) |
| `wallFaceRounds` | `src/blocks/building/walls/wall-corners.js` | finishes (1) |
| `setCurWt` | `src/blocks/building/walls/wall-current.js` | shell (3), commands (1) |
| `wtQuickMenu` | `src/blocks/building/walls/wall-current.js` | commands (1) |
| `wallLiningPolys` | `src/blocks/building/walls/wall-lining.js` | plumbing (1) |
| `passOutline` | `src/blocks/building/walls/wall-passes.js` | hvac (1) |
| `passPlanPoly` | `src/blocks/building/walls/wall-passes.js` | hvac (1) |
| `passRing` | `src/blocks/building/walls/wall-passes.js` | hvac (1) |
| `passSpan` | `src/blocks/building/walls/wall-passes.js` | hvac (1) |
| `wallAxisHit` | `src/blocks/building/walls/wall-passes.js` | plumbing (2), hvac (1) |
| `wallPassCuts` | `src/blocks/building/walls/wall-passes.js` | finishes (1), views (1) |
| `wallPasses` | `src/blocks/building/walls/wall-passes.js` | — |
| `wallPassGeom` | `src/blocks/building/walls/wall-passes.js` | hvac (1) |
| `BUILDUP_FREE_GAP` | `src/blocks/building/walls/wall-types.js` | — |
| `buildupFree` | `src/blocks/building/walls/wall-types.js` | — |
| `buildupOf` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `buildupStud` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `cavityOf` | `src/blocks/building/walls/wall-types.js` | commands (1) |
| `computeType` | `src/blocks/building/walls/wall-types.js` | samples (4), io (3), plumbing (3), shell (3), agent (2), electrical (2), hvac (2), view3d (2), views (2), commands (1), finishes (1), heating (1), network (1), view2d (1) |
| `coreOf` | `src/blocks/building/walls/wall-types.js` | electrical (1), plumbing (1) |
| `defaultWallTypes` | `src/blocks/building/walls/wall-types.js` | samples (1) |
| `defFin` | `src/blocks/building/walls/wall-types.js` | io (2), commands (1), shell (1) |
| `FIN` | `src/blocks/building/walls/wall-types.js` | finishes (2), shell (1) |
| `findOrMakeType` | `src/blocks/building/walls/wall-types.js` | io (2), shell (2) |
| `isFramedType` | `src/blocks/building/walls/wall-types.js` | electrical (2), plumbing (2), views (2) |
| `isKnauf` | `src/blocks/building/walls/wall-types.js` | electrical (5), plumbing (2), commands (1), finishes (1), furniture (1), network (1), view2d (1) |
| `isMasonryCls` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `isRC` | `src/blocks/building/walls/wall-types.js` | electrical (2), plumbing (2), view3d (1) |
| `KN` | `src/blocks/building/walls/wall-types.js` | shell (2), views (1) |
| `knaufToCustom` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `knName` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `MATS` | `src/blocks/building/walls/wall-types.js` | views (2), shell (1), view3d (1) |
| `presetLabel` | `src/blocks/building/walls/wall-types.js` | commands (1), shell (1) |
| `presetType` | `src/blocks/building/walls/wall-types.js` | commands (1) |
| `RAL` | `src/blocks/building/walls/wall-types.js` | finishes (2), shell (1) |
| `setBuildup` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `SHEETS` | `src/blocks/building/walls/wall-types.js` | shell (2), view2d (1), view3d (1), views (1) |
| `tcache` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `typeOf` | `src/blocks/building/walls/wall-types.js` | electrical (4), plumbing (4), views (3), hvac (2), agent (1), finishes (1), heating (1), io (1), network (1), shell (1), view2d (1), view3d (1) |
| `WALL_PRESETS` | `src/blocks/building/walls/wall-types.js` | shell (2), commands (1) |
| `wallBaseOf` | `src/blocks/building/walls/wall-types.js` | shell (1) |
| `byId` | `src/blocks/building/walls/walls.js` | electrical (20), plumbing (8), shell (8), mep (7), views (6), furniture (5), hvac (5), view3d (5), finishes (4), drafting (2), commands (1), heating (1), routing (1) |
| `clipHP` | `src/blocks/building/walls/walls.js` | — |
| `clipX` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `clipY` | `src/blocks/building/walls/walls.js` | views (1) |
| `coreRangeT` | `src/blocks/building/walls/walls.js` | — |
| `doorMass` | `src/blocks/building/walls/walls.js` | shell (1) |
| `drawStudsPlan` | `src/blocks/building/walls/walls.js` | view2d (1) |
| `flipSelWalls` | `src/blocks/building/walls/walls.js` | shell (3) |
| `gklFrame3D` | `src/blocks/building/walls/walls.js` | shell (2), views (1) |
| `gklWall` | `src/blocks/building/walls/walls.js` | plumbing (3), shell (2), views (2) |
| `hosted` | `src/blocks/building/walls/walls.js` | shell (2), heating (1), hvac (1), io (1) |
| `joinsAll` | `src/blocks/building/walls/walls.js` | finishes (2), view2d (1), views (1) |
| `lineX` | `src/blocks/building/walls/walls.js` | commands (1), drafting (1), heating (1) |
| `locOffT` | `src/blocks/building/walls/walls.js` | commands (1), shell (1), view3d (1) |
| `nicheBands` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `nicheHoles` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `opInfo` | `src/blocks/building/walls/walls.js` | hvac (3), finishes (2), furniture (2), shell (2), heating (1), io (1), view2d (1) |
| `prismL` | `src/blocks/building/walls/walls.js` | finishes (1), view3d (1), views (1) |
| `rectSub` | `src/blocks/building/walls/walls.js` | finishes (2), plumbing (2), view3d (1), views (1) |
| `RFK` | `src/blocks/building/walls/walls.js` | shell (1) |
| `RFLIM` | `src/blocks/building/walls/walls.js` | shell (1) |
| `syncWalls` | `src/blocks/building/walls/walls.js` | shell (5) |
| `wallFrame` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `wallInfo` | `src/blocks/building/walls/walls.js` | plumbing (14), finishes (12), electrical (5), furniture (4), samples (3), commands (2), hvac (2), view3d (2), agent (1), heating (1), io (1), network (1), shell (1), view2d (1), views (1) |
| `wallNiches` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `wallPieces` | `src/blocks/building/walls/walls.js` | view3d (1), views (1) |
| `WLOC` | `src/blocks/building/walls/walls.js` | shell (2), commands (1) |
| `WLOC_SHORT` | `src/blocks/building/walls/walls.js` | commands (1) |

## Зависимости

Слой: 3a. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, spec, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 54 / 349 | ок |
| kernel | 0 | 25 / 62 | ок |
| model | 1 | 47 / 227 | ок |
| catalog | 2 | 6 / 9 | мимо depends |
| checks | 2 | 3 / 3 | ок |
| commands | 2 | 15 / 26 | ок |
| routing | 2 | 8 / 12 | ок |
| spec | 2 | 2 / 4 | ок |
| uikit | 2 | 31 / 81 | ок |
| view2d | 2 | 24 / 67 | ок |
| view3d | 2 | 22 / 37 | ок |
| drafting | 3a | 3 / 4 | мимо depends |
| electrical | 3b | 3 / 6 | мимо depends, выше слоем |
| finishes | 3b | 6 / 24 | мимо depends, выше слоем |
| furniture | 3b | 3 / 9 | мимо depends, выше слоем |
| heating | 3b | 1 / 1 | мимо depends, выше слоем |
| hvac | 3b | 1 / 1 | мимо depends, выше слоем |
| plumbing | 3b | 5 / 15 | мимо depends, выше слоем |
| views | 3b | 1 / 1 | мимо depends, выше слоем |
| shell | 4 | 3 / 12 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 32 / 82 | 20 / 143 |
| layer | импорт из более высокого слоя | 23 / 69 | 16 / 139 |
| state | запись в чужой ключ S | 1 / 1 | — |
| type | проверка чужого типа | 12 / 24 | 128 / 220 |
| cycle | обратные рёбра циклов | 23 / 69 | 20 / 143 |

## События

Излучает: `level:copy`, `level:del`.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/building/build-catalog.js` | 363 | Catalogue for custom wall and lining types («Конструктор»): sheet boards, frame profiles, insulation, and the project library of the user's own materials / boa… |
| `src/blocks/building/checks-building.js` | 348 | Checks of the building block (docs/validation.js runs them): niches deeper than the wall, wall height and brackets, sheet joints, door leaves, openings in load… |
| `src/blocks/building/doc-api.js` | 35 | Writes into the keys of the document S that the block `building` owns (S.wtypes, S.curWt, S.ceil, S.x.screed, S.x.wbtn), as functions: other blocks call these… |
| `src/blocks/building/openings/curtain-walls.js` | 1084 | Aluminium glazing (витражи): stick curtain walls (стоечно-ригельные: стойки, ригели, прижимная планка, декоративная крышка) and frame systems (рамные витражи,… |
| `src/blocks/building/openings/door-drawings.js` | 2886 | Drawing set (A3) of a door, like the one of case furniture: general view with the plan section, the leaf with its filling and every milling on its edges, the f… |
| `src/blocks/building/openings/door-hw.js` | 750 | Shaped parts of an interior door in 3D: the leaf by its style (flat, panelled, ribbed, grooved, glazed with beads and a glazing grid, aluminium edges), hinges,… |
| `src/blocks/building/openings/door-models.js` | 439 | Manufacturer models of the hardware of an interior door (hinges, mortise locks, euro cylinders with a thumb-turn) placed by their data: which models serve the… |
| `src/blocks/building/openings/doors.js` | 542 | Door configurator model (leaves, frames, hardware), entry doors |
| `src/blocks/building/openings/glass-3d.js` | 581 | The 3D model of glass constructions (shower screens, glass partitions): glass with a polished edge, hinges (wall–glass, glass–glass at any angle, butt hinges o… |
| `src/blocks/building/openings/glass-hw.js` | 681 | Glass for bathrooms (shower screens and doors) and interior glass partitions: the catalogue (glass, systems, profiles, hinges, clamps, bars, seals, thresholds,… |
| `src/blocks/building/openings/glass-view.js` | 278 | «Чертёж стекла» — the order drawing of a glass construction: the plan of the run, every panel with its size, the holes and cut-outs with their distances from t… |
| `src/blocks/building/openings/glass.js` | 495 | Glass constructions as one element type `glass`: shower screens and doors (use 'shower') and interior glass partitions (use 'part'), each as a frameless system… |
| `src/blocks/building/openings/glazing-bars.js` | 211 | Glazing bars of a window («раскладка», шпросы): a grid of bars in every glass, cut by the arch, and rays in the arched part with an inner arc |
| `src/blocks/building/openings/opening-dims.js` | 70 | Dimensions of an arched window or opening for a 3D view on a sheet (an elevation, a facade, a section): the width, the whole height, the height to the springin… |
| `src/blocks/building/openings/opening-outline.js` | 452 | The outline of an opening in a wall — one function for the empty opening («Проём») and for a window or a curtain wall with an arched top (the same keys of the… |
| `src/blocks/building/openings/opening-panels.js` | 646 | Properties panels of doors and windows (XT.door / XT.window panel and bind) |
| `src/blocks/building/openings/opening-place.js` | 124 | Placing a door, a window or an opening on a wall: the wall under a point, a free place beside the neighbours, and the re-hosting of an opening that is moved or… |
| `src/blocks/building/openings/opening-xt.js` | 304 | XT.door and XT.window — the element types «door» and «window» in the registry of element types |
| `src/blocks/building/openings/openings.js` | 645 | Door openings without a door (проёмы): rectangular, arches (semicircular, segmental, elliptic, pointed), sloped or trapezoid tops and free polygons, with round… |
| `src/blocks/building/openings/window-3d.js` | 258 | The 3D model of a window (XT.window.build3): the frame, the mullions and the transom, the sashes with the handles, hinges and insect screens, the glass units w… |
| `src/blocks/building/openings/window-parts.js` | 406 | Shaped parts of a PVC window, in the local frame of the window model (s — along the wall, d — across it, + into the room, z — up; see buildWin3 in view3d/build… |
| `src/blocks/building/openings/windows.js` | 362 | Window configurator model |
| `src/blocks/building/slabs/ceilings.js` | 1375 | Ceilings: slab finish, Knauf frame ceilings (profile layout), stretch ceilings |
| `src/blocks/building/slabs/floor-parts-ui.js` | 645 | «Конструктор пола»: what the floor zone does with its parts (floor-parts.js) — the joints between the regions (kinds by the difference of heights and coverings… |
| `src/blocks/building/slabs/floor-parts.js` | 529 | Parts of a floor zone (floorz.parts, «Конструктор пола»): the dividing lines and closed outlines drawn inside a zone (polylines with arc segments, the same dat… |
| `src/blocks/building/slabs/floors.js` | 1688 | Floor build-up zones (slab → screed → levelling → covering), slopes, room contour detection |
| `src/blocks/building/slabs/level-links.js` | 388 | Links of the risers of neighbouring levels (floors) through the slab: a riser of the lower level is joined to the riser of the upper one, in line (coaxial) or… |
| `src/blocks/building/slabs/levels.js` | 607 | Levels (floors of a building): current level, other levels in 3D, underlay on the plan, levels dialog |
| `src/blocks/building/slabs/plan-cutters.js` | 371 | Что прорезает пол и потолок: внутрипольные конвекторы, напольные лючки и розетки, колонны, вентшахты, отверстия в плите |
| `src/blocks/building/slabs/railings.js` | 337 | Railings as standalone elements (galleries, openings) and slab holes |
| `src/blocks/building/slabs/roof.js` | 378 | Roof — a visual element (no layers, no structure): over an outline (by points or the outline of the level's walls) |
| `src/blocks/building/slabs/second-light.js` | 262 | «Второй свет» (a double-height room) |
| `src/blocks/building/slabs/slab-openings.js` | 834 | Openings in slabs (penetrations) and checks of pipes passing through slabs |
| `src/blocks/building/slabs/slab-xt.js` | 141 | XT.slab — the element type «slab» (floor slab, ceiling slab) in the registry of element types: plan primitives, snap points, grips, mapping (move / rotate / mi… |
| `src/blocks/building/sound-checks.js` | 43 | Checks of the soundproofing systems (sound-systems.js): sockets and switches in a soundproofed wall, pipes through it, the space of an acoustic ceiling |
| `src/blocks/building/sound-systems.js` | 159 | Soundproofing systems of the manufacturer (task 14 of the roadmap) as DATA over the existing machinery: wall systems are templates of the wall-type constructor… |
| `src/blocks/building/spec-building.js` | 610 | Specification sections of the building block: the walls (types, GKL / Knauf layout, masonry, finishes, rounded corners), the openings (door and window buckets,… |
| `src/blocks/building/stairs/stairs.js` | 1948 | Stairs: geometry, solids, treads/finishes, railings on stairs, plan, checks, walls under stairs |
| `src/blocks/building/structure/gkl-bodies.js` | 436 | Modelled GKL bodies: boxes, suspended fireplaces, niches |
| `src/blocks/building/structure/reinforcement.js` | 1098 | Reinforcement inside walls (steel tubes, OSB/plywood) and point loads with a simple verdict |
| `src/blocks/building/structure/revision-hatches.js` | 895 | Revision (access) hatches: frames, reach of hatches, which elements need access, hatch views and specification |
| `src/blocks/building/structure/solid-body.js` | 818 | Universal solid bodies («Тело»): boxes, podiums, niches, fireplaces, columns casings, furniture-like built-ins |
| `src/blocks/building/structure/steel-profiles.js` | 269 | Catalogue of rolled and welded steel sections for columns and beams, timber and masonry presets, and section geometry |
| `src/blocks/building/structure/struct-clash.js` | 142 | Collisions of load-bearing structure (columns, beams) with openings (doors, windows, shaped openings), ventilation shafts and other columns |
| `src/blocks/building/structure/structure.js` | 697 | Load-bearing structure: columns and beams |
| `src/blocks/building/ved-building.js` | 226 | Sources of ведомостей of the building block (registry blocks/spec/ved-model): экспликация помещений, ведомость проёмов (окна, двери), стены по типам, потолки,… |
| `src/blocks/building/walls/frame-acts.js` | 240 | What to say and what to offer about a clash of a route with the frame of a wall (frame-bodies.js frameClash): the text of the remark and the actions on the sid… |
| `src/blocks/building/walls/frame-bodies.js` | 650 | The bodies of the engineering routes (pipes, assemblies, risers, ducts, lines of air conditioners) and of the boxes in the wall against the frame of a framed w… |
| `src/blocks/building/walls/frame-parts.js` | 328 | Parts of plasterboard frames from models: the sections of the profiles ПС / ПН / ПП / ПНП (models/src/building/profile, the generator extrudes the section to a… |
| `src/blocks/building/walls/frame-shift.js` | 186 | The shift of the layout of a framed wall: the ordinary studs TOGETHER with the sheets go along the wall, the pipe stays (the decision of the owner of 2026-12-2… |
| `src/blocks/building/walls/frame-slide.js` | 139 | The way of a thing that stands on the face of a framed wall (a block of sockets, a panel) off a stud that must stay (frame-bodies.js): how far it goes along th… |
| `src/blocks/building/walls/gkl-sheets.js` | 131 | GKL sheet layout and stock packing for partitions and ceilings |
| `src/blocks/building/walls/profiles.js` | 195 | Profiles (sections) for door/window frames, extensions and casings |
| `src/blocks/building/walls/wall-arc.js` | 175 | Curved walls: a wall with `arc` — the sagitta (mm) of its axis, positive to the left of a→b (the side of the wall normal n) |
| `src/blocks/building/walls/wall-autojoin.js` | 147 | Walls join (L mitre / butt, T, X) only where their axis ends meet exactly |
| `src/blocks/building/walls/wall-corners.js` | 346 | Rounded wall corners |
| `src/blocks/building/walls/wall-current.js` | 70 | The wall type new walls are drawn with: it follows the last type chosen anywhere — in the wall command, in its right-click menu, in the properties of a wall, i… |
| `src/blocks/building/walls/wall-lining.js` | 141 | Linings (облицовки) of a wall: a frame with boards that stands off its base (a masonry / concrete layer of the same wall, or the face of the wall next to the b… |
| `src/blocks/building/walls/wall-niches.js` | 529 | Niches in walls and partitions («Ниша», НИША): a recess pushed into a wall side — like push/pull of the converter: the outline on the face (two points along th… |
| `src/blocks/building/walls/wall-passes.js` | 990 | Holes that engineering routes make in the walls they pass (a duct, a pipe) |
| `src/blocks/building/walls/wall-tie.js` | 89 | How a wall meets the slabs |
| `src/blocks/building/walls/wall-types.js` | 845 | Wall types: Knauf systems and layered walls, materials, finishes |
| `src/blocks/building/walls/wall-xt.js` | 578 | XT.wall — the element type «wall» in the registry of element types: plan primitives, picking, snap points, grips, mapping (move / rotate / mirror), plan drawin… |
| `src/blocks/building/walls/walls.js` | 2260 | Walls: joins (L/T/X), location line, wall pieces and outlines, GKL frame, openings and niches |
| `src/blocks/building/walls/zone-tools.js` | 300 | Работа с границами полов и потолков: - контур помещения с заходом в проёмы (до грани стены, до середины проёма или насквозь; французские окна — как двери) и об… |

Итого: 65 модулей, 35195 строк.
<!-- auto:end -->

## Инварианты

- Связи стояков (`S.x.rl`) пишет только `level-links.js`; модуль не знает ни одной системы — стояк и построенное по связи (`made`) принадлежат поставщику системы (`rlinkProvider`). Путь перехода — чистая геометрия `rlinkPlan`, отводы и сечения подставляет система.
- Колонна не может стоять в окне, балка не может пересекать проём двери: правка с таким пересечением откатывается (blocks/building/structure/struct-clash.js; ARCHITECTURE, раздел 2).
- Тела конструкций замкнуты: колонна (прямоугольная, круглая, ж/б, брус, кирпич, стальной профиль с плитой и оголовком, обетонирование), ригель и марш лестницы строятся без открытых рёбер, поэтому на разрезе и срезе стен по высоте заливаются (view3d: section-caps, cutaway). Профиль-многоугольник `prismPoly` замкнут при любой намотке. Тест: 185-cut-columns-beams.
- Наружная стена стоит на перекрытии своего уровня и доходит до низа перекрытия над ним, так что фасад непрерывен. Перегородка стоит на чистом полу, если в свойствах не задано иное (blocks/building/walls/wall-tie.js, заголовок).
- Контур арочного окна и проёма даёт одна функция `opOutline` (openings/opening-outline.js); окно хранит форму теми же ключами `shape`, `rise`. Стена режется по габариту проёма, углы над аркой возвращают `openingFills` / `openingCorners`: новый слой или отделка стены обязаны их построить.
- Криволинейная стена (wall.arc) — двери, окна и настенные объекты на ней не ставятся (blocks/building/walls/wall-arc.js, заголовок).
- Стены соединяются L, T или X только тогда, когда концы осей совпадают; автостыковка подтягивает концы к осям соседних стен (blocks/building/walls/wall-autojoin.js, заголовок).
- Тип стены, которым рисуется новая стена, — последний выбранный тип (blocks/building/walls/wall-current.js, заголовок).
- Тело — история элементов add, cut, ins; вычисляется через CSG. У граней теги «элемент:грань», по ним привязаны отделка, электроточки и размеры (ARCHITECTURE, раздел 5).
- Потолок режется всем, что сообщает контур выреза (`XT.<тип>.cut(e, 'ceil')`); вырез с рамкой (`XT.<тип>.cutFrame`, пример — ниша карниза) получает у потолка свой каркас: ПН и подвесы по кромке, основная раскладка ПП обрезается у выреза, внутренние вырезы (отверстия) исключены из площади, листов и профилей (blocks/building/slabs/ceilings, `ceilFrameEdges`, `ceilLayout`).
- Типы wall, door, window, slab зарегистрированы не через XT, а во встроенном switch; перенос в XT — этап 3 (block.json, notes).

## Типовые задачи → куда смотреть

- облицовка на каркасе с зазором до основы (С625, С623, нарост): где по толщине стены зазор и каркас, контуры в плане, плоскость каркаса для усиления → src/blocks/building/walls/wall-lining.js (`wallLining`, `wallFrameMid`, `wallBandPoly`, `wallLiningPolys`); усиление в плоскости каркаса и глубина каркаса — `XT.reinf.segs` / `build3`, `reinfCavity` (structure/reinforcement.js); тесты 1750–1753
- каркас ГКЛ и всё, что в нём стоит или его проходит (трубы, подрозетники, щит, фреон, дренаж, воздуховоды): подгонка стоек, отверстия в стойках, проём с перемычками для широкого прохода (`fit.wide`), ошибки → src/blocks/building/walls/frame-bodies.js; текст и кнопки замечаний (`frameIssues`; сдвиг стены / облицовки, профиль шире) → frame-acts.js; сдвиг раскладки стоек и листов (`gko`) → frame-shift.js; сдвиг блока розеток вдоль стены (не в проём, угол, другой блок, мебель) → frame-slide.js; тесты 1820–1822, 1825, 1835, 1836, 1839
- отверстие в плите: формы (круглое, прямоугольное, свободный контур `pts` + `b`), рисование и правка контура, кто его читает, площадь плиты за вычетом отверстий → src/blocks/building/slabs/slab-openings.js (`sholePoly`, `sholeArea`, `sholeCen`, `sholeBad`, `sholeNear`, `sholeFits`, `mkSHole`, `sholeFreeIssues`), src/blocks/building/slabs/railings.js (`slabOpenings`, `slabHoles`, `slabArea`); правка вершин и дуг — src/blocks/drafting/vertex-edit.js (хук `arcEdges`)
- связь стояков соседних этажей (общий механизм для вентиляции и канализации: записи `S.x.rl`, поставщики стояков `rlinkProvider`, планировщик пути перехода `rlinkPlan`, проходка `rlinkPierce`, метки на плане, `lvPush`/`lvErase` для элементов любого этажа) → src/blocks/building/slabs/level-links; системная часть (вентиляция) — src/blocks/hvac/vent-links
- состав стены, слои, стыки, отверстия → src/blocks/building/walls/walls.js, src/blocks/building/walls/wall-types.js, src/blocks/building/build-catalog.js
- дверь и окно: модель, фурнитура, чертежи → src/blocks/building/openings/doors.js, src/blocks/building/openings/door-hw.js, src/blocks/building/openings/door-drawings.js, src/blocks/building/openings/windows.js, src/blocks/building/openings/window-parts.js
- плавное открывание двери в 3D: части со своим законом движения (звенья скрытой петли, язычок, рычаги доводчика) → `plan.subs` в src/blocks/building/openings/door-models.js, `closerSet` в door-hw.js; створка — `doorMove` в view3d/build.js; кнопки — `XT.door.action`
- конструктор пола (участки зоны пола, стыки, профили, швы, окно, команда ПОЛКОНСТР) → src/blocks/building/slabs/floor-parts.js (геометрия), src/blocks/building/slabs/floor-parts-ui.js (стыки, 3D, спецификация, проверки, окно), хуки `XT.floorz` в floors.js
- полы и потолки, контуры помещений → src/blocks/building/slabs/floors.js, src/blocks/building/slabs/ceilings.js, src/blocks/building/walls/zone-tools.js
- что вырезает потолок (колонна, шахта, ниша карниза), каркас у выреза → src/blocks/building/slabs/plan-cutters.js, src/blocks/building/slabs/ceilings.js (`ceilFrameEdges`, `ceilLayout`)
- лестница, колонна, балка, армирование → src/blocks/building/stairs/stairs.js, src/blocks/building/structure/structure.js, src/blocks/building/structure/reinforcement.js
- тело (ниша, короб, подиум) → src/blocks/building/structure/solid-body.js (редактор — src/ui/solid-editor.js)
- арочное окно или проём: контур, зажим размеров, вложенные контуры, углы над аркой → src/blocks/building/openings/opening-outline.js; поля и створки → src/blocks/building/openings/windows.js (`winArchModel`, `winGlassOf`), 3D → src/blocks/building/openings/window-3d.js, раскладка → src/blocks/building/openings/glazing-bars.js, витраж → src/blocks/building/openings/curtain-walls.js (`aluArch`), размеры вида → src/blocks/building/openings/opening-dims.js
- постановка проёма на стену, сдвиг к свободному месту, перенос копии проёма на другую стену → src/blocks/building/openings/opening-place.js
- второй свет и уровни → src/blocks/building/slabs/second-light.js, src/blocks/building/slabs/levels.js

## Тесты

`npm test -- building` — тестов в блоке по tests/blocks.json: 53.
