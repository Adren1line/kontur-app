/**
 * ui/properties.js
 *
 * Properties panel of the selection.
 */
import {
  FIN,
  KN,
  RAL,
  SND_SRC,
  WLOC,
  arcOf,
  byId,
  computeType,
  defFin,
  doorMass,
  findOrMakeType,
  floorFinOf,
  hosted,
  locOffT,
  opArea,
  sagittaOfR,
  secondLight,
  setCurWt,
  syncWalls,
  typeOf
} from '../blocks/building/index.js';
import { ASSETS, normalizeAsset, saveAsset } from '../blocks/catalog/index.js';
import { issuesPanel } from '../blocks/checks/index.js';
import { selEnts } from '../blocks/commands/index.js';
import { tH } from '../blocks/drafting/index.js';
import {
  DEDICATED_PW,
  DEF_MODS,
  autoKeyWire,
  blkPanel,
  devCfgPanel,
  keyName,
  lightKeyOf,
  newBlk,
  unKeyWire
} from '../blocks/electrical/index.js';
import { bindZones, zonesPanel } from '../blocks/finishes/index.js';
import { PVC_MAT, PVC_SIZES, ductAxisZ } from '../blocks/hvac/index.js';
import { DEVK, ensureGroup, methodZ, relinkWires, secParse } from '../blocks/routing/index.js';
import { cGrp, cR, esc, log, xBindForm, xRows, zHold } from '../blocks/uikit/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S, documentState, uiHooks, uid } from '../core/document.js';
import { $, D2R } from '../core/env.js';
import { P, add, dist, fmt, fmtNum, mul, nAng, nrm, sub } from '../core/geom.js';
import { changed, pushUndo, undoSame } from '../core/history.js';
import { MB } from '../core/mesh.js';
import { query } from '../core/query.js';
import { TN, XT } from '../core/xt.js';
import { makeThumb, openCatalog } from './catalog.js';
import { refreshPrompt } from './command-line.js';
import { bindMeta, metaPanel } from './forms.js';
import { run } from './menubar.js';
import { openMEP } from './mep-dialog.js';
import { bindXA, odSupports } from './object-dialog.js';
import { openWT, wtEditor } from './wall-types-dialog.js';

/* UI: properties */
const OLDF = {
  door: [
    ['Ширина', 'w'],
    ['Высота', 'h'],
    ['Положение по стене', 't'],
    ['Открывание на другую сторону', 'flip', 'bool'],
    ['Петли с другой стороны', 'hand', 'bool']
  ],
  window: [
    ['Ширина', 'w'],
    ['Высота', 'h'],
    ['Подоконник', 'sill'],
    ['Положение по стене', 't']
  ],
  inst: [
    ['X', 'px'],
    ['Y', 'py'],
    ['Отметка', 'z'],
    ['Поворот, °', 'rotd']
  ]
};
/** Form of a device in the object dialog (XT.dev.dialogPanel): the fields, the block of mechanisms, the light options, the panel of its kind. */
export function devDialogPanel(e) {
  let h = '';
  for (const f of fieldsFor(e)) h += propRow(f, [e]);
  if (e.blk) h += blkPanel(e);
  h += devCfgPanel(e);
  if (DEVK[e.kind] && DEVK[e.kind].panel) h += DEVK[e.kind].panel(e);
  return h;
}
export function fieldsFor(e) {
  if (XT[e.type]) return XT[e.type].fields ? XT[e.type].fields(e) : [];
  return (OLDF[e.type] || []).map(([l, k, kind]) => (kind === 'bool' ? { l, k, bool: true } : { l, k, num: true }));
}
/** The value a simple field of the panel shows (the type's own `get` first, then the generic reading). */
export function fieldGet(e, k) {
  const X = XT[e.type];
  if (X && X.get) {
    const v = X.get(e, k);
    if (v !== undefined) return v;
  }
  if (k === 'swkey') return e.sw ? e.sw.dev + '|' + e.sw.key : '';
  const ty = e.type === 'wall' ? typeOf(e) : null;
  switch (k) {
    case 'pvcsz':
      return `${e.w}×${e.hh}`;
    case 'manual':
      return e.manual ? '1' : '';
    case 'ded':
      return e.ded || '';
    case 'swk': {
      const a = lightKeyOf(e);
      return a ? a.dev + '|' + a.key : '';
    }
    case 'loc':
      return WLOC[e.loc] ? e.loc : 'c';
    case 'base':
      return e.base || 'auto';
    case 'ja':
      return e.ja || 'auto';
    case 'jb':
      return e.jb || 'auto';
    case 'rf':
      return e.rf || '';
    case 'mass':
      return e.type === 'door' ? doorMass(e) : (e.mass ?? '');
    case 'len':
      return arcOf(e) ? Math.round(arcOf(e).L) : dist(e.a, e.b);
    case 'arc':
      return Math.round(+e.arc || 0);
    case 'arcR':
      return arcOf(e) ? Math.round(arcOf(e).R) : '';
    case 'px':
      return e.p.x;
    case 'py':
      return e.p.y;
    case 'rotd':
      return nAng(e.rot || 0) / D2R;
    case 'thk':
      return e.th;
    case 'kn_sys':
      return ty && ty.sys;
    case 'kn_prof':
      return ty && ty.prof;
    case 'kn_sa':
      return ty && ty.sa;
    case 'kn_sb':
      return ty && ty.sb;
    case 'kn_ins':
      return !!(ty && ty.ins);
    case 'sec':
    case 'secStd':
      return e.shape === 'rect' ? `${fmt(e.w)}x${fmt(e.hh)}` : fmt(e.d);
    case 'z':
      return e.type === 'duct' ? Math.round(ductAxisZ(e)) : (e.z ?? '');
    case 'dza':
      return e.pts[0].z != null ? e.pts[0].z : e.z || 0;
    case 'dzb':
      return e.pts[e.pts.length - 1].z != null ? e.pts[e.pts.length - 1].z : e.z || 0;
  }
  return e[k] ?? '';
}
/**
 * A typed height held under the slab over the element (XT.<type>.zMax): above it the value is cut and the log says so.
 * @param {object} e element
 * @param {number} v typed height, mm
 * @returns {number} the height to take, mm
 */
