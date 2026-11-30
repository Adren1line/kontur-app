# Аудит: инвентаризация src/**/*.js (этап 0)

Сгенерировано скриптом `tools/audit-inventory.js`. Файлов: 273, строк: 135313. Каталог `src/styles` исключён.

Лимиты ТЗ: 1500 строк на файл, 8000 строк на блок. Файлов больше лимита: 16. Блоков больше лимита: 9.

## 1. Сводка по предлагаемым блокам

| Блок | Файлов | Строк | 5 самых больших файлов |
|---|---:|---:|---|
| kernel | 3 | 389 | src/core/history.js (304)<br>src/core/env.js (45)<br>src/app/migrate.js (40) |
| shell | 29 | 11251 | src/ui/solid-editor.js (1938)<br>src/ui/wall-types-dialog.js (752)<br>src/ui/properties.js (697)<br>src/app/boot.js (645)<br>src/ui/menubar.js (621) |
| geometry | 4 | 1180 | src/core/mesh.js (486)<br>src/core/csg.js (336)<br>src/core/geom.js (282)<br>src/core/loft.js (76) |
| model | 5 | 863 | src/core/document.js (288)<br>src/core/entity-geometry.js (240)<br>src/core/solids.js (156)<br>src/core/xt.js (110)<br>src/core/bus.js (69) |
| commands | 4 | 3260 | src/blocks/commands/commands.js (1741)<br>src/blocks/commands/element-commands.js (1461)<br>src/blocks/commands/tools.js (34)<br>src/blocks/commands/index.js (24) |
| view2d | 6 | 3130 | src/blocks/view2d/render.js (2160)<br>src/blocks/view2d/snapping.js (349)<br>src/blocks/view2d/model-lines.js (324)<br>src/blocks/view2d/picking.js (172)<br>src/blocks/view2d/viewport.js (79) |
| view3d | 7 | 2656 | src/blocks/view3d/build.js (1126)<br>src/blocks/view3d/scene.js (595)<br>src/blocks/view3d/placing.js (366)<br>src/blocks/view3d/cutaway.js (318)<br>src/blocks/view3d/network-view.js (155) |
| spec | 2 | 160 | src/blocks/spec/spec.js (158)<br>src/blocks/spec/index.js (2) |
| checks | 2 | 156 | src/blocks/checks/validation.js (154)<br>src/blocks/checks/index.js (2) |
| io | 20 | 9412 | src/blocks/io/dwg-read.js (1037)<br>src/blocks/io/ifc.js (1028)<br>src/blocks/io/cad-export.js (958)<br>src/blocks/io/dwg-write.js (885)<br>src/blocks/io/cad-record.js (661) |
| catalog | 5 | 1347 | src/blocks/catalog/assets.js (678)<br>src/blocks/catalog/vault.js (274)<br>src/blocks/catalog/skins.js (234)<br>src/blocks/catalog/converter-host.js (128)<br>src/blocks/catalog/index.js (33) |
| drafting | 17 | 5745 | src/drafting/modify.js (1165)<br>src/drafting/draw-commands.js (604)<br>src/drafting/entities.js (599)<br>src/drafting/modify-commands.js (533)<br>src/drafting/stages.js (423) |
| building | 47 | 22980 | src/elements/stairs.js (1935)<br>src/elements/door-drawings.js (1865)<br>src/elements/walls.js (1420)<br>src/elements/floors.js (1121)<br>src/elements/reinforcement.js (969) |
| finishes | 12 | 8918 | src/elements/floor-cover.js (1782)<br>src/interior/molding-editor.js (1126)<br>src/elements/finishing.js (1030)<br>src/interior/moldings.js (920)<br>src/elements/trims.js (796) |
| furniture | 15 | 11953 | src/interior/kitchen.js (2260)<br>src/interior/casework.js (2179)<br>src/interior/kitchen-island.js (1755)<br>src/interior/furniture-drawings.js (1589)<br>src/interior/casework-ui.js (997) |
| electrical | 25 | 11024 | src/mep/electrical/routing.js (1652)<br>src/mep/electrical/panel.js (979)<br>src/mep/electrical/tracks.js (948)<br>src/mep/electrical/lights.js (897)<br>src/mep/electrical/junction-boxes.js (662) |
| plumbing | 21 | 16302 | src/mep/plumbing/manifold.js (3245)<br>src/mep/plumbing/manifold-3d.js (1923)<br>src/mep/plumbing/sanitary-lib.js (1786)<br>src/mep/plumbing/mixers.js (1409)<br>src/mep/plumbing/fixtures.js (1146) |
| heating | 1 | 1371 | src/mep/heating/heating.js (1371) |
| hvac | 16 | 8964 | src/mep/hvac/air-units.js (2266)<br>src/mep/hvac/air-conditioners.js (1098)<br>src/mep/hvac/air-calc.js (965)<br>src/mep/hvac/air-room.js (936)<br>src/mep/hvac/vent-shafts.js (707) |
| routing | 4 | 991 | src/blocks/routing/floor-outlets.js (578)<br>src/blocks/routing/engineering-data.js (295)<br>src/blocks/routing/asset-ports.js (73)<br>src/blocks/routing/index.js (45) |
| views | 15 | 9179 | src/sheets/sheet-ui.js (1883)<br>src/sheets/soft3d.js (1353)<br>src/ar/ar.js (1324)<br>src/views/views.js (936)<br>src/sheets/sheet-render.js (869) |
| agent | 5 | 1424 | src/agent/ops.js (482)<br>src/agent/flow.js (349)<br>src/agent/panel.js (272)<br>src/agent/model.js (208)<br>src/agent/summary.js (113) |
| samples | 4 | 2508 | src/samples/villa.js (1123)<br>src/samples/studio.js (841)<br>src/samples/house.js (485)<br>src/samples/sample.js (59) |
| uikit | 4 | 150 | src/blocks/uikit/forms.js (100)<br>src/blocks/uikit/index.js (20)<br>src/blocks/uikit/messages.js (19)<br>src/blocks/uikit/dom.js (11) |

## 2. Файлы больше 1500 строк и блоки больше 8000 строк

| Файл | Строк | Блок |
|---|---:|---|
| src/mep/plumbing/manifold.js | 3245 | plumbing |
| src/mep/hvac/air-units.js | 2266 | hvac |
| src/interior/kitchen.js | 2260 | furniture |
| src/interior/casework.js | 2179 | furniture |
| src/blocks/view2d/render.js | 2160 | view2d |
| src/ui/solid-editor.js | 1938 | shell |
| src/elements/stairs.js | 1935 | building |
| src/mep/plumbing/manifold-3d.js | 1923 | plumbing |
| src/sheets/sheet-ui.js | 1883 | views |
| src/elements/door-drawings.js | 1865 | building |
| src/mep/plumbing/sanitary-lib.js | 1786 | plumbing |
| src/elements/floor-cover.js | 1782 | finishes |
| src/interior/kitchen-island.js | 1755 | furniture |
| src/blocks/commands/commands.js | 1741 | commands |
| src/mep/electrical/routing.js | 1652 | electrical |
| src/interior/furniture-drawings.js | 1589 | furniture |

