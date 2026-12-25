# Блок io — Обмен файлами

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Обмен файлами: собственный .kontur (бинарный контейнер, io/kontur-format.js), каталог и библиотека в JSON (library.js, files.js).

Импорт и экспорт чертежей DXF и DWG (cad-import.js, cad-export.js, dxf-_.js, dwg-_.js) через нейтральный CAD-документ (cad-doc.js) и граф базы данных (cad-graph.js); записи с экрана в CAD-документ делает cad-record.js.

Импорт и экспорт IFC4 (ifc.js, ifc-native.js, ifc-write.js), импорт моделей (import.js), SVG-чертежи мебели и ЧПУ (svg-cad.js).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.created` | — | — |

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/io/index.js` (31 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (58 из 89) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `furnCad` | `src/blocks/io/cad-export.js` | furniture (1) |
| `furnCad11` | `src/blocks/io/cad-export.js` | furniture (1) |
| `openCadExport` | `src/blocks/io/cad-export.js` | shell (1) |
| `saveCad` | `src/blocks/io/cad-export.js` | furniture (1) |
| `saveCnc` | `src/blocks/io/cad-export.js` | furniture (1) |
| `zipStore` | `src/blocks/io/cad-export.js` | furniture (1) |
| `wallsFromSelection` | `src/blocks/io/cad-import.js` | shell (1) |
| `insideEO` | `src/blocks/io/cad-record.js` | — |
| `parseDXF` | `src/blocks/io/dxf.js` | shell (1) |
| `exportCatalog` | `src/blocks/io/files.js` | shell (1) |
| `exportProject` | `src/blocks/io/files.js` | shell (2) |
| `filesState` | `src/blocks/io/files.js` | furniture (1), shell (1) |
| `packAsset` | `src/blocks/io/files.js` | catalog (1) |
| `saveFile` | `src/blocks/io/files.js` | plumbing (1) |
| `unpackAsset` | `src/blocks/io/files.js` | catalog (1) |
| `parseIFC` | `src/blocks/io/ifc.js` | shell (1) |
| `ifcSmallToggle` | `src/blocks/io/ifc-write.js` | shell (1) |
| `saveIFC` | `src/blocks/io/ifc-write.js` | shell (1) |
| `writeIFC` | `src/blocks/io/ifc-write.js` | shell (1) |
| `writeIFCAsync` | `src/blocks/io/ifc-write.js` | shell (1) |
| `initImport` | `src/blocks/io/import.js` | shell (1) |
| `pickFile` | `src/blocks/io/import.js` | shell (3), commands (1) |
| `readFile` | `src/blocks/io/import.js` | shell (1) |
| `askUnsaved` | `src/blocks/io/kontur-format.js` | shell (1) |
| `konBuild` | `src/blocks/io/kontur-format.js` | shell (1) |
| `konRead` | `src/blocks/io/kontur-format.js` | shell (1) |
| `saveKontur` | `src/blocks/io/kontur-format.js` | shell (3) |
| `exportLibrary` | `src/blocks/io/library.js` | catalog (1), shell (1) |
| `initLibrary` | `src/blocks/io/library.js` | shell (1) |
| `loadStarter` | `src/blocks/io/library.js` | shell (1) |
| `pickLibrary` | `src/blocks/io/library.js` | shell (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 9 / 41 | ок |
| kernel | 0 | 6 / 12 | ок |
| model | 1 | 10 / 54 | ок |
| catalog | 2 | 6 / 17 | мимо depends |
| commands | 2 | 2 / 3 | мимо depends |
| uikit | 2 | 8 / 16 | ок |
| view2d | 2 | 3 / 9 | мимо depends |
| view3d | 2 | 1 / 2 | мимо depends |
| building | 3a | 4 / 20 | мимо depends, выше слоем |
| drafting | 3a | 2 / 2 | мимо depends, выше слоем |
| furniture | 3b | 2 / 11 | мимо depends, выше слоем |
| views | 3b | 2 / 9 | мимо depends, выше слоем |
| shell | 4 | 5 / 8 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 27 / 81 | 3 / 8 |
| layer | импорт из более высокого слоя | 15 / 50 | — |
| type | проверка чужого типа | 26 / 37 | — |
| cycle | обратные рёбра циклов | 23 / 70 | — |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/io/asset-intake.js` | 56 | Models and attached files that come with a project file (.kontur, .json): they are checked (assetSanitize) and become models of the project only — not the cata… |
| `src/blocks/io/cad-doc.js` | 371 | Neutral CAD document — the exchange model between Контур and DXF/DWG |
| `src/blocks/io/cad-export.js` | 971 | Export to DWG (AutoCAD 2000) and DXF: the plan of a level or of all levels, the sheets, the furniture drawings, the drilling of the parts for CNC machines, the… |
| `src/blocks/io/cad-graph.js` | 123 | Object graph of a drawing database built from a neutral CAD document (io/cad-doc.js): every table, record, dictionary, layout and entity gets a handle and an o… |
| `src/blocks/io/cad-import.js` | 756 | Import of DWG and DXF drawings onto the plan |
| `src/blocks/io/cad-record.js` | 679 | A stand-in for CanvasRenderingContext2D that records vector geometry into a CAD document |
| `src/blocks/io/dwg-bits.js` | 425 | Bit-level primitives of the DWG format (R13–R2000): bit stream writer and reader, bit-coded numbers (BS, BL, BD, DD), modular chars/shorts, handle references,… |
| `src/blocks/io/dwg-read.js` | 1037 | Reader of DWG files AutoCAD R2000 (AC1015) — the format Контур writes |
| `src/blocks/io/dwg-write.js` | 883 | DWG writer, AutoCAD 2000 (AC1015) — the oldest version every current CAD opens and saves |
| `src/blocks/io/dxf-read.js` | 432 | DXF reader (R12…2018, ASCII): layers, blocks and the model-space entities in a neutral list (the «xe» records io/cad-import.js expands into a CAD document — in… |
| `src/blocks/io/dxf-write.js` | 491 | DXF writer, AutoCAD 2000 (AC1015) with the full set of tables, dictionaries and layouts, so the file opens without repair in AutoCAD, nanoCAD, BricsCAD, Компас… |
| `src/blocks/io/dxf.js` | 220 | DXF import (profiles and drawings) |
| `src/blocks/io/files.js` | 128 | Export/import of the project and catalogue as JSON |
| `src/blocks/io/ifc-native.js` | 278 | IFC elements → the project: storeys become levels, straight walls become Kontur walls (with a wall type of their thickness), doors / windows / unfilled opening… |
| `src/blocks/io/ifc-write.js` | 947 | IFC4 export: the model with its spatial structure (project → site → building → storeys from the levels), elements by IFC class with their geometry as solids (w… |
| `src/blocks/io/ifc.js` | 1076 | IFC (STEP) parser for importing models |
| `src/blocks/io/import.js` | 329 | Import dialog and file reading (IFC, glTF/GLB, OBJ) |
| `src/blocks/io/index.js` | 11 | Публичный API блока io; генерируется tools/imports.js — не править вручную |
| `src/blocks/io/inflate-limit.js` | 39 | Decompression with a limit (SEC-15): a file that unpacks into more than the limit or more than it declares is refused while it is being read, before the memory… |
| `src/blocks/io/kontur-format.js` | 417 | Native .kontur file: chunked binary container with optional deflate |
| `src/blocks/io/library.js` | 188 | The library as a whole: one file with every element of the catalogue (with models, anchors and parameters) — saved, loaded (added to the catalogue or replacing… |
| `src/blocks/io/save-contents.js` | 94 | What goes into a project file beyond what is seen on the plan (SEC-13): before «Сохранить проект…» and «Экспорт проекта в JSON…» a window lists it — AR notes w… |
| `src/blocks/io/svg-cad.js` | 546 | SVG drawings (furniture sheets, drilling maps, cutting maps — all drawn in sheet millimetres) → CAD document |

Итого: 23 модулей, 10497 строк.
<!-- auto:end -->

## Инварианты

- Формат .kontur — контейнер блоков META, PROJ, ASST, THMB, END\_ с CRC и сжатием deflate (ARCHITECTURE, раздел 7).
- Нейтральный CAD-документ в миллиметрах; углы дуг в градусах против часовой стрелки, как в DXF (io/cad-doc.js).
- DXF пишется чистым ASCII: непечатаемые и не-латинские символы — в виде \U+XXXX (io/dxf-write.js).
- DWG пишется по образцу AutoCAD 2000 (AC1015), текст в кодировке 1251 (io/dwg-write.js).
- Чертёж плана и листов записывается с самих рисовальщиков, поэтому файл совпадает с тем, что на экране (io/cad-export.js, заголовок).
- DWG 2004–2018 читаются через LibreDWG; модуль грузится с CDN только при открытии такого файла (io/cad-import.js, заголовок).

## Типовые задачи → куда смотреть

- формат .kontur, контейнер, CRC → src/blocks/io/kontur-format.js
- экспорт DWG и DXF (план, листы, мебель, 3D) → src/blocks/io/cad-export.js, src/blocks/io/dwg-write.js, src/blocks/io/dxf-write.js
- импорт DWG и DXF на план → src/blocks/io/cad-import.js, src/blocks/io/dwg-read.js, src/blocks/io/dxf-read.js
- IFC: импорт → src/blocks/io/ifc.js, src/blocks/io/ifc-native.js; экспорт → src/blocks/io/ifc-write.js
- библиотека и каталог в файл → src/blocks/io/library.js, src/blocks/io/files.js
- импорт IFC, glTF, OBJ в диалоге → src/blocks/io/import.js

## Тесты

`npm test -- io` — тестов в блоке по tests/blocks.json: 3.
