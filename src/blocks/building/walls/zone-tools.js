/**
 * blocks/building/walls/zone-tools.js
 *
 * Работа с границами полов и потолков:
 *  - контур помещения с заходом в проёмы (до грани стены, до середины проёма или насквозь; французские окна —
 *    как двери) и объединение соседних помещений через проёмы без дверей — пол или потолок остаётся одним;
 *  - ПЕРЕХОД — граница внутри зоны: зона делится по линии на две с отметкой перехода (профиль, порог);
 *  - ОБЪЕДИНИТЬ — несколько полов или потолков в один, включая участки проёмов между ними.
 */
import { S, uiHooks } from '../../../core/document.js';
import { add, dist, inPoly, mid, mul, nrm, polyArea, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { entsPush, entsSet, newId, selAdd, selClear } from '../../../core/model-api.js';
import { defineTools, kw } from '../../commands/index.js';
import { log } from '../../uikit/index.js';
import { drawEnt } from '../../view2d/index.js';
import { roomAt, roomPolyAt } from '../slabs/floors.js';
import { rasterOutline } from '../slabs/plan-cutters.js';
import { opInfo } from './walls.js';

const ZONE_OP = {
  wall: 'по грани стены',
  mid: 'до середины проёмов',
  far: 'через всю толщину проёмов',
  join: 'объединять помещения через проёмы без дверей',
  joinall: 'объединять помещения через все проёмы'
};
const zSegsOf = q => q.map((p, i) => [p, q[(i + 1) % q.length]]);
const boxOfPts = qs => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const q of qs)
    for (const p of q) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  return [x0, y0, x1, y1];
};
/** Union of polygons as one outline (raster trace snapped back to their edges). */
function unionPolys(polys, st = 10) {
  const o = rasterOutline((x, y) => polys.some(q => inPoly({ x, y }, q)), boxOfPts(polys), st, polys.flatMap(zSegsOf));
  return o && o.length > 2 ? o : null;
}
/** Openings (doors, portals, floor-level windows) on the edge of a polygon: side, rect from the face inwards. */
function edgeOpenings(poly, kinds) {
  const out = [];
  for (const o of S.ents) {
    if (!kinds.includes(o.type)) continue;
    if (o.type === 'window' && (+o.sill || 0) > 100) continue;
    const I = opInfo(o);
    if (!I) continue;
    const n = I.wi.n,
      h = I.h;
    for (const s of [1, -1]) {
      if (!inPoly(add(I.c, mul(n, s * (h + 25))), poly)) continue;
      out.push({
        o,
        I,
        s,
        rect: d => [
          add(I.s0, mul(n, s * h)),
          add(I.s1, mul(n, s * h)),
          add(I.s1, mul(n, s * (h - d))),
          add(I.s0, mul(n, s * (h - d)))
        ]
      });
    }
  }
  return out;
}
/**
 * Room outline at p with the openings handled by mode (ZONE_OP). `floor` — the outline of a floor: only the walls that stand on the floor
 * close the room (a wall hanging over it does not).
 */
function zoneOutlineAt(p, mode, floor) {
  const room = q => (floor ? roomPolyAt(q, { floor: true }) : (roomAt(q) || {}).poly || null);
  const poly0 = room(p);
  if (!poly0) return null;
  let poly = poly0;
  if (!mode || mode === 'wall') return poly;
  if (mode === 'mid' || mode === 'far') {
    const E = edgeOpenings(poly, ['door', 'opening', 'window']);
    if (!E.length) return poly;
    const rects = E.map(x => x.rect(mode === 'mid' ? x.I.h : 2 * x.I.h));
    return unionPolys([poly, ...rects]) || poly;
  }
  // join rooms through openings: breadth-first over the neighbours
  const kinds = mode === 'joinall' ? ['opening', 'door', 'window'] : ['opening'];
  const polys = [poly],
    rects = [];
  const seen = new Set();
  for (let i = 0; i < polys.length && polys.length < 12; i++)
    for (const x of edgeOpenings(polys[i], kinds)) {
      if (seen.has(x.o.id)) continue;
      seen.add(x.o.id);
      const far = add(x.I.c, mul(x.I.wi.n, -x.s * (x.I.h + 40)));
      rects.push(x.rect(2 * x.I.h));
      if (polys.some(q => inPoly(far, q))) continue;
      const r2 = room(far);
      if (r2) polys.push(r2);
    }
  return polys.length > 1 || rects.length ? unionPolys([...polys, ...rects]) || poly : poly;
}

