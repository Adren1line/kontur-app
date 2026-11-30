import { defineTools } from '../commands/tools.js';
import { esc } from '../uikit/dom.js';
import { log } from '../uikit/messages.js';
import { pickAt } from '../view2d/picking.js';
import { w2s } from '../view2d/viewport.js';
import { itemById, shCur, vpAng, vpHas, vpPoly } from './sheet-model.js';
import { SHT } from './sheet-render.js';
import {
  VP_SCALES,
  winContour,
  winFit,
  winInfo,
  winKind,
  winRect,
  winRotApply,
  winScaleSet,
} from './sheet-win.js';
import { S } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { D2R, ctx } from '../../core/env.js';
import { fmt } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsSet } from '../../core/model-api.js';

/**
 * blocks/views/sheet-win-ui
 *
 * Interface of the windows of sheet viewports: the rows of the view panel (scale from the list or a free one, angle,
 * lock, «Войти», «Вписать», «Контур», «Прямоугольник») and the command ВИДКОНТУР — a window of a complex shape from a
 * closed polyline of the sheet or from points (blocks/views/sheet-win keeps the data and the mapping).
 */













/** HTML of one select: options [value, label], the selected value, extra attributes. */
const opts = (list, v) =>
  list
    .map(
      ([k, n]) => `<option value="${esc(String(k))}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`
    )
    .join('');
/** The scale N (1:N) of the content of a viewport's window, null when it has none (a lost source). */
const scaleOf = it => {
  const info = winKind(it) ? winInfo(it) : null;
  return info ? Math.round(info.N * 1000) / 1000 : null;
};
/**
 * Rows of the view panel for a viewport or a drawing: the scale (from the list or a free number, without a scale for a
 * perspective camera), the angle of the content, the lock; then the buttons of the window.
 */
export function winPanelHTML(it) {
  const kind = winKind(it);
  if (!kind) return '';
  const lock = it.vlock ? 'disabled' : '';
  let h = '';
  const N = scaleOf(it);
  if (N != null && !(kind === 'cam' && it.src.persp)) {
    const list = VP_SCALES.map(n => [n, '1:' + n]);
    if (!VP_SCALES.includes(N)) list.push([N, '1:' + fmt(N) + ' (свой)']);
    h += `<label class="fl">Масштаб<span class="shrow2"><select data-wsc="1" ${lock} title="Стандартный масштаб содержимого; колесом в виде — свой">${opts(
      list.sort((a, b) => a[0] - b[0]),
      N
    )}</select> 1: <input type="number" data-wsn="1" value="${fmt(N)}" step="any" style="width:70px" ${lock} title="Свой масштаб 1:N"></span></label>`;
  }
  h += `<label class="fl">Поворот содержимого, °<input type="number" data-wrot="1" value="${fmt(vpAng(it) / D2R)}" step="any" style="width:70px" ${lock} title="Угол поворота содержимого вида; рамка и лист не поворачиваются"></label>`;
  h += `<label class="fl fx"><input type="checkbox" data-ip="vlock" data-ipt="b" ${it.vlock ? 'checked' : ''}> замок вида<span class="hint" style="margin-left:6px">сдвиг, масштаб и поворот отключены</span></label>`;
  h += `<div class="btnrow"><button class="btn pri" data-wa="enter" title="Войти в вид (двойной щелчок): колесо — масштаб, СКМ — сдвиг, Esc — выход">Войти</button><button class="btn" data-wa="fit" ${lock} title="Вписать содержимое по рамке">Вписать</button><button class="btn" data-wa="clip" title="Контур вида: окно сложной формы по замкнутой полилинии листа или по точкам · ВИДКОНТУР">Контур</button>${vpPoly(it) ? '<button class="btn" data-wa="rect" title="Вернуть обычную прямоугольную рамку">Прямоугольник</button>' : ''}</div>`;
  return h;
}
/**
 * Binds the rows of winPanelHTML inside el. api: after() — redraw and save after a change of the viewport, enter(it) —
 * enter the window. The undo step is taken here.
 */
export function winPanelBind(el, it, api) {
  const setScale = N => {
    if (!(N > 0)) return;
    pushUndo();
    if (!winScaleSet(it, N)) return;
    api.after();
  };
  el.querySelectorAll('[data-wsc]').forEach(i => (i.onchange = () => setScale(parseFloat(i.value))));
  el.querySelectorAll('[data-wsn]').forEach(
    i => (i.onchange = () => setScale(parseFloat(String(i.value).replace(',', '.'))))
  );
  el.querySelectorAll('[data-wrot]').forEach(
    i =>
      (i.onchange = () => {
        const v = parseFloat(String(i.value).replace(',', '.'));
        if (!Number.isFinite(v)) return;
        pushUndo();
        winRotApply(it, v * D2R);
        api.after();
      })
  );
  el.querySelectorAll('[data-wa]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.wa;
        if (a === 'enter') return api.enter(it);
        if (a === 'clip') return api.clip(it);
        pushUndo();
        if (a === 'fit') winFit(it);
        if (a === 'rect') winRect(it);
        api.after();
      })
  );
}

