# Указатель блока view2d — Вид в плане

Паспорт блока: `src/blocks/view2d/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/view2d/index.js (74 строк)

Публичный API блока view2d; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/view2d/model-lines.js (397 строк)

Models drawn on the plan as a drawing, not as an outline: the visible edges of the 3D geometry seen from above (creases, open edges and the silhouette), with h…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `topLines` | 27 | э | Visible lines of a triangle soup seen from above: Float32Array [x1, y1, x2, y2, …] in the soup's own x/y (shell 1) |
| `soupOf` | 180 | — |  |
| `assetLines` | 192 | э | Lines of a catalogue model (its frame), or null while they are being made / for a too heavy model (shell 1) |
| `mlMake` | 229 | — |  |
| `modelLinesSync` | 242 | — | Makes every line now (tests, exports) |
| `assetPath` | 246 | в | Path2D of the lines in the model's frame (drawing: translate / rotate / scale the context to the element) |
| `M3_T` | 261 | в | Kinds whose 3D is offered for snapping (walls, slabs, wires, pipes, ducts and drafting have their own points) |
| `entLines` | 290 | э | World lines of an element seen from above (Float64Array [x1, y1, x2, y2 …]) or null (shell 1) |
| `axoLines` | 357 | — | Visible lines of an element seen along a direction (an isometry, a dimetry): the triangles of its 3D (the same as the export, `entTris`) ar… |
| `uiHooks.axoLines` | 397 | — | the sheets of the lower blocks (a door in building) take the lines through the hook, not through an import of view2d |

### src/blocks/view2d/picking.js (198 строк)

Picking and selection on the plan, grips, box selection

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pickEnt` | 22 | э | (shell 1, views 1) |
| `pickAt` | 39 | э | (drafting 4, commands 2, shell 2, building 1, views 1) |
| `gripsOf` | 52 | — |  |
| `segGrips` | 61 | — | Middle grips of the segments of anything drawn through points (pipes, splines, wires, ducts, tracks…), when the object has only vertex grip… |
| `gripsOf0` | 103 | — |  |
| `gripList` | 115 | в |  |
| `hitGrip` | 121 | э | (shell 1) |
| `inBox` | 135 | — | True when the world point lies in the box r; a box with `turned` is given in the axes of the turned screen |
| `entInside` | 139 | — |  |
| `entCross` | 144 | э | True when the element crosses or lies in the box r ({x0, y0, x1, y1}, plus `turned` for the axes of the turned screen) (drafting 1) |
| `pickingState` | 156 | э | Mutable state of this module that other modules read or change (shell 2, commands 1) |
| `finishBox` | 159 | э | (shell 1) |
| `selChanged` | 194 | э | (shell 10, commands 1, spec 1, view3d 1, views 1) |

### src/blocks/view2d/render.js (2568 строк)

