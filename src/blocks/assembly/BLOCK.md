# Блок assembly — Сборка по портам

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.asmVar` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `asm` | mep 4, plumbing 2 |

## Публичный API

Точка входа блока — `src/blocks/assembly/index.js` (94 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (21 из 115) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `asmAddPipe` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmAt` | `src/blocks/assembly/asm-core.js` | — |
| `asmClashBoxes` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmConnect` | `src/blocks/assembly/asm-core.js` | mep (2), plumbing (1), shell (1) |
| `asmCopy` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1) |
| `asmCross` | `src/blocks/assembly/asm-core.js` | — |
| `asmDelete` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1), shell (1) |
| `asmDisconnect` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1) |
| `asmDot` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmFixLinks` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmFreePorts` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmGroup` | `src/blocks/assembly/asm-core.js` | mep (2), plumbing (1) |
| `asmInsertAt` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmInsertFree` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1) |
| `asmKey` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1) |
| `asmLinked` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmLinkEnds` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmLinkOf` | `src/blocks/assembly/asm-core.js` | mep (4), plumbing (3), shell (1) |
| `asmMate` | `src/blocks/assembly/asm-core.js` | mep (2) |
| `asmMirror` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmMove` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1), shell (1) |
| `asmPart` | `src/blocks/assembly/asm-core.js` | mep (8), plumbing (3), shell (1) |
| `asmPortPos` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmR3` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmR6` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmRotate` | `src/blocks/assembly/asm-core.js` | mep (2), plumbing (1), shell (1) |
| `asmSegGap` | `src/blocks/assembly/asm-core.js` | — |
| `asmSub` | `src/blocks/assembly/asm-core.js` | plumbing (1) |
| `asmTail` | `src/blocks/assembly/asm-core.js` | mep (1) |
| `asmUnit` | `src/blocks/assembly/asm-core.js` | — |
| `asmXf` | `src/blocks/assembly/asm-core.js` | mep (1), plumbing (1) |
| `asmEditor` | `src/blocks/assembly/asm-ed.js` | mep (1), plumbing (1) |
| `asmEdNums` | `src/blocks/assembly/asm-ed.js` | plumbing (1) |
| `asmDet` | `src/blocks/assembly/asm-lib.js` | plumbing (1) |
| `asmLibAxes` | `src/blocks/assembly/asm-lib.js` | plumbing (1) |
| `asmLibBuild` | `src/blocks/assembly/asm-lib.js` | plumbing (2) |
| `asmLibKit` | `src/blocks/assembly/asm-lib.js` | plumbing (2) |
| `asmLibLabel` | `src/blocks/assembly/asm-lib.js` | plumbing (1) |
| `asmLibReady` | `src/blocks/assembly/asm-lib.js` | plumbing (2) |
| `asmLocal` | `src/blocks/assembly/asm-lib.js` | plumbing (1) |
| `asmLocalDir` | `src/blocks/assembly/asm-lib.js` | plumbing (1) |
| `asmRecOf` | `src/blocks/assembly/asm-lib.js` | plumbing (3), mep (1) |
| `asmAim` | `src/blocks/assembly/asm-ops.js` | mep (1), shell (1) |
| `asmBranch` | `src/blocks/assembly/asm-ops.js` | mep (1), shell (1) |
| `asmChain` | `src/blocks/assembly/asm-ops.js` | mep (1), shell (1) |
| `asmCutLens` | `src/blocks/assembly/asm-ops.js` | plumbing (1) |
| `asmLine` | `src/blocks/assembly/asm-ops.js` | mep (1), shell (1) |
| `asmSetLen` | `src/blocks/assembly/asm-ops.js` | mep (2), shell (1) |
| `asmSwap` | `src/blocks/assembly/asm-ops.js` | mep (2), shell (1) |
| `asmJoint` | `src/blocks/assembly/asm-ports.js` | plumbing (3) |
| `asmJointOf` | `src/blocks/assembly/asm-ports.js` | mep (3), plumbing (3), shell (1) |
| `asmJoints` | `src/blocks/assembly/asm-ports.js` | shell (1) |
| `asmSys` | `src/blocks/assembly/asm-ports.js` | mep (7), plumbing (2), shell (1) |
| `asmSystem` | `src/blocks/assembly/asm-ports.js` | plumbing (3) |
| `asmSystems` | `src/blocks/assembly/asm-ports.js` | mep (1), shell (1) |
| `routeSolve` | `src/blocks/assembly/asm-route.js` | mep (1) |
| `routeSteps` | `src/blocks/assembly/asm-route.js` | mep (1) |
| `rtAngle` | `src/blocks/assembly/asm-route-fit.js` | — |
| `rtAz` | `src/blocks/assembly/asm-route-fit.js` | — |
| `rtLen` | `src/blocks/assembly/asm-route-fit.js` | — |
| `rtSimplify` | `src/blocks/assembly/asm-route-fit.js` | — |
| `rgHeap` | `src/blocks/assembly/asm-route-guide.js` | — |
| `ROUTE` | `src/blocks/assembly/asm-route-parts.js` | — |
| `routeCut` | `src/blocks/assembly/asm-route-parts.js` | — |
| `routeHits` | `src/blocks/assembly/asm-route-parts.js` | — |
| `routePart` | `src/blocks/assembly/asm-route-parts.js` | mep (1) |
| `routeSeries` | `src/blocks/assembly/asm-route-parts.js` | mep (1) |
| `rwBodyHits` | `src/blocks/assembly/asm-route-way.js` | — |
| `rwDist` | `src/blocks/assembly/asm-route-way.js` | — |
| `rwEdgeAt` | `src/blocks/assembly/asm-route-way.js` | — |
| `rwNear` | `src/blocks/assembly/asm-route-way.js` | — |
| `rwNearOn` | `src/blocks/assembly/asm-route-way.js` | — |
| `rwMm` | `src/blocks/assembly/asm-route-why.js` | — |
| `asmAdd` | `src/blocks/assembly/asm-type.js` | mep (2), shell (1) |
| `asmBodies` | `src/blocks/assembly/asm-type.js` | mep (2), shell (1) |
| `asmChecks` | `src/blocks/assembly/asm-type.js` | mep (1), shell (1) |
| `asmClash` | `src/blocks/assembly/asm-type.js` | shell (1) |
| `asmDo` | `src/blocks/assembly/asm-type.js` | mep (1), shell (1) |
| `asmDock` | `src/blocks/assembly/asm-type.js` | shell (1) |
| `asmDockNear` | `src/blocks/assembly/asm-type.js` | plumbing (2), mep (1), shell (1) |
| `asmDocks` | `src/blocks/assembly/asm-type.js` | mep (3), shell (1) |
| `asmNew` | `src/blocks/assembly/asm-type.js` | mep (2), plumbing (1), shell (1) |
| `asmPortsW` | `src/blocks/assembly/asm-type.js` | mep (3), plumbing (2), shell (1) |
| `asmSpecRows` | `src/blocks/assembly/asm-type.js` | shell (1) |
| `asmSummary` | `src/blocks/assembly/asm-type.js` | mep (1), shell (1) |
| `asmUndock` | `src/blocks/assembly/asm-type.js` | mep (1), shell (1) |
| `asmViewOf` | `src/blocks/assembly/asm-type.js` | mep (1) |
| `asmW` | `src/blocks/assembly/asm-type.js` | mep (8), plumbing (2), shell (1) |
| `asmAutoBlock` | `src/blocks/assembly/asm-variants.js` | plumbing (2) |
| `asmVariantInfo` | `src/blocks/assembly/asm-variants.js` | mep (1), shell (1) |
| `asmVariantKind` | `src/blocks/assembly/asm-variants.js` | plumbing (1) |
| `asmVariantKinds` | `src/blocks/assembly/asm-variants.js` | shell (1) |
| `asmVariantOf` | `src/blocks/assembly/asm-variants.js` | mep (2), shell (1) |
| `asmVariantSet` | `src/blocks/assembly/asm-variants.js` | mep (2), shell (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit, catalog, view2d, view3d, routing, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 1 / 5 | ок |
| kernel | 0 | 4 / 6 | ок |
| model | 1 | 2 / 18 | ок |
| catalog | 2 | 1 / 4 | ок |
| checks | 2 | 1 / 1 | ок |
| routing | 2 | 1 / 3 | ок |
| uikit | 2 | 1 / 2 | ок |
| view2d | 2 | 1 / 2 | ок |
| view3d | 2 | 1 / 1 | ок |

## Нарушения границ

Нарушений границ нет (`node tools/boundaries.js`).

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/assembly/asm-core.js` | 442 | The core of an assembly by ports: pure operations on a configuration c = { parts: [{ id, k, p, r, prm }], links: [{ a: { part, port }, b: { part, port } }] } (… |
| `src/blocks/assembly/asm-ed.js` | 600 | The editor of an assembly without drawing: the logic of the interaction that the constructor of the collector node had (plumbing/manifold-ed.js) — the command… |
| `src/blocks/assembly/asm-lib.js` | 212 | The kit of the parts that come from the library of models (blocks/catalog, model.json) — the common supplier of the kinds for the systems whose parts are manuf… |
| `src/blocks/assembly/asm-ops.js` | 526 | The operations of the core of an assembly that the collector constructor did not have: the chain (insert and go on from the free port of the new part), the bra… |
| `src/blocks/assembly/asm-ports.js` | 107 | The port of an assembly part, the registry of the joint rules and the registry of the systems |
| `src/blocks/assembly/asm-route-fit.js` | 771 | One chain of a route without branches: from the port of the sink (a socket that takes the line) against the flow to the port of a source, both of them immovable |
| `src/blocks/assembly/asm-route-guide.js` | 420 | The way round for a sketched route («Собрать», asm-route.js): where no template of the drawn line passes between what stands on the level, rgGuide looks for a… |
| `src/blocks/assembly/asm-route-parts.js` | 443 | What the solver of the sketched routes (asm-route.js) stands on: the graph of a sketch and its trees of the flow (routeTree), the geometry of the parts of a se… |
| `src/blocks/assembly/asm-route-way.js` | 955 | One chain of a sketched route («Собрать», asm-route.js): the search of its way among what stands on the level |
| `src/blocks/assembly/asm-route-why.js` | 152 | The words of the solver of the sketched routes (asm-route.js): the reason a chain is not assembled — the nearest try to a success with its number and what to d… |
| `src/blocks/assembly/asm-route.js` | 823 | The solver of a sketched route («Собрать» of the MEP mode): the lines drawn by hand between the ports of the fixtures and of the riser → the parts of a series… |
| `src/blocks/assembly/asm-type.js` | 818 | The element type «asm» — an assembly: parts and the links between their ports inside one element of the level (the format of a collector node of version 2): {… |
| `src/blocks/assembly/asm-variants.js` | 117 | The variants «auto / manual» of a system (decision of the owner, 2026-12-18): the project keeps both the auto route of a system (the elements a generator lays:… |
| `src/blocks/assembly/index.js` | 79 | Публичный API блока assembly; генерируется tools/imports.js — не править вручную |

Итого: 14 модулей, 6465 строк.
<!-- auto:end -->

## Назначение

Ядро MEP-режима (этап 1, проект `work/mep/MEP-design.md`): сборка узла из отдельных деталей по портам. Логика вынесена из конструктора коллектора (блок plumbing) и не знает ни видов деталей, ни дисциплин: вид детали — у поставщика (kit) системы, совместимость портов — в реестре правил стыков. Здесь же тип элемента «Сборка» (`asm`) и варианты системы «авто / вручную». Среды режима (вход, палитра, команды) в блоке нет — это блок `mep` следующего этапа.

## Инварианты

- Конфигурация сборки — `{ parts: [{ id, k, p, r, prm }], links: [{ a: { part, port }, b: { part, port } }] }` (формат узла коллектора версии 2): `p` — место, `r` — рамка из трёх направлений, `prm` — параметры вида. Сам собой ничего не соединяется; связь живёт, пока два порта совпадают (≤ 2 мм), — операция, которая двигает детали, сама рвёт разошедшиеся связи и возвращает сообщения (asm-core.js, `asmFixLinks`).
- Операции ядра меняют только конфигурацию: без шага отмены и события изменения. Один шаг отмены оформляет вызывающий (`asmDo` у сборки, `mpDo` у коллектора).
- В ядре нет ветвления по виду детали и по типу элемента: всё, что зависит от вида, спрашивается у kit системы (`@typedef AsmKit` в asm-core.js), совместимость портов — у `asmJointOf` (asm-ports.js).
- Ядро дисциплины не импортирует: дисциплина регистрирует систему (`asmSystem`), правила стыков (`asmJoint`) и варианты (`asmVariantKind`) сама. Коллекторный узел — первая система (`mf`), канализация POLO-KAL NG — вторая (`polokal`, plumbing/asm-sewer.js).
- Порт — одна общая запись для всех дисциплин (`asmPort`): надмножество того, что дают виды (`thr`, `pd`, `sys` детали коллектора; `id`, `n`, `p`, `dir`, `s`, `d` и `meta.pipe` записи `model.json`). Порт раструба библиотечной детали стоит в точке упора, гладкий конец — на торце: соединённые порты совпадают.
- Детали элемента `asm` стоят в осях сборки (`p`, `rot`, `z` элемента): перенос, поворот и копия сборки не трогают детали. Стыковка с другими элементами хранится по id элемента и имени порта (`ext[]`), а не по координатам.
- Неудачная составная операция (`asmLine`, `asmSetLen`, `asmBranch`, `asmSwap`) ничего не меняет.
- Решатель трассы (`routeSolve`) — чистая функция: документа, DOM, 3D и случайных чисел не касается; одинаковый эскиз даёт одинаковый ответ. Серий он не знает — их описание приходит параметром.
- Неактивный вариант системы лежит в `S.x.asmVar` и не участвует ни в плане, ни в 3D, ни в проверках, ни в спецификации; генераторы автотрассы при активном ручном варианте не работают (`asmAutoBlock`).

## Типовые задачи → куда смотреть

- операция над деталями и связями (вставить, соединить, перенести, повернуть, отразить, копировать, удалить, труба) → src/blocks/assembly/asm-core.js
- цепочка, линия → нарезка на трубы, длина куска, ветка в разрыв трубы, замена детали, наведение порта → src/blocks/assembly/asm-ops.js
- запись порта, правило стыка (можно / через переход / нельзя), новая система → src/blocks/assembly/asm-ports.js; поставщик — в блоке дисциплины (образец: src/blocks/plumbing/asm-sewer.js)
- детали из библиотеки моделей (порты записи, 3D, оси для плана и тел) → src/blocks/assembly/asm-lib.js
- элемент «Сборка»: план, 3D, свойства, спецификация, тела и пересечения (R14), проверки, стыковка → src/blocks/assembly/asm-type.js
- трасса по эскизу («Собрать»): ветви и порядок попыток → src/blocks/assembly/asm-route.js (`routeSolve`, `routeSteps`); путь одной ветви и препятствия → asm-route-way.js (`rwSearch`, `rwTees`); обход по сетке → asm-route-guide.js (`rgGuide`); причины и замечания → asm-route-why.js (`rwReason`, `rwSoft`); углы и длины → asm-route-fit.js; числа, дерево, пересечения → asm-route-parts.js (`ROUTE`, `routeTree`, `routeHits`); серия описывает себя полем `route` записи `asmSystem` (образец: src/blocks/plumbing/asm-sewer-route.js `PK_ROUTE`)
- напорная линия по эскизу (вода): путь, диаметры, врезки, детали → src/blocks/assembly/asm-route-press.js (`pwSearch`, `pwSizes`, `pwTees`, `pwBuild`); серия — `route` с `gravity: false` (образец: src/blocks/plumbing/asm-water-route.js)
- варианты «авто / вручную» → src/blocks/assembly/asm-variants.js
- операции коллекторного узла под прежними именами (`mp*`) → src/blocks/plumbing/manifold-ops.js, kit узла `MP_KIT` → src/blocks/plumbing/manifold-parts.js

## Тесты

`npm test -- assembly` — тесты 1500–1507, решатель трассы 1840–1844, 1849 (tests/blocks.json).
