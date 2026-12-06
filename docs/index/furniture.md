# Указатель блока furniture — Мебель и кухни

Паспорт блока: `src/blocks/furniture/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/furniture/cabinets.js (799 строк)

Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CBK` | 53 | в | корпусная мебель: корпус из ЛДСП (боковины, крыша/дно, перегородки, полки, задняя стенка, цоколь), фасады, ящики; деталировка с размерами и… |
| `BLUM_DR` | 64 | в |  |
| `cbDefaults` | 69 | э | (samples 3, shell 1) |
| `BLUM_NL` | 103 | в |  |
| `hingeCount` | 108 | в | Hinges by the door height (Blum chart): up to 900 — 2, 1600 — 3, 2000 — 4, 2400 — 5. |
| `hingesFor` | 112 | в | Hinges of a door h × w: by height and by mass (≈ 6 kg on a pair, then +1 per 4 kg) — the larger |
| `cabParts` | 117 | в | parts: every part also carries its box in local coordinates for 3D (so the model is exactly the деталировка) |
| `cabHingePick` | 254 | — | Hinge model of a door of a corpus (cab): the overlay over the panel on the hinge side (outer wall t, a divider t / 2), or null |
| `cabHingeX` | 259 | — | x of the inner face of the panel on the hinge side of a door: the outer wall (t) or the divider between the sections (centre at the gap, th… |
| `cabDoorExtras` | 268 | — | The door damper (cfg.dmp) and the TIP-ON pusher (handle «push») of a door of a corpus, from the Blum models: the damper on the hinge panel,… |
| `cabDrawerExtras` | 285 | — | TIP-ON BLUMOTION (a set on both panels of the section) or SERVO-DRIVE (the drive on the back wall, the profile and the power supply once pe… |
| `cabHardware` | 314 | в |  |
| `cabBuild` | 356 | — |  |
| `cabPoly` | 427 | — |  |
| `cabPanelForm` | 436 | — |  |
| `cabOwnForm` | 508 | — |  |
| `cabZ` | 541 | — | The bottom of a cabinet (`z`, mm from the floor) held under the finished ceiling: a wall cabinet is never drawn above it |
| `XT.cab` | 542 | — |  |
| `mkCab` | 704 | — |  |
| `defineTools: cab` | 782 | — | Шкаф или стеллаж: точка у стены |
| `migrate.step(order 60)` | 791 | — | v39.11: furniture keeps the height it was given; the old automatic filler strip to the ceiling is dropped |

### src/blocks/furniture/casework-ui.js (1031 строк)

Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, handles; per section — width, leaves, hinge side,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cwE` | 89 | — |  |
| `openCasework` | 93 | э | Opens the constructor of case furniture element id (shell 1) |
| `cwNum` | 150 | — |  |
| `cwSel` | 152 | — |  |
| `cwCol` | 154 | — |  |
| `cwChk` | 155 | — |  |
| `cwBlumGrp` | 158 | — | The group «Открывание Blum»: TIP-ON of the doors (only with the handle «без ручек», cfg.tip), the drawer opening (cfg.dopen) and the hint o… |
| `cwGrp` | 172 | — |  |
| `cwSet` | 174 | — |  |
| `cwBind` | 180 | — |  |
| `renderCasework` | 194 | — | Re-renders the constructor panels and the view |
| `cwDraw2` | 575 | — | Redraws the view area: 3D, or the elevation of the current wall |
| `cwElevation` | 596 | — | Elevation of the current wall on a canvas (view: fronts or interior) with dimensions; fills CWD.hits |
| `cwSheetScale` | 875 | — | The scale of a sheet with the walls of G side by side: the one that fits wMax × hMax sheet mm (the width and the height of the working area) |
| `cwGeneral` | 880 | в | General view (A3): fronts of every wall with opening marks and dimensions |
| `cwGeneralInside` | 955 | в | Interior view (A3): carcass, zones and items of every wall, zone heights |

### src/blocks/furniture/casework.js (2346 строк)

Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, bookcases): the zone is picked along the finish…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CW_PR` | 63 | в |  |
| `CW_FT` | 78 | в | Front types: thickness, sheet material for the cutting list (or an order item), mass kg/m² |
| `CW_MILL` | 121 | в |  |
| `CW_GLASS` | 129 | в |  |
| `CW_HD` | 138 | в | Handles: projection from the front (mm) matters for the opening next to a wall |
| `CW_HCOL` | 148 | в |  |
| `CW_HINGE` | 154 | в |  |
| `CW_SL` | 159 | в |  |
| `CW_SLF` | 163 | в |  |
| `CW_ZK` | 169 | в |  |
| `CW_SP` | 181 | в | Interior presets of a section, zones from the bottom up (h 0 — takes the rest) |
| `cwDefaults` | 240 | в |  |
| `cwFT` | 284 | — |  |
| `cwRuns` | 287 | — |  |
| `cwXF` | 297 | в |  |
| `cwGeom` | 307 | э | Full geometry of the product: runs with carcass extents, sections with interior zones, fronts (shell 1) |
| `cwSpacers` | 404 | — | Spacers next to inner drawers / pull-outs: behind hinged doors for the hinge arms (none with 155° zero-protrusion hinges), behind sliding d… |
| `cwItems` | 427 | — | Rods, lifts, pull-outs and inner drawers of a section (3D, hardware, parts) |
| `cwZones` | 474 | — | Interior zones of a section from the bottom up, separated by fixed shelves |
| `cwLeaves` | 502 | в |  |
| `cwHingedFronts` | 506 | — |  |
| `cwCoupe` | 565 | — | Sliding doors of a run: equal doors overlapping by the profile width, alternating tracks |
| `cwCoupeJoints` | 598 | — | Joint zones of the sliding doors in run-local x (doors overlap there; a drawer behind it hits the profile) |
| `cwRound` | 605 | — |  |
| `cwUnits` | 610 | в | Units for the drawings: { name, c: {w,h,d}, parts, no, sec } — boxes local to the section cell: x from the cell start, y from the carcass b… |
| `cwHingeName` | 904 | — |  |
| `cwOverlay` | 913 | — | Overhang of a door edge at its hinge side over the inner face of the panel, mm (negative: the door stands inside the opening) |
| `cwHingePick` | 918 | — | Hinge and plate model of a hinged door (by the overlay), or null |
| `cwHingeBlocks` | 926 | — | Heights beside the hinge plates of a door that are taken (hwHingeBlocks): the parts of the section behind the door (shelves, bottom, top, d… |
| `cwHinges` | 945 | — | Hinges per door: by height (Blum chart) and by mass (≈ 6 kg per hinge pair, then +1 per 4 kg) |
| `cwFrontKg` | 948 | — |  |
| `cwHardware` | 951 | в |  |
| `cwMass` | 1097 | в | Mass of the product, kg (carcass, fronts, doors), from areas × kg/m² |
| `cwChecks` | 1119 | в |  |
| `cwLiftGap` | 1288 | — | Ceiling gap that lets a carcass assembled lying on the floor be raised: the side diagonal must pass under the ceiling (+10 mm) |
| `cwApply` | 1296 | в | Applies a product template: settings and sections with interiors for every run |
| `cwShade` | 1386 | — |  |
| `cwFrontMesh` | 1392 | — | A front panel at y0 (outer face at y0 + th) with the style of its type |
| `cwHandleMesh` | 1510 | — |  |
| `cwMeshes` | 1638 | в | Meshes of the whole product in world coordinates |
| `cwFoot` | 1911 | — |  |
| `cwDraw` | 1918 | — |  |
| `cwPanelForm` | 2009 | — |  |
| `XT.casework` | 2066 | — |  |
| `cwRaySeg` | 2195 | — |  |
| `cwRay` | 2204 | — |  |
| `cwNiche` | 2217 | э | A niche around point p: the nearest wall face behind, the side walls left and right (shell 1) |
| `cwWallAt` | 2245 | — |  |
| `cwCreate` | 2249 | э | Creates the product along the runs, detects walls at the run ends, fills it with a template (samples 3, building 1, shell 1) |
| `mkCasework` | 2260 | — |  |
| `defineTools: casework` | 2340 | — | Корпусная мебель по стенам (генератор) |

### src/blocks/furniture/checks-furniture.js (26 строк)

Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('tv')` | 11 | — | порядок 89 |
| `checkRule('kitchen')` | 19 | — | порядок 90 |

### src/blocks/furniture/drilling.js (374 строк)

Drilling (присадка) of case furniture from the geometry of its parts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DR_JOIN` | 19 | в | Connection systems of the carcass |
| `DR_K` | 24 | э | Kinds of holes: label and colour on the drawings (io 1) |
| `R1` | 37 | — |  |
| `pGeo` | 40 | — | Box of a part as lo / hi arrays, thickness axis, length and width axes |
| `toPart` | 55 | — | Place of a 3D point on a part: x along L, y along W (from the box corner) |
| `drSpots` | 59 | — | Spots of connectors along a joint of length L: 50 mm from the ends, ≤ 250 mm apart |
| `isFront` | 67 | — |  |
| `isInnerFront` | 69 | — |  |
| `isLooseShelf` | 70 | — |  |
| `isCarcass` | 72 | — | Parts that take connectors in the carcass |
| `drillUnit` | 84 | в | Drilling of one unit |
| `drSig` | 324 | в | Signature of the drilling of a part (identical parts share a position only with identical holes) |
| `drHardware` | 331 | э | Hardware rows from the drilling counts: [name, qty, unit] |
| `drCSV` | 350 | в | The drilling of all parts as CSV (one line per hole) for the machine operator |

### src/blocks/furniture/furniture-drawings.js (1531 строк)

Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly scheme, specification

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FD_SHEET` | 24 | э | корпусная мебель и кухня: комплект чертежей (A3) — общий вид с размерами, деталировка с кромкой и присадкой, карты раскроя ЛДСП / ХДФ / МДФ… (io 1) |
| `FD_KERF` | 29 | э | (io 1) |
| `FD_TRIM` | 30 | э | (io 1) |
| `edgeInfo` | 31 | э | (io 1) |
| `cabFurnUnit` | 43 | — |  |
| `kitUnitCfg` | 47 | — |  |
| `kitFurnUnits` | 93 | в | Units of the drawing model of a kitchen (or of the pseudo kitchen of an island): modules with fronts and drawer boxes, and the decorative e… |
| `furnModel` | 219 | э | (views 2, io 1, shell 1) |
| `furnPackSheets` | 319 | — |  |
| `svgT` | 397 | э | (building 1) |
| `svgL` | 400 | э | (building 1) |
| `svgR` | 403 | э | (building 1) |
| `arrowHead` | 406 | — |  |
| `dimS` | 412 | э | dimension between (x1,y1)-(x2,y2) offset perpendicular by off (sheet mm), value in real mm (building 1) |
| `balloon` | 436 | — |  |
| `balloonCol` | 443 | — |  |
| `fdFrame` | 462 | э | frame and title block (simplified ГОСТ 2.104, form 1) (building 1) |
| `fdScale` | 513 | э | (building 1) |
| `niceK` | 518 | э | (building 1) |
| `fdGeneralCab` | 525 | — |  |
| `fdGeneralKit` | 630 | — |  |
| `fdPartCell` | 704 | — |  |
| `fdDetails` | 748 | — |  |
| `drHolesSvg` | 770 | — | SVG of the holes of a part: X(x), Y(y) map part mm to sheet mm, k — scale; numbers — label each hole (the labels are spread so that none li… |
| `drLegend` | 831 | — |  |
| `fdDrill` | 848 | — | Sheet: drilling map of one part — the part to scale with all holes numbered, ordinate sizes and the hole table |
| `fdCut` | 939 | — |  |
| `fdHwCalc` | 1025 | — |  |
| `fdSpec` | 1138 | — |  |
| `furnSheets` | 1233 | э | (views 2, io 1) |
| `planSheets` | 1272 | — | The sheets of an item that is only a top on supports (no cabinets): the plan sheet, framed like the others |
| `openFurnDraw` | 1284 | э | (shell 1) |
| `uiHooks.openFurnDraw` | 1335 | — | the door panel (building) opens the drawings through the hook, not through an import of furniture |
| `fdCur` | 1336 | — |  |
| `renderFurnDraw` | 1346 | — |  |
| `fdBlobSave` | 1405 | э | (io 2, views 1) |
| `fdHTML` | 1448 | — |  |
| `fdSave` | 1453 | — |  |
| `fdCadMenu` | 1470 | — | Small menu of the CAD exports of the furniture item |
| `fdPrint` | 1509 | — |  |

### src/blocks/furniture/hw-models.js (642 строк)

Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their mounting plates, the TANDEMBOX antaro…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hwHingeUse` | 25 | э | Limits the choice of hwHingePick to the hinges with the given articles (any fixing, any series), nearest cup position wins; an empty list o… (shell 1) |
| `hwHingePick` | 33 | в | The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null |
| `hwPlateOf` | 51 | — | Mounting plate of a hinge by data: the record of the plate whose article is `meta.plate` of the hinge (tools/gen-blum.js: 173H7100 for the… |
| `hwHingeAvoid` | 58 | э | Switch of the avoidance of shelves by the hinges (hwHingePlace): false brings back the usual places — for the developer and the «before» pi… (shell 1) |
| `hwPlateBox` | 68 | — | Size of the mounting plate that sits on the side panel under a hinge: [along Y, along Z], mm (the default plate record, else 173H7100) |
| `hwHingePlace` | 85 | в | The places of the hinges along a door of height L for n hinges: the rule of drilling.js (70 / 100 mm from the ends, evenly between), then a… |
| `hwHingeZs` | 116 | в | Heights of the hinges along a door of height L for n hinges (hwHingePlace): 70 / 100 mm from the ends, moved off the shelves by `blocks` |
| `hwHingeBlocks` | 133 | в | The parts that can stand on the place of a hinge plate, as heights from the bottom of the door for hwHingePlace: the horizontal panels (she… |
| `kinPin` | 160 | — | Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card |
| `kinSetup` | 165 | — | Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record |
| `hwKinT` | 180 | — | Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if… |
| `hwHingePose` | 204 | — | Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass): the… |
| `hwDoorMotion` | 230 | в | The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass (the same argu… |
| `hwCupPockets` | 248 | в | The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD o… |
| `hwPutHinges` | 266 | в | Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the links, which t… |
| `hwDrawerPick` | 299 | — | The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null |
| `hwPutDrawer` | 311 | в | Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc, the outer w… |
| `hwReady` | 326 | в | Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives) |
| `hwDrawerModel` | 334 | в | The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then) |
| `hwRodPut` | 345 | в | The clothes rod from the model (tools/gen-closet.js, ClosetMaid): the tube is the extruded section of the profile model, a flange on each s… |
| `hwLegPut` | 375 | — | The adjustable kitchen leg from the model (models/src/furniture/leg, the record «leg»): the sole stands on the clean floor z0, the plate is… |
| `hwLegsPut` | 402 | в | The legs of a rectangular carcass: the corners (inset from the edges) and, when `mid` is set, two more in the middle of the long sides |
| `HW_DMP` | 420 | в | Door damper (cfg.dmp): '' — none of its own (as before), the others are BLUMOTION for doors by the catalogue (pages 176–189) |
| `HW_DOPEN` | 427 | в | Drawer opening (cfg.dopen): '' — by the handle as before (BLUMOTION, with «push» — TIP-ON BLUMOTION) |
| `HW_TIP` | 435 | в | TIP-ON of the door (cfg.tip, only with the handle «без ручек»): '' — the pusher is a row of the specification only (as before), 'adapter' —… |
| `hwDrawerOpen` | 442 | в | The drawer opening in force for a config: 'plain' \| 'bm' \| 'tipbm' \| 'servo' (cfg.dopen, else by the handle like before) |
| `hwDrawerExtra` | 447 | в | The drawer opening that brings parts of its own (3D and rows): 'tipbm' or 'servo' only when chosen in cfg.dopen, else '' (an old project do… |
| `hwTipOnOn` | 452 | в | Whether the TIP-ON pusher of the doors is drawn with its adapter (cfg.tip) — only with the handle «без ручек» |
| `hwRec` | 456 | — | Record of the library by type and article (any series), or null |
| `hwDmpRec` | 460 | — | The record of the door damper for cfg.dmp ('a973' / 'a971' / 'a970'), or null |
| `hwPutDamper` | 473 | в | Puts the BLUMOTION of a door: 'a973' — on the arm of every hinge (the model is exported in the frame of the CLIP hinge, so it sits on the a… |
| `hwTipOnRecs` | 505 | — | Records of the TIP-ON of a door: unit 956A1004 and the inline adapter 956A1201, or null while the library has none |
| `hwPutTipOn` | 515 | в | Puts a TIP-ON pusher of a door on the side panel opposite to the hinges: the inline adapter 956A1201 on the panel, the pusher 956A1004 in i… |
| `hwTipBmPick` | 532 | в | Record of the TIP-ON BLUMOTION set by the nominal length of the drawer (catalogue p |
| `hwPutTipBm` | 540 | в | Puts the TIP-ON BLUMOTION set of one drawer on the side panel `side` ('L' / 'R'), its rear end at y yR (the back wall; y grows to the front… |
| `hwPutZ10` | 551 | — | Puts a part of the Z10 family (SERVO-DRIVE) by its article; `xf(X, Y, Z)` places a point of the model |
| `hwPutServoDrive` | 563 | в | One SERVO-DRIVE drive of a drawer on the back wall (the frame of the Z10 models: the wall at Y = 14, the interior −Y, X across, Z up): the… |
| `hwPutServoBase` | 572 | в | The common parts of SERVO-DRIVE of a section: the carrier profile Z10T1170A on the back wall (from z0, cut to hp) and the power supply Z10N… |
| `hwDoorDamperRows` | 583 | в | Specification rows [name, qty] of the door damper (cfg.dmp): 'a973' — one per hinge (`hinges`), 'a971' / 'a970' — one per door |
| `hwTipOnAdapterRow` | 590 | в | The adapter row of the TIP-ON pusher: the long unit 956A — inline adapter 956A1201, the short one 956. — 956.1201 (catalogue p |
| `hwDrawerLabel` | 596 | в | The text of the drawer opening in a specification row: as before by the handle, else by cfg.dopen |
| `hwDrawerOpenRows` | 608 | в | Extra specification rows [name, qty] of the drawer opening: TIP-ON BLUMOTION — a set T60L… per drawer by NL (catalogue p |
| `hwServoWatts` | 639 | в | Power of the SERVO-DRIVE power supply of a product, W: from the record of the model (meta.elec.w, Z10NE04UG), 72 W when the library is not… |

### src/blocks/furniture/kitchen-3d.js (92 строк)

3D view of the kitchen constructor (the shared mini 3D viewer with kitchen picking and selection)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `K3` | 13 | в | конструктор кухни в 3D: лёгкое WebGL-окно (вращение, масштаб, выбор модуля щелчком), развёртка 2D остаётся вторым режимом |
| `k3SelBox` | 30 | — |  |
| `k3Pick` | 54 | — |  |
| `k3Draw` | 86 | в |  |
| `drawKitchen3D` | 90 | в | Draws the kitchen in the 3D canvas; returns false when WebGL is unavailable |

### src/blocks/furniture/kitchen-fronts.js (253 строк)

Shaped kitchen fronts and handles: front styles (flat with rounded edges, shaker, slim shaker, ribbed), handles (bar on posts, edge profile, knob), the Gola ch…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KFS` | 11 | в |  |
| `KHC` | 17 | в |  |
| `kitSub` | 26 | в | A sub-builder in module coordinates; flush() merges it into the kitchen mesh |
| `shadeHex` | 43 | — |  |
| `kitFrontPanel` | 49 | в | One front panel between x0..x1, z0..z1, its back at y, thickness ft, in a style |
| `kitHandleShape` | 86 | в | Handle on a front (y — its face) |
| `kitGola` | 154 | в | Gola channel (C-section) along a base module at the top of its fronts |
| `kitApplianceShape` | 163 | в | Built-in appliance front: oven / steam with a glazed door and knobs, microwave, coffee machine, warming drawer |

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

### src/blocks/furniture/kitchen.js (2325 строк)

Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KM` | 32 | в | кухня: зона по стенам (прямая, Г, П), модули в отдельном конструкторе — нижние, навесные, пеналы, техника; столешница, цоколь, фартук; фурн… |
| `kdep` | 113 | — | Depth of the worktop of a run (an island's back side has its own) |
| `kmFS` | 115 | в | Freestanding units: own height, no carcass, the worktop stops at them |
| `kitDefaults` | 123 | э | (samples 3, shell 1) |
| `kitWallPast` | 146 | — | Is there a wall right past an end of a run (then no end panel is needed there)? |
| `kitRuns` | 153 | — |  |
| `kitLayout` | 174 | э | (io 1, shell 1) |
| `kitAutofill` | 205 | э | Fills the modules of a kitchen by its runs: tall cabinet and base cabinets, the hob, the upper row; long walls are filled to the end (samples 3, shell 1) |
| `kitXF` | 318 | в |  |
| `kitHoodT` | 325 | — | Hood type of a hood module (its own or the kitchen's) |
| `kitHobT` | 327 | — | Hob type of a module with a hob |
| `kitFrontsOf` | 330 | э | (io 1) |
| `kitSinkOwn` | 429 | — | The library record of the steel single-bowl sink (Omoikiri) when the sink sk is such a sink, otherwise null |
| `kitXFlip` | 433 | — | Winding flip of a run frame: true when its frame (x along the run, y from the wall) is mirrored |
| `kitSink` | 435 | — | Sink of a module: type, mounting, material (the kitchen's material by default) |
| `kitSinkGeom` | 452 | — | Geometry of a sink in the module frame (x along the run from the module's left edge, y from the wall): bowls (rectangles or a circle), the… |
| `kitTopHoles` | 505 | в | Cut-outs of the worktop in the run frame (x from the run start): sinks, and the opening of a vent hob |
| `kitBuild` | 510 | в |  |
| `kitApronCorner` | 707 | — | The corner joint of the apron at the start ('a') or the end ('b') of a worktop piece: the mitre factor cot(φ/2) of the corner angle φ, or n… |
| `kitTopSegs` | 723 | — | Pieces of the worktop of a run (they stop at tall units and freestanding appliances) with their cut-outs |
| `kitEndPanels` | 747 | — | Decorative end panels (боковины) at the free ends of a run: the low row and the wall row |
| `kitEndParts` | 773 | в | End panels as parts of the drawings (one unit) |
| `kitFreeUnit` | 819 | — | Freestanding appliances: fridges (single, side-by-side, French door), a cooker, a washing machine |
| `kitSinkMesh` | 933 | — | The sink: bowls, a drainer wing, the rim at the mounting height, the mixer |
| `kitModelsReady` | 1051 | в | Which of the manufacturer models of a kitchen (sink, mixer, hob with the hood) are loaded: part of the 3D cache key |
| `kitHobMesh` | 1058 | — | Hobs: induction, flex, gas with grates, domino, induction with a built-in hood |
| `kitHoodOpen` | 1126 | — | Open hoods: dome (chimney), inclined, built into the ceiling |
| `r_n` | 1165 | — |  |
| `kitHoodNorm` | 1175 | — | Height of the hood over the worktop by the norm: gas 750, electric 650 mm |
| `kitHoodZ` | 1177 | — | Bottom of the hood (its cabinet) above the floor |
| `kitHobGas` | 1187 | — |  |
| `kitHoodCab` | 1189 | — | Bottom of the cabinet of a hood module (raised over the hob so that the hood is high enough) |
| `kitHoodBottom` | 1194 | — | Height of the hood's underside above the floor (for the check over the hob); null — none / in the ceiling |
| `kitDraw` | 1201 | в |  |
| `kitHardware` | 1313 | в |  |
| `kitWorktopLen` | 1371 | — |  |
| `kitFinTop` | 1378 | — | The underside of the finished ceiling over the runs of a kitchen (the lowest one), mm; Infinity for a kitchen without runs |
| `kitChecks` | 1381 | э | (shell 1) |
| `kitchenPanelForm` | 1530 | — |  |
| `XT.kitchen` | 1570 | — |  |
| `kitNormal` | 1748 | в |  |
| `mkKitchen` | 1757 | — |  |
| `kitModU` | 1790 | — | The frame of a module for its parts: width, carcass depth, bottom and top heights |
| `kitModToParts` | 1806 | — | A standard module as separate parts (carcass, fronts, appliance envelopes) — to edit them one by one |
| `KD` | 1874 | э | (shell 1) |
| `openKitchen` | 1876 | э | Kitchen constructor dialog: 3D view or 2D elevation of the selected wall, module catalogue and settings (shell 1) |
| `kdE` | 1927 | в |  |
| `kitHooks` | 1933 | в | Hooks filled by other modules (the island registers its constructor proxy) |
| `renderKitchen` | 1934 | э | (shell 1) |
| `drawKitchenElevation` | 2161 | — | 2D elevation of the current wall with clickable modules |
| `kdDraw` | 2303 | — | Redraws the view area of the kitchen dialog in the current mode (3D, or the 2D elevation as fallback) |
| `defineTools: kitchen` | 2319 | — | Кухня (конструктор модулей) |

### src/blocks/furniture/mini3d.js (340 строк)

Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking, translucent walls behind the runs, a floor grid and a selec…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mini3D` | 18 | в |  |

### src/blocks/furniture/parts-editor.js (385 строк)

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
| `partsFromCut` | 215 | в | Generated parts of a carcass (with boxes) as own parts to edit |
| `partCol` | 258 | в | Colour of a part in 3D and on the elevation |
| `partsMesh` | 273 | в | Draws the parts with B(x0,y0,z0,x1,y1,z1,col,op) of the module |
| `partsEditor` | 292 | в | The editor: a list of parts with their sizes, buttons to add parts of each kind |

### src/blocks/furniture/room-fill.js (281 строк)

Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок, отделка сторон стен, обращённых в помещение, и плинтус…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rfCfg` | 22 | — |  |
| `nextId` | 27 | — |  |
| `fillRoom` | 29 | — | Fills the room at p; returns what was made |
| `mkRoomFill` | 222 | — |  |
| `defineTools: roomfill` | 275 | — | Отделка помещения: пол, потолок, стены и плинтус одним щелчком |

### src/blocks/furniture/sheet-furniture.js (379 строк)

Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood, HDF, doors with their hinges, drawer fronts, d…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sfR` | 35 | — |  |
| `sfP` | 36 | — |  |
| `sheetPreset` | 50 | э | Parts of a preset for an item w × h × d (carcass depth d; fronts in front of it) (shell 1) |
| `sheetParts` | 123 | в | cabParts of an own item: parts for the drawings / spec / 3D, fronts for the hardware and the plan |
| `sheetHardware` | 150 | в | Hardware of an own item: [name, qty, unit] |
| `openSheetEditor` | 205 | э | Opens the parts editor of an own item: parts, presets, hinges, own hardware (shell 1) |
| `renderSheet` | 224 | — |  |
| `hiddenDoorFor` | 310 | э | A hidden door made of furniture: the opening is lined with furniture jambs (MDF / LDSP boards — the hinges go into them), the leaf is a fur… (building 1, shell 1) |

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
