/**
 * blocks/building/slabs/levels.js
 *
 * Levels (floors of a building): current level, other levels in 3D, underlay on the plan, levels dialog.
 */
import { bus } from '../../../core/bus.js';
import { S, documentState, ensureLayer, layerOf } from '../../../core/document.js';
import { $, C, cin, ctx } from '../../../core/env.js';
import { P, fmt, plural } from '../../../core/geom.js';
import { afterRestore, changed, pushUndo } from '../../../core/history.js';
import { meshState } from '../../../core/mesh.js';
import { entsPush, entsSet, newId, selAssign, selClear, selSet } from '../../../core/model-api.js';
import { saveUI, themeState } from '../../../ui/theme.js';
import { hideMenus, placePop } from '../../../ui/toolbar.js';
import { commandsState, defineTools, endCmd } from '../../commands/index.js';
import { esc, log, openWindow } from '../../uikit/index.js';
import { dirty, hexA, pathPoly, viewRotSync } from '../../view2d/index.js';
import { V3, build3, disposeObj, isNetEnt, key3, sync3D } from '../../view3d/index.js';
import { stairDrawUpper } from '../stairs/stairs.js';
import { wallInfo } from '../walls/walls.js';
import { wallsFootprint } from './floors.js';
import { drawRlinkMarks } from './level-links.js';

/* levels (этажи). The model of the current level lives in S.ents (all tools work as before);
   other levels are kept in S.x.lv.ents[id] and are swapped in on switch. 3D shows all levels stacked by elevation.
   level: {id, n, z: отметка ±0.000 этажа (чистый пол) в проекте, h: высота этажа (пол–пол), top: отметка верха плиты от ±0.000, slab: толщина плиты} */
export function LV() {
  const x = S.x;
  if (!x.lv || !x.lv.list || !x.lv.list.length)
    x.lv = {
      list: [{ id: 1, n: 'Этаж 1', z: 0, h: (S.ceil || 2700) + 300, top: -(S.x.screed || 80), slab: 200 }],
      cur: 1,
      ents: {},
      nid: 2
    };
  if (!x.lv.ents) x.lv.ents = {};
  return x.lv;
}
/** The level being worked on: the open one, or the one swapped in by withLevel (3D of other levels, specs). */
export function lvCur() {
  const L = LV();
  const id = WLV != null ? WLV : L.cur;
  return L.list.find(l => l.id === id) || L.list[0];
}
export function lvById(id) {
  return LV().list.find(l => l.id === id);
}
/** The levels sorted from the lowest. */
export function lvSorted() {
  return LV()
    .list.slice()
    .sort((a, b) => a.z - b.z);
}
export function lvBelow(lv) {
  const s = lvSorted();
  const i = s.findIndex(l => l.id === lv.id);
  return i > 0 ? s[i - 1] : null;
}
function lvMulti() {
  return !!(S.x && S.x.lv && S.x.lv.list && S.x.lv.list.length > 1);
}
function lvEnts(id) {
  const L = LV();
  return id === L.cur ? S.ents : L.ents[id] || (L.ents[id] = []);
}
// run fn with another level swapped into S.ents (caches keyed by docVer are invalidated around)
export var WLV = null,
  WLVKEEP = null;
