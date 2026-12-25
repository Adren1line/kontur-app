# Точки расширения и реестры

Блоки не вызывают друг друга по имени: слой выше регистрирует свои реакции в реестре слоя ниже при загрузке модуля. Номера строк — место регистрации. Порядок — числовой `order`: меньше раньше; при равных — порядок загрузки модулей.

## afterChange

Вызывается в конце каждого `changed()` после `save()`. Объявлено: `src/core/history.js`.

| order | Функция | Регистрация | Блок |
|---|---|---|---|
| 5 | followLedWires (src/blocks/electrical/led-lines.js:399) | src/blocks/electrical/led-lines.js:418 | electrical |
| 10 | (встроена) | src/blocks/view2d/render.js:2576 | view2d |
| 20 | (встроена) | src/ui/side-panel.js:525 | shell |
| 30 | (встроена) | src/blocks/checks/validation.js:199 | checks |
| 40 | (встроена) | src/blocks/view3d/build.js:1280 | view3d |
| 60 | (встроена) в initScreenHide | src/ui/screen-hide.js:136 | shell |
| 90 | mepmDocChanged (src/blocks/mep/mepm-mode.js:514) | src/blocks/mep/mepm-mode.js:520 | mep |
| 95 | again | src/blocks/mep/mepsim-ui.js:471 | mep |

## guardChange

Первым в `changed()`; сообщение вместо `null` откатывает изменение. Порядок — порядок регистрации.

| order | Функция | Регистрация | Блок |
|---|---|---|---|
| 50 (по умолчанию) | structGuard (src/blocks/building/structure/struct-clash.js:113) | src/blocks/building/structure/struct-clash.js:142 | building |

## afterAdd

После `addEnt()` (элемент уже добавлен и вызван `changed()`).

| order | Функция | Регистрация | Блок |
|---|---|---|---|
| 5 | (встроена) | src/blocks/building/walls/walls.js:2255 | building |
| 50 (по умолчанию) | xAfterAdd (src/blocks/checks/validation.js:191) | src/blocks/checks/validation.js:200 | checks |
| 60 | (встроена) | src/blocks/hvac/vent-links.js:447 | hvac |
| 62 | (встроена) | src/blocks/electrical/level-risers.js:215 | null |

## afterRestore

В конце `restore()`, после загрузки и миграции проекта.

| order | Функция | Регистрация | Блок |
|---|---|---|---|
| 50 (по умолчанию) | (встроена) | src/blocks/building/slabs/levels.js:600 | building |
| 50 (по умолчанию) | (встроена) | src/blocks/building/slabs/wall-cap.js:302 | null |
| 50 (по умолчанию) | (встроена) | src/blocks/view2d/viewport.js:165 | view2d |
| 50 (по умолчанию) | (встроена) | src/blocks/views/sheet-win.js:164 | views |
| 90 | mepmDocChanged (src/blocks/mep/mepm-mode.js:514) | src/blocks/mep/mepm-mode.js:521 | mep |
| 95 | again | src/blocks/mep/mepsim-ui.js:472 | mep |

## docDefaults

Значения по умолчанию частей документа, которых может не быть в загружаемом проекте (`restore()`).

| Ключ | Функция | Регистрация | Блок |
|---|---|---|---|
| `docDefaults.elec` | defaultElec (src/blocks/routing/engineering-data.js:146) | src/blocks/routing/engineering-data.js:315 | routing |
| `docDefaults.profiles` | defaultProfiles (src/blocks/building/walls/profiles.js:32) | src/blocks/building/walls/profiles.js:195 | building |
| `docDefaults.vent` | defaultVent (src/blocks/routing/engineering-data.js:159) | src/blocks/routing/engineering-data.js:316 | routing |
| `docDefaults.wtypes` | defaultWallTypes (src/blocks/building/walls/wall-types.js:344) | src/blocks/building/walls/wall-types.js:810 | building |

## uiHooks

Обратные вызовы интерфейса из ядра и блоков: `uiHooks.<ключ> = функция` задаёт реализацию, `uiHooks.<ключ>?.()` вызывает. «Вызывают» — блок и число модулей.

