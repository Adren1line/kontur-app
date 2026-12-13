/**
 * blocks/drafting/polyline
 *
 * Polylines with arc segments (bulges): geometry, sub-paths, the PLINE command.
 */
import { S, uiHooks } from '../../core/document.js';
import { TAU } from '../../core/env.js';
import { P, add, ang, cross, dist, dot, mid, mul, nrm, polar, polyArea, rotP, sub, sweepOf } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { entsSplice, newId, selDel } from '../../core/model-api.js';
import { kw } from '../commands/index.js';
import { sAng } from '../plumbing/index.js';
import { log } from '../uikit/index.js';
import { drawEnt } from '../view2d/index.js';
import { PATH_T, pathFrom } from './path-objects.js';

/* drafting toolkit (AutoCAD-like): bulge polylines, offset, arrays,
   trim/extend, fillet/chamfer, break/explode/join, arc variants, text */
export const hasB = e => e.type === 'pline' && Array.isArray(e.b) && e.b.some(x => Math.abs(x || 0) > 1e-9);
export function bulgeArc(p1, p2, b) {
  const d = sub(p2, p1);
  const s = (1 - b * b) / (4 * b);
  const cen = add(mid(p1, p2), mul(P(-d.y, d.x), s));
  const r = dist(cen, p1);
  return b > 0
    ? { t: 'a', c: cen, r, a0: ang(sub(p1, cen)), a1: ang(sub(p2, cen)) }
    : { t: 'a', c: cen, r, a0: ang(sub(p2, cen)), a1: ang(sub(p1, cen)) };
}
export function plineSegs(e) {
  const n = e.pts.length,
    out = [];
  const m = e.closed && n > 2 ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = e.pts[i],
      b = e.pts[(i + 1) % n],
      bu = (e.b && e.b[i]) || 0;
    out.push(
      Math.abs(bu) > 1e-9 ? { ...bulgeArc(a, b, bu), i, p1: a, p2: b, bu } : { t: 's', a, b, i, p1: a, p2: b, bu: 0 }
    );
  }
  return out;
}
export const primLen = q => (q.t === 's' ? dist(q.a, q.b) : q.t === 'c' ? TAU * q.r : q.r * sweepOf(q.a0, q.a1));
export const arcMid = q => polar(q.c, q.a0 + sweepOf(q.a0, q.a1) / 2, q.r);
function segPointT(sg, t) {
  if (sg.t === 's') return add(sg.p1, mul(sub(sg.p2, sg.p1), t));
  const th = 4 * Math.atan(sg.bu);
  return rotP(sg.p1, sg.c, th * t);
}
export function segParamOf(sg, x) {
  if (sg.t === 's') {
    const d = sub(sg.p2, sg.p1);
    const L2 = dot(d, d) || 1;
    return dot(sub(x, sg.p1), d) / L2;
  }
  const th = 4 * Math.atan(sg.bu);
  let a = Math.atan2(cross(sub(sg.p1, sg.c), sub(x, sg.c)), dot(sub(sg.p1, sg.c), sub(x, sg.c)));
  if (th > 0 && a < -1e-9) a += TAU;
  if (th < 0 && a > 1e-9) a -= TAU;
  return a / th;
}
export function plineArea(e) {
  let A = polyArea(e.pts);
  for (const sg of plineSegs(e))
    if (sg.t === 'a') {
      const th = 4 * Math.atan(sg.bu);
      A += -((sg.r * sg.r) / 2) * (Math.abs(th) - Math.sin(Math.abs(th))) * Math.sign(th) * -1;
    }
  return A;
}
export function plineSub(e, s0, s1) {
  const segs = plineSegs(e);
  const pts = [],
    bs = [];
  let i0 = Math.floor(s0),
    t0 = s0 - i0,
    i1 = Math.floor(s1),
    t1 = s1 - i1;
  if (i1 >= segs.length) {
    i1 = segs.length - 1;
    t1 = 1;
  }
  if (t1 < 1e-9 && i1 > i0) {
    i1--;
    t1 = 1;
  }
  for (let i = i0; i <= i1; i++) {
    const sg = segs[i];
    if (!sg) continue;
    const a = i === i0 ? t0 : 0,
      b = i === i1 ? t1 : 1;
    if (b - a < 1e-9) continue;
    const th = sg.t === 'a' ? 4 * Math.atan(sg.bu) : 0;
    if (!pts.length) pts.push(segPointT(sg, a));
    bs.push(sg.t === 'a' ? Math.tan((th * (b - a)) / 4) : 0);
    pts.push(segPointT(sg, b));
  }
  bs.push(0);
  return { pts, b: bs };
}
export function mkPlineFrom(src, pts, b, closed) {
  const o = { type: 'pline', pts, closed: !!closed, layer: src.layer };
  if (b && b.some(x => Math.abs(x) > 1e-9)) o.b = b.slice(0, pts.length);
  return o;
}
export function entsOfPrim(src, q) {
  if (q.t === 's') return { type: 'line', a: q.a, b: q.b, layer: src.layer };
  if (q.t === 'c') return { type: 'circle', c: q.c, r: q.r, layer: src.layer };
  return { type: 'arc', c: q.c, r: q.r, a0: q.a0, a1: q.a1, layer: src.layer };
}
export function replaceEnt(e, list) {
  // a stand-in of a wire / pipe / duct…: the results become objects of its kind
  if (e && e._src) {
    const src = e._src;
    list = list.map(x => (x && !PATH_T.has(x.type) ? pathFrom(src, x) : x)).filter(Boolean);
    e = src;
  }
  const i = S.ents.indexOf(e);
  if (i < 0) return;
  entsSplice(i, 1);
  selDel(e.id);
  for (const n of list) {
    n.id = newId();
    n.layer = n.layer || e.layer;
    entsSplice(i, 0, n);
  }
}
export const DRAFTABLE = e => ['line', 'pline', 'circle', 'arc'].includes(e.type);

