import { S } from '../../core/document.js';

/**
 * blocks/finishes/profiles-api.js
 *
 * Writes into the key S.profiles that the block `finishes` owns, as functions: other blocks call these instead of
 * assigning S.profiles themselves. Every function is one line of the original behaviour: no checks, no events, NO undo.
 */


/** S.profiles = arr: assigns this very array. */
export function profilesSet(arr) {
  S.profiles = arr;
}
/** S.profiles.push(p); returns the new length like push. */
export function profilesPush(p) {
  return S.profiles.push(p);
}

