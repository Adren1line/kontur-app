/**
 * blocks/building/doc-api.js
 *
 * Writes into the keys of the document S that the block `building` owns (S.wtypes, S.curWt, S.ceil, S.x.screed), as
 * functions: other blocks call these instead of assigning the keys themselves. Every function is one line of the
 * original behaviour: no checks, no events, and NO undo.
 */


/** S.wtypes = arr: assigns this very array. */
function wtypesSet(arr) {
  S.wtypes = arr;
}
/** S.wtypes.push(t); returns the new length like push. */
function wtypesPush(t) {
  return S.wtypes.push(t);
}
/** S.curWt = id: the current wall type. */
function curWtSet(id) {
  S.curWt = id;
}
/** S.ceil = h: the ceiling height, mm. */
function ceilSet(h) {
  S.ceil = h;
}
/** S.x.screed = v: the screed thickness, mm. */
function screedSet(v) {
  S.x.screed = v;
}