function heldUnderSlab(e, v) {
  const X = XT[e.type];
  const top = X && X.zMax && isFinite(v) ? Math.floor(X.zMax(e)) : Infinity;
  if (!isFinite(v) || v <= top) return v;
  log(`Отметка ${Math.round(v)} мм выше низа плиты: принята ${top} мм`, true);
  return top;
}
export function fieldSet(e, k, raw) {
  if (XT[e.type] && XT[e.type].set && XT[e.type].set(e, k, raw)) return; // the type handles its own fields
  // a height with a limit of its type (XT.<type>.zLim): held inside it, the log tells what was cut
  if (XT[e.type] && XT[e.type].zLim) {
    const n = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
    if (typeof n === 'number' && isFinite(n)) {
      const h = zHold(e, k, n);
      if (h !== n) raw = h;
    }
  }
  const v = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
  switch (k) {
    case 'len':
      if (v > 0) e.b = add(e.a, mul(nrm(sub(e.b, e.a)), v));
      return;
    case 'arc': {
      // a curved wall carries nothing hosted: doors, windows and mounted things stay on straight walls
      if (isFinite(v) && Math.abs(v) >= 1 && hosted(e.id).length) {
        log('На кривой стене нельзя размещать двери, окна и технику — сначала перенесите их', true);
        return;
      }
      e.arc = isFinite(v) && Math.abs(v) >= 1 ? v : 0;
      return;
    }
    case 'arcR': {
      const c = dist(e.a, e.b);
      const sg = sagittaOfR(c, v, Math.sign(+e.arc || 1));
      if (sg == null) log(`Радиус меньше половины хорды (${Math.round(c / 2)} мм)`, true);
      else e.arc = Math.round(sg * 10) / 10;
      return;
    }
    case 'px':
      if (isFinite(v)) e.p = P(v, e.p.y);
      relinkWires();
      return;
    case 'py':
      if (isFinite(v)) e.p = P(e.p.x, v);
      relinkWires();
      return;
    case 'rotd':
      if (isFinite(v)) e.rot = v * D2R;
      return;
    case 'wt':
      if (raw) {
        e.wt = raw;
        setCurWt(raw, true);
      }
      return;
    case 'ded':
      if (raw) {
        e.ded = raw;
        if (DEDICATED_PW[raw]) e.pw = DEDICATED_PW[raw];
      } else delete e.ded;
      return;
    case 'swk':
      if (raw) {
        e.swk = raw;
        autoKeyWire(e);
      } else {
        delete e.swk;
        unKeyWire(e);
      }
      return;
    case 'manual':
      if (raw) e.manual = true;
      else delete e.manual;
      delete e.rt;
      return;
    case 'loc':
      e.loc = raw;
      e.ro = locOffT(typeOf(e), raw, e.th);
      return;
    case 'ja':
    case 'jb':
      if (raw === 'auto') delete e[k];
      else e[k] = raw;
      return;
    case 'rf':
      if (raw) e.rf = raw;
      else delete e.rf;
      return;
    case 'kn_sys':
    case 'kn_prof':
    case 'kn_sa':
    case 'kn_sb':
    case 'kn_ins': {
      const ty = typeOf(e);
      if (!ty) return;
      const nt = JSON.parse(JSON.stringify(ty));
      delete nt.id;
      nt.auto = true;
      const kk = k.slice(3);
      if (kk === 'sys') {
        nt.sys = raw;
        const sd = KN[raw];
        if (!sd.profs.includes(nt.prof)) nt.prof = sd.profs.includes(75) ? 75 : sd.profs[0];
        nt.gap = sd.gap;
        if (raw === 'С631' || raw === 'С623') nt.ins = raw === 'С623' ? nt.ins : false;
      } else if (kk === 'prof') nt.prof = +raw;
      else if (kk === 'ins') nt.ins = !!raw;
      else nt[kk] = raw;
      e.wt = findOrMakeType(nt).id;
      return;
    }
    case 'thk': {
      const ty = typeOf(e);
      if (!ty || ty.kind !== 'layers' || !(v > 0)) return;
      const nt = JSON.parse(JSON.stringify(ty));
      delete nt.id;
      let ci = 0;
      nt.layers.forEach((l, i) => {
        if (l.th > nt.layers[ci].th) ci = i;
      });
      const other = nt.layers.reduce((a, l, i) => (i === ci ? a : a + l.th), 0);
      const core = Math.round((v - other) * 10) / 10;
      if (core < 10) {
        log('Слишком тонко для этого состава', true);
        return;
      }
      nt.layers[ci].th = core;
      nt.name =
        `${nt.layers[ci].m} ${fmt(core)}` +
        (nt.layers.length > 1
          ? ` + ${nt.layers
              .filter((l, i) => i !== ci)
              .map(l => fmt(l.th))
              .join('/')}`
          : '');
      e.wt = findOrMakeType(nt).id;
      return;
    }
    case 'kind':
      e.kind = raw;
      if (DEF_MODS[raw]) e.blk = newBlk(raw, e.blk);
      return;
    case 'group':
      e.group = parseInt(raw);
      ensureGroup(e.group);
      return;
    case 'sys':
    case 'cable':
    case 'mat':
    case 'size':
      e[k] = raw;
      // the flat PVC system: a rectangular channel of a standard size (50×100 by default), lying flat
      if (k === 'mat' && e.type === 'duct' && raw === PVC_MAT) {
        e.flex = false;
        if (!(e.shape === 'rect' && PVC_SIZES.some(([a, b]) => a === +e.w && b === +e.hh))) {
          e.shape = 'rect';
          e.w = 100;
          e.hh = 50;
        }
      }
      return;
    case 'pvcsz': {
      const [a, b] = String(raw).split('×').map(Number);
      if (a > 0 && b > 0) Object.assign(e, { shape: 'rect', w: a, hh: b });
      return;
    }
    case 'cv':
      e.cv = Math.max(0, Math.round(v) || 0);
      return;
    case 'method':
      e.method = raw;
      e.z = methodZ(raw);
      return;
    case 'swkey': {
      if (!raw) {
        e.sw = null;
        return;
      }
      const [d_, k_] = String(raw).split('|');
      e.sw = { dev: +d_, key: k_ };
      return;
    }
    case 'z': {
      if (e.type !== 'duct') break;
      // the axis height of a duct: the whole run goes up or down, its vertical steps stay
      let v2 = parseFloat(String(raw).replace(',', '.'));
      if (!isFinite(v2)) return;
      v2 = heldUnderSlab(e, v2);
      const dz = v2 - ductAxisZ(e);
      for (const p of e.pts) if (p.z != null) p.z = Math.round(p.z + dz);
      e.z = Math.round((+e.z || 0) + dz);
      return;
    }
    case 'dza':
    case 'dzb': {
      // the height of an end: the run keeps its height, the end comes to the new one by a vertical step
      const v = heldUnderSlab(e, parseFloat(String(raw).replace(',', '.')));
      if (!isFinite(v)) return;
      const z0 = e.z || 0;
      for (const p of e.pts) if (p.z == null) p.z = z0;
      const i = k === 'dza' ? 0 : e.pts.length - 1,
        j = k === 'dza' ? 1 : e.pts.length - 2;
      const end = e.pts[i],
        nb = e.pts[j];
      if (Math.hypot(end.x - nb.x, end.y - nb.y) < 5) end.z = Math.round(v);
      else {
        const u = { x: nb.x - end.x, y: nb.y - end.y },
          l = Math.hypot(u.x, u.y);
        const top = { x: end.x + u.x / l, y: end.y + u.y / l, z: end.z };
        end.z = Math.round(v);
        if (k === 'dza') e.pts.splice(1, 0, top);
        else e.pts.splice(e.pts.length - 1, 0, top);
      }
      if (k === 'dza') e.z = e.pts[0].z;
      return;
    }
    case 'sec':
    case 'secStd': {
      const p = secParse(raw);
      if (p) Object.assign(e, p);
      else log('Сечение: 160 или 200x100', true);
      return;
    }
    case 'ins':
      e.ins = +raw || 0;
      return;
    case 'flip':
    case 'hand':
    case 'bearing':
    case 'bold':
    case 'ital':
    case 'bg':
      e[k] = !!raw;
      return;
    case 'anno': {
      const h = tH(e);
      e.anno = !!raw;
      if (e.anno) e.ph = Math.round((h / (S.x.ascale || 50)) * 10) / 10;
      else e.h = Math.round(h);
      return;
    }
    case 'font':
    case 'align':
      e[k] = raw;
      return;
    case 't':
      if (isFinite(v) && (e.type === 'door' || e.type === 'window')) {
        // an opening stays inside its wall
        const w = byId(e.host);
        const L = w && w.a && w.b ? dist(w.a, w.b) : Infinity;
        const hw = (+e.w || 0) / 2;
        if (v - hw < -1 || v + hw > L + 1) {
          log(`Проём не помещается в стену: положение ${Math.round(hw)}…${Math.round(L - hw)} мм`, true);
          return;
        }
        e.t = v;
      } else if (isFinite(v)) e.t = v;
      return;
  }
  if (!isFinite(v)) return;
  if (['th', 'h', 'w', 'r', 'flow'].includes(k) && v <= 0) return;
  e[k] = v;
}
/** Gives every select of a panel without a hint the full text of its chosen option (the width may cut a long value). */
function titleSelects(root) {
  for (const s of root.querySelectorAll('select')) {
    if (s.getAttribute('title')) continue;
    const o = s.options[s.selectedIndex];
    if (o) s.setAttribute('title', o.getAttribute('title') || o.textContent);
  }
}
/**
 * A label that does not fit a third of the row in two lines (measured; without a layout — longer than LONG_LABEL characters) gets the
 * class «long»: the grid (zzzzz-props-grid.css) puts it over its field on the whole width, so no label wraps to 3+ lines in a narrow column.
 * Only the rows that stand directly in a `.props` list are marked.
 * @param {Element} root the properties panel
 */
