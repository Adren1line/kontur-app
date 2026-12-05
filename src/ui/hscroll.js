/**
 * ui/hscroll.js
 *
 * Scrolling of strips that do not fit: the sheet tabs and the common tools of the bottom dock, the tool strip of a
 * phone, the tool column of the desk. A strip scrolls by the mouse wheel, by dragging with the mouse and by a finger
 * (native, `touch-action`); while there is something to scroll, the host gets the classes `can-l` / `can-r` (`can-u` /
 * `can-d` for a column), which the styles turn into edge shadows, and a horizontal strip gets two arrow buttons.
 * The module owns no data: it only reads the geometry of the scroller and sets scrollLeft / scrollTop.
 */
const DRAG_PX = 5;

/** The scroll state of an element on one axis: `{ pos, max }` (max is 0 when everything fits). */
function scrollState(el, axis = 'x') {
  if (!el) return { pos: 0, max: 0 };
  const x = axis === 'x';
  const max = Math.max(0, (x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight) - 1);
  return { pos: x ? el.scrollLeft : el.scrollTop, max };
}

/**
 * Makes a strip scrollable and marks its edges. `host` is the positioned element that gets the classes and the arrows;
 * `sel` finds the scroller inside `events` (a selector or a function; empty — `events` itself), `events` is the element
 * that listens to the wheel, the mouse and the scrolling (default: the host); `axis` is 'x' (default, with wheel, drag and
 * arrows), 'y' (a column: shadows only) or 'xy' (both). Returns `{ update }` for a forced re-read of the geometry. Call once per host.
 */
