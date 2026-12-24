# Указатель блока routing — Трассировка и порты

Паспорт блока: `src/blocks/routing/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/routing/asset-ports.js (162 строк)

Connection anchors of catalogue elements made in the converter (modelling: water, drain, heating, gas, power, low-current, ventilation, condensate)

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `assetPortsOf` | 28 | — | Ports of an instance in the model: [{k, n, s, d, p, z, dir, inst}] |
| `portHooks` | 52 | э | Providers of connection ports of other element types (a block adds `() => [{ k, n, s, d, p, z, dir, inst, port }]`): the pipe command and t… (assembly 1, heating 1, hvac 1, plumbing 1) |
| `entPorts` | 60 | э | The connection ports of one element with stable names: [{ id, k, n, s, d, p: {x, y}, z, dir, … }] (assembly 1, mep 1, plumbing 1, shell 1) |
| `entPortsMany` | 99 | э | The ports of many elements at once (see entPorts): the ports the blocks bring through `portHooks.ext` are gathered once for all of them — e… (mep 1) |
| `entPortAt` | 125 | э | The port named `name` of the element with the id entId (see entPorts), or null when the element or the port is gone (assembly 1, mep 1, plumbing 1) |
| `allInstPorts` | 130 | э | Ports of all visible instances (for the pipe snapping), then those the blocks bring through `portHooks.ext` (plumbing 1) |
| `drawInstPorts` | 141 | э | (view2d 1) |

### src/blocks/routing/engineering-data.js (316 строк)

Engineering reference data: cables, breakers, laying methods, device kinds, groups, ventilation systems and ducts

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CABLES` | 17 | э | engineering: electrics & ventilation (electrical 2, commands 1, shell 1) |
| `cableMm` | 26 | э | (electrical 4, shell 1) |
| `CABLE_MAXA` | 30 | э | (hvac 1, shell 1) |
| `BREAKERS` | 31 | э | (shell 1) |
| `brkA` | 44 | э | (electrical 2, shell 1, views 1) |
| `METHODS` | 48 | э | (electrical 5, commands 1, shell 1) |
| `methodZ` | 53 | э | (electrical 3, shell 3, commands 1) |
| `DEVK` | 54 | э | (electrical 21, hvac 9, samples 4, shell 3, agent 2, building 2, furniture 2, network 2, plumbing 2, commands 1, view2d 1, view3d 1) |
| `FAMS` | 106 | э | (samples 4, hvac 2, agent 1, commands 1, electrical 1, plumbing 1, shell 1) |
| `DUCT_MATS` | 113 | э | (hvac 2, agent 1, commands 1) |
| `DUCT_INS` | 120 | э | (hvac 1) |
| `VKINDS` | 121 | э | (shell 1) |
| `VKCOL` | 123 | э | Standard colours of the systems (7.1): supply blue, extract red, AC supply magenta, AC return light blue (hvac 2, shell 1) |
| `VKCOL_OLD` | 131 | э | Earlier standard colours: systems that still have them follow the standard (hvac 1) |
| `ACL_STD` | 133 | э | Freon and condensate drain (hvac 1) |
| `GPAL` | 134 | э | (shell 1) |
| `defaultElec` | 146 | э | (samples 1) |
| `defaultVent` | 159 | э | (agent 1, samples 1) |
| `groupOf` | 172 | э | (electrical 5, commands 1, hvac 1, view2d 1) |
| `ensureGroup` | 183 | э | (shell 2, commands 1) |
| `sysOf` | 190 | э | (hvac 8, electrical 2, view2d 1, view3d 1) |
| `secParse` | 193 | э | (agent 1, commands 1, shell 1) |
| `secTxt` | 203 | э | (hvac 5, agent 1, commands 1, shell 1, view2d 1) |
| `ductW` | 204 | э | (hvac 4, view2d 1, view3d 1) |
| `ductArea` | 205 | э | (hvac 3) |
| `ductPerim` | 206 | э | (hvac 2) |
| `flowHooks` | 208 | э | Calculated state of a duct, set by the hvac block (the flow of a duct is never typed): flowHooks.duct(e) → { flow, v, vmax, ratio } \| null (hvac 1) |
| `climHooks` | 210 | э | Wi-Fi level (dBm, −120 — no signal) at a point, set by the network block: climHooks.wifiAt(x, y, z) → number \| null (null — no radios in th… (hvac 1, network 1) |
| `ductCalc` | 212 | э | Calculated state of a duct: { flow, v, vmax, ratio } or null outside a network (view2d 1) |
| `ductFlow` | 214 | — | Calculated flow of a duct, m³/h (0 outside a network) |
| `ductVel` | 216 | э | Calculated air velocity in a duct, m/s (0 outside a network) (hvac 1, shell 1) |
| `plen` | 217 | э | (building 2, electrical 2, finishes 2, hvac 2, heating 1, plumbing 1) |
| `linkLen` | 222 | — |  |
| `wireLen` | 235 | э | (electrical 4, shell 2, view2d 1) |
| `ductLen` | 241 | э | (hvac 2, shell 1) |
| `ductBends` | 245 | э | (hvac 2) |
| `devAt` | 255 | э | (agent 1, commands 1) |
| `devF` | 265 | э | (plumbing 8, electrical 4, building 2, furniture 2, hvac 2, shell 1, view2d 1, view3d 1) |
| `devS` | 266 | э | (plumbing 7, electrical 3, hvac 2, building 1, shell 1, view2d 1) |
| `devR` | 267 | э | (electrical 1, view2d 1) |
| `devCenter` | 268 | э | (electrical 1) |
| `sizeWH` | 273 | э | (hvac 4, electrical 1, view2d 1, view3d 1) |
| `wireEnd` | 279 | — | The plan point where a wire / duct ends at the element `o`: a device — its point; any other element — the point of its hook `XT.<type>.wire… |
| `relinkWires` | 287 | э | Puts the ends of the wires and ducts back at the elements they are joined to (devices and the elements with the hook `wirePort`) (commands 1, drafting 1, shell 1) |
| `rgbHex` | 295 | э | (view3d 2, finishes 1, geometry 1, plumbing 1) |
| `LP` | 304 | э | (plumbing 13, hvac 7, building 4, furniture 3, heating 1) |
| `xfLocal` | 309 | э | (furniture 2, hvac 2, building 1, heating 1, plumbing 1) |
| `docDefaults.elec` | 315 | — | → defaultElec |
| `docDefaults.vent` | 316 | — | → defaultVent |

### src/blocks/routing/floor-outlets.js (598 строк)

Floor outlets: - electrical (devices, family 'fout', mount 'floor'): floor boxes for 2…4 posts with any inserts (230 V sockets, RJ45, USB, TV, HDMI), pop-up so…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `foOf` | 59 | — |  |
| `foDims` | 74 | — | Size of the device on the plan and its depth in the floor |
| `foMods` | 84 | — |  |
| `foCount` | 101 | — |  |
| `foPw` | 102 | — |  |
| `foChecks` | 106 | — |  |
| `foDraw` | 145 | — |  |
| `foMesh` | 184 | — |  |
| `foPanel` | 257 | — |  |
| `foSpec` | 386 | — |  |
| `foKind` | 411 | — |  |
| `foBind` | 446 | — | Binds the per-post selects of the floor box (called from the properties binder) |
| `flOf` | 461 | — |  |
| `defineTools: fout` | 578 | — | Напольная розетка / лючок / вывод |

### src/blocks/routing/index.js (59 строк)

Публичный API блока routing; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/routing/panel-designations.js (71 строк)

Position designations of the panel apparatus (ГОСТ 2.710, through numbering over the panel): one source for the single-line diagram and the list of the apparat…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `moduleDes` | 16 | э | Sets the letters of the designations by the kinds of devices (electrical 1) |
| `planMods` | 20 | — | The modules «Собрать щит» puts for the groups, in its order (without power supplies and buses): [{ id, k, g }] |
| `panelDesignations` | 46 | э | Designations of the panel apparatus, numbered through the panel in the order of the modules: QF1, QF2…, QD1…, FV1… Returns { byMod: Map(mod… (electrical 1, views 1) |

### src/blocks/routing/group-phases.js (77 строк)

The phases of the groups of the panel (TASK-ph1, owner 2026-12-20): with a three-phase input every single-phase group sits on L1, L2 or L3

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `PHASE_HOOK` | 18 | э | The hooks of the phases: `fixed()` — the groups whose phase the assembly fixes (a breaker under a 3P comb takes the phase of its tooth: Map… (electrical 1) |
| `panelIs3ph` | 24 | э | Is the input of the panel three-phase: the first input device of the assembly is a three-phase one (`PHASE_HOOK.main`), or — before the pan… (electrical 1) |
| `groupPhases` | 41 | э | The phases of the groups (electrical 1, shell 1, views 1) |

### src/blocks/routing/flow-path.js (434 строк)

«Путь и направление» сети: по выделенной трубе или проводу находит всю связную линию (трасса) и ориентирует её по топологии от источника к потребителям (или на…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `d3` | 27 | — | Distance between two [x, y, z] points (mm) |
| `nearOnLine` | 29 | — | Nearest point of a 3D polyline to p: { s (distance along the line from its start), d (distance to it), i (segment), q (point) } |
| `lineBetween` | 53 | — | The part of a 3D polyline between the distances s0 and s1 from its start; runs backwards when s0 > s1 |
| `flowAxisFit` | 89 | э | Fits a run of the flow path to the drawn axis of its element: the part of the axis between the points nearest to the two ends of the run (`… (electrical 1, plumbing 1) |
| `flowProvider` | 155 | э | Registers the tracer of the element type `type`: a function (element) → FlowPath or null (the element has no flow) (electrical 1, plumbing 1) |
| `hasFlow` | 159 | — | True when the element type has a flow tracer (a pipe, a cable route) |
| `flowPathOf` | 163 | э | Flow path of the element (the whole line it belongs to, oriented), or null; kept per document version (C6) (electrical 1, plumbing 1, shell 1) |
| `uiHooks.flowPathOf` | 180 | — | → flowPathOf |
| `uiHooks.flowEpoch` | 181 | — |  |
| `flowPathsDrop` | 186 | э | Drops the memory of the flow paths and of the piece data (they are kept per document version): called when something the drawn axis depends… (shell 1) |
| `bus.on('libmodel')` | 191 | — |  |
| `flowInfoProvider` | 199 | э | Registers the data provider of the element type `type`: a function (element) → { rows, tag } or null (electrical 1, plumbing 1) |
| `flowInfoOf` | 204 | — | Data of the line piece for the card: { rows: [[name, value, 'bad'?]], tag } or null; kept per document version (C6) |
| `uiHooks.flowInfoOf` | 221 | — | → flowInfoOf |
| `d2` | 224 | — | Distance between two [x, y, …] points in the plan (mm) |
| `flowPlen` | 226 | э | Length of a polyline of [x, y, z] points in the plan (mm) (electrical 1, plumbing 1) |
| `segNear` | 232 | — | Nearest point of the segment a–b to p in the plan: { q: [x, y, z], t } (t — the share along the segment, 0…1) |
| `subLine` | 240 | — | The part of a polyline between the plan-distances s0 and s1 from its start (with the cut points interpolated) |
| `flowSolve` | 271 | э | Orients the line network that contains the line `start` (electrical 1, plumbing 1) |
| `nodeKey` | 432 | — | Node key of the end `i` (0 — first, 1 — last point) of the line L as resolved in `ends` |
