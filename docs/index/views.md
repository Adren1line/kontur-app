# Указатель блока views — Виды и листы

Паспорт блока: `src/blocks/views/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/views/album-model.js (400 строк)

Album design (оформление альбома) as data: the brand of the title page, the bands and the stamp of the «Альбом» sheet template (studio, object, album type line…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ALB_FONT` | 14 | в | Fonts of the album: key → [name, CSS stack] |
| `ALB_LOGO_POS` | 21 | в | Place of the logo: head — the top band on the left, center — the top band in the middle, title — the title page above the lines |
| `ALB_FIT` | 23 | в | Fit of the title background: cover fills the field between the bands, contain fits the whole picture |
| `ALB_FMT` | 35 | в | Sheet formats of an album: only A4 and A3, both orientations |
| `albCol` | 44 | — | A colour as #rrggbb (also from #rgb); anything else gives the fallback |
| `albImg` | 50 | — | A picture as a data URL of png / jpeg / webp within the size limit, otherwise an empty string |
| `albTxtC` | 54 | — | A text field: a string without control characters, cut to n characters |
| `albDef` | 57 | — | Default design of an album (the object is taken from the project title) |
| `albNorm` | 79 | — | The design brought to the valid form: missing and wrong fields get the defaults, text is cut, colours / pictures checked |
| `albumData` | 104 | э | The design of the project for reading: stored one (without writing anything into the project) or the default (shell 1) |
| `album` | 109 | в | The design of the project for editing: created in the project on the first call |
| `albumSet` | 115 | в | Changes fields of the design (a patch of the fields), keeps the result valid; returns the design |
| `albDate` | 122 | в | The text of the date line: today (auto) as DD/MM/YYYY or the typed one |
| `albPad` | 128 | в | Two-digit number of a sheet («07») |
| `albMix` | 130 | в | The mix of two #rrggbb colours (t of the second) |
| `albumGeo` | 150 | в | Geometry of an album sheet, mm: the top band (top), the bottom band (bot), the row of the stamp labels above it (row), the margin (m), the… |
| `albumOf` | 161 | — | The album (block) of a sheet; an empty string — the sheet belongs to no album |
| `albumNames` | 163 | в | The names of the albums: the default blocks, the own ones of the project, then the names the sheets use |
| `albumAdd` | 172 | в | Adds an own album (block) to the project; returns its name |
| `albumSheets` | 181 | в | The sheets of an album in the order of the project ('' — the sheets without an album) |
| `albumNo` | 185 | в | The place of a sheet in its album: { no (from 1), tot }; the numbering runs inside the album |
| `albumToc` | 190 | в | The contents of an album: [{ no, name }] for the sheets of the album |
| `albTplPick` | 196 | — | The fields of a design that belong to a template |
| `albTplAll` | 203 | в | The saved templates of the design: { name: design fields } |
| `albTplWrite` | 215 | — | Writes the set of templates into the browser storage; false when it refuses |
| `albTplSave` | 224 | в | Saves the design of the project as a template under the name; false when the storage refuses |
| `albTplDel` | 232 | в | Deletes a template |
| `albTplApply` | 238 | в | Applies a template to the project design (the object, title, revision and date stay); false when there is no such template |
| `albTplExport` | 245 | в | The templates as the text of a .json file (all of them, or the one named) |
| `albTplImport` | 251 | в | Reads the text of a .json file with templates into the browser storage; returns the number of templates taken (0 — not a file of templates) |
| `albNormRow` | 272 | — | A row of the specification album with every field of the common form (empty price and sum stay null) |
| `albumSpecRows` | 295 | в | The rows of the specification for the album: [{ sec, name, art, unit, q, price\|null, sum\|null, cur, src, thumb\|null, ids }] — the priced ro… |
| `albumSpecRowsThumbs` | 303 | в | The rows of the specification for the album with the big miniatures (192 px, taken from the models: spec-table.specThumbsBatch): the pictur… |
| `albumTotals` | 312 | — | Totals by currency: [{ cur, sum, n }] over the rows that have a price; rows without a price are not summed |
| `albNum` | 324 | — | A number for the table: spaces between thousands, a decimal comma, at most two decimals |
| `albQty` | 326 | в | The quantity of a row: whole for pieces, two decimals for the rest (as in the specification tab) |
| `albMoney` | 331 | в | The price / sum cell: empty when there is no price (never «0») |
| `albumPaginate` | 341 | в | Splits the rows into the pages of the table: every section starts on a new page, a long section runs over the next pages with the table hea… |

### src/blocks/views/album-render.js (321 строк)

