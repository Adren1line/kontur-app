import { startCmd } from '../blocks/commands/commands.js';
import { defineTools } from '../blocks/commands/tools.js';
import { log } from '../blocks/uikit/messages.js';
import { pickAt } from '../blocks/view2d/picking.js';
import { viewAng, viewRotSet } from '../blocks/view2d/viewport.js';
import { winRotGet, winRotSet } from '../blocks/views/sheet-win.js';
import { prims } from '../core/entity-geometry.js';
import { D2R } from '../core/env.js';
import { ang, dist, fmt, segPt, sub } from '../core/geom.js';

/**
 * ui/screen-rotate.js
 *
 * Screen rotation of the 2D plan: the command ПОВОРОТЭКРАНА (angle by number, [Линия] — a wall or a line becomes
 * horizontal, [+90], [−90], [Сброс]), the item of the «Вид» menu and the corner widget (ui/rot-widget.js), which
 * uses the exported helpers below. Only the screen
 * turns: the model, S and the print stay as they are; the angle is a view state of the level (view2d/viewport.js).
 */








/** Angle in degrees in (−180, 180]. */
export function degOf(a) {
  let d = (a / D2R) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return Math.round(d * 1e6) / 1e6;
}
/** The angle (rad) of the screen, or of the active viewport window of a sheet: the command acts on the window there. */
export function curAngle() {
  const w = winRotGet();
  return w == null ? viewAng() : w;
}
/**
 * Sets the screen angle (degrees, counter-clockwise: how far the model is turned on the screen) and reports it. Inside
 * an active viewport window of a sheet the content of the window turns (a view state kept in the viewport, one undo step).
 */
export function setScreenAngle(deg) {
  const a = degOf(deg * D2R) * D2R;
  if (winRotGet() != null) {
    winRotSet(a);
    log(deg ? `Угол вида на листе: ${fmt(degOf(deg * D2R))}°` : 'Угол вида на листе сброшен: 0°');
    return;
  }
  viewRotSet(a);
  log(deg ? `Угол экрана: ${fmt(degOf(deg * D2R))}°` : 'Угол экрана сброшен: 0°');
}
/**
 * The direction (rad, in (−π/2, π/2]) of the straight piece of the element nearest to the point p, or null when the
 * element has none.
 */
function lineDirAt(e, p) {
  let best = null,
    bd = Infinity;
  for (const q of prims(e)) {
    if (q.t !== 's') continue;
    const d = dist(segPt(q.a, q.b, p), p);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  if (!best) return null;
  let a = ang(sub(best.b, best.a));
  while (a > Math.PI / 2 + 1e-12) a -= Math.PI;
  while (a <= -Math.PI / 2 + 1e-12) a += Math.PI;
  return a;
}
let lineFirst = false;
/** Starts ПОВОРОТЭКРАНА already in the [Линия] step (the «по линии» button of the corner widget). */
export function startRotLine() {
  lineFirst = true;
  startCmd('rotscr');
}
/** Command ПОВОРОТЭКРАНА: an angle, or [Линия] (a click on a wall or a line makes it horizontal), [+90], [−90], [Сброс]. */
function mkRotScreen() {
  let pickLine = lineFirst;
  lineFirst = false;
  const c = {
    name: 'rotscr',
    noSnap: true,
    base: () => null,
    prompt: () =>
      pickLine
        ? 'Щёлкните по стене или линии — она станет горизонтальной:'
        : `Угол ${winRotGet() != null ? 'вида' : 'экрана'}, ° (сейчас ${fmt(degOf(curAngle()))}°) или [Линия/+90/−90/Сброс]:`,
    hasValue: () => !pickLine,
    onValue(v) {
      setScreenAngle(v);
      return 'end';
    },
    onInput(s) {
      const t = s.trim().toLowerCase().replace('−', '-');
      if (['линия', 'лин', 'л', 'line'].includes(t)) {
        pickLine = true;
        return 'wait';
      }
      if (t === '+90') return (setScreenAngle(degOf(curAngle()) + 90), 'end');
      if (t === '-90') return (setScreenAngle(degOf(curAngle()) - 90), 'end');
      if (['сброс', 'сбр', 'с', 'reset', 'r'].includes(t)) return (setScreenAngle(0), 'end');
      return false;
    },
    onPoint(p) {
      if (!pickLine) return;
      const e = pickAt(p, () => true);
      const a = e ? lineDirAt(e, p) : null;
      if (a == null) {
        log('Здесь нет стены или линии — щёлкните точнее', true);
        return;
      }
      setScreenAngle(-a / D2R);
      return 'end';
    },
    onEnter: () => 'end'
  };
  return c;
}
defineTools({
  rotscr: {
    command: {
      t: 'ПОВОРОТЭКРАНА',
      a: ['rotscr', 'viewrot', 'screenrot', 'поворотэкрана', 'повэкр'],
      m: mkRotScreen
    },
    title:
      'Повернуть экран: на сколько градусов повернут план на экране (модель, чертёж и печать не меняются); [Линия] — стена или линия станет горизонтальной · ПОВОРОТЭКРАНА',
    icon: '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5V1.5M7.6 6.2L10 3.5l2.4 2.7M10 10l3.4 3.4"/>',
    help: 'Повернуть экран: введите угол в градусах (против часовой стрелки) или выберите [Линия] — щелчок по стене или линии делает её горизонтальной; [+90], [−90], [Сброс]. Поворачивается только экран: координаты, данные и печать модели не меняются; тексты и размеры поворачиваются вместе с планом, сетка, орто и полярные углы идут по осям экрана. Угол запоминается для плана каждого этажа; угловой виджет в правом нижнем углу поля (компас, число, ⟲/⟳ 90°, «по линии») делает то же кнопками; щелчок по компасу — сброс. Внутри активного видового окна на листе (двойной щелчок по виду) команда поворачивает содержимое окна — рамка и лист остаются на месте; угол хранится в виде.'
  }
});

/** Anchor for app/boot.js: the command is registered when the module loads, before the «Сцена» tile is built. */
export function initScreenRotate() {}

