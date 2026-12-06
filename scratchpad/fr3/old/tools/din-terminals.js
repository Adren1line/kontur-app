// Measures the wire windows (terminal openings) of the DIN-device models by geometry and writes them into model.json «ports».
// Where a window is: model.json «terminalSeeds» {t: [[x, y], …], b: […]} — a point inside the opening of every pole, left to right (item
// frame, mm; chosen from `--candidates`; only the choice of the opening is by eye, the numbers below are measured). The tool
// renders the face as a height field (a ray from outside, step 0.5 mm), finds the pits (closing over 16 mm − field ≥ 1.5 mm) and takes
// the pit that holds the seed: the shallowest level (1.5, 3, 5, 7 mm) at which it is a rectangle (3.5…14 mm, ≥ 80 % of its box). Result
// per window: centre on the face (item frame, mm), box (across x, along y), depth of the pit (median, 0.5…12 mm), entry direction.
// `--candidates` prints every rectangular pit of the faces (to choose seeds).
// Usage: node tools/din-terminals.js [--write] [--candidates] [<model id> …]   (docs/MODELS.md, «Клеммы аппаратов щита»)
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const DIN = path.join(__dirname, '..', 'models', 'src', 'electrical', 'din');
const STEP = 0.5,
  CLOSE = 8,
  MINPIT = 1.5;

/** Reads model.obj(.gz) into vertices in the item frame (units, axes and origin of model.json applied). */
function itemMesh(dir, J) {
  const f = path.join(dir, 'model.obj');
  const txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
  const k = { mm: 1, cm: 10, m: 1000, in: 25.4 }[J.units || 'mm'];
  const axf = (J.axes || ['x', 'y', 'z']).map(s => ({ i: 'xyz'.indexOf(s.replace('-', '')), s: s[0] === '-' ? -1 : 1 }));
  const org = J.origin || [0, 0, 0];
  const V = [],
    T = [];
  for (const l of txt.split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'v') {
      const p = [+a[1] * k, +a[2] * k, +a[3] * k];
      V.push(axf.map(q => (p[q.i] - org[q.i]) * q.s));
    } else if (a[0] === 'f') {
      const ix = a.slice(1).map(s => {
        const i = parseInt(s, 10);
        return i < 0 ? V.length + i : i - 1;
      });
      for (let q = 1; q + 1 < ix.length; q++) T.push([ix[0], ix[q], ix[q + 1]]);
    }
  }
  return { V, T };
}
/** Height field seen from outside: sign +1 — from the top (z max), −1 — from the bottom; depth below the extreme face, mm. */
function field(M, sign, lo, hi) {
  const nx = Math.ceil((hi[0] - lo[0]) / STEP) + 1,
    ny = Math.ceil((hi[1] - lo[1]) / STEP) + 1;
  const H = new Float32Array(nx * ny).fill(-1e9); // height seen from outside (z·sign)
  for (const t of M.T) {
    const p = t.map(i => [M.V[i][0], M.V[i][1], M.V[i][2] * sign]);
    const [a, b, c] = p;
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.min(a[0], b[0], c[0]),
      x1 = Math.max(a[0], b[0], c[0]),
      y0 = Math.min(a[1], b[1], c[1]),
      y1 = Math.max(a[1], b[1], c[1]);
    for (let iy = Math.max(0, Math.floor((y0 - lo[1]) / STEP)); iy <= Math.min(ny - 1, Math.ceil((y1 - lo[1]) / STEP)); iy++)
      for (let ix = Math.max(0, Math.floor((x0 - lo[0]) / STEP)); ix <= Math.min(nx - 1, Math.ceil((x1 - lo[0]) / STEP)); ix++) {
        const x = lo[0] + ix * STEP,
          y = lo[1] + iy * STEP;
        const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d,
          l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d,
          l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = l1 * a[2] + l2 * b[2] + l3 * c[2];
        if (z > H[iy * nx + ix]) H[iy * nx + ix] = z;
      }
  }
  return { H, nx, ny };
}
/** Separable max (dir 1) or min (dir −1) filter of half-size r cells. */
function filt(H, nx, ny, r, dir) {
  const pick = dir > 0 ? Math.max : Math.min;
  const A = new Float32Array(H.length),
    B = new Float32Array(H.length);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let v = H[y * nx + x];
      for (let k = Math.max(0, x - r); k <= Math.min(nx - 1, x + r); k++) v = pick(v, H[y * nx + k]);
      A[y * nx + x] = v;
    }
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let v = A[y * nx + x];
      for (let k = Math.max(0, y - r); k <= Math.min(ny - 1, y + r); k++) v = pick(v, A[k * nx + x]);
      B[y * nx + x] = v;
    }
  return B;
}
/** Connected components (4-neighbourhood) of the cells where pit(c) is true: [{ cells, x0, x1, y0, y1 }]. */
function blobs(nx, ny, pit) {
  const seen = new Uint8Array(nx * ny),
    out = [];
  for (let s = 0; s < nx * ny; s++) {
    if (seen[s] || !pit(s)) continue;
    const q = [s],
      cells = [];
    seen[s] = 1;
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = -1e9;
    while (q.length) {
      const c = q.pop();
      cells.push(c);
      const cx = c % nx,
        cy = (c - cx) / nx;
      x0 = Math.min(x0, cx);
      x1 = Math.max(x1, cx);
      y0 = Math.min(y0, cy);
      y1 = Math.max(y1, cy);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        const x = cx + dx,
          y = cy + dy;
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const n = y * nx + x;
        if (!seen[n] && pit(n)) {
          seen[n] = 1;
          q.push(n);
        }
      }
    }
    out.push({ cells, x0, x1, y0, y1 });
  }
  return out;
}
/**
 * Windows of one face: [{ x, y (centre), sx, sy (box), depth, fill }] sorted along x. A pit (closing − field ≥ 1.5 mm) is a window
 * when its box is 3.5…14 mm, it fills ≥ 80 % of the box and the rim round it is flat (≥ 70 % of the ring cells at the rim height,
 * so a notch at the edge of a step is not a window); a stepped pit that is not a rectangle gives its deeper rectangular cores
 * (levels 3, 5, 7 mm).
 */
