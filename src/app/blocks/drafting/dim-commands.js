import { lineX } from '../building/walls/walls.js';
import { selEnts } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { annoK } from './entities.js';
import { hasB } from './polyline.js';
import { log } from '../uikit/messages.js';
import { pickAt } from '../view2d/picking.js';
import { drawEnt, ghostSeg } from '../view2d/render.js';
import { S, ensureLayer, view, visible } from '../../core/document.js';
import { dimGeom, primDist, prims } from '../../core/entity-geometry.js';
import { P, add, ang, angIn, dist, mid, mul, nrm, polar, segPt, sub, sweepOf } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';

/**
 * blocks/drafting/dim-commands
 *
 * Dimension commands: aligned, angular, radius, diameter, chain, baseline.
 */











/* ---------------- commands: dimensions ---------------- */
function lastDim() {
  const s = selEnts().find(e => e.type === 'dim');
  if (s) return s;
  for (let i = S.ents.length - 1; i >= 0; i--) if (S.ents[i].type === 'dim') return S.ents[i];
  return null;
}
function mkDimAligned() {
  const pts = [];
  return {
    name: 'dimal',
    base: () => pts[pts.length - 1],
    prompt: () =>
      ['Начало первой выносной линии:', 'Начало второй выносной линии:', 'Положение размерной линии:'][pts.length],
    onPoint(p) {
      pts.push(p);
      if (pts.length === 2 && dist(pts[0], pts[1]) < 1e-9) {
        pts.pop();
        return;
      }
      if (pts.length === 3) {
        addEnt({ type: 'dim', kind: 'al', a: pts[0], b: pts[1], loc: p, layer: ensureLayer('Размеры') });
        return 'end';
      }
    },
    onEnter: () => 'end',
    preview(cur) {
      if (pts.length === 1) ghostSeg(pts[0], cur);
      if (pts.length === 2) drawEnt({ type: 'dim', kind: 'al', a: pts[0], b: pts[1], loc: cur }, 'ghost');
    }
  };
}
function mkDimAngular() {
  let l1 = null,
    l2 = null,
    c3 = null,
    pts = [];
  const lineOf = p => {
    for (const e of S.ents) {
      if (!visible(e)) continue;
      for (const q of prims(e)) if (q.t === 's' && dist(segPt(q.a, q.b, p), p) < 8 / view.k) return q;
    }
    return null;
  };
  const build = loc => {
    let c, d1, d2;
    if (l1 && l2) {
      c = lineX(l1.a, nrm(sub(l1.b, l1.a)), l2.a, nrm(sub(l2.b, l2.a)));
      if (!c) return null;
      d1 = nrm(sub(l1.b, l1.a));
      d2 = nrm(sub(l2.b, l2.a));
    } else if (pts.length >= 3) {
      c = pts[0];
      d1 = nrm(sub(pts[1], c));
      d2 = nrm(sub(pts[2], c));
    } else return null;
    const la = ang(sub(loc, c));
    let best = null;
    for (const s1 of [1, -1])
      for (const s2 of [1, -1]) {
        const a0 = ang(mul(d1, s1)),
          a1 = ang(mul(d2, s2));
        for (const [x, y] of [
          [a0, a1],
          [a1, a0]
        ]) {
          const sw = sweepOf(x, y);
          if (sw < Math.PI + 1e-9 && angIn(la, x, y) && (!best || sw < best.sw)) best = { x, y, sw };
        }
      }
    if (!best) return null;
    return {
      type: 'adim',
      c,
      a: polar(c, best.x, dist(c, loc) * 0.5),
      b: polar(c, best.y, dist(c, loc) * 0.5),
      loc,
      layer: ensureLayer('Размеры')
    };
  };
  return {
    name: 'dimang',
    base: () => (pts.length ? pts[0] : null),
    prompt: () =>
      pts.length
        ? ['', 'Точка на первой стороне угла:', 'Точка на второй стороне угла:', 'Положение дуги размера:'][pts.length]
        : !l1
          ? 'Выберите первую сторону угла (отрезок) или Enter — по трём точкам:'
          : !l2
            ? 'Выберите вторую сторону угла:'
            : 'Положение дуги размера:',
    onPoint(p) {
      if (c3 === true) {
        pts.push(p);
        if (pts.length === 4) {
          const o = build(p);
          if (o) {
            addEnt(o);
            return 'end';
          }
          pts.pop();
        }
        return;
      }
      if (!l1) {
        const q = lineOf(p);
        if (q) l1 = q;
        else log('Здесь нет отрезка', true);
        return;
      }
      if (!l2) {
        const q = lineOf(p);
        if (q && !(q.a === l1.a && q.b === l1.b)) l2 = q;
        return;
      }
      const o = build(p);
      if (o) {
        addEnt(o);
        return 'end';
      }
      log('Стороны параллельны', true);
    },
    onEnter() {
      if (!l1 && c3 !== true) {
        c3 = true;
        pts = [];
        log('Угол по трём точкам: вершина, точка на первой стороне, на второй');
        return;
      }
      return 'end';
    },
    preview(cur) {
      const o = (l1 && l2) || pts.length >= 3 ? build(cur) : null;
      if (o) drawEnt(o, 'ghost');
      if (c3 === true && pts.length) ghostSeg(pts[pts.length - 1], cur);
    }
  };
}
function mkDimRadius(dia) {
  let src = null;
  return {
    name: dia ? 'dimdia' : 'dimrad',
    base: () => (src ? src.c : null),
    prompt: () => (!src ? `Выберите дугу или круг:` : 'Положение размера:'),
    onPoint(p) {
      if (!src) {
        const e = pickAt(p, x => x.type === 'circle' || x.type === 'arc' || (x.type === 'pline' && hasB(x)));
        if (!e) {
          log('Выберите дугу или круг', true);
          return;
        }
        if (e.type === 'pline') {
          const q = prims(e)
            .filter(z => z.t === 'a')
            .sort((a, b) => primDist(a, p) - primDist(b, p))[0];
          src = { c: q.c, r: q.r };
        } else src = { c: e.c, r: e.r };
        return;
      }
      addEnt({ type: 'rdim', c: src.c, r: src.r, dia: !!dia, loc: p, layer: ensureLayer('Размеры') });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (src) drawEnt({ type: 'rdim', c: src.c, r: src.r, dia: !!dia, loc: cur }, 'ghost');
    }
  };
}
function mkDimChain(base) {
  let prev = lastDim();
  const mk = p => {
    if (!prev) return null;
    const g = dimGeom(prev);
    const al = prev.kind === 'al';
    const a = base ? prev.a : prev.b;
    let loc;
    if (al) {
      const off = sub(g.p1, prev.a);
      const sp = base ? mul(nrm(off), Math.max(350, 8 * annoK())) : P(0, 0);
      loc = add(add(mid(a, p), off), sp);
    } else if (Math.abs(g.rot) < 1e-6) {
      const sgn = Math.sign(prev.loc.y - prev.a.y) || 1;
      loc = P((a.x + p.x) / 2, prev.loc.y + (base ? sgn * Math.max(350, 8 * annoK()) : 0));
    } else {
      const sgn = Math.sign(prev.loc.x - prev.a.x) || 1;
      loc = P(prev.loc.x + (base ? sgn * Math.max(350, 8 * annoK()) : 0), (a.y + p.y) / 2);
    }
    return { type: 'dim', kind: prev.kind, a, b: p, loc, layer: prev.layer || ensureLayer('Размеры') };
  };
  return {
    name: base ? 'dimbase' : 'dimcont',
    base: () => (prev ? (base ? prev.a : prev.b) : null),
    prompt: () =>
      !prev
        ? 'Нет размера для продолжения: выберите размер на чертеже:'
        : `Начало следующей выносной линии (${base ? 'от общей базы' : 'цепочкой'}) · Enter — готово:`,
    onPoint(p) {
      if (!prev) {
        const e = pickAt(p, x => x.type === 'dim');
        if (e) prev = e;
        return;
      }
      const o = mk(p);
      if (o) {
        const n = addEnt(o);
        if (!base) prev = n;
        else prev = n;
      }
    },
    onEnter: () => 'end',
    preview(cur) {
      const o = mk(cur);
      if (o) drawEnt(o, 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  dimal: {
    command: { t: 'РЗМПАРАЛ', m: mkDimAligned, a: ['dal', 'dimaligned', 'рзмпарал', 'параллельный'] },
    icon: '<path d="M3 13l8-8M5 17l12-12" /><path d="M3 13l2 4M11 5l6 0"/>',
    help: 'Параллельный размер: две точки и положение линии — вдоль измеряемого отрезка.'
  },
  dimang: {
    command: { t: 'РЗМУГЛОВОЙ', m: mkDimAngular, a: ['dan', 'dimangular', 'рзмугловой', 'угловой'] },
    icon: '<path d="M3 17h14M3 17L13 4"/><path d="M11 17a8 8 0 0 0-2.6-6"/>',
    help: 'Угловой размер: две стороны (отрезки) и положение дуги; Enter — по трём точкам.'
  },
  dimrad: {
    command: { t: 'РЗМРАДИУС', m: () => mkDimRadius(false), a: ['dra', 'dimradius', 'рзмрадиус', 'радиус'] },
    icon: '<circle cx="9" cy="11" r="6"/><path d="M9 11l4.6-3.8M13.6 7.2l3.4-2.8"/><path d="M13.6 7.2l-2.6.4M13.6 7.2l-.6 2.4"/>',
    help: 'Радиус: дуга или круг, затем положение.'
  },
  dimdia: {
    command: { t: 'РЗМДИАМЕТР', m: () => mkDimRadius(true), a: ['ddi', 'dimdiameter', 'рзмдиаметр', 'диаметр'] },
    icon: '<circle cx="10" cy="10" r="6.5"/><path d="M5.4 14.6L14.6 5.4"/><path d="M14.6 5.4l-2.8.5M14.6 5.4l-.5 2.8M5.4 14.6l2.8-.5M5.4 14.6l.5-2.8"/>',
    help: 'Диаметр: дуга или круг, затем положение.'
  },
  dimcont: {
    command: { t: 'РЗМЦЕПЬ', m: () => mkDimChain(false), a: ['dco', 'dimcontinue', 'рзмцепь', 'цепь'] },
    icon: '<path d="M2 13h16M2 10v6M10 10v6M18 10v6"/><path d="M3.5 13l1.5-1M8.5 13L7 12M11.5 13l1.5-1M16.5 13L15 12"/><path d="M2 5h6" stroke-dasharray="1.5 1.5"/>',
    help: 'Цепь: продолжает последний размер от его второй точки.'
  },
  dimbase: {
    command: { t: 'РЗМБАЗОВЫЙ', m: () => mkDimChain(true), a: ['dba', 'dimbaseline', 'рзмбазовый', 'базовый'] },
    icon: '<path d="M3 4v13M3 15h8M3 10h14M11 13v4M17 8v4"/>',
    help: 'Базовый: размеры от общей первой точки, каждый следующий выше.'
  }
});

