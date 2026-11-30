# Указатель блока samples — Демо-проекты, вне блоков

Паспорт блока: `src/blocks/samples/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/samples/house.js (486 строк)

Demo house 14 × 10 m on two levels with a double-height living room («второй свет»): Этаж 1 — прихожая, прачечная (колонна стиральная + сушильная, вторая машин…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sampleHouse` | 38 | в |  |

### src/samples/sample.js (71 строк)

The demo project (a two-storey house, samples/studio.js) and the default layer set

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `defaultLayers` | 20 | — |  |
| `emptyDocument` | 36 | э | Puts the empty document: the default layers, wall types, engineering data and settings, no elements, no levels, sheets or stages (shell 1) |
| `sample` | 52 | э | Builds a demo project: the house with the second light (default) or the two-level flat ('flat') (shell 2) |

### src/samples/studio.js (850 строк)

Demo project (samples/studio.js keeps its file name): a two-level apartment 12 × 7,2 m (≈ 86 м² на этаж)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sampleDuplex` | 51 | в | построение одного уровня — стены, проёмы, полы, потолки, приборы — повторяет приёмы прежней студии: инструменты и проверки работают на этих… |

### src/samples/villa.js (1132 строк)

Test project «all the functions»: a one-storey house 12,6 × 11 m inside the walls (≈ 139 m²)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sampleVilla` | 60 | в |  |
