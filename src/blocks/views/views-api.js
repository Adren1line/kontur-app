/**
 * blocks/views/views-api.js
 *
 * Writes into the key S.x.ascale that the block `views` owns, as a function: other blocks call it instead of assigning
 * the key themselves. One line of the original behaviour: no checks, no events, and NO undo.
 */
import { S } from '../../core/document.js';

/** S.x.ascale = v: the annotation scale (1:v). */
export function ascaleSet(v) {
  S.x.ascale = v;
}
