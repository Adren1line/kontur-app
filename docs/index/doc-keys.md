# Ключи документа S

Документ — объект `S` (`src/core/document.js`). Хозяин ключа — блок из `owns.doc` в `block.json`; менять ключ принято функциями записи хозяина (файлы `*-api.js`, `src/core/model-api.js`), остальное — прямые записи. Запись определена по телу функции (присваивание, `delete`, `++`, `push/splice/…`, `Object.assign`); в скобках `файл:строка` объявления функции. «Чужие записи» — запись из другого блока: нарушение вида `state` (или `orphan`, если у ключа нет хозяина) для блоков; модули ядра (`model: restore`, `history.js`) `tools/boundaries.js` не считает. «Читают» — блок и число обращений (с модулями ядра). Для `S.x.*` учитывается подключ (`x.lv`, `x.screed`, …).

| Ключ | Хозяин | Функции записи (API) | Прямая запись в блоке | Чужие записи | Читают |
|---|---|---|---|---|---|
| `S.*` | — | — | restore (src/core/history.js:61) | — | shell 1 |
| `S.ceil` | building | ceilSet (src/blocks/building/doc-api.js:29) | — | model: restore (src/core/history.js:61) | hvac 30, finishes 24, electrical 21, furniture 20, commands 11, building 10, views 10, ? 9, plumbing 6, agent 5, network 5, model 3, view3d 3, routing 2, shell 2, heating 1, io 1, mep 1, view2d 1 |
| `S.cur` | model | curSet (src/core/model-api.js:67) | restore (src/core/history.js:61) | — | shell 5, model 4, drafting 2 |
| `S.curWt` | building | curWtSet (src/blocks/building/doc-api.js:19) | setCurWt (src/blocks/building/walls/wall-current.js:18); (код модуля) (src/blocks/building/walls/wall-current.js:69); (код модуля) (src/blocks/building/walls/wall-types.js:827) | model: restore (src/core/history.js:61) | shell 11, commands 6, building 5, model 3, view3d 1 |
| `S.elec` | electrical | elecSet (src/blocks/electrical/elec-api.js:10); elecGroupsSet (src/blocks/electrical/elec-api.js:14); elecCurSet (src/blocks/electrical/elec-api.js:18); elecReserveSet (src/blocks/electrical/elec-api.js:22); elecJointsSet (src/blocks/electrical/elec-api.js:26); elecColorBySet (src/blocks/electrical/elec-api.js:30); elecGroupWireColor (src/blocks/electrical/elec-api.js:39); elecDefMethodSet (src/blocks/electrical/elec-api.js:72); … ещё 3 | — | commands: mkDevice (src/blocks/commands/commands.js:1003); commands: mkWire (src/blocks/commands/commands.js:1185); model: restore (src/core/history.js:61); routing: ensureGroup (src/blocks/routing/engineering-data.js:183) | electrical 40, shell 12, routing 7, ? 3, model 3, commands 2, hvac 1, plumbing 1, uikit 1, view2d 1, view3d 1, views 1 |
| `S.ents` | model | entsPush (src/core/model-api.js:46); entsSet (src/core/model-api.js:50); entsSplice (src/core/model-api.js:54) | dropBadEnts (src/core/history.js:201); tx (src/core/history.js:447); addEnt (src/core/history.js:517); eraseIds (src/core/history.js:534); restore (src/core/history.js:61) | — | building 101, electrical 93, plumbing 69, hvac 50, shell 25, views 23, samples 22, drafting 19, ? 18, model 17, io 14, view3d 13, view2d 11, agent 9, assembly 7, commands 7, finishes 7, furniture 6, heating 4, mep 3, spec 3, routing 2, checks 1, network 1 |
| `S.inst` | catalog | — | — | — | — |
| `S.layers` | model | layersPush (src/core/model-api.js:59); layersSet (src/core/model-api.js:63) | restore (src/core/history.js:61) | — | shell 17, views 9, drafting 7, model 4, io 3, samples 2, building 1 |
| `S.nextId` | model | newId (src/core/model-api.js:37); setNextId (src/core/model-api.js:41) | tx (src/core/history.js:447); addEnt (src/core/history.js:517); restore (src/core/history.js:61) | — | model 3, shell 1 |
| `S.profiles` | finishes | profilesSet (src/blocks/finishes/profiles-api.js:10); profilesPush (src/blocks/finishes/profiles-api.js:14) | mlEnsureProfiles (src/blocks/finishes/moldings.js:108); (код модуля) (src/blocks/finishes/moldings.js:998) | model: restore (src/core/history.js:61) | shell 7, building 4, finishes 3, model 3 |
| `S.sel` | model | selSet (src/core/model-api.js:16); selAssign (src/core/model-api.js:20); selClear (src/core/model-api.js:24); selAdd (src/core/model-api.js:28); selDel (src/core/model-api.js:32) | tx (src/core/history.js:447); eraseIds (src/core/history.js:534); restore (src/core/history.js:61) | — | shell 20, drafting 13, views 11, commands 9, view3d 7, view2d 6, building 5, electrical 3, io 2, mep 2, assembly 1, model 1 |
| `S.vent` | hvac | ventSet (src/blocks/hvac/vent-api.js:10); ventCurSet (src/blocks/hvac/vent-api.js:14); ventSystemsPush (src/blocks/hvac/vent-api.js:18); ventSystemsSplice (src/blocks/hvac/vent-api.js:22); ventOffSet (src/blocks/hvac/vent-api.js:26); ventOffPut (src/blocks/hvac/vent-api.js:30); ventOffDel (src/blocks/hvac/vent-api.js:34); ventFlexMaxSet (src/blocks/hvac/vent-api.js:38); … ещё 2 | (код модуля) (src/blocks/hvac/air-calc.js:1288); acSysOf (src/blocks/hvac/air-conditioners.js:452); avClick (src/blocks/hvac/air-panel.js:248); avChange (src/blocks/hvac/air-panel.js:281) | commands: mkDevice (src/blocks/commands/commands.js:1003); commands: mkDuct (src/blocks/commands/commands.js:1400); model: restore (src/core/history.js:61) | hvac 44, shell 13, agent 8, commands 8, model 3, view2d 3, routing 1, uikit 1 |
| `S.wtypes` | building | wtypesSet (src/blocks/building/doc-api.js:11); wtypesPush (src/blocks/building/doc-api.js:15) | presetType (src/blocks/building/walls/wall-types.js:422); findOrMakeType (src/blocks/building/walls/wall-types.js:442); (код модуля) (src/blocks/building/walls/wall-types.js:837) | model: restore (src/core/history.js:61) | building 17, samples 12, shell 10, agent 5, commands 5, model 3, io 2, view3d 2, network 1 |
| `S.x` | model | xInit (src/core/model-api.js:72); xSet (src/core/model-api.js:76) | (код модуля) (src/app/migrate.js:27); restore (src/core/history.js:61) | — | views 18, building 8, io 8, mep 6, model 6, shell 5, spec 5, view2d 5, drafting 4, plumbing 4, ? 3, assembly 2, network 2, view3d 2, commands 1, electrical 1, hvac 1, routing 1 |
| `S.x.*` | model | — | (код модуля) (src/app/migrate.js:29) | — | model 1 |
| `S.x.agRuns` | agent | — | agRuns (src/agent/flow.js:65) | — | agent 2 |
| `S.x.ar` | views | — | arCfg (src/blocks/views/ar/ar.js:57) | — | views 6 |
| `S.x.arNotes` | views | — | arNotes (src/blocks/views/ar/ar-notes.js:34); arNoteDel (src/blocks/views/ar/ar-notes.js:85) | — | views 2 |
| `S.x.ascale` | views | ascaleSet (src/blocks/views/views-api.js:10) | drawPlanVp (src/blocks/views/sheet-render.js:390); (код модуля) (src/blocks/views/sheet-ui.js:1631); enterMS (src/blocks/views/sheet-ui.js:190); exitMS (src/blocks/views/sheet-ui.js:223) | drafting: stageBind (src/blocks/drafting/stages.js:241); drafting: stageOpen (src/blocks/drafting/stages.js:67) | drafting 7, shell 5, views 3, io 2 |
| `S.x.asmVar` | assembly | — | asmVarRec (src/blocks/assembly/asm-variants.js:34) | — | — |
| `S.x.brush` | finishes | — | brush (src/blocks/finishes/finishing.js:832) | — | finishes 2 |
| `S.x.cats3` | view3d | — | renderCats3 (src/blocks/view3d/build.js:150) | — | view3d 4 |
| `S.x.clamps` | plumbing | — | clampToggle (src/blocks/plumbing/clamp-fix.js:36) | — | plumbing 4 |
| `S.x.clip` | views | — | — | drafting: (код модуля) (src/blocks/drafting/annotations.js:270); model: eraseIds (src/core/history.js:534) | view3d 9, drafting 5, views 2, model 1 |
| `S.x.coll` | plumbing | — | — | — | plumbing 4 |
| `S.x.created` | io | — | konBuild (src/blocks/io/kontur-format.js:128) | — | io 2 |
| `S.x.cut` | view3d | — | cutCfg (src/blocks/view3d/cutaway.js:41) | — | building 3, view3d 2 |
| `S.x.dimStyle` | drafting | — | styleSet (src/blocks/drafting/text-styles.js:25); stylesReset (src/blocks/drafting/text-styles.js:34) | — | drafting 1 |
| `S.x.files` | views | — | — | — | views 3 |
| `S.x.fv` | drafting | — | (код модуля) (src/blocks/drafting/text-styles.js:15); projectFontSet (src/blocks/drafting/text-styles.js:39) | — | drafting 1 |
| `S.x.geo` | — | — | — | — | hvac 2 |
| `S.x.heat` | heating | — | heatInput (src/blocks/heating/heating.js:1533) | — | heating 1 |
| `S.x.help` | views | — | helpDel (src/blocks/views/help-store.js:108); helpAdd (src/blocks/views/help-store.js:73) | — | views 6 |
| `S.x.ies` | electrical | — | addIES (src/blocks/electrical/photometry.js:154) | — | electrical 5 |
| `S.x.led` | electrical | — | mkLedLine (src/blocks/electrical/led-lines.js:741) | — | electrical 1 |
| `S.x.lib` | catalog | — | — | building: lib (src/blocks/building/build-catalog.js:210) | building 2 |
| `S.x.lv` | model | — | — | — | building 10, view3d 8, network 7, mep 5, spec 4, assembly 3, ? 3, hvac 2, electrical 1, view2d 1 |
| `S.x.mepSk` | mep | — | skDo (src/blocks/mep/mepm-sketch-ed.js:278); skOf (src/blocks/mep/mepm-sketch.js:20); (код модуля) (src/blocks/mep/mepm-sketch.js:208) | — | mep 6, ? 1 |
| `S.x.ovl` | — | — | — | — | shell 4, views 1 |
| `S.x.panel` | electrical | — | — | null: entryChecks (src/blocks/electrical/panel-entries.js:469) | electrical 36, ? 15, routing 5, views 5 |
| `S.x.phaseMode` | drafting | — | setPhaseMode (src/blocks/drafting/phases.js:125) | — | — |
| `S.x.pics` | views | — | — | — | views 2 |
| `S.x.pipeLook` | plumbing | — | initPipeNetwork (src/blocks/plumbing/pipe-network.js:442) | — | plumbing 3 |
| `S.x.planView` | views | — | vwOf (src/blocks/views/views.js:99) | — | views 2 |
| `S.x.planZ` | drafting | — | stageMenu (src/blocks/drafting/stages.js:365) | — | drafting 3, view2d 1 |
| `S.x.prices` | spec | — | priceSnapshotSave (src/blocks/spec/spec-prices.js:441) | — | spec 9 |
| `S.x.proj` | views | — | album (src/blocks/views/album-model.js:109) | — | views 14, drafting 2 |
| `S.x.quarantine` | — | — | dropBadEnts (src/core/history.js:201); restore (src/core/history.js:61) | — | model 2 |
| `S.x.rl` | — | — | — | — | building 4 |
| `S.x.roomFill` | furniture | — | rfCfg (src/blocks/furniture/room-fill.js:22) | — | furniture 2 |
| `S.x.sanlib` | catalog | — | — | plumbing: sanUser (src/blocks/plumbing/sanitary-lib.js:358) | plumbing 2 |
| `S.x.screed` | building | screedSet (src/blocks/building/doc-api.js:33) | — | — | electrical 8, building 2, shell 2, ? 1, io 1, plumbing 1 |
| `S.x.sim` | mep | — | — | — | mep 2 |
| `S.x.stages` | model | — | — | — | views 7, drafting 2 |
| `S.x.textStyle` | drafting | — | styleSet (src/blocks/drafting/text-styles.js:25); stylesReset (src/blocks/drafting/text-styles.js:34) | — | drafting 1 |
| `S.x.title` | — | — | — | — | io 5, views 5 |
| `S.x.top` | view3d | — | topCfg (src/blocks/view3d/cutaway.js:63) | — | view3d 2 |
| `S.x.uid` | — | — | — | — | io 1 |
| `S.x.ved` | spec | — | vedStore (src/blocks/spec/ved-model.js:150) | — | spec 6 |
| `S.x.vrot` | model | vrotSet (src/core/model-api.js:81) | — | — | view2d 4, model 1 |
| `S.x.wbtn` | building | wallBtnSet (src/blocks/building/doc-api.js:23) | — | — | building 3, commands 2, shell 2 |
| `S.x.wniche` | building | — | wnDef (src/blocks/building/walls/wall-niches.js:39) | — | building 2 |
