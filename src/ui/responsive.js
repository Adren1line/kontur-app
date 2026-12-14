/**
 * ui/responsive.js
 *
 * Phones, tablets and laptops with a touchpad.
 *  - The form of the device goes to <html data-form="phone|tablet|desk" data-touch="0|1">; the layout is in
 *    styles/zz-responsive.css. Phone: a compact header with the menu button, the tools in a bottom strip, the
 *    side panel as a bottom sheet («Свойства» chip when something is selected), the command line in one row
 *    with ✓ / ✕ buttons, the status toggles in a pop-up. Tablet: larger targets, the panel slides over the field.
 *    The form follows the width (phone < 768, tablet 768–1279, desktop ≥ 1280), the pointer only sets data-touch.
 *  - On a touch screen the command input does not grab the focus (no keyboard popping up on every tap);
 *    pick and snap radii are larger.
 *  - Touchpad: two fingers move the view, a pinch zooms; in 3D two fingers orbit (with Shift — pan).
 *    «Настройки → Колесо и тачпад» forces mouse or touchpad behaviour.
 */
import { commandsState, eraseSel, startCmd } from '../blocks/commands/index.js';
import { selChanged } from '../blocks/view2d/index.js';
import { V3, req3 } from '../blocks/view3d/index.js';
import { S, hideState } from '../core/document.js';
import { $, INPUT, cin } from '../core/env.js';
import { undo } from '../core/history.js';
import { selClear } from '../core/model-api.js';
import { cmdDialog, submit } from './command-line.js';
import { initHScroll } from './hscroll.js';
import { escape } from './keyboard.js';
import { menubarState, openMenu, syncBurger } from './menubar.js';
import { revealCircle } from './reveal.js';
import { saveUI, themeState } from './theme.js';
import { hideMenus } from './toolbar.js';

const RESP = { form: 'desk', touch: false, padSeen: 0, padAt: 0 };

/** Phone / tablet / desktop from the size and the pointer. */
function respDetect() {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  const coarse = matchMedia('(pointer: coarse)').matches;
  // on a touch device the screen width is trusted too: a page that overflows is zoomed out and reports a wider window
  const sw = window.screen && window.screen.width ? window.screen.width : Infinity;
  const w = coarse ? Math.min(window.innerWidth, sw) : window.innerWidth,
    h = window.innerHeight;
  const anyCoarse = matchMedia('(any-pointer: coarse)').matches;
  // docs/UI-LAYOUT.md: phone < 768, tablet 768–1279, desktop ≥ 1280 (a phone turned sideways is still a phone)
  const form = w < 768 || (coarse && Math.min(w, h) <= 520) ? 'phone' : w < 1280 ? 'tablet' : 'desk';
  RESP.form = form;
  RESP.touch = coarse || (anyCoarse && form !== 'desk');
  const de = document.documentElement;
  de.dataset.form = form;
  de.dataset.touch = RESP.touch ? '1' : '0';
  de.dataset.orient = w > h ? 'land' : 'port';
  INPUT.k = RESP.touch ? 2.2 : 1;
}

/**
 * Is this wheel event a touchpad (two fingers) and not a mouse wheel? A mouse gives whole steps along Y only;
 * a touchpad gives small and fractional deltas and almost always some X. «Настройки» can force either.
 */
export function wheelIsPad(e) {
  const m = (themeState.UI && themeState.UI.wheel) || 'auto';
  if (m === 'mouse') return false;
  if (m === 'pad') return true;
  if (e.deltaMode !== 0) return false;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (e.deltaX && !e.shiftKey) {
    RESP.padSeen++;
    RESP.padAt = now;
  }
  const dy = Math.abs(e.deltaY);
  const wheelStep = !e.deltaX && dy >= 50 && Math.abs(dy - Math.round(dy)) < 1e-6;
  if (wheelStep) return false;
  if (e.deltaX && !e.shiftKey) return true;
  // a fractional or small vertical move right after touchpad gestures — still the touchpad
  return RESP.padSeen >= 3 && (now - RESP.padAt < 4000 || dy % 1 !== 0 || dy < 12);
}

