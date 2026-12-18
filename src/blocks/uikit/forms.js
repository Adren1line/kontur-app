/**
 * uikit/forms.js
 *
 * Building blocks of property panels: rows and groups, forms bound to paths in an element, option lists.
 */
import { S } from '../../core/document.js';
import { D2R } from '../../core/env.js';
import { fmt, nAng } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { COORD_MAX, SIZE_MAX } from '../../core/sanity.js';
import { XT } from '../../core/xt.js';
import { esc } from './dom.js';
import { log } from './messages.js';

/* ---------- generic form builder (paths into the element) ---------- */
// def: [label, path, kind, opts]  kind: n (number) s (select; an option may carry a group as its third item) sf (select with a search field) b (bool) c (colour; opts — the colour shown while the value is empty) t (text) r (read-only html)
export function xRows(e, defs) {
  return defs
    .map(d => {
      const [l, p, k, o] = d;
      if (k === 'r') return cR(l, p);
      const v = getPath(e, p);
      if (k === 's' || k === 'sf') {
        // a value that is not in the list (a custom length, an old record) is shown as it is, not as the first item
        const own = v != null && v !== '' && !o.some(([a]) => String(a) === String(v)) ? [[v, v]] : [];
        const all = [...o, ...own];
        const opt = ([a, b]) =>
          `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`;
        // a third item of an option is its group (optgroup); kind «sf» adds a search field over the list
        const groups = [...new Set(all.filter(x => x[2]).map(x => x[2]))];
        const body =
          all
            .filter(x => !x[2])
            .map(opt)
            .join('') +
          groups
            .map(
              g =>
                `<optgroup label="${esc(g)}">` +
                all
                  .filter(x => x[2] === g)
                  .map(opt)
                  .join('') +
                '</optgroup>'
            )
            .join('');
        const sel =
          `<select data-x="${p}" title="${esc((([...all].find(([a]) => String(a) === String(v)) || [])[1] || '') + '')}">` +
          body +
          '</select>';
        return cR(
          l,
          k === 'sf'
            ? `<input type="search" data-sf class="sfind" placeholder="Поиск по артикулу или названию…" aria-label="Поиск по артикулу или названию">` +
                sel
            : sel
        );
      }
      if (k === 'b') return cR(l, `<input type="checkbox" data-x="${p}" data-xt="b" ${v ? 'checked' : ''}>`);
      if (k === 'c') return cR(l, `<input type="color" data-x="${p}" value="${esc(v || o || '#ffffff')}">`);
      if (k === 't') return cR(l, `<input type="text" data-x="${p}" value="${esc(v ?? '')}">`);
      return cR(l, `<input type="number" step="${o || 'any'}" data-x="${p}" data-xt="n" value="${fmt(+v || 0)}">`);
    })
    .join('');
}
export function xGroups(e, groups) {
  return groups.map(([t, tag, defs]) => cGrp(t, tag, typeof defs === 'string' ? defs : xRows(e, defs))).join('');
}
export function getPath(o, p) {
  if (p === 'rotd') return nAng(o.rot || 0) / D2R;
  return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
}
/** Wires the search fields (kind «sf») of a form: the list under the field shows only the options that contain the text; Enter picks the only one left. */
function bindSearch(el) {
  el.querySelectorAll('input[data-sf]').forEach(inp => {
    const sel = inp.parentElement.querySelector('select');
    if (!sel) return;
    const apply = () => {
      const q = inp.value.trim().toLowerCase();
      for (const o of sel.options) o.hidden = !!q && !o.text.toLowerCase().includes(q) && !o.selected;
      for (const g of sel.querySelectorAll('optgroup')) g.hidden = ![...g.children].some(o => !o.hidden);
    };
    inp.addEventListener('input', apply);
    inp.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const q = inp.value.trim().toLowerCase();
      const hit = [...sel.options].filter(o => q && o.text.toLowerCase().includes(q));
      const one = hit.find(o => o.text.toLowerCase().split(/\s/).includes(q)) || (hit.length === 1 ? hit[0] : null);
      if (!one) return;
      sel.value = one.value;
      sel.dispatchEvent(new Event('change'));
    });
  });
}
/**
 * A typed height held inside the limit of the type (`XT.<type>.zLim(e, key, value)` → `{lo, hi, why}`): the part over / under the limit is cut
 * and the log says so. A type without the hook, or a field it does not limit: the value as it is.
 * @param {object} e element
 * @param {string} key field key (a path into the element)
 * @param {number} v typed value, mm
 * @returns {number} the value to take, mm
 */
