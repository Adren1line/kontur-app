/**
 * blocks/drafting/stages
 *
 * Стадии черчения (раздел «Черчение»). Стадия — отдельное представление плана со своей видимостью и своими
 * аннотациями: например, «Полы» показывает только стены и покрытия, в ней свои размеры, тексты и выноски,
 * свой масштаб аннотаций и скрытые поштучно элементы. Модель одна, а чертежи не лежат в одной куче.
 * Стадию можно поставить на лист — вид листа берёт её слои и её аннотации.
 *
 * Данные: S.x.stages = { list: [{ id, n, scale, layers: {имя: false}, dimL: {имя: true}, common, hide: [id] }],
 * cur, nid, model: [[имя, on, dim]], modelAs }. Аннотации стадии помечены e.stage (core/history.js addEnt),
 * видимость — stVis в core/document.js.
 */
import { S, phaseMode, stageById, uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, entsSet, newId, selClear } from '../../core/model-api.js';
import { LSW_GROUPS } from '../../ui/layer-switch.js';
import { renderLayers } from '../../ui/layers-panel.js';
import { renderWS } from '../../ui/side-panel.js';
import { defineTools } from '../commands/index.js';
import { esc, log, openWindow } from '../uikit/index.js';
import { dirty } from '../view2d/index.js';
import { VP_PRESET, VP_PRESET_N } from '../views/index.js';
import { PHM, setPhaseMode } from './phases.js';
import { SCALES } from './text.js';

