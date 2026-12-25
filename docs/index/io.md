# Указатель блока io — Обмен файлами

Паспорт блока: `src/blocks/io/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/io/asset-intake.js (56 строк)

Models and attached files that come with a project file (.kontur, .json): they are checked (assetSanitize) and become models of the project only — not the cata…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `assetSig` | 11 | — | A cheap signature of a model to tell the same model from a different one with the same id |
| `projectAssetsIn` | 21 | в | Takes the models of a project file (already unpacked; ASSETS — the models in the browser, a Map by id): returns { assets — to add, remap —… |
| `projectRemapAssets` | 44 | в | Points the elements of a parsed project (all levels) at the renamed models and files of projectAssetsIn |

### src/blocks/io/cad-doc.js (371 строк)

Neutral CAD document — the exchange model between Контур and DXF/DWG

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cssColor` | 47 | в | Parses a CSS colour (#rgb, #rrggbb, rgb(), rgba()) → {r,g,b,a} or null |
| `aciOf` | 68 | в | Nearest ACI (1…255) to an RGB colour; black and white both map to 7 (it flips with the background) |
| `aciHex` | 89 | в | '#rrggbb' of an ACI colour (7 → black, as on paper) |
| `lwOf` | 98 | в | Pen in mm → nearest standard lineweight in 1/100 mm |
| `cadName` | 115 | — | Symbol-table name allowed by AutoCAD (no <>/\":;?*\|=` and no leading/trailing spaces) |
| `cadNew` | 124 | в |  |
| `cadLayer` | 138 | в | Adds (or returns) a layer |
| `cadLtype` | 149 | в | Linetype from a dash pattern in mm ([dash, gap, dash, gap…]) → its name (shared by equal patterns) |
| `extAdd` | 165 | — |  |
| `cadEntPts` | 174 | в | Points of an entity (for extents and bounding boxes) |
| `finiteEnt` | 198 | — | True when every point is a finite number within ±1e12 (file units), a circle/arc has a positive finite radius and a text a finite height |
| `cadAdd` | 204 | в | Adds an entity to model space (or to a block: cadAdd(cad, e, blockName)) |
| `cadShift` | 217 | в | Moves every model-space entity by (dx, dy) |
| `cadMerge` | 253 | в | Copies all entities, layers, linetypes and blocks of `src` into `dst`, shifted by (dx, dy) |
| `cadAscii` | 263 | в | ASCII-only text for DXF/DWG: non-ASCII characters as \U+XXXX (read by every AutoCAD version) |
| `cadUnescape` | 274 | в | Decodes \U+XXXX and \M+NXXXX escapes, %%c/%%d/%%p and the MTEXT formatting codes to plain text |
| `cp1251` | 294 | в | Windows-1251 bytes (for 8-bit DWG strings); characters outside the code page come out as \U+XXXX |
| `un1251` | 351 | в | Decodes Windows-1251 bytes |
| `cadSym` | 367 | в | Ø/°/± in AutoCAD notation for TEXT |

### src/blocks/io/cad-export.js (971 строк)

Export to DWG (AutoCAD 2000) and DXF: the plan of a level or of all levels, the sheets, the furniture drawings, the drilling of the parts for CNC machines, the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `planBox` | 43 | — | Bounding box of the visible plan entities of the current level |
| `recordInto` | 71 | — | Runs `draw` with the shared 2D context replaced by a recorder into `cad` |
| `entLayer` | 107 | — |  |
| `projLayers` | 114 | — | Layers of the project into a CAD document (paper colours: the ink the plan is printed with) |
| `planCad` | 119 | — | The plan of the current level → CAD document (world mm) |
| `levelsCad` | 135 | — | All levels side by side (layers prefixed with the level name) |
| `sheetsCad` | 162 | — | Sheets of the project → CAD document in paper mm, side by side |
| `furnLayer` | 201 | — | Layer of an SVG element of a furniture sheet: holes by their kind, texts, the rest |
| `furnCad` | 212 | э | Furniture drawings (all sheets, or one) → CAD document in sheet mm (furniture 1) |
| `cadDim` | 235 | — | A linear dimension: extension lines, dimension line with 45° ticks, the value above it |
| `T11` | 275 | — |  |
| `furnCad11` | 280 | э | Furniture drawings in real size (1:1, mm) for work in CAD: module fronts, every part with its edging, holes and sizes, and the cutting maps… (furniture 1) |
| `DR_LAYER` | 608 | — |  |
| `cncCad` | 618 | — | Drilling of the parts for CNC: every part with holes as a contour L × W from (0,0), the holes of face A as circles (layer DRILL_A_D<Ø>_Z<de… |
| `model3dCad` | 681 | — | 3D model (all levels at their elevations) → 3D faces, layers of the project, colours of the materials |
| `trisToFaces` | 710 | — | Triangles (xyz × 3 each) → 3DFACE corner lists: two neighbouring coplanar triangles sharing an edge (a quad of the mesh builder) become one… |
| `cadBlob` | 754 | — | CAD document → Blob of the format ('dwg' \| 'dxf') |
| `safeName` | 758 | — |  |
| `saveCad` | 763 | э | (furniture 1) |
| `zipStore` | 768 | э | ZIP (stored, UTF-8 names) of [name, Uint8Array] pairs (furniture 1) |
| `cadBytes` | 859 | — |  |
| `saveCnc` | 861 | э | CNC files of a furniture item: one layout file, or a ZIP with one file per part (furniture 1) |
| `openCadExport` | 873 | э | Opens the «Экспорт в DWG / DXF» window: what to export, the format and the annotation scale; «Сохранить» builds and downloads the file (shell 1) |
| `cadxGo` | 896 | — | Reads the options of the export window, closes it and saves the chosen drawing as DWG or DXF |
| `openCadImport` | 926 | в |  |

### src/blocks/io/cad-graph.js (123 строк)

Object graph of a drawing database built from a neutral CAD document (io/cad-doc.js): every table, record, dictionary, layout and entity gets a handle and an o…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `cadGraph` | 9 | в | Builds the graph |
| `cadFontFile` | 120 | — | File name of a font family for the table of text styles |
| `hx` | 123 | в | Handle as upper-case hex (DXF) |

### src/blocks/io/cad-import.js (756 строк)

Import of DWG and DXF drawings onto the plan

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ocsMir` | 33 | — | OCS → WCS for 2D entities: only the mirrored plane (0,0,-1) is common; other planes are projected |
| `splinePts` | 35 | — | B-spline (or a curve through fit points) → points |
| `mtextEmit` | 95 | — | MTEXT → lines of TEXT through the sink |
| `xeEmit` | 118 | — | Expands xe records into a sink (inserts and block references recursively) |
| `xeToCad` | 217 | — | Neutral drawing ({layers, blocks, ents, units}) → CAD document in millimetres |
| `ldwgAsk` | 231 | — | Asks once per session before the DWG module is downloaded from the CDN (SEC-11): resolves true when the user agrees |
| `evalBlocked` | 257 | — | True when the page forbids code from strings (the published page's CSP has no 'unsafe-eval'): LibreDWG (embind) cannot run here |
| `libreDwg` | 265 | — |  |
| `ldwgViaFrame` | 280 | — | DWG bytes → LibreDWG database through the isolated reader page `dwg-reader.html` (next to the page; built by tools/build.js with its own CS… |
| `ldwgDb` | 327 | — | DWG 2004+ bytes → LibreDWG database: directly where the page may run code from strings (kontur.html, artifact), else in the isolated reader |
| `pt` | 342 | — |  |
| `ldbEnt` | 345 | — | One LibreDWG entity → xe record (null — not drawn) |
| `ldbToXe` | 486 | — | LibreDWG database → neutral drawing |
| `cadFromFile` | 509 | в | File bytes (DWG or DXF) → CAD document |
| `DWG_VERS` | 532 | в |  |
| `scaleCad` | 543 | в | CAD document scaled about the origin (units conversion) |
| `cadToPlan` | 566 | в | Puts a CAD document on the plan |
| `wallsFromLines` | 676 | — | Selected lines / polylines of an imported plan → walls |
| `wallsFromSelection` | 728 | э | Command «Стены по линиям»: the selected lines of an imported plan become walls of the matching thickness (shell 1) |

### src/blocks/io/cad-record.js (679 строк)

A stand-in for CanvasRenderingContext2D that records vector geometry into a CAD document

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `mMul` | 15 | — |  |
| `mApply` | 23 | — |  |
| `insideEO` | 27 | э | Inside a set of loops of [x, y] points by the even-odd rule |
| `recClipSeg` | 38 | — | Parts of segment a→b inside the clip region: list of [t0, t1] |
| `clipPolyline` | 70 | — | Polyline (points) clipped by every region of the stack → list of polylines |
| `clipPolygon` | 110 | — | Sutherland–Hodgman of a polygon by one clip polygon (exact for convex clips) |
| `bulgePts` | 146 | — | Arc from a bulge segment flattened (end point excluded) |
| `flatSub` | 167 | — | Subpath (points + bulges) → plain points |
| `lum` | 179 | — |  |
| `cdist` | 180 | — |  |
| `cadRecorder` | 183 | в | Creates the recording context |
| `invert` | 672 | — |  |

### src/blocks/io/dwg-bits.js (425 строк)

Bit-level primitives of the DWG format (R13–R2000): bit stream writer and reader, bit-coded numbers (BS, BL, BD, DD), modular chars/shorts, handle references,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dwgCrc` | 18 | в |  |
| `BitW` | 28 | в | Growable bit stream writer |
| `BitR` | 224 | в | Bit stream reader |
| `lwIndex` | 403 | в |  |
| `lwValue` | 410 | в |  |
| `DWG_SENT` | 417 | в | Sentinels of the R13–R2000 file layout |

### src/blocks/io/dwg-read.js (1037 строк)

Reader of DWG files AutoCAD R2000 (AC1015) — the format Контур writes

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HV_CODE` | 42 | — | Handle codes of the header handles (writer): control objects are hard owners (3), the rest hard pointers (5) |
| `hvRead` | 45 | — | Reads the header variables |
| `hvWrite` | 87 | в | Writes the header variables (the writer passes V — every name of the list) |
| `DWG_T` | 130 | в |  |
| `ENT_FIXED` | 181 | — |  |
| `tblFlags` | 184 | — |  |
| `decObject` | 659 | — | Decodes one object at a file offset |
| `dwgRead` | 764 | в | Reads a whole R2000 DWG |
| `dwgToCad` | 852 | в | Model space (and the blocks it inserts) of a decoded DWG as a CAD document |
| `cadSink` | 981 | в | Entity sink writing into a CAD document |
| `xformSink` | 995 | в | Sink that transforms through an insertion (scale, rotation, base point); layer 0 takes the insert's layer |

### src/blocks/io/dwg-write.js (883 строк)

DWG writer, AutoCAD 2000 (AC1015) — the oldest version every current CAD opens and saves

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dwgObj` | 21 | — | One object: data written by `data(w)`, then the handle stream |
| `dS` | 64 | — |  |
| `tblHead` | 66 | — | Common fields of a table record (name, flags) — its xref handle is the first reference |
| `writeDWG` | 74 | в | Neutral CAD document → DWG bytes (Uint8Array) |
| `dwgGuid` | 880 | — | A random GUID in braces |

### src/blocks/io/dxf-read.js (432 строк)

DXF reader (R12…2018, ASCII): layers, blocks and the model-space entities in a neutral list (the «xe» records io/cad-import.js expands into a CAD document — in…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `dxfDecode` | 11 | в | Bytes of a DXF file → text, decoded by its version and code page |
| `INSUNITS_MM` | 33 | в | Unit factor to mm from $INSUNITS |
| `readDXF` | 47 | в | Parses DXF text → { ver, units, layers: Map, blocks: Map(name → {base, ents}), ents: [xe] } |
| `dxfEnts` | 137 | — | Records of one section → xe entities (POLYLINE/VERTEX/SEQEND and INSERT/ATTRIB sequences joined) |
| `dxfHatch` | 328 | — | HATCH groups → { t:'HATCH', solid, loops } |
| `arcFromBulge` | 412 | в | Points of a bulge arc between a and b (end excluded), appended to out |

### src/blocks/io/dxf-write.js (491 строк)

DXF writer, AutoCAD 2000 (AC1015) with the full set of tables, dictionaries and layouts, so the file opens without repair in AutoCAD, nanoCAD, BricsCAD, Компас…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `writeDXF` | 12 | в | Neutral CAD document → DXF text |

### src/blocks/io/dxf.js (220 строк)

DXF import (profiles and drawings)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `parseDXF` | 10 | э | DXF import (shell 1) |

### src/blocks/io/files.js (128 строк)

Export/import of the project and catalogue as JSON

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `b64` | 16 | — | files: export / open |
| `unb64` | 22 | — |  |
| `packAsset` | 28 | э | (catalog 1) |
| `unpackAsset` | 31 | э | A model from a file (meshes as base64) → model in memory; checked by assetSanitize first: null when it is unusable (catalog 1) |
| `filesState` | 47 | э | Mutable state of this module that other modules read or change (furniture 1, shell 1) |
| `saveFile` | 54 | э | Saves `obj` as a JSON file: through the host's downloads (claude.ai) or, outside it, through a normal browser download (<a download>) (plumbing 1) |
| `exportProject` | 92 | э | (shell 2) |
| `exportCatalog` | 119 | э | (shell 1) |

### src/blocks/io/ifc-native.js (278 строк)

IFC elements → the project: storeys become levels, straight walls become Kontur walls (with a wall type of their thickness), doors / windows / unfilled opening…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `hull2` | 23 | — | Convex hull (monotone chain) of plan points [[x, y]…] |
| `minRect` | 41 | — | Smallest-area rectangle around the points: {c: [x, y], u: [ux, uy] (long side), L, W, fill (hull / rect area)} |
| `vertsOf` | 88 | — |  |
| `IS_WALL` | 100 | — |  |
| `IS_DOOR` | 101 | — |  |
| `IS_WIN` | 102 | — |  |
| `ifcToProject` | 109 | в | Places parsed IFC elements into the project |

### src/blocks/io/ifc-write.js (947 строк)

IFC4 export: the model with its spatial structure (project → site → building → storeys from the levels), elements by IFC class with their geometry as solids (w…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `ifcGuid` | 22 | — | 128-bit hash of a string (cyrb128) → the 22-character compressed IFC GlobalId; the same key gives the same id |
| `stepStr` | 49 | — | STEP string literal: quotes doubled, backslashes escaped, everything outside printable ASCII as \X2\…\X0\ |
| `R_` | 70 | — | STEP real: always with a decimal point |
| `ifcClassOf` | 79 | — | IFC class, predefined type and property set of a Kontur element |
| `mapSignature` | 158 | — | Signature of a product's geometry in its own frame (origin at the placement point on the lowest vertex, turned back by rot): the same model… |
| `mapLocal` | 189 | — | The parts of a product moved into its own frame by the signature's origin and turn |
| `ifcGen` | 211 | — | The IFC4 file of the project (all levels), built in small steps: a generator that yields the progress { done, total } about every 20 ms (so… |
| `writeIFC` | 764 | э | The IFC4 file of the project at once (all the steps of ifcGen in a row; the page waits) (shell 1) |
| `writeIFCAsync` | 775 | э | The IFC4 file of the project in steps of about 20 ms with the event loop between them (the page stays alive) (shell 1) |
| `crc32` | 798 | — | CRC-32 of bytes (the checksum of a zip entry) |
| `zipIFC` | 807 | — | One file in a zip archive (the «.ifcZIP» of IFC: the same STEP text, deflated): returns the bytes of the archive |
| `ifcSmallOn` | 883 | — | Whether the IFC export leaves the small details (clips, screws, plugs) out and rounds the vertices to the size of the product; remembered i… |
| `ifcSmallToggle` | 891 | э | Menu command: switches the «without small details» mode of the IFC export on or off and says which it is now (shell 1) |
| `saveIFC` | 902 | э | Menu command: the IFC file of the whole project (zipped = the «.ifczip» archive, several times smaller) (shell 1) |

### src/blocks/io/ifc.js (1076 строк)

IFC (STEP) parser for importing models

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `decodeStep` | 13 | — | IFC parser |
| `stepRecords` | 23 | — |  |
| `unzipIFC` | 66 | в | Text of the first file of a zip archive (.ifczip): the entry is found by the central directory, deflated entries are read with Decompressio… |
| `parseArgs` | 87 | — |  |
| `ifcCat` | 207 | — |  |
| `parseIFC` | 231 | э | (shell 1) |

### src/blocks/io/import.js (329 строк)

Import dialog and file reading (IFC, glTF/GLB, OBJ)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `pickFile` | 27 | э | (shell 3, commands 1) |
| `busy` | 41 | в | Shows the indicator of a heavy operation with the text t (an empty text ends it); onCancel adds the «Отмена» button, `frac` (0…1) — the sha… |
| `openImportWindow` | 55 | в | Opens (rebuilds) the import window #impdlg: the title, the form body, «Импортировать» (runs `go`) and «Отмена» in the footer; returns the w… |
| `openImport` | 70 | — |  |
| `readFile` | 119 | э | (shell 1) |
| `meshesFromObject` | 127 | — |  |
| `runImport` | 168 | — |  |
| `initImport` | 324 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/io/index.js (11 строк)

Публичный API блока io; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/io/inflate-limit.js (39 строк)

Decompression with a limit (SEC-15): a file that unpacks into more than the limit or more than it declares is refused while it is being read, before the memory…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `inflateLimited` | 13 | в | Unpacks u8 ('deflate-raw' by default) by streaming: throws when the output passes `max` or the declared length `want` (when given, the outp… |

### src/blocks/io/kontur-format.js (417 строк)

Native .kontur file: chunked binary container with optional deflate

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `KON_SIG` | 28 | в | native project file .kontur — own binary container (not zip/gzip: archivers do not open it) layout: 12-byte signature, u16 major, u16 minor… |
| `konCrc` | 39 | — |  |
| `konPipe` | 44 | — |  |
| `konCanZip` | 48 | — |  |
| `konDeflate` | 49 | — |  |
| `konInflate` | 57 | — | A compressed chunk → its bytes, at most the declared raw length and 200 MB (inflateLimited) |
| `konChunk` | 62 | — |  |
| `konAssetBytes` | 87 | — |  |
| `konAssetParse` | 102 | — |  |
| `konThumb` | 115 | — |  |
| `konBuild` | 128 | э | (shell 1) |
| `konSigHead` | 156 | — |  |
| `konRead` | 165 | э | (shell 1) |
| `askUnsaved` | 205 | э | Before a project is replaced (new, open, example): when there are changes not saved to a file asks «Сохранить / Не сохранять / Отмена» in t… (shell 1) |
| `saveKontur` | 237 | э | Saves the project to a «.kontur» file (asks what goes into it unless `opt` is given); marks the project as saved to a file when the file is… (shell 3) |
| `openKontur` | 294 | в |  |
| `projTitle` | 334 | — |  |
| `projectTextError` | 338 | — | Why a project text cannot be opened (a message) or null: not JSON, wrong form (ents is not an array, an element without id/type…) |
| `openProjectText` | 349 | — | Replaces the document by a project text as one undo step; if the text cannot be loaded the document stays as it was |
| `checkAssets` | 360 | — | Checks the assets of a file and unpacks them; throws a readable message for a broken one (nothing is stored before the check) |
| `openJson` | 377 | в |  |

### src/blocks/io/library.js (188 строк)

The library as a whole: one file with every element of the catalogue (with models, anchors and parameters) — saved, loaded (added to the catalogue or replacing…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `libAssets` | 22 | — | The catalogue's own elements (not built-in) |
| `exportLibrary` | 26 | э | Saves the whole library to one file; the message «в файл N» only after a real save (catalog 1, shell 1) |
| `loadLibrary` | 43 | — | Adds a library (parsed file) to the catalogue; replace — the elements of the current library that are not used in the project are removed f… |
| `pickLibrary` | 73 | э | «Загрузить библиотеку…»: a file chooser, then add or replace (shell 1) |
| `starterLibrary` | 109 | — | The starter library built into the program (null when there is none) |
| `loadStarter` | 121 | э | Adds the starter library once (on the first start, or again on request) (shell 1) |
| `initLibrary` | 143 | э | Wires the library menu of the catalogue window (shell 1) |
| `libMenu` | 153 | — | Opens (or closes) the menu of the library under the button `b` |

### src/blocks/io/save-contents.js (94 строк)

What goes into a project file beyond what is seen on the plan (SEC-13): before «Сохранить проект…» and «Экспорт проекта в JSON…» a window lists it — AR notes w…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `saveContents` | 14 | — | What of the current project goes into a file: counts for the list of the save window |
| `saveSnapshot` | 36 | в | The project JSON for a file; lean — without the service data: agent runs, AR note photos, geolocation, attached files |
| `saveAsk` | 61 | в | Asks before a project is written to a file: lists what goes in (saveContents) and offers «Без служебных данных» |

### src/blocks/io/svg-cad.js (546 строк)

SVG drawings (furniture sheets, drilling maps, cutting maps — all drawn in sheet millimetres) → CAD document

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `svgTf` | 11 | — | Parses an SVG transform attribute → [a,b,c,d,e,f] |
| `svgPath` | 62 | — | Path data → canvas calls on ctx (absolute and relative commands, arcs included) |
| `svgArc` | 171 | — | SVG endpoint arc → centre parameterisation → ctx.arc / ctx.ellipse |
| `xmlParse` | 201 | в | Minimal XML parser (well-formed SVG): nodes with nodeName, nodeType, getAttribute, childNodes, textContent |
| `svgAttr` | 243 | — | Presentation attribute or style property |
| `svgPaint` | 270 | в | Walks a parsed SVG and paints it with canvas calls on ctx (a recorder or a real canvas) |
| `svgViewBox` | 511 | в | viewBox of a parsed SVG: [x, y, w, h] |
| `svgToCad` | 523 | в | Paints one SVG document into a CAD document (sheet millimetres, y up) |