| Ключ | Значение | Регистрация | Блок | Вызывают |
|---|---|---|---|---|
| `uiHooks.afterEdit` | (встроена) | src/blocks/building/walls/wall-autojoin.js:120 | building | model 1, shell 1 |
| `uiHooks.annAdd` | (встроена) | src/blocks/views/sheet-ui.js:1663 | views | model 1 |
| `uiHooks.arLayout` | arLayout (src/blocks/views/ar/ar.js:691) | src/blocks/views/ar/ar.js:707 | views | views 1 |
| `uiHooks.arMsg` | msg (src/blocks/views/ar/ar.js:352) | src/blocks/views/ar/ar.js:1785 | views | views 1 |
| `uiHooks.arNoteForm` | (встроена) | src/blocks/views/ar/ar-notes.js:132 | views | views 1 |
| `uiHooks.arNotesPanel` | (встроена) | src/blocks/views/ar/ar-notes.js:103 | views | views 2 |
| `uiHooks.arPanelChange` | (встроена) | src/blocks/views/ar/ar-notes.js:146 | views | views 1 |
| `uiHooks.arPanelClick` | (встроена) | src/blocks/views/ar/ar-notes.js:151 | views | views 1 |
| `uiHooks.arPins` | (встроена) | src/blocks/views/ar/ar-notes.js:182 | views | views 1 |
| `uiHooks.arRefreshPanel` | (встроена) | src/blocks/views/ar/ar.js:1776 | views | views 1 |
| `uiHooks.arSensorCheck` | (встроена) | src/blocks/views/ar/ar.js:1786 | views | shell 1 |
| `uiHooks.arShowPanel` | (встроена) | src/blocks/views/ar/ar.js:1781 | views | views 1 |
| `uiHooks.asmLevelJoin` | (встроена) | src/blocks/mep/mepm-levels.js:185 | mep | null 1 |
| `uiHooks.asmLevelPort` | (встроена) | src/blocks/mep/mepm-levels.js:62 | mep | assembly 1 |
| `uiHooks.axoLines` | axoLines (src/blocks/view2d/model-lines.js:357) | src/blocks/view2d/model-lines.js:397 | view2d | building 1 |
| `uiHooks.closeDropdowns` | closeDropdowns (src/ui/layout.js:125) | src/ui/layout.js:135 | shell | shell 1 |
| `uiHooks.dimStyle` | (встроена) | src/ui/text-styles-dialog.js:263 | shell | shell 2, views 1 |
| `uiHooks.docPrune` | picPruneDoc (src/blocks/views/pic-store.js:150) | src/blocks/views/pic-store.js:180 | views | io 1 |
| `uiHooks.edgeGrips` | edgeGrips (src/blocks/drafting/dynamic-input.js:139) | src/blocks/drafting/dynamic-input.js:172 | drafting | building 1 |
| `uiHooks.entAdded` | (встроена) | src/ui/workspaces.js:447 | shell | model 1 |
| `uiHooks.fileStatus` | (встроена) | src/ui/recovery-ui.js:120 | shell | model 1 |
| `uiHooks.fitInsets` | fitInsets (src/ui/layout.js:99) | src/ui/layout.js:117 | shell | view2d 1 |
| `uiHooks.floorCover` | (встроена) | src/blocks/finishes/floor-cover.js:1787 | finishes | building 1 |
| `uiHooks.flowEpoch` | (встроена) | src/blocks/routing/flow-path.js:181 | routing | view3d 1 |
| `uiHooks.flowFxBody` | flowFxBody (src/blocks/view3d/flow-fx.js:96) | src/blocks/view3d/flow-fx.js:1027 | view3d | view3d 1 |
| `uiHooks.flowFxDims` | flowFxDims (src/blocks/view3d/flow-fx.js:81) | src/blocks/view3d/flow-fx.js:1026 | view3d | view3d 1 |
| `uiHooks.flowFxScale` | (встроена) | src/blocks/view3d/flow-fx.js:497 | view3d | view3d 1 |
| `uiHooks.flowFxSync` | flowFxSync (src/blocks/view3d/flow-fx.js:669) | src/blocks/view3d/flow-fx.js:1028 | view3d | routing 1, view3d 1 |
| `uiHooks.flowInfoOf` | flowInfoOf (src/blocks/routing/flow-path.js:204) | src/blocks/routing/flow-path.js:221 | routing | view3d 1, views 1 |
| `uiHooks.flowPathOf` | flowPathOf (src/blocks/routing/flow-path.js:163) | src/blocks/routing/flow-path.js:180 | routing | view3d 1, views 1 |
| `uiHooks.frontTap` | (встроена) | src/blocks/view3d/open-anim-3d.js:277 | view3d | view3d 1 |
| `uiHooks.helpAfter` | hlpRefresh (src/ui/help-ui.js:416) | src/ui/help-ui.js:879 | shell | — |
| `uiHooks.helpBadge` | (встроена) | src/ui/help-ui.js:801 | shell | spec 1 |
| `uiHooks.helpBind` | (встроена) | src/ui/help-ui.js:771 | shell | shell 1 |
| `uiHooks.helpOpenEnt` | (встроена) | src/ui/help-ui.js:811 | shell | views 1 |
| `uiHooks.helpOpenRow` | (встроена) | src/ui/help-ui.js:813 | shell | spec 1 |
| `uiHooks.helpProps` | (встроена) | src/ui/help-ui.js:758 | shell | shell 1 |
| `uiHooks.issuesFresh` | issuesFresh (src/blocks/checks/validation.js:108) | src/blocks/checks/validation.js:113 | checks | view3d 1 |
| `uiHooks.issuesNow` | issuesNow (src/blocks/checks/validation.js:104) | src/blocks/checks/validation.js:112 | checks | view3d 1 |
| `uiHooks.lastWt` | lastWt (src/blocks/building/walls/wall-current.js:28) | src/blocks/building/walls/wall-current.js:64 | building | model 1 |
| `uiHooks.layerChip` | renderLayerChip (src/ui/layout.js:43) | src/ui/layout.js:63 | shell | shell 1 |
| `uiHooks.log` | log (src/blocks/uikit/messages.js:11) | src/ui/command-line.js:281 | shell | model 1, view2d 1, view3d 1 |
| `uiHooks.mepOn` | (встроена) | src/blocks/mep/mepm-mode.js:367 | mep | assembly 1 |
| `uiHooks.mkPline` | mkPline (src/blocks/drafting/polyline.js:166) | src/blocks/drafting/polyline.js:290 | drafting | building 2 |
| `uiHooks.onChanged` | (встроена) | src/blocks/electrical/dev-host.js:127 | electrical | model 1, shell 1 |
| `uiHooks.openArNotes` | openArNotes (src/blocks/views/ar/ar-notes.js:298) | src/blocks/views/ar/ar-notes.js:425 | views | shell 1 |
| `uiHooks.openDropdown` | (встроена) | src/ui/layout.js:190 | shell | shell 2 |
| `uiHooks.openFurnDraw` | openFurnDraw (src/blocks/furniture/furniture-drawings.js:1165) | src/blocks/furniture/furniture-drawings.js:1216 | furniture | building 2 |
| `uiHooks.openProfiles` | openProfiles (src/ui/profiles-dialog.js:203) | src/ui/profiles-dialog.js:600 | shell | building 1 |
| `uiHooks.phaseBind` | (встроена) | src/blocks/drafting/phases.js:166 | drafting | shell 1 |
| `uiHooks.phaseBtn` | v3PhaseBtn (src/blocks/drafting/phases.js:200) | src/blocks/drafting/phases.js:220 | drafting | drafting 1 |
| `uiHooks.phaseCol3` | (встроена) | src/blocks/drafting/phases.js:224 | drafting | views 1 |
| `uiHooks.phaseDraw` | (встроена) | src/blocks/drafting/phases.js:32 | drafting | view2d 1 |
| `uiHooks.phaseMat3` | (встроена) | src/blocks/drafting/phases.js:115 | drafting | view3d 1 |
| `uiHooks.phaseOpen` | (встроена) | src/blocks/drafting/stages.js:486 | drafting | shell 1 |
| `uiHooks.phaseProps` | (встроена) | src/blocks/drafting/phases.js:141 | drafting | shell 1 |
| `uiHooks.phaseStage` | phaseStage (src/blocks/drafting/stages.js:121) | src/blocks/drafting/stages.js:125 | drafting | views 1 |
| `uiHooks.phaseWalls` | (встроена) | src/blocks/drafting/phases.js:45 | drafting | view2d 1 |
| `uiHooks.picFromFile` | picFromFile (src/blocks/views/sheet-pic.js:128) | src/blocks/views/sheet-pic.js:201 | views | finishes 1 |
| `uiHooks.picGet` | picGet (src/blocks/views/pic-store.js:32) | src/blocks/views/pic-store.js:37 | views | view3d 1 |
| `uiHooks.planOverlay` | (встроена) | src/blocks/views/ar/ar-notes.js:244 | views | view2d 1 |
| `uiHooks.redraw` | (встроена) | src/app/boot.js:1168 | shell | mep 1, shell 1 |
| `uiHooks.saveStatus` | (встроена) | src/ui/recovery-ui.js:88 | shell | model 1 |
| `uiHooks.sbPreview` | sbPreview (src/blocks/views/sbox-view.js:168) | src/blocks/views/sbox-view.js:308 | views | views 1 |
| `uiHooks.sbReset` | (встроена) | src/blocks/views/sbox-view.js:310 | views | — |
| `uiHooks.sheetClip` | sheetClip (src/blocks/views/sheet-ui.js:928) | src/blocks/views/sheet-ui.js:946 | views | shell 1 |
| `uiHooks.sheetClipHas` | sheetClipHas (src/blocks/views/sheet-ui.js:757) | src/blocks/views/sheet-ui.js:764 | views | shell 1 |
| `uiHooks.sheetCtx` | (встроена) | src/blocks/views/sheet-ui.js:472 | views | shell 1 |
| `uiHooks.sheetCube` | (встроена) | src/blocks/views/sbox-view.js:361 | views | views 1 |
| `uiHooks.sheetDbl` | (встроена) | src/blocks/views/sheet-ui.js:687 | views | shell 1 |
| `uiHooks.sheetDel` | (встроена) | src/blocks/views/sheet-ui.js:727 | views | shell 1 |
| `uiHooks.sheetDown` | (встроена) | src/blocks/views/sheet-ui.js:530 | views | shell 1 |
| `uiHooks.sheetEsc` | (встроена) | src/blocks/views/sheet-ui.js:707 | views | shell 1 |
| `uiHooks.sheetMove` | (встроена) | src/blocks/views/sheet-ui.js:604 | views | shell 1 |
| `uiHooks.sheetSel` | (встроена) | src/blocks/views/sheet-ui.js:759 | views | shell 1 |
| `uiHooks.sheetUp` | (встроена) | src/blocks/views/sheet-ui.js:677 | views | shell 1 |
| `uiHooks.sheetZoom` | (встроена) | src/blocks/views/sheet-ui.js:451 | views | shell 1 |
| `uiHooks.specAlbum` | openSpecAlbum (src/blocks/views/album-ui.js:411) | src/blocks/views/album-ui.js:435 | views | spec 1 |
| `uiHooks.stageBind` | stageBind (src/blocks/drafting/stages.js:241) | src/blocks/drafting/stages.js:328 | drafting | shell 1 |
| `uiHooks.stageBtn` | stageBtn (src/blocks/drafting/stages.js:331) | src/blocks/drafting/stages.js:467 | drafting | shell 1 |
| `uiHooks.stageCapture` | stageCapture (src/blocks/drafting/stages.js:53) | src/blocks/drafting/stages.js:58 | drafting | views 1 |
| `uiHooks.stageHtml` | stageHtml (src/blocks/drafting/stages.js:207) | src/blocks/drafting/stages.js:327 | drafting | shell 1 |
| `uiHooks.tabConflict` | (встроена) | src/ui/recovery-ui.js:72 | shell | model 1 |
| `uiHooks.textStyles` | openTextStyles (src/ui/text-styles-dialog.js:180) | src/ui/text-styles-dialog.js:264 | shell | shell 1 |
| `uiHooks.tqHold` | (встроена) | src/blocks/mep/mepm-mode.js:365 | mep | view3d 1 |
| `uiHooks.tz` | (встроена) | src/blocks/furniture/tz-sheet.js:649 | furniture | building 2 |
| `uiHooks.v3Clip` | (встроена) | src/blocks/mep/mepm-mode.js:353 | mep | view3d 1 |
| `uiHooks.v3Dbl` | (встроена) | src/blocks/mep/mepm-mode.js:419 | mep | view3d 1 |
| `uiHooks.v3Hover` | (встроена) | src/blocks/mep/mepm-mode.js:404 | mep | view3d 1 |
| `uiHooks.v3Init` | (встроена) | src/blocks/views/viewcube3d.js:52 | views | view3d 1 |
| `uiHooks.v3Look` | (встроена) | src/blocks/mep/mepm-mode.js:336 | mep | view3d 1 |
| `uiHooks.v3Tap` | (встроена) | src/blocks/mep/mepm-mode.js:371 | mep | mep 1, view3d 1 |
| `uiHooks.validateSoon` | (встроена) | src/blocks/checks/validation.js:114 | checks | view3d 1 |
| `uiHooks.vaultLocked` | (встроена) | src/agent/panel.js:282 | agent | shell 1 |
| `uiHooks.viewToSheet` | (встроена) | src/blocks/views/sheet-ui.js:1155 | views | drafting 1, views 1 |
| `uiHooks.vpActive` | (встроена) | src/blocks/views/sheet-win.js:282 | views | shell 1 |
| `uiHooks.vpFit` | winFitHook (src/blocks/views/sheet-win.js:268) | src/blocks/views/sheet-win.js:281 | views | view2d 1 |
| `uiHooks.vpView` | winSync (src/blocks/views/sheet-win.js:172) | src/blocks/views/sheet-win.js:280 | views | view2d 1 |
| `uiHooks.vrOn` | (встроена) | src/blocks/views/ar/vr.js:83 | views | views 1 |
| `uiHooks.wsPanel` | (встроена) | src/blocks/views/sheet-ui.js:2672 | views | shell 1 |
| `uiHooks.wsSet` | (встроена) | src/blocks/views/sheet-ui.js:2748 | views | shell 1 |
| `uiHooks.zoneOps` | ZONE_OP (src/blocks/building/walls/zone-tools.js:21) | src/blocks/building/walls/zone-tools.js:110 | building | building 1, furniture 1 |
| `uiHooks.zoneOutlineAt` | zoneOutlineAt (src/blocks/building/walls/zone-tools.js:79) | src/blocks/building/walls/zone-tools.js:109 | building | building 1, furniture 1 |

