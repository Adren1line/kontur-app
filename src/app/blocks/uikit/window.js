import { esc } from './dom.js';
import { $, cin } from '../../core/env.js';

/**
 * uikit/window.js
 *
 * The common frame of inner windows (docs/UI-LAYOUT.md, «Внутренние окна»): `openWindow` builds the backdrop, the frame, the header
 * (title, subtitle, up to three action buttons, the «⋮» menu, the close button), the tabs, the body (or left / main / right panes) and the footer.
 * Sizes are four classes (s, m, l, xl) set in CSS, colours come only from theme variables, z-index from --z-win / --z-win2 / --z-pop.
 * Closing (Esc, the × button, the backdrop) is one: the element gets `hidden`; `onClose` fires on any hide.
 */



/** Width classes of the frame, px (the CSS classes .win-s … .win-xl carry the same numbers); used to map an old pixel width to a class. */
const WIN_SIZE_MAX = [
  ['s', 560],
  ['m', 760],
  ['l', 1100]
];
const WIN_MAX_ACTS = 3;
const winBound = new WeakMap();
const winHandles = new WeakMap();
let winSeq = 0;

/** Size class for an old pixel width (miniDlg callers): s, m, l or xl. */
function winSizeFor(px) {
  const w = +px || 0;
  for (const [k, max] of WIN_SIZE_MAX) if (w <= max) return k;
  return 'xl';
}
/** One button of a header, footer or menu as HTML: classes btn / btn pri / btn danger, optional id, data attributes and title. */
function winBtn(it, i, attr, cls = '') {
  const c = ['btn', it.pri ? 'pri' : '', it.danger ? 'danger' : '', cls].filter(Boolean).join(' ');
  const data = Object.entries(it.data || {})
    .map(([k, v]) => ` data-${esc(k)}="${esc(v)}"`)
    .join('');
  return `<button type="button" class="${c}" ${attr}="${i}"${it.id ? ` id="${esc(it.id)}"` : ''}${data}${it.title ? ` title="${esc(it.title)}"` : ''}${it.d ? ' disabled' : ''}>${esc(it.n)}</button>`;
}
/** Puts a string (HTML) or a node into a container. */
function winFill(box, v) {
  if (!box) return;
  if (v == null) return;
  if (typeof v === 'string') box.innerHTML = v;
  else {
    box.innerHTML = '';
    box.appendChild(v);
  }
}
/**
 * CSS text of the rules of the page whose selector matches `re` (for a print document that has no access to the page styles: the paper drawings
 * of the layout and glass windows keep their rules in the style files, not in JS strings). At-rules (media queries) are skipped; an unreadable sheet gives ''.
 */
export function paperCss(re) {
  let out = '';
  try {
    for (const sh of document.styleSheets)
      for (const r of sh.cssRules) if (r.selectorText && re.test(r.selectorText)) out += r.cssText + '\n';
  } catch (e) {
    /* cross-origin sheet */
  }
  return out;
}
/**
 * Opens (or rebuilds in place when the id exists) an inner window and returns its handle.
 * Options: id; title; sub (grey subtitle); size 's'|'m'|'l'|'xl' (a number of old pixels is mapped to a class); tabs [{k,n}] with tab (active key) and onTab(k, w);
 * actions [{n, id, pri, danger, d, title, data, a(w, ev)}] — the first three go to the header, the rest into the «⋮» menu;
 * body (HTML string or node), left / right (side panes, make the body a three-pane grid); footer [{n, id, pri, danger, a}];
 * float (a panel without the backdrop); over (stack above other windows, --z-win2); backdrop:false (no close by the backdrop);
 * closeId (id of the × button); cls (extra class of the frame, e.g. 'mini'); onClose(w).
 * Handle: { el, dlg, body, left, right, foot, setTitle(t, sub), setTab(k), setBody(v), setFooter(items), close() }.
 */
