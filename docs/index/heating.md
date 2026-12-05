# Указатель блока heating — Отопление

Паспорт блока: `src/blocks/heating/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/heating/heating.js (1506 строк)

Heating: radiators and convectors (steel panel, sectional aluminium / bimetal / cast iron, tubular, vertical design, in-floor convectors with or without fan, l…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `HEAT_CITY` | 47 | э | (hvac 1) |
| `heatCfg` | 61 | э | (hvac 1) |
| `roomTin` | 75 | — | Room temperature by its name (ГОСТ 30494 / СП 60 — допустимые значения для жилых помещений) |
| `radDefaults` | 102 | э | (samples 3) |
| `radModel` | 125 | — | Geometry and output of a radiator / convector: { W (length along the wall), H, D, z0, Qn, dTn, n, name } |
| `radQ` | 187 | — | Output at the project temperatures and the room temperature |
| `radPoly` | 194 | — |  |
| `radBuild` | 201 | — |  |
| `radValves` | 286 | — | Factory (procedural) valves of a radiator: used while the models of the fittings are not loaded |
| `radBrackets` | 350 | — | Wall brackets of a radiator |
| `radPanelCovers` | 367 | — | Top grille and side covers of a panel radiator |
| `wallU` | 413 | э | Thermal transmittance of a wall type, W/(m²·K), by its layers (hvac 1) |
| `winU` | 426 | э | (hvac 1) |
| `heatLoss` | 440 | э | Heat loss of a room (floor zone): exterior walls (no room on the other side), windows and doors in them, floor / ceiling to the outside, ve… (hvac 1) |
| `polyOverlapArea` | 572 | — | Overlap area of two polygons by sampling on a grid (mm²) — rooms and heating zones are simple shapes |
| `heatPanel` | 594 | э | (building 1) |
| `ufhK` | 641 | — |  |
| `ufhCfg` | 642 | — |  |
| `ufhActive` | 651 | — |  |
| `ufhCover` | 653 | — | Covering on top of the heating zone (from the floor zone under its centre) |
| `ufhQ` | 658 | — | Specific output, W/m² of the active area: water by the covering and the pipe step (limited by the floor temperature), electric — installed |
| `polyInset` | 672 | — | Inward offset of a simple polygon (edges moved by d, corners re-intersected) |
| `ufhPath` | 694 | — | Pipe / cable path: snake (scanlines along the longest edge, alternating) or spiral (inset rings — supply and return interleaved) |
| `ufhSnake` | 717 | — |  |
| `ufhDraw` | 760 | — |  |
| `ufhBuild` | 802 | — |  |
| `XT.ufh` | 818 | — |  |
| `ufhChecks` | 930 | — |  |
| `mkUfh` | 977 | — |  |
| `hasHook` | 1019 | — | Whether the radiator takes the TECE hook-up fittings (every device with pipes: not floor convectors, not electric ones) |
| `hookRows` | 1024 | — | Rows of the radiator panel for the hook-up: scheme, pipe Ø of the mounting tubes, bypass |
| `radFactoryT` | 1037 | — | Connection points of the factory valves (no TECE hook-up for this device: sectional, tubular, vertical, low convector without the models, a… |
| `radPorts` | 1059 | — | Connection points T1 / T2 of the radiator in the plan format of the pipe command: [{ k, n, s, d, p, z, dir, inst, port }] |
| `radDrawPorts` | 1081 | — | Plan marks of the connection points T1 (red) and T2 (blue) of a radiator |
| `XT.rad` | 1094 | — |  |
| `radFit` | 1370 | э | Sizes the device to cover the heat loss of its room minus the other sources (devices in the room share it) (samples 3) |
| `radChecks` | 1388 | — |  |
| `mkRad` | 1427 | — |  |
| `defineTools: rad` | 1478 | — | Радиатор / конвектор |
| `defineTools: ufh` | 1484 | — | Тёплый пол (водяной / электрический) |
| `initHeating` | 1492 | э | Project heating settings edited from the radiator panel (data-heat inputs) (shell 1) |
| `heatInput` | 1495 | — |  |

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
