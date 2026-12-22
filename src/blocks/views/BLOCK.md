# Блок views — Виды и листы

Слой: 3b. Зависит от: kernel, geometry, model, commands, view2d, view3d, spec, building, drafting.

## Назначение

Виды и листы: виды плана, разрезов, фасадов и узлов (views.js, view3-entities.js, node.js, pie3d.js) и видовой домик для смены точки зрения (viewcube.js, viewcube3d.js).

Листы проекта с рамкой и штампом по ГОСТ Р 21.101: модель листа (sheet-model.js), интерфейс листа (sheet-ui.js), отрисовка (sheet-render.js), редактор штампа (stamp-editor.js).

Оформление альбома (album-model.js, album-render.js, album-ui.js): шаблон листа «Альбом» (полосы сверху и снизу вместо рамки ГОСТ, `S.x.proj.album`, поле листа `album` — блок), окно «Оформление альбома…», шаблоны оформления (localStorage и файл .json), титул и содержание, выгрузка одного альбома, альбом спецификации A4 вертикально (`specAlbumDoc`, `openSpecAlbum`; вызывается кнопкой вкладки «Спецификация» через `uiHooks.specAlbum`). Старые листы со штампом ГОСТ не меняются: данные оформления читаются без записи в проект (`albumData`).

Окна видов листа «как в AutoCAD» (sheet-win.js, sheet-win-ui.js): вход двойным щелчком в план, разрез, развёртку, узел, 3D-вид и вставленный чертёж; колесо — масштаб в точке курсора, СКМ — сдвиг, у 3D левая кнопка — орбита; масштаб из списка и свой, поворот содержимого, замок вида, окно сложной формы (контур), правка рамки ручками без сдвига содержимого.

Программный 3D для видовых экранов листа (soft3d.js, sbox-view.js), генерируемые схемы щита (schemes.js), заметки с объекта и режим AR (blocks/views/ar/ar, blocks/views/ar/ar-notes). AR — подблок views/ar.

AR (подблок views/ar): перекрестие в центре экрана — луч по сцене модели, объект под ним подсвечивается, внизу плашка (название, слой, ключевые данные), «Выбрать» или касание выделяет объект (ar-focus.js); у выделенной трубы или провода — путь и течение (view3d/flow-fx); кнопка «+ Заметка» ставит заметку в точку под перекрестием.

Сеанс AR (ar.js): всё состояние лежит в одном объекте `AR`, `arStart` и `arStop` сбрасывают его целиком (`freshAR` / `resetAR`), поэтому панель, фокус, плашка и привязка прошлого сеанса не переживают выход. Запуск идёт под флагом `starting` (ставится до первого `await`: двойное касание на iOS не открывает второй вид) и под токеном сеанса `SID`: после каждого `await` (разрешение датчиков, камера) проверка, что сеанс тот же, иначе дорожки камеры останавливаются и запуск прекращается. Рендерер AR один на всю жизнь страницы (`arRenderer`) — новый на каждый вход съедал контексты WebGL. «Отмена» привязки возвращает положение камеры и матрицу мира. Скорость джойстика — метры в секунду. Плавающие элементы раскладывает `arLayout` (переменные CSS `--ar-top`, `--ar-bar`, `--ar-bot`, `--ar-msgb` на `#arView`): панели начинаются под кнопками и статусом, заканчиваются над плашкой объекта, подсказка не лежит на перекрестии; в ландшафте панель стоит справа на всю высоту, кнопки идут одной строкой. Касание картинки при открытой панели закрывает панель и больше ничего не делает. Причина, почему камера не включилась, хранится в `AR.camErr` и показывается в статусе и первым сообщением.

Ведомости на листах и окно «Ведомости» (`ved-ui.js`, команда `ВЕДОМОСТИ`; данные и правила — блок spec, `ved-model.js`): дерево категорий с поиском, живой предпросмотр, настройка столбцов / отбора / группировки / сортировки / вида, «На лист…», XLSX, CSV. Ведомость на листе — элемент `spec` с `src.vid` и `src.part` (`addVedItem`, `vedSheetSync`, `vedToSheet` в sheet-ui; `drawVed` в sheet-render; `vedItems`, `vedSizesOf` в sheet-model): перенос по высоте окна с повтором шапки и «Продолжение ведомости …», часть — колонка справа или следующий лист. Печать / PDF и комплект HTML кладут таблицу текстом поверх картинки листа (`vedSheetHtml`, `drawSheet(…, { noVed: true })`), DXF — текстом. Старая таблица спецификации (`spec` без `vid`) рисуется как раньше; её разделы теперь берутся из `specRowsPriced`.

