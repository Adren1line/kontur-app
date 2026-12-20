/**
 * io/converter-host.js
 *
 * «Контур Конвертор» inside Kontur. The converter page is built into the program (base64 in #kcvSrc) and opens
 * in a full-window frame. Both work on one library:
 * - every element saved or deleted in the converter goes to / leaves the Kontur catalogue at once (postMessage);
 * - when the converter opens, it gets the catalogue's own (not built-in) models it does not have yet, edits made in
 *   the catalogue (name, category, tags, parameters) and the elements deleted in the catalogue since the last time;
 * - «Открыть в конверторе» on a catalogue card opens that element in the converter for editing.
 */
import { plural } from '../../core/geom.js';
import { openCatalog } from '../../ui/catalog.js';
import { exportLibrary, packAsset, unpackAsset } from '../io/index.js';
import { log, openWindow } from '../uikit/index.js';
import { ASSETS, idb, saveAsset } from './assets.js';

const KCV_DEL = 'kontur.cvDeleted';
let kcvWin = null,
  kcvReady = false,
  kcvQueue = [];
/** Remembers an element deleted from the catalogue (sent to the converter on its next start). */
export function converterForget(id) {
  try {
    const a = JSON.parse(localStorage.getItem(KCV_DEL) || '[]');
    if (!a.includes(id)) a.push(id);
    localStorage.setItem(KCV_DEL, JSON.stringify(a.slice(-500)));
  } catch (_) {}
  kcvPost({ op: 'sync', assets: [], deleted: [id] });
}
/** The address the converter frame is posted to: this page's own origin (a srcdoc frame shares it); '*' only where the origin is opaque (file://). */
const kcvOrigin = () =>
  typeof window !== 'undefined' && window.origin && window.origin !== 'null' ? window.origin : '*';
function kcvPost(m) {
  if (!kcvWin) return;
  if (!kcvReady) {
    kcvQueue.push(m);
    return;
  }
  try {
    kcvWin.postMessage(Object.assign({ kontur: 1 }, m), kcvOrigin());
  } catch (_) {}
}
/** The converter page (decoded once). */
function converterHTML() {
  const el = typeof document !== 'undefined' && document.getElementById && document.getElementById('kcvSrc');
  const b64 = el && el.textContent.trim();
  if (!b64 || b64.startsWith('/*')) return null;
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(u);
}
/** Models of the catalogue shared with the converter (not built-in, with a mesh). */
function sharedAssets() {
  return [...ASSETS.values()].filter(a => a.inCatalog && !a.builtin && a.meshes && a.meshes.length);
}
function onMessage(e) {
  const m = e.data || {};
  if (!m.kontur || !kcvWin || e.source !== kcvWin) return;
  if (kcvOrigin() !== '*' && e.origin !== kcvOrigin()) return;
  if (m.op === 'ready') {
    kcvReady = true;
    let deleted = [];
    try {
      deleted = JSON.parse(localStorage.getItem(KCV_DEL) || '[]');
      localStorage.removeItem(KCV_DEL);
    } catch (_) {}
    kcvPost({ op: 'sync', assets: sharedAssets().map(packAsset), deleted });
    for (const q of kcvQueue.splice(0)) kcvPost(q);
    return;
  }
  if (m.op === 'assets') {
    const list = (Array.isArray(m.assets) ? m.assets : [])
      .map(unpackAsset)
      .filter(a => a && !(ASSETS.get(a.id) || {}).builtin);
    let n = 0;
    for (const a of list) {
      const old = ASSETS.get(a.id);
      a.inCatalog = true;
      a.updated = Date.now();
      if (old && old.thumb && !a.thumb) a.thumb = old.thumb;
      ASSETS.set(a.id, a);
      n++;
    }
    idb.putMany('assets', list);
    if (catalogShown()) openCatalog();
    if (n === 1) log(`Каталог: «${list[0].name}» — из конвертора (общая библиотека)`);
    else if (n) log(`Каталог: общая библиотека с конвертором — ${n} ${plural(n, 'элемент', 'элемента', 'элементов')}`);
    return;
  }
  if (m.op === 'saveLib') {
    exportLibrary(m.name);
    return;
  }
  if (m.op === 'del') {
    for (const id of m.ids || []) {
      const a = ASSETS.get(id);
      if (!a) continue;
      a.inCatalog = false;
      saveAsset(a);
    }
    if (catalogShown()) openCatalog();
    log(`Каталог: удалено в конверторе — ${(m.ids || []).length}`);
  }
}
/** True while the catalogue window is open (it is built on its first opening, so it may not exist yet). */
function catalogShown() {
  const c = document.getElementById('catalog');
  return !!c && !c.hidden;
}
/** Opens the converter (and the element `openId` in it). */
export function openConverter(openId) {
  let ov = document.getElementById('kcvHost');
  if (!ov) {
    const html = converterHTML();
    if (!html) return log('Конвертор не встроен в эту сборку', true);
    // the outer frame is the common window (full screen, class kcv); the content is the converter app in an iframe
    const win = openWindow({
      id: 'kcvHost',
      title: 'Контур Конвертор',
      sub: 'модели → элементы каталога · общая библиотека с каталогом Контура',
      size: 'xl',
      over: true,
      cls: 'kcv',
      closeId: 'kcvClose',
      actions: [
        {
          n: 'Каталог Контура',
          id: 'kcvCat',
          a: w => {
            w.close();
            openCatalog();
          }
        }
      ],
      body: '<iframe id="kcvFrame" title="Контур Конвертор"></iframe>'
    });
    ov = win.el;
    const fr = ov.querySelector('iframe');
    fr.srcdoc = html.replace(
      /<meta charset="utf-8">/i,
      '<meta charset="utf-8"><scr' + 'ipt>window.__KONTUR_HOST=1</scr' + 'ipt>'
    );
    kcvWin = fr.contentWindow;
    fr.addEventListener('load', () => (kcvWin = fr.contentWindow));
    window.addEventListener('message', onMessage);
  }
  ov.hidden = false;
  if (openId) kcvPost({ op: 'open', id: openId });
}
