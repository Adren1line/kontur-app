/**
 * ui/layout.js
 *
 * Frame of the application window (docs/UI-LAYOUT.md): the burger and the header chips (checks, catalogue, level,
 * stage, modes, current layer), drop-downs that open from them, the panel over the field, the right panel toggle and
 * the bottom dock (sheet tabs, the common tools of «Модель», command line). The markup is in index.html and the placement in
 * styles/zzz-layout.css; this module only wires it: it moves no logic of the elements, each old button keeps its id
 * and its handler and the chips here call the same functions. Chip state (checks count, current layer) is rendered
 * by pure-ish functions that tests call without a browser.
 */
import { PHM, SCALES, setPhaseMode } from '../blocks/drafting/index.js';
import { esc, placeNear } from '../blocks/uikit/index.js';
import { zoomExtents } from '../blocks/view2d/index.js';
import { sceneState } from '../blocks/view3d/index.js';
import { ascaleSet, camMenuFill } from '../blocks/views/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S, phaseMode, uiHooks, wsView } from '../core/document.js';
import { $ } from '../core/env.js';
import { changed, pushUndo } from '../core/history.js';
import { curSet } from '../core/model-api.js';
import { NV } from '../core/xt.js';
import { cmdDialog, initCmdDialog } from './command-line.js';
import { initDrum, initHScroll } from './hscroll.js';
import { ICON, renderLayers, setLayerOn, toggleLayerLock } from './layers-panel.js';
import { MENUS } from './menubar.js';
import { initMotion } from './motion.js';
import { menuFit, morphBox, popMs, revealCircle, whenHidden } from './reveal.js';
import { renderIssues } from './side-panel.js';
import { themeState } from './theme.js';
import { hideMenus } from './toolbar.js';

const POP = { anchor: null, downFor: null };
const KEY_DOCK = 'kontur-dock-';
const KEY_TOOLS = 'kontur-dock-tools';
const KEY_PAL = 'kontur-phone-palette';

/** The record of the current layer (S.cur), or the first layer, or null when the project has no layers. */
function curLayer() {
  return S.layers.find(l => l.name === S.cur) || S.layers[0] || null;
}

/** Paints the «Слои» chip: colour, eye, lock and name of the current layer. */
function renderLayerChip() {
  const L = curLayer();
  if (!L) return;
  const t = $('#lcText');
  if (t) t.textContent = L.name;
  const sw = $('#lcSw');
  if (sw && sw.style) sw.style.setProperty('--c', safeCol(L.color));
  const eye = $('#lcEye');
  if (eye) {
    eye.innerHTML = ICON.eye;
    eye.classList.toggle('off', !L.on);
    eye.setAttribute('aria-pressed', L.on ? 'true' : 'false');
  }
  const lk = $('#lcLock');
  if (lk) {
    lk.innerHTML = L.lock ? ICON.lock : ICON.unlock;
    lk.classList.toggle('on', !!L.lock);
    lk.setAttribute('aria-pressed', L.lock ? 'true' : 'false');
  }
}
uiHooks.layerChip = renderLayerChip;

/** The eye or the lock of the layer chip: switches the visibility / the lock of the current layer. */
function layerChipToggle(kind) {
  const L = curLayer();
  if (!L) return;
  if (kind === 'eye') setLayerOn(L, !L.on);
  else if (kind === 'lock') toggleLayerLock(L);
}

/** Makes the layer with this name the current one (the chip's list); returns true when it exists. */
function layerChipPick(name) {
  if (!S.layers.some(l => l.name === name)) return false;
  curSet(name);
  changed();
  return true;
}

/** Text of the «Проверки» chip: the count of errors and warnings. */
function checksChipText(bad, warn) {
  return String((bad || 0) + (warn || 0));
}

/**
 * Which controls of the panel over the field work in the given view: layers always; «Показать всё» in the plan too;
 * walls cut, ceiling and display options — only where there is a 3D window.
 */
