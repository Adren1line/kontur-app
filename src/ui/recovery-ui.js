/**
 * ui/recovery-ui.js
 *
 * Questions about the saved project: what to do after a start that did not finish (a hang while drawing the first frame), what to do when the
 * same project is open in another tab, and the red mark of the status bar when the autosave does not work.
 */
import { saveKontur } from '../blocks/io/index.js';
import { log, openWindow } from '../blocks/uikit/index.js';
import { uiHooks } from '../core/document.js';
import { $ } from '../core/env.js';
import { fileUnsaved, fileUnsavedSince, snapshot } from '../core/history.js';
import { themeState } from './theme.js';

/** Asks a question in a window; resolves with the `v` of the pressed button (`dflt` when the window is closed). */
function choose(id, title, text, buttons, dflt) {
  return new Promise(res => {
    let fin = false;
    const done = v => {
      if (fin) return;
      fin = true;
      res(v);
      w.close();
    };
    const w = openWindow({
      id,
      title,
      size: 's',
      over: true,
      onClose: () => done(dflt),
      body: `<div class="vub"><div class="vum">${text}</div></div>`,
      footer: buttons.map((b, i) => ({ n: b.n, pri: i === 0, a: () => done(b.v) }))
    });
  });
}
/** Saves the text of a project to a file without leaving the page (a copy before the project is replaced). */
function downloadProjectCopy(js, name) {
  try {
    let body = js;
    try {
      body = JSON.stringify({ format: 'kontur-project', project: JSON.parse(js), assets: [] });
    } catch (_) {}
    const u = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    return true;
  } catch (_) {
    return false;
  }
}
/** The previous start did not reach the first frame: 'open' the last project or start 'empty' (the last project is saved to a copy file first). */
export async function crashRecoveryScreen(js) {
  const v = await choose(
    'crashask',
    'Прошлый запуск не завершился',
    'Прошлый раз Контур завис при открытии сохранённого проекта. Открыть последний проект ещё раз или начать с пустого? Если начать пустым, последний проект сохранится в файл-копию.',
    [
      { n: 'Начать пустой', v: 'empty' },
      { n: 'Открыть последний проект', v: 'open' }
    ],
    'empty'
  );
  if (v === 'empty') downloadProjectCopy(js, 'kontur-recovery.json');
  return v;
}
/** Wires the hooks of the model: the question about a second tab and the mark of a failed autosave. */
export function initRecovery() {
  uiHooks.tabConflict = async () => {
    const v = await choose(
      'tabask',
      'Проект открыт в другой вкладке',
      'Проект открыт в другой вкладке: изменения там перезапишут эти. Работать здесь — та вкладка станет только для чтения. Или сохраните копию этого проекта в файл.',
      [
        { n: 'Работать здесь', v: 'here' },
        { n: 'Сохранить копию в файл', v: 'copy' }
      ],
      'copy'
    );
    if (v === 'copy') {
      downloadProjectCopy(snapshot(), 'kontur-copy.json');
    }
    return v;
  };
  uiHooks.saveStatus = (state, text) => {
    const el = $('#savestat');
    if (!el) return;
    el.hidden = !state;
    el.textContent = state === 'fail' ? 'Не сохранено' : state === 'ro' ? 'Только чтение' : '';
    el.title = text || '';
    // a failed autosave: the warning gets a link to save the project to a file
    let a = $('#savestatFile');
    if (state === 'fail') {
      if (!a) {
        a = document.createElement('button');
        a.id = 'savestatFile';
        a.textContent = 'Сохранить в файл';
        a.style.cssText =
          'color:#c0392b;font-size:12px;background:none;border:0;text-decoration:underline;cursor:pointer;align-self:center';
        a.onclick = () => saveKontur();
        el.after(a);
      }
      a.hidden = false;
    } else if (a) a.hidden = true;
  };
  // the mark «not saved to a file» and the reminder
  const REMIND_MS = 10 * 60 * 1000;
  let lastRemind = 0;
  const mark = (dirty, late) => {
    const el = $('#filestat');
    if (!el) return;
    el.hidden = !dirty;
    el.textContent = dirty ? '● Не сохранено в файл' : '';
    el.style.textDecoration = late ? 'underline' : '';
    el.style.background = late ? 'rgba(192,57,43,.15)' : 'none';
  };
  uiHooks.fileStatus = dirty => mark(dirty, false);
  const el0 = $('#filestat');
  if (el0) el0.onclick = () => saveKontur();
  /** Every minute and when the tab gets focus: changes not saved to a file for 10 minutes — a quiet note in the log and the mark is highlighted (not oftener than once in 10 minutes). */
  const tick = () => {
    if (!fileUnsaved() || themeState.UI.fileRemind === 0) return;
    const now = Date.now();
    if (now - fileUnsavedSince() < REMIND_MS) return;
    mark(true, true);
    if (now - lastRemind < REMIND_MS) return;
    lastRemind = now;
    log(
      'Проект давно не сохранялся в файл: автосохранение держит копию только в этом браузере. «Файл → Сохранить проект…»'
    );
  };
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  setInterval(tick, 60000);
  window.addEventListener('focus', tick);
  document.addEventListener('visibilitychange', tick);
  // closing or reloading the tab with changes not saved to a file: the browser asks (the autosave still runs on pagehide)
  window.addEventListener('beforeunload', e => {
    if (!fileUnsaved()) return;
    e.preventDefault();
    e.returnValue = '';
  });
}
