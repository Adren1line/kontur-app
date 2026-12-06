/**
 * core/document.js
 *
 * The document model S (entities, layers, settings), categories, view state, snap modes and document-wide flags.
 */
import { DS, ctx } from './env.js';
import { FONT_DEFAULT, FONT_LEGACY } from './fonts.js';
import { OV_DIM, ovResolve } from './overlays.js';
import { XT } from './xt.js';

/* categories & document */
export const CATS = [
  ['Стены', '#ece6da'],
  ['Двери', '#f0b45e'],
  ['Окна', '#62c7f0'],
  ['Перекрытия', '#93a0ae'],
  ['Конструкции', '#c7b8a1'],
  ['Лестницы', '#d6c27a'],
  ['Отделка', '#9ccf6a'],
  ['Мебель', '#a493f2'],
  ['Кафе', '#e0a458'],
  ['Сантехника', '#4fd1c5'],
  ['Освещение', '#f2d15e'],
  ['Электрика', '#c97cf0'],
  ['Вентиляция', '#5b8def'],
  ['Отопление', '#f08a6c'],
  ['Потолки', '#b7c4d6'],
  ['Переходные элементы', '#d9b38c'],
  ['Водоснабжение', '#4a8ef0'],
  ['Канализация', '#a08060'],
  ['Усиления', '#e07a5f'],
  ['Прочее', '#8b939d']
];
const ANNO = [
  ['0', '#d9dde3'],
  ['Размеры', '#7fd6a5'],
  ['Текст', '#c9ced6'],
  ['Аннотации', '#f2c879']
];
export const catColor = n => (CATS.find(c => c[0] === n) || ANNO.find(c => c[0] === n) || [0, '#b8bec6'])[1];
export const S = {
  ents: [],
  layers: [],
  cur: '0',
  sel: new Set(),
  nextId: 1,
  wtypes: [],
  elec: null,
  vent: null,
  ceil: 2700,
  curWt: 'wt_gb',
  profiles: []
};
/** The plan view: x, y — the world point at the screen centre (mm), k — px per mm, a — screen angle (rad, the model turned counter-clockwise on the screen; view2d/viewport.js applies it). */
export const view = { x: 0, y: 0, k: 0.1, a: 0 };
/** Angle (rad) a new text or callout gets: horizontal on the turned plan screen, i.e. minus the screen angle (0 on sheets). */
export function newAnnoRot() {
  return view.a && docView.vp == null ? -view.a : 0;
}
export const modes = { grid: true, snap: false, ortho: false, polar: true, osnap: true, otrack: true };
export const OSN = {
  end: 'Конточка',
  mid: 'Середина',
  cen: 'Центр',
  gcen: 'Геометрический центр',
  quad: 'Квадрант',
  int: 'Пересечение',
  ext: 'Продолжение',
  perp: 'Нормаль',
  tan: 'Касательная',
  par: 'Параллельно',
  near: 'Ближайшая',
  ins: 'Точка вставки',
  port: 'Подключение (вывод, якорь)',
  m3: '3D: углы и рёбра моделей'
};
export const osTypes = {
  end: true,
  mid: true,
  cen: true,
  gcen: true,
  quad: true,
  int: true,
  ext: true,
  perp: true,
  tan: true,
  par: true,
  near: false,
  ins: true,
  port: true,
  m3: true
};
export const OVR = {
  end: ['кон', 'end', 'конточка'],
  mid: ['сер', 'mid', 'середина'],
  cen: ['цен', 'cen', 'центр'],
  gcen: ['гц', 'gce', 'gcen'],
  quad: ['ква', 'qua', 'квадрант'],
  int: ['пер', 'int', 'пересечение'],
  ext: ['про', 'ext', 'продолжение'],
  perp: ['нор', 'per', 'нормаль'],
  tan: ['кас', 'tan', 'касательная'],
  par: ['пара', 'par', 'параллельно'],
  near: ['бли', 'nea', 'ближайшая'],
  ins: ['вст', 'ins', 'вставка'],
  port: ['под', 'port', 'вывод', 'подключение'],
  none: ['нет', 'non']
};
export const layerOf = e => S.layers.find(l => l.name === e.layer);
/**
 * Sheets: vp is the annotation context — null (the model plan), a viewport id (model through that viewport: the model
 * plus the annotations drawn in that viewport) or 'P<sheet id>' (paper space of a sheet: only its own annotations).
 * Annotations tagged with a context (e.vp) are not part of the model: hidden everywhere else.
 */