## migrate.step

Миграции данных старых проектов при загрузке (`src/app/migrate.js`), порядок по `order`.

| order | Функция | Регистрация | Блок |
|---|---|---|---|
| 10 | (встроена) | src/blocks/building/walls/wall-types.js:826 | building |
| 11 | (встроена) | src/blocks/building/walls/wall-types.js:812 | building |
| 20 | (встроена) | src/blocks/finishes/moldings.js:997 | finishes |
| 30 | (встроена) | src/blocks/building/openings/doors.js:537 | building |
| 31 | (встроена) | src/blocks/building/openings/windows.js:356 | building |
| 35 | (встроена) | src/blocks/drafting/text-styles.js:14 | drafting |
| 40 | (встроена) | src/app/migrate.js:26 | model |
| 41 | (встроена) | src/blocks/electrical/wiring.js:795 | electrical |
| 50 | (встроена) | src/blocks/hvac/air-calc.js:1284 | hvac |
| 55 | (встроена) | src/blocks/plumbing/pipes.js:106 | plumbing |
| 56 | (встроена) | src/blocks/plumbing/manifold-ops.js:272 | plumbing |
| 56 | (встроена) | src/blocks/plumbing/sanitary-lib.js:416 | plumbing |
| 56 | (встроена) | src/blocks/plumbing/tece-modules.js:224 | plumbing |
| 57 | (встроена) | src/blocks/plumbing/asm-sewer.js:287 | plumbing |
| 60 | (встроена) | src/blocks/furniture/cabinets.js:1052 | furniture |
| 61 | (встроена) | src/blocks/building/openings/doors.js:540 | building |
| 62 | (встроена) | src/blocks/electrical/devices.js:424 | electrical |
| 63 | (встроена) | src/blocks/electrical/panel.js:1784 | electrical |
| 64 | (встроена) | src/blocks/hvac/air-units.js:1910 | hvac |
| 70 | (встроена) | src/app/migrate.js:31 | model |
| 89 | (встроена) | src/blocks/building/walls/walls.js:2243 | building |
| 90 | syncWalls (src/blocks/building/walls/walls.js:602) | src/blocks/building/walls/walls.js:2253 | building |
| 95 | (встроена) | src/app/migrate.js:52 | model |
| 96 | (встроена) | src/blocks/electrical/lights.js:84 | electrical |
| 97 | (встроена) | src/blocks/electrical/devices.js:428 | electrical |

