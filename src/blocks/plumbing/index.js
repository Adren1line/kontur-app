// Публичный API блока plumbing; генерируется tools/imports.js — не править вручную.
export { pkmClampAt, pkmPutItems, pkmSeat } from './asm-sewer-mep.js';
export { pkrEnv } from './asm-sewer-route.js';
export { sewSlopeMin } from './asm-sewer-sim.js';
export { wtrClampAt, wtrIsClamp } from './asm-water-mep.js';
export { sewClampGap } from './clamp-fix.js';
export { pipeAxisZ, pipeCross } from './crossings.js';
export { drainH, drainName, drainY, pipeInWallZone } from './drains.js';
export { FIXK } from './fixtures.js';
export { leakRoute, leakZone, leakZones, leakZonesSet } from './leak-sensors.js';
export { MF3, mf3GL, mf3Normals, mf3Pick, mf3Proj } from './manifold-3d.js';
export { MFE, mf3Esc, mfeCmd, mfeOpen3D, mfeSelect, renderCollTab } from './manifold-ed.js';
export { mfIsoModel } from './manifold-iso.js';
export { mfMigrate, mpApplyTemplate, mpConnect, mpDo, mpInsertAt, mpMove, mpRotate } from './manifold-ops.js';
export { mpCatalog, mpCatalogCards, mpNew, mpPorts } from './manifold-parts.js';
export { MFC, initManifold, manifoldState, mfDefault, mfLay, mfSvg, mfTemplateCfg } from './manifold.js';
export { hygGeo, initMixers, mixerGeo, shsGeo } from './mixers.js';
export { bundleSnap, snapPipes } from './pipe-bundles.js';
export { holderPitch, holderTop } from './pipe-holders.js';
export { pwRuns } from './pipe-inwall.js';
export { clampStep, initPipeNetwork, insTh, waterDn, waterFlow } from './pipe-network.js';
export {
  PD,
  PLIB,
  PMAT,
  PSYS,
  V3m,
  decompose,
  pipeZ,
  plib,
  portAt,
  portsBy,
  portsOf,
  sAng,
  snapTurn
} from './pipes.js';
export { PLUMB_CATS, plumbShow, plumbShowSet } from './plumb-cat.js';
export { rkAngOf, rkChecks, rkDirXY, rkLayout, rkPorts, rkSideOf, rkTeeShift, rkTees } from './riser-sewer.js';
export { riserNodeDef } from './risers.js';
export { finTh, initSanitaryLib, instGeo, openSanLib, sanAll } from './sanitary-lib.js';
export { pkElbowRec, pkFind } from './sewer-fit.js';
export { sewObstacles, sewerGenerate } from './sewer-gen.js';
export { teceModuleAt } from './tece-modules.js';
export { vtOf } from './viega-traps.js';
export { WG_INS, waterGenerate } from './water-gen.js';
