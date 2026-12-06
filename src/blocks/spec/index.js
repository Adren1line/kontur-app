// Публичный API блока spec; генерируется tools/imports.js — не править вручную.
export { specTotals } from './spec-prices.js';
export {
  THUMB_PRINT,
  openPrices,
  specSave,
  specThumb,
  specThumbProvider,
  specThumbsBatch,
  specThumbsForget,
  vedSave
} from './spec-table.js';
export { initSpec, renderSpec, specRowsPriced, specSection } from './spec.js';
export {
  VED_CATS,
  VED_FILTERS,
  vedAdd,
  vedById,
  vedCols,
  vedCompute,
  vedCsv,
  vedDel,
  vedDraft,
  vedDup,
  vedFmt,
  vedHost,
  vedLegend,
  vedList,
  vedMatrix,
  vedMinH,
  vedNatWidth,
  vedOptions,
  vedPartLayout,
  vedPatch,
  vedReset,
  vedRows,
  vedSource,
  vedSourceById,
  vedSources,
  vedSymEnt,
  vedSymLine,
  vedSymMark,
  vedSymSwatch,
  vedTotalH,
  vedVer,
  vedXlsx
} from './ved-model.js';
