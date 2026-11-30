import { scrMinAll } from '../building/slabs/floors.js';
import { lvCur } from '../building/slabs/levels.js';
import { segX2 } from './auto-wiring.js';
import { RTE, measureRoute, routeAll, wireRoute } from './routing.js';
import { pipeAxisZ } from '../plumbing/crossings.js';
import { insTh } from '../plumbing/pipe-network.js';
import { pipeZ } from '../plumbing/pipes.js';
import { S, visible } from '../../core/document.js';
import { P, dist } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { NV } from '../../core/xt.js';

/**
 * blocks/electrical/cable-hops
 *
 * Cables crossing other cables or pipes hop over/under them (3D route, specification).
 */









/** Distance in plan from point p to segment a–b. */
function stPtD(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
/** Distance in plan between segments a–b and c–d (0 when they cross). */
function stSegD(a, b, c, d) {
  const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cr(c, d, a),
    d2 = cr(c, d, b),
    d3 = cr(a, b, c),
    d4 = cr(a, b, d);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(stPtD(a, c, d), stPtD(b, c, d), stPtD(c, a, b), stPtD(d, a, b));
}
/* ---------- cables lying on each other: the later one is laid beside the earlier (stacked by one corrugation) ---------- */
/**
 * Routes that share a run only partly, or pass a wall in the same cell, came out on one line: in 3D one cable went
 * through another. Each run that overlaps a run laid before it moves by one pitch (corrugation + 4 mm): under the
 * ceiling down, in the floor up, in a wall chase lower; drops standing in one point move along their run. Vertical
 * pieces stretch to the moved run, a horizontal neighbour gets a short jog.
 */
export function wireStackPass() {
  const ws = S.ents.filter(e => e.type === 'wire' && visible(e)).sort((a, b) => a.id - b.id);
  const placedH = [],
    placedV = [];
  let moved = 0;
  for (const e of ws) {
    const R = RTE.m.get(e.id);
    if (!R || !R.pts3 || R.pts3.length < 2) continue;
    const pitch = (R.gof || 20) + 4;
    const P3 = R.pts3;
    const segs = [];
    for (let i = 0; i + 1 < P3.length; i++) {
      const a = P3[i],
        b = P3[i + 1];
      const lxy = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const kind = Math.abs(a[2] - b[2]) < 0.5 && lxy > 1 ? 'h' : lxy < 0.5 && Math.abs(a[2] - b[2]) > 1 ? 'v' : 'o';
      segs.push({ a: a.slice(), b: b.slice(), kind, dz: 0, dx: 0, dy: 0 });
    }
    const dir = R.method === 'floor' ? 1 : -1;
    // horizontal runs: up/down by a pitch until free
    for (const sg of segs) {
      if (sg.kind !== 'h') continue;
      const ux = sg.b[0] - sg.a[0],
        uy = sg.b[1] - sg.a[1],
        L = Math.hypot(ux, uy);
      for (let it = 0; it < 6; it++) {
        const z = sg.a[2] + sg.dz;
        const hit = placedH.some(p => {
          if (p.e === e.id || p.ends.some(id => id === e.from || id === e.to)) return false;
          if (Math.abs(p.z - z) >= (p.gof + (R.gof || 20)) / 2) return false;
          // parallel and on one line
          const cr = (ux * p.uy - uy * p.ux) / (L * p.L);
          if (Math.abs(cr) > 0.02) return false;
          const perp = Math.abs((sg.a[0] - p.a[0]) * p.uy - (sg.a[1] - p.a[1]) * p.ux) / p.L;
          if (perp >= (p.gof + (R.gof || 20)) / 2) return false;
          const t0 = ((sg.a[0] - p.a[0]) * p.ux + (sg.a[1] - p.a[1]) * p.uy) / p.L,
            t1 = ((sg.b[0] - p.a[0]) * p.ux + (sg.b[1] - p.a[1]) * p.uy) / p.L;
          return Math.min(Math.max(t0, t1), p.L) - Math.max(Math.min(t0, t1), 0) > 20;
        });
        // crossing another run at an angle (bends, wall chases) at the same height: the later run also moves a pitch
        const cross =
          !hit &&
          placedH.some(
            p =>
              p.e !== e.id &&
              !p.ends.some(id => id === e.from || id === e.to) &&
              Math.abs(p.z - z) < (p.gof + (R.gof || 20)) / 2 &&
              stSegD(sg.a, sg.b, p.a, [p.a[0] + p.ux, p.a[1] + p.uy]) < (p.gof + (R.gof || 20)) / 2
          );
        if (hit || cross) {
          sg.dz += dir * pitch;
          continue;
        }
        // a drop of another cable passes through the run: the run goes round it in plan, across its direction
        const thru = placedV.some(
          p =>
            p.e !== e.id &&
            !p.ends.some(id => id === e.from || id === e.to) &&
            z > p.z0 - 1 &&
            z < p.z1 + 1 &&
            stPtD([p.x, p.y], [sg.a[0] + sg.dx, sg.a[1] + sg.dy], [sg.b[0] + sg.dx, sg.b[1] + sg.dy]) <
              (p.gof + (R.gof || 20)) / 2
        );
        if (!thru) break;
        sg.dx += (-uy / L) * pitch;
        sg.dy += (ux / L) * pitch;
      }
      if (sg.dz) moved++;
      placedH.push({
        e: e.id,
        ends: [e.from, e.to],
        a: [sg.a[0] + sg.dx, sg.a[1] + sg.dy],
        ux,
        uy,
        L,
        z: sg.a[2] + sg.dz,
        gof: R.gof || 20
      });
    }
    // vertical drops in one point: along the run they come from
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i];
      if (sg.kind !== 'v') continue;
      const nb =
        segs[i - 1] && segs[i - 1].kind === 'h'
          ? segs[i - 1]
          : segs[i + 1] && segs[i + 1].kind === 'h'
            ? segs[i + 1]
            : null;
      let tx = 1,
        ty = 0;
      if (nb) {
        const l = Math.hypot(nb.b[0] - nb.a[0], nb.b[1] - nb.a[1]) || 1;
        tx = (nb.b[0] - nb.a[0]) / l;
        ty = (nb.b[1] - nb.a[1]) / l;
      }
      const z0 = Math.min(sg.a[2], sg.b[2]),
        z1 = Math.max(sg.a[2], sg.b[2]);
      for (let it = 0; it < 6; it++) {
        const x = sg.a[0] + sg.dx,
          y = sg.a[1] + sg.dy;
        const hit = placedV.some(
          p =>
            p.e !== e.id &&
            !p.ends.some(id => id === e.from || id === e.to) &&
            Math.hypot(p.x - x, p.y - y) < (p.gof + (R.gof || 20)) / 2 &&
            Math.min(p.z1, z1) - Math.max(p.z0, z0) > 20
        );
        // the drop passes through a run laid before it
        const thru =
          !hit &&
          placedH.some(
            p =>
              p.e !== e.id &&
              !p.ends.some(id => id === e.from || id === e.to) &&
              p.z > z0 + 1 &&
              p.z < z1 - 1 &&
              stPtD([x, y], p.a, [p.a[0] + p.ux, p.a[1] + p.uy]) < (p.gof + (R.gof || 20)) / 2
          );
        if (!hit && !thru) break;
        // move away from the device end: back along the run
        sg.dx -= tx * pitch;
        sg.dy -= ty * pitch;
      }
      if (sg.dx || sg.dy) moved++;
      placedV.push({ e: e.id, ends: [e.from, e.to], x: sg.a[0] + sg.dx, y: sg.a[1] + sg.dy, z0, z1, gof: R.gof || 20 });
    }
    if (!segs.some(sg => sg.dz || sg.dx || sg.dy)) continue;
    // rebuild the route: moved pieces, vertical pieces stretched, jogs between horizontal neighbours
    const mv = sg => [
      [sg.a[0] + sg.dx, sg.a[1] + sg.dy, sg.a[2] + sg.dz],
      [sg.b[0] + sg.dx, sg.b[1] + sg.dy, sg.b[2] + sg.dz]
    ];
    const S2 = segs.map(mv);
    for (let i = 0; i + 1 < S2.length; i++) {
      const A = S2[i][1],
        B = S2[i + 1][0];
      if (segs[i + 1].kind === 'v' && !(segs[i + 1].dx || segs[i + 1].dy)) S2[i + 1][0] = [B[0], B[1], A[2]];
      else if (segs[i].kind === 'v' && !(segs[i].dx || segs[i].dy)) S2[i][1] = [A[0], A[1], B[2]];
    }
    const out = [P3[0].slice()];
    const push = p => {
      const l = out[out.length - 1];
      if (Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 0.1) out.push(p);
    };
    for (const [a, b] of S2) {
      const l = out[out.length - 1];
      // a jog: first in z (keeps the run horizontal), then across
      if (Math.abs(l[2] - a[2]) > 0.1) push([l[0], l[1], a[2]]);
      push(a);
      push(b);
    }
    const end = P3[P3.length - 1];
    const l = out[out.length - 1];
    if (Math.abs(l[0] - end[0]) > 0.1 || Math.abs(l[1] - end[1]) > 0.1)
      push([l[0], l[1], end[2]].map((v, k) => (k < 2 ? v : l[2])));
    if (Math.hypot(l[0] - end[0], l[1] - end[1]) > 0.1) push([end[0], end[1], out[out.length - 1][2]]);
    push(end.slice());
    R.pts3 = out;
    R.stacked = true;
    measureRoute(R);
  }
  return moved;
}

