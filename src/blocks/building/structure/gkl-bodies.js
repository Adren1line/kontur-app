/**
 * blocks/building/structure/gkl-bodies.js
 *
 * Modelled GKL bodies: boxes, suspended fireplaces, niches.
 */
import { S, ensureLayer, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { TFONT, ctx } from '../../../core/env.js';
import {
  P,
  add,
  dist,
  dot,
  fmt,
  fmtNum,
  inPoly,
  mid,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  segPt,
  sub
} from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { entsPush, newId, selSet } from '../../../core/model-api.js';
import { XT } from '../../../core/xt.js';
import { hex2rgb } from '../../catalog/index.js';
import { cR, esc, log, openGroups, xGroups } from '../../uikit/index.js';
import { hexA, pathPoly, seg, w2s } from '../../view2d/index.js';
import { V3, edgeMat, groupAddMesh, matFor, meshGroup } from '../../view3d/index.js';
import { SH_T, SH_W, pack1D, packSheets, sheetLen, studStock, surfPieces } from '../walls/gkl-sheets.js';
import { WALL_FLOOR_REACH, floorBodyCut } from '../walls/wall-floor-cut.js';
import { SHEETS } from '../walls/wall-types.js';
import { wallInfo } from '../walls/walls.js';
import { loadCheck } from './reinforcement.js';
import { gbOps } from './revision-hatches.js';

/* ---------- modelled GKL bodies (boxes, suspended fireplace, niches) ---------- */
const GB_MOUNT = {
  floor: 'Стоит на полу',
  wall: 'Консольно на стене',
  ceil: 'Подвешен к перекрытию',
  hung: 'На стене и к перекрытию'
};
export function gbodyCalc(e) {
  const pts = e.pts,
    h = e.z1 - e.z0,
    n = pts.length,
    step = e.step || 400,
    ly = e.ly || 1;
  const faces = [];
  let sheets = 0,
    area = 0,
    ps = [],
    pn = 0,
    corner = 0;
  const Ls = sheetLen(Math.min(h, 3000));
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n],
      L = dist(a, b);
    if (L < 1) continue;
    const against = (e.against || []).includes(i);
    const ops = gbOps(e)
      .filter(o => o.face === i)
      .map(o => ({ x0: L * o.c - o.w / 2, x1: L * o.c + o.w / 2, z0: o.z0 - e.z0, z1: o.z1 - e.z0 }));
    faces.push({ i, a, b, L, against, ops });
    if (against) continue;
    for (let k = 0; k < ly; k++) {
      const pc = surfPieces(L, h, ops, k % 2 ? SH_W / 2 : 0, Ls, k);
      sheets += packSheets(pc, Ls);
      area += pc.reduce((s, p) => s + p.w * p.h, 0) / 1e6;
    }
    const nv = Math.max(0, Math.ceil(L / step) - 1);
    for (let j = 0; j < nv; j++) ps.push(h);
    corner += h;
    for (const o of ops) {
      pn += (o.x1 - o.x0 + 300) * 2;
      ps.push(h, h);
    }
  }
  for (let i = 0; i < n; i++) ps.push(h);
  pn += closedSegs(pts).reduce((s, q) => s + dist(q.a, q.b), 0) * 2;
  const A = Math.abs(polyArea(pts));
  const caps = [];
  if (e.bot) caps.push('bot');
  if (e.top) caps.push('top');
  for (const c of caps) {
    for (let k = 0; k < ly; k++) {
      sheets += Math.max(1, Math.ceil((A / (SH_W * Ls)) * 1.2));
      area += A / 1e6;
    }
    pn += 0;
    for (let y = step; y < Math.sqrt(A); y += step) ps.push(Math.sqrt(A));
    corner += closedSegs(pts).reduce((s, q) => s + dist(q.a, q.b), 0);
  }
  const psL = ps.reduce((s, x) => s + x, 0);
  const mass = area * 9.5 + ((psL + pn) / 1000) * 0.65;
  const fixN =
    e.mount === 'floor'
      ? Math.ceil(closedSegs(pts).reduce((s, q) => s + dist(q.a, q.b), 0) / 800)
      : e.mount === 'ceil'
        ? Math.max(4, Math.ceil(A / (600 * 600)))
        : Math.max(4, Math.ceil(faces.filter(f => f.against).reduce((s, f) => s + f.L, 0) / 500) * 2);
  return { faces, sheets, area, psCount: pack1D(ps, studStock(h)), pnLen: pn, corner, mass, fixN, A, h };
}
XT.gbody = {
  layer: 'Конструкции',
  /** A box that stands on the floor has the property «Чистовой пол под элементом» (off by default): the screed goes under it, the finish ends at it. */
  floorFin: e => ((+e.z0 || 0) <= WALL_FLOOR_REACH ? { def: false } : null),
  floorFinFoot: true,
  /** The footprint of a box that stands on the floor (it starts no higher than WALL_FLOOR_REACH). */
  cut: (e, where) =>
    where === 'floor' && (+e.z0 || 0) <= WALL_FLOOR_REACH && (+e.z1 || 0) > 0 && e.pts && e.pts.length > 2
      ? floorBodyCut([e.pts])
      : null,
  prims: e => closedSegs(e.pts),
  dist: e => null,
  keys: e => [...e.pts.map(p => ({ p, k: 'end' })), ...closedSegs(e.pts).map(s => ({ p: mid(s.a, s.b), k: 'mid' }))],
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  inside: (e, p) => inPoly(p, e.pts),
  draw(e, color, o, ghost, col) {
    pathPoly(e.pts);
    if (!ghost) {
      ctx.fillStyle = hexA('#d6d3cc', 0.12);
      ctx.fill();
      ctx.save();
      pathPoly(e.pts);
      ctx.clip();
      ctx.fillStyle = hexA(col, 0.35);
      const bb = e.pts.map(w2s);
      const x0 = Math.min(...bb.map(p => p.x)),
        x1 = Math.max(...bb.map(p => p.x)),
        y0 = Math.min(...bb.map(p => p.y)),
        y1 = Math.max(...bb.map(p => p.y));
      for (let x = x0; x < x1; x += 6) for (let y = y0 + ((x / 6) % 2) * 3; y < y1; y += 6) ctx.fillRect(x, y, 1, 1);
      ctx.restore();
    }
    ctx.lineWidth = o.hover ? 2.4 : 1.5;
    if (e.mount !== 'floor') ctx.setLineDash([8, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const f of e.ops || []) {
      const a = e.pts[f.face],
        b = e.pts[(f.face + 1) % e.pts.length];
      if (!a || !b) continue;
      const u = nrm(sub(b, a)),
        L = dist(a, b);
      const p0 = add(a, mul(u, L * f.c - f.w / 2)),
        p1 = add(a, mul(u, L * f.c + f.w / 2));
      ctx.lineWidth = 3;
      seg(p0, p1);
    }
    if (!ghost) {
      const c = w2s(polyCentroid(e.pts));
      if (Math.sqrt(Math.abs(polyArea(e.pts))) * view.k > 50) {
        ctx.font = `10.5px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col;
        ctx.fillText(e.name || 'ГКЛ', c.x, c.y - 7);
        ctx.fillText(`+${fmt(e.z0)}…+${fmt(e.z1)}`, c.x, c.y + 7);
      }
    }
  },
  k3: e => 0,
  build3(e) {
    if (e.pts.length < 3) return null;
    const col = (e.fin && e.fin.col) || '#ece9e2';
    const sh = new THREE.Shape(e.pts.map(p => new THREE.Vector2(p.x, p.y)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: e.z1 - e.z0, bevelEnabled: false });
    const m = new THREE.Mesh(geo, matFor(hex2rgb(col)));
    m.userData.base = m.material;
    m.castShadow = true;
    m.receiveShadow = true;
    const g = new THREE.Group();
    g.add(m);
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edgeMat());
    l.userData.edge = true;
    l.visible = V3.edges;
    g.add(l);
    const mb = MB();
    for (const o of e.ops || []) {
      const a = e.pts[o.face],
        b = e.pts[(o.face + 1) % e.pts.length];
      if (!a || !b) continue;
      const u = nrm(sub(b, a)),
        nn = P(u.y, -u.x),
        L = dist(a, b);
      const inw = inPoly(add(mid(a, b), mul(nn, 5)), e.pts) ? nn : mul(nn, -1);
      const o0 = add(a, mul(u, L * o.c));
      const xf = (x, y, z) => {
        const q = add(add(o0, mul(u, x)), mul(inw, y));
        return [q.x, q.y, z];
      };
      const m2 = MB(xf);
      m2.box(-o.w / 2, -2, o.z0 - e.z0, o.w / 2, Math.min(o.depth || 300, 200), o.z1 - e.z0, '#2b2f35');
      m2.meshes().forEach(x => mb.raw(x.color, x.op, x.pos));
    }
    const gm = meshGroup(mb.meshes(), {});
    // in the export mode meshGroup gives a raw group, which a THREE group cannot hold: it is carried in userData.rawKids
    groupAddMesh(g, gm);
    g.position.z = e.z0;
    return g;
  },
  parts3(e) {
    const R = gbodyCalc(e);
    const mb = MB();
    const z0 = e.z0,
      z1 = e.z1,
      ly = e.ly || 1,
      step = e.step || 400;
    for (const f of R.faces) {
      const u = nrm(sub(f.b, f.a)),
        nn0 = P(u.y, -u.x);
      const out = inPoly(add(mid(f.a, f.b), mul(nn0, 5)), e.pts) ? mul(nn0, -1) : nn0;
      const xf = (x, y, z) => {
        const q = add(add(f.a, mul(u, x)), mul(out, y));
        return [q.x, q.y, z];
      };
      const m2 = MB(xf);
      m2.tag('Каркас ПС/ПН 50');
      m2.box(0, -50, z0, f.L, 0, z0 + 40, '#a7afb8');
      m2.box(0, -50, z1 - 40, f.L, 0, z1, '#a7afb8');
      const nv = Math.max(0, Math.ceil(f.L / step) - 1);
      for (let j = 0; j <= nv + 1; j++) {
        const x = Math.min(f.L - 50, (j * f.L) / (nv + 1));
        m2.box(x, -50, z0, x + 50, 0, z1, '#b9c0c8');
      }
      if (!f.against) {
        for (let k = 0; k < ly; k++) {
          m2.tag(`Обшивка ГКЛ, слой ${k + 1}`);
          const pc = surfPieces(f.L, z1 - z0, f.ops, k % 2 ? SH_W / 2 : 0, sheetLen(Math.min(z1 - z0, 3000)), k);
          for (const p of pc)
            m2.box(
              p.x0 + 3,
              k * SH_T,
              z0 + p.z0 + 3,
              p.x1 - 3,
              (k + 1) * SH_T,
              z0 + p.z1 - 3,
              (SHEETS[e.sheet] || SHEETS['ГКЛ']).col
            );
        }
      } else {
        m2.tag('Крепление к стене');
        for (let x = 150; x < f.L; x += 500) {
          m2.box(x - 20, -50, z0 + 100, x + 20, 10, z0 + 160, '#6f7883');
          m2.box(x - 20, -50, z1 - 160, x + 20, 10, z1 - 100, '#6f7883');
        }
      }
      m2.meshes().forEach(m => {
        mb.tag(m.tag);
        mb.raw(m.color, m.op, m.pos);
      });
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `${e.name || 'Тело из ГКЛ'} · ${GB_MOUNT[e.mount]}`,
  panel(e) {
    const R = gbodyCalc(e);
    const faces = e.pts.map((_, i) => i);
    let ops = (e.ops || [])
      .map(
        (o, i) =>
          `<div class="colrow colrow-gkl"><b>${i + 1}</b><select data-x="ops.${i}.face">${faces.map(f => `<option value="${f}" ${f === o.face ? 'selected' : ''}>грань ${f + 1}</option>`).join('')}</select><input type="number" data-x="ops.${i}.w" data-xt="n" value="${fmt(o.w)}" title="Ширина" aria-label="Ширина"><input type="number" data-x="ops.${i}.z0" data-xt="n" value="${fmt(o.z0)}" title="Низ" aria-label="Низ"><input type="number" data-x="ops.${i}.z1" data-xt="n" value="${fmt(o.z1)}" title="Верх" aria-label="Верх"><input type="number" step="0.05" data-x="ops.${i}.c" data-xt="n" value="${esc(o.c)}" title="Положение по грани 0…1" aria-label="Положение"><button class="btn" data-xa="delop" data-i="${i}" style="padding:1px 6px" aria-label="Удалить">×</button></div>`
      )
      .join('');
    const ag = faces
      .map(
        f =>
          `<label class="ck"><input type="checkbox" data-xa="against" data-i="${f}" ${(e.against || []).includes(f) ? 'checked' : ''}>${f + 1}</label>`
      )
      .join('');
    return (
      xGroups(e, [
        [
          'Общее',
          GB_MOUNT[e.mount],
          [
            ['Название', 'name', 't'],
            ['Крепление', 'mount', 's', Object.entries(GB_MOUNT)],
            ['Низ, отметка', 'z0', 'n'],
            ['Верх, отметка', 'z1', 'n'],
            ['Закрыть низ', 'bot', 'b'],
            ['Закрыть верх', 'top', 'b']
          ]
        ],
        [
          'Каркас и обшивка',
          `${e.ly}×${e.sheet}`,
          [
            [
              'Слоёв ГКЛ',
              'ly',
              's',
              [
                [1, '1'],
                [2, '2']
              ]
            ],
            [
              'Лист',
              'sheet',
              's',
              Object.keys(SHEETS)
                .filter(k => !k.startsWith('b:'))
                .map(k => [k, SHEETS[k].n])
            ],
            ['Шаг стоек', 'step', 'n'],
            ['Цвет отделки', 'fin.col', 'c']
          ]
        ],
        [
          'Примыкание к стене',
          (e.against || []).length ? `граней: ${(e.against || []).length}` : 'нет',
          `<dt>Грани у стены</dt><dd>${ag}</dd>`
        ],
        [
          'Проёмы и порталы',
          (e.ops || []).length ? `${e.ops.length} шт` : 'нет',
          `<div class="colrow colrow-gkl muted"><span>№</span><span>Грань</span><span>Ширина</span><span>Низ</span><span>Верх</span><span>Место</span><span></span></div>${ops}<div class="btnrow"><button class="btn" data-xa="addop">+ Проём (портал камина, ниша)</button></div>`
        ]
      ]) +
      `<dl class="props">${cR('Листов ГКЛ (раскрой)', R.sheets + ' шт')}${cR('Площадь обшивки', fmtNum(R.area, 2) + ' м²')}${cR('Стоек ПС', R.psCount + ' шт')}${cR('Масса тела, ≈', Math.round(R.mass) + ' кг')}${cR('Точек крепления', R.fixN)}</dl>` +
      (e.mount !== 'floor'
        ? `<div class="btnrow"><button class="btn pri" data-xa="gbload">Проверить крепление: нагрузка ${Math.round(R.mass)} кг на стену</button></div>`
        : '')
    );
  },
  action(e, a, el, btn) {
    const i = btn ? +btn.dataset.i : 0;
    if (a === 'addop') {
      pushUndo();
      e.ops = e.ops || [];
      e.ops.push({ face: 0, c: 0.5, w: 700, z0: e.z0 + 200, z1: e.z0 + 650, depth: 300 });
      openGroups.add('Проёмы и порталы');
      changed();
    }
    if (a === 'delop') {
      pushUndo();
      e.ops.splice(i, 1);
      changed();
    }
    if (a === 'against') {
      pushUndo();
      e.against = e.against || [];
      const k = e.against.indexOf(i);
      if (k >= 0) e.against.splice(k, 1);
      else e.against.push(i);
      changed();
    }
    if (a === 'gbload') gbodyLoad(e);
  },
  spec(e, put) {
    const R = gbodyCalc(e);
    const S_ = 'ГКЛ: раскрой и каркас (шт)';
    put(
      S_,
      'gbs' + e.sheet,
      { name: `Лист ${SHEETS[e.sheet].n} 1200×${fmt(sheetLen(Math.min(R.h, 3000)))}×12,5 — тела из ГКЛ`, u: 'шт' },
      r => {
        r.q += R.sheets;
        r.ids.push(e.id);
      }
    );
    put(S_, 'gbps', { name: `Профиль ПС 50/50, L=${R.h > 3000 ? 4000 : 3000} — тела из ГКЛ`, u: 'шт' }, r => {
      r.q += R.psCount;
      r.ids.push(e.id);
    });
    put(S_, 'gbpn', { name: 'Профиль ПН 50/40, L=3000 — тела из ГКЛ', u: 'шт' }, r => {
      r.q += Math.ceil((R.pnLen / 3000) * 1.05);
      r.ids.push(e.id);
    });
    put(S_, 'gbpu', { name: 'Уголок защитный ПУ 31×31, L=3000', u: 'шт' }, r => {
      r.q += Math.ceil((R.corner / 3000) * 1.05);
      r.ids.push(e.id);
    });
  }
};
function gbodyLoad(e) {
  const R = gbodyCalc(e);
  let best = null,
    bd = Infinity;
  for (const f of R.faces)
    if (f.against || !best)
      for (const w of S.ents) {
        if (w.type !== 'wall') continue;
        const m = mid(f.a, f.b);
        const d = dist(segPt(w.a, w.b, m), m);
        if (d < bd) {
          bd = d;
          best = { w, m };
        }
      }
  if (!best || bd > 600) {
    log('Не нашёл стену рядом с телом — отметьте грани, примыкающие к стене', true);
    return;
  }
  const wi = wallInfo(best.w);
  const t = dot(sub(best.m, best.w.a), wi.u);
  const side = dot(sub(best.m, best.w.a), wi.n) >= 0 ? 1 : -1;
  const depth = Math.max(100, Math.sqrt(R.A) / 2);
  let L = S.ents.find(x => x.type === 'load' && x.src === e.id);
  pushUndo();
  if (!L) {
    L = {
      type: 'load',
      host: best.w.id,
      t,
      z: (e.z0 + e.z1) / 2,
      side,
      kg: Math.round(R.mass),
      k: 'static',
      dir: 'down',
      angle: 0,
      ecc: Math.round(depth),
      n: R.fixN,
      s: Math.max(100, e.z1 - e.z0 - 260),
      src: e.id,
      id: newId(),
      layer: ensureLayer('Усиления')
    };
    entsPush(L);
  } else Object.assign(L, { host: best.w.id, t, side, kg: Math.round(R.mass), ecc: Math.round(depth), n: R.fixN });
  selSet([L.id]);
  changed();
  const c = loadCheck(L);
  log(`Нагрузка от тела: ${L.kg} кг, эксцентриситет ${L.ecc} мм → ${c.verdict}`, c.u > 1);
}
