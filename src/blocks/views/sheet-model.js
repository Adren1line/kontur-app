/**
 * blocks/views/sheet-model
 *
 * Project sheets (раздел «Проект»): the template (format, orientation, frame, title block per ГОСТ Р 21.101 form 3,
 * short form for the following sheets, studio band, additional columns), the sheet list and the items placed on a
 * sheet — viewports of the plan (a horizontal section of a level), camera viewports (sections, elevations, 3D views
 * of the model or of chosen objects), inserted drawings (furniture sets, panel, manifold, single-line diagram) and
 * specification tables. Paper coordinates are millimetres from the lower-left corner of the sheet, y up.
 */
import { S, documentState, ovState, stageById } from '../../core/document.js';
import { OVERLAYS, OV_GROUPS, OV_LABEL, OV_STATES, ovResolve } from '../../core/overlays.js';
import { LSW_GROUPS } from '../../ui/layer-switch.js';
import { LV, withLevelView } from '../building/index.js';
import { albumGeo } from './album-model.js';

export const SH_FMT = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189]
};
export const SH_STAMP = {
  gost3: 'ГОСТ Р 21.101, форма 3 (185×55)',
  gost3s: 'Форма 3 на первом листе, сокращённая (185×15) на остальных',
  studio: 'Студийная полоса (без граф подписей)',
  custom: 'Свой штамп (редактор)',
  album: 'Альбом (полосы сверху и снизу, без рамки ГОСТ)',
  none: 'Без штампа'
};
export const SH_STAGE = ['П', 'Р', 'РП', 'ЭП'];
export const SH_STYLE = {
  lines: 'Линии (чертёж)',
  hidden: 'Скрытые линии',
  revit: 'Тонированный с кромками',
  color: 'Цвет с контурами',
  shade: 'Тонировка без линий'
};
export const SH_CAM = {
  iso: ['Изометрия ЮЗ', [1, 1, -0.82]],
  iso2: ['Изометрия ЮВ', [-1, 1, -0.82]],
  iso3: ['Изометрия СВ', [-1, -1, -0.82]],
  iso4: ['Изометрия СЗ', [1, -1, -0.82]],
  front: ['Спереди (с юга)', [0, 1, 0]],
  back: ['Сзади (с севера)', [0, -1, 0]],
  left: ['Слева (с запада)', [1, 0, 0]],
  right: ['Справа (с востока)', [-1, 0, 0]],
  top: ['Сверху', [0, 0, -1]]
};
/** Default template of the project. */
function defTpl() {
  return {
    fmt: 'A3',
    orient: 'land',
    stamp: 'gost3s',
    addCols: true,
    vpTitles: true,
    fields: {
      code: '',
      object: S.x.title || 'Квартира',
      address: '',
      stage: 'Р',
      org: '',
      dev: '',
      chk: '',
      nk: '',
      gip: '',
      date: new Date().toLocaleDateString('ru-RU', { month: '2-digit', year: '2-digit' })
    }
  };
}
export function proj() {
  const x = S.x;
  if (!x.proj) x.proj = { tpl: defTpl(), sheets: [], cur: null, nid: 1 };
  const P_ = x.proj;
  if (!P_.tpl) P_.tpl = defTpl();
  if (!P_.tpl.fields) P_.tpl.fields = defTpl().fields;
  if (!P_.sheets) P_.sheets = [];
  if (!P_.nid) P_.nid = 1;
  return P_;
}
export const shById = id => proj().sheets.find(s => s.id === id);
export const shCur = () => shById(proj().cur) || proj().sheets[0] || null;
/** Sheet size, mm [w, h] (landscape: the long side horizontal). */
export function shSize(sh) {
  const T = proj().tpl;
  const [a, b] = SH_FMT[(sh && sh.fmt) || T.fmt] || SH_FMT.A3;
  const o = (sh && sh.orient) || T.orient;
  return o === 'port' ? [a, b] : [b, a];
}
export const shIndex = sh => proj().sheets.indexOf(sh);
export function addSheet(name, o = {}) {
  const P_ = proj();
  const sh = { id: P_.nid++, name: name || `Лист ${P_.sheets.length + 1}`, items: [], ...o };
  P_.sheets.push(sh);
  P_.cur = sh.id;
  return sh;
}
export function itemById(sh, id) {
  return sh ? sh.items.find(i => i.id === id) : null;
}
export function newItemId() {
  const P_ = proj();
  return 1000 + P_.nid++;
}
/** The drawable area inside the frame: [x0, y0, x1, y1] (ГОСТ: 20 mm on the left, 5 elsewhere). */
export function shInner(sh) {
  const [W, H] = shSize(sh);
  if (((sh && sh.stamp) || proj().tpl.stamp) === 'album') return albumGeo(W, H).inner;
  return [20, 5, W - 5, H - 5];
}

