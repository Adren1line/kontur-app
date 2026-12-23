// Публичный API блока building; генерируется tools/imports.js — не править вручную.
export { BRK, CTPL, MAT_CLS, boardsAll, insAll, lib, profsAll, registerLib } from './build-catalog.js';
export { ceilSet, curWtSet, screedSet, wallBtnSet, wtypesPush, wtypesSet } from './doc-api.js';
export { ALU_SYS, drawAluPlan, winAluCfg } from './openings/curtain-walls.js';
export { doorDrawModel, doorSheets } from './openings/door-drawings.js';
export { closerSet, doorInner3, doorSeal3, handleSet, hingeSet, leafBody, stopSet } from './openings/door-hw.js';
export { applyDoorMode, defDoorCfg, doorModel, entryFrame, entryLeaf, leafRot, setTimeout0 } from './openings/doors.js';
export { GL_HANDLE } from './openings/glass-hw.js';
export { glassSheets } from './openings/glass-view.js';
export { archInView, archSheetDims } from './openings/opening-dims.js';
export {
  apexXZ,
  archOf,
  areaXZ,
  boxXZ,
  clipBox,
  insetXZ,
  isArched,
  isRectOutline,
  opOutline,
  sideXZ,
  topAtXZ
} from './openings/opening-outline.js';
export { bindCfg } from './openings/opening-panels.js';
export { cornerPieces, opArea, opDefaults, openingFills, prismXZ } from './openings/openings.js';
export { SILL_M, WSYS, defWinCfg, hingeAtHigh, winDoorToggle, winModel, winOpRects } from './openings/windows.js';
export { CEILK, ceilFrameEdges, ceilLayout, ceilOutline, ceilTh } from './slabs/ceilings.js';
export { fpInfo, fpOpen, fpState } from './slabs/floor-parts-ui.js';
export { fpInner, fpJointNames, fpRegions } from './slabs/floor-parts.js';
export {
  addFloorZ,
  distToPoly,
  floorAt,
  floorChecks,
  floorLayer,
  floorLayersOf,
  floorSrcOf,
  floorZoneAt,
  floorsState,
  fpSetMat,
  roomAt,
  roomFloorPolyAt,
  roomPolyAt,
  scrMinAll,
  wallsFootprint,
  zoneSurf
} from './slabs/floors.js';
export {
  RL_TOL,
  lvEntsOf,
  lvErase,
  lvFind,
  lvLocalZ,
  lvNeighbour,
  lvPush,
  rlinkAdd,
  rlinkAt,
  rlinkAxial,
  rlinkDel,
  rlinkEnd,
  rlinkGet,
  rlinkLevels,
  rlinkList,
  rlinkPierce,
  rlinkPlan,
  rlinkProvider
} from './slabs/level-links.js';
export {
  LV,
  WLV,
  WLVKEEP,
  addLevel,
  drawLvOverlay,
  drawLvUnderlay,
  initLevels,
  levelsState,
  lvById,
  lvCur,
  lvEntById,
  lvMark,
  lvShow3D,
  openLevels,
  specAllLevels,
  switchLevel,
  sync3DLevels,
  withLevel,
  withLevelView
} from './slabs/levels.js';
export { CUTK, coverCuttersIn, cutPolys, floorFinOf } from './slabs/plan-cutters.js';
export { offsetPolyline, slabHoles, slabOutline } from './slabs/railings.js';
export { ceilSlabTop, lvArr, secondLight, slabCsgMeshes, slabPierce, slabUnder } from './slabs/second-light.js';
export { sholeCen, sholeNear, sholePoly, slabHoleAt } from './slabs/slab-openings.js';
export { wallSnd } from './sound-checks.js';
export { SND_SRC } from './sound-systems.js';
export { wallSpecArea } from './spec-building.js';
export { stairDefaults } from './stairs/stairs.js';
export { DYNK, PANEL_M, loadCheck } from './structure/reinforcement.js';
export { addRH, hatchAxis, hatchFrame, hatchViewExtra, hatchesNear } from './structure/revision-hatches.js';
export {
  SFIN,
  SINS,
  SMAT,
  SPTS,
  addFeature,
  face2D,
  faceLayout,
  newSolid,
  solidCalc,
  solidEval,
  solidFaces,
  solidTouch
} from './structure/solid-body.js';
export { BRICK_COL, GLULAM_BEAM, GLULAM_COL, STEEL, sizesOf, steelSection } from './structure/steel-profiles.js';
export { clashOfNew } from './structure/struct-clash.js';
export { colPoly, placeOnCol, structBox } from './structure/structure.js';
export { vedRoomRows } from './ved-building.js';
export { frameClashText, frameIssues, planWay } from './walls/frame-acts.js';
export { FRAME_GAP, frameClash, stayStuds } from './walls/frame-bodies.js';
export {
  HANGER_H,
  HANGER_W,
  hangerPut,
  liningProfPut,
  liningTrackPut,
  studPut,
  trackPut
} from './walls/frame-parts.js';
export { slideSide } from './walls/frame-slide.js';
export { packSheets } from './walls/gkl-sheets.js';
export {
  PK,
  defaultProfiles,
  getProf,
  profLibAdd,
  profLibFind,
  profLibGet,
  profOpts,
  profReady
} from './walls/profiles.js';
export {
  arcBendPoly,
  arcLocal,
  arcOf,
  arcPrism,
  arcPt,
  arcStep,
  sagittaOfR,
  sagittaThrough,
  wArcTan
} from './walls/wall-arc.js';
export { autoJoinEnd, joinWallsCmd } from './walls/wall-autojoin.js';
export { arcR, cornerArcs, mortarFill, stripChords, wallFaceRounds } from './walls/wall-corners.js';
export { setCurWt, wtQuickMenu } from './walls/wall-current.js';
export { wallLiningPolys } from './walls/wall-lining.js';
export {
  passOutline,
  passPlanPoly,
  passRing,
  passSpan,
  wallAxisHit,
  wallPassCuts,
  wallPassGeom,
  wallPasses
} from './walls/wall-passes.js';
export {
  BUILDUP_FREE_GAP,
  FIN,
  KN,
  MATS,
  RAL,
  SHEETS,
  WALL_PRESETS,
  buildupFree,
  buildupOf,
  buildupStud,
  cavityOf,
  computeType,
  coreOf,
  defFin,
  defaultWallTypes,
  findOrMakeType,
  isFramedType,
  isKnauf,
  isMasonryCls,
  isRC,
  knName,
  knaufToCustom,
  presetLabel,
  presetType,
  setBuildup,
  tcache,
  typeOf,
  wallBaseOf
} from './walls/wall-types.js';
export {
  RFK,
  RFLIM,
  WLOC,
  WLOC_SHORT,
  byId,
  clipX,
  clipY,
  coreRangeT,
  doorMass,
  drawStudsPlan,
  flipSelWalls,
  gklFrame3D,
  gklWall,
  hosted,
  joinsAll,
  lineX,
  locOffT,
  nicheBands,
  nicheHoles,
  opInfo,
  prismL,
  rectSub,
  syncWalls,
  wallFrame,
  wallInfo,
  wallNiches,
  wallPieces
} from './walls/walls.js';
