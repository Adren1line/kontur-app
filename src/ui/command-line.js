/**
 * ui/command-line.js
 *
 * Command line: log, prompt, input parsing, history.
 */
import {
  commandsState,
  deliverPoint,
  endCmd,
  finishIf,
  getBase,
  lastCmd,
  resolveCmd,
  startCmd,
  wantsPoint
} from '../blocks/commands/index.js';
import { DYN } from '../blocks/drafting/index.js';
import { esc, escNum, log } from '../blocks/uikit/index.js';
import { cur, dirty, fromFrame, viewAng } from '../blocks/view2d/index.js';
import { OSN, OVR, uiHooks } from '../core/document.js';
import { $, D2R, cin } from '../core/env.js';
import { P, add, mul, nrm, polar, sub } from '../core/geom.js';
import { COORD_MAX, numSane, ptSane } from '../core/sanity.js';
import { LASTRUN } from './tool-groups.js';

/* A colour read from a project file: only #hex is allowed, anything else gets the fallback. */
/* A thumbnail read from a catalogue file: only a PNG/JPEG/WebP data URL is allowed. */
export const safeThumb = t =>
  typeof t === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t) ? t : '';
export function promptText() {
  if (!commandsState.cmd) return 'Команда:';
  if (commandsState.tmp && commandsState.tmp.k === 'from')
    return !commandsState.tmp.base ? 'От — базовая точка:' : 'Смещение от базовой точки (например @300,0):';
  if (commandsState.tmp && commandsState.tmp.k === 'm2p')
    return commandsState.tmp.pts.length ? 'Вторая точка для середины:' : 'Первая точка для середины:';
  return commandsState.cmd.prompt();
}
/**
 * The bar of the running command over the drawing (cmd.bar()) — modes like fill / contour and the Options Bar of the
 * wall command. Items: a button { n, on, a(), t }; a list { n, sel: [[value, label]], v, a(value), t }; a check box
 * { n, chk: true, on, a(checked), t }; a number { n, num: true, v, a(number), t }; a divider { sep: true }.
 * The bar is redrawn only when its content changed and never while one of its fields has the focus.
 */