export const docView = {
  vp: null,
  ms: false,
  /** drawing a viewport made from a stage: that stage (null — none), undefined — the model's active stage */
  stageOv: undefined,
  /** the drafting stage in effect (S.x.stages.cur in the model) */
  get stage() {
    if (this.stageOv !== undefined) return this.stageOv;
    const g = S && S.x && S.x.stages;
    return g && g.cur != null ? g.cur : null;
  }
};
/** Drafting stage by id (S.x.stages.list). */
export function stageById(id) {
  const g = S && S.x && S.x.stages;
  return id == null || !g ? null : g.list.find(s => s.id === id) || null;
}
const HIDES = new WeakMap();
const hideSet = st => {
  let h = HIDES.get(st.hide);
  if (!h || h.n !== st.hide.length) {
    h = { n: st.hide.length, s: new Set(st.hide) };
    HIDES.set(st.hide, h);
  }
  return h.s;
};
/**
 * Stage filter: annotations drawn in a stage live only there; a stage may hide the common annotations and
 * single elements of the model.
 */
/** Phase display in the current context: model (no demolition) / demo (demolition plan) / new (mounting plan) / all. */
export function phaseMode() {
  if (docView.phaseOv) return docView.phaseOv;
  const st = stageById(docView.stage);
  return st ? st.phase || 'model' : (S && S.x && S.x.phaseMode) || 'model';
}
/** Element filter by its phase (e.phase: demo / new) and by the stages it is assigned to (e.onSt). */
export const elemVis = e => {
  if (e.phase === 'demo') {
    const m = phaseMode();
    if (m !== 'demo' && m !== 'all') return false;
  } else if (e.phase === 'new' && phaseMode() === 'demo') return false;
  if (e.onSt && e.onSt.length) {
    const id = docView.stage;
    if (id != null && !e.onSt.includes(id)) return false;
  }
  return true;
};
const stVis = e => {
  if ((e.phase || e.onSt) && !elemVis(e)) return false;
  const id = docView.stage;
  if (e.stage != null) return id === e.stage;
  if (id == null) return true;
  const st = stageById(id);
  if (!st) return true;
  if (st.common === false && e.vp == null && ANN_TYPES.has(e.type)) return false;
  if (st.hide && st.hide.length && hideSet(st).has(e.id)) return false;
  return true;
};
/**
 * Font of the drawing text of the document: Montserrat in a project made after the styles of text and dimensions
 * (S.x.fv >= 2), the former IBM Plex Sans in an older one (S.x.fv is 1 or absent) — an old project keeps its look until
 * the owner chooses another font in «Стили текста и размеров».
 */
export const docFont = () => (((S && S.x && S.x.fv) || 1) >= 2 ? FONT_DEFAULT : FONT_LEGACY);
const TEXTSTYLE_DEF = { anno: true, ph: 3.5, h: 200, wt: 400, ital: false, wf: 1, ls: 1.35, align: 'left', bg: false };
/**
 * The default style of a new text (S.x.textStyle over the defaults): { font, anno, ph (mm on paper) | h (mm in the model),
 * wt (weight 100–900), ital, wf (width factor), ls (line spacing), align, bg }. A single text may differ (its own fields).
 */
export function textStyle() {
  const x = (S && S.x) || {};
  return { ...TEXTSTYLE_DEF, font: docFont(), ...(x.textStyle || {}) };
}
/** The endings of a dimension line: key → name. 'arrow' is the closed (filled) arrow, 'tick' the slanted architectural tick. */
export const DIM_ENDS = {
  tick: 'Засечка (наклонная)',
  arrow: 'Стрелка закрытая',
  arrowo: 'Стрелка открытая',
  dot: 'Точка',
  none: 'Без окончания'
};
/**
 * Dimension style in paper millimetres (S.x.dimStyle); in the model it is multiplied by the annotation scale
 * (S.x.ascale, in a viewport — the viewport scale), on a sheet's paper it is used as is. DS reads it live.
 * Keys: th text height, tgap text gap, tick size of the ending, gap / ext extension line (offset from the object / overrun),
 * dle overrun of the dimension line, end ending (DIM_ENDS; old projects have arrow: true), font / wt / ital of the text,
 * pos 'above' | 'break' (text above the line or in a break of it), round precision (mm), unit, sep decimal separator.
 */
