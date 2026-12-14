/**
 * uikit/progress.js
 *
 * The one indicator of heavy operations (import, the 3D rebuild, sets of drawings and albums, export) and the end of the
 * start-up screen: the mark of the program (the layers of the loader `#kload` in index.html, cloned; they move on the
 * compositor — only transform and opacity, so the mark and the stripe go on while the operation holds the main thread), the name of the operation,
 * a bar (the share when it is known, a running stripe when not) and «Отмена» where the operation can be stopped. The window
 * `#busy` is shown only when the operation lasts longer than PROG_DELAY ms, so quick operations never flash it.
 */
import { $ } from '../../core/env.js';
import { log } from './messages.js';

/** Delay before the indicator appears, ms: an operation that ends sooner shows nothing. */
const PROG_DELAY = 300;
/** The state of the indicator: the open operations (the last one is shown), the timer of the delay, shown or not; `log` — the history of what was shown (tests). */
export const progressState = { jobs: [], timer: null, shown: false, log: [] };

/**
 * Starts an operation of the indicator: `title` — its name; `o.cancel` — a function that stops it (adds the «Отмена» button,
 * `o.cancelText` — its own caption), `o.passive` — a small plate at the bottom that does not cover the page and does not take
 * the input (the 3D rebuild), `o.delay` — the delay instead of PROG_DELAY. Returns the operation: `step(share 0…1 | null, label)`,
 * `title(text)`, `done()`.
 */
export function progressStart(title, o = {}) {
  const P = progressState;
  const job = {
    name: String(title || ''),
    frac: null,
    label: '',
    cancel: o.cancel || null,
    cancelText: o.cancelText || 'Отмена',
    passive: !!o.passive,
    open: true
  };
  job.step = (f, label) => progressStep(job, f, label);
  job.title = t => {
    job.name = String(t || '');
    progressPaint();
    return job;
  };
  job.done = () => progressDone(job);
  P.jobs.push(job);
  if (P.shown) progressPaint();
  else if (!P.timer) P.timer = setTimeout(progressShow, o.delay != null ? o.delay : PROG_DELAY);
  return job;
}
/** Moves the bar of an operation: `f` — the share done (0…1), null — unknown (a running stripe); `label` — the line under the name. */
function progressStep(job, f, label) {
  if (!job || !job.open) return job;
  job.frac = f == null || !isFinite(f) ? null : Math.max(0, Math.min(1, +f));
  if (label != null) job.label = String(label);
  progressPaint();
  return job;
}
/** Ends an operation; the indicator goes away when no operation is left (at once, without a fade). */
function progressDone(job) {
  const P = progressState;
  if (job) job.open = false;
  P.jobs = P.jobs.filter(j => j.open);
  if (P.jobs.length) return progressPaint();
  clearTimeout(P.timer);
  P.timer = null;
  P.shown = false;
  const el = $('#busy');
  if (el) {
    el.hidden = true;
    el.classList && el.classList.remove('kp-passive');
  }
}
/** Shows the window after the delay, when an operation is still open. */
function progressShow() {
  const P = progressState;
  P.timer = null;
  if (!P.jobs.length) return;
  P.shown = true;
  progressPaint();
}
/** The mark of the program in the window: a copy of the mark of the start-up screen (one drawing of the mark in the page). */
function progressMark(box) {
  if (!box || box.firstChild) return;
  const src = $('#kload .kl-mark');
  if (src && src.cloneNode) box.appendChild(src.cloneNode(true));
}
/** Draws the window from the last open operation: the name, the line, the bar, the «Отмена» button. */
function progressPaint() {
  const P = progressState;
  if (!P.shown || !P.jobs.length) return;
  const job = P.jobs[P.jobs.length - 1],
    el = $('#busy');
  if (!el) return;
  el.hidden = false;
  if (el.classList) el.classList.toggle('kp-passive', job.passive);
  progressMark(el.querySelector('.kp-mark'));
  const t = $('#busytxt');
  if (t) t.textContent = job.name;
  const sub = el.querySelector('.kp-sub');
  if (sub) sub.textContent = job.label || (job.frac != null ? Math.round(job.frac * 100) + ' %' : '');
  const bar = el.querySelector('.kp-bar');
  if (bar) {
    bar.classList.toggle('kp-ind', job.frac == null);
    const i = bar.firstElementChild;
    // the share as scaleX of the whole stripe (a layer of the compositor), not its width (layout and paint on every step)
    if (i) i.style.transform = job.frac == null ? '' : `scaleX(${job.frac.toFixed(3)})`;
    if (job.frac == null) bar.removeAttribute('aria-valuenow');
    else bar.setAttribute('aria-valuenow', String(Math.round(job.frac * 100)));
  }
  let b = $('#busyCancel');
  if (job.cancel) {
    if (!b) {
      b = document.createElement('button');
      b.id = 'busyCancel';
      b.className = 'btn';
      el.querySelector('.busybox').appendChild(b);
    }
    b.textContent = job.cancelText;
    b.hidden = false;
    b.onclick = job.cancel;
  } else if (b) b.hidden = true;
  const L = P.log;
  const last = L[L.length - 1];
  if (!last || last.name !== job.name || last.frac !== job.frac) {
    L.push({ name: job.name, frac: job.frac });
    if (L.length > 200) L.shift();
  }
}
/**
 * Lets the page breathe between the steps of a long operation: when the indicator is on screen — after the next frame
 * (the bar really moves; the timer is the fallback for a hidden tab), otherwise at once after the queue (setTimeout 0).
 */
export function progressYield() {
  return new Promise(res => {
    if (!progressState.shown || typeof requestAnimationFrame !== 'function') return void setTimeout(res, 0);
    let ok = false;
    const go = () => {
      if (!ok) {
        ok = true;
        res();
      }
    };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 100);
  });
}
/**
 * Runs an async operation under the indicator: `fn(job)` gets the operation (`job.step(share, label)`); the indicator goes
 * away at the end, also on an error — then the message «<title>: ошибка — …» goes to the command line and the result is
 * undefined (`o.rethrow` — the error is thrown on). Options as in progressStart.
 */
export async function withProgress(title, fn, o = {}) {
  const job = progressStart(title, o);
  try {
    return await fn(job);
  } catch (err) {
    console.error(err);
    log(`${title}: ошибка — ${(err && err.message) || err}`, true);
    if (o.rethrow) throw err;
    return undefined;
  } finally {
    job.done();
  }
}
/**
 * Ends the start-up screen `#kload` (index.html): the program is ready — after the first frame of the plan, or before a
 * screen of the start that asks the user (the password of the vault, the recovery after a failed start). It fades out
 * (`kl-out`, it takes no input from that moment) and is hidden; its mark stays in the page as the mark of the indicator.
 */
export function loaderDone() {
  const el = $('#kload');
  const root = document.documentElement;
  if (root && root.setAttribute) root.setAttribute('data-kready', '1');
  if (!el || el.hidden || (el.classList && el.classList.contains('kl-out'))) return;
  if (el.classList) el.classList.add('kl-out');
  el.setAttribute && el.setAttribute('aria-busy', 'false');
  setTimeout(() => {
    el.hidden = true;
  }, 320);
}
