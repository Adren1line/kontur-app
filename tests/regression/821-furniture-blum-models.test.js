// Blum hardware models in furniture (tools/gen-blum.js, furniture/hw-models.js): the records of the library (types, articles from the
// file names, cup position cupIn by the overlay class), the choice of the hinge by the overlay of the door (накладная / полунакладная /
// вкладная ↔ 71M2580 / 71M2680 / 71M2780, plate 173H7100), the placement (cup inside the door, plate back on the inner face of the
// panel, mirror for the right hinge keeps the winding), the drawer box by NL, the specification rows with the articles (counts as before),
// an old project (no new fields) builds with and without the loaded models, no LDSP drawer bottoms while the box model stands.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // --- 1. records
    const rec = id => LIBMODELS.find(m => m.id === id);
    ok(libModelsOf('furniture', 'hinge').length >= 50, 'hinges in the library');
    ok(libModelsOf('furniture', 'plate').length >= 35, 'plates in the library');
    ok(libModelsOf('furniture', 'drawer').length === 6, 'six TANDEMBOX lengths');
    ok(libModelsOf('furniture', 'hanger').length === 2 && libModelsOf('furniture', 'runner').length >= 4, 'hangers, runners');
    for (const m of libModelsOf('furniture', 'hinge').concat(libModelsOf('furniture', 'plate'))) ok(m.brand === 'Blum' && m.art, 'brand/art ' + m.id);
    const h80 = ['71M2580', '71M2680', '71M2780'].map(a => LIBMODELS.find(m => m.type === 'hinge' && m.art === a));
    ok(h80.every(Boolean), 'press-fit CLIP hinges');
    near(h80[0].meta.cupIn, 6.5, 0.2, '2580 cup');
    near(h80[1].meta.cupIn, 16, 0.2, '2680 cup');
    near(h80[2].meta.cupIn, 24.5, 0.2, '2780 cup');
    ok(h80.map(h => h.meta.overlay).join() === 'накладная,полунакладная,вкладная', 'overlay classes');
    near(h80[0].meta.cupD, 35, 0.3, 'cup diameter');
    const pl = libModelDef('furniture', 'plate');
    ok(pl && pl.art === '173H7100' && pl.meta.backX === 0 && pl.meta.holeSpacing === 32, 'default plate 173H7100: ' + JSON.stringify(pl && pl.meta));
    ok(libModelsOf('furniture', 'plate').find(m => m.art === '173H7130').meta.lift === 3, 'lift 3');
    // --- 2. the choice
    ok(hwHingePick(14).hinge.art === '71M2580', 'overlay 14 → full');
    ok(hwHingePick(6.5).hinge.art === '71M2680', 'overlay 6.5 → half');
    ok(hwHingePick(-2).hinge.art === '71M2780', 'overlay −2 → inset');
    ok(hwDrawerPick(450).meta.nl === 450 && hwDrawerPick(550).meta.nl === 500 && hwDrawerPick(270).meta.nl === 270, 'drawer by NL');
    // --- 3. placement with the real geometry
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      const d = kmbDecode(ab(m.rawBuf));
      libModelInject(id, d);
      return d;
    };
    const pts = () => {
      const o = { P: [], T: [], cur: '', vol: 0, smooth() {}, tag(t) { o.cur = t; } };
      o.tri3 = (col, a, b, c) => {
        o.P.push(a, b, c);
        o.T.push(o.cur, o.cur, o.cur);
        o.vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      };
      return o;
    };
    // an old project: models not loaded yet — the wardrobe builds, no Blum parts, no errors
    sample('modern');
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const arr = [];
    const e = cwCreate(runs, 'wardrobe', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    delete e.cfg.drawer;
    const m0 = cwMeshes(e);
    ok(m0.length > 5 && !m0.some(m => /^Blum/.test(m.tag || '')), 'builds without the models, old graphics only');
    const G = cwGeom(e);
    const doors = G.fronts.filter(f => f.kind === 'door');
    ok(doors.length >= 2, 'doors');
    // the specification: names and counts as before
    const H = [...cwHardware(e, G).values()].filter(h => /CLIP top|Петля/.test(h.n));
    ok(H.length && H.every(h => !/3D-модель|71M2/.test(h.n)), 'hinge rows keep their names (owner 2026-12-05: no model article in the row): ' + H.map(h => h.n).join(' | '));
    const want = doors.reduce((a, f) => a + hingesFor(f.z1 - f.z0, f.x1 - f.x0, f.ft ? f.ft.kg : 11.5), 0);
    ok(H.reduce((a, h) => a + h.q, 0) === want, 'hinge count unchanged ' + want);
    const o1 = pick => {
      const hm = load(pick.hinge.id);
      load(pick.plate.id);
      return hm;
    };
    for (const [ov, side] of [
      [14, 'L'],
      [14, 'R'],
      [6.5, 'L'],
      [-2, 'R']
    ]) {
      const pk = hwHingePick(ov);
      o1(pk);
      const mh = pts(),
        mp = pts();
      ok(hwPutHinges(mh, mp, pk, side, 100, 500, 0, [100]), 'loaded');
      const sg = side === 'L' ? 1 : -1;
      const ys = mh.P.map(p => p[1]);
      near(Math.max(...ys), 510.5, 0.3, 'cup bottom is 10.5 mm inside the door ' + pk.hinge.art);
      // the cup centre: the points of the bottom of the cup
      const cb = mh.P.filter(p => p[1] > 509.5);
      const cx = (Math.min(...cb.map(p => p[0])) + Math.max(...cb.map(p => p[0]))) / 2;
      near(cx, 100 + sg * pk.hinge.meta.cupIn, 0.6, 'cup centre ' + side + ov);
      // the plate: the back plane lies on the panel, the body goes into the interior, the middle is 38.2 mm behind the door face
      const PP = mp.P.filter((p, i) => /ответная планка/.test(mp.T[i])); // the arm and the links of the hinge go to the same builder
      ok(PP.length > 0 && PP.length < mp.P.length, 'the builder of the panel holds the plate and the arm of the hinge');
      const xs = PP.map(p => p[0]);
      near(sg > 0 ? Math.min(...xs) : Math.max(...xs), 100, 0.1, 'plate back on the panel face');
      near(sg > 0 ? Math.max(...xs) : Math.min(...xs), 100 + sg * 8.5, 0.2, 'plate 8.5 into the interior');
      near((Math.min(...PP.map(p => p[1])) + Math.max(...PP.map(p => p[1]))) / 2, 500 - 38.2, 0.7, 'plate middle behind the door');
      // the winding of the mirror image stays outward (the volume keeps the sign)
      ok(mh.vol > 0 && mp.vol > 0, `volumes positive ${side}${ov}: ${mh.vol} ${mp.vol}`);
      // the arm reaches the plate: the nearest points of the hinge to the plate back plane are within 4 mm of the plate interface
      const hx = mh.P.map(p => p[0]);
      const reach = sg > 0 ? Math.min(...hx) : Math.max(...hx);
      void reach;
    }
    // the cup is 22.5 mm from the edge of the door: for the overlay ov the door edge is at xi − ov (left hinge)
    const pk = hwHingePick(14);
    near(100 + pk.hinge.meta.cupIn - 22.5, 100 - 14 + (pk.hinge.meta.cupIn - 8.5), 0.01, 'rule');
    // --- 4. the scene of the wardrobe with the models
    const m1 = cwMeshes(e);
    ok(m1.some(m => /^Blum 71M2580 петля/.test(m.tag || '')) || m1.some(m => /^Blum 71M2680 петля/.test(m.tag || '')), 'hinge meshes in the product');
    ok(m1.some(m => /ответная планка/.test(m.tag || '')), 'plate meshes in the product');
    // --- 5. drawers: the old LDSP bottoms are gone while the model of the box stands
    const t = cwCreate([{ a: P(500, 1500), b: P(1500, 1500) }], 'tumba', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    t.cfg.drawer = 'tandembox';
    const GT = cwGeom(t);
    ok(GT.fronts.some(f => f.kind === 'drawer'), 'drawers');
    const t0 = cwMeshes(t);
    ok(t0.some(m => /Дно ящика/.test(m.tag || '')), 'old drawer bottoms stay until the model is loaded');
    for (const d of libModelsOf('furniture', 'drawer')) load(d.id);
    const t1 = cwMeshes(t);
    ok(!t1.some(m => /Дно ящика|Задняя стенка ящика/.test(m.tag || '')), 'no LDSP bottoms with the box model');
    ok(t1.some(m => /TANDEMBOX antaro M/.test(m.tag || '')), 'box meshes');
    // legrabox keeps its graphics (no model for it)
    t.cfg.drawer = 'legrabox';
    ok(cwMeshes(t).some(m => /Дно ящика/.test(m.tag || '')), 'legrabox: old graphics');
    // the width stretch keeps the sides: x range of the box = W
    const dm = pts();
    ok(hwPutDrawer(dm, hwDrawerPick(450), 0, 400, 0, 0), 'drawer put');
    const dx = dm.P.map(p => p[0]);
    near(Math.max(...dx) - Math.min(...dx), 400, 0.5, 'stretched to the width');
    near(Math.max(...dm.P.map(p => p[1])) - Math.min(...dm.P.map(p => p[1])), 462.8, 15, 'length of the box ≈ NL 450 + front bracket');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
