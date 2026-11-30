import { GL_HANDLE } from '../blocks/building/openings/glass-hw.js';
import { ASSETS } from '../blocks/catalog/assets.js';
import {
  SKIN_SLOTS,
  skinAnchors,
  skinFit,
  skinGet,
  skinSet,
  skinSlot,
  skinsLoad,
  skinsName,
  skinsState,
} from '../blocks/catalog/skins.js';
import { defineTools } from '../blocks/commands/tools.js';
import { SER_OWN } from '../blocks/electrical/device-series.js';
import { MODK } from '../blocks/electrical/devices.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { MFC } from '../blocks/plumbing/manifold.js';
import { sanAll } from '../blocks/plumbing/sanitary-lib.js';
import { esc } from '../blocks/uikit/dom.js';
import { log } from '../blocks/uikit/messages.js';
import { openWindow } from '../blocks/uikit/window.js';
import { render } from '../blocks/view2d/render.js';
import { sync3DSoon } from '../blocks/view3d/build.js';
import { req3 } from '../blocks/view3d/scene.js';
import { safeThumb } from './command-line.js';

/**
 * ui/skins-panel.js
 *
 * «Свои модели изделий»: the list of factory parts whose graphics can be replaced by a catalogue model (slots of
 * core/skins.js), the assignment of a model to a part and its seating — turn, mirror, scale, shift, colour, by
 * anchors or by the box. The slots of all modules are declared here, in one place.
 */










const SK_ANCH = {
  el: '230 В',
  el3: '380 В',
  low: 'слаботочка',
  hvs: 'ХВС',
  gvs: 'ГВС',
  k: 'канализация',
  heat: 'отопление'
};

/** Mixer models come from the sanitary library of the project and the browser: declared when the project is there. */
function skMixSlots() {
  let list = [];
  try {
    list = sanAll('mix');
  } catch (_) {
    return;
  }
  for (const m of list) {
    if (SKIN_SLOTS.has('mix.' + m.id)) continue;
    const wall = m.mount === 'wall';
    skinSlot('mix.' + m.id, {
      grp: 'Сантехника · смесители',
      n: [m.brand, m.series, m.art].filter(Boolean).join(' '),
      env: wall ? [220, 220, 140] : [60, 180, 320],
      axis: wall ? 'y' : 'z',
      align: wall ? { x: 'c', y: 'back', z: 'c' } : { x: 'c', y: 'c', z: 'b' },
      anchors: wall
        ? [
            { k: 'gvs', n: 'ГВС (скрытая часть)', p: [40, 50, -70] },
            { k: 'hvs', n: 'ХВС (скрытая часть)', p: [-40, 50, -70] }
          ]
        : [],
      hint: wall
        ? 'Настенный смеситель: задняя грань накладок на плоскости стены, излив от стены.'
        : 'Смеситель на раковину или столешницу: низ корпуса на плоскости установки, излив вперёд (к −Y модели).'
    });
  }
}
/** Declares the slots of every module that can draw a user model. Called once at start. */
export function skinSlotsInit() {
  for (let n = 1; n <= 5; n++)
    skinSlot('el.frame.' + n, {
      grp: 'Электрика · рамки',
      n: `Рамка на ${n} ${n === 1 ? 'пост' : n < 5 ? 'поста' : 'постов'}`,
      env: [85 + 71 * (n - 1), 12, 85],
      hint: 'Модель горизонтальной рамки: задняя грань к стене, окна постов с шагом 71 мм. В вертикальном блоке рамка поворачивается сама.'
    });
  for (const [k, M] of Object.entries(MODK))
    skinSlot('el.mech.' + k, {
      grp: 'Электрика · механизмы',
      n: M.n,
      env: [56, 30, 56],
      anchors: [{ k: M.weak ? 'low' : 'el', n: 'ввод кабеля (центр поста на стене)', p: [0, 0, 0] }],
      hint: 'Механизм одного поста: центр — в центре окна рамки, задняя грань на плоскости стены.'
    });
  for (const [k, K] of Object.entries(FIXK)) {
    let anchors = [];
    try {
      const e = { type: 'fix', kind: k, p: { x: 0, y: 0 }, rot: 0, z: 0, cfg: K.cfg ? K.cfg() : {} };
      anchors = K.ports(e).map(q => ({ k: q.s === 'ot' ? 'heat' : q.s, n: q.n || '', p: [q.x, q.y, q.z] }));
    } catch (_) {
      /* a kind whose connections depend on the project: seated by the box */
    }
    skinSlot('fix.' + k, {
      grp: 'Сантехника · приборы',
      n: K.n,
      env: [600, 500, 850],
      axis: 'z',
      align: { x: 'c', y: 'min', z: 'b' },
      def: { rot: 180 },
      anchors,
      hint: 'Прибор целиком: стена сзади, пол снизу. Трубы подходят к якорям модели (ХВС, ГВС, канализация), если они заданы в конверторе.'
    });
  }
  skMixSlots();
  for (const [k, M] of Object.entries(MFC))
    skinSlot('mf.' + k, {
      grp: 'Коллектор · детали',
      n: M.n,
      env: [M.L || 60, 40, 40],
      axis: 'z',
      align: { x: 'min', y: 'c', z: 'c' },
      hint: 'Деталь на прямом участке: ось трубы вдоль X модели, начало детали — в начале участка. Длина подгоняется под место детали в сборке.'
    });
  for (const [k, n] of Object.entries(GL_HANDLE))
    if (k !== 'slot')
      skinSlot('glass.handle.' + k, {
        grp: 'Стекло · фурнитура',
        n,
        env: [40, 120, k === 'knob' ? 40 : 500],
        align: { x: 'c', y: 'c', z: 'c' },
        hint: 'Ручка стеклянной двери целиком, на обе стороны: плоскость стекла — середина модели по Y, центр — между отверстиями.'
      });
  skinSlot('glass.hingeW', {
    grp: 'Стекло · фурнитура',
    n: 'Петля стена–стекло',
    env: [65, 60, 90],
    align: { x: 'min', y: 'c', z: 'c' },
    hint: 'Петля: плоскость стены — X = 0 модели, стекло уходит в +X, середина стекла — Y = 0.'
  });
  skinSlot('glass.clampW', {
    grp: 'Стекло · фурнитура',
    n: 'Коннектор стена–стекло',
    env: [55, 55, 45],
    align: { x: 'min', y: 'c', z: 'c' },
    hint: 'Коннектор: плоскость стены — X = 0 модели, стекло уходит в +X, середина стекла — Y = 0.'
  });
  for (const [k, n] of [
    ['rosette', 'Ручка двери на розетке'],
    ['knob', 'Ручка-кноб двери'],
    ['plate', 'Ручка двери на планке']
  ])
    skinSlot('door.handle.' + k, {
      grp: 'Двери и окна',
      n,
      env: [140, 60, 60],
      align: { x: 'min', y: 'back', z: 'c' },
      def: { dx: -26 },
      hint: 'Ручка одной стороны двери: задняя грань на полотне, ось розетки — в 26 мм от левого края модели, рычаг в +X. Вторая сторона зеркалится.'
    });
  skinSlot('win.handle', {
    grp: 'Двери и окна',
    n: 'Ручка оконная',
    env: [32, 50, 140],
    align: { x: 'c', y: 'back', z: 't' },
    def: { dz: 16 },
    hint: 'Оконная ручка: задняя грань на створке, розетка сверху, рычаг вниз.'
  });
}