Камера проекта (`camera.js`, числа — `cam-math.js`; элемент `cam`, команда `КАМЕРА`): нацеленная или свободная, фокусное ↔ угол (кадр 36 мм), формат кадра, плоскости отсечения, коррекция вертикалей; ручки на плане (позиция, цель, края конуса → фокусное); «Вид из камеры» ставит камеру 3D-окна (`setCamView` в view3d/scene.js: объектив, рамка, безопасные рамки, сдвиг объектива), камера проекта меняется только «Обновить камеру из вида» (`camViewUpdate`); источник рендера на лист `c:<id>` (`pic3dCam`, `camSheetCfg`, опции `near` / `far` / `vc` у `camOf` soft3d.js).

Изображения на листах (`pic-store.js`, `sheet-pic.js`; элемент листа `t: 'pic'`, не путать с чертежом `img`): загруженная картинка (PNG / JPEG / WebP по содержимому, SVG растеризуется; перетаскивание, `paste`, выбор файла, камера телефона) или рендер 3D (`pic3dAdd`, камера `src.cam`, `pic3dUpdate`). Разрешение рендера — по размеру кадра и dpi (150 / 200 / 300, по умолчанию 300; `picRenderPx`, выбор — `picDpiPref` и `it.dpi`); предел: длинная сторона 5000 px, 18 млн px и `MAX_TEXTURE_SIZE` видеокарты (`picGpuMax`), на телефоне 2400 px и 4 млн px с сообщением; большой кадр снимается плитками и склеивается без швов; ход — окно `progressStart` с «Отмена». Данные — в хранилище проекта `S.x.pics` (ключ — хэш содержимого, одна картинка — одна запись, только data:image/png|jpeg|webp), элемент хранит ссылку `src.ref` и кадр (`fit`, `cz`, `cu`, `cv`, `rot`). Хранилище не входит в шаги отмены (`UNDO_SKIP` в core/history.js) и не попадает в файл, если картинку не использует ни один элемент (`uiHooks.docPrune`). Рисует `drawPicItem` (sheet-render), в DXF — только рамка и подпись; печать и PNG ждут загрузки картинок (`picReady`).

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:

