/**
 * core/history.js
 *
 * Persistence and undo: snapshot/restore, autosave to localStorage, undo/redo stacks, changed(), addEnt(),
 * eraseIds().
 */
import { settleDefaults, xMigrate } from '../app/migrate.js';
import { idb, vaultSeal, vaultState } from '../blocks/catalog/index.js';
import { bus } from './bus.js';
import { docParse } from './doc-sanitize.js';
import { ANN_TYPES, S, docView, documentState, uiHooks } from './document.js';
import { query } from './query.js';
import { docShapeError, entBad, quarantineEnts } from './sanity.js';
import { XT, defaultX } from './xt.js';

/* Extension points of the model. The model layer is called by nothing above it by name: the blocks above register their
   reactions here at load (an explicit numeric `order` keeps the old call order; equal orders keep registration order). */
const byOrder = (a, b) => a.order - b.order;
const changeHooks = [];
const changeGuards = [];
const addHooks = [];
const restoreHooks = [];
const orderedAdd = (list, fn, order) => {
  list.push({ fn, order });
  list.sort(byOrder);
};
/** Defaults of the document parts a loaded project may lack: docDefaults.wtypes / profiles / elec / vent = () => value. */
export const docDefaults = {};
/** fn() runs at the end of every changed(), after save(), in the order of `order` (view2d 10, panels 20, checks 30, 3D 40). */
export const afterChange = (fn, order = 50) => orderedAdd(changeHooks, fn, order);
/** fn(lastUndoStep) -> message|null: runs first in changed(); a message means the change was rolled back (structGuard). */
export const guardChange = fn => changeGuards.push(fn);
/** fn(e) runs after addEnt() has added e and called changed(). */
export const afterAdd = (fn, order = 50) => orderedAdd(addHooks, fn, order);
/** fn() runs at the end of restore(), after the project has been loaded and migrated. */
export const afterRestore = (fn, order = 50) => orderedAdd(restoreHooks, fn, order);
export const say = (msg, bad) => {
  if (uiHooks.log) uiHooks.log(msg, bad);
};

/* persistence & undo */
export const KEY = 'kontur-cad-v2';
export function snapshot() {
  return JSON.stringify({
    ents: S.ents,
    layers: S.layers,
    cur: S.cur,
    nextId: S.nextId,
    wtypes: S.wtypes,
    elec: S.elec,
    vent: S.vent,
    ceil: S.ceil,
    curWt: S.curWt,
    profiles: S.profiles,
    x: S.x
  });
}
/** True while restore() runs for the same document (undo, redo, rollback): the plan view is kept, not read from the file. */
export const restoreState = { keepView: false };
/** Replaces the document by a snapshot; keepView — it is the same document (an undo step), not a project being opened. */
export function restore(js, keepView = false) {
  let o;
  try {
    o = JSON.parse(js);
  } catch (_) {
    throw new Error('Файл проекта повреждён: это не JSON');
  }
  const bad = docShapeError(o);
  if (bad) throw new Error(bad);
  // a project being opened goes through the document check (types, colours, pictures, sizes; SEC-7), an undo step is our own text
  if (!keepView) o = docParse(js);
  // a project that is being opened (not an undo step): elements with NaN / out-of-range coordinates go to the quarantine
  const quarantined = keepView ? [] : quarantineEnts(o);
  const prev = {
    ents: S.ents,
    layers: S.layers,
    cur: S.cur,
    nextId: S.nextId,
    wtypes: S.wtypes,
    elec: S.elec,
    vent: S.vent,
    ceil: S.ceil,
    curWt: S.curWt,
    profiles: S.profiles,
    x: S.x
  };
  restoreState.keepView = keepView;
  documentState.newLayers.clear();
  try {
    S.ents = o.ents;
    S.layers = o.layers;
    S.cur = o.cur;
    S.nextId = o.nextId;
    S.wtypes = o.wtypes && o.wtypes.length ? o.wtypes : docDefaults.wtypes();
    S.elec = o.elec || docDefaults.elec();
    S.vent = o.vent || docDefaults.vent();
    S.ceil = o.ceil || 2700;
    S.curWt = o.curWt || (uiHooks.lastWt && uiHooks.lastWt()) || 'wt_gb';
    S.profiles = o.profiles && o.profiles.length ? o.profiles : docDefaults.profiles();
    // the undo steps do not carry the store of the pictures: the live one stays
    if (keepView && o.x && prev.x) for (const k of UNDO_SKIP) if (prev.x[k] && !o.x[k]) o.x[k] = prev.x[k];
    S.x = o.x || defaultX();
    // defaults are written once, when a project is opened; an undo step is the document as it was (no fields appear after Ctrl+Z)
    if (!keepView) xMigrate();
  } catch (err) {
    Object.assign(S, prev);
    documentState.docVer++;
    throw err;
  }
  if (quarantined.length) {
    S.x.quarantine = (S.x.quarantine || [])
      .concat(quarantined.map(q => ({ id: q.id, type: q.type, why: q.why, ent: q.ent })))
      .slice(-100);
    say(
      `Проект открыт без ${quarantined.length} элем. с недопустимыми координатами или размерами (${quarantined
        .slice(0, 3)
        .map(q => q.type + ' №' + q.id)
        .join(', ')}${quarantined.length > 3 ? '…' : ''}); они сохранены в карантине проекта`,
      true
    );
  }
  if (uiHooks.onChanged) uiHooks.onChanged();
  S.sel = new Set([...S.sel].filter(id => S.ents.some(e => e.id === id)));
  for (const r of restoreHooks) r.fn();
}
/* Undo steps without copies: a step keeps the document as pooled strings — one per element and one for the rest —
   so an element that did not change between steps is stored once for all of them. 120 steps of a 400-element
   project took ~45 MB as whole-project strings; now about one copy of the project plus what was changed. */