uiHooks.zoneOutlineAt = zoneOutlineAt;
uiHooks.zoneOps = ZONE_OP;

/* ---------- ПЕРЕХОД: split a floor / ceiling zone by a line ---------- */
const ZT = ['floorz', 'ceil'];
function zoneAtPt(p) {
  const L = S.ents.filter(e => ZT.includes(e.type) && e.pts && e.pts.length > 2 && inPoly(p, e.pts));
  // prefer floors, then the smallest
  L.sort((a, b) =>
    a.type === b.type ? Math.abs(polyArea(a.pts)) - Math.abs(polyArea(b.pts)) : a.type === 'floorz' ? -1 : 1
  );
  return L[0] || null;
}
function halfPoly(pts, a, b, left) {
  const out = [];
  const sd = p => {
    const v = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    return left ? v : -v;
  };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length];
    const sp = sd(p),
      sq = sd(q);
    if (sp >= 0) out.push({ x: p.x, y: p.y });
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out.filter((q, i) => dist(q, out[(i + 1) % out.length]) > 0.5);
}
const TRANS_KINDS = {
  t: 'Т-профиль',
  thr: 'Порог-накладка',
  cork: 'Пробковый компенсатор',
  step: 'Порог с перепадом',
  none: 'Без профиля (шов)'
};
/** Splits zone z by the line a–b; returns the new zone or null. */
function splitZone(z, a, b, kind = 't') {
  const A = halfPoly(z.pts, a, b, true),
    B = halfPoly(z.pts, a, b, false);
  if (A.length < 3 || B.length < 3 || Math.abs(polyArea(A)) < 1e4 || Math.abs(polyArea(B)) < 1e4) return null;
  pushUndo();
  const nz = JSON.parse(JSON.stringify(z));
  nz.id = newId();
  z.pts = A;
  nz.pts = B;
  // the transition line: the part of a–b inside the zone
  const u = nrm(sub(b, a));
  const onLine = A.filter(p => Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x) < 1);
  if (onLine.length >= 2) {
    const ts = onLine.map(p => (p.x - a.x) * u.x + (p.y - a.y) * u.y);
    const t0 = Math.min(...ts),
      t1 = Math.max(...ts);
    const ln = { a: add(a, mul(u, t0)), b: add(a, mul(u, t1)), kind };
    z.joins = [...(z.joins || []), ln];
  }
  delete nz.joins;
  if (z.cover) nz.cover = JSON.parse(JSON.stringify(z.cover));
  entsPush(nz);
  changed();
  return nz;
}
function mkZoneSplit() {
  let a = null;
  let kind = mkZoneSplit.k || 't';
  return {
    name: 'ztrans',
    base: () => a,
    prompt: () =>
      a
        ? 'Вторая точка линии перехода:'
        : `Переход (${TRANS_KINDS[kind]}): первая точка линии через пол или потолок [Вид]:`,
    onInput(s) {
      if (kw(s, 'вид', 'k')) {
        const ks = Object.keys(TRANS_KINDS);
        kind = mkZoneSplit.k = ks[(ks.indexOf(kind) + 1) % ks.length];
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      const z = zoneAtPt(mid(a, p)) || zoneAtPt(a);
      if (!z) {
        log('Линия должна проходить через пол или потолок', true);
        a = null;
        return;
      }
      const nz = splitZone(z, a, p, kind);
      log(
        nz
          ? `${z.type === 'floorz' ? 'Пол' : 'Потолок'} разделён: ${TRANS_KINDS[kind]} по линии перехода`
          : 'Линия не делит зону на две части',
        !nz
      );
      return nz ? 'end' : undefined;
    },
    onEnter: () => 'end',
    preview(cur) {
      if (a) drawEnt({ type: 'line', a, b: cur }, 'ghost');
    }
  };
}

/* ---------- ОБЪЕДИНИТЬ: several floors (or ceilings) into one ---------- */
function mergeZones(zs) {
  if (zs.length < 2) return null;
  const type = zs[0].type;
  if (!zs.every(z => z.type === type)) return null;
  const polys = zs.map(z => z.pts);
  // bridge the openings between them
  const rects = [];
  for (const o of S.ents) {
    if (!['door', 'opening', 'window'].includes(o.type)) continue;
    const I = opInfo(o);
    if (!I) continue;
    const pa = add(I.c, mul(I.wi.n, I.h + 25)),
      pb = add(I.c, mul(I.wi.n, -I.h - 25));
    const ia = polys.findIndex(q => inPoly(pa, q)),
      ib = polys.findIndex(q => inPoly(pb, q));
    if (ia >= 0 && ib >= 0 && ia !== ib) rects.push(I.rect);
  }
  const u = unionPolys([...polys, ...rects]);
  if (!u) return null;
  pushUndo();
  const keep = zs[0];
  keep.pts = u;
  keep.joins = zs.flatMap(z => z.joins || []);
  const del = new Set(zs.slice(1).map(z => z.id));
  entsSet(S.ents.filter(e => !del.has(e.id)));
  selClear();
  selAdd(keep.id);
  changed();
  return keep;
}
function mkZoneMerge() {
  const picked = [];
  const sel = S.ents.filter(e => S.sel.has(e.id) && ZT.includes(e.type));
  if (sel.length >= 2) {
    const r = mergeZones(sel);
    log(
      r
        ? `Объединено в один ${r.type === 'floorz' ? 'пол' : 'потолок'}: ${(Math.abs(polyArea(r.pts)) / 1e6).toFixed(2).replace('.', ',')} м²`
        : 'Выделите полы или потолки одного типа',
      !r
    );
    return null;
  }
  return {
    name: 'zmerge',
    base: () => null,
    prompt: () => `Объединить: щёлкайте по полам или потолкам (${picked.length}), Enter — объединить:`,
    onPoint(p) {
      const z = zoneAtPt(p);
      if (!z || picked.includes(z)) return;
      if (picked.length && picked[0].type !== z.type) {
        log('Объединяются зоны одного типа: только полы или только потолки', true);
        return;
      }
      picked.push(z);
      selAdd(z.id);
    },
    onEnter() {
      const r = mergeZones(picked);
      log(
        r
          ? `Объединено: ${(Math.abs(polyArea(r.pts)) / 1e6).toFixed(2).replace('.', ',')} м²`
          : 'Нужно минимум две зоны',
        !r
      );
      return 'end';
    }
  };
}
defineTools({
  ztrans: {
    command: { t: 'ПЕРЕХОД', m: mkZoneSplit, a: ['ztrans', 'переход', 'граница'] },
    title: 'Переход: граница внутри пола или потолка, зона делится на две · ПЕРЕХОД',
    icon: '<rect x="3" y="4" width="14" height="12"/><path d="M10 2v16" class="t"/><path d="M8.5 8h3M8.5 12h3" class="t"/>'
  },
  zmerge: {
    command: { t: 'ОБЪЕДИНИТЬ', m: mkZoneMerge, a: ['zmerge', 'объединить', 'объединитьпол'] },
    title: 'Объединить полы или потолки в один, вместе с проёмами между ними · ОБЪЕДИНИТЬ',
    icon: '<path d="M2 5h7v10H2zM11 5h7v10h-7z"/><path d="M9 10h2" class="t"/>'
  }
});
