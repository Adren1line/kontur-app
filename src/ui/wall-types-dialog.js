/**
 * ui/wall-types-dialog.js
 *
 * Wall types dialog.
 */
import {
  BRK,
  CTPL,
  KN,
  MATS,
  MAT_CLS,
  RFK,
  RFLIM,
  SHEETS,
  SND_SRC,
  WALL_PRESETS,
  boardsAll,
  buildupOf,
  buildupStud,
  computeType,
  curWtSet,
  findOrMakeType,
  flipSelWalls,
  insAll,
  isMasonryCls,
  knName,
  knaufToCustom,
  lib,
  profsAll,
  registerLib,
  setBuildup,
  setCurWt,
  syncWalls,
  tcache,
  wallBaseOf,
  wallBtnSet,
  wtypesPush,
  wtypesSet
} from '../blocks/building/index.js';
import { selEnts } from '../blocks/commands/index.js';
import { esc, escNum, log, openWindow } from '../blocks/uikit/index.js';
import { renderPie3D } from '../blocks/views/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S } from '../core/document.js';
import { $ } from '../core/env.js';
import { fmt } from '../core/geom.js';
import { changed, pushUndo, save } from '../core/history.js';
import { query } from '../core/query.js';
import { updateProps } from './properties.js';

/* wall types dialog */
let wtSel = null;
const wtUsage = id => query('wall', e => e.wt === id).length;
const sheetOpts = v =>
  Object.keys(SHEETS)
    .filter(k => !k.startsWith('b:'))
    .map(k => `<option value="${k}" ${k === v ? 'selected' : ''}>${SHEETS[k].n}</option>`)
    .join('');
