import {
  AGS,
  agAcceptRun,
  agBuild,
  agCheckProject,
  agImages,
  agRedo,
  agRejectRun,
  agRun,
  agRuns,
  agStop,
  agUnderstand,
} from './flow.js';
import {
  AG,
  agApiKey,
  agApiKeyLoad,
  agErrText,
  agImageMax,
  agKeyForget,
  agKeyMode,
  agKeyStored,
  agVaultMode,
  agWhere,
} from './model.js';
import { agRunEnts } from './ops.js';
import { esc, escNum } from '../blocks/uikit/dom.js';
import { S, uiHooks } from '../core/document.js';
import { selectAndShow } from '../ui/side-panel.js';

/**
 * agent/panel.js
 *
 * Tab «Агент» of the right panel: task → understanding (correct it) → «Верно, строить» → progress → report with
 * «Принять» / «Переделать» / «Отклонить» for the whole run or per object. Checker-only mode without subscription.
 */







const AGP = { err: '', where: null, task: '', edit: false, key: false, keyEdit: false, imgs: [], imax: 0 };
const AG_IMG_RX = /^image\/(png|jpe?g|webp)$/;
const agUrls = new WeakMap();
const agUrl = f => {
  if (!agUrls.has(f)) agUrls.set(f, URL.createObjectURL(f));
  return agUrls.get(f);
};
/** Takes plan pictures (PNG/JPG) from a file picker, a drop or a paste. */
function agAddImages(list) {
  const fs = [...(list || [])].filter(f => f && AG_IMG_RX.test(f.type));
  if (!fs.length) return false;
  const max = AGP.imax || 5;
  AGP.imgs = AGP.imgs.concat(fs).slice(0, max);
  if (AGP.imgs.length >= max && fs.length) AGP.err = `Не больше ${max} изображений за раз.`;
  const t = document.getElementById('agTask');
  if (t) AGP.task = t.value;
  renderAgent();
  return true;
}
function agImgStrip(L, del) {
  if (!L.length) return '';
  return `<div class="ag-imgs">${L.map(
    (f, i) =>
      `<figure><img src="${agUrl(f)}" alt="${esc(f.name || 'план')}" title="${esc(f.name || '')}">${del ? `<button data-ag="imgdel" data-id="${i}" title="Убрать изображение" aria-label="Убрать изображение">✕</button>` : ''}</figure>`
  ).join('')}</div>`;
}
const AG_SRC = { dwg: 'чертёж', img: 'изображение', tz: 'ТЗ', text: 'задание', assumed: 'допущение' };
const AG_LVL = { bad: 'Ошибка', warn: 'Внимание', info: 'Подсказка' };
const agEntName = e =>
  ({ wall: 'Стена', door: 'Дверь', window: 'Окно', floorz: 'Помещение', fix: 'Прибор', dev: 'Устройство' })[e.type] ||
  e.type;

