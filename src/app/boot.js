/**
 * app/boot.js
 *
 * Start-up: wires all UI modules to the page (init* functions in load order), restores the autosaved project,
 * exposes the debug handle.
 */
import {
  AGS,
  agAcceptRun,
  agBuild,
  agCheckProject,
  agRejectRun,
  agRuns,
  agUnderstand,
  agentAsk
} from '../agent/flow.js';
import { AG, agApiKeyLoad } from '../agent/model.js';
import { agApply } from '../agent/ops.js';
import { initAgent } from '../agent/panel.js';
import { agSummary } from '../agent/summary.js';
import {
  asmAdd,
  asmAim,
  asmBodies,
  asmBranch,
  asmChain,
  asmChecks,
  asmClash,
  asmConnect,
  asmDelete,
  asmDo,
  asmDock,
  asmDockNear,
  asmDocks,
  asmJointOf,
  asmJoints,
  asmLine,
  asmLinkOf,
  asmMove,
  asmNew,
  asmPart,
  asmPortsW,
  asmRotate,
  asmSetLen,
  asmSpecRows,
  asmSummary,
  asmSwap,
  asmSys,
  asmSystems,
  asmUndock,
  asmVariantInfo,
  asmVariantKinds,
  asmVariantOf,
  asmVariantSet,
  asmW
} from '../blocks/assembly/index.js';
import {
  LV,
  addFloorZ,
  addLevel,
  byId,
  computeType,
  defWinCfg,
  floorAt,
  fpInfo,
  fpOpen,
  fpRegions,
  fpSetMat,
  fpState,
  gklFrame3D,
  gklWall,
  initLevels,
  lvCur,
  lvFind,
  lvPush,
  newSolid,
  opInfo,
  openLevels,
  packSheets,
  rlinkList,
  roomPolyAt,
  solidCalc,
  switchLevel,
  syncWalls
} from '../blocks/building/index.js';
import {
  ASSETS,
  SKIN_SLOTS,
  assetGeomInfo,
  builtins,
  cafeAssets,
  cafeBind,
  idb,
  libModel,
  libModelInfo,
  libModelReady,
  libModelWhen,
  skinGet,
  skinSet,
  vaultAssetIn,
  vaultInit,
  vaultIsWrapped,
  vaultOpen,
  vaultRestoreFiles,
  vaultSetPassword,
  vaultState,
  vaultUnlock,
  vaultUnwrapFile,
  vaultWrapFile
} from '../blocks/catalog/index.js';
import { issuesNow, validate } from '../blocks/checks/index.js';
import { CMDS, commandsState, mkDuct, mkPipe, placeOnWall, startCmd } from '../blocks/commands/index.js';
import { initDynamicInput, modifyState, tFont, textEditor } from '../blocks/drafting/index.js';
import { clipModel, clipStations } from '../blocks/electrical/conduit-clips.js';
import {
  SER_OWN,
  WCAT,
  addIES,
  autoWirePanel,
  defBlk,
  initJunctionBoxes,
  initLedPorts,
  initPhotometry,
  isLight,
  isSwitch,
  jbAll,
  lcalcDefaults,
  lcalcRun,
  ledCallout,
  ledFeed,
  lightKeyOf,
  psuPlan,
  routeAll,
  wireAxis3,
  wireRoute,
  wireZRange
} from '../blocks/electrical/index.js';
import { initPanelEntries } from '../blocks/electrical/panel-entries.js';
import {
  FG_PROFILES,
  facePath,
  fgSheetSvg,
  initLayoutView,
  openMoldingEditor,
  trimWallAdd,
  trimWallPath
} from '../blocks/finishes/index.js';
import {
  K3,
  KD,
  cbDefaults,
  cwCreate,
  cwGeom,
  cwNiche,
  cwView,
  furnModel,
  hiddenDoorFor,
  hwHingeAvoid,
  hwHingeUse,
  kitAutofill,
  kitChecks,
  kitDefaults,
  kitLayout,
  openCasework,
  openFurnDraw,
  openKitchen,
  openSheetEditor,
  renderKitchen,
  sheetPreset
} from '../blocks/furniture/index.js';
import { initHeating, radDefaults } from '../blocks/heating/index.js';
import {
  acSpigots,
  attachAtEnd,
  flexConnect,
  hvFollow,
  hvPorts,
  hvSpigots,
  initAirCalc,
  initAirRoom,
  initVentTerminals,
  insertInline,
  insertSilencer,
  labelSystems,
  openAirCalc,
  ventAlbum,
  ventLinkAuto,
  ventLinkMake,
  ventLinkRemove,
  vsDefaults
} from '../blocks/hvac/index.js';
import {
  filesState,
  initImport,
  initLibrary,
  konBuild,
  konRead,
  loadStarter,
  parseIFC,
  saveKontur,
  writeIFC,
  writeIFCAsync
} from '../blocks/io/index.js';
import {
  MEPC,
  MEPED,
  MEPM,
  MEPSIM,
  MEPV,
  MSK,
  SIMK,
  initMepMode,
  mepmAlign,
  mepmAlignApply,
  mepmAlignChain,
  mepmArm,
  mepmAsm,
  mepmCanOpen,
  mepmCmd,
  mepmEnter,
  mepmExit,
  mepmFromAuto,
  mepmInsert,
  mepmLenKeep,
  mepmLevelLinks,
  mepmLineTool,
  mepmPartHold,
  mepmPartInfo,
  mepmPartLen,
  mepmPartLock,
  mepmPartSlope,
  mepmPartSwap,
  mepmPartTurn,
  mepmPlane,
  mepmPorts,
  mepmProjW,
  mepmRefresh,
  mepmRiserAt,
  mepmRiserSpan,
  mepmRun,
  mepmScope,
  mepmSetSlope,
  mepmShow,
  mepmStartAt,
  mepmSys,
  mepmSystem,
  mepmTurn,
  mepmVariant,
  mepmW,
  mepmXPorts,
  mepsimNet,
  mepsimOpen,
  mepsimRate,
  mepsimRun,
  mepsimScn,
  mepsimScnDo,
  mepsimStop,
  simHyd,
  simSolve,
  skAddLine,
  skAt,
  skBuild,
  skCmd,
  skMove,
  skOf,
  skPorts,
  skSelect,
  skSolve
} from '../blocks/mep/index.js';
import { MEPR, mepmRiserHandles, mepmRiserTorn } from '../blocks/mep/mepm-riser.js';
import {
  FIXK,
  MF3,
  MFE,
  bundleSnap,
  initManifold,
  initMixers,
  initPipeNetwork,
  initSanitaryLib,
  leakRoute,
  leakZone,
  leakZonesSet,
  manifoldState,
  mf3Pick,
  mf3Proj,
  mfDefault,
  mfIsoModel,
  mfLay,
  mfMigrate,
  mfTemplateCfg,
  mfeCmd,
  mfeOpen3D,
  mfeSelect,
  mpApplyTemplate,
  mpCatalog,
  mpCatalogCards,
  mpConnect,
  mpDo,
  mpInsertAt,
  mpMove,
  mpNew,
  mpPorts,
  mpRotate,
  openSanLib,
  pipeCross,
  pipeInWallZone,
  pkFind,
  portsOf,
  pwRuns,
  sewerGenerate,
  waterGenerate
} from '../blocks/plumbing/index.js';
import { DEVK, FAMS, entPorts, flowPathOf, flowPathsDrop, methodZ, wireLen } from '../blocks/routing/index.js';
import {
  initSpec,
  specRowsPriced,
  specThumb,
  specThumbsBatch,
  specThumbsForget,
  vedAdd,
  vedById,
  vedCompute,
  vedCsv,
  vedList,
  vedNatWidth,
  vedPartLayout,
  vedPatch,
  vedSources,
  vedXlsx
} from '../blocks/spec/index.js';
import {
  esc,
  initFormGuard,
  loaderDone,
  log,
  openWindow,
  placeNear,
  progressStart,
  progressState,
  withProgress
} from '../blocks/uikit/index.js';
import {
  assetLines,
  dirty,
  drawEnt,
  drawModel,
  entLines,
  initRender,
  loop,
  pickAt,
  render,
  renderHooks,
  resize,
  s2w,
  snapHooks,
  topLines,
  w2s,
  zoomExtents,
  zoomToEnts
} from '../blocks/view2d/index.js';
import {
  OA3,
  V3,
  build3,
  cull3Stat,
  dedupStats,
  flowFxFreeze,
  flowFxHighlight,
  flowFxOverview,
  flowFxParticles,
  flowFxShow,
  flowFxState,
  flowFxSync,
  flowFxTick,
  flowFxToggle,
  glRelease,
  glStats,
  glSweep,
  initBuild,
  initQuality,
  oa3Groups,
  oa3IsOpen,
  oa3One,
  oa3Pose,
  oa3Toggle,
  oa3Xray,
  req3,
  s3Stat,
  setNV,
  setView,
  sync3D,
  sync3DBusy
} from '../blocks/view3d/index.js';
import {
  PIC_RENDER,
  addCamVp,
  addImg,
  addMfIsoSheet,
  addPicItem,
  addPlanVp,
  addSheet,
  addSpec,
  addStarterSet,
  addVedItem,
  addViewVp,
  albDocHTML,
  albumData,
  albumSheetsDoc,
  arStart,
  arState,
  camAspectOf,
  camById,
  camCutPlane,
  camFFromEdge,
  camGeo,
  camList,
  camMenuFill,
  camMenuItems,
  camNew,
  camPose,
  camRasterX,
  camSheetCfg,
  camShotSave,
  camSnaps,
  camViewEnter,
  camViewExit,
  camViewState,
  camViewUpdate,
  enterMS,
  exitMS,
  fFromFov,
  fovFromF,
  geoVer,
  goSheet,
  imgsReady,
  mfIsoDrawing,
  mfIsoState,
  mfIsoToSheet,
  mkDim3,
  openAlbumEditor,
  openSpecAlbum,
  openVed,
  openViews,
  pic3dAdd,
  pic3dUpdate,
  picAdd,
  picDpi,
  picDpiPref,
  picFromFile,
  picGet,
  picGpuMax,
  picImportFiles,
  picOnDrop,
  picOnPaste,
  picPurge,
  picRenderPx,
  picReplace,
  picStats,
  picTiles,
  proj,
  setHTML,
  shCur,
  shSize,
  sheetCanvas,
  sheetsHTML,
  specAlbumDoc,
  vedItems,
  vedSheetHtml,
  vedSheetSync,
  vedSizesOf,
  vedToSheet,
  vedUiState,
  viewsList,
  vpArchDims,
  vrAim,
  vrPanelModel,
  vrPress,
  vrRefreshButton,
  vrStart,
  vrState,
  vrStop,
  vrTeleport,
  vrTurn,
  wallLayers3D
} from '../blocks/views/index.js';
import { assetSanitize } from '../core/doc-sanitize.js';
import {
  S,
  dimStyle,
  docView,
  documentState,
  ensureLayer,
  in2d,
  textStyle,
  uiHooks,
  view,
  visible,
  wsView
} from '../core/document.js';
import { samplePts } from '../core/entity-geometry.js';
import { $, cin, cv } from '../core/env.js';
import {
  FONT_DEFAULT,
  FONT_REG,
  ensureFont,
  fontCss,
  fontFaceCss,
  fontHooks,
  fontInstalled,
  fontShown,
  fontStack
} from '../core/fonts.js';
import { P, polyCentroid } from '../core/geom.js';
import { KEY, addEnt, changed, fileMarkSaved, pushUndo, restore, save, saveBoot, snapshot } from '../core/history.js';
import { MB, meshState } from '../core/mesh.js';
import { selSet } from '../core/model-api.js';
import { NV, TN, XT } from '../core/xt.js';
import { sample } from '../samples/sample.js';
import { initBrowserPanel, renderBrowser } from '../ui/browser-panel.js';
import { openCatalog } from '../ui/catalog.js';
import { initCommandLine, refreshPrompt } from '../ui/command-line.js';
import { initCompact } from '../ui/compact.js';
import { initContextMenu } from '../ui/context-menu.js';
import { initDialogGrid } from '../ui/dialog-grid.js';
import { helpBoot } from '../ui/help-ui.js';
import { initKeyboard } from '../ui/keyboard.js';
import { initLayerSwitch } from '../ui/layer-switch.js';
import { initLayersPanel, renderLayers } from '../ui/layers-panel.js';
import { initLayout } from '../ui/layout.js';
import { initMatchProps } from '../ui/match-props.js';
import { MENUS, initMenubar, openHelp } from '../ui/menubar.js';
import { initMepDialog, openMEP } from '../ui/mep-dialog.js';
import { OD, openObj } from '../ui/object-dialog.js';
import { initPalette } from '../ui/palette.js';
import { initPointer, updateCursor } from '../ui/pointer.js';
import { initProfilesDialog, openProfiles } from '../ui/profiles-dialog.js';
import { fieldSet, updateProps } from '../ui/properties.js';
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
  solidPushRect
} from '../ui/solid-editor.js';
import { dimSampleSvg, openTextStyles, textSampleHtml } from '../ui/text-styles-dialog.js';
import { GRP, GRPL } from '../ui/tool-groups.js';
import { TOOL_SVG, initToolbar, syncModes } from '../ui/toolbar.js';
import { openVault, vaultLockScreen, vaultUpgrade } from '../ui/vault-ui.js';
import { openWT } from '../ui/wall-types-dialog.js';
import { CMDHELP, HELP, TLBL, TT, WS, WSDEF, curWS, initWsView, setWS } from '../ui/workspaces.js';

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
      w => `<button data-ws="${esc(w.id)}"><b class="wab">${esc(w.ab)}</b><span class="wnm">${esc(w.n)}</span></button>`
    ).join('');
  $('#wsmenu').onclick = ev => {
    const b = ev.target.closest('button');
    if (b) setWS(b.dataset.ws);
  };
  $('#bNV').onclick = () => setNV(!NV.on);
  $('#bFlow').onclick = () => flowFxToggle();
  $('#bFlowHl').onclick = () => flowFxHighlight();
  flowFxHighlight(flowFxState.hl);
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
      trimWallAdd,
      fgSheetSvg,
      fgProfiles: () => FG_PROFILES,
      sheetPreset,
      cbDefaults,
      openSheetEditor,
      entLines,
      assetLines,
      topLines
    },
    kit: { kitDefaults, kitAutofill, kitChecks },
    furnView: { cw: cwView, k: () => K3 },
    furnAnim: {
      toggle: oa3Toggle,
      one: oa3One,
      groups: oa3Groups,
      isOpen: oa3IsOpen,
      pose: oa3Pose,
      clock: OA3,
      xray: oa3Xray
    },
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
    proj,
    shSize,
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
    mkPipe,
    fpInfo,
    fpOpen,
    fpRegions,
    fpSetMat,
    fpState,
    commandsState,
    mkDim3,
    sheetsHTML,
    specAlbumDoc,
    specRowsPriced,
    specThumb,
    specThumbsBatch,
    specThumbsForget,
    albumSheetsDoc,
    albDocHTML,
    albumData,
    openSpecAlbum,
    openAlbumEditor,
    enterMS,
    exitMS,
    sheetCanvas,
    addPlanVp,
    addCamVp,
    vpArchDims,
    addImg,
    addSpec,
    openVed,
    vedUiState,
    vedToSheet,
    picAdd,
    picGet,
    addPicItem,
    picImportFiles,
    picFromFile,
    picReplace,
    PIC_RENDER,
    picDpi,
    picDpiPref,
    picGpuMax,
    picRenderPx,
    picTiles,
    camById,
    camFFromEdge,
    camList,
    camNew,
    camPose,
    camSheetCfg,
    camViewEnter,
    camViewExit,
    camViewState,
    camViewUpdate,
    camShotSave,
    camMenuItems,
    camMenuFill,
    camCutPlane,
    camAspectOf,
    fFromFov,
    fovFromF,
    pic3dAdd,
    pic3dUpdate,
    picPurge,
    picStats,
    picOnPaste,
    picOnDrop,
    addSheet,
    addVedItem,
    vedNatWidth,
    vedSheetSync,
    vedAdd,
    vedPatch,
    vedCompute,
    vedSources,
    vedList,
    vedById,
    vedItems,
    vedSizesOf,
    vedPartLayout,
    vedSheetHtml,
    vedXlsx,
    vedCsv,
    setHTML,
    imgsReady,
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
    progressState,
    progressStart,
    withProgress,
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
    hwHingeAvoid,
    hwHingeUse,
    libModel,
    libModelInfo,
    libModelReady,
    libModelWhen,
    kitLayout,
    KD,
    openMoldingEditor,
    XT,
    renderKitchen,
    pipeInWallZone,
    pwRuns,
    openCatalog,
    openProfiles,
    openTextStyles,
    updateProps,
    fieldSet,
    radDefaults,
    defWinCfg,
    cbDefaults,
    ensureLayer,
    tFont,
    dimStyle,
    textStyle,
    dimSampleSvg,
    textSampleHtml,
    fonts: { FONT_REG, ensureFont, fontInstalled, fontFaceCss, fontCss, fontStack, fontShown },
    openSanLib,
    openLevels,
    openFurnDraw_: openFurnDraw,
    selectAndShow,
    setWS,
    setView,
    byId,
    lvCur,
    selSet,
    openWT,
    openViews,
    view,
    dirty,
    changed,
    addEnt,
    wireRoute,
    wireAxis3,
    wireZRange,
    wireLen,
    methodZ,
    clipStations,
    clipModel,
    MB,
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
    ledCallout,
    ledFeed,
    autoWirePanel,
    snapHooks,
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
    addLevel,
    lvPush,
    lvFind,
    rlinkList,
    ventLinkMake,
    ventLinkAuto,
    ventLinkRemove,
    zoomExtents,
    zoomToEnts,
    gklFrame3D,
    gklWall,
    syncWalls,
    wallLayers3D,
    computeType,
    V3,
    glStats,
    dedupStats,
    cull3Stat,
    sync3D,
    glSweep,
    glRelease,
    meshState,
    FIXK,
    leakRoute,
    leakZone,
    leakZonesSet,
    portsOf,
    req3,
    arState,
    arStart,
    vrAim,
    vrPanelModel,
    vrPress,
    vrRefreshButton,
    vrStart,
    vrState,
    vrStop,
    vrTeleport,
    vrTurn,
    flowPathOf,
    flowPathsDrop,
    flowFxState,
    flowFxShow,
    flowFxSync,
    flowFxFreeze,
    flowFxHighlight,
    flowFxOverview,
    flowFxParticles,
    flowFxToggle,
    flowFxTick,
    // the MEP mode (blocks/mep): the state, the entry and the exit, the editor and its commands, the operations of the mode
    mep: {
      MEPM,
      MEPED,
      MEPC,
      MEPV,
      mepmEnter,
      mepmExit,
      mepmShow,
      mepmScope,
      mepmVariant,
      mepmFromAuto,
      /** the choice of the system of the mode (the sewer, the water by medium and series) and the ports of the other elements it docks with */
      mepmSystem,
      mepmXPorts,
      /** the links of the assemblies through the slab (the tests and the pictures link the risers of two levels) */
      mepmLevelLinks,
      mepmCmd,
      mepmArm,
      mepmLineTool,
      mepmRefresh,
      mepmAsm,
      mepmSys,
      mepmPorts,
      mepmInsert,
      mepmStartAt,
      mepmSetSlope,
      mepmTurn,
      mepmRun,
      mepmPartInfo,
      mepmPartLen,
      mepmPartSlope,
      mepmPartSwap,
      mepmPartTurn,
      /** the lock of parts, the end a pipe keeps, which end stays (TASK-mlk1) */
      mepmPartLock,
      mepmPartHold,
      mepmLenKeep,
      /** «Выставить» (TASK-mal1): the plan for two ports, the editable chain, the application of the plan */
      mepmAlign,
      mepmAlignApply,
      mepmAlignChain,
      mepmProjW,
      mepmW,
      mepmCanOpen,
      /** the working plane of the editor and the place / the levels of a riser by the command «Стояк» */
      mepmPlane,
      mepmRiserAt,
      mepmRiserSpan,
      /** the depth of the undo stack (the tests count the undo steps of an action) */
      skOf,
      skBuild,
      skSolve,
      skAddLine,
      skAt,
      skMove,
      skPorts,
      skCmd,
      skSelect,
      MSK,
      /** the riser taken in the mode: its state, its handles, the branches the last edit has parted (mepm-riser.js) */
      MEPR,
      mepmRiserHandles,
      mepmRiserTorn,
      MEPUNDO: () => documentState.undoS.length
    },
    // the simulation of the MEP mode (blocks/mep/mepsim-*): the state of the run, the start and the stop, the calculation and the scenarios
    sim: {
      MEPSIM,
      SIMK,
      mepsimRun,
      mepsimStop,
      mepsimOpen,
      mepsimRate,
      mepsimNet,
      mepsimScn,
      mepsimScnDo,
      simSolve,
      simHyd
    },
    // the core of an assembly by ports (blocks/assembly): the systems, the element «asm», the operations and the variants «auto / manual»
    asm: {
      asmSys,
      asmSystems,
      asmJoints,
      asmJointOf,
      asmNew,
      asmAdd,
      asmDo,
      asmChain,
      asmAim,
      asmLinkOf,
      asmPart,
      asmW,
      asmLine,
      asmSetLen,
      asmBranch,
      asmSwap,
      asmConnect,
      asmMove,
      asmRotate,
      asmDelete,
      asmPortsW,
      asmDock,
      asmDockNear,
      asmUndock,
      asmDocks,
      asmChecks,
      asmClash,
      asmBodies,
      asmSpecRows,
      asmSummary,
      asmVariantOf,
      asmVariantInfo,
      asmVariantSet,
      asmVariantKinds,
      entPorts,
      pkFind
    }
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
initMatchProps();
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
initMepMode();
initHeating();
initLayerSwitch();
initScreenHide();
initScreenRotate();
initCompact();
initRotWidget();
initToolbar();
initResponsive();
initLayout();
initDialogGrid();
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
initPanelEntries();
initLedPorts();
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
  // a screen of the start that asks the user ends the start-up screen first (uikit/progress.js loaderDone)
  if ((await vaultInit()) === 'locked') {
    loaderDone();
    await vaultLockScreen();
  }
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
  const bi = [...builtins(), ...cafeAssets()];
  const fresh = [];
  for (const a of bi) {
    const old = ASSETS.get(a.id);
    // the café set is a recipe: the stored record keeps its edits and thumbnail, the geometry is built on first use
    if (a.recipe) {
      if (old) cafeBind(old);
      else ASSETS.set(a.id, a);
      continue;
    }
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
  if (js && crashed) {
    loaderDone();
    if ((await crashRecoveryScreen(js)) === 'empty') js = null;
  }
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
  helpBoot(); // the address `#help=<token>` shows the card of an element's help instead of the interface
  fileMarkSaved(); // what is opened from the browser's autosave counts as the starting point: the reminder is about changes made in this session
  log('Контур: план и 3D, единицы в миллиметрах');
  log(
    'Разделы — в шапке. Инструменты раздела — слева, по группам; любую команду можно ввести здесь (Справка → Горячие клавиши и команды)'
  );
  // the built-in font: the canvas does not load it by itself — the weights of the owner (Light, Regular) and the rest at the start, the plan redraws itself when they arrive
  fontHooks.onLoad = dirty;
  for (const w of [300, 400, 500, 600, 700]) ensureFont(FONT_DEFAULT, w, false);
  ensureFont(FONT_DEFAULT, 400, true);
  document.fonts && document.fonts.ready.then(dirty);
  cin.focus({ preventScroll: true });
  loop();
  // the first frame is drawn: this start is complete — the start-up screen fades out
  const bootDone = () => {
    try {
      localStorage.removeItem(BOOT_KEY);
    } catch (_) {}
    loaderDone();
  };
  requestAnimationFrame(() => requestAnimationFrame(bootDone));
  try {
    if (window.claude && window.claude.use) filesState.downloads = await window.claude.use('downloads');
  } catch (_) {}
})();
