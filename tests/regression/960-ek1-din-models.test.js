// Models of the manufacturer instead of the generated graphics of the DIN devices of the panel (owner rule 2026-12-05, batch ek1: Merlin Gerin Multi 9):
// breakers 1P / 2P / 1P+N / main 2P / 4P, the RCBO 1P+N, the impulse relay, the relay RI, the lamps. Records of the database, the choice of the model by the kind of module,
// width of the place in modules, devices of a row do not overlap, the stub until the model is loaded, the specification and the checks of the panel do not change, an old project.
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
    // records of the database
    const all = libModelsOf('electrical', 'din');
    // the buses, the comb and the cross module are the models of the batch ek3 (tests 1161–1163)
    const recs = all.filter(r => !r.meta.bus && !r.meta.kinds.some(k => k === 'comb' || k === 'comb3' || k === 'cross'));
    ok(recs.length === 11, 'eleven models of the devices: ' + recs.length);
    for (const r of recs) {
      if (r.meta.conditional) continue;
      if (r.id === 'merlin-gerin-meter-6m' || r.id === 'merlin-gerin-rcd-2p') { ok(r.brand === 'Merlin Gerin' && r.art === 'уточнить', r.id); continue; }
      ok(r.brand === 'Merlin Gerin' && r.series === 'Multi 9', r.id + ': brand and series');
      ok(r.art === 'уточнить', r.id + ': the article is not invented');
      ok(r.parts.join() === 'body', r.id + ': one part body');
    }
    const WANT = { mcb1: 'merlin-gerin-mcb-1p', mcb2: 'merlin-gerin-mcb-2p-c32n', mcb1n: 'merlin-gerin-mcb-2p-c32n', main2: 'merlin-gerin-mcb-2p-c60n', mcb4: 'merlin-gerin-mcb-4p-c60n', rcbo: 'merlin-gerin-rcbo-dpn-vigi', imp: 'merlin-gerin-tl-relay', irel: 'merlin-gerin-ri-relay', ind: 'merlin-gerin-indicator' };
    for (const [k, id] of Object.entries(WANT)) ok((dinModelOf(k) || {}).id === id, `kind ${k} → ${id}`);
    ok([...new Set(dinModelKinds())].sort().join() === [...Object.keys(WANT), 'wifi', 'uzo', 'uzoA', 'uzoF', 'meter6', 'nbus', 'pebus', 'comb', 'comb3', 'cross'].sort().join(), 'the kinds of the models: ' + dinModelKinds().join());
    // kinds without a model of the same family stay drawn by the program
    for (const k of ['mcb3', 'uzo4', 'cont', 'cont4', 'dinsock', 'meter', 'meter3', 'surge', 'timer', 'blank', 'term'])
      ok(!dinModelOf(k), 'no model for ' + k);
    // width in modules: the place of the kind in the panel = the modules of the model; the model is 17.5–18 mm per module
    for (const r of recs.filter(r => !r.meta.fixed)) {
      for (const k of r.meta.kinds) ok(MODL[k].w === r.meta.mod, `${k}: ${MODL[k].w} modules of the place, ${r.meta.mod} of the model`);
      near(r.bbox[3] - r.bbox[0], r.meta.w, 0.2, r.id + ' width');
      const pitch = r.meta.w / r.meta.mod;
      ok(pitch >= 17.4 && pitch <= 18.1, r.id + ' pitch ' + pitch);
      ok(r.bbox[4] === 0 || Math.abs(r.bbox[4]) < 0.2, r.id + ' rear feet at y = 0');
      ok(r.bbox[1] < -66 && r.bbox[1] > -80, r.id + ' depth ' + r.bbox[1]);
      near(r.bbox[2], -r.bbox[5], 0.3, r.id + ' centred on the rail axis');
    }
    // one device: the stub, then the model
    const draw = (k, x0 = 100, zr = 500, yM = -80) => {
      const mb = MB();
      const bus = /bus$/.test(k) ? busPick(k, S.x.panel.mods) : null; // the place of a bar is the width of its model (an upright bar — of its insulator)
      module3D(mb, k, x0, (bus ? busModules(bus) : MODL[k].w) * 17.5, zr, yM, '#d0443a', MODL[k].n, bus);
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
    const KEYS = Object.keys(WANT);
    const stub = {};
    const key0 = dinModelsKey();
    for (const k of KEYS) {
      const r = (stub[k] = draw(k));
      near(r.lo[0], 100, 0.2, k + ' stub left edge');
      near(r.hi[0], 100 + MODL[k].w * 17.5, 0.2, k + ' stub right edge');
      near(r.hi[1], -80 + 70, 0.01, k + ' stub stands on the rail');
      ok(r.tris < 400, k + ' stub is a plain block, not the old drawing: ' + r.tris + ' triangles');
      ok(r.tags.join() === 'Модуль: ' + MODL[k].n, k + ' stub tags: ' + r.tags.join('|'));
    }
    // the old drawing of a kind that has no model stays
    ok(draw('mcb3').tris > 1500, 'the 3P breaker is still drawn by the program: ' + draw('mcb3').tris);
    ok(draw('uzo4').tris > 1500, 'the 4-pole RCD is still drawn by the program');
    // the conditional Wi-Fi controller (owner rule 2026-12-06): no brand, no article, the name is neutral, the antenna lies along the row inside its own place
    const wf = dinModelOf('wifi');
    ok(wf.id === 'conditional-wifi-controller' && wf.brand === '—' && wf.art === 'уточнить' && wf.meta.conditional === true && wf.meta.fixed === true, 'the record of the conditional controller');
    ok(MODL.wifi.n === 'Wi-Fi-контроллер (условная модель)' && MODL.wifi.w === 16 && wf.meta.mod === 16, 'the neutral name and the place of 16 modules');
    ok(wf.meta.w + 0.2 <= 16 * 17.5 && wf.meta.w > 15 * 17.5, 'the box with the antenna fills 15–16 modules: ' + wf.meta.w);
    let rw = draw('wifi');
    near(rw.hi[0] - rw.lo[0], 84.5, 0.01, 'stub: the box only');
    near(rw.hi[1], -80 + 70, 0.01, 'stub on the plane of the rail');
    ok(rw.tris < 100, 'stub is a plain block');
    // the specification and the checks of the panel before loading
    const P_ = S.x.panel;
    const mk = (k, r) => ({ id: uid(), k, r: r ?? MODL[k].r, g: [], label: '' });
    P_.box = 0;
    P_.mods = ['main2', 'rcbo', 'mcb1', 'mcb1', 'mcb1n', 'mcb2', 'mcb3', 'mcb4', 'imp', 'irel', 'ind', 'uzo', 'wifi', 'nbus', 'pebus'].map(k => mk(k));
    P_.mods.forEach((m, i) => (m.g = [i + 1]));
    const specRows = () =>
      specRowsPriced()
        .filter(r => /Щит/.test(r.sec))
        .map(r => [r.sec, r.name, r.q].join('|'))
        .join('\n');
    const snap = () => JSON.stringify([specRows(), panelChecks().map(c => [c.lvl || c.l || '', c.msg || c.m || c.t || c.title || c]), panelLayout().rowsL.map(R => R.items.map(i => [i.m.k, i.x, i.w]))]);
    const before = snap();
    ok(before.length > 300 && /Автомат 1P C16/.test(before) && /Корпус щита/.test(before), 'the specification of the panel is not empty');
    // after loading
    const gabs = {};
    load('merlin-gerin-mcb-1p');
    ok(dinModelsKey() !== key0 && /^1+$/.test(dinModelsKey()) === false, 'the 3D key of the panel shows which models are loaded: ' + key0 + ' → ' + dinModelsKey());
    for (const r of all) load(r.id);
    ok(/^1+$/.test(dinModelsKey().slice(0, all.length)), 'all loaded: ' + dinModelsKey());
    for (const k of KEYS) {
      const r = (gabs[k] = draw(k));
      const w = MODL[k].w * 17.5;
      ok(r.lo[0] >= 100 - 1e-6 && r.hi[0] <= 100 + w + 1e-6, `${k}: inside its place across: ${r.lo[0]}…${r.hi[0]}`);
      near(r.hi[0] - r.lo[0], w - 0.2, 0.3, k + ' fills the place (the seam 0.2)');
      const rr = libModelsOf('electrical', 'din').find(m => (m.meta.kinds || []).includes(k)).meta.rail; // the floor of the groove (y = rr.y) on the flange faces of the rail (batch dr1)
      near(r.hi[1], -80 + 70 - rr.y, 0.05, k + ' feet stand on the rail (the rear plane is 5 mm behind the flange faces)');
      ok(r.lo[1] < -80 + 10 && r.lo[1] > -80 - 8, k + ' front: ' + r.lo[1]);
      ok(r.lo[2] >= 500 - 41.5 && r.hi[2] <= 500 + 41.5, `${k} height ${r.lo[2]}…${r.hi[2]}`);
      ok(r.tris > 800, k + ' is the model: ' + r.tris);
      ok(r.tags.every(t => /^Аппарат щита: /.test(t)), k + ' tags: ' + r.tags.join('|'));
    }
    rw = draw('wifi');
    near(rw.lo[0], 100.1, 0.1, 'wifi: the left ear at the left edge of the place');
    near(rw.hi[0], 100.1 + wf.meta.w, 0.3, 'wifi: not stretched, the antenna ends at 262.6 mm');
    ok(rw.hi[0] <= 100 + 16 * 17.5, 'the antenna ends inside the 16 modules of its place');
    ok(rw.hi[1] <= -80 + 70 + 2.1 && rw.lo[1] > -80 + 70 - 54, 'the box stands on the plane of the rail: ' + rw.lo[1] + '…' + rw.hi[1]);
    ok(rw.lo[2] >= 500 - 37 && rw.hi[2] <= 500 + 37, 'the box is lower than the place of a row');
    ok(rw.tris > 20000 && rw.tags.join() === 'Wi-Fi-контроллер (условная модель)', 'the model: ' + rw.tris);
    // devices of a row stand close and do not overlap (every device in its own place across the rail)
    const L = panelLayout();
    const rows = L.rowsL.filter(R => R.items.length);
    ok(rows.length >= 1, 'a row of devices');
    for (const R of rows) {
      const spans = R.items.map(it => {
        const r = draw(it.m.k, L.x0 + it.x * 17.5, 0, 0);
        return [r.lo[0], r.hi[0], it.m.k];
      });
      for (let i = 1; i < spans.length; i++) ok(spans[i][0] >= spans[i - 1][1] - 1e-6, `no overlap: ${spans[i - 1][2]} / ${spans[i][2]}: ${spans[i - 1][1]} vs ${spans[i][0]}`);
      for (let i = 1; i < spans.length; i++) ok(spans[i][0] - spans[i - 1][1] < (/bus$/.test(spans[i - 1][2]) || /^(bus|nbus|pebus)$/.test(spans[i][2]) || spans[i - 1][2] === 'wifi' ? 17.5 + 3 : 1), 'neighbours stand close (a bus bar keeps the size of its model, less than a module of free place; an upright bar stands in the middle of its module; the Wi-Fi controller keeps its size): ' + spans[i - 1][2] + '/' + spans[i][2] + ' ' + (spans[i][0] - spans[i - 1][1]));
    }
    // the specification, the checks, the layout of the panel did not change after loading
    ok(snap() === before, 'the specification, the checks and the layout do not depend on the models');
    // the whole panel is built before and after the models (an old project: auto layout of the sample, not frozen)
    const g1 = panelMeshes({ z: 1700 });
    ok(g1, 'the panel is built with the models');
    buildPanel();
    ok(S.x.panel.mods.length > 3, 'the auto layout of an old project');
    const g2 = panelMeshes({ z: 1700 });
    ok(g2, 'the old panel is built');
    ok(DEVK.panel.k3 && DEVK.panel.k3({}) === dinModelsKey(), 'the key of the 3D of the panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
