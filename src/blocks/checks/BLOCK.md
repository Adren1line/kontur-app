# Блок checks — Проверки

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Проверки модели («защита от ошибок»). validate() собирает замечания всех типов элементов для вкладки «Проверки» и маркеров на плане.

Замечание добавляется через add\_(элемент, уровень, текст, точка), уровень — 'bad', 'warn' или 'info' (ARCHITECTURE, раздел 6).

Блок — каркас проверок: `src/blocks/checks/validation.js` планирует расчёт (`validateSoon`, тяжёлые стадии в простое, бюджет кадра), собирает замечания, показывает список и метки на плане. Правил типов элементов в нём нет: их вносят блоки через `checkRule(id, { order, stage, run(ctx) })` из своих файлов `checks-*.js` (по образцу `specSection` блока spec).

Правило — либо проход `run(ctx)` (сам обходит модель), либо правило обхода `each(e, ctx)` с `types` и `visible`: правила с одним ключом `sweep` делят один проход по `S.ents`, поэтому замечания чередуются по элементам, как в прежнем едином цикле. Порядок правил — по `order` (одна шкала на все блоки, числа уникальны). `stage()` — тяжёлая подготовка, её `validateIdle` запускает отдельной задачей до проверок. `ctx`: `add(e, lvl, msg, p)`, `push(issue)`, `listPt(e)`, `memo(key, fn)`.

Замечание — объект `{ id, lvl, msg, p }`, уровень 'bad', 'warn' или 'info' (ARCHITECTURE, раздел 6). Сортировки и удаления дублей нет: список — это вывод правил в порядке `order`. Ошибка в правиле пишется в консоль и не останавливает остальные.

Блок зависит только от ядра, геометрии и модели.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/checks/index.js` (7 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (0 из 7) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `checkRule` | `src/blocks/checks/validation.js` | building (3), plumbing (2), assembly (1), electrical (1), finishes (1), furniture (1), hvac (1), network (1) |
| `issueActs` | `src/blocks/checks/validation.js` | shell (1) |
| `issuesFresh` | `src/blocks/checks/validation.js` | shell (1), view3d (1) |
| `issuesNow` | `src/blocks/checks/validation.js` | shell (2), view3d (1) |
| `issuesPanel` | `src/blocks/checks/validation.js` | shell (2) |
| `validate` | `src/blocks/checks/validation.js` | agent (1), shell (1) |
| `validateSoon` | `src/blocks/checks/validation.js` | shell (1), view3d (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 1 / 1 | ок |
| kernel | 0 | — | объявлено, не используется |
| model | 1 | 1 / 7 | ок |
| uikit | 2 | 1 / 2 | ок |
| view2d | 2 | 1 / 1 | мимо depends |
| view3d | 2 | 1 / 1 | мимо depends |
| shell | 4 | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 3 / 3 | 1 / 3 |
| layer | импорт из более высокого слоя | 1 / 1 | — |
| cycle | обратные рёбра циклов | 1 / 1 | 1 / 3 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/checks/index.js` | 2 | Публичный API блока checks; генерируется tools/imports.js — не править вручную |
| `src/blocks/checks/validation.js` | 200 | Model checks ("fool-proofing"): the framework that collects the issues for the Checks tab and the plan marks |

Итого: 2 модулей, 202 строк.
<!-- auto:end -->

## Инварианты

- Уровни замечаний только 'bad', 'warn' или 'info' (ARCHITECTURE, раздел 6).
- Правила проверок вносят блоки через `checkRule`; `validation.js` правил типов не содержит и не импортирует предметные блоки (ARCHITECTURE, раздел 6).
- Порядок и содержание списка замечаний не меняются при переносе правил: сверка `tools/golden.js` и пробы замечаний (порядок, точки, HTML панели).
- Пересечения колонн и проёмов, оставшиеся от старых проектов, выводятся замечаниями проверки; при правке их не допускает structGuard (src/blocks/building/structure/struct-clash.js, заголовок).
- Эталон проверок демо-проектов (tools/golden.js) не должен меняться при переносе блоков (docs/REFACTOR-PLAN.md, чек-лист приёмки).

## Типовые задачи → куда смотреть

- планирование, сбор, список замечаний, `checkRule` → src/blocks/checks/validation.js
- кнопка, которая устраняет замечание → пятый аргумент `add(e, lvl, msg, p, acts)`: `[{ l, t, run }]` (`issueActs`, `issueActRun` в validation.js); `run` — один шаг отмены
- правила здания (стены, ниши, проёмы, лестницы, стекло, нагрузки, люки, проходы в плитах) → src/blocks/building/checks-building.js
- правила отделки (раскладка плитки, штроба панелей, зеркала) → src/blocks/finishes/checks-finishes
- правила мебели (телевизор, кухня) → src/blocks/furniture/checks-furniture
- правила электрики (подрозетники, штробы, трассы, блоки питания, свет) → src/blocks/electrical/checks-electrical
- правила сантехники (трубы, приборы, коллектор, стяжки, пересечения) → src/blocks/plumbing/checks-plumbing
- правила ОВК (воздуховоды, кондиционеры, установки, воздухообмен) → src/blocks/hvac/checks-hvac

## Тесты

`npm test -- checks` — тестов в блоке по tests/blocks.json: 7.
