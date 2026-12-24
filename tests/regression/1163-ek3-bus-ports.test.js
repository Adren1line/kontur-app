// Batch ek3: the connection points of the bus bars and the comb. The screws of the bar of the model are the terminals of the wires of the panel (x, the face the ring lug lies on, the number of
// screws, the order); the wires of the automatic scheme take the screws one after another; the lugs of neighbouring screws are chosen by the real pitch of the model; the teeth of the comb stand over
// the top windows of the breakers (across and along the rail, the face); a wire never goes to a screw that the bar does not have.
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
    for (const r of libModelsOf('electrical', 'din')) load(r.id);
    const P_ = S.x.panel;
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    // 7 outgoing lines: N needs 1 + 7 = 8 screws (TDM 8 groups), PE 8 (TDM)
    const setup = n => {
      P_.auto = false;
      P_.box = 0;
      P_.mods = [mk('main2'), ...Array.from({ length: n }, (_, i) => mk('mcb1', [i + 1])), mk('nbus'), mk('pebus')];
    };
    setup(7);
    let L = panelLayout();
    let T = panelTerms(L);
    const busKeys = id => [...T.keys()].filter(k => k.startsWith(id + '|') && k.endsWith('|bus'));
    const nb = P_.mods.find(m => m.k === 'nbus'),
      pb = P_.mods.find(m => m.k === 'pebus');
    const tdm = libModelsOf('electrical', 'din').find(r => r.id === 'tdm-bus-n-8x12-8');
    ok(
      busKeys(nb.id).length === 8 && busKeys(pb.id).length === 8,
      'both bars are TDM of 8 screws: ' + busKeys(nb.id).length + '/' + busKeys(pb.id).length
    );
    const it = L.rowsL.flatMap(R => R.items).find(i => i.m === nb);
    const X = L.x0 + it.x * 17.5;
    busKeys(nb.id).forEach((k, i) => {
      // TDM stands upright across the rail: the screws one over another in the middle of the place, from the top end down (the port x along the bar → up)
      near(
        T.get(k).x,
        X + 0.1 + (17.5 - 0.2) / 2 + tdm.ports[i].p[2],
        0.01,
        'screw ' + i + ' of the N bar at the port of the model: across'
      );
      near(
        T.get(k).y,
        L.rowsL.find(R => R.items.includes(it)).y - (tdm.meta.rail.x - tdm.ports[i].p[0]),
        0.01,
        'screw ' + i + ' of the N bar at the port of the model: along the bar'
      );
    });
    near(
      T.get(busKeys(nb.id)[0]).fy,
      70 - 34.8 + 8 - tdm.meta.rail.y,
      0.2,
      'the face of the bar of TDM: 8 mm from its front, 34.8 from the seat → 70 − 26.8 from the front plane'
    );
    // the wires take the screws: N of the RCD-less panel and the lines; PE: the input and the lines
    const W = panelWires(L);
    const used = key => W.filter(w => w.a === key || w.b === key).length;
    const nUsed = busKeys(nb.id).filter(k => used(k) > 0).length,
      pUsed = busKeys(pb.id).filter(k => used(k) > 0).length;
    ok(nUsed === 8 && pUsed === 8, `the wires take all the screws of the bars: N ${nUsed}, PE ${pUsed}`);
    for (const w of W)
      for (const e of [w.a, w.b])
        if (typeof e === 'string') ok(T.has(e), 'a wire to a terminal that does not exist: ' + e);
    // the ends in 3D: the face of the screw
    const E = termEnds3D(L);
    for (const k of busKeys(nb.id)) {
      const e = E.get(k);
      ok(e && e.bus && e.fy !== undefined, 'end of the wire on a screw');
      near(e.x, T.get(k).x - L.W / 2, 1e-6, 'the end is on the screw across');
    }
    // 12 lines on the bar of 14 screws (ШНИ-14): more screws than lines
    setup(12);
    L = panelLayout();
    T = panelTerms(L);
    ok(busKeys(P_.mods.find(m => m.k === 'nbus').id).length === 14, 'ШНИ-14: 14 screws');
    // the lugs by the real pitch: with 6 mm between the screws the neighbours of 2.5 mm² (ring B 8) overlap more than with 7 mm → forks appear earlier than on the old bar
    const lugsOf = () => panelLugs(L).filter(l => /Наконечник|ring|fork/.test(l.kind || '') || l.kind);
    const kinds = new Set(lugsOf().map(l => l.kind));
    ok(kinds.has('ring') || kinds.has('fork'), 'the lugs on the screws of the bar: ' + [...kinds]);
    // the 3D of the wires is built (the ring lies on the face of the bar)
    const mb = MB();
    wires3D(mb, L, 0, 0, 200);
    ok(mb.meshes().length > 0, 'the wires are built');
    // the comb over the breakers: the teeth stand in the top windows
    const mcb = libModel('em-av-1p'),
      cb = libModel('comb-1p-bus');
    ok(mcb && cb, 'models loaded');
    const rec = libModelsOf('electrical', 'din').find(r => r.id === 'em-av-1p');
    const win = dinTerminals('mcb1', 300, 17.5, 500, -80);
    ok(win && win[0] && win[0].t, 'the top window of the breaker');
    const tv = cb.parts.tooth.flatMap(c =>
      Array.from({ length: c.v.length / 3 }, (_, i) => [c.v[i * 3], c.v[i * 3 + 1], c.v[i * 3 + 2]])
    );
    const rng = a => [Math.min(...tv.map(v => v[a])), Math.max(...tv.map(v => v[a]))];
    const [x0, x1] = rng(0),
      [y0, y1] = rng(1),
      [z0, z1] = rng(2);
    near((x0 + x1) / 2, 207, 0.15, 'the tooth is at X = 207 of the model (the period of 18 mm, the 12th tooth)');
    ok(
      x1 - x0 <= win[0].t.sx,
      `the tooth (${(x1 - x0).toFixed(1)}) is narrower than the window (${win[0].t.sx.toFixed(1)})`
    );
    ok(
      Math.abs((y0 + y1) / 2) < 0.3 && y1 - y0 <= win[0].t.sy + 3.5, // (em1: the window of the new breaker is 8.4 mm, the comb of the owner is of another maker)
      `the tooth along the rail: ${(y1 - y0).toFixed(1)} vs the window ${win[0].t.sy}`
    );
    near(z0, -9.5, 0.1, 'the tips of the teeth 9.5 mm under the underside of the bar');
    near(z1 - z0, 12.6, 0.1, 'the tooth is 12.6 mm long');
    // where the teeth stand in the panel: one per pole, at the centre of the pole across, the centre of the window along the rail
    const c = [];
    {
      const mbc = MB();
      comb3D(mbc, 300, 300 + 17.5 * 3, 500, -80, 'mcb1');
      for (const m of mbc.meshes())
        for (let i = 0; i < m.pos.length; i += 3) c.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
    }
    const inWin = c.filter(v => v[2] < 500 + 40.4 - 0.5);
    ok(inWin.length > 0, 'the teeth go down into the windows');
    for (let p = 0; p < 3; p++) {
      const w = dinTerminals('mcb1', 300 + 17.5 * p, 17.5, 500, -80)[0].t;
      const px = inWin.filter(v => Math.abs(v[0] - w.x) < w.sx / 2);
      ok(px.length > 0, 'a tooth in the window of the pole ' + p);
      ok(
        px.every(v => Math.abs(v[1] - w.y) <= w.sy / 2 + 2),
        'the tooth in the window along the rail, pole ' + p
      );
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
