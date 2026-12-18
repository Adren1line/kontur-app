/**
 * ui/keyboard.js
 *
 * Keyboard shortcuts and mode toggles.
 */
import { flipSelWalls } from '../blocks/building/index.js';
import {
  closeFloatWindow,
  cmdContinues,
  commandsState,
  endCmd,
  eraseSel,
  getBase,
  resolveCmd,
  wantsPoint
} from '../blocks/commands/index.js';
import { DYN, deleteHoveredVertex, dynOn } from '../blocks/drafting/index.js';
import { mf3Esc } from '../blocks/plumbing/index.js';
import { log } from '../blocks/uikit/index.js';
import { cur, dirty, pickingState, renderState, selChanged } from '../blocks/view2d/index.js';
import { S, modes, pickable, uiHooks } from '../core/document.js';
import { $, cin, cv } from '../core/env.js';
import { clamp, fmt } from '../core/geom.js';
import { redo, undo } from '../core/history.js';
import { selAdd, selClear } from '../core/model-api.js';
import { commandLineState, parseNum, recall, refreshPrompt, submit } from './command-line.js';
import { clipCopy, clipHas, clipPaste, clipSelN, dupSel } from './context-menu.js';
import { OD } from './object-dialog.js';
import { updateCursor } from './pointer.js';
import { saveUI, themeState } from './theme.js';
import { hideMenus, syncModes } from './toolbar.js';

