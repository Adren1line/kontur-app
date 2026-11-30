import { wallsFootprint } from './floors.js';
import { lvCur } from './levels.js';
import { finishIf, kw } from '../../commands/commands.js';
import { defineTools } from '../../commands/tools.js';
import { xRows } from '../../uikit/forms.js';
import { log } from '../../uikit/messages.js';
import { pathPoly, seg } from '../../view2d/render.js';
import { w2s } from '../../view2d/viewport.js';
import { meshGroup } from '../../view3d/scene.js';
import { S, ensureLayer } from '../../../core/document.js';
import { D2R, TFONT, ctx } from '../../../core/env.js';
import { P, add, dist, fmt, inPoly, mul, polyCentroid } from '../../../core/geom.js';
import { addEnt, changed } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { XT } from '../../../core/xt.js';

/**
 * blocks/building/slabs/roof.js
 *
 * Roof — a visual element (no layers, no structure): over an outline (by points or the outline of the level's
 * walls). Kinds: flat, shed (односкатная), gable (двускатная), hip (вальмовая). Pitched roofs are laid over the
 * smallest rectangle around the outline (ridge along its long side, or across it); the eaves overhang the outline
 * by `ov`; the slopes have a thickness `th`; gable ends are filled with a wall colour.
 */













const ROOFK = { gable: 'Двускатная', hip: 'Вальмовая', shed: 'Односкатная', flat: 'Плоская' };
/** Smallest rectangle around the points: centre c, long axis u, length L, width W. */
function roofRect(pts) {
  let best = null;
  const H = pts;
  for (let i = 0; i < H.length; i++) {
    const a = H[i],
      b = H[(i + 1) % H.length];
    const l = dist(a, b);
    if (l < 1) continue;
    const ux = (b.x - a.x) / l,
      uy = (b.y - a.y) / l;
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const p of H) {
      const u = p.x * ux + p.y * uy,
        v = -p.x * uy + p.y * ux;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area - 1e-6) best = { area, ux, uy, u0, u1, v0, v1 };
  }
  if (!best) return null;
  const { ux, uy, u0, u1, v0, v1 } = best;
  const cu = (u0 + u1) / 2,
    cv = (v0 + v1) / 2;
  let L = u1 - u0,
    W = v1 - v0,
    u = P(ux, uy);
  if (W > L) {
    [L, W] = [W, L];
    u = P(-uy, ux);
  }
  return { c: P(cu * ux - cv * uy, cu * uy + cv * ux), u, L, W };
}
/** Default base height: the top of the walls of the level. */
function roofBaseZ() {
  let z = 0;
  for (const w of S.ents) if (w.type === 'wall') z = Math.max(z, (+w.z || 0) + (+w.h || 0));
  return z || (lvCur() ? (lvCur().h || 3000) - 300 : 2700);
}
/**
 * Roof planes in world coordinates: [{pts3: [[x,y,z]…], kind: 'slope' | 'gable'}] plus the plan lines.
 * z of the eaves at the outline is e.z (the wall top); the eaves go out by ov and down with the slope.
 */
