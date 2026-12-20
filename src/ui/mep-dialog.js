/**
 * ui/mep-dialog.js
 *
 * Engineering dialog (groups, panel, collector).
 */
import { ceilSet } from '../blocks/building/index.js';
import { defineTools } from '../blocks/commands/index.js';
import {
  WIRE_PALETTE,
  elecGroupPhase,
  elecGroupWireColor,
  elecGroupsSet,
  elecReserveSet,
  furnSocketW,
  isLV,
  renderPanelTab,
  wireColorWarn
} from '../blocks/electrical/index.js';
import {
  NV_TIGHT,
  nvTightName,
  ventCurSet,
  ventFlexMaxSet,
  ventOffDel,
  ventOffPut,
  ventOffSet,
  ventSystemsPush,
  ventSystemsSplice,
  ventVmaxSet
} from '../blocks/hvac/index.js';
import { renderCollTab } from '../blocks/plumbing/index.js';
import {
  BREAKERS,
  CABLES,
  CABLE_MAXA,
  DEVK,
  GPAL,
  VKCOL,
  VKINDS,
  brkA,
  cableMm,
  ductLen,
  ductVel,
  ensureGroup,
  groupPhases,
  methodZ,
  secTxt,
  wireLen
} from '../blocks/routing/index.js';
import { esc, escNum, log, openWindow } from '../blocks/uikit/index.js';
import { selChanged } from '../blocks/view2d/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S, visible } from '../core/document.js';
import { $ } from '../core/env.js';
import { fmt, fmtNum } from '../core/geom.js';
import { changed, pushUndo } from '../core/history.js';
import { selSet } from '../core/model-api.js';
import { query } from '../core/query.js';
import { XT } from '../core/xt.js';
import { openWT } from './wall-types-dialog.js';

/* engineering dialog */
let mepTab = 'el';
const MEP_TABS = [
  { k: 'el', n: 'Электрика' },
  { k: 'vt', n: 'Вентиляция' },
  { k: 'panel', n: 'Щит' },
  { k: 'coll', n: 'Коллектор' },
  { k: 'gen', n: 'Общие' }
];
/** Builds the «Инженерные системы» window once, on the first call (the frame code loads after the start-up code): one row of tabs, the body is #mepbody. */
function mepWindow() {
  if ($('#mepdlg')) return;
  openWindow({
    id: 'mepdlg',
    title: 'Инженерные системы',
    size: 'xl',
    cls: 'mepwin',
    closeId: 'mepClose',
    tabs: MEP_TABS,
    tab: mepTab,
    onTab: k => {
      mepTab = k;
      renderMEP();
    },
    body: '<div class="mepb" id="mepbody"></div>'
  });
}
/** Opens the engineering window on the tab `t` (the last tab when omitted). */
export function openMEP(t) {
  if (t) mepTab = t;
  mepWindow();
  $('#mepdlg').hidden = false;
  renderMEP();
}
export function groupStats() {
  const st = new Map();
  const g = n => {
    if (!st.has(n)) st.set(n, { P: 0, n: 0, L: 0, ids: [] });
    return st.get(n);
  };
  for (const e of S.ents) {
    if (e.type === 'dev' && e.group != null && DEVK[e.kind] && DEVK[e.kind].f !== 'vterm' && !isLV(e)) {
      const s = g(e.group);
      s.P += (+e.pw || 0) + furnSocketW(e);
      s.n++;
      s.ids.push(e.id);
    }
    // an element with the hook groupLoad (a LED strip) takes power from its group: it is counted like a device
    const XG = XT[e.type];
    if (XG && XG.groupLoad && e.group != null && visible(e)) {
      const w = XG.groupLoad(e);
      if (w > 0) {
        const s = g(e.group);
        s.P += w;
        s.n++;
        s.ids.push(e.id);
      }
    }
    if (e.type === 'wire') {
      const s = g(e.group);
      s.L += wireLen(e).total;
      s.ids.push(e.id);
    }
  }
  return st;
}
function groupCheck(gr, s) {
  const out = [],
    A = brkA(gr.brk),
    mm = cableMm(gr.cable),
    I = s.P / 230;
  if (A && mm && CABLE_MAXA[mm] && A > CABLE_MAXA[mm])
    out.push([
      'bad',
      `автомат ${A} А больше допустимого для ${String(mm).replace('.', ',')} мм² (${CABLE_MAXA[mm]} А)`
    ]);
  if (A && I > A) out.push(['bad', `ток ${fmtNum(I, 1)} А больше номинала`]);
  else if (A && I > A * 0.8) out.push(['warn', `загрузка ${Math.round((I / A) * 100)} %`]);
  if (!out.length) out.push(['ok', 'в норме']);
  return out;
}
/** Redraws the active tab of the engineering window. */
/**
 * The «Фаза» cell of a group row with a three-phase input (TASK-ph1): «авто (Lx)» — spread by the power (`groupPhases`), L1…L3 — by hand.
 * @param {object} gr group
 * @param {{ph: Map<number, number>}} GP `groupPhases`
 * @returns {string} HTML
 */
