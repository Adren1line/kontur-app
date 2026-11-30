/**
 * app/boot.js
 *
 * Start-up: wires all UI modules to the page (init* functions in load order), restores the autosaved project,
 * exposes the debug handle.
 */






























































function xBoot() {
  $('#wsbar').innerHTML = WS.map(
    w => `<button data-ws="${esc(w.id)}" class="${w.id === curWS ? 'on' : ''}">${esc(w.n)}</button>`
  ).join('');
  $('#wsbar').onclick = ev => {
    const b = ev.target.closest('button');
    if (b) setWS(b.dataset.ws);
  };
  $('#wsmenu').innerHTML =
    '<div class="mh">Раздел</div>' +
    WS.map(
      w =>
        `<button data-ws="${esc(w.id)}"><b style="width:32px;color:var(--accent);font-size:11px">${esc(w.ab)}</b>${esc(w.n)}</button>`
    ).join('');
  $('#wsmenu').onclick = ev => {
    const b = ev.target.closest('button');
    if (b) setWS(b.dataset.ws);
  };
  $('#bNV').onclick = () => setNV(!NV.on);
  $('#bFlow').onclick = () => flowFxToggle();
  // header modes menu: Сети, Светорасчёт, Проверки, AR in one drop-down
  const hm = $('#hModes');
  const pop0 = hm && hm.querySelector ? hm.querySelector('.hpop') : null;
  if (pop0 && document.body && document.body.appendChild) {
    const pop = pop0;
    // the header clips its children (overflow, filters): the list lives on the page
    pop.classList.add('hgrp-pop');
    document.body.appendChild(pop);
    const sync = () => $('#bModes').classList.toggle('on', !!pop.querySelector('.on'));
    $('#bModes').onclick = ev => {
      ev.stopPropagation();
      pop.hidden = !pop.hidden;
      // the header clips overflow: the list is placed on the page under the button
      if (!pop.hidden) placeNear(pop, $('#bModes'), 'right');
      $('#bModes').classList.toggle('open', !pop.hidden);
    };
    pop.addEventListener('click', () => {
      pop.hidden = true;
      $('#bModes').classList.remove('open');
      setTimeout(sync, 0);
    });
    // Esc closes the list of the modes like every other drop-down
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !pop.hidden) {
        pop.hidden = true;
        $('#bModes').classList.remove('open');
      }
    });
    document.addEventListener(
      'pointerdown',
      ev => {
        if (!pop.hidden && !(ev.target.closest && (ev.target.closest('#hModes') || pop.contains(ev.target)))) {
          pop.hidden = true;
          $('#bModes').classList.remove('open');
        }
      },
      true
    );
    new MutationObserver(sync).observe(pop, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  renderTools();
  renderWS();
  renderIssues();
  initSide();
  document.addEventListener(
    'pointerdown',
    e => {
      modifyState.lastEv = e;
    },
    true
  );
  cv.addEventListener('dblclick', e => {
    if (commandsState.cmd || e.button !== 0) return;
    const r = cv.getBoundingClientRect();
    if (uiHooks.sheetDbl && uiHooks.sheetDbl(e.clientX - r.left, e.clientY - r.top)) return;
    const p = s2w(e.clientX - r.left, e.clientY - r.top);
    const sb = pickAt(p, x => x.type === 'solid');
    if (sb) {
      openSolidEditor(sb);
      return;
    }
    const t = pickAt(p, x => x.type === 'text');
    if (t) {
      textEditor({ e: t });
    }
  });
  /** test/debug handle used by tests/browser (not an API) */
  const hooks = {
    render,
    wsView,
    // for the performance bench (tools of the developer, not used by the app)
    perf: {
      drawEnt,
      drawModel,
      updateCursor,
      sync3D,
      renderIssues,
      renderLayers,
      renderBrowser,
      updateProps,
      snapshot,
      build3,
      in2d,
      visible,
      routeAll,
      pts: samplePts,
      validate,
      issuesNow,
      pushUndo,
      sync3DBusy,
      s3Stat,
      hiddenDoorFor,
      facePath,
      trimWallPath,
      sheetPreset,
      cbDefaults,
      openSheetEditor,
      entLines,
      assetLines,
      topLines
    },
    kit: { kitDefaults, kitAutofill, kitChecks },
    vent: {
      flexConnect,
      insertSilencer,
      insertInline,
      attachAtEnd,
      labelSystems,
      ventAlbum,
      hvSpigots,
      acSpigots,
      mkDuct,
      hvPorts,
      hvFollow
    },
    vault: {
      vaultState,
      vaultSetPassword,
      vaultInit,
      vaultUnlock,
      openVault,
      saveKontur,
      konBuild,
      vaultWrapFile,
      vaultUnwrapFile,
      vaultIsWrapped
    },
    skins: { skinSet, skinGet, openSkins, skinSlotsInit, ASSETS, assetGeomInfo, SKIN_SLOTS, MB, defBlk, SER_OWN },
    agent: {
      agApply,
      openAirCalc,
      AG,
      AGS,
      agentAsk,
      agUnderstand,
      agBuild,
      agCheckProject,
      agAcceptRun,
      agRejectRun,
      agRuns,
      agSummary
    },
    meta: () => ({ WSDEF, TT, TLBL, HELP, CMDHELP, CMDS, MENUS, TN, DEVK, FAMS, SHORT, WCAT, XT, GRP, GRPL }),
    CMDS,
    SHT,
    renderHooks,
    camGeo,
    camRaster: it => camRasterX(it),
    proj,
    goSheet,
    addMfIsoSheet,
    mfIsoToSheet,
    mfIsoDrawing,
    mfIsoModel,
    mpCatalog,
    mpCatalogCards,
    camSnaps,
    startCmd,
    commandsState,
    mkDim3,
    sheetsHTML,
    enterMS,
    exitMS,
    sheetCanvas,
    addPlanVp,
    addCamVp,
    addImg,
    addSpec,
    addStarterSet,
    addViewVp,
    TOOL_SVG,
    geoVer,
    viewsList,
    shCur,
    docView,
    packSheets,
    isSwitch,
    isLight,
    lightKeyOf,
    furnModel,
    openFurnDraw,
    openWindow,
    writeIFC,
    writeIFCAsync,
    parseIFC,
    pipeCross,
    waterGenerate,
    sewerGenerate,
    bundleSnap,
    jbAll,
    S,
    validate,
    OD,
    sample,
    openObj,
    openMEP,
    openCasework,
    openKitchen,
    cwCreate,
    kitLayout,
    KD,
    openMoldingEditor,
    XT,
    renderKitchen,
    pipeInWallZone,
    pwRuns,
    openCatalog,
    openProfiles,
    openSanLib,
    openLevels,
    openFurnDraw_: openFurnDraw,
    selectAndShow,
    setWS,
    setView,
    byId,
    openWT,
    openViews,
    view,
    dirty,
    changed,
    addEnt,
    wireRoute,
    w2s,
    openMEP,
    mfDefault,
    placeOnWall,
    MF3,
    mf3Proj,
    mfLay,
    mf3Pick,
    MFE,
    mfMigrate,
    mfTemplateCfg,
    mfeCmd,
    mfeOpen3D,
    mfeSelect,
    mpApplyTemplate,
    mpConnect,
    mpDo,
    mpInsertAt,
    mpMove,
    mpNew,
    mpPorts,
    mpRotate,
    addFloorZ,
    roomPolyAt,
    polyCentroid,
    floorAt,
    portsOf,
    konBuild,
    konRead,
    snapshot,
    ASSETS,
    P,
    addIES,
    lcalcDefaults,
    lcalcRun,
    psuPlan,
    openSolidEditor,
    solidEditorState,
    solidPushRect,
    solidPushFace,
    solidCalc,
    newSolid,
    vsDefaults,
    opInfo,
    cwCreate,
    cwNiche,
    openCasework,
    openHelp,
    cwGeom,
    switchLevel,
    LV,
    zoomExtents,
    zoomToEnts,
    V3,
    FIXK,
    portsOf,
    req3,
    arState,
    arStart,
    flowPathOf,
    flowFxState,
    flowFxShow,
    flowFxSync,
    flowFxToggle,
    flowFxTick
  };
  // the handle gives the whole document to any script: only where the page is a local file or a dev server,
  // never on the published page
  let local = false;
  try {
    local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  } catch (_) {
    local = false;
  }
  if (local) window.__kontur = hooks;
}

