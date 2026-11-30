import { openWindow } from '../blocks/uikit/window.js';
import { uiHooks } from '../core/document.js';
import { $ } from '../core/env.js';
import { snapshot } from '../core/history.js';

/**
 * ui/recovery-ui.js
 *
 * Questions about the saved project: what to do after a start that did not finish (a hang while drawing the first frame), what to do when the
 * same project is open in another tab, and the red mark of the status bar when the autosave does not work.
 */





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
  };
}

