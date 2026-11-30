import { selEnts } from '../blocks/commands/commands.js';
import { esc } from '../blocks/uikit/dom.js';
import { log } from '../blocks/uikit/messages.js';
import { dirty } from '../blocks/view2d/render.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S, uiHooks } from '../core/document.js';
import { $ } from '../core/env.js';
import { changed, pushUndo } from '../core/history.js';
import { curSet, layersPush, selDel } from '../core/model-api.js';
import { lswRender } from './layer-switch.js';

/**
 * ui/layers-panel.js
 *
 * Layers panel.
 */










/* UI: layers */
export const ICON = {
  eye: '<svg viewBox="0 0 16 16"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
  lock: '<svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
  unlock:
    '<svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1"/></svg>'
};
export function renderLayers() {
  const bx = $('#layers');
  bx.innerHTML = '';
  if ($('#lswPop')) setTimeout(() => lswRender(), 0);
  const counts = new Map();
  S.ents.forEach(e => counts.set(e.layer, (counts.get(e.layer) || 0) + 1));
  for (const L of S.layers) {
    const row = document.createElement('div');
    row.className = 'lrow' + (L.name === S.cur ? ' cur' : '');
    row.title = 'Щелчок — сделать текущим (или перенести выбранное), двойной по имени — переименовать';
    row.innerHTML = `<button class="ib ${L.on ? '' : 'off'}" data-a="on" aria-label="Видимость">${ICON.eye}</button><button class="ib ${L.lock ? 'on' : ''}" data-a="lock" aria-label="Блокировка">${L.lock ? ICON.lock : ICON.unlock}</button><label class="sw" style="--c:${safeCol(L.color)}"><input type="color" data-nopal value="${safeCol(L.color)}" aria-label="Цвет слоя"></label><span class="lname">${esc(L.name)}</span><span class="cnt">${counts.get(L.name) || 0}</span>`;
    row.querySelector('[data-a=on]').onclick = ev => {
      ev.stopPropagation();
      setLayerOn(L, !L.on);
    };
    row.querySelector('[data-a=lock]').onclick = ev => {
      ev.stopPropagation();
      toggleLayerLock(L);
    };
    const ci = row.querySelector('input');
    ci.onclick = ev => ev.stopPropagation();
    ci.oninput = () => {
      L.color = ci.value;
      row.querySelector('.sw').style.setProperty('--c', ci.value);
      dirty();
    };
    ci.onchange = () => changed();
    const nm = row.querySelector('.lname');
    nm.ondblclick = ev => {
      ev.stopPropagation();
      if (L.name === '0') return;
      nm.contentEditable = 'true';
      nm.focus();
      document.getSelection().selectAllChildren(nm);
    };
    nm.onkeydown = ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        nm.blur();
      }
      if (ev.key === 'Escape') {
        nm.textContent = L.name;
        nm.blur();
      }
    };
    nm.onblur = () => {
      if (nm.contentEditable !== 'true') return;
      nm.contentEditable = 'false';
      const v = nm.textContent.trim();
      if (v && v !== L.name && !S.layers.some(l => l.name === v)) {
        pushUndo();
        S.ents.forEach(e => {
          if (e.layer === L.name) e.layer = v;
        });
        if (S.cur === L.name) curSet(v);
        L.name = v;
        changed();
      } else renderLayers();
    };
    row.onclick = () => {
      if (nm.contentEditable === 'true') return;
      if (S.sel.size) {
        pushUndo();
        selEnts().forEach(e => (e.layer = L.name));
        log(`Объекты перенесены на слой «${L.name}»`);
      } else curSet(L.name);
      changed();
    };
    bx.appendChild(row);
  }
  if (uiHooks.layerChip) uiHooks.layerChip();
}
/** Locks or unlocks a layer (one undo step); the objects of a locked layer leave the selection. */
export function toggleLayerLock(L) {
  pushUndo();
  L.lock = !L.lock;
  if (L.lock) S.ents.forEach(e => e.layer === L.name && selDel(e.id));
  changed();
}
export function setLayerOn(L, on) {
  pushUndo();
  L.on = on;
  if (!on) S.ents.forEach(e => e.layer === L.name && selDel(e.id));
  changed();
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initLayersPanel() {
  $('#bAddLayer').onclick = () => {
    let i = 1;
    while (S.layers.some(l => l.name === 'Слой ' + i)) i++;
    const pal = ['#e88f8f', '#8fd0e8', '#d6e88f', '#e8c38f', '#c08fe8', '#8fe8b7'];
    pushUndo();
    layersPush({ name: 'Слой ' + i, color: pal[i % pal.length], on: true, lock: false });
    curSet('Слой ' + i);
    changed();
  };
}

