import { CMDS, mkInsert, startCmd } from '../blocks/commands/commands.js';
import { mkPipe } from '../blocks/commands/element-commands.js';
import { ARCM, mkArc } from '../blocks/drafting/arcs.js';
import { mkPolygon } from '../blocks/drafting/draw-commands.js';
import { arrayPopup, mkArray } from '../blocks/drafting/modify.js';
import { esc } from '../blocks/uikit/dom.js';
import { $, cin } from '../core/env.js';
import { TOOL_SVG, hideMenus, placePop, syncTools } from './toolbar.js';
import { TLBL, TT } from './workspaces.js';

/**
 * ui/tool-groups.js
 *
 * Split-button tool groups and repeat of the last tool.
 */







/* split-button tool groups (AutoCAD-style flyouts) + repeat of the last tool with its settings */
export const GRP = {
  pline: { n: 'Полилинии и сплайны', m: ['pline', 'spline'] },
  rect: { n: 'Прямоугольник и многоугольник', m: ['rect', 'polygon'] },
  circle: { n: 'Круг и эллипс', m: ['circle', 'ellipse'] },
  arc: {
    n: 'Дуга',
    m: () =>
      Object.entries(ARCM).map(([k, n]) => ({
        k: 'arc:' + k,
        n,
        ic: 'arc',
        cmd: 'arc',
        run: () => startCmd('arc', mkArc(k))
      }))
  },
  xline: { n: 'Прямая и луч', m: ['xline', 'ray'] },
  hatch: { n: 'Штриховка и облако', m: ['hatch', 'revcloud'] },
  dim: { n: 'Размеры', m: ['dim', 'dimal', 'dimang', 'dimrad', 'dimdia', 'dimcont', 'dimbase'] },
  array: {
    n: 'Массив',
    m: () =>
      [
        ['rect', 'Прямоугольный массив'],
        ['polar', 'Круговой массив'],
        ['path', 'Массив по траектории']
      ].map(([k, n]) => ({
        k: 'array:' + k,
        n,
        ic: 'array',
        cmd: 'array',
        run: () => {
          const c = mkArray(k);
          if (c) startCmd('array', c);
        }
      }))
  },
  scale: { n: 'Масштаб, растягивание, увеличение', m: ['scale', 'stretch', 'lengthen'] },
  trimx: { n: 'Обрезать и удлинить', m: ['trimx', 'extend'] },
  fillet: { n: 'Сопряжение и фаска', m: ['fillet', 'chamfer'] },
  break: { n: 'Разрыв, соединение, расчленение', m: ['break', 'join', 'explode'] },
  divide: { n: 'Разметка', m: ['divide', 'measure'] },
  inquiry: { n: 'Измерения', m: ['dist', 'area', 'idpt'] },
  sheetdraw: { n: 'Черчение на листе', m: ['line', 'pline', 'rect', 'circle', 'text', 'dim', 'note'] }
};
/** Groups whose button keeps the group name (the variants are kinds of one thing). */
const GRP_FIXED = { arc: 1, array: 1, inquiry: 1, divide: 1 };
let GRPLAST = {};
try {
  GRPLAST = JSON.parse(localStorage.getItem('kontur.grp') || '{}') || {};
} catch (_) {}
export const GRPL = {
  dim: ['Линейный', 'РЗМЛИН / DIM'],
  dimal: ['Параллельный', 'РЗМПАРАЛ / DAL'],
  dimang: ['Угловой', 'РЗМУГЛОВОЙ / DAN'],
  dimrad: ['Радиус', 'РЗМРАДИУС / DRA'],
  dimdia: ['Диаметр', 'РЗМДИАМЕТР / DDI'],
  dimcont: ['Цепь (продолжить)', 'РЗМЦЕПЬ / DCO'],
  dimbase: ['Базовый', 'РЗМБАЗОВЫЙ / DBA'],
  dist: ['Расстояние', 'ДИСТ / DI'],
  area: ['Площадь и периметр', 'ПЛОЩ / AA'],
  idpt: ['Координаты точки', 'ID'],
  divide: ['Поделить на N частей', 'ПОДЕЛИТЬ / DIV'],
  measure: ['Разметить с шагом', 'РАЗМЕТИТЬ / ME'],
  xline: ['Прямая', 'ПРЯМАЯ / XL'],
  ray: ['Луч', 'ЛУЧ / RAY']
};
function grpLabel(k) {
  if (GRPL[k]) return { n: GRPL[k][0], al: GRPL[k][1] };
  const t = TT[k] || (CMDS[k] && CMDS[k].t) || k;
  const [a, b] = String(t).split('·');
  return { n: TLBL[k] || a.trim().replace(/^./, c => c.toUpperCase()), al: (b || '').trim() };
}
function grpItems(gid) {
  const G = GRP[gid];
  const m = typeof G.m === 'function' ? G.m() : G.m;
  return m.map(x => (typeof x === 'string' ? { k: x, ...grpLabel(x), ic: x, cmd: x, run: () => startCmd(x) } : x));
}
function grpCur(gid) {
  const its = grpItems(gid);
  return its.find(i => i.k === GRPLAST[gid]) || its[0];
}
function grpOf(key) {
  for (const [g, G] of Object.entries(GRP)) {
    const m = typeof G.m === 'function' ? G.m() : G.m;
    if (m.some(x => (typeof x === 'string' ? x : x.k) === key)) return g;
  }
  return null;
}
function grpPaint(b) {
  const gid = b.dataset.g,
    it = grpCur(gid);
  b.dataset.c = it.cmd;
  const t = `${it.n}${it.al ? ' · ' + it.al : ''} — ПКМ, удержание или ◢: ${GRP[gid].n.toLowerCase()}`;
  b.title = t;
  b.setAttribute('aria-label', t);
  const lb = gid === 'dim' ? 'Размер' : GRP_FIXED[gid] ? TLBL[gid] || GRP[gid].n : it.n;
  b.innerHTML = `<svg viewBox="0 0 20 20">${TOOL_SVG[it.ic] || ''}</svg><span class="tl">${esc(lb)}</span>`;
}
function grpSet(gid, k) {
  if (!gid || GRPLAST[gid] === k) return;
  GRPLAST[gid] = k;
  try {
    localStorage.setItem('kontur.grp', JSON.stringify(GRPLAST));
  } catch (_) {}
  document.querySelectorAll(`.tool.grp[data-g="${gid}"]`).forEach(grpPaint);
  syncTools();
}
function grpNote(name) {
  const key =
    name === 'arc'
      ? 'arc:' + (mkArc.m || '3p')
      : name === 'array'
        ? 'array:' + (((typeof arrayPopup !== 'undefined' && arrayPopup.last) || {}).kind || 'rect')
        : name;
  const g = grpOf(key);
  if (g) grpSet(g, key);
}
function grpMenu(btn, gid) {
  const m = $('#flymenu');
  const its = grpItems(gid),
    cur = grpCur(gid);
  m.classList.add('grpm');
  m.innerHTML =
    `<div class="mh">${esc(GRP[gid].n)}</div>` +
    its
      .map(
        (it, i) =>
          `<button data-i="${i}" class="${it.k === cur.k ? 'cur' : ''}"><svg class="gi" viewBox="0 0 20 20">${TOOL_SVG[it.ic] || ''}</svg><span>${esc(it.n)}</span><span class="al">${esc(it.al || '')}</span></button>`
      )
      .join('');
  m.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    m.hidden = true;
    const it = its[+b.dataset.i];
    grpSet(gid, it.k);
    it.run();
    cin.focus({ preventScroll: true });
  };
  hideMenus();
  const r = btn.getBoundingClientRect();
  placePop(m, r.right + 6, r.top);
}
export function grpBtn(gid) {
  const b = document.createElement('button');
  b.className = 'tool grp fly';
  b.dataset.g = gid;
  grpPaint(b);
  let lp = null,
    longed = false;
  b.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    longed = false;
    clearTimeout(lp);
    lp = setTimeout(() => {
      longed = true;
      grpMenu(b, gid);
    }, 380);
  });
  const stop = () => clearTimeout(lp);
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointerleave', stop);
  b.oncontextmenu = ev => {
    ev.preventDefault();
    ev.stopPropagation();
    clearTimeout(lp);
    grpMenu(b, gid);
  };
  b.onclick = ev => {
    ev.stopPropagation();
    if (longed) {
      longed = false;
      return;
    }
    const r = b.getBoundingClientRect();
    if (ev.clientX > r.right - 11 && ev.clientY > r.bottom - 11 && ev.detail) {
      grpMenu(b, gid);
      return;
    }
    hideMenus();
    const it = grpCur(gid);
    it.run();
    cin.focus({ preventScroll: true });
  };
  return b;
}
/* repeat the last tool with the same settings (Space / Enter on an empty command line) */
export let LASTRUN = null;
const REPEAT = {
  polygon: () => {
    mkPolygon.skip = true;
    startCmd('polygon');
  },
  pipe: () => {
    if (mkPipe.sys) startCmd('pipe', mkPipe());
    else startCmd('pipe');
  },
  insert: () => {
    if (mkInsert.last != null) startCmd('insert', mkInsert(mkInsert.last));
  }
};
export function noteRun(name, inst) {
  if (name === 'insert' && inst) {
    LASTRUN = REPEAT.insert;
    return;
  }
  if (!CMDS[name] || name === 'level') return;
  LASTRUN = REPEAT[name] || (() => startCmd(name));
  try {
    grpNote(name);
  } catch (_) {}
}

