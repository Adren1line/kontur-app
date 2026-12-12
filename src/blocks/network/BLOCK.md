# Блок network — Сеть и Wi-Fi

Слой: 3b. Зависит от: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, spec, checks.

## Назначение

Домашняя сеть и Wi-Fi: оборудование (тип `net`: модем / ONT, роутер, точка доступа, mesh-модуль, репитер, коммутатор, слаботочный щит; справочник моделей — net-data.js), сетевой кабель (тип `netline`, команда ЛАН), расчёт покрытия (тип `wcalc`, команда ПОКРЫТИЕ) — карта уровня сигнала на плане с учётом стен, проёмов и перекрытий (wifi-model.js, wifi-calc.js), проверки (checks-network.js) и раздел спецификации «Сеть и Wi-Fi».

Модель: уровень = EIRP (мощность + усиление антенны) − PL(d) − препятствия; PL(d) = 20·log10(f МГц) + N·log10(d м) − 28 (ITU-R P.1238, жильё, N = 28 для 2,4 и 30 для 5 / 6 ГГц). Затухание стены — по слоям её типа (класс материала: монолит, кирпич, газобетон, ГКЛ с каркасом…) и толщине, путь в стене растёт с углом падения (до ×2); дверь и окно заменяют стену в своём проёме. Коэффициенты диапазонов: 2,4 ГГц — 0,67, 5 ГГц — 1, 6 ГГц — 1,15 от затухания на 5 ГГц. Источник на другом этаже: перекрытие (4 + 0,08·толщина дБ) и 5 дБ на прочее; стены другого этажа не моделируются.

Видеонаблюдение (R13): камера (`cam`) и видеорегистратор (`nvr`) — виды `net`; модели данными (`CAM_MODELS`), зона обзора с тенью стен и уровнями DORI IEC 62676-4:2014 (25 / 63 / 125 / 250 px/м), архив, проверки `net-cameras` — `cam-calc.js`; питание PoE и порты — общие `net-links.js`.

Блок не импортирует electrical: розетки для проверки питания находятся через `DEVK` (routing) по семейству `socket` без обращения к типу `dev`.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `net` | — |
| `netline` | — |
| `wcalc` | — |

## Публичный API

Другие блоки ничего не импортируют (экспортов: 66, все внутренние).

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, catalog, spec, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 6 / 23 | ок |
| kernel | 0 | 3 / 9 | ок |
| model | 1 | 6 / 34 | ок |
| catalog | 2 | 1 / 3 | ок |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 3 / 6 | ок |
| routing | 2 | 3 / 3 | ок |
| spec | 2 | 2 / 3 | ок |
| uikit | 2 | 3 / 11 | ок |
| view2d | 2 | 3 / 8 | ок |
| view3d | 2 | 3 / 4 | ок |
| building | 3a | 2 / 5 | ок |

## Нарушения границ

