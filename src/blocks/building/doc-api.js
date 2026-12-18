/**
 * blocks/building/doc-api.js
 *
 * Writes into the keys of the document S that the block `building` owns (S.wtypes, S.curWt, S.ceil, S.x.screed, S.x.wbtn), as
 * functions: other blocks call these instead of assigning the keys themselves. Every function is one line of the
 * original behaviour: no checks, no events, and NO undo.
 */
import { S } from '../../core/document.js';

/** S.wtypes = arr: assigns this very array. */
export function wtypesSet(arr) {
  S.wtypes = arr;
}
/** S.wtypes.push(t); returns the new length like push. */
export function wtypesPush(t) {
  return S.wtypes.push(t);
}
/** S.curWt = id: the current wall type. */
export function curWtSet(id) {
  S.curWt = id;
}
/** S.x.wbtn[k] = id: the wall type behind the button k ('ext' | 'int' | 'part') of the wall command; id '' — the type of the base set. */
export function wallBtnSet(k, id) {
  S.x.wbtn = { ...(S.x.wbtn || {}) };
  if (id) S.x.wbtn[k] = id;
  else delete S.x.wbtn[k];
}
/** S.ceil = h: the ceiling height, mm. */
export function ceilSet(h) {
  S.ceil = h;
}
/** S.x.screed = v: the screed thickness, mm. */
export function screedSet(v) {
  S.x.screed = v;
}