function stg() {
  const x = S.x;
  if (!x) return { list: [], cur: null, nid: 1, model: null, modelAs: null };
  if (!x.stages) x.stages = { list: [], cur: null, nid: 1, model: null, modelAs: null };
  return x.stages;
}
const stgGroupOf = name => {
  const g = LSW_GROUPS.find(([, , ls]) => ls.includes(name));
  return g ? g[0] : 'other';
};
/** Current layer states into the stage. */
function capture(st) {
  st.layers = {};
  st.dimL = {};
  for (const l of S.layers) {
    if (!l.on) st.layers[l.name] = false;
    if (l.dim) st.dimL[l.name] = true;
  }
}
function applyLayers(st) {
  for (const l of S.layers) {
    l.on = (st.layers || {})[l.name] !== false;
    l.dim = !!(st.dimL || {})[l.name];
  }
}
/** The open stage keeps its layer states while you work in it; this writes them into the stage. */
function stageCapture() {
  const g = stg();
  const st = stageById(g.cur);
  if (st) capture(st);
}
uiHooks.stageCapture = stageCapture;
function refresh() {
  if (uiHooks.phaseBtn) uiHooks.phaseBtn();
  renderLayers();
  renderWS();
  stageBtn();
  dirty();
}
/** Opens a stage in the model (null — the whole model). */
function stageOpen(id) {
  const g = stg();
  if (g.cur === id) return;
  const prev = stageById(g.cur);
  if (prev) capture(prev);
  else {
    // leaving the whole model: remember its layers and annotation scale
    g.model = S.layers.map(l => [l.name, l.on, !!l.dim]);
    g.modelAs = S.x.ascale || 50;
  }
  const st = stageById(id);
  if (st) {
    applyLayers(st);
    S.x.ascale = st.scale || g.modelAs || 50;
    g.cur = st.id;
    log(`Стадия «${st.n}»: видимость, размеры и тексты — только этой стадии. «Вся модель» — вернуться.`);
  } else {
    if (g.model)
      for (const [n, on, dim] of g.model) {
        const l = S.layers.find(x => x.name === n);
        if (l) {
          l.on = on;
          l.dim = dim;
        }
      }
    if (g.modelAs) S.x.ascale = g.modelAs;
    g.cur = null;
    g.model = null;
  }
  selClear();
  changed();
  refresh();
}
/** New stage: from the current visibility or from a preset of discipline groups. */
/** Stage templates of the phases: a plan with all layers and its phase display. */
const STG_PH = { pdemo: ['План демонтажа', 'demo'], pmount: ['План монтажа', 'new'] };
/** A stage made without opening it (all layers as in the model, the given phase display). */
function stageMake(name, phase) {
  const g = stg();
  pushUndo();
  const st = { id: g.nid++, n: name, scale: S.x.ascale || 50, common: true, hide: [], layers: {}, dimL: {}, phase };
  const base = g.cur == null ? null : g.model;
  for (const l of S.layers) {
    const m = base ? base.find(x => x[0] === l.name) : null;
    const on = m ? m[1] : l.on,
      dim = m ? m[2] : l.dim;
    if (!on) st.layers[l.name] = false;
    if (dim) st.dimL[l.name] = true;
  }
  g.list.push(st);
  changed();
  return st;
}
/** The demolition / mounting plan stage (made if there is none). */
function phaseStage(phase) {
  const g = stg();
  return g.list.find(s => s.phase === phase) || stageMake(phase === 'demo' ? 'План демонтажа' : 'План монтажа', phase);
}
uiHooks.phaseStage = phaseStage;
function stageAdd(name, preset) {
  const g = stg();
  if (preset && STG_PH[preset]) {
    const st = stageMake(name || STG_PH[preset][0], STG_PH[preset][1]);
    stageOpen(st.id);
    return st;
  }
  pushUndo();
  const st = { id: g.nid++, n: name || `Стадия ${g.list.length + 1}`, scale: S.x.ascale || 50, common: true, hide: [] };
  if (preset && VP_PRESET[preset]) {
    st.layers = {};
    st.dimL = {};
    for (const l of S.layers) {
      const s = VP_PRESET[preset][stgGroupOf(l.name)] || 'on';
      if (s === 'off') st.layers[l.name] = false;
      if (s === 'dim') st.dimL[l.name] = true;
    }
  } else {
    const cur = stageById(g.cur);
    if (cur) capture(cur);
    st.layers = {};
    st.dimL = {};
    for (const l of S.layers) {
      if (!l.on) st.layers[l.name] = false;
      if (l.dim) st.dimL[l.name] = true;
    }
  }
  g.list.push(st);
  stageOpen(st.id);
  return st;
}
/** Renames a stage (an empty or unchanged name leaves it as it is); returns true when the name was changed. */
function stageRename(id, name) {
  const st = stageById(id);
  const n = String(name == null ? '' : name).trim();
  if (!st || !n || n === st.n) return false;
  pushUndo();
  st.n = n;
  changed();
  refresh();
  return true;
}
function stageDel(id) {
  const g = stg();
  const st = stageById(id);
  if (!st) return;
  if (g.cur === id) stageOpen(null);
  pushUndo();
  g.list = g.list.filter(s => s !== st);
  // its annotations go with it; sheet viewports made from it become plain plans
  entsSet(S.ents.filter(e => e.stage !== id));
  for (const sh of (S.x.proj && S.x.proj.sheets) || [])
    for (const it of sh.items) if (it.src && it.src.stage === id) delete it.src.stage;
  changed();
  refresh();
}
function stageDup(id) {
  const g = stg();
  const st = stageById(id);
  if (!st) return;
  if (g.cur === id) capture(st);
  pushUndo();
  const nst = JSON.parse(JSON.stringify(st));
  nst.id = g.nid++;
  nst.n = st.n + ' (копия)';
  g.list.push(nst);
  // copy the annotations too
  const add = [];
  for (const e of S.ents)
    if (e.stage === id) {
      const c = JSON.parse(JSON.stringify(e));
      c.id = newId();
      c.stage = nst.id;
      add.push(c);
    }
  entsPush(...add);
  stageOpen(nst.id);
}
const annCount = id => S.ents.filter(e => e.stage === id).length;

