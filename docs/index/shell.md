# Указатель блока shell — Оболочка приложения

Паспорт блока: `src/blocks/shell/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/app/boot.js (1350 строк)

Start-up: wires all UI modules to the page (init* functions in load order), restores the autosaved project, exposes the debug handle

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `xBoot` | 560 | — |  |
| `uiHooks.redraw` | 1168 | — |  |

### src/ui/browser-panel.js (79 строк)

Project browser panel

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `groupName` | 17 | э | UI: project browser (views 3, building 1, drafting 1) |
| `renderBrowser` | 29 | в |  |
| `initBrowserPanel` | 55 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/catalog.js (388 строк)

Catalogue dialog: items, thumbnails, prices, insertion

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `catSubOf` | 23 | — | Subcategory of a catalogue item: from its classification or the «Подкатегория» property ('' when it has none) |
| `catalogItems` | 26 | э | (io 1) |
| `thumbRig` | 31 | — | The shared offscreen renderer of the pictures (one WebGL context for all of them); resized for big pictures |
| `thumbShoot` | 69 | — | Draws a group `g` (the geometry in the world axes, Z up) with the bounding box `b` ({min, max}) in the shared renderer from the isometric c… |
| `makeThumb` | 99 | э | Renders a picture of an item (`a.meshes`, `a.bbox`): 320×240 by default, or a square of `sq` pixels (the picture 4:3 in the middle, transpa… (io 1) |
| `makeThumbObj` | 115 | в | The picture of a ready 3D object (the group of an element, built by its `build3`) in the same way as makeThumb: a square of `sq` pixels, tr… |
| `ensureThumbs` | 126 | — |  |
| `openCatalog` | 143 | э | (io 3, catalog 1, commands 1) |
| `subRank` | 156 | — | Order of a subcategory in the list: the café set keeps its own order, the rest follow alphabetically |
| `thumbHtml` | 160 | — |  |
| `priceOf` | 164 | в |  |
| `renderCatalog` | 169 | — |  |
| `renderCatDetail` | 223 | — |  |
| `renderCatalogGridOnly` | 319 | — |  |
| `insertAsset` | 324 | — |  |
| `catWindow` | 331 | — | Builds the catalogue window on the first call (hidden): header buttons, search, categories, grid and the details pane, and wires its events |
| `wireCatalog` | 366 | — | Wires the events of the catalogue window (the list, the cards, the search) |

### src/ui/compact.js (73 строк)

Compact mode of the interface: one button («Компактно» in the first row, then the small round button in the corner), the key F4 and the command КОМПАКТ hide ev…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isCompact` | 17 | — | True while the compact mode is on |
| `syncCompact` | 21 | — | Puts the class and the button state in line with the setting; the field takes the free room and redraws |
| `setCompact` | 36 | — | Turns the compact mode on or off (no argument — switches over), remembers it for the user and redraws the field |
| `defineTools: compact` | 49 | — | Компактный режим интерфейса: скрыть панели и оставить поле · КОМПАКТ |
| `initCompact` | 64 | в | Wires the button and the key F4; restores the remembered mode |

### src/ui/command-line.js (327 строк)

