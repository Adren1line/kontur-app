# Блок hvac — Вентиляция и кондиционирование

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, building.

## Назначение

Вентиляция и кондиционирование: воздуховоды и фасонные части (duct-fittings.js, pvc-ducts.js), проходки через стены (duct-penetrations.js), вентиляционные шахты (vent-shafts.js), решётки, диффузоры и установки (vent-terminals.js, air-units.js, dist-box.js).

Кондиционеры и их линии: фреон и дренаж (air-conditioners.js, ac-lines.js). Расчёт воздухообмена и нагрузки (air-calc.js, air-room.js), окно «Расчёт климата» (air-panel.js), коллизии и объёмы (hvac-clash.js).

Блок зависит от building: коллизии воздуховодов проверяются с балками, колоннами, перекрытиями и стенами (blocks/hvac/hvac-clash, заголовок).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.vent` | shell 13, agent 8, commands 8, view2d 3, routing 1, uikit 1 | commands 2 |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `duct` | shell 7, view2d 3, views 2, agent 1, commands 1, routing 1, samples 1 |
| `vshaft` | building 1 |
| `hvu` | views 2, model 1, view2d 1 |
| `ac` | views 2, agent 1, model 1, view2d 1 |
| `acl` | model 1, view2d 1 |
| `acalc` | — |

## Публичный API

Точка входа блока — `src/blocks/hvac/index.js` (54 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (197 из 251) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `acPorts` | `src/blocks/hvac/ac-lines.js` | samples (3) |
| `avApplyNet` | `src/blocks/hvac/air-calc.js` | agent (1) |
| `avApplyRoomFlows` | `src/blocks/hvac/air-calc.js` | agent (1) |
| `avSeparate` | `src/blocks/hvac/air-calc.js` | agent (1) |
| `acDim` | `src/blocks/hvac/air-conditioners.js` | views (1) |
| `acSpigots` | `src/blocks/hvac/air-conditioners.js` | shell (1) |
| `acZ` | `src/blocks/hvac/air-conditioners.js` | views (1) |
| `avRoomPanel` | `src/blocks/hvac/air-panel.js` | building (1) |
| `initAirCalc` | `src/blocks/hvac/air-panel.js` | shell (1) |
| `openAirCalc` | `src/blocks/hvac/air-panel.js` | shell (1) |
| `acalcDefaults` | `src/blocks/hvac/air-room.js` | samples (2) |
| `initAirRoom` | `src/blocks/hvac/air-room.js` | shell (1) |
| `attachAtEnd` | `src/blocks/hvac/air-units.js` | shell (1) |
| `ductAxisZ` | `src/blocks/hvac/air-units.js` | shell (1) |
| `ductLen3` | `src/blocks/hvac/air-units.js` | views (1) |
| `ductPath3` | `src/blocks/hvac/air-units.js` | view3d (1), views (1) |
| `flexConnect` | `src/blocks/hvac/air-units.js` | samples (2), shell (1) |
| `hvDim` | `src/blocks/hvac/air-units.js` | views (1) |
| `hvFollow` | `src/blocks/hvac/air-units.js` | shell (1) |
| `hvPorts` | `src/blocks/hvac/air-units.js` | shell (1) |
| `hvShade` | `src/blocks/hvac/air-units.js` | view3d (1) |
| `hvSpigots` | `src/blocks/hvac/air-units.js` | samples (2), shell (1) |
| `hvZ` | `src/blocks/hvac/air-units.js` | views (1) |
| `insertInline` | `src/blocks/hvac/air-units.js` | samples (1), shell (1) |
| `insertSilencer` | `src/blocks/hvac/air-units.js` | samples (2), shell (1) |
| `labelSystems` | `src/blocks/hvac/air-units.js` | shell (1) |
| `spigotAt` | `src/blocks/hvac/air-units.js` | commands (1) |
| `ventAlbum` | `src/blocks/hvac/air-units.js` | samples (2), shell (1) |
| `ventLabel` | `src/blocks/hvac/air-units.js` | drafting (1), views (1) |
| `NV_TIGHT` | `src/blocks/hvac/duct-catalog.js` | shell (1) |
| `nvTightName` | `src/blocks/hvac/duct-catalog.js` | shell (1) |
| `ductBody3` | `src/blocks/hvac/duct-fittings.js` | view3d (1) |
| `ductDetails3` | `src/blocks/hvac/duct-fittings.js` | view3d (1) |
| `ductLib` | `src/blocks/hvac/duct-fittings.js` | commands (1) |
| `ductSnapTurn` | `src/blocks/hvac/duct-fittings.js` | commands (1) |
| `flexBuild` | `src/blocks/hvac/duct-joints.js` | view3d (1) |
| `ductHoleMarks` | `src/blocks/hvac/duct-penetrations.js` | view2d (1) |
| `penetrationMesh` | `src/blocks/hvac/duct-penetrations.js` | view3d (1) |
| `PVC_MAT` | `src/blocks/hvac/pvc-ducts.js` | commands (1), shell (1) |
| `PVC_SIZES` | `src/blocks/hvac/pvc-ducts.js` | commands (1), shell (1) |
| `ventCurSet` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventFlexMaxSet` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventOffDel` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventOffPut` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventOffSet` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventSet` | `src/blocks/hvac/vent-api.js` | agent (1), samples (1) |
| `ventSystemsPush` | `src/blocks/hvac/vent-api.js` | agent (1), shell (1) |
| `ventSystemsSplice` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventVmaxSet` | `src/blocks/hvac/vent-api.js` | shell (1) |
| `ventLinkAuto` | `src/blocks/hvac/vent-links.js` | samples (1), shell (1) |
| `ventLinkMake` | `src/blocks/hvac/vent-links.js` | shell (1) |
| `ventLinkRemove` | `src/blocks/hvac/vent-links.js` | shell (1) |
| `vsDefaults` | `src/blocks/hvac/vent-shafts.js` | shell (1) |
| `initVentTerminals` | `src/blocks/hvac/vent-terminals.js` | shell (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, catalog, spec, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 17 / 93 | ок |
| kernel | 0 | 6 / 21 | ок |
| model | 1 | 17 / 104 | ок |
| catalog | 2 | 4 / 12 | ок |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 9 / 17 | ок |
| routing | 2 | 17 / 69 | ок |
| spec | 2 | 2 / 4 | ок |
| uikit | 2 | 9 / 31 | ок |
| view2d | 2 | 7 / 19 | ок |
| view3d | 2 | 8 / 10 | ок |
| building | 3a | 12 / 56 | ок |
| heating | 3b | 2 / 5 | мимо depends, между 3b |
| plumbing | 3b | 2 / 4 | мимо depends, между 3b |
| views | 3b | 1 / 4 | мимо depends, между 3b |
| shell | 4 | 2 / 6 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 7 / 19 | 6 / 21 |
| layer | импорт из более высокого слоя | 2 / 6 | 5 / 14 |
| 3b | импорт между блоками слоя 3b | 5 / 13 | 1 / 7 |
| state | запись в чужой ключ S | — | 1 / 2 |
| type | проверка чужого типа | 20 / 37 | 19 / 26 |
| cycle | обратные рёбра циклов | 4 / 11 | 6 / 21 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/hvac/ac-duct-unit.js` | 153 | Ducted indoor units built to the drawings of the manufacturers (Midea MTIU / MTI, AUX ALLD / ALMD, Haier AD…S2PS1FA): the records `hvac/acduct` of the model li… |
| `src/blocks/hvac/ac-lines.js` | 763 | Separate air-conditioner lines (type 'acl'): - freon line: two copper pipes (liquid / gas) in insulation, optionally with the inter-unit cable, any vertex can… |
| `src/blocks/hvac/air-calc.js` | 1290 | Design calculations for ventilation and air conditioning (simplified engineering models): - air exchange per room by the norms (per person for living rooms, fi… |
| `src/blocks/hvac/air-conditioners.js` | 1859 | Air conditioners: split, ducted, cassette; routes, grilles, checks |
| `src/blocks/hvac/air-flow.js` | 249 | Aerodynamic formulas of the duct networks: section area, equivalent diameter, velocity, friction by Altshul, local loss coefficients, recommended velocities an… |
| `src/blocks/hvac/air-panel.js` | 346 | Window «Расчёт климата»: air exchange by rooms, cooling loads and air conditioners, duct networks (flows, sections, pressure, dampers), noise, collisions, quan… |
| `src/blocks/hvac/air-room.js` | 942 | Air of a room (type 'acalc', a calculation zone over a room, like the lighting calculation): - what the room needs by the norms: air exchange (supply / extract… |
| `src/blocks/hvac/air-units.js` | 3264 | Ventilation equipment and its connection (type 'hvu'): - ahu — heat-recovery air handling unit: body, four spigots (outdoor air, exhaust, supply, extract) with… |
| `src/blocks/hvac/checks-hvac.js` | 89 | Checks of the hvac block (docs/validation.js runs them): clashes of the ducts with the structure, air exchange and the climate design (avIssues), air condition… |
| `src/blocks/hvac/clim-detail.js` | 279 | Details of the 3D models of the climate machines (to the catalogue sizes, few polygons; small parts are drawn only near the camera, `mb.lod('n')`): an air cond… |
| `src/blocks/hvac/clim-ports.js` | 597 | Connection points of the climate machines and their control: ports (water supply / return of a fan coil — heating T1/T2 and cooling T11/T21, freon liquid / gas… |
| `src/blocks/hvac/dist-box.js` | 289 | Distribution box (распределительный короб): a rectangular sheet-metal box with one inlet and any number of outlets, each round (Ø) or rectangular (W×H), on any… |
| `src/blocks/hvac/duct-catalog.js` | 398 | Данные каталога воздуховодов и фасонных частей — без геометрии и без обращения к документу |
| `src/blocks/hvac/duct-fittings.js` | 764 | Real duct fittings: every material has its catalogue of elbows, and a turn of a duct is made only of them (like the sewer pipes): the duct command snaps the ne… |
| `src/blocks/hvac/duct-joints.js` | 260 | Joints of a flexible duct (and the saddle of a rigid tap) with what it is joined to, so that nothing is left open: the hose slips over a spigot with an overlap… |
| `src/blocks/hvac/duct-penetrations.js` | 312 | Where a duct passes a wall |
| `src/blocks/hvac/duct-xt.js` | 382 | XT.duct — the element type «duct» (air duct, rigid, flexible or flat PVC) in the registry of element types: plan primitives with the sides of the duct, picking… |
| `src/blocks/hvac/hvac-clash.js` | 600 | Collisions of air ducts (with insulation) with other ducts, pipes, AC lines and units, ventilation units, beams, columns, the slab, the false ceiling and walls… |
| `src/blocks/hvac/hvac-frame.js` | 105 | The ducts and the lines of the air conditioners against the frame of the framed walls (XT.duct / acl / ac.frameBodies — building/walls/frame-bodies.js) and the… |
| `src/blocks/hvac/pvc-ducts.js` | 142 | Flat PVC duct system (plastic rectangular channels): channels of up to 2 m joined by connectors, horizontal and vertical elbows, adapters from rectangular to r… |
| `src/blocks/hvac/rect-fittings.js` | 910 | Fittings of rectangular ducts as separate parts (type 'hvu', kinds rred, rrc, rjog, rbend, rtee, rcap, rflg): a rectangular reducer (concentric or one-sided),… |
| `src/blocks/hvac/rect-parts.js` | 59 | The commands of the rectangular duct fittings (rect-fittings.js): a reducer, a rectangle–round reducer, a jog, an elbow, a tee / tap, a cap and the flange adap… |
| `src/blocks/hvac/spec-hvac.js` | 30 | Specification section of the hvac block: the «Вентиляция» table |
| `src/blocks/hvac/ved-hvac.js` | 55 | Source of ведомостей «Вентиляция»: воздуховоды по системам и сечениям (registry blocks/spec/ved-model) |
| `src/blocks/hvac/vent-api.js` | 48 | Writes into the key S.vent that the block `hvac` owns, as functions: other blocks call these instead of assigning S.vent themselves |
| `src/blocks/hvac/vent-links.js` | 633 | Links of the ventilation risers of neighbouring levels through the slab (the common mechanism is blocks/building/slabs/level-links.js; here is what belongs to… |
| `src/blocks/hvac/vent-shafts.js` | 872 | Ventilation shafts: precast blocks, brick and modular shafts, ducts in boxes |
| `src/blocks/hvac/vent-terminals.js` | 260 | Shaped ventilation devices: round ceiling diffuser (stepped cones), ceiling and wall grilles with angled louvres, supply valve with a round grille, air handlin… |

Итого: 28 модулей, 15950 строк.
<!-- auto:end -->

## Инварианты

- Поворот воздуховода собирается только из каталожных колен материала. Угол, который колена не дают, отмечается проверкой (blocks/hvac/duct-fittings, заголовок).
- Плоский ПВХ-канал поворачивает колена горизонтально в плоскости широкой стороны и вертикально через узкую (blocks/hvac/pvc-ducts, заголовок).
- Линия конденсата: уклон от выхода блока, минимальный уклон и отсутствие обратных уклонов проверяются на каждом участке (blocks/hvac/ac-lines, заголовок).
- z воздуховода — высота его оси; сечение строится симметрично относительно z (blocks/hvac/hvac-clash, заголовок).
- Воздуховоды держатся за свой патрубок по роли и номеру, а не по месту в списке (ARCHITECTURE, v59.12).
- Проходка в монолитной стене — отверстие с запасом 20 мм, в каркасной — рамка из профилей ПН и ПС; зазор заливается монтажной пеной (blocks/hvac/duct-penetrations, заголовок).
- Гибкий воздуховод в 3D надевается на патрубок (захлёст 40 мм, хомут на нём) и на патрубок врезки в магистраль (виден от стенки магистрали до начала гибкой); рифление сохраняется (`mb.ribbed`); трасса 3D, плана и коллизий — одна (blocks/hvac/duct-joints, заголовок).
- Гибкий воздуховод в проверке коллизий идёт по настоящей скруглённой трассе (`flexTrace`); зона своего стыка (врезка в свою магистраль, соседи у одного патрубка) не коллизия (blocks/hvac/hvac-clash, `hcZones`).
- Жёсткая оцинковка собирается по образцу стояка (`vent-shafts`): повороты только 45° и 90° по горизонтали и вертикали; уклон до 5 % — наклонный прямой участок без колена; круглый — штанги 3 м на ниппелях с герметиком, прямоугольный — секции 1250 мм на шинном соединении (шина, уголки, клипсы); толщина листа по большей стороне (`gvSheetBySide`, `gvJointRows` из `vent-shafts`).
- Патрубок вентмашины или кондиционера задаёт сечение воздуховода (круглое ø или W×H из каталога); где сечение отличается, ставится переход; автоматических квадратных переходников и коробок нет (кондиционер без камер по умолчанию — фланцевый прямоугольный выход).
- Жёсткий воздуховод выходит из патрубка и входит в него прямым участком 100–150 мм (`rigidExit`), потом поворачивает; то же при ручном рисовании и при следовании за машиной (`moveDuctEnd`). ПВХ гладкий, гибкий рифлёный.
- Форма и размер патрубка (круглое Ø / прямоугольное Ш×В) хранятся у машины: ПВУ, шумоглушитель, адаптер — `e.sp[роль].sec` (текст «Ø250» / «500×250», по умолчанию из каталога модели), канальный кондиционер — фланцы `sw/sh`, `rw/rh` (по умолчанию из `AC_CAT[..].sup/ret`). Смена формы идёт через `hvFollow`: короткий жёсткий отрезок берёт сечение патрубка, длинный остаётся с переходом, гибкий всегда круглый и на прямоугольном патрубке имеет переходник «прямоугольник → круг» (`ductTransitions`, `flexBuild`).
- Детали прямоугольных воздуховодов — типы `hvu` с видами `rred`, `rrc`, `rjog`, `rbend`, `rtee`, `rcap`, `rflg` (blocks/hvac/rect-fittings); сечение детали берётся с воздуховода, ζ — `afZetaPart(kind, p)`, участок сети — воздуховод сечения входа детали.
- Расход воздуховода — расчётный (blocks/hvac/air-calc, `avNet`, `avDuctCalc`): сумма проектных расходов решёток ниже по потоку, где проектных нет — по площадям сечений ветвей; сохранённое поле `flow` воздуховода игнорируется и в свойствах только для чтения. Вводятся расходы только у оконечных устройств и рабочая точка машины (из каталога модели).
- Формулы аэродинамики (F, d_экв, v, λ по Альтшулю, ζ, кривая вентилятора, рабочая точка, распределение по ветвям) — чистые функции `blocks/hvac/air-flow`, рекомендуемые скорости — одна таблица `AF_VREC`; в air-calc они не дублируются.
- Нормы климата редактируются и хранятся в проекте (ARCHITECTURE, v56).
- Порты климатических машин (фанкойл: подача/обратка Т1/Т2 и Т11/Т21, дренаж, питание, кабель управления; кондиционер: фреон Ж/Г, дренаж, межблочный кабель, клапаны наружного блока; ПВУ: питание, кабель пульта, датчик, дренаж) считает `climPorts` (blocks/hvac/clim-ports); они отдаются трубам и привязкам через `portHooks.ext` блока routing, а не импортом plumbing; трубы и пульт ищутся без литерала чужого типа (труба — по `pts` и системе, пульт — `kind === 'acrc'`).
- Связь вентиляционных стояков соседних этажей (blocks/hvac/vent-links, общий механизм — blocks/building/slabs/level-links): запись в `S.x.rl[]`; построенное по связи — обычные `duct`, `hvu` (переход сечения) и `shole` с `rlk` = номер связи, их убирает только удаление связи (`ventLinkRemove`); углы перехода — из ряда отводов материала (`ductLib`), без отвода 90° или при малом смещении — отказ с причиной, не молчаливое исправление; вентканал внизу при смещении укорачивается (`top`), прежний верх хранится в `topWas`. Сеть `avNet` считает связанные этажи вместе: верхний этаж — виртуальная «решётка» (`virtual`) нижней сети.
- Установка с моделью производителя (`AHU_CAT[..].mdl`): корпус, патрубки, точки шпилек, вводы, дренаж, люк — из `meta` записи библиотеки `hvac/ahu` (blocks/hvac/ahu-models, `ahuGeom`), числа в коде не повторяются. Оси патрубков от сечения, заданного пользователем, не сдвигаются. Вертикальная постановка — прежняя нарисованная машина. Концы воздуховодов проекта до v59.260 переводит на новые патрубки `ahuAdopt` (migrate.step 64); Komfovent без `exec` держит прежние места притока и вытяжки.
- Проводной пульт — устройство `dev` вида `acrc` (`DEVK.acrc`, привязано к машине полем `acu`); создаётся и удаляется только `climSync` по галочке `ctl.wired`; кабель управления считает `climCtlCable`. Покрытие Wi‑Fi для модуля приходит через `climHooks.wifiAt` (его ставит блок network).

## Типовые задачи → куда смотреть

- колена, переходы, тройники воздуховода → src/blocks/hvac/duct-fittings
- вид стыка оцинкованного воздуховода (спиральный фальцевый шов, зиги вальцовки, шинорейка) → src/blocks/hvac/duct-fittings (`ductDetails3`, `roundJoints3`), шина — `busJoint3` в src/blocks/hvac/vent-shafts (общая с шахтой); кольца и шов — `ringBand`, `helixRidge` в src/core/mesh.js
- пересечения воздуховодов (в том числе гибких) с трубами, балками, колоннами, стенами → src/blocks/hvac/hvac-clash
- стык гибкой подводки с патрубком или магистралью, хомуты, рифление, трасса гибкой → src/blocks/hvac/duct-joints
- воздухообмен, нагрузка, подбор кондиционеров → src/blocks/hvac/air-calc, src/blocks/hvac/air-room; окно «Расчёт климата» (`openAirCalc`) — на каркасе `openWindow`, стили — src/styles/zz-windows-engineering.css
- расход, скорость, потери, рабочая точка машины, сечения из ряда → src/blocks/hvac/air-flow (формулы), src/blocks/hvac/air-calc (`avNet`, `avApplyNet`, `avIssues`), вкладка «Сети» — src/blocks/hvac/air-panel
- форма и размер патрубка, переходники и детали прямоугольных воздуховодов → src/blocks/hvac/rect-fittings (геометрия, 3D, план, спецификация, свойства), src/blocks/hvac/rect-parts (команды), src/blocks/hvac/air-units (`hvSecRows`, `hvSecOnSet`, `hvSpigotsL`, `hvFollow`, `ductTransitions`), фланцы кондиционера — `acFlange` в src/blocks/hvac/air-conditioners
- патрубки машин, прямой выход 100–150 мм, подключение подводки → src/blocks/hvac/air-units (`flexConnect`, `spigotPath`, `rigidExit`, `moveDuctEnd`); рисование воздуховода (углы, уклон) → src/blocks/commands/commands.js (`mkDuct`)
- окно «Расчёт климата» → src/blocks/hvac/air-panel
- соединение стояков этажей (команда `СОЕДИНИТЬСТОЯКИ`, автосвязь соосных, переход со смещением, кнопки в свойствах вентканала) → src/blocks/hvac/vent-links (`ventLinkMake`, `ventLinkBuild`, `ventRiserEnd`), геометрия пути и запись связей — src/blocks/building/slabs/level-links (`rlinkPlan`, `rlinkAdd`); сеть через этажи — `avNet` в src/blocks/hvac/air-calc (узлы `T`/`B` у вертикальных концов, виртуальная решётка `vlink`)
- проходки через стены и вентиляционные шахты → src/blocks/hvac/duct-penetrations, src/blocks/hvac/vent-shafts
- воздуховод, фреон, дренаж у стоек каркаса ГКЛ → src/blocks/hvac/hvac-frame.js (`ductFrameBodies`, `aclFrameBodies`, `acFrameBodies`; правило «hvac-frame»); пара трубок фреона — `aclPair` (ac-lines.js), сечение прямоугольного воздуховода вдоль трассы — `rectDuctRuns` (duct-fittings.js); тест 1836
- линии кондиционеров и дренаж → src/blocks/hvac/ac-lines, src/blocks/hvac/air-conditioners
- порты, подключение труб к фанкойлу/кондиционеру/ПВУ, «Не подключено: …», группа «Управление», пульт, Wi‑Fi модуль, обвязка фанкойла в спецификации → src/blocks/hvac/clim-ports (`climPorts`, `climPortStatus`, `climChecks`, `climSync`, `climSpec`)
- установка по чертежу производителя (Midea HRV, Gree FHBQGL, Breezart 500, Komfovent F): размеры и форма → models/src/hvac/ahu/build_ahu.py, расчётные числа → `AHU_CAT` в src/blocks/hvac/air-units.js, постановка и план → src/blocks/hvac/ahu-models.js
- детали 3D кондиционера, фанкойла (обвязка), ПВУ (панели, ручки, дренаж) → src/blocks/hvac/clim-detail (`acDetail`, `acOutDetail`, `ahuDetail`)

## Тесты

`npm test -- hvac` — тестов в блоке по tests/blocks.json: 24.
