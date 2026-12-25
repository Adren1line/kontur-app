# Указатель блока view3d — Вид 3D

Паспорт блока: `src/blocks/view3d/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/view3d/batch.js (411 строк)

Static merge of small meshes for the main 3D view (lod2): many small objects of the same material in one area are drawn as ONE mesh, so that a villa costs hund…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tupOf` | 44 | — | Position, scale and rotation of a node as numbers (what a chunk is built from) |
| `sameTup` | 51 | — | Is the node still as `tupOf` saw it |
| `chainOf` | 69 | — | The nodes from a mesh up to the object of the element (the mesh, its groups, the object), or null when it is not under one |
| `mergeable` | 78 | — | Does the mesh qualify for merging (see the header)? |
| `visibleUp` | 94 | — | Visible with every parent |
| `why` | 99 | — | Why a chunk is not as it was built ('' — it is): 'obj' an object left the scene, 'node' a node is hidden or moved, 'mat' a material or a pa… |
| `valid` | 106 | — | Is a chunk still as it was built? |
| `matKey` | 117 | — | The key of a material in the merge: a number given to the very object |
| `mergeChunk` | 123 | — | Merges the candidates of a chunk into meshes (world coordinates, normals carried over from each piece) |
| `dropChunk` | 205 | — | Frees the merged copies of a chunk |
| `collect` | 215 | — | Gathers the candidates of the whole scene by chunk (a Map chunk key → [candidate]) |
| `buildPass` | 265 | — | Builds (or rebuilds) the chunks that differ from the scene; one pass from a timer |
| `batchStats` | 328 | — | Numbers of the merge for the tests and the diagnostics |
| `batchCheck` | 340 | — | For the diagnostics: [chunk key, items, reason it is not used ('' — used)] of every chunk |
| `batchClear` | 345 | — | Forgets everything built (the merged copies are freed) |
| `batchBegin` | 359 | в | Starts the merged drawing for one frame: the chunks that are still as they were built are shown, their single meshes are put on a layer the… |
| `batchTouch` | 400 | в | The meshes of the object of an element are again as they were built (a door closed by the animation): the next frame asks for a build of it… |
| `batchItems` | 404 | — | The single meshes that are drawn by the merged copies now (a Set), for the tests |

### src/blocks/view3d/build.js (1280 строк)

