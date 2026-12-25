# Блок view3d — Вид 3D

Слой: 2. Зависит от: kernel, geometry, model.

## Назначение

Трёхмерная сцена на three.js: построение объектов элементов и синхронизация с моделью (view3d/build.js, около 1400 строк), сцена, материалы и группы мешей (scene.js).

Разрез, при котором стены между камерой и центром вида опускаются до низкой заглушки (cutaway.js); просвечивание инженерных сетей и прочих элементов (network-view.js).

Работа с точками на поверхностях и в рабочей плоскости (placing.js); качество поверхности по расстоянию до камеры (quality.js).

Пул WebGL-контекстов (gl-pool.js): основной рендерер 3D — единственный постоянный контекст; вспомогательные (окно объекта, щит, «пирог» стены, листы, миниатюры каталога, AR) создаются через `glCreate` и отдаются (forceContextLoss), когда их холст скрыт дольше 8 с; владелец получает `onRelease` и строит новый при следующем использовании. На телефоне (`data-form="phone"`): pixelRatio ≤ 1,5 (≤ 1,25 при сцене больше 600 тыс. треугольников, ≤ 1 при 1,5 млн), лёгкая сборка (`meshState.lite`: без деталей «только вблизи», TQK 1, до 28 граней, грубые рёбра гофры), одинаковые геометрии общие (`geoRelease` вместо `dispose`). Потеря контекста: сообщение в `#v3msg` и перерисовка при возврате.

Материалы поверхностей (surface.js; дескриптор, UV и параметры — `src/core/surface.js`): мешам строителя `MB` ставится поверхность (`mb.surf`, `mb.surfAt`), `meshGroup` строит UV в мм и материал «цвет × процедурная текстура»; вид (штукатурка, шпон, паркет, плитка, бетон, кирпич, блок, ГКЛ, серпянка, шурупы), `fin` — матовая / полуматовая / глянец (шероховатость и отражение простой карты окружения), своя картинка плитки из `S.x.pics` через `uiHooks.picGet`. Кэш текстур и материалов — `SURF`; лёгкая сборка (`meshState.lite`): 64 px, без рельефа.