| Блок | Строк | Превышение |
|---|---:|---:|
| shell | 11251 | +3251 |
| io | 9412 | +1412 |
| building | 22980 | +14980 |
| finishes | 8918 | +918 |
| furniture | 11953 | +3953 |
| electrical | 11024 | +3024 |
| plumbing | 16302 | +8302 |
| hvac | 8964 | +964 |
| views | 9179 | +1179 |

## 3. Полная таблица файлов

Сортировка: по блоку, затем по пути.

| path | строк | export | import | блок | примечание | описание |
|---|---:|---:|---:|---|---|---|
| src/app/migrate.js | 40 | 2 | 2 | kernel |  | Upgrades older project data (fields added in later versions) when a project is loaded. The model owns only the |
| src/core/env.js | 45 | 11 | 0 | kernel |  | Environment: DOM handles of the main canvas and command input, colour constants, math constants. |
| src/core/history.js | 304 | 17 | 5 | kernel |  | Persistence and undo: snapshot/restore, autosave to localStorage, undo/redo stacks, changed(), addEnt(), |
| src/app/boot.js | 645 | 0 | 93 | shell | boot.js относится к shell; нет export | Start-up: wires all UI modules to the page (init* functions in load order), restores the autosaved project, |
| src/ui/browser-panel.js | 78 | 3 | 8 | shell |  | Project browser panel. |
| src/ui/catalog.js | 268 | 5 | 10 | shell |  | Catalogue dialog: items, thumbnails, prices, insertion. |
| src/ui/command-line.js | 215 | 10 | 8 | shell |  | Command line: log, prompt, input parsing, history. |
| src/ui/context-menu.js | 227 | 9 | 15 | shell |  | Context menu and clipboard (copy/paste/duplicate/select similar). |
| src/ui/forms.js | 118 | 2 | 6 | shell |  | Generic property forms bound to paths in an element; notes and attached data. |
| src/ui/keyboard.js | 210 | 3 | 16 | shell |  | Keyboard shortcuts and mode toggles. |
| src/ui/layer-switch.js | 221 | 3 | 7 | shell |  | Quick layer switcher over the plan and the 3D view: layers grouped by discipline, each group on / dimmed / off, |
| src/ui/layers-panel.js | 114 | 4 | 8 | shell |  | Layers panel. |
| src/ui/menubar.js | 621 | 6 | 29 | shell |  | Menu bar and small dialogs. |
| src/ui/mep-dialog.js | 311 | 4 | 12 | shell |  | Engineering dialog (groups, panel, collector). |
| src/ui/object-dialog.js | 498 | 7 | 18 | shell |  | Object settings dialog: form + 3D / exploded preview. |
| src/ui/palette.js | 319 | 4 | 3 | shell |  | The base palette of the project: 120 RAL Classic colours with the nearest NCS and 8 metal finishes (128 in all). |
| src/ui/pointer.js | 497 | 2 | 15 | shell |  | Pointer input on the plan: pan, zoom, pinch, selection, grips. |
| src/ui/profiles-dialog.js | 525 | 2 | 8 | shell |  | Profiles dialog. |
| src/ui/properties.js | 697 | 5 | 34 | shell |  | Properties panel of the selection. |
| src/ui/responsive.js | 358 | 4 | 9 | shell |  | Phones, tablets and laptops with a touchpad. |
| src/ui/short-labels.js | 282 | 2 | 0 | shell |  | Short labels for the interface. Buttons, tabs and section toggles show a short word; the full wording moves to |
| src/ui/side-panel.js | 441 | 7 | 33 | shell |  | Side panel: tools of the workspace, help, issues. |
| src/ui/skins-panel.js | 399 | 3 | 12 | shell |  | «Свои модели изделий»: the list of factory parts whose graphics can be replaced by a catalogue model (slots of |
| src/ui/solid-editor.js | 1938 | 5 | 10 | shell |  | Editor of solid bodies («Тело»), modelled on SketchUp: |
| src/ui/spec-catalog.js | 38 | 0 | 3 | shell | нет export | Specification section «Мебель и оборудование из каталога»: the catalog instances (type inst) with article and price; |
| src/ui/spec-colors.js | 61 | 0 | 2 | shell | нет export | Specification section «Цвета и покрытия (RAL Classic / NCS)»: the colours of the elements (RAL Classic and NCS for paint |
| src/ui/theme.js | 185 | 9 | 4 | shell |  | UI settings and themes. |
| src/ui/tool-groups.js | 227 | 5 | 8 | shell |  | Split-button tool groups and repeat of the last tool. |
| src/ui/toolbar.js | 347 | 9 | 17 | shell |  | Toolbar: icons, buttons, snap popup. |
| src/ui/vault-ui.js | 191 | 3 | 5 | shell |  | The windows of the vault (core/vault.js): the password question at start, the password of an encrypted file, |
| src/ui/wall-types-dialog.js | 752 | 3 | 13 | shell |  | Wall types dialog. |
| src/ui/workspaces.js | 468 | 11 | 9 | shell |  | Workspaces (which tools are shown), tooltips, help texts, flyouts. |
| src/core/csg.js | 336 | 7 | 0 | geometry |  | Constructive solid geometry on polygon meshes with BSP trees (union, subtract, intersect). |
| src/core/geom.js | 282 | 29 | 1 | geometry |  | 2D vector math and geometric predicates (points, segments, arcs, polygons). |
| src/core/loft.js | 76 | 9 | 4 | geometry |  | Mesh helpers on top of MB: superellipse rings, lofts, strips, caps, swept pipes. |
| src/core/mesh.js | 486 | 7 | 2 | geometry |  | MB — the mesh builder used by every 3D model (boxes, cylinders, sweeps, triangles, smooth groups, tags) and |
| src/core/bus.js | 69 | 1 | 0 | model | уточнить | bus — the event bus of the kernel: blocks announce what happened (emit) and other blocks react (on) without importing |
| src/core/document.js | 288 | 28 | 1 | model |  | The document model S (entities, layers, settings), categories, view state, snap modes and document-wide flags. |
| src/core/entity-geometry.js | 240 | 17 | 6 | model | уточнить | Geometry protocol of entities: primitives for picking/snapping/trim, key points, distances, sampling, mapping |
| src/core/solids.js | 156 | 5 | 2 | model | уточнить | Generic solids: prisms from polygons, slabs, rounded treads. |
| src/core/xt.js | 110 | 5 | 0 | model |  | XT — registry of element types (each type provides prims, draw, build3, panel, spec …), Russian type names (TN), |
| src/blocks/commands/commands.js | 1741 | 19 | 47 | commands | строка пути в шапке: «commands/commands.js» | Command engine: the command table CMDS of the core tools, command start/finish, point input, core commands |
| src/blocks/commands/element-commands.js | 1461 | 8 | 30 | commands | строка пути в шапке: «commands/element-commands.js» | Commands that create BIM elements: ceilings, columns, beams, GKL bodies, reinforcement, loads, pipes, |
| src/blocks/commands/index.js | 24 | 3 | 0 | commands | нет шапки |  |
| src/blocks/commands/tools.js | 34 | 1 | 3 | commands | строка пути в шапке: «commands/tools.js» | Tool catalog API: defineTools() registers command, icon, tooltip, help and flyout of a tool in one place. |
| src/blocks/view2d/index.js | 46 | 5 | 0 | view2d | нет шапки |  |
| src/blocks/view2d/model-lines.js | 324 | 5 | 4 | view2d | строка пути в шапке: «view2d/model-lines.js» | Models drawn on the plan as a drawing, not as an outline: the visible edges of the 3D geometry seen from above |
| src/blocks/view2d/picking.js | 172 | 8 | 12 | view2d | строка пути в шапке: «view2d/picking.js» | Picking and selection on the plan, grips, box selection. |
| src/blocks/view2d/render.js | 2160 | 28 | 35 | view2d | строка пути в шапке: «view2d/render.js» | 2D renderer of the plan: entities, pens (lineweights), grid, cursor. |
| src/blocks/view2d/snapping.js | 349 | 10 | 9 | view2d | строка пути в шапке: «view2d/snapping.js» | Object snaps and tracking. |
| src/blocks/view2d/viewport.js | 79 | 8 | 5 | view2d | строка пути в шапке: «view2d/viewport.js» | Plan viewport: world ↔ screen, zoom, resize. |
| src/blocks/view3d/build.js | 1126 | 22 | 38 | view3d | строка пути в шапке: «view3d/build.js» | Builds three.js objects for entities and keeps the 3D scene in sync with the model. |
| src/blocks/view3d/cutaway.js | 318 | 11 | 12 | view3d | строка пути в шапке: «view3d/cutaway.js» | 3D cutaway (walls between camera and view centre drop to a low stub). |
| src/blocks/view3d/index.js | 41 | 6 | 0 | view3d | нет шапки |  |
| src/blocks/view3d/network-view.js | 155 | 8 | 14 | view3d | строка пути в шапке: «view3d/network-view.js» | Network view: highlight engineering networks, x-ray other elements, clipping. |
| src/blocks/view3d/placing.js | 366 | 5 | 13 | view3d | строка пути в шапке: «view3d/placing.js» | Drawing and placing in 3D: points from surfaces or the work plane. |
| src/blocks/view3d/quality.js | 55 | 3 | 6 | view3d | строка пути в шапке: «view3d/quality.js» | 3D surface quality: automatic by camera distance or fixed. |
| src/blocks/view3d/scene.js | 595 | 16 | 13 | view3d | строка пути в шапке: «view3d/scene.js» | three.js scene, materials, mesh groups, 3D view state. |
| src/blocks/spec/index.js | 2 | 1 | 0 | spec | нет шапки |  |
| src/blocks/spec/spec.js | 158 | 3 | 8 | spec | строка пути в шапке: «docs/spec.js» | Specification (bill of quantities) of the whole project, across levels; the Specification tab. |
| src/blocks/checks/index.js | 2 | 1 | 0 | checks | нет шапки |  |
| src/blocks/checks/validation.js | 154 | 6 | 8 | checks | строка пути в шапке: «docs/validation.js» | Model checks ("fool-proofing"): the framework that collects the issues for the Checks tab and the plan marks. |
| src/blocks/io/cad-doc.js | 371 | 15 | 0 | io | строка пути в шапке: «io/cad-doc.js» | Neutral CAD document — the exchange model between Контур and DXF/DWG. |
| src/blocks/io/cad-export.js | 958 | 7 | 22 | io | строка пути в шапке: «io/cad-export.js» | Export to DWG (AutoCAD 2000) and DXF: the plan of a level or of all levels, the sheets, |
| src/blocks/io/cad-graph.js | 91 | 2 | 0 | io | строка пути в шапке: «io/cad-graph.js» | Object graph of a drawing database built from a neutral CAD document (io/cad-doc.js): |
| src/blocks/io/cad-import.js | 639 | 5 | 10 | io | строка пути в шапке: «io/cad-import.js» | Import of DWG and DXF drawings onto the plan. |
| src/blocks/io/cad-record.js | 661 | 1 | 2 | io | строка пути в шапке: «io/cad-record.js» | A stand-in for CanvasRenderingContext2D that records vector geometry into a CAD document. |
| src/blocks/io/dwg-bits.js | 425 | 6 | 0 | io | строка пути в шапке: «io/dwg-bits.js» | Bit-level primitives of the DWG format (R13–R2000): bit stream writer and reader, |
| src/blocks/io/dwg-read.js | 1037 | 6 | 2 | io | строка пути в шапке: «io/dwg-read.js» | Reader of DWG files AutoCAD R2000 (AC1015) — the format Контур writes. Decodes the file header, |
| src/blocks/io/dwg-write.js | 885 | 1 | 4 | io | строка пути в шапке: «io/dwg-write.js» | DWG writer, AutoCAD 2000 (AC1015) — the oldest version every current CAD opens and saves. |
| src/blocks/io/dxf-read.js | 432 | 4 | 1 | io | строка пути в шапке: «io/dxf-read.js» | DXF reader (R12…2018, ASCII): layers, blocks and the model-space entities in a neutral list |
| src/blocks/io/dxf-write.js | 485 | 1 | 2 | io | строка пути в шапке: «io/dxf-write.js» | DXF writer, AutoCAD 2000 (AC1015) with the full set of tables, dictionaries and layouts, |
| src/blocks/io/dxf.js | 220 | 1 | 2 | io | строка пути в шапке: «io/dxf.js» | DXF import (profiles and drawings). |
| src/blocks/io/files.js | 77 | 6 | 6 | io | строка пути в шапке: «io/files.js» | Export/import of the project and catalogue as JSON. |
| src/blocks/io/ifc-native.js | 271 | 1 | 8 | io | нет строки пути в шапке | IFC elements → the project: storeys become levels, straight walls become Kontur walls (with a wall type of their |
| src/blocks/io/ifc-write.js | 620 | 2 | 13 | io | нет строки пути в шапке | IFC4 export: the model with its spatial structure (project → site → building → storeys from the levels), elements |
| src/blocks/io/ifc.js | 1028 | 1 | 4 | io | строка пути в шапке: «io/ifc.js» | IFC (STEP) parser for importing models. |
| src/blocks/io/import.js | 292 | 4 | 15 | io | строка пути в шапке: «io/import.js» | Import dialog and file reading (IFC, glTF/GLB, OBJ). |
| src/blocks/io/index.js | 10 | 9 | 0 | io | нет шапки |  |
| src/blocks/io/kontur-format.js | 301 | 6 | 10 | io | строка пути в шапке: «io/kontur-format.js» | Native .kontur file: chunked binary container with optional deflate. |
| src/blocks/io/library.js | 176 | 4 | 7 | io | строка пути в шапке: «io/library.js» | The library as a whole: one file with every element of the catalogue (with models, anchors and parameters) — |
| src/blocks/io/svg-cad.js | 433 | 4 | 1 | io | строка пути в шапке: «io/svg-cad.js» | SVG drawings (furniture sheets, drilling maps, cutting maps — all drawn in sheet millimetres) |
| src/blocks/catalog/assets.js | 678 | 7 | 2 | catalog | строка пути в шапке: «core/assets.js» | Asset store (IndexedDB) for imported 3D models and thumbnails, built-in procedural catalogue items. |
| src/blocks/catalog/converter-host.js | 128 | 2 | 4 | catalog | строка пути в шапке: «io/converter-host.js» | «Контур Конвертор» inside Kontur. The converter page is built into the program (base64 in #kcvSrc) and opens |
| src/blocks/catalog/index.js | 33 | 4 | 0 | catalog | нет шапки |  |
| src/blocks/catalog/skins.js | 234 | 10 | 1 | catalog | строка пути в шапке: «core/skins.js» | User models in place of the built-in graphics of factory items ("свои модели изделий"). A module declares a slot — |
| src/blocks/catalog/vault.js | 274 | 16 | 1 | catalog | строка пути в шапке: «core/vault.js» | Encryption of what the program keeps and saves. |
| src/drafting/annot-xt.js | 138 | 0 | 7 | drafting | нет export | XT.dim, XT.text — the linear dimension and the text in the registry of element types: plan primitives, picking |
| src/drafting/annotations.js | 287 | 1 | 12 | drafting |  | Annotations: callouts (notes), section marks, node marks. |
| src/drafting/arcs.js | 188 | 2 | 9 | drafting |  | Arc command variants (3 points, start-centre-end, tangent…). |
| src/drafting/dim-commands.js | 266 | 0 | 10 | drafting | нет export | Dimension commands: aligned, angular, radius, diameter, chain, baseline. |
| src/drafting/draw-commands.js | 604 | 2 | 13 | drafting |  | Drafting draw commands: polygon, ellipse, spline, construction lines, points, hatch, revision cloud, |
| src/drafting/dynamic-input.js | 175 | 6 | 6 | drafting |  | Dynamic input (length/angle next to the cursor) and edge grips of polylines/rectangles/slabs. |
| src/drafting/entities.js | 599 | 7 | 9 | drafting |  | Drafting entity types: ellipse, spline, xline/ray, point, hatch, aligned/radial dimensions. |
| src/drafting/inquiry-commands.js | 143 | 0 | 7 | drafting | нет export | Inquiry commands: distance, area, point coordinates. |
| src/drafting/modify-commands.js | 533 | 0 | 14 | drafting | нет export | Modify commands: mirror, scale, stretch, lengthen, match properties. |
| src/drafting/modify.js | 1165 | 5 | 11 | drafting |  | Modify toolkit: offset, arrays, trim/extend, fillet/chamfer, break/explode/join. |
| src/drafting/path-objects.js | 157 | 7 | 3 | drafting |  | The drafting tools on objects drawn through points (wires, pipes, ducts, profiles, railings, tracks, AC lines, |
| src/drafting/phases.js | 233 | 2 | 7 | drafting |  | Фазы элементов и упрощённое отображение. У любого элемента модели — фаза: существующее (по умолчанию), |
| src/drafting/polyline.js | 281 | 15 | 9 | drafting |  | Polylines with arc segments (bulges): geometry, sub-paths, the PLINE command. |
| src/drafting/prims-xt.js | 218 | 0 | 7 | drafting | нет export | XT.line, XT.pline, XT.circle, XT.arc — the plain drafting primitives in the registry of element types: plan |
| src/drafting/stages.js | 423 | 0 | 12 | drafting | нет export | Стадии черчения (раздел «Черчение»). Стадия — отдельное представление плана со своей видимостью и своими |
| src/drafting/text.js | 234 | 8 | 8 | drafting |  | Text: fonts, annotative height, multi-line layout, in-place editor, the TEXT command. |
| src/drafting/vertex-edit.js | 101 | 7 | 4 | drafting |  | Editing the vertices of anything drawn through points (polylines, splines, pipes, wires, ducts, tracks, slabs, |
| src/elements/build-catalog.js | 346 | 10 | 2 | building |  | Catalogue for custom wall and lining types («Конструктор»): sheet boards, frame profiles, insulation, and the |
| src/elements/ceilings.js | 609 | 3 | 17 | building |  | Ceilings: slab finish, Knauf frame ceilings (profile layout), stretch ceilings. |
| src/elements/checks-building.js | 205 | 0 | 15 | building | нет export | Checks of the building block (docs/validation.js runs them): niches deeper than the wall, wall height and brackets, sheet joints, |
| src/elements/checks-finishes.js | 60 | 0 | 7 | building | нет export | Checks of the finishes block (docs/validation.js runs them): tile layouts with narrow cuts, flush panels (chase, depth) in the wall |
| src/elements/curtain-walls.js | 879 | 8 | 9 | building |  | Aluminium glazing (витражи): stick curtain walls (стоечно-ригельные: стойки, ригели, прижимная планка, |
| src/elements/door-drawings.js | 1865 | 7 | 6 | building |  | Drawing set (A3) of a door, like the one of case furniture: general view with the plan section, the leaf with its |
| src/elements/door-hw.js | 693 | 12 | 4 | building |  | Shaped parts of an interior door in 3D: the leaf by its style (flat, panelled, ribbed, grooved, glazed with beads and |
| src/elements/doors.js | 402 | 18 | 6 | building |  | Door configurator model (leaves, frames, hardware), entry doors. |
| src/elements/floors.js | 1121 | 12 | 21 | building |  | Floor build-up zones (slab → screed → levelling → covering), slopes, room contour detection. |
| src/elements/gkl-bodies.js | 411 | 1 | 16 | building |  | Modelled GKL bodies: boxes, suspended fireplaces, niches. |
| src/elements/gkl-sheets.js | 126 | 8 | 0 | building |  | GKL sheet layout and stock packing for partitions and ceilings. |
| src/elements/glass-3d.js | 581 | 2 | 6 | building |  | The 3D model of glass constructions (shower screens, glass partitions): glass with a polished edge, hinges |
| src/elements/glass-hw.js | 676 | 18 | 0 | building |  | Glass for bathrooms (shower screens and doors) and interior glass partitions: the catalogue (glass, systems, |
| src/elements/glass-view.js | 164 | 1 | 4 | building |  | «Чертёж стекла» — the order drawing of a glass construction: the plan of the run, every panel with its size, |
| src/elements/glass.js | 489 | 2 | 12 | building |  | Glass constructions as one element type `glass`: shower screens and doors (use 'shower') and interior glass |
| src/elements/levels.js | 513 | 17 | 13 | building |  | Levels (floors of a building): current level, other levels in 3D, underlay on the plan, levels dialog. |
| src/elements/opening-panels.js | 553 | 3 | 10 | building |  | Properties panels of doors and windows (XT.door / XT.window panel and bind). |
| src/elements/opening-xt.js | 173 | 0 | 11 | building | нет export | XT.door and XT.window — the element types «door» and «window» in the registry of element types. They are hosted |
| src/elements/openings.js | 682 | 7 | 15 | building |  | Door openings without a door (проёмы): rectangular, arches (semicircular, segmental, elliptic, pointed), sloped or |
| src/elements/plan-cutters.js | 324 | 7 | 4 | building |  | Что прорезает пол и потолок: внутрипольные конвекторы, напольные лючки и розетки, колонны, вентшахты, |
| src/elements/profiles.js | 168 | 5 | 4 | building |  | Profiles (sections) for door/window frames, extensions and casings. |
| src/elements/railings.js | 287 | 3 | 14 | building |  | Railings as standalone elements (galleries, openings) and slab holes. |
| src/elements/reinforcement.js | 969 | 6 | 13 | building |  | Reinforcement inside walls (steel tubes, OSB/plywood) and point loads with a simple verdict. |
| src/elements/revision-hatches.js | 882 | 8 | 22 | building |  | Revision (access) hatches: frames, reach of hatches, which elements need access, hatch views and |
| src/elements/roof.js | 377 | 0 | 12 | building | нет export | Roof — a visual element (no layers, no structure): over an outline (by points or the outline of the level's |
| src/elements/second-light.js | 230 | 4 | 7 | building |  | «Второй свет» (a double-height room). Walls of a lower level can rise through the slab of the level above; the |
| src/elements/slab-openings.js | 331 | 3 | 15 | building |  | Openings in slabs (penetrations) and checks of pipes passing through slabs. |
| src/elements/slab-xt.js | 102 | 0 | 12 | building | нет export | XT.slab — the element type «slab» (floor slab, ceiling slab) in the registry of element types: plan primitives, |
| src/elements/solid-body.js | 810 | 12 | 11 | building |  | Universal solid bodies («Тело»): boxes, podiums, niches, fireplaces, columns casings, furniture-like built-ins. |
| src/elements/spec-building.js | 415 | 1 | 14 | building |  | Specification sections of the building block: the walls (types, GKL / Knauf layout, masonry, finishes, rounded corners), |
| src/elements/spec-finishes.js | 43 | 0 | 4 | building | нет export | Specification section of the finishes block: the table «Отделка стен» — the surface finishes of the wall faces (paint, |
| src/elements/stairs.js | 1935 | 9 | 15 | building |  | Stairs: geometry, solids, treads/finishes, railings on stairs, plan, checks, walls under stairs. |
| src/elements/steel-profiles.js | 269 | 7 | 1 | building |  | Catalogue of rolled and welded steel sections for columns and beams, timber and masonry presets, |
| src/elements/struct-clash.js | 142 | 2 | 6 | building |  | Collisions of load-bearing structure (columns, beams) with openings (doors, windows, shaped openings), |
| src/elements/structure.js | 682 | 3 | 12 | building |  | Load-bearing structure: columns and beams. |
| src/elements/wall-arc.js | 175 | 9 | 1 | building |  | Curved walls: a wall with `arc` — the sagitta (mm) of its axis, positive to the left of a→b (the side of the |
| src/elements/wall-autojoin.js | 139 | 2 | 5 | building |  | Walls join (L mitre / butt, T, X) only where their axis ends meet exactly. Drawn in one go the chain shares its |
| src/elements/wall-corners.js | 346 | 10 | 2 | building |  | Rounded wall corners. At an L-join of two walls the outer (convex) corner is rounded by clipping both wall |
| src/elements/wall-current.js | 65 | 2 | 7 | building |  | The wall type new walls are drawn with: it follows the last type chosen anywhere — in the wall command, in its |
| src/elements/wall-niches.js | 533 | 0 | 15 | building | нет export | Niches in walls and partitions («Ниша», НИША): a recess pushed into a wall side — like push/pull of the converter: |
| src/elements/wall-tie.js | 89 | 1 | 3 | building |  | How a wall meets the slabs. Walls are drawn from the finished floor (z = 0 of the level); the floor build-up |
| src/elements/wall-types.js | 426 | 19 | 5 | building |  | Wall types: Knauf systems and layered walls, materials, finishes. |
| src/elements/wall-xt.js | 351 | 0 | 14 | building | нет export | XT.wall — the element type «wall» in the registry of element types: plan primitives, picking, snap points, |
| src/elements/walls.js | 1420 | 25 | 20 | building |  | Walls: joins (L/T/X), location line, wall pieces and outlines, GKL frame, openings and niches. |
| src/elements/window-parts.js | 376 | 8 | 2 | building |  | Shaped parts of a PVC window, in the local frame of the window model (s — along the wall, d — across it, + into |
| src/elements/windows.js | 251 | 14 | 4 | building |  | Window configurator model. |
| src/elements/zone-tools.js | 295 | 0 | 9 | building | нет export | Работа с границами полов и потолков: |
| src/elements/ceiling-edges.js | 294 | 9 | 5 | finishes |  | What lies along the edges of a ceiling, and what follows from it: |
| src/elements/finish-path.js | 262 | 11 | 5 | finishes |  | The face a wall finish lies on, as a developed strip: s runs along the face (mm), d is the depth outward from the |
| src/elements/finishing.js | 1030 | 18 | 15 | finishes |  | Wall finishing: whole sides or zones, panels, areas and edges for the specification, the finishing tool. |
| src/elements/floor-cover.js | 1782 | 11 | 11 | finishes |  | Floor coverings of a floor zone (floorz.cover): materials with their standard formats, layout generator |
| src/elements/layout-cut.js | 280 | 1 | 0 | finishes |  | Cutting of tiles (wall tiles, floor tiles and porcelain, planks) for a layout: which tile each cut piece comes |
| src/elements/layout-view.js | 677 | 1 | 9 | finishes |  | «Раскладка детально» — the layout of a tiled wall zone or a floor covering on one page, the way a master reads |
| src/elements/tiles.js | 427 | 8 | 8 | finishes |  | Tile/porcelain layout generator: formats, joints, patterns, cuts, grout and glue. |
| src/elements/trims.js | 796 | 5 | 14 | finishes |  | Transition elements: plinths, shadow gaps, cornices. |
| src/interior/curtains.js | 794 | 1 | 12 | finishes |  | Curtain rails: hidden in a ceiling niche (plasterboard) or in a stretch ceiling, ceiling plastic or aluminium |
| src/interior/mirrors.js | 530 | 2 | 15 | finishes |  | Mirror generator: shapes, frames, lighting, heating, mounting. |
| src/interior/molding-editor.js | 1126 | 3 | 7 | finishes |  | The molding layout editor: an elevation of the wall face with its openings, where frames and lines are drawn, |
| src/interior/moldings.js | 920 | 12 | 17 | finishes |  | Wall moldings: a profile is swept along a geometry drawn on the face of a wall. The geometry is a layout — |
| src/interior/cabinets.js | 682 | 8 | 16 | furniture |  | Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D. |
| src/interior/casework-ui.js | 997 | 4 | 12 | furniture |  | Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, |
| src/interior/casework.js | 2179 | 23 | 16 | furniture |  | Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, |
| src/interior/checks-furniture.js | 26 | 0 | 3 | furniture | нет export | Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen. Orders of the rules: 89, 90 |
| src/interior/drilling.js | 367 | 6 | 1 | furniture |  | Drilling (присадка) of case furniture from the geometry of its parts. Every part carries its box in the unit |
| src/interior/furniture-drawings.js | 1589 | 14 | 13 | furniture |  | Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly |
| src/interior/kitchen-3d.js | 92 | 3 | 4 | furniture |  | 3D view of the kitchen constructor (the shared mini 3D viewer with kitchen picking and selection). |
| src/interior/kitchen-fronts.js | 253 | 7 | 1 | furniture |  | Shaped kitchen fronts and handles: front styles (flat with rounded edges, shaker, slim shaker, ribbed), handles |
| src/interior/kitchen-island.js | 1755 | 0 | 14 | furniture | нет export | Kitchen islands and bar counters (type 'kisland'): |
| src/interior/kitchen.js | 2260 | 19 | 19 | furniture |  | Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog. |
| src/interior/mini3d.js | 340 | 1 | 4 | furniture |  | Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking, |
| src/interior/parts-editor.js | 385 | 7 | 2 | furniture |  | Own parts of furniture: a module of a kitchen or island, or a section of a wardrobe, can be built (or rebuilt) |
| src/interior/room-fill.js | 286 | 0 | 11 | furniture | нет export | Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок, |
| src/interior/sheet-furniture.js | 375 | 5 | 8 | furniture |  | Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood, |
| src/interior/tv.js | 367 | 1 | 15 | furniture |  | TV sets with stands and wall brackets. |
| src/mep/electrical/auto-wiring.js | 174 | 3 | 8 | electrical |  | Wire to a light as soon as it is assigned to a switch key, merged into the existing line of that key. |
| src/mep/electrical/cable-hops.js | 421 | 4 | 10 | electrical |  | Cables crossing other cables or pipes hop over/under them (3D route, specification). |
| src/mep/electrical/cables.js | 132 | 5 | 7 | electrical |  | Cables, corrugated conduits, colours by purpose. |
| src/mep/electrical/ceiling-lights.js | 271 | 6 | 13 | electrical |  | Lights in ceilings: cut-outs, profile collisions, stretch-ceiling platforms and reinforcement. |
| src/mep/electrical/checks-electrical.js | 151 | 0 | 15 | electrical | нет export | Checks of the electrical block (docs/validation.js runs them): flush boxes in columns and load-bearing / RC / plasterboard walls, |
| src/mep/electrical/dev-host.js | 125 | 2 | 5 | electrical |  | Wall-mounted devices (sockets, switches, panels, data outlets…) stay on the face of their wall. |
| src/mep/electrical/dev-xt.js | 188 | 0 | 17 | electrical | нет export | XT.dev — the element type «dev» (a device: socket, switch, light, panel, junction box, … and the ventilation |
| src/mep/electrical/device-series.js | 141 | 11 | 2 | electrical |  | Wiring-device series (Schneider AtlasDesign / ArtGallery / flush): palettes, frame materials, block defaults |
| src/mep/electrical/devices-3d.js | 394 | 3 | 7 | electrical |  | 3D models of socket/switch blocks: frames with a window per post, mechanisms (Schuko, RJ45, TV, keys). |
| src/mep/electrical/devices.js | 296 | 12 | 11 | electrical |  | Modular wiring devices: mechanisms, back boxes, the block panel, keys of switches. |
| src/mep/electrical/din-modules.js | 490 | 6 | 1 | electrical |  | Modular devices of an apartment panel on a DIN rail (35 mm), by the shape of real ones: |
| src/mep/electrical/junction-boxes.js | 662 | 14 | 12 | electrical |  | Junction boxes of the wiring: the size from the number of cables coming in, what is joined to what inside, the load. |
| src/mep/electrical/led-lines.js | 344 | 0 | 12 | electrical | нет export | Lighting of shelves and niches («Подсветка», ПОДСВЕТКА) — one tool: a click on a niche (or on anything that |
| src/mep/electrical/lights.js | 897 | 6 | 8 | electrical |  | Light fittings: kinds, parameters, 3D models, light settings panel. |
| src/mep/electrical/panel-wiring.js | 251 | 4 | 4 | electrical |  | Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D: |
| src/mep/electrical/panel.js | 979 | 7 | 12 | electrical |  | Electrical panel: enclosure, DIN modules layout, drawing and 3D. |
| src/mep/electrical/photometry.js | 644 | 6 | 21 | electrical |  | Lighting calculation. Light fittings get photometric data from IES files (IESNA LM-63, type C) or a default |
| src/mep/electrical/power-supplies.js | 549 | 6 | 12 | electrical |  | Electrical outlets (электровыводы) on 230 / 24 / 48 V and the low-voltage power supply system: consumers on |
| src/mep/electrical/routing.js | 1652 | 10 | 25 | electrical |  | Engineering routes of wires: routing grid, A*, lanes, chases, drops, issues and specification. |
| src/mep/electrical/spec-electrical.js | 102 | 0 | 7 | electrical | нет export | Specification sections of the electrical block: the «Электрика» table (devices, junction / mounting boxes, cables) and the |
| src/mep/electrical/tracks.js | 948 | 7 | 14 | electrical |  | Track lighting: track geometry, stock cutting, connectors, drivers, track modules. |
| src/mep/electrical/wire-colors.js | 212 | 8 | 4 | electrical |  | Wire colours by purpose, shaded by the load the wire carries: |
| src/mep/electrical/wire-parts.js | 330 | 9 | 2 | electrical |  | Shaped parts of the hidden wiring in 3D: |
| src/mep/electrical/wire-xt.js | 160 | 0 | 15 | electrical | нет export | XT.wire — the element type «wire» (a cable route between devices, the panel and the light fittings) in the registry |
| src/mep/electrical/wiring.js | 511 | 17 | 12 | electrical |  | Wiring logic: wire kinds, switch keys, automatic wiring to the panel, joints (Wago vs. in-fixture). |
| src/mep/plumbing/appliances.js | 582 | 0 | 4 | plumbing | нет export | Household appliances on the water: washing machine (front, narrow, top-loading, a washer-dryer column), |
| src/mep/plumbing/baths.js | 1090 | 0 | 12 | plumbing | нет export | Baths: built-in (screen/podium) and freestanding. |
| src/mep/plumbing/checks-plumbing.js | 213 | 0 | 15 | plumbing | нет export | Checks of the plumbing block (docs/validation.js runs them): a socket close to a bath or shower, manifold units, pipes (slope, fittings, |
| src/mep/plumbing/collector-legacy.js | 68 | 2 | 3 | plumbing |  | Simple water collector (older collector tab, still used by the specification). |
| src/mep/plumbing/crossings.js | 293 | 7 | 11 | plumbing |  | Pipe × pipe crossings: crossover fittings or bends, 3D humps, plan symbols, checks. |
| src/mep/plumbing/drains.js | 442 | 6 | 12 | plumbing |  | Floor drains (Viega, MCH, point drains) and pipes in the screed. |
| src/mep/plumbing/fixtures.js | 1146 | 4 | 18 | plumbing |  | Plumbing fixtures registry FIXK and the fixture element type. |
| src/mep/plumbing/manifold-3d.js | 1923 | 8 | 12 | plumbing |  | 3D editor of the manifold node (own WebGL view, snaps, typed values). |
| src/mep/plumbing/manifold.js | 3245 | 38 | 21 | plumbing |  | Manifold node constructor (water / heating / underfloor): components, layout, ports, checks. |
| src/mep/plumbing/mixers.js | 1409 | 8 | 8 | plumbing |  | GROHE mixers, shower systems and hygienic showers. |
| src/mep/plumbing/pipe-bundles.js | 306 | 5 | 4 | plumbing |  | Pipes running side by side on one level are fastened by modular (stackable) clips: each pipe sits in its own |
| src/mep/plumbing/pipe-network.js | 267 | 10 | 6 | plumbing |  | Pipe network: hydraulics (DIN 1988-300), clamps, sewer checks, tees. |
| src/mep/plumbing/pipes.js | 1100 | 16 | 20 | plumbing |  | Pipes: systems, materials, catalogue fittings, the pipe element type. |
| src/mep/plumbing/plumb-parts.js | 500 | 11 | 3 | plumbing |  | Shaped plumbing parts shared by the fixtures: corrugated hose, angle valve with a braided hose, bottle trap, |
| src/mep/plumbing/risers.js | 426 | 1 | 5 | plumbing |  | Risers with inlet nodes (tees, angle taps) and sewer risers. |
| src/mep/plumbing/sanitary-lib.js | 1786 | 14 | 17 | plumbing |  | Sanitary model library: GROHE/TECE installations, WC pans, catalogue editor. |
| src/mep/plumbing/sewer-gen.js | 637 | 3 | 13 | plumbing |  | Sewer generator: lays the drain pipes from the fixtures of the level to the sewer riser. |
| src/mep/plumbing/spec-plumbing.js | 32 | 0 | 4 | plumbing | нет export | Specification sections of the plumbing block: the simple water collector (only when no manifold unit is modelled — that |
| src/mep/plumbing/tece-modules.js | 163 | 1 | 6 | plumbing |  | TECEprofil installation modules for wall-hung washbasins / vanity units and for wall mixers. A module is a |
| src/mep/plumbing/viega-traps.js | 198 | 1 | 3 | plumbing |  | Viega traps for washing machines and dishwashers. |
| src/mep/plumbing/water-gen.js | 476 | 1 | 10 | plumbing |  | Water supply generator: radial lines from the outlets of a water manifold to the cold / hot water connections of the |
| src/mep/heating/heating.js | 1371 | 9 | 20 | heating |  | Heating: radiators and convectors (steel panel, sectional aluminium / bimetal / cast iron, tubular, vertical |
| src/mep/hvac/ac-lines.js | 695 | 6 | 14 | hvac |  | Separate air-conditioner lines (type 'acl'): |
| src/mep/hvac/air-calc.js | 965 | 23 | 12 | hvac |  | Design calculations for ventilation and air conditioning (simplified engineering models): |
| src/mep/hvac/air-conditioners.js | 1098 | 10 | 17 | hvac |  | Air conditioners: split, ducted, cassette; routes, grilles, checks. |
| src/mep/hvac/air-panel.js | 331 | 3 | 8 | hvac |  | Window «Расчёт климата»: air exchange by rooms, cooling loads and air conditioners, duct networks (flows, sections, |
| src/mep/hvac/air-room.js | 936 | 2 | 20 | hvac |  | Air of a room (type 'acalc', a calculation zone over a room, like the lighting calculation): |
| src/mep/hvac/air-units.js | 2266 | 28 | 15 | hvac |  | Ventilation equipment and its connection (type 'hvu'): |
| src/mep/hvac/checks-hvac.js | 65 | 0 | 8 | hvac | нет export | Checks of the hvac block (docs/validation.js runs them): clashes of the ducts with the structure, air exchange and the climate design |
| src/mep/hvac/dist-box.js | 289 | 11 | 2 | hvac |  | Distribution box (распределительный короб): a rectangular sheet-metal box with one inlet and any number of |
| src/mep/hvac/duct-fittings.js | 299 | 9 | 3 | hvac |  | Real duct fittings: every material has its catalogue of elbows, and a turn of a duct is made only of them (like |
| src/mep/hvac/duct-penetrations.js | 160 | 4 | 5 | hvac |  | Where a duct passes a wall. Block and monolithic walls (concrete, aerated / gas blocks, brick, gypsum blocks, |
| src/mep/hvac/duct-xt.js | 248 | 0 | 13 | hvac | нет export | XT.duct — the element type «duct» (air duct, rigid, flexible or flat PVC) in the registry of element types: plan |
| src/mep/hvac/hvac-clash.js | 491 | 3 | 14 | hvac |  | Collisions of air ducts (with insulation) with other ducts, pipes, AC lines and units, ventilation units, |
| src/mep/hvac/pvc-ducts.js | 142 | 4 | 4 | hvac |  | Flat PVC duct system (plastic rectangular channels): channels of up to 2 m joined by connectors, horizontal and |
| src/mep/hvac/spec-hvac.js | 30 | 0 | 3 | hvac | нет export | Specification section of the hvac block: the «Вентиляция» table. The ducts and fittings come from hvacQty() (clash and |
| src/mep/hvac/vent-shafts.js | 707 | 1 | 13 | hvac |  | Ventilation shafts: precast blocks, brick and modular shafts, ducts in boxes. |
| src/mep/hvac/vent-terminals.js | 242 | 1 | 4 | hvac |  | Shaped ventilation devices: round ceiling diffuser (stepped cones), ceiling and wall grilles with angled louvres, |
| src/blocks/routing/asset-ports.js | 73 | 2 | 5 | routing | строка пути в шапке: «mep/asset-ports.js» | Connection anchors of catalogue elements made in the converter (modelling: water, drain, heating, gas, power, |
| src/blocks/routing/engineering-data.js | 295 | 41 | 6 | routing | строка пути в шапке: «mep/engineering-data.js» | Engineering reference data: cables, breakers, laying methods, device kinds, groups, ventilation systems and |
| src/blocks/routing/floor-outlets.js | 578 | 0 | 14 | routing | строка пути в шапке: «mep/floor-outlets.js»; нет export | Floor outlets: |
| src/blocks/routing/index.js | 45 | 2 | 0 | routing | нет шапки |  |
| src/ar/ar-notes.js | 347 | 0 | 9 | views | нет export | Заметки с объекта. Делаются в режиме AR касанием пола или объекта: дата и время, место на плане (и высота), |
| src/ar/ar.js | 1324 | 1 | 13 | views |  | Дополненная реальность в браузере телефона, без приложений и сервера. |
| src/sheets/sbox-view.js | 351 | 0 | 9 | views | нет export | «3D-вид с секущим кубом» — обычный (не инженерный) 3D-вид как в Revit: модель внутри секущего куба, |
| src/sheets/schemes.js | 137 | 1 | 4 | views |  | Generated schemes for sheets: the single-line diagram of the apartment panel (input, main switch, meter, surge |
| src/sheets/sheet-model.js | 212 | 24 | 3 | views |  | Project sheets (раздел «Проект»): the template (format, orientation, frame, title block per ГОСТ Р 21.101 form 3, |
| src/sheets/sheet-render.js | 869 | 10 | 16 | views |  | Drawing of a sheet into the current 2D context, paper coordinates through the plan view (sheet mode): the paper, |
| src/sheets/sheet-ui.js | 1883 | 12 | 22 | views |  | Раздел «Проект»: sheet mode in the main canvas. The paper is shown instead of the model (the plan view becomes the |
| src/sheets/soft3d.js | 1353 | 8 | 7 | views |  | Software renderer of the model for sheet viewports (sections, elevations, 3D views): the geometry is collected as |
| src/sheets/stamp-editor.js | 281 | 3 | 5 | views |  | User-made title block (штамп): a set of cells {x, y, w, h, t, sz, al, b, lw} in millimetres from the lower-left |
| src/views/node.js | 133 | 2 | 8 | views |  | Node views: wall build-up at large scale. |
| src/views/pie3d.js | 505 | 5 | 14 | views |  | Wall "pie" in 3D and layered walls for views. |
| src/views/view3-entities.js | 367 | 2 | 9 | views |  | View entities: horizontal and complex sections, 3D boxes. |
| src/views/viewcube.js | 396 | 4 | 1 | views |  | Видовой домик: простой дом с двускатной крышей, подписи стен, кольцо компаса (С/Ю/З/В) и кнопка «Домой». |
| src/views/viewcube3d.js | 85 | 0 | 3 | views | нет export | Видовой домик в углу основного 3D-окна: показывает, откуда смотрит камера; щелчок по стене / крыше / ребру / |
| src/views/views.js | 936 | 13 | 20 | views |  | Project views (plans, sections, elevations, nodes) and visibility of components. |
| src/agent/flow.js | 349 | 12 | 8 | agent |  | Two agents and the order of their work. |
| src/agent/model.js | 208 | 7 | 1 | agent |  | The one door to the model for the agents. Inside claude.ai the page asks Claude through the artifact's |
| src/agent/ops.js | 482 | 4 | 13 | agent |  | Operations layer of the AI agent: validates and applies a JSON list of operations in ONE undo step, marks every |
| src/agent/panel.js | 272 | 2 | 6 | agent |  | Tab «Агент» of the right panel: task → understanding (correct it) → «Верно, строить» → progress → report with |
| src/agent/summary.js | 113 | 1 | 4 | agent |  | Compact JSON description of the current level for the AI agent prompt. |
| src/samples/house.js | 485 | 1 | 24 | samples | демо-проекты, вне блоков | Demo house 14 × 10 m on two levels with a double-height living room («второй свет»): |
| src/samples/sample.js | 59 | 2 | 8 | samples | демо-проекты, вне блоков | The demo project (a two-storey house, samples/studio.js) and the default layer set. |
| src/samples/studio.js | 841 | 1 | 31 | samples | демо-проекты, вне блоков | Demo project (samples/studio.js keeps its file name): a two-level apartment 12 × 7,2 m (≈ 86 м² на этаж). |
| src/samples/villa.js | 1123 | 1 | 36 | samples | демо-проекты, вне блоков | Test project «all the functions»: a one-storey house 12,6 × 11 m inside the walls (≈ 139 m²). |
| src/blocks/uikit/dom.js | 11 | 2 | 0 | uikit | строка пути в шапке: «uikit/dom.js» | Generic DOM and text helpers for property forms: HTML escaping, colour check. |
| src/blocks/uikit/forms.js | 100 | 15 | 6 | uikit | строка пути в шапке: «uikit/forms.js» | Building blocks of property panels: rows and groups, forms bound to paths in an element, option lists. |
| src/blocks/uikit/index.js | 20 | 3 | 0 | uikit | нет шапки |  |
| src/blocks/uikit/messages.js | 19 | 1 | 2 | uikit | строка пути в шапке: «uikit/messages.js» | Messages to the user: the command-line log (last three lines). |
