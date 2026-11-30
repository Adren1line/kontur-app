import { jbEntries, jbFrame } from './junction-boxes.js';
import { MB, ribSweep } from '../../core/mesh.js';

/**
 * blocks/electrical/wire-parts
 *
 * Shaped parts of the hidden wiring in 3D:
 * - corrugated PVC conduit (smooth from afar, ribbed near the camera);
 * - fixing of the conduit on the slab: a dowel clamp for a single conduit, a comb holder for a pack of conduits
 *   lying side by side (one holder across the whole pack), step 400 on the ceiling / 600 on the floor;
 * - wall backbox Ø68 with the flange, the screw ears and the knock-out the conduit comes in through;
 * - ceiling backbox for a luminaire (chandelier, pendant, surface light): a box in the ceiling, open downwards;
 * - junction box: 100×100×50 with the lid on four screws and membrane entries on the sides — on the wall (flush,
 *   the lid in the plane of the finish) or on the slab above the ceiling (the lid looks down).
 * Parts are built in plan coordinates (x, y, z), sizes in mm.
 */



const BOXC = '#4a7ac8',
  JBC = '#c9ccc8',
  JBL = '#dcdedb',
  SCR = '#9aa1a9',
  CLC = '#3d4248';

/** A box in a local frame: at(a, b, d) maps local to plan coordinates. */
function lbox(mb, at, a0, a1, b0, b1, d0, d1, col, op) {
  const v = [
    at(a0, b0, d0),
    at(a1, b0, d0),
    at(a1, b1, d0),
    at(a0, b1, d0),
    at(a0, b0, d1),
    at(a1, b0, d1),
    at(a1, b1, d1),
    at(a0, b1, d1)
  ];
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
/** Grey of a PVC corrugated conduit. */
export const GOF_COL = '#c4c7c9';
/**
 * The conduit along a 3D path: a smooth core always (the stand-in from afar), the ribs — in pieces of about a metre,
 * built only when the camera comes close (see lazyPart in view3d/scene.js). Returns the pieces: {pts, c, r}.
 */
export function conduit(mb, pts, gof, col = GOF_COL) {
  const r = gof / 2;
  mb.sweep(pts, r * 0.9, col, 12);
  const out = [];
  let cur = [pts[0]],
    acc = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    let a = pts[i];
    const b = pts[i + 1];
    let L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    while (acc + L > 1000) {
      const t = (1000 - acc) / L;
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      cur.push(q);
      out.push(cur);
      cur = [q];
      L -= 1000 - acc;
      a = q;
      acc = 0;
    }
    acc += L;
    cur.push(b);
  }
  if (cur.length > 1) out.push(cur);
  return out.map(P => {
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity;
    for (const p of P) {
      x0 = Math.min(x0, p[0]);
      y0 = Math.min(y0, p[1]);
      z0 = Math.min(z0, p[2]);
      x1 = Math.max(x1, p[0]);
      y1 = Math.max(y1, p[1]);
      z1 = Math.max(z1, p[2]);
    }
    return {
      pts: P,
      c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + r
    };
  });
}
/** Positions of the ribs of one piece (smooth rounded corrugation, pitch about a third of the diameter). */
export function conduitRibs(piece, gof, col = GOF_COL) {
  const r = gof / 2;
  const mb = MB();
  ribSweep(mb, piece.pts, r, r * 0.16, Math.max(4.5, gof * 0.28), col, 16, 4);
  const m = mb.meshes()[0];
  return m ? m.pos : null;
}
/** Moves the end of a path back along its last piece by len (the conduit stops at the wall of a box). */
export function trimEnd(pts, atStart, len) {
  const P = pts.slice();
  const i = atStart ? 0 : P.length - 1,
    j = atStart ? 1 : P.length - 2;
  if (j < 0 || j >= P.length) return P;
  const a = P[i],
    b = P[j];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (L < 1e-6) return P;
  const t = Math.min(len, L - 1) / L;
  P[i] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return P;
}
/**
 * A clamp at point c on a horizontal conduit along u; up: +1 — the conduit hangs under the slab (the base is above),
 * -1 — it lies on the slab (the base is below).
 */