Нарушений границ нет (`node tools/boundaries.js`).

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/network/cam-calc.js` | 226 | Video surveillance of the network block (kinds `cam` and `nvr` of the type `net`): the field of view of a camera on the plan and in 3D with the shadow of the w… |
| `src/blocks/network/checks-network.js` | 257 | Checks of the network block: the share of a room with a signal below «good» (with a place for an access point or a mesh node), the power of every device (a soc… |
| `src/blocks/network/net-3d.js` | 262 | 3D models of the network equipment at 1:1: a router with antennas, a ceiling or wall access point, a mesh tower, a plug-in repeater, a modem / ONT, a switch an… |
| `src/blocks/network/net-data.js` | 671 | Reference data of the network block: kinds of equipment (modem / ONT, router, access point, mesh node, repeater, switch, low-voltage panel), typical models wit… |
| `src/blocks/network/net-devices.js` | 627 | Network equipment (type 'net'): modem / ONT, Wi-Fi router, access point, mesh node, repeater, switch, low-voltage panel — one type, the kind in `kind`, the mod… |
| `src/blocks/network/net-lines.js` | 199 | Network cable (type 'netline', command ЛАН): a polyline of points between the devices — UTP cat.6 / cat.5e / cat.6a or an optical drop |
| `src/blocks/network/net-links.js` | 77 | Wired links of the network devices of a level: the link graph (cable ends within LINK_R of a device, devices standing next to each other are joined by a patch… |
| `src/blocks/network/spec-network.js` | 8 | Specification section «Сеть и Wi-Fi»: the position of the table; the rows (equipment by model, UTP cable in metres, RJ45 connectors and sockets) come from XT.n… |
| `src/blocks/network/ved-network.js` | 64 | Source of ведомостей «Слаботочка и сеть»: сетевое оборудование (type net), розетки данных и ТВ, сетевые кабели (type netline) |
| `src/blocks/network/wifi-calc.js` | 548 | Wi-Fi coverage calculation (type 'wcalc', a zone over a room or the whole floor, like the lighting calculation): a grid of ~250 mm, for every cell the best sig… |
| `src/blocks/network/wifi-model.js` | 437 | Radio propagation model of the network block |

Итого: 11 модулей, 3376 строк.
<!-- auto:end -->

## Инварианты

- Расчёт покрытия кэшируется по сигнатуре входных данных (стены, проёмы, типы стен, устройства, параметры зоны), а не по каждому кадру; на плане считается порциями (по 10 мс), `wcalcRun` — целиком для панели, проверок и тестов (blocks/network/wifi-calc, заголовок; docs/RULES.md C6, C8).
- Единицы — миллиметры, уровни — дБм, затухание — дБ; значения таблицы затухания заданы для 5 ГГц и приводятся к диапазону коэффициентом (net-data.js).
- Лучший сигнал — максимум по всем источникам диапазона. Ретранслятор (репитер, mesh по Wi-Fi) — источник только если принимает: `resolveRelays` (wifi-model) идёт от корней (роутер, точка, mesh по кабелю, ONT с Wi-Fi) наружу, первым берёт того, кого слышно лучше, цикл невозможен; приём ниже порога (−70 репитер, −72 mesh) — состояние `weak` / `none`, источника и зоны нет. Скорость за ним `cap` = min(скорость звена, `cap` родителя) × доля радиоканала (`netShare`: 0,5 / 0,65 / 0,95 / 1).
- Устройства других этажей — через `slabLoss` (плита каждого этажа между + хлам), без стен того этажа; ретранслятор на другом этаже слышит источники так же.
- Порты, PoE-бюджет и граф связей — `net-links.js`; каждое PoE-устройство питает ближайший по графу коммутатор с PoE.
- Диапазон устройства включён, если его поддерживает модель и он не выключен в свойствах (`b24`, `b5`, `b6`).
- Нарушения границ не растут: чужие типы читаются через `query`, чужие семейства — через `DEVK`.

## Типовые задачи → куда смотреть

- модели оборудования, диапазоны, пороги и цвета карты, таблица затуханий → src/blocks/network/net-data
- затухание стены, источники, уровень в точке → src/blocks/network/wifi-model
- зона расчёта, карта, легенда, кэш и порции → src/blocks/network/wifi-calc
- оборудование: символ, панель, размещение у стены / на потолке → src/blocks/network/net-devices
- 3D-модели оборудования → src/blocks/network/net-3d
- кабель между устройствами → src/blocks/network/net-lines
- замечания: мёртвая зона, питание, PoE-бюджет, порты, ввод провайдера, репитер / mesh (приём, место) → src/blocks/network/checks-network
- состояние ретранслятора, цепочка, скорость → src/blocks/network/wifi-model (`resolveRelays`, `wifiRelay`, `relaySpot`); кнопка «Переставить сюда» → XT.net.action (net-devices)
- порты, граф кабелей, PoE-нагрузка → src/blocks/network/net-links
- скорость на карте: режим `speed` → wifi-calc (`bestAt` даёт `sp` / `spb`), оценка по уровню — `rateAt` (net-data)
- камера, регистратор: зона, плотность, архив → src/blocks/network/cam-calc; модели → net-data (`CAM_MODELS`); проверки питания, данных, Wi-Fi, каналов, архива → checks-network (`net-cameras`)
- спецификация «Сеть и Wi-Fi» → XT.net.spec, XT.netline.spec; позиция таблицы — src/blocks/network/spec-network

## Тесты

`npm test -- network` — tests/regression/176-wifi-coverage.test.js, 380-relay-model.test.js (репитер, цепочка, mesh, место), 381-net-ports-poe.test.js (порты, PoE, спецификация, длина), 382-net-levels.test.js (этажи), 1212-cctv-cameras.test.js (камеры, регистратор), 1213-cctv-browser.test.js (снимки).
