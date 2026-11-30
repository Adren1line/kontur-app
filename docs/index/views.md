# Указатель блока views — Виды и листы

Паспорт блока: `src/blocks/views/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/views/ar/ar-notes.js (425 строк)

Заметки с объекта

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hasState` | 33 | — |  |
| `arNotes` | 34 | — |  |
| `fmtDT` | 38 | — |  |
| `arNoteAdd` | 52 | — | Adds a note at plan point p (mm; z — height) on the current level |
| `arNoteSet` | 73 | — |  |
| `arNoteDel` | 85 | — |  |
| `pill` | 90 | — |  |
| `passF` | 95 | — |  |
| `uiHooks.arNotesPanel` | 103 | — |  |
| `uiHooks.arNoteForm` | 132 | — | The note form of the AR panel: p — the point on the model (mm), e — the object under it, photo — the camera frame taken at the moment of th… |
| `uiHooks.arPanelChange` | 146 | — | The kind of the note changed in the form: the state is asked only for the kinds that have it (a problem, a task) |
| `uiHooks.arPanelClick` | 151 | — |  |
| `uiHooks.arPins` | 182 | — | 3D pins of the notes of the current level (sprites in model coordinates) |
| `calloutText` | 222 | — | The text of a callout: up to 38 characters, a longer one is cut with «…» |
| `calloutPlace` | 229 | — | The top-left corner of a callout bubble (width w, height 18) for the point s: the first place among the candidates that does not touch the… |
| `planShown` | 243 | — | True when the marks of the notes are drawn on the plan: while the list is open, or always by the setting of the list window |
| `uiHooks.planOverlay` | 244 | — |  |
| `arnEsc` | 295 | — |  |
| `openArNotes` | 298 | — |  |
| `arnEnd` | 306 | — | Ends the notes mode: the keyboard hook, the selection and the marks on the plan (the panel hides itself) |
| `closeArNotes` | 312 | — |  |
| `panelWin` | 318 | — | The notes panel: a floating window (openWindow float), built once and refilled by renderList |
| `renderList` | 337 | — |  |
| `uiHooks.openArNotes` | 425 | — | → openArNotes |

### src/blocks/views/ar/ar.js (1730 строк)

