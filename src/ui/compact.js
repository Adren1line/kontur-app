/**
 * ui/compact.js
 *
 * Compact mode of the interface: one button («Компактно» in the first row, then the small round button in the corner),
 * the key F4 and the command КОМПАКТ hide every panel of the frame and leave the whole window to the field; the same
 * again brings everything back as it was (the panels keep their own state: the right panel stays open or closed).
 * The mode is a setting of the user (themeState.UI.compact, localStorage «kontur.ui», like the theme); it is not in
 * the project S and not in the history. The CSS is under `html.compact` in styles/zzz-layout.css.
 */
import { defineTools } from '../blocks/commands/index.js';
import { log } from '../blocks/uikit/index.js';
import { dirty } from '../blocks/view2d/index.js';
import { $ } from '../core/env.js';
import { saveUI, themeState } from './theme.js';

/** True while the compact mode is on. */
function isCompact() {
  return !!themeState.UI.compact;
}
/** Puts the class and the button state in line with the setting; the field takes the free room and redraws. */
function syncCompact() {
  const on = isCompact();
  const de = document.documentElement;
  if (de && de.classList) de.classList.toggle('compact', on);
  const b = $('#bCompact');
  if (b) {
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = on ? 'Вернуть панели (F4)' : 'Компактный режим: убрать панели, оставить поле (F4)';
    b.setAttribute('aria-label', on ? 'Вернуть панели' : 'Компактный режим');
  }
}
/**
 * Turns the compact mode on or off (no argument — switches over), remembers it for the user and redraws the field.
 * Returns the new state.
 */
function setCompact(on) {
  themeState.UI.compact = on === undefined ? !themeState.UI.compact : !!on;
  if (!themeState.UI.compact) delete themeState.UI.compact;
  saveUI();
  syncCompact();
  // the field grows or shrinks with the grid: tell the canvases
  try {
    window.dispatchEvent(new Event('resize'));
  } catch (_) {}
  dirty();
  return isCompact();
}
defineTools({
  compact: {
    command: {
      t: 'КОМПАКТ',
      a: ['compact', 'компакт', 'компактный', 'поле'],
      m: () => {
        log(setCompact() ? '<Компактный режим: панели скрыты, F4 или «⤢» в углу — вернуть>' : '<Панели возвращены>');
        return null;
      }
    },
    title: 'Компактный режим интерфейса: скрыть панели и оставить поле · КОМПАКТ · F4',
    icon: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/>',
    help: 'Компактный режим: скрывает меню, строки шапки, палитру, плавающие панели, нижнюю панель и правую панель — всё окно остаётся полю. Повторное нажатие (F4, команда КОМПАКТ или кнопка в углу) возвращает прежнее состояние панелей. Режим запоминается для пользователя, как тема; на проект и историю не влияет.'
  }
});
/** Wires the button and the key F4; restores the remembered mode. Called once by app/boot.js. */
export function initCompact() {
  const b = $('#bCompact');
  if (b) b.onclick = () => setCompact();
  document.addEventListener('keydown', e => {
    if (e.key !== 'F4' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    setCompact();
  });
  syncCompact();
}
