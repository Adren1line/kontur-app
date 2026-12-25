# Указатель блока uikit — Помощники интерфейса

Паспорт блока: `src/blocks/uikit/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/uikit/dom.js (26 строк)

Generic DOM and text helpers for property forms: HTML escaping, colour check

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `esc` | 7 | э | Text → HTML text or attribute value (both quote kinds escaped) (shell 25, views 15, building 13, electrical 12, plumbing 12, furniture 11, finishes 9, hvac 8, drafting 5, io 3, mep 2, network 2, agent 1, assembly 1, checks 1, heating 1, routing 1, spec 1, view3d 1) |
| `escNum` | 13 | э | A number for markup: the value as a finite number (a string or anything else from a file → the fallback, default 0) (views 8, shell 7, building 3, furniture 3, mep 2, plumbing 2, agent 1, drafting 1, electrical 1, hvac 1, spec 1) |
| `hexOk` | 18 | э | (plumbing 3, building 2, finishes 2, shell 2, views 1) |
| `scrollMode` | 23 | э | How to scroll to a place after a press: smoothly, or at once when the user asked for no motion (shell 2, finishes 1) |

### src/blocks/uikit/forms.js (225 строк)

Building blocks of property panels: rows and groups, forms bound to paths in an element, option lists

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `xRows` | 17 | э | def: [label, path, kind, opts] kind: n (number) s (select; an option may carry a group as its third item) sf (select with a search field) b… (electrical 6, hvac 5, building 2, furniture 2, finishes 1, heating 1, routing 1, shell 1) |
| `xGroups` | 66 | э | (building 13, furniture 5, hvac 5, electrical 4, finishes 4, network 3, drafting 2, plumbing 2, assembly 1, heating 1, views 1) |
| `getPath` | 69 | э | (plumbing 1, shell 1) |
| `bindSearch` | 74 | — | Wires the search fields (kind «sf») of a form: the list under the field shows only the options that contain the text; Enter picks the only… |
| `zHold` | 104 | э | A typed height held inside the limit of the type (`XT.<type>.zLim(e, key, value)` → `{lo, hi, why}`): the part over / under the limit is cu… (building 1, shell 1) |
| `xBindForm` | 120 | э | (shell 2) |
| `writeFormField` | 153 | э | Writes one field of a path form into an element the way its panel does: the value into the path, connected things follow the ports of the e… (shell 1) |
| `setPathX` | 169 | э | (building 1, plumbing 1) |
| `metaOf` | 179 | э | (commands 1, shell 1) |
| `fieldLimit` | 187 | — | The largest \|value\| a number field accepts: data-max of the field, a coordinate (…x, …y) — 1e7 mm, any other field — 1e6 |
| `initFormGuard` | 194 | э | Wires the page: a number field refuses NaN, Infinity and values beyond its limit (the old value comes back, a message is shown); the handle… (shell 1) |
| `grpOpts` | 213 | э | (electrical 3) |
| `sysOpts` | 214 | э | (electrical 1, hvac 1) |
| `openGroups` | 215 | э | (building 3, shell 2) |
| `cS` | 216 | э | (building 1) |
| `cN` | 218 | э | (building 1) |
| `cB` | 220 | э | (building 1) |
| `cC` | 221 | э | (building 1) |
| `cGrp` | 223 | э | (electrical 3, building 2, routing 1, shell 1) |
| `cR` | 225 | э | (building 8, electrical 7, furniture 5, hvac 5, plumbing 4, network 3, finishes 2, shell 2, heating 1, routing 1, views 1) |

### src/blocks/uikit/index.js (26 строк)

Публичный API блока uikit; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/uikit/messages.js (19 строк)

Messages to the user: the command-line log (last three lines)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `log` | 11 | э | (building 25, shell 25, views 10, drafting 9, electrical 8, finishes 7, io 7, plumbing 7, furniture 5, hvac 5, mep 5, network 3, view3d 3, commands 2, spec 2, catalog 1, checks 1, heating 1, view2d 1) |

### src/blocks/uikit/popfit.js (67 строк)

One way to put a floating list (drop-down, menu, panel) on the screen so that it never leaves the window: it opens under the anchor or above it (where there is…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `fitPop` | 17 | э | Fits an already positioned (position: fixed) element into the window and returns its final box (shell 2, plumbing 1) |
| `placeNear` | 65 | э | Opens `el` under (or above) the element `anchor`; see fitPop (shell 2) |

### src/blocks/uikit/progress.js (177 строк)

The one indicator of heavy operations (import, the 3D rebuild, sets of drawings and albums, export) and the end of the start-up screen: the mark of the program…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `progressState` | 16 | э | The state of the indicator: the open operations (the last one is shown), the timer of the delay, shown or not; `log` — the history of what… (shell 1) |
| `progressStart` | 24 | э | Starts an operation of the indicator: `title` — its name; `o.cancel` — a function that stops it (adds the «Отмена» button, `o.cancelText` —… (views 2, io 1, shell 1, view3d 1) |
| `progressStep` | 48 | — | Moves the bar of an operation: `f` — the share done (0…1), null — unknown (a running stripe); `label` — the line under the name |
| `progressDone` | 56 | — | Ends an operation; the indicator goes away when no operation is left (at once, without a fade) |
| `progressShow` | 71 | — | Shows the window after the delay, when an operation is still open |
| `progressMark` | 79 | — | The mark of the program in the window: a copy of the mark of the start-up screen (one drawing of the mark in the page) |
| `progressPaint` | 85 | — | Draws the window from the last open operation: the name, the line, the bar, the «Отмена» button |
| `progressYield` | 130 | э | Lets the page breathe between the steps of a long operation: when the indicator is on screen — after the next frame (the bar really moves;… (views 2) |
| `withProgress` | 149 | э | Runs an async operation under the indicator: `fn(job)` gets the operation (`job.step(share, label)`); the indicator goes away at the end, a… (views 2, shell 1) |
| `loaderDone` | 167 | э | Ends the start-up screen `#kload` (index.html): the program is ready — after the first frame of the plan, or before a screen of the start t… (shell 1) |

### src/blocks/uikit/window.js (198 строк)

The common frame of inner windows (docs/UI-LAYOUT.md, «Внутренние окна»): `openWindow` builds the backdrop, the frame, the header (title, subtitle, up to three…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `winSizeFor` | 24 | — | Size class for an old pixel width (miniDlg callers): s, m, l or xl |
| `winBtn` | 30 | — | One button of a header, footer or menu as HTML: classes btn / btn pri / btn danger, optional id, data attributes and title |
| `winFill` | 38 | — | Puts a string (HTML) or a node into a container |
| `paperCss` | 51 | э | CSS text of the rules of the page whose selector matches `re` (for a print document that has no access to the page styles: the paper drawin… (building 1, finishes 1) |
| `openWindow` | 70 | э | Opens (or rebuilds in place when the id exists) an inner window and returns its handle (shell 14, views 7, io 5, finishes 4, furniture 4, building 3, drafting 2, catalog 1, hvac 1, plumbing 1, spec 1) |
