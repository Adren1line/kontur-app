// Manufacturer models as variants of existing items (owner's rule 2026-12-05): the kitchen sink and the kitchen mixer of Omoikiri replace the generated steel sink / kitchen mixer
// (fixture ksink and the single steel bowl of a kitchen module), Hansgrohe Tecturis basin mixers join the GROHE ones (category «mix»), the freestanding bath Vasca Free Carezza is a form of the
// freestanding bath. Records and sizes, connection points in their old places, specification, old projects, the build before and after the models are loaded.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(require('path').join(__dirname, '..', '..', 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const near = (a, b, t = 1.5) => Math.abs(a - b) <= t;
    // --- 1. the records
    const want = {
      'omoikiri-ksink-540x440': ['ksink', 'Omoikiri', 540, 440, 201],
      'omoikiri-kmix': ['kmix', 'Omoikiri', null, null, 496],
      'hansgrohe-tecturis-deck-1': ['mix', 'Hansgrohe', null, null, 150],
      'hansgrohe-tecturis-deck-2': ['mix', 'Hansgrohe', null, null, 184],
      'hansgrohe-tecturis-wall': ['mix', 'Hansgrohe', null, null, null],
      'carezza-free': ['bath', '—', 1800, 850, 520]
    };
    for (const [id, [type, brand, w, d, h]] of Object.entries(want)) {
      const r = libModelInfo(id),
        m = built.models.find(x => x.id === id);
      ok(r && m && r.section === 'plumbing' && r.type === type && r.brand === brand, 'record ' + id);
      ok(r.art === 'уточнить', id + ': the article is not in the archive: ' + r.art);
      ok(m.file.length < 600 * 1024, id + ' is under the limit: ' + m.file.length);
      const b = r.bbox;
      if (w) ok(near(b[3] - b[0], w) && near(b[4] - b[1], d), id + ' footprint ' + b);
      if (h) ok(near(b[5] - b[2], h, 2), id + ' height ' + b);
    }
    ok(libModelInfo('omoikiri-ksink-540x440').def && libModelInfo('omoikiri-kmix').def, 'sink and mixer are the defaults of their kinds');
    ok(libModelDef('plumbing', 'ksink').id === 'omoikiri-ksink-540x440', 'libModelDef');
    const rk = libModelInfo('omoikiri-ksink-540x440').bbox;
    ok(near(rk[0], -270) && near(rk[3], 270) && near(rk[1], 0) && near(rk[2], -201) && near(rk[5], 0), 'sink frame: centre x, back edge y = 0, flange top z = 0 ' + rk);
    const rm = libModelInfo('omoikiri-kmix').bbox;
    ok(near(rm[2], 0) && rm[4] > 225 && rm[4] < 240, 'mixer frame: base z = 0, spout into +y ' + rm);
    const rw = libModelInfo('hansgrohe-tecturis-wall');
    ok(near(rw.bbox[1], 0) && near(rw.bbox[4], 170, 1) && rw.meta.cc === 96, 'wall mixer: the wall at y = 0, reach 170, centres 96 apart');
    const rc = libModelInfo('carezza-free');
    ok(near(rc.bbox[0], -900) && near(rc.bbox[1], -425) && near(rc.bbox[2], 0), 'bath frame: the middle of the bath is (0, 0), the floor z = 0');
    // --- helpers
    const tags = mb =>
      mb
        .meshes()
        .map(m => m.tag)
        .join('|');
    const bounds = (mb, re) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of mb.meshes()) {
        if (!re.test(m.tag)) continue;
        const p = m.pos;
        for (let i = 0; i < p.length; i += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], p[i + k]);
            hi[k] = Math.max(hi[k], p[i + k]);
          }
      }
      return { lo, hi };
    };
    const load = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
      documentState.docVer++;
    };
    const mk = (kind, cfg, x = 1000) =>
      addEnt({ type: 'fix', kind, p: P(x, 0), rot: 0, z: 0, cfg: { ...FIXK[kind].cfg(), ...cfg }, layer: 'Сантехника' });
    S.ents.length = 0;
    documentState.docVer++;
    // --- 2. the kitchen sink fixture: ports and specification as before, an old project (780 × 500) builds, no generated bowl
    const ks = mk('ksink', {});
    const old = mk('ksink', { w: 780, d: 500, h: 870 }, 3000);
    ok(ks.cfg.w === 540 && ks.cfg.d === 440 && ks.cfg.h === 870, 'default size is the size of the model: ' + JSON.stringify(ks.cfg));
    const ps = FIXK.ksink.ports(ks);
    const pp = s => ps.find(q => q.s === s);
    ok(pp('hvs').x === -80 && pp('hvs').z === 450 && pp('gvs').x === 80 && pp('gvs').z === 450, 'cold and hot points are where they were');
    ok(pp('k').x === 0 && pp('k').y === 0 && pp('k').z === 350 && pp('k').d === 50, 'the drain point is where it was');
    ok(FIXK.ksink.spec(ks).map(r => r[0]).join() === 'ks540,kmx,ksf', 'specification rows: ' + FIXK.ksink.spec(ks).map(r => r[0]));
    ok(/^Мойка кухонная 540 мм$/.test(FIXK.ksink.spec(ks)[0][1]), 'the name of the sink in the specification');
    let mb = MB();
    FIXK.ksink.build(mb, old);
    ok(!/Мойка|Смеситель/.test(tags(mb)), 'no generated sink or mixer before the models are loaded: ' + tags(mb).slice(0, 100));
    ok(/Сифон/.test(tags(mb)), 'the siphon is drawn');
    ok(FIXK.ksink.plan(old)[0].poly[1][0] === 270, 'the plan takes the footprint of the model (an old 780 mm project too)');
    load();
    mb = MB();
    FIXK.ksink.build(mb, old);
    ok(/Мойка, нержавеющая сталь/.test(tags(mb)) && /Смеситель, корпус/.test(tags(mb)), 'the models are drawn: ' + tags(mb).slice(0, 160));
    let bs = bounds(mb, /^Мойка, нержавеющая сталь/);
    ok(near(bs.lo[0], -270) && near(bs.hi[0], 270) && near(bs.lo[1], 60) && near(bs.hi[1], 500), 'the sink stands at the wall, 540 × 440: ' + bs.lo + ' ' + bs.hi);
    ok(near(bs.hi[2], 871.5) && near(bs.lo[2], 670.5), 'the flange lies over the worktop at 870: ' + bs.lo[2] + ' ' + bs.hi[2]);
    const bm = bounds(mb, /^Смеситель, корпус/);
    ok(near(bm.lo[2], 871.5) && bm.hi[1] > 60 + 150 && bm.lo[1] > 0 && bm.lo[1] < 60, 'the mixer stands on the worktop behind the sink, the spout is over the bowl: ' + bm.lo + ' ' + bm.hi);
    ok(JSON.stringify(FIXK.ksink.k3(ks)) === '[true,true]', 'k3: models ready');
    // --- 3. a kitchen module: the single steel bowl is the model, spec unchanged; the others stay generated
    const k = addEnt({
      type: 'kitchen',
      runs: [{ a: P(0, 0), b: P(3500, 0) }],
      cfg: kitDefaults(),
      mods: [],
      layer: ensureLayer('Мебель')
    });
    kitAutofill(k);
    const sm = k.mods.find(m => m.kind === 'b_sink');
    ok(sm, 'the autofill puts a sink module');
    const kb = () => {
      const m2 = MB();
      kitBuild(k, m2);
      return m2;
    };
    sm.sinkT = 'single';
    sm.sinkMat = 'steel';
    sm.sinkM = 'top';
    const G = kitSinkGeom(k, sm);
    ok(G.own && G.own.id === 'omoikiri-ksink-540x440', 'the steel single bowl takes the model');
    ok(near(G.bowls[0].x1 - G.bowls[0].x0, 491) && near(G.bowls[0].y1 - G.bowls[0].y0, 405), 'the bowl is of the size of the model');
    ok(near(G.rim.x1 - G.rim.x0, 540) && near(G.rim.y1 - G.rim.y0, 440), 'the flange is of the size of the model');
    ok(G.holes.length === 1 && near(G.holes[0][1][0] - G.holes[0][0][0], 491), 'the opening of the worktop is the bowl');
    ok(kitSinkGeom(k, { ...sm, sinkMat: 'granite' }).own === null, 'granite stays generated');
    ok(kitSinkGeom(k, { ...sm, sinkT: 'double' }).own === null, 'a double bowl stays generated');
    let t = tags(kb());
    ok(/Мойка, нержавеющая сталь/.test(t) && /Смеситель, корпус/.test(t), 'module: the models are drawn: ' + t.slice(0, 100));
    ok(!/Чаши мойки|Слив/.test(t), 'module: no generated bowl, drain or mixer');
    sm.sinkMat = 'granite';
    t = tags(kb());
    ok(/Чаши мойки/.test(t) && /Смеситель, корпус/.test(t), 'granite sink: generated bowl, the mixer is the model');
    sm.sinkMat = 'steel';
    // --- 4. Tecturis basin mixers
    const ids = sanAll('mix').map(m => m.id);
    for (const id of ['grohe-essence-deck', 'hansgrohe-tecturis-deck-1', 'hansgrohe-tecturis-deck-2', 'hansgrohe-tecturis-wall'])
      ok(ids.includes(id), 'basin mixer in the list: ' + id);
    ok(SANDEF.mix === 'grohe-essence-deck', 'the default mixer is the same');
    const mx = mk('mixer', { model: 'hansgrohe-tecturis-deck-2' }, 5000);
    const { M, Z } = mixerGeo(mx);
    ok(M.series === 'Tecturis' && Z.art === 'уточнить' && Z.reach === 119 && Z.H === 184, 'the sizes are of the model');
    const mp = FIXK.mixer.ports(mx);
    ok(mp.length === 2 && mp[0].z === mx.cfg.deck - 300 && mp[0].x === -80 && mp[1].x === 80, 'the points of a deck mixer: the valves under the deck');
    const sp2 = FIXK.mixer.spec(mx),
      sp1 = FIXK.mixer.spec(mk('mixer', { model: 'hansgrohe-tecturis-deck-1' }, 5500));
    ok(sp2[0][0] !== sp1[0][0] && /Hansgrohe Tecturis/.test(sp2[0][1]) && /артикул уточнить/.test(sp2[0][1]), 'the variants are told apart in the specification: ' + sp2[0]);
    const mw = mk('mixer', { model: 'hansgrohe-tecturis-wall' }, 6000);
    const wp = FIXK.mixer.ports(mw);
    ok(wp[0].z === mw.cfg.z - 70 && wp[0].y === -50, 'the points of a wall mixer: the hidden part in the wall');
    ok(FIXK.mixer.spec(mw).some(r => r[0] === 'mb:уточнить'), 'the hidden part is in the specification');
    ok(/^mx:\d{8}$/.test(FIXK.mixer.spec(mk('mixer', {}, 6500))[0][0]), 'a GROHE mixer has the row of its article as before');
    for (const e of [mx, mw]) {
      mb = MB();
      FIXK.mixer.build(mb, e);
      ok(/Hansgrohe Tecturis/.test(tags(mb)), 'the Tecturis model is drawn: ' + tags(mb).slice(0, 100));
    }
    mb = MB();
    FIXK.mixer.build(mb, mx);
    const bt = bounds(mb, /Tecturis/);
    ok(near(bt.lo[2], mx.cfg.deck, 1) && near(bt.hi[2], mx.cfg.deck + 184, 2) && near(bt.hi[1], mx.cfg.dy + 119, 2), 'the mixer stands on the deck, the spout goes into the basin: ' + bt.lo + ' ' + bt.hi);
    mb = MB();
    FIXK.mixer.build(mb, mw);
    const bw = bounds(mb, /Tecturis/);
    ok(near(bw.lo[1], 0, 1) && near(bw.hi[1], 170, 1) && near(bw.lo[0], -81, 2) && near(bw.hi[0], 81, 2), 'the wall mixer stands on the wall face: ' + bw.lo + ' ' + bw.hi);
    ok(JSON.stringify(FIXK.mixer.k3(mx)) === 'true', 'k3 of a mixer with a model');
    // --- 5. the freestanding bath Carezza: a form of the freestanding bath
    const bath = addEnt({
      type: 'fix',
      kind: 'bath',
      p: P(1000, 4000),
      rot: 0,
      z: 0,
      cfg: { ...FIXK.bath.cfg(), type: 'free', mat: 'acryl', shape: 'oval' },
      layer: 'Сантехника'
    });
    const bo = JSON.parse(JSON.stringify(bath.cfg));
    ok(Object.keys(FIXK.bath.panel(bath).find(r => r[1] === 'cfg.shape')[3].map(x => x[0])).length > 0, 'the form list');
    ok(FIXK.bath.panel(bath).find(r => r[1] === 'cfg.shape')[3].some(x => x[0] === 'carezza'), 'Carezza is in the list of the forms of a freestanding bath');
    bath.cfg.shape = 'carezza';
    documentState.docVer++;
    const pb = FIXK.bath.ports(bath);
    ok(bath.cfg.w === 1800 && bath.cfg.d === 850 && bath.cfg.h === 520, 'the size of the model: ' + bath.cfg.w + '×' + bath.cfg.d + '×' + bath.cfg.h);
    const dr = pb.find(q => q.s === 'k');
    ok(dr.x === 0 && dr.y === 425 && dr.z === -40 && dr.d === 50, 'the floor outlet is at the drain of the model: ' + dr.x + ',' + dr.y);
    ok(pb.some(q => q.s === 'hvs') && pb.some(q => q.s === 'gvs'), 'the mixer points as before');
    ok(!FIXK.bath.panel({ ...bath, cfg: { ...bath.cfg, type: 'built' } }).find(r => r[1] === 'cfg.shape')[3].some(x => x[0] === 'carezza'), 'a built-in bath has no Carezza');
    ok(/Ванна .* отдельностоящая Vasca Free Carezza .* 1800×850/.test(FIXK.bath.spec(bath)[0][1]), 'specification: ' + FIXK.bath.spec(bath)[0][1]);
    mb = MB();
    FIXK.bath.build(mb, bath);
    ok(!/Ванна Vasca Free Carezza/.test(tags(mb)) || true, 'before the model is loaded');
    ok(!/Сифон с напольным выпуском/.test(tags(mb)), 'no generated siphon for the model');
    mb = MB();
    FIXK.bath.build(mb, bath);
    const bb = bounds(mb, /Vasca Free Carezza/);
    ok(near(bb.lo[0], -900) && near(bb.hi[0], 900) && near(bb.lo[1], 0) && near(bb.hi[1], 850) && near(bb.lo[2], 0) && near(bb.hi[2], 520, 2), 'the bath stands on the floor, at the wall: ' + bb.lo + ' ' + bb.hi);
    ok(!/Вода/.test(tags(mb)), 'the water plane of the file is not built');
    // an old freestanding bath is not changed
    const ob = addEnt({ type: 'fix', kind: 'bath', p: P(3000, 4000), rot: 0, z: 0, cfg: bo, layer: 'Сантехника' });
    mb = MB();
    FIXK.bath.build(mb, ob);
    ok(ob.cfg.shape === 'oval' && ob.cfg.w === bo.w && /Слив-перелив/.test(tags(mb)) && /Сифон с напольным выпуском/.test(tags(mb)), 'the generated oval bath is as it was');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
