import { GL_FIN_COL, GL_KIND, GL_PROF, GL_T, GL_THR, glassProfRun, glassThrRun } from './glass-hw.js';
import { skinPut } from '../../catalog/skins.js';
import { shade } from '../../electrical/device-series.js';
import { meshGroup } from '../../view3d/scene.js';
import { S } from '../../../core/document.js';
import { MB } from '../../../core/mesh.js';

/**
 * blocks/building/openings/glass-3d.js
 *
 * The 3D model of glass constructions (shower screens, glass partitions): glass with a polished edge, hinges
 * (wall–glass, glass–glass at any angle, butt hinges of a framed door), wall and glass connectors, the stabiliser
 * bar to the nearest wall or to the ceiling, the sliding system (rail between the panes, holders, rollers, stoppers,
 * floor guide), pivot patch fittings, handles, seals, channel profiles with a real section, thresholds.
 *
 * Every part is built by its own small function in the frame of its panel: s — along the panel from its start,
 * y — across the glass (the normal), z — up. A part model can later be replaced by a user model in the same frame.
 */







/** The slide door runs in front of the fixed panes at this offset (as on the plan). */
const G3_OFF = 35;
const g3Map = (p, off) => {
  const nx = -p.u.y,
    ny = p.u.x;
  return (s, y, z) => [p.a.x + p.u.x * s + nx * (y + off), p.a.y + p.u.y * s + ny * (y + off), z];
};
const g3Off = p => (p.kind === 'door' && (p.door || {}).type === 'slide' ? G3_OFF : 0);
/** A cheap signature of the walls: the bar and the profiles depend on where the walls are. */
export function g3WallSig() {
  let n = 0,
    h = 0;
  for (const w of S.ents)
    if (w.type === 'wall' && w.a && w.b) {
      n++;
      h += w.a.x * 3 + w.a.y * 7 + w.b.x * 11 + w.b.y * 13 + (w.th || 0);
    }
  return n + ':' + Math.round(h);
}
/** Distance from the plan point o along the unit direction d to the nearest wall face, or Infinity. */
function g3WallHit(o, d, max) {
  let best = Infinity;
  for (const w of S.ents) {
    if (w.type !== 'wall' || !w.a || !w.b) continue;
    const ex = w.b.x - w.a.x,
      ey = w.b.y - w.a.y;
    const L = Math.hypot(ex, ey);
    if (L < 1) continue;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-6 * L) continue;
    const ax = w.a.x - o.x,
      ay = w.a.y - o.y;
    const t = (ax * ey - ay * ex) / den,
      k = (ax * d.y - ay * d.x) / den;
    if (k < -0.02 || k > 1.02 || t <= 0) continue;
    const tf = t - (w.th || 0) / 2 / (Math.abs(den) / L);
    if (tf > 40 && tf < best) best = tf;
  }
  return best <= max ? best : Infinity;
}

