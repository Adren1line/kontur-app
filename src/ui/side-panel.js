/**
 * ui/side-panel.js
 *
 * Side panel: tools of the workspace, help, issues.
 */
import { renderAgent } from '../agent/panel.js';
import { byId, floorsState, lvCur, screedSet } from '../blocks/building/index.js';
import { issueActs, issuesFresh, issuesNow, validateSoon } from '../blocks/checks/index.js';
import { commandsState, wantsPoint } from '../blocks/commands/index.js';
import { SCALES, noteText } from '../blocks/drafting/index.js';
import {
  JOINTS,
  WCAT,
  autoWirePanel,
  catSwatch,
  elecColorBySet,
  elecConduitClipsSet,
  elecCoverSet,
  elecDefMethodSet,
  elecJointsSet,
  elecSockMethodSet,
  optimizeWiring,
  rerouteAll
} from '../blocks/electrical/index.js';
import { PLUMB_CATS, leakZones, leakZonesSet, plumbShow, plumbShowSet } from '../blocks/plumbing/index.js';
import { METHODS } from '../blocks/routing/index.js';
import { renderSpec } from '../blocks/spec/index.js';
import { esc, log } from '../blocks/uikit/index.js';
import { dirty, selChanged } from '../blocks/view2d/index.js';
import { V3, networkViewState, sceneState, setNV, setView, sync3D } from '../blocks/view3d/index.js';
import { ascaleSet, openViews, viewsList, vwOf } from '../blocks/views/index.js';
import { S, uiHooks, view } from '../core/document.js';
import { samplePts } from '../core/entity-geometry.js';
import { $ } from '../core/env.js';
import { clamp, fmt, plural, polyCentroid } from '../core/geom.js';
import { afterChange, changed, pushUndo, save } from '../core/history.js';
import { selSet } from '../core/model-api.js';
import { NV, NVN } from '../core/xt.js';
import { groupName, renderBrowser } from './browser-panel.js';
import { openCatalog } from './catalog.js';
import { renderLayers } from './layers-panel.js';
import { openMEP } from './mep-dialog.js';
import { OD, odRefresh } from './object-dialog.js';
import { openProfiles } from './profiles-dialog.js';
import { updateProps } from './properties.js';
import { revealCircle } from './reveal.js';
import { hideMenus, placePop, syncTools, tb } from './toolbar.js';
import { openWT } from './wall-types-dialog.js';
import { CMDHELP, DRAW_ROW, HELP, TT, WS, curWS, toolBtn } from './workspaces.js';

