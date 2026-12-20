/**
 * blocks/plumbing/crossings
 *
 * Pipe × pipe crossings: crossover fittings or bends, 3D humps, plan symbols, checks.
 */
import { S, documentState, view, visible } from '../../core/document.js';
import { C, TAU, ctx } from '../../core/env.js';
import { P, add, dist, fmt, mul, nrm, plural, segPt, sub } from '../../core/geom.js';
import { byId, lvCur, scrMinAll } from '../building/index.js';
import { segX2 } from '../electrical/index.js';
import { pathPoly, seg } from '../view2d/index.js';
import { pipeInWallZone } from './drains.js';
import { pprElbow45Legs } from './pipe-fit.js';
import { insTh } from './pipe-network.js';
import { PSYS, pipeModules, pipeZ, pkind } from './pipes.js';

/* ---------- pipe × pipe crossings: четыре угольника 45° (PPR), обвод (медь) или обход изгибом (PEX, м/пласт) ---------- */
const PXC = { v: -1, list: [] };
export function pipeAxisZ(e, zs, i, t) {
  return zs[i] + (zs[i + 1] - zs[i]) * t;
}
/** Tolerance of «lies on the body»: an end of a pipe within it of a segment of another pipe makes a tee (pipeNet), here — a joining to itself. */
const TEE_TOL = 20;
/**
 * True when the segments i and j (not neighbours) of one pipe are joined on purpose: a vertex of one lies on the body of the other
 * (a ring, a branch into itself, a point set with a snap to the own line) — then no crossover is made.
 * @param {{x:number,y:number}[]} pts vertices of the pipe
 */