function fbarState(view) {
  const has3 = view === '3d' || view === 'split';
  return { layers: true, fit: view !== 'spec', dirs: has3, cut: has3, top: has3, show: has3 };
}

/**
 * Space of the plan canvas taken by the panels floating over it (the panel over the field on top, the dock below,
 * the right panel on a desktop): { top, bottom, left, right } in px, so «Показать всё» fits the free area.
 */
function fitInsets() {
  const cv = $('#cv');
  if (!cv || !cv.getBoundingClientRect) return {};
  const c = cv.getBoundingClientRect();
  const over = id => {
    const e = $(id);
    return e && !e.hidden && e.offsetWidth ? e.getBoundingClientRect() : null;
  };
  const out = { top: 0, bottom: 0, left: 0, right: 0 };
  const bar = over('#v3bar');
  if (bar && formNow() !== 'phone') out.top = Math.max(0, bar.bottom + 12 - c.top);
  const dock = over('#dock');
  if (dock && !(formNow() === 'phone')) out.bottom = Math.max(0, c.bottom - dock.top + 12);
  const sd = $('#side');
  const side = sd && sd.classList && sd.classList.contains && sd.classList.contains('open') ? over('#side') : null;
  if (side && formNow() === 'desk') out.right = Math.max(0, c.right - side.left + 12);
  return out;
}
uiHooks.fitInsets = fitInsets;

/* ---------- drop-downs ---------- */
/** Places a floating element under (or above) its anchor, aligned to the anchor's left or right edge, with scroll when it does not fit the window. */
function placeUnder(el, anchor, align) {
  placeNear(el, anchor, align);
}
/** Closes every drop-down of the frame (items menu, checks, layers). */
function closeDropdowns() {
  for (const id of ['#popmenu', '#issPop', '#layersPop']) {
    const p = $(id);
    if (p) p.hidden = true;
  }
  // the checks are taken out when the list is out of sight: without them the shrinking list would collapse to an empty strip
  const si = $('#secIss');
  if (si) whenHidden($('#issPop'), () => (si.hidden = true));
  document.querySelectorAll('.chip.open, .split.open').forEach(x => x.classList.remove('open'));
  POP.anchor = null;
}
uiHooks.closeDropdowns = closeDropdowns;

/**
 * Opens a drop-down list under the anchor. Items: { h } header, '-' rule, { n, k, a, c, d } — name, hint, action,
 * checked, disabled. A second press on the same anchor closes it.
 */
function popMenu(anchor, items, align) {
  const was = POP.downFor === anchor;
  POP.downFor = null;
  hideMenus();
  if (was) return;
  const p = $('#popmenu');
  p.innerHTML = items
    .map((x, j) =>
      x === '-'
        ? '<hr>'
        : x.h
          ? `${j ? '<hr>' : ''}<div class="mh">${esc(x.h)}</div>`
          : `<button data-pj="${j}" ${x.d && x.d() ? 'disabled' : ''}><span>${x.c ? (x.c() ? '✓ ' : '<i style="display:inline-block;width:1em"></i>') : ''}${esc(x.n)}</span>${x.k ? `<kbd>${esc(x.k)}</kbd>` : ''}</button>`
    )
    .join('');
  p.onclick = ev => {
    const b = ev.target.closest('[data-pj]');
    if (!b) return;
    const it = items[+b.dataset.pj];
    closeDropdowns();
    if (it && it.a) it.a();
  };
  placeUnder(p, anchor, align);
  p.scrollTop = 0;
  POP.anchor = anchor;
  const chip = anchor.closest('.chip');
  if (chip) chip.classList.add('open');
}
/** Opens a panel (checks or layers) under the anchor; a second press closes it. */
function popPanel(id, anchor, align, onOpen) {
  const was = POP.downFor === anchor;
  POP.downFor = null;
  hideMenus();
  if (was) return;
  const p = $(id);
  if (onOpen) onOpen();
  placeUnder(p, anchor, align);
  p.scrollTop = 0; // the list of the last time may have been scrolled: it opens from its head
  POP.anchor = anchor;
  const chip = anchor.closest('.chip');
  if (chip) chip.classList.add('open');
}
/** Opens the checks list under its chip (also from «Сервис → Проверки проекта»). */
function openIssuesPop() {
  const a = $('#bIss');
  if (!a) return;
  popPanel('#issPop', a, 'right', () => {
    $('#secIss').hidden = false;
    renderIssues();
  });
}
uiHooks.openDropdown = t => (t === 'iss' ? openIssuesPop() : openLayersPop());
/** Opens the full list of layers and categories under the layer chip. */
function openLayersPop() {
  const a = $('#lcMore');
  if (!a) return;
  popPanel('#layersPop', a, 'right', () => {
    renderLayers();
  });
}

