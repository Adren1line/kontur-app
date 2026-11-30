import { S } from '../../core/document.js';

/**
 * blocks/hvac/vent-api.js
 *
 * Writes into the key S.vent that the block `hvac` owns, as functions: other blocks call these instead of assigning
 * S.vent themselves. Every function is one line of the original behaviour: no checks, no events, and NO undo.
 */


/** S.vent = v: assigns this very object. */
export function ventSet(v) {
  S.vent = v;
}
/** S.vent.cur = id: the current system. */
export function ventCurSet(id) {
  S.vent.cur = id;
}
/** S.vent.systems.push(sys); returns the new length like push. */
export function ventSystemsPush(sys) {
  return S.vent.systems.push(sys);
}
/** S.vent.systems.splice(start, del); returns the removed elements like splice. */
export function ventSystemsSplice(start, del) {
  return S.vent.systems.splice(start, del);
}
/** S.vent.off = o: assigns this very object. */
export function ventOffSet(o) {
  S.vent.off = o;
}
/** S.vent.off[key] = v. */
export function ventOffPut(key, v) {
  S.vent.off[key] = v;
}
/** delete S.vent.off[key]; returns the boolean like delete. */
export function ventOffDel(key) {
  return delete S.vent.off[key];
}
/** S.vent.flexMax = v. */
export function ventFlexMaxSet(v) {
  S.vent.flexMax = v;
}
/** S.vent.vmax = v. */
export function ventVmaxSet(v) {
  S.vent.vmax = v;
}
/** Sets the plan colouring of the ducts by velocity against the recommended one (S.vent.velColor). */
export function ventVelColorSet(v) {
  S.vent.velColor = !!v;
}

