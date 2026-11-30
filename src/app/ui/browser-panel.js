import { ASSETS } from '../blocks/catalog/assets.js';
import { esc } from '../blocks/uikit/dom.js';
import { log } from '../blocks/uikit/messages.js';
import { selChanged } from '../blocks/view2d/picking.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S } from '../core/document.js';
import { $ } from '../core/env.js';
import { selAdd, selClear } from '../core/model-api.js';
import { TN, XT } from '../core/xt.js';
import { ICON, setLayerOn } from './layers-panel.js';

/**
 * ui/browser-panel.js
 *
 * Project browser panel.
 */










/* UI: project browser */
export function groupName(e) {
  if (e.type === 'inst') {
    const a = ASSETS.get(e.asset);
    if (!a) return 'Объект без геометрии';
    if (a.ifc) return a.ifc.type || a.ifc.cls.replace(/^IFC/, 'Ifc');
    return e.name || a.name;
  }
  const X = XT[e.type];
  if (X && X.group) return X.group(e);
  return TN[e.type] || e.type;
}
const openCats = new Set();
export function renderBrowser() {
  if ($('#secBrowser').hidden) return;
  const bx = $('#browser');
  const by = new Map();
  for (const e of S.ents) {
    if (!by.has(e.layer)) by.set(e.layer, new Map());
    const g = by.get(e.layer),
      k = groupName(e);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(e.id);
  }
  let h = '';
  for (const L of S.layers) {
    const g = by.get(L.name);
    if (!g) continue;
    const n = [...g.values()].reduce((s, a) => s + a.length, 0);
    const open = openCats.has(L.name);
    h += `<div class="bcat ${open ? 'open' : ''}" data-c="${esc(L.name)}"><span class="tw">▶</span><button class="ib ${L.on ? '' : 'off'}" data-eye="${esc(L.name)}" aria-label="Видимость">${ICON.eye}</button><span class="chip" style="--c:${safeCol(L.color)}">${esc(L.name)}</span><span class="cnt">${n}</span></div>`;
    if (open)
      for (const [k, ids] of [...g.entries()].sort((a, b) => b[1].length - a[1].length))
        h += `<div class="bgrp" data-ids="${ids.join(',')}" title="Выбрать все"><span>${esc(k)}</span><span class="cnt">${ids.length}</span></div>`;
  }
  bx.innerHTML = h || '<div class="empty">Проект пуст.</div>';
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initBrowserPanel() {
  $('#browser').addEventListener('click', e => {
    const eye = e.target.closest('[data-eye]');
    if (eye) {
      const L = S.layers.find(l => l.name === eye.dataset.eye);
      if (L) setLayerOn(L, !L.on);
      return;
    }
    const c = e.target.closest('.bcat');
    if (c) {
      const n = c.dataset.c;
      openCats.has(n) ? openCats.delete(n) : openCats.add(n);
      renderBrowser();
      return;
    }
    const g = e.target.closest('.bgrp');
    if (g) {
      const ids = g.dataset.ids.split(',').map(Number);
      if (!e.shiftKey) selClear();
      ids.forEach(i => selAdd(i));
      selChanged();
      log(`Выбрано: ${ids.length}`);
    }
  });
}

