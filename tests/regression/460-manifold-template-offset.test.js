// Collector node: a template laid over a node made as another type takes the offset from the wall of its own type (a water template over a floor-heating node
// no longer sinks the parts into the wall), and a template that needs power puts the 230 V socket next to the node.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 900)), 'wall');
    const mk = cfg =>
      addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg, layer: ensureLayer('Сантехника') });
    const wallMsg = e => validate().filter(i => i.id === e.id && /заходят в стену/.test(i.msg)).length;
    let n = 0;
    for (const from of ['ufh', 'heat', 'water'])
      for (const type of Object.keys(MFP))
        for (const preset of Object.keys(MFP[type])) {
          const e = mk(mfTemplateCfg(from, 'plumber', Object.keys(MFP[from])[0]));
          mfMigrate(e);
          const z0 = e.cfg.z;
          mpDo(e, () => mpApplyTemplate(e, type, 'plumber', preset, true));
          const fresh = mfTemplateCfg(type, 'plumber', preset);
          ok(e.cfg.dy === fresh.dy, `${from}→${type}/${preset}: dy ${e.cfg.dy} vs ${fresh.dy}`);
          ok(e.cfg.z === z0, 'height kept');
          ok(wallMsg(e) === 0, `${from}→${type}/${preset}: parts inside the wall`);
          if (MFP[type][preset].power) ok(mfSock(e), `${from}→${type}/${preset}: no socket`);
          const off = validate().filter(i => i.id === e.id && /нужно питание/.test(i.msg)).length;
          ok(off === 0, `${from}→${type}/${preset}: false «needs power»`);
          n++;
          S.ents.splice(S.ents.indexOf(e), 1);
        }
    ok(n === 30, 'variants ' + n);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 150);
