# Блок drafting — Черчение

Слой: 3a. Зависит от: kernel, geometry, model, commands, view2d.

## Назначение

Чертёжные инструменты плана: примитивы (линия, полилиния с дугами, окружность, дуга, эллипс, сплайн, точка, штриховка), размеры и тексты, выноски и отметки разреза и узла (annotations.js, text.js).

Модификация (сдвиг, массивы, обрезка и продление, сопряжение, разбивка, зеркало, масштаб), измерения и путь-объекты, в том числе трубы и провода как путь (modify.js, path-objects.js).

Фазы элементов (демонтаж, монтаж) и стадии черчения с собственной видимостью слоёв и аннотаций (phases.js, stages.js). Типы sect и node зарегистрированы здесь, а читаются видами листов.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.phaseMode` | — | — |
| `S.x.planZ` | view2d 1 | — |
| `S.x.dimStyle` | — | — |
| `S.x.fv` | — | — |
| `S.x.textStyle` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `line` | io 2 |
| `pline` | commands 2, io 2, view2d 2, building 1, model 1 |
| `circle` | view2d 2 |
| `arc` | view2d 3 |
| `ellipse` | — |
| `spline` | view2d 1 |
| `xline` | — |
| `point` | — |
| `hatch` | — |
| `dim` | view2d 3, view3d 2, hvac 1, views 1 |
| `adim` | — |
| `rdim` | — |
| `text` | view2d 3, view3d 2, hvac 1, shell 1 |
| `note` | model 4, hvac 3, shell 2, commands 1, view3d 1 |
| `sect` | views 9, shell 2, commands 1, hvac 1, view3d 1 |
| `node` | views 12, shell 3, commands 1, hvac 1 |

## Публичный API

Точка входа блока — `src/blocks/drafting/index.js` (40 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (33 из 73) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `noteText` | `src/blocks/drafting/annotations.js` | shell (1) |
| `ARCM` | `src/blocks/drafting/arcs.js` | shell (2) |
| `mkArc` | `src/blocks/drafting/arcs.js` | shell (2), commands (1) |
| `closedBoundaryAt` | `src/blocks/drafting/draw-commands.js` | building (1) |
| `mkPolygon` | `src/blocks/drafting/draw-commands.js` | shell (1) |
| `drawDyn` | `src/blocks/drafting/dynamic-input.js` | view2d (1) |
| `DYN` | `src/blocks/drafting/dynamic-input.js` | shell (2), commands (1) |
| `dynOn` | `src/blocks/drafting/dynamic-input.js` | shell (1), view2d (1) |
| `dynPt` | `src/blocks/drafting/dynamic-input.js` | commands (1), view2d (1) |
| `edgeGrips` | `src/blocks/drafting/dynamic-input.js` | building (2), heating (1) |
| `initDynamicInput` | `src/blocks/drafting/dynamic-input.js` | shell (1) |
| `addEntNoUndo` | `src/blocks/drafting/modify.js` | electrical (2), io (2), building (1) |
| `arrayPopup` | `src/blocks/drafting/modify.js` | shell (1) |
| `drawArrayPreview` | `src/blocks/drafting/modify.js` | view3d (1) |
| `mkArray` | `src/blocks/drafting/modify.js` | shell (2) |
| `modifyState` | `src/blocks/drafting/modify.js` | shell (1) |
| `PHM` | `src/blocks/drafting/phases.js` | shell (1) |
| `setPhaseMode` | `src/blocks/drafting/phases.js` | shell (1), views (1) |
| `mkPline` | `src/blocks/drafting/polyline.js` | commands (1) |
| `fontOptions` | `src/blocks/drafting/text.js` | shell (1) |
| `mkText` | `src/blocks/drafting/text.js` | commands (1) |
| `SCALES` | `src/blocks/drafting/text.js` | views (3), shell (2) |
| `textEditor` | `src/blocks/drafting/text.js` | shell (1) |
| `tFont` | `src/blocks/drafting/text.js` | shell (1) |
| `tH` | `src/blocks/drafting/text.js` | shell (1) |
| `weightOptions` | `src/blocks/drafting/text.js` | shell (1) |
| `projectFontSet` | `src/blocks/drafting/text-styles.js` | shell (1) |
| `styleSet` | `src/blocks/drafting/text-styles.js` | shell (1) |
| `stylesReset` | `src/blocks/drafting/text-styles.js` | shell (1) |
| `addVertex` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `arcEdgeGrip` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `canRemoveVertex` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `deleteHoveredVertex` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `edgeIsArc` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `gripEdge` | `src/blocks/drafting/vertex-edit.js` | shell (2), view2d (1) |
| `gripVertex` | `src/blocks/drafting/vertex-edit.js` | shell (2), view2d (1) |
| `hasArcEdges` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `isClosedPts` | `src/blocks/drafting/vertex-edit.js` | view2d (1) |
| `removeVertex` | `src/blocks/drafting/vertex-edit.js` | shell (1) |
| `straightenEdge` | `src/blocks/drafting/vertex-edit.js` | shell (1) |

## Зависимости

Слой: 3a. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 15 / 162 | ок |
| kernel | 0 | 14 / 50 | ок |
| model | 1 | 17 / 112 | ок |
| commands | 2 | 10 / 25 | ок |
| routing | 2 | 1 / 1 | мимо depends |
| uikit | 2 | 13 / 19 | ок |
| view2d | 2 | 15 / 55 | ок |
| view3d | 2 | 2 / 6 | мимо depends |
| building | 3a | 4 / 4 | мимо depends |
| hvac | 3b | 1 / 1 | мимо depends, выше слоем |
| plumbing | 3b | 2 / 2 | мимо depends, выше слоем |
| views | 3b | 1 / 2 | мимо depends, выше слоем |
| shell | 4 | 5 / 7 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 16 / 23 | 12 / 21 |
| layer | импорт из более высокого слоя | 9 / 12 | 6 / 14 |
| state | запись в чужой ключ S | 2 / 4 | — |
| type | проверка чужого типа | 10 / 28 | 37 / 71 |
| cycle | обратные рёбра циклов | 13 / 16 | 6 / 14 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/drafting/annot-xt.js` | 244 | XT.dim, XT.text — the linear dimension and the text in the registry of element types: plan primitives, picking distance, snap points, sample points, mapping (m… |
| `src/blocks/drafting/annotations.js` | 347 | Annotations: callouts (notes), section marks, node marks |
| `src/blocks/drafting/arcs.js` | 188 | Arc command variants (3 points, start-centre-end, tangent…) |
| `src/blocks/drafting/dim-commands.js` | 266 | Dimension commands: aligned, angular, radius, diameter, chain, baseline |
| `src/blocks/drafting/draw-commands.js` | 604 | Drafting draw commands: polygon, ellipse, spline, construction lines, points, hatch, revision cloud, divide/measure |
| `src/blocks/drafting/dynamic-input.js` | 186 | Dynamic input (length/angle next to the cursor) and edge grips of polylines/rectangles/slabs |
| `src/blocks/drafting/entities.js` | 600 | Drafting entity types: ellipse, spline, xline/ray, point, hatch, aligned/radial dimensions |
| `src/blocks/drafting/inquiry-commands.js` | 143 | Inquiry commands: distance, area, point coordinates |
| `src/blocks/drafting/modify-commands.js` | 506 | Modify commands: mirror, scale, stretch, lengthen, match properties |
| `src/blocks/drafting/modify.js` | 1225 | Modify toolkit: offset, arrays, trim/extend, fillet/chamfer, break/explode/join |
| `src/blocks/drafting/path-objects.js` | 158 | The drafting tools on objects drawn through points (wires, pipes, ducts, profiles, railings, tracks, AC lines, underfloor heating loops): trim, extend, break,… |
| `src/blocks/drafting/phases.js` | 233 | Фазы элементов и упрощённое отображение |
| `src/blocks/drafting/polyline.js` | 290 | Polylines with arc segments (bulges): geometry, sub-paths, the PLINE command |
| `src/blocks/drafting/prims-xt.js` | 220 | XT.line, XT.pline, XT.circle, XT.arc — the plain drafting primitives in the registry of element types: plan primitives, snap points, sample points, mapping (mo… |
| `src/blocks/drafting/stages.js` | 489 | Стадии черчения (раздел «Черчение») |
| `src/blocks/drafting/text-styles.js` | 41 | Owner of the styles of text and dimensions in the document: S.x.textStyle (default style of new texts), S.x.dimStyle (style of dimensions) and S.x.fv (version… |
| `src/blocks/drafting/text.js` | 258 | Text: fonts, annotative height, multi-line layout, in-place editor, the TEXT command |
| `src/blocks/drafting/vertex-edit.js` | 204 | Editing the vertices of anything drawn through points (polylines, splines, pipes, wires, ducts, tracks, slabs, ceilings, roofs, railings…), as with the multifu… |

Итого: 18 модулей, 6202 строк.
<!-- auto:end -->

## Инварианты

- Демонтируемое не видно в общей модели ни на плане, ни в 3D; в режиме плана демонтажа сносимое рисуется красным пунктиром (blocks/drafting/phases, заголовок).
- Стадия — отдельное представление плана. Модель одна, а чертежи стадии не лежат в общей куче (blocks/drafting/stages, заголовок).
- Аннотации стадии помечаются полем e.stage (blocks/drafting/stages; core/history.js, addEnt).
- Редактирование вершин: меньше двух точек не остаётся, у замкнутого контура — меньше трёх (blocks/drafting/vertex-edit, заголовок).
- Инструменты на путях (трубы, провода, воздуховоды, профили, ограждения, треки и др.) работают через прокси-полилинию и возвращают объекты того же вида со всеми свойствами (blocks/drafting/path-objects, заголовок).
- Типы sect и node регистрируются здесь, а не в views; views читает их через API (block.json, notes; docs/AUDIT.md, п. 4).

## Типовые задачи → куда смотреть

- размер, выноска, текст → src/blocks/drafting/dim-commands, src/blocks/drafting/text, src/blocks/drafting/annotations
- обрезка, продление, сопряжение, массив, зеркало → src/blocks/drafting/modify, src/blocks/drafting/modify-commands
- полилиния, эллипс, сплайн, штриховка → src/blocks/drafting/polyline, src/blocks/drafting/entities, src/blocks/drafting/draw-commands
- демонтаж и монтаж → src/blocks/drafting/phases
- стадии черчения → src/blocks/drafting/stages
- трубы, провода, воздуховоды как путь → src/blocks/drafting/path-objects, src/blocks/drafting/vertex-edit
- вершины и дуги контура (добавить / удалить вершину, «Дуга» / «Выпрямить» в меню ручки ребра; тип с дугами объявляет хук `arcEdges`, выпуклости `e.b` идут в ногу с `e.pts`) → src/blocks/drafting/vertex-edit (`addVertex`, `removeVertex`, `arcEdgeGrip`, `straightenEdge`, `bulgeThrough`), ручки рёбер — src/blocks/drafting/dynamic-input (`edgeGrips`, для блоков ниже — `uiHooks.edgeGrips`)

## Тесты

`npm test -- drafting` — тестов в блоке по tests/blocks.json: 6.
