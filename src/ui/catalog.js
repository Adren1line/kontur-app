/**
 * ui/catalog.js
 *
 * Catalogue dialog: items, thumbnails, prices, insertion.
 */
import { ASSETS, CAFE_SUBS, converterForget, idb, openConverter, saveAsset } from '../blocks/catalog/index.js';
import { mkInsert, startCmd } from '../blocks/commands/index.js';
import { pickFile } from '../blocks/io/index.js';
import { renderSpec } from '../blocks/spec/index.js';
import { esc, escNum, log, openWindow } from '../blocks/uikit/index.js';
import { disposeObj, glCreate, glTouch, meshGroup, sceneState } from '../blocks/view3d/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { CATS, S, catColor } from '../core/document.js';
import { $, D2R, HAS3, cin } from '../core/env.js';
import { fmt, fmtMoney } from '../core/geom.js';
import { safeThumb } from './command-line.js';

/* catalog */
let catFilter = 'Все',
  catSub = 'Все',
  catSel = null;
/** Subcategory of a catalogue item: from its classification or the «Подкатегория» property ('' when it has none). */
function catSubOf(a) {
  return (a.cls && a.cls.sub) || (a.props && a.props['Подкатегория']) || '';
}
export function catalogItems() {
  return [...ASSETS.values()].filter(a => a.inCatalog);
}
const TH = {};
/** The shared offscreen renderer of the pictures (one WebGL context for all of them); resized for big pictures. Null when there is no WebGL. */
function thumbRig(big) {
  if (!HAS3()) return null;
  if (!TH.r) {
    TH.r = glCreate(
      'thumb',
      { antialias: true, preserveDrawingBuffer: true, alpha: true },
      {
        idle: 5000,
        onRelease: () => {
          TH.r = null;
          TH.big = null;
        }
      }
    );
    if (!TH.r) return null;
    TH.r.setPixelRatio(1);
    TH.r.outputEncoding = THREE.sRGBEncoding;
    TH.scene = new THREE.Scene();
    TH.scene.add(new THREE.HemisphereLight(0xffffff, 0x40464f, 0.9));
    const d = new THREE.DirectionalLight(0xffffff, 0.75);
    d.position.set(-1, -1.6, 2.2);
    TH.scene.add(d);
    TH.cam = new THREE.PerspectiveCamera(28, 4 / 3, 1, 1e7);
    TH.cam.up.set(0, 0, 1);
    TH.big = null;
  }
  // drawn at twice the size (three times for the big pictures of the album) and reduced: smooth edges of thin parts, no moiré on slats and tubes
  if (TH.big !== !!big) {
    TH.big = !!big;
    TH.r.setSize(big ? 960 : 640, big ? 720 : 480, false);
  }
  glTouch(TH.r);
  return TH;
}
/**
 * Draws a group `g` (the geometry in the world axes, Z up) with the bounding box `b` ({min, max}) in the shared renderer from the isometric corner and reduces it
 * to a PNG data URL: 320×240, or a square of `sq` pixels (the picture 4:3 in the middle, transparent margins). The group is not removed from its owner here.
 */
function thumbShoot(g, b, sq) {
  const R0 = thumbRig(sq > 128);
  if (!R0) return null;
  TH.scene.add(g);
  try {
    const c = new THREE.Vector3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    const R = Math.max(1, Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2);
    const d = (R / Math.sin((TH.cam.fov * D2R) / 2)) * 1.05;
    TH.cam.position.copy(c).add(new THREE.Vector3(-0.62, -1, 0.62).normalize().multiplyScalar(d));
    TH.cam.near = d / 100;
    TH.cam.far = d * 10;
    TH.cam.updateProjectionMatrix();
    TH.cam.lookAt(c);
    TH.r.render(TH.scene, TH.cam);
    const small = document.createElement('canvas');
    small.width = sq || 320;
    small.height = sq || 240;
    const sc = small.getContext('2d');
    sc.imageSmoothingQuality = 'high';
    if (sq) sc.drawImage(TH.r.domElement, 0, Math.round(sq / 8), sq, Math.round((sq * 3) / 4));
    else sc.drawImage(TH.r.domElement, 0, 0, 320, 240);
    return small.toDataURL('image/png');
  } finally {
    TH.scene.remove(g);
  }
}
/**
 * Renders a picture of an item (`a.meshes`, `a.bbox`): 320×240 by default, or a square of `sq` pixels (the picture 4:3 in the middle, transparent margins) — miniatures of the specification.
 * Returns a PNG data URL or null (no WebGL, the render failed).
 */
