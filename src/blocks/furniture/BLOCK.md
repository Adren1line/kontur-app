# Блок furniture — Мебель и кухни

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, building, catalog.

## Назначение

Кухни: модули вдоль стен и фасады (kitchen.js, kitchen-fronts.js), острова и барные стойки (kitchen-island.js), 3D-конструктор кухни (kitchen-3d.js).

Корпусная мебель по стенам: шкафы, купе, ниши, гардеробные с конструктором (casework.js, casework-ui.js, cabinets.js), собственная мебель из деталей и листов (parts-editor.js, sheet-furniture.js).

Присадка и крепёж по контакту деталей (drilling.js), чертежи мебели и кухни (furniture-drawings.js), комплект и пошаговая инструкция по сборке (asm-model.js, asm-sheets.js, asm-kit.js, asm-iso.js, asm-details.js, пиктограммы фурнитуры — hw-icons.js), телевизоры (tv.js), заполнение помещения мебелью (room-fill.js), общий мини-3D для конструкторов (mini3d.js).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.roomFill` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `cab` | io 1, plumbing 1, views 1 |
| `casework` | heating 2, views 2, io 1 |
| `kitchen` | heating 2, views 2, io 1 |
| `kisland` | io 1, views 1 |
| `tv` | io 1 |

## Публичный API

Точка входа блока — `src/blocks/furniture/index.js` (46 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (143 из 189) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `cbDefaults` | `src/blocks/furniture/cabinets.js` | samples (3), shell (1) |
| `cwCreate` | `src/blocks/furniture/casework.js` | samples (3), building (1), shell (1) |
| `cwGeom` | `src/blocks/furniture/casework.js` | shell (1) |
| `cwNiche` | `src/blocks/furniture/casework.js` | shell (1) |
| `cwView` | `src/blocks/furniture/casework-ui.js` | shell (1) |
| `openCasework` | `src/blocks/furniture/casework-ui.js` | shell (1) |
| `DR_K` | `src/blocks/furniture/drilling.js` | io (1) |
| `drBores` | `src/blocks/furniture/drilling.js` | — |
| `drHardware` | `src/blocks/furniture/drilling.js` | — |
| `drillUnit` | `src/blocks/furniture/drilling.js` | — |
| `dimS` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `edgeInfo` | `src/blocks/furniture/furniture-drawings.js` | io (1) |
| `FD_KERF` | `src/blocks/furniture/furniture-drawings.js` | io (1) |
| `FD_SHEET` | `src/blocks/furniture/furniture-drawings.js` | io (1) |
| `FD_TRIM` | `src/blocks/furniture/furniture-drawings.js` | io (1) |
| `fdBlobSave` | `src/blocks/furniture/furniture-drawings.js` | io (2), views (1) |
| `fdFrame` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `fdScale` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `furnModel` | `src/blocks/furniture/furniture-drawings.js` | views (2), io (1), shell (1) |
| `furnSheets` | `src/blocks/furniture/furniture-drawings.js` | views (2), io (1) |
| `niceK` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `openFurnDraw` | `src/blocks/furniture/furniture-drawings.js` | shell (1) |
| `svgL` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `svgR` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `svgT` | `src/blocks/furniture/furniture-drawings.js` | building (1) |
| `hwHingeAvoid` | `src/blocks/furniture/hw-models.js` | shell (1) |
| `hwHingeUse` | `src/blocks/furniture/hw-models.js` | shell (1) |
| `KD` | `src/blocks/furniture/kitchen.js` | shell (1) |
| `kitAutofill` | `src/blocks/furniture/kitchen.js` | samples (3), shell (1) |
| `kitChecks` | `src/blocks/furniture/kitchen.js` | shell (1) |
| `kitDefaults` | `src/blocks/furniture/kitchen.js` | samples (3), shell (1) |
| `kitFrontsOf` | `src/blocks/furniture/kitchen.js` | io (1) |
| `kitLayout` | `src/blocks/furniture/kitchen.js` | io (1), shell (1) |
| `openKitchen` | `src/blocks/furniture/kitchen.js` | shell (1) |
| `renderKitchen` | `src/blocks/furniture/kitchen.js` | shell (1) |
| `K3` | `src/blocks/furniture/kitchen-3d.js` | shell (1) |
| `OA3` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3Groups` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3IsOpen` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3One` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3Pose` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3Toggle` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `oa3Xray` | `src/blocks/furniture/open-anim-3d.js` | shell (1) |
| `hiddenDoorFor` | `src/blocks/furniture/sheet-furniture.js` | building (1), shell (1) |
| `openSheetEditor` | `src/blocks/furniture/sheet-furniture.js` | shell (1) |
| `sheetPreset` | `src/blocks/furniture/sheet-furniture.js` | shell (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, building, catalog, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 12 / 74 | ок |
| kernel | 0 | 8 / 23 | ок |
| model | 1 | 13 / 65 | ок |
| catalog | 2 | 4 / 14 | ок |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 6 / 11 | ок |
| io | 2 | 1 / 6 | мимо depends |
| routing | 2 | 4 / 9 | мимо depends |
| uikit | 2 | 12 / 35 | ок |
| view2d | 2 | 6 / 18 | ок |
| view3d | 2 | 7 / 12 | ок |
| building | 3a | 8 / 20 | ок |
| finishes | 3b | 2 / 5 | мимо depends, между 3b |
| plumbing | 3b | 2 / 3 | мимо depends, между 3b |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 9 / 23 | 7 / 25 |
| layer | импорт из более высокого слоя | — | 5 / 20 |
| 3b | импорт между блоками слоя 3b | 4 / 8 | 2 / 5 |
| type | проверка чужого типа | 7 / 7 | 12 / 16 |
| cycle | обратные рёбра циклов | 2 / 5 | 7 / 25 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/furniture/cabinets.js` | 1062 | Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D |
| `src/blocks/furniture/casework-ui.js` | 1105 | Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, handles; per section — width, leaves, hinge side,… |
| `src/blocks/furniture/casework.js` | 2806 | Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, bookcases): the zone is picked along the finish… |
| `src/blocks/furniture/checks-furniture.js` | 26 | Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen |
| `src/blocks/furniture/drilling.js` | 535 | Drilling (присадка) of case furniture from the geometry of its parts |
| `src/blocks/furniture/furniture-drawings.js` | 1433 | Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly scheme, specification |
| `src/blocks/furniture/hw-blanks.js` | 534 | Library of the blanks of hardware: for every kind of hardware (hinge cup and plate, runner, handle, TIP-ON, shelf support, door lock and strike, door hinge, gl… |
| `src/blocks/furniture/hw-models.js` | 1045 | Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their mounting plates, the TANDEMBOX antaro… |
| `src/blocks/furniture/kitchen-3d.js` | 104 | 3D view of the kitchen constructor (the shared mini 3D viewer with kitchen picking and selection) |
| `src/blocks/furniture/kitchen-fronts.js` | 276 | Shaped kitchen fronts and handles: front styles (flat with rounded edges, shaker, slim shaker, ribbed), handles (bar on posts, edge profile, knob), the Gola ch… |
| `src/blocks/furniture/kitchen-island.js` | 1828 | Kitchen islands and bar counters (type 'kisland'): islands — rectangular, with a seating overhang, two-level (work + raised bar), island-table, T-shaped, L-sha… |
| `src/blocks/furniture/kitchen.js` | 2825 | Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog |
| `src/blocks/furniture/mini3d.js` | 539 | Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking, translucent walls behind the runs, a floor grid and a selec… |
| `src/blocks/furniture/open-anim-3d.js` | 191 | The opening animation of furniture in the main 3D view (three.js): the meshes of the moving groups (userData.grp) get a matrix per frame (open-anim.js), the li… |
| `src/blocks/furniture/open-anim.js` | 247 | Opening animation of the fronts of case furniture and kitchens (show only: nothing is written into the document) |
| `src/blocks/furniture/parts-editor.js` | 386 | Own parts of furniture: a module of a kitchen or island, or a section of a wardrobe, can be built (or rebuilt) from separate parts — sides, bottom, top, shelve… |
| `src/blocks/furniture/room-fill.js` | 288 | Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок, отделка сторон стен, обращённых в помещение, и плинтус… |
| `src/blocks/furniture/sheet-furniture.js` | 400 | Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood, HDF, doors with their hinges, drawer fronts, d… |
| `src/blocks/furniture/sheet-island.js` | 48 | The drawing sheet of an island or a bar counter without cabinets: the plan of the tops, the panels and the supports (legs, a pipe, a column) with the overall s… |
| `src/blocks/furniture/tv.js` | 416 | TV sets with stands and wall brackets |
| `src/blocks/furniture/tz-front.js` | 92 | Sheets of the technical task for the fronts of case furniture and the kitchen: the front with the blanks of its hinges and handle put where the drilling (`dril… |
| `src/blocks/furniture/tz-sheet.js` | 661 | The common sheet of the technical task (A3) for a part with hardware — a door leaf, a glass panel, a furniture front: the view of the part with sizes, the blan… |

Итого: 22 модулей, 16847 строк.
<!-- auto:end -->

## Инварианты

- Корпусная мебель по стенам: cwGeom(e) — вся геометрия; cwUnits — детали с коробками в координатах секции. Эти данные общие для 3D, чертежей и раскроя (ARCHITECTURE, раздел 3).
- 3D-окна конструкторов кухни и мебели строятся через mini3D(adapter) (ARCHITECTURE, раздел 3; blocks/furniture/mini3d, заголовок).
- Деталь изделия — коробка в локальной системе модуля: x от левого края, y от стены в комнату, z от пола. Толщина панели — наименьший её размер (blocks/furniture/parts-editor, заголовок).
- Стык деталей определяется касанием: торец одной детали на грани другой — стык с крепежом выбранной системы (blocks/furniture/drilling, заголовок).
- Фасады и встроенная техника кухни строятся в координатах модуля и сливаются в одну сетку кухни (blocks/furniture/kitchen-fronts, заголовок).
- Инструкция по сборке строится из той же модели, что деталировка и присадка (furnModel: units → детали с коробками, отверстия, M.hw): позиции и количества деталей в шагах и фурнитура в шагах и в комплекте равны спецификации. Крепёж шага считается по отверстиям (присадка, у отверстия стыка есть mn — деталь, на которую опирается торец), остальные строки M.hw попадают ровно в один шаг по виду фурнитуры (hwKind). Новая фурнитура = строка в HWI_KINDS (hw-icons.js) с пиктограммой и шагом в ASM_ROW (asm-model.js).
- Остров собирается как кухня из модулей двух сторон (хук XT.kisland.furn → kitFurnUnits), сборка — те же листы кухни.
- Шаги кухни целиком рисуются по реальной раскладке: asmKitFrame поворачивает план так, что угол (стена первого ряда) оказывается сзади, каждый модуль стоит вдоль своей стены (Г- и П-образные кухни), стена ряда, обращённого от зрителя, не рисуется.
- Корпусная мебель из нескольких секций: рисунок шага показывает одну секцию (asmRep — первая, в которой у шага есть новые детали, вместе с соседними перегородками), остальные названы в примечании; списки позиций и фурнитуры шага — на всё изделие, количества не делятся.
- Ответные планки петель и рычаги — синтетические боксы asmEntries (syn 'plate', 'arm', 'cup'); планка не сдвигается вместе с дверью, дверь при разнесении уходит в сторону петель, чтобы планки были видны.
- Блок владеет типами kitchen, kisland, cab, casework, tv (block.json, owns).

## Типовые задачи → куда смотреть

- кухонный модуль, ряд, фасад → src/blocks/furniture/kitchen, src/blocks/furniture/kitchen-fronts
- остров или барная стойка → src/blocks/furniture/kitchen-island
- шкаф, гардеробная, секция и зоны наполнения → src/blocks/furniture/casework, src/blocks/furniture/casework-ui
- присадка, шарниры, направляющие, отверстия → src/blocks/furniture/drilling
- мебель из своих деталей и листов → src/blocks/furniture/parts-editor, src/blocks/furniture/sheet-furniture
- чертежи мебели и кухни, листы А3 → src/blocks/furniture/furniture-drawings
- инструкция по сборке: порядок и содержание шагов → src/blocks/furniture/asm-model (asmPlan, ASM_DEFS, asmText), листы шагов и комплекта → src/blocks/furniture/asm-sheets, кухня и остров → src/blocks/furniture/asm-kit, аксонометрия → src/blocks/furniture/asm-iso, узлы крепления («Узел А») → src/blocks/furniture/asm-details
- пиктограмма новой фурнитуры, определение вида по названию → src/blocks/furniture/hw-icons (HWI_KINDS, HWI_DRAW)
- новый шаг сборки для изделия → asm-model (ASM_DEFS, ASM_ROW), тест по образцу tests/regression/260-assembly-steps.test.js

## Тесты

`npm test -- furniture` — тестов в блоке по tests/blocks.json: 14.
