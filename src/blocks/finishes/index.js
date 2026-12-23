// Публичный API блока finishes; генерируется tools/imports.js — не править вручную.
export {
  CEIL_CORN,
  CEIL_CORN_IN,
  ceilBoards,
  ceilBoardsMesh,
  ceilCornerCfg,
  ceilCorners,
  ceilGroup,
  ceilJointLen,
  ceilShadowGaps
} from './ceiling-edges.js';
export { curtainAtWindow } from './curtains.js';
export { EVR_PROFILES, evrFind, evrInfoHtml, evrThumb } from './evroplast.js';
export { FG_PROFILES, fgFind, fgInfoHtml, fgSheetSvg, fgThumb } from './fergipps.js';
export { facePath } from './finish-path.js';
export {
  FACE_BLOCKERS,
  FINM,
  bindZones,
  drawZonesPlan,
  faceFinishAt,
  mkFinish,
  sideObstacles,
  wallSideAt,
  withZones,
  zoneCalc,
  zoneRects,
  zonesPanel
} from './finishing.js';
export { COVER_MAT, coverCfg, coverChecks, coverMesh, coverPanel, coverSpec, drawCover } from './floor-cover.js';
export { initLayoutView } from './layout-view.js';
export { MRPRE } from './mirrors.js';
export { mlFacing, mlSheetDims, openMoldingEditor } from './molding-editor.js';
export { moldingAt } from './moldings.js';
export { profilesPush, profilesSet } from './profiles-api.js';
export { TILEF, isTileK, tileCfg, tileGlue, tileGrout, tileLayout } from './tiles.js';
export { TRIMK, trimChain, trimProfiles, trimWallAdd, trimWallPath } from './trims.js';