/** Hooks that sheet-ui registers: redraw of the side panel. */
export const winUi = { panel: null };

/* ---------- command ВИДКОНТУР ---------- */
/** The view (viewport or drawing) under a paper point. */
function viewAt(p) {
  const sh = shCur();
  if (!sh) return null;
  for (let i = sh.items.length - 1; i >= 0; i--) if (winKind(sh.items[i]) && vpHas(sh.items[i], p)) return sh.items[i];
  return null;
}
/** A closed polyline-like element of the sheet (≥ 3 points) picked at a paper point, else null. */
function closedAt(p) {
  return pickAt(p, e => !!e.closed && Array.isArray(e.pts) && e.pts.length > 2);
}
/**
 * Command ВИДКОНТУР: the window of a view gets a complex shape. Pick the view (the selected one is taken at once), then
 * click a closed polyline of the sheet (it becomes the contour and is removed) or give the points of a polygon (Enter or a
 * click on the first point closes it). The content stays where it is on the paper.
 */
function mkVpClip(first) {
  let it = first || null,
    pts = [];
  const done = poly => {
    if (poly.length < 3) {
      log('Контур — не меньше трёх точек', true);
      return;
    }
    pushUndo();
    winContour(it, poly);
    SHT.ras.delete(it.id);
    changed();
    log(
      `Контур вида «${it.title || '#' + it.id}»: ${poly.length} вершин; правятся ручками, «Прямоугольник» возвращает рамку`
    );
    if (winUi.panel) winUi.panel();
    return 'end';
  };
  return {
    name: 'shclip',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      !it
        ? 'Контур вида: щёлкните по виду на листе:'
        : pts.length
          ? `Следующая точка контура (${pts.length}) [Enter или первая точка — замкнуть]:`
          : 'Контур вида: щёлкните по замкнутой полилинии листа или укажите точки контура:',
    onPoint(p) {
      if (!it) {
        it = viewAt(p);
        if (it) SHT.sel = it.id;
        else log('Здесь нет вида — щёлкните по виду на листе', true);
        return;
      }
      if (!pts.length) {
        const e = closedAt(p);
        if (e) {
          let q = samplePts(e).map(v => ({ x: v.x, y: v.y }));
          if (q.length > 3 && Math.hypot(q[0].x - q[q.length - 1].x, q[0].y - q[q.length - 1].y) < 1e-6) q.pop();
          const r = done(q);
          if (r) entsSet(S.ents.filter(x => x !== e));
          return r;
        }
      }
      if (pts.length > 2) {
        const f = w2s(pts[0]),
          c = w2s(p);
        if (Math.hypot(f.x - c.x, f.y - c.y) < 8) return done(pts);
      }
      pts.push({ x: p.x, y: p.y });
    },
    onEnter() {
      if (!it) return 'end';
      return pts.length > 2 ? done(pts) : 'end';
    },
    preview(c) {
      if (!pts.length) return;
      ctx.save();
      ctx.strokeStyle = '#2f7de1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      [...pts, c].forEach((q, i) => {
        const s = w2s(q);
        if (i) ctx.lineTo(s.x, s.y);
        else ctx.moveTo(s.x, s.y);
      });
      ctx.stroke();
      ctx.setLineDash([5, 4]);
      const a = w2s(c),
        b = w2s(pts[0]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  };
}
/** The command for the panel button «Контур»: the viewport it is given (or the selected one) is the target. */
export function mkVpClipFor(it) {
  return mkVpClip(it);
}
defineTools({
  shclip: {
    command: {
      t: 'ВИДКОНТУР',
      m: () => {
        if (!SHT.on) return (log('Откройте раздел «Проект»', true), null);
        const sel = itemById(shCur(), SHT.sel);
        return mkVpClip(winKind(sel) ? sel : null);
      },
      a: ['видконтур', 'vpclip', 'контурвида']
    },
    title: 'Контур вида: окно сложной формы по замкнутой полилинии листа или по точкам · ВИДКОНТУР',
    icon: '<path d="M4 5l8-2 5 6-3 7-8-1z"/><circle cx="4" cy="5" r="1.3"/><circle cx="12" cy="3" r="1.3"/><circle cx="17" cy="9" r="1.3"/><circle cx="14" cy="16" r="1.3"/><circle cx="6" cy="15" r="1.3"/>',
    help: 'Окно вида сложной формы: выберите вид, затем щёлкните по замкнутой полилинии на листе (она станет контуром и исчезнет) или укажите точки многоугольника; Enter или щелчок по первой точке — замкнуть. Содержимое обрезается по контуру на экране, в печати и в PDF; вершины правятся ручками (средняя точка ребра добавляет вершину). Кнопка «Прямоугольник» в панели вида возвращает обычную рамку.'
  }
});

