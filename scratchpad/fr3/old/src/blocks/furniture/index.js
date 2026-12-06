// Публичный API блока furniture; генерируется tools/imports.js — не править вручную.
export { cbDefaults } from './cabinets.js';
export { openCasework } from './casework-ui.js';
export { cwCreate, cwGeom, cwNiche } from './casework.js';
export { DR_K, drHardware } from './drilling.js';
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
export { hiddenDoorFor, openSheetEditor, sheetPreset } from './sheet-furniture.js';
