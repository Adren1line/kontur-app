# Блок samples — Демо-проекты, вне блоков

Слой: 5. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, spec, checks, io, catalog, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac, views, shell, agent.

Этот раздел не входит в систему блоков: демо-проекты (src/samples/house.js, sample.js, studio.js, villa.js) стоят над блоками и пишут во все ключи S через model.tx (этап 2). Ручного паспорта с инвариантами и задачами для него нет; эталоны демо-проектов (tools/golden.js) — основная проверка при переносе блоков.

Примечание из манифеста: Пишут во все ключи S через model.tx (этап 2).

Тесты в блоке по tests/blocks.json: 4; запуск `npm test -- samples`.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (4 из 6) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `emptyDocument` | `src/samples/sample.js` | shell (1) |
| `sample` | `src/samples/sample.js` | shell (2) |

## Зависимости

Слой: 5. Объявлено в `depends`: kernel, geometry, model, commands, view2d, view3d, routing, spec, checks, io, catalog, building, drafting, finishes, furniture, electrical, plumbing, heating, hvac, views, shell, agent. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 4 / 12 | ок |
| kernel | 0 | — | объявлено, не используется |
| model | 1 | 5 / 33 | ок |
| catalog | 2 | 4 / 4 | ок |
| checks | 2 | — | объявлено, не используется |
| commands | 2 | 4 / 4 | ок |
| io | 2 | — | объявлено, не используется |
| routing | 2 | 5 / 10 | ок |
| spec | 2 | — | объявлено, не используется |
| view2d | 2 | — | объявлено, не используется |
| view3d | 2 | — | объявлено, не используется |
| building | 3a | 5 / 53 | ок |
| drafting | 3a | — | объявлено, не используется |
| electrical | 3b | 5 / 31 | ок |
| finishes | 3b | 5 / 9 | ок |
| furniture | 3b | 4 / 16 | ок |
| heating | 3b | 4 / 8 | ок |
| hvac | 3b | 4 / 16 | ок |
| plumbing | 3b | 4 / 13 | ок |
| views | 3b | 4 / 18 | ок |
| agent | 4 | — | объявлено, не используется |
| shell | 4 | — | объявлено, не используется |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | — | 2 / 3 |
| layer | импорт из более высокого слоя | — | 2 / 3 |
| type | проверка чужого типа | 9 / 16 | — |
| cycle | обратные рёбра циклов | — | 2 / 3 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/samples/house.js` | 486 | Demo house 14 × 10 m on two levels with a double-height living room («второй свет»): Этаж 1 — прихожая, прачечная (колонна стиральная + сушильная, вторая машин… |
| `src/samples/modern.js` | 1545 | Demo project «Дом со вторым светом»: a two-storey house 15,6 × 10,8 m by the axes (≈ 250 m² of rooms) |
| `src/samples/sample.js` | 77 | The demo project (a two-storey house, samples/studio.js) and the default layer set |
| `src/samples/studio.js` | 872 | Demo project (samples/studio.js keeps its file name): a two-level apartment 12 × 7,2 m (≈ 86 м² на этаж) |
| `src/samples/villa.js` | 1139 | Test project «all the functions»: a one-storey house 12,6 × 11 m inside the walls (≈ 139 m²) |

Итого: 5 модулей, 4119 строк.
<!-- auto:end -->