## События bus

Шина событий ядра (`src/core/bus.js`): `bus.emit(имя, данные)` излучает, `bus.on(имя, fn)` слушает. Найдены обращения в коде всех модулей.

| Событие | Излучают | Слушают |
|---|---|---|
| `level:copy` | src/blocks/building/slabs/levels.js:155 | src/blocks/mep/mepm-sketch.js:197 |
| `level:del` | src/blocks/building/slabs/levels.js:193 | src/blocks/mep/mepm-sketch.js:210 |
| `libmodel` | src/blocks/catalog/model-lib.js:171 | src/blocks/building/slabs/levels.js:260; src/blocks/electrical/panel.js:1630; src/blocks/furniture/mini3d.js:549; src/blocks/plumbing/manifold-ed.js:1331 → mfeOnModel; src/blocks/plumbing/sanitary-lib.js:2189; src/blocks/routing/flow-path.js:191 |
| `mep:mode` | src/blocks/mep/mepm-mode.js:178; src/blocks/mep/mepm-mode.js:211 | src/blocks/mep/mepm-mode.js:562; src/blocks/mep/mepsim-ui.js:450 |
| `mep:open` | src/blocks/assembly/asm-type.js:814 | src/blocks/mep/mepm-mode.js:522 |
| `model:ents-changed` | src/core/history.js:441 | — |

## specSection

Разделы спецификации (`src/blocks/spec/spec.js`); одинаковый `id` заменяет раннюю секцию. Секции с `order` < 100 — базовые таблицы, затем строки типов (`XT.<тип>.spec`), потом остальные по порядку.