function fitLongLabels(root) {
  // a word wider than the column: seen while the words are not allowed to break
  root.classList.add('pg-measure');
  for (const dt of root.querySelectorAll('.props > dt')) {
    const nx = dt.nextElementSibling;
    if (!nx || nx.tagName !== 'DD') continue;
    dt.classList.remove('long');
    const h = dt.getBoundingClientRect().height;
    const lh = parseFloat(getComputedStyle(dt).lineHeight) || 16;
    const long =
      h > 0 ? h > lh * 2.3 || dt.scrollWidth > dt.clientWidth + 1 : (dt.textContent || '').trim().length > LONG_LABEL;
    if (long) dt.classList.add('long');
  }
  root.classList.remove('pg-measure');
}
const LONG_LABEL = 24;
/** Fields of a type that the panel of a phone always shows when nothing else is said: the first ones and the plain sizes. */
const BASIC_FIRST = 6;
const BASIC_SIZE = /^(w|h|d|th|len|l|sill|z|t|px|py|rotd|wt|name|mat|lvl)$/;
/**
 * Is the field basic (always shown on a phone) or advanced (folded into «Дополнительно»)? The rule: `f.adv === true` — advanced,
 * `f.adv === false` — basic; else the list `XT.<тип>.basic` of keys (when the type has one) decides; else the first six fields and the plain
 * sizes (w, h, th, len, z …) are basic.
 * @param {string} type element type (XT key)
 * @param {{k?:string, adv?:boolean}} f field of `XT.<тип>.fields(e)`
 * @param {number} i position of the field in the list
 * @returns {boolean}
 */
