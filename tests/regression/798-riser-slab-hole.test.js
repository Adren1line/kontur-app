// The riser makes the hole in the slab itself (flag «Отверстие в плите»): sewer riser, water risers, vent shaft. The hole is derived (no element):
// in the slab of its own floor and in the slab above, by height; follows the riser, the gap, the flag; no second hole where there is an opening already;
// a project saved earlier (no flag) is unchanged; the floor cut and the plan symbol.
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
    const ext = h => {
      const xs = h.map(p => p.x),
        ys = h.map(p => p.y);
      return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    };
    const mid = h => [h.reduce((s, p) => s + p.x, 0) / h.length, h.reduce((s, p) => s + p.y, 0) / h.length];
    const big = z => [P(-6000, -6000), P(12000, -6000), P(12000, 9000), P(-6000, 9000)];
    const lo = LV().cur;
    const slab1 = addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    // an old project: the riser has no flag
    const rk = addEnt({
      type: 'fix',
      kind: 'riserK',
      p: P(1000, 1000),
      rot: 0,
      z: 0,
      cfg: FIXK.riserK.cfg(),
      layer: 'Сантехника'
    });
    ok(JSON.stringify(Object.keys(FIXK.riserK.cfg())) === '["y","top","rev","tees"]', 'default cfg unchanged');
    ok(FIXK.riserK.cfgNew().slabHole === true && FIXK.riserW.cfgNew().slabHole === true, 'new risers: flag on');
    ok(slabHoles(slab1).length === 0, 'no flag, no hole');
    ok(!CUTK['fix:riserK'](rk, 'floor'), 'no flag, no floor cut');
    const up = addLevel({});
    const slab2 = addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    ok(slabHoles(slab2).length === 0, 'old project: no hole above');
    switchLevel(lo, true);
    // flag on: the own slab and the slab of the upper floor
    rk.cfg.slabHole = true;
    documentState.docVer++;
    const h1 = slabHoles(slab1);
    ok(h1.length === 1, 'hole in the slab of its floor ' + h1.length);
    const [w, d] = ext(h1[0]);
    ok(Math.abs(w - 150) <= 2 && Math.abs(d - 150) <= 2, 'Ø110 + 2×20 = Ø150: ' + w + '×' + d);
    ok(
      Math.abs(mid(h1[0])[0] - 1000) < 2 && Math.abs(Math.abs(mid(h1[0])[1] - 1000) - 80) < 2,
      'on the axis of the riser ' + mid(h1[0])
    );
    const h2 = withLevel(up.id, () => slabHoles(slab2));
    ok(h2.length === 1, 'hole in the slab of the upper floor ' + h2.length);
    ok(slabRiserHoles(slab1).length === 1, 'plan symbol list');
    ok(CUTK['fix:riserK'](rk, 'floor') && CUTK['fix:riserK'](rk, 'floor').length >= 3, 'floor cut');
    // follows the riser: move, gap, flag
    rk.p = P(2000, 1500);
    rk.cfg.holeGap = 30;
    documentState.docVer++;
    const h3 = slabHoles(slab1)[0];
    ok(Math.abs(ext(h3)[0] - 170) <= 2 && Math.abs(mid(h3)[0] - 2000) < 2, 'moved, gap 30: ' + ext(h3) + ' ' + mid(h3));
    const key = JSON.stringify(XT.slab.k3(slab1));
    rk.p = P(2100, 1500);
    ok(JSON.stringify(XT.slab.k3(slab1)) !== key, 'the slab model key follows the hole');
    rk.p = P(2000, 1500);
    // a riser that does not reach the upper slab: no hole there
    rk.cfg.top = 1000;
    documentState.docVer++;
    ok(
      withLevel(up.id, () => slabHoles(slab2)).length === 0 && slabHoles(slab1).length === 1,
      'height: only the own slab'
    );
    rk.cfg.top = 0;
    // an opening of the same place: no second hole
    const sh = lvPush(up.id, {
      type: 'shole',
      shape: 'round',
      d: 170,
      w: 100,
      h: 100,
      rot: 0,
      p: P(2000, 1420),
      sleeve: true,
      fire: false,
      rlk: 1
    });
    ok(withLevel(up.id, () => slabHoles(slab2)).length === 1, 'opening + riser = one hole');
    ok(withLevel(up.id, () => slabRiserHoles(slab2)).length === 0, 'the opening is drawn by itself, not twice');
    lvErase(up.id, [sh.id]);
    ok(withLevel(up.id, () => slabHoles(slab2)).length === 1, 'the opening removed, the riser still holes');
    // the flag off, the riser removed
    rk.cfg.slabHole = false;
    documentState.docVer++;
    ok(slabHoles(slab1).length === 0 && withLevel(up.id, () => slabHoles(slab2)).length === 0, 'flag off: no holes');
    rk.cfg.slabHole = true;
    S.ents.splice(S.ents.indexOf(rk), 1);
    documentState.docVer++;
    ok(slabHoles(slab1).length === 0, 'riser deleted: no hole');
    // water risers: close — one rectangle, far apart — two circles
    const rw = addEnt({
      type: 'fix',
      kind: 'riserW',
      p: P(4000, 1000),
      rot: 0,
      z: 0,
      cfg: Object.assign(FIXK.riserW.cfg(), FIXK.riserW.cfgNew(), { y: 0, gap: 100 }),
      layer: 'Сантехника'
    });
    let hw = slabHoles(slab1);
    ok(hw.length === 1, 'water pair: one hole ' + hw.length);
    ok(
      Math.abs(ext(hw[0])[0] - (100 + 80)) <= 1 && Math.abs(ext(hw[0])[1] - 80) <= 1,
      'rectangle over both ' + ext(hw[0])
    );
    rw.cfg.gap = 400;
    rw.cfg.nodes = [riserNodeDef('hvs', -200), riserNodeDef('gvs', 200)];
    documentState.docVer++;
    hw = slabHoles(slab1);
    ok(hw.length === 2 && Math.abs(ext(hw[0])[0] - 80) <= 2, 'far apart: two circles ' + hw.length);
    // vent shaft
    const vs = addEnt({
      type: 'vshaft',
      ...vsDefaults('galv'),
      slabHole: true,
      p: P(7000, 1000),
      rot: 0,
      host: null,
      layer: ensureLayer('Вентиляция')
    });
    const hv = slabHoles(slab1).filter(h => Math.abs(mid(h)[0] - 7000) < 400);
    ok(hv.length === 1, 'shaft: one hole');
    const so = ext(XT.vshaft.sample(vs));
    ok(
      Math.abs(ext(hv[0])[0] - (so[0] + 40)) <= 1 && Math.abs(ext(hv[0])[1] - (so[1] + 40)) <= 1,
      'shaft + 20 per side ' + ext(hv[0]) + ' ' + so
    );
    vs.slabHole = false;
    documentState.docVer++;
    ok(
      slabHoles(slab1).every(h => Math.abs(mid(h)[0] - 7000) > 400),
      'shaft flag off'
    );
    // the hole is not made through an edge of the slab (partly outside): like an opening, skipped
    const edge = addEnt({
      type: 'fix',
      kind: 'riserK',
      p: P(11990, 1000),
      rot: 0,
      z: 0,
      cfg: Object.assign(FIXK.riserK.cfg(), FIXK.riserK.cfgNew()),
      layer: 'Сантехника'
    });
    ok(
      slabHoles(slab1).every(h => mid(h)[0] < 11000),
      'on the edge: no hole'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 80);