/* boot */
/* ---------- start-up: wire the UI modules to the page (in load order), then load the project ---------- */
// the view switch (План / План + 3D / 3D / Спецификация) lives at the right end of the status bar
{
  const vs = $('#views'),
    st = $('#status');
  if (vs && st && st.appendChild) st.appendChild(vs);
}
initCommandLine();
initRender();
uiHooks.redraw = () => render();
initWsView();
initAirRoom();
initBuild();
initPointer();
initContextMenu();
initMenubar();
initKeyboard();
initHeating();
initLayerSwitch();
initScreenHide();
initScreenRotate();
initRotWidget();
initToolbar();
initResponsive();
initLayout();
initLayersPanel();
initBrowserPanel();
initSpec();
initProfilesDialog();
initPalette();
initShortLabels();
initAgent();
initAirCalc();
initSkins();
initLayoutView();
initVentTerminals();
initJunctionBoxes();
initMepDialog();
initImport();
initSanitaryLib();
initMixers();
initManifold();
mfIsoState.build = mfIsoModel;
manifoldState.toSheet = (id, mode) => {
  const e = byId(id);
  if (e && mfMigrate(e)) changed();
  mfIsoToSheet(id, mode);
};
initPipeNetwork();
initDynamicInput();
initQuality();
initLevels();
initPhotometry();
initSolidEditor();
initLibrary();
initRecovery();
initFormGuard();
// the store of 3D libraries kept by the offline build before v59.110 (code in localStorage): removed, never run (SEC-10)
try {
  for (const k of Object.keys(localStorage)) if (k.startsWith('kontur.lib.')) localStorage.removeItem(k);
} catch (_) {}
(async () => {
  await idb.open();
  // the vault first: what is stored is encrypted, a project password is asked before anything is read
  if ((await vaultInit()) === 'locked') await vaultLockScreen();
  await agApiKeyLoad();
  const stored = (await idb.all('assets')) || [];
  let plainFiles = false;
  for (const a0 of stored) {
    const a = assetSanitize(await vaultAssetIn(a0));
    if (!a) continue;
    if (a.kind === 'file' && !a0.enc) plainFiles = true;
    ASSETS.set(a.id, a);
  }
  if (plainFiles && vaultState.key) vaultRestoreFiles();
  const bi = builtins();
  const fresh = [];
  for (const a of bi) {
    const old = ASSETS.get(a.id);
    if (!old) {
      fresh.push(a);
      ASSETS.set(a.id, a);
    } else {
      old.meshes = a.meshes;
      assetGeomInfo(old);
    }
  }
  if (fresh.length) idb.putMany('assets', fresh);
  // the starter library built into the program: once, on the first start
  try {
    await loadStarter(false);
  } catch (err) {}
  let js = await idb.get('kv', 'project');
  let legacy = typeof js === 'string';
  if (js && typeof js === 'object') {
    try {
      js = await vaultOpen(js);
    } catch (err) {
      js = null;
      log('Сохранённый в браузере проект не расшифровался — открыт пример', true);
    }
  }
  if (!js) {
    try {
      js = localStorage.getItem(KEY);
      legacy = !!js;
    } catch (_) {}
  }
  // a start that did not reach the first frame (flag set before the saved project is read, removed after the first frame) is
  // not repeated blindly: the user chooses between the last project and an empty one
  const BOOT_KEY = 'kontur-boot-pending';
  let crashed = false;
  try {
    crashed = localStorage.getItem(BOOT_KEY) != null;
    if (!document.hidden) localStorage.setItem(BOOT_KEY, String(Date.now()));
  } catch (_) {}
  if (js && crashed && (await crashRecoveryScreen(js)) === 'empty') js = null;
  saveBoot();
  // a project stored in the clear by an earlier version is written again, encrypted
  if (legacy && vaultState.key) save();
  if (js) {
    try {
      restore(js);
    } catch (err) {
      console.error(err);
      sample();
    }
  } else sample();
  if (!S.layers.length) sample();
  vaultUpgrade();
  // the fix-ups of an edit (wall joints, devices on their walls) run at once: what is saved right after the start is
  // what opens later
  try {
    syncWalls();
    if (uiHooks.afterEdit) uiHooks.afterEdit();
    documentState.docVer++;
    if (uiHooks.onChanged) uiHooks.onChanged();
  } catch (err) {
    console.error(err);
  }
  new ResizeObserver(resize).observe(cv);
  resize();
  zoomExtents();
  documentState.docVer++;
  renderLayers();
  updateProps();
  syncModes();
  refreshPrompt();
  xBoot();
  log('Контур: план и 3D, единицы в миллиметрах');
  log(
    'Разделы — в шапке. Инструменты раздела — слева, по группам; любую команду можно ввести здесь (Справка → Горячие клавиши и команды)'
  );
  document.fonts && document.fonts.ready.then(dirty);
  cin.focus({ preventScroll: true });
  loop();
  // the first frame is drawn: this start is complete
  const bootDone = () => {
    try {
      localStorage.removeItem(BOOT_KEY);
    } catch (_) {}
  };
  requestAnimationFrame(() => requestAnimationFrame(bootDone));
  try {
    if (window.claude && window.claude.use) filesState.downloads = await window.claude.use('downloads');
  } catch (_) {}
})();