function windows(M, sign, lo, hi) {
  const { H, nx, ny } = field(M, sign, lo, hi);
  for (let i = 0; i < H.length; i++) if (H[i] < -1e8) H[i] = -1000;
  const r = Math.round(CLOSE / STEP);
  const C = filt(filt(H, nx, ny, r, 1), nx, ny, r, -1); // closing: pits narrower than 2·CLOSE are filled
  const zext = sign > 0 ? hi[2] : -lo[2];
  const out = [];
  const isRect = b => {
    const sx = (b.x1 - b.x0 + 1) * STEP,
      sy = (b.y1 - b.y0 + 1) * STEP;
    return sx >= 3.5 && sy >= 3.5 && sx <= 14 && sy <= 14 && b.cells.length / ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1)) >= 0.8;
  };
  const flatRim = b => {
    const rim = C[b.cells[0]];
    let n = 0,
      ok = 0;
    for (let y = b.y0 - 4; y <= b.y1 + 4; y++)
      for (let x = b.x0 - 4; x <= b.x1 + 4; x++) {
        if (x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1) continue;
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        n++;
        if (Math.abs(H[y * nx + x] - rim) < 0.4) ok++;
      }
    return n && ok / n >= 0.7;
  };
  const take = b => {
    const ds = b.cells.map(c => C[c] - H[c]).sort((p, q) => p - q);
    out.push({
      x: r2(lo[0] + ((b.x0 + b.x1) / 2) * STEP),
      y: r2(lo[1] + ((b.y0 + b.y1) / 2) * STEP),
      sx: r2((b.x1 - b.x0 + 1) * STEP),
      sy: r2((b.y1 - b.y0 + 1) * STEP),
      depth: r2(Math.min(12, Math.max(0.5, ds[ds.length >> 1]))),
      fill: r2(b.cells.length / ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1)))
    });
  };
  for (const b of blobs(nx, ny, c => C[c] - H[c] >= MINPIT && H[c] > -500)) {
    if (zext - C[b.cells[0]] > 10 || b.cells.length < 8 || !flatRim(b)) continue;
    if (isRect(b)) {
      take(b);
      continue;
    }
    const inside = new Set(b.cells);
    for (const thr of [3, 5, 7]) {
      const sub = blobs(nx, ny, c => inside.has(c) && C[c] - H[c] >= thr).filter(isRect);
      if (sub.length) {
        sub.forEach(take);
        break;
      }
    }
  }
  return out.sort((a, b) => a.x - b.x || a.y - b.y);
}
const r2 = x => Math.round(x * 100) / 100;

/**
 * The windows that hold the seeds [[x, y], …] of a face: [{ x, y, sx, sy, depth, fill }] in the order of the seeds. A seed that is in
 * no rectangular pit is an error (the seed is wrong or the model has no such window).
 */