/* ---------- cable × cable / cable × pipe: кабель огибает (подныривает под стяжкой нельзя — только над; по потолку — вниз) ---------- */
export function wireHopPass() {
  const ws = S.ents.filter(e => e.type === 'wire' && visible(e));
  const RR = ws
    .map(e => [e, RTE.m.get(e.id)])
    .filter(([e, R]) => R && R.pts3 && R.pts3.length > 1 && R.method !== 'wall');
  const hseg = R => {
    const out = [];
    for (let i = 0; i + 1 < R.pts3.length; i++) {
      const a = R.pts3[i],
        b = R.pts3[i + 1];
      if (Math.abs(a[2] - b[2]) < 0.5 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1)
        out.push({ i, a: P(a[0], a[1]), b: P(b[0], b[1]), z: a[2] });
    }
    return out;
  };
  const S_ = new Map(RR.map(([e, R]) => [e.id, hseg(R)]));
  const hops = new Map(RR.map(([e]) => [e.id, []]));
  // 1) cable × cable crossings; a cable crossing a pack of cables (several side by side) goes over the whole pack,
  // single crossings — the later cable goes over
  const raw = [];
  for (let x = 0; x < RR.length; x++)
    for (let y = x + 1; y < RR.length; y++) {
      const [eA, RA] = RR[x],
        [eB, RB] = RR[y];
      if (RA.method !== RB.method) continue;
      for (const sa of S_.get(eA.id))
        for (const sb of S_.get(eB.id)) {
          const X = segX2(sa.a, sa.b, sb.a, sb.b);
          if (!X) continue;
          const La = dist(sa.a, sa.b),
            Lb = dist(sb.a, sb.b);
          if (
            X.t * La < RA.gof * 2 ||
            (1 - X.t) * La < RA.gof * 2 ||
            X.u * Lb < RB.gof * 2 ||
            (1 - X.u) * Lb < RB.gof * 2
          )
            continue;
          if (Math.abs(sa.z - sb.z) >= (RA.gof + RB.gof) / 2) continue;
          raw.push({ eA, RA, sa, eB, RB, sb, X, sA: X.t * La, sB: X.u * Lb });
        }
    }
  const onSeg = new Map();
  const note = (e, sg, s, key) => {
    const k = e.id + ':' + sg.i;
    if (!onSeg.has(k)) onSeg.set(k, []);
    onSeg.get(k).push({ s, key });
  };
  raw.forEach((r, n) => {
    note(r.eA, r.sa, r.sA, n);
    note(r.eB, r.sb, r.sB, n);
  });
  const deg = new Map();
  for (const [k, list] of onSeg) {
    list.sort((p, q) => p.s - q.s);
    let c = [];
    const flush = () => c.forEach(x => deg.set(k + '#' + x.key, c.length));
    list.forEach((x, m) => {
      if (m && x.s - list[m - 1].s > 160) {
        flush();
        c = [];
      }
      c.push(x);
    });
    flush();
  }
  raw.forEach((r, n) => {
    const gA = deg.get(r.eA.id + ':' + r.sa.i + '#' + n),
      gB = deg.get(r.eB.id + ':' + r.sb.i + '#' + n);
    const aHops = gA !== gB ? gA > gB : r.eA.id > r.eB.id;
    const [eh, Rh, sh, Ro, sv] = aHops ? [r.eA, r.RA, r.sa, r.RB, r.sA] : [r.eB, r.RB, r.sb, r.RA, r.sB];
    const eo = aHops ? r.eB : r.eA;
    const dz = ((Rh.gof + Ro.gof) / 2 + 2) * (Rh.method === 'ceil' ? -1 : 1);
    hops.get(eh.id).push({ i: sh.i, s: sv, p: r.X.p, dz, o: eo.id, kind: 'wire', w: Ro.gof });
  });
  // 2) cables over pipes (screed / floor; ceiling plenum)
  const ps = query('pipe', e => visible(e) && e.pts && e.pts.length > 1);
  for (const [e, R] of RR)
    for (const s of S_.get(e.id))
      for (const p of ps) {
        const zs = pipeZ(p);
        for (let j = 0; j + 1 < p.pts.length; j++) {
          const X = segX2(s.a, s.b, p.pts[j], p.pts[j + 1]);
          if (!X) continue;
          const zp = pipeAxisZ(p, zs, j, X.u);
          const rp = p.d / 2 + insTh(p);
          if (Math.abs(s.z - zp) >= R.gof / 2 + rp + 3) continue;
          const up = zp + rp + R.gof / 2 + 3 - s.z,
            dn = zp - rp - R.gof / 2 - 3 - s.z;
          const dz = R.method === 'ceil' ? (Math.abs(dn) < Math.abs(up) ? dn : up) : up;
          hops.get(e.id).push({ i: s.i, s: X.t * dist(s.a, s.b), p: X.p, dz, o: p.id, kind: 'pipe', w: 2 * rp });
        }
      }
  // 3) crossings close to each other on one piece of the route — one crossover over all of them:
  // a ramp, a level run to the last one, a ramp down
  for (const [e, R] of RR) {
    const H = hops.get(e.id);
    const byI = new Map();
    for (const h of H) {
      if (!byI.has(h.i)) byI.set(h.i, []);
      byI.get(h.i).push(h);
    }
    const CL = [];
    for (const [i, list] of byI) {
      list.sort((p, q) => p.s - q.s);
      let c = null;
      for (const h of list) {
        if (c && h.s - c.s1 <= (h.w + R.gof) * 2 + 200) {
          c.s1 = h.s;
          c.items.push(h);
        } else CL.push((c = { i, s0: h.s, s1: h.s, items: [h] }));
      }
    }
    const out = CL.map(c => {
      const dzs = c.items.map(h => h.dz);
      const dz =
        dzs.some(d => d > 0) && !dzs.some(d => d < 0)
          ? Math.max(...dzs)
          : dzs.some(d => d < 0) && !dzs.some(d => d > 0)
            ? Math.min(...dzs)
            : R.method === 'ceil'
              ? Math.min(...dzs)
              : Math.max(...dzs);
      const ramp = Math.max(80, Math.abs(dz) * 3 + R.gof * 2);
      const pipe = c.items.some(h => h.kind === 'pipe');
      const h0 = c.items[0];
      return {
        i: c.i,
        s0: c.s0,
        s1: c.s1,
        sm: (c.s0 + c.s1) / 2,
        ramp,
        p: c.items[Math.floor(c.items.length / 2)].p,
        dz,
        n: c.items.length,
        o: h0.o,
        os: c.items.map(h => h.o),
        kind: pipe ? 'pipe' : 'wire',
        pipes: c.items.filter(h => h.kind === 'pipe')
      };
    });
    R.hops = out;
    if (!out.length) continue;
    const O = R.pts3;
    out.sort((a, b) => b.i - a.i || b.sm - a.sm);
    const P3 = R.pts3.slice();
    for (const h of out) {
      const a = O[h.i],
        b = O[h.i + 1];
      if (!a || !b) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = (b[0] - a[0]) / L,
        dy = (b[1] - a[1]) / L;
      // the ramps shrink near the ends of the piece
      const room = Math.min(h.s0, L - h.s1) - 2;
      const rp = Math.min(h.ramp, room);
      if (rp < 20) continue;
      const half = (h.s1 - h.s0) / 2 + 12;
      const ins = [];
      const N = 6;
      const at = (s, z) => [a[0] + dx * s, a[1] + dy * s, a[2] + z];
      for (let k = 0; k <= N; k++) {
        const f = k / N;
        ins.push(at(h.sm - half - rp + rp * f, (h.dz * (1 - Math.cos(f * Math.PI))) / 2));
      }
      for (let k = 0; k <= N; k++) {
        const f = k / N;
        ins.push(at(h.sm + half + rp * f, (h.dz * (1 + Math.cos(f * Math.PI))) / 2));
      }
      P3.splice(h.i + 1, 0, ...ins);
    }
    R.pts3 = P3;
    measureRoute(R);
    for (const h of out) {
      if (h.kind === 'pipe' && R.method === 'floor') {
        const top = (lvCur().top || 0) + (typeof scrMinAll === 'function' ? scrMinAll() : 0);
        const zt = R.zR + h.dz + R.gof / 2;
        if (zt > top - 10 && !R.issues.some(x => x.hop === h.o))
          R.issues.push({
            lvl: 'warn',
            hop: h.o,
            msg: `Кабель в стяжке переходит над трубой №${h.o}: над гофрой остаётся < 10 мм стяжки — нужна стяжка толще или обход трубы в плане.`,
            p: h.p
          });
      }
    }
  }
}
export function wireHopSpec(put) {
  routeAll();
  let n = 0,
    np = 0;
  for (const R of RTE.m.values()) for (const h of R.hops || []) h.kind === 'pipe' ? np++ : n++;
  const S_ = 'Электромонтаж: трассы (обходы)';
  if (n)
    put(S_, 'hopw', { name: 'Обход пересечения кабелей (гофра огибает соседнюю линию)', u: 'шт' }, r => {
      r.q += n;
    });
  if (np)
    put(S_, 'hopp', { name: 'Переход кабеля над/под трубой (гофра огибает трубу)', u: 'шт' }, r => {
      r.q += np;
    });
}

/** Part of the 3D cache key of a wire: its hops (so the tube is rebuilt when a crossing appears/disappears). */
export function wireHopsKey(e) {
  if (!(NV.on && S.elec.eng !== false)) return '';
  try {
    const R = wireRoute(e);
    if (R.hops && R.hops.length)
      return '|h' + R.hops.map(h => Math.round(h.p.x) + ',' + Math.round(h.p.y) + ',' + Math.round(h.dz)).join(';');
  } catch (_) {}
  return '';
}

