# Блок plumbing — Сантехника

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, routing, building.

## Назначение

Вода, канализация и сантехника: трубы и их системы (pipes.js), приборы (fixtures.js — реестр FIXK, baths.js, mixers.js, appliances.js, drains.js, plumb-parts.js).

Коллекторный узел воды, отопления и тёплого пола (manifold.js, manifold-3d.js), стояки (risers.js), пакеты труб (pipe-bundles.js), гидравлика и хомуты (pipe-network.js), пересечения труб (crossings.js).

Подъёмы труб к точкам на стене (pipe-inwall.js) идут внутри стены: штроба в массивной стене, полость и закладная в каркасной (свойство трубы «Прокладка у стены»).

Генераторы трасс: подводка воды (water-gen.js) и канализация (sewer-gen.js); модули TECE и Viega (tece-modules.js, viega-traps.js); старый коллектор, который ещё используется спецификацией (collector-legacy.js).

Путь и направление потока трубы (pipe-flow.js): вся сеть системы от источника (ввод, стояк, котёл, коллектор без подводящей трубы) к приборам; канализация — к стояку; обратка и циркуляция — к коллектору или котлу.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.clamps` | — | — |
| `S.x.coll` | — | — |
| `S.x.pipeLook` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `pipe` | building 5, hvac 5, model 2, commands 1, electrical 1, furniture 1, io 1, shell 1, view2d 1, views 1 |
| `fix` | building 12, commands 3, shell 3, view3d 3, views 3, agent 2, finishes 2, furniture 2, samples 2, electrical 1, heating 1, hvac 1, io 1 |

## Публичный API

Точка входа блока — `src/blocks/plumbing/index.js` (101 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (401 из 502) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `pkmClampAt` | `src/blocks/plumbing/asm-sewer-mep.js` | — |
| `pkmPutItems` | `src/blocks/plumbing/asm-sewer-mep.js` | — |
| `pkmSeat` | `src/blocks/plumbing/asm-sewer-mep.js` | — |
| `pkrEnv` | `src/blocks/plumbing/asm-sewer-route.js` | — |
| `sewSlopeMin` | `src/blocks/plumbing/asm-sewer-sim.js` | commands (1) |
| `wtrClampAt` | `src/blocks/plumbing/asm-water-mep.js` | — |
| `wtrIsClamp` | `src/blocks/plumbing/asm-water-mep.js` | — |
| `sewClampGap` | `src/blocks/plumbing/clamp-fix.js` | — |
| `pipeAxisZ` | `src/blocks/plumbing/crossings.js` | electrical (1) |
| `pipeCross` | `src/blocks/plumbing/crossings.js` | shell (1) |
| `drainH` | `src/blocks/plumbing/drains.js` | building (1) |
| `drainName` | `src/blocks/plumbing/drains.js` | building (1) |
| `drainY` | `src/blocks/plumbing/drains.js` | building (1) |
| `pipeInWallZone` | `src/blocks/plumbing/drains.js` | furniture (1), shell (1) |
| `FIXK` | `src/blocks/plumbing/fixtures.js` | samples (4), agent (2), shell (2), commands (1), routing (1) |
| `leakRoute` | `src/blocks/plumbing/leak-sensors.js` | shell (1) |
| `leakZone` | `src/blocks/plumbing/leak-sensors.js` | shell (1) |
| `leakZones` | `src/blocks/plumbing/leak-sensors.js` | shell (2) |
| `leakZonesSet` | `src/blocks/plumbing/leak-sensors.js` | shell (3) |
| `initManifold` | `src/blocks/plumbing/manifold.js` | shell (1) |
| `manifoldState` | `src/blocks/plumbing/manifold.js` | shell (1) |
| `MFC` | `src/blocks/plumbing/manifold.js` | shell (1) |
| `mfDefault` | `src/blocks/plumbing/manifold.js` | samples (2), shell (1) |
| `mfLay` | `src/blocks/plumbing/manifold.js` | shell (1) |
| `mfSvg` | `src/blocks/plumbing/manifold.js` | views (1) |
| `mfTemplateCfg` | `src/blocks/plumbing/manifold.js` | shell (1) |
| `MF3` | `src/blocks/plumbing/manifold-3d.js` | shell (1) |
| `mf3GL` | `src/blocks/plumbing/manifold-3d.js` | furniture (1), shell (1) |
| `mf3Normals` | `src/blocks/plumbing/manifold-3d.js` | furniture (1) |
| `mf3Pick` | `src/blocks/plumbing/manifold-3d.js` | shell (1) |
| `mf3Proj` | `src/blocks/plumbing/manifold-3d.js` | shell (1) |
| `mf3Esc` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `MFE` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `mfeCmd` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `mfeOpen3D` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `mfeSelect` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `renderCollTab` | `src/blocks/plumbing/manifold-ed.js` | shell (1) |
| `mfIsoModel` | `src/blocks/plumbing/manifold-iso.js` | shell (1) |
| `mfMigrate` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpApplyTemplate` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpConnect` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpDo` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpInsertAt` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpMove` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpRotate` | `src/blocks/plumbing/manifold-ops.js` | shell (1) |
| `mpCatalog` | `src/blocks/plumbing/manifold-parts.js` | shell (1) |
| `mpCatalogCards` | `src/blocks/plumbing/manifold-parts.js` | shell (1) |
| `mpNew` | `src/blocks/plumbing/manifold-parts.js` | shell (1) |
| `mpPorts` | `src/blocks/plumbing/manifold-parts.js` | shell (1) |
| `hygGeo` | `src/blocks/plumbing/mixers.js` | building (1) |
| `initMixers` | `src/blocks/plumbing/mixers.js` | shell (1) |
| `mixerGeo` | `src/blocks/plumbing/mixers.js` | building (1) |
| `shsGeo` | `src/blocks/plumbing/mixers.js` | building (1) |
| `bundleSnap` | `src/blocks/plumbing/pipe-bundles.js` | commands (2), shell (1) |
| `snapPipes` | `src/blocks/plumbing/pipe-bundles.js` | commands (1), shell (1) |
| `holderPitch` | `src/blocks/plumbing/pipe-holders.js` | — |
| `holderTop` | `src/blocks/plumbing/pipe-holders.js` | — |
| `pwRuns` | `src/blocks/plumbing/pipe-inwall.js` | shell (1) |
| `clampStep` | `src/blocks/plumbing/pipe-network.js` | — |
| `initPipeNetwork` | `src/blocks/plumbing/pipe-network.js` | shell (1) |
| `insTh` | `src/blocks/plumbing/pipe-network.js` | building (1), electrical (1) |
| `waterDn` | `src/blocks/plumbing/pipe-network.js` | — |
| `waterFlow` | `src/blocks/plumbing/pipe-network.js` | — |
| `decompose` | `src/blocks/plumbing/pipes.js` | commands (1), hvac (1) |
| `PD` | `src/blocks/plumbing/pipes.js` | commands (1) |
| `pipeZ` | `src/blocks/plumbing/pipes.js` | building (2), commands (1), electrical (1), hvac (1) |
| `plib` | `src/blocks/plumbing/pipes.js` | commands (1) |
| `PLIB` | `src/blocks/plumbing/pipes.js` | commands (1) |
| `PMAT` | `src/blocks/plumbing/pipes.js` | commands (1) |
| `portAt` | `src/blocks/plumbing/pipes.js` | building (1), commands (1) |
| `portsBy` | `src/blocks/plumbing/pipes.js` | — |
| `portsOf` | `src/blocks/plumbing/pipes.js` | building (1), commands (1), shell (1) |
| `PSYS` | `src/blocks/plumbing/pipes.js` | building (1), commands (1), hvac (1) |
| `sAng` | `src/blocks/plumbing/pipes.js` | drafting (2), commands (1) |
| `snapTurn` | `src/blocks/plumbing/pipes.js` | commands (1), hvac (1) |
| `V3m` | `src/blocks/plumbing/pipes.js` | — |
| `PLUMB_CATS` | `src/blocks/plumbing/plumb-cat.js` | shell (2) |
| `plumbShow` | `src/blocks/plumbing/plumb-cat.js` | shell (2) |
| `plumbShowSet` | `src/blocks/plumbing/plumb-cat.js` | shell (2) |
| `rkAngOf` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkChecks` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkDirXY` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkLayout` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkPorts` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkSideOf` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkTees` | `src/blocks/plumbing/riser-sewer.js` | — |
| `rkTeeShift` | `src/blocks/plumbing/riser-sewer.js` | — |
| `riserNodeDef` | `src/blocks/plumbing/risers.js` | samples (3) |
| `finTh` | `src/blocks/plumbing/sanitary-lib.js` | finishes (1) |
| `initSanitaryLib` | `src/blocks/plumbing/sanitary-lib.js` | shell (1) |
| `instGeo` | `src/blocks/plumbing/sanitary-lib.js` | building (1) |
| `openSanLib` | `src/blocks/plumbing/sanitary-lib.js` | shell (2) |
| `sanAll` | `src/blocks/plumbing/sanitary-lib.js` | shell (1) |
| `pkElbowRec` | `src/blocks/plumbing/sewer-fit.js` | — |
| `pkFind` | `src/blocks/plumbing/sewer-fit.js` | shell (1) |
| `sewerGenerate` | `src/blocks/plumbing/sewer-gen.js` | samples (2), shell (1) |
| `sewObstacles` | `src/blocks/plumbing/sewer-gen.js` | electrical (1) |
| `teceModuleAt` | `src/blocks/plumbing/tece-modules.js` | building (1) |
| `vtOf` | `src/blocks/plumbing/viega-traps.js` | building (1) |
| `waterGenerate` | `src/blocks/plumbing/water-gen.js` | samples (2), shell (1) |
| `WG_INS` | `src/blocks/plumbing/water-gen.js` | — |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, routing, building, catalog, spec, checks, assembly. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 35 / 167 | ок |
| kernel | 0 | 14 / 31 | ок |
| model | 1 | 39 / 132 | ок |
| assembly | 2 | 11 / 64 | ок |
| catalog | 2 | 25 / 84 | ок |
| checks | 2 | 2 / 2 | ок |
| commands | 2 | 12 / 24 | ок |
| io | 2 | 1 / 1 | мимо depends |
| routing | 2 | 20 / 44 | ок |
| spec | 2 | 2 / 5 | ок |
| uikit | 2 | 15 / 34 | ок |
| view2d | 2 | 6 / 17 | ок |
| view3d | 2 | 4 / 4 | ок |
| building | 3a | 23 / 84 | ок |
| electrical | 3b | 2 / 3 | мимо depends, между 3b |
| finishes | 3b | 2 / 11 | мимо depends, между 3b |
| shell | 4 | 3 / 7 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 8 / 22 | 18 / 47 |
| layer | импорт из более высокого слоя | 3 / 7 | 10 / 34 |
| 3b | импорт между блоками слоя 3b | 4 / 14 | 8 / 13 |
| state | запись в чужой ключ S | 1 / 1 | — |
| type | проверка чужого типа | 9 / 13 | 35 / 54 |
| cycle | обратные рёбра циклов | 7 / 21 | 11 / 35 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/plumbing/appliances.js` | 1122 | Household appliances on the water: washing machine (front, narrow, top-loading, a washer-dryer column, a dryer; the base graphics without a brand come from the… |
| `src/blocks/plumbing/asm-sewer-mep.js` | 612 | What the sewer POLO-KAL NG gives to the MEP mode (blocks/mep) besides its parts (asm-sewer.js): the fasteners set by hand — a clamp POLO-CLIP of the library at… |
| `src/blocks/plumbing/asm-sewer-route.js` | 397 | The description of the series POLO-KAL NG for the solver of the sketched routes (blocks/assembly/asm-route.js: «Собрать» of the MEP mode): which angles its elb… |
| `src/blocks/plumbing/asm-sewer-sim.js` | 95 | What the simulation of the sewer of the MEP mode (blocks/mep/mepsim-core.js) asks of the series POLO-KAL NG: the inner diameter of a pipe by its DN (the table… |
| `src/blocks/plumbing/asm-sewer.js` | 290 | The sewer of the series Poloplast POLO-KAL NG as a system of the core of an assembly (blocks/assembly): the supplier of the parts for a manual assembly |
| `src/blocks/plumbing/asm-water-mep.js` | 658 | What the water supply gives to the MEP mode besides its parts (asm-water.js): the bend of the PE-Xc pipe (a part 'bend': an arc of the radius R, the angle ang;… |
| `src/blocks/plumbing/asm-water.js` | 626 | The water supply as systems of the core of an assembly (blocks/assembly): the suppliers of the parts for a manual assembly of the MEP mode, by the pattern of t… |
| `src/blocks/plumbing/baths.js` | 1247 | Baths: built-in (screen/podium) and freestanding |
| `src/blocks/plumbing/checks-plumbing.js` | 532 | Checks of the plumbing block (docs/validation.js runs them): a socket close to a bath or shower, manifold units, pipes (slope, fittings, speed, floor and RC wa… |
| `src/blocks/plumbing/clamp-fix.js` | 326 | Fixing of the sewer pipes: to what surface a clamp is fixed (a wall / the slab over the pipe / nothing), where the nut socket of the clamp looks, the threaded… |
| `src/blocks/plumbing/collector-legacy.js` | 66 | Simple water collector (older collector tab, still used by the specification) |
| `src/blocks/plumbing/crossings.js` | 396 | Pipe × pipe crossings: crossover fittings or bends, 3D humps, plan symbols, checks |
| `src/blocks/plumbing/drain-tece.js` | 429 | TECE shower drains in the floor drain fixture (FIXK.fdrain): the sets TECEdrainline (channel 700–1500 + the tile base plate II + a siphon + supports), TECEdrai… |
| `src/blocks/plumbing/drain-vario.js` | 77 | The Viega Advantix Vario channel in the floor drain fixture (FIXK.fdrain, cfg.model 'vario') from the models of the manufacturer: the section of the profile (t… |
| `src/blocks/plumbing/drains.js` | 581 | Floor drains (Viega, MCH, point drains) and pipes in the screed |
| `src/blocks/plumbing/fix-route-bodies.js` | 72 | What a fixture really takes of the room for a pipe laid by a sketch («Собрать» of the MEP mode): FIXK[kind].routeBodies(e) → the format of the hook XT.<type>.r… |
| `src/blocks/plumbing/fixtures.js` | 1227 | Plumbing fixtures registry FIXK and the fixture element type |
| `src/blocks/plumbing/gofra-data.js` | 64 | Data of the corrugated stainless-steel pipe for water («Нержавеющая гофра»): the size row by the pipe diameter of the program (e.d 16 / 20 / 25 / 32), the thre… |
| `src/blocks/plumbing/hose-solver.js` | 262 | The routing of flexible hoses (the filling hoses and the drain hose of a washing machine): every hose is a smooth curve from its end A to its end B that keeps… |
| `src/blocks/plumbing/leak-sensors.js` | 608 | Leak sensors of the Neptun system as separate plan objects (fixture kind `leaksens`, category 4): put on the floor where water appears first, wired (SW005, the… |
| `src/blocks/plumbing/manifold-3d.js` | 271 | WebGL view of the collector node editor: the camera (orbit, pan, zoom to the cursor), the projection of a point and the ray of the cursor, the GL program and t… |
| `src/blocks/plumbing/manifold-arm.js` | 364 | Models of the armature of the collector node (type mfarm of the model library): the leak-protection electric ball valve and the controller and sensor Neptun, a… |
| `src/blocks/plumbing/manifold-ed.js` | 1598 | The constructor of the collector node (window «Конструктор коллектора…»): free assembly from separate parts |
| `src/blocks/plumbing/manifold-iso.js` | 186 | The model of the output graphic of a collector node (the isometric sheet): the meshes of the node cut by parts, the part groups that are taken out in the explo… |
| `src/blocks/plumbing/manifold-ops.js` | 352 | Operations on the parts of a collector node of version 2: the migration of a node of the old format into parts, the templates, insert, move, copy, rotate, mirr… |
| `src/blocks/plumbing/manifold-parts.js` | 1232 | Free assembly of the collector node (version 2 of the node record): the catalogue of parts, the part frame, the ports, the layout of the parts into the items t… |
| `src/blocks/plumbing/manifold-scheme.js` | 173 | The scheme, the tab and the property panel of a collector node of version 2 (parts): a front-view diagram of the parts for the sheets and the «Схема» mode of t… |
| `src/blocks/plumbing/manifold-tece.js` | 271 | TECE manufacturer models of the collector node (types mfcab, mfgrp, mfspl, mfend of the model library): the wall cabinet chosen by the width of the node, the a… |
| `src/blocks/plumbing/manifold.js` | 2366 | Manifold node constructor (water / heating / underfloor): components, layout, ports, checks |
| `src/blocks/plumbing/mixers-models.js` | 75 | Hansgrohe Tecturis basin mixers: the records of the catalogue of basin mixers and the placement of the manufacturer model into the mixer |
| `src/blocks/plumbing/mixers.js` | 1529 | GROHE mixers, shower systems and hygienic showers |
| `src/blocks/plumbing/mount-plates.js` | 581 | The system of the TECE mounting plates for the wall elbows ½″: the plates 720527 (one elbow), 720528 (two, 80 / 150 apart), 721005 (three, reinforced), the kit… |
| `src/blocks/plumbing/pipe-bend.js` | 454 | Bend plan of the PE-Xc (and multilayer) pipes with the turns mode «auto»: every turn is a circular arc of the largest radius that fits, or a 90° elbow where th… |
| `src/blocks/plumbing/pipe-bundles.js` | 337 | Pipes running side by side on one level are fastened by modular (stackable) clips: each pipe sits in its own module, the modules lock into each other along the… |
| `src/blocks/plumbing/pipe-fit.js` | 1742 | TECE press fittings on water pipes made of PE-Xc (PEX) / metal-plastic (16, 20, 25): the model of the manufacturer (type «fit» of the model library) replaces t… |
| `src/blocks/plumbing/pipe-flow.js` | 178 | Путь и направление потока трубы: вся связная сеть той же системы и направление по топологии |
| `src/blocks/plumbing/pipe-frame.js` | 174 | The pipes and the frames of the framed walls: the bodies the pipes and the risers show to the frame (XT.pipe.frameBodies, FIXK[kind].frameBodies — building/wal… |
| `src/blocks/plumbing/pipe-holders.js` | 459 | Holders of water / heating pipes by the material (owner 2026-12-05), in place of the dark generic clips: - PPR: the clip support of PP-R pipes — single (one pi… |
| `src/blocks/plumbing/pipe-inwall.js` | 720 | Water pipes that rise from the floor to a connection point on a wall (a wall outlet, a washing machine tap, a fixture port at the wall) go INSIDE the wall by d… |
| `src/blocks/plumbing/pipe-network.js` | 454 | Pipe network: hydraulics (DIN 1988-300), clamps, sewer checks, tees |
| `src/blocks/plumbing/pipe-wall-pass.js` | 75 | Where a pipe passes a wall: the hole the pipe makes itself (XT.pipe.wallPass → blocks/building/walls/wall-passes.js) |
| `src/blocks/plumbing/pipes.js` | 1818 | Pipes: systems, materials, catalogue fittings, the pipe element type |
| `src/blocks/plumbing/plumb-cat.js` | 87 | Categories of the plumbing fixtures (1 rough-in, 2 sewer, 3 finish, 4 equipment) and the on-screen display switches of them |
| `src/blocks/plumbing/plumb-parts.js` | 540 | Shaped plumbing parts shared by the fixtures: corrugated hose, angle valve with a braided hose, bottle trap, deck and wall mixers (basin / kitchen), a dual flu… |
| `src/blocks/plumbing/riser-sewer.js` | 617 | The sewer riser Ø110 (fixture kind riserK) of the series Poloplast POLO-KAL NG: the riser is assembled of the real parts of the library — the pipes PKEM with s… |
| `src/blocks/plumbing/risers.js` | 665 | Risers with inlet nodes (tees, angle taps) and sewer risers |
| `src/blocks/plumbing/sanitary-lib.js` | 2199 | Sanitary model library: GROHE/TECE installations, WC pans, catalogue editor |
| `src/blocks/plumbing/sewer-fit.js` | 1862 | Standard fittings of the inner sewer (grey PP, socket joints, GOST 32414 / EN 1451; DN32 … DN110): the places where sewer pipes meet (couplings, reducers, elbo… |
| `src/blocks/plumbing/sewer-gen.js` | 918 | Sewer generator: lays the drain pipes from the fixtures of the level to the sewer riser |
| `src/blocks/plumbing/spec-plumbing.js` | 45 | Specification sections of the plumbing block: the simple water collector (only when no manifold unit is modelled — that one has its own specification) and the… |
| `src/blocks/plumbing/tece-modules.js` | 235 | TECEprofil installation modules for wall-hung washbasins / vanity units and for wall mixers |
| `src/blocks/plumbing/ved-plumbing.js` | 109 | Sources of ведомостей of the plumbing block: pipes by system and diameter (water, sewer, heating — the pipe is one type, `pkind` tells the kind) and the sanita… |
| `src/blocks/plumbing/viega-traps.js` | 439 | Viega traps for washing machines and dishwashers |
| `src/blocks/plumbing/wall-valve.js` | 56 | The one truth about the depth of a wall water connection: the finished face of the wall (the structural face + the finish in front of it: tile, panels) is the… |
| `src/blocks/plumbing/water-gen.js` | 624 | Water supply generator: radial lines from the outlets of a water manifold to the cold / hot water connections of the fixtures (one line per fixture connection,… |
| `src/blocks/plumbing/water-outlet.js` | 756 | The wall outlet «Вывод воды» (fixture kind `wout`): the place on a wall where the water pipes come out for a washbasin, a sink, a washing machine, a bidet or a… |

Итого: 56 модулей, 34248 строк.
<!-- auto:end -->

## Инварианты

- Категория прибора хранится в описании вида (`FIXK.<вид>.cat`), не в документе. Показ категорий — состояние вида (`hideState.pred`): не пишется в проект, не попадает на листы и в экспорт; спецификация не зависит от показа.
- Канализация идёт по стенам и никогда не проходит под ванной, поддоном, напольным унитазом или стояком; сквозь стену — только если другого пути нет, с замечанием (ARCHITECTURE, v40; sewer-gen.js).
- Повороты канализации собираются из шагов 45°; поворот 90° в одном колене допускается, только если иначе не вписаться (blocks/plumbing/sewer-gen, заголовок).
- Линия ХВС или ГВС спускается от выхода коллектора к полу, проходит в полу и поднимается к подключению. Через стены — только под прямым углом и где нужно. Уже проложенные линии не пересекаются и не перекрываются (blocks/plumbing/water-gen, заголовок).
- «Вода авто» пересекает каркасную стену между стойками, которые программа не двигает (`stayStuds` блока building); точки приборов не сдвигаются: прибор, порт которого сам стоит на такой стойке, остаётся замечанием. Поворот ближе `wgJog` (2 × 5·D и прямой участок) к другому повороту или концу линии — дорогой (tests 1860).
- Пакет параллельных труб крепится модульными фиксаторами; они заменяют одиночные хомуты на участке перекрытия (blocks/plumbing/pipe-bundles, заголовок).
- Прибор с якорями ХВС, ГВС или канализации из каталога подключает трубы к этим якорям (ARCHITECTURE, v57).
- Тип fix (XT.fix) передаёт работу виду прибора из FIXK: build, panel, spec, ports, action, k3 (ARCHITECTURE, раздел 3).
- Инсталляция с моделью производителя (запись `SANLIB0` с полем `model`, например TECE 9300000): модель ставится по оси выпуска Ø90 унитаза и лицевой плоскости рамы; точки подключения, спецификация и размеры не зависят от того, загружена модель или нет; видна только модель, на любом расстоянии (выбора «Графика», `cfg.gfx` и дальнего LOD нет), процедурная графика — только пока файл загружается и когда он недоступен; **ножки инсталляции стоят на основании — на верху стяжки в месте установки (без стяжки — на плите, `floorAt(p).base`), рама — по высоте генератора (`g.drainZ`)**: части `foot` / `leg` и сечение трубки берутся из `legs` в `model.json` (`buildInstLegs`), зазор больше перекрытия добирается трубкой того же сечения, длина вне хода 0–200 — замечание проверок «ножки инсталляции: нужно N мм, ход 0–200»; у процедурной графики без модели (GROHE) стопы так же стоят на основании; отвод «вниз» берётся из модели, «влево» / «вправо» строит генератор; в проекте только `cfg.inst` (ARCHITECTURE, раздел 5; sanitary-lib.js, `buildInstModel`).
- Встраиваемый набор с моделью производителя (исполнение `smartcontrol-3` набора `grohe-smartbox-sets`: Grohtherm SmartControl, 3 выхода, квадратная накладка + Rapido SmartBox 35600; поле `model` у исполнения): накладная, кнопки, ручка, винты и скрытая часть берутся из модели `grohe-smartcontrol-3` (`buildShsConcealed`, `libModelPut` частями `box`, `plate`, `screws`, `buttons`, `knob`), центр накладной — на оси смесителя `cfg.z`, задняя плоскость — на чистовой поверхности стены (`wallFinishAt` — толщина отделки в этом месте, сдвиг `g.ft`; без отделки — на лицевой плоскости стены); куска стены в модели нет (часть `drop`). Верхний душ, ручной душ, шланг, скрытая подводка — генератор. Скрытая часть: `shsBox` берёт габарит и глубину из записи базы (`embed`), точки ХВС и ГВС — у нижней грани корпуса (`z + bx.lo`), третий выход (`V.out3`) — необязательная точка `opt` с подписью «3-й выход (излив / форсунки)» в конце заглушённого патрубка слева; правило проверок `fix-ports` её не требует. Ниша в стене — `wallOpeningNiches` (блок building) берёт размер из `shsGeo(e).bx`, глубина от конструктивной грани = глубина по модели − отделка; существующее правило `wall-niches` сообщает «корпус глубже стены» и «за корпусом остаётся N мм». Без модели (пока грузится) — упрощённая графика с теми же размерами; точки, нишу и спецификацию это не меняет; ключ 3D (`FIXK.shsys.k3`) включает готовность модели и толщину отделки; в проекте только `cfg.model` и `cfg.v`.
- Коллекторный узел с моделями TECE (`manifold-tece.js`): шкаф `cab: 'cab'` — модель вокруг гребёнок (размер по ширине гребёнок из ряда 500 / 730 / 880 / 1030, дверца снята, `cfg.door = 'closed'` — с дверцей; без модели — прозрачный короб), угловая группа подключения — компонент `tgrp` первым в цепочке ввода (стояк идёт к основанию гайки, плечо вдоль гребёнки), концовки TECE — на выходах ¾″ по Ø трубы и её типу (`outs[].pt`), разветвитель — `outs[].sp` (две точки подключения). Раскладка, точки и спецификация (артикулы TECE) не зависят от загрузки моделей (docs/MODELS.md, карточка «Шкаф / группа / концовки коллектора»).
- Модель по умолчанию для производителя — `SANDEF.<бренд>` (`SANDEF.tece`); `SANDEF.inst` общий для всей программы и не меняется, иначе изменились бы старые проекты без `cfg.inst`.

## Типовые задачи → куда смотреть

- вода по эскизу («Собрать»): фитинги у выводов, зазоры, шаг ниток, держатели → src/blocks/plumbing/asm-water-route.js (`wtrRoute`, `wtrEnds`, `wtrHold`); подбор Ø по расходу → pipe-network.js (`waterDn`, `waterFlow`)
- **крепление канализации: к какой поверхности хомут, куда смотрит гнездо, шпилька, габарит хомута, выключатель «Хомуты»** → src/blocks/plumbing/clamp-fix.js (`clampSurface`, `sewClampGap`, `clampRodRows`, `drawClampRod`, `clampToggle`, настройки `S.x.clamps`), выбор хомутов трубы — `pipeClampFix` / `clampChecks` в pipe-network.js, рисование — `sfitDrawClamps` (sewer-fit.js), стояк — `rkLayout` (`clampFx`) в riser-sewer.js; тесты 796, 797; труба в зазоре облицовки (С625 / С623, нарост) — не «в стене»: хомут к основе за зазором (`gapLinings`, `wallLiningPolys`), тест 1750
- **труба и стена: штроба, каркас ГКЛ, облицовка с зазором (одно правило «pipe-wall», кнопки замечания)** → `pipeWallIssues`, тела труб `pipeFrameBodies`, сдвиг участка `pipeShifted` в pipe-frame.js; подгонка стоек и классификация — building/walls/frame-bodies.js; тесты 1751, 1820–1822, 1825
- **категория вида сантехприбора** (1 закладная, 2 канализация, 3 чистовая, 4 оборудование) → одна строка `cat: N,` в записи вида `FIXK.<вид>` (рядом с `n:`); вид без `cat` считается чистовым (3); `cat` может быть функцией элемента. Читает `plumbCat(e)`, показ по категориям — `plumbShowSet` (src/blocks/plumbing/plumb-cat.js); разделы спецификации «Сантехника: …» строит `XT.fix.spec` по `PLUMB_CATS[cat].sec`; тесты 600, 601
- каталог конструктора коллектора по категориям (12 категорий владельца, производитель — метка и фильтр, артикул не в названии) → src/blocks/plumbing/manifold-parts.js (`MP_CATS`, `mpCatOf`, `mpCatalog`), рисует аккордеон `mfeCatalogHTML` (manifold-ed.js); новая деталь получает категорию в `MP_CAT_OF`; тесты 760, 763
- интерфейс конструктора (вкладки «Конструктор / Схема» `mfModeBar`, одна панель команд, меню «⋮» `mfeMenu`, секции свойств `mfeSec`) → src/blocks/plumbing/manifold-ed.js (`mfeRender`), стили — секция «07 collector constructor» в src/styles/zz-windows-engineering.css; тесты 208, 272, 763
- выходная графика узла на листе (изометрия, «Сборка» / «С выносом», выноски и таблица позиций) → модель и состав позиций — src/blocks/plumbing/manifold-iso.js (`mfIsoModel`), рисунок — src/blocks/views/mf-iso.js (`mfIsoDrawing`), хуки `mfIsoState.build` и `manifoldState.toSheet` ставит boot.js; тесты 761, 762
- профиль TECEprofil и уголки 9010002 в усилении инсталляции и модулях → src/blocks/plumbing/sanitary-lib.js (`buildInstReinf`, `instReinfPieces`), src/blocks/plumbing/tece-modules.js (`build`, `teceParts`); строки спецификации — `profileSpecRows` (src/core/profile.js)
- угловой фитинг у входа бачка инсталляции (порт с `dir`: резьбовой уголок без креплений TECE 768016/768020/768025 (`elbowf`, внутренняя резьба на наружную резьбу входа) на PEX и металлопластике; настенный 7685xx с ушами только у порта на стене, угольник PPR с резьбой `fitPortStub` на PPR) → src/blocks/plumbing/pipe-fit.js (`fitSites` — конец у порта, `fitLiftEnd` — конец над портом по плану, но ниже по высоте: уголок на высоте порта, `fitInWallEnd` — уголок на реальном конце трубы при подъёме в стене, `fitPortIssues` — замечание «Подвод к бачку без углового фитинга»); вертикальный подъём к порту при щелчке по порту рисует команда ТРУБА (`mkPipe`, `riseToPort`); подъём в стене — `pwRuns` (pipe-inwall.js); тесты 700–703
- **датчики протечки Neptun** (зона контроля, обрезка стенами, трасса кабеля в гофре Ø16 в стяжке, подъём к модулю, спецификация, проверки «leak-sensors», показ «Зоны протечек») → src/blocks/plumbing/leak-sensors.js (`FIXK.leaksens`, `leakZone`, `leakRoute`, `leakParts`, `leakModule`, `leakZonesSet`; рисование зоны и трассы — хук `draw2` вида, ручки ручной трассы — `grips`/`map`); радиус по умолчанию `LEAK.R_DEF` — допущение, не паспорт; тесты 892, 893
- трубы, системы и материалы → src/blocks/plumbing/pipes
- повороты 90° труб водоснабжения (уголок TECE вместо изгиба, свойство `turns`) → src/blocks/plumbing/pipe-fit.js (`fitTurns`, `fitTurnJob`, `fitBends`), использование — `pipeModules` / `pipePath3Base` в pipes.js; тесты 230, 231
- повороты PE-Xc дугой (режим `turns: 'auto'`, радиус не меньше 5·D / 8·D, концентрические радиусы пакета, одиночная труба — наибольший радиус, уголок только где дуга не помещается) → src/blocks/plumbing/pipe-bend.js (`bendPlan` — план всего документа на версию, `BEND_K` — таблица радиусов, `bendKey`), потребители — `pipeModules` (вершина `arc`, `save`, `tight`), `pipeBendLen`, `fitTurns` / `fitTurnJob` (уголок только по плану), `roundPath(…, circ)` (src/core/mesh.js); тесты 640, 641
- приборы и их виды → src/blocks/plumbing/fixtures, src/blocks/plumbing/mixers, src/blocks/plumbing/baths
- стиральная и сушильная машина, колонна, сушильный шкаф (базовая графика без бренда из библиотеки, подвод ХВС / ХВС + ГВС, слив конденсата) → src/blocks/plumbing/appliances.js (`FIXK.washer`, `FIXK.drycab`, `wmPut`, `wmRec`); модели — `models/src/plumbing/{wmach,dmach,dcab}`, их собирает `tools/w5-gen.js`
- подводы и слив стиральной / сушильной машины и сушильного шкафа — сбоку от корпуса, не за ним (свойство `cfg.sup` «авто / слева / справа / над машиной», сторона по свободной стене) → src/blocks/plumbing/appliances.js (`wmSpots` — точки, `wmSides` — сторона, `wmShort` — шланг не дотягивается, `wmBehind` — точка в проекции корпуса; проверка `fix-wm-access` в checks-plumbing.js; кнопка «+ Вывод со стены» — `woutAddFor` в water-outlet.js); тесты 660, 661
- подъём трубы к точке на стене внутри стены (штроба в газобетоне / кирпиче / монолите, полость и закладная в каркасной стене ГКЛ, вырез в листе, свойство трубы `wl` «Прокладка у стены», `wlb` «Закладная») → src/blocks/plumbing/pipe-inwall.js (`pwRuns` — подъёмы и стена, `pwPath` — 3D-путь, `pwBuild3` — гофра, штроба, ниша, закладная, вырез, `pwDraw` — план, `pwSpec`, `pwIssues`); хуки в pipes.js: `pipePath3`, `XT.pipe.build3` / `spec` / `k3` / панель, `drawPipePlan`; проверки — правило `pipe` в checks-plumbing.js; тесты 680, 681
- шланги стиральной / сушильной машины и сушильного шкафа (заливной — резиновый Ø12 с гайками, сливной — гофра Ø22 с U-крюком; путь строит решатель: радиус изгиба заливного ≈ 50 мм, гофры ≈ 40 мм, провисание по длине шланга, не сквозь корпус, стену, пол и друг друга — зазор между осями r₁ + r₂ + 5 мм) → src/blocks/plumbing/hose-solver.js (`hsSolve`, проверки `hsMinRadius`, `hsClearance`, `hsPenetration`), сборка данных и рисунок — appliances.js (`wmHoses`, `wmBuildConn`), общие детали — plumb-parts.js (`hoseSweep`, `uHook`, `gofra`, `sagHose` для смесителей); строки спецификации — `FIXK.washer.spec`; тесты 680, 681, 720, 721
- глубина настенного подключения воды (угловой вентиль Schell — розетка на чистовой поверхности стены, барашек снаружи; настенный уголок и планка утоплены на `WV_ELB` = 27 мм за ней; порт вывода воды и крана машины стоит на чистовой поверхности, отделка стены учитывается) → src/blocks/plumbing/wall-valve.js (`wvFace`, `wvValve`, `wvOut`, `WV_ELB`), потребители — water-outlet.js (`woutGeo`, `woutElbow`, `woutValve`, `woutValveFor` — вентиль вывода, к которому идут шланги машины), appliances.js (`wmBuildConn`, `FIXK.washer.ports`), pipe-inwall.js (`pwRuns`: ось подъёма к выводу = ось уголка) и pipe-fit.js (`fitPortEnd`: уголок и пресс-втулка — на конце трубы в стене); тесты 720, 721
- коллектор: узел и его 3D-конструктор → src/blocks/plumbing/manifold (раскладка старого узла, сборка 3D), manifold-parts (детали версии 2: виды, порты, раскладка, спецификация, проверки), manifold-ops (миграция, шаблон, перенос / соединение / удаление), manifold-ed (окно: каталог, команды, свойства), manifold-scheme (схема), manifold-3d (камера и GL); тесты 206–209; вкладка «Коллектор» стоит в окне «Инженерные системы» (src/ui/mep-dialog.js), 3D-область, HUD и поле динамического ввода `#mf3dynw` — на переменных тем (src/styles/zz-windows-engineering.css)
- модели TECE в коллекторном узле (шкаф, группа, разветвитель, концовки) → src/blocks/plumbing/manifold-tece.js; места в узле — `mfLay` (outs: `cv`, `sp`, `E2`; inlet: `tgrp`), `mfBuild` (вид `out`, шкаф), `mfItems`; тесты 204, 205
- шкаф и группа TECE узла любого формата, люк у закрытого узла → `mfCabOf`, `mfInletGroups` (manifold.js), хук `XT.fix.hasCabinet`; клавиши 3D-конструктора — `mfeDocKey` / `mfeKey`, числа — `mfeParseNums` (manifold-ed.js); отступ и смещение гребёнок узла в шкафу — `MF_CAB_DY`, `MF_CAB_STAG`; тесты 270–272
- детали TECE со своими портами в свободной сборке коллектора (гребёнки отопления 712xxx / 340xxx и универсальные 8730006/7, шаровые краны 133000xx, воздухоотводчик 13300051) → семейство `tmod` в manifold-parts.js (`mpKinds` виды `tcomb` / `tball` / `tair`, `mpPorts` — порты из записи модели по рамке детали, `mpPartItems`, `mpSpec`), рисунок — `mfPutMod` (manifold-tece.js); новый артикул → `tools/gen-tece-w3.js`, карточка «Гребёнки, краны и воздухоотводчик TECE» в docs/MODELS.md; тесты 580, 581, 583
- трап и душевой канал TECE (TECEdrainline, TECEdrainprofile, TECEdrainpoint S: канал / профиль / решётка + основа + сифон + опоры) → src/blocks/plumbing/drain-tece.js (`tdSet` — набор по записям, `tdPort`, `tdPlan`, `tdBuild`, `tdSpec`), прибор `FIXK.fdrain` и высота `drainH` — drains.js; новый артикул → `tools/gen-tece-w3.js`, карточка «Трап и душевой канал TECE» в docs/MODELS.md; тесты 580, 582, 584
- канализация (автогенератор) → src/blocks/plumbing/sewer-gen
- стандартные элементы канализации (трубы по длинам, отводы, тройники 45° / 87,5°, крестовины, переходы, муфты, заглушки, ревизии; свойства `sturn`, `slen`, `endfit`, `comp`) → src/blocks/plumbing/sewer-fit.js (`sfitSites`, `sfitClassify`, `sfitPieces`, `sfitRows`, `sfitChecks`, `sfitDraw3`, `sfitDrawPlan`), использование — `pipeModules` / `build3` / `spec` в pipes.js; карточка в docs/MODELS.md; тесты 560, 561
- подводка воды (автогенератор) → src/blocks/plumbing/water-gen (`wgGrid` — цена клеток, `wgSearch` — A*, `wgStuds` — стойки каркаса, `wgDejog` — короткие уступы; цены `WG_STUD`, `WG_ON`, `WG_TIGHT`)
- хомуты, гидравлика, стояки, пересечения труб → src/blocks/plumbing/pipe-network, src/blocks/plumbing/risers, src/blocks/plumbing/crossings
- инсталляции и унитазы (справочник `SANLIB0`, `instGeo`, `instPorts`, `buildInst`, панель) → src/blocks/plumbing/sanitary-lib
- встраиваемый набор с моделью производителя (накладная + скрытая часть) → поле `model` у исполнения набора в `mixers.js` (`grohe-smartbox-sets`), `shsBox` / `buildShsConcealed` / `shsPorts`, отделка — `wallFinishAt` (sanitary-lib.js); тест `tests/regression/196-model-smartcontrol.test.js`
- вывод воды со стены (планка, отдельные уголки, модуль TECEprofil, выпуск К1, угловые вентили Schell), проверка «прибор взял вывод» → src/blocks/plumbing/water-outlet.js (`FIXK.wout`, `woutGeo`, `woutFeeds`, `woutAddFor`); уголок с резьбой на конце трубы у порта с направлением `dir` → `fitPortElbow` (pipe-fit.js); данные моделей — `tools/tece-w1-gen.js`; тесты 540, 541
- модель производителя у изделия сантехники → записать `model` в справочнике, построить `buildInstModel` по образцу; **добавить модель инсталляции → описать `legs` (foot / leg, сечение трубки, ход) в `model.json`, ножки строит общий `buildInstLegs`**; файлы и `model.json` — в `models/src/…` (src/blocks/catalog/BLOCK.md, «Добавить модель производителя»)
- фитинги труб из библиотеки моделей (тройник, уголок, муфта, переход, пресс-втулка, настенный уголок, евроконус, фиксатор поворота) → src/blocks/plumbing/pipe-fit (`fitPlan` в `pipes.js` `build3`, `fitOwnedRows` в `pipeFittingsBase`, `fitModuleOutlets` в `tece-modules.js`, `fitFloorTop` через `mb.fixTop` у вывода из пола); новый артикул → `tools/tece-fit-gen.js`, карточка «Фитинг трубопровода» в docs/MODELS.md; тесты 200, 201
- куда течёт вода по выделенной трубе, какая сеть системы → src/blocks/plumbing/pipe-flow (`pipeFlowPath`; общий обход — flowSolve блока routing)

## Тесты

`npm test -- plumbing` — тестов в блоке по tests/blocks.json: 25.
- Угловой фитинг у порта прибора: `dir` порта берётся из `FIX_PORT_DIR[kind]` (fixtures.js); трубу под углом к такому порту обрабатывает `fitPortElbow`/`fitPortStub` (pipe-fit.js). Новому прибору с водяным входом добавь запись в `FIX_PORT_DIR`.
