/**
 * blocks/mep/mepsim-ui
 *
 * The panel of the simulation of the MEP mode: the button «Симуляция» of the bar of the mode, the scenario (the fixtures docked with the assemblies, the
 * switch «льёт» of each, «Все», «Ни одного», «Расчётный случай по норме»), the start and the stop, «Запустить отсюда» of a fixture or of the selected
 * part, the pause and the speed, the list of the errors (a click turns the camera to the place), the pieces with their numbers, the assumptions and what
 * the norms do not give. The simulation never starts by itself; while it is shown, a change of the scenario or of the assembly redraws it. On a phone
 * (view only) the panel works the same, the scenarios are kept for the session and the project is not changed.
 */
import { bus } from '../../core/bus.js';
import { documentState } from '../../core/document.js';
import { afterChange, afterRestore } from '../../core/history.js';
import { esc, escNum, log } from '../uikit/index.js';
import { V3 } from '../view3d/index.js';
import { MEPM, mepmAsm, mepmSys } from './mepm-core.js';
import { MEPED, mepmWideAt } from './mepm-ed.js';
import { mepmNarrowAt } from './mepm-widen.js';
import { SIMK, mepsimNet, mepsimScn, mepsimScnAdd, mepsimScnDo, mepsimStore, simNum, simSolve } from './mepsim-core.js';
import { MEPSIM, MEPSIM_ERR, mepsimLookAt, mepsimRate, mepsimRun, mepsimStop } from './mepsim-view.js';

