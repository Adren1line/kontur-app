// W12. TECE in the catalog: only what is loaded by the maker's models. The choice of an installation holds only the records with a model (9300000, 9300001, 9300040, 9300079); the records 9300302 and 9400400 (drawn by
// the program) are out; an older project with them opens: the installation gets the loaded record (9300000, the same 1120 mm) with the remark; the parametric module «tecemod» becomes «Вывод воды со стены» (the module 9310000 /
// the bar for a mixer); the spec of the replaced element has the TECE row of the loaded record.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    // --- 1. the choice: every TECE installation has a model of the maker
    const tece = sanAll('inst').filter(m => m.brand === 'TECE');
    ok(
      tece.length >= 4 && tece.every(m => m.model && /^tece-\d+$/.test(m.model)),
      'TECE in the choice: ' + tece.map(m => m.id + ':' + m.model)
    );
    ok(!sanAll('inst').some(m => /9300302|9400400/.test(m.id)), 'the drawn records are out');
    ok(
      !/'tecemod'/.test(
        require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'src', 'ui', 'menubar.js'), 'utf8')
      ),
      'no «Модуль TECEprofil» in the insert menu'
    );
    // --- 2. an older project: installations and modules
    const gb = addEnt({
      type: 'wall',
      a: P(-500, 0),
      b: P(6500, 0),
      th: 200,
      h: 2700,
      z: 0,
      wt: 'wt_gb',
      layer: 'Стены'
    });
    const wi = (id, x) =>
      addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: P(x, -100),
        rot: 0,
        host: gb.id,
        z: 0,
        cfg: { ...FIXK.wcinst.cfg(), inst: id },
        layer: 'Сантехника'
      });
    const a = wi('tece-9300302', 500),
      b = wi('tece-9400400', 1500),
      c = wi('tece-9300001', 2500);
    const mod = (cfg, x) =>
      addEnt({
        type: 'fix',
        kind: 'tecemod',
        p: P(x, -100),
        rot: 0,
        host: gb.id,
        z: 0,
        cfg: { ...FIXK.tecemod.cfg(), ...cfg },
        layer: 'Сантехника'
      });
    const m1 = mod({ type: 'sink' }, 3500),
      m2 = mod({ type: 'mixer', mz: 1100 }, 4500);
    restore(snapshot());
    const E = id => S.ents.find(e => e.id === id);
    ok(E(a.id).cfg.inst === 'tece-9300000' && E(a.id).cfg.migFrom === 'tece-9300302', '9300302 → 9300000');
    ok(E(b.id).cfg.inst === 'tece-9300000' && E(b.id).cfg.migFrom === 'tece-9400400', '9400400 → 9300000');
    ok(E(c.id).cfg.inst === 'tece-9300001' && !E(c.id).cfg.migFrom, 'the loaded record is not touched');
    ok(
      instGeo(E(a.id)).M.id === 'tece-9300000' && instGeo(E(a.id)).M.H === 1120,
      'the replacement is the loaded 1120 mm one'
    );
    ok(sanM('tece-9300302', 'inst').id === 'tece-9300000', 'sanM replaces a retired id');
    const w1 = E(m1.id),
      w2 = E(m2.id);
    ok(
      w1.kind === 'wout' &&
        w1.cfg.use === 'basin' &&
        w1.cfg.mode === 'mod' &&
        w1.cfg.mod === '9310000' &&
        w1.cfg.migFrom === 'tecemod',
      'module → wout, module 9310000'
    );
    ok(
      w2.kind === 'wout' && w2.cfg.mode === 'bar' && w2.cfg.h === 1100,
      'mixer module → wout on the bar at its height'
    );
    ok(w1.host === gb.id && w1.p.x === 3500 && w2.p.x === 4500, 'position and host are kept');
    // --- 3. the remark and the spec
    const msg = id => validate().filter(i => i.id === id && /больше нет в каталоге/.test(i.msg));
    ok(
      msg(a.id).length === 1 && /tece-9300302/.test(msg(a.id)[0].msg) && /9300000/.test(msg(a.id)[0].msg),
      'the remark for the installation: ' + msg(a.id).map(i => i.msg)
    );
    ok(msg(w1.id).length === 1 && /tecemod/.test(msg(w1.id)[0].msg), 'the remark for the module');
    ok(!msg(c.id).length, 'no remark for a loaded record');
    const spec = e => JSON.stringify(FIXK[e.kind].spec(e));
    ok(/9300000/.test(spec(E(a.id))), 'the spec of the replaced installation: the loaded article');
    ok(!/9300302|9400400/.test(spec(E(a.id))), 'no retired article in the spec');
    // the build of the replaced elements does not fail
    for (const e of [E(a.id), E(b.id), w1, w2]) FIXK[e.kind].build(MB(), e);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