/** Two fingers on a touchpad in 3D: orbit around the target (Shift — pan). */
export function pad3(e) {
  if (!V3.cam || !V3.ctl) return;
  const cam = V3.cam,
    t = V3.ctl.target;
  const dx = e.deltaX,
    dy = e.deltaY;
  if (e.shiftKey) {
    const d = cam.position.distanceTo(t);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const k = d * 0.0012;
    const mv = right.multiplyScalar(dx * k).add(up.multiplyScalar(-dy * k));
    cam.position.add(mv);
    t.add(mv);
  } else {
    const off = cam.position.clone().sub(t);
    const r = off.length();
    let az = Math.atan2(off.y, off.x),
      el = Math.atan2(off.z, Math.hypot(off.x, off.y));
    az -= dx * 0.005;
    el = Math.max(-1.5, Math.min(1.5, el + dy * 0.005));
    cam.position.set(
      t.x + r * Math.cos(el) * Math.cos(az),
      t.y + r * Math.cos(el) * Math.sin(az),
      t.z + r * Math.sin(el)
    );
    cam.lookAt(t);
  }
  V3.ctl.update();
  req3();
}

/** Labels and aria of the folding buttons of the phone: «Дополнительно (N)» of the properties and «Проект / Агент». */
function syncAdvButtons() {
  const de = document.documentElement;
  const a = $('#bAdv');
  if (a) {
    const open = de.classList.contains('advopen');
    a.setAttribute('aria-expanded', String(open));
    const tx = a.textContent.replace(/[▾▴]\s*$/, open ? '▴' : '▾');
    if (a.textContent !== tx) a.textContent = tx; // the observer of #props watches this button too: no write when nothing changed
  }
  const m = $('#bSideMore');
  if (m) {
    const open = de.classList.contains('sidemore');
    m.setAttribute('aria-expanded', String(open));
    const tm = 'Проект / Агент ' + (open ? '▴' : '▾');
    if (m.textContent !== tm) m.textContent = tm;
  }
}
/** Wires the layout to the device. Called once by app/boot.js. */
export function initResponsive() {
  if (typeof document === 'undefined' || !document.documentElement || !document.querySelector) return;
  respDetect();
  window.addEventListener('resize', respDetect);
  setTimeout(respDetect, 400);
  window.addEventListener('orientationchange', () => setTimeout(respDetect, 120));
  // a touch screen: the page itself is never scaled or dragged by a gesture (Safari sends the pinch as gesture events); the field,
  // the 3D views and the panels handle their own gestures
  document.addEventListener(
    'gesturestart',
    e => {
      if (RESP.touch) e.preventDefault();
    },
    { passive: false }
  );
  // the command line does not take the focus by itself on a touch screen: no keyboard on every tap
  if (cin && cin.focus) {
    const f = cin.focus.bind(cin);
    cin.focus = o => {
      if (RESP.touch && document.activeElement !== cin) return;
      f(o);
    };
  }
  // phone: «Дополнительно» of the property panel (the advanced fields, rows with class `adv`) and «Проект / Агент» under the properties
  // phone: «Проверки» under the pinned 3D of a constructor window fold into one line; a tap on it opens the list
  document.addEventListener('click', ev => {
    const r = ev.target && ev.target.closest ? ev.target.closest('.bldwin .bld-bottom > .bld-row:first-child') : null;
    if (r && RESP.form === 'phone') r.parentElement.classList.toggle('open');
  });
  document.addEventListener('click', ev => {
    const t = ev.target && ev.target.closest ? ev.target.closest('#bAdv,#bSideMore') : null;
    if (!t) return;
    const de = document.documentElement;
    de.classList.toggle(t.id === 'bAdv' ? 'advopen' : 'sidemore');
    syncAdvButtons();
  });
  const side0 = $('#side');
  if (side0 && !$('#bSideMore')) {
    const m = document.createElement('div');
    m.className = 'advbar sidemorebar';
    m.innerHTML = '<button type="button" class="btn" id="bSideMore" aria-expanded="false">Проект / Агент ▾</button>';
    const st = side0.querySelector('.stabs');
    if (st) side0.insertBefore(m, st);
    else side0.appendChild(m);
  }
  new MutationObserver(syncAdvButtons).observe($('#props') || document.body, { childList: true, subtree: true });
  syncAdvButtons();
  // the menu button (the burger of index.html): a drawer on a phone, the «Файл» menu elsewhere
  const bm = $('#bMenu');
  if (!bm) return;
  const quick = document.createElement('div');
  quick.id = 'mquick';
  quick.innerHTML = [
    ['stageBtn', 'Стадия…'],
    ['cmddlg', 'Командная строка…'],
    ['bModes', 'Режимы…'],
    ['bNV', 'Сети'],
    ['bLC', 'Светорасчёт'],
    ['bAR', 'AR'],
    ['sb', 'Привязки и режимы']
  ]
    .map(([id, n]) => `<button data-q="${id}">${n}</button>`)
    .join('');
  document.body.appendChild(quick);
  /** Opens or closes the drawer of the phone: a circle grows from the burger and shrinks back into it (ui/reveal.js). */
  const setDrawer = open => {
    const de = document.documentElement;
    const has = de.classList.contains('mopen');
    if (open ? has && !de.__drawerClosing : !has || de.__drawerClosing) return;
    const parts = () => ['#mbar', '#mquick'].map(q => document.querySelector(q)).filter(Boolean);
    if (open) {
      de.__drawerClosing = false;
      parts().forEach(e => e.__rv && e.__rv.cancel());
      de.classList.add('mopen');
      parts().forEach(e => revealCircle(e, bm, true));
    } else {
      de.__drawerClosing = true;
      bm.classList.remove('open');
      const fin = () => {
        if (!de.__drawerClosing) return;
        de.__drawerClosing = false;
        de.classList.remove('mopen');
      };
      const ps = parts();
      ps.forEach((e, i) => revealCircle(e, bm, false, i === 0 ? fin : null));
      if (!ps.length) fin();
    }
  };
  const closeMenu = () => setDrawer(false);
  // the drawer of the phone: the burger follows the «mopen» class of <html>
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(syncBurger).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });
  bm.onclick = ev => {
    ev.stopPropagation();
    if (RESP.form === 'phone') {
      const de = document.documentElement;
      setDrawer(!(de.classList.contains('mopen') && !de.__drawerClosing));
    } else if (menubarState.MB_OPEN === 0) hideMenus();
    else openMenu(0, bm);
  };
  quick.onclick = ev => {
    const b = ev.target.closest('[data-q]');
    if (!b) return;
    closeMenu();
    const q = b.dataset.q;
    if (q === 'cmddlg') {
      cmdDialog(true);
      return;
    }
    if (q === 'sb') {
      document.documentElement.classList.toggle('stopen');
      return;
    }
    let t = null;
    try {
      t = q.startsWith('#') ? document.querySelector(q) : document.getElementById(q);
    } catch (_) {}
    if (t) setTimeout(() => t.click(), 0);
  };
  document.addEventListener('pointerdown', ev => {
    const de = document.documentElement;
    if (de.classList.contains('mopen') && !ev.target.closest('#mbar,#mquick,#bMenu,#mbmenu')) closeMenu();
    if (de.classList.contains('stopen') && !ev.target.closest('#status,#mquick,#ospop')) de.classList.remove('stopen');
  });
  // Esc closes the drawer of the burger (and the panel of snaps) on a phone, as it closes the drop-down menus elsewhere
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    const de = document.documentElement;
    if (de.classList.contains('mopen')) closeMenu();
    if (de.classList.contains('stopen')) de.classList.remove('stopen');
  });
  // the menu bar: a tap on an item of a submenu closes the drawer
  const mb = $('#mbmenu');
  if (mb) mb.addEventListener('click', () => setTimeout(closeMenu, 0));
  // command line: ✓ (Enter) and ✕ (Esc) for a screen without a keyboard
  const row = $('#cmdline .row');
  if (row) {
    const k = document.createElement('div');
    k.id = 'cmdKeys';
    k.innerHTML =
      '<button data-k="kb" title="Клавиатура" aria-label="Клавиатура">⌨</button><button data-k="undo" aria-label="Отменить">↶</button><button data-k="esc" aria-label="Отмена (Esc)">✕</button><button data-k="ok" class="pri" aria-label="Ввод (Enter)">✓</button>';
    row.appendChild(k);
    k.onclick = ev => {
      const b = ev.target.closest('[data-k]');
      if (!b) return;
      const a = b.dataset.k;
      if (a === 'ok') submit();
      else if (a === 'esc') escape();
      else if (a === 'undo') undo();
      else if (a === 'kb') cmdDialog(true);
    };
  }
  // the side panel as a sheet: a handle to close it, a chip to open it when something is selected
  const side = $('#side');
  if (side) {
    const h = document.createElement('button');
    h.id = 'sideHandle';
    h.setAttribute('aria-label', 'Свернуть панель');
    h.innerHTML = '<i></i>';
    side.insertBefore(h, side.firstChild);
    h.onclick = () => {
      if (!dragMoved) closeSheet();
    };
    // a dimmed backdrop: a tap on the plan around the sheet closes it
    const shade = document.createElement('div');
    shade.id = 'sheetShade';
    document.body.appendChild(shade);
    shade.addEventListener('pointerdown', e => {
      e.preventDefault();
      closeSheet();
    });
    const closeSheet = () => {
      side.classList.remove('open');
      side.style.transform = '';
      side.style.transition = '';
    };
    new MutationObserver(() =>
      document.documentElement.classList.toggle('sheetopen', side.classList.contains('open'))
    ).observe(side, { attributes: true, attributeFilter: ['class'] });
    // drag the sheet down: from the handle always, from the content when it is scrolled to the top
    let drag = null,
      dragMoved = false;
    const sheetMode = () => RESP.form === 'phone' && side.classList.contains('open');
    side.addEventListener(
      'touchstart',
      e => {
        if (!sheetMode() || e.touches.length !== 1) return;
        const onHandle = !!e.target.closest('#sideHandle');
        if (!onHandle && (side.scrollTop > 0 || e.target.closest('input,select,textarea'))) return;
        drag = { y0: e.touches[0].clientY, t0: Date.now(), dy: 0, on: false, onHandle };
        dragMoved = false;
      },
      { passive: true }
    );
    side.addEventListener(
      'touchmove',
      e => {
        if (!drag) return;
        const dy = e.touches[0].clientY - drag.y0;
        // a move up inside the content is an ordinary scroll
        if (!drag.on && !drag.onHandle && (dy < 0 || side.scrollTop > 0)) {
          drag = null;
          return;
        }
        if (!drag.on && Math.abs(dy) > 6) {
          drag.on = true;
          side.style.transition = 'none';
        }
        if (!drag.on) return;
        e.preventDefault();
        drag.dy = Math.max(0, dy);
        dragMoved = true;
        side.style.transform = `translateY(${drag.dy}px)`;
      },
      { passive: false }
    );
    const endDrag = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.on) return;
      side.style.transition = '';
      const v = d.dy / Math.max(1, Date.now() - d.t0);
      if (d.dy > Math.min(140, side.clientHeight * 0.25) || v > 0.6) closeSheet();
      else side.style.transform = '';
      setTimeout(() => (dragMoved = false), 50);
    };
    side.addEventListener('touchend', endDrag);
    side.addEventListener('touchcancel', endDrag);
  }
  watchTables();
  // the selection bar: what a finger needs for the selected objects (no Del key, no right button on a phone)
  const bar = document.createElement('div');
  bar.id = 'selBar';
  bar.hidden = true;
  const SB = [
    ['props', 'Свойства', '<path d="M4 5h12M4 10h12M4 15h8"/>'],
    [
      'move',
      'Перенести',
      '<path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"/>'
    ],
    ['copy', 'Копия', '<rect x="3" y="3" width="10" height="10"/><path d="M7 17h10V7"/>'],
    ['rotate', 'Повернуть', '<path d="M15.5 6.5A6.5 6.5 0 1 0 16.5 11"/><path d="M15.8 2.8v4h-4"/>'],
    ['del', 'Удалить', '<path d="M4 5.5h12M8 5.5V3.5h4v2M5.5 5.5l1 11h7l1-11M8.5 8.5v5.5M11.5 8.5v5.5"/>'],
    ['hide', 'Скрыть', '<rect x="4" y="5" width="12" height="10" stroke-dasharray="2.4 2"/><path d="M3 17L17 3"/>'],
    [
      'iso',
      'Изолировать',
      '<rect x="3" y="3" width="14" height="14" stroke-dasharray="2 2"/><rect x="7" y="7" width="6" height="6"/>'
    ],
    ['unhide', 'Вернуть все', '<rect x="4" y="4" width="12" height="12"/><path d="M7.5 10.5l2 2 3.5-4.5"/>'],
    ['none', 'Снять', '<path d="M5 5l10 10M15 5L5 15"/>']
  ];
  // on 390 px the first screen holds: Свойства, Перенести, Скрыть, Изолировать, Удалить, Снять; «Копия» and «Повернуть» are behind the scroll
  const ORDER = ['props', 'move', 'hide', 'iso', 'del', 'none', 'unhide', 'copy', 'rotate'];
  SB.sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  bar.innerHTML =
    '<span class="sbn"></span>' +
    SB.map(
      ([k, n, ic]) =>
        `<button data-sb="${k}" class="${k === 'del' ? 'danger' : ''}" aria-label="${n}"><svg viewBox="0 0 20 20">${ic}</svg><span>${n}</span></button>`
    ).join('');
  const host = $('#stage') || document.body;
  host.appendChild(bar);
  initHScroll(bar, '', 'x');
  bar.addEventListener('click', ev => {
    const b = ev.target.closest('[data-sb]');
    if (!b) return;
    ev.stopPropagation();
    const k = b.dataset.sb;
    if (k === 'props') {
      if (side) side.classList.add('open');
    } else if (k === 'move' || k === 'copy' || k === 'rotate') startCmd(k);
    else if (k === 'del') eraseSel();
    else if (k === 'hide') startCmd('hidesel');
    else if (k === 'iso') startCmd('hideoth');
    else if (k === 'unhide') startCmd('hideoff');
    else if (k === 'none') {
      selClear();
      selChanged();
    }
  });
  setInterval(() => {
    if (RESP.form === 'desk') {
      if (!bar.hidden) bar.hidden = true;
      return;
    }
    const n = S.sel ? S.sel.size : 0;
    const sheetOpen = side && side.classList.contains('open');
    const inSpec = !!document.querySelector('#stage.v-spec');
    // «Вернуть все» lives in the same bar and shows without a selection while something is hidden or faded
    const anyHidden = hideState.hid.size > 0 || hideState.dim.size > 0;
    const show =
      (n > 0 || anyHidden) && !commandsState.cmd && !inSpec && !(sheetOpen && RESP.form === 'phone' && n > 0);
    bar.classList.toggle('only-unhide', n === 0);
    for (const b of bar.querySelectorAll('[data-sb]')) {
      const k = b.dataset.sb;
      const vis = k === 'unhide' ? anyHidden : n > 0;
      if (b.hidden === vis) b.hidden = !vis;
    }
    const t = n > 1 ? `Выбрано: ${n}` : n ? 'Выбран объект' : '';
    const sn = bar.querySelector('.sbn');
    if (sn.textContent !== t) sn.textContent = t;
    if (bar.hidden === !!show) bar.hidden = !show;
  }, 300);
}

