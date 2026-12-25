# Указатель блока drafting — Черчение

Паспорт блока: `src/blocks/drafting/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/drafting/annot-xt.js (246 строк)

XT.dim, XT.text — the linear dimension and the text in the registry of element types: plan primitives, picking distance, snap points, sample points, mapping (m…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `drawDimEnds` | 22 | — | Draws the endings of a dimension line: lines, filled arrows and dots (dimEndPrims) |
| `XT.dim` | 40 | — |  |
| `XT.text` | 161 | — |  |

### src/blocks/drafting/annotations.js (347 строк)

Annotations: callouts (notes), section marks, node marks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `noteText` | 20 | э | (shell 1) |
| `noteBox` | 31 | — |  |
| `noteAnchor` | 37 | — |  |
| `noteAt` | 45 | — | A point of the callout in its own frame (x along the text, y up) in the model; the frame is turned by e.rot |
| `XT.note` | 49 | — |  |
| `XT.sect` | 174 | — |  |
| `XT.node` | 278 | — |  |

### src/blocks/drafting/arcs.js (188 строк)

Arc command variants (3 points, start-centre-end, tangent…)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ARCM` | 17 | э | (shell 2) |
| `lastTangentEnd` | 26 | — |  |
| `arcSCE` | 45 | — |  |
| `arcTan` | 51 | — |  |
| `mkArc` | 59 | э | (shell 2, commands 1) |
| `mkArcSwitch` | 184 | — |  |

### src/blocks/drafting/dim-commands.js (266 строк)

Dimension commands: aligned, angular, radius, diameter, chain, baseline

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lastDim` | 18 | — |  |
| `mkDimAligned` | 24 | — |  |
| `mkDimAngular` | 49 | — |  |
| `mkDimRadius` | 155 | — |  |
| `mkDimChain` | 185 | — |  |
| `defineTools: dimal` | 236 | — |  |
| `defineTools: dimang` | 241 | — |  |
| `defineTools: dimrad` | 246 | — |  |
| `defineTools: dimdia` | 251 | — |  |
| `defineTools: dimcont` | 256 | — |  |
| `defineTools: dimbase` | 261 | — |  |

### src/blocks/drafting/draw-commands.js (604 строк)

Drafting draw commands: polygon, ellipse, spline, construction lines, points, hatch, revision cloud, divide/measure

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mkPolygon` | 22 | э | (shell 1) |
| `mkEllipse` | 95 | — |  |
| `mkXline` | 174 | — |  |
| `mkSpline` | 256 | — |  |
| `mkPoint` | 287 | — |  |
| `closedBoundaryAt` | 298 | э | (building 1) |
| `mkHatch` | 333 | — |  |
| `mkRevcloud` | 433 | — |  |
| `mkDivide` | 472 | — |  |
| `defineTools: polygon` | 539 | — | Многоугольник |
| `defineTools: ellipse` | 545 | — | Эллипс |
| `defineTools: spline` | 551 | — | Сплайн |
| `defineTools: xline` | 557 | — | Прямая и луч |
| `defineTools: ray` | 567 | — |  |
| `defineTools: point` | 572 | — | Точка |
| `defineTools: hatch` | 577 | — | Штриховка |
| `defineTools: revcloud` | 583 | — | Облако изменений |
| `defineTools: divide` | 588 | — | Поделить / Разметить |
| `defineTools: measure` | 598 | — |  |

### src/blocks/drafting/dynamic-input.js (186 строк)

Dynamic input (length/angle next to the cursor) and edge grips of polylines/rectangles/slabs

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DYN` | 19 | э | AutoCAD-style drafting: dynamic input (length / angle on the rubber band), new draw tools (polygon, ellipse, spline, xline, ray, point, hat… (shell 2, commands 1) |
| `dynOn` | 20 | э | (shell 1, view2d 1) |
| `dynPt` | 23 | э | the point the command receives: a locked length (Tab) is applied along the cursor direction (commands 1, view2d 1) |
| `dynBox` | 32 | — |  |
| `drawDyn` | 60 | э | AutoCAD-like dynamic input drawn at the cursor: aligned dimension + angle arc, or X/Y before the first point (view2d 1) |
| `edgeGrips` | 139 | э | Grips at the middles of the segments of an outline (of an arc segment — at the middle of the arc): a drag moves the whole side along its no… (building 2, heating 1) |
| `uiHooks.edgeGrips` | 172 | — | The edge grips for the types of the blocks below that keep an outline in their own data (a slab opening of a free shape): `uiHooks.edgeGrip… |
| `initDynamicInput` | 175 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/drafting/entities.js (600 строк)

