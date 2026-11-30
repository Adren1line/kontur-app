// v59.50: a built-in bath right at the walls — the wall finish comes down onto the rim, the joint is sealed
// (silicone or a bath border); quantities by the real contact length with the walls
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const W = (a, b, th) => {
      const w = { type: 'wall', id: S.nextId++, a, b, th, h: 2700, z: 0, wt, layer: 'Стены' };
      S.ents.push(w);
      return w;
    };
    W(P(0, 0), P(4000, 0), 200);
    W(P(0, 0), P(0, 2500), 200);
    W(P(1800, 100), P(1800, 1600), 100);
    changed();
    // the niche between the walls: 100 … 1750 (1650 mm), depth 750
    const pl = placeOnWall(P(925, 380), 'wall');
    const e = { type: 'fix', kind: 'bath', id: S.nextId++, p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: Object.assign(FIXK.bath.cfg(), { w: 1650 }), layer: 'Сантехника' };
    S.ents.push(e);
    changed();
    const C = bathWallContacts(e);
    const L = C.reduce((a, c) => a + c.len, 0);
    ok(C.length === 3 && Math.abs(L - (1650 + 750 + 750)) < 40, 'contacts: back + two ends: ' + C.length + ' ' + L);
    const spec = () => FIXK.bath.spec(e);
    let r = spec();
    ok(r.some(x => x[0] === 'bsil' && x[2] === 1), 'silicone tube: ' + JSON.stringify(r.find(x => x[0] === 'bsil')));
    ok(r.some(x => x[0] === 'bph' && Math.abs(x[2] - 3.2) < 0.15), 'tape by the contact: ' + JSON.stringify(r.find(x => x[0] === 'bph')));
    e.cfg.seal = 'border';
    r = spec();
    ok(r.some(x => x[0] === 'bbrd' && x[2] === 2), 'border pieces 1.85 m: ' + JSON.stringify(r.find(x => x[0] === 'bbrd')));
    ok(build3(e), '3D with the border');
    e.cfg.seal = 'none';
    ok(!spec().some(x => x[0] === 'bsil'), 'no seal');
    // freestanding: no contact
    e.cfg.type = 'free';
    changed();
    ok(!bathWallContacts(e).length && !spec().some(x => x[0] === 'bph'), 'freestanding');
    e.cfg.type = 'built';
    e.cfg.seal = 'sealant';
    changed();
    ok(build3(e), '3D with silicone');
    ok(FIXK.bath.panel(e).some(f => f[1] === 'cfg.seal'), 'field');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
