/**
 * blocks/building/structure/revision-hatches.js
 *
 * Revision (access) hatches: frames, reach of hatches, which elements need access, hatch views and
 * specification.
 */
import { S, ensureLayer, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { $, C, D2R, ctx } from '../../../core/env.js';
import { P, add, clamp, dist, dot, inPoly, mid, mul, nrm, segPt, sub } from '../../../core/geom.js';
import { addEnt, changed } from '../../../core/history.js';
import { MB, mitreRing } from '../../../core/mesh.js';
import { queryFirst } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { groupName } from '../../../ui/browser-panel.js';
import { selectAndShow } from '../../../ui/side-panel.js';
import { themeState } from '../../../ui/theme.js';
import { defineTools } from '../../commands/index.js';
import { addEntNoUndo } from '../../drafting/index.js';
import { pipeZ, portsOf } from '../../plumbing/index.js';
import { LP, devF, devS } from '../../routing/index.js';
import { cR, esc, log, xGroups } from '../../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { openViews } from '../../views/index.js';
import { floorAt } from '../slabs/floors.js';
import { allEnts, lvMark } from '../slabs/levels.js';
import { slabUnder } from '../slabs/second-light.js';
import { computeType, isKnauf, typeOf } from '../walls/wall-types.js';
import { byId, wallInfo } from '../walls/walls.js';

/* ревизионные люки: стена / короб ГКЛ / экран ванны / пол / потолок.
   Влияют на каркас и раскрой ГКЛ, проверяют доступ к узлам, дают по умолчанию 3D-вид узла с разносом частей и спецификацией. */
var HTK = {
  tile: {
    n: 'Невидимый под плитку, нажимной (алюм. рамка, дверца ГКЛВ)',
    fin: 'tile',
    planes: ['wall', 'box', 'fix', 'ceil'],
    D: 25
  },
  paint: { n: 'Невидимый под покраску (дверца ГКЛ, нажимной)', fin: 'paint', planes: ['wall', 'box', 'ceil'], D: 12.5 },
  plastic: { n: 'Пластиковый белый накладной (защёлка)', fin: 'none', planes: ['wall', 'box', 'fix', 'ceil'], D: 8 },
  metal: { n: 'Стальной окрашенный накладной (замок под ключ)', fin: 'none', planes: ['wall', 'box', 'ceil'], D: 10 },
  magnet: { n: 'Съёмная панель на магнитах (экран ванны)', fin: 'tile', planes: ['fix', 'box'], D: 12 },
  floor: { n: 'Напольный под плитку (газлифты, до 300 кг/м²)', fin: 'tile', planes: ['floor'], D: 60 }
};
var HT_SIZES = [
  [200, 200],
  [300, 300],
  [300, 400],
  [400, 400],
  [400, 600],
  [500, 500],
  [600, 600],
  [600, 800],
  [600, 1200]
];
var HT_OPEN = { push: 'нажимной (push)', hinge: 'на петлях', lift: 'съёмный', gas: 'на газлифтах' };
function htName() {
  const used = new Set(
    allEnts()
      .filter(e => e.type === 'rhatch')
      .map(e => e.name)
  );
  let k = 1;
  while (used.has('ЛР-' + k)) k++;
  return 'ЛР-' + k;
}
function cladDepth(w, side) {
  try {
    const ct = computeType(typeOf(w));
    const L = side > 0 ? ct.layers : ct.layers.slice().reverse();
    let d = 0;
    for (const l of L) {
      if (l.frame) return d;
      d += l.th;
    }
    return 40;
  } catch (err) {
    return 40;
  }
}
// frame of the hatch: o (centre on the finished face, plan), u along, n outward; z0 bottom (wall) / surface (floor, ceiling)
export function hatchFrame(e) {
  const pl = e.plane;
  if (pl === 'wall') {
    const w = byId(e.host);
    if (!w || w.type !== 'wall') return null;
    const wi = wallInfo(w);
    const t = dot(sub(e.p, w.a), wi.u);
    const sd = e.side || 1;
    const n = mul(wi.n, sd);
    const o = add(add(w.a, mul(wi.u, t)), mul(n, w.th / 2));
    return { o, u: P(-n.y, n.x), n, t, z0: e.z, host: w, D: isKnauf(w) ? cladDepth(w, sd) : 40, vert: true };
  }
  if (pl === 'box') {
    const g = byId(e.host);
    if (!g || g.type !== 'gbody') return null;
    const i = e.face | 0,
      a = g.pts[i],
      b = g.pts[(i + 1) % g.pts.length];
    if (!a || !b) return null;
    const u0 = nrm(sub(b, a)),
      L = dist(a, b);
    let n = P(u0.y, -u0.x);
    if (inPoly(add(mid(a, b), mul(n, 5)), g.pts)) n = mul(n, -1);
    const t = clamp(dot(sub(e.p, a), u0), 0, L);
    const o = add(a, mul(u0, t));
    return { o, u: P(-n.y, n.x), n, t, L, c: t / L, z0: e.z, host: g, D: (g.ly || 1) * 12.5, vert: true };
  }
  if (pl === 'fix') {
    const f = byId(e.host);
    if (!f || f.type !== 'fix') return null;
    const c = f.cfg || {};
    const n = devF(f);
    const o = LP(f, e.lx || 0, c.d || 700);
    return { o, u: P(-n.y, n.x), n, z0: e.z, host: f, D: 12, vert: true };
  }
  const u = P(Math.cos(e.rot || 0), Math.sin(e.rot || 0));
  if (pl === 'floor') {
    let z = 0;
    try {
      z = floorAt(e.p).ffl;
    } catch (err) {}
    return { o: e.p, u, n: P(-u.y, u.x), z0: z, D: 60, vert: false, floor: true };
  }
  return { o: e.p, u, n: P(-u.y, u.x), z0: e.z ?? S.ceil, D: 12.5, vert: false, ceil: true };
}
function hatchXF(F) {
  return F.vert
    ? (x, y, z) => {
        const q = add(add(F.o, mul(F.u, x)), mul(F.n, y));
        return [q.x, q.y, z];
      }
    : (x, y, z) => {
        const q = add(add(F.o, mul(F.u, x)), mul(F.n, y));
        return [q.x, q.y, F.z0 + (F.ceil ? -z : z)];
      };
}
function hatchBuild(e, mb) {
  const F = hatchFrame(e);
  if (!F) return;
  const K = HTK[e.kind] || HTK.tile;
  const w = e.w,
    h = e.h,
    tt = K.fin === 'tile' ? (e.tileTh ?? 12) : 0,
    D = K.D;
  const AL = '#b9c0c8',
    SEAM = '#2b2f35';
  const op = e.xray ? 0.28 : 1;
  const tc = e.tileCol || '#e9e6df';
  if (F.vert) {
    const z0 = F.z0,
      z1 = z0 + h;
    if (e.kind === 'tile' || e.kind === 'paint') {
      mb.tag('Рама (алюминиевый профиль)');
      mb.box(-w / 2 - 12, -D - 20, z0 - 12, w / 2 + 12, tt, z0, AL);
      mb.box(-w / 2 - 12, -D - 20, z1, w / 2 + 12, tt, z1 + 12, AL);
      mb.box(-w / 2 - 12, -D - 20, z0, -w / 2, tt, z1, AL);
      mb.box(w / 2, -D - 20, z0, w / 2 + 12, tt, z1, AL);
      mb.tag(e.kind === 'tile' ? 'Дверца: ГКЛВ 2×12,5 (основа под плитку)' : 'Дверца: ГКЛ 12,5 под покраску');
      mb.box(-w / 2 + 2, -D, z0 + 2, w / 2 - 2, 0, z1 - 2, e.kind === 'tile' ? '#b9d4b2' : '#d6d3cc', op);
      if (tt) {
        mb.tag('Плитка на дверце (клей + плитка)');
        mb.box(-w / 2 + 3, 0, z0 + 3, w / 2 - 3, tt, z1 - 3, tc, op);
      }
      mb.tag('Шов 2 мм по контуру');
      mb.box(-w / 2, tt - 0.5, z0, w / 2, tt + 0.3, z0 + 2, SEAM);
      mb.box(-w / 2, tt - 0.5, z1 - 2, w / 2, tt + 0.3, z1, SEAM);
      mb.box(-w / 2, tt - 0.5, z0, -w / 2 + 2, tt + 0.3, z1, SEAM);
      mb.box(w / 2 - 2, tt - 0.5, z0, w / 2, tt + 0.3, z1, SEAM);
      mb.tag('Нажимной механизм (push), 2 шт');
      const hx = e.hinge === 'right' ? -1 : 1;
      mb.smooth(true);
      for (const zz of [z0 + h * 0.2, z1 - h * 0.2])
        mb.tube([hx * (w / 2 - 30), -D - 35, zz], [hx * (w / 2 - 30), -D, zz], 7, '#5d646c', 12);
      mb.smooth(false);
      mb.tag('Петли скрытые, 2 шт');
      for (const zz of [z0 + 60, z1 - 80])
        mb.box(-hx * (w / 2 - 8) - 8, -D - 30, zz, -hx * (w / 2 - 8) + 8, -D, zz + 20, '#7d848c');
      mb.tag('Страховочный трос');
      mb.box(-hx * (w / 2 - 40), -D - 8, z0 + h / 2 - 2, -hx * (w / 2 - 90), -D - 6, z0 + h / 2 + 2, '#9aa1a9');
    } else if (e.kind === 'magnet') {
      mb.tag('Панель съёмная (влагостойкая основа + плитка)');
      mb.box(-w / 2, -12, z0, w / 2, tt, z1, tc, op);
      mb.tag('Магниты, 4 шт');
      for (const [x, z] of [
        [-w / 2 + 40, z0 + 40],
        [w / 2 - 40, z0 + 40],
        [-w / 2 + 40, z1 - 40],
        [w / 2 - 40, z1 - 40]
      ])
        mb.sweep(
          [
            [x, -24, z],
            [x, -12, z]
          ],
          10,
          '#5d646c',
          16
        );
    } else {
      const col = e.kind === 'metal' ? '#eef0f2' : '#f6f7f8';
      const ID = (x, d, z) => [x, d, z];
      mb.tag(e.kind === 'metal' ? 'Рамка стальная с полкой' : 'Рамка пластиковая');
      // the face flange with a rounded outer edge and the sleeve going into the wall
      mitreRing(
        mb,
        ID,
        -w / 2 - 25,
        w / 2 + 25,
        z0 - 25,
        z1 + 25,
        [
          [0, 0],
          [0, 5],
          [3, 8],
          [25, 8],
          [25, 0]
        ],
        col
      );
      mitreRing(
        mb,
        ID,
        -w / 2,
        w / 2,
        z0,
        z1,
        [
          [-2, -D - 20],
          [0, -D - 20],
          [0, 0],
          [-2, 0]
        ],
        col
      );
      mb.tag('Дверца');
      mb.smooth(true);
      mb.rbox(-w / 2 + 1.5, 1, z0 + 1.5, w / 2 - 1.5, 9.5, z1 - 1.5, 2, col, 2, op);
      const lx = e.hinge === 'right' ? -(w / 2 - 30) : w / 2 - 30;
      if (e.kind === 'metal') {
        mb.tag('Замок под ключ');
        mb.sweep(
          [
            [lx, 9.5, z0 + h / 2],
            [lx, 13, z0 + h / 2]
          ],
          [12, 11],
          '#9aa1a9',
          24
        );
        mb.lod('n');
        mb.obox([lx, 13.1, z0 + h / 2 - 6], [lx, 13.1, z0 + h / 2 + 6], 2.4, 0.4, '#2b2f35');
        mb.lod('');
      } else {
        mb.tag('Защёлки нажимные, 2 шт');
        for (const zz of [z0 + h * 0.25, z1 - h * 0.25]) {
          mb.rbox(lx - 7, 9.5, zz - 16, lx + 7, 12, zz + 16, 3, '#e9ebed', 2);
          mb.lod('n');
          mb.obox([lx, 12.1, zz - 8], [lx, 12.1, zz + 8], 1.6, 0.3, '#9aa1a9');
          mb.lod('');
        }
      }
      mb.smooth(false);
    }
  } else {
    const s = F.ceil ? 1 : 1;
    if (F.floor) {
      mb.tag('Рама напольного люка (алюминий)');
      mb.box(-w / 2 - 15, -h / 2 - 15, -D - 10, w / 2 + 15, -h / 2, 0.3, AL);
      mb.box(-w / 2 - 15, h / 2, -D - 10, w / 2 + 15, h / 2 + 15, 0.3, AL);
      mb.box(-w / 2 - 15, -h / 2, -D - 10, -w / 2, h / 2, 0.3, AL);
      mb.box(w / 2, -h / 2, -D - 10, w / 2 + 15, h / 2, 0.3, AL);
      mb.tag('Крышка: стальной поддон под плитку');
      mb.box(-w / 2 + 2, -h / 2 + 2, -D, w / 2 - 2, h / 2 - 2, -12, '#8f969e', op);
      mb.tag('Плитка на крышке');
      mb.box(-w / 2 + 3, -h / 2 + 3, -12, w / 2 - 3, h / 2 - 3, 0, tc, op);
      mb.tag('Газлифты, 2 шт');
      mb.smooth(true);
      for (const sx of [-1, 1])
        mb.tube([sx * (w / 2 - 25), -h / 2 + 40, -D - 5], [sx * (w / 2 - 25), h / 2 - 60, -D + 20], 8, '#3d4248', 12);
      mb.smooth(false);
      mb.tag('Уплотнитель');
      mb.box(-w / 2 - 1, -h / 2 - 1, -14, w / 2 + 1, -h / 2 + 1, -2, '#2b2f35');
    } else {
      mb.tag('Рама потолочного люка');
      mb.box(-w / 2 - 12, -h / 2 - 12, -12, w / 2 + 12, h / 2 + 12, -D - 25, AL);
      mb.tag('Дверца (ГКЛ под покраску)');
      mb.box(-w / 2 + 2, -h / 2 + 2, 0, w / 2 - 2, h / 2 - 2, D, '#ece9e2', op);
    }
  }
}
function hatchAccessBox(e) {
  const F = hatchFrame(e);
  if (!F) return null;
  return F.vert
    ? { F, x0: -e.w / 2 - 150, x1: e.w / 2 + 150, y0: -800, y1: 60, z0: F.z0 - 200, z1: F.z0 + e.h + 200 }
    : {
        F,
        x0: -e.w / 2 - 150,
        x1: e.w / 2 + 150,
        y0: -e.h / 2 - 150,
        y1: e.h / 2 + 150,
        z0: F.ceil ? F.z0 : F.z0 - 500,
        z1: F.ceil ? F.z0 + 700 : F.z0 + 20
      };
}
function inHatchReach(e, p, z) {
  const B = hatchAccessBox(e);
  if (!B) return false;
  const d = sub(p, B.F.o);
  const x = dot(d, B.F.u),
    y = dot(d, B.F.n);
  return x >= B.x0 && x <= B.x1 && y >= B.y0 && y <= B.y1 && z >= B.z0 && z <= B.z1;
}
/**
 * Points (plan + height) of an element that a revision hatch must reach.
 * Element types may provide their own: XT[type].accessPoints(e).
 */
function refPts(e) {
  const X = XT[e.type];
  if (X && X.accessPoints) return X.accessPoints(e);
  if (e.type === 'fix') {
    const r = [{ p: e.p, z: (e.z || 0) + (e.kind === 'manifold' ? 600 : e.kind === 'bath' ? 150 : 400) }];
    try {
      for (const q of portsOf(e)) r.push({ p: q.p, z: q.z });
    } catch (err) {}
    if (e.kind === 'bath') {
      const c = e.cfg;
      r.unshift({ p: LP(e, c.type === 'free' ? -c.w / 2 + c.w * 0.32 : -c.w / 2 + 150, c.d / 2), z: 60 });
    }
    return r;
  }
  if (e.type === 'pipe') {
    const zs = pipeZ(e);
    return e.pts.map((p, i) => ({ p, z: zs[i] }));
  }
  return [];
}
function hatchReach(h) {
  const out = [];
  for (const e of S.ents) {
    // and every element that names its own service points (a ducted air conditioner, a unit over the ceiling)
    if (e.id === h.id || !(['fix', 'pipe'].includes(e.type) || (XT[e.type] && XT[e.type].accessPoints))) continue;
    if (refPts(e).some(r => inHatchReach(h, r.p, r.z))) out.push(e);
  }
  return out;
}
export function hatchesNear(e) {
  const pts = refPts(e).slice(0, e.type === 'fix' && e.kind === 'bath' ? 1 : 99);
  return S.ents.filter(h => h.type === 'rhatch' && pts.some(r => inHatchReach(h, r.p, r.z)));
}
function inGbody(p) {
  return S.ents.some(g => g.type === 'gbody' && g.pts && inPoly(p, g.pts));
}
/**
 * Why an element needs a service hatch (text) or null.
 * Element types may provide their own: XT[type].needsAccess(e).
 */
function needsAccess(e) {
  const X = XT[e.type];
  if (X && X.needsAccess) return X.needsAccess(e);
  if (e.type === 'fix') {
    const c = e.cfg || {};
    if (e.kind === 'manifold') {
      const conceal = inGbody(e.p) || (e.host != null && byId(e.host) && isKnauf(byId(e.host)));
      if (conceal && !(X && X.hasCabinet && X.hasCabinet(e)))
        return 'Коллекторный узел закрыт коробом/стеной без шкафа — нужен люк ≥ 600×600 (краны, фильтры, счётчики)';
    }
    if ((e.kind === 'riserK' || e.kind === 'riserW') && inGbody(e.p))
      return e.kind === 'riserK'
        ? 'Стояк канализации в коробе — нужен люк к ревизии (прочистке)'
        : 'Стояк водоснабжения в коробе — нужен люк к кранам и счётчикам';
    if (e.kind === 'bath' && c.type !== 'free' && c.inst && c.inst !== 'legs')
      return `Сифон ванны закрыт ${c.inst === 'podium' ? 'обстройкой' : 'экраном'} — нужен люк у слива`;
  }
  return null;
}
export function hatchIssues(add_) {
  for (const e of S.ents) {
    const why = needsAccess(e);
    if (why && !hatchesNear(e).length) add_(e, 'warn', why, refPts(e)[0].p);
  }
  for (const h of S.ents) {
    if (h.type !== 'rhatch') continue;
    const F = hatchFrame(h);
    if (!F) {
      add_(h, 'bad', 'Люк потерял основание (стену/короб) — переставьте его', h.p);
      continue;
    }
    const R = hatchReach(h);
    const mf = queryFirst('fix', e => e.kind === 'manifold', R);
    if (mf && h.w < 500) add_(h, 'warn', `Люк ${h.w}×${h.h} мал для коллектора — рекомендуется от 600×600`, F.o);
    if (F.vert && F.host && F.host.type === 'wall' && h.z + h.h > F.host.h) add_(h, 'bad', 'Люк выше стены', F.o);
    if (h.plane === 'floor' && floorAt(h.p).zone && HTK[h.kind] && h.kind === 'floor') {
      const fz = floorAt(h.p);
      if (fz.ffl - fz.slabTop < HTK.floor.D + 10)
        add_(
          h,
          'bad',
          `Под напольный люк нужно ≥ ${HTK.floor.D + 10} мм пирога, есть ${Math.round(fz.ffl - fz.slabTop)} мм`,
          h.p
        );
    }
    if (!R.length) add_(h, 'info', 'За люком нет обслуживаемых узлов', F.o);
  }
}
function hatchSpecRows(h) {
  const K = HTK[h.kind] || HTK.tile;
  const F = hatchFrame(h);
  const r = [[`Люк ревизионный ${K.n.split(' (')[0].toLowerCase()} ${h.w}×${h.h}`, 1, 'шт']];
  if (F && F.vert && ((h.plane === 'wall' && F.host && isKnauf(F.host)) || h.plane === 'box'))
    r.push([
      'Обрамление проёма в каркасе: ПН/ПС (перемычки и стойки), м',
      Math.round(((h.w + h.h) * 2) / 100) / 10,
      'м'
    ]);
  if (K.fin === 'tile')
    r.push(
      [`Плитка на дверцу/крышку (подрезка по раскладке), м²`, Math.round((h.w * h.h) / 1e4) / 100, 'м²'],
      ['Клей плиточный эластичный (C2TE S1) для дверцы, кг', Math.max(1, Math.round(((h.w * h.h) / 1e6) * 5)), 'кг']
    );
  if (h.kind === 'tile' || h.kind === 'paint')
    r.push(['Нажимной механизм (push-latch), комплект', 1, 'шт'], ['Страховочный трос', 1, 'шт']);
  if (h.kind === 'floor')
    r.push(
      ['Газлифты (комплект 2 шт)', 1, 'компл'],
      ['Уплотнитель контура, м', Math.round(((h.w + h.h) * 2) / 100) / 10, 'м']
    );
  if (h.kind === 'magnet') r.push(['Магнитный держатель', 4, 'шт']);
  if (h.plane === 'floor' || h.plane === 'fix')
    r.push(['Гидроизоляционная лента по контуру рамы, м', Math.round(((h.w + h.h) * 2) / 100) / 10, 'м']);
  return r;
}
XT.rhatch = {
  /** Miniature of a row: the hatch itself for the row «Люк …» (the glue, the tile for the door, the cable are its parts). */
  specThumb: (e, row) => /^Люк/.test(row.name || ''),
  layer: 'Ревизионные люки',
  prims: e => {
    const F = hatchFrame(e);
    if (!F) return [];
    if (F.vert) {
      const a = add(F.o, mul(F.u, -e.w / 2)),
        b = add(F.o, mul(F.u, e.w / 2));
      return [{ t: 's', a, b }];
    }
    return closedSegs(hatchPoly(e, F));
  },
  dist: (e, p) => {
    const F = hatchFrame(e);
    if (!F) return null;
    if (F.vert) {
      const a = add(F.o, mul(F.u, -e.w / 2)),
        b = add(F.o, mul(F.u, e.w / 2));
      return Math.max(0, dist(segPt(a, b, p), p) - 20);
    }
    return inPoly(p, hatchPoly(e, F)) ? -0.2 : null;
  },
  keys: e => {
    const F = hatchFrame(e);
    return F ? [{ p: F.o, k: 'ins' }] : [];
  },
  sample: e => {
    const F = hatchFrame(e);
    return F ? (F.vert ? [add(F.o, mul(F.u, -e.w / 2)), add(F.o, mul(F.u, e.w / 2))] : hatchPoly(e, F)) : [e.p];
  },
  map: (n, e, f, dA) => {
    // a hatch on a fixture (plane 'fix') has no point of its own: it follows its host
    if (!e.p) return;
    n.p = f(e.p);
    if (e.rot != null) n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [
    {
      p: (hatchFrame(e) || { o: e.p }).o,
      apply: set((n, p) => {
        n.p = p;
        if (e.plane === 'box') {
          const g = byId(e.host);
          if (g) {
            let bi = 0,
              bd = Infinity;
            g.pts.forEach((a, i) => {
              const b = g.pts[(i + 1) % g.pts.length];
              const d = dist(segPt(a, b, p), p);
              if (d < bd) {
                bd = d;
                bi = i;
              }
            });
            n.face = bi;
          }
        }
        if (e.plane === 'fix') {
          const f = byId(e.host);
          if (f) {
            n.lx = dot(sub(p, f.p), devS(f));
          }
        }
      })
    }
  ],
  draw(e, color, o, ghost, col) {
    const F = hatchFrame(e);
    if (!F) return;
    const c = ghost ? C.ghost : o.sel ? C.sel : '#f0b35a';
    ctx.save();
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    if (F.vert) {
      const a = add(F.o, mul(F.u, -e.w / 2)),
        b = add(F.o, mul(F.u, e.w / 2));
      const a2 = add(a, mul(F.n, -(F.D || 25) - 20)),
        b2 = add(b, mul(F.n, -(F.D || 25) - 20));
      ctx.lineWidth = o.hover ? 3.2 : 2.4;
      pathPoly([a, b], false);
      ctx.stroke();
      ctx.lineWidth = 1;
      pathPoly([a2, a, b, b2], false);
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      pathPoly([add(a, mul(F.n, 30)), add(b, mul(F.n, 30))], false);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!ghost && view.k > 0.05) {
        const m = w2s(add(F.o, mul(F.n, 80)));
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${e.name} ${e.w}×${e.h} низ ${lvMark(e.z)}`, m.x, m.y);
      }
    } else {
      const P_ = hatchPoly(e, F);
      ctx.lineWidth = o.hover ? 2 : 1.3;
      if (F.ceil) ctx.setLineDash([6, 4]);
      pathPoly(P_);
      ctx.stroke();
      pathPoly([P_[0], P_[2]], false);
      ctx.stroke();
      pathPoly([P_[1], P_[3]], false);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!ghost && view.k > 0.05) {
        const m = w2s(add(F.o, mul(F.n, e.h / 2 + 90)));
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${e.name} ${e.w}×${e.h}${F.ceil ? ' (потолок)' : ''}`, m.x, m.y);
      }
    }
    ctx.restore();
  },
  k3: e => {
    const F = hatchFrame(e);
    return F ? [F.o.x, F.o.y, F.u.x, F.u.y, F.z0, F.D] : null;
  },
  build3(e) {
    const F = hatchFrame(e);
    if (!F) return null;
    const mb = MB(hatchXF(F));
    hatchBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e =>
    `Люк ${e.name} ${e.w}×${e.h} · ${{ wall: 'стена', box: 'короб', fix: 'экран', floor: 'пол', ceil: 'потолок' }[e.plane]}`,
  panel(e) {
    const K = HTK[e.kind] || HTK.tile;
    const R = hatchReach(e);
    const v = queryFirst('view3', x => x.vw && x.vw.hatch === e.id);
    const kinds = Object.entries(HTK).filter(([k, v]) => v.planes.includes(e.plane));
    return xGroups(e, [
      [
        'Ревизионный люк',
        `${e.w}×${e.h}`,
        [
          ['Обозначение', 'name', 't'],
          ['Тип', 'kind', 's', kinds.map(([k, v]) => [k, v.n])],
          [
            'Размер (типовой)',
            'size',
            's',
            [['', '— свой —'], ...HT_SIZES.map(([a, b]) => [a + 'x' + b, a + '×' + b])]
          ],
          ['Ширина', 'w', 'n'],
          ['Высота', e.plane === 'floor' || e.plane === 'ceil' ? 'h' : 'h', 'n'],
          ...(e.plane === 'floor' || e.plane === 'ceil'
            ? [['Поворот, °', 'rotd', 'n']]
            : [['Низ проёма, мм', 'z', 'n']]),
          ...(e.plane === 'ceil' ? [['Отметка потолка', 'z', 'n']] : []),
          ['Открывание', 'open', 's', Object.entries(HT_OPEN)],
          ...(e.plane !== 'floor'
            ? [
                [
                  'Петли',
                  'hinge',
                  's',
                  [
                    ['left', 'слева'],
                    ['right', 'справа'],
                    ['top', 'сверху']
                  ]
                ]
              ]
            : []),
          ...(K.fin === 'tile'
            ? [
                ['Толщина плитки с клеем', 'tileTh', 'n'],
                ['Цвет плитки', 'tileCol', 'c']
              ]
            : []),
          ['Дверца прозрачной в 3D (видно, что за люком)', 'xray', 'b']
        ]
      ],
      [
        'Что за люком',
        R.length ? `${R.length}` : 'пусто',
        R.map(x => cR(esc(groupName(x)), `<button class="btn" data-xa="go" data-i="${esc(x.id)}">→</button>`)).join(
          ''
        ) || cR('Узлов в зоне доступа', 'нет')
      ],
      [
        'Лист узла',
        v ? v.name : 'нет',
        `<dt></dt><dd><button class="btn pri" data-xa="hview">${v ? 'Открыть вид люка (3D + разнос + спецификация)' : 'Создать вид люка'}</button></dd>`
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'size' && v) {
      const [a, b] = String(v).split('x').map(Number);
      e.w = a;
      e.h = b;
    }
    if (p === 'kind') {
      const K = HTK[v];
      if (K && K.fin !== 'tile') e.tileTh = 0;
      else e.tileTh = 12;
    }
    if (p === 'w' || p === 'h') e.size = '';
    // a hatch in the ceiling is held under the slab, a wall one inside the wall (the typed mark never puts it through them)
    if (p === 'z' && isFinite(+e.z)) {
      const top = e.plane === 'ceil' ? slabUnder([e.p]) : S.ceil - (+e.h || 0);
      if (e.plane !== 'floor' && e.z > top) {
        e.z = Math.max(0, Math.floor(top));
        log(`Отметка выше ${e.plane === 'ceil' ? 'низа плиты' : 'верха стены'}: принята ${e.z} мм`, true);
      }
    }
  },
  action(e, a, el, b) {
    if (a === 'go') {
      selectAndShow(+b.dataset.i);
      return;
    }
    if (a === 'hview') {
      let v = queryFirst('view3', x => x.vw && x.vw.hatch === e.id);
      if (!v) v = hatchView(e);
      openViews(v.id);
    }
  },
  fields: e => [],
  spec(e, put) {
    for (const [n, q, u] of hatchSpecRows(e))
      put('Ревизионные люки', n, { name: n, u }, r => {
        r.q = Math.round((r.q + q) * 100) / 100;
        r.ids.push(e.id);
      });
  }
};
function hatchPoly(e, F) {
  const v = P(-F.u.y, F.u.x);
  const c = F.o;
  return [
    add(add(c, mul(F.u, -e.w / 2)), mul(v, -e.h / 2)),
    add(add(c, mul(F.u, e.w / 2)), mul(v, -e.h / 2)),
    add(add(c, mul(F.u, e.w / 2)), mul(v, e.h / 2)),
    add(add(c, mul(F.u, -e.w / 2)), mul(v, e.h / 2))
  ];
}
// default view: 3D box around the hatch with its parts exploded, shows what is behind
function hatchView(h, quiet) {
  const B = hatchAccessBox(h);
  if (!B) return null;
  const X = hatchXF(B.F);
  const cs = [];
  for (const x of [B.x0 - 150, B.x1 + 150])
    for (const y of [B.y0 - 100, B.y1 + 500]) for (const z of [B.z0, B.z1]) cs.push(X(x, y, z));
  const a = P(Math.min(...cs.map(c => c[0])), Math.min(...cs.map(c => c[1]))),
    b = P(Math.max(...cs.map(c => c[0])), Math.max(...cs.map(c => c[1])));
  const z0 = Math.min(...cs.map(c => c[2])),
    z1 = Math.max(...cs.map(c => c[2]));
  const v = addEntNoUndo({
    type: 'view3',
    kind: 'box',
    a,
    b,
    z0: Math.round(z0),
    z1: Math.round(z1),
    name: `Люк ${h.name}`,
    vw: { scale: h.w > 500 ? 20 : 10, detail: true, eng: true, explode: h.id, f: 0.6, layers: {}, hatch: h.id },
    layer: ensureLayer('Аннотации')
  });
  changed();
  if (!quiet) log(`Создан вид узла люка ${h.name}: 3D с разносом частей и спецификацией (Проектные виды)`);
  return v;
}
export function hatchViewExtra(v) {
  const e = v && v.e;
  if (!e || !e.vw || !e.vw.hatch) return;
  const h = byId(e.vw.hatch);
  const el = $('#vwForm');
  if (!el) return;
  if (!h) {
    el.insertAdjacentHTML('beforeend', '<p class="hint">Люк этого вида удалён.</p>');
    return;
  }
  const rows = hatchSpecRows(h);
  const R = hatchReach(h);
  el.insertAdjacentHTML(
    'beforeend',
    `<div class="sech">Спецификация узла ${esc(h.name)}</div><table class="mtbl pgfull"><thead><tr><th>№</th><th>Наименование</th><th>Кол.</th><th>Ед.</th></tr></thead><tbody>${rows.map(([n, q, u], i) => `<tr><td>${i + 1}</td><td>${esc(n)}</td><td>${String(q).replace('.', ',')}</td><td>${u}</td></tr>`).join('')}</tbody></table>
    <div class="sech">Доступ к узлам за люком</div>${R.length ? `<ul class="pglist">${R.map(x => `<li>${esc(groupName(x))}</li>`).join('')}</ul>` : '<p class="hint">В зоне доступа (глубина 800 мм) ничего не найдено.</p>'}<p class="hint">Разнос частей люка — ползунок «Разнос частей»; куб вида можно сдвинуть «Вписать вид». Вид создаётся автоматически при установке люка.</p>`
  );
}
function mkRHatch() {
  let mode = mkRHatch.mode || 'wall',
    kind = mkRHatch.k || 'tile',
    sz = mkRHatch.sz || [400, 400],
    pend = null;
  const find = p => {
    if (mode === 'floor' || mode === 'ceil') return { plane: mode, p, rot: 0 };
    let best = null,
      bd = 220;
    for (const g of S.ents) {
      if (g.type !== 'gbody') continue;
      g.pts.forEach((a, i) => {
        const b = g.pts[(i + 1) % g.pts.length];
        const q = segPt(a, b, p);
        const d = dist(q, p);
        if (d < bd) {
          bd = d;
          best = { plane: 'box', host: g.id, face: i, p: q };
        }
      });
    }
    for (const w of S.ents) {
      if (w.type !== 'wall') continue;
      const wi = wallInfo(w);
      const t = dot(sub(p, w.a), wi.u);
      if (t < 0 || t > wi.L) continue;
      const sv = dot(sub(p, w.a), wi.n);
      const d = Math.abs(Math.abs(sv) - w.th / 2);
      if (d < bd) {
        bd = d;
        best = { plane: 'wall', host: w.id, side: Math.sign(sv) || 1, p: add(w.a, mul(wi.u, t)) };
      }
    }
    return best;
  };
  const mk = (f, z) => ({
    type: 'rhatch',
    kind: f.plane === 'floor' ? 'floor' : HTK[kind].planes.includes(f.plane) ? kind : 'plastic',
    name: '',
    w: sz[0],
    h: sz[1],
    z: z ?? (f.plane === 'ceil' ? S.ceil : 300),
    open: f.plane === 'floor' ? 'gas' : 'push',
    hinge: 'left',
    tileTh: 12,
    ...f
  });
  return {
    name: 'rhatch',
    base: () => null,
    noDyn: true,
    prompt: () =>
      pend
        ? `Низ люка от чистого пола, мм <${pend.plane === 'ceil' ? S.ceil : 300}>:`
        : `Ревизионный люк ${sz[0]}×${sz[1]} (${HTK[kind].n.split(' (')[0].toLowerCase()}): ${mode === 'floor' ? 'точка в полу' : mode === 'ceil' ? 'точка на потолке' : 'точка на стене / грани короба'} [Стена/Пол/Потолок/Плитка/Покраска/Пластик/Металл/400x600]:`,
    hasValue: () => !!pend,
    onValue(v) {
      const e = addRH(mk(pend, v));
      pend = null;
      return 'end';
    },
    onInput(s) {
      const t = s.trim().toLowerCase();
      const m = t.match(/^(\d{3,4})\s*[xх×*]\s*(\d{3,4})$/);
      if (m) {
        sz = mkRHatch.sz = [+m[1], +m[2]];
        return true;
      }
      const md = { стена: 'wall', пол: 'floor', потолок: 'ceil' }[t];
      if (md) {
        mode = mkRHatch.mode = md;
        if (md === 'floor') kind = 'floor';
        else if (kind === 'floor') kind = 'tile';
        return true;
      }
      const kk = { плитка: 'tile', покраска: 'paint', пластик: 'plastic', металл: 'metal', магнит: 'magnet' }[t];
      if (kk) {
        kind = mkRHatch.k = kk;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (pend) return;
      const f = find(p);
      if (!f) {
        log('Не найдено основание: щёлкните у стены или грани короба, или [Пол]', true);
        return;
      }
      if (f.plane === 'floor') {
        addRH(mk(f, 0));
        return 'end';
      }
      pend = f;
    },
    onEnter() {
      if (pend) {
        addRH(mk(pend));
        pend = null;
      }
      return 'end';
    },
    preview(cur) {
      const f = pend || find(cur);
      if (f) {
        try {
          drawEnt({ ...mk(f), id: -1, name: 'ЛР' }, 'ghost');
        } catch (err) {}
      }
    }
  };
}
export function addRH(o) {
  o.name = htName();
  const e = addEnt({ ...o, layer: ensureLayer('Ревизионные люки') });
  if (themeState.UI.hatchView !== false) hatchView(e, true);
  log(`Люк ${e.name} ${e.w}×${e.h}: создан вид узла (3D, разнос, спецификация) — «Проектные виды»`);
  return e;
}
export function gbOps(e) {
  const r = [...(e.ops || [])];
  for (const h of S.ents) {
    if (h.type !== 'rhatch' || h.plane !== 'box' || h.host !== e.id) continue;
    const F = hatchFrame(h);
    if (!F) continue;
    r.push({ face: h.face | 0, w: h.w + 24, z0: h.z - 12, z1: h.z + h.h + 12, c: F.c, depth: 0, hatch: h.id });
  }
  return r;
}

/* tools, commands, menus */
/** Niches cut into a wall by revision hatches (part of wallNiches). */
export function hatchWallNiches(w) {
  const out = [];
  for (const h of S.ents) {
    if (h.type !== 'rhatch' || h.plane !== 'wall' || h.host !== w.id) continue;
    const F = hatchFrame(h);
    if (!F) continue;
    const kn = isKnauf(w);
    out.push({
      x0: F.t - h.w / 2 - 12,
      x1: F.t + h.w / 2 + 12,
      z0: h.z - 12,
      z1: h.z + h.h + 12,
      side: h.side || 1,
      depth: kn ? F.D : Math.min(40, w.th / 2),
      raw: F.D,
      n: `Ревизионный люк ${h.name}`,
      id: h.id,
      noFrame: !kn,
      hatch: true
    });
  }
  return out;
}

/** Explode/preview axis of a revision hatch: along its normal (walls) or vertical (floor/ceiling). */
export function hatchAxis(e) {
  const F = hatchFrame(e);
  if (!F) return null;
  return F.vert ? new THREE.Vector3(F.n.x, F.n.y, 0) : new THREE.Vector3(0, 0, F.ceil ? -1 : 1);
}

/* ---------- tools ---------- */
defineTools({
  rhatch: {
    command: { t: 'ЛЮК', m: mkRHatch, a: ['hatchr', 'люк', 'ревизия', 'rh'] },
    title: 'Ревизионный люк · ЛЮК',
    icon: '<rect x="3.5" y="3.5" width="13" height="13" rx="1"/><rect x="6" y="6" width="8" height="8"/><path d="M12.6 10h.01"/>',
    help: 'Люк: щёлкните на стене или грани короба ГКЛ, затем низ люка. [Пол] / [Потолок] — горизонтальный люк, «400x600» — размер. Вид узла с разносом и спецификацией создаётся сам.'
  }
});