function selfJoins(pts, i, j) {
  const on = (p, k) => dist(segPt(pts[k], pts[k + 1], p), p) < TEE_TOL;
  return on(pts[i], j) || on(pts[i + 1], j) || on(pts[j], i) || on(pts[j + 1], i);
}
export function pipeCross() {
  if (PXC.v === documentState.docVer) return PXC.list;
  PXC.v = documentState.docVer;
  const L = [];
  const ps = S.ents.filter(e => e.type === 'pipe' && e.pts && e.pts.length > 1 && visible(e));
  const Z = new Map(ps.map(e => [e.id, pipeZ(e)]));
  // 1) every crossing on the same level
  const raw = [];
  for (let a = 0; a < ps.length; a++)
    for (let b = a + 1; b < ps.length; b++) {
      const A = ps[a],
        B = ps[b];
      const za = Z.get(A.id),
        zb = Z.get(B.id);
      for (let i = 0; i + 1 < A.pts.length; i++)
        for (let j = 0; j + 1 < B.pts.length; j++) {
          const X = segX2(A.pts[i], A.pts[i + 1], B.pts[j], B.pts[j + 1]);
          if (!X) continue;
          const La = dist(A.pts[i], A.pts[i + 1]),
            Lb = dist(B.pts[j], B.pts[j + 1]);
          if (X.t * La < 40 || (1 - X.t) * La < 40 || X.u * Lb < 40 || (1 - X.u) * Lb < 40) continue; // tees / joints are not crossings
          const zA = pipeAxisZ(A, za, i, X.t),
            zB = pipeAxisZ(B, zb, j, X.u);
          const rA = A.d / 2 + insTh(A),
            rB = B.d / 2 + insTh(B);
          if (Math.abs(zA - zB) >= rA + rB + 6) continue;
          raw.push({ A, B, i, j, X, zA, zB, rA, rB });
        }
    }
  // 1b) a pipe that crosses itself (a loop): the later segment (by the order of the vertices) goes round the earlier one
  // exactly as it would go round another pipe of the same diameter. Not crossings: neighbouring segments (a shared vertex),
  // and a deliberate joining to itself — a vertex (an end of the pipe among them) within TEE_TOL of the body of another segment
  // (the same 20 mm that makes a branch a tee on a foreign pipe, see pipeNet), and parallel segments (the axes do not cross).
  for (const A of ps) {
    const za = Z.get(A.id),
      rA = A.d / 2 + insTh(A);
    for (let i = 0; i + 1 < A.pts.length; i++)
      for (let j = i + 2; j + 1 < A.pts.length; j++) {
        if (selfJoins(A.pts, i, j)) continue;
        const X = segX2(A.pts[i], A.pts[i + 1], A.pts[j], A.pts[j + 1]);
        if (!X) continue;
        const La = dist(A.pts[i], A.pts[i + 1]),
          Lb = dist(A.pts[j], A.pts[j + 1]);
        if (X.t * La < 40 || (1 - X.t) * La < 40 || X.u * Lb < 40 || (1 - X.u) * Lb < 40) continue;
        const zA = pipeAxisZ(A, za, i, X.t),
          zB = pipeAxisZ(A, za, j, X.u);
        if (Math.abs(zA - zB) >= 2 * rA + 6) continue;
        raw.push({ A, B: A, i, j, X, zA, zB, rA, rB: rA, self: true });
      }
  }
  // 2) a pipe segment that crosses a bundle (several pipes side by side) makes the crossover over the whole bundle;
  // single crossings: the smaller pipe goes over the bigger one
  const dk = (e, i) => e.id + ':' + i;
  const onSeg = new Map();
  const note = (e, i, t, r, key) => {
    const k = dk(e, i);
    if (!onSeg.has(k)) onSeg.set(k, []);
    onSeg.get(k).push({ s: t * dist(e.pts[i], e.pts[i + 1]), r, key });
  };
  raw.forEach((r, n) => {
    if (!r.self) note(r.A, r.i, r.X.t, r.rA + r.rB, n); // the earlier segment of a loop does not give way, so it is not counted
    note(r.B, r.j, r.X.u, r.rA + r.rB, n);
  });
  const deg = new Map();
  for (const [k, list] of onSeg) {
    list.sort((x, y) => x.s - y.s);
    let c = [];
    const flush = () => c.forEach(x => deg.set(k + '#' + x.key, c.length));
    list.forEach((x, m) => {
      if (m && x.s - list[m - 1].s >= 2 * x.r + 260) {
        flush();
        c = [];
      }
      c.push(x);
    });
    flush();
  }
  const groups = new Map();
  raw.forEach((r, n) => {
    const { A, B } = r;
    const sA = pkind(A) === 'sewer',
      sB = pkind(B) === 'sewer';
    if (sA && sB) {
      L.push({ bad: true, a: A.id, b: B.id, p: r.X.p, self: !!r.self });
      return;
    }
    const gA = deg.get(dk(A, r.i) + '#' + n),
      gB = deg.get(dk(B, r.j) + '#' + n);
    const pickA = !r.self && (sB || (!sA && (gA !== gB ? gA > gB : A.d < B.d || (A.d === B.d && A.id > B.id))));
    const it = pickA
      ? { by: A, ot: B, ib: r.i, tb: r.X.t, zb: r.zA, zo: r.zB, rb: r.rA, ro: r.rB, p: r.X.p }
      : { by: B, ot: A, ib: r.j, tb: r.X.u, zb: r.zB, zo: r.zA, rb: r.rB, ro: r.rA, p: r.X.p };
    const key = dk(it.by, it.ib);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  });
  // 3) crossings close to each other along the segment become one crossover
  for (const list of groups.values()) {
    const by = list[0].by,
      ib = list[0].ib;
    const a = by.pts[ib],
      b = by.pts[ib + 1],
      Ls = dist(a, b);
    for (const it of list) it.s = it.tb * Ls;
    list.sort((x, y) => x.s - y.s);
    const clusters = [];
    for (const it of list) {
      const c = clusters[clusters.length - 1];
      const gap = 2 * (it.ro + it.rb) + 260;
      if (c && it.s - c[c.length - 1].s < gap) c.push(it);
      else clusters.push([it]);
    }
    for (const cl of clusters) {
      const rb = cl[0].rb,
        zb_ = cl[0].zb;
      let up = -Infinity,
        dn = Infinity,
        dmax = 0;
      for (const it of cl) {
        up = Math.max(up, it.zo + it.ro + rb + 6 - zb_);
        dn = Math.min(dn, it.zo - it.ro - rb - 6 - zb_);
        dmax = Math.max(dmax, it.ot.d);
      }
      const screed = by.lay === 'screed';
      const dz = screed || Math.abs(up) <= Math.abs(dn) ? up : dn;
      const lib = pipeModules(by).lib;
      const s0 = cl[0].s,
        s1 = cl[cl.length - 1].s,
        span = s1 - s0;
      const sm = (s0 + s1) / 2;
      // a welded (PPR) pipe is not bent: the crossover is made of four 45° elbows — up at 45°, straight over the pipes, down at 45°
      // (owner 2026-12-05); the rise is not less than two elbows standing socket to socket on the slope allow
      const el = lib.t === 'weld' ? pprElbow45Legs(by.d) : null;
      if (el) {
        const leg = el.ea + el.eb + 4; // two sockets mouth to mouth with a gap
        const rise = Math.sign(dz || 1) * Math.max(Math.abs(dz), Math.ceil(leg / Math.SQRT2));
        const top = span + Math.max(Math.abs(dz), leg);
        L.push({
          by: by.id,
          ot: cl[0].ot.id,
          ots: cl.map(it => it.ot.id),
          self: cl.every(it => it.ot === by),
          n: cl.length,
          i: ib,
          t: sm / Ls,
          p: P(a.x + ((b.x - a.x) * sm) / Ls, a.y + ((b.y - a.y) * sm) / Ls),
          dz: rise,
          Lh: top + 2 * Math.abs(rise),
          ramp: Math.abs(rise),
          e45: true,
          top,
          room: Math.max(el.ea, el.eb) + 5,
          flex: false,
          screed,
          zTop: zb_ + rise + rb
        });
        continue;
      }
      const L1 = Math.max(160, 4 * Math.abs(dz) + 2 * by.d + dmax),
        ramp = L1 * 0.25;
      L.push({
        by: by.id,
        ot: cl[0].ot.id,
        ots: cl.map(it => it.ot.id),
        self: cl.every(it => it.ot === by),
        n: cl.length,
        i: ib,
        t: sm / Ls,
        p: P(a.x + ((b.x - a.x) * sm) / Ls, a.y + ((b.y - a.y) * sm) / Ls),
        dz,
        Lh: span + L1,
        ramp,
        flex: lib.t === 'flex',
        screed,
        zTop: zb_ + dz + rb
      });
    }
  }
  PXC.list = L;
  return L;
}
export const crossOf = e => pipeCross().filter(c => c.by === e.id);
/** Plan symbol of a crossover (arc over the other pipe) — called from XT.pipe.draw. */
export function drawPipeCrossings(e, o) {
  const cs = crossOf(e);
  if (!cs.length) return;
  const sy = PSYS[e.sys] || PSYS.hvs;
  ctx.save();
  ctx.strokeStyle = o.sel ? C.sel : sy.col;
  ctx.lineWidth = Math.max(1.6, e.d * view.k * 0.7);
  for (const c of cs) {
    const a = e.pts[c.i],
      b = e.pts[c.i + 1];
    const u = nrm(sub(b, a)),
      n_ = P(-u.y, u.x);
    const trap = c.n > 1 || c.e45; // a flat-topped crossover (a bundle, or the 45° elbows of a welded pipe)
    const r = trap ? c.Lh / 2 - (c.ramp || 0) * 0.4 : Math.max(c.Lh * 0.32, 7 / view.k);
    const hh = trap ? Math.max(6 / view.k, (c.ramp || 40) * 0.9) : r * 0.75;
    const s0 = sub(c.p, mul(u, r));
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const t = (k / 10) * Math.PI;
      const sx = trap ? -Math.sign(Math.cos(t)) * Math.min(1, Math.abs(Math.cos(t)) * 3) : -Math.cos(t);
      pts.push(add(add(c.p, mul(u, sx * r)), mul(n_, (trap ? Math.min(1, Math.sin(t) * 3) : Math.sin(t)) * hh)));
    }
    ctx.strokeStyle = C.canvas;
    ctx.lineWidth = Math.max(2.4, e.d * view.k * 1.3);
    seg(sub(c.p, mul(u, r * 0.9)), add(c.p, mul(u, r * 0.9)));
    ctx.strokeStyle = o.sel ? C.sel : sy.col;
    ctx.lineWidth = Math.max(1.4, e.d * view.k * 0.7);
    pathPoly(pts, false);
    ctx.stroke();
  }
  ctx.restore();
}
export function pipeCrossIssues(add_) {
  for (const c of pipeCross()) {
    if (c.bad) {
      add_(
        byId(c.a),
        'bad',
        c.self
          ? `Канализационная труба №${c.a} пересекает сама себя на одной отметке — обвод на самотечной канализации невозможен, разведите участки по высоте/в плане.`
          : `Пересечение канализационных труб №${c.a} и №${c.b} на одной отметке — обвод на самотечной канализации невозможен, разведите по высоте/в плане.`,
        c.p
      );
      continue;
    }
    const e = byId(c.by),
      o = byId(c.ot);
    const who = id => (id === c.by ? 'своим участком' : '№' + id);
    if (c.self && c.n === 1)
      add_(
        e,
        'info',
        c.e45
          ? `Труба №${e.id} пересекает сама себя (Ø${e.d}): переход четырьмя угольниками 45° ${c.dz > 0 ? 'над' : 'под'} более ранним участком, длина ${Math.round(c.Lh)} мм, Δ${Math.round(Math.abs(c.dz))} мм.`
          : `Труба №${e.id} пересекает сама себя (Ø${e.d}): ${c.flex ? 'обход изгибом' : 'обвод'} ${c.dz > 0 ? 'над' : 'под'} более ранним участком, Δ${Math.round(Math.abs(c.dz))} мм.`,
        c.p
      );
    else if (c.e45)
      add_(
        e,
        'info',
        c.n > 1
          ? `Переход через ${c.n} ${plural(c.n, 'трубу', 'трубы', 'труб')} (${c.ots.map(who).join(', ')}): четыре угольника 45° ${c.dz > 0 ? 'над' : 'под'} ними, длина ${Math.round(c.Lh)} мм, Δ${Math.round(Math.abs(c.dz))} мм.`
          : `Пересечение с трубой №${c.ot} (Ø${o.d}): переход четырьмя угольниками 45° ${c.dz > 0 ? 'над' : 'под'} ней, длина ${Math.round(c.Lh)} мм, Δ${Math.round(Math.abs(c.dz))} мм.`,
        c.p
      );
    else
      add_(
        e,
        'info',
        c.n > 1
          ? `Переход через ${c.n} ${plural(c.n, 'трубу', 'трубы', 'труб')} (${c.ots.map(who).join(', ')}): один ${c.flex ? 'обход изгибом' : 'обвод'} ${c.dz > 0 ? 'над' : 'под'} ними длиной ${Math.round(c.Lh)} мм, Δ${Math.round(Math.abs(c.dz))} мм.`
          : `Пересечение с трубой №${c.ot} (Ø${o.d}): ${c.flex ? 'обход изгибом' : 'обвод'} ${c.dz > 0 ? 'над' : 'под'} ней, Δ${Math.round(Math.abs(c.dz))} мм.`,
        c.p
      );
    if (c.screed && !pipeInWallZone(c.p, e.d / 2 + 10)) {
      const top = lvCur().top + (typeof scrMinAll === 'function' ? scrMinAll() : 0);
      if (c.zTop > top - 15)
        add_(
          e,
          'warn',
          `Обвод трубы №${e.id} в стяжке: верх трубы ${fmt(c.zTop)} при верхе стяжки ${fmt(top)} — над обводом < 15 мм. Увеличьте стяжку или разведите трубы в плане.`,
          c.p
        );
    }
  }
}

