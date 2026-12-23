# Указатель блока checks — Проверки

Паспорт блока: `src/blocks/checks/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/checks/index.js (2 строк)

Публичный API блока checks; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/checks/validation.js (200 строк)

Model checks ("fool-proofing"): the framework that collects the issues for the Checks tab and the plan marks

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `checkRule` | 36 | э | Registers a rule of the checks (see the header) (building 3, plumbing 2, assembly 1, electrical 1, finishes 1, furniture 1, hvac 1, network 1) |
| `safely` | 42 | — |  |
| `sweep` | 50 | — | One walk over the elements for the sweep rules of one key: per element the rules of its type, in the order of the rules |
| `validate` | 66 | э | (agent 1, shell 1) |
| `issuesNow` | 104 | э | The last computed list of issues, possibly one edit old; never computes (shell 2, view3d 1) |
| `issuesFresh` | 108 | э | True when the list matches the current document (shell 1, view3d 1) |
| `uiHooks.issuesNow` | 112 | — | The AR marks of the faults (blocks/view3d/flow-fx) read the last result through the hooks: the layers do not import each other |
| `uiHooks.issuesFresh` | 113 | — | → issuesFresh |
| `uiHooks.validateSoon` | 114 | — |  |
| `validateSoon` | 116 | э | Asks for the checks once the user pauses (shell 1, view3d 1) |
| `validateIdle` | 125 | — | The heaviest parts are computed in tasks of their own before the checks (each keeps its answer for the document version): the page answers… |
| `issuesFor` | 142 | — |  |
| `issuesPanel` | 146 | э | (shell 2) |
| `issueActs` | 156 | э | The buttons of an issue for the list of the checks and the properties: a click runs the action of the issue (the listener below) (shell 1) |
| `issueActRun` | 169 | — | Runs the action k of the issue n of the last list |
| `xAfterAdd` | 191 | — |  |
| `afterChange(order 30)` | 199 | — |  |
| `afterAdd` | 200 | — | → xAfterAdd |
