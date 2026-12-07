// A new kind «Счётчик электроэнергии на DIN, 6 модулей» (owner decision 2026-12-06, batch ek2): the single-phase meter of 6 modules, drawn by the model «Sans titre (2)» (Merlin Gerin Multi 9, 230 V by the print).
// It behaves like the existing meter: input chain, terminals, designation PI, place on the diagram, specification row; the meters of 4 and 7 modules stay as they are; an old project does not change.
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
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    const draw = (k, x0 = 100, zr = 500, yM = -80) => {
      const mb = MB();
      module3D(mb, k, x0, MODL[k].w * 17.5, zr, yM, '#3a6fd8', MODL[k].n);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let tris = 0;
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        tris += (m.idx || m.index || m.pos).length / 3;
        for (let i = 0; i < m.pos.length; i += 3) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], m.pos[i + a])), (hi[a] = Math.max(hi[a], m.pos[i + a]));
      }
      return { lo, hi, tris, tags: [...tags] };
    };
    const mk = (k, r) => ({ id: uid(), k, r: r ?? MODL[k].r, g: [], label: '' });
    const specRows = () =>
      specRowsPriced()
        .filter(r => /Щит/.test(r.sec))
        .map(r => [r.sec, r.name, r.q].join('|'))
        .join('\n');
    const snap = () => JSON.stringify([specRows(), panelChecks().map(c => [c.lvl || c.l || '', c.msg || c.m || c.t || c.title || c]), panelLayout().rowsL.map(R => R.items.map(i => [i.m.k, i.x, i.w])), autoWires(), panelDesignations().byMod.size]);
    const rec = libModelInfo('merlin-gerin-meter-6m');
    ok(rec && rec.brand === 'Merlin Gerin' && rec.art === 'уточнить' && rec.meta.mod === 6 && rec.meta.kinds.join() === 'meter6', 'the record');
    near(rec.bbox[3] - rec.bbox[0], 105, 0.2, 'the width of 6 modules');
    ok(MODL.meter6.w === 6 && MODL.meter6.n === 'Счётчик электроэнергии на DIN, 6 модулей', 'the kind: name and 6 modules');
    ok(MODL.meter.w === 4 && MODL.meter3.w === 7 && /Счётчик электроэнергии на DIN$/.test(MODL.meter.n), 'the meters of 4 and 7 modules stay');
    ok(!dinModelOf('meter') && !dinModelOf('meter3'), 'the old meters have no model: they stay drawn by the program');
    // the old one-meter panel (kind meter) and the new one give the same wires / terminals / designation
    const build = k => {
      S.x.panel.box = 0;
      S.x.panel.mods = [k, 'mcb1', 'mcb1'].map(x => (x === 'mcb1' ? mk(x) : mk(x)));
      S.x.panel.mods = [mk('main2'), mk(k), mk('mcb1'), mk('mcb1')];
      S.x.panel.mods.forEach((m, i) => (m.g = [i + 1]));
    };
    build('meter');
    const wOld = autoWires().map(w => JSON.stringify([typeof w.a === 'string' ? w.a.split('|').slice(1).join('|') : 'in', typeof w.b === 'string' ? w.b.split('|').slice(1).join('|') : 'in', w.c]));
    const dOld = panelDesignations().byMod.get(S.x.panel.mods[1].id);
    build('meter6');
    const wNew = autoWires().map(w => JSON.stringify([typeof w.a === 'string' ? w.a.split('|').slice(1).join('|') : 'in', typeof w.b === 'string' ? w.b.split('|').slice(1).join('|') : 'in', w.c]));
    // the single-phase meter has 2 poles (the 2 wire windows of the model), the old one 4: the N terminal has another index, the connections (the number, the colours) are the same
    const cols = a => a.map(x => JSON.parse(x)[2]).join();
    ok(cols(wNew) === cols(wOld) && wNew.length === wOld.length && wNew.length > 3, 'the same wires through the meter: ' + wNew.length);
    ok(panelDesignations().byMod.get(S.x.panel.mods[1].id) === dOld && /^PI/.test(dOld), 'the same designation PI: ' + dOld);
    ok(panelLayout().rowsL[0].items.find(i => i.m.k === 'meter6').w === 6, 'the place of 6 modules');
    ok(/Счётчик электроэнергии на DIN, 6 модулей/.test(specRows()), 'the specification row: ' + specRows());
    S.x.panel.head = Object.assign({}, S.x.panel.head, { meter: true });
    ok(/PI1 счётчик/.test(elecSchemeSvg().svg), 'the meter is on the diagram');
    ok(!panelChecks().some(c => /счётч/i.test(JSON.stringify(c)) && /(ошибк|error)/i.test(JSON.stringify(c))), 'no error check about the meter');
    const before = snap();
    // stub, then the model
    let r = draw('meter6');
    near(r.hi[0] - r.lo[0], 105 - 0.2, 0.01, 'stub 6 modules');
    ok(r.tris < 100, 'stub is a plain block');
    load(rec.id);
    r = draw('meter6');
    near(r.hi[0] - r.lo[0], 105 - 0.2, 0.3, 'the model fills 6 modules');
    near(r.hi[1], -10 - rec.meta.rail.y, 0.05, 'feet on the rail (the groove floor on the flange faces, batch dr1)');
    ok(r.lo[1] > -80 - 1 && r.lo[2] >= 500 - 41 && r.hi[2] <= 500 + 41, 'the model is in the place: ' + r.lo[1] + ' ' + r.lo[2] + ' ' + r.hi[2]);
    ok(r.tris > 3000 && r.tags.every(t => /^Аппарат щита: /.test(t)), 'the model: ' + r.tris);
    ok(snap() === before, 'the specification, checks, layout and wires do not depend on the model');
    // the meters of 4 and 7 modules: the old drawing
    ok(draw('meter').tris > 500 && draw('meter3').tris > 500, 'the old meters are drawn by the program');
    // an old project
    buildPanel();
    ok(!S.x.panel.mods.some(m => m.k === 'meter6'), 'the auto layout does not put the new meter');
    ok(panelMeshes({ z: 1700 }), 'builds');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