Markup of the album pages (HTML, millimetres): the title page (background picture between two bands, three centred lines, programs and revision / date in the b…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ALB_CSS` | 14 | в | CSS of the album pages (once per document or preview) |
| `albRaw` | 19 | в | Marks a string that is ready, escaped markup (for the template lint) |
| `albMm` | 21 | — | A length in millimetres as a CSS value |
| `albSty` | 23 | — | A style attribute value from an object of properties |
| `albLines` | 28 | — | Lines of a text split by line breaks, commas and semicolons, without empty ones |
| `albUnit` | 34 | — | The unit of the type size of a page of the width W×H (A4 = 1) |
| `albCss` | 36 | — | The style of a page box: size and the font of the design |
| `albTx` | 39 | — | A text box at (x, y) mm: font size fs mm, options col, w, ls, up, al, mw, lh, shadow |
| `albImgTag` | 42 | — | A picture in a box [x, y, w, h] mm with the fit (cover / contain), or an empty string without a picture |
| `albBands` | 51 | — | The bands of a page: the top band (type of the album and object on the left, studio in the middle or the logo, the logo on the left) and th… |
| `albTitleHTML` | 85 | в | The title page: s = { title (the name of the album) } |
| `albTocHTML` | 139 | в | The contents page: items [{ no, name, page? |
| `albSheetHTML` | 153 | в | A drawing sheet of the album for the preview of the editor: the bands and a light placeholder of a plan in the field |
| `albPageHTML` | 175 | в | A page of the document: the box of the sheet with the markup inside; kind — the class for the page break |
| `albSpecCols` | 180 | — | The column widths of the table of the specification album (albMm) for the width w: picture, name, article, qty, unit, price, sum |
| `albCellH` | 187 | — | A table cell with the alignment and extra style; txt is ready markup |
| `albSpecTable` | 191 | — | The table of one page of the specification album: items of albumPaginate |
| `albSpecPages` | 265 | в | The pages of the specification album (A4, portrait): title, contents (the sections with the sheet of their start) and the table pages with… |
| `albDocHTML` | 304 | э | The whole document for printing / PDF: pages [{ W, H, html } \| { W, H, img, alt }]; the sheets of one size go under one @page (shell 1) |

### src/blocks/views/album-ui.js (440 строк)

Windows of the album design: the editor «Оформление альбома…» (fields on the left, live preview of the title, the contents and a sheet on the right, pictures b…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `albumImgLoad` | 54 | — | Reads a picture file to a data URL no larger than max px on the long side: JPEG (PNG stays PNG when keepAlpha), and smaller until it fits i… |
| `albSave` | 88 | — | Saves a blob as a file (a link with the download attribute) |
| `albumPrint` | 99 | — | Print of the markup through a hidden frame (the browser's own «save as PDF» is in its print window) |
| `albFile` | 119 | — | The file name of an album output |
| `albPrev` | 121 | — | Pages scaled to a preview: markup of boxes of the width px (the page is scaled by CSS, the layout stays in mm) |
| `albOpts` | 131 | — | The options of a select from an object (value → name or [name, …]) |
| `albPrevSize` | 139 | — | The size of the preview page: [W, H] mm of the chosen format and orientation |
| `albPrevPages` | 144 | — | The three preview pages of the design: title, contents, a drawing sheet |
| `openAlbumEditor` | 165 | э | Opens the editor of the design of the album (the fields of S.x.proj.album, the templates, the live preview of three sheets) (shell 1) |
| `albumSheetsDoc` | 306 | э | The markup of the album of the sheets of one block: the title page, the contents, the sheets as pictures (getCanvas(sheet, px per mm) → can… (shell 1) |
| `openAlbumExport` | 336 | в | Opens the window of the output of one album by blocks: the choice of the album, printing / PDF and saving as HTML |
| `specAlbumDoc` | 379 | э | The document of the specification album (A4 portrait) from the rows of the specification: { html, n (pages), pages (markup for the preview)… (shell 1) |
| `specAlbumRowsReady` | 394 | — | The rows of the album with the miniatures under the indicator of heavy operations (uikit/progress.js): «Снимаю картинки с моделей: 12 из 11… |
| `openSpecAlbum` | 411 | э | Opens the specification album: the preview of its pages, printing / PDF, saving as HTML, the design (shell 1) |
| `uiHooks.specAlbum` | 435 | — | → openSpecAlbum |
| `albumAskNew` | 437 | в | Adds an own album (block) by a name asked from the user; returns the name or an empty string |

### src/blocks/views/ar/ar-focus.js (181 строк)

Объект «под перекрестием» в AR: луч из центра камеры по сцене модели находит элемент, он подсвечивается (hover-fx блока view3d), внизу экрана плашка с название…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `arFocusInfo` | 33 | — | Key data of an element for the card: { title, sub, lines: [html strings] (the summary of the path), rows: [[name, value, 'bad'?]] (the data… |
| `cardHtml` | 71 | — | HTML of the card: the icon and the title, the data tiles by the viewing mode, the faults, the summary of the path, the buttons |
| `plaque` | 108 | — | The card at the bottom of the AR screen: the object under the crosshair (or the selected one) and the buttons |
| `arFocusTick` | 152 | в | One step of the crosshair focus (call it from the frame loop): about six times a second casts a ray from the screen centre, highlights the… |
| `arSelectFocus` | 174 | в | Selects the element under the crosshair (or clears the selection when there is none); returns it |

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

### src/blocks/views/ar/ar.js (1844 строк)

Дополненная реальность в браузере телефона, без приложений и сервера

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `arCfg` | 57 | в |  |
| `arAnchors` | 63 | — | The three anchors of the current level, in order A, B, C (or fewer) |
| `XT.arpt` | 66 | — |  |
| `mkArPts` | 111 | — |  |
| `arSolve` | 143 | — | Best similarity transform F ≈ s·R(φ)·M + t of 2D point pairs (Umeyama): { s, phi, tx, ty, rms } |
| `arGeoToPlan` | 180 | — | Plan point (mm) in GPS terms: offset in metres east / north from the geo anchor, turned by the plan north |
| `freshAR` | 193 | — | A clean state of the AR session: every field a session may touch, so that nothing of the previous one survives |
| `resetAR` | 252 | — | Puts every field of the session back to its initial value (the object itself stays: tests and the focus module hold it) |
| `Toff` | 258 | — |  |
| `m3` | 260 | — | Model point (mm, plan) → model in three units (m, Y up), before the calibration |
| `el` | 262 | — |  |
| `arCss` | 268 | — |  |
| `msg` | 352 | — |  |
| `modeBtns` | 356 | — | Lights the button of the viewing mode in the bar and the «Течение» button of the card |
| `setBtns` | 362 | — |  |
| `arCamPause` | 375 | — | Stops the camera of the AR session (the tab is hidden or being left); the session stays open |
| `arCamVis` | 382 | — | The camera follows the visibility of the tab: off while hidden, on again when the AR view is shown |
| `arStart` | 397 | э | Opens AR (shell 1) |
| `noNetsHint` | 579 | — | With the flow on and no network in the project, the arrows have nothing to show: say so (the hint of the free view comes back after a few s… |
| `camReason` | 590 | — | The reason the camera did not start, in words: the refusal, no https, no camera, no API |
| `arRenderer` | 603 | в | The one WebGL renderer of the AR and VR views (created on demand, kept in the context pool as 'ar'; the VR session turns `xr` on it) |
| `arStop` | 623 | — |  |
| `onResize` | 671 | — |  |
| `arLayout` | 691 | — | Places what floats over the picture: the panels start under the button bar and the status, end above the plaque of the object, the hint sta… |
| `uiHooks.arLayout` | 707 | — | → arLayout |
| `onOri` | 710 | — |  |
| `sensorsBack` | 723 | — | The sensors answered after all: the «do not respond» message goes away, the gyro mode is back |
| `onOriAbs` | 730 | — | Some Android browsers send only the absolute (compass) event: use it if the relative one is silent |
| `startSensor` | 735 | — | Chrome on Android: the orientation sensor API, if the classic event does not come |
| `status` | 757 | — | The state of the camera and the sensors, shown in the corner |
| `askSensors` | 786 | — | Asks the sensors again inside a tap; then waits for the first reading |
| `sensorProbe` | 818 | — | What the browser gives this page: secure context, frame, policy, permissions, a live reading |
| `openSensorCheck` | 919 | — | The check dialog (from the AR screen or the menu): a window on the common frame (openWindow, over the AR view), its rules are in zz-windows… |
| `oriQuat` | 958 | — | Camera quaternion of the phone's back camera from alpha / beta / gamma (Y up, heading arbitrary) |
| `onMotion` | 975 | — |  |
| `moveCam` | 991 | — | Moves the camera in the floor plane: right, forward (metres) by the current heading |
| `startFree` | 1008 | — | Starts the free view: the camera stands in the model at the eye height, the joystick walks; picking, notes and the flow work |
| `cancelCalib` | 1031 | — | Leaves the binding without finishing it: back to the previous binding or to the free view |
| `startCalib` | 1046 | — |  |
| `calibText` | 1056 | — |  |
| `floorAtCenter` | 1063 | — | Floor point under the crosshair: WebXR hit, or the ray from the camera to the floor at the eye height |
| `markPoint` | 1070 | — |  |
| `solveCalib` | 1088 | — |  |
| `setWorld` | 1137 | — |  |
| `relocate` | 1145 | — | Quick fix of the position by one anchor (keeps the turn): aim at it and press |
| `startXR` | 1163 | — |  |
| `toggleGps` | 1213 | — |  |
| `arLoop` | 1250 | — |  |
| `compFree` | 1317 | — | Drops the detailed copies of walls and ceilings built for the composition of the AR view |
| `arDraw` | 1328 | — | Draws a frame of the AR picture |
| `arGroups` | 1385 | в | Groups of layers [id, name, layers] the AR and VR panels switch |
| `arGrpOf` | 1386 | — |  |
| `applyLayerOps` | 1391 | в | Applies the transparency of the layer groups (`arCfg().layerOp`) to the materials of the model; shared by the AR and VR views |
| `restoreLayerOps` | 1432 | в | Puts the materials changed by applyLayerOps back |
| `layersPanel` | 1442 | — |  |
| `morePanel` | 1459 | — |  |
| `infoCard` | 1475 | — |  |
| `showPanel` | 1501 | — |  |
| `isFx` | 1519 | — | True for the objects of the path / hover effects (they are not part of the model, a ray passes through) |
| `arPickAt` | 1523 | — |  |
| `arPick` | 1557 | — | Selects the element under the crosshair (nothing there — clears the selection), then shows its path and refreshes the layers |
| `arNoteHere` | 1568 | — | Starts a note at the surface point under the crosshair: the object, the point and the camera frame go into the form |
| `arShot` | 1579 | — | Snapshot of the camera and the model (JPEG, ≤ 720 px) for a note |
| `arState` | 1600 | э | The live AR session object (tests and the focus module read it; nothing outside the block writes to it) (shell 1) |
| `bindUi` | 1603 | — |  |
| `toggle` | 1767 | — |  |
| `uiHooks.arRefreshPanel` | 1776 | — |  |
| `uiHooks.arShowPanel` | 1781 | — |  |
| `uiHooks.arMsg` | 1785 | — | → msg |
| `uiHooks.arSensorCheck` | 1786 | — |  |
| `defineTools: flow` | 1790 | — | Течение: анимация потока по подсвеченному пути трубы или провода (вкл / выкл) |
| `defineTools: flowhl` | 1802 | — | Подсветка трасс: путь выбранной трубы или провода светится, остальное приглушено (вкл / выкл) |
| `defineTools: arpt` | 1814 | — | Точки привязки AR: три точки на полу (A, B, C) для совмещения модели с объектом через камеру |
| `defineTools: ar` | 1819 | — | Дополненная реальность: модель поверх камеры телефона |

### src/blocks/views/ar/vr.js (742 строк)

VR в шлеме (Meta Quest 3 и другие WebXR-шлемы): сессия `immersive-vr`, модель в масштабе 1:1

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vrToff` | 43 | — | Metres per model mm and the matrix mm (plan, Z up) → scene (m, Y up) — the same as the AR view uses |
| `freshVR` | 46 | — | A fresh state of the VR session (every field at its start value) |
| `vrState` | 82 | э | State of the VR session for the tests and the diagnostics (shell 1) |
| `uiHooks.vrOn` | 83 | — |  |
| `vrSupported` | 90 | — | Whether the device can open an `immersive-vr` session |
| `vrRefreshButton` | 101 | э | Shows the «Войти в VR» button only when the headset session is supported (hidden otherwise); creates the button once (shell 1) |
| `vrStartPoint` | 127 | — | Where to stand at the start: the room under the centre of the plan view (flood fill by the walls), else the centre of the walls of the leve… |
| `vrFloorY` | 159 | — | The floor mark of the current level in scene metres (the clean floor, `level.z` in mm) |
| `planToScene` | 161 | — | Plan point (mm) → scene point (m, Y up) |
| `pickables` | 168 | — | Meshes of the model that the teleport arc can hit (visible, not edge lines), collected once per change of the scene |
| `vrAim` | 193 | э | The teleport arc from a point and a direction (scene metres) (shell 1) |
| `headPos` | 241 | — | Head position in scene metres (the camera of the headset, or the dolly where there is no pose yet) |
| `vrTeleport` | 254 | э | Moves the user so that the head stands over a point of the floor (scene metres); the floor of the dolly is the point's height (shell 1) |
| `vrTurn` | 269 | э | Snap turn about the head: the head stays in place, the view turns by `deg` (positive — to the left) (shell 1) |
| `vrToStart` | 284 | — | Puts the user on the floor of the current level at the start point (the room under the view, else the centre of the level) |
| `vrPanelModel` | 298 | э | The buttons of the hand panel: levels, modes, groups of layers, exit (shell 1) |
| `drawPanel` | 334 | — | Draws the panel into its canvas texture |
| `vrPress` | 373 | э | Presses a panel button by its id (`lv:<id>`, `xray`, `nets`, `hw`, `grp:<group>`, `exit`) (shell 1) |
| `vrSetLevel` | 406 | — | Switches the level (floor) and puts the user on its floor at the start point |
| `panelHit` | 415 | — | The button of the panel under a ray (scene metres), or '' |
| `vrStart` | 433 | э | Enters VR: the `immersive-vr` session with the `local-floor` space, the model at 1:1, the user at the start point (shell 1) |
| `buildControllers` | 529 | — | Builds the controllers: the ray, the arc and the marker of the right one, the panel on the left one |
| `attachPanel` | 579 | — | Hangs the panel on the left controller (the one whose handedness is «left»; before they report, on the first) |
| `hand` | 587 | — | The controller object of a hand ('left' / 'right') or null |
| `ctlRay` | 589 | — | World origin and direction of a controller ray |
| `onSelect` | 596 | — | The trigger of a controller: a panel button under the ray, else the teleport to the arc landing |
| `vrFrame` | 608 | — | One frame of the session: sticks, the arc, the panel, the picture |
| `vrStop` | 694 | э | Leaves VR: ends the session, gives the model root back to the 3D window, restores the materials and the mesh quality (shell 1) |
| `defineTools: vr` | 729 | — | Виртуальная реальность: модель 1:1 в шлеме (Meta Quest 3 и др.) |

### src/blocks/views/cam-math.js (273 строк)

The camera of the project («Камера», element `cam`) as pure numbers, no DOM and no three.js: focal length ↔ field of view (frame width 36 mm), the frame format…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CAM_SENSOR` | 10 | в | Width of the frame the focal length is counted for, mm (a full frame): the field of view across the frame is 2·atan(18 / f) |
| `CAM_F` | 12 | в | Limits of the focal length, mm (a wide lens … a long one) and its default; the plan grips of the cone keep the focal length inside |
| `CAM_FORMATS` | 14 | в | Frame formats: [id, name, width / height] |
| `CAM_DEF` | 22 | в | Defaults of a new camera (heights above the floor of the level, mm; clip planes, mm) |
| `CAM_RES` | 34 | в | Resolutions of the picture of a camera, px: [width, height]; «своё» is any other pair (the fields `rw` × `rh`) |
| `CAM_PX` | 42 | в | Limits of a side of the picture, px |
| `camAspect` | 48 | в | Aspect (width / height) of a frame format; an unknown one is 16 : 9. |
| `camAspectOf` | 57 | э | Aspect (width / height) of the frame of a camera: from its resolution in pixels (`rw` × `rh`) when it has one, otherwise from the format `f… (shell 1) |
| `camRes` | 67 | в | The resolution of the picture of a camera, px: { w, h } — its own `rw` × `rh`, or 1920 px wide at the aspect of the format |
| `camFmtOf` | 78 | в | The format id that has the aspect `a` (a tolerance of 0.5 %), or 'px' when none has it (the frame is set by the pixels only) |
| `camCutPlane` | 91 | э | The section plane of a camera (`sec` on): a plane across the axis of the camera at `secd` mm in front of it; all that is nearer is cut off… (shell 1) |
| `camSecFromPt` | 113 | в | The distance `secd` (mm, along the axis) that puts the line of the section plane through the plan point `q` (the grip of the plane) |
| `fovFromF` | 121 | э | Field of view across the frame (deg) of the focal length f (mm) (shell 1) |
| `fFromFov` | 125 | э | Focal length (mm) that gives the field of view `fov` (deg) across the frame (shell 1) |
| `vfovFromF` | 129 | — | Field of view across the height of the frame (deg) for the focal length f and the aspect of the frame |
| `clampF` | 133 | в | Focal length held inside the limits of `CAM_F` |
| `camFree` | 137 | в | True for a free camera (a position and a direction); a targeted one has a target point |
| `camPose` | 143 | э | The pose of a camera in the world, mm: { eye, tgt, dir (unit), yaw (rad), pitch (rad, down is negative), dist (eye → target), hdist (on the… (shell 1) |
| `camFieldsFromPose` | 175 | в | The fields that make a pose of the view: `eye` and `tgt` in the world (mm), z0 the floor of the level |
| `camCone` | 192 | в | The cone of view on the plan: the points of the two edges at the length `len` and the half angle (rad): { l, r, half } with l, r = { x, y } |
| `camFFromEdge` | 203 | э | The focal length (mm) that a grip of a cone edge at the plan point `q` gives: the half angle is the angle between the view direction and th… (shell 1) |
| `camFrameFit` | 213 | — | The frame of a camera inside a window of w × h px: { tanV (tangent of the half vertical angle of the WINDOW), fw, fh, fx, fy (the frame rec… |
| `camShiftNdc` | 230 | — | The vertical correction: the lens is shifted instead of the camera tilted, so that the vertical lines stay vertical |
| `camPitchOfShift` | 234 | — | The pitch (rad) of the centre of the frame of a horizontal camera whose picture is shifted by `s` (see camShiftNdc) |
| `camSheetSrc` | 245 | в | A camera as a source of a render on a sheet: the data of a camera viewport (`src`) and the frame in mm |

### src/blocks/views/help-store.js (216 строк)

The help of an element or a position of the specification (task 13): the materials the owner attaches — a link (YouTube, the site of the maker, any address), a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HELP_KINDS` | 18 | э | The kinds of the materials: key → the name shown (shell 1) |
| `helpItems` | 25 | э | The list of the items of the project (the live array; empty when none) (shell 1) |
| `helpUrlOk` | 27 | э | The address of a link as the program opens it (http / https), or '' when it is not one (shell 1) |
| `helpVideo` | 29 | э | The site of a video by the address: 'youtube' \| 'vimeo' \| 'rutube' \| '' (the video gets its own mark; it is opened in a new tab, never embe… (shell 1) |
| `hNorm` | 40 | — | A name for comparison: lower case, «ё» = «е», one space |
| `helpPosKey` | 51 | э | The key of a position of the specification: the same for every element that makes that position (shell 1) |
| `helpId` | 62 | — | A new plain id of an item (no two alike in the project) |
| `helpAdd` | 73 | э | Adds an item to the help of the project (shell 1) |
| `helpDel` | 108 | э | Removes an item by its id (the files it used stay until the project is saved: the unused ones are dropped then) (shell 1) |
| `helpScope` | 117 | — | Changes the scope of an item: to the element `ent` («к этому элементу») or to the position `pos` («ко всем таким») |
| `helpLibDocs` | 130 | — | The materials the record of the model library brings (`meta.docs`: [{ kind, title, url \| file }]) — only what is well formed |
| `helpFor` | 159 | э | The materials of an element: its own (`ent`), those of its position (`pos`), and those of the library (`docs`) (shell 1) |
| `helpCount` | 169 | — | The number of the materials of an element, a position and the library together |
| `helpIsPdf` | 171 | — | Is it a PDF by its first bytes (`%PDF-`); the name and the declared type are not trusted |
| `helpB64` | 174 | — | Bytes → base64 text, in chunks (a big file does not overflow the stack) |
| `helpReadFile` | 184 | э | Reads a file for the help by its content: a PDF goes to the store of the files, a picture (PNG / JPEG / WebP, SVG is drawn into a PNG) to t… (shell 1) |
| `helpQrToSheet` | 205 | э | «На лист»: puts the PNG of a QR code (a data URL) on the current sheet as the item «Изображение» (the existing item `pic`, no frame); a pro… (shell 1) |

### src/blocks/views/camera.js (660 строк)

«Камера» (element `cam`, `XT.cam`): a targeted camera (position + target) or a free one (position + direction) with the focal length, the frame format, the cli…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.cam` | 47 | — | Камера |
| `camViewState` | 50 | э | The state of the view from a camera: { id of the camera or null, z0 (floor of its level), vc, pitch (rad of the centre of the frame), dist… (shell 1) |
| `camZ0` | 53 | — | The elevation of the floor of the level of the entity `e` (the level being worked on, or another one that keeps it in S.x.lv.ents) |
| `camList` | 65 | э | The cameras of the project of all levels: [{ e, z0 (floor of the level, mm), lv (level id) }], the level being worked on first (shell 1) |
| `camById` | 76 | э | A camera of the project by its id (any level): { e, z0, lv } or null (shell 1) |
| `camSheetCfg` | 80 | э | The camera as a source of a render on a sheet (see camSheetSrc), in the form of `pic3dCam` of sheet-pic.js; null when there is no such came… (shell 1) |
| `camName` | 87 | в | The name shown in the lists: «Камера 1» (the own name or the number) |
| `camNames` | 91 | — | The names the cameras of the current level already have |
| `newCamName` | 93 | — | Free name «Камера N» for a new camera |
| `camNew` | 98 | э | A camera of the project with the defaults, at `p` looking at `tp` (a targeted one) or along `a` (a free one) (shell 1) |
| `coneLen` | 124 | — | The length of the cone on the plan, mm: to the target, a free camera — its `d`; not shorter than 1 m |
| `XT.cam` | 126 | — |  |
| `mkCam` | 422 | — | The command «КАМЕРА»: the position, then the target; puts a targeted camera with the defaults and selects it |
| `defineTools: cam` | 451 | — | Камера: позиция и цель двумя щелчками; фокусное, формат кадра, отсечение — в свойствах |
| `camViewApply` | 460 | — | Puts the 3D window to the lens and the place of the camera `e` (z0 — the floor of its level) |
| `camViewEnter` | 494 | э | «Вид из камеры»: the 3D window looks from the camera `id` (opens the 3D window beside the plan when only the plan is shown) (shell 1) |
| `camViewExit` | 510 | э | Leaves the view from a camera: the 3D window gets its own lens back (the position it stands in stays) (shell 1) |
| `camViewUpdate` | 523 | э | «Обновить камеру из вида»: the camera of the project takes the place and the direction of the 3D window (with the vertical correction — the… (shell 1) |
| `camViewNav` | 555 | — | The end of a gesture in the view from a camera (orbit, pan, wheel, double click): a camera that is not locked follows the view — its place… |
| `camShotSave` | 567 | э | «Сохранить снимок»: the picture of the camera `id` exactly in its resolution (`rw` × `rh`), as PNG — the view from the camera is opened if… (shell 1) |
| `camMenuItems` | 593 | э | The cameras of the project as the items of the menu «Вид» over the 3D window (and the same list on a phone): [{ id, name, on }] — `on` for… (shell 1) |
| `camMenuFill` | 601 | э | Fills the section «Камеры» of a menu element: a button for every camera of the project (`data-cam`), «Выйти из камеры» (`data-camx`) in the… (shell 2) |
| `camBar` | 622 | — | The small bar over the 3D window in the view from a camera: «Обновить камеру из вида», «Выйти» |
| `camBarSync` | 653 | — | The bar over the 3D window follows the camera: the lock box; «Обновить камеру из вида» only for a camera that is not locked (the gestures m… |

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

### src/blocks/views/node.js (132 строк)

Node views: wall build-up at large scale

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `nodePieLabels` | 16 | в |  |
| `mkElev` | 83 | — |  |
| `defineTools: elev` | 123 | — | Развёртка стены |
| `nodeState` | 130 | э | Mutable state of this module that other modules read or change (view2d 1) |

### src/blocks/views/pic-store.js (329 строк)

Pictures of the project for the sheets (item `t: 'pic'`): the one store of the document `S.x.pics` and the geometry of a picture in its frame

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PIC_LIMITS` | 18 | в | Limits of the pictures: file size, side in px, the stored data URL (the document limit of an image is 12 000 000 characters) |
| `FILE_LIMIT` | 20 | в | Limit of a PDF of the help (bytes of the file; the stored data URL is a third bigger and stays under the document limit of 12 000 000 chara… |
| `picRefOk` | 24 | — | True for a plain reference of the store (what a sheet item may hold in `src.ref`) |
| `picsOf` | 26 | — | The store of the pictures of the project: { ref: { image, w, h, n } }; created on demand |
| `picGet` | 32 | э | The record of a picture by its reference or null (shell 2) |
| `uiHooks.picGet` | 37 | — | The 3D view reads own pictures of tiles through this hook (view3d does not import views) |
| `picHash` | 39 | — | The content hash of a string (53 bit, 'cyrb53') with its length: the key of a picture in the store |
| `picSniff` | 52 | в | The type of an image by its first bytes ('png' \| 'jpeg' \| 'webp' \| 'svg' \| null); the file name and the declared type are not trusted |
| `picAdd` | 76 | э | Adds a picture (data URL png / jpeg / webp) to the store: the same content is stored once (shell 1) |
| `filesOf` | 91 | — | The store of the binary files of the project (PDF of the help): { ref: { pdf (data:application/pdf;base64), n (name), size (bytes) } }; cre… |
| `fileGet` | 97 | э | The record of a file of the store or null (shell 1) |
| `fileAdd` | 105 | в | Adds a PDF (data URL application/pdf) to the store of the files: the same content is stored once (the key is the hash of the content, as fo… |
| `helpRefs` | 122 | — | The references of the pictures and files that the items of the help use: { pics: Set, files: Set } |
| `picRefs` | 131 | — | The references that the sheets use (all sheets, all items with `src.ref`) and the help |
| `picUnused` | 145 | — | Pictures of the store that no item uses: [ref] |
| `picPruneDoc` | 150 | — | Removes the unused pictures from the document x (a copy for a file, or the live document); returns the number removed |
| `uiHooks.docPrune` | 180 | — | The save of a project (io/save-contents) drops the unused pictures from its copy of the document through this hook |
| `picPurge` | 182 | э | «Очистить неиспользуемые»: drops the unused pictures from the live project (not an undo step by itself: the caller pushes it) (shell 1) |
| `picStats` | 186 | э | Size of the store in bytes of the data (about 3/4 of the base64 text): { n, bytes, unused, unusedBytes } (shell 1) |
| `picImage` | 208 | — | The loaded image of a picture of the store, or null while it loads (the sheet is redrawn when it arrives) |
| `picReady` | 234 | в | Resolves when the pictures of all the sheets are loaded (or after 6 s): the export draws the sheets only after it |
| `pClamp` | 247 | — | v limited to [a, b] |
| `picRot` | 249 | — | The turn of a picture item as a number of quarter turns (0..3) |
| `picLayout` | 255 | в | Where a picture of iw × ih px sits in the frame of the item (mm): the displayed size rw × rh (px, after the turn), s — mm per px, the mode… |
| `picPanBy` | 274 | в | Shifts the picture in its frame by (dx, dy) mm of the paper (y up) from the state o = { cu, cv }; only in 'fill' and 'crop' |
| `picZoomAt` | 287 | в | Zooms the picture of an item by the factor f about the paper point p = { x, y } (mm, y up) — the wheel / the pinch over the picture: the po… |
| `picBox` | 307 | в | The frame of a new picture of the aspect ar = w / h on the sheet: the largest that fits 60 % of the drawable area (mm, rounded) |
| `picOf` | 317 | в | The picture of an item: { d (the record of the store), im (the loaded image or null while it loads) } or null when the store has no such pi… |
| `picSizeText` | 322 | в | The size of the store in a readable form (МБ / КБ) |
| `picUses` | 325 | — | Reads the store through the sheets of the project: how many items use the picture |

### src/blocks/views/pie3d.js (588 строк)

Wall "pie" in 3D and layered walls for views

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `make3View` | 61 | в | A small orbit 3D view in `host` (wall pie, section box) on its own renderer taken from the GL pool: when the host is hidden for long the co… |
| `partsList` | 157 | в |  |
| `explodeGroup` | 172 | — |  |
| `wallPie3D` | 191 | — |  |
| `renderPie3D` | 330 | э | (shell 1) |
| `pieVis` | 367 | — |  |
| `wallLayers3D` | 404 | э | (shell 1) |
| `partsOf` | 543 | в |  |
| `clipKeep` | 569 | — | Clips a polygon (array points) by half-planes { q, n }: keeps the side n points to, for all of them |

### src/blocks/views/qr.js (563 строк)

QR code of the help page of an element (task 13): the encoder of the standard ISO/IEC 18004 (byte mode, UTF-8, error correction L / M / Q / H, versions 1–10, t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `qrRawModules` | 36 | — | Number of modules of a version that carry data and correction codewords (without the function patterns) |
| `qrDataWords` | 46 | — | Data codewords of a version at a level |
| `qrAlignPos` | 51 | — | Centres of the alignment patterns of a version (ascending) |
| `qrMul` | 60 | — | Multiplication in GF(256) with the polynomial 0x11D |
| `qrGen` | 69 | — | The generator polynomial of the degree d (without the leading 1) |
| `qrRs` | 83 | — | The Reed–Solomon correction codewords of a block of data |
| `qrBytes` | 93 | — | UTF-8 bytes of a string |
| `qrBit` | 97 | — | Bit i of a number |
| `qrCapacity` | 104 | — | The capacity in bytes of the byte mode: how long a text fits into the version at the level |
| `qrEncode` | 115 | — | Encodes a text into a QR matrix (byte mode, UTF-8) |
| `qrPenalty` | 282 | — | The penalty of the standard for a matrix (runs, 2×2 blocks, finder-like patterns, balance): the lower the better |
| `qrRows` | 318 | — | The matrix as rows of '0' / '1' (for tests and for comparing with the reference vectors) |
| `QR_DESIGN` | 323 | э | The defaults of the design of a QR picture (what the settings window shows first) (shell 1) |
| `qrNum` | 340 | — | A number for markup, rounded to thousandths |
| `qrRaw` | 342 | — | Marks a string that is ready markup (built of numbers, checked colours and escaped text above): for the HTML lint |
| `qrEsc` | 344 | — | XML-safe text |
| `qrDesignNorm` | 350 | э | The design with its fields brought to the allowed ranges (the same for the screen, the file and the check) (shell 1) |
| `qrLum` | 370 | — | Relative luminance of #rgb / #rrggbb (the standard of web contrast); 1 for what is not read |
| `qrContrast` | 381 | — | Contrast ratio of two colours (1–21) |
| `qrWarnings` | 393 | — | What in the design may make the code unreadable: warnings (texts) — a quiet zone under 4 modules, low contrast (under 3 : 1 — scanners need… |
| `qrPicture` | 418 | э | The QR picture of a text with the design: { ok, svg, w, h (px), version, ec, warnings } or { ok: false, msg } (shell 1) |
| `qrPngUrl` | 494 | э | PNG of an SVG picture through the canvas of the browser: resolves with a data URL image/png, or null when the browser cannot draw it (shell 1) |
| `qrStickers` | 531 | э | A sheet of stickers A4 (210 × 297 mm) as SVG: a grid of QR codes with captions (shell 1) |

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

### src/blocks/views/schemes.js (179 строк)

Generated schemes for sheets: the single-line diagram of the apartment panel (input, main switch, meter, surge protection, fire RCD, the bus, every group with…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `t` | 13 | — |  |
| `l` | 15 | — |  |
| `r` | 17 | — |  |
| `qf` | 20 | — | circuit breaker on a vertical line at x from y to y + 10: contact with a cross |
| `rcd` | 29 | — |  |
| `elecSchemeSvg` | 33 | э | Single-line diagram of the panel as SVG (mm) (electrical 1) |

### src/blocks/views/sheet-model.js (344 строк)

Project sheets (раздел «Проект»): the template (format, orientation, frame, title block per ГОСТ Р 21.101 form 3, short form for the following sheets, studio b…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SH_FMT` | 16 | в |  |
| `SH_STAMP` | 23 | в |  |
| `SH_STAGE` | 31 | в |  |
| `SH_STYLE` | 32 | в |  |
| `SH_CAM` | 39 | в |  |
| `defTpl` | 51 | — | Default template of the project |
| `proj` | 72 | э | (samples 4, io 2, shell 1) |
| `shById` | 82 | в |  |
| `shCur` | 83 | э | (shell 1) |
| `shSize` | 85 | э | Sheet size, mm [w, h] (landscape: the long side horizontal) (io 1, shell 1) |
| `shIndex` | 91 | в |  |
| `addSheet` | 92 | э | (samples 4, hvac 1, shell 1) |
| `itemById` | 99 | в |  |
| `newItemId` | 102 | в |  |
| `shInner` | 107 | э | The drawable area inside the frame: [x0, y0, x1, y1] (ГОСТ: 20 mm on the left, 5 elsewhere) (hvac 1) |
| `vpN` | 114 | в |  |
| `vpAng` | 116 | в | The window angle of a viewport (rad): the content turned counter-clockwise on the paper about the window centre; 0 — none |
| `vpPC` | 118 | в | Centre of the window of a viewport on the paper (the centre of its box) |
| `turnP` | 122 | в | The vector p turned counter-clockwise by the angle a (rad) about the origin |
| `m2p` | 129 | в | model → paper for a plan viewport |
| `p2m` | 135 | в |  |
| `vpModelView` | 145 | в | The model view (x, y, k) that shows the viewport where it is on the paper view pv: the view point is the model point that lies under the ce… |
| `paperFromModelView` | 152 | — | The paper view that shows the model view mv through the viewport (the inverse of vpModelView) |
| `vpPoly` | 161 | в | The contour of a viewport (points on the paper, mm) or null for the usual rectangular window |
| `polyBox` | 163 | в | Box [x0, y0, x1, y1] of points |
| `vpHas` | 177 | в | True when the paper point p is inside the window of the viewport (its contour, else its rectangle) |
| `effVer` | 194 | в | document version without those bumps — the cache key of sheet rasters and 3D geometry |
| `withLv` | 196 | э | Runs fn on the entities of level id (levels.withLevel), not counting its version bumps as edits (io 2) |
| `lvName` | 204 | в |  |
| `groupOfLayer` | 208 | — |  |
| `applyVpLayers` | 213 | в | Applies the layer states of a viewport (by discipline groups); returns a restore function |
| `vpSnapshot` | 255 | в | A new plan viewport gets its OWN visibility: a snapshot of the model's section states (it.layers, by discipline groups, only where the mode… |
| `vpOvlState` | 271 | — | The state of an overlay in a viewport as it is set there: 'on' \| 'dim' \| 'off' \| 'model' («как в модели», the default) |
| `vpOvlSet` | 276 | в | Sets the state of an overlay of a viewport ('model' removes its own state); id null — all of them |
| `vpOvlHTML` | 290 | в | HTML of the section «Расчёты и подписи» of the properties of a plan viewport (esc — the escaping of the caller) |
| `VP_PRESET` | 307 | э | (drafting 1) |
| `VP_PRESET_N` | 317 | э | (drafting 1) |
| `vedItems` | 331 | э | Items of a ведомость (the tables of the sheets with `src.vid`) on all sheets: [{ sh, it, part }] in the order of the parts (shell 1) |
| `vedSizesOf` | 339 | э | [w, h] of the items of the parts of a ведомость, by the number of the part (a missing part repeats the size of the previous one) (shell 1) |

### src/blocks/views/sheet-pic.js (765 строк)

The item «Изображение» of a sheet (`t: 'pic'`, not the drawing `img` of the program): a loaded picture or a render of the 3D view in a frame with a title and a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `picUi` | 31 | в | Hooks that sheet-ui registers: panel() redraws the side panel, at(clientX, clientY) gives the paper point (or null), camItem(o) makes a cam… |
| `picHandleSize` | 34 | в | Size of the handles of an item on the paper (px): bigger under a finger |
| `addPicItem` | 49 | э | A new picture item on the sheet sh for the reference ref of the store (shell 1) |
| `picKeepRatio` | 83 | в | Keeps the aspect of a picture frame being resized by the handle k from the state o = { x, y, w, h } to (w, h): returns { x, y, w, h } |
| `picKeepAspect` | 102 | в | After the width or the height of the frame was typed: the other side follows unless the item is «Свободно» |
| `picB64` | 110 | — | Bytes → base64 text (in chunks, a big file does not overflow the stack) |
| `loadImg` | 116 | — | Loads an image from a URL (the browser decodes it; a script of an SVG does not run in an image) |
| `picFromFile` | 128 | э | Reads an image file for the store: the type is taken from the content (the name and the declared type are not trusted), the size is limited… (shell 1) |
| `uiHooks.picFromFile` | 201 | — | The panels of finishing (tile with an own texture) load a picture file into the store of the project through this hook |
| `picImportFiles` | 203 | э | Files → pictures on the current sheet (one undo step); at — the paper point of the first one (drop), otherwise the free place (shell 1) |
| `picPick` | 238 | — | Opens the file chooser (a phone offers the gallery and the camera) and adds the chosen pictures to the current sheet |
| `picReplace` | 252 | э | Replaces the picture of an item by a file (the frame stays) (shell 1) |
| `pic3dSources` | 274 | — | The sources of a render: [id, name] — the current 3D window, the standard views, the views of the project and the 3D viewports of the curre… |
| `pic3dCam` | 290 | — | The camera of a render as data: { src (the camera viewport source), scale, w, h (the viewport frame in mm: its aspect), layers, style } |
| `PIC_RENDER` | 352 | э | Limits of a render by the device: the long side and the area of the frame (px) and the side of a tile (px) (shell 1) |
| `picDpi` | 359 | э | The dpi of a render: `v` when it is one of PIC_RENDER.dpis, else the default 300. (shell 1) |
| `picPhone` | 363 | — | True on a phone / a small touch screen: the render keeps the low limits there |
| `picGpuMax` | 376 | э | The biggest side of a texture / a canvas of the video card (`MAX_TEXTURE_SIZE`, probed once; 0 when unknown) (shell 1) |
| `picRenderPx` | 394 | э | The size of the render of a frame of w × h mm whose long side is `longMm` of the paper at `dpi` (150 / 200 / 300, default 300), within the… (shell 1) |
| `picTiles` | 415 | э | The tiles of a frame of wpx × hpx px: rows × columns of rectangles { x, y, w, h } that cover the frame exactly (the sum of the areas is wpx… (shell 1) |
| `even` | 432 | — | Rounds up to an even number (the sampling grid of a tile) |
| `picDpiPref` | 435 | э | The dpi chosen in the panel for new renders (150 / 200 / 300); an item remembers its own in `it.dpi` (shell 1) |
| `pic3dRender` | 442 | — | Renders the camera cfg to a picture: the frame has the aspect of the viewport, the long side is `longMm` of the paper at 300 dpi (limits —… |
| `pic3dRenderUi` | 525 | — | The render with the user interface: a small window «Рендер 3 / 8…» with the progress and the button «Отмена» (shown when the work is not in… |
| `pic3dAdd` | 544 | э | «+ Рендер 3D»: snaps the 3D view `kind` (see pic3dCam) onto the current sheet as a picture (shell 1) |
| `pic3dUpdate` | 574 | э | «Обновить рендер»: draws the picture again with the camera kept in the item, by the current model, at the resolution of the frame (shell 1) |
| `picPanelHTML` | 607 | в | HTML of the properties of a picture item (the common rows — title, place, size, frame, lock — are made by sheet-ui) |
| `picSheetHTML` | 634 | в | The pictures of the panel of the sheet: «Изображение» block (buttons, the source of a render, the store) |
| `picPanelBind` | 644 | в | Binds the buttons of picPanelHTML; after() redraws the item and the panel |
| `picSheetAction` | 693 | в | The panel button «Очистить неиспользуемые» / «+ Рендер 3D» / «+ Изображение…»: returns true when the action `a` of the sheet panel was hand… |
| `imgFiles` | 722 | — | The image files of a clipboard or a drag (items first, then files) |
| `picOnPaste` | 733 | э | The browser event `paste` with an image (Ctrl+V on the sheet): the picture goes to the current sheet (shell 1) |
| `picOnDrop` | 744 | э | The events `dragover` / `drop` of a file over the sheet: the picture is put where it was dropped (shell 1) |

### src/blocks/views/sheet-render.js (1307 строк)

Drawing of a sheet into the current 2D context, paper coordinates through the plan view (sheet mode): the paper, frame and title block, plan viewports (the mod…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SHT` | 52 | э | Sheet runtime state (not saved): on, the paper view, the active viewport (model space of a plan: ms; any window entered by a double click:… (io 1, shell 1) |
| `sp` | 64 | — |  |
| `px` | 65 | — |  |
| `L` | 66 | — |  |
| `R` | 75 | — |  |
| `sheetFontCss` | 87 | — | The CSS font of a sheet text: one weight (bold wins over the weight of the text style), the style, the size in px and the family of the tex… |
| `T` | 90 | — |  |
| `drawFrame` | 115 | — |  |
| `albumPic` | 161 | — | The loaded image of a picture of the design, or null while it loads (the sheet is redrawn when it arrives) |
| `albumPicWait` | 174 | в | Resolves when the logo of the album design is loaded (or after 3 s): the export draws the sheets only after it |
| `drawAlbumFrame` | 185 | — | Draws the frame of the «Альбом» template: the top band (album type and object, studio or logo), the row of the stamp labels, the bottom ban… |
| `drawCustomStamp` | 235 | — | User-made title block (blocks/views/stamp-editor) |
| `gost3` | 248 | — |  |
| `gost3short` | 299 | — |  |
| `studio` | 320 | — |  |
| `scalesOf` | 334 | — |  |
| `vpTitle` | 340 | в |  |
| `drawTitle` | 347 | — |  |
| `polyPath` | 364 | — | Path of a closed contour of paper points (mm) in the current context |
| `screenRect` | 373 | — |  |
| `layKey` | 378 | — |  |
| `drawPlanVp` | 390 | — | Draws a plan viewport directly into the current context (clip to its rectangle) |
| `zoomBusy` | 440 | — | While the paper is being zoomed the cached images are only scaled; they are redrawn after a pause |
| `planRaster` | 443 | — | Plan viewport cached as an image (null — too big at this zoom: draw directly) |
| `camFill` | 492 | в | Fill of the section caps of a camera viewport ('black' \| 'mat'): its own setting, else the rule of the source view kind |
| `camClip` | 501 | в | camera viewports |
| `camGeo` | 547 | э | (shell 1) |
| `fitGeo` | 568 | — | What to fit the camera to: the box of a view3 region (not the whole model), else the geometry |
| `fitExtents` | 591 | — | What an orthographic view cut by planes (a section) really shows: { tgt, ex, ey } of the cut geometry, to fit the camera to it and not to t… |
| `camFor` | 599 | в | The camera of a camera viewport (fitted to the geometry G first when it is not yet or «fit» is asked) |
| `camContentSize` | 629 | в | Model size (mm) the camera viewport must show: the width and height of the fitted geometry in the view plane (null for a perspective one) |
| `camRasterX` | 642 | э | (shell 1) |
| `camRaster` | 643 | — |  |
| `turnedBox` | 681 | — | Size [w, h] (mm) of the box that covers the window of a viewport turned by its angle |
| `camToPaper` | 688 | в | Projects a world point of a camera viewport to paper coords (the window angle of the viewport is applied) |
| `dim3Geo` | 696 | в | Geometry of a 3D dimension: points of the dimension line and the value |
| `drawDims3` | 716 | — |  |
| `vent3Anchor` | 763 | — | Leaders of the ventilation elements on a 3D / axonometric viewport (it.src.tags): from a point of the element to a shelf with the text take… |
| `drawVentTags` | 783 | — |  |
| `drawCamVp` | 835 | — |  |
| `camSnaps` | 897 | э | Snap points of a camera viewport in paper coords: [{p, w (world), k}] (shell 1) |
| `imgSvg` | 910 | в |  |
| `imgOf` | 948 | в | The picture of an inserted drawing (cached by its source and the document version): { w, h, img, ok, .. |
| `imgsReady` | 978 | э | Waits until the inserted drawings of all sheets (the panel, the diagrams, the furniture drawings: `imgOf`) are loaded — the print, PDF, PNG… (shell 1) |
| `imgWin` | 993 | в | Where an inserted drawing sits in its window: z — paper mm per drawing mm, (cx, cy) — the drawing point (mm, y down) at the window centre |
| `drawImgItem` | 1001 | — |  |
| `drawPicItem` | 1032 | — | The item «Изображение»: the picture of the store in its frame (fit / fill / crop, turn); the DXF gets only the frame and the title (the pic… |
| `specRows` | 1061 | — |  |
| `drawSymBox` | 1086 | — | The symbol of a legend column (views/ved-symbol) centred at (cx, cy) of a sheet, fitted into w × h mm: paths on the canvas (DXF gets them a… |
| `drawVed` | 1114 | — | Draws a ведомость item of a sheet: the table with the symbols (shared with DXF export) |
| `drawSpec` | 1190 | — |  |
| `drawSheet` | 1240 | э | Draws the sheet into the current context with the current view as the paper view (io 1) |
| `drawSheet0` | 1250 | — | The sheet drawing itself (drawSheet wraps it so that the paper is drawn without the angle of an active window) |

### src/blocks/views/sheet-ui.js (2806 строк)

Раздел «Проект»: sheet mode in the main canvas

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sheetMode` | 136 | — |  |
| `fitSheet` | 167 | — |  |
| `goSheet` | 176 | э | (shell 1) |
| `enterMS` | 190 | э | Enters the window of a viewport (a double click): a plan — its model space (the model is edited and dimensioned through the viewport); a ca… (shell 1) |
| `exitMS` | 223 | э | Leaves the active window (the paper view is where it was; the new place of the content is kept in the viewport) (shell 1) |
| `paperView` | 248 | — |  |
| `renderTabs` | 255 | — |  |
| `winPath` | 387 | — | The path of the window of a viewport (its contour or rectangle) in screen px, for strokes and for dimming the rest |
| `lockMark` | 404 | — | The lock icon of a locked view at its corner s (screen px; it is not printed) |
| `vpDirOf` | 419 | — | View direction of a camera viewport |
| `handles` | 421 | — | Handles of a viewport on the paper: the corners and sides of the frame, or the vertices of a contour: [x, y, key] |
| `itemAt` | 435 | — |  |
| `uiHooks.sheetZoom` | 451 | — |  |
| `uiHooks.sheetCtx` | 472 | — | The context menu of a ведомость on a sheet: «Настроить…», «Дополнить части», «Продолжить на этом листе колонкой», «Продолжить на новом лист… |
| `uiHooks.sheetDown` | 530 | — |  |
| `uiHooks.sheetMove` | 604 | — |  |
| `uiHooks.sheetUp` | 677 | — |  |
| `uiHooks.sheetDbl` | 687 | — |  |
| `uiHooks.sheetEsc` | 707 | — |  |
| `uiHooks.sheetDel` | 727 | — |  |
| `itemBox` | 748 | — | The box [x0, y0, x1, y1] of an item of the sheet on the paper (mm) |
| `clone` | 753 | — | A deep copy of plain data |
| `paperSel` | 755 | — | Selected paper annotations of the current sheet (S.sel ∩ 'P<id>') |
| `sheetClipHas` | 757 | — | True when the sheets have something in the clipboard |
| `uiHooks.sheetSel` | 759 | — | The number of selected things on the paper of the current sheet (the item and the annotations); 0 outside the paper of a sheet |
| `uiHooks.sheetClipHas` | 764 | — | → sheetClipHas |
| `sclipBox` | 766 | — | The bounding box [x0, y0, x1, y1] of the clipboard set on the paper |
| `sheetClipCopy` | 785 | — | Ctrl+C / Ctrl+X on the paper of a sheet: copies (cuts) the selected item and the selected annotations into the clipboard of the sheets |
| `sheetClipPlace` | 827 | — | Puts the clipboard of the sheets on the current sheet so that the top left corner of the set is at `at` (paper mm) |
| `sheetClipPaste` | 885 | — | Ctrl+V on the sheet: waits for the click that sets the top left corner of the set (Esc — cancel) |
| `sheetClipGhost` | 903 | — | The preview of the pasting: the dashed frames of the items and the box of the annotations at the pointer |
| `sheetClip` | 928 | — | The entrance of the common clipboard commands (ui/context-menu.js, keyboard, menus) for the sheets: op 'copy' \| 'cut' \| 'paste' \| 'dup' |
| `uiHooks.sheetClip` | 946 | — | → sheetClip |
| `freeSpot` | 960 | — |  |
| `levelBox` | 970 | — | Box { x0, y0, x1, y1 } of the building elements of a level (a default box when it has none) |
| `addPlanVp` | 989 | э | (hvac 1, samples 1, shell 1) |
| `arrangePlans` | 1026 | — | Plans of a sheet (not locked) in a row or a column at the largest common standard scale that fits |
| `fitCamFrame` | 1079 | — | Sizes the frame of a camera viewport by its content: the smallest standard scale (not below `minN`) at which the whole view fits the sheet,… |
| `addCamVp` | 1101 | э | (hvac 1, shell 1) |
| `uiHooks.viewToSheet` | 1155 | — | «На лист» from the views dialog: onto the current sheet (a new one if there are none), then show it |
| `addViewVp` | 1181 | э | Any project view (менеджер «Проектные виды») onto the sheet: the plan with its scale and layers, a node in a round frame with the wall laye… (samples 1, shell 1) |
| `addImg` | 1221 | э | (samples 3, shell 1) |
| `addMfIsoSheet` | 1251 | э | A new sheet «Коллекторный узел — изометрия» (A3, landscape) with the output graphic of the collector node id: mode 'asm' (assembly) or 'exp… (shell 1) |
| `mfIsoToSheet` | 1266 | э | «На лист» of a collector node: one undo step (the node must be of version 2: the caller migrates it); goes to the new sheet (shell 1) |
| `addSpec` | 1280 | э | (samples 1, shell 1) |
| `vedStampRect` | 1299 | — | The place the stamp of a sheet takes: [x, y, x2, y2] (paper mm, y up), null when there is none |
| `vedObstacles` | 1314 | — | The boxes on a sheet that a table must not cover: the stamp and every object of the sheet (except `skip`), as [x, y, x2, y2] |
| `vedFreeSlot` | 1332 | — | A free place for a column of the width w on a sheet: the frame minus the stamp and the margins minus the boxes of all the objects (never ov… |
| `addVedItem` | 1365 | э | A part of a ведомость on a sheet: a table item (`t: 'spec'`, src.vid, src.part) (shell 1) |
| `vedSheetSync` | 1420 | э | Adds the parts of a ведомость that its lines need: the next column goes to the right of the previous one in the free place of the same shee… (shell 1) |
| `vedContinue` | 1452 | — | One more part of a ведомость after the last one: mode 'col' — a column to the right of the last part on its sheet (the free place; null whe… |
| `vedSheetOpen` | 1464 | в | True when a sheet is open for editing now (the sheets workspace with a current sheet) |
| `vedToSheet` | 1474 | э | «На лист» of a ведомость: puts the first part on the sheet and nothing else is checked: target — a sheet id, 'new' (a new sheet) or none (t… (shell 1) |
| `addFurnSet` | 1500 | — | Furniture / kitchen drawing set: one sheet per page (the pages carry their own frame) |
| `addStarterSet` | 1520 | э | A starter set: general plan, furniture, electrics, plumbing, heating, 3D (samples 4, shell 1) |
| `vpArchDims` | 1535 | э | Puts the dimensions of the arched windows and openings seen by a 3D viewport into it (the old ones are replaced); returns their number (shell 1) |
| `dim3Plane` | 1556 | — |  |
| `dim3Off` | 1570 | — |  |
| `dim3Make` | 1589 | — | A 3D dimension from two model points; the measuring mode follows the axis when the points are aligned |
| `camSnapsCached` | 1605 | — |  |
| `uiHooks.annAdd` | 1663 | — | Dimensions drawn on paper over a viewport belong to it: plan — in model coordinates, 3D — as a 3D dimension |
| `vpAnn` | 1696 | — | annotation scale of a viewport (its own or the viewport scale) |
| `mkDim3` | 1698 | э | (shell 1) |
| `mkVpRect` | 1840 | — |  |
| `defineTools: shvp` | 1883 | — | План на лист (рамкой) |
| `defineTools: sh3d` | 1893 | — | 3D-вид / разрез на лист |
| `defineTools: dim3` | 1903 | — | Размер в 3D-виде |
| `sheetCanvas` | 1917 | э | Renders a sheet to a canvas, px per mm (shell 1) |
| `sheetFileName` | 1953 | — |  |
| `sheetPNG` | 1957 | — |  |
| `vedSheetHtml` | 1966 | э | HTML of the ведомости of a sheet as text over the picture of the sheet (the print document: the text is real text, not a picture) (shell 1) |
| `setHTML` | 2002 | э | HTML of all sheets for printing and the set file: the picture of the sheet and the ведомости as text over it (shell 1) |
| `setPage` | 2009 | — | One page of the set: the picture of the sheet (px per mm) and what the document needs to place it; `cv` — the canvas of the sheet already d… |
| `setDocHTML` | 2014 | — | The document of the set from its pages (setPage): one @page per sheet size, the ведомости as text over the pictures |
| `setHTMLSteps` | 2025 | — | The same document as setHTML, sheet by sheet under the indicator of heavy operations: `job.step` gets the share of the sheets drawn, the pa… |
| `sheetsPrint` | 2041 | — |  |
| `sheetsHTML` | 2072 | э | (shell 1) |
| `selS` | 2090 | — |  |
| `fl` | 2092 | — |  |
| `drawingSources` | 2093 | — |  |
| `camSources` | 2108 | — |  |
| `itemPanel` | 2114 | — |  |
| `specSections` | 2238 | — |  |
| `sheetPanel` | 2241 | — |  |
| `bindPanel` | 2307 | — |  |
| `renderPanel` | 2665 | — |  |
| `uiHooks.wsPanel` | 2672 | — |  |
| `openTpl` | 2678 | — |  |
| `uiHooks.wsSet` | 2748 | — | Workspace switch: sheet mode follows the «Проект» workspace |
| `shortHead` | 2787 | — |  |
| `sheetShort` | 2793 | — |  |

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

### src/blocks/views/soft3d.js (1481 строк)

Software renderer of the model for sheet viewports (sections, elevations, 3D views): the geometry is collected as raw meshes from the element builders (view3d/…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `eulerM` | 36 | — |  |
| `xfOf` | 56 | — |  |
| `flatten` | 73 | — | Flattens what a builder returned (raw groups, arrays of raw meshes, THREE objects) into [{pos, color, op}] in world coords |
| `slabRaw` | 125 | — |  |
| `entMeshes` | 137 | — |  |
| `entTris` | 165 | э | World triangles of one element: [{pos: Float32Array (xyz × 3 per triangle), color: [r,g,b] 0…1}] — the 3D export (io 2, view2d 1) |
| `colRGB` | 182 | — |  |
| `geoVer` | 194 | э | (shell 1) |
| `soft3dGeo` | 223 | в |  |
| `v3` | 484 | в |  |
| `camOf` | 497 | в | Camera of a viewport: dir — view direction, tgt — point in the centre, N — scale 1:N (ortho), persp — perspective with fov (deg); returns b… |
| `camFit` | 550 | в | Fits the camera to the geometry: centre and, if wanted, the largest standard scale that fits w×h mm (rot — the window is turned by this ang… |
| `clipPoly` | 571 | — |  |
| `triRGBA` | 592 | — | Fill colour of triangle t in a style: [r, g, b, alpha 0…1] |
| `zbufRender` | 616 | — | Z-buffer rasteriser of the collected triangles (ss — supersampling): faces with a depth test, then feature edges, silhouettes and clipped e… |
| `partPlanes` | 823 | — | Planes of clip that cut the box b (8 numbers from PR at i): null — the box is outside one of them |
| `camExtents` | 848 | в | Extents of what the camera will show: the geometry cut by the clip planes (section, cube), projected on the view plane of an orthographic c… |
| `partOnScreen` | 912 | — | Is the part box on screen (ortho cameras; perspective — always) |
| `soft3dPaint` | 937 | в | Paints the geometry to a 2D context: the viewport is w×h mm, k px per mm, the camera cam (camOf), clip — planes [{n, d, cut, cap}] (keep n·… |
| `s3ClipSeg` | 1287 | — | Part of the segment a–b inside all planes (n·v + d ≥ 0), or null |
| `drawCaps` | 1304 | — | Fills the cut surfaces: segments per plane and part are chained into loops and filled (even–odd) |
| `soft3dSnaps` | 1473 | в | Snap points of the geometry in viewport paper coords (from the centre): [x, y, depth, world, kind] |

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

### src/blocks/views/ved-ui.js (476 строк)

The window «Ведомости» (command ВЕДОМОСТИ): on the left the tree of the categories with the search (the ready tables of the project and the templates of the so…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vuIsTpl` | 44 | — | Is the id the one of a template (not stored) |
| `vuCur` | 46 | — | The selected ведомость: a stored one or the draft of a template (null when nothing is selected) |
| `vuSrcOf` | 48 | — | The source of a ведомость |
| `vuSel` | 50 | — | HTML of a list: attr — attributes, opts — [[value, title]], val — chosen |
| `vuTreeHtml` | 65 | — | HTML of the tree: categories with their ведомостями and templates; the search filters by the name and the hint |
| `vuPreviewHtml` | 92 | — | HTML of the preview: the table of the lines (at most 1000 are drawn) with the header, groups and totals |
| `vuSettingsHtml` | 121 | — | HTML of the settings of the chosen section |
| `vuRefresh` | 204 | — | Redraws the three panes (the scroll of the lists stays) |
| `vuMaterialize` | 222 | — | Makes a stored ведомость of the selected template (the first edit of a template) |
| `vuEdit` | 232 | — | One undo step: the change of the settings of the selected ведомость (a template becomes a ведомость first) |
| `vuMoveCol` | 241 | — | Moves the column key before the column `before` (null — to the end) |
| `vuOnChange` | 253 | — | A change of a field of the settings (columns, filter, group, sort, style): one undo step through vuEdit |
| `vuOnClick` | 306 | — | Clicks of the window: choice in the tree, section of the settings, the button «Категории», ↑ ↓ of a column |
| `vuOnDrag` | 333 | — | Dragging of a column in the list of the columns (HTML drag and drop) |
| `vuPick` | 354 | — | «На лист…»: when a sheet is open the ведомость goes to it at once (no check of the place); when the model is open the list of the sheets an… |
| `vuAct` | 372 | — | An action of the header / menu of the window |
| `openVed` | 417 | э | Opens the window «Ведомости» (shell 2) |
| `vedUiState` | 460 | э | State of the window for the tests: { sel, tab, q } (shell 1) |
| `defineTools: ved` | 463 | — | Ведомости: настраиваемые таблицы проекта |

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

### src/blocks/views/views.js (1063 строк)

Project views (plans, sections, elevations, nodes) and visibility of components

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `VW` | 43 | в |  |
| `viewsWindow` | 45 | — | Builds the «Проектные виды» window on the first call (the frame code is loaded after the start-up code, so not at start): the list of views… |
| `openViews` | 72 | э | (shell 3, building 1) |
| `viewsList` | 80 | э | (shell 2) |
| `vwOf` | 99 | э | (shell 1) |
| `ovlSection` | 125 | — | Section «Расчёты и подписи» of the dialog of a plan view: the state of each overlay (cfg.ovl) — it goes to the viewport on «На лист» |
| `renderViewsDialog` | 140 | — |  |
| `v3inside` | 372 | — |  |
| `vwExtra` | 399 | э | (view3d 1) |
| `withScene` | 467 | — |  |
| `orthoShot` | 500 | — |  |
| `sectCam` | 511 | — |  |
| `plane` | 523 | — |  |
| `vwPreview` | 525 | — |  |
| `vwBox` | 803 | — |  |
| `VST` | 881 | в |  |
| `partCat` | 882 | в |  |
| `entCat` | 924 | — |  |
| `vGhostMat` | 938 | — |  |
| `applyVis` | 950 | в |  |
| `sceneVis` | 969 | э | (view3d 1) |
| `catsUI` | 991 | э | (view3d 1) |
| `catPreset` | 1006 | в | A preset of the composition of the 3D view (all / frame / nosheet / xray / mep) as {category: 'ghost' \| 'off'}; null — no such preset or no… |
| `bindCats` | 1007 | э | (view3d 1) |
| `renderViews` | 1038 | — | Views dialog + the hatch specification sheet attached to the selected view |
| `defineTools: views` | 1051 | — | Менеджер проектных видов |
