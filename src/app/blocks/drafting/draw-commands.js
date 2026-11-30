import { roomAt } from '../building/slabs/floors.js';
import { kw, selEnts, startCmd } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { HPAT, annoK, catmull, ellPts, pathAt, pathLen, pathOf } from './entities.js';
import { addEntNoUndo } from './modify.js';
import { hasB } from './polyline.js';
import { log } from '../uikit/messages.js';
import { pickAt } from '../view2d/picking.js';
import { drawEnt, ghostSeg } from '../view2d/render.js';
import { S, ensureLayer, visible } from '../../core/document.js';
import { D2R, TAU } from '../../core/env.js';
import {
  P,
  add,
  ang,
  clamp,
  dist,
  dot,
  inPoly,
  len,
  mid,
  mul,
  nrm,
  polar,
  polyArea,
  sub,
} from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { XT } from '../../core/xt.js';
import { TT } from '../../ui/workspaces.js';

/**
 * blocks/drafting/draw-commands
 *
 * Drafting draw commands: polygon, ellipse, spline, construction lines, points, hatch, revision cloud,
 * divide/measure.
 */














/* ---------------- commands: draw ---------------- */
export function mkPolygon() {
  let n = mkPolygon.n || 6,
    mode = mkPolygon.mode || 'i',
    c = null,
    ask = mkPolygon.skip ? null : 'n';
  mkPolygon.skip = false;
  // inscribed: vertex at the cursor; circumscribed: the cursor is at the middle of a side
  const make = r => {
    const pts = [];
    const R = len(r) / (mode === 'c' ? Math.cos(Math.PI / n) : 1),
      off = mode === 'c' ? Math.PI / n : 0;
    for (let i = 0; i < n; i++) pts.push(polar(c, ang(r) + off + (i * TAU) / n, R));
    return pts;
  };
  return {
    name: 'polygon',
    base: () => c,
    prompt: () =>
      ask === 'n'
        ? `Число сторон <${n}>:`
        : !c
          ? 'Центр многоугольника или [Сторона]:'
          : `Радиус ${mode === 'i' ? '(вписан в окружность)' : '(описан вокруг окружности)'} или [Вписанный/Описанный]:`,
    hasValue: () => ask === 'n' || !!c,
    onValue(v) {
      if (ask === 'n') {
        if (v >= 3 && v <= 1024) {
          n = mkPolygon.n = Math.round(v);
        }
        ask = null;
        return;
      }
      if (c && v > 0) {
        addEnt({ type: 'pline', closed: true, pts: make(P(v, 0)), layer: S.cur });
        return 'end';
      }
    },
    onPoint(p) {
      if (ask === 'n') ask = null;
      if (!c) {
        c = p;
        return;
      }
      if (dist(p, c) < 1e-9) return;
      addEnt({ type: 'pline', closed: true, pts: make(sub(p, c)) });
      return 'end';
    },
    onInput(s) {
      if (kw(s, 'в', 'вписанный', 'i')) {
        mode = mkPolygon.mode = 'i';
        return true;
      }
      if (kw(s, 'о', 'описанный', 'c')) {
        mode = mkPolygon.mode = 'c';
        return true;
      }
      return false;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (c && !ask) {
        drawEnt({ type: 'pline', closed: true, pts: make(sub(cur, c)) }, 'ghost');
        ghostSeg(c, cur);
      }
    }
  };
}
function mkEllipse() {
  let center = mkEllipse.c || false,
    p1 = null,
    p2 = null;
  const mk = q => {
    if (center) {
      const ax = sub(p2, p1);
      const L = len(ax);
      if (L < 1e-9) return null;
      const u = mul(ax, 1 / L);
      const nn = P(-u.y, u.x);
      return { type: 'ellipse', c: p1, ax, ratio: clamp(Math.abs(dot(sub(q, p1), nn)) / L, 0.01, 100) };
    }
    const c = mid(p1, p2),
      ax = sub(p2, c),
      L = len(ax);
    if (L < 1e-9) return null;
    const u = mul(ax, 1 / L),
      nn = P(-u.y, u.x);
    return { type: 'ellipse', c, ax, ratio: clamp(Math.abs(dot(sub(q, c), nn)) / L, 0.01, 100) };
  };
  return {
    name: 'ellipse',
    base: () => p2 || p1,
    prompt: () =>
      !p1
        ? center
          ? 'Центр эллипса или [Ось]:'
          : 'Конечная точка оси эллипса или [Центр]:'
        : !p2
          ? center
            ? 'Конечная точка оси:'
            : 'Вторая конечная точка оси:'
          : 'Длина другой полуоси (точка или число):',
    onPoint(p) {
      if (!p1) {
        p1 = p;
        return;
      }
      if (!p2) {
        if (dist(p, p1) < 1e-9) return;
        p2 = p;
        return;
      }
      const o = mk(p);
      if (o) {
        addEnt(o);
        return 'end';
      }
    },
    hasValue: () => !!p2,
    onValue(v) {
      if (v <= 0) return;
      const L = len(sub(p2, center ? p1 : mid(p1, p2)));
      const c = center ? p1 : mid(p1, p2);
      addEnt({ type: 'ellipse', c, ax: sub(p2, c), ratio: clamp(v / L, 0.01, 100) });
      return 'end';
    },
    onInput(s) {
      if (!p1 && kw(s, 'ц', 'центр', 'c')) {
        center = mkEllipse.c = true;
        return true;
      }
      if (!p1 && kw(s, 'о', 'ось', 'a')) {
        center = mkEllipse.c = false;
        return true;
      }
      return false;
    },
    onEnter: () => 'end',
    preview(cur) {
      if (p1 && !p2) ghostSeg(p1, cur);
      if (p2) {
        const o = mk(cur);
        if (o) drawEnt(o, 'ghost');
      }
    }
  };
}
function mkXline(ray) {
  let p = null,
    mode = null,
    ask = false;
  const dirOf = () =>
    mode === 'h'
      ? P(1, 0)
      : mode === 'v'
        ? P(0, 1)
        : typeof mode === 'number'
          ? P(Math.cos(mode), Math.sin(mode))
          : null;
  return {
    name: ray ? 'ray' : 'xline',
    base: () => (dirOf() ? null : p),
    prompt: () =>
      ask
        ? 'Угол прямой, °:'
        : ray
          ? !p
            ? 'Начальная точка луча:'
            : 'Через точку (Enter — готово):'
          : dirOf()
            ? 'Точка, через которую пройдёт прямая (Enter — готово):'
            : !p
              ? 'Точка или [Гор/Вер/Угол]:'
              : 'Через точку (Enter — готово):',
    onPoint(q) {
      if (ask) return;
      const d = dirOf();
      if (!ray && d) {
        addEnt({ type: 'xline', p: q, d });
        return;
      }
      if (!p) {
        p = q;
        return;
      }
      if (dist(q, p) < 1e-9) return;
      addEnt({ type: 'xline', p, d: nrm(sub(q, p)), ray: !!ray });
    },
    hasValue: () => ask,
    onValue(v) {
      mode = v * D2R;
      ask = false;
      p = null;
    },
    onInput(s) {
      if (ray) return false;
      if (kw(s, 'г', 'гор', 'h')) {
        mode = 'h';
        p = null;
        return true;
      }
      if (kw(s, 'в', 'вер', 'v')) {
        mode = 'v';
        p = null;
        return true;
      }
      if (kw(s, 'у', 'угол', 'a')) {
        ask = true;
        return true;
      }
      return false;
    },
    onEnter() {
      if (ask) {
        ask = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const d = dirOf();
      if (!ray && d) {
        drawEnt({ type: 'xline', p: cur, d }, 'ghost');
        return;
      }
      if (p && dist(cur, p) > 1e-6) drawEnt({ type: 'xline', p, d: nrm(sub(cur, p)), ray: !!ray }, 'ghost');
    }
  };
}
function mkSpline() {
  const pts = [];
  const fin = cl => {
    if (pts.length >= 2) addEnt({ type: 'spline', pts: pts.slice(), closed: !!cl && pts.length > 2 });
    return 'end';
  };
  return {
    name: 'spline',
    base: () => pts[pts.length - 1],
    prompt: () =>
      !pts.length
        ? 'Первая определяющая точка:'
        : `Следующая точка или [${pts.length >= 3 ? 'Замкнуть/' : ''}Отменить] (Enter — готово):`,
    onPoint(p) {
      if (pts.length && dist(p, pts[pts.length - 1]) < 1e-9) return;
      pts.push(p);
    },
    onInput(s) {
      if (kw(s, 'з', 'замкнуть', 'c') && pts.length >= 3) return fin(true);
      if (kw(s, 'о', 'отменить', 'u') && pts.length) {
        pts.pop();
        return true;
      }
      return false;
    },
    onEnter: () => fin(false),
    preview(cur) {
      if (pts.length) drawEnt({ type: 'spline', pts: pts.concat([cur]) }, 'ghost');
    }
  };
}
function mkPoint() {
  return {
    name: 'point',
    base: () => null,
    prompt: () => 'Точка (Enter — готово):',
    onPoint(p) {
      addEnt({ type: 'point', p });
    },
    onEnter: () => 'end'
  };
}
export function closedBoundaryAt(p, withSrc) {
  let best = null,
    ba = Infinity,
    src = null;
  for (const e of S.ents) {
    if (!visible(e)) continue;
    let poly = null;
    if (e.type === 'pline' && e.closed && e.pts.length > 2) poly = hasB(e) ? pathOf(e) : e.pts;
    else if (e.type === 'slab' || (XT[e.type] && e.pts && e.closed && e.type !== 'hatch')) poly = e.pts;
    else if (e.type === 'circle') poly = pathOf(e).slice(0, -1);
    else if (e.type === 'ellipse' && e.a1 == null) poly = ellPts(e, 96).slice(0, -1);
    else if (e.type === 'spline' && e.closed) poly = catmull(e.pts, true).slice(0, -1);
    else if (e.type === 'wall') {
      poly = null;
    }
    if (!poly || poly.length < 3 || !inPoly(p, poly)) continue;
    const a = Math.abs(polyArea(poly));
    if (a < ba) {
      ba = a;
      best = poly;
      src = e;
    }
  }
  if (!best) {
    // a room bounded by walls: inner contour from wall faces
    try {
      const r = typeof roomAt === 'function' ? roomAt(p) : null;
      if (r && r.poly) {
        best = r.poly;
        src = null;
      }
    } catch (err) {}
  }
  return withSrc ? (best ? { poly: best, src } : null) : best;
}
function mkHatch() {
  const st = mkHatch.st || { pat: 'ANSI31', ang: 0, sc: 1 };
  let ask = null;
  return {
    name: 'hatch',
    base: () => null,
    noDyn: true,
    prompt: () =>
      ask === 'a'
        ? `Угол, ° <${st.ang}>:`
        : ask === 's'
          ? `Масштаб <${st.sc}>:`
          : `Укажите точку внутри замкнутого контура · ${st.pat} · угол ${st.ang}° · масштаб ${st.sc} или [Образец/Угол/Масштаб/Объект] (Enter — готово):`,
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'a') st.ang = v;
      if (ask === 's' && v > 0) st.sc = v;
      mkHatch.st = st;
      ask = null;
    },
    onPoint(p) {
      if (ask) return;
      const B = closedBoundaryAt(p, true);
      const poly = B && B.poly;
      if (!poly) {
        log(
          'Замкнутый контур вокруг точки не найден: нужны замкнутая полилиния, прямоугольник, многоугольник, круг, эллипс или перекрытие',
          true
        );
        return;
      }
      addEnt({
        type: 'hatch',
        pts: poly.map(q => P(q.x, q.y)),
        pat: st.pat,
        ang: st.ang,
        sc: st.sc,
        ...(B.src ? { src: B.src.id } : {}),
        layer: ensureLayer('Штриховка')
      });
    },
    onInput(s) {
      if (kw(s, 'о', 'образец', 'p')) {
        const ks = Object.keys(HPAT);
        st.pat = ks[(ks.indexOf(st.pat) + 1) % ks.length];
        mkHatch.st = st;
        log('Образец: ' + HPAT[st.pat]);
        return true;
      }
      if (kw(s, 'у', 'угол', 'a')) {
        ask = 'a';
        return true;
      }
      if (kw(s, 'м', 'масштаб', 's')) {
        ask = 's';
        return true;
      }
      if (kw(s, 'об', 'объект', 'o')) {
        const es = selEnts();
        let n = 0;
        for (const e of es) {
          const poly =
            e.type === 'circle' || e.type === 'ellipse' || e.type === 'spline'
              ? pathOf(e).slice(0, -1)
              : e.pts && (e.closed || e.type === 'slab')
                ? hasB(e)
                  ? pathOf(e)
                  : e.pts
                : null;
          if (poly && poly.length > 2) {
            addEnt({
              type: 'hatch',
              pts: poly.map(q => P(q.x, q.y)),
              pat: st.pat,
              ang: st.ang,
              sc: st.sc,
              src: e.id,
              layer: ensureLayer('Штриховка')
            });
            n++;
          }
        }
        log(n ? `Заштриховано объектов: ${n}` : 'Сначала выберите замкнутые объекты', !n);
        return true;
      }
      return false;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const poly = closedBoundaryAt(cur);
      if (poly) drawEnt({ type: 'hatch', pts: poly, pat: st.pat, ang: st.ang, sc: st.sc }, 'ghost');
    }
  };
}
function mkRevcloud() {
  let c1 = null;
  const arcL = () => Math.max(50, 12 * annoK());
  const mk = c2 => {
    const r = [c1, P(c2.x, c1.y), c2, P(c1.x, c2.y)];
    if (polyArea(r) < 0) r.reverse();
    const pts = [],
      b = [];
    for (let i = 0; i < 4; i++) {
      const a = r[i],
        q = r[(i + 1) % 4],
        L = dist(a, q),
        n = Math.max(1, Math.round(L / arcL()));
      for (let k = 0; k < n; k++) {
        pts.push(add(a, mul(sub(q, a), k / n)));
        b.push(-0.45);
      }
    }
    return { type: 'pline', closed: true, pts, b };
  };
  return {
    name: 'revcloud',
    base: () => c1,
    prompt: () => (!c1 ? 'Первый угол облака:' : 'Противоположный угол:'),
    onPoint(p) {
      if (!c1) {
        c1 = p;
        return;
      }
      if (Math.abs(p.x - c1.x) < 1 || Math.abs(p.y - c1.y) < 1) return;
      addEnt(mk(p));
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (c1 && Math.abs(cur.x - c1.x) > 1 && Math.abs(cur.y - c1.y) > 1) drawEnt(mk(cur), 'ghost');
    }
  };
}
function mkDivide(measure) {
  let src = null,
    pick = null;
  return {
    name: measure ? 'measure' : 'divide',
    base: () => null,
    noDyn: true,
    prompt: () =>
      !src
        ? `Выберите объект для ${measure ? 'разметки' : 'деления'} (отрезок, дуга, круг, полилиния, сплайн, эллипс):`
        : measure
          ? 'Длина сегмента:'
          : 'Число сегментов:',
    onPoint(p) {
      if (src) return;
      const e = pickAt(p, x => !!pathOf(x) && x.type !== 'slab');
      if (!e) {
        log('Здесь нет подходящего объекта', true);
        return;
      }
      src = e;
      pick = p;
    },
    hasValue: () => !!src,
    onValue(v) {
      const path = pathOf(src);
      let pts = path;
      if (measure && src.type !== 'circle' && dist(pick, path[path.length - 1]) < dist(pick, path[0]))
        pts = path.slice().reverse();
      const L = pathLen(pts);
      pushUndo();
      let n = 0;
      if (measure) {
        if (!(v > 0)) return;
        for (let s = v; s < L - 1e-6; s += v) {
          addEntNoUndo({ type: 'point', p: pathAt(pts, s) });
          n++;
          if (n > 5000) break;
        }
      } else {
        const k = Math.round(v);
        if (k < 2 || k > 32767) return;
        const closed =
          src.type === 'circle' ||
          (src.type === 'pline' && src.closed) ||
          (src.type === 'spline' && src.closed) ||
          (src.type === 'ellipse' && src.a1 == null);
        for (let i = 1; i < (closed ? k + 1 : k); i++) {
          if (closed && i === k) break;
          addEntNoUndo({ type: 'point', p: pathAt(pts, (L * i) / k) });
          n++;
        }
        if (closed) {
          addEntNoUndo({ type: 'point', p: pts[0] });
          n++;
        }
      }
      changed();
      log(`Поставлено точек: ${n}`);
      return 'end';
    },
    onEnter: () => 'end'
  };
}