2D renderer of the plan: entities, pens (lineweights), grid, cursor

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dirty` | 120 | э | (shell 13, views 11, drafting 3, view3d 3, commands 2, building 1, checks 1, io 1, network 1) |
| `hexA` | 123 | э | (building 9, electrical 3, finishes 2, hvac 2, plumbing 2, shell 2, drafting 1, heating 1, view3d 1) |
| `blend` | 127 | э | (building 1, plumbing 1) |
| `pathPoly` | 132 | э | (building 17, electrical 6, hvac 6, drafting 5, finishes 5, furniture 5, plumbing 5, commands 1, heating 1, network 1, routing 1, view3d 1, views 1) |
| `strokePrims` | 140 | э | (drafting 4, building 1) |
| `seg` | 163 | э | (building 6, drafting 2, electrical 2, plumbing 2, commands 1, views 1) |
| `captionBox` | 175 | э | Screen box {x0,y0,x1,y1} (px) of a caption drawn with fillText at the screen point s: the measured width of the text in the font (CSS strin… (furniture 4, building 2, electrical 1, plumbing 1) |
| `captionBoxRot` | 197 | э | Screen box of a caption drawn after `translate(s)` + `rotate(rot)` (the text of a wire, a pipe, a curtain rod, a moulding): the bounding bo… (finishes 2, assembly 1, electrical 1, plumbing 1) |
| `textWBox` | 236 | э | Screen box of the label drawn by drawTextW (the same arguments): the notes, sections and dimensions keep their text through it (drafting 2) |
| `drawTextW` | 248 | э | Draws a label in world units; f — font { font, wt, ital } (by default the font of the dimension style: the labels of notes, sections and an… (drafting 3, views 1) |
| `drawOpening` | 271 | э | (building 1, commands 1) |
| `fillPoly` | 307 | э | (building 1) |
| `drawDoorPlan` | 319 | — |  |
| `stopPos` | 375 | э | (view3d 1) |
| `leafColor` | 378 | э | (view3d 1) |
| `drawWinPlan` | 387 | — |  |
| `hatch` | 441 | — |  |
| `drawWallDetail` | 487 | э | The layers of a wall on the plan (hatches, insulation, boards, finishes, studs, zones) inside its outline (commands 1) |
| `drawZonesSafe` | 623 | — |  |
| `devTagSpec` | 641 | э | The caption of a device on the plan (the group number of an electrical device, the system of a ventilation terminal) as one descriptor: tex… (electrical 1) |
| `devTag` | 677 | э | Draws the caption of a device by its descriptor (devTagSpec), in the overlay of the cables (electrical 1) |
| `drawDev` | 690 | э | (commands 1, electrical 1) |
| `wireCaption` | 956 | э | The caption of a cable on the plan (the plain view: group, key, cable, length) on its longest segment: text, screen point, angle, font, shi… (electrical 1) |
| `drawWire` | 983 | э | (commands 1, electrical 1) |
| `offsetLine` | 1028 | э | (finishes 2, drafting 1, view3d 1, views 1) |
| `ductBreakClip` | 1052 | — | A lower duct is drawn with a break where a higher one crosses it: the band of the upper duct (its width plus a gap on each side) is clipped… |
| `ductTop` | 1086 | — | The top of a duct along its run (the highest point of its section) |
| `segSegX` | 1088 | — |  |
| `drawDuctHoles` | 1104 | — | Holes in the walls a duct passes (drilled / cut in a block wall, a framed opening in a framed one): the strip of the channel between the fa… |
| `flexPlanPts` | 1138 | — | The route of a flexible duct on the plan: the 3D path rounded like in the model (flexBuild), projected on the plan |
| `ductVelColor` | 1148 | — | Colour of a duct by the ratio of its velocity to the recommended one (null without a calculation) |
| `drawDuct` | 1152 | э | (commands 1, hvac 1) |
| `drawInst` | 1289 | — | Plan drawing of a catalog object (inst): its hull, the model lines from above, the name, the ports |
| `trackCtx` | 1324 | — | Counts ctx.save()/restore() so that a frame can be put back in order after an element threw in the middle of its drawing |
| `safeDraw` | 1342 | — | Runs the drawing of one element; an exception skips the element (the canvas state is put back) and is reported once per element |
| `drawEnt` | 1359 | э | Draws an element on the plan; an element that cannot be drawn is skipped, the frame goes on (building 8, drafting 6, furniture 4, hvac 4, network 3, commands 2, electrical 2, views 2, heating 1, shell 1) |
| `drawEnt0` | 1363 | — | Draws one element on the plan (the body of drawEnt, without the protection of the frame) |
| `ghostSeg` | 1410 | э | (drafting 5, commands 2, views 1) |
| `drawGrid` | 1424 | — | The grid runs along the axes of the screen: its nodes are the world turned by the screen angle about the origin |
| `drawUCS` | 1481 | — |  |
| `drawModelLines` | 1522 | — | Lines of a catalogue model (its frame) on the plan: one Path2D on screen, segment by segment for exports |
| `glyph` | 1553 | — |  |
| `infLine` | 1642 | э | (drafting 1) |
| `tip` | 1650 | — |  |
| `cur` | 1673 | э | (shell 4, view3d 2, commands 1, drafting 1) |
| `CAD` | 1676 | э | CAD display of the drawing: pens (lineweights by ГОСТ 2.303), LWT on/off, butt caps / mitre joins, no glow and no tinted fills, slanted dra… (drafting 1, io 1) |
| `cadOn` | 1677 | — |  |
| `lwtOn` | 1678 | — |  |
| `lwPx` | 1680 | — | paper lineweight, мм → screen px (model space, like AutoCAD LWDISPLAY: constant on screen) |
| `cadKeep` | 1720 | э | While a text of a chosen font (built-in or Windows by name) is drawn, the CAD display keeps its font and slant: the owner's choice shows on… (drafting 1, electrical 1) |
| `renderHooks` | 1725 | э | Sheet mode registers here (blocks/views/sheet-ui): on() — sheet shown; draw() — paper and viewports; ui() — handles (shell 2, views 1) |
| `renderState` | 1726 | э | (shell 3, io 1) |
| `planElev` | 1737 | — | The elevation of an element for the plan height filter: its axis / bottom above the floor of its level; null — always shown |
| `drawModel` | 1748 | э | (views 2, io 1, shell 1) |
| `entBox` | 1796 | — |  |
| `cullScreen` | 1822 | — |  |
| `drawModel0` | 1857 | — |  |
| `flipMarkOf` | 2093 | — | Where the flip arrows of a selected wall stand (Revit): beside the middle of its outer face (side А), on the outside |
| `drawFlipMark` | 2107 | — | The flip arrows of a selected wall: two arrowheads across the wall at its outer side (a click flips it, pointer.js) |
| `flipMarkHit` | 2139 | э | The selected wall whose flip arrows are under the screen point (the only selected element, no command), or null (shell 1) |
| `drawHover` | 2147 | — | The highlight of the hovered element (drawn in the turned canvas together with the model) |
| `render` | 2168 | э | (shell 2, views 1) |
| `loop` | 2382 | э | (shell 1) |
| `initRender` | 2391 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
| `installCadShim` | 2395 | э | CAD display (pens, narrow slanted font, no translucent fills) on a 2D context; also used for off-screen sheets (views 2) |
| `drawCornerDetail` | 2513 | — | Plan detail of rounded outer corners: GKL segment strips (framed) or the sawn corner with mortar (solid walls) |
| `reportRenderError` | 2552 | — | A failure while drawing the plan is reported once in a while instead of silently leaving the plan half-empty |
| `afterChange(order 10)` | 2568 | — |  |

### src/blocks/view2d/snapping.js (364 строк)

Object snaps and tracking

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `acqTimer` | 18 | э | snapping & tracking (commands 1) |
| `SNAPK_DEF` | 20 | э | snap strength per type: capture radius (px) and priority; small hysteresis so the cursor tears off with little effort (shell 1) |
| `snappingState` | 36 | э | Mutable state of this module that other modules read or change (commands 1, shell 1) |
| `saveSnapK` | 51 | э | (shell 1) |
| `snapCap` | 56 | э | (shell 1) |
| `snapW` | 57 | э | (shell 1) |
| `findSnap` | 59 | — |  |
| `snapHooks` | 220 | э | Extra snap sources (sheets register viewport snapping here) (electrical 2, plumbing 1, shell 1, views 1) |
| `findSnapAt` | 222 | э | Object snap at a point in the current view (used through sheet viewports) (views 1) |
| `trackLines` | 226 | — | Tracking lines and polar angles follow the axes of the screen: a screen angle a is the world direction a − screen angle |
| `trackResolve` | 245 | — |  |
| `resolvePoint` | 265 | э | (shell 1) |
| `segDirsAt` | 300 | — |  |
| `nearSeg` | 314 | — |  |
| `acquire` | 330 | э | (shell 1) |

### src/blocks/view2d/viewport.js (257 строк)

Plan viewport: world ↔ screen, zoom, resize

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `W` | 15 | э | view 2D (views 2, drafting 1) |
| `H` | 16 | э | (views 2, drafting 1) |
| `DPR` | 17 | э | (views 2) |
| `swapWH` | 28 | э | Temporarily replaces the logical canvas size (off-screen rendering of sheets and exports, which are not rotated); returns the previous valu… (views 2, io 1) |
| `winAngSet` | 37 | э | Sets the angle (rad) of a sheet viewport that replaces the screen angle (null — none); returns the previous one (views 3) |
| `viewAng` | 43 | э | The screen angle in effect (rad): the model turned counter-clockwise on the screen (a sheet window: its own angle); 0 on sheets and off-scr… (shell 3, drafting 1) |
| `rotCS` | 52 | — | [cos, sin] of the angle a (cached: w2s is called for every point) |
| `w2s` | 61 | э | World point → screen px (rotated by the screen angle unless the rotation is in the canvas transform) (building 17, drafting 8, electrical 7, views 7, hvac 6, finishes 5, furniture 5, plumbing 4, network 3, commands 2, routing 2, assembly 1, heating 1, shell 1, view3d 1) |
| `s2w` | 70 | э | Screen px → world point (inverse of w2s) (shell 2, views 2, drafting 1, io 1) |
| `toFrame` | 79 | в | A world vector or point seen in the axes of the screen (y up): rotated by the screen angle about the origin |
| `fromFrame` | 86 | э | Inverse of toFrame: a vector given along the screen axes → world (shell 1) |
| `dirToScr` | 93 | в | Unit screen-px direction (y down) of a world direction (the rotation in the canvas transform counts as applied) |
| `rotBegin` | 106 | э | Turns the canvas by the screen angle about the screen centre (model drawing); true when it did (pass to rotEnd) (drafting 1, views 1) |
| `rotEnd` | 117 | э | Ends the rotated drawing started by rotBegin (drafting 1, views 1) |
| `panFrom` | 123 | э | Moves the plan with the pointer: the view as it was at (vx, vy), the pointer shifted by (dsx, dsy) px (shell 1, views 1) |
| `panBy` | 130 | э | Moves the plan by a shift of (dsx, dsy) px along the screen (shell 1) |
| `scrVecToWorld` | 137 | — | World vector of a screen shift (dx, dy px, y down) |
| `rotLevelId` | 147 | — | Id of the level whose plan is open |
| `viewRotSet` | 152 | э | Sets the screen angle (rad) of the open plan and stores it with the level (a view state: no undo step) (shell 1) |
| `viewRotSync` | 159 | э | Takes the screen angle of the open level from the document (level switch, project open); 0 when none is stored (building 1, shell 1) |
| `afterRestore` | 165 | — | undo / redo replace S.x: the live angle is a view and is kept, written back; another level or a project opened is read |
| `resize` | 170 | э | (shell 1, view3d 1) |
| `finitePts` | 180 | — | Finite points of the elements (a broken element — empty body, NaN coordinates — must not break the view) |
| `fitPts` | 198 | — | Centres and scales the plan on the points: the box of the points with a margin, inside the area that the panels floating over the field (ui… |
| `zoomExtents` | 226 | э | Fits the plan to all visible elements of the level (empty plan: the origin at a default scale) (shell 5, io 3, commands 1) |
| `zoomToEnts` | 239 | э | Fits the plan to the given elements (a selection, a group) with a margin; false when they have no points (shell 2, building 1) |
| `zoomAt` | 246 | э | (shell 1) |
| `gridStep` | 255 | в |  |
