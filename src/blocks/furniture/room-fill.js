/**
 * blocks/furniture/room-fill
 *
 * Отделка помещения одним щелчком (команда ПОМЕЩЕНИЕ): внутри помещения создаются пол с пирогом, потолок,
 * отделка сторон стен, обращённых в помещение, и плинтус по периметру с разрывами в дверных проёмах.
 * То, что уже есть, не трогается: пол и потолок не дублируются, уже отделанные стороны стен сохраняют свою
 * отделку. Всё созданное — обычные элементы, дальше настраиваются вручную.
 */
import { S, ensureLayer, uiHooks } from '../../core/document.js';
import { add, dist, dot, inPoly, mul, nrm, polyArea, polyCentroid, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, newId } from '../../core/model-api.js';
import { query, queryAny } from '../../core/query.js';
import { floorLayersOf, floorSrcOf, getProf, opInfo, roomAt, roomFloorPolyAt, wallInfo } from '../building/index.js';
import { defineTools, kw } from '../commands/index.js';
import { FINM, TRIMK } from '../finishes/index.js';
import { log } from '../uikit/index.js';
import { drawEnt } from '../view2d/index.js';

const RF_FLOOR = { tile: 'Плитка', lam: 'Ламинат', eng: 'Инженерная доска', vinyl: 'Кварцвинил', wet: 'Мокрая зона' };
const RF_CEIL = { stretch: 'Натяжной', gkl: 'ГКЛ', slab: 'Покраска по плите' };
function rfCfg() {
  if (!S.x.roomFill)
    S.x.roomFill = { floor: 'lam', ceil: 'stretch', walls: true, wallK: 'paint', col: '#f1f0ea', plinth: true };
  return S.x.roomFill;
}
const nextId = () => newId();
/** Fills the room at p; returns what was made. */
function fillRoom(p, cfg = rfCfg()) {
  const poly0 = cfg.op && cfg.op !== 'wall' && uiHooks.zoneOutlineAt ? uiHooks.zoneOutlineAt(p, cfg.op) : null;
  const r = poly0 ? { poly: poly0 } : roomAt(p);
  if (!r) return null;
  let poly = r.poly;
  if (polyArea(poly) < 0) poly = poly.slice().reverse();
  const made = { floor: 0, ceil: 0, walls: 0, plinth: 0 };
  const inside = q => inPoly(q, poly);
  // the floor goes on inside the islands of the room (a closet of walls inside it); the ceiling, the finish and the plinth take the outline
  let floorPoly = poly;
  if (cfg.floor) {
    const fp = poly0 ? uiHooks.zoneOutlineAt(p, cfg.op, true) : roomFloorPolyAt(p);
    if (fp && fp.length > 2) floorPoly = polyArea(fp) < 0 ? fp.slice().reverse() : fp;
  }
  pushUndo();
  // floor
  if (cfg.floor && !queryAny('floorz', e => e.pts && inside(polyCentroid(e.pts)))) {
    const wet = cfg.floor === 'wet';
    entsPush({
      id: nextId(),
      type: 'floorz',
      pts: floorPoly.map(q => ({ ...q })),
      ...(p ? { src: floorSrcOf(p, cfg.op, floorPoly) } : {}),
      pre: cfg.floor,
      name: '',
      ffl: wet ? -10 : 0,
      wet,
      layers: floorLayersOf(cfg.floor),
      slope: { mode: 'auto', i: 1.5 },
      layer: ensureLayer('Полы')
    });
    made.floor = 1;
  }
  // ceiling
  if (cfg.ceil && !queryAny('ceil', e => e.pts && inside(polyCentroid(e.pts)))) {
    const k = cfg.ceil;
    entsPush({
      id: nextId(),
      type: 'ceil',
      kind: k,
      pts: poly.map(q => ({ ...q })),
      z: k === 'slab' ? S.ceil : k === 'gkl' ? S.ceil - 100 : S.ceil - 50,
      gap: 50,
      sys: 'П112',
      layers: 1,
      sheet: 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
      fin: { col: cfg.col || '#f1f0ea' },
      layer: ensureLayer('Потолки')
    });
    made.ceil = 1;
  }
  // wall sides facing the room (kept if already finished)
  if (cfg.walls)
    for (const w of query('wall')) {
      const wi = wallInfo(w);
      for (const sd of [1, -1]) {
        const key = sd > 0 ? 'fa' : 'fb';
        // the part of this side that faces the room, sampled every 50 mm
        const N = Math.max(4, Math.ceil(wi.L / 50));
        let x0 = null,
          x1 = null,
          hits = 0;
        for (let i = 0; i <= N; i++) {
          const t = (wi.L * i) / N;
          const m = add(add(w.a, mul(wi.u, t)), mul(wi.n, sd * (w.th / 2 + 40)));
          if (!inside(m)) continue;
          hits++;
          if (x0 == null) x0 = t;
          x1 = t;
        }
        if (hits < 2) continue;
        if (hits >= N - 1) {
          // the whole side: side finish, kept if already set
          if (w[key]) continue;
          w[key] = { k: cfg.wallK || 'paint', ral: '', col: cfg.col || '#f1f0ea' };
          made.walls++;
          continue;
        }
        // a shared wall: a finishing zone over this room's part only
        if (w[key] || (w.zones || []).some(z => z.side === sd && z.x1 > x0 && z.x0 < x1)) continue;
        w.zones = w.zones || [];
        w.zones.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          side: sd,
          x0: Math.round(x0),
          x1: Math.round(x1),
          z0: 0,
          z1: Math.round(w.h || S.ceil),
          k: cfg.wallK || 'paint',
          ral: '',
          col: cfg.col || '#f1f0ea',
          th: (FINM[cfg.wallK || 'paint'] || {}).th || 0,
          mount: 'surface'
        });
        made.walls++;
      }
    }
  // skirting along the room outline, broken at the doors
  if (cfg.plinth && TRIMK.plinth) {
    const K = TRIMK.plinth;
    const doors = query('door').map(opInfo).filter(Boolean);
    // a run of short edges turning a little each time is the face of a curved wall: one flexible skirting along it
    const N = poly.length;
    const turn = i => {
      const a = poly[(i - 1 + N) % N],
        b = poly[i],
        c = poly[(i + 1) % N];
      const u = nrm(sub(b, a)),
        v = nrm(sub(c, b));
      return Math.abs(Math.atan2(u.x * v.y - u.y * v.x, dot(u, v)));
    };
    const curved = new Set();
    for (let i = 0; i < N; i++) {
      const L = dist(poly[i], poly[(i + 1) % N]);
      if (L < 400 && (turn(i) < 0.21 || turn((i + 1) % N) < 0.21) && turn(i) > 0.002) curved.add(i);
    }
    const runs = [],
      used = new Set();
    for (let i = 0; i < N; i++) {
      if (!curved.has(i) || curved.has((i - 1 + N) % N)) continue;
      const pts = [poly[i]],
        ks = [];
      let k = i;
      while (curved.has(k) && pts.length <= N) {
        pts.push(poly[(k + 1) % N]);
        ks.push(k);
        k = (k + 1) % N;
      }
      runs.push(pts);
      if (pts.length > 2) ks.forEach(x => used.add(x));
    }
    for (const pts of runs)
      if (pts.length > 2) {
        entsPush({
          id: nextId(),
          type: 'trim',
          kind: 'plinth',
          prof: K.prof,
          zone: K.zone,
          z: 0,
          side: 'L',
          closed: false,
          flex: true,
          pts,
          color: getProf(K.prof, 'trim').color,
          layer: ensureLayer('Переходные элементы')
        });
        made.plinth++;
      }
    for (let i = 0; i < poly.length; i++) {
      if (used.has(i)) continue;
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const L = dist(a, b);
      if (L < 60) continue;
      const u = nrm(sub(b, a));
      let segs = [[0, L]];
      for (const I of doors)
        for (const sd of [1, -1]) {
          const f0 = add(I.s0, mul(I.wi.n, sd * I.h)),
            f1 = add(I.s1, mul(I.wi.n, sd * I.h));
          const off = q => Math.abs((q.x - a.x) * u.y - (q.y - a.y) * u.x);
          if (off(f0) > 30 || off(f1) > 30) continue;
          const t0 = Math.min(dot(sub(f0, a), u), dot(sub(f1, a), u)),
            t1 = Math.max(dot(sub(f0, a), u), dot(sub(f1, a), u));
          if (t1 < 0 || t0 > L) continue;
          segs = segs.flatMap(([x, y]) =>
            t1 <= x || t0 >= y
              ? [[x, y]]
              : [
                  [x, t0],
                  [t1, y]
                ].filter(([p_, q_]) => q_ - p_ > 50)
          );
        }
      for (const [x, y] of segs) {
        entsPush({
          id: nextId(),
          type: 'trim',
          kind: 'plinth',
          prof: K.prof,
          zone: K.zone,
          z: 0,
          side: 'L',
          closed: false,
          pts: [add(a, mul(u, x)), add(a, mul(u, y))],
          color: getProf(K.prof, 'trim').color,
          layer: ensureLayer('Переходные элементы')
        });
        made.plinth++;
      }
    }
  }
  changed();
  return { ...made, area: Math.abs(polyArea(poly)) / 1e6 };
}
function mkRoomFill() {
  const c = rfCfg();
  const nm = () =>
    `пол ${c.floor ? RF_FLOOR[c.floor] : 'нет'}, потолок ${c.ceil ? RF_CEIL[c.ceil] : 'нет'}, стены ${c.walls ? 'покраска' : 'нет'}, плинтус ${c.plinth ? 'да' : 'нет'}`;
  return {
    name: 'roomfill',
    base: () => null,
    prompt: () =>
      `Отделка помещения (${nm()}, проёмы: ${(uiHooks.zoneOps || {})[c.op || 'wall'] || 'по грани стены'}): щёлкните внутри помещения [Пол/Потолок/Стены/Плинтус/Проёмы]:`,
    onInput(s) {
      if (kw(s, 'проёмы', 'op') || kw(s, 'проемы', 'op')) {
        const ks = Object.keys(uiHooks.zoneOps || { wall: 1 });
        c.op = ks[(ks.indexOf(c.op || 'wall') + 1) % ks.length];
        return true;
      }
      if (kw(s, 'пол', 'f')) {
        const ks = [...Object.keys(RF_FLOOR), ''];
        c.floor = ks[(ks.indexOf(c.floor) + 1) % ks.length];
        return true;
      }
      if (kw(s, 'потолок', 'c')) {
        const ks = [...Object.keys(RF_CEIL), ''];
        c.ceil = ks[(ks.indexOf(c.ceil) + 1) % ks.length];
        return true;
      }
      if (kw(s, 'стены', 'w')) {
        c.walls = !c.walls;
        return true;
      }
      if (kw(s, 'плинтус', 'p')) {
        c.plinth = !c.plinth;
        return true;
      }
      return false;
    },
    onPoint(p) {
      const r = fillRoom(p, c);
      if (!r) {
        log('Здесь не найдено замкнутое помещение: щёлкните внутри контура стен', true);
        return;
      }
      log(
        `Помещение ${r.area.toFixed(2).replace('.', ',')} м²: ${r.floor ? 'пол' : 'пол уже был'}, ${r.ceil ? 'потолок' : 'потолок уже был'}, отделано сторон стен: ${r.walls}, плинтус: ${r.plinth} уч.`
      );
    },
    onEnter: () => 'end',
    preview(cur) {
      const r = roomAt(cur);
      if (r) drawEnt({ type: 'pline', pts: r.poly, closed: true }, 'ghost');
    }
  };
}
defineTools({
  roomfill: {
    command: { t: 'ПОМЕЩЕНИЕ', m: mkRoomFill, a: ['roomfill', 'помещение', 'отделкапомещения'] },
    title: 'Отделка помещения: пол, потолок, стены и плинтус одним щелчком · ПОМЕЩЕНИЕ',
    icon: '<rect x="3" y="3" width="14" height="14"/><path d="M3 13l4-3 4 3 6-4" class="t"/><path d="M6 17v-2M10 17v-2M14 17v-2" class="t"/>',
    help: 'Щёлкните внутри помещения: появятся пол с пирогом, потолок, покраска сторон стен и плинтус. Уже существующие пол, потолок и отделка не заменяются; всё созданное дальше настраивается вручную.'
  }
});
