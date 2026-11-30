import { LV, switchLevel } from '../../building/slabs/levels.js';
import { byId } from '../../building/walls/walls.js';
import { esc, escNum } from '../../uikit/dom.js';
import { openWindow } from '../../uikit/window.js';
import { dirty } from '../../view2d/render.js';
import { w2s } from '../../view2d/viewport.js';
import { arCfg } from './ar.js';
import { safeCol, safeImg } from '../../../core/doc-sanitize.js';
import { S, uiHooks, view } from '../../../core/document.js';
import { $, TFONT, ctx } from '../../../core/env.js';
import { changed, pushUndo } from '../../../core/history.js';
import { groupName } from '../../../ui/browser-panel.js';

/**
 * blocks/views/ar/ar-notes
 *
 * Заметки с объекта. Делаются в режиме AR касанием пола или объекта: дата и время, место на плане (и высота),
 * объект, текст, снимок с камеры, вид заметки и состояние. Лежат отдельно от чертежа (S.x.arNotes) и видны
 * только через меню «Заметки с объекта» — в AR (булавки в 3D) или на компьютере (список и отметки на плане,
 * пока список открыт).
 *
 * Виды: информация, проблема, вопрос, задача. Состояние у проблем и задач: новая, в работе, решена, отменена.
 */