const MEPSIMUI = { root: null, btn: null, obs: null, tab: 'err' };
/** The medium of the system of the mode ('k'). */
const mepsimMed = () => (mepmSys() || {}).med || 'k';
/** The network of the mode solved without a picture: the fixtures for the list before the first run. */
function mepsimPeek() {
  const Y = mepmSys();
  return Y ? simSolve(mepsimNet(Y), mepsimScn(Y.med, MEPM.ro), {}) : null;
}
/** A row «label : value». */
const mepsimRow = (l, v) => '<div class="mepm-row"><span>' + esc(l) + '</span><b>' + v + '</b></div>';
/** The markup of the panel. */
function mepsimHTML() {
  const Y = mepmSys();
  if (!Y) return '';
  const med = mepsimMed(),
    ro = MEPM.ro;
  const st = mepsimStore(med, ro, false),
    scn = mepsimScn(med, ro);
  const R = MEPSIM.res || mepsimPeek();
  const h = [];
  h.push(
    '<div class="mepsim-head"><b>Симуляция · канализация</b><button data-s="close" title="Закрыть и остановить симуляцию" aria-label="Закрыть">✕</button></div>'
  );
  if (!Y.sim) {
    h.push('<div class="mepm-note warn">Для этой системы симуляции пока нет.</div>');
    return h.join('');
  }
  // the scenario
  const list = st ? st.list : [scn];
  h.push(
    '<div class="mepm-row"><span>Сценарий</span><select data-s="scn" aria-label="Сценарий">' +
      list
        .map(
          s =>
            '<option value="' + escNum(s.id) + '"' + (s.id === scn.id ? ' selected' : '') + '>' + esc(s.n) + '</option>'
        )
        .join('') +
      '</select></div>' +
      '<div class="mepm-btns"><button data-s="scnNew" title="Новый сценарий">Новый</button><button data-s="scnCopy" title="Копия текущего сценария">Копия</button>' +
      (list.length > 1 ? '<button data-s="scnDel" title="Удалить текущий сценарий">Удалить</button>' : '') +
      '</div>'
  );
  h.push(
    '<div class="mepm-seg mepsim-mode" role="group" aria-label="Что считать"><button data-s="mode" data-v="man" class="' +
      (scn.mode !== 'norm' ? 'on' : '') +
      '" title="Расход участка — сумма расходов приборов, которые льют">Выбранные приборы</button><button data-s="mode" data-v="norm" class="' +
      (scn.mode === 'norm' ? 'on' : '') +
      '" title="Расчётный расход по формулам одновременности СП 30.13330.2020">Расчётный случай по норме</button></div>'
  );
  const fx = R ? R.fixtures : [];
  h.push('<div class="mepm-sub">Потребители' + (fx.length ? ' · ' + fx.length : '') + '</div>');
  if (!fx.length)
    h.push(
      '<div class="mepm-note">Со сборкой не состыкован ни один прибор. Состыкуйте выпуски приборов («Состыковать»).</div>'
    );
  else {
    if (scn.mode !== 'norm')
      h.push('<div class="mepm-btns"><button data-s="all">Все</button><button data-s="none">Ни одного</button></div>');
    for (const f of fx) {
      const on = scn.mode === 'norm' ? f.q != null : !!(scn.on && scn.on[f.key]);
      h.push(
        '<div class="mepsim-fx' +
          (f.q == null ? ' nodata' : '') +
          '">' +
          '<label title="' +
          esc(f.src || 'расход прибора нормой не задан') +
          '"><input type="checkbox" data-s="fx" data-k="' +
          esc(f.key) +
          '"' +
          (on ? ' checked' : '') +
          (scn.mode === 'norm' || f.q == null ? ' disabled' : '') +
          '> <span>' +
          esc(f.n) +
          '</span></label>' +
          '<i>' +
          (f.q != null ? esc(simNum(f.q)) + ' л/с' : 'нет данных нормы') +
          '</i>' +
          (f.q != null
            ? '<button data-s="fromFx" data-k="' +
              esc(f.key) +
              '" title="Запустить отсюда: только этот прибор и путь от него до стояка">▶ отсюда</button>'
            : '') +
          '</div>'
      );
    }
  }
  if (scn.mode === 'norm')
    h.push(
      '<div class="mepm-row"><span>Жителей, чел.</span><input type="number" min="1" step="1" data-s="U" value="' +
        esc(scn.U > 0 ? scn.U : '') +
        '" placeholder="задайте" aria-label="Число жителей"></div>' +
        '<div class="mepm-row"><span>Дом (табл. А.2)</span><select data-s="house" aria-label="Тип жилого дома">' +
        SIMK.a2
          .map(
            (a, i) =>
              '<option value="' + escNum(i) + '"' + (i === scn.house ? ' selected' : '') + '>' + esc(a.n) + '</option>'
          )
          .join('') +
        '</select></div>'
    );
  h.push(
    '<details class="mepsim-par"><summary>Исходные данные</summary>' +
      '<div class="mepm-row"><span>Стояк</span><select data-s="vent" aria-label="Вентиляция стояка">' +
      SIMK.vents
        .map(
          ([k, n]) =>
            '<option value="' +
            esc(k) +
            '"' +
            (k === (scn.vent || 'vent') ? ' selected' : '') +
            '>' +
            esc(n) +
            '</option>'
        )
        .join('') +
      '</select></div>' +
      '<div class="mepm-row"><span>K<sub>э</sub>, мм</span><input type="number" min="0.001" step="0.001" data-s="ke" value="' +
      esc(scn.ke > 0 ? scn.ke * 1000 : '') +
      '" placeholder="' +
      esc(simNum(SIMK.ke * 1000, 3)) +
      ' — допущение" aria-label="Эквивалентная шероховатость, мм"></div>' +
      '<div class="mepm-row"><span>Наибольшее h/d</span><input type="number" min="0.3" max="1" step="0.05" data-s="hmax" value="' +
      esc(scn.hmax > 0 ? scn.hmax : '') +
      '" placeholder="нет данных нормы" aria-label="Наибольшее наполнение"></div>' +
      '</details>'
  );
  // the run
  const run = MEPSIM.on;
  h.push(
    '<div class="mepsim-run"><button data-s="run" class="pri" title="Посчитать и показать воду в трубах для всей системы">' +
      (run ? '↻ Вся система' : '▶ Запустить') +
      '</button>' +
      '<button data-s="fromSel" title="Запустить отсюда: выберите деталь в 3D — считается и показывается только путь ниже по течению от неё">▶ От выбранной детали</button>' +
      (run ? '<button data-s="stop" title="Остановить: убрать воду и метки">■ Стоп</button>' : '') +
      '</div>'
  );
  if (run) {
    h.push(
      '<div class="mepsim-run"><button data-s="pause" title="Пауза / продолжить">' +
        (MEPSIM.paused ? '▶' : '⏸') +
        '</button>' +
        [0.5, 1, 4]
          .map(
            k =>
              '<button data-s="rate" data-v="' +
              escNum(k) +
              '" class="' +
              (MEPSIM.rate === k ? 'on' : '') +
              '">×' +
              esc(simNum(k, 1)) +
              '</button>'
          )
          .join('') +
        '</div>'
    );
    const res = MEPSIM.res;
    if (res.from) h.push('<div class="mepm-note">Запущено с места: показан только путь ниже по течению.</div>');
    h.push(mepsimRow('Расход на выпуске', esc(simNum(res.total)) + ' л/с'));
    for (const n of res.notes) h.push('<div class="mepm-note warn">' + esc(n.msg) + '</div>');
    h.push(
      '<div class="mepsim-leg"><i class="ok"></i>норма<i class="warn"></i>близко к пределу<i class="bad"></i>нарушение</div>' +
        '<div class="mepm-seg mepsim-tabs" role="tablist"><button data-s="tab" data-v="err" class="' +
        (MEPSIMUI.tab === 'err' ? 'on' : '') +
        '">Ошибки · ' +
        escNum(res.errs.length) +
        '</button><button data-s="tab" data-v="seg" class="' +
        (MEPSIMUI.tab === 'seg' ? 'on' : '') +
        '">Участки</button><button data-s="tab" data-v="src" class="' +
        (MEPSIMUI.tab === 'src' ? 'on' : '') +
        '">Нормы</button></div>'
    );
    if (MEPSIMUI.tab === 'err') {
      if (!res.errs.length) h.push('<div class="mepm-note ok">Ошибок нет</div>');
      res.errs.forEach((er, i) =>
        h.push(
          '<button class="mepm-chk ' +
            esc(er.sev) +
            '" data-s="err" data-i="' +
            escNum(i) +
            '" title="' +
            esc(er.src) +
            '"><b>' +
            esc(MEPSIM_ERR[er.code] || 'Ошибка') +
            '.</b> ' +
            esc(er.msg) +
            (er.hint ? '<em> Что менять: ' + esc(er.hint) + '.</em>' : '') +
            '</button>' +
            mepsimWideBtn(er)
        )
      );
    } else if (MEPSIMUI.tab === 'seg') {
      const rows = res.segs.filter(s => s.pipe && !s.stub && (s.q > 0 || s.still || s.q == null));
      if (!rows.length) h.push('<div class="mepm-note">Вода не идёт: включите приборы.</div>');
      h.push('<div class="mepsim-tbl">');
      for (const s of rows)
        h.push(
          '<button class="mepsim-seg ' +
            esc(s.st) +
            '" data-s="seg" data-k="' +
            esc(s.key) +
            '" title="' +
            esc(s.why || '') +
            '"><span>' +
            esc(s.name) +
            (s.vert ? ' · верт.' : ' · i ' + esc(simNum(s.i * 1000, 1))) +
            '</span>' +
            '<i>' +
            (s.q == null
              ? 'нет данных нормы'
              : esc(simNum(s.q)) +
                ' л/с' +
                (s.vert || s.hd == null || s.still
                  ? ''
                  : ' · h/d ' + esc(simNum(s.hd)) + ' · ' + esc(simNum(s.v)) + ' м/с')) +
            '</i></button>'
        );
      h.push('</div>');
    } else {
      h.push('<div class="mepm-sub">Допущения</div>');
      for (const t of res.assumed) h.push('<div class="mepm-note warn">' + esc(t) + '</div>');
      if (!res.assumed.length) h.push('<div class="mepm-note ok">Нет</div>');
      h.push('<div class="mepm-sub">Нет данных нормы</div>');
      for (const t of res.missing) h.push('<div class="mepm-note">' + esc(t) + '</div>');
      h.push(
        '<div class="mepm-sub">Источники</div><div class="mepm-note">' +
          [
            SIMK.a1Src,
            SIMK.hydSrc,
            SIMK.clean.src,
            SIMK.riser.src[res.vent] || SIMK.riser.src.vent,
            (Y.sim.diSrc || '') + ' (внутренние диаметры)'
          ]
            .map(esc)
            .join('<br>') +
          '</div>'
      );
    }
  } else
    h.push(
      '<div class="mepm-note">Симуляция запускается только вручную. Отметьте приборы, которые льют, и нажмите «Запустить».</div>'
    );
  return h.join('');
}
/** The button «Заменить на Ø50» at a pipe that runs full on the branch of an outlet that may have a larger pipe (a bath), or ''. */
function mepsimWideBtn(er) {
  const e = mepmAsm();
  if (er.code !== 'over' || MEPM.ro || !e || !String(er.key).startsWith(e.id + ':')) return '';
  const b = mepmNarrowAt(mepmSys(), e, String(er.key).slice(String(er.key).indexOf(':') + 1));
  return b
    ? '<div class="mepm-btns"><button data-s="wide" data-k="' +
        esc(er.key) +
        '" title="Вся ветвь от прибора до тройника станет трубой большего диаметра (один шаг отмены)">Заменить на Ø' +
        escNum(b.dn) +
        '</button></div>'
    : '';
}
/** Redraws the panel (keeps its scroll). */
function mepsimDraw() {
  const r = MEPSIMUI.root;
  if (!r || !MEPSIM.open) return;
  const y = r.scrollTop,
    open = !!(r.querySelector('.mepsim-par') || {}).open;
  r.innerHTML = mepsimHTML();
  const d = r.querySelector('.mepsim-par');
  if (d && open) d.open = true;
  r.scrollTop = y;
  if (MEPSIMUI.btn) MEPSIMUI.btn.classList.toggle('on', MEPSIM.open);
}
/** Runs again when a run is shown (after a change of the scenario or of the assembly) and redraws the panel. */
function mepsimAgain() {
  if (MEPSIM.on) mepsimRun();
  mepsimDraw();
}
/** Changes the current scenario by fn(scenario) and redraws. */
function mepsimSet(fn) {
  mepsimScnDo(mepsimMed(), MEPM.ro, (st, cur) => fn(cur, st));
  mepsimAgain();
}
/** The key of the network part of the selected detail of the assembly being edited, or null. */
function mepsimSelKey() {
  const e = mepmAsm();
  return e && MEPM.ed.sel.length ? e.id + ':' + MEPM.ed.sel[0] : null;
}
/** Selects the part of the network key «<assembly>:<part>» in the editor when it belongs to the assembly being edited. */
function mepsimSelect(key) {
  const i = String(key).indexOf(':');
  const e = mepmAsm();
  if (e && String(e.id) === String(key).slice(0, i)) MEPED.select([String(key).slice(i + 1)]);
}
/** The clicks and the fields of the panel. */
function mepsimBind(root) {
  root.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b || !root.contains(b)) return;
    const d = b.dataset,
      med = mepsimMed();
    switch (d.s) {
      case 'close':
        return mepsimOpen(false);
      case 'scnNew':
      case 'scnCopy':
        mepsimScnAdd(med, MEPM.ro, d.s === 'scnCopy');
        return mepsimAgain();
      case 'scnDel':
        return mepsimSet((cur, st) => {
          st.list = st.list.filter(s => s !== cur);
        });
      case 'mode':
        return mepsimSet(cur => {
          cur.mode = d.v === 'norm' ? 'norm' : 'man';
        });
      case 'all':
      case 'none': {
        const fx = (MEPSIM.res || mepsimPeek() || { fixtures: [] }).fixtures;
        return mepsimSet(cur => {
          cur.on = {};
          if (d.s === 'all') for (const f of fx) if (f.q != null) cur.on[f.key] = 1;
        });
      }
      case 'run':
        mepsimRun({ from: null });
        return mepsimDraw();
      case 'fromSel': {
        const k = mepsimSelKey();
        if (!k) return log('Симуляция отсюда: сначала выберите деталь сборки в 3D', true);
        const res = mepsimRun({ from: { part: k } });
        if (res && !res.fixtures.some(f => f.on))
          log('Выше выбранной детали нет включённых приборов: отметьте их в сценарии', true);
        return mepsimDraw();
      }
      case 'fromFx':
        mepsimRun({ from: { fx: d.k } });
        return mepsimDraw();
      case 'stop':
        mepsimStop();
        return mepsimDraw();
      case 'pause':
        mepsimRate(0, !MEPSIM.paused);
        return mepsimDraw();
      case 'rate':
        mepsimRate(+d.v, false);
        return mepsimDraw();
      case 'tab':
        MEPSIMUI.tab = d.v;
        return mepsimDraw();
      case 'wide':
        return mepmWideAt(d.k).then(ok => ok && mepsimAgain());
      case 'err': {
        const er = MEPSIM.res && MEPSIM.res.errs[+d.i];
        if (!er) return;
        mepsimLookAt(er.at);
        return mepsimSelect(er.key);
      }
      case 'seg': {
        const s = MEPSIM.res && MEPSIM.res.segs.find(x => x.key === d.k);
        if (!s) return;
        const a = s.pts[0],
          c = s.pts[s.pts.length - 1];
        mepsimLookAt([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
        return mepsimSelect(s.key);
      }
    }
  });
  root.addEventListener('change', ev => {
    const t = ev.target,
      k = t.dataset && t.dataset.s;
    if (!k) return;
    const num = () => +String(t.value).replace(',', '.');
    if (k === 'scn')
      return mepsimSet((cur, st) => {
        st.cur = +t.value;
      });
    if (k === 'fx')
      return mepsimSet(cur => {
        cur.on = cur.on || {};
        if (t.checked) cur.on[t.dataset.k] = 1;
        else delete cur.on[t.dataset.k];
      });
    if (k === 'U') return mepsimSet(cur => (cur.U = num() > 0 ? Math.round(num()) : null));
    if (k === 'house') return mepsimSet(cur => (cur.house = +t.value));
    if (k === 'vent') return mepsimSet(cur => (cur.vent = t.value));
    if (k === 'ke') return mepsimSet(cur => (cur.ke = num() > 0 ? num() / 1000 : null));
    if (k === 'hmax') return mepsimSet(cur => (cur.hmax = num() > 0 && num() <= 1 ? num() : null));
  });
  for (const t of ['pointerdown', 'pointerup', 'wheel', 'dblclick', 'contextmenu', 'keydown'])
    root.addEventListener(t, ev => ev.stopPropagation());
}
/** Opens or closes the panel of the simulation (closing stops the run). */
export function mepsimOpen(on) {
  if (!MEPM.on) on = false;
  MEPSIM.open = !!on;
  if (on) {
    if (!MEPSIMUI.root) {
      MEPSIMUI.root = document.createElement('div');
      MEPSIMUI.root.id = 'mepsim';
      MEPSIMUI.root.className = 'mepsim';
      mepsimBind(MEPSIMUI.root);
    }
    if (MEPSIMUI.root.parentNode !== V3.host) V3.host.appendChild(MEPSIMUI.root);
    MEPSIMUI.root.classList.toggle('ro', MEPM.ro);
    mepsimDraw();
  } else {
    mepsimStop();
    if (MEPSIMUI.root && MEPSIMUI.root.parentNode) MEPSIMUI.root.parentNode.removeChild(MEPSIMUI.root);
    if (MEPSIMUI.btn) MEPSIMUI.btn.classList.remove('on');
  }
  document.documentElement.toggleAttribute('data-mepsim', !!on);
}
/** Puts the button «Симуляция» into the bar of the mode (the bar is rebuilt by the mode: the button is put back). */
function mepsimButton() {
  const bar = document.querySelector('#mepmBar');
  if (!bar || bar.querySelector('#mepsimBtn')) return;
  const b = document.createElement('button');
  b.id = 'mepsimBtn';
  b.type = 'button';
  b.textContent = 'Симуляция ▶';
  b.title =
    'Симуляция канализации: какие приборы льют, расход, наполнение и скорость в трубах, ошибки на месте. Запускается только вручную';
  b.classList.toggle('on', MEPSIM.open);
  b.onclick = ev => {
    ev.stopPropagation();
    mepsimOpen(!MEPSIM.open);
  };
  const exit = bar.querySelector('[data-c="exit"]');
  bar.insertBefore(b, exit || null);
  MEPSIMUI.btn = b;
}
/** Wires the simulation to the mode: the button appears with the mode, the run ends with it; a change of the document redraws a shown run. */
function mepsimInit() {
  bus.on('mep:mode', o => {
    if (o.on) {
      mepsimButton();
      const host = document.querySelector('#mepm');
      if (host && typeof MutationObserver !== 'undefined') {
        if (MEPSIMUI.obs) MEPSIMUI.obs.disconnect();
        MEPSIMUI.obs = new MutationObserver(mepsimButton);
        MEPSIMUI.obs.observe(host, { childList: true });
      }
    } else {
      if (MEPSIMUI.obs) MEPSIMUI.obs.disconnect();
      MEPSIMUI.obs = null;
      mepsimOpen(false);
    }
  });
  const again = () => {
    if (!MEPM.on || !MEPSIM.open || MEPSIM.ver === documentState.docVer) return;
    Promise.resolve().then(() => {
      if (MEPM.on && MEPSIM.open) mepsimAgain();
    });
  };
  afterChange(again, 95);
  afterRestore(again, 95);
}
mepsimInit();
