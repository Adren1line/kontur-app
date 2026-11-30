import { ASSETS, idb } from '../blocks/catalog/assets.js';
import { startCmd } from '../blocks/commands/commands.js';
import { mkNote } from '../blocks/commands/element-commands.js';
import { esc } from '../blocks/uikit/dom.js';
import { metaOf, openGroups } from '../blocks/uikit/forms.js';
import { log } from '../blocks/uikit/messages.js';
import { uid } from '../core/document.js';
import { $, cin } from '../core/env.js';
import { changed, pushUndo } from '../core/history.js';

/**
 * ui/forms.js
 *
 * Generic property forms bound to paths in an element; notes and attached data.
 */







export function metaPanel(e) {
  const m = e.meta || { note: '', data: [], files: [] };
  const n = (m.data || []).length + (m.files || []).length + (m.note ? 1 : 0);
  return `<details class="cfg meta" data-g="Заметка и данные" ${openGroups.has('Заметка и данные') ? 'open' : ''}><summary>Заметка и данные${n ? `<span class="tg">${n}</span>` : ''}</summary>
  <textarea id="mNote" rows="3" placeholder="Заметка к элементу: что важно на объекте, кому передать, ссылки…">${esc(m.note || '')}</textarea>
  <div class="kv" id="mKV">${(m.data || []).map(([k, v], i) => `<input data-mk="${i}" value="${esc(k)}" aria-label="Поле" placeholder="Поле"><input data-mv="${i}" value="${esc(v)}" aria-label="Значение" placeholder="Значение"><button data-mx="${i}" aria-label="Удалить поле">×</button>`).join('')}</div>
  ${(m.files || []).length ? `<div class="files">${m.files.map((f, i) => `<div class="frow"><a href="#" data-fo="${esc(f.id)}">${esc(f.name)}</a><span class="cnt">${f.size ? Math.max(1, Math.round(f.size / 1024)) + ' КБ' : ''}</span><button data-fx="${i}" aria-label="Открепить">×</button></div>`).join('')}</div>` : ''}
  <div class="btnrow"><button class="btn" id="mAdd">+ Поле</button><button class="btn" id="mFile">Прикрепить файл…</button><button class="btn" id="mTag" title="Выноска с этой заметкой на плане">Выноска на плане</button></div></details>`;
}
export function bindMeta(el, e) {
  const nt = el.querySelector('#mNote');
  if (!nt) return;
  nt.onchange = () => {
    pushUndo();
    metaOf(e).note = nt.value;
    changed();
  };
  const rebuild = () => {
    const ks = el.querySelectorAll('[data-mk]'),
      vs = el.querySelectorAll('[data-mv]');
    const d = [];
    ks.forEach((k, i) => {
      if (k.value.trim() || vs[i].value.trim()) d.push([k.value.trim(), vs[i].value]);
    });
    pushUndo();
    metaOf(e).data = d;
    changed();
  };
  el.querySelectorAll('[data-mk],[data-mv]').forEach(i => (i.onchange = rebuild));
  el.querySelectorAll('[data-mx]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        metaOf(e).data.splice(+b.dataset.mx, 1);
        changed();
      })
  );
  el.querySelector('#mAdd').onclick = () => {
    pushUndo();
    metaOf(e).data.push(['', '']);
    openGroups.add('Заметка и данные');
    changed();
  };
  el.querySelector('#mFile').onclick = () => {
    const fi = $('#metaIn');
    fi.onchange = async () => {
      const f = fi.files[0];
      fi.value = '';
      if (!f) return;
      if (f.size > 8 * 1024 * 1024) {
        log('Файл больше 8 МБ — прикрепите ссылку в поле данных', true);
        return;
      }
      const url = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(f);
      });
      const id = 'f_' + uid();
      const rec = { id, kind: 'file', name: f.name, mime: f.type, size: f.size, data: url, created: Date.now() };
      ASSETS.set(id, rec);
      await idb.put('assets', rec);
      pushUndo();
      metaOf(e).files.push({ id, name: f.name, size: f.size });
      openGroups.add('Заметка и данные');
      changed();
      log('Файл прикреплён: ' + f.name);
    };
    fi.click();
  };
  el.querySelectorAll('[data-fo]').forEach(
    a =>
      (a.onclick = ev => {
        ev.preventDefault();
        const r = ASSETS.get(a.dataset.fo);
        if (!r) {
          log('Файл не найден в этом браузере', true);
          return;
        }
        const href = typeof r.data === 'string' ? r.data.trim() : '';
        if (!/^data:/i.test(href)) {
          log('Файл повреждён или небезопасен', true);
          return;
        }
        const l = document.createElement('a');
        l.href = href;
        l.download = r.name;
        document.body.appendChild(l);
        l.click();
        l.remove();
      })
  );
  el.querySelectorAll('[data-fx]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        metaOf(e).files.splice(+b.dataset.fx, 1);
        changed();
      })
  );
  el.querySelector('#mTag').onclick = () => {
    startCmd('note', mkNote(e));
    cin.focus({ preventScroll: true });
  };
}