/* ---------- dialog ---------- */
const SKP = { cur: '', q: '' };
/** Builds the «Свои модели изделий» window once (hidden): the list of parts on the left, the seating of the chosen part in the main pane. */
function skEnsure() {
  let m = document.getElementById('skdlg');
  if (m) return m;
  const w = openWindow({
    id: 'skdlg',
    title: 'Свои модели изделий',
    size: 'l',
    cls: 'skwin',
    left: '<div class="skl" id="sklist"></div>',
    body: '<div class="skr" id="skbody"></div>'
  });
  m = w.el;
  w.closed = true;
  m.hidden = true;
  m.addEventListener('click', skClick);
  m.addEventListener('change', skChange);
  m.addEventListener('input', ev => {
    if (ev.target.id === 'skq') {
      SKP.q = ev.target.value;
      skList(true);
    }
  });
  return m;
}
/** Opens the dialog; slot — the part to show, asset — a catalogue model to offer for it. */
export function openSkins(slot, asset) {
  if (!SKP.init) skinSlotsInit();
  skMixSlots();
  if (slot && SKIN_SLOTS.has(slot)) SKP.cur = slot;
  if (!SKP.cur) SKP.cur = [...SKIN_SLOTS.keys()][0] || '';
  SKP.offer = asset || null;
  skEnsure().hidden = false;
  skList();
  skBody();
}
function skList(keepFocus) {
  const el = document.getElementById('sklist');
  if (!el) return;
  const q = SKP.q.trim().toLowerCase();
  const groups = new Map();
  for (const s of SKIN_SLOTS.values()) {
    if (q && !(s.n + ' ' + s.grp).toLowerCase().includes(q)) continue;
    if (!groups.has(s.grp)) groups.set(s.grp, []);
    groups.get(s.grp).push(s);
  }
  const rows = [...groups]
    .map(
      ([g, list]) =>
        `<div class="skg">${esc(g)}</div>` +
        list
          .map(
            s =>
              `<button class="ski ${s.id === SKP.cur ? 'on' : ''}" data-sks="${esc(s.id)}"><span>${esc(s.n)}</span>${skinGet(s.id) ? '<i>своя модель</i>' : ''}</button>`
          )
          .join('')
    )
    .join('');
  if (keepFocus && el.querySelector('#skrows')) el.querySelector('#skrows').innerHTML = rows;
  else
    el.innerHTML = `<input id="skq" type="search" placeholder="Найти изделие" value="${esc(SKP.q)}" aria-label="Найти изделие"><div id="skrows">${rows}</div>`;
}
const skNum = v => Math.round(v * 10) / 10;
function skBody() {
  const el = document.getElementById('skbody');
  const slot = SKIN_SLOTS.get(SKP.cur);
  if (!el || !slot) return;
  const cur = skinGet(slot.id);
  const models = [...ASSETS.values()]
    .filter(a => a.meshes && a.meshes.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  const offer = !cur && SKP.offer && ASSETS.has(SKP.offer) ? SKP.offer : '';
  const opts =
    `<option value="">— заводская графика —</option>` +
    models
      .map(
        a =>
          `<option value="${esc(a.id)}" ${cur && cur.asset === a.id ? 'selected' : ''}>${esc(a.name)} · ${esc(a.cat || '')}${a.ports && a.ports.length ? ' · якорей ' + a.ports.length : ''}</option>`
      )
      .join('');
  let h = `<h4>${esc(slot.n)}</h4><div class="skh">${esc(slot.grp)} · габарит заводского изделия ${slot.env.map(Math.round).join(' × ')} мм (ширина × глубина × высота).<br>${esc(slot.hint || '')}</div>`;
  if (slot.id.startsWith('el.'))
    h += `<div class="skh">Работает в блоках с серией «${esc(SER_OWN)}»: рамка выбирается по числу постов, механизмы — по вставкам блока, как у заводских серий. Чего в своей серии нет — рисуется заводским.</div><div class="skf"><label>Название своей серии (в свойствах и спецификации)<input type="text" data-skn value="${esc(skinsName())}"></label></div>`;
  h += `<label class="skfld">Модель из каталога<select class="big" data-skf="asset">${opts}</select></label>`;
  if (offer)
    h += `<div class="btnrow"><button class="btn pri" data-sk="offer">Назначить «${esc(ASSETS.get(offer).name)}»</button></div>`;
  if (!models.length)
    h += `<div class="skh warn">В каталоге нет моделей. Загрузите свою модель через «Сервис → Контур Конвертор…», отметьте в ней якоря подключения и сохраните в каталог.</div>`;
  if (cur) {
    const a = ASSETS.get(cur.asset);
    const f = skinFit(slot.id, cur);
    const k = +cur.scale > 0 ? +cur.scale : 1;
    const have = skinAnchors(slot.id);
    const seatA = cur.by !== 'bbox' && slot.anchors.some(w => have.some(q => q.k === w.k));
    const anch = slot.anchors.length
      ? slot.anchors
          .map(w => {
            const okA = (a.ports || []).some(q => q.k === w.k);
            return `<span class="${okA ? 'ok' : 'warn'}">${okA ? '✓' : '—'} ${esc(SK_ANCH[w.k] || w.k)}${w.n ? ': ' + esc(w.n) : ''}${okA ? '' : ' — якоря в модели нет, точка подключения заводская'}</span>`;
          })
          .join('')
      : '<span>У этого изделия нет точек подключения — модель ставится по габариту.</span>';
    h += `<div class="skm">${safeThumb(a.thumb) ? `<img src="${esc(safeThumb(a.thumb))}" alt="">` : ''}<div class="skh"><b class="skname">${esc(a.name)}</b><br>Размер после посадки: ${f ? f.size.map(v => skNum(v * k)).join(' × ') : '—'} мм${f && Math.abs(f.fit / k - 1) > 0.08 ? ` · <span class="warn">заводской габарит ${f.fit / k > 1 ? 'больше' : 'меньше'} в ${skNum(Math.max(f.fit / k, k / f.fit))} раза</span>` : ''}<br>Посадка: ${seatA ? 'по якорям модели' : 'по габариту'}</div></div>
<div class="ska">${anch}</div>
<div class="skf">
<label>Поворот<select data-skf="rot">${[0, 90, 180, 270].map(r => `<option value="${r}" ${(+cur.rot || 0) === r ? 'selected' : ''}>${r}°</option>`).join('')}</select></label>
<label>Масштаб<input type="number" step="0.01" min="0.01" data-skf="scale" value="${skNum(k * 100) / 100}"></label>
<label>Сдвиг вбок, мм<input type="number" step="1" data-skf="dx" value="${+cur.dx || 0}"></label>
<label>Сдвиг ${slot.axis === 'z' ? 'вглубь' : 'от стены'}, мм<input type="number" step="1" data-skf="dy" value="${+cur.dy || 0}"></label>
<label>Сдвиг по высоте, мм<input type="number" step="1" data-skf="dz" value="${+cur.dz || 0}"></label>
<label>Посадка<select data-skf="by"><option value="">по якорям, иначе по габариту</option><option value="bbox" ${cur.by === 'bbox' ? 'selected' : ''}>только по габариту</option></select></label>
<label class="ck"><input type="checkbox" data-skf="flip" ${cur.flip ? 'checked' : ''}>Зеркально</label>
<label class="ck" title="Модель берёт цвет изделия — механизма, рамки, покрытия фурнитуры; светлое и тёмное остаётся как в модели"><input type="checkbox" data-skf="tint" ${cur.tint ? 'checked' : ''}>Красить в цвет изделия</label>
</div>
<div class="btnrow"><button class="btn" data-sk="fit" title="Подогнать масштаб так, чтобы модель заняла габарит заводского изделия">Вписать в габарит</button><button class="btn" data-sk="reset">Сбросить посадку</button><button class="btn" data-sk="clear">Вернуть заводскую графику</button></div>`;
  }
  h += `<div class="skh">Назначения хранятся в этом браузере вместе с каталогом моделей: проект на другом компьютере откроется с заводской графикой. Размеры, подключения и спецификация от замены графики не меняются.</div>`;
  el.innerHTML = h;
}
function skRedraw() {
  skList();
  skBody();
  try {
    render();
    sync3DSoon();
    req3();
  } catch (_) {
    /* no view yet */
  }
}
function skAssign(asset) {
  const slot = SKIN_SLOTS.get(SKP.cur);
  if (!slot) return;
  if (!asset) skinSet(slot.id, null);
  else {
    const e = { asset, ...(slot.def || {}) };
    skinSet(slot.id, e);
    log(`«${slot.n}»: графика — модель «${ASSETS.get(asset).name}»`);
  }
  SKP.offer = null;
  skRedraw();
}
function skClick(ev) {
  const t = ev.target;
  const s = t.closest('[data-sks]');
  if (s) {
    SKP.cur = s.dataset.sks;
    skList(true);
    skBody();
    return;
  }
  const b = t.closest('[data-sk]');
  if (!b) return;
  const a = b.dataset.sk;
  const slot = SKIN_SLOTS.get(SKP.cur);
  const cur = slot && skinGet(slot.id);
  if (a === 'offer') skAssign(SKP.offer);
  else if (a === 'clear') skAssign('');
  else if (a === 'reset' && cur) {
    skinSet(slot.id, { asset: cur.asset, ...(slot.def || {}) });
    skRedraw();
  } else if (a === 'fit' && cur) {
    const f = skinFit(slot.id, cur);
    if (f) skinSet(slot.id, { ...cur, scale: Math.round(f.fit * 1000) / 1000 });
    skRedraw();
  }
}
function skChange(ev) {
  const t = ev.target;
  if (t.dataset.skn != null) {
    skinsName(t.value);
    skRedraw();
    return;
  }
  const k = t.dataset.skf;
  if (!k) return;
  const slot = SKIN_SLOTS.get(SKP.cur);
  if (!slot) return;
  if (k === 'asset') return skAssign(t.value);
  const cur = skinGet(slot.id);
  if (!cur) return;
  const v = t.type === 'checkbox' ? t.checked : k === 'by' ? t.value : +t.value || 0;
  skinSet(slot.id, { ...cur, [k]: k === 'scale' ? Math.max(0.01, v) : v });
  skRedraw();
}
export function initSkins() {
  // the slots are declared on first use: the catalogues of the modules are ready by then
  skinsState.lazy = id => {
    if (!SKP.init) skinSlotsInit();
    if (id.startsWith('mix.')) skMixSlots();
    return SKIN_SLOTS.get(id) || null;
  };
  skinsLoad();
  try {
    document.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-skopen]');
      if (b) openSkins(b.dataset.skopen || '', b.dataset.skasset || '');
    });
  } catch (_) {
    /* tests: no DOM */
  }
}
/** How many parts use their own models now (for the catalogue card). */
const skinsCount = () => Object.keys(skinsState.map).filter(id => skinGet(id)).length;

defineTools({
  skins: {
    command: { t: 'СВОИМОДЕЛИ', m: () => (openSkins(), null), a: ['skins', 'своимодели', 'своиизделия'] },
    title:
      'Свои модели изделий: своя графика розеток, рамок, смесителей, деталей коллектора, ручек и петель · СВОИМОДЕЛИ',
    icon: '<path d="M4 6l6-3 6 3v8l-6 3-6-3z"/><path d="M4 6l6 3 6-3M10 9v8" opacity=".55"/>',
    help: 'Заводские изделия со своей графикой: модель из каталога встаёт на место заводской, выбор рамок, блоки, подключения и спецификация остаются.'
  }
});