/* ---------- side panel of «Черчение» ---------- */
function stageHtml() {
  const g = stg();
  const st = stageById(g.cur);
  let h = `<div class="sech">Стадии<button data-stg="add" title="Новая стадия с текущей видимостью слоёв">+ Стадия</button></div>`;
  h += `<div class="stglist"><button class="stgrow ${st ? '' : 'on'}" data-stgo=""><span>Вся модель</span><span class="cnt">общая</span></button>${g.list
    .map(
      s =>
        `<button class="stgrow ${st === s ? 'on' : ''}" data-stgo="${esc(s.id)}"><span>${esc(s.n)}</span><span class="cnt" title="Своих аннотаций">${annCount(s.id) || ''}</span></button>`
    )
    .join('')}</div>`;
  h += `<div class="btnrow"><button class="btn" data-stg="pdemo" title="Стадия с показом демонтажа: сносимое красным, остальное бледно">+ План демонтажа</button><button class="btn" data-stg="pmount" title="Стадия с показом монтажа: новое зелёным, остальное бледно">+ План монтажа</button></div>`;
  h += `<div class="shadd"><select id="stgPre" aria-label="Шаблон стадии">${[
    ...Object.entries(VP_PRESET_N).filter(([k]) => k),
    ...Object.entries(STG_PH).map(([k, v]) => [k, v[0]])
  ]
    .map(([k, n]) => `<option value="${k}">${esc(n)}</option>`)
    .join('')}</select><button class="btn" data-stg="pre">+ По шаблону</button></div>`;
  h += `<label class="fl">Отображение фаз${st ? '' : ' в модели'}<select id="stgPhase">${Object.entries(PHM)
    .map(([k, n]) => `<option value="${k}" ${phaseMode() === k ? 'selected' : ''}>${n}</option>`)
    .join('')}</select></label>`;
  if (!st) {
    h += `<p class="hint">Стадия — отдельный чертёж той же модели: своя видимость слоёв, свои размеры и тексты, свой масштаб. Например, «Полы» — только стены и покрытия с их размерами. Готовую стадию можно поставить на лист.</p>`;
    return h;
  }
  h += `<label class="fl">Название<input type="text" id="stgName" value="${esc(st.n)}"></label>`;
  h += `<label class="fl">Масштаб аннотаций<select id="stgScale">${SCALES.map(x => `<option value="${x}" ${(st.scale || 50) === x ? 'selected' : ''}>1:${x}</option>`).join('')}</select></label>`;
  h += `<label class="ck"><input type="checkbox" id="stgCommon" ${st.common !== false ? 'checked' : ''}> Показывать общие размеры и тексты модели</label>`;
  const nh = (st.hide || []).length;
  h += `<div class="btnrow"><button class="btn" data-stg="hide" ${S.sel.size ? '' : 'disabled'} title="Выделенные элементы не показываются в этой стадии">Скрыть выделенное</button><button class="btn" data-stg="unhide" ${nh ? '' : 'disabled'}>Показать скрытые${nh ? ' (' + nh + ')' : ''}</button></div>`;
  h += `<div class="btnrow"><button class="btn" data-stg="only" ${S.sel.size ? '' : 'disabled'} title="Выделенные элементы показываются только в этой стадии (и в «Вся модель»)">Выделенное — только здесь</button></div>`;
  h += `<div class="btnrow"><button class="btn pri" data-stg="sheet">На лист</button><button class="btn" data-stg="dup">Копия</button><button class="btn" data-stg="del">Удалить</button></div>`;
  h += `<p class="hint">Видимость настраивается во вкладке «Слои» и в «Слои ▾» на чертеже — она запоминается за стадией. Размеры, тексты и выноски, нарисованные сейчас, принадлежат стадии «${esc(st.n)}».</p>`;
  return h;
}
function stageBind(el) {
  const g = stg();
  el.querySelectorAll('[data-stgo]').forEach(
    b => (b.onclick = () => stageOpen(b.dataset.stgo === '' ? null : +b.dataset.stgo))
  );
  el.querySelectorAll('[data-stg]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.stg;
        const st = stageById(g.cur);
        if (a === 'add') stageAdd();
        if (a === 'pre') {
          const k = $('#stgPre').value;
          stageAdd(VP_PRESET_N[k] || (STG_PH[k] || [])[0], k);
        }
        if (a === 'pdemo' || a === 'pmount') {
          const ph = a === 'pdemo' ? 'demo' : 'new';
          const ex = g.list.find(s_ => s_.phase === ph);
          if (ex) stageOpen(ex.id);
          else stageAdd(null, a);
        }
        if (!st) return;
        if (a === 'del') stageDel(st.id);
        if (a === 'dup') stageDup(st.id);
        if (a === 'sheet' && uiHooks.viewToSheet) {
          capture(st);
          uiHooks.viewToSheet('st' + st.id);
        }
        if (a === 'only') {
          pushUndo();
          for (const id of S.sel) {
            const e = S.ents.find(x => x.id === id);
            if (!e) continue;
            const L = new Set(e.onSt || []);
            L.add(st.id);
            e.onSt = [...L];
          }
          changed();
          refresh();
        }
        if (a === 'hide') {
          pushUndo();
          st.hide = [...new Set([...(st.hide || []), ...S.sel])];
          selClear();
          changed();
          refresh();
        }
        if (a === 'unhide') {
          pushUndo();
          st.hide = [];
          changed();
          refresh();
        }
      })
  );
  const ph = $('#stgPhase');
  if (ph)
    ph.onchange = () => {
      setPhaseMode(ph.value);
      if (uiHooks.phaseBtn) uiHooks.phaseBtn();
    };
  const st = stageById(g.cur);
  if (!st) return;
  const nm = $('#stgName');
  if (nm)
    nm.onchange = () => {
      if (!stageRename(st.id, nm.value)) nm.value = st.n;
    };
  const sc = $('#stgScale');
  if (sc)
    sc.onchange = () => {
      pushUndo();
      st.scale = +sc.value;
      S.x.ascale = st.scale;
      changed();
      dirty();
    };
  const cm = $('#stgCommon');
  if (cm)
    cm.onchange = () => {
      pushUndo();
      st.common = cm.checked;
      changed();
      dirty();
    };
}
uiHooks.stageHtml = stageHtml;
uiHooks.stageBind = stageBind;

