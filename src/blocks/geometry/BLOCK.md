# Блок geometry — Геометрия

Слой: 0. Зависит от: kernel.

## Назначение

Геометрия: векторная математика и предикаты на плоскости (core/geom.js), построитель сеток `MB` (core/mesh.js), на котором строятся все 3D-модели элементов, и качество поверхности.

Далее: булевы операции над телами по BSP-деревьям (core/csg.js), лофты, кольца и трубы по траектории (core/loft.js), призмы, плиты и ступени (core/solids.js).

Блок зависит только от ядра и вызывается почти всеми предметными блоками.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (5 из 99) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `csgFrame` | `src/core/csg.js` | building (1), shell (1) |
| `csgPolyArea` | `src/core/csg.js` | building (1) |
| `csgSubtract` | `src/core/csg.js` | building (2) |
| `csgUnion` | `src/core/csg.js` | building (1) |
| `prismSolid` | `src/core/csg.js` | building (2), shell (1) |
| `solidBBox` | `src/core/csg.js` | building (1) |
| `solidVolume` | `src/core/csg.js` | building (1) |
| `add` | `src/core/geom.js` | building (27), drafting (10), finishes (9), furniture (7), electrical (6), hvac (5), plumbing (5), io (3), shell (3), view2d (3), commands (2), views (2), agent (1), heating (1), model (1), network (1), routing (1) |
| `ang` | `src/core/geom.js` | drafting (11), building (5), finishes (3), electrical (2), view2d (2), commands (1), furniture (1), io (1), model (1), plumbing (1), shell (1) |
| `angIn` | `src/core/geom.js` | drafting (3), model (1), view2d (1) |
| `arc3` | `src/core/geom.js` | drafting (1), io (1) |
| `arcPts` | `src/core/geom.js` | building (1) |
| `circCirc` | `src/core/geom.js` | model (1) |
| `clamp` | `src/core/geom.js` | building (10), electrical (8), drafting (5), plumbing (4), shell (3), commands (2), finishes (2), hvac (2), io (2), view2d (2), furniture (1), routing (1), view3d (1) |
| `convexHull` | `src/core/geom.js` | building (1), catalog (1), plumbing (1) |
| `cross` | `src/core/geom.js` | drafting (4), building (2), io (2), view2d (2), commands (1), heating (1), hvac (1), plumbing (1) |
| `dist` | `src/core/geom.js` | building (24), plumbing (16), drafting (13), electrical (12), hvac (10), finishes (6), furniture (6), network (5), views (4), shell (3), view2d (3), commands (2), io (2), samples (2), agent (1), assembly (1), heating (1), model (1), routing (1), view3d (1) |
| `dot` | `src/core/geom.js` | building (17), plumbing (12), drafting (8), electrical (7), finishes (6), furniture (4), samples (3), views (3), commands (2), hvac (2), view2d (2), agent (1), heating (1), io (1), model (1), network (1), routing (1) |
| `filletPoly` | `src/core/geom.js` | building (1) |
| `fmt` | `src/core/geom.js` | building (20), shell (12), views (10), drafting (7), finishes (7), hvac (6), plumbing (6), electrical (3), commands (2), network (2), routing (2), furniture (1), uikit (1), view2d (1), view3d (1) |
| `fmtMoney` | `src/core/geom.js` | shell (1) |
| `fmtNum` | `src/core/geom.js` | building (16), electrical (11), finishes (9), shell (5), hvac (4), furniture (3), plumbing (3), views (3), drafting (1), heating (1), io (1), network (1), view2d (1) |
| `inPoly` | `src/core/geom.js` | building (19), plumbing (9), electrical (7), furniture (6), hvac (6), drafting (4), finishes (4), commands (1), heating (1), model (1), network (1) |
| `len` | `src/core/geom.js` | drafting (4), building (2), commands (2), io (1), model (1), plumbing (1) |
| `lineLine` | `src/core/geom.js` | drafting (1), view2d (1) |
| `mid` | `src/core/geom.js` | building (14), drafting (9), hvac (4), electrical (3), finishes (2), plumbing (2), view2d (2), commands (1), furniture (1), heating (1), io (1), model (1), shell (1), views (1) |
| `mul` | `src/core/geom.js` | building (29), drafting (9), finishes (9), furniture (7), electrical (6), hvac (5), plumbing (5), io (3), shell (3), views (3), commands (2), view2d (2), agent (1), heating (1), model (1), network (1), routing (1) |
| `nAng` | `src/core/geom.js` | drafting (7), io (1), shell (1), uikit (1), view2d (1) |
| `nrm` | `src/core/geom.js` | building (10), drafting (9), electrical (5), furniture (4), finishes (3), hvac (3), commands (2), plumbing (2), shell (2), view2d (2), views (2), heating (1), io (1), model (1), routing (1), view3d (1) |
| `onArc` | `src/core/geom.js` | view2d (2), model (1) |
| `P` | `src/core/geom.js` | building (27), drafting (13), electrical (12), hvac (11), plumbing (7), finishes (5), furniture (5), io (5), mep (5), shell (5), views (5), network (4), samples (4), view2d (4), view3d (3), commands (2), routing (2), agent (1), assembly (1), catalog (1), checks (1), heating (1), model (1) |
| `plural` | `src/core/geom.js` | building (8), electrical (8), plumbing (7), furniture (4), shell (4), views (4), finishes (3), hvac (3), io (3), network (3), mep (2), catalog (1), drafting (1), heating (1), routing (1), spec (1) |
| `polar` | `src/core/geom.js` | drafting (9), view2d (2), building (1), furniture (1), io (1), model (1), shell (1) |
| `polyArea` | `src/core/geom.js` | building (12), drafting (5), electrical (2), finishes (2), furniture (2), heating (2), hvac (2), agent (1), commands (1), io (1), network (1) |
| `polyCentroid` | `src/core/geom.js` | building (9), electrical (2), network (2), shell (2), commands (1), drafting (1), finishes (1), furniture (1), heating (1), hvac (1), model (1), plumbing (1), view2d (1) |
| `rotP` | `src/core/geom.js` | drafting (4), building (1), commands (1), model (1) |
| `segCirc` | `src/core/geom.js` | model (1), view2d (1) |
| `segPt` | `src/core/geom.js` | building (13), plumbing (11), electrical (8), hvac (5), finishes (4), drafting (3), furniture (3), network (3), commands (2), assembly (1), io (1), model (1), shell (1), view2d (1), views (1) |
| `segSeg` | `src/core/geom.js` | hvac (3), building (2), plumbing (2), electrical (1), model (1), view2d (1) |
| `sub` | `src/core/geom.js` | building (23), drafting (12), plumbing (12), electrical (8), furniture (8), finishes (7), hvac (4), shell (4), views (4), io (3), samples (3), view2d (3), commands (2), agent (1), heating (1), model (1), network (1), routing (1), view3d (1) |
| `sweepOf` | `src/core/geom.js` | drafting (6), io (1) |
| `triPolyXY` | `src/core/geom.js` | building (3), finishes (1) |
| `ringAt` | `src/core/loft.js` | plumbing (3) |
| `ringScale` | `src/core/loft.js` | plumbing (2) |
| `sanCap` | `src/core/loft.js` | plumbing (2), electrical (1) |
| `sanLoft` | `src/core/loft.js` | plumbing (5), electrical (4), hvac (1) |
| `sanPipe` | `src/core/loft.js` | plumbing (4) |
| `sanRingSolid` | `src/core/loft.js` | plumbing (1) |
| `sanShade` | `src/core/loft.js` | electrical (1), plumbing (1) |
| `sanStrip` | `src/core/loft.js` | electrical (3), plumbing (2), finishes (1) |
| `seRing` | `src/core/loft.js` | plumbing (5), electrical (4), hvac (1) |
| `extrude` | `src/core/mesh.js` | building (2), finishes (1) |
| `flexRoundR` | `src/core/mesh.js` | hvac (1), view2d (1) |
| `helixRidge` | `src/core/mesh.js` | hvac (1) |
| `MB` | `src/core/mesh.js` | building (18), electrical (13), furniture (7), hvac (6), finishes (5), plumbing (5), shell (3), view3d (3), catalog (2), io (2), network (2), views (2), assembly (1), commands (1), heating (1), mep (1), routing (1) |
| `meshState` | `src/core/mesh.js` | view3d (5), plumbing (3), electrical (2), furniture (2), assembly (1), building (1), catalog (1), hvac (1), shell (1), views (1) |
| `mitreRing` | `src/core/mesh.js` | building (2) |
| `ribSweep` | `src/core/mesh.js` | electrical (1), plumbing (1) |
| `ringBand` | `src/core/mesh.js` | hvac (1) |
| `roundPath` | `src/core/mesh.js` | plumbing (5), electrical (3), hvac (3), building (2), catalog (1), furniture (1), view2d (1), view3d (1) |
| `segQ` | `src/core/mesh.js` | plumbing (1) |
| `angleId` | `src/core/profile.js` | plumbing (3), building (1) |
| `modelTris` | `src/core/profile.js` | building (1) |
| `profileAngle` | `src/core/profile.js` | plumbing (2), building (1) |
| `profileExtrude` | `src/core/profile.js` | plumbing (3), building (2), electrical (1), furniture (1) |
| `profileFind` | `src/core/profile.js` | electrical (1) |
| `profileId` | `src/core/profile.js` | plumbing (3), building (1) |
| `profileInfo` | `src/core/profile.js` | building (2), plumbing (2), electrical (1) |
| `profileLoad` | `src/core/profile.js` | electrical (1) |
| `profileProps` | `src/core/profile.js` | building (1) |
| `profileReady` | `src/core/profile.js` | building (2), plumbing (2), electrical (1) |
| `profileRowPut` | `src/core/profile.js` | building (1), plumbing (1) |
| `profileSource` | `src/core/profile.js` | catalog (1) |
| `profileSpecRows` | `src/core/profile.js` | plumbing (2), building (1) |
| `trisPut` | `src/core/profile.js` | building (1) |
| `COORD_MAX` | `src/core/sanity.js` | io (1), shell (1), uikit (1) |
| `docShapeError` | `src/core/sanity.js` | io (1), model (1) |
| `entBad` | `src/core/sanity.js` | commands (1), drafting (1), io (1), model (1) |
| `numSane` | `src/core/sanity.js` | agent (1), drafting (1), io (1), shell (1) |
| `ptSane` | `src/core/sanity.js` | commands (1), shell (1) |
| `quarantineEnts` | `src/core/sanity.js` | model (1) |
| `SIZE_MAX` | `src/core/sanity.js` | uikit (1) |
| `prism3` | `src/core/solids.js` | furniture (2), building (1), finishes (1), hvac (1) |
| `prismPoly` | `src/core/solids.js` | building (1), finishes (1) |
| `roundTread` | `src/core/solids.js` | building (1) |
| `slabCut` | `src/core/solids.js` | furniture (2), plumbing (1) |
| `slabXY` | `src/core/solids.js` | building (1), furniture (1), views (1) |
| `FIN_MODES` | `src/core/surface.js` | finishes (3) |
| `PRINT_INK` | `src/core/surface.js` | view3d (1) |
| `PRINT_NARROW` | `src/core/surface.js` | view3d (1) |
| `surfDesc` | `src/core/surface.js` | finishes (3), building (2), electrical (2) |
| `surfFin` | `src/core/surface.js` | finishes (1) |
| `surfHash` | `src/core/surface.js` | finishes (2), view3d (1) |
| `surfSpec` | `src/core/surface.js` | view3d (1) |

