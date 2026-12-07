# Указатель блока spec — Спецификация

Паспорт блока: `src/blocks/spec/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/spec/index.js (47 строк)

Публичный API блока spec; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/spec/spec-prices.js (486 строк)

Prices of the specification outside the program code: price files (.xlsx / .csv) loaded into the browser, matching of the specification rows with them (by the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `priceState` | 25 | в | Loaded price lists in the order of priority (the first one is asked first): [{id, file, loaded, items, skipped, supplier}] |
| `headKey` | 37 | — | Header of a column for comparison: lower case, no spaces, dots and brackets |
| `priceNorm` | 45 | — | Name of a position for matching: lower case, «ё» = «е», one space between words |
| `priceArt` | 53 | — | Article for matching: no spaces, lower case («ABC 123» = «abc123»); '' for an empty or «уточнить» article |
| `priceNum` | 65 | — | A price from a cell: a number, «1 234,50», «1,234.50», «109500 ₸» |
| `priceCur` | 81 | — | Currency sign of a code or a word: KZT / тенге / тг → ₸, RUB / руб → ₽, USD → $, EUR → €; another text stays as it is; '' → ₸ |
| `isoDate` | 95 | — | A date cell as text: an Excel serial number becomes YYYY-MM-DD |
| `priceTableParse` | 107 | — | Rows of a table (the first row or one of the first ten holds the headers) → the positions of a price list |
| `decodeText` | 151 | — | Decodes text bytes: UTF-8, and when that fails (an old Excel «CSV») windows-1251 |
| `priceFileRows` | 163 | — | Reads a price file (.xlsx by the «PK» signature, otherwise text .csv) into the rows of a table |
| `priceListMake` | 174 | — | Makes a price list from the rows of a table: { id, file, loaded (ISO time), items, skipped, supplier } |
| `priceAddFile` | 195 | в | Loads a price file into the list of prices (a file of the same name replaces the earlier one in its place), saves the lists in the browser |
| `priceRemove` | 205 | в | Removes a list |
| `priceMove` | 211 | в | Moves a list in the order of priority: d = -1 earlier (asked first), +1 later |
| `idbDb` | 226 | — | Opens the IndexedDB of the prices |
| `idbDo` | 234 | — | Runs f(store) in a transaction of the IndexedDB of the prices; resolves with its request result |
| `priceBackendAuto` | 251 | — | The default backend: { get() → lists \| null, set(lists) } over IndexedDB or localStorage; null when the browser has neither |
| `priceStoreUse` | 279 | — | Replaces the backend of the storage (tests): { get(), set(lists) } or null for none |
| `priceSave` | 283 | — | Saves the lists in the browser; on a failure keeps them in memory and puts the reason in priceState.error |
| `priceLoad` | 294 | в | Reads the saved lists (once; a broken record is ignored) |
| `priceIndexDrop` | 313 | — | Forgets the indexes of the lists (after the lists or their order changed) |
| `idxOf` | 317 | — | Indexes of a list: article → position, name → position (the first of equal ones wins) |
| `rowArt` | 332 | — | Article of a specification row: the field `art`, or «арт |
| `rowNames` | 338 | — | Names of a row for matching: the whole name and without the area added by the specification («… · 12.5 м²») |
| `priceKey` | 344 | — | Key of a position in the project snapshot: the article or «n:» + the normalised name |
| `listHit` | 349 | — | The position of the first list (in the order of priority) that has the row: by article, otherwise by name |
| `priceLookup` | 364 | — | Price of a specification row: { price, cur, src } or null |
| `priceApply` | 377 | в | Puts the prices into the rows: price, sum (rounded to kopecks), cur, src; null instead of a price when there is none |
| `specTotals` | 396 | э | Totals of the rows with prices |
| `priceReport` | 420 | в | What did not match: { file: [{list, items}] — positions of every loaded list that no row of the specification asks for; unpriced: [row] — r… |
| `priceSnapshotSave` | 441 | в | Writes the snapshot of the prices of the rows that took them from a list into the project (S.x.prices = { at, items: { key: {price, cur, sr… |
| `priceTemplate` | 458 | в | The template of a price file for the rows of the specification: .xlsx with the columns Артикул, Название, Ед., Количество (for reference),… |

### src/blocks/spec/spec-table.js (594 строк)

The table of the «Спецификация» view and what hangs on it: columns miniature · name · article · quantity · unit · price · sum, foldable sections with totals, t…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `rnd2` | 25 | — | Rounds to hundredths |
| `fmtPrice` | 36 | — | Money with the currency: «389 000 ₸», «12,50 $» (no kopecks for a whole sum) |
| `fmtQ` | 44 | — | Quantity as the table prints it |
| `plPos` | 46 | — | «1 позиция», «2 позиции», «5 позиций» |
| `sumsText` | 52 | — | Sums by currency as text: «1 000 ₸ · 5 $» |
| `thumbLevels` | 69 | — | Runs a function inside the pass over all levels (set by spec.js): the elements of the other levels are found by id only there |
| `specThumbProvider` | 71 | э | Registers the source of the miniatures of the rows (ui/spec-thumbs.js) (shell 1) |
| `specThumbLevels` | 75 | в | Sets the runner of a function over all levels of the project (specAllLevels), used while a miniature of an object of another level is drawn |
| `THUMB_TABLE` | 79 | в | Edge of a miniature in the table, pixels, and of a miniature for the printed album |
| `THUMB_PRINT` | 80 | э | (views 1) |
| `thumbOk` | 83 | — | True for a PNG / JPEG / WebP data URL (anything else from a file is not shown) |
| `hasThumb` | 85 | в | Does the row have anything to draw a miniature from |
| `specThumbPlans` | 90 | в | Puts the plans of the miniatures into the rows (the field `tplan`, not enumerable: it never reaches a file) |
| `specThumbKey` | 104 | — | The cache key of a miniature of the size: the plan (model or view + parameters + colour) and the edge |
| `specThumb` | 109 | э | The miniature of a row (cached by the plan key and the size, in memory only): a data URL, null (nothing to draw), undefined (the model is s… (shell 1) |
| `specThumbsForget` | 127 | э | Forgets the drawn miniatures (the tests; a changed library) (shell 1) |
| `specThumbPrepare` | 131 | — | Loads the geometry the rows need for their miniatures (library models); resolves when it is done |
| `specThumbsBatch` | 144 | э | Draws the miniatures of many rows for the printed album or the file: the geometry first (with the progress), then the pictures in slices th… (shell 1, views 1) |
| `fillThumbs` | 192 | — | Draws the miniatures of the visible rows one after another (a few per frame): nothing is rendered for rows outside the screen |
| `sectionHtml` | 250 | — | HTML of one section (title, table, totals) |
| `specTableHtml` | 282 | в | HTML of the whole view: the bar, the sections of the priced rows, the grand total |
| `specTableAfter` | 308 | в | After the view is put into the page: the miniatures are drawn lazily |
| `today` | 315 | — | Today as YYYY-MM-DD (the date in the names of the files) |
| `downloadBytes` | 317 | — | Hands the bytes to the browser as a file to save |
| `specXlsx` | 341 | — | The specification as a sheet of .xlsx: header, sections with their positions (numbers are numbers) and totals by currency, the grand total… |
| `specCsv` | 378 | — | The specification as the text of .csv: one line per position with the section, the totals by currency at the end |
| `vedSave` | 399 | э | Saves a ведомость as a file: kind 'xlsx' or 'csv' (the name of the file is the name of the ведомость) (views 1) |
| `specSave` | 411 | э | Saves the specification of the whole project as a file: kind 'xlsx' (Excel) or 'csv' (shell 1) |
| `fmtDate` | 431 | — | The date part of an ISO time |
| `pricesHtml` | 434 | — | HTML of the window of the price files: the bar, the lists in the order of priority, the unmatched positions |
| `refreshWin` | 473 | — | Redraws the window of the prices when it is open |
| `openPrices` | 477 | э | Opens the window of the price lists: load, order, delete, unmatched positions, the snapshot in the project (shell 1) |
| `priceAction` | 498 | — | Action of a button of the window of the prices: load, template, save in the project, move, delete |
| `downloadTemplate` | 516 | — | Saves the template of a price file for the positions of the specification |
| `onPriceFile` | 522 | — | Reads the chosen price file(s) |
| `initSpecTable` | 541 | в | Wires the bar and the sections of the view (a click on a section title folds it, the search) and the price file input |

### src/blocks/spec/spec-xlsx.js (401 строк)

Tables as files without outside packages: ZIP (stored on writing, stored or deflated on reading), the minimal .xlsx (one sheet, numbers as numbers, column widt…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `xcrc32` | 15 | — | CRC-32 of bytes (the checksum of a zip entry) |
| `zipWrite` | 33 | — | ZIP archive (stored, UTF-8 names) of [name, Uint8Array \| string] pairs → Uint8Array |
| `inflateRaw` | 81 | — | Unpacks deflate-raw bytes by streaming; throws when the output passes `want` (declared length) or the common limit |
| `zipRead` | 112 | — | Files of a ZIP archive → Map name → Uint8Array (found by the central directory; stored and deflated entries) |
| `csvParse` | 157 | в | Text of CSV → array of rows (arrays of strings) |
| `csvWrite` | 205 | в | Array of rows → text of CSV (`;` delimiter as Excel with a Russian locale expects it, quotes where needed, BOM first so that Excel reads UT… |
| `xe` | 218 | — | Text for XML: characters XML 1.0 forbids are dropped, & < > " are escaped |
| `xu` | 227 | — | Text from XML: the five named and the numeric character references are decoded |
| `xlsxCol` | 239 | — | Column letters of a 0-based index: 0 → A, 26 → AA |
| `xlsxWrite` | 256 | в | One-sheet .xlsx → Uint8Array |
| `refCol` | 323 | — | Column index (0-based) of a cell reference like «C12» |
| `xlsxRead` | 340 | в | First sheet of an .xlsx → array of rows (strings; numbers are kept as numbers) |

### src/blocks/spec/spec.js (211 строк)

Specification (bill of quantities) of the whole project, across levels; the Specification tab

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection` | 52 | э | Registers a section of the specification (see the header) (shell 2, building 1, electrical 1, finishes 1, hvac 1, network 1, plumbing 1) |
| `q2` | 59 | — |  |
| `gather` | 66 | — | Runs the sections over the visible elements and assembles the tables: { T: base tables [title, rows] with the base rows joined in and the f… |
| `xSpec` | 133 | — | The tables filled through put() (rows of the element types, panel, collector, colours …): [title, rows], in the display order |
| `levelRows` | 141 | — | Flat rows of the tables of the current level set, in the display order: { sec (title), tbl (table number), name, art, u, unit, q, ids, pric… |
| `specRowsPriced` | 173 | э | Rows of the specification of the whole project (all levels) with prices: `[{ sec (section), name, art, unit, u, q, price (number or null),… (views 3, shell 1) |
| `pricedLevelRows` | 177 | в | Rows of the current level set with prices (and the miniatures unless opt.thumbs === false) |
| `renderSpec` | 186 | э | Specification tab: all levels of the project (shell 2, view3d 1) |
| `initSpec` | 195 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |

### src/blocks/spec/ved-model.js (686 строк)

«Ведомость» — the named, configured, LIVE table of the project (S.x.ved)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `VED_CATS` | 22 | э | Categories of the sources, in the order of the tree (views 1) |
| `VED_FILTERS` | 37 | э | Row attributes the filter can use: key → title (views 1) |
| `vedHost` | 53 | э | Sets the passes over the levels (called by spec.js) (building 1) |
| `vedSource` | 62 | э | Registers a source of ведомости (see the header) (building 1, electrical 1, finishes 1, heating 1, hvac 1, network 1, plumbing 1) |
| `vedSources` | 68 | э | All sources in the order of the categories, then of the registration (shell 1, views 1) |
| `vedSourceById` | 73 | э | A source by id or undefined (views 1) |
| `vedPassVer` | 82 | в | Version of the pass in progress (shared priced rows), -1 outside a pass |
| `vedVer` | 84 | — | Document version without own bumps: the cache key |
| `vedInPoly` | 86 | — | Point in a polygon (even–odd) |
| `vedPolyA` | 96 | — | Area of a polygon, m² |
| `makeCtx` | 102 | — | Context of `rows(ctx)`: the entities of all levels, the level and the room of an element |
| `vedRows` | 127 | — | Rows of a source for the current document (computed once per version of the document) |
| `vedOptions` | 147 | э | Distinct values of a row attribute of a source (for the lists of the filter), sorted (views 1) |
| `vedList` | 155 | э | The list of ведомостей of the project (a project without them gives an empty list and is not changed) (shell 1, views 1) |
| `vedById` | 157 | э | A ведомость by id (views 3, shell 1) |
| `vedStore` | 159 | — | The stored list of ведомости (S.x.ved), created on demand |
| `vedDefaults` | 164 | — | Default settings of a source |
| `vedDraft` | 178 | э | A ведомость of a source that is not stored (the template: the defaults of the source), id «tpl:<source>»; null for an unknown source (views 1) |
| `vedAdd` | 183 | э | New ведомость from a source (the settings are the defaults of the source) (shell 1, views 1) |
| `vedPatch` | 193 | э | Sets fields of a ведомость (a shallow merge of the given keys; objects `filter`, `group`, `sort`, `style`, `split` are merged one level dee… (shell 1, views 1) |
| `vedDup` | 206 | э | A copy of a ведомость with the name «… (копия)» (views 1) |
| `vedDel` | 218 | э | Deletes a ведомость (views 1) |
| `vedReset` | 227 | э | Returns the settings of a ведомость to the defaults of its source (the name stays) (views 1) |
| `vedCols` | 239 | — | Resolved columns of a ведомость: the enabled columns of the source in the order of the settings with the overrides (title, width, align, de… |
| `vedSymEnt` | 260 | э | The descriptor of the symbol of an element for the legend column (kind `sym`): a copy of the element without the place and the links, drawn… (electrical 1, heating 1, network 1, plumbing 1) |
| `vedSymLine` | 274 | э | The descriptor of the symbol of a line (a sample of the colour and of the dashes of a cable, a pipe or a duct) (electrical 1, hvac 1, plumbing 1) |
| `vedLegend` | 286 | э | Registers what a block adds to the legend of the project («Условные обозначения»): fn(ctx) returns the rows { name, sym, lv } — a symbol an… (electrical 1, heating 1, hvac 1, plumbing 1) |
| `vedLegendRows` | 290 | в | Rows of the legend of the sections (all when `secs` is empty) |
| `vedSymSwatch` | 298 | э | The descriptor of a colour sample (a finish) (finishes 1) |
| `vedSymMark` | 300 | э | The descriptor of a mark (a letter or a short text) (building 1) |
| `vedNum` | 302 | — | A number from a cell text (NaN when none) |
| `vedFmt` | 305 | — | A value of a cell as text: numbers with the decimal comma and the given decimals; text as is |
| `vedCmp` | 319 | — | Compare two cell values: numbers by value, text by locale |
| `vedCompute` | 329 | э | The lines of a ведомость: { src, cols (with the positions column first when `num`), lines: [{t:'r'\|'g'\|'s'\|'T', cells:[text], raw, ids, tex… (shell 1, views 1) |
| `vedCw` | 435 | — | Estimated width of a character, mm, at the text height fs (digits are wider) |
| `vedWrap` | 437 | — | Splits a text into lines of at most cap characters, by words (a longer word is cut) |
| `vedStyleOf` | 463 | — | The style of a ведомость on a sheet with the defaults: text height (not less than VED_MIN_FS), line height (1.7 of the text when not set) |
| `vedNatural` | 473 | — | Natural widths of the columns, mm, at the text height fs: by the content (the longest word of a column and of its header at least; a long t… |
| `vedNatWidth` | 502 | э | Natural width of the table of a ведомость, mm (the sum of the columns): the width of an item of a part (shell 1, views 1) |
| `vedTotalH` | 508 | э | Height of the item that holds all the lines of the ведомость in the width w (the title, the header and the rows), mm (views 1) |
| `vedMinH` | 514 | э | The least height of an item that is worth a part: the title, the header and 10 rows (or all of them when fewer), mm (views 1) |
| `vedPartLayout` | 530 | э | Layout of the part k of a ведомость in an item of w × h mm (relative coordinates, y down): { title, titleH, headH, rh, fs, cols [{x, w, al,… (views 2, shell 1) |
| `vedMatrix` | 633 | — | The table as a matrix of text (header, lines): what the CSV carries |
| `vedCsv` | 651 | э | The text of a CSV file (`;` delimiter, BOM) of a ведомость (shell 1) |
| `vedXlsx` | 653 | э | The bytes of an .xlsx file of a ведомость: the numbers are numbers, the totals are bold (shell 1) |

### src/blocks/spec/ved-sources.js (133 строк)

Sources of ведомостей made of the rows of the specification (the tables of all blocks): a source is a filter of the sections by title

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `vsSpecRows` | 24 | — | Priced spec rows of the sections matching a regexp (memoized per pass) |
| `vsDef` | 56 | — | Registers a source built on specification sections |
