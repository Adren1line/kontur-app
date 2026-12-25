/**
 * ui/layer-switch.js
 *
 * Quick layer switcher over the plan and the 3D view: layers grouped by discipline, each group on / dimmed / off,
 * view presets (planning, finishing and floors, furniture, electrics, plumbing, heating, ventilation), isolate the
 * selection, back to the previous state. Dimmed layers stay visible but faded (plan: transparent, 3D: x-ray), so the
 * general plan can be read by one system at a time without losing the context.
 */
import { selEnts } from '../blocks/commands/index.js';
import { esc, log } from '../blocks/uikit/index.js';
import { dirty } from '../blocks/view2d/index.js';
import { V3, sync3D } from '../blocks/view3d/index.js';
import { S, documentState, lswCtx } from '../core/document.js';
import { $ } from '../core/env.js';
import { OVERLAYS, OV_GROUPS, OV_LABEL, OV_STATES, ovResolve } from '../core/overlays.js';
import { renderLayers } from './layers-panel.js';

export const LSW_GROUPS = [
  [
    'arch',
    'Архитектура',
    ['Стены', 'Двери', 'Окна', 'Перекрытия', 'Конструкции', 'Лестницы и ограждения', 'Усиления', 'Несущие']
  ],
  ['fin', 'Отделка, полы, потолки', ['Отделка', 'Полы', 'Переходные элементы', 'Потолки', 'Ревизионные люки']],
  ['furn', 'Мебель и кухня', ['Мебель', 'Кухня']],
  ['el', 'Электрика и свет', ['Электрика', 'Освещение', 'Слаботочка']],
  ['water', 'Сантехника и вода', ['Сантехника', 'Водоснабжение', 'Канализация', 'Отверстия и проходки']],
  ['heat', 'Отопление и тёплый пол', ['Отопление', 'Тёплый пол']],
  ['vent', 'Вентиляция и кондиционеры', ['Вентиляция', 'Кондиционирование']],
  ['ann', 'Размеры и подписи', ['Размеры', 'Текст', 'Аннотации', '0']]
];
const LSW_PRESETS = {
  all: ['Всё', {}],
  plan: [
    'Планировка',
    { arch: 'on', ann: 'on', fin: 'dim', furn: 'off', el: 'off', water: 'off', heat: 'off', vent: 'off' }
  ],
  fin: [
    'Отделка и полы',
    { arch: 'on', fin: 'on', ann: 'on', furn: 'dim', el: 'off', water: 'dim', heat: 'off', vent: 'off' }
  ],
  furn: [
    'Мебель',
    { arch: 'on', fin: 'dim', furn: 'on', ann: 'dim', el: 'off', water: 'dim', heat: 'off', vent: 'off' }
  ],
  el: [
    'Электрика',
    { arch: 'dim', fin: 'dim', furn: 'dim', el: 'on', water: 'off', heat: 'off', vent: 'off', ann: 'on' }
  ],
  water: [
    'Сантехника',
    { arch: 'dim', fin: 'dim', furn: 'off', el: 'off', water: 'on', heat: 'dim', vent: 'off', ann: 'on' }
  ],
  heat: [
    'Отопление',
    { arch: 'dim', fin: 'dim', furn: 'dim', el: 'off', water: 'off', heat: 'on', vent: 'off', ann: 'on' }
  ],
  vent: [
    'Вентиляция',
    { arch: 'dim', fin: 'off', furn: 'off', el: 'off', water: 'off', heat: 'off', vent: 'on', ann: 'on' }
  ]
};
const LSW = { saved: null, open: false };
/** The viewport the popup edits now, or null (the model). */
const lswVp = () => (lswCtx.vp ? lswCtx.vp() : null);
/** Section state to show: the viewport's own, else what it takes from the model. */
const lswShown = (g, it) => (it && it.layers && it.layers[g]) || lswState(g);
/** Sets the state of a calculation overlay of the model (S.x.ovl; 'on' is not stored); `null` id — all of them. */
function ovlSet(id, st) {
  const it = lswVp();
  if (it) {
    lswCtx.ovSet(it, id, id ? st : st === 'on' ? 'on' : 'off');
    return lswCtx.commit(it);
  }
  const x = S.x;
  const ids = id ? [id] : OVERLAYS.map(o => o.id);
  if (st === 'on') {
    if (x.ovl) for (const i of ids) delete x.ovl[i];
    if (x.ovl && !Object.keys(x.ovl).length) delete x.ovl;
  } else {
    x.ovl = x.ovl || {};
    for (const i of ids) x.ovl[i] = st;
  }
  lswApply();
}
/** HTML of the section «Расчёты и подписи» of the layer popup: every overlay of the registry with «видно / тускло / нет». */
function ovlHTML() {
  const vp = lswVp();
  const cur = id =>
    vp ? ovResolve(id, vp, S.x) : S.x && S.x.ovl && OV_STATES.includes(S.x.ovl[id]) ? S.x.ovl[id] : 'on';
  return (
    `<div class="lswh"><b>Расчёты и подписи</b></div>` +
    `<div class="lswp"><button class="btn" data-ovall="off">Всё скрыть</button><button class="btn" data-ovall="on">Всё показать</button></div>` +
    OV_GROUPS.map(
      ([g, n]) =>
        `<div class="lswg">${esc(n)}</div>` +
        OVERLAYS.filter(o => o.group === g)
          .map(
            o =>
              `<div class="lswr"><span>${esc(o.title)}</span><span class="lsws">${OV_STATES.map(
                s =>
                  `<button class="${cur(o.id) === s ? 'on' : ''}" data-ovid="${esc(o.id)}" data-ovs="${esc(s)}">${esc(OV_LABEL[s])}</button>`
              ).join('')}</span></div>`
          )
          .join('')
    ).join('') +
    `<p class="hint">Не удаляют расчёт: скрытое продолжает считаться, проверки и ведомости не меняются. На листе у каждого вида своё («Расчёты и подписи» в его свойствах).</p>`
  );
}
function lswGroupOf(name) {
  const g = LSW_GROUPS.find(([, , ls]) => ls.includes(name));
  return g ? g[0] : 'other';
}
function lswLayers(gid) {
  return S.layers.filter(L => lswGroupOf(L.name) === gid);
}
function lswState(gid) {
  const L = lswLayers(gid);
  if (!L.length) return 'none';
  if (L.every(l => !l.on)) return 'off';
  if (L.every(l => l.on && l.dim)) return 'dim';
  if (L.every(l => l.on && !l.dim)) return 'on';
  return 'mix';
}
function lswSet(gid, st) {
  const it = lswVp();
  if (it) {
    it.layers = it.layers || {};
    it.layers[gid] = st;
    it.preset = '';
    return;
  }
  for (const l of lswLayers(gid)) {
    l.on = st !== 'off';
    l.dim = st === 'dim';
  }
}
const lswSnap = () => {
  const it = lswVp();
  return it ? JSON.stringify(it.layers || null) : S.layers.map(l => [l.name, l.on, !!l.dim]);
};
/** Ends an edit of the sheet viewport: redraw (the model is not touched). */
const lswVpDone = it => {
  lswCtx.commit(it);
  lswRender();
};
/** Applies a preset: groups not mentioned are switched on. */
function lswPreset(k) {
  const P_ = (LSW_PRESETS[k] || LSW_PRESETS.all)[1];
  LSW.saved = LSW.saved || lswSnap();
  for (const [gid] of [...LSW_GROUPS, ['other']]) lswSet(gid, P_[gid] || 'on');
  const it = lswVp();
  if (it) return lswVpDone(it);
  lswApply();
}
/** Isolates the layers of the selection: they stay on, the rest is dimmed. */
function lswIsolate() {
  const names = new Set(selEnts().map(e => e.layer));
  if (!names.size) return log('Сначала выберите объекты', true);
  LSW.saved = LSW.saved || lswSnap();
  const it = lswVp();
  if (it) {
    const gs = new Set([...names].map(lswGroupOf));
    for (const [gid] of [...LSW_GROUPS, ['other']]) lswSet(gid, gs.has(gid) ? 'on' : 'dim');
    return lswVpDone(it);
  }
  for (const l of S.layers) {
    l.on = true;
    l.dim = !names.has(l.name);
  }
  lswApply();
}
function lswRestore() {
  const it = lswVp();
  if (it) {
    it.layers = typeof LSW.saved === 'string' ? JSON.parse(LSW.saved) : null;
    it.preset = '';
    LSW.saved = null;
    return lswVpDone(it);
  }
  if (typeof LSW.saved === 'string') LSW.saved = null;
  if (!LSW.saved) {
    for (const l of S.layers) {
      l.on = true;
      l.dim = false;
    }
  } else
    for (const [n, on, dim] of LSW.saved) {
      const l = S.layers.find(x => x.name === n);
      if (l) {
        l.on = on;
        l.dim = dim;
      }
    }
  LSW.saved = null;
  lswApply();
}
function lswApply() {
  documentState.docVer++;
  try {
    renderLayers();
  } catch (err) {}
  if (V3.inited) sync3D();
  dirty();
  lswRender();
}
export function lswRender() {
  const pop = $('#lswPop');
  if (!pop) return;
  const lab = { on: 'вкл', dim: 'тускло', off: 'выкл' };
  const vp = lswVp();
  const groups = [...LSW_GROUPS.map(([g, n]) => [g, n]), ['other', 'Прочее']].filter(([g]) => lswLayers(g).length);
  pop.innerHTML =
    `<div class="lswh"><b>${vp && lswCtx.title ? 'Видимость: ' + esc(lswCtx.title(vp)) : 'Видимость по разделам'}</b><button class="btn" data-lsw="close" aria-label="Закрыть">×</button></div>` +
    `<div class="lswp">${Object.entries(LSW_PRESETS)
      .map(([k, [n]]) => `<button class="btn" data-lswp="${k}">${esc(n)}</button>`)
      .join('')}</div>` +
    groups
      .map(([g, n]) => {
        const st = lswShown(g, vp);
        return `<div class="lswr"><span title="${esc(
          lswLayers(g)
            .map(l => l.name)
            .join(', ')
        )}">${esc(n)}</span><span class="lsws">${['on', 'dim', 'off']
          .map(s => `<button class="${st === s ? 'on' : ''}" data-lswg="${g}" data-lsws="${s}">${lab[s]}</button>`)
          .join('')}</span></div>`;
      })
      .join('') +
    `<div class="lswp"><button class="btn" data-lsw="iso">Изолировать выделенное</button><button class="btn" data-lsw="back">Вернуть как было</button>${vp ? '<button class="btn" data-lsw="model">Как в модели</button>' : ''}</div><p class="hint">«Тускло» — слой виден полупрозрачным (в 3D — рентген): ориентир, не мешающий работать.</p>` +
    ovlHTML();
  pop.querySelectorAll('[data-ovid]').forEach(b => (b.onclick = () => ovlSet(b.dataset.ovid, b.dataset.ovs)));
  pop.querySelectorAll('[data-ovall]').forEach(b => (b.onclick = () => ovlSet(null, b.dataset.ovall)));
  pop.querySelectorAll('[data-lswp]').forEach(b => (b.onclick = () => lswPreset(b.dataset.lswp)));
  pop.querySelectorAll('[data-lswg]').forEach(
    b =>
      (b.onclick = () => {
        LSW.saved = LSW.saved || lswSnap();
        lswSet(b.dataset.lswg, b.dataset.lsws);
        if (vp) return lswVpDone(vp);
        lswApply();
      })
  );
  pop.querySelectorAll('[data-lsw]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.lsw;
        if (a === 'close') lswToggle(false);
        if (a === 'iso') lswIsolate();
        if (a === 'back') lswRestore();
        if (a === 'model' && vp) {
          vp.layers = null;
          vp.preset = '';
          vp.ovl = null;
          lswVpDone(vp);
        }
      })
  );
  const n = S.layers.filter(l => !l.on || l.dim).length + Object.keys((S.x && S.x.ovl) || {}).length;
  document.querySelectorAll('.lswbtn').forEach(b => {
    b.textContent = n ? `Слои: ${n}` : 'Слои';
    const car = document.createElement('i');
    car.className = 'car';
    car.textContent = '▾';
    b.appendChild(car);
    // the short label fits the cell of the panel; what the number means is in the hint
    b.title =
      (n ? `Скрыто или тускло слоёв: ${n}. ` : '') +
      'Быстрая видимость по разделам: вкл / тускло / выкл, готовые виды, изоляция выделенного';
    b.classList.toggle('on', !!n);
  });
}
function lswToggle(on) {
  const pop = $('#lswPop');
  LSW.open = on ?? !LSW.open;
  pop.hidden = !LSW.open;
  if (LSW.open) lswRender();
}
/** Builds the switcher buttons on the plan and in the 3D bar. Called once by app/boot.js. */
export function initLayerSwitch() {
  const st = document.createElement('style');
  st.textContent = `.lswbtn{position:absolute;left:10px;top:10px;z-index:5;font:12px var(--ui,sans-serif);padding:4px 10px;border-radius:6px;border:1px solid var(--line,#3a4048);background:var(--panel,#20252b);color:var(--fg,#d9dde3);cursor:pointer;opacity:.92}.lswbtn.on{border-color:#d9a441;color:#f0c66a}
#v3bar .lswbtn{position:static}
#lswPop{position:absolute;left:10px;top:44px;z-index:30;width:min(388px,calc(100vw - 16px));box-sizing:border-box;max-height:calc(100% - 60px);overflow:auto;background:var(--panel,#20252b);border:1px solid var(--line,#3a4048);border-radius:8px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);font-size:12px;color:var(--fg,#d9dde3)}
#lswPop .lswh{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
#lswPop .lswp{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
#lswPop .lswg{margin:8px 0 2px;font-size:11px;opacity:.7;text-transform:uppercase}
#lswPop .lswr{display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-top:1px solid var(--line,#3a4048)}
#lswPop .lsws{display:flex;border:1px solid var(--line,#3a4048);border-radius:5px;overflow:hidden}
#lswPop .lsws button{background:none;border:0;color:inherit;padding:3px 8px;cursor:pointer;font-size:11.5px}
#lswPop .lsws button.on{background:#d9a441;color:#1b1f25}`;
  const hd = document.head || document.body;
  if (!hd || !hd.appendChild) return;
  hd.appendChild(st);
  const stage = $('#stage');
  if (!stage) return;
  const pop = document.createElement('div');
  pop.id = 'lswPop';
  pop.hidden = true;
  stage.appendChild(pop);
  const bar = $('#fbpLayers') || $('#v3bar');
  if (bar) {
    const b = document.createElement('button');
    b.className = 'lswbtn';
    b.textContent = 'Слои ▾';
    b.title = 'Быстрая видимость по разделам: вкл / тускло / выкл, готовые виды, изоляция выделенного';
    b.onclick = () => lswToggle();
    bar.insertBefore(b, bar.firstChild);
  }
  lswRender();
}
