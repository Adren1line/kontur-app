# Указатель блока electrical — Электрика

Паспорт блока: `src/blocks/electrical/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/electrical/auto-wiring.js (175 строк)

Wire to a light as soon as it is assigned to a switch key, merged into the existing line of that key

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `segX2` | 18 | э | провод к светильнику при назначении клавиши (с объединением в дерево той же клавиши) и пересечения коммуникаций: трубы — обводы, кабели — о… (plumbing 1) |
| `mdist` | 29 | — |  |
| `keyWires` | 30 | — |  |
| `wireCrossCount` | 33 | — |  |
| `autoKeyWire` | 46 | э | attach light l to the switched line of its key: nearest point of the key's existing tree (switch, lights, any point on their wires) (samples 1, shell 1) |
| `unKeyWire` | 161 | э | (shell 1) |

### src/blocks/electrical/backboxes.js (624 строк)

The backboxes behind sockets, switches and wall panels: the models of the library (catalog/backbox.js) put together into a block of posts, the knock-outs opene…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `boxMarkOf` | 34 | в | The new value of an old `blk.box` ('auto' for a kind that named only the material of the wall) |
| `boxWall` | 37 | — | The wall a device stands on, or null (a column, no host) |
| `inHollow` | 39 | — | Does the device stand in a hollow wall (plasterboard on a frame) |
| `devBackbox` | 49 | в | The record of the backbox of a device: the mark chosen in the block or the usual one for its wall; null — no box (a surface mounted block,… |
| `inBtBox` | 57 | — | Is the block one support in a box of BTicino (`blk.inst`, bticino.js): one rectangular box for the whole block |
| `devBoxCount` | 59 | — | Number of the boxes of a device (posts of the block, else the number of the kind) |
| `boxHalf` | 68 | в | Half of the niche of one box of a layout along the wall and in height, mm: a round one or a rectangular one (`meta.w` × `meta.h`, bticino.j… |
| `boxLayout` | 80 | в | The boxes of a device in its frame |
| `boxSlots` | 110 | — | Free knock-outs of the walls of the boxes that look up (or down): { post, id, x (of the conduit), kx, kz, y, dir, d, dMax (the whole plate… |
| `wrapPts` | 134 | — | The points of the axis of a conduit that goes past the box and comes into it from the other side, in the plane of the wall [x, z]: the knoc… |
| `slotGap` | 151 | — | The least distance between the axes of two conduits that come into the knock-outs a and b (the entry at 45° and the drop over it), mm: the… |
| `besideFree` | 182 | — | May the conduit of a device drop beside its box, x mm from the axis along the wall: inside the wall, clear of its openings, of the studs th… |
| `wrapSlots` | 220 | — | The oblique knock-outs of the other side of the boxes that a conduit may come into past them, its drop beside all the boxes of the block |
| `boxEntries` | 237 | — | Which knock-out every conduit of a device comes into |
| `boxRoom` | 293 | в | How many conduits Ø16 a device takes from above without their touching one another: a tree of cables brings no more to one device while the… |
| `entryOf` | 301 | — | The device at an end of the cable (st — the start) and its entry there (boxEntries): { d, E } |
| `boxEndKey` | 307 | в | The part of the key of the 3D of a cable that follows its entries into the boxes: the knock-outs at its ends |
| `boxBareEnd` | 313 | в | The length of the cable w without its conduit at its start (st) or end, mm: from the knock-out to the straight drop; 0 — the conduit comes… |
| `boxChase3D` | 326 | в | The chase of a drop in 3D: it goes along the conduit (its shift along the wall and its arcs) from the device to the place where the conduit… |
| `boxReach` | 374 | в | Half of the place the boxes of a device take on the wall, mm: { x — along it, z — in height }; null — no boxes |
| `boxSlotX` | 384 | в | The place of the drop of the cable w at a device with boxes, mm along the wall from the axis of the device; null — no box takes it |
| `boxEndPts` | 397 | в | The corners of the end of a conduit at a device with boxes: out of the knock-out, the foot of the entry, the depth of the drop (past the bo… |
| `boxConduitEnd` | 431 | — | The end of a conduit at a device with boxes for an axis that comes to the place of the device: the drop moved over its knock-out, the entry… |
| `putBackboxes` | 451 | в | Puts the boxes of a device into a mesh builder in the frame of the device: joined sides with their locks and tunnels, open knock-outs where… |
| `backboxGroup` | 485 | в | The boxes of a device as a group of its 3D (null — a device without boxes or one that does not stand on a wall) |
| `backboxKey` | 492 | в | What the 3D of the boxes depends on besides the device: the wall (the choice of the box), the loaded model, the open knock-outs |
| `boxWallHoles` | 512 | в | The holes of the boxes in the host wall (XT.dev.wallPass): a row of blind round holes by the niche of the maker, with slots between the joi… |
| `farSkin` | 547 | — | Thickness of what closes the far side of a wall behind a box (plaster, boards), mm: a box must not reach it |
| `boxDepthIssues` | 565 | в | Checks of the depth of the boxes: the niche deeper than the wall; the box of another device behind this one, back to back |
| `boxEntryIssues` | 611 | в | Checks of the conduits of a device: a cable larger than any knock-out of its box, more conduits than free knock-outs on both sides |

### src/blocks/electrical/box-frame.js (159 строк)

The boxes of the devices and the frame of the framed walls: the niches the studs are fitted to (XT.dev.frameBodies — building/walls/frame-bodies.js) and the re…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `boxNiche` | 28 | — | What a device takes in its wall and on its face |
| `framedHost` | 95 | — | The framed wall a device stands on, or null |
| `devFrameBodies` | 104 | в | The niche of a device for the frame of its wall (XT.dev.frameBodies): a box from the face into the wall |
| `devFrameIssues` | 131 | в | The remarks about the boxes on the studs that must stay (the rule «dev-frame») |

### src/blocks/electrical/bticino-3d.js (127 строк)

The 3D of a block BTicino Living Now (bticino.js): the plate of side and middle strips, the bars behind the covers, the mechanisms with their covers and the su…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `btRecs` | 18 | — | The models a block is put together of |
| `btKey` | 22 | в | What the 3D of a block depends on besides itself: are its models loaded (mechKey) |
| `strips` | 32 | — | The strips of the plate: { x — the middle along the block, w — the width, mid — a middle one }, and the middles of the modules between them |
| `btMeshes` | 47 | в | The meshes of a block of the series as a group in the frame of the device (blkMeshes) |

### src/blocks/electrical/bticino.js (644 строк)

BTicino Living Now: a block is a support frame (or a row of them) with modules clicked into it, not a row of posts 71 mm apart

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `btCap` | 34 | — | Modules a support block holds |
| `btSup` | 36 | в | The size of the support of a block; a value the way of installation does not have — the nearest one (the check tells about it) |
| `btPlateRec` | 41 | в | The record of the plates (one for all of them) |
| `btSupRec` | 43 | в | The support frame of a block |
| `btArts` | 46 | — | Articles of the kind k: [{ rec, a }] |
| `btMech` | 49 | — | The article of the mechanism i of a block: the chosen one, else the first one of its kind; null — the series has no such mechanism |
| `btColored` | 55 | — | A full article or a cover with the letter of the colour: 'K•4141' → 'KW4141' |
| `btLetter` | 57 | — | The letter of the colour of the covers in an article: W, G, M |
| `btPlate` | 62 | в | The plate of a block: { art, L, H, front, fin } — the article, the outline along and across, how far its face stands out, the finish |
| `btLayout` | 75 | в | Where the mechanisms of a block stand |
| `keysBy` | 98 | — | The keys of a block as they are bound to the lights and cables: { key id → [mechanism, number of the key] } (switchKeys) |
| `btFit` | 105 | — | Fits the list of the mechanisms to the support: blanks fill the free modules and give way to the mechanisms, a wide mechanism does not lie… |
| `rebind` | 149 | — | Moves the lights and the cables bound to the keys of a block after its mechanisms |
| `btNorm` | 166 | в | Fills in what a block of the series must have; what does not fit is left as it is (btIssues) |
| `btHas` | 196 | — | Is there a mechanism of the series for the kind of a device |
| `btNew` | 203 | — | A new block |
| `btFrom` | 223 | в | The block of a device just given this series (it had posts): the mechanisms go on the supports, the kinds the series has not are left for t… |
| `btLeave` | 257 | в | The block of a device just given another series: the mechanisms without the blanks on 1–5 posts |
| `remember` | 286 | — | Remembers the series and the way of installation for the next device |
| `newBlk` | 299 | э | The block of a device placed now or given another kind: of the series chosen last, or of the one the device has (commands 1, shell 1) |
| `btInstName` | 366 | — | The way of installation in words, inside a sentence |
| `tryMech` | 371 | — | A copy of a block with the mechanism i replaced, on the same support: does it fit |
| `bestArt` | 379 | — | The widest article of the kind k that fits in the place of the mechanism i: it keeps the width when it can |
| `artName` | 385 | — | The name of an article for a list |
| `supChoices` | 387 | — | The supports a block can be given: [value, name] |
| `btBoxes` | 402 | — | Records of the boxes of BTicino for the support of a block |
| `btBox` | 409 | в | The box of a block in the way 'bt': the chosen mark or the one for the wall |
| `btPanel` | 414 | в | The panel of a block of the series (blkPanel) |
| `dec` | 474 | — | A size with the decimal comma |
| `btOnSet` | 481 | в | After a `blk.*` field of a block of the series was edited (onBlockFieldSet) |
| `family` | 533 | — | One mechanism in its versions of 1, 2 and 3 modules: 'K4001' and 'K4001M2A', 'K•4141' and 'K•4141-3' |
| `refit` | 535 | — | Fits a block after an edit and moves what is bound to its keys |
| `btSpec` | 542 | в | Rows of the specification of a block (blkSpec): the support, the plate, the mechanisms with their covers and blanks, the boxes |
| `btWhy` | 576 | — | What does not fit in a block, in words; '' — all is well |
| `btIssues` | 593 | в | The remarks about a block of the series with the buttons that put it right: what cannot be put together (a project made elsewhere or edited… |
| `btDeepest` | 639 | в | The deepest mechanism of a block: { name, back, gap } — back — the depth behind the finish, gap — the place for the wires it needs |

### src/blocks/electrical/cable-hops.js (1052 строк)

The cables of a level laid clear of one another (wr1)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sidePitch` | 31 | — | The gap between the axes of two conduits side by side, mm: the holders touch (the width B of a holder); without holders — 4 mm between the… |
| `crossGap` | 33 | — | The least distance of the axes of two conduits that cross, mm |
| `cross2` | 35 | — | The cross product of two vectors in plan |
| `dist2` | 37 | — | The distance of two points in plan, mm |
| `meet2` | 39 | — | The crossing of the line p + u t with the line q + v t; null — they are nearly parallel |
| `moveStart` | 46 | — | Moves the start of the corners C by v: the first leg goes along with it, a step in its middle where the next leg cannot take it up |
| `flip` | 60 | — | The corners from the other end when on |
| `wireRuns` | 62 | — | The cables of the open level with their corners and their ends: the ends stand on their own places |
| `dropLanes` | 202 | — | The places of the drops along their walls (`E.lane` — how far a drop steps aside from its entry): the drops of one face stand by the pitch… |
| `endTake` | 284 | — | What the bend into the drop takes of the leg at the end i of the cable, mm; more — the height added to the drop |
| `Cells` | 292 | — | Things in the plan by squares of 400 mm |
| `wallRoom` | 319 | — | How far the leg from a along u (n — across it) that goes in a wall may move aside: [least, greatest], mm; null — it is not in a wall |
| `wireStackPass` | 336 | в | The cables that lie on one line move side by side, the pitch is the width of their holders: every leg takes the nearest place along its lin… |
| `heldEnd` | 439 | — | Is an end of the leg k held by a device (the leg cannot simply move aside with it)? |
| `canShift` | 441 | — | Has the leg k the length for the steps at its held ends? |
| `shiftLeg` | 451 | — | The corners with the leg k moved by o across: its neighbours reach to it, at a device — a step beside the device |
| `heightAt` | 482 | — | The height of the cable W at the way s: the level of laying, the levels of the places where it goes past something, the ramps between them |
| `hopLevel` | 501 | — | Adds a level dz over the way s0…s1 of the cable: levels too close for their ramps become one, a level near an end goes on to the end (the d… |
| `nearWay` | 537 | — | The places of the cable W near a straight piece (or a point) of another thing: the way along W where the axes are nearer than `gap` in plan |
| `heightRange` | 591 | — | The lowest and the highest point of the cable on the way s0…s1 |
| `hopObstacles` | 603 | — | What stands in the way of the cables besides them: pipes (their axes and radii) and beams (the space over their soffit) |
| `underBeam` | 626 | — | The ways of the cable under a beam: [from, to] while its axis is within m of the plan of the beam |
| `polySign` | 656 | — | +1 — the corners of the polygon go counter-clockwise, −1 — clockwise |
| `layRun` | 659 | — | The cable as obstacles for the next ones: its pieces with their heights, its drops |
| `levelRun` | 702 | — | Finds the heights of the cable W clear of everything laid; returns the cables whose drops stand in its way (they must begin lower and are l… |
| `hopList` | 753 | — | The crossings of the finished cable for the holders, the specification and the checks (`R.hops`) |
| `runAxis` | 784 | — | The axis of the cable in space: the drops with their entries into the boxes, the way along the plan with its heights, every bend an arc |
| `tidy3` | 880 | — | The points of a polyline in space without the ones on straight lines |
| `rowBends` | 901 | — | The radii of the corners (`W.rk`): conduits that turn side by side turn round one centre — the outer one has a larger radius, so the row ke… |
| `wireHopPass` | 957 | в | The heights and the axes of all the cables (`wireStackPass` has laid them in plan): a cable that crosses another one, a pipe or a beam goes… |
| `wireHopSpec` | 1027 | в |  |
| `wireHopsKey` | 1044 | в | Part of the 3D cache key of a wire: its hops (so the tube is rebuilt when a crossing appears/disappears) |

### src/blocks/electrical/cables.js (151 строк)

Cables, corrugated conduits, colours by purpose

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cableOD` | 38 | э |  |
| `gofraFor` | 49 | э |  |
| `WKN` | 53 | в |  |
| `wireKind` | 68 | в |  |
| `wireCat` | 141 | — | Colour category of a wire: sock / light / pow / weak / lv / feed |
| `wireColor` | 142 | э | (view2d 1, view3d 1) |

### src/blocks/electrical/comb-n.js (186 строк)

The blue comb bus N and the feed-in terminals of the combs (TASK-ph1, the sample of the owner `use-3pn.jpg`: «Системы 3P+N» — the white comb BS9 3/12 of the ph…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `combTop` | 43 | — | Top of the housing of the phase comb above the face of the windows: 3P (EKF PIN, 13.5 + 0.4) / 1P (the model, 4.3) |
| `barBot` | 45 | — | Bottom of the bar N above the face of the windows |
| `combWin` | 57 | в | The axis of the windows under a comb (the place `comb3D` lays the comb on): the depth of the windows of the first device of the run, the hi… |
| `combNBox` | 73 | в | The box of the bar N over a run a…b (3D; for the clash check of the wires, `panelBoxes`) |
| `nShift` | 79 | — | The housing of the comb N over a 3P comb stands behind its housing (15.5 mm wide, 2 mm behind the axis of the windows) |
| `combsTop` | 81 | в | The top of the combs of a run above the face of the windows (the ducts between the rows stand clear of it) |
| `combN3D` | 87 | в | The blue comb N over a run a…b: the bar above the phase comb and a pin down into every pole N (xs — the x of the poles, 3D) |
| `feedInBox` | 102 | в | The body of a feed-in terminal over the pole x (3D), in front of the axis of the windows: on the phase comb — on its housing, on the comb N… |
| `feedIn3D` | 115 | в | A feed-in terminal over the pole x (3D): on the phase comb (in front of the bar N) or on the bar N (`onN`); the body with the screw on top,… |
| `combNSvg` | 136 | в | The comb N on the front drawing: a blue strip of `h` mm with its top at y, the teeth down to the clamps of the poles N |
| `feedInSvg` | 152 | в | A feed-in terminal on the front drawing: the body (12 mm wide) with the screw, its bottom at y |
| `combNSpec` | 164 | в | The comb N and the feed-in terminals in the list of parts: pieces of 12 poles (BS9 1/12 NA) for the runs; terminals 3P on the 3P combs, 1P… |

### src/blocks/electrical/ceiling-lights.js (350 строк)

Lights in ceilings: cut-outs, profile collisions, stretch-ceiling platforms and reinforcement

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ceilLights` | 25 | — |  |
| `ceilTracks` | 35 | — |  |
| `ceilSpotZones` | 39 | в | The holes of the recessed spots of a plasterboard ceiling: [{ p, r }] — the place and the radius with the clearance of the hole (the layout… |
| `spotCut` | 44 | — |  |
| `spotHits` | 49 | э | which GKL profiles does a recessed spot hit? (samples 1) |
| `spotClamps` | 57 | — | The clamps of a recessed spot against the profiles of its plasterboard ceiling: the seat of the spot (spot-models.js spotSeat) when the hol… |
| `ceilSpotCuts` | 62 | в | The round holes the spots drawn by a model make in a ceiling: [{ p, r }] (the sheet and the film are really cut: the reflector is seen in t… |
| `ceilExtras` | 71 | — |  |
| `addCeilLightParts` | 184 | э | Exploded / parts view of a ceiling: profile frame, platforms and reinforcement for the lights (added to XT.ceil.parts3) (building 1) |
| `addCeilSpotHoles` | 195 | э | Cut-outs for recessed spots in a GKL ceiling (added to XT.ceil.build3) (building 1) |
| `ceilLightsKey` | 208 | э | 3D cache key part: lights and tracks in the ceiling (building 1) |
| `drawCeilLightsOverlay` | 222 | э | Plan overlay: GKL profile layout, spot collisions with profiles, stretch-ceiling platforms (called from XT.ceil.draw) (building 1) |
| `spotWays` | 302 | — | The buttons of the remark «the spot is on a profile»: the ways of the ceiling that really free this spot |
| `lightCeilIssues` | 319 | в | The remarks about the lights in the ceilings: a hole on a profile, a clamp on a profile, a light without its ceiling, the tracks |

### src/blocks/electrical/checks-electrical.js (199 строк)

Checks of the electrical block (docs/validation.js runs them): flush boxes in columns and load-bearing / RC / plasterboard walls, devices under a beam, wall ch…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('dev-box')` | 39 | — | the walk over the visible elements (sweep 'ents', see blocks/building/checks-building.js) |
| `checkRule('dev-frame')` | 82 | — | A box or a flush panel on a stud of a framed wall that must stay (box-frame.js); the remark carries its buttons (`acts`) |
| `checkRule('dev-beam')` | 91 | — | порядок 34 |
| `checkRule('wire-bearing-wall')` | 104 | — | порядок 36 |
| `checkRule('fix-socket')` | 131 | — | the fixture is plumbing, the data scanned is the sockets: see the header |
| `checkRule('furn-socket')` | 146 | — | furniture with a 230 V consumer (SERVO-DRIVE power supply): the socket next to it and its group (furn-load.js) |
| `checkRule('wire-branch')` | 170 | — | порядок 60 |
| `checkRule('switches')` | 184 | — | порядок 62 |
| `checkRule('dev-host')` | 185 | — | порядок 64 |
| `checkRule('wire-routes')` | 186 | — | порядок 66, есть stage |
| `checkRule('level-risers')` | 187 | — | порядок 68 |
| `checkRule('power-supplies')` | 188 | — | порядок 74 |
| `checkRule('led-connected')` | 189 | — | порядок 75 |
| `checkRule('pendant-height')` | 190 | — | порядок 85 |
| `checkRule('ceiling-lights')` | 191 | — | порядок 84 |
| `checkRule('lcalc')` | 192 | — | порядок 92 |

### src/blocks/electrical/dev-host.js (156 строк)

Wall-mounted devices (sockets, switches, panels, data outlets…) stay on the face of their wall

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `isWallDev` | 19 | — |  |
| `nearestWallFace` | 22 | э | The nearest visible wall to point p, with the place on it: { w, t, side } or null (finishes 2, commands 1) |
| `facePlace` | 51 | — | Point on the wall face and the rotation of a device that faces out of it |
| `devHostFlip` | 65 | в | The host wall of a device was flipped (its ends swapped, building flipWall): the place along the wall is counted from the other end, the si… |
| `rehostDevices` | 74 | — | Puts every wall device back on its wall face |
| `uiHooks.onChanged` | 127 | — |  |
| `wallGap` | 135 | — | The gap, mm, between a point and the surface of the nearest straight wall (Infinity when there is none) |
| `devHostIssues` | 140 | в | Issues: wall devices that are not on a wall: no wall at their place (the gap to the surface is told) |

### src/blocks/electrical/dev-xt.js (242 строк)

XT.dev — the element type «dev» (a device: socket, switch, light, panel, junction box, … and the ventilation terminals and units of kind vterm) in the registry…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.dev` | 39 | — |  |
| `devFields` | 169 | — | Simple fields of a device for the properties table (XT.dev.fields) |
| `devPanel` | 221 | — | Properties panel of a device (XT.dev.panel): the system or the group data, the light options (devCfgPanel), the panel of its kind (DEVK[kin… |
| `devPanelAfter` | 239 | — | Button row of a device under the properties table (XT.dev.panelAfter) |

### src/blocks/electrical/device-series.js (207 строк)

Wiring-device series (Schneider AtlasDesign / ArtGallery / flush): palettes, frame materials, block defaults and panel rows

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `shade` | 16 | э | электроустановка Schneider Electric AtlasDesign (рамки и механизмы — модели библиотеки, 83×83 / 154×83 / 225×83 …) и ArtGallery (рамки 83,5… (building 1) |
| `GAL_FMAT` | 58 | в |  |
| `SER_OWN` | 74 | э | The series whose frames and mechanisms are the user's own models (core/skins.js); what has no model is drawn as AtlasDesign (shell 2) |
| `SER_BT` | 76 | в | BTicino Living Now: a support with modules, not posts (bticino.js) |
| `serKey` | 77 | э |  |
| `blkNorm` | 87 | в |  |
| `framePal` | 116 | в |  |
| `mechHex` | 125 | в |  |
| `defBlk` | 126 | э | (samples 4, plumbing 1, shell 1, view3d 1) |
| `blkSize` | 142 | в | frame / insert outline sizes, as in the catalogue |
| `SERIES` | 151 | в | Wiring-device series (frames + mechanisms) |
| `frameNote` | 160 | — | What a frame of the maker has besides its name: the numbers of posts when not all five, the protection |
| `blkSeriesRows` | 163 | в | Series-dependent rows of the block panel: mechanism colour, frame material/colour, frame size |

### src/blocks/electrical/devices-3d.js (507 строк)

3D models of socket/switch blocks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `faceMB` | 35 | — | детальные электроустановочные изделия: евророзетка (Schuko, заземляющие контакты, шторки), RJ45 (кейстоун, контакты, шторка), ТВ (F-разъём)… |
| `rrRing2` | 46 | — |  |
| `circRing` | 75 | — |  |
| `RRN` | 83 | — |  |
| `fRing` | 84 | — |  |
| `insPlate` | 92 | — | insert plate 56×56 |
| `mechSocket2` | 105 | — |  |
| `lidIP44` | 140 | — | The hinged transparent cover IP44 over a socket with its face at T |
| `mechModel` | 159 | — | A post with a mechanism of the library (mech-models.js): the model near the camera, its plain stand-in with the sizes of the model from afa… |
| `mechKey2` | 209 | — |  |
| `mechRJ2` | 250 | — |  |
| `mechTV2` | 285 | — |  |
| `mechBlank2` | 301 | — |  |
| `frameS` | 317 | — | frame: a thin flat profile, the stand-in of a frame of the library with its thickness T and window `win`: one per post, or (ArtGallery, wid… |
| `frameModel` | 359 | — | The frame of the library (frame-models.js) near the camera, a flat frame of the same outline from afar and while the file is loading |
| `blkMeshes` | 372 | э | (shell 1, view3d 1, views 1) |
| `blkBoxes3D` | 443 | э | The backboxes of a block in the frame of the device (the exploded view of the element card) (shell 1) |
| `blkSpec` | 448 | в |  |

### src/blocks/electrical/devices.js (430 строк)

Modular wiring devices: mechanisms, back boxes, the block panel, keys of switches

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MODK` | 35 | э | Kinds of posts: n — the name, f — socket / switch / any, weak — no 230 V in it, port — what it is connected to (PORTS) (shell 1) |
| `modGroup` | 69 | в | Groups of the list of the posts |
| `DEF_MODS` | 71 | э | (samples 4, commands 1, plumbing 1, shell 1, view3d 1) |
| `boxChoices` | 87 | в | Choices of the property «Подрозетник»: by the wall, the boxes of the library, a surface mounted block |
| `mechRows` | 93 | — | Rows of the panel about the mechanism of the sockets: the version (the terminals, the shutters) or the remark that its shape is taken from… |
| `keyRows` | 100 | в | Rows of the panel with the lights of every key of a block and the list to give it one more |
| `blkPanel` | 124 | э | (shell 1) |
| `onBlockFieldSet` | 177 | в | Called by the property forms after a `blk.*` field of a socket/switch block was edited |
| `MOD2K` | 213 | э | (view2d 1) |
| `postMods` | 246 | э | (view2d 1) |
| `modF` | 247 | в |  |
| `hasSock` | 248 | в |  |
| `keyName` | 249 | э | (shell 1) |
| `drawBlkPosts` | 253 | э | (view2d 1) |
| `migrate.step(order 62)` | 424 | — |  |
| `migrate.step(order 97)` | 428 | — | the kinds of a box named by the material of the wall → the marks of the library boxes |

### src/blocks/electrical/din-kinds.js (1042 строк)

The devices of the panel as data: one record — one kind (a new device is a new record here and its model in the library, no code)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `DIN_GROUPS` | 17 | в | Groups of the choice of a device: [key, name] |
| `bus_` | 32 | — | A module of the smart home on a wired bus: the key, the name, the article, its poles and tail, the width, the clamps on top and at the bott… |
| `auto_` | 50 | — | A device of the automation: the key, the name, the group, the article, its poles, the width, the rating, the designation, the model, the sc… |
| `DIN_KINDS` | 67 | в | The records of the kinds, in the order of the choice |
| `dinKind` | 1010 | э | The record of a kind |
| `dinKindAdd` | 1012 | — | Adds or replaces records of kinds (the tests; a set of devices loaded as data) |
| `dinRole` | 1026 | э | Has the kind the role in the wiring of the panel (`role` of its record) |
| `dinArt` | 1033 | э | The internal article of a device: ЭМ-<kind>-<poles>-<rating>[-<tail>] — ЭМ-АВ-1P-C16, ЭМ-УЗО-2P-40/30-A, ЭМ-АВДТ-1P+N-C16/30; built from th… |

### src/blocks/electrical/din-modules.js (752 строк)

Modular devices of a panel on a DIN rail (35 mm), drawn by the models of the library (section «electrical», type «din»): which model a kind takes — the record…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `modPoles` | 24 | э | Number of clamps along the row (the levers, the screws, the terminals of the wiring): of the record of the kind, else one per module, up to… |
| `railSeat` | 38 | — | The seat of a library model on the rail (`meta.rail`): `z` — the axis of the rail in the item frame, `y` — the plane the flange faces of th… |
| `dinModelOf` | 47 | в | The library record of the model of a kind: the id in the record of the kind (one, or by the width), or null |
| `dinReach` | 61 | в | How far a device reaches above and below the axis of the rail, mm: of its model, else the ordinary 45. |
| `dinModelsKey` | 73 | в | Which of the models of the panel are loaded: part of the 3D key of the panel (a loaded model rebuilds the panel) |
| `dinCell` | 89 | в | The cell of the stages of a panel for `mb.spot`: all its devices change the stage together |
| `dinStages` | 96 | э | Draws the stages of a device: `cell` — the cell of the panel (null — the near stage only: the tab «3D»), `mode` — 'mid' leaves out the near… |
| `printed` | 112 | — | A text printed on a face: a rectangle of 2 triangles with a texture; q = [x0, d, z0, x1, z1] in the frame of the model, at — the place of t… |
| `DIN_FINE` | 124 | э | Up to this measure of `mb.spot` a device stands in its detailed form (about 1.5 m), farther — in the light one (`lite` of the model) |
| `printedFace` | 129 | — | The print of a device by the places of its model (`meta.print`): one picture for the whole face (`dinPrint`), the places are cut out of it… |
| `modelModule3D` | 154 | — | A device by its model: stretched across so that its width is exactly the width of its place (less a seam of 0.2 mm; a model with `meta.fixe… |
| `dinTerminals` | 233 | в | The wire windows of a device by the ports of its library record, in the coordinates of the panel 3D (x across, y depth, z up): [{ t, b }] p… |
| `modArt` | 257 | в | The internal article of a device of the panel; of the terminals N / PE — of what they are built of (`stripArt`) |
| `module3D` | 269 | в | A device in 3D by its model |
| `combModelOf` | 273 | — | Library record of the comb bus (library `electrical` / `din`, `meta.kinds` has `comb`) or null |
| `combPhases` | 283 | в | Phases of the comb bus over a run of breakers: the choice of the row (`S.x.panel.comb[row]`: '1p' / '3p'), else «авто» — 3 when the run has… |
| `comb3pD` | 298 | — | The 3P comb bus (PIN, a pitch of 17.8 mm) over xa…xb: the record of the library `meta.kinds` ['comb3'] (comb-3p-bus, built in SolidCraft, t… |
| `comb3Spec` | 332 | в | The 3P comb bus in the list of parts: the pieces (poles of every run) are cut from bars of 1 m (`meta.comb.perBar` poles a bar, by EKF pin-… |
| `COMB1` | 360 | в | The place of a single-row comb (em4): the pins stand in the rear of the windows of the clamps (`pin` — behind their axis), a wire that feed… |
| `combBar` | 371 | в | A single-row comb PIN (the phase comb 1P and the blue comb N — one model `em-gr-1p`): the housing stretched over the run, a pin in every po… |
| `comb3D` | 397 | в | A comb bus over a run of breakers of a row, from the library model: the run xa…xb has n = round((xb − xa) / 17.5) poles |
| `rail3D` | 425 | в | The DIN rail 35 × 7.5 of a row (the model `em-rail-35`, tools/sc-pe.py): whole periods of 25 mm with a slot, the rest — a plain strip at bo… |
| `duct3D` | 446 | в | The cable duct between rows (a setting of the panel): the bottom on the plate, the walls of teeth, the lid over them |
| `screwSvg` | 476 | — | A clamp of the front view, like on the device: the square window of the clamp and the big screw head with a cross slot (Pozidriv) in it; (x… |
| `fitText` | 489 | — | A text that keeps inside the width wd (squeezed by `textLength` when the estimate is wider); anchor — 'middle' (x — the centre) or 'start'… |
| `moduleSvg` | 525 | в | Front view of a module for the drawing (mm), like the front of the real device: the clamp zones top and bottom with the cross screws (one p… |
| `dinSchemeSvg` | 712 | в | The scheme of a kind for its properties: the clamps on top and at the bottom with their marks, the symbol of a pole between them, the box o… |

### src/blocks/electrical/elec-api.js (86 строк)

Writes into the key S.elec that the block `electrical` owns, as functions: other blocks call these instead of assigning S.elec themselves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `elecSet` | 10 | э | S.elec = o: assigns this very object (samples 1) |
| `elecGroupsSet` | 14 | э | S.elec.groups = arr: assigns this very array (samples 2, shell 1) |
| `elecCurSet` | 18 | э | S.elec.cur = n: the current group (samples 2) |
| `elecReserveSet` | 22 | э | S.elec.reserve = v (shell 1) |
| `elecJointsSet` | 26 | э | S.elec.joints = v (shell 1) |
| `elecColorBySet` | 30 | э | S.elec.colorBy = v (shell 1) |
| `elecGroupWireColor` | 39 | э | Assigns the colour of the wires of a group (`wc`; '' — «авто», as before) (shell 1) |
| `elecGroupPhase` | 55 | э | Assigns the phase of a group (`ph` 1…3 — L1…L3 by hand; 0 / anything else — «авто»: the group is spread by `groupPhases`) (shell 1) |
| `elecWireColor` | 67 | — | Assigns the colour of one cable route (`wc`; '' — «как у группы») |
| `elecDefMethodSet` | 72 | э | S.elec.defMethod = v (shell 1) |
| `elecCoverSet` | 76 | э | S.elec.cover = v (shell 1) |
| `elecSockMethodSet` | 80 | э | S.elec.sockMethod = v (samples 2, shell 1) |
| `elecConduitClipsSet` | 84 | э | S.elec.conduitClips = v: the snap-in holders of the conduit on (not false) / off (shell 1) |

### src/blocks/electrical/furn-load.js (58 строк)

230 V consumers that furniture carries (hook `XT.<type>.elecLoad`: furniture with SERVO-DRIVE — the Blum power supply, 72 W) and the socket that feeds them

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FURN_SOCKET_REACH` | 14 | в | How far from the furniture a socket still feeds it, mm (a socket at the back wall behind the cabinet); inside the footprint is always near |
| `isFeed` | 18 | — | A device that can feed a 230 V consumer: a socket (not a low-current one) or an electrical outlet of 230 V |
| `furnConsumers` | 28 | в | The consumers of furniture and their sockets (cached per version of the document) |
| `furnSocketW` | 54 | э | Power of the furniture that a socket feeds, W (0 for any other device): added to the load of the group of that socket (shell 1) |

### src/blocks/electrical/junction-boxes.js (674 строк)

Junction boxes of the wiring: the size from the number of cables coming in, what is joined to what inside, the load

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `jbType` | 83 | — | The kind of a box device: set by hand, else by the place (plasterboard wall — for hollow walls) |
| `wiresAt` | 90 | — | Cables fixed to a box device (no routes needed) |
| `jbSeries` | 93 | э | The size of a box device: by hand, else the smallest with enough entries (view2d 1) |
| `jbFlush` | 102 | в | The size of a wall box that is sunk into the wall; null — a surface one |
| `idop` | 105 | — |  |
| `coresOf` | 107 | — |  |
| `devPw` | 112 | в | Power of a device, W: its own value, else the default of its kind; 0 for anything that is not a device |
| `isBoxDev` | 115 | в | True for a junction box device (it owns no group of its own) |
| `wn` | 116 | — |  |
| `jbPick` | 119 | — | The smallest box of the series for n cables with conduits up to gmax |
| `jbAll` | 125 | э | All boxes with their contents and checks (cached by the document version) (shell 1) |
| `jbOfDev` | 138 | в |  |
| `jbAtPoint` | 140 | в | The box at a free end of a wire (a joint on the route), if any |
| `pk` | 144 | — |  |
| `build` | 146 | — |  |
| `jbSig` | 374 | в | Signature of a box for the 3D cache |
| `jbPanelHTML` | 385 | — | The connection table of a box for its panel |
| `jbBind` | 434 | — | Panel bindings: reassigning an outgoing cable to another incoming one |
| `jbIssues` | 451 | в | Issues of all boxes |
| `jbSpec` | 473 | в | Specification rows: boxes by size and the clamps |
| `jbFrame` | 505 | в | The frame of a box in plan coordinates: c — the centre of the lid face, u / v — along the sides, w — the lid normal (outwards); the body go… |
| `jbEntries` | 542 | в | The entries of a box: all the slots of the series ({a, b, sa, sb} — position and outward direction) and the slot of each cable (by the side… |
| `jbEntryPt` | 598 | в | The point of the entry of a cable (outside the cone), plan coordinates |
| `jbPorts` | 605 | э | The entries of a box device for snapping and routing: [{k, p (plan), z}] — the point outside each entry (view2d 1) |
| `jbPortAt` | 617 | э | The entry of a box under the point p (plan), if any: {dev, k, p, z} (commands 1) |
| `jbWireKey` | 629 | в | 3D cache key part of a wire: the boxes it comes into (their contents change its conduit ends and the boxes it draws) |
| `initJunctionBoxes` | 643 | э | The box devices get the model with their contents and the connection table (shell 1) |

### src/blocks/electrical/led-lines.js (863 строк)

Lighting of shelves and niches («Подсветка», ПОДСВЕТКА) — one tool: a click on a niche (or on anything that offers lighting lines: XT[type].ledSegs(e, mode) —…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.ledline` | 48 | — | Подсветка (LED-лента) |
| `ledFeed` | 55 | э | The point where the power comes to a strip: by the property `feed` (start / end / middle of the length / a point of the strip nearest to `f… (shell 1) |
| `ledJoin` | 111 | — | The place where a wire joins the strip itself at the point `p` of the plan: the nearest point of the strip within `tol` mm |
| `ledFeedText` | 128 | — | The feed point in words for the ведомость and the callout: «начало · X 1200, Y 340, Z 2200 мм» |
| `captionTypes` | 142 | — | Types whose captions the callouts keep off: every type with the hook labelBox, except the strips themselves (see ledCalloutAll) |
| `captionBoxes` | 150 | — | Screen boxes of the captions on the plan that are read through the hook labelBox of their types (query by type, R5) |
| `ledOverlap` | 162 | — | Area of the overlap of the box r with the box q grown by 4 px (0 — no overlap) |
| `ledPlace` | 174 | — | The callout of one strip: the first of the places (the middle of the longest segment, the side, the distance) where its box does not cover… |
| `ledCalloutAll` | 229 | — | The callouts of all strips of the plan, placed one after another in the order of the model: each strip keeps off the captions of the other… |
| `ledCallout` | 263 | э | The callout of a strip on the screen: the leader and the two lines placed beside the middle of the longest segment, on the first of the fre… (shell 1) |
| `ledGlyph` | 272 | — | The drawing of a strip in plan units (mm) for the scale k (px per mm): pen, dash, colour, the ticks across both ends of every segment and t… |
| `ledInfo` | 296 | в | The data of a strip line for the ведомость: length (m), W/m, V, colour temperature, profile (kind and name), number of segments, first point |
| `ledSegs` | 314 | — | Segments of a line: from its object (src) by the mode, or its own points |
| `ledLen` | 329 | — |  |
| `ledCfg` | 330 | — |  |
| `feedFields` | 337 | — | Fields of the manual feed point (the point is made from the start of the strip when it is not set yet) |
| `ledWires` | 352 | — | The wires of the electrics that are joined to a strip (`from` / `to` = its id): they end at its feed point |
| `ledGroupW` | 361 | — | The input power of a strip from the group of the panel, W at 230 V: the power of the strip (W/m × length) over the efficiency of the power… |
| `ledConn` | 371 | — | The state of the connection of a strip: the number of the wires that end at its feed point, and the group it is in |
| `ledIssues` | 380 | в | The check «the strip is not connected»: a strip that has no wire at its feed point and no group of the panel (the load of the strip is not… |
| `followLedWires` | 399 | — | The wire ends follow the feed points of the strips after every change (the strip follows its niche, the feed is changed in the properties) |
| `afterChange(order 5)` | 418 | — | → followLedWires |
| `initLedPorts` | 420 | э | Snap ports of the plan: the feed point of every strip is a point the cable of the electrics snaps to (shell 1) |
| `XT.ledline` | 439 | — |  |
| `mkLedLine` | 741 | — | Command ПОДСВЕТКА: a click on a niche / shelf — lines where they belong; elsewhere — a free line by two points |
| `defineTools: ledline` | 856 | — | Подсветка полок и ниш (LED-лента в профиле) |

### src/blocks/electrical/lights.js (798 строк)

Light fittings: kinds, parameters, 3D models, light settings panel

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `LCD` | 65 | э | (view3d 1) |
| `lcOf` | 78 | в | Light options of a lamp with the defaults of its kind filled in, as a copy: reading never writes into the document (use lcEdit to change) |
| `migrate.step(order 96)` | 84 | — | a project is opened: lamps get their light options once (viewing no longer writes them) |
| `lcEdit` | 88 | в | The light options stored in the element (made complete, so that they can be changed in place): the only writer of e.lc |
| `ceilAt` | 95 | э | (samples 4) |
| `ceilKindAt` | 104 | в |  |
| `lathe` | 109 | — | Solid of revolution about a vertical axis: prof = [[radius, z], ...] from one end to the other |
| `globe` | 120 | — | Sphere as a lathe (opal globes, joints) |
| `lightMesh` | 129 | э | (view3d 1) |
| `devCfgPanel` | 628 | э | light options panel (shell 1) |

### src/blocks/electrical/mech-models.js (314 строк)

The mechanisms of the wiring devices as models of the library (section «electrical», type `mech`): which model a post of a block takes, the groups of its parts…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `inAdapter` | 35 | — | The record of a mechanism of AtlasDesign put into the frame of ArtGallery by the adapter |
| `adapterArt` | 41 | в | The article of the adapter ArtGallery |
| `monoLast` | 44 | — | The devices without a frame go after the ordinary mechanisms: the first article is what a new post gets |
| `kindArts` | 49 | — | Articles of the kind k: [{ rec, a }]; `a.mod` — the kind an article is of (a record without it has one article for all its kinds) |
| `mechRec` | 70 | в | The record of the model a post is drawn by, or null (the kind has no model and is drawn by devices-3d) |
| `postMech` | 81 | в | The mechanism of a post of a block: the record, the article by the chosen version (`blk.vers`, for the power sockets — `blk.term`) or the f… |
| `blkMechs` | 96 | — | The mechanisms of the posts of a block (postMech), null at a post without a model |
| `postVersions` | 102 | в | The versions a post can be given: [value, label] for a select; [] — the kind has one version at most, or the block is of another series |
| `defVers` | 115 | в | The versions a new block gets: the first article of every post in its series ({ post: version }); the power sockets keep «не указано» |
| `blkPosts` | 124 | — | Kinds of the posts of a block |
| `blkMono` | 126 | в | Is a block one device without a frame (the thermostat GAL00••38) |
| `unMono` | 128 | в | The devices without a frame give way to the ordinary mechanisms of their kinds in a block of several posts |
| `mechIds` | 135 | — | Ids of the models a mechanism is put together of: its own one and the records with the common parts (`meta.use`) |
| `mechReady` | 137 | в | Are all the models of a mechanism loaded |
| `mechSink` | 147 | в | How deep into the wall the mechanism is moved from the plane of the finish, mm: 0 with a frame; without a frame (the flush series) its face… |
| `partSurf` | 153 | в | The surface of a part of a record by its `meta.surf`: the glass of a face, a shining sign; null — an ordinary part |
| `skinOf` | 158 | в | The colours of the parts of a face that are not in the colour of the mechanism (`meta.skin`): those of the colour named, or the first ones |
| `mechPut` | 170 | в | Puts the parts of a mechanism into a mesh builder in the frame of the device (x along the wall, y into the wall, z up): its own ones and th… |
| `mechKey` | 194 | в | What the 3D of a device depends on besides itself: are the models of its mechanisms and of its frame loaded |
| `mechVersions` | 202 | в | The versions of the socket a block can be given (`blk.term`): [value, label] for a select; [] — the block has no such socket or is of anoth… |
| `mechArt` | 212 | в | The article of a post by its version and colour: 'ATN000143'; the dots stay when the maker has no such colour; '' — the version is not chos… |
| `mechDepthIssues` | 228 | в | The check of the depth of the backbox: the mechanism itself, and the place for the wires behind it (`wireGap`, GOST 7396.1-89, sheet C2a: a… |
| `mechCatalogIssues` | 264 | в | What the maker does not have: the number of posts of the chosen frame, the colour of a chosen mechanism, a mechanism IP44 for the frame Aqu… |

### src/blocks/electrical/panel-boxes.js (88 строк)

The enclosures of the panel: records of the library (section «electrical», type «panelbox», tools/sc-din.py) — a new enclosure is a new record, no code

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PBOX_MOUNT` | 13 | в | Mountings: key → the name, the letters of the article (ЭЩ-…), in — it is set into the wall |
| `boxesOf` | 22 | в | The enclosures of a mounting by the number of modules |
| `boxPick` | 33 | в | The enclosure of a mounting: of the number of modules chosen (the next larger when there is no such one), or by the places needed; the larg… |
| `boxArt` | 39 | в | The internal article of an enclosure: ЭЩ-В-24, ЭЩ-Н-12, ЭЩ-IP65-12, ЭЩ-С-36 |
| `boxNicheOf` | 46 | в | The place an enclosure takes in the wall, mm: by the material of the wall (the niche in a frame wall is smaller than in masonry) |
| `box3D` | 58 | в | Draws an enclosure (y — from the face of the wall, z0 — its bottom): the box, the frame, the cover, the door open by 105° or closed |
| `boxSeen` | 85 | в | Is the inside seen through the door: a glazed door, or none at all |

### src/blocks/electrical/panel-front.js (446 строк)

The front drawing of the panel (the «Сборка» tab of the panel and the inserted drawing «Щит» of a sheet), drawn like a wiring diagram of a fitter (the sample o…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PF_COMBN` | 43 | в | Room for the strip of the comb N above the phase comb strip, mm of the drawing (TASK-ph1) |
| `pfTop` | 54 | — | The room above the axis of every row of the drawing for the modules and what stands on them: 45 (half a module) + the comb strip (`PF_COMB`… |
| `pfSw` | 69 | — | Width of the line of a wire on the drawing by its section, mm: half the outer diameter (`wireDia`), 1.2…2.6 |
| `pfPhase` | 78 | — | The phase of a wire L: `w.ph` (`panelWires` gives every wire L its phase: the pole of a three-phase device, the phase of the group — TASK-p… |
| `pfMark` | 89 | — | The marking of a wire (the same on both ends): the outgoing line of a group — «4», «N4», «PE4»; the other wires — the phase («L1»…«L3»), «N… |
| `pfCells` | 99 | — | The cells of a marker sleeve: every digit is a cell coloured by the code, the letters together are one cell («PE», «N», «MC») |
| `pfStyle` | 103 | — | The style of a wire: colour, width, dash (PE) — from the one table of the cores of the panel (`PANEL_CORE`, the same in 3D) |
| `pfPlan` | 118 | в | The layout of the wires on the front drawing of the panel |
| `pfPathD` | 375 | — | The path of a polyline with rounded bends (radius r, never more than half of a segment), SVG `d` |
| `pfTagW` | 397 | — | The width of a marker sleeve across the wire, mm |
| `pfTagSvg` | 399 | — | A marker sleeve: the cells along the wire from the anchor (x, y) in the direction (ux, uy), read top-down / left-right |
| `pfWiresSvg` | 429 | в | The wires of the front drawing (SVG fragment, coordinates of the drawing): a dark casing, the colour (PE — with green dashes), the marker s… |

### src/blocks/electrical/panel-wiring.js (1800 строк)

Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D: - terminals: the clamps of every pole of a module, top and bottom (the h…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PANEL_CORE` | 37 | в | The colours of the cores of the panel — one table for the front drawing (panel-front.js) and the 3D (`wires3D`), owner 2026-12-20 («цвет та… |
| `PWNAME` | 46 | в | The choice of the core of a wire drawn by hand (key → name): the phases L1…L3, N, PE, control |
| `panelCoreOf` | 52 | в | The core of a wire of the panel for the colour table: L with its phase (`w.ph`, 1 when not known) → 'L1'…'L3', N, PE, the rest 'X' |
| `wireDia` | 70 | в | Outer diameter (mm) of the wire of the section mm2: the nearest larger row of WIRE_DIA (the largest row above the table) |
| `panelTerms` | 78 | — | All terminals of the panel: key → {x, y (the hole / the screw), g (gutter side: −1 up, +1 down), row, kind} |
| `autoWires` | 126 | — | Automatic wiring: [{a, b, c, ph?, g?, fi?}] — keys of terminals, or {exit\|input: {x}} for the outgoing lines and the input |
| `cableEnds` | 284 | — | The cables of the panel and the places of their cores: a line of a device — the cable of its group on the plan (more of them — `#1`), else… |
| `chainFeeds` | 335 | — | A clamp of a device takes two wires at most: a pole that feeds more devices feeds the first ones, every next one is fed from the clamp of t… |
| `chainStep` | 367 | — | How far two clamps stand along a chain: another row is worse than any place in this one, mm |
| `wirePhase` | 376 | — | The phase of a wire L that does not carry one (a wire drawn by hand, old 'L'): a pole 1–3 of a three-phase device at one of its ends, else… |
| `panelWires` | 392 | э | All wires: the automatic ones (unless switched off) and the ones drawn by hand |
| `feedInPoints` | 415 | в | The feed-in terminals of the combs (TASK-ph1, «Ввод на гребёнку: клемма» — `S.x.panel.feedIn === 'clamp'`): the end on a comb of every wire… |
| `farEnd` | 434 | — | Where the far end of a wire is: { gi (the gutter of its side), x (mm, 2D), toward (true: the wire goes from the gutter on to a clamp, towar… |
| `nestClamps` | 448 | — | The wires of the lines take the places of their group and size in the order of their far ends (the left one — the left place), so the wires… |
| `nearSide` | 523 | — | The side channel nearer to the clamps of a group of wires: −1 left, 1 right |
| `sidePlan` | 540 | — | The layout of the wires in the front view (em4; the rules of a fitter — «База знаний Контур/10 Производители/Подвод проводов к гребёнкам.md… |
| `routeCtx` | 718 | в | What the routes of the wires of a panel share: the terminals, the gutters and the layout of the runs (`sidePlan`); cab — the cores of the l… |
| `gutters` | 726 | — | The gutters of the panel: above / between / below the rows (2D y) and the side gutter (2D x) |
| `wireRoute2D` | 772 | — | The route of a wire in 2D: [[x, y, extra?], …] (first and last — at the terminals / outside the box) |
| `termsSvg` | 806 | в | Hit circles over the terminals for drawing wires by hand |
| `wireSection` | 815 | в | Section of a wire, mm²: its own (`mm`), else the larger of the two ends; 2.5 (assumption) when neither end tells |
| `termEnds3D` | 827 | — | The ends of the wires at the terminals in 3D (coordinates of panelMeshes less z0 and yM: z from the bottom of the panel, y from the front p… |
| `panelLugs` | 848 | в | Lugs of the wire ends of the panel: [{ kind, mm2, row, key }] — a ferrule on every wire into a clamp |
| `panelChannels` | 867 | в | The cable channels of a panel (one layout for the drawing of the ducts in `panelMeshes` and for the wires): `ys` — the axes of the gutters… |
| `wirePaths3D` | 886 | — | The wires of the panel in 3D (coordinates of panelMeshes less nothing: z0 — the bottom of the panel, yM — the front plane of the modules, y… |
| `slope` | 1073 | — | A change of the depth on a rise out of a clamp is one gentle slope, not two corners: [a, corner, b] with the corner straight in the depth o… |
| `panelOn` | 1096 | в | The devices whose lever is up («вкл»): the position chosen by hand (`pos` of the device: 'on' / 'off'), else — in use or not (the owner: «е… |
| `panelZone` | 1124 | — | The zone of the cables at an edge of the box (`cableZone`): side — 't' above the first row, 'b' under the last one |
| `rowBodies` | 1133 | — | The bodies of the devices that hide the back of the box, seen from the front, mm of the panel: [x0, x1, y0, y1]; the free places hide nothi… |
| `panelDuct` | 1164 | в | The cable duct between the rows is installed (the setting of the panel; by default there is none) |
| `rearPlan` | 1170 | — | The routes of the wires behind the devices (`rearRoutes`) with the ends of the panel: a clamp, a line outside the box |
| `SHEATH` | 1343 | э | The sheath of a cable and the filler seen at its cut |
| `wireTube` | 1355 | э | A tube of a wire without the quality of the big pipes: n sides, one ring a point; two colours go by turns round the sides (the wire PE: the… |
| `wires3D` | 1406 | в | The wires in 3D (in the coordinates of panelMeshes), with the lugs on their ends |
| `segDist3` | 1454 | э | The closest points of two segments in 3D: { d, p (on the first), q (on the second) } (Ericson, «Real-Time Collision Detection», 5.1.9) |
| `segBox` | 1493 | — | True when the segment a–b passes through the box [lo, hi] (the slab method) |
| `wireTouch` | 1517 | — | Two wires touch: the closest points of their axes are nearer than the sum of the radii (not within 30 mm of a terminal that the wires share) |
| `panelBoxes` | 1559 | — | The boxes a wire must not pass through: the terminals N / PE (between their clamps; of an open bar — the brass and the insulators), the cor… |
| `bendAll` | 1639 | — | The smooth curves of the wires (`wireCurve`): as large radii as the legs allow, smaller ones only for the wires that would touch another on… |
| `boxHits` | 1669 | — | The boxes a wire passes through: [{ kind, n, at }] |
| `panelWireClash` | 1693 | в | The check of the wires of the panel in 3D (the rule R14): the axes of the wires (the rounded routes of `wires3D`, with the radius of the wi… |
| `pathsClash` | 1703 | — | The pairs that touch among the routes of `wirePaths3D` (the check of `panelWireClash` for given routes): the wires against each other outsi… |
| `panelFrontCross` | 1730 | — | The crossings of the wires seen from the front (em4): the axes of two wires of the picture (`wirePaths3D`) cut each other in the front view… |

### src/blocks/electrical/panel.js (1804 строк)

Electrical panel: enclosure, DIN modules layout, drawing and 3D

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `kindOf` | 98 | — | The record of a kind (a kind that is not known — a plain device of one module) |
| `modW` | 104 | в | Width of a device of the panel in modules: its own `m.wd` when the kind has that choice (`kindOf(k).wv`), else the width of the kind |
| `buildPanel` | 116 | — | Assembles the panel anew by the groups (the button «Собрать заново по группам», the input devices) |
| `panelBox` | 177 | в | The library record of the enclosure of the panel (panel-boxes.js): by the mounting and the number of modules chosen, or by the devices with… |
| `panelSize` | 184 | — |  |
| `panelDepths` | 215 | в | The planes of a panel in the depth (y of the panel 3D, −y out of the wall, 0 — the face of the wall): the back of the box `yB`, the plane t… |
| `railLength` | 220 | — | Length of the DIN rail of a panel, mm: the width of the box less 2 × 10 mm (the same number in the models of tools/sc-din.py and in the lis… |
| `panelDims` | 230 | э | The enclosure of the panel: rows, per — the places of a row (the spare ones included), nom — without them, W × H × D, the axes of the rails… (building 1, view2d 1) |
| `boxDims` | 234 | — | `panelDims` for an enclosure; gkl — it stands in a wall of plasterboard sheets |
| `panelWallGkl` | 253 | — | Stands the panel in a wall of plasterboard sheets on a frame (its niche is smaller there) |
| `panelLayout` | 263 | э | The devices of the panel by the rows: { …panelDims(), rowsL: [{ items: [{ m, x, w }], used, over, y }], x0 } |
| `layoutIn` | 271 | — | `panelLayout` in the given enclosure and for the given kind of the terminals N / PE |
| `rowsFit` | 347 | — | Do the devices stand in the rows when the first ones keep places for the terminals: keep — modules by the rows |
| `placeStrips` | 367 | — | Places the terminals N and PE that have no row of their own: together in one row (after the devices: the last rows with devices first), els… |
| `layoutFits` | 394 | — | Do all the devices and the terminals N / PE stand in the enclosure: rec — its record, type — the kind of the terminals, anew — the rows cho… |
| `freezeRows` | 405 | — |  |
| `panelMain` | 420 | — | The main (input) device of the panel: the first breaker 2P (`main2`) or 3P+N (`mcb4`) of the assembly that stands at the head of the list (… |
| `nPole` | 428 | — | Has the kind the last pole N (the blue comb N takes it) |
| `panelCombRuns` | 440 | в | The comb buses of the panel: every run of neighbouring breakers (mcb…, rcbo; not the main switch) of two and more modules in a row gets one… |
| `panelTeethPhases` | 508 | — | The phases that a 3P comb fixes (TASK-ph1, hook `PHASE_HOOK.fixed` of `groupPhases`): the group of a breaker under a 3P comb takes the phas… |
| `panelModPhases` | 550 | в | The phase of every device of the groups of the panel (TASK-ph1): a breaker under a 3P comb — the phase of the tooth of its first pole (modu… |
| `MODCOL` | 562 | — |  |
| `panelDes` | 564 | — | Designations of the modules in the order of the panel: QF1, QF2…, QD1…, FV1… (the same ones as in the diagram) |
| `panelSvgMM` | 575 | э | The front drawing of the panel (the «Сборка» tab and the inserted drawing of a sheet), mm of the panel; the gaps between the rows and the s… (views 1) |
| `paletteGroups` | 691 | — | The devices to choose from by the groups of `din-kinds.js`: [name of the group, records] |
| `combRowsHTML` | 693 | — | Choice of the comb bus per row (rows that have a run of breakers): «авто» (by the poles of the run, `combPhases`), 1P or 3P |
| `phasesHTML` | 719 | — | The phases of the groups in the assembly (TASK-ph1): with a three-phase input — the load of L1, L2, L3, the imbalance (without a judgement:… |
| `modPosHTML` | 760 | — | The position of the lever of a device in its editor: «авто» — up when the device is in use (`panelOn`), or chosen by hand |
| `modPhaseHTML` | 779 | — | The phase of the groups of a device in its editor (three-phase input only): «авто (Lx)» / L1 / L2 / L3; under a 3P comb the phase is the on… |
| `phaseOfMod` | 783 | — | The choice of the phase (three-phase input only) |
| `renderPanelAsm` | 801 | — |  |
| `renderPanelTab` | 1199 | э | Draws the «Щит» tab into `el`: the second row of tabs (.wtabs.sub) and the chosen section (assembly, 3D, scheme, checks, list) (shell 1) |
| `panelWallCheck` | 1238 | — | Does the wall hold the box of a panel set into it: the niche and 15 mm of the wall behind it |
| `panelFitActs` | 1251 | — | The ways out of an overfull row: to move its last device to a row with enough room, to take the next larger enclosure of the same mounting |
| `stripsShort` | 1288 | — | Tells how many modules the terminals N and PE lack and what may be done; nothing is changed by itself |
| `panelChecks` | 1331 | — | The checks of the panel: what is wrong, why and what to do (with the rule it comes from) |
| `checksHTML` | 1517 | — |  |
| `comb3RowHTML` | 1527 | — | The line of the 3P comb buses in the list of parts of the panel (rows and poles), or '' without them; nf — the lines of the comb N and of t… |
| `listHTML` | 1545 | — |  |
| `renderPanel3D` | 1573 | — |  |
| `bus.on('libmodel')` | 1630 | — |  |
| `panelMeshes` | 1662 | э | The panel in 3D in the axes of the device (x across, −y out of the wall, z up; the centre at e.z): the enclosure (`box3D`), the devices in… (view3d 1) |
| `panelInside3D` | 1720 | — | What stands behind the cover: the cable ducts, the combs with the feed-in terminals, the wires |
| `migrate.step(order 63)` | 1784 | — | An older project had upright bars N / PE: at the first opening a bar becomes a row of terminals of its role |

### src/blocks/electrical/pendants-3d.js (839 строк)

3D models of pendant lights and chandeliers of the new model (see pendants.js): the shades (domes, cones, glass globes, an Edison lamp, rattan, fabric, paper,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pend3Has` | 16 | — | Is the value set (not null and not an empty string)? |
| `pendLathe` | 18 | — | Solid of revolution about the vertical axis through (cx, cy): prof = [[radius, z], …] |
| `sphere` | 29 | — | A sphere (or an ellipsoid with the vertical semi-axis rz) as a lathe |
| `oriented` | 38 | — | Builds in a rotated and shifted frame: returns { sub, flush } — draw into sub with z up, then flush() copies it into mb |
| `mbFrame` | 49 | — | A sub-builder whose points are mapped to the frame (u, v, d) at o; flush() is not needed: it writes into mb's meshes at once |
| `sub3` | 69 | — | Vector difference a − b |
| `nrm3` | 71 | — | Unit vector of a |
| `anchorsOf` | 76 | — | Offsets of the suspension points round the top of a unit: n = 1…4, radius a |
| `pendSuspension` | 94 | в | A suspension from A (under the canopy) to B (the top of the body): wire, braided cord, chain, rod, steel cable, rope, strap |
| `canopy` | 208 | — | A canopy at the ceiling z: round / square / bar (x0…x1 along x) / plate (shared); returns the z of its underside |
| `shadeColor` | 241 | — | The colour of the shade: its own, the material or the colour of the armature |
| `pendShade` | 245 | — | One shade or lamp of the given form: the top of its body at zt, the radius R; returns nothing |
| `spiderTop` | 571 | — | Power cord beside a suspension (for chains and cables) is drawn by suspension(); this draws the top cross of a unit with several suspensions |
| `nsOf` | 579 | — | Number of suspensions: set (1–4) or the default of the kind and the suspension |
| `swagHook` | 585 | — | Draws a swag: a cord from the canopy over the ceiling to a hook at (hx, 0) and the hook itself; returns the z under the hook |
| `pendMesh` | 603 | в | The model of a light of the new model (pendants of any form, rings, linear bodies, «спутник» and «паук» chandeliers) at height z |

### src/blocks/electrical/pendants-checks.js (83 строк)

Height checks of the pendant lights of the new model: the lowest point over a passage must be at least 2100 mm above the floor; over a table or a counter (foun…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pendSurfaces` | 14 | — | Surfaces of the furniture: [{ poly, top }] from the hook XT[type].surf of every visible element |
| `pendIssues` | 28 | в | Issues of the pendants: add(e, level, text, point) |

### src/blocks/electrical/pendants.js (736 строк)

Pendant lights and chandeliers: the catalogue of shades (forms), suspensions and canopies, the layout of a fixture (where the shades hang, how deep it reaches)…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PEND_KINDS` | 16 | в | The kinds of lights that hang on a suspension |
| `pendHas` | 46 | — | Is the value set (not null and not an empty string)? |
| `PEND_MATS` | 141 | в | Materials of metal shades (a colour of the shade of its own wins over them) |
| `PEND_BASES` | 151 | в | Lamp bases: default power of a lamp, W |
| `pendFormName` | 154 | — | Name of a form by its id ('' when unknown) |
| `pendSuspName` | 159 | — | Name of a suspension by its id |
| `pendIsNew` | 164 | э | Is the light a pendant that uses the new model (a new form or any new parameter is set)? |
| `pendFormId` | 173 | — | The id of the form of a light: the shade of a pendant, the style of a chandelier, 'ringN' of a ring, 'linear' |
| `pendShadeH` | 181 | в | Height of a shade from the point where the suspension is fixed to its lowest point, mm, for the radius R |
| `lvl` | 215 | — | Level 0 … 1 of the i-th of n shades of a cluster: a fixed pseudo-random order |
| `pendLayout` | 229 | в | The layout of a new-model fixture, in the local coordinates of the light (x along its rotation, y across, mm): { k, form, c, R, units: [{ x… |
| `pendArms` | 335 | — | Arms of a «спутник» chandelier: [{ a: azimuth, el: elevation, len, d: unit direction, e: end point relative to the hub }] |
| `pendDrop` | 347 | в | Length of the suspension of a light, mm: as set (lc.drop), or from the height of the lowest point when the mode is «низ на высоте» |
| `pendBottom` | 357 | — | Height of the lowest point of the fixture above the floor, mm |
| `pendLamps` | 361 | в | Number of lamps of a fixture (the shades, the arms, the rings) |
| `pendLampW` | 365 | — | Power of one lamp, W: as set or by the base (0 for built-in LED) |
| `pendName` | 371 | в | Name of a new-model fixture for the specification: the kind, the form, the number of shades, the suspension and its length |
| `pendSpec` | 393 | в | The lamps of a fixture for the specification: put(section key, { name, u }, row => …) |
| `pendOnSet` | 406 | в | After a field of a new-model light changed: the power of the light follows the lamps (lamp power × number of lamps) |
| `pendLampColor` | 414 | в | Colour of the light of the lamps by the colour temperature |
| `pendFoot` | 419 | э | The outline of the fixture in the local plan coordinates: [{ t: 'c', x, y, r } \| { t: 'p', pts }]; empty for old lights |
| `pendPlan` | 456 | в | Draws the outline of a new-model light on the plan: dashed, at the real size (called from drawDev through DEVK[kind].planX) |
| `pendRows` | 470 | в | Rows of the properties panel of a pendant for the xRows form: [label, path, type, options] |
| `pendCmdOptions` | 628 | в | The words and values of the options of the command СВЕТИЛЬНИК: the forms (kind + patch of lc), the suspensions, the arrangements |
| `pendBox` | 713 | в | The bounding box of the outline of a new-model fixture in local coordinates [x0, x1, y0, y1] when it is wider than a plain board (360 mm);… |

### src/blocks/electrical/photometry.js (681 строк)

Lighting calculation

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `parseIES` | 49 | — | Parses an IES file |
| `iesCd` | 100 | — | Candela at vertical angle g (deg from nadir) and horizontal angle c (deg), with the usual symmetries |
| `iesFlux` | 123 | — |  |
| `iesBeam` | 136 | — | Full beam angle at half maximum (FWHM) in the C0 plane, deg |
| `iesOf` | 141 | — |  |
| `addIES` | 154 | э | Stores an IES file in the project library (S.x.ies) and returns its id (shell 1) |
| `photOf` | 167 | — | Photometry of a light: { lm, cd(g, c), beam, src: 'IES'\|'default' } |
| `sources` | 188 | — | All luminaires with position (mm), aiming axis and rotation |
| `Edirect` | 217 | — | Direct horizontal illuminance (lx) at a point (mm) from the given sources |
| `lcalcDefaults` | 236 | э | (samples 2, shell 1) |
| `lcalcStep` | 246 | — | The grid pitch of a calculation zone kept within reason: not finer than 50 mm and not more than 40 000 cells over the bounding box w × h (m… |
| `lcalcRun` | 257 | э | Calculation of a zone: grid of maintained illuminance and the statistics (shell 1) |
| `distToPolyEdge` | 330 | — |  |
| `heatCol` | 336 | — | False colour for E relative to the norm: blue (0) → green (norm) → red (2× norm) |
| `XT.lcalc` | 353 | — |  |
| `legendHTML` | 454 | — |  |
| `lcalcChecks` | 458 | в |  |
| `photometryRows` | 471 | в |  |
| `kssSVG` | 487 | — | Polar intensity curve (C0 plane), cd/klm |
| `mkLcalc` | 511 | — |  |
| `defineTools: lcalc` | 553 | — | Светорасчёт помещения (тепловая карта, нормы) |
| `lcalcMenu` | 561 | — | Header button «Светорасчёт»: new zones, list of zones with results, heat maps on/off, IES for selected lights |
| `pickIES` | 650 | — | File picker: loads an IES file into the project and assigns it to the given lights |
| `initPhotometry` | 673 | э | Wires the «Загрузить IES…» buttons of the light panel (shell 1) |

### src/blocks/electrical/power-supplies.js (563 строк)

Electrical outlets (электровыводы) on 230 / 24 / 48 V and the low-voltage power supply system: consumers on 24/48 V are fed from power supplies placed in the a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `eoOf` | 63 | — |  |
| `isLV` | 67 | э | (shell 1) |
| `eoutKind` | 70 | — |  |
| `pbOf` | 110 | — |  |
| `PSU_EFF` | 117 | в | Efficiency of a power supply (input power = load / PSU_EFF): the one number of the plan of power supplies and of the group load of a LED st… |
| `consumers` | 119 | — |  |
| `devZ` | 155 | — |  |
| `targetPos` | 156 | — |  |
| `seriesFor` | 165 | — |  |
| `lvCable` | 168 | — | Cross-section for a two-core low-voltage line: voltage drop ≤ du % and current ≤ ampacity |
| `psuPlan` | 177 | э | (shell 1) |
| `panelPsuModules` | 271 | в | DIN modules of power supplies that go into the apartment panel (used by buildPanel) |
| `psuboxLayout` | 281 | — |  |
| `psuboxSvg` | 327 | — |  |
| `targetOptions` | 351 | в |  |
| `eoutPanel` | 355 | — |  |
| `psuboxPanel` | 383 | — |  |
| `drawEout` | 400 | — |  |
| `drawPsuBox` | 416 | — |  |
| `eoutMesh` | 430 | — |  |
| `psuboxMesh` | 450 | — |  |
| `psuSpec` | 487 | в |  |
| `psuIssues` | 535 | в |  |
| `defineTools: eout` | 557 | — | Электровывод 230 / 24 / 48 В |

### src/blocks/electrical/routing.js (1733 строк)

Engineering routes of wires: routing grid, A*, lanes, chases, drops, issues and specification

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WPEN` | 83 | — |  |
| `routeGrid` | 90 | — |  |
| `gridCost` | 233 | — |  |
| `astarGrid` | 264 | — |  |
| `hostWallOf` | 350 | — |  |
| `sideInfo` | 367 | — |  |
| `chaseFor` | 404 | — |  |
| `ceilAir` | 445 | — | Cells under a void of the level above (the slab of the next level is missing there or opened by a large hole — a second light, a stair well… |
| `RTE` | 464 | в |  |
| `routeZDef` | 466 | — | Default axis height of a route by its method (mm); `under` is the underside of the slab over it (`slabUnder`) |
| `wireZRange` | 484 | э | The heights of the axis of a cable route (the «Отметка трассы» field): `def` — by the method and the room (behind the ceiling: the slab und… (shell 1) |
| `routeZ` | 495 | э | The axis height a route is drawn at: the typed one held between `lo` and `hi`, else the default |
| `rasterPath` | 500 | — |  |
| `rtZSig` | 515 | — | The part of the cache key of a route for its height: empty while the height is the default and the slab is the room's |
| `rtSig` | 519 | — |  |
| `rtPack` | 548 | — |  |
| `rtUnpack` | 587 | — |  |
| `rerouteAll` | 595 | э | (shell 2) |
| `rtInputSig` | 614 | — |  |
| `routeAllWires` | 628 | — |  |
| `wireRoute` | 699 | э | (shell 1) |
| `skeleton` | 714 | — | The route as the planner leaves it: the corners in plan and what stands at the ends |
| `measureRoute` | 749 | в | The lengths of the axis: along the plan, up and down, the whole |
| `assignLanes` | 764 | — |  |
| `wireBendR` | 901 | в | Radius of a bend of a conduit by its outer diameter and the diameter of the cable in it, mm: not less than 3 Ø of the conduit (the passport… |
| `computeRoute` | 902 | — |  |
| `wireEngCaption` | 1208 | в | The caption of a cable in the engineering view (kind, corrugation, cable, length) on the longest segment of its plan route: text, screen po… |
| `drawWireEng` | 1240 | э | (view2d 1) |
| `wireRouteKey` | 1349 | в | Key of the 3D mesh of a wire: changes when its route changes |
| `ceilBoxLight` | 1364 | — | Kinds of ceiling luminaires hung on a canopy: they get a ceiling backbox (spots and tracks do not) |
| `hSegs` | 1376 | — |  |
| `drawConduitClips` | 1403 | — | Conduit holders of one wire: the snap-in holders (conduit-clips.js), or with the setting off the former dowel clamp on a single conduit and… |
| `wireEngPaths` | 1449 | — | The drawn axes of a cable route in the engineering view: the route without repeated points, the ends stopped at the boxes (wall box, ceilin… |
| `wireAxis3` | 1567 | э | The axes (pieces of 3D polylines, mm) the cable route is drawn along in the engineering view, or null when the route has no 3D points (the… (shell 1) |
| `wireEng3D` | 1571 | э | (view3d 1, views 1) |
| `wireRouteIssues` | 1616 | в |  |
| `elecRouteSpec` | 1638 | — |  |
| `routeAll` | 1714 | э | Routes all wires (A* on the routing grid), then lets crossing cables hop over each other and over pipes (shell 1) |
| `elecEngSpec` | 1729 | в | Specification rows of the wire routes: corrugation, chases, boxes, clips, hops |

### src/blocks/electrical/spec-electrical.js (159 строк)

Specification sections of the electrical block: the «Электрика» table (devices, junction / mounting boxes, cables) and the tables that are filled through put()…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cableToBuy` | 30 | — | Length of a cable to buy, mm: along the real route with the drops to the devices plus the reserve at both ends (the only figure for the cab… |
| `collectElectrical` | 40 | — | Devices, boxes and cables of the visible elements, in the order of the elements |
| `specSection('electrical')` | 71 | — | порядок 70, «Электрика» |
| `specSection('electrical-joints')` | 83 | — | порядок 100, «Электрика: соединения и перемычки» |
| `specSection('electrical-psu')` | 89 | — | the following tables have no fixed position: they come after the tables of the element types, in the order of their rows |
| `specSection('electrical-routes')` | 90 | — | порядок 102 |
| `specSection('electrical-fittings')` | 101 | — | the table is filled by the device types (devices-3d.js) |
| `specSection('panel')` | 102 | — | порядок 180, «Щит (по составу из вкладки «Щит»)» |

### src/blocks/electrical/tracks.js (1053 строк)

Track lighting: track geometry, stock cutting, connectors, drivers, track modules

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TRK` | 25 | в | трековое освещение: встроенный / накладной / подвесной шинопровод, магнитный 48 В или однофазный 230 В |
| `trackSize` | 52 | в | Size of the channel of a track in mm: { W, H, FL, OFF } — width and height of the body, width across the flanges (the outer limit of the ni… |
| `TMK` | 61 | э | (samples 2) |
| `trackPath` | 70 | в |  |
| `trackAt` | 81 | — |  |
| `trackZ` | 98 | в | The height of the plane a track hangs from («Отметка потолка»): the typed one, else the ceiling under it; never above the underside of the… |
| `trackMods` | 107 | в |  |
| `trackCut` | 111 | — | cutting: whole sticks first, remainders packed best-fit into 2 м / 3 м (and 1 м if allowed) |
| `trackChecks` | 190 | в |  |
| `XT.track` | 241 | — |  |
| `mkTrack` | 482 | — |  |
| `tmodPos` | 529 | в | track modules |
| `XT.tmod` | 534 | — |  |
| `mkTMod` | 803 | — |  |
| `trackModelId` | 866 | — | Id of the profile model of a track from the library, or null when the version of the track (system, mount) has no model and is drawn by the… |
| `trackModelRec` | 871 | — | Database record of the model of a track (by data, see trackModelId) or null; `meta.dim` holds the size of the channel (trackSize) |
| `trackProfilePut` | 882 | — | Draws the track from the section of its model (profileExtrude along every stick of the cutting plan) |
| `buildTrack3` | 935 | — | 3D model of a track: profile segments, corner/straight connectors and end caps strictly within the profile section |
| `defineTools: track` | 1041 | — | Трековое освещение |
| `defineTools: tmod` | 1047 | — | Модуль трека |

### src/blocks/electrical/ved-electrical.js (389 строк)

Sources of ведомостей of the electrical block: ведомость групп щита, кабельный журнал, розетки и выключатели, светильники, щитовое оборудование и коробки (regi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `grpName` | 16 | — | Name of a group by its number |
| `devName` | 21 | — | Name of a device kind of an element |
| `devRoom` | 92 | — | The room of a device |
| `devRows` | 101 | — | One row per device of the listed functions (f of DEVK) |
| `dsrc` | 137 | — | Registers a source of the device list of the given kinds |
| `specOf` | 195 | — | Runs XT[type].spec of the elements and returns what they put: [{ e, key, name, u, q, sec }] (q of one element) |
| `LED_SYM` | 219 | — | Sample of an LED line in the legend column (as on the plan: a dashed amber line) |
| `nameW` | 221 | — | The power of a LED power supply by its name («… 90 Вт …», «…, 60 Вт)»), W |
| `ledRows` | 223 | — | Rows of the strip lighting: strips and profiles of the lines, the strips of the mirrors and the power supplies, with the room |
| `TRK_KEEP` | 355 | — | Keeps every captured specification row (tracks) |

### src/blocks/electrical/wire-colors.js (244 строк)

Wire colours by purpose, shaded by the load the wire carries: - sockets (230 V) — orange, pale → deep as the load grows; - lighting (230 V) — yellow, the same…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `WCAT` | 19 | э | Colour categories: name, the scale (W at the darkest shade), the two ends of the shade (shell 2) |
| `KIND_CAT` | 28 | в | Fine wire kinds (wireKind) → colour category |
| `DEDICATED` | 44 | в | What a dedicated socket feeds (the property «Назначение» of a socket) |
| `DEDICATED_PW` | 57 | э | Typical power of the appliances, W (set on the socket when chosen) (shell 1) |
| `isDedicated` | 71 | в | True when a group or socket is a dedicated line for one appliance |
| `WIRE_PALETTE` | 87 | э | The palette of the wire colours the owner assigns (12–16 distinguishable colours): [name, #rrggbb] (shell 1) |
| `wireColorWarn` | 110 | э | The warning for a colour that does not show on the plan: nearly white (white sheet, light plan) or nearly the dark screen background; '' wh… (shell 1) |
| `hsl` | 120 | — | HSL → #rrggbb (canvas, SVG and three.js all take it) |
| `wcatColor` | 134 | в | The shade of a category for a load P, W (t 0..1 — pale..deep) |
| `catSwatch` | 140 | э | A gradient swatch of the category for legends (CSS background) (shell 1) |
| `wcPk` | 145 | — |  |
| `wireLoad` | 149 | в | Power fed through a wire, W (cached per document version) |
| `buildLoads` | 161 | — |  |

### src/blocks/electrical/wire-flow.js (162 строк)

Путь и направление тока кабельной трассы: вся линия группы от щита через коробки и выключатели до устройств

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wireRoute3` | 29 | в | Route of the wire in 3D ([x, y, z] in mm): the fixed route of the cable, else the plan points at the cable height |
| `wireAxes3` | 38 | — | The axes a cable route is drawn along (pieces of 3D polylines): the engineering route with the ends stopped at the boxes, or — with the eng… |
| `wireFlowPath` | 53 | — | Flow path of the wire w: all the cable routes of its group, oriented from the panel to the devices (FlowPath, see routing/flow-path), or nu… |
| `wfx` | 134 | — | Decimal with a comma, as the program writes numbers |
| `wireFlowInfo` | 139 | — | Data of a cable piece for the card in AR: the cable mark and cross-section, the voltage (230 V mains lines), the load of the group (the pow… |

### src/blocks/electrical/wire-parts.js (333 строк)

Shaped parts of the hidden wiring in 3D: - corrugated PVC conduit (smooth from afar, ribbed near the camera); - fixing of the conduit on the slab: a dowel clam…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lbox` | 23 | — | A box in a local frame: at(a, b, d) maps local to plan coordinates |
| `GOF_COL` | 51 | в | Grey of a PVC corrugated conduit |
| `conduit` | 56 | в | The conduit along a 3D path: a smooth core always (the stand-in from afar), the ribs — in pieces of about a metre, built only when the came… |
| `conduitRibs` | 103 | в | Positions of the ribs of one piece (smooth rounded corrugation, pitch about a third of the diameter) |
| `trimEnd` | 111 | в | Moves the end of a path back along its last piece by len (the conduit stops at the wall of a box) |
| `splitPath` | 130 | в | Cuts a path len mm from its start |
| `dowelClamp` | 151 | в | A clamp at point c on a horizontal conduit along u; up: +1 — the conduit hangs under the slab (the base is above), -1 — it lies on the slab… |
| `combHolder` | 178 | в | A comb holder across a pack of conduits: lanes — offsets along n from c, r — the largest conduit radius |
| `ceilBackbox` | 197 | в | Ceiling backbox for a luminaire: open downwards, the rim at the finished ceiling zc |
| `coreCols` | 210 | — |  |
| `drawJunctionBox` | 216 | в | A junction box of the series with what is inside: the body, a see-through lid on four screws, membrane entries on the sides (as many as the… |

### src/blocks/electrical/wire-xt.js (236 строк)

XT.wire — the element type «wire» (a cable route between devices, the panel and the light fittings) in the registry of element types: plan primitives, picking…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `XT.wire` | 33 | — |  |
| `wireSet` | 144 | — | A field of a cable route that has its own rule (XT.wire.set): «Прокладка» takes the default height of the method and drops the typed one; «… |
| `wireFields` | 176 | — | Simple fields of a cable route for the properties table (XT.wire.fields) |
| `wirePanel` | 214 | — | Properties panel of a cable route (XT.wire.panel): the cable length and its ends |
| `wirePanelAfter` | 231 | — | Button rows of a cable route under the properties table (XT.wire.panelAfter) |

### src/blocks/electrical/wiring.js (794 строк)

Wiring logic: wire kinds, switch keys, automatic wiring to the panel, joints (Wago vs. in-fixture)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `wireClass` | 24 | в |  |
| `lightKeyOf` | 34 | э | (shell 2) |
| `wireGroupIssues` | 47 | в | Check «the group of a cable is not the group of its consumer»: a cable of group N leads to a light / socket of group M (a hand-drawn cable… |
| `polyDist` | 63 | — | Distance from a point to a closed polygon (0 inside) |
| `bindLightsToKeys` | 75 | — | Gives a key to the lights that have none: the nearest switch of the same room (a switch stands in the wall, so «the same room» is a contour… |
| `boxPlaces` | 159 | — | The places in the boxes of the devices for the cables of a tree: a device takes the cables by the knock-outs of its box (boxRoom, backboxes… |
| `optimizeWiring` | 175 | э | Rebuilds all the wiring: lights get their switch keys, then the feed, switched lines, light chains and socket lines are drawn (samples 2, shell 2) |
| `groupTree` | 317 | — | Draws the missing lines of one group from `root` (the panel, or the riser on another floor) to the devices `devs`: the shortest orthogonal… |
| `groupDevs` | 386 | — | The consumers of group `n` of the open level that the panel feeds (a light on a switch key takes its power through the switch) |
| `treeDist` | 392 | — | «Distance» for the tree on the open level: orthogonal length plus every wall the straight line crosses (a pass costs a hole, a sleeve and a… |
| `wireOtherLevels` | 410 | — | The groups of the panel that have consumers on the other floors: the line goes from the panel to the riser (the channel between the floors,… |
| `autoWirePanel` | 460 | э | Draws the missing lines from the panel to the devices of the groups (only the groups of `only` — a set of group numbers — when it is given) (shell 3, samples 1) |
| `JOINTS` | 507 | э | (shell 1) |
| `onRoute` | 511 | — |  |
| `wireTopo` | 528 | э | (view2d 1, view3d 1) |
| `wireExtra` | 587 | э | (routing 1) |
| `wireJointsSpec` | 595 | в |  |
| `isSwitch` | 635 | э | (commands 1, shell 1) |
| `switchKeys` | 647 | э | (samples 3, commands 1) |
| `keyLabel` | 668 | э | (view2d 1) |
| `allKeys` | 671 | в |  |
| `isLight` | 678 | э | (commands 1, shell 1) |
| `keyConnected` | 679 | э | (commands 1) |
| `nearestSwitch` | 690 | э | (commands 1) |
| `wireKeyOptions` | 708 | э | (commands 1) |
| `migrateKeys` | 726 | — |  |
| `switchIssues` | 758 | в |  |
| `migrate.step(order 41)` | 794 | — |  |