/**
 * Phone: the cells of dialog tables get the names of their columns (data-l), so a table can be shown as cards —
 * one card per row, «Автомат: C16», «Кабель: 3×2,5» — instead of running off the right edge.
 */
function labelTables(root) {
  for (const t of root.querySelectorAll('.modal table.mtbl, .modal table.sp')) {
    const hs = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!hs.length || t.closest('.mfx-side')) continue;
    t.classList.add('cards');
    for (const tr of t.querySelectorAll('tbody tr'))
      [...tr.children].forEach((td, i) => {
        if (!td.dataset.l && hs[i]) td.dataset.l = hs[i];
      });
  }
}
function watchTables() {
  if (typeof MutationObserver === 'undefined') return;
  let q = false;
  new MutationObserver(() => {
    if (q || RESP.form === 'desk') return;
    q = true;
    requestAnimationFrame(() => {
      q = false;
      labelTables(document);
    });
  }).observe(document.body, { childList: true, subtree: true });
}

/** «Настройки» menu: wheel behaviour. */
export function wheelModeMenu() {
  const m = () => (themeState.UI && themeState.UI.wheel) || 'auto';
  const set = v => () => {
    themeState.UI.wheel = v;
    saveUI();
  };
  return [
    { n: 'Колесо и тачпад: авто', a: set('auto'), c: () => m() === 'auto' },
    { n: 'Колесо — масштаб (мышь)', a: set('mouse'), c: () => m() === 'mouse' },
    { n: 'Тачпад: сдвиг и масштаб', k: 'два пальца, щипок', a: set('pad'), c: () => m() === 'pad' }
  ];
}
