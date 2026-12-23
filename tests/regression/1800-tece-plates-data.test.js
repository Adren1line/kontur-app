// mp1. The TECE mounting plates in the library: the sizes L1…L4 of the catalogue 01/2026 against the geometry, the places of the elbows (720528 — 80 / 150, 721005 — 75 / 100 / 125 / 150, never 80), the kits with
// two press ports and two threads, the threads of a kit at the depth of its plate, the insulation, the Seal System; no model over the limit; the kinds of the MEP palette.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    const built = require(path.join(__dirname, '..', '..', 'tools', 'models.js')).buildAll();
    const near = (a, b, t = 0.2) => Math.abs(a - b) <= t;
    // L1 height, L2 length, L3 the deep part, L4 depth — the tables p. 58–60
    const T = {
      720527: [40, 150, 70, 47],
      720528: [40, 390, 230, 54],
      721005: [50, 417, 263, 43],
      720565: [40, 308, 144, 54],
      720550: [32, 205, 91, 40]
    };
    const rec = a => libModelInfo('tece-' + a);
    for (const [a, L] of Object.entries(T)) {
      const r = rec(a);
      ok(r && r.meta.plate, 'record with the plate sizes: ' + a);
      if (a !== '720550') ok(JSON.stringify(r.meta.plate.L) === JSON.stringify(L), a + ' L1…L4 ' + r.meta.plate.L);
      ok(near(r.bbox[3] - r.bbox[0], L[1]), a + ' length L2 ' + (r.bbox[3] - r.bbox[0]));
      const m = built.models.find(x => x.id === 'tece-' + a);
      ok(m && m.rawBuf.length < 600 * 1024, a + ' under the limit');
      if (a === '720527' || a === '721005' || a === '720528') {
        ok(near(r.bbox[4] - r.bbox[1], L[3]), a + ' depth L4');
        ok(near(r.bbox[5] - r.bbox[2], L[0]), a + ' height L1');
      }
      const [x0, x1] = r.meta.plate.mid;
      ok(a === '720550' || a === '720527' || near(x1 - x0, L[2]), a + ' L3');
    }
    // the kits: one record, two elbows, the pitch of the table, the threads by the drawing
    for (const [a, p, y] of [
      ['720565', 80, 54],
      ['721009', 150, 49.2],
      ['765130', 150, 54.1],
      ['720550', 150, 45]
    ]) {
      const r = rec(a);
      const th = r.ports.filter(q => q.id[0] === 'b'),
        pp = r.ports.filter(q => q.id[0] === 'a');
      ok(th.length === 2 && pp.length === 2 && r.meta.pipe.length === 2, a + ' ports');
      ok(near(Math.abs(th[1].p[0] - th[0].p[0]), p) && r.meta.kit.pitch === p, a + ' pitch');
      ok(
        th.every(q => near(q.p[1], y) && q.dir[1] === 1),
        a + ' the thread ends at ' + th[0].p[1]
      );
    }
    ok(rec('720565').ports.find(q => q.id === 'a2').dir[0] > 0.1, '720565: the elbows are turned outwards');
    ok(
      rec('718026').meta.stand > 0 && rec('718017').meta.stand > rec('718026').meta.stand,
      'insulation under the flange'
    );
    ok(near(rec('704803').bbox[3] - rec('704803').bbox[0], 140), 'collar 140');
    ok(
      rec('704802').parts.includes('sleeve') && rec('720565').parts.includes('holder'),
      'the sleeve of 704802, the holder of 720565'
    );
    // the MEP palette
    const Y = asmSys('teceflex');
    const pal = Y.palette().filter(x => ['mkit', 'plate2', 'snd', 'seal'].includes(x.fit));
    ok(
      pal.filter(x => x.fit === 'mkit').length === 4 && pal.filter(x => x.fit === 'plate2').length === 3,
      'palette: kits and plates'
    );
    const spec = a => Y.spec(Y.kit.make('lib', { prm: { rec: 'tece-' + a } }));
    ok(
      spec('721009').filter(r => /721009/.test(r.name)).length === 1 &&
        !spec('721009').some(r => /768516|721005/.test(r.name)),
      'a kit is one row'
    );
    ok(spec('721005').length === 1 && spec('720527')[0].key === 'tece720527', 'a plate is one row without sleeves');
    ok(
      Y.kit.ports(Y.kit.make('lib', { prm: { rec: 'tece-721009' } })).filter(q => q.conn === 'press').length === 2,
      'press ports of a kit'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