export function makeThumb(a, sq) {
  if (!HAS3()) return null;
  let g = null;
  try {
    g = meshGroup(a.meshes, { edges: a.tris < 20000 });
    return thumbShoot(g, a.bbox, sq);
  } catch (_) {
    return null;
  } finally {
    if (g) disposeObj(g);
  }
}
/**
 * The picture of a ready 3D object (the group of an element, built by its `build3`) in the same way as makeThumb: a square of `sq` pixels, transparent background,
 * the object fitted. The group stays alive for its owner (nothing is disposed: the caller owns it). Null: no WebGL, an empty object, the render failed.
 */
export function makeThumbObj(g, sq) {
  if (!HAS3() || !g) return null;
  try {
    g.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(g);
    if (bx.isEmpty() || !isFinite(bx.min.x) || !isFinite(bx.max.x)) return null;
    return thumbShoot(g, { min: [bx.min.x, bx.min.y, bx.min.z], max: [bx.max.x, bx.max.y, bx.max.z] }, sq);
  } catch (_) {
    return null;
  }
}
async function ensureThumbs(list) {
  let n = 0;
  for (const a of list) {
    if (a.thumb) continue;
    a.thumb = makeThumb(a);
    if (a.thumb) {
      await idb.put('assets', a);
      n++;
      // the finished picture is put into its card in place: the grid is not rebuilt under the pointer while the rest are drawn
      const card = [...document.querySelectorAll('#catgrid .card')].find(c => c.dataset.id === a.id),
        th = card && card.querySelector('.th');
      if (th) th.innerHTML = thumbHtml(a);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  if (n) renderCatalog();
}
export function openCatalog(selectId) {
  catWindow();
  $('#catalog').hidden = false;
  if (selectId) {
    catSel = selectId;
    const a = ASSETS.get(selectId);
    if (a) catFilter = catSub = 'Все';
  }
  renderCatalog();
  ensureThumbs(catalogItems());
  setTimeout(() => $('#catq').focus(), 30);
}
/** Order of a subcategory in the list: the café set keeps its own order, the rest follow alphabetically. */
const subRank = t => {
  const i = CAFE_SUBS.findIndex(x => x[0] === t);
  return i < 0 ? 99 : i;
};
const thumbHtml = a =>
  safeThumb(a.thumb)
    ? `<img src="${esc(safeThumb(a.thumb))}" alt="">`
    : `<svg class="cat-ph" viewBox="0 0 40 30" width="60" fill="none" stroke="currentColor" stroke-width="1"><path d="M8 20l12-7 12 7-12 7z"/><path d="M8 20v-8l12-7 12 7v8M20 13v14"/></svg>`;
export function priceOf(a) {
  const v = a.props && (a.props['Цена'] ?? a.props['цена']);
  const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/[^\d.]/g, ''));
  return isFinite(n) ? n : null;
}
function renderCatalog() {
  const items = catalogItems();
  const q = $('#catq').value.trim().toLowerCase();
  const cats = new Map();
  items.forEach(a => cats.set(a.cat, (cats.get(a.cat) || 0) + 1));
  const order = CATS.map(c => c[0])
    .filter(c => cats.has(c))
    .concat([...cats.keys()].filter(c => !CATS.some(x => x[0] === c)));
  // the subcategories of the chosen category (when it has two or more) go under its button
  const subs = new Map();
  if (catFilter !== 'Все')
    items
      .filter(a => a.cat === catFilter && catSubOf(a))
      .forEach(a => subs.set(catSubOf(a), (subs.get(catSubOf(a)) || 0) + 1));
  if (subs.size < 2) subs.clear();
  if (catSub !== 'Все' && !subs.has(catSub)) catSub = 'Все';
  const subOrd = [...subs.keys()].sort((x, y) => subRank(x) - subRank(y) || x.localeCompare(y));
  $('#catlist').innerHTML =
    `<button class="${catFilter === 'Все' ? 'on' : ''}" data-c="Все"><span class="dot" style="--c:var(--muted)"></span>Все<span class="cnt">${items.length}</span></button>` +
    order
      .map(
        c =>
          `<button class="${catFilter === c && catSub === 'Все' ? 'on' : ''}" data-c="${esc(c)}"><span class="dot" style="--c:${catColor(c)}"></span>${esc(c)}<span class="cnt">${cats.get(c)}</span></button>` +
          (c === catFilter && subs.size
            ? subOrd
                .map(
                  t =>
                    `<button class="sub ${catSub === t ? 'on' : ''}" data-c="${esc(c)}" data-s="${esc(t)}">${esc(t)}<span class="cnt">${escNum(subs.get(t))}</span></button>`
                )
                .join('')
            : '')
      )
      .join('');
  const shown = items
    .filter(
      a =>
        (catFilter === 'Все' || a.cat === catFilter) &&
        (catSub === 'Все' || catSubOf(a) === catSub) &&
        (!q || [a.name, a.cat, ...(a.tags || []), ...Object.values(a.props || {})].join(' ').toLowerCase().includes(q))
    )
    .sort(
      (a, b) =>
        a.cat.localeCompare(b.cat) || subRank(catSubOf(a)) - subRank(catSubOf(b)) || a.name.localeCompare(b.name)
    );
  $('#catgrid').innerHTML = shown.length
    ? shown
        .map(a => {
          const pr = priceOf(a);
          return `<button class="card ${a.id === catSel ? 'on' : ''}" data-id="${esc(a.id)}" title="${esc(a.name)}. Двойной щелчок — вставить в проект"><div class="th">${thumbHtml(a)}</div><div class="ci"><div class="cn">${esc(a.name)}</div><div class="cm"><span class="chip" style="--c:${safeCol(catColor(a.cat), '#888888')}">${esc(catFilter !== 'Все' && catSubOf(a) ? catSubOf(a) : a.cat)}</span><span>${pr !== null ? fmtMoney(pr) : ''}</span></div></div></button>`;
        })
        .join('')
    : `<div class="empty-grid">Ничего не найдено. Импортируйте модель (IFC, GLB, OBJ) кнопкой «Импорт в каталог» или добавьте объект из проекта через панель свойств.</div>`;
  renderCatDetail();
}
function renderCatDetail() {
  const el = $('#catdet');
  const a = catSel && ASSETS.get(catSel);
  if (!a || !a.inCatalog) {
    el.innerHTML =
      '<div class="empty">Выберите объект, чтобы увидеть и изменить его свойства. Двойной щелчок по карточке вставляет объект в проект.</div>';
    return;
  }
  const bb = a.bbox;
  const pr = Object.entries(a.props || {});
  const used = S.ents.filter(e => e.type === 'inst' && e.asset === a.id).length;
  el.innerHTML = `<div class="big">${thumbHtml(a)}</div>
  <div class="btnrow"><button class="btn pri" id="cdIns">Вставить в проект</button>${a.builtin ? '' : '<button class="btn" id="cdDel">Удалить из каталога</button>'}${!a.builtin && a.meshes ? '<button class="btn" id="cdConv">Открыть в конверторе</button>' : ''}${a.meshes ? `<button class="btn" data-skopen="" data-skasset="${esc(a.id)}" title="Поставить эту модель вместо заводской графики розетки, смесителя, ручки и других изделий">Вместо заводского изделия…</button>` : ''}</div>
  <label>Название<input type="text" id="cdName" value="${esc(a.name)}"></label>
  <label>Категория<select id="cdCat">${CATS.map(c => `<option ${c[0] === a.cat ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>
  <label>Теги, через запятую<input type="text" id="cdTags" value="${esc((a.tags || []).join(', '))}"></label>
  <div class="dims">Габариты ${fmt(bb.max[0] - bb.min[0])} × ${fmt(bb.max[1] - bb.min[1])} × ${fmt(bb.max[2] - bb.min[2])} мм · ${escNum(a.tris).toLocaleString('ru-RU')} треуг. · в проекте: ${used}</div>
  <div class="sech" style="margin-top:4px">Параметры <button id="cdAdd">+ Параметр</button></div>
  <div class="kv" id="cdKV">${pr.map(([k, v], i) => `<input data-k="${i}" value="${esc(k)}" aria-label="Параметр"><input data-v="${i}" value="${esc(v)}" aria-label="Значение"><button data-x="${i}" aria-label="Удалить">×</button>`).join('')}</div>
  <div class="hint">Источник: ${a.builtin ? 'встроенная библиотека' : a.source === 'ifc' ? 'IFC' : 'импорт модели'}</div>`;
  const persist = () => {
    a.updated = Date.now();
    saveAsset(a);
    renderCatalogGridOnly();
    if (sceneState.viewMode === 'spec') renderSpec();
  };
  $('#cdIns').onclick = () => insertAsset(a.id);
  const cv = $('#cdConv');
  if (cv)
    cv.onclick = () => {
      $('#catalog').hidden = true;
      openConverter(a.id);
    };
  const del = $('#cdDel');
  if (del)
    del.onclick = () => {
      if (used) {
        a.inCatalog = false;
        saveAsset(a);
      } else {
        ASSETS.delete(a.id);
        idb.del('assets', a.id);
      }
      if (a.meshes) converterForget(a.id);
      catSel = null;
      renderCatalog();
      log(`«${a.name}» удалён из каталога`);
    };
  $('#cdName').onchange = e => {
    a.name = e.target.value.trim() || a.name;
    persist();
  };
  $('#cdCat').onchange = e => {
    a.cat = e.target.value;
    persist();
  };
  $('#cdTags').onchange = e => {
    a.tags = e.target.value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    persist();
  };
  const rebuildProps = () => {
    const ks = el.querySelectorAll('[data-k]'),
      vs = el.querySelectorAll('[data-v]');
    const o = {};
    ks.forEach((k, i) => {
      const key = k.value.trim();
      if (!key) return;
      const raw = vs[i].value;
      const n = parseFloat(raw.replace(/\s/g, ''));
      o[key] = raw !== '' && /^-?[\d\s.]+$/.test(raw) && isFinite(n) ? n : raw;
    });
    a.props = o;
    persist();
  };
  el.querySelectorAll('#cdKV input').forEach(i => (i.onchange = rebuildProps));
  el.querySelectorAll('[data-x]').forEach(
    b =>
      (b.onclick = () => {
        const ks = Object.keys(a.props || {});
        delete a.props[ks[+b.dataset.x]];
        persist();
        renderCatDetail();
      })
  );
  $('#cdAdd').onclick = () => {
    a.props = a.props || {};
    let i = 1;
    while ('Параметр ' + i in a.props) i++;
    a.props['Параметр ' + i] = '';
    persist();
    renderCatDetail();
  };
}
function renderCatalogGridOnly() {
  const keep = catSel;
  renderCatalog();
  catSel = keep;
}
function insertAsset(id) {
  $('#catalog').hidden = true;
  startCmd('insert', mkInsert(id));
  cin.focus({ preventScroll: true });
}

/** Builds the catalogue window on the first call (hidden): header buttons, search, categories, grid and the details pane, and wires its events. Not at start: the frame code is loaded after the start-up code. */
function catWindow() {
  if ($('#catalog')) return;
  const w = openWindow({
    id: 'catalog',
    title: 'Каталог',
    size: 'xl',
    cls: 'catwin',
    closeId: 'catClose',
    actions: [
      {
        n: 'Импорт в каталог…',
        id: 'catImport',
        a: () => pickFile('.ifc,.ifczip,.glb,.gltf,.obj', 'catalog')
      },
      {
        n: 'Конвертор…',
        id: 'catConv',
        title: 'Конвертор моделей: OBJ, FBX, GLB, STL, 3DS и моделирование — общая библиотека с каталогом',
        a: wn => {
          wn.close();
          openConverter();
        }
      },
      { n: 'Библиотека ▾', id: 'catLib', title: 'Загрузить или выгрузить всю библиотеку' }
    ],
    left: '<div id="catlist"></div>',
    body: '<div class="cat-q"><input type="search" id="catq" placeholder="Поиск: название, артикул, тег" aria-label="Поиск по каталогу"></div><div id="catgrid"></div>',
    right: '<div id="catdet"></div>'
  });
  // built at start: the window stays hidden and does not take the focus
  w.closed = true;
  w.el.hidden = true;
  wireCatalog();
}
/** Wires the events of the catalogue window (the list, the cards, the search). */
function wireCatalog() {
  $('#catlist').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) {
      catFilter = b.dataset.c;
      catSub = b.dataset.s || 'Все';
      renderCatalog();
    }
  });
  $('#catgrid').addEventListener('click', e => {
    const c = e.target.closest('.card');
    if (c) {
      catSel = c.dataset.id;
      document.querySelectorAll('#catgrid .card').forEach(x => x.classList.toggle('on', x === c));
      renderCatDetail();
    }
  });
  $('#catgrid').addEventListener('dblclick', e => {
    const c = e.target.closest('.card');
    if (c) insertAsset(c.dataset.id);
  });
  $('#catq').addEventListener('input', renderCatalog);
}
