/**
 * blocks/electrical/elec-api.js
 *
 * Writes into the key S.elec that the block `electrical` owns, as functions: other blocks call these instead of
 * assigning S.elec themselves. Every function is one line of the original behaviour: no checks, no events, and NO undo.
 */
import { S } from '../../core/document.js';

/** S.elec = o: assigns this very object. */
export function elecSet(o) {
  S.elec = o;
}
/** S.elec.groups = arr: assigns this very array. */
export function elecGroupsSet(arr) {
  S.elec.groups = arr;
}
/** S.elec.cur = n: the current group. */
export function elecCurSet(n) {
  S.elec.cur = n;
}
/** S.elec.reserve = v. */
export function elecReserveSet(v) {
  S.elec.reserve = v;
}
/** S.elec.joints = v. */
export function elecJointsSet(v) {
  S.elec.joints = v;
}
/** S.elec.colorBy = v. */
export function elecColorBySet(v) {
  S.elec.colorBy = v;
}
/** S.elec.defMethod = v. */
export function elecDefMethodSet(v) {
  S.elec.defMethod = v;
}
/** S.elec.cover = v. */
export function elecCoverSet(v) {
  S.elec.cover = v;
}
/** S.elec.sockMethod = v. */
export function elecSockMethodSet(v) {
  S.elec.sockMethod = v;
}
/** S.elec.conduitClips = v: the snap-in holders of the conduit on (not false) / off. */
export function elecConduitClipsSet(v) {
  S.elec.conduitClips = v;
}