Путь и течение (flow-fx.js, расчёт без three.js — flow-glow.js): подсветка пути выделенной трубы или провода поверх сцены облаком частиц (THREE.Points, мягкие спрайты) по осевой нарисованного элемента, остальное приглушено, у проводов вспышка белого света от щита до потребителей и обратно раз в 5–10 с, у труб полосы по ходу потока, подписи приёмников; тело линий пути — сплошное, плоским цветом системы (ядро облака), у выбранной светлее, спрайты не меньше пяти шагов и не больше предела точки устройства, в AR вплотную свет гаснет; кнопка «Течение» / команда ТЕЧЕНИЕ выключает движение, кнопка «Подсветка трасс» / команда ПОДСВЕТКА — весь эффект (выбор запоминается в браузере). Подсветка объекта под перекрестием AR — hover-fx.js.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.cats3` | — | — |
| `S.x.cut` | building 3 | — |
| `S.x.top` | — | — |

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/view3d/index.js` (102 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (31 из 133) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `applySel3D` | `src/blocks/view3d/build.js` | views (3), drafting (1), mep (1), view2d (1) |
| `boxesGroup` | `src/blocks/view3d/build.js` | building (1) |
| `build3` | `src/blocks/view3d/build.js` | shell (3), views (2), building (1) |
| `buildDev3` | `src/blocks/view3d/build.js` | electrical (1) |
| `buildDoor3` | `src/blocks/view3d/build.js` | building (1) |
| `buildDuct3` | `src/blocks/view3d/build.js` | hvac (1) |
| `buildSlab3` | `src/blocks/view3d/build.js` | building (1) |
| `buildWire3` | `src/blocks/view3d/build.js` | electrical (1) |
| `camTo` | `src/blocks/view3d/build.js` | shell (2), io (1) |
| `disposeObj` | `src/blocks/view3d/build.js` | shell (3), views (3), building (1), mep (1) |
| `hide3Pause` | `src/blocks/view3d/build.js` | views (1) |
| `hide3Resume` | `src/blocks/view3d/build.js` | views (1) |
| `hit3` | `src/blocks/view3d/build.js` | mep (2), commands (1) |
| `initBuild` | `src/blocks/view3d/build.js` | shell (1) |
| `key3` | `src/blocks/view3d/build.js` | building (1), view2d (1), views (1) |
| `s3Stat` | `src/blocks/view3d/build.js` | shell (1) |
| `setView` | `src/blocks/view3d/build.js` | shell (3), commands (1), drafting (1), electrical (1), hvac (1), mep (1), network (1), spec (1), views (1) |
| `setXray3` | `src/blocks/view3d/build.js` | views (1) |
| `sweepProfile` | `src/blocks/view3d/build.js` | finishes (3), hvac (1) |
| `sync3D` | `src/blocks/view3d/build.js` | shell (4), views (3), building (1), drafting (1), mep (1), plumbing (1) |
| `sync3DBusy` | `src/blocks/view3d/build.js` | shell (1) |
| `sync3DSoon` | `src/blocks/view3d/build.js` | shell (1) |
| `wirePlain3` | `src/blocks/view3d/build.js` | electrical (1) |
| `cutReset` | `src/blocks/view3d/cutaway.js` | views (1) |
| `cutSet` | `src/blocks/view3d/cutaway.js` | views (1) |
| `flowFxFaultsOf` | `src/blocks/view3d/flow-fx.js` | views (1) |
| `flowFxFreeze` | `src/blocks/view3d/flow-fx.js` | shell (1) |
| `flowFxHighlight` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `flowFxMode` | `src/blocks/view3d/flow-fx.js` | views (1) |
| `flowFxOverview` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `flowFxParticles` | `src/blocks/view3d/flow-fx.js` | shell (1) |
| `flowFxShow` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `flowFxSim` | `src/blocks/view3d/flow-fx.js` | mep (1) |
| `flowFxSimRate` | `src/blocks/view3d/flow-fx.js` | mep (1) |
| `flowFxState` | `src/blocks/view3d/flow-fx.js` | views (2), shell (1) |
| `flowFxSync` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `flowFxTick` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `flowFxToggle` | `src/blocks/view3d/flow-fx.js` | shell (1), views (1) |
| `glCreate` | `src/blocks/view3d/gl-pool.js` | shell (2), views (2), electrical (1) |
| `glRatio` | `src/blocks/view3d/gl-pool.js` | views (2) |
| `glRegister` | `src/blocks/view3d/gl-pool.js` | views (1) |
| `glRelease` | `src/blocks/view3d/gl-pool.js` | shell (1) |
| `glStats` | `src/blocks/view3d/gl-pool.js` | shell (1) |
| `glSweep` | `src/blocks/view3d/gl-pool.js` | shell (1) |
| `glTouch` | `src/blocks/view3d/gl-pool.js` | views (3), shell (1) |
| `hoverFxSet` | `src/blocks/view3d/hover-fx.js` | views (2) |
| `applyClip` | `src/blocks/view3d/network-view.js` | drafting (1), mep (1), views (1) |
| `isNetEnt` | `src/blocks/view3d/network-view.js` | building (1), view2d (1) |
| `netShown` | `src/blocks/view3d/network-view.js` | view2d (2) |
| `networkViewState` | `src/blocks/view3d/network-view.js` | checks (1), shell (1) |
| `setNV` | `src/blocks/view3d/network-view.js` | shell (3), mep (1), views (1) |
| `xHatch` | `src/blocks/view3d/network-view.js` | view2d (1) |
| `xRenderOverlay` | `src/blocks/view3d/network-view.js` | view2d (1) |
| `oaApply` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaApplyDir` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaInnerShare` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaIsId` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaMatrix` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaReduced` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaRotX` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaRotZ` | `src/blocks/view3d/open-anim.js` | furniture (3) |
| `oaShift` | `src/blocks/view3d/open-anim.js` | furniture (3) |
| `oaState` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaStep` | `src/blocks/view3d/open-anim.js` | furniture (3) |
| `oaSubs` | `src/blocks/view3d/open-anim.js` | furniture (1) |
| `oaTravel` | `src/blocks/view3d/open-anim.js` | furniture (3) |
| `OA3` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3Action` | `src/blocks/view3d/open-anim-3d.js` | furniture (3), building (1) |
| `oa3Attach` | `src/blocks/view3d/open-anim-3d.js` | furniture (3) |
| `oa3Btns` | `src/blocks/view3d/open-anim-3d.js` | furniture (3), building (1) |
| `oa3Groups` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3IsOpen` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3One` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3Pose` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3Toggle` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `oa3Xray` | `src/blocks/view3d/open-anim-3d.js` | shell (1) |
| `clear3pick` | `src/blocks/view3d/placing.js` | commands (1) |
| `clearMarks3` | `src/blocks/view3d/placing.js` | commands (1) |
| `W3` | `src/blocks/view3d/placing.js` | building (1), commands (1), electrical (1), finishes (1) |
| `initQuality` | `src/blocks/view3d/quality.js` | shell (1) |
| `tqWatch` | `src/blocks/view3d/quality.js` | mep (1) |
| `camShot` | `src/blocks/view3d/scene.js` | views (1) |
| `dedupStats` | `src/blocks/view3d/scene.js` | shell (1) |
| `edgeMat` | `src/blocks/view3d/scene.js` | building (2) |
| `faceNormals` | `src/blocks/view3d/scene.js` | view2d (1) |
| `featureEdges` | `src/blocks/view3d/scene.js` | furniture (1) |
| `groupAddMesh` | `src/blocks/view3d/scene.js` | building (2), electrical (1) |
| `init3D` | `src/blocks/view3d/scene.js` | views (4) |
| `is3D` | `src/blocks/view3d/scene.js` | shell (2), io (1) |
| `lazyPart` | `src/blocks/view3d/scene.js` | electrical (1) |
| `lodApply` | `src/blocks/view3d/scene.js` | views (1) |
| `matFor` | `src/blocks/view3d/scene.js` | building (2) |
| `meshGroup` | `src/blocks/view3d/scene.js` | building (17), electrical (10), hvac (6), finishes (5), furniture (5), network (2), plumbing (2), shell (2), assembly (1), commands (1), heating (1), mep (1), routing (1), views (1) |
| `req3` | `src/blocks/view3d/scene.js` | mep (5), shell (3), views (3), commands (1) |
| `sceneState` | `src/blocks/view3d/scene.js` | shell (6), views (2), commands (1), drafting (1), electrical (1), hvac (1), mep (1), network (1), view2d (1) |
| `setCamView` | `src/blocks/view3d/scene.js` | views (1) |
| `smoothNormals` | `src/blocks/view3d/scene.js` | furniture (1), plumbing (1) |
| `V3` | `src/blocks/view3d/scene.js` | mep (7), shell (6), views (6), building (3), commands (2), drafting (1) |
| `vertGroups` | `src/blocks/view3d/scene.js` | view2d (1) |
| `capFillRule` | `src/blocks/view3d/section-caps.js` | views (2) |
| `cull3Stat` | `src/blocks/view3d/section-caps.js` | shell (1) |
| `renderScene` | `src/blocks/view3d/section-caps.js` | views (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 7 / 21 | ок |
| kernel | 0 | 8 / 15 | ок |
| model | 1 | 10 / 50 | ок |
| catalog | 2 | 2 / 4 | мимо depends |
| checks | 2 | 1 / 3 | мимо depends |
| commands | 2 | 4 / 15 | мимо depends |
| routing | 2 | 2 / 7 | мимо depends |
| spec | 2 | 1 / 1 | мимо depends |
| uikit | 2 | 3 / 5 | ок |
| view2d | 2 | 4 / 13 | мимо depends |
| building | 3a | 5 / 41 | мимо depends, выше слоем |
| drafting | 3a | 1 / 1 | мимо depends, выше слоем |
| electrical | 3b | 2 / 9 | мимо depends, выше слоем |
| hvac | 3b | 1 / 6 | мимо depends, выше слоем |
| views | 3b | 1 / 4 | мимо depends, выше слоем |
| shell | 4 | 5 / 8 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 29 / 112 | 11 / 31 |
| layer | импорт из более высокого слоя | 15 / 69 | — |
| type | проверка чужого типа | 21 / 32 | — |
| cycle | обратные рёбра циклов | 32 / 117 | — |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/view3d/batch.js` | 411 | Static merge of small meshes for the main 3D view (lod2): many small objects of the same material in one area are drawn as ONE mesh, so that a villa costs hund… |
| `src/blocks/view3d/build.js` | 1280 | Builds three.js objects for entities and keeps the 3D scene in sync with the model |
| `src/blocks/view3d/cutaway.js` | 385 | 3D cutaway (walls between camera and view centre drop to a low stub; columns and beams across the cut are clipped and capped, a beam wholly above the cut is hi… |
| `src/blocks/view3d/flow-fx.js` | 1028 | Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или провода (`FlowPath` блока routing, б… |
| `src/blocks/view3d/gl-pool.js` | 195 | Registry of the WebGL renderers of the page |
| `src/blocks/view3d/hover-fx.js` | 69 | Подсветка объекта «под прицелом» (перекрестие AR): материал объекта заменяется светящимся, поверх контура рисуются рёбра без проверки глубины |
| `src/blocks/view3d/index.js` | 95 | Публичный API блока view3d; генерируется tools/imports.js — не править вручную |
| `src/blocks/view3d/network-view.js` | 172 | Network view: highlight engineering networks, x-ray other elements, clipping |
| `src/blocks/view3d/open-anim-3d.js` | 303 | The opening animation in the main 3D view (three.js) of the furniture and of the doors: the meshes of the moving groups (userData.grp) get a matrix per frame (… |
| `src/blocks/view3d/open-anim.js` | 255 | Opening animation of the fronts of case furniture and kitchens (show only: nothing is written into the document) |
| `src/blocks/view3d/placing.js` | 365 | Drawing and placing in 3D: points from surfaces or the work plane |
| `src/blocks/view3d/quality.js` | 68 | 3D surface quality: automatic by camera distance or fixed |
| `src/blocks/view3d/scene.js` | 1120 | three.js scene, materials, mesh groups, 3D view state |
| `src/blocks/view3d/section-caps.js` | 674 | Section caps for clipped 3D (WebGL): where a clipping plane cuts a solid, the cut is closed with a fill instead of an empty shell |
| `src/blocks/view3d/surface.js` | 347 | Materials of the surfaces with a texture: procedural pictures drawn on a canvas (no files, cached by key, light), the finish (matt / semi-matt / gloss — roughn… |

Итого: 15 модулей, 6767 строк.
<!-- auto:end -->

## Инварианты

- sync3D() пересобирает объект элемента только тогда, когда изменился key3(e) (ARCHITECTURE, раздел 5).
- Без force построение идёт порциями: sync3DPass с лимитом 45 мс. Элементы, которым не хватило времени, ждут следующего прохода, а старый объект остаётся на сцене (ARCHITECTURE, v59.24).
- Модели строятся через MB в локальных координатах элемента (xfLocal, LP) (ARCHITECTURE, раздел 5).
- Подрезка 3D (clippingPlanes у рендерера) всегда рисуется через renderScene / renderCapped (section-caps.js): места разреза закрыты заглушками (stencil: обратные грани +1, лицевые −1, плоскость рисуется где счётчик ≠ 0; нужен `stencil: true`). Заглушка считает только замкнутые тела элемента (capSolidInfo), поэтому генератор 3D элемента строит объём с толщиной, а не одиночный полигон. Правило заливки — capFillRule(вид, настройка): обычный 3D — чёрная, инженерные виды — по материалам слоёв.
- Тела конструкций замкнуты и без открытых рёбер (колонны всех материалов и стальных профилей, ригели, лестницы, тела `solid`, перекрытия): заглушка считает каждый замкнутый меш по его обходу (наружный или вывернутый), открытые меши — только вместе. Контур-профиль для `prismPoly` любой намотки. Тест: 185-cut-columns-beams.
- Срез стен по высоте (cutaway.js, `renderCut`): стены закрываются послойными заглушками (`cutCaps`), остальные подрезанные элементы (колонны, ригели) — теми же stencil-заглушками `renderScene` (цвет материала; крышку получают типы с хуком `XT.<тип>.cutSpan` — колонна, ригель; стены и прочее пропускаются через `skip`). Ригель целиком выше среза скрыт (в зоне среза и всегда, пока камера над ним), ригель через плоскость среза подрезан, как колонна; потолок и перекрытие над этажом скрыты, пока камера выше них.
- Анимация открывания (open-anim-3d.js: мебель, двери) — состояние показа: в документ, отмену и ключ кэша 3D не пишется; во время движения сцена не перестраивается, меняются только матрицы групп. Изделие с `mb.grpRuns` (дверь) в построенном положении остаётся целыми мешами (те же вызовы отрисовки, слияние batch, LOD), на части по `userData.runs` делится только на время движения и пока открыто. Кадр двери равен двери, построенной под тем же углом (тест 1770).
- Качество поверхности автоматическое по расстоянию или фиксированное (view3d/quality.js).
- В проекте сосуществуют два 3D-подхода: three.js для основной сцены и собственный WebGL для редакторов коллектора и кухни (ARCHITECTURE, раздел 9). Блок относится к первому.
- Эффект пути живёт в группе `V3.root` с пометкой `userData.fx` (и рёбра подсветки hover-fx): выбор лучом такие объекты пропускает. Приглушение остальных — через `applySel3D` (хуки `uiHooks.flowFxDims`, `uiHooks.flowFxSync`), путь берётся из `uiHooks.flowPathOf` (routing); свой цикл кадров эффект гасит, если свечение двигает AR (`flowFxState.external`).

## Типовые задачи → куда смотреть

- сборка 3D-объекта элемента, синхронизация со сценой → src/blocks/view3d/build.js
- плавное открывание фасадов, ящиков и дверей → src/blocks/view3d/open-anim-3d.js (общая 3D: состояние, кадры, щелчок, кнопки `oa3Btns` / `oa3Action`), src/blocks/view3d/open-anim.js (закон времени, матрицы, движения — и для окон мебели); движение створки двери — `doorMove` в build.js
- экранное скрытие и приглушение объектов в 3D без перестройки (visible и призрачный материал) → applySel3D в src/blocks/view3d/build.js; hide3Pause / hide3Resume — на время 3D-видов листов; камера на выделенное → camTo('sel')
- разрез и стены, опускаемые к камере → src/blocks/view3d/cutaway.js
- заглушки сечений при подрезке 3D, правило заливки (чёрная / по материалам) → src/blocks/view3d/section-caps.js (renderScene, capFillRule, capsPlan)
- просвечивание сетей и затемнение элементов → src/blocks/view3d/network-view.js
- точки на поверхностях и 3D-привязки → src/blocks/view3d/placing.js
- сцена, материалы, группы мешей, состояние 3D-вида → src/blocks/view3d/scene.js
- качество поверхности → src/blocks/view3d/quality.js
- подсветка пути трубы или провода облаком частиц, вспышка электрики, подписи приёмников, кнопки «Течение» и «Подсветка трасс» → src/blocks/view3d/flow-fx (`flowFxShow`, `flowFxSync`, `flowFxToggle`, `flowFxHighlight`), числа и расписание вспышек — src/blocks/view3d/flow-glow (`GLOW`, `pulseClock`, `glowLayout`); подсветка объекта под прицелом → src/blocks/view3d/hover-fx (`hoverFxSet`); слой симуляции — вода в трубах по расчётному полю (уровень, скорость полос, цвет состояния) и метки ошибок: `flowFxSim(o)`, `flowFxSimRate(k)` (время слоя — своё: пауза и множитель; заморозка — общая `flowFxFreeze`)

## Тесты

`npm test -- view3d` — тестов в блоке по tests/blocks.json: 16.