## Зависимости

Слой: 0. Объявлено в `depends`: kernel. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| kernel | 0 | 4 / 4 | ок |
| catalog | 2 | 2 / 2 | мимо depends, выше слоем |
| routing | 2 | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 3 / 3 | — |
| layer | импорт из более высокого слоя | 3 / 3 | — |
| cycle | обратные рёбра циклов | 3 / 3 | — |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/core/csg.js` | 338 | Constructive solid geometry on polygon meshes with BSP trees (union, subtract, intersect) |
| `src/core/geom.js` | 310 | 2D vector math and geometric predicates (points, segments, arcs, polygons) |
| `src/core/loft.js` | 76 | Mesh helpers on top of MB: superellipse rings, lofts, strips, caps, swept pipes |
| `src/core/mesh.js` | 1678 | MB — the mesh builder used by every 3D model (boxes, cylinders, sweeps, triangles, smooth groups, tags) and surface quality (TQK) |
| `src/core/profile.js` | 301 | Parametric linear parts from manufacturer models («профиль-сечение»): only the cross-section is taken from the model (an outline with grooves and holes + the e… |
| `src/core/sanity.js` | 91 | Limits of numbers and the checks of a project's shape: coordinates and sizes are bounded (no Infinity, NaN or 1e300 gets into the document), and a project that… |
| `src/core/solids.js` | 165 | Generic solids: prisms from polygons, slabs, rounded treads |
| `src/core/surface.js` | 149 | The surface of a material in 3D: a plain descriptor `{ k, fin, … }` that a mesh group carries (MB.surf), without three.js |

Итого: 8 модулей, 3108 строк.
<!-- auto:end -->

## Инварианты

- Все координаты в миллиметрах; допуск плоскости в CSG — CSG_EPS = 1e-4 мм (core/csg.js).
- Тело — список выпуклых плоских полигонов { v, s }. Метка s проходит через все операции без изменений и говорит, какая грань откуда взялась (core/csg.js).
- Все 3D-модели строятся через MB в локальных координатах элемента (core/mesh.js; ARCHITECTURE, разделы 3 и 5).
- Качество поверхности (TQK) задаётся здесь, а не в блоках-потребителях (core/mesh.js).

## Типовые задачи → куда смотреть

- булевы операции над телами (объединение, вычитание, пересечение) → src/core/csg.js
- 2D-геометрия: точки, отрезки, дуги, полигоны → src/core/geom.js
- примитивы сеток: коробки, цилиндры, свипы, треугольники, группы → src/core/mesh.js
- профиль из модели производителя (сечение → любая длина, уголок в узле, раскрой хлыстов, строки спецификации) → src/core/profile.js (`docs/MODELS.md`, карточки «Профиль-сечение» и «Крепёж профиля»)
- лофты, кольца профилей, трубы по траектории → src/core/loft.js
- призмы из полигонов, плиты, ступени → src/core/solids.js
- пределы чисел (координата ≤ 1e7 мм, размер поля ≤ 1e6), проверка формы проекта, карантин элементов → src/core/sanity.js (`numSane`, `entBad`, `docShapeError`)

## Тесты

`npm test -- geometry` — тестов в блоке по tests/blocks.json: 4.
