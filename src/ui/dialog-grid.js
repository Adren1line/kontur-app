/**
 * ui/dialog-grid.js
 *
 * The grid of the rows «label — field» in the inner windows (docs/UI-LAYOUT.md, «Сетка диалогов»). The geometry is CSS only
 * (zzzzzz-ui-rules.css: the label and the field stand in a grid of 2 : 3, like the properties panel); this module does the one thing CSS
 * cannot — it measures the labels: a label that does not fit its column in two lines gets the class `long` and stands over its field on the
 * whole width (the same rule as `fitLongLabels` of the properties panel). The module owns no data.
 */
/** Selector of the rows of a window that the grid takes (the CSS takes the same ones: a label with one field). */
const DLG_ROW = '.modal.win label:not(.radio):not(.ck)';

/** Length of a label in characters above which a label is long when there is no layout to measure (a test without a screen). */
const LONG_CHARS = 28;

/** Width of a word in the type of an element, px (0 without a canvas). */
const wordW = el => {
  const g = (cutText.cv = cutText.cv || document.createElement('canvas').getContext('2d'));
  if (!g) return () => 0;
  const c = getComputedStyle(el);
  g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
  return w => g.measureText(w).width;
};
/**
 * Marks the long labels of the windows under `root`: the label text needs more than two lines in its column of the grid, or one of its words is wider
 * than the column (a word is never torn). A label
 * that is not a grid row (its own layout: a radio, a label in a table or a row of buttons) is left as it is.
 * @param {ParentNode} [root] where to look (default: the whole page)
 * @returns {number} how many labels are long now
 */
function fitDialogLabels(root = document) {
  let n = 0;
  for (const lb of root.querySelectorAll(DLG_ROW)) {
    if (getComputedStyle(lb).display !== 'grid') {
      lb.classList.remove('long');
      continue;
    }
    const tn = [...lb.childNodes].find(c => c.nodeType === 3 && c.textContent.trim());
    if (!tn) continue;
    let lines = 0;
    try {
      const rg = document.createRange();
      rg.selectNodeContents(tn);
      lines = new Set([...rg.getClientRects()].map(r => Math.round(r.top))).size;
    } catch (_) {}
    const wide = Math.max(0, ...tn.textContent.split(/\s+/).map(wordW(lb)));
    const col = parseFloat(getComputedStyle(lb).gridTemplateColumns) || 0;
    const long = lines > 0 ? lines > 2 || (col > 0 && wide > col + 1) : tn.textContent.trim().length > LONG_CHARS;
    // a label already stacked over its field cannot be measured by its column: the line count of the narrow column decides once, the class stays
    if (long !== lb.classList.contains('long')) lb.classList.toggle('long', long);
    if (long) n++;
  }
  return n;
}

/** Full text of a control or a line whose text does not fit it, or '' when all of it is seen. */
function cutText(e) {
  const c = getComputedStyle(e);
  const field = e.matches('select, input');
  if (!field)
    return c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1
      ? e.textContent.trim().replace(/\s+/g, ' ')
      : '';
  if (/^(checkbox|radio|range|color|file)$/.test(e.type)) return '';
  // neither a list nor a placeholder tells the width of its text: the text is measured
  const list = e.tagName === 'SELECT';
  const o = list ? e.options[e.selectedIndex] : null;
  const t = list ? (o ? o.text : '') : e.value || e.placeholder;
  const room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - (list ? 18 : 0); // 18 — the arrow of a list
  return t && wordW(e)(t) > room ? t : '';
}
/**
 * A text cut with «…» always has its whole text in the hint: the hint is set when the pointer or the focus comes to the control, before the
 * hint of the control itself (which stays on the next line). One rule for the lists, the fields and the lines of the whole program.
 */
function initCutHints() {
  const on = ev => {
    const e = ev.target;
    if (!e || e.nodeType !== 1 || !e.matches || e.closest('svg, canvas')) return;
    const own = e.dataset.cut !== undefined ? e.dataset.cut : e.getAttribute('title') || '';
    const t = cutText(e);
    if (t && !own.includes(t)) {
      e.dataset.cut = own;
      e.title = own ? `${t}\n${own}` : t;
    } else if (e.dataset.cut !== undefined) {
      if (own) e.title = own;
      else e.removeAttribute('title');
      delete e.dataset.cut;
    }
  };
  document.addEventListener('pointerover', on, { passive: true });
  document.addEventListener('focusin', on);
}

/** Wires the grid of the windows: the labels are measured when a window opens, changes its content or the window is resized. */
export function initDialogGrid() {
  if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') return;
  initCutHints();
  let raf = 0;
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(run);
  };
  const run = () => {
    raf = 0;
    document.querySelectorAll('.modal.win:not([hidden])').forEach(w => {
      // measure with every label in its column (without the class), then mark: the class stacks the label and changes the width it is measured in
      w.querySelectorAll('label.long').forEach(l => l.classList.remove('long'));
      fitDialogLabels(w);
    });
  };
  new MutationObserver(recs => {
    if (
      recs.some(r =>
        r.type === 'attributes'
          ? r.target.closest && r.target.closest('.modal.win') && r.attributeName === 'hidden'
          : [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches('.modal.win') || n.closest('.modal.win')))
      )
    )
      ask();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', ask);
}