function isBasicField(type, f, i) {
  if (f.adv === true) return false;
  if (f.adv === false) return true;
  const X = XT[type];
  if (X && Array.isArray(X.basic)) return X.basic.includes(f.k);
  return i < BASIC_FIRST || BASIC_SIZE.test(f.k || '');
}
/** Rows of the fields of one element for the panel: the advanced ones carry class `adv` (hidden on a phone until «Дополнительно» is opened). */
function propRowsAdv(e, F, es) {
  let h = '',
    n = 0;
  F.forEach((f, i) => {
    if (isBasicField(e.type, f, i)) return (h += propRow(f, es));
    n++;
    h += propRow(f, es)
      .replace(/<dt>/g, '<dt class="adv">')
      .replace(/<dd( |>)/g, '<dd class="adv"$1');
  });
  if (n)
    h += `<div class="advbar"><button type="button" class="btn" id="bAdv" aria-expanded="false">Дополнительно (${esc(n)}) ▾</button></div>`;
  return h;
}
export function propRow(f, es) {
  if (f.ro != null)
    return `<dt>${esc(f.l)}</dt><dd title="${esc(f.tip || '')}">${esc(f.ro)}${f.xa ? ` <button class="btn" data-xa="${esc(f.xa[0])}">${esc(f.xa[1])}</button>` : ''}</dd>`; // a calculated value, read only; `xa` — [the action of the type, the caption of its button]
  const e = es[0],
    v = fieldGet(e, f.k),
    same = es.every(x => String(fieldGet(x, f.k)) === String(v));
  if (f.sel) {
    const cur = same ? f.sel.find(([val]) => String(val) === String(v)) : null;
    return `<dt>${esc(f.l)}</dt><dd><select data-f="${esc(f.k)}" title="${esc(f.l + (cur ? ': ' + cur[1] : ''))}">${!same ? '<option value="">*разные*</option>' : ''}${f.sel.map(([val, lab]) => `<option value="${esc(val)}" title="${esc(lab)}" ${same && String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select></dd>`;
  }
  if (f.bool) return `<dt>${esc(f.l)}</dt><dd><input type="checkbox" data-f="${esc(f.k)}" ${v ? 'checked' : ''}></dd>`;
  if (f.txt)
    return `<dt>${esc(f.l)}</dt><dd><input type="text" data-f="${esc(f.k)}" value="${same ? esc(v) : ''}"></dd>`;
  return `<dt>${esc(f.l)}</dt><dd><input type="number" step="any" data-f="${esc(f.k)}" value="${same ? fmt(+v || 0) : ''}" placeholder="${same ? '' : 'разные'}"></dd>`;
}
function finRow(side, lab, es) {
  const f = es[0][side] || defFin();
  const same = es.every(x => JSON.stringify(x[side]) === JSON.stringify(f));
  return `<div class="fin"><b>${lab}</b><select data-fin="${side}:k" aria-label="Вид отделки ${lab}" title="${esc(same && FIN[f.k] ? FIN[f.k] : '')}">${!same ? '<option value="">*разные*</option>' : ''}${Object.entries(
    FIN
  )
    .map(([k, n]) => `<option value="${k}" ${same && f.k === k ? 'selected' : ''}>${n}</option>`)
    .join(
      ''
    )}</select><select data-fin="${side}:ral" aria-label="Цвет RAL ${lab}" title="${esc(!same ? '' : f.ral ? f.ral + ' ' + ((RAL.find(r => r[0] === f.ral) || [])[1] || '') : 'Свой цвет')}"><option value="">${same && !f.ral ? 'Свой цвет' : '— RAL —'}</option>${RAL.map(r => `<option value="${esc(r[0])}" ${same && f.ral === r[0] ? 'selected' : ''}>${esc(r[0])} ${esc(r[1])}</option>`).join('')}</select><input type="color" data-fin="${side}:col" value="${safeCol(f.col, '#ffffff')}" aria-label="Цвет ${esc(lab)}"></div>`;
}
export function updateProps() {
  const el = $('#props'),
    es = selEnts();
  // with something selected the properties go up, above the layers list (no scrolling past the layers)
  try {
    const sec = el.closest('section'),
      lay = $('#layers') && $('#layers').closest('section');
    if (sec && lay && lay.parentNode === sec.parentNode) {
      if (es.length && sec.compareDocumentPosition(lay) & 2) lay.parentNode.insertBefore(sec, lay);
      else if (!es.length && sec.compareDocumentPosition(lay) & 4) lay.parentNode.insertBefore(lay, sec);
    }
  } catch (err) {}
  if (!es.length) {
    const n = S.ents.length,
      bim = query(['wall', 'door', 'window', 'slab', 'inst', 'dev', 'wire', 'duct']).length;
    const wt = S.wtypes.find(t => t.id === S.curWt);
    el.innerHTML = `<div class="empty">Ничего не выбрано. Щёлкните объект на плане или в 3D. Рамка слева направо берёт объекты целиком, справа налево — все пересечённые.</div><dl class="props"><dt>Текущий слой</dt><dd>${esc(S.cur)}</dd><dt>Стена для рисования</dt><dd><select id="pCurWt" title="${esc(wt ? wt.name : '')}">${S.wtypes.map(t => `<option value="${esc(t.id)}" ${t.id === S.curWt ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></dd><dt>Объектов</dt><dd>${n}</dd><dt>BIM и инженерия</dt><dd>${bim}</dd></dl><div class="btnrow"><button class="btn" id="bWT2">Типы стен…</button><button class="btn" id="bMEP2">Инженерия…</button></div>`;
    $('#bWT2').onclick = () => openWT();
    const cw = $('#pCurWt');
    if (cw)
      cw.onchange = () => {
        setCurWt(cw.value);
        refreshPrompt();
      };
    $('#bMEP2').onclick = () => openMEP();
    return;
  }
  const nm = e => (XT[e.type] && XT[e.type].name ? XT[e.type].name(e) : TN[e.type]);
  const layers = [...new Set(es.map(e => e.layer))];
  const allWalls = es.every(e => e.type === 'wall');
  let h = `<dl class="props"><dt>Выбрано</dt><dd title="${esc(es.length === 1 ? nm(es[0]) : '')}">${es.length === 1 ? esc(nm(es[0])) : es.length + ' · ' + [...new Set(es.map(nm))].slice(0, 3).map(esc).join(', ')}</dd>`;
  h += `<dt>Слой / категория</dt><dd><select id="pLayer">${layers.length > 1 ? '<option value="">*разные*</option>' : ''}${S.layers.map(l => `<option ${layers.length === 1 && layers[0] === l.name ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></dd>`;
  let after = '';
  const e = es[0];
  const ro = (k, v) => (h += `<dt>${k}</dt><dd>${v}</dd>`);
  if (es.length === 1 || allWalls) {
    const F =
      allWalls && es.length > 1
        ? [
            { l: 'Тип стены', k: 'wt', sel: S.wtypes.map(x => [x.id, x.name]) },
            { l: 'Высота', k: 'h', num: true },
            { l: 'Отметка низа', k: 'z', num: true }
          ]
        : fieldsFor(e);
    h += allWalls && es.length > 1 ? F.map(f => propRow(f, es)).join('') : propRowsAdv(e, F, es);
    if (allWalls) {
      const ct = computeType(typeOf(e));
      h += `<div class="btnrow"><button class="btn" id="bSecondLight" title="Стены поднимаются до верха стен этажа выше, стены над ними там убираются; перекрытие режется по стенам и окнам">Второй свет — стены на два этажа</button></div>`;
      h +=
        `<div class="hd">Отделка · А — наружная (слева по ходу), Б — внутренняя</div>` +
        finRow('fa', 'А', es) +
        (ct.info.lin ? '' : finRow('fb', 'Б', es));
      if (es.length === 1)
        h +=
          `<div class="hd">Зоны отделки и панели · ${(e.zones || []).length}</div>` +
          zonesPanel(e) +
          `<div class="btnrow"><button class="btn" id="bFinTool">Инструмент «Отделка»…</button></div>` +
          cGrp(
            'Скругление углов стены',
            e.rnd && Object.values(e.rnd).some(r => r && (+r.out || +r.in)) ? 'есть' : '',
            xRows(e, [
              ['Начало: наружный угол R, мм', 'rnd.0.out', 'n'],
              ['Начало: внутренний угол R, мм', 'rnd.0.in', 'n'],
              ['Конец: наружный угол R, мм', 'rnd.1.out', 'n'],
              ['Конец: внутренний угол R, мм', 'rnd.1.in', 'n']
            ])
          );
      if (es.length === 1) {
        const i = ct.info;
        h += `<div class="hd">Характеристики</div>`;
        ro('Толщина', fmt(e.th) + ' мм');
        ro(
          'Состав',
          `<span title="${esc(ct.layers.map(l => l.m + ' ' + fmt(l.th)).join(' | '))}">${ct.layers.map(l => fmt(l.th)).join(' + ')}</span>`
        );
        if (i.maxH) {
          const over = e.h > i.maxH;
          ro(
            'Макс. высота',
            `<span class="${over ? 'bad' : ''}" title="${i.approxH ? 'ориентировочно' : ''}">${fmt(i.maxH / 1000)} м${i.approxH ? '*' : ''}${over ? ' — превышена' : ''}</span>`
          );
        }
        if (i.Rw) ro('Звукоизоляция', `Rw ${i.Rw} дБ`);
        if (i.snd)
          ro(
            'Система',
            `${esc(i.snd.n)} · по документу ${esc(SND_SRC)}, стр. ${i.snd.pg}; Rw для основания газобетон D500 100 мм`
          );
        if (i.EI) ro('Огнестойкость', `EI ${i.EI}`);
        if (i.mass) ro('Масса', `≈${i.mass} кг/м²`);
        const opA = hosted(e.id).reduce((a, o) => a + opArea(o), 0);
        ro('Площадь (за вычетом проёмов)', fmtNum(Math.max(0, (dist(e.a, e.b) * e.h) / 1e6 - opA), 2) + ' м²');
        ro('Проёмов', hosted(e.id).length);
      }
      after += `<div class="btnrow"><button class="btn" id="bWTopen">Типы стен…</button></div>`;
      if (es.length === 1 && typeOf(e))
        after += `<div class="hd">Тип стены · ${esc(typeOf(e).name)}</div><div id="wtSide" class="wtside"></div>`;
    }
    if (es.length === 1) {
      if (e.type === 'inst') {
        const a = ASSETS.get(e.asset);
        h += `<dt>Наименование</dt><dd><input type="text" id="pName" value="${esc(e.name || (a ? a.name : ''))}"></dd>`;
        if (a) {
          const bb = a.bbox;
          ro('Габариты', `${fmt(bb.max[0] - bb.min[0])}×${fmt(bb.max[1] - bb.min[1])}×${fmt(bb.max[2] - bb.min[2])}`);
          const pr = { ...(a.props || {}), ...(e.props || {}) };
          const keys = Object.keys(pr);
          if (keys.length) {
            h += `<div class="hd">Параметры</div>`;
            for (const k of keys)
              h += `<dt>${esc(k)}</dt><dd><input type="text" data-p="${esc(k)}" value="${esc(pr[k])}"></dd>`;
          }
          if (a.ifc) {
            h += `<div class="hd">IFC</div>`;
            ro('Класс', esc(a.ifc.cls));
            if (a.ifc.type) ro('Тип', `<span title="${esc(a.ifc.type)}">${esc(a.ifc.type)}</span>`);
            if (a.ifc.level) ro('Уровень', esc(a.ifc.level));
            ro('GlobalId', `<span title="${esc(a.ifc.guid)}">${esc(a.ifc.guid)}</span>`);
            for (const [ps, vals] of Object.entries(a.ifc.psets || {}))
              h += `<details class="ps"><summary>${esc(ps)}</summary><dl class="props">${Object.entries(vals)
                .map(([k, v]) => `<dt>${esc(k)}</dt><dd title="${esc(v)}">${esc(v)}</dd>`)
                .join('')}</dl></details>`;
          }
          after += `<div class="btnrow">${a.inCatalog ? `<button class="btn" id="bShowCat">Открыть в каталоге</button>` : `<button class="btn pri" id="bToCat">Добавить в каталог</button>`}</div>`;
        }
      }
    }
  } else {
    const insts = es.filter(x => x.type === 'inst');
    if (insts.length > 1)
      after += `<div class="btnrow"><button class="btn pri" id="bToCatMany">Объединить в один объект каталога</button></div>`;
  }
  if (es.length === 1) {
    if (XT[e.type] && XT[e.type].panel) h += XT[e.type].panel(e);
    if (odSupports(e))
      after = `<div class="btnrow"><button class="btn pri" data-xa="obj">Параметры объекта…</button></div>` + after;
    if (XT[e.type] && XT[e.type].panelAfter) after += XT[e.type].panelAfter(e);
    // the property «Чистовой пол под элементом» of the types that have it (the hook floorFin)
    const ff = floorFinOf(e);
    if (ff)
      after += cGrp(
        'Пол под элементом',
        ff.on ? 'чистовой' : 'без чистового',
        cR(
          'Чистовой пол под элементом',
          `<input type="checkbox" data-x="finUnder" data-xt="b" ${ff.on ? 'checked' : ''}>`
        ) +
          '<p class="hint">Касается только верхнего слоя: покрытия, клея, подложки. Стяжка, наливной пол и слои под ними идут под элементом всегда.</p>'
      );
    after += issuesPanel(e) + metaPanel(e);
  }
  if (uiHooks.phaseProps) after = uiHooks.phaseProps(es) + after;
  if (uiHooks.helpProps && es.length === 1) after += uiHooks.helpProps(es[0]);
  el.innerHTML = h + '</dl>' + after;
  titleSelects(el);
  fitLongLabels(el);
  if (uiHooks.phaseBind) uiHooks.phaseBind(el, es);
  if (uiHooks.helpBind) uiHooks.helpBind(el, es);
  const ls = $('#pLayer');
  ls.onchange = () => {
    if (!ls.value) return;
    pushUndo();
    es.forEach(x => (x.layer = ls.value));
    changed();
  };
  const targets = allWalls ? es : [e];
  if (es.length === 1 && XT[e.type] && XT[e.type].bind) XT[e.type].bind(el, e, changed);
  el.querySelectorAll('[data-f]').forEach(
    inp =>
      (inp.onchange = () => {
        const k = inp.dataset.f;
        if (inp.tagName === 'SELECT' && inp.value === '') return;
        pushUndo();
        const was = documentState.undoS[documentState.undoS.length - 1];
        for (const x of targets) fieldSet(x, k, inp.type === 'checkbox' ? inp.checked : inp.value);
        // the wires of a strip follow its feed point (feed, feedPt)
        if (targets.some(x => XT[x.type] && XT[x.type].wirePort)) relinkWires();
        // a refused change leaves no empty undo step
        if (undoSame(was)) documentState.undoS.pop();
        syncWalls();
        changed();
      })
  );
  const bsl2 = $('#bSecondLight');
  if (bsl2) bsl2.onclick = () => secondLight(es);
  if (es.length === 1 && es[0].type === 'wall') {
    bindZones(el, es[0]);
    const bf = $('#bFinTool');
    if (bf) bf.onclick = () => run('finish');
  }
  el.querySelectorAll('[data-fin]').forEach(
    inp =>
      (inp.onchange = () => {
        const [side, key] = inp.dataset.fin.split(':');
        if (inp.value === '' && key !== 'ral') return;
        pushUndo();
        for (const x of es) {
          const f = { ...(x[side] || defFin()) };
          if (key === 'ral') {
            f.ral = inp.value;
            const r = RAL.find(q => q[0] === inp.value);
            if (r) f.col = r[2];
          } else if (key === 'col') {
            f.col = inp.value;
            f.ral = '';
          } else f.k = inp.value;
          x[side] = f;
        }
        changed();
      })
  );
  el.querySelectorAll('[data-p]').forEach(
    inp =>
      (inp.onchange = () => {
        pushUndo();
        e.props = e.props || {};
        const num = parseFloat(inp.value);
        e.props[inp.dataset.p] = inp.value !== '' && isFinite(num) && /^-?[\d.\s]+$/.test(inp.value) ? num : inp.value;
        changed();
      })
  );
  const pn = $('#pName');
  if (pn)
    pn.onchange = () => {
      pushUndo();
      e.name = pn.value;
      changed();
    };
  const bt = $('#bToCat');
  if (bt) bt.onclick = () => toCatalog([e]);
  const btm = $('#bToCatMany');
  if (btm) btm.onclick = () => toCatalog(es.filter(x => x.type === 'inst'));
  const bs = $('#bShowCat');
  if (bs) bs.onclick = () => openCatalog(e.asset);
  const bw = $('#bWTopen');
  if (bw) bw.onclick = () => openWT(e.wt);
  document.querySelectorAll('#props [data-lk],[data-lk]').forEach(
    sl =>
      (sl.onchange = () => {
        const id = +sl.value;
        const l = byId(id);
        if (!l) return;
        pushUndo();
        l.swk = sl.dataset.lk;
        autoKeyWire(l);
        changed();
        updateProps();
        log(
          `Светильник №${id} управляется: №${sl.dataset.lk.split('|')[0]} · ${keyName(byId(+sl.dataset.lk.split('|')[0]), sl.dataset.lk.split('|')[1])}`
        );
      })
  );
  const wsd = $('#wtSide');
  if (wsd && typeOf(e)) wtEditor(wsd, typeOf(e), 'side');
  const bm = $('#bMEPopen');
  if (bm)
    bm.onclick = () =>
      openMEP(
        XT[e.type] && XT[e.type].mepTab ? XT[e.type].mepTab(e) : XT[e.type] && XT[e.type].net === 'vt' ? 'vt' : 'el'
      );
  if (es.length === 1) {
    xBindForm(el, e);
    bindXA(el, e);
    bindMeta(el, e);
  }
}
async function toCatalog(insts) {
  const mb = MB();
  for (const e of insts) {
    const a = ASSETS.get(e.asset);
    if (!a) continue;
    const c = Math.cos(e.rot || 0),
      s = Math.sin(e.rot || 0);
    for (const m of a.meshes) {
      const out = new Float32Array(m.pos.length);
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i],
          y = m.pos[i + 1];
        out[i] = x * c - y * s + e.p.x;
        out[i + 1] = x * s + y * c + e.p.y;
        out[i + 2] = m.pos[i + 2] + (e.z || 0);
      }
      mb.raw(m.color, m.op, out);
    }
  }
  const meshes = mb.meshes();
  if (!meshes.length) return;
  const first = ASSETS.get(insts[0].asset);
  const a = {
    id: uid(),
    name: insts.length === 1 ? insts[0].name || first.name : 'Группа из ' + insts.length,
    cat: insts[0].layer,
    tags: [],
    props: { ...(first.props || {}), ...(insts[0].props || {}) },
    source: first.source === 'ifc' ? 'ifc' : 'model',
    meshes,
    inCatalog: true,
    created: Date.now()
  };
  if (first.ifc && insts.length === 1) {
    a.props = { ...a.props, 'IFC класс': first.ifc.cls, Тип: first.ifc.type || '' };
  }
  normalizeAsset(a);
  a.thumb = makeThumb(a);
  await saveAsset(a);
  log(`«${a.name}» добавлен в каталог`);
  updateProps();
  openCatalog(a.id);
}
