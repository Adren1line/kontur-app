// Публичный API блока views; генерируется tools/imports.js — не править вручную.
export { albumData } from './album-model.js';
export { albDocHTML } from './album-render.js';
export { albumSheetsDoc, openAlbumEditor, openSpecAlbum, specAlbumDoc } from './album-ui.js';
export { arStart, arState } from './ar/ar.js';
export {
  vrAim,
  vrPanelModel,
  vrPress,
  vrRefreshButton,
  vrStart,
  vrState,
  vrStop,
  vrTeleport,
  vrTurn
} from './ar/vr.js';
export { camAspectOf, camCutPlane, camFFromEdge, camPose, fFromFov, fovFromF } from './cam-math.js';
export {
  camById,
  camList,
  camMenuFill,
  camMenuItems,
  camNew,
  camSheetCfg,
  camShotSave,
  camViewEnter,
  camViewExit,
  camViewState,
  camViewUpdate
} from './camera.js';
export {
  HELP_KINDS,
  helpAdd,
  helpDel,
  helpFor,
  helpItems,
  helpPosKey,
  helpQrToSheet,
  helpReadFile,
  helpUrlOk,
  helpVideo
} from './help-store.js';
export { mfIsoDrawing, mfIsoState } from './mf-iso.js';
export { nodeState } from './node.js';
export { fileGet, picAdd, picGet, picPurge, picStats } from './pic-store.js';
export { renderPie3D, wallLayers3D } from './pie3d.js';
export { QR_DESIGN, qrDesignNorm, qrPicture, qrPngUrl, qrStickers } from './qr.js';
export { elecSchemeSvg } from './schemes.js';
export {
  VP_PRESET,
  VP_PRESET_N,
  addSheet,
  proj,
  shCur,
  shInner,
  shSize,
  vedItems,
  vedSizesOf,
  withLv
} from './sheet-model.js';
export {
  PIC_RENDER,
  addPicItem,
  pic3dAdd,
  pic3dUpdate,
  picDpi,
  picDpiPref,
  picFromFile,
  picGpuMax,
  picImportFiles,
  picOnDrop,
  picOnPaste,
  picRenderPx,
  picReplace,
  picTiles
} from './sheet-pic.js';
export { SHT, camGeo, camRasterX, camSnaps, drawSheet, imgsReady } from './sheet-render.js';
export {
  addCamVp,
  addImg,
  addMfIsoSheet,
  addPlanVp,
  addSpec,
  addStarterSet,
  addVedItem,
  addViewVp,
  enterMS,
  exitMS,
  goSheet,
  mfIsoToSheet,
  mkDim3,
  setHTML,
  sheetCanvas,
  sheetsHTML,
  vedSheetHtml,
  vedSheetSync,
  vedToSheet,
  vpArchDims
} from './sheet-ui.js';
export { winRotGet, winRotSet } from './sheet-win.js';
export { entTris, geoVer } from './soft3d.js';
export { openVed, vedUiState } from './ved-ui.js';
export { ascaleSet } from './views-api.js';
export { bindCats, catsUI, openViews, sceneVis, viewsList, vwExtra, vwOf } from './views.js';
