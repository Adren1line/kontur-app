# Блок agent — ИИ-агент

Слой: 4. Зависит от: kernel, geometry, model, checks, spec, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac.

## Назначение

ИИ-агент проектирования. Агент-конструктор по текстовому заданию строит план операциями на слое предложения; агент-проверяющий только читает результат и сверяет его с заданием, нормами и проверками программы (agent/flow.js, до трёх кругов исправлений).

Единственная точка связи с моделью ИИ — agent/model.js; операции над проектом (проверка, применение одним шагом отмены, происхождение объектов) — agent/ops.js; вкладка «Агент» — agent/panel.js; краткое описание уровня для промпта — agent/summary.js.

Блок стоит на слое 4 и зависит от предметных блоков, которые он читает и изменяет.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.agRuns` | — | — |

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (15 из 30) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `agAcceptRun` | `src/agent/flow.js` | shell (1) |
| `agBuild` | `src/agent/flow.js` | shell (1) |
| `agCheckProject` | `src/agent/flow.js` | shell (1) |
| `agentAsk` | `src/agent/flow.js` | shell (1) |
| `agRejectRun` | `src/agent/flow.js` | shell (1) |
| `agRuns` | `src/agent/flow.js` | shell (1) |
| `AGS` | `src/agent/flow.js` | shell (1) |
| `agUnderstand` | `src/agent/flow.js` | shell (1) |
| `AG` | `src/agent/model.js` | shell (1) |
| `agApiKey` | `src/agent/model.js` | shell (1) |
| `agApiKeyLoad` | `src/agent/model.js` | shell (1) |
| `agApply` | `src/agent/ops.js` | shell (1) |
| `initAgent` | `src/agent/panel.js` | shell (1) |
| `renderAgent` | `src/agent/panel.js` | shell (1) |
| `agSummary` | `src/agent/summary.js` | shell (1) |

## Зависимости

Слой: 4. Объявлено в `depends`: kernel, geometry, model, uikit, checks, spec, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 2 / 8 | ок |
| kernel | 0 | — | объявлено, не используется |
| model | 1 | 4 / 17 | ок |
| catalog | 2 | 1 / 3 | мимо depends |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 1 / 1 | мимо depends |
| routing | 2 | 3 / 8 | мимо depends |
| spec | 2 | — | объявлено, не используется |
| uikit | 2 | 1 / 2 | ок |
| building | 3a | 2 / 10 | ок |
| drafting | 3a | — | объявлено, не используется |
| electrical | 3b | — | объявлено, не используется |
| finishes | 3b | — | объявлено, не используется |
| furniture | 3b | — | объявлено, не используется |
| heating | 3b | — | объявлено, не используется |
| hvac | 3b | 1 / 5 | ок |
| plumbing | 3b | 2 / 2 | ок |
| shell | 4 | 1 / 1 | мимо depends |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 6 / 13 | 3 / 15 |
| type | проверка чужого типа | 11 / 12 | — |
| cycle | обратные рёбра циклов | — | 3 / 15 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/agent/flow.js` | 350 | Two agents and the order of their work |
| `src/agent/model.js` | 246 | The one door to the model for the agents |
| `src/agent/ops.js` | 503 | Operations layer of the AI agent: validates and applies a JSON list of operations in ONE undo step, marks every created entity with e.ai (run, source, reason,… |
| `src/agent/panel.js` | 329 | Tab «Агент» of the right panel: task → understanding (correct it) → «Верно, строить» → progress → report with «Принять» / «Переделать» / «Отклонить» for the wh… |
| `src/agent/summary.js` | 113 | Compact JSON description of the current level for the AI agent prompt |

Итого: 5 модулей, 1541 строк.
<!-- auto:end -->

## Инварианты

- Агенты не ведут переписку: каждый вызов модели просит одно JSON-значение (agent/model.js, заголовок).
- Проверяющий только читает проект и не меняет его (agent/flow.js, заголовок).
- Прогон применяется одним шагом отмены. Каждый созданный объект помнит происхождение: e.ai (прогон, источник, основание, уверенность) (agent/ops.js, заголовок; ARCHITECTURE, v55).
- Предложение лежит на слое «Предложение агента» до принятия; при принятии объекты уходят на свои слои (ARCHITECTURE, v55).
- Существующие объекты агент меняет только при включённом «Можно менять существующие объекты» (ARCHITECTURE, v55).
- Ключ API хранится только в этом браузере. В claude.ai запросы идут через доступ страницы к Claude, без ключа (agent/model.js, заголовок; ARCHITECTURE, v55).
- Платность: один переключатель AG.paid. Без подписки работает только проверка проекта (agent/flow.js, заголовок; ARCHITECTURE, v55).

## Типовые задачи → куда смотреть

- связь с моделью ИИ, ключ, режим claude.ai → src/agent/model.js
- применение операций агента к проекту, происхождение объектов → src/agent/ops.js
- порядок работы конструктора и проверяющего, круги исправлений → src/agent/flow.js
- вкладка «Агент» в правой панели → src/agent/panel.js
- описание уровня для промпта → src/agent/summary.js

## Тесты

`npm test -- agent` — тестов в блоке по tests/blocks.json: 2.