/** Inserts the crossover humps into a 3D pipe path (part of pipePath3). */
export function addCrossoverHumps(e, PP) {
  const cs = crossOf(e);
  if (!cs.length) return PP;
  let pts = PP.pts.slice(),
    bends = PP.bends.map(b => ({ ...b }));
  for (const c of cs) {
    const X = [c.p.x, c.p.y];
    let j = -1;
    const sa = e.pts[c.i],
      sb = e.pts[c.i + 1],
      sL = dist(sa, sb) || 1;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k],
        b = pts[k + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < c.Lh + 10 + 2 * (c.room || 0)) continue;
      // a self-crossing point lies on two segments of the path: the hump is made on the one that runs along the segment c.i
      if (c.self && ((b[0] - a[0]) * (sb.x - sa.x) + (b[1] - a[1]) * (sb.y - sa.y)) / (L * sL) < 0.99) continue;
      const t = ((X[0] - a[0]) * (b[0] - a[0]) + (X[1] - a[1]) * (b[1] - a[1])) / (L * L);
      if (t <= 0 || t >= 1) continue;
      const px = a[0] + (b[0] - a[0]) * t,
        py = a[1] + (b[1] - a[1]) * t;
      if (Math.hypot(px - X[0], py - X[1]) < 2) {
        j = k;
        break;
      }
    }
    if (j < 0) continue;
    const a = pts[j],
      b = pts[j + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / L,
      dy = (b[1] - a[1]) / L;
    const s0 = (X[0] - a[0]) * dx + (X[1] - a[1]) * dy;
    const ins = [];
    const N = c.n > 1 ? 24 : 12;
    if (c.e45) {
      // four corners: the base, the top over the crossed pipes, the base again (the elbows stand at them, see pprCrossJobs)
      for (const [ds, h] of [
        [-c.Lh / 2, 0],
        [-c.top / 2, 1],
        [c.top / 2, 1],
        [c.Lh / 2, 0]
      ]) {
        const s = s0 + ds;
        ins.push([a[0] + dx * s, a[1] + dy * s, a[2] + (b[2] - a[2]) * (s / L) + c.dz * h]);
      }
    } else
      for (let k = 0; k <= N; k++) {
        const s = s0 - c.Lh / 2 + (c.Lh * k) / N;
        const f = k / N,
          rf = Math.min(0.5, (c.ramp || c.Lh * 0.25) / c.Lh);
        const h =
          c.flex && !(c.n > 1)
            ? (1 - Math.cos(f * TAU)) / 2
            : f < rf
              ? (1 - Math.cos((f / rf) * Math.PI)) / 2
              : f > 1 - rf
                ? (1 - Math.cos(((1 - f) / rf) * Math.PI)) / 2
                : 1;
        const zl = a[2] + (b[2] - a[2]) * (s / L);
        ins.push([a[0] + dx * s, a[1] + dy * s, zl + c.dz * h]);
      }
    pts.splice(j + 1, 0, ...ins);
    for (const B of bends) {
      if (B.a > j) B.a += ins.length;
      if (B.b > j) B.b += ins.length;
    }
  }
  return { pts, bends };
}

/** Crossover fittings (or bends) of a pipe — part of pipeFittings. */
export function crossoverFittings(e) {
  const out = [];
  for (const c of crossOf(e)) {
    if (c.e45) {
      for (let k = 0; k < 4; k++) out.push({ key: 'b45', name: `Угольник 45° Ø${e.d}` });
      continue;
    }
    if (c.n > 1 && !c.flex)
      out.push({ key: 'ovn' + e.d, name: `Переход через пучок труб: отводы 45° Ø${e.d} (4 шт на переход)` });
    else if (c.flex) out.push({ key: 'ovf' + e.d, name: `Обход пересечения изгибом трубы Ø${e.d} (без фитинга)` });
    else
      out.push({
        key: 'ov' + e.d,
        name:
          pkind(e) === 'heat' || /PPR|ПП/i.test(e.mat || '') ? `Обвод (скоба обводная) PPR Ø${e.d}` : `Обвод Ø${e.d}`
      });
  }
  return out;
}
