/**
 * blocks/views/views
 *
 * Project views (plans, sections, elevations, nodes) and visibility of components.
 */
import { S, docView, documentState, modes, uiHooks, view, visible } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { $, HAS3, TFONT, cv } from '../../core/env.js';
import { P, dist, fmt, mid, mul, nrm, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { selAssign, selSet } from '../../core/model-api.js';
import { OVERLAYS, OV_LABEL, OV_STATES } from '../../core/overlays.js';
import { XT } from '../../core/xt.js';
import { groupName } from '../../ui/browser-panel.js';
import { selectAndShow } from '../../ui/side-panel.js';
import { MATS, byId, hatchViewExtra, isFramedType, typeOf } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { SCALES } from '../drafting/index.js';
import { wireEng3D } from '../electrical/index.js';
import { esc, escNum, openWindow } from '../uikit/index.js';
import { DPR, H, W, dirty, offsetLine, render } from '../view2d/index.js';
import {
  V3,
  capFillRule,
  cutReset,
  cutSet,
  disposeObj,
  glCreate,
  glRatio,
  glTouch,
  hide3Pause,
  hide3Resume,
  init3D,
  renderScene,
  req3,
  sync3D
} from '../view3d/index.js';
import { nodePieLabels, nodeState } from './node.js';
import { make3View, partsList, partsOf, wallLayers3D } from './pie3d.js';
import { V3K, v3rect } from './view3-entities.js';

/* ---------- project views: plans, sections, elevations, nodes ---------- */
export const VW = { sel: 'plan', inited: false };
/** Builds the «Проектные виды» window on the first call (the frame code is loaded after the start-up code, so not at start): the list of views, the preview and the form of the chosen view; wires the list and the preview resize. */
function viewsWindow() {
  if ($('#viewdlg')) return;
  const w = openWindow({
    id: 'viewdlg',
    title: 'Проектные виды',
    sub: '',
    size: 'xl',
    cls: 'vwwin',
    closeId: 'vwClose',
    left: '<div id="vwList"></div>',
    body: '<div id="vwPrev"><canvas id="vwCv"></canvas><div id="vw3" class="pie3" hidden></div></div>',
    right: '<div id="vwForm"></div>'
  });
  w.el.querySelector('.win-sub').id = 'vwTitle';
  w.closed = true;
  w.el.hidden = true;
  $('#vwList').onclick = ev => {
    const b = ev.target.closest('button[data-v]');
    if (b) {
      VW.sel = b.dataset.v === 'plan' ? 'plan' : +b.dataset.v;
      renderViews();
    }
  };
  new ResizeObserver(() => {
    if (!$('#viewdlg').hidden) vwPreview();
  }).observe($('#vwPrev'));
}
export function openViews(id) {
  if (id != null) VW.sel = id;
  viewsWindow();
  $('#viewdlg').hidden = false;
  renderViews();
}

/* ---------- views list & dialog ---------- */
export function viewsList() {
  const L = [{ id: 'plan', type: 'plan', name: 'План этажа', e: null }];
  for (const e of S.ents) {
    if (e.type === 'sect')
      L.push({
        id: e.id,
        type: e.kind === 'elev' ? 'elev' : 'sect',
        name: (e.kind === 'elev' ? 'Развёртка ' : 'Разрез ') + (e.name || ''),
        e
      });
    if (e.type === 'node')
      L.push({ id: e.id, type: 'node', name: `Узел ${e.num}${e.title ? ' · ' + e.title : ''}`, e });
    if (e.type === 'view3') L.push({ id: e.id, type: 'v3' + e.kind, name: `${V3K[e.kind]} ${e.name}`, e });
  }
  // drafting stages (раздел «Черчение»): plans with their own layers, annotations and hidden elements
  for (const st of (S.x.stages && S.x.stages.list) || [])
    L.push({ id: 'st' + st.id, type: 'stage', name: `Стадия «${st.n}»`, e: null, st });
  return L;
}
export function vwOf(v) {
  if (v.type === 'stage') {
    if (!v.st.layers) v.st.layers = {};
    return v.st;
  }
  if (v.type === 'plan') {
    S.x.planView = S.x.planView || { scale: 50, sheet: '', layers: {} };
    return S.x.planView;
  }
  const def = {
    scale: v.type === 'node' ? 10 : v.type === 'elev' ? 20 : v.type === 'v3box' ? 20 : 50,
    style: v.type === 'v3sb' ? 'revit' : '',
    depth: v.type === 'elev' ? 900 : 4000,
    sheet: v.e.sheet || '',
    layers: {},
    detail: true,
    eng: true,
    explode: null,
    f: 0.6,
    cats: {}
  };
  const vw = v.e.vw || (v.e.vw = {});
  for (const k in def) if (!(k in vw)) vw[k] = def[k];
  return vw;
}
/** Section «Расчёты и подписи» of the dialog of a plan view: the state of each overlay (cfg.ovl) — it goes to the viewport on «На лист». */
function ovlSection(cfg) {
  return (
    `<div class="sech" style="margin-top:6px">Расчёты и подписи</div><div class="lays">` +
    OVERLAYS.map(
      o =>
        `<label class="ck">${esc(o.title)} <select data-vo="${esc(o.id)}">${['model', ...OV_STATES]
          .map(
            st =>
              `<option value="${esc(st)}" ${((cfg.ovl && cfg.ovl[o.id]) || 'model') === st ? 'selected' : ''}>${esc(OV_LABEL[st])}</option>`
          )
          .join('')}</select></label>`
    ).join('') +
    `</div>`
  );
}
function renderViewsDialog() {
  const L = viewsList();
  if (!L.some(v => String(v.id) === String(VW.sel))) VW.sel = 'plan';
  const v = L.find(x => String(x.id) === String(VW.sel));
  const cfg = vwOf(v);
  const e = v.e;
  const grp = [
    ['Планы', 'plan'],
    ['Разрезы', 'sect'],
    ['Развёртки стен', 'elev'],
    ['Узлы', 'node'],
    ['Инженерные: горизонтальные разрезы', 'v3h'],
    ['Инженерные: сложные разрезы', 'v3c'],
    ['Инженерные: 3D-кубы', 'v3box'],
    ['3D-виды с секущим кубом', 'v3sb'],
    ['Стадии черчения', 'stage']
  ];
  $('#vwList').innerHTML = grp
    .map(([g, t]) => {
      const xs = L.filter(x => x.type === t);
      return (
        `<div class="grp">${g}</div>` +
        (xs.length
          ? xs
              .map(
                x =>
                  `<button data-v="${esc(x.id)}" class="${String(x.id) === String(VW.sel) ? 'on' : ''}"><span>${esc(x.name)}</span><span class="cnt">1:${escNum(vwOf(x).scale)}</span></button>`
              )
              .join('')
          : `<div class="hint" style="padding:2px 8px">нет</div>`)
      );
    })
    .join('');
  const lay = S.layers
    .map(
      l =>
        `<label class="ck"><input type="checkbox" data-vl="${esc(l.name)}" ${cfg.layers[l.name] === false ? '' : 'checked'}>${esc(l.name)}</label>`
    )
    .join('');
  const num = (lab, id, val) => `<label>${lab}<input id="${id}" type="number" value="${fmt(val)}"></label>`;
  let extra = '';
  if (v.type === 'sect' || v.type === 'elev')
    extra =
      num('Глубина вида, мм', 'vwDepth', cfg.depth) +
      `<label class="ck" style="align-self:end"><input type="checkbox" id="vwFlip" ${e.flip ? 'checked' : ''}>Смотреть в другую сторону</label>`;
  if (v.type === 'v3h') extra = num('Высота секущей плоскости', 'vwZ', e.z) + num('Видно вниз до отметки', 'vwZb', 0);
  if (v.type === 'v3c')
    extra =
      `<label>Ориентация<select id="vwOr"><option value="v" ${e.orient !== 'h' ? 'selected' : ''}>вертикальная (развёрнутая)</option><option value="h" ${e.orient === 'h' ? 'selected' : ''}>горизонтальная (ступенчатая)</option></select></label>` +
      (e.orient === 'h'
        ? num('Высота слева от линии', 'vwZ1', e.z1) + num('Высота справа', 'vwZ2', e.z2)
        : num('Глубина вида, мм', 'vwDepth', cfg.depth) +
          `<label class="ck" style="align-self:end"><input type="checkbox" id="vwFlip" ${e.flip ? 'checked' : ''}>Смотреть в другую сторону</label>`);
  if (v.type === 'v3box') {
    const inside = v3inside(e);
    extra =
      num('Низ куба', 'vwZ0', e.z0) +
      num('Верх куба', 'vwZ1b', e.z1) +
      `<label class="span2">Составные части объекта<select id="vwEx"><option value="">— не раскладывать —</option>${inside.map(x => `<option value="${esc(x.id)}" ${cfg.explode === x.id ? 'selected' : ''}>${esc(groupName(x))}</option>`).join('')}</select></label><label class="span2">Разнос частей<input type="range" id="vwF" min="0" max="100" value="${Math.round((cfg.f ?? 0.6) * 100)}"></label>`;
  }
  if (v.type === 'v3sb')
    extra =
      num('Низ куба', 'vwZ0', e.z0) +
      num('Верх куба', 'vwZ1b', e.z1) +
      `<label>Графика<select id="vwSt">${[
        ['revit', 'Тонированный с кромками'],
        ['hidden', 'Скрытые линии'],
        ['color', 'Цвет с контурами'],
        ['shade', 'Тонировка без линий'],
        ['lines', 'Линии (чертёж)']
      ]
        .map(([k, n]) => `<option value="${k}" ${(cfg.style || 'revit') === k ? 'selected' : ''}>${n}</option>`)
        .join(
          ''
        )}</select></label><label class="ck" style="align-self:end"><input type="checkbox" id="vwEdg" ${cfg.edges !== false ? 'checked' : ''}>Показать границы куба</label>`;
  const det =
    v.type !== 'plan' && v.type !== 'node' && v.type !== 'v3sb'
      ? `<label class="ck span2"><input type="checkbox" id="vwDet" ${cfg.detail !== false ? 'checked' : ''}>Стены послойно (пирог: листы, профили, утеплитель)</label><label class="ck span2"><input type="checkbox" id="vwEng" ${cfg.eng !== false ? 'checked' : ''}>Монтажные трассы проводов: гофра, опуски, штробы, подрозетники</label>`
      : '';
  const fillSel =
    det || v.type === 'v3sb'
      ? `<label class="span2">Заливка сечения<select id="vwFill">${[
          ['', v.type === 'v3sb' ? 'Чёрная (по умолчанию)' : 'По материалам слоёв (по умолчанию)'],
          ['black', 'Чёрная'],
          ['mat', 'По материалам слоёв']
        ]
          .map(([k, n]) => `<option value="${k}" ${(cfg.fill || '') === k ? 'selected' : ''}>${n}</option>`)
          .join('')}</select></label>`
      : '';
  $('#vwForm').innerHTML =
    `<div class="form win-form two"><label>Название<input id="vwName" value="${esc(e ? (v.type === 'node' ? e.title || '' : e.name || '') : v.st ? v.st.n : 'План этажа')}" ${v.type === 'plan' ? 'disabled' : ''}></label>
    <label>Масштаб<select id="vwScale">${SCALES.map(s => `<option value="${s}" ${s === cfg.scale ? 'selected' : ''}>1:${s}</option>`).join('')}</select></label>${extra}<label>Лист<input id="vwSheet" value="${esc(cfg.sheet || '')}"></label>${
      v.type === 'stage'
        ? ''
        : `<label>Стадия<select id="vwStage"><option value="">Без стадии (вся модель)</option>${(
            (S.x.stages && S.x.stages.list) ||
            []
          )
            .map(st => `<option value="${esc(st.id)}" ${cfg.stage === st.id ? 'selected' : ''}>${esc(st.n)}</option>`)
            .join('')}</select></label><label>Фазы<select id="vwPhase">${[
            ['', cfg.stage != null ? 'Как в стадии' : 'Модель (без демонтажа)'],
            ['demo', 'Демонтаж: сносимое красным'],
            ['new', 'Монтаж: новое зелёным'],
            ['all', 'Всё вместе']
          ]
            .map(([k, n]) => `<option value="${k}" ${(cfg.phase || '') === k ? 'selected' : ''}>${n}</option>`)
            .join('')}</select></label>`
    }${fillSel}${det}</div>
    ${v.type !== 'plan' && v.type !== 'node' ? catsUI(cfg) : ''}<div class="sech" style="margin-top:6px">Видимые слои</div><div class="lays">${lay}</div>${v.type === 'plan' || v.type === 'stage' ? ovlSection(cfg) : ''}
    <div class="btnrow">${e ? `<button class="btn" id="vwShow">Показать на плане</button>` : ''}${v.type === 'sect' || v.type === 'elev' ? `<button class="btn ${S.x.clip === v.id ? 'pri' : ''}" id="vwClip">${S.x.clip === v.id ? 'Снять подрезку 3D' : 'Подрезать 3D'}</button>` : ''}${v.type === 'v3box' ? `<button class="btn" id="vwFit">Вписать вид</button>` : ''}${v.type === 'v3sb' ? `<button class="btn" id="vwHome">Домой (изометрия)</button>` : ''}<button class="btn pri" id="vwToSheet" title="Поставить вид на текущий лист раздела «Проект»">На лист</button></div>
    <p class="hint">${{ plan: 'План — общий вид модели со своими видимыми слоями.', node: 'Узел — фрагмент плана в крупном масштабе; стены показываются с пирогом (листы, профили, утеплитель) и выносками слоёв.', sect: 'Вертикальный разрез из 3D-модели в ортогональной проекции.', elev: 'Развёртка стены из 3D-модели.', v3h: 'Горизонтальный разрез: всё ниже секущей плоскости в пределах прямоугольника, вид сверху.', v3c: 'Сложный разрез: вертикальный — участки линии разворачиваются в одну плоскость; горизонтальный — слева и справа от линии разные высоты сечения.', v3box: '3D-куб: видно только то, что внутри куба. Вращайте мышью. «Составные части» раскладывает выбранный объект на элементы.', stage: 'Стадия черчения: план со своими слоями, размерами и текстами, скрытыми элементами. Открывается и настраивается в разделе «Черчение».', v3sb: '3D-вид с секущим кубом: тонировка материалов с кромками, сечения на гранях куба залиты. Видовой домик справа сверху — щелчок по стене, крыше, ребру, углу или букве компаса; кнопка-домик — изометрия.' }[v.type]}</p>`;
  const ch = () => {
    changed();
    renderViews();
  };
  const on = (id, f) => {
    const x = $('#' + id);
    if (x)
      x.onchange = () => {
        pushUndo();
        f(x);
        ch();
      };
  };
  on('vwName', x => {
    if (v.type === 'stage') v.st.n = x.value || v.st.n;
    else if (v.type === 'node') e.title = x.value;
    else e.name = x.value;
  });
  on('vwScale', x => (cfg.scale = +x.value));
  on('vwStage', x => {
    if (x.value) cfg.stage = +x.value;
    else delete cfg.stage;
  });
  on('vwPhase', x => {
    if (x.value) cfg.phase = x.value;
    else delete cfg.phase;
  });
  on('vwDepth', x => (cfg.depth = Math.max(50, parseFloat(x.value) || 1000)));
  on('vwFlip', x => (e.flip = x.checked));
  on('vwSheet', x => {
    cfg.sheet = x.value;
    if (v.type === 'node') e.sheet = x.value;
  });
  on('vwZ', x => (e.z = parseFloat(x.value) || 0));
  on('vwZb', x => (cfg.zb = parseFloat(x.value) || 0));
  on('vwOr', x => (e.orient = x.value));
  on('vwZ1', x => (e.z1 = parseFloat(x.value) || 0));
  on('vwZ2', x => (e.z2 = parseFloat(x.value) || 0));
  on('vwZ0', x => (e.z0 = parseFloat(x.value) || 0));
  on('vwZ1b', x => (e.z1 = parseFloat(x.value) || 0));
  on('vwDet', x => (cfg.detail = x.checked));
  on('vwSt', x => (cfg.style = x.value));
  on('vwEdg', x => (cfg.edges = x.checked));
  on('vwFill', x => (cfg.fill = x.value));
  const tsb = $('#vwToSheet');
  if (tsb)
    tsb.onclick = () => {
      if (!uiHooks.viewToSheet) return;
      $('#viewdlg').hidden = true;
      uiHooks.viewToSheet(v.id);
    };
  const hb = $('#vwHome');
  if (hb)
    hb.onclick = () => {
      pushUndo();
      cfg.dir = [1, 1, -0.82];
      cfg.zoom = 1;
      cfg.pan = [0, 0];
      ch();
    };
  on('vwEng', x => (cfg.eng = x.checked));
  on('vwEx', x => (cfg.explode = x.value ? +x.value : null));
  const fr = $('#vwF');
  if (fr)
    fr.oninput = () => {
      cfg.f = +fr.value / 100;
      VW.extraKey = null;
      vwPreview();
    };
  $('#vwForm')
    .querySelectorAll('[data-vl]')
    .forEach(
      i =>
        (i.onchange = () => {
          cfg.layers[i.dataset.vl] = i.checked;
          changed();
          VW.extraKey = null;
          vwPreview();
        })
    );
  $('#vwForm')
    .querySelectorAll('[data-vo]')
    .forEach(
      i =>
        (i.onchange = () => {
          pushUndo();
          if (i.value === 'model') {
            if (cfg.ovl) delete cfg.ovl[i.dataset.vo];
            if (cfg.ovl && !Object.keys(cfg.ovl).length) delete cfg.ovl;
          } else (cfg.ovl = cfg.ovl || {})[i.dataset.vo] = i.value;
          changed();
          VW.extraKey = null;
          vwPreview();
        })
    );
  bindCats($('#vwForm'), cfg, () => {
    changed();
    vwPreview();
    req3();
  });
  const sh = $('#vwShow');
  if (sh)
    sh.onclick = () => {
      $('#viewdlg').hidden = true;
      selectAndShow(v.id);
    };
  const cl = $('#vwClip');
  if (cl)
    cl.onclick = () => {
      XT.sect.action(e, 'clip');
      renderViews();
    };
  const fi = $('#vwFit');
  if (fi)
    fi.onclick = () => {
      VW.fitKey = null;
      vwPreview();
    };
  $('#vwTitle').textContent = v.name;
  setTimeout(vwPreview, 10);
}
function v3inside(e) {
  const r = v3rect(e);
  return S.ents.filter(
    x =>
      visible(x) &&
      [
        'wall',
        'door',
        'window',
        'ceil',
        'gbody',
        'fix',
        'col',
        'beam',
        'trim',
        'reinf',
        'dev',
        'pipe',
        'slab',
        'rhatch',
        'stair',
        'rail',
        'floorz'
      ].includes(x.type) &&
      samplePts(x).some(p => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
  );
}
export function vwExtra(cfg, layOn, explodeId) {
  // build detailed replacement objects
  const extra = new THREE.Group();
  const hide = [];
  if (cfg.detail !== false)
    for (const [id, o] of V3.objs) {
      const e = byId(id);
      if (!e || e.type !== 'wall' || !layOn(e.layer) || id === explodeId) continue;
      const g = wallLayers3D(e);
      if (g) {
        g.userData.eid = id;
        g.userData.capLayers = true;
        extra.add(g);
        hide.push(o.obj);
      }
    }
  if (cfg.detail !== false)
    for (const [id, o] of V3.objs) {
      const e = byId(id);
      if (
        !e ||
        !layOn(e.layer) ||
        id === explodeId ||
        !((e.type === 'ceil' && e.kind === 'gkl') || e.type === 'gbody') ||
        !XT[e.type].parts3
      )
        continue;
      const g = XT[e.type].parts3(e);
      if (g) {
        g.userData.eid = id;
        g.userData.capLayers = true;
        extra.add(g);
        hide.push(o.obj);
      }
    }
  if (cfg.eng !== false)
    for (const [id, o] of V3.objs) {
      const e = byId(id);
      if (!e || e.type !== 'wire' || !layOn(e.layer)) continue;
      let g = null;
      try {
        g = wireEng3D(e);
      } catch (err) {
        console.error(err);
      }
      if (g) {
        g.userData.eid = id;
        extra.add(g);
        hide.push(o.obj);
      }
    }
  let parts = [];
  if (explodeId != null) {
    const e = byId(explodeId),
      o = V3.objs.get(explodeId);
    if (e) {
      const g = partsOf(e, cfg.f ?? 0.6);
      if (g) {
        g.userData.eid = explodeId;
        g.userData.capLayers = true;
        extra.add(g);
        if (o) hide.push(o.obj);
        parts = partsList(g);
      }
    }
  }
  return { extra, hide, parts, cats: cfg.cats || {} };
}
function withScene(X, layOn, fn) {
  try {
    cutReset();
    if (X) X.extra.children.forEach(g => cutSet(g, 1, 0));
  } catch (err) {}
  // the views of sheets show the whole model: the screen-only hiding of objects is suspended meanwhile
  hide3Pause();
  const vis = [];
  for (const [id, o] of V3.objs) {
    const en = byId(id);
    vis.push([o.obj, o.obj.visible]);
    if (en && !layOn(en.layer)) o.obj.visible = false;
  }
  X.hide.forEach(o => (o.visible = false));
  V3.scene.add(X.extra);
  const bg = V3.scene.background,
    gv = V3.grid.visible,
    tcv = V3.tc.visible;
  V3.grid.visible = false;
  V3.tc.visible = false;
  const rv = sceneVis(X);
  try {
    fn();
  } finally {
    rv();
    V3.scene.remove(X.extra);
    V3.scene.background = bg;
    V3.grid.visible = gv;
    V3.tc.visible = tcv;
    vis.forEach(([o, v]) => (o.visible = v));
    hide3Resume();
  }
}
function orthoShot(r, ww, hh, cam, planes, X, layOn, bg, fill) {
  glTouch(r);
  r.setPixelRatio(glRatio(4, false));
  r.setSize(Math.max(1, Math.round(ww)), Math.max(1, Math.round(hh)), false);
  r.clippingPlanes = planes;
  withScene(X, layOn, () => {
    V3.scene.background = new THREE.Color(bg ?? 0xf4f2ee);
    renderScene(r, V3.scene, cam, { mode: fill });
  });
  return r.domElement;
}
function sectCam(a, b, dir, depth, zMid, ww, hh, Hz) {
  const u = nrm(sub(b, a));
  const L = dist(a, b);
  const m = mid(a, b);
  const s = Math.max((L + 200) / ww, (Hz + 200) / hh);
  const cam = new THREE.OrthographicCamera((-ww * s) / 2, (ww * s) / 2, (hh * s) / 2, (-hh * s) / 2, 1, depth + 20);
  cam.up.set(0, 0, 1);
  cam.position.set(m.x - dir.x * 10, m.y - dir.y * 10, zMid);
  cam.lookAt(m.x + dir.x, m.y + dir.y, zMid);
  cam.updateProjectionMatrix();
  return { cam, s };
}
const plane = (nx, ny, nz, px, py, pz) =>
  new THREE.Plane(new THREE.Vector3(nx, ny, nz), -(nx * px + ny * py + nz * pz));
function vwPreview() {
  const cvs = $('#vwCv');
  if (!cvs || $('#viewdlg').hidden) return;
  const L = viewsList();
  const v = L.find(x => String(x.id) === String(VW.sel));
  if (!v) return;
  const cfg = vwOf(v);
  const e = v.e;
  const host3 = $('#vw3');
  const r = cvs.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const layOn = n => cfg.layers[n] !== false;
  if (v.type === 'v3sb' && uiHooks.sbPreview) {
    cvs.hidden = false;
    if (host3) host3.hidden = true;
    return uiHooks.sbPreview(cvs, v, cfg);
  }
  cvs.onpointerdown = cvs.onpointermove = cvs.onpointerup = cvs.onwheel = cvs.ondblclick = null;
  cvs.style.cursor = '';
  const interactive = v.type === 'v3box';
  cvs.hidden = interactive;
  if (host3) host3.hidden = !interactive;
  if (interactive) return vwBox(v, cfg, layOn);
  cvs.width = Math.max(1, r.width * dpr);
  cvs.height = Math.max(1, r.height * dpr);
  const c = cvs.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#f4f2ee';
  c.fillRect(0, 0, r.width, r.height);
  const caption = t => {
    c.fillStyle = '#2b2f35';
    c.font = `600 13px ${TFONT}`;
    c.textAlign = 'left';
    c.fillText(t, 14, r.height - 14);
  };
  if (v.type === 'plan' || v.type === 'node' || v.type === 'stage') {
    if (!W || !H) {
      c.fillStyle = '#555';
      c.font = `13px ${TFONT}`;
      c.fillText('Переключитесь на «План», чтобы построить превью', 14, 24);
      return;
    }
    const sv = { ...view };
    view.a = 0; // the preview of a plan is not turned
    const saved = S.layers.map(l => [l, l.on]);
    S.layers.forEach(l => {
      if (!layOn(l.name)) l.on = false;
    });
    let cx, cy, span;
    if (v.type === 'node') {
      cx = e.c.x;
      cy = e.c.y;
      span = e.r * 2.3;
    } else {
      const ps = S.ents.filter(visible).flatMap(samplePts);
      const xs = ps.map(p => p.x),
        ys = ps.map(p => p.y);
      cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.08;
    }
    view.x = cx;
    view.y = cy;
    view.k = Math.min(W, H) / span;
    const g = modes.grid;
    modes.grid = false;
    const sel = S.sel;
    selSet();
    nodeState.pieForce = v.type === 'node';
    const stOv = docView.stageOv,
      phOv = docView.phaseOv;
    docView.stageOv = v.type === 'stage' ? v.st.id : (cfg.stage ?? null);
    docView.phaseOv = v.type === 'stage' ? null : cfg.phase || null;
    try {
      render();
    } finally {
      docView.stageOv = stOv;
      docView.phaseOv = phOv;
    }
    nodeState.pieForce = false;
    const side = Math.min(W, H) * DPR;
    const D_ = Math.min(r.width, r.height - 30),
      ox = (r.width - D_) / 2;
    c.drawImage(cv, (W * DPR - side) / 2, (H * DPR - side) / 2, side, side, ox, 0, D_, D_);
    if (v.type === 'node')
      nodePieLabels(
        c,
        e,
        { cx, cy, k: ((D_ / (Math.min(W, H) / view.k)) * view.k) / view.k, ox, D_, span: Math.min(W, H) / view.k },
        r
      );
    selAssign(sel);
    modes.grid = g;
    saved.forEach(([l, on]) => (l.on = on));
    Object.assign(view, sv);
    dirty();
    caption(`${v.name} · М 1:${cfg.scale}${cfg.sheet ? ' · лист ' + cfg.sheet : ''}`);
    return;
  }
  if (!HAS3()) {
    caption('3D-библиотека недоступна');
    return;
  }
  if (!V3.inited && !init3D()) return;
  sync3D(true);
  if (!VW.inited) {
    VW.r = glCreate(
      'sheet',
      { antialias: true, preserveDrawingBuffer: true },
      {
        onRelease: () => {
          VW.r = null;
          VW.inited = false;
        }
      }
    );
    if (!VW.r) return;
    VW.r.outputEncoding = THREE.sRGBEncoding;
    VW.inited = true;
  }
  const X = vwExtra(cfg, layOn, null);
  setTimeout(() => disposeObj(X.extra), 0);
  const ww = r.width,
    hh = r.height - 30;
  const Hz = S.ceil + 600;
  if (v.type === 'sect' || v.type === 'elev') {
    const d = XT.sect.dir(e);
    const { cam } = sectCam(e.a, e.b, d, cfg.depth, S.ceil / 2, ww, hh, Hz);
    const m = mid(e.a, e.b);
    c.drawImage(
      orthoShot(
        VW.r,
        ww,
        hh,
        cam,
        [plane(d.x, d.y, 0, m.x, m.y, 0)],
        X,
        layOn,
        undefined,
        capFillRule('sect', cfg.fill)
      ),
      0,
      0,
      ww,
      hh
    );
    caption(`${v.name} · М 1:${cfg.scale} · глубина ${fmt(cfg.depth)}`);
    return;
  }
  if (v.type === 'v3h' || (v.type === 'v3c' && e.orient === 'h')) {
    const rr =
      v.type === 'v3h'
        ? v3rect(e)
        : (() => {
            const ps = S.ents.filter(x => visible(x) && x.type !== 'view3').flatMap(samplePts);
            const xs = ps.map(p => p.x),
              ys = ps.map(p => p.y);
            return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
          })();
    const cx = (rr.x0 + rr.x1) / 2,
      cy = (rr.y0 + rr.y1) / 2,
      Wd = rr.x1 - rr.x0 + 200,
      Hd = rr.y1 - rr.y0 + 200;
    const s = Math.max(Wd / ww, Hd / hh);
    const shot = z => {
      const cam = new THREE.OrthographicCamera(
        (-ww * s) / 2,
        (ww * s) / 2,
        (hh * s) / 2,
        (-hh * s) / 2,
        1,
        z - (cfg.zb || 0) + 40
      );
      cam.up.set(0, 1, 0);
      cam.position.set(cx, cy, z + 10);
      cam.lookAt(cx, cy, z - 1);
      cam.updateProjectionMatrix();
      const pl = [plane(0, 0, -1, 0, 0, z)];
      if (v.type === 'v3h')
        pl.push(
          plane(1, 0, 0, rr.x0, 0, 0),
          plane(-1, 0, 0, rr.x1, 0, 0),
          plane(0, 1, 0, 0, rr.y0, 0),
          plane(0, -1, 0, 0, rr.y1, 0)
        );
      return orthoShot(VW.r, ww, hh, cam, pl, X, layOn, undefined, capFillRule('hsect', cfg.fill));
    };
    if (v.type === 'v3h') {
      c.drawImage(shot(e.z), 0, 0, ww, hh);
      caption(`${v.name} · секущая +${fmt(e.z)} · М 1:${cfg.scale}`);
      return;
    }
    c.drawImage(shot(e.z1), 0, 0, ww, hh);
    const tmp = document.createElement('canvas');
    tmp.width = ww;
    tmp.height = hh;
    tmp.getContext('2d').drawImage(shot(e.z2), 0, 0, ww, hh);
    const toC = p => [(p.x - cx) / s + ww / 2, hh / 2 - (p.y - cy) / s];
    const right = e.pts.concat(offsetLine(e.pts, -1e6).reverse());
    c.save();
    c.beginPath();
    right.forEach((p, i) => {
      const [x, y] = toC(p);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.closePath();
    c.clip();
    c.drawImage(tmp, 0, 0);
    c.restore();
    c.strokeStyle = '#c0392b';
    c.setLineDash([10, 4, 2, 4]);
    c.lineWidth = 1.4;
    c.beginPath();
    e.pts.forEach((p, i) => {
      const [x, y] = toC(p);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
    c.setLineDash([]);
    caption(`${v.name} · слева +${fmt(e.z1)}, справа +${fmt(e.z2)} · М 1:${cfg.scale}`);
    return;
  }
  if (v.type === 'v3c') {
    const segs = e.pts
      .slice(1)
      .map((p, i) => ({ a: e.pts[i], b: p, L: dist(e.pts[i], p) }))
      .filter(s_ => s_.L > 1);
    const tot = segs.reduce((a, s_) => a + s_.L, 0);
    const s = Math.max((tot + 200) / ww, (Hz + 200) / hh);
    let x = (ww - tot / s) / 2;
    const u0 = nrm(sub(e.pts[1], e.pts[0]));
    const sideSign = e.flip ? -1 : 1;
    for (const sg of e.flip ? segs.slice().reverse() : segs) {
      const u = nrm(sub(sg.b, sg.a));
      const d = mul(P(-u.y, u.x), sideSign);
      const pw = sg.L / s;
      const m = mid(sg.a, sg.b);
      const cam = new THREE.OrthographicCamera(
        (-pw * s) / 2,
        (pw * s) / 2,
        (hh * s) / 2,
        (-hh * s) / 2,
        1,
        cfg.depth + 20
      );
      cam.up.set(0, 0, 1);
      cam.position.set(m.x - d.x * 10, m.y - d.y * 10, S.ceil / 2);
      cam.lookAt(m.x + d.x, m.y + d.y, S.ceil / 2);
      cam.updateProjectionMatrix();
      const img = orthoShot(
        VW.r,
        pw,
        hh,
        cam,
        [
          plane(d.x, d.y, 0, m.x, m.y, 0),
          plane(u.x, u.y, 0, sg.a.x, sg.a.y, 0),
          plane(-u.x, -u.y, 0, sg.b.x, sg.b.y, 0)
        ],
        X,
        layOn,
        undefined,
        capFillRule('csect', cfg.fill)
      );
      c.drawImage(img, x, 0, pw, hh);
      x += pw;
      c.strokeStyle = '#c0392b';
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(x, 10);
      c.lineTo(x, hh - 10);
      c.stroke();
      c.setLineDash([]);
    }
    caption(`${v.name} · развёрнутый, участков ${segs.length} · М 1:${cfg.scale}`);
    return;
  }
}
function vwBox(v, cfg, layOn) {
  const e = v.e;
  const host = $('#vw3');
  if (!HAS3() || !THREE.OrbitControls) {
    host.innerHTML = '<div class="hint" style="padding:12px">3D-библиотека недоступна</div>';
    return;
  }
  if (!V3.inited && !init3D()) return;
  sync3D(true);
  if (!VW.box) {
    VW.box = make3View(host, 0xeceae4, () => (VW.box = null));
    VW.box.scene = V3.scene;
  }
  const B = VW.box;
  const r_ = v3rect(e);
  const key = JSON.stringify([e.id, cfg.detail, cfg.eng, cfg.explode, cfg.f, cfg.layers, documentState.docVer]);
  if (VW.extraKey !== key) {
    if (VW.X) disposeObj(VW.X.extra);
    VW.X = vwExtra(cfg, layOn, cfg.explode);
    VW.extraKey = key;
    B.parts = VW.X.parts;
  }
  VW.X.cats = cfg.cats || {};
  const planes = [
    plane(1, 0, 0, r_.x0, 0, 0),
    plane(-1, 0, 0, r_.x1, 0, 0),
    plane(0, 1, 0, 0, r_.y0, 0),
    plane(0, -1, 0, 0, r_.y1, 0),
    // the floor plane sits 2 mm lower: a covering lying exactly in it must not be cut at random by the rounding of the clip test
    plane(0, 0, 1, 0, 0, e.z0 - 2),
    plane(0, 0, -1, 0, 0, e.z1)
  ];
  const orig = B.render;
  B.r.clippingPlanes = planes;
  B.render = function () {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    withScene(VW.X, layOn, () => {
      V3.scene.background = new THREE.Color(0xeceae4);
      renderScene(B.r, V3.scene, B.cam, { mode: capFillRule('vbox', cfg.fill) });
    });
    const lab = B.lab;
    lab.innerHTML = (B.parts || [])
      .filter(p => (cfg.cats || {})[entCat(byId(cfg.explode), p.name)] !== 'off')
      .slice(0, 30)
      .map(p => {
        const q = p.pc.clone().project(B.cam);
        if (q.z > 1) return '';
        return `<span style="left:${(((q.x + 1) / 2) * w).toFixed(0)}px;top:${(((1 - q.y) / 2) * h).toFixed(0)}px">${esc(p.name)}</span>`;
      })
      .join('');
  };
  const fk = JSON.stringify([e.id, e.a, e.b, e.z0, e.z1]);
  if (VW.fitKey !== fk) {
    VW.fitKey = fk;
    B.fit(new THREE.Box3(new THREE.Vector3(r_.x0, r_.y0, e.z0), new THREE.Vector3(r_.x1, r_.y1, e.z1)));
  }
  B.render();
}

/* ---------- component visibility in sections: show / x-ray / hide ---------- */
const VCATS = [
  ['gkl', 'Листы ГКЛ/ГВЛ'],
  ['frame', 'Каркас: профили, подвесы'],
  ['ins', 'Утеплитель'],
  ['fix', 'Крепёж: шурупы, дюбели, анкеры'],
  ['tape', 'Ленты, шпаклёвка, клей'],
  ['struct', 'Несущее: кладка, бетон, колонны'],
  ['finish', 'Отделка: штукатурка, плитка, профили'],
  ['reinf', 'Усиления и закладные'],
  ['open', 'Двери и окна'],
  ['ceil', 'Потолки (натяжные, по плите)'],
  ['slab', 'Перекрытия и полы'],
  ['mep', 'Инженерия: трубы, кабели, приборы'],
  ['furn', 'Мебель и сантехника'],
  ['other', 'Прочее']
];
export const VST = { on: 'видно', ghost: 'прозрачно', off: 'скрыто' };
export function partCat(name) {
  const n = name || '';
  if (/Шуруп|Дюбел|Анкер|анкерами|Уголок/i.test(n)) return 'fix';
  if (/Лента|Шпакл|Клей|Грунт/i.test(n)) return 'tape';
  if (/минват|минерал|утепл/i.test(n)) return 'ins';
  if (/Основание/.test(n)) return 'struct';
  if (/Лист|ГКЛ|ГВЛ|Обшивка/.test(n)) return 'gkl';
  const m = MATS[n.split(',')[0].trim()];
  if (m) return m.cls === 'plas' ? 'finish' : m.cls === 'ins' ? 'ins' : 'struct';
  if (
    /Профил|Стойк|Направляющ|ПП |ПН|ПС|ПУ|Подвес|Тяга подвеса|Каркас|краб|Соединитель двухуровневый|Консоль|Труба профильная|Рама инсталляции|Брус|Усиление проёма/.test(
      n
    )
  )
    return 'frame';
  if (/Штукатур|Плитк|Краск/i.test(n)) return 'finish';
  if (/Арматур|Хомут|Колонна|Ригель|Бетон/i.test(n)) return 'struct';
  return null;
}
const ENTCAT = {
  wall: 'struct',
  col: 'struct',
  beam: 'struct',
  door: 'open',
  window: 'open',
  ceil: 'ceil',
  slab: 'slab',
  floor: 'slab',
  pipe: 'mep',
  wire: 'mep',
  dev: 'mep',
  duct: 'mep',
  vterm: 'mep',
  panel: 'mep',
  fix: 'furn',
  inst: 'furn',
  asset: 'furn',
  trim: 'finish',
  reinf: 'reinf',
  gbody: 'gkl',
  solid: 'gkl'
};
function entCat(e, part) {
  if (!e) return 'other';
  if (['wall', 'ceil', 'gbody', 'reinf', 'col', 'beam', 'slab'].includes(e.type)) {
    const c = partCat(part);
    if (c) return c;
    if (e.type === 'wall') {
      const t = typeOf(e);
      return isFramedType(t) ? 'gkl' : 'struct';
    }
    if (e.type === 'ceil' && e.kind === 'gkl') return 'gkl';
  }
  return ENTCAT[e.type] || 'other';
}
const GHOSTM = new Map();
function vGhostMat(m) {
  if (!m) return m;
  let g = GHOSTM.get(m);
  if (!g) {
    g = m.clone();
    g.transparent = true;
    g.opacity = m.isLineBasicMaterial ? 0.15 : 0.22;
    g.depthWrite = false;
    GHOSTM.set(m, g);
  }
  return g;
}
export function applyVis(root, stateOf) {
  // stateOf(mesh)->'on'|'ghost'|'off'; returns restore()
  const undo = [];
  root.traverse(m => {
    if (!(m.isMesh || m.isLineSegments)) return;
    const st = stateOf(m);
    if (!st || st === 'on') return;
    undo.push([m, m.visible, m.material]);
    if (st === 'off') m.visible = false;
    else if (m.visible) {
      m.material = vGhostMat(m.material);
    }
  });
  return () =>
    undo.forEach(([m, v, mt]) => {
      m.visible = v;
      m.material = mt;
    });
}
export function sceneVis(X) {
  const cats = X.cats || {};
  const parts = X.parts3 || {};
  if (!Object.values(cats).some(v => v && v !== 'on') && !Object.values(parts).some(v => v && v !== 'on'))
    return () => {};
  const undo = [];
  const run = (root, e) =>
    undo.push(
      applyVis(root, m => {
        // hardware stays when the shell is hidden or faded (the «Фурнитура» switch of «Показ ▾» hides it)
        if (m.userData.hw && V3.hw !== false) return 'on';
        const p = m.userData.part;
        if (p && parts[p] && parts[p] !== 'on') return parts[p];
        return cats[entCat(e, p)];
      })
    );
  for (const [id, o] of V3.objs) {
    if (o.obj.visible) run(o.obj, byId(id));
  }
  for (const g of X.extra.children) run(g, byId(g.userData.eid));
  return () => undo.reverse().forEach(f => f());
}
export function catsUI(cfg, present) {
  const cats = cfg.cats || (cfg.cats = {});
  const list = VCATS.filter(([k]) => !present || present.has(k));
  return `<div class="sech" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center">Состав в разрезе<span class="hint" style="text-transform:none;letter-spacing:0">щелчок: видно → прозрачно → скрыто</span></div>
  <div class="vcats">${list.map(([k, n]) => `<button class="vcat st-${cats[k] || 'on'}" data-vc="${k}" title="${VST[cats[k] || 'on']}"><i></i>${esc(n)}</button>`).join('')}</div>
  <div class="btnrow" style="margin-top:4px"><button class="btn" data-vp="all">Всё видно</button><button class="btn" data-vp="frame">Только каркас</button><button class="btn" data-vp="nosheet">Без обшивки</button><button class="btn" data-vp="xray">Рентген обшивки</button><button class="btn" data-vp="mep">Инженерия в стенах</button></div>`;
}
const VPRESET = {
  all: {},
  frame: Object.fromEntries(VCATS.map(([k]) => [k, ['frame', 'fix', 'reinf'].includes(k) ? 'on' : 'off'])),
  nosheet: { gkl: 'off', finish: 'off', tape: 'off' },
  xray: { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' },
  mep: { gkl: 'ghost', ins: 'off', finish: 'ghost', tape: 'off', struct: 'ghost', furn: 'ghost', ceil: 'ghost' }
};
/** A preset of the composition of the 3D view (all / frame / nosheet / xray / mep) as {category: 'ghost' | 'off'}; null — no such preset or nothing to hide. */
export const catPreset = id => (VPRESET[id] && Object.keys(VPRESET[id]).length ? VPRESET[id] : null);
export function bindCats(root, cfg, after) {
  const cats = cfg.cats || (cfg.cats = {});
  root.querySelectorAll('[data-vc]').forEach(
    b =>
      (b.onclick = () => {
        const k = b.dataset.vc;
        const nx = { on: 'ghost', ghost: 'off', off: 'on' }[cats[k] || 'on'];
        if (nx === 'on') delete cats[k];
        else cats[k] = nx;
        b.className = 'vcat st-' + nx;
        b.title = VST[nx];
        after();
      })
  );
  root.querySelectorAll('[data-vp]').forEach(
    b =>
      (b.onclick = () => {
        const p = VPRESET[b.dataset.vp];
        for (const k of Object.keys(cats)) delete cats[k];
        Object.assign(cats, p);
        root.querySelectorAll('[data-vc]').forEach(x => {
          const s = cats[x.dataset.vc] || 'on';
          x.className = 'vcat st-' + s;
          x.title = VST[s];
        });
        after();
      })
  );
}

/** Views dialog + the hatch specification sheet attached to the selected view. */
function renderViews() {
  renderViewsDialog();
  try {
    const L = viewsList();
    const v = L.find(x => String(x.id) === String(VW.sel));
    hatchViewExtra(v);
  } catch (err) {
    console.error(err);
  }
}

/* ---------- tools ---------- */
defineTools({
  views: {
    command: {
      t: 'ВИДЫ',
      m: () => {
        openViews();
        return null;
      },
      a: ['views', 'виды']
    },
    title: 'Менеджер проектных видов · ВИДЫ',
    icon: '<rect x="2.5" y="3" width="15" height="11" rx="1"/><path d="M2.5 7h15M7 7v7"/><path d="M6 17h8"/>'
  }
});
