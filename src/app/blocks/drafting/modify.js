import { kw, selEnts, startCmd } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { commitProxy, explodePath, isPathObj, joinPaths, pathFrom, pathProxy } from './path-objects.js';
import {
  DRAFTABLE,
  chamferVertex,
  entsOfPrim,
  filletVertex,
  mkPlineFrom,
  plineSegs,
  plineSub,
  primLen,
  replaceEnt,
  segParamOf,
} from './polyline.js';
import { esc } from '../uikit/dom.js';
import { log } from '../uikit/messages.js';
import { openWindow } from '../uikit/window.js';
import { pickAt } from '../view2d/picking.js';
import { dirty, drawEnt, offsetLine } from '../view2d/render.js';
import { rotBegin, rotEnd, w2s } from '../view2d/viewport.js';
import { S, visible } from '../../core/document.js';
import {
  dimGeom,
  interPrims,
  mapEnt,
  mapOffGroup,
  primDist,
  prims,
  samplePts,
} from '../../core/entity-geometry.js';
import { $, C, D2R, DS, TAU, ctx } from '../../core/env.js';
import {
  P,
  add,
  ang,
  clamp,
  cross,
  dist,
  dot,
  fmt,
  lineLine,
  mul,
  nAng,
  nrm,
  polar,
  rotP,
  segPt,
  sub,
  sweepOf,
} from '../../core/geom.js';
import { addEnt, changed, pushUndo, undo } from '../../core/history.js';
import { entsPush, entsSplice, newId, selDel } from '../../core/model-api.js';
import { entBad, numSane } from '../../core/sanity.js';

/**
 * blocks/drafting/modify
 *
 * Modify toolkit: offset, arrays, trim/extend, fillet/chamfer, break/explode/join.
 */













/* ---------- offset ---------- */
function offsetEnt(e, d, side) {
  // side: +1 left/outer, -1 right/inner
  if (e.type === 'line') {
    const u = nrm(sub(e.b, e.a)),
      n = mul(P(-u.y, u.x), side * d);
    return { type: 'line', a: add(e.a, n), b: add(e.b, n) };
  }
  if (e.type === 'circle') {
    const r = e.r + side * d;
    return r > 0 ? { type: 'circle', c: e.c, r } : null;
  }
  if (e.type === 'arc') {
    const r = e.r + side * d;
    return r > 0 ? { type: 'arc', c: e.c, r, a0: e.a0, a1: e.a1 } : null;
  }
  if (e.type === 'pline') {
    let P_ = e.pts.slice();
    if (e.closed && P_.length > 2) {
      const n = P_.length;
      const ext = [P_[n - 1], ...P_, P_[0]];
      const o = offsetLine(ext, side * d);
      P_ = o.slice(1, n + 1);
    } else P_ = offsetLine(P_, side * d);
    // arcs in a polyline: concentric — same bulge, radial shift of endpoints is handled by tangent-continuous vertices
    const o = { type: 'pline', pts: P_, closed: e.closed };
    if (e.b) o.b = e.b.slice();
    return o;
  }
  return null;
}
function offsetSide(e, p) {
  if (e.type === 'line') {
    return cross(sub(e.b, e.a), sub(p, e.a)) > 0 ? 1 : -1;
  }
  if (e.type === 'circle' || e.type === 'arc') return dist(p, e.c) > e.r ? 1 : -1;
  if (e.type === 'pline') {
    let best = null,
      bd = Infinity;
    for (const sg of plineSegs(e)) {
      const d_ = primDist(sg, p);
      if (d_ < bd) {
        bd = d_;
        best = sg;
      }
    }
    if (!best) return 1;
    if (best.t === 's') return cross(sub(best.b, best.a), sub(p, best.a)) > 0 ? 1 : -1;
    const inside = dist(p, best.c) < best.r;
    const th = 4 * Math.atan(best.bu);
    return inside === th > 0 ? 1 : -1;
  }
  return 1;
}
function offsetDist(e, p) {
  if (e.type === 'line') return dist(segPt(e.a, e.b, p), p);
  if (e.type === 'circle' || e.type === 'arc') return Math.abs(dist(p, e.c) - e.r);
  let m = Infinity;
  for (const q of prims(e)) m = Math.min(m, primDist(q, p));
  return m;
}
function mkOffset() {
  let d = mkOffset.d ?? null,
    through = d == null,
    src = null,
    ask = d == null ? null : null;
  return {
    name: 'offset',
    noSnap: false,
    base: () => null,
    prompt: () =>
      !src
        ? `Смещение${through ? ' через точку' : ` ${fmt(d)}`}: выберите объект (отрезок, полилиния, дуга, круг, провод, труба, воздуховод, профиль) или [Через/Расстояние]:`
        : through
          ? 'Точка, через которую пройдёт копия:'
          : 'Укажите сторону смещения:',
    hasValue: () => !src,
    onValue(v) {
      if (v > 0) {
        d = mkOffset.d = v;
        through = false;
      }
    },
    onInput(s) {
      if (kw(s, 'ч', 'через', 't')) {
        through = true;
        mkOffset.d = null;
        return true;
      }
      if (kw(s, 'р', 'расстояние', 'd')) {
        log('Введите расстояние числом');
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!src) {
        const e = pickDraft(p, DRAFTABLE);
        if (!e) {
          log('Нужен отрезок, полилиния, дуга, круг или провод / труба / воздуховод…', true);
          return;
        }
        src = e;
        return;
      }
      const side = offsetSide(src, p);
      const dd = through ? offsetDist(src, p) : d;
      const o = offsetEnt(src, dd, side);
      if (!o) {
        log('Смещение невозможно', true);
        return;
      }
      addEnt(src._src ? pathFrom(src._src, o, true) : { ...o, layer: src.layer });
      src = null;
    },
    onEnter: () => 'end',
    preview(cur) {
      if (src) {
        const side = offsetSide(src, cur);
        const o = offsetEnt(src, through ? offsetDist(src, cur) : d, side);
        if (o) drawEnt(o, 'ghost');
      }
    }
  };
}