Drafting entity types: ellipse, spline, xline/ray, point, hatch, aligned/radial dimensions

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ellPts` | 40 | в |  |
| `catmull` | 57 | в |  |
| `polySegs` | 87 | — |  |
| `minSegDist` | 93 | — |  |
| `pathOf` | 99 | в | length along a path of primitives, point at a distance |
| `pathAt` | 124 | в |  |
| `pathLen` | 136 | в |  |
| `annoK` | 141 | в |  |
| `XT.ellipse` | 144 | — |  |
| `XT.spline` | 211 | — |  |
| `XT.xline` | 249 | — |  |
| `XT.point` | 297 | — |  |
| `HPAT` | 332 | в |  |
| `hatchLines` | 340 | — |  |
| `boundaryOf` | 365 | — |  |
| `hPts` | 376 | — | associative: follows its boundary object while it exists |
| `XT.hatch` | 384 | — |  |
| `XT.adim` | 476 | — | angular and radial dimensions |
| `XT.rdim` | 548 | — |  |

### src/blocks/drafting/inquiry-commands.js (143 строк)

Inquiry commands: distance, area, point coordinates

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mkDist` | 15 | — |  |
| `mkArea` | 36 | — |  |
| `mkId` | 90 | — |  |
| `defineTools: dist` | 105 | — |  |
| `defineTools: area` | 111 | — |  |
| `defineTools: idpt` | 117 | — |  |
| `defineTools: inquiry` | 122 | — | Измерить: расстояние, площадь, координаты |
| `defineTools: dim` | 131 | — | Размеры: линейный, параллельный, угловой, радиус, диаметр, цепь, базовый |

### src/blocks/drafting/modify-commands.js (506 строк)

Modify commands: mirror, scale, stretch, lengthen, match properties

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `reflectFn` | 23 | — |  |
| `mirrorEnt` | 31 | — |  |
| `mkMirror` | 41 | — |  |
| `scaleEnt` | 155 | — |  |
| `mkScale` | 166 | — |  |
| `stretchEnt` | 256 | — |  |
| `stretchEnt0` | 260 | — |  |
| `mkStretch` | 284 | — |  |
| `mkLengthen` | 379 | — |  |
| `defineTools: mirror` | 482 | — | Зеркало |
| `defineTools: scale` | 488 | — | Масштаб |
| `defineTools: stretch` | 494 | — | Растянуть |
| `defineTools: lengthen` | 500 | — | Увеличить (изменить длину) |

### src/blocks/drafting/modify.js (1223 строк)

Modify toolkit: offset, arrays, trim/extend, fillet/chamfer, break/explode/join

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `offsetEnt` | 50 | — |  |
| `offsetSide` | 80 | — |  |
| `offsetDist` | 103 | — |  |
| `mkOffset` | 110 | — |  |
| `arrayCopies` | 177 | — |  |
| `arrayPopup` | 249 | э | The array parameters panel: a floating window on the common frame (openWindow float; a bottom sheet on a phone), built on each call (shell 1) |
| `mkArray` | 435 | э | (shell 2) |
| `drawArrayPreview` | 459 | э | (view3d 1) |
| `cutPrims` | 482 | — |  |
| `hitsOn` | 498 | — |  |
| `trimAt` | 503 | — |  |
| `sg_near` | 611 | — |  |
| `extendAt` | 615 | — |  |
| `pickDraft` | 674 | — | Picking for the drafting commands: a wire / pipe / duct… comes as its polyline stand-in |
| `modifyState` | 679 | э | Mutable state of this module that other modules read or change (shell 1) |
| `mkCut` | 682 | — |  |
| `lineOf` | 742 | — |  |
| `cornerOf` | 759 | — |  |
| `mkFillet` | 777 | — |  |
| `addEntNoUndo` | 958 | э | (electrical 2, io 2, building 1) |
| `mkBreak` | 966 | — |  |
| `explodeEnts` | 1031 | — |  |
| `mkExplode` | 1058 | — |  |
| `asPath` | 1073 | — |  |
| `joinEnts` | 1083 | — |  |
| `mkJoin` | 1160 | — |  |
| `defineTools: offset` | 1178 | — | Подобие: копия объекта со смещением на расстояние или через точку |
| `defineTools: array` | 1183 | — | Массив: прямоугольный, круговой, по траектории |
| `defineTools: trimx` | 1188 | — | Обрезать (Shift — удлинить) |
| `defineTools: extend` | 1193 | — | Удлинить (Shift — обрезать) |
| `defineTools: fillet` | 1198 | — | Сопряжение (скругление) |
| `defineTools: chamfer` | 1203 | — | Фаска |
| `defineTools: break` | 1208 | — | Разорвать в точке |
| `defineTools: explode` | 1213 | — | Расчленить |
| `defineTools: join` | 1218 | — | Соединить в полилинию |

### src/blocks/drafting/path-objects.js (158 строк)