const DIMSTYLE_DEF = {
  th: 3.2,
  gap: 1.6,
  ext: 2.4,
  dle: 2.4,
  tick: 1.4,
  tgap: 1.2,
  arrow: false,
  round: 1,
  unit: 'мм',
  wt: 400,
  ital: false,
  pos: 'above',
  sep: ','
};
export function dimStyle() {
  const x = (S && S.x) || {};
  const st = { ...DIMSTYLE_DEF, ...(x.dimStyle || {}) };
  if (!DIM_ENDS[st.end]) st.end = st.arrow ? 'arrow' : 'tick';
  if (!st.font) st.font = docFont();
  return st;
}
const annK = () => (typeof docView.vp === 'string' ? 1 : (S && S.x && S.x.ascale) || 50);
for (const k of ['th', 'gap', 'ext', 'dle', 'tick', 'tgap'])
  Object.defineProperty(DS, k, { configurable: true, enumerable: true, get: () => (+dimStyle()[k] || 0) * annK() });
/** Style of one dimension: the document style with the dimension's own overrides (e.ds). */
export function dimOwn(e) {
  const st = dimStyle();
  const o = (e && e.ds) || null;
  if (!o) return st;
  const r = { ...st, ...o };
  if (!DIM_ENDS[r.end]) r.end = st.end;
  return r;
}
/** Sizes of one dimension in model units (mm): the style (with e.ds) times the annotation scale; .st is the style itself. */
export function dimMetrics(e) {
  const st = dimOwn(e),
    k = annK(),
    m = { st };
  for (const n of ['th', 'gap', 'ext', 'dle', 'tick', 'tgap']) m[n] = (+st[n] || 0) * k;
  return m;
}
/** Text of a dimension value by the style: precision, units, decimal separator. */
export function dimTxt(v, st) {
  st = st || dimStyle();
  const r = +st.round || 1;
  const q = Math.round(v / r) * r;
  const sep = st.sep === '.' ? '.' : ',';
  const fix = (n, d) => String(+n.toFixed(d)).replace('.', sep);
  const dec = r < 1 ? 1 : 0;
  if (st.unit === 'см') return fix(q / 10, dec + 1);
  if (st.unit === 'м') return (q / 1000).toFixed(r >= 10 ? 2 : 3).replace('.', sep);
  return dec ? fix(q, dec) : String(Math.round(q));
}
/** The program clipboard is one for the model and the sheets: `kind` is where the last copy / cut was made ('model' | 'sheet' | null); the data lie in ui/context-menu.js (model) and views/sheet-ui.js (sheets). */
export const clipState = { kind: null };
/** Late-bound UI hooks (sheet mode etc.) for modules that load earlier than their providers. */
export const uiHooks = {};
const vpVis = e => (e.vp == null || e.vp === docView.vp) && stVis(e);
/**
 * Engineering sections on the working plan: wiring, pipes, ducts, heating are drawn (and picked, snapped) only in the
 * workspace of their section — a full house redraws hundreds of them on every move of the cursor. Sheets, exports and
 * 3D show everything (skip > 0 while they draw); «Все разделы» in the status bar switches the filter off.
 */
export const wsView = { ws: 'arch', all: false, skip: 0 };
const WS_SEC = {
  wire: 'elec',
  track: 'elec',
  tmod: 'elec',
  lcalc: 'elec',
  net: 'elec',
  netline: 'elec',
  wcalc: 'elec',
  duct: 'hvac',
  hvu: 'hvac',
  ac: 'hvac',
  acl: 'hvac',
  rad: 'hvac',
  ufh: 'hvac',
  acalc: 'hvac',
  vshaft: 'hvac'
};
/** Workspaces an element belongs to as an engineering one: null — always shown. */
export function entSection(e) {
  if (e.type === 'dev') return e.layer === 'Вентиляция' ? 'hvac' : 'elec';
  if (e.type === 'pipe')
    return e.sys === 'ot' || e.sys === 'otr' || e.sys === 'chs' || e.sys === 'chr' ? 'plumb hvac' : 'plumb';
  if (e.type === 'note' && e.target != null) {
    const t = S.ents.find(x => x.id === e.target);
    return t && t !== e && t.type !== 'note' ? entSection(t) : null;
  }
  return WS_SEC[e.type] || null;
}
/**
 * On-screen visibility of single objects (buttons «Скрыть выделенное», «Скрыть остальное», «Скрыть всё»): not a part of
 * the document S, not in the history, not in sheets, prints and exports. hid — objects that are not drawn and not picked;
 * pred — a function of a discipline (null while nothing is switched off by it): true hides an element the same way
 * (plumbing categories); dim — objects drawn faded (as a dimmed layer) and not picked. Both map element id → element type (an id of a deleted
 * element, or of another project, no longer matches its type and is ignored). skip > 0 while a sheet, an export or a
 * 3D view for a sheet is drawn: everything is shown then.
 */
