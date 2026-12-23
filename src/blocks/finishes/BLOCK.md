# Блок finishes — Отделка

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, building.

## Назначение

Отделка стен: сплошные стороны и зоны, панели, площади и кромки (blocks/finishes/finishing); путь отделки — развёрнутая полоса по грани стены (finish-path.js); плитка и её раскладка (tiles.js, layout-cut.js, layout-view.js).

Покрытие пола (floor-cover.js), края потолков и стыки (ceiling-edges.js), плинтусы, карнизы и теневые зазоры (trims.js).

Молдинги — профиль по геометрии на грани стены (blocks/finishes/moldings, molding-editor.js); шторы (curtains.js) и зеркала (mirrors.js). Карниз в нише и в натяжном потолке вырезает нишу из потолков и даёт ей обрамление (см. инварианты). Блок зависит от building.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.profiles` | shell 7, building 4 | — |
| `S.x.brush` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `trim` | io 1, model 1, shell 1, views 1 |
| `molding` | views 2, io 1 |
| `curtain` | io 1 |
| `mirror` | io 1 |

## Публичный API

Точка входа блока — `src/blocks/finishes/index.js` (58 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (55 из 113) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `CEIL_CORN` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `CEIL_CORN_IN` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilBoards` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilBoardsMesh` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilCornerCfg` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilCorners` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilGroup` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilJointLen` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `ceilShadowGaps` | `src/blocks/finishes/ceiling-edges.js` | building (1) |
| `curtainAtWindow` | `src/blocks/finishes/curtains.js` | samples (3) |
| `EVR_PROFILES` | `src/blocks/finishes/evroplast.js` | shell (1) |
| `evrFind` | `src/blocks/finishes/evroplast.js` | shell (1) |
| `evrInfoHtml` | `src/blocks/finishes/evroplast.js` | shell (1) |
| `evrThumb` | `src/blocks/finishes/evroplast.js` | shell (1) |
| `FG_PROFILES` | `src/blocks/finishes/fergipps.js` | shell (2) |
| `fgFind` | `src/blocks/finishes/fergipps.js` | shell (1) |
| `fgInfoHtml` | `src/blocks/finishes/fergipps.js` | shell (1) |
| `fgSheetSvg` | `src/blocks/finishes/fergipps.js` | shell (1) |
| `fgThumb` | `src/blocks/finishes/fergipps.js` | shell (1) |
| `facePath` | `src/blocks/finishes/finish-path.js` | shell (1) |
| `bindZones` | `src/blocks/finishes/finishing.js` | shell (1) |
| `drawZonesPlan` | `src/blocks/finishes/finishing.js` | view2d (1) |
| `FACE_BLOCKERS` | `src/blocks/finishes/finishing.js` | plumbing (1) |
| `faceFinishAt` | `src/blocks/finishes/finishing.js` | plumbing (2), furniture (1) |
| `FINM` | `src/blocks/finishes/finishing.js` | furniture (2), building (1), plumbing (1) |
| `mkFinish` | `src/blocks/finishes/finishing.js` | commands (1) |
| `sideObstacles` | `src/blocks/finishes/finishing.js` | plumbing (1) |
| `wallSideAt` | `src/blocks/finishes/finishing.js` | building (1) |
| `withZones` | `src/blocks/finishes/finishing.js` | building (1), views (1) |
| `zoneCalc` | `src/blocks/finishes/finishing.js` | building (1), furniture (1) |
| `zoneRects` | `src/blocks/finishes/finishing.js` | building (1) |
| `zonesPanel` | `src/blocks/finishes/finishing.js` | shell (1) |
| `COVER_MAT` | `src/blocks/finishes/floor-cover.js` | building (1), heating (1) |
| `coverCfg` | `src/blocks/finishes/floor-cover.js` | building (1), heating (1), routing (1) |
| `coverChecks` | `src/blocks/finishes/floor-cover.js` | building (1) |
| `coverMesh` | `src/blocks/finishes/floor-cover.js` | building (1) |
| `coverPanel` | `src/blocks/finishes/floor-cover.js` | building (1) |
| `coverSpec` | `src/blocks/finishes/floor-cover.js` | building (1) |
| `drawCover` | `src/blocks/finishes/floor-cover.js` | building (1) |
| `initLayoutView` | `src/blocks/finishes/layout-view.js` | shell (1) |
| `MRPRE` | `src/blocks/finishes/mirrors.js` | samples (3) |
| `mlFacing` | `src/blocks/finishes/molding-editor.js` | views (1) |
| `mlSheetDims` | `src/blocks/finishes/molding-editor.js` | views (1) |
| `openMoldingEditor` | `src/blocks/finishes/molding-editor.js` | shell (1) |
| `moldingAt` | `src/blocks/finishes/moldings.js` | samples (2) |
| `profilesPush` | `src/blocks/finishes/profiles-api.js` | shell (1) |
| `profilesSet` | `src/blocks/finishes/profiles-api.js` | samples (1), shell (1) |
| `isTileK` | `src/blocks/finishes/tiles.js` | building (1), plumbing (1) |
| `tileCfg` | `src/blocks/finishes/tiles.js` | building (1), plumbing (1) |
| `TILEF` | `src/blocks/finishes/tiles.js` | plumbing (1) |
| `tileGlue` | `src/blocks/finishes/tiles.js` | plumbing (1) |
| `tileGrout` | `src/blocks/finishes/tiles.js` | plumbing (1) |
| `tileLayout` | `src/blocks/finishes/tiles.js` | plumbing (1) |
| `trimChain` | `src/blocks/finishes/trims.js` | commands (1) |
| `TRIMK` | `src/blocks/finishes/trims.js` | commands (1), furniture (1) |
| `trimProfiles` | `src/blocks/finishes/trims.js` | building (1) |
| `trimWallAdd` | `src/blocks/finishes/trims.js` | commands (1), shell (1) |
| `trimWallPath` | `src/blocks/finishes/trims.js` | shell (1) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, commands, view2d, view3d, building, spec, checks. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 14 / 101 | ок |
| kernel | 0 | 7 / 13 | ок |
| model | 1 | 15 / 63 | ок |
| catalog | 2 | 1 / 1 | мимо depends |
| checks | 2 | 1 / 1 | ок |
| commands | 2 | 6 / 10 | ок |
| routing | 2 | 3 / 3 | мимо depends |
| spec | 2 | 2 / 3 | ок |
| uikit | 2 | 11 / 30 | ок |
| view2d | 2 | 7 / 16 | ок |
| view3d | 2 | 5 / 9 | ок |
| building | 3a | 16 / 77 | ок |
| electrical | 3b | 2 / 2 | мимо depends, между 3b |
| plumbing | 3b | 1 / 1 | мимо depends, между 3b |
| shell | 4 | 2 / 2 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 9 / 9 | 17 / 51 |
| layer | импорт из более высокого слоя | 2 / 2 | 10 / 30 |
| 3b | импорт между блоками слоя 3b | 3 / 3 | 7 / 21 |
| type | проверка чужого типа | 14 / 16 | 8 / 9 |
| cycle | обратные рёбра циклов | 4 / 4 | 17 / 51 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/finishes/ceiling-edges.js` | 385 | What lies along the edges of a ceiling, and what follows from it: - corners of the outline: rounded, chamfered or notched (a quarter-circle cut out of an outer… |
| `src/blocks/finishes/checks-finishes.js` | 216 | Checks of the finishes block (docs/validation.js runs them): tile layouts with narrow cuts, flush panels (chase, depth) in the wall zones, mirrors, curtain nic… |
| `src/blocks/finishes/curtains.js` | 971 | Curtain rails: hidden in a ceiling niche (plasterboard) or in a stretch ceiling, ceiling plastic or aluminium rails, wall rods on brackets, wall profile rails,… |
| `src/blocks/finishes/evroplast-db.js` | 20 | Сечения карнизов, плинтусов и молдингов Европласт (162 артикулов): генерируется tools/evroplast-profiles.js из DXF (models/inbox/evroplast) и models/src/interi… |
| `src/blocks/finishes/evroplast.js` | 205 | Library of cornice, plinth and molding sections of Evroplast (from DXF, tools/evroplast-profiles.js): read-only profiles of the kind «trim» that are not stored… |
| `src/blocks/finishes/fergipps-db.js` | 11 | Сечения профилей Fergipps / Interior Center (30): генерируется tools/fergipps-profiles.js по чертежам карточек каталога (https://interior-center.kz/tenevoy_pro… |
| `src/blocks/finishes/fergipps.js` | 365 | Library of the aluminium profiles Fergipps / Interior Center (shadow gaps of a ceiling, hidden and micro plinths, joint profiles, curtain rails, light lines, a… |
| `src/blocks/finishes/finish-path.js` | 290 | The face a wall finish lies on, as a developed strip: s runs along the face (mm), d is the depth outward from the structural face |
| `src/blocks/finishes/finishing.js` | 1364 | Wall finishing: whole sides or zones, panels, areas and edges for the specification, the finishing tool |
| `src/blocks/finishes/floor-cover.js` | 1787 | Floor coverings of a floor zone (floorz.cover): materials with their standard formats, layout generator (deck with offsets, English 1/2, 1/3, classic / double… |
| `src/blocks/finishes/layout-cut.js` | 280 | Cutting of tiles (wall tiles, floor tiles and porcelain, planks) for a layout: which tile each cut piece comes from, where in that tile it lies, and what goes… |
| `src/blocks/finishes/layout-view.js` | 720 | «Раскладка детально» — the layout of a tiled wall zone or a floor covering on one page, the way a master reads it: the outline of the surface, the layout schem… |
| `src/blocks/finishes/mirrors.js` | 542 | Mirror generator: shapes, frames, lighting, heating, mounting |
| `src/blocks/finishes/molding-editor.js` | 1182 | The molding layout editor: an elevation of the wall face with its openings, where frames and lines are drawn, moved and resized by hand (snapping to each other… |
| `src/blocks/finishes/moldings.js` | 999 | Wall moldings: a profile is swept along a geometry drawn on the face of a wall |
| `src/blocks/finishes/profiles-api.js` | 16 | Writes into the key S.profiles that the block `finishes` owns, as functions: other blocks call these instead of assigning S.profiles themselves |
| `src/blocks/finishes/spec-finishes.js` | 42 | Specification section of the finishes block: the table «Отделка стен» — the surface finishes of the wall faces (paint, plaster, tiles …) and the finishing zone… |
| `src/blocks/finishes/tiles.js` | 540 | Tile/porcelain layout generator: formats, joints, patterns, cuts, grout and glue |
| `src/blocks/finishes/trims.js` | 1164 | Transition elements: plinths, shadow gaps, cornices |
| `src/blocks/finishes/ved-finishes.js` | 215 | Source of ведомостей «Ведомость отделки помещений»: по помещению — покрытие пола (материал, раскладка, размер), стяжка, потолки (registry blocks/spec/ved-model) |

Итого: 20 модулей, 11314 строк.
<!-- auto:end -->

## Инварианты

- Отделка лежит на пути отделки — развёрнутой полосе по грани стены. Полоса огибает скругления углов, и каждая половина угла принадлежит соседней стене (blocks/finishes/finish-path, заголовок).
- Панели раскладки: «smooth» изгибаются по грани, «segments» — плоские грани, отодвинутые так, чтобы не резать выпуклую грань (blocks/finishes/finish-path, заголовок).
- Кусок плитки, резаный в режиме 'factory', сохраняет заводские края там, где они видны в стыках (blocks/finishes/layout-cut, заголовок).
- Потолки, касающиеся друг друга, образуют одну рамку для подсчёта: периметрового профиля между ними нет (blocks/finishes/ceiling-edges, заголовок).
- Карниз «в нише» и «в натяжном потолке» вырезает полосу ниши из всех потолков, которых касается: контур — `XT.curtain.cut` (тот же механизм, что у колонн и шахт, `planCutters`), рамка ниши — хук `XT.curtain.cutFrame` (глубина, вид), а не проверка типа в потолке. Края потолка по нише — прогон `niche` в `ceilRuns`; бортик идёт от плоскости потолка до верха ниши (самый высокий из касающихся потолков + глубина), у стрелы натяжного потолка бортика нет (blocks/finishes/ceiling-edges, curtains, заголовки).
- Профиль ПК-14 скрытого карниза в натяжном потолке заменяет багет по кромке ниши: в профиль потолка эта длина не входит (blocks/building/slabs/ceilings, spec).
- Сечения Европласт лежат в реестре библиотеки (`profLibAdd`), а не в `S.profiles`: только для чтения, в проект не пишутся; данные — `evroplast-db.js`, генерируется `tools/evroplast-profiles.js`, руками не правится. Три группы: карнизы (зона `ceil`), плинтусы (`floor`), молдинги 1.51.xxx (зона `wall`: x = 0 — спинка на стене, y — вдоль стены вверх; `moldings.js` ставит их стоймя, в галерее миниатюр панели есть поиск по артикулу). Орнамент плинтуса 1.53.501 — lod `n` (на телефоне и вдали пропускается), режется по биссектрисе в углах (blocks/finishes/evroplast, `evrOrnamentAdd`).
- Сечение профиля стоит на пути так: x = 0 — на грани стены (с чистовой отделкой), y = 0 — на потолке (карниз, Y вниз) или на полу (плинтус, Y вверх); тело сечения — со стороны помещения. Это держит `tests/regression/782-profile-wall-contact` по реальному мешу. Путь по точкам не знает помещения сам: `trimSideAt` берёт сторону по стенам (тело стены с одной стороны — помещение с другой), «Зеркало» переворачивает `side` вместе с путём (`XT.trim.mirror`), у плинтусного сечения Европласт в «Молдинге» Y идёт вверх (`pr.zone === 'floor'`), в списке «Сечение» у профиля — только сечения библиотеки его зоны (`trimProfOpts`).
- Раскладка покрытия пола кэшируется по docVer (ARCHITECTURE, раздел 3, coverLayout).
- Пирог пола сам меняет верхний слой и фанерное основание в XT.floorz.onSet (ARCHITECTURE, раздел 3).

## Типовые задачи → куда смотреть

- отделка стены, её раскладка по панелям → src/blocks/finishes/finishing, src/blocks/finishes/finish-path
- плитка, раскладка, резка → src/blocks/finishes/tiles, src/blocks/finishes/layout-cut, src/blocks/finishes/layout-view
- покрытие пола, узоры, переходы в проёмах → src/blocks/finishes/floor-cover
- плинтус, карниз, теневой зазор, края потолка → src/blocks/finishes/trims, src/blocks/finishes/ceiling-edges
- встраиваемый плинтус / карниз (паз в отделке и в стене, строки «— встраиваемый») → src/blocks/finishes/trims (`trimRecess`, `XT.trim.wallNiches` / `faceCut`), ved-finishes, checks-finishes (`trim-recessed`)
- профили Fergipps (теневые, плинтусы, карнизы, свет), зазор листа, прорезь, лента в пазу → src/blocks/finishes/fergipps, tools/fergipps-profiles.js; docs/MODELS.md, карточка «Сечения профилей по чертежам-картинкам»
- сечения Европласт, артикул, миниатюры, орнамент плинтуса → src/blocks/finishes/evroplast; новая пачка DXF — docs/MODELS.md, карточка «Сечения профилей производителя из DXF»
- молдинги по стене → src/blocks/finishes/moldings, src/blocks/finishes/molding-editor
- шторы и зеркала → src/blocks/finishes/curtains, src/blocks/finishes/mirrors
- окна «Раскладка молдингов», «Раскладка (плитка)», панель кисти отделки — на каркасе `openWindow` (uikit); стили — src/styles/zz-windows-finishes.css, не строки JS; страница печати раскладки берёт правила через `paperCss`
- ниша карниза в потолке: вырез, бортик, каркас, проверки → src/blocks/finishes/curtains (`cut`, `cutFrame`), src/blocks/finishes/ceiling-edges (`ceilRuns`, `nicheTop`), src/blocks/building/slabs/ceilings (`ceilFrameEdges`, `ceilLayout`), src/blocks/finishes/checks-finishes (`curtain-niche`)

## Тесты

`npm test -- finishes` — тестов в блоке по tests/blocks.json: 17.