/* ---------- parts (panel frame) ---------- */
/** A straight prism over a convex quad q (four [s, y] points counter-clockwise) from z0 to z1, faces as in mb.box. */
function g3Prism(mb, q, z0, z1, col, op) {
  const v = [...q.map(([x, y]) => [x, y, z0]), ...q.map(([x, y]) => [x, y, z1])];
  for (const f of [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7]
  ])
    mb.tri3(col, v[f[0]], v[f[1]], v[f[2]], op);
}
/** The glass slab with a darker polished edge band; fluted glass gets ribs on one face. */
function g3Pane(mb, p, t, G, name) {
  mb.tag(name);
  mb.box(0, -t / 2, p.z, p.w, t / 2, p.z + p.h, G.col, G.op);
  const ec = shade(G.col, -28),
    eo = Math.min(1, G.op + 0.4),
    b = 1.6;
  mb.box(0, -t / 2, p.z, p.w, t / 2, p.z + b, ec, eo);
  mb.box(0, -t / 2, p.z + p.h - b, p.w, t / 2, p.z + p.h, ec, eo);
  mb.box(0, -t / 2, p.z + b, b, t / 2, p.z + p.h - b, ec, eo);
  mb.box(p.w - b, -t / 2, p.z + b, p.w, t / 2, p.z + p.h - b, ec, eo);
}
function g3Flutes(mb, p, t, G) {
  const n = Math.max(1, Math.floor(p.w / 20));
  const st = p.w / n;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * st;
    mb.tube([s, t / 2 - 3, p.z + 2], [s, t / 2 - 3, p.z + p.h - 2], 6.5, G.col, 6, Math.min(1, G.op + 0.1));
  }
}
/** A clamping plate on both faces of the glass: s0..s1 × z0..z1, thickness th. */
function g3Plates(mb, s0, s1, z0, z1, t, th, met) {
  const a = Math.min(s0, s1),
    b = Math.max(s0, s1);
  mb.rbox(a, t / 2, z0, b, t / 2 + th, z1, 2.2, met, 2);
  mb.rbox(a, -t / 2 - th, z0, b, -t / 2, z1, 2.2, met, 2);
}
/**
 * A hinge leaf on a glass edge: the edge at s = e, the glass goes in the direction dir (±1) from it; zc — the centre.
 * The leaf wraps the edge (the cut-out of the glass is under it).
 */
function g3HingeLeaf(mb, e, dir, zc, t, met) {
  g3Plates(mb, e - dir * 1.5, e + dir * 54, zc - 45, zc + 45, t, 6.5, met);
  mb.box(
    Math.min(e - dir * 1.5, e + dir * 6),
    -t / 2,
    zc - 45,
    Math.max(e - dir * 1.5, e + dir * 6),
    t / 2,
    zc + 45,
    met
  );
  // cover screws
  const dk = shade(met, -12);
  for (const dz of [-26, 26])
    for (const sg of [1, -1])
      mb.tube([e + dir * 30, sg * (t / 2 + 6.5), zc + dz], [e + dir * 30, sg * (t / 2 + 7.6), zc + dz], 4.2, dk, 10);
}
/** Wall–glass hinge: the leaf on the door, the barrel in the gap, the back plate on the wall plane at s = sw. */
function g3HingeWall(mb, e, dir, sw, zc, t, met) {
  g3HingeLeaf(mb, e, dir, zc, t, met);
  const g = Math.abs(e - sw);
  const pl = Math.min(5, Math.max(1.5, g * 0.6));
  mb.rbox(Math.min(sw, sw + dir * pl), -28, zc - 45, Math.max(sw, sw + dir * pl), 28, zc + 45, 1.2, met, 2);
  mb.tube([(e + sw) / 2, 0, zc - 43], [(e + sw) / 2, 0, zc + 43], Math.max(3, Math.min(7, g / 2 + 1.5)), met, 12);
  const dk = shade(met, -12);
  for (const dy of [-18, 18]) mb.tube([sw + dir * pl, dy, zc], [sw + dir * (pl + 1.2), dy, zc], 4, dk, 10);
}
/** A wall connector at a hole: an angle bracket on one face (glass leg + wall leg), a cover plate on the other. */
function g3ClampWall(mb, x, dir, sw, zc, t, met) {
  const a = Math.min(sw, x + dir * 22),
    b = Math.max(sw, x + dir * 22);
  mb.rbox(a, t / 2, zc - 22, b, t / 2 + 5, zc + 22, 2, met, 2);
  mb.rbox(a, -t / 2 - 5, zc - 22, b, -t / 2, zc + 22, 2, met, 2);
  mb.rbox(Math.min(sw, sw + dir * 5), t / 2, zc - 22, Math.max(sw, sw + dir * 5), t / 2 + 46, zc + 22, 2, met, 2);
  const dk = shade(met, -12);
  mb.tube([sw + dir * 5, t / 2 + 28, zc], [sw + dir * 6.2, t / 2 + 28, zc], 4.5, dk, 10);
  for (const sg of [1, -1]) mb.tube([x, sg * (t / 2 + 5), zc], [x, sg * (t / 2 + 6.2), zc], 5.5, dk, 12);
}
/** A glass–glass connector leaf at a hole: from the hole to the edge and a little into the joint. */
function g3ClampGlass(mb, x, w, zc, t, met) {
  const toR = x > w / 2;
  const a = toR ? x - 22 : -2.2,
    b = toR ? w + 2.2 : x + 22;
  g3Plates(mb, a, b, zc - 22, zc + 22, t, 5, met);
  const dk = shade(met, -12);
  for (const sg of [1, -1]) mb.tube([x, sg * (t / 2 + 5), zc], [x, sg * (t / 2 + 6.2), zc], 5.5, dk, 12);
}
/**
 * The stabiliser bar from a clamp on the glass at (x, zc): to the nearest wall across the glass, else a brace at
 * 45° to the wall the panel starts from, else up to the ceiling. Always ends in a flange.
 */
