import { lvCur } from '../slabs/levels.js';
import { isKnauf } from '../walls/wall-types.js';
import { lineX, wallInfo } from '../walls/walls.js';
import { defineTools } from '../../commands/tools.js';
import { esc } from '../../uikit/dom.js';
import { cR, setPathX, xGroups, xRows } from '../../uikit/forms.js';
import { drawEnt, pathPoly } from '../../view2d/render.js';
import { w2s } from '../../view2d/viewport.js';
import { meshGroup } from '../../view3d/scene.js';
import { S, ensureLayer, view, visible } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { C, D2R, TAU, ctx } from '../../../core/env.js';
import {
  P,
  add,
  ang,
  convexHull,
  dist,
  dot,
  inPoly,
  mid,
  mul,
  nrm,
  polyArea,
  segPt,
  sub,
} from '../../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../../core/history.js';
import { MB, roundPath } from '../../../core/mesh.js';
import { prism3, prismPoly, roundTread, slabXY } from '../../../core/solids.js';
import { XT } from '../../../core/xt.js';

/**
 * blocks/building/stairs/stairs.js
 *
 * Stairs: geometry, solids, treads/finishes, railings on stairs, plan, checks, walls under stairs.
 */
















/* stairs: clean solids (no overlaps), local editing of treads, finishes, cantilever treads from a wall,
   railing mounts (top / side to the stringer face / glass on point fixings / glass in a base profile / wall handrail)
   local frame: origin = middle of the first riser, +x = up the first flight, +y = to the left */