const ARN_KIND = {
  info: ['Информация', '#0a84ff'],
  issue: ['Проблема', '#ff453a'],
  question: ['Вопрос', '#bf5af2'],
  task: ['Задача', '#ff9f0a']
};
const ARN_STATE = {
  open: 'Новая',
  progress: 'В работе',
  done: 'Решена',
  cancel: 'Отменена'
};
const hasState = k => k === 'issue' || k === 'task';
function arNotes() {
  if (!S.x.arNotes) S.x.arNotes = [];
  return S.x.arNotes;
}
const fmtDT = t => {
  try {
    return new Date(t).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (err) {
    return t;
  }
};
/** Adds a note at plan point p (mm; z — height) on the current level. */
function arNoteAdd(o) {
  const L = arNotes();
  pushUndo();
  const n = {
    id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    no: L.reduce((m, x) => Math.max(m, x.no || 0), 0) + 1,
    t: new Date().toISOString(),
    lv: LV().cur,
    p: { x: Math.round(o.p.x), y: Math.round(o.p.y) },
    z: Math.round(o.p.z || 0),
    kind: ARN_KIND[o.kind] ? o.kind : 'info',
    state: hasState(o.kind) ? o.state || 'open' : '',
    text: o.text || '',
    ent: o.ent != null ? o.ent : null,
    photo: o.photo || null,
    hist: [{ t: new Date().toISOString(), s: hasState(o.kind) ? o.state || 'open' : 'info' }]
  };
  L.push(n);
  changed();
  return n;
}
function arNoteSet(id, patch) {
  const n = arNotes().find(x => x.id === id);
  if (!n) return null;
  pushUndo();
  if (patch.state && patch.state !== n.state)
    (n.hist = n.hist || []).push({ t: new Date().toISOString(), s: patch.state });
  Object.assign(n, patch);
  if (!hasState(n.kind)) n.state = '';
  else if (!n.state) n.state = 'open';
  changed();
  return n;
}
function arNoteDel(id) {
  pushUndo();
  S.x.arNotes = arNotes().filter(x => x.id !== id);
  changed();
}
const pill = n => {
  const [kn, col] = ARN_KIND[n.kind] || ARN_KIND.info;
  return `<span class="pill" style="background:${safeCol(col, '#888888')};color:#fff">${esc(kn)}${n.state ? ' · ' + esc(ARN_STATE[n.state] || '') : ''}</span>`;
};
const FILT = { all: 'Все', open: 'Открытые', done: 'Закрытые', info: 'Информация' };
const passF = (n, f) =>
  f === 'all' ||
  (f === 'open' && hasState(n.kind) && (n.state === 'open' || n.state === 'progress')) ||
  (f === 'done' && (n.state === 'done' || n.state === 'cancel')) ||
  (f === 'info' && n.kind === 'info');

/* ---------- in AR ---------- */
let arFilter = 'all';
uiHooks.arNotesPanel = () => {
  const L = arNotes()
    .filter(n => passF(n, arFilter))
    .slice()
    .sort((a, b) => (a.t < b.t ? 1 : -1));
  let h = `<h4>Заметки с объекта <span class="muted">${arNotes().length}</span></h4><div class="row">${Object.entries(
    FILT
  )
    .map(([k, n]) => `<button class="arbtn ${arFilter === k ? 'on' : ''}" data-arnf="${k}">${n}</button>`)
    .join('')}</div>`;
  if (!L.length)
    h += arNotes().length
      ? `<p class="muted">Нет заметок по фильтру.</p>`
      : `<p class="muted">Заметок нет. Кнопка «+ Заметка» — наведите перекрестие на пол или объект.</p>`;
  for (const n of L)
    h += `<div class="arnote"><div>${pill(n)}<b>№${escNum(n.no, '')}</b> <span class="muted">${fmtDT(n.t)}</span></div><div>${esc(n.text || '—')}</div>${safeImg(n.photo) ? `<img src="${esc(safeImg(n.photo))}" alt="" style="width:100%;border-radius:8px;margin-top:6px">` : ''}${
      hasState(n.kind)
        ? `<div class="row">${Object.entries(ARN_STATE)
            .map(
              ([k, s]) =>
                `<button class="arbtn ${n.state === k ? 'on' : ''}" data-arns="${esc(n.id)}:${esc(k)}">${esc(s)}</button>`
            )
            .join('')}</div>`
        : ''
    }</div>`;
  return h;
};
let pending = null;
/** The note form of the AR panel: p — the point on the model (mm), e — the object under it, photo — the camera frame taken at the moment of the press (or null). */
uiHooks.arNoteForm = (p, e, photo) => {
  pending = { p, e, photo: photo || null };
  return `<h4>Новая заметка</h4><div class="muted">${e ? esc(groupName(e)) + ' · ' : ''}${new Date().toLocaleString('ru-RU')}</div>
<label>Вид<select data-arnk="1">${Object.entries(ARN_KIND)
    .map(([k, [n]]) => `<option value="${k}">${n}</option>`)
    .join('')}</select></label>
<label ${hasState(Object.keys(ARN_KIND)[0]) ? '' : 'hidden'}>Состояние<select data-arnst="1">${Object.entries(ARN_STATE)
    .map(([k, n]) => `<option value="${k}">${n}</option>`)
    .join('')}</select></label>
<textarea data-arnt="1" placeholder="Что увидели, что сделать"></textarea>
${photo ? `<img src="${esc(safeImg(photo) || '')}" alt="" style="width:100%;border-radius:8px;margin-top:6px"><label>Приложить снимок<input type="checkbox" data-arnp="1" checked></label>` : '<div class="muted">Кадра камеры нет: заметка без снимка</div>'}
<div class="row"><button class="arbtn on" data-arnsave="1">Сохранить</button><button class="arbtn" data-ar="close">Отмена</button></div>`;
};
/** The kind of the note changed in the form: the state is asked only for the kinds that have it (a problem, a task). */
uiHooks.arPanelChange = t => {
  if (!t.dataset || !t.dataset.arnk) return;
  const st = t.closest('.arpanel').querySelector('[data-arnst]');
  if (st) st.closest('label').hidden = !hasState(t.value);
};
uiHooks.arPanelClick = (b, show) => {
  if (b.dataset.arnf) {
    arFilter = b.dataset.arnf;
    show(uiHooks.arNotesPanel());
    return;
  }
  if (b.dataset.arns) {
    const [id, st] = b.dataset.arns.split(':');
    arNoteSet(id, { state: st });
    show(uiHooks.arNotesPanel());
    if (uiHooks.arRefreshPanel) uiHooks.arRefreshPanel();
    return;
  }
  if (b.dataset.arnsave && pending) {
    const pn = b.closest('.arpanel');
    const kind = pn.querySelector('[data-arnk]').value;
    const n = arNoteAdd({
      p: pending.p,
      kind,
      state: pn.querySelector('[data-arnst]').value,
      text: pn.querySelector('[data-arnt]').value.trim(),
      ent: pending.e ? pending.e.id : null,
      photo: pn.querySelector('[data-arnp]') && pn.querySelector('[data-arnp]').checked ? pending.photo : null
    });
    pending = null;
    if (uiHooks.arShowPanel) uiHooks.arShowPanel(null, null);
    if (uiHooks.arRefreshPanel) uiHooks.arRefreshPanel();
    if (uiHooks.arMsg) uiHooks.arMsg(`Заметка №${n.no} сохранена`);
  }
};
/** 3D pins of the notes of the current level (sprites in model coordinates). */
uiHooks.arPins = group => {
  if (!group || typeof THREE === 'undefined') return;
  while (group.children.length) {
    const c = group.children.pop();
    if (c.material && c.material.map) c.material.map.dispose();
    if (c.material) c.material.dispose();
  }
  const lv = LV().cur;
  for (const n of arNotes()) {
    if (n.lv != null && n.lv !== lv) continue;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const col = (ARN_KIND[n.kind] || ARN_KIND.info)[1];
    x.fillStyle = n.state === 'done' || n.state === 'cancel' ? '#8e8e93' : col;
    x.beginPath();
    x.arc(64, 54, 44, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.moveTo(40, 90);
    x.lineTo(88, 90);
    x.lineTo(64, 126);
    x.fill();
    x.fillStyle = '#fff';
    x.font = '700 44px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n.no), 64, 56);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    sp.center.set(0.5, 0);
    sp.scale.set(260, 260, 1);
    sp.position.set(n.p.x, n.p.y, (n.z || 0) + 40);
    sp.renderOrder = 10;
    group.add(sp);
  }
};

/* ---------- on the computer: the list and the marks on the plan ---------- */
const NV_ = { open: false, sel: null, f: 'all', win: null };
/** The text of a callout: up to 38 characters, a longer one is cut with «…». */
function calloutText(t) {
  const x = String(t || '')
    .replace(/\s+/g, ' ')
    .trim();
  return x.length > 38 ? x.slice(0, 37).trimEnd() + '…' : x;
}
/** The top-left corner of a callout bubble (width w, height 18) for the point s: the first place among the candidates that does not touch the bubbles already `placed`. */
function calloutPlace(s, w, placed) {
  const hit = (bx, by) =>
    placed.some(r => bx < r.x + r.w + 3 && bx + w + 3 > r.x && by < r.y + r.h + 3 && by + 18 + 3 > r.y);
  let first = null;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6])
    for (const side of [1, -1]) {
      const bx = side > 0 ? s.x + 26 : s.x - 26 - w,
        by = s.y - 44 + k * 21;
      if (!first) first = { bx, by };
      if (!hit(bx, by)) return { bx, by };
    }
  return first;
}
/** True when the marks of the notes are drawn on the plan: while the list is open, or always by the setting of the list window. */
const planShown = () => NV_.open || !!(S.x.ar && S.x.ar.planNotes);
uiHooks.planOverlay = () => {
  if (!planShown()) return;
  const lv = LV().cur;
  ctx.save();
  const placed = [];
  for (const n of arNotes()) {
    if (n.lv != null && n.lv !== lv) continue;
    const s = w2s(n.p);
    const col = n.state === 'done' || n.state === 'cancel' ? '#8e8e93' : (ARN_KIND[n.kind] || ARN_KIND.info)[1];
    const r = n.id === NV_.sel ? 13 : 10;
    ctx.fillStyle = col;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y - r - 6, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - 5, s.y - 9);
    ctx.lineTo(s.x + 5, s.y - 9);
    ctx.lineTo(s.x, s.y);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${n.id === NV_.sel ? 12 : 10}px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n.no), s.x, s.y - r - 6);
    // the callout: a leader line from the point to a bubble with the text; bubbles do not lie on each other
    const full = n.text || (n.ent != null && byId(n.ent) ? groupName(byId(n.ent)) : '');
    const txt = calloutText(full);
    if (txt) {
      ctx.font = `600 11px ${TFONT}`;
      const w = ctx.measureText(txt).width + 12;
      const { bx, by } = calloutPlace(s, w, placed);
      placed.push({ x: bx, y: by, w, h: 18 });
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(Math.max(bx, Math.min(bx + w, s.x)), by + 9);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.94)';
      ctx.fillRect(bx, by, w, 18);
      ctx.strokeRect(bx, by, w, 18);
      ctx.fillStyle = '#16191d';
      ctx.textAlign = 'left';
      ctx.fillText(txt, bx + 6, by + 9.5);
    }
  }
  ctx.restore();
};
function arnEsc(ev) {
  if (ev.key === 'Escape' && NV_.open) closeArNotes();
}
function openArNotes() {
  NV_.open = true;
  if (document.removeEventListener) document.removeEventListener('keydown', arnEsc);
  if (document.addEventListener) document.addEventListener('keydown', arnEsc);
  renderList();
  dirty();
}
/** Ends the notes mode: the keyboard hook, the selection and the marks on the plan (the panel hides itself). */
function arnEnd() {
  if (document.removeEventListener) document.removeEventListener('keydown', arnEsc);
  NV_.open = false;
  NV_.sel = null;
  dirty();
}
function closeArNotes() {
  const p = $('#arnDlg');
  if (p) p.hidden = true;
  arnEnd();
}
/** The notes panel: a floating window (openWindow float), built once and refilled by renderList. */
function panelWin() {
  const p = $('#arnDlg');
  if (p && NV_.win && NV_.win.el === p) {
    p.hidden = false;
    return NV_.win;
  }
  NV_.win = openWindow({
    id: 'arnDlg',
    title: 'Заметки с объекта',
    float: true,
    closeId: 'arnX',
    cls: 'arnwin',
    body: '',
    onClose: () => {
      if (NV_.open) arnEnd();
    }
  });
  return NV_.win;
}
function renderList() {
  const w = panelWin();
  const sc = w.body.scrollTop;
  const L = arNotes()
    .filter(n => passF(n, NV_.f))
    .slice()
    .sort((a, b) => (a.t < b.t ? 1 : -1));
  const pl = !!(S.x.ar && S.x.ar.planNotes);
  let h = `<label class="hint"><input type="checkbox" data-plan="1" ${pl ? 'checked' : ''}> Показывать заметки на плане всегда</label><div class="chips">${Object.entries(
    FILT
  )
    .map(([k, n]) => `<button class="chipb ${NV_.f === k ? 'on' : ''}" data-f="${k}">${n}</button>`)
    .join('')}</div>`;
  if (!L.length && arNotes().length) h += `<p class="hint">Нет заметок по фильтру.</p>`;
  else if (!L.length)
    h += `<p class="hint">Заметки делаются в режиме AR на телефоне: «+ Заметка» и касание пола или объекта. Здесь они видны списком и отметками на плане, пока список открыт.</p>`;
  for (const n of L) {
    const e = n.ent != null ? byId(n.ent) : null;
    const [kn, col] = ARN_KIND[n.kind] || ARN_KIND.info;
    h += `<div class="arnrow${n.id === NV_.sel ? ' on' : ''}" data-n="${esc(n.id)}">
<div class="arn-head"><b>№${escNum(n.no, '')}</b><span class="chip arn-chip" style="background:${safeCol(col, '#888888')}">${esc(kn)}</span><span class="hint">${fmtDT(n.t)}</span></div>
<div class="arn-text">${esc(n.text || '—')}</div>${e ? `<div class="hint">Объект: ${esc(groupName(e))}</div>` : ''}${safeImg(n.photo) ? `<img src="${esc(safeImg(n.photo))}" class="arn-photo" alt="Снимок с объекта">` : ''}
<div class="btnrow arn-btns">${
      hasState(n.kind)
        ? `<select data-st="${esc(n.id)}" aria-label="Состояние">${Object.entries(ARN_STATE)
            .map(([k, s]) => `<option value="${k}" ${n.state === k ? 'selected' : ''}>${s}</option>`)
            .join('')}</select>`
        : ''
    }<select data-k="${esc(n.id)}" aria-label="Вид">${Object.entries(ARN_KIND)
      .map(([k, [s]]) => `<option value="${k}" ${n.kind === k ? 'selected' : ''}>${s}</option>`)
      .join(
        ''
      )}</select><button class="btn" data-go="${esc(n.id)}">На плане</button><button class="btn" data-del="${esc(n.id)}">Удалить</button></div></div>`;
  }
  w.setBody(h);
  w.body.scrollTop = sc;
  const p = w.body;
  const pc = p.querySelector('[data-plan]');
  if (pc)
    pc.onchange = () => {
      arCfg().planNotes = pc.checked;
      changed();
      dirty();
    };
  p.querySelectorAll('[data-f]').forEach(
    b =>
      (b.onclick = () => {
        NV_.f = b.dataset.f;
        renderList();
      })
  );
  p.querySelectorAll('[data-st]').forEach(
    s =>
      (s.onchange = () => {
        arNoteSet(s.dataset.st, { state: s.value });
        renderList();
      })
  );
  p.querySelectorAll('[data-k]').forEach(
    s =>
      (s.onchange = () => {
        arNoteSet(s.dataset.k, { kind: s.value });
        renderList();
      })
  );
  p.querySelectorAll('[data-go]').forEach(
    b =>
      (b.onclick = () => {
        const n = arNotes().find(x => x.id === b.dataset.go);
        if (!n) return;
        if (n.lv != null && n.lv !== LV().cur) switchLevel(n.lv, true);
        NV_.sel = n.id;
        view.x = n.p.x;
        view.y = n.p.y;
        view.k = Math.max(view.k, 0.12);
        renderList();
        dirty();
      })
  );
  p.querySelectorAll('[data-del]').forEach(
    b =>
      (b.onclick = () => {
        arNoteDel(b.dataset.del);
        renderList();
        dirty();
      })
  );
}
uiHooks.openArNotes = openArNotes;