function g3Bar(mb, p, x, zc, t, met, ceil) {
  const r = 9.5;
  mb.tube([x, -t / 2 - 9, zc], [x, t / 2 + 9, zc], 13, met, 14);
  const o = { x: p.a.x + p.u.x * x, y: p.a.y + p.u.y * x };
  const n = { x: -p.u.y, y: p.u.x };
  const d1 = g3WallHit(o, n, 1300),
    d2 = g3WallHit(o, { x: -n.x, y: -n.y }, 1300);
  let A, B;
  if (Math.min(d1, d2) < Infinity) {
    const sg = d1 <= d2 ? 1 : -1,
      L = Math.min(d1, d2);
    A = [x, sg * (t / 2 + 9), zc];
    B = [x, sg * L, zc];
  } else {
    // a brace to the wall the panel is fixed to
    const wl = p.edgeL === 'wall' ? -1 : p.edgeR === 'wall' ? 1 : 0;
    let L = Infinity,
      sg = 1;
    if (wl)
      for (const s2 of [1, -1]) {
        const d = { x: (p.u.x * wl + n.x * s2) * Math.SQRT1_2, y: (p.u.y * wl + n.y * s2) * Math.SQRT1_2 };
        const h = g3WallHit(o, d, 1300);
        if (h < L) {
          L = h;
          sg = s2;
        }
      }
    if (L < Infinity) {
      const k = L * Math.SQRT1_2;
      A = [x, sg * (t / 2 + 9), zc];
      B = [x + wl * k, sg * k, zc];
    } else {
      A = [x, 0, zc + 13];
      B = [x, 0, Math.max(zc + 60, ceil)];
    }
  }
  mb.tube(A, B, r, met, 12);
  const dx = B[0] - A[0],
    dy = B[1] - A[1],
    dz = B[2] - A[2];
  const L = Math.hypot(dx, dy, dz) || 1;
  mb.tube([B[0] - (dx / L) * 5, B[1] - (dy / L) * 5, B[2] - (dz / L) * 5], B, 21, met, 16);
}
/** A pull handle on two standoff posts at the holes z0 < z1, on both faces; one hole — a knob. */
function g3Handle(mb, x, zs, t, met, kind) {
  const dk = shade(met, -10);
  if (zs.length >= 2) {
    const z0 = Math.min(...zs),
      z1 = Math.max(...zs);
    const rb = kind === 'towel' ? 9.5 : 11;
    for (const sg of [1, -1]) {
      const y1 = sg * (t / 2 + 52);
      for (const z of [z0, z1]) {
        mb.tube([x, sg * (t / 2), z], [x, sg * (t / 2 + 3.5), z], 13, dk, 14);
        mb.tube([x, sg * (t / 2 + 3.5), z], [x, y1, z], 6.5, met, 10);
      }
      mb.sweep(
        [
          [x, y1, z0 - 28],
          [x, y1, z1 + 28]
        ],
        rb,
        met,
        14
      );
    }
  } else if (zs.length === 1) {
    const z = zs[0];
    for (const sg of [1, -1]) {
      mb.tube([x, sg * (t / 2), z], [x, sg * (t / 2 + 3), z], 12, dk, 14);
      mb.tube([x, sg * (t / 2 + 3), z], [x, sg * (t / 2 + 18), z], 7, met, 10);
      mb.sweep(
        [
          [x, sg * (t / 2 + 18), z],
          [x, sg * (t / 2 + 22), z],
          [x, sg * (t / 2 + 32), z],
          [x, sg * (t / 2 + 35), z]
        ],
        [17, 20, 20, 16],
        met,
        18
      );
    }
  }
}
/** A recessed finger pull at an edge cut-out. */
function g3Slot(mb, e, dir, zc, t, met) {
  const a = Math.min(e, e + dir * 30),
    b = Math.max(e, e + dir * 30);
  mb.rbox(a, -t / 2 - 1.5, zc - 64, b, t / 2 + 1.5, zc + 64, 1.4, met, 2);
  mb.box(Math.min(e, e + dir * 24), -t / 2 - 1.9, zc - 56, Math.max(e, e + dir * 24), t / 2 + 1.9, zc + 56, '#15171a');
}
/**
 * A channel profile along s0..s1 around the glass: zf — the plane the flanges end at, up = +1 the channel opens
 * upwards (bottom profile), −1 downwards (top profile). P — { w, h, d } of GL_PROF, fat — a clamping profile.
 */
