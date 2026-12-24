// Finds the DIN-rail seat of the DIN-device models by geometry and writes it into model.json «meta.rail».
// A modular device has on its rear a groove for the 35 mm rail: the rear plane of the item frame is y = 0 (rear-most surface, rear feet),
// the groove is a recess between the hooks (the top hook and the bottom latch). The tool casts rays along y from behind at several x
// across the device (z step 0.1 mm near the edges, found by bisection), takes the zone around z = 0 where the rear-most surface is
// deeper than 2 mm than the rear plane: its middle is the axis of the rail (`z`), its floor is the support plane (`y`: the plane the
// flange faces of the rail touch), its width must be near 35 mm. Result: meta.rail = { z, y, w, h } (item frame, mm; w — width of the
// groove, h — depth of the groove, 0 outer-rear plane − y). Models without a groove across z (the bar models: the rail is along their
// z) get `meta.rail = { z, y, axis: 'z', x, w }` from the groove across x. Usage: node tools/din-rail.js [--write] [<model id> …]
// (docs/MODELS.md, «Рейка и аппараты (пачка dr1)»).
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const DIN = path.join(__dirname, '..', 'models', 'src', 'electrical', 'din');

/** Reads model.obj(.gz) into triangles in the item frame (units, axes and origin of model.json applied). */
function itemMesh(dir, J) {
  const f = path.join(dir, 'model.obj');
  const txt = fs.existsSync(f)
    ? fs.readFileSync(f, 'utf8')
    : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
  const k = { mm: 1, cm: 10, m: 1000, in: 25.4 }[J.units || 'mm'];
  const axf = (J.axes || ['x', 'y', 'z']).map(s => ({
    i: 'xyz'.indexOf(s.replace('-', '')),
    s: s[0] === '-' ? -1 : 1
  }));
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
/** Index of the triangles by bins of 1 mm along an axis (0 — x, 2 — z) for fast rays along y. */
function index(M, ax) {
  const B = new Map();
  M.T.forEach((t, ti) => {
    const c = t.map(i => M.V[i][ax]);
    for (let b = Math.floor(Math.min(...c)); b <= Math.floor(Math.max(...c)); b++) {
      if (!B.has(b)) B.set(b, []);
      B.get(b).push(ti);
    }
  });
  return B;
}
/** The rear-most surface y at (u, w) seen along y, u — coordinate along axis `au`, w — along `aw` (the triangles come from the bins of `au`). */
function rearY(M, B, au, aw, u, w) {
  let best = -1e9;
  for (const ti of B.get(Math.floor(u)) || []) {
    const [a, b, c] = M.T[ti].map(i => M.V[i]);
    const d = (b[aw] - c[aw]) * (a[au] - c[au]) + (c[au] - b[au]) * (a[aw] - c[aw]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((b[aw] - c[aw]) * (u - c[au]) + (c[au] - b[au]) * (w - c[aw])) / d;
    const l2 = ((c[aw] - a[aw]) * (u - c[au]) + (a[au] - c[au]) * (w - c[aw])) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
    if (y > best) best = y;
  }
  return best;
}
/**
 * The groove of the rear of a model along the axis `aw` (2 — z, 0 — x) at the sections u (the other axis): the zone around the
 * middle of the groove where the rear surface is deeper than the rear plane by more than 2 mm.
 * @returns {{c:number, w:number, y:number, h:number, ys:number}|null} middle, width, floor y, depth, rear plane y (median over the sections)
 */
function groove(M, au, aw, us, lo, hi, dd = 2, outer = false) {
  const B = index(M, au);
  const res = [];
  for (const u of us) {
    const f = w => rearY(M, B, au, aw, u, w);
    const ys = [];
    for (let w = lo; w <= hi; w += 0.5) ys.push([w, f(w)]);
    // rear plane: the highest surface; for `outer` — the median of the outer samples (|w| >= 22), a plane lower than the hooks
    const ov = ys
      .filter(p => Math.abs(p[0]) >= 22 && p[1] > -1e8)
      .map(p => p[1])
      .sort((a, b) => a - b);
    const plane = outer && ov.length ? ov[Math.floor(ov.length / 2)] : Math.max(...ys.map(p => p[1]));
    // zones deeper than 2 mm, between the two shallow ends
    const deep = ys.filter(p => p[1] > -1e8 && p[1] < plane - dd);
    // the central zone: the longest run of deep points with step 0.5
    let best = null,
      cur = null;
    for (const p of ys) {
      if (p[1] > -1e8 && p[1] < plane - dd && p[1] > plane - 12) {
        if (!cur) cur = [p[0], p[0]];
        cur[1] = p[0];
      } else {
        if (cur && (!best || cur[1] - cur[0] > best[1] - best[0])) best = cur;
        cur = null;
      }
    }
    if (cur && (!best || cur[1] - cur[0] > best[1] - best[0])) best = cur;
    if (!best || !deep.length) continue;
    // exact edges by bisection (the edge lies between the last deep sample and the next shallow one)
    const edge = (a, b) => {
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2;
        const y = f(m);
        if (y > -1e8 && y < plane - dd && y > plane - 12) a = m;
        else b = m;
      }
      return (a + b) / 2;
    };
    const w0 = edge(best[0], best[0] - 0.5),
      w1 = edge(best[1], best[1] + 0.5);
    const mid = f((w0 + w1) / 2);
    res.push({ w0, w1, y: mid, plane });
  }
  if (!res.length) return null;
  const med = k => res.map(r => r[k]).sort((a, b) => a - b)[Math.floor(res.length / 2)];
  const w0 = med('w0'),
    w1 = med('w1');
  return { c: (w0 + w1) / 2, w: w1 - w0, y: med('y'), h: med('plane') - med('y'), ys: med('plane'), n: res.length };
}
const r2 = v => Math.round(v * 100) / 100;
/** Rail seat of a model: device (groove across z) → { z, y, w, h }; bar (groove across x) → { axis: 'z', x, y, w, h }. */
function seat(dir, J) {
  return seatMesh(itemMesh(dir, J));
}
/** The same for a mesh { V, T } (vertices and triangles in the frame where the rear plane is y = max, the rail axis z — the tests place the model in the panel and look at the result). */
function seatMesh(M) {
  let lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const v of M.V)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], v[i]);
      hi[i] = Math.max(hi[i], v[i]);
    }
  const W = hi[0] - lo[0];
  const us = [];
  for (let u = lo[0] + 1; u < hi[0] - 0.5; u += Math.max(1.5, W / 12)) us.push(u);
  let g = groove(M, 0, 2, us, Math.max(lo[2], -44), Math.min(hi[2], 44));
  if (!g || g.w < 25 || g.w > 38) g = groove(M, 0, 2, us, Math.max(lo[2], -44), Math.min(hi[2], 44), 3.2, true);
  if (g && g.w > 25 && g.w < 38) return { z: r2(g.c), y: r2(g.y), w: r2(g.w), h: r2(g.h), plane: r2(g.ys), n: g.n };
  const zs = [];
  for (let z = lo[2] + 1; z < hi[2] - 0.5; z += 1.5) zs.push(z);
  const gx = groove(M, 2, 0, zs, lo[0], hi[0]);
  if (gx && gx.w > 20 && gx.w < 40)
    return { axis: 'z', x: r2(gx.c), y: r2(gx.y), w: r2(gx.w), h: r2(gx.h), plane: r2(gx.ys), n: gx.n };
  return null;
}
/**
 * A light bar model (tools/sc-din.py, em-shn-*): the hooks of its insulator hold the rail of `R` = meta.rail — just inside the groove (R.x ± w / 2) the rear is deeper than 2 mm (as `groove`
 * takes it), just outside a hook stands. Returns the list of the edges that fail ([] — the seat is right).
 * @param {{V: number[][], T: number[][]}} M mesh in the item frame
 * @param {{x: number, y: number, w: number}} R
 * @returns {string[]}
 */
function barSeat(M, R) {
  const B = index(M, 0),
    f = x => rearY(M, B, 0, 2, x, 0.3),
    bad = [];
  for (const s of [-1, 1]) {
    const a = f(R.x + s * (R.w / 2 - 0.6)),
      b = f(R.x + s * (R.w / 2 + 0.7));
    if (a > -1.95) bad.push('inside ' + s + ': ' + a);
    if (b <= -1.95) bad.push('no hook ' + s + ': ' + b);
  }
  return bad;
}
module.exports = { seat, seatMesh, itemMesh, barSeat };
if (require.main === module) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const ids = args.filter(a => !a.startsWith('--'));
  for (const id of ids.length ? ids : fs.readdirSync(DIN)) {
    const dir = path.join(DIN, id);
    const J = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
    const s = seat(dir, J);
    console.log(id, JSON.stringify(s));
    if (write && s) {
      const { n, ...rail } = s;
      J.meta.rail = rail;
      fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(J, null, 2) + '\n');
    }
  }
}