function groupPhaseCell(gr, GP) {
  const cur = +gr.ph >= 1 && +gr.ph <= 3 ? +gr.ph : 0;
  const opts = [
    [0, cur ? 'авто' : `авто (L${GP.ph.get(gr.n) || 1})`],
    [1, 'L1'],
    [2, 'L2'],
    [3, 'L3']
  ];
  return `<td><select data-gph="${escNum(gr.n)}" aria-label="Фаза группы">${opts.map(([v, t]) => `<option value="${escNum(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></td>`;
}
/** The «Провода» cell of a group row: the colour assigned to the wires of the group (auto / palette / own) and a ⚠ for a colour that is hardly seen. */
function wcCell(gr) {
  const wc = gr.wc || '';
  const inPal = WIRE_PALETTE.some(([, h]) => h === wc);
  const opts = [
    ['', 'авто'],
    ...WIRE_PALETTE.map(([n, h]) => [h, n + (wireColorWarn(h) ? ' ⚠' : '')]),
    ['custom', 'свой…']
  ];
  const cur = !wc ? '' : inPal ? wc : 'custom';
  const w = wc ? wireColorWarn(wc) : '';
  return `<span class="wcc"><select data-wc="1" aria-label="Цвет проводов группы">${opts.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select> <input type="color" data-nopal data-wc2="1" value="${safeCol(wc || '#888888', '#888888')}" aria-label="Свой цвет проводов"${cur === 'custom' ? '' : ' hidden'}>${w ? ` <span class="warn" title="${esc(w)}">⚠</span>` : ''}</span>`;
}
export function renderMEP() {
  mepWindow();
  document.querySelectorAll('#mepdlg [data-wtab]').forEach(b => {
    const on = b.dataset.wtab === mepTab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  });
  const el = $('#mepbody');
  el.classList.toggle('collmode', mepTab === 'coll');
  if (mepTab === 'panel') {
    renderPanelTab(el);
    return;
  }
  if (mepTab === 'coll') {
    renderCollTab(el);
    return;
  }
  if (mepTab === 'el') {
    const st = groupStats();
    // the phase of a group with a three-phase input (TASK-ph1)
    const GP = groupPhases(st);
    el.innerHTML = `<p class="hint">Группы — линии квартирного щита. Устройства и трассы получают группу при установке (опция «Группа» в команде). Ток считается по сумме мощностей устройств при 230 В. Проверка сечения медного кабеля при скрытой прокладке по типовой практике: 1,5 мм² — автомат до 10 А, 2,5 мм² — до 16 А, 4 мм² — до 25 А, 6 мм² — до 32 А.</p>
    <div class="tblwrap"><table class="mtbl"><thead><tr><th>№</th><th>Название</th><th>Автомат</th><th>Кабель</th><th>Цвет</th><th title="Цвет проводов группы: на плане, в 3D, в потоке, на схеме щита и в ведомостях">Провода</th>${GP.ph3 ? '<th title="Фаза группы при трёхфазном вводе: авто — по мощности с выравниванием фаз">Фаза</th>' : ''}<th class="n">Устр.</th><th class="n">P, Вт</th><th class="n">I, А</th><th class="n">Кабель, м</th><th>Проверка</th><th></th></tr></thead><tbody>${S.elec.groups
      .map(gr => {
        const s = st.get(gr.n) || { P: 0, n: 0, L: 0, ids: [] };
        return `<tr data-g="${esc(gr.n)}"><td class="n">${esc(gr.n)}</td><td><input data-k="name" value="${esc(gr.name)}" aria-label="Название группы"></td><td><select data-k="brk">${BREAKERS.map(b => `<option ${b === gr.brk ? 'selected' : ''}>${b}</option>`).join('')}</select></td><td><select data-k="cable">${CABLES.map(c => `<option ${c === gr.cable ? 'selected' : ''}>${c}</option>`).join('')}</select></td><td><input type="color" data-nopal data-k="col" value="${safeCol(gr.col, '#888888')}" aria-label="Цвет группы"></td><td>${wcCell(gr)}</td>${GP.ph3 ? groupPhaseCell(gr, GP) : ''}<td class="n">${esc(s.n)}</td><td class="n">${Math.round(s.P)}</td><td class="n">${fmtNum(s.P / 230, 1)}</td><td class="n">${fmtNum(s.L / 1000, 1)}</td><td>${groupCheck(
          gr,
          s
        )
          .map(([c, t]) => `<span class="${c}">${t}</span>`)
          .join(
            '<br>'
          )}</td><td><button class="btn" data-del="${esc(gr.n)}" aria-label="Удалить группу" ${s.n || s.L ? 'disabled title="Группа используется"' : ''}>×</button></td></tr>`;
      })
      .join('')}</tbody></table></div>
    ${GP.ph3 ? `<p class="hint" id="mepPhases">Нагрузка фаз: L1 ${fmtNum(GP.load[0] / 1000, 2)} · L2 ${fmtNum(GP.load[1] / 1000, 2)} · L3 ${fmtNum(GP.load[2] / 1000, 2)} кВт, перекос ${Math.round(GP.skew)} % ((макс − мин) / макс).</p>` : ''}
    <div class="btnrow mep-row"><button class="btn" id="mepAddG">+ Группа</button><label class="fl mep-fl">Запас кабеля на каждое подключение, мм <input type="number" id="mepRes" class="mep-num" value="${esc(S.elec.reserve)}"></label></div>`;
    el.querySelectorAll('tr[data-g] [data-k]').forEach(
      inp =>
        (inp.onchange = () => {
          const gr = S.elec.groups.find(x => x.n === +inp.closest('tr').dataset.g);
          if (!gr) return;
          pushUndo();
          const k = inp.dataset.k;
          const old = gr.cable;
          gr[k] = inp.value;
          if (k === 'cable')
            S.ents.forEach(e => {
              if (e.type === 'wire' && e.group === gr.n && e.cable === old) e.cable = gr.cable;
            });
          changed();
          renderMEP();
        })
    );
    el.querySelectorAll('tr[data-g] [data-wc], tr[data-g] [data-wc2]').forEach(
      inp =>
        (inp.onchange = () => {
          const n = +inp.closest('tr').dataset.g;
          let v = inp.value;
          if (v === 'custom') {
            const c = inp.closest('tr').querySelector('[data-wc2]');
            c.hidden = false;
            v = c.value;
          }
          pushUndo();
          elecGroupWireColor(n, v);
          changed();
          renderMEP();
        })
    );
    el.querySelectorAll('[data-gph]').forEach(
      sl =>
        (sl.onchange = () => {
          pushUndo();
          elecGroupPhase(+sl.dataset.gph, +sl.value || 0);
          changed();
          renderMEP();
        })
    );
    el.querySelectorAll('[data-del]').forEach(
      b =>
        (b.onclick = () => {
          pushUndo();
          elecGroupsSet(S.elec.groups.filter(x => x.n !== +b.dataset.del));
          changed();
          renderMEP();
        })
    );
    $('#mepAddG').onclick = () => {
      pushUndo();
      const n = Math.max(0, ...S.elec.groups.map(x => x.n)) + 1;
      ensureGroup(n);
      changed();
      renderMEP();
    };
    $('#mepRes').onchange = e => {
      pushUndo();
      elecReserveSet(Math.max(0, parseFloat(e.target.value) || 0));
      changed();
      renderMEP();
    };
  } else if (mepTab === 'vt') {
    const stat = new Map();
    for (const s of S.vent.systems) stat.set(s.id, { q: 0, n: 0, L: 0 });
    for (const e of S.ents) {
      if (e.type === 'dev' && e.sys && stat.has(e.sys)) {
        const r = stat.get(e.sys);
        r.q += +e.flow || 0;
        r.n++;
      }
      if (e.type === 'duct' && stat.has(e.sys)) stat.get(e.sys).L += ductLen(e);
    }
    const fast = query('duct', e => ductVel(e) > (S.vent.vmax || 4));
    el.innerHTML = `<p class="hint">Система объединяет воздуховоды и решётки одного назначения. Скорость в воздуховоде считается из расхода и сечения; для жилых помещений обычно держат до 3–4 м/с в ответвлениях, чтобы не было шума.</p>
    <div class="tblwrap"><table class="mtbl"><thead><tr><th title="Показывать систему на плане и в 3D">Вид</th><th>Обозначение</th><th>Название</th><th>Тип</th><th>Цвет</th><th title="Класс герметичности по СП 60.13330.2020 (НЕВАТОМ, стр. 15): попадает в свойства воздуховода и спецификацию">Класс герм.</th><th class="n">Устройств</th><th class="n">Σ расход, м³/ч</th><th class="n">Воздуховоды, м</th><th></th></tr></thead><tbody>${S.vent.systems
      .map((s, i) => {
        const r = stat.get(s.id);
        return `<tr data-s="${i}"><td><input type="checkbox" data-voff="${esc(s.id)}" ${S.vent.off && S.vent.off[s.id] ? '' : 'checked'} aria-label="Показывать ${esc(s.id)}"></td><td><input data-k="id" class="mep-id" value="${esc(s.id)}" aria-label="Обозначение"></td><td><input data-k="name" value="${esc(s.name)}" aria-label="Название"></td><td><select data-k="kind">${VKINDS.map(k => `<option ${k === s.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></td><td><input type="color" data-nopal data-k="col" value="${safeCol(s.col, '#888888')}" aria-label="Цвет"></td><td><select data-k="tight" aria-label="Класс герметичности"><option value="">—</option>${Object.keys(
          NV_TIGHT
        )
          .map(k => `<option value="${esc(k)}" ${k === s.tight ? 'selected' : ''}>${esc(nvTightName(k))}</option>`)
          .join(
            ''
          )}</select></td><td class="n">${esc(r.n)}</td><td class="n">${Math.round(r.q)}</td><td class="n">${fmtNum(r.L / 1000, 1)}</td><td><button class="btn" data-del="${i}" ${r.n || r.L ? 'disabled title="Система используется"' : ''} aria-label="Удалить систему">×</button></td></tr>`;
      })
      .join('')}</tbody></table></div>
    <div class="btnrow mep-row"><button class="btn" id="mepAddS">+ Система</button><button class="btn" id="mepStdCol" title="Приток — синий, вытяжка — красный, подача кондиционера — малиновый, забор — голубой">Цвета по стандарту</button><label class="fl mep-fl" title="Длиннее — замечание в проверках">Гибкая подводка до, мм <input type="number" step="100" id="mepFlex" class="mep-num" value="${escNum(S.vent.flexMax, 3000) || 3000}"></label><label class="fl mep-fl">Предельная скорость, м/с <input type="number" step="0.5" id="mepV" class="mep-num" value="${escNum(S.vent.vmax, '')}"></label></div>
    ${fast.length ? `<div><div class="sech mep-sech">Скорость выше предела</div><div class="tblwrap"><table class="mtbl"><tbody>${fast.map(e => `<tr data-sel="${escNum(e.id)}"><td>${esc(e.sys)} · ${secTxt(e)}</td><td class="n">${fmt(e.flow)} м³/ч</td><td class="n bad">${fmtNum(ductVel(e), 2)} м/с</td><td>увеличьте сечение</td></tr>`).join('')}</tbody></table></div></div>` : '<div class="ok">Скорость во всех воздуховодах в пределе.</div>'}`;
    el.querySelectorAll('tr[data-s] [data-k]').forEach(
      inp =>
        (inp.onchange = () => {
          const s = S.vent.systems[+inp.closest('tr').dataset.s];
          pushUndo();
          const k = inp.dataset.k;
          if (k === 'id') {
            const v = inp.value.trim();
            if (!v || S.vent.systems.some(x => x !== s && x.id === v)) {
              renderMEP();
              return;
            }
            S.ents.forEach(e => {
              if (e.sys === s.id) e.sys = v;
            });
            if (S.vent.cur === s.id) ventCurSet(v);
            s.id = v;
          } else {
            s[k] = inp.value;
            if (k === 'kind' && VKCOL[inp.value]) s.col = VKCOL[inp.value];
          }
          changed();
          renderMEP();
        })
    );
    el.querySelectorAll('[data-del]').forEach(
      b =>
        (b.onclick = () => {
          pushUndo();
          ventSystemsSplice(+b.dataset.del, 1);
          changed();
          renderMEP();
        })
    );
    el.querySelectorAll('tr[data-sel]').forEach(
      tr =>
        (tr.onclick = () => {
          selSet([+tr.dataset.sel]);
          selChanged();
          $('#mepdlg').hidden = true;
        })
    );
    $('#mepAddS').onclick = () => {
      pushUndo();
      let i = 2;
      while (S.vent.systems.some(x => x.id === 'П' + i)) i++;
      ventSystemsPush({ id: 'П' + i, name: 'Приток', kind: 'Приток', col: GPAL[(i + 3) % GPAL.length] });
      changed();
      renderMEP();
    };
    el.querySelectorAll('[data-voff]').forEach(
      c =>
        (c.onchange = () => {
          pushUndo();
          ventOffSet({ ...(S.vent.off || {}) });
          if (c.checked) ventOffDel(c.dataset.voff);
          else ventOffPut(c.dataset.voff, true);
          changed();
        })
    );
    $('#mepStdCol').onclick = () => {
      pushUndo();
      for (const x of S.vent.systems) if (VKCOL[x.kind]) x.col = VKCOL[x.kind];
      changed();
      renderMEP();
    };
    $('#mepFlex').onchange = e => {
      pushUndo();
      ventFlexMaxSet(Math.max(500, parseFloat(e.target.value) || 3000));
      changed();
    };
    $('#mepV').onchange = e => {
      pushUndo();
      ventVmaxSet(Math.max(0.5, parseFloat(e.target.value) || 4));
      changed();
      renderMEP();
    };
  } else {
    el.innerHTML = `<div class="form"><label>Высота потолка, мм<input type="number" id="mepCeil" value="${esc(S.ceil)}"></label></div><p class="hint">Потолочные светильники и решётки ставятся на эту отметку. Трассы «за потолком» идут на 100 мм ниже, «в штробе» — на 150 мм ниже потолка, «в полу» — в стяжке на отметке 30 мм.</p><div class="btnrow"><button class="btn pri" id="mepApplyCeil">Применить к потолочным устройствам и трассам</button></div>`;
    $('#mepCeil').onchange = e => {
      const v = parseFloat(e.target.value);
      if (v > 1000) {
        pushUndo();
        ceilSet(v);
        changed();
      }
    };
    $('#mepApplyCeil').onclick = () => {
      pushUndo();
      for (const e of S.ents) {
        if (e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].mount === 'ceil') e.z = S.ceil;
        if (e.type === 'wire') {
          e.z = methodZ(e.method);
          delete e.zu;
        }
      }
      changed();
      log('Отметки обновлены по высоте потолка');
    };
  }
}
/* ---------- tools ---------- */
defineTools({
  panel: {
    title: 'Щит: сборка, 3D, однолинейная схема, проверки и ведомость аппаратов · ЩИТСБОР',
    command: {
      t: 'ЩИТСБОР',
      m: () => {
        openMEP('panel');
        return null;
      },
      a: ['щитсбор', 'panelb']
    }
  },
  coll: {
    command: {
      t: 'КОЛЛЕКТОР',
      m: () => {
        openMEP('coll');
        return null;
      },
      a: ['coll', 'коллектор']
    }
  }
});

/** Wires this module to the page (the buttons that open the windows; the windows themselves are built on first open). Called once by app/boot.js. */
export function initMepDialog() {
  $('#bWT').onclick = () => openWT();
  $('#bMEP').onclick = () => openMEP();
}
