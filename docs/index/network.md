# Указатель блока network — Сеть и Wi-Fi

Паспорт блока: `src/blocks/network/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/network/cam-calc.js (226 строк)

Video surveillance of the network block (kinds `cam` and `nvr` of the type `net`): the field of view of a camera on the plan and in 3D with the shadow of the w…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `CAM_WIFI_MIN` | 28 | в | Wi-Fi level (dBm) below which a Wi-Fi camera's video is not reliable (the «good» class of the coverage map) |
| `camData` | 31 | в | The camera part of the model of a device, or null for a device that is not a camera |
| `nvrData` | 33 | в | The recorder part of the model of a device, or null |
| `camLens` | 35 | — | The lens of the element: [focal, horizontal °, vertical ° or null, DORI or null] (the chosen one, the first by default) |
| `camFov` | 40 | — | Angle of view across the frame, degrees: the datasheet angle of the lens; a zoom lens takes the `fov` of the element between its two ends |
| `camVFov` | 49 | — | Angle of view across the height of the frame, degrees: the datasheet one, scaled with the zoom; a lens without it takes the rectilinear ang… |
| `camTilt` | 58 | в | Tilt below the horizon, degrees |
| `camK` | 60 | — | K of the camera: pixels per metre × metres (density = K / distance along the view) at the angle in use, from the datasheet detection distan… |
| `camDist` | 69 | — | Distance along the view (m) at which the camera gives px pixels per metre |
| `camDensity` | 71 | — | Pixel density (px/m) at a distance along the view (m) |
| `camKbps` | 73 | в | Bit rate of the stream, kbit/s: the `kbps` of the element, else the highest rate of the datasheet, else KBPS_ASSUMED |
| `camRay` | 81 | — | Distance (mm) a view ray goes from (ox, oy) along the unit vector (dx, dy) before a wall stops it, at most rmax |
| `camDir` | 104 | — | Direction the camera looks in on the plan, radians (local +y of the device turned by `rot`) |
| `camGeom` | 109 | в | Geometry of the view of a camera on the ground (the plane of the target): { dir, fov, near, far (mm; horizontal limits of the tilt and the… |
| `camZone` | 129 | в | The field of view with the shadow of the walls: { key, g (camGeom), levels: [{ ...DORI, r, poly: [{x, y}], out (far edge by rays), inn (nea… |
| `camSees` | 169 | — | What a camera sees at a point of the plan: { see (the point is in the field of view and not behind a wall), ppm (pixels per metre, 0 when n… |
| `camZoneKey` | 189 | в | Signature of what the 3D model of the zone depends on (the key of the cached zone), for k3 of the element |
| `camWifiLevel` | 191 | в | Wi-Fi level (dBm) at the place of a Wi-Fi camera on its band (2,4 GHz for the camera of the catalogue), null when the project has no source |
| `camsOf` | 195 | в | Cameras of the current level (visible elements of kind cam): [element] |
| `nvrLoad` | 200 | в | Load of a recorder: { cams (cameras it records), ch (channels), kbps (sum), mbps, inMbps, perDay (bytes a day), cap (bytes of the disks), d… |
| `nvrDays` | 226 | в | Days the archive of a recorder has to hold (the `days` of the element, 14 by default — a setting of the user) |

### src/blocks/network/checks-network.js (257 строк)

Checks of the network block: the share of a room with a signal below «good» (with a place for an access point or a mesh node), the power of every device (a soc…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `sockets` | 26 | — | Sockets that give 230 V: [{ p }] |
| `onNet` | 30 | — | A device the cables of the access points and cameras lead to: router, switch, low-voltage panel, recorder |
| `checkRule('net-coverage')` | 33 | — | порядок 110, есть stage |
| `checkRule('net-devices')` | 70 | — | порядок 111 |
| `f1` | 180 | — | Text of a number with a decimal comma, one digit |
| `checkRule('net-cameras')` | 181 | — | порядок 112 |

### src/blocks/network/net-3d.js (262 строк)

3D models of the network equipment at 1:1: a router with antennas, a ceiling or wall access point, a mesh tower, a plug-in repeater, a modem / ONT, a switch an…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `netRouterModel` | 20 | — | The library record of the model that draws a router with this number of antennas (section `network`, type `router`, `meta.ant`), or null |
| `netModelsKey` | 24 | в | Which router models are loaded: part of the 3D key of a net device (a loaded model replaces the stub) |
| `routerModelParts` | 34 | — | A router of the library model: stretched evenly so that the long side of the body is the catalogue width of the router, the body is centred… |
| `camParts` | 47 | — | A camera: a dome (base + dark dome), a bullet (a tube on a bracket) or a PTZ (a head under an arm), turned to the tilt; on a ceiling the ba… |
| `netParts` | 119 | — | Builds the meshes of a device into mb (local frame: the mounting surface at y = 0, +y into the room, z absolute); returns nothing |
| `netMesh` | 256 | в | 3D model of a net device (a THREE group in world coordinates) |

### src/blocks/network/net-data.js (671 строк)

Reference data of the network block: kinds of equipment (modem / ONT, router, access point, mesh node, repeater, switch, low-voltage panel), typical models wit…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `NET_STD` | 8 | в | Wi-Fi standards: id → name |
| `BANDS` | 16 | в | Bands: id → { f: centre frequency MHz, N: ITU-R P.1238 distance power-loss coefficient (residential), k: wall attenuation relative to 5 GHz… |
| `NET_KINDS` | 22 | в | Kinds of equipment |
| `NET_MOUNT` | 90 | в | Names of the mounts |
| `NET_MODELS` | 95 | в | Typical models |
| `NET_CABLES` | 495 | в | Cables: id → { n: name, u: row of the specification } |
| `netPorts` | 505 | в | LAN ports of a model: a switch has `ports`, a router 5 (WAN + 4 LAN), an ONT with Wi-Fi 4, a plain ONT 1, an access point 1 (uplink), a wir… |
| `netPoePorts` | 522 | в | Number of PoE ports of a switch model (0 for any other device) |
| `netPoeBudget` | 524 | в | PoE budget of a switch, W (0 when it has no PoE) |
| `netPoeDraw` | 526 | в | PoE power a device draws, W: the model's `pw`, 15 W for another PoE model, 0 for a device that is not PoE or is powered from a socket |
| `netShare` | 531 | в | Share of the radio time that is left for clients behind a relay: repeater 0,5 (one radio receives and sends); mesh node by Wi-Fi: 0,65 on t… |
| `netRelayMin` | 537 | в | Weakest reception (dBm) at which a repeater / a mesh node by Wi-Fi still relays the signal; null for other devices |
| `netMaxRate` | 560 | — | Maximum rate (Mbit/s) of a standard on a band, 0 for an unknown one |
| `rateAt` | 562 | в | Estimated throughput (Mbit/s) of a link at a level on a band between devices of the standards given (the slower one limits) |
| `modelsOf` | 578 | в | Models of one kind: [[id, name]] |
| `LAYER_LOSS` | 584 | в | Per-layer attenuation at 5 GHz, dB = c + k × thickness (mm), by the class of a wall layer (computeType) |
| `FRAME_LOSS` | 597 | в | Extra attenuation of a metal frame layer (studs, tracks), dB at 5 GHz |
| `WALL_MAX` | 599 | в | A wall is never counted heavier than this, dB at 5 GHz |
| `SLAB_LOSS` | 601 | в | Attenuation of a floor slab, dB at 5 GHz: c + k × thickness |
| `FLOOR_CLUTTER` | 603 | в | Other obstacles between the floors (walls of the other floor are not modelled), dB at 5 GHz |
| `COVER` | 605 | в | Signal classes of the map, from the best: min RSSI (dBm), name, range, colour |
| `SPEED` | 613 | в | Classes of the «speed» map, from the best: min Mbit/s, name, range, colour (the colours of COVER) |
| `speedClass` | 621 | в | Index of the speed class of a rate in Mbit/s (0 — the best) |
| `GOOD` | 627 | в | The level from which the signal is «good» (video, calls), dBm |
| `AP_COLS` | 629 | в | Colours of access points in the «best access point» mode |
| `coverClass` | 641 | в | Index of the signal class of a level (0 — the best) |
| `netModel` | 647 | в | Model record of a device (a missing model falls back to the first of its kind) |
| `netBands` | 653 | в | Bands a device radiates: model support AND the switches of the element: ['2.4', 5, 6] |
| `netEirp` | 658 | в | EIRP of a device, dBm: transmitter power + antenna gain (the element's own values, else the model's) |
| `netReach` | 663 | в | Free-space-like distance (m) where a band falls to `level` dBm for this device, walls not counted (ITU-R P.1238) |
| `pathLoss` | 668 | в | Path loss, dB, ITU-R P.1238 indoor model: 20·log10(f MHz) + N·log10(d m) − 28 (d is never less than 1 m) |

### src/blocks/network/net-devices.js (627 строк)

Network equipment (type 'net'): modem / ONT, Wi-Fi router, access point, mesh node, repeater, switch, low-voltage panel — one type, the kind in `kind`, the mod…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.net` | 39 | — | Сетевое оборудование |
| `wallSnap` | 41 | в | Nearest wall to a point within its half thickness + reach: { w, p (on the face, the side of p), n (into the room) } or null |
| `netDefaults` | 61 | в | Fresh fields of a device of this kind and model (the model's std, bands, power, gain) |
| `netPlace` | 89 | в | Where a device of a kind goes for a click: { p, rot, mount, z } |
| `netR` | 104 | — | Pick radius of a device on the plan, mm |
| `netGlyph` | 106 | — | Draws the symbol of a device (circle with the netGlyph of its kind) at screen point s, radius r |
| `netRelaySpot` | 141 | в | A better place for a repeater / mesh node that does not work: { p, rot, mount, z, v, from, band } (the point where it hears the best source… |
| `dBm` | 151 | — | Text of a level with a true minus: «−58 дБм» |
| `infoRows` | 153 | — | Rows of the panel with the status of the device (reach per band, relay reception and backhaul, ports, PoE) |
| `camGroup` | 201 | — | Group of the panel «Камера»: lens, zoom angle, tilt, installation, bit rate, link |
| `drawCamZone` | 232 | — | Draws the field of view of a camera on the plan: nested polygons of the DORI levels (shadow of the walls inside), the axis; the reach of IR… |
| `camRows` | 265 | — | Rows of the panel of a camera: the field of view, the distances of the DORI levels, the power, the Wi-Fi level at its place |
| `nvrRows` | 282 | — | Rows of the panel of a recorder: channels, bandwidth, the archive |
| `XT.net` | 301 | — |  |
| `mkNet` | 502 | — | Command of a kind: a click puts the device (at the wall or the ceiling); [Потолок/Стена/Стол/Модель] set the way |

### src/blocks/network/net-lines.js (199 строк)

Network cable (type 'netline', command ЛАН): a polyline of points between the devices — UTP cat.6 / cat.5e / cat.6a or an optical drop

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.netline` | 21 | — | Сетевой кабель |
| `LINK_R` | 27 | в | Radius within which an end of a cable attaches to a device, mm |
| `nearNet` | 29 | в | The device nearest to a point within LINK_R among the given ones: element or null |
| `netLineLen` | 42 | в | Length of a cable, mm: (plan length + rise to the devices at its ends) + 10 % reserve + 0,5 m at each end to terminate it |
| `XT.netline` | 54 | — |  |
| `mkNetLine` | 148 | — | Command ЛАН: points of the cable, Enter finishes; the ends snap to devices; [cat6/cat5e/cat6a/оптика] and a number (height) set the options |
| `defineTools: netline` | 193 | — | Сетевой кабель: UTP между роутером, коммутатором и точками доступа |

### src/blocks/network/net-links.js (77 строк)

Wired links of the network devices of a level: the link graph (cable ends within LINK_R of a device, devices standing next to each other are joined by a patch…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `netGraph` | 14 | в | Link graph of the current level: { nets, g: Map id → Set of ids, ports: Map id → ports in use (cable ends + patch cords) } |
| `netReachable` | 41 | в | Devices reachable from e through the graph (e excluded, nearest first) that satisfy pred |
| `netPoeLoads` | 57 | в | PoE load of the switches: Map switch id → { n (powered devices), w (W drawn), ids, budget (W), ports (PoE ports) }; a device is fed by the… |
| `netPortsText` | 74 | — | Text of the ports in use of a device for the panel, e.g. «3 из 8», or '' for a device without LAN ports |

### src/blocks/network/spec-network.js (8 строк)

Specification section «Сеть и Wi-Fi»: the position of the table; the rows (equipment by model, UTP cable in metres, RJ45 connectors and sockets) come from XT.n…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection('network')` | 8 | — | порядок 172, «Сеть и Wi-Fi» |

### src/blocks/network/ved-network.js (64 строк)

Source of ведомостей «Слаботочка и сеть»: сетевое оборудование (type net), розетки данных и ТВ, сетевые кабели (type netline)

Объявлений верхнего уровня нет.

### src/blocks/network/wifi-calc.js (548 строк)

Wi-Fi coverage calculation (type 'wcalc', a zone over a room or the whole floor, like the lighting calculation): a grid of ~250 mm, for every cell the best sig…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `TN.wcalc` | 25 | — | Покрытие Wi-Fi |
| `wcalcDefaults` | 27 | — | Defaults of a new zone |
| `bandOf` | 31 | — | Band id of a zone ('2.4' \| '5' \| '6'), 5 GHz when unknown |
| `now` | 33 | — | Current time in milliseconds (for the slices of a job) |
| `wcalcKey` | 36 | — | Cache key of a zone: signature of the scene + the zone's own parameters |
| `startJob` | 40 | — | Starts a calculation job: the cell centres inside the zone and the scene / sources frozen for it |
| `stepJob` | 75 | — | Computes cells of a job for `ms` milliseconds (Infinity — all of them); true when the job is done |
| `finishJob` | 96 | — | The finished result of a job: cells, signal classes, average / worst / best level and the sources |
| `wcalcRun` | 143 | в | The complete result of a zone at once (cached by the key) |
| `wcalcPeek` | 154 | — | For the plan: the cached result, or what is ready of the new one ({ partial, done }) while a job runs in slices |
| `wcalcRooms` | 179 | в | Rooms of a zone with the share of cells below «good»: [{ name, pts, n, bad, share, avg, cells }] (a zone without floor zones is one room) |
| `wcalcMeters` | 205 | в | Millimetres → metres text with a decimal comma (two digits at most): the form of every coordinate shown to the person |
| `wcalcRoomName` | 207 | в | The name of the room (floor zone) the point p stands in; '' when the room has no name or the point is in none |
| `wcalcSuggest` | 215 | в | A place for an access point / mesh node for a room with a dead zone: the nearest to the dead zone cell at a wall with a good signal ≥ −65 d… |
| `levelCol` | 238 | — | Colour of a level with alpha a (the classes of the legend) |
| `dbm` | 243 | — | Level text with a true minus sign, rounded to dBm |
| `drawLegend` | 245 | — | Draws the legend box of a zone at the top right of its bbox on screen |
| `XT.wcalc` | 270 | — |  |
| `mkWcalc` | 464 | — | Command ПОКРЫТИЕ: a click in a room — a zone over its outline; [Прямоугольник] — by two corners; [Этаж] — over the whole floor |
| `zonesSet` | 515 | — | Sets one property of all the zones in one undo step |
| `runCmd` | 520 | — | Starts the command, switching the plan to the electrical section |
| `defineTools: wcalc` | 528 | — | Покрытие Wi-Fi: карта сигнала с учётом стен и перекрытий |

### src/blocks/network/wifi-model.js (437 строк)

Radio propagation model of the network block

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `layersLoss` | 29 | — | Attenuation of a wall type at 5 GHz as { A0: constant part, A1: part proportional to the path in the wall }, dB |
| `openingLoss` | 42 | — | Attenuation of a door / window / opening at 5 GHz, dB |
| `sceneSig` | 54 | в | Signature of everything the signal depends on (memoised per document version) |
| `wifiScene` | 81 | в | The scene of the current level: [{ id, ax, ay, bx, by, L, nx, ny, th, z0, z1, A0, A1, ops: [{ s0, s1, z0, z1, L, t (type of the opening) }]… |
| `levelsInfo` | 125 | — | Levels sorted by elevation with the index of the current one: { list, ci }, or null when the project has one level |
| `slabLoss` | 139 | — | Attenuation of the floor slabs between two levels (indexes of the sorted list) at 5 GHz, dB: the slab of every upper level in between + the… |
| `otherLevels` | 147 | — | Elements `net` of other levels with their vertical offset: [{ e, dz (mm, + above), li (level index) }] |
| `radioNodes` | 160 | — | Radiating devices of every level as nodes: [{ id, e, name, kind, x, y, z, li, other, eirp, std, bands, min (relay threshold or null), share… |
| `linkRx` | 189 | — | Level (dBm) that a source node s gives at the point of node r (a relay): walls count when both are on the current level, slabs when the lev… |
| `resolveRelays` | 203 | — | Resolves the relays (repeaters, mesh nodes by Wi-Fi) one after another: a relay hears the best of the radios that already work on a band (t… |
| `wifiRelay` | 271 | в | Relay state of a device: { state, rx, band, parent, hops, cap } (a root radio: state 'root'), or null for a device without radio / on no le… |
| `wifiSources` | 276 | в | Radiating sources on a band: [{ id, name, kind, rep (served through a wireless backhaul), x, y, z, eirp, extra (dB at 5 GHz), other, std, c… |
| `obstacles` | 311 | — | Obstacles between a point and a cell (dB at 5 GHz): walls crossed by the ray with the angle of incidence, openings instead of the wall wher… |
| `signalFrom` | 363 | — | Signal (dBm) of one source at a point (x, y) of height z on a band |
| `bestAt` | 369 | в | The best signal at a point: { v (dBm), k (index in srcs), s (source), sp (Mbit/s through the best-level source), spb (the best rate of all)… |
| `netWifiLevel` | 391 | в | Wi-Fi level (dBm) of the best source of a band at a point of the current level (x, y, z in mm), or null when the band has no source; the cl… |
| `relaySpot` | 402 | в | A better place for a relay that does not work (weak or no reception): the point on the line from the best radio it hears towards its presen… |
| `uplinkOf` | 428 | — | What a relay hears from its parent: { v, s (source: name, …), band, state, hops }, or null for a root radio or when it hears nothing |
