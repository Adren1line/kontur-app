// The measure of the layout for tools/ui-audit.js and the test 1900-ux1: one page-side function (it runs inside the page, so it has no outer variables).

/**
 * Violations of the layout rules (docs/UI-LAYOUT.md) inside the elements `arg.root` (a selector; all the visible matches).
 * Kinds: `text` — a text cut by its own box or by a clipping ancestor, or an ellipsis without the full text in a hint; `spill` — a text or a control
 * outside its button, cell or window; `tear` — a word broken between its letters; `screen` — a window or a menu outside the screen; `overlap` — two controls or a control and a text one over the
 * other; `row` — controls of one row of different height or not on one line; `grid` — a row «label — field» not 2 : 3, fields of one column with
 * different edges; `size` — a control lower than the height of the scale; `space` — a padding or a gap that is not a step of the scale (4 px).
 * Drawings (svg, canvas, sheets of paper) are not measured.
 * @param {{root: string, touch?: boolean}} arg
 * @returns {{kind: string, el: string, d: string}[]}
 */
function measureLayout(arg) {
  const out = [];
  const SKIP = 'svg, canvas, iframe, .paper, .gvpaper, .vm-prev, #paper, .stpaper, .albpaper, .sheetpaper, #busy, [aria-hidden=true], .sr, .k-hs-ghost';
  const roots = [...document.querySelectorAll(arg.root)].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.top < innerHeight && r.left < innerWidth && r.bottom > 0 && r.right > 0; // a closed sheet stands under the screen
  });
  const cs = e => getComputedStyle(e);
  const vis = e => {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (e.checkVisibility) return e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    return true;
  };
  const txt = e => (e.textContent || '').trim().replace(/\s+/g, ' ');
  const nm = e =>
    (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) +
    '«' +
    (e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text || '' : txt(e) || e.value || e.title || '').slice(0, 34) +
    '»';
  const add = (kind, e, d) => {
    if (out.length < 400) out.push({ kind, el: nm(e), d });
  };
  const hint = (e, full) => {
    e.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); // the program sets the hint of a cut text when the pointer comes
    const f = full.replace(/\s+/g, ' ').trim().toLowerCase();
    for (let p = e, i = 0; p && i < 4; p = p.parentElement, i++) {
      const t = ((p.title || '') + ' ' + ((p.dataset && (p.dataset.tip || p.dataset.title)) || '')).replace(/\s+/g, ' ').toLowerCase();
      if (t.includes(f)) return true;
    }
    return false;
  };
  const cv = document.createElement('canvas').getContext('2d');
  const wOf = (e, s) => {
    const c = cs(e);
    cv.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    return cv.measureText(s).width + (parseFloat(c.letterSpacing) || 0) * s.length;
  };
  /** The clipping boxes of an element: x and y apart, with the scrollable ones marked. */
  const clips = (e, stop) => {
    const l = [];
    for (let p = e.parentElement; p; p = p.parentElement) {
      const c = cs(p);
      const x = c.overflowX !== 'visible',
        y = c.overflowY !== 'visible';
      if (x || y) l.push({ p, r: p.getBoundingClientRect(), x, y, sx: /auto|scroll/.test(c.overflowX), sy: /auto|scroll/.test(c.overflowY) });
      if (p === stop || c.position === 'fixed') break;
    }
    return l;
  };
  /** Is the middle of the box seen through every clipping ancestor. */
  const seen = (r, cl) => {
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    return cl.every(c => (!c.x || (x > c.r.left && x < c.r.right)) && (!c.y || (y > c.r.top && y < c.r.bottom)));
  };
  const CTL = 'button, select, textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), .btn';
  for (const root of roots) {
    const els = [root, ...root.querySelectorAll('*')].filter(e => !e.closest(SKIP) && vis(e));
    // ---- the window on the screen
    const box = root.matches('.modal') ? root.querySelector('.win-dlg, .dlg') || root : root;
    const br = box.getBoundingClientRect();
    if (br.left < -1 || br.top < -1 || br.right > innerWidth + 1 || br.bottom > innerHeight + 1)
      add('screen', box, `${Math.round(br.left)},${Math.round(br.top)}–${Math.round(br.right)},${Math.round(br.bottom)}`);
    // ---- texts
    const leaves = [];
    for (const e of els) {
      const c = cs(e);
      if (e.tagName === 'SELECT') {
        const o = e.selectedOptions[0];
        const inner = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - (c.appearance === 'none' ? 0 : 16);
        const need = o ? wOf(e, o.text) : 0;
        if (o && need > inner + 1.5 && !(c.textOverflow === 'ellipsis' && hint(e, o.text))) add('text', e, `список ${Math.round(need)} > ${Math.round(inner)}`);
        continue;
      }
      if (e.tagName === 'INPUT' && !/checkbox|radio|range|color|file|hidden/.test(e.type)) {
        const inner = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
        const s = e.value || e.placeholder;
        const need = s ? wOf(e, s) : 0;
        if (need > inner + 1.5 && !(c.textOverflow === 'ellipsis' && hint(e, s))) add('text', e, `поле «${s.slice(0, 24)}» ${Math.round(need)} > ${Math.round(inner)}`);
        continue;
      }
      if (/^(TEXTAREA|OPTION|OPTGROUP|SCRIPT|STYLE)$/.test(e.tagName)) continue;
      const tn = [...e.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!tn.length) continue;
      const full = tn.map(n => n.textContent).join(' ');
      let L = 1e9,
        T = 1e9,
        R = -1e9,
        B = -1e9;
      const rects = [];
      for (const n of tn) {
        const rg = document.createRange();
        rg.selectNodeContents(n);
        for (const r of rg.getClientRects()) {
          if (r.width < 1) continue;
          rects.push(r);
          L = Math.min(L, r.left);
          R = Math.max(R, r.right);
          T = Math.min(T, r.top);
          B = Math.max(B, r.bottom);
        }
      }
      if (R < L) continue;
      // a word torn between its letters (a hyphen, a slash and a soft hyphen are places to break; a long number or an address may be torn)
      if (new Set(rects.map(r => Math.round(r.top))).size > 1)
        for (const n of tn) {
          const re = /[А-Яа-яЁё]{3,}/g;
          for (let m; (m = re.exec(n.textContent)); ) {
            const rg = document.createRange();
            rg.setStart(n, m.index);
            rg.setEnd(n, m.index + m[0].length);
            if (new Set([...rg.getClientRects()].filter(r => r.width > 0.5).map(r => Math.round(r.top / 3))).size > 1) add('tear', e, `слово «${m[0]}» разорвано`);
          }
        }
      const tr = { left: L, right: R, top: T, bottom: B, width: R - L, height: B - T };
      const er = e.getBoundingClientRect();
      const slack = Math.max(3, (parseFloat(c.fontSize) || 12) * 0.4); // the line box of a font is higher than its letters
      const cl = clips(e, null);
      if (!seen(er, cl)) continue; // scrolled out of sight
      // what is seen of the text: a line with «…» ends at its own box
      const own = c.overflowX !== 'visible' ? er : tr;
      leaves.push({ e, r: { left: Math.max(tr.left, own.left), right: Math.min(tr.right, own.right), top: tr.top, bottom: tr.bottom } });
      const clipOwn = c.overflowX !== 'visible' && !/auto|scroll/.test(c.overflowX);
      if (clipOwn && c.display !== 'inline' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + slack)) {
        const wide = e.scrollWidth > e.clientWidth + 1;
        if (!((c.textOverflow === 'ellipsis' || c.webkitLineClamp !== 'none') && hint(e, full))) add('text', e, wide ? `${e.scrollWidth} > ${e.clientWidth}${c.textOverflow === 'ellipsis' ? ' … без подсказки' : ''}` : `высота ${e.scrollHeight} > ${e.clientHeight}`);
        continue;
      }
      // cut by an ancestor that does not scroll
      // (what lies in a box that scrolls is cut by that box, the ancestors above it do not count)
      const ix = cl.findIndex(q => q.sx),
        iy = cl.findIndex(q => q.sy);
      const cut = cl.find((q, i) => (q.x && !q.sx && (ix < 0 || i < ix) && (R > q.r.right + 1.5 || L < q.r.left - 1.5)) || (q.y && !q.sy && (iy < 0 || i < iy) && (B > q.r.bottom + slack || T < q.r.top - slack)));
      if (cut) {
        const pc = cs(cut.p);
        if (!((pc.textOverflow === 'ellipsis' || pc.webkitLineClamp !== 'none') && hint(e, full))) add('text', e, `обрезан в ${nm(cut.p).split('«')[0]}`);
        continue;
      }
      // out of its own button, cell, chip or label
      const host = e.closest('button, .btn, .chip, td, th, label, dt, dd, summary, h3, li, .card') || e;
      if (root.contains(host) && cs(host).display !== 'inline') {
        const hr = host.getBoundingClientRect();
        if (R > hr.right + 1.5 || L < hr.left - 1.5 || B > hr.bottom + slack || T < hr.top - slack) add('spill', e, `текст ${Math.round(L)}–${Math.round(R)}×${Math.round(T)}–${Math.round(B)} вне ${nm(host).split('«')[0]} ${Math.round(hr.left)}–${Math.round(hr.right)}×${Math.round(hr.top)}–${Math.round(hr.bottom)}`);
      }
      if (R > br.right + 1.5 && !cl.some(q => q.sx && box.contains(q.p))) add('spill', e, `текст за окном на ${Math.round(R - br.right)}`);
    }
    // ---- a box that scrolls sideways hides a part of its content (the strips of tabs and tools scroll by design)
    for (const e of els) {
      const c = cs(e);
      if (!/auto|scroll/.test(c.overflowX) || e.scrollWidth <= e.clientWidth + 2 || !e.clientWidth || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.tagName)) continue;
      if (e.matches('.win-tabs, .wtabs, .tabsrow, .hs-in, .tblwrap, .lvtbl, .lvscroll, .win-scroll, .strip, .seg, #mbar, #tchips, #v3bar, #smodes, #tools, #tabs, #selBar, #top') || c.scrollSnapType !== 'none') continue;
      add('spill', e, `прокрутка вбок ${e.scrollWidth} > ${e.clientWidth}`);
    }
    // ---- a text or a control right at the edge of the window
    if (root.matches('.modal, .win-float'))
      for (const e of els) {
        if (!e.matches(CTL + ', label, .hint, .sech, h3, h4, dt, .hd') || e.closest('.win-menu, table')) continue;
        const r = e.getBoundingClientRect();
        if (!seen(r, clips(e, null))) continue;
        if (r.left - br.left < 6.5 && r.left >= br.left - 1 && r.width < br.width - 24 && !(parseFloat(cs(e).paddingLeft) > 7)) add('space', e, `впритык к левому краю окна (${Math.round(r.left - br.left)})`);
        else if (br.right - r.right < 6.5 && r.right <= br.right + 1 && r.width < br.width - 24 && !(parseFloat(cs(e).paddingRight) > 7)) add('space', e, `впритык к правому краю окна (${Math.round(br.right - r.right)})`);
      }
    // ---- controls: size, overlap
    const ctl = els.filter(e => e.matches(CTL) && !(e.parentElement && e.parentElement.closest('button')));
    const boxes = [];
    for (const e of ctl) {
      const r = e.getBoundingClientRect(),
        cl = clips(e, null);
      if (!seen(r, cl)) continue;
      // what is seen of the control: its box cut by the clipping ancestors
      const v = cl.reduce((q, c) => ({ left: c.x ? Math.max(q.left, c.r.left) : q.left, right: c.x ? Math.min(q.right, c.r.right) : q.right, top: c.y ? Math.max(q.top, c.r.top) : q.top, bottom: c.y ? Math.min(q.bottom, c.r.bottom) : q.bottom }), r);
      boxes.push({ e, r, v });
      // sideways: cut by a box that does not scroll
      const cut = cl.find(q => q.x && !q.sx && (r.right > q.r.right + 1.5 || r.left < q.r.left - 1.5));
      if (cut) add('spill', e, `обрезан в ${nm(cut.p).split('«')[0]}`);
      if (e.matches('select, input') && !e.matches('[type=color]') && r.height < (arg.touch ? 39.5 : 23.5)) add('size', e, `высота ${Math.round(r.height)}`);
      if (arg.touch && e.matches('button, .btn') && !e.matches('.hlp-sp, .arstat') && r.height < 31.5) add('size', e, `высота ${Math.round(r.height)}`);
    }
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j];
        if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
        const ix = Math.min(a.v.right, b.v.right) - Math.max(a.v.left, b.v.left),
          iy = Math.min(a.v.bottom, b.v.bottom) - Math.max(a.v.top, b.v.top);
        if (ix > 2 && iy > 2 && hit(a.e, a.r) && hit(b.e, b.r)) add('overlap', a.e, `на ${nm(b.e)} ${Math.round(ix)}×${Math.round(iy)}`);
      }
      for (const t of leaves) {
        if (a.e.contains(t.e) || t.e.contains(a.e)) continue;
        const ix = Math.min(a.v.right, t.r.right) - Math.max(a.v.left, t.r.left),
          iy = Math.min(a.v.bottom, t.r.bottom) - Math.max(a.v.top, t.r.top);
        if (ix > 3 && iy > 5 && hit(a.e, a.r)) {
          const m = document.elementFromPoint((t.r.left + t.r.right) / 2, (t.r.top + t.r.bottom) / 2);
          if (m && (m === t.e || t.e.contains(m) || m === a.e)) add('overlap', a.e, `на тексте ${nm(t.e)} ${Math.round(ix)}×${Math.round(iy)}`);
        }
      }
    }
    // ---- rows: the controls of one parent that stand side by side
    const par = new Map();
    for (const b of boxes) {
      if (b.e.matches('[type=color]') || cs(b.e).position === 'absolute') continue;
      const p = b.e.parentElement;
      if (!par.has(p)) par.set(p, []);
      par.get(p).push(b);
    }
    for (const [p, l] of par) {
      if (l.length < 2 || p.matches('td, th, .tgrid')) continue;
      l.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
      const rows = [];
      for (const b of l) {
        const w = rows.find(q => q.some(z => Math.min(z.r.bottom, b.r.bottom) - Math.max(z.r.top, b.r.top) > Math.min(z.r.height, b.r.height) * 0.5));
        if (w) w.push(b);
        else rows.push([b]);
      }
      for (const w of rows) {
        if (w.length < 2) continue;
        const hs = w.map(b => b.r.height),
          cy = w.map(b => (b.r.top + b.r.bottom) / 2);
        if (Math.max(...hs) - Math.min(...hs) > 1.5) add('row', p, `высоты ряда ${[...new Set(hs.map(Math.round))].join('/')}: ${w.slice(0, 4).map(b => nm(b.e).slice(0, 26)).join(', ')}`);
        else if (Math.max(...cy) - Math.min(...cy) > 1.5) add('row', p, `ряд не на одной линии (${Math.round(Math.max(...cy) - Math.min(...cy))}): ${w.slice(0, 4).map(b => nm(b.e).slice(0, 26)).join(', ')}`);
        w.sort((a, b) => a.r.left - b.r.left);
        const gaps = [...new Set(w.slice(1).map((b, i) => Math.round(b.r.left - w[i].r.right)))].filter(g => g > 0 && g <= 24 && Math.min(g % 4, 4 - (g % 4)) > 0 && g !== 2);
        if (gaps.length && p.matches('.btnrow, .win-foot, .win-acts, .colrow, .tbar, .win-form, .win-head')) add('space', p, `зазор ${gaps.join('/')} в ряду`);
      }
    }
    // ---- the grid «label — field» = 2 : 3 and the edges of the fields of one form
    const forms = new Map();
    for (const e of els) {
      if (e.tagName !== 'LABEL' || e.matches('.radio, .ck') || e.closest('table, .btnrow, .layrow, .colrow, .win-head, .win-foot, .tbar, .mep-row')) continue;
      const f = e.children.length === 1 && e.firstElementChild.matches('select, textarea, input:not([type=radio]):not([type=checkbox])') ? e.firstElementChild : null;
      if (!f || !root.matches('.modal')) continue;
      if (!forms.has(e.parentElement)) forms.set(e.parentElement, []);
      forms.get(e.parentElement).push({ e, f, l: e.getBoundingClientRect(), r: f.getBoundingClientRect(), long: e.classList.contains('long') });
    }
    for (const [p, l] of forms) {
      for (const x of l) {
        if (x.long) {
          if (x.r.width < x.l.width - 2) add('grid', x.e, `поле ${Math.round(x.r.width)} уже строки ${Math.round(x.l.width)}`);
        } else if (x.l.width >= 160 && x.r.top < x.l.top + 14 && x.r.left > x.l.left + 4) {
          const k = (x.r.left - x.l.left) / x.l.width;
          if (Math.abs(k - 0.4) > 0.06) add('grid', x.e, `подпись занимает ${Math.round(k * 100)} % строки (надо 40)`);
        }
      }
      const cols = {};
      l.forEach(x => (cols[Math.round(x.l.left)] = cols[Math.round(x.l.left)] || []).push(x));
      const ks = Object.keys(cols).map(Number).sort((a, b) => a - b);
      for (let i = 1; i < ks.length; i++) if (ks[i] - ks[i - 1] < 12) add('grid', p, `левые края строк ${ks[i - 1]} и ${ks[i]}`);
      for (const c of Object.values(cols)) {
        const rs = [...new Set(c.map(x => Math.round(x.r.right)))];
        if (rs.length > 1 && Math.max(...rs) - Math.min(...rs) > 1 && Math.max(...rs) - Math.min(...rs) < 24) add('grid', p, `правые края полей ${rs.join('/')}`);
      }
    }
    // ---- paddings and gaps: steps of the scale
    for (const e of els) {
      if (!e.matches('.win-head, .win-tabs, .win-body, .win-foot, .win-left, .win-right, .win-form, .btnrow, .colrow, .tbar, .sec, .pop, .win-menu, .mh, .btn, .chip')) continue;
      const c = cs(e);
      const bad = [];
      for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'columnGap', 'rowGap']) {
        const v = parseFloat(c[k]);
        if (v > 2 && Math.abs(v / 4 - Math.round(v / 4)) > 0.03 && v < 40) bad.push(`${k} ${Math.round(v * 10) / 10}`);
      }
      if (bad.length) add('space', e, bad.join(', '));
    }
  }
  return out;
  /** Is the control really on top at its own middle (not covered on purpose, for example by an open menu). */
  function hit(e, r) {
    const m = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!m && (m === e || e.contains(m) || m.contains(e));
  }
}
module.exports = { measureLayout };
