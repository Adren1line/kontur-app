# Блок electrical — Электрика

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, building.

## Назначение

Электрика: проводка и её трассировка на плане и в 3D (wiring.js, routing.js, cables.js, cable-hops.js, wire-parts.js), цвета проводов по назначению и нагрузке (wire-colors.js).

Устройства и серии: розетки и выключатели на поверхности стены (devices.js, device-series.js, dev-host.js, devices-3d.js), BTicino — суппорт с модулями и режим установки (bticino.js, bticino-3d.js), светильники, потолочные светильники, треки и подсветка (lights.js, ceiling-lights.js, tracks.js, led-lines.js).

Щит с DIN-модулями и проводкой внутри (panel.js, din-modules.js, panel-wiring.js), низковольтное питание (power-supplies.js), распаячные коробки (junction-boxes.js), светорасчёт (photometry.js).

Путь и направление тока кабельной трассы (wire-flow.js): линия группы от щита через выключатели и коробки до устройств, мощности и автомат группы у конечных устройств.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.elec` | shell 12, routing 7, commands 2, hvac 1, plumbing 1, uikit 1, view2d 1, view3d 1, views 1 | commands 2, routing 2 |
| `S.x.panel` | routing 5, views 5 | — |
| `S.x.led` | — | — |
| `S.x.ies` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `dev` | hvac 16, samples 10, shell 8, building 3, furniture 3, routing 3, view3d 3, commands 2, view2d 2, views 2, agent 1, finishes 1, model 1, plumbing 1 |
| `wire` | shell 5, view2d 3, commands 1, routing 1, samples 1, view3d 1, views 1 |
| `track` | model 1 |
| `tmod` | — |
| `lcalc` | — |
| `ledline` | — |

## Публичный API

Точка входа блока — `src/blocks/electrical/index.js` (101 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (212 из 313) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `autoKeyWire` | `src/blocks/electrical/auto-wiring.js` | samples (1), shell (1) |
| `segX2` | `src/blocks/electrical/auto-wiring.js` | plumbing (1) |
| `unKeyWire` | `src/blocks/electrical/auto-wiring.js` | shell (1) |
| `newBlk` | `src/blocks/electrical/bticino.js` | commands (1), shell (1) |
| `cableOD` | `src/blocks/electrical/cables.js` | — |
| `gofraFor` | `src/blocks/electrical/cables.js` | — |
| `wireColor` | `src/blocks/electrical/cables.js` | view2d (1), view3d (1) |
| `addCeilLightParts` | `src/blocks/electrical/ceiling-lights.js` | building (1) |
| `addCeilSpotHoles` | `src/blocks/electrical/ceiling-lights.js` | building (1) |
| `ceilLightsKey` | `src/blocks/electrical/ceiling-lights.js` | building (1) |
| `drawCeilLightsOverlay` | `src/blocks/electrical/ceiling-lights.js` | building (1) |
| `spotHits` | `src/blocks/electrical/ceiling-lights.js` | samples (1) |
| `nearestWallFace` | `src/blocks/electrical/dev-host.js` | finishes (2), commands (1) |
| `defBlk` | `src/blocks/electrical/device-series.js` | samples (4), plumbing (1), shell (1), view3d (1) |
| `SER_OWN` | `src/blocks/electrical/device-series.js` | shell (2) |
| `serKey` | `src/blocks/electrical/device-series.js` | — |
| `shade` | `src/blocks/electrical/device-series.js` | building (1) |
| `blkPanel` | `src/blocks/electrical/devices.js` | shell (1) |
| `DEF_MODS` | `src/blocks/electrical/devices.js` | samples (4), commands (1), plumbing (1), shell (1), view3d (1) |
| `drawBlkPosts` | `src/blocks/electrical/devices.js` | view2d (1) |
| `keyName` | `src/blocks/electrical/devices.js` | shell (1) |
| `MOD2K` | `src/blocks/electrical/devices.js` | view2d (1) |
| `MODK` | `src/blocks/electrical/devices.js` | shell (1) |
| `postMods` | `src/blocks/electrical/devices.js` | view2d (1) |
| `blkBoxes3D` | `src/blocks/electrical/devices-3d.js` | shell (1) |
| `blkMeshes` | `src/blocks/electrical/devices-3d.js` | shell (1), view3d (1), views (1) |
| `dinArt` | `src/blocks/electrical/din-kinds.js` | — |
| `dinKind` | `src/blocks/electrical/din-kinds.js` | — |
| `dinRole` | `src/blocks/electrical/din-kinds.js` | — |
| `DIN_FINE` | `src/blocks/electrical/din-modules.js` | — |
| `dinStages` | `src/blocks/electrical/din-modules.js` | — |
| `modPoles` | `src/blocks/electrical/din-modules.js` | — |
| `elecColorBySet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecConduitClipsSet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecCoverSet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecCurSet` | `src/blocks/electrical/elec-api.js` | samples (2) |
| `elecDefMethodSet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecGroupPhase` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecGroupsSet` | `src/blocks/electrical/elec-api.js` | samples (2), shell (1) |
| `elecGroupWireColor` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecJointsSet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecReserveSet` | `src/blocks/electrical/elec-api.js` | shell (1) |
| `elecSet` | `src/blocks/electrical/elec-api.js` | samples (1) |
| `elecSockMethodSet` | `src/blocks/electrical/elec-api.js` | samples (2), shell (1) |
| `furnSocketW` | `src/blocks/electrical/furn-load.js` | shell (1) |
| `initJunctionBoxes` | `src/blocks/electrical/junction-boxes.js` | shell (1) |
| `jbAll` | `src/blocks/electrical/junction-boxes.js` | shell (1) |
| `jbPortAt` | `src/blocks/electrical/junction-boxes.js` | commands (1) |
| `jbPorts` | `src/blocks/electrical/junction-boxes.js` | view2d (1) |
| `jbSeries` | `src/blocks/electrical/junction-boxes.js` | view2d (1) |
| `initLedPorts` | `src/blocks/electrical/led-lines.js` | shell (1) |
| `ledCallout` | `src/blocks/electrical/led-lines.js` | shell (1) |
| `ledFeed` | `src/blocks/electrical/led-lines.js` | shell (1) |
| `ceilAt` | `src/blocks/electrical/lights.js` | samples (4) |
| `devCfgPanel` | `src/blocks/electrical/lights.js` | shell (1) |
| `LCD` | `src/blocks/electrical/lights.js` | view3d (1) |
| `lightMesh` | `src/blocks/electrical/lights.js` | view3d (1) |
| `panelDims` | `src/blocks/electrical/panel.js` | building (1), view2d (1) |
| `panelLayout` | `src/blocks/electrical/panel.js` | — |
| `panelMeshes` | `src/blocks/electrical/panel.js` | view3d (1) |
| `panelSvgMM` | `src/blocks/electrical/panel.js` | views (1) |
| `renderPanelTab` | `src/blocks/electrical/panel.js` | shell (1) |
| `panelWires` | `src/blocks/electrical/panel-wiring.js` | — |
| `segDist3` | `src/blocks/electrical/panel-wiring.js` | — |
| `SHEATH` | `src/blocks/electrical/panel-wiring.js` | — |
| `wireTube` | `src/blocks/electrical/panel-wiring.js` | — |
| `pendFoot` | `src/blocks/electrical/pendants.js` | — |
| `pendIsNew` | `src/blocks/electrical/pendants.js` | — |
| `addIES` | `src/blocks/electrical/photometry.js` | shell (1) |
| `initPhotometry` | `src/blocks/electrical/photometry.js` | shell (1) |
| `lcalcDefaults` | `src/blocks/electrical/photometry.js` | samples (2), shell (1) |
| `lcalcRun` | `src/blocks/electrical/photometry.js` | shell (1) |
| `isLV` | `src/blocks/electrical/power-supplies.js` | shell (1) |
| `psuPlan` | `src/blocks/electrical/power-supplies.js` | shell (1) |
| `drawWireEng` | `src/blocks/electrical/routing.js` | view2d (1) |
| `rerouteAll` | `src/blocks/electrical/routing.js` | shell (2) |
| `routeAll` | `src/blocks/electrical/routing.js` | shell (1) |
| `routeZ` | `src/blocks/electrical/routing.js` | — |
| `wireAxis3` | `src/blocks/electrical/routing.js` | shell (1) |
| `wireEng3D` | `src/blocks/electrical/routing.js` | view3d (1), views (1) |
| `wireRoute` | `src/blocks/electrical/routing.js` | shell (1) |
| `wireZRange` | `src/blocks/electrical/routing.js` | shell (1) |
| `TMK` | `src/blocks/electrical/tracks.js` | samples (2) |
| `catSwatch` | `src/blocks/electrical/wire-colors.js` | shell (1) |
| `DEDICATED_PW` | `src/blocks/electrical/wire-colors.js` | shell (1) |
| `WCAT` | `src/blocks/electrical/wire-colors.js` | shell (2) |
| `WIRE_PALETTE` | `src/blocks/electrical/wire-colors.js` | shell (1) |
| `wireColorWarn` | `src/blocks/electrical/wire-colors.js` | shell (1) |
| `autoWirePanel` | `src/blocks/electrical/wiring.js` | shell (3), samples (1) |
| `isLight` | `src/blocks/electrical/wiring.js` | commands (1), shell (1) |
| `isSwitch` | `src/blocks/electrical/wiring.js` | commands (1), shell (1) |
| `JOINTS` | `src/blocks/electrical/wiring.js` | shell (1) |
| `keyConnected` | `src/blocks/electrical/wiring.js` | commands (1) |
| `keyLabel` | `src/blocks/electrical/wiring.js` | view2d (1) |
| `lightKeyOf` | `src/blocks/electrical/wiring.js` | shell (2) |
| `nearestSwitch` | `src/blocks/electrical/wiring.js` | commands (1) |
| `optimizeWiring` | `src/blocks/electrical/wiring.js` | samples (2), shell (2) |
| `switchKeys` | `src/blocks/electrical/wiring.js` | samples (3), commands (1) |
| `wireExtra` | `src/blocks/electrical/wiring.js` | routing (1) |
| `wireKeyOptions` | `src/blocks/electrical/wiring.js` | commands (1) |
| `wireTopo` | `src/blocks/electrical/wiring.js` | view2d (1), view3d (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, catalog, spec, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 28 / 145 | ок |
| kernel | 0 | 12 / 26 | ок |
| model | 1 | 34 / 142 | ок |
| catalog | 2 | 13 / 33 | ок |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 7 / 10 | ок |
| routing | 2 | 23 / 72 | ок |
| spec | 2 | 2 / 5 | ок |
| uikit | 2 | 17 / 45 | ок |
| view2d | 2 | 10 / 30 | ок |
| view3d | 2 | 14 / 19 | ок |
| building | 3a | 21 / 68 | ок |
| drafting | 3a | 2 / 2 | мимо depends |
| plumbing | 3b | 2 / 4 | мимо depends, между 3b |
| views | 3b | 1 / 1 | мимо depends, между 3b |
| shell | 4 | 4 / 10 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 9 / 17 | 15 / 44 |
| layer | импорт из более высокого слоя | 4 / 10 | 8 / 36 |
| 3b | импорт между блоками слоя 3b | 3 / 5 | 7 / 8 |
| state | запись в чужой ключ S | — | 2 / 4 |
| type | проверка чужого типа | 8 / 10 | 35 / 66 |
| cycle | обратные рёбра циклов | 4 / 10 | 15 / 44 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/electrical/auto-wiring.js` | 175 | Wire to a light as soon as it is assigned to a switch key, merged into the existing line of that key |
| `src/blocks/electrical/backboxes.js` | 624 | The backboxes behind sockets, switches and wall panels: the models of the library (catalog/backbox.js) put together into a block of posts, the knock-outs opene… |
| `src/blocks/electrical/box-frame.js` | 159 | The boxes of the devices and the frame of the framed walls: the niches the studs are fitted to (XT.dev.frameBodies — building/walls/frame-bodies.js) and the re… |
| `src/blocks/electrical/bticino-3d.js` | 127 | The 3D of a block BTicino Living Now (bticino.js): the plate of side and middle strips, the bars behind the covers, the mechanisms with their covers and the su… |
| `src/blocks/electrical/bticino.js` | 644 | BTicino Living Now: a block is a support frame (or a row of them) with modules clicked into it, not a row of posts 71 mm apart |
| `src/blocks/electrical/cable-hops.js` | 1052 | The cables of a level laid clear of one another (wr1) |
| `src/blocks/electrical/cables.js` | 151 | Cables, corrugated conduits, colours by purpose |
| `src/blocks/electrical/ceiling-lights.js` | 350 | Lights in ceilings: cut-outs, profile collisions, stretch-ceiling platforms and reinforcement |
| `src/blocks/electrical/checks-electrical.js` | 199 | Checks of the electrical block (docs/validation.js runs them): flush boxes in columns and load-bearing / RC / plasterboard walls, devices under a beam, wall ch… |
| `src/blocks/electrical/comb-n.js` | 186 | The blue comb bus N and the feed-in terminals of the combs (TASK-ph1, the sample of the owner `use-3pn.jpg`: «Системы 3P+N» — the white comb BS9 3/12 of the ph… |
| `src/blocks/electrical/dev-host.js` | 156 | Wall-mounted devices (sockets, switches, panels, data outlets…) stay on the face of their wall |
| `src/blocks/electrical/dev-xt.js` | 242 | XT.dev — the element type «dev» (a device: socket, switch, light, panel, junction box, … and the ventilation terminals and units of kind vterm) in the registry… |
| `src/blocks/electrical/device-series.js` | 207 | Wiring-device series (Schneider AtlasDesign / ArtGallery / flush): palettes, frame materials, block defaults and panel rows |
| `src/blocks/electrical/devices-3d.js` | 507 | 3D models of socket/switch blocks |
| `src/blocks/electrical/devices.js` | 430 | Modular wiring devices: mechanisms, back boxes, the block panel, keys of switches |
| `src/blocks/electrical/din-kinds.js` | 1042 | The devices of the panel as data: one record — one kind (a new device is a new record here and its model in the library, no code) |
| `src/blocks/electrical/din-modules.js` | 752 | Modular devices of a panel on a DIN rail (35 mm), drawn by the models of the library (section «electrical», type «din»): which model a kind takes — the record… |
| `src/blocks/electrical/elec-api.js` | 86 | Writes into the key S.elec that the block `electrical` owns, as functions: other blocks call these instead of assigning S.elec themselves |
| `src/blocks/electrical/furn-load.js` | 58 | 230 V consumers that furniture carries (hook `XT.<type>.elecLoad`: furniture with SERVO-DRIVE — the Blum power supply, 72 W) and the socket that feeds them |
| `src/blocks/electrical/junction-boxes.js` | 674 | Junction boxes of the wiring: the size from the number of cables coming in, what is joined to what inside, the load |
| `src/blocks/electrical/led-lines.js` | 863 | Lighting of shelves and niches («Подсветка», ПОДСВЕТКА) — one tool: a click on a niche (or on anything that offers lighting lines: XT[type].ledSegs(e, mode) —… |
| `src/blocks/electrical/lights.js` | 798 | Light fittings: kinds, parameters, 3D models, light settings panel |
| `src/blocks/electrical/mech-models.js` | 314 | The mechanisms of the wiring devices as models of the library (section «electrical», type `mech`): which model a post of a block takes, the groups of its parts… |
| `src/blocks/electrical/panel-boxes.js` | 88 | The enclosures of the panel: records of the library (section «electrical», type «panelbox», tools/sc-din.py) — a new enclosure is a new record, no code |
| `src/blocks/electrical/panel-front.js` | 446 | The front drawing of the panel (the «Сборка» tab of the panel and the inserted drawing «Щит» of a sheet), drawn like a wiring diagram of a fitter (the sample o… |
| `src/blocks/electrical/panel-wiring.js` | 1800 | Wires inside the panel, in the assembly drawing (2D, mm of the panel front) and in 3D: - terminals: the clamps of every pole of a module, top and bottom (the h… |
| `src/blocks/electrical/panel.js` | 1804 | Electrical panel: enclosure, DIN modules layout, drawing and 3D |
| `src/blocks/electrical/pendants-3d.js` | 839 | 3D models of pendant lights and chandeliers of the new model (see pendants.js): the shades (domes, cones, glass globes, an Edison lamp, rattan, fabric, paper,… |
| `src/blocks/electrical/pendants-checks.js` | 83 | Height checks of the pendant lights of the new model: the lowest point over a passage must be at least 2100 mm above the floor; over a table or a counter (foun… |
| `src/blocks/electrical/pendants.js` | 736 | Pendant lights and chandeliers: the catalogue of shades (forms), suspensions and canopies, the layout of a fixture (where the shades hang, how deep it reaches)… |
| `src/blocks/electrical/photometry.js` | 681 | Lighting calculation |
| `src/blocks/electrical/power-supplies.js` | 563 | Electrical outlets (электровыводы) on 230 / 24 / 48 V and the low-voltage power supply system: consumers on 24/48 V are fed from power supplies placed in the a… |
| `src/blocks/electrical/routing.js` | 1733 | Engineering routes of wires: routing grid, A*, lanes, chases, drops, issues and specification |
| `src/blocks/electrical/spec-electrical.js` | 159 | Specification sections of the electrical block: the «Электрика» table (devices, junction / mounting boxes, cables) and the tables that are filled through put()… |
| `src/blocks/electrical/tracks.js` | 1053 | Track lighting: track geometry, stock cutting, connectors, drivers, track modules |
| `src/blocks/electrical/ved-electrical.js` | 389 | Sources of ведомостей of the electrical block: ведомость групп щита, кабельный журнал, розетки и выключатели, светильники, щитовое оборудование и коробки (regi… |
| `src/blocks/electrical/wire-colors.js` | 244 | Wire colours by purpose, shaded by the load the wire carries: - sockets (230 V) — orange, pale → deep as the load grows; - lighting (230 V) — yellow, the same… |
| `src/blocks/electrical/wire-flow.js` | 162 | Путь и направление тока кабельной трассы: вся линия группы от щита через коробки и выключатели до устройств |
| `src/blocks/electrical/wire-parts.js` | 333 | Shaped parts of the hidden wiring in 3D: - corrugated PVC conduit (smooth from afar, ribbed near the camera); - fixing of the conduit on the slab: a dowel clam… |
| `src/blocks/electrical/wire-xt.js` | 236 | XT.wire — the element type «wire» (a cable route between devices, the panel and the light fittings) in the registry of element types: plan primitives, picking… |
| `src/blocks/electrical/wiring.js` | 794 | Wiring logic: wire kinds, switch keys, automatic wiring to the panel, joints (Wago vs. in-fixture) |

Итого: 41 модулей, 21939 строк.
<!-- auto:end -->

## Инварианты

- Розетка или выключатель остаётся на лицевой стороне своей стены: место задаётся расстоянием от начала стены и стороной. После изменения стены устройство возвращается на текущую грань (blocks/electrical/dev-host, заголовок).
- Распаячные коробки ставятся только вручную. Соединение кабелей на трассе без коробки даёт замечание (ARCHITECTURE, v50.1; junction-boxes.js).
- Потребители 24 и 48 В питаются от блоков питания, загруженных не более чем на 80 % (blocks/electrical/power-supplies, заголовок).
- Цвет провода задаётся назначением, а оттенок — нагрузкой (blocks/electrical/wire-colors, заголовок).
- Светорасчёт сверяет среднюю освещённость с нормой типа помещения (СП 52.13330.2016, СанПиН 1.2.3685-21) (blocks/electrical/photometry, заголовок).
- Свет, назначенный ключу выключателя, подключается проводом автоматически и сливается с существующей линией этого ключа (blocks/electrical/auto-wiring, заголовок).
- Подвесной светильник без новых параметров `lc` (`pendIsNew` ложь) строится прежней моделью и не попадает в проверку высоты `pendant-height`: старые проекты не меняются. Новые ключи `lc`: `arr`, `step`, `dh`, `susp`, `scol`, `nsus`, `swag`, `by`, `low`, `canopy`, `rings`, `base`, `lampW`, `pcol`, `pmat`, `over`, `topz`.
- Типы dev и wire — встроенные (switch), в XT не зарегистрированы (block.json, notes).

- Кабель поворачивает только дугой радиуса `wireBendR`; оси двух кабелей не ближе наружного диаметра гофры; каждый кабель приходит к своему спуску. Держит общий проход cable-hops (места концов → сдвиг параллельных → уровни → ось), планировщик (routing) отдаёт только углы `R.sk`. Исключение — тонкая перегородка, в которой идёт больше трёх кабелей: места нет. Тест 1995.
- Каждая гофра входит в свой ввод подрозетника: сначала вводы со стороны трассы, лишние идут рядом с коробкой к нижним (верхним) косым вводам, если сбоку нет проёма, соседнего блока и несдвигаемой стойки; гофра больше любого ввода кончается перед коробкой, внутрь входит кабель (backboxes.js `boxEntries`; тест 1861). Дерево проводки не сводит в коробку больше кабелей, чем она принимает, пока есть другой путь (wiring.js `boxPlaces`; тест 1862).

## Типовые задачи → куда смотреть

- провод, его трасса, ключ выключателя → src/blocks/electrical/wiring, src/blocks/electrical/routing
- механизм розетки (модель, суппорт и задняя часть для других механизмов, исполнение и артикул, глубина коробки, окно рамки) → src/blocks/electrical/mech-models.js, `blkMeshes` → `mechModel` (devices-3d.js), запись — models/src/electrical/mech
- подрозетник: марка, сцепка постов, ввод гофры, обход лишних гофр к вводам с другой стороны (`wrapSlots`, `besideFree`), кабель без гофры (`boxBareEnd`), ниша в стене → src/blocks/electrical/backboxes (данные — src/blocks/catalog/backbox)
- подрозетник, распаячная коробка, встраиваемый щит на стойке каркаса ГКЛ: ниша для подгонки стоек и замечание с кнопками → src/blocks/electrical/box-frame.js (`devFrameBodies`, `devFrameIssues`; правило «dev-frame»); тесты 1835, 1839
- розетка или выключатель на стене → src/blocks/electrical/devices, src/blocks/electrical/dev-host
- щит: модули, схема, проводка внутри → src/blocks/electrical/panel, src/blocks/electrical/din-modules, src/blocks/electrical/panel-wiring; вкладка «Щит» окна «Инженерные системы» (`renderPanelTab`) — внутренние вкладки `.wtabs.sub` (стили — src/styles/zz-windows-engineering.css)
- светильник, светорасчёт, подсветка полок и ниш → src/blocks/electrical/lights, src/blocks/electrical/photometry, src/blocks/electrical/led-lines
- подвесной светильник, люстра, подвес, форма плафона, низ над полом → src/blocks/electrical/pendants (данные и раскладка), pendants-3d (сетки), pendants-checks (высота над проходом и столом), lights (подключение, панель)
- распаячная коробка → src/blocks/electrical/junction-boxes
- блоки питания 24 и 48 В → src/blocks/electrical/power-supplies
- держатели гофры (модель, шаг, ряд, перескок, спецификация, выключатель `S.elec.conduitClips`) → src/blocks/electrical/conduit-clips (`clipModel`, `clipStations`, `clipRowOffsets`, `clipSpec`); высота трассы — `routeZ` и шаг ленты — `assignLanes` в routing; границы изгиба перескока (`a0`, `a1` в `R.hops`) — wireHopPass в cable-hops; совпавшие трассы в ряд, а не в стопку — `wireStackPass` в cable-hops
- какой линией и от какого автомата запитано устройство → src/blocks/electrical/wire-flow (`wireFlowPath`)

## Тесты

`npm test -- electrical` — тестов в блоке по tests/blocks.json: 14.
