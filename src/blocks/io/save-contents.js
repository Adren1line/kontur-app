/**
 * io/save-contents.js
 *
 * What goes into a project file beyond what is seen on the plan (SEC-13): before «Сохранить проект…» and «Экспорт проекта
 * в JSON…» a window lists it — AR notes with photos, geolocation, agent runs, attached files, hidden layers, the stamp
 * fields, whether the file is encrypted — with the option «Без служебных данных» (no agent runs, note photos, geolocation
 * and attached files in the file).
 */
import { S, uiHooks } from '../../core/document.js';
import { snapshot } from '../../core/history.js';
import { esc, openWindow } from '../uikit/index.js';

/** What of the current project goes into a file: counts for the list of the save window. */
function saveContents() {
  const x = S.x || {};
  const notes = Array.isArray(x.arNotes) ? x.arNotes : [];
  let files = 0;
  const eachEnts = fn => {
    S.ents.forEach(fn);
    const lv = x.lv && x.lv.ents;
    if (lv) for (const k of Object.keys(lv)) (lv[k] || []).forEach(fn);
  };
  eachEnts(e => (files += ((e.meta && e.meta.files) || []).length));
  const fields = (x.proj && x.proj.tpl && x.proj.tpl.fields) || {};
  return {
    notes: notes.length,
    photos: notes.filter(n => n && n.photo).length,
    geo: !!(x.ar && x.ar.geo && (x.ar.geo.lat || x.ar.geo.lon)),
    runs: Array.isArray(x.agRuns) ? x.agRuns.length : 0,
    files,
    hidden: (S.layers || []).filter(l => l && l.on === false).length,
    stamp: Object.values(fields).filter(v => v && String(v).trim()).length
  };
}
/** The project JSON for a file; lean — without the service data: agent runs, AR note photos, geolocation, attached files. */
export function saveSnapshot(lean) {
  let js = snapshot();
  // pictures of the sheets that no item uses stay out of the file (the live project keeps them for the undo)
  if (js.includes('"pics"') || js.includes('"files"') || js.includes('"help"')) {
    const o0 = JSON.parse(js);
    if (uiHooks.docPrune && uiHooks.docPrune(o0.x, o0.ents)) js = JSON.stringify(o0);
  }
  if (!lean) return js;
  const o = JSON.parse(js);
  const x = o.x || {};
  delete x.agRuns;
  if (Array.isArray(x.arNotes)) for (const n of x.arNotes) if (n) n.photo = null;
  if (x.ar) delete x.ar.geo;
  const strip = e => {
    if (e && e.meta && e.meta.files) e.meta.files = [];
    if (e && e.ai) delete e.ai;
  };
  (o.ents || []).forEach(strip);
  if (x.lv && x.lv.ents) for (const k of Object.keys(x.lv.ents)) (x.lv.ents[k] || []).forEach(strip);
  return JSON.stringify(o);
}
/**
 * Asks before a project is written to a file: lists what goes in (saveContents) and offers «Без служебных данных».
 * enc — the file will be encrypted with the project password. Resolves { lean } or null when cancelled.
 */
export function saveAsk(what, enc) {
  const c = saveContents();
  const rows = [
    c.notes ? `заметок AR: ${c.notes}${c.photos ? `, из них с фото: ${c.photos}` : ''}` : '',
    c.geo ? 'геопривязка проекта (широта и долгота)' : '',
    c.runs ? `прогонов агента: ${c.runs} (задания, замечания)` : '',
    c.files ? `вложений к объектам: ${c.files}` : '',
    c.hidden ? `скрытых слоёв: ${c.hidden}` : '',
    c.stamp ? `заполненных полей штампа: ${c.stamp}` : ''
  ].filter(Boolean);
  return new Promise(res => {
    let fin = false;
    const done = v => {
      if (fin) return;
      fin = true;
      res(v);
      w.close();
    };
    const w = openWindow({
      id: 'saveAsk',
      title: esc(what),
      size: 's',
      over: true,
      onClose: () => done(null),
      body: `<div class="hint">В файл войдут чертёж и модель проекта${rows.length ? ', а также:' : '.'}</div>${rows.length ? `<ul class="hint">${rows.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
<label class="fl"><input type="checkbox" id="saveLean"> Без служебных данных (без прогонов агента, фото заметок, геопривязки и вложений)</label>
<div class="hint">${enc ? 'Файл будет зашифрован паролем проекта.' : 'Файл не зашифрован: его прочитает любой, кому он попадёт.'}</div>`,
      footer: [
        { n: 'Сохранить', pri: true, a: () => done({ lean: !!(w.el.querySelector('#saveLean') || {}).checked }) },
        { n: 'Отмена', a: () => done(null) }
      ]
    });
  });
}
