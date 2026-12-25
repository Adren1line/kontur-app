// Публичный API блока electrical; генерируется tools/imports.js — не править вручную.
export { autoKeyWire, segX2, unKeyWire } from './auto-wiring.js';
export { newBlk } from './bticino.js';
export { cableOD, gofraFor, wireColor } from './cables.js';
export {
  addCeilLightParts,
  addCeilSpotHoles,
  ceilLightsKey,
  drawCeilLightsOverlay,
  spotHits
} from './ceiling-lights.js';
export { nearestWallFace } from './dev-host.js';
export { SER_OWN, defBlk, serKey, shade } from './device-series.js';
export { blkBoxes3D, blkMeshes } from './devices-3d.js';
export { DEF_MODS, MOD2K, MODK, blkPanel, drawBlkPosts, keyName, postMods } from './devices.js';
export { dinArt, dinKind, dinRole } from './din-kinds.js';
export { DIN_FINE, dinStages, modPoles } from './din-modules.js';
export {
  elecColorBySet,
  elecConduitClipsSet,
  elecCoverSet,
  elecCurSet,
  elecDefMethodSet,
  elecGroupPhase,
  elecGroupWireColor,
  elecGroupsSet,
  elecJointsSet,
  elecReserveSet,
  elecSet,
  elecSockMethodSet
} from './elec-api.js';
export { furnSocketW } from './furn-load.js';
export { initJunctionBoxes, jbAll, jbPortAt, jbPorts, jbSeries } from './junction-boxes.js';
export { initLedPorts, ledCallout, ledFeed } from './led-lines.js';
export { LCD, ceilAt, devCfgPanel, lightMesh } from './lights.js';
export { SHEATH, panelWires, segDist3, wireTube } from './panel-wiring.js';
export { panelDims, panelLayout, panelMeshes, panelSvgMM, renderPanelTab } from './panel.js';
export { pendFoot, pendIsNew } from './pendants.js';
export { addIES, initPhotometry, lcalcDefaults, lcalcRun } from './photometry.js';
export { isLV, psuPlan } from './power-supplies.js';
export { drawWireEng, rerouteAll, routeAll, routeZ, wireAxis3, wireEng3D, wireRoute, wireZRange } from './routing.js';
export { TMK } from './tracks.js';
export { DEDICATED_PW, WCAT, WIRE_PALETTE, catSwatch, wireColorWarn } from './wire-colors.js';
export {
  JOINTS,
  autoWirePanel,
  isLight,
  isSwitch,
  keyConnected,
  keyLabel,
  lightKeyOf,
  nearestSwitch,
  optimizeWiring,
  switchKeys,
  wireExtra,
  wireKeyOptions,
  wireTopo
} from './wiring.js';
