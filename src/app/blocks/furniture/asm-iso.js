import { svgL, svgT } from './furniture-drawings.js';

/**
 * blocks/furniture/asm-iso
 *
 * Isometric drawing of the boxes of the 3D model of a furniture item for the assembly steps: the parts that are already
 * assembled are grey, the parts of the step are coloured and drawn shifted along the way they are inserted, with a dashed
 * guide and an arrow to their place. The boxes are those of the drawing model (the same as in 3D, cutting and drilling).
 */


/** Dimetric projection (x runs gently down to the right, y steeply down to the left) of a model point (x right, y to the room, z up): [u, v] in mm. */
const asmIso = (x, y, z) => [(x - y) * 0.866, -z + (x + y) * 0.5];
/** Colour of a hex string multiplied by f (f < 1 darker, f > 1 lighter, to white). */
function asmShade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v =>
    Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1))))
  );
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
const ASM_COL = {
  old: ['#d9d9d9', '#6b6b6b', 0.2],
  new: ['#ffd49a', '#9a3a00', 0.32],
  metal: ['#b8c7d6', '#2d4358', 0.25],
  glass: ['#d7eef3', '#3a6f7c', 0.25],
  wall: ['#f3efe6', '#9a9a9a', 0.15]
};
/** Draw order of boxes seen from the viewer (+x, +y, +z): a box behind another is drawn first (sort by separating planes). */
function asmOrder(bs) {
  const n = bs.length,
    E = 0.5;
  const before = (a, b) => {
    let ok = false;
    for (let i = 0; i < 3; i++) {
      if (a[i + 3] <= b[i] + E) ok = true;
      if (b[i + 3] <= a[i] + E && a[i + 3] > b[i] + E) return false;
    }
    return ok;
  };
  const adj = bs.map(() => []),
    deg = bs.map(() => 0);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      let sep = false;
      for (let q = 0; q < 3; q++) if (bs[i][q + 3] <= bs[j][q] + E || bs[j][q + 3] <= bs[i][q] + E) sep = true;
      if (!sep) continue;
      if (before(bs[i], bs[j]) && !before(bs[j], bs[i])) {
        adj[i].push(j);
        deg[j]++;
      }
    }
  const key = i => bs[i][0] + bs[i][3] + bs[i][1] + bs[i][4] + bs[i][2] + bs[i][5];
  const out = [],
    done = new Array(n).fill(false);
  for (let c = 0; c < n; c++) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && deg[i] === 0 && (best < 0 || key(i) < key(best))) best = i;
    if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || key(i) < key(best))) best = i;
    done[best] = true;
    out.push(best);
    for (const j of adj[best]) deg[j]--;
  }
  return out;
}
/**
 * Draws the items in the area { x, y, w, h } of the sheet. An item: { b: [x0,y0,z0,x1,y1,z1], st: 'old' | 'new' | 'metal' | 'glass' | 'wall',
 * off: [dx,dy,dz] shift of a new item, no: position number }. Returns { svg, k, T } (k — sheet mm per model mm, T — model point to sheet).
 */
export function asmDraw(items, area, o = {}) {
  const shown = items.map(it => {
    const off = it.off || [0, 0, 0];
    const b = it.b.map((v, i) => v + off[i % 3]);
    return { it, b, off };
  });
  let mnx = 1e9,
    mny = 1e9,
    mxx = -1e9,
    mxy = -1e9;
  for (const q of shown)
    for (const x of [q.b[0], q.b[3]])
      for (const y of [q.b[1], q.b[4]])
        for (const z of [q.b[2], q.b[5]]) {
          const [u, v] = asmIso(x, y, z);
          mnx = Math.min(mnx, u);
          mxx = Math.max(mxx, u);
          mny = Math.min(mny, v);
          mxy = Math.max(mxy, v);
        }
  if (!shown.length) return { svg: '', k: 1, T: () => [0, 0] };
  const pad = 6;
  let k = Math.min((area.w - 2 * pad) / (mxx - mnx || 1), (area.h - 2 * pad) / (mxy - mny || 1));
  if (o.maxK) k = Math.min(k, o.maxK);
  const ox = area.x + (area.w - (mxx - mnx) * k) / 2 - mnx * k,
    oy = area.y + (area.h - (mxy - mny) * k) / 2 - mny * k;
  const T = (x, y, z) => {
    const [u, v] = asmIso(x, y, z);
    return [ox + u * k, oy + v * k];
  };
  const pt = a => a.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ');
  let s = '';
  const ord = asmOrder(shown.map(q => q.b));
  const balloons = [];
  for (const i of ord) {
    const { it, b, off } = shown[i];
    const [x0, y0, z0, x1, y1, z1] = b;
    const [fill, line, lw] = ASM_COL[it.st] || ASM_COL.old;
    const poly = (a, f) =>
      `<polygon points="${pt(a)}" fill="${f}"${it.st === 'glass' ? ' fill-opacity="0.55"' : ''} stroke="${line}" stroke-width="${lw}" stroke-linejoin="round"/>`;
    // guide of a new item from its place: dashed line and an arrow
    if (it.st === 'new' && (off[0] || off[1] || off[2])) {
      const c0 = T((x0 + x1) / 2 - off[0], (y0 + y1) / 2 - off[1], (z0 + z1) / 2 - off[2]);
      const c1 = T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      const L = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) || 1;
      const ux = (c1[0] - c0[0]) / L,
        uy = (c1[1] - c0[1]) / L;
      balloons.push({ g: svgL(c1[0], c1[1], c0[0] + ux * 3, c0[1] + uy * 3, 0.3, '#d0451b', '1.6 1.1'), top: false });
      const e = [c0[0] + ux * Math.min(L * 0.55, L - 2), c0[1] + uy * Math.min(L * 0.55, L - 2)];
      const sz = 4;
      balloons.push({
        g: `<path d="M${e[0].toFixed(2)},${e[1].toFixed(2)} L${(e[0] - ux * sz - uy * sz * 0.5).toFixed(2)},${(e[1] - uy * sz + ux * sz * 0.5).toFixed(2)} L${(e[0] - ux * sz + uy * sz * 0.5).toFixed(2)},${(e[1] - uy * sz - ux * sz * 0.5).toFixed(2)}Z" fill="#d0451b"/>`,
        top: false
      });
    }
    s +=
      poly([T(x0, y1, z1), T(x1, y1, z1), T(x1, y0, z1), T(x0, y0, z1)], asmShade(fill, 1.25)) +
      poly([T(x0, y1, z0), T(x1, y1, z0), T(x1, y1, z1), T(x0, y1, z1)], fill) +
      poly([T(x1, y0, z0), T(x1, y1, z0), T(x1, y1, z1), T(x1, y0, z1)], asmShade(fill, 0.84));
    if (it.st === 'new' && it.no != null) {
      const c = T(x1 - (x1 - x0) * 0.3, y1, z1 - (z1 - z0) * 0.5);
      balloons.push({ g: asmBalloon(c[0], c[1], it.no), top: true });
    }
  }
  for (const q of balloons.filter(b => !b.top)) s += q.g;
  const placed = [];
  for (const q of balloons.filter(b => b.top)) s += q.g;
  void placed;
  return { svg: s, k, T };
}
/** Round position number over a part of the picture. */
export function asmBalloon(x, y, no, r = 3.1) {
  return (
    `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r}" fill="#fff" stroke="#9a3a00" stroke-width="0.3"/>` +
    svgT(x, y + 1.15, no, 3.2, 'middle', 'font-weight="600"')
  );
}