export const hideState = { hid: new Map(), dim: new Map(), skip: 0, pred: null };
/** True while the element is hidden on the screen by the visibility buttons. */
export const scrHidden = e =>
  hideState.skip === 0 &&
  ((hideState.hid.size > 0 && hideState.hid.get(e.id) === e.type) || (hideState.pred !== null && hideState.pred(e)));
/** True while the element is faded and not selectable on the screen by the visibility buttons. */
export const scrDimmed = e => hideState.skip === 0 && hideState.dim.size > 0 && hideState.dim.get(e.id) === e.type;
/** Hides the given elements and the openings hosted on them; returns how many elements were added. */
export function hideAdd(ents) {
  const ids = new Set(ents.map(e => e.id));
  let n = 0;
  for (const e of S.ents)
    if (e.vp == null && (ids.has(e.id) || (e.host != null && ids.has(e.host))) && hideState.hid.get(e.id) !== e.type) {
      hideState.hid.set(e.id, e.type);
      hideState.dim.delete(e.id);
      n++;
    }
  return n;
}
/** Fades every model element of the current level except the given ones (and the openings hosted on them). */
export function hideDimOthers(keep) {
  const ids = new Set(keep.map(e => e.id));
  hideState.dim.clear();
  for (const e of S.ents) {
    if (e.vp != null || ids.has(e.id) || (e.host != null && ids.has(e.host)) || hideState.hid.get(e.id) === e.type)
      continue;
    hideState.dim.set(e.id, e.type);
  }
}
/** Forgets everything hidden or faded on the screen. */
export function hideReset() {
  hideState.hid.clear();
  hideState.dim.clear();
}
/** How many existing elements (of this and the other levels) are hidden and faded: { hidden, dimmed }. */
export function hideCounts() {
  const c = { hidden: 0, dimmed: 0 };
  if (!hideState.hid.size && !hideState.dim.size) return c;
  const lists = [S.ents];
  const lv = S.x && S.x.lv && S.x.lv.ents;
  if (lv) for (const k of Object.keys(lv)) if (Array.isArray(lv[k]) && lv[k] !== S.ents) lists.push(lv[k]);
  const seen = new Set();
  for (const a of lists)
    for (const e of a) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      if (hideState.hid.get(e.id) === e.type) c.hidden++;
      else if (hideState.dim.get(e.id) === e.type) c.dimmed++;
    }
  return c;
}
/** Switches a layer on (creating it when needed). */
export function layerOn(name) {
  ensureLayer(name);
  const L = S.layers.find(l => l.name === name);
  if (L) L.on = true;
}
export const wsHide = e => {
  if (wsView.all || wsView.skip) return false;
  const sec = entSection(e);
  return !!sec && !sec.split(' ').includes(wsView.ws);
};
/**
 * Overlays (core/overlays.js): vp — the viewport whose own states count (set by applyVpLayers while a viewport is drawn,
 * snapped or entered; null — the model), dim — depth of the dimmed overlay being drawn (the DXF export puts it on its own layer).
 */
export const ovState = { vp: null, dim: 0 };
/**
 * The one helper of overlay visibility: 'on' | 'dim' | 'off' of the overlay `id` in the current context — the viewport being
 * drawn (its own state unless «как в модели») or the model (S.x.ovl). c = { vp } asks about a given viewport (null — the model).
 */
export function overlayVis(id, c) {
  return ovResolve(id, c && 'vp' in c ? c.vp : ovState.vp, S && S.x);
}
/**
 * Draws one overlay through fn: 'off' — fn is not called (returns false); 'dim' — the drawing is paler by the one rule OV_DIM
 * (the pen via ovW), the DXF export puts it on its own layer. Call inside the save / restore of the caller's drawing.
 */
