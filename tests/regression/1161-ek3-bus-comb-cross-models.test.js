// Batch ek3 (owner rule 2026-12-08): the models of the panel instead of the drawn graphics of the buses N / PE, the comb bus over the breakers and the cross module.
// Records of the database (IEK ШНИ 6/12/14/20/24, TDM 8 groups, IEK PEN 24, comb 1P, the light cross module em-kr-4p), the choice of the bus by the number of screws, the width of its place, the comb by the number of poles
// of a run (head + periods + tail), the cross module, the stubs until the models are loaded, the specification (no maker, the internal article — em1), an old project.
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
    const SHNI = [6, 12, 14, 20, 24];
    for (const n of SHNI) {
      const r = byId['iek-shni-6x9-' + n];
      ok(
        r && r.brand === 'IEK' && r.art === `ШНИ-6х9-${n}-Д-С`,
        'ШНИ ' + n + ': brand and article from the name of the folder'
      );
      ok(
        r.meta.bus.n === n && r.ports.filter(p => p.s === 'screw').length === n,
        'ШНИ ' + n + ': the screws are the ports'
      );
      ok(r.meta.kinds.join() === 'nbus,pebus', 'ШНИ ' + n + ' kinds');
    }
    const tdm = byId['tdm-bus-n-8x12-8'];
    ok(
      tdm && tdm.brand === 'TDM' && tdm.art === 'уточнить' && tdm.meta.bus.n === 8 && tdm.ports.length === 8,
      'TDM: 8 groups, the article is not invented'
    );
    const pen = byId['iek-pen-ynn11-24-100'];
    ok(
      pen &&
        pen.art === 'YNN11-24-100' &&
        pen.meta.bus.n === 24 &&
        pen.ports.length === 24 &&
        pen.meta.kinds.join() === 'pebus',
      'PEN: 24 screws, only for the PE bus'
    );
    const comb = byId['comb-1p-bus'],
      crossRec = byId['em-kr-4p'];
    ok(
      comb && comb.meta.kinds.join() === 'comb' && comb.parts.join() === 'tooth,head,mid,tail',
      'comb: parts ' + (comb && comb.parts)
    );
    ok(
      crossRec && crossRec.art === 'уточнить' && crossRec.meta.mod === MODL.cross.w,
      'cross module: the width of the place = ' + MODL.cross.w
    );
    // the screws lie along the bar in the order, inside its length; the pitch of the model against the pitch 7 of the old drawing
    for (const r of [...SHNI.map(n => byId['iek-shni-6x9-' + n]), tdm, pen]) {
      const xs = r.ports.map(p => p.p[0]);
      for (let i = 1; i < xs.length; i++)
        ok(xs[i] > xs[i - 1] + 5.9, r.id + ': screws in order, pitch ≥ 6: ' + (xs[i] - xs[i - 1]));
      ok(xs[0] >= -1 && xs[xs.length - 1] <= r.meta.w + 1, r.id + ': the screws are inside the bar');
    }
    // ---- the choice of the bus by the number of screws
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    const lines = n => [
      mk('main2'),
      ...Array.from({ length: n }, (_, i) => mk('mcb1', [i + 1])),
      mk('nbus'),
      mk('pebus')
    ];
    const pickIds = n => {
      const mods = lines(n);
      return [busPick('nbus', mods).id, busPick('pebus', mods).id];
    };
    ok(pickIds(2).join() === 'iek-shni-6x9-6,iek-shni-6x9-6', 'few lines: the smallest bar: ' + pickIds(2));
    ok(
      pickIds(5).join() === 'iek-shni-6x9-6,iek-shni-6x9-6',
      '5 lines: N needs 6 (RCD place 1 + 5), PE 6: ' + pickIds(5)
    );
    ok(pickIds(6).join() === 'tdm-bus-n-8x12-8,tdm-bus-n-8x12-8', '6 lines: 7 screws → TDM 8: ' + pickIds(6));
    ok(pickIds(8).join() === 'iek-shni-6x9-12,iek-shni-6x9-12', '8 lines: 9 screws → ШНИ-12: ' + pickIds(8));
    ok(
      pickIds(12)[0] === 'iek-shni-6x9-14' &&
        pickIds(14)[0] === 'iek-shni-6x9-20' &&
        pickIds(19)[0] === 'iek-shni-6x9-20',
      'the order 14 / 20: ' + pickIds(12) + ' ' + pickIds(14)
    );
    ok(
      pickIds(23)[0] === 'iek-shni-6x9-24' && pickIds(23)[1] === 'iek-pen-ynn11-24-100',
      'the largest: ШНИ-24 for N, PEN for PE: ' + pickIds(23)
    );
    ok(pickIds(40)[0] === 'iek-shni-6x9-24', 'more lines than any bar: the largest (the checks of the panel warn)');
    ok(
      SHNI.map(n => busModules(byId['iek-shni-6x9-' + n])).join() === '1,1,1,1,1' &&
        busModules(tdm) === 1 &&
        busModules(pen) === 10,
      'width of the places, modules: an upright bar (ШНИ, TDM) — the width of its insulator along the rail (12 mm), PEN along the row'
    );
    // the width of the place in the layout of the panel follows the model
    const P_ = S.x.panel;
    P_.box = 0;
    P_.auto = false;
    P_.mods = lines(8);
    const bus = P_.mods.find(m => m.k === 'nbus');
    ok(modW(bus) === 1, 'the place of the bus of 12 screws: one module (upright, the insulator 12 mm): ' + modW(bus));
    P_.mods = lines(3);
    ok(modW(P_.mods.find(m => m.k === 'nbus')) === 1, 'ШНИ-6: 1 module (upright)');
    // ---- the bus in 3D: stub, then the model at its true size, rail seat at yM + 70
    const draw = (f, ...a) => {
      const mb = MB();
      f(mb, ...a);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let tris = 0;
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        tris += (m.idx || m.index || m.pos).length / 3;
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a_ = 0; a_ < 3; a_++)
            ((lo[a_] = Math.min(lo[a_], m.pos[i + a_])), (hi[a_] = Math.max(hi[a_], m.pos[i + a_])));
      }
      return { lo, hi, tris, tags: [...tags] };
    };
    const bar = (id, k = 'nbus') =>
      draw((mb, ...a) => module3D(mb, k, ...a), k, 100, 6 * 17.5, 500, -80, 'x', byId[id]);
    const key = () =>
      dinModelsKey(
        [
          { k: 'nbus', w: 1 },
          { k: 'cross', w: 4 }
        ],
        lines(8),
        true
      );
    const key0 = key();
    const stub = draw((mb, ...a) => module3D(mb, ...a), 'nbus', 100, 6 * 17.5, 500, -80, 'x', byId['iek-shni-6x9-12']);
    ok(stub.tris < 100, 'the stub is a plain block, not the old drawing: ' + stub.tris);
    near(stub.hi[1], -80 + 70, 0.01, 'the stub stands on the rail');
    for (const r of recs.filter(r => r.meta.bus || /^(comb-1p|em-kr)/.test(r.id))) load(r.id);
    ok(key() !== key0, 'the key of the 3D of the panel changes when the models are loaded');
    const spans = {};
    for (const id of [...SHNI.map(n => 'iek-shni-6x9-' + n), 'tdm-bus-n-8x12-8', 'iek-pen-ynn11-24-100']) {
      const n = busModules(byId[id]);
      const r = (spans[id] = draw((mb, ...a) => module3D(mb, ...a), 'nbus', 100, n * 17.5, 500, -80, 'x', byId[id]));
      const rc = busReach(byId[id]);
      if (rc) {
        // upright across the rail: the insulator in the middle of its place, the groove on the axis of the rail, the bar up and down
        near(
          (r.lo[0] + r.hi[0]) / 2,
          100.1 + (n * 17.5 - 0.2) / 2,
          0.3,
          id + ': the insulator in the middle of the place'
        );
        near(r.hi[0] - r.lo[0], byId[id].meta.bh, 0.5, id + ': the width is the thickness of the insulator');
        near(r.hi[2] - 500, rc.up, 0.5, id + ': the top end above the axis of the rail');
        near(500 - r.lo[2], rc.down, 0.5, id + ': the bottom end under the axis of the rail');
      } else {
        near(r.lo[0], 100.1, 0.2, id + ': left edge of the model at the left of the place');
        near(r.hi[0] - r.lo[0], byId[id].meta.w, 0.5, id + ': true size, not stretched');
      }
      ok(r.hi[0] <= 100 + n * 17.5, id + ': inside its place');
      const ry = (byId[id].meta.rail || { y: 0 }).y; // the groove floor on the flange faces (batch dr1)
      ok(
        r.hi[1] <= -80 + 70 - ry + 0.01 && r.lo[1] > -80 + 70 - ry - 50 && r.lo[1] < -80 + 70 - ry - 9,
        id + ' stands on the rail seat: ' + r.lo[1] + '…' + r.hi[1]
      );
      if (!rc) ok(r.lo[2] >= 500 - 8 && r.hi[2] <= 500 + 8, id + ' height ' + r.lo[2] + '…' + r.hi[2]);
      ok(
        r.tris > 1000 && r.tags.every(t => /^(Шина |Изолятор шины)/.test(t)),
        id + ' is the model: ' + r.tris + ' ' + r.tags
      );
    }
    ok(spans['iek-pen-ynn11-24-100'].hi[1] >= -80 + 70 - 0.01, 'PEN: the posts under the bar reach the rail');
    // ---- the screws of the model: the terminals of the wires of the panel
    const sc = busScrews(byId['iek-shni-6x9-12'], 100, 500, -80);
    ok(sc.length === 12, 'screws of ШНИ-12');
    near(
      sc[0].y,
      -80 + 70 - 40 - byId['iek-shni-6x9-12'].meta.rail.y,
      0.2,
      'the ring lies on the top face of the bar (40 mm from the seat)'
    );
    near(
      sc[0].z - sc[1].z,
      7,
      0.1,
      'pitch 7 mm and 6 mm along the upright bar, from the top down: the first gap (the model has 7 at the ends)'
    );
    near(sc[1].x, sc[0].x, 1e-9, 'the screws of an upright bar stand one over another');
    near(sc[0].dx, 7, 0.1, 'dx of the first screw');
    // ---- the comb: head + periods + tail, a tooth per pole
    const kx = 17.5 / 18;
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
      near(c.lo[0], 200 - 2.8, 3, 'comb ' + n + ': from the left end of the run');
      near(c.hi[0], 200 + 17.5 * n, 3, 'comb ' + n + ': to the right end of the run');
    }
    ok(
      c3.tris > c2.tris &&
        c12.tris > c4.tris &&
        c4.tris - c3.tris === c3.tris - c2.tris + 0 &&
        c13.tris - c12.tris === c4.tris - c3.tris,
      'every pole adds one period and one tooth: ' + [c2.tris, c3.tris, c4.tris, c12.tris, c13.tris]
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
      rows.some(n => n === 'Шина N на DIN-рейку, 12 винтов, ЭМ-ШН-N'),
      'the N bus line: ' + rows.join(' | ')
    );
    ok(
      rows.some(n => n === 'Шина PE на DIN-рейку, 12 винтов, ЭМ-ШН-PE'),
      'the PE bus line'
    );
    ok(
      rows.some(n => /^Кросс-модуль распределительный 100 А, ЭМ-КР-4P-100$/.test(n)),
      'the cross module line'
    );
    ok(
      rows.some(n => /Шины N и PE, гребёнка \(комплект\)/.test(n)),
      'the kit line is as it was'
    );
    // ---- an old project: the panel is built, the layout does not overflow
    P_.auto = true;
    buildPanel();
    ok(P_.mods.some(m => m.k === 'nbus') && P_.mods.some(m => m.k === 'pebus'), 'the auto panel has the buses');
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