export function renderTools() {
  tb.innerHTML = '';
  const ws = WS.find(w => w.id === curWS) || WS[0];
  const mk = (c, tag = 'div') => {
    const d = document.createElement(tag);
    d.className = c;
    return d;
  };
  const top = mk('ttop'),
    main = mk('tmain'),
    grid = mk('tgrid'),
    fix = mk('tgrid tfix');
  main.appendChild(grid);
  const wb = document.createElement('button');
  wb.className = 'wsbtn';
  wb.id = 'wsBtn';
  wb.title = 'Раздел: ' + ws.n;
  wb.setAttribute('aria-label', 'Раздел: ' + ws.n);
  wb.textContent = ws.n + ' ▾';
  wb.dataset.ab = ws.ab;
  wb.onclick = ev => {
    ev.stopPropagation();
    const m = $('#wsmenu');
    const was = !m.hidden;
    hideMenus();
    m.hidden = true;
    if (!was) {
      const r = wb.getBoundingClientRect();
      if (formOf() === 'phone') placePop(m, r.right + 6, r.top);
      else {
        // desk and tablet: the list hangs under the plaque inside the left block (its width, its height; it scrolls inside)
        const col = tb.getBoundingClientRect();
        placePop(m, col.left + 4, r.bottom + 4);
        m.style.left = col.left + 4 + 'px';
        m.style.maxHeight =
          Math.max(120, Math.min(parseFloat(m.style.maxHeight) || 9999, col.bottom - r.bottom - 8)) + 'px';
      }
    }
  };
  top.appendChild(wb);
  const sep = g => {
    const s_ = document.createElement('div');
    s_.className = 'tsep';
    g.appendChild(s_);
  };
  (ws.g || [['', ws.tools.filter(t => t !== '|')]]).forEach(([cap, list], i) => {
    if (i) sep(grid);
    if (cap) {
      const c = document.createElement('div');
      c.className = 'tcap';
      c.textContent = cap;
      if (ws.gt && ws.gt[cap]) c.title = ws.gt[cap];
      grid.appendChild(c);
    }
    for (const t of list) grid.appendChild(toolBtn(t));
  });
  const lab = document.createElement('div');
  lab.className = 'tlab';
  lab.textContent = 'Общие';
  fix.appendChild(lab);
  // the row of the status bar: the same buttons in every section, stage and tab (DRAW_ROW: one list)
  DRAW_ROW.forEach(([cap, list], i) => {
    if (i) sep(fix);
    for (const t of list) {
      const b = toolBtn(t);
      b.dataset.rg = cap;
      fix.appendChild(b);
    }
  });
  // the section plaque and the common tools live in their own places of the frame (docs/UI-LAYOUT.md)
  const plaque = $('#wsPlaque'),
    scene = $('#sceneTools');
  if (plaque) {
    plaque.innerHTML = '';
    plaque.appendChild(top);
  } else tb.appendChild(top);
  tb.appendChild(main);
  if (scene) {
    scene.innerHTML = '';
    fix.removeChild(lab);
    scene.appendChild(fix);
  } else tb.appendChild(fix);
  syncTools();
}
/** Device form from <html data-form> (desk when not set). */
function formOf() {
  const de = document.documentElement;
  return (de && de.dataset && de.dataset.form) || 'desk';
}
/** Sets the width of the right panel (px); a width of 0 or less closes the panel. */
function sideW(w, save = true) {
  const app = $('#app');
  if (w <= 0) {
    app.classList.add('sidehide');
    $('#side').classList.remove('open');
  } else {
    app.style.setProperty('--sideW', clamp(w, 240, Math.min(720, window.innerWidth - 420)) + 'px');
  }
  if (save)
    try {
      localStorage.setItem('kontur-sideW', String(w));
    } catch (_) {}
}
/** Opens or closes the right panel (all forms); on a desktop the choice is remembered. */
function setSideOpen(on) {
  const side = $('#side');
  if (!side) return;
  side.classList.toggle('open', on);
  $('#app').classList.toggle('sidehide', !on);
  $('#sideTog').textContent = on ? '›' : '‹';
  if (on) renderBrowser(); // the list is filled after edits only: a freshly opened project had it empty
  try {
    localStorage.setItem('kontur-side-open', on ? '1' : '0');
  } catch (_) {}
}
/** Wires the right panel: the toggle, the width grip; the panel is closed unless it was left open. */
export function initSide() {
  let w = 300;
  try {
    const v = parseFloat(localStorage.getItem('kontur-sideW'));
    if (isFinite(v) && v >= 240) w = v;
  } catch (_) {}
  sideW(w, false);
  let open = false;
  try {
    open = localStorage.getItem('kontur-side-open') === '1';
  } catch (_) {}
  const side = $('#side');
  if (formOf() !== 'desk') open = false;
  side.classList.toggle('open', open);
  $('#app').classList.toggle('sidehide', !open);
  $('#sideTog').textContent = open ? '›' : '‹';
  // the panel opens as a circle from its button and closes back into it (ui/reveal.js); the phone sheet slides from below
  let wasOpen = open;
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(() => {
      const on = side.classList.contains('open');
      if (on === wasOpen) return;
      wasOpen = on;
      if (formOf() === 'phone') return;
      const tog = $('#sideTog'),
        alt = $('#bPanel');
      const btn = tog && tog.getClientRects().length ? tog : alt;
      revealCircle(side, btn, on, null);
    }).observe(side, { attributes: true, attributeFilter: ['class'] });
  const g = $('#sideGrip');
  let drag = false;
  const margin = () => parseFloat(getComputedStyle($('#app')).getPropertyValue('--mR')) || 0;
  g.addEventListener('pointerdown', e => {
    drag = true;
    g.classList.add('drag');
    $('#app').classList.add('side-drag'); // what stands beside the panel follows the grip at once (CSS)
    g.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  g.addEventListener('pointermove', e => {
    if (!drag) return;
    const w_ = window.innerWidth - e.clientX - margin();
    $('#app').style.setProperty('--sideW', clamp(w_, 240, Math.min(720, window.innerWidth - 420)) + 'px');
  });
  g.addEventListener('pointerup', e => {
    if (!drag) return;
    drag = false;
    g.classList.remove('drag');
    $('#app').classList.remove('side-drag');
    sideW(window.innerWidth - e.clientX - margin());
  });
  g.addEventListener('dblclick', () => sideW(300));
  $('#sideTog').onclick = () => setSideOpen(!side.classList.contains('open'));
  // a tap outside the panel closes it where it covers the field (tablet)
  document.addEventListener('pointerdown', e => {
    const f = formOf();
    if (f !== 'tablet' || !side.classList.contains('open')) return;
    if (e.target.closest('#side,#sideTog,.pop,.modal')) return;
    setSideOpen(false);
  });
}
export function renderWS() {
  const el = $('#secWS');
  if (!el) return;
  const ws = WS.find(w => w.id === curWS) || WS[0];
  if (uiHooks.stageBtn) uiHooks.stageBtn();
  if (ws.id === 'proj' && uiHooks.wsPanel) return uiHooks.wsPanel(el);
  let a = '';
  if (ws.id === 'arch') a = `<button class="btn" data-wa="wt">Типы стен…</button>`;
  if (ws.id === 'gkl')
    a = `<button class="btn" data-wa="wt">Типы стен…</button><button class="btn" data-wa="iss">Проверить нагрузки</button>`;
  const MEPW = ws.id === 'elec' || ws.id === 'plumb' || ws.id === 'hvac';
  if (MEPW) {
    const nvb = `<button class="btn ${NV.on ? 'pri' : ''}" data-wa="nv">${NV.on ? 'Вид сетей: вкл' : 'Вид сетей'}</button>`;
    a =
      nvb +
      (ws.id === 'elec'
        ? `<button class="btn" data-wa="el">Группы…</button><button class="btn" data-wa="panel">Щит…</button>`
        : ws.id === 'plumb'
          ? `<button class="btn" data-wa="coll">Коллектор…</button>`
          : `<button class="btn" data-wa="vt">Вентиляция…</button>`);
  }
  if (ws.id === 'views') a = `<button class="btn pri" data-wa="views">Все виды…</button>`;
  if (ws.id === 'int') a = `<button class="btn" data-wa="prof">Сечения профилей…</button>`;
  let h = `<div class="sech">${esc(ws.n)}</div>${a ? `<div class="btnrow">${a}</div>` : ''}`;
  if (ws.id === 'draft' && uiHooks.stageHtml) h = uiHooks.stageHtml() + h;
  if (NV.on || MEPW) {
    if (NV.on)
      h += `<div class="hint">Системы в «Виде сетей»:</div><div class="chips">${Object.entries(NVN)
        .map(
          ([k, [n, c]]) =>
            `<button class="chipb ${NV.f[k] ? 'on' : ''}" data-nv="${k}" style="--c:${c}" ${NV.on ? '' : 'disabled title="Включите «Вид сетей»"'}>${n}</button>`
        )
        .join('')}</div>`;
    if (ws.id === 'plumb')
      h += `<div class="hint">Показ приборов по категориям:</div><div class="chips">${Object.entries(PLUMB_CATS)
        .map(
          ([k, c]) =>
            `<button class="chipb ${plumbShow[k] ? 'on' : ''}" data-pc="${esc(k)}" style="--c:${esc(c.col)}" title="${esc(c.full)}">${esc(c.n)}</button>`
        )
        .join(
          ''
        )}<button class="chipb ${leakZones.on ? 'on' : ''}" data-lz="1" style="--c:#2896ff" title="Зона контроля датчиков протечки (радиус — допущение программы, не из паспорта)">Зоны протечек</button></div>`;
    if (ws.id === 'elec')
      h += `<div class="btnrow"><button class="btn pri" id="wsOptW" title="Пересоздаёт проводку: щит → выключатель → светильники шлейфом по клавишам; розетки — отдельными линиями. Ctrl+Z — вернуть.">Оптимизировать проводку</button><button class="btn" id="wsAutoW">Дотянуть до щита</button><button class="btn" id="wsReroute" title="Трассы зафиксированы: скрытие слоёв и правка архитектуры их не меняют. Пересчитать все по текущей архитектуре.">Перетрассировать все</button></div><details class="wsset"><summary class="sech">Настройки проводки</summary><label class="fl">Соединения проводов<select id="wsJoints" style="background:var(--canvas);border:1px solid var(--line);border-radius:4px;padding:4px 6px;color:var(--fg)">${Object.entries(
        JOINTS
      )
        .map(([k, v]) => `<option value="${k}" ${(S.elec.joints || 'fixture') === k ? 'selected' : ''}>${v}</option>`)
        .join('')}</select></label>`;
    if (ws.id === 'elec') {
      const sel_ = (id, opts, v) =>
        `<select id="${id}">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      h += `<label class="fl">Цвет проводов${sel_(
        'wsWcol',
        [
          ['kind', 'По назначению'],
          ['group', 'По группам щита'],
          ['assigned', 'По группам (назначенные цвета)']
        ],
        S.elec.colorBy || 'kind'
      )}</label>`;
      if ((S.elec.colorBy || 'kind') === 'kind')
        h += `<div class="wleg" title="Оттенок — по нагрузке на провод: чем больше мощность за ним, тем темнее">${Object.entries(
          WCAT
        )
          .map(([k, c]) => `<span><i style="background:${catSwatch(k)}"></i>${esc(c.n)}</span>`)
          .join('')}</div><p class="hint">Светлее — меньше нагрузка, темнее — больше.</p>`;
      h += `<label class="fl">Прокладка автотрасс${sel_(
        'wsDefM',
        Object.entries(METHODS).map(([k, m]) => [k, m.n]),
        S.elec.defMethod || 'ceil'
      )}</label><label class="fl" title="Защитный слой арматуры в монолите, мм">Защитный слой, мм <input type="number" id="wsCover" value="${fmt(S.elec.cover ?? 25)}"></label>`;
      h += `<label class="fl">Розеточные линии${sel_(
        'wsSockM',
        Object.entries(METHODS).map(([k, m]) => [k, m.n]),
        S.elec.sockMethod || 'floor'
      )}</label>`;
      h += `<label class="fl" title="Держатели с защёлкой Ø16–32 по плите (за потолком, в стяжке): ряд стык в стык, до изгиба перескока на 20 мм, на изгибе нет. Выключено — прежние дюбель-хомуты и гребёнки."><input type="checkbox" id="wsClips" ${S.elec.conduitClips === false ? '' : 'checked'}> Держатели гофры</label>`;
      h += `<p class="hint">В «Виде сетей» провода показываются по монтажной трассе: гофра, опуски в стене, штробы, подрозетники, проходы через стены; конфликты — во вкладке «Проверки».</p></details>`;
    }
    if (ws.id === 'plumb')
      h += `<label class="fl">Стяжка пола над плитой, мм <input type="number" id="wsScreed" value="${fmt(S.x.screed || 0)}"></label>`;
  }
  if (ws.id === 'draft' || ws.id === 'views') {
    h += `<label class="fl">Масштаб аннотаций<select id="wsScale">${SCALES.map(x => `<option value="${x}" ${(S.x.ascale || 50) === x ? 'selected' : ''}>1:${x}</option>`).join('')}</select></label>`;
    h += `<div class="btnrow"><button class="btn" data-wa="dimst">Стили текста и размеров…</button></div>`;
  }
  if (ws.id === 'views') {
    const L = viewsList();
    h += `<div class="alist">${L.map(v => `<button data-vw="${esc(v.id)}"><span>${esc(v.name)} · 1:${vwOf(v).scale}</span></button>`).join('')}</div>`;
  }
  if (ws.id === 'draft') {
    const L = S.ents.filter(
      e =>
        ['note', 'sect', 'node'].includes(e.type) ||
        (e.meta && (e.meta.note || (e.meta.data || []).length || (e.meta.files || []).length))
    );
    h += `<details class="wsnotes"><summary class="sech">Выноски, узлы и заметки (${L.length})</summary>`;
    h += L.length
      ? `<div class="alist">${L.slice(0, 40)
          .map(
            e =>
              `<button data-sel="${esc(e.id)}"><span>${esc(e.type === 'note' ? 'Выноска: ' + noteText(e).slice(0, 40) : e.type === 'sect' ? 'Разрез ' + e.name : e.type === 'node' ? 'Узел ' + e.num + (e.title ? ' · ' + e.title : '') : groupName(e) + ' — ' + (e.meta.note || 'данные').slice(0, 30))}</span></button>`
          )
          .join('')}</div>`
      : '<div class="hint">Заметок и узлов пока нет.</div>';
    h += '</details>';
  }
  el.innerHTML = h;
  if (ws.id === 'draft' && uiHooks.stageBind) uiHooks.stageBind(el);
  el.querySelectorAll('[data-wa]').forEach(
    b =>
      (b.onclick = () => {
        const k = b.dataset.wa;
        if (k === 'wt') openWT();
        if (k === 'prof') openProfiles();
        if (k === 'cat') openCatalog();
        if (k === 'nv') setNV(!NV.on);
        if (k === 'iss') showTab('iss');
        if (['el', 'panel', 'coll', 'vt'].includes(k)) openMEP(k);
        if (k === 'views') openViews();
        if (k === 'dimst' && uiHooks.dimStyle) uiHooks.dimStyle();
      })
  );
  el.querySelectorAll('[data-nv]').forEach(
    b =>
      (b.onclick = () => {
        NV.f[b.dataset.nv] = !NV.f[b.dataset.nv];
        renderWS();
        if (V3.inited) sync3D();
        dirty();
      })
  );
  el.querySelectorAll('[data-pc]').forEach(
    b =>
      (b.onclick = () => {
        plumbShowSet(b.dataset.pc, !plumbShow[b.dataset.pc]);
        renderWS();
        if (V3.inited) sync3D();
        dirty();
      })
  );
  el.querySelectorAll('[data-lz]').forEach(
    b =>
      (b.onclick = () => {
        leakZonesSet(!leakZones.on);
        renderWS();
        dirty();
      })
  );
  el.querySelectorAll('[data-sel]').forEach(b => (b.onclick = () => selectAndShow(+b.dataset.sel)));
  const wj = $('#wsJoints');
  if (wj)
    wj.onchange = () => {
      pushUndo();
      elecJointsSet(wj.value);
      changed();
      renderWS();
      log(
        wj.value === 'wago'
          ? 'Ответвления в точках трассы — клеммы Wago, кабель режется'
          : 'Кабель цельный от точки до точки, соединения — в светильниках'
      );
    };
  {
    const sx = $('#wsScale');
    if (sx)
      sx.onchange = () => {
        pushUndo();
        ascaleSet(+sx.value);
        changed();
        renderWS();
        log(`Масштаб аннотаций 1:${S.x.ascale} — аннотативные тексты пересчитаны`);
      };
  }
  el.querySelectorAll('[data-vw]').forEach(
    b => (b.onclick = () => openViews(b.dataset.vw === 'plan' ? 'plan' : +b.dataset.vw))
  );
  const wc = $('#wsWcol');
  if (wc)
    wc.onchange = () => {
      pushUndo();
      elecColorBySet(wc.value);
      changed();
      if (V3.inited) sync3D(true);
      renderWS();
    };
  const dm = $('#wsDefM');
  if (dm)
    dm.onchange = () => {
      elecDefMethodSet(dm.value);
      save();
    };
  const cvr = $('#wsCover');
  if (cvr)
    cvr.onchange = () => {
      pushUndo();
      elecCoverSet(Math.max(5, parseFloat(cvr.value) || 25));
      changed();
    };
  const wcl = $('#wsClips');
  if (wcl)
    wcl.onchange = () => {
      pushUndo();
      elecConduitClipsSet(wcl.checked);
      changed();
    };
  const aw = $('#wsAutoW');
  if (aw) aw.onclick = () => autoWirePanel();
  const ow = $('#wsOptW');
  if (ow) ow.onclick = () => optimizeWiring();
  const rrw = $('#wsReroute');
  if (rrw) rrw.onclick = () => rerouteAll();
  const smm = $('#wsSockM');
  if (smm)
    smm.onchange = () => {
      elecSockMethodSet(smm.value);
      save();
    };
  const sc = $('#wsScreed');
  if (sc)
    sc.onchange = () => {
      pushUndo();
      screedSet(Math.max(0, parseFloat(sc.value) || 0));
      try {
        lvCur().top = -S.x.screed;
        floorsState.FSV = -1;
      } catch (_) {}
      changed();
      renderWS();
    };
  renderHelp();
}
export function renderHelp() {
  const el = $('#ctxHelp');
  if (!el) return;
  const n = commandsState.cmd && commandsState.cmd.name ? commandsState.cmd.name.replace(/^dev_/, '') : null;
  el.textContent = n && CMDHELP[n] ? CMDHELP[n] : n && TT[n] ? TT[n] : HELP[curWS] || '';
  const sh = $('#snapHelp');
  if (sh) sh.hidden = !(curWS === 'draft' || (commandsState.cmd && wantsPoint()));
}
export function selectAndShow(id) {
  const e = byId(id);
  if (!e) return;
  selSet([id]);
  const sp = samplePts(e);
  if (sp.length) {
    const c = polyCentroid(sp);
    view.x = c.x;
    view.y = c.y;
  }
  if (sceneState.viewMode === 'spec') setView('plan');
  selChanged();
  dirty();
}
/** Shows a tab: «Проект» and «Агент» in the right panel; «Проверки» and «Слои» are drop-downs of the header. */
export function showTab(t) {
  if (t === 'iss' || t === 'layers') {
    if (uiHooks.openDropdown) uiHooks.openDropdown(t);
    return;
  }
  document.querySelectorAll('.stabs button').forEach(x => x.classList.toggle('on', x.dataset.t === t));
  $('#secBrowser').hidden = t !== 'browser';
  if ($('#secAgent')) $('#secAgent').hidden = t !== 'agent';
  if (t === 'agent') renderAgent();
  if (t === 'browser') renderBrowser();
  setSideOpen(true);
}
export function renderIssues() {
  if (!issuesFresh()) validateSoon(false);
  const L = issuesNow();
  const n = { bad: 0, warn: 0, info: 0 };
  L.forEach(i => n[i.lvl]++);
  const badge = $('#issN');
  if (badge) badge.textContent = String(n.bad + n.warn);
  const chip = $('#bIss');
  if (chip) chip.classList.toggle('has', n.bad + n.warn > 0);
  const el = $('#issues');
  if (!el || $('#secIss').hidden) return;
  el.innerHTML = L.length
    ? `<div class="hint">${esc(n.bad)} ${plural(n.bad, 'ошибка', 'ошибки', 'ошибок')} · ${esc(n.warn)} ${plural(n.warn, 'предупреждение', 'предупреждения', 'предупреждений')} · ${esc(n.info)} ${plural(n.info, 'подсказка', 'подсказки', 'подсказок')}</div><label class="fl"><input type="checkbox" id="issShow" ${networkViewState.showIss ? 'checked' : ''}>Метки на плане</label>` +
      ['bad', 'warn', 'info']
        .flatMap(l => L.filter(i => i.lvl === l))
        .map(i => {
          const e = byId(i.id);
          return `<button class="issrow ${i.lvl}" data-sel="${i.id}"><b>${esc(e ? groupName(e) : '')}</b><span>${esc(i.msg)}</span></button>${issueActs(i)}`;
        })
        .join('')
    : '<div class="empty">Замечаний нет. Проверяются: подрозетники в ЖБ и несущих стенах, колоннах; розетки у ванны и душа; штробы в несущих; уклоны канализации; трапы и высота стяжки; нагрузки на стены; глубина труб усиления; высота перегородок; стыки листов у проёмов.</div>';
  el.querySelectorAll('[data-sel]').forEach(b => (b.onclick = () => selectAndShow(+b.dataset.sel)));
  const cb = $('#issShow');
  if (cb)
    cb.onchange = () => {
      networkViewState.showIss = cb.checked;
      dirty();
    };
}

/* refresh of the panels after an edit: one pass 30 ms after the last change */
let panelsT = null;
afterChange(() => {
  clearTimeout(panelsT);
  panelsT = setTimeout(() => {
    renderLayers();
    renderBrowser();
    updateProps();
    if (sceneState.viewMode === 'spec') renderSpec();
    renderIssues();
    if (curWS === 'draft') renderWS();
    if (OD.id != null && !$('#objdlg').hidden) odRefresh();
  }, 30);
}, 20);
