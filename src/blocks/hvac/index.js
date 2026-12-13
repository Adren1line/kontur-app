// Публичный API блока hvac; генерируется tools/imports.js — не править вручную.
export { acPorts } from './ac-lines.js';
export { avApplyNet, avApplyRoomFlows, avSeparate } from './air-calc.js';
export { acDim, acSpigots, acZ } from './air-conditioners.js';
export { avRoomPanel, initAirCalc, openAirCalc } from './air-panel.js';
export { acalcDefaults, initAirRoom } from './air-room.js';
export {
  attachAtEnd,
  ductAxisZ,
  ductLen3,
  ductPath3,
  flexConnect,
  hvDim,
  hvFollow,
  hvPorts,
  hvShade,
  hvSpigots,
  hvZ,
  insertInline,
  insertSilencer,
  labelSystems,
  spigotAt,
  ventAlbum,
  ventLabel
} from './air-units.js';
export { NV_TIGHT, nvTightName } from './duct-catalog.js';
export { ductBody3, ductDetails3, ductLib, ductSnapTurn } from './duct-fittings.js';
export { flexBuild } from './duct-joints.js';
export { ductWallCrossings, penetrationMesh } from './duct-penetrations.js';
export { PVC_MAT, PVC_SIZES } from './pvc-ducts.js';
export {
  ventCurSet,
  ventFlexMaxSet,
  ventOffDel,
  ventOffPut,
  ventOffSet,
  ventSet,
  ventSystemsPush,
  ventSystemsSplice,
  ventVmaxSet
} from './vent-api.js';
export { ventLinkAuto, ventLinkMake, ventLinkRemove } from './vent-links.js';
export { vsDefaults } from './vent-shafts.js';
export { initVentTerminals } from './vent-terminals.js';
