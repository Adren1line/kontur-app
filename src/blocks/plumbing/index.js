// Публичный API блока plumbing; генерируется tools/imports.js — не править вручную.
export { pipeAxisZ, pipeCross } from './crossings.js';
export { drainH, drainName, drainY, pipeInWallZone } from './drains.js';
export { FIXK, FIX_ACT, FIX_INFO } from './fixtures.js';
export { leakRoute, leakZone, leakZones, leakZonesSet } from './leak-sensors.js';
export { MF3, mf3GL, mf3Normals, mf3Pick, mf3Proj } from './manifold-3d.js';
export { MFE, mf3Esc, mfeCmd, mfeOpen3D, mfeSelect, renderCollTab } from './manifold-ed.js';
export { mfIsoModel } from './manifold-iso.js';
export { mfMigrate, mpApplyTemplate, mpConnect, mpDo, mpInsertAt, mpMove, mpRotate } from './manifold-ops.js';
export { mpCatalog, mpCatalogCards, mpNew, mpPorts } from './manifold-parts.js';
export { MFC, initManifold, manifoldState, mfDefault, mfLay, mfSvg, mfTemplateCfg } from './manifold.js';
export { hygGeo, initMixers, mixerGeo, shsGeo } from './mixers.js';
export { bundleSnap, pipeModuleClips, snapPipes } from './pipe-bundles.js';
export { fitFind, fitPort, fitRow, fitSleeve, fitXf } from './pipe-fit.js';
export { pwRuns } from './pipe-inwall.js';
export { clampStep, initPipeNetwork, insTh, pipeClampFix, pipeTeesOf, sockClampTs } from './pipe-network.js';
export {
  PD,
  PLIB,
  PMAT,
  PSYS,
  SEW_MIN,
  V3d,
  V3m,
  V3n,
  V3s,
  decompose,
  pipeModules,
  pipeZ,
  plib,
  portAt,
  portsOf,
  sAng,
  snapTurn
} from './pipes.js';
export { PLUMB_CATS, plumbShow, plumbShowSet } from './plumb-cat.js';
export { riserNodeDef } from './risers.js';
export { finTh, initSanitaryLib, instGeo, openSanLib, sanAll } from './sanitary-lib.js';
export {
  pkCross,
  pkElbowRec,
  pkFind,
  pkJob,
  pkPort,
  pkRow,
  pkSockRec,
  pkTrim,
  sfitAsvRec,
  sfitClipRec,
  sfitCols,
  sfitCutName,
  sfitDrawAsv,
  sfitDrawClamps,
  sfitDrawSockets,
  sfitFixRows,
  sfitLens,
  sfitPipeName,
  sfitRunPieces
} from './sewer-fit.js';
export { sewObstacles, sewerGenerate } from './sewer-gen.js';
export { teceModuleAt } from './tece-modules.js';
export { vtOf } from './viega-traps.js';
export { WV_ELB, wvFace, wvOut, wvValve } from './wall-valve.js';
export { waterGenerate } from './water-gen.js';