Builds three.js objects for entities and keeps the 3D scene in sync with the model

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `batchPlain` | 81 | — | Does the view leave the scene as it is (no x-ray, cutaway, section, categories): then batch.js may draw the merged copies |
| `render3Main` | 90 | в |  |
| `renderCats3` | 150 | — |  |
| `hit3` | 178 | э | The first visible hit of the ray through the pointer: what a clipping plane (section «Подрезать 3D», section plane of the camera) or the cu… (mep 2, commands 1) |
| `pick3` | 204 | в |  |
| `key3Base` | 239 | — |  |
| `boxesGroup` | 248 | э | (building 1) |
| `buildSlab3` | 254 | э | 3D model of a slab (XT.slab.build3): extruded outline with holes, cut by CSG where walls of the level below rise through it (building 1) |
| `buildDuct3` | 282 | э | 3D model of a duct (XT.duct.build3): rectangular body or swept round duct, flex, fittings, taps, penetrations (hvac 1) |
| `buildDev3` | 364 | э | 3D model of a device (XT.dev.build3): socket/switch blocks, light fittings, the symbol model (electrical 1) |
| `wirePlain3` | 376 | э | The line a cable route is drawn along when the engineering view is off: the plan points at the cable height, the drops inside the wall to t… (electrical 1) |
| `buildWire3` | 393 | э | 3D model of a cable route (XT.wire.build3): the real route (ceiling, screed, chases) or a plain tube with drops to the boxes (electrical 1) |
| `build3` | 403 | э | (shell 3, views 2, building 1) |
| `sweepProfile` | 421 | э | (finishes 3, hvac 1) |
| `buildDoor3` | 468 | э | (building 1) |
| `doorMove` | 564 | — | The motion of a leaf for the opening animation (open-anim.js): the leaf with everything on it (group l.gid) goes by leafRot, the same funct… |
| `devMeshesGeneric` | 578 | — |  |
| `disposeObj` | 680 | э | (shell 3, views 3, building 1, mep 1) |
| `sync3DSoon` | 688 | э | (shell 1) |
| `sync3D` | 700 | э | (shell 4, views 3, building 1, drafting 1, mep 1, plumbing 1) |
| `sync3DBusy` | 707 | э | True while a sliced pass is still building (shell 1) |
| `sync3DNext` | 715 | — |  |
| `s3Stat` | 732 | э | Timing of the last build (for the bench): slices, the longest one and the sum, ms; byType — ms of build3 per element type (shell 1) |
| `sync3DPass` | 733 | — |  |
| `s3Prog` | 757 | — | Shows the share of the elements of the project passed by the sliced build (the plate appears only when the build lasts) |
| `s3ProgEnd` | 762 | — | Ends the plate of the 3D build |
| `key3At` | 777 | — | key3 of an element, read once per build: the slices of one sliced pass (the same tok, the same docVer) take it from the cache; a new sync3D… |
| `sync3DPass0` | 785 | — | One pass of the 3D build: new and changed elements within the time budget (a part of sync3DPass) |
| `applySel3D` | 908 | э | Materials of the 3D objects by selection, dimmed layers and the on-screen visibility buttons: the selected ones in the selection material,… (views 3, drafting 1, mep 1, view2d 1) |
| `setXray3` | 978 | э | Switches the «Рентген» view of the furniture in the main 3D: the carcass, the fronts and the shelves translucent with thin edges, the hardw… (views 1) |
| `hide3Pause` | 985 | э | Shows everything for a moment (a 3D view for a sheet): hidden objects visible, faded ones in their own material (views 1) |
| `hide3Resume` | 995 | э | Ends hide3Pause: the on-screen visibility buttons act again (views 1) |
| `sceneBox` | 999 | — |  |
| `fitShadow` | 1005 | — |  |
| `camTo` | 1020 | э | (shell 2, io 1) |
| `setView` | 1056 | э | (shell 3, commands 1, drafting 1, electrical 1, hvac 1, mep 1, network 1, spec 1, views 1) |
| `devMeshes` | 1096 | — | 3D model of a device: socket/switch blocks, detailed light fittings, otherwise the generic symbol model |
| `key3Q` | 1116 | — | The key a built 3D object is kept under: key3 and, for the elements with curved surfaces or textures, the surface quality and the version o… |
| `key3` | 1124 | э | Cache key of the 3D model of an element (null = no 3D) (building 1, view2d 1, views 1) |
| `initBuild` | 1131 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
| `afterChange(order 40)` | 1280 | — |  |

### src/blocks/view3d/cutaway.js (385 строк)