/* keyboard */
const FKEYS = { F3: 'osnap', F7: 'grid', F8: 'ortho', F9: 'snap', F10: 'polar', F11: 'otrack' };
const MODE_N = {
  osnap: 'Привязка',
  grid: 'Сетка',
  ortho: 'Орто',
  snap: 'Шаг',
  polar: 'Полярное отслеживание',
  otrack: 'Объектное отслеживание'
};
export function toggleMode(m) {
  modes[m] = !modes[m];
  if (m === 'ortho' && modes.ortho) modes.polar = false;
  if (m === 'polar' && modes.polar) modes.ortho = false;
  log(`<${MODE_N[m]} ${modes[m] ? 'вкл' : 'откл'}>`);
  syncModes();
  if (cur.in) updateCursor(cur.sx, cur.sy);
  dirty();
}
export function escape() {
  hideMenus();
  // Esc closes the array window first (it is a floating window: the focus may be anywhere)
  if (!commandsState.cmd && closeFloatWindow('arraymenu')) return;
  if (pickingState.box) {
    pickingState.box = null;
  } else if (commandsState.tmp || commandsState.ovr) {
    commandsState.tmp = null;
    commandsState.ovr = null;
    refreshPrompt();
  } else if (commandsState.cmd) {
    // a command may take the first Esc itself (the wall command: the end of the chain, the command goes on)
    if (commandsState.cmd.onEsc && commandsState.cmd.onEsc()) {
      cin.value = '';
      refreshPrompt();
      dirty();
      return;
    }
    log('*Прервано*');
    endCmd();
  } else {
    selClear();
    selChanged();
  }
  cin.value = '';
  dirty();
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initKeyboard() {
  document.addEventListener('keydown', e => {
    {
      const ms = [...document.querySelectorAll('.modal')].filter(m => !m.hidden && m.id !== 'busy');
      if (ms.length) {
        if (e.key === 'Escape') {
          if (ms.some(m => m.id === 'mepdlg') && mf3Esc()) {
            e.preventDefault();
            return;
          }
          const t = ms.find(m => m.id !== 'objdlg') || ms[0];
          t.hidden = true;
          if (t.id === 'objdlg') OD.id = null;
          cin.focus();
        }
        return;
      }
    }
    {
      const pm = $('#pipemenu');
      if (pm && !pm.hidden) {
        if (e.key === 'Escape') {
          pm.hidden = true;
          cin.focus();
        }
        return;
      }
    }
    // «Спецификация» (task sp1): the drawing panel is hidden, so its keys do nothing; only the undo / redo keys of the project work
    if (document.body.classList.contains('mode-spec')) {
      const k = e.key.toLowerCase();
      if (!((e.ctrlKey || e.metaKey) && !e.altKey && ['z', 'я', 'y', 'н'].includes(k))) return;
    }
    if (e.key === 'F12') {
      e.preventDefault();
      themeState.UI.dyn = themeState.UI.dyn === false;
      saveUI();
      syncModes();
      log(`<Динамический ввод ${themeState.UI.dyn !== false ? 'вкл' : 'откл'}>`);
      return;
    }
    if (
      e.key === 'Tab' &&
      commandsState.cmd &&
      wantsPoint() &&
      getBase() &&
      dynOn() &&
      (e.target === cin || e.target === document.body || e.target === cv)
    ) {
      e.preventDefault();
      const v = parseNum(cin.value);
      if (v != null && v > 0) {
        DYN.len = v;
        cin.value = '';
        log(`<Длина ${fmt(v)} зафиксирована — щёлкните направление или введите угол>`);
      } else if (DYN.len != null) {
        DYN.len = null;
        log('<Длина освобождена>');
      }
      dirty();
      return;
    }
    if (FKEYS[e.key]) {
      e.preventDefault();
      toggleMode(FKEYS[e.key]);
      return;
    }
    const t = e.target,
      other =
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable) &&
        t !== cin;
    if (other) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'я') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (k === 'y' || k === 'н') {
        e.preventDefault();
        redo();
        return;
      }
      if ((k === 'a' || k === 'ф') && !cin.value) {
        e.preventDefault();
        S.ents.forEach(x => pickable(x) && selAdd(x.id));
        selChanged();
        return;
      }
      if (!cin.value && !commandsState.cmd) {
        if (e.code === 'KeyC' && clipSelN()) {
          e.preventDefault();
          clipCopy(false);
          return;
        }
        if (e.code === 'KeyX' && clipSelN()) {
          e.preventDefault();
          clipCopy(true);
          return;
        }
        if (e.code === 'KeyV' && clipHas()) {
          e.preventDefault();
          clipPaste(cur.in ? cur.r.p : null);
          return;
        }
        if (e.code === 'KeyD' && clipSelN()) {
          e.preventDefault();
          dupSel();
          return;
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (uiHooks.sheetEsc && uiHooks.sheetEsc()) return;
      escape();
      return;
    }
    if (e.key === 'Delete' && !cin.value && !commandsState.cmd) {
      e.preventDefault();
      if (uiHooks.sheetDel && uiHooks.sheetDel()) return;
      // a vertex grip under the cursor: remove that vertex, not the object
      if (renderState.hoverGrip && deleteHoveredVertex(renderState.hoverGrip)) {
        renderState.hoverGrip = null;
        return;
      }
      eraseSel();
      return;
    }
    // a space in a line that is not a command yet but starts a longer name («тёплый» → «тёплый пол») is a letter
    const spaceInName =
      e.key === ' ' &&
      t === cin &&
      !commandsState.cmd &&
      cin.value.trim() &&
      !resolveCmd(cin.value) &&
      cmdContinues(cin.value);
    // the space bar with an empty line: the command may take it (the wall command flips the next segment); with no
    // command and walls selected it flips them (Revit)
    if (e.key === ' ' && !spaceInName && !cin.value.trim()) {
      if (commandsState.cmd && commandsState.cmd.onSpace) {
        if (commandsState.cmd.onSpace()) {
          e.preventDefault();
          refreshPrompt();
          dirty();
          return;
        }
      } else if (!commandsState.cmd && S.sel.size && flipSelWalls()) {
        e.preventDefault();
        dirty();
        return;
      }
    }
    if (
      e.key === 'Enter' ||
      (e.key === ' ' &&
        !spaceInName &&
        !(commandsState.cmd && commandsState.cmd.allowSpace && commandsState.cmd.allowSpace()))
    ) {
      e.preventDefault();
      submit();
      if (cur.in) updateCursor(cur.sx, cur.sy);
      return;
    }
    if (t === cin && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      if (!recall.length) return;
      commandLineState.recallI = commandLineState.recallI < 0 ? recall.length : commandLineState.recallI;
      commandLineState.recallI = clamp(commandLineState.recallI + (e.key === 'ArrowUp' ? -1 : 1), 0, recall.length);
      cin.value = recall[commandLineState.recallI] || '';
      return;
    }
    if (t !== cin && e.key.length === 1) cin.focus({ preventScroll: true });
  });
  cin.addEventListener('input', dirty);
}
