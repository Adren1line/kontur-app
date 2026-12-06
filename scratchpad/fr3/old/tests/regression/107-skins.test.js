setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // a model: a box x0..x1 × y0..y1 × z0..z1 as 12 triangles, with anchors
    const boxAsset = (id, b, ports) => {
      const mb = MB();
      mb.box(b[0], b[1], b[2], b[3], b[4], b[5], '#ff0000');
      const m = mb.meshes()[0];
      const a = assetGeomInfo({
        id,
        name: 'Модель ' + id,
        cat: 'Электрика',
        meshes: [{ pos: m.pos, color: [1, 0, 0], op: 1 }],
        ports
      });
      ASSETS.set(id, a);
      return a;
    };
    const bb = ms => {
      const mn = [1e9, 1e9, 1e9],
        mx = [-1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let j = 0; j < 3; j++) {
            mn[j] = Math.min(mn[j], m.pos[i + j]);
            mx[j] = Math.max(mx[j], m.pos[i + j]);
          }
      return [mn, mx];
    };
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;
    skinSlotsInit();
    ok(SKIN_SLOTS.has('el.mech.s') && SKIN_SLOTS.has('el.frame.3') && SKIN_SLOTS.has('fix.sink'), 'slots');
    ok([...SKIN_SLOTS.keys()].some(k => k.startsWith('mix.')) && SKIN_SLOTS.has('mf.ball'), 'mixer and manifold slots');
    ok(SKIN_SLOTS.has('glass.handle.pull300') && SKIN_SLOTS.has('door.handle.rosette'), 'hardware slots');
    // 1. a socket mechanism: origin at the bottom-centre, back at y = 0, the cable anchor in the middle of the back
    boxAsset('m1', [-28, -20, 0, 28, 0, 56], [{ k: 'el', x: 0, y: 0, z: 28 }]);
    boxAsset('f1', [-42, -9, 0, 42, 0, 84], []);
    skinSet('el.mech.s', { asset: 'm1' });
    skinSet('el.frame.1', { asset: 'f1', tint: true });
    const ms = skinMeshes('el.mech.s');
    let [mn, mx] = bb(ms);
    ok(
      near(mn[2], -28) && near(mx[2], 28) && near(mx[1], 0) && near(mn[1], -20),
      'mechanism seated by its anchor ' + mn + ' ' + mx
    );
    [mn, mx] = bb(skinMeshes('el.frame.1'));
    ok(near(mn[2], -42) && near(mx[2], 42) && near(mn[0], -42), 'frame seated by its box ' + mn + ' ' + mx);
    const d = addEnt({ type: 'dev', kind: 'sock1', blk: defBlk('sock1'), p: P(0, 0), rot: 0, z: 300, layer: S.cur });
    sceneState.raw = true;
    const tagsOf = e => blkMeshes(e).raw.map(m => m.tag || '');
    ok(!tagsOf(d).some(t => /Своя серия/.test(t)), 'factory series keeps factory graphics');
    onBlockFieldSet(d, 'blk.series', SER_OWN);
    d.blk.series = SER_OWN;
    blkNorm(d.blk);
    ok(serKey(d.blk) === 'own', 'own series stays after normalising: ' + d.blk.series);
    let tg = tagsOf(d);
    ok(
      tg.some(t => /^Рамка · Своя серия/.test(t)) && tg.some(t => /Розетка.*· Своя серия/.test(t)),
      'own models in the block ' + tg
    );
    ok(!tg.some(t => /Суппорт|AtlasDesign/.test(t)), 'no factory parts where a model stands ' + tg);
    // the model stands at the post: block centre z = 300
    const post = blkMeshes(d).raw.filter(m => /Розетка/.test(m.tag || ''));
    [mn, mx] = bb(post);
    ok(near(mn[2], 272) && near(mx[2], 328) && near(mn[0], -28), 'model at the post ' + mn + ' ' + mx);
    // a 3-post block: no frame model for 3 posts → the factory frame, mechanisms by their kinds
    const d3 = addEnt({
      type: 'dev',
      kind: 'sock3',
      blk: defBlk('sock3'),
      p: P(1000, 0),
      rot: 0,
      z: 300,
      layer: S.cur
    });
    d3.blk.series = SER_OWN;
    d3.blk.posts = 3;
    d3.blk.mods = ['s', 'sw1', 'rj'];
    blkNorm(d3.blk);
    tg = tagsOf(d3);
    ok(
      tg.some(t => /Рамка AtlasDesign/.test(t)) && tg.filter(t => /· Своя серия/.test(t)).length >= 1,
      'mixed block ' + tg
    );
    // the specification names the own series
    const rows = [];
    blkSpec(d, (S_, k, def, f) => rows.push(def.name));
    ok(
      rows.some(r => /Своя серия/.test(r)),
      'spec ' + rows
    );
    skinsName('Моя серия X');
    ok(
      tagsOf(d).some(t => /Моя серия X/.test(t)),
      'series name'
    );
    // turn, mirror, scale, shift, fit
    skinSet('el.frame.1', { asset: 'f1', rot: 90, scale: 2, dz: 10, flip: true });
    [mn, mx] = bb(skinMeshes('el.frame.1'));
    ok(
      near(mx[0] - mn[0], 168) && near(mx[2] - mn[2], 168) && near((mn[2] + mx[2]) / 2, 10),
      'turned and scaled ' + mn + ' ' + mx
    );
    const f = skinFit('el.frame.1', skinGet('el.frame.1'));
    ok(near(f.fit, 85 / 84, 0.02), 'fit ' + f.fit);
    // 2. a fixture: the model replaces the graphics, the pipes go to its anchors
    const K = FIXK.sink;
    const sink = addEnt({
      type: 'fix',
      kind: 'sink',
      p: P(3000, 0),
      rot: 0,
      z: 0,
      cfg: K.cfg ? K.cfg() : {},
      layer: ensureLayer('Сантехника')
    });
    const p0 = portsOf(sink).map(q => [q.s, Math.round(q.p.x), Math.round(q.p.y), Math.round(q.z)]);
    boxAsset(
      's1',
      [-300, -450, 0, 300, 0, 850],
      [
        { k: 'hvs', x: 100, y: -20, z: 500 },
        { k: 'gvs', x: -100, y: -20, z: 500 },
        { k: 'k', x: 0, y: -30, z: 400 }
      ]
    );
    skinSet('fix.sink', { asset: 's1', rot: 180, by: 'bbox' });
    const g = XT.fix.build3(sink).raw;
    ok(g.length === 1 && g[0].tag === K.n, 'fixture graphics replaced ' + g.map(m => m.tag));
    [mn, mx] = bb(g);
    ok(
      near(mx[1] - mn[1], 450) &&
        near(Math.min(Math.abs(mn[1]), Math.abs(mx[1])), 0) &&
        near(mn[2], 0) &&
        near((mn[0] + mx[0]) / 2, 3000),
      'fixture stands at the wall ' + mn + ' ' + mx
    );
    const p1 = portsOf(sink);
    const hv = p1.find(q => q.s === 'hvs'),
      kk = p1.find(q => q.s === 'k');
    ok(
      hv && near(Math.abs(hv.p.x - 3000), 100) && near(Math.abs(hv.p.y), 20) && near(hv.z, 500),
      'water port at the anchor ' + JSON.stringify(hv && [hv.p, hv.z])
    );
    ok(kk && near(kk.p.x, 3000) && near(kk.z, 400), 'drain port at the anchor');
    skinSet('fix.sink', null);
    ok(
      JSON.stringify(portsOf(sink).map(q => [q.s, Math.round(q.p.x), Math.round(q.p.y), Math.round(q.z)])) ===
        JSON.stringify(p0),
      'factory ports are back'
    );
    ok(XT.fix.build3(sink).raw.length > 1, 'factory graphics are back');
    // 3. a manifold part: the model is laid along the run
    const mfe = addEnt({
      type: 'fix',
      kind: 'manifold',
      p: P(6000, 0),
      rot: 0,
      z: 0,
      cfg: mfDefault('water', 'plumber'),
      layer: ensureLayer('Сантехника')
    });
    const n0 = (() => {
      const b = MB();
      mfBuild(b, mfe, {});
      return b.meshes().reduce((s, m) => s + m.pos.length, 0);
    })();
    boxAsset('v1', [0, -15, -15, 60, 15, 15], []);
    skinSet('mf.ball', { asset: 'v1' });
    const b2 = MB();
    mfBuild(b2, mfe, {});
    const n1 = b2.meshes().reduce((s, m) => s + m.pos.length, 0);
    ok(n1 !== n0 && n1 > 0, 'manifold rebuilt with the model ' + n0 + ' → ' + n1);
    for (const m of b2.meshes()) for (let i = 0; i < m.pos.length; i++) ok(isFinite(m.pos[i]), 'finite manifold');
    // a deleted model: the slot falls back to the factory graphics
    ASSETS.delete('m1');
    ok(!skinGet('el.mech.s') && !tagsOf(d).some(t => /Розетка.*· Моя серия/.test(t)), 'missing model → factory');
    for (const id of ['el.frame.1', 'el.mech.s', 'fix.sink', 'mf.ball']) skinSet(id, null);
    skinsName('Своя серия');
    sceneState.raw = false;
    console.log('ALL OK');
  } catch (err) {
    sceneState.raw = false;
    console.log('ERR', err.stack);
  }
}, 150);
