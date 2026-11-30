import { agApiKey } from '../agent/model.js';
import {
  vaultLock,
  vaultRekey,
  vaultRestoreFiles,
  vaultSetPassword,
  vaultState,
  vaultUnlock,
  vaultVerify,
  vaultWipe,
} from '../blocks/catalog/vault.js';
import { defineTools } from '../blocks/commands/tools.js';
import { esc } from '../blocks/uikit/dom.js';
import { log } from '../blocks/uikit/messages.js';
import { openWindow } from '../blocks/uikit/window.js';
import { uiHooks } from '../core/document.js';
import { save } from '../core/history.js';

/**
 * ui/vault-ui.js
 *
 * The windows of the vault (core/vault.js): the password question at start, the password of an encrypted file,
 * «Защита паролем» — set, change or remove the project password.
 */







const VU_CSS = `#vulock{position:fixed;inset:0;z-index:9000;background:var(--bg,#f4f4f2);display:flex;align-items:center;justify-content:center;padding:16px}
#vulock .vub{width:min(380px,100%)}
#vulock .vub,#vudlg .vub,#vuask .vub{display:flex;flex-direction:column;gap:10px;font-size:13px;color:var(--fg,#222)}
#vulock h3{margin:0 0 2px;font-size:17px}
.vub input{width:100%;padding:8px 10px;font-size:14px}
.vub .vum{font-size:12px;color:var(--muted,#666);line-height:1.45}.vub .vue{font-size:12px;color:var(--danger,#c0392b);min-height:16px}
.vub .vur{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.vub .vul{background:none;border:0;padding:0;color:var(--muted,#666);text-decoration:underline;font-size:12px;cursor:pointer}
.vub label{display:flex;flex-direction:column;gap:4px}`;
const vuBound = new WeakMap();
function vuCss() {
  if (document.getElementById('vucss')) return;
  const st = document.createElement('style');
  st.id = 'vucss';
  st.textContent = VU_CSS;
  document.head.appendChild(st);
}
/** Writes everything stored again with the current key. */
async function vuResave() {
  save();
  await vaultRestoreFiles();
  const k = agApiKey();
  if (k) agApiKey(k);
}

/** After the start: a password storage of an earlier version is re-encrypted with the current PBKDF2 count (SEC-17). */
export async function vaultUpgrade() {
  try {
    if (await vaultRekey()) {
      await vuResave();
      log('Защита паролем обновлена: проект в браузере перешифрован с более стойкими параметрами');
    }
  } catch (e) {
    console.error(e);
  }
}
/** «Заблокировать»: writes the project, forgets the keys in memory and covers the program until the password is entered. */
async function vaultLockNow() {
  if (vaultState.mode !== 'pass' || !vaultState.key)
    return log('Блокировка — только когда задан пароль проекта (Защита паролем)', true);
  save();
  await new Promise(r => setTimeout(r, 700)); // the debounced save writes with the key before it is forgotten
  vaultLock();
  if (uiHooks.vaultLocked) uiHooks.vaultLocked(true); // the agent forgets its key in memory
  const opened = await vaultLockScreen();
  if (!opened) return location.reload();
  if (uiHooks.vaultLocked) await uiHooks.vaultLocked(false);
  log('Проект разблокирован');
}
/** The question at start; resolves when the storage is open (or wiped by the user). */
export function vaultLockScreen() {
  vuCss();
  return new Promise(res => {
    const el = document.createElement('div');
    el.id = 'vulock';
    el.innerHTML = `<form class="vub" autocomplete="off"><h3>Проект защищён паролем</h3>
<div class="vum">Сохранённый в этом браузере проект зашифрован. Введите пароль проекта.</div>
<input type="password" id="vulp" aria-label="Пароль проекта" placeholder="Пароль" autocomplete="current-password">
<div class="vue" id="vule" role="alert"></div>
<div class="vur"><button class="btn pri" type="submit">Открыть</button><button class="vul" type="button" id="vulf">Не помню пароль</button></div>
<div id="vulw" hidden><div class="vum">Пароль нигде не хранится, восстановить его нельзя. Можно стереть сохранённый в браузере проект и прикреплённые к нему файлы и начать заново. Файлы проекта на диске останутся как есть.</div>
<div class="vur" style="margin-top:8px"><button class="btn" type="button" id="vulx">Стереть и начать заново</button></div></div></form>`;
    document.body.appendChild(el);
    const inp = el.querySelector('#vulp'),
      err = el.querySelector('#vule');
    setTimeout(() => inp.focus(), 50);
    el.querySelector('form').addEventListener('submit', async ev => {
      ev.preventDefault();
      err.textContent = '';
      if (await vaultUnlock(inp.value)) {
        el.remove();
        res(true);
      } else {
        err.textContent = 'Пароль не подошёл';
        inp.select();
      }
    });
    el.querySelector('#vulf').addEventListener('click', () => (el.querySelector('#vulw').hidden = false));
    el.querySelector('#vulx').addEventListener('click', async () => {
      await vaultWipe();
      el.remove();
      res(false);
    });
  });
}
/** Asks the password of an encrypted file: a string, or null when cancelled. */
export function vaultAsk(again) {
  vuCss();
  return new Promise(res => {
    let fin = false;
    const done = v => {
      if (fin) return;
      fin = true;
      res(v);
      w.close();
    };
    const w = openWindow({
      id: 'vuask',
      title: 'Файл зашифрован',
      size: 's',
      over: true,
      onClose: () => done(null),
      body: `<form class="vub" autocomplete="off"><div class="vum">Введите пароль, с которым сохранён этот проект.</div>
<input type="password" aria-label="Пароль файла" placeholder="Пароль" autocomplete="off">
<div class="vue" role="alert">${again ? 'Пароль не подошёл' : ''}</div></form>`,
      footer: [
        { n: 'Открыть', pri: true, a: () => done(inp.value) },
        { n: 'Отмена', a: () => done(null) }
      ]
    });
    const m = w.el;
    const inp = m.querySelector('input');
    setTimeout(() => inp.focus(), 50);
    m.querySelector('form').addEventListener('submit', ev => {
      ev.preventDefault();
      done(inp.value);
    });
  });
}