const UNDO_POOL = new Map();
function pooled(str) {
  const hit = UNDO_POOL.get(str);
  if (hit !== undefined) return hit;
  UNDO_POOL.set(str, str);
  return str;
}
/** One undo step of the current document. */
function undoEntry(beforeNewLayers) {
  const ents = S.ents.map(e => pooled(JSON.stringify(e)));
  const rest = pooled(snapshotRest(beforeNewLayers));
  return { u: 1, ents, rest };
}
/** Keys of S.x that stay out of the undo steps (the store of the sheet pictures, S.x.pics: megabytes, it only grows until the clean-up or the save). */
const UNDO_SKIP = ['pics'];
/** S.x for an undo step: without the keys of UNDO_SKIP. */
function xForUndo() {
  const x = S.x;
  if (!x || !UNDO_SKIP.some(k => k in x)) return x;
  const r = { ...x };
  for (const k of UNDO_SKIP) delete r[k];
  return r;
}
/** The document without elements as JSON; beforeNewLayers — without the layers that ensureLayer has just made and no element uses yet (the state before the edit that is about to use them). */
function snapshotRest(beforeNewLayers) {
  let layers = S.layers;
  const nl = documentState.newLayers;
  if (beforeNewLayers && nl.size) {
    const used = new Set(S.ents.map(e => e.layer));
    layers = layers.filter(l => !nl.has(l.name) || used.has(l.name));
  }
  return JSON.stringify({
    layers,
    cur: S.cur,
    nextId: S.nextId,
    wtypes: S.wtypes,
    elec: S.elec,
    vent: S.vent,
    ceil: S.ceil,
    curWt: S.curWt,
    profiles: S.profiles,
    x: xForUndo()
  });
}
/** The document JSON of a step (a step may also be a plain snapshot string). */
function undoJSON(st) {
  if (typeof st === 'string') return st;
  return '{"ents":[' + st.ents.join(',') + '],' + st.rest.slice(1);
}
/** True when a step equals the current document. */
export function undoSame(st) {
  if (!st) return false;
  if (typeof st === 'string') return st === snapshot();
  if (st.ents.length !== S.ents.length || st.rest !== snapshotRest()) return false;
  for (let i = 0; i < st.ents.length; i++) if (st.ents[i] !== JSON.stringify(S.ents[i])) return false;
  return true;
}
/** Drops pooled strings no step refers to any more (cheap: runs when the pool has grown well past the steps). */
function undoPrune() {
  let live = 0;
  for (const st of documentState.undoS.concat(documentState.redoS))
    if (typeof st !== 'string') live += st.ents.length + 1;
  if (UNDO_POOL.size < live * 2 + 2000) return;
  const keep = new Set();
  for (const st of documentState.undoS.concat(documentState.redoS))
    if (typeof st !== 'string') {
      for (const x of st.ents) keep.add(x);
      keep.add(st.rest);
    }
  for (const k of UNDO_POOL.keys()) if (!keep.has(k)) UNDO_POOL.delete(k);
}
/** Removes the elements that are not fit to live in the document (NaN, beyond ±10 km) after an import or the agent; they go to the quarantine of the project. Returns how many. */
export function dropBadEnts() {
  const bad = [];
  S.ents = S.ents.filter(e => {
    const why = entBad(e);
    if (why) bad.push({ id: e && e.id, type: e && e.type, why, ent: e });
    return !why;
  });
  if (bad.length) {
    S.x.quarantine = (S.x.quarantine || []).concat(bad).slice(-100);
    say(`Отброшено элементов с недопустимыми координатами или размерами: ${bad.length}`, true);
  }
  return bad.length;
}
export function pushUndo() {
  documentState.undoS.push(undoEntry(true));
  documentState.newLayers.clear();
  if (documentState.undoS.length > 120) documentState.undoS.shift();
  documentState.redoS = [];
  undoPrune();
}
/**
 * Joins the undo steps taken after the stack had `depth` entries into one: the first of them (the state before the whole action) stays, so one
 * Ctrl+Z takes back an action made of several operations that each take their own step (a generator followed by a conversion).
 * @param {number} depth documentState.undoS.length before the action
 */
