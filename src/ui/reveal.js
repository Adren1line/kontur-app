/**
 * ui/reveal.js
 *
 * The circular reveal of the side menus: a panel opens as a circle that grows from the button that called it
 * (`clip-path: circle(R at x y)`) and closes by the reverse shrink (docs/UI-LAYOUT.md, «Движение и материал»).
 * The module owns no state of the program: it animates the element it is given and calls back when the shrink is over.
 * Duration and easing are the CSS tokens `--t-reveal` and `--e-reveal` (one place: src/styles/zzzzz-motion.css).
 */
const FALLBACK_MS = 340;
const FALLBACK_EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

/** True when the user asked for no motion (`prefers-reduced-motion: reduce`). */
function reducedMotion() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

/** The length of the reveal in ms, from the CSS token `--t-reveal` (340 when the token is missing). */
function revealMs() {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--t-reveal').trim();
    const n = parseFloat(v);
    if (isFinite(n) && n > 0) return /ms$/.test(v) ? n : /s$/.test(v) ? n * 1000 : n;
  } catch (_) {}
  return FALLBACK_MS;
}

/** The easing of the reveal, from the CSS token `--e-reveal`. */
function revealEase() {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue('--e-reveal').trim() || FALLBACK_EASE;
  } catch (_) {
    return FALLBACK_EASE;
  }
}

/**
 * Animates `el` as a circle that grows (`opening`) or shrinks (not `opening`) around the centre of `anchor` (an element, a
 * rect or anything with getBoundingClientRect). The radius reaches the farthest corner, so the panel ends up whole and the
 * final state carries no clip-path. When the shrink is over, `done()` is called (it hides the panel). With reduced motion,
 * a hidden element or no Web Animations support nothing is animated and `done()` is called at once. `ms` — own length (the drop-down
 * lists use `--t-pop`). Returns the animation or null.
 */
export function revealCircle(el, anchor, opening, done, ms) {
  if (el && el.__rv) {
    try {
      el.__rv.cancel();
    } catch (_) {}
    el.__rv = null;
  }
  const end = () => {
    if (!opening && done) done();
  };
  if (!el || !el.animate || reducedMotion()) return (end(), null);
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return (end(), null);
  const a = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
  const cx = a && a.width != null ? a.left + a.width / 2 : r.left + r.width / 2;
  const cy = a && a.height != null ? a.top + a.height / 2 : r.top + r.height / 2;
  const x = Math.round(cx - r.left),
    y = Math.round(cy - r.top);
  const R = Math.ceil(Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y))) + 2;
  const c0 = `circle(0px at ${x}px ${y}px)`,
    c1 = `circle(${R}px at ${x}px ${y}px)`;
  const an = el.animate(opening ? [{ clipPath: c0 }, { clipPath: c1 }] : [{ clipPath: c1 }, { clipPath: c0 }], {
    duration: ms || revealMs(),
    easing: revealEase(),
    fill: opening ? 'none' : 'forwards'
  });
  el.__rv = an;
  an.onfinish = () => {
    el.__rv = null;
    if (!opening) {
      done && done();
      try {
        an.cancel();
      } catch (_) {}
    }
  };
  return an;
}

/** The length of the reveal of a drop-down list in ms (`--t-pop`, 280 by default). */
export function popMs() {
  try {
    const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-pop'));
    if (isFinite(n) && n > 0) return n;
  } catch (_) {}
  return 280;
}

/** Class of an element that holds an open menu in its stacking context: it is lifted to the layer `--z-menu` (above the side panels). */
const UP = 'k-menu-up';

/** The layer of the menus (CSS token `--z-menu`, 65 when it is missing). */
function menuZ() {
  try {
    const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z-menu'));
    if (isFinite(n)) return n;
  } catch (_) {}
  return 65;
}

/** Does the element start its own stacking context that a menu inside cannot leave (a layer number, a transform, a filter, a glass blur)? */
function holdsLayer(a) {
  const c = getComputedStyle(a);
  if (c.position === 'static') {
    const p = a.parentElement && getComputedStyle(a.parentElement).display;
    return c.zIndex !== 'auto' && /flex|grid/.test(p || '');
  }
  if (c.zIndex !== 'auto') return true;
  const bf = c.backdropFilter || c.webkitBackdropFilter || 'none';
  return c.transform !== 'none' || c.filter !== 'none' || bf !== 'none' || parseFloat(c.opacity) < 1;
}

/**
 * Lifts an open menu above the panels. A menu lives inside the bar that owns it, and the bar is one layer of the page (`#v3bar` 24,
 * the side panel 28 …): the menu's own z-index only orders it inside the bar. So every ancestor that holds such a layer and lies below
 * `--z-menu` gets the class `k-menu-up` (z-index: var(--z-menu)) while the menu is open. Order of layers (docs/NAVIGATION.md):
 * the field and floating bars 23–26, panels 28–50, the buttons of panels 34, windows 40 / 62, **menus --z-menu 65**, the lists in windows and the menu bar 80,
 * a tooltip 95, the palette 2000.
 * @param {HTMLElement} el an open menu
 */