| order | id | Заголовок | Регистрация | Блок |
|---|---|---|---|---|
| 10 | `constructions` | Конструкции | src/blocks/building/spec-building.js:432 | building |
| 20 | `door-kit` | Комплектация дверей | src/blocks/building/spec-building.js:440 | building |
| 30 | `window-kit` | Комплектация окон | src/blocks/building/spec-building.js:445 | building |
| 40 | `wall-finish` | Отделка стен | src/blocks/finishes/spec-finishes.js:12 | finishes |
| 50 | `knauf` | Материалы Кнауф (по расходу на 1 м² из техлиста С11) | src/blocks/building/spec-building.js:450 | building |
| 60 | `masonry` | Кладка, бетон, штукатурка | src/blocks/building/spec-building.js:455 | building |
| 70 | `electrical` | Электрика | src/blocks/electrical/spec-electrical.js:71 | electrical |
| 80 | `hvac` | Вентиляция | src/blocks/hvac/spec-hvac.js:13 | hvac |
| 100 | `electrical-joints` | Электрика: соединения и перемычки | src/blocks/electrical/spec-electrical.js:83 | electrical |
| 101 | `electrical-psu` |  | src/blocks/electrical/spec-electrical.js:89 | electrical |
| 102 | `electrical-routes` |  | src/blocks/electrical/spec-electrical.js:90 | electrical |
| 110 | `bearing` | Несущие конструкции | src/blocks/building/spec-building.js:462 | building |
| 120 | `ceilings` | Потолки | src/blocks/building/spec-building.js:463 | building |
| 130 | `trims` | Переходные элементы | src/blocks/building/spec-building.js:464 | building |
| 140 | `gkl-layout` | ГКЛ: раскрой и каркас (шт) | src/blocks/building/spec-building.js:465 | building |
| 150 | `reinforcement` | Усиления | src/blocks/building/spec-building.js:466 | building |
| 160 | `entry-doors` | Входные двери | src/blocks/building/spec-building.js:467 | building |
| 170 | `electrical-fittings` | Электроустановочные изделия (модульно) | src/blocks/electrical/spec-electrical.js:101 | electrical |
| 172 | `network` | Сеть и Wi-Fi | src/blocks/network/spec-network.js:8 | network |
| 180 | `panel` | Щит (по составу из вкладки «Щит») | src/blocks/electrical/spec-electrical.js:102 | electrical |
| 190 | `water` | Водоснабжение | src/blocks/plumbing/spec-plumbing.js:16 | plumbing |
| 200 | `sewer` | Канализация | src/blocks/plumbing/spec-plumbing.js:17 | plumbing |
| 205 | `sewerbuy` |  | src/blocks/plumbing/spec-plumbing.js:18 | plumbing |
| 210 | `heating` | Отопление | src/blocks/plumbing/spec-plumbing.js:28 | plumbing |
| 220 | `collector` | Коллектор водоснабжения | src/blocks/plumbing/spec-plumbing.js:29 | plumbing |
| 9000 | `colors` | Цвета и покрытия (RAL Classic / NCS) | src/ui/spec-colors.js:10 | shell |
| 10000 | `catalog` | Мебель и оборудование из каталога | src/ui/spec-catalog.js:11 | shell |
| — | `?` |  | src/blocks/plumbing/spec-plumbing.js:45 | plumbing |

## checkRule

Правила проверок проекта (`src/blocks/checks/validation.js`, файлы `checks-*.js` блоков); `stage` — подготовительный шаг до правил.

