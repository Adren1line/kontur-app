// The scene of the tests 1880–1882: a bathroom and a kitchen with a framed partition between them, a manifold, two double outlets on mounting plates, a toilet. K — the functions of the
// program (in the browser — window.__kontur); pipe — the pipe of the outlets: 'pex' or 'ppr'. Returns the ids of the elements.
module.exports = function wa1Scene(K, pipe) {
  const { S, P, addEnt, FIXK } = K;
  window.__legacySample = false;
  S.ents.length = 0;
  if (K.defaultWallTypes) S.wtypes = K.defaultWallTypes();
  const wall = (x0, y0, x1, y1, wt, th) =>
    addEnt({ type: 'wall', a: P(x0, y0), b: P(x1, y1), th, h: 2700, z: 0, wt, layer: 'Стены' });
  const n = wall(0, 3000, 6200, 3000, 'wt_gb', 200);
  wall(0, 0, 6200, 0, 'wt_gb', 200);
  wall(0, 0, 0, 3000, 'wt_gb', 200);
  wall(6200, 0, 6200, 3000, 'wt_gb', 200);
  const m = wall(2600, 0, 2600, 3000, 'wt_c111', 100);
  // the floor: the clicks of the browser test come on it
  addEnt({
    type: 'slab',
    pts: [P(0, 0), P(6200, 0), P(6200, 3000), P(0, 3000)],
    th: 200,
    z: 0,
    layer: 'Перекрытия'
  });
  const fix = (kind, x, y, rot, host, cfg) =>
    addEnt({ type: 'fix', kind, p: P(x, y), rot, z: 0, ...(host ? { host: host.id } : {}), cfg, layer: 'Сантехника' });
  const out = o => ({ ...FIXK.wout.cfg(), ...FIXK.wout.cfgNew(), sew: 0, ...(pipe === 'ppr' ? { pipe: 'ppr', d: 20 } : {}), ...o });
  const r = {
    mf: fix('manifold', 1300, 100, Math.PI, null, K.mfDefault('water')).id,
    basin: fix('wout', 1900, 2900, 0, n, out({ use: 'basin' })).id,
    sink: fix('wout', 2650, 1500, Math.PI / 2, m, out({ use: 'sink' })).id,
    wc: fix('wcinst', 900, 2900, 0, n, FIXK.wcinst.cfg ? { ...FIXK.wcinst.cfg() } : undefined).id
  };
  K.changed();
  return r;
};