/* ---------- the stage switch on the drawing ---------- */
function stageBtn() {
  const pw = $('#pw');
  if (!pw || !pw.appendChild) return;
  let b = $('#stageBtn');
  const fresh = !b;
  if (fresh) {
    b = document.createElement('button');
    b.id = 'stageBtn';
    b.className = 'stgbtn';
    b.title = 'Стадия черчения: своя видимость и свои размеры';
  }
  // the button may come with the page (the «Стадия» chip of the header): the handler is set once here
  if (!b.dataset.wired) {
    b.dataset.wired = '1';
    b.onclick = ev => {
      ev.stopPropagation();
      stageMenu(b);
    };
  }
  if (fresh) {
    // «Слои ▾» and the stage switch share one row in the corner of the drawing
    const row = document.createElement('div');
    row.id = 'cvBtns';
    const lsw = pw.querySelector(':scope > .lswbtn');
    if (lsw) row.appendChild(lsw);
    row.appendChild(b);
    pw.appendChild(row);
  }
  const st = stageById(stg().cur);
  // the chip of the header has its own caption «Стадия» and arrow, the button shows the name only
  b.textContent = st ? st.n : 'Вся модель';
  b.classList.toggle('on', !!st);
}
/** The stage menu (stages, plan height, phase display): a floating window (openWindow float; a bottom sheet on a phone) under the stage button; a second call closes it. */
function stageMenu(b) {
  const old = $('#stageMenu');
  if (old && !old.hidden) {
    old.hidden = true;
    return;
  }
  const g = stg();
  const win = openWindow({
    id: 'stageMenu',
    title: 'Стадия',
    float: true,
    closeId: 'stgClose',
    cls: 'stgmenu',
    body:
      `<button class="btn" data-o="">Вся модель</button>` +
      g.list
        .map(
          s =>
            `<div class="stgmrow"><button class="btn" data-o="${esc(s.id)}">${esc(s.n)}${g.cur === s.id ? ' ✓' : ''}</button><button class="btn ic" data-ren="${esc(s.id)}" title="Переименовать стадию" aria-label="Переименовать «${esc(s.n)}»">✎</button></div>`
        )
        .join('') +
      `<div class="mh">Новая</div><div class="stgmrow"><input type="text" id="stgNewName" placeholder="Название новой стадии" aria-label="Название новой стадии"><button class="btn" data-o="new" title="Создать стадию с этим названием">+ Создать</button></div><button class="btn" data-o="pdemo">Стадия «План демонтажа»</button><button class="btn" data-o="pmount">Стадия «План монтажа»</button>` +
      `<div class="mh">Высота плана, мм</div><label class="fl" title="Что лежит выше — на плане не показывается. 0 — показывать всё (воздуховоды и кондиционеры за потолком тоже)"><input type="number" id="planZIn" step="100" min="0" value="${+S.x.planZ || 0}"></label>` +
      `<div class="mh">Показ фаз на этом чертеже</div>` +
      Object.entries(PHM)
        .map(([k, n]) => `<button class="btn" data-ph="${k}">${n}${phaseMode() === k ? ' ✓' : ''}</button>`)
        .join('')
  });
  const m = win.el;
  // on a desktop the panel opens under the stage button; on a phone the frame makes it a bottom sheet
  m.style.left = m.style.right = '';
  if (window.innerWidth > 760) {
    const r = b.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 300)) + 'px';
    m.style.right = 'auto';
    m.style.top = r.bottom + 4 + 'px';
  } else m.style.top = '';
  const pzi = m.querySelector('#planZIn');
  if (pzi)
    pzi.onchange = () => {
      S.x.planZ = Math.max(0, parseFloat(pzi.value) || 0);
      changed();
      log(S.x.planZ ? `План: показывается всё не выше ${S.x.planZ} мм` : 'План: показывается всё по высоте');
    };
  const nn = m.querySelector('#stgNewName');
  if (nn)
    nn.onkeydown = ev => {
      if (ev.key !== 'Enter') return;
      win.close();
      stageAdd(nn.value.trim() || null);
    };
  win.body.onclick = ev => {
    const x = ev.target.closest('button');
    if (!x) return;
    if (x.dataset.ren) {
      // the name of the row turns into a field: Enter or leaving it renames, Esc cancels
      const st = stageById(+x.dataset.ren);
      const row = x.closest('.stgmrow');
      if (!st || !row) return;
      row.innerHTML = `<input type="text" value="${esc(st.n)}" aria-label="Название стадии">`;
      const inp = row.firstChild;
      let done = false;
      const commit = ok => {
        if (done) return;
        done = true;
        const v = inp.value;
        win.close();
        if (ok) stageRename(st.id, v);
      };
      inp.onkeydown = e => {
        e.stopPropagation();
        if (e.key === 'Enter') commit(true);
        if (e.key === 'Escape') commit(false);
      };
      inp.onblur = () => commit(true);
      inp.focus();
      inp.select();
      return;
    }
    win.close();
    if (x.dataset.ph) {
      setPhaseMode(x.dataset.ph);
      refresh();
      return;
    }
    if (x.dataset.o === 'new') stageAdd((nn && nn.value.trim()) || null);
    else if (x.dataset.o === 'pdemo' || x.dataset.o === 'pmount') {
      const st = phaseStage(x.dataset.o === 'pdemo' ? 'demo' : 'new');
      stageOpen(st.id);
    } else stageOpen(x.dataset.o === '' ? null : +x.dataset.o);
  };
  setTimeout(
    () =>
      document.addEventListener('pointerdown', function off(e) {
        if (m.contains(e.target)) return; // a press inside (the name field) keeps the menu and the listener
        if (!b.contains(e.target)) m.hidden = true;
        document.removeEventListener('pointerdown', off);
      }),
    0
  );
}
if (typeof document !== 'undefined' && document.createElement) setTimeout(stageBtn, 0);
uiHooks.stageBtn = stageBtn;

/* ---------- commands ---------- */
defineTools({
  stage: {
    command: {
      t: 'СТАДИЯ',
      m: () => {
        stageAdd();
        return null;
      },
      a: ['stage', 'стадия']
    },
    title: 'Новая стадия черчения: своя видимость, размеры и тексты · СТАДИЯ',
    icon: '<rect x="3" y="5" width="12" height="11"/><path d="M6 3h11v11" class="t"/><path d="M6 9h6M6 12h4" class="t"/>'
  }
});

/** «Вид» → план демонтажа / монтажа: opens (or makes) that stage; null — back to the whole model. */
uiHooks.phaseOpen = ph => {
  if (!ph) return stageOpen(null);
  stageOpen(phaseStage(ph).id);
};
