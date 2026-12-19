// The solution of a network by the simulation of the sewer (blocks/mep/mepsim-core.js: simSolve) on small networks with a known answer: the flow of every
// piece (the sum of the fixtures that run; the design flow by the norm), «запустить отсюда» (only the way down from the place), and every error with its
// reason and number — an overflow, no self-cleaning, a back slope («мешок»), no slope, the overload of a riser, a socket along the flow, the back-up of a
// low fixture, a filling over the limit set by hand. What the norms do not give is reported as «нет данных нормы», not invented.
//
// The network 1: a basin (0,15 l/s) → P1 DN50, 1 m, i = 0,03 → a tee ← a toilet (1,6 l/s); the tee → P2 DN110, 2 m, i = 0,02 → the riser.
//   both run: P1 = 0,15 l/s, P2 = 0,15 + 1,6 = 1,75 l/s; the toilet alone from its place: P2 = 1,6 l/s (h/d = 0,254, V = 0,96 m/s — the test 1600).
//   P1: 0,15 l/s in DN50 (di 46) at 0,03: V = 0,57 m/s < 0,7, h/d = 0,21 < 0,3 — no self-cleaning by the calculation, but the slope 0,03 is not under
//   1/D = 1/50 = 0,02: a piece «без расчёта» (19.1), no error. The same piece at i = 0,01 < 0,02 — the error «нет самоочищения».
//   the design flow (4 residents, the house of the row 6 of А.2; 2 water fixtures): P = 11,6·4 / (0,3·2·3600) = 0,021481;
//   P2 (2 fixtures): NP = 0,042963 → α = 0,26093 → q = 1,5·0,26093 + 1,6 = 1,9914 l/s; P1 (1 fixture): NP = 0,021481 → α = 0,217 + 0,002·0,481 = 0,21796
//   → q = 1,5·0,21796 + 0,15 = 0,4769 l/s.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e) => Math.abs(a - b) <= e;
    const DI = { 32: 28.4, 40: 36.4, 50: 46.0, 75: 69.8, 90: 84.0, 110: 103.2 };
    const unit = v => {
      const l = Math.hypot(...v);
      return v.map(x => x / l);
    };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    /** A pipe from the point up to the point down: the socket 'b' looks up the flow, the plain end 'a' goes down. */
    const pipe = (key, up, down, dn) => ({
      key,
      name: 'Труба DN' + dn,
      pipe: true,
      dn,
      ports: [
        { id: 'b', p: up, d: unit(sub(up, down)), kind: 'sock', pd: dn },
        { id: 'a', p: down, d: unit(sub(down, up)), kind: 'spig', pd: dn }
      ],
      c: null
    });
    /** A fitting at c with the ports [id, point, kind, DN]. */
    const fit = (key, c, ports, dn = 110) => ({
      key,
      name: 'Тройник ' + key,
      pipe: false,
      dn,
      c,
      ports: ports.map(([id, p, kind, pd]) => ({ id, p, d: unit(sub(p, c)), kind, pd: pd || dn }))
    });
    const net = (parts, links, docks) => ({ parts, links, docks, di: d => DI[d] || null, dns: Object.keys(DI).map(Number), imin: sewSlopeMin });
    const fx = (key, part, port, row, n, z, w = true) => ({ key: part, port, ent: key, eport: 'k', sink: false, fx: { key, n, row, w, z, at: [0, 0, z] } });
    const sink = (part, port) => ({ key: part, port, ent: 'R', eport: 'k', sink: true, fx: null });
    const seg = (r, k) => r.segs.find(s => s.key === k);
    const err = (r, code) => r.errs.filter(e => e.code === code);

    // --- 1. the network 1: the flows, the filling, the self-cleaning
    const N1 = (i1 = 0.03, dn2 = 110) =>
      net(
        [
          pipe('P1', [0, 0, 100 + 1000 * i1], [1000, 0, 100], 50),
          fit('T', [1050, 0, 100], [['in', [1000, 0, 100], 'sock', 50], ['wc', [1050, 60, 100], 'sock', 110], ['out', [1100, 0, 100], 'spig', dn2]]),
          pipe('P2', [1100, 0, 100], [3100, 0, 60], dn2)
        ],
        [
          ['P1', 'a', 'T', 'in'],
          ['T', 'out', 'P2', 'b']
        ],
        [fx('basin', 'P1', 'b', 'basin', 'Умывальник', 450), fx('wc', 'T', 'wc', 'wc', 'Унитаз', 180), sink('P2', 'a')]
      );
    let r = simSolve(N1(), { mode: 'man', on: { basin: 1, wc: 1 } });
    ok(near(seg(r, 'P1').q, 0.15, 1e-9) && near(seg(r, 'P2').q, 1.75, 1e-9) && near(r.total, 1.75, 1e-9), 'both run: 0,15 and 1,75 l/s');
    ok(near(seg(r, 'P1').i, 0.03, 1e-6) && near(seg(r, 'P2').i, 0.02, 1e-6) && near(seg(r, 'P2').len, 2000.4, 0.1), 'the slopes and the lengths are those of the assembly');
    const H2 = simHyd(1.75, 103.2, 0.02);
    ok(near(seg(r, 'P2').hd, H2.hd, 1e-9) && near(seg(r, 'P2').v, H2.v, 1e-9) && seg(r, 'P2').hd > 0.25 && seg(r, 'P2').hd < 0.28, 'P2: the filling and the velocity of 1,75 l/s: ' + seg(r, 'P2').hd);
    ok(seg(r, 'P2').st === 'ok' && seg(r, 'P2').clean === false && /безрасчётный участок/.test(seg(r, 'P2').why), 'P2: h/d under 0,3, but the slope 0,02 is over 1/110 — no error');
    const p1 = seg(r, 'P1');
    ok(near(p1.v, 0.573, 0.003) && near(p1.hd, 0.215, 0.003) && p1.st === 'ok' && !r.errs.length, 'P1: V 0,57, h/d 0,21 — a piece «без расчёта» at 0,03, no errors: ' + JSON.stringify(r.errs));
    ok(seg(r, 'T').st === 'ok' && near(seg(r, 'T').q, 1.75, 1e-9) && seg(r, 'T').pts.length === 3, 'the tee carries the flow of both');
    ok(r.fixtures.length === 2 && r.fixtures.every(f => f.on) && /А\.1.*строка 16/.test(r.fixtures.find(f => f.key === 'wc').src), 'the fixtures with the sources of their flows');
    // only the basin runs
    r = simSolve(N1(), { mode: 'man', on: { basin: 1 } });
    ok(near(seg(r, 'P2').q, 0.15, 1e-9) && r.fixtures.find(f => f.key === 'wc').on === false, 'the basin alone: 0,15 l/s to the riser');
    // nothing runs: no water, no errors
    r = simSolve(N1(), { mode: 'man', on: {} });
    ok(r.segs.every(s => s.q === 0 && s.st === 'idle') && !r.errs.length && r.total === 0, 'nothing runs');
    // the slope of P1 under 1/D: no self-cleaning
    r = simSolve(N1(0.01), { mode: 'man', on: { basin: 1 } });
    const nc = err(r, 'noclean');
    ok(nc.length === 1 && nc[0].key === 'P1' && nc[0].sev === 'warn', 'P1 at 0,01: no self-cleaning: ' + JSON.stringify(r.errs.map(e => e.code)));
    ok(/V = 0,3\d м\/с, h\/d = 0,3\d/.test(nc[0].msg) && /уклон 10 мм\/м меньше 1\/D = 20 мм\/м/.test(nc[0].msg) && /до 20 мм\/м/.test(nc[0].hint) && /19\.1/.test(nc[0].src), 'the reason, the numbers, what to change, the source: ' + nc[0].msg);
    ok(seg(r, 'P1').st === 'warn' && near(nc[0].at[0], 500, 1), 'the piece is «close to the limit», the mark stands at its middle');

    // --- 2. «запустить отсюда»
    r = simSolve(N1(), { mode: 'man', on: {} }, { from: { fx: 'wc' } });
    ok(r.segs.map(s => s.key).sort().join() === 'P2,T' && near(seg(r, 'P2').q, 1.6, 1e-9), 'from the toilet: only the tee and P2, 1,6 l/s (the toilet runs though the scenario is empty)');
    ok(near(seg(r, 'P2').hd, 0.2536, 0.002) && near(seg(r, 'P2').v, 0.959, 0.003), 'the toilet in DN110 at 0,02: h/d 0,254, V 0,96 m/s');
    r = simSolve(N1(), { mode: 'man', on: { basin: 1, wc: 1 } }, { from: { fx: 'basin' } });
    ok(r.segs.length === 3 && near(seg(r, 'P2').q, 0.15, 1e-9), 'from the basin: the whole way down, without the toilet that joins below');
    r = simSolve(N1(), { mode: 'man', on: { basin: 1, wc: 1 } }, { from: { part: 'P2' } });
    ok(r.segs.length === 1 && near(seg(r, 'P2').q, 1.75, 1e-9), 'from the piece P2: only it, with all that runs above it');
    r = simSolve(N1(), { mode: 'man', on: { basin: 1, wc: 1 } }, { from: { part: 'P1' } });
    ok(r.segs.length === 3 && near(seg(r, 'P2').q, 0.15, 1e-9) && !r.fixtures.find(f => f.key === 'wc').on, 'from the piece P1: the toilet below it is left out');

    // --- 3. the design flow by the norm (the header)
    r = simSolve(N1(), { mode: 'norm', U: 4, house: 5 });
    ok(near(seg(r, 'P2').q, 1.9914, 1e-4) && near(seg(r, 'P1').q, 0.4769, 1e-4), 'the design flows: ' + seg(r, 'P2').q + ', ' + seg(r, 'P1').q);
    ok(near(seg(r, 'P2').norm.p, 0.021481, 1e-6) && near(seg(r, 'P2').norm.alpha, 0.26093, 1e-5), 'P and α of P2');
    ok(r.assumed.some(t => /формуле 5/.test(t)) && r.assumed.some(t => /K_э/.test(t)), 'the assumptions are named: ' + r.assumed.length);
    r = simSolve(N1(), { mode: 'norm', U: null, house: 5 });
    ok(seg(r, 'P2').q === null && seg(r, 'P2').why === 'нет данных нормы' && r.missing.some(t => /число жителей не задано/.test(t)) && !r.errs.length, 'without the residents: «нет данных нормы», nothing is invented');

    // --- 4. an overflow and the back-up of the low fixture
    // a floor drain (z −40) → D1 DN50 → a tee ← a toilet; the tee → P2 of DN50 at 0,02: 1,6 l/s is over the largest flow 1,40 l/s
    const N4 = net(
      [
        pipe('D1', [0, 0, 130], [1000, 0, 100], 50),
        fit('T', [1050, 0, 100], [['in', [1000, 0, 100], 'sock', 50], ['wc', [1050, 60, 100], 'sock', 110], ['out', [1100, 0, 100], 'spig', 50]]),
        pipe('P2', [1100, 0, 100], [3100, 0, 60], 50)
      ],
      [
        ['D1', 'a', 'T', 'in'],
        ['T', 'out', 'P2', 'b']
      ],
      [fx('trap', 'D1', 'b', 'trap50', 'Трап', -40, false), fx('wc', 'T', 'wc', 'wc', 'Унитаз', 180), sink('P2', 'a')]
    );
    r = simSolve(N4, { mode: 'man', on: { wc: 1 } });
    const ov = err(r, 'over');
    ok(ov.length === 1 && ov[0].key === 'P2' && ov[0].sev === 'bad' && seg(r, 'P2').st === 'bad' && seg(r, 'P2').hd === 1, 'the toilet in DN50: an overflow');
    ok(/расход 1,6 л\/с больше наибольшей пропускной способности 1,4 л\/с при уклоне 20 мм\/м/.test(ov[0].msg), 'the reason with the numbers: ' + ov[0].msg);
    ok(/увеличьте диаметр до DN75 или уклон до 2\d(,\d)? мм\/м/.test(ov[0].hint), 'what to change: ' + ov[0].hint);
    // the hint offers only the DN of the series of the assembly (net.dns): POLO-KAL NG has no DN75 — the next one is DN90; a series without a bigger DN that
    // carries the flow — said so, and the slope is offered
    r = simSolve({ ...N4, dns: [40, 50, 90, 110], ser: 'Poloplast POLO-KAL NG' }, { mode: 'man', on: { wc: 1 } });
    ok(/^увеличьте диаметр до DN90 или уклон до 2\d(,\d)? мм\/м$/.test(err(r, 'over')[0].hint), 'only the DN of the series: ' + err(r, 'over')[0].hint);
    r = simSolve({ ...N4, dns: [40, 50], ser: 'Проба' }, { mode: 'man', on: { wc: 1 } });
    ok(/^в серии Проба \(есть DN40, DN50\) нет диаметра больше DN50, который пропустит этот расход — увеличьте уклон до 2\d(,\d)? мм\/м$/.test(err(r, 'over')[0].hint), 'no bigger DN in the series: ' + err(r, 'over')[0].hint);
    const bu = err(r, 'backup');
    ok(bu.length === 1 && bu[0].fx === 'trap' && bu[0].sev === 'bad' && /Трап: подпор/.test(bu[0].msg) && /отметка -40 мм/.test(bu[0].msg), 'the back-up of the drain: ' + JSON.stringify(bu));
    ok(seg(r, 'T').st === 'bad', 'the tee over the overflowed piece is red too');
    r = simSolve(N4, { mode: 'man', on: { trap: 1 } });
    ok(!r.errs.length && near(seg(r, 'P2').q, 0.7, 1e-9), 'the drain alone (0,7 l/s): no errors');
    // a limit of the filling set by hand
    r = simSolve(N4, { mode: 'man', on: { trap: 1 }, hmax: 0.5 });
    ok(err(r, 'fill').length === 1 && err(r, 'fill')[0].key === 'P2' && /выше заданного предела 0,5/.test(err(r, 'fill')[0].msg) && !r.missing.some(t => /наибольшее допустимое наполнение/.test(t)), 'h/d over the limit of the user: ' + JSON.stringify(r.errs.map(e => e.msg)));
    r = simSolve(N4, { mode: 'man', on: { trap: 1 } });
    ok(r.missing.some(t => /наибольшее допустимое наполнение/.test(t)) && r.missing.some(t => /наибольший допустимый уклон/.test(t)) && r.missing.some(t => /невентилируемого отвода/.test(t)), 'what the norms do not give is listed');

    // --- 5. a back slope and no slope: standing water, whether the fixtures run or not
    const N5 = (z0, z1) =>
      net(
        [pipe('A', [0, 0, 130], [1000, 0, 100], 50), pipe('B', [1000, 0, z0], [2000, 0, z1], 50), pipe('C', [2000, 0, z1], [3000, 0, z1 - 30], 50)],
        [
          ['A', 'a', 'B', 'b'],
          ['B', 'a', 'C', 'b']
        ],
        [fx('basin', 'A', 'b', 'basin', 'Умывальник', 450), sink('C', 'a')]
      );
    r = simSolve(N5(100, 115), { mode: 'man', on: {} });
    const bk = err(r, 'back');
    ok(bk.length === 1 && bk[0].key === 'B' && bk[0].sev === 'bad' && /контруклон 15 мм\/м/.test(bk[0].msg) && /«мешок» глубиной 15 мм/.test(bk[0].msg), 'a back slope: ' + JSON.stringify(bk));
    ok(seg(r, 'B').still && near(seg(r, 'B').hd, 15 / 46, 1e-6) && seg(r, 'B').st === 'bad', 'standing water to the depth of the bag');
    r = simSolve(N5(100, 100), { mode: 'man', on: { basin: 1 } });
    ok(err(r, 'flat').length === 1 && err(r, 'flat')[0].key === 'B' && seg(r, 'B').still && /уклона нет/.test(err(r, 'flat')[0].msg), 'no slope: the sewage does not run');

    // --- 6. a socket along the flow: the pieces B and C are laid the other way round (the plain end of C stands in the socket of B below it)
    const rev = N5(100, 70);
    for (const k of [1, 2]) {
      const X = rev.parts[k];
      X.ports = [
        { ...X.ports[1], id: 'b', kind: 'sock' },
        { ...X.ports[0], id: 'a', kind: 'spig' }
      ];
    }
    rev.links = [
      ['A', 'a', 'B', 'a'],
      ['B', 'b', 'C', 'a']
    ];
    rev.docks[1].port = 'b';
    r = simSolve(rev, { mode: 'man', on: { basin: 1 } });
    const sk = err(r, 'sock');
    ok(sk.length === 1 && sk[0].key === 'B' && near(seg(r, 'C').q, 0.15, 1e-9) && /раструб смотрит по ходу стока/.test(sk[0].msg) && near(sk[0].at[0], 2000, 1) && /разверните/.test(sk[0].hint), 'a socket along the flow at the joint: ' + JSON.stringify(r.errs.map(e => e.code)));
    ok(!err(simSolve(N5(100, 70), { mode: 'man', on: { basin: 1 } }), 'sock').length, 'a piece laid right: no remark');

    // --- 7. the overload of a riser: the tee TR in a vertical run (3,1 m), a branch DN110 at 87,5° with 5,4 l/s
    //   К.2: 3,60 l/s; 19.5: 3,60·(9,288 / 3,1)^0,298 = 3,60·1,3868 = 4,99 l/s < 5,4 → an error; with the branch 1,6 l/s — none
    const N7 = keys => {
      const names = { wc: ['wc', 'Унитаз'], bath: ['bath', 'Ванна'], ks: ['ksink', 'Мойка'], wm: ['washer', 'Стиральная машина'], tr: ['trap50', 'Трап', false] };
      const parts = [
        fit('TR', [0, 0, 3000], [['top', [0, 0, 3100], 'sock', 110], ['br', [-100, 0, 3004.4], 'sock', 110], ['out', [0, 0, 2900], 'spig', 110]]),
        pipe('RS', [0, 0, 2900], [0, 0, 0], 110),
        pipe('BR', [-2100, 0, 3044.4], [-100, 0, 3004.4], 110)
      ];
      const docks = [sink('RS', 'a')];
      const links = [
        ['TR', 'out', 'RS', 'b'],
        ['BR', 'a', 'TR', 'br']
      ];
      // the fixtures enter the branch through a manifold of couplings
      let prev = ['BR', 'b'];
      keys.forEach((k, i) => {
        const x = -2100 - i * 100;
        parts.push(fit('M' + i, [x - 50, 0, 3045], [['dn', [x, 0, 3044.4], 'spig', 110], ['fx', [x - 50, 60, 3045], 'sock', 110], ['up', [x - 100, 0, 3046], 'sock', 110]]));
        links.push(['M' + i, 'dn', prev[0], prev[1]]);
        docks.push(fx(k, 'M' + i, 'fx', names[k][0], names[k][1], 3200, names[k][2] !== false));
        prev = ['M' + i, 'up'];
      });
      return net(parts, links, docks);
    };
    const all = { wc: 1, bath: 1, ks: 1, wm: 1, tr: 1 };
    r = simSolve(N7(Object.keys(all)), { mode: 'man', on: all });
    ok(near(seg(r, 'RS').q, 5.4, 1e-9) && seg(r, 'RS').vert && seg(r, 'RS').hd === null, 'the riser carries 1,6 + 1,1 + 1,0 + 1,0 + 0,7 = 5,4 l/s; a vertical piece has no filling');
    const rs = err(r, 'riser');
    ok(rs.length === 1 && rs[0].key === 'TR' && rs[0].sev === 'bad', 'the overload of the riser: ' + JSON.stringify(r.errs.map(e => e.code + ':' + e.key)));
    ok(near(seg(r, 'TR').riser.cap, 3.6 * Math.pow(9.288 / 3.1, 0.298), 1e-6) && near(seg(r, 'TR').riser.cap, 4.992, 0.002) && seg(r, 'TR').riser.ang === 87.5, 'the capacity by К.2 and 19.5: ' + seg(r, 'TR').riser.cap);
    ok(/расход 5,4 л\/с больше пропускной способности 4,99 л\/с \(отвод DN110, 87,5°, вентилируемый, рабочая высота 3,1 м\)/.test(rs[0].msg) && /гидрозатворы/.test(rs[0].msg), rs[0].msg);
    ok(/под 45°/.test(rs[0].hint) && /К\.2/.test(rs[0].src) && /19\.2/.test(rs[0].src), 'what to change and the source: ' + rs[0].hint);
    r = simSolve(N7(Object.keys(all)), { mode: 'man', on: { wc: 1 } });
    ok(!err(r, 'riser').length && seg(r, 'TR').riser && seg(r, 'TR').st === 'ok', 'the toilet alone: the riser is not overloaded');
    // without ventilation: the table К.6, the row of 4 m — 3,00 l/s; 3,7 l/s (a toilet, a bath, a kitchen sink) is over it, but under 4,99
    r = simSolve(N7(Object.keys(all)), { mode: 'man', on: { wc: 1, bath: 1, ks: 1 }, vent: 'none' });
    ok(err(r, 'riser').length === 1 && seg(r, 'TR').riser.cap === 3.0 && /невентилируемый/.test(err(r, 'riser')[0].msg) && /К\.6/.test(err(r, 'riser')[0].src), 'a riser without ventilation: К.6');
    r = simSolve(N7(Object.keys(all)), { mode: 'man', on: { wc: 1, bath: 1, ks: 1 } });
    ok(!err(r, 'riser').length, 'the same flow in a ventilated riser: no error');

    // --- 8. a fixture without a row of the table, a group without a riser, a pipe without the inner diameter
    const N8 = net(
      [pipe('A', [0, 0, 130], [1000, 0, 100], 50), pipe('Q', [5000, 0, 130], [6000, 0, 100], 63)],
      [],
      [fx('x', 'A', 'b', null, 'Сушильный шкаф', 300), fx('b', 'Q', 'b', 'basin', 'Умывальник', 450)]
    );
    r = simSolve(N8, { mode: 'man', on: { x: 1, b: 1 } });
    ok(r.fixtures.find(f => f.key === 'x').q === null && !r.fixtures.find(f => f.key === 'x').on && r.missing.some(t => /Сушильный шкаф/.test(t)), 'a fixture without a row: no flow is invented');
    ok(r.notes.length === 2 && r.notes.every(n => /нижний свободный конец/.test(n.msg)), 'a group without a riser drains to its lowest free end: ' + JSON.stringify(r.notes));
    ok(seg(r, 'Q').hd === null && /внутренний диаметр/.test(seg(r, 'Q').why) && r.missing.some(t => /DN63/.test(t)), 'a DN the series has no inner diameter of: no filling');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 50);