function menuLift(el) {
  const z = menuZ();
  el.__up = el.__up || [];
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    if (el.__up.includes(a) || !holdsLayer(a)) continue;
    const n = parseFloat(getComputedStyle(a).zIndex);
    if (isFinite(n) && n >= z) continue;
    a.__upN = (a.__upN || 0) + 1;
    a.classList.add(UP);
    el.__up.push(a);
  }
}

/** Takes the lift back when the menu is closed (an ancestor keeps it while another open menu needs it). @param {HTMLElement} el the menu */
function menuDrop(el) {
  for (const a of el.__up || []) {
    a.__upN = Math.max(0, (a.__upN || 1) - 1);
    if (!a.__upN) a.classList.remove(UP);
  }
  el.__up = [];
  el.style.translate = '';
  if (el.__fitMh) {
    el.style.maxHeight = '';
    el.style.overflowY = '';
    el.__fitMh = false;
  }
}

/**
 * Keeps an open menu inside the free part of the window: not past the edge, not over a side panel that stands beside the field
 * (the right `#side` or a left one) and not past the foot of the screen: when it does not fit on its side it is shifted to where there
 * is room (CSS `translate`, so the place the page gave it stays the base); a menu taller than the free height gets `max-height` and
 * scrolls inside. A menu opened inside the panel itself is left where it is. A menu in the sheet of the bar over the field on a phone
 * (`#v3bar.fbopen`, the menu stands in the flow under its button) is limited to the height of the card and the card is scrolled so that
 * the whole menu is in view; the card never lets it past its own edge.
 * @param {HTMLElement} el an open menu
 */
export function menuFit(el) {
  el.style.translate = '';
  if (el.__fitMh) {
    el.style.maxHeight = '';
    el.style.overflowY = '';
    el.__fitMh = false;
  }
  const r = el.getBoundingClientRect();
  if (r.width < 2) return;
  const card = el.closest('#v3bar.fbopen');
  if (card && getComputedStyle(el).position === 'static') return fitInCard(el, card);
  // the left edge has no margin: a list that the page put 4 px from the edge inside the left block stays inside the block (test 912)
  let L = 0,
    R = window.innerWidth - 8;
  const T = 8,
    B = window.innerHeight - 8;
  const sd = document.getElementById('side');
  if (sd && !sd.contains(el)) {
    const c = getComputedStyle(sd),
      s = sd.getBoundingClientRect();
    if (
      c.visibility !== 'hidden' &&
      c.display !== 'none' &&
      s.width > 40 &&
      s.width < window.innerWidth * 0.7 &&
      s.height > window.innerHeight * 0.4 &&
      s.right > 0 &&
      s.left < window.innerWidth
    ) {
      if (s.left > window.innerWidth / 2) {
        if (r.left < s.left) R = Math.min(R, s.left - 8);
      } else if (r.right > s.right) L = Math.max(L, s.right + 8);
    }
  }
  let dx = 0,
    dy = 0;
  if (r.right > R) dx = R - r.right;
  if (r.left + dx < L) dx = L - r.left;
  if (r.bottom > B) dy = Math.max(T - r.top, B - r.bottom);
  if (r.top + dy < T) dy = T - r.top;
  if (r.height > B - T && !el.style.maxHeight) {
    el.style.maxHeight = B - T + 'px';
    el.style.overflowY = 'auto';
    el.__fitMh = true;
  }
  if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) el.style.translate = Math.round(dx) + 'px ' + Math.round(dy) + 'px';
}

/**
 * A menu in the flow of the phone sheet: its height is limited to what the card shows below its button (it scrolls inside), and the card
 * is scrolled so that the menu lies in the visible part of the card.
 * @param {HTMLElement} el the open menu
 * @param {HTMLElement} card the sheet (`#v3bar.fbopen`)
 */
function fitInCard(el, card) {
  const room = Math.max(160, card.clientHeight - 2 * 44 - 12);
  el.style.maxHeight = room + 'px';
  el.style.overflowY = 'auto';
  el.__fitMh = true;
  const scrollTo = () => {
    const c = card.getBoundingClientRect(),
      r = el.getBoundingClientRect();
    if (r.bottom > c.bottom - 6) card.scrollTop += r.bottom - c.bottom + 6;
    else if (r.top < c.top + 6) card.scrollTop -= c.top + 6 - r.top;
  };
  scrollTo();
  // the neighbour menu that was open shrinks after this one opened and moves it: look once more when it is gone
  clearTimeout(el.__fitT);
  el.__fitT = setTimeout(() => {
    if (!el.hidden && el.getBoundingClientRect().width > 2) scrollTo();
  }, 450);
}

