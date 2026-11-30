/**
 * core/model-api.js
 *
 * Writes into the keys of the document S that the block `model` owns, as functions: other blocks call these instead of
 * assigning S.sel / S.ents / S.nextId / S.layers / S.cur / S.x themselves. Every function is one line of the original
 * behaviour: no checks, no caches, no events, and NO undo (pushUndo / tx stay where the caller already has them).
 *   selection : selSet (a NEW Set), selAssign (this very Set), selClear / selAdd / selDel (in place, like the Set methods)
 *   id        : newId (S.nextId++), setNextId
 *   elements  : entsPush, entsSet (assign the array as is), entsSplice
 *   layers    : layersPush, layersSet, curSet
 *   settings  : xInit (S.x ||= {}), xSet
 */


/** S.sel = new Set(ids): a new Set object (whoever held the old one keeps the old one). */
function selSet(ids) {
  S.sel = new Set(ids);
}
/** S.sel = set: assigns this very Set, no copy. */
function selAssign(set) {
  S.sel = set;
}
/** S.sel.clear(), in place. */
function selClear() {
  S.sel.clear();
}
/** S.sel.add(id), in place; returns the Set like add. */
function selAdd(id) {
  return S.sel.add(id);
}
/** S.sel.delete(id), in place; returns the boolean like delete. */
function selDel(id) {
  return S.sel.delete(id);
}

/** S.nextId++: returns the old value and increases the counter. */
function newId() {
  return S.nextId++;
}
/** S.nextId = n. */
function setNextId(n) {
  S.nextId = n;
}

/** S.ents.push(...es); returns the new length like push. */
function entsPush(...es) {
  return S.ents.push(...es);
}
/** S.ents = arr: assigns this very array, no copy. */
function entsSet(arr) {
  S.ents = arr;
}
/** S.ents.splice(start, del, ...items); returns the removed elements like splice. */
function entsSplice(start, del, ...items) {
  return S.ents.splice(start, del, ...items);
}

/** S.layers.push(layer); returns the new length. */
function layersPush(layer) {
  return S.layers.push(layer);
}
/** S.layers = arr. */
function layersSet(arr) {
  S.layers = arr;
}
/** S.cur = name (the current layer). */
function curSet(name) {
  S.cur = name;
}

/** S.x = S.x || {}; returns S.x. */
function xInit() {
  return S.x || (S.x = {});
}
/** S.x = o. */
function xSet(o) {
  S.x = o;
}

/** S.x.vrot[id] = a: the screen angle (rad) of the plan of level id, a view state saved with the project. */
function vrotSet(id, a) {
  (S.x.vrot || (S.x.vrot = {}))[id] = a;
}