var STK = {
  straight: 'Прямая, одномаршевая',
  L: 'Г-образная (поворот 90°)',
  U: 'П-образная (поворот 180°)',
  spiral: 'Винтовая'
};
var STM = {
  conc: { n: 'Монолитный железобетон', col: '#b9b4ab' },
  wood: { n: 'Дерево на тетивах', col: '#b88a5a' },
  metal: { n: 'Металлокаркас (центральный косоур) + ступени', col: '#3d4248' },
  cant: { n: 'Консольные ступени из стены (без косоуров)', col: '#b88a5a' }
};
export var RLT = {
  bal: 'Балясины (вертикальное заполнение)',
  glass: 'Стекло триплекс',
  rods: 'Прутья горизонтальные',
  panel: 'Панель (сплошная)',
  none: 'Только поручень'
};
var RLM = {
  top: 'сверху на ступени (фланцы)',
  side: 'сбоку к торцу марша (кронштейны)',
  glass_side: 'стекло на точечных креплениях к торцу',
  glass_profile: 'стекло в зажимном профиле по торцу',
  wall: 'настенный поручень на кронштейнах'
};
var STF = {
  none: { n: 'без облицовки', th: 0, col: null },
  stone: { n: 'керамогранит / камень 20 мм', th: 20, col: '#d9d6cf' },
  wood: { n: 'накладная ступень — массив дуба 40 мм', th: 40, col: '#b88a5a' },
  tile: { n: 'плитка 10 мм на клею', th: 15, col: '#e9e6df' },
  micro: { n: 'микроцемент 3 мм', th: 3, col: '#c9c4bb' },
  carpet: { n: 'ковровое покрытие 8 мм', th: 8, col: '#8c7d6b' }
};
export function stairDefaults() {
  const lv = lvCur();
  return {
    w: 1000,
    H: lv.h || 3000,
    n: 0,
    g: 280,
    n1: 0,
    land: 'landing',
    gap: 150,
    turn: 'left',
    R: 1100,
    mat: 'conc',
    th: 160,
    openR: false,
    rails: {
      outer: { on: true, type: 'bal', mount: 'top', H: 900 },
      inner: { on: false, type: 'none', mount: 'wall', H: 900 }
    },
    z: 0,
    cut: 1200,
    fin: 'stone',
    nose: 30,
    cantSide: 'inner',
    tr: {},
    railOff: {}
  };
}
function stN(e) {
  return e.n > 0 ? Math.round(e.n) : Math.max(3, Math.min(30, Math.round(e.H / 170)));
}
function railsCfg(e) {
  if (e.rails) return e.rails;
  const on = s => e.rail === 'both' || e.rail === s;
  return {
    outer: { on: on('outer'), type: e.railType || 'bal', mount: 'top', H: e.railH || 900 },
    inner: { on: on('inner'), type: e.railType || 'bal', mount: 'top', H: e.railH || 900 }
  };
}
const trOf = (e, i) => (e.tr && e.tr[i]) || {};
const finOf = (e, i) => {
  const t = trOf(e, i);
  const k = t.fin || e.fin || 'none';
  return { k, ...(STF[k] || STF.none), th: t.th != null && t.th !== '' ? +t.th : (STF[k] || STF.none).th };
};
function stairGeo(e) {
  const n = stN(e),
    rh = e.H / n,
    g = e.g,
    w = e.w;
  const G = { n, rh, g, w, flights: [], lands: [], winders: [], outline: [], treads: [], rails: [], walk: [] };
  let ti = 0;
  const fp = (f, s, t) => [f.o[0] + f.d[0] * s - f.d[1] * t, f.o[1] + f.d[1] * s + f.d[0] * t];
  G.fp = fp;
  if (e.kind === 'spiral') {
    const R = e.R,
      r0 = 60,
      Rw = Math.max(r0 + 150, R * 0.62),
      da = g / Rw,
      k = n - 1;
    G.spiral = { R, r0, Rw, da, k };
    for (let j = 0; j < k; j++) {
      const a0 = j * da,
        a1 = (j + 1) * da + 0.08 * da;
      const poly = [];
      for (let q = 0; q <= 6; q++) {
        const a = a0 + ((a1 - a0) * q) / 6;
        poly.push([Math.cos(a) * R, Math.sin(a) * R]);
      }
      poly.push([Math.cos(a1) * r0, Math.sin(a1) * r0], [Math.cos(a0) * r0, Math.sin(a0) * r0]);
      G.treads.push({ poly, z: (j + 1) * rh, a0, a1, i: ti++ });
    }
    for (let q = 0; q <= 72; q++) {
      const a = (q / 72) * TAU;
      G.outline.push([Math.cos(a) * (R + 20), Math.sin(a) * (R + 20)]);
    }
    G.outline.pop();
    for (let q = 0; q <= k * 3; q++) {
      const a = (q / 3) * da;
      G.walk.push([Math.cos(a) * Rw, Math.sin(a) * Rw, rh + (a / da) * rh]);
    }
  } else {
    const flight = (o, d, k, z0) => {
      const f = { o, d, k, z0, g, w, rh, s: [0], i0: ti, idx: G.flights.length };
      for (let j = 0; j < k; j++) {
        const t = trOf(e, ti + j);
        f.s.push(f.s[j] + g + (+t.dg || 0));
      }
      f.run = f.s[k];
      G.flights.push(f);
      for (let j = 0; j < k; j++) {
        const t = trOf(e, ti);
        const eL = +t.extL || 0,
          eR = +t.extR || 0;
        G.treads.push({
          poly: [
            fp(f, f.s[j], -w / 2 - eR),
            fp(f, f.s[j + 1], -w / 2 - eR),
            fp(f, f.s[j + 1], w / 2 + eL),
            fp(f, f.s[j], w / 2 + eL)
          ],
          z: z0 + (j + 1) * rh,
          f,
          j,
          i: ti,
          eL,
          eR,
          round: t.round || ''
        });
        ti++;
      }
      return f;
    };
    if (e.kind === 'straight') {
      const f = flight([0, 0], [1, 0], n - 1, 0);
      G.outline = [
        [0, -w / 2],
        [f.run, -w / 2],
        [f.run, w / 2],
        [0, w / 2]
      ];
      G.walk = [
        [0, 0, rh],
        [f.run + 120, 0, e.H]
      ];
    } else {
      let n1 = e.n1 > 0 ? Math.round(e.n1) : Math.round(n / 2);
      const win = e.kind === 'L' && e.land === 'winder';
      n1 = Math.max(2, Math.min(n - (win ? 4 : 2), n1));
      const f1 = flight([0, 0], [1, 0], n1 - 1, 0);
      const L1 = f1.run;
      const zl = n1 * rh;
      if (e.kind === 'L') {
        const sq = [
          [L1, -w / 2],
          [L1 + w, -w / 2],
          [L1 + w, w / 2],
          [L1, w / 2]
        ];
        if (!win) {
          G.lands.push({ poly: sq, z: zl });
          const f2 = flight([L1 + w / 2, w / 2], [0, 1], n - n1 - 1, zl);
          const L2 = f2.run;
          G.outline = [
            [0, -w / 2],
            [L1 + w, -w / 2],
            [L1 + w, w / 2 + L2],
            [L1, w / 2 + L2],
            [L1, w / 2],
            [0, w / 2]
          ];
          G.walk = [
            [0, 0, rh],
            [L1 + w / 2, 0, zl],
            [L1 + w / 2, w / 2 + L2 + 120, e.H]
          ];
        } else {
          const D = [L1, w / 2];
          const hit = a => {
            const c = Math.cos(a),
              s = Math.sin(a);
            let best = 1e9;
            if (c > 1e-9) best = Math.min(best, (L1 + w - D[0]) / c);
            if (s < -1e-9) best = Math.min(best, (-w / 2 - D[1]) / s);
            return [D[0] + c * best, D[1] + s * best];
          };
          const angs = [-Math.PI / 2, -Math.PI / 3, -Math.PI / 6, 0];
          const B = [L1 + w, -w / 2];
          for (let q = 0; q < 3; q++) {
            const p0 = hit(angs[q]),
              p1 = hit(angs[q + 1]);
            const poly = [D, p0];
            if (angs[q] < -Math.PI / 4 && angs[q + 1] > -Math.PI / 4) poly.push(B);
            poly.push(p1);
            G.winders.push({ poly, z: zl + q * rh, i: ti++, winder: q });
          }
          const f2 = flight([L1 + w / 2, w / 2], [0, 1], n - n1 - 3, zl + 2 * rh);
          const L2 = f2.run;
          G.outline = [
            [0, -w / 2],
            [L1 + w, -w / 2],
            [L1 + w, w / 2 + L2],
            [L1, w / 2 + L2],
            [L1, w / 2],
            [0, w / 2]
          ];
          G.walk = [
            [0, 0, rh],
            [L1 + w * 0.55, -w * 0.05, zl + rh],
            [L1 + w / 2, w / 2 + L2 + 120, e.H]
          ];
        }
      } else {
        const gap = Math.max(0, e.gap || 0);
        G.lands.push({
          poly: [
            [L1, -w / 2],
            [L1 + w, -w / 2],
            [L1 + w, 1.5 * w + gap],
            [L1, 1.5 * w + gap]
          ],
          z: zl
        });
        const f2 = flight([L1, w + gap], [-1, 0], n - n1 - 1, zl);
        const L2 = f2.run;
        G.outline = [
          [Math.min(0, L1 - L2), -w / 2],
          [L1 + w, -w / 2],
          [L1 + w, 1.5 * w + gap],
          [Math.min(0, L1 - L2), 1.5 * w + gap]
        ];
        G.walk = [
          [0, 0, rh],
          [L1 + w / 2, 0, zl],
          [L1 + w / 2, w + gap, zl],
          [L1 - L2 - 120, w + gap, e.H]
        ];
      }
    }
  }
  stairRails(e, G);
  if (e.turn === 'right') {
    const m = p => {
      p[1] = -p[1];
    };
    G.treads.forEach(t => t.poly.forEach(m));
    G.lands.forEach(t => t.poly.forEach(m));
    G.winders.forEach(t => t.poly.forEach(m));
    G.outline.forEach(m);
    G.walk.forEach(m);
    G.rails.forEach(r => {
      r.segs.forEach(sg => sg.pts.forEach(m));
      r.posts.forEach(m);
      r.bals.forEach(m);
    });
    G.flights.forEach(f => {
      f.o = [f.o[0], -f.o[1]];
      f.d = [f.d[0], -f.d[1]];
      f.mir = true;
    });
    for (const L of [G.treads, G.lands, G.winders]) L.forEach(t => t.poly.reverse());
    G.outline.reverse();
  }
  return G;
}
// railing lines: handrail top through the nosings, posts and balusters on tread middles
function stairRails(e, G) {
  const RC = railsCfg(e),
    F = G.flights,
    w = G.w,
    fp = G.fp,
    rh = G.rh;
  for (const side of ['outer', 'inner']) {
    const c = RC[side];
    if (!c || !c.on) continue;
    const sgn = side === 'outer' ? -1 : 1;
    const out = ['side', 'glass_side', 'glass_profile'].includes(c.mount);
    const ins = c.mount === 'wall' ? 70 : out ? -45 : 40;
    const t = sgn * (w / 2 - ins);
    const H = +c.H || 900;
    const R = { side, cfg: c, H, pts: [], posts: [], bals: [], segs: [], nrm: [] };
    if (e.kind === 'spiral') {
      if (side !== 'outer') continue;
      const S_ = G.spiral;
      const ri = S_.R - ins;
      const P_ = [];
      for (let q = 0; q <= S_.k * 3; q++) {
        const a = (q / 3) * S_.da;
        P_.push([Math.cos(a) * ri, Math.sin(a) * ri, rh + (a / S_.da) * rh + H]);
      }
      R.segs.push({ pts: P_ });
      for (const tr of G.treads) {
        const am = (tr.a0 + tr.a1) / 2;
        const nb = Math.max(1, Math.ceil((ri * (tr.a1 - tr.a0)) / 115));
        for (let q = 0; q < nb; q++) {
          const aq = tr.a0 + ((tr.a1 - tr.a0) * (q + 0.5)) / nb;
          R.bals.push([Math.cos(aq) * ri, Math.sin(aq) * ri, tr.z]);
        }
        if (tr.i % 4 === 0 || tr.i === G.treads.length - 1) R.posts.push([Math.cos(am) * ri, Math.sin(am) * ri, tr.z]);
      }
    } else {
      const off = f => !!(e.railOff && e.railOff[side + ':' + f.idx]);
      const fl = f => {
        const pts = [];
        for (let j = 0; j <= f.k; j++) pts.push([...fp(f, f.s[j], t), f.z0 + (j + 1) * rh + H]);
        for (let j = 0; j < f.k; j++) {
          const s0 = f.s[j],
            s1 = f.s[j + 1],
            zt = f.z0 + (j + 1) * rh;
          const nb = Math.max(2, Math.ceil((s1 - s0) / 115));
          if (j === 0 || j === f.k - 1 || j % 4 === 0) R.posts.push([...fp(f, (s0 + s1) / 2, t), zt]);
          for (let q = 0; q < nb; q++) R.bals.push([...fp(f, s0 + ((s1 - s0) * (q + 0.5)) / nb, t), zt]);
        }
        return pts;
      };
      let run = [];
      const flush = () => {
        if (run.length > 1) R.segs.push({ pts: run });
        run = [];
      };
      if (!off(F[0])) run.push(...fl(F[0]));
      else flush();
      if (F.length > 1) {
        const f1 = F[0],
          f2 = F[1],
          L1 = f1.run;
        const zc = G.lands[0] ? G.lands[0].z : G.winders[1].z;
        const corner =
          e.kind === 'L'
            ? [[L1 + w / 2 - t, t, zc + H]]
            : [
                [L1 + w / 2 - t, t, zc + H],
                [L1 + w / 2 - t, w + (e.gap || 0) - t, zc + H]
              ];
        const a = off(f1),
          b = off(f2);
        if (!a || !b) {
          const chain = [
            ...(a ? [] : [run[run.length - 1]]),
            ...corner,
            ...(b ? [] : [[...fp(f2, 0, t), f2.z0 + rh + H]])
          ];
          for (const p of corner) R.posts.push([p[0], p[1], zc]);
          for (let i = 1; i < chain.length; i++) {
            const A = chain[i - 1],
              B = chain[i];
            if (!A || !B) continue;
            const Ln = Math.hypot(B[0] - A[0], B[1] - A[1]);
            const k = Math.max(1, Math.ceil(Ln / 115));
            for (let q = 1; q < k; q++) {
              const tt = q / k;
              R.bals.push([A[0] + (B[0] - A[0]) * tt, A[1] + (B[1] - A[1]) * tt, zc]);
            }
          }
          run.push(...corner);
        }
        if (!b) run.push(...fl(f2));
        else flush();
      }
      flush();
    }
    R.pts = R.segs.flatMap(s => s.pts);
    G.rails.push(R);
  }
}
function stairXF(e) {
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    z0 = e.z || 0;
  return {
    p: (x, y) => P(e.p.x + c * x - s * y, e.p.y + s * x + c * y),
    xf: (x, y, z) => [e.p.x + c * x - s * y, e.p.y + s * x + c * y, z + z0],
    inv: q => {
      const dx = q.x - e.p.x,
        dy = q.y - e.p.y;
      return [c * dx + s * dy, -s * dx + c * dy];
    }
  };
}
function stairOutlineW(e) {
  const X = stairXF(e);
  return stairGeo(e).outline.map(([x, y]) => X.p(x, y));
}
export function stairHole(e, slabTh) {
  const G = stairGeo(e),
    X = stairXF(e);
  const zc = e.H - (slabTh || 200) - 2000;
  const pts = [];
  for (const t of [...G.treads, ...G.lands, ...G.winders])
    if (t.z >= zc) t.poly.forEach(([x, y]) => pts.push(X.p(x, y)));
  if (e.kind === 'spiral') return G.outline.map(([x, y]) => X.p(x, y));
  if (pts.length < 3) return null;
  return convexHull(pts);
}
/* ---------- stair solids ---------- */
function treadPolyFull(t) {
  return roundTread(t.poly, t.round, Math.min(250, (t.f ? t.f.g : 280) * 0.9));
}
function stairBuild(e, mb) {
  const G = stairGeo(e),
    M = STM[e.mat] || STM.conc,
    rh = G.rh,
    w = G.w,
    th = +e.th || 160,
    fp = G.fp;
  const st = { vol: 0, treads: 0, risers: 0, str: 0, fin: {}, rfin: 0, cons: 0, legs: 0 };
  const nose = +e.nose || 0;
  const finAdd = (k, q) => {
    st.fin[k] = (st.fin[k] || 0) + q;
  };
  if (e.kind === 'spiral') {
    mb.tag('Центральная стойка Ø120');
    mb.smooth(true);
    mb.cyl(0, 0, 0, e.H + (railsCfg(e).outer.H || 900), 60, '#3d4248', 24);
    mb.smooth(false);
    mb.tag('Ступени (массив, 40 мм)');
    for (const t of G.treads) {
      slabXY(
        mb,
        t.poly,
        t.z - 40,
        t.z,
        (trOf(e, t.i).fin && STF[trOf(e, t.i).fin] && STF[trOf(e, t.i).fin].col) || '#b88a5a'
      );
      st.treads++;
    }
    mb.tag('Втулки ступеней');
    for (const t of G.treads) {
      mb.smooth(true);
      mb.cyl(0, 0, t.z - 40 - rh + 40, t.z - 40, 72, '#2f3338', 20);
      mb.smooth(false);
    }
  } else if (e.mat === 'conc') {
    const finMax = Math.max(...G.treads.map(t => finOf(e, t.i).th), finOf(e, -1).th, 0);
    for (const f of G.flights) {
      if (f.k < 1 && !f.run) continue;
      const m = f.k > 0 ? (rh * f.k) / f.run : 0;
      const cosA = f.run > 0 ? f.run / Math.hypot(f.run, rh * f.k) : 1;
      const zl = f.z0 + (f.k + 1) * rh;
      const fz = j => finOf(e, f.i0 + j).th; // concrete tops sit under the finishes
      const prof = [];
      prof.push([0, f.z0 - (f.idx === 0 ? 0 : finMax)]);
      for (let j = 0; j < f.k; j++) {
        const zt = f.z0 + (j + 1) * rh - fz(j);
        prof.push([f.s[j], zt], [f.s[j + 1], zt]);
      }
      prof.push([f.run, zl - finMax]);
      const zLand = zl - finMax - th;
      const soff = s => f.z0 + s * m - th / cosA;
      let zR = zLand;
      if (soff(f.run) < zR) {
        const s1 = (zR - f.z0 + th / cosA) / m;
        prof.push([f.run, zR], [Math.max(0, s1), zR]);
      } else prof.push([f.run, soff(f.run)]);
      const zb = f.idx === 0 ? 0 : f.z0 - finMax - th;
      const sb = m > 0 ? (zb - f.z0 + th / cosA) / m : 0;
      if (sb > 0 && sb < f.run) {
        prof.push([sb, zb], [0, zb]);
      } else prof.push([0, Math.max(zb, soff(0))]);
      let clean = prof.filter((p, i) => i === 0 || Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) > 0.5);
      if (
        clean.length > 2 &&
        Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) < 0.5
      )
        clean.pop();
      mb.tag('Марш монолитный');
      prismPoly(mb, clean, (s, z, tt) => [...fp(f, s, tt), z], -w / 2, w / 2, M.col);
      let A = 0;
      for (let i = 0; i < clean.length; i++) {
        const a = clean[i],
          b = clean[(i + 1) % clean.length];
        A += a[0] * b[1] - b[0] * a[1];
      }
      st.vol += (Math.abs(A / 2) * w) / 1e9;
    }
    mb.tag('Площадка монолитная');
    for (const L of G.lands) {
      slabXY(mb, L.poly, L.z - finMax - th, L.z - finMax, M.col);
      st.vol += (Math.abs(polyArea(L.poly.map(([x, y]) => P(x, y)))) * th) / 1e9;
    }
    for (const W_ of G.winders) {
      const zb = G.winders[0].z - finMax - th;
      slabXY(mb, W_.poly, zb, W_.z - finOf(e, W_.i).th, M.col);
      st.vol += (Math.abs(polyArea(W_.poly.map(([x, y]) => P(x, y)))) * (W_.z - zb)) / 1e9;
    }
    // finishes: tread plates with nosing, riser plates
    for (const t of G.treads) {
      const F = finOf(e, t.i);
      if (!F.th || !F.col) continue;
      const f = t.f;
      const tn = trOf(e, t.i);
      const nz = tn.nose != null && tn.nose !== '' ? +tn.nose : nose;
      const rf = F.k === 'wood' ? 20 : Math.min(F.th, 12);
      const poly = [
        fp(f, f.s[t.j] - rf - nz, -w / 2 - t.eR),
        fp(f, f.s[t.j + 1], -w / 2 - t.eR),
        fp(f, f.s[t.j + 1], w / 2 + t.eL),
        fp(f, f.s[t.j] - rf - nz, w / 2 + t.eL)
      ];
      mb.tag(`Облицовка ступени: ${F.n}`);
      slabXY(mb, roundTread(poly, t.round, Math.min(250, f.g * 0.9)), t.z - F.th, t.z, F.col);
      finAdd(F.k, 1);
      const zr0 = t.j === 0 ? (f.idx === 0 ? 0 : f.z0) : f.z0 + t.j * rh;
      const rp = [
        fp(f, f.s[t.j] - rf, -w / 2 - t.eR),
        fp(f, f.s[t.j], -w / 2 - t.eR),
        fp(f, f.s[t.j], w / 2 + t.eL),
        fp(f, f.s[t.j] - rf, w / 2 + t.eL)
      ];
      mb.tag('Облицовка подступенка');
      slabXY(mb, rp, zr0, t.z - F.th, F.col);
      st.rfin++;
      if (t.eL || t.eR || t.round) {
        mb.tag('Расширение ступени (бетон)');
        const xp = [
          fp(f, f.s[t.j], -w / 2 - t.eR),
          fp(f, f.s[t.j + 1], -w / 2 - t.eR),
          fp(f, f.s[t.j + 1], w / 2 + t.eL),
          fp(f, f.s[t.j], w / 2 + t.eL)
        ];
        slabXY(mb, roundTread(xp, t.round, Math.min(250, f.g * 0.9)), zr0, t.z - F.th - 0.5, M.col);
      }
    }
    for (const L of [...G.lands, ...G.winders]) {
      const F = finOf(e, L.i != null ? L.i : -1);
      if (!F.th || !F.col) continue;
      mb.tag(`Облицовка площадки: ${F.n}`);
      slabXY(mb, L.poly, L.z - F.th, L.z, F.col);
    }
  } else if (e.mat === 'cant') {
    const tt = +e.thT || 70;
    const cs = e.cantSide === 'outer' ? -1 : 1;
    const ms = e.turn === 'right' ? -1 : 1;
    for (const t of [...G.treads, ...G.winders]) {
      const F = finOf(e, t.i);
      mb.tag('Ступень консольная (массив/бетон 70 мм)');
      slabXY(mb, treadPolyFull(t), t.z - tt, t.z, trOf(e, t.i).fin && F.col ? F.col : '#b88a5a');
      st.treads++;
      if (t.f) {
        const f = t.f;
        const sm = (f.s[t.j] + f.s[t.j + 1]) / 2;
        const tw = (cs * w) / 2;
        mb.tag('Консоль закладная (в стене), сталь');
        const a = fp(f, sm - 30, tw),
          b = fp(f, sm + 30, tw),
          a2 = fp(f, sm - 30, tw + cs * 160),
          b2 = fp(f, sm + 30, tw + cs * 160);
        const P_ = [a, b, b2, a2];
        slabXY(mb, P_, t.z - tt + 10, t.z - 12, '#5d646c');
        const pin = [
          fp(f, sm - 12, tw),
          fp(f, sm + 12, tw),
          fp(f, sm + 12, tw - cs * (w * 0.6)),
          fp(f, sm - 12, tw - cs * (w * 0.6))
        ];
        slabXY(mb, pin, t.z - tt + 18, t.z - tt + 40, '#5d646c');
        st.cons++;
      }
    }
    for (const L of G.lands) {
      mb.tag('Площадка консольная (100 мм)');
      slabXY(mb, L.poly, L.z - 100, L.z, '#b88a5a');
      st.cons += 2;
    }
  } else {
    const tc = e.mat === 'metal' ? '#b88a5a' : M.col;
    const wood = e.mat === 'wood';
    const inset = wood ? 60 : 0;
    for (const f of G.flights) {
      const m = f.k > 0 ? (rh * f.k) / f.run : 0,
        cosA = f.run > 0 ? f.run / Math.hypot(f.run, rh * f.k) : 1;
      for (let j = 0; j < f.k; j++) {
        const t = G.treads.find(q => q.f === f && q.j === j);
        const F = finOf(e, t.i);
        const tn = trOf(e, t.i);
        const nz = tn.nose != null && tn.nose !== '' ? +tn.nose : nose;
        const zt = t.z;
        const poly = [
          fp(f, f.s[j] - nz, -w / 2 + inset - (wood ? 0 : t.eR)),
          fp(f, f.s[j + 1], -w / 2 + inset - (wood ? 0 : t.eR)),
          fp(f, f.s[j + 1], w / 2 - inset + (wood ? 0 : t.eL)),
          fp(f, f.s[j] - nz, w / 2 - inset + (wood ? 0 : t.eL))
        ];
        mb.tag('Ступени 40 мм');
        slabXY(
          mb,
          roundTread(poly, t.round, Math.min(250, f.g * 0.9)),
          zt - 40,
          zt,
          trOf(e, t.i).fin && F.col ? F.col : tc
        );
        st.treads++;
        if (!e.openR) {
          const zr0 = j === 0 ? f.z0 : f.z0 + j * rh;
          const rp = [
            fp(f, f.s[j] + 2, -w / 2 + inset),
            fp(f, f.s[j] + 22, -w / 2 + inset),
            fp(f, f.s[j] + 22, w / 2 - inset),
            fp(f, f.s[j] + 2, w / 2 - inset)
          ];
          mb.tag('Подступенки 20 мм');
          slabXY(mb, rp, zr0, zt - 40, tc);
          st.risers++;
        }
      }
      if (!f.k) continue;
      if (wood) {
        mb.tag('Тетивы 60×300 (клеёный брус)');
        const zb = f.idx === 0 ? 0 : f.z0;
        const T_ = s => f.z0 + rh + s * m + 50,
          B_ = s => T_(s) - 300 / cosA;
        const sx = m > 0 ? Math.max(-80, (zb - f.z0 - rh - 50 + 300 / cosA) / m) : 0;
        for (const tw of [-w / 2, w / 2 - 60]) {
          const prof = [
            [-80, Math.max(zb, B_(-80))],
            [-80, Math.min(T_(-80), zb + 120)],
            [0, T_(0)],
            [f.run, T_(f.run)],
            [f.run, B_(f.run)]
          ];
          if (B_(-80) < zb && sx > -80) prof.push([sx, zb]);
          const pr = prof.filter((p, i) => i === 0 || Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) > 0.5);
          prismPoly(mb, pr, (s, z, q) => [...fp(f, s, q), z], tw, tw + 60, '#8f6b45');
          st.str += Math.hypot(f.run + 80, rh * f.k);
        }
      } else {
        let c = Infinity;
        for (let j = 0; j < f.k; j++) {
          const zb_ = f.z0 + (j + 1) * rh - 40;
          c = Math.min(c, zb_ - m * f.s[j], zb_ - m * f.s[j + 1]);
        }
        const T_ = s => c + m * s - 40,
          B_ = s => T_(s) - 200 / cosA;
        const zb = f.idx === 0 ? 0 : f.z0;
        const s0 = m > 0 ? Math.max(0, (zb - c + 40) / m) : 0;
        const prof = [
          [s0, zb],
          [s0, Math.max(zb, T_(s0))],
          [f.run, T_(f.run)],
          [f.run, B_(f.run)]
        ];
        const sB = m > 0 ? (zb - c + 40 + 200 / cosA) / m : 0;
        if (sB > s0 && sB < f.run) prof.push([sB, zb]);
        mb.tag('Косоур центральный — труба 200×100');
        prismPoly(mb, prof, (s, z, q) => [...fp(f, s, q), z], -50, 50, '#3d4248');
        st.str += Math.hypot(f.run, rh * f.k);
        mb.tag('Опорные столики ступеней');
        for (let j = 0; j < f.k; j++) {
          const sm = (f.s[j] + f.s[j + 1]) / 2;
          const ztb = f.z0 + (j + 1) * rh - 40;
          const zs = T_(sm);
          if (ztb - zs < 2) continue;
          const pp = [fp(f, sm - 25, -40), fp(f, sm + 25, -40), fp(f, sm + 25, 40), fp(f, sm - 25, 40)];
          slabXY(mb, pp, zs, ztb - 6, '#3d4248');
          const pl = [
            fp(f, f.s[j] + 20, -w / 2 + 80),
            fp(f, f.s[j + 1] - 20, -w / 2 + 80),
            fp(f, f.s[j + 1] - 20, w / 2 - 80),
            fp(f, f.s[j] + 20, w / 2 - 80)
          ];
          slabXY(mb, pl, ztb - 6, ztb, '#3d4248');
        }
      }
    }
    for (const W_ of G.winders) {
      mb.tag('Забежные ступени 40 мм');
      slabXY(mb, W_.poly, W_.z - 40, W_.z, tc);
      st.treads++;
    }
    for (const L of G.lands) {
      mb.tag('Площадка: щит 40 мм');
      slabXY(mb, L.poly, L.z - 40, L.z, tc);
      mb.tag('Каркас площадки и опоры');
      const b = L.poly;
      const xs = b.map(p => p[0]),
        ys = b.map(p => p[1]);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      mb.box(x0 + 20, y0 + 20, L.z - 140, x1 - 20, y0 + 80, L.z - 40, '#8f6b45');
      mb.box(x0 + 20, y1 - 80, L.z - 140, x1 - 20, y1 - 20, L.z - 40, '#8f6b45');
      mb.box(x0 + 20, y0 + 80, L.z - 140, x0 + 80, y1 - 80, L.z - 40, '#8f6b45');
      mb.box(x1 - 80, y0 + 80, L.z - 140, x1 - 20, y1 - 80, L.z - 40, '#8f6b45');
      for (const [x, y] of [
        [x0 + 20, y0 + 20],
        [x1 - 80, y0 + 20],
        [x0 + 20, y1 - 80],
        [x1 - 80, y1 - 80]
      ]) {
        mb.box(x, y, 0, x + 60, y + 60, L.z - 140, e.mat === 'metal' ? '#3d4248' : '#8f6b45');
        st.legs++;
      }
    }
  }
  const rs = G.rails.map(R => stairRailBuild(mb, R, e, G));
  return { G, st, rs };
}
/* railing on a stair: mounts */
function stairRailBuild(mb, R, e, G) {
  const c = R.cfg,
    H = R.H,
    type = c.type || 'bal',
    mount = c.mount || 'top';
  const col = '#3d4248',
    hcol = '#a8835a',
    hr = 25;
  const st = { len: 0, posts: 0, bal: 0, glass: 0, clamps: 0, profile: 0, brackets: 0, fl: 0, mount };
  // a handrail that runs into a wall is cut at the wall face and fixed to it by a flange
  const X = stairXF(e);
  const segs = R.segs.map(sg => {
    if (mount === 'wall' || sg.pts.length < 2) return { pts: sg.pts, wallEnd: [false, false] };
    const J = railWallJoin(sg.pts.map(p => X.xf(p[0], p[1], p[2])));
    if (!J.wallEnd[0] && !J.wallEnd[1]) return { pts: sg.pts, wallEnd: J.wallEnd };
    return {
      pts: J.pts.map(q => {
        const l = X.inv(P(q[0], q[1]));
        return [l[0], l[1], q[2] - (e.z || 0)];
      }),
      wallEnd: J.wallEnd
    };
  });
  for (const sg of segs) {
    const P_ = sg.pts;
    if (P_.length < 2) continue;
    mb.tag('Поручень Ø50');
    mb.sweep(roundPath(P_, 90).pts, hr, hcol, 14);
    for (let i = 1; i < P_.length; i++)
      st.len += Math.hypot(P_[i][0] - P_[i - 1][0], P_[i][1] - P_[i - 1][1], P_[i][2] - P_[i - 1][2]);
    mb.tag('Фланец настенный поручня Ø80');
    for (const end of [0, 1]) {
      if (!sg.wallEnd[end]) continue;
      const E = P_[end ? P_.length - 1 : 0],
        N = P_[end ? P_.length - 2 : 1];
      const L = Math.hypot(E[0] - N[0], E[1] - N[1]) || 1;
      const ux = (E[0] - N[0]) / L,
        uy = (E[1] - N[1]) / L;
      mb.tube([E[0] - ux * 8, E[1] - uy * 8, E[2]], E, 40, col, 18);
      st.fl++;
    }
  }
  const topAt = (x, y) => {
    let best = null,
      bd = Infinity;
    for (const sg of R.segs)
      for (let i = 1; i < sg.pts.length; i++) {
        const A = sg.pts[i - 1],
          B = sg.pts[i];
        const dx = B[0] - A[0],
          dy = B[1] - A[1],
          L2 = dx * dx + dy * dy || 1;
        let t = ((x - A[0]) * dx + (y - A[1]) * dy) / L2;
        t = Math.max(0, Math.min(1, t));
        const qx = A[0] + dx * t,
          qy = A[1] + dy * t,
          d = Math.hypot(qx - x, qy - y);
        if (d < bd) {
          bd = d;
          best = A[2] + (B[2] - A[2]) * t;
        }
      }
    return best ?? H;
  };
  if (mount === 'wall') {
    mb.tag('Кронштейны настенного поручня');
    for (const sg of R.segs) {
      const P_ = sg.pts;
      let acc = 0;
      for (let i = 1; i < P_.length; i++) {
        const A = P_[i - 1],
          B = P_[i];
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const k = Math.max(1, Math.round(L / 900));
        for (let q = 0; q < k; q++) {
          const t = (q + 0.5) / k;
          const x = A[0] + (B[0] - A[0]) * t,
            y = A[1] + (B[1] - A[1]) * t,
            z = A[2] + (B[2] - A[2]) * t;
          mb.smooth(true);
          mb.tube([x, y, z - hr - 35], [x, y, z - hr], 7, col, 10);
          mb.smooth(false);
          st.brackets++;
        }
      }
    }
    return st;
  }
  const side = mount === 'side' || mount === 'glass_side' || mount === 'glass_profile';
  if (mount === 'top' || mount === 'side') {
    mb.tag(mount === 'side' ? 'Стойки на боковом креплении (к торцу)' : 'Стойки 40×40 на фланцах');
    for (const p of R.posts) {
      const zt = topAt(p[0], p[1]);
      const z0 = mount === 'side' ? p[2] - 200 : p[2];
      mb.box(p[0] - 20, p[1] - 20, z0, p[0] + 20, p[1] + 20, zt - hr, col);
      st.posts++;
      if (mount === 'top') {
        mb.tag('Фланцы стоек');
        mb.box(p[0] - 40, p[1] - 40, p[2], p[0] + 40, p[1] + 40, p[2] + 6, col);
      } else {
        mb.tag('Кронштейны к торцу марша');
        mb.box(p[0] - 30, p[1] - 30, p[2] - 170, p[0] + 30, p[1] + 30, p[2] - 110, '#5d646c');
        mb.box(p[0] - 30, p[1] - 30, p[2] - 70, p[0] + 30, p[1] + 30, p[2] - 10, '#5d646c');
      }
    }
  }
  if (type === 'bal' && (mount === 'top' || mount === 'side')) {
    mb.tag('Балясины 20×20, просвет ≤ 100 мм');
    for (const b of R.bals) {
      const zt = topAt(b[0], b[1]);
      const z0 = mount === 'side' ? b[2] - 60 : b[2];
      mb.box(b[0] - 10, b[1] - 10, z0, b[0] + 10, b[1] + 10, zt - hr, col);
      st.bal++;
    }
    if (mount === 'side') {
      mb.tag('Нижний поручень');
      for (const sg of R.segs)
        mb.sweep(
          roundPath(
            sg.pts.map(p => [p[0], p[1], p[2] - H + 40]),
            90
          ).pts,
          12,
          col,
          10
        );
    }
  }
  if (type === 'rods') {
    mb.tag('Прутья горизонтальные Ø12');
    for (const sg of R.segs)
      for (let h = 150; h <= H - 120; h += 120)
        mb.sweep(
          roundPath(
            sg.pts.map(p => [p[0], p[1], p[2] - H + h]),
            60
          ).pts,
          6,
          col,
          8
        );
  }
  if (type === 'glass' || type === 'panel' || mount === 'glass_side' || mount === 'glass_profile') {
    const gcol = type === 'panel' ? '#d9d6cf' : '#a9d6ef',
      gop = type === 'panel' ? 1 : 0.35;
    mb.tag(type === 'panel' ? 'Панели ограждения' : 'Стекло триплекс 10 мм');
    for (const sg of R.segs) {
      const P_ = sg.pts;
      for (let i = 1; i < P_.length; i++) {
        const A = P_[i - 1],
          B = P_[i];
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (L < 40) continue;
        const ux = (B[0] - A[0]) / L,
          uy = (B[1] - A[1]) / L;
        const nx = -uy * 5,
          ny = ux * 5;
        const drop = side ? (mount === 'glass_profile' ? 100 : 150) : -80;
        const zb0 = A[2] - H - drop,
          zb1 = B[2] - H - drop,
          zt0 = A[2] - hr - 40,
          zt1 = B[2] - hr - 40;
        prism3(
          mb,
          [
            [A[0] - nx, A[1] - ny, zb0],
            [B[0] - nx, B[1] - ny, zb1],
            [B[0] - nx, B[1] - ny, zt1],
            [A[0] - nx, A[1] - ny, zt0]
          ],
          [2 * nx, 2 * ny, 0],
          gcol,
          gop
        );
        st.glass += (L * (zt0 - zb0 + (zt1 - zb1))) / 2 / 1e6;
        if (mount === 'glass_side') {
          mb.tag('Точечные крепления стекла к торцу');
          const k = Math.max(2, Math.round(L / 450));
          for (let q = 0; q < k; q++) {
            const t = (q + 0.5) / k;
            const x = A[0] + (B[0] - A[0]) * t,
              y = A[1] + (B[1] - A[1]) * t,
              z = A[2] + (B[2] - A[2]) * t - H - drop + 60;
            mb.smooth(true);
            mb.tube([x - nx * 8, y - ny * 8, z], [x + nx * 3, y + ny * 3, z], 20, '#c7ccd2', 16);
            mb.smooth(false);
            st.clamps++;
          }
          mb.tag(type === 'panel' ? 'Панели ограждения' : 'Стекло триплекс 10 мм');
        }
        if (mount === 'glass_profile') {
          mb.tag('Зажимной профиль (алюминий) по торцу');
          prism3(
            mb,
            [
              [A[0] - nx * 6, A[1] - ny * 6, A[2] - H - drop - 20],
              [B[0] - nx * 6, B[1] - ny * 6, B[2] - H - drop - 20],
              [B[0] - nx * 6, B[1] - ny * 6, B[2] - H - drop + 110],
              [A[0] - nx * 6, A[1] - ny * 6, A[2] - H - drop + 110]
            ],
            [nx * 12, ny * 12, 0],
            '#b9c0c8'
          );
          st.profile += L;
          mb.tag(type === 'panel' ? 'Панели ограждения' : 'Стекло триплекс 10 мм');
        }
      }
    }
  }
  return st;
}
/* underside of the stair (for walls under it) in world plan coordinates */
function stairUnderZ(e, q) {
  const X = stairXF(e);
  const [x, y0] = X.inv(q);
  const G = stairGeo(e);
  const th = +e.th || 160;
  const finMax = e.mat === 'conc' ? Math.max(0, ...G.treads.map(t => finOf(e, t.i).th)) : 0;
  let best = null;
  const loc = P(x, y0);
  for (const f of G.flights) {
    const fo = P(f.o[0], f.o[1]),
      fd = P(f.d[0], f.d[1]);
    const dd = sub(loc, fo);
    const s = dot(dd, fd),
      t = dot(dd, P(-fd.y, fd.x));
    if (s < -1 || s > f.run + 1 || Math.abs(t) > G.w / 2 + 1 || !f.k) continue;
    const m = (G.rh * f.k) / f.run,
      cosA = f.run / Math.hypot(f.run, G.rh * f.k);
    let z;
    if (e.mat === 'conc') z = Math.max(f.idx === 0 ? 0 : f.z0 - finMax - th, f.z0 + s * m - th / cosA);
    else if (e.mat === 'wood') z = f.z0 + G.rh + s * m + 50 - 300 / cosA;
    else if (e.mat === 'cant') z = f.z0 + G.rh + s * m - (+e.thT || 70) - G.rh;
    else z = f.z0 + G.rh + s * m - 40 - 200 / cosA - G.rh;
    best = best == null ? z : Math.min(best, z);
  }
  for (const L of [...G.lands, ...G.winders])
    if (
      inPoly(
        loc,
        L.poly.map(([a, b]) => P(a, b))
      )
    ) {
      const z = L.z - (e.mat === 'conc' ? finMax + th : e.mat === 'cant' ? 100 : 140);
      best = best == null ? z : Math.min(best, z);
    }
  return best == null ? null : (e.z || 0) + Math.max(0, best);
}
/* ---------- plan, checks, entity ---------- */
function stairDrawPlan(e, col, o, upper) {
  const G = stairGeo(e),
    X = stairXF(e);
  const W = ([x, y]) => X.p(x, y);
  const cut = upper ? 1e9 : e.cut || 1200;
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = o && o.hover ? 2 : 1;
  ctx.globalAlpha = upper ? 0.55 : 1;
  for (const t of [...G.treads, ...G.lands, ...G.winders]) {
    ctx.setLineDash(t.z > cut ? [6, 4] : []);
    pathPoly((t.f ? treadPolyFull(t) : t.poly).map(W));
    ctx.stroke();
    const tn = trOf(e, t.i);
    if (!upper && (tn.fin || tn.dg || tn.eL || tn.eR || tn.round) && t.z <= cut) {
      const c = t.poly.reduce((a, p) => [a[0] + p[0] / t.poly.length, a[1] + p[1] / t.poly.length], [0, 0]);
      const s = w2s(W(c));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.setLineDash([]);
  ctx.lineWidth = o && o.hover ? 2.4 : 1.5;
  pathPoly(G.outline.map(W));
  ctx.stroke();
  if (!upper && G.treads.some(t => t.z > cut)) {
    const t = G.treads.find(t => t.z > cut);
    const pts = t.poly.map(W);
    const a = pts[0],
      b = pts[2];
    const m = mid(a, b);
    const s1 = w2s(a),
      s2 = w2s(b),
      sm = w2s(m);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    const dx = s2.x - s1.x,
      dy = s2.y - s1.y;
    ctx.lineTo(sm.x - dx * 0.06, sm.y - dy * 0.06);
    ctx.lineTo(sm.x + dy * 0.08, sm.y - dx * 0.08);
    ctx.lineTo(sm.x - dy * 0.08, sm.y + dx * 0.08);
    ctx.lineTo(sm.x + dx * 0.06, sm.y + dy * 0.06);
    ctx.lineTo(s2.x, s2.y);
    ctx.stroke();
  }
  const wl = G.walk.map(([x, y, z]) => ({ p: X.p(x, y), z }));
  ctx.lineWidth = 1;
  for (let i = 1; i < wl.length; i++) {
    const a = wl[i - 1],
      b = wl[i];
    ctx.setLineDash(!upper && a.z > cut ? [5, 4] : []);
    const s1 = w2s(a.p),
      s2 = w2s(b.p);
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (wl.length > 1) {
    const s0 = w2s(wl[0].p);
    ctx.beginPath();
    ctx.arc(s0.x, s0.y, 3, 0, TAU);
    ctx.stroke();
    const a = w2s(wl[wl.length - 2].p),
      b = w2s(wl[wl.length - 1].p);
    const an = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - 10 * Math.cos(an - 0.35), b.y - 10 * Math.sin(an - 0.35));
    ctx.lineTo(b.x - 10 * Math.cos(an + 0.35), b.y - 10 * Math.sin(an + 0.35));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  for (const r of G.rails)
    for (const sg of r.segs) {
      ctx.lineWidth = 1.2;
      ctx.setLineDash(r.cfg.mount === 'wall' ? [4, 3] : []);
      pathPoly(
        sg.pts.map(([x, y]) => X.p(x, y)),
        false
      );
      ctx.stroke();
    }
  ctx.setLineDash([]);
  if (!upper && view.k > 0.04) {
    const s = w2s(X.p(G.walk[0][0] + 40, G.walk[0][1]));
    ctx.fillStyle = col;
    ctx.font = '10.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `${e.name || 'Л'} · ${G.n} ступ. ${Math.round(G.rh)}×${e.kind === 'spiral' ? 'клин' : G.g}`,
      s.x + 6,
      s.y + 6
    );
  }
  if (!upper && o && o.sel && view.k > 0.08) {
    ctx.font = '9.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    for (const t of [...G.treads, ...G.winders]) {
      const c = t.poly.reduce((a, p) => [a[0] + p[0] / t.poly.length, a[1] + p[1] / t.poly.length], [0, 0]);
      const s = w2s(W(c));
      ctx.fillText(String(t.i + 1), s.x, s.y);
    }
  }
  ctx.restore();
}
export function stairDrawUpper(e) {
  stairDrawPlan(e, '#8fa3b8', {}, true);
  const h = stairHole(e, lvCur().slab);
  if (!h) return;
  ctx.save();
  ctx.strokeStyle = '#8fa3b8';
  ctx.lineWidth = 1;
  pathPoly(h);
  ctx.stroke();
  ctx.restore();
}
function stairWallsAlong(e, side) {
  // walls whose face runs along the given side of each flight (for cantilever treads and wall handrails)
  const G = stairGeo(e),
    X = stairXF(e);
  const out = [];
  for (const f of G.flights) {
    if (!f.k) continue;
    const t = ((side === 'inner' ? 1 : -1) * (f.mir ? -1 : 1) * G.w) / 2;
    const a = X.p(...G.fp(f, f.run * 0.15, t)),
      b = X.p(...G.fp(f, f.run * 0.85, t));
    let hit = null;
    for (const w of S.ents) {
      if (w.type !== 'wall') continue;
      const wi = wallInfo(w);
      for (const p of [a, b]) {
        const tt = dot(sub(p, w.a), wi.u);
        if (tt < -20 || tt > wi.L + 20) continue;
        const sv = Math.abs(dot(sub(p, w.a), wi.n));
        if (Math.abs(sv - w.th / 2) < 80) {
          hit = w;
          break;
        }
      }
      if (hit) break;
    }
    out.push({ f, wall: hit });
  }
  return out;
}
export function stairChecks(e) {
  const G = stairGeo(e),
    out = [];
  const rh = G.rh,
    g = G.g;
  if (rh > 200) out.push(['bad', `Высота ступени ${Math.round(rh)} мм — больше 200 мм. Добавьте ступеней.`]);
  if (e.kind !== 'spiral' && g < 250) out.push(['warn', `Проступь ${g} мм — меньше 250 мм.`]);
  if (e.kind !== 'spiral' && rh / g > 0.8)
    out.push(['bad', `Уклон марша 1:${(g / rh).toFixed(2)} — круче 1:1,25 (СП 54.13330).`]);
  if (e.w < 900 && e.kind !== 'spiral') out.push(['warn', `Ширина марша ${e.w} мм — меньше 900 мм.`]);
  const b = 2 * rh + g;
  if (e.kind !== 'spiral' && (b < 580 || b > 660))
    out.push(['info', `Шаг 2h+b = ${Math.round(b)} мм — удобный 600–640 мм.`]);
  if (e.kind === 'spiral' && e.R < 800)
    out.push(['warn', 'Радиус винтовой лестницы < 800 мм — неудобно для переноса вещей.']);
  for (const f of G.flights)
    for (let j = 0; j < f.k; j++) {
      const gj = f.s[j + 1] - f.s[j];
      if (Math.abs(gj - g) > 15)
        out.push([
          'warn',
          `Ступень ${f.i0 + j + 1}: проступь ${Math.round(gj)} мм отличается от остальных (${g}) — в одном марше ступени должны быть одинаковыми.`
        ]);
    }
  // a wall beside the flight that runs into the steps: the flight and the wall overlap in plan
  try {
    const ol = stairOutlineW(e);
    for (const w of S.ents) {
      if (w.type !== 'wall' || !w.a || !w.b || w.arc || stairsOver(w).some(s => s === e)) continue;
      const wi = wallInfo(w);
      let deep = 0;
      for (let t = 0; t <= wi.L; t += 50)
        for (const sg of [-1, 1]) {
          const q = add(add(w.a, mul(wi.u, t)), mul(wi.n, (sg * (+w.th || 0)) / 2));
          if (!inPoly(q, ol)) continue;
          let d = Infinity;
          for (let i = 0; i < ol.length; i++) d = Math.min(d, dist(q, segPt(ol[i], ol[(i + 1) % ol.length], q)));
          deep = Math.max(deep, d);
        }
      if (deep > 5)
        out.push(['warn', `Стена заходит на марш на ${Math.round(deep)} мм — сдвиньте стену или лестницу.`]);
    }
  } catch (err) {
    /* geometry of a half-drawn stair */
  }
  const RC = railsCfg(e);
  for (const k of ['outer', 'inner']) {
    const c = RC[k];
    if (c.on && c.mount !== 'wall' && c.type !== 'none' && (+c.H || 0) < 900)
      out.push(['bad', `Ограждение (${k === 'outer' ? 'снаружи' : 'внутри'}) ${c.H} мм — меньше 900 мм.`]);
    if (c.on && c.type === 'rods')
      out.push(['warn', 'Горизонтальные прутья — «лестница» для детей; в жилье лучше вертикальное заполнение.']);
  }
  if (!RC.outer.on && e.kind !== 'spiral') {
    const wl = stairWallsAlong(e, 'outer');
    if (wl.some(x => !x.wall)) out.push(['warn', 'Со стороны проёма нет ограждения — нужно при перепаде > 450 мм.']);
  }
  if (e.mat === 'cant') {
    const wl = stairWallsAlong(e, e.cantSide || 'inner');
    for (const x of wl) {
      if (!x.wall)
        out.push([
          'bad',
          `Марш ${x.f.idx + 1}: консольные ступени требуют несущей стены вдоль стороны «${e.cantSide === 'outer' ? 'снаружи' : 'внутри'}» — стена не найдена.`
        ]);
      else if (isKnauf(x.wall))
        out.push([
          'bad',
          `Марш ${x.f.idx + 1}: стена из ГКЛ не держит консольные ступени — нужен бетон/кирпич (≥ 250 мм) или металлокаркас в стене.`
        ]);
      else if (x.wall.th < 200)
        out.push(['warn', `Марш ${x.f.idx + 1}: стена ${x.wall.th} мм тонковата для консолей (желательно ≥ 250 мм).`]);
    }
  }
  if (RC.inner.on && RC.inner.mount === 'wall') {
    const wl = stairWallsAlong(e, 'inner');
    if (wl.some(x => !x.wall)) out.push(['warn', 'Настенный поручень: вдоль внутренней стороны нет стены.']);
  }
  return out;
}
function stairTreadOpts() {
  return [['', '— как у лестницы —'], ...Object.entries(STF).map(([k, v]) => [k, v.n])];
}
XT.stair = {
  layer: 'Лестницы и ограждения',
  struct: true,
  prims: e => closedSegs(stairOutlineW(e)),
  dist: (e, p) => (inPoly(p, stairOutlineW(e)) ? -0.3 : null),
  inside: (e, p) => inPoly(p, stairOutlineW(e)),
  keys: e => [{ p: e.p, k: 'ins' }, ...stairOutlineW(e).map(p => ({ p, k: 'end' }))],
  sample: e => stairOutlineW(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  grips: (e, set) => [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  draw(e, color, o, ghost, col) {
    stairDrawPlan(e, ghost ? C.ghost : o.sel ? C.sel : col, o, false);
  },
  k3: e => 0,
  build3(e) {
    const X = stairXF(e),
      mb = MB(X.xf);
    stairBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `Лестница ${STK[e.kind] ? STK[e.kind].split(',')[0].toLowerCase() : ''} · ${stN(e)} ступ.`,
  panel(e) {
    const G = stairGeo(e);
    if (!e.rails) e.rails = railsCfg(e);
    if (!e.tr) e.tr = {};
    if (!e.railOff) e.railOff = {};
    const N = G.treads.length + G.winders.length;
    const ts = Math.max(0, Math.min(N - 1, e.trSel | 0));
    if (!e.tr[ts]) e.tr[ts] = {};
    const RC = e.rails;
    const sideRows = k => {
      const c = RC[k];
      return [
        [`Есть`, `rails.${k}.on`, 'b'],
        ...(c.on
          ? [
              ['Тип', `rails.${k}.type`, 's', Object.entries(RLT)],
              ['Крепление', `rails.${k}.mount`, 's', Object.entries(RLM)],
              ['Высота, мм', `rails.${k}.H`, 'n']
            ]
          : [])
      ];
    };
    const offRows = k =>
      G.flights
        .map(
          f =>
            `<label class="ck" style="margin-right:10px"><input type="checkbox" data-xa="roff" data-k="${k}:${esc(f.idx)}" ${e.railOff[k + ':' + f.idx] ? '' : 'checked'}>марш ${esc(f.idx + 1)}</label>`
        )
        .join('');
    return xGroups(e, [
      [
        'Лестница',
        STK[e.kind],
        [
          ['Форма', 'kind', 's', Object.entries(STK)],
          ['Высота подъёма, мм', 'H', 'n'],
          ['Подступенков (0 — авто)', 'n', 'n'],
          ['Проступь, мм', 'g', 'n'],
          ['Ширина марша, мм', 'w', 'n'],
          ...(e.kind === 'L' || e.kind === 'U'
            ? [
                ['Подступенков в 1-м марше (0 — пополам)', 'n1', 'n'],
                [
                  'Поворот',
                  'turn',
                  's',
                  [
                    ['left', 'налево'],
                    ['right', 'направо']
                  ]
                ]
              ]
            : []),
          ...(e.kind === 'spiral'
            ? [
                ['Радиус, мм', 'R', 'n'],
                [
                  'Вращение',
                  'turn',
                  's',
                  [
                    ['left', 'против часовой'],
                    ['right', 'по часовой']
                  ]
                ]
              ]
            : []),
          ...(e.kind === 'L'
            ? [
                [
                  'Поворотный участок',
                  'land',
                  's',
                  [
                    ['landing', 'площадка'],
                    ['winder', 'забежные ступени (3)']
                  ]
                ]
              ]
            : []),
          ...(e.kind === 'U' ? [['Просвет между маршами', 'gap', 'n']] : []),
          ['Подступенок', `${Math.round(G.rh)} мм · шаг 2h+b ${Math.round(2 * G.rh + G.g)}`, 'r'],
          [
            'Конструкция',
            'mat',
            's',
            Object.entries(STM)
              .filter(([k]) => e.kind !== 'spiral' || k !== 'cant')
              .map(([k, v]) => [k, v.n])
          ],
          ...(e.mat === 'conc'
            ? [['Толщина плиты марша', 'th', 'n']]
            : e.mat === 'cant'
              ? [
                  ['Толщина консольной ступени', 'thT', 'n'],
                  [
                    'Стена с консолями',
                    'cantSide',
                    's',
                    [
                      ['inner', 'внутренняя сторона'],
                      ['outer', 'наружная сторона']
                    ]
                  ]
                ]
              : [['Открытые (без подступенков)', 'openR', 'b']]),
          ['Поворот, °', 'rotd', 'n'],
          ['Отметка низа', 'z', 'n'],
          ['Линия обрыва на плане, мм', 'cut', 'n'],
          ['Название', 'name', 't']
        ]
      ],
      [
        'Облицовка ступеней',
        STF[e.fin || 'none'].n,
        [
          ['Покрытие всех ступеней', 'fin', 's', Object.entries(STF).map(([k, v]) => [k, v.n])],
          ['Свес ступени (нос), мм', 'nose', 'n']
        ]
      ],
      [
        'Ступень (локально)',
        `№ ${ts + 1} из ${N}`,
        [
          [
            'Ступень №',
            'trSel',
            's',
            Array.from({ length: N }, (_, i) => [
              i,
              `${i + 1}${Object.keys(e.tr[i] || {}).some(k => e.tr[i][k] !== '' && e.tr[i][k] != null) ? ' •' : ''}`
            ])
          ],
          ['Покрытие', `tr.${ts}.fin`, 's', stairTreadOpts()],
          ['Толщина покрытия (пусто — по типу)', `tr.${ts}.th`, 't'],
          ['Свес, мм (пусто — общий)', `tr.${ts}.nose`, 't'],
          ...(e.kind !== 'spiral' && ts < G.treads.length
            ? [
                ['Добавить к проступи, мм', `tr.${ts}.dg`, 'n'],
                ['Расширить влево, мм', `tr.${ts}.eL`, 'n'],
                ['Расширить вправо, мм', `tr.${ts}.eR`, 'n'],
                [
                  'Скругление (лучковая ступень)',
                  `tr.${ts}.round`,
                  's',
                  [
                    ['', 'нет'],
                    ['left', 'слева'],
                    ['right', 'справа'],
                    ['both', 'с двух сторон']
                  ]
                ]
              ]
            : []),
          [
            '',
            '<button class="btn" data-xa="trreset">Сбросить ступень</button> <button class="btn" data-xa="trall">Применить ко всем</button>',
            'r'
          ]
        ]
      ],
      [
        'Ограждение снаружи',
        RC.outer.on ? RLM[RC.outer.mount] : 'нет',
        `${xRows(e, sideRows('outer'))}${RC.outer.on && e.kind !== 'spiral' ? `<dt>По маршам</dt><dd style="text-align:left">${offRows('outer')}</dd>` : ''}`
      ],
      [
        'Ограждение / поручень внутри',
        RC.inner.on ? RLM[RC.inner.mount] : 'нет',
        `${xRows(e, sideRows('inner'))}${RC.inner.on && e.kind !== 'spiral' ? `<dt>По маршам</dt><dd style="text-align:left">${offRows('inner')}</dd>` : ''}`
      ],
      [
        'Проверки',
        '',
        stairChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}" style="text-align:left">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (/^tr\.\d+\.(dg|eL|eR)$/.test(p)) setPathX(e, p, +v || 0);
    if (/^rails\.(outer|inner)\.mount$/.test(p) && /^glass/.test(v)) {
      const k = p.split('.')[1];
      if (e.rails[k].type === 'bal') e.rails[k].type = 'glass';
    }
  },
  action(e, a, el, b) {
    if (a === 'roff') {
      pushUndo();
      e.railOff = e.railOff || {};
      const k = b.dataset.k;
      if (b.checked) delete e.railOff[k];
      else e.railOff[k] = true;
      changed();
      return;
    }
    const ts = e.trSel | 0;
    if (a === 'trreset') {
      pushUndo();
      delete e.tr[ts];
      changed();
    }
    if (a === 'trall') {
      pushUndo();
      const src = { ...(e.tr[ts] || {}) };
      const N = stairGeo(e).treads.length + stairGeo(e).winders.length;
      for (let i = 0; i < N; i++)
        e.tr[i] = { ...(e.tr[i] || {}), fin: src.fin || '', th: src.th ?? '', nose: src.nose ?? '' };
      changed();
    }
  },
  fields: e => [],
  spec(e, put) {
    const mb = MB();
    const R = stairBuild(e, mb);
    const G = R.G,
      S_ = 'Лестницы и ограждения';
    if (e.mat === 'conc')
      put(S_, 'stc', { name: 'Бетон В25 для монолитных маршей и площадок', u: 'м³' }, r => {
        r.q = Math.round((r.q + R.st.vol) * 100) / 100;
        r.ids.push(e.id);
      });
    if (R.st.treads)
      put(
        S_,
        'stt' + e.mat + e.w + 'x' + (G.g + 30),
        { name: e.mat === 'cant' ? `Ступень консольная 70×${G.g}×${e.w}` : `Ступень 40×${G.g + 30}×${e.w}`, u: 'шт' },
        r => {
          r.q += R.st.treads;
          r.ids.push(e.id);
        }
      );
    if (R.st.risers)
      put(S_, 'str' + e.w, { name: `Подступенок 20×${Math.round(G.rh - 40)}×${e.w}`, u: 'шт' }, r => {
        r.q += R.st.risers;
        r.ids.push(e.id);
      });
    for (const [k, q] of Object.entries(R.st.fin))
      put(
        S_,
        'stf' + k + e.w,
        { name: `Облицовка ступени: ${STF[k].n}, ${G.g + (+e.nose || 0)}×${e.w}`, u: 'шт' },
        r => {
          r.q += q;
          r.ids.push(e.id);
        }
      );
    if (R.st.rfin)
      put(S_, 'strf' + e.w, { name: `Облицовка подступенка ${Math.round(G.rh)}×${e.w}`, u: 'шт' }, r => {
        r.q += R.st.rfin;
        r.ids.push(e.id);
      });
    if (R.st.str)
      put(
        S_,
        'sts' + e.mat,
        {
          name: e.mat === 'wood' ? 'Тетива 60×300 (клеёный брус), м' : 'Косоур — профильная труба 200×100×6, м',
          u: 'м'
        },
        r => {
          r.q = Math.round((r.q + R.st.str / 1000) * 10) / 10;
          r.ids.push(e.id);
        }
      );
    if (R.st.cons)
      put(
        S_,
        'stcons',
        { name: 'Консоль закладная (пластина + анкер/химический анкер) для консольной ступени', u: 'шт' },
        r => {
          r.q += R.st.cons;
          r.ids.push(e.id);
        }
      );
    if (R.st.legs)
      put(S_, 'stlegs', { name: 'Опора площадки', u: 'шт' }, r => {
        r.q += R.st.legs;
        r.ids.push(e.id);
      });
    for (const rs of R.rs) {
      put(S_, 'rh', { name: 'Поручень Ø50, м', u: 'м' }, r => {
        r.q = Math.round((r.q + rs.len / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
      if (rs.posts)
        put(
          S_,
          'rp' + rs.mount,
          {
            name:
              rs.mount === 'side'
                ? 'Стойка ограждения с боковым креплением к торцу (2 кронштейна)'
                : 'Стойка ограждения 40×40 с фланцем',
            u: 'шт'
          },
          r => {
            r.q += rs.posts;
            r.ids.push(e.id);
          }
        );
      if (rs.bal)
        put(S_, 'rb', { name: 'Балясина 20×20', u: 'шт' }, r => {
          r.q += rs.bal;
          r.ids.push(e.id);
        });
      if (rs.glass)
        put(S_, 'rg', { name: 'Стекло триплекс 10 мм, м²', u: 'м²' }, r => {
          r.q = Math.round((r.q + rs.glass) * 100) / 100;
          r.ids.push(e.id);
        });
      if (rs.clamps)
        put(S_, 'rcl', { name: 'Точечное крепление стекла к торцу (стенд-офф)', u: 'шт' }, r => {
          r.q += rs.clamps;
          r.ids.push(e.id);
        });
      if (rs.profile)
        put(S_, 'rprof', { name: 'Зажимной алюминиевый профиль для стекла (торцевой), м', u: 'м' }, r => {
          r.q = Math.round((r.q + rs.profile / 1000) * 10) / 10;
          r.ids.push(e.id);
        });
      if (rs.fl)
        put(S_, 'rf', { name: 'Фланец настенный поручня Ø80', u: 'шт' }, r => {
          r.q += rs.fl;
          r.ids.push(e.id);
        });
      if (rs.brackets)
        put(S_, 'rbr', { name: 'Кронштейн настенного поручня', u: 'шт' }, r => {
          r.q += rs.brackets;
          r.ids.push(e.id);
        });
    }
  }
};
function mkStair() {
  let kind = mkStair.k || 'straight',
    p0 = null;
  const base = () => ({ type: 'stair', kind, ...stairDefaults(), ...(mkStair.last || {}) });
  return {
    name: 'stair',
    base: () => p0,
    prompt: () =>
      !p0
        ? `Лестница: начало марша (середина первой ступени) или [${Object.values(STK)
            .map(s => s.split(/[ ,]/)[0])
            .join('/')}/Консольная]:`
        : 'Направление подъёма:',
    onInput(s) {
      const t = s.trim().toLowerCase();
      if (t === 'консольная') {
        mkStair.last = { ...(mkStair.last || {}), mat: 'cant' };
        return true;
      }
      const m = {
        прямая: 'straight',
        г: 'L',
        'г-образная': 'L',
        п: 'U',
        'п-образная': 'U',
        винтовая: 'spiral',
        straight: 'straight',
        l: 'L',
        u: 'U',
        spiral: 'spiral'
      };
      const k = m[t];
      if (k) {
        kind = mkStair.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!p0) {
        p0 = p;
        if (kind === 'spiral') {
          addEnt({ ...base(), mat: 'metal', p, rot: 0, layer: ensureLayer('Лестницы и ограждения') });
          return 'end';
        }
        return;
      }
      if (dist(p, p0) < 1) return;
      addEnt({ ...base(), p: p0, rot: ang(sub(p, p0)), layer: ensureLayer('Лестницы и ограждения') });
      return 'end';
    },
    preview(cur) {
      const p = p0 || cur;
      const rot = p0 && dist(cur, p0) > 1 ? ang(sub(cur, p0)) : 0;
      drawEnt({ ...base(), p, rot }, 'ghost');
    }
  };
}

/** Where a 3D point (rail level) is inside a wall: the wall, or null. */
function railWallAt(x, y, z) {
  for (const w of S.ents) {
    if (w.type !== 'wall' || !visible(w)) continue;
    const z0 = w.z || 0;
    if (z < z0 - 1 || z > z0 + (w.h || S.ceil) + 1) continue;
    const wi = wallInfo(w);
    const r = [x - w.a.x, y - w.a.y];
    const t = r[0] * wi.u.x + r[1] * wi.u.y,
      s = r[0] * wi.n.x + r[1] * wi.n.y;
    if (t >= -1 && t <= wi.L + 1 && Math.abs(s) <= w.th / 2 + 0.5) return w;
  }
  return null;
}
/**
 * Rail ends meeting a wall: an end inside a wall is cut back to the wall face, an end that stops short of a wall
 * (≤ 150 мм along the rail) is brought to the face. Such an end gets a wall flange and no post.
 * Returns { pts, wallEnd: [start, end] }.
 */
function railWallJoin(pts) {
  const P3 = pts.map(p => p.slice());
  const wallEnd = [false, false];
  const faceOn = (a, b) => {
    // a — outside, b — inside: the face point by bisection along a→b
    let lo = 0,
      hi = 1;
    for (let k = 0; k < 30; k++) {
      const m = (lo + hi) / 2;
      const q = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m];
      if (railWallAt(q[0], q[1], q[2])) hi = m;
      else lo = m;
    }
    return [a[0] + (b[0] - a[0]) * hi, a[1] + (b[1] - a[1]) * hi, a[2] + (b[2] - a[2]) * hi];
  };
  for (const end of [0, 1]) {
    const n = P3.length;
    if (n < 2) break;
    const iE = end ? n - 1 : 0,
      iN = end ? n - 2 : 1;
    const E = P3[iE],
      N = P3[iN];
    if (railWallAt(E[0], E[1], E[2])) {
      // drop the vertices that are inside the wall, cut the first segment that enters it
      let k = iE;
      const step = end ? -1 : 1;
      while (k + step >= 0 && k + step < P3.length && railWallAt(P3[k + step][0], P3[k + step][1], P3[k + step][2]))
        k += step;
      const inner = P3[k],
        outer = P3[k + step];
      if (!outer) continue;
      const F = faceOn(outer, inner);
      if (end) P3.splice(k, P3.length - k, F);
      else P3.splice(0, k + 1, F);
      wallEnd[end] = true;
    } else {
      const L = Math.hypot(E[0] - N[0], E[1] - N[1], E[2] - N[2]);
      if (L < 1) continue;
      const u = [(E[0] - N[0]) / L, (E[1] - N[1]) / L, (E[2] - N[2]) / L];
      const far = [E[0] + u[0] * 150, E[1] + u[1] * 150, E[2] + u[2] * 150];
      if (railWallAt(far[0], far[1], far[2])) {
        P3[iE] = faceOn(E, far);
        wallEnd[end] = true;
      }
    }
  }
  return { pts: P3, wallEnd };
}
export function railBuild(mb, pts0, baseZ, type, o = {}) {
  if (!pts0 || pts0.length < 2) return { len: 0, posts: 0, bal: 0, glass: 0, fl: 0 };
  const J = o.noWall ? { pts: pts0, wallEnd: [false, false] } : railWallJoin(pts0);
  const pts = J.pts;
  if (pts.length < 2) return { len: 0, posts: 0, bal: 0, glass: 0, fl: 0 };
  const hr = o.hr || 25,
    col = o.col || '#3d4248',
    hcol = o.hcol || '#a8835a';
  const st = { len: 0, posts: 0, bal: 0, glass: 0, fl: 0 };
  mb.tag('Поручень Ø50');
  mb.sweep(roundPath(pts, 80).pts, hr, hcol, 14);
  // wall flanges where the rail meets a wall
  mb.tag('Фланец настенный поручня Ø80');
  for (const end of [0, 1]) {
    if (!J.wallEnd[end]) continue;
    const E = pts[end ? pts.length - 1 : 0],
      N = pts[end ? pts.length - 2 : 1];
    const L = Math.hypot(E[0] - N[0], E[1] - N[1]) || 1;
    const ux = (E[0] - N[0]) / L,
      uy = (E[1] - N[1]) / L;
    mb.tube([E[0] - ux * 8, E[1] - uy * 8, E[2]], [E[0], E[1], E[2]], 40, col, 18);
    st.fl++;
  }
  for (let i = 1; i < pts.length; i++)
    st.len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  // posts at the ends, corners and every ≤ 1000 мм
  const postAt = [];
  for (let i = 0; i < pts.length; i++) postAt.push(pts[i]);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.floor(L / 1000);
    for (let q = 1; q <= k; q++) {
      const t = q / (k + 1);
      postAt.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  const dedup = [];
  // no post at an end fixed to a wall, nor inside a wall
  const skip = [J.wallEnd[0] ? pts[0] : null, J.wallEnd[1] ? pts[pts.length - 1] : null].filter(Boolean);
  for (const p of postAt) {
    if (skip.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 150)) continue;
    if (railWallAt(p[0], p[1], p[2])) continue;
    if (!dedup.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 120)) dedup.push(p);
  }
  mb.tag('Стойки ограждения 40×40');
  for (const p of dedup) {
    const z0 = baseZ(p[0], p[1]);
    mb.box(p[0] - 20, p[1] - 20, z0, p[0] + 20, p[1] + 20, p[2] - hr, col);
    st.posts++;
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 60) continue;
    const ux = (b[0] - a[0]) / L,
      uy = (b[1] - a[1]) / L;
    if (type === 'bal') {
      mb.tag('Балясины 20×20, просвет ≤ 100 мм');
      const k = Math.max(1, Math.floor(L / 120));
      for (let q = 1; q < k; q++) {
        const t = q / k;
        const x = a[0] + (b[0] - a[0]) * t,
          y = a[1] + (b[1] - a[1]) * t,
          z = a[2] + (b[2] - a[2]) * t;
        const z0 = baseZ(x, y);
        mb.box(x - 10, y - 10, z0, x + 10, y + 10, z - hr, col);
        st.bal++;
      }
    } else if (type === 'rods') {
      mb.tag('Прутья горизонтальные Ø12');
      for (let h = 120; h <= (o.H || 900) - 120; h += 120) {
        const A = [a[0], a[1], a[2] - (o.H || 900) + h],
          B = [b[0], b[1], b[2] - (o.H || 900) + h];
        mb.tube(A, B, 6, col, 8);
      }
    } else if (type === 'glass' || type === 'panel') {
      mb.tag(type === 'glass' ? 'Стекло триплекс 10 мм' : 'Панель ограждения');
      const n_ = Math.max(2, Math.ceil(L / 200));
      for (let q = 0; q < n_; q++) {
        const t0 = q / n_,
          t1 = (q + 1) / n_;
        const x0 = a[0] + (b[0] - a[0]) * t0,
          y0 = a[1] + (b[1] - a[1]) * t0,
          x1 = a[0] + (b[0] - a[0]) * t1,
          y1 = a[1] + (b[1] - a[1]) * t1;
        const zt0 = a[2] + (b[2] - a[2]) * t0 - hr - 60,
          zt1 = a[2] + (b[2] - a[2]) * t1 - hr - 60;
        const zb0 = baseZ(x0, y0) + 80,
          zb1 = baseZ(x1, y1) + 80;
        const nx = -uy * 5,
          ny = ux * 5;
        prism3(
          mb,
          [
            [x0 - nx, y0 - ny, zb0],
            [x1 - nx, y1 - ny, zb1],
            [x1 - nx, y1 - ny, zt1],
            [x0 - nx, y0 - ny, zt0]
          ],
          [2 * nx, 2 * ny, 0],
          type === 'glass' ? '#a9d6ef' : '#d9d6cf',
          type === 'glass' ? 0.35 : 1
        );
      }
      st.glass += (L * ((a[2] + b[2]) / 2 - hr - 60 - baseZ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) - 80)) / 1e6;
    }
  }
  return st;
}
/* walls under a stair follow its underside; slab openings (проходки) — pipes may cross the slab only through them */
function stairsOver(w) {
  const wi = wallInfo(w);
  const out = [];
  for (const s of S.ents) {
    if (s.type !== 'stair') continue;
    const ol = stairOutlineW(s);
    let hit = false;
    const L = wi.L;
    // under the stair = the whole thickness of the wall is inside the outline somewhere along it (a partition under the
    // flight). A wall beside the flight that touches it or runs a few centimetres into the steps is not under it:
    // clamping it to the underside cut a sloped saw («зубья») into its top, one face clamped and the other not
    const band = Math.max(1, w.th / 2 - 2);
    for (let t = 0; t <= L && !hit; t += 80) {
      const q = add(w.a, mul(wi.u, t));
      if (inPoly(q, ol) && inPoly(add(q, mul(wi.n, band)), ol) && inPoly(add(q, mul(wi.n, -band)), ol)) hit = true;
    }
    if (hit) out.push(s);
  }
  return out;
}
export function stairSig(w) {
  try {
    const S_ = stairsOver(w);
    return S_.length
      ? S_.map(s => [s.id, s.p, s.rot, s.kind, s.H, s.n, s.g, s.w, s.mat, s.th, s.turn, s.n1, s.gap, s.z, s.land, s.tr])
      : 0;
  } catch (err) {
    return 0;
  }
}
export function stairClampXF(w, xf) {
  let S_ = [];
  try {
    S_ = stairsOver(w);
  } catch (err) {}
  if (!S_.length) return xf;
  const zb = w.z || 0,
    h2 = (+w.th || 0) / 2;
  // one limit for the whole section of the wall at x (both faces and the axis): the top stays level across the
  // thickness. Where any of them is outside the flight the wall keeps its height (the step down is at the outline)
  const limAt = (x, z) => {
    let lim = null;
    for (const yy of [-h2, 0, h2]) {
      const q = xf(x, yy, z);
      let l = null;
      for (const s of S_) {
        const u = stairUnderZ(s, P(q[0], q[1]));
        if (u != null) l = l == null ? u : Math.min(l, u);
      }
      if (l == null) return null;
      lim = lim == null ? l : Math.min(lim, l);
    }
    return lim;
  };
  return (x, y, z) => {
    const p = xf(x, y, z);
    const lim = limAt(x, z);
    if (lim != null && p[2] > lim) p[2] = Math.max(zb, lim);
    return p;
  };
}
export function stairSplit(w, wi, pieces) {
  let S_ = [];
  try {
    S_ = stairsOver(w);
  } catch (err) {}
  if (!S_.length) return pieces;
  const xs = new Set();
  for (const s of S_) {
    const ol = stairOutlineW(s);
    const ts = ol.map(q => dot(sub(q, w.a), wi.u));
    const t0 = Math.max(0, Math.min(...ts)),
      t1 = Math.min(wi.L, Math.max(...ts));
    for (let t = t0; t <= t1; t += 100) xs.add(Math.round(t));
    xs.add(Math.round(t0));
    xs.add(Math.round(t1));
    for (const d of [-w.th / 2, w.th / 2]) {
      const a = add(w.a, mul(wi.n, d));
      for (let i = 0; i < ol.length; i++) {
        const p = ol[i],
          q = ol[(i + 1) % ol.length];
        const r = lineX(a, wi.u, p, nrm(sub(q, p)));
        if (!r) continue;
        const tq = dot(sub(r, p), nrm(sub(q, p)));
        if (tq < 0 || tq > dist(p, q)) continue;
        xs.add(Math.round(dot(sub(r, w.a), wi.u)));
      }
    }
  }
  const X = [...xs].sort((a, b) => a - b);
  const out = [];
  for (const pc of pieces) {
    let a = pc.x0;
    for (const x of X) {
      if (x > a + 1 && x < pc.x1 - 1) {
        out.push({ ...pc, x0: a, x1: x });
        a = x;
      }
    }
    out.push({ ...pc, x0: a, x1: pc.x1 });
  }
  return out;
}

/* ---------- tools ---------- */
defineTools({
  stair: {
    command: { t: 'ЛЕСТНИЦА', m: mkStair, a: ['st', 'stair', 'лест', 'лестница'] },
    title: 'Лестница · ЛЕСТНИЦА / ST',
    icon: '<path d="M2.5 17h4v-3.5h4V10h4V6.5h3"/><path d="M2.5 17v-2"/>',
    help: 'Лестница: щёлкните середину первой ступени и направление подъёма. Форма, ступени, площадка/забежные, материал и ограждение — в свойствах. Высота по умолчанию = высота этажа.'
  }
});

