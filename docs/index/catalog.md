# Указатель блока catalog — Каталог и конвертер

Паспорт блока: `src/blocks/catalog/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/catalog/assets.js (688 строк)

Asset store (IndexedDB) for imported 3D models and thumbnails, built-in procedural catalogue items

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ASSETS` | 10 | э | asset store (shell 8, io 5, samples 4, view2d 2, commands 1, model 1, routing 1, view3d 1) |
| `idb` | 11 | э | (io 3, shell 3, model 1) |
| `hex2rgb` | 74 | э | (building 2, geometry 2, view3d 2, electrical 1, finishes 1, io 1, plumbing 1, shell 1, view2d 1, views 1) |
| `assetGeomInfo` | 78 | э | (io 1, shell 1) |
| `normalizeAsset` | 120 | э | (io 1, shell 1) |
| `saveAsset` | 135 | э | (shell 2, io 1) |
| `builtins` | 141 | э | (shell 1) |

### src/blocks/catalog/backbox.js (42 строк)

The backboxes of sockets and switches as records of the model library: the section «electrical», the type `backbox` (solid walls) and `backboxh` (hollow walls,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `backboxRecs` | 13 | э | Records of all backboxes: the solid walls first, the usual one first (electrical 1) |
| `backboxRec` | 18 | э | The record of a backbox by its mark (`meta.mark`: 'ku1103', 'gkl' …) or null (electrical 1) |
| `backboxAuto` | 26 | э | The backbox the program takes itself: the usual one for the wall (electrical 1, network 1) |
| `backboxRow` | 36 | э | The row of the specification of backboxes, one for all places that count them (blocks of posts, a wall panel, a data outlet) (electrical 3, network 1) |

### src/blocks/catalog/cafe-lib.js (121 строк)

Built-in café furniture set («Кафе»): the registry of the parametric recipes (cafe-seating.js, cafe-tables.js) and the lazy catalogue records made from them

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CAFE_SUBS` | 20 | э | Subcategories in the order of the catalogue and their code letters (shell 1) |
| `cafeRecipes` | 35 | — | All recipes of the set, in the order of the subcategories |
| `cafeBuild` | 45 | — | Builds the mesh of a recipe: { meshes, bbox, hull, tris } centred on the plan, standing on z = 0. |
| `cafeLazy` | 58 | — | Installs the lazy meshes, bbox, hull and tris on the record `a` from the recipe `r` (non-enumerable, built together) |
| `cafeBind` | 76 | э | Re-installs the lazy geometry on a stored record of the set (after a start); a record of an older recipe version loses its thumbnail (shell 1) |
| `cafeAssets` | 87 | э | The catalogue records of the café set (lazy geometry); ids `b_cf_<recipe>`, category «Кафе» (shell 1) |

### src/blocks/catalog/cafe-parts.js (386 строк)

Geometry helpers of the café furniture recipes: lofts of rounded rectangles (seats, table tops, tapered legs), bodies of revolution (pedestals, poufs, pots), t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CF` | 14 | в | Palette of the café set (sRGB hex): wood, metal, upholstery, plastic, stone and plants |
| `cfArea2` | 50 | — | Squared length of the normal of the triangle abc (zero for a degenerate one) |
| `cfTri` | 63 | — | Adds the triangle abc unless it is degenerate (the rounded rectangles repeat points where the radius is zero) |
| `cfTriOut` | 67 | — | Adds the triangle abc turned so that its normal looks along `e` (the side walls of a sheet) |
| `cfRR` | 80 | — | Outline of the rounded rectangle x0..x1 × y0..y1 (corner radius r, k points per corner), counter-clockwise |
| `cfLoft` | 101 | в | Loft of rounded rectangles, bottom to top: a layer is {z, x0, y0, x1, y1, r} (the plan corner radius r), every layer has the same number of… |
| `cfFil` | 129 | в | Profile [[z, inset], …] of a slab from z0 to z1 whose bottom edge is rounded with rb and the top edge with rt (k steps per quarter circle):… |
| `cfSlab` | 150 | в | Slab over the rectangle x0..x1 × y0..y1 with the plan corner radius o.cr (half of the shorter side — a disc or a stadium), profile prof = c… |
| `cfDisc` | 164 | в | Round slab (a table top, a seat, a base) of the radius R with rounded edges rb (bottom) and rt (top) |
| `cfLathe` | 173 | в | Body of revolution about the vertical axis through (cx, cy): prof = [[r, z], …] from the bottom (a closed solid starts and ends on the axis… |
| `cfSheet` | 205 | в | Thick curved sheet: f(u, v) → [x, y, z] is its middle surface (u, v from 0 to 1), th the thickness (the top side looks along ∂u × ∂v, o.fli… |
| `cfTube` | 295 | в | Bent tube along the points (the corners are rounded with the bend radius o.bend, default 60), r — radius or [r0, r1] of a 2-point taper |
| `cfCurve` | 312 | в | Tube along the curve fn(t), t from 0 to 1, sampled in n steps (rings, loops, arcs) |
| `cfRing` | 319 | в | Horizontal ring (a tube bent into a circle) of the radius R at the height z, tube radius r |
| `cfLeg` | 325 | в | Leg of a rectangular section: from the floor level z0 (w0 × d0, centre x, y) up to z1 (w1 × d1, shifted by dx, dy), rounded edges r |
| `cfRod` | 348 | в | Round tapered leg between two points (radius r0 at A, r1 at B); an end on the floor is cut flat (see cfTube) |
| `cfArc` | 353 | — | Lathe profile of a fillet quarter: from (r0, z0) to (r1, z1), bulging as a convex arc (k steps), for pouf and pot shoulders |
| `cfSpline` | 365 | в | Catmull-Rom spline through the points, n samples per span: smooth bent-wood curves |

### src/blocks/catalog/cafe-seating.js (1135 строк)

Recipes of the café seating: chairs, bar stools, armchairs, poufs, sofas and banquettes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cfChairVienna` | 26 | — | Bentwood («венский») chair: round cane seat, splayed turned legs, one bent loop of the rear legs and the back |
| `cfChairSlat` | 64 | — | Chair with a back of horizontal slats: oak frame with tapered square legs, the rear legs lean back |
| `cfChairMetal` | 84 | — | Stackable metal chair: bent tubular frame, a pressed seat and a curved back panel |
| `cfChairShell` | 143 | — | Moulded shell chair on four splayed wooden legs: the seat and the back are one curved plastic sheet |
| `cfChairUpholstered` | 188 | — | Upholstered chair: padded seat, ribbed (channel) back panel and tapered round wooden legs |
| `cfChairArms` | 213 | — | Chair with armrests: oak frame, upholstered seat and back, flat armrests on tall front posts |
| `cfChairSemi` | 236 | — | Semi-armchair («полукресло»): a padded seat and a back that wraps round into the arms, on a tubular frame |
| `cfChairBistro` | 260 | — | Folding bistro chair: crossed metal legs, a slatted wooden seat and a three-slat back |
| `cfChairWicker` | 296 | — | Wicker outdoor chair: rattan tubes, a round woven seat and an oval woven back (the weave is a coarse ribbed surface) |
| `cfStoolRound` | 338 | — | Bar stool 750 with a round wooden seat on four splayed legs joined by a ring footrest |
| `cfStoolBack` | 351 | — | Bar stool 750 with a back: padded seat, tubular frame with a footrest and a curved padded back |
| `cfStoolPedestal` | 408 | — | Bar stool 750 on one leg: gas-lift column on a round base, a padded seat, a ring footrest on struts |
| `cfStoolSemi` | 473 | — | Semi-bar stool 650: wooden frame with a footrest, a padded seat and a low curved wooden back |
| `cfArmLounge` | 521 | — | Low lounge armchair (seat 380): oak sled legs, a wide cushion, a leaning back and thick arms |
| `cfArmBarrel` | 544 | — | Tub («бочка») armchair: a wrap-round channelled shell on a low base, a round seat cushion |
| `cfArmHighArms` | 570 | — | Armchair with tall rolled arms (arm tops at 650): a deep seat, a high back, short turned legs |
| `cfPoufRound` | 585 | — | Round pouf (seat 450): a padded drum with a rounded shoulder, a piping ring and a wooden plinth |
| `cfPoufSquare` | 620 | — | Square pouf (seat 450): a padded block with a rounded top, 3×3 buttons and four short legs |
| `cfPoufCyl` | 632 | — | Cylinder pouf (seat 450): a ribbed drum (vertical channels), a domed top with a button |
| `cfPoufBench` | 671 | — | Long pouf-bench 1200×400 (seat 450): a padded top with a seam, on four wooden legs |
| `cfBeanBag` | 682 | — | Bean bag («мешок»): a soft blob leaning to one side with a dent in the top |
| `cfSofa2` | 709 | — | Two-seat sofa (seat 450): upholstered body with rolled arms, two seat and two back cushions, tapered wooden legs |
| `cfBanquette` | 733 | — | Straight wall banquette module (seat 450): a wooden plinth, a padded seat and a back in four stacked bolsters |
| `cfBanquetteCorner` | 753 | — | Corner wall banquette module (seat 450): a run along the back wall and a leg along the left wall, seats and bolster backs |
| `cfBooth` | 784 | — | Booth sofa with a tall back (seat 450, back 1400): wooden end panels, channel-quilted back and a padded seat |
| `cafeSeating` | 806 | в | Recipes of the café seating, in the order of the catalogue |

### src/blocks/catalog/cafe-tables.js (1004 строк)

Recipes of the café tables (round, square, rectangular, communal), bar and high tables, coffee and side tables and the other café items (bar counter, pastry di…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cfTableRound` | 15 | — | Round table on one support |
| `cfTableSquare` | 55 | — | Square table: o.type — 'pedestal' (one column on a square plate), 'cross' (cast-iron cross) or 'legs' (four tapered legs and an apron) |
| `cfTableTwoSupports` | 100 | — | Rectangular table 1200×700 (top 750) on two T-shaped steel supports |
| `cfTableFourLegs` | 113 | — | Rectangular table 1200×700 (top 750) on four tapered wooden legs with an apron |
| `cfTableCommunal` | 127 | — | Long communal table 2400×800 (top 750): a thick plank top on two trestle ends with a long stretcher |
| `cfTableBarRound` | 141 | — | Bar table Ø700, top 1100: a steel column on a round base with a footrest ring |
| `cfTableBarRect` | 180 | — | Bar table 1200×600, top 1100: four round steel legs, footrest rails on both long sides |
| `cfTableWindow` | 210 | — | Window shelf-table 1800×400 (top 1050): a plank on wall brackets with two tubular front legs and a footrest |
| `cfCoffeeRound` | 243 | — | Low round coffee table Ø700 (top 400) on three splayed legs |
| `cfCoffeeRect` | 254 | — | Rectangular coffee table 1000×550 (top 400): a wooden top, a lower shelf, a black square-tube frame |
| `cfSideC` | 267 | — | C-shaped side table (top 600): a bent steel tube slides under a sofa, the round top hangs over it |
| `cfCoffeeNest` | 314 | — | Set of two coffee tables of different heights (400 and 320 tops): a bigger and a smaller round table, partly nested |
| `cfBarCounter` | 341 | — | Bar counter module 1200×650 (top 1100): fluted front, a deep top with overhang, a brass footrest, shelves on the staff side |
| `cfPastryDisplay` | 369 | — | Pastry display 1200×650 (top of the base 900, case up to 1250): a base cabinet, a glass case on a frame with two shelves and pastries |
| `cfBaristaStation` | 419 | — | Barista station 1800×700 (counter 1100): a front panel counter with an espresso machine, a grinder and cups on top |
| `cfCoatRack` | 496 | — | Floor coat rack 1700: a pole on a weighted round base, two tiers of curved hooks |
| `cfPlanter` | 551 | — | Planter with a plant: a tapered concrete pot and a fiddle-leaf style plant (the leaves are curved sheets on thin stems) |
| `cfMenuBoard` | 625 | — | Menu board (A-frame «штендер») 600×500×1000: two hinged boards, a chalkboard panel with lines of a menu |
| `cfParasol` | 643 | — | Parasol 2000×2000: a weighted square base, a pole and an eight-sector canopy in two colours with ribs and a valance |
| `cafeTables` | 689 | в | Recipes of the café tables and the other items |

### src/blocks/catalog/converter-host.js (150 строк)

«Контур Конвертор» inside Kontur

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `converterForget` | 22 | э | Remembers an element deleted from the catalogue (sent to the converter on its next start) (shell 1) |
| `kcvOrigin` | 31 | — | The address the converter frame is posted to: this page's own origin (a srcdoc frame shares it); '*' only where the origin is opaque (file:… |
| `kcvPost` | 33 | — |  |
| `converterHTML` | 44 | — | The converter page (decoded once) |
| `sharedAssets` | 54 | — | Models of the catalogue shared with the converter (not built-in, with a mesh) |
| `onMessage` | 57 | — |  |
| `catalogShown` | 107 | — | True while the catalogue window is open (it is built on its first opening, so it may not exist yet) |
| `openConverter` | 112 | э | Opens the converter (and the element `openId` in it) (shell 2) |

### src/blocks/catalog/index.js (47 строк)

Публичный API блока catalog; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/catalog/model-db.js (67020 строк)

Database of the manufacturer models (records without geometry: section › type › brand › model › article); generated by tools/models.js from models/src (model.j…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `LIBMODELS` | 9 | в |  |
| `LIBPACKS` | 66151 | в | The packs of the geometry files (dist/models/<name>.pak, gzip of the raw KMB1 files one after another): raw length n and sha256 prefix h; a… |

### src/blocks/catalog/model-find.js (74 строк)

«Row of the specification → record of the model library»: by the article (the field `art` of the row, or a token of its name such as «TECE 760020 …», «Poloplas…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `libNameNorm` | 11 | — | A name for matching: lower case, «ё» = «е», no quotes, one space between words |
| `libArtNorm` | 20 | — | An article for matching: lower case, no spaces; '' for an empty or «уточнить» / «—» article |
| `libFindIndex` | 28 | — | The indexes of the database: { art: article → record, name: name → record }; a record with `def` wins among equal keys, then the first one |
| `libArtTokens` | 46 | — | The words of a row name that can be an article: at least 4 characters with a digit («763616», «173H9130.10», «POLO-KAL»), no trailing punct… |
| `libModelFind` | 59 | э | The record of the model library for a row of the specification: by the article, by an article inside the name, by the exact name; null when… (shell 2) |

### src/blocks/catalog/model-lib.js (253 строк)

Library of manufacturer models (OBJ from SketchUp, baked by tools/models.js into dist/models/<id>.kmb and, for hosts that limit the number of files or serve on…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `libModelInfo` | 44 | э | The database record of a model (no geometry) or null (plumbing 8, shell 3, hvac 2, assembly 1, electrical 1, furniture 1, heating 1) |
| `libModelsOf` | 48 | э | Records of a section and type (e.g. 'plumbing', 'inst'), optionally of one brand (plumbing 15, electrical 3, furniture 2, building 1, heating 1, hvac 1, network 1) |
| `libModelDef` | 52 | э | The default record of a section and type (the one with def, e.g. the kitchen sink 'ksink' or the kitchen mixer 'kmix'), or null (furniture 2, hvac 2, plumbing 1) |
| `libModelDefault` | 56 | — | The default model of a brand within the section and type (the record with def), or null |
| `kmbDecode` | 60 | — | Decodes an uncompressed KMB1 buffer: { id, bbox, ports, tris, profile?, parts: { id: [{ v: Float32Array, i: Uint16Array, col, op, tag }] } } |
| `libInflate` | 81 | — | Unpacks a downloaded file (gzip or plain KMB1) into an ArrayBuffer; gzip needs DecompressionStream |
| `libFetchTxt` | 89 | — | Fallback for hosts that serve only text types: the same file as base64 (<id>.kmb.txt); resolves with an ArrayBuffer |
| `packLoad` | 103 | — | Promise of the bytes of a pack (Uint8Array, inflated, the length checked); one download per pack, a failed one is not kept |
| `fileLoad` | 126 | — | Downloads the file of a model: <file> next to the page |
| `packSlice` | 141 | — | The bytes of the model out of its pack |
| `libModelLoad` | 143 | — | Starts the load of a model (once); resolves with the decoded model or null |
| `libModelWhen` | 189 | э | Promise of the decoded model: starts the load once (a model that is loading or loaded is not asked again); null for an unknown model or a f… (shell 2) |
| `libModel` | 193 | э | The decoded model if it is ready, otherwise null (the load is started on the first call) (plumbing 19, electrical 4, furniture 3, hvac 3, heating 2, shell 2, assembly 1, building 1, network 1) |
| `libModelReady` | 200 | э | True when the geometry of the model is loaded (cheap: no load is started) (plumbing 13, electrical 5, furniture 3, heating 2, hvac 2, assembly 1, building 1, shell 1) |
| `libModelPut` | 212 | э | Puts the parts ids of a model into the mesh builder; map(x, y, z) → [x, y, z] places a point, flip reverses the winding (mirror), col (#rrg… (plumbing 19, electrical 4, furniture 3, heating 2, hvac 2, assembly 1, building 1, network 1, shell 1) |
| `libModelInject` | 241 | — | Test hook: puts a decoded model into the cache without a download |

### src/blocks/catalog/skins.js (234 строк)

User models in place of the built-in graphics of factory items ("свои модели изделий")

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `SKIN_SLOTS` | 17 | э | id → { id, grp, n, env: [w, d, h], align: { x, y, z }, anchors: [{ k, n, p: [x, y, z] }], hint, axis } (shell 2) |
| `skinsState` | 19 | э | lazy — declares the slots that depend on the project (user mixer models) when one is first asked for (plumbing 1, shell 1, view3d 1) |
| `skinSlotOf` | 20 | — |  |
| `skinSlot` | 25 | э | Declares a slot (shell 1) |
| `skinsLoad` | 35 | э | (shell 1) |
| `skinsSave` | 47 | — |  |
| `skinGet` | 55 | э | The assignment of a slot with its model present, or null (electrical 2, plumbing 2, shell 2) |
| `skinSet` | 60 | э | Assigns (entry: { asset, rot, flip, scale, dx, dy, dz, tint, by }) or clears (null) a slot (shell 2) |
| `skinsName` | 67 | э | (electrical 1, shell 1) |
| `skinsUsed` | 76 | — | Slots that have a model assigned: [[id, entry]] |
| `skinXf` | 79 | — | The transform of a model into the frame of its slot: p → [x, y, z] |
| `skinLum` | 133 | — |  |
| `skinHex` | 134 | — |  |
| `skinMeshes` | 142 | — | Meshes of the model of a slot in the slot frame: [{ pos, color, op }], or null when nothing is assigned |
| `skinPut` | 185 | э | Draws the model of a slot into a mesh builder: map(x, y, z) takes slot coordinates to the coordinates of the builder (building 3, plumbing 3, electrical 1) |
| `skinAnchors` | 201 | э | Anchors of the model of a slot, in the slot frame: [{ k, n, d, p: [x, y, z] }]; kind — only these kinds (plumbing 1, shell 1) |
| `skinFit` | 213 | э | The size of the seated model against the envelope of the slot: { size: [w, d, h], fit } — fit is the scale that would fill the envelope (plumbing 1, shell 1) |

### src/blocks/catalog/vault.js (329 строк)

Encryption of what the program keeps and saves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vaultState` | 20 | э | mode: 'none' — no encryption here; 'device' — the device key; 'pass' — a password; locked — a password is needed (shell 2, agent 1, model 1) |
| `vaultSubtle` | 29 | — |  |
| `vaultRand` | 30 | — |  |
| `vaultPipe` | 32 | — |  |
| `vaultZip` | 38 | — |  |
| `vaultUnzip` | 40 | — |  |
| `vaultPwKey` | 42 | — |  |
| `vaultDerive` | 48 | — | The AES key of a password key `pw` and a salt; it — PBKDF2 iterations (default: the current count) |
| `vaultEnc` | 57 | — |  |
| `vaultDec` | 62 | — |  |
| `vaultSeal` | 68 | э | Text → an encrypted box { v, z, iv, ct } with the current key (compressed first) (model 1) |
| `vaultOpen` | 81 | э | A box back to text; throws when the key does not fit or the data was changed (shell 1) |
| `vaultB64` | 87 | — |  |
| `vaultUnB64` | 92 | — |  |
| `vaultSealText` | 94 | э | The same as a string, for localStorage: «KV1:…» (agent 1) |
| `vaultOpenText` | 103 | э | (agent 1) |
| `vaultInit` | 113 | э | Start: finds the key of this browser or makes one (shell 1) |
| `vaultUnlock` | 148 | э | Opens a password-protected storage (shell 2) |
| `vaultVerify` | 172 | э | Does the password open this storage (asked before changing or removing it) (shell 1) |
| `vaultSetPassword` | 186 | э | Sets (a non-empty string) or removes (empty) the project password (shell 2) |
| `vaultRekey` | 205 | э | Re-encrypts a password storage of an earlier version with the current iteration count: a new salt and key from the password key in memory (shell 1) |
| `vaultLock` | 215 | э | «Заблокировать»: forgets the key in memory until the password is entered again (a password storage only) (shell 1) |
| `vaultWipe` | 221 | э | Forgets the stored project and the password: a fresh device key (the way out of a forgotten password) (shell 1) |
| `vaultAssetOut` | 240 | — | An asset record as it goes to IndexedDB: a file attached to an object is stored encrypted; under a project password the user's own catalogu… |
| `vaultAssetIn` | 251 | э | And back, after reading the store; a record that does not open is dropped with its name kept for the message (shell 1) |
| `vaultRestoreFiles` | 267 | э | Writes the attached files and the user's models again with the current key (after the password was set, changed or removed) (shell 2) |
| `vaultFileOn` | 273 | э | (io 2) |
| `vaultIsWrapped` | 275 | э | True for a file encrypted with a project password (format 1 or 2) (io 1, shell 1) |
| `vaultWrapFile` | 282 | э | The bytes of a file encrypted with the project password, format 2: signature, u32 iterations, salt, iv, AES-GCM (io 1, shell 1) |
| `vaultUnwrapFile` | 300 | э | Opens an encrypted file: tries the project password of this browser, then asks (ask() → a password or null) (io 1, shell 1) |