function g3Channel(mb, s0, s1, zf, up, P, t, col, fat, kL, kR) {
  const fl = fat ? Math.max(3, (P.w - t - 3) / 2) : 2;
  const zb = zf - up * P.h;
  const lo = (a, b) => [Math.min(a, b), Math.max(a, b)];
  // a strip y0..y1 of the section; at a mitred end the cut runs along the bisector of the corner:
  // kL / kR — tan of half the signed turn at the start / the end (0 — a square end)
  const strip = (y0, y1, z0, z1) => {
    if (!kL && !kR) return mb.box(s0, y0, z0, s1, y1, z1, col);
    g3Prism(
      mb,
      [
        [s0 + y0 * (kL || 0), y0],
        [s1 - y0 * (kR || 0), y0],
        [s1 - y1 * (kR || 0), y1],
        [s0 + y1 * (kL || 0), y1]
      ],
      z0,
      z1,
      col
    );
  };
  const [b0, b1] = lo(zb, zb + up * (P.h - P.d));
  strip(-P.w / 2, P.w / 2, b0, b1);
  const [f0, f1] = lo(zb + up * (P.h - P.d), zf);
  strip(-P.w / 2, -P.w / 2 + fl, f0, f1);
  strip(P.w / 2 - fl, P.w / 2, f0, f1);
}
/** The same channel standing on a wall: the base at s = sb, the flanges run dir·h to the glass. */
function g3ChannelV(mb, sb, dir, z0, z1, P, t, col, fat) {
  const fl = fat ? Math.max(3, (P.w - t - 3) / 2) : 2;
  const lo = (a, b) => [Math.min(a, b), Math.max(a, b)];
  const [a0, a1] = lo(sb, sb + dir * (P.h - P.d));
  mb.box(a0, -P.w / 2, z0, a1, P.w / 2, z1, col);
  const [c0, c1] = lo(sb + dir * (P.h - P.d), sb + dir * P.h);
  mb.box(c0, -P.w / 2, z0, c1, -P.w / 2 + fl, z1, col);
  mb.box(c0, P.w / 2 - fl, z0, c1, P.w / 2, z1, col);
}
/** A seal strip clipped on a vertical glass edge at s = e (the glass goes dir from it), lip mm into the gap. */
function g3SealV(mb, e, dir, z0, z1, t, lip, col, op) {
  const a = Math.min(e - dir * lip, e + dir * 11),
    b = Math.max(e - dir * lip, e + dir * 11);
  mb.box(a, -t / 2 - 1.4, z0, b, t / 2 + 1.4, z1, col, op);
}