/** Runs fn with the entities of level id as the current ones (no history, no events). */
export function withLevel(id, fn) {
  const L = LV();
  if (id === L.cur) return fn();
  const keep = S.ents,
    ks = S.sel,
    w0 = WLV,
    k0 = WLVKEEP;
  WLV = id;
  WLVKEEP = keep;
  entsSet(L.ents[id] || (L.ents[id] = []));
  selSet();
  documentState.docVer++;
  try {
    return fn();
  } finally {
    entsSet(keep);
    selAssign(ks);
    WLV = w0;
    WLVKEEP = k0;
    documentState.docVer++;
  }
}
/** Like withLevel, but for looking only: fields that the code of the views fills in lazily (defaults, route caches) on the way are not left in the other level, so the project file does not depend on which views were opened. */
export function withLevelView(id, fn) {
  const L = LV();
  const arr = id === L.cur ? null : L.ents[id];
  const before = arr && arr.length ? JSON.stringify(arr) : null;
  try {
    return withLevel(id, fn);
  } finally {
    if (before !== null && JSON.stringify(arr) !== before) arr.splice(0, arr.length, ...JSON.parse(before));
  }
}
/** Mutable state of this module that other modules read or change. */
export const levelsState = {
  LVGEN: 0,
  LVU: null
};
export function switchLevel(id, quiet) {
  const L = LV();
  if (id === L.cur || !lvById(id)) return;
  if (commandsState.cmd) endCmd(true);
  L.ents[L.cur] = S.ents;
  entsSet(L.ents[id] || []);
  delete L.ents[id];
  L.cur = id;
  selClear();
  levelsState.LVGEN++;
  levelsState.LVU = null;
  viewRotSync();
  changed();
  lvBtn();
  if (!quiet) log(`Этаж: ${lvCur().n} (отметка ${lvMark(lvCur().z)})`);
}
export function lvMark(z) {
  return (z >= 0 ? '+' : '−') + (Math.abs(z) / 1000).toFixed(3).replace('.', ',');
}
/** Adds a level above the top one (o: n, z, h, top, slab, copyFrom — a level whose walls and columns are copied) and switches to it; returns the level. */
export function addLevel(o = {}) {
  pushUndo();
  const L = LV();
  const top = lvSorted().slice(-1)[0];
  const id = L.nid++;
  const lv = {
    id,
    n: o.n || `Этаж ${L.list.length + 1}`,
    z: o.z ?? top.z + top.h,
    h: o.h ?? top.h,
    top: o.top ?? top.top,
    slab: o.slab ?? top.slab
  };
  L.list.push(lv);
  const arr = (L.ents[id] = []);
  if (o.copyFrom != null) {
    const src = lvEnts(o.copyFrom);
    const map = new Map();
    for (const e of src)
      if (['wall', 'col'].includes(e.type) || (o.copyOps && (e.type === 'door' || e.type === 'window'))) {
        const n = JSON.parse(JSON.stringify(e));
        n.id = newId();
        map.set(e.id, n.id);
        arr.push(n);
      }
    for (const n of arr) if (n.host != null) n.host = map.get(n.host) ?? n.host;
  }
  // what the blocks above keep by the level (the sketches of the routes of the MEP mode) is copied by them
  if (o.copyFrom != null) bus.emit('level:copy', { from: o.copyFrom, to: id });
  levelsState.LVGEN++;
  switchLevel(id, true);
  // the slab of the new level over the walls copied from below: along their outer faces
  if (o.copyFrom != null && o.slab !== false) {
    const fp = wallsFootprint();
    if (fp && fp.length > 2)
      entsPush({
        id: newId(),
        type: 'slab',
        pts: fp.map(p => P(Math.round(p.x), Math.round(p.y))),
        th: lv.slab || 200,
        z: lv.top,
        layer: ensureLayer('Перекрытия')
      });
  }
  log(
    `Добавлен ${lv.n}: отметка ${lvMark(lv.z)}${arr.length ? `, скопировано ${arr.length} ${plural(arr.length, 'объект', 'объекта', 'объектов')}` : ''}`
  );
  return lv;
}
function delLevel(id) {
  const L = LV();
  if (L.list.length < 2) {
    log('Нельзя удалить единственный этаж', true);
    return;
  }
  // a level with elements goes only after the answer «yes» (where there is no dialog — a test, a script — it goes at once; Ctrl+Z returns it)
  const lv = L.list.find(l => l.id === id),
    n = lv ? lvEnts(id).length : 0;
  if (n && typeof confirm === 'function' && !confirm(`Удалить этаж «${lv.n}» с ${n} объектами?`)) return;
  pushUndo();
  if (id === L.cur) {
    const o = lvSorted().find(l => l.id !== id);
    switchLevel(o.id, true);
  }
  L.list = L.list.filter(l => l.id !== id);
  delete L.ents[id];
  bus.emit('level:del', { id });
  levelsState.LVGEN++;
  changed();
  lvBtn();
}
/* ---------- all levels: iteration helpers ---------- */
function eachLevel(fn) {
  for (const lv of lvSorted()) fn(lv, lvEnts(lv.id), lv.id === LV().cur);
}
export function allEnts() {
  const out = [];
  eachLevel((lv, a) => out.push(...a));
  return out;
}
/* ---------- 3D: other levels, offsets, visibility ---------- */
var LVM = {
  auto: 'до текущего (этажи выше скрыты)',
  all: 'все этажи',
  cur: 'только текущий'
};
function lvShow3(lv) {
  let m = (V3 && V3.lvMode) || 'auto';
  const c = lvCur();
  // auto: the levels above the current one are hidden — you work on this level and look into it from above
  if (m === 'auto') m = 'upto';
  // a wall cutaway looks inside the current level: nothing above it
  if (m === 'all' && S.x.cut && S.x.cut.mode && S.x.cut.mode !== 'off') m = 'upto';
  return m === 'all' || (m === 'cur' ? lv.id === c.id : lv.z <= c.z + 1);
}
/** An element of another level by id (for the 3D of other levels). */
export function lvEntById(lvId, id) {
  const a = LV().ents[lvId];
  return a ? a.find(e => e.id === id) : null;
}
/**
 * After V3.lvMode changed: the objects of the levels are shown or hidden by the mode without building anything. Returns false when a level has
 * not been built yet (the caller then runs sync3D).
 * @returns {boolean}
 */
