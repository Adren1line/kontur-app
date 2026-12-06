// v59.23: smooth normals and feature edges of 3D meshes by integer vertex grouping (entering 3D: 5.4 s of it)
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // the reference: the previous (string-key) smoothNormals
    const refNormals = pos => {
      const nT = pos.length / 9,
        fn = new Float32Array(nT * 3);
      for (let t = 0; t < nT; t++) {
        const o = t * 9;
        const ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2];
        const bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
        fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
      }
      const key = i => Math.round(pos[i] * 10) + ',' + Math.round(pos[i + 1] * 10) + ',' + Math.round(pos[i + 2] * 10);
      const M = new Map();
      for (let v = 0; v < nT * 3; v++) { const k = key(v * 3); if (!M.has(k)) M.set(k, []); M.get(k).push(v); }
      const out = new Float32Array(pos.length);
      for (let v = 0; v < nT * 3; v++) {
        const t = (v / 3) | 0;
        let sx = 0, sy = 0, sz = 0;
        for (const w of M.get(key(v * 3))) {
          const u = (w / 3) | 0;
          let g0 = fn[u * 3], g1 = fn[u * 3 + 1], g2 = fn[u * 3 + 2];
          let d = fn[t * 3] * g0 + fn[t * 3 + 1] * g1 + fn[t * 3 + 2] * g2;
          if (d < 0) { g0 = -g0; g1 = -g1; g2 = -g2; d = -d; }
          if (d > 0.55) { sx += g0; sy += g1; sz += g2; }
        }
        const l = Math.hypot(sx, sy, sz) || 1;
        out[v * 3] = sx / l; out[v * 3 + 1] = sy / l; out[v * 3 + 2] = sz / l;
      }
      return out;
    };
    // a soup: a box and a 24-sided tube, plus one flipped triangle
    const P = [];
    const tri = (a, b, c) => P.push(...a, ...b, ...c);
    const quad = (a, b, c, d) => (tri(a, b, c), tri(a, c, d));
    const B = [[0, 0, 0], [100, 0, 0], [100, 50, 0], [0, 50, 0], [0, 0, 30], [100, 0, 30], [100, 50, 30], [0, 50, 30]];
    for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(...f.map(i => B[i]));
    const N = 24, R = 20;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI;
      const p = (a, z) => [300 + R * Math.cos(a), R * Math.sin(a), z];
      quad(p(a0, 0), p(a1, 0), p(a1, 200), p(a0, 200));
    }
    tri([0, 0, 30], [0, 50, 30], [100, 0, 30]); // flipped, coplanar with the top
    const pos = new Float32Array(P);
    const a = smoothNormals(pos), r = refNormals(pos);
    let md = 0;
    for (let i = 0; i < a.length; i++) md = Math.max(md, Math.abs(a[i] - r[i]));
    ok(md < 1e-5, 'normals equal the previous version: ' + md);
    // feature edges: box = 12 creases; tube = 2 rims × 24 (open ends); smooth tube sides not drawn
    const box = new Float32Array(P.slice(0, 12 * 9));
    ok(featureEdges(box).length / 6 === 12, 'box: 12 edges, got ' + featureEdges(box).length / 6);
    const tube = new Float32Array(P.slice(12 * 9, (12 + 2 * N) * 9));
    ok(featureEdges(tube).length / 6 === 2 * N, 'open tube: only the rims, got ' + featureEdges(tube).length / 6);
    ok(featureEdges(tube, 5).length / 6 === 3 * N, 'with 5°: the 24 sides too');
    // speed: 200k triangles
    const reps = Math.floor(200000 / (P.length / 9)),
      big = new Float32Array(reps * P.length);
    for (let k = 0; k < reps; k++) big.set(pos.map((x, i) => (i % 3 === 0 ? x + k * 500 : x)), k * P.length);
    let t0 = Date.now();
    smoothNormals(big);
    const tn = Date.now() - t0;
    t0 = Date.now();
    featureEdges(big);
    const te = Date.now() - t0;
    console.log('200k triangles: normals', tn, 'ms, edges', te, 'ms');
    ok(tn < 1500 && te < 1500, 'fast enough');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