/* ---------- arrays: rectangular, polar, along path ---------- */
/** Most objects one array may create. */
const ARRAY_MAX = 10000;
function arrayCopies(es, cfg) {
  const out = [];
  const src = [];
  const T = (f, dA) =>
    es.map(e => {
      const n = mapEnt(e, f, dA);
      delete n.id;
      src.push(e);
      return n;
    });
  if (cfg.kind === 'rect') {
    for (let r = 0; r < cfg.rows; r++)
      for (let c = 0; c < cfg.cols; c++) {
        if (!r && !c) continue;
        const d = P(c * cfg.dx, r * cfg.dy);
        out.push(...T(q => add(q, d), 0));
      }
  } else if (cfg.kind === 'polar') {
    const n = Math.max(2, cfg.n | 0);
    const full = Math.abs(cfg.ang) >= 359.9;
    const step = (cfg.ang * D2R) / (full ? n : n - 1);
    for (let i = 1; i < n; i++) {
      const a = step * i;
      out.push(
        ...T(q => rotP(q, cfg.c, a), cfg.rot ? a : 0).map(n_ => {
          if (!cfg.rot && n_.type !== 'line' && n_.type !== 'pline' && n_.type !== 'circle' && n_.type !== 'arc') {
          }
          return n_;
        })
      );
    }
  } else if (cfg.kind === 'path' && cfg.path) {
    const pr = cfg.path.type === 'pline' ? plineSegs(cfg.path) : prims(cfg.path);
    const Ltot = pr.reduce((a, q) => a + primLen(q), 0);
    const n = Math.max(2, cfg.n | 0);
    const base = cfg.base || P(0, 0);
    const at = s => {
      let acc = 0;
      for (const q of pr) {
        const L = primLen(q);
        if (s <= acc + L + 1e-6) {
          const t = L ? (s - acc) / L : 0;
          if (q.t === 's') return { p: add(q.a, mul(sub(q.b, q.a), t)), a: ang(sub(q.b, q.a)) };
          const th = q.bu != null ? 4 * Math.atan(q.bu) : sweepOf(q.a0, q.a1);
          const st = q.bu != null ? q.p1 : polar(q.c, q.a0, q.r);
          const p = rotP(st, q.c, th * t);
          const r = nrm(sub(p, q.c));
          return { p, a: ang(th >= 0 ? P(-r.y, r.x) : P(r.y, -r.x)) };
        }
        acc += L;
      }
      const q = pr[pr.length - 1];
      return { p: q.t === 's' ? q.b : polar(q.c, q.a1, q.r), a: 0 };
    };
    const a0 = at(0).a;
    const step = cfg.fill ? Ltot / (n - 1) : cfg.step;
    for (let i = 1; i < n; i++) {
      const s = Math.min(Ltot, i * step);
      const g = at(s);
      const da = cfg.align ? g.a - a0 : 0;
      const st = at(0).p;
      out.push(...T(q => add(rotP(q, base, da), sub(g.p, base)), da));
    }
  }
  // an opening without its wall: the copy stands on the wall under its place; none, or taken (by the other copies too) — skipped
  const msgs = mapOffGroup(
    out.map((n, i) => [src[i], n]),
    null
  );
  return out.filter((_, i) => !msgs[i]);
}
/** The array parameters panel: a floating window on the common frame (openWindow float; a bottom sheet on a phone), built on each call. */
export function arrayPopup(es) {
  const cfg = Object.assign(
    {
      kind: 'rect',
      rows: 3,
      cols: 4,
      dx: 1000,
      dy: 1000,
      n: 6,
      ang: 360,
      rot: true,
      c: null,
      path: null,
      fill: true,
      step: 500,
      align: true
    },
    arrayPopup.last || {}
  );
  cfg.c = null;
  cfg.path = null;
  const bb = (() => {
    const ps = es.flatMap(samplePts);
    const xs = ps.map(p => p.x),
      ys = ps.map(p => p.y);
    return {
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
      c: P((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2)
    };
  })();
  if (!arrayPopup.last) {
    cfg.dx = Math.round((bb.w || 500) * 1.5);
    cfg.dy = Math.round((bb.h || 500) * 1.5);
  }
  cfg.base = bb.c;
  const f = (l, k, step) =>
    `<label>${l}<input type="number" data-k="${k}" value="${esc(cfg[k])}" step="${step || 'any'}"></label>`;
  const win = openWindow({
    id: 'arraymenu',
    title: 'Массив',
    sub: `объектов: ${es.length}`,
    float: true,
    closeId: 'arClose',
    tabs: [
      { k: 'rect', n: 'Прямоугольный' },
      { k: 'polar', n: 'Круговой' },
      { k: 'path', n: 'По траектории' }
    ],
    tab: cfg.kind,
    onTab: k => {
      cfg.kind = k;
      draw();
      dirty();
    },
    body: '',
    footer: [
      { n: 'Создать', id: 'arGo', pri: true, a: () => create() },
      {
        n: 'Отмена',
        id: 'arX',
        a: w => {
          w.close();
        }
      }
    ],
    onClose: () => {
      if (AP.pick) return;
      AP.es = null;
      dirty();
    }
  });
  const m = win.body;
  const draw = () => {
    m.innerHTML = `<div class="pform">${
      cfg.kind === 'rect'
        ? f('Рядов', 'rows', 1) + f('Столбцов', 'cols', 1) + f('Шаг по X', 'dx') + f('Шаг по Y', 'dy')
        : cfg.kind === 'polar'
          ? f('Элементов', 'n', 1) +
            f('Угол заполнения, °', 'ang') +
            `<label class="ck"><input type="checkbox" data-k="rot" ${cfg.rot ? 'checked' : ''}>Поворачивать</label><label>Центр<button class="btn" id="arC">${cfg.c ? `${fmt(cfg.c.x)}, ${fmt(cfg.c.y)}` : 'Указать на плане'}</button></label>`
          : f('Элементов', 'n', 1) +
            `<label class="ck"><input type="checkbox" data-k="fill" ${cfg.fill ? 'checked' : ''}>Равномерно по длине</label>${cfg.fill ? '' : f('Шаг', 'step')}<label class="ck"><input type="checkbox" data-k="align" ${cfg.align ? 'checked' : ''}>По направлению пути</label><label>Траектория<button class="btn" id="arP">${cfg.path ? 'выбрана' : 'Выбрать на плане'}</button></label>`
    }</div>`;
    win.setTab(cfg.kind);
    m.querySelectorAll('input[data-k]').forEach(
      i =>
        (i.oninput = i.onchange =
          () => {
            const k = i.dataset.k;
            cfg[k] = i.type === 'checkbox' ? i.checked : parseFloat(i.value) || 0;
            if (i.type === 'checkbox') draw();
            dirty();
          })
    );
    const pick = what => {
      AP.pick = true;
      win.el.hidden = true;
      startCmd('arraypick', {
        name: 'arraypick',
        prompt: () => (what === 'c' ? 'Центр кругового массива:' : 'Траектория (полилиния, отрезок, дуга):'),
        onPoint(p) {
          if (what === 'c') cfg.c = p;
          else {
            const e = pickAt(p, x => ['pline', 'line', 'arc', 'circle'].includes(x.type));
            if (!e) {
              log('Нужна полилиния, отрезок или дуга', true);
              return;
            }
            cfg.path = e;
          }
          setTimeout(() => {
            AP.pick = false;
            win.el.hidden = false;
            draw();
          }, 0);
          return 'end';
        },
        onEnter: () => {
          setTimeout(() => {
            AP.pick = false;
            win.el.hidden = false;
          }, 0);
          return 'end';
        },
        // Esc or another command ends the pick: the window comes back at once (a command that is starting closes it again)
        cleanup: () => {
          AP.pick = false;
          win.el.hidden = false;
        }
      });
    };
    const c_ = $('#arC');
    if (c_) c_.onclick = () => pick('c');
    const p_ = $('#arP');
    if (p_) p_.onclick = () => pick('p');
  };
  const create = () => {
    if (cfg.kind === 'polar' && !cfg.c) {
      log('Укажите центр', true);
      return;
    }
    if (cfg.kind === 'path' && !cfg.path) {
      log('Выберите траекторию', true);
      return;
    }
    // the size of the array is bounded: a million copies (or NaN) would freeze the page
    const cnt = cfg.kind === 'rect' ? Math.floor(cfg.rows) * Math.floor(cfg.cols) : Math.floor(cfg.n);
    if (!(cnt >= 1) || cnt * es.length > ARRAY_MAX) {
      log(
        `Слишком большой массив: допустимо не больше ${ARRAY_MAX} объектов (сейчас ${Number.isFinite(cnt) ? cnt * es.length : '—'})`,
        true
      );
      return;
    }
    if (![cfg.dx, cfg.dy, cfg.ang, cfg.step].every(v => v == null || numSane(v))) {
      log('Шаг или угол массива за пределами допустимого', true);
      return;
    }
    let cs = arrayCopies(es, cfg);
    const bad = cs.filter(n => entBad({ id: 1, ...n }));
    if (bad.length) {
      log(`Массив: ${bad.length} копий вышли за пределы ±10 км и не созданы`, true);
      cs = cs.filter(n => !bad.includes(n));
    }
    pushUndo();
    for (const n of cs) {
      n.id = newId();
      entsPush(n);
    }
    arrayPopup.last = { ...cfg, c: null, path: null };
    AP.es = null;
    win.close();
    changed();
    log(`Массив: создано копий ${cs.length}`);
  };
  AP.es = es;
  AP.cfg = cfg;
  AP.pick = false;
  draw();
  dirty();
}
const AP = { es: null, cfg: null, pick: false };
export function mkArray(kind) {
  if (kind) arrayPopup.last = { ...(arrayPopup.last || {}), kind };
  const go = () => {
    const es = selEnts().filter(e => e.type !== 'door' && e.type !== 'window');
    if (!es.length) {
      log('Нечего размножать', true);
      return;
    }
    arrayPopup(es);
  };
  if (S.sel.size) {
    go();
    return null;
  }
  return {
    name: 'array',
    selecting: true,
    prompt: () => 'Выберите объекты для массива и нажмите Enter:',
    onEnter() {
      if (S.sel.size) setTimeout(go, 0);
      return 'end';
    }
  };
}
export function drawArrayPreview() {
  if (!AP.es || AP.pick || !$('#arraymenu') || $('#arraymenu').hidden) return;
  let cs = [];
  try {
    const c = { ...AP.cfg };
    if ((c.kind === 'polar' && !c.c) || (c.kind === 'path' && !c.path)) return;
    cs = arrayCopies(AP.es, c);
  } catch (_) {
    return;
  }
  if (cs.length > 600) cs = cs.slice(0, 600);
  const rg = rotBegin();
  try {
    for (const n of cs) {
      if (n.type === 'door' || n.type === 'window') continue;
      drawEnt(n, 'ghost');
    }
  } finally {
    rotEnd(rg);
  }
}

/* ---------- trim / extend (all visible objects are cutting edges) ---------- */
function cutPrims(except) {
  const out = [];
  for (const o of S.ents) {
    if (
      o === except ||
      (except && o === except._src) ||
      !visible(o) ||
      o.type === 'text' ||
      o.type === 'dim' ||
      o.type === 'note'
    )
      continue;
    for (const q of prims(o)) out.push(q);
  }
  return out;
}
function hitsOn(q, cuts) {
  const xs = [];
  for (const c of cuts) for (const x of interPrims(q, c)) xs.push(x);
  return xs;
}
function trimAt(e, p) {
  const cuts = cutPrims(e);
  if (e.type === 'line') {
    const q = { t: 's', a: e.a, b: e.b };
    const d = sub(e.b, e.a),
      L2 = dot(d, d);
    const ts = hitsOn(q, cuts)
      .map(x => dot(sub(x, e.a), d) / L2)
      .filter(t => t > 1e-6 && t < 1 - 1e-6)
      .sort((a, b) => a - b);
    const tp = clamp(dot(sub(p, e.a), d) / L2, 0, 1);
    const lo = ts.filter(t => t < tp).pop(),
      hi = ts.find(t => t > tp);
    if (lo == null && hi == null) return 'none';
    const at = t => add(e.a, mul(d, t));
    const R = [];
    if (lo != null) R.push({ type: 'line', a: e.a, b: at(lo) });
    if (hi != null) R.push({ type: 'line', a: at(hi), b: e.b });
    return R;
  }
  if (e.type === 'circle' || e.type === 'arc') {
    const q = e.type === 'circle' ? { t: 'c', c: e.c, r: e.r } : { t: 'a', c: e.c, r: e.r, a0: e.a0, a1: e.a1 };
    const a0 = e.type === 'arc' ? e.a0 : 0,
      sw = e.type === 'arc' ? sweepOf(e.a0, e.a1) : TAU;
    const sOf = x => nAng(ang(sub(x, e.c)) - a0);
    const ss = [...new Set(hitsOn(q, cuts).map(x => Math.round(sOf(x) * 1e6) / 1e6))]
      .filter(s => e.type === 'circle' || (s > 1e-6 && s < sw - 1e-6))
      .sort((a, b) => a - b);
    const sp = sOf(p);
    if (e.type === 'circle') {
      if (ss.length < 2) return 'none';
      const hi = ss.find(s => s > sp) ?? ss[0],
        lo = ss.filter(s => s < sp).pop() ?? ss[ss.length - 1];
      return [{ type: 'arc', c: e.c, r: e.r, a0: a0 + hi, a1: a0 + lo }];
    }
    const lo = ss.filter(s => s < sp).pop(),
      hi = ss.find(s => s > sp);
    if (lo == null && hi == null) return 'none';
    const R = [];
    if (lo != null) R.push({ type: 'arc', c: e.c, r: e.r, a0: e.a0, a1: e.a0 + lo });
    if (hi != null) R.push({ type: 'arc', c: e.c, r: e.r, a0: e.a0 + hi, a1: e.a1 });
    return R;
  }
  if (e.type === 'pline') {
    const segs = plineSegs(e);
    const own = []; // self intersections with non-adjacent segments
    const pars = [];
    segs.forEach((sg, i) => {
      const others = cuts.concat(
        segs.filter(
          (x, j) =>
            Math.abs(j - i) > 1 &&
            !(e.closed && ((i === 0 && j === segs.length - 1) || (j === 0 && i === segs.length - 1)))
        )
      );
      for (const x of hitsOn(sg, others)) {
        const t = segParamOf(sg, x);
        if (t > 1e-6 && t < 1 - 1e-6) pars.push(i + t);
      }
    });
    let best = 0,
      bd = Infinity;
    segs.forEach((sg, i) => {
      const dd = primDist(sg, p);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    const sgp = segs[best];
    const cp = best + clamp(segParamOf(sgp, sg_near(sgp, p)), 0, 1);
    const ps = [...new Set(pars.map(x => Math.round(x * 1e7) / 1e7))].sort((a, b) => a - b);
    const N = segs.length;
    if (!e.closed) {
      const lo = ps.filter(x => x < cp).pop(),
        hi = ps.find(x => x > cp);
      if (lo == null && hi == null) return 'none';
      const R = [];
      if (lo != null) {
        const s = plineSub(e, 0, lo);
        R.push(mkPlineFrom(e, s.pts, s.b, false));
      }
      if (hi != null) {
        const s = plineSub(e, hi, N);
        R.push(mkPlineFrom(e, s.pts, s.b, false));
      }
      return R.filter(r => r.pts.length > 1);
    }
    if (ps.length < 2) return 'none';
    const hi = ps.find(x => x > cp) ?? ps[0],
      lo = ps.filter(x => x < cp).pop() ?? ps[ps.length - 1];
    // keep the closed path from hi forward to lo (wrapping)
    const open = {
      ...e,
      closed: false,
      pts: e.pts.concat([e.pts[0]]),
      b: e.b ? e.b.slice(0, e.pts.length).concat([0]) : undefined
    };
    let s1;
    if (hi < lo) s1 = plineSub(open, hi, lo);
    else {
      const a = plineSub(open, hi, N),
        b = plineSub(open, 0, lo);
      s1 = { pts: a.pts.concat(b.pts.slice(1)), b: a.b.slice(0, a.pts.length - 1).concat(b.b) };
    }
    return [mkPlineFrom(e, s1.pts, s1.b, false)];
  }
  return 'na';
}
function sg_near(sg, p) {
  if (sg.t === 's') return segPt(sg.a, sg.b, p);
  return polar(sg.c, ang(sub(p, sg.c)), sg.r);
}
function extendAt(e, p) {
  const cuts = cutPrims(e);
  const far = 1e7;
  const extendFrom = (A, dir) => {
    let best = null,
      bd = Infinity;
    const ray = { t: 's', a: add(A, mul(dir, 1e-3)), b: add(A, mul(dir, far)) };
    for (const c of cuts)
      for (const x of interPrims(ray, c)) {
        const d = dist(A, x);
        if (d > 1e-3 && d < bd) {
          bd = d;
          best = x;
        }
      }
    return best;
  };
  if (e.type === 'line') {
    const endB = dist(p, e.b) < dist(p, e.a);
    const A = endB ? e.b : e.a,
      dir = nrm(endB ? sub(e.b, e.a) : sub(e.a, e.b));
    const x = extendFrom(A, dir);
    if (!x) return null;
    return endB ? [{ type: 'line', a: e.a, b: x }] : [{ type: 'line', a: x, b: e.b }];
  }
  if (e.type === 'pline' && !e.closed) {
    const n = e.pts.length;
    const endB = dist(p, e.pts[n - 1]) < dist(p, e.pts[0]);
    const i = endB ? n - 1 : 0,
      j = endB ? n - 2 : 1;
    if (e.b && Math.abs(e.b[endB ? n - 2 : 0] || 0) > 1e-9) return null;
    const x = extendFrom(e.pts[i], nrm(sub(e.pts[i], e.pts[j])));
    if (!x) return null;
    const pts = e.pts.slice();
    pts[i] = x;
    return [{ ...e, pts, id: undefined }];
  }
  if (e.type === 'arc') {
    const endB = dist(p, polar(e.c, e.a1, e.r)) < dist(p, polar(e.c, e.a0, e.r));
    let best = null,
      bd = Infinity;
    const circ = { t: 'c', c: e.c, r: e.r };
    for (const c of cuts)
      for (const x of interPrims(circ, c)) {
        const a = ang(sub(x, e.c));
        const dA = endB ? nAng(a - e.a1) : nAng(e.a0 - a);
        if (dA > 1e-6 && dA < bd && dA < nAng(e.a0 - e.a1)) {
          bd = dA;
          best = a;
        }
      }
    if (best == null) return null;
    return [
      endB ? { type: 'arc', c: e.c, r: e.r, a0: e.a0, a1: best } : { type: 'arc', c: e.c, r: e.r, a0: best, a1: e.a1 }
    ];
  }
  return null;
}
/** Picking for the drafting commands: a wire / pipe / duct… comes as its polyline stand-in. */
function pickDraft(p, filter) {
  const e = pickAt(p, x => filter(x) || isPathObj(x));
  return e && isPathObj(e) ? pathProxy(e) : e;
}
/** Mutable state of this module that other modules read or change. */
export const modifyState = {
  lastEv: null
};
function mkCut(ext0) {
  let ext = !!ext0;
  return {
    name: ext ? 'extend' : 'trimx',
    base: () => null,
    noSnap: true,
    prompt: () =>
      ext
        ? 'Удлинить: щёлкните у конца отрезка, дуги, полилинии, провода или трубы (Shift — обрезать) или [Обрезать]:'
        : 'Обрезать: щёлкните по части отрезка, провода, трубы… между пересечениями (Shift — удлинить) или [Удлинить]:',
    onInput(s) {
      if (kw(s, 'у', 'удлинить', 'e')) {
        ext = true;
        return true;
      }
      if (kw(s, 'о', 'обрезать', 't')) {
        ext = false;
        return true;
      }
      return false;
    },
    onPoint(p) {
      const e = pickDraft(p, DRAFTABLE);
      if (!e) {
        log('Здесь нет отрезка, дуги, круга, полилинии, провода или трубы', true);
        return;
      }
      const doExt = ext !== !!(modifyState.lastEv && modifyState.lastEv.shiftKey);
      if (doExt) {
        const r = extendAt(e, p);
        if (!r) {
          log('Не с чем пересечься по направлению', true);
          return;
        }
        pushUndo();
        replaceEnt(
          e,
          r.map(x => ({ ...x, layer: e.layer }))
        );
        changed();
        return;
      }
      const r = trimAt(e, p);
      if (r === 'na') return;
      pushUndo();
      if (r === 'none') {
        replaceEnt(e, []);
        log('Пересечений нет — объект удалён');
      } else
        replaceEnt(
          e,
          r.map(x => ({ ...x, layer: e.layer }))
        );
      changed();
    },
    onEnter: () => 'end',
    preview() {}
  };
}
/* ---------- fillet / chamfer ---------- */
function lineOf(e, p) {
  if (e.type === 'line') return { A: e.a, B: e.b, e };
  if (e.type === 'pline') {
    let best = null,
      bd = Infinity;
    for (const sg of plineSegs(e)) {
      if (sg.t !== 's') continue;
      const d = primDist(sg, p);
      if (d < bd) {
        bd = d;
        best = sg;
      }
    }
    if (best) return { A: best.a, B: best.b, e, seg: best.i };
  }
  return null;
}
function cornerOf(L1, p1, L2, p2) {
  const d1 = sub(L1.B, L1.A),
    d2 = sub(L2.B, L2.A);
  const X = lineLine(L1.A, d1, L2.A, d2);
  if (!X) return null;
  const q1 = segPt(L1.A, L1.B, p1),
    q2 = segPt(L2.A, L2.B, p2);
  const keepEnd = (L, q) => {
    const u = nrm(sub(q, X));
    const ea = dot(sub(L.A, X), u),
      eb = dot(sub(L.B, X), u);
    return {
      u: dist(q, X) < 1e-6 ? nrm(sub(Math.abs(ea) > Math.abs(eb) ? L.A : L.B, X)) : u,
      far: ea > eb ? L.A : L.B
    };
  };
  return { X, k1: keepEnd(L1, q1), k2: keepEnd(L2, q2) };
}
function mkFillet(cham0) {
  let cham = !!cham0,
    R = mkFillet.r ?? 0,
    d1 = mkFillet.d1 ?? 100,
    d2 = mkFillet.d2 ?? 100,
    first = null,
    ask = null,
    allPl = false;
  const apply = (e1, p1, e2, p2) => {
    if (e1 === e2 && e1.type === 'pline') {
      // vertex between two picked segments of the same polyline
      const L1 = lineOf(e1, p1),
        L2 = lineOf(e2, p2);
      if (!L1 || !L2) return log('Нужны прямые сегменты', true);
      const n = e1.pts.length;
      let vi = null;
      if (Math.abs(L1.seg - L2.seg) === 1) vi = Math.max(L1.seg, L2.seg);
      else if (e1.closed && Math.abs(L1.seg - L2.seg) === n - 1) vi = 0;
      if (vi == null) return log('Сегменты не смежные', true);
      const pts = e1.pts.slice(),
        b = (e1.b || []).slice();
      while (b.length < pts.length) b.push(0);
      pushUndo();
      const ok = cham ? chamferVertex(pts, b, vi, d1, d2) : R > 0 ? filletVertex(pts, b, vi, R, e1.closed) : false;
      if ((!ok && R > 0) || (!ok && cham)) return log('Радиус/фаска не помещается', true);
      e1.pts = pts;
      if (b.some(x => Math.abs(x) > 1e-9)) e1.b = b;
      commitProxy(e1);
      changed();
      return true;
    }
    const L1 = lineOf(e1, p1),
      L2 = lineOf(e2, p2);
    if (!L1 || !L2 || e1.type !== 'line' || e2.type !== 'line')
      return log('Сопряжение двух объектов работает для отрезков (для полилинии — щёлкните два её сегмента)', true);
    const k = cornerOf(L1, p1, L2, p2);
    if (!k) return log('Отрезки параллельны', true);
    const u1 = k.k1.u,
      u2 = k.k2.u;
    const phi = Math.acos(clamp(dot(u1, u2), -1, 1));
    pushUndo();
    if (cham) {
      const T1 = add(k.X, mul(u1, d1)),
        T2 = add(k.X, mul(u2, d2));
      e1.a = k.k1.far;
      e1.b = T1;
      e2.a = k.k2.far;
      e2.b = T2;
      if (d1 > 0 || d2 > 0) addEntNoUndo({ type: 'line', a: T1, b: T2, layer: e1.layer });
    } else if (R <= 0) {
      e1.a = k.k1.far;
      e1.b = k.X;
      e2.a = k.k2.far;
      e2.b = k.X;
    } else {
      const tl = R / Math.tan(phi / 2);
      if (tl > dist(k.X, k.k1.far) || tl > dist(k.X, k.k2.far)) {
        undo();
        return log('Радиус не помещается', true);
      }
      const T1 = add(k.X, mul(u1, tl)),
        T2 = add(k.X, mul(u2, tl));
      const bis = nrm(add(u1, u2));
      const c = add(k.X, mul(bis, R / Math.sin(phi / 2)));
      e1.a = k.k1.far;
      e1.b = T1;
      e2.a = k.k2.far;
      e2.b = T2;
      let a0 = ang(sub(T1, c)),
        a1 = ang(sub(T2, c));
      if (sweepOf(a0, a1) > Math.PI) {
        const t = a0;
        a0 = a1;
        a1 = t;
      }
      addEntNoUndo({ type: 'arc', c, r: R, a0, a1, layer: e1.layer });
    }
    changed();
    return true;
  };
  return {
    name: cham ? 'chamfer' : 'fillet',
    base: () => null,
    noSnap: true,
    prompt: () =>
      ask === 'r'
        ? `Радиус сопряжения <${R}>:`
        : ask === 'd1'
          ? `Первое расстояние фаски <${d1}>:`
          : ask === 'd2'
            ? `Второе расстояние фаски <${d2}>:`
            : `${cham ? `Фаска (${d1}×${d2})` : `Сопряжение R${R}`}: ${first ? 'второй отрезок / сегмент' : 'первый отрезок или сегмент полилинии'} или [${cham ? 'Расстояния' : 'Радиус'}/Полилиния/${cham ? 'Сопряжение' : 'Фаска'}]:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'r') {
        R = mkFillet.r = Math.max(0, v);
        ask = null;
      } else if (ask === 'd1') {
        d1 = mkFillet.d1 = Math.max(0, v);
        ask = 'd2';
      } else if (ask === 'd2') {
        d2 = mkFillet.d2 = Math.max(0, v);
        ask = null;
      }
    },
    onInput(s) {
      if (kw(s, 'р', 'радиус', 'r')) {
        ask = 'r';
        return true;
      }
      if (kw(s, 'рас', 'расстояния', 'd')) {
        ask = 'd1';
        return true;
      }
      if (kw(s, 'ф', 'фаска', 'c')) {
        cham = true;
        return true;
      }
      if (kw(s, 'с', 'сопряжение', 'f')) {
        cham = false;
        return true;
      }
      if (kw(s, 'п', 'полилиния', 'p')) {
        allPl = true;
        log('Щёлкните полилинию — обработаются все углы');
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      const e = pickDraft(p, x => x.type === 'line' || x.type === 'pline');
      if (!e) {
        log('Нужен отрезок, полилиния, провод или труба', true);
        return;
      }
      if (allPl && e.type === 'pline') {
        const pts = e.pts.slice(),
          b = (e.b || []).slice();
        while (b.length < pts.length) b.push(0);
        pushUndo();
        let n = 0;
        for (let i = pts.length - (e.closed ? 1 : 2); i >= (e.closed ? 0 : 1); i--) {
          if (cham ? chamferVertex(pts, b, i, d1, d2) : filletVertex(pts, b, i, R, e.closed)) n++;
        }
        e.pts = pts;
        if (b.some(x => Math.abs(x) > 1e-9)) e.b = b;
        commitProxy(e);
        changed();
        log(`Обработано углов: ${n}`);
        allPl = false;
        return;
      }
      if (!first) {
        first = { e, p };
        return;
      }
      const r = apply(first.e, first.p, e, p);
      first = null;
      return;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (first) {
        const s = w2s(first.p);
        ctx.save();
        ctx.strokeStyle = C.snap;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 6, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  };
}
export function addEntNoUndo(e) {
  e.id = newId();
  e.layer = e.layer || S.cur;
  entsPush(e);
  return e;
}

/* ---------- break / explode / join ---------- */
function mkBreak() {
  return {
    name: 'break',
    noSnap: false,
    base: () => null,
    prompt: () => 'Разорвать в точке: укажите точку на отрезке, дуге или полилинии:',
    onPoint(p) {
      const e = pickDraft(p, x => ['line', 'arc', 'pline'].includes(x.type));
      if (!e) {
        log('Нужен отрезок, дуга или полилиния', true);
        return;
      }
      pushUndo();
      if (e.type === 'line') {
        const q = segPt(e.a, e.b, p);
        replaceEnt(e, [
          { type: 'line', a: e.a, b: q },
          { type: 'line', a: q, b: e.b }
        ]);
      } else if (e.type === 'arc') {
        const a = ang(sub(p, e.c));
        replaceEnt(e, [
          { type: 'arc', c: e.c, r: e.r, a0: e.a0, a1: a },
          { type: 'arc', c: e.c, r: e.r, a0: a, a1: e.a1 }
        ]);
      } else {
        const segs = plineSegs(e);
        let bi = 0,
          bd = Infinity;
        segs.forEach((sg, i) => {
          const d = primDist(sg, p);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        });
        const cp = bi + clamp(segParamOf(segs[bi], sg_near(segs[bi], p)), 0, 1);
        const N = segs.length;
        if (e.closed) {
          const open = {
            ...e,
            closed: false,
            pts: e.pts.concat([e.pts[0]]),
            b: e.b ? e.b.slice(0, e.pts.length).concat([0]) : undefined
          };
          const a = plineSub(open, cp, N),
            b = plineSub(open, 0, cp);
          replaceEnt(e, [
            mkPlineFrom(e, a.pts.concat(b.pts.slice(1)), a.b.slice(0, a.pts.length - 1).concat(b.b), false)
          ]);
        } else {
          const a = plineSub(e, 0, cp),
            b = plineSub(e, cp, N);
          replaceEnt(
            e,
            [mkPlineFrom(e, a.pts, a.b, false), mkPlineFrom(e, b.pts, b.b, false)].filter(x => x.pts.length > 1)
          );
        }
      }
      changed();
      log('Разорвано');
    },
    onEnter: () => 'end'
  };
}
function explodeEnts(es) {
  let n = 0;
  pushUndo();
  for (const e of es) {
    if (isPathObj(e) && e.pts.length > 2) {
      replaceEnt(e, explodePath(e));
      n++;
    } else if (e.type === 'pline') {
      replaceEnt(
        e,
        plineSegs(e).map(q => entsOfPrim(e, q))
      );
      n++;
    } else if (e.type === 'dim') {
      const g = dimGeom(e);
      replaceEnt(
        e,
        [...g.segs, ...g.ticks]
          .map(([a, b]) => ({ type: 'line', a, b }))
          .concat([{ type: 'text', p: g.tp, s: g.txt, h: DS.th, rot: g.rot }])
      );
      n++;
    }
  }
  changed();
  log(n ? `Расчленено объектов: ${n}` : 'Нечего расчленять (полилинии и размеры)');
}
function mkExplode() {
  if (S.sel.size) {
    explodeEnts(selEnts());
    return null;
  }
  return {
    name: 'explode',
    selecting: true,
    prompt: () => 'Выберите полилинии/размеры и нажмите Enter:',
    onEnter() {
      explodeEnts(selEnts());
      return 'end';
    }
  };
}
function asPath(e) {
  // list of directed pieces {a,b,bu}
  if (e.type === 'line') return [{ a: e.a, b: e.b, bu: 0 }];
  if (e.type === 'arc') {
    const sw = sweepOf(e.a0, e.a1);
    return [{ a: polar(e.c, e.a0, e.r), b: polar(e.c, e.a1, e.r), bu: Math.tan(sw / 4) }];
  }
  if (e.type === 'pline') return plineSegs(e).map(sg => ({ a: sg.p1, b: sg.p2, bu: sg.bu }));
  return null;
}
function joinEnts(es) {
  // wires, pipes, ducts…: pieces of one kind meeting end to end
  if (es.some(isPathObj)) {
    pushUndo();
    const k = joinPaths(es);
    changed();
    log(k ? `Соединено: ${k}` : 'Концы не сходятся (нужно ≤ 5 мм) или объекты разного вида', !k);
    if (es.every(isPathObj)) return;
  }
  const pool = es
    .filter(e => ['line', 'arc', 'pline'].includes(e.type) && !(e.type === 'pline' && e.closed))
    .map(e => ({ e, path: asPath(e) }));
  if (pool.length < 2) {
    log('Нужно минимум два отрезка/дуги/полилинии', true);
    return;
  }
  const tol = 0.5;
  const rev = p =>
    p
      .slice()
      .reverse()
      .map(s => ({ a: s.b, b: s.a, bu: -s.bu }));
  const made = [];
  pushUndo();
  while (pool.length) {
    let chain = pool.shift();
    const used = [chain.e];
    let path = chain.path.slice();
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const q = pool[i];
        const s = path[0].a,
          t = path[path.length - 1].b,
          qa = q.path[0].a,
          qb = q.path[q.path.length - 1].b;
        if (dist(t, qa) < tol) {
          path = path.concat(q.path);
        } else if (dist(t, qb) < tol) {
          path = path.concat(rev(q.path));
        } else if (dist(s, qb) < tol) {
          path = q.path.concat(path);
        } else if (dist(s, qa) < tol) {
          path = rev(q.path).concat(path);
        } else continue;
        used.push(q.e);
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (used.length < 2) continue;
    const closed = dist(path[0].a, path[path.length - 1].b) < tol;
    const pts = path.map(s => s.a);
    if (!closed) pts.push(path[path.length - 1].b);
    const b = path.map(s => s.bu);
    if (!closed) b.push(0);
    const o = mkPlineFrom(used[0], pts, b, closed);
    const i0 = S.ents.indexOf(used[0]);
    for (const u of used) {
      entsSplice(S.ents.indexOf(u), 1);
      selDel(u.id);
    }
    o.id = newId();
    entsSplice(Math.max(0, i0), 0, o);
    made.push(o);
  }
  changed();
  log(
    made.length
      ? `Соединено в полилиний: ${made.length}${made.some(m => m.closed) ? ' (есть замкнутые)' : ''}`
      : 'Концы не совпадают — соединять нечего',
    !made.length
  );
  if (!made.length) undo();
}
function mkJoin() {
  if (S.sel.size > 1) {
    joinEnts(selEnts());
    return null;
  }
  return {
    name: 'join',
    selecting: true,
    prompt: () => 'Выберите отрезки, дуги и полилинии с общими концами и нажмите Enter:',
    onEnter() {
      joinEnts(selEnts());
      return 'end';
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  offset: {
    command: { t: 'ПОДОБИЕ', m: mkOffset, a: ['o', 'offset', 'под', 'подобие', 'смещ', 'смещение'] },
    title: 'Подобие: копия объекта со смещением на расстояние или через точку · O / ПОДОБИЕ',
    icon: '<path d="M3 15L15 3"/><path d="M6 17L17 6" stroke-dasharray="2.5 2"/><path d="M11.5 13.5l2 2M14 11l2 2"/>'
  },
  array: {
    command: { t: 'МАССИВ', m: () => mkArray(), a: ['array', 'мас', 'массив'] },
    title: 'Массив: прямоугольный, круговой, по траектории · МАССИВ',
    icon: '<rect x="2.5" y="2.5" width="4" height="4"/><rect x="8" y="2.5" width="4" height="4"/><rect x="13.5" y="2.5" width="4" height="4"/><rect x="2.5" y="8" width="4" height="4"/><rect x="8" y="8" width="4" height="4" stroke-dasharray="1.5 1.2"/><rect x="2.5" y="13.5" width="4" height="4" stroke-dasharray="1.5 1.2"/>'
  },
  trimx: {
    command: { t: 'ОБРЕЗАТЬ', m: () => mkCut(false), a: ['tr', 'trimx', 'обр', 'обрезать'] },
    title: 'Обрезать (Shift — удлинить) · TR / ОБРЕЗАТЬ',
    icon: '<path d="M3 4l14 12"/><path d="M10 2v16"/><path d="M5.5 14.5l3-3" stroke-dasharray="1.6 1.6"/>'
  },
  extend: {
    command: { t: 'УДЛИНИТЬ', m: () => mkCut(true), a: ['ex', 'extend', 'удл', 'удлинить'] },
    title: 'Удлинить (Shift — обрезать) · EX / УДЛИНИТЬ',
    icon: '<path d="M17 2v16"/><path d="M3 10h8"/><path d="M11 10h6" stroke-dasharray="1.8 1.6"/><path d="M14 7.5l3 2.5-3 2.5"/>'
  },
  fillet: {
    command: { t: 'СОПРЯЖЕНИЕ', m: () => mkFillet(false), a: ['f', 'fillet', 'сопр', 'сопряжение', 'скругл'] },
    title: 'Сопряжение (скругление) · F / СОПРЯЖЕНИЕ',
    icon: '<path d="M3 17V9a6 6 0 0 1 6-6h8"/>'
  },
  chamfer: {
    command: { t: 'ФАСКА', m: () => mkFillet(true), a: ['cha', 'chamfer', 'фас', 'фаска'] },
    title: 'Фаска · CHA / ФАСКА',
    icon: '<path d="M3 17V8l5-5h9"/>'
  },
  break: {
    command: { t: 'РАЗОРВАТЬ', m: mkBreak, a: ['br', 'break', 'разорв', 'разорвать'] },
    title: 'Разорвать в точке · BR / РАЗОРВАТЬ',
    icon: '<path d="M2 10h6M12 10h6"/><path d="M8.5 6l2.5 8"/>'
  },
  explode: {
    command: { t: 'РАСЧЛЕНИТЬ', m: mkExplode, a: ['x', 'explode', 'расч', 'расчленить'] },
    title: 'Расчленить · X / РАСЧЛЕНИТЬ',
    icon: '<path d="M6 6L3 3M14 6l3-3M6 14l-3 3M14 14l3 3"/><rect x="7" y="7" width="6" height="6"/>'
  },
  join: {
    command: { t: 'СОЕДИНИТЬ', m: mkJoin, a: ['j', 'join', 'соед', 'соединить'] },
    title: 'Соединить в полилинию · J / СОЕДИНИТЬ',
    icon: '<path d="M3 14l5-6M12 8l5 6"/><circle cx="10" cy="7" r="1.6"/>'
  }
});

