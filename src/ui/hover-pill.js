/**
 * ui/hover-pill.js
 *
 * One shared highlight pill per group of buttons (docs/UI-LAYOUT.md, «Движение и материал»): an absolutely positioned element that is
 * inside the group, under its buttons, and glides to the button under the mouse, changing its size on the way (transform, width and height
 * over `--t-pill` with a soft deceleration, so it trails the pointer a little). It appears when the pointer enters the group and fades when it
 * leaves. A button with its own steady fill (the active tool) simply lies over the pill. A touch does not use it (the CSS flash is used there).
 * The module owns no data: it reads the geometry of the buttons and writes the style of the pill.
 */
/**
 * The groups: `item` finds a button of the group from the event target, `host` is the container of the button that carries the pill
 * (a selector for `closest`; the pill scrolls with it). The tool column (a host per tool group), the rows of the bottom panel, the menu
 * bar, the sheet tabs and the items of the drop-down lists.
 */
const GROUPS = [
  { item: '#tools .tool', host: '.tgrid' },
  { item: '#sceneTools .tool', host: '.tgrid' },
  { item: '#mbar > button', host: '#mbar' },
  { item: '#tabs > button', host: '#tabs' },
  {
    item: ':is(#popmenu, #mbmenu, #wsmenu, #snapmenu, #filemenu, #ctxmenu, #flymenu, #issPop .pop, #lswPop, .hpop, .v3menu) > button',
    host: ':is(.pop, .hpop, .v3menu)'
  }
];

/** The pill of a host: found, or made and put first in the host (the owner of the host may have rebuilt its content). */
function pillOf(host) {
  let p = host.__pill;
  if (p && p.parentNode === host) return p;
  p = document.createElement('i');
  p.className = 'k-pill';
  p.setAttribute('aria-hidden', 'true');
  host.insertBefore(p, host.firstChild);
  host.__pill = p;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.classList.add('k-pill-host');
  return p;
}

/**
 * Moves the pill of `host` to `item`: the position and size relative to the host (with its scroll), animated unless the pill was hidden
 * (then it appears in place). Returns the pill.
 * @param {Element} host the container of the group
 * @param {Element} item the button to cover
 */
function pillTo(host, item) {
  const p = pillOf(host);
  const h = host.getBoundingClientRect(),
    r = item.getBoundingClientRect();
  const x = r.left - h.left - host.clientLeft + host.scrollLeft,
    y = r.top - h.top - host.clientTop + host.scrollTop;
  const fresh = !p.classList.contains('shown');
  if (fresh) p.classList.add('jump');
  p.style.width = Math.round(r.width) + 'px';
  p.style.height = Math.round(r.height) + 'px';
  p.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  if (fresh) {
    void p.offsetWidth;
    p.classList.remove('jump');
  }
  p.classList.add('shown');
  p.__item = item;
  return p;
}

/** Fades the pill of `host` (the pointer left the group). */
function pillOff(host) {
  if (host && host.__pill) host.__pill.classList.remove('shown');
}

/** Wires the shared pills to every group (once). Mouse and pen only. */
export function initHoverPill() {
  if (typeof document === 'undefined' || !document.addEventListener || document.__kPill) return;
  document.__kPill = true;
  let cur = null;
  const find = t => {
    if (!t || !t.closest) return null;
    for (const g of GROUPS) {
      const it = t.closest(g.item);
      if (!it) continue;
      const host = it.closest(g.host);
      if (host) return { it, host };
    }
    return null;
  };
  document.addEventListener('pointerover', ev => {
    if (ev.pointerType === 'touch') return;
    const f = find(ev.target);
    if (cur && (!f || f.host !== cur)) pillOff(cur);
    if (!f) {
      cur = null;
      return;
    }
    if (f.it.disabled) return;
    cur = f.host;
    pillTo(f.host, f.it);
  });
  document.addEventListener('pointerout', ev => {
    if (!cur || (ev.relatedTarget && cur.contains(ev.relatedTarget))) return;
    pillOff(cur);
    cur = null;
  });
}