/* ---------- menus of the chips ---------- */
/** Items of the «⋮» menu of the catalogue chip: catalogues, the converter, own models. */
function catalogMoreItems() {
  const svc = MENUS.find(m => m.n === 'Сервис');
  const out = [];
  if (!svc) return out;
  for (let i = 0, on = false; i < svc.it.length; i++) {
    const x = svc.it[i];
    if (x && x.h) {
      if (on) break;
      on = x.h === 'Типы и библиотеки';
      continue;
    }
    if (on) out.push(x);
  }
  return out;
}
/** Items of the «⋮» menu of the stage chip: demolition and installation plans, dimension style, annotation scale. */
function stageMoreItems() {
  const viaMenu = key => () => {
    const b = $('#stageBtn');
    if (!b) return;
    b.click();
    const m = $('#stageMenu');
    const t = m && m.querySelector(`[data-o="${key}"]`);
    if (t) t.click();
    else if (m) m.hidden = true;
  };
  return [
    { n: '+ План демонтажа', k: 'красным — что сносится', a: viaMenu('pdemo') },
    { n: '+ План монтажа', k: 'зелёным — новое', a: viaMenu('pmount') },
    { n: 'Стили текста и размеров…', a: () => uiHooks.dimStyle && uiHooks.dimStyle() },
    { h: 'Масштаб аннотаций' },
    ...SCALES.map(x => ({
      n: '1:' + x,
      c: () => (S.x.ascale || 50) === x,
      a: () => {
        pushUndo();
        ascaleSet(x);
        changed();
      }
    }))
  ];
}
/** Items of the «⋮» menu of the modes chip: all sections on the plan, phase display. */
function modesMoreItems() {
  const click = id => () => {
    const b = $(id);
    if (b) b.click();
  };
  return [
    { n: 'Все разделы на плане', c: () => !!wsView.all, a: click('#bAllSec') },
    { n: 'Вид инженерных сетей', c: () => !!NV.on, a: click('#bNV') },
    { h: 'Показ фаз' },
    ...Object.entries(PHM).map(([k, n]) => ({ n, c: () => phaseMode() === k, a: () => setPhaseMode(k) }))
  ];
}
/** Items of the layer list under the chip: every layer, the current one ticked. */
function layerListItems() {
  return S.layers.map(L => ({ n: L.name, c: () => L.name === S.cur, a: () => layerChipPick(L.name) }));
}
/** Items of the «⋮» menu of the bottom panel: the tools of «Модель», history size, the mode strip (collapsing has its own button). */
function dockMoreItems() {
  return [
    { n: 'Инструменты «Модель»', c: () => toolsOn(), a: () => setTools(!toolsOn()) },
    ...(formNow() === 'phone' ? [{ n: 'Командная строка…', a: () => cmdDialog(true) }] : []),
    { n: 'Журнал команд: развернуть / свернуть', a: () => toggleHist() },
    { n: 'Полоска режимов', c: () => !document.documentElement.classList.contains('nostrip'), a: () => toggleStrip() }
  ];
}
/** Items of the sheet list of the collapsed bottom panel: the tabs «Модель» and the sheets, the open one ticked. */
function tabItems() {
  return [...document.querySelectorAll('#tabs [data-tab]')]
    .filter(b => b.dataset.tab !== 'new')
    .map(b => ({ n: b.textContent, c: () => b.classList.contains('on'), a: () => b.click() }))
    .concat([{ n: '+ Новый лист', a: () => newSheet() }]);
}
/** Adds a sheet through the hidden «+» tab of the tab strip (the one handler of the new sheet). */
function newSheet() {
  const n = document.querySelector('#tabs [data-tab="new"]');
  if (n) n.click();
}