export function undoJoin(depth) {
  if (documentState.undoS.length > depth + 1) documentState.undoS.length = depth + 1;
}
/**
 * Takes back everything done after the undo stack had `depth` entries and forgets it (an action of several steps that failed midway).
 * @param {number} depth documentState.undoS.length before the action
 */
export function undoBack(depth) {
  if (documentState.undoS.length <= depth) return;
  const redo = documentState.redoS.slice();
  const first = documentState.undoS[depth];
  documentState.undoS.length = depth;
  documentState.docVer++;
  restore(undoJSON(first), true);
  documentState.redoS = redo;
}
export function undo() {
  if (!documentState.undoS.length) {
    say('Нечего отменять');
    return;
  }
  documentState.redoS.push(undoEntry());
  restore(undoJSON(documentState.undoS.pop()), true);
  changed();
  say('Отменено');
}
export function redo() {
  if (!documentState.redoS.length) {
    say('Нечего возвращать');
    return;
  }
  documentState.undoS.push(undoEntry());
  restore(undoJSON(documentState.redoS.pop()), true);
  changed();
  say('Возвращено');
}
/** Whether the project differs from its last copy in a file: {dirty, since (ms of the first change after that copy)}. */
const fileState = { dirty: false, since: 0 };
/** True while there are changes that are not saved to a file (a .kontur / JSON, opened from a file, or a new empty project counts as saved). */
export const fileUnsaved = () => fileState.dirty;
/** When the oldest change not saved to a file was made (ms) or 0. */
export const fileUnsavedSince = () => (fileState.dirty ? fileState.since : 0);
/** The project is now the same as a file (saved to a file, opened from a file, a new or example project): the mark «not saved to a file» goes away. */
export function fileMarkSaved() {
  fileState.dirty = false;
  fileState.since = 0;
  if (uiHooks.fileStatus) uiHooks.fileStatus(false);
}
let saveT = null;
/** Autosave bookkeeping: this tab's id, the time of the newest save it knows of, whether another tab owns the project, failed writes. */
const saveState = {
  tab: 't' + Math.random().toString(36).slice(2, 9),
  known: 0,
  readonly: false,
  asked: false,
  failed: false,
  failSaid: 0
};
const META_KEY = 'kontur-save-meta';
/** The record of the last autosave of any tab ({tab, ts}) or null. */
const readMeta = () => {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) || 'null');
  } catch (_) {
    return null;
  }
};
let chan = null;
/** Sets the status of the autosave in the interface (a red mark in the status bar when it does not work). */
function saveMark(state, text) {
  if (uiHooks.saveStatus) uiHooks.saveStatus(state, text);
}
/** Called after a project has been read from the storage at start: remembers which save this tab has seen, and listens to the other tabs. */
export function saveBoot() {
  const m = readMeta();
  saveState.known = m ? m.ts : 0;
  if (chan || typeof BroadcastChannel === 'undefined') return;
  try {
    chan = new BroadcastChannel('kontur-project');
    if (typeof chan.unref === 'function') chan.unref(); // (Node, the tests) the channel must not keep the process alive
    chan.onmessage = ev => {
      const d = ev.data || {};
      if (d.tab === saveState.tab) return;
      if (d.t === 'hello' && !saveState.readonly) chan.postMessage({ t: 'present', tab: saveState.tab });
      else if (d.t === 'present') tabConflict();
      else if (d.t === 'claim') {
        saveState.readonly = true;
        clearTimeout(saveT);
        saveMark('ro', 'Только чтение: проект открыт в другой вкладке');
        say(
          'Проект открыт для работы в другой вкладке: здесь автосохранение отключено. Сохраните копию в файл или перезагрузите страницу.',
          true
        );
      }
    };
    chan.postMessage({ t: 'hello', tab: saveState.tab });
  } catch (_) {
    chan = null;
  }
}
/** Another tab works with the same project: asks once what to do (the interface registers uiHooks.tabConflict). */
function tabConflict() {
  if (saveState.asked || saveState.readonly) return;
  saveState.asked = true;
  saveState.readonly = true; // until the user chooses, nothing is written over the other tab's project
  say('Проект открыт в другой вкладке: изменения там перезапишут эти', true);
  const ask = uiHooks.tabConflict;
  if (!ask) return;
  Promise.resolve(ask()).then(choice => {
    if (choice === 'here') {
      saveState.readonly = false;
      saveState.known = (readMeta() || { ts: 0 }).ts;
      if (chan) chan.postMessage({ t: 'claim', tab: saveState.tab });
      saveMark('', '');
      save();
    } else saveMark('ro', 'Только чтение: проект открыт в другой вкладке');
    saveState.asked = false;
  });
}
/** Writes the project at once (the autosave timer is skipped); true when it is stored. */
async function flushSave() {
  clearTimeout(saveT);
  saveT = null;
  if (saveState.readonly) return false;
  const meta = readMeta();
  if (meta && meta.tab !== saveState.tab && meta.ts > saveState.known) {
    // a newer autosave of another tab: it is not overwritten silently
    tabConflict();
    return false;
  }
  const js = snapshot();
  let ok = false;
  if (vaultState.mode === 'none') {
    // no encryption in this window: as before
    // localStorage first: it is synchronous, so it is written even when the tab is closing
    try {
      localStorage.setItem(KEY, js);
      ok = true;
    } catch (_) {}
    if ((await idb.put('kv', js, 'project')) != null) ok = true;
  } else {
    if (!vaultState.key) return false; // locked: nothing is written over the protected project
    try {
      ok = (await idb.put('kv', await vaultSeal(js), 'project')) != null;
      // the open copy of earlier versions goes away
      if (ok)
        try {
          localStorage.removeItem(KEY);
        } catch (_) {}
    } catch (err) {
      console.error(err);
    }
  }
  if (ok) {
    saveState.failed = false;
    const ts = Date.now();
    saveState.known = ts;
    try {
      localStorage.setItem(META_KEY, JSON.stringify({ tab: saveState.tab, ts }));
    } catch (_) {}
    saveMark('', '');
  } else {
    saveState.failed = true;
    saveMark('fail', 'Автосохранение не удалось');
    // said once, then not oftener than once a minute
    if (Date.now() - saveState.failSaid > 60000) {
      saveState.failSaid = Date.now();
      say('Автосохранение не удалось (нет места в хранилище браузера?): сохраните проект в файл', true);
    }
  }
  return ok;
}
export function save() {
  clearTimeout(saveT);
  saveT = setTimeout(flushSave, 400);
}
/** True while an autosave is waiting for its timer (a change was made less than 400 ms ago). */
const savePending = () => saveT != null;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // closing the tab must not lose an edit made in the last moments: the timer is skipped
  const urgent = () => {
    if (saveT != null) flushSave();
  };
  window.addEventListener('pagehide', urgent);
  window.addEventListener('beforeunload', urgent);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') urgent();
    });
}
export function changed() {
  documentState.newLayers.clear();
  // structure must not intersect openings / shafts: roll the change back
  const top = () => documentState.undoS[documentState.undoS.length - 1];
  const clash = changeGuards.map(g => g(top())).find(Boolean);
  if (clash && documentState.undoS.length) {
    restore(undoJSON(documentState.undoS.pop()), true);
    for (const g of changeGuards) g(top());
    say(clash, true);
  }
  // fix-ups after an edit (free wall ends joined to the walls they touch, …)
  if (uiHooks.afterEdit) uiHooks.afterEdit();
  // the caches of geometry (walls) are keyed by docVer: bump it before the fix-ups read them, and after they wrote
  documentState.docVer++;
  if (uiHooks.onChanged) uiHooks.onChanged();
  documentState.docVer++;
  save();
  if (!fileState.dirty) {
    fileState.dirty = true;
    fileState.since = Date.now();
    if (uiHooks.fileStatus) uiHooks.fileStatus(true);
  }
  for (const h of changeHooks) h.fn();
  // one event for everything that listens to the model; a transaction fills it in, a plain call does not know what changed
  if (!txCur)
    bus.emit('model:ents-changed', txEmit || { name: null, ids: null, types: null, added: null, removed: null });
}
/* Transactions. tx(name, fn) = pushUndo(); fn(t); changed(); event 'model:ents-changed' { name, ids, types, added, removed }.
   t.add(e) pushes e into S.ents (new id if it has none), t.patch(id, obj) assigns fields of an element, t.remove(id) deletes it,
   t.touch(e) says that e was changed in place. A tx inside a tx joins it: one undo step, one changed(), one event at the end of
   the outer one. An exception in fn restores the document from the undo step taken at the start, re-throws, emits nothing. */