/* ---------- the element ---------- */
export function buildGlass(e, R, ceil) {
  const c = R.c;
  const mb = MB();
  const G = GL_KIND[c.gk] || GL_KIND.clear;
  const met = GL_FIN_COL[c.fin] || '#d4d8dc';
  const pcol = c.sys === 'prof' && c.fin === 'black' ? '#2a2c2f' : met;
  const t = +c.t;
  const zf = +c.z || 0; // the floor mark of the run
  const SEAL = '#dfe7ea';
  const nP = e.pts.length;
  const merge = sub => {
    for (const m of sub.meshes()) {
      mb.tag(m.tag || '');
      mb.raw(m.color, m.op, m.pos);
    }
  };
  /** The wall plane at an end of the run in the frame of a panel (s coordinate), or null. */
  const wallS = (p, side) =>
    side === 'L' ? (p.edgeL === 'wall' ? -p.s0 : null) : p.edgeR === 'wall' ? p.w + (p.segL - p.s1) : null;
  const glassName = `Стекло ${GL_T[c.t] || c.t + ' мм'}, ${G.n.toLowerCase()}`;
  for (const p of R.panels) {
    const off = g3Off(p);
    const m = MB(g3Map(p, off)); // the plane of this panel
    const m0 = off ? MB(g3Map(p, 0)) : m; // the plane of the fixed panes of the segment
    const D = p.door || {};
    const dt = p.kind === 'door' ? D.type || 'hinge' : '';
    g3Pane(m, p, t, G, glassName);
    if (c.gk === 'fluted') g3Flutes(m, p, t, G);
    if (dt === 'frame') {
      // an aluminium frame around the door glass
      m.tag('Рамка двери алюминиевая');
      const fw = 28,
        fd = 17.5;
      m.box(0, -fd, p.z, fw, fd, p.z + p.h, pcol);
      m.box(p.w - fw, -fd, p.z, p.w, fd, p.z + p.h, pcol);
      m.box(fw, -fd, p.z, p.w - fw, fd, p.z + fw, pcol);
      m.box(fw, -fd, p.z + p.h - fw, p.w - fw, fd, p.z + p.h, pcol);
    }
    if (p.kind === 'door') {
      const hs = p.hs || 'L';
      const he = hs === 'L' ? 0 : p.w, // the hinge edge
        hd = hs === 'L' ? 1 : -1; // into the door from it
      const le = hs === 'L' ? p.w : 0; // the lock edge
      if (dt === 'hinge' || dt === 'frame') {
        const sw = wallS(p, hs);
        const nb = hs === 'L' ? p.nL : p.nR;
        for (const n of p.notches.filter(q => q.kind === 'петля')) {
          const zc = p.z + n.y;
          if (dt === 'frame') {
            m.tag('Петля карточная');
            const sb = sw ?? he - hd * 4;
            m.tube([he - hd * 2, 21, zc - 45], [he - hd * 2, 21, zc + 45], 6, met, 10);
            m.box(Math.min(he, he + hd * 26), 17.5, zc - 42, Math.max(he, he + hd * 26), 20, zc + 42, met);
            m.box(Math.min(sb, sb + hd * 2.5), -10, zc - 42, Math.max(sb, sb + hd * 2.5), 22, zc + 42, met);
          } else if (p.hOnWall && sw != null) {
            m.tag('Петля стена–стекло');
            if (!skinPut(m, 'glass.hingeW', (x, y, z) => [sw + hd * x, y, zc + z], null, met))
              g3HingeWall(m, he, hd, sw, zc, t, met);
          } else {
            m.tag('Петля стекло–стекло');
            g3HingeLeaf(m, he, hd, zc, t, met);
            m.tube([he - hd * 2, 0, zc - 43], [he - hd * 2, 0, zc + 43], 6.5, met, 12);
            if (nb && nb.kind === 'fix') {
              // the other leaf sits on the neighbour panel, at whatever angle it stands
              const mn = MB(g3Map(nb, 0));
              mn.tag('Петля стекло–стекло');
              g3HingeLeaf(mn, hs === 'L' ? nb.w : 0, hs === 'L' ? -1 : 1, zc, t, met);
              merge(mn);
            }
          }
        }
        if (c.seal && dt === 'hinge') {
          m.tag('Уплотнители');
          g3SealV(m, le, -hd, p.z, p.z + p.h, t, 3.4, SEAL, 0.55);
          g3SealV(m, he, hd, p.z, p.z + p.h, t, 1.6, SEAL, 0.5);
          const zb = Math.max(zf + 1, p.z - 9);
          m.box(0, -t / 2 - 1.4, zb, p.w, t / 2 + 1.4, p.z + 11, SEAL, 0.55);
          m.box(0, -t / 2 - 9, zb + 2, p.w, -t / 2 - 1.4, zb + 4.5, SEAL, 0.55);
        }
      } else if (dt === 'pivot') {
        m.tag('Ось маятниковая');
        const px = (p.notches.find(q => q.kind === 'ось') || { x: 60 }).x;
        for (const [z0, z1] of [
          [p.z - 3, p.z + 52],
          [p.z + p.h - 52, p.z + p.h + 3]
        ])
          m.rbox(-3, -t / 2 - 7, z0, 165, t / 2 + 7, z1, 2.5, met, 2);
        // the floor plate and pin, the top pin with its plate
        m.tube([px, 0, zf], [px, 0, p.z - 2], 7, met, 12);
        m.rbox(px - 60, -22, zf, px + 60, 22, zf + 3.5, 1.5, met, 2);
        const up = Math.min(ceil, p.z + p.h + 60);
        m.tube([px, 0, p.z + p.h + 2], [px, 0, up], 7, met, 12);
        if (ceil - (p.z + p.h) <= 60) m.rbox(px - 60, -22, up - 3.5, px + 60, 22, up, 1.5, met, 2);
        if (c.seal) {
          m.tag('Уплотнители');
          for (const [e_, d_] of [
            [0, 1],
            [p.w, -1]
          ])
            g3SealV(m, e_, d_, p.z + 55, p.z + p.h - 55, t, 2.2, '#3a3d40', 0.9);
        }
      } else if (dt === 'slide') {
        // the rail between the panes over the whole segment, holders on the fixed panes, rollers, stoppers, guide
        const rr = Math.max(7, Math.min(12.5, (G3_OFF - t) / 2 - 2));
        const ry = G3_OFF / 2;
        const rollers = p.holes.filter(q => q.kind === 'ролик');
        const zh = p.z + (rollers[0] ? rollers[0].y : p.h - 70);
        const rz = zh - 20 - rr;
        const s0 = -p.s0,
          s1 = p.segL - p.s0;
        m0.tag('Штанга-направляющая');
        m0.tube([s0, ry, rz], [s1, ry, rz], rr, met, 14);
        for (const s of [s0, s1])
          m0.tube([s + (s === s0 ? 0 : -5), ry, rz], [s + (s === s0 ? 5 : 0), ry, rz], 20, met, 16);
        for (const s of [s0 + 55, s1 - 55]) m0.tube([s - 9, ry, rz], [s + 9, ry, rz], rr + 5, shade(met, -8), 14);
        for (const q of R.panels.filter(q => q.seg === p.seg && q.kind === 'fix')) {
          const xs = q.w < 420 ? [q.w / 2] : [110, q.w - 110];
          for (const x of xs) {
            const s = q.s0 - p.s0 + x;
            m0.tag('Держатель штанги');
            m0.tube([s, -t / 2 - 5, rz], [s, -t / 2, rz], 14, met, 14);
            m0.tube([s, t / 2, rz], [s, t / 2 + 3, rz], 14, met, 14);
            m0.tube([s, t / 2 + 3, rz], [s, ry, rz], 8, met, 10);
          }
        }
        m0.tag('Ролик раздвижной двери');
        const dk = shade(met, -14);
        for (const h of rollers) {
          const s = h.x;
          m0.tube([s, ry - 6.5, zh], [s, ry + 6.5, zh], 20, met, 18);
          m0.tube([s, ry - 7.5, zh], [s, ry + 7.5, zh], 9, dk, 12);
          m0.tube([s, ry + 6.5, zh], [s, G3_OFF + t / 2 + 6, zh], 6, met, 10);
          m0.tube([s, G3_OFF + t / 2, zh], [s, G3_OFF + t / 2 + 6, zh], 15, met, 14);
          m0.tube([s, G3_OFF - t / 2 - 4, zh], [s, G3_OFF - t / 2, zh], 15, met, 14);
          // the anti-lift wheel under the rail
          m0.tube([s, ry - 5, rz - rr - 9], [s, ry + 5, rz - rr - 9], 8, dk, 12);
          m0.tube([s, ry + 5, rz - rr - 9], [s, G3_OFF - t / 2, rz - rr - 9], 4, met, 8);
        }
        const fx = R.panels.find(q => q.seg === p.seg && q.kind === 'fix');
        const gs = fx ? (Math.max(p.s0, fx.s0) + Math.min(p.s1, fx.s1)) / 2 - p.s0 : p.w / 2;
        m0.tag('Направляющая нижняя');
        const gt = Math.max(p.z + 18, zf + 22);
        m0.box(gs - 20, G3_OFF - t / 2 - 9, zf, gs + 20, G3_OFF - t / 2 - 2, gt, met);
        m0.box(gs - 20, G3_OFF + t / 2 + 2, zf, gs + 20, G3_OFF + t / 2 + 9, gt, met);
        if (p.z - zf > 3.5) m0.box(gs - 20, G3_OFF - t / 2 - 9, zf, gs + 20, G3_OFF + t / 2 + 9, zf + 3, met);
        if (c.seal) {
          m.tag('Уплотнители');
          const oe = fx && fx.s0 < p.s0 ? 0 : p.w;
          g3SealV(m, oe, oe ? -1 : 1, p.z, p.z + p.h, t, 1.5, SEAL, 0.55);
        }
      }
      // handle
      m.tag('Ручка');
      const hh = p.holes.filter(q => q.kind === 'ручка');
      const hz = hh.length ? hh.reduce((q, h) => q + p.z + h.y, 0) / hh.length : 0;
      if (hh.length && skinPut(m, 'glass.handle.' + c.handle, (x, y, z) => [hh[0].x + x, y, hz + z], 'Ручка', met)) {
        /* the user's own handle model */
      } else if (hh.length)
        g3Handle(
          m,
          hh[0].x,
          hh.map(q => p.z + q.y),
          t,
          met,
          c.handle
        );
      for (const n of p.notches.filter(q => q.kind === 'ручка'))
        g3Slot(m, n.side === 'R' ? p.w : 0, n.side === 'R' ? -1 : 1, p.z + n.y, t, met);
    } else {
      // fixed panel: connectors, the bar
      for (const h of p.holes) {
        const zc = p.z + h.y;
        if (h.kind === 'коннектор') {
          const sw = h.side ? wallS(p, h.side) : null;
          if (h.side && sw != null) {
            m.tag('Коннектор стена–стекло');
            const cd = h.side === 'L' ? 1 : -1;
            if (!skinPut(m, 'glass.clampW', (x, y, z) => [sw + cd * x, y, zc + z], null, met))
              g3ClampWall(m, h.x, cd, sw, zc, t, met);
          } else {
            m.tag('Коннектор стекло–стекло');
            g3ClampGlass(m, h.x, p.w, zc, t, met);
          }
        } else if (h.kind === 'штанга') {
          m.tag('Штанга стабилизирующая');
          g3Bar(m, p, h.x, zc, t, met, ceil);
        }
      }
      // joint strip between fixed panes
      if (c.fixG === 'pc') {
        m.tag('Профиль стыковочный');
        if (p.nR && p.nR.kind === 'fix') g3SealV(m, p.w, -1, p.z, p.z + p.h, t, 2.2, SEAL, 0.6);
        if (p.nL && p.nL.kind === 'fix') g3SealV(m, 0, 1, p.z, p.z + p.h, t, 2.2, SEAL, 0.6);
      }
      // bottom and top channels
      const PB = GL_PROF[c.fixB],
        PT = GL_PROF[c.fixT];
      if (PB) {
        m.tag(`Профиль ${PB.n} нижний`);
        const r = glassProfRun(p);
        g3Channel(
          m,
          r.s0,
          r.s1,
          c.fixB === 'emb' ? zf : zf + PB.h,
          1,
          PB,
          t,
          pcol,
          c.fixB === 'clampP',
          r.mL ? p.cL.k : 0,
          r.mR ? p.cR.k : 0
        );
      }
      if (PT) {
        m.tag(`Профиль ${PT.n} верхний`);
        const zt = p.z + p.h - PT.d + PT.h; // the back of the channel
        const r = glassProfRun(p);
        g3Channel(m, r.s0, r.s1, zt - PT.h, -1, PT, t, pcol, c.fixT === 'clampP', r.mL ? p.cL.k : 0, r.mR ? p.cR.k : 0);
      }
    }
    // the wall channel at the ends of the run
    const PW = GL_PROF[c.fixW];
    if (PW)
      for (const side of ['L', 'R']) {
        const sw = wallS(p, side);
        if (sw == null) continue;
        const dir = side === 'L' ? 1 : -1;
        m.tag(`Профиль ${PW.n} пристенный`);
        g3ChannelV(m, c.fixW === 'emb' ? sw - dir * PW.h : sw, dir, zf, p.z + p.h, PW, t, pcol, c.fixW === 'clampP');
      }
    // threshold
    if (c.thr === 'alu' || c.thr === 'glass' || c.thr === 'step') {
      m0.tag(GL_THR[c.thr]);
      // at a corner of the run the threshold goes to the vertex and is mitred like the profiles
      const tr = glassThrRun(p);
      const strip = (y0, y1, z0, z1, col, op) =>
        tr.kL || tr.kR
          ? g3Prism(
              m0,
              [
                [tr.s0 + y0 * tr.kL, y0],
                [tr.s1 - y0 * tr.kR, y0],
                [tr.s1 - y1 * tr.kR, y1],
                [tr.s0 + y1 * tr.kL, y1]
              ],
              z0,
              z1,
              col,
              op
            )
          : m0.box(tr.s0, y0, z0, tr.s1, y1, z1, col, op);
      if (c.thr === 'alu') {
        if (tr.kL || tr.kR) strip(-15, 15, zf, zf + 15, met);
        else m0.rbox(0, -15, zf, p.w, 15, zf + 15, 6, met, 3);
      } else if (c.thr === 'step') strip(-30, 30, zf, zf + 40, '#d9d6cf');
      else {
        strip(-t / 2, t / 2, zf + 4, zf + 50, G.col, Math.min(1, G.op + 0.15));
        strip(-t / 2 - 3, t / 2 + 3, zf, zf + 6, met);
      }
    }
    merge(m);
    if (m0 !== m) merge(m0);
  }
  // a post at a corner joint of the profile system
  if (c.sys === 'prof' && c.fixG === 'pc')
    for (let i = 1; i < nP - 1; i++) {
      const a = e.pts[i - 1],
        b = e.pts[i],
        d = e.pts[i + 1];
      const cr = Math.sin(Math.atan2(d.y - b.y, d.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
      if (Math.abs(cr) < 0.05) continue;
      const pn = R.panels.find(q => q.seg === i - 1 || q.seg === i);
      if (!pn) continue;
      mb.tag('Профиль угловой');
      mb.box(b.x - t / 2 - 3, b.y - t / 2 - 3, zf, b.x + t / 2 + 3, b.y + t / 2 + 3, pn.z + pn.h, pcol);
    }
  return meshGroup(mb.meshes(), { edges: false });
}