/* ---------- mode strip: what does not fit goes behind «⋮» ---------- */
/** The items of the mode strip in their order (a mode with its list is one item); «⋮» and the items hidden by their owner are left out. */
function modeItems() {
  return [...$('#smodes').children].filter(e => e.id !== 'smMore' && !e.hidden);
}
/** Shows as many whole items of the mode strip as fit, the rest goes behind «⋮» (the same rule as mbarFit of the menu bar): no item is cut in the middle. */
function smodesFit() {
  const m = $('#smodes'),
    more = $('#smMore');
  if (!m || !more || !m.children) return;
  const items = modeItems();
  items.forEach(e => e.classList.remove('smoff'));
  more.hidden = true;
  if (formNow() === 'phone' || !m.clientWidth || m.scrollWidth <= m.clientWidth + 1) return;
  more.hidden = false;
  for (let i = items.length - 1; i > 0 && m.scrollWidth > m.clientWidth + 1; i--) items[i].classList.add('smoff');
}
/** Items of the «⋮» menu of the mode strip: the modes that did not fit, ticked when on; a press does what the button of the strip does. */
function modeMoreItems() {
  const out = [];
  for (const e of modeItems().filter(x => x.classList.contains('smoff')))
    for (const b of e.matches('button') ? [e] : e.querySelectorAll('button')) {
      const caret = b.classList.contains('caret');
      const fk = b.querySelector('.fk');
      const n = caret
        ? b.title || b.getAttribute('aria-label')
        : [...b.childNodes]
            .filter(t => t.nodeType === 3)
            .map(t => t.textContent)
            .join('')
            .trim();
      out.push({
        n,
        k: fk ? fk.textContent : '',
        c: () => b.classList.contains('on'),
        a: () => setTimeout(() => b.click(), 0)
      });
    }
  return out;
}

/* ---------- dock ---------- */
/** The form of the device now: phone, tablet or desk (from <html data-form>). */
function formNow() {
  return (document.documentElement.dataset && document.documentElement.dataset.form) || 'desk';
}
/**
 * Puts the row of the drawing and editing tools (`#toolsWrap`) where the device form wants it: the upper row of the status bar
 * (desk, tablet: always visible) or, on a phone where the status bar is a pop-up, the bottom panel as before («Модель» toggles it).
 */
function placeDrawRow() {
  const w = $('#toolsWrap'),
    st = $('#status'),
    main = $('#dockMain');
  if (!w || !st || !main) return;
  if (formNow() === 'phone') {
    if (w.parentNode !== main) main.insertBefore(w, $('#cmdline'));
  } else if (w.parentNode !== st) st.insertBefore(w, st.firstChild);
}
/** Collapses or expands the bottom dock; the choice is kept per device form. */
function setDock(collapsed, save = true) {
  const dock = $('#dock');
  if (!dock) return;
  const flip = () => {
    dock.classList.toggle('collapsed', collapsed);
    dock.classList.toggle('expanded', !collapsed);
  };
  // a user's choice unfolds and folds the panel smoothly; the restore at the start and at a resize just sets it
  if (save && dock.classList.contains('collapsed') !== collapsed) morphBox(dock, flip);
  else flip();
  dock.classList.remove('typing');
  const t = $('#dockTog');
  if (t) {
    const nm = collapsed ? 'Развернуть нижнюю панель' : 'Свернуть нижнюю панель';
    t.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    t.title = nm;
    t.setAttribute('aria-label', nm);
    t.textContent = collapsed ? '▴' : '▾';
  }
  if (save)
    try {
      localStorage.setItem(KEY_DOCK + formNow(), collapsed ? '1' : '0');
    } catch (_) {}
}
/** True while the common tools of «Модель» are shown in the bottom panel. */
function toolsOn() {
  const d = $('#dock');
  return !!d && d.classList.contains('tools-on');
}
/**
 * Phone: shows or hides the palette of the drawing tools (the section plaque and the strip of tools); it is hidden by default, the choice is kept.
 * @param {boolean} on true — show
 * @param {boolean} [save] keep the choice in the browser (default true)
 */