/* ---------- viewport mapping (plan): paper ↔ model ---------- */
export const vpN = it => +it.scale || 50;
/** The window angle of a viewport (rad): the content turned counter-clockwise on the paper about the window centre; 0 — none. */
export const vpAng = it => +it.rot || 0;
/** Centre of the window of a viewport on the paper (the centre of its box). */
export function vpPC(it) {
  return { x: it.x + it.w / 2, y: it.y + it.h / 2 };
}
/** The vector p turned counter-clockwise by the angle a (rad) about the origin. */
export function turnP(a, p) {
  if (!a) return { x: p.x, y: p.y };
  const c = Math.cos(a),
    s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
/** model → paper for a plan viewport */
export function m2p(it, m) {
  const c = vpPC(it),
    N = vpN(it),
    d = turnP(vpAng(it), { x: (m.x - it.src.cx) / N, y: (m.y - it.src.cy) / N });
  return { x: c.x + d.x, y: c.y + d.y };
}
export function p2m(it, p) {
  const c = vpPC(it),
    N = vpN(it),
    d = turnP(-vpAng(it), { x: p.x - c.x, y: p.y - c.y });
  return { x: it.src.cx + d.x * N, y: it.src.cy + d.y * N };
}
/**
 * The model view (x, y, k) that shows the viewport where it is on the paper view pv: the view point is the model point
 * that lies under the centre of the paper view (a turned window: the turn about the window centre is part of it).
 */
export function vpModelView(it, pv) {
  const c = vpPC(it),
    N = vpN(it),
    d = turnP(-vpAng(it), { x: pv.x - c.x, y: pv.y - c.y });
  return { x: it.src.cx + d.x * N, y: it.src.cy + d.y * N, k: pv.k / N };
}
/** The paper view that shows the model view mv through the viewport (the inverse of vpModelView). */
function paperFromModelView(it, mv) {
  const c = vpPC(it),
    N = vpN(it),
    d = turnP(vpAng(it), { x: (mv.x - it.src.cx) / N, y: (mv.y - it.src.cy) / N });
  return { x: c.x + d.x, y: c.y + d.y, k: mv.k * N };
}

/* ---------- window shape: a rectangle or a contour (polygon on the paper) ---------- */
/** The contour of a viewport (points on the paper, mm) or null for the usual rectangular window. */
export const vpPoly = it => (Array.isArray(it.poly) && it.poly.length > 2 ? it.poly : null);
/** Box [x0, y0, x1, y1] of points. */
export function polyBox(pts) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return [x0, y0, x1, y1];
}
/** True when the paper point p is inside the window of the viewport (its contour, else its rectangle). */
export function vpHas(it, p) {
  if (!(p.x >= it.x && p.x <= it.x + it.w && p.y >= it.y && p.y <= it.y + it.h)) return false;
  const P_ = vpPoly(it);
  if (!P_) return true;
  let in_ = false;
  for (let i = 0, j = P_.length - 1; i < P_.length; j = i++) {
    const a = P_[i],
      b = P_[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) in_ = !in_;
  }
  return in_;
}

