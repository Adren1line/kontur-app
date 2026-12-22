# Указатель блока heating — Отопление

Паспорт блока: `src/blocks/heating/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/heating/conv-model.js (112 строк)

The in-floor convector from the models of the library (Aquilo FMK, `heating/conv`, tools/gen-aquilo-fmk.js): the model of the nearest size is stretched to the…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `convClamp` | 16 | — | Size v clamped to the allowed stretch of the model size k (0,7…1,4) |
| `convModels` | 19 | — | Records of the convector models (those with the measured `meta`) |
| `convPick` | 26 | — | The record of the model closest to the width w and the depth d of the item (by the ratio of the sizes, within the range of the stretch whil… |
| `convSlats` | 40 | — | Number of the slats of the grille of a convector of the length L (the pitch of the model, the margins of the model at the ends) |
| `convReady` | 45 | в | Key of readiness of the model of the convector (for the 3D key: the item is rebuilt when the file arrives): '1' / '0', '' without models |
| `convMaps` | 54 | — | Maps of the points of the model into the frame of the item: { x, y, z } functions of one coordinate of the file |
| `convBuild` | 79 | в | Puts the convector into the mesh builder: the model (trough, exchanger with the stubs, end wall with the openings) stretched to the item an… |
| `convPorts` | 100 | в | Connection points of the convector in the frame of the item: the free ends of the two stubs of the exchanger (G½″ internal, by the catalogu… |

### src/blocks/heating/heating.js (1544 строк)

Heating: radiators and convectors (steel panel, sectional aluminium / bimetal / cast iron, tubular, vertical design, in-floor convectors with or without fan, l…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HEAT_CITY` | 65 | э | (hvac 1) |
| `heatCfg` | 79 | э | (hvac 1) |
| `roomTin` | 93 | — | Room temperature by its name (ГОСТ 30494 / СП 60 — допустимые значения для жилых помещений) |
| `RADK` | 111 | в |  |
| `radDefaults` | 120 | э | (samples 4, shell 1) |
| `radModel` | 143 | — | Geometry and output of a radiator / convector: { W (length along the wall), H, D, z0, Qn, dTn, n, name } |
| `radHold` | 208 | — | The typed bottom of a heater held inside its place: the top of the heater not above the top of the wall it hangs on (the slab over it), the… |
| `radQ` | 213 | — | Output at the project temperatures and the room temperature |
| `radPoly` | 220 | — |  |
| `radBuild` | 227 | — |  |
| `radValves` | 306 | — | Factory (procedural) valves of a radiator: used while the models of the fittings are not loaded |
| `radBrackets` | 370 | — | Wall brackets of a radiator |
| `radPanelCovers` | 387 | — | Top grille and side covers of a panel radiator |
| `wallU` | 433 | э | Thermal transmittance of a wall type, W/(m²·K), by its layers (hvac 1) |
| `winU` | 446 | э | (hvac 1) |
| `heatLoss` | 460 | э | Heat loss of a room (floor zone): exterior walls (no room on the other side), windows and doors in them, floor / ceiling to the outside, ve… (hvac 1) |
| `polyOverlapArea` | 592 | — | Overlap area of two polygons by sampling on a grid (mm²) — rooms and heating zones are simple shapes |
| `heatPanel` | 614 | э | (building 1) |
| `ufhK` | 661 | — |  |
| `ufhCfg` | 662 | — |  |
| `ufhActive` | 671 | — |  |
| `ufhCover` | 673 | — | Covering on top of the heating zone (from the floor zone under its centre) |
| `ufhQ` | 678 | — | Specific output, W/m² of the active area: water by the covering and the pipe step (limited by the floor temperature), electric — installed |
| `polyInset` | 692 | — | Inward offset of a simple polygon (edges moved by d, corners re-intersected) |
| `ufhPath` | 714 | — | Pipe / cable path: snake (scanlines along the longest edge, alternating) or spiral (inset rings — supply and return interleaved) |
| `ufhSnake` | 737 | — |  |
| `ufhDraw` | 780 | — |  |
| `ufhBuild` | 824 | — |  |
| `XT.ufh` | 840 | — |  |
| `ufhChecks` | 952 | — |  |
| `mkUfh` | 999 | — |  |
| `hasHook` | 1041 | — | Whether the radiator takes the TECE hook-up fittings (every device with pipes: not floor convectors, not electric ones) |
| `hookRows` | 1046 | — | Rows of the radiator panel for the hook-up: scheme, pipe Ø of the mounting tubes, bypass |
| `radFactoryT` | 1059 | — | Connection points of the factory valves (no TECE hook-up for this device: sectional, tubular, vertical, low convector without the models, a… |
| `radPorts` | 1083 | — | Connection points T1 / T2 of the radiator in the plan format of the pipe command: [{ k, n, s, d, p, z, dir, inst, port }] |
| `radDrawPorts` | 1105 | — | Plan marks of the connection points T1 (red) and T2 (blue) of a radiator |
| `XT.rad` | 1118 | — |  |
| `radFit` | 1408 | э | Sizes the device to cover the heat loss of its room minus the other sources (devices in the room share it) (samples 4) |
| `radChecks` | 1426 | — |  |
| `mkRad` | 1465 | — |  |
| `defineTools: rad` | 1516 | — | Радиатор / конвектор |
| `defineTools: ufh` | 1522 | — | Тёплый пол (водяной / электрический) |
| `initHeating` | 1530 | э | Project heating settings edited from the radiator panel (data-heat inputs) (shell 1) |
| `heatInput` | 1533 | — |  |

### src/blocks/heating/rad-hookup.js (286 строк)

Hook-up fittings of a radiator from the models of TECE (section «heating», type «radconn» of the model library): the schemes of the connection (side valves, bo…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HOOKS` | 14 | в | Schemes of the hook-up: arm — valves / unit, inl — direction of the inlet of the fitting (h: toward the wall, v: down), run — what is betwe… |
| `hkNeg` | 38 | — | Vector minus |
| `hkDot3` | 40 | — | Dot product of 3-vectors |
| `hkSub3` | 42 | — | Difference of 3-vectors |
| `hkAdd3` | 44 | — | Sum of 3-vectors |
| `hkMul3` | 46 | — | 3-vector times a number |
| `hkCross3` | 48 | — | Cross product of 3-vectors |
| `hkUnit3` | 50 | — | Unit vector (a zero vector stays zero) |
| `hkBasis` | 55 | — | Right-handed orthonormal basis: the first axis is a, the second lies in the plane of a and b (any perpendicular when b is parallel to a or… |
| `hkRot` | 66 | — | Rotation (3 rows) taking the model vector m1 exactly to w1 and m2 as close as possible to w2 |
| `hkRot3` | 72 | — | Matrix (3 rows) times a vector |
| `hkFit` | 74 | — | The part placed by its port: { art, id, R, t, port(id) → { p, dir } in the frame of the radiator } |
| `hkFitPair` | 92 | — | Places a pair of ports (50 mm apart) of a part on two targets, trying both orders; returns the part |
| `hkSockets` | 102 | — | The sockets of the radiator: [supply, return] → { p, dir } (dir — out of the radiator) |
| `hkScheme` | 118 | в | The scheme in force: the chosen one when it suits the connection of the radiator, otherwise the default one for it |
| `hkOptions` | 124 | в | Options of the scheme select for a connection: [[key, label]] |
| `hkTubes` | 135 | в | Whether the scheme takes the Ø of the pipe (mounting tubes) |
| `hkLayout` | 141 | в | Layout of the hook-up of a radiator M (radModel): { h, parts: [placed part], T: [{ line: 0\|1, p, dir, n, thru }], ok } in the local frame |
| `hkLayout0` | 151 | — | The uncached layout (see hkLayout) |
| `hkAvailable` | 240 | в | Whether the models of the hook-up are in the library (database records exist for all parts) |
| `hkReady` | 249 | в | Keys of readiness of the models of the hook-up (for the 3D key: the radiator is rebuilt when a model arrives) |
| `hkBuild` | 259 | в | Puts the models of the hook-up into the mesh builder (local frame of the radiator); false while a model is not loaded (the factory valves a… |
| `hkRows` | 276 | в | Rows of the specification of the hook-up: [{ art, name, q }] (article and name of TECE) |

### src/blocks/heating/ved-heating.js (78 строк)

Sources of ведомостей «Отопление»: радиаторы и конвекторы (тип, размер, мощность, помещение) и тёплый пол (registry blocks/spec/ved-model)

Объявлений верхнего уровня нет.
