# Указатель блока hvac — Вентиляция и кондиционирование

Паспорт блока: `src/blocks/hvac/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/hvac/ac-duct-unit.js (153 строк)

Ducted indoor units built to the drawings of the manufacturers (Midea MTIU / MTI, AUX ALLD / ALMD, Haier AD…S2PS1FA): the records `hvac/acduct` of the model li…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ACD_INS` | 12 | в | Length of the flexible insert between a flange of the unit and the duct, mm (the place of the rectangular spigot since v59: 80 mm from the… |
| `ACD_LEAD` | 14 | в | Distance from the tips of the refrigerant unions to the start of a line set, mm: on it the tubes come together to the pair of the line |
| `acdPort` | 23 | в | A port of a record by its id (sup, ret, retb, liq, gas, drain, drain2, pump, fresh, pwr, ctl, hang1…4) or null |
| `acdSvc` | 25 | в | The clearances of the manufacturer of a record or null (no figures in its papers) |
| `acdHatch` | 27 | в | Centre of the service hatch in the local frame of the unit [x, y] or null |
| `acdPlan` | 32 | в | Outline of the unit on the plan in its local frame: [[x, y]…] rectangles { body, box, sup, ret (rear intake) or bot (bottom intake) }, the… |
| `acdPut` | 80 | в | Puts the unit into the mesh builder: the model of the record, before it is loaded — a box of the body |
| `acdModel` | 102 | — | The parts of a loaded model by materials: every material keeps its name in the properties |
| `acdSleeve` | 115 | в | A sleeve between two outlines of four local points (a flexible insert, a chamber): the walls from both sides; caps — closed at the ends |
| `acdRods` | 134 | в | Threaded rods M8 in the slots of the brackets with nuts and washers above and below the plate, up to the slab (zTop — local height) |

### src/blocks/hvac/ac-lines.js (763 строк)

Separate air-conditioner lines (type 'acl'): - freon line: two copper pipes (liquid / gas) in insulation, optionally with the inter-unit cable, any vertex can…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ACL_IMIN` | 57 | в | recommended / minimal slope of the condensate drain (manufacturers: ≥ 1 %, better 2–3 %) |
| `ACL_IREC` | 58 | в |  |
| `acPorts` | 62 | э | Ports of a unit: where the line set and the drain leave it, and the outdoor valves (samples 3) |
| `aclAC` | 84 | — |  |
| `capOf` | 85 | — |  |
| `drainOf` | 91 | в |  |
| `pipesOf` | 93 | — | Tubes of a freon line: of its unit, else of its own power |
| `aclD` | 94 | в |  |
| `aclZ` | 97 | в | Elevations of the vertices (axis) |
| `aclLen` | 106 | в |  |
| `aclRuns` | 113 | — | Runs of the line: horizontal length, drop (positive = goes down), slope |
| `aclMinSlope` | 123 | в |  |
| `wallsCrossed` | 127 | — |  |
| `bends` | 133 | — |  |
| `aclChecks` | 148 | — |  |
| `acSplitLines` | 245 | в | Converts the built-in route of a unit into two separate lines (freon at the route height, drain with slope) |
| `offPts` | 296 | — |  |
| `arrowAt` | 304 | — |  |
| `aclDraw` | 318 | — |  |
| `aclPair` | 397 | в | The two tubes of a freon line side by side: across the line on its level runs; on an upright piece they stay as on the level run next to it… |
| `aclBuild` | 439 | — |  |
| `XT.acl` | 477 | — |  |
| `nearAC` | 631 | — |  |
| `mkAcl` | 644 | — |  |
| `defineTools: acfreon` | 751 | — | Трасса фреона |
| `defineTools: acdrain` | 757 | — | Дренаж конденсата |

### src/blocks/hvac/air-calc.js (1290 строк)

Design calculations for ventilation and air conditioning (simplified engineering models): - air exchange per room by the norms (per person for living rooms, fi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `avNorm` | 110 | в |  |
| `avTSum` | 114 | в |  |
| `avCity` | 119 | в |  |
| `AV_KIND` | 122 | в |  |
| `avKind` | 135 | в | Kind of a room by its name (or z.airT) |
| `avLiving` | 148 | — |  |
| `avPeople` | 150 | в | People in a room: set in the room, else by its kind |
| `avArea` | 160 | — |  |
| `avSlabU` | 162 | в | Underside of the slab above the level, mm from the finished floor |
| `partZeta` | 168 | — | ζ of an inline part (a silencer, an adapter, a rectangular fitting by its kind and sizes) |
| `hvHooksAv` | 171 | в |  |
| `avMachine` | 173 | — | Machine of a network source: { q, pa, qmax, curve, setQ } — nominal point from the catalogue, the set flow |
| `avFcDrawn` | 180 | в | Drawn false ceiling under a point, mm; null when no drawn ceiling covers it (over a wall, an open space) |
| `avFc` | 190 | в | False ceiling level over a point: a drawn ceiling, else the slab underside minus the default drop, mm |
| `avCeil` | 200 | в | Height of the room air: false ceiling over its centre, else the level ceiling, mm |
| `avRooms` | 209 | в |  |
| `avCenter` | 210 | — |  |
| `avRole` | 220 | в | Air terminals: supply / exhaust / recirculation by the kind of their system |
| `avTerms` | 227 | — | Air terminals; grille adapters with slot grilles count as terminals of their system |
| `avRoomAir` | 235 | в | Required and placed air of every room + the flat balance |
| `avApplyRoomFlows` | 273 | э | Puts the norm flows on the terminals of each room (equal shares); returns the number of terminals changed (agent 1) |
| `avSun` | 298 | — | Peak solar gain through glazing, W/m², by the azimuth of the window's outward normal (0 — north, clockwise) |
| `avAz` | 304 | — |  |
| `avOutside` | 312 | — | Exterior wall pieces of a room with their openings and outward normals |
| `avLoad` | 353 | в | Cooling load of a room, W, with its parts |
| `avCapFor` | 403 | — | Nominal AC size (kW) that covers Q (W) with a 10 % margin, or null when one unit is not enough |
| `avAcRooms` | 408 | в | Rooms an air conditioner serves: its own room, plus rooms reached by its ducts |
| `avCooling` | 423 | в | Loads of all rooms and the check of the placed air conditioners |
| `pz_` | 442 | — | Height of a duct point: its own, else the height of the duct, mm |
| `avKey` | 443 | — |  |
| `avNet` | 448 | — | The network of one system: pieces of ducts between joints, the source, terminals, flows, pressure |
| `nearNode` | 967 | — | The node of the network nearest to a point (plan distance up to 60 mm, the height within 100 mm where the node has one) |
| `avDuctCalc` | 984 | в | Calculated state of a duct for the plan and the properties: { flow, v, vmax, ratio, sys } of its busiest piece (cached by document version)… |
| `avSystems` | 1008 | в | All systems that have ducts or terminals |
| `avVoid` | 1016 | — | Ceiling void available for ducts over a point, mm (slab underside − false ceiling − 50 mm clearance) |
| `avApplyNet` | 1025 | э | Writes the network flows to the ducts and (sizes=true) selects sections: a duct whose pieces carry different flows is cut at its tees first… (agent 1) |
| `avNoise` | 1090 | в | Sound level near a terminal, dB(A), by its face velocity (empirical, ±3 dB) |
| `avIssues` | 1104 | в | Issues of the climate design: [{id, lvl, msg, p}] (cached by document version) |
| `avSeparate` | 1249 | э | Resolves duct-to-duct clashes by height: of two crossing ducts the smaller one moves up or down until the gap is 50 mm, staying between the… (agent 1) |
| `migrate.step(order 50)` | 1284 | — | v59.4: the standard colours of the air systems changed; a system that had a standard colour follows |

### src/blocks/hvac/air-conditioners.js (1859 строк)

Air conditioners: split, ducted, cassette; routes, grilles, checks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ACK` | 33 | в | кондиционеры: настенный сплит, канальный (с камерой статического давления, щелевыми решётками, возвратом с фильтром, помпой), кассетный; на… |
| `ACD` | 39 | в |  |
| `acSplitRec` | 48 | — | The model of the split indoor unit (the database record) or null |
| `acCasRec` | 50 | — | The model of the one-way cassette of the unit (record by the length of the casing) or null |
| `acModelReady` | 53 | — | Whether the geometry of the model of the unit (split, one-way cassette, ducted unit by the drawing) is loaded: part of the 3D cache key |
| `ACP` | 57 | в |  |
| `acModel` | 340 | — |  |
| `acRec` | 342 | в | The record of the unit built to the drawing of the manufacturer (hvac/acduct) or null: a fan coil keeps the generated casing |
| `acExact` | 351 | в | The record when the unit is connected by its drawing (`cx`: '1'), else null |
| `acBot` | 353 | — | The intake is at the bottom of the unit (`rin`: 'bot'; only where the manufacturer lets the panels be swapped) |
| `acDrainId` | 358 | — | The spigot id of the condensate: the built-in pump, or the gravity outlet of the connection side / of the other one (`drs`: 'far') |
| `acPortW` | 360 | в | A port of a unit connected by its drawing in the world: { p, z, dir, d } (k mm further along its direction) or null |
| `acPipes` | 370 | в | Tubes of the refrigerant of a unit [liquid, gas (inches), liquid, gas (mm)]: of the model, else of the power |
| `acLead` | 372 | в | Start of the line set of a unit connected by its drawing: { p, z, dir } between the two unions, ACD_LEAD mm in front of them, or null |
| `acTail` | 383 | в | The first points of a tube (cable) of a line set that comes exactly into the unit: the tip of the union and a straight piece in front of it |
| `acPairSide` | 392 | в | Which way the pair of tubes stands across the line that starts at the unit: +1 — the gas tube on the left of the run (u — its direction on… |
| `acCap` | 413 | в |  |
| `acMachine` | 419 | в | Characteristic of a ducted unit: { q, pa, qmax, curve, setQ } — flow and external static pressure of the model (at least 20 Pa: a unit with… |
| `acDim` | 424 | э | (views 1) |
| `acYRange` | 431 | в | Range of the unit along its depth [y0, y1] in the local frame: a four-way cassette is centred on its square, the others stand on y = 0. |
| `acCams` | 447 | — | The unit was set up with chambers (their count, Ø or depth is in the project): it keeps them; a new unit has none |
| `acSup` | 449 | — | The spigot of a side: the flange of the unit as the model has it (rect) unless chambers were chosen or set up |
| `acRet` | 450 | — |  |
| `acSysOf` | 452 | — | The system of a side of the unit: its own, else the project's system of that kind (made when the project has none) |
| `acCH` | 469 | — | Depth of the chamber of a side |
| `acOpen` | 471 | — | The intake or supply port of the drawing for a side of the unit (null — the unit is not connected by its drawing) |
| `acFlange` | 476 | — | Size of the rectangular flange of a side, mm [W, H]: set in the project, else of the drawing, else the model's catalogue figure, else by th… |
| `acSpigotsL` | 486 | в |  |
| `acSpigots` | 543 | э | (shell 1) |
| `acLabel` | 559 | — | `short` is the drawing form: the mark and the figures; the catalogue model stays in the properties |
| `acZ` | 571 | э | (views 1) |
| `acRoute` | 579 | — | route: indoor exit → user points → outdoor unit, all at the route height |
| `acLen` | 593 | — |  |
| `acOutF` | 599 | в |  |
| `acHasLine` | 610 | — | Separate freon / drain lines drawn for this unit (blocks/hvac/ac-lines) replace the built-in line set |
| `acChambers` | 612 | — | Supply and return chambers with spigots or flanges, a flow arrow on the body |
| `acLineSet` | 703 | в | The line set a unit draws itself (no separate lines, ac-lines.js): the axis moved across and up |
| `acRetGrille` | 729 | — | Centre of the return grille 600×300 in the local frame: { x, y, q } (q — the opening of the drawing or null) |
| `acTight` | 734 | — | Ducted unit by its drawing: the clearances of the manufacturer that a wall breaks — [{ side, need }] |
| `acBuild` | 754 | — |  |
| `acChecks` | 972 | в |  |
| `XT.ac` | 1033 | — |  |
| `acPlan` | 1647 | — | Plan of a ducted unit by its drawing: the body with the electrical box, the flanges, the brackets with the rods, the unions; the service zo… |
| `acPoly` | 1688 | — |  |
| `acRecRows` | 1699 | — | Rows of the properties of a ducted unit built to a drawing |
| `acName` | 1767 | — |  |
| `mkAC` | 1773 | — |  |
| `defineTools: ac` | 1853 | — | Кондиционер |

### src/blocks/hvac/air-flow.js (249 строк)

Aerodynamic formulas of the duct networks: section area, equivalent diameter, velocity, friction by Altshul, local loss coefficients, recommended velocities an…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `AF_VREC` | 23 | в | Recommended velocities, m/s, by purpose (residential, ABOK / СП 60.13330 practice): a rectangular main above the ceiling ≤ 5, a round main… |
| `AF_RND` | 25 | в | Standard round sections Ø, mm (up to Ø1250 as in the НЕВАТОМ catalogue, p |
| `AF_RECT` | 27 | в | Standard rectangular sections [W, H], mm (by growing area); 100×50 is not in the НЕВАТОМ catalogue (nvOffCatalog), the rest up to 1200×1000… |
| `afArea` | 50 | в | Area of a round or rectangular section, m² (shape 'rect' — w × hh, else Ø d) |
| `afDeq` | 52 | — | Equivalent (hydraulic) diameter, m: 2AB/(A+B) for a rectangle, Ø for a circle |
| `afVel` | 54 | в | Velocity, m/s, of a flow L (m³/h) in the area F (m²): v = L/(3600·F) |
| `afDyn` | 56 | в | Dynamic pressure, Pa: ρv²/2 |
| `afKe` | 58 | — | Equivalent roughness of a duct, mm, by its material and kind |
| `afLambda` | 65 | — | Altshul friction factor λ = 0.11·(kэ/d + 68/Re)^0.25, kэ in mm, d in m |
| `afSeg` | 67 | в | Section state at a flow: { F, de, v, pd, Re, lam, R } — area, equivalent Ø, velocity, dynamic pressure, Reynolds, λ, friction Pa/m |
| `afCapacity` | 78 | в | Capacity of a section, m³/h, at the recommended velocity: 3600·v_rec·F |
| `afZetaBend` | 81 | в | ζ of a bend by the section and the angle (round 90° 0.25, rectangular 90° 0.4, flexible by the radius r/d; scales with the angle) |
| `afZetaReducer` | 91 | в | ζ of a reducer/expander by the areas (F1 → F2, m²) and its length (m); referred to the smaller section (cone angle softens it) |
| `afZetaTee` | 100 | в | ζ of a tee for the pass (role 'pass') or the 90° branch ('branch'), by the ratio of the branch flow to the common flow |
| `afZetaTerm` | 105 | в | Typical ζ of a terminal by its kind, referred to the velocity in its spigot (grille with a plenum); a catalogue ζ (zeta) wins |
| `afZetaPart` | 116 | в | ζ of an inline part: silencer 2, adapter 0.3; a round reducer / tee are counted by their sections (0 here) |
| `afRecSection` | 129 | в | Section for a flow at a velocity limit within a height limit, from the standard rows: { shape:'round', d } \| { shape:'rect', w, hh } |
| `afSecStd` | 140 | — | Value of the section select of a duct: «160» or «400x200» when it is in the standard rows, else '' (own size) |
| `afFanCurve` | 150 | в | Fan curve of a machine: P(Q) in Pa, Q in m³/h |
| `afWorkPoint` | 173 | — | Working point: the flow Q where the curve P(Q) meets the network ΔP = k·Q² (bisection); qmax when the network has no resistance |
| `afParallel` | 185 | — | Resistance of branches in parallel: 1 / (Σ 1/√k)² |
| `afBalance` | 200 | в | Balancing of a tree of pieces without dampers: the flow splits at every node ∝ 1/√k of the branches (equal pressure at the node), the machi… |

### src/blocks/hvac/air-panel.js (346 строк)

Window «Расчёт климата»: air exchange by rooms, cooling loads and air conditioners, duct networks (flows, sections, pressure, dampers), noise, collisions, quan…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `avN` | 32 | — |  |
| `avKw` | 33 | — |  |
| `avEnsure` | 45 | — | Builds the «Расчёт климата» window once (frame of uikit/window.js, six tabs, the body #avbody) and returns its element; the window is shown… |
| `openAirCalc` | 67 | э | (shell 1) |
| `avTbl` | 73 | — |  |
| `avLv` | 75 | — |  |
| `avAirTab` | 81 | — |  |
| `avCoolTab` | 99 | — |  |
| `avNetTab` | 120 | — |  |
| `avClashTab` | 154 | — |  |
| `avQtyTab` | 174 | — |  |
| `avNormTab` | 211 | — |  |
| `renderAirCalc` | 223 | — |  |
| `avClick` | 248 | — |  |
| `avChange` | 281 | — |  |
| `initAirCalc` | 295 | э | Buttons «Расчёт климата…» anywhere in the program (data-avopen = the tab) (shell 1) |
| `defineTools: avcalc` | 305 | — | Расчёт климата: воздухообмен по нормам, теплопритоки и кондиционеры, сети воздуховодов, шум, коллизии, объёмы |
| `avPeopleDef` | 321 | — |  |
| `avRoomPanel` | 323 | э | Group «Вентиляция и климат» in the Properties of a room (floor zone) (building 1) |

### src/blocks/hvac/air-room.js (942 строк)

Air of a room (type 'acalc', a calculation zone over a room, like the lighting calculation): - what the room needs by the norms: air exchange (supply / extract…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `acalcDefaults` | 47 | э | (samples 2) |
| `zoneRoom` | 53 | — | The room of a zone: the drawn room (floor zone) under its centre, else the zone itself as a room |
| `acFlow` | 58 | — | Supply air of an air conditioner, m³/h: its own, by the model, else ≈ 160 m³/h per kW |
| `acHeat` | 60 | — | Heating of an air conditioner / fan coil, kW |
| `jetsOf` | 72 | — | A jet: { o: [x,y,z] outlet, d: [dx,dy,dz] direction, v0 (m/s), A0 (m², compact) or b0 (m, slot width) with a length w (m), dT (K), col, n (… |
| `jetPath` | 278 | — | The axis of a jet as samples { p: [x,y,z], s (m from the outlet), v (centreline m/s), b (half-width m) }: a ceiling jet keeps to the ceilin… |
| `acalcRun` | 362 | — |  |
| `vCol` | 481 | — | Velocity colour: still (grey-blue) → comfort (green) → the norm (yellow) → draught (orange, red) |
| `drawAcalc` | 497 | — |  |
| `kW` | 620 | — |  |
| `acalcChecks` | 625 | — | The checks of an air-calculation zone (hook XT.acalc.checks): [['bad'\|'warn'\|'info', text]] — the supply / extract against the norm, the co… |
| `arLegend` | 649 | — |  |
| `XT.acalc` | 653 | — |  |
| `mkAcalc` | 745 | — |  |
| `defineTools: acalc` | 813 | — | Воздух помещения: нормы, холод, тепло, карта скоростей |
| `acalcRemove` | 827 | — | Removes air calculations (one zone or all of them) in one undo step |
| `acalcAllRooms` | 838 | — | Zones for every room that has none yet |
| `acalcMenuItems` | 853 | — | Rows of the menu: [text, action, keepOpen, deleteAction] |
| `acalcMenu` | 911 | — |  |
| `initAirRoom` | 939 | э | Wires the header button (shell 1) |

### src/blocks/hvac/air-units.js (3264 строк)

Ventilation equipment and its connection (type 'hvu'): - ahu — heat-recovery air handling unit: body, four spigots (outdoor air, exhaust, supply, extract) with…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `silOuter` | 298 | — |  |
| `ahuOf` | 310 | — |  |
| `ahuGeo` | 312 | в | The exact geometry of the unit from its library model (hvac/ahu-models), or null: no model of the machine, or the unit stands vertically |
| `hvMachine` | 318 | в | Characteristic of an air handling unit from its model: { q, pa, qmax, curve, setQ } — nominal flow and pressure, max flow, catalogue curve… |
| `ahuVert` | 323 | — | A unit set vertically (on a wall or on the floor): by its own setting, else as the model is made |
| `hvZ` | 326 | э | The height of the unit's reference: ahu and plen — the bottom of the body, sil — its axis (views 1) |
| `plenGr` | 344 | — | The profile of the slot exhaust under a grille adapter (property `gr` — id of a library profile, Fergipps ВП23), or null: { p, W, H (above… |
| `silName` | 352 | — | The name of a silencer: round CSR Ø/L or rectangular W×H/L |
| `redLen` | 359 | — | A reducer: the length of the cone by the difference of the diameters; a tee: the branch plus the collars |
| `teeLen` | 360 | — |  |
| `redShift` | 362 | — | A reducer with one straight generatrix: the outlet axis is shifted by half the difference of the diameters, mm |
| `pantsA` | 364 | — | Angle α of a «штаны» branch from the run axis, degrees: 30 (default, as the scheme) or 45 (НЕВАТОМ стр |
| `hvDim` | 365 | э | (views 1) |
| `hvSec` | 392 | — | The section of a spigot kind of a unit from its own setting (e.sp[key].sec) or the default text: { shape, d \| w, h, txt } |
| `hvSpKey` | 396 | — | The key of the section setting of a spigot: the role of an air handling unit, io of a silencer, conn of a plenum |
| `hvSecDef` | 400 | — | The section a spigot has by the model / the round Ø of the unit, as text: «Ø250» or the catalogue's «500×250» |
| `hvSpigotsL` | 410 | — | Spigots in the local frame: { x, y, z, dir:[dx,dy,dz], d, role, sys, n }; a rectangular one also shape: 'rect', w, hh |
| `hvSecMap` | 417 | — | Spigots `raw` with the unit's own sections (e.sp) put on them |
| `hvSpigotsRaw` | 436 | — | The spigots of a unit as the model and the round Ø of the catalogue make them (before the unit's own sections) |
| `hvSpigots` | 539 | э | Spigots in the world: { p:[x,y,z] (the end of the spigot), dir, d, role, sys, n, e } (samples 2, shell 1) |
| `hvPoly` | 555 | — | Plan outline of the body |
| `plenSlot` | 574 | в | Free area of the slot grille of a plenum, m², and the air velocity in the slots |
| `n1` | 583 | — |  |
| `hvMark` | 586 | — | Mark of a unit for the drawing: its own name, else the systems it serves, else the kind |
| `hvLabel` | 598 | в | The text of a unit (hook XT.hvu.label) |
| `hvShade` | 622 | э | (view3d 1) |
| `arrow` | 630 | — | A flat arrow lying on a plane: tail at a, pointing along u (local x/y), at height z |
| `spigotTube` | 649 | — |  |
| `hvBuild` | 669 | — |  |
| `ductPath3` | 859 | э | 3D path of a duct: per-point z (flexible connections) or the duct's axis height (view3d 1, views 1) |
| `ductPath3raw` | 861 | в | The path as drawn (no detours) |
| `ductDetour` | 871 | — |  |
| `flexRamp` | 951 | — | The horizontal length of the ramp with which a flexible duct goes down (or up) by dz: not shorter than two diameters and not steeper than 4… |
| `segPolyInterval` | 955 | — | The parameter interval [t0, t1] of segment a–b inside a convex polygon grown by r (null if it misses) |
| `ductLen3` | 994 | э | (views 1) |
| `flexMinR` | 1002 | — | The smallest bend radius the path allows (each corner rounded inside its shorter leg) |
| `ductJoints` | 1035 | — | Rigid duct: rings (round) or flanges (rectangular) at the joints of the 1250 mm sections |
| `ahuDraw` | 1058 | — | Plan of a machine with its model: the electric box and the door, the lugs with the axes of the rods, the hatch and the service zone (thin d… |
| `hvDraw` | 1075 | — |  |
| `unitPower` | 1280 | в |  |
| `powerNear` | 1284 | в | The power point of a unit: the one made for it, else any socket or outlet within 2 m |
| `addPower` | 1295 | в | Puts an outlet or a socket for the unit on the nearest wall, at the height of the unit |
| `powerRows` | 1323 | в | The row of the properties: the kind of the power point, its state and the button |
| `hvChecks` | 1343 | в | The checks of a unit (hook XT.hvu.checks): [['bad'\|'warn'\|'info', text]] — the flow limit, the systems, the power supply, the plenum slot s… |
| `spigotLinked` | 1377 | — | A duct end at the spigot |
| `flexChecks` | 1390 | в | Checks of a flexible duct: the length limit and the bend radius |
| `XT.hvu` | 1407 | — |  |
| `ahuExecSet` | 1752 | — | The execution (left / right) of a newly chosen machine: the one of its drawing; a machine with a single execution has none |
| `ahuRows` | 1758 | — | Rows of the properties of a machine with its model: the execution, the additional extract, the service zone on the plan |
| `ahuInfo` | 1770 | — | Figures of the sheet of the maker (what it does not give is said so); '' for a machine without a model |
| `oldSpigots` | 1790 | — | Spigots of a unit of an older project as v59.259 placed them, in the world: [{ key, p, dir }] |
| `endAt` | 1808 | — | A duct end standing at the point p (3D): within 8 mm in the plan and 40 mm in height |
| `oldDuctShift` | 1816 | — | A rigid duct of an older project whose spigot went aside by a few centimetres: the whole duct is shifted when its far end is free, or the f… |
| `ahuAdopt` | 1873 | — | An older project is opened: the ducts (and the drain pipe) that ended at the former places of the spigots go to the spigots of the drawing |
| `migrate.step(order 64)` | 1910 | — |  |
| `hvSecRows` | 1916 | — | Rows of the form and size of the spigots of a unit (an air handling unit: each role, a silencer, a plenum: one) |
| `hvSecOnSet` | 1935 | — | After a field of the spigot sections changed (sp.<key>.shape \| d \| w \| h): the section is kept as one text in e.sp[key].sec; a silencer and… |
| `dbSel` | 1960 | — |  |
| `dbTxt` | 1962 | — |  |
| `dbPanel` | 1965 | — | Properties of a distribution box: the box, the inlet, the list of outlets (face, section, offset, flow), the air |
| `dbSecInputs` | 2048 | — | Section of an opening: the form (round Ø / rectangular) and its sizes — Ø, or width × height |
| `dbOnSet` | 2063 | — |  |
| `dbAction` | 2093 | — | Buttons of the box: add / delete an outlet, write the flows into the connected ducts |
| `hvPorts` | 2138 | э | The duct ends standing at the spigots of a unit (hook XT.hvu.portsOf / XT.ac.portsOf, the contract of core/xt.js): [{ d: duct, i: point ind… (shell 1) |
| `spKeyed` | 2157 | — | Spigots with a steady key: the role and the number within the role («sup:2») |
| `moveDuctEnd` | 2174 | — | Brings one end of a duct (point i of its route) to the point T = [x, y, z]; the rest of the route is kept |
| `hvFollow` | 2271 | э | Hook XT.hvu.followPorts / XT.ac.followPorts (shell 1) |
| `ductTransitions` | 2304 | в | The places where a rigid round duct ends at a round spigot of another Ø: [{ i (end), d1 (duct), d2 (spigot), p (the end), u (unit vector al… |
| `trSec` | 2353 | — | Section of a duct or a spigot for the transitions: { shape: 'round', d } or { shape: 'rect', w, hh } |
| `trDiff` | 2357 | — | Whether two sections differ (a transition is needed between them) |
| `trLabel` | 2362 | в | The name of a section: «Ø160» or «400×200» |
| `trName` | 2366 | в | The name of a transition between two sections: round–round «Ø200/Ø160» (larger first), otherwise «400×200/Ø160» |
| `ductPorts` | 2379 | в | Hook XT.duct.portsOf |
| `ductFollow` | 2410 | в | Hook XT.duct.followPorts |
| `axisZAt` | 2422 | — | The height of the drawn axis of a duct (its 3D path with the detours under beams) at the plan point c |
| `nearMain` | 2437 | — | The nearest point on the rigid ducts of a system (or any, if the system has none near) |
| `rigidExit` | 2458 | — | The straight exit of a rigid duct out of a spigot before it turns, mm: 100–150, half the way ahead within that |
| `flexPath` | 2460 | — | The flexible duct path from a spigot to a point on the main: out of the spigot, then to the main's axis |
| `flexD` | 2495 | — | The Ø of a hose put on a spigot: the spigot's own, for a rectangular one the standard Ø of about the same area |
| `freeSpigots` | 2502 | — | Free spigots of other equipment a connection may go to (not the street side of an air handling unit) |
| `spigotPath` | 2506 | — | The path between two spigots: out of each along its axis; a rigid run keeps to the axes of the plan |
| `flexConnect` | 2527 | э | Connects every free round spigot of the unit: to the nearest main duct or to the nearest free spigot of other equipment (an adapter to a du… (samples 2, shell 1) |
| `ductAxisZ` | 2618 | э | The axis height of a duct: the height of its longest horizontal run (shell 1) |
| `ductBends3` | 2633 | — | Bend angles of a duct with a 3D path (per-point heights), rounded to 15° |
| `hvHooks` | 2649 | в | Spigots of other units (ducted air conditioners with chambers) — filled by air-conditioners.js |
| `uiSpigots` | 2650 | — |  |
| `allSpigots` | 2652 | в | All spigots of the model, for the duct command and the snaps |
| `spigotAt` | 2661 | э | (commands 1) |
| `ventLabel` | 2684 | э | The label text of a ventilation element, or null (drafting 1, views 1) |
| `labelAnchor` | 2692 | — | Anchor of an element's leader on the plan |
| `labelSystems` | 2714 | э | Puts a leader on every ventilation element of the shown systems that has none (rigid ducts longer than 600 mm, units, ducted air conditione… (shell 1) |
| `ventIds` | 2755 | — | Elements of the ventilation and air conditioning (for the scheme sheet) |
| `mkHvu` | 2772 | в | The command of an equipment part: «kind» is ahu, sil, red, tee, plen, dbox or one of the rectangular fittings |
| `ductEndAt` | 2930 | — | The free end of a duct near a point: { d, i, u (outward direction in plan), z } or null |
| `attachAtEnd` | 2954 | э | A fitting clicked at the free end of a duct goes onto it: its inlet on the end, the duct's height, Ø and system, turned along the run (a ve… (shell 1) |
| `insertSilencer` | 2994 | э | Cuts a duct at a point and puts a silencer into the gap (axis, height, Ø and system of the duct) (samples 2, shell 1) |
| `insertInline` | 2999 | э | Cuts a round duct at a point and puts an inline part into the gap: a silencer, a reducer (the run after it takes the smaller Ø) or a tee (t… (samples 1, shell 1) |
| `rfFit` | 3072 | — | A rectangular part sized for a duct: its section (a rectangular duct's W × H) and what the command remembers |
| `SIL_SNAP` | 3083 | — |  |
| `unitAt` | 3086 | — | The equipment under a click: its body, its chambers or any of its spigots |
| `mkFlex` | 3095 | — |  |
| `mkLabels` | 3139 | — |  |
| `ventAlbum` | 3148 | э | Album sheets of the ventilation: the plan (systems over the dimmed architecture, with the leaders), the axonometric scheme (systems only, w… (samples 2, shell 1) |
| `defineTools: ventsheet` | 3195 | — | Листы вентиляции: план, аксонометрия, 3D |
| `defineTools: ahu` | 3208 | — | Приточно-вытяжная установка |
| `defineTools: silencer` | 3214 | — | Шумоглушитель |
| `defineTools: distbox` | 3220 | — | Распределительный короб (вход и несколько выходов) |
| `defineTools: plenum` | 3230 | — | Адаптер решётки со щелевой решёткой |
| `defineTools: reducer` | 3236 | — | Переход диаметров |
| `defineTools: ductee` | 3242 | — | Тройник |
| `defineTools: flexconn` | 3248 | — | Гибкая подводка вручную |
| `defineTools: ventlabel` | 3258 | — | Подписать системы |

### src/blocks/hvac/checks-hvac.js (89 строк)

Checks of the hvac block (docs/validation.js runs them): clashes of the ducts with the structure, air exchange and the climate design (avIssues), air condition…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('hvac-clash')` | 18 | — | порядок 78, есть stage |
| `checkRule('hvac-frame')` | 20 | — | The ducts and the lines of the air conditioners on the studs of the framed walls (hvac-frame.js) |
| `checkRule('air-exchange')` | 30 | — | climate design: air exchange, loads, network, noise |
| `checkRule('air-conditioners')` | 36 | — | порядок 94 |
| `checkRule('hvu-ducts')` | 43 | — | порядок 96 |

### src/blocks/hvac/clim-detail.js (279 строк)

Details of the 3D models of the climate machines (to the catalogue sizes, few polygons; small parts are drawn only near the camera, `mb.lod('n')`): an air cond…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `P3` | 20 | — | World point of a port, lifted by dz |
| `OFF` | 22 | — | Point k mm back from a port against its direction (inside the machine), lifted by dz |
| `stubs` | 36 | — | Stubs of the pipes at the ports of a machine (a short pipe with a nut): the indoor ones, or with `outer` the service valves of the outdoor… |
| `fcPiping` | 64 | — | Piping of a fan coil: for every circuit — ball valve, strainer on the supply, balancing valve and the 3-way valve with the actuator on the… |
| `acDetail` | 117 | в | Details of an indoor machine (air conditioner or fan coil) in the local frame helpers of acBuild: `box(x0,y0,z0,x1,y1,z1,col)`, `L_(x,y,z)` |
| `acOutDetail` | 180 | в | Details of the outdoor unit: grille wires, service valves with caps, the terminal cover |
| `ahuDetail` | 202 | в | Details of an air handling unit in its local frame (x along the length, the service side at y = −W/2): panels, handles, locks, hinges, mark… |
| `ahuMarks` | 245 | в | Coloured bands with the names of the flows on the spigots of an air handling unit and the duct sensor of the supply air |

### src/blocks/hvac/clim-ports.js (597 строк)

Connection points of the climate machines and their control: ports (water supply / return of a fan coil — heating T1/T2 and cooling T11/T21, freon liquid / gas…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `climCtl` | 52 | в | Flags of the control of a machine: { wired, ir, wifi, bms, model } (empty object — nothing chosen) |
| `isFc` | 54 | — | Whether the air conditioner entity is a fan coil (water) |
| `fcCircuits` | 56 | в | Number of water circuits of a fan coil: 4-pipe — heating and cooling, otherwise one |
| `fcD` | 59 | — | Nominal pipe Ø of the water connections of a fan coil by its cooling power |
| `climSupply` | 61 | — | Breaker and cable of a unit by its power: { A, brk: 'C10', cab: 'ВВГнг(А)-LS 3×1,5' } (breaker ≥ 1,25 × current, cable holds the breaker) |
| `acBox` | 74 | — | Box of an indoor machine in its local frame with a helper to take the point at fractions along y and z |
| `dirW` | 85 | — | World direction of a local direction (dx, dy) of a unit, with the vertical part dz |
| `mkPort` | 91 | — | One port: kind, system of pipe, Ø, point, height, direction, label |
| `fcPorts` | 110 | — | Water, drain, power and control ports of a fan coil, in the world |
| `acIndoorPorts` | 161 | — | Freon, drain, inter-unit cable, power and control ports of an indoor air conditioner and the valves of the outdoor unit |
| `ahuPorts` | 245 | — | Power, control, sensor and condensate ports of an air handling unit (service side of the body) |
| `ahuModelPorts` | 277 | — | Ports of an air handling unit with the model of the maker (g — ahuGeo): the cable entries and the drain at their places on the drawing |
| `climPorts` | 299 | в | The ports of a climate machine (a fan coil, an air conditioner with its outdoor unit, an air handling unit): [{ k, n, s, d, p, z, dir, req,… |
| `pipeAt` | 309 | — | Whether a point is at an end of a pipe of the group: returns { pipe } for an exact system, { wrong } for a pipe of another system of the sa… |
| `aclAt` | 322 | — | Whether a line (freon, drain) of the air conditioner `acl` type ends at the port |
| `climPanelOf` | 330 | — | The wired panel of a machine (a device of kind acrc), or undefined |
| `climPortStatus` | 335 | — | Status of every port: [{ port, ok, why }] — ok where something is connected (a pipe of its system, a line of the machine, a built-in line s… |
| `allClimPorts` | 363 | — | Ports of every visible climate machine for the routing block (snaps, pipe command) |
| `climDrawPorts` | 373 | в | Marks of the ports on the plan: a dot of the colour of the port (red ring where a required one is not connected) and the label when close |
| `wifiLevel` | 400 | — | Wi-Fi level at the machine for the phone module: { v } or null when the network block is not asked |
| `climChecks` | 406 | в | Checks of the ports and of the control of a machine: [[level, text]] — not connected water / drain / freon / control ports and the Wi-Fi co… |
| `climCtlSummary` | 426 | в | Short text of the chosen ways of control for the head of the group |
| `climCtlRows` | 432 | в | Rows of the «Управление» group: wired panel, IR remote, phone, BMS, the model of the panel, the state of the panel and the cable |
| `climCtlCable` | 456 | — | Length of the control cable between the machine and its wired panel, m (with 15 % and 1 m for the ends) |
| `climSync` | 462 | в | After the «Управление» flags changed: puts the wired panel on the nearest wall (a device `acrc` bound to the machine) or removes it; return… |
| `climSpec` | 491 | в | Rows of the climate machine's specification that come from its ports and control (the piping of a fan coil, breaker and cable, remotes, mod… |
| `panelName` | 528 | — | Name of a wired panel by its model |
| `climPanelMesh` | 530 | — | 3D model of the wired panel in the local frame of a wall device (the wall at y = 0, the face towards −y) |
| `panelDraw` | 571 | — | Plan symbol of the wired panel: a small square with «ПУ» |

### src/blocks/hvac/dist-box.js (289 строк)

Distribution box (распределительный короб): a rectangular sheet-metal box with one inlet and any number of outlets, each round (Ø) or rectangular (W×H), on any…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DB_SIDES` | 19 | в | Faces: centre (from L, W, H), the direction out of the box, the axis along the face, the size of the face |
| `dbDefaults` | 43 | в | Default box: 600×300×250, inlet Ø160 on the left, five outlets 100×50 in front |
| `dbDim` | 54 | в |  |
| `dbSec` | 59 | в | A section from its text: «Ø125», «125» — round; «100×50», «100x50», «100*50» — rectangular (width × height) |
| `dbOpenings` | 75 | — | The openings of the box: [{ o (inlet / outlet record), role, i, side, sec, off }] with the offsets resolved |
| `dbSpigotsL` | 95 | в | Spigots in the local frame (z from the bottom of the box): { x, y, z, dir, d, shape, w, hh, role, sys, n, i } |
| `dbBoxA` | 120 | — | Box section across the inlet stream, m² |
| `dbFlow` | 129 | в | Air flow through the box: { Q, Ain, vin, vbox, outs:[{ i, A, q, v, set }], sumA, dp, imb } |
| `dbN1` | 166 | — |  |
| `dbChecks` | 168 | в | Checks of the box: [[level, text]] |
| `dbLabel` | 219 | в | Leader text: mark, size, inlet → outlets, flow |
| `dbSpecName` | 236 | в | Specification line of the box |
| `dbBuild` | 250 | в | 3D of the box in its local frame (z from the bottom): the body, the spigots with their collars, flow arrows |
| `dbSpigotFlows` | 284 | в | Flows per spigot for the plan labels: { 'in' \| i → m³/h } |

### src/blocks/hvac/duct-catalog.js (398 строк)

Данные каталога воздуховодов и фасонных частей — без геометрии и без обращения к документу

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `NV_FIT_D` | 24 | в | Ряд диаметров фасонных частей Ø100…Ø1250 для выбора в свойствах (подмножество ряда, где каталог даёт L) |
| `nvOffCatalog` | 30 | в | Вне каталога НЕВАТОМ: сторона меньше 100 мм или сечение 100×50 |
| `nvSheetRect` | 40 | в | Толщина листа прямоугольного воздуховода и фасонной части, мм, по большей стороне B (стр |
| `nvSheetRound` | 50 | в | Толщина листа круглой детали, мм, по диаметру: спирально-навивной воздуховод (стр |
| `nvGrp` | 54 | — | Группа диаметра по размерам A / L / L заглушки: 0 — до Ø315, 1 — Ø355…800, 2 — с Ø900 (стр |
| `nvA` | 56 | — | Удлинение A круглой фасонной части (отвод, ниппель, тройник, крестовина, утка, врезка), мм: 35 / 55 / 100 (стр |
| `nvAred` | 58 | — | Удлинение A круглого перехода, мм: 50 / 65 / 100 (стр |
| `nvFlange` | 75 | в | Выбор фланца прямоугольного воздуховода по размеру (стр |
| `nvJoin` | 82 | в | Нормализация типа соединения: `tdc`, `rail`, `weld`; пусто или чужое — шинорейка (как в проектах до каталога) |
| `nvBarRect` | 91 | в | Длина секции прямого прямоугольного воздуховода, мм (стр |
| `NV_BAR_ROUND` | 99 | в | Длина секции круглого спирально-навивного воздуховода, мм: 3 м на ниппелях (стр |
| `nvBolt` | 101 | в | Болт фланца: M8×25 для высоты 20, M10×25 для 30 (стр |
| `NV_CLIP_STEP` | 103 | в | Шаг скоб по стороне стыка, мм (стр |
| `nvTape` | 105 | в | Уплотнительная лента фланца, мм: ширина 9 (высота 20) / 12 (30), толщина 4 — Lindab RJSM (ширина в НЕВАТОМ не дана) |
| `nvWeldAngle` | 107 | в | Уголок сварного фланца: 25×25×2 (высота 20) / 32×32×2 (30) (стр |
| `nvCapRectH` | 109 | в | Заглушка прямоугольная: длина H, мм — шинорейка 20 или без неё 20, шинорейка 30 — 30, TDC III — 75 (стр |
| `NV_TIGHT` | 116 | э | Классы герметичности, м³/(ч·м²) при 400 Па (стр (shell 1) |
| `nvTightName` | 118 | э | Название класса для свойств и спецификации: «B (1,57 м³/(ч·м²))» (shell 1) |
| `nvTightOf` | 120 | в | Достижимый класс по типу соединения: TDC — C (0,47), шинорейка — A (4,07), круглый с EPDM — D (стр |
| `nvRedL` | 174 | в | Длина круглого перехода L, мм: из таблицы стр |
| `nvTeeL` | 210 | в | Длина тройника круглого, мм: 90° и крестовина — по D1 из таблицы (стр |
| `nvBendGeom` | 226 | в | Размеры сегментного круглого отвода: радиус по оси R = 1,5·D, число сегментов по 15° (90° — 6, 45° — 3, 30° — 2), прямой конец A (35 / 55 /… |
| `nvNipple` | 234 | в | Ниппель (стр |
| `nvCapRound` | 239 | в | Заглушка круглая (стр |
| `nvTapRound` | 241 | в | Врезка круглая прямая (01, стр |
| `nvRectRedL` | 251 | в | Длина прямоугольного или прямоугольно-круглого перехода L, мм (стр |
| `nvPerim` | 253 | в | Периметр сечения прямоугольного 2·(A+B), мм; круглого — π·D |
| `nvJogL` | 272 | в | Длина утки прямоугольной L, мм, по размеру фасонной стороны A и смещению T (стр |
| `NV_JOG_END` | 278 | в | Прямые концы утки H, H1: не менее 30 мм (схема стр |
| `NV_BEND_RECT` | 283 | в | Отвод прямоугольный (стр |
| `nvBendRectR` | 285 | в | Минимальный радиус R прямоугольного отвода с радиусом, мм: 120 для 90°, 290 для 45° (стр |
| `nvRrp` | 292 | в | Отвод РРП (стр |
| `NV_TEE_RECT` | 305 | в | Тройник прямоугольный (стр |
| `NV_TAP_RECT` | 307 | в | Врезка прямоугольная (стр |
| `NV_TAP` | 309 | в | Виды врезок: прямоугольные (стр |
| `nvTapIsRound` | 320 | в | Врезка круглая (01–03): основной воздуховод прямоугольный (прямая, с пластиной) или круглый (воротниковая) |
| `nvHangStep` | 332 | в | Шаг подвесов горизонтальных неизолированных металлических воздуховодов, мм (СП 73.13330.2016, п |
| `nvClampThread` | 350 | — | Хомут STALMAX LC-A круглого (паспорт 2025): резьба гайки M8 для Ø100…400, M10 для Ø450…1000; больше — нет в источнике |
| `nvHangRows` | 359 | в | Состав подвеса одного воздуховода: [{ k, name, u, q }] на `n` подвесов |

### src/blocks/hvac/duct-fittings.js (764 строк)

Real duct fittings: every material has its catalogue of elbows, and a turn of a duct is made only of them (like the sewer pipes): the duct command snaps the ne…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DLIB` | 31 | в |  |
| `ductLib` | 39 | э | The catalogue of a duct (by its material) (commands 1) |
| `ductSnapTurn` | 46 | э | The nearest turn the catalogue makes (one or two elbows), degrees (commands 1) |
| `ductElbows` | 50 | в | Elbows of a turn of `deg` degrees: { c: [angles], err } (vertical — for the turns over the narrow side) |
| `ductTurns` | 57 | в | The turns of a duct path: [{ deg (exact), vertical (over the narrow side / up–down), p (plan point) }] |
| `ductBadTurns` | 81 | в | Turns no set of the catalogue's elbows makes (more than 3° off): for the checks |
| `barOf` | 106 | — | Длина секции прямого воздуховода, мм: круглый — 3 м; прямоугольный — по типу соединения и размеру (каталог НЕВАТОМ) |
| `ductSys` | 109 | — |  |
| `elbowLeg` | 123 | в | Leg of an elbow (corner to its end) for a duct section: round — the segmented elbow of the owner's rule (R = 1.5·D, 15° segments, a straigh… |
| `ductLayout` | 133 | — | The layout of a duct along its 3D path: per straight piece the free part between the elbows (where the straight duct goes), the joints betw… |
| `rectJoinName` | 195 | в | Name of the joint of a rectangular duct for the spec: «TDC III 20», «шинорейка 30», «сварной фланец 30 (уголок 32×32×2)» |
| `rectJointRows` | 211 | — | Kit of the flange joints of a rectangular duct for `nj` joints (a joint = two frames), as the catalogue lists it (НЕВАТОМ стр |
| `ductSysRows` | 251 | в | Specification rows of the straight parts and joints of a rigid duct (PVC flat channels have their own): [{ k, name, q, u? |
| `segBendPath` | 303 | — | The path of a round rigid duct with its turns made as segmented elbows (the owner's rule, 2026-12-13, after Nordfab: R = 1.5·D on the axis,… |
| `rotAB` | 350 | — | Rotation of vector x by the rotation taking unit a onto unit b (Rodrigues) |
| `ductTransition3` | 364 | в | A transition between two sections (round or rectangular) along the straight a→b: a loft whose rings are cut at the same angles (the corners… |
| `ductBody3` | 423 | э | The body of a duct along a 3D polyline: rectangular — mitred corners (`rectDuctBody`); round (`W` = 0 and the outer radius `rr`, the wall `… (view3d 1) |
| `planarFace` | 465 | — | A planar polygon (points in order, `n` the outward normal) as triangles by ear clipping: repeated points and collinear vertices are dropped… |
| `rectDuctRuns` | 512 | в | The runs of a rectangular duct along a 3D polyline with the directions of its section, carried along the path |
| `rectDuctBody` | 547 | в | A rectangular duct body along a 3D polyline with mitred corners: the section (width across the run, height up on a level run) is carried al… |
| `ductDetails3` | 619 | э | Details of a rigid duct: the joints between the straight bars (nipple rings, flanges, PVC sleeves) and the ends of the elbows (the fitting'… (view3d 1) |
| `roundJoints3` | 678 | — | A rolled joint of a spiral-wound round duct, as it is seen outside: the ends of the two pipes with a 3 mm dark slit over the stop bead of t… |

### src/blocks/hvac/duct-joints.js (260 строк)

Joints of a flexible duct (and the saddle of a rigid tap) with what it is joined to, so that nothing is left open: the hose slips over a spigot with an overlap…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `flexTrace` | 37 | в | The 3D route of a flexible duct as the model draws it: the route with the detours, rounded with flexRoundR |
| `spigotsNow` | 41 | — | The spigots of the model, once per document version |
| `closestOn` | 46 | — | Closest point of the 3D segment a–b to p: { c, d, u (unit along the segment), t (0..1) } |
| `mainHalf` | 54 | — | The half sizes of the section of a main with its insulation: { hw, hh, round } |
| `jointAt` | 65 | — | The joint of end i of a duct (0 — the first point, 1 — the last) with what stands there, or null: { kind: 'spigot', q, u } — at a spigot of… |
| `ductJoints3` | 115 | в | The joints of both ends of a flexible duct or a rigid tap: [joint \| null, joint \| null]; once per document version |
| `ductJointsKey` | 125 | в | The joints as a plain key for the 3D cache: what each end is joined to and the collar length |
| `cutFrom` | 141 | — | The polyline from arc length s on (the part before s is dropped) |
| `prepEnd` | 157 | — | One end of a flexible duct, the path starting at the joint |
| `flexBuild` | 190 | э | Builds a flexible duct: a coiled sleeve along the rounded path, put over the spigots and the collars with clamps (view3d 1) |
| `tapRings` | 237 | в | The saddle on the main and the rolled (beaded) joint at the spigot of a rigid tap (XT.duct.build3 → ductDetails3) |

### src/blocks/hvac/duct-penetrations.js (312 строк)

Where a duct passes a wall

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wallPassKind` | 31 | в | How a wall is passed: 'frame' (a framed wall or construction), 'core' (block / monolithic), 'other' |
| `wallMatName` | 41 | — |  |
| `ductWallCrossings` | 51 | в | Crossings of duct e with the walls: [{ w, p, z, kind, round, D \| W×H (hole), depth, foamL }] |
| `ductWallCrossings0` | 59 | — |  |
| `penetrationRows` | 131 | в | Specification rows of the passes of duct e: [{ k, name, u, q }] |
| `ductPassOf` | 165 | — | The pass of a crossing as the wall cuts it (XT.duct.wallPass → building/walls/wall-passes.js): the point of the axis on the centre surface… |
| `ductWallPasses` | 173 | в | The passes of duct e through the walls (XT.duct.wallPass): one per crossing |
| `polyArea2` | 175 | — | Signed area × 2 of a plan polygon (positive — counter-clockwise) |
| `holeInWall` | 183 | — | The strip of a pass cut by the outline of its wall (a mitred end at a corner cuts it): the part of the convex polygon `q` inside the convex… |
| `clipSegConvex` | 216 | — | The part of the segment a–b inside the convex polygon `q` ([p, r]), or null |
| `ductHoleMarks` | 241 | э | The plan symbols of the passes of duct e: for every pass the strip of the channel between the faces of the wall — a parallelogram along the… (view2d 1) |
| `penetrationMesh` | 290 | э | 3D of the passes: the mounting foam — a ring between the hole and the duct along the axis of the pass, its ends in the faces of the wall (n… (view3d 1) |

### src/blocks/hvac/duct-xt.js (382 строк)

XT.duct — the element type «duct» (air duct, rigid, flexible or flat PVC) in the registry of element types: plan primitives with the sides of the duct, picking…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ductSides` | 47 | — | The outline of a duct in plan: the left and the right side (offset by half the width plus insulation) and the two end faces |
| `offsetPts` | 56 | — | A polyline offset by d to the left (mitred joins) |
| `ductRouteBodies` | 81 | — | The bodies of a duct a sketched route goes round (XT.duct.routeBodies): a box per run — the section with the insulation, from the lower to… |
| `XT.duct` | 102 | — |  |
| `ductPanel` | 292 | — | Properties panel of a duct (XT.duct.panel): the air velocity and the calculated sizes |
| `ductPanelAfter` | 314 | — | Button row of a duct under the properties table (XT.duct.panelAfter) |
| `secOptions` | 318 | — | Options of the standard section row for a duct, with its own section in front when it is not in the row: [[value, label]] |
| `ductFlowTxt` | 327 | — | The calculated flow of a duct as text for the properties: «120 · рассчитан» |
| `tightTxt` | 334 | — | Tightness class of a duct as text: the class of its system, else what its joint gives (TDC — C, rail — A, round with EPDM — D) |
| `ductFields` | 341 | — | Simple fields of a duct for the properties table (XT.duct.fields) |

### src/blocks/hvac/hvac-clash.js (600 строк)

Collisions of air ducts (with insulation) with other ducts, pipes, AC lines and units, ventilation units, beams, columns, the slab, the false ceiling and walls…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hcSub` | 45 | — |  |
| `hcDot` | 46 | — |  |
| `hcV` | 47 | — |  |
| `hcClosest` | 49 | — | Closest points of 3D segments p1q1 and p2q2: { v: c2 - c1, c1, c2 } |
| `hcPolyDist` | 78 | — |  |
| `hcHalf` | 81 | — | Half sizes of a duct section with insulation: plan half width and half height |
| `hcDev` | 85 | — |  |
| `hcDuctSegs` | 93 | — | Axis segments of a duct, including the vertical drops to linked terminals (as build3 draws them) |
| `hcZones` | 115 | — | Where a flexible duct is joined to a unit or to a main duct: [{ p (3D), R, main: id, unit: id }] |
| `hcInJoint` | 132 | — | The closest approach r of bodies A and B lies in a joint zone of a flexible duct: not a collision |
| `hcSecName` | 142 | — |  |
| `hcBodies` | 145 | — | Linear bodies: ducts, pipes and AC lines as { e, kind, label, segs, hw, hh, flex, zones, devs } |
| `hcBoxes` | 176 | — | Box obstacles: beams, columns, indoor AC units, ventilation units and fans |
| `hcConnected` | 204 | — | Segment pair of two ducts that meet at an end (a connection, not a collision) |
| `hcGap` | 213 | — | Gap between two bodies from the closest axis points: negative = overlap, mm |
| `hcBoxGap` | 220 | — | Worst (smallest) gap of a moving section (round for a hose) to a box obstacle, sampled along the segment |
| `hcWallFlags` | 245 | — |  |
| `hcInOpening` | 266 | — | Rough opening (door, window, shaped opening) of wall w that contains plan point p at heights z0..z1 (z0 null: any height) |
| `hcWho` | 277 | — | The word for a duct in a message: hose or duct |
| `hcFind` | 278 | — |  |
| `hvacClashes` | 464 | в | Collisions of the ducts on the current level, cached by docVer (opts.fresh recomputes) |
| `hvacClashIssues` | 473 | в | Model check: 'bad' and 'warn' duct collisions go to validate(); wall crossings with 'info' do not |
| `ductHangRows` | 487 | — | Hangers of a rigid duct by the step of СП 73.13330.2016 (6 m round up to Ø630 / rectangular up to the perimeter 1600, else 4 m / 3 m; 4.5 m… |
| `capDim` | 494 | — | The catalogue length of the cap of a duct end for its name: round «, L=50 мм» (НЕВАТОМ стр |
| `hcSizeTxt` | 501 | — |  |
| `hvacQty` | 509 | в | Ventilation quantities of the current level beyond duct length and bends: [{ grp, name, u, q, ids }] |
| `hcUnitNear` | 590 | — | A terminal or a ducted indoor unit at the plan point p: the duct end there is a connection, not a free end |

### src/blocks/hvac/hvac-frame.js (105 строк)

The ducts and the lines of the air conditioners against the frame of the framed walls (XT.duct / acl / ac.frameBodies — building/walls/frame-bodies.js) and the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lineRuns` | 23 | — | A capsule per run of the points, with the common data |
| `freonPair` | 29 | — | The two tubes of a freon pair: `side(dx)` — the axis moved across, g — half the distance between them |
| `drainRuns` | 37 | — | A drain of the outer diameter d; fall — the least slope (none — a pump lifts the water) |
| `aclFrameBodies` | 53 | в | The bodies of a line of an air conditioner (XT.acl.frameBodies) |
| `acFrameBodies` | 71 | в | The bodies of the line set a unit draws itself (XT.ac.frameBodies) |
| `ductFrameBodies` | 84 | в | The bodies of a duct with its insulation (XT.duct.frameBodies): a capsule per run of a round one, a box — of a rectangular one |
| `hvacFrameIssues` | 105 | в | The remarks about a duct or a line on the frame of a wall (the rule «hvac-frame»); [] — none |

### src/blocks/hvac/pvc-ducts.js (142 строк)

Flat PVC duct system (plastic rectangular channels): channels of up to 2 m joined by connectors, horizontal and vertical elbows, adapters from rectangular to r…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PVC_MAT` | 16 | э | (commands 1, shell 1) |
| `PVC_SIZES` | 18 | э | Standard flat channel sizes (width × height, mm): 50×100 is the common one (commands 1, shell 1) |
| `isPvc` | 28 | в |  |
| `pvcPieces` | 31 | — | Straight 3D pieces of the duct path: [{ a, b, L, vert }] |
| `pvcBends` | 44 | — | Bends: { ang (rounded to 15°), kind: 'h' \| 'v' } |
| `pvcBars` | 62 | — | Channels of ≤ 2 m on each straight piece: { bars, joints, cuts: lengths of the last piece of each run } |
| `pvcJointPts` | 76 | — | Connector positions along the path (3D points) for the model |
| `roundAt` | 91 | — | Round diameter of what a duct end connects to (a terminal, a spigot): mm, or null |
| `pvcSpec` | 105 | в | The specification rows of a PVC duct: [{ k, name, u, q }] |

### src/blocks/hvac/rect-fittings.js (910 строк)

Fittings of rectangular ducts as separate parts (type 'hvu', kinds rred, rrc, rjog, rbend, rtee, rcap, rflg): a rectangular reducer (concentric or one-sided),…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `RF_KIND` | 35 | в | The names of the kinds of rectangular fittings |
| `isRF` | 45 | в | Whether the kind is one of the rectangular fittings |
| `num` | 56 | — | A positive size in whole millimetres, else the default |
| `rfSecA` | 58 | — | Section of the inlet of a part: { shape: 'rect', w, hh } or { shape: 'round', d } |
| `rfSecB` | 64 | — | Section of the outlet of a part (the second size of a reducer, the round of a rectangle–round one) |
| `rfSecBr` | 70 | — | Section of the branch of a tee: round Ø or rectangular W × H |
| `secW` | 76 | — | Width of a section across the run (Ø of a round one), mm |
| `secH` | 78 | — | Height of a section (Ø of a round one), mm |
| `sf` | 80 | — | Spigot fields of a section: round { d }, rectangular { d: w, shape: 'rect', w, hh } |
| `st` | 82 | — | The text of a section: «Ø160» or «400×200» |
| `rfShift` | 84 | — | Offset of the outlet axis against the inlet axis of a reducer: { y, z } by the one-sided flat (ecc) |
| `bendA` | 94 | — | Dimension of the elbow section in the plane of the turn (НЕВАТОМ «фасонная сторона» A), mm |
| `bendForm` | 96 | — | Form of a rectangular elbow: '' — with shelves (a mitred corner), 'rad' — with a radius, 'rrp' — even flow with the vanes |
| `bendR` | 98 | — | Inner radius R of an elbow, mm (0 with shelves): not under the catalogue minimum (120 for 90°, 290 for 45°); РРП — 150 / 300 by A |
| `bendH` | 105 | — | Shelf H1 / H2 of an elbow, mm: with shelves — not under 50 (a stored part without H keeps the old 100, new parts get 50 from rfDefaults); w… |
| `bendTh` | 113 | — | Turn angle of an elbow, radians |
| `bendLegs` | 118 | — | Legs of a rectangular elbow, mm: from the corner (the intersection of the axes) to the inlet and to the outlet end of the body |
| `bendPath` | 124 | — | Axis path of an elbow in the local frame: the points of the body from the inlet end to the outlet end (arc by chords for a radius) |
| `jogA` | 144 | — | Dimension of a jog in the plane of the offset (НЕВАТОМ «фасонная сторона» A): height for a vertical jog, width for a horizontal one |
| `isTap` | 146 | — | Whether the tee part is a tap (a wall tap of НЕВАТОМ: straight, «Сапог», collar), not a tee in the run |
| `tapSec` | 148 | — | Section of a tap: round (01–03 of the round taps) or the rectangular part section; H, A1 of a tap, mm |
| `tapH` | 154 | — | Tap height H (stub length from the main's wall), mm: from the round table or the rect minimum / entered value |
| `tapA1` | 159 | — | Tap width along the main A1, mm (not less than the catalogue minimum) |
| `tapR` | 162 | — | Tap bend radius R of the boot, mm (not less than the catalogue minimum) |
| `tapPath` | 164 | — | Axis path of a tap's stub from the wall of the main (the origin) to the spigot: straight out, to the side or up / down |
| `tapReach` | 178 | — | The reach of the foot of a «Сапог» along the main, mm: the radius R (≥ 150) or the bevel L (default — the height H); 0 for the others |
| `bootBody` | 187 | — | The body of a «Сапог» (НЕВАТОМ стр |
| `tapDm` | 221 | — | Diameter of the main duct of a collar tap, mm (the collar goes round it) |
| `rfLen` | 223 | — | Length of the body of the part along the run (the part between the stubs), mm |
| `rfInOff` | 249 | в | Distance from the point of the part to its inlet spigot (along −x), mm |
| `rfDim` | 253 | в | Body size in the local frame for the units' contract: [length, depth in the plan, height] |
| `outVec` | 265 | — | The direction (unit) and the position of the outlet of an elbow / jog in the local frame |
| `rfSpigotsL` | 272 | в | Spigots of a part in the local frame: { x, y, z, dir, d, shape?, w?, hh?, role, sys, n } |
| `ribbon` | 332 | — | A closed outline of a polyline thickened by hw on both sides, the corners mitred: [[x, y], …] |
| `rfPoly` | 352 | в | Outline of a part on the plan, a closed polygon in the local frame: [[x, y], …] |
| `rfLabel` | 430 | в | The label of a part: the name and the sections |
| `rfSpec` | 461 | в | The row of the specification: { k (key), name, u } |
| `rfMark` | 479 | в | The short text on the plan under the part |
| `rfAreas` | 481 | в | The ζ-sizing data of a part for the flow calculation: the areas of its sections, m², and the length, m |
| `rfDefaults` | 486 | в | Defaults of a new part of a kind (o — what the command remembers: sizes) |
| `rfRows` | 522 | в | Rows of the properties of a part: [[label, key, type, options?]] |
| `rfFlange` | 699 | в | A flange of a rectangular spigot: the bus rail (busJoint3) at the end of the stub, across the run |
| `stub` | 719 | — | A stub of a spigot from the base to the tip: a box (rectangular) or a tube (round), with its flange or bead |
| `rrpVanes` | 743 | — | The vanes of an even-flow elbow (РРП, НЕВАТОМ стр |
| `tapBuild` | 777 | — | 3D of a wall tap (НЕВАТОМ стр |
| `rfBuild` | 849 | в | 3D of a part in its local frame (the axis at z = 0): the body, the stubs, the flanges on the rectangular ends |

### src/blocks/hvac/rect-parts.js (59 строк)

The commands of the rectangular duct fittings (rect-fittings.js): a reducer, a rectangle–round reducer, a jog, an elbow, a tee / tap, a cap and the flange adap…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `defineTools: rred` | 13 | — | Переход прямоугольный |
| `defineTools: rrc` | 19 | — | Переход прямоугольник–круг |
| `defineTools: rjog` | 25 | — | Утка прямоугольная (смещение) |
| `defineTools: rbend` | 31 | — | Отвод прямоугольный 90°/45° |
| `defineTools: rtee` | 37 | — | Тройник / врезка прямоугольная |
| `defineTools: rcap` | 47 | — | Заглушка прямоугольная |
| `defineTools: rflg` | 53 | — | Адаптер-фланец патрубка машины |

### src/blocks/hvac/spec-hvac.js (30 строк)

Specification section of the hvac block: the «Вентиляция» table

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('hvac')` | 13 | — | порядок 80, «Вентиляция» |

### src/blocks/hvac/ved-hvac.js (55 строк)

Source of ведомостей «Вентиляция»: воздуховоды по системам и сечениям (registry blocks/spec/ved-model)

Объявлений верхнего уровня нет.

### src/blocks/hvac/vent-api.js (48 строк)

Writes into the key S.vent that the block `hvac` owns, as functions: other blocks call these instead of assigning S.vent themselves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ventSet` | 10 | э | S.vent = v: assigns this very object (agent 1, samples 1) |
| `ventCurSet` | 14 | э | S.vent.cur = id: the current system (shell 1) |
| `ventSystemsPush` | 18 | э | S.vent.systems.push(sys); returns the new length like push (agent 1, shell 1) |
| `ventSystemsSplice` | 22 | э | S.vent.systems.splice(start, del); returns the removed elements like splice (shell 1) |
| `ventOffSet` | 26 | э | S.vent.off = o: assigns this very object (shell 1) |
| `ventOffPut` | 30 | э | S.vent.off[key] = v (shell 1) |
| `ventOffDel` | 34 | э | delete S.vent.off[key]; returns the boolean like delete (shell 1) |
| `ventFlexMaxSet` | 38 | э | S.vent.flexMax = v (shell 1) |
| `ventVmaxSet` | 42 | э | S.vent.vmax = v (shell 1) |
| `ventVelColorSet` | 46 | в | Sets the plan colouring of the ducts by velocity against the recommended one (S.vent.velColor) |

### src/blocks/hvac/vent-links.js (633 строк)

Links of the ventilation risers of neighbouring levels through the slab (the common mechanism is blocks/building/slabs/level-links.js; here is what belongs to…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pz` | 47 | — | Height of a point of a duct: its own, else the height of the duct, mm |
| `round10` | 49 | — | Rounds to ten millimetres |
| `lvOf` | 51 | — | The level of the project by id |
| `ductVertEnds` | 57 | в | The vertical ends of a duct: [{ end: 'top' \| 'bottom', i (index of the point), z }] — an end of the path whose last run is vertical (the ne… |
| `shaftSys` | 70 | — | The system for the transition of a shaft channel: the first extract system, else the current one |
| `ventRiserEnd` | 79 | — | The provider of ventilation risers for the links (`rlinkProvider('vent')`): the end of the riser of ref { lv, id, ch?, end } as { x, y, z (… |
| `ventRiserEnds` | 116 | — | Every riser end of a level: [{ ref, x, y, z, kind, label, ...section }] — the top and the bottom of each channel of a shaft and the vertica… |
| `lvEntsOfLevel` | 137 | — | The elements of a level by id (S.ents for the open one) |
| `vlSec` | 143 | — | The section of a riser end as a duct has it: { shape, d, w, hh } |
| `sameSec` | 150 | — | Whether two sections are the same size |
| `halfH` | 154 | — | Half of the height of a section with the insulation, mm |
| `ventLinkClear` | 157 | — | Removes what a link has built (its ducts, parts and holes) and gives a shaft its own top back |
| `shiftVertical` | 169 | — | The one-millimetre shift of the plan point of a vertical run that the duct command makes (the plan keeps a direction) |
| `reducerFor` | 187 | — | The reducer between two sections on a horizontal run: { kind, part, flip } or { err } |
| `ventLinkBuild` | 219 | — | Builds (or rebuilds) what the link needs: the transition between the two risers, the reducer where their sections differ and the hole in th… |
| `failBuild` | 379 | — | Undoes what a failed build left (including the lowered top of a shaft) and returns the refusal |
| `rlinkPierceFor` | 386 | — | The hole in the slab of the upper level for the transition (a new one is tied to the link) |
| `ventLinkMake` | 400 | э | Links the riser end `a` (refs { lv, id, ch?, end }) to `b` and builds the transition (shell 1) |
| `ventLinkRemove` | 411 | э | Removes a link with everything it built (shell 1) |
| `ventLinkAuto` | 422 | э | Links the risers that stand in line (within the tolerance in the plan) on neighbouring levels: the top of each riser of a level to the bott… (samples 1, shell 1) |
| `ventLinksOf` | 439 | в | The link of the riser of an element on a level (any of its ends), or [] |
| `isRiser` | 443 | — | Whether the element is a riser the links know (a shaft or a duct with a vertical end) |
| `afterAdd(order 60)` | 447 | — | a new riser over or under a riser in line joins it at once (a transition off the axis is made only by the command) |
| `riserAt` | 459 | — | The riser end under a click on the open level: { ref, x, y, … } or null; `end` — the end that goes through the slab |
| `mkVentLink` | 471 | — | The command СОЕДИНИТЬСТОЯКИ: a riser of this level, then the nearest riser of the level above or below; Enter joins them |
| `defineTools: ventlink` | 547 | — | Связь вентиляционных стояков соседних этажей |
| `ventLinkPanel` | 558 | в | Properties of a riser for the panel: the links of the element and the buttons (`data-xa`): link with the level above / below, remove the li… |
| `ventLinkAction` | 573 | в | The panel buttons of a riser: 'vlup' / 'vldown' link its nearest end to the nearest riser of the level above / below, 'vldel:<id>' removes… |
| `ventLinkInfo` | 616 | в | Rows of the properties of a duct: the link of floors that it belongs to (a transition it was built by) or its vertical end is joined by |

### src/blocks/hvac/vent-shafts.js (872 строк)

Ventilation shafts: precast blocks, brick and modular shafts, ducts in boxes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `gvSheet` | 98 | — | Sheet thickness of a galvanised shaft, mm: by the larger channel side (СП 60.13330, прил |
| `gvSheetBySide` | 104 | — | Sheet thickness, mm, of a galvanised channel by its larger side; ≥ 0,8 when fire-rated |
| `gvJointRows` | 113 | — | Rows of the joints between sections of a galvanised channel with the perimeter P_ (m) and the given number of joints, as in a shaft: the bu… |
| `vsDefaults` | 143 | э | (shell 1) |
| `vsLayout` | 160 | — |  |
| `vshaftChannel` | 179 | в | The axis of channel i of a shaft in the plan and its section: { x, y, shape, d, w, hh } (a round steel channel — Ø, the others — the width… |
| `vsPoly` | 190 | — | The plan outline of a shaft (4 points, the body with the walls) at its place and turn: the cut and the picking of XT.vshaft |
| `XT.vshaft` | 199 | — |  |
| `mkVShaft` | 544 | — |  |
| `defineTools: vshaft` | 595 | — | Вентканал / шахта |
| `busJoint3` | 621 | в | The bus-rail joint of two rectangular sections, one drawing for rectangular ducts and shaft sections: two thin L-section flanges (1.5 mm, 2… |
| `buildGalv` | 728 | — | 3D of a galvanised shaft: shell of bent sheets, partitions, section joints, brackets, insulation, GKL box |
| `inlets3` | 786 | — |  |
| `galvSpec` | 818 | — | Specification of a galvanised sheet shaft |

### src/blocks/hvac/vent-terminals.js (260 строк)

Shaped ventilation devices: round ceiling diffuser (stepped cones), ceiling and wall grilles with angled louvres, supply valve with a round grille, air handlin…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vLathe` | 16 | — |  |
| `sizeOf` | 25 | — |  |
| `louvres` | 33 | — | Louvres between u0..u1 across, along a..b, in a frame; plane: 'ceil' (z down) or 'wall' (y towards the room) |
| `frame` | 42 | — |  |
| `initVentTerminals` | 250 | э | Registers the shaped models of the ventilation devices (shell 1) |
