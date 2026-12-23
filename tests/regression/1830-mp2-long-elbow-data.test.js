// mp2. The longer wall elbows of TECE in the library: 768503 (54 mm), 768502 / 708614 (82 mm) by the tables p. 55–56 of the catalogue 01/2026 — the lengths, the ports, the depth of the thread; their own kind
// `walle2` (the ordinary elbow is still the one the library gives for «walle»); the family of the MEP palette.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 0.06) => Math.abs(a - b) <= t;
    await new Promise(r => setTimeout(r, 300));
    const rec = a => libModelInfo('tece-' + a);
    // L1, L2, L3, Z2
    for (const [a, L1, L2, L3, Z2] of [
      ['768503', 41, 39, 54, 25],
      ['768502', 40, 67, 82, 25],
      ['708614', 40, 67, 82, 25]
    ]) {
      const r = rec(a),
        A = r.ports.find(q => q.id === 'a'),
        B = r.ports.find(q => q.id === 'b');
      ok(r.meta.fit === 'walle2' && r.meta.d[0] === 16 && r.meta.thr === '1/2', a + ' kind');
      ok(r.bbox[1] === 0 && near(r.bbox[4], L3) && near(r.bbox[2], -L1), a + ' size ' + r.bbox);
      ok(near(B.p[1], L3) && near(B.p[1] - A.p[1], L2) && near(A.p[2], -L1) && r.meta.c[1] === A.p[1], a + ' ports');
      ok(r.meta.len === L3 && r.meta.thrd === L2 - Z2, a + ' the depth of the thread ' + r.meta.thrd);
      ok(r.tris < 6000, a + ' triangles ' + r.tris);
    }
    ok(fitFind('walle', x => x.meta.d[0] === 16 && x.meta.thr === '1/2').id === 'tece-768516', 'the ordinary elbow');
    const pal = asmSys('teceflex').palette();
    ok(
      pal.filter(x => ['walle', 'walle2'].includes(x.fit)).length === 7,
      'palette: ' + pal.filter(x => /^walle/.test(x.fit)).length
    );
    const Y = asmSys('teceflex');
    ok(
      Y.kit.ports(Y.kit.make('lib', { prm: { rec: 'tece-768502' } })).some(q => q.conn === 'thrf'),
      'a female thread in the assembly'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