| order | id | stage | Регистрация | Блок |
|---|---|---|---|---|
| 10 | `finish-zones` |  | src/blocks/finishes/checks-finishes.js:20 | finishes |
| 20 | `wall-niches` |  | src/blocks/building/checks-building.js:53 | building |
| 30 | `dev-box` |  | src/blocks/electrical/checks-electrical.js:39 | electrical |
| 30.5 | `dev-frame` |  | src/blocks/electrical/checks-electrical.js:82 | electrical |
| 32 | `dev-socket-bath` |  | src/blocks/plumbing/checks-plumbing.js:40 | plumbing |
| 34 | `dev-beam` |  | src/blocks/electrical/checks-electrical.js:91 | electrical |
| 36 | `wire-bearing-wall` |  | src/blocks/electrical/checks-electrical.js:104 | electrical |
| 38 | `door-window` |  | src/blocks/building/checks-building.js:90 | building |
| 39 | `openings-overlap` |  | src/blocks/building/checks-building.js:115 | building |
| 40 | `fix-manifold` |  | src/blocks/plumbing/checks-plumbing.js:67 | plumbing |
| 42 | `pipe` |  | src/blocks/plumbing/checks-plumbing.js:117 | plumbing |
| 42.5 | `pipe-wall` |  | src/blocks/plumbing/checks-plumbing.js:212 | plumbing |
| 43 | `pipe-z` |  | src/blocks/plumbing/checks-plumbing.js:247 | plumbing |
| 44 | `fix-migrated` |  | src/blocks/plumbing/checks-plumbing.js:409 | plumbing |
| 44 | `fix-screed` |  | src/blocks/plumbing/checks-plumbing.js:254 | plumbing |
| 45 | `fix-drain-tece` |  | src/blocks/plumbing/checks-plumbing.js:483 | plumbing |
| 46 | `fix-riserk` |  | src/blocks/plumbing/checks-plumbing.js:462 | plumbing |
| 46 | `fix-socket` |  | src/blocks/electrical/checks-electrical.js:131 | electrical |
| 47 | `fix-vtrap` |  | src/blocks/plumbing/checks-plumbing.js:433 | plumbing |
| 47 | `furn-socket` |  | src/blocks/electrical/checks-electrical.js:146 | electrical |
| 47 | `sewer-fail` |  | src/blocks/plumbing/checks-plumbing.js:274 | plumbing |
| 48 | `fix-ports` |  | src/blocks/plumbing/checks-plumbing.js:296 | plumbing |
| 48.5 | `wout-plate` |  | src/blocks/plumbing/checks-plumbing.js:359 | plumbing |
| 49 | `fix-wm-access` |  | src/blocks/plumbing/checks-plumbing.js:373 | plumbing |
| 50 | `wall` |  | src/blocks/building/checks-building.js:156 | building |
| 52 | `load` |  | src/blocks/building/checks-building.js:263 | building |
| 54 | `reinf` |  | src/blocks/building/checks-building.js:280 | building |
| 56 | `gbody` |  | src/blocks/building/checks-building.js:294 | building |
| 57 | `wall-on-wall` |  | src/blocks/building/checks-building.js:139 | building |
| 60 | `wire-branch` |  | src/blocks/electrical/checks-electrical.js:170 | electrical |
| 62 | `switches` |  | src/blocks/electrical/checks-electrical.js:184 | electrical |
| 64 | `dev-host` |  | src/blocks/electrical/checks-electrical.js:185 | electrical |
| 66 | `wire-routes` | да | src/blocks/electrical/checks-electrical.js:186 | electrical |
| 68 | `level-risers` |  | src/blocks/electrical/checks-electrical.js:187 | electrical |
| 70 | `screeds` |  | src/blocks/plumbing/checks-plumbing.js:479 | plumbing |
| 72 | `pipe-crossings` |  | src/blocks/plumbing/checks-plumbing.js:480 | plumbing |
| 73 | `leak-sensors` |  | src/blocks/plumbing/leak-sensors.js:537 | plumbing |
| 74 | `power-supplies` |  | src/blocks/electrical/checks-electrical.js:188 | electrical |
| 75 | `led-connected` |  | src/blocks/electrical/checks-electrical.js:189 | electrical |
| 76 | `struct-clash` |  | src/blocks/building/checks-building.js:311 | building |
| 77 | `sound-socket` |  | src/blocks/building/sound-checks.js:19 | building |
| 78 | `ceil-hangers` |  | src/blocks/building/checks-building.js:312 | building |
| 78 | `hvac-clash` | да | src/blocks/hvac/checks-hvac.js:18 | hvac |
| 78.5 | `hvac-frame` |  | src/blocks/hvac/checks-hvac.js:20 | hvac |
| 79 | `assembly` |  | src/blocks/assembly/asm-type.js:534 | assembly |
| 79 | `sound-ceil` |  | src/blocks/building/sound-checks.js:38 | building |
| 80 | `hatches` |  | src/blocks/building/checks-building.js:321 | building |
| 81 | `sound-pipe-wall` |  | src/blocks/plumbing/checks-plumbing.js:511 | plumbing |
| 82 | `slab-passages` |  | src/blocks/building/checks-building.js:322 | building |
| 83 | `level-links` |  | src/blocks/building/slabs/level-links.js:389 | building |
| 84 | `ceiling-lights` |  | src/blocks/electrical/checks-electrical.js:191 | electrical |
| 85 | `pendant-height` |  | src/blocks/electrical/checks-electrical.js:190 | electrical |
| 86 | `air-exchange` |  | src/blocks/hvac/checks-hvac.js:30 | hvac |
| 88 | `mirror` |  | src/blocks/finishes/checks-finishes.js:74 | finishes |
| 89 | `curtain-niche` |  | src/blocks/finishes/checks-finishes.js:84 | finishes |
| 89 | `trim-recessed` |  | src/blocks/finishes/checks-finishes.js:133 | finishes |
| 89 | `tv` |  | src/blocks/furniture/checks-furniture.js:11 | furniture |
| 90 | `kitchen` |  | src/blocks/furniture/checks-furniture.js:19 | furniture |
| 90 | `trim-fergipps` |  | src/blocks/finishes/checks-finishes.js:177 | finishes |
| 91 | `opening` |  | src/blocks/building/checks-building.js:325 | building |
| 92 | `lcalc` |  | src/blocks/electrical/checks-electrical.js:192 | electrical |
| 93 | `glass` |  | src/blocks/building/checks-building.js:333 | building |
| 94 | `air-conditioners` |  | src/blocks/hvac/checks-hvac.js:36 | hvac |
| 96 | `hvu-ducts` |  | src/blocks/hvac/checks-hvac.js:43 | hvac |
| 98 | `stairs` |  | src/blocks/building/checks-building.js:342 | building |
| 110 | `net-coverage` | да | src/blocks/network/checks-network.js:33 | network |
| 111 | `net-devices` |  | src/blocks/network/checks-network.js:70 | network |
| 112 | `net-cameras` |  | src/blocks/network/checks-network.js:181 | network |

## Хуки записи XT

Ключи записей `XT.<тип>` (всего типов с записью: 68). «Типов» — сколько записей реализует ключ; «Контракт» — описан ли ключ в `@typedef ElementType` (`src/core/xt.js`). Список реализующих типов — в `types.md`.