/* ---------- «Защита паролем» ---------- */
function vuBody() {
  const st = vaultState;
  if (st.mode === 'none')
    return `<div class="vum"><b style="color:var(--fg)">Шифрование в этом окне недоступно.</b><br>${esc(st.why || '')}. Проект хранится в браузере открыто, как раньше. Откройте программу по https или в обычном (не приватном) окне.</div>`;
  const pass = st.mode === 'pass';
  return `<div class="vum"><b style="color:var(--fg)">${pass ? 'Пароль задан.' : 'Пароль не задан.'}</b><br>${
    pass
      ? 'Проект в браузере, прикреплённые файлы и ключ агента зашифрованы паролем: при запуске программа спросит его. Файлы «.kontur» сохраняются зашифрованными тем же паролем.'
      : 'Проект в браузере, прикреплённые файлы и ключ агента зашифрованы ключом этого браузера: прочитать их вне программы нельзя. Но без пароля этот ключ доступен любой странице, открытой с того же адреса сайта (того же домена и пути публикации), и тому, кто откроет программу в этом браузере, — они увидят проект и смогут воспользоваться ключом агента. Файлы «.kontur» сохраняются открытыми. Пароль закрывает и то и другое.'
  }</div>
${pass ? '<label>Текущий пароль<input type="password" id="vuo" autocomplete="current-password"></label>' : ''}
<label>${pass ? 'Новый пароль' : 'Пароль'} (не короче 8 знаков)<input type="password" id="vun" autocomplete="new-password"></label>
<label>Ещё раз<input type="password" id="vun2" autocomplete="new-password"></label>
<div class="vum">Пароль нигде не хранится. Если его забыть, зашифрованные файлы и сохранённый в браузере проект открыть будет нельзя.</div>
<div class="vue" id="vuerr" role="alert"></div>`;
}
/** Footer buttons of the «Защита паролем» window: set / change the password and, when one is set, remove it. */
function vuFoot() {
  if (vaultState.mode === 'none') return [];
  const pass = vaultState.mode === 'pass';
  return [
    ...(pass
      ? [
          { n: 'Заблокировать', data: { vu: 'lock' } },
          { n: 'Снять пароль', danger: true, data: { vu: 'off' } }
        ]
      : []),
    { n: pass ? 'Сменить пароль' : 'Задать пароль', pri: true, data: { vu: 'set' } }
  ];
}
/** Opens the «Защита паролем» window: the state of the password and the buttons to set, change or remove it. */
export function openVault() {
  vuCss();
  const w = openWindow({
    id: 'vudlg',
    title: 'Защита паролем',
    size: 's',
    body: '<div class="vub" id="vubody"></div>',
    footer: vuFoot()
  });
  const m = w.el;
  m.querySelector('#vubody').innerHTML = vuBody();
  if (vuBound.has(m)) return;
  vuBound.set(m, 1);
  m.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-vu]');
    if (!b) return;
    const a = b.dataset.vu;
    if (a === 'lock') {
      w.close();
      vaultLockNow();
      return;
    }
    const err = m.querySelector('#vuerr');
    const val = id => (m.querySelector(id) || {}).value || '';
    const fail = t => (err.textContent = t);
    fail('');
    b.disabled = true;
    try {
      if (vaultState.mode === 'pass' && !(await vaultVerify(val('#vuo')))) return fail('Текущий пароль не подошёл');
      if (a === 'off') {
        await vaultSetPassword('');
        await vuResave();
        log('Пароль снят: проект в браузере зашифрован ключом этого браузера, файлы сохраняются открытыми');
      } else {
        const p = val('#vun');
        if (p.length < 8) return fail('Пароль короче 8 знаков');
        if (p !== val('#vun2')) return fail('Пароли не совпадают');
        await vaultSetPassword(p);
        await vuResave();
        log('Пароль задан: проект в браузере и файлы «.kontur» шифруются этим паролем');
      }
      openVault();
    } catch (e) {
      fail('Не получилось: ' + ((e && e.message) || e));
    } finally {
      b.disabled = false;
    }
  });
}
defineTools({
  vaultlock: {
    command: { t: 'ЗАБЛОКИРОВАТЬ', m: () => (vaultLockNow(), null), a: ['lock', 'блокировка', 'заблокировать'] },
    title: 'Заблокировать: забыть ключ в памяти до ввода пароля проекта · ЗАБЛОКИРОВАТЬ',
    icon: '<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/><circle cx="10" cy="13" r="1"/>',
    help: 'Только при заданном пароле проекта: проект записывается, ключи забываются, программа закрывается экраном пароля.'
  },
  vault: {
    command: { t: 'ПАРОЛЬ', m: () => (openVault(), null), a: ['password', 'пароль', 'защита'] },
    title: 'Защита паролем: шифрование проекта в браузере и файлов «.kontur» · ПАРОЛЬ',
    icon: '<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
    help: 'Пароль проекта: программа спрашивает его при запуске, файлы «.kontur» сохраняются зашифрованными.'
  }
});

