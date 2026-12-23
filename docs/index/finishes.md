# Указатель блока finishes — Отделка

Паспорт блока: `src/blocks/finishes/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/finishes/ceiling-edges.js (385 строк)

What lies along the edges of a ceiling, and what follows from it: - corners of the outline: rounded, chamfered or notched (a quarter-circle cut out of an outer…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CEIL_CORN` | 21 | э | (building 1) |
| `CEIL_CORN_IN` | 22 | э | (building 1) |
| `ceilCornerCfg` | 24 | э | Corner modes of a ceiling (old projects: rOut / rIn were radii of rounding) (building 1) |
| `ceilCorners` | 36 | э | Outline with its corners worked: {pts, curved (m of curved edge)} (building 1) |
| `shadowGapOf` | 108 | — | The gap a shadow profile leaves between the wall and the sheet: the fin of a library section (Fergipps), else the property of the ceiling |
| `shadowTrimAt` | 113 | — | The shadow profile (kind shadowC) that runs along more than half of the edge a→b of a ceiling, or undefined |
| `shadowTrims` | 136 | — | The shadow profiles of the ceiling drawn in the project (trims of the kind shadowC with a line) |
| `ceilEdgeProfile` | 141 | в | The library profile that holds the edge a→b of a sheet (the edge after the gap): { back } — how far from the edge the body of the profile g… |
| `ceilShadowGaps` | 155 | э | Edges along which a ceiling shadow profile runs move inward by the gap (the sheet stops short of the wall) (building 1) |
| `ceilTopOf` | 195 | — |  |
| `ceilSlabZ` | 197 | — | Top of the space over a ceiling: the slab bottom (z + gap) |
| `nicheTop` | 199 | в | Top of a niche: the highest of the ceilings that touch it plus its depth |
| `ceilNicheTaken` | 206 | в | True when a ceiling takes the niche of the curtain rail with this id (a board of a plasterboard ceiling closes it) |
| `ceilRuns` | 215 | — | Runs along the outline of a ceiling: [{a, b, len, kind: 'wall' \| 'ceil' \| 'niche' \| 'free', o (the other ceiling), z0, z1 (a board to draw,… |
| `ceilBoards` | 351 | э | Boards of a ceiling (free edges up to the slab, steps to the neighbour): [{a, b, inw, z0, z1, len}] (building 1) |
| `ceilGroup` | 357 | э | Plasterboard ceilings joined into one frame with e (sorted by id; [e] when alone or separate) (building 1) |
| `ceilJointLen` | 372 | э | Length of the edges a ceiling shares with the ceilings of its joint frame, m (building 1) |
| `ceilBoardsMesh` | 380 | э | 3D boards as prisms (thickness th, inside the outline) into a mesh builder (building 1) |

### src/blocks/finishes/checks-finishes.js (216 строк)

Checks of the finishes block (docs/validation.js runs them): tile layouts with narrow cuts, flush panels (chase, depth) in the wall zones, mirrors, curtain nic…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule('finish-zones')` | 20 | — | порядок 10 |
| `checkRule('mirror')` | 74 | — | the walk over all elements (sweep 'misc', see checks-building.js) |
| `checkRule('curtain-niche')` | 84 | — | a curtain rail hidden in a ceiling: the niche is cut out of the ceilings it touches (sweep 'misc') |
| `checkRule('trim-recessed')` | 133 | — | a recessed plinth / cornice (the groove in the finish): the section must go under the surface and sit on a wall; the sizes of a built-in se… |
| `checkRule('trim-fergipps')` | 177 | — | a profile of Fergipps in a plasterboard ceiling: the flange is made for the thickness of the sheet, the plane is the ceiling's, the body ne… |

### src/blocks/finishes/curtains.js (971 строк)

Curtain rails: hidden in a ceiling niche (plasterboard) or in a stretch ceiling, ceiling plastic or aluminium rails, wall rods on brackets, wall profile rails,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `crFg` | 123 | — | The library section of a rail (Fergipps), or null for the rails of the program |
| `crFgOff` | 128 | — | The axis of the library section from the wall face, mm: at a wall — the wall itself, else `off`, not closer than the profile fits |
| `crU` | 131 | — |  |
| `crRows` | 137 | — | Axis offsets of the rows from the wall face |
| `crFgRail` | 145 | — | Y of the bottom of the runner grooves of a library section, mm down from the sheet (negative — above it) |
| `crZ` | 147 | — | Height of the rail top: the ceiling plane, the top of the niche, or the rod axis on the wall |
| `crNicheW` | 155 | — | Width of the niche (the rails plus 40 mm on the room side) |
| `crNicheD` | 160 | — | Depth of the niche above the ceiling plane, mm (the board of the niche rises by it) |
| `crBars` | 164 | — | Bars of rail of one row for length L: [{len, n}], joints |
| `crFix` | 181 | — | Fasteners: ceiling — every ≤ 500 mm, wall brackets — every ≤ 1200 mm (one bracket carries all rows) |
| `crCaption` | 194 | — | The caption of a curtain rod on the plan (text, screen point, angle, font), or null when the rod is too short on the screen: the draw and t… |
| `XT.curtain` | 209 | — |  |
| `curtainAtWindow` | 864 | э | A curtain rail over the window near p (overhang ext on each side), or null (samples 3) |
| `mkCurtain` | 902 | — |  |
| `defineTools: curtain` | 965 | — | Карниз для штор: в нише, в натяжном потолке, потолочный, настенный, электро |

### src/blocks/finishes/evroplast-db.js (20 строк)

Сечения карнизов, плинтусов и молдингов Европласт (162 артикулов): генерируется tools/evroplast-profiles.js из DXF (models/inbox/evroplast) и models/src/interi…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `EVROPLAST_ROWS` | 10 | в |  |
| `EVROPLAST_ORN` | 18 | в | Ornament modules of the plinths with a relief (from OBJ, tools/evroplast-ornament.js): article → { period, step, v, f }; v — Int16 xyz (t a… |

### src/blocks/finishes/evroplast.js (205 строк)

Library of cornice, plinth and molding sections of Evroplast (from DXF, tools/evroplast-profiles.js): read-only profiles of the kind «trim» that are not stored…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `EVR_PROFILES` | 17 | э | Profiles of the library (objects of the kind «trim» with the fields art, brand, series, h, d, len, mat, flex, url, src) (shell 1) |
| `evrFind` | 45 | э | Library profiles whose article or name contains the text (case-insensitive); an empty text gives all of them (shell 1) |
| `evrByArt` | 52 | — | The library profile of an article typed by the user («1.50.162», «1.50.130f»), or undefined |
| `evrThumb` | 61 | э | SVG miniature of a section (X from the wall to the right, Y from the ceiling down; the wall and the ceiling are drawn as lines; a molding s… (shell 1) |
| `evrInfoHtml` | 86 | э | HTML of the data of a library profile (article, series, size, length of a bar, material, link) for the properties panel and the window of p… (shell 1) |
| `evrOrnament` | 110 | в | The ornament module of a library profile: { period, pos: Float32Array (t, X, Y in mm, three per vertex), idx: Uint16Array } or null; decode… |
| `clipHalf` | 128 | — | Clips a convex polygon of [x, y, z, u, v…] points by the half-space s(point) ≥ 0 (s — a function of the point), interpolating all the numbe… |
| `evrOrnamentAdd` | 149 | в | Adds the ornament of a plinth with a relief to the mesh builder: the module is repeated along every straight run of the path (from its star… |

### src/blocks/finishes/fergipps-db.js (11 строк)

Сечения профилей Fergipps / Interior Center (30): генерируется tools/fergipps-profiles.js по чертежам карточек каталога (https://interior-center.kz/tenevoy_pro…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FERGIPPS_ROWS` | 9 | в |  |

### src/blocks/finishes/fergipps.js (365 строк)

Library of the aluminium profiles Fergipps / Interior Center (shadow gaps of a ceiling, hidden and micro plinths, joint profiles, curtain rails, light lines, a…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `fgPairs` | 30 | — | A flat list x0, y0, x1, y1… as points |
| `areaOf` | 36 | — | Signed area of a contour |
| `turned` | 38 | — | The contour with the turn the swept section needs (the sides look outwards): as in the other sections of the zone |
| `profOf` | 40 | — | The library profile of a row; `wall` — the joint profile turned for a seam of a wall (X — out of the wall, Y — along its height) |
| `FG_PROFILES` | 104 | э | Profiles of the library (objects of the kind «trim» with the fields cols, led, gap, sheet, seat, rows, len, tbd, note …) (shell 2) |
| `fgFind` | 111 | э | Profiles of this library by a part of the name or of the id; an empty text gives all of them (shell 1) |
| `fgProf` | 113 | в | The Fergipps section of an element (its `prof`), or null when the section is not of this library |
| `fgShift` | 118 | в | The extra shift of the section from the wall, mm: only a profile with an adjustable gap (БП80, 20–40 mm) by the property `gapw` |
| `fgSeat` | 122 | в | The distance from the path (the wall) to the edge of the plasterboard sheet, mm: the visible fin of the profile |
| `fgCut` | 130 | в | Quads that a section cuts out of a ceiling along a path: between the fins of the profile (a profile in the field — both sides of its axis,… |
| `fgLed` | 150 | в | LED strips of a section along a path: [[a, b, {w, t, sec}]] — the axis of the strip, its box (w across in the plan, t high) and its long ed… |
| `fgLit` | 179 | в | Is there an LED strip in the profile (a line ПОДСВЕТКА made from it) |
| `dSvg` | 182 | — | The path data of a closed contour by the maps of coordinates |
| `secPaths` | 184 | — | The paths of a section (metal, details, strip) for an SVG by the maps of coordinates |
| `fgThumb` | 201 | э | SVG miniature of a section; w, h — box in px (shell 1) |
| `fgInfoHtml` | 217 | э | HTML of the data of a library profile for the properties panel (sizes of the drawing, bar, what is not from the drawing, link) (shell 1) |
| `fgSheetSvg` | 236 | э | The sheet «Профили»: all the sections in one scale (k px per mm) with the signed sizes, as an SVG text (shell 1) |
| `fgSpec` | 329 | в | The specification of a profile: metres, bars, joints, corners, the diffuser, the damper of a stretch ceiling, clamps, the insert, the fixin… |

### src/blocks/finishes/finish-path.js (290 строк)

The face a wall finish lies on, as a developed strip: s runs along the face (mm), d is the depth outward from the structural face

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PANEL_DEF` | 19 | в | Defaults of a panel layout per material key (width along the face, height 0 = whole zone, joint) |
| `facePath` | 28 | э | Face path of a wall side: { s0, s1, L, at(s, d) → point, out(s) → outward unit vector, xs(s) → wall x or null } (shell 1) |
| `finAt` | 119 | в | Thickness of the finish on a wall side at s (clamped to the wall) and height z: the face the trims sit on |
| `zoneSpan` | 128 | в | The developed s range of a zone: a zone reaching a wall end continues around its rounding (unless wrap is off) |
| `panelGrid` | 136 | в | Panel layout of a zone: columns [sa, sb] along the face and rows [za, zb]; joints of pg mm between panels |
| `segSplit` | 171 | в | Flat panels cannot cross a bend: a panel is cut at the joins of the straight face and a rounding, and on a curved part into facets no wider… |
| `zoneSegW` | 189 | в | Width of a segment on a curve for a zone, mm |
| `zoneBend` | 192 | в | Bending mode of a zone: 'smooth' (bent with the face) or 'seg' (flat facets) |
| `faceSamples` | 197 | в | s samples of a piece of the face: dense on curved parts (≤ 4°, ≤ 60 mm), the ends only on straight ones |
| `bevAt` | 217 | — | Point of the face path with the ends of a panel cut along the neighbour wall: bev = { ka, kb } — the shift of the start (sa) and of the end… |
| `panelMesh` | 227 | в | Adds a panel (s range sa…sb, height za…zb, depth da…db outward) to a mesh builder in world coordinates (z of the wall base added by the cal… |
| `panelPlan` | 274 | в | Plan outline of a panel band (depth da…db): a closed polygon in world x/y |

### src/blocks/finishes/finishing.js (1364 строк)

Wall finishing: whole sides or zones, panels, areas and edges for the specification, the finishing tool

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FINM` | 52 | э | wall finishing tool: whole side or zones; panels surface / flush with the build-up; substrate made up from sheet materials; joint profiles… (furniture 2, building 1, plumbing 1) |
| `subFill` | 101 | — | best set of 1–3 sheets that fills the gap without exceeding it; the rest goes to adhesive / mounting layer |
| `sideLayers` | 120 | — |  |
| `zoneCalc` | 124 | э | (building 1, furniture 1) |
| `zoneOpsRects` | 171 | в |  |
| `zoneArchPolys` | 187 | в | The finish over the arches of the openings: the corners of their bounding boxes inside a zone, cut by its cells (panels) and by what covers… |
| `zoneArchArea` | 204 | — | Area of the finish over the arches in a zone, mm² |
| `FACE_BLOCKERS` | 210 | э | Elements that stand against a wall face and close part of it, by type:kind → (e) => { poly: world outline, z0, z1 (absolute heights) } \| nu… (plumbing 1) |
| `sideObstacles` | 217 | э | Covered parts of a wall side — no finish there: walls abutting or crossing the face (T- and X-joints, the inner corners at the ends) and el… (plumbing 1) |
| `sideObstacles0` | 224 | — |  |
| `zoneCuts` | 313 | в | Everything a zone does not cover on its side: openings and the covered parts (sideObstacles) |
| `sideObstArea` | 317 | в | Area of the covered parts of a wall side within the wall (m²) — taken off a whole-side finish |
| `zoneX` | 328 | — | The x range (wall frame) a zone really covers: a zone that starts or ends at the wall end (x ≤ 5 mm from it) runs to the ridge of an outer… |
| `bevelRects` | 344 | — | Pieces cut by the abutting walls get their ends along the slanted face of the wall: `x1` / `x0` is moved to the structural face line and ka… |
| `planPieces` | 358 | — | Pieces of the columns [a, b] seen from above (the walls that cover the whole height of the zone cut them) |
| `zoneRects` | 364 | э | (building 1) |
| `zoneArea` | 368 | — |  |
| `zonesArea` | 371 | в |  |
| `zoneEdges` | 374 | — |  |
| `zoneProfLen` | 384 | — |  |
| `faceFinishAt` | 389 | э | finished surface offset (from the structural face) at a point of a wall side — used for bindings like the flush plate (plumbing 2, furniture 1) |
| `withZones` | 399 | э | (building 1, views 1) |
| `bevelBox` | 409 | — | A box whose ends are slanted: the end x moves by ka / kb per mm of depth from the face (wall frame, y — across) |
| `zoneSurfDesc` | 448 | — | The surface of a zone of a wall for the 3D texture: decorative plaster — grain, veneer panel — grain along the height (z.grain 'h' — across… |
| `zonesGroup` | 453 | — |  |
| `zoneFollows` | 548 | — | The face path of a zone, or null when the plain straight build is exact (straight wall, no rounding, no layout) |
| `zonePieces` | 559 | — | Pieces of a zone in face coordinates (x = s): the panels of its layout (panels) or the whole span, minus openings |
| `wpGeo` | 579 | — | Geometry of a wall-panel zone for battens, profiles and the specification: pieces without layout, grid, battens (wpBattens) and runs of the… |
| `wpZoneInfo` | 596 | в | Offset, battens and profile runs of a wall-panel zone for the checks and tests: null for other zones |
| `zonePanels` | 611 | — | Panels of a zone for the specification: full panels and cut ones (by area), with the layout |
| `drawZonesPlan` | 626 | э | (view2d 1) |
| `zonesSpec` | 695 | в |  |
| `brush` | 832 | — |  |
| `wallSideAt` | 847 | э | (building 1) |
| `applySide` | 862 | — |  |
| `newZone` | 872 | — |  |
| `mkFinish` | 897 | э | (commands 1) |
| `showFinPop` | 1015 | — | Shows or hides the floating panel of the finishing brush (a `float` window of the common frame, id finpop); closing it with × ends the comm… |
| `zonesPanel` | 1130 | э | (shell 1) |
| `zoneOptsHTML` | 1180 | — | Thickness / mounting / system fields of a zone row of the wall properties (a string of ready markup) |
| `wpSelHTML` | 1199 | — | System choice and orientation of a wall-panel zone (the kind and the mounting come from the system) |
| `wpBrushHTML` | 1220 | — | Brush row of the finishing tool for wall panels: the system and the orientation |
| `wpCalcText` | 1237 | — | The offset of a wall-panel zone from the wall (panel + battens) and what the system leaves to be clarified |
| `panelLayoutHTML` | 1243 | — | Panel layout of a zone: size, joint, alignment, bending on curves |
| `surfPanel` | 1269 | — | Row of the surface of a zone (finish; the grain of a veneer) for the panel: plaster, veneer, panels and paint have a finish in 3D |
| `bindZones` | 1286 | э | (shell 1) |

### src/blocks/finishes/floor-cover.js (1787 строк)

Floor coverings of a floor zone (floorz.cover): materials with their standard formats, layout generator (deck with offsets, English 1/2, 1/3, classic / double…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `COVER_MAT` | 27 | э | (building 1, heating 1) |
| `COVER_PAT` | 138 | в |  |
| `coverCfg` | 191 | э | Effective covering config of a floor zone (defaults by the finishing layer) (building 1, heating 1, routing 1) |
| `cstCfg` | 254 | — | Constructor settings (flat, so the properties form binds them directly): n bands from the wall inward, each b{i}w — width, b{i}l — tile len… |
| `cstInset` | 285 | — | The polygon (CCW, [x, y]) moved inward by d: each edge shifted along its inner normal, neighbours intersected |
| `cstPieces` | 316 | — | Pieces of the constructor in the layout frame: border tiles along every wall (clipped to their band, mitred or with corner tiles), then the… |
| `fcShade` | 424 | — |  |
| `coverSize` | 429 | в |  |
| `rectP` | 441 | — |  |
| `ccwP` | 447 | — |  |
| `coverPieces` | 459 | — | Pieces of the pattern covering the layout-frame box [x0,x1]×[y0,y1]: [{ p: [[x,y]…], sh, ins }] |
| `clipConvex` | 662 | — | Sutherland–Hodgman: subject polygon (any) clipped by a convex CCW polygon |
| `fcDedup` | 695 | — |  |
| `areaA` | 705 | — |  |
| `convexParts` | 720 | — | A simple polygon ([x, y]…) as convex parts (triangulation, then neighbouring triangles merged while the result stays convex — Hertel–Mehlho… |
| `mergeFrags` | 765 | — | Fragments of one piece (convex, CCW) that share an edge are joined back into one outline |
| `coverTrans` | 801 | — | Openings next to the zone: [{ o (door / opening), rect (world, CCW), side, depth, pos, kind, len }] |
| `coverLayout` | 831 | в | Layout of the covering: pieces in world coordinates with counts |
| `coverLayout0` | 869 | — |  |
| `coverCutting` | 1165 | — | Cutting of the floor pieces by tile kinds (a pattern may have two: tile and insert) |
| `slopeRegions` | 1188 | — | Convex regions of the zone between the slope lines (one point drain — triangles to the corners; a drain line — two sides) |
| `coverStats` | 1257 | в | Summary: areas, waste, packs, glue / grout, plywood |
| `colVar` | 1329 | — |  |
| `drawCover` | 1330 | э | (building 1) |
| `coverMesh` | 1435 | э | 3D pieces of the covering on the surface function f(x,y) (top of the finishing layer) (building 1) |
| `cstRows` | 1504 | — | Rows of the constructor in the covering panel: the bands one by one, the corners, the field |
| `coverPanel` | 1541 | э | (building 1) |
| `coverSpec` | 1658 | э | (building 1) |
| `coverChecks` | 1740 | э | (building 1) |
| `uiHooks.floorCover` | 1787 | — |  |

### src/blocks/finishes/layout-cut.js (280 строк)

Cutting of tiles (wall tiles, floor tiles and porcelain, planks) for a layout: which tile each cut piece comes from, where in that tile it lies, and what goes…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lcBox` | 16 | — | blocks/finishes/layout-cut |
| `lcArea` | 29 | — |  |
| `lcHull` | 39 | — | Convex hull, CCW |
| `lcApart` | 57 | — | True when two convex polygons are at least `gap` apart (separating axis test) |
| `lcTurn` | 87 | — | The local polygon turned in the tile: 0 / 90 / 180 / 270° |
| `cutLayout` | 99 | в | Cuts the pieces |

### src/blocks/finishes/layout-view.js (720 строк)

«Раскладка детально» — the layout of a tiled wall zone or a floor covering on one page, the way a master reads it: the outline of the surface, the layout schem…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `lvPct` | 25 | — |  |
| `lvN2` | 26 | — |  |
| `lvMm` | 27 | — |  |
| `layoutData` | 36 | — | { title, sub, outline: [[x,y]][], holes: [[x,y]][], pieces: [{ poly, no, lbl, full, sheet, grp, w, h, mit, slope }], groups: [{ W, H, src,… |
| `lvFit` | 209 | — |  |
| `lvPts` | 223 | — |  |
| `outlineSvg` | 232 | — | Outline with overall sizes |
| `schemeSvg` | 260 | — | The layout scheme: pieces, numbers, sizes, mitre and slope lines, the start point |
| `lvDimH` | 310 | — |  |
| `lvDimV` | 313 | — |  |
| `sheetSvg` | 318 | — | One cut tile: the pieces it gives and what goes to waste |
| `cuttingHtml` | 338 | — |  |
| `tableHtml` | 358 | — |  |
| `openLayoutView` | 374 | — |  |
| `renderLayoutView` | 422 | — |  |
| `lvHighlight` | 439 | — |  |
| `onBodyClick` | 453 | — |  |
| `pickInScheme` | 472 | — |  |
| `setLayoutCfg` | 497 | — | Changes the layout settings of the zone being viewed |
| `lvTarget` | 505 | — |  |
| `lvApply` | 514 | — |  |
| `printLayout` | 549 | — |  |
| `layoutAt` | 572 | — | Finds the tiled wall zone / floor zone under a plan point |
| `mkLayOrg` | 584 | — |  |
| `defineTools: layorg` | 654 | — | Начало раскладки плитки — точка на стене или на полу, с привязками |
| `tilePicAction` | 669 | — | Own texture of a tile face (the buttons of the panel of a tile zone / a floor covering): «add» picks a picture file and puts it into the st… |
| `initLayoutView` | 709 | э | Wires the module: the buttons «Раскладка детально» / «Начало…» in Properties (shell 1) |

### src/blocks/finishes/mirrors.js (542 строк)

Mirror generator: shapes, frames, lighting, heating, mounting

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `MRPRE` | 44 | э | (samples 3) |
| `mirrorOutline` | 94 | — |  |
| `mirrorFrame` | 148 | — |  |
| `mirrorPerim` | 151 | — |  |
| `mirrorBuild` | 161 | — |  |
| `mirrorPower` | 248 | — |  |
| `mirrorChecks` | 251 | в |  |
| `XT.mirror` | 276 | — |  |
| `mkMirrorObj` | 493 | — |  |
| `defineTools: mirrorobj` | 534 | — | Зеркало-предмет (генератор): шаблон, форма, подсветка, сенсор на стене |

### src/blocks/finishes/molding-editor.js (1182 строк)

The molding layout editor: an elevation of the wall face with its openings, where frames and lines are drawn, moved and resized by hand (snapping to each other…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mleFace` | 32 | — | Elevation frame of a molding: wall length, height, openings, and s ↔ x (x — left to right as seen from the face) |
| `mleItems` | 60 | — | Items of a molding in face coordinates (x, z); generated layouts are converted on the first edit |
| `mleToX` | 99 | — | Stored item (s along the wall) → face item (x), and back |
| `mleToS` | 122 | — |  |
| `mlePts` | 147 | — | Points of an item (for snapping, moving, mirroring, range) |
| `mleShift` | 164 | — | Moves an item by dx, dz (from its copy o) |
| `mleCols` | 178 | — | Column widths of a zone from a spec: numbers are millimetres, «*» shares what is left equally, «2*» takes two shares; an empty spec or «авт… |
| `mleGenerate` | 208 | — | Generates face items |
| `mleArchFrame` | 291 | — | The molding round an arched opening at the distance d from its edge: the straight sides, the curve (one arc, two arcs of a pointed arch, a… |
| `openMoldingEditor` | 339 | э | (shell 1) |
| `mleDuplicate` | 530 | — | Puts a copy of the selected item to the right of it and selects the copy |
| `mleMirror` | 542 | — | Mirrors the whole layout across the width of the wall face `F` |
| `mleClear` | 557 | — | Removes every item of the layout |
| `mleDelete` | 562 | — |  |
| `mleApply` | 569 | — | Writes the items into the molding (mode «custom»), with its range on the wall for the plan |
| `mleView` | 601 | — |  |
| `mleItemD` | 613 | — | SVG path (screen) of a line item: frame, line, arc or spline |
| `mleDecorSvg` | 645 | — | SVG of a decor element (or a corner element of a frame) at x, z of size w × h |
| `mleRender` | 662 | — |  |
| `mleDimSvg` | 787 | — |  |
| `mleHandles` | 805 | — |  |
| `mleSnapLines` | 831 | — | Snap values: wall ends, floor / top, openings, other items |
| `mleSnap` | 848 | — |  |
| `mleEndSpline` | 861 | — | Finishes the spline being drawn |
| `mleBindSvg` | 871 | — |  |
| `mleSelPanel` | 1025 | — | Numeric fields of the selected item (from the left end of the face, from the floor) |
| `mlSheetDims` | 1124 | э | Dimensions of a molding for a 3D view on a sheet (an elevation): the chains of offsets and the molding's own dimensions, as 3D dimensions (… (views 1) |
| `mlFacing` | 1177 | э | Does a molding face the view direction f (looking along f)? (views 1) |

### src/blocks/finishes/moldings.js (999 строк)

Wall moldings: a profile is swept along a geometry drawn on the face of a wall

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mlEnsureProfiles` | 108 | — |  |
| `mlGallery` | 113 | — | The gallery of the Evroplast molding sections in the panel: a search field by article and a miniature button for each section (picked one i… |
| `mlProf` | 128 | в |  |
| `ML_CORNER` | 139 | в |  |
| `ML_CE` | 147 | в | Corner elements of a frame (the moulding stops at them, no mitre cut) |
| `ML_DECOR` | 149 | в | Stucco decor on the wall face |
| `ML_DECOR_SZ` | 159 | в | Default sizes of a decor element (w × h, mm) |
| `mlArc3` | 169 | в | Points of an arc through a, m, b (face or wall coordinates); a straight line when they are in line |
| `mlSpline` | 195 | в | A smooth curve through the points (Catmull–Rom), sampled |
| `mlPathLen` | 214 | — |  |
| `mlFrameElems` | 220 | — | A frame with corner elements: four straight pieces between the corners and the corner elements themselves |
| `mlFrames` | 254 | в | Number of frames of a layout (a frame with corner elements is four pieces) |
| `mlWall` | 257 | — | Wall, its frame and the face side of a molding |
| `mlFace` | 267 | — |  |
| `mlAt` | 276 | — | World point of (s along the face, d off the finished face, z): moldings sit on the finish (panels, tiles) |
| `mlDens` | 281 | — | A path (s, z) split so that it follows the bends of the face (curved wall, roundings) |
| `mlArc` | 303 | — | An arc of points (s, z) around (cs, cz) from a0 to a1 (radians) |
| `mlFramePath` | 312 | в | A closed frame path (s, z), starting in the middle of the bottom edge (the seam on a straight piece) |
| `mlLayout` | 349 | в | The layout: [{path:[[s,z]…], closed, len, corners}], skipping frames over openings |
| `mlDecorMesh` | 480 | — | A stucco element as a low relief: discs, ellipses, plates (mb in the face frame: x along, y up, z off) |
| `mlCaption` | 582 | — | The caption of a moulding on the plan (text, screen point, angle, font), or null when it is too short on the screen: the draw and the hook… |
| `XT.molding` | 595 | — |  |
| `moldingAt` | 858 | э | A molding entity on the wall face near p (whole wall, or s0…s1) (samples 2) |
| `mkMolding` | 884 | — |  |
| `defineTools: molding` | 957 | — | Молдинги на стене: рамки, поясок — профиль выдавливается по раскладке |
| `mlChains` | 968 | в | Chain dimensions of a layout in face coordinates (x from the left end of the face, z from the floor): under every row of frames — from the… |
| `migrate.step(order 20)` | 997 | — |  |

### src/blocks/finishes/profiles-api.js (16 строк)

Writes into the key S.profiles that the block `finishes` owns, as functions: other blocks call these instead of assigning S.profiles themselves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `profilesSet` | 10 | э | S.profiles = arr: assigns this very array (samples 1, shell 1) |
| `profilesPush` | 14 | э | S.profiles.push(p); returns the new length like push (shell 1) |

### src/blocks/finishes/spec-finishes.js (42 строк)

Specification section of the finishes block: the table «Отделка стен» — the surface finishes of the wall faces (paint, plaster, tiles …) and the finishing zone…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('wall-finish')` | 12 | — | порядок 40, «Отделка стен» |

### src/blocks/finishes/tiles.js (540 строк)

Tile/porcelain layout generator: formats, joints, patterns, cuts, grout and glue

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TILEF` | 18 | э | tile / porcelain generator: formats, joints, patterns, alignment, cutting with kerf, factory-edge-only vs offcut reuse, consumption (plumbing 1) |
| `isTileK` | 37 | э | (building 1, plumbing 1) |
| `tileCfg` | 38 | э | (building 1, plumbing 1) |
| `tileDims` | 61 | — |  |
| `tileLayoutAt` | 66 | — |  |
| `cutByArch` | 148 | — | A rectangle without an arched opening: what is left over the curve and beside the jambs (above the sill of the opening) |
| `tileAnchor` | 195 | — | Tile start for a manual point: the joint, the tile centre or the tile corner lies at v |
| `tileOrigins` | 198 | — |  |
| `minCutOf` | 212 | — |  |
| `tileLayout` | 220 | э | (plumbing 1) |
| `tilePack` | 265 | — | how many tiles the cut pieces really need: the cutting of every piece (blocks/finishes/layout-cut) |
| `tileMiterLines` | 297 | — | Lines of the zone that get a 45° mitre (запил): the outer corners of the wall on this side, a free wall end, and the reveals of windows and… |
| `wallEndOuter` | 329 | — | True when the face of side s turns round an outer corner at the wall end (or the wall ends freely there) |
| `tileGrout` | 364 | э | (plumbing 1) |
| `tileGlue` | 368 | э | (plumbing 1) |
| `tileMeshes` | 372 | в | 3D of a tiled zone: the glue, the grout and the tiles with the surface (finish, own picture) of the configuration |
| `tilePics` | 412 | — | Own pictures of the tile face (references of the store of the project) of a tile configuration: [ref] |
| `holeOutline` | 416 | в | The outline of an arched hole of zoneOpsRects in the frame of the wall |
| `tileSVG` | 417 | — |  |
| `tilePanel` | 449 | в |  |

### src/blocks/finishes/trims.js (1164 строк)

Transition elements: plinths, shadow gaps, cornices

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TRIMK` | 25 | э | (commands 1, furniture 1) |
| `trimProfOpts` | 51 | — | Sections to choose for a trim: the document's and the built-in ones, and of a manufacturer's library only those of the zone of the trim (a… |
| `trimProfiles` | 62 | э | (building 1) |
| `trimWallPath` | 305 | э | (shell 1) |
| `trimPts` | 323 | — |  |
| `trimPath` | 326 | — |  |
| `trimSecBox` | 337 | — | Bounding box of a section in the frame of the trim (x from the surface the trim sits on, negative — into the wall / the finish; y from the… |
| `trimSecOf` | 348 | — | The section of a trim for the data that are not in a document copy (the flags `inset` / `tbd` of the built-in sections) |
| `trimCanRecess` | 354 | в | Can the trim be recessed: its section goes under the surface it sits on (negative x), by the geometry of the section |
| `trimRecess` | 366 | в | The groove of a recessed trim (e.rec) in the wall it sits on: the section goes under the finished surface by its own depth (the geometry of… |
| `trimCornerKinds` | 415 | — | Corners of a wall trim at its two ends, by kind: at an outer corner of the walls the face reaches its ridge beyond the axis, at an inner on… |
| `trimProbes` | 437 | в | Points beside the middle of the longest piece of the trim, 150 mm off the path to both hands: [the room side first, the other hand] |
| `trimFree` | 455 | — | Detaches a wall trim (its current path becomes a free polyline) |
| `trimLen` | 460 | — |  |
| `trimChain` | 468 | э | The walls of one face run from wall w (side sd): along the joins end to end, both ways — at each end the single joined wall continues the f… (commands 1) |
| `trimWallAdd` | 498 | э | Adds trims of a kind along the face of wall w (side sd) — the whole face, a floor trim broken at the doors; a piece already there (same kin… (commands 1, shell 1) |
| `trimSAt` | 537 | — | The developed s of a point on the face of a wall trim (nearest point of its face, the whole face) |
| `plParam` | 569 | — | Length parameter of the nearest point of a polyline (free trims) |
| `plSub` | 589 | — |  |
| `trimRemovePiece` | 611 | — | Removes the piece of a trim between points p1 and p2 (an unwanted run behind a cabinet, across a niche): a wall trim stays two wall trims o… |
| `mkTrimGap` | 640 | — |  |
| `defineTools: trimgap` | 698 | — | Удалить участок плинтуса / профиля между двумя точками |
| `trimRound` | 706 | — | True when the wall end of a wall trim is a rounding (the trim bends, no corner piece) |
| `trimRecessRows` | 716 | — | Rows of the panel of a trim that can be recessed: the switch «Встраиваемый», the groove it makes (the depth is the section's, what is in th… |
| `fgRows` | 739 | — | Rows of the panel for a section of Fergipps: the data of the drawing, the colour of the card, the bar, the gap, the diffuser, a mismatch of… |
| `trimLed` | 766 | — | Puts an LED strip into the profile: a line of the tool «Подсветка» that follows the profile (its own profile is not counted) |
| `trimSheet` | 774 | — | The window with all the sections of the library in one scale |
| `XT.trim` | 781 | — |  |

### src/blocks/finishes/ved-finishes.js (215 строк)

Source of ведомостей «Ведомость отделки помещений»: по помещению — покрытие пола (материал, раскладка, размер), стяжка, потолки (registry blocks/spec/ved-model)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `roomOfPts` | 27 | — | Name of the room that holds one of the points (the first that is in a room) |
| `moldingProbes` | 35 | — | Points beside the middle of the wall of a molding, 150 mm off the face: [the side of the molding, the other side] |
| `specRowsOf` | 45 | — | Runs XT[type].spec of one element into a fresh set of rows: [{ key, name, u, q, L?, ids }] in the order they were put |
| `trimRecords` | 65 | — | Profiles of the project by room: one record per (level, room, kind, profile) |