export function lvShow3D() {
  if (!S.x.lv) return true;
  const L = LV(),
    cur = lvCur(),
    on = lvShow3(cur);
  for (const lv of L.list) {
    if (lv.id === L.cur) continue;
    const arr = L.ents[lv.id] || [];
    if (!V3.lvBuilt || V3.lvBuilt[lv.id] !== levelsState.LVGEN + '|' + arr.length) return false;
  }
  for (const lv of L.list) {
    const mine = lv.id === L.cur;
    const show = mine ? on : lvShow3(lv);
    for (const e of mine ? S.ents : L.ents[lv.id] || []) {
      const o = V3.objs.get(e.id);
      if (!o) continue;
      if (mine) {
        if (!show) o.obj.visible = false;
        continue;
      }
      const Ly = layerOf(e);
      o.obj.visible = !!(Ly && Ly.on) && show;
    }
  }
  return true;
}
/** Model files of the library loaded since the start (the event «libmodel»): a level built before a file came is built again with it. */
let lvLibLoads = 0;
bus.on('libmodel', () => lvLibLoads++);
/**
 * The signature of another level for its 3D: two hashes and the length of the text of its elements, of the levels, the layers, the wall types, the
 * surface quality and the count of the loaded model files. An undo or a redo gives the levels new arrays (LVGEN changes) but mostly the same
 * content: the 3D of a level with the same signature stays.
 * @param {object[]} arr the elements of the level
 * @returns {string}
 */