/** The last press (a pointer or the right button): where the next list that opens grows from. */
const press = { t: 0, x: 0, y: 0, el: null };

/** The rect a list grows from: the button that was pressed a moment ago, else the point of the press, else null (the caller uses the list's corner). */
function pressAnchor() {
  if (performance.now() - press.t > 1200) return null;
  const b = press.el && press.el.closest && press.el.closest('button, .chip, [data-mi], .wsbtn, .v3g, a');
  if (b && document.body.contains(b)) {
    const r = b.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return { left: press.x, top: press.y, width: 0, height: 0 };
}

/**
 * Makes a drop-down list open and close as the circular reveal (docs/UI-LAYOUT.md, «Движение и материал») without changing the code that
 * shows it: the `hidden` property of this element is replaced by one that, set to false, shows the list and grows a circle from the button
 * pressed a moment ago (from the point of the click for a context menu), and, set to true, shrinks the circle and sets the attribute only
 * at the end. The getter answers `true` at once while the list shrinks, so the callers see it closed; a list shrinking takes no pointer
 * (class `rv-closing`) and opening it again at once cancels the shrink. With reduced motion or no animation support nothing changes.
 */
function popReveal(el) {
  if (!el || el.__popRv || !el.animate || typeof HTMLElement === 'undefined') return;
  const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
  if (!d || !d.get || !d.set) return;
  el.__popRv = true;
  const finishHide = () => {
    el.__closing = false;
    el.classList.remove('rv-closing');
    d.set.call(el, true);
    menuDrop(el);
  };
  Object.defineProperty(el, 'hidden', {
    configurable: true,
    get() {
      return el.__closing ? true : d.get.call(el);
    },
    set(v) {
      if (v) {
        if (el.__closing || d.get.call(el)) return;
        if (reducedMotion()) return (d.set.call(el, true), menuDrop(el));
        el.__closing = true;
        el.classList.add('rv-closing');
        revealCircle(el, el.__rvA, false, () => el.__closing && finishHide(), popMs());
        return;
      }
      const steady = !d.get.call(el) && !el.__closing && !el.__rv;
      if (el.__closing) {
        el.__closing = false;
        el.classList.remove('rv-closing');
        if (el.__rv) el.__rv.cancel();
        el.__rv = null;
      }
      d.set.call(el, false);
      if (steady) return;
      queueMicrotask(() => {
        if (d.get.call(el) || el.__closing) return;
        menuLift(el);
        menuFit(el);
        const r = el.getBoundingClientRect();
        el.__rvA = pressAnchor() || { left: r.left, top: r.top, width: 0, height: 0 };
        revealCircle(el, el.__rvA, true, null, popMs());
      });
    }
  });
}

/** Wires the reveal into every drop-down list of the page (the lists that exist and the ones added later) and tracks the presses. */
export function initPopReveal() {
  if (typeof HTMLElement === 'undefined' || !document.body || !document.addEventListener) return;
  const SEL = '.pop:not(#mbmenu), .hpop, .v3menu, #lswPop';
  const take = n => {
    if (n.nodeType !== 1) return;
    if (n.matches && n.matches(SEL)) popReveal(n);
    if (n.querySelectorAll) n.querySelectorAll(SEL).forEach(popReveal);
  };
  const note = ev => {
    press.t = performance.now();
    press.x = ev.clientX;
    press.y = ev.clientY;
    press.el = ev.target;
  };
  document.addEventListener('pointerdown', note, true);
  document.addEventListener('contextmenu', note, true);
  take(document.body);
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(recs => recs.forEach(r => r.addedNodes.forEach(take))).observe(document.body, {
      childList: true,
      subtree: true
    });
}

/**
 * Changes the state of a box (`change()` toggles the classes) and animates its size from the old to the new one while its content
 * fades in (the bottom panel unfolds and folds, docs/UI-LAYOUT.md). The box is positioned by its edge, so it grows from it and the field
 * does not move. With reduced motion, no animation support or an unchanged size `change()` just runs.
 */
export function morphBox(el, change, ms) {
  if (!el || !el.animate || reducedMotion()) return change();
  const a = el.getBoundingClientRect();
  change();
  const b = el.getBoundingClientRect();
  if (a.width < 2 || (Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1)) return;
  if (el.__mb) el.__mb.forEach(x => x.cancel());
  const dur = ms || popMs();
  const ease = revealEase();
  el.style.overflow = 'hidden';
  const box = el.animate(
    [
      { width: a.width + 'px', height: a.height + 'px' },
      { width: b.width + 'px', height: b.height + 'px' }
    ],
    { duration: dur, easing: ease }
  );
  const kids = [...el.children].map(k =>
    k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: 'ease-out' })
  );
  el.__mb = [box, ...kids];
  box.onfinish = box.oncancel = () => {
    el.style.overflow = '';
    el.__mb = null;
  };
}