/* ---------- levels and layers of a viewport ---------- */
/** Bumps of the document version made by temporary level switches while drawing sheets (not real edits). */
const shVer = { bump: 0 };
/** document version without those bumps — the cache key of sheet rasters and 3D geometry */
export const effVer = () => documentState.docVer - shVer.bump;
/** Runs fn on the entities of level id (levels.withLevel), not counting its version bumps as edits. */
export function withLv(id, fn) {
  const before = documentState.docVer;
  try {
    return withLevelView(id, fn);
  } finally {
    shVer.bump += documentState.docVer - before;
  }
}
export const lvName = id => {
  const l = LV().list.find(x => x.id === id);
  return l ? l.n : '';
};
const groupOfLayer = name => {
  const g = LSW_GROUPS.find(([, , ls]) => ls.includes(name));
  return g ? g[0] : 'other';
};
/** Applies the layer states of a viewport (by discipline groups); returns a restore function. */
export function applyVpLayers(it) {
  const keep = S.layers.map(l => [l, l.on, l.dim]);
  // a viewport with a drafting stage: the stage's layer states first (live ones if the stage is open in the model)
  const sid = it && it.src && it.src.stage;
  if (sid != null) {
    const st = stageById(sid);
    const g = S.x.stages;
    if (st && !(g && g.cur === sid))
      for (const l of S.layers) {
        l.on = (st.layers || {})[l.name] !== false;
        l.dim = !!(st.dimL || {})[l.name];
      }
  }
  // then the discipline groups of the viewport itself
  const cfg = it && it.layers;
  if (cfg && Object.keys(cfg).length)
    for (const l of S.layers) {
      const st = cfg[groupOfLayer(l.name)];
      if (!st) continue;
      l.on = st !== 'off';
      l.dim = st === 'dim';
    }
  // a viewport made from a project view keeps that view's own layer switches (by layer name)
  const ln = it && it.layNames;
  if (ln) for (const l of S.layers) if (ln[l.name] === false) l.on = false;
  // the calculation overlays of the viewport (it.ovl: «видно / тускло / нет» or «как в модели»; core/overlays.js)
  const keepOv = ovState.vp;
  ovState.vp = it && it.ovl ? it : null;
  return () => {
    ovState.vp = keepOv;
    for (const [l, on, dim] of keep) {
      l.on = on;
      l.dim = dim;
    }
  };
}
/**
 * A new plan viewport gets its OWN visibility: a snapshot of the model's section states (it.layers, by discipline groups, only
 * where the model's layers of the group agree or have any visible) and of every overlay (it.ovl) — not a live link to the model.
 * Later changes of the model do not move it, and its own changes do not move the model or the same view on another sheet.
 * Where the viewport already has its own sections (a preset), they are kept.
 */
export function vpSnapshot(it) {
  if (!it.layers) {
    const lay = {};
    for (const [g] of LSW_GROUPS) {
      const L = S.layers.filter(l => groupOfLayer(l.name) === g);
      if (!L.length) continue;
      lay[g] = L.some(l => l.on && !l.dim) ? 'on' : L.some(l => l.on) ? 'dim' : 'off';
    }
    it.layers = lay;
  }
  const ov = {};
  for (const o of OVERLAYS) ov[o.id] = ovResolve(o.id, null, S.x);
  it.ovl = { ...ov, ...(it.ovl || {}) };
  return it;
}
/** The state of an overlay in a viewport as it is set there: 'on' | 'dim' | 'off' | 'model' («как в модели», the default). */
const vpOvlState = (it, id) => (it && it.ovl && OV_STATES.includes(it.ovl[id]) ? it.ovl[id] : 'model');
/**
 * Sets the state of an overlay of a viewport ('model' removes its own state); id null — all of them. The caller takes the
 * undo step and redraws.
 */
