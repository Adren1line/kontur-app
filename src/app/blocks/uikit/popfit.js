/**
 * uikit/popfit.js
 *
 * One way to put a floating list (drop-down, menu, panel) on the screen so that it never leaves the window: it opens under the
 * anchor or above it (where there is more room), aligns to the left or right edge of the anchor, is clamped by the window sides
 * and gets max-height / max-width with its own scroll when it does not fit. Every `.pop`, `#popmenu`, `#mbmenu`, `#issPop`,
 * `#layersPop`, `.hpop` and the workspace menu go through it (docs/UI-LAYOUT.md, «Всплывающие списки»).
 */
/** Gap between a floating list and the window edge, px. */
const POP_EDGE = 8;

/**
 * Fits an already positioned (position: fixed) element into the window and returns its final box.
 * `anchor` is a rectangle {left, right, top, bottom} the list hangs on: when the list does not fit below it, it opens above;
 * with no anchor the list is only moved inside the window. `align` 'right' puts the right edge of the list on the anchor's right edge.
 */
export function fitPop(el, spec) {
  const o = spec || {};
  const E = POP_EDGE,
    vw = window.innerWidth,
    vh = window.innerHeight,
    gap = o.gap == null ? 6 : o.gap;
  el.hidden = false;
  el.style.position = 'fixed';
  el.style.boxSizing = 'border-box';
  el.style.maxWidth = Math.max(120, vw - 2 * E) + 'px';
  el.style.maxHeight = '';
  el.style.overflowY = 'auto';
  el.style.overflowX = el.style.overflowX || 'hidden';
  const w = Math.min(el.offsetWidth || 240, vw - 2 * E);
  // natural height: the content is measured with no limit, then limited
  el.style.maxHeight = vh * 4 + 'px';
  const hNat = el.scrollHeight || el.offsetHeight;
  const a = o.anchor;
  let left, top, room;
  if (a) {
    left = o.align === 'right' ? a.right - w : a.left;
    const below = vh - a.bottom - gap - E,
      above = a.top - gap - E;
    const up = hNat > below && above > below;
    room = up ? above : below;
    // a tiny room on both sides (landscape phone): the list takes the window and covers the anchor
    if (room < Math.min(hNat, 160)) {
      room = vh - 2 * E;
      top = E;
    } else {
      const h = Math.min(hNat, room);
      top = up ? a.top - gap - h : a.bottom + gap;
    }
  } else {
    left = o.x || 0;
    room = vh - 2 * E;
    top = o.y || 0;
  }
  const h = Math.min(hNat, room);
  el.style.maxHeight = Math.round(h) + 'px';
  left = Math.max(E, Math.min(left, vw - w - E));
  top = Math.max(E, Math.min(top, vh - h - E));
  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
  return { left, top, width: w, height: h };
}

/** Opens `el` under (or above) the element `anchor`; see fitPop. */
export function placeNear(el, anchor, align, gap) {
  return fitPop(el, { anchor: anchor.getBoundingClientRect(), align, gap });
}

