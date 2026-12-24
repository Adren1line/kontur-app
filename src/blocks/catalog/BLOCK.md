# Блок catalog — Каталог и конвертер

Слой: 2. Зависит от: kernel, geometry, model, io.

## Назначение

Каталог изделий: хранилище ассетов в IndexedDB для импортированных моделей и миниатюр, встроенные процедурные изделия (core/assets.js).

«Свои модели изделий»: модель из каталога ставится вместо заводской графики слота (core/skins.js). Шифрование проекта, файлов и ключа агента (core/vault.js).

Встроенный набор мебели для кафе (категория «Кафе», 48 моделей в 9 подкатегориях): параметрические рецепты (cafe-seating.js, cafe-tables.js, примитивы — cafe-parts.js), записи каталога и ленивая геометрия — cafe-lib.js.

Встроенный «Контур Конвертор» и обмен каталогом с ним (io/converter-host.js). Блок зависит от ядра, геометрии, модели и io.

Библиотека моделей производителей (model-db.js, model-lib.js): записи базы «раздел › тип › производитель › модель по умолчанию › артикул» и ленивый загрузчик файлов `models/<id>.kmb` (при отказе хоста — пакетов `models/<пакет>.pak.txt`, модель вырезается по смещению). Модели вшиты в поставку и не редактируются; проект хранит только идентификатор. Собирает файлы и базу `tools/models.js` (ARCHITECTURE, раздел 5).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.inst` | — | — |
| `S.x.lib` | building 2 | building 1 |
| `S.x.sanlib` | plumbing 2 | plumbing 1 |

Типов объектов в собственности нет.

## Публичный API

Точка входа блока — `src/blocks/catalog/index.js` (52 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (17 из 69) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `assetGeomInfo` | `src/blocks/catalog/assets.js` | io (1), shell (1) |
| `ASSETS` | `src/blocks/catalog/assets.js` | shell (8), io (5), samples (4), view2d (2), commands (1), model (1), routing (1), view3d (1) |
| `builtins` | `src/blocks/catalog/assets.js` | shell (1) |
| `hex2rgb` | `src/blocks/catalog/assets.js` | building (2), geometry (2), view3d (2), electrical (1), finishes (1), io (1), plumbing (1), shell (1), view2d (1), views (1) |
| `idb` | `src/blocks/catalog/assets.js` | io (3), shell (3), model (1) |
| `normalizeAsset` | `src/blocks/catalog/assets.js` | io (1), shell (1) |
| `saveAsset` | `src/blocks/catalog/assets.js` | shell (2), io (1) |
| `backboxAuto` | `src/blocks/catalog/backbox.js` | electrical (1), network (1) |
| `backboxRec` | `src/blocks/catalog/backbox.js` | electrical (1) |
| `backboxRecs` | `src/blocks/catalog/backbox.js` | electrical (1) |
| `backboxRow` | `src/blocks/catalog/backbox.js` | electrical (3), network (1) |
| `CAFE_SUBS` | `src/blocks/catalog/cafe-lib.js` | shell (1) |
| `cafeAssets` | `src/blocks/catalog/cafe-lib.js` | shell (1) |
| `cafeBind` | `src/blocks/catalog/cafe-lib.js` | shell (1) |
| `converterForget` | `src/blocks/catalog/converter-host.js` | shell (1) |
| `openConverter` | `src/blocks/catalog/converter-host.js` | shell (2) |
| `libModelFind` | `src/blocks/catalog/model-find.js` | shell (2) |
| `libModel` | `src/blocks/catalog/model-lib.js` | plumbing (19), electrical (5), furniture (3), hvac (3), heating (2), shell (2), assembly (1), building (1), network (1) |
| `libModelDef` | `src/blocks/catalog/model-lib.js` | furniture (2), hvac (2), plumbing (1) |
| `libModelInfo` | `src/blocks/catalog/model-lib.js` | plumbing (8), shell (3), electrical (2), hvac (2), assembly (1), furniture (1), heating (1) |
| `libModelPut` | `src/blocks/catalog/model-lib.js` | plumbing (19), electrical (5), furniture (3), heating (2), hvac (2), assembly (1), building (1), network (1), shell (1) |
| `libModelReady` | `src/blocks/catalog/model-lib.js` | plumbing (13), electrical (5), furniture (3), heating (2), hvac (2), assembly (1), building (1), shell (1) |
| `libModelsOf` | `src/blocks/catalog/model-lib.js` | plumbing (15), electrical (4), furniture (2), building (1), heating (1), hvac (1), network (1) |
| `libModelWhen` | `src/blocks/catalog/model-lib.js` | shell (2) |
| `SKIN_SLOTS` | `src/blocks/catalog/skins.js` | shell (2) |
| `skinAnchors` | `src/blocks/catalog/skins.js` | plumbing (1), shell (1) |
| `skinFit` | `src/blocks/catalog/skins.js` | plumbing (1), shell (1) |
| `skinGet` | `src/blocks/catalog/skins.js` | electrical (2), plumbing (2), shell (2) |
| `skinPut` | `src/blocks/catalog/skins.js` | building (3), plumbing (3), electrical (1) |
| `skinSet` | `src/blocks/catalog/skins.js` | shell (2) |
| `skinsLoad` | `src/blocks/catalog/skins.js` | shell (1) |
| `skinSlot` | `src/blocks/catalog/skins.js` | shell (1) |
| `skinsName` | `src/blocks/catalog/skins.js` | electrical (1), shell (1) |
| `skinsState` | `src/blocks/catalog/skins.js` | plumbing (1), shell (1), view3d (1) |
| `vaultAssetIn` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultFileOn` | `src/blocks/catalog/vault.js` | io (2) |
| `vaultInit` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultIsWrapped` | `src/blocks/catalog/vault.js` | io (1), shell (1) |
| `vaultLock` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultOpen` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultOpenText` | `src/blocks/catalog/vault.js` | agent (1) |
| `vaultRekey` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultRestoreFiles` | `src/blocks/catalog/vault.js` | shell (2) |
| `vaultSeal` | `src/blocks/catalog/vault.js` | model (1) |
| `vaultSealText` | `src/blocks/catalog/vault.js` | agent (1) |
| `vaultSetPassword` | `src/blocks/catalog/vault.js` | shell (2) |
| `vaultState` | `src/blocks/catalog/vault.js` | shell (2), agent (1), model (1) |
| `vaultUnlock` | `src/blocks/catalog/vault.js` | shell (2) |
| `vaultUnwrapFile` | `src/blocks/catalog/vault.js` | io (1), shell (1) |
| `vaultVerify` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultWipe` | `src/blocks/catalog/vault.js` | shell (1) |
| `vaultWrapFile` | `src/blocks/catalog/vault.js` | io (1), shell (1) |

## Зависимости

Слой: 2. Объявлено в `depends`: kernel, geometry, model, uikit, io. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 5 / 8 | ок |
| kernel | 0 | 3 / 3 | ок |
| model | 1 | — | объявлено, не используется |
| io | 2 | 1 / 3 | ок |
| uikit | 2 | 1 / 2 | ок |
| shell | 4 | 1 / 1 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 1 / 1 | 25 / 46 |
| layer | импорт из более высокого слоя | 1 / 1 | 4 / 6 |
| state | запись в чужой ключ S | — | 2 / 2 |
| cycle | обратные рёбра циклов | 1 / 1 | 16 / 32 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/catalog/assets.js` | 688 | Asset store (IndexedDB) for imported 3D models and thumbnails, built-in procedural catalogue items |
| `src/blocks/catalog/backbox.js` | 42 | The backboxes of sockets and switches as records of the model library: the section «electrical», the type `backbox` (solid walls) and `backboxh` (hollow walls,… |
| `src/blocks/catalog/cafe-lib.js` | 121 | Built-in café furniture set («Кафе»): the registry of the parametric recipes (cafe-seating.js, cafe-tables.js) and the lazy catalogue records made from them |
| `src/blocks/catalog/cafe-parts.js` | 386 | Geometry helpers of the café furniture recipes: lofts of rounded rectangles (seats, table tops, tapered legs), bodies of revolution (pedestals, poufs, pots), t… |
| `src/blocks/catalog/cafe-seating.js` | 1135 | Recipes of the café seating: chairs, bar stools, armchairs, poufs, sofas and banquettes |
| `src/blocks/catalog/cafe-tables.js` | 1004 | Recipes of the café tables (round, square, rectangular, communal), bar and high tables, coffee and side tables and the other café items (bar counter, pastry di… |
| `src/blocks/catalog/converter-host.js` | 150 | «Контур Конвертор» inside Kontur |
| `src/blocks/catalog/index.js` | 47 | Публичный API блока catalog; генерируется tools/imports.js — не править вручную |
| `src/blocks/catalog/model-db.js` | 74530 | Database of the manufacturer models (records without geometry: section › type › brand › model › article); generated by tools/models.js from models/src (model.j… |
| `src/blocks/catalog/model-find.js` | 74 | «Row of the specification → record of the model library»: by the article (the field `art` of the row, or a token of its name such as «TECE 760020 …», «Poloplas… |
| `src/blocks/catalog/model-lib.js` | 254 | Library of manufacturer models (OBJ from SketchUp, baked by tools/models.js into dist/models/<id>.kmb and, for hosts that limit the number of files or serve on… |
| `src/blocks/catalog/skins.js` | 234 | User models in place of the built-in graphics of factory items ("свои модели изделий") |
| `src/blocks/catalog/vault.js` | 329 | Encryption of what the program keeps and saves |

Итого: 13 модулей, 78994 строк.
<!-- auto:end -->

## Инварианты

- Проект в браузере, прикреплённые файлы и ключ агента хранятся зашифрованными, AES-GCM 256 (core/vault.js; ARCHITECTURE, v58).
- Без пароля ключ — ключ браузера: создаётся один раз, хранится в IndexedDB как неизвлекаемый CryptoKey (core/vault.js).
- С паролем проекта ключ выводится из пароля (PBKDF2-SHA-256) и живёт только в памяти. Пароль нигде не хранится и не восстанавливается (ARCHITECTURE, v58).
- С паролем выгрузка проекта в открытый JSON запрещена (ARCHITECTURE, v58).
- Каталог моделей хранится открыто: это библиотека, а не проект (ARCHITECTURE, v58).
- Модель в слоте садится по якорям, если их виды совпадают с точками подключения слота, иначе по габариту. Остальное — раскладка, трубы, спецификация — остаётся заводским (core/skins.js, заголовок).
- Назначения «своих моделей» хранятся в браузере рядом с каталогом, а не в проекте (ARCHITECTURE, v57).
- Элемент, сохранённый или удалённый в конверторе, сразу попадает в каталог или уходит из него (io/converter-host.js, заголовок).
- Модель производителя не входит в проект и в основной файл: в основном файле только записи базы (`model-db.js`, генерируется `tools/models.js` из `models/src/**/model.json`, руками не правится), геометрия — отдельные файлы `dist/models/<id>.kmb` (model-lib.js), для страницы-артефакта ещё пакеты `dist/models/<пакет>.pak.txt`.
- `libModel(id)` синхронна: отдаёт готовую модель или `null` и запускает загрузку один раз; кэш по id; готовность — событие шины `libmodel`. Ошибка загрузки (нет файла, офлайн-сборка, `file://`) тихая: одно сообщение в консоль, у изделия остаётся процедурная графика. Код изделия не должен падать без модели (model-lib.js, заголовок).
- У изделия с моделью только модель производителя, на любом расстоянии: выбора графики и дальнего LOD нет; процедурная графика — только пока файл загружается и когда загрузка невозможна; логика изделия (порты, расчёты, проверки, спецификация) не зависит от того, загружена модель или нет.
- Хранилище: PBKDF2 600 000 (`VAULT_IT`), число итераций хранится в записи и в файле (формат 2); под паролем свои модели каталога хранятся зашифрованными (`vaultAssetOut`). Адресат `postMessage` конвертора — свой origin (`kcvOrigin`).
- Набор «Кафе» хранится рецептами, а не мешами: запись `b_cf_<id>` мала (карточка, свойства, `cls`), а `meshes`, `bbox`, `hull`, `tris` — неперечислимые ленивые свойства, строятся вместе при первом обращении с фиксированной тесселяцией (`CAFE_TQK`), поэтому миниатюра не зависит от качества вида. Запись встроенная: в проект и в файл каталога не пишется; из IndexedDB берётся только пользовательская правка и миниатюра (`cafeBind`), миниатюра другой версии рецептов (`CAFE_VER`) сбрасывается.
- Соглашение набора: лицо изделия к −y, спинка к +y; начало — центр габарита на плане, низ на z=0; поверхность сиденья и столешницы названа деталью «Сиденье» / «Столешница» и лежит на заявленной высоте (450 / 650 / 750 — сиденье; 750 / 1050 / 1100 — стол). Контур на плане — выпуклая оболочка проекции.

## Типовые задачи → куда смотреть

- шифрование, ключи, пароль проекта → src/blocks/catalog/vault.js (интерфейс: src/ui/vault-ui.js)
- ассеты, миниатюры, IndexedDB, встроенные изделия → src/blocks/catalog/assets.js
- слоты «своих моделей» и посадка моделей → src/blocks/catalog/skins.js (панель: src/ui/skins-panel.js)
- Контур Конвертор внутри программы и общая библиотека → src/blocks/catalog/converter-host.js
- мебель для кафе, подкатегории, коды `КФ-…` → src/blocks/catalog/cafe-lib.js (`CAFE_SUBS`, `cafeAssets`); фильтр подкатегории в окне каталога → src/ui/catalog.js (`catSub`)
- **Добавить модель в набор «Кафе».** Функция-рецепт `cf…(mb, …)` в cafe-seating.js или cafe-tables.js (строится из примитивов cafe-parts.js и `MB`), запись `{id, name, sub, w, d, h, seat|top, mat, ifc, tags, build}` в `cafeSeating()` / `cafeTables()`; заявленные `w×d×h` проверяет тест 400 (допуск 2 мм), версию `CAFE_VER` поднять, если изменилась геометрия готовой модели. Тесты 400–403; снимки `tests/out/cafe-*.png`.
- каталог как открытая библиотека, сохранение и загрузка → src/blocks/io/library.js (см. блок io)
- модели производителей, загрузчик, база → src/blocks/catalog/model-lib.js, model-db.js; сборщик → tools/models.js
- **Добавить модель производителя.**
  1. Положить `model.obj`, `model.mtl` (и текстуры, если есть) в `models/src/<раздел>/<тип>/<id>/`; id — «производитель-артикул», например `tece-9300000`.
  2. Написать рядом `model.json` (образец — `models/src/plumbing/inst/tece-9300000/model.json`): `id`, `section`, `type`, `brand`, `series`, `art`, `name`, `default`; `axes` — поворот осей модели к осям Контура (x вдоль стены, y к помещению, z вверх; мм); `skipMats`; `materials` (цвет и название части); `parts` — выделенные части (по материалу, связной компоненте, рамке; `clipZ` обрезает, `split` разрезает часть на нижнюю и верхнюю); `ports` — точки подключения в осях модели (`s` — система, `d`, `p`, `dir`; у точки, по которой совмещают, `align: true`; у подвода, который зеркалится, `mirrorX`).
  2в. Начало координат и данные генератора: `origin` (точка файла в мм после единиц, которая становится нулём; порты — в тех же координатах файла) и `meta` (произвольный объект, переносится в запись базы) — образец семейства коллекторных моделей `models/src/plumbing/mf*/tece-*` и скрипт `tools/gen-tece-mf.js`.
  2а. У инсталляции описать ножки: `legs` в `model.json` (`foot` — часть, что стоит на основании, `leg` — часть, что едет с рамой, `split` у `foot`, `sole`, `frameBot`, `travel`, `tubes` — сечение выдвижной трубки) — генератор строит ножки по нему, без констант модели в коде.
  2б. Если у модели исходные единицы — метры, а оси не совпадают с осями Контура, указать `units: "m"` (также `cm`, `mm` по умолчанию) и `axes` (например `["x","z","y"]` — модель с осью Y вверх и Z из стены); лишнюю часть модели (кусок стены, подложка), которую не надо строить, описать частью с `drop: true` (выбор по материалу, компоненте `comp` и рамке `box` — условия складываются по «И»; проверить рамку и компоненту по габариту части в заголовке файла и тестом, что от корпуса ничего не потеряно); у части можно задать `tag` (название детали в 3D) и `col` (цвет). Часть, скрытая в стене, — `embed: {part}`: сборщик пишет в запись базы её габарит и глубину от лицевой плоскости (`embed.box`, `embed.depth`) — по ним генератор строит нишу без загрузки геометрии (образец — `models/src/plumbing/shs/grohe-smartcontrol-3/model.json`). Габарит каждой части пишется в заголовок файла (`parts[].box`).
  3. `node tools/models.js` — файл `dist/models/<id>.kmb` (≤ 0,6 МБ), её место в пакете `.pak.txt` и запись в `model-db.js` (с `pk`, `o`, `n`) (закоммитить обе вещи: исходники и `model-db.js`; `dist` не коммитится).
  4. Совместить точки подключения: сдвиг модели — по оси выпуска (порт `align`) к оси выпуска изделия и по лицевой плоскости; проверить по снимкам с маркерами портов (`tests/regression/195-model-lib-browser.test.js`, `tests/out/b-ports-*.png`).
  5. В блоке дисциплины — запись справочника с полем `model: '<id>'` и размерами по модели, и функция сборки модели в генераторе изделия (образец — `buildInstModel` в blocks/plumbing/sanitary-lib.js): `libModel(id)` → `libModelPut(mb, m, ['часть'], (x, y, z) => […])`; регулируемые и линейные части строит генератор (ножки — `buildInstLegs` по `legs`); `k3` изделия включает `libModelReady(id)`.
  6. Тест по образцу `tests/regression/194-model-lib.test.js` (инсталляция) или `196-model-smartcontrol.test.js` + `197-model-smartcontrol-browser.test.js` (встраиваемый набор); строка в `tests/blocks.json`.

- **Профиль-сечение и крепёж профиля (TECEprofil 9000000, уголок 9010002).** Часть `"profile": {"axis": "z"}` в `model.json` — в `.kmb` только сечение, длину строит `core/profile.js` (`profileExtrude`); уголок — обычная модель с портами посадки `faceA` / `faceB` и кончиками лапок `lugA1/2`, `lugB1/2` (`profileAngle`; лапки заходят в пазы `groove1…4` профиля); тесты 240, 241. Карточки — `docs/MODELS.md`; тесты `198-model-profile.test.js`, `199-model-profile-browser.test.js`.

## Тесты

`npm test -- catalog` — тестов в блоке по tests/blocks.json: 10 (400–403 — набор «Кафе»).
