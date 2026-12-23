# Блок mep — MEP-режим

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.sim` | — | — |
| `S.x.mepSk` | — | — |

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/mep/index.js` (77 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (53 из 130) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `mepmAlignChain` | `src/blocks/mep/mepm-align.js` | shell (1) |
| `mepmAlignPlan` | `src/blocks/mep/mepm-align.js` | — |
| `MEPM` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmAsm` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmInsert` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmLenKeep` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmLockGuard` | `src/blocks/mep/mepm-core.js` | — |
| `mepmPartInfo` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmPorts` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmRun` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmSetSlope` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmStartAt` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmSys` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmTurn` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `mepmXPorts` | `src/blocks/mep/mepm-core.js` | shell (1) |
| `MEPC` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `MEPED` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmAlign` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmAlignApply` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmArm` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmCmd` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmCtxItems` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmCtxRun` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmLineTool` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartHold` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartLen` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartLock` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartSlope` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartSwap` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPartTurn` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmPlane` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmRefresh` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmRiserAt` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmRiserSpan` | `src/blocks/mep/mepm-ed.js` | shell (1) |
| `mepmLevelLinks` | `src/blocks/mep/mepm-levels.js` | shell (1) |
| `initMepMode` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmCanOpen` | `src/blocks/mep/mepm-mode.js` | shell (2) |
| `mepmEnter` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmEnterFor` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmExit` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmFromAuto` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmScope` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmShow` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmSystem` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `mepmVariant` | `src/blocks/mep/mepm-mode.js` | shell (1) |
| `skAddLine` | `src/blocks/mep/mepm-sketch.js` | shell (1) |
| `skAt` | `src/blocks/mep/mepm-sketch.js` | shell (1) |
| `skHas` | `src/blocks/mep/mepm-sketch.js` | — |
| `skMove` | `src/blocks/mep/mepm-sketch.js` | shell (1) |
| `skOf` | `src/blocks/mep/mepm-sketch.js` | shell (1) |
| `skP` | `src/blocks/mep/mepm-sketch.js` | — |
| `skPorts` | `src/blocks/mep/mepm-sketch.js` | shell (1) |
| `skBuild` | `src/blocks/mep/mepm-sketch-build.js` | shell (1) |
| `skCommit` | `src/blocks/mep/mepm-sketch-build.js` | — |
| `skSolve` | `src/blocks/mep/mepm-sketch-build.js` | shell (1) |
| `MSK` | `src/blocks/mep/mepm-sketch-ed.js` | shell (1) |
| `skCmd` | `src/blocks/mep/mepm-sketch-ed.js` | shell (1) |
| `skSelect` | `src/blocks/mep/mepm-sketch-ed.js` | shell (1) |
| `mepmAxisT` | `src/blocks/mep/mepm-view.js` | — |
| `mepmDraw` | `src/blocks/mep/mepm-view.js` | — |
| `mepmPickAt` | `src/blocks/mep/mepm-view.js` | — |
| `mepmProjW` | `src/blocks/mep/mepm-view.js` | shell (1) |
| `mepmRayW` | `src/blocks/mep/mepm-view.js` | — |
| `mepmRect` | `src/blocks/mep/mepm-view.js` | — |
| `mepmW` | `src/blocks/mep/mepm-view.js` | shell (1) |
| `MEPV` | `src/blocks/mep/mepm-view.js` | shell (1) |
| `mepsimNet` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `mepsimScn` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `mepsimScnDo` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `simHyd` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `SIMK` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `simSolve` | `src/blocks/mep/mepsim-core.js` | shell (1) |
| `mepsimOpen` | `src/blocks/mep/mepsim-ui.js` | shell (1) |
| `MEPSIM` | `src/blocks/mep/mepsim-view.js` | shell (1) |
| `mepsimRate` | `src/blocks/mep/mepsim-view.js` | shell (1) |
| `mepsimRun` | `src/blocks/mep/mepsim-view.js` | shell (1) |
| `mepsimStop` | `src/blocks/mep/mepsim-view.js` | shell (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view3d, routing, building, assembly. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 7 / 8 | ок |
| kernel | 0 | 3 / 4 | ок |
| model | 1 | 10 / 46 | ок |
| assembly | 2 | 12 / 84 | ок |
| commands | 2 | 2 / 2 | ок |
| routing | 2 | 3 / 3 | ок |
| uikit | 2 | 6 / 9 | ок |
| view3d | 2 | 7 / 25 | ок |
| building | 3a | 10 / 26 | ок |

## Нарушения границ

Нарушений границ нет (`node tools/boundaries.js`).

## События

Излучает: `mep:mode`.

Слушает: `mep:open`, `level:copy`, `level:del`.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/mep/index.js` | 58 | Публичный API блока mep; генерируется tools/imports.js — не править вручную |
| `src/blocks/mep/mepm-align.js` | 885 | «Выставить» of the MEP mode (TASK-mal1): two ports are brought together by the parts that are already there — the program sets the lengths of the pipes, the tu… |
| `src/blocks/mep/mepm-core.js` | 522 | The state of the MEP mode and its operations over the assembly being edited (no DOM, no 3D): the mode is a state of the main 3D scene, not a part of the docume… |
| `src/blocks/mep/mepm-ed.js` | 1664 | The editor of the MEP mode: the common editor of an assembly (blocks/assembly/asm-ed.js — the same one the constructor of the collector works on) over the adap… |
| `src/blocks/mep/mepm-levels.js` | 185 | An assembly through the slab: a riser drawn by a vertical line leaves its level, and the assembly of the neighbouring level goes on from its end |
| `src/blocks/mep/mepm-mode.js` | 569 | The MEP mode as a state of the main 3D scene: the entry (the command «МЕП», «Открыть в MEP» of an assembly, «Собрать отсюда» of a fixture or a riser) and the e… |
| `src/blocks/mep/mepm-sketch-build.js` | 510 | «Собрать»: the sketch of a route (mepm-sketch.js) becomes an assembly of the series |
| `src/blocks/mep/mepm-sketch-ed.js` | 810 | The tool «Эскиз» of the MEP mode: a route drawn by clicks in 3D as a thin line of the colour of the system, its picture over the scene, the editing of a drawn… |
| `src/blocks/mep/mepm-sketch.js` | 212 | The sketch of a route of the MEP mode as data of the project: thin lines drawn by hand in 3D that say where a pipe goes; «Собрать» (mepm-sketch-build.js) makes… |
| `src/blocks/mep/mepm-ui.js` | 1060 | The panels of the MEP mode over the main 3D window (TASK-mui1 — the simple layout): one compact row of the mode at the top (the switch «Архитектура / MEP», the… |
| `src/blocks/mep/mepm-view.js` | 679 | The view of the MEP mode in the main 3D scene (three.js): the projection of a point and the ray of the cursor in the axes of the assembly being edited, the par… |
| `src/blocks/mep/mepm-widen.js` | 150 | «Заменить на Ø50» of the simulation of the sewer: the branch of an outlet that runs full in a pipe of the own diameter of the outlet (a bath DN40) is laid agai… |
| `src/blocks/mep/mepsim-core.js` | 1191 | The calculation of the simulation of a gravity sewer of the MEP mode (no DOM, no 3D) |
| `src/blocks/mep/mepsim-ui.js` | 474 | The panel of the simulation of the MEP mode: the button «Симуляция» of the bar of the mode, the scenario (the fixtures docked with the assemblies, the switch «… |
| `src/blocks/mep/mepsim-view.js` | 112 | The simulation of the MEP mode in the 3D scene: the state of the run (MEPSIM — not a part of the document), the start and the stop, the picture of the result —… |

Итого: 15 модулей, 9081 строк.
<!-- auto:end -->

## Назначение

Среда MEP-режима (этап 2 проекта `work/mep/MEP-design.md`, решения владельца — «База знаний Контур/00 Правила владельца/MEP-режим и симуляции — правило владельца.md»): режим «Инженерия (MEP)» — состояние основной 3D-сцены, в котором система собирается вручную из деталей серии по портам. Блок даёт вход и выход, показ и отсечение, палитру серии, настройки детали, команды сборки поверх общего редактора `asmEditor` (блок `assembly` — тот же редактор, на котором работает конструктор коллектора), крепления вручную, переключение вариантов «авто / вручную» и «Открыть автотрассу в MEP». После выхода система — один объект проекта «Сборка» (`asm`).

## Инварианты

- Состояние режима (`MEPM`) в документ не пишется; каждое действие — один шаг отмены документа (`asmDo`, `asmAdd`, `asmVariantSet`). Отказанная операция шага отмены не оставляет (сначала проба на копии — `mepmOp`).
- Блок не знает серий и дисциплин: палитра, семейство замены, поток, наименьший уклон, крепления, порты приборов, автотрасса спрашиваются у записи системы `asmSys(id)` (поставщик — модуль дисциплины, сейчас `plumbing/asm-sewer.js` и `plumbing/asm-sewer-mep.js`).
- В режиме автотрассировка не работает: генераторы спрашивают `asmAutoBlock`, тот — хук `uiHooks.mepOn`.
- 3D-сцену блок не перестраивает сам: показ — хук `uiHooks.v3Look`, отсечение — `uiHooks.v3Clip`, указатель — `uiHooks.v3Tap` / `v3Hover` / `v3Dbl` (`view3d`); вне режима хуки ничего не делают.
- Эскиз трассы — данные `S.x.mepSk[этаж][система]`, не элемент документа. «Собрать» — один шаг отмены; деталь, изменённая вручную (`part.man`) или закреплённая (`part.lock`), пересборкой не меняется.
- На телефоне (`data-form="phone"`) режим только для просмотра: палитра, команды и поля не строятся, операции ничего не меняют (`MEPM.ro`).
- Числа сборки (шаг креплений, наименьший уклон) — только из записи системы, у которой они взяты из источника. Числа норм симуляции канализации стоят в одной таблице `SIMK` (`mepsim-core.js`), каждое — с источником (документ, пункт, таблица) из базы знаний; чего нормы не дают, не подставляется — результат помечается «нет данных нормы» (`res.missing`), допущения перечислены в `res.assumed`.
- Симуляция запускается только вручную (`mepsimRun` по кнопке панели); результат (`MEPSIM.res`) — наложение, в документ не пишется; в документе только сценарии (`S.x.sim`, запись — `mepsimScnDo`, один шаг отмены). В режиме «только просмотр» сценарии живут в памяти сеанса, документ не меняется.
- Расчёт (`simSolve` и функции `sim*`) — чистый: без DOM, 3D и документа; виды приборов и внутренние диаметры серии даёт запись системы `asmSys(id).sim` (блок дисциплины).

## Типовые задачи → куда смотреть

| Задача | Где |
|---|---|
| Вход / выход, что показано, отсечение, клавиши режима | `mepm-mode.js`: `mepmEnter`, `mepmExit`, `mepmShow`, `mepmScope`, `mepmKey`, хуки `uiHooks.v3Look` / `v3Clip` / `v3Tap` |
| Новая команда режима | `mepm-ed.js`: таблица `tools` адаптера `MEP_VIEW` (`MEP_INS`, `MEP_LINE`, `MEP_CLAMP`), `mepmCmd` |
| Выбор порта новой детали, причина отказа стыка | `mepm-core.js`: `mepmFit`, `mepmInsert`, `mepmStartAt` |
| Уклон, поворот, удаление с креплениями | `mepm-core.js`: `mepmSetSlope`, `mepmTurn`, `mepmAnchor`, `mepmDelete` |
| Что нарисовано поверх 3D (порты, призрак, подсветка) | `mepm-view.js`: `mepmOverlay`, выбор детали — `mepmPickAt` |
| Палитра, панель детали, панель сборки | `mepm-ui.js`: `palHTML`, `partHTML`, `asmHTML` |
| Варианты «авто / вручную», «Открыть автотрассу в MEP» | `mepm-mode.js`: `mepmVariant`, `mepmFromAuto`; данные — `assembly/asm-variants.js` |
| Эскиз трассы: рисование, привязки, перетаскивание | `mepm-sketch-ed.js`: `MEP_SKETCH`, `skSnap`, `skDragOn`; операции над данными — `mepm-sketch.js` |
| «Собрать», пересборка, итоги и причины | `mepm-sketch-build.js`: `skGraph`, `skSolve`, `skBuild`, `skBuildAsync` (порциями); карточка — `mepm-ui.js` `mepmSkHTML`; решатель — `assembly/asm-route.js` |
| Вода по эскизу: источник линии, пара ХВС + ГВС, нитка ГВС рядом с ХВС | `mepm-sketch-pair.js`: `pressPort`, `pressRoots`, `pairTwins`, `pairWay`, `pairSystems`; выбор «Пара», Ø и повороты — `skCmd` (`skpair`, `skdn`, `skturns`) |
| Трубы сборки видны сквозь конструкции, подписи в 3D | `mepm-view.js`: `mepmXray`, `mepmLabels` (не длиннее 40 знаков, не под панелями, не друг на друге) |
| Ванна Ø50: выбор в карточке, «Заменить на Ø50» в симуляции | `mepm-sketch-build.js` `dnNotes`; `mepm-widen.js` `mepmNarrow`, `mepmWiden`; какой выпуск расширять — `route.wider` системы |
| Симуляция канализации: формула, таблица нормы, новая ошибка | `mepsim-core.js`: `SIMK` (числа с источниками), `simHyd` / `simVel` (наполнение и скорость), `simNormFlow`, `simRiserCap`, `simSolve` (сеть, расходы, ошибки `errs`), `mepsimNet` (сеть из сборок) |
| Симуляция: что нарисовано в 3D, скорость, пауза | `mepsim-view.js`: `mepsimRun`, `mepsimPicture`, `mepsimRate`, `mepsimStop`; слой воды — `view3d/flow-fx.js` `flowFxSim`, `flowFxSimRate` |
| Симуляция: панель, сценарии, «запустить отсюда» | `mepsim-ui.js`: `mepsimHTML`, `mepsimBind`, `mepsimOpen`; сценарии — `mepsimStore`, `mepsimScn`, `mepsimScnDo`, `mepsimScnAdd` (`mepsim-core.js`) |
| Какой строке таблицы А.1 соответствует прибор, внутренний диаметр трубы серии | блок дисциплины: `plumbing/asm-sewer-sim.js` (`PK_SIM`: `fix`, `di`) |
| Новая система (вода, отопление, воздух, электрика) | блок дисциплины: `asmSystem(id, { palette, fams, family, flow, slopeMin, checks, xport, clampAt, clampOffer, settle, fromAuto … })` по образцу `plumbing/asm-sewer.js` |

## Тесты

`1540-mep-core-sewer`, `1541-mep-variants-auto`, `1542-asm-editor-common` (общий редактор), `1560-mep-mode-browser` (сценарий мышью и клавиатурой), `1561-mep-phone-view-browser`. Эскиз и «Собрать»: `1845-sk1-build-rebuild`, `1846-sk1-sketch-data`, `1847-sk1-bath-dn50`, `1848-sk1-sketch-browser`; решатель на случайных эскизах — `1842`–`1844`. Симуляция канализации: `1600-mepsim-hydraulics` (формулы против ручного расчёта и таблиц СП 40-107), `1601-mepsim-design-flow` (одновременность, стояки), `1602-mepsim-network` (расходы, «запустить отсюда», каждая ошибка), `1603-mepsim-project` (сеть из сборки, сценарии в проекте), `1610-mepsim-browser` (кадры), `1611-mepsim-phone-browser`.

- **Правка стояка (re1)** — `mepm-riser.js` (щелчок, поворот, перенос, высоты, ветки за стояком, ручки), `mepm-riser-ui.js` (карточка и панель). Параметры стояка меняет владелец: `asmSys(sys).riser` из `plumbing/asm-riser-edit.js`; тесты 1870, 1871; хук `re1-riser-edit`.
