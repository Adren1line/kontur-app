# Блок heating — Отопление

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, building.

## Назначение

Отопление: радиаторы и конвекторы разных видов (RADK), вывод при температурах системы и подбор по мощности (radFit, radQ, blocks/heating/heating).

Теплопотери помещения по наружным стенам по слоям, окнам, дверям, полу и потолку к улице, вентиляции (heatLoss), тепловой баланс с тёплым полом.

Тёплый пол — зона любой формы: змейка, спираль, маты или плёнка (XT.ufh, ufhPath). Настройки проекта хранятся в S.x.heat (heatCfg).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.heat` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `rad` | samples 4, io 1 |
| `ufh` | plumbing 5, model 1 |

## Публичный API

Точка входа блока — `src/blocks/heating/index.js` (9 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (13 из 22) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `HEAT_CITY` | `src/blocks/heating/heating.js` | hvac (1) |
| `heatCfg` | `src/blocks/heating/heating.js` | hvac (1) |
| `heatLoss` | `src/blocks/heating/heating.js` | hvac (1) |
| `heatPanel` | `src/blocks/heating/heating.js` | building (1) |
| `initHeating` | `src/blocks/heating/heating.js` | shell (1) |
| `radDefaults` | `src/blocks/heating/heating.js` | samples (3), shell (1) |
| `radFit` | `src/blocks/heating/heating.js` | samples (3) |
| `wallU` | `src/blocks/heating/heating.js` | hvac (1) |
| `winU` | `src/blocks/heating/heating.js` | hvac (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, catalog, spec. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 2 / 14 | ок |
| kernel | 0 | 1 / 2 | ок |
| model | 1 | 1 / 15 | ок |
| catalog | 2 | 2 / 8 | ок |
| commands | 2 | 1 / 2 | ок |
| routing | 2 | 1 / 4 | ок |
| spec | 2 | 1 / 3 | ок |
| uikit | 2 | 1 / 5 | ок |
| view2d | 2 | 1 / 4 | ок |
| view3d | 2 | 1 / 1 | ок |
| building | 3a | 1 / 13 | ок |
| drafting | 3a | 1 / 1 | мимо depends |
| finishes | 3b | 1 / 2 | мимо depends, между 3b |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 2 / 3 | 3 / 6 |
| layer | импорт из более высокого слоя | — | 1 / 1 |
| 3b | импорт между блоками слоя 3b | 1 / 2 | 2 / 5 |
| type | проверка чужого типа | 5 / 8 | 6 / 11 |
| cycle | обратные рёбра циклов | 1 / 2 | 3 / 6 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/heating/conv-model.js` | 112 | The in-floor convector from the models of the library (Aquilo FMK, `heating/conv`, tools/gen-aquilo-fmk.js): the model of the nearest size is stretched to the… |
| `src/blocks/heating/heating.js` | 1528 | Heating: radiators and convectors (steel panel, sectional aluminium / bimetal / cast iron, tubular, vertical design, in-floor convectors with or without fan, l… |
| `src/blocks/heating/rad-hookup.js` | 286 | Hook-up fittings of a radiator from the models of TECE (section «heating», type «radconn» of the model library): the schemes of the connection (side valves, bo… |
| `src/blocks/heating/ved-heating.js` | 78 | Sources of ведомостей «Отопление»: радиаторы и конвекторы (тип, размер, мощность, помещение) и тёплый пол (registry blocks/spec/ved-model) |

Итого: 4 модулей, 2004 строк.
<!-- auto:end -->

## Инварианты

- Вывод радиатора считается при температурах системы (blocks/heating/heating, заголовок).
- Тёплый пол рисуется как зона на своём слое и показывается в сетевом виде как труба или как кабель (blocks/heating/heating, заголовок).
- Тепловой баланс каждого помещения включает тёплый пол (blocks/heating/heating, заголовок).
- Настройки отопления проекта — в S.x.heat (ARCHITECTURE, раздел 3).
- Арматура подключения радиатора — модели TECE по схеме `cfg.hk` (rad-hookup); процедурные вентили рисуются только пока модели не загружены; точки Т1/Т2 радиатора отдаёт `portHooks.ext`.

## Типовые задачи → куда смотреть

- вид радиатора, подбор по мощности → src/blocks/heating/heating (XT.rad, radFit)
- теплопотери помещения → src/blocks/heating/heating (heatLoss)
- схема подключения радиатора, арматура TECE, точки Т1/Т2 → src/blocks/heating/rad-hookup (HOOKS, hkLayout), docs/MODELS.md (карточка «Арматура подключения радиатора»)
- тёплый пол, зоны, их отрисовка → src/blocks/heating/heating (XT.ufh, ufhPath)
- тепловой баланс для расчёта климата → src/blocks/hvac/air-room (читает радиаторы и тёплый пол)

## Тесты

`npm test -- heating` — тестов в блоке по tests/blocks.json: 1.