| Ключ | Читают | Пишут |
|---|---|---|
| `S.x.proj` | drafting 2 | — |
| `S.x.clip` | view3d 9, drafting 5 | drafting 1 |
| `S.x.ascale` | drafting 7, shell 5, io 2 | drafting 3 |
| `S.x.arNotes` | — | — |
| `S.x.ar` | — | — |
| `S.x.planView` | — | — |
| `S.x.pics` | — | — |
| `S.x.files` | — | — |
| `S.x.help` | — | — |

Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === '…'`, `switch`, `includes`), и число проверок:

| Тип | Проверяют вне блока |
|---|---|
| `view3` | building 2, drafting 1, hvac 1, model 1 |
| `arpt` | — |
| `cam` | — |

## Публичный API

Точка входа блока — `src/blocks/views/index.js` (124 имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (163 из 287) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `albumData` | `src/blocks/views/album-model.js` | shell (1) |
| `albDocHTML` | `src/blocks/views/album-render.js` | shell (1) |
| `albumSheetsDoc` | `src/blocks/views/album-ui.js` | shell (1) |
| `openAlbumEditor` | `src/blocks/views/album-ui.js` | shell (1) |
| `openSpecAlbum` | `src/blocks/views/album-ui.js` | shell (1) |
| `specAlbumDoc` | `src/blocks/views/album-ui.js` | shell (1) |
| `arStart` | `src/blocks/views/ar/ar.js` | shell (1) |
| `arState` | `src/blocks/views/ar/ar.js` | shell (1) |
| `vrAim` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrPanelModel` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrPress` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrRefreshButton` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrStart` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrState` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrStop` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrTeleport` | `src/blocks/views/ar/vr.js` | shell (1) |
| `vrTurn` | `src/blocks/views/ar/vr.js` | shell (1) |
| `camAspectOf` | `src/blocks/views/cam-math.js` | shell (1) |
| `camCutPlane` | `src/blocks/views/cam-math.js` | shell (1) |
| `camFFromEdge` | `src/blocks/views/cam-math.js` | shell (1) |
| `camPose` | `src/blocks/views/cam-math.js` | shell (1) |
| `fFromFov` | `src/blocks/views/cam-math.js` | shell (1) |
| `fovFromF` | `src/blocks/views/cam-math.js` | shell (1) |
| `camById` | `src/blocks/views/camera.js` | shell (1) |
| `camList` | `src/blocks/views/camera.js` | shell (1) |
| `camMenuFill` | `src/blocks/views/camera.js` | shell (2) |
| `camMenuItems` | `src/blocks/views/camera.js` | shell (1) |
| `camNew` | `src/blocks/views/camera.js` | shell (1) |
| `camSheetCfg` | `src/blocks/views/camera.js` | shell (1) |
| `camShotSave` | `src/blocks/views/camera.js` | shell (1) |
| `camViewEnter` | `src/blocks/views/camera.js` | shell (1) |
| `camViewExit` | `src/blocks/views/camera.js` | shell (1) |
| `camViewState` | `src/blocks/views/camera.js` | shell (1) |
| `camViewUpdate` | `src/blocks/views/camera.js` | shell (1) |
| `HELP_KINDS` | `src/blocks/views/help-store.js` | shell (1) |
| `helpAdd` | `src/blocks/views/help-store.js` | shell (1) |
| `helpDel` | `src/blocks/views/help-store.js` | shell (1) |
| `helpFor` | `src/blocks/views/help-store.js` | shell (1) |
| `helpItems` | `src/blocks/views/help-store.js` | shell (1) |
| `helpPosKey` | `src/blocks/views/help-store.js` | shell (1) |
| `helpQrToSheet` | `src/blocks/views/help-store.js` | shell (1) |
| `helpReadFile` | `src/blocks/views/help-store.js` | shell (1) |
| `helpUrlOk` | `src/blocks/views/help-store.js` | shell (1) |
| `helpVideo` | `src/blocks/views/help-store.js` | shell (1) |
| `mfIsoDrawing` | `src/blocks/views/mf-iso.js` | shell (1) |
| `mfIsoState` | `src/blocks/views/mf-iso.js` | shell (1) |
| `nodeState` | `src/blocks/views/node.js` | view2d (1) |
| `fileGet` | `src/blocks/views/pic-store.js` | shell (1) |
| `picAdd` | `src/blocks/views/pic-store.js` | shell (1) |
| `picGet` | `src/blocks/views/pic-store.js` | shell (2) |
| `picPurge` | `src/blocks/views/pic-store.js` | shell (1) |
| `picStats` | `src/blocks/views/pic-store.js` | shell (1) |
| `renderPie3D` | `src/blocks/views/pie3d.js` | shell (1) |
| `wallLayers3D` | `src/blocks/views/pie3d.js` | shell (1) |
| `QR_DESIGN` | `src/blocks/views/qr.js` | shell (1) |
| `qrDesignNorm` | `src/blocks/views/qr.js` | shell (1) |
| `qrPicture` | `src/blocks/views/qr.js` | shell (1) |
| `qrPngUrl` | `src/blocks/views/qr.js` | shell (1) |
| `qrStickers` | `src/blocks/views/qr.js` | shell (1) |
| `elecSchemeSvg` | `src/blocks/views/schemes.js` | electrical (1) |
| `addSheet` | `src/blocks/views/sheet-model.js` | samples (4), hvac (1), shell (1) |
| `proj` | `src/blocks/views/sheet-model.js` | samples (4), io (2), shell (1) |
| `shCur` | `src/blocks/views/sheet-model.js` | shell (1) |
| `shInner` | `src/blocks/views/sheet-model.js` | hvac (1) |
| `shSize` | `src/blocks/views/sheet-model.js` | io (1), shell (1) |
| `vedItems` | `src/blocks/views/sheet-model.js` | shell (1) |
| `vedSizesOf` | `src/blocks/views/sheet-model.js` | shell (1) |
| `VP_PRESET` | `src/blocks/views/sheet-model.js` | drafting (1) |
| `VP_PRESET_N` | `src/blocks/views/sheet-model.js` | drafting (1) |
| `withLv` | `src/blocks/views/sheet-model.js` | io (2) |
| `addPicItem` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `PIC_RENDER` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `pic3dAdd` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `pic3dUpdate` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picDpi` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picDpiPref` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picFromFile` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picGpuMax` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picImportFiles` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picOnDrop` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picOnPaste` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picRenderPx` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picReplace` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `picTiles` | `src/blocks/views/sheet-pic.js` | shell (1) |
| `camGeo` | `src/blocks/views/sheet-render.js` | shell (1) |
| `camRasterX` | `src/blocks/views/sheet-render.js` | shell (1) |
| `camSnaps` | `src/blocks/views/sheet-render.js` | shell (1) |
| `drawSheet` | `src/blocks/views/sheet-render.js` | io (1) |
| `imgsReady` | `src/blocks/views/sheet-render.js` | shell (1) |
| `SHT` | `src/blocks/views/sheet-render.js` | io (1), shell (1) |
| `addCamVp` | `src/blocks/views/sheet-ui.js` | hvac (1), shell (1) |
| `addImg` | `src/blocks/views/sheet-ui.js` | samples (3), shell (1) |
| `addMfIsoSheet` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `addPlanVp` | `src/blocks/views/sheet-ui.js` | hvac (1), samples (1), shell (1) |
| `addSpec` | `src/blocks/views/sheet-ui.js` | samples (1), shell (1) |
| `addStarterSet` | `src/blocks/views/sheet-ui.js` | samples (4), shell (1) |
| `addVedItem` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `addViewVp` | `src/blocks/views/sheet-ui.js` | samples (1), shell (1) |
| `enterMS` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `exitMS` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `goSheet` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `mfIsoToSheet` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `mkDim3` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `setHTML` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `sheetCanvas` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `sheetsHTML` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `vedSheetHtml` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `vedSheetSync` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `vedToSheet` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `vpArchDims` | `src/blocks/views/sheet-ui.js` | shell (1) |
| `winRotGet` | `src/blocks/views/sheet-win.js` | shell (2) |
| `winRotSet` | `src/blocks/views/sheet-win.js` | shell (1) |
| `entTris` | `src/blocks/views/soft3d.js` | io (2), view2d (1) |
| `geoVer` | `src/blocks/views/soft3d.js` | shell (1) |
| `openVed` | `src/blocks/views/ved-ui.js` | shell (2) |
| `vedUiState` | `src/blocks/views/ved-ui.js` | shell (1) |
| `bindCats` | `src/blocks/views/views.js` | view3d (1) |
| `catsUI` | `src/blocks/views/views.js` | view3d (1) |
| `openViews` | `src/blocks/views/views.js` | shell (3), building (1) |
| `sceneVis` | `src/blocks/views/views.js` | view3d (1) |
| `viewsList` | `src/blocks/views/views.js` | shell (2) |
| `vwExtra` | `src/blocks/views/views.js` | view3d (1) |
| `vwOf` | `src/blocks/views/views.js` | shell (1) |
| `ascaleSet` | `src/blocks/views/views-api.js` | shell (2) |

## Зависимости

Слой: 3b. Объявлено в `depends`: kernel, geometry, model, uikit, routing, commands, view2d, view3d, spec, building, drafting. Колонка «Импортов» — модулей блока / имён.

| Блок | Слой | Импортов | Состояние |
|---|---|---|---|
| geometry | 0 | 16 / 46 | ок |
| kernel | 0 | 13 / 31 | ок |
| model | 1 | 28 / 143 | ок |
| catalog | 2 | 1 / 1 | мимо depends |
| commands | 2 | 9 / 17 | ок |
| routing | 2 | 1 / 3 | ок |
| spec | 2 | 4 / 27 | ок |
| uikit | 2 | 18 / 49 | ок |
| view2d | 2 | 14 / 52 | ок |
| view3d | 2 | 10 / 60 | ок |
| building | 3a | 12 / 63 | ок |
| drafting | 3a | 4 / 4 | ок |
| electrical | 3b | 3 / 3 | мимо depends, между 3b |
| finishes | 3b | 2 / 3 | мимо depends, между 3b |
| furniture | 3b | 2 / 5 | мимо depends, между 3b |
| hvac | 3b | 1 / 7 | мимо depends, между 3b |
| plumbing | 3b | 1 / 1 | мимо depends, между 3b |
| shell | 4 | 7 / 14 | мимо depends, выше слоем |

## Нарушения границ

Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:

| Вид | Что | Исходящие | Входящие |
|---|---|---|---|
| depends | импорт мимо depends | 17 / 34 | 9 / 23 |
| layer | импорт из более высокого слоя | 7 / 14 | 7 / 18 |
| 3b | импорт между блоками слоя 3b | 9 / 19 | 2 / 5 |
| state | запись в чужой ключ S | — | 2 / 4 |
| type | проверка чужого типа | 43 / 77 | 4 / 5 |
| cycle | обратные рёбра циклов | 16 / 33 | 7 / 18 |

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/blocks/views/album-model.js` | 400 | Album design (оформление альбома) as data: the brand of the title page, the bands and the stamp of the «Альбом» sheet template (studio, object, album type line… |
| `src/blocks/views/album-render.js` | 321 | Markup of the album pages (HTML, millimetres): the title page (background picture between two bands, three centred lines, programs and revision / date in the b… |
| `src/blocks/views/album-ui.js` | 440 | Windows of the album design: the editor «Оформление альбома…» (fields on the left, live preview of the title, the contents and a sheet on the right, pictures b… |
| `src/blocks/views/ar/ar-focus.js` | 181 | Объект «под перекрестием» в AR: луч из центра камеры по сцене модели находит элемент, он подсвечивается (hover-fx блока view3d), внизу экрана плашка с название… |
| `src/blocks/views/ar/ar-notes.js` | 425 | Заметки с объекта |
| `src/blocks/views/ar/ar.js` | 1760 | Дополненная реальность в браузере телефона, без приложений и сервера |
| `src/blocks/views/ar/vr.js` | 742 | VR в шлеме (Meta Quest 3 и другие WebXR-шлемы): сессия `immersive-vr`, модель в масштабе 1:1 |
| `src/blocks/views/cam-math.js` | 273 | The camera of the project («Камера», element `cam`) as pure numbers, no DOM and no three.js: focal length ↔ field of view (frame width 36 mm), the frame format… |
| `src/blocks/views/camera.js` | 660 | «Камера» (element `cam`, `XT.cam`): a targeted camera (position + target) or a free one (position + direction) with the focal length, the frame format, the cli… |
| `src/blocks/views/help-store.js` | 216 | The help of an element or a position of the specification (task 13): the materials the owner attaches — a link (YouTube, the site of the maker, any address), a… |
| `src/blocks/views/mf-iso.js` | 313 | The output graphic of a collector node on a sheet: an isometric picture of the node in the style of the manufacturers' assembly drawings (white background, thi… |
| `src/blocks/views/node.js` | 132 | Node views: wall build-up at large scale |
| `src/blocks/views/pic-store.js` | 329 | Pictures of the project for the sheets (item `t: 'pic'`): the one store of the document `S.x.pics` and the geometry of a picture in its frame |
| `src/blocks/views/pie3d.js` | 593 | Wall "pie" in 3D and layered walls for views |
| `src/blocks/views/qr.js` | 563 | QR code of the help page of an element (task 13): the encoder of the standard ISO/IEC 18004 (byte mode, UTF-8, error correction L / M / Q / H, versions 1–10, t… |
| `src/blocks/views/sbox-view.js` | 361 | «3D-вид с секущим кубом» — обычный (не инженерный) 3D-вид как в Revit: модель внутри секущего куба, тонировка материалов с чёрными кромками или «скрытые линии»… |
| `src/blocks/views/schemes.js` | 179 | Generated schemes for sheets: the single-line diagram of the apartment panel (input, main switch, meter, surge protection, fire RCD, the bus, every group with… |
| `src/blocks/views/sheet-model.js` | 344 | Project sheets (раздел «Проект»): the template (format, orientation, frame, title block per ГОСТ Р 21.101 form 3, short form for the following sheets, studio b… |
| `src/blocks/views/sheet-pic.js` | 765 | The item «Изображение» of a sheet (`t: 'pic'`, not the drawing `img` of the program): a loaded picture or a render of the 3D view in a frame with a title and a… |
| `src/blocks/views/sheet-render.js` | 1307 | Drawing of a sheet into the current 2D context, paper coordinates through the plan view (sheet mode): the paper, frame and title block, plan viewports (the mod… |
| `src/blocks/views/sheet-ui.js` | 2806 | Раздел «Проект»: sheet mode in the main canvas |
| `src/blocks/views/sheet-win-ui.js` | 212 | Interface of the windows of sheet viewports: the rows of the view panel (scale from the list or a free one, angle, lock, «Войти», «Вписать», «Контур», «Прямоуг… |
| `src/blocks/views/sheet-win.js` | 380 | Windows of sheet viewports «as in AutoCAD»: the content of a viewport (a plan, a camera view, an inserted drawing) has a centre, a scale and an angle that are… |
| `src/blocks/views/soft3d.js` | 1481 | Software renderer of the model for sheet viewports (sections, elevations, 3D views): the geometry is collected as raw meshes from the element builders (view3d/… |
| `src/blocks/views/stamp-editor.js` | 270 | User-made title block (штамп): a set of cells {x, y, w, h, t, sz, al, b, lw} in millimetres from the lower-left corner of the stamp, with field tokens in the t… |
| `src/blocks/views/ved-ui.js` | 476 | The window «Ведомости» (command ВЕДОМОСТИ): on the left the tree of the categories with the search (the ready tables of the project and the templates of the so… |
| `src/blocks/views/view3-entities.js` | 367 | View entities: horizontal and complex sections, 3D boxes |
| `src/blocks/views/viewcube.js` | 396 | Видовой домик: простой дом с двускатной крышей, подписи стен, кольцо компаса (С/Ю/З/В) и кнопка «Домой» |
| `src/blocks/views/viewcube3d.js` | 85 | Видовой домик в углу основного 3D-окна: показывает, откуда смотрит камера; щелчок по стене / крыше / ребру / углу / букве компаса плавно поворачивает камеру во… |
| `src/blocks/views/views-api.js` | 12 | Writes into the key S.x.ascale that the block `views` owns, as a function: other blocks call it instead of assigning the key themselves |
| `src/blocks/views/views.js` | 1061 | Project views (plans, sections, elevations, nodes) and visibility of components |

Итого: 31 модулей, 17850 строк.
<!-- auto:end -->

## Инварианты

- Координаты листа — миллиметры от левого нижнего угла листа, ось y направлена вверх (blocks/views/sheet-model, заголовок).
- Шаблон, листы и элементы листа хранятся в S.x.proj (ARCHITECTURE, раздел 2 и «Листы»).
- Вид на листе берёт слои и аннотации своей стадии (blocks/drafting/stages, заголовок).
- Заметки с объекта лежат отдельно от чертежа, в S.x.arNotes (blocks/views/ar/ar-notes, заголовок).
- Программный 3D ставится на лист без изменений того же вида (blocks/views/sbox-view, заголовок).
- AR: привязка к помещению — три точки на полу (команда AR-ТОЧКИ, A, B, C) (blocks/views/ar/ar, заголовок).
- Содержимое окна вида — центр, масштаб и угол, записанные в элементе листа: план — `src.cx / src.cy / scale / rot`; камера — `src.tgt / scale` (перспектива — `src.dist`) / `src.dir / rot`; чертёж — `vw {z, cx, cy}` / `rot`. Новые поля необязательны: у вида без них прежнее поведение, `migrate.step` не нужен (blocks/views/sheet-win, заголовок).
- Один вход в окно — один шаг отмены: `pushUndo()` берётся перед первым изменением, `changed()` — при выходе (`winTouch`, `winCommit`); бумага при этом не двигается — в окне `view` — вид содержимого (`winView` / `winPaper`), а `SHT.pv` — неподвижный вид бумаги.
- Рамка и лист не поворачиваются: угол окна — `it.rot` (рад, против часовой стрелки вокруг центра рамки); план рисуется через `winAngSet` + `rotBegin` (view2d), камера — повёрнутым растром, чертёж — `ctx.rotate`. Бумага рисуется без угла окна (`drawSheet`, `renderHooks.sheet.draw`).
- Рамка правится ручками (`keepStart` / `keepEnd`): модель не сдвигается относительно бумаги, масштаб сохраняется; для окна с контуром `it.poly` (точки бумаги, мм) рамка `x, y, w, h` — габарит контура, отсечение — в `drawSheet` (экран, печать, PDF).
- Замок вида — `it.vlock`: запрещает сдвиг, масштаб и поворот содержимого (колесо, СКМ, список масштабов, «Вписать», поворот, куб); ручки рамки работают; значок рисует `ui()` листа, на печать не идёт. Не путать с `it.lock` («закрепить» — рамка не двигается).
- Типы sect и node во владении views не указаны: views только читает их из drafting (block.json, notes).
- AR: заметка ставится только после привязки модели (три точки); без неё кнопка «+ Заметка» объясняет причину, а не молчит. Точка заметки — на поверхности объекта под перекрестием (иначе на полу), `ent` — объект, снимок — кадр камеры в момент нажатия (если кадр есть) (blocks/views/ar/ar, `arNoteHere`).
- Подсветка наведения и пути не участвует в выборе лучом: объекты эффектов помечены `userData.fx` (`isFx` в ar.js).
- Отметки заметок на плане рисуются, пока открыт список «Заметки с объекта…», или всегда при флажке «Показывать заметки на плане всегда» (`S.x.ar.planNotes`), с выноской: линия и текст заметки (ar-notes, `planOverlay`).

## Типовые задачи → куда смотреть

- справка элемента и позиции (ссылки, чертежи, инструкции, заметки), QR-код, наклейки → src/blocks/views/help-store (данные `S.x.help`, ключ позиции), src/blocks/views/qr (кодировщик ISO 18004 и дизайн картинки), склад файлов — src/blocks/views/pic-store (`S.x.files`); окно, значок в спецификации, раздел свойств, страница `#help=` — src/ui/help-ui (хук атласа `nav-element-help`)
- рисунок коллекторного узла на листе (изометрия на белом, цвета деталей, выноски, таблица позиций; источники листа `mfiso:asm:ID` / `mfiso:exp:ID`) → src/blocks/views/mf-iso.js (`mfIsoDrawing`, `mfIsoTable`), модель приходит хуком `mfIsoState.build` (plumbing/manifold-iso.js), лист — `addMfIsoSheet` / `mfIsoToSheet` в sheet-ui.js; тесты 761, 762
- лист, рамка и штамп → src/blocks/views/sheet-model, src/blocks/views/stamp-editor
- оформление альбома (данные, геометрия полос, шаблоны, нумерация внутри альбома, разбиение таблицы по страницам) → src/blocks/views/album-model; разметка титула, содержания, листа и таблиц → album-render; окна (редактор, выгрузка альбома, альбом спецификации) → album-ui; полосы на листе-холсте → `drawAlbumFrame` в sheet-render; тесты 860, 861
- строки спецификации для альбома → `albumSpecRows` (album-model) поверх `specRowsPlain` блока spec; после слияния с файлом цен переключить одну строку на `specRowsPriced`
- отрисовка листа и печать → src/blocks/views/sheet-render, src/blocks/views/sheet-ui
- вид плана, разреза, фасада, узла и видовой домик → src/blocks/views/views, src/blocks/views/node, src/blocks/views/viewcube
- заливка сечения вида («Заливка сечения»: по умолчанию / чёрная / по материалам) → cfg.fill в views.js (WebGL-виды: renderScene из view3d), camFill в sheet-render.js (программный soft3d: листы и 3D-вид с секущим кубом)
- 3D-вид с секущим кубом → src/blocks/views/sbox-view, src/blocks/views/soft3d
- окно вида: вход / выход, колесо, СКМ, орбита, масштаб, «Вписать», поворот, замок → src/blocks/views/sheet-win (`winOpen`, `winSync`, `winFit`, `winRotSet`, `winScaleSet`; хуки `uiHooks.vpView / vpFit / vpActive`), вход и выход — `enterMS` / `exitMS` в sheet-ui
- контур вида (окно сложной формы): команда ВИДКОНТУР, ручки вершин, «Прямоугольник» → src/blocks/views/sheet-win-ui (`mkVpClip`), `winContour` / `winRect` в sheet-win, ручки — `handles` в sheet-ui, отсечение — `drawSheet` в sheet-render
- строки панели вида (масштаб, угол, замок, кнопки окна) → `winPanelHTML` / `winPanelBind` в sheet-win-ui, `itemPanel` в sheet-ui
- схема щита на листе → src/blocks/views/schemes
- AR и заметки с объекта → src/blocks/views/ar/ar, src/blocks/views/ar/ar-notes, src/blocks/views/ar/ar-focus
- что под перекрестием, плашка, выбор в AR → src/blocks/views/ar/ar-focus (`arFocusTick`, `arSelectFocus`), луч — `arPickAt` в ar.js
- заметка в точке под перекрестием, форма, снимок → `arNoteHere` в ar.js, `uiHooks.arNoteForm` в ar-notes

## Тесты

`npm test -- views` — тестов в блоке по tests/blocks.json: 10.