export function zHold(e, key, v) {
  const X = XT[e.type];
  const r = X && X.zLim && typeof v === 'number' && isFinite(v) ? X.zLim(e, key, v) : null;
  if (!r) return v;
  if (v > (r.hi ?? Infinity)) {
    const z = Math.floor(r.hi);
    log(`${Math.round(v)} мм выше ${r.why || 'допустимого'}: принято ${z} мм`, true);
    return z;
  }
  if (v < (r.lo ?? -Infinity)) {
    const z = Math.ceil(r.lo);
    log(`${Math.round(v)} мм ниже ${r.whyLo || 'допустимого'}: принято ${z} мм`, true);
    return z;
  }
  return v;
}
export function xBindForm(el, e, after) {
  bindSearch(el);
  el.querySelectorAll('details.cfg').forEach(d =>
    d.addEventListener('toggle', () => {
      d.open ? openGroups.add(d.dataset.g) : openGroups.delete(d.dataset.g);
    })
  );
  el.querySelectorAll('[data-x]').forEach(
    inp =>
      (inp.onchange = () => {
        const p = inp.dataset.x;
        let v =
          inp.dataset.xt === 'b'
            ? inp.checked
            : inp.dataset.xt === 'n'
              ? parseFloat(String(inp.value).replace(',', '.'))
              : inp.value;
        if (inp.dataset.xt === 'n' && !isFinite(v)) return;
        if (inp.tagName === 'SELECT' && /^-?\d+(\.\d+)?$/.test(v) && typeof getPath(e, p) === 'number') v = +v;
        pushUndo();
        writeFormField(e, p, v, after);
        changed();
      })
  );
}
/**
 * Writes one field of a path form into an element the way its panel does: the value into the path, connected things follow the ports of
 * the element, then onSet of the type (no undo step and no changed() here: the caller owns them).
 * @param {object} e element
 * @param {string} p path of the field (the data-x of the control)
 * @param {*} v value, already of the type the field holds
 * @param {(p:string,v:*)=>void} [after] called after the write
 */
export function writeFormField(e, p, v, after) {
  const X = XT[e.type];
  // connected things follow the ports of the element (duct ends at the spigots of a fitting)
  const tok = X && X.portsOf ? X.portsOf(e) : null;
  // the value before the change: a type that rebuilds its geometry by the new value needs the old one (the shape of a slab opening)
  const old = getPath(e, p);
  if (p === 'rotd') e.rot = v * D2R;
  else {
    // the limit of the type by the slab / wall / floor (zLim) holds a height typed in the panel and one copied by «Копирование свойств» alike
    v = zHold(e, p, v);
    setPathX(e, p, v);
  }
  if (X && X.onSet) X.onSet(e, p, v, old);
  if (tok && X.followPorts) X.followPorts(e, tok);
  if (after) after(p, v);
}
export function setPathX(o, path, v) {
  const ks = path.split('.');
  let t = o;
  for (let i = 0; i < ks.length - 1; i++) {
    if (t[ks[i]] == null) t[ks[i]] = {};
    t = t[ks[i]];
  }
  t[ks[ks.length - 1]] = v;
}
/* ---------- notes & attached data: every element ---------- */
export function metaOf(e) {
  if (!e.meta) e.meta = { note: '', data: [], files: [] };
  if (!e.meta.data) e.meta.data = [];
  if (!e.meta.files) e.meta.files = [];
  return e.meta;
}

/** The largest |value| a number field accepts: data-max of the field, a coordinate (…x, …y) — 1e7 mm, any other field — 1e6. */
function fieldLimit(el) {
  const m = parseFloat(el.dataset && el.dataset.max);
  if (Number.isFinite(m)) return m;
  const path = (el.dataset && (el.dataset.x || el.dataset.c || el.dataset.f)) || el.name || el.id || '';
  return /(^|[._-])(x|y|px|py)$/i.test(path) ? COORD_MAX : SIZE_MAX;
}
/** Wires the page: a number field refuses NaN, Infinity and values beyond its limit (the old value comes back, a message is shown); the handlers of the field never see the bad value. */
export function initFormGuard() {
  const guard = ev => {
    const el = ev.target;
    if (!el || el.tagName !== 'INPUT' || el.type !== 'number' || el.readOnly) return;
    const raw = String(el.value).trim();
    if (raw === '') return;
    const v = parseFloat(raw.replace(',', '.'));
    const lim = fieldLimit(el);
    if (Number.isFinite(v) && Math.abs(v) <= lim) return;
    ev.stopImmediatePropagation();
    el.value = el.defaultValue;
    log(
      `Значение вне допустимых пределов (не больше ${lim >= 1e6 ? lim / 1e6 + ' млн' : lim}): прежнее значение оставлено`,
      true
    );
  };
  document.addEventListener('change', guard, true);
  document.addEventListener('input', guard, true);
}
export const grpOpts = () => S.elec.groups.map(g => [g.n, `${g.n} · ${g.name}`]);
export const sysOpts = () => S.vent.systems.map(s => [s.id, `${s.id} · ${s.name}`]);
export const openGroups = new Set(['Общее', 'Высоты', 'Корпус', 'Профиль и стеклопакет', 'Створки']);
export const cS = (path, opts, v) =>
  `<select data-c="${path}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
export const cN = (path, v, step = 'any') =>
  `<input type="number" step="${step}" data-c="${path}" data-ct="n" value="${fmt(+v || 0)}">`;
export const cB = (path, v) => `<input type="checkbox" data-c="${path}" data-ct="b" ${v ? 'checked' : ''}>`;
export const cC = (path, v, opts) =>
  `<select data-c="${esc(path)}">${opts.map(([h, n]) => `<option value="${esc(h)}" ${h === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}${opts.some(o => o[0] === v) ? '' : `<option value="${esc(v)}" selected>Свой цвет</option>`}</select>`;
export const cGrp = (t, tag, body) =>
  `<details class="cfg" data-g="${esc(t)}" ${openGroups.has(t) ? 'open' : ''}><summary>${esc(t)}${tag ? `<span class="tg">${esc(tag)}</span>` : ''}</summary><dl class="props">${body}</dl></details>`;
export const cR = (l, ctl) => `<dt>${l}</dt><dd>${ctl}</dd>`;
