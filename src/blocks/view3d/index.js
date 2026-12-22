// Публичный API блока view3d; генерируется tools/imports.js — не править вручную.
export {
  applySel3D,
  boxesGroup,
  build3,
  buildDev3,
  buildDoor3,
  buildDuct3,
  buildSlab3,
  buildWin3,
  buildWire3,
  camTo,
  disposeObj,
  hide3Pause,
  hide3Resume,
  hit3,
  initBuild,
  key3,
  s3Stat,
  setView,
  setXray3,
  sweepProfile,
  sync3D,
  sync3DBusy,
  sync3DSoon,
  wirePlain3
} from './build.js';
export { cutReset, cutSet } from './cutaway.js';
export {
  flowFxFaultsOf,
  flowFxFreeze,
  flowFxHighlight,
  flowFxMode,
  flowFxOverview,
  flowFxParticles,
  flowFxShow,
  flowFxSim,
  flowFxSimRate,
  flowFxState,
  flowFxSync,
  flowFxTick,
  flowFxToggle
} from './flow-fx.js';
export { glCreate, glRatio, glRegister, glRelease, glStats, glSweep, glTouch } from './gl-pool.js';
export { hoverFxSet } from './hover-fx.js';
export { applyClip, isNetEnt, netShown, networkViewState, setNV, xHatch, xRenderOverlay } from './network-view.js';
export {
  OA3,
  oa3Action,
  oa3Attach,
  oa3Btns,
  oa3Groups,
  oa3IsOpen,
  oa3One,
  oa3Pose,
  oa3Toggle,
  oa3Xray
} from './open-anim-3d.js';
export {
  oaApply,
  oaApplyDir,
  oaInnerShare,
  oaIsId,
  oaMatrix,
  oaReduced,
  oaRotX,
  oaRotZ,
  oaShift,
  oaState,
  oaStep,
  oaSubs,
  oaTravel
} from './open-anim.js';
export { W3, clear3pick, clearMarks3 } from './placing.js';
export { initQuality, tqWatch } from './quality.js';
export {
  V3,
  camShot,
  dedupStats,
  edgeMat,
  faceNormals,
  featureEdges,
  groupAddMesh,
  init3D,
  is3D,
  lazyPart,
  matFor,
  meshGroup,
  req3,
  sceneState,
  setCamView,
  smoothNormals,
  vertGroups
} from './scene.js';
export { capFillRule, cull3Stat, renderScene } from './section-caps.js';
