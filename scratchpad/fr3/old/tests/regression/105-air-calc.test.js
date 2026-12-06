setTimeout(() => {
  try {
    S.ents.length = 0;
    S.vent = defaultVent();
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // two rooms: bedroom 4×3 with a window, bathroom 2×3
    const r = agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [6000, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [6000, 0], b: [6000, 3000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [6000, 3000], b: [0, 3000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'd', a: [0, 3000], b: [0, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'e', a: [4000, 0], b: [4000, 3000], th: 100, kind: 'gkl', src: 'text' },
        { op: 'window', wall: 'a', at: 2000, w: 1500, src: 'text' },
        { op: 'room', name: 'Спальня', p: [2000, 1500], src: 'text' },
        { op: 'room', name: 'Санузел', p: [5000, 1500], src: 'text' }
      ],
      { runId: 't' }
    );
    ok(!r.errors.length, 'scene ' + JSON.stringify(r.errors));
    const mk = e => {
      e.id = S.nextId++;
      e.layer = 'Вентиляция';
      S.ents.push(e);
      return e;
    };
    const unit = mk({ type: 'dev', kind: 'vunit', p: P(3000, 2500), z: 2700, sys: 'П1', flow: 300, size: '700x450' });
    const g1 = mk({ type: 'dev', kind: 'vgrille', p: P(1000, 1500), z: 2700, sys: 'П1', flow: 0, size: '300x150' });
    const g2 = mk({ type: 'dev', kind: 'vgrille', p: P(3000, 1500), z: 2700, sys: 'П1', flow: 0, size: '300x150' });
    const ex = mk({ type: 'dev', kind: 'vgrille', p: P(5000, 1500), z: 2700, sys: 'В1', flow: 0, size: '200x100' });
    const D = { shape: 'round', d: 100, w: 200, hh: 100, z: 2850, mat: 'Оцинкованная сталь', ins: 0 };
    // main from the unit along y=1500 to g1, a branch from the main down to g2? g2 sits on the main: tee by end on segment
    mk({ type: 'duct', ...D, sys: 'П1', flow: 0, pts: [P(3000, 2500), P(3000, 2000), P(1000, 2000), P(1000, 1500)], from: null, to: g1.id });
    mk({ type: 'duct', ...D, sys: 'П1', flow: 0, pts: [P(2000, 2000), P(2000, 1500), P(3000, 1500)], from: null, to: g2.id });
    documentState.docVer++;
    // rooms and norms
    const R = avRoomAir();
    const bed = R.rows.find(x => x.k === 'bed'),
      wc = R.rows.find(x => x.k === 'bath');
    ok(bed && bed.ppl === 2 && bed.sup === 120, 'bedroom norm ' + JSON.stringify(bed && { p: bed.ppl, s: bed.sup }));
    ok(wc && wc.ex === 100, 'bath norm');
    const n = avApplyRoomFlows();
    ok(n === 3 && g1.flow === 60 && g2.flow === 60 && ex.flow === 100, 'flows on terminals ' + [g1.flow, g2.flow, ex.flow]);
    // network
    const net = avNet('П1');
    ok(net.ok, 'net ' + net.msg);
    ok(net.terms.length === 2, 'terms ' + net.terms.length);
    const first = net.order[0];
    ok(Math.round(first.flow) === 120, 'main flow ' + first.flow);
    ok(net.crit > 25, 'pressure ' + net.crit);
    const rep = avApplyNet(true);
    ok(rep.split === 1, 'split at tee ' + rep.split);
    const ds = S.ents.filter(e => e.type === 'duct');
    ok(ds.length === 3, 'ducts after split ' + ds.length);
    documentState.docVer++;
    ok(ds.every(d => avDuctCalc(d) && avDuctCalc(d).flow > 0 && avDuctCalc(d).v <= avDuctCalc(d).vmax * 1.001), 'velocities ' + ds.map(d => (avDuctCalc(d) || {}).flow + '/' + secTxt(d)));
    // noise
    const nz = avNoise(g1);
    ok(nz.L > 0 && nz.L < 30, 'noise ' + nz.L);
    // cooling
    const L = avLoad(S.ents.find(e => e.type === 'floorz' && e.name === 'Спальня'), avRoomAir());
    ok(L.Q > 800 && L.Q < 3000, 'load ' + L.Q + ' ' + JSON.stringify(L.parts));
    ok(L.parts.some(p => /солнце/.test(p[0])), 'sun part');
    ok(avCapFor(L.Q) >= 2.5, 'cap');
    const iss = avIssues();
    ok(Array.isArray(iss), 'issues');
    // the agent builds ventilation with operations, sizes it and separates clashes, in one undo step
    const u0 = documentState.undoS.length;
    const ra = agApply(
      [
        { op: 'vsys', id: 'К1', name: 'Кондиционер', kind: 'Кондиционирование' },
        { op: 'dev', ref: 's1', kind: 'vdiff', p: [1500, 800], sys: 'П1', src: 'tz' },
        { op: 'duct', sys: 'П1', pts: [[1000, 2000], [1500, 2000], [1500, 800]], sec: '160', src: 'tz' },
        { op: 'duct', sys: 'В1', pts: [[5000, 1500], [5000, 1000], [3600, 1000]], sec: '100', z: 2550, src: 'tz' },
        { op: 'ac', kind: 'duct', cap: 3.5, p: [5000, 2500], src: 'tz' },
        { op: 'airflows' },
        { op: 'sizeducts' },
        { op: 'unclash' }
      ],
      { runId: 'hv' }
    );
    ok(!ra.errors.length, 'hvac ops ' + JSON.stringify(ra.errors));
    ok(documentState.undoS.length === u0 + 1, 'one undo for hvac ops');
    ok(S.vent.systems.some(x => x.id === 'К1'), 'vsys');
    const sd = S.ents.find(e => e.type === 'dev' && e.kind === 'vdiff');
    ok(sd && sd.sys === 'П1' && sd.flow > 0, 'diffuser with flow ' + (sd && sd.flow));
    ok(S.ents.some(e => e.type === 'ac' && e.kind === 'duct' && e.cap === 3.5), 'ac');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
