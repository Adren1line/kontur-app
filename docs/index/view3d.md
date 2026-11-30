# Указатель блока view3d — Вид 3D

Паспорт блока: `src/blocks/view3d/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/view3d/build.js (1221 строк)

Builds three.js objects for entities and keeps the 3D scene in sync with the model

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `render3Main` | 86 | в |  |
| `renderCats3` | 135 | — |  |
| `hit3` | 155 | э | (commands 1) |
| `pick3` | 177 | в |  |
| `key3Base` | 197 | — |  |
| `boxesGroup` | 206 | э | (building 1) |
| `buildSlab3` | 212 | э | 3D model of a slab (XT.slab.build3): extruded outline with holes, cut by CSG where walls of the level below rise through it (building 1) |
| `buildDuct3` | 240 | э | 3D model of a duct (XT.duct.build3): rectangular body or swept round duct, flex, fittings, taps, penetrations (hvac 1) |
| `buildDev3` | 327 | э | 3D model of a device (XT.dev.build3): socket/switch blocks, light fittings, the symbol model (electrical 1) |
| `buildWire3` | 334 | э | 3D model of a cable route (XT.wire.build3): the real route (ceiling, screed, chases) or a plain tube with drops to the boxes (electrical 1) |
| `build3` | 358 | э | (shell 2, views 2, building 1) |
| `sweepProfile` | 376 | э | (finishes 2) |
| `buildDoor3` | 405 | э | (building 1) |
| `buildWin3` | 469 | э | (building 1) |
| `devMeshesGeneric` | 637 | — |  |
| `disposeObj` | 739 | э | (shell 2, views 2, building 1) |
| `sync3DSoon` | 747 | э | (shell 1) |
| `sync3D` | 759 | э | (shell 4, views 2, building 1, drafting 1, plumbing 1) |
| `sync3DBusy` | 766 | э | True while a sliced pass is still building (shell 1) |
| `sync3DNext` | 774 | — |  |
| `s3Stat` | 788 | э | Timing of the last build (for the bench): slices, the longest one and the sum, ms; byType — ms of build3 per element type (shell 1) |
| `sync3DPass` | 789 | — |  |
| `sync3DPass0` | 810 | — | One pass of the 3D build: new and changed elements within the time budget (a part of sync3DPass) |
| `applySel3D` | 914 | э | Materials of the 3D objects by selection, dimmed layers and the on-screen visibility buttons: the selected ones in the selection material,… (views 2, drafting 1, view2d 1) |
| `hide3Pause` | 954 | э | Shows everything for a moment (a 3D view for a sheet): hidden objects visible, faded ones in their own material (views 1) |
| `hide3Resume` | 964 | э | Ends hide3Pause: the on-screen visibility buttons act again (views 1) |
| `sceneBox` | 968 | — |  |
| `fitShadow` | 974 | — |  |
| `camTo` | 989 | э | (shell 2, io 1) |
| `setView` | 1023 | э | (shell 3, commands 1, drafting 1, electrical 1, hvac 1, network 1, spec 1) |
| `devMeshes` | 1060 | — | 3D model of a device: socket/switch blocks, detailed light fittings, otherwise the generic symbol model |
| `key3` | 1074 | э | Cache key of the 3D model of an element (null = no 3D) (building 1, view2d 1, views 1) |
| `initBuild` | 1081 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
| `afterChange(order 40)` | 1221 | — |  |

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

### src/blocks/view3d/index.js (47 строк)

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

### src/blocks/view3d/quality.js (55 строк)

3D surface quality: automatic by camera distance or fixed

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tqWant` | 16 | — |  |
| `tqWatch` | 24 | в |  |
| `tqLabel` | 34 | — |  |
| `tqCycle` | 42 | в |  |
| `initQuality` | 53 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/view3d/scene.js (605 строк)

