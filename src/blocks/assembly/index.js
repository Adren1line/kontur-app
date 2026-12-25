// Публичный API блока assembly; генерируется tools/imports.js — не править вручную.
export {
  asmAddPipe,
  asmAt,
  asmClashBoxes,
  asmConnect,
  asmCopy,
  asmCross,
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
  asmSegGap,
  asmSub,
  asmTail,
  asmUnit,
  asmXf
} from './asm-core.js';
export { asmEdNums, asmEditor } from './asm-ed.js';
export {
  asmDet,
  asmLibAxes,
  asmLibBuild,
  asmLibKit,
  asmLibLabel,
  asmLibReady,
  asmLocal,
  asmLocalDir,
  asmRecOf
} from './asm-lib.js';
export { asmAim, asmBranch, asmChain, asmCutLens, asmLine, asmSetLen, asmSwap } from './asm-ops.js';
export { asmJoint, asmJointOf, asmJoints, asmSys, asmSystem, asmSystems } from './asm-ports.js';
export { rtAngle, rtAz, rtLen, rtSimplify } from './asm-route-fit.js';
export { rgHeap } from './asm-route-guide.js';
export { ROUTE, routeCut, routeHits, routePart, routeSeries } from './asm-route-parts.js';
export { rwBodyHits, rwDist, rwEdgeAt, rwNear, rwNearOn } from './asm-route-way.js';
export { rwMm } from './asm-route-why.js';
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
