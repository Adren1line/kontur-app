// TECE collector parts in the free assembly of the collector node (version 2): the catalogue (group TECE: the heating collectors 712xxx / 340xxx / the universal
// ones, the ball valves, the air vent, short label «Коллектор 6 · 712544», the full name in the title), the ports from the geometry of the model (every outlet
// and the inlets of both bars, the blind ends), the frame of the part (rotation turns the ports), insert to a port (thread of the port, one link, the ports meet),
// the check of the thread, the external ports with the article in the name, the bill of materials with the TECE articles, the 3D (a stub, then the model).
(async () => {
  try {
    const path = require('path'),
      fs = require('fs');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const gen = require(path.join(ROOT, 'tools', 'gen-tece-w3.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = art => {
      const x = gen.build().find(k => k.art === art);
      libModelInject('tece-' + art, kmbDecode(ab(baker.buildModel(path.dirname(x.file), x.json).kmb)));
    };
    // --- 1. the catalogue
    const cat = mpCatalog();
    const tg = { items: cat.flatMap(g => g.items).filter(i => i.mfr === 'TECE') };
    const of = k => tg.items.filter(i => i.kind === k);
    ok(of('tcomb').length === 24 && of('tball').length === 9 && of('tair').length === 1, 'TECE group: 24 collectors, 9 balls, 1 vent');
    ok(tg.items.every(i => !/\d{5,}/.test(i.label) && !/^\d/.test(i.label) && i.title.includes(' · арт. ' + i.art)), 'labels / titles');
    const lab = a => tg.items.find(i => i.prm.art === a);
    ok(lab('712544').label.startsWith('Коллектор 6') && !/712544/.test(lab('712544').label), 'label: ' + lab('712544').label);
    ok(/1″×¾″ EK/.test(lab('712544').title) && /6 контуров/.test(lab('712544').title), 'title: the full name');
    ok(lab('340156').label.startsWith('Коллектор 6 с клапанами'), 'label 340: ' + lab('340156').label);
    ok(lab('8730006').label.startsWith('Универсальный 2'), 'label uni: ' + lab('8730006').label);
    ok(lab('13300007').label.startsWith('Кран ½″ вн/вн') && lab('13300011').label.startsWith('Кран ½″ вн/нар'), 'label ball');
    ok(lab('13300021').label.startsWith('Кран ½″ с отводом'), 'label ball 3');
    ok(lab('13300051').label.startsWith('Воздухоотводчик ½″'), 'label vent');
    // --- 2. the node
    const e = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('ufh', 'plumber') };
    mfMigrate(e);
    e.cfg.parts = [];
    e.cfg.links = [];
    const c = () => e.cfg;
    const put = (kind, art, o = {}) => {
      const pt = mpNew(kind, { p: o.p || [0, 60, 900], prm: { art } });
      c().parts.push(pt);
      return pt;
    };
    const comb = put('tcomb', '712544');
    const ps = mpPorts(comb);
    ok(ps.length === 16, 'ports of the collector 6: ' + ps.length);
    const P1 = id => ps.find(q => q.id === id);
    near(P1('s3').p[0], comb.p[0] + 150, 0.01, 'outlet 4 of the supply bar: x');
    near(P1('r3').p[0], comb.p[0] + 150, 0.01, 'outlet 4 of the return bar: x');
    near(P1('s0').p[2] - P1('r0').p[2], 200, 0.01, 'the bars are 200 mm apart');
    ok(P1('s0').sys === 'ot' && P1('r0').sys === 'otr' && P1('sS').sys === 'ot', 'systems of the bars');
    ok(P1('s0').thr === '3/4″' && P1('s0').pd === 20 && P1('sS').thr === '1″' && P1('sS').pd === 25, 'threads: outlets 3/4″, ends 1″');
    ok(P1('sF').closed && P1('rF').closed && !P1('sS').closed && !P1('s0').closed, 'the far ends are blind, the inlets and the outlets are free');
    ok(P1('s0').d[2] === -1 && P1('sS').d[0] === -1, 'directions of the ports');
    ok(mpExtPorts(e).length === 14, 'external ports: 12 outlets + 2 inlets: ' + mpExtPorts(e).length);
    ok(mpExtPorts(e).some(q => /712544/.test(q.n) && /выход 1/.test(q.n)), 'the name of a port has the article: ' + mpExtPorts(e)[0].n);
    ok(mpExtPorts(e).filter(q => q.s === 'otr').length === 7 && mpExtPorts(e).filter(q => q.s === 'ot').length === 7, 'ports by system');
    // the frame of the part: a turn about Z by 90° turns the inlet from −x to −y
    mpDo(e, cc => mpRotate(cc, [comb.id], [0, 0, 1], 90));
    const rp = mpPorts(mpPart(c(), comb.id)).find(q => q.id === 'sS');
    ok(Math.abs(rp.d[0]) < 1e-6 && Math.abs(Math.abs(rp.d[1]) - 1) < 1e-6, 'rotate: the inlet turns: ' + rp.d.map(v => v.toFixed(2)));
    mpDo(e, cc => mpRotate(cc, [comb.id], [0, 0, 1], -90));
    near(mpPorts(mpPart(c(), comb.id)).find(q => q.id === 'sS').d[0], -1, 1e-6, 'rotate back');
    // --- 3. insert to a port: the ball valve 1″ on the inlet of the supply bar, the vent on the ball ½″
    let ball = null;
    mpDo(e, cc => (ball = mpInsertAt(cc, 'tball', { part: comb.id, port: 'sS' }, 0, { art: '13300009' })));
    ok(ball && ball.k === 'tball' && c().links.length === 1, 'ball inserted and linked');
    const bq = mpPorts(ball).find(q => mpLinkOf(c(), { part: ball.id, port: q.id }));
    ok(Math.hypot(...mpPortPos(c(), { part: ball.id, port: bq.id }).map((v, i) => v - P1('sS').p[i])) < 0.6, 'the ball meets the inlet');
    ok(bq.thr === '1″', 'thread of the ball 1″');
    ok(mpChecks(e).every(m => !/резьб/.test(m.msg)), 'threads agree: no remark');
    const far = mpPorts(ball).find(q => !mpLinkOf(c(), { part: ball.id, port: q.id }));
    near(far.p[0], P1('sS').p[0] - 74.3, 0.6, 'the free end of the ball is 74.3 mm away along the axis');
    ok(mpExtPorts(e).length === 14, 'the inlet is replaced by the free end of the ball');
    let ball2 = null;
    mpDo(e, cc => (ball2 = mpInsertAt(cc, 'tball', { part: comb.id, port: 'r0' }, 0, { art: '13300007' })));
    ok(ball2 && mpChecks(e).some(m => /Не совпадает резьба/.test(m.msg) && /1\/2″/.test(m.msg)), 'a ball ½″ on an outlet ¾″: the remark about the thread');
    mpDo(e, cc => mpDelete(cc, [ball2.id]));
    let ball3 = null,
      vent = null;
    mpDo(e, cc => (ball3 = mpInsertAt(cc, 'tball', { part: comb.id, port: 'r0' }, 0, { art: '13300011' })));
    mpDo(e, cc => mpDelete(cc, [ball3.id]));
    const tp = put('tcomb', '8730006', { p: [400, 60, 900] });
    ok(mpPorts(tp).length === 4 && mpPorts(tp).find(q => q.id === 'o1').thr === '3/4″', 'universal collector: ports');
    near(mpPorts(tp).find(q => q.id === 'o1').p[0] - mpPorts(tp).find(q => q.id === 'o0').p[0], 40, 0.01, 'universal: pitch 40');
    ok(mpPorts(tp)[0].sys === 'hvs', 'universal: the system of the part');
    mpDo(e, cc => (vent = mpInsertAt(cc, 'tair', { part: tp.id, port: 'S' }, 0, {})));
    ok(vent === null || mpPorts(vent).length === 1, 'the vent has one port');
    // --- 4. the bill of materials
    const rows = mpSpec(e).map(r => r[0] + ' × ' + r[1]);
    ok(rows.some(r => r.includes('арт. TECE 712544') && r.endsWith(' × 1') && r.startsWith('Коллектор 6 контуров')), 'spec: the collector with the article: ' + rows.join(' | '));
    ok(rows.some(r => r.includes('арт. TECE 13300009') && /Кран шаровый/.test(r)), 'spec: the ball valve');
    ok(rows.some(r => r.includes('арт. TECE 8730006')), 'spec: the universal collector');
    // --- 5. the scheme: the bars are lines
    const svg = mpSvg(e);
    ok((svg.match(/stroke-width="11"/g) || []).length >= 3, 'scheme: three bars');
    // --- 6. the 3D: a stub before the model is loaded, then the model; the key of the node follows the load
    const build = () => {
      const mb = MB();
      mfBuild(mb, e, { ids: true });
      return mb.meshes();
    };
    const k0 = mfModelsKey();
    const m0 = build();
    ok(m0.length > 0 && m0.some(m => /@/.test(m.tag || '')), 'the stub has the address of the part');
    for (const a of ['712544', '8730006', '13300009']) load(a);
    ok(mfModelsKey() !== k0, 'the 3D key follows the loaded models');
    const m1 = build();
    const tris = ms => ms.reduce((s, m) => s + (m.idx ? m.idx.length : m.pos.length / 3) / 3, 0);
    ok(tris(m1) > tris(m0) + 10000, 'the model has more triangles than the stub: ' + tris(m0) + ' → ' + tris(m1));
    ok(m1.some(m => (m.tag || '').split('@')[1] === comb.id), 'the meshes of the collector carry its address');
    // the geometry of the collector stands where the ports are: the lowest vertices at the outlets
    const mine = m1.filter(m => (m.tag || '').split('@')[1] === comb.id);
    let zmin = 1e9,
      xmax = -1e9,
      xmin = 1e9;
    for (const m of mine)
      for (let i = 0; i < m.pos.length; i += 3) {
        zmin = Math.min(zmin, m.pos[i + 2]);
        xmax = Math.max(xmax, m.pos[i]);
        xmin = Math.min(xmin, m.pos[i]);
      }
    near(xmin, P1('sS').p[0], 1.5, 'the model ends at the inlet');
    near(xmax, P1('sF').p[0], 1.5, 'the model ends at the blind end');
    ok(zmin < P1('r0').p[2] + 1 && zmin > P1('r0').p[2] - 30, 'the outlets of the model are at the ports');
    const lay = mpLay(e);
    ok(lay.xMin <= xmin + 1 && lay.xMax >= xmax - 1, 'the layout covers the collector');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