let txCur = null;
let txEmit = null;
export function tx(name, fn) {
  if (txCur) return fn(txCur.t);
  const redoS = documentState.redoS;
  const rec = { ids: new Set(), types: new Set(), added: new Set(), removed: new Set() };
  const note = e => {
    rec.ids.add(e.id);
    rec.types.add(e.type);
  };
  const entOf = id => {
    const e = S.ents.find(x => x.id === id);
    if (!e) throw new Error('tx ' + name + ': no element ' + id);
    return e;
  };
  const t = {
    add(e) {
      if (e.id == null) e.id = S.nextId++;
      S.ents.push(e);
      note(e);
      rec.added.add(e.id);
      return e;
    },
    patch(id, obj) {
      const e = entOf(id);
      Object.assign(e, obj);
      note(e);
      return e;
    },
    remove(id) {
      const e = entOf(id);
      S.ents.splice(S.ents.indexOf(e), 1);
      S.sel.delete(id);
      note(e);
      rec.removed.add(id);
      return e;
    },
    touch(e) {
      note(e);
      return e;
    }
  };
  pushUndo();
  const step = documentState.undoS[documentState.undoS.length - 1];
  txCur = { t };
  let res;
  try {
    res = fn(t);
  } catch (err) {
    txCur = null;
    const at = documentState.undoS.indexOf(step);
    if (at >= 0) documentState.undoS.length = at;
    documentState.docVer++; // the caches keyed by docVer must not answer for the elements that were just replaced
    restore(undoJSON(step), true);
    documentState.redoS = redoS;
    throw err;
  }
  txCur = null;
  txEmit = {
    name,
    ids: [...rec.ids],
    types: [...rec.types],
    added: [...rec.added],
    removed: [...rec.removed]
  };
  try {
    changed();
  } finally {
    txEmit = null;
  }
  return res;
}
export function addEnt(e) {
  pushUndo();
  e.id = S.nextId++;
  e.layer = e.layer || S.cur;
  if (docView.vp != null && ANN_TYPES.has(e.type) && e.vp == null) e.vp = docView.vp;
  else if (docView.vp == null && docView.stage != null && ANN_TYPES.has(e.type) && e.stage == null)
    e.stage = docView.stage;
  if (uiHooks.annAdd && uiHooks.annAdd(e) === false) return e;
  S.ents.push(e);
  // drawn from another workspace (menu, command line): the plan turns to the section of the new element
  if (uiHooks.entAdded) uiHooks.entAdded(e);
  changed();
  for (const h of addHooks) h.fn(e);
  // the defaults a panel would fill in on the first look are written now, with the element
  settleDefaults(e);
  return e;
}
export function eraseIds(ids) {
  const set = new Set(ids);
  for (const e of query('view3')) if (e.vw && e.vw.hatch != null && set.has(e.vw.hatch)) set.add(e.id);
  for (const e of S.ents)
    if ((e.type === 'door' || e.type === 'window' || (XT[e.type] && XT[e.type].hosted)) && set.has(e.host))
      set.add(e.id);
  for (const e of query('note')) if (set.has(e.target)) e.target = null;
  if (S.x && set.has(S.x.clip)) S.x.clip = null;
  S.ents = S.ents.filter(e => !set.has(e.id));
  set.forEach(id => S.sel.delete(id));
  return set.size;
}
