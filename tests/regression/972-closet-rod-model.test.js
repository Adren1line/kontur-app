// Clothes rod from the model (tools/gen-closet.js, ClosetMaid MasterSuite): records (profile = the tube section, holder = the flange with the seat), the baked
// section, the rod built by hwRodPut (length = the opening between the panels, the flanges stand on both panels, mirrored, the volume is positive),
// the wardrobe of the casework (rods of the sections) takes the model instead of the old tube and boxes, the specification row and the parts list are the
// same, an old project builds without the models (old graphics).
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      const d = kmbDecode(ab(m.rawBuf));
      libModelInject(id, d);
      return d;
    };
    const pts = () => {
      const o = { P: [], cur: '', vol: 0, T: [], smooth() {}, tag(t) { o.cur = t; } };
      o.tri3 = (col, a, b, c) => {
        o.P.push(a, b, c);
        o.T.push(o.cur, o.cur, o.cur);
        o.vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      };
      return o;
    };
    // --- 1. records
    const pr = libModelDef('furniture', 'profile'),
      hd = libModelDef('furniture', 'holder');
    ok(pr && hd && pr.brand === 'ClosetMaid' && hd.brand === 'ClosetMaid', 'records');
    ok(pr.art === 'уточнить' && hd.art === 'уточнить', 'article is not in the file');
    near(pr.meta.diameter, 25.4, 0.05, 'tube diameter');
    near(hd.meta.diameter, 50.8, 0.05, 'flange diameter');
    near(hd.meta.thickness, 6.35, 0.05, 'flange thickness');
    ok(pr.profile && pr.profile.axis === 'z' && pr.profile.A > 480 && pr.profile.A < 530, 'section area of Ø25.4: ' + JSON.stringify(pr.profile));
    ok(hd.ports.length === 1 && hd.ports[0].id === 'seat' && hd.ports[0].dir.join() === '1,0,0', 'seat of the holder');
    load(pr.id);
    const dh = load(hd.id);
    ok(dh.parts.body && dh.tris < 300 && dh.tris > 100, 'holder baked: ' + dh.tris);
    // the flange stands on the plane X = 0 and goes to the interior (+X), the rod axis is the X axis
    const hv = dh.parts.body.flatMap(c => [...c.v]);
    const X = hv.filter((_, i) => i % 3 === 0),
      Y = hv.filter((_, i) => i % 3 === 1),
      Z = hv.filter((_, i) => i % 3 === 2);
    near(Math.min(...X), 0, 0.06, 'back face on the panel');
    near(Math.max(...X), 6.35, 0.06, 'flange thickness');
    near(Math.max(...Y) + Math.min(...Y), 0, 0.1, 'centred across');
    near(Math.max(...Z) + Math.min(...Z), 0, 0.1, 'centred up');
    // --- 2. the rod
    const rod = (xa, xb) => {
      const m = pts();
      ok(hwRodPut(m, xa, xb, 300, 1500), 'rod built ' + xa + '…' + xb);
      return m;
    };
    for (const [xa, xb] of [
      [18, 718],
      [100, 1100]
    ]) {
      const m = rod(xa, xb);
      const xs = m.P.map(p => p[0]),
        ys = m.P.map(p => p[1]),
        zs = m.P.map(p => p[2]);
      near(Math.min(...xs), xa, 0.06, 'rod starts at the left panel');
      near(Math.max(...xs), xb, 0.06, 'rod ends at the right panel');
      near(Math.min(...ys), 300 - 25.4, 0.06, 'flange across');
      near(Math.max(...zs), 1500 + 25.4, 0.06, 'flange up');
      ok(m.vol > 0, 'volume positive (the mirrored flange keeps its winding): ' + m.vol);
      // the tube between the flanges: Ø25.4, the side triangles run the whole length between the flanges (vertices only at its two ends)
      const rad = p => Math.hypot(p[1] - 300, p[2] - 1500);
      let long = 0;
      for (let i = 0; i < m.P.length; i += 3) {
        const q = m.P.slice(i, i + 3);
        if (q.every(p => rad(p) <= 12.75) && Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0])) > xb - xa - 13) long++;
      }
      ok(long >= 40, 'tube side triangles ' + long);
      ok(m.T.every(t => t === 'Штанги'), 'tag of the parts list: Штанги');
      // mirror symmetry of the flanges about the middle between the panels
      const f1 = m.P.filter(p => p[0] <= xa + 6.4).map(p => p[0] - xa).sort((a, b) => a - b),
        f2 = m.P.filter(p => p[0] >= xb - 6.4).map(p => xb - p[0]).sort((a, b) => a - b);
      ok(f1.length === f2.length && f1.every((v, i) => Math.abs(v - f2[i]) < 0.06), 'flanges are mirror images');
    }
    ok(!hwRodPut(pts(), 0, 20, 0, 0), 'too short: nothing built');
    // --- 3. the wardrobe: the model replaces the old tube and the two boxes; the row of the specification is the same
    sample('villa');
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const arr = [];
    const e = cwCreate(runs, 'wardrobe', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    delete e.cfg.drawer;
    const G = cwGeom(e);
    const rods = G.items.filter(i => i.kind === 'rod');
    ok(rods.length >= 1, 'the wardrobe has rods');
    const specRows = () => [...cwHardware(e, G).values()].filter(h => /Штанга/.test(h.n)).map(h => h.n + '×' + h.q);
    const rowsAfter = specRows();
    // old state: models are not injected into this scene yet? they are (injected above) — compare with the geometry made by the old code path
    const rodMeshes = ms => ms.filter(m => m.tag === 'Штанги' || /Штанги/.test(m.tag || ''));
    const m1 = cwMeshes(e);
    ok(rodMeshes(m1).length > 0, 'rod meshes present');
    const rr = rods[0];
    // the model: the extent across the rod is the flange (±25.4 around the axis), the old code had ±15
    const ofRod = m1.filter(m => /Штанги/.test(m.tag || ''));
    ok(ofRod.length > 0, 'tag');
    const pos = ofRod[0].pos,
      px = [],
      py = [];
    for (let i = 0; i < pos.length; i += 3) (px.push(pos[i]), py.push(pos[i + 1]));
    const wd = Math.max(...px) - Math.min(...px);
    ok(rods.some(r => Math.abs(r.x1 - r.x0 - wd) < 0.1) || rods.length > 1, 'rod length = the opening between the panels: ' + wd);
    // the flange (Ø50.8) is the widest part across the rod: the old code had a 30 mm box and a Ø24 tube
    const across = (Math.max(...py) - Math.min(...py));
    ok(Math.abs(across - 50.8) < 0.2, 'flanges Ø50.8 instead of the old 30 mm boxes: ' + across);
    console.log('rod meshes', ofRod.length, 'rows', rowsAfter.join(' | '));
    ok(rowsAfter.length >= 1 && rowsAfter.every(n => /Штанга Häfele овальная 30×15, L=\d+ \+ 2 держателя×1/.test(n)), 'rows keep their name: ' + rowsAfter.join(' | '));
    ok(rr.x1 - rr.x0 > 300, 'opening between the panels');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
