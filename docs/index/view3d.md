# Указатель блока view3d — Вид 3D

Паспорт блока: `src/blocks/view3d/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/view3d/build.js (1224 строк)

Builds three.js objects for entities and keeps the 3D scene in sync with the model

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `render3Main` | 88 | в |  |
| `renderCats3` | 137 | — |  |
| `hit3` | 157 | э | (commands 1) |
| `pick3` | 179 | в |  |
| `key3Base` | 199 | — |  |
| `boxesGroup` | 208 | э | (building 1) |
| `buildSlab3` | 214 | э | 3D model of a slab (XT.slab.build3): extruded outline with holes, cut by CSG where walls of the level below rise through it (building 1) |
| `buildDuct3` | 242 | э | 3D model of a duct (XT.duct.build3): rectangular body or swept round duct, flex, fittings, taps, penetrations (hvac 1) |
| `buildDev3` | 329 | э | 3D model of a device (XT.dev.build3): socket/switch blocks, light fittings, the symbol model (electrical 1) |
| `buildWire3` | 336 | э | 3D model of a cable route (XT.wire.build3): the real route (ceiling, screed, chases) or a plain tube with drops to the boxes (electrical 1) |
| `build3` | 360 | э | (shell 3, views 2, building 1) |
| `sweepProfile` | 378 | э | (finishes 2) |
| `buildDoor3` | 407 | э | (building 1) |
| `buildWin3` | 471 | э | (building 1) |
| `devMeshesGeneric` | 639 | — |  |
| `disposeObj` | 741 | э | (shell 3, views 2, building 1) |
| `sync3DSoon` | 749 | э | (shell 1) |
| `sync3D` | 761 | э | (shell 4, views 2, building 1, drafting 1, plumbing 1) |
| `sync3DBusy` | 768 | э | True while a sliced pass is still building (shell 1) |
| `sync3DNext` | 776 | — |  |
| `s3Stat` | 790 | э | Timing of the last build (for the bench): slices, the longest one and the sum, ms; byType — ms of build3 per element type (shell 1) |
| `sync3DPass` | 791 | — |  |
| `sync3DPass0` | 812 | — | One pass of the 3D build: new and changed elements within the time budget (a part of sync3DPass) |
| `applySel3D` | 917 | э | Materials of the 3D objects by selection, dimmed layers and the on-screen visibility buttons: the selected ones in the selection material,… (views 2, drafting 1, view2d 1) |
| `hide3Pause` | 957 | э | Shows everything for a moment (a 3D view for a sheet): hidden objects visible, faded ones in their own material (views 1) |
| `hide3Resume` | 967 | э | Ends hide3Pause: the on-screen visibility buttons act again (views 1) |
| `sceneBox` | 971 | — |  |
| `fitShadow` | 977 | — |  |
| `camTo` | 992 | э | (shell 2, io 1) |
| `setView` | 1026 | э | (shell 3, commands 1, drafting 1, electrical 1, hvac 1, network 1, spec 1) |
| `devMeshes` | 1063 | — | 3D model of a device: socket/switch blocks, detailed light fittings, otherwise the generic symbol model |
| `key3` | 1077 | э | Cache key of the 3D model of an element (null = no 3D) (building 1, view2d 1, views 1) |
| `initBuild` | 1084 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
| `afterChange(order 40)` | 1224 | — |  |

### src/blocks/view3d/cutaway.js (337 строк)

3D cutaway (walls between camera and view centre drop to a low stub; columns and beams across the cut are clipped and capped, a beam wholly above the cut is hi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CUTM` | 39 | в |  |
| `CUTH` | 40 | в |  |
| `cutCfg` | 41 | в |  |
| `cutSet` | 45 | э | (views 1) |
| `TOPK` | 61 | в |  |
| `topCfg` | 63 | в | Hidden kinds of the top of the room in 3D (true = hidden) |
| `topKind` | 68 | — | Kind of an element for the «Потолок» switch: roof, finished ceiling, slab over the level (or null) |
| `topLabels` | 74 | в |  |
| `cutPlan` | 87 | — | id → k (height factor) or 'hide' |
| `applyCut` | 156 | в |  |
| `cutCaps` | 195 | — | section caps on cut walls (the other cut elements — columns, beams — are capped by the stencil in renderCut): every layer of the wall in it… |
| `renderCut` | 249 | в | two passes: everything except the cut walls, then only the cut walls clipped at the cut height (+ caps) |
| `cutAbove` | 305 | в | picking ignores the invisible upper part of cut walls |
| `cutReset` | 313 | э | (views 1) |
| `cutLabels` | 325 | в |  |

