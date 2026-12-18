/**
 * blocks/building/walls/wall-current.js
 *
 * The wall type new walls are drawn with: it follows the last type chosen anywhere — in the wall command, in its
 * right-click menu, in the properties of a wall, in the panel with nothing selected, in the wall types dialog — and
 * is remembered in the browser for new projects (it used to start with aerated concrete every time).
 */
import { S, uiHooks } from '../../../core/document.js';
import { $, cin } from '../../../core/env.js';
import { refreshPrompt } from '../../../ui/command-line.js';
import { updateProps } from '../../../ui/properties.js';
import { hideMenus, placePop } from '../../../ui/toolbar.js';
import { openWT } from '../../../ui/wall-types-dialog.js';
import { esc, log } from '../../uikit/index.js';

const WT_KEY = 'kontur.curWt';
/** Makes type id the type for drawing (and remembers it). */
export function setCurWt(id, quiet) {
  const t = S.wtypes.find(x => x.id === id);
  if (!t) return;
  S.curWt = id;
  try {
    localStorage.setItem(WT_KEY, id);
  } catch (err) {}
  if (!quiet) log('Стены рисуются типом: ' + t.name);
}
/** The remembered type, if this project has it. */
function lastWt() {
  try {
    const id = localStorage.getItem(WT_KEY);
    return id && S.wtypes.some(t => t.id === id) ? id : null;
  } catch (err) {
    return null;
  }
}
/**
 * Quick list of wall types at a screen point (the [Тип] option of the wall command, «Другой тип…» of its bar).
 * @param {number} x screen x
 * @param {number} y screen y
 * @param {boolean} [below] the list opens down from the point (the bar over the plan); otherwise up from it
 */
export function wtQuickMenu(x, y, below) {
  const m = $('#flymenu');
  if (!m) return openWT(S.curWt);
  m.classList.remove('grpm');
  const items = S.wtypes.map(t => [`${t.id === S.curWt ? '● ' : '○ '}${t.name}`, () => setCurWt(t.id)]);
  items.push(['Все типы стен, создать свой…', () => openWT(S.curWt)]);
  m.innerHTML =
    `<div class="mh">Тип стены для рисования</div>` +
    items.map(([n], i) => `<button data-i="${i}">${esc(n)}</button>`).join('');
  m.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    m.hidden = true;
    items[+b.dataset.i][1]();
    refreshPrompt();
    updateProps();
    cin.focus({ preventScroll: true });
  };
  hideMenus();
  m.hidden = false;
  placePop(m, x, below ? y : y - m.offsetHeight - 8);
}
uiHooks.lastWt = lastWt;
// a fresh project (nothing restored): the remembered type
if (typeof setTimeout !== 'undefined')
  setTimeout(() => {
    const l = lastWt();
    if (l && S.curWt === 'wt_gb' && !S.ents.some(e => e.type === 'wall')) S.curWt = l;
  }, 0);