Дополненная реальность в браузере телефона, без приложений и сервера

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `arCfg` | 53 | в |  |
| `arAnchors` | 59 | — | The three anchors of the current level, in order A, B, C (or fewer) |
| `XT.arpt` | 62 | — |  |
| `mkArPts` | 107 | — |  |
| `arSolve` | 139 | — | Best similarity transform F ≈ s·R(φ)·M + t of 2D point pairs (Umeyama): { s, phi, tx, ty, rms } |
| `arGeoToPlan` | 176 | — | Plan point (mm) in GPS terms: offset in metres east / north from the geo anchor, turned by the plan north |
| `freshAR` | 189 | — | A clean state of the AR session: every field a session may touch, so that nothing of the previous one survives |
| `resetAR` | 248 | — | Puts every field of the session back to its initial value (the object itself stays: tests and the focus module hold it) |
| `Toff` | 254 | — |  |
| `m3` | 256 | — | Model point (mm, plan) → model in three units (m, Y up), before the calibration |
| `el` | 258 | — |  |
| `arCss` | 264 | — |  |
| `msg` | 348 | — |  |
| `modeBtns` | 352 | — | Lights the button of the viewing mode in the bar and the «Течение» button of the card |
| `setBtns` | 358 | — |  |
| `arCamPause` | 371 | — | Stops the camera of the AR session (the tab is hidden or being left); the session stays open |
| `arCamVis` | 378 | — | The camera follows the visibility of the tab: off while hidden, on again when the AR view is shown |
| `arStart` | 393 | э | Opens AR (shell 1) |
| `noNetsHint` | 570 | — | With the flow on and no network in the project, the arrows have nothing to show: say so (the hint of the free view comes back after a few s… |
| `camReason` | 581 | — | The reason the camera did not start, in words: the refusal, no https, no camera, no API |
| `arRenderer` | 593 | — | The one renderer of the AR view, created on the first entry and kept: a lost context drops it so that the next entry makes a new one |
| `arStop` | 613 | — |  |
| `onResize` | 660 | — |  |
| `arLayout` | 680 | — | Places what floats over the picture: the panels start under the button bar and the status, end above the plaque of the object, the hint sta… |
| `uiHooks.arLayout` | 696 | — | → arLayout |
| `onOri` | 699 | — |  |
| `sensorsBack` | 712 | — | The sensors answered after all: the «do not respond» message goes away, the gyro mode is back |
| `onOriAbs` | 719 | — | Some Android browsers send only the absolute (compass) event: use it if the relative one is silent |
| `startSensor` | 724 | — | Chrome on Android: the orientation sensor API, if the classic event does not come |
| `status` | 746 | — | The state of the camera and the sensors, shown in the corner |
| `askSensors` | 775 | — | Asks the sensors again inside a tap; then waits for the first reading |
| `sensorProbe` | 807 | — | What the browser gives this page: secure context, frame, policy, permissions, a live reading |
| `openSensorCheck` | 903 | — | The check dialog (from the AR screen or the menu): a window on the common frame (openWindow, over the AR view), its rules are in zz-windows… |
| `oriQuat` | 942 | — | Camera quaternion of the phone's back camera from alpha / beta / gamma (Y up, heading arbitrary) |
| `onMotion` | 959 | — |  |
| `moveCam` | 975 | — | Moves the camera in the floor plane: right, forward (metres) by the current heading |
| `startFree` | 992 | — | Starts the free view: the camera stands in the model at the eye height, the joystick walks; picking, notes and the flow work |
| `cancelCalib` | 1015 | — | Leaves the binding without finishing it: back to the previous binding or to the free view |
| `startCalib` | 1030 | — |  |
| `calibText` | 1040 | — |  |
| `floorAtCenter` | 1047 | — | Floor point under the crosshair: WebXR hit, or the ray from the camera to the floor at the eye height |
| `markPoint` | 1054 | — |  |
| `solveCalib` | 1072 | — |  |
| `setWorld` | 1121 | — |  |
| `relocate` | 1129 | — | Quick fix of the position by one anchor (keeps the turn): aim at it and press |
| `startXR` | 1147 | — |  |
| `toggleGps` | 1197 | — |  |
| `arLoop` | 1234 | — |  |
| `arGrpOf` | 1292 | — |  |
| `applyLayerOps` | 1296 | — |  |
| `restoreLayerOps` | 1336 | — |  |
| `layersPanel` | 1346 | — |  |
| `morePanel` | 1363 | — |  |
| `infoCard` | 1379 | — |  |
| `showPanel` | 1405 | — |  |
| `isFx` | 1423 | — | True for the objects of the path / hover effects (they are not part of the model, a ray passes through) |
| `arPickAt` | 1427 | — |  |
| `arPick` | 1461 | — | Selects the element under the crosshair (nothing there — clears the selection), then shows its path and refreshes the layers |
| `arNoteHere` | 1472 | — | Starts a note at the surface point under the crosshair: the object, the point and the camera frame go into the form |
| `arShot` | 1483 | — | Snapshot of the camera and the model (JPEG, ≤ 720 px) for a note |
| `arState` | 1504 | э | The live AR session object (tests and the focus module read it; nothing outside the block writes to it) (shell 1) |
| `bindUi` | 1507 | — |  |
| `toggle` | 1665 | — |  |
| `uiHooks.arRefreshPanel` | 1674 | — |  |
| `uiHooks.arShowPanel` | 1679 | — |  |
| `uiHooks.arMsg` | 1683 | — | → msg |
| `uiHooks.arSensorCheck` | 1684 | — |  |
| `defineTools: flow` | 1688 | — | Течение: анимация потока по подсвеченному пути трубы или провода (вкл / выкл) |
| `defineTools: arpt` | 1700 | — | Точки привязки AR: три точки на полу (A, B, C) для совмещения модели с объектом через камеру |
| `defineTools: ar` | 1705 | — | Дополненная реальность: модель поверх камеры телефона |

### src/blocks/views/sbox-view.js (361 строк)

«3D-вид с секущим кубом» — обычный (не инженерный) 3D-вид как в Revit: модель внутри секущего куба, тонировка материалов с чёрными кромками или «скрытые линии»…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sbFast` | 21 | — | While the view is turned / zoomed frames are quick; the full picture follows a pause |
| `sbItem` | 27 | — | The pseudo viewport of a section-box view (the same object a sheet viewport made from it would have) |
| `sbBox` | 50 | — | The box of the section cube (model mm) for fitting the camera |
| `sbRender` | 61 | — | Renders the model inside the box into an off-screen canvas (cached by version, direction, zoom, size) |
| `sbPreview` | 168 | — | Draws the preview of a section-box view into the dialog canvas, with the view cube |
| `bindSb` | 203 | — |  |
| `uiHooks.sbPreview` | 308 | — | → sbPreview |
| `uiHooks.sbReset` | 310 | — | The dialog asks for a fresh render (e.g. after a layer switch) |
| `sheetCubeRect` | 317 | — | Screen rect of the cube for the selected camera viewport (px) or null |
| `vpDir` | 325 | — |  |
| `sheetCubeDraw` | 326 | — |  |
| `sheetCubeClick` | 337 | — | Click on the cube of a selected sheet viewport: turns the view, keeps the scale, recentres |
| `sheetCubeHover` | 350 | — |  |
| `uiHooks.sheetCube` | 361 | — |  |

### src/blocks/views/schemes.js (150 строк)

Generated schemes for sheets: the single-line diagram of the apartment panel (input, main switch, meter, surge protection, fire RCD, the bus, every group with…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `t` | 13 | — |  |
| `l` | 15 | — |  |
| `r` | 17 | — |  |
| `qf` | 20 | — | circuit breaker on a vertical line at x from y to y + 10: contact with a cross |
| `rcd` | 29 | — |  |
| `elecSchemeSvg` | 33 | э | Single-line diagram of the panel as SVG (mm) (electrical 1) |

### src/blocks/views/sheet-model.js (261 строк)

Project sheets (раздел «Проект»): the template (format, orientation, frame, title block per ГОСТ Р 21.101 form 3, short form for the following sheets, studio b…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SH_FMT` | 14 | в |  |
| `SH_STAMP` | 21 | в |  |
| `SH_STAGE` | 28 | в |  |
| `SH_STYLE` | 29 | в |  |
| `SH_CAM` | 36 | в |  |
| `defTpl` | 48 | — | Default template of the project |
| `proj` | 69 | э | (samples 3, io 2, shell 1) |
| `shById` | 79 | — |  |
| `shCur` | 80 | э | (shell 1) |
| `shSize` | 82 | э | Sheet size, mm [w, h] (landscape: the long side horizontal) (io 1) |
| `shIndex` | 88 | в |  |
| `addSheet` | 89 | э | (samples 3, hvac 1) |
| `itemById` | 96 | в |  |
| `newItemId` | 99 | в |  |
| `shInner` | 104 | э | The drawable area inside the frame: [x0, y0, x1, y1] (ГОСТ: 20 mm on the left, 5 elsewhere) (hvac 1) |
| `vpN` | 110 | в |  |
| `vpAng` | 112 | в | The window angle of a viewport (rad): the content turned counter-clockwise on the paper about the window centre; 0 — none |
| `vpPC` | 114 | в | Centre of the window of a viewport on the paper (the centre of its box) |
| `turnP` | 118 | в | The vector p turned counter-clockwise by the angle a (rad) about the origin |
| `m2p` | 125 | в | model → paper for a plan viewport |
| `p2m` | 131 | в |  |
| `vpModelView` | 141 | в | The model view (x, y, k) that shows the viewport where it is on the paper view pv: the view point is the model point that lies under the ce… |
| `paperFromModelView` | 148 | — | The paper view that shows the model view mv through the viewport (the inverse of vpModelView) |
| `vpPoly` | 157 | в | The contour of a viewport (points on the paper, mm) or null for the usual rectangular window |
| `polyBox` | 159 | в | Box [x0, y0, x1, y1] of points |
| `vpHas` | 173 | в | True when the paper point p is inside the window of the viewport (its contour, else its rectangle) |
| `effVer` | 190 | в | document version without those bumps — the cache key of sheet rasters and 3D geometry |
| `withLv` | 192 | э | Runs fn on the entities of level id (levels.withLevel), not counting its version bumps as edits (io 2) |
| `lvName` | 200 | в |  |
| `groupOfLayer` | 204 | — |  |
| `applyVpLayers` | 209 | в | Applies the layer states of a viewport (by discipline groups); returns a restore function |
| `VP_PRESET` | 241 | э | (drafting 1) |
| `VP_PRESET_N` | 251 | э | (drafting 1) |

### src/blocks/views/mf-iso.js (313 строк)

The output graphic of a collector node on a sheet: an isometric picture of the node in the style of the manufacturers' assembly drawings (white background, thi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mfIsoState` | 23 | э | Hooks set by the shell: build(e, mode) — the model of the node (plumbing: mfIsoModel) (shell 1) |
| `mfIsoMarkup` | 25 | — | Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint |
| `mfIsoHash` | 28 | — | A short hash of a string (the key of the picture cache) |
| `mfIsoRaw` | 34 | — | Triangles of the parts as raw meshes of soft3d, the parts of the group `exp` shifted by the vector d in the world (the copies of the arrays) |
| `mfIsoBox` | 56 | — | The screen box [x0, y0, x1, y1] (mm of the paper at the scale 1, from the target) of the meshes of the parts (a filter on the part), by the… |
| `mfIsoAnchor` | 80 | — | The anchor of the callout of a part (screen mm at the scale 1): a point of its surface nearest to the viewer, in the middle of the near thi… |
| `mfIsoWrap` | 111 | — | The words of a text wrapped to lines of at most n characters |
| `mfIsoBubbles` | 124 | — | The bubbles of the callouts moved apart (anchors a: [{ x, y, ax, ay, no }] in mm of the picture box) and kept inside the box |
| `mfIsoDrawing` | 170 | э | The drawing of a collector node (a node of version 2) as { svg, w, h } in mm, or null without the browser canvas (shell 1) |
| `mfIsoTable` | 281 | — | The table of positions in `cols` columns of the width cw mm (the rows go down the columns): { h (height, mm), svg(x, y) (the markup at the… |

### src/blocks/views/sheet-render.js (1027 строк)

Drawing of a sheet into the current 2D context, paper coordinates through the plan view (sheet mode): the paper, frame and title block, plan viewports (the mod…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SHT` | 47 | э | Sheet runtime state (not saved): on, the paper view, the active viewport (model space of a plan: ms; any window entered by a double click:… (io 1, shell 1) |
| `sp` | 59 | — |  |
| `px` | 60 | — |  |
| `L` | 61 | — |  |
| `R` | 70 | — |  |
| `T` | 76 | — |  |
| `drawFrame` | 100 | — |  |
| `drawCustomStamp` | 139 | — | User-made title block (blocks/views/stamp-editor) |
| `gost3` | 152 | — |  |
| `gost3short` | 203 | — |  |
| `studio` | 224 | — |  |
| `scalesOf` | 238 | — |  |
| `vpTitle` | 244 | в |  |
| `drawTitle` | 251 | — |  |
| `polyPath` | 266 | — | Path of a closed contour of paper points (mm) in the current context |
| `screenRect` | 275 | — |  |
| `layKey` | 280 | — |  |
| `drawPlanVp` | 290 | — | Draws a plan viewport directly into the current context (clip to its rectangle) |
| `zoomBusy` | 340 | — | While the paper is being zoomed the cached images are only scaled; they are redrawn after a pause |
| `planRaster` | 343 | — | Plan viewport cached as an image (null — too big at this zoom: draw directly) |
| `camFill` | 392 | в | Fill of the section caps of a camera viewport ('black' \| 'mat'): its own setting, else the rule of the source view kind |
| `camClip` | 401 | в | camera viewports |
| `camGeo` | 447 | э | (shell 1) |
| `fitGeo` | 468 | — | What to fit the camera to: the box of a view3 region (not the whole model), else the geometry |
| `fitExtents` | 491 | — | What an orthographic view cut by planes (a section) really shows: { tgt, ex, ey } of the cut geometry, to fit the camera to it and not to t… |
| `camFor` | 499 | в | The camera of a camera viewport (fitted to the geometry G first when it is not yet or «fit» is asked) |
| `camContentSize` | 518 | в | Model size (mm) the camera viewport must show: the width and height of the fitted geometry in the view plane (null for a perspective one) |
| `camRasterX` | 531 | э | (shell 1) |
| `camRaster` | 532 | — |  |
| `turnedBox` | 570 | — | Size [w, h] (mm) of the box that covers the window of a viewport turned by its angle |
| `camToPaper` | 577 | в | Projects a world point of a camera viewport to paper coords (the window angle of the viewport is applied) |
| `dim3Geo` | 585 | в | Geometry of a 3D dimension: points of the dimension line and the value |
| `drawDims3` | 605 | — |  |
| `vent3Anchor` | 652 | — | Leaders of the ventilation elements on a 3D / axonometric viewport (it.src.tags): from a point of the element to a shelf with the text take… |
| `drawVentTags` | 672 | — |  |
| `drawCamVp` | 724 | — |  |
| `camSnaps` | 786 | э | Snap points of a camera viewport in paper coords: [{p, w (world), k}] (shell 1) |
| `imgSvg` | 799 | в |  |
| `imgOf` | 837 | в | The picture of an inserted drawing (cached by its source and the document version): { w, h, img, ok, .. |
| `imgWin` | 861 | в | Where an inserted drawing sits in its window: z — paper mm per drawing mm, (cx, cy) — the drawing point (mm, y down) at the window centre |
| `drawImgItem` | 869 | — |  |
| `specRows` | 900 | — |  |
| `drawSpec` | 915 | — |  |
| `drawSheet` | 963 | э | Draws the sheet into the current context with the current view as the paper view (io 1) |
| `drawSheet0` | 973 | — | The sheet drawing itself (drawSheet wraps it so that the paper is drawn without the angle of an active window) |

### src/blocks/views/sheet-ui.js (2085 строк)

Раздел «Проект»: sheet mode in the main canvas

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sheetMode` | 114 | — |  |
| `fitSheet` | 144 | — |  |
| `goSheet` | 153 | э | (shell 1) |
| `enterMS` | 167 | э | Enters the window of a viewport (a double click): a plan — its model space (the model is edited and dimensioned through the viewport); a ca… (shell 1) |
| `exitMS` | 200 | э | Leaves the active window (the paper view is where it was; the new place of the content is kept in the viewport) (shell 1) |
| `paperView` | 225 | — |  |
| `renderTabs` | 232 | — |  |
| `winPath` | 357 | — | The path of the window of a viewport (its contour or rectangle) in screen px, for strokes and for dimming the rest |
| `lockMark` | 374 | — | The lock icon of a locked view at its corner s (screen px; it is not printed) |
| `vpDirOf` | 389 | — | View direction of a camera viewport |
| `handles` | 391 | — | Handles of a viewport on the paper: the corners and sides of the frame, or the vertices of a contour: [x, y, key] |
| `itemAt` | 405 | — |  |
| `uiHooks.sheetDown` | 416 | — |  |
| `uiHooks.sheetMove` | 474 | — |  |
| `uiHooks.sheetUp` | 538 | — |  |
| `uiHooks.sheetDbl` | 548 | — |  |
| `uiHooks.sheetEsc` | 567 | — |  |
| `uiHooks.sheetDel` | 581 | — |  |
| `freeSpot` | 595 | — |  |
| `levelBox` | 605 | — | Box { x0, y0, x1, y1 } of the building elements of a level (a default box when it has none) |
| `addPlanVp` | 624 | э | (hvac 1, shell 1) |
| `arrangePlans` | 660 | — | Plans of a sheet (not locked) in a row or a column at the largest common standard scale that fits |
| `fitCamFrame` | 713 | — | Sizes the frame of a camera viewport by its content: the smallest standard scale (not below `minN`) at which the whole view fits the sheet,… |
| `addCamVp` | 735 | э | (hvac 1, shell 1) |
| `uiHooks.viewToSheet` | 789 | — | «На лист» from the views dialog: onto the current sheet (a new one if there are none), then show it |
| `addViewVp` | 815 | э | Any project view (менеджер «Проектные виды») onto the sheet: the plan with its scale and layers, a node in a round frame with the wall laye… (shell 1) |
| `addImg` | 852 | э | (samples 2, shell 1) |
| `addMfIsoSheet` | 882 | э | A new sheet «Коллекторный узел — изометрия» (A3, landscape) with the output graphic of the collector node id: mode 'asm' (assembly) or 'exp… (shell 1) |
| `mfIsoToSheet` | 897 | э | «На лист» of a collector node: one undo step (the node must be of version 2: the caller migrates it); goes to the new sheet (shell 1) |
| `addSpec` | 911 | э | (shell 1) |
| `addFurnSet` | 930 | — | Furniture / kitchen drawing set: one sheet per page (the pages carry their own frame) |
| `addStarterSet` | 950 | э | A starter set: general plan, furniture, electrics, plumbing, heating, 3D (samples 3, shell 1) |
| `dim3Plane` | 968 | — |  |
| `dim3Off` | 982 | — |  |
| `dim3Make` | 1001 | — | A 3D dimension from two model points; the measuring mode follows the axis when the points are aligned |
| `camSnapsCached` | 1017 | — |  |
| `uiHooks.annAdd` | 1075 | — | Dimensions drawn on paper over a viewport belong to it: plan — in model coordinates, 3D — as a 3D dimension |
| `vpAnn` | 1108 | — | annotation scale of a viewport (its own or the viewport scale) |
| `mkDim3` | 1110 | э | (shell 1) |
| `mkVpRect` | 1252 | — |  |
| `defineTools: shvp` | 1295 | — | План на лист (рамкой) |
| `defineTools: sh3d` | 1305 | — | 3D-вид / разрез на лист |
| `defineTools: dim3` | 1315 | — | Размер в 3D-виде |
| `sheetCanvas` | 1329 | э | Renders a sheet to a canvas, px per mm (shell 1) |
| `sheetFileName` | 1365 | — |  |
| `sheetPNG` | 1369 | — |  |
| `setHTML` | 1373 | — |  |
| `sheetsPrint` | 1384 | — |  |
| `sheetsHTML` | 1408 | э | (shell 1) |
| `selS` | 1416 | — |  |
| `fl` | 1418 | — |  |
| `drawingSources` | 1419 | — |  |
| `camSources` | 1434 | — |  |
| `itemPanel` | 1440 | — |  |
| `specSections` | 1555 | — |  |
| `sheetPanel` | 1558 | — |  |
| `bindPanel` | 1615 | — |  |
| `renderPanel` | 1895 | — |  |
| `uiHooks.wsPanel` | 1901 | — |  |
| `openTpl` | 1907 | — |  |
| `uiHooks.wsSet` | 1976 | — | Workspace switch: sheet mode follows the «Проект» workspace |
| `openDimStyle` | 1985 | — | Opens the «Стиль размеров» window: sizes of the dimension text, ticks and extension lines on a sheet, arrow type, rounding and units |
| `uiHooks.dimStyle` | 2034 | — | → openDimStyle |
| `shortHead` | 2066 | — |  |
| `sheetShort` | 2072 | — |  |

### src/blocks/views/sheet-win.js (380 строк)

Windows of sheet viewports «as in AutoCAD»: the content of a viewport (a plan, a camera view, an inserted drawing) has a centre, a scale and an angle that are…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `VP_SCALES` | 21 | в | Standard scales of a window (1:N) in the list of the view panel |
| `r2` | 27 | — | Rounds to 0.01 |
| `r3` | 29 | — | Rounds to 0.001 |
| `r6` | 31 | — | Rounds to 1e-6 |
| `winCur` | 34 | в | The viewport whose window is active (entered by a double click), or null |
| `winKind` | 39 | в | Kind of the window of a viewport: 'plan', 'cam' (camera view), 'img' (inserted drawing), null — not a view |
| `winBase` | 46 | в | The camera base of the active window (null for a plan or a drawing) |
| `lockHint` | 48 | — | Says that the content of a locked view cannot be changed (not more often than once in two seconds) |
| `winLink` | 56 | в | Links that sheet-ui sets (the module of the sheet UI imports this one): levelBox(lv) — the box of the building elements of a level |
| `camFl` | 60 | — | Focal length (paper mm) of a perspective camera viewport |
| `camN` | 62 | — | Scale of a camera viewport: 1:N for the ortho camera, model mm per paper mm at the target for the perspective one |
| `camBase` | 64 | — | The camera base of a camera viewport (fitted when it is not yet): target and the screen axes, to shift by (x, y) |
| `winInfo` | 74 | в | Where the content of the viewport is: { cm — the content point at the window centre (plan: model mm; camera: the shift in the screen plane… |
| `winApply` | 91 | — | Writes the centre cm and the scale N of the content into the viewport (info.base — the camera base) |
| `winView` | 111 | — | The model (content) view {x, y, k} that shows the window on the paper view pv: the content point under the view centre |
| `winPaper` | 117 | в | The paper view that shows the content view mv through the window (the inverse of winView) |
| `winTouch` | 125 | — | Takes the one undo step of the stay (before the first change) and marks the data as changed |
| `winSyncView` | 133 | — | Puts the content view of the active window right for the fixed paper view (after a change of the window data) |
| `winOpen` | 138 | в | Opens the window of a viewport: the paper view stays as in SHT.pv, `view` becomes the content view |
| `winClose` | 147 | в | Closes the active window; returns the paper view to go back to (the paper is where it was) |
| `winCommit` | 158 | в | Commits the changes of the window that was closed: one change of the document (one undo step was taken before) |
| `afterRestore` | 164 | — | undo / redo replace the document: the next change of the window needs a new undo step |
| `winSync` | 172 | — | The view was zoomed or panned by the wheel, the middle button or a gesture (view2d calls it): the window takes the new centre and scale, th… |
| `winScaleSet` | 193 | в | Scale 1:N of the content of the window (about the window centre); false for a locked view |
| `winFit` | 205 | в | Fits the content into the window: a plan — the level (a standard scale) or the points pts (a free scale); a camera — the model; a drawing —… |
| `winRotApply` | 241 | в | Sets the angle (rad) of the content of a viewport: 0 removes it |
| `winRotGet` | 248 | э | The angle (rad) of the active window (ПОВОРОТЭКРАНА inside a window reads it), null when no window is active (shell 2) |
| `winRotSet` | 253 | э | ПОВОРОТЭКРАНА inside an active window: turns its content by a (rad); false when no window is active (shell 1) |
| `winFitHook` | 268 | — | «Показать всё» / «Показать выделенное» inside an active window (view2d calls it): true when the window took it |
| `uiHooks.vpView` | 280 | — | → winSync |
| `uiHooks.vpFit` | 281 | — | → winFitHook |
| `uiHooks.vpActive` | 282 | — |  |
| `orbitDir` | 286 | — | The new view direction of a camera dragged by (dx, dy) px from the direction f0: yaw about the vertical, then pitch |
| `winDown` | 303 | в | Left button inside the active window of a camera or a drawing: starts the orbit (camera) or the pan (drawing) |
| `winDrag` | 317 | в | A move of such a drag; true when the drag is a window drag |
| `keepStart` | 340 | в | Remembers the content of the viewport before its frame is edited (a camera is fitted first, so that it stays) |
| `keepEnd` | 345 | в | After the frame is edited: the content gets the shift of the window centre, so that it does not move on the paper |
| `boxFromPoly` | 353 | в | Takes the box of the contour as the frame of the viewport |
| `winContour` | 360 | в | Gives the viewport a window of a complex shape (a polygon of paper points, ≥ 3); the content stays where it is |
| `winRect` | 367 | в | Returns the usual rectangular window (the frame stays as the box of the contour was) |
| `polyHandles` | 371 | в | Vertices (and the mid-edge points for adding a vertex) of the contour as handles: [x, y, key] |

### src/blocks/views/sheet-win-ui.js (212 строк)

Interface of the windows of sheet viewports: the rows of the view panel (scale from the list or a free one, angle, lock, «Войти», «Вписать», «Контур», «Прямоуг…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `opts` | 22 | — | HTML of one select: options [value, label], the selected value, extra attributes |
| `scaleOf` | 29 | — | The scale N (1:N) of the content of a viewport's window, null when it has none (a lost source) |
| `winPanelHTML` | 37 | в | Rows of the view panel for a viewport or a drawing: the scale (from the list or a free number, without a scale for a perspective camera), t… |
| `winPanelBind` | 60 | в | Binds the rows of winPanelHTML inside el |
| `winUi` | 96 | в | Hooks that sheet-ui registers: redraw of the side panel |
| `viewAt` | 100 | — | The view (viewport or drawing) under a paper point |
| `closedAt` | 107 | — | A closed polyline-like element of the sheet (≥ 3 points) picked at a paper point, else null |
| `mkVpClip` | 115 | — | Command ВИДКОНТУР: the window of a view gets a complex shape |
| `mkVpClipFor` | 194 | в | The command for the panel button «Контур»: the viewport it is given (or the selected one) is the target |
| `defineTools: shclip` | 198 | — | Контур вида: окно сложной формы по замкнутой полилинии листа или по точкам |

### src/blocks/views/soft3d.js (1453 строк)

Software renderer of the model for sheet viewports (sections, elevations, 3D views): the geometry is collected as raw meshes from the element builders (view3d/…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `eulerM` | 36 | — |  |
| `xfOf` | 56 | — |  |
| `flatten` | 73 | — | Flattens what a builder returned (raw groups, arrays of raw meshes, THREE objects) into [{pos, color, op}] in world coords |
| `slabRaw` | 119 | — |  |
| `entMeshes` | 131 | — |  |
| `entTris` | 159 | э | World triangles of one element: [{pos: Float32Array (xyz × 3 per triangle), color: [r,g,b] 0…1}] — the 3D export (io 2, view2d 1) |
| `colRGB` | 175 | — |  |
| `geoVer` | 187 | э | (shell 1) |
| `soft3dGeo` | 216 | в |  |
| `v3` | 472 | в |  |
| `camOf` | 485 | в | Camera of a viewport: dir — view direction, tgt — point in the centre, N — scale 1:N (ortho), persp — perspective with fov (deg); returns b… |
| `camFit` | 532 | в | Fits the camera to the geometry: centre and, if wanted, the largest standard scale that fits w×h mm (rot — the window is turned by this ang… |
| `clipPoly` | 553 | — |  |
| `triRGBA` | 574 | — | Fill colour of triangle t in a style: [r, g, b, alpha 0…1] |
| `zbufRender` | 596 | — | Z-buffer rasteriser of the collected triangles (ss — supersampling): faces with a depth test, then feature edges, silhouettes and clipped e… |
| `partPlanes` | 803 | — | Planes of clip that cut the box b (8 numbers from PR at i): null — the box is outside one of them |
| `camExtents` | 828 | в | Extents of what the camera will show: the geometry cut by the clip planes (section, cube), projected on the view plane of an orthographic c… |
| `partOnScreen` | 892 | — | Is the part box on screen (ortho cameras; perspective — always) |
| `soft3dPaint` | 914 | в | Paints the geometry to a 2D context: the viewport is w×h mm, k px per mm, the camera cam (camOf), clip — planes [{n, d, cut, cap}] (keep n·… |
| `s3ClipSeg` | 1259 | — | Part of the segment a–b inside all planes (n·v + d ≥ 0), or null |
| `drawCaps` | 1276 | — | Fills the cut surfaces: segments per plane and part are chained into loops and filled (even–odd) |
| `soft3dSnaps` | 1445 | в | Snap points of the geometry in viewport paper coords (from the centre): [x, y, depth, world, kind] |

### src/blocks/views/stamp-editor.js (270 строк)

User-made title block (штамп): a set of cells {x, y, w, h, t, sz, al, b, lw} in millimetres from the lower-left corner of the stamp, with field tokens in the t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `stampText` | 31 | в |  |
| `SC_` | 57 | — |  |
| `stampPreset` | 58 | — |  |
| `customStamp` | 114 | в |  |
| `stampSvg` | 121 | — |  |
| `openStampEditor` | 142 | в |  |

### src/blocks/views/node.js (132 строк)

Node views: wall build-up at large scale

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `nodePieLabels` | 16 | в |  |
| `mkElev` | 83 | — |  |
| `defineTools: elev` | 123 | — | Развёртка стены |
| `nodeState` | 130 | э | Mutable state of this module that other modules read or change (view2d 1) |

### src/blocks/views/pie3d.js (537 строк)

Wall "pie" in 3D and layered walls for views

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `make3View` | 50 | в | A small orbit 3D view in `host` (wall pie, section box) on its own renderer taken from the GL pool: when the host is hidden for long the co… |
| `partsList` | 146 | в |  |
| `explodeGroup` | 161 | — |  |
| `wallPie3D` | 180 | — |  |
| `renderPie3D` | 302 | э | (shell 1) |
| `pieVis` | 339 | — |  |
| `wallLayers3D` | 376 | в |  |
| `partsOf` | 492 | в |  |
| `clipKeep` | 518 | — | Clips a polygon (array points) by half-planes { q, n }: keeps the side n points to, for all of them |

### src/blocks/views/view3-entities.js (367 строк)

View entities: horizontal and complex sections, 3D boxes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `V3K` | 17 | в |  |
| `v3rect` | 23 | в |  |
| `XT.view3` | 30 | — |  |
| `v3name` | 119 | — |  |
| `mkHsect` | 126 | — |  |
| `vbVw` | 183 | — |  |
| `mkVbox` | 187 | — |  |
| `mkCsect` | 257 | — |  |
| `defineTools: hsect` | 347 | — | Горизонтальный разрез (секущая плоскость на высоте) |
| `defineTools: csect` | 352 | — | Сложный разрез по ломаной: вертикальный развёрнутый или горизонтальный ступенчатый |
| `defineTools: vbox` | 357 | — | 3D-вид в кубе сечения + составные части объекта |
| `defineTools: sbox` | 362 | — | 3D-вид с секущим кубом: видовой домик, тонировка, заливка сечений |

### src/blocks/views/viewcube.js (396 строк)

Видовой домик: простой дом с двускатной крышей, подписи стен, кольцо компаса (С/Ю/З/В) и кнопка «Домой»

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vcDot` | 11 | — |  |
| `vcNrm` | 12 | — |  |
| `vcBasis` | 17 | — | Camera basis from a view direction (same rule as soft3d camOf) |
| `VH_N` | 28 | — |  |
| `vcLayout` | 131 | — | Layout of the widget: centre of the house, the scale in px, home button |
| `vcP` | 139 | — |  |
| `vhCtr` | 140 | — |  |
| `vhVisible` | 146 | — | Faces turned to the viewer, far first |
| `vhZonePoint` | 149 | — | A 3D point of the house surface for a zone vector (to mark an edge or a corner under the mouse) |
| `vhPoly` | 158 | — |  |
| `vcDraw` | 168 | в | Draws the view house at (x, y) in a size×size px square for the view direction dir; hover — what is under the mouse (from vcPick) to highli… |
| `vcInPoly` | 303 | — | Point in a convex polygon (2D) |
| `vcZ1` | 316 | — |  |
| `vcPick` | 321 | в | What is under (px, py): {face, z, dir} — a side / edge / corner of the house (z — the zone vector) and the new view direction; {compass, di… |
| `vcTween` | 366 | в | Smooth turn from one direction to another (≈ Revit animation); calls step(dir) and then done() |
| `vcOrbit` | 389 | в | Orbit by a mouse drag: dx, dy in px → new direction (azimuth around Z, tilt limited away from the poles) |

### src/blocks/views/viewcube3d.js (85 строк)

Видовой домик в углу основного 3D-окна: показывает, откуда смотрит камера; щелчок по стене / крыше / ребру / углу / букве компаса плавно поворачивает камеру во…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vc3Dir` | 12 | — |  |
| `vc3Paint` | 17 | — |  |
| `vc3Turn` | 31 | — |  |
| `uiHooks.v3Init` | 52 | — |  |

### src/blocks/views/views-api.js (12 строк)

Writes into the key S.x.ascale that the block `views` owns, as a function: other blocks call it instead of assigning the key themselves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ascaleSet` | 10 | э | S.x.ascale = v: the annotation scale (1:v) (shell 2) |

### src/blocks/views/views.js (1027 строк)

Project views (plans, sections, elevations, nodes) and visibility of components

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `VW` | 42 | в |  |
| `viewsWindow` | 44 | — | Builds the «Проектные виды» window on the first call (the frame code is loaded after the start-up code, so not at start): the list of views… |
| `openViews` | 71 | э | (shell 3, building 1) |
| `viewsList` | 79 | э | (shell 2) |
| `vwOf` | 98 | э | (shell 1) |
| `renderViewsDialog` | 123 | — |  |
| `v3inside` | 340 | — |  |
| `vwExtra` | 367 | э | (view3d 1) |
| `withScene` | 435 | — |  |
| `orthoShot` | 468 | — |  |
| `sectCam` | 479 | — |  |
| `plane` | 491 | — |  |
| `vwPreview` | 493 | — |  |
| `vwBox` | 771 | — |  |
| `VST` | 849 | в |  |
| `partCat` | 850 | в |  |
| `entCat` | 892 | — |  |
| `vGhostMat` | 906 | — |  |
| `applyVis` | 918 | в |  |
| `sceneVis` | 937 | э | (view3d 1) |
| `catsUI` | 957 | э | (view3d 1) |
| `bindCats` | 971 | э | (view3d 1) |
| `renderViews` | 1002 | — | Views dialog + the hatch specification sheet attached to the selected view |
| `defineTools: views` | 1015 | — | Менеджер проектных видов |

### src/blocks/views/ar/ar-focus.js (181 строк)

Объект «под перекрестием» в AR: луч из центра камеры по сцене модели находит элемент, он подсвечивается (hover-fx блока view3d), внизу экрана плашка с название…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `arFocusInfo` | 33 | — | Key data of an element for the card: { title, sub, lines: [html strings] (the summary of the path), rows: [[name, value, 'bad'?]] (the data… |
| `cardHtml` | 71 | — | HTML of the card: the icon and the title, the data tiles by the viewing mode, the faults, the summary of the path, the buttons |
| `plaque` | 108 | — | The card at the bottom of the AR screen: the object under the crosshair (or the selected one) and the buttons |
| `arFocusTick` | 152 | в | One step of the crosshair focus (call it from the frame loop): about six times a second casts a ray from the screen centre, highlights the… |
| `arSelectFocus` | 174 | в | Selects the element under the crosshair (or clears the selection when there is none); returns it |
