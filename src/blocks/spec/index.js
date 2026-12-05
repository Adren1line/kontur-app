// Публичный API блока spec; генерируется tools/imports.js — не править вручную.
export { specTotals } from './spec-prices.js';
export {
  THUMB_PRINT,
  openPrices,
  specSave,
  specThumb,
  specThumbProvider,
  specThumbsBatch,
  specThumbsForget
} from './spec-table.js';
export { initSpec, renderSpec, specRowsPriced, specSection } from './spec.js';
