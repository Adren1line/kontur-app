/**
 * io/library.js
 *
 * The library as a whole: one file with every element of the catalogue (with models, anchors and parameters) —
 * saved, loaded (added to the catalogue or replacing it) and the starter library.
 * - Format: { format: 'kontur-catalog', version: 2, library: true, name, created, assets } — the same as a catalogue
 *   file, so it opens everywhere a catalogue opens (Контур, Контур Конвертор).
 * - Starter library: library/starter.json of the sources is built into the program (#kStarter). On the first start
 *   (and after «Восстановить стартовую») its elements are added to the catalogue; the converter gets them through
 *   the shared library. It is collected in the converter and saved with «Выгрузить всю библиотеку».
 */
import { S } from '../../core/document.js';
import { plural } from '../../core/geom.js';
import { openCatalog } from '../../ui/catalog.js';
import { ASSETS, idb } from '../catalog/index.js';
import { esc, log } from '../uikit/index.js';
import { packAsset, saveFile, unpackAsset } from './files.js';
import { busy } from './import.js';

const KST = 'kontur.starter';
/** The catalogue's own elements (not built-in). */
function libAssets() {
  return [...ASSETS.values()].filter(a => a.inCatalog && !a.builtin && a.meshes);
}
/** Saves the whole library to one file; the message «в файл N» only after a real save. */
export async function exportLibrary(name) {
  const assets = libAssets().map(packAsset);
  if (!assets.length) return log('В библиотеке нет своих элементов — встроенные не выгружаются', true);
  const saved = await saveFile(`kontur-library-${new Date().toISOString().slice(0, 10)}.json`, {
    format: 'kontur-catalog',
    version: 2,
    library: true,
    name: name || 'Библиотека Контура',
    created: Date.now(),
    assets
  });
  if (saved) log(`Библиотека: в файл ${assets.length} ${plural(assets.length, 'элемент', 'элемента', 'элементов')}`);
}
/**
 * Adds a library (parsed file) to the catalogue; replace — the elements of the current library that are not used
 * in the project are removed first (the used ones only leave the catalogue).
 */
async function loadLibrary(o, replace) {
  if (!o || o.format !== 'kontur-catalog') throw new Error('это не файл библиотеки или каталога Контура');
  // checked models; the program's own elements are never replaced from a file
  const list = (Array.isArray(o.assets) ? o.assets : [])
    .map(unpackAsset)
    .filter(a => a && !(ASSETS.get(a.id) || {}).builtin);
  if (replace) {
    const used = new Set(S.ents.filter(e => e.type === 'inst').map(e => e.asset));
    const gone = [];
    for (const a of libAssets()) {
      if (list.some(x => x.id === a.id)) continue;
      if (used.has(a.id)) {
        a.inCatalog = false;
        idb.put('assets', a);
      } else {
        ASSETS.delete(a.id);
        gone.push(a.id);
      }
    }
    if (gone.length) idb.delMany('assets', gone);
  }
  for (const a of list) {
    a.inCatalog = true;
    a.updated = a.updated || Date.now();
    ASSETS.set(a.id, a);
  }
  await idb.putMany('assets', list);
  return list.length;
}
/** «Загрузить библиотеку…»: a file chooser, then add or replace. */
export function pickLibrary(replace) {
  let fi = document.getElementById('libIn');
  if (!fi) {
    fi = document.createElement('input');
    fi.type = 'file';
    fi.id = 'libIn';
    fi.accept = '.json';
    fi.hidden = true;
    document.body.appendChild(fi);
  }
  fi.value = '';
  fi.onchange = async () => {
    const f = fi.files && fi.files[0];
    if (!f) return;
    busy('Загружаю библиотеку…');
    try {
      if (/\.kmb(\.txt)?$/i.test(f.name)) throw new Error('нужен файл каталога .json (а не модель .kmb)');
      let o;
      try {
        o = JSON.parse(await f.text());
      } catch (_) {
        throw new Error('нужен файл каталога .json');
      }
      const n = await loadLibrary(o, replace);
      log(
        `Библиотека «${o.name || f.name}»: ${replace ? 'заменена' : 'добавлено'} — ${n} ${plural(n, 'элемент', 'элемента', 'элементов')}`
      );
      openCatalog();
    } catch (e) {
      log('Не удалось загрузить библиотеку: ' + (e.message || e), true);
    }
    busy('');
  };
  fi.click();
}
/** The starter library built into the program (null when there is none). */
function starterLibrary() {
  const el = typeof document !== 'undefined' && document.getElementById && document.getElementById('kStarter');
  const t = el && el.textContent.trim();
  if (!t || t.startsWith('/*')) return null;
  try {
    const o = JSON.parse(t);
    return o && o.assets && o.assets.length ? o : null;
  } catch (_) {
    return null;
  }
}
/** Adds the starter library once (on the first start, or again on request). */
export async function loadStarter(force) {
  const o = starterLibrary();
  if (!o) {
    if (force) log('В этой сборке нет стартовой библиотеки', true);
    return 0;
  }
  const ver = String(o.created || o.assets.length);
  let seen = null;
  try {
    seen = localStorage.getItem(KST);
  } catch (_) {}
  if (!force && seen === ver) return 0;
  // only what is missing: the user's edits of starter elements stay
  const miss = force ? o.assets : o.assets.filter(a => !ASSETS.has(a.id));
  const n = miss.length ? await loadLibrary({ ...o, assets: miss }, false) : 0;
  try {
    localStorage.setItem(KST, ver);
  } catch (_) {}
  if (n) log(`Стартовая библиотека «${o.name || 'Контур'}»: добавлено в каталог: ${n}`);
  return n;
}
/** Wires the library menu of the catalogue window. Called once by app/boot.js. */
export function initLibrary() {
  try {
    // «Библиотека ▾» is a header action of the catalogue window (ui/catalog.js), built on its first opening: a delegated click
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('#catLib');
      if (b) libMenu(b);
    });
  } catch (_) {}
}
/** Opens (or closes) the menu of the library under the button `b`. */
function libMenu(b) {
  try {
    {
      const r = b.getBoundingClientRect();
      let m = document.getElementById('libMenu');
      if (m) {
        m.remove();
        return;
      }
      m = document.createElement('div');
      m.id = 'libMenu';
      m.className = 'pop menu';
      m.style.cssText = `position:fixed;left:${Math.round(r.left)}px;top:${Math.round(r.bottom + 4)}px;z-index:250`;
      const its = [
        ['Выгрузить всю библиотеку…', () => exportLibrary()],
        ['Загрузить библиотеку (добавить)…', () => pickLibrary(false)],
        ['Загрузить библиотеку (заменить)…', () => pickLibrary(true)],
        ...(starterLibrary()
          ? [['Восстановить стартовую библиотеку', () => loadStarter(true).then(() => openCatalog())]]
          : [])
      ];
      m.innerHTML = its.map((x, i) => `<button data-i="${i}">${esc(x[0])}</button>`).join('');
      document.body.appendChild(m);
      m.onclick = e => {
        const k = e.target.closest('[data-i]');
        if (!k) return;
        m.remove();
        its[+k.dataset.i][1]();
      };
      setTimeout(
        () => document.addEventListener('pointerdown', ev => !m.contains(ev.target) && m.remove(), { once: true }),
        0
      );
    }
  } catch (_) {}
}