function setPalette(on, save = true) {
  document.documentElement.classList.toggle('palopen', !!on);
  const b = $('#dockPal');
  if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (save)
    try {
      localStorage.setItem(KEY_PAL, on ? '1' : '0');
    } catch (_) {}
}
/** Shows or hides the common tools of «Модель» (button «Модель» of the tab strip, item of the lists); the choice is kept. */
function setTools(on, save = true) {
  const d = $('#dock');
  if (!d) return;
  if (save && d.classList.contains('tools-on') !== on) morphBox(d, () => d.classList.toggle('tools-on', on));
  else d.classList.toggle('tools-on', on);
  const m = document.querySelector('#tabs [data-tab="m"]');
  if (m) m.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (save)
    try {
      localStorage.setItem(KEY_TOOLS, on ? '1' : '0');
    } catch (_) {}
}
/** Sets the bottom panel to the state stored for the current form (collapsed by default on a tablet and a phone). */
function dockDefault() {
  let v = null;
  try {
    v = localStorage.getItem(KEY_DOCK + formNow());
  } catch (_) {}
  setDock(v == null ? formNow() !== 'desk' : v === '1', false);
}
/** Opens the command line of the collapsed bottom panel and gives it the keyboard focus (a dialog on a phone). */
function typeInCmd() {
  if (formNow() === 'phone') return cmdDialog(true);
  const dock = $('#dock');
  if (dock && dock.classList.contains('collapsed')) dock.classList.add('typing');
  const cin = $('#cin');
  if (cin) HTMLElement.prototype.focus.call(cin);
}
/** Switches the command history between the short and the tall view. */
function toggleHist() {
  const dock = $('#dock');
  if (!dock) return;
  // the history itself grows: the command row under it stays in its place
  morphBox($('#hist'), () => dock.classList.toggle('histbig'), 0, dock);
}
/** Shows or hides the mode strip at the bottom edge and remembers the choice. */
function toggleStrip() {
  const de = document.documentElement;
  de.classList.toggle('nostrip');
  try {
    localStorage.setItem('kontur-strip', de.classList.contains('nostrip') ? '0' : '1');
  } catch (_) {}
}
/** Writes the name of the open sheet tab into the collapsed bottom panel. */
function syncDockCur() {
  const on = document.querySelector('#tabs .on');
  const c = $('#dockCur');
  if (c) c.innerHTML = `${esc(on ? on.textContent : 'Модель')}<i class="car">▾</i>`;
}

