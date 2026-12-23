# Указатель блока plumbing — Сантехника

Паспорт блока: `src/blocks/plumbing/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/plumbing/appliances.js (1122 строк)

Household appliances on the water: washing machine (front, narrow, top-loading, a washer-dryer column, a dryer; the base graphics without a brand come from the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wmRec` | 37 | — | The base model (no brand) of the kind 'wmach' (washer) or 'dmach' (dryer) of the library: the default record or null |
| `wmPut` | 44 | — | Puts the base graphics of a machine (washer or dryer) into the mesh: the body stands on the clean floor z0, 20 mm off the wall, stretched t… |
| `wmNom` | 56 | — | Nominal size of a machine in cm for the specification: 600 × 610 → «60×60» |
| `wmWet` | 58 | — | True when the type of the machine takes water (washer, column), false for a dryer |
| `wmHot` | 60 | — | True when the hot water inlet is on (the property «Подвод воды»: only cold / cold + hot) |
| `wmDrySew` | 65 | — | True when the dryer (alone or in a column) drains the condensate into the sewer; otherwise into its container |
| `wmFree` | 74 | — | The free length (mm, up to 1500) beside the body of the machine e on the side sg (+1 — local x > 0, −1 — x < 0) along the wall before the f… |
| `wmOverOk` | 85 | — | True when the taps may stand over the machine e: a washer with water, not built under a worktop, low enough, nothing of furniture over its… |
| `wmSides0` | 92 | — | Resolves the property «Подводы» of the machine e: { tap: 'left' \| 'right' \| 'over', sew: 'left' \| 'right' } (auto — the side with more free… |
| `wmSides` | 103 | — | wmSides0 with a memo by the document version and the things the answer depends on |
| `wmSpots` | 116 | — | The connection points of a washer / dryer / drying cabinet e in its local frame: [{ s (system), d, x, z, n, role ('hvs', 'gvs', 'k', 'kc'),… |
| `wmShort` | 185 | в | The hose of a point: its length is 1.5 m by default (cfg.hose) |
| `wmBehind` | 192 | в | True when the world point w with the height z (from the clean floor) is in the projection of the body of the machine e on the wall: its wid… |
| `wmKey` | 202 | — | The local frame key of the sides of the machine for the 3D cache (the build depends on the free side) |
| `wmPanel` | 213 | — | The panel rows «Подводы» and «Длина шланга» of a machine that has connection points (none for a dryer with a container) |
| `wmSiphonRec` | 221 | — | The record of the built-in siphon of the machine outlets (library type wmsif: Alca APS6) or null |
| `wmSiphonOrigin` | 223 | — | The origin of the siphon model (the middle of its plate on the finished face fin, the axis of the nozzles) at the point q of the machine: t… |
| `wmSiphonEnd` | 228 | — | The end of the hose on the barb of the elbow of the built-in siphon [x, y, z] (local frame of the machine) for the point q, or null when th… |
| `wmHoses` | 236 | — | Hose solver data of the machine e: { jobs (the hoses to route), body (the solid of the machine), wall (the least finished face) }; the inle… |
| `wmBuildConn` | 320 | — | Draws the hoses, the taps and the trap of the machine e (local frame, y = 0 is the wall face); the hoses are routed by the solver: smooth,… |
| `boilerSize` | 692 | — | Body sizes of a storage heater by its volume and shape: { D or W×T, H } |
| `wheaterLine` | 830 | — | Line of the heater: current, cable, breaker |
| `defineTools: boiler` | 1097 | — | Водонагреватель накопительный: объём → размеры, группа безопасности |
| `defineTools: wheater` | 1102 | — | Водонагреватель проточный: мощность → расход, кабель и автомат |
| `defineTools: washer` | 1107 | — | Стиральная и сушильная машины (в т |
| `defineTools: drycab` | 1112 | — | Сушильный шкаф для одежды: слив конденсата, питание |
| `defineTools: towel` | 1117 | — | Полотенцесушитель водяной или электрический |

### src/blocks/plumbing/asm-sewer-mep.js (612 строк)

What the sewer POLO-KAL NG gives to the MEP mode (blocks/mep) besides its parts (asm-sewer.js): the fasteners set by hand — a clamp POLO-CLIP of the library at…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pkmPipe` | 27 | — | A pipe of the series for the functions of the auto route: { sser, d, sclip } |
| `pkmAt` | 29 | — | The point A moved along d by s |
| `pkmX` | 31 | — | The cross product of two 3D vectors |
| `pkmU` | 33 | — | A 3D vector of the unit length |
| `pkmInvVec` | 38 | — | The direction v of the level in the axes of the assembly (W — asmW) |
| `pkmIsClamp` | 44 | в | Is the part a fastener of this module |
| `pkmClampSeat` | 50 | — | Finds the surface of the clamp pt of the assembly e again and writes its fixing: the place on the pipe by prm.s, the direction to the neare… |
| `pkmClampAt` | 96 | э | A clamp on the pipe hostId of the assembly e at s mm from its end a (not yet in the assembly): the clamp of the series for the DN of the pi… |
| `pkmClampTurn` | 118 | в | Turns the clamp id of the assembly e about its pipe by deg degrees: the direction is then set by hand, the rod goes to the surface it meets |
| `pkmClampWall` | 132 | в | Moves the point of the clamp id on the wall to the point w (the axes of the assembly): the clamp looks to it; null — back to the nearest su… |
| `pkmSettle` | 143 | в | After the pipes of the assembly e changed: the clamps follow their pipes and find their surfaces again; the clamps of the deleted pipes go… |
| `pkmChains` | 149 | — | The straight chains of the pipes of the assembly: [[{ pt, s0 (the start of the pipe along the chain) }], …] — the pieces joined end to end… |
| `pkmClampOffer` | 182 | в | The clamps the manual asks for where there are none yet: along every straight chain of pipes the clamps stand evenly with the spacing not o… |
| `pkmItem` | 214 | — | The fixing of a clamp as an item of the auto route (pipeClampFix) in the axes of the assembly, for the 3D of the rod and its specification… |
| `pkmClampBuild` | 223 | в | The 3D of a clamp into the mesh builder (the axes of the assembly): the model POLO-CLIP with its rod; a ring while the file is not loaded |
| `pkmClampReady` | 234 | в | The readiness of the model of a clamp (the 3D is rebuilt when the file arrives) |
| `pkmClampSpec` | 236 | в | The specification row of a clamp: the row of the clamps of the auto route (sfitFixRows: «Poloplast POLO-KAL NG <art> …») |
| `pkmRodRows` | 241 | в | The rows of the rods, the hanger bolts and the anchors of all the clamps of the assembly e (the rods are cut together, as in the auto route) |
| `pkmFlow` | 245 | в | The flow in a piece of a pipe: it enters at the socket and leaves at the plain end (the socket looks against the flow): [from, to] port ids |
| `SEW_SLOPE_TOL` | 247 | в | What a piece may fall by less than the least slope (a fraction): the play of the fittings of the series, the same in the checks of the pipes |
| `pkmSlopeMin` | 249 | в | The least slope of a horizontal pipe of DN d: the rule 1/d of СП 30.13330.2020, 19.1 (sewSlopeMin — the same one the simulation takes) |
| `pkmCaption` | 251 | в | The caption of a piece of a pipe on the plan: «Ø110 · i 0,02» (the slope of a horizontal piece along the flow), «Ø110» for a vertical one |
| `pkmMm` | 260 | — | A number as a slope in mm per m |
| `pkmChecks` | 266 | в | The checks of a gravity sewer over the assembly e: a horizontal piece that rises by the flow (a back slope), a slope under the least one fo… |
| `pkmXPort` | 341 | в | The kind and the direction of a sewer port of another element the assembly docks with: a riser takes a plain end into its socket, a fixture… |
| `pkmFromAuto` | 365 | в | Fills the assembly a (new, its place is set) with the parts of the auto route — the pipes `pipes` of the series (sfitAsmParts): every piece… |
| `pkmPutItems` | 381 | э | Puts the items of a layout as parts of the assembly a: a fitting { rec, xf (model → level) } becomes a part 'lib', a piece { run: { a, z, l… |
| `pkmSeat` | 424 | э | Brings the parts of the assembly a laid out by pkmPutItems together as they are mounted: a fitting joined to another one directly is pushed… |
| `pkmFromAutoEnd` | 527 | — | The end of pkmFromAuto: the clamps of the auto route and the dockings |
| `pkmWallPasses` | 576 | в | The passes of the pipes of the assembly e through the walls of the level (the format of XT.wallPass, core/xt.js): one for every crossing of… |
| `pkmAxes` | 612 | в | The axes of a part for the plan and the bodies: a fastener has none |

### src/blocks/plumbing/fix-route-bodies.js (72 строк)

What a fixture really takes of the room for a pipe laid by a sketch («Собрать» of the MEP mode): FIXK[kind].routeBodies(e) → the format of the hook XT.<type>.r…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `frbRect` | 15 | — | The rectangle x0…x1, y0…y1 of the axes of the fixture e as a polygon of the plan |

### src/blocks/plumbing/asm-sewer-route.js (397 строк)

The description of the series POLO-KAL NG for the solver of the sketched routes (blocks/assembly/asm-route.js: «Собрать» of the MEP mode): which angles its elb…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pkrRecs` | 49 | — | The records of a fitting kind of the series as [{ m, dn }] |
| `pkrItem` | 52 | — | The part of the assembly for a record |
| `pkrHas` | 54 | — | Has the series pipes of DN d |
| `pkrDns` | 56 | — | The DNs of the series that have pipes, the smallest first |
| `PK_ROUTE` | 59 | в | The description of the series for the solver (typedef RouteSeries in assembly/asm-route.js) |
| `pkrPoly` | 114 | — | The plan polygon as [[x, y], …] |
| `pkrEnv` | 120 | э | What the solver goes round on the open level: { walls: [{ id, n (the name), a, u, nn (the unit vectors along and across), L, y0, y1 (the fa… |
| `pkrHull` | 218 | — | The outline of the building on the open level by the outer faces of its walls ([[x, y], …] or null: the walls do not close); kept while the… |
| `pkrBehind` | 229 | — | The polygon of an obstacle without the free gap behind it (a washer stands off the wall: sewObstacles gives back = { p, f, gap }) |
| `pkrTapDn` | 252 | — | The settings of the tee of a riser for a branch DN d: the least DN of the tee that takes it (through a reducer where it is not the same) |
| `pkrFreeTees` | 254 | — | The branches of the riser e that nothing is docked with (but the assembly skip — the one made again): the ids of its tees |
| `pkrTapFit` | 267 | — | The heights [[lo, hi], …] of the seat of one more tee DN dn on the riser e with the tees `old`, mm: where it fits and every part of the ris… |
| `pkrTaps` | 331 | — | The tees the axis of the riser ent offers to a line of DN d: [{ id, p (the seat of the branch at the height 0), d, dn, u, t, ts: [[lo, hi]]… |
| `pkrTapSet` | 379 | — | Sets the tee of pkrTaps on the riser ent (cfg.tees) with its seat at the height z and lays the riser out again; returns the port «part:port… |

### src/blocks/plumbing/asm-sewer-sim.js (95 строк)

What the simulation of the sewer of the MEP mode (blocks/mep/mepsim-core.js) asks of the series POLO-KAL NG: the inner diameter of a pipe by its DN (the table…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sewSlopeMin` | 32 | э | The least slope of a horizontal sewer pipe of the outer diameter d, mm — the one rule of the program for the checks of an assembly of the M… (commands 1) |
| `SEW_SLOPE_SRC` | 36 | в | The source of sewSlopeMin for the messages and the panels |
| `pkSimFix` | 45 | — | The row of the table А.1 (СП 30.13330.2020) of the fixture f docked by its sewer port w: { row (the key of the row in the simulation), n (t… |
| `PK_SIM` | 89 | в | The record of the simulation of the series: di(d) → mm or null, diSrc, fix(f, w) → the row of a fixture, mat — the material of the tables o… |

### src/blocks/plumbing/asm-sewer.js (290 строк)

The sewer of the series Poloplast POLO-KAL NG as a system of the core of an assembly (blocks/assembly): the supplier of the parts for a manual assembly

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pkaPipe` | 56 | — | A pipe of the series for the names of the rows: { sser, d } |
| `pkaRecs` | 60 | — | The records of the series that are parts of an assembly (those with ports; the clamps and the plates have none) |
| `pkaStock` | 62 | — | The stock lengths of the pipes PKEM of DN d that the library has, longest first |
| `pkaReducer` | 68 | — | The transition part that brings a plain end of DN `spig` into a socket of DN `sock`: a reducer of the series (PKR / PKRK) — its plain end `… |
| `migrate.step(order 57)` | 287 | — | a project of an older version: its sewer risers (fixtures riserK) become the riser assemblies of the series (asm-riser.js) |

### src/blocks/plumbing/asm-water-mep.js (659 строк)

What the water supply gives to the MEP mode besides its parts (asm-water.js): the bend of the PE-Xc pipe (a part 'bend': an arc of the radius R, the angle ang;…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wtrAt` | 40 | — | The point A moved along d by s |
| `wtrSub` | 42 | — | a − b |
| `wtrDot` | 44 | — | The dot product |
| `wtrX` | 46 | — | The cross product |
| `wtrU` | 48 | — | A vector of the unit length |
| `wtrInvVec` | 53 | — | The direction v of the level in the axes of the assembly (W — asmW) |
| `wtrFrame` | 55 | — | An orthonormal frame [x, y, z] of a part whose axis z is the given unit vector |
| `wtrIsClamp` | 61 | э | Is the part a holder set by hand |
| `wtrBendPt` | 65 | — | The point of the arc of the bend pt at the angle t (rad) from its end a: the arc starts along r[2] and turns to r[0] |
| `wtrBendPorts` | 77 | в | The two ports of a bend: a at its place (looks back along r[2]), b at the end of the arc (looks along the tangent) |
| `wtrBendAxes` | 100 | — | The axis of a bend as segments [{ a, b, d }] (the plan symbol, the bodies, the stand-in in 3D): a step of 15° at most |
| `wtrFlexPts` | 109 | — | The points of a free piece of the pipe (a part 'flex') in the axes of the assembly |
| `wtrFlexPorts` | 112 | в | The two ports of a free piece of the pipe: at its first and its last point, looking out along its end segments (the kind of the bend: the p… |
| `wtrPipeAxes` | 134 | в | The axis of a part of the pipe as segments [{ a, b, d }]: a free piece by its points, a bend by its arc |
| `wtrPipeLen` | 142 | в | The length of the pipe of a part along its axis, mm: a piece, a bend (R · angle), a free piece (its polyline); 0 for a fitting |
| `wtrPipeBuild` | 149 | в | The 3D of a bend or of a free piece: the tube of the pipe along its axis |
| `wtrFlexRmin` | 164 | — | The smallest radius of the turns of a free piece of the pipe, mm (the circle through three of its points where the pipe turns by over 1°),… |
| `wtrDet` | 181 | — | The determinant of a frame: negative for a mirrored part |
| `wtrLibBuild` | 186 | в | The 3D of a library part or of a piece of a pipe: the PPR models are painted by the colour of the system (pipe-fit.js pprPaint), the rest a… |
| `wtrClampSeat` | 207 | — | Finds the support of the holder pt of the assembly e again and writes its fixing: the place on the pipe by prm.s; the nearest wall or slab… |
| `wtrClampAt` | 268 | э | A holder of the series on the pipe hostId of the assembly e at s mm from its end a (not yet in the assembly), fixed to the nearest wall, sl… |
| `wtrClampTurn` | 288 | в | Turns the holder id about its pipe by deg degrees: the direction is then set by hand, the holder goes to the surface it meets |
| `wtrClampWall` | 300 | в | Moves the point of the holder id on the surface to the point w (the axes of the assembly); null — back to the nearest support |
| `wtrSettle` | 311 | в | After the pipes of the assembly changed: the holders follow their pipes and find their supports again; the holders of the deleted pipes go… |
| `wtrClampOffer` | 320 | в | The offer of the holders by a step: the knowledge base has no source of the step of the holders of the water yet — nothing is offered, the… |
| `wtrItem` | 325 | — | The fixing of a holder as an item of clamp-fix.js (the rod and its rows) |
| `wtrClampBuild` | 334 | в | The 3D of a holder: the comb section or the PPR clip at the point of the pipe, the base to the support; a stand-off rod to a far wall |
| `wtrClampReady` | 341 | в | The key of the 3D of a holder (it is drawn again when its support changes) |
| `wtrClampSpec` | 343 | в | The specification row of a holder: the rows of the holders of the auto route (pipe-holders.js holderRows) |
| `wtrRodRows` | 350 | в | The rows of the stand-off rods of the holders far from their walls (a holder screwed on needs no rod: its screw is a part of the holder) |
| `wtrMoreRows` | 356 | в | The rows of the pipe ends docked with a fixture without a fitting (as the auto route counts such an end: «Водорозетка / угольник настенный… |
| `wtrChecks` | 387 | в | The checks of the water over the assembly e: a bend under the least radius (5·D: BEND_K, «Изгиб труб PE-Xc»), a pipe end or a press port do… |
| `wtrXPort` | 436 | в | The kind and the direction of a water port of another element the assembly docks with: a thread of a fixture or of the manifold ('fixw'); t… |
| `wtrAutoPipes` | 443 | в | The water pipes of the auto route of the level (every medium: the variant «water» is one for them) |
| `wtrAutoPlan` | 448 | — | The pipe e of the auto route as the pieces of an assembly: { jobs (the fittings of the sites it takes part in, pipe-fit.js), paths (the 3D… |
| `wtrPathParts` | 467 | — | A polyline of a pipe (the axes of the assembly) as parts: the straight stretches not shorter than 4·D (and 60 mm) that are not chords of an… |
| `wtrLinkAll` | 556 | — | Links every two free ports of the assembly a that meet (≤ 3 mm, looking at each other) and whose joint the rules allow |
| `wtrFromAuto` | 582 | в | Fills the assembly a with the auto route of its medium and makes the assemblies of the other media of the route (the hot water, the recircu… |

### src/blocks/plumbing/asm-water.js (626 строк)

The water supply as systems of the core of an assembly (blocks/assembly): the suppliers of the parts for a manual assembly of the MEP mode, by the pattern of t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wtrThr` | 110 | — | The thread of a port of a record (inches, '1/2' / '3/4'): the field of the port or the thread of the record |
| `wtrFamOf` | 130 | — | The family of the palette a kind of the record belongs to (a family lists its kinds when there are several) |
| `wtrRecs` | 132 | — | The records of a series that are parts of an assembly: the fittings with ports (not the sleeves, not the fixators of a bend), the plate and… |
| `wtrPipePart` | 142 | — | The pipe part of the series of Ø d and the length len (a piece of the coil of PE-Xc or of the stick of PPR) |
| `wtrDs` | 153 | — | The diameters of the pipes of a series: TECEflex — those the press sleeves are made for, PPR — those of the fittings of the pack |
| `wtrStock` | 158 | — | The stock lengths of the pipes of Ø d: the coil of PE-Xc is not cut (one piece of any length), the stick of PPR (PLIB) |
| `wtrJoinOf` | 161 | — | The coupling of the series for two pipe ends of Ø d (TECE 7660xx, the PPR coupling) |
| `wtrReducer` | 168 | — | The reducer of the series from Ø a to Ø b, or null |
| `wtrKit` | 180 | — | The kit of a series in a medium: the library kit (asm-lib.js) with the ports of the water — a pipe port of a fitting stands where the end o… |
| `wtrMedBad` | 268 | — | The verdict «the media differ» |
| `wtrSerOf` | 273 | — | The series of a kind of a pipe port |
| `wtrDnOf` | 514 | — | The diameters of the ports of a record for the palette: { a, b, c } of the pipe ports, or the thread for a valve |
| `wtrLibAxes` | 520 | — | The axes of a library part for its bodies: from the tip of every port to the centre of the model (asm-lib.js asmLibAxes over the ports of t… |
| `wtrMatShort` | 539 | — | The material in the names of the rows of the fittings (the auto route: «… (PE-Xc)») |
| `wtrSpec` | 545 | — | The specification rows of a part — the rows of the auto route: a piece of a pipe and a bend in metres («Труба <материал> Ø<d> · В1»), a TEC… |
| `wtrStockRows` | 604 | — | The rows of the pipe counted over the whole assembly, as the auto route counts them: the coil of PE-Xc with the margin of 10 %, the sticks… |

### src/blocks/plumbing/baths.js (1247 строк)

Baths: built-in (screen/podium) and freestanding

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `resample` | 57 | — | Closed 2D polyline resampled to n points evenly by length, starting at the first point |
| `roundCorners` | 78 | — | Rounds the corners of a closed polygon (radius r, k segments per corner) |
| `bathOutline` | 111 | — | Plan outline of the bath with inset i (0 — outer edge, rim — the inner edge of the rim), z from zf(x, y) |
| `rimZ` | 180 | — | Rim height at a point: raised head of slipper / clawfoot baths |
| `bathDepth` | 187 | в | The depth of the shell of a bath by its settings, mm (from the rim down) |
| `bathShell` | 188 | — |  |
| `bathCarezza` | 284 | — | Puts the library model of the freestanding bath Vasca Free Carezza in place of the generated bowl, stretched to the length, width and heigh… |
| `bathSiphonRec` | 297 | — | The record of the siphon kit of the bath (library type bsif: Viega Multiplex) or null |
| `bathSiphonPorts` | 306 | — | Where the parts of the overflow tube of the siphon kit stand for the drain D, the bowl bottom zb, the overflow height zo and the box of the… |
| `bathSiphonPut` | 372 | — | The drain and overflow kit of a built-in bath from the model of the manufacturer: the siphon with the strainer under the drain D (the top o… |
| `bathWallX` | 387 | — | The place of the face of the overflow cover on the end wall of a corner or asymmetric bowl: the wall at the height of the cover (the first… |
| `bathDrain` | 402 | — | Drain and overflow positions (local) |
| `bathMixDef` | 423 | — | Default place of the mixer: wall and hidden mixers — on the long wall, rim and floor mixers — at the left end |
| `bathMix` | 429 | — | Where the bath mixer stands (local frame: x along the bath, y from the wall): the point on the wall, rim or floor and the direction of the… |
| `bathBuild` | 441 | — |  |
| `bathDep` | 538 | — | Depth of the bowl (rim to bottom) |
| `bathOutZ` | 542 | — | Height of the drain outlet axis of a built-in bath: under the bowl bottom (the siphon), not lower than 60. |
| `bathScreenRuns` | 554 | — | Faces of the screen: [{x0, x1, y (the tile face), dir: 1 front / along y, side: 'front'\|'L'\|'R'}] |
| `bathRunBox` | 565 | — | A box in run coordinates: s along the run (a…b), n into the bath from the finish face (0 — the face), z |
| `bathFin` | 573 | — |  |
| `bathFinFaces` | 590 | — | Faces of the finish of a screen / podium, each with its layout zone: [{ R, z: { x0, x1, z0, z1, k, tile, col, _cuts: the hatch openings, _m… |
| `bathFinDraw` | 645 | — | 3D of one finished face: the tiles of the layout on the glue (joints show), or one slab of the finish |
| `bathFinSpec` | 661 | — | Specification rows of the finish of a screen / podium |
| `bathGklScreen` | 703 | — |  |
| `bathGklSpec` | 751 | — | Materials of the screen (one layer of boards, tiles on both sides of nothing — only the outside) |
| `bathPolyW` | 1035 | — | a built-in bath closes the walls it stands against up to its rim (no finish behind it, the finish of the wall comes down onto the rim) and,… |
| `bathWallContacts` | 1064 | — | Where the rim meets the walls: [{ w, side, a, b (world ends on the face), len }] — from the covered parts |
| `bathSealBuild` | 1091 | — | 3D of the seal along the rim at the walls, in the local frame of the bath |
| `bathSealSpec` | 1135 | — | Specification rows of the joint bath — walls (silicone tubes 280 ml ≈ 7.5 m of a 6×6 bead, border pieces 1.85 m) |
| `bathFinFields` | 1152 | — | Properties of the finish of a screen / podium: material, colour, tile format, joint, layout, mitre |
| `bathMigrate` | 1215 | — |  |

### src/blocks/plumbing/checks-plumbing.js (532 строк)

Checks of the plumbing block (docs/validation.js runs them): a socket close to a bath or shower, manifold units, pipes (slope, fittings, speed, floor and RC wa…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('dev-socket-bath')` | 40 | — | the walk over the visible elements (sweep 'ents', see blocks/building/checks-building.js) |
| `checkRule('fix-manifold')` | 67 | — | порядок 40 |
| `checkRule('pipe')` | 117 | — | порядок 42 |
| `checkRule('pipe-wall')` | 212 | — | The one rule «труба и стена» (pipe-frame.js): the chases of the pipes in solid walls and the clashes with the frames of the framed ones — p… |
| `pipeZIssue` | 222 | — | A pipe whose axis (with the insulation) goes into the slab over it or under it (a riser through the slab and a pipe «в стяжке» are not judg… |
| `checkRule('pipe-z')` | 247 | — | порядок 43 |
| `checkRule('fix-screed')` | 254 | — | порядок 44 |
| `checkRule('sewer-fail')` | 274 | — | порядок 47 |
| `checkRule('fix-ports')` | 296 | — | порядок 48 |
| `checkRule('wout-plate')` | 359 | — | The TECE mounting plate of a wall outlet (order 48.5): the pitch / the depth the article does not suit (with the ones that do), a stud in i… |
| `checkRule('fix-wm-access')` | 373 | — | Access to the water and drain points of a washer / dryer / drying cabinet (order 49): a point behind the body (its width + 30 mm and up to… |
| `checkRule('fix-migrated')` | 409 | — | A TECE module that left the catalog (order 44): the project had an installation or a module that the program drew itself (no model of the m… |
| `checkRule('fix-vtrap')` | 433 | — | The sleeve of a built-in trap Viega (order 47): its length is 20–60 mm, so the finish in front of the structural face of the host wall must… |
| `checkRule('fix-riserk')` | 462 | — | The sewer riser of POLO-KAL NG (order 46): the fittings that do not fit under one another at the given heights are moved down by the layout… |
| `checkRule('screeds')` | 479 | — | порядок 70 |
| `checkRule('pipe-crossings')` | 480 | — | порядок 72 |
| `checkRule('fix-drain-tece')` | 483 | — | a TECE shower drain: the travel of its supports and the slope of the floor to it (TG 2020 of TECEdrainline 2-28 / 2-9, TECEdrainprofile 1-2… |
| `checkRule('sound-pipe-wall')` | 511 | — | a pipe through a soundproofed wall (soundproofing systems of the building block): the node with a sleeve and a sealed gap |

### src/blocks/plumbing/clamp-fix.js (326 строк)

Fixing of the sewer pipes: to what surface a clamp is fixed (a wall / the slab over the pipe / nothing), where the nut socket of the clamp looks, the threaded…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `clampCfg` | 21 | в | The settings of the clamps of the document with the defaults: on (show and count the clamps), gap (the size of a clamp is still checked whe… |
| `clampToggle` | 36 | в | Switches the clamps of the whole document on / off (S.x.clamps.on): off — the clamps, the rods and the plates are neither drawn nor counted |
| `clampsOn` | 43 | в | Are the clamps of the pipe e shown and counted: the switch of the document and the property «Хомуты» of the pipe (sclon = '0' — off) |
| `clampMode` | 45 | в | The way of fixing of a pipe or a riser: 'auto' (default), 'wall', 'ceil' or 'none' (the property sat) |
| `clampTop` | 55 | в | The distance from the axis of the pipe to the end of the socket of a clamp, mm |
| `sewClampGap` | 65 | э | The least distance from the axis of a pipe Ø d to the surface (a wall, the slab) at which the clamp with its nut socket does not go into th… |
| `clampRingGap` | 69 | в | The least distance from the axis to a wall beside the pipe at which the ring of the clamp (the socket is turned away) does not touch the wa… |
| `slabUnderside` | 76 | — | The underside of the slab over the current level in its coordinates (the floor of the level is 0), mm: the slab of the upper level, or by t… |
| `wallPolys` | 91 | — | The plan outlines of all walls of the current level (the faces a clamp may be fixed to) |
| `walls` | 110 | — | The outlines of the walls of the open level (wallPolys; memo by the version of the document) |
| `wallRayHit` | 116 | — | Distance along the ray from (x, y) in the direction (dx, dy) (a unit vector) to the first edge of the polygons, or Infinity |
| `nearestWall` | 133 | — | Distance to the nearest wall in the plan and the unit direction to it: { t, v: [dx, dy] } or null |
| `gapLinings` | 154 | — | The linings whose free gap holds the point (x, y): a clamp of a pipe there is not fixed to them — they stand off the base, the clamp goes t… |
| `DIRECT_MAX` | 157 | в | Below this distance from the socket to the surface a clamp is screwed straight on, without a rod, mm |
| `clampSurface` | 164 | в | The fixing of one clamp: the point p = [x, y, z] of the axis, the unit direction u of the pipe, d the diameter, o: top (the end of the sock… |
| `clampRay` | 225 | в | The distance from the point p = [x, y, z] of the level along the unit direction dir to the surface a clamp set by hand is fixed to: the fir… |
| `rodLen` | 240 | в | The length of the rod for a distance socket → surface, mm (up to 10 mm) |
| `rodStocks` | 244 | — | Cutting of rods of the given lengths from stock rods of the length stock (first fit, longest first): the number of stock rods |
| `drawClampRod` | 265 | в | Draws what joins a clamp to the surface (item of pipeClampFix: dir — to the surface, t — the axis → surface, direct): the threaded rod (M8… |
| `clampRodRows` | 295 | в | The specification rows of the rods of the clamps of items fx (pipeClampFix): rods cut from stock rods (the rows «Шпилька резьбовая M8, оцин… |

### src/blocks/plumbing/collector-legacy.js (66 строк)

Simple water collector (older collector tab, still used by the specification)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `buildColl` | 12 | в | The outlets of the simple collector computed from the fixtures: { outs, auto, gvsFrom } (reads the document, writes nothing) |
| `collItems` | 31 | в | Specification lines of the simple collector; C_ — the settings of the project joined with buildColl() when they are automatic |

### src/blocks/plumbing/crossings.js (396 строк)

Pipe × pipe crossings: crossover fittings or bends, 3D humps, plan symbols, checks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pipeAxisZ` | 19 | э | (electrical 1) |
| `selfJoins` | 29 | — | True when the segments i and j (not neighbours) of one pipe are joined on purpose: a vertex of one lies on the body of the other (a ring, a… |
| `pipeCross` | 33 | э | (shell 1) |
| `crossOf` | 214 | в |  |
| `drawPipeCrossings` | 216 | в | Plan symbol of a crossover (arc over the other pipe) — called from XT.pipe.draw |
| `pipeCrossIssues` | 248 | в |  |
| `addCrossoverHumps` | 305 | в | Inserts the crossover humps into a 3D pipe path (part of pipePath3) |
| `crossoverFittings` | 378 | в | Crossover fittings (or bends) of a pipe — part of pipeFittings |

### src/blocks/plumbing/drain-tece.js (429 строк)

TECE shower drains in the floor drain fixture (FIXK.fdrain): the sets TECEdrainline (channel 700–1500 + the tile base plate II + a siphon + supports), TECEdrai…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DRT` | 13 | в | The TECE models of the drain fixture: the lengths, the sewer DN and the texts of the panel |
| `tdRecs` | 106 | — | The TECE model records of one library type (a list; empty while the library is not loaded) |
| `rec` | 108 | — | The record of a type by a predicate (or null) |
| `nearest` | 110 | — | The value of a list that is the nearest to v |
| `tdIs` | 114 | в | True for a TECE model of the drain fixture (cfg.model) |
| `tdSet` | 119 | в | The set of a TECE drain by its cfg: { M, line, L, size, unit, base, tile, sif, leg, hair, stack (the height of the stack: the top of the gr… |
| `rotOf` | 156 | — | The turn of the siphon in radians |
| `sdOf` | 158 | — | The turn of the siphon in quarter turns: the channel — every 45° (the drain turns freely on the body), the profile — 0° / 180° (the outlet… |
| `turn` | 166 | — | A local point (x, y) turned by a |
| `tdPort` | 169 | в | The sewer port of the siphon in the axes of the fixture: { x, y, z (from the top of the grate: dz), d, dir (unit, the plan), n }, y is the… |
| `tdPlan` | 186 | в | The contours of the plan: [{ poly, dash?, open? |
| `tdBuild` | 249 | в | Puts the models of the set into the mesh builder: the siphon turned by its quarter turns; false while a model needed is not loaded (the cal… |
| `tdKey` | 269 | в | Part of the 3D key of the fixture: which models of the set are loaded (the fixture is rebuilt when one arrives) |
| `tdLegSeats` | 282 | — | The seats of the supports on the body, from the ports leg1…legN of the model of the body (the channel, the profile) or of the siphon (the p… |
| `tdLegDepth` | 298 | в | How deep under the top of the grate the supports touch the body, mm (the deepest seat; the stack of the set if the model has no seats) |
| `tdLegsBuild` | 307 | в | Puts the supports of the manufacturer (the model drleg of the set) into the seats of the body: the sole with the red nut stands on the slab… |
| `tdCut` | 333 | в | The half sizes and the middle of the outline that replaces the covering over the unit (the floor layers are cut around it): [hx, hy, yc] |
| `tdSpec` | 339 | в | The bill of materials of the set: [[key, name, quantity]] with the TECE articles (the supports — one kit per drain, the hair grate — the ki… |
| `tdPanel` | 353 | в | The panel rows of a TECE model: [[label, path, type, options]]; the readings are added by the fixture |
| `tdFacts` | 415 | в | The figures of the manufacturer for the panel and the floor check: { H, Hmax, iMin, iMax, q (text), seal, feet (text) } or null |

### src/blocks/plumbing/drain-vario.js (77 строк)

The Viega Advantix Vario channel in the floor drain fixture (FIXK.fdrain, cfg.model 'vario') from the models of the manufacturer: the section of the profile (t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vdIs` | 17 | в | True for the Vario channel of the fixture (cfg.model) |
| `vdRecs` | 19 | — | The records of the Vario channel and of its leg in the database: { u (channel), g (leg) } (null while the database has none) |
| `vdStack` | 25 | в | The height of the kit by the model, mm: from the feet of the legs (and the foot of the siphon) to the top of the channel, or 0 when the dat… |
| `vdKey` | 30 | в | The cache key part of the 3D item: the flags that the models are loaded |
| `vdLegX` | 35 | — | The x of the legs of a channel of the cut length L (local frame, the middle of the channel is 0): the two outer ones at the distance of the… |
| `vdBuild` | 45 | в | Draws the channel: the middle of its section at (0, y), the top of the profile at z, the feet of the legs on the plate zs |
| `vdInfo` | 74 | в | The record of the channel for the panel and the notes: { stack, siphon: { outY, outZ } } or null |

### src/blocks/plumbing/drains.js (581 строк)

Floor drains (Viega, MCH, point drains) and pipes in the screed

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `drSq` | 83 | — | True for a point drain (a square grate): the generator one and TECEdrainpoint S |
| `drainLegGap` | 84 | — |  |
| `drainLegs` | 96 | — | The adjustable feet under a drain of the other makers (4 at the corners); the TECE sets stand on the supports of the manufacturer from the… |
| `drainH` | 114 | э | (building 1) |
| `drainFacts` | 122 | в | The figures of the manufacturer of a TECE drain (mounting height, travel of the supports, slope, flow) or null for the others |
| `drainName` | 125 | э | (building 1) |
| `drainY` | 131 | э | (building 1) |
| `drainPlate` | 142 | — | The top of the slab under the drain (the feet stand on it) in the axes of the fixture |
| `drainZ` | 149 | — |  |
| `pipeScreedZ` | 498 | в | pipes and conduits in the screed |
| `pipeInWallZone` | 506 | э | A point of a pipe inside a wall (chase) or a plasterboard box / lining (r — outer radius of the pipe as a margin): there the pipe is chased… (furniture 1, shell 1) |
| `screedIssues` | 518 | в |  |
| `mkDrain` | 551 | — |  |
| `defineTools: drain` | 557 | — | Трап (Viega, MCH, TECE, точечный) |

### src/blocks/plumbing/fixtures.js (1227 строк)

Plumbing fixtures registry FIXK and the fixture element type

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ksRec` | 47 | — | The database record of the kitchen sink (type 'ksink'), or null |
| `ksSize` | 49 | — | Footprint { w, d } of the kitchen sink (mm): the flange of the library model, the settings of the item only while the record is missing |
| `CER` | 54 | в |  |
| `CHR` | 55 | в |  |
| `STEELF` | 56 | в |  |
| `FIX_INFO` | 58 | в | Extra groups of the fixture panel (functions e → [title, text, html] or null) and handlers of the panel buttons (e, action, el, button → tr… |
| `FIX_ACT` | 59 | в |  |
| `wallDir` | 65 | — | The direction of a water port by fixture kind (docs/MODELS.md, «Вывод воды со стены»): kind → (port, fixture) → local unit vector or null |
| `FIX_PORT_DIR` | 66 | в |  |
| `FIXK` | 80 | э | (samples 4, agent 2, shell 2, commands 1, routing 1) |
| `fixScreed` | 1012 | в |  |
| `fixHull` | 1015 | в |  |
| `XT.fix` | 1046 | — |  |

### src/blocks/plumbing/gofra-data.js (64 строк)

Data of the corrugated stainless-steel pipe for water («Нержавеющая гофра»): the size row by the pipe diameter of the program (e.d 16 / 20 / 25 / 32), the thre…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `GOF_THR_D` | 22 | в | Major diameter of the pipe thread G (ISO 228-1), mm, by the inch name of the thread |
| `GOF_MAT` | 24 | в | The material name of the corrugated stainless pipe |
| `gofThrName` | 26 | — | The thread name of the models («1/2″», «1 1/4″») by the inch name |
| `gofSpec` | 34 | в | Row of the pipe of the diameter d: the catalogue row as is, or (a diameter without a row) the row of DN 32 scaled by d / 32 — an assumption… |
| `gofPitch` | 51 | в | Crest pitch of the corrugation, mm (100 / the least number of crests per 100 mm) |
| `gofDepth` | 53 | в | Depth of the corrugation, mm: half of the difference of the outer and inner diameters (an assumption: the catalogue gives no depth; the wal… |
| `gofRmin` | 55 | в | Minimal bend radius, mm: 'tool' — annealed (soft) pipe, 'hand' — not annealed, the default (the two ways of the property «Гибка» of the pip… |
| `gofNut` | 57 | в | Nut over the pipe end: the hexagon across flats af, length ln (mm), by the thread; geometry proportions are an assumption (1,3·G and 0,6·G) |
| `GOFS_COL` | 62 | в | Colour of the stainless steel in 3D (a light grey: the program has no metal shading, the shine is made by the shading of the crests) |
| `GOFS_BRASS` | 64 | в | Colour of the brass fittings and nuts in 3D (the models of the collector set are grey in the data, the fittings of the corrugated pipe are… |

### src/blocks/plumbing/hose-solver.js (262 строк)

The routing of flexible hoses (the filling hoses and the drain hose of a washing machine): every hose is a smooth curve from its end A to its end B that keeps…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hsLen` | 18 | — | The length of a polyline (mm) |
| `hsResample` | 25 | — | Resamples a polyline to n + 1 points at equal steps of the arc length |
| `hsWay` | 43 | — | The way points of a hose with the droop `drop` (mm): the hose leaves the stub A sideways inside the gap behind the body, hangs down to the… |
| `hsCurve` | 60 | — | The start curve of a hose: the way points rounded by circles of the minimal radius, resampled; returns N + 1 points |
| `hsSlack` | 65 | — | The droop (mm) that makes the start curve of the hose h as long as the hose (len), not lower than the floor: bisection (the length grows wi… |
| `hsMinRadius` | 80 | — | The smallest bending radius (mm) of a polyline (a circle through the points at a distance of about 30 mm along the line); Infinity for a st… |
| `hsClearance` | 100 | — | The smallest distance between the axes of two polylines minus the sum of their radii (negative — they cross) |
| `hsPenetration` | 106 | — | The deepest penetration (mm) of the hose of the radius r into the box (the axis-aligned solid { x0, x1, y0, y1, z0, z1 }); 0 or less — outs… |
| `hsOut` | 122 | — | Pushes the point p of a hose with the radius r out of the box when it is inside (along the axis of the least penetration); returns true whe… |
| `hsGap` | 140 | — | True when the point p is behind the body (inside the footprint of the box in x and z, in front of the wall): the depth there is limited, on… |
| `hsSolve` | 149 | в | Routes the hoses |
| `hsRelax` | 164 | — | One attempt of hsSolve: the start curves with the droop scaled by hang[k] (0…1 per hose), pushed out of the solids and apart, smoothed |

### src/blocks/plumbing/leak-sensors.js (608 строк)

Leak sensors of the Neptun system as separate plan objects (fixture kind `leaksens`, category 4): put on the floor where water appears first, wired (SW005, the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `leakZones` | 52 | э | Display of the zones on the plan (a view state, not saved): the button «Зоны протечек» (shell 2) |
| `leakZonesSet` | 54 | э | Switches the display of the zones; returns the state (shell 3) |
| `leakWired` | 70 | — | A wired sensor? |
| `leakSensors` | 72 | — | The sensors of the project |
| `leakNodes` | 74 | — | The collector nodes with the leak module |
| `leakCtrlItem` | 77 | — | The controller item of the layout of a node (leak module) or null |
| `leakModule` | 89 | — | The module of control of a sensor: { node, p (the point of the module on the wall, plan), z (the bottom of the module, mm), top (its centre… |
| `leakRoom` | 103 | — | The room of a point: its contour (pts {x, y}) or null; cached by the version of the document |
| `leakRayHit` | 121 | — | Where the ray from p along (cx, cy) meets the contour first (mm), or Infinity |
| `leakZone` | 143 | э | The control zone of a sensor: the polygon [{x, y}] — a circle of the radius cfg.r clipped by the walls of the room of the sensor (water doe… (shell 1) |
| `leakZoneArea` | 159 | — | Area of a polygon, m² |
| `leakCovers` | 169 | — | Does the zone of the sensor cover the point p (inside the clipped circle)? |
| `leakToContour` | 177 | — | Distance from p to the contour, mm |
| `leakStraighten` | 191 | — | Removes the middle points of straight runs |
| `leakGridRoute` | 207 | — | The orthogonal way over the floor of the room from a to b (A* on a grid of 100 mm, a turn costs more, cells near the walls are cheaper — th… |
| `leakRoute` | 276 | э | The route of the cable of a wired sensor in plan: { pts [{x, y}] (from the sensor to the module), module, len (mm: along the plan + the ris… (shell 1) |
| `leakParts` | 321 | — | What the sensor takes from the specification: { hose (m of the hose), ext (m of the extension cable beyond the standard cable), box (the ju… |
| `leakSensRec` | 329 | — | The record of the model of the wired sensor (library, type mfarm, meta.kind leaksens) or null |
| `leakBaseZ` | 333 | — | Height of the sensor body above the floor, mm (z of its bottom): on the floor 0, flush — the body sunk so that FLUSH_UP stands out |
| `leakToLocal` | 335 | — | The point of the world in the frame of the sensor (x along its width, y along its depth) |
| `defineTools: leaksens` | 529 | — | Датчик протечки Neptun: точка на пол, зона контроля и кабель в гофре |
| `checkRule('leak-sensors')` | 537 | — | порядок 73 |
| `leakThin` | 605 | — | The screed is thinner than the hose needs (the same rule as for pipes in the screed: diameter + 15 mm) |

### src/blocks/plumbing/manifold-3d.js (271 строк)

WebGL view of the collector node editor: the camera (orbit, pan, zoom to the cursor), the projection of a point and the ray of the cursor, the GL program and t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MF3` | 11 | э | (shell 1) |
| `v3sub` | 27 | в |  |
| `v3add` | 28 | в |  |
| `v3mul` | 29 | в |  |
| `v3dot` | 30 | в |  |
| `mf3Fit` | 35 | в | Puts the camera in front of the layout g: the target is the centre of its bounds, the distance is the smallest one at which all eight corne… |
| `mf3Basis` | 65 | в | The camera basis: the eye, the forward, right and up vectors (the elevation is kept in a range) |
| `MF3_FOV` | 79 | в |  |
| `mf3Mats` | 81 | в | The view-projection matrix of the editor camera (column-major) and the eye |
| `mf3Proj` | 113 | э | (shell 1) |
| `mf3Ray` | 122 | в | The ray of the cursor of a pointer event: { o (the eye), d (unit direction) } |
| `mf3GL` | 131 | э | (furniture 1, shell 1) |
| `mf3Normals` | 161 | э | (furniture 1) |
| `mf3Zoom` | 183 | в | zoom towards the point under the cursor; steps never shrink below a minimum, the pivot follows the camera |
| `mf3PickMesh` | 207 | — | Ray against one mesh: reports a nearer hit through set(hit); get() gives the best so far |
| `mf3Pick` | 248 | э | The mesh under the cursor: { t, addr, p } for the nearest hit of a mesh with an address, or null (shell 1) |
| `mf3AxisT` | 264 | в | The parameter along the line P0 + t·d that is nearest to the ray of the cursor (null when the line is along the ray) |

### src/blocks/plumbing/manifold-arm.js (364 строк)

Models of the armature of the collector node (type mfarm of the model library): the leak-protection electric ball valve and the controller and sensor Neptun, a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `armRecsOf` | 47 | — | Records of the models of one kind of armature (any type of the library that names the kind: meta.as, for mfarm also meta.kind) |
| `armThr` | 55 | — | The thread of a record (the thread of the whole part, else of its first port) |
| `mfArmCard` | 60 | в | True when a kind of the node has a card of its own in the catalogue of the constructor: a model of the library (not of the chain-only type… |
| `mfArmKey` | 66 | в | Part of the 3D key of the node: which armature models are loaded (the node is rebuilt when one arrives) |
| `armPick` | 77 | — | The record of a kind for a line of the pipe radius r: the one with the thread nearest to the line (dnr — radius by thread); a record that i… |
| `mfArmGeo` | 109 | в | The model of an in-line part of a kind for a line of the pipe radius r: { rec, s (stretch), len (port to port, mm), flip } or null (r2 — th… |
| `mfTeeArm` | 127 | в | The distance of the branch end of the tee model of the line from the axis of the run (the arm of the branch), mm, or 0 without a model |
| `mfPumpSizes` | 139 | в | The pumps of the library for the property «Типоразмер» of a pump: [{ id, sz (thread or bore · length from port to port), label }], by the l… |
| `armDir` | 146 | — | The unit vector of a record port (the direction it looks out) in the frame of the model |
| `armMap2` | 151 | — | The map of the model of a two-port part into the node: the flow of the model (from its port a to b) goes along d from A, its top (meta.top,… |
| `armMap1` | 175 | — | The map of a one-port model that stands on its port at P: the body goes along T (the way from the port), the face (local +y, or meta.face)… |
| `mfPutArm` | 203 | в | Puts the model of the part of the item it of the chain (it.k.k, the start A, the direction d, the length, the radius, the top it.tp, the fr… |
| `mfPutVessel` | 253 | в | Puts the model of an expansion vessel (the tank of the library with the volume nearest to the wanted one) into the builder: the body about… |
| `mfA2` | 277 | — | The point at s along d and h along h from A |
| `mfPutElbow` | 282 | в | Puts the model of a 90° elbow (the turn fitting) into the item it of the chain (the start A, the direction d, the direction after the turn… |
| `mfPutTeeTurn` | 311 | в | Puts the tee that takes the flow into its branch (the turn part «Тройник с поворотом»): the ready tee of the thread of the line with its ru… |
| `mfCtrlRec` | 326 | — | Record of the leak-protection controller (the module of Neptun Base): { rec, w, h, d } or null |
| `mfCtrlSize` | 331 | в | Size of the controller of a kind ck for the layout (width, height, depth, mm): the model of the leak module, the plain box sizes otherwise |
| `mfPutCtrl` | 339 | в | Puts the leak module on the wall: the model with the back plane on y = wy, the middle of the back at C[0], the box of the module centred at… |
| `armSensRec` | 347 | — | Record of the leak sensor (lies on the floor) or null |
| `mfSensAt` | 351 | — | Place of the leak sensor of a node with the leak module: { p (the middle of the bottom on the floor), w, d } — under the node, in front of… |
| `mfPutSens` | 357 | в | Puts the leak sensor on the floor (false while not loaded) |

### src/blocks/plumbing/manifold-ed.js (1598 строк)

The constructor of the collector node (window «Конструктор коллектора…»): free assembly from separate parts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mfeOnModel` | 95 | — | Rebuilds the open constructor when a model of the library arrives (the cabinet, the group, the splitter, the ends are drawn by their models) |
| `MFE` | 108 | э | State of the constructor: the node id, the selection (part ids), the active command, the working plane, the snap step and the cursor data (shell 1) |
| `pid` | 131 | — | The part id of a mesh address «id\|…» |
| `mfeNode` | 133 | — | The node being edited (re-read by id: undo replaces the entities) |
| `near` | 135 | — | True when two points are less than 1.5 mm apart |
| `rnd1` | 137 | — | The value rounded to 0.1 |
| `mfeMesh` | 142 | — | A GL mesh record (position / normal buffers, colour, opacity, box, address, name) of a mesh of the mesh builder |
| `mfeFree` | 172 | — | Frees the GL buffers of a list of mesh records |
| `mfeGhostMeshes` | 181 | — | Builds the meshes of a list of parts as a scratch node of the node e (for the ghost of a command): returns GL mesh records |
| `mfePorts` | 197 | — | The ports of all the parts of the node with their state, for the picking and the overlay: [{ part, port, p, d, q, state }] |
| `mfeBuild` | 219 | — | Rebuilds the meshes, the layout, the ports and the clashes of the node being edited |
| `mfeDraw` | 264 | — | Draws the 3D view: the meshes (selected and hovered parts tinted, the clashing ones red), the wall, the grid, the ghost of the command; the… |
| `mfeOverlay` | 329 | — | The 2D overlay over the view: ports (a free one — the colour of its system, a connected one — a green dot, a mismatch — red), the labels an… |
| `mfeHint` | 449 | — | Sets the hint of the command line and the status of the view |
| `mfeTool` | 509 | — | Starts a command (or ends the active one when tool is null) and shows its hint |
| `mfeSelect` | 511 | э | Selects the parts ids (replacing the selection) and refreshes the panels (shell 1) |
| `mfeRefresh` | 515 | — | Rebuilds everything after the node changed (an operation or an undo): re-reads the node, drops selected ids that are gone, redraws and refr… |
| `mfeOp` | 526 | — | Runs an operation on the node as one undo step, shows its messages, rebuilds the view |
| `mfeArm` | 541 | — | The kind the insert command is armed with and its default parameters (current system / thread of the last part) |
| `mfeFreePart` | 545 | — | The frame of a new part placed free on the working plane: the default one turned by R (90° steps) about the normal of the plane |
| `mfeClick` | 560 | — | A click on the view with the active command (or a plain selection when there is none) |
| `mfePipeFinish` | 562 | — | Finishes the pipe: a part «pipe» by the points, joined to the ports at its ends (one step) |
| `mfeTyped` | 566 | — | The number typed in the dynamic field: the length (along the direction of the cursor), or dx dy dz (three numbers separated by a space or «… |
| `mfeDynOpen` | 568 | — | Opens the dynamic input with the first typed character when a command is waiting for a number |
| `mf3Esc` | 601 | э | Closes what Esc closes first: the dynamic field, the command (phase), the selection; true when something was closed (for the keyboard handl… (shell 1) |
| `mfeFields` | 628 | — | The parameter fields of a part for the property panel: [[label, html]] by its kind |
| `mfeSide` | 783 | — | Fills the property panel for the selection: the node (nothing selected), a part (fields, position, rotation, ports) or several parts |
| `mfeHtml` | 809 | — | Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint |
| `mfeSec` | 811 | — | A collapsible section of the property panel; its state is kept by the key between redraws (MFE.secs) |
| `mfeRotHTML` | 816 | — | The rotation controls (buttons ±90° about each axis and an angle) |
| `mfeSideOne` | 845 | — | The panel of one part: the name, the parameters, then the collapsed position, rotation and ports |
| `mfeNodeHTML` | 875 | — | The panel of the node (nothing selected): the composition and checks first; the template and the parameters of the node are collapsed |
| `mfeSetField` | 908 | — | Changes a field of a part from the property panel (one step); keeps the inlet end of a bar when its size changes; cuts the links torn |
| `mfeSideBind` | 930 | — | Wires the controls of the property panel |
| `mfeRotate` | 1029 | — | Rotates the selection by deg degrees about the node axis a ('x', 'y', 'z'): one step |
| `mfeCmd` | 1038 | э | A command of the command bar or of the panel by its name (shell 1) |
| `mfeNodeList` | 1170 | — | Rewrites the names in the node list of the window (the type of a node changes with a template) |
| `mfeFitCab` | 1180 | — | Chooses the cabinet by the bars of the node and puts it around them (the middle of the bars, the back on the wall) |
| `mfFitFor` | 1188 | — | The cabinet chosen for the layout g (the record and the box), or null |
| `mfModeBar` | 1192 | — | HTML of the «Конструктор / Схема» mode tabs of the collector tab (the common sub-tabs of the windows) |
| `mfeToolbar` | 1198 | — | Marks the active command button and the toggles in the command bar |
| `mfeCatalogHTML` | 1217 | — | The catalogue of the parts (left): the categories (the one used last is open), a filter by the text (name, article, manufacturer) and by th… |
| `mfeMfrs` | 1248 | — | The manufacturers of the catalogue for the filter list: [name, …] (empty when there is only one) |
| `mfeMenu` | 1254 | — | Opens or closes the menu «⋮» / «На лист»: items [[label, action, checked]] (null — a separator); the action is a command of mfeCmd or 'view… |
| `mfeView` | 1292 | — | Sets a standard camera of the view by its name (front, side, top, iso, fit) |
| `mfeRender` | 1314 | — | Draws the constructor of the node e into el: the mode tabs, one command bar (the rest in the menu «⋮»), the catalogue, the 3D view with the… |
| `bus.on('libmodel')` | 1331 | — | → mfeOnModel |
| `mfeCatBind` | 1434 | — | Wires the catalogue: the category headers (one open at a time, the last used stays open) and the buttons of the parts (insert command) |
| `mfeInput` | 1469 | — | The pointer and keyboard of the view: the camera as in the main 3D (wheel — to the cursor, MMB / RMB — pan, Ctrl + LMB — orbit), a click wi… |
| `mfeDocKey` | 1550 | — | The keys of the constructor from the whole page, not only from the canvas: while the 3D editor is open and the focus is not in a field (a b… |
| `mfeKey` | 1560 | — | Keys of the view: a digit opens the numeric field when a command waits for a number; X / Y / Z lock the axis; R, Tab, Delete, Enter, Backsp… |
| `mfeOpen3D` | 1562 | э | Opens the 3D constructor on the node id (the mode and the node of the collector tab); the caller opens the window (openMEP('coll')) (shell 1) |
| `renderCollTab` | 1567 | э | The collector tab of the window: for the node being edited the scheme or the 3D constructor; a node of the old format is moved to parts whe… (shell 1) |

### src/blocks/plumbing/manifold-iso.js (186 строк)

The model of the output graphic of a collector node (the isometric sheet): the meshes of the node cut by parts, the part groups that are taken out in the explo…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mfIsoName` | 21 | — | The name of a part for the table of positions: the full name of the kind (or of the TECE record) with the system and the thread, no article |
| `mfIsoPipeLen` | 37 | — | Length of a pipe part along its points, m |
| `mfIsoTube` | 45 | — | A tube of the radius r between the points a and b (12 sides, no caps needed): the triangles { pos, color, op } that fill the place of a par… |
| `mfIsoBridge` | 73 | — | The tube that stays in the line in place of a part taken out (between its two farthest ports; none for a part that is not in a line, as the… |
| `mfIsoModel` | 99 | э | The model of the output graphic of a node of version 2: { title, parts: [{ id, name, ci, exp, meshes: [{ pos, color, op }] }], rows: [{ no,… (shell 1) |

### src/blocks/plumbing/manifold-ops.js (352 строк)

Operations on the parts of a collector node of version 2: the migration of a node of the old format into parts, the templates, insert, move, copy, rotate, mirr…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mpInD` | 47 | — | Pipe Ø of the inlet of a bar of the thread dn (old rule of the inlet connection point) |
| `mpFromLegacy` | 53 | — | Migration: the parts and links of a node of the old format (lines with chains, the pipes of the editor), laid out by the old layout mfLayLe… |
| `mfMigrate` | 261 | э | Moves a node of the old format to parts (lossless: the 3D, the ports and the bill of materials stay) (shell 1) |
| `mpDet` | 267 | — | The determinant of the frame of a part (three directions) |
| `migrate.step(order 56)` | 272 | — | nodes migrated before the fix have flat frames (the outlet chains): the handle and the branch are restored from the flow axis, so that rota… |
| `mpApplyTemplate` | 285 | э | Lays a template of the type (water / heat / ufh), the mode and the version out in the node: only the parts and the links are put, afterward… (shell 1) |
| `mpDo` | 301 | э | One undo step: pushUndo(), the change fn(c) of the configuration, changed() (shell 1) |
| `mpPart` | 310 | в | A part of the node by id (or undefined) |
| `mpName` | 312 | в | The name of a part for messages |
| `mpLinkOf` | 317 | в | The link that holds a port { part, port }, or undefined |
| `mpGroup` | 319 | в | The ids of the parts connected to the part id through links (with it), for «select connected» |
| `mpFixLinks` | 321 | в | Drops the links whose ports no longer meet (distance over tol, mm) or whose part is gone; returns the messages about the torn ones |
| `mpXf` | 323 | в | Applies a map { pt (point → point), vec (vector → vector) } to a part: its place, its frame and its own points (pipes, the wall place of a… |
| `mpMove` | 325 | э | Moves the parts ids by the vector d (mm); the links to the parts left behind are cut (shell 1) |
| `mpCopy` | 327 | в | Copies the parts ids (with the links between them) shifted by d; returns the new ids |
| `mpRotate` | 329 | э | Rotates the parts ids about the axis (a unit vector) through the point pivot (the centre of the selection by default) by deg degrees; cuts… (shell 1) |
| `mpMirror` | 331 | в | Mirrors the parts ids (all when empty) about the plane x = the centre of the selection (left ↔ right of the node) |
| `mpDelete` | 333 | в | Deletes the parts ids and their links; the neighbours stay where they are |
| `mpDisconnect` | 335 | в | Cuts the link at the port ref { part, port }; returns true when there was one |
| `mpConnect` | 340 | э | Joins the port A (of a part that moves) to the port B: the part A turns so that the ports meet head to head (coaxial, facing each other) an… (shell 1) |
| `mpInsertAt` | 345 | э | Puts a new part of the kind joined to the free port ref: the part takes the system (and the thread) of the port and meets it with its port… (shell 1) |
| `mpInsertFree` | 347 | в | Puts a new part of the kind at a point (free in space) with the frame r; returns it |
| `mpAddPipe` | 352 | в | A pipe by the points pts (orthogonal runs): a part «pipe» of the Ø d in the system sys; its ends are joined to the ports a / b (refs, or nu… |

### src/blocks/plumbing/manifold-parts.js (1232 строк)

Free assembly of the collector node (version 2 of the node record): the catalogue of parts, the part frame, the ports, the layout of the parts into the items t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mpPt` | 55 | — | Part frame: three directions in the node axes — the flow axis, the branch (side) and the top (handle) |
| `mpDir` | 60 | — | The direction of the local vector (x, y, z) of a part in the node axes |
| `mpFrame` | 65 | в | Default frame for the flow axis d: [d, branch, top] — the top up (Z, or Y for a vertical axis), the branch across (top × d) |
| `mpRound` | 73 | — | A vector rounded to 6 digits |
| `mpRad` | 75 | — | Thread radius of a part (from its thread name dn), mm |
| `mpShort` | 77 | — | A short label from a full name: the part before a bracket, comma or dash, whole words up to 22 characters, no trailing preposition |
| `mpTeceLabel` | 90 | — | Catalogue label of a TECE record: the kind and its size (the cabinet width, the group threads, the end Ø and pipe) |
| `mpKinds` | 111 | — | The kinds of the parts: { id, n (name), s (short label), cat (group of the catalogue), fam (family: comp, tee3, turn, grp, pipe, bar, oend,… |
| `mpKind` | 212 | в | The kind record of a part (or of a kind id); an unknown kind falls back to a plain two-port component |
| `mpRec` | 215 | в | The TECE record of a part (cabinet, group, splitter, end) by its article, or the default one of the type (null without records) |
| `mpXRecs` | 239 | в | The records of the archive that belong to a kind of the catalogue |
| `MP_CATS` | 241 | в | The categories of the catalogue of the constructor, in the order of the list |
| `mpCatOf` | 299 | — | The category name of a kind id |
| `mpMfrOf` | 301 | — | The manufacturer label of a kind: «TECE» for the models of the library, «Универсальные» for the parametric parts |
| `mpBrandOf` | 303 | — | The manufacturer label of a record of the archive: the brand when it is known (it is in the name of the folder), «Универсальные» otherwise |
| `mpXInfo` | 305 | — | The label, the card and the size of a record of the archive in the catalogue: meta.label / card / var (the label is the name up to the firs… |
| `mpXLabel` | 311 | в | The name of a record of the archive for the list of the models in the property panel |
| `mpArtOf` | 313 | — | The article of a record of the archive for the lists: empty while it is not known |
| `mpCatalog` | 318 | э | The parts of the catalogue for the constructor: [{ cat, items: [{ kind, prm, label, title, art, mfr, cat }] }] by the categories of MP_CATS… (shell 1) |
| `mpSeriesOf` | 393 | — | The series of a catalogue item: [name of the card, label of the size in the card] or null when the item is a card of its own |
| `mpCatalogCards` | 439 | э | The catalogue of the constructor as cards: the sizes of one series (the 2…12 outlets of a collector, the thread of a ball valve, the width… (shell 1) |
| `mpNew` | 462 | э | A new part of a kind with the default parameters; o: { sys, dn, p, r, prm } (shell 1) |
| `mpId` | 508 | в | A new part id: unique within the node (time + counter + random) |
| `mpLen` | 512 | — | Length of an inline component along its axis (the elbow radius for the turn fittings, the arm of a connection group), mm |
| `mpBar` | 519 | в | Geometry of a collector bar: { S, F (the ends), ax, od (the outlet direction), pos (the outlets on the axis), op (the outlet ports), tp (th… |
| `mpVessel` | 549 | — | The wall vessel numbers of a vessel part: { R, H, ax (the body axis), nd (the nipple side), C (the centre), N (the nipple end) } |
| `mpOutEnd` | 556 | — | The end of the pipe of an outlet part: { E, E2 (the second end of a splitter), cv, spl }, the points where the pipes attach |
| `mpPorts` | 574 | э | The ports of a part in the node axes: [{ id, p, d (outward direction), thr (thread), pd (pipe diameter), sys, closed }] (shell 1) |
| `mpPortPos` | 678 | — | The point where a link joins: the position of the port on the part a, or null when a part or a port is missing |
| `MP_KIT` | 685 | в | The kit of the collector node for the core of an assembly: the ports, the new part, the id and the name of a part, and what only the parts… |
| `mpPartItems` | 728 | — | Items of one part for the 3D build / plan: pushes to items (and to lines for a bar); returns nothing |
| `mpLay` | 862 | в | The layout of a node of version 2, in the shape of the old layout: { c, lines (one per bar), items, conns (external ports), xMin…yMax, outA… |
| `mpPortName` | 950 | — | The name of a port for the lists of ports of the node: the inlet «ввод …», the outlet «… вых |
| `mpOutNo` | 968 | — | The number of an outlet end among the ends of its system: pr.no, else the ordinal in the list of parts (from 1) |
| `mpExtPorts` | 977 | в | The external ports of a node: its free (not connected and not blind) ports — the connections to the pipes of the building, to the generated… |
| `mpCompKs` | 1003 | в | The component keys of the node ({k, servo, volt, nc, …}), for the electrical consumers and the power of the node |
| `mpNoArt` | 1011 | в | The name of a position without the article («…, арт |
| `mpSpec` | 1016 | в | The bill of materials of a node of version 2: [[name, quantity]] by the parts (TECE articles for the TECE parts, the pipes in metres, the f… |
| `mpCabBox` | 1137 | в | Box of a cabinet part in the node axes: { x0, x1, z0, z1, d } or null without a record |
| `mpChecks` | 1153 | в | Checks of the assembly of a node of version 2: an open port without a plug, a thread / DN that does not match in a link, a link whose ports… |
| `mpClash` | 1214 | в | The intersections of the parts of a node of version 2 (the parts joined by a link and the pipes of the user are not counted), in the form o… |
| `mfNodeChecks` | 1230 | в | The checks of a node of version 2 for the project check rule: [{ sev, msg }] (empty for a node of the old format) |

### src/blocks/plumbing/manifold-scheme.js (173 строк)

The scheme, the tab and the property panel of a collector node of version 2 (parts): a front-view diagram of the parts for the sheets and the «Схема» mode of t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mpSchemeLabels` | 18 | — | The labels of the scheme without overlaps: each label goes to the first free place around its anchor (above / below for a horizontal part,… |
| `mpSvg` | 49 | в | Front-view diagram of the parts of a node of version 2 as an SVG string (+X to the left, as seen from the room): parts by their ports, the… |
| `mpSchemeTab` | 133 | в | Draws the scheme mode of the collector tab for a node of version 2 into el: the diagram, the parts and the bill of materials; the editing i… |
| `mpPanel` | 160 | в | The rows of the property panel of a node of version 2: type, parts, power, the button of the constructor |

### src/blocks/plumbing/manifold-tece.js (271 строк)

TECE manufacturer models of the collector node (types mfcab, mfgrp, mfspl, mfend of the model library): the wall cabinet chosen by the width of the node, the a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `recs` | 30 | — | Records of the TECE models of one type of the collector family |
| `hotSys` | 32 | — | True for the supply side (hot water, heating supply) |
| `mfModelsKey` | 35 | в | 3D key part of a collector node: which TECE models are loaded (the node is rebuilt when one arrives) |
| `mfCabPick` | 39 | — | The cabinet of the series that holds a node of this inner width (the smallest), or the largest one; null without records |
| `mfCabFit` | 50 | в | Cabinet for the layout g of a node: { rec, box, nw, nh, dn, fits } |
| `mfPutCab` | 81 | в | Puts the cabinet model around the node (the back on the wall y = 0, the middle on the bars, the bars in the middle of the height); false wh… |
| `mfGrpRec` | 91 | в | The record of a connection group by the article in the component (k.v), the default one otherwise |
| `mfGrpGeo` | 96 | в | Geometry of the valve of a group for a line of the system sys: { rec, side, inP, len (nut axis → thread end), armZ (arm axis above the nut… |
| `mfPutGrp` | 105 | в | Puts the angle valve of the group into the item of a chain (A — the corner: the arm axis; d — along the bar; up — from the pipe to the hand… |
| `mfCovRec` | 122 | в | The euro-cone end for an outlet of a collector line (outlet thread 3/4″, pipe Ø16 / Ø20; ob.pt = 'm' — multilayer, otherwise PE-Xc), or null |
| `mfSplRec` | 128 | в | The loop splitter record or null |
| `mfSplReach` | 133 | в | The way from the end of the chain of an outlet to the far end of the ends of a splitter: -nut overlap + the splitter + the end (mm), 0 with… |
| `mfSplPitch` | 138 | в | Spread of the two legs of the splitter (distance between the axes, mm) |
| `mfPutEnds` | 146 | в | Draws the end of an outlet with models: the euro-cone end (item.cv) or the splitter with two ends (item.sp) at the end of the chain (item.t… |
| `mfTeceRecs` | 178 | в | The records of the TECE models of a type of the collector family (mfcab, mfgrp, mfspl, mfend, mfcomb, mfball, mfair), for the catalogue of… |
| `mfPutCabPart` | 182 | в | The cabinet part of a node: the model with the back on the wall at p (the middle of the width, the bottom of the body), or a translucent bo… |
| `mfPutRec` | 201 | в | A TECE model of a free part (splitter, end): the model with its +z along it.d, x along it.br; a plain stub while it is not loaded (ids — ta… |
| `mfSplGeo` | 228 | в | Geometry of the loop splitter for the free assembly: { rec, len (the nut mouth → the thread of a leg), leg (from the mouth to the leg threa… |
| `mfEndLen` | 233 | в | Length of a euro-cone end model (the nut mouth → the pipe side), mm; 21.55 without a record |
| `mfPutMod` | 242 | в | A TECE model that has its own ports (a collector pair of bars, a ball valve, the air vent): the model is placed by the frame of the part —… |

### src/blocks/plumbing/manifold.js (2366 строк)

Manifold node constructor (water / heating / underfloor): components, layout, ports, checks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MFC` | 62 | э | L — length along the pipe, мм (ориентировочно); cat — group in the palette (shell 1) |
| `mfElbR` | 116 | — | Bend radius of a turn fitting on a pipe of radius r (press elbow, centre line) |
| `mfTurnDir` | 118 | — | Direction after a turn: the one asked; one along the pipe (no turn possible) falls back to up, or forward on a riser |
| `mfTailRoute` | 128 | — | The pipe from the end of a chain that turned (E, going along dE) to the start of the bar S, entering it along its axis ax: straight pieces… |
| `MFT` | 154 | в |  |
| `MF_DN` | 159 | в |  |
| `mfId` | 160 | — |  |
| `mfc` | 161 | — |  |
| `mfOutChain` | 162 | — |  |
| `mfInChain` | 192 | — |  |
| `mfDefault` | 209 | э | The default configuration (version 1, lines of chains) of a node of the type (water / heat / ufh) and the mode (plumber / owner) (samples 2, shell 1) |
| `mfAutoWater` | 240 | в | one outlet per consumer port (radial layout) |
| `mfSetMode` | 267 | — |  |
| `MFP` | 289 | в |  |
| `MFCTRL` | 307 | в |  |
| `mfPresetOf` | 313 | — |  |
| `mfApplyPreset` | 323 | — |  |
| `mfTemplateCfg` | 343 | э | Old-format configuration of a template: the node of a type with the chains of a mode and a version (preset), without touching the document… (shell 1) |
| `mfOutFix` | 355 | в | The fixture id assigned to the outlet number k (1-based) of the line of the system sys, or undefined: for the water generator |
| `mfPower` | 365 | в | electrical consumers of the node (typical ratings; check the chosen models) |
| `mfSock` | 394 | в |  |
| `mfEnsureSocket` | 401 | в | Adds the 230 V socket next to the node when its parts need power and no socket is near yet; returns the new socket or undefined |
| `mfAddSocket` | 404 | — |  |
| `mfPowerHTML` | 427 | в |  |
| `MF_UFH` | 434 | в | Type of a collector node whose bars are underfloor-heating combs |
| `manifoldState` | 436 | э | Mutable state of this module that other modules read or change; render / show are the window hooks set by initManifold (redraw of the windo… (shell 1) |
| `mfCfg` | 444 | в |  |
| `mfNewLine` | 451 | — | a new collector (bar) of any water / heating system inside the node |
| `MF_LSYS` | 470 | в |  |
| `mfFlipLine` | 476 | — | rotation of a part about its own pipe axis mirror one collector (inlet from the other end) or the whole node about its centre line |
| `mfMirror` | 483 | — |  |
| `mfRotP` | 500 | в |  |
| `mfMerge` | 512 | — |  |
| `MF_DNR` | 575 | в |  |
| `mfNum` | 576 | в |  |
| `mfLen` | 578 | — | Length of a part along the run: a pipe piece by its setting, a turn by its radius, a part with a model by the ports of the model, the other… |
| `mfA` | 587 | в |  |
| `mfLenS` | 589 | в | Length of a chain part on a line of the system sys: a connection group is as long as its arm (nut axis → thread of the collector) |
| `mfChainLen` | 590 | — |  |
| `mfHang` | 591 | в |  |
| `mfTankR` | 593 | в | one layout shared by the 3D block, the 3D editor, ports, plan and clash checks |
| `mfRev` | 597 | — |  |
| `mfDial` | 643 | — |  |
| `mfTurnPart` | 698 | — | A turn fitting: a press elbow, or a tee taking the flow into its branch with a gauge or a plug on the run |
| `mfPart` | 712 | — |  |
| `mfHot` | 880 | — |  |
| `mfIsWall` | 898 | в |  |
| `mfLineOpt` | 899 | — |  |
| `mfCabOf` | 917 | в | The cabinet of a node of either format: { art } (art — the TECE article of the cabinet part, null for the old record or an unknown article)… |
| `mfInletGroups` | 929 | в | The TECE connection groups at the inlets of a node of either format: [{ dn }], dn — the thread of the collector bar the group feeds (an old… |
| `mfLay` | 973 | э | Layout of a collector node: items, connection points and bounds (shell 1) |
| `mfLayLegacy` | 977 | в | Layout of a node of the old format (lines with chains of components): the base of the migration to parts |
| `mfPlate` | 1378 | — | A plate on the wall (y 0..t): half-sizes a along u (a direction in the wall plane) and b across it |
| `mfAng` | 1413 | — | Angles of a collector: ang — turn in the wall plane (about the wall normal, through the bar centre), 45° steps; tilt — the outlets turned a… |
| `mfTilt` | 1414 | — |  |
| `mfTurnLine` | 1419 | — |  |
| `mfWallItem` | 1476 | в | a wall-hung device: own position on the wall, bracket, connection pipe from the tee in the chain |
| `mfPorts` | 1516 | — |  |
| `mfBuildVessel` | 1542 | — | An expansion vessel of the free assembly: the body about its axis it.ax, the connection nipple on the side it.nd, the wall bracket when it.… |
| `mfBuild` | 1589 | в |  |
| `mfPlan` | 1981 | — |  |
| `mfPipeLen` | 2003 | в |  |
| `mfBoxes` | 2015 | в |  |
| `mfClash` | 2039 | в |  |
| `mfClash0` | 2049 | — |  |
| `mfItems` | 2107 | в | bill of materials |
| `mfNodes` | 2234 | в |  |
| `mfChain` | 2237 | — |  |
| `mfSvg` | 2246 | э | (views 1) |
| `mfSchemeTab` | 2307 | в | Draws the scheme mode of the «Коллектор» tab into `el` |
| `initManifold` | 2328 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/plumbing/mixers-models.js (75 строк)

Hansgrohe Tecturis basin mixers: the records of the catalogue of basin mixers and the placement of the manufacturer model into the mixer

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mixLibReady` | 63 | в | True when the record M of a basin mixer has a library model (Tecturis) and it is loaded |
| `mixLibPut` | 70 | в | Puts the library model of the mixer M into the mesh: map(x, y, z) places a point of the model (x across, y into the basin, z up from the de… |

### src/blocks/plumbing/mixers.js (1529 строк)

GROHE mixers, shower systems and hygienic showers

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MIX_NOTE` | 22 | в |  |
| `SHS_NOTE` | 24 | в |  |
| `ringPlane` | 468 | — |  |
| `discY` | 478 | — |  |
| `discX` | 483 | — |  |
| `showerHead` | 488 | — |  |
| `handShower` | 500 | — |  |
| `cross3` | 530 | в |  |
| `norm3` | 531 | в |  |
| `hoseLoop` | 535 | — |  |
| `priceTxt` | 546 | — |  |
| `mixSize` | 551 | — |  |
| `drawDeckMixer` | 554 | — |  |
| `drawWallMixer` | 611 | — |  |
| `mixerGeo` | 626 | э | (building 1) |
| `mixerPortsAt` | 632 | — |  |
| `drawMixerFull` | 643 | — |  |
| `mixRows` | 676 | — |  |
| `mixSizeOpts` | 687 | — |  |
| `vArt` | 783 | — | The article shown for a set variant: V.art (e.g. «уточнить» while the article is unknown) or its key V.k |
| `shsBox` | 791 | — | Hidden body (Rapido SmartBox) of a concealed set in the local axes of the item: { hw (half width), lo / hi (z from the axis of the mixer),… |
| `shsGeo` | 797 | э | Geometry of a shower system item: model M, variant V, heights, shape and the hidden body bx (concealed sets) (building 1) |
| `buildShsExposed` | 825 | — |  |
| `buildShsConcealed` | 910 | — |  |
| `shsPorts` | 983 | — |  |
| `hygGeo` | 1143 | э | (building 1) |
| `hygSpray` | 1149 | — |  |
| `hygModelPut` | 1193 | — | The model of the maker of a hygienic shower variant (V.model) put at (x0, z0): its origin is the centre of the wall outlet / of the holder… |
| `buildHyg` | 1199 | — |  |
| `hygPorts` | 1244 | — |  |
| `ensurePopX` | 1489 | — |  |
| `fixModelKey` | 1507 | в |  |
| `initMixers` | 1518 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/plumbing/mount-plates.js (581 строк)

The system of the TECE mounting plates for the wall elbows ½″: the plates 720527 (one elbow), 720528 (two, 80 / 150 apart), 721005 (three, reinforced), the kit…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MTP_SND` | 42 | в | What stands under the flanges of the elbows of a loose plate: the pad, the sound element, the box for the Seal System or nothing |
| `mtpRec` | 56 | — | The library record of a TECE article (or undefined) |
| `mtpOptions` | 58 | в | The options of the field «Крепление» of an outlet: [[value, name]…] |
| `mtpKit` | 63 | в | The kit data of an article (meta.kit of its record: plate, pitch, under, stand, tilt) or null for a loose plate |
| `mtpLong` | 66 | — | The longer wall elbows for the pipe Ø d with the thread ½″, the shortest first, brass before bronze |
| `mtpElbOptions` | 71 | в | The options of the field «Уголок» of an outlet for the pipe Ø d: [[value, name]…] |
| `mtpElbow` | 83 | — | The elbow of the seat: { art (null — the ordinary one), len, thrd } — by hand, or the shortest whose length covers `need` (from the flange… |
| `mtpWall` | 97 | — | The wall behind the outlet e: { w, sgn (the direction of the local x along the wall), t (the place along it), frame, skin (plaster and boar… |
| `mtpTail` | 136 | — | How far the tips of the screws 720524 (16 mm) stand out behind the sheet of the seat, mm: less the ear of the elbow (4 / 5), the insulation… |
| `mtpProud` | 138 | — | How far the tips of the screws of the seat st go into the board of the other side of a frame, mm (<= 0 — they stay in the cavity; masonry —… |
| `mtpSpan` | 141 | — | The span [a, b] of a seat (its deep part) along its wall |
| `mtpRoom` | 147 | — | How much deeper the plate of the seat st may go, mm, and what stops it: { mm (< 0 — it is over the limit already), why } |
| `mtpPlace` | 169 | — | The places of n elbows with the given pitch on the plate P: the coordinate along the plate of the middle of the group, or null when the pla… |
| `mtpPitches` | 183 | — | The pitches of a plate for n elbows, words for the messages: «50, 75, 100, 125, 150» |
| `mtpWhy` | 191 | — | Why the article does not suit the outlet q = { n, pitch, d, seal } in the wall W: a phrase, or '' when it does |
| `mtpFits` | 210 | — | The articles that suit the outlet q in the wall W, the loose plates in the order of the automatic choice first, then the kits |
| `mtpSeat` | 225 | в | The seat of the plate of an outlet |
| `mtpCut` | 305 | — | How much of the thread of the elbow may be cut off after the finish (the cutter 740131): the depth of the thread over that of the ordinary… |
| `mtpExt` | 307 | в | True when the thread of the seat is brought to the finished face by an extension piece |
| `mtpElbRec` | 309 | в | The library record of the longer elbow of the seat, or null for the ordinary one / a kit |
| `mtpKey` | 312 | в | The key of the readiness of the models of a seat (part of the 3D key of the outlet) |
| `mtpParts` | 322 | — | The articles of the models a seat is drawn of (the elbows are drawn by the outlet) |
| `mtpPut` | 334 | — | Draws a library model in the local frame of a fixture with its origin at [x, y, z] (the model is turned, not mirrored: its +x looks to the… |
| `mtpBuild` | 355 | в | Draws the plate of the seat st with the insulation and the screws (a kit — with its elbows too) at the height h: xs — the places of the out… |
| `mtpBuildSeal` | 381 | в | Draws the Seal System of an outlet: the sleeve 704801 from the thread to the finished face (cut flush with it) and the collar 704803 on the… |
| `mtpRow` | 390 | — | One specification row of an article of the library |
| `mtpRows` | 392 | в | The specification rows [key, name, q, unit] of the seat for n outlets: a kit is one row (its parts are not counted again), a loose plate —… |
| `mtpSealRows` | 429 | в | The specification rows of the Seal System of n outlets |
| `mtpNiche` | 432 | в | The size of the niche in masonry for the seat: { x0, x1 (local), z0, z1 (from the axis), dep (from the wall surface) } |
| `mtpPly` | 445 | в | The plywood backing of a seat in a frame: one sheet between two studs with a window for each deep part of the plate and a slot down for eac… |
| `mtpIssues` | 464 | в | The remarks of a seat: [{ lvl, msg }] — an unsuitable article with the ones that suit, a stud of the frame in the deep part of the plate, t… |
| `mtpElbIssues` | 511 | — | The remarks of the elbow of a seat: the thread stands out of the finished face (how far and what to do), or an extension stays (why no long… |
| `mtpAdvice` | 572 | — | What to change when no article suits: the pitches that have a plate in this wall, or the thickness of the wall |
| `mtpNoPlate` | 580 | в | The remark for an outlet whose pitch has no plate at all: the pitches that have one |

### src/blocks/plumbing/pipe-bend.js (454 строк)

Bend plan of the PE-Xc (and multilayer) pipes with the turns mode «auto»: every turn is a circular arc of the largest radius that fits, or a 90° elbow where th…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `BEND_K` | 29 | в | Minimal bend radius in outer diameters D by material: with a bend guide / by hand |
| `bendAutoDefault` | 41 | — | Do the new pipes of the material get the turns mode «auto» (PE-Xc, multilayer PE-Xc, corrugated stainless): arcs by default, an elbow only… |
| `bendAuto` | 53 | — | True when the pipe has the turns mode «auto» and can bend: PE-Xc / multilayer, flexible, not a sewer pipe, at least one turn |
| `bendRmin` | 65 | в | Minimal bend radius of the pipe, mm: k·D by the material and the way of bending |
| `bndSub` | 71 | — | Vector a − b (3D arrays) |
| `bndDot` | 73 | — | Dot product of two 3D arrays |
| `bndLen` | 75 | — | Length of a 3D array |
| `bndMad` | 77 | — | Point a + u·t (3D arrays) |
| `bndNrm` | 79 | — | Unit vector of a 3D array (zero vector stays zero) |
| `bndSegDist` | 84 | — | Distance from the point p to the segment a–b in 3D |
| `bndPolyDist` | 91 | — | Distance from the plan point (x, y) to a polygon (0 inside) |
| `bndArcPts` | 102 | — | Points of the arc of a turn of radius R (k + 1 points from the tangent point A to B) |
| `bndLegPts` | 118 | — | Points of the two legs the arc of radius R replaces (from the corner to the tangent points) |
| `bndArcClear` | 129 | — | Does the arc of radius R of the turn nd keep clear of the walls and the pipes near it: not nearer than the gap, or than the legs it replaces |
| `bndEndStub` | 161 | — | Straight stub kept at the end idx (0 or last) of a pipe: at a port or at another pipe, else 0. |
| `bendWalls` | 178 | в | Plan polygons of the visible walls, each with the box `bb` = [x0, y0, x1, y1] (an obstacle of the arcs of the bend plan and of the clips of… |
| `bendPolyDist` | 207 | в | Distance from the plan point (x, y) to a polygon (0 inside), mm |
| `bendSolve` | 209 | — | Builds the plan of the whole document: Map pipe id → Map vertex index → { R, elbow, rmin, th (tan θ/2), t (θ, rad) } |
| `bendViol` | 373 | — | Violations of the constraints at the levels lam (by group): the set of the groups of the turns / segments that do not hold |
| `bendComponent` | 395 | — | Finds the levels of the groups of one connected set: the largest λ for all, freeze the groups that stop there, go on with the rest |
| `bendPlan` | 437 | в | The bend plan of an auto pipe: Map vertex index → { R, elbow, rmin, th, t }, or null (not an auto pipe, or not in the document) |
| `bendKey` | 451 | в | Part of the 3D key of a pipe: the radii and elbows of its «auto» turns (they depend on the neighbours, not only on the pipe) |

### src/blocks/plumbing/pipe-bundles.js (337 строк)

Pipes running side by side on one level are fastened by modular (stackable) clips: each pipe sits in its own module, the modules lock into each other along the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pipeBundles` | 17 | — | Bundles of the level: [{ O, u, n, z, S0, S1, items: [{e, i, off}], stations: [s] }] |
| `pipeModuleClips` | 107 | в | The modules of a pipe: [{p:[x,y,z], u, n, wL, wR, r, down}] and the covered stretches of its segments |
| `clampCovered` | 147 | в | True when a clamp point of the pipe lies on a stretch held by modular clips |
| `drawModuleClips` | 158 | в | Modular clips of a pipe in 3D: a base block per pipe (blocks of a bundle touch and lock), a clip around the pipe |
| `bundleSnap` | 197 | э | Snaps a newly drawn pipe to the pipes running next to it, so that they sit in one row of modular clips: - a piece running along an existing… (commands 2, shell 1) |
| `snapPipes` | 333 | э | After a move / copy / paste: the moved or new pipes join the rows next to them (one by one, so they stack) (commands 1, shell 1) |

### src/blocks/plumbing/pipe-fit.js (1742 строк)

TECE press fittings on water pipes made of PE-Xc (PEX) / metal-plastic (16, 20, 25): the model of the manufacturer (type «fit» of the model library) replaces t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `fvN` | 36 | — | Unit vector of a |
| `fvX` | 41 | — | Cross product a × b |
| `fvAdd` | 43 | — | a + b·t |
| `fitIndex` | 48 | — | Records of the fittings grouped by kind {fit: [records]} |
| `fitFind` | 57 | в | Record of a fitting by kind and a test of its meta (or null) |
| `fitSleeve` | 59 | в | The sleeve record for a pipe of material mat and diameter d (or null) |
| `fitPipePort` | 61 | — | Pipe port data (ports of the record merged with meta.pipe: stop) |
| `fitPort` | 63 | в | Port of a fitting record by id (a, b, c, open) |
| `fitEligible` | 66 | в | Can this pipe carry the TECE fittings: a water pipe of PE-Xc (PEX) / metal-plastic, 16, 20 or 25. |
| `fitPpr` | 78 | — | A PPR (polypropylene) water or heating pipe: it gets the fittings of the PPR models (see the head of the file) |
| `fitAny` | 90 | — | The pipes that the sites are built for: TECE (PE-Xc / metal-plastic) and PPR |
| `fitFam` | 92 | — | Family of the pipe for the sites: 'p' PPR, 'g' corrugated stainless, 't' TECE; only pipes of one family are joined by one fitting |
| `fitGof` | 97 | в | A corrugated stainless water pipe of a size that has a row in the catalogue (Ø16 / 20 / 25 / 32): it gets the threaded brass fittings of th… |
| `pprPick` | 112 | — | The PPR model for a kind and the diameters of the pipes at its ports: { m, k } — the record and the uniform scale (1 when the diameters are… |
| `fitStopK` | 128 | — | Stop of the port id of a record (distance from the point c to the end of the pipe along the axis), scaled by k |
| `fitXfK` | 130 | — | fitXf with a uniform scale k about the point c of the model |
| `fitBasis` | 135 | — | Orthonormal basis from two vectors (the second is made perpendicular to the first) |
| `fitXf` | 143 | в | Map of the model point to the world: the model vectors (a1, a2) go to the world vectors (w1, w2), the model point c to P |
| `fitSide` | 157 | — | The second world vector of a roll-free axis: up, or X for a vertical axis; the model one: Y, or Z for the Y axis |
| `fitSideM` | 159 | — | The second model vector for the axis a (see fitSide) |
| `fitEnds` | 162 | — | End data of a pipe: { e, i, p (3D point), dir (unit vector from the end into the pipe) } for both ends |
| `fitLiftEnd` | 177 | — | The end of a pipe that is over a fixture port in the plan but not at its height (the pipe was clicked on the port from a screed run: the en… |
| `fitPortSite` | 197 | — | The end of the pipe at the port q with the height of the port: { en, q } (the end lifted by fitLiftEnd when the pipe is at the port in the… |
| `fitPlanPt` | 204 | — | The plan point of an end of the pipe at the port q: the point of the pipe (not of the port), with the height z |
| `fitRow` | 206 | в | The text of the specification row of a fitting record |
| `fitSites` | 214 | в | Sites of the fittings of the whole document (cached by the document version): Map pipe id → { jobs (what the pipe is part of), endJob [job\|… |
| `fitJoint` | 329 | — | A job of two pipe ends at one point: coupling, reducer or elbow |
| `fitTee3` | 375 | — | A job of three pipe ends at one point: a tee (two collinear ends and a branch at 90°) |
| `fitTeeJob` | 425 | — | The tee job for given ends (run a, run c, branch) and what to trim / cut |
| `fitTeeRun` | 451 | — | A tee on the run of the pipe h where the pipe b ends (t — the tee of the network) |
| `fitPortEnd` | 499 | — | A pipe end at a port of a fixture: the wall elbow (wall port) or the eurocone connector (manifold) |
| `fitPortDir` | 561 | — | World unit vector of the local direction dir ([dx, dy, dz] in the frame of the fixture f; the plan part is turned like the points of the fi… |
| `fitInWallEnd` | 567 | — | The 3D point of the end of the pipe where the riser runs in the wall (pwRuns: the end is shifted into the wall by the depth of the axis), e… |
| `fitPortElbow` | 578 | — | A pipe end at a port of a fixture whose direction differs by ~90° from the direction of the pipe (the inlet of a cistern at the side, a pip… |
| `fitPortStub` | 609 | в | A pipe that has no TECE fittings (PPR, a steel pipe, Ø32 …) and comes at 90° to the direction of a fixture port: { P (the end), toFix (unit… |
| `fitPortIssues` | 634 | в | Remarks about the ends of a pipe at the cistern inlet of an installation (the port with a direction, kind wcinst) that got no angle fitting… |
| `fitStubKey` | 659 | в | Part of the 3D key of a pipe: the PPR elbows at its ends (see fitPortStub) |
| `fitTurns` | 669 | — | The elbows at the 90° turns inside a pipe (any plane): TECE 767016 / 020 / 025 with a press sleeve at both ends; the pipe is cut at the sto… |
| `fitNoElbowRec` | 720 | в | True when the library has no elbow record for the pipe (models not available): an elbow planned there is not a defect of the route |
| `fitTurnJob` | 725 | в | The elbow job at the vertex i of the pipe (or null): the pipe turns there without a bend; checked against the current point q |
| `fitBendAxis` | 749 | — | The axis of the channel of a clip of a bend (fixator, guide corner) in the world: the straight stretch of the leg A, the quarter circle of… |
| `fitBends` | 778 | — | The clips of the 90° bends of a pipe where the pipe runs through them (TECE fixator 77910010 / 11 for PEX-a Ø16 / 20, guide corner 718005 f… |
| `fitBendAt` | 881 | в | The clip of a bend that stands at the vertex i of the pipe (or null): the pipe goes through it along its channel, so the arc of this turn h… |
| `fitEndJob` | 888 | в | The job of the site that starts at the pipe end i (or null): the pipe does not count the generic fitting there |
| `fitOwnedRows` | 894 | в | Specification rows { key, name } of the jobs that the pipe owns (every fitting is counted once, by its owner) |
| `fitKey` | 900 | в | Number of the jobs on the pipe and their loaded states: part of the 3D key of the pipe |
| `fitReady` | 920 | в | All models of the job are loaded (the request of loading is started for the missing ones) |
| `fitModelsOf` | 927 | — | Names of the models that a pipe of the site uses (for tests and the card) |
| `fitCutPath` | 932 | в | Cuts a polyline (3D points) at the ends and at the cuts: returns the list of the remaining polylines |
| `fitJobPorts` | 977 | — | The pipe ports of a job in the world: [{ id, Q (the point where the end of the pipe stands: the stop of the port on its axis), D (unit vect… |
| `fitBlendEnd` | 993 | — | The end of a swept path (points from the end inwards) brought onto the axis of the port: the end stands at Q, the first piece runs along D,… |
| `fitAlignPaths` | 1024 | в | The swept paths of a pipe with their ends brought onto the axes of the ports of the jobs (see fitBlendEnd) |
| `fitPlan` | 1057 | в | Plan of the 3D of a pipe: { paths (the polylines to sweep instead of the whole path), put(mb) (places the models), tee(t) (true when the te… |
| `fitModuleOutlets` | 1114 | в | Wall elbow of a module with two outlets (TECEprofil module): the mounting plate and the elbows, true when drawn |
| `fitModuleRows` | 1132 | в | Specification rows [key, name, q, u] of the module outlets (one plate, two elbows) |
| `fitModuleKey` | 1142 | в | Readiness of the models of the module outlets (part of the 3D key of the module) |
| `fitTopRec` | 1147 | — | The record of the connector at the top of a floor water outlet: 'f' female thread, 'm' nipple, 'n' union nut (or null) |
| `fitFloorTop` | 1156 | в | The top of a floor water outlet (the pipe in the screed goes up to z): the straight TECE connector with the thread, standing on the pipe wi… |
| `fitFloorRows` | 1171 | — | Specification rows of the top connectors of a floor outlet: [key, name, q, u] for count legs of diameter dw |
| `fitFloorKey` | 1181 | — | Readiness of the models of the floor outlet top (part of the 3D key) |
| `fitFixRows` | 1187 | в | Specification rows of a fixture where the TECE connectors of the library replace the generic ones (floor outlets); rows unchanged otherwise |
| `fitFixKey` | 1196 | в | Part of the 3D key of a fixture: the loaded state of its library connectors |
| `pprPaint` | 1204 | в | The model with the PPR parts painted in the colour col (the brass parts keep their own): the tag «PPR» of the materials in model.json |
| `pprJob` | 1210 | — | A job of the PPR models: the scaled map, stops and trims of the ends (t — what is cut off the pipe end so that it stands at the stop) |
| `pprJoint` | 1217 | — | A job of two PPR pipe ends at one point: a coupling (equal diameters), a reducer (the nearest model, scaled), an elbow 90° or 45° (the angl… |
| `pprJointPick` | 1248 | — | The coupling model for the joints of the stock lengths of a PPR pipe: { m, k } or null |
| `pprStickJobs` | 1252 | — | The couplings at the joints of the stock lengths (every 4 m of a run) of a PPR pipe: jobs that cut the pipe at the point (cuts), drawn by t… |
| `pprPortEnd` | 1277 | — | A PPR pipe end at a fixture port (water): the elbow with the inner thread ½″ when the pipe comes at 90° to the direction of the port (the s… |
| `pprTurns` | 1320 | — | The elbows at the turns of a PPR pipe: 90° (pelbow) and 45° (pelbow45), any plane; the pipe is cut at the stops (a cut of the path at the c… |
| `pprElbow45Legs` | 1369 | в | Legs of the PPR 45° elbow for a pipe Ø d (or null: no record): a, b — from the corner to the ends of the pipes at its two ports (the stops)… |
| `pprCrossJobs` | 1384 | — | The 45° elbows of the crossovers of a welded (PPR) pipe over other pipes (crossings.js, e45): four elbows at the corners of the hump found… |
| `fitPprEnd` | 1423 | в | The job of a PPR model at the end i of the pipe whose models are loaded (or null): the pipe does not draw its own thread elbow there |
| `gofPortThr` | 1432 | — | The size of the thread of a pipe port of a fixture (inches, as in `GOF_THR_D`): ¾ when the port is named so or its bore is above 16, else ½ |
| `gofTp` | 1436 | — | The thread name of an mffit record port («1/2″», «1 1/4″») without the sign of inches |
| `gofRecs` | 1438 | — | Records of the threaded fittings of the collector set by the kind (meta.as: tee, elbow, coupling, reduce) |
| `gofPick` | 1448 | — | The threaded fitting of a kind for the threads of the pipe ends (want — thread names of the ports in order: a tee [run, run, branch], two-p… |
| `gofCross` | 1483 | — | The point where the axes of two ports of a record meet (the centre of an elbow) |
| `gofRec` | 1499 | — | The mffit record in the form of the job machinery (like the PPR records): meta.c — the centre (the junction of the axes), meta.pipe[id].sto… |
| `gofRows` | 1533 | — | Specification rows of a job: the fitting (by the name of the record, no brand when it has none) and the union nuts |
| `gofNutRow` | 1539 | — | The specification row of the union nut for a thread (the DN of the pipe it goes with: the catalogue pairs ½″ with DN 15, ¾″ with 20, 1″ wit… |
| `gofJob` | 1545 | — | The job of a threaded fitting for a set of pipe ends: a record adapted by gofRec, the map, the trims |
| `gofPutNuts` | 1574 | — | Draws the union nuts of a job: a hexagon over the end of the pipe at every pipe port, a ring of the gasket at its outer end (small details… |
| `gofJoint` | 1597 | — | A job of two pipe ends at one point: a coupling or a reducer (straight), an elbow 90° (equal threads) |
| `gofTee` | 1623 | — | A tee of three pipe ends (run ra, rc, branch br; the ends that are trimmed: trims; cuts of the run pipe: cuts; owner of the job) |
| `gofPortEnd` | 1652 | — | A pipe end at a port of a fixture: the union nut screwed on the thread of the port (no model of a fitting): the pipe ends at the nut |
| `gofThreadIssues` | 1677 | — | Remarks of the checks about the ends of a corrugated pipe at fixture ports whose thread is not the thread of the union nut (an adapter is n… |
| `gofTurns` | 1693 | — | The elbows at the turns of a corrugated pipe: 90° elbows of the collector set (threaded, with nuts), by the property «Повороты»: «уголок» —… |

### src/blocks/plumbing/pipe-flow.js (178 строк)

Путь и направление потока трубы: вся связная сеть той же системы и направление по топологии

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isSrc` | 19 | — | True for a fixture port that gives the medium to the system (a riser, a boiler, a water inlet) |
| `ownerName` | 26 | — | Display name of the owner of a port (fixture kind name or catalogue element name) |
| `pipeFlowPath` | 39 | — | Flow path of the pipe e: the connected network of the same system oriented from the source to the consumers (FlowPath, see routing/flow-pat… |
| `pfx` | 158 | — | Decimal with a comma, as the program writes numbers |
| `pipeFlowInfo` | 163 | — | Data of a pipe piece for the card in AR: Ø, material, and — for water — the design flow and velocity of the piece from the hydraulics of th… |

### src/blocks/plumbing/pipe-frame.js (174 строк)

The pipes and the frames of the framed walls: the bodies the pipes and the risers show to the frame (XT.pipe.frameBodies, FIXK[kind].frameBodies — building/wal…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pipeFrameBodies` | 30 | в | The bodies of a pipe for the frame of the walls (XT.pipe.frameBodies): a capsule per run, with the insulation |
| `cluster` | 71 | — | The points of the pipe at one place of the plan with the point i (a vertical piece): [first, last] |
| `held` | 79 | — | Does something hold the end i of the pipe e: a port, another pipe |
| `pipeShifted` | 98 | — | The points of the pipe e with its run i moved by the vector v along a wall: the turns stay right — the neighbouring runs across the way go… |
| `pipeActs` | 126 | — | The buttons «Сдвинуть трубу на N мм …» of a clash with a stud that stays, the shorter way first; [] — the pipe is held |
| `pipeWallIssues` | 155 | в | The one rule «труба и стена» for an element of a route: the chases of a pipe laid in a solid wall and the clashes with the frame of a frame… |
| `pipeLiningHits` | 171 | — | The clashes of the pipe e with the frames of the linings that stand off their base: [{ mm (how deep into the frame), p, w, msg }] |

### src/blocks/plumbing/pipe-holders.js (465 строк)

Holders of water / heating pipes by the material (owner 2026-12-05), in place of the dark generic clips: - PPR: the clip support of PP-R pipes — single (one pi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `holderKind` | 41 | в | The family of holders of the pipe: 'ppr', 'pex' or null (the generic clips as before) |
| `pprSingle` | 47 | — | Sizes of the single PPR clip for Ø d (a diameter outside the table is sized by the same proportions) |
| `holderPitch` | 55 | э | The distance between the axes of the pipe e and a pipe o next to it in a row of holders, or 0 (the generic pitch): two equal PPR pipes that… |
| `holdOff` | 64 | — | The least distance from a holder to a fitting of the pipe Ø d along the pipe (a turn, a tee, a joint, an end): 50 mm + half the diameter |
| `holderKeepOut` | 71 | — | The places of the pipe e where a holder must not stand (owner 2026-12-05: «держатели не должны задевать фурнитуру»): circles in the plan [{… |
| `holderClear` | 89 | в | True when a holder of the pipe e may stand at the plan point (x, y): outside the keep-out places (holderKeepOut) |
| `hcross` | 94 | — | Cross product a × b |
| `pipeHolders` | 100 | в | The holders of the pipe e: [{ t: 's' (PPR single) \| 'd' (PPR double, owned by the first pipe of the pair) \| 'x' (a PEX comb section), p (th… |
| `holderTakesClamp` | 164 | в | True for a single clamp place of the pipe that a holder takes (a level run of a PPR / PEX pipe): the generic ring is not drawn there |
| `holderKey` | 168 | в | The key of the readiness of the holder models of the pipe (XT.pipe.k3; a loaded model rebuilds the pipe) |
| `holderRows` | 170 | в | Specification rows of the holders of the pipe: [{ key, name, q }] |
| `holderClampCount` | 185 | в | The number of single clamp places of the pipe taken by the holders (they leave the generic row «Клипса / хомут крепления») |
| `hpt` | 190 | — | A point in the frame of the holder h: a across (N), b towards the base (W), c along the pipe (U) |
| `triOut` | 196 | — | A triangle with its normal turned to the side of the vector d (the faces look outwards: the light and the shadows need it) |
| `hvec` | 204 | — | The world vector of the profile vector [a, b] with the part c along the pipe |
| `bandExtrude` | 213 | — | Extrudes a band of the profile along the pipe: out / inn — the two sides of the band in the plane of the section ([a, b], the same count, p… |
| `fanExtrude` | 248 | — | Extrudes a profile that is seen whole from the point o (a fan): poly — [a, b] round the outline, w — the width along the pipe |
| `pprCradle` | 266 | — | The profile of a PPR clip round the axis at the offset n0 across, extruded along the pipe (the outline of the drawing: a spring ring open a… |
| `pprBase` | 317 | — | The base of a PPR clip from n0 to n1 (rounded ends) with the dovetail tail of the modular joint on the n1 side and its socket on the n0 side |
| `pexSection` | 369 | — | One section of the PE comb holder: the profile (a block with the round seat of the pipe, open away from the base) extruded along the pipe |
| `holderTop` | 401 | э | The distance from the axis of a pipe Ø d to the base of its holder (the face that stands on the wall or the slab), mm: the single PPR clip… |
| `holderDrawOne` | 412 | в | One holder set by hand (a fastener of an assembly of the MEP mode, asm-water-mep.js): the single PPR clip or one section of the PE comb, dr… |
| `drawHolders` | 429 | в | Draws the holders of the pipe e; at(p) → { p } brings a clamp point onto the real 3D path (or null) |

### src/blocks/plumbing/pipe-inwall.js (720 строк)

Water pipes that rise from the floor to a connection point on a wall (a wall outlet, a washing machine tap, a fixture port at the wall) go INSIDE the wall by d…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PW_FADE` | 36 | в |  |
| `pwUp5` | 42 | — | Rounds a size up to a multiple of 5 mm (the chase is called 40×40, not 36×36) |
| `pwMat` | 46 | — | Name of the material of a solid wall for the specification: «газобетон», «кирпич»…; a wall of another kind — «стена» |
| `pwSide` | 49 | в | Layers of the wall w on the side sd (+1 / −1): { fin (plaster / finish), sheets (boards behind it), } — the depth from the finished face to… |
| `pwHost` | 73 | в | The wall whose face the point E (a port in the plan) lies on (within 45 mm), with the side and the direction into the wall: { w, sd, u, n (… |
| `pwRuns` | 104 | э | The runs of a pipe e that go up to a wall port: [{ i (end index), E (the port in the plan), zlo, zTop, host, q (the port), inWall, frame, m… (shell 1) |
| `pwHas` | 173 | — | Whether the pipe has a riser to a wall port (the property «Прокладка у стены» makes sense for it) |
| `pwBarKind` | 176 | — | The backing of the run r of the pipe e: the property of the pipe, then the outlet (`cfg.bar`), then the profile |
| `pwKey` | 182 | в | The key of the 3D build of a pipe for the cache: the in-wall runs and the property |
| `pwRows` | 204 | в | The rows of the pipe panel: «Прокладка у стены» (and «Закладная» in a framed wall) — empty when the pipe has no riser to a wall port |
| `pwLean` | 240 | — | The points of a riser under an elbow the kit holds turned (720565: 8° outwards): along the axis of the elbow and the sound element, then ba… |
| `pwDir` | 257 | в | The direction in which the pipe of the run r leaves a turned elbow of a kit ([x, y, z], down and outwards), or null for a plain one |
| `pwSleeveTop` | 266 | — | The upper end of the corrugated sleeve of the run r with the axis A: under the elbow (a plate: under its barb or under the sound element; t… |
| `pwSpan` | 274 | — | The span [x0, x1] of the local frame of the outlet of the run r as places along its wall, sorted |
| `pwPath` | 283 | в | The 3D path of a pipe with the risers moved into the walls: the points near the port are shifted by the depth of the axis (fading along the… |
| `pwGroup` | 311 | — | The water ports of the fixture f at one wall (to size a niche / a cross-piece): the along-wall positions of its ports |
| `pwStuds` | 320 | — | The studs of a framed wall around the span [t0, t1] at the height z: { a, b, da, db } — the web planes of the stud on the left and on the r… |
| `pwBar` | 330 | — | The cross-piece of a framed wall for a run: { a, b (positions along the wall), z, len } or null when no studs are found around it |
| `pwPt` | 338 | — | The plan point at the position t along the wall and the depth from the finished face of the port side |
| `pwNicheN` | 344 | — | The sizes of a niche in words: «240×50×62 мм» (rounded up to 5 mm) |
| `pwSheetEnds` | 348 | — | The ends of the plywood sheet of the cross-piece b: { t0, t1 (the clear bay: from the web of a stud or from the edges of the flanges of one… |
| `pwSheet` | 360 | — | The sheet of plywood between two studs under a TECE plate: mtpPly with the windows and the slots of the pipes, one piece (the strips are it… |
| `pwSeatBar` | 427 | — | The cross-piece of a framed wall under the shelves of a TECE plate: flush with the studs, with a window for the deep part of the plate; the… |
| `pwBarLen` | 464 | — | The length of the cross-piece of the run r, m: stud to stud (cut out at the plate); the upright of the kit 720550 — from the floor to 150 m… |
| `pwBuild3` | 467 | в | 3D of the in-wall parts of a pipe: the end piece to the port, the sleeve of the riser, the chase (a translucent void) and the niche of a so… |
| `pwDraw` | 572 | в | Plan of the in-wall parts: dashed chase (or the cut of a board) inside the body of the wall at its face, thin dashed line of the pipe from… |
| `pwSheetSpec` | 609 | — | The specification of the plywood sheet of an outlet: its area (m², the blank with the cut-outs) and the screws that hold it at two studs; o… |
| `pwSpec` | 645 | в | Specification rows of the in-wall parts of a pipe: chase and its filling (m), a niche (pcs) for a solid wall; a cross-piece (m) and the cut… |
| `pwIssues` | 701 | в | Issues of the in-wall parts of a pipe: [{ lvl, msg, p }] — a chase in a load-bearing / RC wall (warning), a chase deeper than half of the w… |

### src/blocks/plumbing/pipe-wall-pass.js (75 строк)

Where a pipe passes a wall: the hole the pipe makes itself (XT.pipe.wallPass → blocks/building/walls/wall-passes.js)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pipeWallPasses` | 27 | в | The passes of pipe e through the walls of the level: one per crossing of the axis of a run with the centre surface of a wall |

### src/blocks/plumbing/pipe-network.js (454 строк)

Pipe network: hydraulics (DIN 1988-300), clamps, sewer checks, tees

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `VMAX` | 51 | в |  |
| `peakQ` | 52 | — |  |
| `waterDn` | 57 | э | The diameter for a pipe of the material mat with the flows of its outlets (l/s): the least of `ds` not under dmin whose speed at the peak f… |
| `waterFlow` | 70 | э | The flow of an outlet of the element e, l/s (FLOWV); what the program has no flow for (a free end of an assembly) counts as the largest one… |
| `clampStep` | 83 | э |  |
| `sockClampTs` | 96 | в | Positions of the clamps along a run whose pieces have the sockets of the library (POLO-KAL NG): the clamps stand on the pipe, not on a sock… |
| `rawClamps` | 121 | — | The points of the clamps along the runs of the pipe e (before the choice of the surface): [{ p, u, vertical }] |
| `pipeClampFix` | 170 | в | The clamps of the pipe e with their fixing: [{ p (the point of the axis), u (the direction of the pipe), kind ('wall' \| 'ceil' \| 'far' \| 'p… |
| `pipeClamps` | 193 | в | Positions of the clamps of the pipe e (3D points): see pipeClampFix |
| `clampChecks` | 200 | — | Checks of the fixing of a sewer pipe e: the clamp does not fit by its size (the nut socket goes into the wall: the least distance from the… |
| `insTh` | 239 | э | (building 1, electrical 1) |
| `pipeReal` | 240 | в |  |
| `pipeCol` | 241 | в |  |
| `pipeNet` | 247 | — |  |
| `pnSide` | 309 | — |  |
| `pipeHyd` | 335 | в |  |
| `isRiserF` | 369 | — |  |
| `sewerChecks` | 370 | в |  |
| `pipeTeesOf` | 436 | в |  |
| `initPipeNetwork` | 442 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/plumbing/pipes.js (1819 строк)

Pipes: systems, materials, catalogue fittings, the pipe element type

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PSYS` | 89 | э | (building 1, commands 1, hvac 1) |
| `PMAT` | 99 | э | (commands 1) |
| `migrate.step(order 55)` | 106 | — |  |
| `PD` | 109 | э | (commands 1) |
| `pkind` | 110 | в |  |
| `pipeZ` | 111 | э | (building 2, commands 1, electrical 1, hvac 1) |
| `portsBy` | 130 | э | The suppliers of the connection points of the elements that are not fixtures, in the format of the fixtures (portsOf): the view of an assem… |
| `hasFixPorts` | 132 | — | Does the element give connection points in the format of the fixtures: a fixture or an assembly with a supplier of its view (portsBy) |
| `portsOf` | 133 | э | (building 1, commands 1, shell 1) |
| `portsOf0` | 141 | — |  |
| `portAt` | 199 | э | The port nearest to the point p in the plan within tol (mm; g — the group of the system), or null (building 1, commands 1) |
| `pipeEnds` | 227 | в |  |
| `PLIB` | 235 | э | Fitting dimensions are approximate (center-to-end); verify with the chosen manufacturer's catalogue (commands 1) |
| `plib` | 256 | э | (commands 1) |
| `elbowZ` | 259 | в | Center-to-end size of an elbow of angle a, mm |
| `elbowOcc` | 263 | — | Length of the run occupied by a set of elbows c (angles) of DN d, mm |
| `angCombos` | 268 | — |  |
| `decompose` | 281 | э | (commands 1, hvac 1) |
| `snapTurn` | 290 | э | (commands 1, hvac 1) |
| `sAng` | 304 | э | (drafting 2, commands 1) |
| `V3s` | 305 | в |  |
| `V3l` | 306 | в |  |
| `V3n` | 307 | в |  |
| `V3d` | 311 | в |  |
| `V3m` | 312 | э |  |
| `pipeBendLen` | 314 | — | Length of the pipe along its axis, mm: the polyline less what the arcs of the «auto» turns save (R·(2·tan(θ/2) − θ) each) |
| `pipeBendSave` | 318 | в | What the arcs of the «auto» turns of the pipe save against the sharp corners, mm |
| `pipeModules` | 321 | в |  |
| `pipeFittingsBase` | 527 | — |  |
| `pipeDrawModules` | 642 | — |  |
| `pipePortApproach` | 745 | — | The straight stub of a pipe end that stands at a port with its own direction (a radiator, a catalogue element, a fan coil: D — the unit vec… |
| `pipeNearestOnPaths` | 779 | — | The nearest point of the swept paths of a pipe to the point c: { p (the point), u (unit direction of the piece there) }, or null for no path |
| `pipePath3Base` | 795 | — |  |
| `drawPipePlan` | 850 | — |  |
| `pipeZRoom` | 917 | в | The room of the axis of a pipe over its start point: between the top of the slab of the floor under it and the underside of the slab over i… |
| `pipeLabelBoxes` | 929 | — | The screen boxes of the captions of a pipe on the plan: the line label (system, Ø, length, slope), the heights at the risers and the radii… |
| `XT.pipe` | 988 | — |  |
| `pipePicker` | 1678 | — |  |
| `pipePath3` | 1770 | — | 3D axis of a pipe: rounded bends from catalogue fittings + crossover humps over other pipes |
| `pipeAxis3` | 1780 | в | The 3D axis of the pipe exactly as the model draws it: the points of `pipePath3` (the arcs of the turns with the radii of the bend plan, th… |
| `pipeFittings` | 1789 | — | All fittings of a pipe run: elbows, couplings, tees, connections and crossovers |
| `defineTools: clamps` | 1795 | — | Хомуты канализации: показывать и считать / выключить (при замерах) |
| `defineTools: pipe` | 1807 | — | Трубопровод ХВС/ГВС/К |

### src/blocks/plumbing/plumb-cat.js (87 строк)

Categories of the plumbing fixtures (1 rough-in, 2 sewer, 3 finish, 4 equipment) and the on-screen display switches of them

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PLUMB_CATS` | 13 | э | The categories: short caption (palette, chips), full name (hints) and the section title of the specification (shell 2) |
| `plumbFamily` | 62 | в | The kinds a fixture of the kind may be switched to (its family, the kind itself first); only the kinds that exist |
| `plumbShow` | 67 | э | Display state: which categories are shown (true) (shell 2) |
| `plumbCat` | 70 | в | Category 1..4 of a plumbing fixture by the field `cat` of its kind (default 3); 0 for an element that is not a fixture (a pipe) |
| `plumbCatHidden` | 78 | — | Hidden by the category switches: true for a fixture of a category that is switched off |
| `plumbShowSet` | 83 | э | Switches the display of a category on or off (the plan and 3D redraw by the caller); returns the state (shell 2) |

### src/blocks/plumbing/plumb-parts.js (540 строк)

Shaped plumbing parts shared by the fixtures: corrugated hose, angle valve with a braided hose, bottle trap, deck and wall mixers (basin / kitchen), a dual flu…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PCHR` | 14 | в |  |
| `PDARK` | 15 | в |  |
| `PGREY` | 16 | в |  |
| `plathe` | 19 | в | Solid of revolution about a vertical axis at (cx, cy): prof = [[r, z], ...] |
| `gofLod` | 36 | — | A corrugated body as a pair «smooth from afar (lod 'f') / ribbed near the camera (lod 'n')» |
| `gofra` | 47 | в | Corrugated hose (гофра): a smooth hose from afar, ribs near the camera |
| `gofraTube` | 63 | в | The corrugated tube of the stainless water pipe along a ready path (it is not rounded here: the bends of the pipe are already arcs): from a… |
| `angleValve` | 80 | в | Angle valve on the wall at (x, z) with a braided hose up to (tx, ty, tz) |
| `partHex` | 123 | в | Colour of the first chunk of a part of a library model as '#rrggbb' (for the tubes that fill the gaps between the pieces) |
| `basinSiphonId` | 137 | в | The id of the library siphon of a basin by the mounting: 'open' (visible, Grohe) or 'closed' (inside a vanity, McAlpine); null when the dat… |
| `bottleTrap` | 146 | в | The siphon of a basin from the model of the manufacturer (type wsif: Grohe for the open mounting, McAlpine inside a vanity): the model is p… |
| `deckMixer` | 164 | в | Deck mixer for a basin: round body on the deck at (x, y, z) with a short spout forward and a lever; H — height of the body (default 160) |
| `wallMixer` | 209 | в | Wall mixer for a basin: round plate, lever on top, spout |
| `dualButton` | 248 | в | Dual flush button on a tank lid at (x, y, z): a ring with two keys (small and large) |
| `showerPanel` | 271 | в | Concealed shower control on the wall face at height z: thermostat (two knobs) or a single lever |
| `rainHead` | 340 | в | Overhead shower head: a thin disc / square plate with a rounded edge and nozzles |
| `handShowerSet` | 375 | в | Wall outlet (elbow), a holder and a hand shower hanging on it, with a hose loop |
| `sagHose` | 486 | — | A flexible hose drooping between two points (a cubic curve with slack below the chord): the same soft sagging line as the flexible mixer co… |
| `uHook` | 520 | в | The plastic U-hook that holds the end of a drain hose on a trap or a standpipe: an inverted U over the pipe at (x, y), the arc springs at z… |
| `hoseSweep` | 530 | в | A hose given by a dense smooth path (the result of the hose solver): a corrugated one (ribs near the camera) when `rib` is set, else a smoo… |

### src/blocks/plumbing/riser-sewer.js (617 строк)

The sewer riser Ø110 (fixture kind riserK) of the series Poloplast POLO-KAL NG: the riser is assembled of the real parts of the library — the pipes PKEM with s…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rkDirXY` | 55 | э | The direction [x, y] of the branch t of a riser in its axes: by its own angle t.a (degrees round the axis of the riser seen from above, 0 —… |
| `rkAngOf` | 61 | э | The angle of a branch in the degrees of rkDirXY, −180 < a ≤ 180: its own one, or that of its side |
| `rkSideOf` | 67 | э | The side of RK_DIR nearest to the angle a (degrees of rkDirXY) |
| `rkNum` | 78 | — | A number with a decimal comma for the names: 87.5 → «87,5» |
| `rkTees` | 81 | э | The branches of the sewer riser e (cfg.tees: height of the axis of the pipe, DN of the branch, angle 45 / 90, direction); the default one i… |
| `rkSer` | 87 | в | Is the riser e of the series POLO-KAL NG: cfg.sser = 'polokal' (the default and the old projects are 'pp') |
| `P2` | 90 | — | A point of a pipe in the plan |
| `rkPipe` | 95 | — | The riser as a pipe of the sewer for the functions of sewer-fit.js (the sockets, the clamps, the ASV, the names of the rows): a vertical pi… |
| `rkStopPt` | 113 | — | The world point of the model point of a port at its stop (where the pipe stands in a socket / the spigot of the neighbour): the tip moved i… |
| `rkDirOf` | 115 | — | The world direction of a port of a placed model |
| `rkOut` | 117 | — | Distance of the point q from the axis of the riser A along the direction d of a branch, mm |
| `rkTee` | 125 | — | The tee (87,5° or 45° with the elbow) of the branch T = { ang, dn, dir, z } with the center at the height zc |
| `rkCrossFit` | 189 | — | The cross of two branches T1, T2 (87,5°, at one height) with the center at zc: the cross ×180° for two opposite branches DN110, the corner… |
| `rkRevFit` | 250 | — | The inspection tee PKRE of the riser with the middle of its body at zm (the cleanout looks from the wall), or the parametric one without a… |
| `rkFits` | 290 | — | The fittings of the riser from the top to the bottom: the tees (each branch of cfg.tees is a tee; two 87,5° branches at one height are a cr… |
| `rkRunMin` | 355 | — | The shortest piece of a pipe PKEM DN110 between two fittings of the riser, mm: the length of its socket and the least plain part (sewer-fit… |
| `rkTeeShift` | 363 | э | By how much the fittings of the branches `tees` of the riser e of POLO-KAL NG do not fit under one another, mm (the largest shift of rkFits… |
| `rkPorts` | 371 | э | The ports of the sewer branches of the riser of POLO-KAL NG, in the order of cfg.tees: { s, d, x, y, z, n, rk } — the point is the tip of t… |
| `rkSpan` | 395 | — | The base and the top of the riser in the local frame: the base under the slab (cfg.zb when it is set — the riser assembly of asm-riser.js k… |
| `rkLayout` | 404 | э | The layout of the riser of POLO-KAL NG: { vp (the pipe of the riser), fits, runs, M ({ runs } as pipeModules gives them), clamps (points),… |
| `rkPurchase` | 479 | в | The pieces of the pipes of the risers of POLO-KAL NG among the entities ents: [{ e (the pipe of the riser), runs }] for the purchase list o… |
| `rkSpec` | 493 | в | The specification rows of the riser of POLO-KAL NG [key, name, q]: the pipes by the stock length (whole and cut, with the articles), the fi… |
| `rkChecks` | 517 | э | The messages of the checks of the riser of POLO-KAL NG: the fittings that do not fit under one another (moved down) |
| `rkKey` | 541 | в | The key of the 3D cache of the riser: the series, the options and which model files of its parts are loaded |
| `rkDrawParam` | 556 | — | The parametric tee / cross / inspection tee (no record of the library or the file is not loaded yet): the cylinder on the riser and the stu… |
| `rkBuild` | 585 | в | Builds the riser of POLO-KAL NG into the mesh builder mb (local frame): the pipes with the sockets PKEM, the fittings (the models where the… |

### src/blocks/plumbing/risers.js (665 строк)

Risers with inlet nodes (tees, angle taps) and sewer risers

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `riserNodeDef` | 34 | э | (samples 3) |
| `riserNodes` | 51 | — |  |
| `riserNodePath` | 57 | — |  |
| `riserWBuild` | 84 | — |  |
| `riserWPorts` | 177 | — |  |
| `holeRows` | 193 | — | Panel rows of a riser: the «Отверстие в плите» flag and, when it is on, the gap |
| `riserHole` | 202 | — | The hole a riser makes in the slabs it crosses: { polys, z0, z1 } (z from the floor of its level `lv`), or null when the flag cfg.slabHole… |
| `riserBodies` | 239 | — | The vertical bodies of a riser for the frames of the walls (XT.fix.frameBodies): the axes [x, …] in the axes of the riser, the radius, the… |
| `defineTools: manifold` | 607 | — | Коллекторный узел: гребёнки, краны, шкаф |
| `defineTools: wout` | 617 | — | Вывод воды со стены: водорозетки на планке или в модуле, выпуск канализации |
| `defineTools: vtrap` | 623 | — | Гидрозатвор встраиваемый для стиральной и посудомоечной машины |
| `defineTools: wcfloor` | 629 | — | Унитаз напольный |
| `defineTools: sink` | 635 | — | Раковина (в т |
| `defineTools: bath` | 641 | — | Ванна; [Душ] — душевая зона, поддон |
| `defineTools: mixer` | 647 | — | Смеситель; [СкрытыйДуш], [ДушеваяСистема], [Гигиенический] |
| `defineTools: riserw` | 653 | — | Стояки ХВС/ГВС с узлами ввода |
| `defineTools: inst` | 659 | — | Инсталляция для подвесного унитаза: рама, бачок, клавиша |

### src/blocks/plumbing/sanitary-lib.js (2199 строк)

Sanitary model library: GROHE/TECE installations, WC pans, catalogue editor

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SAN_CATS` | 45 | в |  |
| `SANLIB0` | 46 | в |  |
| `SANDEF` | 355 | в | Default model of each catalogue category; tece — the default installation of the TECE brand (the model of the library) |
| `sanUser` | 357 | — |  |
| `sanLS` | 361 | — |  |
| `sanWriteLS` | 368 | — |  |
| `sanAll` | 373 | э | (shell 1) |
| `sanFill` | 380 | — |  |
| `SAN_RETIRED` | 409 | в | The installation records that left the catalog (TECE modules that the program drew itself, without a file of the maker) and the loaded reco… |
| `sanM` | 410 | в |  |
| `migrate.step(order 56)` | 416 | — | a project with a retired TECE installation: the element gets the loaded record (cfg.inst) and remembers the old id (cfg.migFrom — the remar… |
| `sanStore` | 423 | — |  |
| `sanDelete` | 434 | — |  |
| `sanBowlTop` | 444 | — | opening of the bowl and seat/lid for both wall-hung and floor pans; yb — back line, yEnd — front |
| `buildWallPan` | 489 | — |  |
| `instOf` | 534 | в |  |
| `panOf` | 537 | в |  |
| `finTh` | 544 | э | (finishes 1) |
| `faceSheetsTh` | 550 | — | thickness of the layers between a face of a framed wall and its cavity |
| `backBoards` | 564 | — | Are there boards between the frame and the face of the wall on this side? |
| `instHost` | 572 | — |  |
| `wallFinishAt` | 577 | в | Thickness (mm) of the finish of the host wall in front of a wall item at the height zz (tiles, panels, paint: the finished surface over the… |
| `wallFinishZoneAt` | 588 | в | The finish zone (a drawn layer of the wall: tile, panels, paint) that stands in front of a wall item e at the height zz and the shift dx al… |
| `wallFaceCol` | 598 | в | The colour of the finished face of the host wall in front of a wall item e (the finish of its side: the paint, the plaster; '' without a ho… |
| `instGeo` | 605 | э | (building 1) |
| `instSupport` | 715 | — | what carries the frame: a solid wall (brackets/anchors) or nothing / only GKL |
| `teceSize` | 736 | — | Side of the TECEprofil section, mm (from the model of the profile; 33 until the record is known) |
| `instReinfPieces` | 740 | — | Lengths (mm) of the TECEprofil pieces of the installation reinforcement: two posts floor–ceiling and the rail between them |
| `instReinfDims` | 744 | — |  |
| `instModelPort` | 752 | — | Connection point of a library model by id, in the frame of the item (the model is placed by its drain axis) |
| `instDrainEnd` | 764 | — | The end of the drain bend of an installation frame in the plane behind the frame (y = g.yB): the bend turns about the axis of the outlet to… |
| `instDrainDraw` | 781 | — | The bend of the drain turned to an angle: the tube from the outlet to the end of the (cut) leg and, on an uncut leg, the adapter Ø90/110 |
| `instPorts` | 803 | — |  |
| `buildPlate` | 846 | — | The flush plate: the model of the maker (pl.model, back at y0, centred on the axis and on the height pl.z) when it is loaded, else the gene… |
| `buildInst` | 886 | — | 3D of the installation: the library model at every distance once it is loaded; the factory graphics only while the file loads (and when it… |
| `buildInstShaft` | 894 | — | The revision shaft around the flush plate |
| `instSideBox` | 904 | — | Box between x0..x1 of one side (s = ±1, x0 < x1 are absolute distances from the axis) |
| `instRectRing` | 908 | — | Ring of a rounded rectangle (x0..x1, y0..y1, corner radius r) at height z, counter-clockwise |
| `buildInstLegs` | 929 | — | Telescopic legs of a library installation (the «legs» of its model.json): the feet of the model stand on the base (the top of the screed, w… |
| `buildInstModel` | 960 | — | A library model in place of the factory frame / tank / inlet / bend: the model is shifted so that its drain Ø90 comes to the drain axis of… |
| `buildInstTail` | 1006 | — | The finishing of the installation common to every graphics: the flush plate, the pan, the reinforcement and the box |
| `buildInstFactory` | 1013 | — | The factory (procedural) graphics of the frame, tank, inlet and bend |
| `buildInstReinf` | 1129 | — |  |
| `buildInstBox` | 1191 | — |  |
| `instPlan` | 1223 | — |  |
| `instPanel` | 1278 | — |  |
| `sanInfoHTML` | 1459 | в |  |
| `instInfo` | 1462 | — |  |
| `instSpec` | 1486 | — |  |
| `floorOf` | 1536 | в |  |
| `floorGeo` | 1539 | — |  |
| `floorPorts` | 1546 | — |  |
| `buildFloorWC` | 1556 | — |  |
| `floorPlan` | 1642 | — |  |
| `floorPanel` | 1665 | — |  |
| `floorInfo` | 1710 | — |  |
| `floorSpec` | 1725 | — |  |
| `SANF` | 1776 | в |  |
| `sanSideSVG` | 1890 | — |  |
| `openSanLib` | 1971 | э | (shell 2) |
| `initSanitaryLib` | 2187 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
| `bus.on('libmodel') в initSanitaryLib` | 2189 | — | a library model came from the network: only the items of that model are rebuilt (their 3D key includes the flag) |

### src/blocks/plumbing/sewer-fit.js (1862 строк)

Standard fittings of the inner sewer (grey PP, socket joints, GOST 32414 / EN 1451; DN32 … DN110): the places where sewer pipes meet (couplings, reducers, elbo…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PK_DIAMS` | 44 | в | Diameters of the POLO-KAL NG series (DN90 exists only there; the common ruler PD.sewer is not changed) |
| `sfitSer` | 55 | в | Series of a sewer pipe: 'pp' (the standard parametric parts, the default and the old projects) or 'polokal' (Poloplast POLO-KAL NG: models… |
| `sfitCols` | 57 | в | Colors of the pipe, the fittings and the sockets of the series of the pipe e |
| `sfitLens` | 62 | в | Stock lengths of the pipe e: of the series (POLO-KAL NG) or the given ones |
| `sfitClampStep` | 73 | в | Spacing of the clamps of a POLO-KAL NG pipe (horizontal / vertical run), or null for the other series |
| `sfitClipKind` | 76 | — | Clamp of the pipe e: 'm8' (default), 'm10' or 'hs' (sound-absorbing, DN90 / DN110 only; the other DN take M8) |
| `sfitFix` | 78 | — | Fixing of the clamp: 'rod' (a threaded rod into the nut of the clamp, default) or 'plate' (the support plate RBT with the noise insulator a… |
| `sfitAsvOn` | 80 | — | The connecting clamps ASV on the socket joints of the pipe: on for sasv = '1' in the series POLO-KAL NG |
| `sfitClipRec` | 82 | в | The record of the clamp POLO-CLIP for the pipe e by its choice (M8 / M10 / HS) and DN, or null (DN32, DN75, the other series) |
| `sfitAsvRec` | 89 | в | The record of the connecting clamp ASV for the pipe e, or null |
| `sfNum` | 100 | — | Number with a decimal comma for names: 87.5 → «87,5» |
| `sfitOn` | 102 | в | Is e a sewer pipe handled by the standard fittings |
| `sfTag` | 104 | — | Material tag for the names: ПП / ПП малошумный / ПВХ |
| `sfitTurnMode` | 113 | — | Turn mode of a sewer pipe: 'x45' (two 45° bends, the default) or 'x87' (one 87.5° bend) |
| `sfitLenMode` | 115 | — | Length mode of a sewer pipe: 'std' (the stock lengths) or 'one' (one length, 3000, cut to size) |
| `sfitPipeName` | 117 | в | The name of a pipe row of the specification: «Труба ПП канализационная DN50×1000»; POLO-KAL NG with a record: «Poloplast POLO-KAL NG 02023… |
| `sfitCutName` | 122 | в | The name of a cut row: «Обрезка из трубы ПП DN50×250»; POLO-KAL NG with a record: «Обрезка из трубы Poloplast POLO-KAL NG 02021 Труба DN50… |
| `sfitElbowName` | 127 | в | The name of an elbow row: «Отвод ПП DN50 45°»; POLO-KAL NG with a record: «Poloplast POLO-KAL NG 02122 Отвод DN50 45° PKB» |
| `sfitPieces` | 136 | — | Pieces of a run of length L: whole stock pipes and one cut one |
| `sfitRunPieces` | 154 | в | Pieces of a run of POLO-KAL NG pipes of length L between the places where the two ends stop (the fitting stops of the pipe), with the socke… |
| `sfitTeeDims` | 202 | — | Half-length of a tee along the run and the length of its branch from the center (mm) for the run DN dh, branch DN db, angle a |
| `sfRevLen` | 210 | — | Length of the inspection tee body at the free end (the pipe is trimmed by it) |
| `sfRedLen` | 212 | — | Length of the reducer |
| `pkRow` | 219 | в | Specification row of a model record: «Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE» (does not depend on the load of the file) |
| `pkFind` | 221 | э | The record of a kind (meta.fit) whose meta passes the test (or null) (shell 1) |
| `pkPort` | 224 | в | The port of a record by id, with the stop of the pipe from meta.pipe |
| `pkPipeRec` | 226 | — | The record of the pipe PKEM of DN d and the stock length (the socket and the name of the row) |
| `pkSockRec` | 228 | в | The record of the socket of the pipes of DN d: the shortest PKEM (the socket is the same in all the lengths) |
| `pkElbowRec` | 233 | э | The record of the elbow PKB of DN d and the angle a |
| `pkLeg` | 238 | — | The end of a pipe at the port id of the record m: { mm (the cut, see pkTrim), need, stop } |
| `v3x` | 243 | — | Cross product of two 3D vectors |
| `pkSide` | 245 | — | Second world vector for a model without a second axis: up, or X for a vertical axis (the model one is X) |
| `pkTrim` | 250 | в | Cut of a pipe at the port id of the record m, mm: the distance along the pipe from the vertex (the model point c, or meta.cBy[id]) to the p… |
| `pkJob` | 257 | в | Placement of a model: the model point c goes to P, the model vectors (a1, a2) to the world vectors (w1, w2); `c` is the model point of the… |
| `pkEnd` | 265 | — | The model of a free end of the pipe (leg l, the point c): a plug, a condensate collector or an inspection tee of the library with the DN of… |
| `pkComp` | 273 | — | The long socket (compensation) of the library for the pipe e of DN d at the point c of the run with the flow direction u, or null |
| `pkTeeP` | 284 | — | Parallel-inlet tee (45°): the spigot a goes into the pipe A, the two sockets b (straight) and c (the branch, parallel, off the axis) take t… |
| `pkTeePOff` | 293 | — | The offset of the branch c of the parallel tee from the axis of its run (mm) or null: the window of the search of the third end |
| `pkCross` | 305 | в | Corner cross (a run and two branches at 87.5° / 90° to it and to each other): the legs run t (upstream, socket) and a (downstream, spigot),… |
| `pkCross180` | 335 | — | Cross 87.5° of the run with two opposite branches (PKEA ×180°): t — the run leg at the acute angle to the branches; the legs are { dir, d } |
| `pkAim` | 363 | — | The direction the branch of a fitting is laid along when its run axis is t (unit) and its branch makes the angle A (degrees, of the model)… |
| `pkTee` | 395 | — | Tee PKEA at the meeting of the run (the legs i, j) and the branch k at the angle ang: t — the run leg at the acute angle to the branch (the… |
| `pkEccDir` | 416 | — | The world direction of the offset of the small end of an eccentric reducer (the model +Z) at the point c of the pipe with the unit directio… |
| `pkReducer` | 428 | — | Reducer PKR / PKRK for the legs big and sm at the point c (the short one is taken first, then the long one) or null (mode 'axis' of the pip… |
| `pkCoupling` | 440 | — | Coupling PKD of DN d between the legs l0 and l1 at the point c, or null |
| `sfEndLeg` | 448 | — | The unit direction in 3D of the leg from the end i of the pipe e into the pipe, and the point |
| `sfAngOf` | 460 | — | Angle between two unit vectors, degrees |
| `sfitInsDef` | 463 | в | Default length of the insert between two elbows of a bend, mm (a short one) |
| `sfitChain` | 471 | в | Geometry of a bend made of the elbows els (degrees) that turns the pipe by t degrees, with inserts ins mm between the elbows |
| `sfitLegMin` | 523 | в | The least length of a straight leg of the route of the sewer pipe e, mm between its two corner points: the leg holds the fittings of its tw… |
| `sfitTeeRoom` | 542 | в | The room a tee 45° for a branch of DN db takes on a straight leg of the sewer pipe e, mm from the two corner points of the leg to the point… |
| `sfW` | 552 | — | World point of a chain point c (planar frame) for the corner q, incoming unit direction u and the unit side n |
| `sfDrawBend` | 558 | — | Draws a bend (chain) at the corner q: u — the incoming direction, v — the outgoing one; each elbow is a part with sockets |
| `sfitSites` | 590 | — | All sites of the document (cached by the document version): { sites, byPipe: Map id → { own, trims: Map end → mm, splits: [{ k, t, h, site… |
| `sfitInfo` | 603 | — | The data of one pipe: { own, trims, splits, touch } |
| `sfitTrim` | 608 | в | Cut of the pipe end i (0 or last) at its fitting, mm |
| `sfitEndNeed` | 610 | в | What the pipe end i needs at its fitting of POLO-KAL NG: { need: 'sock' \| 'spig', stop } or null (no model fitting: a free end, a port, the… |
| `sfitSplits` | 612 | в | Splits of the run of the segment k: [{ t (from the start of the segment), h, lo, hi (what the fitting takes on the lower / on the upper sid… |
| `sfitBuild` | 618 | — | Builds all sites (see sfitSites) |
| `sfitLifts` | 805 | — | The lifts of the pipes behind the eccentric reducers: the pipes joined by the sites (not by the reducers with a lift) are one rigid group;… |
| `sfSlotsOf` | 849 | — | The slots of all the pipes that the sites touch: [[id, slot]] |
| `sfitLift` | 858 | в | The vector the 3D of the sewer pipe e is moved by, mm: behind an eccentric reducer POLO-KAL NG the pipe, its fittings, sockets, clamps and… |
| `sfitRegister` | 864 | — | Puts a site into the tables: owner, trims of the ends, splits of the host |
| `sfitClassify` | 902 | — | Classifies the meeting of legs (the unit directions from the point into each pipe) at the point c: returns the site { kind, c, legs, d, row… |
| `sfitCornerCross` | 1122 | — | Corner cross of POLO-KAL NG at the meeting of four legs: a run (the collinear pair) and two branches at 87.5° / 90° to it and to each other |
| `sfStubRows` | 1149 | — | Names of the elbow rows at the vertical stubs of the ends at the ports of fixtures (87.5° at the outlet) |
| `sfitRows` | 1160 | в | Specification rows { key, name } of the sites the pipe owns (every fitting is counted once, by its owner) and of the elbows at the outlets |
| `sfitKey` | 1168 | в | Key of the 3D / plan cache part: the sites that touch the pipe, their kinds and places |
| `pkReady` | 1202 | — | Key of the readiness of the model files the pipe e may draw (sockets, elbows of its bends, clamps, plates, connecting clamps) and of its fi… |
| `sfitChecks` | 1221 | в | Checks of a sewer pipe by its sites: [{ lvl, msg, p }] (every site is reported by its owner) |
| `sfCutPoly` | 1244 | — | Cuts a polyline (3D points) by the arc-length ranges [[s0, s1]] to remove: returns the remaining polylines |
| `sfNearS` | 1277 | — | Arc length of the point of the polyline nearest to c, with the distance to it |
| `sfitCutPaths` | 1293 | в | The 3D paths of a sewer pipe cut at its fittings: the ends (sockets of the fittings) and the runs at the tees |
| `sfCollar` | 1324 | — | A socket collar: the hub of a fitting at its end point a, the body goes toward the unit vector t |
| `sfCurve` | 1333 | — | Quadratic curve through A, c, B: points |
| `sfitCorners` | 1348 | — | Bends of the pipe e that are separate parts: the turns inside the pipe and the 87.5° elbows at the outlets of fixtures: [{ q (corner), u (i… |
| `sfitAsmParts` | 1374 | в | The pipe e of the series POLO-KAL NG as separate parts for an assembly (plumbing/asm-sewer-mep.js: «open the auto route in the MEP mode»),… |
| `sfitDraw3` | 1424 | в | Draws the fittings owned by the pipe e into the mesh builder mb (fcol — the color of the fittings) |
| `sfitDrawSite3` | 1449 | — | Draws one site |
| `v3neg` | 1543 | — | The opposite 3D vector |
| `sfitDrawSockets` | 1548 | в | Draws the sockets PKEM at the pieces of the pipe e (the models of the library; the pipe itself is the swept tube) |
| `sfClampUp` | 1565 | — | The unit direction «up» of a clamp on the pipe at the point p with the direction u: up for a horizontal pipe, to the nearest wall for a ver… |
| `sfitDrawClamps` | 1581 | в | Draws the clamps POLO-CLIP at the points CL of the pipe e (near(PATHS, c) gives the point of the 3D path and its direction) |
| `sfitAsvJoints` | 1617 | — | The sockets of the pipe e that are joints (the places for the connecting clamps ASV): [{ c (the point on the axis of the pipe at the middle… |
| `sfitDrawAsv` | 1657 | в | Draws the connecting clamps ASV on the socket joints of the pipe e (the property «защита от расстыковки») |
| `sfitFixRows` | 1671 | в | The specification rows of the fixing of the pipe e in the series POLO-KAL NG: the clamps by the article (n — how many clamps the pipe has),… |
| `sfitHasClip` | 1692 | в | Does the pipe e use the clamps of the series (a record for its DN): then the old row «Хомут с резиновым уплотнением» is not written |
| `sfitDrawPlan` | 1697 | в | Draws the fittings owned by the pipe e on the plan as outlines (col — the color of the system, dark — the outline) |
| `sfitPurchase` | 1826 | в | The purchase list of the sewer pipes: how many whole stock pipes of every length to buy when the cut pieces are taken from the offcuts of t… |

### src/blocks/plumbing/sewer-gen.js (918 строк)

Sewer generator: lays the drain pipes from the fixtures of the level to the sewer riser

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sewObstacles` | 59 | э | Obstacles of the level as polygons: {poly, cls: 'wall' \| 'hard' \| 'soft', e} (electrical 1) |
| `bboxOf` | 97 | — |  |
| `sewGrid` | 114 | — | The grid of one search: cost class of each cell (0 free, 1 soft, 2 wall, 3 blocked, 4 pipe) and «along a wall» |
| `heapPush` | 175 | — | Binary heap of [f, state] |
| `heapPop` | 185 | — |  |
| `sewSearch` | 210 | — | A* from start to any goal cell |
| `sewRetarget` | 327 | — | Moves the end of the route r onto the point end: the last leg keeps its direction (the corner before it slides along its own leg) where it… |
| `sewPipeOf` | 346 | — | A pipe of the auto route of DN d of the series ser (for the sizes of its fittings: sewer-fit.js) |
| `sewLegs` | 359 | — | The legs of a route of DN d of the series ser in cells of the grid, [along the grid, diagonal] (see sewSearch): between two turns, from the… |
| `sewPathSize` | 368 | — | The length (mm) and the number of turns of a found path |
| `sewHolds` | 383 | — | Does the path res hold the fittings of its legs (legs — sewLegs): the first leg, the legs between turns and the last one into the line or t… |
| `sewLoops` | 398 | — | Does the found path cross itself in the plan (a loop the search makes to come to its goal with full legs): such a path is not taken |
| `sewWorth` | 408 | — | Is the path with the full legs (a) worth taking instead of the path found as before (b): not much longer and without a string of extra turns |
| `sewVerts` | 414 | — | Grid path → plan vertices (only where the direction changes) |
| `planLen` | 437 | — |  |
| `posOn` | 439 | — | Distance along a polyline to its point nearest p |
| `SEW_FAIL` | 454 | в | The outlets the last run of the auto route of a level could not lay by gravity: [{ lv (the level id), fid, p (the port), msg }] — the check… |
| `sewOutKey` | 456 | — | The key of an outlet of sewOutlets (the fixture and the place of its port): what a pass of sewerGenerate skips |
| `sewOutlets` | 458 | — | Outlets of the fixtures to connect: [{q (port), fix}]; ports already met by a sewer pipe end are skipped |
| `sewerGenerate` | 484 | э | Lays the sewer of the level (samples 2, shell 1) |
| `sewerGenerate0` | 494 | — | The work of sewerGenerate (the riser assemblies are laid out again by it after) |
| `pipeFloorHits` | 855 | в | Pipes at floor level crossing a bath / shower tray / floor WC / washer in plan (checked for every sewer pipe) |
| `sewerGenCmd` | 890 | — |  |
| `defineTools: sewergen` | 905 | — | Развести канализацию: трассы от приборов к стояку с уклоном, поворотами 2×45° и в обход ванн, поддонов и мебели |

### src/blocks/plumbing/spec-plumbing.js (45 строк)

Specification sections of the plumbing block: the simple water collector (only when no manifold unit is modelled — that one has its own specification) and the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('water')` | 16 | — | порядок 190, «Водоснабжение» |
| `specSection('sewer')` | 17 | — | порядок 200, «Канализация» |
| `specSection('sewerbuy')` | 18 | — | порядок 205 |
| `specSection('heating')` | 28 | — | порядок 210, «Отопление» |
| `specSection('collector')` | 29 | — | порядок 220, «Коллектор водоснабжения» |
| `specSection('?')` | 45 | — | plumbing fixtures: one table per category (1 rough-in, 2 sewer, 3 finish, 4 equipment), then the pipes and fittings as before |

### src/blocks/plumbing/tece-modules.js (235 строк)

TECEprofil installation modules for wall-hung washbasins / vanity units and for wall mixers

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `teceSide` | 53 | — | Side of the TECEprofil section, mm (from the model record; 33 until it is known) |
| `teceParts` | 57 | — | Pieces of the profile of a module (mm) and the number of connecting angles: 2 posts, 2 rails (+ a cross-bar), 4 (+ 2) angles |
| `teceGeo` | 65 | — | Parameters of a module (with the defaults of its type) |
| `teceModuleAt` | 200 | э | The TECE module behind a point load on a wall (or null): same wall, same face, inside the frame (building 1) |
| `migrate.step(order 56)` | 224 | — | The parametric TECEprofil module (kind «tecemod») is not in the catalog any more (the program drew it itself, there is no file of the maker… |

### src/blocks/plumbing/ved-plumbing.js (109 строк)

Sources of ведомостей of the plumbing block: pipes by system and diameter (water, sewer, heating — the pipe is one type, `pkind` tells the kind) and the sanita…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pipeSrc` | 22 | — | Registers a pipe-length source of one system kind |

### src/blocks/plumbing/viega-traps.js (439 строк)

Viega traps for washing machines and dishwashers

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vtRec` | 59 | — | The record of the trap of the fixture e (VTRAP entry by cfg.v), without the niche fitted to the wall (see vtOf) |
| `vtOf` | 65 | э | The record of the trap e (building 1) |
| `vtGeo` | 82 | в | The geometry of the built-in trap e in its local frame (y = 0 is the structural face of the wall, z of the model is the axis of the hose co… |
| `vtThin` | 112 | в | The thickness of the wall (mm) that the built-in trap e needs when the wall is too thin for it, else 0: the niche (the body 50 + 5 mm of pl… |
| `vtHoseFor` | 121 | в | The end of the hose [x, y, z] (the local frame of the machine e) that stands on the barb of the elbow of a built-in trap Viega next to the… |
| `vtRing` | 142 | — | A ring (a torus with the axis y) of the radius R and the thickness r in the plane y at the height z: the thread of the sleeve, the rim of t… |
| `vtBody` | 153 | — | The body of the trap: a convex profile in the plane x–z (the corners 10 mm, the lower one on the side of the elbow 25 mm, the other lower o… |
| `vtNicheOpen` | 184 | — | Does the niche of the trap e stand open in the face of the wall (no drawn finish layer covers it): a host wall with no finish zone over the… |
| `vtPlug` | 197 | — | The closing piece of the niche («Заделка ниши»): the part of the closing layer that is in front of the structural face (the finish by thick… |
| `vtBuildIn` | 222 | — | Draws the built-in trap Viega by the drawing of the maker (see VT): the body behind the wall, the sleeve through the finish, the rosette on… |
| `vtPorts` | 298 | — |  |
| `vtBuild` | 307 | — |  |

### src/blocks/plumbing/wall-valve.js (56 строк)

The one truth about the depth of a wall water connection: the finished face of the wall (the structural face + the finish in front of it: tile, panels) is the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WV_ELB` | 16 | в | The distance from the axis of the pipe in a wall elbow to the end of its thread, mm: the elbow stands this deep behind the finished face |
| `wvFace` | 24 | в | The finish in front of the structural face of the host wall at the height z of the fixture e (mm; 0 without a host): where the finished fac… |
| `wvOut` | 38 | в | The hose outlet of the angle valve whose rosette stands at P = [x, y, z] (the local frame of a fixture): [x, y, z] |
| `wvValve` | 43 | в | Puts the angle valve Schell (the library model of the article art, or a simple body until it is loaded) with its rosette on the point P = [… |

### src/blocks/plumbing/water-gen.js (624 строк)

Water supply generator: radial lines from the outlets of a water manifold to the cold / hot water connections of the fixtures (one line per fixture connection,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WG_INS` | 33 | э | Insulation of the generated lines, mm a side |
| `wgDia` | 41 | — | The outer diameter of the line from the outlet o |
| `waterPoints` | 49 | — | Fixture connections (cold / hot) not yet reached by a pipe |
| `manifoldOutlets` | 67 | — | Outlets of the water manifolds: {p, z, sys, d, mf, k} — free ones |
| `wgOutside` | 82 | — | Cells outside the building: a coarse raster of the walls (200 mm), flooded from its border |
| `wgStuds` | 143 | — | The places along the framed walls a line may not cross at: the studs that must stay with the line and its clearance round them |
| `wgOnStud` | 156 | — | Does the run a–b with its half width cross a framed wall on a stud that must stay (studs — wgStuds) |
| `wgGrid` | 174 | — | The grid of one search |
| `wgClear` | 289 | — |  |
| `wgJog` | 306 | — | The length of a jog that holds the arcs of both its turns of a pipe of the diameter d, mm: 2 × 5·D (BEND_K, pipe-bend.js) and between them… |
| `wgDejog` | 316 | — | Removes the short jog at the start of a route (a leg shorter than 120 mm between the port and the first turn, followed by a leg across it a… |
| `wgNear` | 349 | — | How much the route v gets in the way of the lines laid beside it: a crossing — 1, a run closer than the step of the grid along another one… |
| `wgSearch` | 365 | — | A* with 4 directions and a turn cost (jog — nearer to another turn or to an end a turn is dear, wgJog); wall cells cost a lot and only stra… |
| `waterGenerate` | 488 | э | (samples 2, shell 1) |
| `waterGenCmd` | 598 | — |  |
| `defineTools: watergen` | 611 | — | Развести водоснабжение: линии ХВС и ГВС от коллектора к каждому прибору в полу, в обход стен, приборов и мебели, рядом идущие — в общих кор… |

### src/blocks/plumbing/water-outlet.js (756 строк)

The wall outlet «Вывод воды» (fixture kind `wout`): the place on a wall where the water pipes come out for a washbasin, a sink, a washing machine, a bidet or a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WOUT_BAR` | 73 | в | The backing of a TECE plate between the studs of a frame: the sheet of plywood (the decision of the owner 2026-12-23) or a cross-piece |
| `woutGeo` | 75 | — | Normalised parameters of an outlet: the version, the heights, the outlets (system, x), the pipe, the drain |
| `woutOpp` | 167 | — | The outlets with a TECE plate near the outlet e on the same wall: [{ st (the seat before it is sunk by the program), z, auto (it looks for… |
| `woutSeat` | 177 | в | The seat of the TECE mounting plate of the outlet f (mount-plates.js mtpSeat) with its finished face `fin`, or null (another kind, an old b… |
| `woutIssues` | 183 | в | The remarks of the mounting plate of the outlet f: [{ lvl, msg }] (mount-plates.js); an outlet of an older project has none |
| `woutElbowRec` | 190 | — | The record of the walle elbow for the pipe Ø d, thread ½″ (null until the library is known) |
| `woutPlateRec` | 192 | — | The record of the bar plate of the library (two outlets 150 apart) or null |
| `woutId` | 194 | — | The library id of an article of the TECE part 2. |
| `woutPex` | 196 | — | True when the TECE elbow is used for the outlets (PEX, the record exists) |
| `woutSummary` | 437 | — | A short text for the tooltip / the panel: the full composition of the outlet |
| `woutElbow` | 459 | — | The elbow of one outlet: the TECE wall elbow (PEX) or the parametric one (PPR / models not loaded); the pipe comes from below |
| `woutFixRows` | 491 | — | The rows of the panel of an outlet on a bar: the fixing (the plate or the kit; an outlet of an older project keeps «как в проекте» until an… |
| `woutBuildSeat` | 524 | — | An outlet on a TECE plate: the plate (or the whole kit), the elbows on it, the extension from a thread to the finished face, the Seal System |
| `woutPipeEnd` | 551 | — | Where the pipe ends in the elbow of the outlet o and where it comes from: { conn (the kind of the port: 'press' \| 'weld'), d, x, y, z, dir… |
| `woutBuildBar` | 562 | — | The mounting bar behind the outlets: the plate of the library (two outlets 150 apart, PEX) or a galvanised U channel |
| `woutStub` | 578 | — | The drain stub out of the wall: a grey pipe with a socket (DN32 / 40 / 50), horizontal |
| `woutValve` | 586 | — | The angle valve Schell on an outlet: the rosette against the finished face (the stop of the thread), the hand wheel outside, the hose outle… |
| `woutValveAt` | 590 | — | Where the rosette of the valve of an outlet stands: on the finished face, its tail in the thread; a thread that stands out of the face carr… |
| `woutBuildMod` | 592 | — | The module of the TECEprofil version: the frame (and its kit parts), the other kit, the fitting plate with the elbows, the WC module with i… |
| `woutRows` | 613 | — | Specification rows [key, name, q, unit] of an outlet |
| `woutFeeds` | 666 | в | True when an appliance port q is served by an outlet of the wall: an outlet (kind `wout`) of the same group (water / drain) within 300 mm i… |
| `woutValveFor` | 679 | в | The hose outlet [x, y, z] of the angle valve of an outlet of the wall (with the valve on) that serves the port q of the appliance e ({ s (s… |
| `woutWants` | 705 | — | True when a button «+ Вывод со стены» is offered for the appliance e: a sink, a kitchen sink, a washer that takes water (not a dryer) |
| `woutAddFor` | 710 | — | Adds an outlet for the appliance e (one undo step): at the wall between its water ports, the height by the purpose; returns the new entity… |
