// The sewer riser as an active object (plumbing/asm-riser.js): the command «Стояк» of the MEP mode puts a riser through two levels — one assembly
// «asm» of the view 'riser' a level, the pipes PKEM cut between the fittings, a tee on every level, the inspection tees by the norm (the lowest and
// the highest level), two clamps a level, the hole in the slab of the upper level, the two levels linked through the slab (S.x.rl, system «asm»);
// the end of the riser of the lower level stands in the socket at the head of the one below.
// @timeout 300
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sceneState.raw = true;
    S.ents.length = 0;
    S.ceil = 2700;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const big = () => [P(-6000, -6000), P(12000, -6000), P(12000, 9000), P(-6000, 9000)];
    const lo = LV().cur;
    addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    const wt = S.wtypes[0].id;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const up = addLevel({});
    addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    switchLevel(lo, true);
    documentState.docVer++;
    // the place at the wall: the axis 90 mm off the face (the face is at y = 100)
    const A = mepmRiserAt([2000, 190]);
    ok(A.wall && Math.abs(A.y - 90) < 1, 'at the wall: ' + JSON.stringify(A));
    const sp = mepmRiserSpan([1, 2]);
    ok(sp.a === lo && sp.b === up.id, 'levels 1…2: ' + JSON.stringify(sp));
    const Y = asmSys('polokal');
    pushUndo();
    const r = Y.riser.add({
      a: sp.a,
      b: sp.b,
      p: A.p,
      wall: { p: A.p, rot: A.rot, y: A.y },
      foot: '87',
      rev: 1000,
      tees: [{ z: 300, dn: 110, ang: 45, dir: 'front' }]
    });
    changed();
    ok(r.list.length === 2, 'two assemblies: ' + r.list.length + ' ' + r.msgs);
    const e1 = r.list[0].e,
      e2 = r.list[1].e;
    ok(S.ents.includes(e1) && lvEntsOf(up.id).includes(e2), 'each on its level');
    for (const e of [e1, e2]) {
      ok(e.type === 'asm' && e.view === 'riser' && e.sys === 'polokal', 'the riser assembly');
      ok(e.name === 'Ст К1-1', 'one name: ' + e.name);
      const kinds = e.parts.map(pt =>
        pt.k === 'run' ? 'run' : pt.k === 'clamp' ? 'clamp' : (asmRecOf(pt) || {}).meta.fit
      );
      console.log(e.name, kinds.join(','), JSON.stringify(e.cfg.zb), e.cfg.top);
      ok(kinds.filter(k => k === 'tee').length >= 1, 'a tee: ' + kinds);
      ok(kinds.filter(k => k === 'rev').length === 1, 'the inspection tee on the lowest and on the highest level');
      ok(kinds.filter(k => k === 'clamp').length === 2, 'two clamps a level: ' + kinds);
      ok(kinds.filter(k => k === 'run').length >= 2, 'the pipes');
    }
    ok(
      e1.parts.some(pt => pt.id === 'FT'),
      'the elbow of the outlet at the foot'
    );
    // the axis at the place
    const ax = asmW(e1).pt([0, e1.cfg.y, 0]);
    ok(Math.hypot(ax[0] - 2000, ax[1] - 190) < 1, 'the axis: ' + ax);
    // the ports of the tees for the auto route
    const ps = portsOf(e1);
    ok(ps.length === 1 && ps[0].s === 'k' && ps[0].rk, 'the port of the branch: ' + JSON.stringify(ps[0]));
    // the hole in the slab of the upper level
    const h = XT.asm.slabHole(e2, up);
    ok(h && h.polys.length === 1, 'the hole in the slab: ' + JSON.stringify(h && h.z0));
    // the levels are linked
    const rl = (S.x.rl || []).filter(l => l.sys === 'asm');
    ok(rl.length === 1, 'one link of the levels: ' + rl.length);
    ok(asmChecks(e1).filter(c => c.sev !== 'info').length === 0, 'no remarks 1: ' + JSON.stringify(asmChecks(e1)));
    const spec = asmSpecRows(e1).map(r => r.name);
    ok(
      spec.some(n => /PKEA/.test(n)) && spec.some(n => /PKRE/.test(n)) && spec.some(n => /POLO-CLIP/.test(n)),
      'spec: ' + spec.join(' | ')
    );
    documentState.docVer++;
    const iss = validate().filter(i => i.id === e1.id);
    console.log('issues of the riser', JSON.stringify(iss.map(i => i.lvl + ': ' + i.msg)));
    ok(!iss.some(i => i.lvl === 'bad'), 'no faults at the riser: ' + JSON.stringify(iss.map(i => i.msg)));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
