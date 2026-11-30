import { kw, selEnts } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { pathLen } from './entities.js';
import { commitProxy, isPathObj, pathProxy } from './path-objects.js';
import { hasB } from './polyline.js';
import { relinkWires } from '../routing/engineering-data.js';
import { log } from '../uikit/messages.js';
import { entCross, pickAt } from '../view2d/picking.js';
import { drawEnt, ghostSeg, infLine } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { S, pickable } from '../../core/document.js';
import { mapEnt, mapOffGroup, samplePts } from '../../core/entity-geometry.js';
import { C, TAU, ctx } from '../../core/env.js';
import { P, add, ang, dist, dot, fmt, mul, nrm, polar, sub, sweepOf } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, newId } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { groupName } from '../../ui/browser-panel.js';

/**
 * blocks/drafting/modify-commands
 *
 * Modify commands: mirror, scale, stretch, lengthen, match properties.
 */

















/* ---------------- commands: modify ---------------- */
function reflectFn(a, b) {
  const u = nrm(sub(b, a));
  return q => {
    const d = sub(q, a);
    const t = dot(d, u);
    return add(a, sub(mul(u, 2 * t), d));
  };
}
function mirrorEnt(e, f, th) {
  const n = JSON.parse(JSON.stringify(e));
  const dA = e.rot != null ? 2 * th - 2 * (e.rot || 0) : 0;
  const m = mapEnt(e, f, dA);
  Object.assign(n, m);
  if (m._off) Object.defineProperty(n, '_off', { value: true, enumerable: false });
  const X = XT[e.type];
  if (X && X.mirror) X.mirror(n, e, f, th);
  return n;
}
function mkMirror() {
  let a = null,
    keepAsk = false,
    b = null;
  const apply = keep => {
    const f = reflectFn(a, b),
      th = ang(sub(b, a));
    const es = selEnts();
    const ids = new Set(es.map(e => e.id));
    pushUndo();
    const created = [];
    const idMap = new Map();
    const walls = new Map();
    const put = (e, n) => {
      if (keep) {
        n.id = newId();
        idMap.set(e.id, n.id);
        created.push(n);
      } else Object.assign(e, n);
      if (e.type === 'wall') walls.set(e.id, keep ? n : e);
    };
    const hole = e => !!(XT[e.type] && XT[e.type].mapOffGroup);
    const free = es.filter(
      e => !((e.type === 'door' || e.type === 'window' || (XT[e.type] && XT[e.type].hosted)) && ids.has(e.host))
    );
    for (const e of free) if (!hole(e)) put(e, mirrorEnt(e, f, th));
    // the openings are placed after the walls: each stands on the wall under its new place; none, or taken (by the final places of the group) — skipped
    const pairs = free.filter(hole).map(e => [e, mirrorEnt(e, f, th)]);
    const msgs = mapOffGroup(pairs, keep ? null : ids);
    const offs = new Map();
    pairs.forEach((pr, i) => {
      if (msgs[i]) offs.set(msgs[i], (offs.get(msgs[i]) || 0) + 1);
      else put(pr[0], pr[1]);
    });
    for (const e of query(['door', 'window'], null, es))
      if (ids.has(e.host)) {
        const w = walls.get(e.host);
        if (!w) continue;
        const o = keep ? JSON.parse(JSON.stringify(e)) : e;
        const L = dist(w.a, w.b);
        o.t = L - e.t;
        o.hand = !e.hand;
        if (keep) {
          o.id = newId();
          o.host = w.id;
          created.push(o);
        }
      }
    for (const [m, k] of offs) log(k > 1 ? `${m} (${k})` : m, true);
    for (const n of created) entsPush(n);
    try {
      relinkWires();
    } catch (err) {}
    changed();
    log(keep ? `Отражено с сохранением исходных: ${created.length}` : 'Объекты отражены');
    return 'end';
  };
  const c = {
    name: 'mirror',
    selecting: S.sel.size === 0,
    base: () => a,
    prompt: () =>
      c.selecting
        ? 'Выберите объекты и нажмите Enter:'
        : !a
          ? 'Первая точка оси отражения:'
          : !b
            ? 'Вторая точка оси отражения:'
            : 'Удалить исходные объекты? [Да/Нет] <Нет>:',
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      if (!b) {
        if (dist(p, a) < 1e-9) return;
        b = p;
        keepAsk = true;
        return;
      }
    },
    onInput(s) {
      if (b && kw(s, 'д', 'да', 'y', 'yes')) return apply(false);
      if (b && kw(s, 'н', 'нет', 'n', 'no')) return apply(true);
      return false;
    },
    onEnter() {
      if (c.selecting) {
        if (!S.sel.size) return 'end';
        c.selecting = false;
        return;
      }
      if (b) return apply(true);
      return 'end';
    },
    preview(cur) {
      if (!a) return;
      const bb = b || cur;
      if (dist(a, bb) < 1e-6) return;
      const f = reflectFn(a, bb),
        th = ang(sub(bb, a));
      ctx.save();
      ctx.strokeStyle = C.track;
      ctx.setLineDash([8, 4, 2, 4]);
      ctx.lineWidth = 1;
      infLine(a, nrm(sub(bb, a)), false);
      ctx.restore();
      selEnts().forEach(e => {
        if (e.type !== 'door' && e.type !== 'window') drawEnt(mirrorEnt(e, f, th), 'ghost');
      });
    }
  };
  return c;
}
function scaleEnt(e, B, k) {
  const f = q => add(B, mul(sub(q, B), k));
  const n = mapEnt(e, f, 0);
  if (e.type === 'circle' || e.type === 'arc') n.r = e.r * k;
  if (e.type === 'text') {
    if (e.anno) n.ph = (e.ph || 3.5) * k;
    else n.h = (e.h || 100) * k;
  }
  if (e.type === 'rdim') n.r = e.r * k;
  return n;
}
function mkScale() {
  let B = null,
    ref = null,
    refL = null,
    ask = null;
  const apply = k => {
    if (!(k > 0)) return;
    pushUndo();
    for (const e of selEnts()) {
      if (e.type === 'door' || e.type === 'window') continue;
      Object.assign(e, scaleEnt(e, B, k));
    }
    try {
      relinkWires();
    } catch (err) {}
    changed();
    log(`Масштаб ${fmt(k)}`);
    return 'end';
  };
  const c = {
    name: 'scale',
    selecting: S.sel.size === 0,
    base: () => (ask === 'r2' ? ref : B),
    prompt: () =>
      c.selecting
        ? 'Выберите объекты и нажмите Enter:'
        : !B
          ? 'Базовая точка:'
          : ask === 'r1'
            ? 'Опорная длина: первая точка (или число):'
            : ask === 'r2'
              ? 'Опорная длина: вторая точка:'
              : ask === 'rn'
                ? 'Новая длина (точка или число):'
                : 'Коэффициент масштаба (точкой: 1000 мм от базы = 1) или [Опорный отрезок]:',
    onPoint(p) {
      if (!B) {
        B = p;
        return;
      }
      if (ask === 'r1') {
        ref = p;
        ask = 'r2';
        return;
      }
      if (ask === 'r2') {
        refL = dist(ref, p);
        ask = 'rn';
        return;
      }
      if (ask === 'rn') return apply(dist(B, p) / refL);
      return apply(dist(B, p) / 1000);
    },
    hasValue: () => !!B,
    onValue(v) {
      if (ask === 'r1') {
        refL = v;
        ask = 'rn';
        return;
      }
      if (ask === 'rn') return apply(v / refL);
      if (!ask) return apply(v);
    },
    onInput(s) {
      if (B && !ask && kw(s, 'о', 'опорный', 'r')) {
        ask = 'r1';
        return true;
      }
      return false;
    },
    onEnter() {
      if (c.selecting) {
        if (!S.sel.size) return 'end';
        c.selecting = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (!B || ask) return;
      const k = dist(B, cur) / 1000;
      if (k > 0)
        selEnts().forEach(e => {
          if (e.type !== 'door' && e.type !== 'window') drawEnt(scaleEnt(e, B, k), 'ghost');
        });
      ghostSeg(B, cur);
    }
  };
  return c;
}
function stretchEnt(e, r, d) {
  const m = stretchEnt0(e, r, d);
  return m && JSON.stringify(m) !== JSON.stringify(e) ? m : null;
}
function stretchEnt0(e, r, d) {
  const inR = p => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
  const mv = p => (inR(p) ? add(p, d) : p);
  const n = JSON.parse(JSON.stringify(e));
  if (e.type === 'line' || e.type === 'wall' || e.type === 'dim' || (XT[e.type] && e.a && e.b && !e.pts)) {
    if (e.a) n.a = mv(e.a);
    if (e.b) n.b = mv(e.b);
    if (e.loc && e.type === 'dim') {
      if (inR(e.a) && inR(e.b)) n.loc = add(e.loc, d);
    }
    return n;
  }
  if (Array.isArray(e.pts) && e.pts.length && typeof e.pts[0].x === 'number') {
    n.pts = e.pts.map(p => {
      const q = mv(p);
      if (p.z != null) q.z = p.z;
      return q;
    });
    return n;
  }
  const sp = samplePts(e);
  if (sp.length && sp.every(inR)) return mapEnt(e, p => add(p, d), 0);
  return null;
}
function mkStretch() {
  let c1 = null,
    c2 = null,
    B = null;
  const R = () => ({
    x0: Math.min(c1.x, c2.x),
    x1: Math.max(c1.x, c2.x),
    y0: Math.min(c1.y, c2.y),
    y1: Math.max(c1.y, c2.y)
  });
  return {
    name: 'stretch',
    base: () => B || c1,
    prompt: () =>
      !c1
        ? 'Растянуть: первый угол секущей рамки (захватите концы, которые нужно сдвинуть):'
        : !c2
          ? 'Второй угол рамки:'
          : !B
            ? 'Базовая точка:'
            : 'Вторая точка (или длина):',
    onPoint(p) {
      if (!c1) {
        c1 = p;
        return;
      }
      if (!c2) {
        c2 = p;
        return;
      }
      if (!B) {
        B = p;
        return;
      }
      const d = sub(p, B),
        r = R();
      pushUndo();
      let n = 0;
      for (const e of S.ents) {
        if (!pickable(e) || e.type === 'door' || e.type === 'window') continue;
        const m = stretchEnt(e, r, d);
        if (m) {
          Object.assign(e, m);
          n++;
        }
      }
      try {
        relinkWires();
      } catch (err) {}
      changed();
      log(`Изменено объектов: ${n}`);
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (c1 && !c2) {
        const a = w2s(c1),
          b = w2s(cur);
        ctx.save();
        ctx.strokeStyle = C.crS;
        ctx.fillStyle = C.crF;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (c2) {
        const r = R();
        const a = w2s(P(r.x0, r.y1)),
          b = w2s(P(r.x1, r.y0));
        ctx.save();
        ctx.strokeStyle = C.crS;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1;
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.restore();
      }
      if (B) {
        const d = sub(cur, B),
          r = R();
        for (const e of S.ents) {
          if (!pickable(e) || e.type === 'door' || e.type === 'window') continue;
          if (!entCross(e, r)) continue;
          const m = stretchEnt(e, r, d);
          if (m) drawEnt(m, 'ghost');
        }
        ghostSeg(B, cur);
      }
    }
  };
}
function mkLengthen() {
  let mode = mkLengthen.m || 'de',
    val = mkLengthen.v ?? 100,
    ask = null;
  const doIt = p => {
    const e0 = pickAt(
      p,
      x => x.type === 'line' || x.type === 'arc' || (x.type === 'pline' && !x.closed && !hasB(x)) || isPathObj(x)
    );
    const e = e0 && isPathObj(e0) ? pathProxy(e0) : e0;
    if (!e) {
      log('Укажите отрезок, дугу или открытую полилинию у того конца, который меняем', true);
      return;
    }
    pushUndo();
    if (e.type === 'line' || e.type === 'pline') {
      const P_ = e.type === 'line' ? [e.a, e.b] : e.pts;
      const atEnd = dist(p, P_[P_.length - 1]) < dist(p, P_[0]);
      const i = atEnd ? P_.length - 1 : 0,
        j = atEnd ? P_.length - 2 : 1;
      const u = nrm(sub(P_[i], P_[j]));
      const cl = dist(P_[i], P_[j]);
      const tot = e.type === 'line' ? cl : pathLen(P_);
      let d = mode === 'de' ? val : mode === 'pe' ? tot * (val / 100 - 1) : val - tot;
      if (cl + d < 1) {
        log('Сегмент стал бы нулевым', true);
        return;
      }
      const q = add(P_[i], mul(u, d));
      if (e.type === 'line') {
        if (atEnd) e.b = q;
        else e.a = q;
      } else {
        e.pts[i] = q;
        commitProxy(e);
      }
    } else {
      const p0 = polar(e.c, e.a0, e.r),
        p1 = polar(e.c, e.a1, e.r);
      const atEnd = dist(p, p1) < dist(p, p0);
      const sw = sweepOf(e.a0, e.a1),
        tot = sw * e.r;
      let d = mode === 'de' ? val : mode === 'pe' ? tot * (val / 100 - 1) : val - tot;
      const da = d / e.r;
      if (sw + da <= 1e-4 || sw + da >= TAU) {
        log('Дугу так изменить нельзя', true);
        return;
      }
      if (atEnd) e.a1 = e.a1 + da;
      else e.a0 = e.a0 - da;
    }
    changed();
  };
  return {
    name: 'lengthen',
    base: () => null,
    noDyn: true,
    prompt: () =>
      ask
        ? mode === 'de'
          ? 'Приращение длины:'
          : mode === 'pe'
            ? 'Процент от длины:'
            : 'Полная длина:'
        : `Укажите объект у изменяемого конца · ${mode === 'de' ? 'приращение ' + fmt(val) : mode === 'pe' ? fmt(val) + ' %' : 'полная длина ' + fmt(val)} или [Приращение/Процент/Всего]:`,
    hasValue: () => !!ask,
    onValue(v) {
      val = mkLengthen.v = v;
      ask = null;
    },
    onPoint(p) {
      if (ask) return;
      doIt(p);
    },
    onInput(s) {
      if (kw(s, 'п', 'приращение', 'de')) {
        mode = mkLengthen.m = 'de';
        ask = 1;
        return true;
      }
      if (kw(s, 'пр', 'процент', 'p')) {
        mode = mkLengthen.m = 'pe';
        ask = 1;
        return true;
      }
      if (kw(s, 'в', 'всего', 't')) {
        mode = mkLengthen.m = 'to';
        ask = 1;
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
    }
  };
}
function mkMatchProp() {
  let src = null;
  return {
    name: 'matchprop',
    base: () => null,
    noDyn: true,
    prompt: () =>
      !src
        ? 'Выберите исходный объект:'
        : 'Выберите объекты, которым передать свойства (слой; у текстов — высоту, у штриховок — образец) · Enter — готово:',
    onPoint(p) {
      const e = pickAt(p, () => true);
      if (!e) return;
      if (!src) {
        src = e;
        log('Источник: ' + groupName(e) + ' · слой ' + e.layer);
        return;
      }
      pushUndo();
      e.layer = src.layer;
      if (src.type === 'text' && e.type === 'text') {
        for (const k of ['h', 'ph', 'anno', 'font', 'bold', 'ital', 'align', 'wf', 'ls'])
          if (src[k] !== undefined) e[k] = src[k];
      }
      if (src.type === 'hatch' && e.type === 'hatch') {
        e.pat = src.pat;
        e.ang = src.ang;
        e.sc = src.sc;
      }
      changed();
    },
    onEnter: () => 'end'
  };
}

/* ---------- tools ---------- */
defineTools({
  mirror: {
    command: { t: 'ЗЕРКАЛО', m: mkMirror, a: ['mi', 'mirror', 'зер', 'зеркало'] },
    title: 'Зеркало · ЗЕРКАЛО / MI',
    icon: '<path d="M10 2v16" stroke-dasharray="2 2"/><path d="M8 5L3 15h5zM12 5l5 10h-5z"/>',
    help: 'Зеркало: выберите объекты, две точки оси. Enter — оставить исходные, [Да] — удалить их.'
  },
  scale: {
    command: { t: 'МАСШТАБ', m: mkScale, a: ['sc', 'scale', 'масш', 'масштаб'] },
    title: 'Масштаб · МАСШТАБ / SC',
    icon: '<rect x="2.5" y="9.5" width="8" height="8"/><path d="M6 6V2.5h11.5V14H14M11 9l5-5M12.5 4H16v3.5"/>',
    help: 'Масштаб: базовая точка и коэффициент. [Опорный отрезок] — по известной и новой длине.'
  },
  stretch: {
    command: { t: 'РАСТЯНУТЬ', m: mkStretch, a: ['s', 'stretch', 'раст', 'растянуть'] },
    title: 'Растянуть · РАСТЯНУТЬ / S',
    icon: '<path d="M2 15h6l4-8h6" /><rect x="9" y="4" width="9" height="12" stroke-dasharray="2 2"/><path d="M13 10h4M15 8l2 2-2 2"/>',
    help: 'Растянуть: секущая рамка вокруг концов, базовая и вторая точки. Концы внутри рамки сдвигаются, объекты целиком внутри — переносятся.'
  },
  lengthen: {
    command: { t: 'УВЕЛИЧИТЬ', m: mkLengthen, a: ['len', 'lengthen', 'увеличить', 'увел'] },
    title: 'Увеличить (изменить длину) · УВЕЛИЧИТЬ / LEN',
    icon: '<path d="M3 13h9"/><path d="M12 13h5" stroke-dasharray="1.6 1.6"/><path d="M15 10.5l2.5 2.5-2.5 2.5"/>',
    help: 'Увеличить: щёлкните у изменяемого конца. [Приращение]/[Процент]/[Всего].'
  },
  matchprop: {
    command: { t: 'КОПСВ', m: mkMatchProp, a: ['ma', 'matchprop', 'копсв', 'копироватьсв'] },
    title: 'Копировать свойства · КОПСВ / MA',
    icon: '<path d="M3 17l7-7M10 10l2-2 3 3-2 2zM13 5l2-2 3 3-2 2"/>',
    help: 'Копировать свойства: исходный объект, затем объекты-получатели.'
  }
});