The drafting tools on objects drawn through points (wires, pipes, ducts, profiles, railings, tracks, AC lines, underfloor heating loops): trim, extend, break,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PATH_T` | 19 | в |  |
| `isPathObj` | 20 | в |  |
| `pathProxy` | 23 | в | A polyline stand-in of a path object for the drafting commands |
| `ptsOf` | 27 | — | Points of a command result (line / polyline with arcs / arc) |
| `pathFrom` | 57 | в | A copy of the path object src along the points of a command result r |
| `commitProxy` | 83 | в | Writes a stand-in changed in place (fillet of a corner, lengthen) back into its object |
| `explodePath` | 94 | в | Explode: a path object into its straight pieces (objects of the same kind) |
| `joinPaths` | 106 | в | Join: path objects of one kind whose ends meet (≤ 5 mm) become one; the properties are those of the first one |

### src/blocks/drafting/phases.js (233 строк)

Фазы элементов и упрощённое отображение

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PHM` | 21 | э | (shell 1) |
| `isAnn` | 29 | — | Types that are drawings, not model elements: no phase |
| `uiHooks.phaseDraw` | 32 | — |  |
| `uiHooks.phaseWalls` | 45 | — | Walls of the shown phase (drawn by drawSimple on top of the faded rest), null — no phase display |
| `drawSimple` | 53 | — |  |
| `phMat` | 103 | — |  |
| `uiHooks.phaseMat3` | 115 | — |  |
| `setPhaseMode` | 125 | э | Sets the phase display of the current context (the open stage, or the model) (shell 1, views 1) |
| `refresh3` | 133 | — |  |
| `uiHooks.phaseProps` | 141 | — |  |
| `uiHooks.phaseBind` | 166 | — |  |
| `v3PhaseBtn` | 200 | — |  |
| `uiHooks.phaseBtn` | 220 | — | → v3PhaseBtn |
| `uiHooks.phaseCol3` | 224 | — | Colour of an element in the software 3D views (sheets): { c: [r, g, b], op } or null |

### src/blocks/drafting/polyline.js (289 строк)

Polylines with arc segments (bulges): geometry, sub-paths, the PLINE command

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hasB` | 19 | в | drafting toolkit (AutoCAD-like): bulge polylines, offset, arrays, trim/extend, fillet/chamfer, break/explode/join, arc variants, text |
| `bulgeArc` | 20 | в |  |
| `plineSegs` | 29 | в |  |
| `primLen` | 43 | в |  |
| `arcMid` | 44 | в |  |
| `segPointT` | 45 | — |  |
| `segParamOf` | 50 | в |  |
| `plineArea` | 62 | в |  |
| `plineSub` | 71 | в |  |
| `mkPlineFrom` | 101 | в |  |
| `entsOfPrim` | 106 | в |  |
| `replaceEnt` | 111 | в |  |
| `DRAFTABLE` | 128 | в |  |
| `filletVertex` | 131 | в |  |
| `chamferVertex` | 149 | в |  |
| `mkPline` | 166 | э | The PLINE command (commands 1) |
| `uiHooks.mkPline` | 289 | — | The PLINE command for the tools that draw polylines into their own data (the floor constructor): `uiHooks.mkPline({ sink })` |

### src/blocks/drafting/prims-xt.js (220 строк)

XT.line, XT.pline, XT.circle, XT.arc — the plain drafting primitives in the registry of element types: plan primitives, snap points, sample points, mapping (mo…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ro` | 20 | — | Row of the properties table |
| `lineModel3` | 22 | — | 3D: the line drawing hangs 2 mm over the floor; the 3D model of every primitive is its prims as line segments |
| `k3Lines` | 53 | — |  |
| `drawPrims` | 57 | — |  |
| `XT.line` | 59 | — |  |
| `XT.pline` | 83 | — |  |
| `XT.circle` | 147 | — |  |
| `XT.arc` | 173 | — |  |

### src/blocks/drafting/stages.js (489 строк)

Стадии черчения (раздел «Черчение»)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `stg` | 27 | — |  |
| `stgGroupOf` | 33 | — |  |
| `capture` | 38 | — | Current layer states into the stage |
| `applyLayers` | 46 | — |  |
| `stageCapture` | 53 | — | The open stage keeps its layer states while you work in it; this writes them into the stage |
| `uiHooks.stageCapture` | 58 | — | → stageCapture |
| `refresh` | 59 | — |  |
| `stageOpen` | 67 | — | Opens a stage in the model (null — the whole model) |
| `stageMake` | 104 | — | A stage made without opening it (all layers as in the model, the given phase display) |
| `phaseStage` | 121 | — | The demolition / mounting plan stage (made if there is none) |
| `uiHooks.phaseStage` | 125 | — | → phaseStage |
| `stageAdd` | 126 | — |  |
| `stageRename` | 158 | — | Renames a stage (an empty or unchanged name leaves it as it is); returns true when the name was changed |
| `stageDel` | 168 | — |  |
| `stageDup` | 182 | — |  |
| `annCount` | 204 | — |  |
| `stageHtml` | 207 | — |  |
| `stageBind` | 241 | — |  |
| `uiHooks.stageHtml` | 327 | — | → stageHtml |
| `uiHooks.stageBind` | 328 | — | → stageBind |
| `stageBtn` | 331 | — |  |
| `stageMenu` | 365 | — | The stage menu (stages, plan height, phase display): a floating window (openWindow float; a bottom sheet on a phone) under the stage button… |
| `uiHooks.stageBtn` | 467 | — | → stageBtn |
| `defineTools: stage` | 471 | — | Новая стадия черчения: своя видимость, размеры и тексты |
| `uiHooks.phaseOpen` | 486 | — | «Вид» → план демонтажа / монтажа: opens (or makes) that stage; null — back to the whole model |