export function openWindow(o = {}) {
  const id = o.id || 'win' + ++winSeq;
  let el = $('#' + id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
  }
  const acts = o.actions || [];
  const head = acts.slice(0, WIN_MAX_ACTS),
    more = acts.slice(WIN_MAX_ACTS);
  const foot = o.footer || [];
  const tabs = o.tabs || [];
  const panes = !!(o.left || o.right);
  const size = typeof o.size === 'number' ? winSizeFor(o.size) : ['s', 'm', 'l', 'xl'].includes(o.size) ? o.size : 'm';
  const title = o.title || '';
  el.className = `${o.float ? 'win win-float' : 'modal win'}${o.over ? ' win-over' : ''}`;
  el.dataset.win = id;
  const tabHtml = tabs.length
    ? `<div class="win-tabs wtabs" role="tablist">${tabs.map(t => `<button type="button" role="tab" class="${t.k === o.tab ? 'on' : ''}" aria-selected="${t.k === o.tab}" data-wtab="${esc(t.k)}">${esc(t.n)}</button>`).join('')}</div>`
    : '';
  el.innerHTML = `<div class="dlg win-dlg win-${size}${panes ? ' win-panes' : ''}${o.cls ? ' ' + esc(o.cls) : ''}" role="dialog" aria-label="${esc(title)}"${o.float ? '' : ' aria-modal="true"'}>
<div class="dlgh win-head"><div class="win-titles"><h3>${esc(title)}</h3><span class="hint win-sub">${esc(o.sub || '')}</span></div><div class="win-acts">${head.map((a, i) => winBtn(a, i, 'data-wa')).join('')}${more.length ? '<button type="button" class="btn win-more" aria-label="Ещё" aria-haspopup="menu" aria-expanded="false" title="Ещё">⋮</button>' : ''}</div><button type="button" class="x" data-win="close" aria-label="Закрыть"${o.closeId ? ` id="${esc(o.closeId)}"` : ''}>×</button>${more.length ? `<div class="win-menu" role="menu" hidden>${more.map((a, i) => winBtn(a, i + WIN_MAX_ACTS, 'data-wa', 'win-mi')).join('')}</div>` : ''}</div>
${tabHtml}${panes ? '<div class="win-cols"><div class="win-left"></div><div class="win-body win-main mbody"></div><div class="win-right"></div></div>' : '<div class="win-body mbody"></div>'}${foot.length ? `<div class="win-foot">${foot.map((a, i) => winBtn(a, i, 'data-wf')).join('')}</div>` : ''}</div>`;
  const dlg = el.firstElementChild || el.querySelector('.dlg');
  const q = s => el.querySelector(s);
  const w = {
    el,
    dlg,
    body: q('.win-body'),
    left: q('.win-left'),
    right: q('.win-right'),
    foot: q('.win-foot'),
    /** Hides the window (the same as Esc or ×). */
    close() {
      el.hidden = true;
    },
    /** Changes the title and, when given, the subtitle. */
    setTitle(t, sub) {
      const h = q('.win-head h3');
      if (h) h.textContent = t;
      if (dlg) dlg.setAttribute('aria-label', t);
      const s = q('.win-sub');
      if (s && sub !== undefined) s.textContent = sub;
    },
    /** Marks a tab active (does not call onTab). */
    setTab(k) {
      el.querySelectorAll('[data-wtab]').forEach(b => {
        const on = b.dataset.wtab === String(k);
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on);
      });
    },
    /** Replaces the content of the body (HTML string or node). */
    setBody(v) {
      winFill(w.body, v);
    },
    /** Replaces the footer buttons. */
    setFooter(items) {
      const f = q('.win-foot');
      if (f) f.innerHTML = (items || []).map((a, i) => winBtn(a, i, 'data-wf')).join('');
      w.foot = f;
      w.footer = items || [];
    }
  };
  w.footer = foot;
  winFill(w.body, o.body);
  winFill(w.left, o.left);
  winFill(w.right, o.right);
  winHandles.set(el, w);
  w.opts = o;
  const menu = q('.win-menu'),
    mbtn = q('.win-more');
  const menuShow = on => {
    if (!menu) return;
    menu.hidden = !on;
    if (mbtn) mbtn.setAttribute('aria-expanded', on);
  };
  dlg.onclick = ev => {
    const t = ev.target.closest ? ev.target : null;
    if (!t) return;
    const b = t.closest('button');
    if (!b) {
      menuShow(false);
      return;
    }
    if (b.dataset.win === 'close') {
      w.close();
      return;
    }
    if (b.classList.contains('win-more')) {
      menuShow(menu.hidden);
      return;
    }
    if (b.dataset.wtab !== undefined) {
      w.setTab(b.dataset.wtab);
      if (o.onTab) o.onTab(b.dataset.wtab, w);
      return;
    }
    const wa = b.dataset.wa,
      wf = b.dataset.wf;
    const it = wa !== undefined ? acts[+wa] : wf !== undefined ? w.footer[+wf] : null;
    menuShow(false);
    if (it && it.a) it.a(w, ev);
  };
  if (!winBound.has(el)) {
    winBound.set(el, 1);
    if (!o.float && o.backdrop !== false)
      el.addEventListener('pointerdown', e => {
        if (e.target === el) el.hidden = true;
      });
    if (o.float)
      el.addEventListener('keydown', e => {
        if (e.key === 'Escape') el.hidden = true;
      });
    if (typeof MutationObserver === 'function')
      new MutationObserver(() => {
        const cur = winHandles.get(el);
        if (el.hidden && cur && !cur.closed) {
          cur.closed = true;
          if (cur.opts.onClose) cur.opts.onClose(cur);
          if (cin && cin.focus) cin.focus({ preventScroll: true });
        } else if (!el.hidden && cur) cur.closed = false;
      }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  }
  el.hidden = false;
  w.closed = false;
  return w;
}