function lvSig3(arr) {
  const t = JSON.stringify([arr, LV().list, S.layers, S.wtypes, S.profiles, meshState.TQK, lvLibLoads]);
  let h1 = 2166136261,
    h2 = 5381;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = (Math.imul(h2, 33) + c) | 0;
  }
  return t.length + ':' + (h1 >>> 0).toString(36) + ':' + (h2 >>> 0).toString(36);
}
export function sync3DLevels(seen) {
  if (!S.x.lv) return;
  const L = LV(),
    cur = lvCur();
  V3.lvBuilt = V3.lvBuilt || {};
  // current level objects get the elevation offset
  for (const e of S.ents) {
    const o = V3.objs.get(e.id);
    if (!o) continue;
    if (e.type === 'rhatch') o.net = true;
    if (o.obj.userData.z0 == null) o.obj.userData.z0 = o.obj.position.z;
    o.obj.position.z = o.obj.userData.z0 + cur.z;
    o.lv = cur.id;
    if (!lvShow3(cur)) o.obj.visible = false;
  }
  for (const lv of L.list) {
    if (lv.id === L.cur) continue;
    const arr = L.ents[lv.id] || [];
    const stamp = levelsState.LVGEN + '|' + arr.length;
    // the stamp changed (an undo, a redo, a change of the levels): the level is built again only when its content changed
    let sig = null;
    if (V3.lvBuilt[lv.id] !== stamp && V3.lvSig && V3.lvSig[lv.id]) {
      sig = lvSig3(arr);
      if (sig === V3.lvSig[lv.id]) V3.lvBuilt[lv.id] = stamp;
    }
    if (V3.lvBuilt[lv.id] !== stamp) {
      for (const e of arr) {
        const o = V3.objs.get(e.id);
        if (o) {
          V3.root.remove(o.obj);
          disposeObj(o.obj);
          V3.objs.delete(e.id);
        }
      }
      withLevelView(lv.id, () => {
        for (const e of arr) {
          if (!layerOf(e)) continue;
          let obj = null;
          try {
            if (key3(e) === null) continue;
            obj = build3(e);
          } catch (err) {
            console.warn('lv build', err);
          }
          if (!obj) continue;
          obj.userData.id = e.id;
          obj.userData.z0 = obj.position.z;
          V3.root.add(obj);
          V3.objs.set(e.id, { key: 'lv' + stamp, obj, net: isNetEnt(e) && e.type !== 'fix', lv: lv.id });
        }
      });
      V3.lvBuilt[lv.id] = stamp;
      (V3.lvSig || (V3.lvSig = {}))[lv.id] = sig || lvSig3(arr);
    }
    for (const e of arr) {
      const o = V3.objs.get(e.id);
      if (!o) continue;
      seen.add(e.id);
      const Ly = layerOf(e);
      o.obj.position.z = o.obj.userData.z0 + lv.z;
      o.obj.visible = !!(Ly && Ly.on) && lvShow3(lv);
    }
  }
}
/* ---------- plan underlay: walls of the level below (thin), upper part of stairs from below ---------- */
function lvUnderlay() {
  if (!lvMulti() || themeState.UI.lvUnder === false) return null;
  const cur = lvCur(),
    b = lvBelow(cur);
  if (!b) return null;
  const key = levelsState.LVGEN + '|' + b.id + '|' + cur.id;
  if (levelsState.LVU && levelsState.LVU.key === key) return levelsState.LVU;
  const U = { key, walls: [], stairs: [] };
  withLevelView(b.id, () => {
    for (const e of S.ents) {
      if (e.type === 'wall') U.walls.push(wallInfo(e).poly.map(p => P(p.x, p.y)));
      if (e.type === 'stair') U.stairs.push(JSON.parse(JSON.stringify(e)));
    }
  });
  levelsState.LVU = U;
  return U;
}
export function drawLvUnderlay() {
  const U = lvUnderlay();
  if (!U) return;
  ctx.save();
  ctx.strokeStyle = hexA(C.fg || '#9aa1a9', 0.22);
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 4]);
  for (const p of U.walls) {
    pathPoly(p);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}