### src/blocks/drafting/text-styles.js (41 строк)

Owner of the styles of text and dimensions in the document: S.x.textStyle (default style of new texts), S.x.dimStyle (style of dimensions) and S.x.fv (version…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `migrate.step(order 35)` | 14 | — | a project from before the styles has no font version: it keeps its former font (IBM Plex Sans) |
| `styleSet` | 25 | э | Sets one property of the style of text ('text') or dimensions ('dim'); a null value removes it (back to the default) (shell 1) |
| `stylesReset` | 34 | э | Removes both styles (text and dimensions): the defaults of the project's font version come back (shell 1) |
| `projectFontSet` | 39 | э | Sets the font version of the project: 2 — Montserrat is the default font of texts and dimensions that name none (shell 1) |

### src/blocks/drafting/text.js (258 строк)

Text: fonts, annotative height, multi-line layout, in-place editor, the TEXT command

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FONTS` | 28 | в | Names of all fonts that a text may use: the built-in one, the standard Windows ones, the older ones (core/fonts.js) |
| `fontLabel` | 30 | в | Name of a font for a list: with a note when the browser does not find it in the system |
| `fontOptions` | 32 | э | Options of a font select (grouped by the register); cur — the chosen font (shell 1) |
| `weightOptions` | 44 | э | Options of a weight select; cur — the chosen weight (shell 1) |
| `SCALES` | 48 | э | (views 3, shell 2) |
| `tH` | 49 | э | (shell 1) |
| `tFont` | 51 | э | CSS font of a text at px pixels: its font (else the font of the document), weight (wt, else bold) and slant (shell 1) |
| `tLines` | 56 | — |  |
| `tMeasure` | 57 | — |  |
| `textPanel` | 64 | в | Properties panel of a text (XT.text.panel): its string |
| `textBoxE` | 67 | в |  |
| `drawTextE` | 74 | в |  |
| `textEditor` | 104 | э | (shell 1) |
| `mkText` | 233 | э | (commands 1) |

### src/blocks/drafting/vertex-edit.js (204 строк)

Editing the vertices of anything drawn through points (polylines, splines, pipes, wires, ducts, tracks, slabs, ceilings, roofs, railings…), as with the multifu…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isClosedPts` | 36 | э | (view2d 1) |
| `hasArcEdges` | 44 | э | True when the outline of the element keeps arc segments as bulges in `e.b` (the hook `XT.<type>.arcEdges`) (shell 1) |
| `bulgesOf` | 49 | — | The bulges of an outline as numbers, one per point (missing ones are 0); a copy |
| `edgeIsArc` | 56 | э | True when the segment i → i+1 of an outline with arc segments is an arc (shell 1) |
| `bulgeThrough` | 67 | — | Bulge of the arc from a to b that passes through the point p (the sign as in a polyline: positive — counter-clockwise from a to b); 0 when… |
| `arcEdgeGrip` | 87 | э | A grip that bends the segment i → i+1 of an outline with arc segments: the point the grip is put to lies on the arc (on the chord — a strai… (shell 1) |
| `straightenEdge` | 110 | э | Makes the arc segment i → i+1 of an outline straight again (shell 1) |
| `gripVertex` | 122 | э | The vertex a grip stands on: {e, i} or null (shell 2, view2d 1) |
| `gripEdge` | 130 | э | The segment an edge grip stands on (its middle): {e, i} — between points i and i+1 — or null (shell 2, view2d 1) |
| `minPts` | 139 | — |  |
| `canRemoveVertex` | 142 | э | (shell 1) |
| `removeVertex` | 146 | э | Removes vertex i: the neighbours are joined directly (shell 1) |
| `addVertex` | 171 | э | Adds a vertex in the middle of the segment i → i+1 (or at the point p on it); on an arc segment — in the middle of the arc, which becomes t… (shell 1) |
| `deleteHoveredVertex` | 198 | э | Delete over a grip: true when a vertex was handled (the object itself is not erased) (shell 1) |
