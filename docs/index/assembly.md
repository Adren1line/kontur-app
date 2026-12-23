# Указатель блока assembly — Сборка по портам

Паспорт блока: `src/blocks/assembly/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/assembly/asm-core.js (404 строк)

The core of an assembly by ports: pure operations on a configuration c = { parts: [{ id, k, p, r, prm }], links: [{ a: { part, port }, b: { part, port } }] } (…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmSub` | 25 | э | The difference a − b of two 3D vectors (plumbing 1) |
| `asmDot` | 27 | э | The dot product of two 3D vectors (plumbing 1) |
| `asmCross` | 29 | в | The cross product of two 3D vectors |
| `asmUnit` | 31 | в | A 3D vector of the unit length (a zero vector stays zero) |
| `asmAt` | 36 | в | The point A moved along the direction d by s |
| `asmRotP` | 38 | в | The point p turned about the axis d (a unit vector) through the point A by the angle a, radians |
| `asmR3` | 51 | э | A point rounded to 0.001 mm (plumbing 1) |
| `asmR6` | 53 | э | A vector rounded to 6 digits (plumbing 1) |
| `asmFrame` | 55 | — | Default frame for the flow axis d: [d, branch, top] — the top up (Z, or Y for a vertical axis), the branch across (top × d) |
| `asmId` | 64 | в | A new part id: unique within the assembly (time + counter + random) |
| `asmPart` | 69 | э | A part of the configuration by id (or undefined) (mep 5, plumbing 3, shell 1) |
| `asmSel` | 71 | — | The parts of the configuration by the ids (the missing ones dropped) |
| `asmKey` | 73 | э | The key of a port reference { part, port } as a string (mep 1, plumbing 1) |
| `asmLinked` | 75 | э | The set of the keys of the ports that are connected by a link (plumbing 1) |
| `asmLinkOf` | 84 | э | The link that holds a port { part, port }, or undefined (mep 3, plumbing 3, shell 1) |
| `asmMate` | 89 | э | The other end { part, port } of the link at the port ref, or null when the port is free (mep 2) |
| `asmPortAt` | 95 | в | The port ref { part, port } of the configuration as the kit gives it (or null when the part or the port is missing) |
| `asmPortPos` | 100 | э | The point where a link joins: the position of the port ref, or null when a part or a port is missing (plumbing 1) |
| `asmFreePorts` | 105 | э | The free ports of the configuration (not linked, not closed): [{ pt, q }] in the order of the parts (plumbing 1) |
| `asmLinkEnds` | 113 | э | The links of the configuration with their parts and ports: [{ l, pa, pb, qa, qb }] (a link whose part or port is gone is skipped) (plumbing 1) |
| `asmGroup` | 128 | э | The ids of the parts connected to the part id through links (with it), for «select connected» (mep 2, plumbing 1) |
| `asmTail` | 145 | э | The ids of the parts reached from the port ref through its link and further (the tail that hangs on the port); empty when the port is free (mep 1) |
| `asmNameOf` | 166 | — | The name of a part for the messages (the kit's, or its kind) |
| `asmFixLinks` | 171 | э | Drops the links whose ports no longer meet (distance over tol, mm) or whose part is gone; returns the messages about the torn ones (plumbing 1) |
| `asmXf` | 184 | э | Applies a map { pt (point → point), vec (vector → vector) } to a part: its place, its frame and its own points (the points of a pipe; the r… (mep 1, plumbing 1) |
| `asmShift` | 194 | — | The map «shift by the vector d» |
| `asmMove` | 196 | э | Moves the parts ids by the vector d (mm); the links to the parts left behind are cut (mep 1, plumbing 1, shell 1) |
| `asmCopy` | 202 | э | Copies the parts ids (with the links between them) shifted by d; returns the new ids (mep 1, plumbing 1) |
| `asmCentre` | 220 | — | The point about which a selection turns or mirrors: the middle of the bounding box of the origins of the parts |
| `asmRotate` | 226 | э | Rotates the parts ids about the axis (a unit vector) through the point pivot (the centre of the selection by default) by deg degrees; cuts… (mep 2, plumbing 1, shell 1) |
| `asmMirror` | 234 | э | Mirrors the parts ids (all when empty) about the plane x = the centre of the selection (left ↔ right of the assembly) (plumbing 1) |
| `asmDelete` | 245 | э | Deletes the parts ids and their links; the neighbours stay where they are (mep 1, plumbing 1, shell 1) |
| `asmDisconnect` | 251 | э | Cuts the link at the port ref { part, port }; returns true when there was one (mep 1, plumbing 1) |
| `asmMeet` | 262 | — | The map that brings the port qa of a part to the port qb head to head (coaxial, facing each other): first the turn about the port qa, then… |
| `asmConnect` | 286 | э | Joins the port A (of a part that moves) to the port B: the part A turns so that the ports meet head to head (coaxial, facing each other) an… (mep 2, plumbing 1, shell 1) |
| `asmInsertAt` | 312 | э | Puts a new part of the kind joined to the free port ref: the part takes what the kit lets it inherit from the port (the system, the thread)… (plumbing 1) |
| `asmInsertFree` | 330 | э | Puts a new part of the kind at a point (free in space) with the frame r; returns it (mep 1, plumbing 1) |
| `asmAddPipe` | 339 | э | A pipe by the points pts (orthogonal runs): a part «pipe» of the Ø d in the system sys; its ends are joined to the ports a / b (refs, or nu… (plumbing 1) |
| `asmClashBoxes` | 362 | э | The intersections of the bodies of an assembly given as boxes [{ a (id of the body: «part\|…»), mn, mx, n (name) }]: two boxes of different… (plumbing 1) |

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
| `asmSys` | 105 | э | The record of a system by id (or null) (mep 5, plumbing 1, shell 1) |
| `asmSystems` | 107 | э | The ids of the registered systems, in the order of registration (mep 1, shell 1) |

### src/blocks/assembly/asm-type.js (857 строк)

The element type «asm» — an assembly: parts and the links between their ports inside one element of the level (the format of a collector node of version 2): {…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.asm` | 30 | — | Сборка |
| `asmSysOf` | 33 | — | The system record of an assembly (asmSys), or null when the system is not registered (a project of a newer version) |
| `asmViewOf` | 40 | э | The view of an assembly — what the system of the assembly gives for the kind of assembly it is (`e.view`, the record `views[e.view]` of asm… (mep 1) |
| `asmKitOf` | 45 | — | The kit of the system of an assembly (a kit without parts when the system is unknown) |
| `asmNew` | 50 | э | A new assembly of the system sysId (not yet in the document): o: { name, p, z, rot, layer } (mep 1, plumbing 1, shell 1) |
| `asmAdd` | 67 | э | Puts a new assembly of the system into the document (one undo step) and returns it; o as in asmNew, o.fill(e) fills its parts before it is… (mep 2, shell 1) |
| `asmDo` | 74 | э | One undo step over an assembly: pushUndo(), the change fn(e) of its parts and links, changed() (mep 1, shell 1) |
| `asmDet3` | 84 | — | The determinant of the axes r of a part (negative — a mirrored part) |
| `asmPartMeshes` | 98 | — | The raw meshes of the part pt of the assembly of the system Y and the key of their content: a local part (Y.local, or every part without Y.… |
| `asmBuild3` | 135 | — | The 3D of an assembly (XT.asm.build3): a group of the groups of its parts |
| `asmW` | 162 | э | The map of the axes of an assembly to the level: { pt (point [x, y, z] → [X, Y, Z]), vec (direction), inv (a level point → the axes of the… (mep 5, plumbing 2, shell 1) |
| `asmAxes` | 177 | — | The axes of the parts of an assembly in the level: [{ part, a, b, d, sock }] (see asmLibAxes; a system may give its own by `axes`) |
| `asmPortsW` | 188 | э | The ports of an assembly in the level: [{ part, id, p: [x, y, z], d, tip, free, port (the common record, asmPort) }] (mep 2, plumbing 1, shell 1) |
| `asmExtPorts` | 208 | — | The free ports of an assembly as connection points of the pipe command and of other assemblies (the format of portHooks: { k, n, s, d, p, z… |
| `asmDockGap` | 235 | — | How far the port w of another element ({ p: {x, y}, z }) is from the port q of an assembly, mm: the distance to the segment from the seat o… |
| `asmPtGap` | 242 | — | The distance from the point c to the segment [a, b], mm |
| `asmDockOf` | 252 | — | The docking record of the port ref { part, port } of an assembly, or undefined |
| `asmDock` | 257 | э | Docks the free port ref { part, port } of an assembly with the port portName of the element entId (a fixture, a riser, another assembly): t… (shell 1) |
| `asmUndock` | 266 | э | Removes the docking of the port ref; returns true when there was one (mep 1, shell 1) |
| `asmDockNear` | 275 | э | Docks the free port ref with the nearest port of another element within tol mm of it (asmDockGap; the ports of fixtures, risers, radiators,… (plumbing 2, mep 1, shell 1) |
| `asmDocks` | 295 | э | The state of the dockings of an assembly: [{ x (the record), port (the port of the other element or null), gap (mm between the two ports) }] (mep 3, shell 1) |
| `asmLevelPeer` | 311 | — | The port of the assembly of another level the record x of e is docked with through the slab, in the coordinates of the level of e: { p: {x,… |
| `asmSlabHole` | 324 | — | The holes the assembly e makes itself in the slabs: every vertical piece of a pipe that leaves the room of its level `lv` — goes under the… |
| `asmBodies` | 363 | э | The bodies of an assembly for the intersection checks, in the level: capsules { a, b, r, part } — the axis of every pipe and of every arm o… (mep 1, shell 1) |
| `asmSegGap` | 386 | — | The smallest distance between two segments [a1, b1] and [a2, b2] in 3D |
| `asmBodyHit` | 421 | — | How deep two bodies (capsules { a, b, r } or boxes { mn, mx }) go into each other, mm (≤ 0 — they do not meet) |
| `asmClash` | 439 | э | The intersections of the parts of an assembly between themselves: two parts whose bodies go into each other by more than 3 mm (shell 1) |
| `asmClashOthers` | 478 | — | The intersections of an assembly with the other elements that give their bodies (the hook `bodies` of the type): [{ e (the other element),… |
| `asmChecks` | 511 | э | The checks of an assembly: an open port (not joined, not docked, not plugged), a joint the rules forbid or allow only through a transition… (mep 1, shell 1) |
| `checkRule('assembly')` | 566 | — | порядок 79 |
| `asmSummary` | 577 | э | The composition of an assembly in short: { parts, pipes, fits, fixes (fasteners), len (mm of pipes), ds (the diameters), free (open ports),… (mep 1, shell 1) |
| `asmSpecRows` | 598 | э | The specification rows of an assembly, part by part: [{ sec, key, name, u, q }] (the rows of the system, or one row by the label of a part) (shell 1) |
| `asmPlanSegs` | 616 | — | The plan segments of an assembly: [{ a: {x, y}, b: {x, y}, d, sock, vert (a vertical piece: a point in the plan) }] |
| `asmCaptions` | 630 | — | The captions of the pipes of an assembly on the plan (Ø and what the system adds: the slope of a sewer piece): [{ t, s (the screen point),… |
| `XT.asm` | 650 | — |  |

### src/blocks/assembly/asm-variants.js (117 строк)

The variants «auto / manual» of a system (decision of the owner, 2026-12-18): the project keeps both the auto route of a system (the elements a generator lays:…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `asmVariantKind` | 26 | э | Registers a system that has the two variants (plumbing 1) |
| `asmVariantKinds` | 30 | э | The keys of the registered variants (shell 1) |
| `asmLvKey` | 32 | — | The id of the current level as the key of the store |
| `asmVarRec` | 34 | — | The record of the variant key of the current level (or null); make — create it when missing |
| `asmVarHas` | 53 | — | Whether the element e belongs to the variant which ('auto' \| 'man') of the key |
| `asmVariantOf` | 59 | э | The active variant of the key on the current level: 'auto' (the default, a project without the record) or 'man' (mep 1, shell 1) |
| `asmVariantInfo` | 64 | э | The state of the variants of the key on the current level: { on, auto (elements of the auto route), man (assemblies), kept (elements kept a… (mep 1, shell 1) |
| `asmVariantSet` | 77 | э | Makes the variant which ('auto' \| 'man') of the key active on the current level, by one undo step: the elements of the variant that was act… (mep 1, shell 1) |
| `asmAutoBlock` | 109 | э | For a generator of the auto route of the key: the reason it must not lay the route now ('' — it may) (plumbing 2) |

### src/blocks/assembly/index.js (59 строк)

Публичный API блока assembly; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.