export function drawLvOverlay() {
  drawRlinkMarks();
  const U = lvUnderlay();
  if (!U || !U.stairs.length || typeof stairDrawUpper !== 'function') return;
  for (const s of U.stairs) stairDrawUpper(s);
}
/* ---------- UI ---------- */
function lvBtn() {
  let b = $('#lvBtn');
  if (!b) {
    const st = $('#status');
    if (!st) return;
    b = document.createElement('button');
    b.id = 'lvBtn';
    b.className = 'mode on';
    b.style.color = 'var(--accent)';
    b.title = 'Этажи: переключить, добавить, задать отметки';
    const c = $('#coords');
    st.insertBefore(b, c && c.parentNode === st ? c.nextSibling : st.firstChild);
    b.onclick = ev => {
      ev.stopPropagation();
      lvMenu(b);
    };
  }
  const c = lvCur();
  b.textContent = `${c.n}, ${lvMark(c.z)} ▴`;
  const nm = $('#lvName');
  if (nm) {
    const L = lvSorted(),
      i = L.findIndex(l => l.id === c.id);
    nm.textContent = `${c.n}, ${lvMark(c.z)}`;
    const up = $('#lvUp'),
      dn = $('#lvDn');
    if (dn) dn.disabled = i <= 0;
    if (up) up.title = i >= L.length - 1 ? 'Добавить этаж выше' : 'Этаж выше (PgUp)';
  }
}
function lvMenu(btn) {
  const m = $('#flymenu');
  m.classList.remove('grpm');
  const L = LV();
  const items = [
    ...lvSorted()
      .reverse()
      .map(l => [`${l.id === L.cur ? '● ' : ''}${l.n}  ${lvMark(l.z)}`, () => switchLevel(l.id)]),
    ['＋ Добавить этаж выше (скопировать стены)', () => addLevel({ copyFrom: L.cur })],
    ['＋ Добавить пустой этаж выше', () => addLevel({})],
    ['Параметры этажей…', openLevels],
    [
      `3D: ${LVM[V3.lvMode || 'auto']} — переключить`,
      () => {
        const o = Object.keys(LVM);
        V3.lvMode = o[(o.indexOf(V3.lvMode || 'auto') + 1) % o.length];
        sync3D(true);
        log('3D: ' + LVM[V3.lvMode]);
      }
    ],
    [
      `Нижний этаж подложкой: ${themeState.UI.lvUnder === false ? 'нет' : 'да'}`,
      () => {
        themeState.UI.lvUnder = themeState.UI.lvUnder === false;
        saveUI();
        levelsState.LVU = null;
        dirty();
      }
    ]
  ];
  m.innerHTML =
    `<div class="mh">Этажи</div>` + items.map(([n], i) => `<button data-i="${i}">${esc(n)}</button>`).join('');
  m.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    m.hidden = true;
    items[+b.dataset.i][1]();
    cin.focus({ preventScroll: true });
  };
  hideMenus();
  const r = btn.getBoundingClientRect();
  m.hidden = false;
  placePop(m, r.left, r.top - 8 - m.offsetHeight);
}
/** Opens the «Этажи» window (id lvlsdlg — «Раскладка» of the finishes block owns lvdlg): the table of floors with marks, heights and slab; «+ Этаж» adds one. */
export function openLevels() {
  openWindow({
    id: 'lvlsdlg',
    title: 'Этажи',
    size: 'l',
    closeId: 'lvClose',
    actions: [
      {
        n: '+ Этаж',
        id: 'lvAdd',
        a: () => {
          addLevel({ copyFrom: LV().cur });
          renderLevels();
        }
      }
    ],
    body: '<div id="lvlsBody"></div>'
  });
  renderLevels();
}
/** Fills the floors table of the «Этажи» window and wires its fields and buttons. */
function renderLevels() {
  const el = $('#lvlsdlg #lvlsBody');
  if (!el) return;
  const L = LV();
  const inp = (id, k, v) =>
    `<input data-lv="${esc(id)}" data-k="${k}" ${k === 'n' ? '' : 'type="number"'} value="${esc(k === 'n' ? v : fmt(v))}">`;
  el.innerHTML = `<div class="win-scroll"><table class="mtbl"><thead><tr><th>Этаж</th><th>Отметка ±0.000, мм</th><th>Высота этажа, мм</th><th>Верх плиты от чистого пола, мм</th><th>Толщина плиты, мм</th><th>Объектов</th><th></th></tr></thead><tbody>${lvSorted()
    .reverse()
    .map(
      l =>
        `<tr class="${l.id === L.cur ? 'on' : ''}"><td>${inp(l.id, 'n', l.n)}</td><td>${inp(l.id, 'z', l.z)}</td><td>${inp(l.id, 'h', l.h)}</td><td>${inp(l.id, 'top', l.top)}</td><td>${inp(l.id, 'slab', l.slab)}</td><td>${lvEnts(l.id).length}</td><td><button class="btn" data-go="${esc(l.id)}">Открыть</button> <button class="btn" data-del="${esc(l.id)}" aria-label="Удалить этаж">×</button></td></tr>`
    )
    .join('')}</tbody></table></div>
  <p class="hint">Отметка — уровень чистого пола этажа в проекте. «Верх плиты» — где лежит перекрытие относительно чистого пола (например −80: пирог пола 80 мм). Высота этажа задаёт лестницы и следующий этаж. Плита под этажом строится по контуру этажа.</p>`;
  el.querySelectorAll('[data-lv]').forEach(
    i =>
      (i.onchange = () => {
        const l = lvById(+i.dataset.lv);
        if (!l) return;
        pushUndo();
        l[i.dataset.k] = i.dataset.k === 'n' ? i.value : parseFloat(i.value) || 0;
        levelsState.LVGEN++;
        levelsState.LVU = null;
        changed();
        lvBtn();
        sync3D(true);
      })
  );
  el.querySelectorAll('[data-go]').forEach(
    b =>
      (b.onclick = () => {
        switchLevel(+b.dataset.go);
        renderLevels();
      })
  );
  el.querySelectorAll('[data-del]').forEach(
    b =>
      (b.onclick = () => {
        delLevel(+b.dataset.del);
        renderLevels();
      })
  );
}
/* multi-level spec: concatenate levels (wall joins stay within their level) */
export function specAllLevels(fn) {
  if (!lvMulti() || themeState.UI.specLv === 'cur') return fn();
  const L = LV();
  const keep = S.ents;
  const all = [];
  // the other levels are only read: what the specification fills in lazily on their elements is not left there
  const pristine = [];
  eachLevel((lv, a, cur) => {
    if (!cur && a.length) pristine.push([a, JSON.stringify(a)]);
    for (const e of a) {
      e.__lv = lv.id;
      all.push(e);
    }
  });
  entsSet(all);
  documentState.docVer++;
  try {
    return fn();
  } finally {
    for (const e of all) delete e.__lv;
    entsSet(keep);
    for (const [a, js] of pristine) if (JSON.stringify(a) !== js) a.splice(0, a.length, ...JSON.parse(js));
    documentState.docVer++;
  }
}
/* ---------- tools ---------- */
defineTools({
  level: {
    command: {
      t: 'ЭТАЖИ',
      m: () => {
        openLevels();
        return null;
      },
      a: ['level', 'lv', 'этаж', 'этажи']
    },
    title: 'Этажи: отметки, добавить, переключить · ЭТАЖ',
    icon: '<path d="M3 13.5l7-3.5 7 3.5-7 3.5z"/><path d="M3 9l7-3.5L17 9"/><path d="M10 2.5v3"/>'
  }
});

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
/** Switches to the neighbouring level: dir = +1 above, −1 below. Above the top level offers to add one. */
function stepLevel(dir) {
  const L = lvSorted(),
    i = L.findIndex(l => l.id === LV().cur);
  const n = L[i + dir];
  if (n) switchLevel(n.id);
  else if (dir > 0) lvMenu($('#lvName') || $('#lvBtn'));
  else log('Это нижний этаж');
}
/** Floor switcher in the header (▼ name ▲) and PgUp / PgDn. Called once by app/boot.js. */
export function initLevels() {
  const dn = $('#lvDn'),
    up = $('#lvUp'),
    nm = $('#lvName');
  if (dn) dn.onclick = () => stepLevel(-1);
  if (up) up.onclick = () => stepLevel(1);
  if (nm)
    nm.onclick = ev => {
      ev.stopPropagation();
      lvMenu(nm);
    };
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'PageUp' && ev.key !== 'PageDown') return;
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))
      return;
    ev.preventDefault();
    stepLevel(ev.key === 'PageUp' ? 1 : -1);
  });
  setTimeout(() => {
    try {
      lvBtn();
    } catch (err) {}
  }, 0);
}

afterRestore(() => {
  levelsState.LVGEN = (levelsState.LVGEN || 0) + 1;
  levelsState.LVU = null;
  try {
    if (typeof lvBtn === 'function') lvBtn();
  } catch (_) {}
});
