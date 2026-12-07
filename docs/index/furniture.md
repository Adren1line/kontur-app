# Указатель блока furniture — Мебель и кухни

Паспорт блока: `src/blocks/furniture/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/furniture/cabinets.js (1007 строк)

Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CBK` | 66 | в | корпусная мебель: корпус из ЛДСП (боковины, крыша/дно, перегородки, полки, задняя стенка, цоколь), фасады, ящики; деталировка с размерами и… |
| `BLUM_DR` | 77 | в |  |
| `cbDefaults` | 82 | э | (samples 3, shell 1) |
| `BLUM_NL` | 116 | в |  |
| `hingeCount` | 121 | в | Hinges by the door height (Blum chart): up to 900 — 2, 1600 — 3, 2000 — 4, 2400 — 5. |
| `hingesFor` | 125 | в | Hinges of a door h × w: by height and by mass (≈ 6 kg on a pair, then +1 per 4 kg) — the larger |
| `cabParts` | 130 | в | parts: every part also carries its box in local coordinates for 3D (so the model is exactly the деталировка) |
| `cabHingePick` | 267 | — | Hinge model of a door of a corpus (cab): the overlay over the panel on the hinge side (outer wall t, a divider t / 2), or null |
| `cabHingeX` | 272 | — | x of the inner face of the panel on the hinge side of a door: the outer wall (t) or the divider between the sections (centre at the gap, th… |
| `cabDoorExtras` | 281 | — | The door damper (cfg.dmp) and the TIP-ON pusher (handle «push») of a door of a corpus, from the Blum models: the damper on the hinge panel,… |
| `cabTipOn` | 303 | — | The TIP-ON pusher of a door of a corpus: the panel it stands on (opposite to the hinges), x of its inner face, the heights, and the pose by… |
| `cabDrawerExtras` | 339 | — | TIP-ON BLUMOTION (a set on both panels of the section) or SERVO-DRIVE (the drive on the back wall, the profile and the power supply once pe… |
| `cabDrill` | 374 | в | The drilling of a cabinet module (the same holes for the drawings, the 3D and the bill): the holes are written to the parts of `R`, the dri… |
| `cabHardware` | 382 | в | Bill of the hardware of a module: the fasteners and the shelf supports are counted from the drilling (cabDrill), the rest from the geometry |
| `cabBuild` | 432 | — | The meshes of a corpus into `mb` |
| `cabPoly` | 630 | — |  |
| `cabPanelForm` | 639 | — |  |
| `cabOwnForm` | 713 | — |  |
| `cabZ` | 746 | — | The bottom of a cabinet (`z`, mm from the floor) held under the finished ceiling: a wall cabinet is never drawn above it |
| `XT.cab` | 747 | — |  |
| `mkCab` | 912 | — |  |
| `defineTools: cab` | 990 | — | Шкаф или стеллаж: точка у стены |
| `migrate.step(order 60)` | 999 | — | v39.11: furniture keeps the height it was given; the old automatic filler strip to the ceiling is dropped |

### src/blocks/furniture/casework-ui.js (1058 строк)

Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, handles; per section — width, leaves, hinge side,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cwView` | 98 | э | The 3D viewer of the casework window (for the tests: the clock, the state of the fronts, the x-ray) (shell 1) |
| `cwE` | 101 | — |  |
| `openCasework` | 105 | э | Opens the constructor of case furniture element id (shell 1) |
| `cwNum` | 163 | — |  |
| `cwSel` | 165 | — |  |
| `cwCol` | 167 | — |  |
| `cwChk` | 168 | — |  |
| `cwBlumGrp` | 171 | — | The group «Открывание Blum»: TIP-ON of the doors (only with the handle «без ручек», cfg.tip), the drawer opening (cfg.dopen) and the hint o… |
| `cwShelfGrp` | 188 | — | The group «Полки»: the fixing of the loose shelves (cfg.shelfFix, shelf-ecc.js) |
| `cwGrp` | 190 | — |  |
| `cwSet` | 192 | — |  |
| `cwBind` | 198 | — |  |
| `renderCasework` | 212 | — | Re-renders the constructor panels and the view |
| `cwDraw2` | 593 | — | Redraws the view area: 3D, or the elevation of the current wall |
| `cwBtns` | 612 | — | The pressed state of the buttons of the window (the mode, the opened fronts, the x-ray) |
| `cwElevation` | 623 | — | Elevation of the current wall on a canvas (view: fronts or interior) with dimensions; fills CWD.hits |
| `cwSheetScale` | 902 | — | The scale of a sheet with the walls of G side by side: the one that fits wMax × hMax sheet mm (the width and the height of the working area) |
| `cwGeneral` | 907 | в | General view (A3): fronts of every wall with opening marks and dimensions |
| `cwGeneralInside` | 982 | в | Interior view (A3): carcass, zones and items of every wall, zone heights |

### src/blocks/furniture/casework.js (2707 строк)

Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, bookcases): the zone is picked along the finish…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CW_PR` | 78 | в |  |
| `CW_FT` | 93 | в | Front types: thickness, sheet material for the cutting list (or an order item), mass kg/m² |
| `CW_MILL` | 136 | в |  |
| `CW_GLASS` | 144 | в |  |
| `CW_HD` | 153 | в | Handles: projection from the front (mm) matters for the opening next to a wall |
| `CW_HCOL` | 163 | в |  |
| `CW_HINGE` | 169 | в |  |
| `CW_SL` | 174 | в |  |
| `CW_SLF` | 178 | в |  |
| `CW_ZK` | 184 | в |  |
| `CW_SP` | 196 | в | Interior presets of a section, zones from the bottom up (h 0 — takes the rest) |
| `cwDefaults` | 255 | в |  |
| `cwFT` | 299 | — |  |
| `cwRuns` | 302 | — |  |
| `cwXF` | 312 | в |  |
| `cwGeom` | 322 | э | Full geometry of the product: runs with carcass extents, sections with interior zones, fronts (shell 1) |
| `cwSpacerT` | 421 | — | Thickness of a spacer for the need `need` (mm): the nearest of CW_SPACER_ROW that is not smaller; above 32 mm — the smallest pack of two sh… |
| `cwSpacers` | 435 | — | Spacers (false strips) next to inner drawers / pull-outs: behind hinged doors for the hinge arms (none with 155° zero-protrusion hinges), b… |
| `cwItems` | 465 | — | Rods, lifts, pull-outs and inner drawers of a section (3D, hardware, parts) |
| `cwZones` | 518 | — | Interior zones of a section from the bottom up, separated by fixed shelves |
| `cwLeaves` | 546 | в |  |
| `cwHingedFronts` | 550 | — |  |
| `cwCoupe` | 609 | — | Sliding doors of a run: equal doors overlapping by the profile width, alternating tracks |
| `cwCoupeJoints` | 642 | — | Joint zones of the sliding doors in run-local x (doors overlap there; a drawer behind it hits the profile) |
| `cwRound` | 649 | — |  |
| `cwUnits` | 654 | в | Units for the drawings: { name, c: {w,h,d}, parts, no, sec } — boxes local to the section cell: x from the cell start, y from the carcass b… |
| `cwHingeName` | 953 | — |  |
| `cwOverlay` | 962 | — | Overhang of a door edge at its hinge side over the inner face of the panel, mm (negative: the door stands inside the opening) |
| `cwHingePick` | 967 | — | Hinge and plate model of a hinged door (by the overlay), or null |
| `cwHingeBlocks` | 975 | — | Heights beside the hinge plates of a door that are taken (hwHingeBlocks): the parts of the section behind the door (shelves, bottom, top, d… |
| `cwTipOn` | 1001 | — | The TIP-ON pusher of a door (cfg.tip, handle «push»), or null: on the side panel or the partition opposite to the hinges (cfg.tipPos '' / '… |
| `cwHinges` | 1050 | — | Hinges per door: by height (Blum chart) and by mass (≈ 6 kg per hinge pair, then +1 per 4 kg) |
| `cwFrontKg` | 1053 | — |  |
| `cwDrill` | 1063 | в | The drilling of a casework item: one carcass along each run (the sections of a run share partitions, so they are drilled together), the sam… |
| `cwHardware` | 1089 | в | Bill of the hardware of a casework item: the fasteners and the supports are counted from the drilling (cwDrill), the rest from the geometry |
| `cwMass` | 1231 | в | Mass of the product, kg (carcass, fronts, doors), from areas × kg/m² |
| `cwChecks` | 1253 | в |  |
| `cwLiftGap` | 1434 | — | Ceiling gap that lets a carcass assembled lying on the floor be raised: the side diagonal must pass under the ceiling (+10 mm) |
| `cwApply` | 1442 | в | Applies a product template: settings and sections with interiors for every run |
| `cwShade` | 1532 | — |  |
| `cwFrontMesh` | 1538 | — | A front panel at y0 (outer face at y0 + th) with the style of its type |
| `cwHandleMesh` | 1660 | — | The handle of a front |
| `cwMeshes` | 1852 | в | Meshes of the product |
| `cwFoot` | 2270 | — |  |
| `cwDraw` | 2277 | — |  |
| `cwPanelForm` | 2368 | — |  |
| `XT.casework` | 2425 | — |  |
| `cwRaySeg` | 2556 | — |  |
| `cwRay` | 2565 | — |  |
| `cwNiche` | 2578 | э | A niche around point p: the nearest wall face behind, the side walls left and right (shell 1) |
| `cwWallAt` | 2606 | — |  |
| `cwCreate` | 2610 | э | Creates the product along the runs, detects walls at the run ends, fills it with a template (samples 3, building 1, shell 1) |
| `mkCasework` | 2621 | — |  |
| `defineTools: casework` | 2701 | — | Корпусная мебель по стенам (генератор) |

### src/blocks/furniture/checks-furniture.js (26 строк)

Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('tv')` | 11 | — | порядок 89 |
| `checkRule('kitchen')` | 19 | — | порядок 90 |

### src/blocks/furniture/drilling.js (521 строк)

Drilling (присадка) of case furniture from the geometry of its parts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DR_JOIN` | 21 | в | Connection systems of the carcass |
| `DR_K` | 26 | э | Kinds of holes: label and colour on the drawings (io 1) |
| `R1` | 39 | — |  |
| `pGeo` | 42 | — | Box of a part as lo / hi arrays, thickness axis, length and width axes |
| `toPart` | 57 | — | Place of a 3D point on a part: x along L, y along W (from the box corner) |
| `drSpots` | 61 | — | Spots of connectors along a joint of length L: 50 mm from the ends, ≤ 250 mm apart |
| `isFront` | 69 | — |  |
| `isInnerFront` | 71 | — |  |
| `isLooseShelf` | 72 | — |  |
| `isCarcass` | 74 | — | Parts that take connectors in the carcass: the false strips behind hinged doors (fd9) are joined to the shelves like a partition, the other… |
| `drillUnit` | 87 | э | Drilling of one unit |
| `drSig` | 388 | в | Signature of the drilling of a part (identical parts share a position only with identical holes) |
| `drHardware` | 395 | э | Hardware rows from the drilling counts: [name, qty, unit] |
| `drRows` | 424 | в | The hardware rows of an item with the fasteners from the drilling: the rows of `rows` ([name, qty, unit]) that drHardware counts (confirmat… |
| `drCSV` | 428 | в | The drilling of all parts as CSV (one line per hole) for the machine operator |
| `drConfFace` | 455 | — | Numbers of the confirmat bore in the face the head sits in: the data of the model `meta.drill.face` (tools/gen-confirmat.js), the table whe… |
| `drBores` | 471 | э | The 3D bores of the parts of a drilled unit (after drillUnit): the same holes as the drawing and the CSV, as `mb.bores` items in the coordi… |

### src/blocks/furniture/furniture-drawings.js (1387 строк)

Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly scheme, specification

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FD_SHEET` | 24 | э | корпусная мебель и кухня: комплект чертежей (A3) — общий вид с размерами, деталировка с кромкой и присадкой, карты раскроя ЛДСП / ХДФ / МДФ… (io 1) |
| `FD_KERF` | 29 | э | (io 1) |
| `FD_TRIM` | 30 | э | (io 1) |
| `edgeInfo` | 31 | э | (io 1) |
| `cabFurnUnit` | 43 | — |  |
| `kitFurnUnits` | 48 | в | Units of the drawing model of a kitchen (or of the pseudo kitchen of an island): modules with fronts and drawer boxes, and the decorative e… |
| `furnModel` | 85 | э | (views 2, io 1, shell 1) |
| `furnPackSheets` | 175 | — |  |
| `svgT` | 253 | э | (building 1) |
| `svgL` | 256 | э | (building 1) |
| `svgR` | 259 | э | (building 1) |
| `arrowHead` | 262 | — |  |
| `dimS` | 268 | э | dimension between (x1,y1)-(x2,y2) offset perpendicular by off (sheet mm), value in real mm (building 1) |
| `balloon` | 292 | — |  |
| `balloonCol` | 299 | — |  |
| `fdFrame` | 318 | э | frame and title block (simplified ГОСТ 2.104, form 1) (building 1) |
| `fdScale` | 369 | э | (building 1) |
| `niceK` | 374 | э | (building 1) |
| `fdGeneralCab` | 381 | — |  |
| `fdGeneralKit` | 486 | — |  |
| `fdPartCell` | 560 | — |  |
| `fdDetails` | 604 | — |  |
| `drHolesSvg` | 626 | — | SVG of the holes of a part: X(x), Y(y) map part mm to sheet mm, k — scale; numbers — label each hole (the labels are spread so that none li… |
| `drLegend` | 687 | — |  |
| `fdDrill` | 704 | — | Sheet: drilling map of one part — the part to scale with all holes numbered, ordinate sizes and the hole table |
| `fdCut` | 795 | — |  |
| `fdHwCalc` | 881 | — |  |
| `fdSpec` | 994 | — |  |
| `furnSheets` | 1089 | э | (views 2, io 1) |
| `planSheets` | 1128 | — | The sheets of an item that is only a top on supports (no cabinets): the plan sheet, framed like the others |
| `openFurnDraw` | 1140 | э | (shell 1) |
| `uiHooks.openFurnDraw` | 1191 | — | the door panel (building) opens the drawings through the hook, not through an import of furniture |
| `fdCur` | 1192 | — |  |
| `renderFurnDraw` | 1202 | — |  |
| `fdBlobSave` | 1261 | э | (io 2, views 1) |
| `fdHTML` | 1304 | — |  |
| `fdSave` | 1309 | — |  |
| `fdCadMenu` | 1326 | — | Small menu of the CAD exports of the furniture item |
| `fdPrint` | 1365 | — |  |

### src/blocks/furniture/hw-models.js (932 строк)

Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their mounting plates, the TANDEMBOX antaro…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hwModelPut` | 16 | — | libModelPut that marks what it puts as hardware (mesh.hw): the «Рентген» view keeps such meshes solid and in their own colour |
| `hwHingeUse` | 31 | э | Limits the choice of hwHingePick to the hinges with the given articles (any fixing, any series), nearest cup position wins; an empty list o… (shell 1) |
| `hwHingePick` | 39 | в | The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null |
| `hwPlateOf` | 57 | — | Mounting plate of a hinge by data: the record of the plate whose article is `meta.plate` of the hinge (tools/gen-blum.js: 173H7100 for the… |
| `HW_SPACER_ADD` | 65 | в | Spare between the closed hinge with its plate and the false strip (spacer) beside the inner drawers, added to the reach of the hinge inside… |
| `HW_FRONT_GAP` | 67 | в | Spare between the front of an inner drawer and the closed hinge with its plate along the depth, mm |
| `hwHingeEnvelope` | 76 | в | How far a hinge with its mounting plate reaches into the carcass: `reachIn` from the inner face of the side panel (along X) and `back` behi… |
| `hwHingeAvoid` | 88 | э | Switch of the avoidance of shelves by the hinges (hwHingePlace): false brings back the usual places — for the developer and the «before» pi… (shell 1) |
| `hwPlateBox` | 98 | — | Size of the mounting plate that sits on the side panel under a hinge: [along Y, along Z], mm (the default plate record, else 173H7100) |
| `hwHingePlace` | 115 | в | The places of the hinges along a door of height L for n hinges: the rule of drilling.js (70 / 100 mm from the ends, evenly between), then a… |
| `hwHingeStripAt` | 146 | в | The strip of heights a hinge plate takes at height z (mm, as in hwHingePlace): a block for the heights of something that must not stand on… |
| `hwHingeZs` | 151 | в | Heights of the hinges along a door of height L for n hinges (hwHingePlace): 70 / 100 mm from the ends, moved off the shelves by `blocks` |
| `hwHingeBlocks` | 168 | в | The parts that can stand on the place of a hinge plate, as heights from the bottom of the door for hwHingePlace: the horizontal panels (she… |
| `kinPin` | 195 | — | Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card |
| `kinSetup` | 200 | — | Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record |
| `hwKinT` | 215 | — | Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if… |
| `hwHingePose` | 239 | — | Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass): the… |
| `hwDoorMotion` | 265 | в | The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass (the same argu… |
| `hwCupPockets` | 283 | в | The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD o… |
| `hwPutHinges` | 303 | в | Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the links, which t… |
| `hwDrawerPick` | 346 | — | The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null |
| `hwPutDrawer` | 358 | в | Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc, the outer w… |
| `hwRunnerPick` | 373 | — | The runner record that has the moving parts cab / mid / drw (tools/gen-blum.js: Tandem 563), or null |
| `hwRunnerModel` | 377 | в | The runner record when its file is loaded, otherwise null (the caller draws nothing: there was no runner graphics before) |
| `hwPutRunners` | 394 | в | The runners of a drawer from the model (fh6, Blum Tandem 563, one on each side panel): the rail `cab` stays on the panel, the carriage `drw… |
| `hwReady` | 421 | в | Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives) |
| `hwDrawerModel` | 441 | в | The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then) |
| `hwRodPut` | 452 | в | The clothes rod from the model (tools/gen-closet.js, ClosetMaid): the tube is the extruded section of the profile model, a flange on each s… |
| `hwLegPick` | 472 | — | The leg record for a gap height, by data: every record of the type `leg` has `meta.leg.use = [from, to]` (mm of the gap it is used at); the… |
| `hwLegRange` | 489 | — | Where a gap height stands against the travel of the legs of the library (for the checks of the furniture) |
| `hwLegNote` | 500 | в | The remark of the check for the height of the plinth on legs, or '' when it is in the travel |
| `hwLegPut` | 524 | — | The adjustable kitchen leg from the model (models/src/furniture/leg, the record «leg»): the sole stands on the clean floor z0, the plate is… |
| `hwLegsPut` | 551 | в | The legs of a rectangular carcass: the corners (inset from the edges) and, when `mid` is set, two more in the middle of the long sides |
| `hwFootPut` | 590 | — | One levelling foot (conventional graphics): the round foot on the floor, the screw up to the underside of the bottom, the nut under the bot… |
| `hwFeetPut` | 614 | в | The levelling feet of a plinth box: 4 per section (as the bill row «Регулятор (подпятник) для цоколя»), in the corners behind the plinth |
| `HW_DMP` | 622 | в | Door damper (cfg.dmp): '' — none of its own (as before), the others are BLUMOTION for doors by the catalogue (pages 176–189) |
| `HW_DOPEN` | 629 | в | Drawer opening (cfg.dopen): '' — by the handle as before (BLUMOTION, with «push» — TIP-ON BLUMOTION) |
| `HW_TIP` | 637 | в | TIP-ON of the door (cfg.tip, only with the handle «без ручек»): '' — the pusher is a row of the specification only (as before), 'adapter' —… |
| `HW_TIPPOS` | 645 | в | Where the TIP-ON stands (cfg.tipPos): '' / 'side' — on the side panel or the partition opposite to the hinges (the default: the catalogue p… |
| `hwTipPos` | 651 | в | The place of the TIP-ON by a config: 'side' \| 'top' \| 'bottom' |
| `hwDrawerOpen` | 657 | в | The drawer opening in force for a config: 'plain' \| 'bm' \| 'tipbm' \| 'servo' (cfg.dopen, else by the handle like before) |
| `hwDrawerExtra` | 662 | в | The drawer opening that brings parts of its own (3D and rows): 'tipbm' or 'servo' only when chosen in cfg.dopen, else '' (an old project do… |
| `hwTipOnOn` | 667 | в | Whether the TIP-ON pusher of the doors is drawn with its adapter (cfg.tip) — only with the handle «без ручек» |
| `hwRec` | 671 | — | Record of the library by type and article (any series), or null |
| `hwDmpRec` | 675 | — | The record of the door damper for cfg.dmp ('a973' / 'a971' / 'a970'), or null |
| `hwPutDamper` | 688 | в | Puts the BLUMOTION of a door: 'a973' — on the arm of every hinge (the model is exported in the frame of the CLIP hinge, so it sits on the a… |
| `hwTipOnRecs` | 720 | — | Records of the TIP-ON of a door: unit 956A1004 and the inline adapter 956A1201, or null while the library has none |
| `hwPutTipOn` | 737 | в | Puts a TIP-ON pusher of a door on the side panel opposite to the hinges: the inline adapter 956A1201 and the housing of 956A1004 on the pan… |
| `hwTipOnPush` | 792 | — | The geometry of the TIP-ON push of a door: the push-out path (mm) and the angle (rad) the door turns by while the plunger pushes it out, fo… |
| `hwTipOnPose` | 810 | в | The pose of a door with a TIP-ON pusher by the eased progress u of the opening 0…1: first (up to HW_TIP_PUSH_U) the plunger comes out by th… |
| `hwTipBmPick` | 822 | в | Record of the TIP-ON BLUMOTION set by the nominal length of the drawer (catalogue p |
| `hwPutTipBm` | 830 | в | Puts the TIP-ON BLUMOTION set of one drawer on the side panel `side` ('L' / 'R'), its rear end at y yR (the back wall; y grows to the front… |
| `hwPutZ10` | 841 | — | Puts a part of the Z10 family (SERVO-DRIVE) by its article; `xf(X, Y, Z)` places a point of the model |
| `hwPutServoDrive` | 853 | в | One SERVO-DRIVE drive of a drawer on the back wall (the frame of the Z10 models: the wall at Y = 14, the interior −Y, X across, Z up): the… |
| `hwPutServoBase` | 862 | в | The common parts of SERVO-DRIVE of a section: the carrier profile Z10T1170A on the back wall (from z0, cut to hp) and the power supply Z10N… |
| `hwDoorDamperRows` | 873 | в | Specification rows [name, qty] of the door damper (cfg.dmp): 'a973' — one per hinge (`hinges`), 'a971' / 'a970' — one per door |
| `hwTipOnAdapterRow` | 880 | в | The adapter row of the TIP-ON pusher: the long unit 956A — inline adapter 956A1201, the short one 956. — 956.1201 (catalogue p |
| `hwDrawerLabel` | 886 | в | The text of the drawer opening in a specification row: as before by the handle, else by cfg.dopen |
| `hwDrawerOpenRows` | 898 | в | Extra specification rows [name, qty] of the drawer opening: TIP-ON BLUMOTION — a set T60L… per drawer by NL (catalogue p |
| `hwServoWatts` | 929 | в | Power of the SERVO-DRIVE power supply of a product, W: from the record of the model (meta.elec.w, Z10NE04UG), 72 W when the library is not… |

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

### src/blocks/furniture/kitchen-island.js (1810 строк)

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
| `islandDraw` | 1080 | — |  |
| `railX` | 1143 | — |  |
| `railY` | 1144 | — |  |
| `islandBuild` | 1152 | — |  |
| `XT.kisland` | 1331 | — |  |
| `nearestDir` | 1688 | — |  |
| `mkIsland` | 1710 | — |  |
| `defineTools: island` | 1798 | — | Кухонный остров |
| `defineTools: barcounter` | 1804 | — | Барная стойка |

### src/blocks/furniture/kitchen.js (2781 строк)

Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KM` | 49 | в | кухня: зона по стенам (прямая, Г, П), модули в отдельном конструкторе — нижние, навесные, пеналы, техника; столешница, цоколь, фартук; фурн… |
| `kdep` | 130 | — | Depth of the worktop of a run (an island's back side has its own) |
| `kmFS` | 132 | в | Freestanding units: own height, no carcass, the worktop stops at them |
| `kitDefaults` | 140 | э | (samples 3, shell 1) |
| `kitWallPast` | 163 | — | Is there a wall right past an end of a run (then no end panel is needed there)? |
| `kitRuns` | 170 | — |  |
| `kitLayout` | 191 | э | (io 1, shell 1) |
| `kitAutofill` | 222 | э | Fills the modules of a kitchen by its runs: tall cabinet and base cabinets, the hob, the upper row; long walls are filled to the end (samples 3, shell 1) |
| `kitXF` | 335 | в |  |
| `kitHoodT` | 342 | — | Hood type of a hood module (its own or the kitchen's) |
| `kitHobT` | 344 | — | Hob type of a module with a hob |
| `kitFrontsOf` | 352 | э | (io 1) |
| `kitSinkOwn` | 451 | — | The library record of the steel single-bowl sink (Omoikiri) when the sink sk is such a sink, otherwise null |
| `kitXFlip` | 455 | — | Winding flip of a run frame: true when its frame (x along the run, y from the wall) is mirrored |
| `kitUnitCfg` | 457 | — | Config of the pseudo cabinet of a kitchen module (cabParts): the same carcass for the cutting list, the drawings, the 3D and the drilling |
| `kitUnit` | 511 | в | The unit of a kitchen module: the carcass (sides, bottom, roof or rails, back, shelves — cabParts), the fronts and the drawer boxes, with t… |
| `kitDrill` | 630 | — | The drilling of the kitchen (the same holes as the drawings): every module with a carcass of its own is drilled as the unit of kitUnit, the… |
| `kitCarcassPut` | 654 | — | The carcass of a module into the sub-builder `F` (x along the module): the panels of the unit with the bores of its drilling near the camer… |
| `kitSink` | 670 | — | Sink of a module: type, mounting, material (the kitchen's material by default) |
| `kitSinkGeom` | 687 | — | Geometry of a sink in the module frame (x along the run from the module's left edge, y from the wall): bowls (rectangles or a circle), the… |
| `kitTopHoles` | 740 | в | Cut-outs of the worktop in the run frame (x from the run start): sinks, and the opening of a vent hob |
| `kitMove` | 749 | — | Records the motion of one front of a module for the opening animation (blocks/furniture/open-anim): a door turns about its hinge edge (95°)… |
| `kitHingeSpec` | 795 | — | CLIP hinges of a kitchen door from the Blum models (fh6), the same places as the corpus (hwHingeZs by hingesFor): the cup into `F` (rides w… |
| `kitCupPockets` | 803 | — | Round pockets of the hinge cups in the back of a kitchen door (MB.pockets; fh6): set before kitFrontPanel, `null` after |
| `kitHingesPut` | 808 | — | Blum hinges and mounting plates of a kitchen door (models; the arm on the carcass, the cup moves with the door group gid) |
| `kitBuild` | 827 | в | The meshes of the kitchen into `mb` |
| `kitApronCorner` | 1144 | — | The corner joint of the apron at the start ('a') or the end ('b') of a worktop piece: the mitre factor cot(φ/2) of the corner angle φ, or n… |
| `kitTopSegs` | 1160 | — | Pieces of the worktop of a run (they stop at tall units and freestanding appliances) with their cut-outs |
| `kitEndPanels` | 1184 | — | Decorative end panels (боковины) at the free ends of a run: the low row and the wall row |
| `kitEndParts` | 1210 | в | End panels as parts of the drawings (one unit) |
| `kitFreeUnit` | 1256 | — | Freestanding appliances: fridges (single, side-by-side, French door), a cooker, a washing machine |
| `kitSinkMesh` | 1370 | — | The sink: bowls, a drainer wing, the rim at the mounting height, the mixer |
| `kitModelsReady` | 1488 | в | Which of the manufacturer models of a kitchen (sink, mixer, hob with the hood) are loaded: part of the 3D cache key |
| `kitHobMesh` | 1497 | — | Hobs: induction, flex, gas with grates, domino, induction with a built-in hood |
| `kitHoodOpen` | 1565 | — | Open hoods: dome (chimney), inclined, built into the ceiling |
| `r_n` | 1604 | — |  |
| `kitHoodNorm` | 1614 | — | Height of the hood over the worktop by the norm: gas 750, electric 650 mm |
| `kitHoodZ` | 1616 | — | Bottom of the hood (its cabinet) above the floor |
| `kitHobGas` | 1626 | — |  |
| `kitHoodCab` | 1628 | — | Bottom of the cabinet of a hood module (raised over the hob so that the hood is high enough) |
| `kitHoodBottom` | 1633 | — | Height of the hood's underside above the floor (for the check over the hob); null — none / in the ceiling |
| `kitDraw` | 1640 | в |  |
| `kitHardware` | 1752 | в |  |
| `kitWorktopLen` | 1814 | — |  |
| `kitFinTop` | 1821 | — | The underside of the finished ceiling over the runs of a kitchen (the lowest one), mm; Infinity for a kitchen without runs |
| `kitChecks` | 1824 | э | (shell 1) |
| `kitchenPanelForm` | 1975 | — |  |
| `XT.kitchen` | 2015 | — |  |
| `kitNormal` | 2195 | в |  |
| `mkKitchen` | 2204 | — |  |
| `kitModU` | 2237 | — | The frame of a module for its parts: width, carcass depth, bottom and top heights |
| `kitModToParts` | 2253 | — | A standard module as separate parts (carcass, fronts, appliance envelopes) — to edit them one by one |
| `KD` | 2321 | э | (shell 1) |
| `openKitchen` | 2323 | э | Kitchen constructor dialog: 3D view or 2D elevation of the selected wall, module catalogue and settings (shell 1) |
| `kdE` | 2381 | в |  |
| `kitHooks` | 2387 | в | Hooks filled by other modules (the island registers its constructor proxy) |
| `renderKitchen` | 2388 | э | (shell 1) |
| `drawKitchenElevation` | 2615 | — | 2D elevation of the current wall with clickable modules |
| `kdDraw` | 2757 | — | Redraws the view area of the kitchen dialog in the current mode (3D, or the 2D elevation as fallback) |
| `defineTools: kitchen` | 2775 | — | Кухня (конструктор модулей) |

### src/blocks/furniture/mini3d.js (539 строк)

Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking, translucent walls behind the runs, a floor grid and a selec…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mini3D` | 26 | в |  |

### src/blocks/furniture/open-anim-3d.js (187 строк)

The opening animation of furniture in the main 3D view (three.js): the meshes of the moving groups (userData.grp) get a matrix per frame (open-anim.js), the li…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OA3` | 14 | э | Clock of the animation, ms (the tests replace it to freeze the frames) (shell 1) |
| `setMat` | 19 | — | The matrix (three.js, row-major set) of a 3×4 affine one |
| `pose` | 25 | — | Moves the groups of element `id` to the poses of `now` (force — also the unchanged ones) |
| `oa3Attach` | 78 | в | Registers the model of element e just built (build3) and gives it the state of its animation: a product shown open by the document (cfg.sho… |
| `kick` | 104 | — | Starts the frame loop (requestAnimationFrame) while some front moves |
| `oa3Groups` | 122 | э | The ids (groups) of the fronts of element id that open (shell 1) |
| `oa3IsOpen` | 127 | э | Whether some front of element id is open (or opening) (shell 1) |
| `setTo` | 132 | — | Sends the groups gids of element id to `to` (0 / 1): animated, at once with prefers-reduced-motion |
| `oa3Toggle` | 147 | э | «Открыть / Закрыть»: all the fronts of element id open, or (all open) close (shell 1) |
| `oa3One` | 153 | э | Opens / closes one front (group gid) of element id (shell 1) |
| `oa3Sweep` | 159 | — | Forgets the state of the animation of elements that are gone |
| `oa3Pose` | 164 | э | Poses the model of id at the time `now` at once (tests) (shell 1) |
| `uiHooks.frontTap` | 169 | — | a tap on a front of the selected product (view3d: pick3) opens or closes it alone |
| `oa3Xray` | 174 | э | «Рентген» of the furniture of the main 3D (the same switch as in «Показ ▾») (shell 1) |
| `oa3Btns` | 179 | в | Buttons of the properties of a product: «Открыть / Закрыть» (all fronts) and «Рентген» (data-xa = oatoggle / oaxray, see oa3Action) |
| `oa3Action` | 182 | в | Action of the buttons oa3Btns() for element e; true when it was one of them |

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

### src/blocks/furniture/room-fill.js (281 строк)

Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок, отделка сторон стен, обращённых в помещение, и плинтус…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rfCfg` | 22 | — |  |
| `nextId` | 27 | — |  |
| `fillRoom` | 29 | — | Fills the room at p; returns what was made |
| `mkRoomFill` | 222 | — |  |
| `defineTools: roomfill` | 275 | — | Отделка помещения: пол, потолок, стены и плинтус одним щелчком |

### src/blocks/furniture/sheet-furniture.js (397 строк)

Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood, HDF, doors with their hinges, drawer fronts, d…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sfR` | 37 | — |  |
| `sfP` | 38 | — |  |
| `sheetPreset` | 52 | э | Parts of a preset for an item w × h × d (carcass depth d; fronts in front of it) (shell 1) |
| `sheetParts` | 125 | в | cabParts of an own item: parts for the drawings / spec / 3D, fronts for the hardware and the plan |
| `sheetHardware` | 159 | в | Hardware of an own item: [name, qty, unit] |
| `openSheetEditor` | 223 | э | Opens the parts editor of an own item: parts, presets, hinges, own hardware (shell 1) |
| `renderSheet` | 242 | — |  |
| `hiddenDoorFor` | 328 | э | A hidden door made of furniture: the opening is lined with furniture jambs (MDF / LDSP boards — the hinges go into them), the leaf is a fur… (building 1, shell 1) |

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