3D cutaway (walls between camera and view centre drop to a low stub; columns and beams across the cut are clipped and capped, a beam wholly above the cut is hi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CUTM` | 39 | в |  |
| `CUTH` | 40 | в |  |
| `cutCfg` | 41 | в |  |
| `cutSet` | 45 | э | (views 1) |
| `TOPK` | 61 | в |  |
| `topCfg` | 63 | в | Hidden kinds of the top of the room in 3D (true = hidden) |
| `slabAbove` | 72 | — | Is a slab one over the rooms (not the floor slab of its level): a «Плита потолка» (role 'ceil', whatever its height — it follows the room h… |
| `topKind` | 79 | — | Kind of an element for the «Потолок» switch: roof, finished ceiling, slab over the level, beam (ригель, балка: the type `beam` of every mat… |
| `topLabels` | 87 | в |  |
| `cutPlan` | 104 | — | id → k (height factor) or 'hide' |
| `hideUpperLevels` | 179 | — | «Потолок» for the levels above the current one (3D «все этажи»): their roof, ceilings and slabs are over the rooms of the current level too… |
| `applyCut` | 200 | в |  |
| `cutCaps` | 240 | — | section caps on cut walls (the other cut elements — columns, beams — are capped by the stencil in renderCut): every layer of the wall in it… |
| `renderCut` | 294 | в | two passes: everything except the cut walls, then only the cut walls clipped at the cut height (+ caps) |
| `cutAbove` | 350 | в | picking ignores the invisible upper part of cut walls |
| `cutReset` | 361 | э | (views 1) |
| `cutLabels` | 373 | в |  |

### src/blocks/view3d/section-caps.js (674 строк)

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
| `cull3Stat` | 595 | э | Counters of the last culling pass: how many element objects were hidden of how many; `off` = true turns the culling off (for the tests and… (shell 1) |
| `cullBox` | 597 | — | World box of an object (padded: parts that swing out of it — a door leaf, a drawer — stay inside), cached until its transform or child coun… |
| `cullOutside` | 639 | — | Hides the element objects (children of the scene's top groups: the model root, the extra groups of the views) whose box lies wholly on the… |

### src/blocks/view3d/index.js (95 строк)

Публичный API блока view3d; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/view3d/network-view.js (172 строк)

Network view: highlight engineering networks, x-ray other elements, clipping

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `netKey` | 21 | — |  |
| `isNetEnt` | 26 | э | (building 1, view2d 1) |
| `netShown` | 27 | э | (view2d 2) |
| `ghostMat` | 34 | в |  |
| `setNV` | 46 | э | (shell 3, mep 1, views 1) |
| `applyClip` | 60 | э | The clipping planes of the main 3D window: the section «Подрезать 3D» (`S.x.clip`) and the section plane of the camera the view is from (`V… (drafting 1, mep 1, views 1) |
| `clipFill` | 77 | в | Fill setting of the section caps of the clipped 3D view ('' = by the rule of the view, 'black', 'mat') |
| `xHatch` | 81 | э | (view2d 1) |
| `networkViewState` | 104 | э | Mutable state of this module that other modules read or change (checks 1, shell 1) |
| `xRenderOverlay` | 107 | э | (view2d 1) |
| `defineTools: nv` | 162 | — |  |

### src/blocks/view3d/open-anim-3d.js (303 строк)

The opening animation in the main 3D view (three.js) of the furniture and of the doors: the meshes of the moving groups (userData.grp) get a matrix per frame (…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OA3` | 21 | э | Clock of the animation, ms (the tests replace it to freeze the frames) (shell 1) |
| `mainGroup` | 28 | — | The model of the element id in the main 3D: the one of the scene (a dialog or a picture builds others of the same element), else the last b… |
| `setMat` | 33 | — | The matrix (three.js, row-major set) of a 3×4 affine one; the identity — the object as built |
| `oaHitGrp` | 44 | в | The moving group under a hit of a ray (hit3): of the mesh, or of the triangle of a whole mesh (userData.runs) |
| `piecesOf` | 51 | — | The pieces of a whole mesh by its runs: a mesh for every moving group and one for the static triangles ('' ), with their edge lines |
| `takeApart` | 86 | — | Takes the whole meshes of a model apart (on) or puts them back; the visibility and the materials follow the usual rules of the scene |
| `poseGroup` | 117 | — | Moves the groups of a built model of element `id` to the poses of `now` (force — also the unchanged ones) |
| `pose` | 171 | — | Moves the groups of element `id` in the main 3D to the poses of `now` (force — also the unchanged ones) |
| `oa3Attach` | 185 | э | Registers the model of element e just built (build3) and gives it the state of its animation: a product shown open by the document (cfg.sho… (furniture 3) |
| `kick` | 212 | — | Starts the frame loop (requestAnimationFrame) while some front moves |
| `oa3Groups` | 230 | э | The ids (groups) of the fronts of element id that open (shell 1) |
| `oa3IsOpen` | 235 | э | Whether some front of element id is open (or opening) (shell 1) |
| `setTo` | 240 | — | Sends the groups gids of element id to `to` (0 / 1): animated, at once with prefers-reduced-motion |
| `oa3Toggle` | 255 | э | «Открыть / Закрыть»: all the fronts of element id open, or (all open) close (shell 1) |
| `oa3One` | 261 | э | Opens / closes one front (group gid) of element id (shell 1) |
| `oa3Sweep` | 267 | — | Forgets the state of the animation of elements that are gone |
| `oa3Pose` | 272 | э | Poses the model of id at the time `now` at once (tests) (shell 1) |
| `uiHooks.frontTap` | 277 | — | a tap on a front of the selected product (view3d: pick3) opens or closes it alone |
| `oa3Xray` | 285 | э | «Рентген» of the main 3D (the same switch as in «Показ ▾») (shell 1) |
| `oa3Btns` | 293 | э | Buttons of the properties of a product: «Открыть / Закрыть» (all fronts) and «Рентген» (data-xa = oatoggle / oaxray, see oa3Action) (furniture 3, building 1) |
| `oa3Action` | 298 | э | Action of the buttons oa3Btns() for element e; true when it was one of them (furniture 3, building 1) |

### src/blocks/view3d/open-anim.js (255 строк)

Opening animation of the fronts of case furniture and kitchens (show only: nothing is written into the document)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `oaEase` | 26 | — | Ease-in-out of the progress u in 0…1 |
| `oaReduced` | 32 | э | Whether the person asked the system for less motion (then a front jumps to its end position) (furniture 1) |
| `oaTravel` | 44 | э | Full travel of a drawer of nominal length nl, mm (furniture 3) |
| `oaProbe` | 48 | — | The matrix of a point map (x, y, z) → [x, y, z] that is affine (probed by the origin and the unit vectors) |
| `oaMul` | 58 | — | The product A·B (B is applied first) |
| `oaInv` | 67 | — | The inverse of an affine matrix (null if it is singular) |
| `oaPt` | 93 | — | The point p moved by M |
| `oaIsId` | 101 | э | Whether M is the identity (within 1e-9) (furniture 1) |
| `oaApply` | 106 | э | dst = positions src moved by M (flat xyz arrays of the same length) (furniture 1) |
| `oaApplyDir` | 117 | э | dst = directions src turned by the rotation part of M (the normals of a rigid motion) (furniture 1) |
| `oaRotZ` | 130 | э | A turn by ang (rad) about the vertical axis through (px, py) (furniture 3) |
| `oaRotX` | 136 | э | A turn by a (rad) about the horizontal axis along x through (y = py, z = pz): the flap of a lift (a < 0 opens it up and out) (furniture 1) |
| `oaInnerShare` | 145 | э | Share 0…1 of the travel of an inner drawer (behind a hinged door) at the eased progress u: nothing in the first half (the door opens), then… (furniture 1) |
| `oaShift` | 150 | э | A shift (furniture 3) |
| `oaMatrix` | 158 | э | The world motion matrix of a move for the eased progress u: base · local(u) · local(ref)⁻¹ · base⁻¹ (the pose the model is built at — `mv.r… (furniture 1) |
| `oaSubs` | 176 | э | The secondary groups of the moves (fh6): a move may carry `sub: [{ grp, local }]` — parts that follow the progress of the move by a motion… (furniture 1) |
| `oaState` | 188 | э | The state of the groups of one product: progress 0…1 of each towards its target, in time (furniture 1) |
| `oaStep` | 253 | э | Meshes of the links of a hinge for the progress u, quantized: the key of the pose (the angle in steps of `deg` degrees) so that a viewer re… (furniture 3) |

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

### src/blocks/view3d/quality.js (68 строк)

3D surface quality: automatic by camera distance or fixed

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tqWant` | 22 | в | The surface quality factor wanted now: fixed by the setting, or by the camera distance in «авто» |
| `tqWatch` | 36 | э | After the camera moved: in «авто» the quality follows the distance (a change rebuilds the curved parts of the whole level) (mep 1) |
| `tqLabel` | 47 | — |  |
| `tqCycle` | 55 | в |  |
| `initQuality` | 66 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/view3d/scene.js (1120 строк)

three.js scene, materials, mesh groups, 3D view state

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `V3` | 24 | э | 3D (mep 7, shell 6, views 6, building 3, commands 2, drafting 1) |
| `sceneState` | 38 | э | Mutable state of this module that other modules read or change (shell 6, views 2, commands 1, drafting 1, electrical 1, hvac 1, mep 1, network 1, view2d 1) |
| `is3D` | 43 | э | (shell 2, io 1) |
| `MATC` | 44 | в |  |
| `matFor` | 52 | э | (building 2) |
| `edgeMat` | 76 | э | (building 2) |
| `vertGroups` | 82 | э | Vertices of a triangle soup grouped by position (rounded to 0.1 mm): gid[v] = group of vertex v, n = groups (view2d 1) |
| `faceNormals` | 117 | э | (view2d 1) |
| `smoothNormals` | 139 | э | Smooth normals of a triangle soup: faces meeting at a vertex within ~57° are averaged (either winding) (furniture 1, plumbing 1) |
| `featureEdges` | 191 | э | Feature edges of a triangle soup, as THREE.EdgesGeometry draws them (an edge between faces turned by more than `deg`, and every edge with o… (furniture 1) |
| `v3stub` | 227 | — | A group of raw meshes (no THREE objects): sheets collect the model geometry with it (blocks/views/soft3d) |
| `rawGroup` | 241 | — |  |
| `lodFrame` | 279 | — | Scale of the screen for the level of detail: the size in pixels of a length s (mm) at the distance d (mm) is s·k/d with a perspective camer… |
| `lodReach` | 296 | — | The distance from the camera to the sphere of a part (mm, to its surface) up to which the part is drawn: Infinity when an orthographic came… |
| `lodOk` | 304 | в | False for a near-only / far-only part hidden at the current distance (edges toggles keep it hidden) |
| `spotReach` | 316 | — | Distance (mm, to the sphere of the cell) up to which a stage of a three-stage detail is drawn: s — its size (mm) without the bounds of lodR… |
| `spotSphere` | 321 | — | World sphere {p, r} of the cell of a three-stage detail (userData.lodQ), cached as lodSphere |
| `lodSphere` | 331 | — | World sphere {p, r} of a mesh cell of a group (cached; the objects are rebuilt when they move) |
| `lodApply` | 350 | э | Shows the near or the far parts of every object by their size on the screen (LOD_PX, see above) (views 1) |
| `lazyMore` | 425 | — | After a lodApply that left lazy parts unbuilt (the budget ran out): the next portion after a frame |
| `lazyApply` | 433 | — |  |
| `lazyPart` | 464 | э | Adds a lazy part to a group from meshGroup: gen() returns the positions (smooth shading), c / r — the centre and the radius of the piece (electrical 1) |
| `groupAddMesh` | 481 | э | Adds the result of meshGroup to a THREE group (building 2, electrical 1) |
| `dedupGeometry` | 494 | — | A geometry for the positions of a mesh, shared with the earlier meshes of the same content (a phone: the sockets, spots and fittings of one… |
| `geoRelease` | 525 | в | Gives a geometry back: a shared one is freed when the last mesh using it goes, a plain one at once |
| `dedupStats` | 544 | э | Number of distinct shared geometries and the uses saved by sharing (for the diagnostics and the tests) (shell 1) |
| `xrayMat` | 558 | в | The translucent material of the «Рентген» view for a mesh of colour rgb (0..1): a cold tint of its colour at 0.18, no depth write |
| `keyedGeometry` | 573 | — | The geometry of key k: the one built before while a mesh still uses it (use count raised), else make() (count 1) |
| `keyedStats` | 589 | — | Number of the geometries shared by key and of their uses (the tests of the incremental 3D of the assemblies) |
| `rawMoved` | 595 | — | A raw mesh moved by the column-major 4×4 matrix a (a rotation and a shift: the winding stays) |
| `meshGroup` | 615 | э | THREE group of raw meshes (MB().meshes()): one THREE.Mesh per raw mesh, the feature edges with opts.edges (building 17, electrical 10, hvac 6, finishes 5, furniture 5, network 2, plumbing 2, shell 2, assembly 1, commands 1, heating 1, mep 1, routing 1, views 1) |
| `fitPixelRatio` | 703 | в | Sets the pixel ratio of the main view by the size of the built scene: on a phone a big scene (many triangles) is drawn with a lower ratio,… |
| `v3NavHintOff` | 717 | — | Hides the hint of the navigation of the 3D window (#v3msg) once the user acted with the mouse there; a message of the 3D (an error) stays |
| `init3D` | 721 | э | (views 4) |
| `fitCamProj` | 946 | — | The projection of the 3D window: the aspect of the window and, in the view from a camera of the project (`V3.camView`), its lens — the fiel… |
| `setCamView` | 1015 | э | Switches the 3D window to the view from a camera of the project or back (null) (views 1) |
| `camLocked` | 1033 | в | Is the 3D window in the view from a camera that is locked («Зафиксировать камеру»): the gestures do not move the view |
| `camNavDone` | 1042 | — | The end of a gesture that moved the 3D window: in the view from a camera that is not locked, `V3.camView.onNav` (views/camera.js) writes th… |
| `camShot` | 1060 | э | A picture of the view from a camera exactly `w` × `h` px (PNG data URL): the drawing buffer is set to that size for one frame, the lens is… (views 1) |
| `req3` | 1099 | э | (mep 5, shell 3, views 3, commands 1) |
| `cats3` | 1114 | в |  |

### src/blocks/view3d/surface.js (347 строк)

Materials of the surfaces with a texture: procedural pictures drawn on a canvas (no files, cached by key, light), the finish (matt / semi-matt / gloss — roughn…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SURF` | 13 | в | Caches: textures by the key of the picture, materials by colour + surface, the environment map (one) |
| `rng` | 16 | — | Seeded random generator (mulberry32): the same key gives the same picture |
| `g8` | 27 | — | Grey `rgb(v,v,v)` of a level 0…255 |
| `grain` | 32 | — | Grain: n random dots of grey around `base` on the canvas (wrapping at the edges: the picture tiles without a seam) |
| `drawSurf` | 50 | — | Draws the picture of a kind (a neutral light picture: it is multiplied by the colour of the material) |
| `envMap` | 230 | — | The environment of the reflections: a light room (a bright «window» band, a dark floor), drawn once |
| `texSetup` | 256 | — | Sets a texture to repeat, filtered and decoded as sRGB |
| `surfTexture` | 267 | — | The texture of a spec: procedural (cached by `spec.tex`); an own picture of the project is read through `uiHooks.picGet` (the store of the… |
| `surfMat` | 306 | в | The material of a mesh with a surface: colour × texture, roughness and reflection by the finish (cached) |

### src/blocks/view3d/gl-pool.js (195 строк)

Registry of the WebGL renderers of the page

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `glPhone` | 28 | — | True on a phone (<html data-form="phone") |
| `glRatio` | 40 | э | The pixel ratio for a renderer: the device ratio under a ceiling (views 2) |
| `glSceneRatio` | 52 | в | Pixel ratio of the main view for the size of the scene: a big scene on a phone gets a lower ratio (the canvas buffers and the fill rate shr… |
| `glRegister` | 68 | э | Registers an existing renderer in the pool and hangs the context-loss handlers on its canvas (views 1) |
| `glCreate` | 111 | э | Creates an auxiliary renderer through the pool (shell 2, views 2, electrical 1) |
| `glTouch` | 131 | э | Marks a renderer as in use now (for the ones whose canvas is never shown: sheets, thumbnails) (views 3, shell 1) |
| `glRelease` | 140 | э | Releases a renderer: frees its buffers, drops the context, removes the canvas and tells the owner (shell 1) |
| `shown` | 157 | — | True when the canvas of a renderer is on screen (in the page, not under a hidden window) |
| `glSweep` | 171 | э | One pass of the pool: an auxiliary renderer that has not been on screen or in use for its idle time is released (shell 1) |
| `glStats` | 191 | э | The live contexts of the pool, for the diagnostics and the tests (shell 1) |

### src/blocks/view3d/flow-fx.js (1028 строк)

Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или провода (`FlowPath` блока routing, б…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `flowFxState` | 33 | э | State of the effect: `hl` — the highlight of the path on the selection is on (the master switch: off — no path, no dimming, no glow, no flo… (views 2, shell 1) |
| `flowFxDims` | 81 | — | True when the object of the element `id` must be dimmed because a path is on show and the element is not on it |
| `flowFxBody` | 96 | — | Material of the body of a line of the path on show (a pipe or a cable of `P.ids`), or null for any other element |
| `flowGlowMat` | 147 | — | Shader material of the glow: one per system colour and sprite size, shared by the paths of one build (`sh.mats`) |
| `flowFxLimits` | 189 | — | Sets the shared uniforms of the glow for the renderer that draws it: the largest sprite is below the point size the device can draw (a spri… |
| `rrect` | 203 | — | Draws a rounded rectangle path (the canvas of old Safari has no roundRect) |
| `labelSprite` | 216 | — | Label sprite (two lines) at the point p of the model (mm): dark glass, a thin light frame, a bar of the system colour |
| `release` | 257 | — | Releases the geometries, materials and textures of the objects under `g` (each once) and takes `g` out of its parent |
| `flowFxDispose` | 274 | — | Removes the effect objects (geometry, materials, label textures) from the scene |
| `actOf` | 281 | — | Opaque-ish scalar 0…1 of the load of a path: the program's number (`P.act`) or the middle when it has none |
| `flowGlowBuild` | 289 | — | Builds the glow of a path: a cloud of particles along the axes of its runs, the colour of the system (`glow` in the list of the state keeps… |
| `flowFxBuild` | 341 | — | Builds the effect group of a path: the glow cloud, and (not lite) the labels of the sources and the sinks; in the engineering mode also the… |
| `pointAt` | 382 | — | The point of a run at the distance s from its start (mm, [x, y, z]) |
| `flowGlowMul` | 395 | — | The particle budget factor of a set of paths: 1 while all fit into the budget of the screen (desktop / phone in AR), more when the lines ar… |
| `flowFxParticles` | 402 | э | Number of the particles of the glow on the screen now (all the clouds of the effect) (shell 1) |
| `flowFxTick` | 410 | э | Sets the glow for the time: the bands of light that run along a pipe and the white flashes on a cable (the pulse of a circuit goes from the… (shell 1, views 1) |
| `flowFxFreeze` | 458 | э | Freezes the time of the effect: the bands of the pipes stand at the time `t` (s) and, when `age` is given, every circuit shows its flash at… (shell 1) |
| `flowFxScale` | 475 | — | Keeps the arrows and the labels at a steady size on the screen: scaled by the distance to the camera (the base size is the drawn one, the f… |
| `uiHooks.flowFxScale` | 497 | — |  |
| `flowFxLoop` | 501 | — | Internal frame loop of the 3D window while the glow moves (AR runs its own frames and calls flowFxTick) |
| `simLeg` | 536 | — | The mesh data of the water of one leg a → b of a piece: a prism of the section of a round pipe of the radius r filled to `fill` (0…1) — a l… |
| `flowFxSim` | 585 | э | Shows the layer of a simulation over the scene (null — removes it): the water in the pieces and the marks of the errors (mep 1) |
| `flowFxSimRate` | 644 | э | Sets the factor of the time of the simulation layer: 0 — a pause, 0,5, 1, 4. (mep 1) |
| `flowFxShow` | 652 | э | Shows the path (null — hides it): the glow and the labels over the scene, the rest of the model dimmed (shell 1, views 1) |
| `flowFxSync` | 669 | э | Takes the path from the selection: exactly one pipe or cable route selected shows its line, anything else hides it (shell 1, views 1) |
| `seen` | 682 | — | True when the object of the element is on the screen (not hidden, not turned fully transparent by the layers of AR) |
| `flowFxAll` | 699 | — | Overview of the flows (nothing is selected, the highlight, the overview and the animation are on): the light of every visible network of th… |
| `flowFxOverview` | 746 | э | Turns the overview of all flows on or off (AR: on while the camera view is open) (shell 1, views 1) |
| `flowFxFaultsOf` | 755 | э | Faults of an element from the checks of the project: a pipe or a cable with a remark (warning or error), a «Не подключено» remark of any el… (views 1) |
| `faultKind` | 762 | — | True when the issue `i` of the element `e` is a fault of a network the effect shows |
| `faultCanvas` | 768 | — | Canvas of the fault mark: a red disc with a light ring and a warning triangle, a soft red glow round it |
| `flowFxFaults` | 801 | — | Marks of the faults (AR): a red mark with the warning icon on the place of each fault — a line with no source (from the flow path), a pipe… |
| `flowFxMode` | 904 | э | Sets the viewing mode: 'view' (no flow, the selected path stays lit), 'run' (the flow runs, all networks on show), 'eng' (the flow runs, th… (views 1) |
| `flowFxToggle` | 937 | э | Turns the animation of the flow on or off (the path stays shown); returns the new state (shell 1, views 1) |
| `flowFxSave` | 944 | — | Saves the switches of the effect for this user (a browser without storage just forgets them) |
| `flowFxButtons` | 952 | — | The label of the button of the highlight switch: the state is in the text and in `aria-pressed` |
| `flowFxHighlight` | 968 | э | Turns the highlight of pipes and cables on or off (the master switch; `on` omitted — the other way round) (shell 1, views 1) |
| `flowFxInit` | 995 | — | Takes the saved choice of the user and the system wish for less motion (called once when the module loads) |
| `uiHooks.flowFxDims` | 1026 | — | applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection |
| `uiHooks.flowFxBody` | 1027 | — | → flowFxBody |
| `uiHooks.flowFxSync` | 1028 | — | → flowFxSync |

### src/blocks/view3d/hover-fx.js (69 строк)

Подсветка объекта «под прицелом» (перекрестие AR): материал объекта заменяется светящимся, поверх контура рисуются рёбра без проверки глубины

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `glowMat` | 14 | — | Glowing copy of a material (kept per source material) |
| `isGlow` | 28 | — | True when the material (or every one of an array) is a glowing copy of this module |
| `hoverFxRestore` | 31 | — | Returns every changed mesh to its own material and removes the outlines |
| `hoverFxSet` | 40 | э | Highlights the 3D object of the element `id` (null — nothing); safe to call every frame with the same id (views 2) |