function agBox() {
  return typeof document !== 'undefined' && document.getElementById ? document.getElementById('agent') : null;
}
export function renderAgent() {
  const el = agBox();
  if (!el || el.closest('#secAgent').hidden) return;
  if (AG.mock) {
    AGP.where = 'mock';
    AGP.imax = AGP.imax || 5;
  }
  const run = AGS.run;
  const busy = ['understanding', 'building', 'checking'].includes(AGS.phase);
  let h = '';
  if (AGP.where === null)
    h += `<div class="hint ag-warn">Модель недоступна. Откройте Контур в claude.ai или укажите ключ API.</div>`;
  if (!AG.paid) h += `<div class="hint">Без подписки работает только проверка проекта.</div>`;
  if (AGP.err) h += `<div class="hint ag-err" role="alert">${esc(AGP.err)}</div>`;

  if (busy) {
    h += `<div class="ag-busy"><span class="ag-dot"></span>${esc(AGS.msg || 'Работаю…')}</div><button class="btn" data-ag="stop">Стоп</button>`;
  } else if (AGS.phase === 'confirm' && run && run.und) {
    const u = run.und;
    h += agImgStrip(agImages(run.id), false);
    h += `<div class="ag-h">Как я понял</div>${run.und.scope ? `<div class="hint">${esc(u.scope)}</div>` : ''}`;
    h += agUl(u.summary);
    if (u.assumptions.length) h += `<div class="ag-h">Принимаю без источника</div>` + agUl(u.assumptions);
    if (u.questions.length) h += `<div class="ag-h">Вопросы</div>` + agUl(u.questions);
    h += `<label class="fl">Поправки и ответы<textarea id="agCorr" rows="3" placeholder="Например: стена кухни 150 газоблок; окно 1500"></textarea></label>
      <div class="ag-row"><button class="btn pri" data-ag="build">Верно, строить</button><button class="btn" data-ag="reund" title="Учесть поправки и показать понимание заново">Уточнить</button><button class="btn" data-ag="cancel">Отмена</button></div>`;
  } else if (AGS.phase === 'review' && run) {
    h += agReport(run);
  } else {
    h += `<label class="fl">Задание<textarea id="agTask" rows="5" placeholder="Например: квартира 6×9 м, кухня-гостиная, спальня, санузел; перегородки ГКЛ 100. Можно приложить или вставить (Ctrl+V) картинку планировки">${esc(AGP.task)}</textarea></label>
      ${agImgStrip(AGP.imgs, true)}
      ${AGP.imax ? `<div class="ag-row"><button class="btn" data-ag="imgadd" title="Планировка PNG или JPG: скан, скриншот, фото, рисунок. Можно перетащить на панель или вставить Ctrl+V">+ Планировка…</button><input type="file" id="agImgIn" accept="image/png,image/jpeg,image/webp" multiple hidden></div>` : ''}
      <label class="fl ag-ck"><input type="checkbox" id="agEdit" ${AGP.edit ? 'checked' : ''}>Можно менять существующие объекты</label>
      <div class="ag-row">${AG.paid ? '<button class="btn pri" data-ag="und">Понять задание</button>' : ''}<button class="btn" data-ag="check" title="Проверяющий агент: сверить проект с заданием, приложенной планировкой и нормами (ничего не меняет)">Проверить проект</button></div>`;
  }
  h += agHistory();
  h += agKeySettings();
  el.innerHTML = h;
}
/** Settings of the model link: the API key is never put into the page — the field is empty, a stored key is shown as dots with «Заменить» / «Удалить»; where the key is kept. */
function agKeySettings() {
  const has = !!agApiKey(),
    mode = agKeyMode(),
    stored = agKeyStored();
  const where = { claude: 'Claude (claude.ai)', key: 'ключ API', mock: 'тест' }[AGP.where] || 'нет';
  const agKeyOpt = (v, t, dis) =>
    `<option value="${esc(v)}" ${mode === v ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(t)}</option>`;
  const none = agVaultMode() === 'none';
  let h = `<details class="ag-set"${AGP.key ? ' open' : ''}><summary>Настройки</summary>`;
  if (has && !AGP.keyEdit)
    h += `<div class="ag-row"><span class="hint">Ключ API ${stored ? 'сохранён' : 'введён на этот сеанс'} ●●●●</span><button class="btn" data-ag="keyedit">Заменить</button><button class="btn" data-ag="keydel">Удалить</button></div>`;
  else
    h += `<label class="fl">Ключ API Anthropic<input type="password" id="agKey" value="" autocomplete="off" placeholder="${has ? 'новый ключ' : 'sk-ant-…'}"></label>`;
  h += `<label class="fl">Хранить ключ<select id="agKeyMode">${agKeyOpt('session', 'только на время сеанса')}${agKeyOpt('browser', 'в браузере (зашифрован)', none)}${agKeyOpt('pass', 'под паролем проекта', none)}</select></label>`;
  if (none)
    h += `<div class="hint ag-warn">Шифрование в этом окне недоступно (страница открыта не по https или в приватном окне): ключ не сохраняется и живёт только до закрытия страницы.</div>`;
  else if (mode === 'pass' && agVaultMode() !== 'pass')
    h += `<div class="hint ag-warn">Пароль проекта не задан (Сервис → Защита паролем): пока его нет, ключ хранится только до закрытия страницы.</div>`;
  else if (mode === 'browser')
    h += `<div class="hint">Без пароля проекта ключ зашифрован ключом этого браузера: его может прочитать любая страница, открытая с этого же адреса сайта. Пароль проекта или режим «на время сеанса» это закрывают.</div>`;
  h += `<div class="hint">В claude.ai ключ не нужен. Связь: ${esc(where)}.</div></details>`;
  return h;
}
const agUl = L => (L && L.length ? `<ul class="ag-ul">${L.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '');

function agReport(run) {
  const ents = run.id ? agRunEnts(run.id) : [];
  const open = ents.filter(e => e._aiLayer);
  let h = `<div class="ag-h">${run.status === 'checked' ? 'Проверка проекта' : 'Предложение агента'}</div>`;
  h += agImgStrip(agImages(run.id), false);
  if (run.note) h += `<div class="hint">${esc(run.note)}</div>`;
  if (run.applied)
    h += `<div class="hint">Создано ${escNum(run.applied.created)}, изменено ${escNum(run.applied.changed)}, удалено ${escNum(run.applied.deleted)}${run.fixed ? ` · исправлено по проверке ${escNum(run.fixed)}` : ''} · кругов проверки ${escNum(run.rounds)}</div>`;
  if (run.errors && run.errors.length)
    h += `<details><summary>Не выполнено (${run.errors.length})</summary>${agUl(run.errors)}</details>`;
  h += `<div class="ag-h">Замечания проверки ${run.notes.length ? '(' + run.notes.length + ')' : '— нет'}</div>`;
  h += run.notes
    .map(
      n =>
        `<div class="ag-note ag-${esc(n.lvl)}"><b>${esc(AG_LVL[n.lvl] || '')}</b> ${esc(n.msg)}${n.id != null && S.ents.some(e => e.id === +n.id) ? ` <button data-ag="show" data-id="${+n.id}">Показать</button>` : ''}</div>`
    )
    .join('');
  if (open.length) {
    h += `<div class="ag-h">Объекты (${open.length})</div><div class="ag-objs">${open
      .slice(0, 80)
      .map(
        e =>
          `<div class="ag-obj"><button data-ag="show" data-id="${escNum(e.id)}" title="${esc((e.ai && e.ai.why) || '')}">${esc(agEntName(e))} #${escNum(e.id)}</button><span class="ag-src ag-${esc((e.ai && e.ai.src) || 'assumed')}">${esc(AG_SRC[(e.ai && e.ai.src) || 'assumed'] || '')}</span><button data-ag="acc1" data-id="${escNum(e.id)}" title="Принять объект" aria-label="Принять объект">✓</button><button data-ag="rej1" data-id="${escNum(e.id)}" title="Отклонить объект" aria-label="Отклонить объект">✕</button></div>`
      )
      .join('')}</div>`;
    h += `<label class="fl">Комментарий для переделки<textarea id="agRedoTxt" rows="2"></textarea></label>
      <div class="ag-row"><button class="btn pri" data-ag="acc">Принять</button><button class="btn" data-ag="redo">Переделать</button><button class="btn" data-ag="rej">Отклонить</button></div>`;
  } else h += `<div class="ag-row"><button class="btn" data-ag="new">Новое задание</button></div>`;
  return h;
}
function agHistory() {
  const L = agRuns().slice(-8).reverse();
  if (!L.length) return '';
  const st = {
    review: 'на проверке',
    accepted: 'принято',
    rejected: 'отклонено',
    checked: 'проверка',
    draft: 'черновик'
  };
  return `<details class="ag-hist"><summary>Прогоны (${agRuns().length})</summary>${L.map(
    r =>
      `<button data-ag="open" data-id="${esc(r.id)}" title="${esc(r.task || '')}">${esc(String(r.task || '').slice(0, 40))} · ${esc(st[r.status] || r.status)}${r.notes && r.notes.length ? ' · ' + escNum(r.notes.length) + ' зам.' : ''}</button>`
  ).join('')}</details>`;
}

async function agDo(fn) {
  AGP.err = '';
  try {
    await fn();
  } catch (e) {
    AGP.err =
      e && e.code === 'not_paid'
        ? e.message
        : e && (e.code === 'empty' || e.code === 'offtopic')
          ? e.message
          : agErrText(e);
  }
  renderAgent();
}
function agClick(ev) {
  const b = ev.target.closest('[data-ag]');
  if (!b) return;
  const a = b.dataset.ag,
    id = b.dataset.id;
  const v = s => (document.getElementById(s) || {}).value || '';
  const run = AGS.run;
  if (a === 'und') {
    AGP.task = v('agTask');
    AGP.edit = !!(document.getElementById('agEdit') || {}).checked;
    agDo(() => agUnderstand(AGP.task, { edit: AGP.edit, images: AGP.imgs }));
  } else if (a === 'reund')
    agDo(() =>
      agUnderstand(AGP.task + '\nУточнения: ' + v('agCorr'), {
        edit: AGP.edit,
        images: run ? agImages(run.id) : AGP.imgs
      })
    );
  else if (a === 'build') agDo(() => agBuild(v('agCorr')));
  else if (a === 'check') {
    AGP.task = v('agTask');
    agDo(() => agCheckProject(AGP.task, AGP.imgs));
  } else if (a === 'stop') agStop();
  else if (a === 'cancel' || a === 'new') {
    if (a === 'new') {
      AGP.imgs = [];
      AGP.task = '';
    }
    AGS.phase = 'idle';
    AGS.run = null;
    renderAgent();
  } else if (a === 'acc' && run) {
    agAcceptRun(run.id);
    renderAgent();
  } else if (a === 'rej' && run) {
    agRejectRun(run.id);
    renderAgent();
  } else if (a === 'redo' && run) agDo(() => agRedo(run.id, v('agRedoTxt')));
  else if ((a === 'acc1' || a === 'rej1') && run) {
    (a === 'acc1' ? agAcceptRun : agRejectRun)(run.id, [+id]);
    AGS.phase = agRunEnts(run.id).some(e => e._aiLayer) ? 'review' : 'idle';
    if (AGS.phase === 'idle') AGS.run = null;
    renderAgent();
  } else if (a === 'imgadd') {
    const inp = document.getElementById('agImgIn');
    if (inp) inp.click();
  } else if (a === 'imgdel') {
    AGP.task = v('agTask');
    AGP.imgs.splice(+id, 1);
    renderAgent();
  } else if (a === 'keyedit') {
    AGP.keyEdit = true;
    AGP.key = true;
    renderAgent();
    const k = document.getElementById('agKey');
    if (k) k.focus();
  } else if (a === 'keydel') {
    agApiKey('');
    AGP.keyEdit = false;
    agKeyChanged();
  } else if (a === 'show') selectAndShow(+id);
  else if (a === 'open') {
    const r = agRun(id);
    if (r) {
      AGS.run = r;
      AGS.phase = 'review';
      renderAgent();
    }
  }
}

/** After the key was given or removed: where the model is reachable now, then the panel again. */
function agKeyChanged() {
  agWhere()
    .then(w => {
      AGP.where = w;
      return agImageMax();
    })
    .then(n => {
      AGP.imax = n;
      renderAgent();
    });
}
export function initAgent() {
  // «Заблокировать» (ui/vault-ui.js): the key leaves memory while the project is locked and is read again after the password
  uiHooks.vaultLocked = locked => (locked ? agKeyForget() : agApiKeyLoad());
  const el = agBox();
  if (!el) return;
  AGS.onChange = renderAgent;
  el.addEventListener('click', agClick);
  el.addEventListener('change', ev => {
    if (ev.target.id === 'agImgIn') {
      agAddImages(ev.target.files);
      return;
    }
    if (ev.target.id === 'agKey') {
      const k = ev.target.value.trim();
      ev.target.value = '';
      if (k) agApiKey(k);
      AGP.key = true;
      AGP.keyEdit = false;
      agKeyChanged();
    }
    if (ev.target.id === 'agKeyMode') {
      agKeyMode(ev.target.value);
      AGP.key = true;
      renderAgent();
    }
  });
  // a picture dropped on the panel or pasted into the task
  el.addEventListener('dragover', ev => {
    if (ev.dataTransfer && [...ev.dataTransfer.items].some(i => i.kind === 'file')) ev.preventDefault();
  });
  el.addEventListener('drop', ev => {
    if (ev.dataTransfer && ev.dataTransfer.files.length && AGS.phase === 'idle') {
      ev.preventDefault();
      agAddImages(ev.dataTransfer.files);
    }
  });
  el.addEventListener('paste', ev => {
    const fs = ev.clipboardData ? [...ev.clipboardData.files] : [];
    if (fs.length && AGS.phase === 'idle' && agAddImages(fs)) ev.preventDefault();
  });
  agWhere()
    .then(w => {
      AGP.where = w;
      return agImageMax();
    })
    .then(n => {
      AGP.imax = n;
      renderAgent();
    });
}

