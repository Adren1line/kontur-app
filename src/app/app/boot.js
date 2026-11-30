import {
  AGS,
  agAcceptRun,
  agBuild,
  agCheckProject,
  agRejectRun,
  agRuns,
  agUnderstand,
  agentAsk,
} from '../agent/flow.js';
import { AG, agApiKeyLoad } from '../agent/model.js';
import { agApply } from '../agent/ops.js';
import { initAgent } from '../agent/panel.js';
import { agSummary } from '../agent/summary.js';
import { addFloorZ, floorAt, roomPolyAt } from '../blocks/building/slabs/floors.js';
import { LV, initLevels, openLevels, switchLevel } from '../blocks/building/slabs/levels.js';
import { newSolid, solidCalc } from '../blocks/building/structure/solid-body.js';
import { packSheets } from '../blocks/building/walls/gkl-sheets.js';
import { byId, opInfo, syncWalls } from '../blocks/building/walls/walls.js';
import { ASSETS, assetGeomInfo, builtins, idb } from '../blocks/catalog/assets.js';
import { SKIN_SLOTS, skinGet, skinSet } from '../blocks/catalog/skins.js';
import {
  vaultAssetIn,
  vaultInit,
  vaultIsWrapped,
  vaultOpen,
  vaultRestoreFiles,
  vaultSetPassword,
  vaultState,
  vaultUnlock,
  vaultUnwrapFile,
  vaultWrapFile,
} from '../blocks/catalog/vault.js';
import { issuesNow, validate } from '../blocks/checks/validation.js';
import { CMDS, commandsState, mkDuct, placeOnWall, startCmd } from '../blocks/commands/commands.js';
import { initDynamicInput } from '../blocks/drafting/dynamic-input.js';
import { modifyState } from '../blocks/drafting/modify.js';
import { textEditor } from '../blocks/drafting/text.js';
import { SER_OWN, defBlk } from '../blocks/electrical/device-series.js';
import { initJunctionBoxes, jbAll } from '../blocks/electrical/junction-boxes.js';
import { addIES, initPhotometry, lcalcDefaults, lcalcRun } from '../blocks/electrical/photometry.js';
import { psuPlan } from '../blocks/electrical/power-supplies.js';
import { routeAll, wireRoute } from '../blocks/electrical/routing.js';
import { WCAT } from '../blocks/electrical/wire-colors.js';
import { isLight, isSwitch, lightKeyOf } from '../blocks/electrical/wiring.js';
import { facePath } from '../blocks/finishes/finish-path.js';
import { initLayoutView } from '../blocks/finishes/layout-view.js';
import { openMoldingEditor } from '../blocks/finishes/molding-editor.js';
import { trimWallPath } from '../blocks/finishes/trims.js';
import { cbDefaults } from '../blocks/furniture/cabinets.js';
import { openCasework } from '../blocks/furniture/casework-ui.js';
import { cwCreate, cwGeom, cwNiche } from '../blocks/furniture/casework.js';
import { furnModel, openFurnDraw } from '../blocks/furniture/furniture-drawings.js';
import {
  KD,
  kitAutofill,
  kitChecks,
  kitDefaults,
  kitLayout,
  openKitchen,
  renderKitchen,
} from '../blocks/furniture/kitchen.js';
import { hiddenDoorFor, openSheetEditor, sheetPreset } from '../blocks/furniture/sheet-furniture.js';
import { initHeating } from '../blocks/heating/heating.js';
import { acSpigots } from '../blocks/hvac/air-conditioners.js';
import { initAirCalc, openAirCalc } from '../blocks/hvac/air-panel.js';
import { initAirRoom } from '../blocks/hvac/air-room.js';
import {
  attachAtEnd,
  flexConnect,
  hvFollow,
  hvPorts,
  hvSpigots,
  insertInline,
  insertSilencer,
  labelSystems,
  ventAlbum,
} from '../blocks/hvac/air-units.js';
import { vsDefaults } from '../blocks/hvac/vent-shafts.js';
import { initVentTerminals } from '../blocks/hvac/vent-terminals.js';
import { filesState } from '../blocks/io/files.js';
import { writeIFC, writeIFCAsync } from '../blocks/io/ifc-write.js';
import { parseIFC } from '../blocks/io/ifc.js';
import { initImport } from '../blocks/io/import.js';
import { konBuild, konRead, saveKontur } from '../blocks/io/kontur-format.js';
import { initLibrary, loadStarter } from '../blocks/io/library.js';
import { pipeCross } from '../blocks/plumbing/crossings.js';
import { pipeInWallZone } from '../blocks/plumbing/drains.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { MF3, mf3Pick, mf3Proj } from '../blocks/plumbing/manifold-3d.js';
import { MFE, mfeCmd, mfeOpen3D, mfeSelect } from '../blocks/plumbing/manifold-ed.js';
import { mfIsoModel } from '../blocks/plumbing/manifold-iso.js';
import {
  mfMigrate,
  mpApplyTemplate,
  mpConnect,
  mpDo,
  mpInsertAt,
  mpMove,
  mpRotate,
} from '../blocks/plumbing/manifold-ops.js';
import { mpCatalog, mpCatalogCards, mpNew, mpPorts } from '../blocks/plumbing/manifold-parts.js';
import { initManifold, manifoldState, mfDefault, mfLay, mfTemplateCfg } from '../blocks/plumbing/manifold.js';
import { initMixers } from '../blocks/plumbing/mixers.js';
import { bundleSnap } from '../blocks/plumbing/pipe-bundles.js';
import { pwRuns } from '../blocks/plumbing/pipe-inwall.js';
import { initPipeNetwork } from '../blocks/plumbing/pipe-network.js';
import { portsOf } from '../blocks/plumbing/pipes.js';
import { initSanitaryLib, openSanLib } from '../blocks/plumbing/sanitary-lib.js';
import { sewerGenerate } from '../blocks/plumbing/sewer-gen.js';
import { waterGenerate } from '../blocks/plumbing/water-gen.js';
import { DEVK, FAMS } from '../blocks/routing/engineering-data.js';
import { flowPathOf } from '../blocks/routing/flow-path.js';
import { initSpec } from '../blocks/spec/spec.js';
import { esc } from '../blocks/uikit/dom.js';
import { initFormGuard } from '../blocks/uikit/forms.js';
import { log } from '../blocks/uikit/messages.js';
import { placeNear } from '../blocks/uikit/popfit.js';
import { openWindow } from '../blocks/uikit/window.js';
import { assetLines, entLines, topLines } from '../blocks/view2d/model-lines.js';
import { pickAt } from '../blocks/view2d/picking.js';
import { dirty, drawEnt, drawModel, initRender, loop, render, renderHooks } from '../blocks/view2d/render.js';
import { resize, s2w, w2s, zoomExtents, zoomToEnts } from '../blocks/view2d/viewport.js';
import { build3, initBuild, s3Stat, setView, sync3D, sync3DBusy } from '../blocks/view3d/build.js';
import { flowFxShow, flowFxState, flowFxSync, flowFxTick, flowFxToggle } from '../blocks/view3d/flow-fx.js';
import { setNV } from '../blocks/view3d/network-view.js';
import { initQuality } from '../blocks/view3d/quality.js';
import { V3, req3 } from '../blocks/view3d/scene.js';
import { arStart, arState } from '../blocks/views/ar/ar.js';
import { mfIsoDrawing, mfIsoState } from '../blocks/views/mf-iso.js';
import { proj, shCur } from '../blocks/views/sheet-model.js';
import { SHT, camGeo, camRasterX, camSnaps } from '../blocks/views/sheet-render.js';
import {
  addCamVp,
  addImg,
  addMfIsoSheet,
  addPlanVp,
  addSpec,
  addStarterSet,
  addViewVp,
  enterMS,
  exitMS,
  goSheet,
  mfIsoToSheet,
  mkDim3,
  sheetCanvas,
  sheetsHTML,
} from '../blocks/views/sheet-ui.js';
import { geoVer } from '../blocks/views/soft3d.js';
import { openViews, viewsList } from '../blocks/views/views.js';
import { assetSanitize } from '../core/doc-sanitize.js';
import { S, docView, documentState, in2d, uiHooks, view, visible, wsView } from '../core/document.js';
import { samplePts } from '../core/entity-geometry.js';
import { $, cin, cv } from '../core/env.js';
import { P, polyCentroid } from '../core/geom.js';
import { KEY, addEnt, changed, pushUndo, restore, save, saveBoot, snapshot } from '../core/history.js';
import { MB } from '../core/mesh.js';
import { NV, TN, XT } from '../core/xt.js';
import { sample } from '../samples/sample.js';
import { initBrowserPanel, renderBrowser } from '../ui/browser-panel.js';
import { openCatalog } from '../ui/catalog.js';
import { initCommandLine, refreshPrompt } from '../ui/command-line.js';
import { initContextMenu } from '../ui/context-menu.js';
import { initKeyboard } from '../ui/keyboard.js';
import { initLayerSwitch } from '../ui/layer-switch.js';
import { initLayersPanel, renderLayers } from '../ui/layers-panel.js';
import { initLayout } from '../ui/layout.js';
import { MENUS, initMenubar, openHelp } from '../ui/menubar.js';
import { initMepDialog, openMEP } from '../ui/mep-dialog.js';
import { OD, openObj } from '../ui/object-dialog.js';
import { initPalette } from '../ui/palette.js';
import { initPointer, updateCursor } from '../ui/pointer.js';
import { initProfilesDialog, openProfiles } from '../ui/profiles-dialog.js';
import { updateProps } from '../ui/properties.js';
import { crashRecoveryScreen, initRecovery } from '../ui/recovery-ui.js';
import { initResponsive } from '../ui/responsive.js';
import { initRotWidget } from '../ui/rot-widget.js';
import { initScreenHide } from '../ui/screen-hide.js';
import { initScreenRotate } from '../ui/screen-rotate.js';
import { SHORT, initShortLabels } from '../ui/short-labels.js';
import { initSide, renderIssues, renderTools, renderWS, selectAndShow } from '../ui/side-panel.js';
import { initSkins, openSkins, skinSlotsInit } from '../ui/skins-panel.js';
import {
  initSolidEditor,
  openSolidEditor,
  solidEditorState,
  solidPushFace,
  solidPushRect,
} from '../ui/solid-editor.js';
import { GRP, GRPL } from '../ui/tool-groups.js';
import { TOOL_SVG, initToolbar, syncModes } from '../ui/toolbar.js';
import { openVault, vaultLockScreen, vaultUpgrade } from '../ui/vault-ui.js';
import { openWT } from '../ui/wall-types-dialog.js';
import { CMDHELP, HELP, TLBL, TT, WS, WSDEF, curWS, initWsView, setWS } from '../ui/workspaces.js';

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