Command line: log, prompt, input parsing, history

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `safeThumb` | 28 | в | A thumbnail read from a catalogue file: only a PNG/JPEG/WebP data URL is allowed |
| `promptText` | 30 | в |  |
| `renderCmdBar` | 44 | — | The bar of the running command over the drawing (cmd.bar()) — modes like fill / contour and the Options Bar of the wall command |
| `refreshPrompt` | 116 | э | (building 1, commands 1, finishes 1, view2d 1) |
| `normIn` | 135 | — |  |
| `parseNum` | 136 | в |  |
| `parsePoint` | 147 | — | Parses a point typed in the command line; a point beyond ±10 km (or not a finite number) is refused with a message |
| `parsePoint0` | 156 | — | Parses a point typed in the command line («x,y», «@dx,dy», «@длина<угол») without the range check |
| `applyOverride` | 176 | в |  |
| `recall` | 193 | в |  |
| `commandLineState` | 195 | в | Mutable state of this module that other modules read or change |
| `submit` | 198 | в |  |
| `initCommandLine` | 270 | в | Wires this module to the page (DOM events, initial UI state) |
| `uiHooks.log` | 281 | — | → log |
| `cmdDialog` | 288 | в | The command line of a phone is not on the screen: it opens as a dialog («Командная строка…» of the burger and of «⋮», the ⌨ of the bottom p… |
| `initCmdDialog` | 301 | в | Builds the header (title, ✕) and the backdrop of the command-line dialog; shown by the CSS of the phone only |

### src/ui/context-menu.js (286 строк)

Context menu and clipboard (copy/paste/duplicate/select similar)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isHostedT` | 27 | — |  |
| `clipHas` | 29 | в | True when the program clipboard has something: the model's or the sheets' |
| `clipSelN` | 32 | в | The number of things Ctrl+C can take now: the selected elements of the model, or of the paper of a sheet (the item and its annotations) |
| `clipCopy` | 34 | в | Copies (cut: cuts) the selection into the program clipboard: on the paper of a sheet the sheet's items, in the model the elements |
| `clipPaste` | 58 | в | Pastes the program clipboard; `at` — the point of the pasting; `here` — the point is set by a menu (on a sheet: paste at once, without wait… |
| `dupSel` | 97 | в |  |
| `selectSimilar` | 103 | в |  |
| `cmdOptions` | 125 | — |  |
| `sendInput` | 134 | в |  |
| `showCtx` | 139 | э | (view3d 1) |
| `CTX` | 274 | в |  |
| `cmdTitle` | 275 | — |  |
| `initContextMenu` | 282 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/forms.js (118 строк)

Generic property forms bound to paths in an element; notes and attached data

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `metaPanel` | 13 | в |  |
| `bindMeta` | 22 | в |  |

### src/ui/help-ui.js (888 строк)

The help of an element or a position (task 13): the section «Справка» in the properties of an element, the mark in a row of the specification, the viewer windo…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hlpName` | 39 | — | The name of an element as the program shows it |
| `hlpRowKey` | 48 | — | The key of a row of the specification: the model of the library, the article or the name (helpPosKey) |
| `hlpDocsOf` | 53 | — | The materials of the library record of a row (`meta.docs`) or [] |
| `hlpTarget` | 62 | — | What a help belongs to: { title, sub, ents (ids), ent (the one element or null), pos (key of the position or ''), docs (of the library) } |
| `hlpAll` | 93 | — | All the materials of a target: of its elements, of its position and of the library |
| `hlpPageUrl` | 102 | — | The address of the help page of a target (mode «ссылка на справку в программе»): the program's address + `#help=<token>` |
| `hlpHere` | 107 | — | The address of the program for the QR (the current page without the hash; a file opened from the disk has none that a phone could use) |
| `hlpFree` | 120 | — | Drops the blob addresses made for the viewer |
| `hlpPdfUrl` | 125 | — | A blob address of a PDF stored as a data URL |
| `hlpRaw` | 134 | — | Marks a string that is ready markup (the pictures of the QR code are built in blocks/views/qr from checked values): for the HTML lint |
| `hlpMark` | 136 | — | The mark of the kind of an item (a letter in a square, no pictures) |
| `hlpViewHtml` | 143 | — | The HTML of the viewer of one item; the zoomable picture is wired by hlpWire |
| `hlpWire` | 168 | — | Wires the picture viewer of a container: wheel zoom about the cursor, drag, the buttons + − Вписать 1 : 1. |
| `hlpFrom` | 243 | — | The scope label of an item |
| `hlpRender` | 252 | — | Draws the list and the viewer (or the form) of the open help window |
| `hlpFormHtml` | 309 | — | The form of adding a material |
| `hlpFormWire` | 327 | — | Wires the form of adding |
| `hlpOpen` | 386 | — | Opens the window of the help of a target: `{ row }` (a row of the specification) or `{ ent }` (an element id); `{ add: true }` opens the fo… |
| `hlpRefresh` | 416 | — | Re-draws the open window of the help after the data changed (undo, an edit elsewhere) |
| `hlpQrDesignLoad` | 423 | — | The memory of the design between the windows (the logo is not kept: it is big) |
| `hlpQrDesignSave` | 432 | — | Saves the design (without the logo) for the next time |
| `hlpDownload` | 438 | — | Hands a text or a data URL to the browser as a file |
| `hlpFile` | 463 | — | A file name from a title: Latin letters, digits, «_» and «-» |
| `hlpOpenQr` | 474 | — | Opens the QR window: the mode («ссылка на справку в программе» with the address of the program, or «прямая ссылка» to an external material)… |
| `hlpPositions` | 656 | — | The rows of the specification that can carry a sticker: { row, T } |
| `hlpOpenStickers` | 674 | — | The window of the stickers: a list of positions with a tick, the size of a sticker, print and file |
| `uiHooks.helpProps` | 758 | — | The section «Справка» of the properties of one element (the list of its own materials, the buttons) |
| `uiHooks.helpBind` | 771 | — | Wires the section «Справка» of the properties |
| `uiHooks.helpBadge` | 801 | — | The mark of a row of the specification: a small button with the number of the materials of the position (the library ones included) |
| `uiHooks.helpOpenEnt` | 811 | — | The card of an element in AR («Справка») opens the same window of the help |
| `uiHooks.helpOpenRow` | 813 | — | A click on the mark of a row opens the help of the position |
| `hlpResolve` | 818 | — | Finds what the token of the page names: { T, items } or null |
| `helpPage` | 832 | — | Shows the card of the help named by `#help=<token>` instead of the interface (no tools, no panels): the title, the position, the materials |
| `hlpUnescape` | 858 | — | A text of an address without the percent codes (UTF-8): what `encodeURIComponent` wrote |
| `helpBoot` | 869 | в | Reads the address of the page: `#help=<token>` shows the card; returns true when it did |
| `uiHooks.helpAfter` | 879 | — | Redraws the open help window when the document changes |

### src/ui/hover-pill.js (103 строк)

One shared highlight pill per group of buttons (docs/UI-LAYOUT.md, «Движение и материал»): an absolutely positioned element that is inside the group, under its…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pillOf` | 27 | — | The pill of a host: found, or made and put first in the host (the owner of the host may have rebuilt its content) |
| `pillTo` | 46 | — | Moves the pill of `host` to `item`: the position and size relative to the host (with its scroll), animated unless the pill was hidden (then… |
| `pillOff` | 67 | — | Fades the pill of `host` (the pointer left the group) |
| `initHoverPill` | 72 | в | Wires the shared pills to every group (once) |

### src/ui/dialog-grid.js (121 строк)

The grid of the rows «label — field» in the inner windows (docs/UI-LAYOUT.md, «Сетка диалогов»)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wordW` | 16 | — | Width of a word in the type of an element, px (0 without a canvas) |
| `fitDialogLabels` | 30 | — | Marks the long labels of the windows under `root`: the label text needs more than two lines in its column of the grid, or one of its words… |
| `cutText` | 56 | — | Full text of a control or a line whose text does not fit it, or '' when all of it is seen |
| `initCutHints` | 75 | — | A text cut with «…» always has its whole text in the hint: the hint is set when the pointer or the focus comes to the control, before the h… |
| `initDialogGrid` | 95 | в | Wires the grid of the windows: the labels are measured when a window opens, changes its content or the window is resized |

### src/ui/hscroll.js (245 строк)

Scrolling of strips that do not fit: the sheet tabs and the common tools of the bottom dock, the tool strip of a phone, the tool column of the desk

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `scrollState` | 15 | — | The scroll state of an element on one axis: `{ pos, max }` (max is 0 when everything fits) |
| `initHScroll` | 28 | в | Makes a strip scrollable and marks its edges |
| `initDrum` | 198 | в | The «drum» of the common tools on a phone: the row snaps (`scroll-snap`, CSS class `drum` of the host), the tool in the middle is large and… |

### src/ui/motion.js (140 строк)

Small movements of the frame (docs/UI-LAYOUT.md, «Движение и материал»): the caption plaque beside a button of the tool column (it replaces the system `title`…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `splitTip` | 16 | — | Splits a caption «Name · command» into the name and the rest (the rest is shown as a small chip, as a shortcut in a menu) |
| `initTips` | 26 | — | Wires the caption plaque `#ktip` for the buttons of the tool column: a mouse or a pen shows it at once (no delay of the system tip), to the… |
| `initFlash` | 83 | — | A press by a finger flashes the button for a moment (class `kflash`, CSS animation); there is no sticky hover on a touch screen |
| `initBusy` | 106 | — | While the field is being panned, zoomed or rotated (a pressed button on the stage, the wheel) the html element carries the class `k-busy` (… |
| `initMotion` | 133 | в | Starts the small movements of the frame (call once at start) |

### src/ui/keyboard.js (260 строк)

Keyboard shortcuts and mode toggles

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `toggleMode` | 43 | в |  |
| `escape` | 52 | в |  |
| `initKeyboard` | 81 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/layer-switch.js (311 строк)

Quick layer switcher over the plan and the 3D view: layers grouped by discipline, each group on / dimmed / off, view presets (planning, finishing and floors, f…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `LSW_GROUPS` | 18 | э | (views 3, drafting 1) |
| `lswVp` | 65 | — | The viewport the popup edits now, or null (the model) |
| `lswShown` | 67 | — | Section state to show: the viewport's own, else what it takes from the model |
| `ovlSet` | 69 | — | Sets the state of a calculation overlay of the model (S.x.ovl; 'on' is not stored); `null` id — all of them |
| `ovlHTML` | 87 | — | HTML of the section «Расчёты и подписи» of the layer popup: every overlay of the registry with «видно / тускло / нет» |
| `lswGroupOf` | 110 | — |  |
| `lswLayers` | 114 | — |  |
| `lswState` | 117 | — |  |
| `lswSet` | 125 | — |  |
| `lswSnap` | 138 | — |  |
| `lswVpDone` | 143 | — | Ends an edit of the sheet viewport: redraw (the model is not touched) |
| `lswPreset` | 148 | — | Applies a preset: groups not mentioned are switched on |
| `lswIsolate` | 157 | — | Isolates the layers of the selection: they stay on, the rest is dimmed |
| `lswRestore` | 173 | — |  |
| `lswApply` | 198 | — |  |
| `lswRender` | 207 | э | (views 1) |
| `lswToggle` | 273 | — |  |
| `initLayerSwitch` | 280 | в | Builds the switcher buttons on the plan and in the 3D bar |

### src/ui/layers-panel.js (120 строк)

Layers panel

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ICON` | 17 | в | UI: layers |
| `renderLayers` | 23 | э | (drafting 1) |
| `toggleLayerLock` | 96 | в | Locks or unlocks a layer (one undo step); the objects of a locked layer leave the selection |
| `setLayerOn` | 102 | в |  |
| `initLayersPanel` | 110 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/layout.js (731 строк)

Frame of the application window (docs/UI-LAYOUT.md): the burger and the header chips (checks, catalogue, level, stage, modes, current layer), drop-downs that o…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `curLayer` | 38 | — | The record of the current layer (S.cur), or the first layer, or null when the project has no layers |
| `renderLayerChip` | 43 | — | Paints the «Слои» chip: colour, eye, lock and name of the current layer |
| `uiHooks.layerChip` | 63 | — | → renderLayerChip |
| `layerChipToggle` | 66 | — | The eye or the lock of the layer chip: switches the visibility / the lock of the current layer |
| `layerChipPick` | 74 | — | Makes the layer with this name the current one (the chip's list); returns true when it exists |
| `checksChipText` | 82 | — | Text of the «Проверки» chip: the count of errors and warnings |
| `fbarState` | 90 | — | Which controls of the panel over the field work in the given view: layers always; «Показать всё» in the plan too; walls cut, ceiling and di… |
| `fitInsets` | 99 | — | Space of the plan canvas taken by the panels floating over it (the panel over the field on top, the dock below, the right panel on a deskto… |
| `uiHooks.fitInsets` | 117 | — | → fitInsets |
| `placeUnder` | 121 | — | Places a floating element under (or above) its anchor, aligned to the anchor's left or right edge, with scroll when it does not fit the win… |
| `closeDropdowns` | 125 | — | Closes every drop-down of the frame (items menu, checks, layers) |
| `uiHooks.closeDropdowns` | 136 | — | → closeDropdowns |
| `popMenu` | 142 | — | Opens a drop-down list under the anchor |
| `popPanel` | 171 | — | Opens a panel (checks or layers) under the anchor; a second press closes it |
| `openIssuesPop` | 185 | — | Opens the checks list under its chip (also from «Сервис → Проверки проекта») |
| `uiHooks.openDropdown` | 193 | — |  |
| `openLayersPop` | 195 | — | Opens the full list of layers and categories under the layer chip |
| `catalogMoreItems` | 205 | — | Items of the «⋮» menu of the catalogue chip: catalogues, the converter, own models |
| `stageMoreItems` | 221 | — | Items of the «⋮» menu of the stage chip: demolition and installation plans, dimension style, annotation scale |
| `modesMoreItems` | 248 | — | Items of the «⋮» menu of the modes chip: all sections on the plan, phase display |
| `layerListItems` | 261 | — | Items of the layer list under the chip: every layer, the current one ticked |
| `dockMoreItems` | 265 | — | Items of the «⋮» menu of the bottom panel: the tools of «Модель», history size, the mode strip (collapsing has its own button) |
| `tabItems` | 274 | — | Items of the sheet list of the collapsed bottom panel: the tabs «Модель» and the sheets, the open one ticked |
| `newSheet` | 281 | — | Adds a sheet through the hidden «+» tab of the tab strip (the one handler of the new sheet) |
| `modeItems` | 288 | — | The items of the mode strip in their order (a mode with its list is one item); «⋮» and the items hidden by their owner are left out |
| `smodesFit` | 292 | — | Shows as many whole items of the mode strip as fit, the rest goes behind «⋮» (the same rule as mbarFit of the menu bar): no item is cut in… |
| `modeMoreItems` | 304 | — | Items of the «⋮» menu of the mode strip: the modes that did not fit, ticked when on; a press does what the button of the strip does |
| `formNow` | 329 | — | The form of the device now: phone, tablet or desk (from <html data-form>) |
| `placeDrawRow` | 336 | — | Puts the row of the drawing and editing tools (`#toolsWrap`) where the device form wants it: the upper row of the status bar (desk, tablet:… |
| `setDock` | 346 | — | Collapses or expands the bottom dock; the choice is kept per device form |
| `toolsOn` | 371 | — | True while the common tools of «Модель» are shown in the bottom panel |
| `setPalette` | 380 | — | Phone: shows or hides the palette of the drawing tools (the section plaque and the strip of tools); it is hidden by default, the choice is… |
| `setTools` | 390 | — | Shows or hides the common tools of «Модель» (button «Модель» of the tab strip, item of the lists); the choice is kept |
| `dockDefault` | 403 | — | Sets the bottom panel to the state stored for the current form (collapsed by default on a tablet and a phone) |
| `typeInCmd` | 411 | — | Opens the command line of the collapsed bottom panel and gives it the keyboard focus (a dialog on a phone) |
| `toggleHist` | 419 | — | Switches the command history between the short and the tall view |
| `toggleStrip` | 426 | — | Shows or hides the mode strip at the bottom edge and remembers the choice |
| `syncDockCur` | 434 | — | Writes the name of the open sheet tab into the collapsed bottom panel |
| `syncFbar` | 442 | — | Greys the controls of the panel over the field that do not apply to the current view |
| `placeV3Menus` | 471 | — | Puts the drop-down menus of the panel over the field under their buttons (on a phone they open as a sheet) |
| `buildPhoneViews` | 497 | — | Builds the view switch inside the panel over the field for a phone, where the mode strip is hidden |
| `syncSideTog` | 525 | — | Sets the «‹» / «›» button of the right panel to the open or closed state of the panel |
| `setViewCard` | 544 | — | Phone: opens or closes the card of the bar over the field («Вид ▾») as a circle from its button (ui/reveal.js); a press on the way turns it… |
| `initLayout` | 565 | в | Wires the frame to the page |

### src/ui/menubar.js (779 строк)

Menu bar and small dialogs

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `run` | 48 | э | (plumbing 1, view3d 1) |
| `clickId` | 52 | — |  |
| `drawModeItems` | 57 | — | «Настройки → Черчение»: the toggles of the mode strip (grid, step, ortho, angles, snap, tracking, …) as menu items |
| `MENUS` | 76 | в |  |
| `insertMenu` | 398 | — |  |
| `fileAct` | 439 | — |  |
| `menubarState` | 444 | в | Mutable state of this module that other modules read or change |
| `syncBurger` | 448 | в | Sets the state of the burger button: «open» while its menu (or the phone drawer) is open; the CSS turns the burger into the logo |
| `renderMbar` | 457 | в |  |
| `isPhoneForm` | 468 | — | Форма «телефон»: безопасно и вне браузера (тесты без DOM) |
| `mbarFit` | 474 | — | The menu bar never runs under its neighbours: the items that do not fit hide behind the «⋮» button (mbarMore lists them) |
| `mbarMore` | 493 | — | The menus hidden by mbarFit, as a list under the «⋮» button; a press opens that menu under the same button |
| `openMenu` | 514 | в | Opens the drop-down of a menu bar item under its button, or under another anchor (the burger opens «Файл») |
| `hideMbmenu` | 548 | в | Hides the list of the menu bar: it shrinks into the circle it grew from (ui/reveal.js); with no motion it hides at once |
| `closeMenu` | 562 | — |  |
| `miniDlg` | 569 | — | A simple window with an HTML body, on the common frame (openWindow); w is an old width in px, mapped to a size class |
| `openUI` | 572 | — |  |
| `openHelp` | 688 | в | The window «Горячие клавиши и команды» (a table of the commands and their aliases) |
| `openAbout` | 710 | — |  |
| `initMenubar` | 723 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/match-props.js (443 строк)

Tool «Копирование свойств» (КОПИРОВАТЬСВОЙСТВА / КС / MA): the properties of one object (the source) are written into other objects of the same kind (the recei…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `kindName` | 79 | — | The name of the kind of an object, as the panel shows it (device kind, fixture kind, «Стена» …) |
| `likeEnt` | 90 | — | Are two objects alike — may the properties of a go into b? |
| `plain` | 98 | — | Text of an HTML piece without tags |
| `matchGroupOf` | 118 | — | The group of properties a control belongs to (MATCH_GROUPS): a text or a dimension — the style; a height mark — the height; then by the wor… |
| `panelControls` | 133 | — | Controls of the panel of an element that write a path or a simple field: reads the HTML of XT.<type>.panel (data-x, data-f) |
| `matchItems` | 176 | — | What of an element the tool can copy: its layer, the simple fields and the path controls of its panel, and the extras of its type (XT.<type… |
| `matchGroupsOf` | 218 | — | The ids of the groups the source has (the window shows these) |
| `writeItem` | 229 | — | Writes one item of the source into the receiver by the writer of the panel |
| `applyMatchProps` | 268 | — | Copies the properties of the source into the receivers (the objects alike to it) as ONE step of the undo: every property of the chosen grou… |
| `mkMatchProps` | 316 | — | The command «Копирование свойств»: the source (the selected object, or the first click), then clicks and boxes over the receivers; ends by… |
| `initMatchProps` | 430 | в | Declares the tool: command, palette entry, icon, help (called once by app/boot.js; the tool sits in the common tools of the «Модель» bar) |
| `defineTools: matchprop в initMatchProps` | 432 | — | Копирование свойств |

### src/ui/mep-dialog.js (431 строк)

Engineering dialog (groups, panel, collector)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mepWindow` | 72 | — | Builds the «Инженерные системы» window once, on the first call (the frame code loads after the start-up code): one row of tabs, the body is… |
| `openMEP` | 90 | э | Opens the engineering window on the tab `t` (the last tab when omitted) (commands 1, plumbing 1) |
| `groupStats` | 96 | э | (electrical 1, views 1) |
| `groupCheck` | 128 | — |  |
| `groupPhaseCell` | 150 | — | The «Фаза» cell of a group row with a three-phase input (TASK-ph1): «авто (Lx)» — spread by the power (`groupPhases`), L1…L3 — by hand |
| `wcCell` | 161 | — | The «Провода» cell of a group row: the colour assigned to the wires of the group (auto / palette / own) and a ⚠ for a colour that is hardly… |
| `renderMEP` | 173 | э | (electrical 1, plumbing 1) |
| `defineTools: panel` | 404 | — | Щит: сборка, 3D, однолинейная схема, проверки и ведомость аппаратов |
| `defineTools: coll` | 415 | — |  |
| `initMepDialog` | 428 | в | Wires this module to the page (the buttons that open the windows; the windows themselves are built on first open) |

### src/ui/object-dialog.js (617 строк)

Object settings dialog: form + 3D / exploded preview

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OD` | 46 | в |  |
| `odSupports` | 57 | в |  |
| `odViews` | 60 | — |  |
| `odWindow` | 89 | — | The object settings window on the common frame (openWindow), built on the first opening: sections list on the left, the form in the middle,… |
| `openObj` | 125 | э | Opens the object settings window for element e (electrical 1, hvac 1) |
| `odInit` | 134 | — |  |
| `odAxisDefault` | 181 | — |  |
| `odBuildObj` | 199 | — |  |
| `odExplode` | 226 | — |  |
| `odRefresh` | 274 | в |  |
| `odFit` | 328 | — |  |
| `odRender` | 348 | — |  |
| `odFormHtml` | 363 | — |  |
| `odBindForm` | 404 | — |  |
| `odBarHtml` | 421 | — |  |
| `odBindBar` | 437 | — |  |
| `od2d` | 466 | — |  |
| `bindXA` | 577 | в |  |
| `labelsApart` | 600 | э | Labels of the parts over a 3D view, moved apart: a label that would cover another drops a row lower (approximate box: 6.5 px a letter at 11… (views 1) |
| `odAxis` | 615 | э | Axis along which the parts of an element are exploded in the object dialog (views 1) |

### src/ui/palette.js (319 строк)

The base palette of the project: 120 RAL Classic colours with the nearest NCS and 8 metal finishes (128 in all)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `H2` | 159 | — |  |
| `lab` | 164 | — | CIE Lab of an sRGB hex (D65) |
| `dE` | 175 | — |  |
| `palInfo` | 178 | в | The palette entry of a colour: exact match → {kind, ...}; otherwise the nearest RAL with exact:false |
| `palLabel` | 200 | в | «RAL 9016 Транспортный белый · NCS S 0500-N» — or the metal name; «≈» when the colour is not from the palette |
| `palClose` | 210 | — |  |
| `palSet` | 215 | — |  |
| `palOpen` | 220 | — |  |
| `initPalette` | 279 | в | Wires the palette to every colour field of the page |
| `palUsed` | 304 | в | Colours used in the project: hex → [elements]; scans the element, its cfg and their nested objects |

### src/ui/pointer.js (569 строк)

Pointer input on the plan: pan, zoom, pinch, selection, grips

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `evPos` | 67 | — |  |
| `updateCursor` | 71 | э | (view2d 1) |
| `zoomPic` | 92 | — | The zoom of the wheel / the pinch: over the selected picture of a sheet it is the zoom of its frame (views/sheet-ui), elsewhere — the zoom… |
| `up` | 95 | — |  |
| `touchCancel` | 145 | — |  |
| `touchDown` | 150 | — |  |
| `touchMove` | 196 | — |  |
| `touchUp` | 228 | — | Returns true when the touch is fully handled here |
| `initPointer` | 278 | в | Wires this module to the page (DOM events, initial UI state) |
| `primaryDown` | 353 | — | The left button / a tap: a point for the command, a grip, a pick, or the start of a selection box |
| `initPointerRest` | 424 | — |  |

### src/ui/profiles-dialog.js (600 строк)

Profiles dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `prMapGeo` | 45 | — | Applies a point transform to the drawing lines and arc centers of a profile |
| `prLines` | 56 | — | The lines of a section: those of the DXF, or the outline when the profile has none |
| `prSnapSet` | 60 | — | Snap candidates of a profile (cached by its geometry): [{k, q}] and the straight pieces for «on the line» |
| `prSnap` | 124 | — | The snap under the cursor (screen px): points first, then the nearest point on a line |
| `prMark` | 161 | — | Snap marker in the usual CAD shapes |
| `prUsage` | 200 | — |  |
| `openProfiles` | 203 | э | Opens the section profiles window (built on the first call, not at start) and selects the profile `id` (commands 1) |
| `prWindow` | 210 | — | Builds the profiles window once: the DXF import button in the header, the list of profiles on the left, the editor of the chosen one in the… |
| `prLibList` | 241 | — | The buttons of the library sections that fit the search text, with a miniature of the section |
| `renderProfiles` | 255 | — |  |
| `drawProfile` | 455 | — |  |
| `initProfilesDialog` | 563 | в | Wires the DXF file input (the window itself is built on the first opening) |
| `uiHooks.openProfiles` | 600 | — | the door and window panels (building) open this dialog through the hook, not through an import of the shell |

### src/ui/properties.js (833 строк)

Properties panel of the selection

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `devDialogPanel` | 86 | э | Form of a device in the object dialog (XT.dev.dialogPanel): the fields, the block of mechanisms, the light options, the panel of its kind (electrical 1) |
| `fieldsFor` | 94 | в |  |
| `fieldGet` | 99 | в | The value a simple field of the panel shows (the type's own `get` first, then the generic reading) |
| `heldUnderSlab` | 172 | — | A typed height held under the slab over the element (XT.<type>.zMax): above it the value is cut and the log says so |
| `fieldSet` | 179 | в |  |
| `titleSelects` | 436 | — | Gives every select of a panel without a hint the full text of its chosen option (the width may cut a long value) |
| `fitLongLabels` | 449 | — | A label that does not fit a third of the row in two lines (measured; without a layout — longer than LONG_LABEL characters) gets the class «… |
| `isBasicField` | 477 | — | Is the field basic (always shown on a phone) or advanced (folded into «Дополнительно»)? |
| `propRowsAdv` | 485 | — | Rows of the fields of one element for the panel: the advanced ones carry class `adv` (hidden on a phone until «Дополнительно» is opened) |
| `propRow` | 499 | в |  |
| `finRow` | 514 | — |  |
| `updateProps` | 525 | э | (building 1, commands 1, electrical 1, plumbing 1, view2d 1, view3d 1) |
| `toCatalog` | 791 | — |  |

### src/ui/recovery-ui.js (145 строк)

Questions about the saved project: what to do after a start that did not finish (a hang while drawing the first frame), what to do when the same project is ope…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `choose` | 15 | — | Asks a question in a window; resolves with the `v` of the pressed button (`dflt` when the window is closed) |
| `downloadProjectCopy` | 36 | — | Saves the text of a project to a file without leaving the page (a copy before the project is replaced) |
| `crashRecoveryScreen` | 56 | в | The previous start did not reach the first frame: 'open' the last project or start 'empty' (the last project is saved to a copy file first) |
| `initRecovery` | 71 | в | Wires the hooks of the model: the question about a second tab and the mark of a failed autosave |
| `uiHooks.tabConflict в initRecovery` | 72 | — |  |
| `uiHooks.saveStatus в initRecovery` | 88 | — |  |
| `uiHooks.fileStatus в initRecovery` | 120 | — |  |

### src/ui/responsive.js (474 строк)

Phones, tablets and laptops with a touchpad

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `respDetect` | 32 | — | Phone / tablet / desktop from the size and the pointer |
| `wheelIsPad` | 55 | э | Is this wheel event a touchpad (two fingers) and not a mouse wheel? (view3d 1) |
| `pad3` | 74 | э | Two fingers on a touchpad in 3D: orbit around the target (Shift — pan) (view3d 1) |
| `syncAdvButtons` | 107 | — | Labels and aria of the folding buttons of the phone: «Дополнительно (N)» of the properties and «Проект / Агент» |
| `initResponsive` | 125 | в | Wires the layout to the device |
| `labelTables` | 438 | — | Phone: the cells of dialog tables get the names of their columns (data-l), so a table can be shown as cards — one card per row, «Автомат: C… |
| `watchTables` | 449 | — |  |
| `wheelModeMenu` | 463 | в | «Настройки» menu: wheel behaviour |

### src/ui/reveal.js (477 строк)

The circular reveal of the side menus: a panel opens as a circle that grows from the button that called it (`clip-path: circle(R at x y)`) and closes by the re…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `reducedMotion` | 13 | — | True when the user asked for no motion (`prefers-reduced-motion: reduce`) |
| `revealMs` | 22 | — | The length of the reveal in ms, from the CSS token `--t-reveal` (340 when the token is missing) |
| `revealEase` | 32 | — | The easing of the reveal, from the CSS token `--e-reveal` |
| `stopReveal` | 45 | в | Stops the circle that is on its way and remembers where it stood (`el.__rvFrom`: radius, centre, box), so that the next revealCircle of the… |
| `revealCircle` | 68 | в | Animates `el` as a circle that grows (`opening`) or shrinks (not `opening`) around the centre of `anchor` (an element, a rect or anything w… |
| `whenHidden` | 125 | в | Runs `fn` when a drop-down list is out of sight: at once when it is hidden, else at the end of its shrink (the content of a list must not g… |
| `popMs` | 131 | в | The length of the reveal of a drop-down list in ms (`--t-pop`, 280 by default) |
| `menuZ` | 143 | — | The layer of the menus (CSS token `--z-menu`, 65 when it is missing) |
| `holdsLayer` | 152 | — | Does the element start its own stacking context that a menu inside cannot leave (a layer number, a transform, a filter, a glass blur)? |
| `menuLift` | 171 | — | Lifts an open menu above the panels |
| `menuDrop` | 185 | — | Takes the lift back when the menu is closed (an ancestor keeps it while another open menu needs it) |
| `menuFit` | 208 | в | Keeps an open menu inside the free part of the window: not past the edge, not over a side panel that stands beside the field (the right `#s… |
| `fitInCard` | 262 | — | A menu in the flow of the phone sheet: its height is limited to what the card shows below its button (it scrolls inside), and the card is s… |
| `pressAnchor` | 285 | — | The rect a list grows from: the button that was pressed a moment ago, else the point of the press, else null (the caller uses the list's co… |
| `popReveal` | 302 | — | Makes a drop-down list open and close as the circular reveal (docs/UI-LAYOUT.md, «Движение и материал») without changing the code that show… |
| `initPopReveal` | 352 | в | Wires the reveal into every drop-down list of the page (the lists that exist and the ones added later) and tracks the presses |
| `shownIn` | 377 | — | The elements inside `el` that can be seen, with their opacity now |
| `morphBox` | 392 | в | Changes the state of a box (`change()` toggles the classes) and animates its size from the old to the new one; what appears in it fades in,… |
| `morphEnd` | 440 | — | The end of a morphBox: no inline style and no marks are left |
| `settledRect` | 455 | в | The box of an element as it will be when its movement is over: the end size of a morphBox and the end of a running CSS transition of `trans… |

### src/ui/rot-widget.js (165 строк)

Corner widget of the screen rotation: a compact plaque in the bottom-right corner of the plan field (and of the active viewport window of a sheet) with the com…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rwSvg` | 19 | — | Wraps SVG path markup into a 20×20 stroke icon (returns the markup string) |
| `rwWanted` | 38 | — | True when the widget belongs to the current view: a plan (alone or beside 3D), or an active viewport window of a sheet |
| `rwBelow` | 44 | — | What the widget gives way to, from the bottom up: the bottom panel, the command line over it and the row of actions of the selected object… |
| `rwAvoidDock` | 46 | — | Moves the widget above the bottom panel and the row of actions when they would share the corner (a narrow field or an open right panel) |
| `rwUpdate` | 65 | — | Redraws the widget from the current angle and view; cheap, runs on a timer and after clicks |
| `rwApply` | 88 | — | Turns the screen to an absolute angle (degrees) and refreshes |
| `rwEditValue` | 94 | — | Replaces the angle text by an input; Enter applies, Esc or leaving cancels |
| `initRotWidget` | 123 | в | Builds the widget once and starts its refresh |

### src/ui/screen-hide.js (140 строк)

On-screen visibility of single objects: «Скрыть выделенное», «Скрыть остальное», «Скрыть всё», «Вернуть всё» and «Показать выделенное» (zoom to the selection)…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hideRefresh` | 20 | — | Shows what the buttons changed: selection without hidden objects, plan, 3D, plaque |
| `hideBadge` | 30 | — | Updates the plaque over the field: counts of hidden and faded objects; hidden when there are none |
| `hideSelected` | 41 | — | «Скрыть выделенное»: the selected objects (and the openings in them) are neither drawn nor picked |
| `hideOthers` | 49 | — | «Скрыть всё, кроме выделенного»: the rest is faded and cannot be picked; the selection stays as it is |
| `hideEverything` | 57 | — | «Скрыть всё»: every model object of the level is hidden, the field is empty |
| `hideRestore` | 63 | — | «Вернуть всё»: everything hidden or faded by these buttons is shown as it was |
| `showSelected` | 71 | — | «Показать выделенное»: the plan and the 3D camera are fitted to the selection (on a sheet only inside an active view window: the selection… |
| `instant` | 82 | — | Command that runs fn at once and starts nothing to wait for |
| `defineTools: hidesel` | 91 | — | Скрыть выделенное: объекты не рисуются и не выбираются, только на экране (в листы, печать и экспорт не попадает) |
| `defineTools: hideoth` | 98 | — | Скрыть всё, кроме выделенного: остальное тусклое и не выбирается, выделенное как есть |
| `defineTools: hideall` | 104 | — | Скрыть всё: поле пустое, только на экране |
| `defineTools: hideoff` | 110 | — | Вернуть всё: снять скрытие и приглушение, сделанные кнопками видимости |
| `defineTools: zoomsel` | 116 | — | Показать выделенное: масштаб и центр по выбранному объекту или группе; в 3D камера нацеливается на него |
| `initScreenHide` | 126 | в | Plaque «Скрыто: N» over the field; a click returns everything |
| `afterChange(order 60) в initScreenHide` | 136 | — |  |

### src/ui/screen-rotate.js (128 строк)

Screen rotation of the 2D plan: the command ПОВОРОТЭКРАНА (angle by number, [Линия] — a wall or a line becomes horizontal, [+90], [−90], [Сброс]), the item of…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `degOf` | 18 | в | Angle in degrees in (−180, 180] |
| `curAngle` | 25 | в | The angle (rad) of the screen, or of the active viewport window of a sheet: the command acts on the window there |
| `setScreenAngle` | 33 | в | Sets the screen angle (degrees, counter-clockwise: how far the model is turned on the screen) and reports it |
| `lineDirAt` | 47 | — | The direction (rad, in (−π/2, π/2]) of the straight piece of the element nearest to the point p, or null when the element has none |
| `startRotLine` | 66 | в | Starts ПОВОРОТЭКРАНА already in the [Линия] step (the «по линии» button of the corner widget) |
| `mkRotScreen` | 71 | — | Command ПОВОРОТЭКРАНА: an angle, or [Линия] (a click on a wall or a line makes it horizontal), [+90], [−90], [Сброс] |
| `defineTools: rotscr` | 114 | — | Повернуть экран: на сколько градусов повернут план на экране (модель, чертёж и печать не меняются); [Линия] — стена или линия станет горизо… |
| `initScreenRotate` | 128 | в | Anchor for app/boot.js: the command is registered when the module loads, before the «Сцена» tile is built |

### src/ui/short-labels.js (282 строк)

Short labels for the interface

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SHORT` | 9 | в | Full text → short label |
| `shortOf` | 203 | — |  |
| `apply` | 211 | — |  |
| `scan` | 240 | — |  |
| `initShortLabels` | 247 | в | Watches the page and shortens labels as panels are rebuilt |

### src/ui/side-panel.js (538 строк)

Side panel: tools of the workspace, help, issues

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `renderTools` | 51 | в |  |
| `formOf` | 136 | — | Device form from <html data-form> (desk when not set) |
| `sideW` | 141 | — | Sets the width of the right panel (px); a width of 0 or less closes the panel |
| `setSideOpen` | 155 | — | Opens or closes the right panel (all forms); on a desktop the choice is remembered |
| `initSide` | 167 | в | Wires the right panel: the toggle, the width grip; the panel is closed unless it was left open |
| `renderWS` | 228 | э | (drafting 1, view3d 1) |
| `renderHelp` | 460 | в |  |
| `selectAndShow` | 468 | э | (hvac 2, agent 1, building 1, electrical 1, plumbing 1, views 1) |
| `showTab` | 483 | в | Shows a tab: «Проект» and «Агент» in the right panel; «Проверки» and «Слои» are drop-downs of the header |
| `renderIssues` | 495 | э | (checks 1) |
| `afterChange(order 20)` | 527 | — |  |

### src/ui/skins-panel.js (376 строк)

«Свои модели изделий»: the list of factory parts whose graphics can be replaced by a catalogue model (slots of core/skins.js), the assignment of a model to a p…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `skMixSlots` | 41 | — | Mixer models come from the sanitary library of the project and the browser: declared when the project is there |
| `skinSlotsInit` | 70 | в | Declares the slots of every module that can draw a user model |
| `skEnsure` | 164 | — | Builds the «Свои модели изделий» window once (hidden): the list of parts on the left, the seating of the chosen part in the main pane |
| `openSkins` | 189 | в | Opens the dialog; slot — the part to show, asset — a catalogue model to offer for it |
| `skList` | 199 | — |  |
| `skNum` | 225 | — |  |
| `skBody` | 226 | — |  |
| `skRedraw` | 282 | — |  |
| `skAssign` | 293 | — |  |
| `skClick` | 305 | — |  |
| `skChange` | 330 | — |  |
| `initSkins` | 348 | в |  |
| `skinsCount` | 366 | — | How many parts use their own models now (for the catalogue card) |
| `defineTools: skins` | 369 | — | Свои модели изделий: своя графика розеток, рамок, смесителей, деталей коллектора, ручек и петель |

### src/ui/solid-editor.js (1937 строк)

Editor of solid bodies («Тело»), modelled on SketchUp: - draw on any face (or on the floor / a wall around the body): rectangle, line (polygon), circle; - Push…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sm4mul` | 52 | — |  |
| `sm4persp` | 58 | — |  |
| `sm4ortho` | 62 | — |  |
| `sm4look` | 65 | — |  |
| `sm4inv` | 88 | — |  |
| `hexRGB` | 206 | — |  |
| `openSolidEditor` | 262 | э | (commands 1) |
| `solCur` | 280 | — |  |
| `buildDialog` | 286 | — | Builds the solid editor window on the common frame: views are the tabs, tools on the left, the stage with its toolbar, the side panel on th… |
| `solSetTool` | 348 | — |  |
| `solSetView` | 356 | — |  |
| `fitCamera` | 364 | — |  |
| `solResize` | 379 | — |  |
| `eyeOf` | 394 | — |  |
| `updMatrices` | 401 | — |  |
| `sproj` | 413 | — | World → screen px (x, y, depth) |
| `rayAt` | 422 | — | Screen px → ray { o, d } |
| `contextPolys` | 439 | — |  |
| `buildScene` | 477 | — |  |
| `outlineSegs` | 513 | — | Outline of coplanar convex fragments (2D): the parts of fragment edges that are not shared with another fragment |
| `faceName` | 558 | — | Readable name of a face: side by its normal + the history element it came from |
| `solRenderAll` | 577 | — |  |
| `renderGL` | 598 | — |  |
| `layoutSegs` | 719 | — | Grid lines of a face layout clipped to the face polygons, in world coordinates (lifted 0.6 mm off the face) |
| `clipSeg` | 743 | — | Cyrus–Beck: segment a–b clipped by a convex polygon (any orientation) |
| `ovCtx` | 774 | — |  |
| `renderOverlay` | 782 | — |  |
| `sk3` | 880 | — |  |
| `drawDim3` | 881 | — |  |
| `hitPoly` | 923 | — | Ray vs convex polygon |
| `pickFace` | 943 | — | Nearest face under the cursor: body face, context wall or floor |
| `snapAt` | 959 | — | Inference points near the cursor (vertices, midpoints, on-edge) |
| `onPlane` | 1002 | — | Point on a plane frame under the cursor |
| `to2` | 1009 | — |  |
| `r5` | 1013 | — |  |
| `updateHover` | 1015 | — | Hover state: face, snapped point, axis lock relative to the draft origin |
| `frameForFace` | 1057 | — | Frame of the face under the cursor for drawing: u horizontal, v up (or x / y on horizontal faces) |
| `solOnWheel` | 1065 | — |  |
| `solOnDown` | 1081 | — |  |
| `solOnUp` | 1096 | — |  |
| `solOnMove` | 1099 | — |  |
| `solOnKey` | 1136 | — |  |
| `cancelDraft` | 1154 | — |  |
| `solHint` | 1158 | — |  |
| `solClick` | 1165 | — |  |
| `removeFeature` | 1256 | — |  |
| `inside2` | 1267 | — |  |
| `drawClick` | 1277 | — | drawing tools: rectangle, line (polygon), circle — sketches on a plane |
| `rectPts` | 1304 | — |  |
| `circPts` | 1305 | — |  |
| `finishSketch` | 1310 | — |  |
| `updateDraft` | 1324 | — |  |
| `pushClick` | 1384 | — | push / pull and inserts |
| `commitPush` | 1415 | — |  |
| `faceLoops` | 1437 | — | Boundary loops of a face (merged convex fragments): outer loop and holes, in world coordinates |
| `simplify` | 1476 | — |  |
| `applyVCB` | 1488 | — | measurements box |
| `solRenderSide` | 1516 | — |  |
| `unfoldLayout` | 1618 | — | Faces laid out on a sheet: visible faces first (walls of the body), each with its 2D outline and offset |
| `renderUnfold` | 1645 | — |  |
| `drawDim2` | 1790 | — |  |
| `unfoldClick` | 1820 | — | Unfold: dimension tool (snap to outline vertices, layout corners and points) |
| `exportSVG` | 1862 | — |  |
| `initSolidEditor` | 1907 | в | Wires double solClick on a body in the plan and the «Открыть редактор» buttons |
| `solidPushFace` | 1914 | в | Test hooks (no DOM): apply a push/pull on a face of a body programmatically |
| `solidPushRect` | 1926 | в | Test hook: a rectangle sketch on a face (centre cu, cv in the face frame, size w × h) pushed by d |
| `solidEditorState` | 1937 | в |  |

### src/ui/spec-catalog.js (38 строк)

Specification section «Мебель и оборудование из каталога»: the catalog instances (type inst) with article and price; docs/spec.js sorts the rows by layer and t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('catalog')` | 11 | — | порядок 10000, «Мебель и оборудование из каталога» |

### src/ui/spec-colors.js (61 строк)

Specification section «Цвета и покрытия (RAL Classic / NCS)»: the colours of the elements (RAL Classic and NCS for paint colours, the name for metals), summed…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('colors')` | 10 | — | порядок 9000, «Цвета и покрытия (RAL Classic / NCS)» |

### src/ui/spec-thumbs.js (400 строк)

Miniatures of the specification rows, rendered from models (owner 2026-12-05: «миниатюры снимаются с моделей»)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `stNorm` | 25 | — | A name for comparison: lower case, «ё» = «е», one space |
| `stHash` | 32 | — | Small string stHash (the cache key of an object: the same parameters give the same picture) |
| `thumbObjKey` | 66 | — | The cache key of the picture of an element: its type and everything but the place |
| `stNameOf` | 70 | — | The name of an element as its type gives it (the line «Выбрано»), '' when the type has none |
| `stNameMatch` | 79 | — | The row names the element itself: the name starts with the name of the element (or the other way round, up to « · ») |
| `stDia` | 95 | — | Fields of a number from a name: «Ø250», «DN110», «Ø16×2»; null when none |
| `stSample` | 100 | — | The sample of a running material for a row (a pipe, a cable, a corrugated tube, a duct, a bend, a profile, a sheet, a plate of a finish), o… |
| `stPipeColor` | 151 | — | Colour of a pipe by its system |
| `stPlan` | 158 | — | The plan of one row (see ui/spec-thumbs.js, head): { key, kind: 'asset' \| 'lib' \| 'obj' \| 'sample', … } or null |
| `sampleModel` | 202 | — | The meshes of a sample of a running material (along X, Z up), with the box: { meshes, bbox, tris } or null |
| `stLibThumb` | 326 | — | A picture of a model of the library by its id: null when it cannot be drawn, undefined while the geometry is not loaded |
| `stObjThumb` | 340 | — | A picture of an element of the project alone: its build3 in a scene without the surroundings (the elements of other levels are found by the… |

### src/ui/text-styles-dialog.js (264 строк)

The window «Стили текста и размеров» (Настройки → Текст и размеры; also from the sheet menu and the panel of the dimension): the default style of new texts (S.…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dimSampleSvg` | 23 | в | SVG of the sample dimension by the current style of the document (the same geometry and endings as on the plan) |
| `textSampleHtml` | 48 | в | HTML of the sample text by the default text style |
| `tsRaw` | 56 | — | Markup that is already escaped (the lint of templates knows this name) |
| `tsSel` | 58 | — | Select of the window (all texts escaped): key, [value, name] list, current value |
| `tsNum` | 61 | — | Number input of the window: key, value, step |
| `tsChk` | 64 | — | Checkbox of the window: key, state |
| `tsFl` | 66 | — | Labelled control of the window (the control is already escaped markup) |
| `tsTextForm` | 68 | — | Form of the tab «Текст» |
| `tsDimForm` | 105 | — | Form of the tab «Размеры» |
| `tsFontsForm` | 160 | — | Tab «Шрифты»: the list with the state of every font and its sample |
| `openTextStyles` | 180 | в | Opens the window «Стили текста и размеров» |
| `tsFill` | 218 | — | Redraws the body of the window for the current tab |
| `tsSampleHtml` | 236 | — | Sample of the current tab (text, dimension or nothing for the font list) |
| `tsTouch` | 240 | — | Redraws what shows the styles: the plan, the sheets (their cache), the sample |
| `tsPut` | 246 | — | Writes the changed control of the form into the document |
| `uiHooks.dimStyle` | 263 | — |  |
| `uiHooks.textStyles` | 264 | — | → openTextStyles |

### src/ui/theme.js (308 строк)

UI settings and themes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `UI_DEF` | 13 | в | menu bar (Файл / Правка / Вид / Вставка / Сервис / Настройки / Справка) interface settings (theme, drawing background, grid, accent, icons,… |
| `themeState` | 26 | э | Mutable state of this module that other modules read or change (building 2, drafting 1, electrical 1, view2d 1, view3d 1) |
| `THEMES` | 40 | в |  |
| `ICONS` | 165 | в |  |
| `lumOf` | 171 | — |  |
| `contrastOf` | 177 | — | Contrast ratio of two #rrggbb colours (WCAG) |
| `accentText` | 186 | — | Accent for text on the surfaces of the frame: the accent mixed with black (light themes) or white (dark ones) until it has 4.8:1 on every s… |
| `CANV_LIGHT` | 206 | э | (finishes 1) |
| `paperColors` | 208 | э | Paper colours for sheets: dark ink on white; returns a restore function (io 1, views 1) |
| `applyUI` | 224 | в |  |
| `saveUI` | 280 | э | (building 1, view3d 1) |
| `inkC` | 288 | э | (io 1, view2d 1) |

### src/ui/tool-groups.js (225 строк)

Split-button tool groups and repeat of the last tool

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `GRP` | 14 | э | split-button tool groups (AutoCAD-style flyouts) + repeat of the last tool with its settings (commands 1) |
| `GRPL` | 64 | в |  |
| `grpLabel` | 80 | — |  |
| `grpItems` | 86 | — |  |
| `grpCur` | 91 | — |  |
| `grpOf` | 95 | — |  |
| `grpPaint` | 102 | — |  |
| `grpSet` | 112 | — |  |
| `grpNote` | 121 | — |  |
| `grpMenu` | 131 | — |  |
| `grpBtn` | 157 | в |  |
| `LASTRUN` | 201 | в | repeat the last tool with the same settings (Space / Enter on an empty command line) |
| `noteRun` | 215 | э | (commands 1) |

### src/ui/toolbar.js (365 строк)

Toolbar: icons, buttons, snap popup

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TOOL_SVG` | 33 | э | UI: tools, status, menus (commands 1) |
| `TOOLS` | 64 | в |  |
| `tb` | 96 | в |  |
| `syncTools` | 97 | э | (commands 1) |
| `syncModes` | 112 | в |  |
| `renderOsPop` | 137 | — |  |
| `hideMenus` | 148 | э | (building 2, electrical 1, hvac 1, plumbing 1) |
| `placePop` | 170 | э | Shows a floating list at the point (x, y), moved and limited so that it stays inside the window (uikit/popfit.js) (building 2, electrical 1, hvac 1, plumbing 1) |
| `showSnapMenu` | 173 | в |  |
| `newProject` | 185 | — | «Новый чертёж»: the empty document (emptyDocument, as at a start without the example) in one undo step; leaves a sheet for the model plan |
| `initToolbar` | 202 | в | Wires this module to the page (DOM events, initial UI state) |

### src/ui/vault-ui.js (237 строк)

The windows of the vault (core/vault.js): the password question at start, the password of an encrypted file, «Защита паролем» — set, change or remove the proje…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vuCss` | 33 | — |  |
| `vuResave` | 41 | — | Writes everything stored again with the current key |
| `vaultUpgrade` | 49 | в | After the start: a password storage of an earlier version is re-encrypted with the current PBKDF2 count (SEC-17) |
| `vaultLockNow` | 60 | — | «Заблокировать»: writes the project, forgets the keys in memory and covers the program until the password is entered |
| `vaultLockScreen` | 73 | в | The question at start; resolves when the storage is open (or wiped by the user) |
| `vaultAsk` | 109 | э | Asks the password of an encrypted file: a string, or null when cancelled (io 1) |
| `vuBody` | 144 | — |  |
| `vuFoot` | 161 | — | Footer buttons of the «Защита паролем» window: set / change the password and, when one is set, remove it |
| `openVault` | 175 | в | Opens the «Защита паролем» window: the state of the password and the buttons to set, change or remove it |
| `defineTools: vaultlock` | 225 | — | Заблокировать: забыть ключ в памяти до ввода пароля проекта |
| `defineTools: vault` | 231 | — | Защита паролем: шифрование проекта в браузере и файлов «.kontur» |

### src/ui/wall-types-dialog.js (983 строк)

Wall types dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wtUsage` | 53 | — |  |
| `sheetOpts` | 54 | — |  |
| `openWT` | 60 | э | Opens the wall types window (built on the first call, not at start: the frame code is loaded after the start-up code) and shows the type `i… (building 1, commands 1) |
| `renderWT` | 66 | — |  |
| `wtEditor` | 95 | в |  |
| `drawSection` | 364 | — |  |
| `wtWindow` | 450 | — | Builds the wall types window once: three creation buttons in the header, the list of types on the left, the editor of the chosen type in th… |
| `wtNewKnauf` | 476 | — | Adds a Knauf partition type (С112) and selects it |
| `wtNewCustom` | 494 | — | Adds an empty custom wall (constructor) type and selects it |
| `wtNewComposite` | 513 | — | Adds a composite wall type «основа + нарост» — the example of the owner (CTPL.gb200bu200: aerated concrete 200 and a plasterboard build-up… |
| `wtNewLayers` | 529 | — | Adds a layered wall type (plaster, aerated concrete, plaster) and selects it |
| `opt` | 551 | — |  |
| `ctLayerColor` | 555 | — |  |
| `BU_DEF` | 563 | — | The build-up a side gets when it is switched on in the form (the example of the owner: 200 mm of plasterboard on ПС 50) |
| `buFreeProf` | 572 | — | What the hint of a build-up that works as a partition says about its profile: a ceiling profile (ПП 60/27) cannot stand without hangers, th… |
| `buHTML` | 594 | — | The form «Основа и нарост на каркасе» of the constructor (ws2: a composite wall is configured without assembling the layers by hand): the m… |
| `ctEditorHTML` | 689 | — |  |
| `ctConsHTML` | 807 | — | Per m² materials of a custom type (shown in the dialog; the specification uses the same rules) |
| `ctBind` | 838 | — |  |

### src/ui/workspaces.js (540 строк)

Workspaces (which tools are shown), tooltips, help texts, flyouts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TT` | 17 | э | (drafting 2, commands 1) |
| `WSDEF` | 26 | в | Workspaces |
| `WS` | 139 | в | Workspaces with the flat tool list (`\|` between groups) kept for older callers |
| `DRAW_ROW` | 148 | в | The always-visible row of the status bar (drawing and editing tools): groups `[caption, tools]` |
| `TLBL` | 160 | в | Short names of the toolbar buttons (shown next to the icons) |
| `HELP` | 321 | в |  |
| `CMDHELP` | 335 | э | (commands 1) |
| `curWS` | 416 | э | (views 1) |
| `setWS` | 422 | э | (electrical 1, hvac 1, views 1) |
| `wsApply` | 437 | — | The plan shows the engineering section of the workspace: hidden elements leave the selection, the plan redraws |
| `uiHooks.entAdded` | 447 | — |  |
| `initWsView` | 453 | в | «Все разделы»: every engineering section on the plan at once (slower on a full house) |
| `toolBtn` | 468 | в |  |
| `FLY` | 490 | э | (commands 1) |
| `flyMenu` | 505 | — |  |
| `defineTools: finish` | 526 | — | Отделка стен: покраска, плитка, панели — на сторону стены или зоной |
| `defineTools: joinwalls` | 530 | — | Состыковать стены: свободные концы — в углы и примыкания (выделенные или все на этаже) |
| `defineTools: pline` | 534 | — | Полилиния: отрезки, дуги, скругление |
| `defineTools: arc` | 537 | — | Дуга (варианты построения) |