/** Opens the wall types window (built on the first call, not at start: the frame code is loaded after the start-up code) and shows the type `id`. */
export function openWT(id) {
  wtSel = id || wtSel || S.curWt;
  wtWindow();
  $('#wtdlg').hidden = false;
  renderWT();
}
function renderWT() {
  const groups = [
    ['Кнауф — перегородки', t => t.kind === 'knauf' && KN[t.sys].kind === 'part'],
    ['Кнауф — облицовки', t => t.kind === 'knauf' && KN[t.sys].kind === 'lin'],
    ['Свои: конструктор стен и облицовок', t => t.kind === 'custom'],
    ['Кладка, ПГП и монолит', t => t.kind === 'layers']
  ];
  $('#wtlist').innerHTML = groups
    .map(([g, f]) => {
      const ts = S.wtypes.filter(f);
      return ts.length
        ? `<div class="grp">${g}</div>` +
            ts
              .map(
                t =>
                  `<button class="${t.id === wtSel ? 'on' : ''}" data-id="${t.id}" title="${esc(t.name)}"><span>${esc(t.name)}</span><span class="cnt">${t.id === S.curWt ? '✎ ' : ''}${wtUsage(t.id) || ''}</span></button>`
              )
              .join('')
        : '';
    })
    .join('');
  const t = S.wtypes.find(x => x.id === wtSel);
  const el = $('#wted');
  if (!t) {
    el.innerHTML = '<div class="empty">Выберите тип стены слева.</div>';
    return;
  }
  wtEditor(el, t, 'dlg');
}
export function wtEditor(el, t, mode) {
  const side = mode === 'side';
  const rer = side ? () => updateProps() : renderWT;
  const ct = computeType(t),
    i = ct.info,
    used = wtUsage(t.id),
    nsel = query('wall', null, selEnts()).length;
  // the button of the wall command this type stands behind (S.x.wbtn, or the type of the base set)
  const btnOf = WALL_PRESETS.find(p => ((S.x.wbtn || {})[p.k] || p.wt) === t.id);
  let h = `<div class="form"><label style="grid-column:1/-1">Название<input id="wtName" value="${esc(t.name)}"></label><label title="Название собирается из полной толщины и состава и меняется вместе с составом"><input type="checkbox" id="wtAutoName" ${t.auto === true ? 'checked' : ''}> Название по толщине и составу</label>${side ? '' : `<label title="Какой тип рисует кнопка в панели команды СТЕНА">Кнопка команды СТЕНА<select id="wtBtn"><option value="">—</option>${WALL_PRESETS.map(p => `<option value="${esc(p.k)}" ${btnOf === p ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></label>`}`;
  if (t.kind === 'knauf') {
    const sd = KN[t.sys];
    h += `<label style="grid-column:1/-1">Система<select data-w="sys">${Object.keys(KN)
      .map(k => `<option value="${k}" ${k === t.sys ? 'selected' : ''}>${KN[k].n}</option>`)
      .join('')}</select></label>`;
    if (sd.profs.length > 1)
      h += `<label>Стоечный профиль<select data-w="prof">${sd.profs.map(p => `<option value="${p}" ${p === t.prof ? 'selected' : ''}>ПС ${p}/50 · ПН ${p}/40</option>`).join('')}</select></label>`;
    if (t.sys !== 'С631')
      h += `<label>Шаг стоек<select data-w="step">${[600, 400, 300].map(v => `<option value="${v}" ${v === (t.step || 600) ? 'selected' : ''}>${v} мм</option>`).join('')}</select></label>`;
    h += `<label>Лист, сторона А<select data-w="sa">${sheetOpts(t.sa)}</select></label>`;
    if (sd.kind === 'part') h += `<label>Лист, сторона Б<select data-w="sb">${sheetOpts(t.sb)}</select></label>`;
    if (sd.gap !== undefined)
      h += `<label>${t.sys === 'С116' ? 'Межкаркасное пространство' : t.sys === 'С631' ? 'Слой клея' : t.sys === 'С115' ? 'Зазор между каркасами' : 'Зазор до стены'}, мм<input type="number" data-w="gap" value="${t.gap ?? sd.gap}"></label>`;
    if (t.sys !== 'С631')
      h +=
        `<label>Усиление дверных проёмов<select data-w="dr">${Object.entries(RFK)
          .map(
            ([k, n]) =>
              `<option value="${k}" ${(t.dr || 'wood') === k ? 'selected' : ''}>${n} · до ${RFLIM[k]} кг</option>`
          )
          .join('')}</select></label>` +
        ((t.dr || 'wood') === 'wood'
          ? `<label>Брус, толщина вдоль стены<select data-w="drw">${[40, 50, 60].map(v => `<option value="${v}" ${(t.drw || 40) === v ? 'selected' : ''}>${Math.max(40, (t.prof || 75) - 4)}×${v} мм</option>`).join('')}</select></label>`
          : '');
    if (t.sys !== 'С631')
      h += `<label style="flex-direction:row;align-items:center;gap:8px;color:var(--fg)"><input type="checkbox" data-w="ins" ${t.ins ? 'checked' : ''}> Минвата в каркасе</label>`;
    h += '</div>';
  } else if (t.kind === 'custom') {
    h += '</div>' + ctEditorHTML(t);
  } else {
    h += `</div><div class="fl">Слои от стороны А к стороне Б</div><div style="display:flex;flex-direction:column;gap:6px">${t.layers
      .map(
        (l, k) =>
          `<div class="layrow"><select data-lm="${k}" aria-label="Материал слоя">${Object.keys(MATS)
            .map(m => `<option ${m === l.m ? 'selected' : ''}>${m}</option>`)
            .join(
              ''
            )}</select><input type="number" data-lt="${k}" value="${escNum(l.th, '')}" aria-label="Толщина слоя, мм"><button class="btn" data-ld="${k}" aria-label="Удалить слой">×</button></div>`
      )
      .join('')}</div><div class="btnrow"><button class="btn" id="wtAddL">+ Слой</button></div>`;
  }
  h += `<div class="sech">Разрез и 3D-пирог стены <span class="hint">— вращайте мышью, колесо — масштаб; меняется сразу при правке</span></div><div class="wtviz"><div id="wtPieHost"></div><ol class="wtleg" id="wtLegend"></ol></div><div id="wtCats"></div><div class="sect"><canvas id="wtCanvas" aria-label="Разрез стены"></canvas></div>`;
  h += `<div class="kpis"><div class="kpi"><b>${fmt(ct.total)} мм</b><span>Толщина</span></div>`;
  if (t.kind === 'knauf')
    h += `<div class="kpi"><b>${i.maxH ? fmt(i.maxH / 1000) + ' м' : '—'}</b><span>Макс. высота${i.maxH ? ', шаг 600' : ''}${i.approxH ? ' · ориентир.' : ''}</span></div><div class="kpi"><b>${i.Rw ? 'Rw ' + i.Rw + ' дБ' : '—'}</b><span>Звукоизоляция${t.ins ? '' : ' без минваты, ориентир.'}</span></div><div class="kpi"><b>${i.EI ? 'EI ' + i.EI : '—'}</b><span>Огнестойкость</span></div><div class="kpi"><b>${i.mass ? '≈' + i.mass : '—'}</b><span>Масса, кг/м²</span></div>`;
  if (t.kind !== 'knauf')
    h += `<div class="kpi"><b>${i.maxH ? fmt(i.maxH / 1000) + ' м' : '—'}</b><span>Макс. высота каркаса${i.maxH ? ' · ориентир.' : ''}</span></div><div class="kpi"><b>${i.mass != null ? '≈' + i.mass : '—'}</b><span>Масса, кг/м²</span></div>`;
  if (i.snd)
    h += `<div class="kpi" title="${esc(SND_SRC)}, стр. ${esc(i.snd.pg)}"><b>Rw ${escNum(i.snd.Rw)} дБ</b><span>По документу, стр. ${esc(i.snd.pg)}</span></div>`;
  h += `<div class="kpi"><b>${used}</b><span>Стен в проекте</span></div></div>`;
  if (t.kind === 'custom') h += ctConsHTML(t, ct);
  if (t.kind === 'knauf' && i.cons) {
    const c = i.cons;
    const r2 = v => Math.round(v * 100) / 100;
    const rows = [
      [`КНАУФ-лист ${KN[t.sys].kind === 'part' ? t.sa + ' / ' + t.sb : t.sa}`, c.sheet, 'м²'],
      [`Профиль ПН ${i.prof}/40`, c.pn, 'м'],
      [`Профиль ПС ${i.prof}/50 (шаг ${i.step})`, c.ps, 'м'],
      ['Шуруп TN 25', c.tn25, 'шт'],
      ['Шуруп TN 35', c.tn35, 'шт'],
      ['Шуруп TN 55', c.tn55, 'шт'],
      ['Дюбель-гвоздь', c.dowel, 'шт'],
      ['Лента уплотнительная', c.seal, 'м'],
      ['Лента армирующая', c.arm, 'м'],
      ['Шпаклёвка для стыков', c.fug, 'кг'],
      ['Грунтовка Тифенгрунд', 0.2, 'л'],
      ...(t.ins ? [['Минеральная вата', KN[t.sys].fr === 2 ? 2 : 1, 'м²']] : [])
    ].filter(r => r[1]);
    h += `<div><div class="sech" style="margin-bottom:6px">Расход на 1 м² перегородки</div><div class="cons">${rows.map(r => `<span>${esc(r[0])}</span><span>${r2(r[1])} ${esc(r[2])}</span>`).join('')}</div></div>`;
  }
  h += `<div class="hint">${t.kind === 'custom' ? 'Конструктор: слои от стороны А к стороне Б — листы (любой материал и толщина), каркасы (профиль, шаг, крепление, утеплитель внутри), утеплитель, зазоры, кладка и штукатурка. Раскладка листов, каркас, проёмы, усиления и спецификация считаются по этому составу. Макс. высота — ориентир по каталогу профиля с поправкой на шаг и число листов.' : t.kind === 'knauf' ? 'Данные: технические листы КНАУФ (С11, 2025) и техкарта С111. Предельные высоты — для шага 600 мм и обычных требований; при шаге 400/300 допустимая высота больше. Значения с пометкой «ориентир.» сверяйте с актуальным техлистом. Rw зависит от плотности минваты, EI — от типа листа (ГКЛО/ГКЛВО с обеих сторон).' : 'Тип задаёт состав стены. Изменения сразу применяются ко всем стенам этого типа.'}</div>`;
  if (side)
    h += `<p class="hint" style="margin:4px 0">Это параметры <b>типа</b>: изменения применяются ко всем стенам этого типа (${used} шт.). Чтобы поменять только выбранные стены — «Отдельный тип для выбранных».</p><div class="btnrow"><button class="btn" id="wtSideDup">Отдельный тип для выбранных</button><button class="btn" id="wtSideFlip" title="Перевернуть выбранные стены вокруг линии привязки (как в Revit; пробел): сторона А (наружная) ↔ Б — например, чтобы зазор нароста смотрел на несущую стену">Перевернуть (А ↔ Б)</button><button class="btn" id="wtSideUse">${t.id === S.curWt ? 'Рисую этим типом ✓' : 'Рисовать этим типом'}</button><button class="btn" id="wtSideOpen">Все типы стен…</button></div>`;
  else
    h += `<div class="btnrow">${t.kind !== 'custom' ? '<button class="btn" id="wtToC">Открыть в конструкторе (копия)</button>' : ''}<button class="btn pri" id="wtUse">${t.id === S.curWt ? 'Рисую этим типом ✓' : 'Рисовать этим типом'}</button><button class="btn" id="wtApply" ${nsel ? '' : 'disabled'}>Применить к выбранным стенам (${nsel})</button><button class="btn" id="wtDup">Дублировать</button><button class="btn" id="wtDel" ${used || S.wtypes.length < 2 ? 'disabled title="Тип используется"' : ''}>Удалить</button></div>`;
  el.innerHTML = h;
  drawSection(t, ct, el.querySelector('#wtCanvas'));
  try {
    renderPie3D(t, el);
  } catch (err) {
    console.error(err);
  }
  const commit = () => {
    tcache.delete(t.id);
    if (t.kind === 'knauf' && t.auto !== false) t.name = knName(t);
    syncWalls();
    changed();
    rer();
  };
  el.querySelectorAll('[data-w]').forEach(
    inp =>
      (inp.onchange = () => {
        pushUndo();
        const k = inp.dataset.w;
        let v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (['prof', 'step', 'gap', 'drw'].includes(k)) v = parseFloat(v) || 0;
        t[k] = v;
        if (k === 'sys') {
          const sd = KN[v];
          if (!sd.profs.includes(t.prof)) t.prof = sd.profs.includes(75) ? 75 : sd.profs[0];
          t.gap = sd.gap;
          if (v === 'С631') t.ins = false;
        }
        commit();
      })
  );
  const anI = el.querySelector('#wtAutoName');
  if (anI)
    anI.onchange = () => {
      pushUndo();
      t.auto = anI.checked;
      syncWalls();
      changed();
      rer();
    };
  const btI = el.querySelector('#wtBtn');
  if (btI)
    btI.onchange = () => {
      pushUndo();
      // the type leaves the button it stood behind (that button gets the type of the base set back)
      for (const p of WALL_PRESETS) if ((S.x.wbtn || {})[p.k] === t.id) wallBtnSet(p.k, '');
      if (btI.value) wallBtnSet(btI.value, t.id === WALL_PRESETS.find(p => p.k === btI.value).wt ? '' : t.id);
      changed();
      rer();
      log(
        btI.value ? `Кнопка «${WALL_PRESETS.find(p => p.k === btI.value).n}» рисует «${t.name}»` : 'Тип снят с кнопки'
      );
    };
  const nmI = el.querySelector('#wtName');
  nmI.onchange = () => {
    pushUndo();
    t.name = nmI.value.trim() || t.name;
    t.auto = false;
    changed();
    rer();
  };
  el.querySelectorAll('[data-lm]').forEach(
    inp =>
      (inp.onchange = () => {
        pushUndo();
        t.layers[+inp.dataset.lm].m = inp.value;
        commit();
      })
  );
  el.querySelectorAll('[data-lt]').forEach(
    inp =>
      (inp.onchange = () => {
        const v = parseFloat(inp.value);
        if (!(v >= 0)) return;
        pushUndo();
        t.layers[+inp.dataset.lt].th = v;
        commit();
      })
  );
  el.querySelectorAll('[data-ld]').forEach(
    b =>
      (b.onclick = () => {
        if (t.layers.length < 2) return;
        pushUndo();
        t.layers.splice(+b.dataset.ld, 1);
        commit();
      })
  );
  if (t.kind === 'custom') ctBind(el, t, commit, rer);
  const toC = el.querySelector('#wtToC');
  if (toC)
    toC.onclick = () => {
      pushUndo();
      const n =
        t.kind === 'knauf'
          ? knaufToCustom(t)
          : {
              kind: 'custom',
              name: t.name + ' (конструктор)',
              layers: t.layers.map(l => ({ k: 'mat', m: l.m, th: l.th }))
            };
      n.id = 'wt_' + Date.now().toString(36);
      wtypesPush(n);
      wtSel = n.id;
      changed();
      renderWT();
    };
  const al = el.querySelector('#wtAddL');
  if (al)
    al.onclick = () => {
      pushUndo();
      t.layers.push({ m: 'Штукатурка гипсовая', th: 10 });
      commit();
    };
  if (!side)
    el.querySelector('#wtUse').onclick = () => {
      setCurWt(t.id, true);
      save();
      rer();
      updateProps();
      log(`Стены будут рисоваться типом «${t.name}»`);
    };
  if (!side)
    el.querySelector('#wtApply').onclick = () => {
      pushUndo();
      selEnts().forEach(e => {
        if (e.type === 'wall') e.wt = t.id;
      });
      syncWalls();
      changed();
      rer();
      log('Тип применён к выбранным стенам');
    };
  if (!side)
    el.querySelector('#wtDup').onclick = () => {
      pushUndo();
      const n = JSON.parse(JSON.stringify(t));
      n.id = 'wt_' + Date.now().toString(36);
      n.name = t.name + ' (копия)';
      n.auto = false;
      wtypesPush(n);
      wtSel = n.id;
      changed();
      rer();
    };
  if (!side)
    el.querySelector('#wtDel').onclick = () => {
      if (wtUsage(t.id) || S.wtypes.length < 2) return;
      pushUndo();
      wtypesSet(S.wtypes.filter(x => x !== t));
      if (S.curWt === t.id) curWtSet(S.wtypes[0].id);
      wtSel = S.curWt;
      changed();
      rer();
    };
  if (side) {
    const q = x => el.querySelector(x);
    q('#wtSideDup').onclick = () => {
      pushUndo();
      const n = JSON.parse(JSON.stringify(t));
      n.id = 'wt_' + Date.now().toString(36);
      n.name = t.name + ' (копия)';
      n.auto = false;
      wtypesPush(n);
      selEnts().forEach(e => {
        if (e.type === 'wall') e.wt = n.id;
      });
      syncWalls();
      changed();
      log('Создан отдельный тип для выбранных стен');
    };
    q('#wtSideFlip').onclick = () => {
      flipSelWalls(query('wall', null, selEnts()));
      updateProps();
    };
    q('#wtSideUse').onclick = () => {
      setCurWt(t.id, true);
      save();
      updateProps();
      log(`Стены будут рисоваться типом «${t.name}»`);
    };
    q('#wtSideOpen').onclick = () => openWT(t.id);
  }
}
function drawSection(t, ct, cv_) {
  const c = cv_ || $('#wtCanvas');
  if (!c) return;
  c.style.height = Math.max(170, ct.layers.length * 24 + 40) + 'px';
  const dpr = window.devicePixelRatio || 1,
    W = c.clientWidth || 600,
    H = c.clientHeight || 170;
  c.width = W * dpr;
  c.height = H * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  const labW = Math.min(300, W * 0.48),
    x0 = 16,
    x1 = W - labW - 24,
    top = 14,
    bot = H - 14;
  const tot = ct.total || 1;
  const k = (bot - top) / tot;
  let y = top;
  const lab = ct.layers.map((l, i) => {
    const hh = Math.max(l.th * k, l.th ? 1.5 : 0);
    const yc = y + hh / 2;
    const col = l.cls === 'gkl' ? (SHEETS[l.sheet] || SHEETS['ГКЛ']).col : (MATS[l.m] || { col: '#c9c3b8' }).col;
    g.fillStyle = l.cls === 'air' ? '#22272d' : l.cls === 'ins' ? '#e7d58f' : col;
    g.fillRect(x0, y, x1 - x0, hh);
    if (l.cls === 'ins') {
      g.strokeStyle = 'rgba(120,100,40,.6)';
      g.lineWidth = 1;
      g.beginPath();
      let up = true;
      for (let x = x0; x <= x1; x += hh * 0.6) {
        g.lineTo(x, up ? y + 1 : y + hh - 1);
        up = !up;
      }
      g.stroke();
    }
    if (l.cls === 'brick' || l.cls === 'conc' || l.cls === 'aer' || l.cls === 'block') {
      g.save();
      g.beginPath();
      g.rect(x0, y, x1 - x0, hh);
      g.clip();
      g.strokeStyle = 'rgba(0,0,0,.18)';
      g.beginPath();
      for (let x = x0 - hh; x < x1; x += l.cls === 'brick' ? 6 : 10) {
        g.moveTo(x, y + hh);
        g.lineTo(x + hh, y);
      }
      g.stroke();
      g.restore();
    }
    if (l.frame) {
      g.fillStyle = '#9aa1a9';
      for (let x = x0 + 30; x < x1 - 10; x += Math.max(60, (x1 - x0) / 6)) {
        g.fillRect(x, y, 3, hh);
        g.fillRect(x - 8, y, 19, 2);
        g.fillRect(x - 8, y + hh - 2, 19, 2);
      }
    }
    y += hh;
    return { yc, txt: `${fmt(l.th)} · ${l.m}` };
  });
  g.strokeStyle = '#454c56';
  g.strokeRect(x0 + 0.5, top + 0.5, x1 - x0, bot - top);
  g.font = '11px "IBM Plex Sans", sans-serif';
  g.fillStyle = '#8b939d';
  g.fillText('А — наружная', x0 + 2, top - 3);
  g.fillText('Б — внутренняя', x0 + 2, bot + 11);
  const n = lab.length,
    gap = (bot - top) / Math.max(1, n);
  g.font = '12px "IBM Plex Sans", sans-serif';
  lab.forEach((L, i) => {
    const ly = top + gap * (i + 0.5);
    g.strokeStyle = '#5d656f';
    g.beginPath();
    g.moveTo(x1, L.yc);
    g.lineTo(x1 + 10, L.yc);
    g.lineTo(x1 + 18, ly);
    g.stroke();
    g.fillStyle = '#d9dde3';
    const tx = L.txt.length > 44 ? L.txt.slice(0, 43) + '…' : L.txt;
    g.fillText(tx, x1 + 22, ly + 4);
  });
}

/** Builds the wall types window once: three creation buttons in the header, the list of types on the left, the editor of the chosen type in the main pane. */
function wtWindow() {
  if ($('#wtdlg')) return;
  const w = openWindow({
    id: 'wtdlg',
    title: 'Типы стен',
    size: 'xl',
    cls: 'wtwin',
    closeId: 'wtClose',
    actions: [
      { n: '+ Система Кнауф', id: 'wtNewK', a: wtNewKnauf },
      { n: '+ Стена из слоёв', id: 'wtNewL', a: wtNewLayers },
      { n: '+ Основа + нарост ГКЛ', id: 'wtNewB', a: wtNewComposite },
      { n: '+ Конструктор стены / облицовки', id: 'wtNewC', pri: true, a: wtNewCustom }
    ],
    left: '<div id="wtlist"></div>',
    body: '<div id="wted"></div>'
  });
  w.el.querySelector('#wtlist').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]');
    if (b) {
      wtSel = b.dataset.id;
      renderWT();
    }
  });
}
/** Adds a Knauf partition type (С112) and selects it. */
function wtNewKnauf() {
  pushUndo();
  const t = findOrMakeType({
    kind: 'knauf',
    sys: 'С112',
    prof: 75,
    step: 600,
    sa: 'ГКЛ',
    sb: 'ГКЛ',
    ins: true,
    gap: KN['С112'].gap,
    auto: true
  });
  wtSel = t.id;
  changed();
  renderWT();
}
/** Adds an empty custom wall (constructor) type and selects it. */
function wtNewCustom() {
  pushUndo();
  const t = {
    id: 'wt_' + Date.now().toString(36),
    name: 'Своя стена',
    auto: true,
    kind: 'custom',
    layers: JSON.parse(JSON.stringify(CTPL.part1.layers))
  };
  wtypesPush(t);
  syncWalls();
  wtSel = t.id;
  changed();
  renderWT();
}
/**
 * Adds a composite wall type «основа + нарост» — the example of the owner (CTPL.gb200bu200: aerated concrete 200 and a
 * plasterboard build-up of 200 mm on a frame) — and selects it; its form «Основа и нарост на каркасе» edits it.
 */
function wtNewComposite() {
  pushUndo();
  const t = {
    id: 'wt_' + Date.now().toString(36),
    name: CTPL.gb200bu200.n,
    auto: true,
    kind: 'custom',
    layers: JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))
  };
  wtypesPush(t);
  syncWalls();
  wtSel = t.id;
  changed();
  renderWT();
}
/** Adds a layered wall type (plaster, aerated concrete, plaster) and selects it. */
function wtNewLayers() {
  pushUndo();
  const t = {
    id: 'wt_' + Date.now().toString(36),
    name: 'Новая стена',
    auto: true,
    kind: 'layers',
    layers: [
      { m: 'Штукатурка гипсовая', th: 10 },
      { m: 'Газобетон D500', th: 150 },
      { m: 'Штукатурка гипсовая', th: 10 }
    ]
  };
  wtypesPush(t);
  syncWalls();
  wtSel = t.id;
  changed();
  renderWT();
}

/* ---------- constructor of custom wall / lining types ---------- */
const CTK = { board: 'Лист', frame: 'Каркас', ins: 'Утеплитель', mat: 'Материал', air: 'Зазор' };
const opt = (entries, v) =>
  entries
    .map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`)
    .join('');
function ctLayerColor(l) {
  if (l.k === 'board') return (boardsAll()[l.b] || {}).col || '#d6d3cc';
  if (l.k === 'frame') return '#b9c0c8';
  if (l.k === 'ins') return (insAll()[l.i] || {}).col || '#e7d58f';
  if (l.k === 'air') return '#2a3037';
  return (MATS[l.m] || { col: '#c9c3b8' }).col;
}
/** The build-up a side gets when it is switched on in the form (the example of the owner: 200 mm of plasterboard on ПС 50). */
const BU_DEF = () => ({ th: 200, n: 1, b: 'gkl125', p: 'ps50', step: 600, ins: 'none' });
/**
 * What the hint of a build-up that works as a partition says about its profile: a ceiling profile (ПП 60/27) cannot
 * stand without hangers, the frame is built of the stud profile picked by the height of the wall (buildupStud) —
 * for the tallest wall of this type in the project; without walls the profile is not known yet.
 * @param {object} t wall type
 * @param {object} s build-up of a side (buildupOf(t).a / .b)
 * @returns {string} text to add to the hint ('' — the profile of the type is a stud one)
 */
function buFreeProf(t, s) {
  const p = profsAll()[s.p];
  if (!p || p.kind !== 'furring') return '';
  const H = Math.max(0, ...query('wall', e => e.wt === t.id).map(e => +e.h || 0));
  const head = ` · «${p.n.split(' + ')[0]}» без подвесов не стоит — каркас собирается из стоечного профиля`;
  if (!H) return head + ' (ПС / ПН подбирается по высоте стены)';
  const q = buildupStud(H, s.step, s.n, p.depth + s.gap);
  if (!q) return head;
  return (
    head +
    ` ${q.p.n.split(' + ')[0]} и направляющих ${q.p.track} (по высоте стены ${fmt(H)} мм` +
    (q.ok ? ')' : `; держит только до ${fmt(q.maxH)} мм)`)
  );
}
/**
 * The form «Основа и нарост на каркасе» of the constructor (ws2: a composite wall is configured without assembling
 * the layers by hand): the material and the thickness of the base, and for either side of it — a build-up of a given
 * full thickness: the profile, the pitch of the studs, the number and the kind of the sheets, the insulation. The gap
 * to the base and the bracket follow from the thickness (wall-types.js buildupSide). Empty for a type without masonry.
 * @param {object} t custom wall type
 * @returns {string} html
 */
function buHTML(t) {
  const base = wallBaseOf(t);
  if (!base) return '';
  const bu = buildupOf(t) || { a: null, b: null };
  const B = boardsAll(),
    PR = profsAll(),
    IN = insAll();
  const bl = t.layers[base.i0];
  // a field of the form: every piece is escaped where it is written (the pieces are joined as plain strings)
  const sel = (key, entries, cur) =>
    `<select data-bu="${esc(key)}">${entries
      .map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(n)}</option>`)
      .join('')}</select>`;
  const num = (key, v, step, min) =>
    `<input type="number" data-bu="${esc(key)}" value="${escNum(v, '')}" step="${escNum(step)}" min="${escNum(min)}">`;
  const lab = (text, field) => '<label>' + esc(text) + field + '</label>';
  const wide = inner => '<span class="hint" style="grid-column:1/-1">' + inner + '</span>';
  let h = '<div class="fl">Основа и нарост на каркасе</div><div class="form" id="buForm">';
  h +=
    base.i0 === base.i1
      ? lab(
          'Основа',
          sel(
            'base:m',
            Object.keys(MATS)
              .filter(m => isMasonryCls(MATS[m].cls))
              .map(m => [m, m]),
            bl.m
          )
        ) + lab('Толщина основы, мм', num('base:th', bl.th, 10, 10))
      : wide('Основа из нескольких слоёв — правится в слоях ниже');
  for (const [k, nm] of [
    ['a', 'А (наружная, первые слои)'],
    ['b', 'Б']
  ]) {
    const s = bu[k];
    h += `<label style="grid-column:1/-1;flex-direction:row;align-items:center;gap:8px;color:var(--fg)"><input type="checkbox" data-bu="${esc(k)}:on" ${s ? 'checked' : ''}> Нарост на каркасе, сторона ${esc(nm)}${s ? ` — ${fmt(s.th)} мм` : ''}</label>`;
    if (!s) continue;
    if (!s.simple) {
      h += wide(
        `Состав стороны изменён вручную — правится в слоях ниже. <button class="btn" data-bu="${esc(k)}:reset">Собрать заново: листы, каркас, зазор</button>`
      );
      continue;
    }
    const K = BRK[s.brk] || BRK.none;
    h +=
      lab('Общая толщина нароста, мм', num(k + ':th', s.th, 5, 20)) +
      lab(
        'Профиль каркаса',
        sel(
          k + ':p',
          Object.entries(PR).map(([id, x]) => [id, x.n]),
          s.p
        )
      ) +
      lab(
        'Шаг стоек',
        sel(
          k + ':step',
          [...new Set([600, 400, 300, s.step])].map(v => [v, v + ' мм']),
          s.step
        )
      ) +
      lab(
        'Листов',
        sel(
          k + ':n',
          [1, 2, 3].map(v => [v, v === 1 ? '1 слой' : v + ' слоя']),
          s.n
        )
      ) +
      lab(
        'Лист',
        sel(
          k + ':b',
          Object.entries(B).map(([id, b]) => [id, b.n]),
          s.b
        )
      ) +
      lab(
        'Утеплитель в каркасе',
        sel(
          k + ':ins',
          Object.entries(IN).map(([id, x]) => [id, x.n]),
          s.ins
        )
      ) +
      wide(
        s.free
          ? `Зазор до основы ${fmt(s.gap)} мм · каркас не крепится к основе, работает как перегородка${esc(buFreeProf(t, s))}`
          : `Зазор до основы ${fmt(s.gap)} мм · крепление к основе: ${esc(K.n)}${s.gap > (K.maxGap || Infinity) ? ' — зазор больше допустимого' : ''}`
      );
  }
  return h + '</div>';
}
function ctEditorHTML(t) {
  registerLib();
  const B = boardsAll(),
    PR = profsAll(),
    IN = insAll();
  const rows = t.layers
    .map((l, i) => {
      let p = '';
      if (l.k === 'board')
        p = `<label>Лист<select data-c="${i}:b">${opt(
          Object.entries(B).map(([k, b]) => [k, `${b.n} · ${b.kgm2} кг/м²`]),
          l.b
        )}</select></label><span class="hint">${fmt((B[l.b] || {}).th || 0)} мм</span>`;
      else if (l.k === 'frame') {
        const pr = PR[l.p] || PR.ps75;
        p = `<label>Профиль<select data-c="${i}:p">${opt(
          Object.entries(PR).map(([k, x]) => [k, x.n]),
          l.p
        )}</select></label><label>Шаг стоек, мм<input type="number" data-c="${i}:step" value="${esc(l.step || 600)}" step="50"></label>${''}<label>Направляющие<select data-c="${i}:fix">${opt(
          [
            ['free', 'к полу и потолку (свободностоящий)'],
            ['wall', 'плюс по периметру к стенам'],
            ['brackets', 'на подвесах (облицовка)']
          ],
          l.fix || (pr.kind === 'furring' ? 'brackets' : 'free')
        )}</select></label><label>Кронштейны к основанию<select data-c="${i}:brk">${opt(
          Object.entries(BRK).map(([k, x]) => [k, x.n]),
          l.brk || (pr.kind === 'furring' || l.fix === 'brackets' ? (pr.vib ? 'vibro' : 'direct') : 'none')
        )}</select></label>${
          (l.brk && l.brk !== 'none') || (!l.brk && (pr.kind === 'furring' || l.fix === 'brackets'))
            ? `<label>Шаг по высоте, мм<input type="number" data-c="${i}:bz" value="${esc(l.bz || l.bstep || 1000)}" step="50"></label><label>На стойку<select data-c="${i}:bn">${opt(
                [
                  [1, 'каждую'],
                  [2, 'через одну'],
                  [3, 'каждую третью']
                ],
                l.bn || 1
              )}</select></label>`
            : ''
        }<label>Утеплитель в каркасе<select data-c="${i}:ins">${opt(
          Object.entries(IN).map(([k, x]) => [k, x.n]),
          l.ins || 'none'
        )}</select></label>${
          l.ins && l.ins !== 'none'
            ? `<label>Толщина утепл., мм<input type="number" data-c="${i}:insTh" value="${esc(l.insTh || pr.depth)}"></label>`
            : ''
        }`;
      } else if (l.k === 'ins')
        p = `<label>Утеплитель<select data-c="${i}:i">${opt(
          Object.entries(IN)
            .filter(([k]) => k !== 'none')
            .map(([k, x]) => [k, x.n]),
          l.i
        )}</select></label><label>Толщина, мм<input type="number" data-c="${i}:th" value="${esc(l.th || 50)}"></label>`;
      else if (l.k === 'air')
        p = `<label>Название<input data-c="${i}:n" value="${esc(l.n || 'Зазор')}"></label><label>Толщина, мм<input type="number" data-c="${i}:th" value="${esc(l.th || 0)}"></label>`;
      else
        p = `<label>Материал<select data-c="${i}:m">${opt(
          Object.keys(MATS).map(m => [m, m]),
          l.m
        )}</select></label><label>Толщина, мм<input type="number" data-c="${i}:th" value="${esc(l.th || 0)}"></label>`;
      return `<div class="ctrow"><span class="sw" style="background:${safeCol(ctLayerColor(l), '#d6d3cc')}"></span><select data-c="${i}:k" aria-label="Вид слоя">${opt(
        Object.entries(CTK),
        l.k
      )}</select><div class="ctp">${p}</div><div class="ctb"><button class="btn" data-cm="${i}:-1" title="Выше">↑</button><button class="btn" data-cm="${i}:1" title="Ниже">↓</button><button class="btn" data-cd="${i}" title="Копировать слой">⧉</button><button class="btn" data-cx="${i}" title="Удалить">×</button></div></div>`;
    })
    .join('');
  const L = lib();
  const chips = [
    ...L.mats.map(x => ['mats', x.id, `Материал: ${x.n} · ${x.rho} кг/м³`]),
    ...L.boards.map(x => ['boards', x.id, `Лист: ${x.n} · ${x.th} мм · ${x.kgm2} кг/м²`]),
    ...L.profs.map(x => ['profs', x.id, `Профиль: ${x.n} · ${x.depth} мм`]),
    ...L.ins.map(x => ['ins', x.id, `Утеплитель: ${x.n} · ${x.rho} кг/м³`])
  ];
  return `<div class="fl">Шаблон</div><div class="btnrow"><select id="ctTpl"><option value="">— загрузить готовый состав —</option>${opt(
    Object.entries(CTPL).map(([k, v]) => [k, v.n]),
    ''
  )}</select><span class="hint">заменит слои этого типа</span></div><!--bu-->
  <div class="fl">Слои от стороны А к стороне Б</div><div class="ctl">${rows}</div>
  <div class="btnrow">${Object.entries(CTK)
    .map(([k, n]) => `<button class="btn" data-ca="${k}">+ ${n}</button>`)
    .join('')}</div>
  <div class="fl">Усиление дверных проёмов</div><div class="btnrow"><select data-w="dr">${opt(
    Object.entries(RFK).map(([k, n]) => [k, `${n} · до ${RFLIM[k]} кг`]),
    t.dr || 'wood'
  )}</select></div>
  <details class="ctlibbox"><summary class="fl" style="cursor:pointer">Библиотека проекта: свои материалы, листы, профили, утеплители</summary>
    <div class="ctchips">${chips.map(([g, id, n]) => `<span>${esc(n)}<button class="btn" data-libx="${g}:${id}" title="Удалить">×</button></span>`).join('') || '<span class="hint">пока пусто</span>'}</div>
    <div class="ctlib">
      <label>Что добавить<select id="libK">${opt(
        [
          ['boards', 'Лист / плиту'],
          ['profs', 'Профиль / брус'],
          ['mats', 'Материал слоя'],
          ['ins', 'Утеплитель']
        ],
        'boards'
      )}</select></label>
      <label>Название<input id="libN" placeholder="например, ГКЛ Гипрок 12,5"></label>
      <label>Толщина / глубина, мм<input id="libT" type="number" value="12.5"></label>
      <label>Масса: кг/м² (лист), кг/м (профиль), кг/м³<input id="libM" type="number" value="9"></label>
      <label>Ширина листа / полка профиля, мм<input id="libW" type="number" value="1200"></label>
      <label>Длина листа, мм / макс. высота каркаса<input id="libL" type="number" value="2500"></label>
      <label>Класс материала / вид профиля<select id="libC">${opt(
        [
          ...Object.entries(MAT_CLS),
          ['stud', 'Профиль: стойка + направляющая'],
          ['furring', 'Профиль: на подвесах'],
          ['wood', 'Профиль: деревянный']
        ],
        'stud'
      )}</select></label>
      <label>Цвет<input id="libCol" type="color" value="#d6d3cc"></label>
      <button class="btn pri" id="libAdd">Добавить в библиотеку</button>
    </div>
  </details>`.replace('<!--bu-->', () => buHTML(t)); // the form is built of escaped pieces (buHTML)
}
/** Per m² materials of a custom type (shown in the dialog; the specification uses the same rules). */
function ctConsHTML(t, ct) {
  const rows = [];
  const L = ct.layers;
  L.forEach((l, i) => {
    if (l.cls === 'gkl') rows.push([`${l.m}`, 1.05, 'м²']);
  });
  for (const l of L)
    if (l.frame) {
      rows.push([`${l.prof.n.split(' + ')[0]} — стойки, шаг ${l.step}`, 1000 / l.step, 'м']);
      rows.push([`${l.prof.track} — направляющие`, 0.7, 'м']);
      if (l.fix === 'brackets' || l.prof.kind === 'furring')
        rows.push([l.prof.vib ? 'Виброподвес' : 'Подвес прямой', 1e6 / (l.step * (l.bstep || 800)), 'шт']);
      if (l.ins) rows.push([`${l.ins.n}, ${l.insTh} мм`, 1, 'м²']);
    } else if (l.insu) rows.push([`${l.m}, ${l.th} мм`, 1, 'м²']);
  const nB = L.filter(l => l.cls === 'gkl').length;
  if (nB) {
    rows.push(['Шурупы для листов (≈ 13 / 29 шт на слой)', L.filter(l => l.cls === 'gkl').length * 21, 'шт']);
    rows.push(['Лента армирующая', 1.5, 'м'], ['Шпаклёвка для стыков', 0.6 * nB, 'кг']);
  }
  for (const l of L)
    if (!(l.cls === 'gkl' || l.frame || l.insu || l.cls === 'air'))
      rows.push([
        `${l.m}, ${fmt(l.th)} мм`,
        (MATS[l.m] || {}).cls === 'plas' ? 1 : l.th / 1000,
        (MATS[l.m] || {}).cls === 'plas' ? 'м²' : 'м³'
      ]);
  const r2 = v => Math.round(v * 100) / 100;
  return `<div><div class="sech" style="margin-bottom:6px">Расход на 1 м² (ориентир.)</div><div class="cons">${rows
    .map(r => `<span>${esc(r[0])}</span><span>${r2(r[1])} ${esc(r[2])}</span>`)
    .join('')}</div></div>`;
}
function ctBind(el, t, commit, rer) {
  const q = s => el.querySelectorAll(s);
  const NEW = {
    board: () => ({ k: 'board', b: 'gkl125' }),
    frame: () => ({ k: 'frame', p: 'ps75', step: 600, ins: 'mw37' }),
    ins: () => ({ k: 'ins', i: 'rw45', th: 50 }),
    mat: () => ({ k: 'mat', m: 'Газобетон D500', th: 100 }),
    air: () => ({ k: 'air', th: 20, n: 'Зазор' })
  };
  q('[data-c]').forEach(
    inp =>
      (inp.onchange = () => {
        const [i, f] = inp.dataset.c.split(':');
        const L = t.layers[+i];
        pushUndo();
        if (f === 'k') {
          t.layers[+i] = NEW[inp.value]();
        } else {
          let v = inp.value;
          if (['step', 'bstep', 'th', 'insTh', 'bz', 'bn'].includes(f)) v = Math.max(0, parseFloat(v) || 0);
          L[f] = v;
          if (f === 'p' && profsAll()[v] && profsAll()[v].kind === 'furring') L.fix = 'brackets';
        }
        commit();
      })
  );
  // the form «Основа и нарост на каркасе»: the base layer in place, a side through setBuildup (wall-types.js)
  q('[data-bu]').forEach(inp => {
    const run = () => {
      const [k, f] = inp.dataset.bu.split(':');
      const base = wallBaseOf(t);
      if (!base) return;
      const num = ['th', 'step', 'n'].includes(f) ? parseFloat(inp.value) : null;
      if (num != null && !(num > 0)) return;
      pushUndo();
      if (k === 'base') t.layers[base.i0][f] = num ?? inp.value;
      else {
        const cur = (buildupOf(t) || {})[k];
        if (f === 'on') setBuildup(t, k, inp.checked ? BU_DEF() : null);
        else if (f === 'reset') setBuildup(t, k, { ...BU_DEF(), th: cur ? cur.th : 200 });
        else if (cur) {
          // the bracket follows the new gap (buildupBrk)
          const s = { ...cur, [f]: num ?? inp.value };
          delete s.brk;
          setBuildup(t, k, s);
        }
      }
      commit();
    };
    if (inp.tagName === 'BUTTON') inp.onclick = run;
    else inp.onchange = run;
  });
  q('[data-cm]').forEach(
    b =>
      (b.onclick = () => {
        const [i, d] = b.dataset.cm.split(':').map(Number);
        const j = i + d;
        if (j < 0 || j >= t.layers.length) return;
        pushUndo();
        [t.layers[i], t.layers[j]] = [t.layers[j], t.layers[i]];
        commit();
      })
  );
  q('[data-cd]').forEach(
    b =>
      (b.onclick = () => {
        const i = +b.dataset.cd;
        pushUndo();
        t.layers.splice(i + 1, 0, JSON.parse(JSON.stringify(t.layers[i])));
        commit();
      })
  );
  q('[data-cx]').forEach(
    b =>
      (b.onclick = () => {
        if (t.layers.length < 2) return;
        pushUndo();
        t.layers.splice(+b.dataset.cx, 1);
        commit();
      })
  );
  q('[data-ca]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        t.layers.push(NEW[b.dataset.ca]());
        commit();
      })
  );
  const tpl = el.querySelector('#ctTpl');
  if (tpl)
    tpl.onchange = () => {
      if (!tpl.value) return;
      pushUndo();
      t.layers = JSON.parse(JSON.stringify(CTPL[tpl.value].layers));
      if (CTPL[tpl.value].ac) t.ac = CTPL[tpl.value].ac;
      else delete t.ac;
      if (/^Своя стена/.test(t.name)) t.name = CTPL[tpl.value].n;
      commit();
    };
  q('[data-libx]').forEach(
    b =>
      (b.onclick = () => {
        const [g, id] = b.dataset.libx.split(':');
        pushUndo();
        lib()[g] = lib()[g].filter(x => x.id !== id);
        commit();
      })
  );
  const add = el.querySelector('#libAdd');
  if (add)
    add.onclick = () => {
      const v = s => el.querySelector(s).value;
      const g = v('#libK'),
        n = v('#libN').trim();
      if (!n) {
        log('Укажите название', true);
        return;
      }
      const T = parseFloat(v('#libT')) || 0,
        M = parseFloat(v('#libM')) || 0,
        W = parseFloat(v('#libW')) || 0,
        Ln = parseFloat(v('#libL')) || 0,
        C = v('#libC'),
        col = v('#libCol');
      const id = 'u' + Date.now().toString(36);
      pushUndo();
      if (g === 'boards') lib().boards.push({ id, n, th: T || 12.5, kgm2: M || 9, w: W || 1200, l: Ln || 2500, col });
      else if (g === 'profs')
        lib().profs.push({
          id,
          n,
          kind: ['stud', 'furring', 'wood'].includes(C) ? C : 'stud',
          depth: T || 75,
          fl: W || 50,
          kgm: M || 0.8,
          track: C === 'wood' ? n : `направляющая к «${n}»`,
          maxH: Ln || 4000
        });
      else if (g === 'ins') lib().ins.push({ id, n, rho: M || 40, col });
      else lib().mats.push({ id, n, cls: MAT_CLS[C] ? C : 'block', rho: M || 1600, col });
      registerLib();
      log(`В библиотеку добавлено: ${n}`);
      commit();
    };
}