/* ---------- polyline: straight / arc segments, auto-rounded corners ---------- */
export function filletVertex(pts, b, i, R, closed) {
  const n = pts.length;
  const pi = pts[(i - 1 + n) % n],
    v = pts[i],
    pn = pts[(i + 1) % n];
  if (b[(i - 1 + n) % n] || 0 || b[i] || 0) return false;
  const u1 = nrm(sub(v, pi)),
    u2 = nrm(sub(pn, v));
  const th = sAng(u1, u2);
  if (Math.abs(th) < 1e-3) return false;
  const tl = R * Math.tan(Math.abs(th) / 2);
  if (tl > dist(pi, v) * 0.999 || tl > dist(v, pn) * 0.999) return false;
  const T1 = sub(v, mul(u1, tl)),
    T2 = add(v, mul(u2, tl));
  pts.splice(i, 1, T1, T2);
  b.splice(i, 0, Math.tan(th / 4));
  return true;
}
export function chamferVertex(pts, b, i, d1, d2) {
  const n = pts.length;
  const pi = pts[(i - 1 + n) % n],
    v = pts[i],
    pn = pts[(i + 1) % n];
  if (b[(i - 1 + n) % n] || 0 || b[i] || 0) return false;
  if (d1 >= dist(pi, v) || d2 >= dist(v, pn)) return false;
  const T1 = add(v, mul(nrm(sub(pi, v)), d1)),
    T2 = add(v, mul(nrm(sub(pn, v)), d2));
  pts.splice(i, 1, T1, T2);
  b.splice(i, 0, 0);
  return true;
}
/**
 * The PLINE command. `o.sink(pline)` — where the finished polyline goes instead of the drawing (the dividing lines of the floor constructor take it).
 * @param {{sink?:function(object):void}} [o]
 */
