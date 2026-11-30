/**
 * blocks/electrical/elec-api.js
 *
 * Writes into the key S.elec that the block `electrical` owns, as functions: other blocks call these instead of
 * assigning S.elec themselves. Every function is one line of the original behaviour: no checks, no events, and NO undo.
 */


/** S.elec = o: assigns this very object. */
function elecSet(o) {
  S.elec = o;
}
/** S.elec.groups = arr: assigns this very array. */
function elecGroupsSet(arr) {
  S.elec.groups = arr;
}
/** S.elec.cur = n: the current group. */
function elecCurSet(n) {
  S.elec.cur = n;
}
/** S.elec.reserve = v. */
function elecReserveSet(v) {
  S.elec.reserve = v;
}
/** S.elec.joints = v. */
function elecJointsSet(v) {
  S.elec.joints = v;
}
/** S.elec.colorBy = v. */
function elecColorBySet(v) {
  S.elec.colorBy = v;
}
/** S.elec.defMethod = v. */
function elecDefMethodSet(v) {
  S.elec.defMethod = v;
}
/** S.elec.cover = v. */
function elecCoverSet(v) {
  S.elec.cover = v;
}
/** S.elec.sockMethod = v. */
function elecSockMethodSet(v) {
  S.elec.sockMethod = v;
}

