/**
 * blocks/finishes/layout-cut
 *
 * Cutting of tiles (wall tiles, floor tiles and porcelain, planks) for a layout: which tile each cut piece comes
 * from, where in that tile it lies, and what goes to waste.
 *
 * Input — the pieces of a layout in the frame of their own tile (`loc`: polygon in [0..W]×[0..H]), the tile size,
 * the saw kerf and the mode:
 * - 'factory' — a cut piece keeps the factory edges it shows to the joints: it is taken from the tile in its own
 *   place (or turned 180°, for a square tile also 90°); two pieces share a tile only when they come from its
 *   opposite parts and do not overlap with the kerf between them;
 * - 'reuse' — the master can finish the cut edges: any offcut big enough is used (guillotine packing with the
 *   kerf on every cut edge, the piece may be shifted and turned 180°, a square tile also 90°).
 * Output — the cut tiles (sheets) with the pieces placed in them, the leftovers that go to waste, the waste area.
 */
const lcBox = q => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of q) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
};
const lcArea = q => {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const p = q[i],
      r = q[(i + 1) % q.length];
    a += p[0] * r[1] - r[0] * p[1];
  }
  return Math.abs(a) / 2;
};
/** Convex hull, CCW. */
function lcHull(P_) {
  const p = P_.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [],
    up = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** True when two convex polygons are at least `gap` apart (separating axis test). */
function lcApart(A, B, gap) {
  for (const P_ of [A, B])
    for (let i = 0; i < P_.length; i++) {
      const a = P_[i],
        b = P_[(i + 1) % P_.length];
      let nx = b[1] - a[1],
        ny = a[0] - b[0];
      const l = Math.hypot(nx, ny);
      if (l < 1e-9) continue;
      nx /= l;
      ny /= l;
      let a0 = Infinity,
        a1 = -Infinity,
        b0 = Infinity,
        b1 = -Infinity;
      for (const [x, y] of A) {
        const d = x * nx + y * ny;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const [x, y] of B) {
        const d = x * nx + y * ny;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (b0 - a1 >= gap - 1e-6 || a0 - b1 >= gap - 1e-6) return true;
    }
  return false;
}
/** The local polygon turned in the tile: 0 / 90 / 180 / 270°. */
function lcTurn(q, rot, W, H) {
  if (rot === 180) return q.map(([x, y]) => [W - x, H - y]);
  if (rot === 90) return q.map(([x, y]) => [H - y, x]);
  if (rot === 270) return q.map(([x, y]) => [y, W - x]);
  return q;
}

/**
 * Cuts the pieces. pieces: [{ loc: [[u, v]], full, A }] (A — area, mm²). opt: { W, H, kerf, mode, minUse, square }.
 * Returns { sheets: [{ n, items: [{ piece, poly }], waste: [[u, v]][] (leftover rectangles), wasteA }],
 *           full, cutTiles, total, net, usedA, wasteA, wasteP } and sets piece.no / piece.sheet / piece.rot.
 */
export function cutLayout(pieces, opt) {
  const W = +opt.W,
    H = +opt.H,
    k = Math.max(0, +opt.kerf || 0),
    sq = Math.abs(W - H) < 0.5;
  const rots = sq ? [0, 180, 90, 270] : [0, 180];
  const full = pieces.filter(p => p.full);
  const cuts = pieces.filter(p => !p.full && p.loc && p.loc.length >= 3);
  // numbering: top-down, left to right in the layout (by the stored order key `ord` when given)
  cuts.forEach((p, i) => (p.no = i + 1));
  const sheets = [];
  if (opt.mode === 'reuse' && !opt.shaped) {
    // guillotine packing of the bounding boxes, largest first
    const free = [];
    // parts of one tile (cut by a slope line or an opening) stay together in it; the rest of the tile is offcut
    const byOrig = new Map();
    for (const p of cuts) if (p.orig != null) (byOrig.get(p.orig) || byOrig.set(p.orig, []).get(p.orig)).push(p);
    const grouped = new Set();
    for (const g of byOrig.values()) {
      if (g.length < 2 || !opt.siblings) continue;
      const sh = { n: sheets.length + 1, items: [], free: [] };
      sheets.push(sh);
      let ux0 = Infinity,
        uy0 = Infinity,
        ux1 = -Infinity,
        uy1 = -Infinity;
      for (const p of g) {
        const B = lcBox(p.loc);
        ux0 = Math.min(ux0, B.x0);
        uy0 = Math.min(uy0, B.y0);
        ux1 = Math.max(ux1, B.x1);
        uy1 = Math.max(uy1, B.y1);
        sh.items.push({ piece: p, poly: p.loc, rot: 0 });
        p.sheet = sh.n;
        p.rot = 0;
        grouped.add(p);
      }
      const bx0 = ux0 - (ux0 > 0.5 ? k : 0),
        bx1 = ux1 + (ux1 < W - 0.5 ? k : 0),
        by0 = uy0 - (uy0 > 0.5 ? k : 0),
        by1 = uy1 + (uy1 < H - 0.5 ? k : 0);
      for (const r of [
        { x: 0, y: 0, w: bx0, h: H },
        { x: bx1, y: 0, w: W - bx1, h: H },
        { x: bx0, y: 0, w: bx1 - bx0, h: by0 },
        { x: bx0, y: by1, w: bx1 - bx0, h: H - by1 }
      ])
        if (r.w > 1 && r.h > 1) free.push({ ...r, sh });
    }
    for (const p of cuts.filter(q => !grouped.has(q)).sort((a, b) => lcArea(b.loc) - lcArea(a.loc))) {
      const B0 = lcBox(p.loc);
      let best = null;
      for (const f of free) {
        for (const rot of rots) {
          const tq = lcTurn(p.loc, rot, W, H),
            B = lcBox(tq);
          // the kerf is needed on the edges cut inside the leftover
          const nw = B.w + (B.w < f.w - 0.5 ? k : 0),
            nh = B.h + (B.h < f.h - 0.5 ? k : 0);
          if (nw <= f.w + 0.01 && nh <= f.h + 0.01) {
            const s = f.w * f.h;
            if (!best || s < best.s) best = { f, rot, B, s, nw, nh };
          }
        }
      }
      if (!best) {
        const sh = { n: sheets.length + 1, items: [], free: [] };
        sheets.push(sh);
        const f = { x: 0, y: 0, w: W, h: H, sh };
        // a new tile: the piece keeps its own place when it touches the tile edges (fewer cuts)
        const B = lcBox(p.loc);
        best = { f, rot: 0, B, nw: B.w + (B.w < W - 0.5 ? k : 0), nh: B.h + (B.h < H - 0.5 ? k : 0), keep: B0 };
        free.push(f);
      }
      const { f, rot, B, nw, nh } = best;
      free.splice(free.indexOf(f), 1);
      const sh = f.sh;
      let dx, dy;
      if (best.keep) {
        // the piece stays where it is in the tile; the rest of the tile is split into leftovers around it
        dx = 0;
        dy = 0;
        const bx0 = B.x0 - (B.x0 > 0.5 ? k : 0),
          bx1 = B.x1 + (B.x1 < W - 0.5 ? k : 0),
          by0 = B.y0 - (B.y0 > 0.5 ? k : 0),
          by1 = B.y1 + (B.y1 < H - 0.5 ? k : 0);
        const rest = [
          { x: 0, y: 0, w: bx0, h: H },
          { x: bx1, y: 0, w: W - bx1, h: H },
          { x: bx0, y: 0, w: bx1 - bx0, h: by0 },
          { x: bx0, y: by1, w: bx1 - bx0, h: H - by1 }
        ];
        for (const r of rest) if (r.w > 1 && r.h > 1) free.push({ ...r, sh });
      } else {
        dx = f.x - B.x0;
        dy = f.y - B.y0;
        const rw = f.w - nw,
          rh = f.h - nh;
        if (rw * f.h >= f.w * rh) {
          if (rw > 1) free.push({ x: f.x + nw, y: f.y, w: rw, h: f.h, sh });
          if (rh > 1) free.push({ x: f.x, y: f.y + nh, w: nw, h: rh, sh });
        } else {
          if (rw > 1) free.push({ x: f.x + nw, y: f.y, w: rw, h: nh, sh });
          if (rh > 1) free.push({ x: f.x, y: f.y + nh, w: f.w, h: rh, sh });
        }
      }
      const poly = lcTurn(p.loc, rot, W, H).map(([x, y]) => [x + dx, y + dy]);
      sh.items.push({ piece: p, poly, rot, moved: !best.keep });
      p.sheet = sh.n;
      p.rot = rot;
    }
    for (const f of free) f.sh.free.push(f);
  } else {
    // factory edges: the piece in its own place (or turned), never shifted. Parts of one tile (cut by an opening
    // or a slope line) are taken from that tile together, before the rest
    const byOrig = new Map();
    for (const p of cuts) if (p.orig != null) (byOrig.get(p.orig) || byOrig.set(p.orig, []).get(p.orig)).push(p);
    const done = new Set();
    for (const g of byOrig.values()) {
      if (g.length < 2) continue;
      const sh = { n: sheets.length + 1, items: [], free: [] };
      sheets.push(sh);
      for (const p of g) {
        sh.items.push({ piece: p, poly: p.loc, rot: 0 });
        p.sheet = sh.n;
        p.rot = 0;
        done.add(p);
      }
    }
    for (const p of cuts.filter(q => !done.has(q)).sort((a, b) => lcArea(b.loc) - lcArea(a.loc))) {
      let placed = false;
      for (const sh of sheets) {
        for (const rot of rots) {
          const q = lcHull(lcTurn(p.loc, rot, W, H));
          // parts of one tile in their own places (a tile cut by a slope line or an opening) always go together
          const sib = it => p.orig != null && it.piece.orig === p.orig && it.rot === rot;
          if (sh.items.every(it => sib(it) || lcApart(lcHull(it.poly), q, k))) {
            sh.items.push({ piece: p, poly: lcTurn(p.loc, rot, W, H), rot });
            p.sheet = sh.n;
            p.rot = rot;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
      if (!placed) {
        const sh = { n: sheets.length + 1, items: [{ piece: p, poly: p.loc, rot: 0 }], free: [] };
        sheets.push(sh);
        p.sheet = sh.n;
        p.rot = 0;
      }
    }
  }
  const tileA = opt.tileA || W * H;
  let net = 0,
    wasteA = 0,
    cutNet = 0;
  for (const p of pieces) net += p.A != null ? p.A : lcArea(p.loc || []);
  for (const sh of sheets) {
    const used = sh.items.reduce((a, it) => a + (it.piece.A != null ? it.piece.A : lcArea(it.poly)), 0);
    cutNet += used;
    sh.usedA = used;
    sh.wasteA = Math.max(0, tileA - used);
    wasteA += sh.wasteA;
  }
  const total = full.length + sheets.length;
  const usedA = total * tileA;
  return {
    sheets,
    full: full.length,
    cutN: cuts.length,
    cutTiles: sheets.length,
    total,
    net,
    cutNet,
    usedA,
    wasteA,
    wasteP: usedA > 0 ? wasteA / usedA : 0,
    mode: opt.mode === 'reuse' && !opt.shaped ? 'reuse' : 'factory'
  };
}