export function vpOvlSet(it, id, st) {
  const ids = id ? [id] : OVERLAYS.map(o => o.id);
  if (st === 'model') {
    if (it.ovl) for (const i of ids) delete it.ovl[i];
  } else {
    it.ovl = it.ovl || {};
    for (const i of ids) it.ovl[i] = st;
  }
  if (it.ovl && !Object.keys(it.ovl).length) it.ovl = null;
}
/**
 * HTML of the section «Расчёты и подписи» of the properties of a plan viewport (esc — the escaping of the caller).
 * The states are stored in this viewport only (it.ovl), never in the view or on the other sheets; `where` — «<лист> / <вид>» for the title.
 */
export function vpOvlHTML(it, esc, where) {
  const ovBtn = (id, st, cur) =>
    `<button class="${cur === st ? 'on' : ''}" data-iov="${esc(id)}" data-iovs="${esc(st)}">${esc(OV_LABEL[st])}</button>`;
  return (
    `<div class="shlayh"><b>${where ? 'Видимость: ' + esc(where) : 'Расчёты и подписи'}</b></div>` +
    `<div class="btnrow"><button class="btn" data-iova="off">Всё скрыть</button><button class="btn" data-iova="model">Как в модели</button></div>` +
    OV_GROUPS.map(
      ([g, n]) =>
        `<div class="shlayg">${esc(n)}</div><div class="shlay">${OVERLAYS.filter(o => o.group === g)
          .map(o => {
            const cur = vpOvlState(it, o.id);
            return `<div><span>${esc(o.title)}</span><span class="lsws">${['model', ...OV_STATES].map(st => ovBtn(o.id, st, cur)).join('')}</span></div>`;
          })
          .join('')}</div>`
    ).join('')
  );
}
export const VP_PRESET = {
  plan: { arch: 'on', ann: 'on', fin: 'dim', furn: 'on', el: 'off', water: 'off', heat: 'off', vent: 'off' },
  arch: { arch: 'on', ann: 'on', fin: 'off', furn: 'off', el: 'off', water: 'off', heat: 'off', vent: 'off' },
  furn: { arch: 'on', ann: 'on', fin: 'dim', furn: 'on', el: 'off', water: 'off', heat: 'off', vent: 'off' },
  fin: { arch: 'on', ann: 'on', fin: 'on', furn: 'dim', el: 'off', water: 'off', heat: 'off', vent: 'off' },
  el: { arch: 'dim', ann: 'on', fin: 'off', furn: 'dim', el: 'on', water: 'off', heat: 'off', vent: 'off' },
  water: { arch: 'dim', ann: 'on', fin: 'off', furn: 'dim', el: 'off', water: 'on', heat: 'off', vent: 'off' },
  heat: { arch: 'dim', ann: 'on', fin: 'dim', furn: 'off', el: 'off', water: 'off', heat: 'on', vent: 'off' },
  vent: { arch: 'dim', ann: 'on', fin: 'off', furn: 'off', el: 'off', water: 'off', heat: 'off', vent: 'on' }
};
export const VP_PRESET_N = {
  '': 'Как сейчас в модели',
  plan: 'План расстановки',
  arch: 'Обмерный / архитектура',
  furn: 'Мебель',
  fin: 'Отделка и полы',
  el: 'Электрика',
  water: 'Сантехника',
  heat: 'Отопление и тёплый пол',
  vent: 'Вентиляция и кондиционеры'
};

/* ---------- ведомости on sheets (blocks/spec/ved-model) ---------- */
/** Items of a ведомость (the tables of the sheets with `src.vid`) on all sheets: [{ sh, it, part }] in the order of the parts. */
export function vedItems(vid) {
  const out = [];
  for (const sh of proj().sheets)
    for (const it of sh.items)
      if (it.t === 'spec' && it.src && it.src.vid === vid) out.push({ sh, it, part: it.src.part || 0 });
  return out.sort((a, b) => a.part - b.part);
}
/** [w, h] of the items of the parts of a ведомость, by the number of the part (a missing part repeats the size of the previous one). */
export function vedSizesOf(vid) {
  const out = [];
  for (const { it, part } of vedItems(vid)) out[part] = [it.w, it.h];
  for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = out[i - 1] || [150, 100];
  return out;
}
