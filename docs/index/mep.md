# Указатель блока mep — MEP-режим

Паспорт блока: `src/blocks/mep/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/mep/mepm-core.js (407 строк)

The state of the MEP mode and its operations over the assembly being edited (no DOM, no 3D): the mode is a state of the main 3D scene, not a part of the docume…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPM` | 35 | э | The state of the MEP mode (not a part of the document) (shell 1) |
| `mepmAsm` | 78 | э | The assembly being edited (re-read by id: undo replaces the elements), or null (shell 1) |
| `mepmSys` | 83 | э | The record of the system of the mode (asmSys) (shell 1) |
| `mepmCfg` | 85 | в | The configuration being edited: the assembly, or an empty one while there is none |
| `mepmSub` | 88 | в | The difference a − b of two 3D points |
| `mepmDot` | 90 | — | The mepmDot product of two 3D vectors |
| `mepmPorts` | 96 | э | The ports of the assembly e in its own axes with their state for the picking and the overlay: [{ part, port, p, d, tip, q, state }]; state:… (shell 1) |
| `mepmXPorts` | 122 | в | The ports of the other elements of the level the assembly may dock with (fixtures, risers, other assemblies) in the medium of the system: [… |
| `mepmFit` | 156 | — | The ports of a part of the palette (item: { kind, prm }) in the order in which they are tried against the port tq of the target: those the… |
| `mepmLevel` | 177 | — | Turns the new part id about its joined port `pivot` so that its free port `port` looks level (a horizontal run goes on from it) when the tu… |
| `mepmInsert` | 194 | э | Puts a part of the palette into the free port ref of the configuration c (the chain of the core: asmChain) by the port the rules allow (tab… (shell 1) |
| `mepmStartAt` | 215 | э | Starts from the port xp of another element (mepmXPorts): the part of the palette stands with its allowed port on the port of the element an… (shell 1) |
| `mepmCarry` | 269 | — | The ids of the parts that hang on the ports of the part id other than the port keep (they move with the part) |
| `mepmAnchor` | 281 | — | The joined port of the part id that a turn or a slope keeps in place: its docked port (a fixture does not move); else the linked port behin… |
| `mepmTurn` | 292 | э | Turns the part id by deg degrees about the axis of its joined port (what hangs on its other ports turns with it); a free part turns about i… (shell 1) |
| `mepmRun` | 303 | э | The run of a straight piece: { a, b (its ends, the axes of the assembly), len, hl (the horizontal length), i (the slope along the flow: pos… (shell 1) |
| `mepmSetSlope` | 322 | э | Sets the slope i (a fraction: 0.02 is 20 mm per m) of the horizontal piece id: the piece turns about a horizontal axis through its joined e… (shell 1) |
| `mepmDelete` | 337 | в | Deletes the parts ids with the fasteners that stand on them and the dockings of their ports |
| `mepmDockAll` | 346 | в | Docks every free port of the assembly that stands on a port of another element (within tol mm); returns the number of the new dockings |
| `mepmPartInfo` | 355 | э | The settings of the part id for the panel: { id, k, name, art, dn (text), ang, len, stock, cut, run (mepmRun), family ([{ kind, prm, n, art… (shell 1) |

### src/blocks/mep/mepm-ed.js (823 строк)

The editor of the MEP mode: the common editor of an assembly (blocks/assembly/asm-ed.js — the same one the constructor of the collector works on) over the adap…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPUI` | 63 | в | What the panels of the mode give to the editor (mepm-ui.js fills it): side(), toolbar(), hint(text), dyn(ch, label) |
| `MEPC` | 65 | э | The remarks of the assembly being edited (asmChecks), refreshed after every change (shell 1) |
| `mepmKit` | 85 | — | The kit of the system of the mode |
| `mepmAt` | 87 | — | The point a moved along d by s |
| `mepmClone` | 89 | — | A deep copy of plain data |
| `mepmRefresh` | 95 | э | Rebuilds the state of the mode after the document changed (an operation, an undo, a redo): the assembly is read again, the ids that are gon… (shell 1) |
| `mepmOp` | 127 | — | Runs a change of the assembly being edited as one undo step (the fasteners follow their pipes; dock — the free ends that stand on the ports… |
| `mepmAlong` | 154 | — | The distance from the end a of the pipe pt to the point of a pick (mepmPickAt) along the pipe, mm |
| `mepmSide` | 161 | — | The direction a branch looks to: across the pipe axis z (to the side in the plan; for a vertical pipe along x), turned about the pipe by an… |
| `mepmAfterPut` | 171 | — | After a part or a line was put: the selection and the active port are set, the mode is refreshed |
| `mepmFixText` | 611 | в | The fixing of a fastener in words: «Хомут DN50 → стена, шпилька 120 мм» |
| `MEPED` | 665 | э | The common editor of an assembly over the main 3D scene (shell 1) |
| `mepmArm` | 668 | э | Arms the insert of a part of the palette: item { kind, prm, n, fit } (shell 1) |
| `mepmLineTool` | 684 | э | Starts the command «Труба линией» of DN d (from the active port when there is one) (shell 1) |
| `mepmPartTurn` | 698 | э | Turns the part id by deg degrees about its joined port (a fastener — about its pipe) (shell 1) |
| `mepmPartSwap` | 706 | э | Replaces the part id by the part repl of its family ({ kind, prm }) (shell 1) |
| `mepmPartLen` | 720 | э | Sets the length of the piece id, mm (the end joined first stays, what hangs on the other end moves with it) (shell 1) |
| `mepmPartSlope` | 734 | э | Sets the slope of the horizontal piece id: v in the unit ('mm' — mm per m, 'pc' — per cent) (shell 1) |
| `mepmCmd` | 741 | э | A command of the bar or of a panel by its name (shell 1) |

### src/blocks/mep/mepm-mode.js (400 строк)

The MEP mode as a state of the main 3D scene: the entry (the command «МЕП», «Открыть в MEP» of an assembly, «Собрать отсюда» of a fixture or a riser) and the e…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `denseMat` | 34 | — | The material of the structures in the preset «С конструкциями»: denser than the ghost of the network view |
| `asmsOf` | 46 | — | The assemblies of a system on the current level |
| `mepmCanOpen` | 48 | э | What the mode opens for the element e: 'asm' — an assembly («Открыть в MEP»), 'port' — an element with ports of a system («Собрать отсюда»)… (shell 2) |
| `mepmEnterFor` | 59 | э | Enters the mode for the element e: its assembly is opened, or the assembly is started from its port (shell 1) |
| `roomBox` | 68 | — | The box of the cut by the room of the assembly (the level): { x0, y0, x1, y1 } with a margin, or null |
| `mepmShow` | 88 | э | Sets what is shown: 'sys' \| 'fix' \| 'all' \| 'str' (shell 1) |
| `mepmScope` | 95 | э | Sets the cut of the view: 'room' \| 'level' \| 'house' (shell 1) |
| `mepmEnter` | 111 | э | Enters the MEP mode (shell 1) |
| `mepmExit` | 162 | э | Leaves the MEP mode: the view comes back as it was, the assembly is selected as one object of the project (shell 1) |
| `mepmVariant` | 188 | э | Switches the variant of the system of the mode on the level: 'auto' — the auto route (the mode is left: it is a manual one), 'man' — the as… (shell 1) |
| `mepmFromAuto` | 208 | э | «Открыть автотрассу в MEP»: the auto route of the system on the level becomes an assembly — its pieces and fittings become parts at their p… (shell 1) |
| `portEnts` | 247 | — | The ids of the elements that have ports of the system (fixtures, risers): shown by the preset «Система + приборы» |
| `uiHooks.v3Look` | 249 | — |  |
| `uiHooks.v3Clip` | 262 | — |  |
| `uiHooks.mepOn` | 274 | — | The generators of the auto routes ask it: the reason they do not run while the mode is on |
| `uiHooks.v3Tap` | 278 | — |  |
| `uiHooks.v3Hover` | 299 | — |  |
| `uiHooks.v3Dbl` | 314 | — |  |
| `mepmKey` | 323 | — | The keys of the mode from the whole page (capture): Esc steps the command back, then leaves the mode; the keys of the editor do not reach t… |
| `mepmDocChanged` | 364 | — | After the document changed by something else than the mode (undo, redo, a change of the level): the mode re-reads its assembly |
| `afterChange(order 90)` | 370 | — | → mepmDocChanged |
| `afterRestore(order 90)` | 371 | — | → mepmDocChanged |
| `bus.on('mep:open')` | 372 | — |  |
| `defineTools: mep` | 375 | — |  |
| `initMepMode` | 389 | э | Wires the mode to the page: the keys and the switch «Архитектура / Инженерия (MEP)» of the header (shell 1) |
| `bus.on('mep:mode') в initMepMode` | 393 | — |  |

### src/blocks/mep/mepm-ui.js (463 строк)

The panels of the MEP mode over the main 3D window: the mepmBarDraw of the mode (the switch «Архитектура / Инженерия (MEP)», the system, what is shown, the cut…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPACT` | 29 | в | What the mode asks of its owner (mepm-mode.js fills it): exit(), show(v), scope(v), variant(v), fromAuto() |
| `mepmHtml` | 32 | — | Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint |
| `mepmNum` | 34 | — | A number with the decimal comma |
| `mepmDnOf` | 60 | — | The DN of a palette item: the diameters of its ports |
| `palItems` | 62 | — | The palette of the system filtered by the DN of the mode and the search text, by families: Map fit → items |
| `palHTML` | 73 | — | The palette (left): the series, the DN chips, the search, the families with their parts |
| `mepmRow` | 111 | — | A row «label : value» of the property panel |
| `partHTML` | 113 | — | The panel of the selected part: its settings (the fields are not built in the view-only mode) |
| `asmHTML` | 199 | — | The panel of the assembly: the composition, the dockings, the fasteners by the step, the remarks |
| `mepmSideDraw` | 252 | — | Refreshes the property panel (right) |
| `mepmBarDraw` | 269 | — | Refreshes the mepmBarDraw of the mode (the variants, the auto route button) and marks the active command; redraws the palette marks |
| `mepmHintSet` | 302 | — | Shows a hint of the command in the line at the bottom |
| `mepmDynOpen` | 308 | — | Opens the field of the typed number with the first character (the length of a line, the angle of the turn of a part) |
| `mepmSelPart` | 338 | — | The part of the selection the panel shows (one selected part), or null |
| `mepmBind` | 343 | — | Wires the panels of the mode (delegation on the root) |
| `mepmUIOn` | 421 | в | Builds the panels of the mode over the 3D window |
| `mepmUIOff` | 460 | в | Removes the panels of the mode |

### src/blocks/mep/mepm-view.js (420 строк)

The view of the MEP mode in the main 3D scene (three.js): the projection of a point and the ray of the cursor in the axes of the assembly being edited, the par…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPV` | 16 | э | The data of the overlay that are rebuilt after every change: the ports of the other elements, the parts with remarks (shell 1) |
| `mepmW` | 30 | э | The map of the axes of the assembly being edited to the level (the identity while there is no assembly) (shell 1) |
| `mepmProjW` | 35 | э | The screen image of a level point: { x, y (px from the corner of the 3D window), ok } (shell 1) |
| `mepmRayW` | 41 | — | The ray of the cursor in the level: { o, d } |
| `mepmRay` | 49 | в | The ray of the cursor in the axes of the assembly |
| `raySeg` | 57 | — | The nearest points of the ray (o, d) and of the segment [a, b]: { t (along the ray), s (0…1 along the segment), gap, over (mm beyond an end… |
| `mepmAxisT` | 76 | в | The parameter along the line P0 + t·d (the axes of the assembly) nearest to the ray of the cursor (null when the line is along the ray) |
| `mepmPickAt` | 91 | в | The part of the assembly under the cursor: the nearest body the ray passes through (a pipe, an arm of a fitting, a fastener) |
| `mepmXPortAt` | 116 | в | The port of another element under the cursor (within 16 px), or null: an item of MEPV.xports |
| `mepmSurfAt` | 133 | в | A point of a surface of the model under the cursor in the axes of the assembly (a wall, a slab, a fixture), or null |
| `mepmViewData` | 138 | в | Rebuilds the data of the overlay after a change: the ports of the assembly with their state, the ports of the other elements, the remarks |
| `mepmGhost3` | 157 | — | The ghost of the parts being inserted as translucent models of the library in the scene (the 3D of the system: the same build as the assemb… |
| `mepmDraw` | 196 | в | Asks for a redraw of the overlay |
| `mepmOverlayOn` | 200 | в | Creates the overlay canvas over the 3D window and starts its loop (redrawn when the camera or the data change) |
| `mepmOverlayOff` | 233 | в | Removes the overlay |
| `mepmOverlay` | 239 | — | Draws the overlay (see the header) |

### src/blocks/mep/mepsim-core.js (1191 строк)

The calculation of the simulation of a gravity sewer of the MEP mode (no DOM, no 3D)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SIMK` | 25 | э | The numbers and the tables of the norms the simulation of the sewer uses (shell 1) |
| `simSeg` | 311 | — | The geometry of a round section filled to h/d = hd (0…1): { kw (the area of the flow / d²), rs (the hydraulic radius / d) } |
| `simVel` | 327 | — | The velocity of a level piece filled to hd, m/s — СП 40-102-2000, the formulas 18–23: i = λ·V^b / (2g·4R), λ = 0,2·(K_э / 4R)^a, a = 0,3124… |
| `simQ` | 350 | — | The flow of a level piece filled to hd, l/s: q = V·K_w·d² (СП 40-102-2000, the formula 25) |
| `simHyd` | 360 | э | The filling and the velocity of a level piece by its flow: { hd, v, qfull (the flow of the full section, l/s), qmax (the largest flow of th… (shell 1) |
| `simSlopeFor` | 386 | — | The least slope along the flow at which the pipe di carries the flow q, l/s (its largest flow is not under q), or null when no slope up to… |
| `simAlpha` | 401 | — | α of the table Б.2 by the product NP (linear between the rows of the table); null over the part of the table that is carried here (NP > 5) |
| `simNormFlow` | 420 | — | The design flow of the sewage of a piece that takes n water fixtures out of nAll of the house, l/s — СП 30.13330.2020: P = q_hr,u·U / (q₀·N… |
| `simRiserAng` | 436 | — | The angle of the tables of the risers the angle a (degrees) is, within 3°: 45, 60 or 87.5 — or null |
| `simRiserCap` | 443 | — | The capacity of a polypropylene riser, l/s — СП 30.13330.2020, the appendix К |
| `simSub` | 467 | — | The difference a − b of two points |
| `simLen` | 469 | — | The length of a vector |
| `simDot` | 471 | — | The dot product of two vectors |
| `simNum` | 473 | в | A number for a message: the decimal comma, n digits |
| `simMm` | 475 | — | A slope as mm per m |
| `simTree` | 483 | — | The tree of the flow of a network: every part gets its way down (to the sink) — { down: Map key → { to, port (mine), toPort }, root: Map ke… |
| `simPath` | 557 | — | The path of the flow through a part: the points from its inlet (or its far end) to its outlet, in the level, mm |
| `simSolve` | 572 | э | Solves the network for a scenario (shell 1) |
| `simOverHint` | 1039 | — | The hint of an overflow: only the DN of the series of the assembly (dns — the DN it has pipes of) are offered |
| `mepsimNet` | 1055 | э | The network of the system Y on the level for simSolve: the parts of all its visible assemblies with their ports in the level (the fasteners… (shell 1) |
| `mepsimBlank` | 1144 | — | A new scenario with the name n: nothing runs, the choice of the fixtures by hand |
| `mepsimStore` | 1151 | в | The store of the scenarios of the medium med ('k' — sewer): { cur, list: [{ id, n, mode, on: { '<ent>:<port>': 1 }, U, house, ke, hmax, ven… |
| `mepsimScn` | 1165 | э | The current scenario of the medium (a blank one while the project has none; nothing is written) (shell 1) |
| `mepsimScnDo` | 1173 | э | Changes the scenarios of the medium — one undo step of the project (in the view-only mode the project is not touched) (shell 1) |
| `mepsimScnAdd` | 1183 | в | Adds a scenario (a copy of the current one when copy is set) and makes it the current one |

### src/blocks/mep/mepsim-view.js (109 строк)

The simulation of the MEP mode in the 3D scene: the state of the run (MEPSIM — not a part of the document), the start and the stop, the picture of the result —…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPSIM` | 18 | э | The state of the simulation: on — a run is shown; res — its result (simSolve), never written to the project; from — the place it is started… (shell 1) |
| `MEPSIM_ERR` | 20 | в | The short names of the errors for the marks and the list |
| `mepsimErrVal` | 31 | — | The number line of the mark of an error (the value that breaks the rule) |
| `mepsimPicture` | 41 | — | What the layer of the flow effect draws for a result: { segs, marks } |
| `mepsimRun` | 71 | э | Runs the simulation of the system of the mode and shows it: the network is read from the assemblies, solved for the current scenario and dr… (shell 1) |
| `mepsimStop` | 86 | э | Stops the simulation: the water and the marks are removed, the assemblies look as before (shell 1) |
| `mepsimRate` | 95 | э | Sets the speed of the animation: 0,5 \| 1 \| 4; pause — true / false (omitted — kept) (shell 1) |
| `mepsimLookAt` | 101 | в | Turns the camera to the level point at (mm), keeping the direction of the view, about `dist` mm away |

### src/blocks/mep/mepsim-ui.js (457 строк)

The panel of the simulation of the MEP mode: the button «Симуляция» of the bar of the mode, the scenario (the fixtures docked with the assemblies, the switch «…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mepsimMed` | 22 | — | The medium of the system of the mode ('k') |
| `mepsimPeek` | 24 | — | The network of the mode solved without a picture: the fixtures for the list before the first run |
| `mepsimRow` | 29 | — | A row «label : value» |
| `mepsimHTML` | 31 | — | The markup of the panel |
| `mepsimDraw` | 263 | — | Redraws the panel (keeps its scroll) |
| `mepsimAgain` | 275 | — | Runs again when a run is shown (after a change of the scenario or of the assembly) and redraws the panel |
| `mepsimSet` | 280 | — | Changes the current scenario by fn(scenario) and redraws |
| `mepsimSelKey` | 285 | — | The key of the network part of the selected detail of the assembly being edited, or null |
| `mepsimSelect` | 290 | — | Selects the part of the network key «<assembly>:<part>» in the editor when it belongs to the assembly being edited |
| `mepsimBind` | 296 | — | The clicks and the fields of the panel |
| `mepsimOpen` | 392 | э | Opens or closes the panel of the simulation (closing stops the run) (shell 1) |
| `mepsimButton` | 413 | — | Puts the button «Симуляция» into the bar of the mode (the bar is rebuilt by the mode: the button is put back) |
| `mepsimInit` | 432 | — | Wires the simulation to the mode: the button appears with the mode, the run ends with it; a change of the document redraws a shown run |
| `bus.on('mep:mode')` | 433 | — |  |
| `afterChange(order 95)` | 454 | — | → again |
| `afterRestore(order 95)` | 455 | — | → again |

### src/blocks/mep/index.js (40 строк)

Публичный API блока mep; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.