/* ---------- panel over the field ---------- */
/** Greys the controls of the panel over the field that do not apply to the current view. */
function syncFbar() {
  const bar = $('#v3bar');
  if (!bar) return;
  const st = fbarState(sceneState.viewMode);
  const off = (el, dis) => {
    if (!el) return;
    el.classList.toggle('na', dis);
    if (el.tagName === 'BUTTON') el.disabled = dis;
  };
  bar.querySelectorAll('.v3g, #v3cut, #v3cuth').forEach(b => {
    const grp = b.closest('.v3grp');
    const inShow = grp && grp.querySelector('#v3gShow');
    const inTop = grp && grp.querySelector('#v3gTop');
    const isDir = grp && !inShow && !inTop;
    off(b, isDir ? false : b.id === 'v3cut' || b.id === 'v3cuth' ? !st.cut : inTop ? !st.top : !st.show);
  });
  bar.querySelectorAll('.v3menu button[data-a]').forEach(b => {
    const a = b.dataset.a;
    if (a === 'fit') return off(b, !st.fit);
    if (['iso', 'top', 'front', 'right', 'left', 'back', 'sel'].includes(a)) off(b, !st.dirs);
  });
  bar.dataset.view = sceneState.viewMode;
}
/**
 * Puts the drop-down menus of the panel over the field under their buttons (on a phone they open as a sheet). The menu is
 * `position: fixed`, but the bar over the field is centred with `translateX(-50%)` and so becomes the containing block of its fixed
 * children: coordinates taken from the window put the menu 300 px right and 100 px down of its button. So the menu is placed, then
 * measured, and moved by the difference — whatever the containing block is.
 */
function placeV3Menus() {
  document.querySelectorAll('#v3bar .v3menu').forEach(m => {
    if (m.hidden || formNow() === 'phone') {
      m.style.position = '';
      m.style.right = '';
      return;
    }
    const b = m.previousElementSibling;
    if (!b) return;
    const r = b.getBoundingClientRect();
    m.style.right = 'auto'; // the sheet of the skin sets right: 0 too — with `left` it stretched the menu to the edge of the bar
    const want = {
      x: Math.max(8, Math.min(r.left, window.innerWidth - (m.offsetWidth || 220) - 8)),
      y: Math.round(r.bottom + 6)
    };
    m.style.position = 'fixed';
    m.style.translate = '';
    m.style.left = Math.round(want.x) + 'px';
    m.style.top = want.y + 'px';
    const g = m.getBoundingClientRect();
    if (Math.abs(g.left - want.x) > 0.5) m.style.left = Math.round(want.x + (want.x - g.left)) + 'px';
    if (Math.abs(g.top - want.y) > 0.5) m.style.top = Math.round(want.y + (want.y - g.top)) + 'px';
    menuFit(m); // not under the side panel, not past the edge of the window
  });
}
/** Builds the view switch inside the panel over the field for a phone, where the mode strip is hidden. */
function buildPhoneViews() {
  const bar = $('#v3bar');
  if (!bar || $('#fbpViews')) return;
  const d = document.createElement('div');
  d.className = 'fbp fbp-views';
  d.id = 'fbpViews';
  d.innerHTML =
    '<div class="mh">Вид</div>' +
    [
      ['plan', 'План'],
      ['split', 'План + 3D'],
      ['3d', '3D'],
      ['spec', 'Спецификация']
    ]
      .map(([v, n]) => `<button data-pv="${v}">${n}</button>`)
      .join('');
  bar.appendChild(d);
  d.onclick = ev => {
    const b = ev.target.closest('[data-pv]');
    if (!b) return;
    const t = document.querySelector(`#views [data-v="${b.dataset.pv}"]`);
    if (t) t.click();
    setViewCard(bar, false);
  };
}

/* ---------- right panel ---------- */
/** Sets the «‹» / «›» button of the right panel to the open or closed state of the panel. */
function syncSideTog() {
  const side = $('#side');
  const t = $('#sideTog');
  if (!side || !t) return;
  const open = side.classList.contains('open');
  t.textContent = open ? '›' : '‹';
  t.setAttribute('aria-expanded', open ? 'true' : 'false');
  const app = $('#app');
  if (app) app.classList.toggle('sidehide', !open);
}

/** The smallest circle of the phone card «Вид»: its own button stays whole in it, px. */
const CARD_R0 = 40;

/**
 * Phone: opens or closes the card of the bar over the field («Вид ▾») as a circle from its button (ui/reveal.js); a press on the way turns it back.
 * @param {HTMLElement} bar the bar `#v3bar`
 * @param {boolean} open true — open
 */
