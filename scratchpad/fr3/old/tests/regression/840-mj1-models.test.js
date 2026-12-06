// Ready models replace the generated parts of the collector node (task mj1): the catalogue of the constructor has no generated position of a kind that has a
// model, the old kinds (ball, balance, tee, safety …) stay in the node and are drawn by the model of their thread, the ports and the bill of materials do not
// change, the models of the new records (ports, threads, length, arm), the kinds without a model keep the generated drawing.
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
    // 1. the catalogue: no generated position that has a model
    const kinds = new Set(
      mpCatalog()
        .flatMap(g => g.items)
        .map(i => i.kind)
    );
    for (const k of [
      'ball',
      'ballbf',
      'ballam',
      'flag',
      'balance',
      'tvalve',
      'tvbal',
      'mix3',
      'tmix',
      'reducer',
      'safety',
      'thermo',
      'drain',
      'american',
      'tee',
      'elbow',
      'seg',
      'vessel'
    ])
      ok(!kinds.has(k), 'the generated kind is not offered: ' + k);
    for (const k of ['teeturn']) ok(kinds.has(k), 'no model yet, still offered: ' + k);
    for (const k of ['sgroup', 'flowm', 'endgrp', 'adapter']) ok(!kinds.has(k), 'mo1: the model replaced the generated kind: ' + k);
    const cards = mpCatalogCards().flatMap(g => g.cards.map(c => c.label));
    for (const c of [
      'Клапан предохранительный',
      'Клапан балансировочный',
      'Кран дренажный',
      'Термометр',
      'Угольник 90° резьбовой',
      'Клапан трёхходовой смесительный',
      'Кран шаровой с американкой',
      'Отрезок трубы PPR'
    ])
      ok(cards.includes(c), 'card: ' + c);
    // 2. the records
    const R = id => libModelInfo(id);
    ok(
      R('mfrdc-safety-118').meta.as === 'safety' &&
        R('mfrdc-safety-118').ports.length === 2 &&
        R('mfrdc-safety-118').meta.len > 70,
      'safety valve'
    );
    for (const [id, arm] of [
      ['mffit-elbow-12', 23],
      ['mffit-elbow-34', 28.5],
      ['mffit-elbow-1', 36.5]
    ])
      near(R(id).meta.arm, arm, 0.1, id + ' arm');
    ok(R('mfpmp-mix3-34').ports.length === 3 && R('mffit-tee-12').meta.len === 46, 'three-way valve, tee length');
    ok(!libModelInfo('arm-safety-12'), 'the two-model safety valve is gone');
    // 3. the old kinds are drawn by the models of the line thread; layout by the model length
    const g1 = mfArmGeo('ball', MF_DNR['3/4″'], MF_DNR);
    ok(g1.rec.id === 'mfvlv-lever-34-nf', 'ball ¾″');
    near(g1.len, 77.5, 0.1, 'ball ¾″ length');
    ok(mfArmGeo('american', MF_DNR['1/2″'], MF_DNR).rec.id === 'mffit-union-12', 'union ½″');
    ok(mfArmGeo('elbow', MF_DNR['3/4″'], MF_DNR).len === 28.5, 'elbow arm');
    ok(mfArmGeo('tvbal', 16.9, MF_DNR).rec.id === 'mfvlv-rad-straight', 'tvbal is drawn by the thermostatic valve');
    ok(mfArmGeo('flowm', 16.9, MF_DNR).rec.id === 'mfrdc-flowm-1' && mfArmGeo('sgroup', 16.9, MF_DNR) !== null, 'mo1: the flow meter and the safety group are models');
    // 4. an old node: kinds stay, ports and the bill do not depend on the load
    const e = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('water', 'plumber') };
    const n = k => ({ id: 'q' + k, k });
    e.cfg.lines[0].inlet = ['ball', 'balance', 'reducer', 'tee', 'gauge', 'thermo', 'drain', 'safety', 'pipe'].map(n);
    mfMigrate(e);
    const ks = e.cfg.parts.map(p => p.k);
    ok(
      ['ball', 'balance', 'reducer', 'tee', 'gauge', 'safety', 'drain'].every(k => ks.includes(k)),
      'kinds are kept: ' + ks
    );
    const links0 = e.cfg.links.length,
      spec0 = JSON.stringify(mpSpec(e));
    for (const id of [
      'mfvlv-lever-34-nf',
      'mfvlv-lever-12-nf',
      'mfvlv-balance-12',
      'mfrdc-reducer-34',
      'mffit-tee-34',
      'arm-gauge',
      'mfrdc-thermo-12',
      'mfvlv-drain-12',
      'mfrdc-safety-118',
      'mffit-pipe-cold'
    ])
      load(id);
    const mb = MB();
    mfBuild(mb, e, { ids: true });
    ok(mb.meshes().length > 0, 'the node builds with the models');
    ok(e.cfg.links.length === links0 && JSON.stringify(mpSpec(e)) === spec0, 'links and the bill are the same');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
