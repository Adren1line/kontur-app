import { esc, escNum } from '../uikit/dom.js';
import { openWindow } from '../uikit/window.js';
import { dirty } from '../view2d/render.js';
import { proj } from './sheet-model.js';
import { changed, pushUndo } from '../../core/history.js';

/**
 * blocks/views/stamp-editor
 *
 * User-made title block (штамп): a set of cells {x, y, w, h, t, sz, al, b, lw} in millimetres from the lower-left
 * corner of the stamp, with field tokens in the text ({шифр}, {объект}, {лист}, {листов}, {масштаб}… and own fields).
 * Presets to start from (ГОСТ Р 21.101 form 3, studio band, empty), the editor dialog with a live preview: click
 * a cell to select, edit position, size, text, font size, alignment, weight and border; add, duplicate, split, delete.
 */





/** Field tokens → values (sheet context). */
const STAMP_TOK = [
  ['шифр', 'Обозначение (шифр)'],
  ['объект', 'Наименование объекта'],
  ['адрес', 'Адрес'],
  ['стадия', 'Стадия'],
  ['организация', 'Организация'],
  ['разработал', 'Разработал'],
  ['проверил', 'Проверил'],
  ['нконтроль', 'Н. контроль'],
  ['гип', 'ГИП'],
  ['дата', 'Дата'],
  ['название', 'Название листа'],
  ['лист', 'Номер листа'],
  ['листов', 'Всего листов'],
  ['масштаб', 'Масштабы на листе']
];
export function stampText(t, ctx) {
  const F = proj().tpl.fields || {};
  const ex = Object.fromEntries((proj().tpl.extra || []).map(([k, v]) => [String(k).toLowerCase(), v]));
  const map = {
    шифр: F.code,
    объект: F.object,
    адрес: F.address,
    стадия: F.stage,
    организация: F.org,
    разработал: F.dev,
    проверил: F.chk,
    нконтроль: F.nk,
    гип: F.gip,
    дата: F.date,
    название: ctx.name,
    лист: ctx.no,
    листов: ctx.tot,
    масштаб: ctx.scale
  };
  return String(t || '').replace(/\{([^}]+)\}/g, (m, k) => {
    const key = k.trim().toLowerCase();
    if (key in map) return map[key] ?? '';
    if (key in ex) return ex[key] ?? '';
    return m;
  });
}
const SC_ = (x, y, w, h, t = '', sz = 2.5, al = 'c', b = false, lw = 0.5) => ({ x, y, w, h, t, sz, al, b, lw });
function stampPreset(k) {
  if (k === 'empty') return { w: 185, h: 30, cells: [SC_(0, 0, 185, 30, '{название}', 3.5, 'c', false, 0.7)] };
  if (k === 'studio')
    return {
      w: 180,
      h: 20,
      cells: [
        SC_(0, 0, 50, 20, '{организация}', 3.5, 'c', true, 0.5),
        SC_(50, 10, 75, 10, '{объект}', 3),
        SC_(50, 0, 75, 10, '{название}', 3.5, 'c', true),
        SC_(125, 10, 25, 10, 'Масштаб', 2),
        SC_(125, 0, 25, 10, '{масштаб}', 2.8),
        SC_(150, 10, 30, 10, '{стадия} · {дата}', 2),
        SC_(150, 0, 30, 10, 'Лист {лист} из {листов}', 2.8)
      ]
    };
  // ГОСТ Р 21.101 form 3
  const cells = [];
  const cw = [10, 10, 10, 10, 15, 10],
    cx = [0, 10, 20, 30, 40, 55];
  for (const y of [40, 45, 50]) cw.forEach((w, i) => cells.push(SC_(cx[i], y, w, 5, '', 2, 'c', false, 0.25)));
  ['Изм.', 'Кол.уч', 'Лист', '№док.', 'Подп.', 'Дата'].forEach((n, i) =>
    cells.push(SC_(cx[i], 35, cw[i], 5, n, 2, 'c', false, 0.5))
  );
  const roles = [
    ['', ''],
    ['Разраб.', '{разработал}'],
    ['Пров.', '{проверил}'],
    ['', ''],
    ['Н. контр.', '{нконтроль}'],
    ['ГИП', '{гип}'],
    ['', '']
  ];
  roles.forEach(([n, v], i) => {
    const y = 30 - i * 5;
    cells.push(
      SC_(0, y, 20, 5, n, 2, 'l', false, 0.25),
      SC_(20, y, 20, 5, v, 2, 'l', false, 0.25),
      SC_(40, y, 15, 5, '', 2, 'c', false, 0.25),
      SC_(55, y, 10, 5, v ? '{дата}' : '', 1.8, 'c', false, 0.25)
    );
  });
  cells.push(
    SC_(65, 40, 120, 15, '{шифр}', 5, 'c', false, 0.7),
    SC_(65, 25, 120, 15, '{объект}\n{адрес}', 3, 'c', false, 0.7),
    SC_(65, 0, 70, 25, '{название}\n{масштаб}', 3, 'c', false, 0.7),
    SC_(135, 20, 15, 5, 'Стадия', 2, 'c', false, 0.5),
    SC_(150, 20, 15, 5, 'Лист', 2, 'c', false, 0.5),
    SC_(165, 20, 20, 5, 'Листов', 2, 'c', false, 0.5),
    SC_(135, 10, 15, 10, '{стадия}', 3.5, 'c', false, 0.7),
    SC_(150, 10, 15, 10, '{лист}', 3.5, 'c', false, 0.7),
    SC_(165, 10, 20, 10, '{листов}', 3.5, 'c', false, 0.7),
    SC_(135, 0, 50, 10, '{организация}', 3, 'c', false, 0.7)
  );
  return { w: 185, h: 55, cells };
}
export function customStamp() {
  const T = proj().tpl;
  if (!T.custom || !T.custom.cells) T.custom = stampPreset('gost3');
  return T.custom;
}

