import { startCmd } from '../commands/commands.js';
import { bulgeArc, plineSegs } from './polyline.js';
import { sAng } from '../plumbing/pipes.js';
import { log } from '../uikit/messages.js';
import { drawEnt, ghostSeg } from '../view2d/render.js';
import { S } from '../../core/document.js';
import { D2R } from '../../core/env.js';
import { P, add, ang, arc3, dist, dot, mid, mul, nAng, nrm, polar, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';

/**
 * blocks/drafting/arcs
 *
 * Arc command variants (3 points, start-centre-end, tangent…).
 */










/* ---------- arc variants ---------- */
export const ARCM = {
  '3p': 'По 3 точкам',
  sce: 'Начало, центр, конец',
  sca: 'Начало, центр, угол',
  cse: 'Центр, начало, конец',
  ser: 'Начало, конец, радиус',
  sed: 'Начало, конец, направление',
  cont: 'Продолжение по касательной'
};
function lastTangentEnd() {
  for (let i = S.ents.length - 1; i >= 0; i--) {
    const e = S.ents[i];
    if (e.type === 'line') return { p: e.b, d: nrm(sub(e.b, e.a)) };
    if (e.type === 'arc') {
      const p = polar(e.c, e.a1, e.r);
      const r = nrm(sub(p, e.c));
      return { p, d: P(-r.y, r.x) };
    }
    if (e.type === 'pline' && e.pts.length > 1 && !e.closed) {
      const sg = plineSegs(e).pop();
      if (sg.t === 's') return { p: sg.b, d: nrm(sub(sg.b, sg.a)) };
      const th = 4 * Math.atan(sg.bu);
      const r = nrm(sub(sg.p2, sg.c));
      return { p: sg.p2, d: th > 0 ? P(-r.y, r.x) : P(r.y, -r.x) };
    }
  }
  return null;
}
function arcSCE(s, c, e, ccw = true) {
  const r = dist(s, c);
  const a0 = ang(sub(s, c)),
    a1 = ang(sub(e, c));
  return ccw ? { c, r, a0, a1 } : { c, r, a0: a1, a1: a0 };
}
function arcTan(s, d, e) {
  const ch = sub(e, s);
  const al = sAng(d, ch);
  if (Math.abs(al) < 1e-6) return null;
  const bu = Math.tan(al / 2);
  const q = bulgeArc(s, e, bu);
  return { c: q.c, r: q.r, a0: q.a0, a1: q.a1 };
}
export function mkArc(mode0) {
  let mode = mode0 || mkArc.m || '3p';
  const pts = [];
  let rr = null;
  const lt = mode === 'cont' ? lastTangentEnd() : null;
  if (mode === 'cont' && !lt) {
    log('Нет предыдущего отрезка/дуги — дуга по 3 точкам', true);
    mode = '3p';
  }
  const mk = a => {
    if (!a || !(a.r > 0)) {
      log('Дугу построить нельзя', true);
      return;
    }
    addEnt({ type: 'arc', ...a });
    return 'end';
  };
  const build = cur => {
    const [p0, p1] = pts;
    switch (mode) {
      case '3p':
        return pts.length >= 2 ? arc3(p0, p1, cur) : null;
      case 'sce':
        return pts.length >= 2 ? arcSCE(p0, p1, cur) : null;
      case 'sca':
        return pts.length >= 2
          ? (() => {
              const a = ang(sub(cur, p1)) - ang(sub(p0, p1));
              const sw = nAng(a);
              return { c: p1, r: dist(p0, p1), a0: ang(sub(p0, p1)), a1: ang(sub(p0, p1)) + sw };
            })()
          : null;
      case 'cse':
        return pts.length >= 2 ? arcSCE(p1, p0, cur) : null;
      case 'ser':
        return pts.length === 2 && rr
          ? (() => {
              const d = dist(p0, p1);
              if (rr < d / 2) return null;
              const h = Math.sqrt(rr * rr - (d * d) / 4);
              const m = mid(p0, p1),
                u = nrm(sub(p1, p0)),
                n = P(-u.y, u.x);
              const sd = dot(sub(cur, m), n) >= 0 ? -1 : 1;
              const c = add(m, mul(n, sd * h));
              return arcSCE(p0, c, p1, true);
            })()
          : null;
      case 'sed':
        return pts.length >= 2 ? arcTan(p0, nrm(sub(cur, p0)), p1) : null;
      case 'cont':
        return arcTan(lt.p, lt.d, cur);
    }
    return null;
  };
  const need = mode === 'cont' ? 1 : mode === 'ser' ? 2 : 3;
  return {
    name: 'arc',
    base: () => (mode === 'cont' ? lt.p : pts[pts.length - 1]),
    prompt: () => {
      const L = {
        '3p': ['Начальная точка', 'Вторая точка', 'Конечная точка'],
        sce: ['Начальная точка', 'Центр', 'Конечная точка'],
        sca: ['Начальная точка', 'Центр', 'Угол (точка или градусы)'],
        cse: ['Центр', 'Начальная точка', 'Конечная точка'],
        ser: ['Начальная точка', 'Конечная точка'],
        sed: ['Начальная точка', 'Конечная точка', 'Направление касательной в начале'],
        cont: ['Конечная точка (касательно к предыдущему)']
      }[mode];
      if (mode === 'ser' && pts.length === 2) return `Радиус${rr ? ` <${rr}> — затем щелчок для стороны` : ''}:`;
      return `${ARCM[mode]}: ${L[pts.length] || ''} или [${Object.keys(ARCM)
        .map((k, i) => ['3Т', 'НЦК', 'НЦУ', 'ЦНК', 'НКР', 'НКН', 'Продолжить'][i])
        .join('/')}]:`;
    },
    hasValue: () => (mode === 'sca' && pts.length === 2) || (mode === 'ser' && pts.length === 2),
    onValue(v) {
      if (mode === 'sca') {
        const [p0, c] = pts;
        const a0 = ang(sub(p0, c));
        return mk(
          v >= 0 ? { c, r: dist(p0, c), a0, a1: a0 + v * D2R } : { c, r: dist(p0, c), a0: a0 + v * D2R, a1: a0 }
        );
      }
      if (mode === 'ser' && v > 0) {
        rr = v;
        return;
      }
    },
    onInput(s) {
      const map = { '3т': '3p', нцк: 'sce', нцу: 'sca', цнк: 'cse', нкр: 'ser', нкн: 'sed', продолжить: 'cont' };
      const k = map[s.trim().toLowerCase()];
      if (k) {
        return mkArcSwitch(k);
      }
      return false;
    },
    onPoint(p) {
      if (mode === 'cont') return mk(build(p));
      if (mode === 'ser' && pts.length === 2) {
        if (!rr) {
          rr = dist(pts[1], p);
          return;
        }
        return mk(build(p));
      }
      pts.push(p);
      if (pts.length === need) return mk(build(p));
    },
    onEnter: () => 'end',
    preview(cur) {
      if (mode === 'cont') {
        const a = build(cur);
        if (a) drawEnt({ type: 'arc', ...a }, 'ghost');
        return;
      }
      if (pts.length === 1) ghostSeg(pts[0], cur);
      if (pts.length === 2) {
        const a = build(cur);
        if (a) drawEnt({ type: 'arc', ...a }, 'ghost');
        else ghostSeg(pts[1], cur);
        if (mode === 'sce' || mode === 'sca' || mode === 'cse') ghostSeg(mode === 'cse' ? pts[0] : pts[1], cur);
      }
    }
  };
}
function mkArcSwitch(k) {
  mkArc.m = k;
  setTimeout(() => startCmd('arc', mkArc(k)), 0);
  return 'end';
}

