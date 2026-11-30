import { S } from './document.js';

/**
 * core/query.js
 *
 * Query of the model by element type: the one way for a block to ask "which elements of type X are there" instead of
 * filtering by the literal type of someone else's block. No side effects, no caches: every call walks the array.
 *   query('wall')                      -> all walls of S.ents (a new array, in the original order)
 *   query('wall', e => e.th > 100)     -> walls that satisfy pred (pred is called only for elements of that type)
 *   query(['door', 'window'])          -> elements of any of the types
 *   query('wall', null, sel)           -> the same over another array (`from`) instead of S.ents
 */


const matcher = type => (Array.isArray(type) ? e => type.includes(e.type) : e => e.type === type);

/** Elements of type `type` (a string or an array of strings) that satisfy `pred`, from `from` (default S.ents). */
export function query(type, pred, from = S.ents) {
  const is = matcher(type);
  return from.filter(e => is(e) && (!pred || pred(e)));
}

/** The first such element or undefined (like find). */
export function queryFirst(type, pred, from = S.ents) {
  const is = matcher(type);
  return from.find(e => is(e) && (!pred || pred(e)));
}

/** Whether there is such an element (like some). */
export function queryAny(type, pred, from = S.ents) {
  const is = matcher(type);
  return from.some(e => is(e) && (!pred || pred(e)));
}

