# Указатель блока geometry — Геометрия

Паспорт блока: `src/blocks/geometry/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/core/csg.js (338 строк)

Constructive solid geometry on polygon meshes with BSP trees (union, subtract, intersect)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `csgSub` | 15 | — |  |
| `csgDot` | 16 | — |  |
| `csgCross` | 17 | — |  |
| `csgLen` | 18 | — |  |
| `csgLerp` | 19 | — |  |
| `csgPlaneOf` | 22 | — | Plane through three points: { n, w } with n·p = w |
| `csgPoly` | 38 | в | A polygon of a solid: { v, s, pl } (null for a degenerate one); s — the tag carried through the operations |
| `csgFlip` | 43 | в | The polygon turned over (the normal reversed, the tag kept) |
| `csgSplit` | 50 | — | Splits polygon p by plane pl into the four lists |
| `CsgNode` | 92 | — | BSP node |
| `csgUnion` | 178 | э | A ∪ B (building 1) |
| `csgSubtract` | 192 | э | A − B (building 2) |
| `csgIntersect` | 207 | — | A ∩ B |
| `prismSolid` | 225 | э | Prism: 2D polygon (array points [u, v]) in a plane frame { o, u, v, n } extruded along n from t0 to t1 (building 2, shell 1) |
| `csgEarClip` | 265 | — | Ear clipping of a simple CCW polygon (array points); returns triangles as point triples |
| `solidVolume` | 303 | э | Volume of a closed polygon solid, mm³ (divergence theorem) (building 1) |
| `csgPolyArea` | 309 | э | Area of a planar polygon, mm² (building 1) |
| `solidBBox` | 318 | э | Bounding box of a polygon solid (building 1) |
| `csgFrame` | 330 | э | Orthonormal frame of a plane with normal n: u horizontal when possible (for walls: along, v up) (building 1, shell 1) |

### src/core/geom.js (310 строк)

2D vector math and geometric predicates (points, segments, arcs, polygons)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `P` | 9 | э | geometry (building 27, drafting 13, electrical 12, hvac 11, plumbing 7, finishes 5, furniture 5, io 5, mep 5, shell 5, views 5, network 4, samples 4, view2d 4, view3d 3, commands 2, routing 2, agent 1, assembly 1, catalog 1, checks 1, heating 1, model 1) |
| `add` | 10 | э | (building 27, drafting 10, finishes 9, furniture 7, electrical 6, hvac 5, plumbing 5, io 3, shell 3, view2d 3, commands 2, views 2, agent 1, heating 1, model 1, network 1, routing 1) |
| `sub` | 11 | э | (building 23, drafting 12, plumbing 12, electrical 8, furniture 8, finishes 7, hvac 4, shell 4, views 4, io 3, samples 3, view2d 3, commands 2, agent 1, heating 1, model 1, network 1, routing 1, view3d 1) |
| `mul` | 12 | э | (building 29, drafting 9, finishes 9, furniture 7, electrical 6, hvac 5, plumbing 5, io 3, shell 3, views 3, commands 2, view2d 2, agent 1, heating 1, model 1, network 1, routing 1) |
| `dot` | 13 | э | (building 17, plumbing 12, drafting 8, electrical 7, finishes 6, furniture 4, samples 3, views 3, commands 2, hvac 2, view2d 2, agent 1, heating 1, io 1, model 1, network 1, routing 1) |
| `cross` | 14 | э | (drafting 4, building 2, io 2, view2d 2, commands 1, heating 1, hvac 1, plumbing 1) |
| `len` | 15 | э | (drafting 4, building 2, commands 2, io 1, model 1, plumbing 1) |
| `dist` | 16 | э | (building 24, plumbing 16, drafting 13, electrical 12, hvac 10, finishes 6, furniture 6, network 5, views 4, shell 3, view2d 3, commands 2, io 2, samples 2, agent 1, assembly 1, heating 1, model 1, routing 1, view3d 1) |
| `nrm` | 17 | э | (building 10, drafting 9, electrical 5, furniture 4, finishes 3, hvac 3, commands 2, plumbing 2, shell 2, view2d 2, views 2, heating 1, io 1, model 1, routing 1, view3d 1) |
| `ang` | 21 | э | (drafting 11, building 5, finishes 3, electrical 2, view2d 2, commands 1, furniture 1, io 1, model 1, plumbing 1, shell 1) |
| `polar` | 22 | э | (drafting 9, view2d 2, building 1, furniture 1, io 1, model 1, shell 1) |
| `mid` | 23 | э | (building 14, drafting 9, hvac 4, electrical 3, finishes 2, plumbing 2, view2d 2, commands 1, furniture 1, heating 1, io 1, model 1, shell 1, views 1) |
| `rotP` | 24 | э | (drafting 4, building 1, commands 1, model 1) |
| `nAng` | 31 | э | (drafting 7, io 1, shell 1, uikit 1, view2d 1) |
| `sweepOf` | 32 | э | (drafting 6, io 1) |
| `angIn` | 36 | э | (drafting 3, model 1, view2d 1) |
| `fmt` | 37 | э | (building 20, shell 12, views 10, drafting 7, finishes 7, hvac 6, plumbing 6, electrical 3, commands 2, network 2, routing 2, furniture 1, uikit 1, view2d 1, view3d 1) |
| `fmtMoney` | 41 | э | (shell 1) |
| `plural` | 51 | э | The form of a Russian noun agreeing with a number: 1, 21, 101 … → one; 2–4, 22–24 … → few; 0, 5–20, 11–14, 25 … → many; a fractional number… (building 8, electrical 8, plumbing 7, furniture 4, shell 4, views 4, finishes 3, hvac 3, io 3, network 3, mep 2, catalog 1, drafting 1, heating 1, routing 1, spec 1) |
| `fmtNum` | 65 | э | A number for people: fixed digits after a decimal comma («2,5»); a value that rounds to zero loses its minus (building 16, electrical 11, finishes 9, shell 5, hvac 4, furniture 3, plumbing 3, views 3, drafting 1, heating 1, io 1, network 1, view2d 1) |
| `clamp` | 70 | э | (building 10, electrical 8, drafting 5, plumbing 4, shell 3, commands 2, finishes 2, hvac 2, io 2, view2d 2, furniture 1, routing 1, view3d 1) |
| `segPt` | 71 | э | (building 13, plumbing 11, electrical 8, hvac 5, finishes 4, drafting 3, furniture 3, network 3, commands 2, assembly 1, io 1, model 1, shell 1, view2d 1, views 1) |
| `segSeg` | 78 | э | (hvac 3, building 2, plumbing 2, electrical 1, model 1, view2d 1) |
| `lineLine` | 88 | э | (drafting 1, view2d 1) |
| `segCirc` | 94 | э | (model 1, view2d 1) |
| `circCirc` | 108 | э | (model 1) |
| `arc3` | 117 | э | (drafting 1, io 1) |
| `onArc` | 139 | э | (view2d 2, model 1) |
| `polyArea` | 140 | э | (building 12, drafting 5, electrical 2, finishes 2, furniture 2, heating 2, hvac 2, agent 1, commands 1, io 1, network 1) |
| `polyCentroid` | 149 | э | (building 9, electrical 2, network 2, shell 2, commands 1, drafting 1, finishes 1, furniture 1, heating 1, hvac 1, model 1, plumbing 1, view2d 1) |
| `inPoly` | 171 | э | (building 19, plumbing 9, electrical 7, furniture 6, hvac 6, drafting 4, finishes 4, commands 1, heating 1, model 1, network 1) |
| `convexHull` | 180 | э | (building 1, catalog 1, plumbing 1) |
| `filletPoly` | 207 | э | Rounds the corners of a closed polygon (building 1) |
| `arcPts` | 256 | э | Points of the short arc around C from P1 to P2 (both on the circle), including the ends (building 1) |
| `triPolyXY` | 266 | э | polygon helpers (building 3, finishes 1) |

### src/core/loft.js (76 строк)

Mesh helpers on top of MB: superellipse rings, lofts, strips, caps, swept pipes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `seRing` | 12 | э | (plumbing 5, electrical 4, hvac 1) |
| `ringAt` | 27 | э | (plumbing 3) |
| `ringScale` | 30 | э | (plumbing 2) |
| `sanCap` | 33 | э | (plumbing 2, electrical 1) |
| `sanStrip` | 47 | э | (electrical 3, plumbing 2, finishes 1) |
| `sanLoft` | 55 | э | (plumbing 5, electrical 4, hvac 1) |
| `sanRingSolid` | 60 | э | (plumbing 1) |
| `sanPipe` | 71 | э | polyline pipe with real bends (quadratic arcs at corners) (plumbing 4) |
| `sanShade` | 76 | э | (electrical 1, plumbing 1) |

### src/core/mesh.js (1678 строк)

MB — the mesh builder used by every 3D model (boxes, cylinders, sweeps, triangles, smooth groups, tags) and surface quality (TQK)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `meshState` | 15 | э | Mutable state of this module that other modules read or change (view3d 5, plumbing 3, electrical 2, furniture 2, assembly 1, building 1, catalog 1, hvac 1, shell 1, views 1) |
| `segQ` | 20 | э | (plumbing 1) |
| `ribSweep` | 32 | э | A ribbed sweep (corrugated pipe / hose) along a polyline: points every half pitch, the radius alternates between r and r - depth (electrical 1, plumbing 1) |
| `ringBasis` | 61 | — | A basis (e1, e2) across the unit axis u, right-handed with u (e1 × e2 = u): the rings of the sweeps below |
| `ringBand` | 75 | э | A thin ring on a round pipe (a bead, a tape): a surface of revolution about the axis through c along the unit vector u with the profile pro… (hvac 1) |
| `helixRidge` | 104 | э | A raised helical strip on a round pipe (the spiral seam): from the distance t0 to t1 along the axis from a (unit u), one turn per pitch, n… (hvac 1) |
| `extrude` | 135 | э | A straight extrusion of a closed section along a line: map(s, x, y) gives the 3D point of section point (x, y) at the distance s; the secti… (building 2, finishes 1) |
| `earClip` | 158 | — | Triangles [i, j, k] (indices) of a simple counter-clockwise polygon [[x, y], …] by ear clipping |
| `extrudeLoops` | 191 | — | A plate: the straight extrusion of a closed outline with a hole (a ring lug, a washer, a flange) from s0 to s1; the outline and the hole ar… |
| `mitreRing` | 273 | э | A rectangular frame from a section with mitred corners: the rectangle x0..x1 × z0..z1 in the plane (x, z), section points [w, d] — w inward… (building 2) |
| `flexRoundR` | 308 | э | The radius at which a flexible (round) duct is rounded in the 3D model and on the plan: one value for both views (hvac 1, view2d 1) |
| `roundPath` | 311 | э | round the corners of a 3D polyline (plumbing 5, electrical 3, hvac 3, building 2, catalog 1, furniture 1, view2d 1, view3d 1) |
| `MB` | 383 | э | (building 18, electrical 13, furniture 7, hvac 6, finishes 5, plumbing 5, shell 3, view3d 3, catalog 2, io 2, network 2, views 2, assembly 1, commands 1, heating 1, mep 1, routing 1) |
| `detailSize` | 1621 | — | Characteristic size of the details in a flat triangle array (9 numbers a triangle): the mean of the longest edge of a triangle, mm |
| `runTags` | 1632 | — | The group of each of n triangles by the starts [[group, first triangle], …] ('' before the first one) |
| `tagRuns` | 1638 | — | The runs [[group, first triangle, count], …] of the triangles by their groups |
| `lodCells` | 1656 | — | Splits a flat triangle array (9 numbers a triangle) into groups of the triangles whose centres fall into one cell of LOD_CELL |

### src/core/surface.js (149 строк)

The surface of a material in 3D: a plain descriptor `{ k, fin, … }` that a mesh group carries (MB.surf), without three.js

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FIN_MODES` | 10 | э | Finishes of a surface: name and the parameters of the material (roughness, strength of the reflection of the surroundings) (finishes 3) |
| `surfFin` | 16 | э | The finish named f, or the one of the kind k when f is not a finish (finishes 1) |
| `PRINT_INK` | 47 | э | The ink of the pad printing (dark grey, not black) and how narrow its technical type is (view3d 1) |
| `PRINT_NARROW` | 48 | э | (view3d 1) |
| `rotN` | 50 | — | Quarter-turn-free normalisation of a turn: degrees in 0…359 (an integer, so that planks of one direction share a group) |
| `finOk` | 52 | — | True for a plain finish name |
| `surfDesc` | 62 | э | A descriptor of a surface: kind k, finish fin (the default of the kind when absent), the turn rot of the texture (degrees), the period sz [… (finishes 3, building 2, electrical 2) |
| `surfPer` | 77 | — | The period of the texture of a descriptor in mm: its own size, else the default of the kind |
| `surfKey` | 79 | в | The key of a descriptor: equal keys — one group of a mesh and one material (the origin of the UV is not in it) |
| `surfSpec` | 87 | э | The parameters of the material of a descriptor: roughness, strength of the reflection of the surroundings, the key of the texture (kind, pe… (view3d 1) |
| `surfUV` | 117 | в | UV of the point of a plane: (a, b) in mm from the origin of the surface, turned by rot degrees, in periods of the texture |
| `surfAxis` | 132 | в | The plane of a triangle in the frame of the builder: which two coordinates make the UV (the dominant axis of the normal): 2 — the plan (x,… |
| `surfHash` | 145 | э | Hash of a string to an unsigned 32-bit integer (the seed of a texture, the choice of a variant of a tile) (finishes 2, view3d 1) |

### src/core/profile.js (301 строк)

Parametric linear parts from manufacturer models («профиль-сечение»): only the cross-section is taken from the model (an outline with grooves and holes + the e…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `profileSource` | 21 | э | Registers the source of the models (called by the library of models when it loads) (catalog 1) |
| `profileId` | 25 | э | Id of the default profile model of a brand (e.g. 'tece-9000000') or null (plumbing 3, building 1) |
| `angleId` | 29 | э | Id of the default connecting angle model of a brand (e.g. 'tece-9010002') or null (plumbing 3, building 1) |
| `profileFind` | 37 | э | Record of the first model of a section and type whose `meta` matches: every key of `match` equals the value in the meta, or (when the meta… (electrical 1) |
| `profileInfo` | 42 | э | Database record of a profile or fitting model (article, name, section size, inertia …) or null (building 2, plumbing 2, electrical 1) |
| `profileLoad` | 46 | э | Starts the load of the geometry of a model (once) and tells whether it is ready: the generator that waits for a model asks with this (electrical 1) |
| `profileReady` | 50 | э | True when the geometry of the model is loaded (for the cache keys of the 3D items; no load is started) (building 2, plumbing 2, electrical 1) |
| `profileProps` | 58 | э | Properties of the section of a profile model for the strength checks: { w, h, t, I, W, Ib, Wb, kg } — size across and along v, an equivalen… (building 1) |
| `profileExtrude` | 85 | э | Extrudes the section of a profile model along a line: map(s, x, y) gives the 3D point of the section point (x, y) at the distance s; the ba… (plumbing 3, building 2, electrical 1, furniture 1) |
| `angleSeat` | 181 | — | Seat of the connecting angle in the model's own axes, from the ports of the model: { c: [x, y, z] } — the point where the face of the profi… |
| `profileAngle` | 193 | э | Puts the connecting angle into a joint: P — the point where the face of the profile A meets the face of the profile B, ey — the unit vector… (plumbing 2, building 1) |
| `modelPlace` | 208 | — | Puts a whole model (all its parts) of the library into a mesh builder: map(x, y, z) places a point of the model (axes of the model after it… |
| `modelTris` | 220 | э | The triangles of a part of a model for a fitting that is repeated many times (a connector, a hanger, a screw of a frame): { col, tag, t } —… (building 1) |
| `trisPut` | 240 | э | Puts a list of model triangles (modelTris) into a mesh builder in the frame { o, x, y, z } (the origin and the three axes, mm; the lengths… (building 1) |
| `profileBars` | 250 | — | Cutting plan: the pieces (mm) go into stock bars of the given length (first fit decreasing, 3 mm per cut); pieces longer than a bar are spl… |
| `profileSpecRows` | 272 | э | Specification rows of the profile parts of one element: [[key, name, q, unit, extra]] — metres of the profile, the stock bars (the quantity… (plumbing 2, building 1) |
| `profileRowPut` | 291 | э | Puts one row of profileSpecRows (or an ordinary [key, name, q, unit] row) through put(section, key, {name, u}, f); the rows with pieces acc… (building 1, plumbing 1) |

### src/core/sanity.js (91 строк)

Limits of numbers and the checks of a project's shape: coordinates and sizes are bounded (no Infinity, NaN or 1e300 gets into the document), and a project that…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `COORD_MAX` | 9 | э | Largest \|coordinate\| in millimetres that may be entered or imported (10 km) (io 1, shell 1, uikit 1) |
| `SIZE_MAX` | 11 | э | Largest \|size\| (thickness, width, height, radius…) in millimetres that a field of the properties panel accepts by default (uikit 1) |
| `numSane` | 16 | э | True for a finite number with \|v\| <= max (agent 1, drafting 1, io 1, shell 1) |
| `ptSane` | 18 | э | True for a point {x, y} whose coordinates are finite and within COORD_MAX (commands 1, shell 1) |
| `entBad` | 21 | э | Why an element of a loaded project cannot be used (null when it can): a non-number or out-of-range coordinate, NaN/Infinity, a missing id/t… (commands 1, drafting 1, io 1, model 1) |
| `docShapeError` | 58 | э | Checks the form of a parsed project ({ents, layers, …}); returns a message in Russian or null when it is fit to be loaded (io 1, model 1) |
| `quarantineEnts` | 82 | э | Removes from o.ents the elements entBad() rejects; returns [{id, type, why}] of the removed ones (o.nextId is repaired when it is missing) (model 1) |

### src/core/solids.js (165 строк)

Generic solids: prisms from polygons, slabs, rounded treads

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `prism3` | 10 | э | (furniture 2, building 1, finishes 1, hvac 1) |
| `slabXY` | 35 | э | (building 1, furniture 1, views 1) |
| `isConvex2` | 47 | — |  |
| `prismPoly` | 61 | э | Extrudes any simple 2D polygon (profile coords a, b; either winding) between t0..t1; map(a, b, t) → [x, y, z] (building 1, finishes 1) |
| `roundTread` | 85 | э | rounded corners of a tread (лучковая ступень): front corners on chosen sides (building 1) |
| `slabCut` | 121 | э | A horizontal slab z0…z1 over the polygon `outer` ([[x,y]…]) with holes (sink cut-outs and the like) (furniture 2, plumbing 1) |
