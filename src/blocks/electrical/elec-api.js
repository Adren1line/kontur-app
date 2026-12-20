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
/**
 * Assigns the colour of the wires of a group (`wc`; '' — «авто», as before). The first assigned colour of the project switches the colouring of the
 * wires to «по группам (назначенные цвета)» (the other modes stay a choice). Returns true when the group exists.
 * @param {number} n number of the group
 * @param {string} col #rrggbb or ''
 */
export function elecGroupWireColor(n, col) {
  const g = (S.elec.groups || []).find(x => x.n === n);
  if (!g) return false;
  if (col && /^#[0-9a-f]{6}$/i.test(col)) {
    g.wc = col.toLowerCase();
    if ((S.elec.colorBy || 'kind') !== 'assigned' && (S.elec.colorBy || 'kind') !== 'group')
      S.elec.colorBy = 'assigned';
  } else delete g.wc;
  return true;
}
/**
 * Assigns the phase of a group (`ph` 1…3 — L1…L3 by hand; 0 / anything else — «авто»: the group is spread by `groupPhases`). Returns
 * true when the group exists. TASK-ph1.
 * @param {number} n number of the group
 * @param {number} ph 1, 2, 3 or 0
 */
export function elecGroupPhase(n, ph) {
  const g = (S.elec.groups || []).find(x => x.n === n);
  if (!g) return false;
  if (ph >= 1 && ph <= 3) g.ph = ph;
  else delete g.ph;
  return true;
}
/**
 * Assigns the colour of one cable route (`wc`; '' — «как у группы»).
 * @param {object} w element `wire`
 * @param {string} col #rrggbb or ''
 */
function elecWireColor(w, col) {
  if (col && /^#[0-9a-f]{6}$/i.test(col)) w.wc = col.toLowerCase();
  else delete w.wc;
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
