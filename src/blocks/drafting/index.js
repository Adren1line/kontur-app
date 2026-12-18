// Публичный API блока drafting; генерируется tools/imports.js — не править вручную.
export { noteText } from './annotations.js';
export { ARCM, mkArc } from './arcs.js';
export { closedBoundaryAt, mkPolygon } from './draw-commands.js';
export { DYN, drawDyn, dynOn, dynPt, edgeGrips, initDynamicInput } from './dynamic-input.js';
export { addEntNoUndo, arrayPopup, drawArrayPreview, mkArray, modifyState } from './modify.js';
export { PHM, setPhaseMode } from './phases.js';
export { mkPline } from './polyline.js';
export { projectFontSet, styleSet, stylesReset } from './text-styles.js';
export { SCALES, fontOptions, mkText, tFont, tH, textEditor, weightOptions } from './text.js';
export {
  addVertex,
  arcEdgeGrip,
  canRemoveVertex,
  deleteHoveredVertex,
  edgeIsArc,
  gripEdge,
  gripVertex,
  hasArcEdges,
  isClosedPts,
  removeVertex,
  straightenEdge
} from './vertex-edit.js';
