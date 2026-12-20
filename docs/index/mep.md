# Указатель блока mep — MEP-режим

Паспорт блока: `src/blocks/mep/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/mep/mepm-core.js (521 строк)

The state of the MEP mode and its operations over the assembly being edited (no DOM, no 3D): the mode is a state of the main 3D scene, not a part of the docume…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPM` | 36 | э | The state of the MEP mode (not a part of the document) (shell 1) |
| `mepmAsm` | 89 | э | The assembly being edited (re-read by id: undo replaces the elements), or null (shell 1) |
| `mepmSys` | 94 | э | The record of the system of the mode (asmSys) (shell 1) |
| `mepmCfg` | 96 | в | The configuration being edited: the assembly, or an empty one while there is none |
| `mepmSub` | 99 | в | The difference a − b of two 3D points |
| `mepmDot` | 101 | — | The mepmDot product of two 3D vectors |
| `mepmPorts` | 107 | э | The ports of the assembly e in its own axes with their state for the picking and the overlay: [{ part, port, p, d, tip, q, state }]; state:… (shell 1) |
| `mepmXPorts` | 133 | э | The ports of the other elements of the level the assembly may dock with (fixtures, risers, other assemblies) in the medium of the system: [… (shell 1) |
| `mepmFit` | 161 | — | The ports of a part of the palette (item: { kind, prm }) in the order in which they are tried against the port tq of the target: those the… |
| `mepmLevel` | 182 | — | Turns the new part id about its joined port `pivot` so that its free port `port` looks level (a horizontal run goes on from it) when the tu… |
| `mepmInsert` | 199 | э | Puts a part of the palette into the free port ref of the configuration c (the chain of the core: asmChain) by the port the rules allow (tab… (shell 1) |
| `mepmStartAt` | 220 | э | Starts from the port xp of another element (mepmXPorts): the part of the palette stands with its allowed port on the port of the element an… (shell 1) |
| `mepmCarry` | 274 | — | The ids of the parts that hang on the ports of the part id other than the port keep (they move with the part) |
| `mepmAnchor` | 286 | — | The joined port of the part id that a turn or a slope keeps in place: its docked port (a fixture does not move); else the linked port behin… |
| `mepmLocked` | 304 | — | The ids of the parts of the assembly e that are locked (`part.lock`: no operation moves them) |
| `mepmDockDist` | 311 | — | The number of links from the port port of the part id to the nearest docked part (the outlet of a fixture, a riser, a link through a slab)… |
| `mepmLenKeep` | 343 | э | Which end of the straight piece id stays when its length changes: { keep: 'a' \| 'b', why } or { err } (the change is refused with the reaso… (shell 1) |
| `mepmLockGuard` | 379 | в | The reason to refuse a change of the assembly from `before` to `after` when it moved, changed or removed a part that was locked in `before`… |
| `mepmLockSet` | 391 | в | Locks (on true) or unlocks the parts ids of the assembly e; returns the number of the parts changed |
| `mepmTurn` | 403 | э | Turns the part id by deg degrees about the axis of its joined port (what hangs on its other ports turns with it); a free part turns about i… (shell 1) |
| `mepmRun` | 414 | э | The run of a straight piece: { a, b (its ends, the axes of the assembly), len, hl (the horizontal length), i (the slope along the flow: pos… (shell 1) |
| `mepmSetSlope` | 433 | э | Sets the slope i (a fraction: 0.02 is 20 mm per m) of the horizontal piece id: the piece turns about a horizontal axis through its joined e… (shell 1) |
| `mepmDelete` | 448 | в | Deletes the parts ids with the fasteners that stand on them and the dockings of their ports |
| `mepmDockAll` | 457 | в | Docks every free port of the assembly that stands on a port of another element (within tol mm); returns the number of the new dockings |
| `mepmPartInfo` | 466 | э | The settings of the part id for the panel: { id, k, name, art, dn (text), ang, len, stock, cut, run (mepmRun), family ([{ kind, prm, n, art… (shell 1) |

### src/blocks/mep/mepm-ed.js (1537 строк)

The editor of the MEP mode: the common editor of an assembly (blocks/assembly/asm-ed.js — the same one the constructor of the collector works on) over the adap…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPUI` | 75 | в | What the panels of the mode give to the editor (mepm-ui.js fills it): side(), toolbar(), hint(text), dyn(ch, label) |
| `MEPC` | 77 | э | The remarks of the assembly being edited (asmChecks), refreshed after every change (shell 1) |
| `mepmTurnStep` | 114 | — | The turn step of a key of the mode, degrees (0 — not a turn key): R — 15°, Q — 45°, W — 90°, F — 180°; Shift — the other way (the Russian l… |
| `mepmKit` | 120 | — | The kit of the system of the mode |
| `mepmAt` | 122 | — | The point a moved along d by s |
| `mepmClone` | 124 | — | A deep copy of plain data |
| `mepmRefresh` | 130 | э | Rebuilds the state of the mode after the document changed (an operation, an undo, a redo): the assembly is read again, the ids that are gon… (shell 1) |
| `mepmOp` | 162 | — | Runs a change of the assembly being edited as one undo step (the fasteners follow their pipes; dock — the free ends that stand on the ports… |
| `mepmAlong` | 212 | — | The distance from the end a of the pipe pt to the point of a pick (mepmPickAt) along the pipe, mm |
| `mepmSide` | 219 | — | The direction a branch looks to: across the pipe axis z (to the side in the plan; for a vertical pipe along x), turned about the pipe by an… |
| `mepmAfterPut` | 229 | — | After a part or a line was put: the selection and the active port are set, the mode is refreshed |
| `mepmRevVert` | 385 | — | Where the sockets of a free line from a to b look (asmLine: rev — to the first point): to the first point, but on a vertical line — up (the… |
| `mepmAlignSig` | 633 | — | The signature of the geometry of an assembly: a plan is applied only to the state it was computed for |
| `mepmAlignRun` | 729 | — | Computes the plan of the command T for the second port B (mepmAlignPlan): the ghost of the result and the lines «что изменится», or the rea… |
| `mepmAlignDrop` | 753 | — | Drops the plan (or the refusal) of the command T: the second port is chosen again |
| `mepmAlign` | 765 | э | «Выставить» by the program (the tests, the panel): the command is armed with the first port A and planned for the second port B ({ part, po… (shell 1) |
| `mepmAlignApply` | 774 | э | Applies the plan of the command «Выставить» as one undo step (the guard of the locked parts of mepmOp stays: a plan that would move a locke… (shell 1) |
| `mepmLevels` | 853 | — | The levels of the project bottom up |
| `mepmRiserAt` | 861 | э | The place of a riser at the level point w ([x, y]): at the face of the nearest wall (within its reach, placeOnWall) the riser stands in its… (shell 1) |
| `mepmRiserSpan` | 875 | э | The levels and the ends of a riser by the numbers typed after its point: two whole numbers not over the number of the levels — the levels «… (shell 1) |
| `asmAxisW` | 980 | — | The point of the axis of a riser place (mepmRiserAt) in the level: [x, y] |
| `mepmRayLevel` | 986 | — | The ray of the cursor in the level |
| `MEP_WP` | 996 | в | The names of the working planes |
| `mepmPlane` | 1006 | э | The working plane of the editor in the axes of the assembly (AsmEdView.plane): the horizontal plane through ref (the floor at first), or th… (shell 1) |
| `mepmPlaneSet` | 1028 | — | Sets the vertical working plane through the level point o with the horizontal normal n (level), named k; null — the floor |
| `mepmPlaneMode` | 1046 | — | Chooses the working plane by its kind: 'floor'; 'riser' — through the axis of the riser assembly being edited (or the nearest one of the le… |
| `mepmPlanePick` | 1067 | в | The click while a plane is being picked: the wall under the cursor, or the two points on the floor |
| `mepmPlaneLook` | 1105 | — | The camera looks along the normal of the working plane at its point (the view for an exact assembly of a node on a wall); the floor — from… |
| `mepmRiserNudge` | 1124 | в | The handle of a riser being edited in the mode: the part id of the riser (a tee — its height, the highest pipe — the head, the lowest — the… |
| `mepmRiserGrip` | 1145 | в | What the part id of the riser e is a handle of: { tee (the index in cfg.tees), z } \| { k: 'top' \| 'zb', z } \| null |
| `mepmFixText` | 1162 | в | The fixing of a fastener in words: «Хомут DN50 → стена, шпилька 120 мм» |
| `MEPED` | 1232 | э | The common editor of an assembly over the main 3D scene (shell 1) |
| `mepmArm` | 1235 | э | Arms the insert of a part of the palette: item { kind, prm, n, fit } (shell 1) |
| `mepmLineTool` | 1251 | э | Starts the command «Труба линией» of DN d (from the active port when there is one) (shell 1) |
| `mepmPartTurn` | 1265 | э | Turns the part id by deg degrees about its joined port (a fastener — about its pipe) (shell 1) |
| `mepmPartSwap` | 1276 | э | Replaces the part id by the part repl of its family ({ kind, prm }); a part of another DN brings the reducers of the series with it (shell 1) |
| `mepmPartLen` | 1293 | э | Sets the length of the piece id, mm: the end on the side of the start of the chain stays (a locked part, the end chosen by hand, the outlet… (shell 1) |
| `mepmPartHold` | 1323 | э | Chooses the end of the piece id that stays when its length changes: 'a' \| 'b', or null — by the chain (mepmLenKeep) (shell 1) |
| `mepmPartLock` | 1333 | э | Locks (on true) or unlocks the parts ids: a locked part is moved by no operation of the mode (shell 1) |
| `mepmPartSlope` | 1344 | э | Sets the slope of the horizontal piece id: v in the unit ('mm' — mm per m, 'pc' — per cent) (shell 1) |
| `mepmCmd` | 1351 | э | A command of the bar or of a panel by its name (shell 1) |
| `mepmCtxItems` | 1485 | э | The items of the menu of the right button over the 3D window in the MEP mode (null — the mode is off: the menu of the program): the part un… (shell 1) |
| `mepmCtxRun` | 1532 | э | Runs an item of the menu of the right button of the MEP mode (mepmCtxItems) (shell 1) |

### src/blocks/mep/mepm-levels.js (185 строк)

An assembly through the slab: a riser drawn by a vertical line leaves its level, and the assembly of the neighbouring level goes on from its end

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `meplIsAsm` | 36 | — | An assembly (the record of the type «asm»): parts, links and a known system — read by its data, as mepm-mode does |
| `meplRef` | 38 | — | The part and the port of a key `part:port` (asmKey) |
| `meplPort` | 44 | — | The port of the assembly e by the key ch: the record of asmPortsW, or null |
| `meplLevelOf` | 49 | — | The level (record) the element e stands on, or null |
| `meplEnd` | 53 | — | The provider of the links: the end of the assembly of the ref { lv, id, ch } — { x, y, z, d, shape } in its level, or null |
| `uiHooks.asmLevelPort` | 62 | — | Where the port `to` ({ lv, ent, part, port }) of the assembly of another level stands, in the level of the assembly e (asmDocks asks): the… |
| `meplExt` | 79 | — | The docking records of the assembly e that go through the slab |
| `mepmLevelSync` | 84 | в | Brings the links of the assemblies in step with their docking records: a link without its two records or without one of its two ports (the… |
| `mepmLevelLinks` | 126 | э | Links the free vertical ends of the assembly e of the open level with the assemblies of the neighbouring levels they stand on (see the head… (shell 1) |
| `uiHooks.asmLevelJoin` | 185 | — | The hook of the riser of plumbing (asm-riser.js): links the assembly e of the level lvId with its neighbours; returns the number of the lin… |

### src/blocks/mep/mepm-align.js (884 строк)

«Выставить» of the MEP mode (TASK-mal1): two ports are brought together by the parts that are already there — the program sets the lengths of the pipes, the tu…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `alnAdd` | 43 | — | a + b of two 3D vectors |
| `alnSub` | 45 | — | a − b of two 3D vectors |
| `alnDot` | 47 | — | The dot product |
| `alnLen` | 49 | — | The length of a 3D vector |
| `alnUnit` | 51 | — | A vector of the unit length (zero stays zero) |
| `alnClone` | 56 | — | A deep copy of plain data |
| `alnNum` | 58 | — | A number with the decimal comma |
| `alnXI` | 62 | — | The identity map |
| `alnXRot` | 71 | — | The map of a turn by th radians about the unit axis u through the point c (Rodrigues) |
| `alnXShift` | 84 | — | The map of a shift by s along u |
| `alnXVec` | 86 | — | The vector v turned by the map X (its R only) |
| `alnXPt` | 88 | — | The point p mapped by X |
| `alnXMul` | 90 | — | The map X ∘ Y (Y first) |
| `alnPorts` | 98 | — | The ports of the part pt (the kit of the system), cached on the model m |
| `alnSide` | 107 | — | The side of the part id beyond its port pivot: the part itself and every part reached through its other ports without passing through it |
| `alnPipe` | 132 | — | Whether the part pt is a straight piece of a pipe |
| `alnName` | 134 | — | The name of a part for the messages |
| `alnDofs` | 141 | — | The dofs of the configuration c for the ports A (a free port of the assembly) and B ({ part, port } of the assembly, or null — the port of… |
| `alnMap` | 234 | — | The map of the dof d by its value v (mm for a length, radians for a turn or a tilt) |
| `alnModel` | 240 | — | The model of a solve: the ports (their place and direction in the present state), the dofs and the pipes whose slope is watched |
| `alnScale` | 272 | — | The scale of a dof: mm per unit of its value (a turn of 1 rad weighs as 300 mm of a length) |
| `alnWeights` | 278 | — | The weights of the change of the dofs (the least change — fewest parts): a dof nearer to the tip of its side (the port that moves) is cheap… |
| `alnRes` | 292 | — | The residual of the model M for the values q (one per dof): the gap of the ports (mm), the error of the directions (×kd), the slopes and th… |
| `alnGauss` | 329 | — | Solves the square system A x = b (Gauss with the choice of the pivot); null when singular |
| `alnLM` | 351 | — | Levenberg–Marquardt over the residual of the model from q0 within the bounds of the lengths; wr — the weight of the change |
| `alnWrap` | 399 | — | An angle brought to (−π, π] |
| `alnSolve` | 409 | — | Solves the model: the start from the present state, then the starts with the fittings turned by a quarter, a half … (a fixed sequence: the… |
| `alnPrune` | 448 | — | Fewer parts changed: the dofs with the smallest change are tried at zero one by one (the others solve again); a dof stays at zero when the… |
| `alnApply` | 473 | — | Applies the values q of the dofs of the model M to the configuration c by the operations of the core, from the tip to the base (the axes of… |
| `alnTarget` | 495 | — | The target of the port B in the axes of the assembly e: a port of the assembly ({ part, port }) or a port of another element (an item of me… |
| `alnFree` | 511 | — | Whether the port ref of the configuration c is free: not linked, not docked, not closed |
| `alnHeld` | 522 | — | The parts of the configuration that hold their place: locked (`part.lock`) or docked with another element |
| `mepmAlignChain` | 532 | э | The editable chain between the port A and the port B (for the highlight while the second port is chosen): { parts — the ids of the parts th… (shell 1) |
| `alnWhole` | 544 | — | The side moved whole: when A and B are in different groups of linked parts and one group holds nothing (no lock, no docking), that group go… |
| `alnJoin` | 556 | — | Links (or docks) the ports A and B of the configuration c when they meet (≤ 2 mm) |
| `alnMoveWhole` | 571 | — | The whole group moved to the other port (asmConnect; a port of another element — through a stand-in part, as mepmStartAt) |
| `alnElbows` | 595 | — | The elbows of the palette for the port q: two ports of its DN that do not look apart (not a coupling) |
| `alnBend` | 611 | — | The angle of a part (an elbow): the angle between the axes of its two ports, degrees (0 — not a bend) |
| `alnTry` | 621 | — | One try: the model of the configuration m.c for the ports A, B solved with the kinds of the dofs; on success the configuration is changed b… |
| `alnLines` | 638 | — | The lines «что изменится» of a solved try: the lengths and the turns that changed, with the names of the parts (the slopes — alnDone) |
| `alnSlope` | 656 | — | The slope of a horizontal piece id of the configuration c along the flow, mm per m (null — not a horizontal piece: steeper than 200 mm/m) |
| `mepmAlignPlan` | 669 | в | Plans «Выставить» of the assembly e: the free port A ({ part, port }) of the assembly is brought to the port B — a free port of the assembl… |
| `alnWhy` | 804 | — | The reason of a refusal and what to do: nothing may change between the ports (locked parts, dockings), the slope of the sewer would be less… |
| `alnDone` | 849 | — | The plan as the caller gets it: the new configuration, the lines «что изменится» (with the slopes as they come out) and the ids that change |

### src/blocks/mep/mepm-mode.js (504 строк)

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
| `mepmEnter` | 113 | э | Enters the MEP mode (shell 1) |
| `mepmExit` | 164 | э | Leaves the MEP mode: the view comes back as it was, the assembly is selected as one object of the project (shell 1) |
| `mepmVariant` | 192 | э | Switches the variant of the system of the mode on the level: 'auto' — the auto route (the mode is left: it is a manual one), 'man' — the as… (shell 1) |
| `mepmFromAuto` | 217 | э | «Открыть автотрассу в MEP»: the auto route of the system on the level becomes an assembly — its pieces and fittings become parts at their p… (shell 1) |
| `mepmSystem` | 284 | э | Switches the system the mode assembles (the choice in the bar: «Канализация», «ХВС TECEflex», «ГВС PPR» …): the assembly of that system on… (shell 1) |
| `portEnts` | 310 | — | The ids of the elements that have ports of the system (fixtures, risers): shown by the preset «Система + приборы» |
| `uiHooks.v3Look` | 312 | — |  |
| `uiHooks.v3Clip` | 325 | — |  |
| `uiHooks.tqHold` | 337 | — | The quality of the curved surfaces stays while the mode is on (view3d/quality.js tqWatch): a zoom to a part must not rebuild the whole level |
| `uiHooks.mepOn` | 339 | — | The generators of the auto routes ask it: the reason they do not run while the mode is on |
| `uiHooks.v3Tap` | 343 | — |  |
| `uiHooks.v3Hover` | 366 | — |  |
| `uiHooks.v3Dbl` | 381 | — |  |
| `mepmKey` | 390 | — | The keys of the mode from the whole page (capture): Esc steps the command back, then leaves the mode; B folds the palette; В (D) — «Выстави… |
| `mepmDocChanged` | 449 | — | After the document changed by something else than the mode (undo, redo, a change of the level): the mode re-reads its assembly |
| `afterChange(order 90)` | 455 | — | → mepmDocChanged |
| `afterRestore(order 90)` | 456 | — | → mepmDocChanged |
| `bus.on('mep:open')` | 457 | — |  |
| `defineTools: mep` | 460 | — |  |
| `defineTools: mepriser` | 471 | — | Стояк канализации POLO-KAL NG через этажи: тройники, ревизии, отверстия, связи этажей |
| `mepmRiserStart` | 486 | — | The command «Стояк»: the MEP mode of the sewer (entered when it is off) with the command «riser» armed |
| `initMepMode` | 493 | э | Wires the mode to the page: the keys and the switch «Архитектура / Инженерия (MEP)» of the header (shell 1) |
| `bus.on('mep:mode') в initMepMode` | 497 | — |  |

### src/blocks/mep/mepm-ui.js (914 строк)

The panels of the MEP mode over the main 3D window (TASK-mui1 — the simple layout): one compact row of the mode at the top (the switch «Архитектура / MEP», the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPACT` | 36 | в | What the mode asks of its owner (mepm-mode.js fills it): exit(), show(v), scope(v), variant(v), fromAuto() |
| `mepmHtml` | 44 | — | Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint |
| `mepmNum` | 46 | — | A number with the decimal comma |
| `mepmIco` | 108 | — | The icon k as markup (a command without an icon — none: its name is shown instead) |
| `mepmToolBtn` | 119 | — | A button of the bar of the commands: the icon with the name as a tip (no icon — the name itself) |
| `mepmMoreBtn` | 136 | — | A row of the menu «⋯»: the icon and the name |
| `mepmHintShort` | 145 | — | The short line of the hint for the whole text t (the hints of the editor, mepm-ed.js MEP_HINT): by the start of the text; the angle of an i… |
| `mepmDnOf` | 166 | — | The DN of a palette item: the diameters of its ports |
| `palItems` | 168 | — | The palette of the system filtered by the DN of the mode and the search text, by families: Map fit → items |
| `palHTML` | 182 | — | The palette (left): the search on the top with the button that folds the palette, the series and its DN chips, the families (all closed by… |
| `mepmSwapOpts` | 233 | — | The options of the replacement of a part (I — mepmPartInfo): its family of the same DN, then the parts of another DN in a group of their ow… |
| `mepmRow` | 245 | — | A row «label : value» of the property panel |
| `partHTML` | 247 | — | The panel of the selected part: its settings (the fields are not built in the view-only mode) |
| `mepmFloatHTML` | 351 | — | The small panel of the actions at the selected part itself (it follows the camera, mepmFloatPlace): a pipe — its length; the turn by 15° bo… |
| `mepmFloatPlace` | 398 | — | Puts the panel of the actions at the selected part: over, under, left or right of the box of the part on the screen — where it covers the f… |
| `mepmTurnBtns` | 451 | — | The buttons of the turn by 15° both ways, 45°, 90° and 180° (attr — the data attribute: 'turn' — the selected part, 'iturn' — the part bein… |
| `mepmHoldHTML` | 459 | — | The choice of the end of a pipe that stays when its length changes: by the chain (the outlet of a fixture, the riser, a locked part) or by… |
| `mepmInsHTML` | 475 | — | The card of the part being inserted: its turn about the axis of the port |
| `asmHTML` | 488 | — | The block of the assembly, folded (details; the click on its line unfolds it): the line — the name and the count of the remarks; inside — t… |
| `mepmAlignHTML` | 551 | — | The card of the command «Выставить» (T — the command): the step, the parts that may change, the lines «что изменится» of the plan with «При… |
| `mepmSideDraw` | 585 | — | Refreshes the property panel (right) |
| `mepmBarDraw` | 621 | — | Refreshes the mepmBarDraw of the mode (the variants, the auto route button) and marks the active command; redraws the palette marks |
| `mepmHintSet` | 670 | — | Shows a hint of the command in the line at the bottom |
| `mepmPalToggle` | 681 | в | Folds or unfolds the palette of the series (the button of the palette, the key B); on — unfold, omitted — the other way |
| `mepmDynOpen` | 688 | — | Opens the field of the typed number with the first character (the length of a line, the angle of the turn of a part) |
| `mepmSelPart` | 718 | — | The part of the selection the panel shows (one selected part), or null |
| `mepmBind` | 723 | — | Wires the panels of the mode (delegation on the root) |
| `mepmSysSel` | 821 | — | The choice of the system in the bar: the systems of the assemblies (the sewer, the water by medium and series), the current one selected |
| `mepmUIOn` | 834 | в | Builds the panels of the mode over the 3D window |
| `mepmUIOff` | 909 | в | Removes the panels of the mode |

### src/blocks/mep/mepm-view.js (540 строк)

The view of the MEP mode in the main 3D scene (three.js): the projection of a point and the ray of the cursor in the axes of the assembly being edited, the par…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MEPV` | 17 | э | The data of the overlay that are rebuilt after every change: the ports of the other elements, the parts with remarks (shell 1) |
| `mepmW` | 33 | э | The map of the axes of the assembly being edited to the level (the identity while there is no assembly) (shell 1) |
| `mepmRect` | 44 | в | The rectangle of the 3D window on the page, read once per frame: the overlay projects hundreds of points per drawing, and a read of the lay… |
| `mepmProjW` | 53 | э | The screen image of a level point: { x, y (px from the corner of the 3D window), ok } (shell 1) |
| `mepmRayW` | 59 | — | The ray of the cursor in the level: { o, d } |
| `mepmRay` | 67 | в | The ray of the cursor in the axes of the assembly |
| `raySeg` | 75 | — | The nearest points of the ray (o, d) and of the segment [a, b]: { t (along the ray), s (0…1 along the segment), gap, over (mm beyond an end… |
| `mepmAxisT` | 94 | в | The parameter along the line P0 + t·d (the axes of the assembly) nearest to the ray of the cursor (null when the line is along the ray) |
| `mepmPickAt` | 109 | в | The part of the assembly under the cursor: the nearest body the ray passes through (a pipe, an arm of a fitting, a fastener) |
| `mepmXPortAt` | 134 | в | The port of another element under the cursor (within 16 px), or null: an item of MEPV.xports |
| `mepmSurfAt` | 151 | в | A point of a surface of the model under the cursor in the axes of the assembly (a wall, a slab, a fixture), or null |
| `mepmViewData` | 156 | в | Rebuilds the data of the overlay after a change: the ports of the assembly with their state, the ports of the other elements, the remarks |
| `mepmGhost3` | 175 | — | The ghost of the parts being inserted as translucent models of the library in the scene (the 3D of the system: the same build as the assemb… |
| `mepmDraw` | 214 | в | Asks for a redraw of the overlay |
| `mepmOverlayOn` | 218 | в | Creates the overlay canvas over the 3D window and starts its loop (redrawn when the camera or the data change) |
| `mepmOverlayOff` | 252 | в | Removes the overlay |
| `mepmMid` | 258 | — | The middle of a part in the axes of the assembly: the middle of its axes (Y.axes), else of its ports, else its place |
| `mepmPartScreen` | 269 | в | The screen place of the parts ids of the assembly being edited (px from the corner of the 3D window): { x, y — the middle, x0, y0, x1, y1 —… |
| `mepmScreenPts` | 292 | в | The screen points of the whole assembly being edited (px from the corner of the 3D window): of each part its ports, its middle and the poin… |
| `mepmLockIcon` | 307 | — | Draws a padlock (the sign of a locked part, `part.lock`) at the screen point q of the overlay context g |
| `mepmOverlay` | 326 | — | Draws the overlay (see the header) |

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

### src/blocks/mep/index.js (54 строк)

Публичный API блока mep; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.
