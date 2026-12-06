# Указатель блока furniture — Мебель и кухни

Паспорт блока: `src/blocks/furniture/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/furniture/cabinets.js (713 строк)

Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CBK` | 27 | в | корпусная мебель: корпус из ЛДСП (боковины, крыша/дно, перегородки, полки, задняя стенка, цоколь), фасады, ящики; деталировка с размерами и… |
| `BLUM_DR` | 38 | в |  |
| `cbDefaults` | 43 | э | (samples 3, shell 1) |
| `BLUM_NL` | 77 | в |  |
| `hingeCount` | 82 | в | Hinges by the door height (Blum chart): up to 900 — 2, 1600 — 3, 2000 — 4, 2400 — 5. |
| `hingesFor` | 86 | в | Hinges of a door h × w: by height and by mass (≈ 6 kg on a pair, then +1 per 4 kg) — the larger |
| `cabParts` | 91 | в | parts: every part also carries its box in local coordinates for 3D (so the model is exactly the деталировка) |
| `cabHingePick` | 228 | — | Hinge model of a door of a corpus (cab): the overlay over the panel on the hinge side (outer wall t, a divider t / 2), or null |
| `cabHingeX` | 233 | — | x of the inner face of the panel on the hinge side of a door: the outer wall (t) or the divider between the sections (centre at the gap, th… |
| `cabHardware` | 238 | в |  |
| `cabBuild` | 269 | — |  |
| `cabPoly` | 358 | — |  |
| `cabPanelForm` | 367 | — |  |
| `cabOwnForm` | 436 | — |  |
| `XT.cab` | 468 | — |  |
| `mkCab` | 618 | — |  |
| `defineTools: cab` | 696 | — | Шкаф или стеллаж: точка у стены |
| `migrate.step(order 60)` | 705 | — | v39.11: furniture keeps the height it was given; the old automatic filler strip to the ceiling is dropped |

### src/blocks/furniture/casework-ui.js (1008 строк)

Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts, handles; per section — width, leaves, hinge side,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cwE` | 88 | — |  |
| `openCasework` | 92 | э | Opens the constructor of case furniture element id (shell 1) |
| `cwNum` | 149 | — |  |
| `cwSel` | 151 | — |  |
| `cwCol` | 153 | — |  |
| `cwChk` | 154 | — |  |
| `cwGrp` | 156 | — |  |
| `cwSet` | 158 | — |  |
| `cwBind` | 164 | — |  |
| `renderCasework` | 178 | — | Re-renders the constructor panels and the view |
| `cwDraw2` | 552 | — | Redraws the view area: 3D, or the elevation of the current wall |
| `cwElevation` | 573 | — | Elevation of the current wall on a canvas (view: fronts or interior) with dimensions; fills CWD.hits |
| `cwSheetScale` | 852 | — | The scale of a sheet with the walls of G side by side: the one that fits wMax × hMax sheet mm (the width and the height of the working area) |
| `cwGeneral` | 857 | в | General view (A3): fronts of every wall with opening marks and dimensions |
| `cwGeneralInside` | 932 | в | Interior view (A3): carcass, zones and items of every wall, zone heights |

### src/blocks/furniture/casework.js (2271 строк)

Case furniture generator along walls (wardrobes, sliding wardrobes, built-in niches, hallways, walk-in systems, bookcases): the zone is picked along the finish…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CW_PR` | 47 | в |  |
| `CW_FT` | 62 | в | Front types: thickness, sheet material for the cutting list (or an order item), mass kg/m² |
| `CW_MILL` | 105 | в |  |
| `CW_GLASS` | 113 | в |  |
| `CW_HD` | 122 | в | Handles: projection from the front (mm) matters for the opening next to a wall |
| `CW_HCOL` | 132 | в |  |
| `CW_HINGE` | 138 | в |  |
| `CW_SL` | 143 | в |  |
| `CW_SLF` | 147 | в |  |
| `CW_ZK` | 153 | в |  |
| `CW_SP` | 165 | в | Interior presets of a section, zones from the bottom up (h 0 — takes the rest) |
| `cwDefaults` | 224 | в |  |
| `cwFT` | 268 | — |  |
| `cwRuns` | 271 | — |  |
| `cwXF` | 281 | в |  |
| `cwGeom` | 291 | э | Full geometry of the product: runs with carcass extents, sections with interior zones, fronts (shell 1) |
| `cwSpacers` | 388 | — | Spacers next to inner drawers / pull-outs: behind hinged doors for the hinge arms (none with 155° zero-protrusion hinges), behind sliding d… |
| `cwItems` | 411 | — | Rods, lifts, pull-outs and inner drawers of a section (3D, hardware, parts) |
| `cwZones` | 458 | — | Interior zones of a section from the bottom up, separated by fixed shelves |
| `cwLeaves` | 486 | в |  |
| `cwHingedFronts` | 490 | — |  |
| `cwCoupe` | 549 | — | Sliding doors of a run: equal doors overlapping by the profile width, alternating tracks |
| `cwCoupeJoints` | 582 | — | Joint zones of the sliding doors in run-local x (doors overlap there; a drawer behind it hits the profile) |
| `cwRound` | 589 | — |  |
| `cwUnits` | 594 | в | Units for the drawings: { name, c: {w,h,d}, parts, no, sec } — boxes local to the section cell: x from the cell start, y from the carcass b… |
| `cwHingeName` | 888 | — |  |
| `cwOverlay` | 897 | — | Overhang of a door edge at its hinge side over the inner face of the panel, mm (negative: the door stands inside the opening) |
| `cwHingePick` | 902 | — | Hinge and plate model of a hinged door (by the overlay), or null |
| `cwHingeBlocks` | 909 | — | Heights beside the hinge plates of a door that are taken (hwHingeBlocks): the parts of the section behind the door (shelves, bottom, top, d… |
| `cwHinges` | 927 | — | Hinges per door: by height (Blum chart) and by mass (≈ 6 kg per hinge pair, then +1 per 4 kg) |
| `cwFrontKg` | 930 | — |  |
| `cwHardware` | 933 | в |  |
| `cwMass` | 1074 | в | Mass of the product, kg (carcass, fronts, doors), from areas × kg/m² |
| `cwChecks` | 1096 | в |  |
| `cwLiftGap` | 1265 | — | Ceiling gap that lets a carcass assembled lying on the floor be raised: the side diagonal must pass under the ceiling (+10 mm) |
| `cwApply` | 1273 | в | Applies a product template: settings and sections with interiors for every run |
| `cwShade` | 1363 | — |  |
| `cwFrontMesh` | 1369 | — | A front panel at y0 (outer face at y0 + th) with the style of its type |
| `cwHandleMesh` | 1487 | — |  |
| `cwMeshes` | 1615 | в | Meshes of the whole product in world coordinates |
| `cwFoot` | 1845 | — |  |
| `cwDraw` | 1852 | — |  |
| `cwPanelForm` | 1943 | — |  |
| `XT.casework` | 2000 | — |  |
| `cwRaySeg` | 2120 | — |  |
| `cwRay` | 2129 | — |  |
| `cwNiche` | 2142 | э | A niche around point p: the nearest wall face behind, the side walls left and right (shell 1) |
| `cwWallAt` | 2170 | — |  |
| `cwCreate` | 2174 | э | Creates the product along the runs, detects walls at the run ends, fills it with a template (samples 3, building 1, shell 1) |
| `mkCasework` | 2185 | — |  |
| `defineTools: casework` | 2265 | — | Корпусная мебель по стенам (генератор) |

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

### src/blocks/furniture/hw-models.js (355 строк)

Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their mounting plates, the TANDEMBOX antaro…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hwHingeUse` | 24 | э | Limits the choice of hwHingePick to the hinges with the given articles (any fixing, any series), nearest cup position wins; an empty list o… (shell 1) |
| `hwHingePick` | 32 | в | The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null |
| `hwPlateOf` | 50 | — | Mounting plate of a hinge by data: the record of the plate whose article is `meta.plate` of the hinge (tools/gen-blum.js: 173H7100 for the… |
| `hwHingeAvoid` | 57 | э | Switch of the avoidance of shelves by the hinges (hwHingePlace): false brings back the usual places — for the developer and the «before» pi… (shell 1) |
| `hwPlateBox` | 67 | — | Size of the mounting plate that sits on the side panel under a hinge: [along Y, along Z], mm (the default plate record, else 173H7100) |
| `hwHingePlace` | 84 | в | The places of the hinges along a door of height L for n hinges: the rule of drilling.js (70 / 100 mm from the ends, evenly between), then a… |
| `hwHingeZs` | 115 | в | Heights of the hinges along a door of height L for n hinges (hwHingePlace): 70 / 100 mm from the ends, moved off the shelves by `blocks` |
| `hwHingeBlocks` | 132 | в | The parts that can stand on the place of a hinge plate, as heights from the bottom of the door for hwHingePlace: the horizontal panels (she… |
| `kinPin` | 159 | — | Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card |
| `kinSetup` | 164 | — | Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record |
| `hwKinT` | 179 | — | Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if… |
| `hwHingePose` | 203 | — | Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass): the… |
| `hwDoorMotion` | 229 | в | The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass (the same argu… |
| `hwCupPockets` | 247 | в | The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD o… |
| `hwPutHinges` | 265 | в | Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the links, which t… |
| `hwDrawerPick` | 298 | — | The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null |
| `hwPutDrawer` | 310 | в | Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc, the outer w… |
| `hwReady` | 325 | в | Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives) |
| `hwDrawerModel` | 332 | в | The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then) |
| `hwRodPut` | 343 | в | The clothes rod from the model (tools/gen-closet.js, ClosetMaid): the tube is the extruded section of the profile model, a flange on each s… |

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

### src/blocks/furniture/kitchen-island.js (1804 строк)

Kitchen islands and bar counters (type 'kisland'): islands — rectangular, with a seating overhang, two-level (work + raised bar), island-table, T-shaped, L-sha…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `knee` | 317 | — | seating height → recommended knee overhang (mm) and seat height |
| `icfg` | 323 | — |  |
| `kitOf` | 352 | — |  |
| `defMods` | 353 | — |  |
| `islandMods` | 400 | — |  |
| `W2` | 405 | — | local frame: x along the length, y across; the working side (cabinet fronts) faces −y |
| `wv` | 406 | — |  |
| `arcPoly` | 411 | — |  |
| `freeMods` | 420 | — | Modules of a free island by side: 0 — the working side, 1 — the back side |
| `endExt` | 430 | — | Width an end piece adds to the island |
| `freeIsland` | 435 | — | A free island: cabinets on the working side and (optionally) on the back side, any ends, any overhangs — assembled from kitchen modules (th… |
| `seatsAlong` | 532 | — | Stools along the seating edges |
| `islandKit` | 550 | — | The free island as a kitchen for the kitchen constructor (the same modules and parameters, edited in place) |
| `islandModel` | 577 | — | Geometry of the island in local coords: tops (polygons at heights), cabinet runs, panels, supports, seats |
| `seatOverhangs` | 856 | — | Overhang of a seating edge: distance from the edge to the nearest supporting body |
| `islandFoot` | 871 | — | Footprint of the island in world coords (tops, cabinet bodies) |
| `rayHit` | 875 | — |  |
| `islandChecks` | 884 | — |  |
| `islandKitAll` | 1020 | — | The cabinets of the island as one kitchen with a run per side (for the drawings): the free island itself, otherwise the virtual kitchens me… |
| `virtKits` | 1033 | — |  |
| `islandDraw` | 1079 | — |  |
| `railX` | 1142 | — |  |
| `railY` | 1143 | — |  |
| `islandBuild` | 1151 | — |  |
| `XT.kisland` | 1330 | — |  |
| `nearestDir` | 1682 | — |  |
| `mkIsland` | 1704 | — |  |
| `defineTools: island` | 1792 | — | Кухонный остров |
| `defineTools: barcounter` | 1798 | — | Барная стойка |

### src/blocks/furniture/kitchen.js (2302 строк)

Kitchen: runs along walls, modules (Blum/Häfele), fronts, hardware, checks, the constructor dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KM` | 30 | в | кухня: зона по стенам (прямая, Г, П), модули в отдельном конструкторе — нижние, навесные, пеналы, техника; столешница, цоколь, фартук; фурн… |
| `kdep` | 111 | — | Depth of the worktop of a run (an island's back side has its own) |
| `kmFS` | 113 | в | Freestanding units: own height, no carcass, the worktop stops at them |
| `kitDefaults` | 121 | э | (samples 3, shell 1) |
| `kitWallPast` | 144 | — | Is there a wall right past an end of a run (then no end panel is needed there)? |
| `kitRuns` | 151 | — |  |
| `kitLayout` | 172 | э | (io 1, shell 1) |
| `kitAutofill` | 203 | э | Fills the modules of a kitchen by its runs: tall cabinet and base cabinets, the hob, the upper row; long walls are filled to the end (samples 3, shell 1) |
| `kitXF` | 316 | в |  |
| `kitHoodT` | 323 | — | Hood type of a hood module (its own or the kitchen's) |
| `kitHobT` | 325 | — | Hob type of a module with a hob |
| `kitFrontsOf` | 328 | э | (io 1) |
| `kitSinkOwn` | 427 | — | The library record of the steel single-bowl sink (Omoikiri) when the sink sk is such a sink, otherwise null |
| `kitXFlip` | 431 | — | Winding flip of a run frame: true when its frame (x along the run, y from the wall) is mirrored |
| `kitSink` | 433 | — | Sink of a module: type, mounting, material (the kitchen's material by default) |
| `kitSinkGeom` | 450 | — | Geometry of a sink in the module frame (x along the run from the module's left edge, y from the wall): bowls (rectangles or a circle), the… |
| `kitTopHoles` | 503 | в | Cut-outs of the worktop in the run frame (x from the run start): sinks, and the opening of a vent hob |
| `kitBuild` | 508 | в |  |
| `kitApronCorner` | 703 | — | The corner joint of the apron at the start ('a') or the end ('b') of a worktop piece: the mitre factor cot(φ/2) of the corner angle φ, or n… |
| `kitTopSegs` | 719 | — | Pieces of the worktop of a run (they stop at tall units and freestanding appliances) with their cut-outs |
| `kitEndPanels` | 743 | — | Decorative end panels (боковины) at the free ends of a run: the low row and the wall row |
| `kitEndParts` | 769 | в | End panels as parts of the drawings (one unit) |
| `kitFreeUnit` | 815 | — | Freestanding appliances: fridges (single, side-by-side, French door), a cooker, a washing machine |
| `kitSinkMesh` | 929 | — | The sink: bowls, a drainer wing, the rim at the mounting height, the mixer |
| `kitModelsReady` | 1047 | в | Which of the manufacturer models of a kitchen (sink, mixer, hob with the hood) are loaded: part of the 3D cache key |
| `kitHobMesh` | 1053 | — | Hobs: induction, flex, gas with grates, domino, induction with a built-in hood |
| `kitHoodOpen` | 1121 | — | Open hoods: dome (chimney), inclined, built into the ceiling |
| `r_n` | 1160 | — |  |
| `kitHoodNorm` | 1170 | — | Height of the hood over the worktop by the norm: gas 750, electric 650 mm |
| `kitHoodZ` | 1172 | — | Bottom of the hood (its cabinet) above the floor |
| `kitHobGas` | 1182 | — |  |
| `kitHoodCab` | 1184 | — | Bottom of the cabinet of a hood module (raised over the hob so that the hood is high enough) |
| `kitHoodBottom` | 1189 | — | Height of the hood's underside above the floor (for the check over the hob); null — none / in the ceiling |
| `kitDraw` | 1196 | в |  |
| `kitHardware` | 1308 | в |  |
| `kitWorktopLen` | 1366 | — |  |
| `kitChecks` | 1372 | э | (shell 1) |
| `kitchenPanelForm` | 1515 | — |  |
| `XT.kitchen` | 1555 | — |  |
| `kitNormal` | 1725 | в |  |
| `mkKitchen` | 1734 | — |  |
| `kitModU` | 1767 | — | The frame of a module for its parts: width, carcass depth, bottom and top heights |
| `kitModToParts` | 1783 | — | A standard module as separate parts (carcass, fronts, appliance envelopes) — to edit them one by one |
| `KD` | 1851 | э | (shell 1) |
| `openKitchen` | 1853 | э | Kitchen constructor dialog: 3D view or 2D elevation of the selected wall, module catalogue and settings (shell 1) |
| `kdE` | 1904 | в |  |
| `kitHooks` | 1910 | в | Hooks filled by other modules (the island registers its constructor proxy) |
| `renderKitchen` | 1911 | э | (shell 1) |
| `drawKitchenElevation` | 2138 | — | 2D elevation of the current wall with clickable modules |
| `kdDraw` | 2280 | — | Redraws the view area of the kitchen dialog in the current mode (3D, or the 2D elevation as fallback) |
| `defineTools: kitchen` | 2296 | — | Кухня (конструктор модулей) |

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

### src/blocks/furniture/tv.js (403 строк)

TV sets with stands and wall brackets

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `tvDims` | 31 | — |  |
| `tvFixId` | 51 | — | The model of the flat fixed bracket by the screen: up to 32″ the small one (421×231), up to 55″ Peerless-AV SF640 (32–50″, VESA to 450×405)… |
| `tvOff` | 53 | — | Distance from the wall to the rear of the TV: a fixed bracket stands off as deep as its model (30,9 / 33,4 / 66,8 mm) |
| `tvPose` | 66 | — | The pose of the swivel bracket of a TV on a wall (tv-swivel.js), or null for another kind of mounting |
| `tvBuild` | 67 | — |  |
| `tvChecks` | 123 | в |  |
| `XT.tv` | 168 | — |  |
| `tvSwRows` | 320 | — | Read-only rows of the panel of a swivel bracket: the limits of the reach and of the turn at this reach, the plate of the bracket |
| `tvPoly` | 330 | — |  |
| `mkTV` | 342 | — |  |
| `defineTools: tv` | 397 | — | Телевизор и кронштейн |