function seeded(M, sign, lo, hi, seeds) {
  const { H, nx, ny } = field(M, sign, lo, hi);
  for (let i = 0; i < H.length; i++) if (H[i] < -1e8) H[i] = -1000;
  const r = Math.round(CLOSE / STEP);
  const C = filt(filt(H, nx, ny, r, 1), nx, ny, r, -1);
  const levels = [1.5, 3, 5, 7].map(thr => blobs(nx, ny, c => C[c] - H[c] >= thr && H[c] > -500));
  return seeds.map(([sx0, sy0]) => {
    const cx = Math.round((sx0 - lo[0]) / STEP),
      cy = Math.round((sy0 - lo[1]) / STEP);
    for (const L of levels) {
      const b = L.find(q => cx >= q.x0 && cx <= q.x1 && cy >= q.y0 && cy <= q.y1 && q.cells.includes(cy * nx + cx));
      const sx = b && (b.x1 - b.x0 + 1) * STEP,
        sy = b && (b.y1 - b.y0 + 1) * STEP;
      if (!b || sx < 3.5 || sy < 3.5 || sx > 14 || sy > 14 || b.cells.length / ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1)) < 0.8)
        continue;
      const ds = b.cells.map(c => C[c] - H[c]).sort((p, q) => p - q);
      return {
        x: r2(lo[0] + ((b.x0 + b.x1) / 2) * STEP),
        y: r2(lo[1] + ((b.y0 + b.y1) / 2) * STEP),
        sx: r2(sx),
        sy: r2(sy),
        depth: r2(Math.min(12, Math.max(0.5, ds[ds.length >> 1]))),
        fill: r2(b.cells.length / ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1)))
      };
    }
    throw new Error(`seed ${sx0},${sy0} (sign ${sign}) is in no rectangular pit`);
  });
}
/** Measures a model dir: { top: [...], bot: [...] } in the item frame, mm. */
function measure(dir, cand) {
  const J = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
  const M = itemMesh(dir, J);
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const p of M.V)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k]);
      hi[k] = Math.max(hi[k], p[k]);
    }
  const sd = cand ? null : J.terminalSeeds;
  return {
    J,
    top: sd ? seeded(M, 1, lo, hi, sd.t) : windows(M, 1, lo, hi),
    bot: sd ? seeded(M, -1, lo, hi, sd.b) : windows(M, -1, lo, hi),
    lo,
    hi
  };
}
/**
 * The «ports» of the terminals from the measured windows: top ones `t0…`, bottom ones `b0…` (left to right); p — centre of the
 * window on the face (file frame is NOT used: the baker converts file → item, so the point is converted back here), dir — the
 * entry direction (the wire goes into the body: −dir of the face normal), size — the window box across x / along y, depth — pit.
 */
function toPorts(J, R) {
  const axf = (J.axes || ['x', 'y', 'z']).map(s => ({ i: 'xyz'.indexOf(s.replace('-', '')), s: s[0] === '-' ? -1 : 1 }));
  const org = J.origin || [0, 0, 0];
  const back = p => {
    const f = [0, 0, 0];
    axf.forEach((a, k) => (f[a.i] = p[k] / a.s + org[a.i]));
    return f.map(r2);
  };
  const dirB = d => {
    const f = [0, 0, 0];
    axf.forEach((a, k) => (f[a.i] = d[k] / a.s));
    return f;
  };
  const out = [];
  for (const [side, list, z, dz] of [
    ['t', R.top, R.hi[2], -1],
    ['b', R.bot, R.lo[2], 1]
  ])
    list.forEach((w, i) =>
      out.push({
        id: side + i,
        s: 'terminal',
        d: 0,
        p: back([w.x, w.y, z]),
        dir: dirB([0, 0, dz]),
        align: false,
        mirrorX: false,
        n: `клемма ${side === 't' ? 'верхняя' : 'нижняя'} ${i + 1}: окно ${w.sx}×${w.sy} мм, глубина ${w.depth} мм`,
        size: [w.sx, w.sy],
        depth: w.depth,
        pole: i
      })
    );
  return out;
}
module.exports = { measure, toPorts, DIN, _itemMesh: itemMesh, _field: field };
if (require.main === module) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const ids = args.filter(a => !a.startsWith('--'));
  for (const id of fs.readdirSync(DIN).sort()) {
    if (ids.length && !ids.includes(id)) continue;
    const dir = path.join(DIN, id);
    const R0 = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
    if (!(R0.meta || {}).poles || (!R0.terminalSeeds && !args.includes('--candidates'))) continue;
    const R = measure(dir, args.includes('--candidates'));
    console.log(id, 'poles', R.J.meta.poles, 'bbox', R.lo.map(r2).join(','), '…', R.hi.map(r2).join(','));
    for (const [n, l] of [
      ['top', R.top],
      ['bot', R.bot]
    ])
      for (const w of l) console.log('  ', n, JSON.stringify(w));
    if (write) {
      const J = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
      J.ports = (J.ports || []).filter(p => p.s !== 'terminal').concat(toPorts(R.J, R));
      fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(J, null, 2) + '\n');
    }
  }
}