| Хук | Типов | Контракт | Назначение |
|---|---|---|---|
| `draw` | 66 | да | draw on the plan (ctx, w2s, view.k); o = {sel, hover} |
| `keys` | 66 | да | snap key points (k: 'end' \| 'mid' \| 'ins' \| 'cen' \| 'quad' \| …; area — capture radius of a 'cen' around the point, mm) |
| `map` | 66 | да | copy geometry of e into n mapped by f (move/rotate/mirror/scale), dA = rotation |
| `panel` | 66 | да | HTML of the properties panel (use xGroups / xRows from ui/forms.js) |
| `prims` | 66 | да | plan primitives ({t:'s',a,b} segments, arcs) for picking, snapping, trim |
| `sample` | 66 | да | points that represent the element (zoom extents, box selection) |
| `grips` | 64 | да | editable grips: [{p, apply: set((n, p) => …)}] |
| `k3` | 64 | да | cache key: the 3D model is rebuilt only when JSON(k3) changes; null = no 3D |
| `group` | 61 | да | one-line description for the project browser |
| `spec` | 59 | да | specification rows: put(section, key, {name, u}, row => {row.q += …}) |
| `layer` | 58 | да | default layer of new elements of this type |
| `dist` | 52 | да | distance from point p to the element (negative = inside), null = not hit |
| `build3` | 50 | да | 3D model (usually MB → meshGroup) |
| `onSet` | 36 | да | called after a form field changed (derived values, normalisation); `old` — the value of the field before the change |
| `fields` | 35 | да | simple fields for the generic properties table |
| `action` | 27 | да | buttons with data-xa="action" in the panel |
| `labelBox` | 17 | да | the screen box(es) of the caption the element draws on the plan (px; the same text, font and point as the draw, via view2d captionBox); nul… |
| `net` | 15 | да | engineering network for the network view ('el', 'water', …) |
| `specThumb` | 15 | да | miniature of a specification row (ui/spec-thumbs.js): true — the object itself (build3 alone), false — nothing, { lib: id } — a model of th… |
| `inside` | 13 | да | point-in-element test for window/crossing selection |
| `zLim` | 12 | да | the range of the typed value of the height field `key` (v59.164): the form and `fieldSet` hold the value inside it with a note in the log,… |
| `anno` | 11 | да | annotation (not part of the model) |
| `cut` | 10 | да | plan outline ({x,y}) the element cuts out of the finish of the level: 'floor' — the layout of the floor covering, 'ceil' — ceilings (a rail… |
| `mirror` | 10 | да | called after map when the element is mirrored (f = reflection, th = mirror angle): fixes what a plain map cannot (a wall swaps its ends) |
| `k3own` | 9 | да | k3 returns the whole key (the key is JSON(k3)); otherwise the key is JSON([e, k3(e)]) |
| `frameBodies` | 7 | да | the bodies of an engineering route the studs of the framed walls are fitted to (blocks/building/walls/frame-bodies.js; unlike `bodies` they… |
| `ifc` | 7 | да | IFC export: [class, predefined type, property set] |
| `parts3` | 7 | да | exploded / "parts" model for the object dialog and views |
| `bind` | 6 | да | binds the controls of the panel after it was rendered (buttons, selects of its own) |
| `get` | 6 | да | value of a simple field (see `fields`) when it differs from e[k] (a default); undefined = read e[k] |
| `hosted` | 6 | да | lives on a host element (e.host): moved/copied/deleted with it |
| `name` | 6 | да | name of the element in the «Выбрано» line of the properties panel (default: TN[type]) |
| `set` | 6 | да | a simple field with its own rule (fieldSet asks the type first): true = handled here, the generic code does not write it |
| `floorFin` | 5 | да | the element has the property «Чистовой пол под элементом» (`e.finUnder`, true / false; `def` is the value of an element that has none): the… |
| `ifcSolids` | 5 | да | IFC export: the element as solids instead of the triangles of its mesh — { k:'disk', pts:[[x,y,z]], r, col } (a disk swept along a polyline… |
| `panelAfter` | 5 | да | HTML under the properties table (button rows): after «Параметры объекта…», before the issues |
| `floorFinFoot` | 4 | да | with `floorFin`: the `cut(e,'floor')` (or CUTK) of the element is its footprint, and the generic code turns it from a cutter of the whole f… |
| `ledSegs` | 4 | да | where a LED strip can be laid along the element: segments [[x,y,z],[x,y,z]] by the mode ('top', 'shelves', …); read by blocks/electrical/le… |
| `routeBodies` | 4 | да | the bodies a route assembled from a sketch («Собрать» of the MEP mode, plumbing/asm-sewer-route.js pkrEnv) goes round, for a type that has… |
| `snapOnly` | 4 | да | the snaps of this element are only its keys: no «Ближайшая» / «Нормаль» / «Пересечение» by its prims and no snaps to the edges of its 3D (l… |
| `wallPass` | 4 | да | the holes the element makes itself in the walls it passes (a duct, a pipe): for every pass the wall entity, the point [x, y, z] of the axis… |
| `checks` | 3 | да | the checks of the element that its own panel and the check rules read: [['bad'\|'warn'\|'info', text]] |
| `cutFrame` | 3 | да | the cut of this element has its own frame (a curtain niche: edge track, hangers, a board of `depth` mm); kind 'prof' — the edges are held b… |
| `followPorts` | 3 | да | after the element changed: moves the connected ends found by `portsOf` to the new places (a duct end to its spigot, a tap to the same run a… |
| `hostFlip` | 3 | да | the host wall `w` was flipped (flipWall of building/walls/walls.js: its ends swapped, the length `L` along the old axis): the element stays… |
| `matchExtra` | 3 | да | properties the panel shows by its own controls: [{k, l, g, put(dst)}] — put writes the property of e into dst |
| `ovl` | 3 | да | the calculation overlay this element is (id of core/overlays.js): in the state «нет» it is not drawn, not picked, gives no snaps (it is sti… |
| `portsOf` | 3 | да | the connections that stand on the element before it changes: [{ d: connected entity, i: point index, … }] (duct ends at the spigots of a un… |
| `slabHole` | 3 | да | the hole the element makes itself in the slabs it crosses (a riser, a vent shaft): contours in the plan and the height range from the floor… |
| `struct` | 3 | да | load-bearing structure |
| `accessPoints` | 2 | да | points a revision hatch must reach |
| `arcEdges` | 2 | да | the outline `e.pts` of the element keeps arc segments as bulges in `e.b` (one per point, as in a polyline): the vertex editing (drafting/ve… |
| `ceilHoles` | 2 | да | the round holes the elements of the type cut in a ceiling (the recessed spots drawn by a model: the sheet and the film are really cut in th… |
| `cutSpan` | 2 | да | the height range { z0, z1 } (mm) and the plan points of a body that the 3D cutaway cuts like a column: the part above the cut height is cli… |
| `elecLoad` | 2 | да | a 230 V consumer that the element carries and that needs a socket next to it (furniture with SERVO-DRIVE: the power supply, 72 W); the elec… |
| `furn` | 2 | да | the drawing model of a piece of furniture (units, title, hardware, kit, plan); read by furnModel in blocks/furniture/furniture-drawings.js |
| `k3tail` | 2 | да | string appended to the cache key (what the model depends on besides k3: cables ending in a box, hops of a wire); '' = nothing |
| `like` | 2 | да | are two elements of this type «alike» for the tool «Копирование свойств» (default: the same `kind`; dim — always, pipe — the same family of… |
| `matchStyle` | 2 | да | all properties of the type are one group «Стиль текста / размера» for «Копирование свойств» |
| `needsAccess` | 2 | да | why the element needs a revision hatch (blocks/building/structure/revision-hatches.js) |
| `surf` | 2 | да | surfaces that things can be placed over (tables, counters): plan polygon and height of the top above the floor, mm (the height checks of pe… |
| `basic` | 1 | да | keys of `fields` that the phone panel shows at once (the rest — under «Дополнительно»; a field may also carry `adv: true\|false`); default:… |
| `bodies` | 1 | да | the bodies of the element for the intersection checks (R14), in the level: capsules { a, b, r } (the axis [x, y, z] of a pipe or of an arm… |
| `calc` | 1 | да | the calculation of the element (glass: the report with the issues, the result is the same as glassCalcOf(e)); no generic caller — glass-vie… |
| `dialogPanel` | 1 | да | HTML of the form in the object dialog when it differs from `panel` (default: panel) |
| `dimPts` | 1 | да | the measured points of a dimension on the plan: an element on one of them is placed by it (blocks/building/walls/frame-slide.js tells about… |
| `dir` | 1 | да | unit vector of the viewing direction of a section (the normal of its line, flipped by e.flip); read by views, sheet-render, network-view, d… |
| `family` | 1 | да | the kinds a fixture may be switched to (its family); read by the command of the fixture (commands/element-commands.js mkFix) |
| `geo` | 1 | да | geometry of an angular dimension (radius, the angles of its ends, the sweep, the value in degrees, the point of the caption); read by block… |
| `groupLoad` | 1 | да | the power the element takes from its group of the panel (`e.group`), W at 230 V: groupStats adds it to the group like a device (a LED strip… |
| `hasCabinet` | 1 | да | the fixture has its own service cabinet, so a concealed one needs no hatch (a manifold node) |
| `hwPlan` | 1 | да | the hardware models of a door leaf and their mortises (shaped cuts of MB.cuts in the leaf and the frame): `buildDoor3` asks it before it sw… |
| `label` | 1 | да | caption text of the element (hvu: the kind, the size, the machine); read through the exported hvLabel by blocks/hvac/air-calc.js and blocks… |
| `lazyDefaults` | 1 | да | the panel fills in its defaults later (by the panel, not when the project is opened): app/migrate.js (settleDefaults) does not call `panel`… |
| `lvLoad` | 1 | да | the low-voltage load the element carries (LED line: watts, volts, the supply it is fed from); read by blocks/electrical/power-supplies.js f… |
| `mapOff` | 1 | да | after mapEnt (move/copy/rotate/mirror): why the copy `n` cannot stand ('' = it can; an opening without a wall or on a taken place); `except… |
| `mapOffGroup` | 1 | да | the same for the whole group of pairs [original, copy] judged by the final places together; returns the messages aligned with the pairs |
| `matchSkip` | 1 | да | keys of the panel that «Копирование свойств» never copies for this type (links, a text that belongs to the object) |
| `mepTab` | 1 | да | tab of the engineering dialog opened by the button #bMEPopen (default: 'vt' when net === 'vt', else 'el') |
| `poly` | 1 | да | plan polygon of the body of a beam (with the fire protection); read by structure.js, hvac/air-units.js, electrical/routing.js and checks-el… |
| `pt` | 1 | да | the point of the element on its host (a load on a wall); null when the host is gone; read by reinforcement.js and building/checks-building.… |
| `segs` | 1 | да | the line segments of the element on its host (a reinforcement: a bar or a plate); [] when the host is gone; read by reinforcement.js and bu… |
| `srcAdd` | 1 | да | adds an LED strip that lies in the groove of the profile `o` and follows it (the button «Лента в профиль» of finishes/trims.js); returns th… |
| `srcLines` | 1 | да | the LED strips made from the element `o` (their `src`); read by finishes/fergipps.js (a diffuser glows when there is a strip in the profile) |
| `topKind` | 1 | да | the switch of «Потолок» in 3D that hides the element ('beam' — «Ригели»; the other kinds are decided by view3d/cutaway.js) |
| `wireJoin` | 1 | да | a wire ended at the body of the element joins the element itself: the nearest place of it to the point `p` within `tol` mm (a LED strip: it… |
| `wirePort` | 1 | да | the point where a wire of the electrics joins the element (a LED strip: the feed point): a wire with `from` / `to` = the id of the element… |
| `zMax` | 1 | да | the highest axis height the element may be given (the underside of the slab over it minus its own half-height): the fields «Отметка …» are… |
| `ceilEdge` | 0 | да | the library profile that holds the edge a→b of a plasterboard sheet: `back` — how far over the sheet its body goes from the edge, mm, `slot… |
| `faceCut` | 0 | да | the part of the face of the wall `w` (side ±1) where the element takes the place of the finish — the finish of the zones ends at it (finish… |
| `findProf` | 0 | да | library sections by a part of the name: the text typed in the command ПРОФИЛЬ (commands/element-commands.js) |
| `slot` | 0 | да | the free place on the wall `host`: the centre along the wall nearest to the wished one t for an opening of the size o (null — it fits nowhe… |
| `wallNiches` | 0 | да | the niches the element cuts into the build-up of the wall `w` (wall frame: x along the axis from w.a, z from the wall bottom, depth from th… |
