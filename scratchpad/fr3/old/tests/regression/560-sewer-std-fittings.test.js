setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    // standard sewer fittings: stock lengths + one cut, elbows by the standard angles, tees, reducers, caps, checks, spec rows
    const pipe = (d, pts, extra) =>
      addEnt(
        Object.assign(
          {
            type: 'pipe',
            sys: 'k',
            mat: 'ПП серый (внутренняя)',
            d,
            pts: pts.map(p => P(p[0], p[1])),
            z: 100,
            slope: 0.02,
            layer: 'Канализация'
          },
          extra || {}
        )
      );
    const bump = () => {
      documentState.docVer++;
    };
    // 1. a straight run of 3400: 3000 whole + a cut piece
    const a = pipe(110, [
      [0, 0],
      [3400, 0]
    ]);
    bump();
    let M = pipeModules(a);
    const ps = M.runs.flatMap(r => r.pieces);
    if (ps.length !== 2 || ps[0].stock !== 3000 || ps[0].cut || !ps[1].cut)
      throw new Error('pieces ' + JSON.stringify(ps));
    if (ps[1].stock !== 500 && ps[1].stock !== 750 && ps[1].stock !== 250 && ps[1].stock !== 500)
      throw new Error('cut stock ' + ps[1].stock);
    // 150 exists as a stock length: a rest of 120 is cut from 150
    const b = pipe(50, [
      [0, 1000],
      [3120, 1000]
    ]);
    bump();
    const pb = pipeModules(b).runs.flatMap(r => r.pieces);
    if (!pb.some(p => p.stock === 150 && p.cut)) throw new Error('no 150 stock ' + JSON.stringify(pb));
    // one length mode
    b.slen = 'one';
    bump();
    const po = pipeModules(b).runs.flatMap(r => r.pieces);
    if (po.some(p => p.stock !== 3000)) throw new Error('one length ' + JSON.stringify(po));
    // 2. turns: 90° = 2×45° by default, 87.5° by the property
    S.ents.length = 0;
    bump();
    const t = pipe(50, [
      [0, 0],
      [800, 0],
      [800, 800]
    ]);
    bump();
    let v = pipeModules(t).verts[0];
    if (v.els.join('+') !== '45+45') throw new Error('turn ' + v.els);
    t.sturn = 'x87';
    bump();
    v = pipeModules(t).verts[0];
    if (v.els.join('+') !== '87.5' || v.f90) throw new Error('turn87 ' + v.els);
    // a 55° turn has no elbow: check
    S.ents.length = 0;
    bump();
    const w = pipe(50, [
      [0, 0],
      [800, 0],
      [800 + Math.cos((55 * Math.PI) / 180) * 800, Math.sin((55 * Math.PI) / 180) * 800]
    ]);
    bump();
    if (!sewerChecks(w).some(c => /Нет отвода/.test(c.msg)))
      throw new Error('no-elbow check missing ' + JSON.stringify(sewerChecks(w)));
    // 3. tee 45° on the run (branch DN50 onto DN110), host cut at the tee, spec rows
    S.ents.length = 0;
    bump();
    const h = pipe(110, [
      [0, 0],
      [3000, 0]
    ]);
    const br = pipe(
      50,
      [
        [1500, 800],
        [1500 + 0, 0]
      ],
      {}
    );
    br.pts = [P(1500 + 800 * Math.tan(0), 0), P(1500, 0)];
    br.pts = [P(1500 + 800, 800), P(1500, 0)];
    bump();
    const I = sfitInfo(br);
    const tee = I.own.find(s => s.kind === 'tee');
    if (!tee) throw new Error('no tee site');
    if (tee.ang !== 45 || tee.rows[0] !== 'Тройник ПП DN110×50 45°') throw new Error('tee ' + tee.ang + ' ' + tee.rows);
    if (sfitSplits(h, 0).length !== 1) throw new Error('host not split');
    if (pipeModules(h).runs.length !== 2) throw new Error('host runs ' + pipeModules(h).runs.length);
    // a 90° branch on a horizontal run is flagged
    const br2 = pipe(50, [
      [2400, 800],
      [2400, 0]
    ]);
    bump();
    const sc = sewerChecks(br2).concat(sewerChecks(br));
    if (!sc.some(c => /87,5° на горизонтальной/.test(c.msg))) throw new Error('87.5 tee check missing');
    // 4. coupling, reducer, cap
    S.ents.length = 0;
    bump();
    const p1 = pipe(50, [
        [0, 0],
        [1000, 0]
      ]),
      p2 = pipe(50, [
        [1000, 0],
        [2000, 0]
      ]),
      p3 = pipe(40, [
        [2000, 0],
        [3000, 0]
      ]);
    bump();
    const rows = [p1, p2, p3].flatMap(e => sfitRows(e).map(r => r.name));
    for (const n of ['Муфта ПП DN50 двухраструбная', 'Переход ПП DN50×40', 'Заглушка DN50', 'Заглушка DN40'])
      if (!rows.includes(n)) throw new Error('row ' + n + ' in ' + rows.join('|'));
    p1.endfit = 'rev';
    bump();
    if (!sfitRows(p1).some(r => r.name === 'Ревизия DN50')) throw new Error('revision');
    // 5. cross
    S.ents.length = 0;
    bump();
    pipe(110, [
      [0, 0],
      [1200, 0]
    ]);
    pipe(110, [
      [1200, 0],
      [2400, 0]
    ]);
    pipe(50, [
      [1200, 900],
      [1200, 0]
    ]);
    pipe(50, [
      [1200, -900],
      [1200, 0]
    ]);
    bump();
    if (!sfitSites().sites.some(s => s.kind === 'cross')) throw new Error('no cross');
    // 6. spec names
    S.ents.length = 0;
    bump();
    pipe(50, [
      [0, 0],
      [1500, 0]
    ]);
    bump();
    const names = [];
    for (const e of S.ents) XT[e.type].spec(e, (s_, k, init) => names.push(init.name));
    if (!names.includes('Труба ПП канализационная DN50×1500')) throw new Error('spec ' + names.join('|'));
    if (names.some(n => /^Труба ПП серый/.test(n))) throw new Error('old pipe row');
    S.ents.length = 0;
    bump();
    pipe(50, [
      [0, 0],
      [1620, 0]
    ]);
    bump();
    const n2 = [];
    for (const e of S.ents) XT[e.type].spec(e, (s_, k, init) => n2.push(init.name));
    if (!n2.includes('Труба ПП канализационная DN50×1500') || !n2.some(n => /^Обрезка из трубы ПП DN50×150$/.test(n)))
      throw new Error('cut ' + n2.join('|'));
    // 7. a 90° turn: two separate 45° elbows with an insert; 87.5° — one short elbow; purchase list with offcuts
    S.ents.length = 0;
    bump();
    const tu = pipe(50, [
      [0, 0],
      [900, 0],
      [900, 900]
    ]);
    bump();
    let cn = sfitCorners(tu);
    if (
      cn.length !== 1 ||
      cn[0].ch.parts.filter(p => p.k === 'e').length !== 2 ||
      !cn[0].ch.parts.some(p => p.k === 'i')
    )
      throw new Error('90 as 2x45 ' + JSON.stringify(cn[0] && cn[0].ch.parts.map(p => p.k)));
    tu.sturn = 'x87';
    bump();
    cn = sfitCorners(tu);
    if (cn[0].ch.parts.filter(p => p.k === 'e').length !== 1) throw new Error('87.5 single elbow');
    S.ents.length = 0;
    bump();
    // two pipes, each 1620: 1500 whole + a cut of 120 (from 150) each → the purchase: 2×1500 + 2×150
    pipe(50, [
      [0, 0],
      [1620, 0]
    ]);
    pipe(50, [
      [0, 500],
      [1620, 500]
    ]);
    bump();
    const buy = sfitPurchase(S.ents.filter(e => e.type === 'pipe'));
    const q = l => (buy.find(b => b.name.includes('DN50×' + l + ' ')) || { q: 0 }).q;
    if (q(1500) !== 2 || q(150) < 1 || q(150) > 2) throw new Error('purchase ' + JSON.stringify(buy));
    const bn = [];
    for (const sec of ['sewerbuy']) bn.push(sec);
    if (sfitPurchase([]).length) throw new Error('empty purchase');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
