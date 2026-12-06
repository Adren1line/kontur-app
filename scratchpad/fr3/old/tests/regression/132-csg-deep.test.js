setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // a convex mesh gives a BSP chain as deep as its polygon count: clipping must not recurse (imported models in the
    // converter's modeller are cut by primitives)
    const N = 90,
      R = 150,
      S = [];
    const P = (i, j) => {
      const t = (Math.PI * i) / N,
        f = (2 * Math.PI * j) / N;
      return [R * Math.sin(t) * Math.cos(f), R * Math.sin(t) * Math.sin(f), R * Math.cos(t)];
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const a = P(i, j),
          b = P(i + 1, j),
          c = P(i + 1, j + 1),
          d = P(i, j + 1);
        for (const v of [
          [a, b, c],
          [a, c, d]
        ]) {
          const q = csgPoly(v, 1);
          if (q) S.push(q);
        }
      }
    ok(S.length > 15000, 'sphere polygons ' + S.length);
    // a box through the sphere along Z: 60 × 60
    const B = [];
    const h = 30,
      z0 = -200,
      z1 = 200;
    const c8 = [
      [-h, -h, z0],
      [h, -h, z0],
      [h, h, z0],
      [-h, h, z0],
      [-h, -h, z1],
      [h, -h, z1],
      [h, h, z1],
      [-h, h, z1]
    ];
    for (const f of [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7]
    ])
      B.push(csgPoly(f.map(k => c8[k]), 2));
    // from inside a deep call chain, as the page calls it from its handlers
    const deep = n => (n ? deep(n - 1) : csgSubtract(S, B));
    const out = deep(200);
    let zt = -1e9,
      inHole = 0;
    for (const p of out)
      for (const v of p.v) {
        if (Math.abs(v[0]) < h - 1 && Math.abs(v[1]) < h - 1) inHole++;
        else zt = Math.max(zt, v[2]);
      }
    ok(out.length > 1000, 'result polygons ' + out.length);
    ok(inHole === 0, 'nothing left inside the hole: ' + inHole);
    ok(zt < R - 2, 'the pole is cut away: top ' + zt.toFixed(1));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