/* ---------- SVG preview (also used for the sheet export check) ---------- */
function stampSvg(st, sel, ctxv) {
  const k = 3;
  let h = '';
  st.cells.forEach((c, i) => {
    const x = c.x * k,
      y = (st.h - c.y - c.h) * k;
    if (+c.lw)
      h += `<rect x="${x}" y="${y}" width="${c.w * k}" height="${c.h * k}" fill="none" stroke="#111" stroke-width="${Math.max(0.6, c.lw * k)}"/>`;
    const lines = stampText(c.t, ctxv).split('\n');
    const fs = c.sz * k;
    const tx = c.al === 'l' ? x + 1.2 * k : c.al === 'r' ? x + c.w * k - 1.2 * k : x + (c.w * k) / 2;
    const anc = c.al === 'l' ? 'start' : c.al === 'r' ? 'end' : 'middle';
    lines.forEach((ln, j) => {
      const ty = y + (c.h * k) / 2 + (j - (lines.length - 1) / 2) * fs * 1.15 + fs * 0.35;
      h += `<text x="${tx}" y="${ty}" font-size="${fs}" text-anchor="${anc}" font-family="Arial Narrow, Arial, sans-serif" ${c.b ? 'font-weight="bold"' : ''}>${esc(ln)}</text>`;
    });
    h += `<rect data-sc="${i}" x="${x}" y="${y}" width="${c.w * k}" height="${c.h * k}" fill="${i === sel ? 'rgba(47,125,225,.18)' : 'transparent'}" stroke="${i === sel ? '#2f7de1' : 'none'}" stroke-width="1.5" style="cursor:pointer"/>`;
  });
  return `<svg viewBox="-6 -6 ${st.w * k + 12} ${st.h * k + 12}" style="width:100%;max-height:340px;background:#fff;border-radius:6px" role="img" aria-label="Штамп">${h}</svg>`;
}
let SEL = -1;
export function openStampEditor() {
  const T = proj().tpl;
  const st = customStamp();
  const c = st.cells[SEL];
  const ctxv = { name: 'План этажа', no: 2, tot: 8, scale: '1:50' };
  const num = (k, n, v, step = '0.5') =>
    `<label class="fl">${esc(n)}<input type="number" step="${step}" data-sk="${k}" value="${escNum(v, '')}"></label>`;
  const win = openWindow({
    id: 'stampDlg',
    title: 'Свой штамп',
    sub: 'щелчок по ячейке — выбрать',
    size: 'l',
    over: true,
    closeId: 'stX',
    body: `<div class="stwin-main"><div id="stPrev">${stampSvg(st, SEL, ctxv)}</div>
      <div class="btnrow"><button class="btn" data-sa="add">+ Ячейка</button><button class="btn" data-sa="dup" ${c ? '' : 'disabled'}>Дублировать</button><button class="btn" data-sa="splitw" ${c ? '' : 'disabled'}>Разделить по ширине</button><button class="btn" data-sa="splith" ${c ? '' : 'disabled'}>Разделить по высоте</button><button class="btn" data-sa="del" ${c ? '' : 'disabled'}>Удалить</button></div>
      <div class="btnrow"><select id="stPre" aria-label="Начать с"><option value="">Начать с шаблона…</option><option value="gost3">ГОСТ Р 21.101, форма 3</option><option value="studio">Студийная полоса</option><option value="empty">Пустой</option></select>
      <label class="fl fx"><input type="checkbox" id="stUse" ${T.stamp === 'custom' ? 'checked' : ''}> использовать на листах</label></div>
      <p class="hint">Поля в тексте: ${STAMP_TOK.map(([k, n]) => `<code title="${esc(n)}">{${k}}</code>`).join(' ')} и свои поля ниже. Перенос строки — Enter в тексте ячейки.</p></div>`,
    right: `<div class="stwin-side"><div class="sech">Штамп</div>
      <div class="shrow2">${num('w', 'Ширина, мм', st.w)}${num('h', 'Высота, мм', st.h)}</div>
      <div class="sech">Ячейка ${c ? '#' + (SEL + 1) : '— не выбрана'}</div>
      ${
        c
          ? `<div class="shrow2">${num('c.x', 'X', c.x)}${num('c.y', 'Y', c.y)}</div><div class="shrow2">${num('c.w', 'Ширина', c.w)}${num('c.h', 'Высота', c.h)}</div>
      <label class="fl">Текст<textarea data-sk="c.t" rows="3">${esc(c.t)}</textarea></label>
      <div class="shrow2">${num('c.sz', 'Шрифт, мм', c.sz)}<label class="fl">Выравнивание<select data-sk="c.al">${[
        ['l', 'влево'],
        ['c', 'по центру'],
        ['r', 'вправо']
      ]
        .map(([k, n]) => `<option value="${k}" ${c.al === k ? 'selected' : ''}>${n}</option>`)
        .join('')}</select></label></div>
      <div class="shrow2"><label class="fl">Рамка<select data-sk="c.lw">${[
        [0, 'нет'],
        [0.25, 'тонкая 0,25'],
        [0.5, 'средняя 0,5'],
        [0.7, 'основная 0,7']
      ]
        .map(([k, n]) => `<option value="${k}" ${+c.lw === k ? 'selected' : ''}>${n}</option>`)
        .join(
          ''
        )}</select></label><label class="fl fx"><input type="checkbox" data-sk="c.b" ${c.b ? 'checked' : ''}> жирный</label></div>`
          : '<p class="hint">Выберите ячейку на эскизе.</p>'
      }
      <div class="sech">Свои поля</div>
      <div class="kv">${(T.extra || []).map(([k, v], i) => `<input data-fk="${i}" value="${esc(k)}" placeholder="Поле" aria-label="Поле"><input data-fv="${i}" value="${esc(v)}" placeholder="Значение" aria-label="Значение"><button data-fx="${i}" aria-label="Удалить поле">×</button>`).join('')}</div>
      <div class="btnrow"><button class="btn" id="stAddF">+ Поле</button></div></div>`,
    footer: [{ n: 'Готово', id: 'stOk', pri: true, a: w => w.close() }]
  });
  const d = win.el;
  const redraw = () => {
    changed();
    dirty();
    openStampEditor();
  };
  d.querySelectorAll('[data-sc]').forEach(r => (r.onclick = () => ((SEL = +r.dataset.sc), openStampEditor())));
  d.querySelector('#stPre').onchange = e => {
    if (!e.target.value) return;
    pushUndo();
    T.custom = stampPreset(e.target.value);
    SEL = -1;
    redraw();
  };
  d.querySelector('#stUse').onchange = e => {
    pushUndo();
    T.stamp = e.target.checked ? 'custom' : 'gost3s';
    redraw();
  };
  d.querySelectorAll('[data-sk]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const k = i.dataset.sk;
        const v =
          i.type === 'checkbox'
            ? i.checked
            : i.tagName === 'TEXTAREA' || k === 'c.al'
              ? i.value
              : parseFloat(String(i.value).replace(',', '.')) || 0;
        if (k.startsWith('c.')) st.cells[SEL][k.slice(2)] = v;
        else st[k] = v;
        redraw();
      })
  );
  d.querySelectorAll('[data-sa]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        const a = b.dataset.sa,
          cc = st.cells[SEL];
        if (a === 'add') {
          st.cells.push(SC_(0, 0, 30, 10, 'Текст', 2.5));
          SEL = st.cells.length - 1;
        }
        if (a === 'dup' && cc) {
          st.cells.push({
            ...cc,
            x: cc.x + cc.w <= st.w - cc.w ? cc.x + cc.w : cc.x,
            y: cc.x + cc.w <= st.w - cc.w ? cc.y : cc.y + cc.h
          });
          SEL = st.cells.length - 1;
        }
        if (a === 'splitw' && cc) {
          const w2 = cc.w / 2;
          cc.w = w2;
          st.cells.splice(SEL + 1, 0, { ...cc, x: cc.x + w2, t: '' });
        }
        if (a === 'splith' && cc) {
          const h2 = cc.h / 2;
          cc.h = h2;
          st.cells.splice(SEL + 1, 0, { ...cc, y: cc.y + h2, t: '' });
        }
        if (a === 'del' && cc) {
          st.cells.splice(SEL, 1);
          SEL = -1;
        }
        redraw();
      })
  );
  d.querySelector('#stAddF').onclick = () => {
    pushUndo();
    T.extra = [...(T.extra || []), ['Поле', '']];
    redraw();
  };
  d.querySelectorAll('[data-fk]').forEach(i => (i.onchange = () => ((T.extra[+i.dataset.fk][0] = i.value), redraw())));
  d.querySelectorAll('[data-fv]').forEach(i => (i.onchange = () => ((T.extra[+i.dataset.fv][1] = i.value), redraw())));
  d.querySelectorAll('[data-fx]').forEach(b => (b.onclick = () => (T.extra.splice(+b.dataset.fx, 1), redraw())));
}

