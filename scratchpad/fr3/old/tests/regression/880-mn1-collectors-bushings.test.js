// The collectors and the bushings of the archive that the first passes did not enter (task mn1): the black steel collector of the boiler room (6 outlets on the top,
// 2 under, 2 bores on the end), the brass comb of 7 outlets, the PPR collector of 4 valves, the nipples / couplings / reducers / plugs of the threaded fittings
// and the tee with a plug that draw the generated parts «Ниппель», «Муфта», «Переход», «Заглушка», «Тройник с поворотом»; old nodes keep their kinds, ports and bill.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const found = baker.findModels(path.join(ROOT, 'models', 'src'));
    const load = id => {
      const x = found.find(k => k.json.id === id);
      ok(x, 'folder ' + id);
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    const R = id => libModelInfo(id);
    // 1. the catalogue: the new cards, no generated position of a kind that has a model, at most 18 cards in a category
    const kinds = new Set(
      mpCatalog()
        .flatMap(g => g.items)
        .map(i => i.kind)
    );
    for (const k of ['nipple', 'coupling', 'reduce', 'cap']) ok(!kinds.has(k), 'the generated kind is not offered: ' + k);
    for (const k of ['teeturn']) ok(kinds.has(k), 'still offered: ' + k);
    for (const k of ['sgroup', 'flowm', 'adapter']) ok(!kinds.has(k), 'mo1: replaced by a model: ' + k);
    const cg = mpCatalogCards();
    const cards = cg.flatMap(g => g.cards);
    for (const c of ['Коллектор чёрный (котельная)', 'Гребёнка латунная', 'Коллектор ППР с вентилями', 'Ниппель резьбовой', 'Муфта резьбовая', 'Заглушка резьбовая', 'Переход резьбовой'])
      ok(cards.some(x => x.label === c), 'card: ' + c);
    ok(cg.every(g => g.cards.length <= 18), 'cards per category: ' + cg.map(g => g.cards.length));
    ok(cards.find(x => x.label === 'Удлинитель резьбовой').variants.length >= 33, 'the extensions are one card with the sizes in it');
    ok(cg[0].cards.some(x => x.label === 'Коллектор чёрный (котельная)'), 'the black collector is in «Коллекторы и гребёнки»');
    // 2. the collectors: ports and threads by the geometry
    const sep = R('mfcol-sep-6'),
      br = R('mfcol-brass-7'),
      pp = R('mfcol-ppr-4');
    ok(sep && br && pp, 'the three collectors are in the library');
    ok(sep.ports.length === 10 && sep.ports.filter(q => q.dir[2] === 1).length === 6 && sep.ports.filter(q => q.dir[2] === -1).length === 2, 'black collector: 6 up, 2 down, 2 on the end');
    near(sep.ports.find(q => q.id === 'o1').p[0] - sep.ports.find(q => q.id === 'o0').p[0], 125, 0.5, 'black collector pitch');
    ok(sep.meta.tp.o0 === '1″' && sep.meta.tp.sS === '1″' && sep.meta.tp.sC === '1″', 'black collector threads 1″');
    ok(br.ports.length === 9 && br.ports.filter(q => /^o/.test(q.id)).length === 7, 'brass comb: 7 outlets + 2 ends');
    near(br.ports.find(q => q.id === 'o6').p[0] - br.ports.find(q => q.id === 'o0').p[0], 300, 0.5, 'brass comb: 6 × 50');
    ok(br.meta.tp.S === '1 1/4″' && br.meta.tp.F === '3/4″' && br.ports.find(q => q.id === 'o0').d === 16, 'brass comb: ends 1¼″ / ¾″, outlets Ø16');
    ok(pp.ports.length === 6 && pp.meta.tp.o0 === '1/2″' && pp.meta.tp.S === '1″', 'PPR collector: 4 outlets ½″, inlet 1″');
    // 3. the fittings: the threads of the ends and the old kinds they draw
    for (const [id, a, b] of [
      ['mffit-nipple-12-134', '1/2″', '1/2″'],
      ['mffit-nipple-34-126', '3/4″', '3/4″'],
      ['mffit-nipple-1-115', '1″', '1″'],
      ['mffit-coupling-12-95', '1/2″', '1/2″'],
      ['mffit-coupling-34-90', '3/4″', '3/4″'],
      ['mffit-coupling-1-72', '1″', '1″'],
      ['mffit-adapter-114-105', '1 1/4″', '1″']
    ])
      ok(R(id).meta.tp.a === a && R(id).meta.tp.b === b, id + ' threads');
    ok(R('mffit-ext-12-042').meta.kind === 'nipple' && /Ниппель/.test(R('mffit-ext-12-042').name), 'a bushing with two male ends is a nipple');
    ok(R('mffit-ext-12-022').meta.kind === 'ext', 'a bushing with a female and a male end stays an extension');
    ok(R('mffit-cap-12-135').ports.length === 1 && R('mffit-cap-12-135').meta.as === 'cap', 'the plug: one port');
    near(R('mffit-cap-12-135').meta.len, 20.3, 0.2, 'plug height');
    for (const id of ['mffit-nipple-12-134', 'mffit-nipple-34-126', 'mffit-nipple-1-115', 'mffit-coupling-12-95', 'mffit-coupling-34-90', 'mffit-coupling-1-72', 'mffit-adapter-99', 'mffit-adapter-100', 'mffit-adapter-119', 'mffit-adapter-114-105', 'mffit-cap-12-135', 'mffit-tee-12', 'mffit-tee-34', 'arm-gauge'])
      load(id);
    const D = MF_DNR;
    ok(mfArmGeo('nipple', D['3/4″'], D).rec.id === 'mffit-nipple-34-126', 'nipple ¾″');
    ok(mfArmGeo('coupling', D['1″'], D).rec.id === 'mffit-coupling-1-72', 'coupling 1″');
    near(mfArmGeo('coupling', D['1/2″'], D).len, 45, 0.1, 'coupling ½″ length');
    const rd = (a, b) => mfArmGeo('reduce', D[a], D, undefined, D[b]);
    ok(rd('3/4″', '1″').rec.id === 'mffit-adapter-100' && !rd('3/4″', '1″').flip, 'reducer ¾″ → 1″');
    ok(rd('1″', '3/4″').rec.id === 'mffit-adapter-100' && rd('1″', '3/4″').flip, 'reducer 1″ → ¾″ is the same model turned end for end');
    ok(rd('1/2″', '1″').rec.id === 'mffit-adapter-99' && rd('1/2″', '3/4″').rec.id === 'mffit-adapter-119' && rd('1 1/4″', '1″').rec.id === 'mffit-adapter-114-105', 'reducers by the pair of the threads');
    ok(rd('1/2″', '1 1/4″') === null, 'a pair without a model keeps the generated drawing');
    ok(mfArmGeo('reduce', D['3/4″'], D) === null, 'a reducer without the second thread has no model');
    ok(mfArmGeo('cap', D['1/2″'], D).rec.id === 'mffit-cap-12-135', 'plug ½″');
    // 4. the tee with a plug on the run: as long as the arm of the tee model, its ports are the ports of the tee
    const e0 = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('water', 'plumber') };
    mfMigrate(e0);
    const mk = (e, k, p, prm) => {
      const pt = mpNew(k, { p, prm: prm || {} });
      e.cfg.parts.push(pt);
      return pt;
    };
    e0.cfg.parts = [];
    e0.cfg.links = [];
    const tt = mk(e0, 'teeturn', [0, 0, 1000], { dn: '1/2″', run: 'cap' });
    mk(e0, 'nipple', [200, 0, 1000], { dn: '3/4″' });
    mk(e0, 'coupling', [300, 0, 1000], { dn: '3/4″' });
    mk(e0, 'reduce', [400, 0, 1000], { dn: '3/4″', dn2: '1/2″' });
    mk(e0, 'cap', [500, 0, 1000], { dn: '1/2″' });
    mk(e0, 'xcol', [800, 0, 1200], { mid: 'mfcol-sep-6' });
    mk(e0, 'xcol', [1800, 0, 1200], { mid: 'mfcol-brass-7' });
    mk(e0, 'xcol', [2600, 0, 1200], { mid: 'mfcol-ppr-4' });
    const lens = () => mpPorts(tt).map(q => q.p.map(v => Math.round(v * 10) / 10));
    const portsBefore = lens(),
      kindsBefore = e0.cfg.parts.map(p => p.k).join();
    const spec0 = JSON.stringify(mpSpec(e0));
    load('mfcol-sep-6');
    load('mfcol-brass-7');
    load('mfcol-ppr-4');
    const portsAfter = lens();
    near(Math.hypot(...portsAfter[0].map((v, i) => v - portsAfter[1][i])) / Math.SQRT2, mfTeeArm(D['1/2″'], D), 0.2, 'the tee turn is as long as the arm of the tee');
    ok(portsBefore.length === portsAfter.length && e0.cfg.parts.map(p => p.k).join() === kindsBefore, 'kinds are kept');
    ok(JSON.stringify(mpSpec(e0)) === spec0, 'the bill of materials does not depend on the models');
    const mb = MB();
    mfBuild(mb, e0, { ids: true });
    ok(mb.meshes().length > 0, 'the node builds with the models');
    // 5. an old project (chains, no parts) opens: the kinds of the chain are migrated and built
    const e1 = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('water', 'plumber') };
    e1.cfg.lines[0].inlet = [{ id: 'a1', k: 'ball' }, { id: 'a2', k: 'teeturn', run: 'cap' }, { id: 'a3', k: 'nipple' }];
    mfMigrate(e1);
    const mb1 = MB();
    mfBuild(mb1, e1, { ids: true });
    ok(mb1.meshes().length > 0, 'an old node builds');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
