// Batch ek3 (owner rule 2026-12-08): the comb bus over the breakers and the cross module from the models, not the drawn graphics: the records of the database, the comb of a run (housing, pins, caps),
// the cross module, the specification (no maker, the internal article — em1), an old project. The terminals N / PE — test 1990.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === id);
      ok(x, 'no source of ' + id);
      const b = baker.buildModel(x.dir, x.json);
      ok(b.kmb.length <= 600 * 1024, id + ' is over 0.6 MB: ' + b.kmb.length);
      libModelInject(id, kmbDecode(ab(b.kmb)));
    };
    // ---- records
    const recs = libModelsOf('electrical', 'din');
    const byId = Object.fromEntries(recs.map(r => [r.id, r]));
    const comb = byId['em-gr-1p'],
      crossRec = byId['em-kr-4p'];
    ok(
      comb && comb.meta.kinds.join() === 'comb' && comb.parts.join() === 'bar,pin,cap',
      'comb: parts ' + (comb && comb.parts)
    );
    ok(
      crossRec && crossRec.art === 'уточнить' && crossRec.meta.mod === MODL.cross.w,
      'cross module: the width of the place = ' + MODL.cross.w
    );
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    const lines = n => [
      mk('main2'),
      ...Array.from({ length: n }, (_, i) => mk('mcb1', [i + 1])),
      mk('nbus'),
      mk('pebus')
    ];
    const P_ = S.x.panel;
    P_.box = 0;
    P_.auto = false;
    const draw = (f, ...a) => {
      const mb = MB();
      f(mb, ...a);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let tris = 0;
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        tris += m.idx || m.index ? (m.idx || m.index).length / 3 : m.pos.length / 9;
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a_ = 0; a_ < 3; a_++)
            ((lo[a_] = Math.min(lo[a_], m.pos[i + a_])), (hi[a_] = Math.max(hi[a_], m.pos[i + a_])));
      }
      return { lo, hi, tris, tags: [...tags] };
    };
    const key = () =>
      dinModelsKey(
        [
          { k: 'cross', w: 4 }
        ],
        lines(8),
        true
      );
    const key0 = key();
    for (const r of recs.filter(r => /^(em-gr|em-kr)/.test(r.id))) load(r.id);
    ok(key() !== key0, 'the key of the 3D of the panel changes when the models are loaded');
    // ---- the comb (em4): the housing stretched over the run, a cap at each end, a pin per pole
    const cb = n => draw(comb3D, 200, 200 + 17.5 * n, 500, -80, 'mcb1');
    const c2 = cb(2),
      c3 = cb(3),
      c4 = cb(4),
      c12 = cb(12),
      c13 = cb(13);
    for (const [c, n] of [
      [c2, 2],
      [c3, 3],
      [c12, 12],
      [c13, 13]
    ]) {
      near(c.lo[0], 200 + 0.1, 0.05, 'comb ' + n + ': from the left end of the run');
      near(c.hi[0], 200 + 17.5 * n - 0.1, 0.05, 'comb ' + n + ': to the right end of the run');
    }
    ok(
      c3.tris > c2.tris &&
        c12.tris > c4.tris &&
        c4.tris - c3.tris === c3.tris - c2.tris + 0 &&
        c13.tris - c12.tris === c4.tris - c3.tris,
      'every pole adds one pin: ' + [c2.tris, c3.tris, c4.tris, c12.tris, c13.tris]
    );
    ok(c2.tags.join() === 'Шина-гребёнка', 'tag of the comb');
    ok(
      c12.lo[2] < 500 + 40.4 && c12.hi[2] > 500 + 40.4 && c12.hi[2] < 500 + 40.4 + 6,
      'the bar lies on the face of the terminals (z = rail + 40.4, the top of the breaker): ' +
        c12.lo[2] +
        '…' +
        c12.hi[2]
    );
    const sb = draw(comb3D, 200, 200 + 17.5 * 4, 500, -80, 'mcb1');
    ok(sb.tris > 0, 'the comb is drawn');
    // the pins (1163): 4 mm wide, 10.5 mm below the housing, one in the top window of every breaker, narrower than it across and along the depth
    {
      load('em-av-1p');
      const pin = libModel('em-gr-1p').parts.pin.flatMap(q =>
        Array.from({ length: q.v.length / 3 }, (_, i) => [q.v[i * 3], q.v[i * 3 + 1], q.v[i * 3 + 2]])
      );
      near(2 * Math.max(...pin.filter(v => v[2] < 0).map(v => Math.abs(v[0]))), 4, 0.05, 'the pin is 4 mm wide');
      near(Math.min(...pin.map(v => v[2])), -10.3, 0.35, 'the tips of the pins under the housing');
      const mb = MB(),
        V = [];
      comb3D(mb, 300, 300 + 17.5 * 3, 500, -80, 'mcb1');
      for (const m of mb.meshes()) for (let i = 0; i < m.pos.length; i += 3) V.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      const low = V.filter(v => v[2] < 500 + 40.4 - 0.5);
      for (let p = 0; p < 3; p++) {
        const w = dinTerminals('mcb1', 300 + 17.5 * p, 17.5, 500, -80)[0].t,
          px = low.filter(v => Math.abs(v[0] - w.x) < w.sx / 2);
        ok(px.length > 0 && px.every(v => Math.abs(v[1] - w.y) <= w.sy / 2 + 0.05), 'a tooth in the window of the pole ' + p);
      }
    }
    // ---- the cross module
    const cr = draw((mb, ...a) => module3D(mb, ...a), 'cross', 100, MODL.cross.w * 17.5, 500, -80, MODL.cross.n);
    near(cr.hi[0] - cr.lo[0], MODL.cross.w * 17.5 - 0.2, 0.3, 'cross module fills its place');
    near(
      cr.hi[1],
      -80 + 70 - libModelInfo('em-kr-4p').meta.rail.y + 4.7,
      0.05,
      'cross module on the rail (the groove floor on the flange faces, the back 4.7 behind them)'
    );
    ok(
      (cr.tris > 300 && cr.tris <= 1500 && cr.tags.join() === 'Модуль: ' + MODL.cross.n) ||
        cr.tags.every(t => /Кросс-модуль/.test(t) || /Модуль/.test(t)),
      'cross module is the model: ' + cr.tris + ' ' + cr.tags
    );
    // em2: the light model keeps the clamps of an old project — four poles, a wire on top and at the bottom of each; nothing of the replaced one is left
    const ct = dinTerminals('cross', 100, MODL.cross.w * 17.5, 500, -80);
    ok(
      ct.length === 4 && ct.every(p => p.t && p.b && p.t.dz === -1 && p.b.dz === 1),
      'four poles with two clamps: ' + JSON.stringify(ct)
    );
    ok(
      ct.every((p, i) => !i || p.b.x > ct[i - 1].b.x + 10),
      'the clamps go left to right'
    );
    ok(!byId['knsh-4x7'], 'the replaced model is gone');
    ok(!cr.tags.includes('Кросс-модуль: шины L1 L2 L3 N'), 'the old drawing is gone');
    // ---- specification: the name, the number of the screws, the internal article
    P_.mods = lines(8);
    P_.mods.push(mk('cross'));
    const rows = specRowsPriced()
      .filter(r => /Щит/.test(r.sec))
      .map(r => r.name);
    ok(
      rows.some(n => /^Кросс-модуль распределительный 100 А, ЭМ-КР-4P-100$/.test(n)),
      'the cross module line'
    );
    ok(
      rows.some(n => /Шина-гребёнка 1P \(комплект\)/.test(n)),
      'the kit line of the comb'
    );
    // ---- an old project: the panel is built, the layout does not overflow
    P_.auto = true;
    buildPanel();
    ok(P_.mods.some(m => m.k === 'nbus') && P_.mods.some(m => m.k === 'pebus'), 'the auto panel has the terminals');
    const L = panelLayout();
    for (const R of L.rowsL)
      for (const it of R.items) ok(it.x + it.w <= L.per + 1e-6, 'the row does not overflow: ' + it.m.k);
    ok(panelMeshes({ z: 1700 }), 'the panel is built with the models');
    // em2: the wires of an old project keep their clamps of the cross module and hit nothing
    P_.auto = false;
    P_.autoW = false;
    P_.cover = false;
    P_.box = 24;
    P_.mods = [
      ['main2', 0],
      ['cross', 0],
      ['cross1', 0],
      ['mcb1', 1],
      ['mcb1', 1]
    ].map(([k, row], i) => ({ id: 'q' + i, k, r: '', g: [], label: '', row }));
    P_.wires = [
      { a: 'q0|0|b', b: 'q1|0|b', c: 'L' },
      { a: 'q0|1|b', b: 'q1|3|b', c: 'N' },
      { a: 'q1|1|b', b: 'q3|0|t', c: 'L' },
      { a: 'q1|2|t', b: 'q2|0|t', c: 'L' }
    ];
    ok(
      panelWires(panelLayout()).length === 4,
      'no wire of the cross module is lost: ' + panelWires(panelLayout()).length
    );
    const cl = panelWireClash();
    ok(!cl.length, 'the wires of the cross module: ' + JSON.stringify(cl).slice(0, 400));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
