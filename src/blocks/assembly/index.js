// Публичный API блока assembly; генерируется tools/imports.js — не править вручную.
export {
  asmAddPipe,
  asmClashBoxes,
  asmConnect,
  asmCopy,
  asmDelete,
  asmDisconnect,
  asmDot,
  asmFixLinks,
  asmFreePorts,
  asmGroup,
  asmInsertAt,
  asmInsertFree,
  asmKey,
  asmLinkEnds,
  asmLinkOf,
  asmLinked,
  asmMate,
  asmMirror,
  asmMove,
  asmPart,
  asmPortPos,
  asmR3,
  asmR6,
  asmRotate,
  asmSub,
  asmTail,
  asmXf
} from './asm-core.js';
export { asmEdNums, asmEditor } from './asm-ed.js';
export { asmLibAxes, asmLibBuild, asmLibKit, asmLibLabel, asmLibReady, asmRecOf } from './asm-lib.js';
export { asmAim, asmBranch, asmChain, asmCutLens, asmLine, asmSetLen, asmSwap } from './asm-ops.js';
export { asmJoint, asmJointOf, asmJoints, asmSys, asmSystem, asmSystems } from './asm-ports.js';
export { routeHits, routePart, routeSeries } from './asm-route-parts.js';
export { routeSolve, routeSteps } from './asm-route.js';
export {
  asmAdd,
  asmBodies,
  asmChecks,
  asmClash,
  asmDo,
  asmDock,
  asmDockNear,
  asmDocks,
  asmNew,
  asmPortsW,
  asmSpecRows,
  asmSummary,
  asmUndock,
  asmViewOf,
  asmW
} from './asm-type.js';
export {
  asmAutoBlock,
  asmVariantInfo,
  asmVariantKind,
  asmVariantKinds,
  asmVariantOf,
  asmVariantSet
} from './asm-variants.js';
