// A junction box without a single cable is drawn in 3D; one element that fails to build never stops the 3D of the rest
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    S.ceil = 2700;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const wt = S.wtypes[0].id;
    addEnt({ type: 'wall', a: P(0, 0), b: P(5000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    for (const kind of ['jbox', 'jboxc']) {
      const d = addEnt({ type: 'dev', kind, p: P(1000 + (kind === 'jbox' ? 0 : 800), 150), rot: 0, z: 1500, layer: 'Электрика' });
      documentState.docVer++;
      const B = jbOfDev(d);
      ok(B && B.inc.length === 0 && B.series, kind + ': the empty box is listed');
      const g = DEVK[kind].mesh(d);
      ok(g, kind + ': the empty box has a 3D model');
    }
    const sw = addEnt({ type: 'dev', kind: 'socket', p: P(3000, 150), rot: 0, z: 300, layer: 'Электрика' });
    changed();
    if (!V3.inited) init3D();
    // one element fails: the others are built, a warning goes to the console
    const keep = XT.wall.build3;
    const bad = addEnt({ type: 'dev', kind: 'jbox', p: P(2000, 150), rot: 0, z: 1500, layer: 'Электрика' });
    const was = DEVK.jbox.mesh;
    DEVK.jbox.mesh = e => {
      if (e.id === bad.id) throw new Error('boom');
      return was(e);
    };
    const warn = console.warn;
    let w = 0;
    console.warn = () => w++;
    documentState.docVer++;
    sync3D(true);
    console.warn = warn;
    DEVK.jbox.mesh = was;
    ok(w >= 1, 'a warning for the broken element');
    ok(V3.objs.has(sw.id), 'the rest of the scene is built');
    ok(!V3.objs.has(bad.id), 'the broken element is skipped');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