function setViewCard(bar, open) {
  const has = bar.classList.contains('fbopen');
  if (open ? has && !bar.__cardOff : !has || bar.__cardOff) return;
  const btn = $('#fbpBtn');
  bar.__cardOff = !open;
  if (open) bar.classList.add('fbopen');
  revealCircle(
    bar,
    btn,
    open,
    () => {
      if (!bar.__cardOff) return;
      bar.__cardOff = false;
      bar.classList.remove('fbopen');
    },
    popMs(),
    CARD_R0
  );
}

/** Wires the frame to the page. Called once by app/boot.js. */
export function initLayout() {
  if (typeof document === 'undefined' || !document.documentElement || !document.body) return;
  const de = document.documentElement;
  const bind = (sel, fn) => {
    const e = $(sel);
    if (e) e.addEventListener('click', fn);
  };
  // a press on an anchor that is open: remembered before the global handler closes the list
  document.addEventListener(
    'pointerdown',
    ev => {
      POP.downFor = null;
      const a = POP.anchor;
      if (a && ev.target.closest && a.contains(ev.target)) POP.downFor = a;
    },
    true
  );
  document.addEventListener('pointerdown', ev => {
    if (!ev.target.closest('#popmenu,#issPop,#layersPop,.chip,#dockMore,#dockCur,#smMore')) closeDropdowns();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') closeDropdowns();
  });
  // chips
  bind('#bIss', () => openIssuesPop());
  bind('#bCatMore', () => popMenu($('#bCatMore'), catalogMoreItems(), 'right'));
  bind('#stgMore', () => popMenu($('#stgMore'), stageMoreItems()));
  bind('#modesMore', () => popMenu($('#modesMore'), modesMoreItems()));
  bind('#lcMore', () => openLayersPop());
  bind('#lcName', () => popMenu($('#lcName'), layerListItems(), 'right'));
  bind('#lcSw', () => openLayersPop());
  bind('#lcEye', () => layerChipToggle('eye'));
  bind('#lcLock', () => layerChipToggle('lock'));
  // the mode name in the «Режимы» chip: what is switched on in its list
  const hp = document.querySelector('.hgrp-pop') || document.querySelector('#hModes .hpop');
  const modeName = () => {
    const on = hp && hp.querySelector('button.on');
    const v = $('#modeVal');
    if (v) v.textContent = on ? on.textContent.replace(/^[^\wА-Яа-я]+/, '').trim() : 'Обычный';
  };
  if (typeof MutationObserver !== 'undefined' && hp) {
    new MutationObserver(modeName).observe(hp, { subtree: true, childList: true, attributes: true });
    modeName();
  }
  // right panel: one toggle for every form
  const side = $('#side');
  bind('#sideTog', () => setTimeout(syncSideTog, 0));
  if (side && typeof MutationObserver !== 'undefined')
    new MutationObserver(syncSideTog).observe(side, { attributes: true, attributeFilter: ['class'] });
  syncSideTog();
  // dock
  bind('#dockTog', () => setDock(!$('#dock').classList.contains('collapsed')));
  bind('#dockMore', () => popMenu($('#dockMore'), dockMoreItems(), 'right'));
  bind('#dockCur', () => popMenu($('#dockCur'), tabItems()));
  bind('#smMore', () => popMenu($('#smMore'), modeMoreItems(), 'right'));
  const st = $('#status');
  if (st && typeof ResizeObserver !== 'undefined') new ResizeObserver(smodesFit).observe(st);
  if (st && typeof MutationObserver !== 'undefined')
    new MutationObserver(r => r.some(x => x.target.id !== 'smMore') && smodesFit()).observe($('#smodes'), {
      attributes: true,
      attributeFilter: ['hidden'],
      subtree: true
    });
  // «Модель» of the tab strip: a press on the open tab shows or hides the common tools, on another tab opens them
  const tabsEl = $('#tabs');
  if (tabsEl)
    tabsEl.addEventListener(
      'click',
      ev => {
        const m = ev.target.closest && ev.target.closest('[data-tab="m"]');
        if (m && formNow() === 'phone') setTools(m.classList.contains('on') ? !toolsOn() : true);
      },
      true
    );
  let tl = formNow() === 'phone' ? '0' : '1'; // a phone is for viewing: the one row of the bottom panel, the common tools on demand
  try {
    tl = localStorage.getItem(KEY_TOOLS) || tl;
  } catch (_) {}
  setTools(tl !== '0', false);
  placeDrawRow();
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(placeDrawRow).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-form']
    });
  initHScroll($('#tabsWrap'), '#tabs');
  initHScroll($('#toolsWrap'), '#sceneTools');
  initDrum($('#toolsWrap'), '#sceneTools');
  initMotion();
  // the palette: a column on the desk (the tool group scrolls), a strip on a phone (the strip itself scrolls)
  const tl_ = $('#tools');
  if (tl_)
    initHScroll($('#toolsHs'), () => (formNow() === 'phone' ? tl_ : tl_.querySelector('.tmain') || tl_), 'xy', tl_);
  // the row of the section tools on a phone is a drum too (the same snap, the large middle tool, the faded edges)
  if (tl_) initDrum($('#toolsHs'), '#tools', { pad: 22, el: tl_ });
  bind('#dockPal', () => setPalette(!document.documentElement.classList.contains('palopen')));
  try {
    setPalette(localStorage.getItem(KEY_PAL) === '1', false);
  } catch (_) {}
  bind('#dockKb', () => typeInCmd());
  initCmdDialog();
  bind('#histTog', () => toggleHist());
  dockDefault();
  window.addEventListener('resize', dockDefault);
  const tabs = $('#tabs');
  if (tabs && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncDockCur).observe(tabs, { subtree: true, childList: true, attributes: true });
    syncDockCur();
  }
  // typing with the dock collapsed brings the command line out; it goes away when the line is left
  document.addEventListener('keydown', ev => {
    const dock = $('#dock');
    if (!dock || !dock.classList.contains('collapsed') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key.length !== 1) return;
    const t = ev.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')) return;
    if (t && t.isContentEditable) return;
    dock.classList.add('typing');
  });
  const cin = $('#cin');
  if (cin)
    cin.addEventListener('blur', () => {
      const dock = $('#dock');
      if (dock) dock.classList.remove('typing');
    });
  if (typeof ResizeObserver !== 'undefined') {
    const dock = $('#dock');
    if (dock)
      new ResizeObserver(() => {
        const app = $('#app');
        // while the panel moves the frame takes its size at the end, once: the field is not resized at every frame
        const h = dock.__mbTo ? Math.round(dock.__mbTo.height) : dock.offsetHeight;
        if (app) app.style.setProperty('--dockH', h + 'px');
      }).observe(dock);
  }
  // panel over the field
  const bar = $('#v3bar');
  if (bar) {
    buildPhoneViews();
    bar.addEventListener(
      'click',
      ev => {
        const f = ev.target.closest('[data-a="fit"]');
        if (f && sceneState.viewMode !== '3d') zoomExtents();
        // the section «Камеры» of the menu «Вид»: the cameras of the project, read when the menu (or the sheet on a phone) opens
        if (ev.target.closest('.v3g, #fbpBtn')) camMenuFill($('#v3cams'));
        if (ev.target.closest('#fbpBtn')) setViewCard(bar, !bar.classList.contains('fbopen') || !!bar.__cardOff);
        setTimeout(placeV3Menus, 0);
      },
      true
    );
    document.addEventListener('pointerdown', ev => {
      if (!ev.target.closest('#v3bar')) setViewCard(bar, false);
    });
    const stage = $('#stage');
    if (stage && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncFbar).observe(stage, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(placeV3Menus).observe(bar, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }
    syncFbar();
  }
  try {
    if (localStorage.getItem('kontur-strip') === '0') de.classList.add('nostrip');
  } catch (_) {}
  renderLayerChip();
  void themeState;
}