function roofPlanes(e) {
  const kind = e.kind || 'gable';
  const ov = +e.ov || 0,
    a = Math.max(0, Math.min(70, +e.slope || 30)) * D2R,
    z0 = +e.z || 0;
  const out = { planes: [], lines: [], outline: null };
  if (kind === 'flat' || e.pts.length < 3) {
    // the outline pushed out by the overhang: every edge moved out by ov, corners at the crossings
    const Q = e.pts,
      n = Q.length;
    let ar = 0;
    for (let i = 0; i < n; i++) ar += Q[i].x * Q[(i + 1) % n].y - Q[(i + 1) % n].x * Q[i].y;
    const sg = ar > 0 ? 1 : -1; // outward normal: to the right of a ccw outline
    const ln = i => {
      const a = Q[i],
        b = Q[(i + 1) % n];
      const L = dist(a, b) || 1;
      const u = P((b.x - a.x) / L, (b.y - a.y) / L),
        nn = P(u.y * sg, -u.x * sg);
      return { p: add(a, mul(nn, ov)), u };
    };
    const pts = Q.map((q, i) => {
      const A = ln((i - 1 + n) % n),
        B = ln(i);
      const den = A.u.x * B.u.y - A.u.y * B.u.x;
      if (Math.abs(den) < 1e-9) return B.p;
      const t = ((B.p.x - A.p.x) * B.u.y - (B.p.y - A.p.y) * B.u.x) / den;
      return add(A.p, mul(A.u, t));
    });
    out.planes.push({ pts3: pts.map(p => [p.x, p.y, z0 + (+e.th || 200)]), kind: 'slope' });
    out.outline = pts;
    return out;
  }
  const R = roofRect(e.pts);
  if (!R) return out;
  let u = R.u,
    L = R.L,
    W = R.W;
  if (e.ridge === 'across') {
    u = P(-u.y, u.x);
    [L, W] = [W, L];
  }
  const v = P(-u.y, u.x);
  const at = (x, y, z) => {
    const p = add(add(R.c, mul(u, x)), mul(v, y));
    return [p.x, p.y, z];
  };
  const t = Math.tan(a);
  const hx = L / 2 + ov,
    hy = W / 2 + ov;
  // the slopes rest on the outer top edge of the walls: their top at the outline is lifted by the thickness of
  // the roof and by half the wall over the slope (otherwise the wall tops show through the eaves)
  let hw = 0;
  for (const w of S.ents) if (w.type === 'wall') hw = Math.max(hw, (+w.th || 0) / 2);
  const lift = (+e.th || 200) / Math.cos(a) + hw * t;
  const zE = z0 + lift - ov * t; // eaves edge (lowered by the overhang)
  out.outline = [at(-hx, -hy, 0), at(hx, -hy, 0), at(hx, hy, 0), at(-hx, hy, 0)].map(q => P(q[0], q[1]));
  if (kind === 'shed') {
    const zH = z0 + lift + (W + ov) * t;
    out.planes.push({ pts3: [at(-hx, -hy, zE), at(hx, -hy, zE), at(hx, hy, zH), at(-hx, hy, zH)], kind: 'slope' });
    // the high side wall up to the roof
    out.planes.push({
      pts3: [at(-L / 2, W / 2, z0), at(L / 2, W / 2, z0), at(L / 2, W / 2, z0 + W * t), at(-L / 2, W / 2, z0 + W * t)],
      kind: 'gable'
    });
    for (const s of [-1, 1])
      out.planes.push({
        pts3: [at((s * L) / 2, -W / 2, z0), at((s * L) / 2, W / 2, z0), at((s * L) / 2, W / 2, z0 + W * t)],
        kind: 'gable'
      });
    return out;
  }
  const zR = z0 + lift + (W / 2) * t; // ridge
  const zG = z0 + (W / 2) * t; // top of the gable wall (under the slopes)
  if (kind === 'gable') {
    out.planes.push({ pts3: [at(-hx, -hy, zE), at(hx, -hy, zE), at(hx, 0, zR), at(-hx, 0, zR)], kind: 'slope' });
    out.planes.push({ pts3: [at(hx, hy, zE), at(-hx, hy, zE), at(-hx, 0, zR), at(hx, 0, zR)], kind: 'slope' });
    for (const s of [-1, 1])
      out.planes.push({
        pts3: [at((s * L) / 2, -W / 2, z0), at((s * L) / 2, W / 2, z0), at((s * L) / 2, 0, zG + lift * 0.5)],
        kind: 'gable'
      });
    out.lines.push([at(-hx, 0, 0), at(hx, 0, 0)]);
    return out;
  }
  // hip: the ridge is shorter by the width; a square plan — a pyramid
  const r = Math.max(0, hx - hy);
  out.planes.push({ pts3: [at(-hx, -hy, zE), at(hx, -hy, zE), at(r, 0, zR), at(-r, 0, zR)], kind: 'slope' });
  out.planes.push({ pts3: [at(hx, hy, zE), at(-hx, hy, zE), at(-r, 0, zR), at(r, 0, zR)], kind: 'slope' });
  out.planes.push({ pts3: [at(hx, -hy, zE), at(hx, hy, zE), at(r, 0, zR)], kind: 'slope' });
  out.planes.push({ pts3: [at(-hx, hy, zE), at(-hx, -hy, zE), at(-r, 0, zR)], kind: 'slope' });
  out.lines.push([at(-r, 0, 0), at(r, 0, 0)]);
  for (const [x, y] of [
    [hx, -hy],
    [hx, hy],
    [-hx, hy],
    [-hx, -hy]
  ])
    out.lines.push([at(x, y, 0), at(Math.sign(x) * r, 0, 0)]);
  return out;
}
/** Area of the slopes, m². */
function roofArea(e) {
  let A = 0;
  for (const pl of roofPlanes(e).planes) {
    if (pl.kind !== 'slope') continue;
    const q = pl.pts3;
    for (let i = 1; i + 1 < q.length; i++) {
      const u = [q[i][0] - q[0][0], q[i][1] - q[0][1], q[i][2] - q[0][2]],
        v = [q[i + 1][0] - q[0][0], q[i + 1][1] - q[0][1], q[i + 1][2] - q[0][2]];
      A += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
  }
  return A / 1e6;
}
XT.roof = {
  layer: 'Кровля',
  prims: e => {
    const R = roofPlanes(e);
    const o = R.outline || e.pts;
    const segs = o.map((p, i) => ({ t: 's', a: p, b: o[(i + 1) % o.length] }));
    return segs;
  },
  dist: (e, p) => {
    const R = roofPlanes(e);
    const o = R.outline || e.pts;
    return inPoly(p, o) ? 0.5 : null;
  },
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => roofPlanes(e).outline || e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((p, i) => ({ p, apply: set((n, q) => (n.pts[i] = q)) })),
  draw(e, color, o, ghost, col) {
    const R = roofPlanes(e);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = o.hover ? 2 : 1.1;
    ctx.setLineDash([10, 5]);
    pathPoly(R.outline || e.pts);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [a, b] of R.lines) seg(P(a[0], a[1]), P(b[0], b[1]));
    const c = w2s(polyCentroid(e.pts));
    ctx.fillStyle = col;
    ctx.font = `11px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `Крыша: ${(ROOFK[e.kind] || '').toLowerCase()}${e.kind === 'flat' ? '' : `, ${fmt(e.slope)}°`}`,
      c.x,
      c.y
    );
    ctx.restore();
  },
  k3: e => [e.pts, e.kind, e.slope, e.ov, e.th, e.z, e.ridge, e.col, e.gcol],
  build3(e) {
    const R = roofPlanes(e);
    const th = Math.max(20, +e.th || 200);
    const mb = MB(null);
    const col = e.col || '#7b3f32',
      gcol = e.gcol || '#e4dfd5';
    for (const pl of R.planes) {
      const q = pl.pts3;
      if (pl.kind === 'gable') {
        mb.tag('Фронтон');
        for (let i = 1; i + 1 < q.length; i++) {
          mb.tri3(gcol, q[0], q[i], q[i + 1]);
          mb.tri3(gcol, q[0], q[i + 1], q[i]);
        }
        continue;
      }
      mb.tag(e.kind === 'flat' ? 'Кровля плоская' : 'Скат кровли');
      const lo = q.map(p => [p[0], p[1], p[2] - th]);
      for (let i = 1; i + 1 < q.length; i++) {
        mb.tri3(col, q[0], q[i], q[i + 1]);
        mb.tri3('#5d5953', lo[0], lo[i + 1], lo[i]);
      }
      for (let i = 0; i < q.length; i++) {
        const j = (i + 1) % q.length;
        mb.tri3('#4b3a33', q[i], lo[i], lo[j]);
        mb.tri3('#4b3a33', q[i], lo[j], q[j]);
      }
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  panel: e =>
    xRows(e, [
      ['Тип', 'kind', 's', Object.entries(ROOFK)],
      ...(e.kind === 'flat'
        ? []
        : [
            ['Уклон, °', 'slope', 'n'],
            [
              'Конёк',
              'ridge',
              's',
              [
                ['along', 'вдоль длинной стороны'],
                ['across', 'поперёк']
              ]
            ]
          ]),
      ['Свес, мм', 'ov', 'n'],
      ['Толщина кровли, мм', 'th', 'n'],
      ['Отметка низа (верх стен), мм', 'z', 'n'],
      ['Цвет кровли', 'col', 'c'],
      ...(e.kind === 'gable' || e.kind === 'shed' ? [['Цвет фронтонов', 'gcol', 'c']] : []),
      ['Площадь скатов', `${roofArea(e).toFixed(1)} м² (визуальная модель)`, 'r']
    ]),
  spec(e, put) {
    put(
      'Кровля',
      'roof' + e.kind,
      { name: `Кровля ${(ROOFK[e.kind] || '').toLowerCase()} — площадь скатов (визуальная модель)`, u: 'м²' },
      r => {
        r.q = Math.round((r.q + roofArea(e)) * 10) / 10;
        r.ids.push(e.id);
      }
    );
  }
};
function mkRoof() {
  const pts = [];
  let kind = mkRoof.k || 'gable';
  const mk = pp => {
    const e = addEnt({
      type: 'roof',
      pts: pp,
      kind,
      slope: kind === 'flat' ? 0 : 30,
      ridge: 'along',
      ov: 400,
      th: 200,
      z: roofBaseZ(),
      col: '#7b3f32',
      gcol: '#e4dfd5',
      layer: ensureLayer('Кровля')
    });
    log(
      `Крыша ${ROOFK[kind].toLowerCase()}: скаты ${roofArea(e).toFixed(1)} м², низ на ${Math.round(e.z)} — уклон, свес и конёк в свойствах`
    );
    changed();
    return 'end';
  };
  const setK = k => {
    kind = mkRoof.k = k;
  };
  return {
    name: 'roof',
    bar: () =>
      pts.length
        ? null
        : [
            ...Object.entries(ROOFK).map(([k, n]) => ({ n, on: kind === k, a: () => setK(k) })),
            { n: 'По стенам этажа', a: () => finishIf(byWalls()), t: 'Контур по наружным граням стен' }
          ],
    base: () => pts[pts.length - 1],
    prompt: () =>
      !pts.length
        ? `Крыша (${ROOFK[kind].toLowerCase()}): первая точка контура или [Стены/Двускатная/Вальмовая/Односкатная/Плоская]:`
        : pts.length < 3
          ? 'Следующая точка:'
          : 'Следующая точка или Enter — замкнуть:',
    onPoint(p) {
      pts.push(p);
    },
    onInput(s) {
      const m = { двускатная: 'gable', вальмовая: 'hip', односкатная: 'shed', плоская: 'flat' };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        setK(k);
        return true;
      }
      if (!pts.length && kw(s, 'с', 'стены', 'w')) return byWalls();
      return false;
    },
    onEnter() {
      if (pts.length >= 3) return mk(pts.slice());
      return 'end';
    },
    preview(cur) {
      if (!pts.length) return;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#d9a35b';
      pathPoly(pts.concat([cur]), pts.length >= 2);
      ctx.stroke();
      ctx.restore();
    }
  };
  function byWalls() {
    const fp = wallsFootprint();
    if (!fp || fp.length < 3) {
      log('Не нашёл замкнутого контура стен — обведите крышу точками', true);
      return true;
    }
    return mk(fp.map(q => P(q.x, q.y)));
  }
}
defineTools({
  roof: {
    command: { t: 'КРЫША', m: mkRoof, a: ['roof', 'крыша', 'кровля'] },
    title: 'Крыша (визуальная): двускатная, вальмовая, односкатная, плоская — по стенам этажа или по точкам · КРЫША',
    icon: '<path d="M2 11l8-7 8 7"/><path d="M4 10v6h12v-6" class="t"/>'
  }
});

