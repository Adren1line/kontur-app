# Указатель блока agent — ИИ-агент

Паспорт блока: `src/blocks/agent/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/agent/flow.js (350 строк)

Two agents and the order of their work

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `AG_OPS` | 57 | — | Operations + the kinds of fixtures and devices this program knows (the model must use these keys) |
| `agRuns` | 65 | э | Runs of the project: { id, task, at, status:'review'\|'accepted'\|'rejected'\|'checked', mode, und, notes, rounds } (shell 1) |
| `agRun` | 70 | в |  |
| `AGS` | 73 | э | Current state of the panel (one run at a time) (shell 1) |
| `agSet` | 74 | — |  |
| `agSig` | 79 | — |  |
| `agStop` | 83 | в |  |
| `agJ` | 88 | — |  |
| `agImages` | 92 | в |  |
| `agImgsOf` | 93 | — |  |
| `agImgText` | 94 | — |  |
| `agUnderstand` | 110 | э | Step 1 — the constructor tells what it understood (nothing is built) (shell 1) |
| `agList` | 158 | — |  |
| `agBuild` | 161 | э | Step 2 — build after «Верно, строить» (corrections: the user's answers / changes to the understanding) (shell 1) |
| `agIssues` | 200 | — | Issues of the program's checks for a set of ids (all when ids is null) |
| `agCheck` | 208 | — |  |
| `agCheckLoop` | 226 | — |  |
| `agCheckProject` | 248 | э | Checker only (works without the subscription): the whole project against a task or just the standards (shell 1) |
| `agAcceptRun` | 291 | э | «Принять» — the whole run or some of its objects (ids) (shell 1) |
| `agRejectRun` | 311 | э | «Отклонить» — the whole run or some of its objects (shell 1) |
| `agRedo` | 326 | в | «Переделать» — remove what the run proposed and build again with the comment |
| `agentAsk` | 339 | э | Questions from the bot (Telegram / WhatsApp via CRM) or the panel: read-only answer about the program and this project (shell 1) |

### src/agent/model.js (246 строк)

The one door to the model for the agents

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `AG` | 13 | э | (shell 1) |
| `agSampler` | 25 | — |  |
| `agKeyMode` | 42 | в | Where the key is kept: 'session' — only until the page closes; 'browser' — encrypted in this browser (default); 'pass' — only under the pro… |
| `agVaultMode` | 55 | в | The vault mode of this window: 'none' (no encryption), 'device', 'pass' |
| `agKeyStored` | 57 | в | True when the key given now is written to the browser's storage: an encryption key exists and the chosen mode allows it |
| `agApiKeyLoad` | 63 | э | Reads the stored key once the vault is open; a key stored in the clear by an earlier version is encrypted or removed (shell 1) |
| `agKeyForget` | 76 | в | Forgets the key in memory only (the project is locked); the stored, encrypted copy stays for agApiKeyLoad |
| `agApiKey` | 80 | э | The API key: v given — remembers it (empty — forgets) and stores it as agKeyStored allows; returns the key in memory (shell 1) |
| `agWhere` | 99 | в | Where the model is reachable from here: 'claude' \| 'key' \| 'mock' \| null |
| `agParseJSON` | 106 | — | Pulls one JSON value out of a reply (whole reply, a fenced block, or first { … last }) |
| `agAskJSON` | 126 | в | Ask the model for one JSON value |
| `agImgBlock` | 190 | — | A picture for the API: base64 block (large plans are scaled down to 1568 px on the long side) |
| `agImageMax` | 209 | в | How many pictures one request may carry here (0 — pictures cannot be sent) |
| `agRedact` | 224 | — | Text without the API key (the key never goes into messages, logs or errors) |
| `agErrText` | 230 | в | A model error → the text shown to the user (codes → plain Russian; the API key is cut out) |

### src/agent/ops.js (491 строк)

Operations layer of the AI agent: validates and applies a JSON list of operations in ONE undo step, marks every created entity with e.ai (run, source, reason,…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `agPt` | 31 | — |  |
| `agNum` | 37 | — |  |
| `agSys` | 47 | — |  |
| `agPickWallType` | 55 | — | Wall type for kind + thickness: the closest of the suitable types |
| `agHostPos` | 78 | — |  |
| `agOnWall` | 91 | — | Position of a wall-mounted element at point p on the nearest face of wall w |
| `agApply` | 112 | э | (shell 1) |
| `agRunEnts` | 468 | в |  |
| `agAccept` | 470 | в |  |
| `agReject` | 483 | в |  |

### src/agent/panel.js (329 строк)

Tab «Агент» of the right panel: task → understanding (correct it) → «Верно, строить» → progress → report with «Принять» / «Переделать» / «Отклонить» for the wh…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `agUrl` | 40 | — |  |
| `agAddImages` | 45 | — | Takes plan pictures (PNG/JPG) from a file picker, a drop or a paste |
| `agImgStrip` | 56 | — |  |
| `agEntName` | 65 | — |  |
| `agBox` | 69 | — |  |
| `renderAgent` | 72 | э | (shell 1) |
| `agKeySettings` | 112 | — | Settings of the model link: the API key is never put into the page — the field is empty, a stored key is shown as dots with «Заменить» / «У… |
| `agUl` | 135 | — |  |
| `agReport` | 137 | — |  |
| `agHistory` | 167 | — |  |
| `agDo` | 183 | — |  |
| `agClick` | 197 | — |  |
| `agKeyChanged` | 269 | — | After the key was given or removed: where the model is reachable now, then the panel again |
| `initAgent` | 280 | э | (shell 1) |
| `uiHooks.vaultLocked в initAgent` | 282 | — | «Заблокировать» (ui/vault-ui.js): the key leaves memory while the project is locked and is read again after the password |

### src/agent/summary.js (113 строк)

Compact JSON description of the current level for the AI agent prompt

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `agR` | 11 | — |  |
| `agPtS` | 12 | — |  |
| `agWallKind` | 15 | — | Wall material class from its wall type |
| `agSummary` | 27 | э | (shell 1) |