export function dowelClamp(mb, c, u, r, up) {
  const n = [-u[1], u[0]];
  const zb = c[2] + up * (r + 1.5);
  mb.tag('Дюбель-хомут');
  mb.tube([c[0] - u[0] * 6, c[1] - u[1] * 6, c[2]], [c[0] + u[0] * 6, c[1] + u[1] * 6, c[2]], r + 1.6, CLC, 12);
  mb.obox(
    [c[0] - n[0] * (r + 9), c[1] - n[1] * (r + 9), zb],
    [c[0] + n[0] * (r + 9), c[1] + n[1] * (r + 9), zb],
    12,
    3,
    CLC
  );
  mb.lod('n');
  // the dowel head and the ridges of the clamp
  const h = [c[0] + n[0] * (r + 5), c[1] + n[1] * (r + 5)];
  mb.tube([h[0], h[1], zb - up * 1.5], [h[0], h[1], zb - up * 4], 3.2, SCR, 10);
  for (const s of [-1, 1])
    mb.tube(
      [c[0] + u[0] * s * 6, c[1] + u[1] * s * 6, c[2]],
      [c[0] + u[0] * s * 7, c[1] + u[1] * s * 7, c[2]],
      r + 2.2,
      CLC,
      12
    );
  mb.lod('');
}
/** A comb holder across a pack of conduits: lanes — offsets along n from c, r — the largest conduit radius. */
export function combHolder(mb, c, u, lanes, r, up) {
  const n = [-u[1], u[0]];
  const o0 = Math.min(...lanes) - r - 10,
    o1 = Math.max(...lanes) + r + 10;
  const zb = c[2] + up * (r + 2);
  mb.tag('Держатель пакета гофр (гребёнка)');
  mb.obox([c[0] + n[0] * o0, c[1] + n[1] * o0, zb], [c[0] + n[0] * o1, c[1] + n[1] * o1, zb], 16, 4, CLC);
  for (const o of lanes) {
    const q = [c[0] + n[0] * o, c[1] + n[1] * o, c[2]];
    mb.tube([q[0] - u[0] * 7, q[1] - u[1] * 7, q[2]], [q[0] + u[0] * 7, q[1] + u[1] * 7, q[2]], r + 1.8, CLC, 12);
  }
  mb.lod('n');
  for (const o of [o0 + 5, o1 - 5]) {
    const q = [c[0] + n[0] * o, c[1] + n[1] * o];
    mb.tube([q[0], q[1], zb - up * 2], [q[0], q[1], zb - up * 5], 3.2, SCR, 10);
  }
  mb.lod('');
}
/**
 * Wall backbox Ø68 at the device point p (on the finish), f — the direction into the room, s — along the wall;
 * fromUp — the conduit comes from above (else from below).
 */
export function wallBackbox(mb, p, z, f, fromUp) {
  const s = [f[1], -f[0]];
  const at = (d, ds = 0, dz = 0) => [p.x - f[0] * d + s[0] * ds, p.y - f[1] * d + s[1] * ds, z + dz];
  mb.tag('Подрозетник Ø68');
  mb.tube(at(2), at(47), 33, BOXC, 24);
  mb.tube(at(1), at(3), 36.5, BOXC, 24);
  mb.lod('n');
  for (const k of [-1, 1]) {
    mb.obox(at(2.2, k * 33), at(2.2, k * 40), 1.6, 10, BOXC);
    mb.tube(at(2), at(4), 2.4, SCR, 8);
  }
  // the knock-out of the conduit entry
  mb.tube(at(26, 0, fromUp ? 31 : -31), at(26, 0, fromUp ? 38 : -38), 11, BOXC, 14);
  mb.lod('');
}
/** Ceiling backbox for a luminaire: open downwards, the rim at the finished ceiling zc. */
export function ceilBackbox(mb, p, zc) {
  mb.tag('Подрозетник потолочный (под светильник)');
  mb.cyl(p.x, p.y, zc, zc + 45, 33, BOXC, 24);
  mb.cyl(p.x, p.y, zc - 1.5, zc + 0.5, 37, BOXC, 24);
  mb.lod('n');
  for (const k of [-1, 1]) mb.cyl(p.x + k * 37, p.y, zc - 1.5, zc + 0.5, 5, BOXC, 10);
  mb.cyl(p.x, p.y, zc + 45, zc + 52, 11, BOXC, 14);
  mb.lod('');
}
/** Core colours: L — brown, N — blue, PE — yellow-green; three-phase L1 L2 L3 N PE. */
const CORE3 = ['#7a4a24', '#2b62c4', '#b9c22e'],
  CORE2 = ['#7a4a24', '#2b62c4'],
  CORE5 = ['#7a4a24', '#1e1f22', '#8c9095', '#2b62c4', '#b9c22e'];
const coreCols = n => (n >= 5 ? CORE5 : n === 2 ? CORE2 : CORE3).slice(0, Math.max(2, Math.min(5, n)));
/**
 * A junction box of the series with what is inside: the body, a see-through lid on four screws, membrane entries on
 * the sides (as many as the series has), the cables coming in and their cores going to the clamps — one clamp per core
 * for each group (the incoming cable and the outgoing ones joined to it).
 */