function renderCmdBar() {
  if (typeof document === 'undefined' || !document.createElement || typeof document.getElementById !== 'function')
    return;
  let bar = document.getElementById('cmdBar');
  const items = commandsState.cmd && commandsState.cmd.bar ? commandsState.cmd.bar() : null;
  if (!items || !items.length) {
    if (bar) bar.hidden = true;
    return;
  }
  const its = () => (commandsState.cmd && commandsState.cmd.bar ? commandsState.cmd.bar() : []);
  const done = () => {
    refreshPrompt();
    dirty();
    cin.focus({ preventScroll: true });
  };
  if (!bar) {
    const host = document.getElementById('pw') || document.body;
    if (!host || !host.appendChild) return;
    bar = document.createElement('div');
    bar.id = 'cmdBar';
    bar.className = 'seg';
    host.appendChild(bar);
    bar.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      const x = b && its()[+b.dataset.i];
      if (x && x.a) {
        x.a();
        done();
      }
    });
    bar.addEventListener('change', ev => {
      const el = ev.target.closest('[data-i]');
      const x = el && its()[+el.dataset.i];
      if (!x || !x.a) return;
      if (x.chk) x.a(!!el.checked);
      else if (x.num) {
        const v = parseNum(el.value);
        if (v != null) x.a(v);
      } else if (x.sel) x.a(el.value);
      done();
    });
    bar.addEventListener('keydown', ev => {
      // Enter in a number field applies it and gives the keys back to the drawing; Esc leaves the field
      if (ev.key === 'Enter' || ev.key === 'Escape') {
        ev.stopPropagation();
        ev.preventDefault();
        if (ev.key === 'Enter') ev.target.dispatchEvent(new Event('change', { bubbles: true }));
        cin.focus({ preventScroll: true });
      } else ev.stopPropagation();
    });
  }
  bar.hidden = false;
  const html = items
    .map((x, i) => {
      const tt = x.t || '';
      if (x.sep) return '<span class="cbsep"></span>';
      if (x.sel)
        return `<label class="cbf" title="${esc(tt)}">${esc(x.n)}<select data-i="${escNum(i)}">${x.sel.map(([v, l]) => `<option value="${esc(v)}" ${v === x.v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      if (x.chk)
        return `<label class="cbf" title="${esc(tt)}"><input type="checkbox" data-i="${escNum(i)}" ${x.on ? 'checked' : ''}>${esc(x.n)}</label>`;
      if (x.num)
        return `<label class="cbf" title="${esc(tt)}">${esc(x.n)}<input type="text" inputmode="decimal" size="5" data-i="${escNum(i)}" value="${esc(String(x.v))}"></label>`;
      return `<button data-i="${escNum(i)}" class="${x.on ? 'on' : ''}" title="${esc(tt)}">${esc(x.n)}</button>`;
    })
    .join('');
  const ae = document.activeElement;
  if (ae && bar.contains && bar.contains(ae) && ae.tagName !== 'BUTTON') return;
  if (bar._html !== html) {
    bar._html = html;
    bar.innerHTML = html;
  }
}
export function refreshPrompt() {
  renderCmdBar();
  // a running command keeps the command line on screen even when the bottom dock is collapsed
  if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList)
    document.documentElement.classList.toggle('cmdon', !!commandsState.cmd);
  const t = promptText();
  $('#prompt').innerHTML =
    (commandsState.ovr ? `<span class="ovr">[${OSN[commandsState.ovr]}]</span> ` : '') +
    esc(t).replace(
      /\[([^\]]+)\]/g,
      (_, o) =>
        '[' +
        o
          .split('/')
          .map(w => `<span class="opt" data-o="${w}">${w}</span>`)
          .join('/') +
        ']'
    );
}
const normIn = s => s.trim().replace(/"/g, '@').replace(/б/g, ',').replace(/Б/g, '<').replace(/ю/g, '.');
export function parseNum(s) {
  s = normIn(s);
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const v = parseFloat(s);
  if (!numSane(v)) {
    log(`Число за пределами допустимого (не больше ${COORD_MAX / 1e6} км, 1e7 мм): «${s.slice(0, 24)}»`, true);
    return null;
  }
  return v;
}
/** Parses a point typed in the command line; a point beyond ±10 km (or not a finite number) is refused with a message. */
function parsePoint(s, base) {
  const p = parsePoint0(s, base);
  if (p && !ptSane(p)) {
    log('Координаты за пределами допустимого: не больше 10 км (1e7 мм) от начала координат', true);
    return null;
  }
  return p;
}
/** Parses a point typed in the command line («x,y», «@dx,dy», «@длина<угол») without the range check. */
function parsePoint0(s, base) {
  s = normIn(s);
  let rel = false;
  if (s[0] === '@') {
    rel = true;
    s = s.slice(1);
  }
  let m;
  if ((m = s.match(/^(-?\d*\.?\d+)\s*<\s*(-?\d*\.?\d+)$/))) {
    const o = rel && base ? base : P(0, 0);
    // a relative angle is counted from the horizontal of the screen
    return polar(o, +m[2] * D2R - (rel && base ? viewAng() : 0), +m[1]);
  }
  if ((m = s.match(/^(-?\d*\.?\d+)\s*[,;]\s*(-?\d*\.?\d+)$/))) {
    const p = P(+m[1], +m[2]);
    return rel && base ? add(base, fromFrame(p)) : p;
  }
  if (rel && s === '' && base) return base;
  return null;
}
export function applyOverride(k) {
  if (k === 'from') {
    commandsState.tmp = { k: 'from' };
    log('<От>');
  } else if (k === 'm2p') {
    commandsState.tmp = { k: 'm2p', pts: [] };
    log('<Середина между 2 точками>');
  } else if (k === 'none') {
    commandsState.ovr = null;
    log('<Привязка отключена для точки>');
  } else {
    commandsState.ovr = k;
    log(`<${OSN[k]}>`);
  }
  refreshPrompt();
  dirty();
}
export const recall = [];
/** Mutable state of this module that other modules read or change. */
export const commandLineState = {
  recallI: -1
};
export function submit() {
  const raw = cin.value;
  cin.value = '';
  const s = raw.trim();
  if (s) {
    recall.push(s);
    commandLineState.recallI = -1;
  }
  if (!commandsState.cmd) {
    if (!s) {
      if (LASTRUN) LASTRUN();
      else if (lastCmd) startCmd(lastCmd);
      return;
    }
    const n = resolveCmd(s);
    if (n) startCmd(n);
    else log(`Неизвестная команда «${s}». Например: L, PL, REC, C, A, DIM, T, M, CO, RO, E, СТЕНА, ДВЕРЬ, ОКНО`, true);
    return;
  }
  if (commandsState.cmd.grip && !s) {
    endCmd();
    return;
  }
  if (s) log(promptText() + ' ' + s);
  if (!s) {
    if (commandsState.tmp) {
      commandsState.tmp = null;
      refreshPrompt();
      return;
    }
    return finishIf(commandsState.cmd.onEnter ? commandsState.cmd.onEnter() : 'end');
  }
  if (wantsPoint() && !(commandsState.cmd.allowSpace && commandsState.cmd.allowSpace())) {
    const low = s.toLowerCase();
    // «нет» answers a yes/no question of the command before it means «no snap for this point»
    if (OVR.none && OVR.none.includes(low) && commandsState.cmd.onInput) {
      const r = commandsState.cmd.onInput(s);
      if (r) return finishIf(r);
    }
    if (['от', 'from', 'fro'].includes(low)) return applyOverride('from');
    if (['м2т', 'm2p', 'mtp', 'сер2'].includes(low)) return applyOverride('m2p');
    for (const [k, ws] of Object.entries(OVR)) if (ws.includes(low)) return applyOverride(k);
  }
  if (commandsState.cmd.onInput) {
    const r = commandsState.cmd.onInput(s);
    if (r) return finishIf(r);
  }
  if (commandsState.cmd.selecting || commandsState.cmd.pan) {
    log('Сначала выберите объекты мышью и нажмите Enter', true);
    return;
  }
  const v = parseNum(s);
  const b = getBase();
  if (v !== null) {
    if (commandsState.cmd.onValue && commandsState.cmd.hasValue && commandsState.cmd.hasValue())
      return finishIf(commandsState.cmd.onValue(v));
    if (b && commandsState.cmd.onPoint && DYN.len != null) {
      const L = DYN.len;
      DYN.len = null;
      return deliverPoint(polar(b, v * D2R - viewAng(), L));
    }
    if (b && commandsState.cmd.onPoint) {
      const dir = nrm(sub(cur.r.p, b));
      return deliverPoint(add(b, mul(dir, v)));
    }
  }
  const p = parsePoint(s, b);
  if (p && commandsState.cmd.onPoint) return deliverPoint(p);
  log('Ожидается точка (x,y · @dx,dy · @длина<угол), число или параметр', true);
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initCommandLine() {
  $('#prompt').addEventListener('click', e => {
    const o = e.target.closest('.opt');
    if (o) {
      cin.value = o.dataset.o;
      submit();
      cin.focus();
    }
  });
}

uiHooks.log = log;
/**
 * The command line of a phone is not on the screen: it opens as a dialog («Командная строка…» of the burger and of «⋮», the ⌨ of the bottom
 * panel). The same element (#cmdline: input, prompts, history, hints) is shown over a backdrop with a header and ✕; Esc, ✕ and the backdrop
 * close it; Enter closes it when the command started needs a click on the plan. `html.cmddlg` marks the open state.
 * @param {boolean} open true — open and focus the input, false — close
 */
export function cmdDialog(open) {
  const de = document.documentElement;
  if (!de || !de.classList) return;
  de.classList.toggle('cmddlg', !!open);
  if (open) {
    const cin = $('#cin');
    if (cin) setTimeout(() => HTMLElement.prototype.focus.call(cin), 30);
  } else {
    const cin = $('#cin');
    if (cin && document.activeElement === cin) cin.blur();
  }
}
/** Builds the header (title, ✕) and the backdrop of the command-line dialog; shown by the CSS of the phone only. */
export function initCmdDialog() {
  const cl = $('#cmdline');
  if (!cl || $('#cmdHead')) return;
  const h = document.createElement('div');
  h.id = 'cmdHead';
  h.innerHTML = '<b>Командная строка</b><button type="button" id="cmdHeadX" aria-label="Закрыть">✕</button>';
  cl.insertBefore(h, cl.firstChild);
  h.querySelector('button').onclick = () => cmdDialog(false);
  const sh = document.createElement('div');
  sh.id = 'cmdShade';
  document.body.appendChild(sh);
  sh.addEventListener('pointerdown', ev => {
    ev.preventDefault();
    cmdDialog(false);
  });
  document.addEventListener(
    'keydown',
    ev => {
      const de = document.documentElement;
      if (!de.classList.contains('cmddlg')) return;
      if (ev.key === 'Escape') cmdDialog(false);
      // a command that waits for a click on the plan: the dialog gets out of the way after Enter
      else if (ev.key === 'Enter') setTimeout(() => commandsState.cmd && cmdDialog(false), 60);
    },
    true
  );
}
