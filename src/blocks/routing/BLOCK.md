# Блок routing — Трассировка и порты

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Общие справочники инженерии и точки подключения. asset-ports.js: порты изделий из конвертора (вода, канализация, отопление, газ, силовая и слаботочная сеть, вентиляция, конденсат), которые размещаются на плане и предлагаются трубе или проводу.

engineering-data.js: справочник кабелей, автоматов, способов прокладки, видов устройств, групп, систем вентиляции и воздуховодов.

floor-outlets.js: напольные выходы — электрические (розетки, RJ45, USB в полу) и сантехнические (вода и слив из пола).

Путь и направление сети (flow-path.js): по выделенной трубе или проводу находит всю связную линию и ориентирует её по топологии — от источника к потребителям (вода, подача отопления, ток от щита), от приборов к стояку (канализация), от приборов к коллектору (обратка, циркуляция). Правила дисциплины регистрируют блоки plumbing (pipe-flow.js) и electrical (wire-flow.js) через `flowProvider`; результат (`FlowPath`) читают view3d и AR через `uiHooks.flowPathOf`.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/routing/index.js` (62 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (0 из 62) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `allInstPorts` | `src/blocks/routing/asset-ports.js` | plumbing (1) |
| `drawInstPorts` | `src/blocks/routing/asset-ports.js` | view2d (1) |
| `entPortAt` | `src/blocks/routing/asset-ports.js` | assembly (1), mep (1), plumbing (1) |
| `entPorts` | `src/blocks/routing/asset-ports.js` | assembly (1), mep (1), plumbing (1), shell (1) |
| `entPortsMany` | `src/blocks/routing/asset-ports.js` | mep (1) |
| `portHooks` | `src/blocks/routing/asset-ports.js` | assembly (1), heating (1), hvac (1), plumbing (1) |
| `ACL_STD` | `src/blocks/routing/engineering-data.js` | hvac (1) |
| `BREAKERS` | `src/blocks/routing/engineering-data.js` | shell (1) |
| `brkA` | `src/blocks/routing/engineering-data.js` | electrical (2), shell (1), views (1) |
| `CABLE_MAXA` | `src/blocks/routing/engineering-data.js` | hvac (1), shell (1) |
| `cableMm` | `src/blocks/routing/engineering-data.js` | electrical (4), shell (1) |
| `CABLES` | `src/blocks/routing/engineering-data.js` | electrical (2), commands (1), shell (1) |
| `climHooks` | `src/blocks/routing/engineering-data.js` | hvac (1), network (1) |
| `defaultElec` | `src/blocks/routing/engineering-data.js` | samples (1) |
| `defaultVent` | `src/blocks/routing/engineering-data.js` | agent (1), samples (1) |
| `devAt` | `src/blocks/routing/engineering-data.js` | agent (1), commands (1) |
| `devCenter` | `src/blocks/routing/engineering-data.js` | electrical (1) |
| `devF` | `src/blocks/routing/engineering-data.js` | plumbing (8), electrical (4), building (2), furniture (2), hvac (2), shell (1), view2d (1), view3d (1) |
| `DEVK` | `src/blocks/routing/engineering-data.js` | electrical (20), hvac (9), samples (4), shell (3), agent (2), building (2), furniture (2), network (2), plumbing (2), commands (1), view2d (1), view3d (1) |
| `devR` | `src/blocks/routing/engineering-data.js` | electrical (1), view2d (1) |
| `devS` | `src/blocks/routing/engineering-data.js` | plumbing (7), electrical (3), hvac (2), building (1), shell (1), view2d (1) |
| `DUCT_INS` | `src/blocks/routing/engineering-data.js` | hvac (1) |
| `DUCT_MATS` | `src/blocks/routing/engineering-data.js` | hvac (2), agent (1), commands (1) |
| `ductArea` | `src/blocks/routing/engineering-data.js` | hvac (3) |
| `ductBends` | `src/blocks/routing/engineering-data.js` | hvac (2) |
| `ductCalc` | `src/blocks/routing/engineering-data.js` | view2d (1) |
| `ductLen` | `src/blocks/routing/engineering-data.js` | hvac (2), shell (1) |
| `ductPerim` | `src/blocks/routing/engineering-data.js` | hvac (2) |
| `ductVel` | `src/blocks/routing/engineering-data.js` | hvac (1), shell (1) |
| `ductW` | `src/blocks/routing/engineering-data.js` | hvac (4), view2d (1), view3d (1) |
| `ensureGroup` | `src/blocks/routing/engineering-data.js` | shell (2), commands (1) |
| `FAMS` | `src/blocks/routing/engineering-data.js` | samples (4), hvac (2), agent (1), commands (1), electrical (1), plumbing (1), shell (1) |
| `flowHooks` | `src/blocks/routing/engineering-data.js` | hvac (1) |
| `GPAL` | `src/blocks/routing/engineering-data.js` | shell (1) |
| `groupOf` | `src/blocks/routing/engineering-data.js` | electrical (6), commands (1), hvac (1), view2d (1) |
| `LP` | `src/blocks/routing/engineering-data.js` | plumbing (13), hvac (7), building (4), furniture (3), heating (1) |
| `METHODS` | `src/blocks/routing/engineering-data.js` | electrical (5), commands (1), shell (1) |
| `methodZ` | `src/blocks/routing/engineering-data.js` | electrical (3), shell (3), commands (1) |
| `plen` | `src/blocks/routing/engineering-data.js` | building (2), electrical (2), finishes (2), hvac (2), heating (1), plumbing (1) |
| `relinkWires` | `src/blocks/routing/engineering-data.js` | commands (1), drafting (1), shell (1) |
| `rgbHex` | `src/blocks/routing/engineering-data.js` | view3d (2), finishes (1), geometry (1), plumbing (1) |
| `secParse` | `src/blocks/routing/engineering-data.js` | agent (1), commands (1), shell (1) |
| `secTxt` | `src/blocks/routing/engineering-data.js` | hvac (5), agent (1), commands (1), shell (1), view2d (1) |
| `sizeWH` | `src/blocks/routing/engineering-data.js` | hvac (4), electrical (1), view2d (1), view3d (1) |
| `sysOf` | `src/blocks/routing/engineering-data.js` | hvac (8), electrical (2), view2d (1), view3d (1) |
| `VKCOL` | `src/blocks/routing/engineering-data.js` | hvac (2), shell (1) |
| `VKCOL_OLD` | `src/blocks/routing/engineering-data.js` | hvac (1) |
| `VKINDS` | `src/blocks/routing/engineering-data.js` | shell (1) |
| `wireLen` | `src/blocks/routing/engineering-data.js` | electrical (4), shell (2), view2d (1) |
| `xfLocal` | `src/blocks/routing/engineering-data.js` | furniture (2), hvac (2), building (1), heating (1), plumbing (1) |
| `flowAxisFit` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1) |
| `flowInfoProvider` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1) |
| `flowPathOf` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1), shell (1) |
| `flowPathsDrop` | `src/blocks/routing/flow-path.js` | shell (1) |
| `flowPlen` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1) |
| `flowProvider` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1) |
| `flowSolve` | `src/blocks/routing/flow-path.js` | electrical (1), plumbing (1) |
| `groupPhases` | `src/blocks/routing/group-phases.js` | electrical (1), shell (1), views (1) |
| `panelIs3ph` | `src/blocks/routing/group-phases.js` | electrical (1) |
| `PHASE_HOOK` | `src/blocks/routing/group-phases.js` | electrical (1) |
| `moduleDes` | `src/blocks/routing/panel-designations.js` | electrical (1) |
| `panelDesignations` | `src/blocks/routing/panel-designations.js` | electrical (1), views (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 3 / 13 | ок |
| kernel | 0 | 4 / 8 | ок |
| model | 1 | 6 / 15 | ок |
| catalog | 2 | 1 / 1 | мимо depends |
| commands | 2 | 1 / 2 | мимо depends |
| uikit | 2 | 1 / 4 | ок |
| view2d | 2 | 2 / 3 | мимо depends |
| view3d | 2 | 1 / 1 | мимо depends |
| building | 3a | 2 / 3 | мимо depends, выше слоем |
| electrical | 3b | 1 / 1 | мимо depends, выше слоем |
| finishes | 3b | 1 / 1 | мимо depends, выше слоем |
| plumbing | 3b | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 10 / 13 | 16 / 53 |
| layer | импорт из более высокого слоя | 5 / 6 | 1 / 1 |
| state | запись в чужой ключ S | 1 / 2 | — |
| type | проверка чужого типа | 3 / 5 | — |
| cycle | обратные рёбра циклов | 7 / 9 | 4 / 20 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/routing/asset-ports.js` | 162 | Connection anchors of catalogue elements made in the converter (modelling: water, drain, heating, gas, power, low-current, ventilation, condensate) |
| `src/blocks/routing/engineering-data.js` | 314 | Engineering reference data: cables, breakers, laying methods, device kinds, groups, ventilation systems and ducts |
| `src/blocks/routing/floor-outlets.js` | 598 | Floor outlets: - electrical (devices, family 'fout', mount 'floor'): floor boxes for 2…4 posts with any inserts (230 V sockets, RJ45, USB, TV, HDMI), pop-up so… |
| `src/blocks/routing/flow-path.js` | 432 | «Путь и направление» сети: по выделенной трубе или проводу находит всю связную линию (трасса) и ориентирует её по топологии от источника к потребителям (или на… |
| `src/blocks/routing/group-phases.js` | 77 | The phases of the groups of the panel (TASK-ph1, owner 2026-12-20): with a three-phase input every single-phase group sits on L1, L2 or L3 |
| `src/blocks/routing/index.js` | 59 | Публичный API блока routing; генерируется tools/imports.js — не править вручную |
| `src/blocks/routing/panel-designations.js` | 71 | Position designations of the panel apparatus (ГОСТ 2.710, through numbering over the panel): one source for the single-line diagram and the list of the apparat… |

Итого: 7 модулей, 1713 строк.
<!-- auto:end -->

## Инварианты

- Порт изделия хранится как { k, n, d, x, y, z, dir } в координатах элемента и в модели размещается с его положением и поворотом (mep/asset-ports.js).
- Напольные коробки стоят заподлицо с чистым полом, крышка может нести покрытие пола. Глубина коробки проверяется (mep/floor-outlets.js, заголовок).
- Напольный выход бывает двух видов: электрический (family 'fout') и сантехнический (fixture 'floorout') (mep/floor-outlets.js).
- engineering-data.js — общий справочник. По аудиту группы электрики из него переезжают в electrical (block.json, notes; docs/AUDIT.md).
- Направление потока — по связности сети, а не по порядку точек линии: `flowSolve` ставит корни (источники) и обходит в ширину; линия режется в местах врезок (тройник на середине другой линии). Нет источника — `noSource`, участки без направления (`known: false`) стрелок не получают (flow-path.js, заголовок).
- Блок routing не знает типов элементов: трассировщик типа регистрирует блок-владелец (`flowProvider('pipe', …)`), путь кэшируется по `documentState.docVer`.

## Типовые задачи → куда смотреть

- порты изделий и точки подключения трубы или провода → src/blocks/routing/asset-ports.js
- порты одного элемента с устойчивыми именами (`entPorts(e)`, `entPortAt(id, имя)`; поставщики `portHooks.ent`) — для стыковки сборок `asm` по идентификатору элемента и имени порта → src/blocks/routing/asset-ports.js
- кабели, автоматы, прокладка, виды устройств, системы вентиляции → src/blocks/routing/engineering-data.js
- напольные розетки, выходы из пола, коробки в полу → src/blocks/routing/floor-outlets.js
- трассировка проводов, труб и воздуховодов живёт в предметных блоках (electrical, plumbing, hvac), а не здесь
- путь и направление трубы или провода (источник, потребители, врезки) → src/blocks/routing/flow-path (`flowSolve`, `flowPathOf`); правила воды и канализации — src/blocks/plumbing/pipe-flow, провода — src/blocks/electrical/wire-flow

## Тесты

`npm test -- routing` — тестов в блоке по tests/blocks.json: 16.