export function drawJunctionBox(mb, box) {
  const F = jbFrame(box),
    { at, A, B, H } = F;
  const ser = box.series;
  mb.tag(`Коробка распаячная ${ser.n}`);
  if (ser.round) {
    // a round flush box: a cup with ribs, the lid on two screws
    const R = A;
    mb.sweep([at(0, 0, -H), at(0, 0, -H + 2)], R - 1, JBC, 36);
    mb.sweep([at(0, 0, -H), at(0, 0, -1)], [R - 1.5, R], JBC, 36, 1, false);
    mb.tag('Крышка коробки');
    mb.sweep([at(0, 0, -1), at(0, 0, 2)], [R + 6, R + 5], JBL, 36, 0.3);
    mb.lod('n');
    for (const a of [-1, 1]) {
      mb.tube(at(a * (R - 9), 0, -H + 2), at(a * (R - 9), 0, 2), 3.2, JBC, 10);
      mb.tube(at(a * (R - 9), 0, 2), at(a * (R - 9), 0, 3.5), 3.4, SCR, 10);
    }
    mb.lod('');
  } else {
    // body: the bottom and four walls (open to the lid, so the joints show through it)
    lbox(mb, at, -A, A, -B, B, -H, -H + 2, JBC);
    lbox(mb, at, -A, A, -B, -B + 2, -H, -1, JBC);
    lbox(mb, at, -A, A, B - 2, B, -H, -1, JBC);
    lbox(mb, at, -A, -A + 2, -B + 2, B - 2, -H, -1, JBC);
    lbox(mb, at, A - 2, A, -B + 2, B - 2, -H, -1, JBC);
    mb.tag('Крышка коробки');
    const fl = ser.lugs ? 7 : 2;
    lbox(mb, at, -A - fl, A + fl, -B - fl, B + fl, -1, 2, JBL, 0.3);
    mb.lod('n');
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ]) {
      const x = a * (A - 5),
        y = b * (B - 5);
      mb.tube(at(x, y, -H + 2), at(x, y, 2), 3, JBC, 10);
      mb.tube(at(x, y, 2), at(x, y, 3.5), 3.4, SCR, 10);
    }
    if (ser.lugs) {
      // the clamping lugs behind the plasterboard and their screws
      mb.tag('Прижимные лапки');
      for (const a of [-1, 1]) {
        lbox(mb, at, a * A - 2, a * A + a * 12, -14, 14, -16, -13, '#5d646c');
        mb.tube(at(a * (A + 5), 0, 2), at(a * (A + 5), 0, -16), 1.8, SCR, 8);
      }
    }
    mb.lod('');
  }
  const { slots, of } = jbEntries(box, F);
  const d0 = F.d0;
  // membrane entries (all of the series; a used one has the cable in it)
  mb.tag('Мембранные вводы');
  for (const z of slots) {
    if (F.flush) {
      mb.lod('n');
      lbox(mb, at, z.a - 6, z.a + 6, z.b - 6, z.b + 6, d0 - 6, d0 + 6, '#8d9399', 1);
      mb.lod('');
      continue;
    }
    const o = at(z.a, z.b, d0),
      q = at(z.a + z.sa * 9, z.b + z.sb * 9, d0);
    mb.sweep([o, q], [12, z.used ? 7 : 5], '#8d9399', 12);
  }
  // inside: the clamps (a row per group, a clamp per core) and the cores to them
  const G = box.groups;
  if (!G.length) return;
  mb.tag('Соединения: клеммы и жилы');
  mb.lod('n');
  const nc = Math.max(...G.map(g => Math.min(5, g.inp.cores)));
  const rowH = Math.min(22, (2 * B - 16) / G.length);
  const colW = Math.min(16, (2 * A - 16) / nc);
  G.forEach((g, gi) => {
    const members = [g.inp, ...g.outs];
    const ports = Math.min(5, members.length);
    const bc = (gi - (G.length - 1) / 2) * rowH;
    const cols = coreCols(g.inp.cores);
    cols.forEach((col, k) => {
      const ac = (k - (cols.length - 1) / 2) * colW;
      const zc0 = -H + 3,
        zc1 = -H + 12;
      const L = ports * 3.1;
      // the clamp: a clear body, the orange levers on top
      lbox(mb, at, ac - 4, ac + 4, bc - L, bc + L, zc0, zc1, '#eceee9');
      for (let j = 0; j < ports; j++) {
        const bj = bc - L + 3.1 + j * 6.2;
        lbox(mb, at, ac - 3.6, ac + 2, bj - 2.4, bj + 2.4, zc1, zc1 + 2.2, j === 0 ? '#e3871c' : '#f39a1e');
      }
      members.forEach((x, j) => {
        const E = of.get(x);
        if (!E) return;
        const bj = bc - L + 3.1 + Math.min(j, ports - 1) * 6.2;
        // from the entry: inward, then down to the port of the clamp
        const inA = E.a - E.sa * 14,
          inB = E.b - E.sb * 14;
        const sp = (k - (cols.length - 1) / 2) * 2.6;
        const p0 = at(inA + (E.sb ? sp : 0), inB + (E.sa ? sp : 0), d0),
          p1 = at((inA + ac) / 2, (inB + bj) / 2, (d0 + zc1) / 2),
          p2 = at(ac + 4, bj, (zc0 + zc1) / 2);
        mb.sweep([p0, p1, p2], 1.15, j === 0 ? col : col, 8);
      });
    });
    // the cable sheaths inside the entries
    for (const x of members) {
      const E = of.get(x);
      if (!E) continue;
      mb.tube(
        at(E.a + E.sa * 4, E.b + E.sb * 4, d0),
        at(E.a - E.sa * 14, E.b - E.sb * 14, d0),
        x === g.inp ? 4.6 : 4.2,
        x === g.inp ? '#3b3f45' : '#55595f',
        10
      );
    }
  });
  mb.lod('');
}

