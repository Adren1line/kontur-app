// Публичный API блока furniture; генерируется tools/imports.js — не править вручную.
export { cbDefaults } from './cabinets.js';
export { cwView, openCasework } from './casework-ui.js';
export { cwCreate, cwGeom, cwNiche } from './casework.js';
export { DR_K, drBores, drHardware, drillUnit } from './drilling.js';
export {
  FD_KERF,
  FD_SHEET,
  FD_TRIM,
  dimS,
  edgeInfo,
  fdBlobSave,
  fdFrame,
  fdScale,
  furnModel,
  furnSheets,
  niceK,
  openFurnDraw,
  svgL,
  svgR,
  svgT
} from './furniture-drawings.js';
export { hwHingeAvoid, hwHingeUse } from './hw-models.js';
export { K3 } from './kitchen-3d.js';
export {
  KD,
  kitAutofill,
  kitChecks,
  kitDefaults,
  kitFrontsOf,
  kitLayout,
  openKitchen,
  renderKitchen
} from './kitchen.js';
export { OA3, oa3Groups, oa3IsOpen, oa3One, oa3Pose, oa3Toggle, oa3Xray } from './open-anim-3d.js';
export { hiddenDoorFor, openSheetEditor, sheetPreset } from './sheet-furniture.js';
