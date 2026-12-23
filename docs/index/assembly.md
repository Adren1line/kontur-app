# Указатель блока assembly — Сборка по портам

Паспорт блока: `src/blocks/assembly/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/assembly/asm-core.js (442 строк)

The core of an assembly by ports: pure operations on a configuration c = { parts: [{ id, k, p, r, prm }], links: [{ a: { part, port }, b: { part, port } }] } (…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmSub` | 25 | э | The difference a − b of two 3D vectors (plumbing 1) |
| `asmDot` | 27 | э | The dot product of two 3D vectors (plumbing 1) |
| `asmCross` | 29 | э | The cross product of two 3D vectors |
| `asmUnit` | 31 | э | A 3D vector of the unit length (a zero vector stays zero) |
| `asmAt` | 36 | э | The point A moved along the direction d by s |
| `asmRotP` | 38 | в | The point p turned about the axis d (a unit vector) through the point A by the angle a, radians |
| `asmSegGap` | 51 | э | The smallest distance between two segments [a1, b1] and [a2, b2] in 3D |
| `asmR3` | 89 | э | A point rounded to 0.001 mm (plumbing 1) |
| `asmR6` | 91 | э | A vector rounded to 6 digits (plumbing 1) |
| `asmFrame` | 93 | — | Default frame for the flow axis d: [d, branch, top] — the top up (Z, or Y for a vertical axis), the branch across (top × d) |
| `asmId` | 102 | в | A new part id: unique within the assembly (time + counter + random) |
| `asmPart` | 107 | э | A part of the configuration by id (or undefined) (mep 8, plumbing 3, shell 1) |
| `asmSel` | 109 | — | The parts of the configuration by the ids (the missing ones dropped) |
| `asmKey` | 111 | э | The key of a port reference { part, port } as a string (mep 1, plumbing 1) |
| `asmLinked` | 113 | э | The set of the keys of the ports that are connected by a link (plumbing 1) |
| `asmLinkOf` | 122 | э | The link that holds a port { part, port }, or undefined (mep 4, plumbing 3, shell 1) |
| `asmMate` | 127 | э | The other end { part, port } of the link at the port ref, or null when the port is free (mep 2) |
| `asmPortAt` | 133 | в | The port ref { part, port } of the configuration as the kit gives it (or null when the part or the port is missing) |
| `asmPortPos` | 138 | э | The point where a link joins: the position of the port ref, or null when a part or a port is missing (plumbing 1) |
| `asmFreePorts` | 143 | э | The free ports of the configuration (not linked, not closed): [{ pt, q }] in the order of the parts (plumbing 1) |
| `asmLinkEnds` | 151 | э | The links of the configuration with their parts and ports: [{ l, pa, pb, qa, qb }] (a link whose part or port is gone is skipped) (plumbing 1) |
| `asmGroup` | 166 | э | The ids of the parts connected to the part id through links (with it), for «select connected» (mep 2, plumbing 1) |
| `asmTail` | 183 | э | The ids of the parts reached from the port ref through its link and further (the tail that hangs on the port); empty when the port is free (mep 1) |
| `asmNameOf` | 204 | — | The name of a part for the messages (the kit's, or its kind) |
| `asmFixLinks` | 209 | э | Drops the links whose ports no longer meet (distance over tol, mm) or whose part is gone; returns the messages about the torn ones (plumbing 1) |
| `asmXf` | 222 | э | Applies a map { pt (point → point), vec (vector → vector) } to a part: its place, its frame and its own points (the points of a pipe; the r… (mep 1, plumbing 1) |
| `asmShift` | 232 | — | The map «shift by the vector d» |
| `asmMove` | 234 | э | Moves the parts ids by the vector d (mm); the links to the parts left behind are cut (mep 1, plumbing 1, shell 1) |
| `asmCopy` | 240 | э | Copies the parts ids (with the links between them) shifted by d; returns the new ids (mep 1, plumbing 1) |
| `asmCentre` | 258 | — | The point about which a selection turns or mirrors: the middle of the bounding box of the origins of the parts |
| `asmRotate` | 264 | э | Rotates the parts ids about the axis (a unit vector) through the point pivot (the centre of the selection by default) by deg degrees; cuts… (mep 2, plumbing 1, shell 1) |
| `asmMirror` | 272 | э | Mirrors the parts ids (all when empty) about the plane x = the centre of the selection (left ↔ right of the assembly) (plumbing 1) |
| `asmDelete` | 283 | э | Deletes the parts ids and their links; the neighbours stay where they are (mep 1, plumbing 1, shell 1) |
| `asmDisconnect` | 289 | э | Cuts the link at the port ref { part, port }; returns true when there was one (mep 1, plumbing 1) |
| `asmMeet` | 300 | — | The map that brings the port qa of a part to the port qb head to head (coaxial, facing each other): first the turn about the port qa, then… |
| `asmConnect` | 324 | э | Joins the port A (of a part that moves) to the port B: the part A turns so that the ports meet head to head (coaxial, facing each other) an… (mep 2, plumbing 1, shell 1) |
| `asmInsertAt` | 350 | э | Puts a new part of the kind joined to the free port ref: the part takes what the kit lets it inherit from the port (the system, the thread)… (plumbing 1) |
| `asmInsertFree` | 368 | э | Puts a new part of the kind at a point (free in space) with the frame r; returns it (mep 1, plumbing 1) |
| `asmAddPipe` | 377 | э | A pipe by the points pts (orthogonal runs): a part «pipe» of the Ø d in the system sys; its ends are joined to the ports a / b (refs, or nu… (plumbing 1) |
| `asmClashBoxes` | 400 | э | The intersections of the bodies of an assembly given as boxes [{ a (id of the body: «part\|…»), mn, mx, n (name) }]: two boxes of different… (plumbing 1) |

### src/blocks/assembly/asm-ed.js (600 строк)

The editor of an assembly without drawing: the logic of the interaction that the constructor of the collector node had (plumbing/manifold-ed.js) — the command…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `edAdd` | 52 | — | The sum a + b of two 3D vectors |
| `edSub` | 54 | — | The difference a − b of two 3D vectors |
| `edMul` | 56 | — | The vector a scaled by s |
| `edRnd` | 60 | — | The value rounded to the step s (as is when s is 0) |
| `edDot` | 62 | — | The dot product of two 3D vectors |
| `edPlaneRnd` | 64 | — | The point p of the plane pl (a plane with u, v) rounded to the grid of the step s along u and v from its point o |
| `edRnd1` | 69 | — | The value rounded to 0.1 |
| `asmEdNums` | 75 | э | The numbers of a typed text: the comma is the decimal separator («10,5» is 10.5), several numbers are separated by a space or «;» («10,5;0;… (plumbing 1) |
| `asmEdLegs` | 84 | — | Orthogonal legs from a to b: x, then y, then z (the points after a) |
| `asmEditor` | 103 | э | The editor of an assembly over the state st and the adapter V (mep 1, plumbing 1) |

### src/blocks/assembly/asm-lib.js (229 строк)

The kit of the parts that come from the library of models (blocks/catalog, model.json) — the common supplier of the kinds for the systems whose parts are manuf…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ASM_AXES` | 18 | — | The axes of a new part: the axes of the assembly |
| `asmLocal` | 24 | — | The point (x, y, z) of the model of a part in the axes of the assembly |
| `asmLocalDir` | 29 | — | The direction (x, y, z) of the model of a part in the axes of the assembly |
| `asmRecOf` | 34 | э | The record of the library a part stands for ('lib': prm.rec; 'run': prm.sock — the record of its socket), or null (plumbing 3, mep 1) |
| `asmRecPort` | 36 | — | The data of the port id of a record: the port of the record joined with its pipe data (meta.pipe: kind 'sock' \| 'spig', stop) |
| `asmRunExt` | 41 | — | How far the end b of a piece 'run' stands beyond the length of its pipe: the socket length minus the stop (0 for a plain tube), mm |
| `asmDet` | 47 | — | The determinant of the frame of a part: negative for a mirrored part (its model is drawn with the winding flipped) |
| `asmLibKit` | 57 | э | The kit of library parts for a system (see AsmKit in asm-core.js) (plumbing 2) |
| `asmLibLabel` | 122 | э | A short label of a library part: the name of its record, or «Труба Ø50 × 500» (plumbing 1) |
| `asmRecCentre` | 128 | — | The model point «centre» of a record (meta.c: where the axes of its ports meet), or the middle of its ports |
| `asmLibAxes` | 139 | э | The axes of a library part in the axes of the assembly: [{ a, b, d, sock }] — a segment from the tip of every port to the centre of the mod… (plumbing 1) |
| `asmLibBuild` | 164 | э | The 3D of a library part into the mesh builder mb (the axes of the assembly): the model of the record at the place and in the frame of the… (plumbing 2) |
| `asmLibReady` | 200 | э | The key of the readiness of the model file of a library part (the 3D is rebuilt when the file arrives) (plumbing 2) |
| `asmThru` | 205 | — | The two ports of a part that lie on one line and look apart (the run of a tee, a coupling, a pipe), or null: [id1, id2] |
| `asmAxisOf` | 222 | — | The unit direction of the axis of a straight part from its port a to its port b (null for a part without the two ends) |

### src/blocks/assembly/asm-ops.js (527 строк)

The operations of the core of an assembly that the collector constructor did not have: the chain (insert and go on from the free port of the new part), the bra…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmCutLens` | 31 | э | The pieces of a run of the length L from the stock lengths lens (longest first): whole stock pipes and one cut one — one cut pipe when the… (plumbing 1) |
| `asmShiftBy` | 56 | — | The map «shift by the vector d» |
| `asmGap` | 58 | — | The distance between two points |
| `asmSpan` | 60 | — | The distance between the ports a and b of a part (0 when one is missing) |
| `asmLoops` | 67 | — | Whether the tail (ids of parts) that hangs on the port `port` of the part id comes back to the part through another of its ports (a loop) |
| `asmSafe` | 76 | — | Runs an operation fn over the configuration c and, when it fails (ok false), puts the parts and the links back as they were: a failed opera… |
| `asmFits` | 83 | — | The verdict of a joint is «may be joined as it is» |
| `asmPlace` | 87 | — | Moves the part pt so that its port portId stands at the point P and looks along dOut (a unit vector outward) |
| `asmInsertPort` | 96 | — | Puts a new part of the kind joined by its port portId to the free port ref (asmInsertAt chooses the port by its number) |
| `asmAim` | 115 | э | Turns the part id about the axis of its port pivot so that its port `port` looks to the direction dir as near as the turn allows (the branc… (mep 1, shell 1) |
| `asmChain` | 145 | э | The chain: puts a new part of the kind into the free port ref (as asmInsertAt) and names the port to go on from — the free port of the new… (mep 1, shell 1) |
| `asmPipeFor` | 165 | — | The pipe part of the system for the length len: { kind, prm } with the stock length it is cut from (the shortest stock that is not shorter)… |
| `asmLine` | 183 | э | «Line → pieces»: the straight run from the point A to the point B (the axes of the assembly) of the pipes of DN d is cut into the stock len… (mep 1, shell 1) |
| `asmLine0` | 187 | — | The work of asmLine (the configuration may be left half-changed when it fails: asmLine restores it) |
| `asmSetLen` | 293 | э | The length of a piece of a pipe: sets the length len (mm) of the part id — the stock length of the series is taken for it (the shortest tha… (mep 2, shell 1) |
| `asmSetLen0` | 297 | — | The work of asmSetLen (the configuration may be left half-changed when it fails: asmSetLen restores it) |
| `asmBranch` | 355 | э | The branch into a cut of a pipe: the straight piece id is divided in two and the part tee ({ kind, prm } — a tee of the series) stands in t… (mep 1, shell 1) |
| `asmBranch0` | 359 | — | The work of asmBranch (the configuration may be left half-changed when it fails: asmBranch restores it) |
| `asmSwap` | 435 | э | The replacement of a part within its family: the part id becomes the part repl ({ kind, prm }: an elbow 45° instead of 30°, a tee of anothe… (mep 2, shell 1) |
| `asmSwap0` | 439 | — | The work of asmSwap (the configuration may be left half-changed when it fails: asmSwap restores it) |

### src/blocks/assembly/asm-ports.js (107 строк)

The port of an assembly part, the registry of the joint rules and the registry of the systems

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmPort` | 29 | в | The port q of a kind as the common record (see the header): the fields the kind gave stay, the common ones are added |
| `asmJoint` | 53 | э | Registers a rule of the joint of the port kinds a and b (conn of asmPort; the order of the pair does not matter; the same pair of the same… (plumbing 3) |
| `asmJointOf` | 64 | э | The verdict of the joint of two ports: { st: 'ok' \| 'via' \| 'bad' \| 'free', why, via, seat, rule } (mep 3, plumbing 3, shell 1) |
| `asmJoints` | 79 | э | The registered joint rules as [{ a, b, n }] (for the help and the tests) (shell 1) |
| `asmSystem` | 100 | э | Registers a system of assembly parts (the same id replaces the earlier record) (plumbing 3) |
| `asmSys` | 105 | э | The record of a system by id (or null) (mep 7, plumbing 2, shell 1) |
| `asmSystems` | 107 | э | The ids of the registered systems, in the order of registration (mep 1, shell 1) |

### src/blocks/assembly/asm-route-fit.js (771 строк)

One chain of a route without branches: from the port of the sink (a socket that takes the line) against the flow to the port of a source, both of them immovable

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rtAngle` | 23 | э | The angle between two unit vectors, degrees |
| `rtLen` | 25 | э | The length of a vector |
| `rtTurn` | 27 | — | The unit vector u turned towards v (in their plane) by deg degrees; u itself when the two are parallel |
| `levelDir` | 39 | — | The level direction of the azimuth az (degrees) that rises by the slope s |
| `rtAz` | 44 | э | The azimuth of a vector in the plan, degrees 0…360 |
| `azDiff` | 49 | в | The difference of two azimuths, degrees 0…180 |
| `templateDirs` | 60 | — | The unit directions of a template (against the flow) |
| `layTemplate` | 105 | — | Lays a template out from the point P0: x = { s, yaw: [], L: [] } |
| `gauss` | 131 | — | Solves the dense system M x = b in place (Gauss with the choice of the row); returns x or null when it is singular |
| `boundedStep` | 158 | — | The step dx (lo ≤ dx ≤ hi) that makes A·dx = b and is the least of ½dxᵀH dx − gᵀdx: an active set of the bounds |
| `fitChain` | 234 | в | Fits the template T between the immovable ends |
| `templateRise` | 379 | в | How much the template T can rise from its start to its end, by the lengths drawn (T.est): { lo, hi } mm — with the least slope and the shor… |
| `chainDeflection` | 390 | в | The largest turn of a joint of a chain that is laid out (T, lay), degrees: a pipe in the sockets of its two ends, two fittings joined direc… |
| `rtSegDist` | 404 | в | The distance from the point p to the segment [a, b] |
| `rtSimplify` | 411 | э | The points of the polyline Q left after the small breaks (nearer than eps to the straight line) are dropped (Douglas — Peucker); the indices |
| `snapAz` | 432 | — | The azimuths a drawn segment of the azimuth az may take: the nearest ones of every base (degrees, modulo 45), the nearest first: [{ az, d }] |
| `combos` | 447 | — | The combinations of the lists (one item of each, an item has its cost c), the cheapest first, not more than cap: [{ v: [items], c }] |
| `bendWays` | 471 | — | The ways to make a turn of fi degrees with the angles of the series: [{ th: [angles], uni, c (the cost) }] |
| `bendList` | 479 | — | The list of bendWays |
| `portKind` | 513 | — | The kind of a port direction for a template: level, vertical or neither |
| `chainTemplates` | 521 | в | The templates of the line Q (the points against the flow: Q[0] — the start port, the last — the port of the source) between the port direct… |

### src/blocks/assembly/asm-route-parts.js (443 строк)

What the solver of the sketched routes (asm-route.js) stands on: the graph of a sketch and its trees of the flow (routeTree), the geometry of the parts of a se…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ROUTE` | 13 | э | The settings of the search (not the data of a series), mm: far — a way moved farther than this is marked, near — a way moved no farther tha… |
| `routeTree` | 38 | в | The trees of the flow of the graph g = { nodes: [{ id, p, port? |
| `routeSeries` | 128 | э | What the solver needs of the series Y (asmSys) by the DN: the legs and the angles of the elbows, the geometry of the tees — read from the p… (mep 1) |
| `routePart` | 202 | э | A part of the series placed so that its port `inId` stands at P and looks against w (w — the way of the line through it), and its port `out… (mep 1) |
| `routeCut` | 236 | э | A run of the length all from the stock lengths of the series Y of DN d: the seat-to-seat lengths of its pieces — whole pipes and a rest tha… |
| `rtInside` | 256 | в | Is the point p ([x, y]) in the polygon of the plan |
| `polyHas` | 258 | — | The test of rtInside: the ray to the right crosses the sides an odd number of times |
| `polyGap` | 268 | — | The distance in the plan from the segment a–b ([x, y]) to the polygon, mm: negative inside (by how much the nearer end or the middle lies i… |
| `clipZ` | 287 | — | The part of the segment a–b between the heights z0 and z1: [a', b'] or null |
| `routeHits` | 302 | э | What the body { a, b, r, level (a level piece of a pipe), thru (it may go through the holes in the studs), bare (the radius without the ins… |

### src/blocks/assembly/asm-route-guide.js (420 строк)

The way round for a sketched route («Собрать», asm-route.js): where no template of the drawn line passes between what stands on the level, rgGuide looks for a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rgHeap` | 17 | э | A binary heap of numbers by their costs |
| `rgField` | 69 | — | The field of what stands in the way of a pipe of DN d: at(ix, iy) → { iv: [[lo, hi, soft]] (the heights of the axis that are taken), walls:… |
| `rgGuide` | 149 | в | The ways round for a chain of DN d |

### src/blocks/assembly/asm-route-way.js (955 строк)

One chain of a sketched route («Собрать», asm-route.js): the search of its way among what stands on the level

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rwDist` | 25 | э | The distance from the point p to the polyline Q |
| `rwNearOn` | 32 | э | The nearest point of the polyline Q to p |
| `rwEdgeAt` | 49 | э | The segment of the sketch of the chain nearest to the point p |
| `rwSources` | 63 | — | The places along the line `me` where a branch of the chain ch may leave it, for the ways round: at 45° to both sides, wherever a tee fits:… |
| `rwGap` | 92 | — | The distance from t to the interval p |
| `rwLowered` | 97 | — | The drawn points of the chain lowered so that the lines that join it can fall to it (zmax: [{ at (a node), z }]), and what follows them dow… |
| `rwBases` | 111 | — | The azimuths (modulo 45°) of the walls near the line and of its two ports |
| `rwPlane` | 134 | — | The planes a drawn segment a–b has to lie on: along a wall — in front of its face at the distance of the clamp of the series, inside it — w… |
| `rwNear` | 171 | э | The obstacles near the line Q only: the search asks them thousands of times |
| `rwRed` | 189 | — | The reducers from the socket of the start s to the line of DN d: { items, p, d (the seat and the direction after them), parts(id) } or null |
| `rwBodies` | 206 | — | The bodies of a laid chain: capsules { a, b, r, pipe, dir (the number of its direction), i (the number of the part from the start) } |
| `rwBodyHits` | 235 | э | What the bodies of the candidate c go into: { hard, soft } — the lists of routeHits (the deepest first) with the body b, by the obstacles `… |
| `rwTeeDn` | 273 | в | The DN of the branch of a tee on the line d for a chain of DN b: the same one, or the next one the series has a tee for |
| `rwTees` | 280 | в | The tees a chain k may join the line `me` by, near the junction Pj: the starts for layChain, the nearest and the usual ones first |
| `rwSearch` | 391 | в | The candidates of a chain, the cheapest first: { list: [cand], why (the reason when the list is empty) } |

### src/blocks/assembly/asm-route-why.js (153 строк)

The words of the solver of the sketched routes (asm-route.js): the reason a chain is not assembled — the nearest try to a success with its number and what to d…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rwMm` | 10 | э | A number for a message: whole millimetres |
| `rwSlope` | 13 | — | A slope as a text: «0,02» |
| `rwSoft` | 18 | в | The remarks of a chain about what it passes by: the furniture and the faces of the walls, one of a kind |
| `rwNoRoom` | 40 | в | The reason a branch has no place on its line: the longest free stretch and what the tee needs |
| `rwTooLow` | 66 | в | The reason «not enough height»: the outlet leaf is `have` mm over the place the chain may begin at (S), the slope and the fittings lack `mm… |
| `rwReason` | 82 | в | The reason a chain is not assembled, by what the tries lacked: the nearest one to a success, with the number and what to do |

### src/blocks/assembly/asm-route.js (823 строк)

The solver of a sketched route («Собрать» of the MEP mode): the lines drawn by hand between the ports of the fixtures and of the riser → the parts of a series…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `routeSolve` | 42 | э | Assembles the graph g (routeTree) of the series R (routeSeries) round what stands in the way (env) (mep 1) |
| `routeSteps` | 52 | э | routeSolve by portions: a generator that yields { done, all } (the chains laid and all of them) every few milliseconds and returns the same… (mep 1) |

### src/blocks/assembly/asm-type.js (825 строк)

The element type «asm» — an assembly: parts and the links between their ports inside one element of the level (the format of a collector node of version 2): {…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.asm` | 30 | — | Сборка |
| `asmSysOf` | 33 | — | The system record of an assembly (asmSys), or null when the system is not registered (a project of a newer version) |
| `asmViewOf` | 40 | э | The view of an assembly — what the system of the assembly gives for the kind of assembly it is (`e.view`, the record `views[e.view]` of asm… (mep 1) |
| `asmKitOf` | 45 | — | The kit of the system of an assembly (a kit without parts when the system is unknown) |
| `asmNew` | 50 | э | A new assembly of the system sysId (not yet in the document): o: { name, p, z, rot, layer } (mep 2, plumbing 1, shell 1) |
| `asmAdd` | 67 | э | Puts a new assembly of the system into the document (one undo step) and returns it; o as in asmNew, o.fill(e) fills its parts before it is… (mep 2, shell 1) |
| `asmDo` | 74 | э | One undo step over an assembly: pushUndo(), the change fn(e) of its parts and links, changed() (mep 1, shell 1) |
| `asmDet3` | 84 | — | The determinant of the axes r of a part (negative — a mirrored part) |
| `asmPartMeshes` | 98 | — | The raw meshes of the part pt of the assembly of the system Y and the key of their content: a local part (Y.local, or every part without Y.… |
| `asmBuild3` | 135 | — | The 3D of an assembly (XT.asm.build3): a group of the groups of its parts |
| `asmW` | 162 | э | The map of the axes of an assembly to the level: { pt (point [x, y, z] → [X, Y, Z]), vec (direction), inv (a level point → the axes of the… (mep 8, plumbing 2, shell 1) |
| `asmAxes` | 177 | — | The axes of the parts of an assembly in the level: [{ part, a, b, d, sock }] (see asmLibAxes; a system may give its own by `axes`) |
| `asmPortsW` | 188 | э | The ports of an assembly in the level: [{ part, id, p: [x, y, z], d, tip, free, port (the common record, asmPort) }] (mep 3, plumbing 2, shell 1) |
| `asmExtPorts` | 208 | — | The free ports of an assembly as connection points of the pipe command and of other assemblies (the format of portHooks: { k, n, s, d, p, z… |
| `asmDockGap` | 236 | — | How far the port w of another element ({ p: {x, y}, z }) is from the port q of an assembly, mm: the distance to the segment from the seat o… |
| `asmPtGap` | 243 | — | The distance from the point c to the segment [a, b], mm |
| `asmDockOf` | 253 | — | The docking record of the port ref { part, port } of an assembly, or undefined |
| `asmDock` | 258 | э | Docks the free port ref { part, port } of an assembly with the port portName of the element entId (a fixture, a riser, another assembly): t… (shell 1) |
| `asmUndock` | 267 | э | Removes the docking of the port ref; returns true when there was one (mep 1, shell 1) |
| `asmDockNear` | 276 | э | Docks the free port ref with the nearest port of another element within tol mm of it (asmDockGap; the ports of fixtures, risers, radiators,… (plumbing 2, mep 1, shell 1) |
| `asmDocks` | 296 | э | The state of the dockings of an assembly: [{ x (the record), port (the port of the other element or null), gap (mm between the two ports) }] (mep 3, shell 1) |
| `asmLevelPeer` | 312 | — | The port of the assembly of another level the record x of e is docked with through the slab, in the coordinates of the level of e: { p: {x,… |
| `asmSlabHole` | 325 | — | The holes the assembly e makes itself in the slabs: every vertical piece of a pipe that leaves the room of its level `lv` — goes under the… |
| `asmBodies` | 364 | э | The bodies of an assembly for the intersection checks, in the level: capsules { a, b, r, part } — the axis of every pipe and of every arm o… (mep 2, shell 1) |
| `asmBodyHit` | 387 | — | How deep two bodies (capsules { a, b, r } or boxes { mn, mx }) go into each other, mm (≤ 0 — they do not meet) |
| `asmClash` | 405 | э | The intersections of the parts of an assembly between themselves: two parts whose bodies go into each other by more than 3 mm (shell 1) |
| `asmClashOthers` | 444 | — | The intersections of an assembly with the other elements that give their bodies (the hook `bodies` of the type): [{ e (the other element),… |
| `asmChecks` | 479 | э | The checks of an assembly: an open port (not joined, not docked, not plugged), a joint the rules forbid or allow only through a transition… (mep 1, shell 1) |
| `checkRule('assembly')` | 534 | — | порядок 79 |
| `asmSummary` | 545 | э | The composition of an assembly in short: { parts, pipes, fits, fixes (fasteners), len (mm of pipes), ds (the diameters), free (open ports),… (mep 1, shell 1) |
| `asmSpecRows` | 566 | э | The specification rows of an assembly, part by part: [{ sec, key, name, u, q }] (the rows of the system, or one row by the label of a part) (shell 1) |
| `asmPlanSegs` | 584 | — | The plan segments of an assembly: [{ a: {x, y}, b: {x, y}, d, sock, vert (a vertical piece: a point in the plan) }] |
| `asmCaptions` | 598 | — | The captions of the pipes of an assembly on the plan (Ø and what the system adds: the slope of a sewer piece): [{ t, s (the screen point),… |
| `XT.asm` | 618 | — |  |

### src/blocks/assembly/asm-variants.js (117 строк)

The variants «auto / manual» of a system (decision of the owner, 2026-12-18): the project keeps both the auto route of a system (the elements a generator lays:…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmVariantKind` | 26 | э | Registers a system that has the two variants (plumbing 1) |
| `asmVariantKinds` | 30 | э | The keys of the registered variants (shell 1) |
| `asmLvKey` | 32 | — | The id of the current level as the key of the store |
| `asmVarRec` | 34 | — | The record of the variant key of the current level (or null); make — create it when missing |
| `asmVarHas` | 53 | — | Whether the element e belongs to the variant which ('auto' \| 'man') of the key |
| `asmVariantOf` | 59 | э | The active variant of the key on the current level: 'auto' (the default, a project without the record) or 'man' (mep 2, shell 1) |
| `asmVariantInfo` | 64 | э | The state of the variants of the key on the current level: { on, auto (elements of the auto route), man (assemblies), kept (elements kept a… (mep 1, shell 1) |
| `asmVariantSet` | 77 | э | Makes the variant which ('auto' \| 'man') of the key active on the current level, by one undo step: the elements of the variant that was act… (mep 2, shell 1) |
| `asmAutoBlock` | 109 | э | For a generator of the auto route of the key: the reason it must not lay the route now ('' — it may) (plumbing 2) |

### src/blocks/assembly/index.js (69 строк)

Публичный API блока assembly; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.