export function initHScroll(host, sel = '', axis = 'x', events = host) {
  if (!host || host.__hs) return host && host.__hs;
  const x = axis !== 'y';
  const y = axis !== 'x';
  const find = () => (typeof sel === 'function' ? sel() : sel ? events.querySelector(sel) : events);
  /** Adds the two arrow buttons (again, when the host was cleared and rebuilt by its owner). */
  const arrows = () => {
    if (host.querySelector(':scope > .hs-a')) return;
    for (const dir of [-1, 1]) {
      const a = document.createElement('button');
      a.type = 'button';
      a.className = 'hs-a ' + (dir < 0 ? 'l' : 'r');
      a.tabIndex = -1;
      a.textContent = dir < 0 ? '‹' : '›';
      a.title = dir < 0 ? 'Прокрутить влево' : 'Прокрутить вправо';
      a.setAttribute('aria-label', a.title);
      a.addEventListener('click', ev => {
        ev.stopPropagation();
        const sc = find();
        if (sc) sc.scrollBy({ left: dir * Math.max(80, sc.clientWidth * 0.7), behavior: 'smooth' });
      });
      host.appendChild(a);
    }
  };
  const mark = () => {
    const sc = find();
    if (x && typeof arrows === 'function') arrows();
    if (x) {
      const s = scrollState(sc, 'x');
      host.classList.toggle('can-l', s.pos > 1);
      host.classList.toggle('can-r', s.pos < s.max - 1);
    }
    if (y) {
      const s = scrollState(sc, 'y');
      host.classList.toggle('can-u', s.pos > 1);
      host.classList.toggle('can-d', s.pos < s.max - 1);
    }
  };
  const api = { update: mark };
  host.__hs = api;
  host.classList.add('hs-host');
  if (x) {
    arrows();
    // wheel: the vertical turn moves the strip sideways
    events.addEventListener(
      'wheel',
      ev => {
        const sc = find();
        if (!sc || ev.ctrlKey) return;
        const s = scrollState(sc);
        if (!s.max) return;
        const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
        if ((d < 0 && s.pos <= 0) || (d > 0 && s.pos >= s.max)) return;
        sc.scrollLeft += d;
        ev.preventDefault();
      },
      { passive: false }
    );
    // drag with the mouse (a finger scrolls natively); a drag swallows the click that ends it
    let st = null;
    events.addEventListener('pointerdown', ev => {
      if (ev.pointerType !== 'mouse' || ev.button !== 0 || ev.target.closest('.hs-a')) return;
      const sc = find();
      if (!sc || !scrollState(sc).max) return;
      st = { x: ev.clientX, left: sc.scrollLeft, on: false, sc };
    });
    events.addEventListener('pointermove', ev => {
      if (!st) return;
      const dx = ev.clientX - st.x;
      if (!st.on && Math.abs(dx) < DRAG_PX) return;
      if (!st.on) {
        st.on = true;
        host.classList.add('hs-drag');
        try {
          events.setPointerCapture(ev.pointerId);
        } catch (_) {}
      }
      st.sc.scrollLeft = st.left - dx;
    });
    const end = () => {
      if (!st) return;
      if (st.on) {
        const eat = ev => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        events.addEventListener('click', eat, { capture: true, once: true });
        setTimeout(() => events.removeEventListener('click', eat, true), 0);
      }
      host.classList.remove('hs-drag');
      st = null;
    };
    events.addEventListener('pointerup', end);
    events.addEventListener('pointercancel', end);
  }
  events.addEventListener('scroll', mark, true);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(mark).observe(events);
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(recs => {
      mark();
      // the shared highlight pill (ui/hover-pill.js) comes, goes and changes its class all the time: not a change of the strip
      const pillOnly = r =>
        r.type === 'attributes'
          ? r.target.classList.contains('k-pill') || r.target.classList.contains('k-pill-host')
          : [...r.addedNodes, ...r.removedNodes].every(n => n.classList && n.classList.contains('k-pill'));
      if (recs.every(r => r.target === host || r.target === events || pillOnly(r))) return;
      if (x) {
        // the open tab stays in view
        const sc = find();
        const on = sc && sc.querySelector('.on');
        if (on && sc.scrollWidth > sc.clientWidth) {
          const a = on.offsetLeft - sc.offsetLeft;
          if (a < sc.scrollLeft) sc.scrollLeft = Math.max(0, a - 8);
          else if (a + on.offsetWidth > sc.scrollLeft + sc.clientWidth)
            sc.scrollLeft = a + on.offsetWidth - sc.clientWidth + 8;
        }
      }
    }).observe(events, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  mark();
  return api;
}

/** Scale and brightness of the tool in the centre of the drum and at its edge (the CSS reads `--ds`, `--do` of every tool). */
const DRUM = { scaleMid: 1.3, scaleEdge: 0.72, opMid: 1, opEdge: 0.38 };

/**
 * The «drum» of the common tools on a phone: the row snaps (`scroll-snap`, CSS class `drum` of the host), the tool in the
 * middle is large and bright, the ones beside it get smaller and dimmer the farther they are from the middle. The scale and the
 * brightness are written as `--ds` / `--do` on each `.tool` in a requestAnimationFrame after every scroll (the CSS scales the icon, not
 * the button: the touch area keeps its size and a press on any visible tool works at once). Off a phone the class is removed
 * and the variables are cleared. `host` is the strip's host, `sel` finds the scroller inside it. Returns `{ update }`.
 */
export function initDrum(host, sel) {
  if (!host || host.__drum) return host && host.__drum;
  const sc = () => host.querySelector(sel);
  let raf = 0;
  const run = () => {
    raf = 0;
    const s = sc();
    const on = document.documentElement.dataset.form === 'phone';
    host.classList.toggle('drum', on);
    if (!s) return;
    const tools = s.querySelectorAll('.tool');
    if (!on) {
      tools.forEach(t => {
        t.style.removeProperty('--ds');
        t.style.removeProperty('--do');
      });
      return;
    }
    const sr = s.getBoundingClientRect();
    const mid = sr.left + sr.width / 2;
    const half = Math.max(1, sr.width / 2);
    tools.forEach(t => {
      const r = t.getBoundingClientRect();
      const d = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / half);
      const k = 1 - d; // linear falloff from the middle (1) to the edge (0)
      t.style.setProperty('--ds', (DRUM.scaleEdge + (DRUM.scaleMid - DRUM.scaleEdge) * k).toFixed(3));
      t.style.setProperty('--do', (DRUM.opEdge + (DRUM.opMid - DRUM.opEdge) * k).toFixed(3));
    });
  };
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(run);
  };
  host.__drum = { update: run };
  host.addEventListener('scroll', ask, true);
  window.addEventListener('resize', ask);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(ask).observe(host);
  if (typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(ask);
    mo.observe(sc() || host, { childList: true, subtree: true });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-form'] });
  }
  run();
  return host.__drum;
}
