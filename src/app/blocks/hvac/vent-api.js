/**
 * blocks/hvac/vent-api.js
 *
 * Writes into the key S.vent that the block `hvac` owns, as functions: other blocks call these instead of assigning
 * S.vent themselves. Every function is one line of the original behaviour: no checks, no events, and NO undo.
 */


/** S.vent = v: assigns this very object. */
function ventSet(v) {
  S.vent = v;
}
/** S.vent.cur = id: the current system. */
function ventCurSet(id) {
  S.vent.cur = id;
}
/** S.vent.systems.push(sys); returns the new length like push. */
function ventSystemsPush(sys) {
  return S.vent.systems.push(sys);
}
/** S.vent.systems.splice(start, del); returns the removed elements like splice. */
function ventSystemsSplice(start, del) {
  return S.vent.systems.splice(start, del);
}
/** S.vent.off = o: assigns this very object. */
function ventOffSet(o) {
  S.vent.off = o;
}
/** S.vent.off[key] = v. */
function ventOffPut(key, v) {
  S.vent.off[key] = v;
}
/** delete S.vent.off[key]; returns the boolean like delete. */
function ventOffDel(key) {
  return delete S.vent.off[key];
}
/** S.vent.flexMax = v. */
function ventFlexMaxSet(v) {
  S.vent.flexMax = v;
}
/** S.vent.vmax = v. */
function ventVmaxSet(v) {
  S.vent.vmax = v;
}
/** Sets the plan colouring of the ducts by velocity against the recommended one (S.vent.velColor). */
function ventVelColorSet(v) {
  S.vent.velColor = !!v;
}

