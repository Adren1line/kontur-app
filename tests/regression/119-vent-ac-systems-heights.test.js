setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    S.ceil = 2700;
    // an older project: only supply and extract systems
    S.vent = defaultVent();
    S.vent.systems = S.vent.systems.filter(s => !/Кондиционер/.test(s.kind));
    const lay = ensureLayer('Вентиляция');
    const ac = addEnt({ type: 'ac', kind: 'duct', cap: 3.5, p: P(2000, 3000), rot: 0, z: null, drain: 'pump', route: [], name: 'К1', layer: ensureLayer('Кондиционирование') });
    const sp = acSpigots(ac);
    const sup = sp.find(q => q.role === 'sup'),
      ret = sp.find(q => q.role === 'ret');
    ok(sup.sys && ret.sys && sup.sys !== ret.sys, 'the AC sides have their own systems: ' + sup.sys + ' ' + ret.sys);
    ok(sysOf(sup.sys).col === '#4fb3e8' && sysOf(ret.sys).col === '#d64545', 'AC supply light blue, return red');
    ok(S.vent.systems.filter(s => /Кондиционер/.test(s.kind)).length === 2, 'made once');
    // a duct started at the supply spigot is of the AC supply system, at the return — of the return
    for (const q of [sup, ret]) {
      const c = mkDuct();
      c.onPoint(P(q.p[0], q.p[1]));
      c.onPoint(P(q.p[0] + q.dir[0] * 1500, q.p[1] + q.dir[1] * 1500));
      c.onEnter();
      const d = S.ents[S.ents.length - 1];
      ok(d.type === 'duct' && d.sys === q.sys && !d.flex, 'duct of the spigot system ' + d.sys);
    }
    // object snaps: the spigots of the air conditioner are snap points
    const keys = XT.ac.keys(ac);
    ok(sp.every(q => keys.some(k => Math.hypot(k.p.x - q.p[0], k.p.y - q.p[1]) < 1)), 'spigots are snap points');
    // nothing hangs inside the slab
    const slab = avSlabU();
    ok(acZ(ac) + acDim(ac)[2] <= slab, 'AC under the slab');
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 535, sysS: 'П1', sysE: 'В1', p: P(7000, 1200), rot: 0, layer: lay });
    ok(hvZ(ahu) + hvDim(ahu)[2] <= slab, 'AHU under the slab: ' + hvZ(ahu) + ' slab ' + slab);
    for (const k of ['sil', 'red', 'tee']) {
      const u = { type: 'hvu', kind: k, d: 250, d2: 160, L: 900, p: P(0, 0), rot: 0 };
      ok(hvZ(u) + hvDim(u)[2] / 2 <= slab, k + ' under the slab');
    }
    const as = hvSpigots(ahu);
    ok(as.find(q => q.role === 'oda').sys === 'П1' && as.find(q => q.role === 'eha').sys === 'В1', 'street side keeps the stream system');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
