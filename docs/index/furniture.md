# Указатель блока furniture — Мебель и кухни

Паспорт блока: `src/blocks/furniture/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/furniture/cabinets.js (1062 строк)

Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CBK` | 69 | в | корпусная мебель: корпус из ЛДСП (боковины, крыша/дно, перегородки, полки, задняя стенка, цоколь), фасады, ящики; деталировка с размерами и… |
| `BLUM_DR` | 80 | в |  |
| `cbDefaults` | 85 | э | (samples 3, shell 1) |
| `BLUM_NL` | 119 | в |  |
| `hingeCount` | 124 | в | Hinges by the door height (Blum chart): up to 900 — 2, 1600 — 3, 2000 — 4, 2400 — 5. |
| `hingesFor` | 128 | в | Hinges of a door h × w: by height and by mass (≈ 6 kg on a pair, then +1 per 4 kg) — the larger |
| `cabParts` | 133 | в | parts: every part also carries its box in local coordinates for 3D (so the model is exactly the деталировка) |
| `cabHingePick` | 270 | — | Hinge model of a door of a corpus (cab): the overlay over the panel on the hinge side (outer wall t, a divider t / 2), or null |
| `cabHingeX` | 275 | — | x of the inner face of the panel on the hinge side of a door: the outer wall (t) or the divider between the sections (centre at the gap, th… |
| `cabDoorExtras` | 284 | — | The door damper (cfg.dmp) and the TIP-ON pusher (handle «push») of a door of a corpus, from the Blum models: the damper on the hinge panel,… |
| `cabTipOn` | 306 | — | The TIP-ON pusher of a door of a corpus: the panel it stands on (opposite to the hinges), x of its inner face, the heights, and the pose by… |
| `cabDrawerExtras` | 342 | — | TIP-ON BLUMOTION (a set on both panels of the section) or SERVO-DRIVE (the drive on the back wall, the profile and the power supply once pe… |
| `cabDrill` | 377 | в | The drilling of a cabinet module (the same holes for the drawings, the 3D and the bill): the holes are written to the parts of `R`, the dri… |
| `cabHardware` | 385 | в | Bill of the hardware of a module: the fasteners and the shelf supports are counted from the drilling (cabDrill), the rest from the geometry |
| `cabBuild` | 435 | — | The meshes of a corpus into `mb` |
| `cabPoly` | 633 | — |  |
| `cabChecks` | 648 | — | The checks of a cabinet module: the thickness of the plate for eccentric shelf supports (sfThickNote) and the drawer fronts against the TAN… |
| `cabPanelForm` | 664 | — |  |
| `cabOwnForm` | 747 | — |  |
| `cabZ` | 780 | — | The bottom of a cabinet (`z`, mm from the floor) held under the finished ceiling: a wall cabinet is never drawn above it |
| `cabCaption` | 785 | — | The caption of a cabinet on the plan: text, screen point, font, align, baseline |
| `XT.cab` | 795 | — |  |
| `mkCab` | 967 | — |  |
| `defineTools: cab` | 1045 | — | Шкаф или стеллаж: точка у стены |
| `migrate.step(order 60)` | 1054 | — | v39.11: furniture keeps the height it was given; the old automatic filler strip to the ceiling is dropped |

### src/blocks/furniture/casework-ui.js (1074 строк)

Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, handles; per section — width, leaves, hinge side,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cwView` | 100 | э | The 3D viewer of the casework window (for the tests: the clock, the state of the fronts, the x-ray) (shell 1) |
| `cwE` | 103 | — |  |
| `openCasework` | 107 | э | Opens the constructor of case furniture element id (shell 1) |
| `cwNum` | 165 | — |  |
| `cwSel` | 167 | — |  |
| `cwCol` | 169 | — |  |
| `cwLiftUi` | 171 | — | The choice of the AVENTOS lift of the antresol flap by hand: the fields of aventos.js avLiftFields (the same as in the kitchen and the shee… |
| `cwChk` | 175 | — |  |
| `cwBlumGrp` | 178 | — | The group «Открывание Blum»: TIP-ON of the doors (only with the handle «без ручек», cfg.tip), the drawer opening (cfg.dopen) and the hint o… |
| `cwShelfGrp` | 195 | — | The group «Полки»: the fixing of the loose shelves (cfg.shelfFix, shelf-ecc.js) |
| `cwGrp` | 197 | — |  |
| `cwSet` | 199 | — |  |
| `cwBind` | 205 | — |  |
| `renderCasework` | 219 | — | Re-renders the constructor panels and the view |
| `cwDraw2` | 602 | — | Redraws the view area: 3D, or the elevation of the current wall |
| `cwBtns` | 621 | — | The pressed state of the buttons of the window (the mode, the opened fronts, the x-ray) |
| `cwElevation` | 632 | — | Elevation of the current wall on a canvas (view: fronts or interior) with dimensions; fills CWD.hits |
| `cwSheetScale` | 918 | — | The scale of a sheet with the walls of G side by side: the one that fits wMax × hMax sheet mm (the width and the height of the working area) |
| `cwGeneral` | 923 | в | General view (A3): fronts of every wall with opening marks and dimensions |
| `cwGeneralInside` | 998 | в | Interior view (A3): carcass, zones and items of every wall, zone heights |

### src/blocks/furniture/casework.js (2907 строк)

Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, bookcases): the zone is picked along the finish…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CW_PR` | 97 | в |  |
| `CW_FT` | 112 | в | Front types: thickness, sheet material for the cutting list (or an order item), mass kg/m² |
| `CW_MILL` | 155 | в |  |
| `CW_GLASS` | 163 | в |  |
| `CW_HD` | 172 | в | Handles: projection from the front (mm) matters for the opening next to a wall |
| `CW_HCOL` | 182 | в |  |
| `CW_HINGE` | 188 | в |  |
| `CW_SL` | 193 | в |  |
| `CW_SLF` | 197 | в |  |
| `CW_ZK` | 203 | в |  |
| `CW_SP` | 215 | в | Interior presets of a section, zones from the bottom up (h 0 — takes the rest) |
| `cwDefaults` | 274 | в |  |
| `cwFT` | 322 | — |  |
| `cwRuns` | 325 | — |  |
| `cwXF` | 335 | в |  |
| `cwGeom` | 345 | э | Full geometry of the product: runs with carcass extents, sections with interior zones, fronts (shell 1) |
| `cwSpacerT` | 444 | — | Thickness of a spacer for the need `need` (mm): the nearest of CW_SPACER_ROW that is not smaller; above 32 mm — the smallest pack of two sh… |
| `cwSpacers` | 458 | — | Spacers (false strips) next to inner drawers / pull-outs: behind hinged doors for the hinge arms (none with 155° zero-protrusion hinges), b… |
| `cwItems` | 488 | — | Rods, lifts, pull-outs and inner drawers of a section (3D, hardware, parts) |
| `cwZones` | 542 | — | Interior zones of a section from the bottom up, separated by fixed shelves |
| `cwLeaves` | 570 | в |  |
| `cwHingedFronts` | 574 | — |  |
| `cwCoupe` | 633 | — | Sliding doors of a run: equal doors overlapping by the profile width, alternating tracks |
| `cwCoupeJoints` | 666 | — | Joint zones of the sliding doors in run-local x (doors overlap there; a drawer behind it hits the profile) |
| `cwRound` | 673 | — |  |
| `cwUnits` | 678 | в | Units for the drawings: { name, c: {w,h,d}, parts, no, sec } — boxes local to the section cell: x from the cell start, y from the carcass b… |
| `cwHingeName` | 989 | — |  |
| `cwOverlay` | 998 | — | Overhang of a door edge at its hinge side over the inner face of the panel, mm (negative: the door stands inside the opening) |
| `cwHingePick` | 1003 | — | Hinge and plate model of a hinged door (by the overlay), or null |
| `cwHingeBlocks` | 1011 | — | Heights beside the hinge plates of a door that are taken (hwHingeBlocks): the parts of the section behind the door (shelves, bottom, top, d… |
| `cwTipOn` | 1037 | — | The TIP-ON pusher of a door (cfg.tip, handle «push»), or null: on the side panel or the partition opposite to the hinges (cfg.tipPos '' / '… |
| `cwHinges` | 1086 | — | Hinges per door: by height (Blum chart) and by mass (≈ 6 kg per hinge pair, then +1 per 4 kg) |
| `cwFrontKg` | 1089 | — |  |
| `cwDrill` | 1099 | в | The drilling of a casework item: one carcass along each run (the sections of a run share partitions, so they are drilled together), the sam… |
| `cwFlapLocal` | 1133 | — | Motion of the flap front of a casework item by the kind of its lift (cfg.lift, aventos.js avMove; no lift — as HK): the function of the pro… |
| `cwFlapDims` | 1143 | — | Sizes of the motion of the flap front of a casework item for the kinematics of the lift (aventos.js AvMoveDims): the height of the flap, th… |
| `cwLiftArms` | 1164 | — | The levers of the lift of a flap on both side panels of its section for the progress u (aventos.js avArms → hw-models.js hwPutLiftArms; app… |
| `cwHardware` | 1173 | в | Bill of the hardware of a casework item: the fasteners and the supports are counted from the drilling (cwDrill), the rest from the geometry |
| `cwMass` | 1318 | в | Mass of the product, kg (carcass, fronts, doors), from areas × kg/m² |
| `cwLiftDims` | 1345 | в | Sizes of a flap for the choice of the AVENTOS lift (aventos.js): the height of the cabinet of the flap KH (the antresol box: from the under… |
| `cwChecks` | 1356 | в |  |
| `cwLiftGap` | 1550 | — | Ceiling gap that lets a carcass assembled lying on the floor be raised: the side diagonal must pass under the ceiling (+10 mm) |
| `cwApply` | 1558 | в | Applies a product template: settings and sections with interiors for every run |
| `cwShade` | 1648 | — |  |
| `cwFrontMesh` | 1654 | — | A front panel at y0 (outer face at y0 + th) with the style of its type |
| `cwHandleMesh` | 1776 | — | The handle of a front |
| `cwMeshes` | 1972 | в | Meshes of the product |
| `cwFoot` | 2448 | — |  |
| `cwDraw` | 2455 | — |  |
| `cwCaptions` | 2552 | — | The captions of the sections on the plan: text, screen point, font, align, baseline |
| `cwPanelForm` | 2566 | — |  |
| `XT.casework` | 2623 | — |  |
| `cwRaySeg` | 2756 | — |  |
| `cwRay` | 2765 | — |  |
| `cwNiche` | 2778 | э | A niche around point p: the nearest wall face behind, the side walls left and right (shell 1) |
| `cwWallAt` | 2806 | — |  |
| `cwCreate` | 2810 | э | Creates the product along the runs, detects walls at the run ends, fills it with a template (samples 3, building 1, shell 1) |
| `mkCasework` | 2821 | — |  |
| `defineTools: casework` | 2901 | — | Корпусная мебель по стенам (генератор) |

### src/blocks/furniture/checks-furniture.js (26 строк)

Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('tv')` | 11 | — | порядок 89 |
| `checkRule('kitchen')` | 19 | — | порядок 90 |

### src/blocks/furniture/drilling.js (535 строк)

Drilling (присадка) of case furniture from the geometry of its parts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DR_JOIN` | 22 | в | Connection systems of the carcass |
| `DR_K` | 27 | э | Kinds of holes: label and colour on the drawings (io 1) |
| `R1` | 40 | — |  |
| `pGeo` | 43 | — | Box of a part as lo / hi arrays, thickness axis, length and width axes |
| `toPart` | 58 | — | Place of a 3D point on a part: x along L, y along W (from the box corner) |
| `drSpots` | 62 | — | Spots of connectors along a joint of length L: 50 mm from the ends, ≤ 250 mm apart |
| `isFront` | 70 | — |  |
| `isInnerFront` | 72 | — |  |
| `isLooseShelf` | 73 | — |  |
| `isCarcass` | 75 | — | Parts that take connectors in the carcass: the false strips behind hinged doors (fd9) are joined to the shelves like a partition, the other… |
| `drillUnit` | 88 | э | Drilling of one unit |
| `drSig` | 402 | в | Signature of the drilling of a part (identical parts share a position only with identical holes) |
| `drHardware` | 409 | э | Hardware rows from the drilling counts: [name, qty, unit] |
| `drRows` | 438 | в | The hardware rows of an item with the fasteners from the drilling: the rows of `rows` ([name, qty, unit]) that drHardware counts (confirmat… |
| `drCSV` | 442 | в | The drilling of all parts as CSV (one line per hole) for the machine operator |
| `drConfFace` | 469 | — | Numbers of the confirmat bore in the face the head sits in: the data of the model `meta.drill.face` (tools/gen-confirmat.js), the table whe… |
| `drBores` | 485 | э | The 3D bores of the parts of a drilled unit (after drillUnit): the same holes as the drawing and the CSV, as `mb.bores` items in the coordi… |

### src/blocks/furniture/furniture-drawings.js (1433 строк)

Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly scheme, specification

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FD_SHEET` | 26 | э | корпусная мебель и кухня: комплект чертежей (A3) — общий вид с размерами, деталировка с кромкой и присадкой, карты раскроя ЛДСП / ХДФ / МДФ… (io 1) |
| `FD_KERF` | 31 | э | (io 1) |
| `FD_TRIM` | 32 | э | (io 1) |
| `edgeInfo` | 33 | э | (io 1) |
| `cabFurnUnit` | 45 | — |  |
| `kitFurnUnits` | 50 | в | Units of the drawing model of a kitchen (or of the pseudo kitchen of an island): modules with fronts and drawer boxes, and the decorative e… |
| `furnModel` | 87 | э | (views 2, io 1, shell 1) |
| `furnPackSheets` | 177 | — |  |
| `svgT` | 255 | э | (building 1) |
| `svgL` | 258 | э | (building 1) |
| `svgR` | 261 | э | (building 1) |
| `arrowHead` | 264 | — |  |
| `dimS` | 270 | э | dimension between (x1,y1)-(x2,y2) offset perpendicular by off (sheet mm), value in real mm (building 1) |
| `balloon` | 294 | — |  |
| `balloonCol` | 301 | — |  |
| `fdStampLines` | 320 | — | Text of the title block: one line at y1, or two lines (from y2) of the same size when it is longer than n characters — wrapped on spaces, n… |
| `fdFrame` | 337 | э | frame and title block (simplified ГОСТ 2.104, form 1) (building 1) |
| `fdScale` | 376 | э | (building 1) |
| `niceK` | 381 | э | (building 1) |
| `fdGeneralCab` | 388 | — |  |
| `fdGeneralKit` | 493 | — |  |
| `fdPartCell` | 567 | — |  |
| `fdDetails` | 611 | — |  |
| `drHolesSvg` | 633 | — | SVG of the holes of a part: X(x), Y(y) map part mm to sheet mm, k — scale; numbers — label each hole (the labels are spread so that none li… |
| `drLegend` | 694 | — |  |
| `fdDrill` | 711 | — | Sheet: drilling map of one part — the part to scale with all holes numbered, ordinate sizes and the hole table |
| `fdCut` | 802 | — |  |
| `fdHwCalc` | 888 | — |  |
| `fdSpec` | 1001 | — |  |
| `furnSheets` | 1096 | э | (views 2, io 1) |
| `planSheets` | 1142 | — | The sheets of an item that is only a top on supports (no cabinets): the plan sheet, framed like the others |
| `openFurnDraw` | 1154 | э | (shell 1) |
| `uiHooks.openFurnDraw` | 1205 | — | the door panel (building) opens the drawings through the hook, not through an import of furniture |
| `fdCur` | 1206 | — |  |
| `renderFurnDraw` | 1217 | — |  |
| `fdBlobSave` | 1285 | э | (io 2, views 1) |
| `fdHTML` | 1328 | — |  |
| `fdFit` | 1350 | — | A sheet of any paper fitted to the window of the drawings (its own size in mm goes, the view box stays) |
| `fdSave` | 1353 | — |  |
| `fdCadMenu` | 1370 | — | Small menu of the CAD exports of the furniture item |
| `fdPrint` | 1411 | — |  |

### src/blocks/furniture/hw-blanks.js (534 строк)

Library of the blanks of hardware: for every kind of hardware (hinge cup and plate, runner, handle, TIP-ON, shelf support, door lock and strike, door hinge, gl…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HW_TBD` | 17 | в | The word written where a size or a tolerance is not in any source |
| `HW_HINGE` | 25 | в | Drilling of the facade hinge (Blum CLIP top: cup on the door, plate on the side panel), mm |
| `HW_RUNNER` | 31 | в | Screws of the runner of a drawer in the side panel: Ø, distances from the front edge of the panel, depth limit (mm) |
| `HW_HANDLE` | 33 | в | Handle holes: Ø through the front; the distance between the axes of a short bar handle (mm) |
| `hole` | 38 | — | A round hole of a blank (see the frame of the blank in the header) |
| `bRect` | 40 | — | A rectangular milling of a blank |
| `nr` | 267 | — | Node primitive: a rectangle (a pocket, a plate) |
| `nc` | 269 | — | Node primitive: a circle (a hole) of diameter d at (x, y) |
| `nl` | 271 | — | Node primitive: a line |
| `nd` | 273 | — | Node primitive: a dimension (see the header of the node primitives) |
| `nt` | 275 | — | Node primitive: a text |
| `nodeHinge` | 278 | — | Door hinge: the pocket of the frame and of the leaf (two views with chains of sizes), by the drawings of Punto and Morelli |
| `nodeLock` | 360 | — | Door lock: the edge of the leaf (plate, pocket, screws) and the face (pocket, backset, holes, cylinder), by the drawings of the owner |
| `nodeStrike` | 444 | — | Strike plate in the frame (lock with a cylinder, the drawing of the owner): the plate, the screws, the pocket |
| `tzN` | 472 | — | A size as written on the sheet: one decimal, a decimal comma |
| `hwNodes` | 483 | в | The views of a node as on the maker's drawings (primitives in mm, see the rules above), or null where the generator's record has no drawing… |
| `hwBlank` | 494 | в | The blank with its features: { id, kind, host, title, src, tol, todo, feats } |
| `hwPlace` | 510 | в | Puts the features of a blank on a view of the part |

### src/blocks/furniture/hw-models.js (1167 строк)

Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their mounting plates, the TANDEMBOX antaro…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hwModelPut` | 16 | — | libModelPut that marks what it puts as hardware (mesh.hw): the «Рентген» view keeps such meshes solid and in their own colour |
| `hwHingeUse` | 31 | э | Limits the choice of hwHingePick to the hinges with the given articles (any fixing, any series), nearest cup position wins; an empty list o… (shell 1) |
| `hwHingePick` | 39 | в | The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null |
| `hwPlateOf` | 57 | — | Mounting plate of a hinge by data: the record of the plate whose article is `meta.plate` of the hinge (tools/gen-blum.js: 173H7100 for the… |
| `HW_SPACER_ADD` | 65 | в | Spare between the closed hinge with its plate and the false strip (spacer) beside the inner drawers, added to the reach of the hinge inside… |
| `HW_FRONT_GAP` | 67 | в | Spare between the front of an inner drawer and the closed hinge with its plate along the depth, mm |
| `HW_RUN_UP` | 75 | в | The height of a drawer box over its runner (fr1, a rule of the owner 2026-12-08: «дно ящика должно быть над направляющей, не внутреннее дно… |
| `HW_BOX_UP` | 81 | в | Outer underside of a drawer box over the bottom of its front, mm |
| `hwRunHoleZ` | 88 | в | Height of the screws of the runner in the side panel over the bottom of the front (drilling.js `drRows` and the 3D are the same) |
| `hwBoxRoom` | 94 | — | Height of a drawer box that the front allows: from the underside of the box (HW_BOX_UP) to HW_BOX_GAP under the top of the front |
| `hwBoxMinFront` | 101 | — | The least height of a drawer front that takes the TANDEMBOX antaro box (decision of the owner 2026-12-09: «поднимай»): the inverse of hwBox… |
| `hwBoxFrontNote` | 113 | в | The check note of a drawer front against the box system: TANDEMBOX — the front lower than hwBoxMinFront gives «Фасад ящика N мм ниже миниму… |
| `hwBoxFits` | 127 | в | Whether the box of the TANDEMBOX model (its height `meta.height`, there is one height of the model: M) fits under the front |
| `hwHingeEnvelope` | 136 | в | How far a hinge with its mounting plate reaches into the carcass: `reachIn` from the inner face of the side panel (along X) and `back` behi… |
| `hwHingeAvoid` | 148 | э | Switch of the avoidance of shelves by the hinges (hwHingePlace): false brings back the usual places — for the developer and the «before» pi… (shell 1) |
| `hwPlateBox` | 158 | — | Size of the mounting plate that sits on the side panel under a hinge: [along Y, along Z], mm (the default plate record, else 173H7100) |
| `hwHingePlace` | 175 | в | The places of the hinges along a door of height L for n hinges: the rule of drilling.js (70 / 100 mm from the ends, evenly between), then a… |
| `hwHingeStripAt` | 206 | в | The strip of heights a hinge plate takes at height z (mm, as in hwHingePlace): a block for the heights of something that must not stand on… |
| `hwHingeZs` | 211 | в | Heights of the hinges along a door of height L for n hinges (hwHingePlace): 70 / 100 mm from the ends, moved off the shelves by `blocks` |
| `hwHingeBlocks` | 228 | в | The parts that can stand on the place of a hinge plate, as heights from the bottom of the door for hwHingePlace: the horizontal panels (she… |
| `kinPin` | 255 | — | Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card |
| `kinSetup` | 260 | — | Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record |
| `hwKinT` | 275 | — | Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if… |
| `hwHingePose` | 299 | — | Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass): the… |
| `hwDoorMotion` | 325 | в | The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass (the same argu… |
| `hwCupPockets` | 343 | в | The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD o… |
| `hwPutHinges` | 363 | в | Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the links, which t… |
| `hwDrawerPick` | 406 | — | The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null |
| `hwPutDrawer` | 418 | в | Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc, the outer w… |
| `hwRunnerPick` | 433 | — | The runner record that has the moving parts cab / mid / drw (tools/gen-blum.js: Tandem 563), or null |
| `hwRunnerModel` | 437 | в | The runner record when its file is loaded, otherwise null (the caller draws nothing: there was no runner graphics before) |
| `hwPutRunners` | 454 | в | The runners of a drawer from the model (fh6, Blum Tandem 563, one on each side panel): the rail `cab` stays on the panel, the carriage `drw… |
| `hwReady` | 481 | в | Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives) |
| `hwDrawerModel` | 502 | в | The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then) |
| `hwRodPut` | 513 | в | The clothes rod from the model (tools/gen-closet.js, ClosetMaid): the tube is the extruded section of the profile model, a flange on each s… |
| `hwLegPick` | 533 | — | The leg record for a gap height, by data: every record of the type `leg` has `meta.leg.use = [from, to]` (mm of the gap it is used at); the… |
| `hwLegRange` | 550 | — | Where a gap height stands against the travel of the legs of the library (for the checks of the furniture) |
| `hwLegNote` | 561 | в | The remark of the check for the height of the plinth on legs, or '' when it is in the travel |
| `hwLegPut` | 585 | — | The adjustable kitchen leg from the model (models/src/furniture/leg, the record «leg»): the sole stands on the clean floor z0, the plate is… |
| `hwLegsPut` | 612 | в | The legs of a rectangular carcass: the corners (inset from the edges) and, when `mid` is set, two more in the middle of the long sides |
| `hwFootPut` | 651 | — | One levelling foot (conventional graphics): the round foot on the floor, the screw up to the underside of the bottom, the nut under the bot… |
| `hwFeetPut` | 675 | в | The levelling feet of a plinth box: 4 per section (as the bill row «Регулятор (подпятник) для цоколя»), in the corners behind the plinth |
| `HW_DMP` | 683 | в | Door damper (cfg.dmp): '' — none of its own (as before), the others are BLUMOTION for doors by the catalogue (pages 176–189) |
| `HW_DOPEN` | 690 | в | Drawer opening (cfg.dopen): '' — by the handle as before (BLUMOTION, with «push» — TIP-ON BLUMOTION) |
| `HW_TIP` | 698 | в | TIP-ON of the door (cfg.tip, only with the handle «без ручек»): '' — the pusher is a row of the specification only (as before), 'adapter' —… |
| `HW_TIPPOS` | 706 | в | Where the TIP-ON stands (cfg.tipPos): '' / 'side' — on the side panel or the partition opposite to the hinges (the default: the catalogue p… |
| `hwTipPos` | 712 | в | The place of the TIP-ON by a config: 'side' \| 'top' \| 'bottom' |
| `hwDrawerOpen` | 718 | в | The drawer opening in force for a config: 'plain' \| 'bm' \| 'tipbm' \| 'servo' (cfg.dopen, else by the handle like before) |
| `hwDrawerExtra` | 723 | в | The drawer opening that brings parts of its own (3D and rows): 'tipbm' or 'servo' only when chosen in cfg.dopen, else '' (an old project do… |
| `hwTipOnOn` | 728 | в | Whether the TIP-ON pusher of the doors is drawn with its adapter (cfg.tip) — only with the handle «без ручек» |
| `hwRec` | 732 | — | Record of the library by type and article (any series), or null |
| `hwDmpRec` | 736 | — | The record of the door damper for cfg.dmp ('a973' / 'a971' / 'a970'), or null |
| `hwPutDamper` | 749 | в | Puts the BLUMOTION of a door: 'a973' — on the arm of every hinge (the model is exported in the frame of the CLIP hinge, so it sits on the a… |
| `hwPartBox` | 781 | — | Box [x0,y0,z0,x1,y1,z1] of one part of a decoded model (axes of Контур, mm) |
| `hwLiftBox` | 800 | — | The box of a lift model by which it is placed and the side it is drawn for: the mechanism part (HK-S) or the parts that are drawn (the mode… |
| `hwPutLift` | 831 | в | One power mechanism of an AVENTOS lift (type `lift`, models of Blum 3D Warehouse: tools/gen-blum-aventos.js) on a side panel of a cabinet:… |
| `hwPutLiftLever` | 891 | — | A lever of the model (a part of the record with the centres of its two holes: meta.pivots[id] = { a, b } — [y, z] of the model) in place of… |
| `hwPutLiftArms` | 930 | в | The levers of an AVENTOS lift on one side panel (aventos.js avArms, in the frame of the front): parametric bars between the axes with pins… |
| `hwTipOnRecs` | 955 | — | Records of the TIP-ON of a door: unit 956A1004 and the inline adapter 956A1201, or null while the library has none |
| `hwPutTipOn` | 972 | в | Puts a TIP-ON pusher of a door on the side panel opposite to the hinges: the inline adapter 956A1201 and the housing of 956A1004 on the pan… |
| `hwTipOnPush` | 1027 | — | The geometry of the TIP-ON push of a door: the push-out path (mm) and the angle (rad) the door turns by while the plunger pushes it out, fo… |
| `hwTipOnPose` | 1045 | в | The pose of a door with a TIP-ON pusher by the eased progress u of the opening 0…1: first (up to HW_TIP_PUSH_U) the plunger comes out by th… |
| `hwTipBmPick` | 1057 | в | Record of the TIP-ON BLUMOTION set by the nominal length of the drawer (catalogue p |
| `hwPutTipBm` | 1065 | в | Puts the TIP-ON BLUMOTION set of one drawer on the side panel `side` ('L' / 'R'), its rear end at y yR (the back wall; y grows to the front… |
| `hwPutZ10` | 1076 | — | Puts a part of the Z10 family (SERVO-DRIVE) by its article; `xf(X, Y, Z)` places a point of the model |
| `hwPutServoDrive` | 1088 | в | One SERVO-DRIVE drive of a drawer on the back wall (the frame of the Z10 models: the wall at Y = 14, the interior −Y, X across, Z up): the… |
| `hwPutServoBase` | 1097 | в | The common parts of SERVO-DRIVE of a section: the carrier profile Z10T1170A on the back wall (from z0, cut to hp) and the power supply Z10N… |
| `hwDoorDamperRows` | 1108 | в | Specification rows [name, qty] of the door damper (cfg.dmp): 'a973' — one per hinge (`hinges`), 'a971' / 'a970' — one per door |
| `hwTipOnAdapterRow` | 1115 | в | The adapter row of the TIP-ON pusher: the long unit 956A — inline adapter 956A1201, the short one 956. — 956.1201 (catalogue p |
| `hwDrawerLabel` | 1121 | в | The text of the drawer opening in a specification row: as before by the handle, else by cfg.dopen |
| `hwDrawerOpenRows` | 1133 | в | Extra specification rows [name, qty] of the drawer opening: TIP-ON BLUMOTION — a set T60L… per drawer by NL (catalogue p |
| `hwServoWatts` | 1164 | в | Power of the SERVO-DRIVE power supply of a product, W: from the record of the model (meta.elec.w, Z10NE04UG), 72 W when the library is not… |

### src/blocks/furniture/kitchen-3d.js (104 строк)

3D view of the kitchen constructor (the shared mini 3D viewer with kitchen picking and selection)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `K3` | 14 | э | (shell 1) |
| `k3SelBox` | 34 | — |  |
| `k3Pick` | 58 | — |  |
| `k3Btns` | 91 | в | The pressed state of the opening and x-ray buttons of the kitchen window |
| `k3Draw` | 98 | в |  |
| `drawKitchen3D` | 102 | в | Draws the kitchen in the 3D canvas; returns false when WebGL is unavailable |

### src/blocks/furniture/kitchen-fronts.js (276 строк)

Shaped kitchen fronts and handles: front styles (flat with rounded edges, shaker, slim shaker, ribbed), handles (bar on posts, edge profile, knob), the Gola ch…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KFS` | 11 | в |  |
| `KHC` | 17 | в |  |
| `kitSub` | 26 | в | A sub-builder in module coordinates; flush() merges it into the kitchen mesh |
| `shadeHex` | 47 | — |  |
| `kitFrontPanel` | 53 | в | One front panel between x0..x1, z0..z1, its back at y, thickness ft, in a style |
| `kitHandleShape` | 91 | в | Handle on a front (y — its face) |
| `kitGola` | 177 | в | Gola channel (C-section) along a base module at the top of its fronts |
| `kitApplianceShape` | 186 | в | Built-in appliance front: oven / steam with a glazed door and knobs, microwave, coffee machine, warming drawer |

### src/blocks/furniture/kitchen-island.js (1828 строк)

Kitchen islands and bar counters (type 'kisland'): islands — rectangular, with a seating overhang, two-level (work + raised bar), island-table, T-shaped, L-sha…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `knee` | 318 | — | seating height → recommended knee overhang (mm) and seat height |
| `icfg` | 324 | — |  |
| `kitOf` | 353 | — |  |
| `defMods` | 354 | — |  |
| `islandMods` | 401 | — |  |
| `W2` | 406 | — | local frame: x along the length, y across; the working side (cabinet fronts) faces −y |
| `wv` | 407 | — |  |
| `arcPoly` | 412 | — |  |
| `freeMods` | 421 | — | Modules of a free island by side: 0 — the working side, 1 — the back side |
| `endExt` | 431 | — | Width an end piece adds to the island |
| `freeIsland` | 436 | — | A free island: cabinets on the working side and (optionally) on the back side, any ends, any overhangs — assembled from kitchen modules (th… |
| `seatsAlong` | 533 | — | Stools along the seating edges |
| `islandKit` | 551 | — | The free island as a kitchen for the kitchen constructor (the same modules and parameters, edited in place) |
| `islandModel` | 578 | — | Geometry of the island in local coords: tops (polygons at heights), cabinet runs, panels, supports, seats |
| `seatOverhangs` | 857 | — | Overhang of a seating edge: distance from the edge to the nearest supporting body |
| `islandFoot` | 872 | — | Footprint of the island in world coords (tops, cabinet bodies) |
| `rayHit` | 876 | — |  |
| `islandChecks` | 885 | — |  |
| `islandKitAll` | 1021 | — | The cabinets of the island as one kitchen with a run per side (for the drawings): the free island itself, otherwise the virtual kitchens me… |
| `virtKits` | 1034 | — |  |
| `islandCaption` | 1085 | — | The caption of an island or a bar on the plan: text, screen point, font, align, baseline (the draw and labelBox use it) |
| `islandDraw` | 1101 | — |  |
| `railX` | 1155 | — |  |
| `railY` | 1156 | — |  |
| `islandBuild` | 1164 | — |  |
| `XT.kisland` | 1343 | — |  |
| `nearestDir` | 1706 | — |  |
| `mkIsland` | 1728 | — |  |
| `defineTools: island` | 1816 | — | Кухонный остров |
| `defineTools: barcounter` | 1822 | — | Барная стойка |

### src/blocks/furniture/kitchen.js (2994 строк)

Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KM` | 70 | в | кухня: зона по стенам (прямая, Г, П), модули в отдельном конструкторе — нижние, навесные, пеналы, техника; столешница, цоколь, фартук; фурн… |
| `kdep` | 151 | — | Depth of the worktop of a run (an island's back side has its own) |
| `kmFS` | 153 | в | Freestanding units: own height, no carcass, the worktop stops at them |
| `kitDefaults` | 161 | э | (samples 3, shell 1) |
| `kitWallPast` | 184 | — | Is there a wall right past an end of a run (then no end panel is needed there)? |
| `kitRuns` | 191 | — |  |
| `kitLayout` | 212 | э | (io 1, shell 1) |
| `kitAutofill` | 243 | э | Fills the modules of a kitchen by its runs: tall cabinet and base cabinets, the hob, the upper row; long walls are filled to the end (samples 3, shell 1) |
| `kitXF` | 356 | в |  |
| `kitHoodT` | 363 | — | Hood type of a hood module (its own or the kitchen's) |
| `kitHobT` | 365 | — | Hob type of a module with a hob |
| `kitFrontsOf` | 375 | э | (io 1) |
| `kitSinkOwn` | 474 | — | The library record of the steel single-bowl sink (Omoikiri) when the sink sk is such a sink, otherwise null |
| `kitXFlip` | 478 | — | Winding flip of a run frame: true when its frame (x along the run, y from the wall) is mirrored |
| `kitUnitCfg` | 480 | — | Config of the pseudo cabinet of a kitchen module (cabParts): the same carcass for the cutting list, the drawings, the 3D and the drilling |
| `kitUnit` | 534 | в | The unit of a kitchen module: the carcass (sides, bottom, roof or rails, back, shelves — cabParts), the fronts and the drawer boxes, with t… |
| `kitDrill` | 668 | — | The drilling of the kitchen (the same holes as the drawings): every module with a carcass of its own is drilled as the unit of kitUnit, the… |
| `kitCarcassPut` | 692 | — | The carcass of a module into the sub-builder `F` (x along the module): the panels of the unit with the bores of its drilling near the camer… |
| `kitSink` | 708 | — | Sink of a module: type, mounting, material (the kitchen's material by default) |
| `kitSinkGeom` | 725 | — | Geometry of a sink in the module frame (x along the run from the module's left edge, y from the wall): bowls (rectangles or a circle), the… |
| `kitTopHoles` | 778 | в | Cut-outs of the worktop in the run frame (x from the run start): sinks, and the opening of a vent hob |
| `kitMove` | 788 | — | Records the motion of one front of a module for the opening animation (blocks/furniture/open-anim): a door turns about its hinge edge (95°)… |
| `kitLiftDims` | 851 | — | Sizes of a kitchen flap for the choice of the AVENTOS lift (aventos.js avHint / avChecks / avBill): the height of the cabinet KH (the flap… |
| `kitFlaps` | 866 | — | The flaps of the wall modules of a kitchen (the modules with the AVENTOS lift): [{ it, f }] in the order of the layout |
| `kitLiftPut` | 882 | — | The power mechanisms of the chosen AVENTOS on both side panels of a wall module (hw-models.js hwPutLift, as in the casework): the front end… |
| `kitFlapDims` | 897 | — | Sizes of the kinematics of the lift of a kitchen flap (aventos.js AvMoveDims): the carcass of KIT_CT mm, its top half a gap of the fronts o… |
| `kitLiftArms` | 910 | — | The levers of the lift of a flap of a kitchen module on both side panels (aventos.js avArms → hw-models.js hwPutLiftArms; approximation, MI… |
| `kitHingeSpec` | 926 | — | CLIP hinges of a kitchen door from the Blum models (fh6), the same places as the corpus (hwHingeZs by hingesFor): the cup into `F` (rides w… |
| `kitCupPockets` | 934 | — | Round pockets of the hinge cups in the back of a kitchen door (MB.pockets; fh6): set before kitFrontPanel, `null` after |
| `kitHingesPut` | 939 | — | Blum hinges and mounting plates of a kitchen door (models; the arm on the carcass, the cup moves with the door group gid) |
| `kitBuild` | 958 | в | The meshes of the kitchen into `mb` |
| `kitApronCorner` | 1292 | — | The corner joint of the apron at the start ('a') or the end ('b') of a worktop piece: the mitre factor cot(φ/2) of the corner angle φ, or n… |
| `kitTopSegs` | 1308 | — | Pieces of the worktop of a run (they stop at tall units and freestanding appliances) with their cut-outs |
| `kitEndPanels` | 1332 | — | Decorative end panels (боковины) at the free ends of a run: the low row and the wall row |
| `kitEndParts` | 1358 | в | End panels as parts of the drawings (one unit) |
| `kitFreeUnit` | 1404 | — | Freestanding appliances: fridges (single, side-by-side, French door), a cooker, a washing machine |
| `kitSinkMesh` | 1518 | — | The sink: bowls, a drainer wing, the rim at the mounting height, the mixer |
| `kitModelsReady` | 1636 | в | Which of the manufacturer models of a kitchen (sink, mixer, hob with the hood) are loaded: part of the 3D cache key |
| `kitHobMesh` | 1645 | — | Hobs: induction, flex, gas with grates, domino, induction with a built-in hood |
| `kitHoodOpen` | 1713 | — | Open hoods: dome (chimney), inclined, built into the ceiling |
| `r_n` | 1752 | — |  |
| `kitHoodNorm` | 1762 | — | Height of the hood over the worktop by the norm: gas 750, electric 650 mm |
| `kitHoodZ` | 1764 | — | Bottom of the hood (its cabinet) above the floor |
| `kitHobGas` | 1774 | — |  |
| `kitHoodCab` | 1776 | — | Bottom of the cabinet of a hood module (raised over the hob so that the hood is high enough) |
| `kitHoodBottom` | 1781 | — | Height of the hood's underside above the floor (for the check over the hob); null — none / in the ceiling |
| `kitLowDepth` | 1788 | — | Plan depth of a base-row module (mm): appliances 600/680, a module with parts — by the parts, else the carcase depth + 18. |
| `kitCaptions` | 1808 | — | The captions of the base modules on the plan (the width in mm): text, screen point, font, align, baseline |
| `kitDraw` | 1820 | в |  |
| `kitHardware` | 1926 | в |  |
| `kitWorktopLen` | 1991 | — |  |
| `kitFinTop` | 1998 | — | The underside of the finished ceiling over the runs of a kitchen (the lowest one), mm; Infinity for a kitchen without runs |
| `kitChecks` | 2001 | э | (shell 1) |
| `kitchenPanelForm` | 2167 | — |  |
| `XT.kitchen` | 2207 | — |  |
| `kitNormal` | 2389 | в |  |
| `mkKitchen` | 2398 | — |  |
| `kitModU` | 2431 | — | The frame of a module for its parts: width, carcass depth, bottom and top heights |
| `kitModToParts` | 2447 | — | A standard module as separate parts (carcass, fronts, appliance envelopes) — to edit them one by one |
| `KD` | 2515 | э | (shell 1) |
| `openKitchen` | 2517 | э | Kitchen constructor dialog: 3D view or 2D elevation of the selected wall, module catalogue and settings (shell 1) |
| `kdE` | 2575 | в |  |
| `kitHooks` | 2581 | в | Hooks filled by other modules (the island registers its constructor proxy) |
| `kitNum` | 2583 | — | A number field of the lift group (the weight of the handle: step 0,05 kg, not negative) |
| `kitLiftUi` | 2593 | — | The choice of the AVENTOS lift of the wall modules with a flap by hand (cfg.lift…, aventos.js avLiftFields — the same fields and the hint a… |
| `renderKitchen` | 2600 | э | (shell 1) |
| `drawKitchenElevation` | 2828 | — | 2D elevation of the current wall with clickable modules |
| `kdDraw` | 2970 | — | Redraws the view area of the kitchen dialog in the current mode (3D, or the 2D elevation as fallback) |
| `defineTools: kitchen` | 2988 | — | Кухня (конструктор модулей) |

### src/blocks/furniture/mini3d.js (545 строк)

Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking, translucent walls behind the runs, a floor grid and a selec…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mini3D` | 27 | в |  |
| `bus.on('libmodel') в mini3D` | 540 | — | a model file (the unit of the lift, a hinge, a runner) arrives later than the first build: the open view is rebuilt when its key has change… |

### src/blocks/furniture/open-anim-3d.js (191 строк)

The opening animation of furniture in the main 3D view (three.js): the meshes of the moving groups (userData.grp) get a matrix per frame (open-anim.js), the li…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OA3` | 14 | э | Clock of the animation, ms (the tests replace it to freeze the frames) (shell 1) |
| `setMat` | 19 | — | The matrix (three.js, row-major set) of a 3×4 affine one |
| `pose` | 25 | — | Moves the groups of element `id` to the poses of `now` (force — also the unchanged ones) |
| `oa3Attach` | 82 | в | Registers the model of element e just built (build3) and gives it the state of its animation: a product shown open by the document (cfg.sho… |
| `kick` | 108 | — | Starts the frame loop (requestAnimationFrame) while some front moves |
| `oa3Groups` | 126 | э | The ids (groups) of the fronts of element id that open (shell 1) |
| `oa3IsOpen` | 131 | э | Whether some front of element id is open (or opening) (shell 1) |
| `setTo` | 136 | — | Sends the groups gids of element id to `to` (0 / 1): animated, at once with prefers-reduced-motion |
| `oa3Toggle` | 151 | э | «Открыть / Закрыть»: all the fronts of element id open, or (all open) close (shell 1) |
| `oa3One` | 157 | э | Opens / closes one front (group gid) of element id (shell 1) |
| `oa3Sweep` | 163 | — | Forgets the state of the animation of elements that are gone |
| `oa3Pose` | 168 | э | Poses the model of id at the time `now` at once (tests) (shell 1) |
| `uiHooks.frontTap` | 173 | — | a tap on a front of the selected product (view3d: pick3) opens or closes it alone |
| `oa3Xray` | 178 | э | «Рентген» of the furniture of the main 3D (the same switch as in «Показ ▾») (shell 1) |
| `oa3Btns` | 183 | в | Buttons of the properties of a product: «Открыть / Закрыть» (all fronts) and «Рентген» (data-xa = oatoggle / oaxray, see oa3Action) |
| `oa3Action` | 186 | в | Action of the buttons oa3Btns() for element e; true when it was one of them |

### src/blocks/furniture/open-anim.js (247 строк)

Opening animation of the fronts of case furniture and kitchens (show only: nothing is written into the document)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `oaEase` | 24 | — | Ease-in-out of the progress u in 0…1 |
| `oaReduced` | 30 | в | Whether the person asked the system for less motion (then a front jumps to its end position) |
| `oaTravel` | 42 | в | Full travel of a drawer of nominal length nl, mm |
| `oaProbe` | 46 | — | The matrix of a point map (x, y, z) → [x, y, z] that is affine (probed by the origin and the unit vectors) |
| `oaMul` | 56 | — | The product A·B (B is applied first) |
| `oaInv` | 65 | — | The inverse of an affine matrix (null if it is singular) |
| `oaPt` | 91 | — | The point p moved by M |
| `oaIsId` | 99 | в | Whether M is the identity (within 1e-9) |
| `oaApply` | 104 | в | dst = positions src moved by M (flat xyz arrays of the same length) |
| `oaApplyDir` | 115 | в | dst = directions src turned by the rotation part of M (the normals of a rigid motion) |
| `oaRotZ` | 128 | в | A turn by ang (rad) about the vertical axis through (px, py) |
| `oaRotX` | 134 | в | A turn by a (rad) about the horizontal axis along x through (y = py, z = pz): the flap of a lift (a < 0 opens it up and out) |
| `oaInnerShare` | 143 | в | Share 0…1 of the travel of an inner drawer (behind a hinged door) at the eased progress u: nothing in the first half (the door opens), then… |
| `oaShift` | 148 | в | A shift |
| `oaMatrix` | 156 | в | The world motion matrix of a move for the eased progress u: base · local(u) · local(0)⁻¹ · base⁻¹ (the closed pose is the identity, whateve… |
| `oaSubs` | 173 | в | The secondary groups of the moves (fh6): a move may carry `sub: [{ grp, local }]` — parts that follow the progress of the move by a motion… |
| `oaState` | 184 | в | The state of the groups of one product: progress 0…1 of each towards its target, in time |
| `oaStep` | 245 | в | Meshes of the links of a hinge for the progress u, quantized: the key of the pose (the angle in steps of `deg` degrees) so that a viewer re… |

### src/blocks/furniture/parts-editor.js (386 строк)

Own parts of furniture: a module of a kitchen or island, or a section of a wardrobe, can be built (or rebuilt) from separate parts — sides, bottom, top, shelve…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `nid` | 47 | — |  |
| `r1` | 48 | — |  |
| `PART_OPEN` | 51 | в | Opening of a door part: hinges left / right, a flap up / down, or fixed (a blind panel) |
| `partOpenSel` | 58 | — |  |
| `partBox` | 65 | — | Box [x0,y0,z0,x1,y1,z1] of a part |
| `partT` | 67 | — | Thickness: the smallest size |
| `partPreset` | 70 | — | A new part of kind k placed sensibly in the module U; `side` — 'L' / 'R' for verticals |
| `partCarcass` | 137 | в | A plain carcass: two sides, bottom, top (or two rails for a base unit under a worktop), back, plinth |
| `drawerPanels` | 162 | — | A drawer box as its panels: two sides and front / back wall of LDSP 16, a bottom of HDF in a groove 10 mm up (the box of the part is the ou… |
| `partsToCut` | 185 | в | The parts of a module as parts of the drawings (sizes, material, edge, box relative to zBase) |
| `partsFromCut` | 217 | в | Generated parts of a carcass (with boxes) as own parts to edit |
| `partCol` | 260 | в | Colour of a part in 3D and on the elevation |
| `partsMesh` | 275 | в | Draws the parts with B(x0,y0,z0,x1,y1,z1,col,op,part,tag) of the module |
| `partsEditor` | 293 | в | The editor: a list of parts with their sizes, buttons to add parts of each kind |

### src/blocks/furniture/room-fill.js (288 строк)

Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок, отделка сторон стен, обращённых в помещение, и плинтус…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rfCfg` | 22 | — |  |
| `nextId` | 27 | — |  |
| `fillRoom` | 29 | — | Fills the room at p; returns what was made |
| `mkRoomFill` | 229 | — |  |
| `defineTools: roomfill` | 282 | — | Отделка помещения: пол, потолок, стены и плинтус одним щелчком |

### src/blocks/furniture/sheet-furniture.js (468 строк)

Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood, HDF, doors with their hinges, drawer fronts, d…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sfR` | 38 | — |  |
| `sfP` | 39 | — |  |
| `sheetPreset` | 53 | э | Parts of a preset for an item w × h × d (carcass depth d; fronts in front of it) (shell 1) |
| `sheetParts` | 126 | в | cabParts of an own item: parts for the drawings / spec / 3D, fronts for the hardware and the plan |
| `sheetHardware` | 162 | в | Hardware of an own item: [name, qty, unit] |
| `sheetLiftDims` | 232 | — | Sizes of a flap of an own item for the choice of the AVENTOS lift (aventos.js avHint / avChecks / avBill): the height of the cabinet KH (th… |
| `sheetChecks` | 248 | в | Checks of the lift of an own item against the catalogue (aventos.js avChecks — the same as in the casework): a mismatch is a warning |
| `openSheetEditor` | 265 | э | Opens the parts editor of an own item: parts, presets, hinges, own hardware (shell 1) |
| `shLiftUi` | 291 | — | The choice of the AVENTOS lift of the flaps of an own item by hand (cfg.lift…, aventos.js avLiftFields — the same fields and the hint as in… |
| `renderSheet` | 301 | — |  |
| `hiddenDoorFor` | 399 | э | A hidden door made of furniture: the opening is lined with furniture jambs (MDF / LDSP boards — the hinges go into them), the leaf is a fur… (building 1, shell 1) |

### src/blocks/furniture/sheet-island.js (48 строк)

The drawing sheet of an island or a bar counter without cabinets: the plan of the tops, the panels and the supports (legs, a pipe, a column) with the overall s…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `polySvg` | 11 | — | SVG polygon of the points pts ([x, y] in plan mm) mapped by X, Y to the sheet |
| `fdGeneralPlan` | 14 | в | Sheet: the plan of an island / bar counter without cabinets — tops, panels, supports, the overall sizes; returns { body, scale } |

### src/blocks/furniture/tv.js (416 строк)

TV sets with stands and wall brackets

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tvDims` | 32 | — |  |
| `tvFixId` | 52 | — | The model of the flat fixed bracket by the screen: up to 32″ the small one (421×231), up to 55″ Peerless-AV SF640 (32–50″, VESA to 450×405)… |
| `tvOff` | 54 | — | Distance from the wall to the rear of the TV: a fixed bracket stands off as deep as its model (30,9 / 33,4 / 66,8 mm) |
| `tvPose` | 67 | — | The pose of the swivel bracket of a TV on a wall (tv-swivel.js), or null for another kind of mounting |
| `tvBuild` | 68 | — |  |
| `tvChecks` | 124 | в |  |
| `XT.tv` | 169 | — |  |
| `tvSwRows` | 332 | — | Read-only rows of the panel of a swivel bracket: the limits of the reach and of the turn at this reach, the plate of the bracket |
| `tvPoly` | 342 | — |  |
| `mkTV` | 354 | — |  |
| `defineTools: tv` | 409 | — | Телевизор и кронштейн |

### src/blocks/furniture/tz-front.js (92 строк)

Sheets of the technical task for the fronts of case furniture and the kitchen: the front with the blanks of its hinges and handle put where the drilling (`dril…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tzArtOf` | 15 | — | Article written in a name of the bill, or the word «уточнить»: a catalogue code is digits, a letter and digits (Blum 71B3550, 175H9160) |
| `tzFrontSheets` | 27 | в | The sheets of the technical task of the fronts of an item (at most `max`): { n, f } like the other sheets of `furnSheets` (`f` builds the b… |
| `tzFront` | 44 | — | The sheet of one front position: the blanks of its hinges, handle and runner on the front, the table from the bill |

### src/blocks/furniture/tz-sheet.js (661 строк)

The common sheet of the technical task (A3) for a part with hardware — a door leaf, a glass panel, a furniture front: the view of the part with sizes, the blan…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tzWrap` | 19 | — | Breaks a text into lines of at most n characters on spaces |
| `tzNum` | 32 | — | A size as written on the sheet: one decimal at most, decimal comma |
| `tzDim` | 34 | — | A dimension with the value as it is (one decimal), not rounded to millimetres as `dimS` writes it |
| `tzFeatText` | 40 | — | Text of a feature on a detail: Ø and depth, or the sizes of a milling |
| `profSvg` | 47 | — | The euro profile of a cylinder (Ø17 circle, slot 10 wide down to 33 overall, end R5) with its centre at (cx, cy), scale k, y down on the sh… |
| `featSvg` | 60 | — | One feature on a view: the circle or the rectangle (sheet mm), with the number of the row of the table |
| `viewSvg` | 105 | — | The view of the part with its features, marked edges, ordinate sizes and the overall sizes |
| `tzDimT` | 191 | — | A dimension with its own text (a size read from a drawing is a number; where there is none — the word) |
| `nodeBox` | 196 | — | The box [x0, x1, y0, y1] of the primitives of a node, mm (the sizes are not counted) |
| `nodePrims` | 226 | — | The primitives of a node as SVG: X, Y — mm of the node to the sheet, k — the scale; g — drawn as a drawing (black, GOST lines, type 2.5) |
| `nodeSvg` | 252 | — | A node enlarged: the views of the maker's drawing (see `hwNodes`) in a cell, one scale, the chains of sizes |
| `nodeSection` | 309 | — | The section of a node across the edge: the part near the edge (broken off by wavy lines at both sides), hatched by its material (GOST 2.306… |
| `tzNodeCell` | 372 | — | A node on the sheet of the nodes, drawn as a drawing: the views of the maker's drawing (`hwNodes`) in black lines of GOST 2.303 (the millin… |
| `detailSvg` | 425 | — | A blank enlarged: the edge (or the axis) of the part at the left, the features with their sizes; the lettering in a list at the right, join… |
| `tableSvg` | 496 | — | The table of the hardware: №, article, name, quantity |
| `tzSheet` | 541 | в | The body of the technical-task sheet |
| `tzList` | 611 | — | A sheet without a view: the common list of the hardware of a construction (table, notes, info) |
| `tzSvg` | 640 | — | A sheet of the technical task as the full SVG (frame, title block) — the same wrap as the other drawing sets |
| `uiHooks.tz` | 649 | — | the generators of the lower blocks (doors, glass) take the blanks and the sheet through the hook, not through an import of furniture |