three.js scene, materials, mesh groups, 3D view state

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `V3` | 21 | э | 3D (shell 6, building 3, views 3, commands 2, drafting 1) |
| `sceneState` | 31 | э | Mutable state of this module that other modules read or change (shell 6, commands 1, drafting 1, electrical 1, hvac 1, network 1, view2d 1, views 1) |
| `is3D` | 36 | э | (shell 2, io 1) |
| `MATC` | 37 | в |  |
| `matFor` | 45 | э | (building 2) |
| `edgeMat` | 69 | э | (building 2) |
| `vertGroups` | 75 | э | Vertices of a triangle soup grouped by position (rounded to 0.1 mm): gid[v] = group of vertex v, n = groups (view2d 1) |
| `faceNormals` | 110 | э | (view2d 1) |
| `smoothNormals` | 132 | э | Smooth normals of a triangle soup: faces meeting at a vertex within ~57° are averaged (either winding) (furniture 1, plumbing 1) |
| `featureEdges` | 184 | — | Feature edges of a triangle soup, as THREE.EdgesGeometry draws them (an edge between faces turned by more than `deg`, and every edge with o… |
| `v3stub` | 220 | — | A group of raw meshes (no THREE objects): sheets collect the model geometry with it (blocks/views/soft3d) |
| `rawGroup` | 234 | — |  |
| `lodOk` | 256 | в | False for a near-only / far-only part hidden at the current distance (edges toggles keep it hidden) |
| `lodApply` | 262 | в | Shows the near or the far parts of every object by its distance to the camera |
| `lazyApply` | 295 | — |  |
| `lazyPart` | 320 | э | Adds a lazy part to a group from meshGroup: gen() returns the positions (smooth shading), c / r — the centre and the radius of the piece (electrical 1) |
| `groupAddMesh` | 337 | э | Adds the result of meshGroup to a THREE group (building 2, electrical 1) |
| `meshGroup` | 341 | э | (building 16, electrical 8, hvac 6, finishes 5, furniture 5, network 2, plumbing 2, shell 2, commands 1, heating 1, routing 1, views 1) |
| `init3D` | 382 | э | (views 2) |
| `req3` | 584 | э | (shell 3, views 2, commands 1) |
| `cats3` | 599 | в |  |

### src/blocks/view3d/flow-fx.js (360 строк)

Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или провода (`FlowPath` блока routing, б…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `flowFxState` | 17 | э | State of the effect: `anim` — arrows move; `path` — the path on show; `external` — somebody else calls `flowFxTick` (AR) (views 2, shell 1) |
| `flowFxDims` | 35 | — | True when the object of the element `id` must be dimmed because a path is on show and the element is not on it |
| `prism` | 41 | — | Adds a prism (a thick segment a–b of radius r) to the position / index arrays of a mesh |
| `labelSprite` | 65 | — | Text label sprite (two lines) at the point p of the model (mm) |
| `flowFxDispose` | 103 | — | Removes the effect objects (geometry, materials, label textures) from the scene |
| `flowFxBuild` | 125 | — | Builds the effect group of a path: the traced line, the arrows, the labels of the sources and the sinks |
| `flowFxTick` | 195 | э | Puts the arrows in place for the time t (seconds): along the runs by the speed of the flow, still when the animation is off (shell 1, views 1) |
| `flowFxScale` | 227 | — | Keeps the arrows and the labels at a steady size on the screen: scaled by the distance to the camera (the base size is the drawn one, the f… |
| `uiHooks.flowFxScale` | 245 | — |  |
| `flowFxLoop` | 247 | — | Internal frame loop of the 3D window while the arrows move (AR runs its own frames and calls flowFxTick) |
| `flowFxShow` | 256 | э | Shows the path (null — hides it): the line, arrows and labels over the scene, the rest of the model dimmed (shell 1, views 1) |
| `flowFxSync` | 272 | э | Takes the path from the selection: exactly one pipe or cable route selected shows its line, anything else hides it (shell 1, views 1) |
| `flowFxAll` | 287 | — | Overview of the flows (nothing is selected, the overview and the animation are on): light lines and arrows on every visible network of the… |
| `flowFxOverview` | 339 | э | Turns the overview of all flows on or off (AR: on while the camera view is open) (views 1) |
| `flowFxToggle` | 345 | э | Turns the animation of the flow on or off (the path stays shown); returns the new state (shell 1, views 1) |
| `uiHooks.flowFxDims` | 359 | — | applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection |
| `uiHooks.flowFxSync` | 360 | — | → flowFxSync |

### src/blocks/view3d/hover-fx.js (68 строк)

Подсветка объекта «под прицелом» (перекрестие AR): материал объекта заменяется светящимся, поверх контура рисуются рёбра без проверки глубины

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `glowMat` | 14 | — | Glowing copy of a material (kept per source material) |
| `isGlow` | 28 | — | True when the material (or every one of an array) is a glowing copy of this module |
| `hoverFxRestore` | 31 | — | Returns every changed mesh to its own material and removes the outlines |
| `hoverFxSet` | 40 | э | Highlights the 3D object of the element `id` (null — nothing); safe to call every frame with the same id (views 2) |