export function mkPline(o_ = {}) {
  const pts = [],
    bs = [];
  let arcMode = false,
    tan = null,
    ask = null,
    round = mkPline.r || 0;
  const endTan = () => tan;
  const fin = closed => {
    if (pts.length >= 2) {
      let P_ = pts.slice(),
        B = bs.slice();
      while (B.length < P_.length) B.push(0);
      if (round > 0) {
        for (let i = P_.length - 2; i >= 1; i--) filletVertex(P_, B, i, round, false);
        if (closed && P_.length > 2) {
          filletVertex(P_, B, 0, round, true);
          const n = P_.length;
          filletVertex(P_, B, n - 1, round, true);
        }
      }
      const o = { type: 'pline', pts: P_, closed: closed && P_.length > 2 };
      if (B.some(x => Math.abs(x) > 1e-9)) o.b = B;
      if (o_.sink) o_.sink(o);
      else addEnt(o);
    }
    return 'end';
  };
  const addSeg = p => {
    if (!pts.length) {
      pts.push(p);
      return;
    }
    const last = pts[pts.length - 1];
    if (dist(p, last) < 1e-9) return;
    if (arcMode && tan) {
      const ch = sub(p, last);
      const al = sAng(tan, ch);
      const bu = Math.tan(al / 2);
      bs[pts.length - 1] = bu;
      const cd = nrm(ch);
      tan = P(cd.x * Math.cos(al) - cd.y * Math.sin(al), cd.x * Math.sin(al) + cd.y * Math.cos(al));
    } else {
      bs[pts.length - 1] = 0;
      tan = nrm(sub(p, last));
    }
    pts.push(p);
  };
  return {
    name: 'pline',
    base: () => (ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 'r'
        ? `Радиус скругления углов <${round}>:`
        : !pts.length
          ? `Начальная точка${round > 0 ? ` (скругление R${round})` : ''}:`
          : `${arcMode ? 'Конец дуги (по касательной)' : 'Следующая точка'} или [${arcMode ? 'Отрезок' : 'Дуга'}/Скругление${pts.length >= 3 ? '/Замкнуть' : ''}/Отменить]:`,
    hasValue: () => ask === 'r',
    onValue(v) {
      if (v >= 0) {
        round = mkPline.r = v;
      }
      ask = null;
    },
    onPoint(p) {
      if (ask) return;
      addSeg(p);
    },
    onInput(s) {
      if (kw(s, 'д', 'дуга', 'a', 'arc')) {
        if (!tan && pts.length < 2) {
          log('Сначала отрезок — дуга продолжается по касательной', true);
          return true;
        }
        arcMode = true;
        return true;
      }
      if (kw(s, 'от', 'отрезок', 'l', 'line')) {
        arcMode = false;
        return true;
      }
      if (kw(s, 'ск', 'скругление', 'r', 'fillet')) {
        ask = 'r';
        return true;
      }
      if (kw(s, 'з', 'замкнуть', 'c', 'close') && pts.length >= 3) {
        if (arcMode && tan) {
          addSeg(pts[0]);
          pts.pop();
          bs.length = pts.length;
        }
        return fin(true);
      }
      if (kw(s, 'о', 'отменить', 'u', 'undo') && pts.length) {
        pts.pop();
        bs.length = Math.max(0, pts.length - 1);
        tan = pts.length >= 2 ? nrm(sub(pts[pts.length - 1], pts[pts.length - 2])) : null;
        return true;
      }
      return false;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return fin(false);
    },
    preview(cur) {
      if (!pts.length || ask) return;
      const P_ = pts.slice(),
        B = bs.slice();
      const last = P_[P_.length - 1];
      if (arcMode && tan) {
        const al = sAng(tan, sub(cur, last));
        B[P_.length - 1] = Math.tan(al / 2);
      } else B[P_.length - 1] = 0;
      P_.push(cur);
      drawEnt({ type: 'pline', pts: P_, b: B, closed: false }, 'ghost');
    }
  };
}

/** The PLINE command for the tools that draw polylines into their own data (the floor constructor): `uiHooks.mkPline({ sink })`. */
uiHooks.mkPline = mkPline;
