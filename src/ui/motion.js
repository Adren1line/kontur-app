/**
 * ui/motion.js
 *
 * Small movements of the frame (docs/UI-LAYOUT.md, «Движение и материал»): the caption plaque beside a button of the tool
 * column (it replaces the system `title` tip, which appears late and looks foreign) and the short flash of a pressed button on a
 * touch screen. Everything else (glass, the pill highlight, the circular reveal) is CSS or ui/reveal.js. The module owns no data.
 */
import { initHoverPill } from './hover-pill.js';
import { initPopReveal } from './reveal.js';

const TIP_SEL = '#tools .tool, #tools .wsbtn';
const FLASH_SEL =
  '#tools .tool, #sceneTools .tool, #dock button, #mbar button, #top button, #top .chip, #wsPlaque .wsbtn, #v3bar button';

/** Splits a caption «Name · command» into the name and the rest (the rest is shown as a small chip, as a shortcut in a menu). */
function splitTip(t) {
  const i = t.indexOf(' · ');
  return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 3)];
}

/**
 * Wires the caption plaque `#ktip` for the buttons of the tool column: a mouse or a pen shows it at once (no delay of the system tip),
 * to the right of the button; a touch shows nothing. While it shows, the button's `title` is moved to `data-tip` so that the system
 * tip does not appear on top, and it is put back when the pointer leaves.
 */
function initTips() {
  const tip = document.createElement('div');
  tip.id = 'ktip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  let cur = null;
  /** The button gets its `title` back. */
  const giveBack = () => {
    if (cur && cur.dataset.tip != null && !cur.hasAttribute('title')) cur.setAttribute('title', cur.dataset.tip);
    cur = null;
  };
  const hide = () => {
    tip.classList.remove('on');
    tip.hidden = true;
    giveBack();
  };
  document.addEventListener('pointerover', ev => {
    if (ev.pointerType === 'touch') return;
    const b = ev.target.closest && ev.target.closest(TIP_SEL);
    if (!b || b === cur) return;
    // from a button to the next one the plaque stays shown and only moves: it does not fade out and in again
    const text = b.getAttribute('title') || b.dataset.tip;
    if (!text) return hide();
    giveBack();
    b.dataset.tip = text;
    b.removeAttribute('title');
    cur = b;
    const [n, k] = splitTip(text);
    tip.textContent = '';
    const a = document.createElement('span');
    a.textContent = n;
    tip.appendChild(a);
    if (k) {
      const c = document.createElement('kbd');
      c.textContent = k;
      tip.appendChild(c);
    }
    tip.hidden = false;
    const r = b.getBoundingClientRect(),
      w = tip.offsetWidth,
      h = tip.offsetHeight;
    let x = r.right + 8;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - 8 - w);
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(Math.max(8, Math.min(window.innerHeight - h - 8, r.top + r.height / 2 - h / 2))) + 'px';
    tip.classList.add('on');
  });
  document.addEventListener('pointerout', ev => {
    const to = ev.relatedTarget;
    if (cur && !(to && (cur.contains(to) || (to.closest && to.closest(TIP_SEL))))) hide();
  });
  document.addEventListener('pointerdown', hide, true);
  window.addEventListener('blur', hide);
}

/** A press by a finger flashes the button for a moment (class `kflash`, CSS animation); there is no sticky hover on a touch screen. */
function initFlash() {
  document.addEventListener(
    'pointerdown',
    ev => {
      if (ev.pointerType !== 'touch') return;
      const b = ev.target.closest && ev.target.closest(FLASH_SEL);
      if (!b) return;
      b.classList.remove('kflash');
      void b.offsetWidth;
      b.classList.add('kflash');
      // a second press restarts the flash: the timer of the first one must not cut it
      clearTimeout(b.__flash);
      b.__flash = setTimeout(() => b.classList.remove('kflash'), 320);
    },
    true
  );
}

/**
 * While the field is being panned, zoomed or rotated (a pressed button on the stage, the wheel) the html element carries the class `k-busy`
 * (it goes 220 ms after the last movement). The CSS drops the blur under the tall right panel for that time: a blur over a canvas that is
 * redrawn at every frame is what costs the frame time, and at rest the panel is true glass.
 */
function initBusy() {
  const de = document.documentElement;
  let tm = 0,
    down = false;
  const on = () => {
    de.classList.add('k-busy');
    clearTimeout(tm);
    if (!down) tm = setTimeout(() => de.classList.remove('k-busy'), 220);
  };
  const st = document.getElementById('stage');
  if (!st) return;
  st.addEventListener('pointerdown', () => {
    down = true;
    on();
  });
  window.addEventListener('pointerup', () => {
    if (!down) return;
    down = false;
    on();
  });
  st.addEventListener('pointermove', ev => {
    if (down || ev.buttons) on();
  });
  st.addEventListener('wheel', on, { passive: true });
}

/** Starts the small movements of the frame (call once at start). */
export function initMotion() {
  if (document.getElementById('ktip')) return;
  initTips();
  initFlash();
  initPopReveal();
  initHoverPill();
  initBusy();
}