### src/blocks/view3d/section-caps.js (583 строк)

Section caps for clipped 3D (WebGL): where a clipping plane cuts a solid, the cut is closed with a fill instead of an empty shell

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `capFillRule` | 26 | э | Fill rule of the cut: 'black' for plain 3D views ('v3' — the main 3D view, 'sbox' — the section-box view), 'mat' (by materials of the layer… (views 2) |
| `capColor` | 31 | — | Colour of the cap of a material colour (rgb 0..1): the layer colour, darker |
| `plN` | 40 | — | Normal of a THREE.Plane as an array |
| `boxDist` | 42 | — | Signed distances of the nearest and the farthest corner of a box [x0,y0,z0,x1,y1,z1] from a plane (n, d): [min, max] |
| `capsPlan` | 58 | — | Passes of the capping for items [{ok, fill, box}] (ok — owner key: all items of one owner are one closed solid; box — world box) and planes… |
| `localBox` | 89 | — | Local box of a geometry (cached per geometry) |
| `worldFn` | 104 | — | A function mapping a point of the mesh to the world (matrixWorld; without it the positions of the parents are added) |
| `matRgb` | 124 | — | Colour of a mesh material as rgb 0..1 (sRGB) |
| `ownerOf` | 131 | — | The element object (userData.id / eid) that a mesh belongs to, or null |
| `capItems` | 143 | — | Solid meshes of the scene as capping items: { mesh, ok, fill, box } |
| `cutSegments` | 186 | — | Outline of the cut: segments of the triangles of the meshes with the plane, clipped by the other planes, as a flat array of points |
| `dummyMat` | 247 | — | A placeholder material of proxy meshes (the stencil pass overrides it) |
| `capSolidInfo` | 255 | — | Solidity of a triangle soup made of parts [{ pos, index?, w? |
| `openEdgeCount` | 325 | — | Number of open edges of a triangle soup (see capSolidInfo); 0 = a closed, consistently wound solid |
| `partOf` | 329 | — | The soup of a mesh for capSolidInfo (positions, index, world transform) |
| `capSolidMeshes` | 339 | — | The meshes of an element that may be counted by the stencil, split by winding (pos — outward, neg — inverted): every mesh that is closed it… |
| `stencilMats` | 360 | — | Stencil material pair of a plane: back faces increment, front faces decrement the count, nothing is drawn |
| `quadMat` | 390 | — | Material of the plane quad: drawn where the count is not zero, and clears it |
| `planeQuad` | 408 | — | A quad lying in the plane that just covers the projection of the box (a few centimetres of margin): a huge quad would reach behind the came… |
| `renderCapped` | 446 | — | Renders the scene clipped by `planes` (THREE.Plane[], keep the side the normals point to) and closes the cuts with section caps |
| `renderScene` | 575 | э | Renders the scene; when the renderer has clipping planes, the cuts are capped (see renderCapped), otherwise a plain render (views 1) |

### src/blocks/view3d/index.js (58 строк)

Публичный API блока view3d; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/view3d/network-view.js (161 строк)

Network view: highlight engineering networks, x-ray other elements, clipping

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `netKey` | 21 | — |  |
| `isNetEnt` | 26 | э | (building 1, view2d 1) |
| `netShown` | 27 | э | (view2d 2) |
| `ghostMat` | 34 | в |  |
| `setNV` | 46 | э | (shell 3) |
| `applyClip` | 56 | э | (drafting 1) |
| `clipFill` | 69 | в | Fill setting of the section caps of the clipped 3D view ('' = by the rule of the view, 'black', 'mat') |
| `xHatch` | 73 | э | (view2d 1) |
| `networkViewState` | 96 | э | Mutable state of this module that other modules read or change (checks 1, shell 1) |
| `xRenderOverlay` | 99 | э | (view2d 1) |
| `defineTools: nv` | 151 | — |  |

### src/blocks/view3d/placing.js (365 строк)

Drawing and placing in 3D: points from surfaces or the work plane

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `W3` | 20 | э | (building 1, commands 1, electrical 1, finishes 1) |
| `wpZ` | 21 | — |  |
| `snap3` | 36 | — |  |
| `closestOnLine` | 117 | — |  |
| `closestOnSeg` | 132 | — |  |
| `gen3Pick` | 142 | — |  |
| `mark3` | 214 | — |  |
| `snapLabel` | 278 | — |  |
| `ghost3` | 290 | — |  |
| `clear3pick` | 324 | э | (commands 1) |
| `gen3Move` | 333 | в |  |
| `gen3Click` | 343 | в |  |
| `clearMarks3` | 360 | э | (commands 1) |

### src/blocks/view3d/quality.js (61 строк)

3D surface quality: automatic by camera distance or fixed

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tqWant` | 21 | в | The surface quality factor wanted now: fixed by the setting, or by the camera distance in «авто» |
| `tqWatch` | 30 | в |  |
| `tqLabel` | 40 | — |  |
| `tqCycle` | 48 | в |  |
| `initQuality` | 59 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/view3d/scene.js (697 строк)

three.js scene, materials, mesh groups, 3D view state

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `V3` | 23 | э | 3D (shell 6, building 3, views 3, commands 2, drafting 1) |
| `sceneState` | 33 | э | Mutable state of this module that other modules read or change (shell 6, commands 1, drafting 1, electrical 1, hvac 1, network 1, view2d 1, views 1) |
| `is3D` | 38 | э | (shell 2, io 1) |
| `MATC` | 39 | в |  |
| `matFor` | 47 | э | (building 2) |
| `edgeMat` | 71 | э | (building 2) |
| `vertGroups` | 77 | э | Vertices of a triangle soup grouped by position (rounded to 0.1 mm): gid[v] = group of vertex v, n = groups (view2d 1) |
| `faceNormals` | 112 | э | (view2d 1) |
| `smoothNormals` | 134 | э | Smooth normals of a triangle soup: faces meeting at a vertex within ~57° are averaged (either winding) (furniture 1, plumbing 1) |
| `featureEdges` | 186 | — | Feature edges of a triangle soup, as THREE.EdgesGeometry draws them (an edge between faces turned by more than `deg`, and every edge with o… |
| `v3stub` | 222 | — | A group of raw meshes (no THREE objects): sheets collect the model geometry with it (blocks/views/soft3d) |
| `rawGroup` | 236 | — |  |
| `lodOk` | 258 | в | False for a near-only / far-only part hidden at the current distance (edges toggles keep it hidden) |
| `lodApply` | 264 | в | Shows the near or the far parts of every object by its distance to the camera |
| `lazyApply` | 297 | — |  |
| `lazyPart` | 322 | э | Adds a lazy part to a group from meshGroup: gen() returns the positions (smooth shading), c / r — the centre and the radius of the piece (electrical 1) |
| `groupAddMesh` | 339 | э | Adds the result of meshGroup to a THREE group (building 2, electrical 1) |
| `dedupGeometry` | 352 | — | A geometry for the positions of a mesh, shared with the earlier meshes of the same content (a phone: the sockets, spots and fittings of one… |
| `geoRelease` | 383 | в | Gives a geometry back: a shared one is freed when the last mesh using it goes, a plain one at once |
| `dedupStats` | 399 | э | Number of distinct shared geometries and the uses saved by sharing (for the diagnostics and the tests) (shell 1) |
| `meshGroup` | 409 | э | (building 16, electrical 8, hvac 6, finishes 5, furniture 5, network 2, plumbing 2, shell 2, commands 1, heating 1, routing 1, views 1) |
| `fitPixelRatio` | 456 | в | Sets the pixel ratio of the main view by the size of the built scene: on a phone a big scene (many triangles) is drawn with a lower ratio,… |
| `init3D` | 469 | э | (views 2) |
| `req3` | 676 | э | (shell 3, views 2, commands 1) |
| `cats3` | 691 | в |  |

### src/blocks/view3d/gl-pool.js (195 строк)

Registry of the WebGL renderers of the page

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `glPhone` | 28 | — | True on a phone (<html data-form="phone") |
| `glRatio` | 40 | э | The pixel ratio for a renderer: the device ratio under a ceiling (views 2) |
| `glSceneRatio` | 52 | в | Pixel ratio of the main view for the size of the scene: a big scene on a phone gets a lower ratio (the canvas buffers and the fill rate shr… |
| `glRegister` | 68 | э | Registers an existing renderer in the pool and hangs the context-loss handlers on its canvas (views 1) |
| `glCreate` | 111 | э | Creates an auxiliary renderer through the pool (shell 2, views 2, electrical 1) |
| `glTouch` | 131 | э | Marks a renderer as in use now (for the ones whose canvas is never shown: sheets, thumbnails) (views 2, shell 1) |
| `glRelease` | 140 | э | Releases a renderer: frees its buffers, drops the context, removes the canvas and tells the owner (shell 1) |
| `shown` | 157 | — | True when the canvas of a renderer is on screen (in the page, not under a hidden window) |
| `glSweep` | 171 | э | One pass of the pool: an auxiliary renderer that has not been on screen or in use for its idle time is released (shell 1) |
| `glStats` | 191 | э | The live contexts of the pool, for the diagnostics and the tests (shell 1) |

### src/blocks/view3d/flow-fx.js (737 строк)

Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или провода (`FlowPath` блока routing, б…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `flowFxState` | 27 | э | State of the effect: `anim` — arrows move; `path` — the path on show; `external` — somebody else calls `flowFxTick` (AR) (views 2, shell 1) |
| `flowFxDims` | 57 | — | True when the object of the element `id` must be dimmed because a path is on show and the element is not on it |
| `tube` | 66 | — | Adds a tube piece (a thick segment a–b of radius r, 8 sides) to the arrays of a mesh: positions, ring normals and the uv (u — the distance… |
| `tubeMat` | 148 | — | Shader material of a line: one per system colour / speed class, shared by the paths of one build (`sh.mats`) |
| `rrect` | 178 | — | Draws a rounded rectangle path (the canvas of old Safari has no roundRect) |
| `labelSprite` | 191 | — | Label sprite (two lines) at the point p of the model (mm): dark glass, a thin light frame, a bar of the system colour |
| `release` | 232 | — | Releases the geometries, materials and textures of the objects under `g` (each once) and takes `g` out of its parent |
| `flowFxDispose` | 249 | — | Removes the effect objects (geometry, materials, label textures) from the scene |
| `actOf` | 256 | — | Opaque-ish scalar 0…1 of the load of a path: the program's number (`P.act`) or the middle when it has none |
| `flowFxBuild` | 264 | — | Builds the effect group of a path: the glass pipe / cable, the arrows, and (not lite) the labels of the sources and the sinks; in the engin… |
| `pointAt` | 376 | — | The point of a run at the distance s from its start (mm, [x, y, z]) |
| `flowFxTick` | 386 | э | Puts the arrows in place for the time t (seconds): along the runs by the speed of the flow, still when the animation is off (shell 1, views 1) |
| `flowFxScale` | 422 | — | Keeps the arrows and the labels at a steady size on the screen: scaled by the distance to the camera (the base size is the drawn one, the f… |
| `uiHooks.flowFxScale` | 445 | — |  |
| `flowFxLoop` | 447 | — | Internal frame loop of the 3D window while the arrows move (AR runs its own frames and calls flowFxTick) |
| `flowFxShow` | 456 | э | Shows the path (null — hides it): the line, arrows and labels over the scene, the rest of the model dimmed (shell 1, views 1) |
| `flowFxSync` | 472 | э | Takes the path from the selection: exactly one pipe or cable route selected shows its line, anything else hides it (shell 1, views 1) |
| `seen` | 485 | — | True when the object of the element is on the screen (not hidden, not turned fully transparent by the layers of AR) |
| `flowFxAll` | 502 | — | Overview of the flows (nothing is selected, the overview and the animation are on): light lines and arrows on every visible network of the… |
| `flowFxOverview` | 541 | э | Turns the overview of all flows on or off (AR: on while the camera view is open) (views 1) |
| `flowFxFaultsOf` | 550 | э | Faults of an element from the checks of the project: a pipe or a cable with a remark (warning or error), a «Не подключено» remark of any el… (views 1) |
| `faultKind` | 557 | — | True when the issue `i` of the element `e` is a fault of a network the effect shows |
| `faultCanvas` | 563 | — | Canvas of the fault mark: a red disc with a light ring and a warning triangle, a soft red glow round it |
| `flowFxFaults` | 596 | — | Marks of the faults (AR): a red mark with the warning icon on the place of each fault — a line with no source (from the flow path), a pipe… |
| `flowFxMode` | 699 | э | Sets the viewing mode: 'view' (no flow, the selected path stays lit), 'run' (the flow runs, all networks on show), 'eng' (the flow runs, th… (views 1) |
| `flowFxToggle` | 731 | э | Turns the animation of the flow on or off (the path stays shown); returns the new state (shell 1, views 1) |
| `uiHooks.flowFxDims` | 736 | — | applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection |
| `uiHooks.flowFxSync` | 737 | — | → flowFxSync |

### src/blocks/view3d/hover-fx.js (69 строк)

Подсветка объекта «под прицелом» (перекрестие AR): материал объекта заменяется светящимся, поверх контура рисуются рёбра без проверки глубины

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `glowMat` | 14 | — | Glowing copy of a material (kept per source material) |
| `isGlow` | 28 | — | True when the material (or every one of an array) is a glowing copy of this module |
| `hoverFxRestore` | 31 | — | Returns every changed mesh to its own material and removes the outlines |
| `hoverFxSet` | 40 | э | Highlights the 3D object of the element `id` (null — nothing); safe to call every frame with the same id (views 2) |