export function ovDraw(id, fn, c) {
  const v = overlayVis(id, c);
  if (v === 'off') return false;
  if (v === 'on') {
    fn();
    return true;
  }
  ctx.save();
  ctx.globalAlpha *= OV_DIM.alpha;
  ovState.dim++;
  try {
    fn();
  } finally {
    ovState.dim--;
    ctx.restore();
  }
  return true;
}
/**
 * The target of the switcher on a sheet (set by views/sheet-ui.js): while a plan viewport is selected or entered the popup edits
 * ONLY that viewport (its own it.layers by sections and it.ovl), never the model or the same view on another sheet.
 * vp() — the viewport item or null (the model); title(it) — «<лист> / <вид>»; ovSet(it, id, st) — sets an overlay of the viewport;
 * commit(it) — redraws (and re-applies the layers when the viewport is entered).
 */
export const lswCtx = { vp: null, title: null, ovSet: null, commit: null };
/** Pen width w, thinner while a dimmed overlay is drawn. */
export const ovW = w => (ovState.dim > 0 ? w * OV_DIM.line : w);
/** The overlay an element is made of (`ovl` of its record XT.<type>), or undefined. */
const ovOf = e => {
  const X = XT[e.type];
  return X && X.ovl;
};
/** True for an element that is an overlay switched off here: it is not drawn, not picked, gives no snap points (it is still calculated). */
const ovHidden = e => {
  const id = ovOf(e);
  return !!id && overlayVis(id) === 'off';
};
/** True for an element that is a dimmed overlay and is looked at on a sheet: it is not picked there. */
const ovDimSheet = e => {
  const id = ovOf(e);
  return !!id && docView.vp != null && overlayVis(id) === 'dim';
};
/** Drawn / picked / snapped in the current 2D context (in paper space the model is not there). */
export const in2d = e =>
  typeof docView.vp === 'string' ? e.vp === docView.vp : vpVis(e) && !wsHide(e) && !scrHidden(e) && !ovHidden(e);
/** A ventilation system switched off in the list of systems hides its ducts and units. */
const sysOff = e => {
  const V = S.vent;
  if (!V || !V.off) return false;
  const ids = e.type === 'hvu' && e.kind === 'ahu' ? [e.sysS, e.sysE] : e.type === 'ac' ? [e.sysS] : [e.sys];
  const has = ids.filter(id => id != null && id !== '');
  return has.length > 0 && has.every(id => V.off[id]);
};
export const visible = e => {
  const L = layerOf(e);
  return !!(L && L.on) && vpVis(e) && !sysOff(e);
};
/** A shown leader points at this element: its own caption would only double that text on the drawing. */
export const hasLeader = e => S.ents.some(n => n.type === 'note' && n.target === e.id && visible(n));
export const pickable = e => {
  const L = layerOf(e);
  return !!(L && L.on && !L.lock) && in2d(e) && !scrDimmed(e) && !ovDimSheet(e);
};
/** drafting entities that belong to the viewport they were drawn in (dimensions, texts, leaders, lines) */
export const ANN_TYPES = new Set([
  'dim',
  'text',
  'note',
  'line',
  'pline',
  'arc',
  'circle',
  'hatch',
  'point',
  'xline',
  'mtext',
  'ellipse',
  'spline',
  'leader'
]);
/**
 * Makes sure the layer n exists and returns its name. A layer made here is noted in documentState.newLayers: the undo step
 * taken next (pushUndo, e.g. inside addEnt right after the call that made the layer) leaves it out, so undoing the new
 * element takes its empty layer away as well (one undo step for the element and its layer).
 */
export function ensureLayer(n) {
  if (!S.layers.some(l => l.name === n)) {
    S.layers.push({ name: n, color: catColor(n), on: true, lock: false });
    documentState.newLayers.add(n);
  }
  return n;
}
export const uid = () => 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/** Mutable state of this module that other modules read or change. */
export const documentState = {
  polarInc: 15,
  undoS: [],
  redoS: [],
  docVer: 0,
  /** names of the layers made by ensureLayer since the last undo step (see ensureLayer, history.js pushUndo) */
  newLayers: new Set()
};
