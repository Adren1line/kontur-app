'use strict';
// The cabinet: login and the list of projects. Text goes in through textContent only (no markup from the server is trusted).
const $ = id => document.getElementById(id);
const api = async (method, url, body) => {
  const r = await fetch(url, { method, headers: { 'X-Kontur': '1', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || j.error || 'ошибка'), { status: r.status });
  return j;
};
const ROLE = { owner: 'владелец', editor: 'редактор', commenter: 'комментарии', viewer: 'просмотр' };
async function show() {
  try {
    const me = (await api('GET', '/api/me')).user;
    $('login').hidden = true;
    $('home').hidden = false;
    $('who').textContent = me.login;
    const list = (await api('GET', '/api/projects')).projects;
    const ul = $('projects');
    ul.textContent = '';
    for (const p of list) {
      const li = document.createElement('li');
      const d = document.createElement('div');
      d.textContent = p.name;
      const s = document.createElement('small');
      s.textContent = `${ROLE[p.role] || p.role} · версия ${p.version}` + (p.online.length ? ' · сейчас: ' + p.online.join(', ') : '');
      d.append(s);
      const a = document.createElement('a');
      a.href = '/app?project=' + encodeURIComponent(p.id);
      a.textContent = 'Открыть';
      li.append(d, a);
      ul.append(li);
    }
    if (!list.length) ul.textContent = 'Проектов пока нет.';
  } catch (e) {
    $('login').hidden = false;
    $('home').hidden = true;
  }
}
$('login').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    await api('POST', '/api/login', { login: f.get('login'), password: f.get('password') });
    $('loginErr').textContent = '';
    ev.target.reset();
    show();
  } catch (e) {
    $('loginErr').textContent = e.status === 429 ? 'Слишком много попыток, подождите.' : 'Неверный логин или пароль.';
  }
});
$('logout').addEventListener('click', async () => {
  await api('POST', '/api/logout');
  show();
});
$('create').addEventListener('submit', async ev => {
  ev.preventDefault();
  await api('POST', '/api/projects', { name: new FormData(ev.target).get('name') });
  ev.target.reset();
  show();
});
show();