/* ---------- tools ---------- */
defineTools({
  polygon: {
    command: { t: 'МН-УГОЛ', m: mkPolygon, a: ['pol', 'polygon', 'мн', 'мнугол', 'многоугольник'] },
    title: 'Многоугольник · МН-УГОЛ / POL',
    icon: '<path d="M10 2.5l6.5 4.7-2.5 7.7H6L3.5 7.2z"/>',
    help: 'Многоугольник: [число сторон], центр, затем радиус точкой или числом. [Вписанный]/[Описанный].'
  },
  ellipse: {
    command: { t: 'ЭЛЛИПС', m: mkEllipse, a: ['el', 'ellipse', 'эл', 'эллипс'] },
    title: 'Эллипс · ЭЛЛИПС / EL',
    icon: '<ellipse cx="10" cy="10" rx="7.5" ry="4.5"/>',
    help: 'Эллипс: две конечные точки оси, затем вторая полуось. [Центр] — от центра.'
  },
  spline: {
    command: { t: 'СПЛАЙН', m: mkSpline, a: ['spl', 'spline', 'спл', 'сплайн'] },
    title: 'Сплайн · СПЛАЙН / SPL',
    icon: '<path d="M2.5 14C5 4 8 4 10 10s5 6 7.5-4"/>',
    help: 'Сплайн: определяющие точки, Enter — готово, [Замкнуть].'
  },
  xline: {
    command: { t: 'ПРЯМАЯ', m: () => mkXline(false), a: ['xl', 'xline', 'прямая', 'пр'] },
    title: 'Прямая и луч · ПРЯМАЯ / XL, ЛУЧ / RAY',
    icon: '<path d="M2 15L18 5"/><circle cx="10" cy="10" r="1.6"/>',
    help: 'Прямая: точка и направление (повторяется). [Гор]/[Вер] — горизонтальные/вертикальные.',
    fly: () => [
      ['Прямая (бесконечная)', () => startCmd('xline')],
      ['Луч', () => startCmd('ray')]
    ]
  },
  ray: {
    command: { t: 'ЛУЧ', m: () => mkXline(true), a: ['ray', 'луч'] },
    icon: '<path d="M4 15L18 5"/><circle cx="4" cy="15" r="1.6"/>',
    help: 'Луч: начальная точка, затем направления.'
  },
  point: {
    command: { t: 'ТОЧКА', m: mkPoint, a: ['po', 'point', 'точ', 'точка'] },
    title: 'Точка · ТОЧКА / PO',
    icon: '<circle cx="10" cy="10" r="3"/><path d="M10 4v12M4 10h12"/>'
  },
  hatch: {
    command: { t: 'ШТРИХ', m: mkHatch, a: ['h', 'bh', 'hatch', 'штр', 'штрих', 'штриховка'] },
    title: 'Штриховка · ШТРИХ / H',
    icon: '<rect x="3" y="3" width="14" height="14"/><path d="M3 9l6-6M3 15L15 3M7 17l10-10M13 17l4-4"/>',
    help: 'Штриховка: щёлкните внутри замкнутого контура. [Образец] — переключить, [Угол], [Масштаб], [Объект] — заштриховать выбранные.'
  },
  revcloud: {
    command: { t: 'ОБЛАКО', m: mkRevcloud, a: ['revcloud', 'облако'] },
    title: 'Облако изменений · ОБЛАКО',
    icon: '<path d="M4 7a2.4 2.4 0 0 1 4-1.8A2.4 2.4 0 0 1 12 5a2.4 2.4 0 0 1 4 2.2 2.4 2.4 0 0 1 .5 4.3 2.4 2.4 0 0 1-3.4 3.3 2.4 2.4 0 0 1-4.2.4A2.4 2.4 0 0 1 5 13.6a2.4 2.4 0 0 1-1-6.6z"/>'
  },
  divide: {
    command: { t: 'ПОДЕЛИТЬ', m: () => mkDivide(false), a: ['div', 'divide', 'поделить'] },
    title: 'Поделить / Разметить · ПОДЕЛИТЬ / DIV, РАЗМЕТИТЬ / ME',
    icon: '<path d="M2 14h16"/><circle cx="6" cy="14" r="1.5"/><circle cx="10" cy="14" r="1.5"/><circle cx="14" cy="14" r="1.5"/><path d="M2 6h16M2 4v4M18 4v4"/>',
    help: 'Поделить: объект и число частей — расставит точки.',
    fly: () => [
      ['Поделить на N частей', () => startCmd('divide')],
      ['Разметить с шагом', () => startCmd('measure')]
    ]
  },
  measure: {
    command: { t: 'РАЗМЕТИТЬ', m: () => mkDivide(true), a: ['me', 'measure', 'разметить'] },
    title: TT.measure || 'Разметить с шагом · РАЗМЕТИТЬ / ME',
    icon: '<path d="M3 16L17 4"/><path d="M5.6 12.2l1.6 1.6M8.6 9.6l1.6 1.6M11.6 7l1.6 1.6"/>',
    help: 'Разметить: объект и длина шага — точки от ближайшего конца.'
  }
});

