# Указатель блока building — Строительные конструкции

Паспорт блока: `src/blocks/building/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/building/build-catalog.js (363 строк)

Catalogue for custom wall and lining types («Конструктор»): sheet boards, frame profiles, insulation, and the project library of the user's own materials / boa…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `BRK` | 159 | э | Brackets connecting a frame to the base wall (rigidity of linings and «наросты») (shell 1) |
| `MAT_CLS` | 198 | э | Classes for user materials (shell 1) |
| `lib` | 210 | э | (shell 1) |
| `boardsAll` | 220 | э | (shell 1) |
| `profsAll` | 221 | э | (shell 1) |
| `insAll` | 222 | э | (shell 1) |
| `matRho` | 223 | в |  |
| `registerLib` | 228 | э | User materials and boards become known to the wall machinery (colours, classes, sheet names) (shell 1) |
| `frameMaxH` | 236 | в | Max height of a frame: catalogue value for step 600 and one board per side, corrected for step and boards |
| `CTPL` | 243 | э | Ready-made stacks for the constructor (templates) (shell 1) |

### src/blocks/building/checks-building.js (348 строк)

Checks of the building block (docs/validation.js runs them): niches deeper than the wall, wall height and brackets, sheet joints, door leaves, openings in load…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wallsOverlapLen` | 33 | — | Length (mm) of the stretch two straight walls share when they lie one on another (axes within half the thinner wall, parallel, same heights… |
| `checkRule('wall-niches')` | 53 | — | порядок 20 |
| `checkRule('door-window')` | 90 | — | the walk over the visible elements (sweep 'ents'): one branch per element type, see the other checks-*.js for the rest |
| `checkRule('openings-overlap')` | 115 | — | two openings of one wall that overlap (the placing commands never do it; the properties and the grips can) |
| `checkRule('wall-on-wall')` | 139 | — | one wall on top of another: they run along one line and share a stretch longer than 50 mm |
| `checkRule('wall')` | 156 | — | порядок 50 |
| `checkRule('load')` | 263 | — | порядок 52 |
| `checkRule('reinf')` | 280 | — | порядок 54 |
| `checkRule('gbody')` | 294 | — | порядок 56 |
| `checkRule('struct-clash')` | 311 | — | порядок 76 |
| `checkRule('ceil-hangers')` | 312 | — | порядок 78 |
| `checkRule('hatches')` | 321 | — | порядок 80 |
| `checkRule('slab-passages')` | 322 | — | порядок 82 |
| `checkRule('opening')` | 325 | — | the walk over all elements (sweep 'misc'): the checklists of the opening, glass and the other types, see checks-electrical.js etc. |
| `checkRule('glass')` | 333 | — | порядок 93 |
| `checkRule('stairs')` | 342 | — | порядок 98 |

### src/blocks/building/doc-api.js (35 строк)

Writes into the keys of the document S that the block `building` owns (S.wtypes, S.curWt, S.ceil, S.x.screed, S.x.wbtn), as functions: other blocks call these…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wtypesSet` | 11 | э | S.wtypes = arr: assigns this very array (samples 1, shell 1) |
| `wtypesPush` | 15 | э | S.wtypes.push(t); returns the new length like push (shell 1) |
| `curWtSet` | 19 | э | S.curWt = id: the current wall type (samples 1, shell 1) |
| `wallBtnSet` | 23 | э | S.x.wbtn[k] = id: the wall type behind the button k ('ext' \| 'int' \| 'part') of the wall command; id '' — the type of the base set (shell 1) |
| `ceilSet` | 29 | э | S.ceil = h: the ceiling height, mm (samples 3, agent 1, shell 1) |
| `screedSet` | 33 | э | S.x.screed = v: the screed thickness, mm (samples 2, shell 1) |

### src/blocks/building/openings/curtain-walls.js (1085 строк)

Aluminium glazing (витражи): stick curtain walls (стоечно-ригельные: стойки, ригели, прижимная планка, декоративная крышка) and frame systems (рамные витражи,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ALU_SYS` | 43 | э | (heating 1) |
| `aluDefaults` | 141 | в |  |
| `winAluCfg` | 167 | э | Window config of a new aluminium glazing; top — the shape of an arched one (its grid gets a transom on the springing line) (samples 3, commands 1) |
| `aluList` | 172 | — |  |
| `aluCell` | 185 | — |  |
| `aluModel` | 189 | — | Geometry of an aluminium glazing in the model coordinates of windows.js |
| `aluArch` | 329 | — | The arch of a curtain wall in the coordinates of its model: outlines of the opening, of the frame outside and inside, the springing line |
| `aluArchRows` | 342 | в | The rows of the grid with a transom on the springing line of the arch, as text («1510, 0»); '0' — no height under it |
| `aluArchFit` | 355 | в | The grid of a curtain wall that got an arched top: a transom on the springing line instead of the default rows (rows typed by the user are… |
| `aluHingeHigh` | 365 | — |  |
| `aluCloser` | 367 | — | Door closer size by leaf width (EN 1154) |
| `aluLeaves` | 369 | — | Leaves of a door cell: [{ x0, x1, hg }] (a double door splits in the middle, hinges outside) |
| `buildAlu3` | 384 | в |  |
| `drawAluPlan` | 586 | э | (view2d 1) |
| `aluKgm` | 630 | — |  |
| `aluSpec` | 631 | в |  |
| `aluChecks` | 859 | в |  |
| `aluPanel` | 934 | в |  |
| `defineTools: vitrage` | 1070 | — | Витраж алюминиевый |
| `defineTools: winarch` | 1075 | — | Окно арочное |
| `defineTools: vitrarch` | 1080 | — | Витраж арочный |

### src/blocks/building/openings/door-drawings.js (2886 строк)

Drawing set (A3) of a door, like the one of case furniture: general view with the plan section, the leaf with its filling and every milling on its edges, the f…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `THR_T` | 37 | в | Concealed thresholds: none, an automatic drop seal milled into the leaf bottom, a profile threshold on the floor |
| `SEAL_T` | 43 | в | Rabbet seals in the frame |
| `lockMill` | 132 | в | The lock record of a door: the entry door takes its own typical one where it has it |
| `doorBackset` | 136 | в | Backset of the handle axis from the free edge of the leaf, mm |
| `leafBuild` | 205 | — | Filling of the leaf by its kind: the layers through the thickness and the frame of bars inside |
| `hingeZs` | 255 | — | Heights of the hinges above the floor (the same rule as the 3D builder) |
| `r0` | 264 | — |  |
| `profWD` | 266 | — | Width of a profile across its run (s) and its depth (d), mm |
| `doorDrawModel` | 275 | э | All numbers of the drawings: the parts with sizes and cuts, the millings with their places, the hardware and the seal (furniture 1) |
| `sealCalc` | 528 | в | Rabbet seal of the door: contours, length with a reserve |
| `ddR` | 559 | — | A rectangle that may be given with a negative width or height (drawn towards the hinge edge) |
| `fmt0` | 562 | — |  |
| `poly` | 563 | — |  |
| `circ` | 567 | — |  |
| `note` | 570 | — |  |
| `pos` | 574 | — | Leader with a numbered circle |
| `skT` | 584 | — | Italic text of the sketch |
| `ddNum` | 588 | — | A size as written on drawings: decimal comma, no trailing zeros |
| `skArrow` | 593 | — | Open arrowhead (two strokes) at p pointing along ang |
| `skDim` | 605 | — | Dimension of the sketch between p1 and p2 (sheet mm), offset by off along the left normal of p1→p2 |
| `skLeader` | 653 | — | Leader with a shelf: from the point on the drawing to a text written over the shelf |
| `skCross` | 664 | — | Where a horizontal line d = const crosses a polygon given in (s, d): the s values |
| `doorTwins` | 678 | — | Number of identical doors in the project (the same configuration and size) — the «Кол-во» of the sketch |
| `doorCode` | 688 | — | Code of the door on the drawings and in the order |
| `sketchNotes` | 692 | — | Explanation lines of the sketch, in the order the factory reads them |
| `ddWrap` | 730 | — | Breaks a note into lines of at most n characters on spaces |
| `doorHand` | 743 | — | Opening hand seen from the swing side: «левое» when the hinges are on the left |
| `ddSketch` | 748 | — |  |
| `ddLeaf` | 1134 | — |  |
| `millText` | 1339 | — | Short text of a milling: size and place |
| `ddFrame` | 1372 | — |  |
| `ddTrim` | 1456 | — |  |
| `ddMills` | 1530 | — |  |
| `ddSpec` | 1723 | — |  |
| `ddMatKind` | 1804 | — | The material of a section by its name (GOST 2.306): steel — metal, wood — wood, boards and the rest — non-metal; a filling — no hatching |
| `ddFeatText` | 1812 | — | A feature of a blank as it is written in the list of the millings: a pocket w × h × depth, a hole Ø and depth |
| `ddTzData` | 1822 | — | The numbers of the set: the positions of the specification (the parts, then the hardware — the same numbers as the sheet «Уплотнитель и спе… |
| `ddBalloon` | 1945 | — | A position on a drawing (GOST 2.109): the dot on the part, the leader, the shelf with the number (5 mm) and the quantity under it |
| `ddBalloonCol` | 1957 | — | A column of balloons: sorted by the height of their parts so that the leaders do not cross, at least gap apart |
| `ddTzLeafView` | 1984 | — | The view of the leaf from the swing side: the hidden pockets of the edges, the holes, the axes, the heights from the bottom, the balloons,… |
| `ddTzSection` | 2078 | — | The section А–А of the door in plan at the axis of the handle: the frame, the casings, the leaf by its layers with the pocket of the lock a… |
| `ddTzIso` | 2347 | — | The isometry of the door (GOST 2.317, reduced: 1 along the axes) from its 3D: the visible lines and the balloons of the composition |
| `ddTzMain` | 2455 | — | Sheet 1 of the set (A3 upright, form 1): the leaf, the section А–А, the isometry with the balloons, the technical requirements |
| `ddTzNodes` | 2481 | — | Sheets of the nodes (A3 landscape, form 2a): up to four nodes a sheet, two by two, at 1:1 or 1:2 where they fit |
| `ddTzSpecRows` | 2501 | — | The specification of the door (GOST 2.106): documentation, parts, other items, materials — sheets A4 upright, form 2a |
| `ddTzMillRows` | 2530 | — | The rows of the list of the millings: every feature with its place (from the lower corner of the leaf seen from the swing side) |
| `ddTzTables` | 2544 | — | Tables split into A4 sheets: the first one under its heading, every next one from the top of the frame |
| `ddTzSet` | 2575 | — | The sheets of the technical task of the leaf: the drawing of the leaf with the isometry (A3 upright), the nodes (A3 landscape, up to four a… |
| `ddAssembly` | 2620 | — | Exploded scheme in a cabinet projection: s to the right, the depth across the wall up-right at half scale, z up |
| `doorSheets` | 2793 | э | Sheets of the door drawing set (the same dialog as the furniture drawings); every sheet knows its paper (`w`, `h`, mm) (furniture 1) |
| `ddInk` | 2870 | — | The ink of a drawing: every line black; a fill of colour — white (it still hides what is behind it in a scheme) or black where it was dark… |

### src/blocks/building/openings/door-hw.js (750 строк)

Shaped parts of an interior door in 3D: the leaf by its style (flat, panelled, ribbed, grooved, glazed with beads and a glazing grid, aluminium edges), hinges,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `LEAF_ST` | 18 | в |  |
| `HANDLE_SER` | 24 | в |  |
| `CLOSER_T` | 25 | в |  |
| `GLASS_K` | 26 | в |  |
| `GLASS_GRID` | 32 | в |  |
| `lo` | 49 | — |  |
| `hi` | 50 | — |  |
| `bx` | 52 | — | Box between two corner points in any order |
| `quad` | 63 | — | Two triangles both ways (no back-face holes): a flat quad in the leaf |
| `doorShade` | 70 | — | A slightly darker shade (grooves and recesses read as cuts) |
| `leafBody` | 77 | э | (view3d 1) |
| `leafPanels` | 136 | — | Panelled leaf: stiles and rails, recessed fields with a bevel on both faces |
| `leafGlass` | 192 | — | Glazed leaf: stiles and rails, glazing beads on both faces, a glazing grid |
| `hingeSet` | 243 | э | (view3d 1) |
| `rosette` | 331 | — | Rosette on the face: depth from the face df outwards (sg) |
| `lever` | 366 | — | Lever from the rosette towards the leaf middle (dir: hinge side direction) |
| `lockFit` | 388 | — | Cylinder or privacy fitting under the handle (zl) |
| `handleSet` | 445 | э | (view3d 1) |
| `stopSet` | 576 | э | (view3d 1) |
| `doorInner3` | 612 | э | Concealed parts of a door: the lock body in its mortise, the rabbet seal in the frame, an automatic drop threshold in the leaf bottom and t… (view3d 1) |
| `doorSeal3` | 657 | э | The rabbet seal of the frame round the leaves (stays with the frame) (view3d 1) |
| `closerArm` | 682 | — | The arm of the overhead closer at the angle a of the leaf, in the plan of the door: P — the spindle, E — the joint, B — the bracket of the… |
| `barAt` | 705 | — | The frame of a bar from A to B of the plan: x — along it (1 = its length: the second bar stretches a little near 110°), y — across, z — up |
| `closerSet` | 714 | э | Draws the overhead closer: the body on the leaf, the arm folded at the angle `open` (view3d 1) |

### src/blocks/building/openings/door-models.js (439 строк)

Manufacturer models of the hardware of an interior door (hinges, mortise locks, euro cylinders with a thumb-turn) placed by their data: which models serve the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `doorModelsOf` | 32 | в | The interior door models of a type ('doorhinge', 'doorlock', 'doorcyl') that serve the key of the choice of the door (HINGE_T / LOCK_T key;… |
| `pickOf` | 38 | — | The model of a list asked by id, else the default one (`def`), else the first one; null for an empty list |
| `doorHwPick` | 47 | — | The records of the hardware models of a door by its choice: { hinge, lock, cyl } (null where no model serves the choice, and for the entry… |
| `doorModelsReady` | 64 | в | Key for the 3D cache of the doors: how many door models are loaded (the door is rebuilt when a file arrives) |
| `axisVec` | 71 | — | A unit vector of the door (s, d, z) for an axis name of the data ('n', '-t', 'z' …) at a door edge whose `n` is ns |
| `placeOf` | 87 | — | The placement of a model in the door: { B: rows — the door vector of each model axis, O: the door point of the model origin `meta.door.o`,… |
| `doorCutsOf` | 114 | — | The cuts of a model (`meta.cut`) of one host ('leaf' \| 'frame') in the coordinates of the door, for MB.cuts: a box — by two corners (`open`… |
| `seatOf` | 178 | — | The seat of a concealed hinge between the leaf and the frame: the gap of the hinge between its cards in a closed door (`meta.kin.gap`, the… |
| `scissorPose` | 186 | — | The pose of a scissor by the angle `ph` of the arm «axis of link 1 — common axis» in the plane (x, z) of the model (see hingeKinOf) |
| `hingeKinOf` | 210 | — | The scissor of a concealed hinge (`meta.kin` with `type: 'scissor'`) in a door open by `a`° |
| `linkAt` | 243 | — | The map of the model points of link i of a scissor (`meta.kin.links[i].parts`) to the door at the pose q (hingeKinOf): the link turns round… |
| `slideOf` | 254 | — | How far a part of the lock (`meta.door.slide`) is moved in the model at the angle a of the leaf, mm |
| `hingeShift` | 264 | — | The shift [s, d] of the leaf on a scissor (leafRot adds it to the turn round the hinge edge): the axis of link 2 in the leaf goes where the… |
| `doorHwPlan` | 282 | в | The plan of the hardware models of one leaf: { hinge, lock, cyl } (each { rec, m, pl } or null), the cuts of the leaf and of the frame, and… |
| `partIds` | 373 | — | The part ids of a model minus the hidden ones |
| `doorHingesPut` | 383 | в | Draws the hinge models of a plan: the fixed parts into the frame builder `mb`, the moving parts (`meta.kin.moving`) turned to the closed do… |
| `doorLockPut` | 418 | в | Draws the lock and the cylinder of a plan: the lock into the leaf (the parts of `meta.door.frame` — the strike — into the frame builder), t… |

### src/blocks/building/openings/doors.js (542 строк)

Door configurator model (leaves, frames, hardware), entry doors

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HINGE_T` | 16 | в | door configurator |
| `HANDLE_T` | 22 | в |  |
| `LOCK_T` | 31 | в |  |
| `STOP_T` | 38 | в |  |
| `GLASS_T` | 39 | в |  |
| `DCOL` | 40 | в |  |
| `MCOL` | 50 | в |  |
| `defDoorCfg` | 60 | э | (samples 4, agent 1, commands 1, io 1) |
| `applyDoorMode` | 92 | э | (samples 4) |
| `doorModel` | 138 | э | (view2d 1, view3d 1) |
| `doorSeat` | 254 | — | Where the frame of a door sits across its wall: the depths of the build-ups in front of the frame (`a` — on the side the door opens to) and… |
| `ENTRY_GAP` | 267 | в | Clearances of a stepped (entry) leaf in the rabbet of a steel frame, mm: the lip back to the stop face (the seal contour is squeezed there)… |
| `frameRebate` | 275 | — | The rabbet of a frame from its section (frame points already shifted by the installation gap): the inner corner of the stop — the vertex be… |
| `leafStep` | 291 | — | A leaf thicker than the rabbet (steel entry leaf 80 in a rabbet 24): the lip (притвор) of the leaf lies in the rabbet, the body stands in t… |
| `leafOutline` | 315 | в | Plan section of a leaf, closed outline [[s, d], …] in door coordinates: a rectangle, or the step of the lip |
| `leafSpanAt` | 340 | в | Width of the leaf at a depth: the whole leaf in the lip, the body behind it |
| `leafFree` | 352 | в | The free edge of a leaf where the lock face plate stands (the body edge of a stepped leaf) and the middle depth of the lock there |
| `leafRot` | 362 | э | A point (s, d) of a leaf turned by its angle a° round the hinge edge; in 3D a leaf on concealed hinges also goes by the shift of their scis… (view2d 1, view3d 1) |
| `leafSize` | 370 | в |  |
| `setLeafSize` | 374 | в |  |
| `setTimeout0` | 382 | э | (electrical 1) |
| `defEntry` | 389 | в |  |
| `entryLeaf` | 402 | э | (view3d 1) |
| `entryFrame` | 511 | э | (view3d 1) |
| `frSteel` | 519 | в |  |
| `migrate.step(order 30)` | 537 | — |  |
| `migrate.step(order 61)` | 540 | — |  |

### src/blocks/building/openings/glass-3d.js (581 строк)

The 3D model of glass constructions (shower screens, glass partitions): glass with a polished edge, hinges (wall–glass, glass–glass at any angle, butt hinges o…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `g3Map` | 21 | — |  |
| `g3Off` | 26 | — |  |
| `g3WallSig` | 28 | в | A cheap signature of the walls: the bar and the profiles depend on where the walls are |
| `g3WallHit` | 39 | — | Distance from the plan point o along the unit direction d to the nearest wall face, or Infinity |
| `g3Prism` | 62 | — | A straight prism over a convex quad q (four [s, y] points counter-clockwise) from z0 to z1, faces as in mb.box |
| `g3Pane` | 81 | — | The glass slab with a darker polished edge band; fluted glass gets ribs on one face |
| `g3Flutes` | 92 | — |  |
| `g3Plates` | 101 | — | A clamping plate on both faces of the glass: s0..s1 × z0..z1, thickness th |
| `g3HingeLeaf` | 111 | — | A hinge leaf on a glass edge: the edge at s = e, the glass goes in the direction dir (±1) from it; zc — the centre |
| `g3HingeWall` | 129 | — | Wall–glass hinge: the leaf on the door, the barrel in the gap, the back plate on the wall plane at s = sw |
| `g3ClampWall` | 139 | — | A wall connector at a hole: an angle bracket on one face (glass leg + wall leg), a cover plate on the other |
| `g3ClampGlass` | 150 | — | A glass–glass connector leaf at a hole: from the hole to the edge and a little into the joint |
| `g3Bar` | 162 | — | The stabiliser bar from a clamp on the glass at (x, zc): to the nearest wall across the glass, else a brace at 45° to the wall the panel st… |
| `g3Handle` | 206 | — | A pull handle on two standoff posts at the holes z0 < z1, on both faces; one hole — a knob |
| `g3Slot` | 248 | — | A recessed finger pull at an edge cut-out |
| `g3Channel` | 258 | — | A channel profile along s0..s1 around the glass: zf — the plane the flanges end at, up = +1 the channel opens upwards (bottom profile), −1… |
| `g3ChannelV` | 286 | — | The same channel standing on a wall: the base at s = sb, the flanges run dir·h to the glass |
| `g3SealV` | 296 | — | A seal strip clipped on a vertical glass edge at s = e (the glass goes dir from it), lip mm into the gap |
| `buildGlass` | 303 | в |  |

### src/blocks/building/openings/glass-hw.js (681 строк)

Glass for bathrooms (shower screens and doors) and interior glass partitions: the catalogue (glass, systems, profiles, hinges, clamps, bars, seals, thresholds,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `GL_KIND` | 22 | в | Glass kinds |
| `GL_T` | 32 | в | Thickness, mm → what it is |
| `glassLam` | 40 | — |  |
| `glassKgM2` | 41 | в |  |
| `GL_SYS` | 43 | в |  |
| `GL_USE` | 47 | в |  |
| `GL_FIX` | 49 | в | How an edge of a panel is fixed |
| `GL_PROF` | 58 | в | Profile sizes: width across the glass × height, mm; groove depth |
| `GL_DOOR` | 64 | в |  |
| `GL_THR` | 87 | в |  |
| `GL_HANDLE` | 93 | э | (shell 1) |
| `GL_FIN` | 100 | в |  |
| `GL_FIN_COL` | 101 | в |  |
| `TEMP_MIN` | 104 | в |  |
| `TEMP_MIN_HOLES` | 105 | в |  |
| `holeRules` | 108 | — |  |
| `temperCheck` | 119 | — | Tempering check of a panel w×h with or without processing |
| `glassCfg` | 153 | в |  |
| `glassZ0` | 177 | — | Height of the glass bottom: floor mark + bottom gap / profile seat + threshold |
| `glassH` | 186 | — | Glass height (0 — to the ceiling: minus the bottom seat and the top channel / gap, so the glass goes in) |
| `wallTrim` | 194 | — | What the glass loses at a wall end: a clamp gap, or the depth of the wall channel it sits in |
| `glassPanels` | 203 | — | Panels of a glass run |
| `glassProfRun` | 317 | в | The run of a channel profile under or over a fixed pane: [s0, s1] in the frame of the pane, on its axis |
| `glassThrRun` | 330 | в | The run of a threshold under a pane (any kind: it runs under doors too): to the vertex at a corner of the run where there is a neighbour pa… |
| `glassProfLen` | 337 | — | The length of that profile to order: by the long side of each mitre |
| `glassCalc` | 345 | в | Hardware, processing and loads of a glass run |

### src/blocks/building/openings/glass-view.js (278 строк)

«Чертёж стекла» — the order drawing of a glass construction: the plan of the run, every panel with its size, the holes and cut-outs with their distances from t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `gvRu` | 15 | — |  |
| `gvMm` | 16 | — |  |
| `panelSvg` | 18 | — |  |
| `runSvg` | 57 | — |  |
| `openGlassView` | 90 | в |  |
| `renderGlassView` | 110 | — |  |
| `printGlass` | 138 | — |  |
| `glassSheets` | 174 | э | The drawing model and the sheets of the technical task of a glass construction: one sheet for every panel with holes or cut-outs (the other… (furniture 1) |

### src/blocks/building/openings/glass.js (495 строк)

Glass constructions as one element type `glass`: shower screens and doors (use 'shower') and interior glass partitions (use 'part'), each as a frameless system…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ceilOf` | 39 | — |  |
| `glassWallAt` | 41 | — | The wall at a plan point (the end of a glass run against a wall): { framed } or null |
| `glassCalcOf` | 54 | в |  |
| `glassChecks` | 56 | в | Checks for the Checks tab: [[lvl, msg]] |
| `TN.glass` | 57 | — | Стекло |
| `drawGlass` | 60 | — |  |
| `glassPanelHtml` | 177 | — |  |
| `XT.glass` | 314 | — |  |
| `glassFloorCut` | 421 | — | Floor layout: the line of a bottom profile or threshold is a joint the tiles are cut to |
| `mkGlass` | 440 | — |  |
| `defineTools: gshower` | 483 | — | Душевое ограждение из стекла: глухие панели и двери, ЦС или профильная система |
| `defineTools: gpart` | 489 | — | Стеклянная перегородка интерьерная: ЦС или профильная, двери, нащельники, уплотнители |

### src/blocks/building/openings/opening-panels.js (646 строк)

Properties panels of doors and windows (XT.door / XT.window panel and bind)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hwModelRow` | 53 | — | The row of the choice of a hardware model of an interior door (door-models.js): '' — the automatic one (`auto` names the rule), then the mo… |
| `doorPanel` | 57 | в |  |
| `winPanel` | 319 | в |  |
| `archPanel` | 485 | — | The group «Арка» of an arched PVC window: how it is divided, the place of the transom, the lengths and areas by the curve |
| `muntPanel` | 507 | — | The group «Раскладка (шпросы)» of a window and a curtain wall |
| `setPath` | 530 | — |  |
| `bindCfg` | 540 | э | (shell 1) |

### src/blocks/building/openings/opening-place.js (124 строк)

Placing a door, a window or an opening on a wall: the wall under a point, a free place beside the neighbours, and the re-hosting of an opening that is moved or…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OPENING_OFF_MSG` | 17 | в | The message of an opening that has no wall (or no free place) at the point it was moved or copied to |
| `OPENING_BUSY_MSG` | 19 | в | The message of an opening whose place on the wall is taken by another opening (or by another one of the same group) |
| `isWallOpening` | 21 | в | True for a door, a window or an opening (a hole in a wall) |
| `zSpan` | 23 | — | Height stretch of an opening above the floor: [sill, sill + h] |
| `neighbours` | 25 | — | Other openings of the same wall, except the ones whose ids are in `except` (an id, a Set of ids or null) |
| `openingsOverlap` | 30 | в | True when two openings of one wall overlap: their stretches along the wall and their heights both overlap by more than 0.5 mm |
| `openingBusy` | 37 | — | True when the opening o (host, t, w, sill, h) overlaps another opening of its wall (the ones in `except` do not count) |
| `openingSlot` | 41 | в | The free place for an opening o on the wall `host` nearest to the wished centre t; null when it does not fit anywhere |
| `wallUnder` | 60 | — | The straight wall nearest to the point p whose axis is no farther than its thickness + 100 mm (null — none) |
| `openingRehost` | 78 | в | The map hook of a door, a window and an opening: puts the copy `n` of `e` on the wall under the new centre f(centre) |
| `openingOff` | 98 | в | True when the copy n made by mapEnt cannot stand: it has no wall, or its place is taken (the openings in `except` are leaving) |
| `openingOffGroup` | 108 | в | The openings of a group (pairs [original, copy made by map]) that cannot stand, judged by the final places of the whole group: first every… |

### src/blocks/building/openings/opening-xt.js (304 строк)

XT.door and XT.window — the element types «door» and «window» in the registry of element types

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.door` | 132 | — |  |
| `winTopFields` | 220 | — | The fields of the top of a window: its shape, the rise of an arch and what follows from them; a window with a balcony door has a straight t… |
| `winTopSet` | 234 | — | The set hook of a window: the shape of the top, the rise, and the width and the height of an arched window — held inside the limits of the… |
| `winTopTake` | 252 | — | Writes the sizes of an arched window held inside its limits; when the arch does not fit under the top of the wall — a refusal in the log |
| `XT.window` | 270 | — |  |

### src/blocks/building/openings/opening-outline.js (452 строк)

The outline of an opening in a wall — one function for the empty opening («Проём») and for a window or a curtain wall with an arched top (the same keys of the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `OPSHAPE` | 12 | в | Shapes of an opening |
| `WIN_TOP` | 24 | в | Tops of a window: the straight one and the arches of the opening |
| `isArched` | 34 | э | True for an opening or a window with an arched top (finishes 1, hvac 1, shell 1, views 1) |
| `hasRise` | 36 | в | The arches whose rise is typed (a semicircular one takes half of the width) |
| `threeRadii` | 42 | — | Radii of a three-centred arch with the half-span a and the rise b (the classical construction: the perpendicular through the middle of the… |
| `threeArc` | 48 | — | Points of a three-centred arch from the right springing point to the left one, the springing line at z = 0. |
| `opOutline` | 74 | э | Outline of the opening in wall-local coordinates: x along the wall from −w/2 to +w/2 (centre at o.t), z from the floor (finishes 2, shell 1) |
| `parsePolyStr` | 208 | — | Points [x, z] of a typed outline «x,z; x,z …» |
| `isRectOutline` | 216 | э | True for an opening without an arch, a slope or rounded corners: its outline is its bounding box (finishes 2) |
| `archHold` | 230 | в | The sizes of an arched top inside their limits: the rise of a segmental, three-centred and elliptic arch — up to half of the width, of a po… |
| `archOf` | 274 | э | The arch of an opening or a window: the rise and the height of the straight part as drawn, the radii, the length of the curve (finishes 1) |
| `archLenOf` | 298 | в | Length of the curved part of an outline above the springing line zs, mm |
| `winTopTxt` | 311 | в | The top of an arched window in words: «арка полуциркульная R1250», «арка лучковая, стрела 300, R1067» |
| `areaXZ` | 320 | э | Area of a polygon [[x, z], …], mm² (without the sign) (finishes 2) |
| `perimXZ` | 322 | в | Perimeter of a closed polygon, mm |
| `rectXZ` | 328 | в | A rectangle as an outline |
| `boxXZ` | 335 | э | Bounding box of a polygon (finishes 1) |
| `clipHalfXZ` | 341 | в | The part of a polygon where nx·x + nz·z ≥ d (Sutherland–Hodgman; repeated points are dropped) |
| `clipBox` | 367 | э | The part of a polygon inside a rectangle { x0, x1, z0, z1 } (a missing side does not cut); [] — nothing left (finishes 2) |
| `inNormals` | 376 | — | Inward normals of the edges of a counter-clockwise polygon |
| `insetXZ` | 383 | э | A convex counter-clockwise outline moved inside by d (outside when d < 0); [] — nothing left (finishes 1) |
| `insetRun` | 404 | в | The vertices of a convex outline moved inside by d, one for one (a sweep of a section along the outline): the corner of the moved outline t… |
| `sideXZ` | 427 | э | The vertical side of a convex outline at its left (hi = false) or right (hi = true) end: { x, z0, z1 } (finishes 1) |
| `topAtXZ` | 434 | э | The upper edge of a convex outline over x (finishes 1) |
| `apexXZ` | 448 | э | The highest point of an outline (the middle one of several) (finishes 1) |

### src/blocks/building/openings/glazing-bars.js (211 строк)

Glazing bars of a window («раскладка», шпросы): a grid of bars in every glass, cut by the arch, and rays in the arched part with an inner arc

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MUNT_KIND` | 13 | в | Where the bars are |
| `MUNT_TOP` | 15 | в | What fills the arched part |
| `muntDefaults` | 20 | в | Settings of the bars: kind, w — visible width, nx × nz — fields of one glass (in an arched one — under the springing line), top — the arche… |
| `clipConvexXZ` | 35 | — | The part of a polygon inside a convex counter-clockwise outline |
| `rayOut` | 49 | — | Distance from c along the unit vector (dx, dz) to the convex outline |
| `rayAngles` | 65 | — | Angles of the rays, radians from the right horizon: n rays from ray0 to 180° − ray0, or evenly over the half-turn when ray0 is 0. |
| `muntLayout` | 80 | в | The bars of one glass |
| `muntMesh` | 191 | в | The bars in 3D: inside the glass unit — one layer between the panes, laid on — a bar on both faces |
| `platePoly` | 207 | в | A flat convex plate: the outline [[s, z], …] (counter-clockwise) between the depths d0 and d1 |
| `muntLen` | 211 | в | Total length of the bars, m |

### src/blocks/building/openings/opening-dims.js (70 строк)

Dimensions of an arched window or opening for a 3D view on a sheet (an elevation, a facade, a section): the width, the whole height, the height to the springin…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `seenAlong` | 12 | — | True when the wall of the opening is seen from the front by a view looking along the unit vector f |
| `archInView` | 19 | э | True when the opening stands in the depth of a section or an elevation and between its ends (views 1) |
| `archSheetDims` | 34 | э | The dimensions of an arched window or opening on the face of its wall that looks at the view (views 1) |

### src/blocks/building/openings/openings.js (646 строк)

Door openings without a door (проёмы): rectangular, arches (semicircular, segmental, elliptic, pointed), sloped or trapezoid tops and free polygons, with round…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `opDefaults` | 68 | э | (agent 1) |
| `opShapeName` | 86 | — |  |
| `isShaped` | 89 | — | True for an empty opening or a window whose outline is not a rectangle |
| `opArea` | 91 | э | Area of the opening, m² (real outline) (heating 1, hvac 1, shell 1) |
| `opReveal` | 96 | — | Perimeter of the opening except the bottom on the floor (= length of reveals), mm; and the curved part of it |
| `openingFills` | 115 | э | Parts of the bounding box of the opening that are wall again (above an arch, beside rounded corners…): polygons in wall-local (x, z), x mea… (views 1) |
| `openingCorners` | 151 | — | The corners of the bounding box of a shaped opening that are wall again, in pieces that a clip by a rectangle never tears apart: over the a… |
| `cornerPieces` | 181 | э | The corners over the arches of the openings of a wall inside the given rectangles (finishes 1) |
| `opChains` | 195 | — | Upper chain (right → left) and lower chain (left → right) of the outline, centred local x, z from the floor |
| `opFrame` | 225 | в | Frame of a shaped opening in a framed partition (centred local x, z): - runs: parts of the outline that are not on the lintel / sill line —… |
| `prismXZ` | 274 | э | Extrudes a polygon given in wall-local (x, z) across the wall thickness y0…y1 (for the 3D wall) (finishes 2, views 1) |
| `XT.opening` | 293 | — |  |
| `openingZLim` | 550 | в | The limit of the typed height `h` / the bottom `sill` of an opening (`XT.<type>.zLim` of an opening, a window, a door): the top (bottom + h… |
| `openingChecks` | 560 | в | Checks of openings: fits into the wall, arch rise vs. width, reveals on GKL |
| `mkPortal` | 580 | — |  |
| `defineTools: portal` | 640 | — | Проём (прямоугольный, арка, фигурный) |

### src/blocks/building/openings/window-3d.js (264 строк)

The 3D model of a window (XT.window.build3): the frame, the mullions and the transom, the sashes with the handles, hinges and insect screens, the glass units w…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `buildWin3` | 27 | в | The meshes of a window or a curtain wall in the world frame |

### src/blocks/building/openings/window-parts.js (406 строк)

Shaped parts of a PVC window, in the local frame of the window model (s — along the wall, d — across it, + into the room, z — up; see buildWin3 in view3d/build…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ID` | 19 | — |  |
| `profileRing` | 24 | в | A closed frame from a section with mitred corners (points [w, d]: w inwards, d — depth): the rectangle x0..x1 × z0..z1, or along the convex… |
| `winFrameRing` | 50 | в | The frame ring: two halves of depth (outside / inside colour), chamfers on both faces, the gasket at the rebate |
| `winSashRing` | 108 | в | The sash ring: proud of the frame towards the room, a rounded edge, the sloped glazing bead on the room side and gaskets on both sides of t… |
| `winFixedBead` | 184 | в | The glazing bead of a fixed field (in the frame opening) |
| `winBar` | 224 | в | A mullion (vertical, s0..s1 × z0..z1) or a transom (horizontal) with chamfered faces; topAt(s) — the top of a mullion that ends in an arch |
| `winHandle` | 251 | в | Window handle on the room face d of a sash at (s, z): a rounded rosette with a cap and the neck, the lever bent off the face and tapering,… |
| `winHinges` | 317 | в | Hinge covers on the room face of a sash: bottom hinge and top scissors at the hinge edge hx |
| `winSill` | 329 | в | Window sill under the frame: s0..s1 along the wall, from d0 (under the frame) to the nose at d1, top at z |
| `winDrip` | 366 | в | Steel drip outside: the plate goes under the frame at d0, slopes out to the face of the wall plus the overhang (d1, outwards is −d), bends… |

### src/blocks/building/openings/windows.js (361 строк)

Window configurator model

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WSYS` | 14 | э | window configurator (heating 1) |
| `WGLASS` | 24 | в |  |
| `WCOL` | 32 | в |  |
| `SASH_T` | 40 | в |  |
| `WPRE` | 41 | в |  |
| `SILL_M` | 67 | э | (view2d 1) |
| `SLOPE_T` | 72 | в |  |
| `defWinCfg` | 73 | э | (samples 4, agent 1, commands 1, io 1, shell 1) |
| `winDoorDefaults` | 94 | в | Balcony door in a window (балконный блок): the door goes down to the floor, the window part keeps its sill |
| `WDOOR_PANEL` | 97 | в |  |
| `winDoorToggle` | 99 | э | Turns the balcony door on / off keeping the window part where it is: the opening grows down to the floor (samples 1) |
| `WIN_ARCH_T` | 118 | в | The ways to divide an arched window |
| `winArchTr` | 123 | в | True when an arched window is divided by a transom at the springing line: chosen, or by default for a window with sashes |
| `winArchDn` | 131 | — | How far the axis of the transom is under the springing line, mm: typed, or enough for an arched light of ARCH_LIGHT_MIN; under a segmental… |
| `winArchModel` | 140 | — | The arched top in the model of a window (s along the wall from the start of the opening, z from the floor): the outline of the opening, of… |
| `winOpRects` | 156 | э | Rectangles of the opening in wall-local x, z (two for a balcony block: the door part and the window part) (finishes 1) |
| `wsys` | 169 | — |  |
| `wglass` | 170 | — |  |
| `winModel` | 171 | э | (view2d 1) |
| `winGlassOf` | 305 | в | The visible glass of a field: inside the frame of a fixed one, inside the sash of an opening one |
| `winBars` | 315 | в | The glazing bars of a field of a window (glazing-bars.js muntLayout); [] — none |
| `winArchChecks` | 327 | в | Checks of an arched window: height for the sashes under the transom, the straight side of an arched sash for its hinges |
| `hingeAtHigh` | 354 | э | (view2d 1) |
| `migrate.step(order 31)` | 356 | — |  |

### src/blocks/building/slabs/ceilings.js (1325 строк)

Ceilings: slab finish, Knauf frame ceilings (profile layout), stretch ceilings

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ceilSoundNotes` | 74 | в | Notes of the acoustic ceiling (ТН-ПОТОЛОК) for the checks: the ceiling space that must hold the plate and the profile, the hanger step of t… |
| `CEILK` | 93 | э | (commands 1) |
| `ceilTh` | 108 | э | Thickness of the plasterboard of a ceiling, mm: the sheet (12,5 or 9,5 by the property `sht`) × the layers (finishes 2, electrical 1) |
| `ceilPts` | 110 | — | Outline of the ceiling with rounded corners: rOut for convex corners, rIn for inner (concave) ones |
| `ceilBase` | 114 | — | The outline after shadow gaps along the walls and the worked corners (round / chamfer / notch) |
| `ceilOutline` | 118 | э | (finishes 2, hvac 1) |
| `ceilCut` | 124 | — | The cut outline (columns and shafts at the edges taken off, the ones inside as holes) costs a raster trace — 30–40 ms for the ceilings of t… |
| `ceilCurvedLen` | 148 | — | Curved part of the ceiling perimeter, m (bent profiles / flexible baguette): arcs of rounded and notched corners |
| `frameEdgesOf` | 155 | — | Frame edges of a ceiling (uncached): the cut outline's edges that lie on the boundary of a framed cutter |
| `ceilFrameEdges` | 209 | э | Edges of a ceiling that run along a cut-out with its own frame (a curtain niche): [{a, b, len, depth, kind, cu (id of the cutter), inw (uni… (finishes 2) |
| `ceilJoins` | 223 | — | Transition lines (ПЕРЕХОД) of a ceiling with the parts that run through a cut-out with a frame taken off: [{a, b, kind}] |
| `ceilRot` | 261 | — |  |
| `polyHits` | 267 | — | Intervals [x0, x1] of the line at y inside the loops (even–odd: the outline and its holes) |
| `swapXY` | 280 | — |  |
| `hangClear` | 284 | — | The clear distance (mm) between the middles of a hanger and of a connector of the frame of the ceiling e, along the base profile: half of b… |
| `hangShift` | 298 | — | Moves the hangers of one base profile off the connectors |
| `ceilHangNote` | 330 | в | Remark of the check about the hangers of a frame ceiling left on connectors ('' — there are none): no free place within HANG_MOVE at the st… |
| `ceilLayout` | 344 | э | Layout of a ceiling: area, perimeter, sheet cells, profiles and hangers (electrical 1) |
| `drawCeilPlan` | 504 | — |  |
| `ceilCaption` | 559 | — | The two caption lines of a ceiling on the plan («Натяжной · матовое», «низ +2700»): text and screen point of each, the font; null when the… |
| `buildCeil3` | 578 | — |  |
| `clipRect` | 610 | — | Polygon (array points) clipped by an axis-aligned rectangle (Sutherland–Hodgman, the window is convex) |
| `ceilHanger` | 639 | — | The hanger of a frame ceiling by the gap: { gap (mm, from the web of the main profile to the slab), reach, kind: 'direct' \| 'clamp', rod } |
| `buildCeilParts3` | 646 | — |  |
| `ceilBoardQ` | 807 | — | Boards of a ceiling: area m², running length m, studs m (ПП 60/27 every 600 mm); the boards of curtain niches apart (nA, nL, nst) |
| `XT.ceil` | 831 | — |  |
| `stretchLights` | 1320 | — |  |

### src/blocks/building/slabs/floor-parts-ui.js (645 строк)

«Конструктор пола»: what the floor zone does with its parts (floor-parts.js) — the joints between the regions (kinds by the difference of heights and coverings…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `fpDeps` | 27 | в | Hands over the functions of the floor and the covering modules |
| `fpState` | 32 | э | The constructor session: the zone being edited, the selected region (number), the selected cut (index) (shell 1) |
| `fpFinish` | 36 | — | The kind of the covering of a region for the choice of a joint: the covering material, or the finishing layer when the covering is off |
| `fpInfo` | 50 | э | The regions of a zone as virtual zones, the joints between them with the kinds and the differences of heights (shell 1) |
| `fpWallNet` | 83 | — | Length of a wall edge of a region without the openings that are in it, mm |
| `fpDraw` | 108 | в | Draws the dividing lines of a zone (by the kind of the joint) and, while the zone is in the constructor, the numbers of the regions |
| `fpMeshes` | 175 | в | The joints of a zone in 3D: strips of the profiles (the metal of the profile), seams and sealant on the line between two regions, at the hi… |
| `fpSpec` | 209 | в | Specification rows of the joints and of the wall sealing of a zone (the coverings, the layers and the screed are put by the regions as zone… |
| `fpChecks` | 260 | в | The checks of the parts: a step between the regions without a transition profile, a line with a free end (the contour is not closed), a reg… |
| `fpPanelRows` | 300 | в | The summary of the parts for the properties of the zone (markup of a group of rows) with the button that opens the constructor |
| `fpZoneById` | 310 | — | The floor zone with the id, or undefined |
| `fpEdit` | 312 | — | Writes the parts of the zone (an undo step, a redraw), then refreshes the window |
| `fpSetOf` | 322 | — | The set (settings) of region n: created at the seed point on the first write |
| `fpAddCut` | 332 | — | Adds a drawn polyline as a cut of the zone |
| `mkFpDraw` | 351 | — | The drawing command of the constructor: PLINE with its own sink (every finished polyline is a cut of the zone and the command goes on with… |
| `mkFpPick` | 395 | — | The command that takes a point on the plan and gives it to `f` (the start of the layout, the choice of a region) |
| `fpSel` | 410 | — | A select of the constructor window as markup (data-fp = the field, the options escaped) |
| `fpNum` | 413 | — | A number input of the constructor window as markup (data-fp = the field) |
| `fpHtml` | 417 | — | The markup of the constructor window: the tools, the parts, the settings of the selected part, the joints, the walls, the checks |
| `fpChecksHtml` | 494 | — | The markup of the checks of the parts of a zone |
| `fpRender` | 499 | — | Redraws the window (after an edit) |
| `fpApply` | 506 | — | Applies a value of the window to the zone |
| `fpOpen` | 539 | э | Opens the constructor of a floor zone: the plan is fitted to the zone, the floating window and the drawing of the lines (shell 1) |
| `fpClose` | 614 | — | Closes the window of the constructor |
| `mkFloorParts` | 623 | в | The command ПОЛКОНСТР: opens the constructor of the selected floor zone, or of the zone under the click |

### src/blocks/building/slabs/floor-parts.js (532 строк)

Parts of a floor zone (floorz.parts, «Конструктор пола»): the dividing lines and closed outlines drawn inside a zone (polylines with arc segments, the same dat…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FP_JOINT` | 31 | в | Joint kinds of a dividing line |
| `fpJointNames` | 50 | э | Takes the names of the profile kinds from the table of the transitions of the openings (the single list of the program) (finishes 1) |
| `fpOn` | 55 | в | True when the zone has dividing lines |
| `fpCuts` | 58 | — | The cuts of a zone (a stored list, `[]` for a plain zone) |
| `fpFlat` | 65 | в | Flattens a polyline with bulges into points (an arc by a sag of FP_SAG) |
| `fpCutLen` | 97 | в | Length of a cut, mm (arcs by the flattened line) |
| `segDist` | 106 | — | Distance from a point to a segment and the parameter of the foot (0..1) |
| `segCross` | 114 | — | Proper crossing of two segments: the parameter on the first and the point, or null (parallel ones do not cross) |
| `fpPartition` | 135 | — | The planar partition of a polygon by lines |
| `fpBridge` | 325 | — | Joins a hole (clockwise) to the outer ring (counter-clockwise) by a bridge between the nearest pair of vertices that sees each other |
| `fpClean` | 350 | — | Drops the repeated and the collinear vertices of a ring (the bridge of an island is kept: its two copies are not neighbours) |
| `fpRegions` | 374 | э | The regions of a zone: the partition by its cuts with the settings (`parts.sets`) matched by the points inside, numbered from the lower left (shell 1) |
| `fpZone` | 435 | в | The virtual floor zone of a region: the zone's record with the outline of the region and the settings of its set (covering, layers, mark of… |
| `fpZones` | 449 | в | The virtual zones of a zone (null for a plain zone), cached by the zone record |
| `fpZoneAt` | 455 | в | The virtual zone under a point, or null |
| `fpKind` | 471 | в | The kind of a joint: the one set by hand, or by the difference of heights (a step needs a transition profile), of the coverings (different… |
| `fpJointName` | 484 | в | The profile name: the kind, the material of a profile (the metal), the way it is counted |
| `fpBars` | 492 | в | Number of bars of a profile of the length L (mm) by the bar length: the bars of 8% reserve for cuts, as the profiles of the finish (trims) |
| `fpMap` | 495 | в | Moves the zone's parts with a transform of points (copy, move, rotate, mirror): cuts and the seeds of the sets |
| `fpInner` | 511 | э | A point well inside a region (the centroid, or the middle of the widest horizontal chord when the centroid falls outside): the seed of the… |

### src/blocks/building/slabs/floors.js (1688 строк)

Floor build-up zones (slab → screed → levelling → covering), slopes, room contour detection

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `floorLayer` | 107 | э | A floor layer with its default thickness (samples 4) |
| `floorLayersOf` | 110 | э | (samples 4, agent 1, furniture 1) |
| `rayHitPoly` | 114 | — |  |
| `zoneDrains` | 130 | — | drains inside a floor zone: [{kind:'pt',c}\|{kind:'ln',a,b}] |
| `floorsState` | 158 | э | Mutable state of this module that other modules read or change (shell 1) |
| `zoneSurf` | 161 | э | (finishes 1) |
| `zoneStack` | 218 | — |  |
| `zoneLayerFns` | 232 | — | z-functions per layer: returns [{k,th,bot(x,y),top(x,y)}] |
| `floorZoneAt` | 259 | э | (heating 1, plumbing 1) |
| `floorAt` | 277 | э | The floor build-up at a point: { zone, ffl (finished floor), slabTop, above (layers over the screed), scr (screed thickness), base } where… (plumbing 5, heating 1, routing 1, shell 1) |
| `scrMinAll` | 293 | э | (electrical 2, plumbing 1) |
| `zoneTris` | 302 | — |  |
| `cutTris` | 361 | — | Triangles minus the outlines of what cuts the floor (convectors, columns, shafts, floor boxes, drains) |
| `boundaryRim` | 368 | — | Boundary edges [A, B] (points, the solid on the left) of an upward-facing triangulation, with T-junctions resolved |
| `rimPoints` | 420 | — | Points of an outline edge A→B: the vertices of the triangulation lying on it plus a uniform subdivision (so that the rim has no T-junctions) |
| `floorLayerGeom` | 438 | — | The plan geometry of the layers of a floor zone that are cut by the same cutters: the triangles of the zone minus the cutters, the rim alon… |
| `floorBuild` | 465 | — |  |
| `floorSound` | 544 | — | The soundproofing floor «ТН-ПОЛ Акустик Проф» of a zone (a ТЕХНОФЛОР plate under the screed): the row of the document's table (ΔLnw, total)… |
| `floorChecks` | 559 | э | The checks of a floor zone; a zone divided into parts gives the checks of each part (with its number) and those of the joints (plumbing 1) |
| `floorWallIntrusion` | 574 | — | How much of the outline of a floor zone lies in the bodies of the walls that cross its edge (the openings down to the floor are not bodies;… |
| `floorZoneBox` | 581 | — | Bounding box [x0, y0, x1, y1] of an outline |
| `floorNetArea` | 596 | — | The area of a floor zone without the bodies that stand on the floor, mm²: what the layers of the build-up really cover |
| `wallsSig` | 611 | — | Signature of the walls (and the openings in them) of the level: a change of any wall changes it |
| `floorsFollowWalls` | 631 | в | After an edit (the hook afterEdit, once per finished action, in the undo step of the edit): when the walls of the level changed, the zones… |
| `floorSrcOf` | 655 | э | The origin of a zone found from a room: { p: the point in the room, op: the mode of the openings, sig: signature of the outline } — what «О… (agent 1, furniture 1) |
| `floorSig` | 659 | — | Short signature of an outline: an edit of its vertices changes it (tells an outline found from the room from one edited by hand) |
| `floorFitToWalls` | 671 | — | Brings the outline of a floor zone to the faces of the walls: a zone made by «Заполнение» that has not been edited by hand finds its room a… |
| `floorChecks0` | 715 | — | The checks of one floor zone (the whole zone or a part of it as a virtual zone) |
| `roomLbl` | 789 | — | The caption of a room on the plan (name: finish; the pie and the levels): two lines, each with its font and screen point, placed at the cen… |
| `XT.floorz` | 812 | — |  |
| `floorCutKeys` | 1199 | — | Snap points of the dividing lines of a zone: the vertices and the middles of the sides |
| `floorCutPrims` | 1209 | — | Snap and trim primitives of the dividing lines (arcs by the flattened line) |
| `fpSetMat` | 1225 | э | Sets the covering of a part of a zone by the material (the finishing layer, the format, the pattern, the joint, the gap and the colour foll… (shell 1) |
| `mkFloorZ` | 1256 | — |  |
| `addFloorZ` | 1358 | э | Adds a floor zone with the outline `poly` (shell 1) |
| `roomAt` | 1376 | э | room contour from wall faces: flood fill on a 20 мм grid, contour, simplify, snap edges to wall faces (electrical 2, mep 2, drafting 1, furniture 1, heating 1, hvac 1, network 1) |
| `roomPolyAt` | 1386 | э | The outline of the room at p from the faces of the walls (the raster flood fill on a 20 mm grid, snapped to the faces) (commands 2, plumbing 1, shell 1, views 1) |
| `roomFloorPolyAt` | 1469 | э | The outline of the room at p for a floor: like roomPolyAt, but only the walls that stand on the floor close the room (a wall hanging over i… (agent 1, furniture 1) |
| `rasterLoop` | 1476 | — | The largest boundary loop of the filled cells F, simplified and snapped to the wall faces |
| `snapRasterLoop` | 1523 | — | A boundary loop of raster cells simplified, each edge moved onto the nearest parallel wall face and the corners rebuilt; null when nothing… |
| `wallsFootprint` | 1574 | э | Footprint of the building on this level: the outline along the outer faces of the walls (everything the outside cannot reach) (commands 1, network 1, plumbing 1) |
| `distToPoly` | 1641 | э | (plumbing 3, model 1) |
| `dpSimplify` | 1646 | — |  |
| `defineTools: floorz` | 1676 | — | Пол: пирог, стяжка, наливной, уклоны |
| `defineTools: floorparts` | 1682 | — | Конструктор пола: участки, покрытия, стыки и профили |

### src/blocks/building/slabs/level-links.js (399 строк)

Links of the risers of neighbouring levels (floors) through the slab: a riser of the lower level is joined to the riser of the upper one, in line (coaxial) or…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `RL_TOL` | 28 | э | The plan distance, mm, within which two risers of neighbouring levels count as one axis (hvac 1, mep 1) |
| `rlinks` | 34 | — | The list of the link records for reading: a document that has none is not changed by a read (an empty list that is not stored) |
| `rlinksW` | 38 | — | The list of the link records for writing (created on the first record) |
| `rlinkProvider` | 44 | э | Registers the provider of the risers of a system: fn(ref) → { x, y, z, shape, d, w, hh, ins, … } or null (hvac 1, mep 1) |
| `lvSortedAll` | 48 | — | The levels sorted from the lowest |
| `lvNeighbour` | 54 | э | The level just above (dir = 1) or below (dir = −1) the level id, or null (electrical 1, hvac 1, mep 1, plumbing 1) |
| `lvEntsOf` | 60 | э | The elements of a level by its id without switching to it (the open level — S.ents) (hvac 1, mep 1) |
| `lvFind` | 65 | э | An element of any level by id (hvac 1, mep 1, shell 1) |
| `lvPush` | 69 | э | Adds an element to any level (a new id if it has none); the caller calls changed() and pushUndo() (hvac 1, shell 1) |
| `lvErase` | 77 | э | Deletes the elements with the given ids from a level; returns how many went (hvac 1) |
| `lvLocalZ` | 90 | э | A height given in the coordinates of the level `from` as a height in the coordinates of the level `to` (hvac 1, mep 1) |
| `rlinkLevels` | 97 | э | The heights between the lower level and the upper one in the coordinates of the lower one: the underside of the slab between them, its top,… (hvac 1, plumbing 1) |
| `rlinkGet` | 106 | э | A link by id, or null (hvac 1) |
| `rlinkList` | 110 | э | The links of a system (all when sys is omitted) (hvac 1, mep 1, shell 1) |
| `rlinkAt` | 114 | э | The links that an element touches (its channel, when ch is given) (hvac 1) |
| `rlinkPeer` | 120 | — | The other end of a link as seen from the ref (lv, id, ch) |
| `rlinkEnd` | 125 | э | The end of a link resolved by the provider of its system: { …provider data, ref, lv (the level) } or null (hvac 1) |
| `rlinkAxial` | 134 | э | Whether two ends lie on one axis in the plan (within the tolerance) (hvac 1) |
| `rlinkAdd` | 141 | э | Adds a link of the lower riser `a` to the upper riser `b` (refs) (hvac 1, mep 1) |
| `rlinkDel` | 167 | э | Removes the record of a link (what the system built for it is removed by the system: `made`); returns it (hvac 1, mep 1) |
| `rlinkPlan` | 185 | э | Plans the path of a transition between two risers (hvac 1) |
| `rlPt3` | 260 | — | A point of a path: { x, y, z } |
| `rlinkPierce` | 266 | э | A hole in the slab of the upper level at a point for a transition of the given size, if there is none yet: round (Ø) or rectangular (w × h)… (hvac 1) |
| `rlinkMarks` | 292 | — | The marks of the links on the plan of the open level: a ring at the axis of the riser, an arrow up (↑) or down (↓) and the name of the leve… |
| `drawRlinkMarks` | 314 | в | Draws the marks of the links on the plan (called from drawLvOverlay) |
| `rlinkProblems` | 355 | — | Problems of the records: an element of a link is gone, the levels are not neighbours any more, the ends do not exist for the provider |
| `checkRule('level-links')` | 389 | — | порядок 83 |

### src/blocks/building/slabs/levels.js (606 строк)

Levels (floors of a building): current level, other levels in 3D, underlay on the plan, levels dialog

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `LV` | 27 | э | levels (этажи) (views 6, io 3, samples 3, electrical 2, hvac 2, mep 2, shell 1) |
| `lvCur` | 40 | э | The level being worked on: the open one, or the one swapped in by withLevel (3D of other levels, specs) (plumbing 8, hvac 6, mep 5, samples 4, electrical 3, commands 2, io 2, shell 2, views 2, heating 1, view3d 1) |
| `lvById` | 45 | э |  |
| `lvSorted` | 48 | — |  |
| `lvBelow` | 53 | в |  |
| `lvMulti` | 58 | — |  |
| `lvEnts` | 61 | — |  |
| `WLV` | 66 | э | run fn with another level swapped into S.ents (caches keyed by docVer are invalidated around) |
| `WLVKEEP` | 67 | э |  |
| `withLevel` | 69 | э | Runs fn with the entities of level id as the current ones (no history, no events) (electrical 1, io 1) |
| `withLevelView` | 92 | э | Like withLevel, but for looking only: fields that the code of the views fills in lazily (defaults, route caches) on the way are not left in… (views 1) |
| `levelsState` | 103 | э | Mutable state of this module that other modules read or change (samples 3, io 1) |
| `switchLevel` | 107 | э | (views 4, shell 1) |
| `lvMark` | 123 | э | (plumbing 1) |
| `addLevel` | 127 | э | Adds a level above the top one (o: n, z, h, top, slab, copyFrom — a level whose walls and columns are copied) and switches to it; returns t… (shell 1) |
| `delLevel` | 176 | — |  |
| `eachLevel` | 199 | — |  |
| `allEnts` | 202 | в |  |
| `lvShow3` | 213 | — |  |
| `lvEntById` | 223 | э | An element of another level by id (for the 3D of other levels) (view3d 1) |
| `lvShow3D` | 232 | э | After V3.lvMode changed: the objects of the levels are shown or hidden by the mode without building anything (mep 1) |
| `bus.on('libmodel')` | 260 | — |  |
| `lvSig3` | 268 | — | The signature of another level for its 3D: two hashes and the length of the text of its elements, of the levels, the layers, the wall types… |
| `sync3DLevels` | 279 | э | (view3d 1) |
| `lvUnderlay` | 344 | — |  |
| `drawLvUnderlay` | 361 | э | (view2d 1) |
| `drawLvOverlay` | 375 | э | (view2d 1) |
| `lvBtn` | 382 | — |  |
| `lvMenu` | 412 | — |  |
| `openLevels` | 457 | э | Opens the «Этажи» window (id lvlsdlg — «Раскладка» of the finishes block owns lvdlg): the table of floors with marks, heights and slab; «+… (shell 2) |
| `renderLevels` | 478 | — | Fills the floors table of the «Этажи» window and wires its fields and buttons |
| `specAllLevels` | 522 | э | multi-level spec: concatenate levels (wall joins stay within their level) (spec 1) |
| `defineTools: level` | 549 | — | Этажи: отметки, добавить, переключить |
| `stepLevel` | 565 | — | Switches to the neighbouring level: dir = +1 above, −1 below |
| `initLevels` | 574 | э | Floor switcher in the header (▼ name ▲) and PgUp / PgDn (shell 1) |
| `afterRestore` | 600 | — |  |

### src/blocks/building/slabs/plan-cutters.js (371 строк)

Что прорезает пол и потолок: внутрипольные конвекторы, напольные лючки и розетки, колонны, вентшахты, отверстия в плите

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CUTK` | 16 | э | Cut outlines by type and kind: CUTK['dev:flbox'] = (e, where) => [{x, y}] \| null (plumbing 3, routing 1) |
| `cutArea` | 17 | — |  |
| `cutHull` | 27 | — | Convex hull (CCW) of [x, y] points |
| `floorFinOf` | 49 | э | The property «Чистовой пол под элементом» of an element: null when its type has none (no hook `floorFin`) (shell 1) |
| `planCutters` | 65 | — | Outlines that cut the floor (where 'floor') or the ceiling ('ceil') of the current level: [{ e, poly: [{x,y}], q: [[x,y]] convex CCW, box:… |
| `cutHalf` | 108 | — | Part of the polygon on the left of a→b (keep) or on the right |
| `subtractConvex` | 128 | — | Polygon [[x,y]] minus a convex CCW polygon → list of polygons |
| `cutBoxOf` | 140 | — |  |
| `boxOverlap` | 153 | — |  |
| `cutPolys` | 155 | э | Polygons [[x,y]] with all cutters removed (cutters from planCutters) (finishes 1) |
| `cuttersIn` | 168 | в | Cutters that boxOverlap the zone polygon ({x,y} points) |
| `coverCuttersIn` | 174 | э | What cuts a floor covering: everything that cuts the floor, and what stands on the floor with no finish under it (where 'cover': a bath, a… (finishes 1) |
| `clipZone` | 178 | в | 2D: limits the following drawing to the zone minus the cutters (even–odd clip); call inside ctx.save() |
| `cutSimplify` | 196 | — |  |
| `rasterOutline` | 233 | в | Outer outline of the region where inside(x, y) is true, traced on a grid of st mm inside box [x0, y0, x1, y1]; each edge is snapped onto th… |
| `crossesEdge` | 322 | — | True when an edge of the outline a crosses an edge of the outline b (a wall that runs through a zone from side to side has no vertex inside… |
| `nearEdge` | 329 | — | True when a vertex of the outline b lies within 6 mm of an edge of the outline a |
| `segsOf` | 337 | — |  |
| `zoneMinusCutters` | 342 | в | A zone outline with the cutters that cross its edge taken out (columns at walls, shafts in corners): { pts, holes } — holes are the cutters… |

### src/blocks/building/slabs/railings.js (337 строк)

Railings as standalone elements (galleries, openings) and slab holes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.rail` | 23 | — |  |
| `offsetPolyline` | 116 | э | (electrical 2) |
| `railPosts` | 127 | — |  |
| `mkRail` | 137 | — |  |
| `slabOutline` | 184 | э | Outline of a slab as it is built: an edge that runs along the inner face of a wall is moved to the far face of that wall — the slab rests o… (commands 1, view3d 1) |
| `slabHoles` | 249 | э | All holes of a slab: openings (shole), the stairs of the level below, and the holes the risers and shafts make themselves (slab-pass.js) (view3d 1) |
| `slabRiserHoles` | 257 | в | Only the holes that the risers and shafts make themselves (for the plan symbol): [[{x,y}]] |
| `slabOpenings` | 271 | — | The openings (shole) that cut the slab: the ones of its level whose outline lies inside the outline of the slab; a free outline that crosse… |
| `slabArea` | 287 | в | Area of a slab without its openings, mm²: the drawn outline minus the openings (shole) that cut it — a circle, a rectangle, a free outline… |
| `slabHolesOwn` | 301 | — | Holes of a slab that are drawn as separate elements: openings (shole) and the stairs of the level below |
| `defineTools: rail` | 331 | — | Ограждение |

### src/blocks/building/slabs/roof.js (378 строк)

Roof — a visual element (no layers, no structure): over an outline (by points or the outline of the level's walls)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `roofRect` | 24 | — | Smallest rectangle around the points: centre c, long axis u, length L, width W |
| `roofBaseZ` | 63 | — | Default base height: the top of the walls of the level |
| `roofPlanes` | 72 | — | Roof planes in world coordinates: [{pts3: [[x,y,z]…], kind: 'slope' \| 'gable'}] plus the plan lines |
| `roofArea` | 174 | — | Area of the slopes, m² |
| `XT.roof` | 187 | — |  |
| `mkRoof` | 294 | — |  |
| `defineTools: roof` | 373 | — | Крыша (визуальная): двускатная, вальмовая, односкатная, плоская — по стенам этажа или по точкам |

### src/blocks/building/slabs/second-light.js (262 строк)

«Второй свет» (a double-height room)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lvAbove` | 21 | — | Level above lv (by elevation) or null |
| `lvArr` | 29 | э | Entities of a level (the swapped-in level keeps the current ones in WLVKEEP) |
| `wallRect` | 36 | — | Rectangle of a wall (axis a–b, thickness th), extended by `ext` at both ends |
| `slabPierce` | 49 | э | Cuts of a slab by the level below: [{pts (plan), why}] — footprints of walls reaching the slab top, and across each opening of such walls w… (view3d 1) |
| `slabCsgMeshes` | 96 | э | Slab mesh with holes and level-below cuts by CSG (z: 0…th, like the extruded slab) (view3d 1) |
| `lvWallH` | 136 | — | Height of the walls of a level (the most common one), or its floor-to-floor height less 300. |
| `secondLight` | 149 | э | Command «Второй свет» on the selected walls of the current level: they rise to the top of the walls of the level above, and the walls of th… (shell 2) |
| `ceilSlabTop` | 229 | э | Where a ceiling slab over the current level goes: its top (relative to the level floor) at the floor slab top of the level above (or the le… (commands 2) |
| `slabUnder` | 249 | э | The underside of the slab over a set of points, mm in the level's coordinates: the room height `S.ceil`, or lower where a ceiling slab of t… (electrical 2, plumbing 2, hvac 1) |

### src/blocks/building/slabs/slab-openings.js (834 строк)

Openings in slabs (penetrations) and checks of pipes passing through slabs

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sholeFree` | 35 | — | True for an opening of a free shape: a closed outline `pts` of three points or more (arc segments — the bulges `b`) |
| `freeGeo` | 47 | — | Derived geometry of an opening of a free shape |
| `polyCrossesSelf` | 77 | — | True when two edges of a closed polygon that are not neighbours cross (the ends of the edges are not counted) |
| `segInPoly` | 101 | — | Parameters 0…1 of the pieces of the segment a–b that lie inside the closed polygon q: [[t0, t1], …] |
| `polyInner` | 125 | — | A point inside a closed polygon: its centroid, or (a concave outline whose centroid is outside) the middle of the widest piece of the horiz… |
| `sholePoly` | 145 | э | Plan outline of a slab opening: the circle by 32 points, the turned rectangle, or the free outline with its arcs flattened (electrical 1) |
| `sholeArea` | 169 | в | Area of a slab opening, mm²: the circle and the rectangle by their sizes, the free outline exactly (with its arcs) |
| `sholeCen` | 180 | э | A point of the opening that lies inside it: the centre `p` of a round or a rectangular one, a point inside the free outline (it has no stor… |
| `sholeBad` | 185 | в | True when the free outline of the opening crosses itself (such an opening does not cut the slab) |
| `sholeM2` | 187 | — | Area of the opening as the text of the program, m² with two decimals: «1.25» |
| `sholeTag` | 189 | — | Size of the opening as text: «Ø110», «300×300», «свободной формы 1.25 м²» |
| `sholeNear` | 203 | э | True when the point p is at the opening within `tol` mm: closer to its centre than `tol` or half of its clear size (a round or a rectangula… |
| `sholeFits` | 219 | в | True when a thing of the given size centred at p passes through the opening: a circle of Ø `d` or a box `w × h` (a free outline: the point… |
| `sholeOutlineOf` | 239 | — | The free outline that repeats a round or a rectangular opening (the shape of an existing opening is switched to «Свободный контур»): the fo… |
| `slabHoleAt` | 256 | э | The opening under a point: `d` — the diameter of the thing that must pass (a round opening holds it whole) (commands 1) |
| `XT.shole` | 265 | — |  |
| `mkSHole` | 552 | — | The command «Отверстие в плите» |
| `sholeFromPline` | 679 | — | An opening of a free shape from a drawn polyline (closed by a straight segment when it was left open); null when it has fewer than three po… |
| `pipeSlabHits` | 700 | — | where does a pipe go into the slab? |
| `slabPassIssues` | 726 | в |  |
| `sholeFreeIssues` | 788 | — | Issues of an opening of a free shape: an outline that is not set, an outline that crosses itself (it does not cut the slab), an outline tha… |
| `defineTools: shole` | 828 | — | Отверстие в плите (проходка) |

### src/blocks/building/slabs/slab-xt.js (141 строк)

XT.slab — the element type «slab» (floor slab, ceiling slab) in the registry of element types: plan primitives, snap points, grips, mapping (move / rotate / mi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.slab` | 24 | — |  |
| `slabPassMarks` | 81 | — | Plan symbol of the holes that risers and shafts make in the slab: the dashed contour and a cross, like an opening (shole) |
| `slabPanel` | 103 | — | Properties panel of a slab (XT.slab.panel): the area without the openings (and what the openings take), the volume |
| `slabPanelAfter` | 114 | — | Button row of a slab under the properties table (XT.slab.panelAfter) |
| `bindSlabLine` | 118 | — | Binds the slab panel (XT.slab.bind): «outline from a polyline» |

### src/blocks/building/sound-checks.js (43 строк)

Checks of the soundproofing systems (sound-systems.js): sockets and switches in a soundproofed wall, pipes through it, the space of an acoustic ceiling

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wallSnd` | 16 | э | The soundproofing system of a wall (data of its type) or null (plumbing 1) |
| `checkRule('sound-socket')` | 19 | — | Sockets / switches with a box in a soundproofed wall: the acoustic box or a casing is needed |
| `checkRule('sound-ceil')` | 38 | — | Ceilings with acoustic plates: the space under the slab, the hanger step, the tested layers |

### src/blocks/building/sound-systems.js (164 строк)

Soundproofing systems of the manufacturer (task 14 of the roadmap) as DATA over the existing machinery: wall systems are templates of the wall-type constructor…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SND_SRC` | 16 | э | The source document of the systems (for the properties and the knowledge base) (shell 2) |
| `SND_PLATE` | 20 | в | Plate of stone wool ТЕХНОАКУСТИК / ТЕХНОФЛОР: 1200 × 600 mm, 0,72 m² (nav.tn.ru, pages of the products) |
| `frameStd` | 25 | — | Frame layer of the Стандарт systems: ПС profile, step 600, the plate of ТЕХНОАКУСТИК inside, free-standing |
| `sh` | 28 | — | One layer of sheathing of the board `b` |
| `SND_WALLS` | 34 | в | Wall systems |
| `SND_SCREED_MIN` | 111 | в | Minimum thickness of the reinforced cement-sand screed on the plate by the document (p |
| `SND_CEIL` | 117 | в | Ceiling systems «ТН-ПОТОЛОК Акустик Каркас» (p |
| `SND_HANG` | 122 | в | Allowed hanger step of the acoustic ceiling, mm (p |
| `SND_PP` | 124 | в | Depth of the ПП 60/27 profile of the frame ceiling, mm (the catalogue of the constructor) |
| `sndWallSys` | 132 | в | The system of a custom wall type: its data when the type carries `ac` and its layers are still the ones of the system (an edited stack no l… |
| `sndFloorRow` | 143 | в | The row of the floor table for a floor zone: exact plate and screed thickness (the screed is the computed mean) |
| `sndCeilInfo` | 152 | в | Rating line of a ceiling with `ac` for the properties and the spec: Rw / ΔLw hold for ONE layer of ГКЛ only |
| `sndWallLine` | 164 | — | One-line description of a wall system for the properties: «Rw 58 дБ · 62,5 мм (по документу)» |

### src/blocks/building/spec-building.js (610 строк)

Specification sections of the building block: the walls (types, GKL / Knauf layout, masonry, finishes, rounded corners), the openings (door and window buckets,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wallSpecArea` | 32 | э | Type, computed type, length (mm) and net area (m², without the openings) of a wall; shared with the finishes table (finishes 1) |
| `taperSpec` | 53 | — | The rows of a wedge wall / of a levelling build-up by the real geometry (ws3): the base — the volume of the wedge on top of the thickness o… |
| `collectBuilding` | 80 | — | One pass over the visible walls, doors and windows: the buckets of all base tables of the building |
| `winShapeSpec` | 389 | — | The rows of a window that a straight one without glazing bars does not have: the bent profile and bead, the units made by a template and th… |
| `specSection('constructions')` | 432 | — | порядок 10, «Конструкции» |
| `specSection('door-kit')` | 440 | — | порядок 20, «Комплектация дверей» |
| `specSection('window-kit')` | 445 | — | порядок 30, «Комплектация окон» |
| `specSection('knauf')` | 450 | — | порядок 50, «Материалы Кнауф (по расходу на 1 м² из техлиста С11)» |
| `specSection('masonry')` | 455 | — | порядок 60, «Кладка, бетон, штукатурка» |
| `specSection('bearing')` | 462 | — | positions of the tables that the element types fill through XT[type].spec (the rows come from the types themselves) |
| `specSection('ceilings')` | 463 | — | порядок 120, «Потолки» |
| `specSection('trims')` | 464 | — | порядок 130, «Переходные элементы» |
| `specSection('gkl-layout')` | 465 | — | порядок 140, «ГКЛ: раскрой и каркас (шт)» |
| `specSection('reinforcement')` | 466 | — | порядок 150, «Усиления» |
| `specSection('entry-doors')` | 467 | — | порядок 160, «Входные двери» |
| `customSpec` | 474 | — | Materials of a custom wall type per its area A (m²): boards (+5 %), screws by layer (outer 29 / inner 13 per m²), frame studs and tracks by… |

### src/blocks/building/stairs/stairs.js (1950 строк)

Stairs: geometry, solids, treads/finishes, railings on stairs, plan, checks, walls under stairs

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `RLT` | 52 | в |  |
| `stairDefaults` | 74 | э | (samples 3) |
| `stN` | 102 | — |  |
| `railsCfg` | 105 | — |  |
| `trOf` | 113 | — |  |
| `finOf` | 114 | — |  |
| `stairGeo` | 119 | — |  |
| `stairRails` | 320 | — | railing lines: handrail top through the nosings, posts and balusters on tread middles |
| `stairXF` | 419 | — |  |
| `stairOutlineW` | 433 | — |  |
| `stairHole` | 437 | в |  |
| `treadPolyFull` | 449 | — |  |
| `stairBuild` | 452 | — |  |
| `stairRailBuild` | 753 | — | railing on a stair: mounts |
| `stairUnderZ` | 965 | — | underside of the stair (for walls under it) in world plan coordinates |
| `stairDrawPlan` | 1002 | — |  |
| `stairDrawUpper` | 1116 | в |  |
| `stairWallsAlong` | 1127 | — |  |
| `stairChecks` | 1156 | в |  |
| `stairTreadOpts` | 1236 | — |  |
| `XT.stair` | 1239 | — |  |
| `mkStair` | 1599 | — |  |
| `railWallAt` | 1659 | — | Where a 3D point (rail level) is inside a wall: the wall, or null |
| `railWallJoin` | 1677 | — | Rail ends meeting a wall: an end inside a wall is cut back to the wall face, an end that stops short of a wall (≤ 150 мм along the rail) is… |
| `railBuild` | 1725 | в |  |
| `stairsOver` | 1838 | — | walls under a stair follow its underside; slab openings (проходки) — pipes may cross the slab only through them |
| `stairSig` | 1858 | в |  |
| `stairClampXF` | 1868 | в |  |
| `stairSplit` | 1899 | в |  |
| `defineTools: stair` | 1944 | — | Лестница |

### src/blocks/building/structure/gkl-bodies.js (436 строк)

Modelled GKL bodies: boxes, suspended fireplaces, niches

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `gbodyCalc` | 47 | в |  |
| `XT.gbody` | 109 | — |  |
| `gbodyLoad` | 387 | — |  |

### src/blocks/building/structure/reinforcement.js (1098 строк)

Reinforcement inside walls (steel tubes, OSB/plywood) and point loads with a simple verdict

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isTece` | 49 | — |  |
| `tubeName` | 51 | — | Display name of a tube size |
| `PANEL_M` | 56 | э | (commands 1) |
| `tubeSec` | 62 | в | Section of a tube size: { h, b, t } in mm (TECEprofil — from the model 9000000) |
| `tubeProps` | 71 | — |  |
| `reinfCavity` | 87 | в | The depth of the frame a reinforcement tube of the wall w stands in, mm: the frame band of its lining (wallLining — the tube stands in its… |
| `hostPt` | 96 | в |  |
| `isCons` | 108 | в |  |
| `teceJoints` | 115 | — | Joints of a TECEprofil tube with the other TECEprofil tubes of the same wall: { a: connecting angles [{ P, ey, ez }] in the wall frame (t,… |
| `topMass` | 147 | — |  |
| `XT.reinf` | 152 | — |  |
| `consTop` | 723 | — |  |
| `DYNK` | 739 | э | (commands 1) |
| `loadCheck` | 760 | э | (commands 1) |
| `XT.load` | 959 | — |  |

### src/blocks/building/structure/revision-hatches.js (896 строк)

Revision (access) hatches: frames, reach of hatches, which elements need access, hatch views and specification

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `htName` | 59 | — |  |
| `cladDepth` | 69 | — |  |
| `hatchFrame` | 84 | э | frame of the hatch: o (centre on the finished face, plan), u along, n outward; z0 bottom (wall) / surface (floor, ceiling) (finishes 1) |
| `hatchXF` | 129 | — |  |
| `hatchBuild` | 140 | — |  |
| `hatchAccessBox` | 294 | — |  |
| `inHatchReach` | 309 | — |  |
| `refPts` | 321 | — | Points (plan + height) of an element that a revision hatch must reach |
| `hatchReach` | 341 | — |  |
| `hatchesNear` | 350 | э | (plumbing 1) |
| `inGbody` | 354 | — |  |
| `needsAccess` | 361 | — | Why an element needs a service hatch (text) or null |
| `hatchIssues` | 380 | в |  |
| `hatchSpecRows` | 409 | — |  |
| `XT.rhatch` | 436 | — |  |
| `hatchPoly` | 670 | — |  |
| `hatchView` | 681 | — | default view: 3D box around the hatch with its parts exploded, shows what is behind |
| `hatchViewExtra` | 707 | э | (views 1) |
| `mkRHatch` | 725 | — |  |
| `addRH` | 837 | э | (plumbing 1) |
| `gbOps` | 844 | в |  |
| `hatchWallNiches` | 857 | в | Niches cut into a wall by revision hatches (part of wallNiches) |
| `hatchAxis` | 882 | э | Explode/preview axis of a revision hatch: along its normal (walls) or vertical (floor/ceiling) (shell 1) |
| `defineTools: rhatch` | 890 | — | Ревизионный люк |

### src/blocks/building/structure/solid-body.js (828 строк)

Universal solid bodies («Тело»): boxes, podiums, niches, fireplaces, columns casings, furniture-like built-ins

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SMAT` | 30 | э | Body materials (commands 1, shell 1) |
| `SINS` | 77 | э | Inserts (reinforcement inside a body) (shell 1) |
| `SFIN` | 86 | э | Finishes applied to faces (shell 1) |
| `SPTS` | 97 | э | Electrical points on faces (shell 1) |
| `solidEval` | 108 | э | The body as parts by material: { parts: [{ mat, P (polygons), ins }], faces: Map key → face } (shell 1) |
| `insideSolid` | 151 | — | Is a point inside a polygon solid (ray casting along +x with a tiny skew)? |
| `pointInPoly3` | 165 | — |  |
| `solidFaces` | 182 | э | Logical faces with their state: against a wall / floor / ceiling / another part (not finished, not clad) (shell 1) |
| `solidDefFin` | 207 | — |  |
| `faceFrame` | 216 | — | 2D frame of a face: u horizontal (or x for horizontal faces), v up / y |
| `face2D` | 220 | э | Face polygons in 2D (face frame), bbox in the frame (shell 1) |
| `clipArea` | 232 | — | Area of the part of convex polygon (2D) inside an axis-aligned rect |
| `faceLayout` | 263 | э | Layout of a face: sheets (framed materials) or tiles / panels (finish): cells of the grid with the covered area (shell 1) |
| `solidCalc` | 310 | э | All quantities of the body: per part, finishes, points, totals (shell 2) |
| `solidMiter` | 360 | — | 45° mitre of tiles / stone on the outer edges of a body: the length of the convex edges where two faces with a tile finish meet (e.g. the c… |
| `solidEdgeLen` | 365 | — | Length of the edges shared by the faces of the list (convexOnly: the outer edges only), mm |
| `solidFrameCfg` | 415 | — | Frame settings of a body: system and step of the studs (OSB — on a wooden frame by default) |
| `solidFrame` | 425 | — | Frame of one framed material of a body: studs on every clad face (vertical faces — vertical studs across the width, horizontal faces — ribs… |
| `solidSplitLen` | 454 | — | Length of the seams inside faces (one face split into polygons by the CSG), counted twice — as in perimeters |
| `planPolys` | 484 | — | Plan outline polygons: projections of the faces looking up (tops) and the vertical faces (edges) |
| `solidMaterialsName` | 498 | — |  |
| `solidFloorCut` | 503 | — | What a solid cuts out of the floor: the bottom faces of its parts that rest on the floor (no higher than WALL_FLOOR_REACH) |
| `XT.solid` | 514 | — |  |
| `solidMeshes` | 743 | — | Meshes of a body: faces coloured by finish; parts view adds inserts and frame lines |
| `newSolid` | 784 | э | New body from a plan polygon: one 'add' feature from z0 to z1 (commands 1, shell 1) |
| `addFeature` | 809 | э | Adds a feature (push/pull result) and returns it (shell 1) |
| `solidTouch` | 816 | э | (shell 1) |
| `solidInfo` | 820 | — | Summary for tests / panels |

### src/blocks/building/structure/steel-profiles.js (269 строк)

Catalogue of rolled and welded steel sections for columns and beams, timber and masonry presets, and section geometry

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `STEEL` | 12 | э | Families (commands 1) |
| `sizesOf` | 102 | э | (commands 1) |
| `steelSection` | 108 | э | Section of a steel profile: { outer, inner (hollow sections), b, h, kgm, perim (painted perimeter, mm), name } (commands 1) |
| `rootFillets` | 217 | — | Rounds the concave corners of a section (the roots of the flanges) with radius r |
| `rect` | 250 | — |  |
| `STFIRE` | 259 | в | Fire protection of steel |
| `BRICK_COL` | 266 | э | Masonry columns: sizes in bricks (250×120×65 + 10 mm joints) (commands 1) |
| `GLULAM_COL` | 268 | э | Glued laminated timber (ГОСТ 33080-2014 sizes in common use) (commands 1) |
| `GLULAM_BEAM` | 269 | э | (commands 1) |

### src/blocks/building/structure/struct-clash.js (142 строк)

Collisions of load-bearing structure (columns, beams) with openings (doors, windows, shaped openings), ventilation shafts and other columns

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `obstacleBox` | 19 | — | Plan footprint and height range of an element that a structural member must not intersect, or null |
| `overlap` | 40 | — | SAT overlap of two convex polygons (P points); returns the penetration depth, mm |
| `clashOf` | 62 | — | Clash of structural element s with element o: null or a message |
| `structClashes` | 74 | — | All clashes on the current level: [{ a, b, key, msg }] |
| `clashOfNew` | 88 | э | Placement check for commands: the first clash of a not yet added element with the model, or null (commands 1) |
| `openingClash` | 98 | — | Doors, windows and openings being placed: clash with existing structure, or null |
| `sigOf` | 107 | — |  |
| `structGuard` | 113 | — | Called by changed() before the change is accepted |
| `structClashIssues` | 138 | в | Model check: clashes left in the project (older files) |
| `guardChange` | 142 | — | → structGuard |

### src/blocks/building/structure/structure.js (697 строк)

Load-bearing structure: columns and beams

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `secOf` | 31 | — | Steel section of a column or beam (null for other materials) |
| `fireOff` | 36 | — |  |
| `syncSection` | 38 | — | Keeps w / d (column) or w / h (beam) in line with the chosen steel section or preset |
| `rebarKg` | 61 | — |  |
| `colPoly` | 63 | э | Plan footprint of the column, including fire protection cladding of steel (electrical 1) |
| `rebarLocal` | 78 | — |  |
| `placeOnCol` | 105 | э | (commands 1) |
| `XT.col` | 135 | — |  |
| `colName` | 353 | — |  |
| `drawSteelCol` | 359 | — |  |
| `buildSteelCol` | 411 | — |  |
| `steelSpec` | 450 | — | Specification rows of a steel column / beam: steel by mass, plates, anchors, fire protection |
| `XT.beam` | 491 | — |  |
| `beamName` | 671 | — |  |
| `beamMB` | 677 | — | Mesh builder in the beam frame: x across, y up from the section centre, z along the beam from a |
| `structSpan` | 685 | — | Height range { z0, z1 } of a column or beam: what the cutaway of the 3D view compares with the cut height (XT.<type>.cutSpan) |
| `structBox` | 690 | э | Plan footprint and height range of a structural element (for clash checks) (commands 1, hvac 1) |

### src/blocks/building/ved-building.js (226 строк)

Sources of ведомостей of the building block (registry blocks/spec/ved-model): экспликация помещений, ведомость проёмов (окна, двери), стены по типам, потолки,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `perim` | 24 | — | Perimeter of a polygon, m |
| `vedRoomRows` | 28 | э | Rooms of the project: one row per floor zone — shared by the explication and the finishes statement (finishes/ved-finishes) (finishes 1) |

### src/blocks/building/walls/frame-acts.js (240 строк)

What to say and what to offer about a clash of a route with the frame of a wall (frame-bodies.js frameClash): the text of the remark and the actions on the sid…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mmTxt` | 18 | — | A size in mm for a text: one decimal at most, the comma |
| `planWay` | 25 | э | The word for a way along the axis of a wall as it is seen on the plan (plumbing 1) |
| `wallShiftOf` | 31 | — | How far the wall must go across itself (along its normal, mm, signed) for the pipe of the clash h to get clear; null — a shift does not help |
| `widerType` | 47 | — | The type of the wall with the least wider profile that holds the pipe of the clash h: { t, name } or null |
| `baseAt` | 77 | — | The place of the masonry of a composite wall across it on the plan (a number along the normal), to keep it where it is |
| `wallShiftBy` | 93 | — | Moves the wall across itself with the walls joined to it (shiftWalls, the same as a change of the thickness does) |
| `wallTypeSet` | 121 | — | Gives the wall another type (a wider profile), its location line stays |
| `frameActs` | 135 | — | The actions of a clash on the side of the wall: «Сдвинуть стену / облицовку на N мм», «Профиль шире: ПС 75» |
| `frameClashText` | 165 | э | The text of a clash (plumbing 1) |
| `frameIssues` | 225 | э | The remarks about the clashes of an element (a pipe, a device, a duct…) with the frames of the walls, with the buttons of both sides: the e… (electrical 1, hvac 1, plumbing 1) |

### src/blocks/building/walls/frame-bodies.js (650 строк)

The bodies of the engineering routes (pipes, assemblies, risers, ducts, lines of air conditioners) and of the boxes in the wall against the frame of a framed w…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FRAME_GAP` | 36 | э | The clearance from a pipe with its insulation / corrugation to a profile, mm (the owner: «10 мм норм, можно вообще 2–3 мм»): `keep` — what… (plumbing 2) |
| `PIPE_WORD` | 50 | в | The words for a body that names none itself: nominative, accusative («сдвиньте …»), genitive («отходит от …») |
| `fbMemo` | 54 | — | Starts the memo of a new document version |
| `wallBodies` | 119 | — | The bodies of the routes near the wall w in its frame (x along the axis from w.a, y across it, z from the bottom of the wall) |
| `wallBodySig` | 171 | в | The part of the cache key of the 3D of the wall that follows the routes in it (XT.wall.k3): the screws of the bare sheets stand on the studs |
| `clipK` | 176 | — | The part [s0, s1] of the parameter of A–B where the coordinate k lies in [lo, hi]; null — nowhere |
| `at` | 186 | — | The coordinate k of the axis of the body b at the parameter s |
| `takes` | 191 | — | The place a body (up or across) takes along the wall in a band of the frame, with the clearance g round it |
| `liningHit` | 216 | — | The lining (wall-lining.js) whose frame the body reaches without being wholly inside it: { l, mm, s } or null |
| `boardHit` | 233 | — | How deep the body goes from the cavity into the boards of the wall, mm (its axis is inside the wall): { mm, s, r0, r1 } (r0…r1 — the room b… |
| `span` | 260 | — | The body of a stud along the wall: [x0, x1] |
| `hits` | 262 | — | Do two stretches along the wall overlap (a touch does not count) |
| `sheetJoints` | 264 | в | The joints of the sheets of all sides and layers: [the place along the wall, the place by the distance from the start of the row, counted f… |
| `underJoint` | 272 | в | Is the stud at x (its flange to +x) under the joint q of sheetJoints |
| `staysWhy` | 274 | — | Why a stud must stay where it is: '' — it may move |
| `fitStuds` | 292 | в | Fits the studs of a frame to the bodies of the routes: moves the ordinary ones, adds a stud where the pitch gets over the design one, repor… |
| `studHoles` | 515 | в | The holes the bodies along the wall make in the webs of the studs, and the bodies that may not go through them (put into `fit.clash`) |
| `frameClash` | 587 | э | The clashes of the routes with the frames of the walls of the level that the program does not solve itself, by the element of the route (electrical 1, hvac 1, plumbing 1) |
| `stayStuds` | 622 | э | The studs of a framed wall that never give way to a route (under a joint of the sheets, at the ends, at the openings, at the adjoining wall… (plumbing 2, electrical 1) |
| `studFitRow` | 640 | в | The remark about the fitted studs for the properties of the wall |

### src/blocks/building/walls/frame-parts.js (331 строк)

Parts of plasterboard frames from models: the sections of the profiles ПС / ПН / ПП / ПНП (models/src/building/profile, the generator extrudes the section to a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HANGER_H` | 33 | э | (views 1) |
| `detPut` | 44 | — | Builds a fastening or a connector of the frame (a hanger, a clamp, a crab, a rod) in three stages: `near` draws the model, `mid` — its silh… |
| `modelParts` | 63 | — | Parts of a model by their names, or null while the model is not loaded |
| `frameOf` | 68 | — | Frame of a part: the origin o, the unit axis `up` (z of the model) and x of the model along `ex` |
| `headPut` | 77 | — | Heads of screws and dowels: triangles without the feature lines (the lines of a head of 7 mm only blacken it), in the cell of detPut |
| `fastPut` | 83 | — | Puts the head of a fastener (`ln`, `anchor`, `nail` of gp-fasteners) at the point p, `up` — out of the surface; tag — name of the part |
| `nearestMark` | 88 | — | Nearest model of a table by the web width w |
| `frameModelsKey` | 95 | — | Cache key part of the frame drawings: which of the models are loaded (the drawing changes when one arrives) |
| `studPut` | 114 | э | Stud ПС: web on the plane x (flanges go to dir = ±1), across the cavity y0…y1 (web outer width = the inner width of the track), along z fro… (views 1) |
| `trackPut` | 129 | э | Track ПН: web on the plane z (up — flanges upwards from z, otherwise downwards), the cavity y0…y1 across (web outer width = y1 − y0), along… (views 1) |
| `ceilProfPut` | 141 | в | Ceiling profile ПП 60/27 along a line: web at z, flanges up, the axis at (x, y) → (x2, y2), tag — name of the part |
| `ceilTrackPut` | 155 | в | Edge track ПНП 28/27 of a ceiling in the frame of the edge (x along the edge, y into the room): the web stands on the wall (y = 0), the fla… |
| `legCut` | 161 | — | Triangles [a, b, c] cut by the plane z = h: the part below stays |
| `hangerShape` | 179 | — | The hanger bent to the size: w — between the legs (a wider one moves the legs apart, a narrower one squeezes the base), len — the length of… |
| `hangerPut` | 201 | э | Direct hanger (U), bent in place: the base lies on the plane of the fixing (the slab, the base wall) with its middle at o, the legs go from… (views 1) |
| `liningProfPut` | 244 | э | Lining profile ПП 60/27 standing in a cavity (the wall build-up sample): the web (60 wide along x, centre xc) lies on the plane y0, the fla… (views 1) |
| `liningTrackPut` | 252 | э | Lining track ПНП 28/27 on the floor: the web (28 wide across, centre yc) on the plane z, the flanges 27 mm up, along x from x0 to x1 (views 1) |
| `crabPut` | 264 | в | One-level connector «краб» (the drawing of ООО «Металлист») as it stands on the crossing of two ПП: the middle of the plate over the point… |
| `cross2Put` | 276 | в | Two-level connector of the frame П112 on the crossing of two ПП at (x, y): the plane of the joint of the profiles is z, the upper profile r… |
| `clampPut` | 293 | в | Hanger with a clamp for ПП 60×27 (the schemes of the table) on a rod: (x, y) — the axis of the rod, z — the web of the profile, (dx, dy) —… |
| `rodPut` | 308 | в | Rod Ø4 with an eye from the slab (the top of the eye at zTop) down through the wings of the clamp that stands on the web zWeb: the model gi… |
| `trackNailPut` | 323 | в | Dowel-nail of the edge track of a ceiling at the point p of the web, `n` — the unit vector from the wall into the room, tag — name of the p… |

### src/blocks/building/walls/frame-shift.js (186 строк)

The shift of the layout of a framed wall: the ordinary studs TOGETHER with the sheets go along the wall, the pipe stays (the decision of the owner of 2026-12-2…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `shiftNorm` | 18 | — | A shift within one sheet: more repeats the same layout |
| `layoutShiftSet` | 29 | в | The field «Сдвиг раскладки стоек и листов» of the wall (XT.wall.set): any number is brought to −600…600 mm, 0 takes the property away |
| `layoutMeasure` | 37 | — | What the search compares: the joints that are not on a stud, the narrowest strip, the widest bay, the sheets, the pieces that are cut |
| `shiftKey` | 61 | — | What the search depends on: the studs, the rows of the sheets, the openings of the wall and the bodies in it |
| `endStrip` | 74 | — | The narrower of the strips at the two ends of the rows of the sheets when the layout goes by s more (gkl-sheets.js surfPieces), without bui… |
| `stuck` | 89 | — | A clash of a stud the layout does not move: it stays the same whatever the shift is |
| `layoutShiftFor` | 99 | — | The least shift of the layout of the wall (from the one it has) with which every pipe of the wall passes between its studs: with the cleara… |
| `findShift` | 110 | — | The search of layoutShiftFor |
| `shiftPrice` | 150 | — | The price of a shift in words: the sheets and the pieces that are cut |
| `layoutShiftAct` | 164 | в | The second way out of a clash with a stud under a joint of the sheets: the button «Сдвинуть раскладку на N мм», or the reason why there is… |

### src/blocks/building/walls/frame-slide.js (139 строк)

The way of a thing that stands on the face of a framed wall (a block of sockets, a panel) off a stud that must stay (frame-bodies.js): how far it goes along th…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `slideSide` | 37 | э | The ways and the buttons of a clash for a thing on the face of the wall (the `side` of frameIssues, frame-acts.js) (electrical 1) |

### src/blocks/building/walls/gkl-sheets.js (131 строк)

GKL sheet layout and stock packing for partitions and ceilings

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SH_LEN` | 9 | в |  |
| `SH_W` | 10 | в |  |
| `SH_T` | 11 | в |  |
| `sheetLen` | 12 | в |  |
| `jointsAtOps` | 14 | в | The joints of a row of sheets (the first sheet is cut by `off`) nearer than 150 mm to an edge of an opening: how many |
| `chooseOff` | 20 | в |  |
| `surfPieces` | 34 | в |  |
| `pack1D` | 71 | в |  |
| `packSheets` | 85 | э | (shell 1) |
| `studStock` | 122 | в | Standard bar length for a stud of height h (STOCK_STD: 2750 / 3000 / 4000 / 4500); a taller wall takes the longest bar and is spliced (prof… |
| `gklSheetsState` | 128 | в | Mutable state of this module that other modules read or change |

### src/blocks/building/walls/profiles.js (195 строк)

Profiles (sections) for door/window frames, extensions and casings

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PK` | 13 | э | Convention: plan section of the LEFT jamb (finishes 1, shell 1) |
| `defaultProfiles` | 32 | э | (finishes 1, samples 1) |
| `profLibAdd` | 161 | э | Registers a library of read-only profiles ({id, kind, name, pts, an, group, …}); a profile id may then be used as `prof` of an element (finishes 2) |
| `profLibAll` | 165 | — | All profiles of the manufacturer libraries (of one kind when given) |
| `profLibFind` | 167 | э | Profiles of a library (by its key `lib`) whose name or id contains the text (case-insensitive, spaces and hyphens are ignored); an empty te… (finishes 1) |
| `profLibGet` | 176 | э | The library profile with this id, or undefined (shell 1) |
| `getProf` | 178 | э | The profile of a kind by id: the document's own, then a manufacturer library, then a built-in one, then the first of the kind (finishes 4, commands 1, furniture 1, hvac 1) |
| `profOpts` | 189 | э | Options [id, name, group?] of the profiles of a kind: the document's, then the library ones (with the group name as the third item) (finishes 2) |
| `profReady` | 193 | э | (shell 1) |
| `docDefaults.profiles` | 195 | — | → defaultProfiles |

### src/blocks/building/walls/wall-arc.js (175 строк)

Curved walls: a wall with `arc` — the sagitta (mm) of its axis, positive to the left of a→b (the side of the wall normal n)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `arcOf` | 12 | э | Arc of a curved wall (null for a straight one): centre C, radius R, start angle ta, direction dir, length L (commands 1, electrical 1, finishes 1, shell 1) |
| `arcPt` | 32 | э | World point of the bent frame: x along the axis arc (0…L), y across (to the left of the direction of travel) (commands 1, electrical 1, finishes 1, view2d 1) |
| `wArcTan` | 38 | э | Unit tangent (direction of travel a→b) at x (commands 1) |
| `arcLocal` | 43 | э | Local [x, y] of a world point (inverse of arcPt), x unwrapped around the start (commands 1, electrical 1) |
| `arcStep` | 51 | э | Step along the arc for faceting: ≤ 3° and ≤ 120 mm (view2d 1) |
| `arcBendPoly` | 55 | э | Local polygon densified along x, then bent to world coordinates (view2d 1) |
| `yRange` | 70 | — | y-range of a convex local polygon at x (null outside) |
| `arcPrism` | 92 | э | A prism over a convex local polygon bent onto the arc (3D, world coordinates; z0…z1 above the wall base zb): strips across the wall every f… (view3d 1, views 1) |
| `sagittaThrough` | 156 | э | Sagitta of the arc through a, b and a third point m (signed like `arc`); null when the points are in line (commands 1) |
| `sagittaOfR` | 172 | э | Sagitta for a radius R (the shorter arc), with the side of the bulge sgn (commands 1, shell 1) |

### src/blocks/building/walls/wall-autojoin.js (147 строк)

Walls join (L mitre / butt, T, X) only where their axis ends meet exactly

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `axisCross` | 21 | — | Crossing of the axis lines of two walls (null for parallel ones) |
| `autoJoinEnd` | 35 | э | Moves the end `k` ('a' \| 'b') of wall w onto the wall it touches (commands 1) |
| `autoJoinWalls` | 82 | — | Free ends of the given walls (or all walls) joined to their neighbours; returns the count |
| `autoJoinAfterEdit` | 95 | — | After every edit: free ends of the walls of the level that stop at another wall (drawn separately, moved by a grip, imported) are joined |
| `uiHooks.afterEdit` | 120 | — | after every edit: the ends are joined, then the heights of the walls are put in force (the level, the slab over a wall: slabs/wall-cap.js) |
| `joinWallsCmd` | 127 | э | Command «Состыковать стены»: the selected walls, or all walls of the level (shell 1) |
| `defineTools: joinwalls` | 137 | — |  |

### src/blocks/building/walls/wall-corners.js (346 строк)

Rounded wall corners

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rOf` | 11 | — |  |
| `wallCornerMods` | 14 | в | Rounding of the corners of wall w in its local frame (x along the wall from w.a, y to the left) |
| `applyCornerClips` | 89 | в | Clips a wall-local outline with the tangent half-planes of the outer fillets |
| `wallCornerArcs` | 109 | — | Length of the curved part of rounded wall corners of a wall (for the specification), mm |
| `wallCornerFrame` | 124 | в | Frame of a rounded outer corner of a framed partition, for the cavity whose centre is at local y = yc |
| `STRIP_W` | 172 | — | ---------- finishing of rounded outer corners ---------- Framed (Knauf) partitions: the sheets stop at the tangent points, the arc is close… |
| `cornerArcs` | 175 | э | Outer rounded corners of a wall in world coordinates: [{ end, own, C, R, no, nop, d, dp, T1, T2, phi, h }] (view2d 1, views 1) |
| `arcR` | 210 | э | Points of a concentric arc of radius r from the face of this wall (no) to the face of the other one (nop) (views 1) |
| `stripChords` | 212 | э | Chords of the GKL segment strips on radius ro (outer face of the layer): angles split into strips ≤ STRIP_W (view2d 1) |
| `plasterBand` | 219 | в | Plaster band over the strips: from the chords to the smooth radius R + tp, feathered onto both faces |
| `mortarFill` | 231 | э | Solid walls: chamfer cuts of the body (two chords through the arc midpoint at radius rb) and the mortar fill (view2d 1, views 1) |
| `polyA` | 243 | — | Polygon area of world points, mm² |
| `cornerFinishQty` | 249 | в | Quantities for the specification (wall with the smaller id of the pair): framed — strips (pcs, m²), plaster kg, serpyanka m; solid — mortar… |
| `wallFaceRounds` | 284 | э | The rounded faces at the ends of wall w, per side, for finishes that follow them: for each end (0 — at w.a, 1 — at w.b) and side (1 — A, th… (finishes 1) |

### src/blocks/building/walls/wall-current.js (70 строк)

The wall type new walls are drawn with: it follows the last type chosen anywhere — in the wall command, in its right-click menu, in the properties of a wall, i…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `setCurWt` | 18 | э | Makes type id the type for drawing (and remembers it) (shell 3, commands 1) |
| `lastWt` | 28 | — | The remembered type, if this project has it |
| `wtQuickMenu` | 42 | э | Quick list of wall types at a screen point (the [Тип] option of the wall command, «Другой тип…» of its bar) (commands 1) |
| `uiHooks.lastWt` | 64 | — | → lastWt |

### src/blocks/building/walls/wall-lining.js (141 строк)

Linings (облицовки) of a wall: a frame with boards that stands off its base (a masonry / concrete layer of the same wall, or the face of the wall next to the b…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isGapLayer` | 16 | — | Is a layer a free gap of a lining: air, no frame, some thickness |
| `wallLining` | 26 | в | The linings of the wall w: null when the type has none; else { gaps: [{ y0, y1 }], linings: [{ y0, y1, frame: { y0, y1 }, gap }] } — offset… |
| `wallFrameMid` | 72 | в | The offset across the wall of the middle of the frame of its lining (the plane where a reinforcement of the frame stands), mm; 0 when the w… |
| `wallBandPoly` | 86 | — | The plan outline of the band of the wall w between the offsets y0 < y1 across it (the outline of the wall cut by two lines parallel to its… |
| `wallLiningPolys` | 115 | э | The plan outlines of a wall with a lining for the clamps and the clashes: { gaps: [poly] (the free gaps), linings: [{ poly, frame }] (board… (plumbing 1) |

### src/blocks/building/walls/wall-niches.js (549 строк)

Niches in walls and partitions («Ниша», НИША): a recess pushed into a wall side — like push/pull of the converter: the outline on the face (two points along th…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wnDef` | 39 | — | Defaults of the next niche (also the options of the command) |
| `wnFrame` | 44 | — | Frame of a niche: its wall, the axes, the face and the corner points in the wall frame |
| `wnDepth` | 53 | — | Depth actually cut: not through the wall (at least 12.5 mm stay — the board of the other side) |
| `userWallNiches` | 57 | — | The niches of a wall in the form of wallNiches (walls.js): the wall is cut there, a framed wall is framed round it |
| `wnAreas` | 77 | — | Inner surfaces of a niche (mm²): back, reveals (2 sides, top, bottom), front edges (corner bead) |
| `wnFin` | 86 | — |  |
| `TN.wniche` | 95 | — | Ниша в стене |
| `XT.wniche` | 96 | — |  |
| `wnFurniture` | 395 | — | Built-in furniture in the size of a niche: a run along the back of the niche, the depth of the niche (the fronts flush with the wall face),… |
| `mkWallNiche` | 414 | — | Command НИША: two points on a wall side along the wall (in 3D — two corners), then the depth into the wall |
| `defineTools: wniche` | 543 | — | Ниша в стене или перегородке |

### src/blocks/building/walls/wall-passes.js (990 строк)

Holes that engineering routes make in the walls they pass (a duct, a pipe)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dot3` | 30 | — | Dot product of two 3D vectors |
| `unit3` | 32 | — | The 3D vector `v` scaled to unit length (a zero vector stays as it is) |
| `wallAxisHit` | 46 | э | Where the 3D segment A–B crosses the centre surface of wall `w` within its height: the axis a–b of a straight wall, the arc of a curved one… (plumbing 2, hvac 1) |
| `wallPassGeom` | 97 | э | The geometry of one pass: the frame of its channel and the wall there (hvac 1) |
| `passOutline` | 165 | э | The outline of a pass (or of what goes through it) in the plane across the axis: a circle of PASS_SEG points or a rectangle with its sides… (hvac 1) |
| `passRow` | 189 | — | The outline of a row of `n` round holes of the radius `r` standing by `pitch` along u (`vert` — along v), the bridges between them cut by a… |
| `passFacePt` | 240 | — | The point of the channel of pass `c` on a face of the wall: the point (u, v) of the section moved along the axis until it lies in the plane… |
| `passPlanPoly` | 251 | э | The plan symbol of a pass: the strip of the channel between the faces of the wall — a parallelogram whose long sides follow the axis and wh… (hvac 1) |
| `passSpan` | 268 | э | The box of the channel of a pass inside the wall in the frame of the wall at the pass: along the wall (x from the pass point) and by height… (hvac 1) |
| `passRing` | 294 | э | The filling of a pass inside the wall (mounting foam, a seal): the ring between the hole and what goes through it (hvac 1) |
| `allPasses` | 331 | — | All passes of the open level (pass geometries), collected once per document version from the types with XT[type].wallPass |
| `inOpening` | 354 | — | Is the pass inside a door, a window or an opening of its wall: nothing to cut there |
| `passReach` | 365 | — | Half of the length of the channel of pass `c` along its axis: from the centre surface past a face of the wall, mm |
| `wallPasses` | 372 | э | The passes that cut wall `w`: its own ones and those of the walls joined to it whose channel reaches into its body (a route through a corne… |
| `wallPassSig` | 418 | в | The key of the passes of wall `w` for the cache of its 3D model (XT.wall.k3): the model is rebuilt when a route that passes the wall moves,… |
| `wallPassCuts` | 444 | э | The channels of the passes of wall `w` as shaped cuts for mb.cuts (core/mesh.js, with `{ whole: true }`): an oblique prism along the axis o… (finishes 1, views 1) |
| `passShade` | 488 | — | A colour `k` times darker ('#rrggbb'): the wall of a hole reads as a cut, like the walls of the shaped cuts of core/mesh.js |
| `passFaceTris` | 503 | — | The triangles of a convex outline with one convex hole inside it (2D): the two outlines are zipped going round the hole — an edge of the ho… |
| `passPrism` | 561 | в | A piece of the body of a wall (a prism of the convex outline `poly` from z0 to z1, as prismL draws it) with the channels of the passes cut… |
| `holeGroups` | 610 | — | The holes of a face that stand over one another, directly or through a third one: every group takes one strip (faceStrips) |
| `stripClash` | 628 | — | A strip is divided by height only: two holes side by side may come into one group through a third one over or under both of them, and no di… |
| `faceStrips` | 655 | — | The strips of a face: from the bottom to the top, side by side; a strip holds one hole or several ones standing one above another (then it… |
| `stripTris` | 686 | — | Triangles (along the face, height) of the strips of a face with their holes (faceStrips) |
| `passRowTris` | 722 | — | The hole of a row of niches on a face: the rectangle round it (its points stand over the points of the hole) and the triangles between them |
| `passClear` | 776 | — | Does the box of a channel stand clear of the box of a piece of a wall (beside it, over it, under it) |
| `passTube` | 801 | — | One channel against a piece of a wall (passPrism): the two rings of its outline on the side faces it enters and leaves by |
| `passPrismDraw` | 904 | — | Draws a piece of a wall with the holes of its channels (the faces `F` with their holes, the rings `tubes`): see passPrism |

### src/blocks/building/walls/wall-tie.js (89 строк)

How a wall meets the slabs

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rayHitsWall` | 16 | — | Does a ray from p along d hit any other wall axis (thickness-aware) within maxD? |
| `wallIsOuter` | 32 | — | Is the wall on the outer contour of its level (one face sees no other wall)? |
| `wallTie` | 61 | в | Extra wall height below the finished floor and above the wall top in the 3D model: {below, above} (mm, ≥ 0) |

### src/blocks/building/walls/wall-types.js (845 строк)

Wall types: Knauf systems and layered walls, materials, finishes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SHEETS` | 14 | э | wall types: Knauf systems & layered walls (shell 2, view2d 1, view3d 1, views 1) |
| `FIRE` | 20 | — |  |
| `KN` | 23 | э | Technical data: KNAUF technical sheet C11 (02/2025) — consumption per 1 m², Rw ranges, EI, mass; max heights for С111 per profile from KNAU… (shell 2, views 1) |
| `MATS` | 100 | э | (views 2, shell 1, view3d 1) |
| `RAL` | 114 | э | (finishes 2, shell 1) |
| `FIN` | 134 | э | (finishes 2, shell 1) |
| `defFin` | 141 | э | (io 2, commands 1, shell 1) |
| `tcache` | 142 | э | (shell 1) |
| `computeType` | 143 | э | (samples 4, io 3, plumbing 3, shell 3, agent 2, electrical 2, hvac 2, view3d 2, views 2, commands 1, finishes 1, heating 1, network 1, view2d 1) |
| `fmc` | 225 | — | A number of a name: one decimal, a comma |
| `matShort` | 227 | — | The short name of a material for the auto name of a wall type |
| `isMasonryCls` | 230 | э | Is a layer class the masonry / concrete of a wall (its base — «основа»): aerated concrete, brick, ПГП, blocks, concrete (shell 1) |
| `wallTypeName` | 241 | — | The auto name of a wall type (rule of the owner, 2026-12-18): the full outer thickness first, then the build-up — «Стена 200 — газобетон 18… |
| `knName` | 308 | э | The auto name of a Knauf type (kept for the callers of the former name; the same as wallTypeName) (shell 1) |
| `syncTypeNames` | 326 | в | Renames the wall types whose name is automatic (`t.auto === true`) by their current build-up (wallTypeName); two equal names get « (2)», «… |
| `defaultWallTypes` | 344 | э | (samples 1) |
| `WALL_PRESETS` | 411 | э | The three buttons of the wall command (like the presets of Revit): the kind, the word of the button and the type of the base set behind it;… (shell 2, commands 1) |
| `presetType` | 422 | э | The type behind the button `k` of the wall command; a type of the base set that the project does not have yet (an old project) is added fro… (commands 1) |
| `presetLabel` | 435 | э | The caption of the button `k`: its word and the full thickness of its type («Наружная 400») (commands 1, shell 1) |
| `typeOf` | 441 | э | (electrical 4, plumbing 4, views 3, hvac 2, agent 1, finishes 1, heating 1, io 1, network 1, shell 1, view2d 1, view3d 1) |
| `findOrMakeType` | 442 | э | (io 2, shell 2) |
| `customLayers` | 459 | — | Layers of a custom («Конструктор») type in the common layer format of computeType: boards → cls 'gkl' (sheet layout, screws), frames → fram… |
| `boardWord` | 562 | — | The short word of a board for the name of a build-up: «ГКЛ», «ГКЛВ», «ГВЛ», «Аквапанель» |
| `BUILDUP_FREE_GAP` | 575 | э | The largest gap between the frame of a build-up and its base at which the frame is still fixed to the base, mm |
| `buildupFree` | 582 | э | Does the frame of a build-up with this gap to the base work as a partition: not fixed to the base (no hangers, no brackets), a stud frame h… |
| `buildupBrk` | 590 | в | The fixing of the frame of a build-up to its base by the gap between them: the direct hanger up to BUILDUP_FREE_GAP; no gap — the profile l… |
| `buildupStud` | 606 | э | The stud profile of a build-up that works as a partition, when its type asks for the ceiling profile (ПП 60/27 cannot stand without hangers… (shell 1) |
| `buildupSideOf` | 627 | — | One side of a composite wall read from the layers of that side, ordered from the face of the wall to the base: the boards, the frame, the g… |
| `wallBaseOf` | 669 | э | The base («основа») of a wall type of layers or of the constructor: its masonry / concrete layers (shell 1) |
| `buildupOf` | 691 | э | A composite wall type read from its layers: a base of masonry / concrete and a build-up («нарост») on a frame on the side А, the side Б or… (shell 1) |
| `buildupSide` | 709 | — | The layers of one build-up of the given full thickness, from the face of the wall to the base: `n` boards, the frame, the gap that is left… |
| `setBuildup` | 743 | э | Sets, changes or removes the build-up of a side of a wall type in place: the base and the other side stay (shell 1) |
| `knaufToCustom` | 760 | э | A custom type from a Knauf system type (to continue editing it freely) (shell 1) |
| `coreOf` | 780 | э | (electrical 1, plumbing 1) |
| `isFramedType` | 785 | э | Framed (dry) construction: a Knauf system or a custom type with a frame layer (electrical 2, plumbing 2, views 2) |
| `isKnauf` | 787 | э | (electrical 5, plumbing 2, commands 1, finishes 1, furniture 1, network 1, view2d 1) |
| `isRC` | 788 | э | (electrical 2, plumbing 2, view3d 1) |
| `cavityOf` | 789 | э | (commands 1) |
| `sheetLayers` | 795 | в |  |
| `docDefaults.wtypes` | 810 | — | → defaultWallTypes |
| `migrate.step(order 11)` | 812 | — | names by the full thickness (v59.238): the types of an old project whose name was automatic get the new name; the walls do not move |
| `migrate.step(order 10)` | 826 | — | migration of older projects: every wall has a type and finishes of both sides |

### src/blocks/building/walls/wall-xt.js (578 строк)

XT.wall — the element type «wall» in the registry of element types: plan primitives, picking, snap points, grips, mapping (move / rotate / mirror), plan drawin…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.wall` | 58 | — |  |
| `wallCoreSurf` | 565 | — | The 3D surface of the core layer of a wall type (core/surface.js): reinforced concrete — pores and seams of the pour, ceramic and silicate… |
| `wallCoreCol` | 571 | — | The colour (hex) of the core layer of a wall type: the one of the thickest layer (plasterboard sheet, insulation, the material) |

### src/blocks/building/walls/walls.js (2260 строк)

Walls: joins (L/T/X), location line, wall pieces and outlines, GKL frame, openings and niches

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rebuildW` | 79 | — |  |
| `byId` | 92 | э | (electrical 18, plumbing 8, shell 8, mep 7, views 6, furniture 5, hvac 5, view3d 5, finishes 4, drafting 2, commands 1, heating 1, routing 1) |
| `hosted` | 102 | э | (shell 2, heating 1, hvac 1, io 1) |
| `JMODES` | 108 | в | wall joins (L / T / X / multi), location line, real profiles, door-opening reinforcement (timber / steel UA / double stud) |
| `WLOC` | 121 | э | The location line of a wall — the six of Revit (Location Line), Russian names of Revit (shell 2, commands 1) |
| `WLOC_SHORT` | 130 | э | Short names of the location lines for the narrow places (the bar of the wall command, the prompt) (commands 1) |
| `RFK` | 138 | э | (shell 1) |
| `RFLIM` | 144 | э | (shell 1) |
| `coreRangeT` | 154 | э | The core (the bearing layer, «основа») of a wall type across its thickness, in the frame of the wall (y from the axis, + to the side А) |
| `locOffT` | 176 | э | (commands 1, shell 1, view3d 1) |
| `wEndDir` | 196 | — | Direction from the end `end` (0 — a, 1 — b) into the wall: along its axis, the tangent for a curved wall |
| `wBasis` | 205 | — |  |
| `lineX` | 211 | э | (commands 1, drafting 1, heating 1) |
| `joinsAll` | 220 | э | (finishes 2, view2d 1, views 1) |
| `endCut` | 282 | — |  |
| `wallPolyLocal` | 376 | — |  |
| `clipHP` | 399 | — |  |
| `clipX` | 414 | э | (view3d 1, views 1) |
| `clipY` | 419 | э | (views 1) |
| `xRangeAt` | 424 | — |  |
| `xLineAt` | 431 | — | The x range of an outline `lp` (wall-local) on the line y: where the line crosses its edges; null — it does not |
| `prismL` | 441 | э | (finishes 1, view3d 1, views 1) |
| `wallPieces` | 490 | э | (view3d 1, views 1) |
| `wallInfo` | 504 | э | (plumbing 14, finishes 12, electrical 5, furniture 4, samples 3, commands 2, hvac 2, view3d 2, agent 1, heating 1, io 1, network 1, shell 1, view2d 1, views 1) |
| `flipWall` | 542 | — | Flips a wall round its location line, as Revit does: the outer side (А) goes to the other side of the line, the line itself stays |
| `flipWalls` | 575 | — | Flips the walls of the list (flipWall each) and puts them on their location lines (syncWalls) |
| `flipSelWalls` | 592 | э | Flips the selected walls round their location lines (flipWalls: Revit — the arrows of a selected wall, the space bar with walls selected),… (shell 3) |
| `syncWalls` | 602 | э | (shell 5) |
| `shiftWalls` | 627 | в | Moves whole walls, the walls joined to them follow: a corner stays a corner (the crossing of the axes), a wall that ends on a moved one is… |
| `doorMass` | 676 | э | (shell 1) |
| `rfOf` | 680 | — |  |
| `rectSub` | 687 | э | rectangle minus holes → list of rectangles (wall-local x/z) (finishes 2, plumbing 2, view3d 1, views 1) |
| `wallOpeningNiches` | 708 | — | embedded objects that need a niche in a wall: flush panel, concealed bodies of mixers / shower sets |
| `nicheBands` | 867 | э | holes in a layer band [y0,y1] (wall-local y; side +1 = the +n face) (view3d 1, views 1) |
| `nicheHoles` | 880 | э | (view3d 1, views 1) |
| `fitted` | 892 | — | What is known of a stud fitted to a pipe (frame-bodies.js fitStuds): `mv` — its designed place, `add` — it is an added one, `by` — what it… |
| `gklWall` | 900 | э | The frame of a framed wall, its sheet layout and its stock: the studs and the tracks (wall-local x along the axis, z from the bottom), the… (plumbing 3, shell 2, views 2) |
| `gklLayout` | 918 | в | The frame of gklWall with the layout (the ordinary studs and the sheets together) moved along the wall; nothing is kept: the search of a sh… |
| `frameSwAt` | 1580 | — | The part of a build-up built of another profile than the type asks for (gklWall `free` with `sw`: the frame works as a partition, the ceili… |
| `profC` | 1586 | — |  |
| `profU` | 1599 | — |  |
| `bandXZ` | 1608 | — | Band along a CCW outline chain (x, z), offset outward by d: polygon for prismXZ |
| `gklFrame3D` | 1640 | э | The frame of a framed wall with its sheets as a 3D group: studs, tracks, brackets, reinforcement of the door openings, the sheets by the la… (shell 2, views 1) |
| `gklFaceGroup` | 1957 | в | The sheets of a plasterboard wall on a bare face (no finishing): the outer layer as thin sheets with the texture of its kind (grey / green… |
| `drawStudsPlan` | 2026 | э | drawBuildupPlan) — they are drawn as soon as the layers are readable, the studs only close up (view2d 1) |
| `shapeInfo` | 2146 | — | What opInfo tells of an arched window or opening: `outline` — [[x from the centre, z from the floor], …], counter-clockwise; `area` — of th… |
| `opInfo` | 2147 | э | (hvac 3, finishes 2, furniture 2, shell 2, heating 1, io 1, view2d 1) |
| `wallNiches` | 2203 | э | All niches/openings that cut the wall build-up: door/window openings and niches, plus revision hatches (view3d 1, views 1) |
| `userNiches` | 2207 | — | Niches drawn by the user (blocks/building/walls/wall-niches.js): cut to their depth, never through (12.5 mm stay) |
| `wallFrame` | 2227 | э | (view3d 1, views 1) |
| `migrate.step(order 89)` | 2243 | — | the core of a composite wall is its masonry alone (ws2, v59.241): a wall of an older project whose location line was counted by the former… |
| `migrate.step(order 90)` | 2253 | — | → syncWalls |
| `afterAdd(order 5)` | 2255 | — | a wall made by a tool gets the offset of its location line at once (not later, on the first edit of the panel, outside any undo step) |

### src/blocks/building/walls/zone-tools.js (300 строк)

Работа с границами полов и потолков: - контур помещения с заходом в проёмы (до грани стены, до середины проёма или насквозь; французские окна — как двери) и об…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `zSegsOf` | 28 | — |  |
| `boxOfPts` | 29 | — |  |
| `unionPolys` | 44 | — | Union of polygons as one outline (raster trace snapped back to their edges) |
| `edgeOpenings` | 49 | — | Openings (doors, portals, floor-level windows) on the edge of a polygon: side, rect from the face inwards |
| `zoneOutlineAt` | 79 | — | Room outline at p with the openings handled by mode (ZONE_OP) |
| `uiHooks.zoneOutlineAt` | 109 | — | → zoneOutlineAt |
| `uiHooks.zoneOps` | 110 | — | → ZONE_OP |
| `zoneAtPt` | 114 | — |  |
| `halfPoly` | 122 | — |  |
| `splitZone` | 149 | — | Splits zone z by the line a–b; returns the new zone or null |
| `mkZoneSplit` | 174 | — |  |
| `mergeZones` | 220 | — |  |
| `mkZoneMerge` | 250 | — |  |
| `defineTools: ztrans` | 290 | — | Переход: граница внутри пола или потолка, зона делится на две |
| `defineTools: zmerge` | 295 | — | Объединить полы или потолки в один, вместе с проёмами между ними |
